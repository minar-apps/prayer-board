# Timetable import — main.js patch spec (Stream 3)

Status: **for the coordinator to apply**. Stream 3 was forbidden to edit
`src/main.js`, `src/style.css` and `src/data/*` directly. Everything below
is verbatim old → new text against `feat/play-launch-fixes` @ `27b434d`
(`src/main.js`, 1,821 lines). Apply the patches in order, then run
`npm run build`.

Context: `src/engine/timetableImport.js` (new) owns the storage keys
`pb_custom_timetable_v1` / `pb_active_timetable_source` and the single
accessor `getActiveTimetable({ officialTable, forDate })`. The custom table
applies only when it is activated **and** its year matches the date being
displayed — so a 2027 table imported in December 2026 takes over
automatically on 1 Jan 2027, and previewing a 2027 date already shows it.
The import UI in the Times tab (`index.html`, `#timetable-import-section`)
only writes those two keys and reloads; it never touches `main.js` state.

After these patches the board, countdown, NOW/Next, changed-this-week
highlighting, wall bars, Times drawer, export and the Azan/.ics path all
read through `getBoardTimetable()` — because they all already read through
`computeCurrentBoardData()`, whose `table` is re-routed in Patch D, plus the
two other direct table reads in Patches E and F.

No `src/style.css` change is needed: the import UI ships a self-contained
`<style>` block in `index.html` (all classes prefixed `ti-`).

---

## Patch A — imports (top of `src/main.js`, after the `schedule2026.js` import)

Old (lines 2–7):

```js
import {
  TARBIYAT_2026_SCHEDULE,
  getActiveScheduleEntry,
  getNextScheduleChange,
  getNamazChangeEntries
} from './data/schedule2026.js';
```

New — add immediately after that block:

```js
import {
  getActiveTimetable,
  loadCustomTimetable,
  saveCustomTimetable,
  setActiveTimetableSource
} from './engine/timetableImport.js';
```

Note: `timetableImport.js` only statically imports the (light) parser.
`pdfjs-dist` and `tesseract.js` are dynamic imports inside functions, so
they stay out of the main bundle (verified: `npm run build` emits them as
separate lazy chunks).

---

## Patch B — the single accessor (insert right after the `saveState`
## function, before the `// ---- Language (English / Urdu) ----` section)

Old: (nothing — new function)

New:

```js
// Single accessor for the timetable the board displays. The uploaded
// custom timetable applies when it is activated AND its year matches
// the date being displayed (so a 2027 upload takes over on 1 Jan 2027,
// and previewing a 2027 date already shows it). The legacy JSON-import
// slot (appState.customTable) stays as the fallback "official" table.
function getBoardTimetable(forDate = new Date()) {
  return getActiveTimetable({
    officialTable: appState.customTable || TARBIYAT_2026_SCHEDULE,
    forDate
  });
}
```

---

## Patch C — one-time migration of a legacy JSON import (in `loadState`)

Old (lines 63–73):

```js
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      ...defaults,
      ...parsed,
      alarmEnabled: { ...defaults.alarmEnabled, ...(parsed.alarmEnabled || {}) }
    };
  } catch {
    return defaults;
  }
```

New:

```js
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    const merged = {
      ...defaults,
      ...parsed,
      alarmEnabled: { ...defaults.alarmEnabled, ...(parsed.alarmEnabled || {}) }
    };
    // One-time migration: a table imported with the old "Import 2027
    // JSON" button moves into the managed custom-timetable slot, so the
    // board keeps using it and the import section can show/switch it.
    if (Array.isArray(parsed.customTable) && parsed.customTable.length > 0 && !loadCustomTimetable()) {
      try {
        const year = Number(String(parsed.customTable[0].date).slice(0, 4)) || new Date().getFullYear();
        saveCustomTimetable({ name: `Imported JSON ${year}`, year, rows: parsed.customTable, sourceFile: null });
        setActiveTimetableSource('custom');
        merged.customTable = null;
      } catch {
        // Keep the legacy slot; the board still reads it as a fallback.
      }
    }
    return merged;
  } catch {
    return defaults;
  }
```

---

## Patch D — route `computeCurrentBoardData` through the accessor

This is the patch that wires the board, countdown, NOW/Next,
changed-this-week highlighting, wall bars and the Azan/.ics path: they all
read `table` / `tableEntry` from this function.

D1. Old (line 435):

```js
  const table = appState.customTable || TARBIYAT_2026_SCHEDULE;
```

New:

```js
  const activeTimetable = getBoardTimetable(activeDate);
  const table = activeTimetable.table;
```

D2. Old (lines 635–638):

```js
  const subtitle =
    appState.mode === 'tarbiyat' && tableEntry
      ? `${appState.shortAddress} • ${t('subtitle.effective')} ${tableEntry.label}`
      : `${appState.cityName} • ${t('subtitle.prescribed')}`;
```

New:

```js
  const subtitle =
    appState.mode === 'tarbiyat' && tableEntry
      ? `${appState.shortAddress} • ${t('subtitle.effective')} ${tableEntry.label}${activeTimetable.source === 'custom' ? ` • ${activeTimetable.name}` : ''}`
      : `${appState.cityName} • ${t('subtitle.prescribed')}`;
```

D3. Old (return object, lines 640–645):

```js
  return {
    now,
    activeDate,
    isFriday,
    table,
    tableEntry,
    nextChange,
```

New (one line added):

```js
  return {
    now,
    activeDate,
    isFriday,
    table,
    activeTimetable,
    tableEntry,
    nextChange,
```

---

## Patch E — Times drawer table list (`renderScheduleTableList`)

Old (line 1198):

```js
  const table = getNamazChangeEntries(appState.customTable || TARBIYAT_2026_SCHEDULE);
```

New:

```js
  const activeTimetable = getBoardTimetable();
  const table = getNamazChangeEntries(activeTimetable.table);
  const tableLabel = document.querySelector('#tab-schedule details .details-summary .card-label');
  if (tableLabel) {
    tableLabel.textContent = activeTimetable.source === 'custom'
      ? `${activeTimetable.name} — Effective Date Table`
      : '2026 Effective Date Table';
  }
```

Known limitation: the heading is set here, so switching the app language
(EN ⇄ Urdu) re-applies the i18n string until the table is rendered again.
The table *contents* are always correct; only the heading can briefly
revert. Fix later by moving the label into the i18n pass if it matters.

---

## Patch F — Export JSON (exports the *active* table)

Old:

```js
document.getElementById('btn-export-json').addEventListener('click', () => {
  const table = appState.customTable || TARBIYAT_2026_SCHEDULE;
  const blob = new Blob([JSON.stringify(table, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'tarbiyat-prayer-schedule.json';
```

New:

```js
document.getElementById('btn-export-json').addEventListener('click', () => {
  const active = getBoardTimetable();
  const table = active.table;
  const blob = new Blob([JSON.stringify(table, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = active.source === 'custom'
    ? `${active.name.replace(/\s+/g, '-').toLowerCase()}-schedule.json`
    : 'tarbiyat-prayer-schedule.json';
```

(Rest of the handler unchanged.)

---

## Patch G — JSON import writes into the managed slot

Old:

```js
document.getElementById('input-import-json').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].date && parsed[0].fajr) {
      appState.customTable = parsed;
      saveState();
      tick();
      renderScheduleTableList();
      renderOverrideRows();
      alert(`Imported ${parsed.length} effective schedule dates successfully!`);
    } else {
```

New (only the success branch changes):

```js
document.getElementById('input-import-json').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].date && parsed[0].fajr) {
      const year = Number(String(parsed[0].date).slice(0, 4)) || new Date().getFullYear();
      saveCustomTimetable({ name: `Imported JSON ${year}`, year, rows: parsed, sourceFile: file.name });
      setActiveTimetableSource('custom');
      appState.customTable = null;
      saveState();
      tick();
      renderScheduleTableList();
      renderOverrideRows();
      window.dispatchEvent(new CustomEvent('pb:timetable-changed'));
      alert(`Imported ${parsed.length} effective schedule dates successfully!`);
    } else {
```

The `pb:timetable-changed` event is what the import section listens for
(`timetableImport.js`, end of `mountTimetableImportUI`) to refresh its
status card without a reload.

---

## Patch H — Times tab source note (in `tick()`)

Old (lines 825–827):

```js
  elDrawerSubtitle.textContent = `${appState.mosqueName} • ${data.subtitle}`;
  if (data.tableEntry) elActiveEff.textContent = data.tableEntry.label;
  if (data.nextChange) elNextEff.textContent = data.nextChange.label;
```

New — add immediately after those three lines:

```js
  // When a custom timetable is active, say so under "Timing Source"
  // (the static HTML note describes the official table).
  if (data.activeTimetable && data.activeTimetable.source === 'custom') {
    const elSourceNote = document.getElementById('schedule-source-note');
    if (elSourceNote) {
      elSourceNote.textContent = `Using your uploaded timetable “${data.activeTimetable.name}” (${data.activeTimetable.year}). Switch back to the official table in “Import timetable from image / PDF” below.`;
    }
  }
```

---

## Verification after applying

1. `npm run build` passes.
2. `node scripts/test-parser.mjs` — 52/52 rows, 100% of printed cells on
   both flyer PDFs (in `~/workspace/pb-work-import/scripts/`).
3. `node scripts/test-import-storage.mjs` — activation model unit test
   (official/custom, year rollover, switch-back, delete, corrupt data).
4. In a browser: open the app → Settings → Times → “Import timetable
   from image / PDF” → upload `~/workspace/user/files/Salat-Timings-2027.pdf`
   → verify the table → Save → board reloads. Then check: the Times tab
   shows the custom timetable as active; previewing 2027-01-08 shows the
   2027 times; “Switch back to official” restores the 2026 table; the
   countdown/NOW pill follows the custom table.
5. Still to check on a real phone (not done by Stream 3): file picker and
   drag-drop on iOS/Android, OCR time on a mid-range phone, and the
   tesseract vendor files (`public/vendor/tesseract/*`, 8.4 MB) loading
   from the deployed host.
