/**
 * Parser test: extract text from the real 2027 flyer PDFs with pdf.js,
 * run timetableParser, and score against the verified ground truth
 * (~/workspace/salat-timings-2027/flyer_data.py -> /tmp/flyer_ground_truth.json).
 *
 * Usage: node scripts/test-parser.mjs [pdf ...]
 * Defaults to both flyer PDFs. Exit 0 only if every row is found and
 * every printed cell matches ground truth (handwritten corrections are
 * reported as warnings, not failures — see report).
 */
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import fs from 'node:fs';
import {
  parseTimetableItems, parseTimetableText, parseTimetablePages, rowsToScheduleEntries
} from '../src/engine/timetableParser.js';

const GROUND_TRUTH = JSON.parse(fs.readFileSync('/tmp/flyer_ground_truth.json', 'utf8'));
// Ground truth uses the corrected values (24-Sep Isha 8:45, 15-Oct Isha 8:15);
// the printed flyer says 8:30 / 8:00 with handwritten corrections.
const PRINTED = { '2027-09-24': { ishaa: '8:30 PM' }, '2027-10-15': { ishaa: '8:00 PM' } };
const COMBINED = { asr: 'Combined with Zuhr', ishaa: 'Combined with Maghrib' };

function expectedCell(gt, key) {
  const v = gt[key];
  if (v === null || v === undefined) return COMBINED[key];
  if (v === 'BOX') return 'Combined with Zuhr';
  return v;
}

async function extractItems(path) {
  const data = new Uint8Array(fs.readFileSync(path));
  const doc = await pdfjsLib.getDocument({ data, disableWorker: true }).promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    pages.push(tc.items);
  }
  return { pages, pageCount: doc.numPages };
}

async function testPdf(path) {
  console.log(`\n===== ${path} =====`);
  const { pages, pageCount } = await extractItems(path);
  const parsed = parseTimetablePages(pages, { source: 'pdf' });
  const entries = rowsToScheduleEntries(parsed);
  const byDate = new Map(entries.map((e) => [e.date, e]));

  console.log(`meta: year=${parsed.meta.year} (${parsed.meta.yearSource}) title="${parsed.meta.title}" pages=${pageCount}`);
  console.log(`summary: rows=${parsed.summary.rowsParsed} (expected ${GROUND_TRUTH.length}) lowConfCells=${parsed.summary.lowConfidenceCells} rowsWithMissing=${parsed.summary.rowsWithMissing} missingCells=${parsed.summary.missingCells}`);
  console.log(`warnings (${parsed.warnings.length}):`);
  for (const w of parsed.warnings) console.log(`  - [${w.type}] ${w.date || ''} ${w.message}`);

  const perPrayer = {};
  for (const k of ['fajr', 'sunrise', 'zuhr', 'asr', 'sunset', 'maghrib', 'ishaa']) perPrayer[k] = { ok: 0, bad: 0, missing: 0 };
  const failedRows = [];
  let rowsFound = 0;
  for (const gt of GROUND_TRUTH) {
    const [d, mon] = gt.date.split('-');
    const month = { Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12' }[mon];
    const dateStr = `2027-${month}-${d.padStart(2, '0')}`;
    const got = byDate.get(dateStr);
    if (!got) { failedRows.push(`${dateStr} (row missing)`); continue; }
    rowsFound++;
    const rowFails = [];
    for (const k of Object.keys(perPrayer)) {
      const exp = expectedCell(gt, k);
      if (!got[k]) { perPrayer[k].missing++; rowFails.push(`${k}: missing (expected ${exp})`); }
      else if (got[k] !== exp) {
        // Printed value differs from corrected ground truth only for the
        // two handwritten-correction rows — count separately, not as fail.
        const printed = PRINTED[dateStr]?.[k];
        if (printed && got[k] === printed) { perPrayer[k].ok++; rowFails.push(`${k}: printed ${got[k]} vs corrected ${exp} (handwritten note — see warning)`); }
        else { perPrayer[k].bad++; rowFails.push(`${k}: got ${got[k]} expected ${exp}`); }
      } else perPrayer[k].ok++;
    }
    if (rowFails.length) failedRows.push(`${dateStr}: ${rowFails.join('; ')}`);
  }
  const extra = entries.filter((e) => !GROUND_TRUTH.some((gt) => {
    const [d, mon] = gt.date.split('-');
    const month = { Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12' }[mon];
    return e.date === `2027-${month}-${d.padStart(2, '0')}`;
  }));
  console.log(`\nrows found: ${rowsFound}/${GROUND_TRUTH.length}; extra rows: ${extra.length} ${extra.map((e) => e.date).join(', ')}`);
  console.log('per-prayer cells (ok/bad/missing):');
  for (const [k, v] of Object.entries(perPrayer)) {
    const total = v.ok + v.bad + v.missing;
    console.log(`  ${k.padEnd(8)} ${v.ok}/${total} correct  bad=${v.bad} missing=${v.missing}`);
  }
  const totalBad = Object.values(perPrayer).reduce((n, v) => n + v.bad + v.missing, 0);
  console.log(`\nfailed rows (${failedRows.length}):`);
  for (const f of failedRows) console.log(`  - ${f}`);
  return { rowsFound, totalBad, failedRows, parsed };
}

// Also test the plain-text path (pdftotext -layout output) on the first pdf.
async function testPlainText() {
  const txt = fs.readFileSync('/tmp/flyer.txt', 'utf8');
  const parsed = parseTimetableText(txt, { source: 'text' });
  console.log(`\n===== plain text (pdftotext -layout, user PDF) =====`);
  console.log(`rows=${parsed.summary.rowsParsed} lowConfCells=${parsed.summary.lowConfidenceCells} rowsWithMissing=${parsed.summary.rowsWithMissing}`);
  for (const w of parsed.warnings) console.log(`  - [${w.type}] ${w.date || ''} ${w.message}`);
  return parsed;
}

const pdfs = process.argv.slice(2);
const targets = pdfs.length ? pdfs : [
  '/home/hatch/workspace/user/files/Salat-Timings-2027.pdf',
  '/home/hatch/workspace/salat-timings-2027/salat-timings-2027-v.12.01.26.b.pdf'
];
let worst = 0;
for (const p of targets) {
  const r = await testPdf(p);
  worst = Math.max(worst, r.totalBad + (52 - r.rowsFound));
}
await testPlainText();
console.log(`\nOVERALL: ${worst === 0 ? 'PASS — every printed cell matches' : `FAIL — ${worst} bad/missing cells or rows`}`);
process.exit(worst === 0 ? 0 : 1);
