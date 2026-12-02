/**
 * Photorealistic 3D Parallax Mosque Environment
 * Uses 4 pixel-aligned photorealistic architectural renders (Night, Sunrise, Daylight, Sunset)
 * generated directly from IMG_4785.jpg, smoothly crossfading with real time of day,
 * with exact CSS matrix3d projective homography pinning the live ornate Baitul Ghaffār
 * display board seamlessly inside the 3D bronze wall frame + subtle 3D breathing camera motion.
 */

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Solve 8x8 linear system to compute exact 2D projective homography -> CSS matrix3d()
 * mapping rectangle (0,0)-(w,h) to arbitrary screen quad (x0,y0)..(x3,y3).
 */
function computeMatrix3d(w, h, dst) {
  const src = [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h]
  ];
  const A = [];
  const b = [];
  for (let i = 0; i < 4; i++) {
    const [sx, sy] = src[i];
    const [dx, dy] = dst[i];
    A.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy]);
    b.push(dx);
    A.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy]);
    b.push(dy);
  }
  // Gaussian elimination with partial pivoting
  const n = 8;
  for (let i = 0; i < n; i++) {
    let maxRow = i;
    for (let k = i + 1; k < n; k++) {
      if (Math.abs(A[k][i]) > Math.abs(A[maxRow][i])) maxRow = k;
    }
    [A[i], A[maxRow]] = [A[maxRow], A[i]];
    [b[i], b[maxRow]] = [b[maxRow], b[i]];
    const pivot = A[i][i] || 1e-12;
    for (let j = i; j < n; j++) A[i][j] /= pivot;
    b[i] /= pivot;
    for (let k = 0; k < n; k++) {
      if (k === i) continue;
      const f = A[k][i];
      for (let j = i; j < n; j++) A[k][j] -= f * A[i][j];
      b[k] -= f * b[i];
    }
  }
  const [h11, h12, h13, h21, h22, h23, h31, h32] = b;
  // Column-major 4x4 CSS matrix3d
  return `matrix3d(${h11},${h21},0,${h31},${h12},${h22},0,${h32},0,0,1,0,${h13},${h23},0,1)`;
}

export class MosqueScene {
  constructor(container, boardCanvas, imagePaths = null) {
    this.container = container;
    this.boardCanvas = boardCanvas;
    this.motionEnabled = true;
    this.pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
    this.dragOffset = { x: 0, y: 0 };
    this.isDragging = false;
    this.lastPointer = { x: 0, y: 0 };
    this.startTime = performance.now();

    this.paths = imagePaths || {
      night: './images/mosque_night.jpg',
      sunrise: './images/mosque_sunrise.jpg',
      daylight: './images/mosque_daylight.jpg',
      sunset: './images/mosque_sunset.jpg'
    };

    // View modes: 'room' (default: whole mosque room, both arched windows
    // visible, zoomed in just a little past a bare fit) and 'board'
    // (zoomed in on the prayer board).
    this.viewMode = 'room';
    // Notified whenever the view mode changes (HUD button label follows it).
    this.onViewModeChange = null;
    // Focus zoom while a prayer detail sheet is open (1 = normal).
    this.zoomTarget = 1;
    this.zoomCurrent = 1;
    // In-flight JS view-transition animation frame (null when idle).
    this._viewAnimId = null;
    // Timer fallback for the view transition (null when idle): if animation
    // frames stop arriving, the transition still lands on its target.
    this._viewFallbackId = null;
    // Generation counter for view transitions: a stale step callback from
    // an earlier (cancelled or fallback-finished) transition is ignored.
    this._viewTransitionGen = 0;
    // Tap (not drag) on a prayer row on the board: set by main.js.
    this.onBoardTap = null;
    this._tap = { x: 0, y: 0, time: 0, moved: false };
    // Prayer rows on the board canvas (same geometry as boardCanvas.render):
    // startY 468, gap 94, height 78, canvas 896x1200.
    this.boardRows = [
      { key: 'fajr', centerY: 468 },
      { key: 'zuhr', centerY: 562 },
      { key: 'asr', centerY: 656 },
      { key: 'maghrib', centerY: 750 },
      { key: 'ishaa', centerY: 844 }
    ];

    // Exact normalized inner corners of the dark screen panel inside the
    // bronze frame, measured DIRECTLY from each photo (pixel luminance
    // edge-fitting on the 896x1200 renders, then visually confirmed by
    // overlaying the quad on each photo — the green quad hugs the panel
    // on all four). The four renders are NOT aligned: the panel sits
    // lowest in daylight (top y 0.281), then sunrise (0.268), sunset
    // (0.253), night (0.245). Each photo gets its own measured quad;
    // updateLighting blends them by the same weights as the crossfade
    // so the card glides with the frame and FILLS it in every photo.
    // Left/right panel edges are x 0.4196 / 0.7400 in every photo.
    // (Round 3.1 tried ONE shared quad — the intersection of the four
    // frames — so the card would never move, but Musty rejected it:
    // the card came out ~10% too small with a big empty dark strip
    // below it. Round 3.3 reverts to per-photo quads, his explicit
    // trade-off: the card fills the frame, and follows the frame when
    // the photo changes between day and night.)
    this.quadByPhoto = {
      daylight: [
        [0.4196, 0.2808], // Top-Left     (376, 337) px
        [0.7400, 0.2308], // Top-Right    (663, 277) px
        [0.7400, 0.6125], // Bottom-Right (663, 735) px
        [0.4196, 0.6233] // Bottom-Left  (376, 748) px
      ],
      sunrise: [
        [0.4196, 0.2683], // (376, 322) px
        [0.7400, 0.2167], // (663, 260) px
        [0.7400, 0.6200], // (663, 744) px
        [0.4196, 0.6317] // (376, 758) px
      ],
      sunset: [
        [0.4196, 0.2533], // (376, 304) px
        [0.7400, 0.1925], // (663, 231) px
        [0.7400, 0.5850], // (663, 702) px
        [0.4196, 0.5967] // (376, 716) px
      ],
      night: [
        [0.4196, 0.2450], // (376, 294) px
        [0.7400, 0.1942], // (663, 233) px
        [0.7400, 0.5783], // (663, 694) px
        [0.4196, 0.5908] // (376, 709) px
      ]
    };
    // Current blended quad (starts at daylight).
    this.quadNorm = this.quadByPhoto.daylight;

    this._buildDOM();
    this._layoutStage();
    this._bindEvents();
    this._animate();
  }

  _buildDOM() {
    this.container.innerHTML = '';
    this.container.style.position = 'fixed';
    this.container.style.inset = '0';
    this.container.style.overflow = 'hidden';
    this.container.style.perspective = '1200px';
    this.container.style.background = '#080e16';

    // 3D Stage wrapper that gently breathes & tilts in 3D space
    this.stage = document.createElement('div');
    this.stage.style.position = 'absolute';
    this.stage.style.left = '50%';
    this.stage.style.top = '50%';
    this.stage.style.transformStyle = 'preserve-3d';
    this.stage.style.willChange = 'transform';
    // No CSS transitions on the stage: view changes are animated in JS
    // (_startViewTransition) so the board homography is recomputed from the
    // exact stage size every frame — the card never slides off the frame
    // mid-zoom. (CSS transitions used to interpolate the stage size and the
    // board matrix independently, so the card drifted off-frame mid-zoom.)
    this.stage.style.transition = 'none';
    this.container.appendChild(this.stage);

    // 4 stacked photorealistic time-of-day layers
    this.layers = {};
    for (const key of ['night', 'sunrise', 'daylight', 'sunset']) {
      const img = document.createElement('img');
      img.src = this.paths[key];
      img.alt = `Mosque interior ${key}`;
      img.draggable = false;
      img.style.position = 'absolute';
      img.style.inset = '0';
      img.style.width = '100%';
      img.style.height = '100%';
      img.style.objectFit = 'fill';
      img.style.pointerEvents = 'none';
      img.style.opacity = key === 'sunset' ? '1' : '0';
      img.style.transition = 'opacity 0.25s linear';
      this.stage.appendChild(img);
      this.layers[key] = img;
    }

    // Perspective-mapped live ornate display board canvas inside the bronze frame
    this.boardWrap = document.createElement('div');
    this.boardWrap.style.position = 'absolute';
    this.boardWrap.style.left = '0';
    this.boardWrap.style.top = '0';
    this.boardWrap.style.width = `${this.boardCanvas.width}px`;
    this.boardWrap.style.height = `${this.boardCanvas.height}px`;
    this.boardWrap.style.transformOrigin = '0 0';
    this.boardWrap.style.pointerEvents = 'none';
    this.boardWrap.style.overflow = 'hidden';

    this.boardCanvas.style.width = '100%';
    this.boardCanvas.style.height = '100%';
    this.boardCanvas.style.display = 'block';
    this.boardWrap.appendChild(this.boardCanvas);

    // Subtle glass sheen overlay on the screen so it blends into the photorealistic room lighting
    this.glare = document.createElement('div');
    this.glare.style.position = 'absolute';
    this.glare.style.inset = '0';
    this.glare.style.background =
      'linear-gradient(125deg, rgba(255,244,214,0.12) 0%, rgba(255,255,255,0.0) 42%, rgba(0,0,0,0.08) 100%)';
    this.glare.style.pointerEvents = 'none';
    this.boardWrap.appendChild(this.glare);

    this.stage.appendChild(this.boardWrap);

    // Transparent hit layer over the board, using the SAME matrix3d
    // homography as boardWrap, with 5 invisible rows at the same canvas
    // row positions as boardCanvas.render. Taps on a row open that prayer;
    // drags still pan the camera (see _bindEvents tap-vs-drag check).
    this.hitLayer = document.createElement('div');
    this.hitLayer.style.position = 'absolute';
    this.hitLayer.style.left = '0';
    this.hitLayer.style.top = '0';
    this.hitLayer.style.width = `${this.boardCanvas.width}px`;
    this.hitLayer.style.height = `${this.boardCanvas.height}px`;
    this.hitLayer.style.transformOrigin = '0 0';
    this.hitLayer.style.pointerEvents = 'auto';
    this.hitLayer.style.background = 'transparent';
    // No CSS transition: the hit layer's transform is recomputed in JS
    // alongside the board (see _refreshBoardTransform).
    this.hitLayer.style.transition = 'none';
    this.hitRows = this.boardRows.map((row) => {
      const el = document.createElement('div');
      el.dataset.prayerRow = row.key;
      el.style.position = 'absolute';
      el.style.left = '0';
      el.style.width = '100%';
      el.style.top = `${((row.centerY - 39) / this.boardCanvas.height) * 100}%`;
      el.style.height = `${(78 / this.boardCanvas.height) * 100}%`;
      el.style.background = 'transparent';
      el.style.cursor = 'pointer';
      this.hitLayer.appendChild(el);
      return { key: row.key, el };
    });

    this.stage.appendChild(this.hitLayer);
  }

  /** Switch between 'room' (default) and 'board' (close-up). Animated in JS. */
  setViewMode(mode) {
    if (mode !== 'board' && mode !== 'room') return;
    if (mode === this.viewMode) {
      this._layoutStage();
      return;
    }
    this.viewMode = mode;
    if (mode === 'room') this.setFocusZoom(1);
    this._startViewTransition();
    this.onViewModeChange?.();
  }

  toggleViewMode() {
    this.setViewMode(this.viewMode === 'room' ? 'board' : 'room');
    return this.viewMode;
  }

  isRoomView() {
    return this.viewMode === 'room';
  }

  /** Temporary extra zoom on the board while a prayer detail sheet is open. */
  setFocusZoom(factor) {
    this.zoomTarget = factor;
  }

  /**
   * Pure layout computation for a view mode: stage size + centering margins.
   * Room view fits the whole 896x1200 photo, zoomed in just a little past
   * a bare fit (ROOM_ZOOM) so the room feels close while both arched
   * windows stay fully visible. Board view zooms closer (~1.26x) centered
   * on the display board.
   */
  _computeLayout(mode) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const imgAspect = 896 / 1200; // 0.7467
    let stageW, stageH, marginL, marginT;
    if (mode === 'room') {
      const ROOM_ZOOM = 1.06;
      if (vw / vh > imgAspect) {
        stageH = vh * ROOM_ZOOM;
        stageW = stageH * imgAspect;
      } else {
        stageW = vw * ROOM_ZOOM;
        stageH = stageW / imgAspect;
      }
      marginL = -stageW / 2;
      marginT = -stageH / 2;
    } else {
      // Board view — GROW IN PLACE (round 3.1): the close-up zooms about
      // the card's own centre. The card centre stays where it is in Room
      // view; the stage is translated only the minimum needed to keep the
      // card fully visible with a margin on all sides (the safe area
      // clears the top bar and the bottom HUD). The card and the frame
      // move together — the card never slides sideways relative to the
      // frame — and the 3D perspective look is kept (no straightening or
      // flattening; Musty did not pick between the two close-up options,
      // so the conservative one is used).
      const q = this.quadNorm;
      const { cx: qcx, cy: qcy } = this._quadCenter();
      const qMinX = Math.min(q[0][0], q[3][0]);
      const qMaxX = Math.max(q[1][0], q[2][0]);
      const qMinY = Math.min(q[0][1], q[1][1]);
      const qMaxY = Math.max(q[2][1], q[3][1]);
      const qw = qMaxX - qMinX;
      const qh = qMaxY - qMinY;
      const boxW = vw * 0.8;
      const boxH = vh * 0.62;
      const stageWByW = boxW / qw;
      const stageWByH = (boxH / qh) * imgAspect;
      stageW = Math.min(stageWByW, stageWByH);
      stageH = stageW / imgAspect;
      // Room-view card centre (screen px): grow about this point.
      const room = this._computeLayout('room');
      const roomCx = vw / 2 + room.marginL + qcx * room.stageW;
      const roomCy = vh / 2 + room.marginT + qcy * room.stageH;
      // Card half-extents at board scale.
      const hw = (qw / 2) * stageW;
      const hh = (qh / 2) * stageH;
      // Safe area: clear of the top bar and the bottom HUD, 20px sides.
      const safe = { left: 20, right: vw - 20, top: 84, bottom: vh - 178 };
      // Translate only the minimum to keep the card fully visible; if it
      // cannot fit with a margin on an axis, centre it on that axis.
      const fitCentre = (c, half, lo, hi) => {
        if (c - half < lo) c = lo + half;
        if (c + half > hi) c = hi - half;
        if (c - half < lo || c + half > hi) c = (lo + hi) / 2;
        return c;
      };
      const cx = fitCentre(roomCx, hw, safe.left, safe.right);
      const cy = fitCentre(roomCy, hh, safe.top, safe.bottom);
      marginL = cx - qcx * stageW - vw / 2;
      marginT = cy - qcy * stageH - vh / 2;
    }
    return { stageW, stageH, marginL, marginT };
  }

  /** Centre of the card quad (bounding-box centre) in normalized coords. */
  _quadCenter() {
    const q = this.quadNorm;
    const minX = Math.min(q[0][0], q[3][0]);
    const maxX = Math.max(q[1][0], q[2][0]);
    const minY = Math.min(q[0][1], q[1][1]);
    const maxY = Math.max(q[2][1], q[3][1]);
    return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
  }

  /** Apply a computed layout and re-pin the board inside the bronze frame. */
  _applyLayout({ stageW, stageH, marginL, marginT }) {
    this.stageW = stageW;
    this.stageH = stageH;
    this.stage.style.width = `${stageW}px`;
    this.stage.style.height = `${stageH}px`;
    this.stage.style.marginLeft = `${marginL}px`;
    this.stage.style.marginTop = `${marginT}px`;
    // Scale/rotation pivot: ALWAYS the card's own centre — the room and
    // the board both zoom about the card, so the card never slides
    // sideways relative to the frame during a zoom (round 3.1, grow in
    // place). The pivot never moves between views, so there is nothing
    // to interpolate mid-transition.
    const { cx: qcx, cy: qcy } = this._quadCenter();
    this.stage.style.transformOrigin = `${(qcx * 100).toFixed(2)}% ${(qcy * 100).toFixed(2)}%`;
    this.container.style.background =
      'radial-gradient(circle at 50% 42%, #1d262b 0%, #070d14 75%)';
    this._refreshBoardTransform();
  }

  /** Apply the target layout for the current view mode immediately. */
  _layoutStage() {
    if (this._viewAnimId) {
      cancelAnimationFrame(this._viewAnimId);
      this._viewAnimId = null;
    }
    if (this._viewFallbackId) {
      clearTimeout(this._viewFallbackId);
      this._viewFallbackId = null;
    }
    this._applyLayout(this._computeLayout(this.viewMode));
  }

  /** Recompute the board homography from the current stage size + quad. */
  _computeBoardMatrix() {
    const dst = this.quadNorm.map(([nx, ny]) => [nx * this.stageW, ny * this.stageH]);
    return computeMatrix3d(this.boardCanvas.width, this.boardCanvas.height, dst);
  }

  /**
   * Re-pin the board (and its hit layer) inside the frame.
   * NEVER put a CSS transition on the board transform: the matrix must
   * follow the stage size exactly, every frame. Round 2 wrote
   * `transition = 'transform none'` here — but that is INVALID CSS, so
   * the browser silently ignored it and the board kept the stale
   * 'transform 0.25s linear' from the last photo crossfade. During a
   * board↔room zoom the matrix then lagged 0.25s behind the stage size
   * and the card visibly slid off the frame mid-zoom before catching up
   * — the slide Musty saw. Always 'none', plain. The quad blending in
   * updateLighting already animates smoothly, so the card glides with
   * the frame with no CSS transition at all.
   */
  _refreshBoardTransform() {
    const m = this._computeBoardMatrix();
    this.boardWrap.style.transition = 'none';
    this.boardWrap.style.transform = m;
    if (this.hitLayer) {
      this.hitLayer.style.transition = 'none';
      this.hitLayer.style.transform = m;
    }
  }

  /**
   * Animate a view change over 600ms. The stage size is interpolated and
   * the board matrix is recomputed from the EXACT intermediate size every
   * frame, so the blue card stays pinned inside the bronze frame for the
   * whole zoom instead of sliding off it mid-transition (which is what
   * happened when the stage size and the matrix were both CSS-transitioned
   * independently: the matrix interpolates linearly while the correct
   * homography is a rational function of stage size).
   */
  _startViewTransition() {
    if (this._viewAnimId) cancelAnimationFrame(this._viewAnimId);
    if (this._viewFallbackId) {
      clearTimeout(this._viewFallbackId);
      this._viewFallbackId = null;
    }
    const from = {
      stageW: this.stageW,
      stageH: this.stageH,
      marginL: parseFloat(this.stage.style.marginLeft) || 0,
      marginT: parseFloat(this.stage.style.marginTop) || 0
    };
    const to = this._computeLayout(this.viewMode);
    const start = performance.now();
    const dur = 600;
    const gen = ++this._viewTransitionGen;
    const step = (now) => {
      // Ignore a stale callback from a transition that has since been
      // superseded (cancelled, or finished by the timer fallback below).
      if (gen !== this._viewTransitionGen) return;
      const t = Math.min(1, (now - start) / dur);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      this._applyLayout({
        stageW: from.stageW + (to.stageW - from.stageW) * e,
        stageH: from.stageH + (to.stageH - from.stageH) * e,
        marginL: from.marginL + (to.marginL - from.marginL) * e,
        marginT: from.marginT + (to.marginT - from.marginT) * e
      });
      if (t < 1) {
        this._viewAnimId = requestAnimationFrame(step);
      } else {
        this._viewAnimId = null;
        if (this._viewFallbackId) {
          clearTimeout(this._viewFallbackId);
          this._viewFallbackId = null;
        }
        this._layoutStage(); // snap exactly to the final layout
      }
    };
    this._viewAnimId = requestAnimationFrame(step);
    // Safety net (round 3.4): the view change used to depend entirely on
    // animation frames. If frames stop arriving (throttled or occluded
    // browser), the toggle's label already flipped but the camera froze
    // mid-zoom — the desync in the functionality check. A timer still
    // fires, so land on the target framing instead of freezing.
    this._viewFallbackId = setTimeout(() => {
      this._viewFallbackId = null;
      if (this._viewAnimId !== null) {
        this._viewAnimId = null;
        this._viewTransitionGen++; // neutralise any late step callback
        this._layoutStage();
      }
    }, dur + 150);
  }

  /**
   * Smoothly blend the 4 photorealistic mosque renders (Night, Sunrise, Daylight, Sunset)
   * based on current time of day, sunrise, and sunset.
   */
  updateLighting(skyState, currentMinutes, sunriseMin, sunsetMin) {
    const m = ((currentMinutes % 1440) + 1440) % 1440;
    const noon = (sunriseMin + sunsetMin) / 2;

    let wNight = 0;
    let wSunrise = 0;
    let wDay = 0;
    let wSunset = 0;

    if (m < sunriseMin - 45 || m > sunsetMin + 65) {
      wNight = 1;
    } else if (m < sunriseMin + 20) {
      // Night -> Sunrise
      const t = smoothstep(sunriseMin - 45, sunriseMin + 20, m);
      wNight = 1 - t;
      wSunrise = t;
    } else if (m < sunriseMin + 110) {
      // Sunrise -> Daylight
      const t = smoothstep(sunriseMin + 20, sunriseMin + 110, m);
      wSunrise = 1 - t;
      wDay = t;
    } else if (m < sunsetMin - 85) {
      // Full Daylight
      wDay = 1;
    } else if (m < sunsetMin + 5) {
      // Daylight -> Sunset
      const t = smoothstep(sunsetMin - 85, sunsetMin + 5, m);
      wDay = 1 - t;
      wSunset = t;
    } else {
      // Sunset -> Night
      const t = smoothstep(sunsetMin + 5, sunsetMin + 65, m);
      wSunset = 1 - t;
      wNight = t;
    }

    // The four renders are not aligned: the panel sits lowest in daylight
    // (top y 0.281), then sunrise (0.268), sunset (0.253), night (0.245).
    // Blend the per-photo frame quads by the same weights as the crossfade,
    // and re-pin the card, so the blue card glides with the frame when the
    // day changes instead of sliding off it. (The frame stays put — the
    // card follows it. Round 3.3: this is Musty's explicit trade-off —
    // the card FILLS the frame in every photo, and moves slightly with
    // the frame on a day/night change, rather than staying still but
    // too small as the round-3.1 shared quad made it.)
    const blended = [0, 1, 2, 3].map((i) => [
      wNight * this.quadByPhoto.night[i][0] +
        wSunrise * this.quadByPhoto.sunrise[i][0] +
        wDay * this.quadByPhoto.daylight[i][0] +
        wSunset * this.quadByPhoto.sunset[i][0],
      wNight * this.quadByPhoto.night[i][1] +
        wSunrise * this.quadByPhoto.sunrise[i][1] +
        wDay * this.quadByPhoto.daylight[i][1] +
        wSunset * this.quadByPhoto.sunset[i][1]
    ]);
    const moved = blended.some(
      (pt, i) =>
        Math.abs(pt[0] - this.quadNorm[i][0]) > 0.0005 ||
        Math.abs(pt[1] - this.quadNorm[i][1]) > 0.0005
    );
    if (moved) {
      this.quadNorm = blended;
      // The per-frame recompute (view animation) or the immediate re-pin
      // here already uses the latest quad — no CSS transition on the
      // transform, ever (see _refreshBoardTransform).
      if (!this._viewAnimId) this._refreshBoardTransform();
    }

    // Stack opacities cleanly (night base = 1, upper layers crossfade on top)
    this.layers.night.style.opacity = '1';
    this.layers.sunrise.style.opacity = String(clamp(wSunrise, 0, 1));
    this.layers.daylight.style.opacity = String(clamp(wDay, 0, 1));
    this.layers.sunset.style.opacity = String(clamp(wSunset, 0, 1));

    // Adjust screen brightness slightly at night so it glows warmly without blinding
    const brightness = 0.92 + wDay * 0.08 + wSunset * 0.04;
    this.boardWrap.style.filter = `brightness(${brightness.toFixed(2)})`;
  }

  refreshBoardTexture() {
    // Canvas is rendered directly in the DOM, no GPU upload needed!
  }

  resetCamera() {
    this.dragOffset.x = 0;
    this.dragOffset.y = 0;
    // "Reset 3D Camera View" must actually return to the room framing
    // (round 3.4: it used to only zero the drag offsets, so tapped in
    // board view it visibly did nothing). The focus zoom is reset too,
    // so a prayer-sheet zoom does not survive the reset.
    this.setFocusZoom(1);
    this.setViewMode('room');
  }

  setMotionEnabled(enabled) {
    this.motionEnabled = enabled;
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._layoutStage());

    this.container.addEventListener('pointerdown', (e) => {
      this.isDragging = true;
      this.lastPointer.x = e.clientX;
      this.lastPointer.y = e.clientY;
      // Tap candidate: a tap is pointerup within ~10px and <400ms with no drag.
      this._tap = { x: e.clientX, y: e.clientY, time: performance.now(), moved: false };
    });
    window.addEventListener('pointerup', (e) => {
      const wasDragging = this.isDragging;
      this.isDragging = false;
      if (!wasDragging || !this._tap) return;
      const dx = e.clientX - this._tap.x;
      const dy = e.clientY - this._tap.y;
      const dt = performance.now() - this._tap.time;
      if (!this._tap.moved && Math.hypot(dx, dy) <= 10 && dt < 400) {
        this._handleTap(e.clientX, e.clientY);
      }
    });
    window.addEventListener('pointermove', (e) => {
      this.pointer.targetX = (e.clientX / window.innerWidth) * 2 - 1;
      this.pointer.targetY = (e.clientY / window.innerHeight) * 2 - 1;
      if (this.isDragging) {
        if (this._tap && Math.hypot(e.clientX - this._tap.x, e.clientY - this._tap.y) > 10) {
          this._tap.moved = true;
        }
        this.dragOffset.x = clamp(this.dragOffset.x + (e.clientX - this.lastPointer.x) * 0.04, -5, 5);
        this.dragOffset.y = clamp(this.dragOffset.y + (e.clientY - this.lastPointer.y) * 0.03, -3, 3);
        this.lastPointer.x = e.clientX;
        this.lastPointer.y = e.clientY;
      }
    });
  }

  /**
   * Tap handling. Room view: any tap on the board zooms in to the close-up
   * (the board is too small there to pick a row). Board view: a tap on a
   * prayer row opens that prayer's detail sheet; a tap anywhere OUTSIDE
   * the board zooms back out to Room view. Drags never reach here
   * (tap-vs-drag check in _bindEvents: within ~10px and <400ms).
   */
  _handleTap(clientX, clientY) {
    const br = this.boardWrap.getBoundingClientRect();
    const inBoard =
      clientX >= br.left && clientX <= br.right && clientY >= br.top && clientY <= br.bottom;
    if (this.viewMode === 'room') {
      if (inBoard) this.setViewMode('board');
      return;
    }
    if (this.onBoardTap && this.hitRows) {
      for (const { key, el } of this.hitRows) {
        const r = el.getBoundingClientRect();
        if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
          this.onBoardTap(key);
          return;
        }
      }
    }
    if (!inBoard) this.setViewMode('room');
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    const t = (performance.now() - this.startTime) * 0.001;

    this.pointer.x += (this.pointer.targetX - this.pointer.x) * 0.05;
    this.pointer.y += (this.pointer.targetY - this.pointer.y) * 0.05;

    const breatheRotY = this.motionEnabled ? Math.sin(t * 0.35) * 1.9 : 0;
    const breatheRotX = this.motionEnabled ? Math.cos(t * 0.27) * 0.85 : 0;
    // Ease the focus zoom (prayer detail) toward its target each frame.
    this.zoomCurrent += (this.zoomTarget - this.zoomCurrent) * 0.07;
    const breatheScale =
      (this.motionEnabled ? 1.0 + Math.sin(t * 0.22) * 0.012 : 1.0) * this.zoomCurrent;

    const rotY = breatheRotY + this.pointer.x * 2.2 + this.dragOffset.x;
    const rotX = breatheRotX - this.pointer.y * 1.2 - this.dragOffset.y;
    const tx = -rotY * 2.8;
    const ty = rotX * 2.2;

    this.stage.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${breatheScale.toFixed(4)}) rotateY(${rotY.toFixed(2)}deg) rotateX(${rotX.toFixed(2)}deg)`;
  }
}
