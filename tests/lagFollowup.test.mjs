// Regression tests for the Dec 2026 lag follow-up (Musty: preview
// still "very very slow and laggy" on his iPhone after the first
// lag fix, and "same as before" — stale service-worker cache).
//
// These are source-level guards: they assert the fixes are present
// in the shipped code so a later edit cannot silently reintroduce
// the cache-first service worker. QUALITY FIRST (Dec 2026, Musty):
// the loop-settle, transform quantization, drag snap and 1.5x phone
// backing cap that were added for lag were REVERTED — they froze
// the sway/shimmer and softened the board. This file now guards the
// QUALITY-FIRST state instead. Rendered measurements live in the
// merge report (Playwright, iPhone 390x844 DPR 3).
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

// 3. Loop (QUALITY FIRST, Dec 2026): continuous breathing, no idle
// settle, no quantized transform writes, original 0.05 pointer ease.
check('no idle settle — loop never stops while visible', !/_lastUserActivity > 2000/.test(scene) && !/this\._loopIdle = true/.test(scene));
check('breathing runs even while dragging (original)', /const breatheRotY = this\.motionEnabled \? Math\.sin\(t \* 0\.35\)/.test(scene));
check('pointer eases 0.05/frame (original, no drag snap)', /this\.pointer\.x \+= \(this\.pointer\.targetX - this\.pointer\.x\) \* 0\.05/.test(scene));
check('transform is written unquantized every frame', /this\.stage\.style\.transform = `translate3d\(\$\{tx\.toFixed\(2\)/.test(scene));
check('no quantized-transform skip', !/if \(transform !== this\._lastTransform\)/.test(scene));
check('strip upload regenerates mipmaps (Room-view crispness)', /texSubImage2D\([\s\S]*?generateMipmap/.test(scene));

// 4. Backing store (QUALITY FIRST, Dec 2026): original [2, 3] clamp
// on every device — an iPhone gets 3x. The 1.5x phone cap softened
// the board and the gold lattice and was reverted.
check('backing scale is the original [2, 3] clamp, no phone cap', /return Math\.min\(Math\.max\(dpr, 2\), 3\);/.test(scene) && !/return 1\.5/.test(scene));
check('all three warp paths use _backingScale()', (scene.match(/this\._backingScale\(\)/g) || []).length >= 3);

// 5. HUD: per-second tick only touches the DOM on change.
const main = read('src/main.js');
check('main.js has change-only HUD helper', /function setHudText\(el, key, value\)/.test(main));
check('SW registration checks for updates on load and on visible', /reg\.update\(\)/.test(main));

// 6. Frame fix (Dec 2026): a failed WebGL texture upload must fall
// back to the 2D warp instead of freezing the board / killing the loop.
check('board GL upload is guarded and falls back to 2D warp',
  /catch \(e\) \{[\s\S]*?_fallbackTo2DBoard\(\)/.test(scene) && /_fallbackTo2DBoard\(\) \{/.test(scene));

// 7. Motion (QUALITY FIRST, Dec 2026): breathing ON by default on
// every device; the phone calm mode is gone, and a stored
// motionEnabled:false from the calm-mode previews (no explicit
// toggle) is migrated back to on.
check('no phone calm mode', !/function isPhoneCalm\(\)/.test(main));
check('motion defaults to on', /motionEnabled: true,/.test(main));
check('stored calm-mode false is migrated back to on',
  /if \(!parsed\.motionExplicit\) merged\.motionEnabled = true/.test(main));
// 8. Assets (QUALITY FIRST, Dec 2026): original JPGs, not WebP —
// the 55KB WebP room photos and 232KB WebP template were softer
// than the 550KB / 819KB JPGs Musty liked.
check('room photos are JPG (original)', /mosque_night\.jpg/.test(scene) && /mosque_sunset\.jpg/.test(scene));
const board = read('src/scene/boardCanvas.js');
check('board template is JPG (original)', /flyer_template\.jpg/.test(board));
check('template is fetched CORS-clean (frame fix, kept)', /templateImg\.crossOrigin = 'anonymous'/.test(board));

console.log(`\nlag follow-up tests: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
