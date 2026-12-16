/**
 * Azan Audio Player, 20-Minute Pre-Prayer Alarm Scheduler,
 * PWA Notifications, Screen Wake Lock, and .ics Calendar Export.
 */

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
        this._unlockAudio = new Audio(URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' })));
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
    new Notification(title, { body, icon: './icon-192.svg' });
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
  async checkAlarms({ nowDate, currentMinutes, prayersList, enabledMap, leadMinutes = 20, masterEnabled = true }) {
    if (!masterEnabled) return;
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
  downloadIcsReminders({ mosqueName, prayersList, leadMinutes = 20, days = 7 }) {
    const pad = (n) => String(n).padStart(2, '0');
    const formatLocalIcs = (d) =>
      `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;

    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Baitul Ghaffar 3D Prayer Board//EN',
      'CALSCALE:GREGORIAN',
      'X-WR-CALNAME:Prayer Times Reminders'
    ];

    const today = new Date();
    for (let dayOffset = 0; dayOffset < days; dayOffset++) {
      const base = new Date(today.getFullYear(), today.getMonth(), today.getDate() + dayOffset);
      for (const p of prayersList) {
        if (p.minutes === null) continue;
        const h = Math.floor(p.minutes / 60);
        const m = p.minutes % 60;
        const start = new Date(base.getFullYear(), base.getMonth(), base.getDate(), h, m, 0);
        const end = new Date(start.getTime() + 15 * 60000);
        const uid = `prayer-${p.key}-${formatLocalIcs(start)}@prayerboard`;

        lines.push(
          'BEGIN:VEVENT',
          `UID:${uid}`,
          `DTSTAMP:${formatLocalIcs(new Date())}`,
          `DTSTART:${formatLocalIcs(start)}`,
          `DTEND:${formatLocalIcs(end)}`,
          `SUMMARY:${p.label} Prayer (${mosqueName})`,
          `DESCRIPTION:${p.label} at ${p.displayTime} — ${mosqueName}`,
          'BEGIN:VALARM',
          `TRIGGER:-PT${leadMinutes}M`,
          'ACTION:DISPLAY',
          `DESCRIPTION:${p.label} Prayer starts in ${leadMinutes} minutes`,
          'END:VALARM',
          'END:VEVENT'
        );
      }
    }

    lines.push('END:VCALENDAR');
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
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
