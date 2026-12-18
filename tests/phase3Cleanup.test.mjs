import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_PDF_PAGES,
  assertImportFileSize,
  assertPdfPageCount,
  loadCustomTimetable,
  saveCustomTimetable,
  deleteCustomTimetable,
  invalidateCustomTimetableCache
} from '../src/engine/timetableImport.js';
import { AlarmManager } from '../src/engine/alarmManager.js';
import {
  OPEN_METEO_FORECAST_URL,
  NOMINATIM_SEARCH_URL,
  GOOGLE_MAPS_DIR_URL,
  APPLE_MAPS_DIR_URL
} from '../src/config.js';
import { getGoogleMapsUrl, getAppleMapsUrl } from '../src/data/mosques.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('P2-1: Upload caps & in-memory custom timetable cache', () => {
  it('enforces 15 MB file cap and 20-page PDF cap', () => {
    assert.doesNotThrow(() => assertImportFileSize({ size: MAX_IMPORT_FILE_BYTES }));
    assert.throws(() => assertImportFileSize({ size: MAX_IMPORT_FILE_BYTES + 1 }), /too large/i);

    assert.doesNotThrow(() => assertPdfPageCount(MAX_IMPORT_PDF_PAGES));
    assert.throws(() => assertPdfPageCount(MAX_IMPORT_PDF_PAGES + 1), /too many pages/i);
  });

  it('caches loadCustomTimetable() in memory and invalidates on save/delete', () => {
    const store = new Map();
    let getCount = 0;
    const origLS = globalThis.localStorage;
    globalThis.localStorage = {
      getItem(k) {
        getCount++;
        return store.has(k) ? store.get(k) : null;
      },
      setItem(k, v) {
        store.set(k, String(v));
      },
      removeItem(k) {
        store.delete(k);
      }
    };
    try {
      invalidateCustomTimetableCache();
      saveCustomTimetable({
        name: 'Test 2027',
        year: 2027,
        rows: [
          {
            date: '2027-01-01',
            label: 'Jan 1',
            fajr: '6:45 AM',
            sunrise: '7:52 AM',
            zuhr: '2:00 PM',
            asr: 'Combined with Zuhr',
            sunset: '4:52 PM',
            maghrib: '5:10 PM',
            ishaa: '7:30 PM'
          }
        ]
      });
      getCount = 0;
      const first = loadCustomTimetable();
      const second = loadCustomTimetable();
      const third = loadCustomTimetable();
      assert.equal(first?.name, 'Test 2027');
      assert.strictEqual(first, second);
      assert.strictEqual(second, third);
      assert.equal(getCount, 1, 'localStorage.getItem should only be called once while cached');

      deleteCustomTimetable();
      assert.equal(loadCustomTimetable(), null);
    } finally {
      invalidateCustomTimetableCache();
      globalThis.localStorage = origLS;
    }
  });
});

describe('P2-2: Android backup flag & CI test step', () => {
  it('sets android:allowBackup="false" in AndroidManifest.xml', () => {
    const manifest = read('android/app/src/main/AndroidManifest.xml');
    assert.match(manifest, /android:allowBackup="false"/);
  });

  it('runs node --test tests/*.test.mjs after npm run build in deploy.yml', () => {
    const workflow = read('.github/workflows/deploy.yml');
    const buildIndex = workflow.indexOf('- run: npm run build');
    const testIndex = workflow.indexOf('- run: node --test tests/*.test.mjs');
    const uploadIndex = workflow.indexOf('- uses: actions/upload-pages-artifact@v3');
    assert.notEqual(buildIndex, -1, 'deploy.yml should run npm run build');
    assert.notEqual(testIndex, -1, 'deploy.yml should run node --test tests/*.test.mjs');
    assert.notEqual(uploadIndex, -1, 'deploy.yml should upload the Pages artifact');
    assert.ok(buildIndex < testIndex, 'CI tests should run after npm run build');
    assert.ok(testIndex < uploadIndex, 'CI tests should run before uploading the Pages artifact');
  });
});

describe('P2-3: Memory leak fixes & sw.js comment alignment', () => {
  it('prunes firedKeys older than 2 days while keeping recent keys', () => {
    const mgr = Object.create(AlarmManager.prototype);
    mgr.firedKeys = new Set([
      '2026-12-10-fajr-20',
      '2026-12-14-ishaa-20',
      '2026-12-15-fajr-20',
      '2026-12-16-zuhr-20',
      '2026-12-17-maghrib-20'
    ]);
    mgr.pruneFiredKeys(new Date(2026, 11, 17, 12, 0, 0), 2);
    assert.equal(mgr.firedKeys.has('2026-12-10-fajr-20'), false);
    assert.equal(mgr.firedKeys.has('2026-12-14-ishaa-20'), false);
    assert.equal(mgr.firedKeys.has('2026-12-15-fajr-20'), true);
    assert.equal(mgr.firedKeys.has('2026-12-16-zuhr-20'), true);
    assert.equal(mgr.firedKeys.has('2026-12-17-maghrib-20'), true);
  });

  it('revokes unlock WAV ObjectURL in AlarmManager.unlockAudio()', () => {
    const src = read('src/engine/alarmManager.js');
    const fnMatch = src.match(/unlockAudio\(\)\s*\{[\s\S]*?\n  \}/);
    assert.ok(fnMatch);
    assert.match(fnMatch[0], /URL\.revokeObjectURL\(blobUrl\)/);
  });

  it('aligns public/sw.js comments with isNetworkFirst()', () => {
    const sw = read('public/sw.js');
    assert.match(sw, /JS\/CSS\/HTML\/JSON\/manifest: NETWORK-FIRST/);
    assert.equal(sw.includes('Images / audio / fonts / manifest: stale-while-revalidate'), false);
  });
});

describe('P2-4: Centralized external URLs in src/config.js', () => {
  it('exports external URLs and wires them into mosques.js', () => {
    assert.match(OPEN_METEO_FORECAST_URL, /^https:\/\/api\.open-meteo\.com/);
    assert.match(NOMINATIM_SEARCH_URL, /^https:\/\/nominatim\.openstreetmap\.org/);
    assert.ok(getGoogleMapsUrl({ address: 'Test' }).startsWith(GOOGLE_MAPS_DIR_URL));
    assert.ok(getAppleMapsUrl({ address: 'Test' }).startsWith(APPLE_MAPS_DIR_URL));
  });
});
