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

    // View modes: 'board' (default, zoomed in on the prayer board) and
    // 'room' (whole 896x1200 photo fits, both arched windows visible).
    this.viewMode = 'board';
    // Extra zoom applied when a prayer detail sheet is open (1 = normal).
    this.zoomTarget = 1;
    this.zoomCurrent = 1;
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

    // Exact normalized inner-screen corners inside the 896x1200 bronze frame
    this.quadNorm = [
      [0.4205, 0.2530], // Top-Left
      [0.7445, 0.2025], // Top-Right
      [0.7445, 0.5865], // Bottom-Right
      [0.4205, 0.5975]  // Bottom-Left
    ];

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
    // Smooth ~600ms transition between board view and room view.
    this.stage.style.transition =
      'width 0.6s ease, height 0.6s ease, margin-left 0.6s ease, margin-top 0.6s ease';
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
    this.hitLayer.style.transition = 'transform 0.6s ease';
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

  /** Switch between 'board' (default zoom) and 'room' (whole photo, both windows). */
  setViewMode(mode) {
    if (mode !== 'board' && mode !== 'room') return;
    this.viewMode = mode;
    if (mode === 'room') this.setFocusZoom(1);
    this._layoutStage();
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

  _layoutStage() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const imgAspect = 896 / 1200; // 0.7467

    // Board view (default, unchanged): zoom closer (~1.26x) centered on the
    // display board (0.58, 0.42) so text is large and crisp while keeping
    // the arched windows, sunbeams, and brass pendant lamps beautifully framed.
    // Room view: fit the whole 896x1200 photo in the viewport so BOTH
    // arched windows are visible, board still visible in the centre.
    let stageW, stageH;
    if (this.viewMode === 'room') {
      if (vw / vh > imgAspect) {
        stageH = vh;
        stageW = stageH * imgAspect;
      } else {
        stageW = vw;
        stageH = stageW / imgAspect;
      }
      this.container.style.background =
        'radial-gradient(circle at 50% 42%, #1d262b 0%, #070d14 75%)';
    } else if (vw / vh > imgAspect) {
      stageH = vh * 1.32;
      stageW = stageH * imgAspect;
      if (stageW < vw * 1.06 && vw / vh < 1.25) {
        stageW = vw * 1.12;
        stageH = stageW / imgAspect;
      }
      this.container.style.background =
        'radial-gradient(circle at 50% 42%, #1d262b 0%, #070d14 75%)';
    } else {
      stageH = vh * 1.28;
      stageW = stageH * imgAspect;
    }

    this.stageW = stageW;
    this.stageH = stageH;
    this.stage.style.width = `${stageW}px`;
    this.stage.style.height = `${stageH}px`;
    if (this.viewMode === 'room') {
      // Centre the whole photo in the viewport.
      this.stage.style.marginLeft = `${-stageW / 2}px`;
      this.stage.style.marginTop = `${-stageH / 2}px`;
    } else {
      // Shift focal center slightly toward the display board's center (56.5% X, 43.5% Y)
      this.stage.style.marginLeft = `${-stageW * 0.565}px`;
      this.stage.style.marginTop = `${-stageH * 0.435}px`;
    }

    // Recompute exact CSS matrix3d for the live display board inside the bronze frame
    const dst = this.quadNorm.map(([nx, ny]) => [nx * stageW, ny * stageH]);
    const boardMatrix = computeMatrix3d(
      this.boardCanvas.width,
      this.boardCanvas.height,
      dst
    );
    this.boardWrap.style.transition = 'transform 0.6s ease';
    this.boardWrap.style.transform = boardMatrix;
    // Hit layer follows the board exactly, with the same homography.
    if (this.hitLayer) this.hitLayer.style.transform = boardMatrix;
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

  /** Tap on a prayer row (via the hit layer) -> onBoardTap(rowKey). */
  _handleTap(clientX, clientY) {
    if (!this.hitRows || !this.onBoardTap) return;
    for (const { key, el } of this.hitRows) {
      const r = el.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        this.onBoardTap(key);
        return;
      }
    }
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
