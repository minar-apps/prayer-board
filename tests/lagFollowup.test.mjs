// Regression tests for the Dec 2026 lag follow-up (Musty: preview
// still "very very slow and laggy" on his iPhone after the first
// lag fix, and "same as before" — stale service-worker cache).
//
// These are source-level guards: they assert the fixes are present
// in the shipped code so a later edit cannot silently reintroduce
// the per-second style writes, the never-settling loop, the 3x
// phone backing store, or the cache-first service worker. Rendered
// frame measurements live in the merge report (Playwright, iPhone
// 390x844 DPR 3); run them after any scene change.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

let passed = 0;
let failed = 0;
function check(name, ok) {
  if (ok) { passed++; console.log(`  ok - ${name}`); }
  else { failed++; console.log(`  FAIL - ${name}`); }
}

// 1. Service worker: network-first for HTML/JS/CSS, version bumped.
const sw = read('public/sw.js');
check('SW cache is v4 (old v3 cache is deleted on activate)', /CACHE_NAME = 'prayer-board-v4'/.test(sw));
check('SW network-first for navigations', /request\.mode === 'navigate'/.test(sw) && /isNetworkFirst/.test(sw));
check('SW network-first for JS/CSS', /destination === 'script'/.test(sw) && /destination === 'style'/.test(sw));
check('SW falls back to cache only when the network fails', /\.catch\(\(\) => caches\.match\(event\.request\)\)/.test(sw));
check('SW deletes older caches on activate', /keys\.filter\(\(k\) => k !== CACHE_NAME\)/.test(sw));
const distSw = existsSync(join(root, 'dist/sw.js')) ? read('dist/sw.js') : '';
check('built dist/sw.js is v4', /prayer-board-v4/.test(distSw));

// 2. Lighting: change-only, quantized, zero-weight layers hidden.
const scene = read('src/scene/mosqueScene.js');
check('updateLighting quantizes weights to 1% steps', /Math\.round\(.*\* 100\) \/ 100/.test(scene));
check('updateLighting early-returns when nothing changed', /if \(\s*last &&\s*last\.night === qwNight/.test(scene));
check('zero-weight photo layers are display:none', /layer\.style\.display = w > 0 \? 'block' : 'none'/.test(scene));
check('lighting no longer writes opacities/filters every second unconditionally',
  !/this\.layers\.sunrise\.style\.opacity = String\(clamp\(wSunrise/.test(scene));

// 3. Loop: settles in 2s, freezes breathing while dragging, snaps pointer.
check('idle settle is 2s, not 6s', /performance\.now\(\) - this\._lastUserActivity > 2000/.test(scene));
check('breathing freezes while dragging', /!dragging && this\.motionEnabled \? Math\.sin\(t \* 0\.35\)/.test(scene));
check('pointer snaps to target while dragging (no 5%/frame lag)', /this\.pointer\.x = this\.pointer\.targetX/.test(scene));
check('pointermove only wakes the loop for a real drag/contact',
  /const activePointer = this\.isDragging \|\| e\.buttons !== 0/.test(scene));
check('transform write is skipped when quantized transform is unchanged',
  /if \(transform !== this\._lastTransform\)/.test(scene));

// 4. Backing store: phones run at 1.5x (Dec 2026 real-iPhone lag fix —
// the old 2x cap still composited too many pixels in a phone
// WebView; 1x was tried and visibly softened the Close-up board),
// desktops keep the 2x floor / 3x cap.
check('backing scale is 1.5x on phones', /if \(phone\) return 1\.5;/.test(scene));
check('backing scale keeps 2x floor / 3x cap on desktops', /Math\.min\(Math\.max\(dpr, 2\), 3\)/.test(scene));
check('all three warp paths use _backingScale()', (scene.match(/this\._backingScale\(\)/g) || []).length >= 3);

// 5. HUD: per-second tick only touches the DOM on change.
const main = read('src/main.js');
check('main.js has change-only HUD helper', /function setHudText\(el, key, value\)/.test(main));
check('SW registration checks for updates on load and on visible', /reg\.update\(\)/.test(main));

// 6. Frame fix (Dec 2026): a failed WebGL texture upload must fall
// back to the 2D warp instead of freezing the board / killing the loop.
check('board GL upload is guarded and falls back to 2D warp',
  /catch \(e\) \{[\s\S]*?_fallbackTo2DBoard\(\)/.test(scene) && /_fallbackTo2DBoard\(\) \{/.test(scene));

// 7. Phone calm mode (Dec 2026): breathing off by default on phones,
// remembered only when the user explicitly toggles it.
check('phones default to calm mode (no breathing)',
  /function isPhoneCalm\(\)/.test(main) && /motionEnabled: !isPhoneCalm\(\)/.test(main));
check('stored pre-change motion does not re-enable breathing on phones',
  /if \(!merged\.motionExplicit && isPhoneCalm\(\)\) merged\.motionEnabled = false/.test(main));
check('toggling motion marks the choice explicit',
  /appState\.motionExplicit = true/.test(main));

console.log(`\nlag follow-up tests: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
