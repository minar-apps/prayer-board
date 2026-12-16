import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getSkyState } from '../src/engine/prayerMath.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('prayerMath: getSkyState handles midnight-wrapping Tahajjud window cleanly', () => {
  // Sunset 16:45 (1005), Fajr 06:00 (360) -> Tahajjud starts at ~01:35 (95)
  // Test late-night wrap case: suppose Tahajjud starts at 23:30 (1410) and Fajr at 03:30 (210)
  const lateBeforeMidnight = getSkyState(23 * 60 + 45, 5 * 60, 20 * 60, 23 * 60 + 30, 3 * 60 + 30);
  assert.equal(lateBeforeMidnight.isTahajjudActive, true);
  assert.equal(lateBeforeMidnight.phase, 'Tahajjud');

  const earlyAfterMidnight = getSkyState(1 * 60 + 15, 5 * 60, 20 * 60, 23 * 60 + 30, 3 * 60 + 30);
  assert.equal(earlyAfterMidnight.isTahajjudActive, true);
  assert.equal(earlyAfterMidnight.phase, 'Tahajjud');

  const midday = getSkyState(13 * 60, 5 * 60, 20 * 60, 23 * 60 + 30, 3 * 60 + 30);
  assert.equal(midday.isTahajjudActive, false);
  assert.equal(midday.phase, 'Daylight');
});

test('alarmManager: uses local YYYY-MM-DD dayKey instead of UTC toISOString()', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/engine/alarmManager.js'), 'utf8');
  assert.doesNotMatch(src, /nowDate\.toISOString\(\)\.slice\(0,\s*10\)/);
  assert.match(src, /nowDate\.getFullYear\(\)/);
  assert.match(src, /nowDate\.getMonth\(\)\s*\+\s*1/);
  assert.match(src, /nowDate\.getDate\(\)/);

});

test('Sanctuary Mode assets: Darood Sharif MP3 and 4 Western mosque renders exist', () => {
  const daroodPath = path.join(ROOT, 'public/audio/darood.mp3');
  assert.equal(fs.existsSync(daroodPath), true, 'public/audio/darood.mp3 must exist');
  const daroodSize = fs.statSync(daroodPath).size;
  assert.ok(daroodSize > 1_000_000, `darood.mp3 should be >1MB, got ${daroodSize}`);

  for (const phase of ['daylight', 'sunrise', 'sunset', 'night']) {
    const imgPath = path.join(ROOT, `public/images/mosque_${phase}.jpg`);
    assert.equal(fs.existsSync(imgPath), true, `mosque_${phase}.jpg must exist`);
    assert.ok(fs.statSync(imgPath).size > 50_000, `mosque_${phase}.jpg should be valid high-res JPG`);
  }
});

test('Calm Sanctuary Mode & phone-fit room layout wired in index.html, main.js, mosqueScene.js, style.css', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /id="btn-toggle-calm"/);
  assert.match(html, /id="calm-dock"/);
  assert.match(html, /id="calm-breath-ring"/);
  assert.match(html, /id="input-calm-audio"/);
  assert.match(html, /data-i18n="ramadan\.title"/);
  assert.match(html, /data-i18n="times\.importTitle"/);
  assert.match(html, /id="flat-board-view"/);
  assert.match(html, /id="btn-display-flat"/);
  assert.match(html, /id="btn-top-immersive"/);
  assert.match(html, /id="btn-top-flat"/);

  const mainJs = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
  assert.match(mainJs, /CalmManager/);
  assert.match(mainJs, /duckForAzan\(\)/);
  assert.match(mainJs, /restoreAfterAzan\(\)/);
  assert.match(mainJs, /fetchLiveWeather/);

  const sceneJs = fs.readFileSync(path.join(ROOT, 'src/scene/mosqueScene.js'), 'utf8');
  assert.match(sceneJs, /setCalmMode\(/);
  assert.match(sceneJs, /focusX\s*=\s*0\.49/);

  const css = fs.readFileSync(path.join(ROOT, 'src/style.css'), 'utf8');
  assert.doesNotMatch(css, /var\(--cream\)/);
  assert.doesNotMatch(css, /backdrop-filter:\s*blur/);
  assert.match(css, /prefers-reduced-motion/);
});
