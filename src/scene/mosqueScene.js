/**
 * Photorealistic 3D Parallax Mosque Environment
 * Uses 4 pixel-aligned photorealistic architectural renders (Night, Sunrise, Daylight, Sunset)
 * generated directly from IMG_4785.jpg, smoothly crossfading with real time of day,
 * with the live ornate Baitul Ghaffār display board drawn through a WebGL
 * texture (mipmaps + anisotropic filtering, so the fine gold lattice is
 * prefiltered and does not moiré) so it sits seamlessly inside the 3D
 * bronze wall frame + subtle 3D breathing camera motion. When WebGL2 is
 * unavailable the board falls back to a 2D-canvas pre-warp (horizontal-
 * strip blits through the exact projective homography).
 *
 * iOS WebKit note: the board used to be pinned with a CSS matrix3d homography.
 * WebKit's compositor renders a matrix3d as its affine part only — the
 * perspective divide is dropped — so on iPhones the card sheared into a
 * black triangle + cream triangle while desktop Chromium rendered the full
 * projective matrix correctly. The board now carries NO CSS 3D transform at
 * all (its pixels are warped on the GPU, which is engine-independent);
 * only the transparent hit layer still uses matrix3d, and that is fine
 * because only its layout geometry matters for hit-testing.
 */

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Solve the 8x8 linear system for the exact 2D projective homography
 * mapping rectangle (0,0)-(w,h) to arbitrary quad (x0,y0)..(x3,y3).
 * Returns the coefficients {h11,h12,h13,h21,h22,h23,h31,h32} of
 *   x' = (h11*x + h12*y + h13) / (h31*x + h32*y + 1)
 *   y' = (h21*x + h22*y + h23) / (h31*x + h32*y + 1)
 * (h31/h32 are the perspective terms: the part iOS WebKit's compositor
 * drops when a matrix3d is rasterized, which is why the visible board
 * no longer uses a CSS transform at all — see _warpBoard.)
 */
function solveHomography(w, h, dst) {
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
  return { h11, h12, h13, h21, h22, h23, h31, h32 };
}

/** The same homography as a CSS matrix3d() string (column-major 4x4). */
function computeMatrix3d(w, h, dst) {
  const { h11, h12, h13, h21, h22, h23, h31, h32 } = solveHomography(w, h, dst);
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
      night: './images/mosque_night.webp',
      sunrise: './images/mosque_sunrise.webp',
      daylight: './images/mosque_daylight.webp',
      sunset: './images/mosque_sunset.webp'
    };
    // JPG fallback for each photo (WebP undecodable on very old
    // browsers): derived from the path itself, so custom imagePaths
    // keep working.
    this._jpgFallback = {};
    for (const key of Object.keys(this.paths)) {
      this._jpgFallback[key] = this.paths[key].replace(/\.webp$/i, '.jpg');
    }

    // View modes: 'room' (default: whole mosque room, both arched windows
    // visible, zoomed in just a little past a bare fit), 'board' (zoomed
    // in on the prayer board) and 'closeup' (third zoom stage: the same
    // 3D room, zoomed about the card as far as it can go while the whole
    // board still fits cleanly inside the safe area — a bit of 3D, like
    // in the environment, not straight-on flat).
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
    // Tap queued while a view transition is in flight (see _handleTap):
    // replayed once the transition lands instead of being swallowed.
    this._pendingTap = null;
    // requestAnimationFrame loop state (see _animate / _pauseLoop /
    // _resumeLoop): the breathing/parallax loop stops when the page is
    // hidden and resumes on visible.
    this._animId = null;
    this._loopPaused = false;
    this._hiddenAt = 0;
    // Idle settle (lag fix, Dec 2026): the breathing loop used to run
    // at 60fps FOREVER, re-compositing the whole 3D stage (4 photos +
    // WebGL board) and re-blurring the fixed glass chrome on every
    // frame, even while the user just looked at the board — the
    // continuous cost behind the iPhone lag. Now the loop stops ~2s
    // after the last interaction/transition and the stage rests at
    // its final transform; any touch, drag, pointer move or view
    // change wakes it again (_wakeLoop). The breathing phase is kept
    // continuous across the idle gap (startTime shift, like the
    // hidden-tab resume) so waking never jumps the room.
    // Follow-up (Dec 2026): 6s was still too long while the user was
    // touching the screen — every pointermove reset the timer, so
    // the loop never settled during a drag/scroll. pointermove now
    // only wakes the loop for a real drag/contact (see _bindEvents),
    // breathing freezes while dragging, and the settle is 2s.
    this._lastUserActivity = performance.now();
    this._loopIdle = false;
    this._stoppedAt = 0;
    // Last lighting weights actually applied (updateLighting is
    // change-only — see there) and last stage transform string
    // applied (see _animate).
    this._lastLighting = null;
    this._lastTransform = null;
    // Last board-renderer version uploaded as a texture (see
    // refreshBoardTexture): the texture is only re-uploaded when the
    // source canvas actually changed.
    this._boardCanvasVersion = -1;
    // Tap (not drag) on a prayer row on the board: set by main.js.
    this.onBoardTap = null;
    // Tap on the board in Board view that hits no prayer row: set by
    // main.js — advances to the close-up view (third zoom stage).
    this.onBoardTapMiss = null;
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
      // WebP with JPG fallback: if the WebP cannot be decoded, swap
      // once to the JPG (the guard stops a loop if that fails too).
      img.onerror = () => {
        if (img.dataset.jpgFallback) return;
        img.dataset.jpgFallback = '1';
        img.src = this._jpgFallback[key];
      };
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

    // Live ornate display board, drawn through a WebGL texture (see
    // _initBoardGL / _warpBoardGL): the source board canvas
    // (boardCanvas, 896x1200, kept OFFSCREEN — it is never appended to
    // the DOM) is uploaded as a mipmapped, anisotropic texture and the
    // destination quad is drawn as two triangles whose vertices carry
    // the homography denominator as gl_Position.w, so the GPU's
    // perspective-correct interpolation reproduces the exact projective
    // homography and the fine gold lattice is prefiltered instead of
    // aliasing into moiré lines (the 2D-canvas strip warp had no
    // mipmaps). The board itself carries NO CSS 3D transform: iOS
    // WebKit's compositor drops the perspective terms of a matrix3d
    // homography and renders only its affine part, which sheared the
    // card into a black/cream triangle pair on iPhones while desktop
    // Chromium rendered the full projective matrix correctly. When
    // WebGL2 is unavailable _warpBoard falls back to the 2D strip
    // warp. The wrapper is a plain, untransformed div positioned on
    // the quad's bounding box (position/size set by
    // _refreshBoardTransform).
    this.boardWrap = document.createElement('div');
    this.boardWrap.style.position = 'absolute';
    this.boardWrap.style.pointerEvents = 'none';
    this.boardWrap.style.overflow = 'hidden';

    this.displayCanvas = document.createElement('canvas');
    this.displayCanvas.style.width = '100%';
    this.displayCanvas.style.height = '100%';
    this.displayCanvas.style.display = 'block';
    this.boardWrap.appendChild(this.displayCanvas);
    // WebGL board path (the moiré fix) — null when WebGL2 is
    // unavailable or setup fails, and _warpBoard then uses the 2D
    // strip warp, so the board still draws everywhere.
    this._boardGL = this._initBoardGL();
    this.displayCtx = this._boardGL ? null : this.displayCanvas.getContext('2d');
    // Source-content generation: refreshBoardTexture() bumps it; the
    // GL path re-uploads the texture only when it changes (geometry-
    // only re-warps reuse the uploaded texture).
    this._boardContentGen = 0;
    this._boardTexGen = -1;
    // Current warp geometry (homography + quad bbox), set by
    // _refreshBoardTransform; null until the first layout.
    this._warpH = null;
    this._warpBox = null;
    this._warpKey = null;
    // Prohibited-times bar on the WALL ABOVE the board: its own source
    // canvas (896x96), display wrapper/canvas, warp homography + bbox,
    // and the currently shown translated text (null = hidden).
    this._barText = null;
    this._barUr = false;
    this._barH = null;
    this._barBox = null;

    // Subtle glass sheen overlay on the screen so it blends into the photorealistic room lighting
    this.glare = document.createElement('div');
    this.glare.style.position = 'absolute';
    this.glare.style.inset = '0';
    this.glare.style.background =
      'linear-gradient(125deg, rgba(255,244,214,0.12) 0%, rgba(255,255,255,0.0) 42%, rgba(0,0,0,0.08) 100%)';
    this.glare.style.pointerEvents = 'none';
    this.boardWrap.appendChild(this.glare);

    this.stage.appendChild(this.boardWrap);

    // Prohibited-times bar on the wall directly above the board: a
    // separate plane in the stage (NOT on the board canvas, NOT a DOM
    // banner). Its source is a small red canvas (896x96, text drawn in
    // 2D), pre-warped through the board's own homography extended
    // upward, so it sits on the wall at the board's angle and follows
    // the board when the per-photo quad moves. Plain untransformed
    // wrapper on the bar quad's bbox — no CSS matrix3d (iOS WebKit
    // drops the perspective divide).
    this.barCanvas = document.createElement('canvas');
    this.barCanvas.width = 896;
    this.barCanvas.height = 96;
    this.barCtx = this.barCanvas.getContext('2d');

    this.barWrap = document.createElement('div');
    this.barWrap.style.position = 'absolute';
    this.barWrap.style.pointerEvents = 'none';
    this.barWrap.style.overflow = 'hidden';
    this.barWrap.style.display = 'none';

    this.barDisplay = document.createElement('canvas');
    this.barDisplay.style.width = '100%';
    this.barDisplay.style.height = '100%';
    this.barDisplay.style.display = 'block';
    this.barWrap.appendChild(this.barDisplay);
    this.barDisplayCtx = this.barDisplay.getContext('2d');
    this.stage.appendChild(this.barWrap);

    // Transparent hit layer over the board, using the SAME projective
    // homography (as a matrix3d) that the visible board is pre-warped
    // through, with 5 invisible rows at the same canvas row positions
    // as boardCanvas.render. It is invisible, so WebKit's dropped
    // perspective terms do not matter here — only its layout geometry
    // (which WebKit computes from the full matrix correctly) is used
    // for hit-testing. Taps on a row open that prayer; drags still pan
    // the camera (see _bindEvents tap-vs-drag check).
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

  /** Switch between 'room' (default), 'board' (close-up) and 'closeup'
   * (third zoom stage: same 3D room, zoomed further in on the board).
   * Animated in JS. */
  setViewMode(mode) {
    if (mode !== 'board' && mode !== 'room' && mode !== 'closeup') return;
    if (mode === this.viewMode) {
      this._layoutStage();
      return;
    }
    this.viewMode = mode;
    this._wakeLoop();
    if (mode === 'room') this.setFocusZoom(1);
    this._syncBarDisplay();
    this._startViewTransition();
    this.onViewModeChange?.();
  }

  toggleViewMode() {
    // Cycle Room -> Board -> Close-up -> Room.
    const next =
      this.viewMode === 'room' ? 'board' : this.viewMode === 'board' ? 'closeup' : 'room';
    this.setViewMode(next);
    return this.viewMode;
  }

  isRoomView() {
    return this.viewMode === 'room';
  }

  isViewTransitioning() {
    return this._viewAnimId !== null;
  }

  /** Temporary extra zoom on the board while a prayer detail sheet is open. */
  setFocusZoom(factor) {
    this.zoomTarget = factor;
    // The zoom eases inside _animate — wake the loop if it settled.
    this._wakeLoop();
  }

  /**
   * Pure layout computation for a view mode: stage size + centering margins.
   * Room view fits the whole 896x1200 photo, zoomed in just a little past
   * a bare fit (ROOM_ZOOM) so the room feels close while both arched
   * windows stay fully visible. Board view zooms closer (~1.26x) centered
   * on the display board. Close-up fills the viewport, edge to edge in
   * width, keeping the board's wall angle — a bit of 3D, like in the
   * environment, not straight-on flat; the top bar and HUD hide in this
   * view only (main.js toggles body.closeup-view).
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
    } else if (mode === 'board') {
      // Board view — GROW IN PLACE (round 3.1): the close-up zooms about
      // the card's own centre. The card centre stays where it is in Room
      // view; the stage is translated only the minimum needed to keep the
      // card fully visible with a margin on all sides (the safe area
      // clears the top bar and the bottom HUD). The card and the frame
      // move together — the card never slides sideways relative to the
      // frame — and the 3D perspective look is kept (no straightening or
      // flattening; Musty did not pick between the two close-up options,
      // so the conservative one is used).
      return this._fitCardInBox(vw * 0.8, vh * 0.62);
    } else {
      // Close-up — third zoom stage, reworked (the old Flat 2D overlay
      // was too flat; the first Close-up barely zoomed in): NEAR-
      // FULLSCREEN. The board fills the viewport, edge to edge in
      // width, keeping its natural wall angle and perspective — a bit
      // of 3D, like in the environment, not straight-on flat — with a
      // sliver of room at the edges. The top bar and bottom HUD are
      // hidden in this view only (main.js toggles body.closeup-view),
      // so the board can use the full viewport; they return when
      // leaving. The fit is a "cover" fit with a capped side bleed
      // (max 8% of the card width per side) so the board gets much
      // bigger on tall phones without cropping any row text, and the
      // header/footer are never cropped (the height is never
      // exceeded). The red wall bar above the board is cropped out at
      // this zoom, so its text is mirrored in a DOM strip at the top
      // of the screen instead (main.js, updateCloseupStrip).
      return this._fitCardInBox(vw, vh, {
        maxBleed: 0.08,
        safe: { left: 0, right: vw, top: 0, bottom: vh }
      });
    }
    return { stageW, stageH, marginL, marginT };
  }

  /**
   * Fit the board card inside a target box on screen, growing in place
   * about the card's own centre. Shared by 'board' and 'closeup': the
   * card centre stays where it is in Room view; the stage is translated
   * only the minimum needed to keep the card fully visible inside the
   * safe area (clear of the top bar and the bottom HUD). The card and
   * the frame move together — the card never slides sideways relative
   * to the frame — and the 3D perspective look is kept.
   *
   * opts.maxBleed (Close-up only): allow a "cover" fit — the card may
   * bleed off the sides, up to maxBleed of the card width per side —
   * so it gets much bigger on tall phones. The height is never
   * exceeded, so the header and footer are never cropped, and the
   * bleed cap keeps every row's text on screen.
   * opts.safe: the safe area to centre inside; defaults to the
   * chrome-aware area, Close-up passes the full viewport.
   */
  _fitCardInBox(boxW, boxH, opts = {}) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const imgAspect = 896 / 1200; // 0.7467
    const q = this.quadNorm;
    const { cx: qcx, cy: qcy } = this._quadCenter();
    const qMinX = Math.min(q[0][0], q[3][0]);
    const qMaxX = Math.max(q[1][0], q[2][0]);
    const qMinY = Math.min(q[0][1], q[1][1]);
    const qMaxY = Math.max(q[2][1], q[3][1]);
    const qw = qMaxX - qMinX;
    const qh = qMaxY - qMinY;
    const stageWByW = boxW / qw;
    const stageWByH = (boxH / qh) * imgAspect;
    // Contain: the whole card fits inside the box (Board view, and the
    // default). Cover: the card covers the box (Close-up) — bigger on
    // tall screens, sides bleeding off — capped so no row text is ever
    // cropped and the height is never exceeded.
    const stageWContain = Math.min(stageWByW, stageWByH);
    let stageW = stageWContain;
    const maxBleed = opts.maxBleed || 0;
    if (maxBleed > 0) {
      const capW = vw / (1 - 2 * maxBleed); // max displayed card width
      stageW = Math.min(stageWByH, capW / qw);
      stageW = Math.max(stageW, stageWContain);
    }
    const stageH = stageW / imgAspect;
    // Room-view card centre (screen px): grow about this point.
    const room = this._computeLayout('room');
    const roomCx = vw / 2 + room.marginL + qcx * room.stageW;
    const roomCy = vh / 2 + room.marginT + qcy * room.stageH;
    // Card half-extents at this scale.
    const hw = (qw / 2) * stageW;
    const hh = (qh / 2) * stageH;
    // Safe area: by default clear of the top bar and the bottom HUD,
    // 20px sides; callers that hide the chrome (Close-up) pass the
    // full viewport instead.
    const safe = opts.safe || { left: 20, right: vw - 20, top: 84, bottom: vh - 178 };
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
    return {
      stageW,
      stageH,
      marginL: cx - qcx * stageW - vw / 2,
      marginT: cy - qcy * stageH - vh / 2
    };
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

  /**
   * Re-pin the board (and its hit layer) inside the frame.
   *
   * The visible board is a plain, untransformed canvas positioned on the
   * quad's bounding box; its pixels are warped through the exact
   * projective homography in _warpBoard() (WebGL texture with mipmaps,
   * or horizontal-strip blits in 2D canvas when WebGL2 is unavailable). The board itself carries NO CSS 3D transform: iOS WebKit's
   * compositor renders a matrix3d homography as its affine part only
   * (the perspective divide is dropped), which sheared the card into a
   * black triangle + cream triangle on iPhones while desktop Chromium
   * rendered the full projective matrix. 2D canvas strip-warping is
   * engine-independent, so the card now lands identically on both.
   *
   * The transparent hit layer keeps the matrix3d homography: it is
   * invisible (only its layout geometry matters for hit-testing, and
   * WebKit computes that from the full matrix correctly), so taps still
   * land on the right prayer row. NEVER put a CSS transition on the hit
   * layer's transform: the matrix must follow the stage size exactly,
   * every frame. Round 2 wrote `transition = 'transform none'` here —
   * but that is INVALID CSS, so the browser silently ignored it and the
   * board kept the stale 'transform 0.25s linear' from the last photo
   * crossfade. During a board↔room zoom the matrix then lagged 0.25s
   * behind the stage size and the card visibly slid off the frame
   * mid-zoom before catching up — the slide Musty saw. Always 'none',
   * plain. The quad blending in updateLighting already animates
   * smoothly, so the card glides with the frame with no CSS transition
   * at all.
   *
   * The warp is only re-run when its inputs change (quad, stage size):
   * the per-frame breathing rotation does not change them, so idle
   * frames cost nothing. Content changes (the 1s tick redraw) re-warp
   * via refreshBoardTexture().
   */
  _refreshBoardTransform() {
    const dst = this.quadNorm.map(([nx, ny]) => [nx * this.stageW, ny * this.stageH]);
    // Quad bounding box (stage-local coords).
    const xs = dst.map((p) => p[0]);
    const ys = dst.map((p) => p[1]);
    const bx = Math.min(...xs);
    const by = Math.min(...ys);
    const bw = Math.max(...xs) - bx;
    const bh = Math.max(...ys) - by;
    // Position the (untransformed) display wrapper on the bbox.
    this.boardWrap.style.left = `${bx.toFixed(2)}px`;
    this.boardWrap.style.top = `${by.toFixed(2)}px`;
    this.boardWrap.style.width = `${bw.toFixed(2)}px`;
    this.boardWrap.style.height = `${bh.toFixed(2)}px`;
    // Clip the glass sheen to the quad itself (not the bbox rectangle).
    const pct = dst.map(
      ([x, y]) => `${(((x - bx) / bw) * 100).toFixed(2)}% ${(((y - by) / bh) * 100).toFixed(2)}%`
    );
    this.glare.style.clipPath = `polygon(${pct.join(', ')})`;
    // Hit layer: same homography as the warp (layout geometry is correct
    // in WebKit; only rasterization of the projective terms was broken).
    if (this.hitLayer) {
      this.hitLayer.style.transition = 'none';
      this.hitLayer.style.transform = computeMatrix3d(
        this.boardCanvas.width,
        this.boardCanvas.height,
        dst
      );
    }
    // Re-warp only when the warp inputs actually changed.
    const key = `${this.stageW.toFixed(2)}|${this.stageH.toFixed(2)}|${dst
      .flat()
      .map((v) => v.toFixed(2))
      .join(',')}`;
    if (key !== this._warpKey) {
      this._warpKey = key;
      this._warpH = solveHomography(this.boardCanvas.width, this.boardCanvas.height, dst);
      this._warpBox = { bx, by, bw, bh };
      // Bar quad: the board's homography extended upward past the
      // board's top edge — the bar source (896x96) sits 12 source px
      // above the board (source y -108..-12), sharing the board's wall
      // plane and perspective. It is anchored to the board's position,
      // not a fixed wall spot, so it stays glued above the board when
      // the per-photo quad moves (day/night) or the stage zooms.
      const projBar = (x, y) => {
        const Hh = this._warpH;
        const w = Hh.h31 * x + Hh.h32 * y + 1;
        return [(Hh.h11 * x + Hh.h12 * y + Hh.h13) / w, (Hh.h21 * x + Hh.h22 * y + Hh.h23) / w];
      };
      const barDst = [projBar(0, -108), projBar(896, -108), projBar(896, -12), projBar(0, -12)];
      const barXs = barDst.map((p) => p[0]);
      const barYs = barDst.map((p) => p[1]);
      const bbx = Math.min(...barXs);
      const bby = Math.min(...barYs);
      const bbw = Math.max(...barXs) - bbx;
      const bbh = Math.max(...barYs) - bby;
      this.barWrap.style.left = `${bbx.toFixed(2)}px`;
      this.barWrap.style.top = `${bby.toFixed(2)}px`;
      this.barWrap.style.width = `${bbw.toFixed(2)}px`;
      this.barWrap.style.height = `${bbh.toFixed(2)}px`;
      this._barH = solveHomography(896, 96, barDst);
      // NOTE: _barH maps bar-source coords to STAGE coords (like the
      // board's _warpH), and _warpBar subtracts the bbox exactly like
      // _warpBoard does. Do NOT pre-shift barDst here: an earlier
      // version built _barH from bbox-relative points, so _warpBar
      // subtracted the bbox a second time and the bar warped to
      // negative coordinates — a blank canvas.
      this._barBox = { bx: bbx, by: bby, bw: bbw, bh: bbh };
      this._warpBoard();
      this._warpBar();
    }
  }

  /** Rounded-rect path on ctx (the scene has no access to the board renderer's helper). */
  _barRoundedRect(ctx, x, y, w, h, r) {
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

  /** Same fit-to-width font helper as the board renderer (shrink only, never grow). */
  _barFitFont(ctx, text, targetPx, maxWidth, family, weight = 700) {
    let px = targetPx;
    while (px > 12) {
      ctx.font = `${weight} ${px}px ${family}`;
      if (ctx.measureText(text).width <= maxWidth) break;
      px -= 2;
    }
    ctx.font = `${weight} ${px}px ${family}`;
    return px;
  }

  /** Draw the red prohibited-times bar into its source canvas (896x96). */
  _drawBarSource(text, ur) {
    const ctx = this.barCtx;
    const W = 896;
    const H = 96;
    ctx.clearRect(0, 0, W, H);
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#a41616');
    grad.addColorStop(0.5, '#8c1010');
    grad.addColorStop(1, '#6e0b0b');
    this._barRoundedRect(ctx, 0, 0, W, H, 18);
    ctx.fillStyle = grad;
    ctx.fill();
    this._barRoundedRect(ctx, 0, 0, W, H, 18);
    ctx.strokeStyle = 'rgba(255, 120, 120, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.4)';
    ctx.shadowBlur = 4;
    // Two-line text ("main\nsub", used by the after-'Asr bar): the main
    // line is bigger, the condition line smaller. Single-line text
    // (the strict windows) draws as before, centred.
    const lines = String(text).split('\n');
    if (lines.length > 1) {
      const [mainLine, subLine] = lines;
      if (ur) {
        this._barFitFont(ctx, mainLine, 30, W - 64, '"Noto Nastaliq Urdu", "Jameel Noori Nastaleeq", serif');
        ctx.fillText(mainLine, W / 2, 33);
        this._barFitFont(ctx, subLine, 19, W - 64, '"Noto Nastaliq Urdu", "Jameel Noori Nastaleeq", serif');
        ctx.fillText(subLine, W / 2, 71);
      } else {
        this._barFitFont(ctx, mainLine, 30, W - 64, '-apple-system, BlinkMacSystemFont, "Inter", sans-serif', 800);
        ctx.fillText(mainLine, W / 2, 33);
        this._barFitFont(ctx, subLine, 20, W - 64, '-apple-system, BlinkMacSystemFont, "Inter", sans-serif', 600);
        ctx.fillText(subLine, W / 2, 70);
      }
    } else if (ur) {
      this._barFitFont(ctx, text, 34, W - 64, '"Noto Nastaliq Urdu", "Jameel Noori Nastaleeq", serif');
      ctx.fillText(text, W / 2, H / 2 + 1);
    } else {
      this._barFitFont(ctx, text, 34, W - 64, '-apple-system, BlinkMacSystemFont, "Inter", sans-serif', 800);
      ctx.fillText(text, W / 2, H / 2 + 1);
    }
    ctx.restore();
  }

  /**
   * Show/hide the wall bar above the board. Called every tick from
   * main.js with the already-translated text (or null outside the three
   * windows); redraws only when the text or language actually changes.
   * The bar follows the Sky preview scrubber because `prohibited` in
   * main.js already follows currentMinutesFloat. In Close-up the bar
   * stays hidden — its lower half is still visible there, clipped by
   * the top bar, colliding with the DOM strip that carries the same
   * text (a double red bar) — the strip carries the message instead.
   */
  setProhibitedBar(text, ur) {
    if (text === this._barText && ur === this._barUr) return;
    this._barText = text;
    this._barUr = ur;
    if (!text) {
      this._syncBarDisplay();
      return;
    }
    this._drawBarSource(text, ur);
    this._syncBarDisplay();
    this._warpBar();
  }

  /** The wall bar shows in Room and Board views only — never in Close-up
   * (see setProhibitedBar). Called whenever the text or the view mode
   * changes. */
  _syncBarDisplay() {
    this.barWrap.style.display =
      this._barText && this.viewMode !== 'closeup' ? 'block' : 'none';
  }

  /**
   * Backing-store scale for the board/bar display canvases (lag fix,
   * Dec 2026 follow-up): the old code clamped DPR to [2, 3], so an
   * iPhone (DPR 3) got a 3x backing store up to 1600px wide for the
   * WebGL board plus the 2D bar warp — far more pixels than the
   * phone can composite at 60fps. Phones now run at 1.5x (the board
   * source is 896px native and the GL path is mipmapped, so 1.5x
   * stays sharp); desktops keep the 2x floor / 3x cap.
   */
  _backingScale() {
    const dpr = window.devicePixelRatio || 1;
    const phone = window.innerWidth < 700;
    // Phones (Dec 2026 real-iPhone lag fix): 1.5x backing store. The
    // old code clamped DPR to [2, 3], so an iPhone got a 2x backing
    // store for the WebGL board plus the 2D bar warp — more pixels
    // than a phone WebView composites smoothly at 60fps. 1x was tried
    // first but visibly softened the Close-up board (312px backing
    // upscaled 3x on a DPR-3 phone — Musty already rejected blurry);
    // 1.5x keeps the Close-up text crisp while cutting board/bar
    // pixels ~44% vs 2x. The board source is 896px native and the GL
    // path is mipmapped, so 1.5x stays sharp.
    if (phone) return 1.5;
    return Math.min(Math.max(dpr, 2), 3);
  }

  /**
   * Pre-warp the bar source canvas into its display canvas through the
   * bar homography — the same strip/triangle 2D-canvas warp as the
   * board (exact affine per triangle, continuous across shared edges),
   * just shorter (12 strips for a 96px-tall source). Only 2D canvas
   * affine drawImage is used, so the result is identical in every
   * engine, including iOS WebKit.
   */
  _warpBar() {
    const H = this._barH;
    const box = this._barBox;
    if (!this._barText || !H || !box || !box.bw || !box.bh) return;
    const { bx, by, bw, bh } = box;
    const src = this.barCanvas;
    const scale = this._backingScale();
    const targetW = Math.min(Math.round(bw * scale), 1600);
    const targetH = Math.round((targetW / bw) * bh);
    const curW = this.barDisplay.width;
    const curH = this.barDisplay.height;
    if (
      !curW ||
      !curH ||
      Math.abs(targetW - curW) / curW > 0.04 ||
      Math.abs(targetH - curH) / curH > 0.04
    ) {
      this.barDisplay.width = targetW;
      this.barDisplay.height = targetH;
    }
    const DW = this.barDisplay.width;
    const DH = this.barDisplay.height;
    const s = DW / bw;
    const ctx = this.barDisplayCtx;
    const SW = src.width;
    const SH = src.height;
    const STRIPS = 12;
    const sh = SH / STRIPS;
    const proj = (x, y) => {
      const w = H.h31 * x + H.h32 * y + 1;
      return [(H.h11 * x + H.h12 * y + H.h13) / w, (H.h21 * x + H.h22 * y + H.h23) / w];
    };
    const drawTri = (s0, s1, s2, d0, d1, d2) => {
      const [sx0, sy0p] = s0;
      const [sx1, sy1p] = s1;
      const [sx2, sy2p] = s2;
      const [dx0, dy0] = d0;
      const [dx1, dy1] = d1;
      const [dx2, dy2] = d2;
      const det = (sx1 - sx0) * (sy2p - sy0p) - (sx2 - sx0) * (sy1p - sy0p);
      if (Math.abs(det) < 1e-9) return;
      const a = ((dx1 - dx0) * (sy2p - sy0p) - (dx2 - dx0) * (sy1p - sy0p)) / det;
      const c = ((dx2 - dx0) * (sx1 - sx0) - (dx1 - dx0) * (sx2 - sx0)) / det;
      const e = dx0 - a * sx0 - c * sy0p;
      const b = ((dy1 - dy0) * (sy2p - sy0p) - (dy2 - dy0) * (sy1p - sy0p)) / det;
      const d = ((dy2 - dy0) * (sx1 - sx0) - (dy1 - dy0) * (sx2 - sx0)) / det;
      const f = dy0 - b * sx0 - d * sy0p;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.beginPath();
      ctx.moveTo(dx0, dy0);
      ctx.lineTo(dx1, dy1);
      ctx.lineTo(dx2, dy2);
      ctx.closePath();
      ctx.clip();
      ctx.setTransform(a, b, c, d, e, f);
      ctx.drawImage(src, 0, sy0p, SW, sh, 0, sy0p, SW, sh);
      ctx.restore();
    };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, DW, DH);
    for (let i = 0; i < STRIPS; i++) {
      const sy0 = i * sh;
      const sy1 = sy0 + sh;
      const TL = proj(0, sy0);
      const TR = proj(SW, sy0);
      const BR = proj(SW, sy1);
      const BL = proj(0, sy1);
      const toD = (p) => [(p[0] - bx) * s, (p[1] - by) * s];
      const [dTL, dTR, dBR, dBL] = [TL, TR, BR, BL].map(toD);
      drawTri([0, sy0], [SW, sy0], [SW, sy1], dTL, dTR, dBR);
      drawTri([0, sy0], [SW, sy1], [0, sy1], dTL, dBR, dBL);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  /**
   * Set up the WebGL board path (the moiré fix). The 2D-canvas strip
   * warp sampled the 896x1200 source with plain bilinear drawImage
   * and no mipmaps, so the downscaled warp aliased the fine gold
   * lattice into dotted moiré lines — the old CSS matrix3d path was
   * smooth only because the GPU compositor mipmapped the texture.
   * This path uploads the source board as a WebGL2 texture with
   * mipmaps + anisotropic filtering, and draws the destination quad
   * as two triangles whose vertices carry the homography denominator
   * as gl_Position.w, so the GPU's perspective-correct varying
   * interpolation reproduces the exact projective homography with
   * proper prefiltered minification. No CSS 3D/matrix3d is used for
   * the board itself (iOS WebKit drops the perspective divide — the
   * bug the 2D pre-warp worked around). Returns the GL state object,
   * or null when WebGL2 is unavailable (then _warpBoard falls back
   * to the 2D strip warp).
   */
  _initBoardGL() {
    // LOD bias (sharpening): a negative bias makes the GPU sample
    // sharper mip levels. Stock trilinear (bias 0) blends in the half-res
    // level and softens the board vs the old compositor path — Musty
    // called the result blurry. Measured Dec 2: bias -0.5 + anisotropy
    // 16 matches the old matrix3d crispness on gold + dark rows,
    // desktop + phone, with the dots still gone. Bias -1.0 was tried
    // too — no visible gain, and it removes the mip protection where
    // the warp compresses most (top edge), so -0.5 ships. A 2x source
    // canvas was not needed: the template is 896px native, and the text
    // is already crisp at -0.5.
    const lodBias = this._boardLodBias ?? -0.5;
    let gl = null;
    try {
      gl = this.displayCanvas.getContext('webgl2', {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: true
      });
    } catch (e) {
      gl = null;
    }
    if (!gl) return null;
    try {
      // GLSL ES 3.00: texture() takes a LOD bias, which the 1.00
      // texture2D() cannot express in a fragment shader. highp
      // varyings: mediump UVs quantise to ~1 texel, softening edges
      // further; guarded for GPUs without fragment highp support.
      const vs = `#version 300 es
        in vec3 a_pos; in vec2 a_uv; out vec2 v_uv;
        void main() { gl_Position = vec4(a_pos.xy, 0.0, a_pos.z); v_uv = a_uv; }`;
      const fs = `#version 300 es
        #ifdef GL_FRAGMENT_PRECISION_HIGH
        precision highp float;
        #else
        precision mediump float;
        #endif
        in vec2 v_uv; uniform sampler2D u_tex; uniform float u_bias; out vec4 o;
        void main() { o = texture(u_tex, v_uv, u_bias); }`;
      const compile = (type, src) => {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
          throw new Error('board shader: ' + gl.getShaderInfoLog(sh));
        }
        return sh;
      };
      const prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error('board program: ' + gl.getProgramInfoLog(prog));
      }
      gl.useProgram(prog);
      const locBias = gl.getUniformLocation(prog, 'u_bias');
      gl.uniform1f(locBias, lodBias);
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      // NO UNPACK_FLIP_Y_WEBGL: texImage2D from a canvas uploads rows
      // top-to-bottom, so v=0 is the TOP row of the source — matching
      // the uv computed in _warpBoardGL (v = sy/SH, sy measured from
      // the top). Flipping here would turn the board upside down.
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      // Anisotropic filtering: the quad is viewed at an oblique angle
      // (top edge compressed), so the texture footprint is strongly
      // anisotropic — this is what keeps the lattice smooth at the top.
      let aniso = 0;
      const anisoExt = gl.getExtension('EXT_texture_filter_anisotropic');
      if (anisoExt) {
        aniso = Math.min(16, gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT));
        gl.texParameterf(gl.TEXTURE_2D, anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, aniso);
      }
      const buf = gl.createBuffer();
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.clearColor(0, 0, 0, 0);
      return {
        gl,
        prog,
        tex,
        buf,
        locPos: gl.getAttribLocation(prog, 'a_pos'),
        locUv: gl.getAttribLocation(prog, 'a_uv'),
        locBias,
        lodBias,
        aniso
      };
    } catch (e) {
      // A canvas that already has a WebGL context cannot take a 2D
      // one, so swap in a fresh canvas for the 2D fallback path.
      const fresh = document.createElement('canvas');
      fresh.style.width = '100%';
      fresh.style.height = '100%';
      fresh.style.display = 'block';
      this.boardWrap.replaceChild(fresh, this.displayCanvas);
      this.displayCanvas = fresh;
      return null;
    }
  }

  /**
   * Warp the source board into the display canvas: the WebGL texture
   * path when available (mipmapped + anisotropic — the moiré fix),
   * otherwise the 2D strip warp.
   */
  _warpBoard() {
    if (this._boardGL) this._warpBoardGL();
    else this._warpBoard2D();
  }

  /**
   * Permanently drop the WebGL board path and use the 2D strip warp
   * instead (Dec 2026 frame fix). A canvas that already has a WebGL
   * context cannot take a 2D one, so the display canvas is swapped
   * for a fresh one — the same swap _initBoardGL does when setup
   * fails. The 2D warp draws the same source canvas through the same
   * homography, so the board looks identical; it is only slower per
   * warp, and warps only happen on content/geometry changes.
   */
  _fallbackTo2DBoard() {
    if (!this._boardGL) return;
    this._boardGL = null;
    const fresh = document.createElement('canvas');
    fresh.style.width = '100%';
    fresh.style.height = '100%';
    fresh.style.display = 'block';
    this.boardWrap.replaceChild(fresh, this.displayCanvas);
    this.displayCanvas = fresh;
    this.displayCtx = fresh.getContext('2d');
    this._boardTexGen = -1;
    if (this._warpH) this._warpBoard2D();
  }

  /**
   * Draw the board through the WebGL texture: upload the source
   * canvas as a texture only when its content changed (the 1s tick),
   * then draw the destination quad as two triangles with the
   * homography denominator as gl_Position.w (exact projective map,
   * prefiltered by mipmaps + anisotropy). Geometry-only re-warps
   * (view transitions, quad blends) just update the vertices and
   * redraw — no re-upload. A countdown-only change uploads just the
   * changed strip (texSubImage2D), not the whole canvas.
   */
  _warpBoardGL() {
    const H = this._warpH;
    const box = this._warpBox;
    if (!H || !box || !box.bw || !box.bh) return;
    const { bx, by, bw, bh } = box;
    const { gl, tex, buf, locPos, locUv, locBias, lodBias } = this._boardGL;
    const src = this.boardCanvas;
    // Backing store: same sizing as the 2D path (2x–3x the CSS bbox,
    // capped at 1600 wide), resized only when it drifts >4%.
    const scale = this._backingScale();
    const targetW = Math.min(Math.round(bw * scale), 1600);
    const targetH = Math.round((targetW / bw) * bh);
    const curW = this.displayCanvas.width;
    const curH = this.displayCanvas.height;
    if (
      !curW ||
      !curH ||
      Math.abs(targetW - curW) / curW > 0.04 ||
      Math.abs(targetH - curH) / curH > 0.04
    ) {
      this.displayCanvas.width = targetW;
      this.displayCanvas.height = targetH;
    }
    const DW = this.displayCanvas.width;
    const DH = this.displayCanvas.height;
    gl.viewport(0, 0, DW, DH);
    if (this._boardTexGen !== this._boardContentGen) {
      try {
        gl.bindTexture(gl.TEXTURE_2D, tex);
        // Countdown-only change: the renderer updated just one strip
        // (dirtyRect) — upload that strip instead of the whole 896x1200
        // canvas. Texture rows are top-first (no UNPACK_FLIP_Y), so the
        // strip's canvas y is the texture y directly. A full upload is
        // still used for a full redraw (dirtyRect null) and for the
        // first upload, which defines the texture storage.
        const renderer = this.boardCanvas._boardRenderer;
        const dirty = renderer?.dirtyRect;
        if (dirty && this._boardTexGen >= 0 && renderer?.stripCanvas) {
          gl.texSubImage2D(
            gl.TEXTURE_2D, 0, dirty.x, dirty.y,
            gl.RGBA, gl.UNSIGNED_BYTE, renderer.stripCanvas
          );
          // NO generateMipmap here: regenerating the whole 896x1200
          // mipmap pyramid for a 160px strip change was a GPU stall
          // every minute. The strip's lower mips go stale until the
          // next full redraw (minute/prayer/language change) — invisible
          // in practice: in Close-up the base level is sampled, in Room
          // view the strip is a few pixels tall.
        } else {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
          gl.generateMipmap(gl.TEXTURE_2D);
        }
      } catch (e) {
        // Safari/WebKit throws here when the source canvas is tainted
        // by a cross-origin image (no CORS) — the board would freeze
        // on its pre-template teal texture and the throw would kill
        // the animation loop on every tick. Fall back to the 2D strip
        // warp instead: plain drawImage works with tainted canvases,
        // so the board (template included) always draws. The template
        // is now fetched CORS-clean (boardCanvas.js), so this should
        // not trigger — it is the safety net, logged once.
        if (!this._boardGLFallbackWarned) {
          this._boardGLFallbackWarned = true;
          console.warn('Board WebGL texture upload failed, using 2D warp:', e);
        }
        this._fallbackTo2DBoard();
        return;
      }
      this._boardTexGen = this._boardContentGen;
    }
    // Quad corners: source rect -> stage coords through the homography,
    // then to NDC relative to the bbox. gl_Position carries the
    // homography denominator as w, so the GPU's perspective-correct
    // varying interpolation reproduces the exact projective map.
    const SW = src.width;
    const SH = src.height;
    const corners = [
      [0, 0],
      [SW, 0],
      [SW, SH],
      [0, SH]
    ];
    const v = corners.map(([sx, sy]) => {
      const w = H.h31 * sx + H.h32 * sy + 1;
      const px = (H.h11 * sx + H.h12 * sy + H.h13) / w;
      const py = (H.h21 * sx + H.h22 * sy + H.h23) / w;
      const nx = ((px - bx) / bw) * 2 - 1;
      const ny = 1 - ((py - by) / bh) * 2;
      return { x: nx * w, y: ny * w, w, u: sx / SW, v: sy / SH };
    });
    const order = [0, 1, 2, 0, 2, 3];
    const data = new Float32Array(6 * 5);
    order.forEach((ci, i) => {
      data[i * 5] = v[ci].x;
      data[i * 5 + 1] = v[ci].y;
      data[i * 5 + 2] = v[ci].w;
      data[i * 5 + 3] = v[ci].u;
      data[i * 5 + 4] = v[ci].v;
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(locPos);
    gl.vertexAttribPointer(locPos, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(locUv);
    gl.vertexAttribPointer(locUv, 2, gl.FLOAT, false, 20, 12);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(locBias, lodBias);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  /**
   * Pre-warp the offscreen source board (896x1200) into the visible
   * display canvas through the current projective homography. The board
   * is cut into 60 horizontal strips, each split along a diagonal into
   * two triangles; every triangle is drawn with the exact affine
   * through its three corners, clipped to its destination triangle.
   * Adjacent triangles share an edge, so the mapping is continuous
   * across every boundary — no gaps, no seams (a single affine per
   * strip left a ~1px wedge gap at its fourth corner, which read as a
   * faint horizontal line across smooth areas like the Fajr row). The
   * clip triangle is expanded ~1px outward so neighbours overlap
   * slightly: without that, the antialiased clip edges still left a
   * faint dashed seam at every strip boundary, which read as dotted
   * horizontal lines across the rows on phones and desktops alike.
   * Only 2D canvas affine drawImage is used, so the result is
   * identical in every engine. The display canvas backing store is
   * sized for sharpness (2x–3x the CSS bbox) and is only resized when
   * it drifts >4% from the target, so a zoom animation does not thrash
   * allocations.
   * This is the FALLBACK path, used only when WebGL2 is unavailable
   * (see _initBoardGL) — it has no mipmaps, so the downscaled warp
   * aliases the fine gold lattice into moiré lines.
   */
  _warpBoard2D() {
    const H = this._warpH;
    const box = this._warpBox;
    if (!H || !box || !box.bw || !box.bh) return;
    const { bx, by, bw, bh } = box;
    const src = this.boardCanvas;
    // Backing scale (CSS px -> display px), see _backingScale():
    // 2x floor so the warp never materially DOWNSCALES the 896x1200
    // source — a canvas 2D drawImage has no mipmaps, so a downscaled
    // warp aliases the fine gold lattice into visible horizontal
    // moiré lines. Phones cap at 2x (Dec 2026 lag fix); desktops 3x.
    const scale = this._backingScale();
    const targetW = Math.min(Math.round(bw * scale), 1600);
    const targetH = Math.round((targetW / bw) * bh);
    const curW = this.displayCanvas.width;
    const curH = this.displayCanvas.height;
    if (
      !curW ||
      !curH ||
      Math.abs(targetW - curW) / curW > 0.04 ||
      Math.abs(targetH - curH) / curH > 0.04
    ) {
      this.displayCanvas.width = targetW;
      this.displayCanvas.height = targetH;
    }
    const DW = this.displayCanvas.width;
    const DH = this.displayCanvas.height;
    // Display px per stage px (the backing preserves the bbox aspect,
    // so one scale covers both axes).
    const s = DW / bw;
    const ctx = this.displayCtx;
    const SW = src.width;
    const SH = src.height;
    const STRIPS = 60;
    const sh = SH / STRIPS;
    const proj = (x, y) => {
      const w = H.h31 * x + H.h32 * y + 1;
      return [(H.h11 * x + H.h12 * y + H.h13) / w, (H.h21 * x + H.h22 * y + H.h23) / w];
    };
    // Draw one source triangle (s0,s1,s2) into its destination triangle
    // (d0,d1,d2, display px) with the exact affine through those three
    // corners, clipped to the destination triangle. Adjacent triangles
    // share an edge (two corners), and an affine maps a straight line
    // to the straight line through its endpoints' images — so the
    // mapping is CONTINUOUS across every shared edge: no gaps, no
    // overlaps, no seams. (A single affine per strip cannot do this:
    // its fourth corner misses the true homography corner by ~1px, so
    // neighbouring strips leave a wedge-shaped gap that reads as a
    // faint horizontal line across smooth areas like the Fajr row.)
    const drawTri = (s0, s1, s2, d0, d1, d2) => {
      const [sx0, sy0p] = s0;
      const [sx1, sy1p] = s1;
      const [sx2, sy2p] = s2;
      const [dx0, dy0] = d0;
      const [dx1, dy1] = d1;
      const [dx2, dy2] = d2;
      const det = (sx1 - sx0) * (sy2p - sy0p) - (sx2 - sx0) * (sy1p - sy0p);
      if (Math.abs(det) < 1e-9) return;
      const a = ((dx1 - dx0) * (sy2p - sy0p) - (dx2 - dx0) * (sy1p - sy0p)) / det;
      const c = ((dx2 - dx0) * (sx1 - sx0) - (dx1 - dx0) * (sx2 - sx0)) / det;
      const e = dx0 - a * sx0 - c * sy0p;
      const b = ((dy1 - dy0) * (sy2p - sy0p) - (dy2 - dy0) * (sy1p - sy0p)) / det;
      const d = ((dy2 - dy0) * (sx1 - sx0) - (dy1 - dy0) * (sx2 - sx0)) / det;
      const f = dy0 - b * sx0 - d * sy0p;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.beginPath();
      ctx.moveTo(dx0, dy0);
      ctx.lineTo(dx1, dy1);
      ctx.lineTo(dx2, dy2);
      ctx.closePath();
      ctx.clip();
      ctx.setTransform(a, b, c, d, e, f);
      // Draw the whole source strip rect (its top is s0's y, sy0p);
      // the clip restricts it to this triangle.
      ctx.drawImage(src, 0, sy0p, SW, sh, 0, sy0p, SW, sh);
      ctx.restore();
    };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, DW, DH);
    for (let i = 0; i < STRIPS; i++) {
      const sy0 = i * sh;
      const sy1 = sy0 + sh;
      // Destination quad corners (display px) for this strip.
      const TL = proj(0, sy0);
      const TR = proj(SW, sy0);
      const BR = proj(SW, sy1);
      const BL = proj(0, sy1);
      const toD = (p) => [(p[0] - bx) * s, (p[1] - by) * s];
      const [dTL, dTR, dBR, dBL] = [TL, TR, BR, BL].map(toD);
      // Split the strip along the TL-BR diagonal into two triangles.
      drawTri([0, sy0], [SW, sy0], [SW, sy1], dTL, dTR, dBR);
      drawTri([0, sy0], [SW, sy1], [0, sy1], dTL, dBR, dBL);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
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
        if (this._pendingTap) {
          const queued = this._pendingTap;
          this._pendingTap = null;
          this._handleTap(queued.x, queued.y);
        }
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
        if (this._pendingTap) {
          const queued = this._pendingTap;
          this._pendingTap = null;
          this._handleTap(queued.x, queued.y);
        }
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

    // Change-only lighting (lag fix, Dec 2026 follow-up): tick()
    // calls updateLighting() every second, and it used to rewrite
    // four layer opacities + two brightness filters every second even
    // when nothing had changed — on iOS Safari each write invalidates
    // the composited layers once a second, forever. Weights are
    // quantized to 1% steps and the whole function returns early when
    // nothing visible changed; during a day/night crossfade that is
    // roughly one write per ~30s instead of one per second, and at
    // steady times of day it is zero writes. Layers with 0% weight
    // are display:none (not just opacity:0) so the compositor does
    // not keep four full-screen photos alive — only the base night
    // layer plus the one(s) actually fading in. The 0.25s opacity
    // transition is unaffected: a layer reaches 0% only after fading
    // for ~an hour, so cutting its last 1% is invisible.
    const q = (v) => Math.round(Math.min(1, Math.max(0, v)) * 100) / 100;
    const qwNight = q(wNight);
    const qwSunrise = q(wSunrise);
    const qwDay = q(wDay);
    const qwSunset = q(wSunset);
    const brightness = 0.92 + qwDay * 0.08 + qwSunset * 0.04;
    const qBrightness = Math.round(brightness * 100) / 100;
    const last = this._lastLighting;
    if (
      last &&
      last.night === qwNight &&
      last.sunrise === qwSunrise &&
      last.day === qwDay &&
      last.sunset === qwSunset &&
      last.brightness === qBrightness
    ) {
      return;
    }
    this._lastLighting = {
      night: qwNight,
      sunrise: qwSunrise,
      day: qwDay,
      sunset: qwSunset,
      brightness: qBrightness
    };

    // The four renders are not aligned: the panel sits lowest in daylight
    // (top y 0.281), then sunrise (0.268), sunset (0.253), night (0.245).
    // Blend the per-photo frame quads by the same (quantized) weights
    // as the crossfade, and re-pin the card, so the blue card glides
    // with the frame when the day changes instead of sliding off it.
    // (The frame stays put — the card follows it. Round 3.3: this is
    // Musty's explicit trade-off — the card FILLS the frame in every
    // photo, and moves slightly with the frame on a day/night change,
    // rather than staying still but too small as the round-3.1 shared
    // quad made it.)
    const blended = [0, 1, 2, 3].map((i) => [
      qwNight * this.quadByPhoto.night[i][0] +
        qwSunrise * this.quadByPhoto.sunrise[i][0] +
        qwDay * this.quadByPhoto.daylight[i][0] +
        qwSunset * this.quadByPhoto.sunset[i][0],
      qwNight * this.quadByPhoto.night[i][1] +
        qwSunrise * this.quadByPhoto.sunrise[i][1] +
        qwDay * this.quadByPhoto.daylight[i][1] +
        qwSunset * this.quadByPhoto.sunset[i][1]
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
    this.layers.night.style.display = 'block';
    const overlays = [
      ['sunrise', qwSunrise],
      ['daylight', qwDay],
      ['sunset', qwSunset]
    ];
    for (const [key, w] of overlays) {
      const layer = this.layers[key];
      layer.style.opacity = String(w);
      // display:none when fully faded out (see header comment).
      layer.style.display = w > 0 ? 'block' : 'none';
    }

    // Adjust screen brightness slightly at night so it glows warmly without blinding
    this.boardWrap.style.filter = `brightness(${qBrightness.toFixed(2)})`;
    // The wall bar shares the room lighting so it does not glow flat at night.
    this.barWrap.style.filter = `brightness(${qBrightness.toFixed(2)})`;
  }

  refreshBoardTexture() {
    // The board is a pre-warped texture/canvas: after the source canvas
    // is redrawn (the 1s tick in main.js), re-warp it through the
    // current homography into the display canvas. Geometry is
    // unchanged, so only the warp runs — no layout work. The WebGL
    // path re-uploads the texture (the content generation bumped
    // below); the 2D fallback re-blits from the source canvas.
    //
    // The 1s tick calls this every second, but the board renderer only
    // bumps its `version` when the source canvas actually changed
    // (full redraw, or the countdown strip) — a full texture re-upload
    // every second was the lag. Skip entirely when nothing changed.
    // The wall bar needs no re-warp here either: setProhibitedBar
    // re-warps on its own whenever its text changes, and geometry
    // re-warps run through _refreshBoardTransform. A canvas with no
    // renderer attached (older callers) keeps the old always-refresh
    // behaviour.
    const renderer = this.boardCanvas._boardRenderer;
    if (renderer && typeof renderer.version === 'number') {
      if (renderer.version === this._boardCanvasVersion) return;
      this._boardCanvasVersion = renderer.version;
    }
    this._boardContentGen++;
    if (this._warpH) this._warpBoard();
    // No _warpBar() here: the bar re-warps on its own when its text
    // changes (setProhibitedBar) or its geometry changes
    // (_refreshBoardTransform). Re-warping its 24 clipped triangles
    // on every texture refresh was pure per-second waste.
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
    // Re-enabling motion should visibly breathe again — wake the loop
    // if it settled while motion was off.
    if (enabled) this._wakeLoop();
  }

  _bindEvents() {
    // Pause the breathing/parallax loop while the page is hidden
    // (background tab, locked/wall-display phone) and resume on
    // visible — the loop otherwise burns CPU/GPU for nothing.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this._pauseLoop();
      else this._resumeLoop();
    });

    window.addEventListener('resize', () => this._layoutStage());

    this.container.addEventListener('pointerdown', (e) => {
      this._wakeLoop();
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
      // Drag/contact only wakes the loop (lag fix, Dec 2026
      // follow-up): hover moves used to call _wakeLoop() on EVERY
      // pointermove, resetting the idle timer, so the loop never
      // settled while the user was touching/scrolling — and on iOS
      // every scroll attempt is a pointer drag. Hover (mouse, no
      // buttons) still updates the parallax target, but it does not
      // restart a settled loop or reset the idle clock; the room
      // follows the pointer again on the next real interaction.
      const activePointer = this.isDragging || e.buttons !== 0 || e.pointerType === 'touch';
      if (activePointer) this._wakeLoop();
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
   * (the board is too small there to pick a row). Board and Close-up
   * views: a tap on a prayer row opens that prayer's detail sheet; a tap
   * on the board that hits no row advances one stage (Board -> Close-up,
   * Close-up -> Room); a tap anywhere OUTSIDE the board zooms back out
   * to Room view. Drags never reach here (tap-vs-drag check in
   * _bindEvents: within ~10px and <400ms).
   */
  _handleTap(clientX, clientY) {
    // Do not hit-test while a view transition is in flight (600 ms): the row
    // rects are moving and a tap can be swallowed or land on the wrong row.
    // Queue the tap and replay it once the transition lands.
    if (this._viewAnimId !== null) {
      this._pendingTap = { x: clientX, y: clientY };
      return;
    }
    const br = this.boardWrap.getBoundingClientRect();
    const inBoard =
      clientX >= br.left && clientX <= br.right && clientY >= br.top && clientY <= br.bottom;
    if (this.viewMode === 'room') {
      if (inBoard) this.setViewMode('board');
      return;
    }
    if (this.onBoardTap && this.hitRows) {
      // Hit rows overlap after the projective warp (the top rows are
      // compressed, so a row's rect can cover the next row's centre) —
      // first-match would open the wrong prayer: tapping Zuhr's centre
      // opened Fajr. Among all rows containing the tap, open the one
      // whose centre is nearest the tap point.
      let best = null;
      let bestDist = Infinity;
      for (const { key, el } of this.hitRows) {
        const r = el.getBoundingClientRect();
        if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
          const dist = Math.abs(clientY - (r.top + r.height / 2));
          if (dist < bestDist) {
            bestDist = dist;
            best = key;
          }
        }
      }
      if (best) {
        this.onBoardTap(best);
        return;
      }
    }
    // Tap on the board but on no prayer row: Board view advances to the
    // close-up (main.js); Close-up goes back to Room. A tap outside the
    // board goes back to Room.
    if (inBoard) {
      if (this.viewMode === 'board') this.onBoardTapMiss?.();
      else this.setViewMode('room');
      return;
    }
    this.setViewMode('room');
  }

  _animate() {
    if (this._loopPaused) {
      this._animId = null;
      return;
    }
    const t = (performance.now() - this.startTime) * 0.001;

    // Drag follow (lag fix, Dec 2026 follow-up): while dragging the
    // pointer snaps to its target instead of easing 5%/frame — the
    // 0.05 easing was ~20 frames of lag behind the finger — and the
    // breathing sway freezes, so the room follows the drag exactly
    // instead of drifting on a sine underneath it. Hover keeps the
    // gentle 0.05 ease.
    if (this.isDragging) {
      this.pointer.x = this.pointer.targetX;
      this.pointer.y = this.pointer.targetY;
    } else {
      this.pointer.x += (this.pointer.targetX - this.pointer.x) * 0.05;
      this.pointer.y += (this.pointer.targetY - this.pointer.y) * 0.05;
    }

    const dragging = this.isDragging;
    const breatheRotY = !dragging && this.motionEnabled ? Math.sin(t * 0.35) * 1.9 : 0;
    const breatheRotX = !dragging && this.motionEnabled ? Math.cos(t * 0.27) * 0.85 : 0;
    // Ease the focus zoom (prayer detail) toward its target each frame.
    this.zoomCurrent += (this.zoomTarget - this.zoomCurrent) * 0.07;
    const breatheScale =
      (!dragging && this.motionEnabled ? 1.0 + Math.sin(t * 0.22) * 0.012 : 1.0) * this.zoomCurrent;

    const rotY = breatheRotY + this.pointer.x * 2.2 + this.dragOffset.x;
    const rotX = breatheRotX - this.pointer.y * 1.2 - this.dragOffset.y;
    const tx = -rotY * 2.8;
    const ty = rotX * 2.2;

    // Quantized transform write (lag fix, Dec 2026 follow-up): the
    // breathing sine moves the room ~0.01deg/frame, and rewriting
    // stage.style.transform every frame re-composites the whole
    // stage on iOS. Round the transform to 0.05deg / 0.1px / 0.001
    // scale and skip the write entirely when it did not change —
    // roughly 4–5x fewer style writes while breathing, with no
    // visible stepping (0.05deg is far below a pixel at this size).
    const qRotY = Math.round(rotY * 20) / 20;
    const qRotX = Math.round(rotX * 20) / 20;
    const qTx = Math.round(-qRotY * 2.8 * 10) / 10;
    const qTy = Math.round(qRotX * 2.2 * 10) / 10;
    const qScale = Math.round(breatheScale * 1000) / 1000;
    const transform = `translate3d(${qTx.toFixed(1)}px, ${qTy.toFixed(1)}px, 0) scale(${qScale.toFixed(3)}) rotateY(${qRotY.toFixed(2)}deg) rotateX(${qRotX.toFixed(2)}deg)`;
    if (transform !== this._lastTransform) {
      this.stage.style.transform = transform;
      this._lastTransform = transform;
    }

    // Idle settle (lag fix, Dec 2026): stop requesting frames once
    // nothing is moving — no view transition, focus zoom settled, not
    // dragging, and no interaction for 2s. The stage rests at its
    // final transform; _wakeLoop() restarts the loop on the next
    // touch, drag, pointer move or view change. Without this the loop
    // ran at 60fps forever, re-compositing the whole stage and
    // re-blurring the glass chrome on every frame.
    const zoomSettled = Math.abs(this.zoomCurrent - this.zoomTarget) < 0.002;
    if (
      this._viewAnimId === null &&
      zoomSettled &&
      !this.isDragging &&
      performance.now() - this._lastUserActivity > 2000
    ) {
      this._loopIdle = true;
      this._stoppedAt = performance.now();
      this._animId = null;
      return;
    }
    this._animId = requestAnimationFrame(() => this._animate());
  }

  /** Restart the breathing/parallax loop after an idle settle. */
  _wakeLoop() {
    this._lastUserActivity = performance.now();
    if (this._loopPaused) return;
    if (this._loopIdle) {
      // Keep the breathing phase continuous across the idle gap, so
      // waking never jumps the room (same trick as _resumeLoop).
      this.startTime += performance.now() - this._stoppedAt;
      this._loopIdle = false;
    }
    if (this._animId === null) this._animate();
  }

  /** Stop the breathing/parallax rAF loop (page hidden). */
  _pauseLoop() {
    if (this._loopPaused) return;
    this._loopPaused = true;
    this._hiddenAt = performance.now();
    if (this._animId !== null) {
      cancelAnimationFrame(this._animId);
      this._animId = null;
    }
  }

  /**
   * Restart the rAF loop (page visible). The breathing phase is kept
   * continuous across the hidden gap by shifting startTime forward,
   * so the room does not jump when the tab comes back.
   */
  _resumeLoop() {
    if (!this._loopPaused) return;
    this._loopPaused = false;
    this.startTime += performance.now() - this._hiddenAt;
    // Coming back counts as activity: clear any idle settle (but do
    // NOT call _wakeLoop here — it would shift startTime a second
    // time for the same gap).
    this._lastUserActivity = performance.now();
    this._loopIdle = false;
    if (this._animId === null) this._animate();
  }
}
