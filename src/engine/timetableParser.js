/**
 * timetableParser.js — parse a prayer-timetable flyer (image / PDF text)
 * into schedule entries in the app's 2026-table shape:
 *   { date: 'YYYY-MM-DD', label: 'Jan 1', fajr, sunrise, zuhr, asr,
 *     sunset, maghrib, ishaa }
 *
 * Pure functions only — no DOM, no pdf.js, no tesseract. The caller
 * extracts text (pdf.js text items or OCR text) and hands it here.
 *
 * Design notes (from the real 2027 Baitul Islam flyer):
 * - Tables are columnar: Date | Day | Fajr | Sunrise | Zuhr | 'Asr |
 *   Sunset | Maghrib | 'Ishaa'. Column positions come from the header
 *   line, so a time token is assigned to a prayer by its x position.
 * - Merged "Combined with ..." cells appear as stray text: the 1-Jan
 *   "Combined with Zuhr / Prayer" box sits on the 1-Jan row, the
 *   "Combined with Maghrib Prayer" cell spans 30-Apr..25-Jun (p1) and
 *   2-Jul..13-Aug (p2), and "Combined with Zuhr Prayer" spans
 *   7-Nov..31-Dec. A row with a blank 'Asr/'Ishaa' cell inside such a
 *   span gets the combined string — never an invented time.
 * - Handwritten corrections on the original PDF (e.g. "8:45" written
 *   past the 'Ishaa' column on the 24-Sep row, "8:30 or 8:15" on
 *   15-Oct) are NOT silently applied: they become warnings for the
 *   verification UI, and the printed value is kept.
 * - A cell that cannot be parsed stays empty with low confidence.
 *   Nothing is ever invented.
 */

export const PRAYER_KEYS = ['fajr', 'sunrise', 'zuhr', 'asr', 'sunset', 'maghrib', 'ishaa'];
export const COLUMN_KEYS = ['date', 'day', ...PRAYER_KEYS];

const MONTHS = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12
};
const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

// Meridiem implied by column when a time has no AM/PM marker.
const COLUMN_MERIDIEM = {
  fajr: 'AM', sunrise: 'AM', zuhr: 'PM', asr: 'PM',
  sunset: 'PM', maghrib: 'PM', ishaa: 'PM'
};

const COMBINED_STRINGS = {
  zuhr: 'Combined with Zuhr',
  maghrib: 'Combined with Maghrib'
};

/** A time token: "6:45 AM", "6:45", "18:45", "6.45 pm". */
const TIME_RE = /(\d{1,2})\s*[:.]\s*(\d{2})\s*([AaPp])\.?\s*[Mm]\.?|(\d{1,2})\s*[:.]\s*(\d{2})/g;

/**
 * OCR variant: also accepts a time whose separator was lost ("604m" for
 * 6:04 AM). Only used for OCR input — in clean PDF text a bare 3-digit
 * run is never a time.
 */
const TIME_RE_OCR = /(\d{1,2})\s*[:.]\s*(\d{2})\s*([AaPp])\.?\s*[Mm]\.?|(\d{1,2})\s*[:.]\s*(\d{2})|(\d)(\d{2})\s*([AaPp])?\.?[Mm]\b/g;

/**
 * Normalise one time token to "H:MM AM/PM".
 * Returns { value, minutes, explicitMeridiem, corrected } or null.
 * `corrected` is true when an OCR-style character substitution was needed.
 */
export function normaliseTimeToken(raw, columnKey = null) {
  if (typeof raw !== 'string') return null;
  let s = raw.trim();
  let corrected = false;
  // OCR confusions inside a time token: O->0, l/I->1 (digits context only).
  const fixed = s.replace(/([0-9:])\s*[Oo]\s*(?=[0-9])|([0-9])\s*[lI]\s*(?=[0-9:])/g, (m, a, b) => {
    corrected = true;
    return (a || b) + '0';
  });
  if (fixed !== s) s = fixed.replace(/[Oo]/g, '0');
  const m = s.match(/^(\d{1,2})\s*[:.]\s*(\d{2})\s*([AaPp])\.?\s*[Mm]\.?$/) ||
            s.match(/^(\d{1,2})\s*[:.]\s*(\d{2})$/) ||
            s.match(/^(\d)(\d{2})\s*([AaPp])?\.?[Mm]\.?$/); // OCR: "604m" = 6:04
  if (!m) return null;
  let hour = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (min > 59) return null;
  let meridiem = m[3] ? m[3].toUpperCase() + 'M' : null;
  let explicitMeridiem = true;
  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
  } else {
    explicitMeridiem = false;
    if (hour > 23) return null;
    if (hour >= 13) {
      // 24-hour clock, e.g. 18:45
      meridiem = 'PM';
      hour -= 12;
    } else if (hour === 0) {
      meridiem = 'AM';
      hour = 12;
    } else {
      // Bare 12-hour time: meridiem from the column it sits in.
      meridiem = (columnKey && COLUMN_MERIDIEM[columnKey]) || (hour < 7 ? 'AM' : 'PM');
    }
  }
  const minutes = (meridiem === 'PM' && hour !== 12 ? hour + 12 : meridiem === 'AM' && hour === 12 ? 0 : hour) * 60 + min;
  return { value: `${hour}:${String(min).padStart(2, '0')} ${meridiem}`, minutes, explicitMeridiem, corrected };
}

/**
 * Parse a date at the start of a line. Handles:
 *   1-Jan, 01-Jan-2027, Jan 1, 1 Jan 2027, 01/01/2027, 2027-01-01, 1/1/27
 * Returns { month, day, year (or null), raw, endIndex } or null.
 * Slash dates are read month-first (North-American flyers) unless the
 * first number is > 12, in which case day-first; that ambiguity is
 * reported via `ambiguous: true`.
 */
export function parseDateToken(text) {
  const t = text.replace(/^\s+/, '');
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (m) {
    return { year: +m[1], month: +m[2], day: +m[3], raw: m[0], endIndex: m[0].length, ambiguous: false };
  }
  m = t.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})\b/);
  if (m) {
    const a = +m[1]; const b = +m[2];
    let year = +m[3];
    if (year < 100) year += 2000;
    if (a > 12 && b <= 12) return { year, month: b, day: a, raw: m[0], endIndex: m[0].length, ambiguous: false };
    if (a <= 12 && b > 12) return { year, month: a, day: b, raw: m[0], endIndex: m[0].length, ambiguous: false };
    // Both <= 12: month-first, flagged ambiguous.
    return { year, month: a, day: b, raw: m[0], endIndex: m[0].length, ambiguous: true };
  }
  m = t.match(/^(\d{1,2})(?:st|nd|rd|th)?[-\s]+([A-Za-z]{3,9})(?:[-\s,]+(\d{2,4}))?\b/);
  if (m && MONTHS[m[2].slice(0, 3).toLowerCase()]) {
    const year = m[3] ? (+m[3] < 100 ? +m[3] + 2000 : +m[3]) : null;
    return { year, month: MONTHS[m[2].slice(0, 3).toLowerCase()], day: +m[1], raw: m[0], endIndex: m[0].length, ambiguous: false };
  }
  m = t.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:[,\s]+(\d{2,4}))?\b/);
  if (m && MONTHS[m[1].slice(0, 3).toLowerCase()]) {
    const year = m[3] ? (+m[3] < 100 ? +m[3] + 2000 : +m[3]) : null;
    return { year, month: MONTHS[m[1].slice(0, 3).toLowerCase()], day: +m[2], raw: m[0], endIndex: m[0].length, ambiguous: false };
  }
  return null;
}

function validDate(month, day) {
  return month >= 1 && month <= 12 && day >= 1 && day <= 31;
}

/* ------------------------------------------------------------------ */
/* Line building                                                       */
/* ------------------------------------------------------------------ */

/**
 * Group pdf.js text items into lines. Items carry transform [a,b,c,d,x,y]
 * (PDF y grows upward). Items within `yTolerance` points are one line —
 * this also merges the split rows in the original 2027 PDF, where one
 * printed row is drawn in two passes ~2pt apart.
 * Returns lines: { y, items: [{str, x0, x1}], text, charX: [x per char] }
 */
export function itemsToLines(items, yTolerance = 4) {
  const cleaned = (items || [])
    .filter((it) => it && typeof it.str === 'string' && it.str.trim() !== '')
    .map((it) => {
      // pdf.js items: transform [a,b,c,d,x,y] + width.
      // OCR words: { str, x0, x1, y } with real bbox coordinates.
      const x = Array.isArray(it.transform) ? it.transform[4]
        : typeof it.x0 === 'number' ? it.x0 : it.x ?? 0;
      const y = Array.isArray(it.transform) ? it.transform[5]
        : typeof it.y === 'number' ? it.y : 0;
      const w = typeof it.width === 'number' ? it.width
        : typeof it.x1 === 'number' ? it.x1 - x
        : it.str.length * 6;
      return { str: it.str, x0: x, x1: x + w, y };
    })
    .sort((a, b) => b.y - a.y || a.x0 - b.x0);
  const lines = [];
  for (const it of cleaned) {
    const line = lines.find((l) => Math.abs(l.y - it.y) <= yTolerance);
    if (line) {
      line.items.push(it);
    } else {
      lines.push({ y: it.y, items: [it] });
    }
  }
  return lines.map((l) => finishLine(l.items, l.y));
}

/** Build lines from plain text (pdftotext / OCR output). x = char index. */
export function textToLines(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((raw) => {
      const items = [];
      const re = /\S+/g;
      let m;
      while ((m = re.exec(raw))) {
        items.push({ str: m[0], x0: m.index, x1: m.index + m[0].length, y: 0 });
      }
      return finishLine(items, 0, raw);
    })
    .filter((l) => l.text.trim() !== '');
}

function finishLine(items, y, rawText = null) {
  items.sort((a, b) => a.x0 - b.x0);
  let text = '';
  const charX = [];
  for (const it of items) {
    if (text.length > 0) {
      // Keep a space gap when items are separated (preserves columns).
      const gap = it.x0 - (items[items.indexOf(it) - 1]?.x1 ?? it.x0);
      const spaces = rawText === null ? (gap > 2 ? 1 : 0) : 0;
      for (let i = 0; i < spaces; i++) {
        text += ' ';
        charX.push((charX[charX.length - 1] ?? it.x0) + 1);
      }
    }
    const start = text.length;
    text += it.str;
    for (let i = 0; i < it.str.length; i++) {
      charX.push(it.x0 + (i / Math.max(1, it.str.length)) * (it.x1 - it.x0));
    }
    void start;
  }
  if (rawText !== null) {
    text = rawText;
    charX.length = 0;
    for (let i = 0; i < text.length; i++) charX.push(i);
  }
  return { y, items, text, charX };
}

/* ------------------------------------------------------------------ */
/* Column detection                                                    */
/* ------------------------------------------------------------------ */

const HEADER_WORDS = {
  date: /^date$/i, day: /^day$/i, fajr: /^fajr$/i, sunrise: /^sunrise$/i,
  zuhr: /^zuhr$/i, asr: /^['`‘]?asr$/i, sunset: /^sunset$/i,
  maghrib: /^maghrib$/i, ishaa: /^['`‘]?ishaa['’]?$/i
};

/** Find the header line and return columns [{key, x0}] or null. */
export function detectColumns(lines) {
  for (const line of lines) {
    const lower = line.text.toLowerCase();
    if (!/fajr/.test(lower) || !/maghrib/.test(lower)) continue;
    const cols = [];
    for (const it of line.items) {
      const word = it.str.replace(/['`‘’]/g, '');
      for (const [key, re] of Object.entries(HEADER_WORDS)) {
        if (re.test(word) && !cols.some((c) => c.key === key)) {
          cols.push({ key, x0: it.x0 });
        }
      }
    }
    if (cols.some((c) => c.key === 'fajr') && cols.some((c) => c.key === 'maghrib')) {
      cols.sort((a, b) => a.x0 - b.x0);
      // Fill any missing column by interpolating neighbours (OCR headers
      // sometimes lose a word); fall back to even spacing.
      const present = new Map(cols.map((c) => [c.key, c.x0]));
      const ordered = COLUMN_KEYS.filter((k) => k !== 'date' && k !== 'day');
      const gaps = [];
      for (let i = 1; i < cols.length; i++) gaps.push(cols[i].x0 - cols[i - 1].x0);
      const medianGap = gaps.length ? gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)] : 60;
      const full = [];
      let lastX = null;
      for (const key of ['date', 'day', ...ordered]) {
        if (present.has(key)) {
          lastX = present.get(key);
          full.push({ key, x0: lastX });
        } else if (lastX !== null) {
          lastX += medianGap;
          full.push({ key, x0: lastX, estimated: true });
        }
      }
      return full;
    }
  }
  return null;
}

/** Column for an x position: boundaries are midpoints between starts. */
function columnAtX(columns, x) {
  if (!columns || columns.length === 0) return null;
  for (let i = 0; i < columns.length; i++) {
    const start = columns[i].x0;
    const next = columns[i + 1] ? columns[i + 1].x0 : Infinity;
    const boundary = i === 0 ? -Infinity : (columns[i - 1].x0 + start) / 2;
    const end = next === Infinity ? Infinity : (start + next) / 2;
    if (x >= boundary && x < end) return columns[i].key;
  }
  return columns[columns.length - 1].key;
}

/**
 * Cluster time-token x positions into the 7 prayer columns. Columnar
 * tables keep each prayer's tokens at (nearly) one x across rows, while
 * the header itself can sit several points/chars off the data (pdftotext
 * page 2 is shifted vs page 1) — so clustering the tokens is more
 * reliable than the header. Clusters with only a couple of members are
 * stray annotations (e.g. a handwritten "8:45" past the 'Ishaa' column)
 * and are dropped. Returns [{key, centre}] or null when the token
 * positions do not form exactly 7 solid columns.
 */
function clusterColumns(allTokens, numRows) {
  const xs = allTokens.map((t) => t.x).sort((a, b) => a - b);
  if (xs.length < PRAYER_KEYS.length) return null;
  const clusters = [];
  let cur = [xs[0]];
  for (let i = 1; i < xs.length; i++) {
    if (xs[i] - xs[i - 1] > 8) {
      clusters.push(cur);
      cur = [xs[i]];
    } else {
      cur.push(xs[i]);
    }
  }
  clusters.push(cur);
  const minCount = Math.max(2, Math.floor(numRows * 0.25));
  const kept = clusters
    .filter((c) => c.length >= minCount)
    .map((c) => ({ centre: c.reduce((a, b) => a + b, 0) / c.length, count: c.length }));
  if (kept.length !== PRAYER_KEYS.length) return null;
  const gaps = [];
  for (let i = 1; i < kept.length; i++) gaps.push(kept[i].centre - kept[i - 1].centre);
  const medianGap = gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)];
  return {
    columns: kept.map((c, i) => ({ key: PRAYER_KEYS[i], centre: c.centre })),
    tolerance: Math.max(8, 0.25 * medianGap)
  };
}

/* ------------------------------------------------------------------ */
/* Main parse                                                          */
/* ------------------------------------------------------------------ */

/**
 * Parse timetable lines.
 * @param {Array} lines — from itemsToLines() or textToLines()
 * @param {Object} opts — { year, source: 'pdf'|'image-ocr'|'text' }
 * @returns {Object} { meta, rows, warnings, summary }
 */
export function parseTimetableLines(lines, opts = {}) {
  const source = opts.source || 'text';
  const warnings = [];
  const year = detectYear(lines, opts.year);

  const columns = detectColumns(lines);
  const useColumns = !!columns;
  if (!columns) {
    warnings.push({
      type: 'no-header',
      message: 'No Fajr/Maghrib header row found — times are assigned by order, not by column. Check every row.'
    });
  }

  // Pass 1 — find data rows and collect their time tokens (unassigned).
  const rows = [];
  const combinedAnnotations = []; // { partner, y, x, lineIndex, text }
  const pendingRows = [];

  lines.forEach((line, li) => {
    const date = parseDateToken(line.text);
    if (date && validDate(date.month, date.day)) {
      const row = {
        dateParts: { month: date.month, day: date.day, year: date.year, ambiguous: !!date.ambiguous },
        day: null,
        cells: {},
        lineIndex: li,
        y: line.y,
        lineText: line.text,
        stray: [],
        confidence: 'high'
      };
      for (const k of PRAYER_KEYS) row.cells[k] = { value: '', confidence: 'low', note: 'not found' };

      // Day token right after the date.
      const afterDate = line.text.slice(date.endIndex);
      const dayMatch = afterDate.match(/^\s*([A-Za-z]{3,9})\*?/);
      if (dayMatch && DAYS.includes(dayMatch[1].slice(0, 3).toLowerCase())) {
        row.day = dayMatch[1].slice(0, 3).charAt(0).toUpperCase() + dayMatch[1].slice(1, 3).toLowerCase();
      }

      // Time tokens with x positions (assignment happens after clustering).
      const timeRe = source === 'image-ocr' ? TIME_RE_OCR : TIME_RE;
      timeRe.lastIndex = 0;
      let m;
      const tokens = [];
      while ((m = timeRe.exec(line.text))) {
        const centre = (line.charX[m.index] + line.charX[Math.min(m.index + m[0].length - 1, line.charX.length - 1)]) / 2;
        tokens.push({ raw: m[0], index: m.index, x: centre });
      }
      row.tokens = tokens;
      pendingRows.push(row);
    } else {
      // A line that LOOKS like a date row but did not parse ("42-Nov":
      // OCR misread the day) — warn so the user can add the row by hand.
      if (/^\s*\d{1,2}\s*[-/]\s*[A-Za-z]{3}/.test(line.text)) {
        warnings.push({
          type: 'unparsed-date',
          message: `A row starting "${line.text.trim().slice(0, 28)}" could not be read as a date — check it and add the row by hand if it is a real timetable row.`
        });
      }
      // Non-row line: look for a merged "Combined with ..." annotation.
      // The partner word may be missing/garbled in OCR ("Combined with
      // oo", "zunrprayer"), so an annotation without a readable partner
      // is kept with partner null and resolved by column in Pass 3.
      const cm = line.text.match(/combined\s+with\s+(zuhr|maghrib)/i);
      const frag = line.text.match(/\b(zuhr|maghrib)\s+prayer\b/i);
      const short = line.text.trim().length < 45;
      if (/combined/i.test(line.text) && short && !/can be|provision|combining/i.test(line.text)) {
        combinedAnnotations.push({
          partner: cm ? cm[1].toLowerCase() : null, y: line.y, x: line.items[0]?.x0 ?? 0,
          lineIndex: li, text: line.text.trim()
        });
      } else if (frag && short && /combined|prayer/i.test(line.text)) {
        combinedAnnotations.push({
          partner: frag[1].toLowerCase(), y: line.y, x: line.items[0]?.x0 ?? 0,
          lineIndex: li, text: line.text.trim(), fragment: true
        });
      }
    }
  });

  // Column assignment: cluster token x positions into the 7 prayer
  // columns; fall back to the header, then to plain order.
  const allTokens = pendingRows.flatMap((r) => r.tokens);
  const clustered = clusterColumns(allTokens, pendingRows.length);
  for (const row of pendingRows) {
    const seenColumn = new Map();
    for (const tok of row.tokens) {
      let colKey = null;
      if (clustered) {
        let best = null;
        let bestDist = Infinity;
        for (const c of clustered.columns) {
          const d = Math.abs(tok.x - c.centre);
          if (d < bestDist) { bestDist = d; best = c; }
        }
        if (best && bestDist <= clustered.tolerance) colKey = best.key;
      }
      if (!colKey && useColumns) colKey = columnAtX(columns, tok.x);
      if (!colKey || !PRAYER_KEYS.includes(colKey)) {
        // Order-based fallback: nth time token -> nth prayer.
        const n = row.tokens.indexOf(tok);
        colKey = PRAYER_KEYS[n] || null;
      }
      if (!colKey) {
        row.stray.push(tok.raw);
        continue;
      }
      if (seenColumn.has(colKey)) {
        // Second token in the same column: keep the first (printed
        // value); the extra one is usually a handwritten correction.
        row.stray.push(tok.raw);
        continue;
      }
      seenColumn.set(colKey, tok);
      const parsed = normaliseTimeToken(tok.raw, colKey);
      if (!parsed) {
        row.cells[colKey] = { value: '', confidence: 'low', note: `unparsable time "${tok.raw}"` };
        continue;
      }
      let conf = 'high';
      let note = '';
      if (source === 'image-ocr') conf = 'medium';
      if (!parsed.explicitMeridiem) {
        conf = conf === 'high' ? 'medium' : conf;
        note = 'no AM/PM in source — meridiem from column';
      }
      if (!/[:.]/.test(tok.raw)) {
        // OCR lost the separator ("604m"): repaired, must be verified.
        conf = 'low';
        note = 'OCR read the time without a separator — verify';
      }
      if (parsed.corrected) {
        conf = 'low';
        note = 'OCR character corrected — verify';
      }
      row.cells[colKey] = { value: parsed.value, confidence: conf, note };
    }

    // Anything after the last assigned token that still looks like a
    // time or a note (e.g. "8:45", "8:30 or 8:15") is a stray
    // annotation, not a cell value.
    const lastTokEnd = row.tokens.length
      ? row.tokens[row.tokens.length - 1].index + row.tokens[row.tokens.length - 1].raw.length
      : 0;
    const tail = row.lineText.slice(lastTokEnd).trim();
    if (tail && /(\d|or|correction)/i.test(tail)) {
      const tailClean = tail.replace(/^[^\dA-Za-z]+/, '').trim();
      if (tailClean && !row.stray.includes(tailClean)) row.stray.push(tailClean);
    }
    delete row.tokens;
    rows.push(row);
  }

  // Row spacing (median gap between consecutive data rows) scales the
  // "nearby line" and "merged-cell span" windows: ~18pt in a PDF text
  // layer, ~50px in 200-dpi OCR. Fixed point windows would miss the
  // merged-cell text in OCR output.
  const rowYs = rows.map((r) => r.y).sort((a, b) => a - b);
  const gaps = [];
  for (let i = 1; i < rowYs.length; i++) gaps.push(rowYs[i] - rowYs[i - 1]);
  const rowSpacing = gaps.length ? gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)] : 18;
  const nearbyWindow = Math.max(26, 0.6 * rowSpacing);
  // 1.6 spacings: a merged-cell annotation often sits on a row that
  // Pass 2 already filled, i.e. just outside the remaining blank run
  // (one row away). The partner/column checks still guard the match.
  const spanWindow = Math.max(24, 1.6 * rowSpacing);

  // Pass 2 — row-local combined cells ("Combined with Zuhr" printed on
  // the row itself, or a "Zuhr Prayer"/"Maghrib Prayer" fragment in it).
  // A fill found here also seeds the span pass below: the merged cell in
  // the real flyer spans many rows, and the fragment often only survives
  // on one of them (the rest of the run has empty cells).
  for (const row of rows) {
    for (const colKey of ['asr', 'ishaa']) {
      if (row.cells[colKey].value) continue;
      const expected = colKey === 'asr' ? 'zuhr' : 'maghrib';
      const partner = partnerFromText(row.lineText) ||
        partnerFromNearbyLines(lines, row.lineIndex, row.y, nearbyWindow);
      let fill = partner === expected;
      let note = 'merged "Combined with" cell — verify';
      if (!fill) {
        // OCR garbles the merged-cell text ("zunrprayer", "mecnnn
        // prayer", "Combined with oo"), so the partner word is often
        // unreadable — but the blank column itself says which prayer it
        // combines with. Fill only when this is the row's ONLY blank
        // cell among 'Asr/'Ishaa' and the row (or a line next to it)
        // mentions a combined/prayer cell.
        const blanks = ['asr', 'ishaa'].filter((k) => !row.cells[k].value);
        if (blanks.length === 1 && blanks[0] === colKey &&
          (combinedNearby(lines, row.lineIndex, row.y, nearbyWindow) ||
            /\bprayer\b/i.test(row.lineText))) {
          fill = true;
          note = 'merged "Combined with" cell (OCR text garbled) — verify';
        }
      }
      if (!fill) continue;
      row.cells[colKey] = {
        value: COMBINED_STRINGS[expected],
        confidence: 'low',
        note
      };
      combinedAnnotations.push({
        partner: expected, y: row.y, x: 0, lineIndex: row.lineIndex,
        text: row.lineText.trim(), synthetic: true
      });
    }
  }

  // Pass 3 — merged cells spanning many rows. A "Combined with X"
  // annotation vertically inside a run of blank cells in that column
  // fills the whole run (the flyer's summer/winter merged cells).
  for (const colKey of ['asr', 'ishaa']) {
    const expected = colKey === 'asr' ? 'zuhr' : 'maghrib';
    let run = [];
    const flushRun = () => {
      if (run.length === 0) return;
      const yTop = Math.max(...run.map((r) => r.y));
      const yBottom = Math.min(...run.map((r) => r.y));
      const ann = combinedAnnotations.find((a) => {
        if (a.y > yTop + spanWindow || a.y < yBottom - spanWindow) return false;
        if (a.partner === expected) return true;
        if (a.partner !== null) return false;
        // Partner word unreadable (OCR garble): use the annotation's x
        // position — "Combined with ..." sitting in the 'Ishaa' column
        // belongs to 'Ishaa', one in the 'Asr' column to 'Asr'.
        if (!clustered) return true;
        const col = clustered.columns.find((c) => c.key === colKey);
        return col ? Math.abs(a.x - col.centre) <= clustered.tolerance * 1.5 : true;
      });
      if (ann) {
        for (const r of run) {
          if (!r.cells[colKey].value) {
            r.cells[colKey] = {
              value: COMBINED_STRINGS[expected],
              confidence: 'low',
              note: 'merged "Combined with" cell spanning rows — verify'
            };
          }
        }
        ann.used = true;
      }
      run = [];
    };
    for (const row of rows) {
      if (!row.cells[colKey].value) run.push(row);
      else flushRun();
    }
    flushRun();
  }

  // Pass 4 — finalise rows: dates, labels, confidence, warnings.
  const seenDates = new Set();
  const finalRows = [];
  for (const row of rows) {
    const y = row.dateParts.year || year;
    const dateStr = `${y}-${String(row.dateParts.month).padStart(2, '0')}-${String(row.dateParts.day).padStart(2, '0')}`;
    if (seenDates.has(dateStr)) {
      warnings.push({ type: 'duplicate-date', date: dateStr, message: `Duplicate row for ${dateStr} — kept the first.` });
      continue;
    }
    seenDates.add(dateStr);
    const missing = PRAYER_KEYS.filter((k) => !row.cells[k].value);
    let conf = 'high';
    for (const k of PRAYER_KEYS) {
      if (row.cells[k].confidence === 'low') { conf = 'low'; break; }
      if (row.cells[k].confidence === 'medium') conf = 'medium';
    }
    if (missing.length > 0) conf = 'low';
    if (row.dateParts.ambiguous) {
      conf = 'low';
      warnings.push({ type: 'ambiguous-date', date: dateStr, message: `Date "${row.lineText.trim().slice(0, 20)}" is ambiguous (day/month) — read month-first. Check it.` });
    }
    for (const s of row.stray) {
      warnings.push({
        type: 'stray-annotation', date: dateStr,
        message: `Possible handwritten note on the ${dateStr} row: "${s}" — the printed value was kept. Check the row and correct it if the note is a correction.`
      });
    }
    finalRows.push({
      date: dateStr,
      label: `${MONTH_NAMES[row.dateParts.month - 1]} ${row.dateParts.day}`,
      day: row.day,
      cells: row.cells,
      confidence: conf,
      missing
    });
  }
  finalRows.sort((a, b) => a.date.localeCompare(b.date));

  const lowConfidenceCells = finalRows.reduce(
    (n, r) => n + PRAYER_KEYS.filter((k) => r.cells[k].confidence === 'low').length, 0);
  const rowsWithMissing = finalRows.filter((r) => r.missing.length > 0);

  return {
    meta: {
      year,
      yearSource: detectYearSource(lines, opts.year),
      title: detectTitle(lines),
      source,
      columnsDetected: useColumns
    },
    rows: finalRows,
    warnings,
    summary: {
      rowsParsed: finalRows.length,
      lowConfidenceCells,
      rowsWithMissing: rowsWithMissing.length,
      missingCells: rowsWithMissing.reduce((n, r) => n + r.missing.length, 0),
      missingRows: rowsWithMissing.map((r) => ({ date: r.date, missing: r.missing }))
    }
  };
}

function partnerFromText(text) {
  const m = text.match(/combined\s+with\s+(zuhr|maghrib)/i) ||
            text.match(/\b(zuhr|maghrib)\s+prayer\b/i);
  return m ? m[1].toLowerCase() : null;
}

function combinedNearby(lines, lineIndex, y, windowPx = 26) {
  for (let d = 0; d <= 2; d++) {
    for (const li of [lineIndex - d, lineIndex + d]) {
      const line = lines[li];
      if (!line || Math.abs(line.y - y) > windowPx) continue;
      if (/combined/i.test(line.text) && !/can be|provision|combining/i.test(line.text)) return true;
    }
  }
  return false;
}

function partnerFromNearbyLines(lines, lineIndex, y, windowPx = 26) {
  for (let d = 1; d <= 2; d++) {
    for (const li of [lineIndex - d, lineIndex + d]) {
      const line = lines[li];
      if (!line || Math.abs(line.y - y) > windowPx) continue;
      const p = partnerFromText(line.text);
      if (p) return p;
    }
  }
  return null;
}

function detectYear(lines, optYear) {
  if (optYear) return optYear;
  // Title line first ("Prayer Timings for Baitul Islam Mosque - 2027"),
  // then the most common 20xx year anywhere in the document — a single
  // OCR misread ("2027" -> "2026") must not win over the rest.
  for (const line of lines) {
    if (/prayer timings/i.test(line.text)) {
      const m = line.text.match(/20\d\d/);
      if (m) return parseInt(m[0], 10);
    }
  }
  const counts = {};
  for (const line of lines) {
    for (const m of line.text.match(/20\d\d/g) || []) {
      counts[m] = (counts[m] || 0) + 1;
    }
  }
  const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  if (best) return parseInt(best[0], 10);
  return new Date().getFullYear();
}

function detectYearSource(lines, optYear) {
  if (optYear) return 'option';
  for (const line of lines) {
    if (/20\d\d/.test(line.text)) return 'detected';
  }
  return 'assumed';
}

function detectTitle(lines) {
  for (const line of lines) {
    if (/prayer timings/i.test(line.text)) return line.text.trim();
  }
  return '';
}

/** Parse plain text (pdftotext / OCR output). Splits on form feeds: one
 *  page at a time, because two pages share the same y/column geometry
 *  and must never be merged into one line set. */
export function parseTimetableText(text, opts = {}) {
  const pages = String(text || '').split(/\f/).filter((p) => p.trim() !== '');
  return parseTimetablePages(pages.map((p) => textToLines(p)), opts);
}

/** Parse pdf.js text-content items for a SINGLE page. */
export function parseTimetableItems(items, opts = {}) {
  return parseTimetableLines(itemsToLines(items), opts);
}

/**
 * Parse several pages (each an array of pdf.js items, or an array of
 * lines from textToLines). Rows, warnings and the summary are merged;
 * the year/title come from the first page that has them.
 */
export function parseTimetablePages(pages, opts = {}) {
  const yTolerance = opts.yTolerance ?? 4;
  const parsedPages = pages.map((page) => {
    const lines = Array.isArray(page) && page.length > 0 && typeof page[0] === 'object' && 'str' in page[0]
      ? itemsToLines(page, yTolerance)
      : page;
    return parseTimetableLines(lines, opts);
  });
  const rows = [];
  const warnings = [];
  let meta = null;
  for (const p of parsedPages) {
    rows.push(...p.rows);
    warnings.push(...p.warnings);
    if (!meta) meta = p.meta;
    else if (meta.yearSource !== 'detected' && p.meta.yearSource === 'detected') meta = p.meta;
  }
  rows.sort((a, b) => a.date.localeCompare(b.date));
  // De-duplicate across pages (same date printed twice).
  const seen = new Set();
  const deduped = [];
  for (const r of rows) {
    if (seen.has(r.date)) {
      warnings.push({ type: 'duplicate-date', date: r.date, message: `Duplicate row for ${r.date} — kept the first.` });
      continue;
    }
    seen.add(r.date);
    deduped.push(r);
  }
  const lowConfidenceCells = deduped.reduce(
    (n, r) => n + PRAYER_KEYS.filter((k) => r.cells[k].confidence === 'low').length, 0);
  const rowsWithMissing = deduped.filter((r) => r.missing.length > 0);
  return {
    meta: meta || { year: opts.year || new Date().getFullYear(), yearSource: 'assumed', title: '', source: opts.source || 'text', columnsDetected: false },
    rows: deduped,
    warnings,
    summary: {
      rowsParsed: deduped.length,
      lowConfidenceCells,
      rowsWithMissing: rowsWithMissing.length,
      missingCells: rowsWithMissing.reduce((n, r) => n + r.missing.length, 0),
      missingRows: rowsWithMissing.map((r) => ({ date: r.date, missing: r.missing }))
    }
  };
}

/** Convert parsed rows to the app's schedule-entry shape. */
export function rowsToScheduleEntries(parsed) {
  return parsed.rows.map((r) => {
    const e = { date: r.date, label: r.label };
    for (const k of PRAYER_KEYS) e[k] = r.cells[k].value || '';
    return e;
  });
}

/**
 * Rows that block saving: any row with an empty (unparsed) time cell.
 * Returns [{ date, missing: [keys] }]. The UI lets the user fill the
 * cell, delete the row, or explicitly confirm the row as-is.
 */
export function getSaveBlockers(parsed) {
  return parsed.summary.missingRows;
}

/** Sanity checks on finished entries (warnings only, never blockers). */
export function validateEntries(entries) {
  const issues = [];
  const toMin = (s) => {
    const p = normaliseTimeToken(s || '');
    return p ? p.minutes : null;
  };
  let prev = null;
  for (const e of entries) {
    if (prev && e.date <= prev.date) {
      issues.push({ date: e.date, message: `Date ${e.date} is not after the previous row ${prev.date}.` });
    }
    prev = e;
    const fajr = toMin(e.fajr); const sunrise = toMin(e.sunrise);
    const sunset = toMin(e.sunset); const maghrib = toMin(e.maghrib);
    if (fajr !== null && sunrise !== null && fajr >= sunrise) {
      issues.push({ date: e.date, message: `Fajr (${e.fajr}) is not before Sunrise (${e.sunrise}).` });
    }
    if (sunset !== null && maghrib !== null && maghrib < sunset) {
      issues.push({ date: e.date, message: `Maghrib (${e.maghrib}) is before Sunset (${e.sunset}).` });
    }
    if (sunset !== null && maghrib !== null && maghrib - sunset > 40) {
      issues.push({ date: e.date, message: `Maghrib (${e.maghrib}) is more than 40 min after Sunset (${e.sunset}) — check it.` });
    }
  }
  return issues;
}
