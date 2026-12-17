/**
 * Year-aware Tarbiyat schedule store.
 *
 * FIXES the confirmed bug in src/data/schedule2026.js, where
 * getActiveScheduleEntry() / getNextScheduleChange() compared MM-DD only
 * and ignored the year — so on 2027-01-02 the app showed the 2026-01-02
 * entry (Fajr 6:45, Maghrib 5:10, Ishaa 7:30) instead of the 2027 table.
 * (The 2027-01-02 times happen to share Fajr/Maghrib/Ishaa with 2026-01-02,
 * but the active-entry DATE was wrong — it read 'Jan 2' 2026, the next-change
 * date was wrong, and from 2027-01-08 onward every time would have been
 * last year's.)
 *
 * Every comparison here is on FULL local YYYY-MM-DD strings, which compare
 * correctly with plain `<` / `<=` because ISO dates sort lexicographically.
 * Never compare MM-DD only.
 *
 * Tables are passed in as a map keyed by year, e.g.
 *   { 2026: TARBIYAT_2026_SCHEDULE, 2027: TARBIYAT_2027_SCHEDULE }
 * A single legacy array is still accepted (treated as its own year's table,
 * keyed by the year of its first entry) so existing single-table callers
 * keep working — but the year-aware map is the intended use.
 *
 * Ramadan 2027: the 2027 flyer has NO Ramadan times. Its banner reads
 * "Separate prayer timings will be provided for Ramadan from February 8 to
 * March 9, 2027" and "Eidul Fitr is on March 10, 2027". No times are
 * invented: isRamadanNoticePeriod() / getRamadanNotice() expose that notice
 * so the UI can show a small notice card alongside the regular (5-Feb)
 * times during 2027-02-08..2027-03-09, and the regular table resumes
 * 2027-03-10. MUSTY'S DECISION (2026-12-05): the notice never replaces
 * the times and never pauses reminders — normal times keep running until
 * he, or a user, uploads a Ramadan timetable via the import feature.
 * (The 2026 Ramadan note — Feb 19–Mar 19 2026, regular table resumes Mar 20
 * — lives only as a comment in schedule2026.js. It is 2026-only and is NOT
 * reproduced here; do not apply it to 2027.)
 */

import {
  TARBIYAT_2027_SCHEDULE,
  RAMADAN_2027_NOTICE_START,
  RAMADAN_2027_NOTICE_END,
  EIDUL_FITR_2027,
  RAMADAN_2027_NOTICE_TEXT,
  EIDUL_FITR_2027_TEXT
} from '../data/schedule2027.js';

/** Local YYYY-MM-DD for a Date (or pass an ISO date string straight through). */
export function toISODate(date) {
  if (typeof date === 'string') return date.slice(0, 10);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Normalise the tables argument to a { year: sortedEntries[] } map. */
export function normaliseSchedules(schedulesByYear) {
  if (Array.isArray(schedulesByYear)) {
    const year = schedulesByYear.length > 0 ? schedulesByYear[0].date.slice(0, 4) : '2026';
    return { [year]: [...schedulesByYear].sort((a, b) => a.date.localeCompare(b.date)) };
  }
  const out = {};
  for (const [year, table] of Object.entries(schedulesByYear || {})) {
    out[year] = [...(table || [])].sort((a, b) => a.date.localeCompare(b.date));
  }
  return out;
}

/** All entries across all years, in full-date order. */
export function allEntries(schedulesByYear) {
  const map = normaliseSchedules(schedulesByYear);
  return Object.keys(map)
    .sort()
    .flatMap((year) => map[year]);
}

/**
 * Active entry for a date: the latest entry whose FULL date is <= the date.
 * Selects the 2026 table for 2026 dates and the 2027 table for 2027 dates.
 * If the date falls before the first entry of its own year (e.g. 2026-01-01,
 * before the 2026 table's first entry 2026-01-02), the last entry of the
 * latest earlier year is used when one exists; otherwise the year's first
 * entry is returned rather than null.
 */
export function getActiveScheduleEntry(date = new Date(), schedulesByYear) {
  const iso = toISODate(date);
  const entries = allEntries(schedulesByYear);
  if (entries.length === 0) return null;
  let active = null;
  for (const row of entries) {
    if (row.date <= iso) active = row;
    else break;
  }
  return active || entries[0];
}

/**
 * Next schedule change after a date: the first entry whose FULL date is
 * strictly after the date, across years (so 2026-12-25 -> 2027-01-01, and
 * 2027-01-01 -> 2027-01-08). Returns null when no later entry exists
 * (e.g. after the last 2027 entry, 2027-12-31).
 */
export function getNextScheduleChange(date = new Date(), schedulesByYear) {
  const iso = toISODate(date);
  for (const row of allEntries(schedulesByYear)) {
    if (row.date > iso) return row;
  }
  return null;
}

/** True during the 2027 Ramadan notice window, 2027-02-08..2027-03-09 inclusive. */
export function isRamadanNoticePeriod(date = new Date()) {
  const iso = toISODate(date);
  return iso >= RAMADAN_2027_NOTICE_START && iso <= RAMADAN_2027_NOTICE_END;
}

/**
 * The 2027 Ramadan notice, verbatim from the flyer banner. No times are
 * invented — the flyer provides none. Returns null outside the notice
 * period only when asked with a date; with no argument it returns the
 * notice itself (for display wiring that already checked the period).
 */
export function getRamadanNotice(date) {
  if (date !== undefined && !isRamadanNoticePeriod(date)) return null;
  return {
    start: RAMADAN_2027_NOTICE_START,
    end: RAMADAN_2027_NOTICE_END,
    eid: EIDUL_FITR_2027,
    text: RAMADAN_2027_NOTICE_TEXT,
    eidText: EIDUL_FITR_2027_TEXT,
    // The regular table resumes on this date (first entry on/after Eid).
    resumesOn: EIDUL_FITR_2027,
    resumeEntry: TARBIYAT_2027_SCHEDULE.find((row) => row.date >= EIDUL_FITR_2027) || null
  };
}

/** Convenience: the bundled 2027 table's entry active on a date (2027 dates). */
export function getActive2027Entry(date = new Date()) {
  return getActiveScheduleEntry(date, { 2027: TARBIYAT_2027_SCHEDULE });
}

const ROLLOVER_PRAYER_KEYS = ['fajr', 'zuhr', 'asr', 'maghrib', 'ishaa'];

/**
 * Per-prayer rollover on the day before an effective schedule change.
 *
 * When tomorrow's active schedule entry differs from today's, each prayer
 * whose time changes tomorrow flips to tomorrow's time the very second
 * after today's prayer time starts (`currentMinutes > todayTriggerMin`).
 * Prayers whose time has not yet passed stay on today's time.
 *
 * For combined prayers (e.g. 'Asr "Combined with Zuhr" or 'Ishaa'
 * "Combined with Maghrib"), the trigger time is their partner prayer's
 * clock time today (Zuhr for 'Asr; Maghrib for 'Ishaa').
 */
export function resolvePerPrayerRollover({
  todayEntry,
  tomorrowEntry,
  currentMinutes,
  todayClockMinutes = {}
}) {
  if (!todayEntry) {
    return { displayTimes: null, rolledKeys: [] };
  }
  const displayTimes = {
    fajr: todayEntry.fajr,
    zuhr: todayEntry.zuhr,
    asr: todayEntry.asr,
    maghrib: todayEntry.maghrib,
    ishaa: todayEntry.ishaa
  };
  const rolledKeys = [];

  if (!tomorrowEntry || tomorrowEntry.date === todayEntry.date) {
    return { displayTimes, rolledKeys };
  }

  for (const key of ROLLOVER_PRAYER_KEYS) {
    if (tomorrowEntry[key] === todayEntry[key]) continue;
    let triggerMin = todayClockMinutes[key] ?? null;
    if (triggerMin === null && key === 'asr') triggerMin = todayClockMinutes.zuhr ?? null;
    if (triggerMin === null && key === 'ishaa') triggerMin = todayClockMinutes.maghrib ?? null;
    if (triggerMin !== null && currentMinutes > triggerMin) {
      displayTimes[key] = tomorrowEntry[key];
      rolledKeys.push(key);
    }
  }

  return { displayTimes, rolledKeys };
}
