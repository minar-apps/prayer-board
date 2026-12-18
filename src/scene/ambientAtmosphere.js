/**
 * Lightweight, GPU-friendly Ambient Mosque Atmosphere
 *
 * Adds subtle living stillness to the 3D mosque hall without impacting
 * iOS Safari frame rate:
 *   - Drifting warm sunbeam dust motes (Sunrise / Daylight / Sunset)
 *   - Soft pendant-lamp warm glow breathing (Sunset / Night / Tahajjud)
 *   - Subtle live weather outside the arched windows via Open-Meteo
 *     (free, no API key, CORS-enabled; fails silently offline)
 *
 * All layers are CSS-composited (transform + opacity only) and automatically
 * respect prefers-reduced-motion.
 */

import { OPEN_METEO_FORECAST_URL } from '../config.js';

export class AmbientAtmosphere {
  constructor(stageEl) {
    this.stageEl = stageEl;
    this.root = null;
    this.phase = 'Daylight';
    this.weatherMode = 'clear'; // 'clear' | 'cloudy' | 'rain' | 'snow'
    this.weatherInfo = null;
    this.onWeatherUpdate = null;
    this._lastCoordsKey = null;
    this._build();
  }

  _build() {
    const root = document.createElement('div');
    root.className = 'ambient-atmosphere';
    root.setAttribute('aria-hidden', 'true');

    // 1. Soft golden sunbeam dust motes (visible during Sunrise / Daylight / Sunset)
    const motesLayer = document.createElement('div');
    motesLayer.className = 'atmo-layer atmo-motes';
    const moteConfigs = [
      { x: 14, y: 36, sz: 4, dur: 14, del: -2, dx: 26, dy: -22 },
      { x: 22, y: 52, sz: 3, dur: 17, del: -5, dx: 34, dy: -16 },
      { x: 31, y: 44, sz: 5, dur: 19, del: -9, dx: 24, dy: -28 },
      { x: 38, y: 60, sz: 3, dur: 15, del: -3, dx: 30, dy: -20 },
      { x: 26, y: 68, sz: 4, dur: 21, del: -11, dx: 28, dy: -14 },
      { x: 45, y: 56, sz: 3.5, dur: 16, del: -7, dx: 22, dy: -24 },
      { x: 18, y: 74, sz: 3, dur: 18, del: -13, dx: 36, dy: -18 },
      { x: 52, y: 66, sz: 4, dur: 20, del: -4, dx: 20, dy: -20 },
      { x: 35, y: 34, sz: 3, dur: 16, del: -10, dx: 28, dy: -15 },
      { x: 64, y: 58, sz: 3.5, dur: 22, del: -8, dx: -16, dy: -18 },
      { x: 78, y: 48, sz: 3, dur: 18, del: -6, dx: -20, dy: -22 },
      { x: 42, y: 76, sz: 4, dur: 19, del: -14, dx: 26, dy: -16 }
    ];
    for (const m of moteConfigs) {
      const dot = document.createElement('span');
      dot.className = 'sun-mote';
      dot.style.setProperty('--x', `${m.x}%`);
      dot.style.setProperty('--y', `${m.y}%`);
      dot.style.setProperty('--sz', `${m.sz}px`);
      dot.style.setProperty('--dur', `${m.dur}s`);
      dot.style.setProperty('--del', `${m.del}s`);
      dot.style.setProperty('--dx', `${m.dx}px`);
      dot.style.setProperty('--dy', `${m.dy}px`);
      motesLayer.appendChild(dot);
    }
    root.appendChild(motesLayer);

    // 2. Soft pendant-lamp warm halos (aligned to the brass pendants in the Western mosque hall)
    const lampsLayer = document.createElement('div');
    lampsLayer.className = 'atmo-layer atmo-lamps';
    const lampCoords = [
      { x: 7.8, y: 24.5, r: 90, del: 0 },
      { x: 28.4, y: 31.2, r: 72, del: -1.8 },
      { x: 36.5, y: 17.5, r: 96, del: -3.2 },
      { x: 55.4, y: 26.0, r: 76, del: -1.1 },
      { x: 82.0, y: 6.5, r: 92, del: -2.4 },
      { x: 91.8, y: 19.8, r: 88, del: -4.0 }
    ];
    for (const l of lampCoords) {
      const halo = document.createElement('span');
      halo.className = 'lamp-halo';
      halo.style.left = `${l.x}%`;
      halo.style.top = `${l.y}%`;
      halo.style.width = `${l.r}px`;
      halo.style.height = `${l.r}px`;
      halo.style.animationDelay = `${l.del}s`;
      lampsLayer.appendChild(halo);
    }
    root.appendChild(lampsLayer);

    // 3. Subtle live weather outside the tall arched windows (snow / rain)
    const weatherWrap = document.createElement('div');
    weatherWrap.className = 'atmo-layer atmo-weather';

    // Snowflakes (soft faceted ivory/gold particles near window zones)
    const snowLayer = document.createElement('div');
    snowLayer.className = 'atmo-snow';
    const windowZones = [2, 14, 18, 22, 33, 37, 40, 94, 97];
    for (let i = 0; i < 18; i++) {
      const fl = document.createElement('span');
      fl.className = 'atmo-flake';
      const baseX = windowZones[i % windowZones.length] + ((i * 1.7) % 5) - 2;
      fl.style.setProperty('--x', `${Math.max(1, Math.min(99, baseX)).toFixed(1)}%`);
      fl.style.setProperty('--sz', `${3 + (i % 3) * 1.5}px`);
      fl.style.setProperty('--dur', `${8.5 + (i % 5) * 1.6}s`);
      fl.style.setProperty('--del', `${(-i * 0.85).toFixed(2)}s`);
      fl.style.setProperty('--drift', `${(i % 2 === 0 ? 1 : -1) * (10 + (i % 3) * 6)}px`);
      snowLayer.appendChild(fl);
    }
    weatherWrap.appendChild(snowLayer);

    // Rain threads (delicate diagonal silver-gold rain lines near window zones)
    const rainLayer = document.createElement('div');
    rainLayer.className = 'atmo-rain';
    for (let i = 0; i < 20; i++) {
      const drop = document.createElement('span');
      drop.className = 'atmo-drop';
      const baseX = windowZones[i % windowZones.length] + ((i * 2.1) % 6) - 2;
      drop.style.setProperty('--x', `${Math.max(1, Math.min(99, baseX)).toFixed(1)}%`);
      drop.style.setProperty('--len', `${24 + (i % 4) * 10}px`);
      drop.style.setProperty('--dur', `${1.15 + (i % 5) * 0.2}s`);
      drop.style.setProperty('--del', `${(-i * 0.24).toFixed(2)}s`);
      rainLayer.appendChild(drop);
    }
    weatherWrap.appendChild(rainLayer);

    root.appendChild(weatherWrap);
    this.stageEl.appendChild(root);
    this.root = root;
  }

  /** Sync atmosphere layers with current sky phase (Night, Tahajjud, Dawn, Sunrise, Daylight, Sunset, Dusk). */
  setPhase(phase) {
    if (!this.root || phase === this.phase) return;
    this.phase = phase;
    const isLit = phase === 'Sunrise' || phase === 'Daylight' || phase === 'Sunset';
    const isWarmLamp = phase === 'Night' || phase === 'Tahajjud' || phase === 'Dusk' || phase === 'Sunset' || phase === 'Dawn';
    this.root.dataset.motes = isLit ? 'on' : 'off';
    this.root.dataset.lamps = isWarmLamp ? 'on' : 'off';
  }

  /** Fetch live weather from Open-Meteo (free, no API key, CORS-clean). */
  async fetchLiveWeather(lat, lng) {
    if (typeof fetch !== 'function' || lat == null || lng == null) return;
    const key = `${Number(lat).toFixed(2)},${Number(lng).toFixed(2)}`;
    if (key === this._lastCoordsKey || key === this._inFlightCoordsKey) return;
    this._inFlightCoordsKey = key;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;
    try {
      const url = `${OPEN_METEO_FORECAST_URL}?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lng)}&current=temperature_2m,weather_code&timezone=auto`;
      const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
      if (!res.ok) return;
      const data = await res.json();
      if (!data?.current) return;
      const tempC = Math.round(data.current.temperature_2m);
      const code = Number(data.current.weather_code);
      let mode = 'clear';
      let label = 'Clear';
      if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
        mode = 'snow';
        label = 'Snow';
      } else if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || (code >= 95 && code <= 99)) {
        mode = 'rain';
        label = 'Rain';
      } else if (code === 2 || code === 3 || code === 45 || code === 48) {
        mode = 'cloudy';
        label = code >= 45 ? 'Fog' : 'Cloudy';
      }
      this._lastCoordsKey = key;
      this.weatherMode = mode;
      this.weatherInfo = { tempC, code, mode, label };
      if (this.root) this.root.dataset.weather = mode;
      this.onWeatherUpdate?.(this.weatherInfo);
    } catch {
      // Offline, timed out, or blocked — leave _lastCoordsKey unset so later calls retry
    } finally {
      if (timer) clearTimeout(timer);
      if (this._inFlightCoordsKey === key) this._inFlightCoordsKey = null;
    }
  }
}
