/**
 * Official 2027 Prayer Timings Table from Department of Tarbiyat,
 * Ahmadiyya Muslim Jama'at Canada (tarbiyat.ca / Baitul Islam & GTA Centers).
 * Transcribed from the verified 2027 flyer (~/workspace/salat-timings-2027/flyer_data.py,
 * verified against Umar Akbar's PDF 1 Dec 2026; corrections already applied there:
 *   24-Sep Isha 8:30 -> 8:45 PM ; 15-Oct Isha 8:00 -> 8:15 PM.
 * Each entry takes effect on its listed date until the next effective date.
 *
 * Combined cells (flyer MERGED list, preserved exactly as table strings,
 * same convention as schedule2026.js):
 *   'Asr 'Combined with Zuhr' 7-Nov..31-Dec, and 1-Jan (small yellow box on the flyer).
 *   'Ishaa 'Combined with Maghrib' 30-Apr..13-Aug.
 * Daylight Saving Time starts Sun 14-Mar and ends Sun 7-Nov (flyer banners).
 *
 * RAMADAN GAP — the 2027 flyer has NO Ramadan times. Its banner reads:
 *   'Separate prayer timings will be provided for Ramadan from February 8 to
 *    March 9, 2027' / 'Eidul Fitr is on March 10, 2027'.
 * No Ramadan times are invented here: the table jumps from 5-Feb to 10-Mar,
 * and scheduleStore.js exposes isRamadanNoticePeriod() / getRamadanNotice()
 * so the app can show a small notice card alongside the regular (5-Feb)
 * times during 8 Feb – 9 Mar 2027. Normal times keep running in the window
 * (Musty, 2026-12-05) until a Ramadan timetable is uploaded via the import
 * feature. Regular table resumes 10-Mar (Eidul Fitr).
 * (The 2026 Ramadan note — Feb 19–Mar 19 2026 — lives only in schedule2026.js.
 *  It is a 2026-only note and must NOT be applied to 2027.)
 */

export const SCHEDULE_YEAR = 2027;
export const SCHEDULE_SOURCE_URL = 'https://www.tarbiyat.ca/prayer-timings-2027/';

// Flyer banners, preserved as constants (not table entries).
export const DST_2027_START = '2027-03-14'; // 'Daylight Saving Time Starts' (Sun)
export const DST_2027_END = '2027-11-07';   // 'Daylight Saving Time Ends' (Sun)
export const RAMADAN_2027_NOTICE_START = '2027-02-08';
export const RAMADAN_2027_NOTICE_END = '2027-03-09';
export const EIDUL_FITR_2027 = '2027-03-10';
export const RAMADAN_2027_NOTICE_TEXT =
  'Separate prayer timings will be provided for Ramadan from February 8 to March 9, 2027';
export const EIDUL_FITR_2027_TEXT = 'Eidul Fitr is on March 10, 2027';

export const TARBIYAT_2027_SCHEDULE = [
  { date: '2027-01-01', label: 'Jan 1', fajr: '6:45 AM', sunrise: '7:52 AM', zuhr: '2:00 PM', asr: 'Combined with Zuhr', sunset: '4:51 PM', maghrib: '5:10 PM', ishaa: '7:30 PM' },  // flyer yellow 'Combined with Zuhr Prayer' box
  { date: '2027-01-08', label: 'Jan 8', fajr: '6:45 AM', sunrise: '7:51 AM', zuhr: '2:00 PM', asr: '4:00 PM', sunset: '4:58 PM', maghrib: '5:15 PM', ishaa: '7:30 PM' },
  { date: '2027-01-15', label: 'Jan 15', fajr: '6:45 AM', sunrise: '7:49 AM', zuhr: '2:00 PM', asr: '4:00 PM', sunset: '5:06 PM', maghrib: '5:25 PM', ishaa: '7:30 PM' },
  { date: '2027-01-22', label: 'Jan 22', fajr: '6:30 AM', sunrise: '7:44 AM', zuhr: '2:00 PM', asr: '4:00 PM', sunset: '5:15 PM', maghrib: '5:35 PM', ishaa: '7:30 PM' },
  { date: '2027-01-29', label: 'Jan 29', fajr: '6:30 AM', sunrise: '7:38 AM', zuhr: '2:00 PM', asr: '4:00 PM', sunset: '5:24 PM', maghrib: '5:45 PM', ishaa: '7:30 PM' },
  { date: '2027-02-05', label: 'Feb 5', fajr: '6:15 AM', sunrise: '7:30 AM', zuhr: '2:00 PM', asr: '4:00 PM', sunset: '5:34 PM', maghrib: '5:55 PM', ishaa: '7:30 PM' },
  { date: '2027-03-10', label: 'Mar 10', fajr: '5:30 AM', sunrise: '6:39 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '6:17 PM', maghrib: '6:35 PM', ishaa: '8:00 PM' },
  { date: '2027-03-12', label: 'Mar 12', fajr: '5:30 AM', sunrise: '6:35 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '6:20 PM', maghrib: '6:35 PM', ishaa: '8:00 PM' },
  { date: '2027-03-14', label: 'Mar 14', fajr: '6:30 AM', sunrise: '7:32 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '7:22 PM', maghrib: '7:40 PM', ishaa: '9:00 PM' },  // DST starts
  { date: '2027-03-19', label: 'Mar 19', fajr: '6:15 AM', sunrise: '7:23 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '7:29 PM', maghrib: '7:50 PM', ishaa: '9:15 PM' },
  { date: '2027-03-26', label: 'Mar 26', fajr: '6:00 AM', sunrise: '7:10 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '7:37 PM', maghrib: '7:55 PM', ishaa: '9:30 PM' },
  { date: '2027-04-02', label: 'Apr 2', fajr: '5:45 AM', sunrise: '6:58 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '7:46 PM', maghrib: '8:05 PM', ishaa: '9:30 PM' },
  { date: '2027-04-09', label: 'Apr 9', fajr: '5:30 AM', sunrise: '6:45 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '7:54 PM', maghrib: '8:15 PM', ishaa: '9:30 PM' },
  { date: '2027-04-16', label: 'Apr 16', fajr: '5:30 AM', sunrise: '6:33 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:02 PM', maghrib: '8:20 PM', ishaa: '9:30 PM' },
  { date: '2027-04-23', label: 'Apr 23', fajr: '5:15 AM', sunrise: '6:22 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:11 PM', maghrib: '8:30 PM', ishaa: '9:30 PM' },
  { date: '2027-04-30', label: 'Apr 30', fajr: '5:00 AM', sunrise: '6:11 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:19 PM', maghrib: '8:40 PM', ishaa: 'Combined with Maghrib' },
  { date: '2027-05-07', label: 'May 7', fajr: '5:00 AM', sunrise: '6:02 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:27 PM', maghrib: '8:45 PM', ishaa: 'Combined with Maghrib' },
  { date: '2027-05-14', label: 'May 14', fajr: '4:45 AM', sunrise: '5:53 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:35 PM', maghrib: '8:55 PM', ishaa: 'Combined with Maghrib' },
  { date: '2027-05-21', label: 'May 21', fajr: '4:45 AM', sunrise: '5:46 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:43 PM', maghrib: '9:00 PM', ishaa: 'Combined with Maghrib' },
  { date: '2027-05-28', label: 'May 28', fajr: '4:30 AM', sunrise: '5:41 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:49 PM', maghrib: '9:05 PM', ishaa: 'Combined with Maghrib' },
  { date: '2027-06-04', label: 'Jun 4', fajr: '4:30 AM', sunrise: '5:37 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:55 PM', maghrib: '9:10 PM', ishaa: 'Combined with Maghrib' },
  { date: '2027-06-11', label: 'Jun 11', fajr: '4:30 AM', sunrise: '5:35 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '9:00 PM', maghrib: '9:15 PM', ishaa: 'Combined with Maghrib' },
  { date: '2027-06-18', label: 'Jun 18', fajr: '4:30 AM', sunrise: '5:35 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '9:03 PM', maghrib: '9:15 PM', ishaa: 'Combined with Maghrib' },
  { date: '2027-06-25', label: 'Jun 25', fajr: '4:30 AM', sunrise: '5:36 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '9:04 PM', maghrib: '9:15 PM', ishaa: 'Combined with Maghrib' },
  { date: '2027-07-02', label: 'Jul 2', fajr: '4:30 AM', sunrise: '5:40 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '9:03 PM', maghrib: '9:15 PM', ishaa: 'Combined with Maghrib' },
  { date: '2027-07-09', label: 'Jul 9', fajr: '4:45 AM', sunrise: '5:44 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '9:01 PM', maghrib: '9:15 PM', ishaa: 'Combined with Maghrib' },
  { date: '2027-07-16', label: 'Jul 16', fajr: '4:45 AM', sunrise: '5:50 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:57 PM', maghrib: '9:10 PM', ishaa: 'Combined with Maghrib' },
  { date: '2027-07-23', label: 'Jul 23', fajr: '5:00 AM', sunrise: '5:57 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:51 PM', maghrib: '9:05 PM', ishaa: 'Combined with Maghrib' },
  { date: '2027-07-30', label: 'Jul 30', fajr: '5:00 AM', sunrise: '6:04 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:44 PM', maghrib: '8:55 PM', ishaa: 'Combined with Maghrib' },
  { date: '2027-08-06', label: 'Aug 6', fajr: '5:15 AM', sunrise: '6:12 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:35 PM', maghrib: '8:45 PM', ishaa: 'Combined with Maghrib' },
  { date: '2027-08-13', label: 'Aug 13', fajr: '5:15 AM', sunrise: '6:19 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:25 PM', maghrib: '8:35 PM', ishaa: 'Combined with Maghrib' },
  { date: '2027-08-20', label: 'Aug 20', fajr: '5:30 AM', sunrise: '6:27 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:14 PM', maghrib: '8:25 PM', ishaa: '9:30 PM' },
  { date: '2027-08-27', label: 'Aug 27', fajr: '5:30 AM', sunrise: '6:35 AM', zuhr: '2:00 PM', asr: '6:00 PM', sunset: '8:02 PM', maghrib: '8:15 PM', ishaa: '9:30 PM' },
  { date: '2027-09-03', label: 'Sep 3', fajr: '5:45 AM', sunrise: '6:43 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '7:50 PM', maghrib: '8:00 PM', ishaa: '9:30 PM' },
  { date: '2027-09-10', label: 'Sep 10', fajr: '5:45 AM', sunrise: '6:51 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '7:37 PM', maghrib: '7:50 PM', ishaa: '9:15 PM' },
  { date: '2027-09-17', label: 'Sep 17', fajr: '6:00 AM', sunrise: '6:59 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '7:24 PM', maghrib: '7:35 PM', ishaa: '9:00 PM' },
  { date: '2027-09-24', label: 'Sep 24', fajr: '6:00 AM', sunrise: '7:07 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '7:12 PM', maghrib: '7:25 PM', ishaa: '8:45 PM' },
  { date: '2027-10-01', label: 'Oct 1', fajr: '6:15 AM', sunrise: '7:15 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '6:59 PM', maghrib: '7:10 PM', ishaa: '8:30 PM' },
  { date: '2027-10-08', label: 'Oct 8', fajr: '6:15 AM', sunrise: '7:23 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '6:46 PM', maghrib: '7:00 PM', ishaa: '8:30 PM' },
  { date: '2027-10-15', label: 'Oct 15', fajr: '6:30 AM', sunrise: '7:32 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '6:34 PM', maghrib: '6:45 PM', ishaa: '8:15 PM' },
  { date: '2027-10-22', label: 'Oct 22', fajr: '6:45 AM', sunrise: '7:41 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '6:23 PM', maghrib: '6:35 PM', ishaa: '8:00 PM' },
  { date: '2027-10-29', label: 'Oct 29', fajr: '6:45 AM', sunrise: '7:50 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '6:12 PM', maghrib: '6:25 PM', ishaa: '8:00 PM' },
  { date: '2027-11-05', label: 'Nov 5', fajr: '6:45 AM', sunrise: '7:59 AM', zuhr: '2:00 PM', asr: '5:00 PM', sunset: '6:03 PM', maghrib: '6:15 PM', ishaa: '8:00 PM' },
  { date: '2027-11-07', label: 'Nov 7', fajr: '6:00 AM', sunrise: '7:01 AM', zuhr: '2:00 PM', asr: 'Combined with Zuhr', sunset: '5:01 PM', maghrib: '5:15 PM', ishaa: '7:30 PM' },  // DST ends
  { date: '2027-11-12', label: 'Nov 12', fajr: '6:00 AM', sunrise: '7:08 AM', zuhr: '2:00 PM', asr: 'Combined with Zuhr', sunset: '4:55 PM', maghrib: '5:10 PM', ishaa: '7:30 PM' },
  { date: '2027-11-19', label: 'Nov 19', fajr: '6:15 AM', sunrise: '7:17 AM', zuhr: '2:00 PM', asr: 'Combined with Zuhr', sunset: '4:48 PM', maghrib: '5:00 PM', ishaa: '7:30 PM' },
  { date: '2027-11-26', label: 'Nov 26', fajr: '6:30 AM', sunrise: '7:26 AM', zuhr: '2:00 PM', asr: 'Combined with Zuhr', sunset: '4:44 PM', maghrib: '4:55 PM', ishaa: '7:30 PM' },
  { date: '2027-12-03', label: 'Dec 3', fajr: '6:30 AM', sunrise: '7:34 AM', zuhr: '2:00 PM', asr: 'Combined with Zuhr', sunset: '4:41 PM', maghrib: '4:55 PM', ishaa: '7:30 PM' },
  { date: '2027-12-10', label: 'Dec 10', fajr: '6:45 AM', sunrise: '7:41 AM', zuhr: '2:00 PM', asr: 'Combined with Zuhr', sunset: '4:40 PM', maghrib: '4:55 PM', ishaa: '7:30 PM' },
  { date: '2027-12-17', label: 'Dec 17', fajr: '6:45 AM', sunrise: '7:46 AM', zuhr: '2:00 PM', asr: 'Combined with Zuhr', sunset: '4:41 PM', maghrib: '4:55 PM', ishaa: '7:30 PM' },
  { date: '2027-12-24', label: 'Dec 24', fajr: '6:45 AM', sunrise: '7:50 AM', zuhr: '2:00 PM', asr: 'Combined with Zuhr', sunset: '4:44 PM', maghrib: '4:55 PM', ishaa: '7:30 PM' },
  { date: '2027-12-31', label: 'Dec 31', fajr: '6:45 AM', sunrise: '7:52 AM', zuhr: '2:00 PM', asr: 'Combined with Zuhr', sunset: '4:50 PM', maghrib: '5:00 PM', ishaa: '7:30 PM' },
];
