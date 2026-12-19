// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: moon;
//
// Prayer Board Widget for iPhone, iPad & Mac (via Scriptable)
// Version: 6 (silky-smooth continuous 3D liquid emerald gradients + auto notifications)
// Official Baitul Islam / Vaughan 2026–2027 timetable (embedded for instant load)
//
// Setup:
//   1. Install the free "Scriptable" app from the App Store.
//   2. Paste or save this file as "PrayerBoardWidget" in Scriptable.
//   3. Add a Scriptable widget to your Home Screen, Lock Screen, or Mac Desktop
//      and choose "PrayerBoardWidget".
//   Optional parameter: type a custom title (e.g. "Baitul Ghaffar") to override
//   the default "Baitul Islam · Vaughan" label.

const APP_URL = 'https://minar-apps.github.io/prayer-board/';
const DEFAULT_TITLE = 'Baitul Islam · Vaughan';
const DEFAULT_JUMUAH_MIN = 13 * 60 + 30;
const ENABLE_NOTIFICATIONS = true;
const NOTIF_PREFIX = 'prayer-board-';

// __EMBEDDED_TIMETABLE_START__
const EMBEDDED_JUMUAH_MINUTES = 810;
const EMBEDDED_ROWS = [
  ["2026-01-02",472,1012,405,840,"zuhr",1030,1170],
  ["2026-01-09",471,1019,405,840,960,1035,1170],
  ["2026-01-16",468,1027,405,840,960,1045,1170],
  ["2026-01-23",463,1036,390,840,960,1055,1170],
  ["2026-01-30",457,1046,390,840,960,1065,1170],
  ["2026-02-06",449,1055,375,840,960,1075,1170],
  ["2026-02-13",439,1065,375,840,960,1085,1170],
  ["2026-03-20",441,1170,375,840,1020,1190,1290],
  ["2026-03-27",428,1179,360,840,1020,1195,1290],
  ["2026-04-03",415,1187,345,840,1020,1205,1290],
  ["2026-04-10",403,1195,330,840,1020,1215,1290],
  ["2026-04-17",391,1204,330,840,1020,1220,1290],
  ["2026-04-24",380,1212,315,840,1020,1230,1290],
  ["2026-05-01",369,1221,300,840,1080,1240,"maghrib"],
  ["2026-05-08",360,1229,300,840,1080,1245,"maghrib"],
  ["2026-05-15",352,1237,285,840,1080,1255,"maghrib"],
  ["2026-05-22",345,1244,285,840,1080,1260,"maghrib"],
  ["2026-05-29",340,1251,270,840,1080,1265,"maghrib"],
  ["2026-06-05",336,1256,270,840,1080,1270,"maghrib"],
  ["2026-06-12",335,1260,270,840,1080,1275,"maghrib"],
  ["2026-06-19",335,1263,270,840,1080,1275,"maghrib"],
  ["2026-06-26",337,1264,270,840,1080,1275,"maghrib"],
  ["2026-07-03",340,1263,270,840,1080,1275,"maghrib"],
  ["2026-07-10",345,1260,285,840,1080,1270,"maghrib"],
  ["2026-07-17",351,1256,285,840,1080,1270,"maghrib"],
  ["2026-07-24",358,1250,300,840,1080,1260,"maghrib"],
  ["2026-07-31",365,1242,300,840,1080,1255,"maghrib"],
  ["2026-08-07",373,1233,315,840,1080,1245,"maghrib"],
  ["2026-08-14",381,1223,315,840,1080,1235,"maghrib"],
  ["2026-08-21",389,1212,330,840,1020,1225,1290],
  ["2026-08-28",397,1200,330,840,1020,1210,1290],
  ["2026-09-04",405,1188,345,840,1020,1200,1290],
  ["2026-09-11",412,1175,345,840,1020,1185,1260],
  ["2026-09-18",420,1162,360,840,1020,1175,1260],
  ["2026-09-25",428,1149,360,840,1020,1160,1230],
  ["2026-10-02",436,1136,375,840,1020,1145,1230],
  ["2026-10-09",445,1124,375,840,1020,1135,1230],
  ["2026-10-16",453,1112,390,840,1020,1125,1200],
  ["2026-10-23",462,1101,405,840,1020,1110,1200],
  ["2026-10-30",471,1091,405,840,1020,1105,1200],
  ["2026-11-01",414,1028,345,840,"zuhr",1040,1170],
  ["2026-11-06",420,1021,360,840,"zuhr",1030,1170],
  ["2026-11-13",430,1014,360,840,"zuhr",1025,1170],
  ["2026-11-20",439,1007,375,840,"zuhr",1020,1170],
  ["2026-11-27",447,1003,390,840,"zuhr",1015,1170],
  ["2026-12-04",455,1000,390,840,"zuhr",1015,1170],
  ["2026-12-11",462,1000,405,840,"zuhr",1015,1170],
  ["2026-12-18",467,1002,405,840,"zuhr",1015,1170],
  ["2026-12-25",470,1005,405,840,"zuhr",1020,1170],
  ["2027-01-01",472,1011,405,840,"zuhr",1030,1170],
  ["2027-01-08",471,1018,405,840,960,1035,1170],
  ["2027-01-15",469,1026,405,840,960,1045,1170],
  ["2027-01-22",464,1035,390,840,960,1055,1170],
  ["2027-01-29",458,1044,390,840,960,1065,1170],
  ["2027-02-05",450,1054,375,840,960,1075,1170],
  ["2027-03-10",399,1097,330,840,1020,1115,1200],
  ["2027-03-12",395,1100,330,840,1020,1115,1200],
  ["2027-03-14",452,1162,390,840,1020,1180,1260],
  ["2027-03-19",443,1169,375,840,1020,1190,1275],
  ["2027-03-26",430,1177,360,840,1020,1195,1290],
  ["2027-04-02",418,1186,345,840,1080,1205,1290],
  ["2027-04-09",405,1194,330,840,1080,1215,1290],
  ["2027-04-16",393,1202,330,840,1080,1220,1290],
  ["2027-04-23",382,1211,315,840,1080,1230,1290],
  ["2027-04-30",371,1219,300,840,1080,1240,"maghrib"],
  ["2027-05-07",362,1227,300,840,1080,1245,"maghrib"],
  ["2027-05-14",353,1235,285,840,1080,1255,"maghrib"],
  ["2027-05-21",346,1243,285,840,1080,1260,"maghrib"],
  ["2027-05-28",341,1249,270,840,1080,1265,"maghrib"],
  ["2027-06-04",337,1255,270,840,1080,1270,"maghrib"],
  ["2027-06-11",335,1260,270,840,1080,1275,"maghrib"],
  ["2027-06-18",335,1263,270,840,1080,1275,"maghrib"],
  ["2027-06-25",336,1264,270,840,1080,1275,"maghrib"],
  ["2027-07-02",340,1263,270,840,1080,1275,"maghrib"],
  ["2027-07-09",344,1261,285,840,1080,1275,"maghrib"],
  ["2027-07-16",350,1257,285,840,1080,1270,"maghrib"],
  ["2027-07-23",357,1251,300,840,1080,1265,"maghrib"],
  ["2027-07-30",364,1244,300,840,1080,1255,"maghrib"],
  ["2027-08-06",372,1235,315,840,1080,1245,"maghrib"],
  ["2027-08-13",379,1225,315,840,1080,1235,"maghrib"],
  ["2027-08-20",387,1214,330,840,1080,1225,1290],
  ["2027-08-27",395,1202,330,840,1080,1215,1290],
  ["2027-09-03",403,1190,345,840,1020,1200,1290],
  ["2027-09-10",411,1177,345,840,1020,1190,1275],
  ["2027-09-17",419,1164,360,840,1020,1175,1260],
  ["2027-09-24",427,1152,360,840,1020,1165,1245],
  ["2027-10-01",435,1139,375,840,1020,1150,1230],
  ["2027-10-08",443,1126,375,840,1020,1140,1230],
  ["2027-10-15",452,1114,390,840,1020,1125,1215],
  ["2027-10-22",461,1103,405,840,1020,1115,1200],
  ["2027-10-29",470,1092,405,840,1020,1105,1200],
  ["2027-11-05",479,1083,405,840,1020,1095,1200],
  ["2027-11-07",421,1021,360,840,"zuhr",1035,1170],
  ["2027-11-12",428,1015,360,840,"zuhr",1030,1170],
  ["2027-11-19",437,1008,375,840,"zuhr",1020,1170],
  ["2027-11-26",446,1004,390,840,"zuhr",1015,1170],
  ["2027-12-03",454,1001,390,840,"zuhr",1015,1170],
  ["2027-12-10",461,1000,405,840,"zuhr",1015,1170],
  ["2027-12-17",466,1001,405,840,"zuhr",1015,1170],
  ["2027-12-24",470,1004,405,840,"zuhr",1015,1170],
  ["2027-12-31",472,1010,405,840,"zuhr",1020,1170],
];
// __EMBEDDED_TIMETABLE_END__

const PRAYER_KEYS = ['fajr', 'zuhr', 'asr', 'maghrib', 'ishaa'];
const PRAYER_LABELS = {
  fajr: 'Fajr',
  zuhr: 'Zuhr',
  jumuah: "Jumu'ah",
  asr: "'Asr",
  maghrib: 'Maghrib',
  ishaa: "'Ishaa'",
};
const SHORT_COMBINED = {
  fajr: 'w/ Zuhr',
  zuhr: 'w/ Zuhr',
  jumuah: 'w/ Jum',
  asr: 'w/ Asr',
  maghrib: 'w/ Mgh',
  ishaa: 'w/ Ish',
};

function pad2(n) {
  return n < 10 ? '0' + n : String(n);
}

function toIsoDate(date) {
  return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
}

function stripTime(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date, days) {
  const d = stripTime(date);
  d.setDate(d.getDate() + days);
  return d;
}

function isSameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatMinutes12h(totalMinutes) {
  if (totalMinutes == null || !Number.isFinite(totalMinutes)) return '—';
  const norm = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  let h = Math.floor(norm / 60);
  const m = norm % 60;
  const suffix = h >= 12 ? 'PM' : 'AM';
  h = h % 12;
  if (h === 0) h = 12;
  return h + ':' + pad2(m) + ' ' + suffix;
}

function compactTime(displayStr) {
  if (!displayStr) return '—';
  return String(displayStr).replace(/\s*(AM|PM)$/i, function (_, ap) {
    return ap.toLowerCase() === 'am' ? 'a' : 'p';
  });
}

function compactCountdown(millis) {
  if (millis <= 0) return 'now';
  const totalMinutes = Math.floor(millis / 60000);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h > 0) return h + 'h ' + m + 'm';
  return m + 'm';
}

function shortDateLabel(date) {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return days[date.getDay()] + ', ' + months[date.getMonth()] + ' ' + date.getDate();
}

function formatCountdown(millis) {
  if (millis <= 0) return 'now';
  const totalMinutes = Math.floor(millis / 60000);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h > 0) return 'in ' + h + 'h ' + m + 'm';
  return 'in ' + m + 'm';
}

function decodeEmbeddedTimetable() {
  const entries = EMBEDDED_ROWS.map(function (row) {
    const date = row[0];
    const srMin = row[1];
    const ssMin = row[2];
    const prayers = {};
    for (let i = 0; i < PRAYER_KEYS.length; i++) {
      const key = PRAYER_KEYS[i];
      const val = row[3 + i];
      if (typeof val === 'number') {
        prayers[key] = {
          display: formatMinutes12h(val),
          minutes: val,
          combinedWith: null,
        };
      } else {
        const targetLabel = PRAYER_LABELS[val] || val;
        prayers[key] = {
          display: 'Combined with ' + targetLabel,
          minutes: null,
          combinedWith: val,
        };
      }
    }
    return {
      date: date,
      year: parseInt(date.slice(0, 4), 10),
      sunrise: { display: formatMinutes12h(srMin), minutes: srMin },
      sunset: { display: formatMinutes12h(ssMin), minutes: ssMin },
      prayers: prayers,
    };
  });
  return {
    jumuahMinutes: Number.isFinite(EMBEDDED_JUMUAH_MINUTES)
      ? EMBEDDED_JUMUAH_MINUTES
      : DEFAULT_JUMUAH_MIN,
    entries: entries,
  };
}

function getActiveEntry(timetable, date) {
  const entries = (timetable && timetable.entries) || [];
  if (!entries.length) return null;
  const iso = toIsoDate(date);
  let active = null;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.date <= iso) {
      if (!active || e.date > active.date) {
        active = e;
      }
    }
  }
  return active || entries[0];
}

function getEventsForDay(timetable, day) {
  const entry = getActiveEntry(timetable, day);
  if (!entry || !entry.prayers) return [];
  const isFriday = day.getDay() === 5;
  const jumuahMinutes =
    timetable && Number.isFinite(timetable.jumuahMinutes)
      ? timetable.jumuahMinutes
      : DEFAULT_JUMUAH_MIN;
  const events = [];

  for (let i = 0; i < PRAYER_KEYS.length; i++) {
    const key = PRAYER_KEYS[i];
    const p = entry.prayers[key];
    if (!p || p.minutes == null) continue;
    const useJumuah = isFriday && key === 'zuhr';
    const eventKey = useJumuah ? 'jumuah' : key;
    const minutes = useJumuah ? jumuahMinutes : p.minutes;
    const display = useJumuah ? formatMinutes12h(jumuahMinutes) : p.display;
    const label = PRAYER_LABELS[eventKey];
    const timestamp = new Date(
      day.getFullYear(),
      day.getMonth(),
      day.getDate(),
      Math.floor(minutes / 60),
      minutes % 60,
      0,
      0
    );
    events.push({
      key: eventKey,
      slotKey: key,
      label: label,
      minutes: minutes,
      display: display,
      day: stripTime(day),
      timestamp: timestamp,
    });
  }

  events.sort(function (a, b) {
    return a.minutes - b.minutes;
  });
  return events;
}

function getProhibitedWindows(entry) {
  if (!entry || !entry.sunrise || !entry.sunset) return [];
  const sunrise = entry.sunrise.minutes;
  const sunset = entry.sunset.minutes;
  if (sunrise == null || sunset == null) return [];
  const solarNoon = Math.round((sunrise + sunset) / 2);
  return [
    { key: 'sunrise', label: 'Sunrise', start: sunrise, end: sunrise + 15 },
    { key: 'zawal', label: 'Zawal', start: solarNoon - 10, end: solarNoon },
    { key: 'sunset', label: 'Sunset', start: sunset - 15, end: sunset },
  ];
}

function getActiveProhibitedWindow(entry, now) {
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const windows = getProhibitedWindows(entry);
  for (let i = 0; i < windows.length; i++) {
    const w = windows[i];
    if (nowMinutes >= w.start && nowMinutes <= w.end) {
      return w;
    }
  }
  return null;
}

function computeSnapshot(timetable, now) {
  const today = stripTime(now);
  const yesterday = addDays(today, -1);
  const tomorrow = addDays(today, 1);
  const isFriday = today.getDay() === 5;
  const entry = getActiveEntry(timetable, today);
  if (!entry) return null;

  const yEvents = getEventsForDay(timetable, yesterday);
  const tEvents = getEventsForDay(timetable, today);
  const tmEvents = getEventsForDay(timetable, tomorrow);
  const all = yEvents.concat(tEvents, tmEvents);

  const nowMs = now.getTime();
  let nowEvent = null;
  let nextEvent = null;
  for (let i = 0; i < all.length; i++) {
    const ev = all[i];
    const evMs = ev.timestamp.getTime();
    if (isSameDay(ev.day, today) && evMs <= nowMs) {
      nowEvent = ev;
    } else if (evMs > nowMs && !nextEvent) {
      nextEvent = ev;
    }
  }
  if (!nowEvent && yEvents.length > 0) {
    nowEvent = yEvents[yEvents.length - 1];
  }

  let progress = 0.5;
  if (nowEvent && nextEvent) {
    const startMs = nowEvent.timestamp.getTime();
    const endMs = nextEvent.timestamp.getTime();
    const span = endMs - startMs;
    if (span > 0) {
      progress = Math.max(0.08, Math.min(0.96, (nowMs - startMs) / span));
    }
  }

  const jumuahMinutes =
    timetable && Number.isFinite(timetable.jumuahMinutes)
      ? timetable.jumuahMinutes
      : DEFAULT_JUMUAH_MIN;

  const slots = [];
  for (let i = 0; i < PRAYER_KEYS.length; i++) {
    const key = PRAYER_KEYS[i];
    const p = entry.prayers[key];
    const useJumuah = isFriday && key === 'zuhr';
    const isCombined = !useJumuah && p && p.combinedWith != null;
    const label = useJumuah ? "Jumu'ah" : PRAYER_LABELS[key];
    const fullTime = useJumuah
      ? formatMinutes12h(jumuahMinutes)
      : isCombined
        ? 'Combined with ' + (PRAYER_LABELS[p.combinedWith] || p.combinedWith)
        : p && p.display
          ? p.display
          : '—';
    const shortTime = useJumuah
      ? compactTime(formatMinutes12h(jumuahMinutes))
      : isCombined
        ? SHORT_COMBINED[p.combinedWith] || 'w/ prev'
        : compactTime(p && p.display);
    const eventKey = useJumuah ? 'jumuah' : key;
    const isNow =
      nowEvent != null &&
      isSameDay(nowEvent.day, today) &&
      nowEvent.key === eventKey &&
      !isCombined;
    const isNext =
      nextEvent != null &&
      isSameDay(nextEvent.day, today) &&
      nextEvent.key === eventKey &&
      !isCombined;

    slots.push({
      key: eventKey,
      slotKey: key,
      label: label,
      fullTime: fullTime,
      shortTime: shortTime,
      isCombined: isCombined,
      isNow: isNow,
      isNext: isNext,
    });
  }

  const prohibited = getProhibitedWindows(entry);
  const activeProhibited = getActiveProhibitedWindow(entry, now);
  const nextInMillis = nextEvent ? nextEvent.timestamp.getTime() - nowMs : 0;

  return {
    entry: entry,
    isFriday: isFriday,
    dateLabel: shortDateLabel(today),
    sunrise: (entry.sunrise && entry.sunrise.display) || '—',
    sunset: (entry.sunset && entry.sunset.display) || '—',
    now: nowEvent,
    next: nextEvent,
    nextInMillis: nextInMillis,
    countdown: nextEvent ? formatCountdown(nextInMillis) : '—',
    compactCountdown: nextEvent ? compactCountdown(nextInMillis) : '—',
    progress: progress,
    slots: slots,
    prohibited: prohibited,
    activeProhibited: activeProhibited,
  };
}

// ---------------------------------------------------------------------------
// Automatic iPhone Prayer Notifications (Scriptable Notification API)
// Schedules today's remaining non-combined prayers + tomorrow's Fajr.
// Always guarded & non-blocking so widget rendering can never time out.
// ---------------------------------------------------------------------------

async function schedulePrayerNotifications(timetable, now) {
  if (!ENABLE_NOTIFICATIONS) return 0;
  if (typeof Notification === 'undefined' || typeof Notification.allPending !== 'function') {
    return 0;
  }

  const pending = await Notification.allPending();
  for (let i = 0; i < pending.length; i++) {
    const p = pending[i];
    if (p && typeof p.identifier === 'string' && p.identifier.indexOf(NOTIF_PREFIX) === 0) {
      await p.remove();
    }
  }

  const today = stripTime(now);
  const tomorrow = addDays(today, 1);
  const todayEvents = getEventsForDay(timetable, today);
  const tomorrowEvents = getEventsForDay(timetable, tomorrow);
  const candidates = todayEvents.concat(tomorrowEvents.slice(0, 1));
  const nowMs = now.getTime();
  let scheduled = 0;

  for (let i = 0; i < candidates.length; i++) {
    const ev = candidates[i];
    if (ev.timestamp.getTime() <= nowMs + 10000) continue;
    const iso = toIsoDate(ev.day);
    const n = new Notification();
    n.identifier = NOTIF_PREFIX + iso + '-' + ev.key;
    n.title = ev.label + ' — ' + ev.display;
    n.body = DEFAULT_TITLE;
    n.sound = 'default';
    n.openURL = APP_URL;
    n.setTriggerDate(ev.timestamp);
    await n.schedule();
    scheduled += 1;
  }
  return scheduled;
}

function waitWithTimeout(promise, ms) {
  return new Promise(function (resolve) {
    let settled = false;
    function done() {
      if (!settled) {
        settled = true;
        resolve();
      }
    }
    if (typeof Timer !== 'undefined' && typeof Timer.schedule === 'function') {
      try {
        const t = Timer.schedule(ms, false, done);
        promise.then(
          function () { try { t.invalidate(); } catch (e) {} done(); },
          function () { try { t.invalidate(); } catch (e) {} done(); }
        );
        return;
      } catch (e) {}
    } else if (typeof setTimeout === 'function') {
      const id = setTimeout(done, ms);
      promise.then(
        function () { clearTimeout(id); done(); },
        function () { clearTimeout(id); done(); }
      );
      return;
    }
    promise.then(done, done);
  });
}

// ---------------------------------------------------------------------------
// 3D Edge-to-Edge Matte-Charcoal Liquid Emerald Drawing Primitives
// ---------------------------------------------------------------------------

const THEME = {
  bgBase: '#191C24',
  bgLift: '#232732',
  cardRaisedSoft: '#252A34',
  wellFill: '#12151B',
  wellInnerDark: '#090B0F',
  shadowDeep: '#080A0E',
  textPrimary: '#F0F3F7',
  textSecondary: '#8A93A2',
  textMuted: '#636C7B',
  emeraldDarkest: '#047857',
  emeraldDeep: '#059669',
  emeraldMain: '#10B981',
  emeraldGlow: '#34D399',
  emeraldLight: '#6EE7B7',
  amber: '#F59E0B',
};

function makeRoundPath(x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  const p = new Path();
  p.addRoundedRect(new Rect(x, y, w, h), rad, rad);
  return p;
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHex(r, g, b) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    ((1 << 24) | (clamp(r) << 16) | (clamp(g) << 8) | clamp(b))
      .toString(16)
      .slice(1)
  );
}

function sampleGradient(stops, t) {
  const clamped = Math.max(0, Math.min(1, t));
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (clamped >= a.pos && clamped <= b.pos) {
      const span = b.pos - a.pos || 1;
      const local = (clamped - a.pos) / span;
      const ca = hexToRgb(a.color);
      const cb = hexToRgb(b.color);
      const alpha = a.alpha != null && b.alpha != null
        ? a.alpha + (b.alpha - a.alpha) * local
        : a.alpha != null ? a.alpha : 1;
      return new Color(
        rgbToHex(
          ca.r + (cb.r - ca.r) * local,
          ca.g + (cb.g - ca.g) * local,
          ca.b + (cb.b - ca.b) * local
        ),
        alpha
      );
    }
  }
  const last = stops[stops.length - 1];
  return new Color(last.color, last.alpha != null ? last.alpha : 1);
}

/**
 * Draws a true silky-smooth continuous gradient clipped mathematically to a
 * rounded pill (0.5pt steps, zero banding, zero hard overlapping circles).
 */
function drawSmoothGradientPill(dc, x, y, w, h, r, stops, vertical) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  const step = 0.5;
  if (vertical) {
    for (let dy = 0; dy <= h; dy += step) {
      const t = h > 0 ? dy / h : 0;
      let inset = 0;
      if (dy < rad) {
        const yOff = rad - dy;
        inset = rad - Math.sqrt(Math.max(0, rad * rad - yOff * yOff));
      } else if (dy > h - rad) {
        const yOff = dy - (h - rad);
        inset = rad - Math.sqrt(Math.max(0, rad * rad - yOff * yOff));
      }
      const lineW = w - inset * 2;
      if (lineW <= 0.1) continue;
      dc.setFillColor(sampleGradient(stops, t));
      dc.fillRect(new Rect(x + inset, y + dy, lineW, step + 0.35));
    }
  } else {
    for (let dx = 0; dx <= w; dx += step) {
      const t = w > 0 ? dx / w : 0;
      let inset = 0;
      if (dx < rad) {
        const xOff = rad - dx;
        inset = rad - Math.sqrt(Math.max(0, rad * rad - xOff * xOff));
      } else if (dx > w - rad) {
        const xOff = dx - (w - rad);
        inset = rad - Math.sqrt(Math.max(0, rad * rad - xOff * xOff));
      }
      const lineH = h - inset * 2;
      if (lineH <= 0.1) continue;
      dc.setFillColor(sampleGradient(stops, t));
      dc.fillRect(new Rect(x + dx, y + inset, step + 0.35, lineH));
    }
  }
}

function drawEdgeToEdgeBackground(dc, W, H) {
  // Smooth continuous matte obsidian-charcoal wash (zero visible rings/banding)
  const bgStops = [
    { pos: 0.0, color: '#242934' },
    { pos: 0.48, color: '#1B1F28' },
    { pos: 1.0, color: '#151820' },
  ];
  const steps = 48;
  const bandH = H / steps;
  for (let i = 0; i < steps; i++) {
    dc.setFillColor(sampleGradient(bgStops, i / (steps - 1)));
    dc.fillRect(new Rect(0, i * bandH, W, bandH + 0.6));
  }
}

function drawRaisedPill(dc, x, y, w, h, r, fillHex) {
  const fill = fillHex || THEME.cardRaisedSoft;
  dc.addPath(makeRoundPath(x + 2, y + 3.5, w, h, r));
  dc.setFillColor(new Color(THEME.shadowDeep, 0.42));
  dc.fillPath();

  dc.addPath(makeRoundPath(x - 0.8, y - 0.8, w, h, r));
  dc.setFillColor(new Color('#FFFFFF', 0.06));
  dc.fillPath();

  dc.addPath(makeRoundPath(x, y, w, h, r));
  dc.setFillColor(new Color(fill));
  dc.fillPath();

  dc.addPath(makeRoundPath(x + 0.5, y + 0.5, w - 1, h - 1, Math.max(1, r - 0.5)));
  dc.setStrokeColor(new Color('#FFFFFF', 0.05));
  dc.setLineWidth(0.8);
  dc.strokePath();
}

function drawRecessedWell(dc, x, y, w, h, r, fillHex) {
  const fill = fillHex || THEME.wellFill;
  // Faint bottom-right inner catchlight lip
  dc.addPath(makeRoundPath(x + 0.8, y + 0.9, w, h, r));
  dc.setFillColor(new Color('#FFFFFF', 0.055));
  dc.fillPath();

  // Deep top-left carved-in shadow
  dc.addPath(makeRoundPath(x - 0.8, y - 0.8, w, h, r));
  dc.setFillColor(new Color(THEME.wellInnerDark, 0.82));
  dc.fillPath();

  // Interior floor
  dc.addPath(makeRoundPath(x, y, w, h, r));
  dc.setFillColor(new Color(fill));
  dc.fillPath();

  // Soft interior rim shadow
  dc.addPath(makeRoundPath(x + 0.7, y + 0.7, w - 1.4, h - 1.4, Math.max(1, r - 0.7)));
  dc.setStrokeColor(new Color(THEME.wellInnerDark, 0.55));
  dc.setLineWidth(1.0);
  dc.strokePath();
}

function drawEmeraldPill(dc, x, y, w, h, r) {
  // Soft multi-layer quadratic fade ambient emerald glow
  for (let i = 6; i >= 1; i--) {
    const t = i / 6;
    const pad = t * 5.5;
    dc.addPath(makeRoundPath(x - pad, y - pad + 1.2, w + pad * 2, h + pad * 2, r + pad));
    dc.setFillColor(new Color(THEME.emeraldMain, 0.075 * (1 - t * 0.72)));
    dc.fillPath();
  }

  // Grounding drop shadow
  dc.addPath(makeRoundPath(x + 0.8, y + 2.4, w, h, r));
  dc.setFillColor(new Color(THEME.shadowDeep, 0.44));
  dc.fillPath();

  // Silky-smooth continuous emerald vertical gradient
  drawSmoothGradientPill(
    dc, x, y, w, h, r,
    [
      { pos: 0.0, color: '#14C98E' },
      { pos: 0.45, color: '#0FB27B' },
      { pos: 1.0, color: '#047857' },
    ],
    true
  );

  // Subtle luminous inner edge highlight
  dc.addPath(makeRoundPath(x + 0.5, y + 0.5, w - 1, h - 1, Math.max(1, r - 0.5)));
  dc.setStrokeColor(new Color(THEME.emeraldGlow, 0.5));
  dc.setLineWidth(0.75);
  dc.strokePath();
}

function drawVerticalLiquidTube(dc, x, y, w, h, progress) {
  const p = Math.max(0.12, Math.min(0.95, progress || 0.5));
  const r = w / 2;

  // Carved-in outer vertical pill trough
  drawRecessedWell(dc, x, y, w, h, r, THEME.wellFill);

  const pad = 3.0;
  const ix = x + pad;
  const iw = w - pad * 2;
  const ir = iw / 2;
  const maxLiquidH = h - pad * 2;
  const fillH = Math.max(iw, maxLiquidH * p);
  const fillY = y + h - pad - fillH;

  // Silky quadratic-fade upward glow above meniscus (zero hard oval boundary)
  const glowSpan = Math.min(fillY - (y + pad), 28);
  if (glowSpan > 2) {
    const gSteps = 28;
    const gStepH = glowSpan / gSteps;
    for (let i = 0; i < gSteps; i++) {
      const t = i / gSteps; // 0 right at meniscus -> 1 faded out above
      const fade = (1 - t) * (1 - t);
      const gy = fillY - (i + 1) * gStepH + 1;
      dc.setFillColor(new Color(THEME.emeraldGlow, 0.19 * fade));
      dc.fillRect(new Rect(ix + 1, gy, iw - 2, gStepH + 0.4));
    }
  }

  // Continuous 0.5pt-stepped backlit emerald liquid column (zero banding!)
  drawSmoothGradientPill(
    dc, ix, fillY, iw, fillH, ir,
    [
      { pos: 0.0, color: '#6EE7B7' },
      { pos: 0.09, color: '#34D399' },
      { pos: 0.28, color: '#10B981' },
      { pos: 0.65, color: '#059669' },
      { pos: 1.0, color: '#035C42' },
    ],
    true
  );

  // Subtle translucent soft top glass sheen inside cylinder
  dc.addPath(makeRoundPath(ix + 2.4, y + pad + 8, 1.8, h - pad * 2 - 16, 0.9));
  dc.setFillColor(new Color('#FFFFFF', 0.09));
  dc.fillPath();
}

function drawHorizontalLiquidBar(dc, x, y, w, h, progress) {
  const p = Math.max(0.08, Math.min(0.96, progress || 0.5));
  const r = h / 2;

  // Carved-in horizontal capsule track
  drawRecessedWell(dc, x, y, w, h, r, THEME.wellFill);

  const pad = 1.4;
  const ix = x + pad;
  const iy = y + pad;
  const ih = h - pad * 2;
  const ir = ih / 2;
  const maxW = w - pad * 2;
  const fillW = Math.max(ih, maxW * p);

  // Subtle fading outer glow along fill
  for (let i = 4; i >= 1; i--) {
    const t = i / 4;
    const gPad = t * 2.6;
    dc.addPath(makeRoundPath(ix - gPad * 0.4, iy - gPad, fillW + gPad * 1.1, ih + gPad * 2, ir + gPad));
    dc.setFillColor(new Color(THEME.emeraldMain, 0.075 * (1 - t * 0.68)));
    dc.fillPath();
  }

  // Continuous 0.5pt-stepped horizontal emerald liquid gradient
  drawSmoothGradientPill(
    dc, ix, iy, fillW, ih, ir,
    [
      { pos: 0.0, color: '#046C4E' },
      { pos: 0.42, color: '#059669' },
      { pos: 0.78, color: '#10B981' },
      { pos: 0.94, color: '#34D399' },
      { pos: 1.0, color: '#6EE7B7' },
    ],
    false
  );
}

function drawTextBox(dc, text, x, y, w, h, font, colorHex, align, alpha) {
  dc.setFont(font);
  dc.setTextColor(alpha != null ? new Color(colorHex, alpha) : new Color(colorHex));
  if (align === 'center') dc.setTextAlignedCenter();
  else if (align === 'right') dc.setTextAlignedRight();
  else dc.setTextAlignedLeft();
  dc.drawTextInRect(String(text), new Rect(x, y, w, h));
}

function drawDot(dc, cx, cy, r, colorHex, glow) {
  if (glow) {
    for (let i = 5; i >= 1; i--) {
      const t = i / 5;
      const gr = r * (1.1 + t * 1.35);
      dc.setFillColor(new Color(colorHex, 0.1 * (1 - t * 0.72)));
      dc.fillEllipse(new Rect(cx - gr, cy - gr, gr * 2, gr * 2));
    }
  }
  dc.setFillColor(new Color(colorHex));
  dc.fillEllipse(new Rect(cx - r, cy - r, r * 2, r * 2));
}

function makeImageWidget(image) {
  const w = new ListWidget();
  w.setPadding(0, 0, 0, 0);
  w.backgroundImage = image;
  w.backgroundColor = new Color(THEME.bgBase);
  w.url = APP_URL;
  return w;
}

// ---------------------------------------------------------------------------
// Ultra-Clean v5 Widget Layouts (Small, Medium, Large)
// ---------------------------------------------------------------------------

function buildSmallWidget(snap, title) {
  const W = 170;
  const H = 170;
  const dc = new DrawContext();
  dc.size = new Size(W, H);
  dc.respectScreenScale = true;
  dc.opaque = true;

  drawEdgeToEdgeBackground(dc, W, H);

  // Left spacious typographic column
  const shortTitle = title.split('·')[0].trim().toUpperCase();
  drawTextBox(dc, shortTitle, 18, 22, 98, 12, Font.boldSystemFont(8.5), THEME.textMuted, 'left');

  if (snap.activeProhibited) {
    drawDot(dc, 108, 26.5, 3, THEME.amber, true);
  } else if (snap.isFriday) {
    drawTextBox(dc, 'FRI', 88, 22, 24, 12, Font.boldSystemFont(8), THEME.emeraldGlow, 'right');
  }

  // Hero Next Prayer (clean, airy, zero clutter)
  drawTextBox(dc, 'NEXT', 18, 52, 96, 12, Font.boldSystemFont(8), THEME.emeraldGlow, 'left');
  drawTextBox(
    dc,
    snap.next ? snap.next.label : '—',
    18,
    63,
    102,
    29,
    Font.boldSystemFont(24),
    THEME.textPrimary,
    'left'
  );
  drawTextBox(
    dc,
    snap.next ? snap.next.display : '—',
    18,
    92,
    102,
    20,
    Font.semiboldSystemFont(15.5),
    THEME.emeraldGlow,
    'left'
  );
  drawTextBox(
    dc,
    snap.countdown,
    18,
    112,
    102,
    14,
    Font.mediumSystemFont(11),
    THEME.textSecondary,
    'left'
  );

  // Minimal bottom anchor
  drawDot(dc, 21.5, 144.5, 2.5, THEME.emeraldMain, true);
  drawTextBox(
    dc,
    'Now · ' + (snap.now ? snap.now.label : '—'),
    28,
    138.5,
    88,
    13,
    Font.mediumSystemFont(9.5),
    THEME.textSecondary,
    'left'
  );

  // Right tall carved-in vertical emerald liquid tube
  drawVerticalLiquidTube(dc, 124, 18, 28, 134, snap.progress);

  return makeImageWidget(dc.getImage());
}

function buildMediumWidget(snap, title) {
  const W = 364;
  const H = 170;
  const dc = new DrawContext();
  dc.size = new Size(W, H);
  dc.respectScreenScale = true;
  dc.opaque = true;

  drawEdgeToEdgeBackground(dc, W, H);

  // Top Header Row
  drawTextBox(dc, title, 20, 18, 185, 17, Font.boldSystemFont(13), THEME.textPrimary, 'left');
  const subText = snap.dateLabel + (snap.isFriday ? "  ·  Jumu'ah" : '');
  drawTextBox(dc, subText, 20, 34, 185, 13, Font.mediumSystemFont(10), THEME.textSecondary, 'left');

  // Backlit emerald active status capsule
  const capW = 138;
  const capH = 26;
  const capX = W - 20 - capW;
  const capY = 20;
  if (snap.activeProhibited) {
    drawRecessedWell(dc, capX, capY, capW, capH, 13);
    drawDot(dc, capX + 13, capY + capH / 2, 3, THEME.amber, true);
    drawTextBox(
      dc,
      'Prohibited · ' + snap.activeProhibited.label,
      capX + 19,
      capY + 7,
      capW - 25,
      13,
      Font.boldSystemFont(9.2),
      THEME.amber,
      'center'
    );
  } else {
    drawEmeraldPill(dc, capX, capY, capW, capH, 13);
    drawDot(dc, capX + 13, capY + capH / 2, 2.6, '#FFFFFF', false);
    const pillTxt = snap.next ? snap.next.label + ' · ' + snap.countdown : '—';
    drawTextBox(dc, pillTxt, capX + 18, capY + 7, capW - 24, 13, Font.boldSystemFont(9.5), '#FFFFFF', 'center');
  }

  // Smooth horizontal backlit emerald liquid progress bar (no lumpy dots, no %)
  drawHorizontalLiquidBar(dc, 20, 56, W - 40, 7.5, snap.progress);

  // 5-column 3D prayer pills
  const stripX = 20;
  const stripW = W - stripX * 2;
  const gap = 8;
  const slotW = (stripW - gap * 4) / 5;
  const slotY = 74;
  const slotH = 62;

  for (let i = 0; i < snap.slots.length; i++) {
    const s = snap.slots[i];
    const sx = stripX + i * (slotW + gap);
    if (s.isNext) {
      drawEmeraldPill(dc, sx, slotY, slotW, slotH, 14);
      drawTextBox(dc, s.label, sx + 2, slotY + 13, slotW - 4, 13, Font.boldSystemFont(9.5), '#FFFFFF', 'center', 0.92);
      drawTextBox(dc, s.shortTime, sx + 2, slotY + 30, slotW - 4, 18, Font.boldSystemFont(12.5), '#FFFFFF', 'center');
      drawDot(dc, sx + slotW / 2, slotY + 51, 2, THEME.emeraldLight, false);
    } else if (s.isNow) {
      drawRaisedPill(dc, sx, slotY, slotW, slotH, 14, THEME.cardRaisedSoft);
      drawDot(dc, sx + slotW / 2, slotY + 10, 2.3, THEME.emeraldMain, true);
      drawTextBox(dc, s.label, sx + 2, slotY + 16, slotW - 4, 13, Font.boldSystemFont(9.5), THEME.emeraldGlow, 'center');
      drawTextBox(dc, s.shortTime, sx + 2, slotY + 33, slotW - 4, 17, Font.boldSystemFont(11.5), THEME.textPrimary, 'center');
    } else {
      drawRecessedWell(dc, sx, slotY, slotW, slotH, 14);
      drawTextBox(dc, s.label, sx + 2, slotY + 14, slotW - 4, 13, Font.semiboldSystemFont(9.5), THEME.textSecondary, 'center');
      drawTextBox(
        dc,
        s.shortTime,
        sx + 2,
        slotY + 32,
        slotW - 4,
        16,
        s.isCombined ? Font.mediumSystemFont(9.5) : Font.boldSystemFont(11.5),
        s.isCombined ? THEME.textMuted : THEME.textPrimary,
        'center'
      );
    }
  }

  // Clean micro-footer
  drawTextBox(
    dc,
    'Sunrise ' + snap.sunrise + '   ·   Sunset ' + snap.sunset,
    22,
    146,
    220,
    13,
    Font.mediumSystemFont(9.5),
    THEME.textMuted,
    'left'
  );
  drawDot(dc, 274, 152, 2.3, THEME.emeraldMain, true);
  drawTextBox(
    dc,
    'Now: ' + (snap.now ? snap.now.label : '—'),
    280,
    146,
    64,
    13,
    Font.semiboldSystemFont(9.5),
    THEME.emeraldGlow,
    'right'
  );

  return makeImageWidget(dc.getImage());
}

function buildLargeWidget(snap, title) {
  const W = 364;
  const H = 382;
  const dc = new DrawContext();
  dc.size = new Size(W, H);
  dc.respectScreenScale = true;
  dc.opaque = true;

  drawEdgeToEdgeBackground(dc, W, H);

  // Tier 1: Spacious Edge-to-Edge Hero (Left typography + Right vertical liquid tube)
  drawTextBox(dc, title, 22, 22, 250, 19, Font.boldSystemFont(14.5), THEME.textPrimary, 'left');
  drawTextBox(
    dc,
    snap.dateLabel + (snap.isFriday ? "  ·  Jumu'ah Mubarak" : ''),
    22,
    42,
    250,
    15,
    Font.mediumSystemFont(10.5),
    THEME.textSecondary,
    'left'
  );

  drawTextBox(dc, 'NEXT PRAYER', 22, 70, 200, 12, Font.boldSystemFont(8.5), THEME.emeraldGlow, 'left');
  drawTextBox(
    dc,
    snap.next ? snap.next.label + ' · ' + snap.next.display : '—',
    22,
    82,
    265,
    30,
    Font.boldSystemFont(24),
    THEME.textPrimary,
    'left'
  );

  const capW = 132;
  const capH = 27;
  if (snap.activeProhibited) {
    drawRecessedWell(dc, 22, 118, 178, capH, 13.5);
    drawDot(dc, 35, 118 + capH / 2, 3, THEME.amber, true);
    drawTextBox(dc, 'Prohibited · ' + snap.activeProhibited.label, 44, 125, 146, 14, Font.boldSystemFont(10), THEME.amber, 'left');
  } else {
    drawEmeraldPill(dc, 22, 118, capW, capH, 13.5);
    drawDot(dc, 35, 118 + capH / 2, 2.7, '#FFFFFF', false);
    drawTextBox(dc, snap.countdown, 44, 124.5, 102, 15, Font.boldSystemFont(11), '#FFFFFF', 'left');
  }

  // Tall vertical emerald liquid tube inside hero
  drawVerticalLiquidTube(dc, W - 22 - 30, 22, 30, 124, snap.progress);

  // Subtle divider line separating hero from prayer rows
  dc.addPath(makeRoundPath(22, 160, W - 44, 1, 0.5));
  dc.setFillColor(new Color('#FFFFFF', 0.06));
  dc.fillPath();

  // Tier 2: 5 Minimalist Recessed/Lit Prayer Rows
  const rowX = 20;
  const rowW = W - 40;
  const rowH = 28;
  const rowGap = 6;
  const rowStartY = 172;

  for (let i = 0; i < snap.slots.length; i++) {
    const s = snap.slots[i];
    const ry = rowStartY + i * (rowH + rowGap);
    if (s.isNext) {
      drawEmeraldPill(dc, rowX, ry, rowW, rowH, 14);
      drawDot(dc, rowX + 15, ry + rowH / 2, 2.8, '#FFFFFF', false);
      drawTextBox(dc, s.label, rowX + 25, ry + 7.5, 115, 14, Font.boldSystemFont(11.8), '#FFFFFF', 'left');
      drawTextBox(dc, 'NEXT', rowX + 140, ry + 8.5, 50, 12, Font.boldSystemFont(8.2), THEME.emeraldLight, 'center');
      drawTextBox(dc, s.fullTime, rowX + 190, ry + 7.5, rowW - 205, 14, Font.boldSystemFont(11.8), '#FFFFFF', 'right');
    } else if (s.isNow) {
      drawRaisedPill(dc, rowX, ry, rowW, rowH, 14, THEME.cardRaisedSoft);
      drawDot(dc, rowX + 15, ry + rowH / 2, 2.8, THEME.emeraldMain, true);
      drawTextBox(dc, s.label, rowX + 25, ry + 7.5, 115, 14, Font.boldSystemFont(11.8), THEME.emeraldGlow, 'left');
      drawTextBox(dc, 'NOW', rowX + 140, ry + 8.5, 50, 12, Font.boldSystemFont(8.2), THEME.emeraldMain, 'center');
      drawTextBox(dc, s.fullTime, rowX + 190, ry + 7.5, rowW - 205, 14, Font.semiboldSystemFont(11.8), THEME.textPrimary, 'right');
    } else {
      drawRecessedWell(dc, rowX, ry, rowW, rowH, 14);
      drawTextBox(dc, s.label, rowX + 16, ry + 7.5, 120, 14, Font.mediumSystemFont(11.5), THEME.textSecondary, 'left');
      drawTextBox(
        dc,
        s.fullTime,
        rowX + 142,
        ry + 8,
        rowW - 157,
        14,
        s.isCombined ? Font.mediumSystemFont(10.2) : Font.semiboldSystemFont(11.5),
        s.isCombined ? THEME.textMuted : THEME.textPrimary,
        'right'
      );
    }
  }

  // Tier 3: Bottom 2-Tile Bento Row (clean raised tiles)
  const tileY = 342;
  const tileH = 26;
  const tileW = (W - 50) / 2;

  drawRecessedWell(dc, 20, tileY, tileW, tileH, 13);
  drawTextBox(
    dc,
    '↑ ' + compactTime(snap.sunrise) + '   ·   ↓ ' + compactTime(snap.sunset),
    20,
    tileY + 7,
    tileW,
    13,
    Font.semiboldSystemFont(9.5),
    THEME.textSecondary,
    'center'
  );

  const rtX = 20 + tileW + 10;
  drawRecessedWell(dc, rtX, tileY, tileW, tileH, 13);
  if (snap.activeProhibited) {
    drawDot(dc, rtX + 14, tileY + tileH / 2, 2.5, THEME.amber, true);
    drawTextBox(
      dc,
      snap.activeProhibited.label + ' until ' + compactTime(formatMinutes12h(snap.activeProhibited.end)),
      rtX + 22,
      tileY + 7,
      tileW - 28,
      13,
      Font.semiboldSystemFont(9.2),
      THEME.amber,
      'left'
    );
  } else {
    drawDot(dc, rtX + 14, tileY + tileH / 2, 2.5, THEME.emeraldMain, true);
    drawTextBox(
      dc,
      snap.isFriday ? "Jumu'ah · 1:30p" : 'Now: ' + (snap.now ? snap.now.label + ' ' + compactTime(snap.now.display) : '—'),
      rtX + 22,
      tileY + 7,
      tileW - 28,
      13,
      Font.semiboldSystemFont(9.5),
      THEME.emeraldGlow,
      'left'
    );
  }

  return makeImageWidget(dc.getImage());
}

function buildErrorWidget(title, detail) {
  const w = new ListWidget();
  w.backgroundColor = new Color(THEME.bgBase);
  w.setPadding(14, 16, 14, 16);
  w.url = APP_URL;
  const h = w.addText(title);
  h.font = Font.boldSystemFont(12);
  h.textColor = new Color(THEME.emeraldGlow);
  w.addSpacer(6);
  const msg = w.addText(detail || 'Prayer times unavailable.');
  msg.font = Font.mediumSystemFont(11);
  msg.textColor = new Color(THEME.textSecondary);
  return w;
}

// Lock Screen Widgets (native iOS tinted text)
function buildAccessoryRectangular(snap) {
  const w = new ListWidget();
  w.url = APP_URL;
  const header = w.addText('NEXT · ' + (snap.isFriday ? "JUMU'AH" : 'PRAYER BOARD'));
  header.font = Font.boldSystemFont(9);
  header.textOpacity = 0.75;
  header.lineLimit = 1;
  const main = w.addText(snap.next ? snap.next.label + '  ' + snap.next.display : 'Unavailable');
  main.font = Font.boldSystemFont(15);
  main.lineLimit = 1;
  const sub = w.addText(snap.countdown + ' · Now: ' + (snap.now ? snap.now.label : '—'));
  sub.font = Font.mediumSystemFont(11);
  sub.textOpacity = 0.8;
  sub.lineLimit = 1;
  return w;
}

function buildAccessoryCircular(snap) {
  const w = new ListWidget();
  w.url = APP_URL;
  w.addSpacer();
  const label = w.addText(snap.next ? snap.next.label.slice(0, 4).toUpperCase() : '—');
  label.font = Font.boldSystemFont(9);
  label.centerAlignText();
  const time = w.addText(snap.next ? compactTime(snap.next.display) : '—');
  time.font = Font.boldSystemFont(12);
  time.centerAlignText();
  time.minimumScaleFactor = 0.7;
  time.lineLimit = 1;
  w.addSpacer();
  return w;
}

function buildAccessoryInline(snap) {
  const w = new ListWidget();
  w.url = APP_URL;
  w.addText(
    snap.next
      ? 'Next: ' + snap.next.label + ' ' + snap.next.display + ' (' + snap.countdown + ')'
      : 'Prayer Board'
  );
  return w;
}

function run() {
  const paramTitle =
    typeof args !== 'undefined' && args.widgetParameter
      ? String(args.widgetParameter).trim()
      : '';
  const title = paramTitle || DEFAULT_TITLE;
  const family =
    typeof config !== 'undefined' && config.widgetFamily
      ? config.widgetFamily
      : 'medium';

  let widget;
  let timetable = null;
  const now = new Date();

  try {
    timetable = decodeEmbeddedTimetable();
    const snap = computeSnapshot(timetable, now);

    if (!snap) {
      widget = buildErrorWidget(title, 'No schedule entry found for today.');
    } else if (family === 'small') {
      widget = buildSmallWidget(snap, title);
    } else if (family === 'large') {
      widget = buildLargeWidget(snap, title);
    } else if (family === 'accessoryRectangular') {
      widget = buildAccessoryRectangular(snap);
    } else if (family === 'accessoryCircular') {
      widget = buildAccessoryCircular(snap);
    } else if (family === 'accessoryInline') {
      widget = buildAccessoryInline(snap);
    } else {
      widget = buildMediumWidget(snap, title);
    }

    const fifteenMinMs = now.getTime() + 15 * 60 * 1000;
    const nextRefreshMs =
      snap && snap.next
        ? Math.min(snap.next.timestamp.getTime(), fifteenMinMs)
        : fifteenMinMs;
    widget.refreshAfterDate = new Date(nextRefreshMs);
  } catch (err) {
    widget = buildErrorWidget(title, String(err && err.message ? err.message : err));
  }

  // Always present/set the widget FIRST so rendering is instant
  if (typeof config !== 'undefined' && config.runsInWidget) {
    Script.setWidget(widget);
    if (timetable && ENABLE_NOTIFICATIONS && typeof Notification !== 'undefined') {
      const notifJob = schedulePrayerNotifications(timetable, now).catch(function () {});
      waitWithTimeout(notifJob, 1500).then(function () {
        Script.complete();
      });
    } else {
      Script.complete();
    }
    return;
  }

  let presentPromise;
  if (family === 'small') {
    presentPromise = widget.presentSmall();
  } else if (family === 'large') {
    presentPromise = widget.presentLarge();
  } else {
    presentPromise = widget.presentMedium();
  }
  const notifJob =
    timetable && ENABLE_NOTIFICATIONS && typeof Notification !== 'undefined'
      ? waitWithTimeout(schedulePrayerNotifications(timetable, now).catch(function () {}), 1500)
      : Promise.resolve();

  Promise.all([Promise.resolve(presentPromise), notifJob]).finally(function () {
    Script.complete();
  });
}

if (typeof Script !== 'undefined') {
  run();
} else if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    APP_URL,
    DEFAULT_TITLE,
    EMBEDDED_ROWS,
    decodeEmbeddedTimetable,
    schedulePrayerNotifications,
    toIsoDate,
    formatMinutes12h,
    compactTime,
    formatCountdown,
    getActiveEntry,
    getEventsForDay,
    getProhibitedWindows,
    getActiveProhibitedWindow,
    computeSnapshot,
  };
}
