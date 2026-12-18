/**
 * Azan Audio Player, 20-Minute Pre-Prayer Alarm Scheduler,
 * PWA Notifications, Screen Wake Lock, and .ics Calendar Export.
 */

/**
 * Escape text for RFC 5545 iCalendar fields (SUMMARY, DESCRIPTION, etc.).
 * Prevents CRLF/property injection and escapes \\, ;, , and newlines.
 */
export function escapeIcsText(value) {
  return String(value ?? '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function sanitizeTzid(tz) {
  if (typeof tz !== 'string') return null;
  const trimmed = tz.trim();
  return /^[A-Za-z0-9_+-]+(?:\/[A-Za-z0-9_+-]+)*$/.test(trimmed) ? trimmed : null;
}

/**
 * Pure builder for multi-day .ics calendar reminders.
 * Accepts either a static `prayersList` or a per-day `getPrayersForDate(date)`
 * callback so schedule transitions and Jumu'ah are accurate across all days.
 */
export function buildIcsContent({
  mosqueName,
  prayersList = [],
  getPrayersForDate = null,
  timeZone = null,
  leadMinutes = 20,
  days = 7,
  startDate = new Date()
}) {
  const pad = (n) => String(n).padStart(2, '0');
  const formatLocalIcs = (d) =>
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
  const formatUtcIcs = (d) =>
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;

  const resolvedTz =
    sanitizeTzid(timeZone) ||
    sanitizeTzid(typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : null);

  const safeMosque = escapeIcsText(mosqueName || 'Prayer Board');
  const dtStamp = formatUtcIcs(startDate);

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Baitul Ghaffar 3D Prayer Board//EN',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:Prayer Times Reminders'
  ];
  if (resolvedTz) lines.push(`X-WR-TIMEZONE:${resolvedTz}`);

  for (let dayOffset = 0; dayOffset < days; dayOffset++) {
    const base = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + dayOffset, 12, 0, 0);
    const dayPrayers = typeof getPrayersForDate === 'function' ? getPrayersForDate(base) : prayersList;
    for (const p of dayPrayers || []) {
      if (!p || p.minutes === null || p.minutes === undefined) continue;
      const h = Math.floor(p.minutes / 60);
      const m = p.minutes % 60;
      const start = new Date(base.getFullYear(), base.getMonth(), base.getDate(), h, m, 0);
      const end = new Date(start.getTime() + 15 * 60000);
      const uid = `prayer-${String(p.key).replace(/[^a-z0-9_-]/gi, '')}-${formatLocalIcs(start)}@prayerboard`;
      const safeLabel = escapeIcsText(p.label);
      const safeTime = escapeIcsText(p.displayTime);
      const dtStartLine = resolvedTz
        ? `DTSTART;TZID=${resolvedTz}:${formatLocalIcs(start)}`
        : `DTSTART:${formatUtcIcs(start)}`;
      const dtEndLine = resolvedTz
        ? `DTEND;TZID=${resolvedTz}:${formatLocalIcs(end)}`
        : `DTEND:${formatUtcIcs(end)}`;

      lines.push(
        'BEGIN:VEVENT',
        `UID:${uid}`,
        `DTSTAMP:${dtStamp}`,
        dtStartLine,
        dtEndLine,
        `SUMMARY:${safeLabel} Prayer (${safeMosque})`,
        `DESCRIPTION:${safeLabel} at ${safeTime} — ${safeMosque}`,
        'BEGIN:VALARM',
        `TRIGGER:-PT${leadMinutes}M`,
        'ACTION:DISPLAY',
        `DESCRIPTION:${safeLabel} Prayer starts in ${leadMinutes} minutes`,
        'END:VALARM',
        'END:VEVENT'
      );
    }
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export class AlarmManager {
  constructor() {
    // Lazy Azan: the 2.5 MB MP3 used to preload on every page load
    // (preload:auto + precached by the service worker). Now nothing is
    // fetched until Azan is actually played — src is set in playAzan().
    this.audio = new Audio();
    this.audio.preload = 'none';
    this.isPlaying = false;
    this.loadError = null;
    this.firedKeys = new Set();
    this.wakeLock = null;
    this.onPlaybackChange = null;
    this.onAlarmTrigger = null;
    // iOS Safari / Chrome refuse timer-triggered audio until the user
    // has interacted with the page: play() from the 1-second tick is
    // rejected with NotAllowedError and the Azan stays silent even
    // though the reminder banner fires. Unlock media playback on the
    // first gesture (any tap / key press) by playing a short silent
    // clip inside that gesture. A separate silent element is used so
    // the Azan element's own play/pause events — which drive the
    // banner and the Play/Stop buttons — are never touched.
    this._audioUnlocked = false;
    this._unlockAudio = null;
    const unlock = () => this.unlockAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('touchstart', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });

    this.audio.addEventListener('ended', () => {
      this.isPlaying = false;
      this.onPlaybackChange?.(false);
    });
    this.audio.addEventListener('pause', () => {
      this.isPlaying = false;
      this.onPlaybackChange?.(false);
    });
    this.audio.addEventListener('play', () => {
      this.isPlaying = true;
      this.onPlaybackChange?.(true);
    });
    this.audio.addEventListener('error', () => {
      this.loadError = this.audio.error ? this.audio.error.code : 'unknown';
    });
  }

  // Play ~0.1 s of silence inside a user gesture so later
  // timer-triggered playAzan() calls are allowed. Safe to call any
  // number of times; only the first gesture does anything.
  unlockAudio() {
    if (this._audioUnlocked) return;
    this._audioUnlocked = true;
    try {
      if (!this._unlockAudio) {
        // 0.1 s of silence as an 8 kHz 8-bit mono WAV (800 samples).
        const sampleRate = 8000;
        const dataSize = 800;
        const buf = new ArrayBuffer(44 + dataSize);
        const v = new DataView(buf);
        const str = (off, s) => {
          for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i));
        };
        str(0, 'RIFF');
        v.setUint32(4, 36 + dataSize, true);
        str(8, 'WAVE');
        str(12, 'fmt ');
        v.setUint32(16, 16, true);
        v.setUint16(20, 1, true); // PCM
        v.setUint16(22, 1, true); // mono
        v.setUint32(24, sampleRate, true);
        v.setUint32(28, sampleRate, true); // byte rate
        v.setUint16(32, 1, true); // block align
        v.setUint16(34, 8, true); // bits per sample
        str(36, 'data');
        v.setUint32(40, dataSize, true);
        const bytes = new Uint8Array(buf);
        bytes.fill(128, 44); // 128 = silence for unsigned 8-bit PCM
        const blobUrl = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
        this._unlockAudio = new Audio(blobUrl);
        let revoked = false;
        const revoke = () => {
          if (revoked) return;
          revoked = true;
          URL.revokeObjectURL(blobUrl);
        };
        this._unlockAudio.addEventListener('loadeddata', revoke, { once: true });
        this._unlockAudio.addEventListener('ended', revoke, { once: true });
        this._unlockAudio.addEventListener('error', revoke, { once: true });
        setTimeout(revoke, 5000);
      }
      const p = this._unlockAudio.play();
      if (p) p.catch(() => {});
    } catch {
      // Unlock is best-effort: if it fails, the banner's tap-to-play
      // button (a real gesture) still lets the user hear the Azan.
    }
  }

  setVolume(vol) {
    this.audio.volume = Math.max(0, Math.min(1, vol));
  }

  async playAzan() {
    try {
      // Lazy-load the Azan file on first play (see constructor).
      if (!this.audio.src) this.audio.src = './audio/azan.mp3';
      this.audio.currentTime = 0;
      await this.audio.play();
      this.isPlaying = true;
      this.onPlaybackChange?.(true);
      return true;
    } catch (err) {
      console.warn('Azan playback blocked until user interaction:', err);
      return false;
    }
  }

  stopAzan() {
    this.audio.pause();
    this.audio.currentTime = 0;
    this.isPlaying = false;
    this.onPlaybackChange?.(false);
  }

  async requestNotificationPermission() {
    if (!('Notification' in window)) return 'unsupported';
    if (Notification.permission === 'granted') return 'granted';
    return await Notification.requestPermission();
  }

  async sendNotification(title, body) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg && reg.showNotification) {
        await reg.showNotification(title, {
          body,
          icon: './icon-192.svg',
          badge: './icon-192.svg',
          vibrate: [200, 100, 200],
          tag: 'prayer-reminder'
        });
        return;
      }
    } catch {
      // Fallback to standard Notification
    }
    try {
      new Notification(title, { body, icon: './icon-192.svg' });
    } catch {
      // Android Chrome / WebView forbids direct `new Notification()` outside a SW
    }
  }

  async toggleWakeLock(enable) {
    if (!('wakeLock' in navigator)) return false;
    try {
      if (enable) {
        this.wakeLock = await navigator.wakeLock.request('screen');
        return true;
      } else if (this.wakeLock) {
        await this.wakeLock.release();
        this.wakeLock = null;
        return false;
      }
    } catch (err) {
      console.warn('Wake Lock error:', err);
    }
    return false;
  }

  /**
   * Check whether any enabled prayer is `leadMinutes` away right now.
   * Fires once per prayer per day. The alarm callback reports whether
   * the Azan actually started playing: when the browser blocks
   * timer-triggered audio (no user gesture yet), playAzan() rejects
   * and `played` is false, so the banner can offer a tap-to-play
   * button instead of claiming "Stop Azan" while nothing sounds.
   */
  pruneFiredKeys(nowDate = new Date(), maxAgeDays = 2) {
    const cutoff = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() - maxAgeDays).getTime();
    for (const key of this.firedKeys) {
      const m = String(key).match(/^(\d{4})-(\d{2})-(\d{2})-/);
      if (!m) continue;
      const keyDate = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
      if (keyDate < cutoff) this.firedKeys.delete(key);
    }
  }

  async checkAlarms({ nowDate, currentMinutes, prayersList, enabledMap, leadMinutes = 20, masterEnabled = true }) {
    if (!masterEnabled) return;
    this.pruneFiredKeys(nowDate, 2);
    // Local YYYY-MM-DD (not UTC toISOString, which rolls over to tomorrow at 7-8 PM EST)
    const dayKey = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(nowDate.getDate()).padStart(2, '0')}`;

    for (const p of prayersList) {
      if (!enabledMap[p.key] || p.minutes === null) continue;
      let diff = p.minutes - currentMinutes;
      if (diff < -720) diff += 1440;

      // Trigger when remaining time enters the leadMinutes window (e.g. 20.0 -> 19.2 min)
      if (diff <= leadMinutes && diff > leadMinutes - 0.8) {
        const fireId = `${dayKey}-${p.key}-${leadMinutes}`;
        if (!this.firedKeys.has(fireId)) {
          this.firedKeys.add(fireId);
          const msg = `${p.label} starts in ${leadMinutes} minutes (${p.displayTime})`;
          const played = await this.playAzan();
          this.sendNotification(`🕌 ${p.label} in ${leadMinutes} min`, msg);
          this.onAlarmTrigger?.({ prayer: p, message: msg, leadMinutes, played });
        }
      }
    }
  }

  /**
   * Generate & download a 7-day .ics calendar file with native phone alerts
   * `leadMinutes` (default 20 min) before every prayer.
   */
  downloadIcsReminders({ mosqueName, prayersList, getPrayersForDate = null, timeZone = null, leadMinutes = 20, days = 7 }) {
    const ics = buildIcsContent({
      mosqueName,
      prayersList,
      getPrayersForDate,
      timeZone,
      leadMinutes,
      days
    });
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `prayer-reminders-${leadMinutes}min.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
