// Unit-style self-checks for src/engine/scheduleStore.js (run: node tests/scheduleStore.test.mjs)
// Covers the confirmed Jan-2027 bug, DST rows, the corrected Sep/Oct Isha
// times, the Ramadan 2027 notice window, and cross-year next-change dates.
import {
  getActiveScheduleEntry,
  getNextScheduleChange,
  isRamadanNoticePeriod,
  getRamadanNotice,
  toISODate,
  resolvePerPrayerRollover
} from '../src/engine/scheduleStore.js';
import { parseTimeToMinutes } from '../src/engine/prayerMath.js';
import { TARBIYAT_2026_SCHEDULE } from '../src/data/schedule2026.js';
import {
  TARBIYAT_2027_SCHEDULE,
  SCHEDULE_YEAR
} from '../src/data/schedule2027.js';

const TABLES = { 2026: TARBIYAT_2026_SCHEDULE, 2027: TARBIYAT_2027_SCHEDULE };
const D = (iso) => new Date(`${iso}T12:00:00`);

let pass = 0;
let fail = 0;
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) pass++;
  else {
    fail++;
    console.error(`FAIL: ${name}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`);
  }
  return ok;
}

check('2027 table has 52 entries', TARBIYAT_2027_SCHEDULE.length, 52);
check('2027 SCHEDULE_YEAR', SCHEDULE_YEAR, 2027);

// --- The confirmed bug: Jan 2 2027 must come from the 2027 table ---
// (Entries take effect until the next effective date, so Sat 2027-01-02
// resolves to the Fri 2027-01-01 entry — the MM-DD bug returned 2026-01-02.)
check('2027-01-02 -> 2027-01-01 entry (not 2026-01-02)', getActiveScheduleEntry(D('2027-01-02'), TABLES).date, '2027-01-01');
check('2027-01-02 Fajr', getActiveScheduleEntry(D('2027-01-02'), TABLES).fajr, '6:45 AM');
check('2027-01-02 Maghrib', getActiveScheduleEntry(D('2027-01-02'), TABLES).maghrib, '5:10 PM');
check('2027-01-09 -> 2027-01-08 entry (not 2026-01-09)', getActiveScheduleEntry(D('2027-01-09'), TABLES).date, '2027-01-08');
check('2026-01-02 -> 2026-01-02 entry (year selection works both ways)', getActiveScheduleEntry(D('2026-01-02'), TABLES).date, '2026-01-02');
check('2026-12-25 -> 2026 entry', getActiveScheduleEntry(D('2026-12-25'), TABLES).date, '2026-12-25');
check('2026-12-25 Maghrib', getActiveScheduleEntry(D('2026-12-25'), TABLES).maghrib, '5:00 PM');
check('2027-01-01 -> Jan 1 entry (Friday change)', getActiveScheduleEntry(D('2027-01-01'), TABLES).date, '2027-01-01');
check('2027-01-01 Asr combined', getActiveScheduleEntry(D('2027-01-01'), TABLES).asr, 'Combined with Zuhr');
check('2027-01-01 sunset', getActiveScheduleEntry(D('2027-01-01'), TABLES).sunset, '4:51 PM');
check('2027-01-07 still Jan 1 entry', getActiveScheduleEntry(D('2027-01-07'), TABLES).date, '2027-01-01');
check('2027-01-08 -> Jan 8 entry', getActiveScheduleEntry(D('2027-01-08'), TABLES).date, '2027-01-08');

// --- Next-change dates (full-date, across the year boundary) ---
check('next change after 2027-01-01 is Jan 8', getNextScheduleChange(D('2027-01-01'), TABLES).date, '2027-01-08');
check('next change after 2026-12-25 is 2027-01-01', getNextScheduleChange(D('2026-12-25'), TABLES).date, '2027-01-01');
check('next change after 2027-12-31 is null', getNextScheduleChange(D('2027-12-31'), TABLES), null);
check('next change after 2026-12-31 is 2027-01-01', getNextScheduleChange(D('2026-12-31'), TABLES).date, '2027-01-01');

// --- DST rows ---
check('2027-03-14 DST-start entry', getActiveScheduleEntry(D('2027-03-14'), TABLES).date, '2027-03-14');
check('2027-03-14 Fajr 6:30 AM', getActiveScheduleEntry(D('2027-03-14'), TABLES).fajr, '6:30 AM');
check('2027-03-14 Maghrib 7:40 PM', getActiveScheduleEntry(D('2027-03-14'), TABLES).maghrib, '7:40 PM');
check('2027-11-07 DST-end entry', getActiveScheduleEntry(D('2027-11-07'), TABLES).date, '2027-11-07');
check('2027-11-07 Fajr 6:00 AM', getActiveScheduleEntry(D('2027-11-07'), TABLES).fajr, '6:00 AM');
check('2027-11-07 Asr combined', getActiveScheduleEntry(D('2027-11-07'), TABLES).asr, 'Combined with Zuhr');

// --- Corrected Isha times (flyer corrections, 1 Dec 2026) ---
check('2027-09-24 Isha 8:45 PM (corrected)', getActiveScheduleEntry(D('2027-09-24'), TABLES).ishaa, '8:45 PM');
check('2027-10-15 Isha 8:15 PM (corrected)', getActiveScheduleEntry(D('2027-10-15'), TABLES).ishaa, '8:15 PM');
check('2027-12-31 entry', getActiveScheduleEntry(D('2027-12-31'), TABLES).date, '2027-12-31');
check('2027-12-31 Maghrib 5:00 PM', getActiveScheduleEntry(D('2027-12-31'), TABLES).maghrib, '5:00 PM');
check('2027-04-30 Ishaa combined', getActiveScheduleEntry(D('2027-04-30'), TABLES).ishaa, 'Combined with Maghrib');
check('2027-08-13 Ishaa combined (last)', getActiveScheduleEntry(D('2027-08-13'), TABLES).ishaa, 'Combined with Maghrib');
check('2027-08-20 Ishaa back to 9:30 PM', getActiveScheduleEntry(D('2027-08-20'), TABLES).ishaa, '9:30 PM');

// --- Ramadan 2027 notice window (no times invented) ---
// MUSTY'S DECISION (2026-12-05): the notice is a small card only — normal
// times keep running in the window and reminders are NOT paused. The
// active entry in the window is therefore still the 5-Feb entry, and the
// next change after any window date is the Mar 10 entry.
check('2027-02-08 is notice period', isRamadanNoticePeriod(D('2027-02-08')), true);
check('2027-02-13 is notice period (notice card shows, times stay normal)', isRamadanNoticePeriod(D('2027-02-13')), true);
check('2027-02-13 active entry is still Feb 5 (normal times keep running)', getActiveScheduleEntry(D('2027-02-13'), TABLES).date, '2027-02-05');
check('2027-02-13 Fajr is the Feb 5 time, 6:15 AM', getActiveScheduleEntry(D('2027-02-13'), TABLES).fajr, '6:15 AM');
check('2027-02-13 Maghrib is the Feb 5 time, 5:55 PM', getActiveScheduleEntry(D('2027-02-13'), TABLES).maghrib, '5:55 PM');
check('2027-02-13 next change is Mar 10', getNextScheduleChange(D('2027-02-13'), TABLES).date, '2027-03-10');
check('2027-03-09 is notice period (last day)', isRamadanNoticePeriod(D('2027-03-09')), true);
check('2027-03-10 is NOT notice period (Eid, table resumes)', isRamadanNoticePeriod(D('2027-03-10')), false);
check('2027-02-07 is NOT notice period', isRamadanNoticePeriod(D('2027-02-07')), false);
check('2026-02-20 is NOT 2027 notice period (2026 Ramadan is separate)', isRamadanNoticePeriod(D('2026-02-20')), false);
const notice = getRamadanNotice(D('2027-02-13'));
check('notice text verbatim from flyer', notice.text, 'Separate prayer timings will be provided for Ramadan from February 8 to March 9, 2027');
check('notice Eid date', notice.eid, '2027-03-10');
check('notice Eid text', notice.eidText, 'Eidul Fitr is on March 10, 2027');
check('notice resumes on Mar 10 entry', notice.resumeEntry.date, '2027-03-10');
check('notice null outside period', getRamadanNotice(D('2027-03-10')), null);
check('active entry 2027-03-10 is Mar 10 (regular table resumes)', getActiveScheduleEntry(D('2027-03-10'), TABLES).date, '2027-03-10');

// --- Legacy single-table input still works ---
check('single-table legacy input', getActiveScheduleEntry(D('2027-01-02'), TARBIYAT_2027_SCHEDULE).date, '2027-01-01');
check('toISODate string passthrough', toISODate('2027-01-02T00:00:00'), '2027-01-02');

// --- Per-prayer rollover on the day before an effective date ---
const clockMins = (row) => ({
  fajr: parseTimeToMinutes(row.fajr),
  zuhr: parseTimeToMinutes(row.zuhr),
  asr: parseTimeToMinutes(row.asr),
  maghrib: parseTimeToMinutes(row.maghrib),
  ishaa: parseTimeToMinutes(row.ishaa)
});

// 1. Mid-week day (Dec 16 -> Dec 17): same entry, nothing rolls over
{
  const t = getActiveScheduleEntry(D('2026-12-16'), TABLES);
  const tm = getActiveScheduleEntry(D('2026-12-17'), TABLES);
  const r = resolvePerPrayerRollover({ todayEntry: t, tomorrowEntry: tm, currentMinutes: 23 * 60, todayClockMinutes: clockMins(t) });
  check('mid-week no rollover', r.rolledKeys, []);
}

// 2. Dec 17 -> Dec 18: Sunrise/Sunset change, Namaz times identical -> no rollover
{
  const t = getActiveScheduleEntry(D('2026-12-17'), TABLES);
  const tm = getActiveScheduleEntry(D('2026-12-18'), TABLES);
  const r = resolvePerPrayerRollover({ todayEntry: t, tomorrowEntry: tm, currentMinutes: 23 * 60, todayClockMinutes: clockMins(t) });
  check('Dec 17->18 identical namaz times -> no rollover', r.rolledKeys, []);
}

// 3. Dec 24 -> Dec 25: Maghrib changes 4:55 PM -> 5:00 PM right after 4:55:00 PM
{
  const t = getActiveScheduleEntry(D('2026-12-24'), TABLES);
  const tm = getActiveScheduleEntry(D('2026-12-25'), TABLES);
  const atExact = resolvePerPrayerRollover({ todayEntry: t, tomorrowEntry: tm, currentMinutes: 16 * 60 + 55, todayClockMinutes: clockMins(t) });
  check('Dec 24 at 4:55:00 PM Maghrib still 4:55 PM', atExact.displayTimes.maghrib, '4:55 PM');
  check('Dec 24 at 4:55:00 PM rolledKeys empty', atExact.rolledKeys, []);
  const oneSecAfter = resolvePerPrayerRollover({ todayEntry: t, tomorrowEntry: tm, currentMinutes: 16 * 60 + 55 + 1 / 60, todayClockMinutes: clockMins(t) });
  check('Dec 24 at 4:55:01 PM Maghrib flips to 5:00 PM', oneSecAfter.displayTimes.maghrib, '5:00 PM');
  check('Dec 24 at 4:55:01 PM rolledKeys = [maghrib]', oneSecAfter.rolledKeys, ['maghrib']);
  check('Dec 24 at 4:55:01 PM Ishaa stays 7:30 PM', oneSecAfter.displayTimes.ishaa, '7:30 PM');
}

// 4. Jan 7 -> Jan 8 2027: combined Asr -> 4:00 PM flips right after Zuhr (2:00:01 PM)
{
  const t = getActiveScheduleEntry(D('2027-01-07'), TABLES);
  const tm = getActiveScheduleEntry(D('2027-01-08'), TABLES);
  const atZuhr = resolvePerPrayerRollover({ todayEntry: t, tomorrowEntry: tm, currentMinutes: 14 * 60, todayClockMinutes: clockMins(t) });
  check('Jan 7 at 2:00:00 PM Asr still Combined with Zuhr', atZuhr.displayTimes.asr, 'Combined with Zuhr');
  const afterZuhr = resolvePerPrayerRollover({ todayEntry: t, tomorrowEntry: tm, currentMinutes: 14 * 60 + 1 / 60, todayClockMinutes: clockMins(t) });
  check('Jan 7 at 2:00:01 PM Asr flips to 4:00 PM', afterZuhr.displayTimes.asr, '4:00 PM');
  check('Jan 7 at 2:00:01 PM Maghrib still 5:10 PM', afterZuhr.displayTimes.maghrib, '5:10 PM');
  check('Jan 7 at 2:00:01 PM rolledKeys = [asr]', afterZuhr.rolledKeys, ['asr']);
  const afterMaghrib = resolvePerPrayerRollover({ todayEntry: t, tomorrowEntry: tm, currentMinutes: 17 * 60 + 10 + 1 / 60, todayClockMinutes: clockMins(t) });
  check('Jan 7 at 5:10:01 PM Maghrib flips to 5:15 PM', afterMaghrib.displayTimes.maghrib, '5:15 PM');
  check('Jan 7 at 5:10:01 PM rolledKeys = [asr, maghrib]', afterMaghrib.rolledKeys, ['asr', 'maghrib']);
}

// 5. Jan 21 -> Jan 22 2027: Fajr moves earlier (6:45 -> 6:30 AM) right after 6:45:00 AM
{
  const t = getActiveScheduleEntry(D('2027-01-21'), TABLES);
  const tm = getActiveScheduleEntry(D('2027-01-22'), TABLES);
  const afterFajr = resolvePerPrayerRollover({ todayEntry: t, tomorrowEntry: tm, currentMinutes: 6 * 60 + 45 + 1 / 60, todayClockMinutes: clockMins(t) });
  check('Jan 21 at 6:45:01 AM Fajr flips to 6:30 AM', afterFajr.displayTimes.fajr, '6:30 AM');
  check('Jan 21 at 6:45:01 AM Maghrib still 5:25 PM', afterFajr.displayTimes.maghrib, '5:25 PM');
  check('Jan 21 at 6:45:01 AM rolledKeys = [fajr]', afterFajr.rolledKeys, ['fajr']);
}

// 6. Cross-year Dec 31 2026 -> Jan 1 2027: Maghrib 5:00 -> 5:10 PM right after 5:00:00 PM
{
  const t = getActiveScheduleEntry(D('2026-12-31'), TABLES);
  const tm = getActiveScheduleEntry(D('2027-01-01'), TABLES);
  const afterMaghrib = resolvePerPrayerRollover({ todayEntry: t, tomorrowEntry: tm, currentMinutes: 17 * 60 + 1 / 60, todayClockMinutes: clockMins(t) });
  check('Dec 31 at 5:00:01 PM Maghrib flips to Jan 1 5:10 PM', afterMaghrib.displayTimes.maghrib, '5:10 PM');
  check('Dec 31 at 5:00:01 PM rolledKeys = [maghrib]', afterMaghrib.rolledKeys, ['maghrib']);
}

console.log(`\nscheduleStore self-checks: ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
