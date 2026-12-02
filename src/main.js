import './style.css';
import {
  TARBIYAT_2026_SCHEDULE,
  getActiveScheduleEntry,
  getNextScheduleChange,
  getNamazChangeEntries
} from './data/schedule2026.js';
import {
  AHMADIYYA_MOSQUES,
  POPULAR_CITIES,
  findNearestMosques,
  getGoogleMapsUrl,
  getAppleMapsUrl
} from './data/mosques.js';
import {
  computeAstronomicalTimes,
  computeTahajjudFromMin,
  computeZenithFromMin,
  parseTimeToMinutes,
  formatMinutes12h,
  formatMinutes24h,
  getSkyState
} from './engine/prayerMath.js';
import { BoardCanvasRenderer } from './scene/boardCanvas.js';
import { MosqueScene } from './scene/mosqueScene.js';
import { AlarmManager } from './engine/alarmManager.js';

const STORAGE_KEY = 'baitul_ghaffar_prayer_board_v1';

// Load saved settings or initialize defaults (Baitul Ghaffar, 5420 Kirby Rd, Vaughan ON)
function loadState() {
  const defaults = {
    mode: 'tarbiyat', // 'tarbiyat' | 'astro'
    mosqueName: 'Baitul Ghaffār',
    shortAddress: '5420 Kirby Rd',
    cityName: 'Vaughan, ON',
    lat: 43.8412,
    lng: -79.6075,
    tz: 'America/Toronto',
    overrides: {}, // e.g. { fajr: '6:30 AM', asr: 'Combined with Zuhr' }
    customTable: null, // Optional imported 2027 JSON table
    previewDateStr: null, // YYYY-MM-DD or null for today
    manualTimeMin: null, // 0..1439 or null for live clock
    masterAlarm: true,
    leadMinutes: 20,
    alarmEnabled: {
      fajr: true,
      zuhr: true,
      asr: true,
      maghrib: true,
      ishaa: true,
      tahajjud: false
    },
    volume: 0.85,
    motionEnabled: true
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      ...defaults,
      ...parsed,
      alarmEnabled: { ...defaults.alarmEnabled, ...(parsed.alarmEnabled || {}) }
    };
  } catch {
    return defaults;
  }
}

const appState = loadState();
function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
  } catch {
    // Ignore storage quota errors
  }
}

// Initialize 3D Board Canvas, Photorealistic Mosque Scene, and Alarm Manager
const boardRenderer = new BoardCanvasRenderer(896, 1200);
const sceneContainer = document.getElementById('scene-container');
const mosqueScene = new MosqueScene(sceneContainer, boardRenderer.canvas);
mosqueScene.setMotionEnabled(appState.motionEnabled);
boardRenderer.onReady = () => tick();

const alarmManager = new AlarmManager();
alarmManager.setVolume(appState.volume);

// Register PWA Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// Compute active daily prayer data combining Tarbiyat 2026 table + Astronomical + Custom Overrides
function computeCurrentBoardData() {
  const now = new Date();
  const activeDate = appState.previewDateStr
    ? new Date(`${appState.previewDateStr}T12:00:00`)
    : now;

  const table = appState.customTable || TARBIYAT_2026_SCHEDULE;
  const astro = computeAstronomicalTimes(activeDate, appState.lat, appState.lng, appState.tz);
  const tableEntry = getActiveScheduleEntry(activeDate, table);
  const nextChange = getNextScheduleChange(activeDate, table);

  // Base times from either Tarbiyat 2026 table or Location Astronomical calculation
  const baseTimes =
    appState.mode === 'tarbiyat' && tableEntry
      ? {
          fajr: tableEntry.fajr,
          zuhr: tableEntry.zuhr,
          asr: tableEntry.asr,
          maghrib: tableEntry.maghrib,
          ishaa: tableEntry.ishaa
        }
      : {
          fajr: astro.formatted.fajr,
          zuhr: astro.formatted.zuhr,
          asr: astro.formatted.asr,
          maghrib: astro.formatted.maghrib,
          ishaa: astro.formatted.ishaa
        };

  // Apply any user custom overrides
  const finalTimes = {
    fajr: appState.overrides.fajr || baseTimes.fajr,
    zuhr: appState.overrides.zuhr || baseTimes.zuhr,
    asr: appState.overrides.asr || baseTimes.asr,
    maghrib: appState.overrides.maghrib || baseTimes.maghrib,
    ishaa: appState.overrides.ishaa || baseTimes.ishaa
  };

  // Sunrise & Sunset: use table values in Tarbiyat mode for Vaughan/GTA, or astronomical for other cities
  const sunriseStr =
    appState.mode === 'tarbiyat' && tableEntry ? tableEntry.sunrise : astro.formatted.sunrise;
  const sunsetStr =
    appState.mode === 'tarbiyat' && tableEntry ? tableEntry.sunset : astro.formatted.sunset;

  const sunriseMin = parseTimeToMinutes(sunriseStr) ?? astro.minutes.sunrise;
  const sunsetMin = parseTimeToMinutes(sunsetStr) ?? astro.minutes.sunset;
  const zenithMin = computeZenithFromMin(sunriseMin, sunsetMin);
  const zenithStr = formatMinutes12h(zenithMin);
  const fajrAstroMin = astro.minutes.fajr;
  const tahajjudMin = computeTahajjudFromMin(sunsetMin, fajrAstroMin);
  const tahajjudStr = formatMinutes12h(tahajjudMin);

  // Current time in minutes (with seconds precision for countdown)
  let currentMinutesFloat;
  if (appState.manualTimeMin !== null) {
    currentMinutesFloat = appState.manualTimeMin;
  } else {
    currentMinutesFloat = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  }

  // Build ordered prayer list for countdown & alarms
  const prayersList = [
    { key: 'fajr', label: 'Fajr', displayTime: finalTimes.fajr, minutes: parseTimeToMinutes(finalTimes.fajr) },
    { key: 'zuhr', label: 'Zuhr', displayTime: finalTimes.zuhr, minutes: parseTimeToMinutes(finalTimes.zuhr) },
    { key: 'asr', label: "'Asr", displayTime: finalTimes.asr, minutes: parseTimeToMinutes(finalTimes.asr) },
    { key: 'maghrib', label: 'Maghrib', displayTime: finalTimes.maghrib, minutes: parseTimeToMinutes(finalTimes.maghrib) },
    { key: 'ishaa', label: "'Ishaa'", displayTime: finalTimes.ishaa, minutes: parseTimeToMinutes(finalTimes.ishaa) }
  ];

  // Find next upcoming prayer
  const validPrayers = prayersList.filter((p) => p.minutes !== null);
  let nextPrayer = validPrayers[0];
  let minDiff = Infinity;
  for (const p of validPrayers) {
    let diff = p.minutes - currentMinutesFloat;
    if (diff <= 0) diff += 1440;
    if (diff < minDiff) {
      minDiff = diff;
      nextPrayer = p;
    }
  }

  // Current prayer: the last prayer whose time has passed, before the next
  // one starts (e.g. after Maghrib and before Isha, Maghrib is current).
  // Wrapping past midnight: before Fajr, and after Isha, Isha stays current.
  let currentPrayer = null;
  for (const p of validPrayers) {
    if (p.minutes <= currentMinutesFloat) currentPrayer = p;
  }
  if (!currentPrayer && validPrayers.length) {
    currentPrayer = validPrayers[validPrayers.length - 1];
  }

  const totalSec = Math.max(0, Math.round(minDiff * 60));
  const hh = Math.floor(totalSec / 3600);
  const mm = Math.floor((totalSec % 3600) / 60);
  const ss = totalSec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  const countdownClock = `${pad(hh)}:${pad(mm)}:${pad(ss)}`;
  const countdownText = `Next: ${nextPrayer.label} — ${hh > 0 ? `${hh}h ` : ''}${pad(mm)}m ${pad(ss)}s`;

  const skyState = getSkyState(currentMinutesFloat, sunriseMin, sunsetMin, tahajjudMin, fajrAstroMin);

  const subtitle =
    appState.mode === 'tarbiyat' && tableEntry
      ? `${appState.shortAddress} • Effective ${tableEntry.label}`
      : `${appState.cityName} • Prescribed Times`;

  return {
    now,
    activeDate,
    table,
    tableEntry,
    nextChange,
    times: finalTimes,
    sunriseStr,
    zenithStr,
    sunsetStr,
    sunriseMin,
    zenithMin,
    sunsetMin,
    tahajjudMin,
    tahajjudStr,
    fajrAstroStr: astro.formatted.fajr,
    currentMinutesFloat,
    prayersList: [
      ...prayersList,
      { key: 'tahajjud', label: 'Tahajjud', displayTime: tahajjudStr, minutes: tahajjudMin }
    ],
    nextPrayer,
    currentPrayer,
    currentPrayerKey: currentPrayer ? currentPrayer.key : null,
    minutesRemaining: minDiff,
    countdownClock,
    countdownText,
    skyState,
    subtitle
  };
}

// DOM References
const elTopLocation = document.getElementById('top-location-label');
const elSkyIcon = document.getElementById('sky-phase-icon');
const elSkyText = document.getElementById('sky-phase-text');
const elLiveClock = document.getElementById('live-clock-text');
const elHudNextLabel = document.getElementById('hud-next-label');
const elHudTimer = document.getElementById('hud-timer');
const elHudTahajjud = document.getElementById('hud-tahajjud');
const elDrawerSubtitle = document.getElementById('drawer-subtitle');
const elActiveEff = document.getElementById('active-effective-date');
const elNextEff = document.getElementById('next-effective-date');
const elAzanQuickBtn = document.getElementById('btn-azan-quick'); // removed from top bar (duplicate) — may be null
const elAzanQuickIcon = document.getElementById('azan-quick-icon');
const elTestAzanBtn = document.getElementById('btn-test-azan');

// Small helper: bind only if the element exists, so removed buttons never throw.
const on = (id, evt, fn) => {
  const el = document.getElementById(id);
  if (el) el.addEventListener(evt, fn);
  return el;
};
const elAlarmBanner = document.getElementById('alarm-banner');
const elAlarmBannerTitle = document.getElementById('alarm-banner-title');
const elAlarmBannerSub = document.getElementById('alarm-banner-sub');

const SKY_ICONS = {
  Night: '☾',
  Tahajjud: '✦',
  Dawn: '◐',
  Sunrise: '🌅',
  Daylight: '☀',
  Sunset: '🌇',
  Dusk: '🌆'
};

let latestData = null;

function tick() {
  const data = computeCurrentBoardData();
  latestData = data;

  // Update 3D Board Canvas & Texture
  boardRenderer.render({
    mosqueName: appState.mosqueName,
    subtitle: data.subtitle,
    times: data.times,
    nextPrayerKey: data.nextPrayer.key,
    currentPrayerKey: data.currentPrayerKey,
    tahajjudTime: data.tahajjudStr,
    fajrAstroTime: data.fajrAstroStr,
    isTahajjudActive: data.skyState.isTahajjudActive,
    sunrise: data.sunriseStr,
    zenith: data.zenithStr,
    sunset: data.sunsetStr,
    countdownText: data.countdownText,
    minutesRemaining: data.minutesRemaining
  });
  mosqueScene.refreshBoardTexture();

  // Update 3D Sky & Lighting
  mosqueScene.updateLighting(
    data.skyState,
    data.currentMinutesFloat,
    data.sunriseMin,
    data.sunsetMin
  );

  // Update Top & Bottom HUD
  elTopLocation.textContent = `${appState.mosqueName} • ${appState.cityName}`;
  elSkyIcon.textContent = SKY_ICONS[data.skyState.phase] || '☀';
  elSkyText.textContent = data.skyState.phase;
  elLiveClock.textContent = formatMinutes12h(Math.floor(data.currentMinutesFloat));

  elHudNextLabel.textContent = `Next: ${data.nextPrayer.label} (${data.nextPrayer.displayTime})`;
  elHudTimer.textContent = data.countdownClock;
  elHudTahajjud.textContent = data.skyState.isTahajjudActive
    ? `✦ Tahajjud ACTIVE (${data.tahajjudStr}) • Zenith ${data.zenithStr}`
    : `✦ Tahajjud ${data.tahajjudStr} • Zenith ${data.zenithStr}`;

  elDrawerSubtitle.textContent = `${appState.mosqueName} • ${data.subtitle}`;
  if (data.tableEntry) elActiveEff.textContent = data.tableEntry.label;
  if (data.nextChange) elNextEff.textContent = data.nextChange.label;

  // Check 20-minute pre-prayer Azan alarms (only in live clock mode)
  if (appState.manualTimeMin === null) {
    alarmManager.checkAlarms({
      nowDate: data.now,
      currentMinutes: data.currentMinutesFloat,
      prayersList: data.prayersList,
      enabledMap: appState.alarmEnabled,
      leadMinutes: appState.leadMinutes,
      masterEnabled: appState.masterAlarm
    });
  }
}

// Alarm callbacks
alarmManager.onPlaybackChange = (playing) => {
  elAzanQuickBtn?.classList.toggle('playing', playing);
  if (elAzanQuickIcon) elAzanQuickIcon.textContent = playing ? '⏹' : '🔊';
  elTestAzanBtn.textContent = playing ? '⏹ Stop Azan' : '▶ Play Azan';
  const namazPlayBtn = document.getElementById('btn-namaz-play-azan');
  if (namazPlayBtn) namazPlayBtn.textContent = playing ? '⏹ Stop Azan' : '▶ Play Azan';
  if (!playing) {
    elAlarmBanner.classList.add('hidden');
  }
};

alarmManager.onAlarmTrigger = ({ prayer, message, leadMinutes }) => {
  elAlarmBannerTitle.textContent = `🕌 ${prayer.label} in ${leadMinutes} Minutes`;
  elAlarmBannerSub.textContent = message;
  elAlarmBanner.classList.remove('hidden');
};

document.getElementById('btn-dismiss-alarm').addEventListener('click', () => {
  alarmManager.stopAzan();
  elAlarmBanner.classList.add('hidden');
});

// Top-bar Azan quick button was removed (duplicate of Play Azan in Settings);
// elAzanQuickBtn is null now — no listener is bound for it.
elTestAzanBtn.addEventListener('click', () => {
  if (alarmManager.isPlaying) alarmManager.stopAzan();
  else alarmManager.playAzan();
});

// Drawer Open/Close & Tab Switching
const drawer = document.getElementById('control-drawer');
const backdrop = document.getElementById('drawer-backdrop');

function openDrawer(tabName = 'schedule') {
  drawer.classList.remove('hidden');
  backdrop.classList.remove('hidden');
  switchTab(tabName);
}

function closeDrawer() {
  drawer.classList.add('hidden');
  backdrop.classList.add('hidden');
}

function switchTab(tabName) {
  document.querySelectorAll('.tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-panel').forEach((p) => {
    p.classList.toggle('active', p.id === `tab-${tabName}`);
  });
}

document.getElementById('btn-open-drawer').addEventListener('click', () => openDrawer('schedule'));
document.getElementById('btn-location-pill').addEventListener('click', () => openDrawer('settings'));
document.getElementById('btn-close-drawer').addEventListener('click', closeDrawer);
// Bottom HUD: only Room + Settings remain. The old Sky / Mosque / Times /
// 20m buttons were removed — no listeners are bound for them.
// Room view: whole mosque room, both arched windows visible, board still in centre.
const elRoomBtn = document.getElementById('btn-toggle-room');
const syncRoomBtn = () => {
  if (!elRoomBtn) return;
  const isRoom = mosqueScene.isRoomView();
  elRoomBtn.classList.toggle('active', isRoom);
  elRoomBtn.setAttribute('aria-pressed', String(isRoom));
  elRoomBtn.textContent = isRoom ? '▣ Board' : '🪟 Room';
};
if (elRoomBtn) {
  elRoomBtn.addEventListener('click', () => {
    closeNamazSheet();
    mosqueScene.toggleViewMode();
    syncRoomBtn();
  });
}
on('btn-open-settings', 'click', () => openDrawer('settings'));
backdrop.addEventListener('click', closeDrawer);

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

// Mode Switcher (Tarbiyat 2026 Table vs City Astronomical)
const btnModeTarbiyat = document.getElementById('mode-tarbiyat');
const btnModeAstro = document.getElementById('mode-astro');

function syncModeButtons() {
  btnModeTarbiyat.classList.toggle('active', appState.mode === 'tarbiyat');
  btnModeAstro.classList.toggle('active', appState.mode === 'astro');
}

btnModeTarbiyat.addEventListener('click', () => {
  appState.mode = 'tarbiyat';
  saveState();
  syncModeButtons();
  tick();
  renderOverrideRows();
});

btnModeAstro.addEventListener('click', () => {
  appState.mode = 'astro';
  saveState();
  syncModeButtons();
  tick();
  renderOverrideRows();
});

// Custom Prayer Time Override Editor
function renderOverrideRows() {
  const container = document.getElementById('custom-override-rows');
  container.innerHTML = '';
  const data = computeCurrentBoardData();

  const items = [
    { key: 'fajr', label: 'Fajr' },
    { key: 'zuhr', label: 'Zuhr' },
    { key: 'asr', label: "'Asr", combinable: 'Combined with Zuhr' },
    { key: 'maghrib', label: 'Maghrib' },
    { key: 'ishaa', label: "'Ishaa'", combinable: 'Combined with Maghrib' }
  ];

  for (const item of items) {
    const val = data.times[item.key];
    const isCombined = String(val).toLowerCase().includes('combined');
    const mins = parseTimeToMinutes(val);

    const row = document.createElement('div');
    row.className = 'override-row';
    row.innerHTML = `
      <span class="override-name">${item.label}</span>
      <div class="override-controls">
        ${
          item.combinable
            ? `<label class="combined-chk">
                 <input type="checkbox" data-combine="${item.key}" ${isCombined ? 'checked' : ''} />
                 Combined
               </label>`
            : ''
        }
        <input type="time" data-prayer="${item.key}" value="${mins !== null ? formatMinutes24h(mins) : ''}" ${
      isCombined ? 'disabled' : ''
    } />
      </div>
    `;

    const timeInput = row.querySelector(`input[type="time"]`);
    timeInput.addEventListener('change', (e) => {
      if (!e.target.value) return;
      const m = parseTimeToMinutes(e.target.value);
      if (m !== null) {
        appState.overrides[item.key] = formatMinutes12h(m);
        saveState();
        tick();
      }
    });

    const combChk = row.querySelector(`input[data-combine]`);
    if (combChk) {
      combChk.addEventListener('change', (e) => {
        if (e.target.checked) {
          appState.overrides[item.key] = item.combinable;
          timeInput.disabled = true;
        } else {
          const fallbackMin = item.key === 'asr' ? 16 * 60 : 21 * 60;
          appState.overrides[item.key] = formatMinutes12h(fallbackMin);
          timeInput.disabled = false;
          timeInput.value = formatMinutes24h(fallbackMin);
        }
        saveState();
        tick();
      });
    }

    container.appendChild(row);
  }
}

document.getElementById('btn-reset-overrides').addEventListener('click', () => {
  appState.overrides = {};
  saveState();
  tick();
  renderOverrideRows();
});

// 2026 Schedule Table List (Namaz Change Dates Only) & Date Preview
function renderScheduleTableList() {
  const container = document.getElementById('schedule-table-list');
  const table = getNamazChangeEntries(appState.customTable || TARBIYAT_2026_SCHEDULE);
  const activeEntry = computeCurrentBoardData().tableEntry;
  container.innerHTML = '';

  for (const row of table) {
    const el = document.createElement('div');
    el.className = `sched-item ${activeEntry && activeEntry.date === row.date ? 'active' : ''}`;
    el.title = `Changed: ${row.changed.join(', ')}`;
    el.innerHTML = `
      <strong>${row.label}</strong>
      <span>${row.fajr.replace(' AM', 'a')}</span>
      <span>${row.zuhr.replace(' PM', 'p')}</span>
      <span>${row.asr.includes('Combined') ? 'Comb.' : row.asr.replace(' PM', 'p')}</span>
      <span>${row.maghrib.replace(' PM', 'p')}</span>
      <span>${row.ishaa.includes('Combined') ? 'Comb.' : row.ishaa.replace(' PM', 'p')}</span>
    `;
    el.addEventListener('click', () => {
      appState.previewDateStr = row.date;
      document.getElementById('preview-date-input').value = row.date;
      saveState();
      tick();
      renderScheduleTableList();
      renderOverrideRows();
    });
    container.appendChild(el);
  }
}

const previewDateInput = document.getElementById('preview-date-input');
if (appState.previewDateStr) previewDateInput.value = appState.previewDateStr;
previewDateInput.addEventListener('change', (e) => {
  appState.previewDateStr = e.target.value || null;
  saveState();
  tick();
  renderScheduleTableList();
  renderOverrideRows();
});
document.getElementById('btn-reset-date').addEventListener('click', () => {
  appState.previewDateStr = null;
  previewDateInput.value = '';
  saveState();
  tick();
  renderScheduleTableList();
  renderOverrideRows();
});

// Export / Import JSON Schedule (for 2027 updates!)
document.getElementById('btn-export-json').addEventListener('click', () => {
  const table = appState.customTable || TARBIYAT_2026_SCHEDULE;
  const blob = new Blob([JSON.stringify(table, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'tarbiyat-prayer-schedule.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

document.getElementById('input-import-json').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].date && parsed[0].fajr) {
      appState.customTable = parsed;
      saveState();
      tick();
      renderScheduleTableList();
      renderOverrideRows();
      alert(`Imported ${parsed.length} effective schedule dates successfully!`);
    } else {
      alert('Invalid schedule JSON format. Expected an array of { date, label, fajr, sunrise, zuhr, asr, sunset, maghrib, ishaa }.');
    }
  } catch {
    alert('Could not parse JSON file.');
  }
});

// Location Search, Popular Cities, GPS & Nearest Ahmadiyya Mosques
function renderNearestMosques() {
  const list = document.getElementById('nearest-mosques-list');
  const nearest = findNearestMosques(appState.lat, appState.lng, 6);
  list.innerHTML = '';

  nearest.forEach((m, i) => {
    const km = m.distanceKm < 10 ? m.distanceKm.toFixed(1) : Math.round(m.distanceKm);
    const mi = (m.distanceKm * 0.621371).toFixed(1);
    const card = document.createElement('div');
    card.className = `mosque-card ${i === 0 ? 'nearest' : ''}`;
    card.innerHTML = `
      <div class="mosque-top">
        <span class="mosque-name">${i === 0 ? '★ ' : ''}${m.name}</span>
        <span class="mosque-dist">${km} km (${mi} mi)</span>
      </div>
      <div class="mosque-addr">${m.type} • ${m.address}</div>
      <div class="mosque-actions">
        <a class="mosque-link" href="${getGoogleMapsUrl(m)}" target="_blank" rel="noopener">🗺 Google Maps</a>
        <a class="mosque-link" href="${getAppleMapsUrl(m)}" target="_blank" rel="noopener">🧭 Apple Maps</a>
        <button class="mosque-link" data-select-mosque="${m.id}">Set on Board</button>
      </div>
    `;
    card.querySelector('[data-select-mosque]').addEventListener('click', () => {
      appState.mosqueName = m.name;
      appState.shortAddress = m.shortAddress;
      appState.cityName = m.city;
      appState.lat = m.lat;
      appState.lng = m.lng;
      appState.tz = m.tz;
      saveState();
      tick();
      renderNearestMosques();
      renderOverrideRows();
    });
    list.appendChild(card);
  });
}

function renderPopularCities() {
  const wrap = document.getElementById('popular-city-chips');
  wrap.innerHTML = '';
  for (const city of POPULAR_CITIES) {
    const btn = document.createElement('button');
    btn.className = 'chip-btn';
    btn.textContent = city.name;
    btn.addEventListener('click', () => {
      appState.cityName = city.name;
      appState.lat = city.lat;
      appState.lng = city.lng;
      appState.tz = city.tz;
      const nearest = findNearestMosques(city.lat, city.lng, 1)[0];
      if (nearest && nearest.distanceKm < 35) {
        appState.mosqueName = nearest.name;
        appState.shortAddress = nearest.shortAddress;
      } else {
        appState.mosqueName = city.name;
        appState.shortAddress = city.name;
        appState.mode = 'astro';
        syncModeButtons();
      }
      saveState();
      tick();
      renderNearestMosques();
      renderOverrideRows();
    });
    wrap.appendChild(btn);
  }
}

document.getElementById('btn-city-search').addEventListener('click', async () => {
  const q = document.getElementById('city-search-input').value.trim();
  if (!q) return;
  const resultsEl = document.getElementById('city-search-results');
  resultsEl.classList.remove('hidden');
  resultsEl.innerHTML = '<div class="helper-text">Searching...</div>';
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=4&q=${encodeURIComponent(q)}`
    );
    const items = await res.json();
    resultsEl.innerHTML = '';
    if (!items.length) {
      resultsEl.innerHTML = '<div class="helper-text">No cities found. Try another name.</div>';
      return;
    }
    for (const item of items) {
      const btn = document.createElement('button');
      btn.className = 'search-result-item';
      btn.textContent = item.display_name;
      btn.addEventListener('click', () => {
        const shortName = item.display_name.split(',').slice(0, 2).join(',').trim();
        appState.cityName = shortName;
        appState.lat = parseFloat(item.lat);
        appState.lng = parseFloat(item.lon);
        appState.tz = null; // Use browser local / longitude approximation
        const nearest = findNearestMosques(appState.lat, appState.lng, 1)[0];
        if (nearest && nearest.distanceKm < 30) {
          appState.mosqueName = nearest.name;
          appState.shortAddress = nearest.shortAddress;
        } else {
          appState.mosqueName = shortName;
          appState.shortAddress = shortName;
          appState.mode = 'astro';
          syncModeButtons();
        }
        resultsEl.classList.add('hidden');
        saveState();
        tick();
        renderNearestMosques();
        renderOverrideRows();
      });
      resultsEl.appendChild(btn);
    }
  } catch {
    resultsEl.innerHTML = '<div class="helper-text">Search offline — pick a city preset below.</div>';
  }
});

document.getElementById('btn-detect-gps').addEventListener('click', () => {
  if (!navigator.geolocation) {
    alert('Geolocation is not supported by your browser.');
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      appState.lat = pos.coords.latitude;
      appState.lng = pos.coords.longitude;
      appState.tz = null;
      const nearest = findNearestMosques(appState.lat, appState.lng, 1)[0];
      if (nearest && nearest.distanceKm < 35) {
        appState.mosqueName = nearest.name;
        appState.shortAddress = nearest.shortAddress;
        appState.cityName = nearest.city;
      } else {
        appState.mosqueName = 'My Location';
        appState.cityName = `${appState.lat.toFixed(2)}°, ${appState.lng.toFixed(2)}°`;
        appState.shortAddress = appState.cityName;
        appState.mode = 'astro';
        syncModeButtons();
      }
      saveState();
      tick();
      renderNearestMosques();
      renderOverrideRows();
    },
    () => alert('Could not access GPS location. Please allow location access or pick a city.')
  );
});

// Alarms Tab Controls
const toggleMasterAlarm = document.getElementById('toggle-master-alarm');
toggleMasterAlarm.checked = appState.masterAlarm;
toggleMasterAlarm.addEventListener('change', (e) => {
  appState.masterAlarm = e.target.checked;
  saveState();
});

const volSlider = document.getElementById('azan-volume');
volSlider.value = appState.volume;
volSlider.addEventListener('input', (e) => {
  appState.volume = parseFloat(e.target.value);
  alarmManager.setVolume(appState.volume);
  saveState();
});

const leadSelect = document.getElementById('alarm-lead-minutes');
leadSelect.value = String(appState.leadMinutes);
leadSelect.addEventListener('change', (e) => {
  appState.leadMinutes = parseInt(e.target.value, 10);
  saveState();
});

function renderPrayerAlarmToggles() {
  const wrap = document.getElementById('prayer-alarm-toggles');
  wrap.innerHTML = '';
  const list = [
    { key: 'fajr', label: 'Fajr' },
    { key: 'zuhr', label: 'Zuhr' },
    { key: 'asr', label: "'Asr" },
    { key: 'maghrib', label: 'Maghrib' },
    { key: 'ishaa', label: "'Ishaa'" },
    { key: 'tahajjud', label: 'Tahajjud' }
  ];
  for (const p of list) {
    const item = document.createElement('div');
    item.className = 'prayer-toggle-item';
    item.innerHTML = `
      <span>${p.label}</span>
      <label class="switch">
        <input type="checkbox" ${appState.alarmEnabled[p.key] ? 'checked' : ''} />
        <span class="slider"></span>
      </label>
    `;
    item.querySelector('input').addEventListener('change', (e) => {
      appState.alarmEnabled[p.key] = e.target.checked;
      saveState();
    });
    wrap.appendChild(item);
  }
}

const btnEnableNotifs = document.getElementById('btn-enable-notifs');
btnEnableNotifs.addEventListener('click', async () => {
  const res = await alarmManager.requestNotificationPermission();
  if (res === 'granted') {
    btnEnableNotifs.textContent = '✓ Notifications Enabled';
    alarmManager.sendNotification(
      '🕌 Prayer Board Notifications Active',
      `You will be notified ${appState.leadMinutes} minutes before enabled prayers.`
    );
  } else {
    alert('Notification permission was not granted by the browser.');
  }
});

document.getElementById('btn-export-ics').addEventListener('click', () => {
  const data = computeCurrentBoardData();
  alarmManager.downloadIcsReminders({
    mosqueName: appState.mosqueName,
    prayersList: data.prayersList.filter((p) => appState.alarmEnabled[p.key]),
    leadMinutes: appState.leadMinutes,
    days: 7
  });
});

let wakeLockOn = false;
const btnWakeLock = document.getElementById('btn-wakelock');
btnWakeLock.addEventListener('click', async () => {
  wakeLockOn = await alarmManager.toggleWakeLock(!wakeLockOn);
  btnWakeLock.textContent = wakeLockOn
    ? '💡 Keep Screen Awake (Wall Display Mode: ON)'
    : '💡 Keep Screen Awake (Wall Display Mode: Off)';
});

// Sky Scrubber & 3D View Controls
const scrubberBar = document.getElementById('sky-scrubber-bar');
const skySlider = document.getElementById('sky-slider');
const scrubberTimeLabel = document.getElementById('scrubber-time-label');

function updateScrubberLabel() {
  if (appState.manualTimeMin === null) {
    scrubberTimeLabel.textContent = 'Live Clock';
  } else {
    scrubberTimeLabel.textContent = formatMinutes12h(appState.manualTimeMin);
  }
}

// Bottom-HUD Sky button (btn-toggle-scrubber) was removed; the scrubber is
// opened only from the 3D View section in Settings now.
on('btn-open-scrubber-from-tab', 'click', () => {
  closeDrawer();
  scrubberBar.classList.remove('hidden');
  if (latestData) {
    skySlider.value = Math.floor(latestData.currentMinutesFloat);
    updateScrubberLabel();
  }
});

skySlider.addEventListener('input', (e) => {
  appState.manualTimeMin = parseInt(e.target.value, 10);
  updateScrubberLabel();
  tick();
});

document.querySelectorAll('.scrubber-presets .chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const preset = btn.dataset.preset;
    const d = latestData || computeCurrentBoardData();
    if (preset === 'live') {
      appState.manualTimeMin = null;
    } else if (preset === 'tahajjud') {
      appState.manualTimeMin = d.tahajjudMin + 15;
    } else if (preset === 'sunrise') {
      appState.manualTimeMin = d.sunriseMin + 5;
    } else if (preset === 'noon') {
      appState.manualTimeMin = 13 * 60;
    } else if (preset === 'sunset') {
      appState.manualTimeMin = d.sunsetMin - 10;
    } else if (preset === 'night') {
      appState.manualTimeMin = 21 * 60 + 42; // 9:42 PM
    }
    if (appState.manualTimeMin !== null) {
      skySlider.value = appState.manualTimeMin;
    }
    updateScrubberLabel();
    tick();
  });
});

const toggleMotion = document.getElementById('toggle-camera-motion');
toggleMotion.checked = appState.motionEnabled;
toggleMotion.addEventListener('change', (e) => {
  appState.motionEnabled = e.target.checked;
  mosqueScene.setMotionEnabled(appState.motionEnabled);
  saveState();
});

document.getElementById('btn-reset-camera').addEventListener('click', () => {
  mosqueScene.resetCamera();
});

// ---- Tap-a-prayer zoom + Namaz detail sheet ----
// Rakats / windows from Deeni Nisab, as already cited in the app — nothing invented.
const PRAYER_DETAILS = {
  fajr: {
    label: 'Fajr',
    rakats: '2 Sunnah + 2 Fard',
    window: 'True dawn until just before sunrise'
  },
  zuhr: {
    label: 'Zuhr',
    rakats: '4 Sunnah (or 2) + 4 Fard + 2 or 4 Sunnah after',
    window: 'After the sun declines until ‘Asr begins'
  },
  asr: {
    label: '‘Asr',
    rakats: '4 Fard',
    window: 'After Zuhr ends until the sunlight turns pale'
  },
  maghrib: {
    label: 'Maghrib',
    rakats: '3 Fard + 2 Sunnah',
    window: 'After sunset until twilight ends'
  },
  ishaa: {
    label: '‘Ishaa’',
    rakats: '4 Fard + 2 Sunnah, then 3 Witr',
    window: 'After twilight until midnight'
  }
};

let namazSheetKey = null;
const elNamazSheet = document.getElementById('namaz-sheet');
const elNamazBackdrop = document.getElementById('namaz-backdrop');

function openNamazSheet(key) {
  const details = PRAYER_DETAILS[key];
  if (!details || !latestData) return;
  namazSheetKey = key;
  const data = latestData;
  const prayer = data.prayersList.find((p) => p.key === key);
  const timeStr = prayer ? prayer.displayTime : data.times[key];

  // Status / countdown against today's times.
  const mins = prayer ? prayer.minutes : parseTimeToMinutes(timeStr);
  let status = '';
  let countdown = '';
  if (mins !== null) {
    let diff = mins - data.currentMinutesFloat;
    const passedToday = diff <= 0;
    if (diff <= 0) diff += 1440;
    const h = Math.floor(diff / 60);
    const m = Math.round(diff % 60);
    countdown = h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m} min`;
    if (data.nextPrayer && data.nextPrayer.key === key) {
      status = `Next prayer — in ${data.countdownClock}`;
      countdown = data.countdownClock;
    } else if (passedToday) {
      status = 'Passed today';
    } else {
      status = `Later today — in ${countdown}`;
    }
  } else {
    status = 'Time not set';
  }

  let windowText = details.window;
  if (key === 'asr' && String(timeStr).toLowerCase().includes('combined')) {
    windowText += ' — currently Combined with Zuhr on this board';
  }

  document.getElementById('namaz-title').textContent = details.label;
  document.getElementById('namaz-time').textContent = timeStr || '--:--';
  document.getElementById('namaz-status').textContent = status;
  document.getElementById('namaz-window').textContent = windowText;
  document.getElementById('namaz-rakats').textContent = details.rakats;
  document.getElementById('namaz-countdown').textContent = countdown || '—';
  document.getElementById('namaz-azan-label').textContent =
    `Azan ${appState.leadMinutes} min before ${details.label}`;
  const toggle = document.getElementById('namaz-azan-toggle');
  toggle.checked = !!appState.alarmEnabled[key];

  // Zoom into the board (board view + a little extra zoom) and show the sheet.
  mosqueScene.setViewMode('board');
  syncRoomBtn();
  mosqueScene.setFocusZoom(1.18);
  elNamazSheet.classList.remove('hidden');
  elNamazBackdrop.classList.remove('hidden');
}

function closeNamazSheet() {
  if (!namazSheetKey && elNamazSheet.classList.contains('hidden')) return;
  namazSheetKey = null;
  elNamazSheet.classList.add('hidden');
  elNamazBackdrop.classList.add('hidden');
  mosqueScene.setFocusZoom(1);
}

document.getElementById('btn-close-namaz').addEventListener('click', closeNamazSheet);
elNamazBackdrop.addEventListener('click', closeNamazSheet);
document.getElementById('namaz-azan-toggle').addEventListener('change', (e) => {
  if (!namazSheetKey) return;
  appState.alarmEnabled[namazSheetKey] = e.target.checked;
  saveState();
  renderPrayerAlarmToggles();
});
document.getElementById('btn-namaz-play-azan').addEventListener('click', () => {
  if (alarmManager.isPlaying) alarmManager.stopAzan();
  else alarmManager.playAzan();
});

// Board taps: in Room view a tap on the board just returns to board view;
// in board view a tap on a prayer row opens that prayer's detail sheet.
mosqueScene.onBoardTap = (key) => {
  if (mosqueScene.isRoomView()) {
    mosqueScene.setViewMode('board');
    syncRoomBtn();
    return;
  }
  openNamazSheet(key);
};

// Initial render & 1-second live heartbeat
syncModeButtons();
renderOverrideRows();
renderScheduleTableList();
renderPopularCities();
renderNearestMosques();
renderPrayerAlarmToggles();
updateScrubberLabel();
tick();

setInterval(tick, 1000);
