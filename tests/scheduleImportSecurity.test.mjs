import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { validateScheduleJson, validateScheduleRow } from '../src/engine/scheduleValidator.js';
import { TARBIYAT_2026_SCHEDULE } from '../src/data/schedule2026.js';
import { TARBIYAT_2027_SCHEDULE } from '../src/data/schedule2027.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

const VALID_ROW = {
  date: '2027-01-01',
  label: 'Jan 1',
  fajr: '6:45 AM',
  sunrise: '7:52 AM',
  zuhr: '2:00 PM',
  asr: 'Combined with Zuhr',
  sunset: '4:52 PM',
  maghrib: '5:10 PM',
  ishaa: '7:30 PM'
};

describe('P0-1: schedule JSON strict validation', () => {
  it('accepts official 2026 and 2027 schedules', () => {
    const r2026 = validateScheduleJson(TARBIYAT_2026_SCHEDULE);
    assert.equal(r2026.ok, true, r2026.error);
    assert.equal(r2026.rows.length, TARBIYAT_2026_SCHEDULE.length);

    const r2027 = validateScheduleJson(TARBIYAT_2027_SCHEDULE);
    assert.equal(r2027.ok, true, r2027.error);
    assert.equal(r2027.rows.length, TARBIYAT_2027_SCHEDULE.length);
  });

  it('derives label safely when omitted and preserves combined strings', () => {
    const row = { ...VALID_ROW, ishaa: 'Combined with Maghrib' };
    delete row.label;
    const res = validateScheduleRow(row, 0);
    assert.equal(res.ok, true);
    assert.equal(res.row.label, 'Jan 1');
    assert.equal(res.row.asr, 'Combined with Zuhr');
    assert.equal(res.row.ishaa, 'Combined with Maghrib');
  });

  it('rejects non-arrays and empty arrays', () => {
    assert.equal(validateScheduleJson(null).ok, false);
    assert.equal(validateScheduleJson({}).ok, false);
    assert.equal(validateScheduleJson([]).ok, false);
  });

  it('validates EVERY row, not just row 0', () => {
    const res = validateScheduleJson([
      VALID_ROW,
      { ...VALID_ROW, date: '2027-02-31' } // non-existent calendar date
    ]);
    assert.equal(res.ok, false);
    assert.match(res.error, /Row 2/);
  });

  it('rejects missing required prayer fields on later rows', () => {
    const bad = { ...VALID_ROW, date: '2027-01-08' };
    delete bad.maghrib;
    const res = validateScheduleJson([VALID_ROW, bad]);
    assert.equal(res.ok, false);
    assert.match(res.error, /Row 2.*maghrib/i);
  });

  it('rejects invalid time formats', () => {
    const badTimes = ['25:00 PM', '13:00 AM', '6:60 AM', 'not-a-time', ''];
    for (const fajr of badTimes) {
      const res = validateScheduleJson([{ ...VALID_ROW, fajr }]);
      assert.equal(res.ok, false, `Expected "${fajr}" to be rejected`);
    }
  });

  it('rejects HTML/script XSS payloads in label and prayer fields', () => {
    const payloads = [
      { label: '<img src=x onerror=alert(1)>' },
      { label: 'Jan 1<script>alert(1)</script>' },
      { fajr: '6:45 AM<script>alert(1)</script>' },
      { zuhr: '<svg onload=alert(1)>' },
      { asr: 'Combined with Zuhr<img src=x onerror=alert(1)>' },
      { maghrib: '5:10 PM" onmouseover="alert(1)' },
      { ishaa: 'Combined with Maghrib<script>alert(1)</script>' }
    ];
    for (const override of payloads) {
      const res = validateScheduleJson([VALID_ROW, { ...VALID_ROW, date: '2027-01-08', ...override }]);
      assert.equal(res.ok, false, `Expected payload ${JSON.stringify(override)} to be rejected`);
    }
  });

  it('renders schedule table cells with DOM nodes/textContent, never innerHTML', () => {
    const main = read('src/main.js');
    const fnMatch = main.match(/function renderScheduleTableList\(\)\s*\{[\s\S]*?\n\}/);
    assert.ok(fnMatch, 'renderScheduleTableList() should exist in src/main.js');
    const body = fnMatch[0];
    assert.equal(body.includes('innerHTML'), false, 'renderScheduleTableList() must not use innerHTML');
    assert.ok(body.includes('textContent'), 'renderScheduleTableList() should set cell text via textContent');
  });
});

describe('P0-2 & P0-3: Android manifest and receiver hardening', () => {
  it('isolates BOOT_COMPLETED in BootCompletedReceiver and keeps WidgetUpdateReceiver non-exported', () => {
    const manifest = read('android/app/src/main/AndroidManifest.xml');
    const bootBlock = manifest.match(/<receiver\b(?:(?!<\/receiver>)[\s\S])*?\.widget\.BootCompletedReceiver[\s\S]*?<\/receiver>/);
    assert.ok(bootBlock, 'BootCompletedReceiver block must exist in AndroidManifest.xml');
    assert.ok(bootBlock[0].includes('android:exported="true"'), 'BootCompletedReceiver must be exported for system BOOT_COMPLETED');
    assert.ok(bootBlock[0].includes('android.intent.action.BOOT_COMPLETED'), 'BootCompletedReceiver must handle BOOT_COMPLETED');
    assert.equal(bootBlock[0].includes('UPDATE_WIDGET'), false, 'BootCompletedReceiver must not expose UPDATE_WIDGET');

    const widgetBlock = manifest.match(/<receiver\b(?:(?!<\/receiver>)[\s\S])*?\.widget\.WidgetUpdateReceiver[\s\S]*?<\/receiver>/);
    assert.ok(widgetBlock, 'WidgetUpdateReceiver block must exist in AndroidManifest.xml');
    assert.ok(widgetBlock[0].includes('android:exported="false"'), 'WidgetUpdateReceiver must be android:exported="false"');
    assert.ok(widgetBlock[0].includes('UPDATE_WIDGET'), 'WidgetUpdateReceiver must handle UPDATE_WIDGET');
    assert.equal(widgetBlock[0].includes('BOOT_COMPLETED'), false, 'WidgetUpdateReceiver must not handle BOOT_COMPLETED');
  });

  it('declares location permissions and optional GPS feature in AndroidManifest.xml', () => {
    const manifest = read('android/app/src/main/AndroidManifest.xml');
    assert.ok(manifest.includes('android.permission.ACCESS_COARSE_LOCATION'));
    assert.ok(manifest.includes('android.permission.ACCESS_FINE_LOCATION'));
    assert.ok(manifest.includes('android.hardware.location.gps'));
  });
});
