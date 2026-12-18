import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { escapeIcsText, buildIcsContent, AlarmManager } from '../src/engine/alarmManager.js';
import { getTzOffsetHours, computeAstronomicalTimes } from '../src/engine/prayerMath.js';
import { AmbientAtmosphere } from '../src/scene/ambientAtmosphere.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('P1-1: Web manifest icons exist', () => {
  it('every icon referenced in public/manifest.webmanifest exists in public/', () => {
    const manifest = JSON.parse(read('public/manifest.webmanifest'));
    assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0);
    for (const icon of manifest.icons) {
      const rel = icon.src.replace(/^\.\//, '');
      const fullPath = join(root, 'public', rel);
      assert.ok(existsSync(fullPath), `Missing manifest icon: public/${rel}`);
    }
    const pngBytes = readFileSync(join(root, 'public/icon-512.png'));
    assert.deepEqual([...pngBytes.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  });
});

describe('P1-2: CSP header & no silent CDN OCR fallback', () => {
  it('index.html defines a Content-Security-Policy meta tag with allowlisted origins', () => {
    const html = read('index.html');
    assert.match(html, /http-equiv="Content-Security-Policy"/i);
    assert.match(html, /default-src 'self'/);
    assert.match(html, /https:\/\/api\.open-meteo\.com/);
    assert.match(html, /https:\/\/nominatim\.openstreetmap\.org/);
    assert.match(html, /https:\/\/fonts\.googleapis\.com/);
    assert.match(html, /https:\/\/fonts\.gstatic\.com/);
    assert.match(html, /object-src 'none'/);
  });

  it('timetableImport.js does not silently fall back to unpinned CDN createWorker("eng")', () => {
    const src = read('src/engine/timetableImport.js');
    const fnMatch = src.match(/async function createOcrWorker\(\)[\s\S]*?\n\}/);
    assert.ok(fnMatch, 'createOcrWorker should exist');
    assert.equal(/return await createWorker\('eng'\)/.test(fnMatch[0]), false);
    assert.match(fnMatch[0], /throw new Error/);
  });
});

describe('P1-3: iCalendar escaping, multi-day schedule changes, and TZID', () => {
  it('escapes RFC 5545 special characters and prevents CRLF property injection', () => {
    const evil = 'Mosque, Hall; A\\B\r\nBEGIN:VALARM\nTRIGGER:PT0S';
    const escaped = escapeIcsText(evil);
    assert.equal(escaped.includes('\r'), false);
    assert.equal(escaped.includes('\n'), false);
    assert.equal(escaped, 'Mosque\\, Hall\\; A\\\\B\\nBEGIN:VALARM\\nTRIGGER:PT0S');
  });

  it('computes per-day schedule entries across multi-day transitions and emits TZID + UTC DTSTAMP', () => {
    const startDate = new Date(2026, 0, 8, 12, 0, 0); // Thu Jan 8, 2026
    const ics = buildIcsContent({
      mosqueName: 'Baitul Ghaffar, Vaughan; ON\r\nINJECT:YES',
      timeZone: 'America/Toronto',
      leadMinutes: 20,
      days: 3,
      startDate,
      getPrayersForDate: (d) => {
        const isAfterChange = d.getDate() >= 9;
        return [
          {
            key: 'maghrib',
            label: 'Maghrib',
            displayTime: isAfterChange ? '5:15 PM' : '5:10 PM',
            minutes: isAfterChange ? 17 * 60 + 15 : 17 * 60 + 10
          }
        ];
      }
    });

    assert.ok(ics.includes('X-WR-TIMEZONE:America/Toronto'));
    assert.match(ics, /DTSTAMP:\d{8}T\d{6}Z/);
    // Day 0 (Jan 8): 5:10 PM
    assert.ok(ics.includes('DTSTART;TZID=America/Toronto:20260108T171000'));
    // Day 1 (Jan 9): schedule changed to 5:15 PM
    assert.ok(ics.includes('DTSTART;TZID=America/Toronto:20260109T171500'));
    // Injected CRLF did not create a standalone INJECT:YES line
    const rawLines = ics.split('\r\n');
    assert.equal(rawLines.some((l) => l.startsWith('INJECT:')), false);
    assert.ok(ics.includes('Baitul Ghaffar\\, Vaughan\\; ON\\nINJECT:YES'));
  });
});

describe('P1-4: Weather fetch timeout and retry recovery', () => {
  it('retries fetchLiveWeather after a failed/offline request instead of sticking on _lastCoordsKey', async () => {
    const origFetch = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = async () => {
      calls++;
      if (calls === 1) throw new Error('Network offline');
      return {
        ok: true,
        async json() {
          return { current: { temperature_2m: 12.4, weather_code: 0 } };
        }
      };
    };
    try {
      const atmo = Object.create(AmbientAtmosphere.prototype);
      atmo.root = null;
      atmo._lastCoordsKey = null;
      atmo._inFlightCoordsKey = null;
      atmo.onWeatherUpdate = null;

      await atmo.fetchLiveWeather(43.84, -79.61);
      assert.equal(atmo._lastCoordsKey, null, '_lastCoordsKey must remain null after failure');
      assert.equal(atmo.weatherInfo, undefined);

      await atmo.fetchLiveWeather(43.84, -79.61);
      assert.equal(atmo._lastCoordsKey, '43.84,-79.61');
      assert.equal(atmo.weatherInfo.tempC, 12);
      assert.equal(calls, 2);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});

describe('P1-5: Timezone offset math, polar clamping, and Notification safety', () => {
  it('computes accurate timezone offsets via formatToParts (including half-hour zones)', () => {
    const winterDate = new Date('2026-01-15T12:00:00Z');
    const summerDate = new Date('2026-07-15T12:00:00Z');
    assert.equal(getTzOffsetHours(winterDate, 'UTC'), 0);
    assert.equal(getTzOffsetHours(winterDate, 'America/Toronto'), -5);
    assert.equal(getTzOffsetHours(summerDate, 'America/Toronto'), -4);
    assert.equal(getTzOffsetHours(winterDate, 'Asia/Kolkata'), 5.5);
  });

  it('clamps extreme polar latitudes (90 / -90) without NaN', () => {
    const d = new Date('2026-06-21T12:00:00Z');
    for (const lat of [90, -90, 95, -95]) {
      const res = computeAstronomicalTimes(d, lat, 0, 'UTC');
      for (const [k, v] of Object.entries(res.minutes)) {
        assert.equal(Number.isFinite(v), true, `Expected finite minute for ${k} at lat=${lat}, got ${v}`);
      }
    }
  });

  it('swallows Illegal constructor errors from new Notification() on Android Chrome', async () => {
    const origWindow = globalThis.window;
    const origNotif = globalThis.Notification;
    const origNav = globalThis.navigator;
    try {
      class ThrowingNotification {
        static permission = 'granted';
        constructor() {
          throw new TypeError('Illegal constructor');
        }
      }
      globalThis.window = { Notification: ThrowingNotification };
      globalThis.Notification = ThrowingNotification;
      Object.defineProperty(globalThis, 'navigator', {
        value: { serviceWorker: { getRegistration: async () => null } },
        configurable: true
      });
      const mgr = Object.create(AlarmManager.prototype);
      await assert.doesNotReject(() => mgr.sendNotification('Test', 'Body'));
    } finally {
      globalThis.window = origWindow;
      globalThis.Notification = origNotif;
      if (origNav !== undefined) {
        Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true });
      }
    }
  });
});
