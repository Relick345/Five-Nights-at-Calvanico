import {
  VANTA_PAINTS,
  VANTA_WHEELS,
  VANTA_INTERIORS,
  VANTA_POWER_TIERS,
  VANTA_AERO_KITS,
  VANTA_WHEEL_SHEET_URL,
  sanitizeCarConfig,
  computeCarStats,
} from './config.js';

const STEP_KEYS = ['power', 'aero', 'colours', 'wheels', 'interior', 'finish'];
const STEP_LABELS = ['Power', 'Aero', 'Colours', 'Wheels', 'Interior', 'Finish'];

// Eases & measured reference tables
const outCubic = (t) => 1 - Math.pow(1 - t, 3);
const inOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const inOutQuart = (t) => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2);

function cubicBezierEase(x1, y1, x2, y2) {
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const inv = 1 - t;
      const bx = 3 * inv * inv * t * x1 + 3 * inv * t * t * x2 + t * t * t;
      const dx = 3 * inv * inv * x1 + 6 * inv * t * (x2 - x1) + 3 * t * t * (1 - x2);
      if (Math.abs(dx) < 1e-5) break;
      t = Math.max(0, Math.min(1, t - (bx - x) / dx));
    }
    const inv = 1 - t;
    return 3 * inv * inv * t * y1 + 3 * inv * t * t * y2 + t * t * t;
  };
}

const tickerEase = cubicBezierEase(0.6, 0, 0.2, 1);

const WIPE_TABLE = [
  [0, 0],
  [0.03, 0.03],
  [0.086, 0.26],
  [0.157, 0.53],
  [0.229, 0.68],
  [0.3, 0.77],
  [0.371, 0.85],
  [0.443, 0.895],
  [0.57, 0.945],
  [0.72, 0.975],
  [1, 1],
];

function wipeEase(t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  for (let i = 0; i < WIPE_TABLE.length - 1; i++) {
    const [t0, v0] = WIPE_TABLE[i];
    const [t1, v1] = WIPE_TABLE[i + 1];
    if (t >= t0 && t <= t1) {
      const f = (t - t0) / (t1 - t0);
      return v0 + (v1 - v0) * f;
    }
  }
  return 1;
}

function sampleLogTable(table, timeSec) {
  if (timeSec <= table[0][0]) return table[0][1];
  const last = table[table.length - 1];
  if (timeSec >= last[0]) return last[1];
  for (let i = 0; i < table.length - 1; i++) {
    const [t0, r0] = table[i];
    const [t1, r1] = table[i + 1];
    if (timeSec >= t0 && timeSec <= t1) {
      const f = (timeSec - t0) / (t1 - t0);
      return Math.exp(Math.log(Math.max(0.1, r0)) * (1 - f) + Math.log(Math.max(0.1, r1)) * f);
    }
  }
  return last[1];
}

const COLOUR_RAD_TABLE = [
  [0, 15],
  [0.25, 64],
  [0.53, 316],
];

const HUB_RAD_TABLE = [
  [0, 9],
  [0.07, 14],
  [0.15, 19],
  [0.22, 25],
  [0.28, 29],
  [0.37, 38],
  [0.43, 62],
  [0.52, 110],
  [0.58, 200],
  [0.65, 330],
];

const MAT_RAD_TABLE = [
  [0, 2.6],
  [0.15, 5],
  [0.22, 9],
  [0.3, 14],
  [0.39, 21],
  [0.45, 28],
  [0.54, 40],
  [0.62, 57],
  [0.69, 80],
  [0.77, 130],
  [0.84, 190],
  [0.92, 260],
  [0.99, 350],
];

const MAT_FRAMINGS = [
  { scale: 1, ox: 50, oy: 50 },
  { scale: 1.55, ox: 28, oy: 38 },
  { scale: 1.45, ox: 72, oy: 62 },
];

function higgsUrl(rawUrl, w) {
  return `https://images.higgs.ai/?default=1&output=webp&url=${encodeURIComponent(rawUrl)}&w=${w}&q=85`;
}

function loadImageWithTimeout(src, timeoutMs = 14000) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('Image load timeout'));
    }, timeoutMs);
    img.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error('Image load failed'));
    };
    img.src = src;
  });
}

function canvasToBlobUrl(canvas, type = 'image/webp', quality = 0.9) {
  return new Promise((resolve) => {
    try {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(URL.createObjectURL(blob));
          else resolve(canvas.toDataURL(type, quality));
        },
        type,
        quality
      );
    } catch {
      try {
        resolve(canvas.toDataURL());
      } catch {
        resolve('');
      }
    }
  });
}

// High-craft procedural fallback canvases in case external CDN is unreachable
function makeFallbackSideCanvas(paint) {
  const c = document.createElement('canvas');
  c.width = 1920;
  c.height = 1080;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, c.width, c.height);

  // Studio top rim glow
  const glow = ctx.createRadialGradient(940, 520, 40, 940, 560, 760);
  glow.addColorStop(0, paint.dot + '55');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, c.width, c.height);

  // Coupe silhouette matching normalized 3840x2160 proportions (/2)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(140, 730);
  ctx.quadraticCurveTo(185, 585, 520, 540);
  ctx.quadraticCurveTo(790, 395, 1130, 395);
  ctx.quadraticCurveTo(1440, 420, 1705, 535);
  ctx.lineTo(1748, 690);
  ctx.lineTo(1640, 775);
  ctx.lineTo(240, 775);
  ctx.closePath();

  const bodyGrad = ctx.createLinearGradient(0, 390, 0, 790);
  bodyGrad.addColorStop(0, '#ffffff');
  bodyGrad.addColorStop(0.18, paint.dot);
  bodyGrad.addColorStop(0.65, '#191416');
  bodyGrad.addColorStop(1, '#050405');
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // Rear GT Wing
  ctx.fillStyle = '#18181b';
  ctx.fillRect(1605, 435, 145, 20);
  ctx.fillRect(1645, 455, 22, 85);

  // Side glass
  ctx.beginPath();
  ctx.moveTo(645, 525);
  ctx.quadraticCurveTo(860, 420, 1165, 432);
  ctx.lineTo(1310, 520);
  ctx.closePath();
  const winGrad = ctx.createLinearGradient(0, 420, 0, 530);
  winGrad.addColorStop(0, '#3a3d45');
  winGrad.addColorStop(1, '#090a0d');
  ctx.fillStyle = winGrad;
  ctx.fill();

  // LED Headlight & crimson tail
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(175, 622, 85, 12);
  ctx.fillStyle = '#c42a2a';
  ctx.fillRect(1655, 595, 76, 14);
  ctx.restore();

  // Dark wheel wells at exact normalized hub locations (903/2=451.5, 2920/2=1460, y=1333/2=666.5)
  for (const hx of [451.5, 1460]) {
    ctx.beginPath();
    ctx.arc(hx, 666.5, 122, 0, Math.PI * 2);
    ctx.fillStyle = '#050404';
    ctx.fill();
  }
  return c;
}

function makeFallbackWheelLayers(wheelIdx) {
  const rimC = document.createElement('canvas');
  rimC.width = 680;
  rimC.height = 680;
  const rctx = rimC.getContext('2d');
  const cx = 340;
  const cy = 340;

  // Tyre outer ring
  rctx.beginPath();
  rctx.arc(cx, cy, 322, 0, Math.PI * 2);
  rctx.fillStyle = '#121214';
  rctx.fill();

  // Rim barrel
  rctx.beginPath();
  rctx.arc(cx, cy, 245, 0, Math.PI * 2);
  rctx.fillStyle = '#202226';
  rctx.fill();
  rctx.lineWidth = 18;
  rctx.strokeStyle = wheelIdx === 0 ? '#787f8a' : wheelIdx === 1 ? '#363a42' : '#1b1d22';
  rctx.stroke();

  // Spokes
  const spokes = wheelIdx === 0 ? 5 : wheelIdx === 1 ? 10 : 7;
  rctx.save();
  rctx.translate(cx, cy);
  for (let i = 0; i < spokes; i++) {
    rctx.rotate((Math.PI * 2) / spokes);
    rctx.fillStyle = wheelIdx === 0 ? '#8c94a0' : wheelIdx === 1 ? '#454a54' : '#2a2d35';
    rctx.fillRect(-14, -238, 28, 215);
    if (wheelIdx === 0) {
      rctx.fillStyle = '#4e545e';
      rctx.fillRect(16, -235, 11, 200);
    }
  }
  // Center lock
  rctx.beginPath();
  rctx.arc(0, 0, 52, 0, Math.PI * 2);
  rctx.fillStyle = wheelIdx === 1 ? '#d4af37' : wheelIdx === 2 ? '#c42a2a' : '#2c2f36';
  rctx.fill();
  rctx.restore();

  // Static red caliper
  const calC = document.createElement('canvas');
  calC.width = 680;
  calC.height = 680;
  const cctx = calC.getContext('2d');
  cctx.save();
  cctx.translate(cx, cy);
  cctx.beginPath();
  cctx.arc(0, 0, 185, -0.58, 0.58);
  cctx.arc(0, 0, 128, 0.58, -0.58, true);
  cctx.closePath();
  cctx.fillStyle = '#c42a2a';
  cctx.fill();
  cctx.restore();

  // Thumb
  const thC = document.createElement('canvas');
  thC.width = 300;
  thC.height = 300;
  const tctx = thC.getContext('2d');
  tctx.drawImage(rimC, 0, 0, 300, 300);
  tctx.drawImage(calC, 0, 0, 300, 300);

  return { rimC, calC, thC };
}

function makeFallbackSwatchCanvas(mat) {
  const c = document.createElement('canvas');
  c.width = 240;
  c.height = 240;
  const ctx = c.getContext('2d');
  const baseHex = `#${mat.cabinHex.toString(16).padStart(6, '0')}`;
  const stitchHex = `#${mat.stitchHex.toString(16).padStart(6, '0')}`;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 240, 240);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 2;
  for (let i = -240; i < 480; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 240, 240);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 240, 0);
    ctx.lineTo(i, 240);
    ctx.stroke();
  }
  ctx.strokeStyle = stitchHex;
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 120);
  ctx.lineTo(240, 120);
  ctx.stroke();
  return c;
}

function makeFallbackTopCanvas(paint) {
  const c = document.createElement('canvas');
  c.width = 1200;
  c.height = 680;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f0ece9';
  ctx.fillRect(0, 0, 1200, 680);

  ctx.save();
  ctx.shadowColor = 'rgba(20,14,14,0.28)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 18;
  ctx.beginPath();
  ctx.roundRect(140, 155, 920, 370, 150);
  ctx.fillStyle = paint.dot;
  ctx.fill();
  ctx.restore();

  // Glass canopy
  ctx.beginPath();
  ctx.roundRect(410, 215, 420, 250, 95);
  ctx.fillStyle = '#141518';
  ctx.fill();
  return c;
}

function processSideImageToCanvas(img) {
  const w = img.naturalWidth || 1920;
  const h = img.naturalHeight || 1080;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  const imd = ctx.getImageData(0, 0, w, h);
  const data = imd.data;
  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) {
    lut[i] = Math.max(0, Math.min(255, Math.round(((i - 10) * 255) / 245)));
  }
  for (let i = 0; i < data.length; i += 4) {
    data[i] = lut[data[i]];
    data[i + 1] = lut[data[i + 1]];
    data[i + 2] = lut[data[i + 2]];
  }
  ctx.putImageData(imd, 0, 0);
  return c;
}

function processWheelSheetToCanvases(img) {
  const natW = img.naturalWidth || 2688;
  const scale = natW / 2688;
  const out = [];

  for (let wi = 0; wi < VANTA_WHEELS.length; wi++) {
    const [rawHx, rawHy] = VANTA_WHEELS[wi].hub;
    const hx = rawHx * scale;
    const hy = rawHy * scale;

    // 1. 680x680 crop centered on hub
    const size = 680;
    const half = 340;
    const srcC = document.createElement('canvas');
    srcC.width = size;
    srcC.height = size;
    const sctx = srcC.getContext('2d');
    sctx.drawImage(
      img,
      hx - half * scale,
      hy - half * scale,
      size * scale,
      size * scale,
      0,
      0,
      size,
      size
    );
    const srcData = sctx.getImageData(0, 0, size, size).data;

    // Redness per pixel
    const redRaw = new Float32Array(size * size);
    for (let p = 0; p < size * size; p++) {
      const idx = p * 4;
      const r = srcData[idx];
      const g = srcData[idx + 1];
      const b = srcData[idx + 2];
      const v = (r - 1.5 * Math.max(g, b) - 25) / 40;
      redRaw[p] = v <= 0 ? 0 : v >= 1 ? 1 : v;
    }

    // 7x7 max filter weighted by 1 - 0.12*max(|dx|,|dy|)
    const redGrown = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      const y0 = Math.max(0, y - 3);
      const y1 = Math.min(size - 1, y + 3);
      for (let x = 0; x < size; x++) {
        const p = y * size + x;
        let mx = redRaw[p];
        if (mx < 1) {
          const x0 = Math.max(0, x - 3);
          const x1 = Math.min(size - 1, x + 3);
          for (let ny = y0; ny <= y1; ny++) {
            const dy = Math.abs(ny - y);
            const row = ny * size;
            for (let nx = x0; nx <= x1; nx++) {
              const rv = redRaw[row + nx];
              if (rv > 0) {
                const wgt = 1 - 0.12 * Math.max(Math.abs(nx - x), dy);
                const val = rv * wgt;
                if (val > mx) mx = val;
              }
            }
          }
        }
        redGrown[p] = mx;
      }
    }

    // Build rotating rim & static caliper
    const rimC = document.createElement('canvas');
    rimC.width = size;
    rimC.height = size;
    const rctx = rimC.getContext('2d');
    const rimImg = rctx.createImageData(size, size);

    const calC = document.createElement('canvas');
    calC.width = size;
    calC.height = size;
    const cctx = calC.getContext('2d');
    const calImg = cctx.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      const dy = y - half;
      for (let x = 0; x < size; x++) {
        const dx = x - half;
        const p = y * size + x;
        const idx = p * 4;
        const dist = Math.hypot(dx, dy);
        const roundA = Math.max(0, Math.min(1, (330 - dist) / 6));
        const gRed = redGrown[p];

        const sr = srcData[idx];
        const sg = srcData[idx + 1];
        const sb = srcData[idx + 2];

        // Rotating rim: blend red caliper pixels toward dark disc rgb(34,33,34)
        rimImg.data[idx] = Math.round(sr * (1 - gRed) + 34 * gRed);
        rimImg.data[idx + 1] = Math.round(sg * (1 - gRed) + 33 * gRed);
        rimImg.data[idx + 2] = Math.round(sb * (1 - gRed) + 34 * gRed);
        rimImg.data[idx + 3] = Math.round(roundA * 255);

        // Static caliper: original pixels with alpha = roundA * grownRedness
        calImg.data[idx] = sr;
        calImg.data[idx + 1] = sg;
        calImg.data[idx + 2] = sb;
        calImg.data[idx + 3] = Math.round(roundA * gRed * 255);
      }
    }
    rctx.putImageData(rimImg, 0, 0);
    cctx.putImageData(calImg, 0, 0);

    // 2. Thumbnail 780x780 round crop -> 300x300
    const thRaw = document.createElement('canvas');
    thRaw.width = 780;
    thRaw.height = 780;
    const trctx = thRaw.getContext('2d');
    trctx.drawImage(
      img,
      hx - 390 * scale,
      hy - 390 * scale,
      780 * scale,
      780 * scale,
      0,
      0,
      780,
      780
    );
    const thImd = trctx.getImageData(0, 0, 780, 780);
    for (let y = 0; y < 780; y++) {
      const dy = y - 390;
      for (let x = 0; x < 780; x++) {
        const dx = x - 390;
        const dist = Math.hypot(dx, dy);
        const a = Math.max(0, Math.min(1, (382 - dist) / 4));
        thImd.data[(y * 780 + x) * 4 + 3] = Math.round(a * 255);
      }
    }
    trctx.putImageData(thImd, 0, 0);

    const thC = document.createElement('canvas');
    thC.width = 300;
    thC.height = 300;
    const tctx = thC.getContext('2d');
    tctx.imageSmoothingEnabled = true;
    tctx.imageSmoothingQuality = 'high';
    tctx.drawImage(thRaw, 0, 0, 300, 300);

    out.push({ rimC, calC, thC });
  }
  return out;
}

export class VantaCarConfigurator {
  constructor(rootEl, { initialConfig, onChange, onSaveAndClose, onCancel } = {}) {
    this.root = rootEl;
    this.onChange = onChange || (() => {});
    this.onSaveAndClose = onSaveAndClose || (() => {});
    this.onCancel = onCancel || (() => {});

    this.cfg = sanitizeCarConfig(initialConfig);
    this.paintIdx = Math.max(0, VANTA_PAINTS.findIndex((p) => p.id === this.cfg.paint));
    this.wheelIdx = Math.max(0, VANTA_WHEELS.findIndex((w) => w.id === this.cfg.wheel));
    this.matIdx = Math.max(0, VANTA_INTERIORS.findIndex((m) => m.id === this.cfg.interior));
    this.powerIdx = Math.max(0, VANTA_POWER_TIERS.findIndex((p) => p.id === this.cfg.power));
    this.aeroIdx = Math.max(0, VANTA_AERO_KITS.findIndex((a) => a.id === this.cfg.aero));

    this.step = 'colours'; // 'power' | 'aero' | 'colours' | 'wheels' | 'interior' | 'finish'
    this.isOpen = false;
    this.assetsReady = false;
    this.assetsLoading = false;
    this.assets = {
      sides: [],
      tops: [],
      rims: [],
      calipers: [],
      wheelThumbs: [],
      interiors: [],
      swatches: [],
    };

    // Camera / layout state
    this.zoom = 0;
    this.push = 0;
    this.tickerPos = this.paintIdx;
    this.matFramingIdx = 0;
    this.layout = {};
    this.wheelAngles = [0, 0, 0];

    // Tween runner & 1-deep request queue
    this.tweens = [];
    this.busy = false;
    this.queuedReq = null;
    this.lastScrollStepAt = 0;
    this.wheelGesture = { lastTime: 0, lastDir: 0, lastDelta: 0, startedAt: 0 };
    this.touchStart = null;

    // Arrow cursor physics (Colours step)
    this.arrow = { x: 0, y: 0, tx: 0, ty: 0, rot: 0, vis: 0, ghost: 1, inside: false };

    this._rafId = null;
    this._boundResize = () => this.recomputeLayout();
    this._boundKeyDown = (e) => this._onKeyDown(e);
    this._boundWheel = (e) => this._onWheel(e);

    this._buildDOM();
    this._bindEvents();
  }

  setConfig(cfg) {
    this.cfg = sanitizeCarConfig(cfg);
    this.paintIdx = Math.max(0, VANTA_PAINTS.findIndex((p) => p.id === this.cfg.paint));
    this.wheelIdx = Math.max(0, VANTA_WHEELS.findIndex((w) => w.id === this.cfg.wheel));
    this.matIdx = Math.max(0, VANTA_INTERIORS.findIndex((m) => m.id === this.cfg.interior));
    this.powerIdx = Math.max(0, VANTA_POWER_TIERS.findIndex((p) => p.id === this.cfg.power));
    this.aeroIdx = Math.max(0, VANTA_AERO_KITS.findIndex((a) => a.id === this.cfg.aero));
    this.tickerPos = this.paintIdx;
    this._syncAllSelectionsImmediate();
  }

  getConfig() {
    return sanitizeCarConfig({
      paint: VANTA_PAINTS[this.paintIdx]?.id || 'crimson',
      wheel: VANTA_WHEELS[this.wheelIdx]?.id || 'aero',
      interior: VANTA_INTERIORS[this.matIdx]?.id || 'carbon',
      power: VANTA_POWER_TIERS[this.powerIdx]?.id || 'v8_track',
      aero: VANTA_AERO_KITS[this.aeroIdx]?.id || 'gt_wing',
    });
  }

  _emitChange() {
    this.cfg = this.getConfig();
    this._updatePriceAndMeta();
    this.onChange(this.cfg);
  }

  async open(initialStep = 'colours') {
    if (this.isOpen) return;
    this.isOpen = true;
    this.root.style.display = 'block';
    this.root.classList.remove('ready');
    this.step = STEP_KEYS.includes(initialStep) ? initialStep : 'colours';
    this.busy = false;
    this.queuedReq = null;
    this.tweens = [];
    this.zoom = this.step === 'wheels' || this.step === 'interior' ? 1 : 0;
    this.push = this.step === 'interior' ? 0.22 : 0;
    this.tickerPos = this.paintIdx;
    this.matFramingIdx = 0;

    window.addEventListener('resize', this._boundResize);
    window.addEventListener('keydown', this._boundKeyDown);
    this.root.addEventListener('wheel', this._boundWheel, { passive: false });

    this._startLoop();
    await this._ensureAssetsLoaded();
    if (!this.isOpen) return;

    this._applyImagesToDOM();
    this._syncAllSelectionsImmediate();
    this.recomputeLayout();
    this._applyStepInstant(this.step);
    requestAnimationFrame(() => {
      if (this.isOpen) this.root.classList.add('ready');
    });
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.classList.remove('ready');
    this.root.style.display = 'none';
    this.tweens = [];
    this.busy = false;
    this.queuedReq = null;
    window.removeEventListener('resize', this._boundResize);
    window.removeEventListener('keydown', this._boundKeyDown);
    this.root.removeEventListener('wheel', this._boundWheel);
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  async _ensureAssetsLoaded() {
    if (this.assetsReady) return;
    if (this.assetsLoading) {
      while (this.assetsLoading) {
        await new Promise((r) => setTimeout(r, 60));
      }
      return;
    }
    this.assetsLoading = true;
    const loaderEl = this.root.querySelector('#vc-loader');
    const loaderText = this.root.querySelector('#vc-loader-txt');
    if (loaderEl) loaderEl.style.display = 'flex';

    try {
      const fontsReady = document.fonts?.ready?.catch(() => {}) || Promise.resolve();

      // 1. Load & process Side Views
      if (loaderText) loaderText.textContent = 'Elaborazione studio carrozzeria VANTA R...';
      const sidePromises = VANTA_PAINTS.map(async (paint) => {
        try {
          const img = await loadImageWithTimeout(higgsUrl(paint.sideUrl, 3840), 11000);
          const proc = processSideImageToCanvas(img);
          return await canvasToBlobUrl(proc, 'image/jpeg', 0.92);
        } catch {
          const fb = makeFallbackSideCanvas(paint);
          return await canvasToBlobUrl(fb, 'image/jpeg', 0.92);
        }
      });

      // 2. Load & process Wheel Sheet (rotating rims, static red calipers, 300px thumbs)
      const wheelPromise = (async () => {
        try {
          const sheet = await loadImageWithTimeout(higgsUrl(VANTA_WHEEL_SHEET_URL, 2688), 11000);
          const layers = processWheelSheetToCanvases(sheet);
          return await Promise.all(
            layers.map(async ({ rimC, calC, thC }) => ({
              rim: await canvasToBlobUrl(rimC, 'image/webp', 0.9),
              cal: await canvasToBlobUrl(calC, 'image/webp', 0.9),
              thumb: await canvasToBlobUrl(thC, 'image/webp', 0.9),
            }))
          );
        } catch {
          return await Promise.all(
            VANTA_WHEELS.map(async (_, idx) => {
              const { rimC, calC, thC } = makeFallbackWheelLayers(idx);
              return {
                rim: await canvasToBlobUrl(rimC, 'image/webp', 0.9),
                cal: await canvasToBlobUrl(calC, 'image/webp', 0.9),
                thumb: await canvasToBlobUrl(thC, 'image/webp', 0.9),
              };
            })
          );
        }
      })();

      // 3. Load Interiors & extract 240x240 material swatches
      const intPromises = VANTA_INTERIORS.map(async (mat) => {
        const url = higgsUrl(mat.url, 2688);
        try {
          const img = await loadImageWithTimeout(url, 11000);
          const natW = img.naturalWidth || 2688;
          const sc = natW / 2688;
          const swC = document.createElement('canvas');
          swC.width = 240;
          swC.height = 240;
          const ctx = swC.getContext('2d');
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 380 * sc, 560 * sc, 700 * sc, 700 * sc, 0, 0, 240, 240);
          const swUrl = await canvasToBlobUrl(swC, 'image/webp', 0.9);
          return { shot: url, swatch: swUrl };
        } catch {
          const fbSw = makeFallbackSwatchCanvas(mat);
          const swUrl = await canvasToBlobUrl(fbSw, 'image/webp', 0.9);
          return { shot: swUrl, swatch: swUrl };
        }
      });

      // 4. Load Top Views
      const topPromises = VANTA_PAINTS.map(async (paint) => {
        const url = higgsUrl(paint.topUrl, 2000);
        try {
          await loadImageWithTimeout(url, 11000);
          return url;
        } catch {
          const fb = makeFallbackTopCanvas(paint);
          return await canvasToBlobUrl(fb, 'image/jpeg', 0.92);
        }
      });

      const [sides, wheels, interiors, tops] = await Promise.all([
        Promise.all(sidePromises),
        wheelPromise,
        Promise.all(intPromises),
        Promise.all(topPromises),
        fontsReady,
      ]);

      this.assets.sides = sides;
      this.assets.tops = tops;
      this.assets.rims = wheels.map((w) => w.rim);
      this.assets.calipers = wheels.map((w) => w.cal);
      this.assets.wheelThumbs = wheels.map((w) => w.thumb);
      this.assets.interiors = interiors.map((i) => i.shot);
      this.assets.swatches = interiors.map((i) => i.swatch);
      this.assetsReady = true;
    } finally {
      this.assetsLoading = false;
      if (loaderEl) loaderEl.style.display = 'none';
    }
  }

  _buildHeaderMarkup(theme) {
    const isLight = theme === 'light';
    const nextLabel = isLight ? 'Salva & Corri' : 'Next step';
    const tabsHtml = STEP_KEYS.map(
      (k, i) => `<button type="button" class="vc-tab" data-step="${k}">${STEP_LABELS[i]}</button>`
    ).join('');
    return `
      <header class="vc-header ${theme}">
        <div class="vc-brand-wrap">
          <button type="button" class="vc-back-lobby" title="Torna alla Lobby">← Lobby</button>
          <span class="vc-brand">VANTA R</span>
        </div>
        <div class="vc-tabbar">
          <div class="vc-pill"></div>
          ${tabsHtml}
        </div>
        <div class="vc-price">$ 189,000</div>
        <button type="button" class="vc-next-btn ${isLight ? 'is-checkout' : ''}">
          <span class="vc-next-label">${nextLabel}</span>
          <svg class="vc-btn-arrow" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M2.5 8h10M9 3.5L13.5 8 9 12.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
      </header>
    `;
  }

  _buildDOM() {
    const paintLayersHtml = VANTA_PAINTS.map(
      (p, idx) => `
      <div class="vc-paint-layer" data-paint="${idx}" style="background:${p.stage};">
        <div class="vc-carbox"><img class="vc-side-img" alt="VANTA R ${p.name}" decoding="async" /></div>
      </div>`
    ).join('');

    const wheelStacksHtml = VANTA_WHEELS.map(
      (_, wi) => `
      <div class="vc-rs" data-wheel="${wi}">
        <img class="vc-rim" alt="" decoding="async" />
        <img class="vc-cal" alt="" decoding="async" />
      </div>`
    ).join('');

    const tickerItemsHtml = VANTA_PAINTS.map(
      (p, idx) => `
      <button type="button" class="vc-tk" data-paint="${idx}">
        <span class="vc-tk-num">${p.num}</span>
        <span class="vc-tk-name">${p.name}</span>
        <span class="vc-tk-dot" style="background:${p.dot};"></span>
        ${idx < VANTA_PAINTS.length - 1 ? '<span class="vc-tk-sep"></span>' : ''}
      </button>`
    ).join('');

    const wheelCardsHtml = VANTA_WHEELS.map(
      (w, idx) => `
      <button type="button" class="vc-wc" data-wheel="${idx}">
        <div class="vc-wc-text">
          <div class="vc-wc-title"><span class="vc-wc-num">${w.num}</span><span>${w.name}</span></div>
          <div class="vc-wc-sub">${w.subtitle}</div>
        </div>
        <img class="vc-wc-thumb" alt="${w.name}" />
      </button>`
    ).join('');

    const powerCardsHtml = VANTA_POWER_TIERS.map(
      (pw, idx) => `
      <button type="button" class="vc-spec-card-btn" data-power="${idx}">
        <div class="vc-sc-head">
          <span class="vc-sc-num">${pw.num}</span>
          <span class="vc-sc-name">${pw.name}</span>
          <span class="vc-sc-price">${pw.price > 0 ? `+$${pw.price.toLocaleString('en-US')}` : 'STD'}</span>
        </div>
        <div class="vc-sc-sub">${pw.subtitle} · ${pw.upgradeLabel}</div>
        <div class="vc-sc-bars">
          <div class="vc-sc-bar-row"><span>POTENZA</span><div class="vc-sc-track"><i style="width:${Math.round((pw.hp / 960) * 100)}%"></i></div></div>
          <div class="vc-sc-bar-row"><span>BOOST</span><div class="vc-sc-track"><i style="width:${Math.round(((pw.boostMult - 0.85) / 0.35) * 100)}%"></i></div></div>
        </div>
      </button>`
    ).join('');

    const aeroCardsHtml = VANTA_AERO_KITS.map(
      (ae, idx) => `
      <button type="button" class="vc-spec-card-btn" data-aero="${idx}">
        <div class="vc-sc-head">
          <span class="vc-sc-num">${ae.num}</span>
          <span class="vc-sc-name">${ae.name}</span>
          <span class="vc-sc-price">${ae.price > 0 ? `+$${ae.price.toLocaleString('en-US')}` : 'STD'}</span>
        </div>
        <div class="vc-sc-sub">${ae.subtitle} · ${ae.downforceKg} kg downforce</div>
        <div class="vc-sc-bars">
          <div class="vc-sc-bar-row"><span>CARICO AERO</span><div class="vc-sc-track"><i style="width:${Math.round((ae.downforceKg / 520) * 100)}%"></i></div></div>
          <div class="vc-sc-bar-row"><span>DRIFT GRIP</span><div class="vc-sc-track"><i style="width:${Math.round(((ae.driftGrip - 0.88) / 0.34) * 100)}%"></i></div></div>
        </div>
      </button>`
    ).join('');

    const interiorShotsHtml = VANTA_INTERIORS.map(
      (m, idx) => `<div class="vc-shot" data-mat="${idx}"><img alt="${m.fullName}" decoding="async" /></div>`
    ).join('');

    const matCardsHtml = VANTA_INTERIORS.map(
      (m, idx) => `
      <button type="button" class="vc-mc" data-mat="${idx}">
        <div class="vc-mc-title">
          <span class="vc-mc-num">${m.num}</span> ${m.line1}<br />${m.line2}
        </div>
        <div class="vc-mc-swatch">
          <span class="vc-sw-l"></span>
          <span class="vc-sw-r"></span>
        </div>
      </button>`
    ).join('');

    const topImgsHtml = VANTA_PAINTS.map(
      (p, idx) => `<img class="vc-top-img" data-paint="${idx}" alt="VANTA R ${p.name} Top View" />`
    ).join('');

    this.root.innerHTML = `
      <div id="vc-loader" class="vc-loader">
        <div class="vc-loader-brand">VANTA R</div>
        <div id="vc-loader-txt" class="vc-loader-txt">Preparazione configuratore studio...</div>
      </div>

      <section id="vc-dark" class="vc-dark">
        ${this._buildHeaderMarkup('dark')}

        <div id="vc-world" class="vc-world">
          <div id="vc-layers" class="vc-layers">${paintLayersHtml}</div>
          <div id="vc-rimbox" class="vc-carbox vc-rimbox">
            <div class="vc-slot vc-slot-rear">
              <div class="vc-dip"></div>
              ${wheelStacksHtml}
            </div>
            <div class="vc-slot vc-slot-front">
              <div class="vc-dip"></div>
              ${wheelStacksHtml}
            </div>
          </div>
        </div>

        <div id="vc-ticker" class="vc-ticker">
          <div id="vc-track" class="vc-track">${tickerItemsHtml}</div>
        </div>

        <div id="vc-arrow" class="vc-arrow" aria-hidden="true">
          <svg viewBox="0 0 28 28" fill="none">
            <path d="M4 14h19M16 7l7 7-7 7" stroke="#c42a2a" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>

        <div id="vc-powerCards" class="vc-side-cards">${powerCardsHtml}</div>
        <div id="vc-aeroCards" class="vc-side-cards">${aeroCardsHtml}</div>
        <div id="vc-wheelCards" class="vc-wheel-cards">${wheelCardsHtml}</div>

        <div id="vc-interior" class="vc-interior">
          <div id="vc-frame" class="vc-frame">${interiorShotsHtml}</div>
        </div>
        <div id="vc-matCards" class="vc-mat-cards">${matCardsHtml}</div>
      </section>

      <section id="vc-light" class="vc-light">
        ${this._buildHeaderMarkup('light')}
        <div class="vc-summary-scroll">
          <div id="vc-topbox" class="vc-topbox">${topImgsHtml}</div>
          <div id="vc-specs" class="vc-specs">
            <div class="vc-spec-box">
              <div class="vc-spec-label">RANGE</div>
              <div class="vc-spec-val"><span id="vc-sum-range">620 km</span> <span class="vc-spec-est">(est.)</span></div>
            </div>
            <div class="vc-spec-box">
              <div class="vc-spec-label">POWER &amp; AERO</div>
              <div class="vc-spec-val vc-spec-stack">
                <span id="vc-sum-upgrade">Track Handling Package</span>
                <span id="vc-sum-upgrade-sub" class="vc-spec-est">+15 hp / −20 kg</span>
              </div>
            </div>
            <div class="vc-spec-box vc-spec-row">
              <div>
                <div class="vc-spec-label">COLOUR</div>
                <div id="vc-sum-colour" class="vc-spec-val">Crimson</div>
              </div>
              <span id="vc-sum-dot" class="vc-sum-dot"></span>
            </div>
            <div class="vc-spec-box vc-spec-row">
              <div>
                <div class="vc-spec-label">WHEELS</div>
                <div id="vc-sum-wheel" class="vc-spec-val">Aero Spoke</div>
              </div>
              <img id="vc-sum-wthumb" class="vc-sum-wthumb" alt="" />
            </div>
            <div class="vc-spec-box vc-spec-row vc-spec-span2">
              <div>
                <div class="vc-spec-label">INTERIOR</div>
                <div id="vc-sum-interior" class="vc-spec-val">Carbon Fibre Racing Buckets</div>
              </div>
              <div id="vc-sum-swatch" class="vc-sum-swatch">
                <span class="vc-sw-l"></span>
                <span class="vc-sw-r"></span>
              </div>
            </div>
          </div>
        </div>
      </section>
    `;

    // Cache DOM refs
    this.elDark = this.root.querySelector('#vc-dark');
    this.elLight = this.root.querySelector('#vc-light');
    this.elWorld = this.root.querySelector('#vc-world');
    this.elLayers = Array.from(this.root.querySelectorAll('.vc-paint-layer'));
    this.elRimbox = this.root.querySelector('#vc-rimbox');
    this.elSlots = Array.from(this.root.querySelectorAll('.vc-slot'));
    this.elTicker = this.root.querySelector('#vc-ticker');
    this.elTrack = this.root.querySelector('#vc-track');
    this.elTkItems = Array.from(this.root.querySelectorAll('.vc-tk'));
    this.elArrow = this.root.querySelector('#vc-arrow');
    this.elWheelCardsWrap = this.root.querySelector('#vc-wheelCards');
    this.elWheelCards = Array.from(this.root.querySelectorAll('.vc-wc'));
    this.elPowerCardsWrap = this.root.querySelector('#vc-powerCards');
    this.elPowerCards = Array.from(this.root.querySelectorAll('[data-power]'));
    this.elAeroCardsWrap = this.root.querySelector('#vc-aeroCards');
    this.elAeroCards = Array.from(this.root.querySelectorAll('[data-aero]'));
    this.elInterior = this.root.querySelector('#vc-interior');
    this.elFrame = this.root.querySelector('#vc-frame');
    this.elShots = Array.from(this.root.querySelectorAll('.vc-shot'));
    this.elMatCardsWrap = this.root.querySelector('#vc-matCards');
    this.elMatCards = Array.from(this.root.querySelectorAll('.vc-mc'));
    this.elTopbox = this.root.querySelector('#vc-topbox');
    this.elTopImgs = Array.from(this.root.querySelectorAll('.vc-top-img'));
    this.elSpecs = this.root.querySelector('#vc-specs');
    this.elDarkHeader = this.elDark.querySelector('.vc-header.dark');
    this.elLightHeader = this.elLight.querySelector('.vc-header.light');
    this.elDarkPill = this.elDarkHeader.querySelector('.vc-pill');
    this.elLightPill = this.elLightHeader.querySelector('.vc-pill');
  }

  _applyImagesToDOM() {
    this.elLayers.forEach((layer, idx) => {
      const img = layer.querySelector('.vc-side-img');
      if (img && this.assets.sides[idx]) img.src = this.assets.sides[idx];
    });
    this.elSlots.forEach((slot) => {
      slot.querySelectorAll('.vc-rs').forEach((rs, wi) => {
        const rim = rs.querySelector('.vc-rim');
        const cal = rs.querySelector('.vc-cal');
        if (rim && this.assets.rims[wi]) rim.src = this.assets.rims[wi];
        if (cal && this.assets.calipers[wi]) cal.src = this.assets.calipers[wi];
      });
    });
    this.elWheelCards.forEach((card, wi) => {
      const img = card.querySelector('.vc-wc-thumb');
      if (img && this.assets.wheelThumbs[wi]) img.src = this.assets.wheelThumbs[wi];
    });
    this.elShots.forEach((shot, mi) => {
      const img = shot.querySelector('img');
      if (img && this.assets.interiors[mi]) img.src = this.assets.interiors[mi];
    });
    this.elMatCards.forEach((card, mi) => {
      const sw = this.assets.swatches[mi];
      if (sw) {
        card.querySelector('.vc-sw-l').style.backgroundImage = `url("${sw}")`;
        card.querySelector('.vc-sw-r').style.backgroundImage = `url("${sw}")`;
      }
    });
    this.elTopImgs.forEach((img, idx) => {
      if (this.assets.tops[idx]) img.src = this.assets.tops[idx];
    });
  }

  _bindEvents() {
    // Tabs in both headers
    this.root.querySelectorAll('.vc-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.step;
        if (target && target !== this.step) this._enqueue({ kind: 'step', target });
      });
    });

    // Next step / Checkout button
    this.root.querySelectorAll('.vc-next-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.step === 'finish') {
          this.onSaveAndClose(this.getConfig());
          return;
        }
        const curIdx = STEP_KEYS.indexOf(this.step);
        const nextStep = STEP_KEYS[Math.min(STEP_KEYS.length - 1, curIdx + 1)];
        this._enqueue({ kind: 'step', target: nextStep });
      });
    });

    // Back to Lobby
    this.root.querySelectorAll('.vc-back-lobby').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.onSaveAndClose(this.getConfig());
      });
    });

    // Colour ticker clicks
    this.elTkItems.forEach((item) => {
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = parseInt(item.dataset.paint, 10);
        if (this.step === 'colours' && idx !== this.paintIdx) {
          this._enqueue({ kind: 'colour', index: idx });
        }
      });
    });

    // Stage click in Colours step (left half -1, right half +1)
    this.elDark.addEventListener('click', (e) => {
      if (this.step !== 'colours') return;
      if (e.target.closest('header') || e.target.closest('#vc-ticker') || e.target.closest('button')) return;
      const dir = e.clientX < window.innerWidth / 2 ? -1 : 1;
      const next = Math.max(0, Math.min(VANTA_PAINTS.length - 1, this.paintIdx + dir));
      if (next !== this.paintIdx) this._enqueue({ kind: 'colour', index: next });
    });

    // Arrow cursor pointer tracking
    this.elDark.addEventListener('pointermove', (e) => {
      this.arrow.tx = e.clientX + 16;
      this.arrow.ty = e.clientY + 14;
      this.arrow.inside = true;
    });
    this.elDark.addEventListener('pointerleave', () => {
      this.arrow.inside = false;
    });

    // Wheel cards
    this.elWheelCards.forEach((card) => {
      card.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = parseInt(card.dataset.wheel, 10);
        if (this.step === 'wheels' && idx !== this.wheelIdx) {
          this._enqueue({ kind: 'wheel', index: idx });
        }
      });
    });

    // Interior material cards
    this.elMatCards.forEach((card) => {
      card.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = parseInt(card.dataset.mat, 10);
        if (this.step === 'interior' && idx !== this.matIdx) {
          this._enqueue({ kind: 'mat', index: idx });
        }
      });
    });

    // Power cards
    this.elPowerCards.forEach((card) => {
      card.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = parseInt(card.dataset.power, 10);
        if (this.step === 'power' && idx !== this.powerIdx) {
          this._enqueue({ kind: 'power', index: idx });
        }
      });
    });

    // Aero cards
    this.elAeroCards.forEach((card) => {
      card.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = parseInt(card.dataset.aero, 10);
        if (this.step === 'aero' && idx !== this.aeroIdx) {
          this._enqueue({ kind: 'aero', index: idx });
        }
      });
    });

    // Touch swipe stepping (50px vertical)
    this.root.addEventListener(
      'touchstart',
      (e) => {
        if (!e.touches.length) return;
        this.touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      },
      { passive: true }
    );
    this.root.addEventListener(
      'touchend',
      (e) => {
        if (!this.touchStart || !e.changedTouches.length) return;
        const dx = e.changedTouches[0].clientX - this.touchStart.x;
        const dy = e.changedTouches[0].clientY - this.touchStart.y;
        this.touchStart = null;
        if (this.step === 'finish' && window.innerWidth <= 1100) return;
        if (Math.abs(dy) >= 50 && Math.abs(dy) > Math.abs(dx) * 1.2) {
          this._enqueue({ kind: 'scroll', dir: dy < 0 ? 1 : -1 });
        }
      },
      { passive: true }
    );
  }

  _onWheel(e) {
    if (!this.isOpen) return;
    if (this.step === 'finish' && window.innerWidth <= 1100) return;
    e.preventDefault();
    const now = performance.now();
    const dy = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (Math.abs(dy) < 2) return;
    const dir = dy > 0 ? 1 : -1;
    const absD = Math.abs(dy);
    const g = this.wheelGesture;

    const isNewGesture =
      now - g.lastTime > 180 ||
      dir !== g.lastDir ||
      (absD >= 12 && absD > g.lastDelta * 1.6 && now - g.startedAt >= 250);

    g.lastTime = now;
    g.lastDelta = absD;
    g.lastDir = dir;

    if (isNewGesture) {
      g.startedAt = now;
      this._enqueue({ kind: 'scroll', dir });
    }
  }

  _onKeyDown(e) {
    if (!this.isOpen) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      this.onSaveAndClose(this.getConfig());
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') {
      e.preventDefault();
      this._enqueue({ kind: 'scroll', dir: 1 });
    } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
      e.preventDefault();
      this._enqueue({ kind: 'scroll', dir: -1 });
    } else if (this.step === 'colours' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      const dir = e.key === 'ArrowRight' ? 1 : -1;
      const next = Math.max(0, Math.min(VANTA_PAINTS.length - 1, this.paintIdx + dir));
      if (next !== this.paintIdx) this._enqueue({ kind: 'colour', index: next });
    }
  }

  _enqueue(req) {
    if (this.busy) {
      this.queuedReq = req;
      return;
    }
    this._runRequest(req);
  }

  _finishRequest() {
    this.busy = false;
    if (this.queuedReq) {
      const next = this.queuedReq;
      this.queuedReq = null;
      this._runRequest(next);
    }
  }

  _runRequest(req) {
    if (req.kind === 'scroll') {
      const now = performance.now();
      const wait = 1100 - (now - this.lastScrollStepAt);
      if (wait > 0) {
        this.busy = true;
        this._addTween(wait / 1000, 0.001, (t) => t, null, () => {
          this.busy = false;
          this._runRequest(req);
        });
        return;
      }
      this.lastScrollStepAt = now;
      const d = req.dir;
      if (this.step === 'colours') {
        const next = Math.max(0, Math.min(VANTA_PAINTS.length - 1, this.paintIdx + d));
        if (next !== this.paintIdx) return this._runRequest({ kind: 'colour', index: next });
      } else if (this.step === 'wheels') {
        const next = Math.max(0, Math.min(VANTA_WHEELS.length - 1, this.wheelIdx + d));
        if (next !== this.wheelIdx) return this._runRequest({ kind: 'wheel', index: next });
      } else if (this.step === 'interior') {
        const next = Math.max(0, Math.min(VANTA_INTERIORS.length - 1, this.matIdx + d));
        if (next !== this.matIdx) return this._runRequest({ kind: 'mat', index: next });
      } else if (this.step === 'power') {
        const next = Math.max(0, Math.min(VANTA_POWER_TIERS.length - 1, this.powerIdx + d));
        if (next !== this.powerIdx) return this._runRequest({ kind: 'power', index: next });
      } else if (this.step === 'aero') {
        const next = Math.max(0, Math.min(VANTA_AERO_KITS.length - 1, this.aeroIdx + d));
        if (next !== this.aeroIdx) return this._runRequest({ kind: 'aero', index: next });
      }
      return;
    }

    if (req.kind === 'colour') {
      this._transitionColour(req.index);
    } else if (req.kind === 'wheel') {
      this._transitionWheel(req.index);
    } else if (req.kind === 'mat') {
      this._transitionMaterial(req.index);
    } else if (req.kind === 'power') {
      this.powerIdx = req.index;
      this._syncPowerAeroCards();
      this._emitChange();
    } else if (req.kind === 'aero') {
      this.aeroIdx = req.index;
      this._syncPowerAeroCards();
      this._emitChange();
    } else if (req.kind === 'step') {
      this._transitionStep(req.target);
    }
  }

  _addTween(delaySec, durationSec, easeFn, onUpdate, onComplete) {
    const start = performance.now() + delaySec * 1000;
    const tw = {
      start,
      dur: Math.max(1, durationSec * 1000),
      ease: easeFn || ((t) => t),
      onUpdate,
      onComplete,
      done: false,
    };
    this.tweens.push(tw);
    return tw;
  }

  _startLoop() {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    const tick = (now) => {
      if (!this.isOpen) return;
      this._rafId = requestAnimationFrame(tick);

      // Step active tweens
      for (let i = this.tweens.length - 1; i >= 0; i--) {
        const tw = this.tweens[i];
        if (now < tw.start) continue;
        const raw = Math.min(1, (now - tw.start) / tw.dur);
        const eased = tw.ease(raw);
        if (tw.onUpdate) tw.onUpdate(eased, raw);
        if (raw >= 1) {
          tw.done = true;
          this.tweens.splice(i, 1);
          if (tw.onComplete) tw.onComplete();
        }
      }

      // Arrow cursor follow (Colours step only, hidden on mobile)
      const isMob = window.innerWidth <= 600;
      const showArrow = this.step === 'colours' && !isMob && this.arrow.inside;
      this.arrow.x += (this.arrow.tx - this.arrow.x) * 0.22;
      this.arrow.y += (this.arrow.ty - this.arrow.y) * 0.22;
      const targetRot = this.arrow.tx - 16 < window.innerWidth / 2 ? 180 : 0;
      this.arrow.rot += (targetRot - this.arrow.rot) * 0.18;
      this.arrow.vis += ((showArrow ? 1 : 0) - this.arrow.vis) * 0.12;
      if (this.elArrow) {
        const op = this.arrow.vis * this.arrow.ghost;
        this.elArrow.style.opacity = op > 0.01 ? op.toFixed(3) : '0';
        this.elArrow.style.transform = `translate(${this.arrow.x.toFixed(1)}px, ${this.arrow.y.toFixed(1)}px) translate(-50%,-50%) rotate(${this.arrow.rot.toFixed(1)}deg)`;
      }
    };
    this._rafId = requestAnimationFrame(tick);
  }

  // =========================================================
  // LAYOUT MATHS (EXACT VANTA R GEOMETRY)
  // =========================================================
  recomputeLayout() {
    const vw = window.innerWidth || 1440;
    const vh = window.innerHeight || 900;
    const mob = vw <= 600;
    const tab = vw <= 1100;
    const hdrRect = this.elDarkHeader.getBoundingClientRect();
    const hdr = Math.max(76, hdrRect.bottom || 100);

    const avail = mob ? 0.36 * vh : tab ? 0.34 * vh : 0.42 * vh;
    const rawCarW = mob ? 0.94 * vw : tab ? 0.8 * vw : 0.55 * vw;
    const carW = Math.min(rawCarW, (avail * 3296) / 961);
    const k = carW / 3296;
    const boxW = 3840 * k;
    const boxH = 2160 * k;
    const cy = mob ? hdr + 0.38 * (vh - hdr) : tab ? hdr + 0.43 * (vh - hdr) : 0.46 * vh;
    const boxLeft = vw / 2 - 1878 * k;
    const boxTop = cy - 1104 * k;

    const oy = boxTop + 1601 * k;
    const hubX = boxLeft + 2920 * k;
    const hubY = boxTop + 1333 * k;
    const targetHubX = tab ? 0.5 * vw : 0.36 * vw;
    const ox = (2.23 * hubX - targetHubX) / 1.23;

    this.layout = { vw, vh, mob, tab, hdr, carW, k, boxW, boxH, cy, boxLeft, boxTop, oy, ox, hubX, hubY };

    // Apply box dimensions to all .vc-carbox elements
    this.root.querySelectorAll('.vc-carbox').forEach((box) => {
      box.style.width = `${boxW}px`;
      box.style.height = `${boxH}px`;
      box.style.left = `${boxLeft}px`;
      box.style.top = `${boxTop}px`;
    });

    // Place wheel slots in % of box around rear (903,1333) & front (2920,1333)
    const discR = (220 * 340) / 322;
    const slotW = ((2 * discR) / 3840) * 100;
    const slotH = ((2 * discR) / 2160) * 100;
    const rearSlot = this.elSlots[0];
    const frontSlot = this.elSlots[1];
    if (rearSlot && frontSlot) {
      rearSlot.style.width = `${slotW}%`;
      rearSlot.style.height = `${slotH}%`;
      rearSlot.style.left = `${((903 - discR) / 3840) * 100}%`;
      rearSlot.style.top = `${((1333 - discR) / 2160) * 100}%`;

      frontSlot.style.width = `${slotW}%`;
      frontSlot.style.height = `${slotH}%`;
      frontSlot.style.left = `${((2920 - discR) / 3840) * 100}%`;
      frontSlot.style.top = `${((1333 - discR) / 2160) * 100}%`;
    }

    // Ticker position
    let tkTop = mob
      ? oy + 60
      : tab
        ? oy + 70
        : vh * 0.57 + Math.max(0, oy - 0.57 * vh) + 40;
    tkTop = Math.min(tkTop, mob ? vh - 110 : vh - 130);
    this.elTicker.style.top = `${tkTop}px`;
    this._renderTickerPos();

    // Wheel / Power / Aero cards placement on desktop
    if (!tab) {
      const wTop = Math.max(hdr + 20, 0.5 * vh - 176);
      this.elWheelCardsWrap.style.top = `${wTop}px`;
      this.elPowerCardsWrap.style.top = `${wTop}px`;
      this.elAeroCardsWrap.style.top = `${wTop}px`;
    } else {
      this.elWheelCardsWrap.style.top = '';
      this.elPowerCardsWrap.style.top = '';
      this.elAeroCardsWrap.style.top = '';
    }

    // Summary top-down car & specs layout
    this._layoutSummary(0);

    // Camera & pill
    this._applyCamera();
    this._positionPills(STEP_KEYS.indexOf(this.step), true);
  }

  _layoutSummary(slidePx = 0) {
    const { vw, vh, mob, tab, hdr } = this.layout;
    if (!vw) return;
    const sumCarW = mob ? 0.86 * vw : tab ? Math.min(0.7 * vw, vh - hdr) : 0.41 * vw;
    const topImgW = sumCarW / ((2476 - 208) / 2688);
    const topImgH = (topImgW * 1131) / 2000;

    if (!tab) {
      const cx = 0.305 * vw;
      const cy = 0.56 * vh;
      this.elTopbox.style.position = 'absolute';
      this.elTopbox.style.width = `${topImgW}px`;
      this.elTopbox.style.height = `${topImgH}px`;
      this.elTopbox.style.left = `${cx - topImgW / 2 - slidePx}px`;
      this.elTopbox.style.top = `${cy - topImgH / 2}px`;

      this.elSpecs.style.position = 'absolute';
      this.elSpecs.style.width = `${0.37 * vw}px`;
      this.elSpecs.style.right = `${0.038 * vw}px`;
      this.elSpecs.style.top = `${0.56 * vh}px`;
      this.elSpecs.style.transform = 'translateY(-50%)';
    } else {
      const cy = hdr + (mob ? 0.2 : 0.24) * (vh - hdr) + 10;
      this.elTopbox.style.position = 'relative';
      this.elTopbox.style.width = `${topImgW}px`;
      this.elTopbox.style.height = `${topImgH}px`;
      this.elTopbox.style.left = `${-slidePx}px`;
      this.elTopbox.style.top = '0px';
      this.elTopbox.style.margin = `${Math.max(12, cy - hdr - topImgH / 2)}px auto 22px`;

      this.elSpecs.style.position = 'relative';
      this.elSpecs.style.width = mob ? 'calc(100% - 32px)' : 'min(640px, calc(100% - 56px))';
      this.elSpecs.style.right = 'auto';
      this.elSpecs.style.top = 'auto';
      this.elSpecs.style.transform = 'none';
      this.elSpecs.style.margin = '0 auto 36px';
    }
  }

  _applyCamera() {
    const { ox, oy } = this.layout;
    if (ox == null) return;
    const s = 1 + 1.23 * this.zoom + this.push;
    this.elWorld.style.transform = `translate(${ox}px, ${oy}px) scale(${s}) translate(${-ox}px, ${-oy}px)`;
  }

  _getLiveFrontHubScreen() {
    const { ox, oy, hubX, hubY, k } = this.layout;
    const s = 1 + 1.23 * this.zoom + this.push;
    return {
      x: ox + (hubX - ox) * s,
      y: oy + (hubY - oy) * s,
      rimR: 220 * k * s,
    };
  }

  _renderTickerPos() {
    const { vw, mob } = this.layout;
    const spacing = mob ? 130 : 242;
    this.elTkItems.forEach((item, i) => {
      item.style.left = `${i * spacing}px`;
      const d = Math.min(1, Math.abs(i - this.tickerPos));
      const op = 1 - d * 0.62;
      const sc = 1 - d * 0.14;
      item.style.opacity = op.toFixed(3);
      item.style.transform = `scale(${sc.toFixed(3)})`;
      const nameEl = item.querySelector('.vc-tk-name');
      if (nameEl) nameEl.style.color = d < 0.35 ? '#ffffff' : '#a89c9c';
    });
    const tx = (vw || 1440) / 2 - this.tickerPos * spacing;
    this.elTrack.style.transform = `translateX(${tx.toFixed(1)}px)`;
  }

  _positionPills(tabIdx, instant = false) {
    const idx = Math.max(0, Math.min(STEP_KEYS.length - 1, tabIdx));
    const apply = (header, pill) => {
      const tabs = Array.from(header.querySelectorAll('.vc-tab'));
      tabs.forEach((t, i) => t.classList.toggle('active', i === idx));
      const targetTab = tabs[idx];
      if (!targetTab || !pill) return;
      const left = targetTab.offsetLeft;
      const width = targetTab.offsetWidth;
      if (instant) {
        pill.style.left = `${left}px`;
        pill.style.width = `${width}px`;
        pill._left = left;
        pill._width = width;
      } else {
        const startL = pill._left ?? left;
        const startW = pill._width ?? width;
        this._addTween(0, 0.6, outCubic, (e) => {
          const curL = startL + (left - startL) * e;
          const curW = startW + (width - startW) * e;
          pill.style.left = `${curL}px`;
          pill.style.width = `${curW}px`;
          pill._left = curL;
          pill._width = curW;
        });
      }
    };
    apply(this.elDarkHeader, this.elDarkPill);
    apply(this.elLightHeader, this.elLightPill);
  }

  _updatePriceAndMeta() {
    const stats = computeCarStats(this.getConfig());
    const priceTxt = `$ ${stats.totalPrice.toLocaleString('en-US')}`;
    this.root.querySelectorAll('.vc-price').forEach((el) => {
      el.textContent = priceTxt;
    });
    // Update summary values
    const sumRange = this.root.querySelector('#vc-sum-range');
    const sumUp = this.root.querySelector('#vc-sum-upgrade');
    const sumUpSub = this.root.querySelector('#vc-sum-upgrade-sub');
    const sumCol = this.root.querySelector('#vc-sum-colour');
    const sumDot = this.root.querySelector('#vc-sum-dot');
    const sumWh = this.root.querySelector('#vc-sum-wheel');
    const sumWt = this.root.querySelector('#vc-sum-wthumb');
    const sumInt = this.root.querySelector('#vc-sum-interior');
    const sumSw = this.root.querySelector('#vc-sum-swatch');

    if (sumRange) sumRange.textContent = `${stats.rangeKm} km`;
    if (sumUp) sumUp.textContent = `${stats.powerObj.name} · ${stats.aeroObj.name}`;
    if (sumUpSub) sumUpSub.textContent = `${stats.hp} hp · ${stats.topSpeedKmh} km/h · ${stats.downforceKg} kg aero`;
    if (sumCol) sumCol.textContent = stats.paintObj.name;
    if (sumDot) sumDot.style.background = stats.paintObj.dot;
    if (sumWh) sumWh.textContent = stats.wheelObj.name;
    if (sumWt && this.assets.wheelThumbs[this.wheelIdx]) sumWt.src = this.assets.wheelThumbs[this.wheelIdx];
    if (sumInt) sumInt.textContent = stats.intObj.fullName;
    if (sumSw && this.assets.swatches[this.matIdx]) {
      sumSw.querySelector('.vc-sw-l').style.backgroundImage = `url("${this.assets.swatches[this.matIdx]}")`;
      sumSw.querySelector('.vc-sw-r').style.backgroundImage = `url("${this.assets.swatches[this.matIdx]}")`;
    }
    this.elTopImgs.forEach((img, idx) => {
      img.style.opacity = idx === this.paintIdx ? '1' : '0';
    });
  }

  _syncPowerAeroCards() {
    this.elPowerCards.forEach((c, idx) => c.classList.toggle('selected', idx === this.powerIdx));
    this.elAeroCards.forEach((c, idx) => c.classList.toggle('selected', idx === this.aeroIdx));
  }

  _syncAllSelectionsImmediate() {
    this.elLayers.forEach((layer, idx) => {
      layer.style.display = idx === this.paintIdx ? 'block' : 'none';
      layer.style.zIndex = idx === this.paintIdx ? '2' : '1';
      layer.style.clipPath = 'none';
    });
    this.elSlots.forEach((slot) => {
      slot.querySelectorAll('.vc-rs').forEach((rs, wi) => {
        rs.style.opacity = wi === this.wheelIdx ? '1' : '0';
        const rim = rs.querySelector('.vc-rim');
        const cal = rs.querySelector('.vc-cal');
        if (rim) {
          rim.style.transform = 'rotate(0deg)';
          rim.style.filter = 'none';
        }
        if (cal) cal.style.filter = 'none';
      });
    });
    this.elWheelCards.forEach((c, wi) => c.classList.toggle('selected', wi === this.wheelIdx));
    this.elMatCards.forEach((c, mi) => c.classList.toggle('selected', mi === this.matIdx));
    this._syncPowerAeroCards();

    this.elShots.forEach((s, mi) => {
      s.style.display = mi === this.matIdx ? 'block' : 'none';
      s.style.zIndex = mi === this.matIdx ? '2' : '1';
      s.style.clipPath = 'none';
      s.style.transform = 'scale(1)';
      s.style.transformOrigin = '50% 50%';
    });
    this._updatePriceAndMeta();
  }

  _applyStepInstant(stepName) {
    this.step = stepName;
    this.zoom = stepName === 'wheels' || stepName === 'interior' ? 1 : 0;
    this.push = stepName === 'interior' ? 0.22 : 0;
    this._applyCamera();

    this.elTicker.style.opacity = stepName === 'colours' ? '1' : '0';
    this.elTicker.style.pointerEvents = stepName === 'colours' ? 'auto' : 'none';

    this.elWheelCards.forEach((c) => {
      c.style.opacity = stepName === 'wheels' ? '1' : '0';
      c.style.pointerEvents = stepName === 'wheels' ? 'auto' : 'none';
    });
    this.elPowerCardsWrap.style.opacity = stepName === 'power' ? '1' : '0';
    this.elPowerCardsWrap.style.pointerEvents = stepName === 'power' ? 'auto' : 'none';
    this.elAeroCardsWrap.style.opacity = stepName === 'aero' ? '1' : '0';
    this.elAeroCardsWrap.style.pointerEvents = stepName === 'aero' ? 'auto' : 'none';

    if (stepName === 'interior') {
      this.elInterior.style.clipPath = 'none';
      this.elInterior.style.opacity = '1';
      this.elFrame.style.transform = 'scale(1)';
    } else {
      this.elInterior.style.clipPath = 'circle(0px at 50% 50%)';
      this.elInterior.style.opacity = '0';
    }

    this.elMatCardsWrap.style.pointerEvents = stepName === 'interior' ? 'auto' : 'none';
    this.elMatCards.forEach((c) => {
      c.style.opacity = stepName === 'interior' ? '1' : '0';
      c.style.pointerEvents = stepName === 'interior' ? 'auto' : 'none';
    });

    if (stepName === 'finish') {
      this._updatePriceAndMeta();
      this.elLight.style.clipPath = 'inset(0 0 0 0%)';
      this.elLight.style.pointerEvents = 'auto';
    } else {
      this.elLight.style.clipPath = 'inset(0 0 0 100%)';
      this.elLight.style.pointerEvents = 'none';
    }

    [this.elWorld, this.elTicker, this.elWheelCardsWrap, this.elInterior, this.elMatCardsWrap, this.elPowerCardsWrap, this.elAeroCardsWrap].forEach((el) => {
      if (el) el.style.translate = '0px 0px';
    });

    this._positionPills(STEP_KEYS.indexOf(stepName), true);
  }

  // =========================================================
  // SCRIPTED VANTA R TRANSITIONS
  // =========================================================
  _transitionColour(nextIdx) {
    this.busy = true;
    const prevIdx = this.paintIdx;
    this.paintIdx = nextIdx;
    this._emitChange();

    const prevLayer = this.elLayers[prevIdx];
    const nextLayer = this.elLayers[nextIdx];
    const startPos = this.tickerPos;
    const { vw, vh, cy } = this.layout;
    const cx = vw / 2;
    const maxR = Math.hypot(Math.max(cx, vw - cx), Math.max(cy, vh - cy)) + 12;

    // Arrow ghost
    this._addTween(0.05, 0.55, (t) => t, (_, raw) => {
      this.arrow.ghost = 1 - 0.75 * Math.sin(Math.PI * raw);
    }, () => {
      this.arrow.ghost = 1;
    });

    // Ticker glide 0.62s
    this._addTween(0, 0.62, tickerEase, (e) => {
      this.tickerPos = startPos + (nextIdx - startPos) * e;
      this._renderTickerPos();
    });

    // Circle reveal from car center at +0.1s over 0.53s
    this._addTween(0.1, 0.53, (t) => t, (_, raw) => {
      if (nextLayer.style.display !== 'block') {
        nextLayer.style.display = 'block';
        nextLayer.style.zIndex = '3';
        prevLayer.style.zIndex = '2';
      }
      const rReel = sampleLogTable(COLOUR_RAD_TABLE, raw * 0.53);
      const rPx = (rReel / 316) * maxR;
      nextLayer.style.clipPath = `circle(${rPx.toFixed(1)}px at ${cx.toFixed(1)}px ${cy.toFixed(1)}px)`;
    }, () => {
      nextLayer.style.clipPath = 'none';
      nextLayer.style.zIndex = '2';
      prevLayer.style.display = 'none';
      prevLayer.style.zIndex = '1';
      this._finishRequest();
    });
  }

  _startWheelLandingSpin(wi) {
    const rims = this.elSlots.map((s) => s.querySelector(`.vc-rs[data-wheel="${wi}"] .vc-rim`));
    this._addTween(0, 3.2, (t) => t, (_, raw) => {
      const t = raw * 3.2;
      const deg = t < 0.3 ? (95 * t * t) / 0.6 : 14.25 + 95 * (t - 0.3) - (95 * (t - 0.3) * (t - 0.3)) / 5.8;
      this.wheelAngles[wi] = -deg;
      rims.forEach((r) => {
        if (r) r.style.transform = `rotate(${(-deg).toFixed(2)}deg)`;
      });
    });
  }

  _transitionWheel(nextIdx) {
    this.busy = true;
    const prevIdx = this.wheelIdx;
    this.wheelIdx = nextIdx;
    this.elWheelCards.forEach((c, i) => c.classList.toggle('selected', i === nextIdx));
    this._emitChange();

    const hub = this._getLiveFrontHubScreen();
    const wheelScale = (hub.rimR * 2) / 680;
    const b = Math.max(0.4, wheelScale / 0.55);

    const oldStacks = this.elSlots.map((s) => s.querySelector(`.vc-rs[data-wheel="${prevIdx}"]`));
    const newStacks = this.elSlots.map((s) => s.querySelector(`.vc-rs[data-wheel="${nextIdx}"]`));
    const dips = this.elSlots.map((s) => s.querySelector('.vc-dip'));
    const startAngle = this.wheelAngles[prevIdx] || 0;

    // Dip disc pulse 0.05s -> 0.36s
    this._addTween(0.05, 0.36, (t) => t, (_, raw) => {
      const op = 0.85 * Math.sin(Math.PI * raw);
      dips.forEach((d) => {
        if (d) d.style.opacity = op.toFixed(3);
      });
    }, () => {
      dips.forEach((d) => {
        if (d) d.style.opacity = '0';
      });
    });

    // Old rim spins up + blurs out (delay 0.12s, dur 0.22s)
    this._addTween(0.12, 0.22, (t) => t, (_, raw) => {
      const t = raw * 0.22;
      const ang = startAngle - 0.5 * 1400 * t * t;
      const blur = 3.2 * b * raw;
      const bright = 1 - 0.7 * raw;
      const op = raw > 0.6 ? Math.max(0, 1 - (raw - 0.6) / 0.4) : 1;
      oldStacks.forEach((st) => {
        if (!st) return;
        st.style.opacity = op.toFixed(3);
        const rim = st.querySelector('.vc-rim');
        if (rim) {
          rim.style.transform = `rotate(${ang.toFixed(2)}deg)`;
          rim.style.filter = `blur(${blur.toFixed(2)}px) brightness(${bright.toFixed(2)})`;
        }
      });
    }, () => {
      oldStacks.forEach((st) => {
        if (!st) return;
        st.style.opacity = '0';
        const rim = st.querySelector('.vc-rim');
        if (rim) {
          rim.style.filter = 'none';
          rim.style.transform = 'rotate(0deg)';
        }
      });
    });

    // New rim decelerates 210° -> 0° over 0.3s starting at 0.17s
    this._addTween(0.17, 0.3, (t) => t, (_, raw) => {
      const rem = 1 - raw;
      const ang = 210 * rem * rem;
      const blur = 3.2 * b * rem;
      const bright = 0.3 + 0.7 * raw;
      const op = Math.min(1, raw / 0.25);
      newStacks.forEach((st) => {
        if (!st) return;
        st.style.opacity = op.toFixed(3);
        const rim = st.querySelector('.vc-rim');
        const cal = st.querySelector('.vc-cal');
        if (rim) {
          rim.style.transform = `rotate(${ang.toFixed(2)}deg)`;
          rim.style.filter = `blur(${blur.toFixed(2)}px) brightness(${bright.toFixed(2)})`;
        }
        if (cal) {
          cal.style.filter = `brightness(${bright.toFixed(2)})`;
        }
      });
    }, () => {
      this.wheelAngles[nextIdx] = 0;
      newStacks.forEach((st) => {
        if (!st) return;
        st.style.opacity = '1';
        const rim = st.querySelector('.vc-rim');
        const cal = st.querySelector('.vc-cal');
        if (rim) {
          rim.style.transform = 'rotate(0deg)';
          rim.style.filter = 'none';
        }
        if (cal) cal.style.filter = 'none';
      });
      this._finishRequest();
    });
  }

  _transitionMaterial(nextIdx) {
    this.busy = true;
    const prevIdx = this.matIdx;
    this.matIdx = nextIdx;
    this.elMatCards.forEach((c, i) => c.classList.toggle('selected', i === nextIdx));
    this._emitChange();

    const prevShot = this.elShots[prevIdx];
    const nextShot = this.elShots[nextIdx];
    this.matFramingIdx = this.matFramingIdx === 1 ? 2 : 1;
    const framing = MAT_FRAMINGS[this.matFramingIdx];
    const { vw, vh } = this.layout;
    const halfDiag = Math.hypot(vw, vh) * 0.55;

    // At 0.13s hard-cut framing
    this._addTween(0.13, 0.001, (t) => t, null, () => {
      this.elShots.forEach((s) => {
        s.style.transformOrigin = `${framing.ox}% ${framing.oy}%`;
        s.style.transform = `scale(${framing.scale})`;
      });
      nextShot.style.display = 'block';
      nextShot.style.zIndex = '3';
      prevShot.style.zIndex = '2';
      nextShot.style.clipPath = 'circle(0px at 50% 50%)';
    });

    // At 0.36s grow dot over 0.99s
    this._addTween(0.36, 0.99, (t) => t, (_, raw) => {
      const rVal = sampleLogTable(MAT_RAD_TABLE, raw * 0.99);
      const rPx = (rVal / 316) * halfDiag;
      nextShot.style.clipPath = `circle(${rPx.toFixed(1)}px at 50% 50%)`;
    }, () => {
      nextShot.style.clipPath = 'none';
      nextShot.style.zIndex = '2';
      prevShot.style.display = 'none';
      prevShot.style.zIndex = '1';
      this._finishRequest();
    });
  }

  _transitionStep(target) {
    const from = this.step;
    if (from === target) return;
    this.busy = true;

    const { vw, vh, tab } = this.layout;
    const slide = tab ? 0.16 * vw : 0.3125 * vw;

    // 1. TO FINISH (from any step)
    if (target === 'finish') {
      this._updatePriceAndMeta();
      const sumDot = this.root.querySelector('#vc-sum-dot');
      const sumWt = this.root.querySelector('#vc-sum-wthumb');
      const sumSw = this.root.querySelector('#vc-sum-swatch');
      [sumDot, sumWt, sumSw].forEach((el) => {
        if (el) el.style.opacity = '0';
      });

      this._addTween(0.05, 0.001, (t) => t, null, () => {
        this._positionPills(STEP_KEYS.indexOf('finish'), false);
      });
      this.elLight.style.pointerEvents = 'auto';

      this._addTween(0, 1.4, wipeEase, (e) => {
        const leftPct = (1 - e) * 100;
        this.elLight.style.clipPath = `inset(0 0 0 ${leftPct.toFixed(2)}%)`;
      });

      this._addTween(0, 1.8, outCubic, (e) => {
        this._layoutSummary((1 - e) * slide);
      });

      this._addTween(0.45, 0.3, outCubic, (e) => {
        [sumDot, sumWt, sumSw].forEach((el) => {
          if (el) el.style.opacity = e.toFixed(3);
        });
      });

      this._addTween(1.8, 0.01, (t) => t, null, () => {
        this.step = 'finish';
        this.elLight.style.clipPath = 'inset(0 0 0 0%)';
        this._finishRequest();
      });
      return;
    }

    // 2. BACK FROM FINISH (to any dark step)
    if (from === 'finish') {
      this._applyStepInstant(target);
      this.elLight.style.clipPath = 'inset(0 0% 0 0)';
      this.elLight.style.pointerEvents = 'none';
      const darkEls = [
        this.elWorld,
        this.elTicker,
        this.elWheelCardsWrap,
        this.elInterior,
        this.elMatCardsWrap,
        this.elPowerCardsWrap,
        this.elAeroCardsWrap,
      ];
      darkEls.forEach((el) => {
        if (el) el.style.translate = `${slide.toFixed(1)}px 0px`;
      });

      this._positionPills(STEP_KEYS.indexOf(target), false);
      this._addTween(0, 1.4, wipeEase, (e) => {
        this.elLight.style.clipPath = `inset(0 ${(e * 100).toFixed(2)}% 0 0)`;
      }, () => {
        this.elLight.style.clipPath = 'inset(0 0 0 100%)';
      });
      this._addTween(0, 1.8, outCubic, (e) => {
        const cur = (1 - e) * slide;
        darkEls.forEach((el) => {
          if (el) el.style.translate = `${cur.toFixed(1)}px 0px`;
        });
      }, () => {
        darkEls.forEach((el) => {
          if (el) el.style.translate = '0px 0px';
        });
        this.step = target;
        this._finishRequest();
      });
      return;
    }

    // 3. COLOURS -> WHEELS (exact VANTA R choreography)
    if (from === 'colours' && target === 'wheels') {
      this._positionPills(STEP_KEYS.indexOf('wheels'), false);
      this.elTicker.style.pointerEvents = 'none';
      this._addTween(0, 0.6, outCubic, (e) => {
        this.elTicker.style.opacity = (1 - e).toFixed(3);
      });
      this._addTween(0.6, 1.25, inOutQuart, (e) => {
        this.zoom = e;
        this._applyCamera();
      });
      const staggers = [0, 0.1, 0.17];
      this.elWheelCards.forEach((c, i) => {
        c.style.pointerEvents = 'auto';
        this._addTween(0.71 + staggers[i], 0.5, outCubic, (e) => {
          c.style.opacity = e.toFixed(3);
        });
      });
      this._addTween(1.58, 0.001, (t) => t, null, () => {
        this._startWheelLandingSpin(this.wheelIdx);
      });
      this._addTween(1.88, 0.01, (t) => t, null, () => {
        this.step = 'wheels';
        this._finishRequest();
      });
      return;
    }

    // 4. WHEELS -> COLOURS
    if (from === 'wheels' && target === 'colours') {
      this._positionPills(STEP_KEYS.indexOf('colours'), false);
      const staggers = [0.2, 0.13, 0];
      this.elWheelCards.forEach((c, i) => {
        c.style.pointerEvents = 'none';
        this._addTween(staggers[i], 0.4, outCubic, (e) => {
          c.style.opacity = (1 - e).toFixed(3);
        });
      });
      this._addTween(0.25, 1.25, inOutQuart, (e) => {
        this.zoom = 1 - e;
        this._applyCamera();
      });
      this._addTween(1.2, 0.6, outCubic, (e) => {
        this.elTicker.style.opacity = e.toFixed(3);
      }, () => {
        this.elTicker.style.pointerEvents = 'auto';
        this.step = 'colours';
        this._finishRequest();
      });
      return;
    }

    // 5. WHEELS -> INTERIOR (hub circle opening + 3.2x -> 1x zoom)
    if (from === 'wheels' && target === 'interior') {
      const staggers = [0, 0.13, 0.2];
      this.elWheelCards.forEach((c, i) => {
        c.style.pointerEvents = 'none';
        this._addTween(staggers[i], 0.5, outCubic, (e) => {
          c.style.opacity = (1 - e).toFixed(3);
        });
      });
      this._addTween(0.1, 0.001, (t) => t, null, () => {
        this._positionPills(STEP_KEYS.indexOf('interior'), false);
      });
      this._addTween(0, 1.3, outCubic, (e) => {
        this.push = 0.22 * e;
        this._applyCamera();
      });

      this.matFramingIdx = 0;
      this.elShots.forEach((s, mi) => {
        s.style.display = mi === this.matIdx ? 'block' : 'none';
        s.style.transformOrigin = '50% 50%';
        s.style.transform = 'scale(1)';
      });
      this.elInterior.style.opacity = '1';
      const maxDiag = Math.hypot(vw, vh) * 1.2;

      this._addTween(0.42, 0.65, (t) => t, (_, raw) => {
        const hub = this._getLiveFrontHubScreen();
        const rReel = sampleLogTable(HUB_RAD_TABLE, raw * 0.65);
        const rPx = Math.min(maxDiag, (rReel / 25) * hub.rimR);
        this.elInterior.style.clipPath = `circle(${rPx.toFixed(1)}px at ${hub.x.toFixed(1)}px ${hub.y.toFixed(1)}px)`;
        const frameScale = Math.pow(Math.max(1, 330 / rReel), 0.45);
        this.elFrame.style.transformOrigin = `${hub.x.toFixed(1)}px ${hub.y.toFixed(1)}px`;
        this.elFrame.style.transform = `scale(${frameScale.toFixed(3)})`;
      }, () => {
        this.elInterior.style.clipPath = 'none';
        this._addTween(0, 0.2, outCubic, (e) => {
          const s = 1.02 - 0.02 * e;
          this.elFrame.style.transform = `scale(${s.toFixed(3)})`;
        }, () => {
          this.elFrame.style.transform = 'scale(1)';
          this.step = 'interior';
          this._finishRequest();
        });
      });

      this.elMatCardsWrap.style.pointerEvents = 'auto';
      this.elMatCards.forEach((c, i) => {
        c.style.pointerEvents = 'auto';
        this._addTween(0.5 + i * 0.075, 0.2, outCubic, (e) => {
          c.style.opacity = e.toFixed(3);
        });
      });
      return;
    }

    // 6. INTERIOR -> WHEELS
    if (from === 'interior' && target === 'wheels') {
      this._positionPills(STEP_KEYS.indexOf('wheels'), false);
      this.elMatCardsWrap.style.pointerEvents = 'none';
      const n = this.elMatCards.length;
      this.elMatCards.forEach((c, i) => {
        c.style.pointerEvents = 'none';
        this._addTween((n - 1 - i) * 0.06, 0.2, outCubic, (e) => {
          c.style.opacity = (1 - e).toFixed(3);
        });
      });

      const maxDiag = Math.hypot(vw, vh) * 1.2;
      this._addTween(0, 0.65, (t) => t, (_, raw) => {
        const hub = this._getLiveFrontHubScreen();
        const revTime = (1 - raw) * 0.65;
        let rReel = sampleLogTable(HUB_RAD_TABLE, revTime);
        const tail = raw > 0.85 ? Math.max(0, 1 - (raw - 0.85) / 0.15) : 1;
        const rPx = Math.min(maxDiag, (rReel / 25) * hub.rimR) * tail;
        this.elInterior.style.clipPath = `circle(${rPx.toFixed(1)}px at ${hub.x.toFixed(1)}px ${hub.y.toFixed(1)}px)`;
        const frameScale = Math.pow(Math.max(1, 330 / Math.max(9, rReel)), 0.45);
        this.elFrame.style.transformOrigin = `${hub.x.toFixed(1)}px ${hub.y.toFixed(1)}px`;
        this.elFrame.style.transform = `scale(${frameScale.toFixed(3)})`;
      }, () => {
        this.elInterior.style.clipPath = 'circle(0px at 50% 50%)';
        this.elInterior.style.opacity = '0';
      });

      this._addTween(0.3, 1.1, inOutCubic, (e) => {
        this.push = 0.22 * (1 - e);
        this._applyCamera();
      });

      const staggers = [0, 0.1, 0.17];
      this.elWheelCards.forEach((c, i) => {
        c.style.pointerEvents = 'auto';
        this._addTween(0.55 + staggers[i], 0.45, outCubic, (e) => {
          c.style.opacity = e.toFixed(3);
        });
      });

      this._addTween(1.4, 0.01, (t) => t, null, () => {
        this.step = 'wheels';
        this._finishRequest();
      });
      return;
    }

    // 7. GENERAL DARK-TO-DARK TRANSITION (e.g. Power / Aero / jumping directly between steps)
    this._positionPills(STEP_KEYS.indexOf(target), false);
    const startZoom = this.zoom;
    const endZoom = target === 'wheels' || target === 'interior' ? 1 : 0;
    const startPush = this.push;
    const endPush = target === 'interior' ? 0.22 : 0;

    // Fade out current step overlays
    this.elTicker.style.pointerEvents = 'none';
    this.elPowerCardsWrap.style.pointerEvents = 'none';
    this.elAeroCardsWrap.style.pointerEvents = 'none';
    this.elWheelCards.forEach((c) => {
      c.style.pointerEvents = 'none';
    });
    this.elMatCardsWrap.style.pointerEvents = 'none';

    if (from === 'interior') {
      this._addTween(0, 0.45, outCubic, (e) => {
        this.elInterior.style.opacity = (1 - e).toFixed(3);
        this.elMatCards.forEach((c) => {
          c.style.opacity = (1 - e).toFixed(3);
        });
      }, () => {
        this.elInterior.style.clipPath = 'circle(0px at 50% 50%)';
      });
    } else if (from === 'colours') {
      this._addTween(0, 0.35, outCubic, (e) => {
        this.elTicker.style.opacity = (1 - e).toFixed(3);
      });
    } else if (from === 'wheels') {
      this._addTween(0, 0.35, outCubic, (e) => {
        this.elWheelCards.forEach((c) => {
          c.style.opacity = (1 - e).toFixed(3);
        });
      });
    } else if (from === 'power') {
      this._addTween(0, 0.3, outCubic, (e) => {
        this.elPowerCardsWrap.style.opacity = (1 - e).toFixed(3);
      });
    } else if (from === 'aero') {
      this._addTween(0, 0.3, outCubic, (e) => {
        this.elAeroCardsWrap.style.opacity = (1 - e).toFixed(3);
      });
    }

    // Smooth camera move
    this._addTween(0.15, 0.85, inOutQuart, (e) => {
      this.zoom = startZoom + (endZoom - startZoom) * e;
      this.push = startPush + (endPush - startPush) * e;
      this._applyCamera();
    });

    // Reveal target overlays
    if (target === 'colours') {
      this._addTween(0.55, 0.45, outCubic, (e) => {
        this.elTicker.style.opacity = e.toFixed(3);
      }, () => {
        this.elTicker.style.pointerEvents = 'auto';
        this.step = 'colours';
        this._finishRequest();
      });
    } else if (target === 'power') {
      this._addTween(0.45, 0.45, outCubic, (e) => {
        this.elPowerCardsWrap.style.opacity = e.toFixed(3);
      }, () => {
        this.elPowerCardsWrap.style.pointerEvents = 'auto';
        this.step = 'power';
        this._finishRequest();
      });
    } else if (target === 'aero') {
      this._addTween(0.45, 0.45, outCubic, (e) => {
        this.elAeroCardsWrap.style.opacity = e.toFixed(3);
      }, () => {
        this.elAeroCardsWrap.style.pointerEvents = 'auto';
        this.step = 'aero';
        this._finishRequest();
      });
    } else if (target === 'wheels') {
      const staggers = [0, 0.1, 0.17];
      this.elWheelCards.forEach((c, i) => {
        c.style.pointerEvents = 'auto';
        this._addTween(0.5 + staggers[i], 0.45, outCubic, (e) => {
          c.style.opacity = e.toFixed(3);
        });
      });
      this._addTween(0.95, 0.001, (t) => t, null, () => {
        this._startWheelLandingSpin(this.wheelIdx);
        this.step = 'wheels';
        this._finishRequest();
      });
    } else if (target === 'interior') {
      this.elInterior.style.clipPath = 'none';
      this.elFrame.style.transform = 'scale(1)';
      this._addTween(0.45, 0.5, outCubic, (e) => {
        this.elInterior.style.opacity = e.toFixed(3);
        this.elMatCards.forEach((c) => {
          c.style.opacity = e.toFixed(3);
        });
      }, () => {
        this.elMatCardsWrap.style.pointerEvents = 'auto';
        this.elMatCards.forEach((c) => {
          c.style.pointerEvents = 'auto';
        });
        this.step = 'interior';
        this._finishRequest();
      });
    }
  }
}
