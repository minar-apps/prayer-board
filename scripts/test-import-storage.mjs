// Storage + activation logic test (Node, localStorage stubbed).
// The UI mount needs a browser DOM — that part is verified by build +
// manual browser check (see report).
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k)
};
globalThis.window = { location: { href: 'http://localhost/', reload() {} } };
globalThis.document = undefined; // keep auto-mount off (typeof document check)

const m = await import('../src/engine/timetableImport.js');
const assert = (c, msg) => { if (!c) { console.error('FAIL:', msg); process.exitCode = 1; } else console.log('ok:', msg); };

assert(m.getActiveTimetableSource() === 'official', 'default source is official');
assert(m.loadCustomTimetable() === null, 'no custom timetable initially');
const rows = [
  { date: '2027-01-01', label: 'Jan 1', fajr: '6:45 AM', sunrise: '7:52 AM', zuhr: '2:00 PM', asr: 'Combined with Zuhr', sunset: '4:51 PM', maghrib: '5:10 PM', ishaa: '7:30 PM' },
  { date: '2027-01-08', label: 'Jan 8', fajr: '6:45 AM', sunrise: '7:51 AM', zuhr: '2:00 PM', asr: '4:00 PM', sunset: '4:58 PM', maghrib: '5:15 PM', ishaa: '7:30 PM' }
];
m.saveCustomTimetable({ name: 'Baitul Islam 2027', year: 2027, rows, sourceFile: 'flyer.pdf' });
const loaded = m.loadCustomTimetable();
assert(loaded && loaded.name === 'Baitul Islam 2027' && loaded.rows.length === 2, 'save/load round-trips');
assert(m.getActiveTimetableSource() === 'official', 'saving does not auto-activate');
m.setActiveTimetableSource('custom');
// Dec 2026: custom 2027 must NOT apply yet (official still in force).
let active = m.getActiveTimetable({ officialTable: [{ date: '2026-12-25' }], forDate: new Date('2026-12-05T12:00:00') });
assert(active.source === 'official', 'custom 2027 does not apply in Dec 2026');
assert(active.customAvailable === true && active.customYear === 2027, 'custom availability reported');
// Jan 2027: custom applies.
active = m.getActiveTimetable({ officialTable: [{ date: '2026-12-25' }], forDate: new Date('2027-01-05T12:00:00') });
assert(active.source === 'custom' && active.table.length === 2 && active.name === 'Baitul Islam 2027', 'custom 2027 applies in Jan 2027');
// Preview of a 2027 date while still in 2026 also resolves to custom.
active = m.getActiveTimetable({ officialTable: [{ date: '2026-12-25' }], forDate: new Date('2027-01-05T12:00:00') });
assert(active.source === 'custom', '2027 preview date resolves to custom');
// Switch back + delete.
m.setActiveTimetableSource('official');
active = m.getActiveTimetable({ officialTable: [{ date: '2026-12-25' }], forDate: new Date('2027-01-05T12:00:00') });
assert(active.source === 'official', 'switching back to official works');
m.deleteCustomTimetable();
assert(m.loadCustomTimetable() === null, 'delete removes custom timetable');
assert(m.getActiveTimetableSource() === 'official', 'delete resets source to official');
// Corrupt stored JSON must not throw.
store.set(m.CUSTOM_TIMETABLE_KEY, '{not json');
assert(m.loadCustomTimetable() === null, 'corrupt stored timetable returns null');
console.log('storage test done');
