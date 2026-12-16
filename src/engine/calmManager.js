/**
 * Calm / Sanctuary Mode Audio & Session Timer Manager
 *
 * Plays the bundled Darood Sharif recitation (./audio/darood.mp3) on a
 * seamless loop with smooth fade-in / fade-out, independent volume,
 * optional sleep timer, optional custom local audio file, and automatic
 * Azan ducking (fades down when an Azan alarm plays, then resumes).
 */

const DEFAULT_AUDIO_URL = './audio/darood.mp3';
const DEFAULT_TRACK_TITLE = 'Darood Sharif';
const DEFAULT_TRACK_SUBTITLE = 'Hazrat Mirza Tahir Ahmad (rh)';

export class CalmManager {
  constructor({ volume = 0.55 } = {}) {
    this.audio = new Audio();
    this.audio.preload = 'none';
    this.audio.loop = true;
    this.targetVolume = Math.max(0, Math.min(1, volume));
    this.audio.volume = 0;

    this.active = false;
    this.isPlaying = false;
    this.isDucked = false;
    this._wasPlayingBeforeDuck = false;
    this._fadeRaf = null;
    this._timerId = null;
    this._timerTickId = null;
    this.timerMinutes = 0; // 0 = continuous
    this.timerEndAt = 0;

    this._customObjectUrl = null;
    this.trackTitle = DEFAULT_TRACK_TITLE;
    this.trackSubtitle = DEFAULT_TRACK_SUBTITLE;
    this.isCustomTrack = false;

    this.onStateChange = null;
    this.onTimerTick = null;
    this.onTimerComplete = null;

    this.audio.addEventListener('play', () => {
      this.isPlaying = true;
      this._emit();
    });
    this.audio.addEventListener('pause', () => {
      this.isPlaying = false;
      this._emit();
    });
    this.audio.addEventListener('error', () => {
      this.isPlaying = false;
      this._emit();
    });
  }

  _emit() {
    this.onStateChange?.({
      active: this.active,
      isPlaying: this.isPlaying,
      isDucked: this.isDucked,
      volume: this.targetVolume,
      timerMinutes: this.timerMinutes,
      trackTitle: this.trackTitle,
      trackSubtitle: this.trackSubtitle,
      isCustomTrack: this.isCustomTrack
    });
  }

  _cancelFade() {
    if (this._fadeRaf !== null) {
      cancelAnimationFrame(this._fadeRaf);
      this._fadeRaf = null;
    }
  }

  /** Smoothly ramp audio.volume from current to `to` over `durationMs`. */
  _fadeTo(to, durationMs = 1500, onDone = null) {
    this._cancelFade();
    const clampedTo = Math.max(0, Math.min(1, to));
    const from = this.audio.volume;
    if (durationMs <= 0 || Math.abs(clampedTo - from) < 0.005) {
      this.audio.volume = clampedTo;
      onDone?.();
      return;
    }
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / durationMs);
      // Ease-in-out sine for natural perceived loudness ramp
      const e = 0.5 - 0.5 * Math.cos(Math.PI * t);
      this.audio.volume = Math.max(0, Math.min(1, from + (clampedTo - from) * e));
      if (t < 1) {
        this._fadeRaf = requestAnimationFrame(step);
      } else {
        this._fadeRaf = null;
        onDone?.();
      }
    };
    this._fadeRaf = requestAnimationFrame(step);
  }

  setVolume(vol) {
    this.targetVolume = Math.max(0, Math.min(1, vol));
    if (this.isPlaying && !this.isDucked) {
      this._cancelFade();
      this.audio.volume = this.targetVolume;
    }
    this._emit();
  }

  /** Enter Calm Mode and start playing with a gentle fade-in. */
  async enter() {
    this.active = true;
    this._emit();
    if (!this.isDucked) {
      await this.play(1600);
    }
    if (this.timerMinutes > 0) {
      this._startTimer(this.timerMinutes);
    }
  }

  /** Exit Calm Mode with a gentle fade-out. */
  exit() {
    this.active = false;
    this.isDucked = false;
    this._wasPlayingBeforeDuck = false;
    this._clearTimer();
    this.pause(900);
    this._emit();
  }

  async play(fadeMs = 1200) {
    try {
      if (!this.audio.src) {
        this.audio.src = this._customObjectUrl || DEFAULT_AUDIO_URL;
      }
      this.audio.volume = 0;
      await this.audio.play();
      this.isPlaying = true;
      this._fadeTo(this.targetVolume, fadeMs);
      this._emit();
      return true;
    } catch (err) {
      console.warn('Calm audio playback blocked until user gesture:', err);
      this.isPlaying = false;
      this._emit();
      return false;
    }
  }

  pause(fadeMs = 700) {
    if (this.audio.paused) {
      this.isPlaying = false;
      this._emit();
      return;
    }
    this._fadeTo(0, fadeMs, () => {
      this.audio.pause();
      this.isPlaying = false;
      this._emit();
    });
  }

  async togglePlayback() {
    if (this.isPlaying) {
      this.pause(600);
      return false;
    }
    return await this.play(1000);
  }

  /**
   * Smart Azan priority: smoothly fade out and pause while Azan is playing,
   * then gently fade back in when Azan finishes.
   */
  duckForAzan() {
    if (this.isDucked) return;
    this.isDucked = true;
    this._wasPlayingBeforeDuck = this.isPlaying;
    if (this.isPlaying) {
      this._fadeTo(0, 500, () => {
        this.audio.pause();
      });
    }
    this._emit();
  }

  restoreAfterAzan() {
    if (!this.isDucked) return;
    this.isDucked = false;
    if (this.active && this._wasPlayingBeforeDuck) {
      this.play(1800);
    }
    this._wasPlayingBeforeDuck = false;
    this._emit();
  }

  /** Cycle or set sleep timer in minutes (0 = continuous). */
  setTimerMinutes(mins) {
    this.timerMinutes = mins;
    this._clearTimer();
    if (this.active && mins > 0) {
      this._startTimer(mins);
    } else {
      this.onTimerTick?.(0);
    }
    this._emit();
  }

  _clearTimer() {
    if (this._timerId) {
      clearTimeout(this._timerId);
      this._timerId = null;
    }
    if (this._timerTickId) {
      clearInterval(this._timerTickId);
      this._timerTickId = null;
    }
    this.timerEndAt = 0;
  }

  _startTimer(mins) {
    this._clearTimer();
    const durationMs = mins * 60 * 1000;
    this.timerEndAt = Date.now() + durationMs;
    this.onTimerTick?.(mins * 60);
    this._timerTickId = setInterval(() => {
      const remSec = Math.max(0, Math.ceil((this.timerEndAt - Date.now()) / 1000));
      this.onTimerTick?.(remSec);
    }, 1000);
    this._timerId = setTimeout(() => {
      this._clearTimer();
      this.onTimerTick?.(0);
      if (this.isPlaying) {
        this.pause(2400);
      }
      this.onTimerComplete?.();
    }, durationMs);
  }

  /** Allow user to pick a custom local audio file for Calm Mode. */
  setCustomAudioFile(file) {
    if (!file) return;
    if (this._customObjectUrl) {
      URL.revokeObjectURL(this._customObjectUrl);
    }
    this._customObjectUrl = URL.createObjectURL(file);
    const cleanName = file.name.replace(/\.[^.]+$/, '');
    this.trackTitle = cleanName || 'Custom Audio';
    this.trackSubtitle = 'Local Audio';
    this.isCustomTrack = true;
    const wasPlaying = this.isPlaying;
    this.audio.pause();
    this.audio.src = this._customObjectUrl;
    this.audio.load();
    if (wasPlaying) this.play(1000);
    this._emit();
  }

  resetToDefaultAudio() {
    if (this._customObjectUrl) {
      URL.revokeObjectURL(this._customObjectUrl);
      this._customObjectUrl = null;
    }
    this.trackTitle = DEFAULT_TRACK_TITLE;
    this.trackSubtitle = DEFAULT_TRACK_SUBTITLE;
    this.isCustomTrack = false;
    const wasPlaying = this.isPlaying;
    this.audio.pause();
    this.audio.src = DEFAULT_AUDIO_URL;
    this.audio.load();
    if (wasPlaying) this.play(1000);
    this._emit();
  }
}
