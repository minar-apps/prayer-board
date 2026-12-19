// Generate the shared native timetable used by the Android widget and the
// native AlarmManager reminders from the web app's own schedule data.
//
//   node scripts/generate-timetable-json.mjs
//
// Reads src/data/schedule2026.js and src/data/schedule2027.js and writes
// android/app/src/main/assets/timetable.json. Re-run after any timetable
// change, then `npx cap sync android` (the assets folder is copied into the
// app by Capacitor sync; the file is also bundled as a plain asset).
//
// 2027: src/data/schedule2027.js exists since the Dec 2026 Play-launch
// pass (52 entries from the verified 2027 flyer). The generated file now
// holds both years (101 entries); the native code compares FULL dates,
// so 2027 dates use the 2027 table. If the 2027 file is ever removed,
// the script warns and the file falls back to 2026-only — do NOT ship a
// Play release with only that file.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outPaths = [
  join(root, 'android/app/src/main/assets/timetable.json'),
  join(root, 'public/timetable.json'),
];

function toMinutes(timeStr) {
  // "6:45 AM" -> 405 ; "Combined with Zuhr" / "Combined with Maghrib" -> null
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(timeStr.trim());
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (/pm/i.test(m[3]) && h !== 12) h += 12;
  if (/am/i.test(m[3]) && h === 12) h = 0;
  return h * 60 + min;
}

function combinedWith(timeStr) {
  const m = /^Combined with (\w+)$/i.exec(timeStr.trim());
  return m ? m[1].toLowerCase() : null;
}

const tables = [];
// 2026 is the only table in the repo today.
const { TARBIYAT_2026_SCHEDULE, SCHEDULE_YEAR, SCHEDULE_SOURCE_URL } =
  await import('../src/data/schedule2026.js');
tables.push({ year: SCHEDULE_YEAR ?? 2026, source: SCHEDULE_SOURCE_URL ?? '', entries: TARBIYAT_2026_SCHEDULE });

// 2027: picked up automatically once src/data/schedule2027.js exists.
try {
  const s2027 = await import('../src/data/schedule2027.js');
  const table = s2027.TARBIYAT_2027_SCHEDULE ?? s2027.default;
  if (Array.isArray(table) && table.length) {
    tables.push({ year: s2027.SCHEDULE_YEAR ?? 2027, source: s2027.SCHEDULE_SOURCE_URL ?? '', entries: table });
  }
} catch {
  // No 2027 table yet — see the note at the top of this file.
}

const entries = [];
for (const { year, source, entries: rows } of tables) {
  for (const row of rows) {
    const prayers = {};
    for (const key of ['fajr', 'zuhr', 'asr', 'maghrib', 'ishaa']) {
      const raw = row[key];
      prayers[key] = {
        display: raw,
        minutes: toMinutes(raw),
        combinedWith: combinedWith(raw),
      };
    }
    entries.push({
      date: row.date,
      year,
      label: row.label,
      sunrise: { display: row.sunrise, minutes: toMinutes(row.sunrise) },
      sunset: { display: row.sunset, minutes: toMinutes(row.sunset) },
      prayers,
    });
  }
}

const out = {
  generatedAt: new Date().toISOString(),
  generatedBy: 'scripts/generate-timetable-json.mjs',
  mosque: 'Baitul Ghaffar',
  address: '5420 Kirby Rd, Kleinburg, ON',
  timezone: 'America/Toronto',
  // Friday Jumu'ah replaces Zuhr at 1:30 PM (web: JUMUAH_DEFAULT_MIN = 13:30).
  jumuahMinutes: 13 * 60 + 30,
  jumuahLabel: "Jumu'ah",
  yearsIncluded: tables.map((t) => t.year),
  sources: [...new Set(tables.map((t) => t.source).filter(Boolean))],
  ramadanNote:
    'Ramadan 2027 (Feb 8–Mar 9): the 2027 flyer provides NO Ramadan times, only the notice that separate timings will be provided; Eidul Fitr is Mar 10, 2027. Per Musty (2026-12-05) normal times keep running in the window and reminders are NOT paused — the notice is a small card in the app only — until a Ramadan timetable is uploaded. (2026: Feb 19–Mar 19 follows the Ramadan timetable, regular table resumes Mar 20.)',
  entries,
};

const payload = JSON.stringify(out, null, 2) + '\n';
for (const outPath of outPaths) {
  writeFileSync(outPath, payload);
  console.log(`Wrote ${outPath}: ${entries.length} entries, years [${out.yearsIncluded.join(', ')}]`);
}

// Keep the compact embedded timetable inside public/widgets/PrayerBoardWidget.js in sync
const widgetScriptPath = join(root, 'public/widgets/PrayerBoardWidget.js');
if (existsSync(widgetScriptPath)) {
  const startMarker = '// __EMBEDDED_TIMETABLE_START__';
  const endMarker = '// __EMBEDDED_TIMETABLE_END__';
  const src = readFileSync(widgetScriptPath, 'utf8');
  const startIdx = src.indexOf(startMarker);
  const endIdx = src.indexOf(endMarker);
  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    const compactRows = entries.map((e) => [
      e.date,
      e.sunrise.minutes,
      e.sunset.minutes,
      e.prayers.fajr.minutes ?? e.prayers.fajr.combinedWith,
      e.prayers.zuhr.minutes ?? e.prayers.zuhr.combinedWith,
      e.prayers.asr.minutes ?? e.prayers.asr.combinedWith,
      e.prayers.maghrib.minutes ?? e.prayers.maghrib.combinedWith,
      e.prayers.ishaa.minutes ?? e.prayers.ishaa.combinedWith,
    ]);
    const lines = compactRows.map((r) => '  ' + JSON.stringify(r) + ',');
    const block =
      startMarker +
      '\nconst EMBEDDED_JUMUAH_MINUTES = ' +
      JSON.stringify(out.jumuahMinutes) +
      ';\nconst EMBEDDED_ROWS = [\n' +
      lines.join('\n') +
      '\n];\n' +
      endMarker;
    const updated = src.slice(0, startIdx) + block + src.slice(endIdx + endMarker.length);
    writeFileSync(widgetScriptPath, updated);
    console.log(`Updated embedded timetable in ${widgetScriptPath}: ${compactRows.length} rows`);
  }
}

if (!out.yearsIncluded.includes(2027)) {
  console.warn('WARNING: no 2027 table — do not ship a Play release with this file alone.');
}
