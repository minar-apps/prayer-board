import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const publicTimetablePath = join(root, 'public/timetable.json');
const androidTimetablePath = join(root, 'android/app/src/main/assets/timetable.json');
const widgetScriptPath = join(root, 'public/widgets/PrayerBoardWidget.js');
const hubHtmlPath = join(root, 'public/widgets/index.html');

function loadWidgetModule() {
  const code = readFileSync(widgetScriptPath, 'utf8');
  const mod = { exports: {} };
  const sandbox = {
    module: mod,
    exports: mod.exports,
    console,
    Date,
    Math,
    Number,
    String,
    Array,
    Object,
    JSON,
  };
  vm.runInNewContext(code, sandbox, { filename: widgetScriptPath });
  return mod.exports;
}

test('public/timetable.json matches Android asset and includes 2026 & 2027', () => {
  assert.ok(existsSync(publicTimetablePath), 'public/timetable.json missing');
  assert.ok(existsSync(androidTimetablePath), 'android timetable.json missing');

  const pubRaw = readFileSync(publicTimetablePath, 'utf8');
  const andRaw = readFileSync(androidTimetablePath, 'utf8');
  assert.equal(pubRaw, andRaw, 'public and android timetable.json must be identical');

  const parsed = JSON.parse(pubRaw);
  assert.ok(parsed.yearsIncluded.includes(2026), 'missing 2026');
  assert.ok(parsed.yearsIncluded.includes(2027), 'missing 2027');
  assert.ok(parsed.entries.length >= 90, `expected >= 90 entries, got ${parsed.entries.length}`);
});

test('PrayerBoardWidget.js passes syntax check and hub page exists', () => {
  execFileSync(process.execPath, ['--check', widgetScriptPath]);
  assert.ok(existsSync(hubHtmlPath), 'public/widgets/index.html missing');
});

test('active entry lookup respects full YYYY-MM-DD for 2026 and 2027', () => {
  const w = loadWidgetModule();
  const tt = JSON.parse(readFileSync(publicTimetablePath, 'utf8'));

  const e2026 = w.getActiveEntry(tt, new Date(2026, 0, 10)); // Jan 10, 2026
  assert.equal(e2026.year, 2026);
  assert.ok(e2026.date <= '2026-01-10');

  const e2027 = w.getActiveEntry(tt, new Date(2027, 0, 10)); // Jan 10, 2027
  assert.equal(e2027.year, 2027);
  assert.ok(e2027.date <= '2027-01-10');
});

test('Friday replaces Zuhr with Jumuah at 1:30 PM', () => {
  const w = loadWidgetModule();
  const tt = JSON.parse(readFileSync(publicTimetablePath, 'utf8'));

  // 2026-12-18 is a Friday
  const friday = new Date(2026, 11, 18, 12, 0, 0);
  assert.equal(friday.getDay(), 5);
  const events = w.getEventsForDay(tt, friday);
  const jumuah = events.find((e) => e.key === 'jumuah');
  const zuhr = events.find((e) => e.key === 'zuhr');
  assert.ok(jumuah, 'expected jumuah event on Friday');
  assert.equal(zuhr, undefined, 'zuhr should be replaced by jumuah on Friday');
  assert.equal(jumuah.minutes, 13 * 60 + 30);
  assert.equal(jumuah.display, '1:30 PM');

  // 2026-12-19 is a Saturday
  const saturday = new Date(2026, 11, 19, 12, 0, 0);
  const satSnap = w.computeSnapshot(tt, saturday);
  assert.equal(satSnap.isFriday, false);
  assert.ok(satSnap.slots.some((s) => s.key === 'zuhr'));
});

test('combined prayers are skipped as separate Now/Next countdown targets', () => {
  const w = loadWidgetModule();
  const tt = JSON.parse(readFileSync(publicTimetablePath, 'utf8'));

  // 2026-01-02 has 'Asr "Combined with Zuhr"
  const jan2 = new Date(2026, 0, 2, 14, 30, 0);
  const events = w.getEventsForDay(tt, jan2);
  assert.equal(events.find((e) => e.key === 'asr'), undefined, 'combined Asr must not be a separate event');

  const snap = w.computeSnapshot(tt, jan2);
  const asrSlot = snap.slots.find((s) => s.slotKey === 'asr');
  assert.equal(asrSlot.isCombined, true);
  assert.equal(asrSlot.shortTime, 'w/ Zuhr');
  assert.equal(snap.next.key, 'maghrib');
});

test('prohibited window detection triggers for sunrise, zawal, and sunset only', () => {
  const w = loadWidgetModule();
  const entry = {
    sunrise: { minutes: 7 * 60 },   // 420
    sunset: { minutes: 17 * 60 },   // 1020 -> solarNoon = 720 (12:00 PM)
  };

  assert.equal(w.getActiveProhibitedWindow(entry, new Date(2026, 5, 1, 7, 5))?.key, 'sunrise');
  assert.equal(w.getActiveProhibitedWindow(entry, new Date(2026, 5, 1, 11, 55))?.key, 'zawal');
  assert.equal(w.getActiveProhibitedWindow(entry, new Date(2026, 5, 1, 16, 55))?.key, 'sunset');
  assert.equal(w.getActiveProhibitedWindow(entry, new Date(2026, 5, 1, 10, 0)), null);
  assert.equal(w.getActiveProhibitedWindow(entry, new Date(2026, 5, 1, 15, 0)), null);
});

test('formatCountdown handles hours, minutes, and zero/negative', () => {
  const w = loadWidgetModule();
  assert.equal(w.formatCountdown((83 * 60 + 5) * 1000), 'in 1h 23m');
  assert.equal(w.formatCountdown(12 * 60 * 1000), 'in 12m');
  assert.equal(w.formatCountdown(0), 'now');
  assert.equal(w.formatCountdown(-5000), 'now');
});

test('embedded timetable matches public/timetable.json exactly', () => {
  const w = loadWidgetModule();
  const tt = JSON.parse(readFileSync(publicTimetablePath, 'utf8'));
  const embedded = w.decodeEmbeddedTimetable();

  assert.equal(embedded.jumuahMinutes, tt.jumuahMinutes);
  assert.equal(embedded.entries.length, tt.entries.length);

  for (let i = 0; i < tt.entries.length; i++) {
    const exp = tt.entries[i];
    const act = embedded.entries[i];
    assert.equal(act.date, exp.date, `date mismatch at ${i}`);
    assert.equal(act.year, exp.year, `year mismatch at ${exp.date}`);
    assert.equal(act.sunrise.minutes, exp.sunrise.minutes, `sunrise mismatch at ${exp.date}`);
    assert.equal(act.sunset.minutes, exp.sunset.minutes, `sunset mismatch at ${exp.date}`);
    for (const k of ['fajr', 'zuhr', 'asr', 'maghrib', 'ishaa']) {
      assert.equal(act.prayers[k].minutes, exp.prayers[k].minutes, `${k} minutes mismatch at ${exp.date}`);
      assert.equal(act.prayers[k].combinedWith, exp.prayers[k].combinedWith, `${k} combinedWith mismatch at ${exp.date}`);
    }
  }
});

test('PrayerBoardWidget.js has no blocking network or iCloud calls', () => {
  const src = readFileSync(widgetScriptPath, 'utf8');
  assert.equal(src.includes('FileManager.iCloud'), false, 'must not call FileManager.iCloud');
  assert.equal(src.includes('loadJSON'), false, 'must not call blocking loadJSON');
  assert.ok(
    src.indexOf("typeof Script !== 'undefined'") < src.indexOf("typeof module !== 'undefined'"),
    'Script check must run before module.exports check (Scriptable defines module.exports globally)'
  );
});

function makeScriptableMocks(configObj) {
  const calls = {
    setWidget: 0,
    complete: 0,
    presentSmall: 0,
    presentMedium: 0,
    presentLarge: 0,
    drawText: 0,
    getImage: 0,
  };
  function makeStack() {
    return {
      layoutVertically() {},
      setPadding() {},
      centerAlignContent() {},
      addSpacer() {},
      addStack() { return makeStack(); },
      addText() { return { centerAlignText() {}, rightAlignText() {} }; },
    };
  }
  class MockListWidget {
    constructor() { Object.assign(this, makeStack()); }
    async presentSmall() { calls.presentSmall += 1; }
    async presentMedium() { calls.presentMedium += 1; }
    async presentLarge() { calls.presentLarge += 1; }
  }
  class MockColor {
    constructor(hex, alpha) { this.hex = hex; this.alpha = alpha; }
    static dynamic(l, d) { return { l, d }; }
  }
  class MockFont {
    static boldSystemFont(s) { return { b: s }; }
    static semiboldSystemFont(s) { return { sb: s }; }
    static mediumSystemFont(s) { return { m: s }; }
    static regularSystemFont(s) { return { r: s }; }
    static systemFont(s) { return { s }; }
  }
  class MockPath {
    addRoundedRect(rect, rx, ry) { this.r = { rect, rx, ry }; }
    move() {}
    addLine() {}
  }
  class MockDrawContext {
    setFillColor() {}
    setStrokeColor() {}
    setLineWidth() {}
    fillRect() {}
    fillEllipse() {}
    strokeEllipse() {}
    addPath() {}
    fillPath() {}
    strokePath() {}
    setFont() {}
    setTextColor() {}
    setTextAlignedLeft() {}
    setTextAlignedCenter() {}
    setTextAlignedRight() {}
    drawTextInRect() { calls.drawText += 1; }
    getImage() { calls.getImage += 1; return { mockImage: true }; }
  }
  const sandbox = {
    // Crucially define module.exports just like Scriptable does!
    module: { exports: {} },
    exports: {},
    console,
    Date,
    Math,
    Number,
    String,
    Array,
    Object,
    JSON,
    args: { widgetParameter: '' },
    config: configObj,
    Script: {
      setWidget() { calls.setWidget += 1; },
      complete() { calls.complete += 1; },
    },
    ListWidget: MockListWidget,
    Color: MockColor,
    Font: MockFont,
    DrawContext: MockDrawContext,
    Path: MockPath,
    Rect: class { constructor(x, y, w, h) { this.x = x; this.y = y; this.w = w; this.h = h; } },
    LinearGradient: class {},
    Point: class { constructor(x, y) { this.x = x; this.y = y; } },
    Size: class { constructor(w, h) { this.w = w; this.h = h; } },
  };
  return { sandbox, calls };
}

test('computeSnapshot exposes clamped progress in [0, 1]', () => {
  const w = loadWidgetModule();
  const tt = JSON.parse(readFileSync(publicTimetablePath, 'utf8'));
  const snap = w.computeSnapshot(tt, new Date(2026, 11, 18, 16, 0, 0));
  assert.equal(typeof snap.progress, 'number');
  assert.ok(snap.progress >= 0 && snap.progress <= 1, `progress out of range: ${snap.progress}`);
});

test('renders small, medium, and large 3D DrawContext widgets in Scriptable mode', () => {
  const code = readFileSync(widgetScriptPath, 'utf8');
  for (const family of ['small', 'medium', 'large']) {
    const { sandbox, calls } = makeScriptableMocks({ runsInWidget: true, widgetFamily: family });
    vm.runInNewContext(code, sandbox, { filename: widgetScriptPath });
    assert.equal(calls.getImage, 1, `${family}: DrawContext.getImage must be called once`);
    assert.ok(calls.drawText >= 5, `${family}: expected text to be drawn`);
    assert.equal(calls.setWidget, 1, `${family}: Script.setWidget must be called once`);
    assert.equal(calls.complete, 1, `${family}: Script.complete must be called once`);
  }
});

test('runs Play-preview mode and awaits presentMedium before Script.complete', async () => {
  const code = readFileSync(widgetScriptPath, 'utf8');
  const { sandbox, calls } = makeScriptableMocks({ runsInWidget: false });
  vm.runInNewContext(code, sandbox, { filename: widgetScriptPath });
  await new Promise((r) => setImmediate(r));
  assert.equal(calls.getImage, 1, 'preview must render DrawContext image');
  assert.equal(calls.presentMedium, 1, 'presentMedium must be called in app preview');
  assert.equal(calls.complete, 1, 'Script.complete must be called after presentMedium');
});

test('schedulePrayerNotifications replaces old prayer-board alerts and schedules upcoming prayers', async () => {
  const code = readFileSync(widgetScriptPath, 'utf8');
  const removed = [];
  const scheduled = [];

  class MockNotification {
    constructor() {
      this.identifier = '';
      this.title = '';
      this.body = '';
      this.sound = '';
      this.openURL = '';
      this.triggerDate = null;
    }
    setTriggerDate(d) { this.triggerDate = d; }
    async schedule() { scheduled.push(this); }
    static async allPending() {
      return [
        { identifier: 'prayer-board-2026-12-18-fajr', async remove() { removed.push(this.identifier); } },
        { identifier: 'other-app-alert', async remove() { removed.push(this.identifier); } },
      ];
    }
  }

  const mod = { exports: {} };
  const sandbox = {
    module: mod,
    exports: mod.exports,
    Notification: MockNotification,
    console,
    Date,
    Math,
    Number,
    String,
    Array,
    Object,
    JSON,
    Promise,
  };
  vm.runInNewContext(code, sandbox, { filename: widgetScriptPath });

  const w = mod.exports;
  const tt = JSON.parse(readFileSync(publicTimetablePath, 'utf8'));
  // Dec 18, 2026 at 12:00 PM (Friday): Jumu'ah, Asr, Maghrib, Ishaa + Dec 19 Fajr
  const noon = new Date(2026, 11, 18, 12, 0, 0);
  const count = await w.schedulePrayerNotifications(tt, noon);

  assert.deepEqual(removed, ['prayer-board-2026-12-18-fajr'], 'must only remove old prayer-board notifications');
  assert.ok(count >= 4, `expected at least 4 upcoming notifications, got ${count}`);
  assert.equal(scheduled.length, count);
  assert.ok(scheduled.every((n) => n.identifier.startsWith('prayer-board-')));
  assert.ok(scheduled.every((n) => n.triggerDate.getTime() > noon.getTime()));
});
