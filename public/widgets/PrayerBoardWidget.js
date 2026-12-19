// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: moon;
//
// Prayer Board Widget for iPhone, iPad & Mac (via Scriptable)
// Version: 4 (matte-charcoal 3D neumorphic + emerald green, instant offline 2026-2027)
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
      progress = Math.max(0.03, Math.min(0.99, (nowMs - startMs) / span));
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
// 3D Dark Neumorphic Drawing Primitives (CoreGraphics DrawContext)
// Palette: Matte obsidian charcoal + backlit emerald / Islamic green
// ---------------------------------------------------------------------------

const THEME = {
  bgBase: '#181B22',
  bgGlow: '#20242E',
  cardFill: '#22262F',
  cardRaisedSoft: '#262B35',
  wellFill: '#15181F',
  wellInnerDark: '#0B0D12',
  shadowDeep: '#090B0F',
  textPrimary: '#ECEFF4',
  textSecondary: '#868F9E',
  textMuted: '#656E7D',
  emeraldDeep: '#059669',
  emeraldMain: '#10B981',
  emeraldGlow: '#34D399',
  emeraldLight: '#6EE7B7',
  amber: '#F59E0B',
};

function makeRoundPath(x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  const p = new Path();
  p.addRoundedRect(new Rect(x, y, w, h), rad, rad);
  return p;
}

function drawCanvasBackground(dc, W, H) {
  // Subtle matte charcoal base with gentle top-left atmospheric lift
  dc.setFillColor(new Color(THEME.bgBase));
  dc.fillRect(new Rect(0, 0, W, H));

  // Layered soft radial light from top-left (~315°)
  const steps = 6;
  for (let i = steps; i >= 1; i--) {
    const t = i / steps;
    const rad = Math.max(W, H) * (0.45 + t * 0.55);
    dc.setFillColor(new Color(THEME.bgGlow, 0.14 * (1 - t * 0.65)));
    dc.fillEllipse(new Rect(W * 0.18 - rad * 0.5, -rad * 0.3, rad, rad));
  }
}

function drawRaisedCard(dc, x, y, w, h, r, fillHex) {
  const fill = fillHex || THEME.cardFill;
  // Soft bottom-right drop shadow layers
  const shadows = [
    { dx: 5, dy: 7, a: 0.36, pad: 2 },
    { dx: 3, dy: 4, a: 0.32, pad: 1 },
    { dx: 1.5, dy: 2, a: 0.25, pad: 0 },
  ];
  for (let i = 0; i < shadows.length; i++) {
    const s = shadows[i];
    dc.addPath(makeRoundPath(x + s.dx - s.pad * 0.5, y + s.dy - s.pad * 0.5, w + s.pad, h + s.pad, r + s.pad * 0.5));
    dc.setFillColor(new Color(THEME.shadowDeep, s.a));
    dc.fillPath();
  }

  // Subtle top-left catchlight halo
  dc.addPath(makeRoundPath(x - 1, y - 1, w, h, r));
  dc.setFillColor(new Color('#FFFFFF', 0.065));
  dc.fillPath();

  // Main extruded matte charcoal body
  dc.addPath(makeRoundPath(x, y, w, h, r));
  dc.setFillColor(new Color(fill));
  dc.fillPath();

  // Soft 1px top-left inner sheen
  dc.addPath(makeRoundPath(x + 0.5, y + 0.5, w - 1, h - 1, r - 0.5));
  dc.setStrokeColor(new Color('#FFFFFF', 0.055));
  dc.setLineWidth(1);
  dc.strokePath();
}

function drawRecessedWell(dc, x, y, w, h, r, fillHex) {
  const fill = fillHex || THEME.wellFill;
  // Faint bottom-right inner rim catchlight
  dc.addPath(makeRoundPath(x + 0.6, y + 0.8, w, h, r));
  dc.setFillColor(new Color('#FFFFFF', 0.055));
  dc.fillPath();

  // Carved-in dark top-left lip
  dc.addPath(makeRoundPath(x - 0.6, y - 0.6, w, h, r));
  dc.setFillColor(new Color(THEME.wellInnerDark, 0.72));
  dc.fillPath();

  // Recessed interior floor
  dc.addPath(makeRoundPath(x, y, w, h, r));
  dc.setFillColor(new Color(fill));
  dc.fillPath();

  // Subtle inner edge shadow ring
  dc.addPath(makeRoundPath(x + 0.8, y + 0.8, w - 1.6, h - 1.6, Math.max(1, r - 0.8)));
  dc.setStrokeColor(new Color(THEME.wellInnerDark, 0.55));
  dc.setLineWidth(1.2);
  dc.strokePath();
}

function drawEmeraldPill(dc, x, y, w, h, r) {
  // Ambient backlit emerald glow layers
  const glows = [
    { pad: 5, a: 0.1 },
    { pad: 3, a: 0.16 },
    { pad: 1.5, a: 0.24 },
  ];
  for (let i = 0; i < glows.length; i++) {
    const g = glows[i];
    dc.addPath(makeRoundPath(x - g.pad, y - g.pad + 1, w + g.pad * 2, h + g.pad * 2, r + g.pad));
    dc.setFillColor(new Color(THEME.emeraldMain, g.a));
    dc.fillPath();
  }

  // Deep drop shadow below glowing pill
  dc.addPath(makeRoundPath(x + 1, y + 3, w, h, r));
  dc.setFillColor(new Color(THEME.shadowDeep, 0.45));
  dc.fillPath();

  // Base emerald body
  dc.addPath(makeRoundPath(x, y, w, h, r));
  dc.setFillColor(new Color(THEME.emeraldDeep));
  dc.fillPath();

  // Backlit upper-left emerald sheen
  dc.addPath(makeRoundPath(x + 1, y + 1, w - 2, h * 0.65, Math.max(2, r - 1)));
  dc.setFillColor(new Color(THEME.emeraldMain, 0.68));
  dc.fillPath();

  // Crisp luminous rim highlight
  dc.addPath(makeRoundPath(x + 0.5, y + 0.5, w - 1, h - 1, r - 0.5));
  dc.setStrokeColor(new Color(THEME.emeraldGlow, 0.65));
  dc.setLineWidth(1);
  dc.strokePath();
}

function drawProgressRing(dc, cx, cy, radius, thickness, progress) {
  const clamped = Math.max(0.03, Math.min(0.99, progress || 0.5));
  const outerR = radius + thickness * 0.75;

  // Recessed outer trough halo
  dc.setFillColor(new Color(THEME.wellInnerDark, 0.65));
  dc.fillEllipse(new Rect(cx - outerR - 0.8, cy - outerR - 0.8, (outerR + 0.8) * 2, (outerR + 0.8) * 2));
  dc.setFillColor(new Color('#FFFFFF', 0.045));
  dc.fillEllipse(new Rect(cx - outerR + 0.8, cy - outerR + 0.8, outerR * 2, outerR * 2));

  // Inner dark groove circle
  dc.setFillColor(new Color(THEME.wellFill));
  dc.fillEllipse(new Rect(cx - outerR, cy - outerR, outerR * 2, outerR * 2));

  // Recessed center disc (subtle raised puck inside ring)
  const innerR = radius - thickness * 0.85;
  dc.setFillColor(new Color(THEME.shadowDeep, 0.35));
  dc.fillEllipse(new Rect(cx - innerR + 1, cy - innerR + 2, innerR * 2, innerR * 2));
  dc.setFillColor(new Color(THEME.cardFill));
  dc.fillEllipse(new Rect(cx - innerR, cy - innerR, innerR * 2, innerR * 2));
  dc.setStrokeColor(new Color('#FFFFFF', 0.045));
  dc.setLineWidth(0.8);
  dc.strokeEllipse(new Rect(cx - innerR + 0.5, cy - innerR + 0.5, innerR * 2 - 1, innerR * 2 - 1));

  // Inactive recessed groove track
  dc.setStrokeColor(new Color('#0E1117', 0.9));
  dc.setLineWidth(thickness);
  dc.strokeEllipse(new Rect(cx - radius, cy - radius, radius * 2, radius * 2));

  // Emerald arc drawn with smooth overlapping dot-segments from 12 o'clock clockwise
  const segCount = Math.max(24, Math.round(72 * clamped));
  const startAngle = -Math.PI / 2;
  const endAngle = startAngle + Math.PI * 2 * clamped;
  for (let i = 0; i <= segCount; i++) {
    const t = i / segCount;
    const ang = startAngle + (endAngle - startAngle) * t;
    const px = cx + Math.cos(ang) * radius;
    const py = cy + Math.sin(ang) * radius;
    // Soft outer glow
    dc.setFillColor(new Color(THEME.emeraldMain, 0.16));
    dc.fillEllipse(new Rect(px - thickness * 0.85, py - thickness * 0.85, thickness * 1.7, thickness * 1.7));
    // Core emerald fill shifting from deep to luminous mint near tip
    dc.setFillColor(new Color(t > 0.72 ? THEME.emeraldGlow : t > 0.3 ? THEME.emeraldMain : THEME.emeraldDeep));
    dc.fillEllipse(new Rect(px - thickness * 0.5, py - thickness * 0.5, thickness, thickness));
  }

  // Glowing tip dot at current position
  const tx = cx + Math.cos(endAngle) * radius;
  const ty = cy + Math.sin(endAngle) * radius;
  dc.setFillColor(new Color(THEME.emeraldGlow, 0.38));
  dc.fillEllipse(new Rect(tx - thickness * 1.15, ty - thickness * 1.15, thickness * 2.3, thickness * 2.3));
  dc.setFillColor(new Color(THEME.emeraldLight));
  dc.fillEllipse(new Rect(tx - thickness * 0.52, ty - thickness * 0.52, thickness * 1.04, thickness * 1.04));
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
    dc.setFillColor(new Color(colorHex, 0.32));
    dc.fillEllipse(new Rect(cx - r * 2.1, cy - r * 2.1, r * 4.2, r * 4.2));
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
// Widget Layouts (Small, Medium, Large)
// ---------------------------------------------------------------------------

function buildSmallWidget(snap, title) {
  const W = 170;
  const H = 170;
  const dc = new DrawContext();
  dc.size = new Size(W, H);
  dc.respectScreenScale = true;
  dc.opaque = true;

  drawCanvasBackground(dc, W, H);
  drawRaisedCard(dc, 8, 8, W - 16, H - 16, 22);

  // Header
  const shortTitle = title.split('·')[0].trim().toUpperCase();
  drawTextBox(dc, shortTitle, 18, 17, 108, 14, Font.boldSystemFont(9), THEME.textSecondary, 'left');

  if (snap.activeProhibited) {
    drawDot(dc, 146, 22, 3.2, THEME.amber, true);
  } else if (snap.isFriday) {
    drawRecessedWell(dc, 124, 15, 29, 13, 6.5);
    drawTextBox(dc, 'FRI', 124, 16.5, 29, 11, Font.boldSystemFont(7.5), THEME.emeraldGlow, 'center');
  }

  // Center 3D circular progress dial
  const cx = W / 2;
  const cy = 79;
  drawProgressRing(dc, cx, cy, 41, 4.8, snap.progress);

  drawTextBox(dc, 'NEXT', cx - 32, cy - 23, 64, 10, Font.boldSystemFont(7), THEME.emeraldGlow, 'center');
  drawTextBox(
    dc,
    snap.next ? snap.next.label : '—',
    cx - 34,
    cy - 13,
    68,
    18,
    Font.boldSystemFont(13),
    THEME.textPrimary,
    'center'
  );
  drawTextBox(
    dc,
    snap.next ? compactTime(snap.next.display) : '—',
    cx - 34,
    cy + 4,
    68,
    14,
    Font.semiboldSystemFont(11),
    THEME.emeraldGlow,
    'center'
  );
  drawTextBox(
    dc,
    snap.compactCountdown,
    cx - 30,
    cy + 18,
    60,
    12,
    Font.mediumSystemFont(8.5),
    THEME.textSecondary,
    'center'
  );

  // Recessed bottom capsule
  drawRecessedWell(dc, 18, 133, W - 36, 22, 11);
  drawDot(dc, 29, 144, 2.5, THEME.emeraldMain, true);
  const nowStr = snap.now ? snap.now.label + ' ' + compactTime(snap.now.display) : '—';
  drawTextBox(dc, nowStr, 36, 138.5, 68, 12, Font.semiboldSystemFont(8.5), THEME.textPrimary, 'left');
  drawTextBox(dc, '↓ ' + compactTime(snap.sunset), 102, 138.5, 44, 12, Font.mediumSystemFont(8), THEME.textMuted, 'right');

  return makeImageWidget(dc.getImage());
}

function buildMediumWidget(snap, title) {
  const W = 364;
  const H = 170;
  const dc = new DrawContext();
  dc.size = new Size(W, H);
  dc.respectScreenScale = true;
  dc.opaque = true;

  drawCanvasBackground(dc, W, H);
  drawRaisedCard(dc, 9, 9, W - 18, H - 18, 22);

  // Top Header Row
  drawTextBox(dc, title, 22, 20, 154, 16, Font.boldSystemFont(12), THEME.textPrimary, 'left');
  const subText = snap.dateLabel + (snap.isFriday ? "  ·  Jumu'ah" : '');
  drawTextBox(dc, subText, 22, 36, 154, 13, Font.mediumSystemFont(9.5), THEME.textSecondary, 'left');

  // Backlit emerald active capsule (matching reel's middle status pill)
  const capW = 122;
  const capH = 26;
  const capX = 181;
  const capY = 22;
  if (snap.activeProhibited) {
    drawRecessedWell(dc, capX, capY, capW, capH, 13);
    drawDot(dc, capX + 12, capY + capH / 2, 3, THEME.amber, true);
    drawTextBox(dc, 'Prohibited · ' + snap.activeProhibited.label, capX + 18, capY + 7, capW - 24, 13, Font.boldSystemFont(9), THEME.amber, 'center');
  } else {
    drawEmeraldPill(dc, capX, capY, capW, capH, 13);
    drawDot(dc, capX + 12, capY + capH / 2, 2.6, '#FFFFFF', false);
    const pillTxt = snap.next ? snap.next.label + ' · ' + snap.countdown : '—';
    drawTextBox(dc, pillTxt, capX + 17, capY + 7, capW - 23, 13, Font.boldSystemFont(9.2), '#FFFFFF', 'center');
  }

  // Compact circular progress ring (top-right corner)
  const rcx = 327;
  const rcy = 35;
  drawProgressRing(dc, rcx, rcy, 15, 2.8, snap.progress);
  const pct = Math.round(snap.progress * 100) + '%';
  drawTextBox(dc, pct, rcx - 14, rcy - 5, 28, 11, Font.boldSystemFont(7.2), THEME.textPrimary, 'center');

  // 5-column 3D prayer strip
  const stripX = 21;
  const stripW = W - stripX * 2;
  const gap = 7;
  const slotW = (stripW - gap * 4) / 5;
  const slotY = 63;
  const slotH = 66;

  for (let i = 0; i < snap.slots.length; i++) {
    const s = snap.slots[i];
    const sx = stripX + i * (slotW + gap);
    if (s.isNext) {
      drawEmeraldPill(dc, sx, slotY, slotW, slotH, 14);
      drawTextBox(dc, s.label, sx + 2, slotY + 14, slotW - 4, 14, Font.boldSystemFont(9.5), '#FFFFFF', 'center', 0.92);
      drawTextBox(dc, s.shortTime, sx + 2, slotY + 32, slotW - 4, 18, Font.boldSystemFont(12.5), '#FFFFFF', 'center');
      drawDot(dc, sx + slotW / 2, slotY + 54, 2, THEME.emeraldLight, false);
    } else if (s.isNow) {
      drawRaisedCard(dc, sx, slotY, slotW, slotH, 14, THEME.cardRaisedSoft);
      drawDot(dc, sx + slotW / 2, slotY + 10, 2.3, THEME.emeraldMain, true);
      drawTextBox(dc, s.label, sx + 2, slotY + 16, slotW - 4, 14, Font.boldSystemFont(9.5), THEME.emeraldGlow, 'center');
      drawTextBox(dc, s.shortTime, sx + 2, slotY + 34, slotW - 4, 18, Font.boldSystemFont(11.5), THEME.textPrimary, 'center');
    } else {
      drawRecessedWell(dc, sx, slotY, slotW, slotH, 14);
      drawTextBox(dc, s.label, sx + 2, slotY + 15, slotW - 4, 14, Font.semiboldSystemFont(9.5), THEME.textSecondary, 'center');
      drawTextBox(
        dc,
        s.shortTime,
        sx + 2,
        slotY + 34,
        slotW - 4,
        16,
        s.isCombined ? Font.mediumSystemFont(9.5) : Font.boldSystemFont(11.5),
        s.isCombined ? THEME.textMuted : THEME.textPrimary,
        'center'
      );
    }
  }

  // Footer
  drawTextBox(
    dc,
    'Sunrise ' + snap.sunrise + '   ·   Sunset ' + snap.sunset,
    24,
    139,
    220,
    14,
    Font.mediumSystemFont(9.5),
    THEME.textMuted,
    'left'
  );
  drawDot(dc, 276, 145.5, 2.4, THEME.emeraldMain, true);
  drawTextBox(
    dc,
    'Now: ' + (snap.now ? snap.now.label : '—'),
    282,
    139,
    60,
    14,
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

  drawCanvasBackground(dc, W, H);

  // Tier 1: Top Hero Bento Card (mirrors reel top hero card)
  drawRaisedCard(dc, 12, 12, W - 24, 118, 24);
  drawTextBox(dc, title, 28, 27, 200, 19, Font.boldSystemFont(14.5), THEME.textPrimary, 'left');
  drawTextBox(
    dc,
    snap.dateLabel + (snap.isFriday ? " · Jumu'ah Mubarak" : ''),
    28,
    47,
    200,
    15,
    Font.mediumSystemFont(10.5),
    THEME.textSecondary,
    'left'
  );

  // Glowing emerald active status capsule inside hero card
  const pillX = 28;
  const pillY = 74;
  const pillW = 192;
  const pillH = 38;
  if (snap.activeProhibited) {
    drawRecessedWell(dc, pillX, pillY, pillW, pillH, 19);
    drawDot(dc, pillX + 16, pillY + pillH / 2, 3.5, THEME.amber, true);
    drawTextBox(
      dc,
      'Prohibited · ' + snap.activeProhibited.label,
      pillX + 26,
      pillY + 12,
      pillW - 36,
      16,
      Font.boldSystemFont(11.5),
      THEME.amber,
      'left'
    );
  } else {
    drawEmeraldPill(dc, pillX, pillY, pillW, pillH, 19);
    drawDot(dc, pillX + 16, pillY + pillH / 2, 3.2, '#FFFFFF', false);
    const nextHero = snap.next ? snap.next.label + '  ·  ' + snap.next.display : '—';
    drawTextBox(dc, nextHero, pillX + 26, pillY + 11.5, pillW - 36, 17, Font.boldSystemFont(12.5), '#FFFFFF', 'left');
  }

  // Carved-in 3D circular progress dial (right side of hero)
  const dcx = 290;
  const dcy = 71;
  drawProgressRing(dc, dcx, dcy, 38, 5, snap.progress);
  drawTextBox(dc, 'NEXT IN', dcx - 28, dcy - 16, 56, 10, Font.boldSystemFont(7), THEME.textMuted, 'center');
  drawTextBox(dc, snap.compactCountdown, dcx - 30, dcy - 5, 60, 16, Font.boldSystemFont(12), THEME.textPrimary, 'center');
  drawTextBox(dc, Math.round(snap.progress * 100) + '%', dcx - 24, dcy + 12, 48, 11, Font.semiboldSystemFont(8), THEME.emeraldGlow, 'center');

  // Tier 2: Middle Bento Card — 5 Minimalist Recessed Prayer Rows
  drawRaisedCard(dc, 12, 142, W - 24, 170, 24);
  const rowX = 24;
  const rowW = W - 48;
  const rowH = 27;
  const rowGap = 4.5;
  const rowStartY = 152;

  for (let i = 0; i < snap.slots.length; i++) {
    const s = snap.slots[i];
    const ry = rowStartY + i * (rowH + rowGap);
    if (s.isNext) {
      drawEmeraldPill(dc, rowX, ry, rowW, rowH, 13.5);
      drawDot(dc, rowX + 14, ry + rowH / 2, 2.8, '#FFFFFF', false);
      drawTextBox(dc, s.label, rowX + 24, ry + 7, 110, 14, Font.boldSystemFont(11.5), '#FFFFFF', 'left');
      drawTextBox(dc, 'NEXT', rowX + 135, ry + 8, 55, 12, Font.boldSystemFont(8.5), THEME.emeraldLight, 'center');
      drawTextBox(dc, s.fullTime, rowX + 188, ry + 7, rowW - 202, 14, Font.boldSystemFont(11.5), '#FFFFFF', 'right');
    } else if (s.isNow) {
      drawRaisedCard(dc, rowX, ry, rowW, rowH, 13.5, THEME.cardRaisedSoft);
      drawDot(dc, rowX + 14, ry + rowH / 2, 2.8, THEME.emeraldMain, true);
      drawTextBox(dc, s.label, rowX + 24, ry + 7, 110, 14, Font.boldSystemFont(11.5), THEME.emeraldGlow, 'left');
      drawTextBox(dc, 'NOW', rowX + 135, ry + 8, 55, 12, Font.boldSystemFont(8.5), THEME.emeraldMain, 'center');
      drawTextBox(dc, s.fullTime, rowX + 188, ry + 7, rowW - 202, 14, Font.semiboldSystemFont(11.5), THEME.textPrimary, 'right');
    } else {
      drawRecessedWell(dc, rowX, ry, rowW, rowH, 13.5);
      drawTextBox(dc, s.label, rowX + 16, ry + 7, 118, 14, Font.mediumSystemFont(11.2), THEME.textSecondary, 'left');
      drawTextBox(
        dc,
        s.fullTime,
        rowX + 140,
        ry + 7.5,
        rowW - 154,
        14,
        s.isCombined ? Font.mediumSystemFont(10) : Font.semiboldSystemFont(11.2),
        s.isCombined ? THEME.textMuted : THEME.textPrimary,
        'right'
      );
    }
  }

  // Tier 3: Bottom 2-Tile Bento Row
  const tileY = 324;
  const tileH = 46;
  const tileW = (W - 36) / 2;

  // Left Tile: Sunrise & Sunset
  drawRaisedCard(dc, 12, tileY, tileW, tileH, 18);
  drawTextBox(dc, 'SUNRISE  /  SUNSET', 24, tileY + 9, tileW - 24, 11, Font.boldSystemFont(7.8), THEME.textMuted, 'left');
  drawTextBox(
    dc,
    snap.sunrise + '  ·  ' + snap.sunset,
    24,
    tileY + 23,
    tileW - 20,
    15,
    Font.semiboldSystemFont(10.5),
    THEME.textPrimary,
    'left'
  );

  // Right Tile: Now / Friday Jumu'ah / Makruh
  const rtX = 12 + tileW + 12;
  drawRaisedCard(dc, rtX, tileY, tileW, tileH, 18);
  if (snap.activeProhibited) {
    drawDot(dc, rtX + 16, tileY + 14.5, 2.6, THEME.amber, true);
    drawTextBox(dc, 'PROHIBITED TIME', rtX + 24, tileY + 9, tileW - 32, 11, Font.boldSystemFont(7.8), THEME.amber, 'left');
    drawTextBox(
      dc,
      snap.activeProhibited.label + ' until ' + formatMinutes12h(snap.activeProhibited.end),
      rtX + 12,
      tileY + 23,
      tileW - 22,
      15,
      Font.semiboldSystemFont(10),
      THEME.textPrimary,
      'left'
    );
  } else {
    drawDot(dc, rtX + 15, tileY + 14.5, 2.6, THEME.emeraldMain, true);
    drawTextBox(
      dc,
      snap.isFriday ? "JUMU'AH TODAY" : 'CURRENT PRAYER',
      rtX + 23,
      tileY + 9,
      tileW - 31,
      11,
      Font.boldSystemFont(7.8),
      THEME.emeraldGlow,
      'left'
    );
    drawTextBox(
      dc,
      snap.isFriday ? "1:30 PM · Baitul Islam" : (snap.now ? snap.now.label + ' · ' + snap.now.display : '—'),
      rtX + 12,
      tileY + 23,
      tileW - 22,
      15,
      Font.semiboldSystemFont(10.5),
      THEME.textPrimary,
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
  try {
    const timetable = decodeEmbeddedTimetable();
    const now = new Date();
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

  if (typeof config !== 'undefined' && config.runsInWidget) {
    Script.setWidget(widget);
    Script.complete();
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
  Promise.resolve(presentPromise).finally(function () {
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
