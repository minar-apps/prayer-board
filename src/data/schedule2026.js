/**
 * Official 2026 Prayer Timings Table from Department of Tarbiyat,
 * Ahmadiyya Muslim Jama'at Canada (tarbiyat.ca / Baitul Islam & GTA Centers).
 * Each entry takes effect on its listed date until the next effective date.
 */

export const SCHEDULE_YEAR = 2026;
export const SCHEDULE_SOURCE_URL = 'https://www.tarbiyat.ca/prayer-timings-2026/';

export const TARBIYAT_2026_SCHEDULE = [
  { date: '2026-01-02', label: 'Jan 2',  fajr: '6:45 AM', sunrise: '7:52 AM', zuhr: '2:00 PM', asr: 'Combined with Zuhr', sunset: '4:52 PM', maghrib: '5:10 PM', ishaa: '7:30 PM' },
  { date: '2026-01-09', label: 'Jan 9',  fajr: '6:45 AM', sunrise: '7:51 AM', zuhr: '2:00 PM', asr: '4:00 PM', sunset: '4:59 PM', maghrib: '5:15 PM', ishaa: '7:30 PM' },
  { date: '2026-01-16', label: 'Jan 16', fajr: '6:45 AM', sunrise: '7:48 AM', zuhr: '2:00 PM', asr: '4:00 PM', sunset: '5:07 PM', maghrib: '5:25 PM', ishaa: '7:30 PM' },
  { date: '2026-01-23', label: 'Jan 23', fajr: '6:30 AM', sunrise: '7:43 AM', zuhr: '2:00 PM', asr: '4:00 PM', sunset: '5:16 PM', maghrib: '5:35 PM', ishaa: '7:30 PM' },
  { date: '2026-01-30', label: 'Jan 30', fajr: '6:30 AM', sunrise: '7:37 AM', zuhr: '2:00 PM', asr: '4:00 PM', sunset: '5:26 PM', maghrib: '5:45 PM', ishaa: '7:30 PM' },
  { date: '2026-02-06', label: 'Feb 6',  fajr: '6:15 AM', sunrise: '7:29 AM', zuhr: '2:00 PM', asr: '4:00 PM', sunset: '5:35 PM', maghrib: '5:55 PM', ishaa: '7:30 PM' },
  { date: '2026-02-13', label: 'Feb 13', fajr: '6:15 AM', sunrise: '7:19 AM', zuhr: '2:00 PM', asr: '4:00 PM', sunset: '5:45 PM', maghrib: '6:05 PM', ishaa: '7:30 PM' },
  // Ramadan 2026 note: Feb 19 - Mar 19 follows Ramadan timetable; regular table resumes Mar 20
  { date: '2026-03-20', label: 'Mar 20', fajr: '6:15 AM', sunrise: '7:21 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '7:30 PM', maghrib: '7:50 PM', ishaa: '9:30 PM' },
  { date: '2026-03-27', label: 'Mar 27', fajr: '6:00 AM', sunrise: '7:08 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '7:39 PM', maghrib: '7:55 PM', ishaa: '9:30 PM' },
  { date: '2026-04-03', label: 'Apr 3',  fajr: '5:45 AM', sunrise: '6:55 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '7:47 PM', maghrib: '8:05 PM', ishaa: '9:30 PM' },
  { date: '2026-04-10', label: 'Apr 10', fajr: '5:30 AM', sunrise: '6:43 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '7:55 PM', maghrib: '8:15 PM', ishaa: '9:30 PM' },
  { date: '2026-04-17', label: 'Apr 17', fajr: '5:30 AM', sunrise: '6:31 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '8:04 PM', maghrib: '8:20 PM', ishaa: '9:30 PM' },
  { date: '2026-04-24', label: 'Apr 24', fajr: '5:15 AM', sunrise: '6:20 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '8:12 PM', maghrib: '8:30 PM', ishaa: '9:30 PM' },
  { date: '2026-05-01', label: 'May 1',  fajr: '5:00 AM', sunrise: '6:09 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:21 PM', maghrib: '8:40 PM', ishaa: 'Combined with Maghrib' },
  { date: '2026-05-08', label: 'May 8',  fajr: '5:00 AM', sunrise: '6:00 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:29 PM', maghrib: '8:45 PM', ishaa: 'Combined with Maghrib' },
  { date: '2026-05-15', label: 'May 15', fajr: '4:45 AM', sunrise: '5:52 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:37 PM', maghrib: '8:55 PM', ishaa: 'Combined with Maghrib' },
  { date: '2026-05-22', label: 'May 22', fajr: '4:45 AM', sunrise: '5:45 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:44 PM', maghrib: '9:00 PM', ishaa: 'Combined with Maghrib' },
  { date: '2026-05-29', label: 'May 29', fajr: '4:30 AM', sunrise: '5:40 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:51 PM', maghrib: '9:05 PM', ishaa: 'Combined with Maghrib' },
  { date: '2026-06-05', label: 'Jun 5',  fajr: '4:30 AM', sunrise: '5:36 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:56 PM', maghrib: '9:10 PM', ishaa: 'Combined with Maghrib' },
  { date: '2026-06-12', label: 'Jun 12', fajr: '4:30 AM', sunrise: '5:35 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '9:00 PM', maghrib: '9:15 PM', ishaa: 'Combined with Maghrib' },
  { date: '2026-06-19', label: 'Jun 19', fajr: '4:30 AM', sunrise: '5:35 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '9:03 PM', maghrib: '9:15 PM', ishaa: 'Combined with Maghrib' },
  { date: '2026-06-26', label: 'Jun 26', fajr: '4:30 AM', sunrise: '5:37 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '9:04 PM', maghrib: '9:15 PM', ishaa: 'Combined with Maghrib' },
  { date: '2026-07-03', label: 'Jul 3',  fajr: '4:30 AM', sunrise: '5:40 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '9:03 PM', maghrib: '9:15 PM', ishaa: 'Combined with Maghrib' },
  { date: '2026-07-10', label: 'Jul 10', fajr: '4:45 AM', sunrise: '5:45 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '9:00 PM', maghrib: '9:10 PM', ishaa: 'Combined with Maghrib' },
  { date: '2026-07-17', label: 'Jul 17', fajr: '4:45 AM', sunrise: '5:51 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:56 PM', maghrib: '9:10 PM', ishaa: 'Combined with Maghrib' },
  { date: '2026-07-24', label: 'Jul 24', fajr: '5:00 AM', sunrise: '5:58 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:50 PM', maghrib: '9:00 PM', ishaa: 'Combined with Maghrib' },
  { date: '2026-07-31', label: 'Jul 31', fajr: '5:00 AM', sunrise: '6:05 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:42 PM', maghrib: '8:55 PM', ishaa: 'Combined with Maghrib' },
  { date: '2026-08-07', label: 'Aug 7',  fajr: '5:15 AM', sunrise: '6:13 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:33 PM', maghrib: '8:45 PM', ishaa: 'Combined with Maghrib' },
  { date: '2026-08-14', label: 'Aug 14', fajr: '5:15 AM', sunrise: '6:21 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:23 PM', maghrib: '8:35 PM', ishaa: 'Combined with Maghrib' },
  { date: '2026-08-21', label: 'Aug 21', fajr: '5:30 AM', sunrise: '6:29 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '8:12 PM', maghrib: '8:25 PM', ishaa: '9:30 PM' },
  { date: '2026-08-28', label: 'Aug 28', fajr: '5:30 AM', sunrise: '6:37 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '8:00 PM', maghrib: '8:10 PM', ishaa: '9:30 PM' },
  { date: '2026-09-04', label: 'Sep 4',  fajr: '5:45 AM', sunrise: '6:45 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '7:48 PM', maghrib: '8:00 PM', ishaa: '9:30 PM' },
  { date: '2026-09-11', label: 'Sep 11', fajr: '5:45 AM', sunrise: '6:52 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '7:35 PM', maghrib: '7:45 PM', ishaa: '9:00 PM' },
  { date: '2026-09-18', label: 'Sep 18', fajr: '6:00 AM', sunrise: '7:00 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '7:22 PM', maghrib: '7:35 PM', ishaa: '9:00 PM' },
  { date: '2026-09-25', label: 'Sep 25', fajr: '6:00 AM', sunrise: '7:08 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '7:09 PM', maghrib: '7:20 PM', ishaa: '8:30 PM' },
  { date: '2026-10-02', label: 'Oct 2',  fajr: '6:15 AM', sunrise: '7:16 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '6:56 PM', maghrib: '7:05 PM', ishaa: '8:30 PM' },
  { date: '2026-10-09', label: 'Oct 9',  fajr: '6:15 AM', sunrise: '7:25 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '6:44 PM', maghrib: '6:55 PM', ishaa: '8:30 PM' },
  { date: '2026-10-16', label: 'Oct 16', fajr: '6:30 AM', sunrise: '7:33 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '6:32 PM', maghrib: '6:45 PM', ishaa: '8:00 PM' },
  { date: '2026-10-23', label: 'Oct 23', fajr: '6:45 AM', sunrise: '7:42 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '6:21 PM', maghrib: '6:30 PM', ishaa: '8:00 PM' },
  { date: '2026-10-30', label: 'Oct 30', fajr: '6:45 AM', sunrise: '7:51 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '6:11 PM', maghrib: '6:25 PM', ishaa: '8:00 PM' },
  { date: '2026-11-01', label: 'Nov 1',  fajr: '5:45 AM', sunrise: '6:54 AM', zuhr: '2:00 PM', asr: 'Combined with Zuhr', sunset: '5:08 PM', maghrib: '5:20 PM', ishaa: '7:30 PM' },
  { date: '2026-11-06', label: 'Nov 6',  fajr: '6:00 AM', sunrise: '7:00 AM', zuhr: '2:00 PM', asr: 'Combined with Zuhr', sunset: '5:01 PM', maghrib: '5:10 PM', ishaa: '7:30 PM' },
  { date: '2026-11-13', label: 'Nov 13', fajr: '6:00 AM', sunrise: '7:10 AM', zuhr: '2:00 PM', asr: 'Combined with Zuhr', sunset: '4:54 PM', maghrib: '5:05 PM', ishaa: '7:30 PM' },
  { date: '2026-11-20', label: 'Nov 20', fajr: '6:15 AM', sunrise: '7:19 AM', zuhr: '2:00 PM', asr: 'Combined with Zuhr', sunset: '4:47 PM', maghrib: '5:00 PM', ishaa: '7:30 PM' },
  { date: '2026-11-27', label: 'Nov 27', fajr: '6:30 AM', sunrise: '7:27 AM', zuhr: '2:00 PM', asr: 'Combined with Zuhr', sunset: '4:43 PM', maghrib: '4:55 PM', ishaa: '7:30 PM' },
  { date: '2026-12-04', label: 'Dec 4',  fajr: '6:30 AM', sunrise: '7:35 AM', zuhr: '2:00 PM', asr: 'Combined with Zuhr', sunset: '4:40 PM', maghrib: '4:55 PM', ishaa: '7:30 PM' },
  { date: '2026-12-11', label: 'Dec 11', fajr: '6:45 AM', sunrise: '7:42 AM', zuhr: '2:00 PM', asr: 'Combined with Zuhr', sunset: '4:40 PM', maghrib: '4:55 PM', ishaa: '7:30 PM' },
  { date: '2026-12-18', label: 'Dec 18', fajr: '6:45 AM', sunrise: '7:47 AM', zuhr: '2:00 PM', asr: 'Combined with Zuhr', sunset: '4:42 PM', maghrib: '4:55 PM', ishaa: '7:30 PM' },
  { date: '2026-12-25', label: 'Dec 25', fajr: '6:45 AM', sunrise: '7:50 AM', zuhr: '2:00 PM', asr: 'Combined with Zuhr', sunset: '4:45 PM', maghrib: '5:00 PM', ishaa: '7:30 PM' }
];

/**
 * Find the active schedule entry for a given Date object.
 * Compares month-day (MM-DD) so it also seamlessly rolls across years
 * until the next year's Tarbiyat.ca calendar is imported.
 */
export function getActiveScheduleEntry(date = new Date(), table = TARBIYAT_2026_SCHEDULE) {
  if (!table || table.length === 0) return null;
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const mmdd = `${mm}-${dd}`;

  // Sort by MM-DD ascending
  const sorted = [...table].sort((a, b) => a.date.slice(5).localeCompare(b.date.slice(5)));
  let active = sorted[sorted.length - 1]; // Dec 25 carries over into Jan 1
  for (const row of sorted) {
    if (row.date.slice(5) <= mmdd) {
      active = row;
    } else {
      break;
    }
  }
  return active;
}

/**
 * Find the next upcoming effective date entry in the table.
 */
export function getNextScheduleChange(date = new Date(), table = TARBIYAT_2026_SCHEDULE) {
  if (!table || table.length === 0) return null;
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const mmdd = `${mm}-${dd}`;
  const sorted = [...table].sort((a, b) => a.date.slice(5).localeCompare(b.date.slice(5)));
  for (const row of sorted) {
    if (row.date.slice(5) > mmdd) return row;
  }
  return sorted[0];
}

/**
 * Return ONLY the dates where one or more namaz times (Fajr, Zuhr, 'Asr, Maghrib, 'Ishaa')
 * actually change compared to the previous entry, tagged with which prayers changed.
 */
export function getNamazChangeEntries(table = TARBIYAT_2026_SCHEDULE) {
  const result = [];
  let prev = null;
  for (const row of table) {
    const changed = [];
    if (!prev) {
      changed.push('Effective');
    } else {
      if (row.fajr !== prev.fajr) changed.push('Fajr');
      if (row.zuhr !== prev.zuhr) changed.push('Zuhr');
      if (row.asr !== prev.asr) changed.push("'Asr");
      if (row.maghrib !== prev.maghrib) changed.push('Maghrib');
      if (row.ishaa !== prev.ishaa) changed.push("'Ishaa'");
    }
    if (changed.length > 0) {
      result.push({ ...row, changed });
      prev = row;
    }
  }
  return result;
}
