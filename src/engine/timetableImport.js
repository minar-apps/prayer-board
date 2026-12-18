/**
 * timetableImport.js — user timetable import: upload an image / PDF of a
 * timetable, extract it, verify it, and activate it as the board's
 * timetable (replacing the official one until the user switches back).
 *
 * Storage (all localStorage, no server):
 *   pb_custom_timetable_v1       the uploaded timetable (JSON)
 *   pb_active_timetable_source   'official' | 'custom'
 *
 * Activation model — the board reads the timetable through ONE accessor,
 * getActiveTimetable({ officialTable, forDate }). The custom table only
 * applies when its year matches the date being displayed, so a 2027
 * table imported in December 2026 takes over automatically on
 * 1 Jan 2027 (and the date-preview of a 2027 date already shows it).
 * main.js is wired to this accessor by the patch spec in
 * docs/timetable-import-main-patch.md (this module must NOT be edited
 * to reach into main.js internals — it only writes localStorage and
 * reloads the page, and main.js picks the new state up on load).
 *
 * Extraction is fully in-browser and lazy: pdf.js (bundled worker) for
 * text PDFs, tesseract.js (local core + language data in
 * public/vendor/tesseract, CDN fallback) for images / scanned PDFs.
 * A scanned PDF page is rendered to canvas with pdf.js and OCR'd.
 */

import {
  parseTimetablePages,
  validateEntries,
  normaliseTimeToken,
  PRAYER_KEYS
} from './timetableParser.js';

export const CUSTOM_TIMETABLE_KEY = 'pb_custom_timetable_v1';
export const ACTIVE_SOURCE_KEY = 'pb_active_timetable_source';
export const MAX_IMPORT_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_IMPORT_PDF_PAGES = 20;

let _customTimetableCacheLoaded = false;
let _customTimetableCacheValue = null;

export function invalidateCustomTimetableCache() {
  _customTimetableCacheLoaded = false;
  _customTimetableCacheValue = null;
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('storage', (e) => {
    if (!e || e.key === null || e.key === CUSTOM_TIMETABLE_KEY) {
      invalidateCustomTimetableCache();
    }
  });
}

/* ------------------------------------------------------------------ */
/* Storage + activation                                                */
/* ------------------------------------------------------------------ */

/** The uploaded custom timetable, or null. Cached in memory to avoid per-second JSON.parse. */
export function loadCustomTimetable() {
  if (_customTimetableCacheLoaded) return _customTimetableCacheValue;
  try {
    const raw = localStorage.getItem(CUSTOM_TIMETABLE_KEY);
    if (!raw) {
      _customTimetableCacheLoaded = true;
      _customTimetableCacheValue = null;
      return null;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.rows) || parsed.rows.length === 0) {
      _customTimetableCacheLoaded = true;
      _customTimetableCacheValue = null;
      return null;
    }
    const rows = parsed.rows
      .filter((r) => r && typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && typeof r.fajr === 'string')
      .sort((a, b) => a.date.localeCompare(b.date));
    if (rows.length === 0) {
      _customTimetableCacheLoaded = true;
      _customTimetableCacheValue = null;
      return null;
    }
    const year = Number(parsed.year) || Number(rows[0].date.slice(0, 4));
    const value = {
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : `Custom timetable ${year}`,
      year,
      importedAt: parsed.importedAt || null,
      sourceFile: parsed.sourceFile || null,
      rows
    };
    _customTimetableCacheLoaded = true;
    _customTimetableCacheValue = value;
    return value;
  } catch {
    _customTimetableCacheLoaded = true;
    _customTimetableCacheValue = null;
    return null;
  }
}

export function saveCustomTimetable({ name, year, rows, sourceFile = null }) {
  const clean = rows
    .filter((r) => r && /^\d{4}-\d{2}-\d{2}$/.test(r.date || ''))
    .map((r) => {
      const e = { date: r.date, label: r.label || '' };
      for (const k of PRAYER_KEYS) e[k] = typeof r[k] === 'string' ? r[k] : '';
      return e;
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  if (clean.length === 0) throw new Error('No timetable rows to save.');
  const y = Number(year) || Number(clean[0].date.slice(0, 4));
  const data = {
    name: (name || '').trim() || `Custom timetable ${y}`,
    year: y,
    importedAt: new Date().toISOString(),
    sourceFile,
    rows: clean
  };
  localStorage.setItem(CUSTOM_TIMETABLE_KEY, JSON.stringify(data));
  invalidateCustomTimetableCache();
  return data;
}

export function deleteCustomTimetable() {
  localStorage.removeItem(CUSTOM_TIMETABLE_KEY);
  invalidateCustomTimetableCache();
  if (getActiveTimetableSource() === 'custom') {
    localStorage.setItem(ACTIVE_SOURCE_KEY, 'official');
  }
}

export function getActiveTimetableSource() {
  return localStorage.getItem(ACTIVE_SOURCE_KEY) === 'custom' ? 'custom' : 'official';
}

export function setActiveTimetableSource(source) {
  localStorage.setItem(ACTIVE_SOURCE_KEY, source === 'custom' ? 'custom' : 'official');
}

/**
 * THE accessor the whole app reads through (see the main.js patch spec).
 * Returns { source, table, name, year, importedAt, customAvailable,
 * customName, customYear }.
 */
export function getActiveTimetable({ officialTable = null, forDate = new Date() } = {}) {
  const custom = loadCustomTimetable();
  const source = getActiveTimetableSource();
  const base = {
    source: 'official',
    table: officialTable,
    name: null,
    year: null,
    importedAt: null,
    customAvailable: !!custom,
    customName: custom ? custom.name : null,
    customYear: custom ? custom.year : null
  };
  if (source === 'custom' && custom && custom.year === forDate.getFullYear()) {
    return {
      ...base,
      source: 'custom',
      table: custom.rows,
      name: custom.name,
      year: custom.year,
      importedAt: custom.importedAt
    };
  }
  return base;
}

/* ------------------------------------------------------------------ */
/* Extraction (pdf.js text layer, tesseract.js OCR) — lazy imports     */
/* ------------------------------------------------------------------ */

/** tesseract.js v7 word boxes come via TSV (level 5 = word). */
export function tsvToItems(tsv) {
  const items = [];
  for (const line of String(tsv || '').split('\n')) {
    const cols = line.split('\t');
    if (cols.length < 12 || cols[0] !== '5') continue;
    const text = cols[11].trim();
    if (!text) continue;
    const left = +cols[6];
    const top = +cols[7];
    const width = +cols[8];
    const height = +cols[9];
    items.push({ str: text, x0: left, x1: left + width, y: top + height / 2 });
  }
  return items;
}

async function loadPdfJs() {
  const pdfjsLib = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
  return pdfjsLib;
}

export function assertImportFileSize(file) {
  if (file && typeof file.size === 'number' && file.size > MAX_IMPORT_FILE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    throw new Error(`File is too large (${mb} MB). Maximum supported size is ${MAX_IMPORT_FILE_BYTES / (1024 * 1024)} MB.`);
  }
}

export function assertPdfPageCount(numPages) {
  if (typeof numPages === 'number' && numPages > MAX_IMPORT_PDF_PAGES) {
    throw new Error(`PDF has too many pages (${numPages}). Maximum supported is ${MAX_IMPORT_PDF_PAGES} pages.`);
  }
}

/** Extract pdf.js text items per page. Returns { pages, pageCount }. */
export async function extractTextFromPdf(file, onProgress = () => {}) {
  assertImportFileSize(file);
  const pdfjsLib = await loadPdfJs();
  const buf = await file.arrayBuffer();
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
  assertPdfPageCount(doc.numPages);
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    onProgress(`Reading PDF page ${p} of ${doc.numPages}…`);
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    pages.push(tc.items);
  }
  return { pages, pageCount: doc.numPages, source: 'pdf' };
}

/** Render one pdf.js page to a canvas (for OCR of scanned pages). */
async function renderPageToCanvas(pdfjsLib, doc, pageNum, scale = 2) {
  const page = await doc.getPage(pageNum);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  const ctx = canvas.getContext('2d');
  await page.render({ canvasContext: ctx, viewport }).promise;
  return canvas;
}

function vendorUrl(file) {
  // Absolute URL against the document: works on the dev server, GitHub
  // Pages (sub-path) and inside a Capacitor/TWA web view alike.
  return new URL(`vendor/tesseract/${file}`, window.location.href).toString();
}

async function createOcrWorker() {
  const { createWorker } = await import('tesseract.js');
  const localOptions = {
    langPath: vendorUrl(''),
    corePath: vendorUrl('tesseract-core-lstm.wasm.js'),
    workerPath: vendorUrl('worker.min.js'),
    gzip: true,
    cacheMethod: 'write'
  };
  try {
    return await createWorker('eng', undefined, localOptions);
  } catch (err) {
    console.error('Local OCR assets unavailable (remote CDN fallback disabled).', err);
    throw new Error(
      'Offline OCR assets are unavailable in this build (public/vendor/tesseract/eng.traineddata.gz is missing or unreachable). Please use a text-based PDF or JSON import instead.'
    );
  }
}

/** OCR one image (File / Blob / canvas / data URL) -> pdf.js-style items. */
export async function ocrImageToItems(image, onProgress = () => {}) {
  const worker = await createOcrWorker();
  try {
    onProgress('Reading the image (OCR)… this can take up to a minute.');
    const { data } = await worker.recognize(image, {}, { text: true, tsv: true });
    return { items: tsvToItems(data.tsv), meanConfidence: data.confidence ?? null, text: data.text || '' };
  } finally {
    await worker.terminate();
  }
}

/** OCR an image file. Returns { pages: [items], source: 'image-ocr' }. */
export async function extractTextFromImage(file, onProgress = () => {}) {
  assertImportFileSize(file);
  const { items, meanConfidence } = await ocrImageToItems(file, onProgress);
  return { pages: [items], pageCount: 1, source: 'image-ocr', meanConfidence };
}

/**
 * Dispatch by file type. For a PDF, pages with a real text layer use it;
 * a page with almost no text (scanned) is rendered and OCR'd instead.
 * Returns { pages, source: 'pdf' | 'image-ocr' | 'mixed', meanConfidence? }
 */
export async function extractFromFile(file, onProgress = () => {}) {
  assertImportFileSize(file);
  const name = (file.name || '').toLowerCase();
  const isPdf = file.type === 'application/pdf' || name.endsWith('.pdf');
  if (!isPdf) {
    return extractTextFromImage(file, onProgress);
  }
  const pdfjsLib = await loadPdfJs();
  const buf = await file.arrayBuffer();
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
  assertPdfPageCount(doc.numPages);
  const pages = [];
  let usedOcr = false;
  for (let p = 1; p <= doc.numPages; p++) {
    onProgress(`Reading PDF page ${p} of ${doc.numPages}…`);
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const textLen = tc.items.reduce((n, it) => n + (it.str || '').length, 0);
    if (textLen < 40) {
      // Scanned page: no usable text layer — OCR the rendered image.
      onProgress(`Page ${p} looks scanned — reading it as an image (OCR)…`);
      const canvas = await renderPageToCanvas(pdfjsLib, doc, p, 2);
      const { items } = await ocrImageToItems(canvas, onProgress);
      pages.push(items);
      usedOcr = true;
    } else {
      pages.push(tc.items);
    }
  }
  return { pages, pageCount: doc.numPages, source: usedOcr ? 'mixed' : 'pdf' };
}

/** Parse extracted pages into the verification-ready result. */
export function parseExtracted(extracted, opts = {}) {
  const yTolerance = extracted.source === 'pdf' ? 4 : 14;
  return parseTimetablePages(extracted.pages, {
    source: extracted.source === 'mixed' ? 'image-ocr' : extracted.source,
    yTolerance,
    ...opts
  });
}

/* ------------------------------------------------------------------ */
/* Verification UI (mounted into the Times tab)                        */
/* ------------------------------------------------------------------ */

const COMBINED_VALUES = ['Combined with Zuhr', 'Combined with Maghrib'];

function el(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text !== undefined && text !== null) n.textContent = text;
  return n;
}

function showStatus(container, message, isError = false) {
  const s = container.querySelector('.ti-status');
  if (!s) return;
  s.textContent = message;
  s.classList.toggle('ti-error', !!isError);
  s.classList.toggle('hidden', !message);
}

function currentYear() {
  return new Date().getFullYear();
}

/**
 * Mount the whole import UI into `container` (the <section> in the
 * Times tab). Self-contained: it only reads/writes the two namespaced
 * localStorage keys and reloads the page after a save / source change,
 * so it works with no changes to main.js until the patch is applied.
 */
export function mountTimetableImportUI(container) {
  if (!container) return;

  // ---- Status card: which timetable is the board using? ----
  const statusCard = el('div', 'ti-status-card');
  const statusTitle = el('div', 'ti-status-title');
  const statusText = el('div', 'ti-status-text');
  const statusBtns = el('div', 'ti-btn-row');
  statusCard.append(statusTitle, statusText, statusBtns);

  function renderStatus() {
    const custom = loadCustomTimetable();
    const source = getActiveTimetableSource();
    statusBtns.innerHTML = '';
    if (!custom) {
      statusTitle.textContent = 'Timetable in use: Official';
      statusText.textContent = 'The board follows the built-in official timetable. Upload a timetable below to replace it.';
      return;
    }
    const activeNow = source === 'custom' && custom.year === currentYear();
    const takesOver = source === 'custom' && custom.year !== currentYear();
    if (source === 'custom' && activeNow) {
      statusTitle.textContent = `Timetable in use: ${custom.name} (${custom.year})`;
      statusText.textContent = 'Your uploaded timetable is active — the official timetable is switched off.';
    } else if (takesOver) {
      statusTitle.textContent = `Saved: ${custom.name} (${custom.year}) — takes over 1 Jan ${custom.year}`;
      statusText.textContent = 'The board still follows the official timetable until then. You can preview it with “Preview any date” in the table above.';
    } else {
      statusTitle.textContent = `Saved: ${custom.name} (${custom.year}) — not in use`;
      statusText.textContent = 'The board is using the official timetable. Your uploaded timetable is saved and ready to activate.';
    }
    const mkBtn = (label, fn, primary = false) => {
      const b = el('button', primary ? 'ti-btn ti-btn-primary' : 'ti-btn', label);
      b.type = 'button';
      b.addEventListener('click', fn);
      statusBtns.appendChild(b);
      return b;
    };
    if (source !== 'custom') {
      mkBtn('Use custom timetable', () => {
        setActiveTimetableSource('custom');
        window.location.reload();
      }, true);
    } else {
      mkBtn('Switch back to official', () => {
        setActiveTimetableSource('official');
        window.location.reload();
      }, true);
    }
    mkBtn('Delete custom timetable', () => {
      if (!window.confirm(`Delete the uploaded timetable “${custom.name}”? The board will go back to the official timetable.`)) return;
      deleteCustomTimetable();
      window.location.reload();
    });
  }
  renderStatus();

  // The main.js JSON-import path (see docs/timetable-import-main-patch.md)
  // saves through the same slot; refresh this card when it changes.
  window.addEventListener('pb:timetable-changed', renderStatus);

  // ---- Upload card ----
  const uploadCard = el('div', 'ti-upload-card');
  const dropZone = el('div', 'ti-drop-zone');
  dropZone.tabIndex = 0;
  dropZone.setAttribute('role', 'button');
  dropZone.setAttribute('aria-label', 'Upload a timetable image or PDF');
  dropZone.innerHTML = '<strong>Import timetable from image / PDF</strong><span>Tap to choose a JPG, PNG or PDF — or drop the file here.</span><span class="ti-small">Text PDFs read exactly. Photos and scanned PDFs are read with OCR and always need your check below.</span>';
  const fileInput = el('input', 'hidden');
  fileInput.type = 'file';
  fileInput.accept = '.jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf';
  const statusLine = el('div', 'ti-status hidden');
  uploadCard.append(dropZone, fileInput, statusLine);

  const openPicker = () => fileInput.click();
  dropZone.addEventListener('click', openPicker);
  dropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPicker(); }
  });
  ['dragenter', 'dragover'].forEach((evt) => dropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    dropZone.classList.add('ti-drag-over');
  }));
  ['dragleave', 'drop'].forEach((evt) => dropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    dropZone.classList.remove('ti-drag-over');
  }));
  dropZone.addEventListener('drop', (e) => {
    const f = e.dataTransfer?.files?.[0];
    if (f) handleFile(f);
  });
  fileInput.addEventListener('change', () => {
    const f = fileInput.files?.[0];
    if (f) handleFile(f);
    fileInput.value = '';
  });

  // ---- Verification area (filled after a parse) ----
  const verifyWrap = el('div', 'ti-verify hidden');
  uploadCard.append(verifyWrap);

  async function handleFile(file) {
    verifyWrap.classList.add('hidden');
    verifyWrap.innerHTML = '';
    showStatus(uploadCard, '');
    try {
      const extracted = await extractFromFile(file, (msg) => showStatus(uploadCard, msg));
      showStatus(uploadCard, 'Checking the extracted timetable…');
      const parsed = parseExtracted(extracted, {});
      renderVerification(parsed, file.name);
      showStatus(uploadCard, '');
    } catch (err) {
      console.error('Timetable import failed', err);
      showStatus(uploadCard, `Could not read that file: ${err?.message || err}. Try a clearer photo or a text PDF.`, true);
    }
  }

  function renderVerification(parsed, fileName) {
    verifyWrap.innerHTML = '';
    verifyWrap.classList.remove('hidden');

    const head = el('div', 'ti-verify-head');
    head.appendChild(el('strong', '', 'Check the timetable before saving'));
    head.appendChild(el('span', 'ti-small', 'Every row below comes from your file. Fix anything wrong — low-confidence cells are highlighted. Nothing is saved until you tap “Save timetable”.'));
    verifyWrap.appendChild(head);

    // Name + year
    const metaRow = el('div', 'ti-meta-row');
    const nameLabel = el('label', 'ti-field');
    nameLabel.append(el('span', '', 'Timetable name'), (() => {
      const i = el('input', 'ti-input');
      i.type = 'text';
      i.id = 'ti-name';
      i.value = parsed.meta.title
        ? parsed.meta.title.replace(/^Prayer Timings for\s+/i, '').replace(/\s*-\s*\d{4}\s*$/, '').trim() || parsed.meta.title
        : fileName.replace(/\.[^.]+$/, '');
      i.placeholder = 'e.g. Baitul Islam 2027';
      return i;
    })());
    const yearLabel = el('label', 'ti-field');
    yearLabel.append(el('span', '', 'Year'), (() => {
      const i = el('input', 'ti-input');
      i.type = 'number';
      i.id = 'ti-year';
      i.min = '2000';
      i.max = '2100';
      i.value = String(parsed.meta.year);
      return i;
    })());
    metaRow.append(nameLabel, yearLabel);
    verifyWrap.appendChild(metaRow);

    // Summary
    const s = parsed.summary;
    const summary = el('div', 'ti-summary');
    summary.textContent =
      `${s.rowsParsed} rows parsed • ${s.lowConfidenceCells} low-confidence cells • ` +
      `${s.rowsWithMissing} rows with missing times`;
    verifyWrap.appendChild(summary);

    // Warnings (stray handwritten notes, unparsed dates, …)
    if (parsed.warnings.length > 0) {
      const wList = el('div', 'ti-warnings');
      wList.appendChild(el('strong', '', 'Please check:'));
      const ul = el('ul');
      for (const w of parsed.warnings) {
        ul.appendChild(el('li', '', w.message));
      }
      wList.appendChild(ul);
      verifyWrap.appendChild(wList);
    }

    // Editable table
    const tableWrap = el('div', 'ti-table-wrap');
    const table = el('table', 'ti-table');
    const thead = el('thead');
    const headRow = el('tr');
    for (const h of ['Date', 'Fajr', 'Sunrise', 'Zuhr', "'Asr", 'Sunset', 'Maghrib', "'Ishaa'", '']) {
      headRow.appendChild(el('th', '', h));
    }
    thead.appendChild(headRow);
    table.appendChild(thead);
    const tbody = el('tbody');

    // Working copy of rows: { date, cells: {key: {value, confidence}}, confirmed }
    const workRows = parsed.rows.map((r) => ({
      date: r.date,
      confirmed: false,
      cells: Object.fromEntries(PRAYER_KEYS.map((k) => [k, { ...r.cells[k] }]))
    }));

    const saveBtn = el('button', 'ti-btn ti-btn-primary', 'Save timetable');
    saveBtn.type = 'button';
    const addRowBtn = el('button', 'ti-btn', '+ Add row');
    addRowBtn.type = 'button';
    const saveNote = el('div', 'ti-small ti-save-note');

    function rowHasMissing(wr) {
      return PRAYER_KEYS.some((k) => !wr.cells[k].value.trim());
    }

    function refreshSaveState() {
      const blockers = workRows.filter((wr) => rowHasMissing(wr) && !wr.confirmed);
      saveBtn.disabled = blockers.length > 0;
      saveNote.textContent = blockers.length > 0
        ? `${blockers.length} row${blockers.length > 1 ? 's' : ''} still ${blockers.length > 1 ? 'have' : 'has'} missing times — fill them, delete the row, or tick “OK as-is” on the row.`
        : workRows.length === 0
          ? 'No rows — add a row or upload a different file.'
          : 'Ready to save. Saving replaces the previous uploaded timetable (the official one is never deleted).';
      saveBtn.disabled = saveBtn.disabled || workRows.length === 0;
    }

    function renderRows() {
      tbody.innerHTML = '';
      workRows.forEach((wr, idx) => {
        const tr = el('tr');
        if (rowHasMissing(wr)) tr.classList.add('ti-row-missing');
        // Date
        const tdDate = el('td');
        const dateInput = el('input', 'ti-cell ti-date');
        dateInput.type = 'date';
        dateInput.value = wr.date;
        dateInput.addEventListener('change', () => { wr.date = dateInput.value; });
        tdDate.appendChild(dateInput);
        tr.appendChild(tdDate);
        // Prayer cells
        for (const k of PRAYER_KEYS) {
          const td = el('td');
          const cell = wr.cells[k];
          const input = el('input', 'ti-cell');
          input.type = 'text';
          input.value = cell.value;
          input.placeholder = '—';
          input.setAttribute('aria-label', `${k} on ${wr.date}`);
          if (cell.confidence === 'low') input.classList.add('ti-low-conf');
          input.title = cell.note || '';
          input.addEventListener('change', () => {
            const v = input.value.trim();
            if (v === '') { cell.value = ''; cell.confidence = 'low'; cell.note = 'empty'; }
            else if (COMBINED_VALUES.includes(v)) { cell.value = v; cell.confidence = 'high'; cell.note = ''; }
            else {
              const p = normaliseTimeToken(v, k);
              if (p) { cell.value = p.value; cell.confidence = 'high'; cell.note = ''; input.value = p.value; }
              else { cell.value = v; cell.confidence = 'low'; cell.note = `could not read "${v}" as a time`; }
            }
            input.classList.toggle('ti-low-conf', cell.confidence === 'low');
            input.title = cell.note || '';
            tr.classList.toggle('ti-row-missing', rowHasMissing(wr));
            refreshSaveState();
          });
          td.appendChild(input);
          tr.appendChild(td);
        }
        // Delete + confirm
        const tdAct = el('td', 'ti-actions');
        const del = el('button', 'ti-icon-btn', '✕');
        del.type = 'button';
        del.title = 'Delete this row';
        del.setAttribute('aria-label', `Delete row ${wr.date}`);
        del.addEventListener('click', () => {
          workRows.splice(idx, 1);
          renderRows();
          refreshSaveState();
        });
        tdAct.appendChild(del);
        if (rowHasMissing(wr)) {
          const confirmLabel = el('label', 'ti-confirm');
          const cb = el('input');
          cb.type = 'checkbox';
          cb.checked = wr.confirmed;
          cb.addEventListener('change', () => { wr.confirmed = cb.checked; refreshSaveState(); });
          confirmLabel.append(cb, document.createTextNode(' OK as-is'));
          tdAct.appendChild(confirmLabel);
        }
        tr.appendChild(tdAct);
        tbody.appendChild(tr);
      });
    }
    renderRows();
    table.appendChild(tbody);
    tableWrap.appendChild(table);
    verifyWrap.appendChild(tableWrap);

    const btnRow = el('div', 'ti-btn-row');
    addRowBtn.addEventListener('click', () => {
      const last = workRows[workRows.length - 1];
      let nextDate = '';
      if (last?.date) {
        const d = new Date(`${last.date}T12:00:00`);
        d.setDate(d.getDate() + 7);
        nextDate = d.toISOString().slice(0, 10);
      }
      const wr = { date: nextDate, confirmed: false, cells: {} };
      for (const k of PRAYER_KEYS) wr.cells[k] = { value: '', confidence: 'low', note: 'not found' };
      workRows.push(wr);
      renderRows();
      refreshSaveState();
    });
    btnRow.append(addRowBtn, saveBtn);
    verifyWrap.appendChild(btnRow);
    verifyWrap.appendChild(saveNote);

    saveBtn.addEventListener('click', () => {
      const yearInput = verifyWrap.querySelector('#ti-year');
      const nameInput = verifyWrap.querySelector('#ti-name');
      const year = Number(yearInput.value) || parsed.meta.year;
      const entries = workRows
        .filter((wr) => wr.date)
        .map((wr) => {
          const e = { date: wr.date, label: '' };
          // Re-date the row to the chosen year (MM-DD stay as parsed).
          const mmdd = wr.date.slice(5);
          e.date = `${year}-${mmdd}`;
          const d = new Date(`${e.date}T12:00:00`);
          e.label = `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]} ${d.getDate()}`;
          for (const k of PRAYER_KEYS) e[k] = wr.cells[k].value.trim();
          return e;
        })
        .sort((a, b) => a.date.localeCompare(b.date));
      const issues = validateEntries(entries);
      if (issues.length > 0) {
        const list = issues.slice(0, 8).map((i) => `• ${i.date}: ${i.message}`).join('\n');
        if (!window.confirm(`Saved with these warnings — please double-check them:\n\n${list}\n\nSave anyway?`)) return;
      }
      try {
        saveCustomTimetable({ name: nameInput.value, year, rows: entries, sourceFile: fileName });
        setActiveTimetableSource('custom');
        showStatus(uploadCard, 'Saved. Reloading the board with your timetable…');
        setTimeout(() => window.location.reload(), 600);
      } catch (err) {
        showStatus(uploadCard, `Could not save: ${err?.message || err}`, true);
      }
    });

    refreshSaveState();
  }

  container.append(statusCard, uploadCard);
}

// Auto-mount when this module is loaded as its own entry (the Times-tab
// <script type="module" src="/src/engine/timetableImport.js">). Guarded
// so a later main.js import of this module cannot mount it twice.
if (typeof document !== 'undefined') {
  const section = document.getElementById('timetable-import-section');
  if (section && !section.dataset.tiMounted) {
    section.dataset.tiMounted = '1';
    mountTimetableImportUI(section);
  }
}
