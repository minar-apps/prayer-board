/**
 * Azan Audio Player, 20-Minute Pre-Prayer Alarm Scheduler,
 * PWA Notifications, Screen Wake Lock, and .ics Calendar Export.
 */

export class AlarmManager {
  constructor() {
    this.audio = new Audio('./audio/azan.mp3');
    this.audio.preload = 'auto';
    this.isPlaying = false;
    this.firedKeys = new Set();
    this.wakeLock = null;
    this.onPlaybackChange = null;
    this.onAlarmTrigger = null;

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
  }

  setVolume(vol) {
    this.audio.volume = Math.max(0, Math.min(1, vol));
  }

  async playAzan() {
    try {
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
   * Fires once per prayer per day.
   */
  checkAlarms({ nowDate, currentMinutes, prayersList, enabledMap, leadMinutes = 20, masterEnabled = true }) {
    if (!masterEnabled) return;
    const dayKey = nowDate.toISOString().slice(0, 10);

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
          this.playAzan();
          this.sendNotification(`🕌 ${p.label} in ${leadMinutes} min`, msg);
          this.onAlarmTrigger?.({ prayer: p, message: msg, leadMinutes });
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
