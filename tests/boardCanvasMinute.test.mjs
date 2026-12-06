// Regression test for the Dec 2026 lag fix: the board countdown must
// NOT bump the texture version every second. The board shows the
// countdown at minute resolution ("Next: Fajr — 7h 47m"); the HUD
// (DOM) keeps the per-second clock. If the board version bumped every
// second, refreshBoardTexture() re-uploaded the strip and regenerated
// the whole 896x1200 mipmap pyramid every second — the per-second GPU
// stall behind the iPhone lag.
// Run: node tests/boardCanvasMinute.test.mjs
import { BoardCanvasRenderer } from '../src/scene/boardCanvas.js';

// --- Minimal DOM stubs: the renderer only needs a 2D canvas context
// --- whose methods are no-ops, and an Image that "loads" instantly.
function fakeCtx() {
  // Every method returns a universal stub (gradients need
  // addColorStop; measureText needs .width). Property writes are
  // accepted and ignored.
  const stub = { addColorStop() {}, width: 0 };
  const fn = () => stub;
  return new Proxy({}, {
    get: (t, p) => (p === 'measureText' ? () => ({ width: 0 }) : fn),
    set: () => true,
  });
}
function fakeCanvas() {
  return {
    width: 896, height: 1200,
    getContext: () => fakeCtx(),
    _boardRenderer: null,
  };
}
globalThis.document = {
  createElement: (tag) => (tag === 'canvas' ? fakeCanvas() : {}),
  fonts: undefined,
};
globalThis.Image = class {
  set src(v) { this._src = v; setTimeout(() => this.onload?.(), 0); }
  get src() { return this._src; }
};

let pass = 0, fail = 0;
function check(name, cond) {
  if (cond) { pass++; console.log('  ok -', name); }
  else { fail++; console.log('  FAIL -', name); }
}

// 1. Minute-text stripping (EN + Urdu share Latin digits + trailing " NNs").
check('strips seconds EN', BoardCanvasRenderer._minuteText('Next: Fajr — 7h 47m 09s') === 'Next: Fajr — 7h 47m');
check('strips seconds, no hours', BoardCanvasRenderer._minuteText('Next: Fajr — 05m 09s') === 'Next: Fajr — 05m');
check('leaves minute text alone', BoardCanvasRenderer._minuteText('Next: Fajr — 7h 47m') === 'Next: Fajr — 7h 47m');
check('leaves non-countdown text alone', BoardCanvasRenderer._minuteText('Fajr') === 'Fajr');
check('non-string passes through', BoardCanvasRenderer._minuteText(null) === null);

// 2. Version bumps: per-second ticks must NOT bump; a minute rollover must.
const r = new BoardCanvasRenderer(896, 1200, './images/flyer_template.webp');
r.templateLoaded = true; // skip template image in the band repaint
const state = {
  lang: 'en', mosqueName: 'Baitul Ghaffār', subtitle: 'Test',
  times: { fajr: '6:30 AM', zuhr: '2:00 PM', asr: 'Combined with Zuhr', maghrib: '4:55 PM', ishaa: '7:30 PM' },
  nextPrayerKey: 'fajr', currentPrayerKey: 'ishaa', changedPrayerKeys: [],
  tahajjudTime: '1:41 AM', fajrAstroTime: '6:11 AM', isTahajjudActive: true,
  sunrise: '7:35 AM', zenith: '12:08 PM', sunset: '4:40 PM',
  countdownText: 'Next: Fajr — 7h 47m 09s', minutesRemaining: 467, isFriday: false,
};
const v0 = r.version;
r.render(state);
check('full render bumps version once', r.version === v0 + 1);
const vFull = r.version;
// Same minute, seconds ticking: 09s -> 08s -> 07s must NOT bump.
r.render({ ...state, countdownText: 'Next: Fajr — 7h 47m 08s' });
r.render({ ...state, countdownText: 'Next: Fajr — 7h 47m 07s' });
r.render({ ...state, countdownText: 'Next: Fajr — 7h 47m 01s' });
check('three per-second ticks bump version 0 times', r.version === vFull);
// Minute rolls over: 47m -> 46m MUST bump (board stays correct).
r.render({ ...state, countdownText: 'Next: Fajr — 7h 46m 59s' });
check('minute rollover bumps version once', r.version === vFull + 1);
check('board shows minute text, no seconds', r._lastCountdownText === 'Next: Fajr — 7h 46m');

// 3. CORS-clean template (Dec 2026 frame fix): the board canvas is
// uploaded to WebGL, and Safari refuses texImage2D from a canvas
// tainted by a cross-origin image — the gold lattice/arch never
// appears. The template must be fetched with CORS.
check('template image is fetched CORS-clean', r.templateImg.crossOrigin === 'anonymous');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
