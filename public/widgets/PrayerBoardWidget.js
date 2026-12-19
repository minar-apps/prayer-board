// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: moon;
//
// Prayer Board Widget for iPhone, iPad & Mac (via Scriptable)
// Official Baitul Islam / Vaughan 2026–2027 timetable
// Source: https://minar-apps.github.io/prayer-board/timetable.json
//
// Setup:
//   1. Install the free "Scriptable" app from the App Store.
//   2. Paste or save this file as "PrayerBoardWidget" in Scriptable (iCloud).
//   3. Add a Scriptable widget to your Home Screen, Lock Screen, or Mac Desktop
//      and choose "PrayerBoardWidget".
//   Optional parameter: type a custom title (e.g. "Baitul Ghaffar") to override
//   the default "Baitul Islam · Vaughan" label.

const TIMETABLE_URL = 'https://minar-apps.github.io/prayer-board/timetable.json';
const APP_URL = 'https://minar-apps.github.io/prayer-board/';
const CACHE_FILENAME = 'prayer-board-timetable-cache.json';
const DEFAULT_TITLE = 'Baitul Islam · Vaughan';
const DEFAULT_JUMUAH_MIN = 13 * 60 + 30;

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
  fajr: 'w/ Fjr',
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
    if (!p || p.minutes == null) continue; // combined prayers are not separate events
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
    slots: slots,
    prohibited: prohibited,
    activeProhibited: activeProhibited,
  };
}

// ---------------------------------------------------------------------------
// Scriptable I/O & UI Rendering
// ---------------------------------------------------------------------------

function getFileManager() {
  try {
    const icloud = FileManager.iCloud();
    // Touch documentsDirectory to verify iCloud access
    icloud.documentsDirectory();
    return icloud;
  } catch (e) {
    return FileManager.local();
  }
}

async function loadTimetable() {
  const fm = getFileManager();
  const cachePath = fm.joinPath(fm.documentsDirectory(), CACHE_FILENAME);

  try {
    const req = new Request(TIMETABLE_URL);
    req.timeoutInterval = 8;
    const data = await req.loadJSON();
    if (data && Array.isArray(data.entries) && data.entries.length > 0) {
      try {
        fm.writeString(cachePath, JSON.stringify(data));
      } catch (writeErr) {
        // Ignore cache write errors
      }
      return data;
    }
  } catch (fetchErr) {
    // Fall back to cached copy when offline
  }

  try {
    if (fm.fileExists(cachePath)) {
      if (fm.isFileStoredIniCloud && fm.isFileStoredIniCloud(cachePath) && !fm.isFileDownloaded(cachePath)) {
        await fm.downloadFileFromiCloud(cachePath);
      }
      const raw = fm.readString(cachePath);
      const cached = JSON.parse(raw);
      if (cached && Array.isArray(cached.entries) && cached.entries.length > 0) {
        return cached;
      }
    }
  } catch (cacheErr) {
    // Ignore cache read errors
  }

  return null;
}

function getPalette() {
  return {
    bgTop: Color.dynamic(new Color('#f7f4ec'), new Color('#062c33')),
    bgBottom: Color.dynamic(new Color('#edf2f0'), new Color('#041b20')),
    textPrimary: Color.dynamic(new Color('#062c33'), new Color('#ffffff')),
    textSecondary: Color.dynamic(new Color('#4b676b'), new Color('#9cc2c8')),
    textMuted: Color.dynamic(new Color('#6d8588'), new Color('#6f9aa1')),
    gold: Color.dynamic(new Color('#9a7218'), new Color('#e3b952')),
    goldBg: Color.dynamic(new Color('#e3b952', 0.2), new Color('#e3b952', 0.18)),
    goldBorder: Color.dynamic(new Color('#a67c1e', 0.55), new Color('#e3b952', 0.65)),
    nowGreen: Color.dynamic(new Color('#15803d'), new Color('#4ade80')),
    nowBg: Color.dynamic(new Color('#15803d', 0.1), new Color('#4ade80', 0.12)),
    nowBorder: Color.dynamic(new Color('#15803d', 0.35), new Color('#4ade80', 0.4)),
    cardBg: Color.dynamic(new Color('#dce6e3', 0.7), new Color('#143d45', 0.78)),
    amber: Color.dynamic(new Color('#b45309'), new Color('#fbbf24')),
    amberBg: Color.dynamic(new Color('#f59e0b', 0.18), new Color('#fbbf24', 0.18)),
    divider: Color.dynamic(new Color('#062c33', 0.12), new Color('#ffffff', 0.12)),
  };
}

function makeGradient(p) {
  const g = new LinearGradient();
  g.colors = [p.bgTop, p.bgBottom];
  g.locations = [0, 1];
  g.startPoint = new Point(0, 0);
  g.endPoint = new Point(1, 1);
  return g;
}

function addPill(parent, text, textColor, bgColor, fontSize) {
  const pill = parent.addStack();
  pill.backgroundColor = bgColor;
  pill.cornerRadius = 6;
  pill.setPadding(2, 6, 2, 6);
  pill.centerAlignContent();
  const label = pill.addText(text);
  label.font = Font.semiboldSystemFont(fontSize || 9);
  label.textColor = textColor;
  label.lineLimit = 1;
  return pill;
}

function buildErrorWidget(title) {
  const p = getPalette();
  const w = new ListWidget();
  w.backgroundGradient = makeGradient(p);
  w.setPadding(14, 16, 14, 16);
  w.url = APP_URL;

  const h = w.addText(title);
  h.font = Font.boldSystemFont(12);
  h.textColor = p.gold;
  w.addSpacer(6);

  const msg = w.addText('Prayer times unavailable.\nConnect once to cache the timetable.');
  msg.font = Font.mediumSystemFont(12);
  msg.textColor = p.textSecondary;
  return w;
}

function buildSmallWidget(snap, title) {
  const p = getPalette();
  const w = new ListWidget();
  w.backgroundGradient = makeGradient(p);
  w.setPadding(13, 14, 12, 14);
  w.url = APP_URL;

  const header = w.addStack();
  header.centerAlignContent();
  const shortTitle = title.split('·')[0].trim().toUpperCase();
  const titleEl = header.addText(shortTitle);
  titleEl.font = Font.boldSystemFont(9);
  titleEl.textColor = p.textSecondary;
  titleEl.lineLimit = 1;
  header.addSpacer();
  if (snap.activeProhibited) {
    addPill(header, 'MAKRUH', p.amber, p.amberBg, 7);
  } else if (snap.isFriday) {
    addPill(header, 'FRI', p.gold, p.goldBg, 7);
  }

  w.addSpacer(6);

  const nextEyebrow = w.addText('NEXT PRAYER');
  nextEyebrow.font = Font.boldSystemFont(9);
  nextEyebrow.textColor = p.gold;

  const nextName = w.addText(snap.next ? snap.next.label : '—');
  nextName.font = Font.boldSystemFont(21);
  nextName.textColor = p.textPrimary;
  nextName.minimumScaleFactor = 0.75;
  nextName.lineLimit = 1;

  const nextTime = w.addText(snap.next ? snap.next.display : '—');
  nextTime.font = Font.semiboldSystemFont(16);
  nextTime.textColor = p.gold;

  const cd = w.addText(snap.countdown);
  cd.font = Font.mediumSystemFont(11);
  cd.textColor = p.textSecondary;

  w.addSpacer();

  const sep = w.addStack();
  sep.backgroundColor = p.divider;
  sep.size = new Size(0, 1);
  w.addSpacer(5);

  const nowRow = w.addStack();
  nowRow.centerAlignContent();
  const dot = nowRow.addText('● ');
  dot.font = Font.systemFont(7);
  dot.textColor = p.nowGreen;
  const nowTxt = nowRow.addText(
    'Now: ' + (snap.now ? snap.now.label + ' ' + compactTime(snap.now.display) : '—')
  );
  nowTxt.font = Font.mediumSystemFont(9);
  nowTxt.textColor = p.textSecondary;
  nowTxt.lineLimit = 1;

  w.addSpacer(2);

  const sunTxt = w.addText('↑ ' + compactTime(snap.sunrise) + '   ↓ ' + compactTime(snap.sunset));
  sunTxt.font = Font.regularSystemFont(9);
  sunTxt.textColor = p.textMuted;
  sunTxt.lineLimit = 1;

  return w;
}

function buildMediumWidget(snap, title) {
  const p = getPalette();
  const w = new ListWidget();
  w.backgroundGradient = makeGradient(p);
  w.setPadding(12, 14, 11, 14);
  w.url = APP_URL;

  // Top header row
  const header = w.addStack();
  header.centerAlignContent();

  const leftCol = header.addStack();
  leftCol.layoutVertically();
  const titleRow = leftCol.addStack();
  titleRow.centerAlignContent();
  const titleEl = titleRow.addText(title);
  titleEl.font = Font.boldSystemFont(12);
  titleEl.textColor = p.textPrimary;
  titleEl.lineLimit = 1;

  if (snap.activeProhibited) {
    titleRow.addSpacer(6);
    addPill(titleRow, 'Prohibited', p.amber, p.amberBg, 8);
  } else if (snap.isFriday) {
    titleRow.addSpacer(6);
    addPill(titleRow, "JUMU'AH", p.gold, p.goldBg, 8);
  }

  const dateEl = leftCol.addText(snap.dateLabel);
  dateEl.font = Font.mediumSystemFont(10);
  dateEl.textColor = p.textSecondary;

  header.addSpacer();

  const nextBadge = header.addStack();
  nextBadge.backgroundColor = p.goldBg;
  nextBadge.borderColor = p.goldBorder;
  nextBadge.borderWidth = 1;
  nextBadge.cornerRadius = 8;
  nextBadge.setPadding(4, 8, 4, 8);
  nextBadge.centerAlignContent();
  const nextBadgeText = nextBadge.addText(
    'Next: ' + (snap.next ? snap.next.label + ' · ' + snap.countdown : '—')
  );
  nextBadgeText.font = Font.boldSystemFont(10);
  nextBadgeText.textColor = p.gold;
  nextBadgeText.lineLimit = 1;

  w.addSpacer(10);

  // 5-column prayer strip
  const row = w.addStack();
  row.spacing = 6;
  row.centerAlignContent();

  for (let i = 0; i < snap.slots.length; i++) {
    const s = snap.slots[i];
    const card = row.addStack();
    card.layoutVertically();
    card.setPadding(8, 3, 8, 3);
    card.cornerRadius = 11;
    card.centerAlignContent();

    if (s.isNext) {
      card.backgroundColor = p.goldBg;
      card.borderColor = p.goldBorder;
      card.borderWidth = 1.25;
    } else if (s.isNow) {
      card.backgroundColor = p.nowBg;
      card.borderColor = p.nowBorder;
      card.borderWidth = 1;
    } else {
      card.backgroundColor = p.cardBg;
    }

    const nameRow = card.addStack();
    nameRow.centerAlignContent();
    nameRow.addSpacer();
    if (s.isNow) {
      const dot = nameRow.addText('● ');
      dot.font = Font.systemFont(6);
      dot.textColor = p.nowGreen;
    }
    const nameEl = nameRow.addText(s.label);
    nameEl.font = s.isNext ? Font.boldSystemFont(10) : Font.semiboldSystemFont(10);
    nameEl.textColor = s.isNext ? p.gold : p.textSecondary;
    nameEl.lineLimit = 1;
    nameEl.minimumScaleFactor = 0.7;
    nameRow.addSpacer();

    card.addSpacer(4);

    const timeRow = card.addStack();
    timeRow.centerAlignContent();
    timeRow.addSpacer();
    const timeEl = timeRow.addText(s.shortTime);
    timeEl.font = s.isCombined ? Font.mediumSystemFont(10) : Font.boldSystemFont(12);
    timeEl.textColor = s.isNext ? p.textPrimary : s.isCombined ? p.textMuted : p.textPrimary;
    timeEl.lineLimit = 1;
    timeEl.minimumScaleFactor = 0.7;
    timeRow.addSpacer();
  }

  w.addSpacer(9);

  // Footer
  const footer = w.addStack();
  footer.centerAlignContent();
  const sunEl = footer.addText('Sunrise ' + snap.sunrise + '   ·   Sunset ' + snap.sunset);
  sunEl.font = Font.mediumSystemFont(10);
  sunEl.textColor = p.textMuted;
  sunEl.lineLimit = 1;
  footer.addSpacer();
  const nowEl = footer.addText(
    'Now: ' + (snap.now ? snap.now.label : '—')
  );
  nowEl.font = Font.mediumSystemFont(10);
  nowEl.textColor = p.nowGreen;
  nowEl.lineLimit = 1;

  return w;
}

function buildLargeWidget(snap, title) {
  const p = getPalette();
  const w = new ListWidget();
  w.backgroundGradient = makeGradient(p);
  w.setPadding(16, 16, 14, 16);
  w.url = APP_URL;

  // Header
  const header = w.addStack();
  header.centerAlignContent();
  const left = header.addStack();
  left.layoutVertically();
  const titleEl = left.addText(title);
  titleEl.font = Font.boldSystemFont(14);
  titleEl.textColor = p.textPrimary;
  const dateEl = left.addText(snap.dateLabel + (snap.isFriday ? " · Jumu'ah Mubarak" : ''));
  dateEl.font = Font.mediumSystemFont(11);
  dateEl.textColor = p.textSecondary;
  header.addSpacer();
  if (snap.activeProhibited) {
    addPill(header, 'Prohibited: ' + snap.activeProhibited.label, p.amber, p.amberBg, 9);
  } else if (snap.isFriday) {
    addPill(header, "JUMU'AH", p.gold, p.goldBg, 9);
  }

  w.addSpacer(10);

  // Hero Now/Next card
  const hero = w.addStack();
  hero.backgroundColor = p.goldBg;
  hero.borderColor = p.goldBorder;
  hero.borderWidth = 1;
  hero.cornerRadius = 14;
  hero.setPadding(11, 14, 11, 14);
  hero.centerAlignContent();

  const heroLeft = hero.addStack();
  heroLeft.layoutVertically();
  const nextLabel = heroLeft.addText('NEXT PRAYER');
  nextLabel.font = Font.boldSystemFont(9);
  nextLabel.textColor = p.gold;
  const nextVal = heroLeft.addText(
    snap.next ? snap.next.label + ' · ' + snap.next.display : '—'
  );
  nextVal.font = Font.boldSystemFont(19);
  nextVal.textColor = p.textPrimary;
  nextVal.minimumScaleFactor = 0.8;
  nextVal.lineLimit = 1;

  hero.addSpacer();

  const heroRight = hero.addStack();
  heroRight.layoutVertically();
  const cdEl = heroRight.addText(snap.countdown);
  cdEl.font = Font.boldSystemFont(14);
  cdEl.textColor = p.gold;
  cdEl.rightAlignText();
  const nowSub = heroRight.addText(
    'Now: ' + (snap.now ? snap.now.label : '—')
  );
  nowSub.font = Font.mediumSystemFont(10);
  nowSub.textColor = p.nowGreen;
  nowSub.rightAlignText();

  w.addSpacer(10);

  // Full 5-prayer rows
  for (let i = 0; i < snap.slots.length; i++) {
    const s = snap.slots[i];
    const row = w.addStack();
    row.setPadding(7, 12, 7, 12);
    row.cornerRadius = 10;
    row.centerAlignContent();

    if (s.isNext) {
      row.backgroundColor = p.goldBg;
      row.borderColor = p.goldBorder;
      row.borderWidth = 1;
    } else if (s.isNow) {
      row.backgroundColor = p.nowBg;
      row.borderColor = p.nowBorder;
      row.borderWidth = 1;
    } else {
      row.backgroundColor = p.cardBg;
    }

    if (s.isNow) {
      const dot = row.addText('● ');
      dot.font = Font.systemFont(8);
      dot.textColor = p.nowGreen;
    }
    const nameEl = row.addText(s.label);
    nameEl.font = s.isNext || s.isNow ? Font.boldSystemFont(13) : Font.mediumSystemFont(13);
    nameEl.textColor = s.isNext ? p.gold : p.textPrimary;

    row.addSpacer();

    if (s.isNext) {
      addPill(row, 'NEXT', p.gold, p.goldBg, 8);
      row.addSpacer(6);
    } else if (s.isNow) {
      addPill(row, 'NOW', p.nowGreen, p.nowBg, 8);
      row.addSpacer(6);
    }

    const timeEl = row.addText(s.fullTime);
    timeEl.font = s.isCombined ? Font.mediumSystemFont(11) : Font.semiboldSystemFont(13);
    timeEl.textColor = s.isCombined ? p.textMuted : p.textPrimary;
    timeEl.lineLimit = 1;
    timeEl.minimumScaleFactor = 0.8;

    if (i < snap.slots.length - 1) w.addSpacer(5);
  }

  w.addSpacer();

  // Footer with Sunrise / Sunset / Prohibited windows
  const sunRow = w.addStack();
  sunRow.centerAlignContent();
  const sunText = sunRow.addText('Sunrise: ' + snap.sunrise + '   ·   Sunset: ' + snap.sunset);
  sunText.font = Font.mediumSystemFont(11);
  sunText.textColor = p.textSecondary;
  sunRow.addSpacer();
  if (snap.isFriday) {
    const jNote = sunRow.addText("Jumu'ah 1:30 PM");
    jNote.font = Font.semiboldSystemFont(10);
    jNote.textColor = p.gold;
  }

  if (snap.prohibited && snap.prohibited.length > 0) {
    w.addSpacer(3);
    const parts = snap.prohibited.map(function (pw) {
      return pw.label + ' ' + formatMinutes12h(pw.start) + '–' + formatMinutes12h(pw.end);
    });
    const pText = w.addText('Prohibited: ' + parts.join('  ·  '));
    pText.font = Font.regularSystemFont(9);
    pText.textColor = p.textMuted;
    pText.lineLimit = 1;
    pText.minimumScaleFactor = 0.7;
  }

  return w;
}

function buildAccessoryRectangular(snap) {
  const w = new ListWidget();
  w.url = APP_URL;
  const header = w.addText('NEXT PRAYER · ' + (snap.isFriday ? "JUMU'AH" : 'PRAYER BOARD'));
  header.font = Font.boldSystemFont(9);
  header.textOpacity = 0.75;
  header.lineLimit = 1;
  const main = w.addText(
    snap.next ? snap.next.label + '  ' + snap.next.display : 'Unavailable'
  );
  main.font = Font.boldSystemFont(15);
  main.lineLimit = 1;
  const sub = w.addText(
    snap.countdown + ' · Now: ' + (snap.now ? snap.now.label : '—')
  );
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
  const txt = snap.next
    ? 'Next: ' + snap.next.label + ' ' + snap.next.display + ' (' + snap.countdown + ')'
    : 'Prayer Board';
  w.addText(txt);
  return w;
}

async function run() {
  const paramTitle =
    typeof args !== 'undefined' && args.widgetParameter
      ? String(args.widgetParameter).trim()
      : '';
  const title = paramTitle || DEFAULT_TITLE;
  const family =
    typeof config !== 'undefined' && config.widgetFamily
      ? config.widgetFamily
      : 'medium';

  const timetable = await loadTimetable();
  const now = new Date();
  const snap = timetable ? computeSnapshot(timetable, now) : null;

  let widget;
  if (!snap) {
    widget = buildErrorWidget(title);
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

  // Refresh at the next prayer or in 15 minutes, whichever is sooner
  const fifteenMinMs = now.getTime() + 15 * 60 * 1000;
  const nextRefreshMs =
    snap && snap.next
      ? Math.min(snap.next.timestamp.getTime(), fifteenMinMs)
      : fifteenMinMs;
  widget.refreshAfterDate = new Date(nextRefreshMs);

  if (typeof config !== 'undefined' && config.runsInWidget) {
    Script.setWidget(widget);
  } else if (family === 'small') {
    await widget.presentSmall();
  } else if (family === 'large') {
    await widget.presentLarge();
  } else {
    await widget.presentMedium();
  }
  Script.complete();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    TIMETABLE_URL,
    APP_URL,
    DEFAULT_TITLE,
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
} else if (typeof Script !== 'undefined') {
  run();
}
