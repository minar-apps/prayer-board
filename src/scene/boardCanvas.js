/**
 * High-resolution HTML5 Canvas renderer for the Baitul Ghaffār Display Board.
 * Uses the photorealistic ornate flyer_template.jpg with bold, high-contrast
 * Apple-inspired typography, raised 3D-effect glass/gold boxes for each prayer time,
 * Tahajjud indicator, Sunrise • Zenith • Sunset footer, and live countdown pill.
 */

export class BoardCanvasRenderer {
  constructor(width = 896, height = 1200, templateUrl = './images/flyer_template.jpg') {
    this.width = width;
    this.height = height;
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext('2d');

    // Countdown band (y 960..1120): the Tahajjud pill, the sun strip
    // and the countdown bar — everything updateCountdown() repaints.
    this._bandY = 960;
    this._bandH = 160;

    // Render cache (performance): render() is called every second by
    // main.js, but the board only changes at prayer/window boundaries,
    // language switches or timetable-entry changes — the countdown
    // seconds are the only per-second change, and they live in the
    // countdown band (see updateCountdown). `version` bumps on every
    // actual canvas change; the scene reads it (via
    // canvas._boardRenderer) to skip redundant texture uploads.
    // `dirtyRect` is the changed band after a countdown-only update,
    // or null after a full redraw (whole canvas changed).
    this.version = 0;
    this.dirtyRect = null;
    this.stripCanvas = document.createElement('canvas');
    this.stripCanvas.width = width;
    this.stripCanvas.height = this._bandH;
    this._lastRenderKey = null;
    this._lastCountdownText = null;
    this._lastState = null;
    // The scene only receives the canvas element (main.js passes
    // boardRenderer.canvas), so the renderer instance is reachable
    // from the scene through this back-reference.
    this.canvas._boardRenderer = this;

    this.templateImg = new Image();
    // CORS-clean template (Dec 2026 frame fix): the board canvas is
    // uploaded to WebGL, and Safari/WebKit refuses texImage2D from a
    // canvas tainted by a cross-origin image — it throws and the board
    // stays on its pre-template solid-teal fallback forever (the gold
    // lattice + mihrab arch + border never appear, and the throw can
    // kill the animation loop). The preview pages load this image
    // cross-origin (raw.githack -> raw.githubusercontent redirect), so
    // fetch it with CORS; both hosts send Access-Control-Allow-Origin:
    // *, so the canvas stays origin-clean. Same-origin loads are
    // unaffected (CORS mode on a same-origin response is always clean).
    this.templateImg.crossOrigin = 'anonymous';
    this.templateLoaded = false;
    this.onReady = null;
    this.templateImg.onload = () => {
      this.templateLoaded = true;
      this.onReady?.();
    };
    // JPG is the original template (quality first, Dec 2026): the
    // 232KB WebP flattened the gold foil lattice; the 819KB JPG
    // keeps it. Fallback below only fires for a WebP custom URL.
    this._templateJpgTried = false;
    this.templateImg.onerror = () => {
      if (this._templateJpgTried) return;
      this._templateJpgTried = true;
      this.templateImg.src = templateUrl.replace(/\.webp$/i, '.jpg');
    };
    this.templateImg.src = templateUrl;

    // Webfonts (Nastaliq especially) can arrive after the first
    // render: the cached board would then keep fallback glyphs until
    // the next prayer/language change. Invalidate the cache when the
    // document's fonts settle so the next tick redraws with the real
    // fonts (within a second).
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        this._lastRenderKey = null;
      }).catch(() => {});
    }
  }

  _drawCrescentIcon(ctx, cx, cy, r = 21, dark = false) {
    ctx.save();
    const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    if (dark) {
      g.addColorStop(0, '#2e7d32');
      g.addColorStop(1, '#0d3d1c');
    } else {
      g.addColorStop(0, '#fff0a6');
      g.addColorStop(1, '#c89124');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0.25 * Math.PI, 1.75 * Math.PI, false);
    ctx.arc(cx + r * 0.42, cy - r * 0.08, r * 0.78, 1.65 * Math.PI, 0.35 * Math.PI, true);
    ctx.closePath();
    ctx.fill();

    const sx = cx + r * 0.58;
    const sy = cy - r * 0.22;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 6);
    ctx.quadraticCurveTo(sx, sy, sx + 6, sy);
    ctx.quadraticCurveTo(sx, sy, sx, sy + 6);
    ctx.quadraticCurveTo(sx, sy, sx - 6, sy);
    ctx.quadraticCurveTo(sx, sy, sx, sy - 6);
    ctx.fill();
    ctx.restore();
  }

  _drawSunIcon(ctx, cx, cy, r = 15, dark = false) {
    ctx.save();
    const g = ctx.createRadialGradient(cx - 3, cy - 3, 2, cx, cy, r * 1.4);
    if (dark) {
      g.addColorStop(0, '#43a047');
      g.addColorStop(0.6, '#2e7d32');
      g.addColorStop(1, '#14532d');
    } else {
      g.addColorStop(0, '#fff5b8');
      g.addColorStop(0.6, '#ebb944');
      g.addColorStop(1, '#ba841e');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r + 11), cy + Math.sin(a) * (r + 11));
      ctx.lineTo(cx + Math.cos(a - 0.15) * (r + 2.5), cy + Math.sin(a - 0.15) * (r + 2.5));
      ctx.lineTo(cx + Math.cos(a + 0.15) * (r + 2.5), cy + Math.sin(a + 0.15) * (r + 2.5));
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  _drawSunCloudIcon(ctx, cx, cy, dark = false) {
    ctx.save();
    this._drawSunIcon(ctx, cx - 9, cy - 5, 11, dark);
    const g = ctx.createLinearGradient(cx - 18, cy - 4, cx + 24, cy + 18);
    if (dark) {
      g.addColorStop(0, '#43a047');
      g.addColorStop(1, '#14532d');
    } else {
      g.addColorStop(0, '#fce494');
      g.addColorStop(1, '#c68f25');
    }
    ctx.fillStyle = g;
    ctx.strokeStyle = dark ? '#0d3d1c' : '#05262c';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx - 4, cy + 7, 10.5, Math.PI * 0.5, Math.PI * 1.5);
    ctx.arc(cx + 7, cy + 2, 12.5, Math.PI * 1.1, Math.PI * 1.9);
    ctx.arc(cx + 19, cy + 8, 9, Math.PI * 1.5, Math.PI * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _drawSunsetIcon(ctx, cx, cy, dark = false) {
    ctx.save();
    const g = ctx.createLinearGradient(cx, cy - 20, cx, cy + 16);
    if (dark) {
      g.addColorStop(0, '#43a047');
      g.addColorStop(0.55, '#2e7d32');
      g.addColorStop(1, '#14532d');
    } else {
      g.addColorStop(0, '#fff5b8');
      g.addColorStop(0.55, '#ebb944');
      g.addColorStop(1, '#be8620');
    }
    ctx.fillStyle = g;
    ctx.strokeStyle = g;

    ctx.beginPath();
    ctx.arc(cx, cy + 4, 14, Math.PI, 0);
    ctx.closePath();
    ctx.fill();

    ctx.lineWidth = 2.2;
    for (let i = 0; i <= 6; i++) {
      const a = Math.PI + (i * Math.PI) / 6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 18, cy + 4 + Math.sin(a) * 18);
      ctx.lineTo(cx + Math.cos(a) * 25, cy + 4 + Math.sin(a) * 25);
      ctx.stroke();
    }

    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(cx - 25, cy + 7);
    ctx.lineTo(cx + 25, cy + 7);
    ctx.stroke();

    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - 19, cy + 13);
    ctx.quadraticCurveTo(cx - 9, cy + 10, cx, cy + 13);
    ctx.quadraticCurveTo(cx + 9, cy + 16, cx + 19, cy + 13);
    ctx.stroke();
    ctx.restore();
  }

  _drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  /**
   * Draw an Apple-inspired raised 3D-effect card (soft drop shadow, inner depth gradient,
   * crisp top specular rim highlight).
   * variant: 'normal' (dark teal glass), 'gold' (changed-this-week / soon /
   * active), 'green' (the current prayer — full-bar light green).
   */
  _draw3DBox(ctx, x, y, w, h, r, variant = 'normal') {
    if (variant === true) variant = 'gold';
    const isGold = variant === 'gold';
    const isGreen = variant === 'green';
    ctx.save();
    // Soft 3D elevation shadow
    ctx.shadowColor = isGold ? 'rgba(0, 0, 0, 0.52)' : 'rgba(0, 0, 0, 0.36)';
    ctx.shadowBlur = isGold ? 22 : 12;
    ctx.shadowOffsetY = isGold ? 8 : 5;

    this._drawRoundedRect(ctx, x, y, w, h, r);
    const fillGrad = ctx.createLinearGradient(x, y, x, y + h);
    if (isGold) {
      fillGrad.addColorStop(0, 'rgba(232, 192, 92, 0.92)');
      fillGrad.addColorStop(0.5, 'rgba(196, 152, 58, 0.88)');
      fillGrad.addColorStop(1, 'rgba(148, 108, 36, 0.92)');
    } else if (isGreen) {
      fillGrad.addColorStop(0, 'rgba(201, 242, 192, 0.97)');
      fillGrad.addColorStop(0.5, 'rgba(170, 226, 160, 0.97)');
      fillGrad.addColorStop(1, 'rgba(141, 206, 129, 0.97)');
    } else {
      fillGrad.addColorStop(0, 'rgba(14, 68, 76, 0.68)');
      fillGrad.addColorStop(1, 'rgba(4, 28, 33, 0.78)');
    }
    ctx.fillStyle = fillGrad;
    ctx.fill();
    ctx.restore();

    // Outer subtle bevel border
    ctx.save();
    this._drawRoundedRect(ctx, x, y, w, h, r);
    ctx.strokeStyle = isGold
      ? 'rgba(255, 236, 168, 0.92)'
      : isGreen
        ? 'rgba(46, 125, 50, 0.85)'
        : 'rgba(226, 188, 98, 0.34)';
    ctx.lineWidth = isGold ? 2.6 : 1.5;
    ctx.stroke();

    // Top inner specular highlight for crisp 3D glass feel
    ctx.beginPath();
    ctx.moveTo(x + r, y + 1.5);
    ctx.lineTo(x + w - r, y + 1.5);
    ctx.strokeStyle = isGold
      ? 'rgba(255, 250, 224, 0.65)'
      : isGreen
        ? 'rgba(255, 255, 255, 0.55)'
        : 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Set a font at targetPx, shrinking only until `text` fits within
   * maxWidth (round 3.1: Urdu Nastaliq is bigger now but must still fit
   * its row/box — the title, the row names and the strips shrink to fit
   * rather than overflowing or getting cut). Never grows above
   * targetPx. Returns the size used. The board is cached between
   * renders (see render()), so a webfont arriving late is picked up
   * by the fonts.ready cache invalidation in the constructor, and the
   * measurements are exact from then on.
   */
  _fitFont(ctx, text, targetPx, maxWidth, family, weight = 700) {
    let px = targetPx;
    while (px > 12) {
      ctx.font = `${weight} ${px}px ${family}`;
      if (ctx.measureText(text).width <= maxWidth) break;
      px -= 2;
    }
    ctx.font = `${weight} ${px}px ${family}`;
    return px;
  }

  /**
   * Cache key for the full board: everything that can change the
   * board EXCEPT the countdown seconds. The countdown text (and the
   * minute count behind it) changes every second; the rest only
   * changes at prayer/window boundaries, language switches or
   * timetable-entry changes. `isSoon` (<= 20 min) is in the key
   * because it flips the countdown bar gold; the raw minute count is
   * not, so a minute ticking over does not force a full redraw. The
   * template-loaded flag is in the key so a late template load still
   * repaints the board instead of staying on the fallback colour.
   */
  _renderKey(state) {
    const t = state.times || {};
    const log = state.todayLog || {};
    return JSON.stringify([
      state.lang,
      !!state.isFriday,
      state.mosqueName || '',
      state.subtitle || '',
      t.fajr, t.zuhr, t.asr, t.maghrib, t.ishaa,
      log.fajr || '', log.zuhr || '', log.asr || '', log.maghrib || '', log.ishaa || '',
      state.currentPrayerKey || '',
      state.nextPrayerKey || '',
      (state.changedPrayerKeys || []).slice().sort().join(','),
      state.tahajjudTime || '',
      state.fajrAstroTime || '',
      !!state.isTahajjudActive,
      state.sunrise || '',
      state.zenith || '',
      state.sunset || '',
      state.minutesRemaining !== null && state.minutesRemaining !== undefined
        ? state.minutesRemaining <= 20
        : null,
      this.templateLoaded
    ]);
  }

  /** Raised 3D Tahajjud pill (y 910..958 on the 896x1200 board). */
  _drawTahajjudPill(ctx, state, ur, NASTALIQ) {
    const W = this.width;
    const tahY = 934;
    this._draw3DBox(ctx, 134, tahY - 24, W - 268, 48, 24, state.isTahajjudActive ? 'gold' : 'normal');
    ctx.textAlign = 'center';
    ctx.fillStyle = state.isTahajjudActive ? '#ffffff' : '#f2d37c';
    const tahText = ur
      ? state.isTahajjudActive
        ? `✦ تہجد جاری ہے  •  شروع ${state.tahajjudTime}`
        : `✦ تہجد ${state.tahajjudTime}  •  فجر ${state.fajrAstroTime || state.times.fajr}`
      : state.isTahajjudActive
        ? `✦ TAHAJJUD ACTIVE  •  Started ${state.tahajjudTime}`
        : `✦ Tahajjud ${state.tahajjudTime}  •  Fajr Dawn ${state.fajrAstroTime || state.times.fajr}`;
    if (ur) {
      // Tahajjud Urdu 22px -> 26px (round 3.1), fit to the pill width.
      this._fitFont(ctx, tahText, 26, 600, NASTALIQ);
    } else {
      ctx.font = '700 24px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    }
    ctx.fillText(tahText, W / 2, tahY + 1);
  }

  /** Sunrise • Zenith • Sunset strip (y ~987..1020). */
  _drawSunStrip(ctx, state, ur, NASTALIQ) {
    const W = this.width;
    const sunY = 998;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ebd083';
    if (ur) {
      // Sun strip Urdu 20px -> 24px (round 3.1), fit to the board width.
      const sunText = `طلوع آفتاب ${state.sunrise}  •  زوال ${state.zenith || '--:--'}  •  غروب آفتاب ${state.sunset}`;
      this._fitFont(ctx, sunText, 24, 820, NASTALIQ);
      ctx.fillText(sunText, W / 2, sunY);
    } else {
      ctx.font = '700 22px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
      ctx.fillText(
        `Sunrise ${state.sunrise}  •  Zenith ${state.zenith || '--:--'}  •  Sunset ${state.sunset}`,
        W / 2,
        sunY
      );
    }
  }

  /** Live 3D countdown bar (y 1030..1086). */
  _drawCountdownBar(ctx, state, ur, NASTALIQ) {
    const W = this.width;
    const cdY = 1058;
    const isSoon = state.minutesRemaining !== null && state.minutesRemaining <= 20;
    this._draw3DBox(ctx, 134, cdY - 28, W - 268, 56, 28, isSoon ? 'gold' : 'normal');
    ctx.textAlign = 'center';
    ctx.fillStyle = isSoon ? '#ffffff' : '#fae39c';
    // Urdu mode: Nastaliq first in the stack so the Urdu words in the
    // countdown ("اگلی نماز: ظہر — …") render in Nastaliq at 29px instead
    // of a small system fallback; Latin digits keep Inter.
    ctx.font = ur
      ? `800 29px ${NASTALIQ}, -apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", sans-serif`
      : '800 29px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", sans-serif';
    ctx.fillText(state.countdownText || 'Next: Fajr — 00:00:00', W / 2, cdY + 1);
  }

  /**
   * Board countdown text at MINUTE resolution. The HUD countdown
   * (main.js, DOM textContent) keeps ticking every second — that is
   * cheap. But the board's countdown bar is drawn into the WebGL
   * texture: if it changed every second, the texture was re-uploaded
   * and its full mipmap pyramid regenerated every second, forever —
   * the per-second GPU stall behind the lag on phones. Stripping the
   * trailing seconds ("Next: Fajr — 7h 47m 09s" -> "7h 47m") means
   * the board only changes when the minute rolls over, so the
   * texture work drops ~60x. The format is the same in EN and Urdu
   * (Latin digits, trailing " NNs"), so one regex covers both.
   */
  static _minuteText(t) {
    return typeof t === 'string' ? t.replace(/ \d{2}s$/, '') : t;
  }

  /**
   * Lightweight per-second update: redraw ONLY the countdown band
   * (y 960..1120 — Tahajjud pill, sun strip, countdown bar) instead
   * of the whole 896x1200 board. The template is opaque, so painting
   * its band first erases the old bar/text exactly; the three elements
   * are then redrawn in the same order as the full render, so the
   * result is pixel-identical to a full redraw for this band (the
   * 'Ishaa' row's shadow ends above it, nothing else draws in it).
   * Bumps `version` and sets `dirtyRect` so the scene can do a
   * partial texture upload. Returns false when the text did not
   * change — the canvas is untouched, so the scene skips the upload
   * entirely. main.js keeps calling render() every second; render()
   * routes here when the full-render key is unchanged.
   */
  updateCountdown(countdownText, minutesRemaining) {
    // Minute resolution on the board (see _minuteText): most seconds
    // the text is unchanged, so return false and the scene skips the
    // texture upload entirely.
    countdownText = BoardCanvasRenderer._minuteText(countdownText);
    if (!this._lastState) return false;
    if (countdownText === this._lastCountdownText) return false;
    const state = { ...this._lastState, countdownText, minutesRemaining };
    const ur = state.lang === 'ur';
    const NASTALIQ = '"Noto Nastaliq Urdu", "Jameel Noori Nastaleeq", serif';
    const ctx = this.ctx;
    const W = this.width;
    const y = this._bandY;
    const h = this._bandH;
    if (this.templateLoaded) {
      ctx.drawImage(this.templateImg, 0, y, W, h, 0, y, W, h);
    } else {
      ctx.fillStyle = '#062c33';
      ctx.fillRect(0, y, W, h);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    this._drawTahajjudPill(ctx, state, ur, NASTALIQ);
    this._drawSunStrip(ctx, state, ur, NASTALIQ);
    this._drawCountdownBar(ctx, state, ur, NASTALIQ);
    // Copy the band for the scene's partial texture upload.
    const sctx = this.stripCanvas.getContext('2d');
    sctx.clearRect(0, 0, W, h);
    sctx.drawImage(this.canvas, 0, y, W, h, 0, 0, W, h);
    this._lastCountdownText = countdownText;
    this._lastState = state;
    this.version++;
    this.dirtyRect = { x: 0, y, w: W, h };
    return true;
  }

  render(state) {
    // Full redraw only when the render key changed; otherwise only
    // the countdown seconds move (updateCountdown, once a second).
    // Returns true when the canvas actually changed.
    const key = this._renderKey(state);
    if (key === this._lastRenderKey) {
      return this.updateCountdown(state.countdownText, state.minutesRemaining);
    }
    // Full redraw: draw the board countdown at minute resolution too,
    // so _lastCountdownText/_lastState stay consistent with what
    // updateCountdown() compares against (see _minuteText).
    state = { ...state, countdownText: BoardCanvasRenderer._minuteText(state.countdownText) };
    const ctx = this.ctx;
    const W = this.width;
    const H = this.height;
    // Urdu mode: prayer names in Nastaliq with correct shaping, rows
    // mirrored (name right-aligned, time left-aligned).
    const ur = state.lang === 'ur';
    const isFriday = !!state.isFriday;
    const UR_NAMES = { fajr: 'فجر', zuhr: isFriday ? 'جمعہ' : 'ظہر', asr: 'عصر', maghrib: 'مغرب', ishaa: 'عشاء' };
    const NASTALIQ = '"Noto Nastaliq Urdu", "Jameel Noori Nastaleeq", serif';

    ctx.clearRect(0, 0, W, H);
    if (this.templateLoaded) {
      ctx.drawImage(this.templateImg, 0, 0, W, H);
    } else {
      ctx.fillStyle = '#062c33';
      ctx.fillRect(0, 0, W, H);
    }

    // Header inside the golden mihrab arch
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#ffffff';
    if (ur) {
      // Board title is the biggest Urdu on the board (62px vs 46px row
      // names, round 3.1) — shrunk to fit the arch if it ever runs wide,
      // and nudged 4px up so the taller Nastaliq clears the mosque name.
      this._fitFont(ctx, 'اوقاتِ نماز', 62, 640, NASTALIQ);
      ctx.fillText('اوقاتِ نماز', W / 2, 300);
    } else {
      ctx.font = '800 58px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", sans-serif';
      ctx.fillText('PRAYER TIMES', W / 2, 304);
    }
    ctx.restore();

    ctx.fillStyle = '#f2d37c';
    ctx.font = '700 33px "Cinzel", Georgia, serif';
    ctx.fillText(state.mosqueName || 'Baitul Ghaffār', W / 2, 356);

    ctx.fillStyle = 'rgba(242, 218, 152, 0.94)';
    ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
    ctx.fillText(state.subtitle || '5420 Kirby Rd • Effective Dec 25', W / 2, 392);

    // 5 Prayer rows in raised 3D boxes with bold names & times
    const rows = [
      { key: 'fajr',    label: ur ? UR_NAMES.fajr : 'Fajr',    time: state.times.fajr,    icon: 'crescent' },
      { key: 'zuhr',    label: ur ? UR_NAMES.zuhr : isFriday ? "Jumu'ah" : 'Zuhr', time: state.times.zuhr,    icon: 'sun' },
      { key: 'asr',     label: ur ? UR_NAMES.asr : "'Asr",    time: state.times.asr,     icon: 'suncloud' },
      { key: 'maghrib', label: ur ? UR_NAMES.maghrib : 'Maghrib', time: state.times.maghrib, icon: 'sunset' },
      { key: 'ishaa',   label: ur ? UR_NAMES.ishaa : "'Ishaa'", time: state.times.ishaa,   icon: 'crescent' }
    ];

    const startY = 468;
    const rowGap = 94;
    const boxLeft = 124;
    const boxWidth = W - 248;
    const boxHeight = 78;

    rows.forEach((row, idx) => {
      const y = startY + idx * rowGap;
      // Row colours (Musty's design): the prayer whose time changed in
      // this week's update gets the full-bar gold fill; the CURRENT prayer
      // gets a full-bar light green fill with the NOW pill. If one prayer
      // is both, green wins. The NEXT prayer gets no fill at all — it is
      // shown only by the "Next: …" pill / countdown bar.
      const isCurrent = state.currentPrayerKey === row.key;
      const isChanged =
        !isCurrent && (state.changedPrayerKeys || []).includes(row.key);
      const variant = isCurrent ? 'green' : isChanged ? 'gold' : 'normal';
      // Dark green ink on the light green row (white would wash out);
      // white everywhere else. Icons go dark green on the green row.
      const ink = isCurrent ? '#0b3d1e' : '#ffffff';

      this._draw3DBox(ctx, boxLeft, y - boxHeight / 2, boxWidth, boxHeight, 24, variant);

      if (isCurrent) {
        // "NOW" pill sitting on the top-right edge of the box — gold pill
        // with dark text so it stays readable on the light green.
        const pillW = 82;
        const pillH = 22;
        const pillX = boxLeft + boxWidth - pillW - 18;
        const pillY = y - boxHeight / 2 - pillH / 2;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.45)';
        ctx.shadowBlur = 6;
        ctx.shadowOffsetY = 3;
        this._drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 11);
        ctx.fillStyle = '#e8c05c';
        ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.fillStyle = '#072025';
        ctx.font = ur
          ? `700 15px ${NASTALIQ}`
          : '800 14px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ur ? 'ابھی' : 'NOW', pillX + pillW / 2, pillY + pillH / 2 + 1);
        ctx.restore();
      }

      // Subtle completion checkmark on the outer corner when prayed today
      const prayedMode = state.todayLog && state.todayLog[row.key];
      if (prayedMode) {
        const badgeR = 15;
        const badgeX = ur ? boxLeft + boxWidth - 6 : boxLeft + 6;
        const badgeY = y - boxHeight / 2 + 6;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.45)';
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.arc(badgeX, badgeY, badgeR, 0, Math.PI * 2);
        ctx.fillStyle = prayedMode === 'mosque' ? '#6fd48e' : '#e8c05c';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#06252a';
        ctx.stroke();
        ctx.fillStyle = '#06252a';
        ctx.font = '800 18px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(prayedMode === 'mosque' ? '★' : '✓', badgeX, badgeY + 1);
        ctx.restore();
      }

      // Bold Prayer Name — Urdu mode mirrors the row: name right-aligned,
      // time left-aligned (proper RTL board); the icon stays centred.
      ctx.save();
      ctx.shadowColor = isCurrent ? 'rgba(0,0,0,0.18)' : 'rgba(0,0,0,0.42)';
      ctx.shadowBlur = isCurrent ? 4 : 6;
      ctx.fillStyle = ink;
      if (ur) {
        ctx.textAlign = 'right';
        // Row names 34px -> 46px (round 3.1), shrunk to fit the name slot
        // (right edge at boxLeft+boxWidth-34, icon starts near W/2+44).
        this._fitFont(ctx, row.label, 46, 260, NASTALIQ);
        ctx.fillText(row.label, boxLeft + boxWidth - 34, y + 2);
      } else {
        ctx.textAlign = 'left';
        ctx.font = '700 45px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", sans-serif';
        ctx.fillText(row.label, boxLeft + 34, y + 2);
      }
      ctx.restore();

      // Center Golden Icon (dark green on the light green current row).
      const iconX = W / 2 - 22;
      if (row.icon === 'crescent') this._drawCrescentIcon(ctx, iconX, y, 20, isCurrent);
      else if (row.icon === 'sun') this._drawSunIcon(ctx, iconX, y, 14, isCurrent);
      else if (row.icon === 'suncloud') this._drawSunCloudIcon(ctx, iconX, y, isCurrent);
      else if (row.icon === 'sunset') this._drawSunsetIcon(ctx, iconX, y, isCurrent);

      // Bold Time — Urdu mode: left-aligned; a combined time shows a
      // single Urdu line ("ظہر کے ساتھ" / "مغرب کے ساتھ").
      ctx.save();
      ctx.shadowColor = isCurrent ? 'rgba(0,0,0,0.18)' : 'rgba(0,0,0,0.42)';
      ctx.shadowBlur = isCurrent ? 4 : 6;
      const isCombined = String(row.time).toLowerCase().includes('combined');
      if (ur) {
        ctx.textAlign = 'left';
        if (isCombined) {
          ctx.fillStyle = ink;
          // Combined-time Urdu 24px -> 30px (round 3.1), fit to the time
          // slot (left edge at boxLeft+32, icon starts near W/2-44).
          // On Fridays 'Asr is combined with Jumu'ah, not Zuhr.
          const combinedUr =
            row.key === 'asr' ? (isFriday ? 'جمعہ کے ساتھ' : 'ظہر کے ساتھ') : 'مغرب کے ساتھ';
          this._fitFont(ctx, combinedUr, 30, 230, NASTALIQ);
          ctx.fillText(combinedUr, boxLeft + 32, y + 2);
        } else {
          ctx.fillStyle = ink;
          ctx.font = '800 45px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", sans-serif';
          ctx.fillText(row.time, boxLeft + 32, y + 2);
        }
      } else {
        ctx.textAlign = 'right';
        if (isCombined) {
          ctx.fillStyle = ink;
          ctx.font = '700 26px -apple-system, BlinkMacSystemFont, "Inter", sans-serif';
          const parts = String(row.time).replace('Combined with ', 'Combined\nwith ').split('\n');
          if (parts.length === 2) {
            ctx.fillText(parts[0], boxLeft + boxWidth - 32, y - 13);
            ctx.fillText(parts[1], boxLeft + boxWidth - 32, y + 17);
          } else {
            ctx.fillText(row.time, boxLeft + boxWidth - 32, y);
          }
        } else {
          ctx.fillStyle = ink;
          ctx.font = '800 45px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", sans-serif';
          ctx.fillText(row.time, boxLeft + boxWidth - 32, y + 2);
        }
      }
      ctx.restore();
    });

    // Raised 3D Tahajjud Pill
    this._drawTahajjudPill(ctx, state, ur, NASTALIQ);

    // Sunrise • Zenith • Sunset Strip
    this._drawSunStrip(ctx, state, ur, NASTALIQ);

    // Live 3D Countdown Bar
    this._drawCountdownBar(ctx, state, ur, NASTALIQ);

    this._lastRenderKey = key;
    this._lastCountdownText = state.countdownText;
    this._lastState = state;
    this.version++;
    this.dirtyRect = null;
    return true;
  }
}
