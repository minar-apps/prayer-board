import './style.css';
import {
  TARBIYAT_2026_SCHEDULE,
  getNamazChangeEntries
} from './data/schedule2026.js';
import { TARBIYAT_2027_SCHEDULE } from './data/schedule2027.js';
import {
  getActiveScheduleEntry,
  getNextScheduleChange,
  isRamadanNoticePeriod,
  getRamadanNotice,
  resolvePerPrayerRollover
} from './engine/scheduleStore.js';
import {
  getActiveTimetable,
  loadCustomTimetable,
  saveCustomTimetable,
  setActiveTimetableSource
} from './engine/timetableImport.js';
import { validateScheduleJson } from './engine/scheduleValidator.js';
import { OPEN_METEO_FORECAST_URL, NOMINATIM_SEARCH_URL } from './config.js';
import {
  AHMADIYYA_MOSQUES,
  POPULAR_CITIES,
  findNearestMosques,
  getGoogleMapsUrl,
  getAppleMapsUrl
} from './data/mosques.js';
import {
  computeAstronomicalTimes,
  computeTahajjudFromMin,
  computeZenithFromMin,
  parseTimeToMinutes,
  formatMinutes12h,
  formatMinutes24h,
  getSkyState
} from './engine/prayerMath.js';
import { BoardCanvasRenderer } from './scene/boardCanvas.js';
import { MosqueScene } from './scene/mosqueScene.js';
import { AlarmManager } from './engine/alarmManager.js';
import { CalmManager } from './engine/calmManager.js';
import { StreakManager, PRAYER_KEYS } from './engine/streakManager.js';

const STORAGE_KEY = 'baitul_ghaffar_prayer_board_v1';

// Load saved settings or initialize defaults (Baitul Ghaffar, 5420 Kirby Rd, Vaughan ON)
function loadState() {
  const defaults = {
    mode: 'tarbiyat', // 'tarbiyat' | 'astro'
    mosqueName: 'Baitul Ghaffār',
    shortAddress: '5420 Kirby Rd',
    cityName: 'Vaughan, ON',
    lat: 43.8412,
    lng: -79.6075,
    tz: 'America/Toronto',
    overrides: {}, // e.g. { fajr: '6:30 AM', asr: 'Combined with Zuhr' }
    customTable: null, // Optional imported 2027 JSON table
    previewDateStr: null, // YYYY-MM-DD or null for today
    manualTimeMin: null, // 0..1439 or null for live clock
    masterAlarm: true,
    leadMinutes: 20,
    alarmEnabled: {
      fajr: true,
      zuhr: true,
      asr: true,
      maghrib: true,
      ishaa: true,
      tahajjud: false
    },
    volume: 0.85,
    calmVolume: 0.55,
    // QUALITY FIRST (Dec 2026, Musty): breathing motion is ON by
    // default on every device, as the original was — the phone calm
    // mode that switched it off is reverted. The toggle in Settings
    // ("Gentle Ambient Camera Motion") is still the user's off switch.
    motionEnabled: true,
    flatView: true, // Simple flat board is the opening view (30 Dec 2026, Musty); dynamic/immersive is opt-in
    wakeLock: false, // 'Keep screen on' — restored on load (see wake-lock block)
    lang: 'en' // 'en' | 'ur' — whole-board language (English / Urdu)
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    const merged = {
      ...defaults,
      ...parsed,
      alarmEnabled: { ...defaults.alarmEnabled, ...(parsed.alarmEnabled || {}) },
      // Sky preview is session-only: a preset/scrubber time must never survive
      // a reload (it used to persist until Live was tapped). Live clock on load.
      manualTimeMin: null
    };
    // Quality-first migration (Dec 2026): preview3's calm mode stored
    // motionEnabled:false on phones without the user ever choosing it
    // (motionExplicit is false). That stored false must not keep the
    // sway off in preview4 — only an explicit toggle counts as a
    // choice. localStorage is per-origin, so it carries across the
    // preview2/3/4 paths on raw.githack.com.
    if (!parsed.motionExplicit) merged.motionEnabled = true;
    // Flat-first migration (30 Dec 2026): stored flatView:false from the
    // old immersive default must not override the new opening view;
    // only an explicit Flat/Immersive choice counts.
    if (!parsed.flatExplicit) merged.flatView = true;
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
}

const appState = loadState();
function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
  } catch {
    // Ignore storage quota errors
  }
  syncAlarmSettingsToNative();
}

// Year-aware official tables (2026 + 2027). The scheduleStore compares
// FULL YYYY-MM-DD dates — never MM-DD only (the old 2026 helpers did,
// so Jan 2 2027 showed last year's times).
const SCHEDULES_BY_YEAR = { 2026: TARBIYAT_2026_SCHEDULE, 2027: TARBIYAT_2027_SCHEDULE };

// Single accessor for the timetable the board displays. The uploaded
// custom timetable applies when it is activated AND its year matches
// the date being displayed (so a 2027 upload takes over on 1 Jan 2027,
// and previewing a 2027 date already shows it). The legacy JSON-import
// slot (appState.customTable) stays as the fallback "official" table.
function getBoardTimetable(forDate = new Date()) {
  const yearEntry = getActiveScheduleEntry(forDate, SCHEDULES_BY_YEAR);
  const yearTable =
    (yearEntry && SCHEDULES_BY_YEAR[yearEntry.date.slice(0, 4)]) || TARBIYAT_2026_SCHEDULE;
  return getActiveTimetable({
    officialTable: appState.customTable || yearTable,
    forDate
  });
}

// Native bridge: carry the web alarm settings into Android SharedPreferences
// so AlarmManager reminders follow the same toggles. No-op on the web.
async function syncAlarmSettingsToNative() {
  try {
    const bridge = window.Capacitor?.Plugins?.AlarmBridge;
    if (!bridge?.syncSettings) return;
    await bridge.syncSettings({
      master: appState.masterAlarm,
      leadMinutes: appState.leadMinutes,
      enabled: appState.alarmEnabled
    });
  } catch { /* native bridge absent on web — ignore */ }
}
// Pick up stored settings on a fresh install (no-op on the web).
syncAlarmSettingsToNative();

// Native bridge: push the effective timetable to Android (widget + alarms)
// when it changes. Change-only, so the 1-second tick does not call the
// bridge every second. No-op on the web, and guarded — the native
// syncTimetable method lands as a follow-up; until then the widget and
// alarms follow the bundled official table.
let lastNativeTimetableKey = null;
async function syncTimetableToNative(activeTimetable) {
  try {
    const bridge = window.Capacitor?.Plugins?.AlarmBridge;
    if (!bridge?.syncTimetable || !activeTimetable?.table?.length) return;
    const table = activeTimetable.table;
    const key = `${activeTimetable.source}:${activeTimetable.name || ''}:${table[0].date}:${table[table.length - 1].date}:${table.length}`;
    if (key === lastNativeTimetableKey) return;
    lastNativeTimetableKey = key;
    await bridge.syncTimetable({ entries: table });
  } catch { /* native bridge absent on web — ignore */ }
}

// ---- Language (English / Urdu) ----
// Every user-facing string lives here. Hadith references stay in Latin
// script in both modes; times keep Western numerals. Urdu hadith quotes
// are the published Urdu translations, used exactly as given.
const I18N = {
  en: {
    'prayer.fajr': 'Fajr',
    'prayer.zuhr': 'Zuhr',
    'prayer.asr': "'Asr",
    'prayer.maghrib': 'Maghrib',
    'prayer.ishaa': "'Ishaa'",
    'prayer.tahajjud': 'Tahajjud',
    'prayer.jumuah': "Jumu'ah",
    'sky.Night': 'Night',
    'sky.Tahajjud': 'Tahajjud',
    'sky.Dawn': 'Dawn',
    'sky.Sunrise': 'Sunrise',
    'sky.Daylight': 'Daylight',
    'sky.Sunset': 'Sunset',
    'sky.Dusk': 'Dusk',
    'hud.next': 'Next: {label} ({time})',
    'hud.now': 'Now: {label} ({time})',
    'hud.tahajjud': '✦ Tahajjud {time} • Zenith {zenith}',
    'hud.tahajjudActive': '✦ Tahajjud ACTIVE ({time}) • Zenith {zenith}',
    'hud.ghusl': "Today is Jumu'ah — it is Sunnah to take a shower (ghusl) before Jumu'ah",
    'hud.room': 'Room',
    'hud.board': 'Board',
    'hud.closeup': 'Close-up',
    'hud.flat': 'Flat',
    'hud.sky': 'Sky',
    'hud.calm': 'Calm',
    'hud.mosques': 'Mosques',
    'hud.settings': 'Settings',
    'countdown.next': 'Next: {label} — {time}',
    'subtitle.effective': 'Effective',
    'subtitle.prescribed': 'Prescribed Times',
    'drawer.title': 'Mosque Prayer Board',
    'tabs.times': 'Times',
    'tabs.settings': 'Settings',
    'times.source': 'Timing Source',
    'times.tarbiyat': 'Tarbiyat.ca Table',
    'times.astro': 'City Prescribed (Al-Islam)',
    'times.note':
      'Automatically follows the official Baitul Islam / GTA effective dates from <a href="https://www.tarbiyat.ca/prayer-timings-2026/" target="_blank" rel="noopener">tarbiyat.ca</a> (2026) and <a href="https://www.tarbiyat.ca/prayer-timings-2027/" target="_blank" rel="noopener">tarbiyat.ca</a> (2027).',
    'times.active': 'Active:',
    'times.nextChange': 'Next change:',
    'times.override': 'Quick Custom Override',
    'times.resetOfficial': 'Reset to Official',
    'times.overrideHelp': 'Change any individual prayer time for your board anytime.',
    'times.table': 'Effective Date Table',
    'times.exportJson': 'Export JSON',
    'times.importJson': 'Import custom JSON',
    'times.previewDate': 'Preview any date:',
    'times.today': 'Today',
    'settings.language': 'Language',
    'settings.languageHelp': 'Switch the whole board between English and Urdu.',
    'settings.guide': 'Guide — how to install & use',
    'settings.guideOpen': 'Open guide',
    'settings.guideHelp': 'Step-by-step pictures: install the board on iPhone or Android, and how to use it.',
    'mosques.title': 'Mosques — Location & Nearest',
    'mosques.location': 'Your Location / City',
    'mosques.searchPlaceholder': 'Search any city (e.g. Calgary, London, Chicago)...',
    'mosques.search': 'Search',
    'mosques.gps': '📍 Detect My Current Location (GPS)',
    'mosques.nearest': 'Nearest Ahmadiyya Mosques & Namaz Centers',
    'mosques.sorted': 'Sorted by distance from your selected location.',
    'mosques.showMore': 'Show more mosques',
    'mosques.setOnBoard': 'Set on Board',
    'gps.locating': 'Finding your location…',
    'gps.unsupported': "Location isn't supported on this device — enter a city below.",
    'gps.denied': 'Location permission denied — allow it, or enter a city below.',
    'gps.unavailable': 'Location unavailable — check permission or enter a city below.',
    'azan.title': 'Azan & 20-Minute Alarms',
    'azan.audio': 'Azan Audio & Pre-Prayer Alarm',
    'azan.play': '▶ Play Azan',
    'azan.stop': '⏹ Stop Azan',
    'azan.vol': 'Vol',
    'azan.lead': 'Play Azan before prayer:',
    'azan.lead20': '20 minutes before',
    'azan.lead15': '15 minutes before',
    'azan.lead10': '10 minutes before',
    'azan.lead5': '5 minutes before',
    'azan.lead0': 'At exact prayer time',
    'azan.notifTitle': 'Phone Notifications & Locked-Screen Alarms',
    'azan.notifHelp':
      'Enable browser notifications for when the app is open, and use <strong>Add to Phone Calendar (.ics)</strong> for guaranteed native alarms 20 minutes before every prayer even when your phone is locked.',
    'azan.enableNotifs': '🔔 Enable Browser / PWA Notifications',
    'azan.notifsOn': '✓ Notifications Enabled',
    'azan.exportIcs': '📅 Add 7-Day 20-Min Reminders to Phone Calendar (.ics)',
    'azan.wakelockOff': '💡 Keep screen on (wall display)',
    'azan.wakelockOn': '💡 Keep screen on (wall display: ON)',
    'azan.wakelockHelp': 'Stops the screen from sleeping while the board is open.',
    'azan.iphoneTip':
      'Tip: On iPhone (Safari → Share → Add to Home Screen) or Android (Chrome → Install App) to save this as a full-screen app.',
    'view3d.title': '3D View — Room, Sky & Camera',
    'view3d.lighting': '3D Mosque Lighting & Camera',
    'view3d.dragHelp':
      'Drag anywhere on the 3D mosque view to gently look around. The window light, sunbeams, stars, and brass pendant lamps automatically match your real local time.',
    'view3d.motion': 'Gentle Ambient Camera Motion',
    'view3d.reset': '↺ Reset 3D Camera View',
    'view3d.tip':
      'Tip: tap ☀ Sky at the bottom to preview the sky at any time of day, and 🪟 Room to see the whole mosque room.',
    'scrubber.title': '3D Sky Preview:',
    'scrubber.liveClock': 'Live Clock',
    'scrubber.tahajjud': 'Tahajjud',
    'scrubber.sunrise': 'Sunrise',
    'scrubber.noon': 'Daylight',
    'scrubber.sunset': 'Sunset',
    'scrubber.night': '9:42 PM',
    'scrubber.live': '● Live',
    'alarm.title': '🕌 Prayer Reminder',
    'alarm.sub': 'Next prayer starts in 20 minutes',
    'alarm.stop': 'Stop Azan',
    'alarm.inMinutes': '🕌 {label} in {n} Minutes',
    'alarm.startsIn': '{label} starts in {n} minutes ({time})',
    'sheet.window': 'Time window',
    'sheet.rakats': 'Rakats',
    'sheet.countdown': 'Countdown',
    'sheet.fazila': 'Fazila',
    'sheet.azanBefore': 'Azan {n} min before {name}',
    'sheet.nextIn': 'Next prayer — in {clock}',
    'sheet.passed': 'Passed today',
    'sheet.laterIn': 'Later today — in {countdown}',
    'sheet.noTime': 'Time not set',
    'sheet.now': 'Now',
    'sheet.combinedNote': ' — currently Combined with Zuhr on this board',
    'sheet.combinedNoteMaghrib': ' — currently Combined with Maghrib on this board',
    'sheet.combinedNoteJumuah': " — currently Combined with Jumu'ah on this board",
    'override.combined': 'Combined',
    'location.directions': 'Get directions to {name} in Maps',
    'prohibited.title': 'No prayers right now',
    'prohibited.sunrise': 'sunrise',
    'prohibited.zenith': 'zenith',
    'prohibited.sunset': 'sunset',
    'prohibited.afterAsr': 'No prayers until sunset',
    'prohibited.afterAsrCond': "If you have prayed 'Asr — 'Asr can still be prayed",
    'ramadan.title': 'Ramadan 2027',
    'ramadan.line1': 'Separate prayer timings will be provided for Ramadan from February 8 to March 9, 2027.',
    'ramadan.line2': 'Eidul Fitr is on March 10, 2027. Times shown are the regular times until a Ramadan timetable is uploaded — use “Import timetable from image / PDF” below to add one.',
    'times.importTitle': 'Import timetable from image / PDF',
    'times.importHelp': 'Upload a photo or PDF of a timetable (for example the 2027 Baitul Islam flyer). You check every row before it is saved, and you can switch back to the official timetable at any time.',
    'times.customActive': 'Using your uploaded timetable “{name}” ({year}). Switch back to the official table in “Import timetable from image / PDF” below.',
    'calm.settingsTitle': 'Calm Sanctuary Mode — Darood Sharif',
    'calm.audioLabel': 'Sanctuary Recitation',
    'calm.settingsHelp': 'Hides the interface, slows the room into a serene breathing sanctuary, and softly loops Darood Sharif. Automatically pauses when Azan plays and resumes afterward.',
    'calm.enterBtn': '✦ Enter Calm Sanctuary Mode',
    'calm.pickAudio': '🎵 Choose Custom Audio File (MP3 / M4A)',
    'calm.resetAudio': '↺ Reset to Darood Sharif',
    'calm.breath': 'Breathe',
    'calm.breatheIn': 'Breathe in…',
    'calm.breatheOut': 'Breathe out…',
    'calm.timerOff': '∞',
    'calm.exit': 'Exit',
    'calm.ducked': 'Paused for Azan…',
    'calm.timerDone': 'Calm timer finished — recitation gently faded out.',
    'display.title': 'Display Style',
    'top.immersive': 'Immersive',
    'top.flat': 'Flat',
    'display.room': '3D Mosque Room',
    'display.flat': 'Flat Board Only',
    'display.help': 'Choose between the 3D mosque room or a clean, flat view of just the prayer board.',
    'hud.checkin': 'Check-in',
    'hud.view': 'View',
    'tabs.journey': 'Journey',
    'tabs.more': 'More',
    'alarm.mosqueDir': 'Mosque ↗',
    'sheet.markPrayed': '✓ Mark Prayed',
    'sheet.markedPrayed': '✓ Prayed',
    'sheet.markMosque': '🕌 At Mosque',
    'sheet.markedMosque': '🕌 At Mosque ✓',
    'journey.todayTitle': "Today's 5 Prayers",
    'journey.todayHelp': 'Tap ✓ when prayed, or 🕌 if prayed in congregation at the mosque.',
    'journey.streakTitle': 'Daily & Weekly Streak',
    'journey.kpiDaily': '5/5 Streak',
    'journey.kpiWeekly': 'Weekly',
    'journey.kpiWeekTotal': 'This Week',
    'journey.mercyToggle': 'Mercy Shield (1 grace day/week)',
    'journey.mosqueTitle': 'Path to the Mosque',
    'journey.mosqueGoalLabel': 'Weekly goal:',
    'journey.mosqueDirBtn': '📍 Directions to Mosque ↗',
    'journey.badgesTitle': 'Collectible Medallions',
    'journey.badgesHelp': 'Tap any medallion to inspect your collectible up close.'
  },
  ur: {
    'prayer.fajr': 'فجر',
    'prayer.zuhr': 'ظہر',
    'prayer.asr': 'عصر',
    'prayer.maghrib': 'مغرب',
    'prayer.ishaa': 'عشاء',
    'prayer.tahajjud': 'تہجد',
    'prayer.jumuah': 'جمعہ',
    'sky.Night': 'رات',
    'sky.Tahajjud': 'تہجد',
    'sky.Dawn': 'فجر کا وقت',
    'sky.Sunrise': 'طلوع آفتاب',
    'sky.Daylight': 'دن',
    'sky.Sunset': 'غروب آفتاب',
    'sky.Dusk': 'شام',
    'hud.next': 'اگلی نماز: {label} ({time})',
    'hud.now': 'ابھی: {label} ({time})',
    'hud.tahajjud': '✦ تہجد {time} • زوال {zenith}',
    'hud.tahajjudActive': '✦ تہجد جاری ہے ({time}) • زوال {zenith}',
    'hud.ghusl': 'آج جمعہ ہے — جمعہ کے لیے غسل کرنا سنت ہے',
    'hud.room': 'کمرہ',
    'hud.board': 'بورڈ',
    'hud.closeup': 'قریب سے',
    'hud.flat': 'سادہ بورڈ',
    'hud.sky': 'آسمان',
    'hud.calm': 'سکون',
    'hud.mosques': 'مساجد',
    'hud.settings': 'ترتیبات',
    'countdown.next': 'اگلی نماز: {label} — {time}',
    'subtitle.effective': 'نافذ',
    'subtitle.prescribed': 'مقررہ اوقات',
    'drawer.title': 'مسجد نماز بورڈ',
    'tabs.times': 'اوقات',
    'tabs.settings': 'ترتیبات',
    'times.source': 'اوقات کا ماخذ',
    'times.tarbiyat': 'تربیت جدول',
    'times.astro': 'شہر کے مقررہ اوقات (الاسلام)',
    'times.note':
      'تربیت ڈاٹ سی اے کے مطابق بیت الاسلام / جی ٹی اے کے نافذ اوقات خودکار طور پر استعمال ہوتے ہیں۔ <a href="https://www.tarbiyat.ca/prayer-timings-2026/" target="_blank" rel="noopener">tarbiyat.ca</a>',
    'times.active': 'نافذ:',
    'times.nextChange': 'اگلی تبدیلی:',
    'times.override': 'وقت کی فوری تبدیلی',
    'times.resetOfficial': 'سرکاری اوقات پر واپس',
    'times.overrideHelp': 'آپ کسی بھی نماز کا وقت کسی بھی وقت بدل سکتے ہیں۔',
    'times.table': 'نافذ تاریخوں کا جدول',
    'times.exportJson': 'JSON برآمد کریں',
    'times.importJson': 'اپنی JSON درآمد کریں',
    'times.previewDate': 'کوئی تاریخ دیکھیں:',
    'times.today': 'آج',
    'settings.language': 'زبان',
    'settings.languageHelp': 'پورا بورڈ انگریزی اور اردو کے درمیان بدلیں۔',
    'settings.guide': 'رہنما — انسٹال اور استعمال کا طریقہ',
    'settings.guideOpen': 'رہنما کھولیں',
    'settings.guideHelp': 'مرحلہ وار تصاویر: بورڈ کو آئی فون یا اینڈرائیڈ پر انسٹال کریں اور اسے استعمال کرنا سیکھیں۔',
    'mosques.title': 'مساجد — مقام اور قریبی مساجد',
    'mosques.location': 'آپ کا مقام / شہر',
    'mosques.searchPlaceholder': 'کوئی شہر تلاش کریں...',
    'mosques.search': 'تلاش کریں',
    'mosques.gps': '📍 میرا موجودہ مقام معلوم کریں (GPS)',
    'mosques.nearest': 'قریبی احمدی مساجد اور نماز مراکز',
    'mosques.sorted': 'آپ کے منتخب مقام سے فاصلے کے لحاظ سے ترتیب۔',
    'mosques.showMore': 'مزید مساجد دیکھیں',
    'mosques.setOnBoard': 'بورڈ پر لگائیں',
    'gps.locating': 'آپ کا مقام معلوم کیا جا رہا ہے…',
    'gps.unsupported': 'اس آلے پر مقام معلوم نہیں ہو سکتا — نیچے شہر لکھیں۔',
    'gps.denied': 'مقام کی اجازت نہیں ملی — اجازت دیں، یا نیچے شہر لکھیں۔',
    'gps.unavailable': 'مقام معلوم نہیں ہو سکا — اجازت چیک کریں یا نیچے شہر لکھیں۔',
    'azan.title': 'اذان اور 20 منٹ کے الارم',
    'azan.audio': 'اذان کی آواز اور نماز سے پہلے الارم',
    'azan.play': '▶ اذان چلائیں',
    'azan.stop': '⏹ اذان بند کریں',
    'azan.vol': 'آواز',
    'azan.lead': 'نماز سے پہلے اذان:',
    'azan.lead20': '20 منٹ پہلے',
    'azan.lead15': '15 منٹ پہلے',
    'azan.lead10': '10 منٹ پہلے',
    'azan.lead5': '5 منٹ پہلے',
    'azan.lead0': 'عین نماز کے وقت',
    'azan.notifTitle': 'فون کی اطلاعات اور لاک اسکرین الارم',
    'azan.notifHelp':
      'براؤزر کی اطلاعات فعال کریں، اور لاک اسکرین پر بھی الارم کے لیے <strong>فون کیلنڈر (.ics)</strong> استعمال کریں۔',
    'azan.enableNotifs': '🔔 براؤزر اطلاعات فعال کریں',
    'azan.notifsOn': '✓ اطلاعات فعال ہیں',
    'azan.exportIcs': '📅 7 دن کے 20 منٹ کے یاد دہانی فون کیلنڈر میں شامل کریں (.ics)',
    'azan.wakelockOff': '💡 اسکرین آن رکھیں (وال ڈسپلے)',
    'azan.wakelockOn': '💡 اسکرین آن رکھیں (وال ڈسپلے: چالو)',
    'azan.wakelockHelp': 'بورڈ کھلا رہنے تک اسکرین کو سونے سے روکتا ہے۔',
    'azan.iphoneTip':
      'اشارہ: آئی فون پر (سفاری → شیئر → ہوم اسکرین پر شامل کریں) یا اینڈرائیڈ پر (کروم → ایپ انسٹال کریں) سے مکمل اسکرین ایپ بنائیں۔',
    'view3d.title': 'تھری ڈی منظر — کمرہ، آسمان اور کیمرہ',
    'view3d.lighting': 'تھری ڈی مسجد کی روشنی اور کیمرہ',
    'view3d.dragHelp':
      'تھری ڈی منظر پر کہیں بھی کھینچیں۔ کھڑکیوں کی روشنی، سورج کی کرنیں، ستارے اور لیمپ آپ کے اصل مقامی وقت کے مطابق بدلتے ہیں۔',
    'view3d.motion': 'ہلکی خودکار کیمرہ حرکت',
    'view3d.reset': '↺ تھری ڈی کیمرہ واپس لگائیں',
    'view3d.tip':
      'اشارہ: نیچے ☀ آسمان سے کسی بھی وقت کا آسمان دیکھیں، اور 🪟 کمرہ سے پورا کمرہ دیکھیں۔',
    'scrubber.title': 'تھری ڈی آسمان کا پیش نظارہ:',
    'scrubber.liveClock': 'براہ راست گھڑی',
    'scrubber.tahajjud': 'تہجد',
    'scrubber.sunrise': 'طلوع آفتاب',
    'scrubber.noon': 'دن کی روشنی',
    'scrubber.sunset': 'غروب آفتاب',
    'scrubber.night': '9:42 PM',
    'scrubber.live': '● براہ راست',
    'alarm.title': '🕌 نماز کی یاد دہانی',
    'alarm.sub': 'اگلی نماز 20 منٹ میں شروع ہوگی',
    'alarm.stop': 'اذان بند کریں',
    'alarm.inMinutes': '🕌 {label} {n} منٹ میں',
    'alarm.startsIn': '{label} {n} منٹ میں شروع ہوگی ({time})',
    'sheet.window': 'نماز کا وقت',
    'sheet.rakats': 'رکعات',
    'sheet.countdown': 'باقی وقت',
    'sheet.fazila': 'فضیلت',
    'sheet.azanBefore': '{name} سے {n} منٹ پہلے اذان',
    'sheet.nextIn': 'اگلی نماز — {clock} میں',
    'sheet.passed': 'آج گزر گئی',
    'sheet.laterIn': 'آج بعد میں — {countdown} میں',
    'sheet.noTime': 'وقت مقرر نہیں',
    'sheet.now': 'ابھی',
    'sheet.combinedNote': ' — اس بورڈ پر فی الحال ظہر کے ساتھ ملی ہوئی ہے',
    'sheet.combinedNoteMaghrib': ' — اس بورڈ پر فی الحال مغرب کے ساتھ ملی ہوئی ہے',
    'sheet.combinedNoteJumuah': ' — اس بورڈ پر فی الحال جمعہ کے ساتھ ملی ہوئی ہے',
    'override.combined': 'مشترکہ',
    'location.directions': 'نقشے میں {name} کا راستہ دیکھیں',
    'prohibited.title': 'ابھی نماز نہیں',
    'prohibited.sunrise': 'طلوع آفتاب',
    'prohibited.zenith': 'زوال',
    'prohibited.sunset': 'غروب آفتاب',
    'prohibited.afterAsr': 'غروبِ آفتاب تک کوئی نماز نہیں',
    'prohibited.afterAsrCond': 'اگر آپ نے عصر پڑھ لی ہے تو — عصر ابھی پڑھی جا سکتی ہے',
    'ramadan.title': 'رمضان 2027',
    'ramadan.line1': 'رمضان کے لیے 8 فروری سے 9 مارچ 2027 تک الگ اوقاتِ نماز فراہم کیے جائیں گے۔',
    'ramadan.line2': 'عید الفطر 10 مارچ 2027 کو ہے۔ رمضان کا جدول اپ لوڈ ہونے تک معمول کے اوقات دکھائے جا رہے ہیں — نیچے “تصویر / PDF سے جدول درآمد کریں” استعمال کریں۔',
    'times.importTitle': 'تصویر / PDF سے جدول درآمد کریں',
    'times.importHelp': 'کسی بھی جدول کی تصویر یا PDF اپ لوڈ کریں (مثلاً 2027 کا بیت الاسلام جدول)۔ محفوظ کرنے سے پہلے ہر سطر کی جانچ کر سکتے ہیں، اور کسی بھی وقت سرکاری جدول پر واپس جا سکتے ہیں۔',
    'times.customActive': 'آپ کا اپ لوڈ کردہ جدول “{name}” ({year}) استعمال ہو رہا ہے۔ سرکاری جدول پر واپس جانے کے لیے نیچے “تصویر / PDF سے جدول درآمد کریں” کھولیں۔',
    'calm.settingsTitle': 'پُرسکون موڈ — درود شریف',
    'calm.audioLabel': 'پُرسکون تلاوت / درود شریف',
    'calm.settingsHelp': 'اسکرین صاف کر کے کمرے کو پُرسکون بنا دیتا ہے اور درود شریف آہستگی سے چلاتا ہے۔ اذان کے وقت خودکار طور پر رک جاتا ہے اور بعد میں دوبارہ شروع ہو جاتا ہے۔',
    'calm.enterBtn': '✦ پُرسکون موڈ شروع کریں',
    'calm.pickAudio': '🎵 اپنی آڈیو فائل منتخب کریں (MP3 / M4A)',
    'calm.resetAudio': '↺ واپس درود شریف پر لگائیں',
    'calm.breath': 'سانس',
    'calm.breatheIn': 'آہستہ سانس لیں…',
    'calm.breatheOut': 'آہستہ سانس چھوڑیں…',
    'calm.timerOff': '∞',
    'calm.exit': 'بند کریں',
    'calm.ducked': 'اذان کے لیے موقوف…',
    'calm.timerDone': 'ٹائمر مکمل ہو گیا — آواز آہستگی سے بند کر دی گئی۔',
    'display.title': 'ڈسپلے انداز',
    'top.immersive': 'کمرہ',
    'top.flat': 'سادہ',
    'display.room': 'تھری ڈی مسجد کمرہ',
    'display.flat': 'صرف سادہ بورڈ',
    'display.help': 'تھری ڈی مسجد کے کمرے یا صرف سادہ اور صاف نماز بورڈ میں سے منتخب کریں۔',
    'hud.checkin': 'حاضری',
    'hud.view': 'منظر',
    'tabs.journey': 'سفر',
    'tabs.more': 'مزید',
    'alarm.mosqueDir': 'مسجد ↗',
    'sheet.markPrayed': '✓ ادا ہو گئی',
    'sheet.markedPrayed': '✓ ادا شدہ',
    'sheet.markMosque': '🕌 مسجد میں',
    'sheet.markedMosque': '🕌 مسجد میں ✓',
    'journey.todayTitle': 'آج کی پانچ نمازیں',
    'journey.todayHelp': 'ادا کرنے پر ✓ یا مسجد میں باجماعت کے لیے 🕌 دبائیں۔',
    'journey.streakTitle': 'روزانہ اور ہفتہ وار سلسلہ',
    'journey.kpiDaily': '۵/۵ سلسلہ',
    'journey.kpiWeekly': 'ہفتہ وار',
    'journey.kpiWeekTotal': 'اس ہفتے',
    'journey.mercyToggle': 'ہفتہ وار رعایت (۱ دن کی مہلت)',
    'journey.mosqueTitle': 'مسجد کی طرف سفر',
    'journey.mosqueGoalLabel': 'ہفتہ وار ہدف:',
    'journey.mosqueDirBtn': '📍 مسجد کا راستہ ↗',
    'journey.badgesTitle': 'یادگاری تمغے',
    'journey.badgesHelp': 'کسی بھی تمغے کو قریب سے دیکھنے کے لیے ٹیپ کریں۔'
  }
};

/** Translate a key, with optional {var} substitution. Falls back to English. */
function t(key, vars) {
  const dict = I18N[appState.lang] || I18N.en;
  let s = dict[key] ?? I18N.en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v);
  }
  return s;
}

// Jumu'ah (Friday) — on Fridays (activeDate.getDay() === 5) Zuhr becomes
// Jumu'ah everywhere, at 1:30 PM by default (overrides.jumuah). The flag
// is set by computeCurrentBoardData, which always runs before any label
// is rendered.
const JUMUAH_DEFAULT_MIN = 13 * 60 + 30; // 1:30 PM
let fridayActive = false;
const prayerLabel = (key) =>
  key === 'zuhr' && fridayActive ? t('prayer.jumuah') : t(`prayer.${key}`);

/** Apply the current language to all static text (elements with data-i18n). */
function applyStaticI18n() {
  document.documentElement.lang = appState.lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => {
    el.innerHTML = t(el.dataset.i18nHtml);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
  updateLangButtons();
  // Re-sync buttons whose label reflects live state, not just language.
  const wl = document.getElementById('btn-wakelock');
  if (wl && typeof wakeLockOn !== 'undefined' && wakeLockOn) {
    wl.textContent = t('azan.wakelockOn');
  }
  const nb = document.getElementById('btn-enable-notifs');
  if (nb && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    nb.textContent = t('azan.notifsOn');
  }
}

/** Both language buttons always show the language you can switch TO. */
function updateLangButtons() {
  const label = appState.lang === 'ur' ? 'EN' : 'اردو';
  const b1 = document.getElementById('btn-lang-toggle');
  if (b1) b1.textContent = label;
  const b2 = document.getElementById('btn-lang-toggle-settings');
  if (b2) b2.textContent = label;
}

/** Switch language, persist it, and re-render every dynamic list. */
function setLang(lang) {
  if (lang !== 'en' && lang !== 'ur') return;
  appState.lang = lang;
  saveState();
  applyStaticI18n();
  renderOverrideRows();
  renderScheduleTableList();
  renderNearestMosques();
  renderPrayerAlarmToggles();
  renderJourneyUI();
  updateScrubberLabel();
  syncRoomBtn();
  if (namazSheetKey) openNamazSheet(namazSheetKey);
  tick();
}

// Initialize 3D Board Canvas, Photorealistic Mosque Scene, and Alarm Manager
const boardRenderer = new BoardCanvasRenderer(896, 1200);
const sceneContainer = document.getElementById('scene-container');
const mosqueScene = new MosqueScene(sceneContainer, boardRenderer.canvas);
mosqueScene.setMotionEnabled(appState.motionEnabled);
boardRenderer.onReady = () => tick();

const alarmManager = new AlarmManager();
alarmManager.setVolume(appState.volume);

const calmManager = new CalmManager({ volume: appState.calmVolume ?? 0.55 });
const streakManager = new StreakManager();

// Register PWA Service Worker. Check for an update on load and
// whenever the page becomes visible again, so a returning visitor
// picks up a new build promptly instead of sitting on a stale
// service worker (Dec 2026: Musty saw "same as before" after a
// preview push because the old worker kept serving its cache).
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) reg.update().catch(() => {});
      });
    }).catch(() => {});
  });
}

// Compute active daily prayer data combining Tarbiyat 2026/2027 table + Astronomical + Custom Overrides
function computeCurrentBoardData(forDateOverride = null) {
  const now = new Date();
  const activeDate = forDateOverride
    ? new Date(forDateOverride)
    : appState.previewDateStr
      ? new Date(`${appState.previewDateStr}T12:00:00`)
      : now;

  // Year-aware official table for this date; the user's uploaded
  // timetable wins when activated and its year matches the date.
  const activeTimetable = getBoardTimetable(activeDate);
  const table = activeTimetable.table;
  const astro = computeAstronomicalTimes(activeDate, appState.lat, appState.lng, appState.tz);
  // Official tables span years, so look the entry/next-change up across
  // the year map (2026-12-25 -> next change 2027-01-01). A custom table
  // is a single table, so it is looked up on its own rows.
  const lookupArg = activeTimetable.source === 'custom' ? table : SCHEDULES_BY_YEAR;
  const tableEntry = getActiveScheduleEntry(activeDate, lookupArg);
  const nextChange = getNextScheduleChange(activeDate, lookupArg);
  const tomorrowDate = new Date(activeDate.getFullYear(), activeDate.getMonth(), activeDate.getDate() + 1);
  const tomorrowEntry = getActiveScheduleEntry(tomorrowDate, lookupArg);

  // Current time in minutes (with seconds precision for countdown & per-prayer rollover)
  let currentMinutesFloat;
  if (appState.manualTimeMin !== null) {
    currentMinutesFloat = appState.manualTimeMin;
  } else {
    currentMinutesFloat = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  }

  // Ramadan 2027: the 2027 flyer provides NO Ramadan times — only the notice
  // "Separate prayer timings will be provided for Ramadan from February 8 to
  // March 9, 2027" / "Eidul Fitr is on March 10, 2027". MUSTY'S DECISION
  // (2026-12-05): do NOT pause anything in this window. Keep using the
  // NORMAL times (the last official entry, 5-Feb) for the board, countdown,
  // NOW/Next, widget and alarms until he — or a user — uploads their own
  // Ramadan timetable via the import feature. A custom timetable governs
  // itself, so the notice only applies to the official table, and it is
  // only a small notice (the #ramadan-notice card in the Times drawer) —
  // it never replaces the times or stops the reminders.
  const ramadanNotice =
    appState.mode === 'tarbiyat' && activeTimetable.source === 'official' && isRamadanNoticePeriod(activeDate)
      ? getRamadanNotice(activeDate)
      : null;

  // Today's base times (before per-prayer rollover to tomorrow's schedule)
  const todayBaseTimes =
    appState.mode === 'tarbiyat' && tableEntry
      ? {
          fajr: tableEntry.fajr,
          zuhr: tableEntry.zuhr,
          asr: tableEntry.asr,
          maghrib: tableEntry.maghrib,
          ishaa: tableEntry.ishaa
        }
      : {
          fajr: astro.formatted.fajr,
          zuhr: astro.formatted.zuhr,
          asr: astro.formatted.asr,
          maghrib: astro.formatted.maghrib,
          ishaa: astro.formatted.ishaa
        };

  // Friday: Zuhr becomes Jumu'ah at 1:30 PM by default (overrides.jumuah
  // persists until "Reset to Official" clears it). Non-Friday Zuhr is
  // unchanged. A combined 'Asr reads "Combined with Jumu'ah" on Fridays.
  const isFriday = activeDate.getDay() === 5;
  if (!forDateOverride) fridayActive = isFriday;
  const labelFor = (key) => (key === 'zuhr' && isFriday ? t('prayer.jumuah') : t(`prayer.${key}`));
  const jumuahTime = appState.overrides.jumuah || formatMinutes12h(JUMUAH_DEFAULT_MIN);
  const todayAsrBase = appState.overrides.asr || todayBaseTimes.asr;
  const todayFinalTimes = {
    fajr: appState.overrides.fajr || todayBaseTimes.fajr,
    zuhr: isFriday ? jumuahTime : appState.overrides.zuhr || todayBaseTimes.zuhr,
    asr:
      isFriday && String(todayAsrBase).toLowerCase().includes('combined')
        ? String(todayAsrBase).replace(/Zuhr/i, "Jumu'ah")
        : todayAsrBase,
    maghrib: appState.overrides.maghrib || todayBaseTimes.maghrib,
    ishaa: appState.overrides.ishaa || todayBaseTimes.ishaa
  };

  // Per-prayer rollover: on the day before an effective schedule change,
  // each prayer whose time changes tomorrow flips to tomorrow's new time
  // the very second after today's prayer starts (currentMinutesFloat > todayMin).
  let rolledKeys = [];
  let baseTimes = todayBaseTimes;
  if (appState.mode === 'tarbiyat' && tableEntry) {
    const rollover = resolvePerPrayerRollover({
      todayEntry: tableEntry,
      tomorrowEntry,
      currentMinutes: currentMinutesFloat,
      todayClockMinutes: {
        fajr: parseTimeToMinutes(todayFinalTimes.fajr),
        zuhr: parseTimeToMinutes(todayFinalTimes.zuhr),
        asr: parseTimeToMinutes(todayFinalTimes.asr),
        maghrib: parseTimeToMinutes(todayFinalTimes.maghrib),
        ishaa: parseTimeToMinutes(todayFinalTimes.ishaa)
      }
    });
    baseTimes = rollover.displayTimes || todayBaseTimes;
    rolledKeys = rollover.rolledKeys;
  }
  const rolledSet = new Set(rolledKeys);
  const asrBase = appState.overrides.asr || baseTimes.asr;
  const finalTimes = {
    fajr: appState.overrides.fajr || baseTimes.fajr,
    zuhr: isFriday && !rolledSet.has('zuhr') ? jumuahTime : appState.overrides.zuhr || baseTimes.zuhr,
    asr:
      isFriday && !rolledSet.has('asr') && String(asrBase).toLowerCase().includes('combined')
        ? String(asrBase).replace(/Zuhr/i, "Jumu'ah")
        : asrBase,
    maghrib: appState.overrides.maghrib || baseTimes.maghrib,
    ishaa: appState.overrides.ishaa || baseTimes.ishaa
  };

  // Sunrise & Sunset: use table values in Tarbiyat mode for Vaughan/GTA, or astronomical for other cities
  const sunriseStr =
    appState.mode === 'tarbiyat' && tableEntry ? tableEntry.sunrise : astro.formatted.sunrise;
  const sunsetStr =
    appState.mode === 'tarbiyat' && tableEntry ? tableEntry.sunset : astro.formatted.sunset;

  const sunriseMin = parseTimeToMinutes(sunriseStr) ?? astro.minutes.sunrise;
  const sunsetMin = parseTimeToMinutes(sunsetStr) ?? astro.minutes.sunset;
  const zenithMin = computeZenithFromMin(sunriseMin, sunsetMin);
  const zenithStr = formatMinutes12h(zenithMin);
  const fajrAstroMin = astro.minutes.fajr;
  const tahajjudMin = computeTahajjudFromMin(sunsetMin, fajrAstroMin);
  const tahajjudStr = formatMinutes12h(tahajjudMin);

  // Prohibited (makruh) prayer times — Sahih Muslim 831: the sun rising
  // until it is fully up, midday until the sun has passed the zenith,
  // and the sun setting until it has fully set. Hanafi approximations
  // (Nur al-Idah): sunrise until a spear's length (~15 min after
  // sunrise); zenith is ONE minute only (zenith − 1 min → zenith); the
  // sun turning pale (~15 min before sunset) until sunset. The sunset
  // window ENDS at sunset, so Maghrib (listed after sunset) is never
  // blocked. The after-Fajr nafl-only period is NOT included.
  let prohibited = null;
  if (currentMinutesFloat >= sunriseMin && currentMinutesFloat < sunriseMin + 15) {
    prohibited = 'sunrise';
  } else if (currentMinutesFloat >= zenithMin - 1 && currentMinutesFloat < zenithMin) {
    prohibited = 'zenith';
  } else if (currentMinutesFloat >= sunsetMin - 15 && currentMinutesFloat < sunsetMin) {
    prohibited = 'sunset';
  }

  // After-'Asr wall bar (Musty, 2026-12-02): from the board's 'Asr time
  // until sunset the wall bar above the board reads "No prayers until
  // sunset" (Sahih Muslim 831). Time-based only — the app cannot know
  // whether the user has actually prayed 'Asr. The strict sunset window
  // (last 15 min before sunset) takes precedence over this bar, and
  // nothing shows after sunset. 'Asr time is parsed from the board time
  // ("Combined with Jumu'ah — 2:00 PM" on Fridays still yields 2:00 PM).
  const asrMatch = String(finalTimes.asr).match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  const asrMin = parseTimeToMinutes(finalTimes.asr)
    ?? (asrMatch ? parseTimeToMinutes(`${asrMatch[1]}:${asrMatch[2]} ${asrMatch[3]}`) : null)
    ?? astro.minutes.asr;
  const afterAsr = asrMin != null
    && currentMinutesFloat >= asrMin
    && currentMinutesFloat < sunsetMin;

  // Build ordered prayer lists:
  // - prayersList: board display times (with per-prayer rollover applied)
  // - todaySchedulePrayers: today's actual schedule times (for currentPrayer,
  //   remaining nextPrayer today, and alarms so a rolled-over prayer never
  //   re-triggers today's countdown or fires a duplicate alarm)
  const prayersList = [
    { key: 'fajr', label: labelFor('fajr'), displayTime: finalTimes.fajr, minutes: parseTimeToMinutes(finalTimes.fajr) },
    { key: 'zuhr', label: labelFor('zuhr'), displayTime: finalTimes.zuhr, minutes: parseTimeToMinutes(finalTimes.zuhr) },
    { key: 'asr', label: labelFor('asr'), displayTime: finalTimes.asr, minutes: parseTimeToMinutes(finalTimes.asr) },
    { key: 'maghrib', label: labelFor('maghrib'), displayTime: finalTimes.maghrib, minutes: parseTimeToMinutes(finalTimes.maghrib) },
    { key: 'ishaa', label: labelFor('ishaa'), displayTime: finalTimes.ishaa, minutes: parseTimeToMinutes(finalTimes.ishaa) }
  ];
  const todaySchedulePrayers = [
    { key: 'fajr', label: labelFor('fajr'), displayTime: todayFinalTimes.fajr, minutes: parseTimeToMinutes(todayFinalTimes.fajr) },
    { key: 'zuhr', label: labelFor('zuhr'), displayTime: todayFinalTimes.zuhr, minutes: parseTimeToMinutes(todayFinalTimes.zuhr) },
    { key: 'asr', label: labelFor('asr'), displayTime: todayFinalTimes.asr, minutes: parseTimeToMinutes(todayFinalTimes.asr) },
    { key: 'maghrib', label: labelFor('maghrib'), displayTime: todayFinalTimes.maghrib, minutes: parseTimeToMinutes(todayFinalTimes.maghrib) },
    { key: 'ishaa', label: labelFor('ishaa'), displayTime: todayFinalTimes.ishaa, minutes: parseTimeToMinutes(todayFinalTimes.ishaa) }
  ];

  // Prayer windows: a prayer's window opens at dawn / zenith / sunset /
  // twilight end — NOT at the listed jamaat time. Fajr is already current
  // at 6:12 AM because dawn was 6:08, even though the board lists Fajr at
  // 6:30 AM. Asr combined with Zuhr (and Isha combined with Maghrib)
  // shares its partner's window start; the partner wins the current slot.
  const isAsrCombined = String(todayFinalTimes.asr).toLowerCase().includes('combined');
  const isIshaaCombined = String(todayFinalTimes.ishaa).toLowerCase().includes('combined');
  const windowStarts = {
    fajr: fajrAstroMin,
    zuhr: zenithMin,
    asr: isAsrCombined ? zenithMin : astro.minutes.asr,
    maghrib: sunsetMin,
    ishaa: isIshaaCombined ? sunsetMin : astro.minutes.ishaa
  };
  const windowEnds = {
    fajr: sunriseMin,
    zuhr: astro.minutes.asr,
    asr: sunsetMin,
    maghrib: astro.minutes.ishaa,
    ishaa: 1440
  };

  // Next prayer & Current prayer are based on each prayer's allocated time
  // today (todaySchedulePrayers), not the astronomical period start. Combined
  // prayers (p.minutes === null, e.g. 'Asr combined with Zuhr) share their
  // partner's allocated time and are skipped as standalone countdown targets.
  const todayTimedPrayers = todaySchedulePrayers.filter((p) => p.minutes !== null);
  const displayTimedPrayers = prayersList.filter((p) => p.minutes !== null);
  let nextPrayer = null;
  let nextTime = Infinity;
  let currentPrayer = null;
  let currentTime = -Infinity;
  for (const p of todayTimedPrayers) {
    if (p.minutes > currentMinutesFloat && p.minutes < nextTime) {
      nextTime = p.minutes;
      nextPrayer = p;
    }
    if (p.minutes <= currentMinutesFloat && p.minutes > currentTime) {
      currentTime = p.minutes;
      currentPrayer = p;
    }
  }
  if (!nextPrayer) {
    // All allocated prayers for today have passed: next is tomorrow's first
    // prayer (Fajr), using the rolled-over display time if Fajr changes tomorrow.
    nextPrayer = displayTimedPrayers[0] || prayersList[0];
  }
  if (!currentPrayer) {
    // Before today's first allocated prayer: yesterday's last allocated prayer stays current.
    currentPrayer = todayTimedPrayers[todayTimedPrayers.length - 1] || todaySchedulePrayers[todaySchedulePrayers.length - 1];
  }

  // Countdown counts to the NEXT prayer's listed (jamaat) time.
  const nextMinutes = nextPrayer.minutes ?? parseTimeToMinutes(nextPrayer.displayTime);
  let minDiff = Infinity;
  if (nextMinutes !== null) {
    minDiff = nextMinutes - currentMinutesFloat;
    if (minDiff <= 0) minDiff += 1440;
  } else {
    // Combined next prayer (should not happen — ties go to the partner):
    // fall back to the partner's listed time.
    const partnerKey = nextPrayer.key === 'asr' ? 'zuhr' : nextPrayer.key === 'ishaa' ? 'maghrib' : null;
    const partner = partnerKey ? prayersList.find((x) => x.key === partnerKey) : null;
    if (partner && partner.minutes !== null) {
      minDiff = partner.minutes - currentMinutesFloat;
      if (minDiff <= 0) minDiff += 1440;
    }
  }

  // Prayers whose time CHANGED in this week's update (current effective
  // entry vs the previous one) — plus any prayer that just rolled over to
  // tomorrow's new time — get the full-bar gold fill on the board.
  let changedPrayerKeys = [];
  if (appState.mode === 'tarbiyat' && tableEntry) {
    const changeRows = getNamazChangeEntries(table);
    const activeChange = changeRows.find((r) => r.date === tableEntry.date);
    const KEY_BY_NAME = { fajr: 'fajr', zuhr: 'zuhr', asr: 'asr', maghrib: 'maghrib', ishaa: 'ishaa' };
    const fromActive = (activeChange?.changed || [])
      .map((n) => KEY_BY_NAME[n.replace(/['’]/g, '').toLowerCase()])
      .filter(Boolean);
    changedPrayerKeys = Array.from(new Set([...fromActive, ...rolledKeys]));
  }

  const totalSec = Math.max(0, Math.round(minDiff * 60));
  const hh = Math.floor(totalSec / 3600);
  const mm = Math.floor((totalSec % 3600) / 60);
  const ss = totalSec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  const countdownClock = `${pad(hh)}:${pad(mm)}:${pad(ss)}`;
  const countdownText = t('countdown.next', {
    label: nextPrayer.label,
    time: `${hh > 0 ? `${hh}h ` : ''}${pad(mm)}m ${pad(ss)}s`
  });

  const skyState = getSkyState(currentMinutesFloat, sunriseMin, sunsetMin, tahajjudMin, fajrAstroMin);

  // Subtitle keeps the NORMAL effective entry even in the Ramadan window
  // (Musty, 2026-12-05: normal times until a Ramadan timetable is
  // uploaded). The Ramadan notice is only the small card in the drawer.
  const subtitle =
    appState.mode === 'tarbiyat' && tableEntry
        ? `${appState.shortAddress} • ${t('subtitle.effective')} ${tableEntry.label}${activeTimetable.source === 'custom' ? ` • ${activeTimetable.name}` : ''}`
        : `${appState.cityName} • ${t('subtitle.prescribed')}`;

  return {
    now,
    activeDate,
    isFriday,
    table,
    activeTimetable,
    ramadanNotice,
    tableEntry,
    nextChange,
    times: finalTimes,
    sunriseStr,
    zenithStr,
    sunsetStr,
    sunriseMin,
    zenithMin,
    sunsetMin,
    prohibited,
    afterAsr,
    tahajjudMin,
    tahajjudStr,
    fajrAstroStr: astro.formatted.fajr,
    currentMinutesFloat,
    prayersList: [
      ...prayersList,
      { key: 'tahajjud', label: prayerLabel('tahajjud'), displayTime: tahajjudStr, minutes: tahajjudMin }
    ],
    alarmPrayersList: [
      ...todaySchedulePrayers,
      { key: 'tahajjud', label: prayerLabel('tahajjud'), displayTime: tahajjudStr, minutes: tahajjudMin }
    ],
    rolledKeys,
    nextPrayer,
    currentPrayer,
    currentPrayerKey: currentPrayer ? currentPrayer.key : null,
    windowStarts,
    windowEnds,
    changedPrayerKeys,
    minutesRemaining: minDiff,
    countdownClock,
    countdownText,
    skyState,
    subtitle
  };
}

// DOM References
const elTopLocation = document.getElementById('top-location-label');
const elSkyIcon = document.getElementById('sky-phase-icon');
const elSkyText = document.getElementById('sky-phase-text');
const elLiveClock = document.getElementById('live-clock-text');
const elHudNowLabel = document.getElementById('hud-now-label');
const elHudNextLabel = document.getElementById('hud-next-label');
const elHudTimer = document.getElementById('hud-timer');
const elHudTahajjud = document.getElementById('hud-tahajjud');
const elDrawerSubtitle = document.getElementById('drawer-subtitle');
const elActiveEff = document.getElementById('active-effective-date');
const elNextEff = document.getElementById('next-effective-date');
const elAzanQuickBtn = document.getElementById('btn-azan-quick'); // removed from top bar (duplicate) — may be null
const elAzanQuickIcon = document.getElementById('azan-quick-icon');
const elTestAzanBtn = document.getElementById('btn-test-azan');

// Small helper: bind only if the element exists, so removed buttons never throw.
const on = (id, evt, fn) => {
  const el = document.getElementById(id);
  if (el) el.addEventListener(evt, fn);
  return el;
};
const elAlarmBanner = document.getElementById('alarm-banner');
const elAlarmBannerTitle = document.getElementById('alarm-banner-title');
const elAlarmBannerSub = document.getElementById('alarm-banner-sub');
const elLocationPill = document.getElementById('btn-location-pill');

// Short in-app toast (round 3.4: the GPS tap used to give zero visible
// feedback when nothing came back). Shows a plain message for a few
// seconds, then hides itself. Any new toast replaces the old one.
const elAppToast = document.getElementById('app-toast');
let appToastTimer = null;
function showToast(msg, ms = 5000) {
  if (!elAppToast) return;
  elAppToast.textContent = msg;
  elAppToast.classList.remove('hidden');
  if (appToastTimer) clearTimeout(appToastTimer);
  appToastTimer = setTimeout(() => elAppToast.classList.add('hidden'), ms);
}

const SKY_ICONS = {
  Night: '☾',
  Tahajjud: '✦',
  Dawn: '◐',
  Sunrise: '🌅',
  Daylight: '☀',
  Sunset: '🌇',
  Dusk: '🌆'
};

let latestData = null;

// Lag fix (Dec 2026): tick() runs every second, but most HUD strings
// only change at minute/prayer boundaries. Writing textContent every
// second — even with an identical string — forces style/layout work
// in WebKit on every tick. Only touch the DOM when the value
// actually changed. (The countdown timer is the exception: it ticks
// every second by design and is assigned directly.)
const _hudTextCache = {};
function setHudText(el, key, value) {
  if (!el || _hudTextCache[key] === value) return;
  _hudTextCache[key] = value;
  el.textContent = value;
}

function tick() {
  const data = computeCurrentBoardData();
  latestData = data;
  syncTimetableToNative(data.activeTimetable);

  // Ramadan notice: a small card in the Times drawer only. The board,
  // countdown and alarms all keep running on the NORMAL (Feb 5) times
  // until a Ramadan timetable is uploaded (Musty, 2026-12-05).
  const elRamadanNotice = document.getElementById('ramadan-notice');
  if (elRamadanNotice) elRamadanNotice.classList.toggle('hidden', !data.ramadanNotice);

  // Update 3D Board Canvas & Texture
  const todayStreakStats = streakManager.getStats(data.now);
  boardRenderer.render({
    mosqueName: appState.mosqueName,
    subtitle: data.subtitle,
    lang: appState.lang,
    times: data.times,
    todayLog: todayStreakStats.todayLog,
    nextPrayerKey: data.nextPrayer.key,
    currentPrayerKey: data.currentPrayerKey,
    changedPrayerKeys: data.changedPrayerKeys,
    tahajjudTime: data.tahajjudStr,
    fajrAstroTime: data.fajrAstroStr,
    isTahajjudActive: data.skyState.isTahajjudActive,
    sunrise: data.sunriseStr,
    zenith: data.zenithStr,
    sunset: data.sunsetStr,
    countdownText: data.countdownText,
    minutesRemaining: data.minutesRemaining,
    isFriday: data.isFriday
  });
  // Wall bar above the board (a plane in the 3D scene, not a flat DOM
  // banner and not drawn on the board). Priority: the three strict
  // prohibited windows first ("No prayers right now — sunset" etc.),
  // then the after-'Asr bar ("No prayers until sunset") from 'Asr time
  // until sunset, else null. It follows the Sky preview scrubber
  // because `prohibited` and `afterAsr` already follow
  // currentMinutesFloat.
  let barText = null;
  if (data.prohibited) {
    barText = `${t('prohibited.title')} — ${t(`prohibited.${data.prohibited}`)}`;
  } else if (data.afterAsr) {
    barText = t('prohibited.afterAsr') + '\n' + t('prohibited.afterAsrCond');
  }
  mosqueScene.setProhibitedBar(barText, appState.lang === 'ur');
  mosqueScene.refreshBoardTexture();
  syncFlatBoardCanvas(barText);
  // Close-up view (third zoom stage): the 3D wall bar above the board
  // is cropped out at that zoom, so mirror its text in the DOM red
  // strip at the top of the screen whenever the close-up is open.
  // updateCloseupStrip is cheap to call every tick: it only touches
  // the DOM when the text, the view, or the alarm-banner stacking
  // actually changes.
  closeupBarText = barText;
  updateCloseupStrip();

  // Update 3D Sky & Lighting
  mosqueScene.updateLighting(
    data.skyState,
    data.currentMinutesFloat,
    data.sunriseMin,
    data.sunsetMin
  );

  // Update Top & Bottom HUD (change-only — see setHudText).
  setHudText(elTopLocation, 'topLocation', `${appState.mosqueName} • ${appState.cityName}`);
  setHudText(elSkyIcon, 'skyIcon', SKY_ICONS[data.skyState.phase] || '☀');
  setHudText(elSkyText, 'skyText', t(`sky.${data.skyState.phase}`));
  setHudText(elLiveClock, 'liveClock', formatMinutes12h(Math.floor(data.currentMinutesFloat)));

  // "Now:" line above "Next:" (round 3.1): the current prayer in the
  // same light green as the current-prayer row on the board. The
  // "Next:" line below it keeps its existing gold — only the current
  // line is green. The countdown timer keeps its current colour
  // (white). currentPrayer is never null — the window rule always
  // yields one — but guard anyway. (A combined prayer can never be
  // current: ties go to the partner, so displayTime is a plain time.)
  // Friday ghusl reminder: while Jumu'ah is the Next prayer, the "Now:"
  // line is replaced by the Sunnah-ghusl reminder; "Next: Jumu'ah" and
  // the countdown stay underneath.
  if (data.isFriday && data.nextPrayer && data.nextPrayer.key === 'zuhr') {
    setHudText(elHudNowLabel, 'hudNow', t('hud.ghusl'));
    elHudNowLabel.classList.remove('hidden');
  } else if (data.currentPrayer) {
    setHudText(elHudNowLabel, 'hudNow', t('hud.now', {
      label: data.currentPrayer.label,
      time: data.currentPrayer.displayTime
    }));
    elHudNowLabel.classList.remove('hidden');
  } else {
    elHudNowLabel.classList.add('hidden');
  }
  setHudText(elHudNextLabel, 'hudNext', t('hud.next', {
    label: data.nextPrayer.label,
    time: data.nextPrayer.displayTime
  }));
  elHudTimer.textContent = data.countdownClock;
  setHudText(elHudTahajjud, 'hudTahajjud', data.skyState.isTahajjudActive
    ? t('hud.tahajjudActive', { time: data.tahajjudStr, zenith: data.zenithStr })
    : t('hud.tahajjud', { time: data.tahajjudStr, zenith: data.zenithStr }));

  // Location pill tooltip names the mosque it will give directions to.
  if (_hudTextCache.locationTitle !== appState.mosqueName) {
    _hudTextCache.locationTitle = appState.mosqueName;
    elLocationPill.title = t('location.directions', { name: appState.mosqueName });
  }

  setHudText(elDrawerSubtitle, 'drawerSubtitle', `${appState.mosqueName} • ${data.subtitle}`);
  if (data.tableEntry) setHudText(elActiveEff, 'activeEff', data.tableEntry.label);
  if (data.nextChange) setHudText(elNextEff, 'nextEff', data.nextChange.label);
  // Ramadan window: active/next-change stay on the NORMAL entries
  // (Feb 5 active, Mar 10 next) — Musty, 2026-12-05. The notice card
  // above (ramadan-notice) carries the "separate timings" message.
  // When a custom timetable is active, say so under "Timing Source"
  // (the static HTML note describes the official table).
  {
    const elSourceNote = document.getElementById('schedule-source-note');
    if (elSourceNote) {
      const isCustom = !!(data.activeTimetable && data.activeTimetable.source === 'custom');
      const noteKey = isCustom
        ? `custom:${appState.lang}:${data.activeTimetable.name}:${data.activeTimetable.year}`
        : `official:${appState.lang}`;
      if (_hudTextCache.sourceNote !== noteKey) {
        _hudTextCache.sourceNote = noteKey;
        if (isCustom) {
          elSourceNote.textContent = t('times.customActive', {
            name: data.activeTimetable.name,
            year: data.activeTimetable.year
          });
        } else {
          elSourceNote.innerHTML = t('times.note');
        }
      }
    }
  }

  // Check 20-minute pre-prayer Azan alarms (only in live clock mode).
  // Ramadan 2027: NOT paused (Musty, 2026-12-05) — alarms keep firing
  // on the normal (Feb 5) times until a Ramadan timetable is uploaded.
  if (appState.manualTimeMin === null) {
    alarmManager.checkAlarms({
      nowDate: data.now,
      currentMinutes: data.currentMinutesFloat,
      prayersList: data.alarmPrayersList || data.prayersList,
      enabledMap: appState.alarmEnabled,
      leadMinutes: appState.leadMinutes,
      masterEnabled: appState.masterAlarm
    });
  }
}

// Alarm callbacks
alarmManager.onPlaybackChange = (playing) => {
  elAzanQuickBtn?.classList.toggle('playing', playing);
  if (elAzanQuickIcon) elAzanQuickIcon.textContent = playing ? '⏹' : '🔊';
  elTestAzanBtn.textContent = playing ? t('azan.stop') : t('azan.play');
  const namazPlayBtn = document.getElementById('btn-namaz-play-azan');
  if (namazPlayBtn) namazPlayBtn.textContent = playing ? t('azan.stop') : t('azan.play');
  // The banner button always says what it will DO: "Stop Azan" only
  // while the Azan is actually sounding, "▶ Play Azan" when it is not
  // (e.g. the browser blocked the timer-triggered play).
  const dismissBtn = document.getElementById('btn-dismiss-alarm');
  if (dismissBtn) dismissBtn.textContent = playing ? t('alarm.stop') : t('azan.play');
  if (playing) {
    calmManager.duckForAzan();
  } else {
    calmManager.restoreAfterAzan();
    elAlarmBanner.classList.add('hidden');
  }
};

alarmManager.onAlarmTrigger = ({ prayer, leadMinutes, played }) => {
  elAlarmBannerTitle.textContent = t('alarm.inMinutes', { label: prayer.label, n: leadMinutes });
  elAlarmBannerSub.textContent = t('alarm.startsIn', {
    label: prayer.label,
    n: leadMinutes,
    time: prayer.displayTime
  });
  // If the Azan started, offer Stop; if the browser blocked it (no
  // user gesture yet), offer Play — tapping it IS a gesture, so the
  // Azan will sound then.
  const dismissBtn = document.getElementById('btn-dismiss-alarm');
  if (dismissBtn) dismissBtn.textContent = played ? t('alarm.stop') : t('azan.play');
  elAlarmBanner.classList.remove('hidden');
};

document.getElementById('btn-dismiss-alarm').addEventListener('click', async () => {
  if (alarmManager.isPlaying) {
    alarmManager.stopAzan();
    elAlarmBanner.classList.add('hidden');
    return;
  }
  // Not playing (e.g. the browser blocked the timer-triggered Azan):
  // this tap is a real user gesture, so play it now. If it still
  // fails, say so plainly instead of going silent.
  const ok = await alarmManager.playAzan();
  if (!ok) {
    showToast('Azan is blocked — tap ▶ Play Azan again, and check the volume and the silent switch.');
  }
});

// Top-bar Azan quick button was removed (duplicate of Play Azan in Settings);
// elAzanQuickBtn is null now — no listener is bound for it.
elTestAzanBtn.addEventListener('click', () => {
  if (alarmManager.isPlaying) alarmManager.stopAzan();
  else alarmManager.playAzan();
});

// Drawer Open/Close & Tab Switching
const drawer = document.getElementById('control-drawer');
const backdrop = document.getElementById('drawer-backdrop');

function openDrawer(tabName = 'schedule') {
  drawer.classList.remove('hidden');
  backdrop.classList.remove('hidden');
  switchTab(tabName);
}

function closeDrawer() {
  drawer.classList.add('hidden');
  backdrop.classList.add('hidden');
}

function switchTab(tabName) {
  document.querySelectorAll('.tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-panel').forEach((p) => {
    p.classList.toggle('active', p.id === `tab-${tabName}`);
  });
}

document.getElementById('btn-open-drawer').addEventListener('click', () => openDrawer('journey'));
// Top-left location pill: Maps directions to the selected mosque — Apple
// Maps on iOS/iPadOS, Google Maps everywhere else. The mosque is matched
// by name in the directory (which holds the full address); if the board
// is set to a place with no directory entry, the stored lat,lng is used
// instead. Settings stay reachable from ☰ (top right) and ⚙ (bottom HUD).
document.getElementById('btn-location-pill').addEventListener('click', () => {
  const match = AHMADIYYA_MOSQUES.find((m) => m.name === appState.mosqueName);
  const dest = match || { address: `${appState.lat},${appState.lng}` };
  const isIOS =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const url = isIOS ? getAppleMapsUrl(dest) : getGoogleMapsUrl(dest);
  window.open(url, '_blank', 'noopener');
});
document.getElementById('btn-close-drawer').addEventListener('click', closeDrawer);
// Bottom HUD: Room + Sky + Settings. The old Sky / Mosque / Times /
// 20m buttons were removed — no listeners are bound for them.
// Room view (the default): whole mosque room, both arched windows visible,
// board still in centre.
const elRoomBtn = document.getElementById('btn-toggle-room');
const syncRoomBtn = () => {
  if (!elRoomBtn) return;
  if (appState.flatView) {
    elRoomBtn.classList.add('active');
    elRoomBtn.setAttribute('aria-pressed', 'true');
    elRoomBtn.textContent = `🪟 ${t('hud.room')}`;
    return;
  }
  const isRoom = mosqueScene.isRoomView();
  elRoomBtn.classList.toggle('active', isRoom);
  elRoomBtn.setAttribute('aria-pressed', String(isRoom));
  // The button always goes to the NEXT view: Room -> Board, Board ->
  // Close-up, Close-up -> Room.
  const mode = mosqueScene.viewMode;
  elRoomBtn.textContent =
    mode === 'closeup'
      ? `🪟 ${t('hud.room')}`
      : mode === 'board'
        ? `🔍 ${t('hud.closeup')}`
        : `▣ ${t('hud.board')}`;
};
// Keep the HUD button (and the close-up red strip) in step when the view
// changes from a tap on the scene. Also hide the top bar, bottom HUD and
// Sky scrubber while the Close-up view is open — the board uses the full
// viewport there, and the chrome fades back in on leaving (CSS,
// body.closeup-view).
let lastViewChangeAt = 0;
mosqueScene.onViewModeChange = () => {
  lastViewChangeAt = performance.now();
  syncRoomBtn();
  updateCloseupStrip();
  document.body.classList.toggle('closeup-view', mosqueScene.viewMode === 'closeup');
};
// Close-up exit button (bottom-right, shown only in Close-up view):
// back to Room, closing any open prayer sheet first.
on('btn-close-closeup', 'click', () => {
  closeNamazSheet();
  mosqueScene.setViewMode('room');
});
if (elRoomBtn) {
  elRoomBtn.addEventListener('click', () => {
    closeNamazSheet();
    if (appState.flatView) {
      setFlatView(false);
    } else {
      cycleView();
    }
  });
}

// Close-up view — third zoom stage: the same 3D room, zoomed further in
// on the board (a camera move inside the scene, not a flat overlay — the
// flat 2D overlay was too flat; Musty wants a bit of 3D, like in the
// environment). Near-fullscreen now: the board fills the viewport, the
// top bar and HUD hide in this view only, and the red strip moves up to
// the top of the screen (or 12px below the Azan alarm banner when that
// is showing, measured from the banner's real position). The 3D wall bar above the board is
// cropped out at this zoom, so its text is mirrored in the DOM red
// strip while the close-up is open.
let closeupBarText = null;
let closeupStripText = null;
let closeupStripTop = null;
const elCloseupStrip = document.getElementById('closeup-strip');
function updateCloseupStrip() {
  const show = mosqueScene.viewMode === 'closeup' && !!closeupBarText;
  // Rebuild the text only when it actually changes.
  if (closeupBarText !== closeupStripText) {
    closeupStripText = closeupBarText;
    elCloseupStrip.textContent = '';
    if (closeupBarText) {
      String(closeupBarText)
        .split('\n')
        .forEach((line, i) => {
          const span = document.createElement('span');
          if (i > 0) span.className = 'closeup-strip-sub';
          span.textContent = line;
          elCloseupStrip.appendChild(span);
        });
    }
  }
  // Stack below the Azan alarm banner when it is showing — measured
  // from the banner's real position, since the banner sits below the
  // top bar at a safe-area-dependent height; otherwise sit at the very
  // top — the top bar is hidden in Close-up view.
  const alarmVisible = elAlarmBanner && !elAlarmBanner.classList.contains('hidden');
  const top = alarmVisible
    ? `${Math.round(elAlarmBanner.getBoundingClientRect().bottom) + 12}px`
    : 'max(12px, env(safe-area-inset-top, 0px))';
  if (top !== closeupStripTop) {
    closeupStripTop = top;
    elCloseupStrip.style.top = top;
  }
  elCloseupStrip.classList.toggle('hidden', !show);
}
function cycleView() {
  const mode = mosqueScene.viewMode;
  if (mode === 'room') mosqueScene.setViewMode('board');
  else if (mode === 'board') mosqueScene.setViewMode('closeup');
  else mosqueScene.setViewMode('room');
  syncRoomBtn();
  updateCloseupStrip();
}
// Board view, tap on the board but on no prayer row: advance to Close-up.
mosqueScene.onBoardTapMiss = () => mosqueScene.setViewMode('closeup');
on('btn-open-settings', 'click', () => openDrawer('settings'));
// Bottom HUD Mosques button: one tap from the board straight to the
// nearest-mosques list. Opens the drawer on the More tab, expands the
// Mosques section and scrolls it into view. Also reachable by deep
// link (#mosques / ?mosques), e.g. from the contact card.
function openMosques() {
  openDrawer('settings');
  const section = document.getElementById('mosques-section');
  if (!section) return;
  section.open = true;
  requestAnimationFrame(() => section.scrollIntoView({ block: 'start' }));
}
on('btn-open-mosques', 'click', openMosques);
if (location.hash === '#mosques' || new URLSearchParams(location.search).has('mosques')) {
  openMosques();
}
// Language switch (top bar + top of Settings): flips the whole board EN ↔ UR.
const toggleLang = () => setLang(appState.lang === 'ur' ? 'en' : 'ur');
on('btn-lang-toggle', 'click', toggleLang);
on('btn-lang-toggle-settings', 'click', toggleLang);

// Guide viewer — rendered guide pages, opened from Settings. The guide
// itself stays English; only the Settings entry is translated.
const GUIDE_PAGE_COUNT = 5;
let guidePage = 1;
let guideImages = null;
const elGuideViewer = document.getElementById('guide-viewer');
const elGuideImg = document.getElementById('guide-page-img');
const elGuideLabel = document.getElementById('guide-page-label');
const elGuidePrev = document.getElementById('btn-guide-prev');
const elGuideNext = document.getElementById('btn-guide-next');
function showGuidePage(n) {
  guidePage = Math.min(Math.max(n, 1), GUIDE_PAGE_COUNT);
  if (guideImages) elGuideImg.src = guideImages[guidePage - 1];
  elGuideImg.alt = `Guide page ${guidePage} of ${GUIDE_PAGE_COUNT}`;
  elGuideLabel.textContent = `${guidePage} of ${GUIDE_PAGE_COUNT}`;
  elGuidePrev.disabled = guidePage === 1;
  elGuideNext.disabled = guidePage === GUIDE_PAGE_COUNT;
}
async function openGuide() {
  closeDrawer();
  // The pages live in a lazily-imported module (src/data/guideImages.js)
  // so the 1.1 MB of pictures only downloads when the guide is opened.
  if (!guideImages) {
    const mod = await import('./data/guideImages.js');
    guideImages = mod.GUIDE_IMAGES;
  }
  showGuidePage(1);
  elGuideViewer.classList.remove('hidden');
}
function closeGuide() {
  elGuideViewer.classList.add('hidden');
}
on('btn-open-guide', 'click', openGuide);
on('btn-close-guide', 'click', closeGuide);
on('btn-guide-prev', 'click', () => showGuidePage(guidePage - 1));
on('btn-guide-next', 'click', () => showGuidePage(guidePage + 1));
// Swipe left/right to turn pages; tap the dark backdrop to close.
let guideTouchX = null;
elGuideViewer.addEventListener('touchstart', (e) => { guideTouchX = e.changedTouches[0].clientX; }, { passive: true });
elGuideViewer.addEventListener('touchend', (e) => {
  if (guideTouchX === null) return;
  const dx = e.changedTouches[0].clientX - guideTouchX;
  guideTouchX = null;
  if (Math.abs(dx) > 50) showGuidePage(guidePage + (dx < 0 ? 1 : -1));
}, { passive: true });
elGuideViewer.addEventListener('click', (e) => { if (e.target === elGuideViewer) closeGuide(); });
backdrop.addEventListener('click', closeDrawer);

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

// Mode Switcher (Tarbiyat 2026 Table vs City Astronomical)
const btnModeTarbiyat = document.getElementById('mode-tarbiyat');
const btnModeAstro = document.getElementById('mode-astro');

function syncModeButtons() {
  btnModeTarbiyat.classList.toggle('active', appState.mode === 'tarbiyat');
  btnModeAstro.classList.toggle('active', appState.mode === 'astro');
}

btnModeTarbiyat.addEventListener('click', () => {
  appState.mode = 'tarbiyat';
  saveState();
  syncModeButtons();
  tick();
  renderOverrideRows();
});

btnModeAstro.addEventListener('click', () => {
  appState.mode = 'astro';
  saveState();
  syncModeButtons();
  tick();
  renderOverrideRows();
});

// Custom Prayer Time Override Editor
function renderOverrideRows() {
  const container = document.getElementById('custom-override-rows');
  container.innerHTML = '';
  const data = computeCurrentBoardData();

  const items = [
    { key: 'fajr', label: prayerLabel('fajr') },
    // On Fridays this row is Jumu'ah and edits overrides.jumuah (default
    // 1:30 PM); on other days it is Zuhr and edits overrides.zuhr.
    { key: 'zuhr', label: prayerLabel('zuhr'), overrideKey: data.isFriday ? 'jumuah' : 'zuhr' },
    { key: 'asr', label: prayerLabel('asr'), combinable: 'Combined with Zuhr' },
    { key: 'maghrib', label: prayerLabel('maghrib') },
    { key: 'ishaa', label: prayerLabel('ishaa'), combinable: 'Combined with Maghrib' }
  ];

  for (const item of items) {
    const val = data.times[item.key];
    const isCombined = String(val).toLowerCase().includes('combined');
    const mins = parseTimeToMinutes(val);

    const row = document.createElement('div');
    row.className = 'override-row';
    row.innerHTML = `
      <span class="override-name">${item.label}</span>
      <div class="override-controls">
        ${
          item.combinable
            ? `<label class="combined-chk">
                 <input type="checkbox" data-combine="${item.key}" ${isCombined ? 'checked' : ''} />
                 ${t('override.combined')}
               </label>`
            : ''
        }
        <input type="time" data-prayer="${item.key}" value="${mins !== null ? formatMinutes24h(mins) : ''}" ${
      isCombined ? 'disabled' : ''
    } />
      </div>
    `;

    const timeInput = row.querySelector(`input[type="time"]`);
    timeInput.addEventListener('change', (e) => {
      if (!e.target.value) return;
      const m = parseTimeToMinutes(e.target.value);
      if (m !== null) {
        appState.overrides[item.overrideKey || item.key] = formatMinutes12h(m);
        saveState();
        tick();
      }
    });

    const combChk = row.querySelector(`input[data-combine]`);
    if (combChk) {
      combChk.addEventListener('change', (e) => {
        if (e.target.checked) {
          appState.overrides[item.key] = item.combinable;
          timeInput.disabled = true;
        } else {
          const fallbackMin = item.key === 'asr' ? 16 * 60 : 21 * 60;
          appState.overrides[item.key] = formatMinutes12h(fallbackMin);
          timeInput.disabled = false;
          timeInput.value = formatMinutes24h(fallbackMin);
        }
        saveState();
        tick();
      });
    }

    container.appendChild(row);
  }
}

document.getElementById('btn-reset-overrides').addEventListener('click', () => {
  appState.overrides = {};
  saveState();
  tick();
  renderOverrideRows();
});

// Schedule Table List (Namaz Change Dates Only) & Date Preview
function renderScheduleTableList() {
  const container = document.getElementById('schedule-table-list');
  const activeTimetable = getBoardTimetable();
  const table = getNamazChangeEntries(activeTimetable.table);
  const tableLabel = document.querySelector('#tab-schedule details .details-summary .card-label');
  if (tableLabel) {
    tableLabel.textContent = activeTimetable.source === 'custom'
      ? `${activeTimetable.name} — Effective Date Table`
      : `${activeTimetable.table[0]?.date?.slice(0, 4) || ''} Effective Date Table`;
  }
  const activeEntry = computeCurrentBoardData().tableEntry;
  container.replaceChildren();

  for (const row of table) {
    const el = document.createElement('div');
    el.className = `sched-item ${activeEntry && activeEntry.date === row.date ? 'active' : ''}`;
    el.title = `Changed: ${row.changed.join(', ')}`;
    const labelEl = document.createElement('strong');
    labelEl.textContent = String(row.label ?? '');
    const cells = [
      String(row.fajr ?? '').replace(' AM', 'a'),
      String(row.zuhr ?? '').replace(' PM', 'p'),
      String(row.asr ?? '').includes('Combined') ? 'Comb.' : String(row.asr ?? '').replace(' PM', 'p'),
      String(row.maghrib ?? '').replace(' PM', 'p'),
      String(row.ishaa ?? '').includes('Combined') ? 'Comb.' : String(row.ishaa ?? '').replace(' PM', 'p')
    ];
    el.appendChild(labelEl);
    for (const cellText of cells) {
      const span = document.createElement('span');
      span.textContent = cellText;
      el.appendChild(span);
    }
    el.addEventListener('click', () => {
      appState.previewDateStr = row.date;
      document.getElementById('preview-date-input').value = row.date;
      saveState();
      tick();
      renderScheduleTableList();
      renderOverrideRows();
    });
    container.appendChild(el);
  }
}

const previewDateInput = document.getElementById('preview-date-input');
if (appState.previewDateStr) previewDateInput.value = appState.previewDateStr;
previewDateInput.addEventListener('change', (e) => {
  appState.previewDateStr = e.target.value || null;
  saveState();
  tick();
  renderScheduleTableList();
  renderOverrideRows();
});
document.getElementById('btn-reset-date').addEventListener('click', () => {
  appState.previewDateStr = null;
  previewDateInput.value = '';
  saveState();
  tick();
  renderScheduleTableList();
  renderOverrideRows();
});

// Export / Import JSON Schedule (for 2027 updates!)
document.getElementById('btn-export-json').addEventListener('click', () => {
  const active = getBoardTimetable();
  const table = active.table;
  const blob = new Blob([JSON.stringify(table, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = active.source === 'custom'
    ? `${active.name.replace(/\s+/g, '-').toLowerCase()}-schedule.json`
    : `tarbiyat-prayer-schedule-${table[0]?.date?.slice(0, 4) || ''}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

document.getElementById('input-import-json').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const validation = validateScheduleJson(parsed);
    if (!validation.ok) {
      alert(validation.error);
      return;
    }
    const year = Number(String(validation.rows[0].date).slice(0, 4)) || new Date().getFullYear();
    saveCustomTimetable({ name: `Imported JSON ${year}`, year, rows: validation.rows, sourceFile: file.name });
    setActiveTimetableSource('custom');
    appState.customTable = null;
    saveState();
    tick();
    renderScheduleTableList();
    renderOverrideRows();
    window.dispatchEvent(new CustomEvent('pb:timetable-changed'));
    alert(`Imported ${validation.rows.length} effective schedule dates successfully!`);
  } catch {
    alert('Could not parse JSON file.');
  } finally {
    e.target.value = '';
  }
});

// Location Search, GPS & Nearest Ahmadiyya Mosques — only the 2 nearest
// are shown; the rest sit inside a collapsed "Show more mosques" section.
function renderNearestMosques() {
  const list = document.getElementById('nearest-mosques-list');
  const nearest = findNearestMosques(appState.lat, appState.lng, 6);
  list.innerHTML = '';

  const makeCard = (m, i) => {
    const km = m.distanceKm < 10 ? m.distanceKm.toFixed(1) : Math.round(m.distanceKm);
    const mi = (m.distanceKm * 0.621371).toFixed(1);
    const card = document.createElement('div');
    card.className = `mosque-card ${i === 0 ? 'nearest' : ''}`;
    card.innerHTML = `
      <div class="mosque-top">
        <span class="mosque-name">${i === 0 ? '★ ' : ''}${m.name}</span>
        <span class="mosque-dist">${km} km (${mi} mi)</span>
      </div>
      <div class="mosque-addr">${m.type} • ${m.address}</div>
      <div class="mosque-actions">
        <a class="mosque-link" href="${getGoogleMapsUrl(m)}" target="_blank" rel="noopener">🗺 Google Maps</a>
        <a class="mosque-link" href="${getAppleMapsUrl(m)}" target="_blank" rel="noopener">🧭 Apple Maps</a>
        <button class="mosque-link" data-select-mosque="${m.id}">${t('mosques.setOnBoard')}</button>
      </div>
    `;
    card.querySelector('[data-select-mosque]').addEventListener('click', () => {
      appState.mosqueName = m.name;
      appState.shortAddress = m.shortAddress;
      appState.cityName = m.city;
      appState.lat = m.lat;
      appState.lng = m.lng;
      appState.tz = m.tz;
      saveState();
      mosqueScene.atmosphere?.fetchLiveWeather(appState.lat, appState.lng);
      tick();
      renderNearestMosques();
      renderOverrideRows();
    });
    return card;
  };

  nearest.slice(0, 2).forEach((m, i) => list.appendChild(makeCard(m, i)));
  if (nearest.length > 2) {
    const details = document.createElement('details');
    details.className = 'mosque-more';
    const summary = document.createElement('summary');
    summary.className = 'mosque-more-summary';
    summary.textContent = t('mosques.showMore');
    details.appendChild(summary);
    const more = document.createElement('div');
    more.className = 'mosques-list';
    nearest.slice(2).forEach((m, i) => more.appendChild(makeCard(m, i + 2)));
    details.appendChild(more);
    list.appendChild(details);
  }
}

async function fetchWithTimeout(url, timeoutMs = 8000) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function resolveTimezoneForCoords(lat, lng, fallbackTz = null) {
  if (fallbackTz) return fallbackTz;
  try {
    const url = `${OPEN_METEO_FORECAST_URL}?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lng)}&current=temperature_2m&timezone=auto`;
    const res = await fetchWithTimeout(url, 6000);
    const data = await res.json();
    if (typeof data?.timezone === 'string' && data.timezone.includes('/')) {
      return data.timezone;
    }
  } catch {
    // Offline or timed out — fall back to browser timezone
  }
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

function applySelectedLocation({ cityName, lat, lng, tz = null, nearbyKm = 30 }) {
  appState.cityName = cityName;
  appState.lat = lat;
  appState.lng = lng;
  const nearest = findNearestMosques(lat, lng, 1)[0];
  if (nearest && nearest.distanceKm < nearbyKm) {
    appState.mosqueName = nearest.name;
    appState.shortAddress = nearest.shortAddress;
    appState.tz = tz || nearest.tz;
  } else {
    appState.mosqueName = cityName;
    appState.shortAddress = cityName;
    appState.tz = tz || Intl.DateTimeFormat().resolvedOptions().timeZone || null;
    appState.mode = 'astro';
    syncModeButtons();
  }
  saveState();
  mosqueScene.atmosphere?.fetchLiveWeather(appState.lat, appState.lng);
  tick();
  renderNearestMosques();
  renderOverrideRows();
}

function renderOfflineCityPresets(resultsEl) {
  resultsEl.replaceChildren();
  const msg = document.createElement('div');
  msg.className = 'helper-text';
  msg.textContent = 'Search offline — pick a city preset below.';
  resultsEl.appendChild(msg);
  for (const city of POPULAR_CITIES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'search-result-item';
    btn.textContent = city.name;
    btn.addEventListener('click', () => {
      applySelectedLocation({
        cityName: city.name,
        lat: city.lat,
        lng: city.lng,
        tz: city.tz
      });
      resultsEl.classList.add('hidden');
    });
    resultsEl.appendChild(btn);
  }
}

document.getElementById('btn-city-search').addEventListener('click', async () => {
  const q = document.getElementById('city-search-input').value.trim();
  if (!q) return;
  const resultsEl = document.getElementById('city-search-results');
  resultsEl.classList.remove('hidden');
  resultsEl.replaceChildren();
  const loading = document.createElement('div');
  loading.className = 'helper-text';
  loading.textContent = 'Searching...';
  resultsEl.appendChild(loading);
  try {
    const res = await fetchWithTimeout(
      `${NOMINATIM_SEARCH_URL}?format=json&limit=4&q=${encodeURIComponent(q)}`,
      8000
    );
    const items = await res.json();
    resultsEl.replaceChildren();
    if (!Array.isArray(items) || !items.length) {
      const empty = document.createElement('div');
      empty.className = 'helper-text';
      empty.textContent = 'No cities found. Try another name.';
      resultsEl.appendChild(empty);
      return;
    }
    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'search-result-item';
      btn.textContent = item.display_name;
      btn.addEventListener('click', async () => {
        const shortName = item.display_name.split(',').slice(0, 2).join(',').trim();
        const lat = parseFloat(item.lat);
        const lng = parseFloat(item.lon);
        const nearest = findNearestMosques(lat, lng, 1)[0];
        const tz = await resolveTimezoneForCoords(lat, lng, nearest && nearest.distanceKm < 30 ? nearest.tz : null);
        applySelectedLocation({ cityName: shortName, lat, lng, tz, nearbyKm: 30 });
        resultsEl.classList.add('hidden');
      });
      resultsEl.appendChild(btn);
    }
  } catch {
    renderOfflineCityPresets(resultsEl);
  }
});

document.getElementById('btn-detect-gps').addEventListener('click', () => {
  if (!navigator.geolocation) {
    showToast(t('gps.unsupported'));
    return;
  }
  // Instant feedback on every tap, so the button never looks dead while
  // the permission prompt (or a slow fix) is pending.
  showToast(t('gps.locating'), 10000);
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      if (appToastTimer) {
        clearTimeout(appToastTimer);
        appToastTimer = null;
      }
      elAppToast.classList.add('hidden');
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      const nearest = findNearestMosques(lat, lng, 1)[0];
      const tz = await resolveTimezoneForCoords(lat, lng, nearest && nearest.distanceKm < 35 ? nearest.tz : null);
      if (nearest && nearest.distanceKm < 35) {
        applySelectedLocation({ cityName: nearest.city, lat, lng, tz, nearbyKm: 35 });
      } else {
        const coordLabel = `${lat.toFixed(2)}°, ${lng.toFixed(2)}°`;
        appState.mosqueName = 'My Location';
        appState.cityName = coordLabel;
        appState.shortAddress = coordLabel;
        appState.lat = lat;
        appState.lng = lng;
        appState.tz = tz;
        appState.mode = 'astro';
        syncModeButtons();
        saveState();
        mosqueScene.atmosphere?.fetchLiveWeather(appState.lat, appState.lng);
        tick();
        renderNearestMosques();
        renderOverrideRows();
      }
    },
    (err) => {
      if (appToastTimer) {
        clearTimeout(appToastTimer);
        appToastTimer = null;
      }
      // 1 = permission denied, 3 = timed out, anything else = unavailable.
      const denied = err && (err.code === 1 || err.code === err.PERMISSION_DENIED);
      showToast(denied ? t('gps.denied') : t('gps.unavailable'));
    },
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
  );
});

// Alarms Tab Controls
const toggleMasterAlarm = document.getElementById('toggle-master-alarm');
toggleMasterAlarm.checked = appState.masterAlarm;
toggleMasterAlarm.addEventListener('change', (e) => {
  appState.masterAlarm = e.target.checked;
  saveState();
});

const volSlider = document.getElementById('azan-volume');
volSlider.value = appState.volume;
volSlider.addEventListener('input', (e) => {
  appState.volume = parseFloat(e.target.value);
  alarmManager.setVolume(appState.volume);
  saveState();
});

const leadSelect = document.getElementById('alarm-lead-minutes');
leadSelect.value = String(appState.leadMinutes);
leadSelect.addEventListener('change', (e) => {
  appState.leadMinutes = parseInt(e.target.value, 10);
  saveState();
});

function renderPrayerAlarmToggles() {
  const wrap = document.getElementById('prayer-alarm-toggles');
  wrap.innerHTML = '';
  const list = [
    { key: 'fajr', label: prayerLabel('fajr') },
    { key: 'zuhr', label: prayerLabel('zuhr') },
    { key: 'asr', label: prayerLabel('asr') },
    { key: 'maghrib', label: prayerLabel('maghrib') },
    { key: 'ishaa', label: prayerLabel('ishaa') },
    { key: 'tahajjud', label: prayerLabel('tahajjud') }
  ];
  for (const p of list) {
    const item = document.createElement('div');
    item.className = 'prayer-toggle-item';
    item.innerHTML = `
      <span>${p.label}</span>
      <label class="switch">
        <input type="checkbox" ${appState.alarmEnabled[p.key] ? 'checked' : ''} />
        <span class="slider"></span>
      </label>
    `;
    item.querySelector('input').addEventListener('change', (e) => {
      appState.alarmEnabled[p.key] = e.target.checked;
      saveState();
    });
    wrap.appendChild(item);
  }
}

const btnEnableNotifs = document.getElementById('btn-enable-notifs');
btnEnableNotifs.addEventListener('click', async () => {
  const res = await alarmManager.requestNotificationPermission();
  if (res === 'granted') {
    btnEnableNotifs.textContent = t('azan.notifsOn');
    alarmManager.sendNotification(
      '🕌 Prayer Board Notifications Active',
      `You will be notified ${appState.leadMinutes} minutes before enabled prayers.`
    );
  } else {
    alert('Notification permission was not granted by the browser.');
  }
});

document.getElementById('btn-export-ics').addEventListener('click', () => {
  alarmManager.downloadIcsReminders({
    mosqueName: appState.mosqueName,
    getPrayersForDate: (date) =>
      computeCurrentBoardData(date).alarmPrayersList.filter((p) => appState.alarmEnabled[p.key]),
    timeZone: appState.tz || Intl.DateTimeFormat().resolvedOptions().timeZone,
    leadMinutes: appState.leadMinutes,
    days: 7
  });
});

let wakeLockOn = false;
const btnWakeLock = document.getElementById('btn-wakelock');
btnWakeLock.addEventListener('click', async () => {
  wakeLockOn = await alarmManager.toggleWakeLock(!wakeLockOn);
  appState.wakeLock = wakeLockOn;
  saveState();
  btnWakeLock.textContent = wakeLockOn ? t('azan.wakelockOn') : t('azan.wakelockOff');
});
// Restore 'Keep screen on' after a reload if it was on (the Wake Lock API
// releases the lock on reload / tab hide, so the setting must be re-requested).
// Failures are silent by design (e.g. the page loaded in a hidden tab, or
// the browser has no Wake Lock API) — the button then simply stays OFF.
async function restoreWakeLock() {
  if (!appState.wakeLock) return;
  wakeLockOn = await alarmManager.toggleWakeLock(true);
  btnWakeLock.textContent = wakeLockOn ? t('azan.wakelockOn') : t('azan.wakelockOff');
  if (!wakeLockOn) {
    appState.wakeLock = false;
    saveState();
  }
}
restoreWakeLock();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && appState.wakeLock && !wakeLockOn) restoreWakeLock();
});

// Sky Scrubber & 3D View Controls
const scrubberBar = document.getElementById('sky-scrubber-bar');
const skySlider = document.getElementById('sky-slider');
const scrubberTimeLabel = document.getElementById('scrubber-time-label');

function updateScrubberLabel() {
  if (appState.manualTimeMin === null) {
    scrubberTimeLabel.textContent = t('scrubber.liveClock');
    if (latestData) skySlider.value = Math.floor(latestData.currentMinutesFloat);
  } else {
    scrubberTimeLabel.textContent = formatMinutes12h(appState.manualTimeMin);
  }
}

// Bottom-HUD Sky button: the scrubber lives on the main area now (the
// duplicate "Open Day / Night Sky Scrubber" button in Settings > 3D View
// is gone). Tapping Sky opens the scrubber floating just above the HUD.
on('btn-toggle-sky', 'click', () => {
  const btn = document.getElementById('btn-toggle-sky');
  const nowHidden = scrubberBar.classList.toggle('hidden');
  if (btn) {
    btn.classList.toggle('active', !nowHidden);
    btn.setAttribute('aria-pressed', String(!nowHidden));
  }
  if (!nowHidden && latestData) {
    skySlider.value = Math.floor(latestData.currentMinutesFloat);
    updateScrubberLabel();
  }
});

skySlider.addEventListener('input', (e) => {
  appState.manualTimeMin = parseInt(e.target.value, 10);
  updateScrubberLabel();
  tick();
});

document.querySelectorAll('.scrubber-presets .chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const preset = btn.dataset.preset;
    const d = latestData || computeCurrentBoardData();
    if (preset === 'live') {
      appState.manualTimeMin = null;
      // Sync the thumb back to the live time (it used to stay at the preset).
      skySlider.value = Math.floor(d.currentMinutesFloat);
      saveState();
    } else if (preset === 'tahajjud') {
      appState.manualTimeMin = d.tahajjudMin + 15;
    } else if (preset === 'sunrise') {
      appState.manualTimeMin = d.sunriseMin + 5;
    } else if (preset === 'noon') {
      appState.manualTimeMin = 13 * 60;
    } else if (preset === 'sunset') {
      appState.manualTimeMin = d.sunsetMin - 10;
    } else if (preset === 'night') {
      appState.manualTimeMin = 21 * 60 + 42; // 9:42 PM
    }
    if (appState.manualTimeMin !== null) {
      skySlider.value = appState.manualTimeMin;
    }
    updateScrubberLabel();
    tick();
  });
});

const toggleMotion = document.getElementById('toggle-camera-motion');
toggleMotion.checked = appState.motionEnabled;
toggleMotion.addEventListener('change', (e) => {
  appState.motionEnabled = e.target.checked;
  appState.motionExplicit = true;
  mosqueScene.setMotionEnabled(appState.motionEnabled);
  saveState();
});

document.getElementById('btn-reset-camera').addEventListener('click', () => {
  mosqueScene.resetCamera();
});

// ---- Tap-a-prayer zoom + Namaz detail sheet ----
// Rakats / windows from Deeni Nisab, as already cited in the app — nothing invented.
// Fazila quotes are the exact verified English texts (sunnah.com) and the
// published Urdu translations — do not paraphrase. References stay in Latin
// script in both languages.
const PRAYER_DETAILS = {
  fajr: {
    label: 'Fajr',
    rakats: '2 Sunnah + 2 Fard',
    window: 'True dawn until just before sunrise',
    fazila: {
      en: 'The two rak\'ahs at dawn are better than this world and what it contains.',
      ur: 'فجر کی دو رکعت (سنت) دنیا اور جو کچھ اس میں ہے سے بہتر ہیں۔',
      ref: 'Sahih Muslim 725a'
    },
    noteEn: 'No voluntary prayer after Fajr until the sun has risen.',
    noteUr: 'فجر کے بعد سورج نکلنے تک کوئی نفلی نماز نہیں۔'
  },
  zuhr: {
    label: 'Zuhr',
    rakats: '4 Sunnah (or 2) + 4 Fard + 2 or 4 Sunnah after',
    window: 'After the sun declines until ‘Asr begins',
    fazila: {
      en: 'Whoever maintains four Rak\'ah before Az-Zuhr and four after it, Allah makes him prohibited for the Fire.',
      ur: 'جس نے ظہر سے پہلے کی چار رکعتوں اور اس کے بعد کی چار رکعتوں پر محافظت کی تو اللہ اس کو جہنم کی آگ پر حرام کر دے گا۔',
      ref: "Jami' at-Tirmidhi 428"
    },
    noteEn: 'No prayer at the exact zenith (sun at its peak).',
    noteUr: 'عین زوال کے وقت نماز نہیں۔'
  },
  asr: {
    label: '‘Asr',
    rakats: '4 Fard',
    window: 'After Zuhr ends until the sunlight turns pale',
    fazila: {
      en: 'Whoever prays the two cool prayers (Asr and Fajr) will go to Paradise.',
      ur: 'جو شخص دو ٹھنڈے وقتوں کی نمازوں کو پابندی سے ادا کر دے گا، وہ جنت میں جائے گا۔',
      ref: 'Sahih al-Bukhari 574'
    },
    // No note on the 'Asr sheet (Musty, 2026-12-02): the after-'Asr
    // "No prayers until sunset" message lives on the wall bar above the
    // board instead, from 'Asr time until sunset.
  },
  maghrib: {
    label: 'Maghrib',
    rakats: '3 Fard + 2 Sunnah',
    window: 'After sunset until twilight ends',
    fazila: {
      en: '"Pray before the Maghrib (compulsory) prayer." He said it thrice, and the third time: "Whoever wants to offer it can do so."',
      ur: 'مغرب کے فرض سے پہلے (سنت کی دو رکعتیں) پڑھا کرو۔ تیسری مرتبہ آپ صلی اللہ علیہ وسلم نے یوں فرمایا کہ جس کا جی چاہے کیونکہ آپ صلی اللہ علیہ وسلم کو یہ بات پسند نہ تھی کہ لوگ اسے لازمی سمجھ بیٹھیں۔',
      ref: 'Sahih al-Bukhari 1183'
    },
    noteEn: 'No prayer at the exact moment of sunset.',
    noteUr: 'عین غروبِ آفتاب کے وقت نماز نہیں۔'
  },
  ishaa: {
    label: '‘Ishaa’',
    rakats: '4 Fard + 2 Sunnah, then 3 Witr',
    window: 'After twilight until midnight',
    fazila: {
      en: "Whoever performs the 'Isha' prayer in congregation, it is as if he has prayed for half the night.",
      ur: 'جس نے عشاء جماعت سے پڑھی، گویا اس نے آدھی رات تک قیام کیا۔',
      ref: 'Sahih Muslim 656a'
    },
    noteEn: 'No restriction after Isha until Fajr.',
    noteUr: 'عشاء کے بعد فجر تک کوئی ممانعت نہیں۔'
  }
};

let namazSheetKey = null;
const elNamazSheet = document.getElementById('namaz-sheet');
const elNamazBackdrop = document.getElementById('namaz-backdrop');

function openNamazSheet(key) {
  const details = PRAYER_DETAILS[key];
  if (!details || !latestData) return;
  // Friday: the Zuhr sheet becomes the Jumu'ah sheet (same internal
  // 'zuhr' key). Jumu'ah is 2 Fard; the fazila is the ghusl hadith —
  // Sahih al-Bukhari 877, English verified word-for-word on sunnah.com,
  // Urdu as printed in Sahih al-Bukhari Vol. 2, p. 276 (new.alislam.org).
  // Sunnah rakats before/after Jumu'ah are deliberately not listed here
  // (they vary) — flag to Musty rather than guessing.
  const jumuahDetails =
    key === 'zuhr' && latestData.isFriday
      ? {
          rakats: '2 Fard',
          window: 'After the sun declines until ‘Asr begins',
          fazila: {
            en: 'Anyone of you attending the Friday (prayers) should take a bath.',
            ur: 'جب تم میں سے کوئی جمعہ کے دن آئے تو چاہیے کہ وہ نہالے۔',
            ref: 'Sahih al-Bukhari 877'
          },
          noteEn: 'No prayer at the exact zenith (sun at its peak).',
          noteUr: 'عین زوال کے وقت نماز نہیں۔'
        }
      : null;
  const d = jumuahDetails ? { ...details, ...jumuahDetails } : details;
  namazSheetKey = key;
  const data = latestData;
  const prayer = data.prayersList.find((p) => p.key === key);
  let timeStr = prayer ? prayer.displayTime : data.times[key];

  // A combined prayer has no time of its own: show the partner's time and
  // count down to it — "Combined with Zuhr — 2:00 PM" instead of the old
  // "TIME NOT SET" header with a "—" countdown.
  let mins = prayer ? prayer.minutes : parseTimeToMinutes(timeStr);
  if (mins === null) {
    const partnerKey = key === 'asr' ? 'zuhr' : key === 'ishaa' ? 'maghrib' : null;
    const partner = partnerKey ? data.prayersList.find((p) => p.key === partnerKey) : null;
    if (partner && partner.minutes !== null) {
      mins = partner.minutes;
      timeStr =
        appState.lang === 'ur'
          ? `${key === 'asr' ? (data.isFriday ? 'جمعہ کے ساتھ' : 'ظہر کے ساتھ') : 'مغرب کے ساتھ'} — ${partner.displayTime}`
          : `${timeStr} — ${partner.displayTime}`;
    }
  }

  // Status / countdown. "Next" and "current" follow the window rule (the
  // same rule as the board): a prayer is current while its window is open.
  const fmtDiff = (diffMin) => {
    const h = Math.floor(diffMin / 60);
    const m = Math.round(diffMin % 60);
    return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m} min`;
  };
  let status = '';
  let countdown = '';
  if (data.nextPrayer && data.nextPrayer.key === key) {
    status = t('sheet.nextIn', { clock: data.countdownClock });
    countdown = data.countdownClock;
  } else if (data.currentPrayerKey === key) {
    // Window is open now: count down to the end of this prayer's window.
    status = t('sheet.now');
    const end = data.windowEnds[key];
    let diff = end - data.currentMinutesFloat;
    if (diff <= 0) diff += 1440;
    countdown = fmtDiff(diff);
  } else if (mins !== null) {
    let diff = mins - data.currentMinutesFloat;
    const passedToday = diff <= 0;
    if (diff <= 0) diff += 1440;
    countdown = fmtDiff(diff);
    status = passedToday ? t('sheet.passed') : t('sheet.laterIn', { countdown });
  } else {
    status = t('sheet.noTime');
  }

  let windowText = d.window;
  // Combined-prayer note: Asr gets the Zuhr note, Isha the Maghrib note.
  // (Round 3.1: the Isha note was missing — only Asr had one.)
  if (String(timeStr).toLowerCase().includes('combined')) {
    if (key === 'asr')
      windowText += data.isFriday ? t('sheet.combinedNoteJumuah') : t('sheet.combinedNote');
    else if (key === 'ishaa') windowText += t('sheet.combinedNoteMaghrib');
  }

  // The sheet heading is ALWAYS the prayer the user tapped
  // (prayerLabel(key)) — the partner ('Zuhr' / 'Maghrib') only ever
  // supplies the TIME and the countdown above, never the heading.
  // That is the round-3.1 fix for the reported "'Asr opened a sheet
  // headed Zuhr": the heading has exactly one source, the tapped key.
  const ur = appState.lang === 'ur';
  const name = prayerLabel(key);
  document.getElementById('namaz-title').textContent = name;
  document.getElementById('namaz-time').textContent = timeStr || '--:--';
  document.getElementById('namaz-status').textContent = status;
  document.getElementById('namaz-window').textContent = windowText;
  document.getElementById('namaz-rakats').textContent = d.rakats;
  document.getElementById('namaz-countdown').textContent = countdown || '—';
  document.getElementById('namaz-azan-label').textContent = t('sheet.azanBefore', {
    n: appState.leadMinutes,
    name
  });
  const fazilaQuoteEl = document.getElementById('namaz-fazila-quote');
  fazilaQuoteEl.textContent = ur ? d.fazila.ur : d.fazila.en;
  fazilaQuoteEl.dir = ur ? 'rtl' : 'ltr';
  document.getElementById('namaz-fazila-ref').textContent = d.fazila.ref;
  // The note line is per-prayer; entries without one (currently 'Asr —
  // its message lives on the wall bar) hide the line entirely.
  const noteEl = document.getElementById('namaz-note');
  if (d.noteEn || d.noteUr) {
    noteEl.textContent = ur ? d.noteUr : d.noteEn;
    noteEl.dir = ur ? 'rtl' : 'ltr';
    noteEl.classList.remove('hidden');
  } else {
    noteEl.classList.add('hidden');
  }
  const toggle = document.getElementById('namaz-azan-toggle');
  toggle.checked = !!appState.alarmEnabled[key];
  syncNamazSheetCheckin(key);

  // Zoom into the board (board view + a little extra zoom) and show the sheet.
  // From Room view, go to Board view; from Board or Close-up, stay where
  // the user already is (dropping back to Board from Close-up would lose
  // their place).
  if (mosqueScene.isRoomView()) mosqueScene.setViewMode('board');
  syncRoomBtn();
  mosqueScene.setFocusZoom(1.18);
  elNamazSheet.classList.remove('hidden');
  elNamazBackdrop.classList.remove('hidden');
}

function closeNamazSheet() {
  if (!namazSheetKey && elNamazSheet.classList.contains('hidden')) return;
  namazSheetKey = null;
  elNamazSheet.classList.add('hidden');
  elNamazBackdrop.classList.add('hidden');
  mosqueScene.setFocusZoom(1);
}

document.getElementById('btn-close-namaz').addEventListener('click', closeNamazSheet);
elNamazBackdrop.addEventListener('click', closeNamazSheet);
document.getElementById('namaz-azan-toggle').addEventListener('change', (e) => {
  if (!namazSheetKey) return;
  appState.alarmEnabled[namazSheetKey] = e.target.checked;
  saveState();
  renderPrayerAlarmToggles();
});
document.getElementById('btn-namaz-play-azan').addEventListener('click', () => {
  if (alarmManager.isPlaying) alarmManager.stopAzan();
  else alarmManager.playAzan();
});

// Board taps: the scene itself zooms in from Room view on a board tap and
// zooms out on a tap outside the board; onBoardTap only fires for a tap on
// a prayer row in board view, which opens that prayer's detail sheet.
// A tap that lands mid-zoom (600 ms transition + 150 ms fallback = 750 ms)
// is deferred until the camera settles instead of being dropped.
mosqueScene.onBoardTap = (key) => {
  const sinceZoom = performance.now() - lastViewChangeAt;
  if (sinceZoom < 750) {
    setTimeout(() => openNamazSheet(key), 750 - sinceZoom);
  } else {
    openNamazSheet(key);
  }
};


// ---- Live Window Weather Pill (Open-Meteo, silent offline) ----
const elSkyWeather = document.getElementById('sky-weather-text');
const WEATHER_ICONS = { clear: '', cloudy: '☁', rain: '🌧', snow: '❄' };
if (mosqueScene.atmosphere) {
  mosqueScene.atmosphere.onWeatherUpdate = (info) => {
    if (!elSkyWeather || !info) return;
    const icon = WEATHER_ICONS[info.mode] || '';
    elSkyWeather.textContent = `• ${icon ? icon + ' ' : ''}${info.tempC}°C`;
    elSkyWeather.classList.remove('hidden');
  };
  mosqueScene.atmosphere.fetchLiveWeather(appState.lat, appState.lng);
}

// ---- Calm / Sanctuary Mode (Darood Sharif + Serene Atmosphere) ----
const elBtnToggleCalm = document.getElementById('btn-toggle-calm');
const elCalmDock = document.getElementById('calm-dock');
const elCalmTrackTitle = document.getElementById('calm-track-title');
const elCalmTrackSub = document.getElementById('calm-track-sub');
const elCalmSettingsTitle = document.getElementById('calm-settings-title');
const elCalmSettingsSub = document.getElementById('calm-settings-sub');
const elBtnCalmPlay = document.getElementById('btn-calm-play');
const elCalmVolume = document.getElementById('calm-volume');
const elBtnCalmBreath = document.getElementById('btn-calm-breath');
const elCalmBreathRing = document.getElementById('calm-breath-ring');
const elCalmBreathLabel = document.getElementById('calm-breath-label');
const elBtnCalmTimer = document.getElementById('btn-calm-timer');
const elCalmTimerLabel = document.getElementById('calm-timer-label');
const elBtnResetCalmAudio = document.getElementById('btn-reset-calm-audio');

let calmAcquiredWakeLock = false;
let breathGuideOn = false;
let breathTimerId = null;
const TIMER_PRESETS = [0, 10, 20, 30];

if (elCalmVolume) elCalmVolume.value = String(appState.calmVolume ?? 0.55);

function syncCalmUI(state) {
  const active = state.active;
  document.body.classList.toggle('calm-mode', active);
  if (elCalmDock) elCalmDock.classList.toggle('hidden', !active);
  if (elBtnToggleCalm) {
    elBtnToggleCalm.classList.toggle('active', active);
    elBtnToggleCalm.setAttribute('aria-pressed', String(active));
  }
  if (elBtnCalmPlay) {
    elBtnCalmPlay.textContent = state.isPlaying ? '⏸' : '▶';
    elBtnCalmPlay.classList.toggle('is-playing', state.isPlaying);
  }
  if (elCalmTrackTitle) elCalmTrackTitle.textContent = state.trackTitle;
  if (elCalmTrackSub) {
    elCalmTrackSub.textContent = state.isDucked ? t('calm.ducked') : state.trackSubtitle;
  }
  if (elCalmSettingsTitle) elCalmSettingsTitle.textContent = state.trackTitle;
  if (elCalmSettingsSub) elCalmSettingsSub.textContent = state.trackSubtitle;
  if (elBtnResetCalmAudio) {
    elBtnResetCalmAudio.classList.toggle('hidden', !state.isCustomTrack);
  }
}

calmManager.onStateChange = syncCalmUI;
calmManager.onTimerTick = (remSec) => {
  if (!elCalmTimerLabel) return;
  if (!remSec || remSec <= 0) {
    elCalmTimerLabel.textContent = t('calm.timerOff');
    return;
  }
  const m = Math.floor(remSec / 60);
  const s = remSec % 60;
  elCalmTimerLabel.textContent = `${m}:${String(s).padStart(2, '0')}`;
};
calmManager.onTimerComplete = () => {
  showToast(t('calm.timerDone'), 4500);
};

function stopBreathGuide() {
  breathGuideOn = false;
  if (breathTimerId) {
    clearTimeout(breathTimerId);
    breathTimerId = null;
  }
  if (elCalmBreathRing) {
    elCalmBreathRing.classList.add('hidden');
    elCalmBreathRing.classList.remove('is-inhaling', 'is-exhaling');
  }
  if (elBtnCalmBreath) {
    elBtnCalmBreath.classList.remove('active');
    elBtnCalmBreath.setAttribute('aria-pressed', 'false');
  }
}

function runBreathCycle(inhale = true) {
  if (!breathGuideOn || !elCalmBreathRing) return;
  elCalmBreathRing.classList.toggle('is-inhaling', inhale);
  elCalmBreathRing.classList.toggle('is-exhaling', !inhale);
  if (elCalmBreathLabel) {
    elCalmBreathLabel.textContent = inhale ? t('calm.breatheIn') : t('calm.breatheOut');
  }
  breathTimerId = setTimeout(() => runBreathCycle(!inhale), inhale ? 4000 : 6000);
}

function toggleBreathGuide() {
  if (breathGuideOn) {
    stopBreathGuide();
    return;
  }
  breathGuideOn = true;
  if (elCalmBreathRing) elCalmBreathRing.classList.remove('hidden');
  if (elBtnCalmBreath) {
    elBtnCalmBreath.classList.add('active');
    elBtnCalmBreath.setAttribute('aria-pressed', 'true');
  }
  runBreathCycle(true);
}

async function enterCalmMode() {
  closeDrawer();
  closeNamazSheet();
  if (scrubberBar && !scrubberBar.classList.contains('hidden')) {
    scrubberBar.classList.add('hidden');
    const skyBtn = document.getElementById('btn-toggle-sky');
    if (skyBtn) {
      skyBtn.classList.remove('active');
      skyBtn.setAttribute('aria-pressed', 'false');
    }
  }
  if (mosqueScene.viewMode === 'closeup') {
    mosqueScene.setViewMode('room');
  }
  mosqueScene.setCalmMode(true);
  if (!wakeLockOn) {
    const acquired = await alarmManager.toggleWakeLock(true);
    if (acquired) calmAcquiredWakeLock = true;
  }
  await calmManager.enter();
}

async function exitCalmMode() {
  stopBreathGuide();
  mosqueScene.setCalmMode(false);
  calmManager.exit();
  if (calmAcquiredWakeLock) {
    calmAcquiredWakeLock = false;
    if (!appState.wakeLock) {
      await alarmManager.toggleWakeLock(false);
    }
  }
}

on('btn-toggle-calm', 'click', () => {
  if (calmManager.active) exitCalmMode();
  else enterCalmMode();
});
on('btn-enter-calm-settings', 'click', () => enterCalmMode());
on('btn-exit-calm', 'click', () => exitCalmMode());
on('btn-calm-play', 'click', () => calmManager.togglePlayback());
on('btn-calm-breath', 'click', () => toggleBreathGuide());
on('btn-calm-timer', 'click', () => {
  const idx = TIMER_PRESETS.indexOf(calmManager.timerMinutes);
  const nextMins = TIMER_PRESETS[(idx + 1) % TIMER_PRESETS.length];
  calmManager.setTimerMinutes(nextMins);
});
if (elCalmVolume) {
  elCalmVolume.addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    appState.calmVolume = v;
    calmManager.setVolume(v);
    saveState();
  });
}
on('input-calm-audio', 'change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  calmManager.setCustomAudioFile(file);
  e.target.value = '';
});
on('btn-reset-calm-audio', 'click', () => calmManager.resetToDefaultAudio());

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && calmManager.active) {
    exitCalmMode();
  }
});


// ---- Flat Board View (standalone board without 3D mosque room) ----
const elFlatBoardView = document.getElementById('flat-board-view');
const elFlatBoardCanvas = document.getElementById('flat-board-canvas');
const elFlatProhibitedBar = document.getElementById('flat-prohibited-bar');
const elBtnDisplayRoom = document.getElementById('btn-display-room');
const elBtnDisplayFlat = document.getElementById('btn-display-flat');
const elBtnTopImmersive = document.getElementById('btn-top-immersive');
const elBtnTopFlat = document.getElementById('btn-top-flat');
const flatBoardCtx = elFlatBoardCanvas ? elFlatBoardCanvas.getContext('2d') : null;
let lastFlatCanvasVersion = -1;
let lastFlatBarText = null;

function syncFlatBoardCanvas(barText = null) {
  if (!appState.flatView) return;
  if (flatBoardCtx && boardRenderer.version !== lastFlatCanvasVersion) {
    lastFlatCanvasVersion = boardRenderer.version;
    flatBoardCtx.clearRect(0, 0, elFlatBoardCanvas.width, elFlatBoardCanvas.height);
    flatBoardCtx.drawImage(boardRenderer.canvas, 0, 0);
  }
  if (elFlatProhibitedBar && barText !== lastFlatBarText) {
    lastFlatBarText = barText;
    if (barText) {
      const [mainLine, subLine] = String(barText).split('\n');
      elFlatProhibitedBar.textContent = mainLine || '';
      if (subLine) {
        const sub = document.createElement('span');
        sub.className = 'flat-prohibited-sub';
        sub.textContent = subLine;
        elFlatProhibitedBar.appendChild(sub);
      }
      elFlatProhibitedBar.classList.remove('hidden');
    } else {
      elFlatProhibitedBar.classList.add('hidden');
    }
  }
}

function setFlatView(enabled, { persist = true } = {}) {
  appState.flatView = !!enabled;
  if (persist) { appState.flatExplicit = true; saveState(); }
  document.body.classList.toggle('flat-view', appState.flatView);
  if (elFlatBoardView) elFlatBoardView.classList.toggle('hidden', !appState.flatView);
  if (elBtnDisplayRoom) elBtnDisplayRoom.classList.toggle('active', !appState.flatView);
  if (elBtnDisplayFlat) elBtnDisplayFlat.classList.toggle('active', appState.flatView);
  if (elBtnTopImmersive) {
    elBtnTopImmersive.classList.toggle('active', !appState.flatView);
    elBtnTopImmersive.setAttribute('aria-pressed', String(!appState.flatView));
  }
  if (elBtnTopFlat) {
    elBtnTopFlat.classList.toggle('active', appState.flatView);
    elBtnTopFlat.setAttribute('aria-pressed', String(appState.flatView));
  }
  if (appState.flatView) {
    if (scrubberBar && !scrubberBar.classList.contains('hidden')) {
      scrubberBar.classList.add('hidden');
      const skyBtn = document.getElementById('btn-toggle-sky');
      if (skyBtn) {
        skyBtn.classList.remove('active');
        skyBtn.setAttribute('aria-pressed', 'false');
      }
    }
    lastFlatCanvasVersion = -1;
    syncFlatBoardCanvas(closeupBarText);
  }
  syncRoomBtn();
}

on('btn-display-room', 'click', () => setFlatView(false));
on('btn-display-flat', 'click', () => setFlatView(true));
on('btn-top-immersive', 'click', () => setFlatView(false));
on('btn-top-flat', 'click', () => setFlatView(true));

// Tap a prayer row on the Flat Board to open the same Namaz detail sheet
if (elFlatBoardCanvas) {
  elFlatBoardCanvas.addEventListener('click', (e) => {
    if (!appState.flatView) return;
    const rect = elFlatBoardCanvas.getBoundingClientRect();
    const yNorm = ((e.clientY - rect.top) / rect.height) * 1200;
    const rows = [
      { key: 'fajr', centerY: 468 },
      { key: 'zuhr', centerY: 562 },
      { key: 'asr', centerY: 656 },
      { key: 'maghrib', centerY: 750 },
      { key: 'ishaa', centerY: 844 }
    ];
    for (const r of rows) {
      if (Math.abs(yNorm - r.centerY) <= 44) {
        openNamazSheet(r.key);
        return;
      }
    }
  });
}

// Initial render & 1-second live heartbeat



// ---- Prayer Journey: Daily & Weekly Streaks, Mosque Ladder & Collectible Medallions ----
let lastEncourageBucket = 'general';

function openMosqueDirections() {
  const match = AHMADIYYA_MOSQUES.find((m) => m.name === appState.mosqueName);
  const dest = match || { address: `${appState.lat},${appState.lng}` };
  const isIOS =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const url = isIOS ? getAppleMapsUrl(dest) : getGoogleMapsUrl(dest);
  window.open(url, '_blank', 'noopener');
}

function syncNamazSheetCheckin(key) {
  const btnPrayed = document.getElementById('btn-sheet-prayed');
  const btnMosque = document.getElementById('btn-sheet-mosque');
  if (!btnPrayed || !btnMosque || !key) return;
  const stats = streakManager.getStats();
  const status = stats.todayLog[key];
  btnPrayed.textContent = status === 'home' ? t('sheet.markedPrayed') : t('sheet.markPrayed');
  btnMosque.textContent = status === 'mosque' ? t('sheet.markedMosque') : t('sheet.markMosque');
  btnMosque.classList.toggle('active-mosque', status === 'mosque');
}

function openBadgeModal(badge, justUnlocked = false) {
  const modal = document.getElementById('badge-modal');
  const bd = document.getElementById('badge-modal-backdrop');
  if (!modal || !bd || !badge) return;
  const ur = appState.lang === 'ur';
  document.getElementById('badge-modal-eyebrow').textContent = justUnlocked
    ? (ur ? '✦ نیا یادگاری تمغہ حاصل ہوا' : '✦ NEW COLLECTIBLE UNLOCKED')
    : (ur ? 'یادگاری تمغہ' : 'SANCTUARY MEDALLION');
  const frame = document.getElementById('badge-modal-frame');
  frame.classList.toggle('locked', !badge.unlocked);
  const img = document.getElementById('badge-modal-img');
  img.src = badge.image;
  img.alt = ur ? badge.titleUr : badge.titleEn;
  document.getElementById('badge-modal-title').textContent = ur ? badge.titleUr : badge.titleEn;
  const statusEl = document.getElementById('badge-modal-status');
  statusEl.classList.toggle('locked', !badge.unlocked);
  if (badge.unlocked) {
    statusEl.textContent = badge.unlockedDate
      ? (ur ? `حاصل شدہ • ${badge.unlockedDate}` : `Collected • ${badge.unlockedDate}`)
      : (ur ? 'حاصل شدہ' : 'Collected');
  } else {
    statusEl.textContent = ur
      ? `پیش رفت: ${badge.progress} / ${badge.target}`
      : `Progress: ${badge.progress} / ${badge.target}`;
  }
  const loreEl = document.getElementById('badge-modal-lore');
  loreEl.textContent = ur ? badge.loreUr : badge.loreEn;
  loreEl.dir = ur ? 'rtl' : 'ltr';

  bd.classList.remove('hidden');
  modal.classList.remove('hidden');
}

function closeBadgeModal() {
  document.getElementById('badge-modal')?.classList.add('hidden');
  document.getElementById('badge-modal-backdrop')?.classList.add('hidden');
}

function handlePrayerCheckin(prayerKey, mode) {
  const res = streakManager.setPrayerStatus(prayerKey, mode);
  if (!res) return;
  lastEncourageBucket = res.bucket;
  const ur = appState.lang === 'ur';
  const pName = prayerLabel(prayerKey);

  if (res.status === 'mosque') {
    showToast(
      ur
        ? `🕌 ${pName} مسجد میں باجماعت درج ہو گئی (۲۷ گنا ثواب)`
        : `🕌 ${pName} logged at the Mosque (27× congregational reward)!`,
      3600
    );
  } else if (res.status === 'home') {
    if (res.stats.todayCount === 5) {
      showToast(
        ur
          ? `✦ الحمدللہ! آج کی پانچوں نمازیں مکمل ہو گئیں!`
          : `✦ Alhamdulillah! All 5 prayers complete today!`,
        4200
      );
    } else {
      showToast(
        ur
          ? `✓ ${pName} ادا ہو گئی (${res.stats.todayCount}/5 آج)`
          : `✓ ${pName} marked prayed (${res.stats.todayCount}/5 today)`,
        2800
      );
    }
  } else {
    showToast(ur ? `${pName} ہٹا دی گئی` : `${pName} unchecked`, 2200);
  }

  renderJourneyUI();
  if (namazSheetKey === prayerKey) syncNamazSheetCheckin(prayerKey);
  tick();

  if (res.newlyUnlocked && res.newlyUnlocked.length > 0) {
    setTimeout(() => openBadgeModal(res.newlyUnlocked[0], true), 380);
  }
}

function renderJourneyUI() {
  const stats = streakManager.getStats();
  const ur = appState.lang === 'ur';

  // Top Bar Streak Pill
  const elPillCount = document.getElementById('pill-today-count');
  const elPillDays = document.getElementById('pill-streak-days');
  const elPillDots = document.getElementById('pill-mini-dots');
  if (elPillCount) elPillCount.textContent = `${stats.todayCount}/5`;
  if (elPillDays) elPillDays.textContent = `${stats.dailyStreak}d`;
  if (elPillDots) {
    elPillDots.innerHTML = PRAYER_KEYS.map((k) => {
      const m = stats.todayLog[k];
      return `<span class="streak-mini-dot ${m || ''}"></span>`;
    }).join('');
  }

  // Today's 5 Prayers List
  const elTodayPill = document.getElementById('journey-today-pill');
  if (elTodayPill) elTodayPill.textContent = `${stats.todayCount} / 5`;

  const elTodayList = document.getElementById('journey-today-list');
  if (elTodayList) {
    const times = latestData?.times || {};
    elTodayList.innerHTML = PRAYER_KEYS.map((k) => {
      const st = stats.todayLog[k];
      const rowCls = st === 'mosque' ? 'is-mosque' : st === 'home' ? 'is-prayed' : '';
      const timeVal = times[k] || '';
      return `
        <div class="journey-prayer-row ${rowCls}">
          <div class="journey-prayer-info">
            <span class="journey-prayer-name">${prayerLabel(k)}</span>
            <span class="journey-prayer-time">${timeVal}</span>
          </div>
          <div class="journey-prayer-btns">
            <button class="j-btn ${st === 'home' ? 'active-home' : ''}" data-j-check="${k}" type="button" title="Mark prayed">✓</button>
            <button class="j-btn ${st === 'mosque' ? 'active-mosque' : ''}" data-j-mosque="${k}" type="button" title="Prayed at Mosque">🕌</button>
          </div>
        </div>
      `;
    }).join('');
  }

  // KPIs & Mercy Shield
  const elKpiDaily = document.getElementById('kpi-daily-streak');
  const elKpiWeekly = document.getElementById('kpi-weekly-streak');
  const elKpiTotal = document.getElementById('kpi-week-total');
  const elMercyPill = document.getElementById('journey-mercy-pill');
  const elMercyToggle = document.getElementById('toggle-mercy-shield');
  if (elKpiDaily) elKpiDaily.textContent = `${stats.dailyStreak}d`;
  if (elKpiWeekly) elKpiWeekly.textContent = `${stats.weeklyStreak}w`;
  if (elKpiTotal) elKpiTotal.textContent = `${stats.weekTotalPrayers}/35`;
  if (elMercyPill) {
    elMercyPill.textContent = stats.mercyShield
      ? (ur ? '🛡 ہفتہ وار رعایت' : '🛡 Mercy Shield')
      : (ur ? 'سخت سلسلہ' : 'Strict Mode');
  }
  if (elMercyToggle) elMercyToggle.checked = !!stats.mercyShield;

  // 7-Day Heatmap
  const elWeekGrid = document.getElementById('journey-week-grid');
  if (elWeekGrid) {
    elWeekGrid.innerHTML = stats.weekDays.map((d) => {
      const bars = PRAYER_KEYS.map((k) => `<span class="week-bar ${d.log[k] || ''}"></span>`).join('');
      return `
        <div class="week-day-col ${d.isToday ? 'is-today' : ''} ${d.complete ? 'is-complete' : ''}">
          <span class="week-day-name">${ur ? d.dayUr : d.dayEn}</span>
          <div class="week-day-bars">${bars}</div>
          <span class="week-day-count">${d.complete ? '★' : `${d.count}/5`}</span>
        </div>
      `;
    }).join('');
  }

  // Encouragement Quote
  const enc = streakManager.getEncouragement(appState.lang, lastEncourageBucket);
  const elQuote = document.getElementById('journey-encourage-quote');
  const elRef = document.getElementById('journey-encourage-ref');
  if (elQuote) {
    elQuote.textContent = enc.quote;
    elQuote.dir = ur ? 'rtl' : 'ltr';
  }
  if (elRef) elRef.textContent = `— ${enc.ref}`;

  // Mosque Ladder
  const elMosquePill = document.getElementById('journey-mosque-pill');
  const elMosqueFill = document.getElementById('journey-mosque-fill');
  const elMosqueTip = document.getElementById('journey-mosque-tip');
  const elLadder = document.getElementById('journey-ladder-steps');
  if (elMosquePill) elMosquePill.textContent = `${stats.weekMosqueCount} / ${stats.mosqueGoal}`;
  if (elMosqueFill) {
    const pct = Math.min(100, Math.round((stats.weekMosqueCount / Math.max(1, stats.mosqueGoal)) * 100));
    elMosqueFill.style.width = `${pct}%`;
  }
  if (elLadder) {
    const steps = [
      { target: 1, title: ur ? 'قدم ۱' : 'Step 1', sub: ur ? '۱/ہفتہ' : '1 / wk' },
      { target: 3, title: ur ? 'قدم ۲' : 'Step 2', sub: ur ? '۳/ہفتہ' : '3 / wk' },
      { target: 7, title: ur ? 'قدم ۳' : 'Step 3', sub: ur ? 'روزانہ' : 'Daily' }
    ];
    elLadder.innerHTML = steps.map((s) => {
      const reached = stats.weekMosqueCount >= s.target;
      const active = !reached && stats.mosqueGoal === s.target;
      return `
        <div class="mosque-ladder-step ${reached ? 'reached' : active ? 'active' : ''}">
          <strong>${reached ? '✓ ' : ''}${s.title}</strong>
          <span>${s.sub}</span>
        </div>
      `;
    }).join('');
  }
  if (elMosqueTip) {
    const rem = Math.max(0, stats.mosqueGoal - stats.weekMosqueCount);
    elMosqueTip.textContent = rem === 0
      ? (ur ? 'ماشاءاللہ! آپ نے اس ہفتے کا مسجد کا ہدف پورا کر لیا۔' : 'MashaAllah! Weekly mosque goal reached — keep the rhythm going.')
      : (ur ? `اس ہفتے کے ہدف کے لیے مزید ${rem} باجماعت نمازیں۔` : `${rem} more mosque prayer${rem > 1 ? 's' : ''} to reach this week's goal.`);
  }
  document.querySelectorAll('.mosque-goal-btn').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.mosqueGoal) === stats.mosqueGoal);
  });

  // Collectible Medallions Grid
  const elBadgesPill = document.getElementById('journey-badges-pill');
  const elBadgesGrid = document.getElementById('journey-badges-grid');
  const unlockedCount = stats.badges.filter((b) => b.unlocked).length;
  if (elBadgesPill) elBadgesPill.textContent = `${unlockedCount} / ${stats.badges.length}`;
  if (elBadgesGrid) {
    elBadgesGrid.innerHTML = stats.badges.map((b) => `
      <button class="medallion-card ${b.unlocked ? 'unlocked' : 'locked'}" data-badge-id="${b.id}" type="button">
        <div class="medallion-art-wrap">
          <img src="${b.image}" alt="${ur ? b.titleUr : b.titleEn}" loading="lazy" />
        </div>
        <div class="medallion-title">${ur ? b.titleUr : b.titleEn}</div>
        <div class="medallion-desc">${ur ? b.descUr : b.descEn}</div>
        <div class="medallion-prog-bar"><div class="medallion-prog-fill" style="width:${b.progressPct}%"></div></div>
        <div class="medallion-tag">${b.unlocked ? (ur ? '✦ حاصل شدہ' : '✦ Collected') : `${b.progress}/${b.target}`}</div>
      </button>
    `).join('');
  }
}

// Event bindings for Journey, Medallions, View Popover & Quick Check-in
on('btn-streak-pill', 'click', () => {
  closeViewPopover();
  openDrawer('journey');
});
on('btn-hud-checkin', 'click', () => {
  closeViewPopover();
  const stats = streakManager.getStats();
  const key = (latestData?.currentPrayerKey && !stats.todayLog[latestData.currentPrayerKey])
    ? latestData.currentPrayerKey
    : PRAYER_KEYS.find((k) => !stats.todayLog[k]) || latestData?.currentPrayerKey || 'fajr';
  openNamazSheet(key);
});
on('btn-sheet-prayed', 'click', () => {
  if (namazSheetKey) handlePrayerCheckin(namazSheetKey, 'home');
});
on('btn-sheet-mosque', 'click', () => {
  if (namazSheetKey) handlePrayerCheckin(namazSheetKey, 'mosque');
});
on('btn-alarm-directions', 'click', openMosqueDirections);
on('btn-journey-mosque-dir', 'click', openMosqueDirections);

const elTodayListWrap = document.getElementById('journey-today-list');
if (elTodayListWrap) {
  elTodayListWrap.addEventListener('click', (e) => {
    const checkBtn = e.target.closest('[data-j-check]');
    if (checkBtn) {
      handlePrayerCheckin(checkBtn.dataset.jCheck, 'home');
      return;
    }
    const mosqueBtn = e.target.closest('[data-j-mosque]');
    if (mosqueBtn) {
      handlePrayerCheckin(mosqueBtn.dataset.jMosque, 'mosque');
    }
  });
}

const elBadgesGridWrap = document.getElementById('journey-badges-grid');
if (elBadgesGridWrap) {
  elBadgesGridWrap.addEventListener('click', (e) => {
    const card = e.target.closest('[data-badge-id]');
    if (!card) return;
    const stats = streakManager.getStats();
    const badge = stats.badges.find((b) => b.id === card.dataset.badgeId);
    if (badge) openBadgeModal(badge, false);
  });
}

on('btn-close-badge-modal', 'click', closeBadgeModal);
on('badge-modal-backdrop', 'click', closeBadgeModal);

on('toggle-mercy-shield', 'change', (e) => {
  streakManager.setMercyShield(e.target.checked);
  renderJourneyUI();
});

document.querySelectorAll('.mosque-goal-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    streakManager.setMosqueGoal(btn.dataset.mosqueGoal);
    renderJourneyUI();
  });
});

// Compact View Popover (3D/Flat, Room/Board/Close-up, Sky Scrubber)
const elViewPopover = document.getElementById('view-popover');
const elViewMenuBtn = document.getElementById('btn-toggle-view-menu');
function closeViewPopover() {
  if (!elViewPopover) return;
  elViewPopover.classList.add('hidden');
  if (elViewMenuBtn) {
    elViewMenuBtn.classList.remove('active');
    elViewMenuBtn.setAttribute('aria-expanded', 'false');
  }
}
if (elViewMenuBtn && elViewPopover) {
  elViewMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const nowHidden = elViewPopover.classList.toggle('hidden');
    elViewMenuBtn.classList.toggle('active', !nowHidden);
    elViewMenuBtn.setAttribute('aria-expanded', String(!nowHidden));
  });
  document.addEventListener('click', (e) => {
    if (elViewPopover.classList.contains('hidden')) return;
    if (!elViewPopover.contains(e.target) && !elViewMenuBtn.contains(e.target)) {
      closeViewPopover();
    }
  });
}

syncModeButtons();
renderOverrideRows();
renderJourneyUI();
renderScheduleTableList();
renderNearestMosques();
renderPrayerAlarmToggles();
applyStaticI18n();
setFlatView(appState.flatView, { persist: false });

// New Year Tahajjud notice (temporary, 30 Dec 2026 - 1 Jan 2027 Toronto):
// Tahajjud at Baitul Islam and Baitul Ghaffar, 5:45 am, 1 Jan 2027.
(function () {
  var el = document.getElementById('newyear-tahajjud-banner');
  if (!el) return;
  try {
    var parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    var by = {}; parts.forEach(function (x) { by[x.type] = x.value; });
    var today = by.year + '-' + by.month + '-' + by.day;
    if (today >= '2026-12-30' && today <= '2027-01-01') el.classList.remove('hidden');
  } catch (e) {}
})();
syncRoomBtn();
updateScrubberLabel();
tick();

requestAnimationFrame(() => document.body.classList.add('app-ready'));
setInterval(tick, 1000);
