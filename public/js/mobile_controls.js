// ============================================================================
// Five Nights at Calvanico — Automatic Mobile/PC Detection & Fortnite-Style Touch Controls
// Pure detection/vector/layout helpers (unit-tested in Node) + Multi-Touch DOM Controller
// ============================================================================

export const MOBILE_LAYOUT_VERSION = 2;

export const MOBILE_SURVIVAL_BTN_META = {
  joy: { label: 'Joystick Movimento', short: 'MOVE', kind: 'joystick', x: 3.5, y: 55, s: 0.88, v: 1 },
  fire: { label: 'Spara / Attacca', short: 'SPARA', kind: 'fire', x: 83.5, y: 55, s: 0.98, v: 1 },
  use: { label: 'Interagisci [E]', short: 'USA', kind: 'use', x: 70.5, y: 65, s: 0.82, v: 1 },
  rel: { label: 'Ricarica / Lancia [R]', short: 'RICAR.', kind: 'action', x: 85, y: 34, s: 0.72, v: 1 },
  crouch: { label: 'Condotti / Accovaccia', short: 'GIÙ', kind: 'toggle', x: 75.5, y: 80, s: 0.72, v: 1 },
  flash: { label: 'Torcia [F]', short: 'TORCIA', kind: 'toggle', x: 22.5, y: 78, s: 0.72, v: 1 },
  sprint: { label: 'Corsa / Auto-Run', short: 'CORSA', kind: 'toggle', x: 15, y: 40, s: 0.72, v: 0 },
  cctv: { label: 'Telecamere CCTV', short: 'CCTV', kind: 'util', x: 54, y: 2.5, s: 0.72, v: 1 },
  insp: { label: 'Ispeziona Arma', short: 'LIVREA', kind: 'util', x: 47.5, y: 2.5, s: 0.72, v: 0 },
  ping: { label: 'Ping Squadra', short: 'PING', kind: 'util', x: 60.5, y: 2.5, s: 0.72, v: 1 },
  menu: { label: 'Menu Option', short: 'MENU', kind: 'util', x: 67, y: 2.5, s: 0.72, v: 1 },
};

export const MOBILE_RACING_BTN_META = {
  steerL: { label: 'Sterza Sinistra', short: '◀', kind: 'steer', x: 3, y: 69, s: 0.92, v: 1 },
  steerR: { label: 'Sterza Destra', short: '▶', kind: 'steer', x: 15.5, y: 69, s: 0.92, v: 1 },
  gas: { label: 'Acceleratore (GAS)', short: 'GAS', kind: 'gas', x: 84, y: 63, s: 1.0, v: 1 },
  brake: { label: 'Freno / Retro', short: 'FRENO', kind: 'brake', x: 61.5, y: 78, s: 0.72, v: 1 },
  drift: { label: 'Derapata (DRIFT)', short: 'DRIFT', kind: 'drift', x: 72, y: 72, s: 0.82, v: 1 },
  nitro: { label: 'Nitro Boost', short: 'NITRO', kind: 'nitro', x: 85, y: 39, s: 0.78, v: 1 },
  item: { label: 'Usa Oggetto', short: 'ITEM', kind: 'item', x: 73, y: 45, s: 0.76, v: 1 },
  cam: { label: 'Visuale Camera', short: 'CAM', kind: 'util', x: 58, y: 2.5, s: 0.72, v: 1 },
  reset: { label: 'Ripristina Pista', short: 'PISTA', kind: 'util', x: 65, y: 2.5, s: 0.72, v: 1 },
};

function clampVal(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n * 100) / 100));
}

// ----------------------------------------------------------------------------
// PURE FUNCTIONS (Node-testable without DOM)
// ----------------------------------------------------------------------------

export function detectIsMobileDevice(env = null) {
  const e =
    env ||
    (typeof window !== 'undefined'
      ? {
          maxTouchPoints: typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0,
          coarsePointer: !!(
            window.matchMedia?.('(pointer: coarse)')?.matches ||
            window.matchMedia?.('(any-pointer: coarse)')?.matches
          ),
          finePointer: !!window.matchMedia?.('(pointer: fine)')?.matches,
          userAgent: typeof navigator !== 'undefined' ? navigator.userAgent || '' : '',
          innerWidth: window.innerWidth || 1280,
          innerHeight: window.innerHeight || 720,
        }
      : {
          maxTouchPoints: 0,
          coarsePointer: false,
          finePointer: true,
          userAgent: '',
          innerWidth: 1280,
          innerHeight: 720,
        });

  const ua = String(e.userAgent || '');
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const w = Number(e.innerWidth) || 1280;
  const h = Number(e.innerHeight) || 720;
  const shortSide = Math.min(w, h);
  const longSide = Math.max(w, h);
  const hasTouch = (Number(e.maxTouchPoints) || 0) > 0 || !!e.coarsePointer;

  if (mobileUa) return true;
  if (e.coarsePointer && !e.finePointer) return true;
  if (hasTouch && (shortSide <= 820 || longSide <= 1024)) return true;
  if (w <= 640 && hasTouch) return true;
  return false;
}

export function resolveActiveDeviceMode(prefMode = 'auto', env = null) {
  if (prefMode === 'mobile') return 'mobile';
  if (prefMode === 'desktop') return 'desktop';
  return detectIsMobileDevice(env) ? 'mobile' : 'desktop';
}

export function shouldRequireLandscapeLock({ isMobile = false, innerWidth = 1280, innerHeight = 720 } = {}) {
  if (!isMobile) return false;
  const w = Number(innerWidth) || 0;
  const h = Number(innerHeight) || 0;
  if (w <= 0 || h <= 0) return false;
  // Require landscape whenever height exceeds width on mobile devices
  return h > w * 1.02;
}

export function computeMobileHudScale({ innerWidth = 844, innerHeight = 390 } = {}) {
  const w = Math.max(320, Number(innerWidth) || 844);
  const h = Math.max(260, Number(innerHeight) || 390);
  // Reference comfortable phone landscape viewport is 844x390
  const byH = h / 390;
  const byW = w / 844;
  const raw = Math.min(byH, byW);
  return clampVal(raw, 0.72, 1.06, 0.92);
}

export function computeMobileUiScale({ innerWidth = 844, innerHeight = 390 } = {}) {
  const w = Math.max(320, Number(innerWidth) || 844);
  const h = Math.max(260, Number(innerHeight) || 390);
  // Scales desktop-proportioned Lobby, Home, Login, and menus cleanly into landscape phones
  const byW = w / 1220;
  const byH = h / 650;
  return clampVal(Math.min(byW, byH), 0.5, 0.9, 0.62);
}

export function computeMobileEmoteWheelScale({ innerWidth = 844, innerHeight = 390 } = {}) {
  const w = Math.max(320, Number(innerWidth) || 844);
  const h = Math.max(260, Number(innerHeight) || 390);
  const avail = Math.min(w, h) - 18;
  return clampVal(avail / 585, 0.44, 0.95, 0.62);
}

export function computeJoystickVector(dx, dy, maxRadius = 56, deadzone = 0.14) {
  const r = Math.max(16, Number(maxRadius) || 56);
  const dz = Math.max(0, Math.min(0.45, Number(deadzone) || 0.14));
  const dist = Math.hypot(dx, dy);
  if (dist <= 0.0001) {
    return { nx: 0, ny: 0, mag: 0, autoSprint: false, clampedX: 0, clampedY: 0 };
  }
  const clampedDist = Math.min(r, dist);
  const ux = dx / dist;
  const uy = dy / dist;
  const rawMag = clampedDist / r;
  const clampedX = ux * clampedDist;
  const clampedY = uy * clampedDist;

  if (rawMag <= dz) {
    return { nx: 0, ny: 0, mag: 0, autoSprint: false, clampedX, clampedY };
  }
  const scaledMag = Math.min(1, (rawMag - dz) / (1 - dz));
  const nx = Math.round(ux * scaledMag * 1000) / 1000;
  const ny = Math.round(uy * scaledMag * 1000) / 1000;
  // Fortnite-style Auto-Sprint when pushing forward near the outer rim
  const autoSprint = rawMag >= 0.9 && -ny >= 0.72;
  return { nx, ny, mag: Math.round(scaledMag * 1000) / 1000, autoSprint, clampedX, clampedY };
}

export function computeMobileQualityRecommendation({
  isMobile = false,
  isSoftwareGl = false,
  deviceMemory = 4,
  hardwareConcurrency = 4,
  dpr = 1,
} = {}) {
  if (isSoftwareGl) {
    return { quality: 'potato', maxDpr: 0.85 };
  }
  const mem = Number(deviceMemory) || 4;
  const cores = Number(hardwareConcurrency) || 4;
  const nativeDpr = Math.max(1, Number(dpr) || 1);

  if (isMobile) {
    if (mem <= 3 || cores <= 4) {
      return { quality: 'low', maxDpr: Math.min(nativeDpr, 0.95) };
    }
    return { quality: 'medium', maxDpr: Math.min(nativeDpr, 1.15) };
  }

  if (cores <= 2 || mem <= 2) {
    return { quality: 'low', maxDpr: Math.min(nativeDpr, 0.95) };
  }
  if (cores <= 4 || mem <= 4) {
    return { quality: 'medium', maxDpr: Math.min(nativeDpr, 1.0) };
  }
  return { quality: 'high', maxDpr: Math.min(nativeDpr, 1.25) };
}

export function createDefaultMobileConfig() {
  const s = {};
  for (const [k, m] of Object.entries(MOBILE_SURVIVAL_BTN_META)) {
    s[k] = [m.x, m.y, m.s, m.v];
  }
  const r = {};
  for (const [k, m] of Object.entries(MOBILE_RACING_BTN_META)) {
    r[k] = [m.x, m.y, m.s, m.v];
  }
  return {
    mv: MOBILE_LAYOUT_VERSION,
    dm: 'auto', // 'auto' | 'mobile' | 'desktop'
    op: 0.78,   // opacity 0.35..1.0
    sens: 1.0,  // touch look sensitivity 0.45..2.2
    as: 1,      // auto-sprint on joystick outer ring (0 | 1)
    ag: 0,      // auto-accelerate in Calvanico GP (0 | 1)
    s,
    r,
  };
}

export function sanitizeMobileConfig(raw) {
  const def = createDefaultMobileConfig();
  if (!raw || typeof raw !== 'object') return def;

  def.dm = ['auto', 'mobile', 'desktop'].includes(raw.dm) ? raw.dm : 'auto';
  def.op = clampVal(raw.op, 0.35, 1.0, 0.78);
  def.sens = clampVal(raw.sens, 0.45, 2.2, 1.0);
  def.as = raw.as === 0 || raw.as === false ? 0 : 1;
  def.ag = raw.ag === 1 || raw.ag === true ? 1 : 0;

  // Migrate legacy cluttered v1 button coordinates automatically to clean minimal v2 layout
  const srcVersion = Number(raw.mv) || 1;
  if (srcVersion < MOBILE_LAYOUT_VERSION) {
    def.mv = MOBILE_LAYOUT_VERSION;
    return def;
  }

  const sanitizeMap = (srcMap, metaMap, targetMap) => {
    if (!srcMap || typeof srcMap !== 'object') return;
    for (const [k, m] of Object.entries(metaMap)) {
      const entry = srcMap[k];
      if (Array.isArray(entry) && entry.length >= 4) {
        targetMap[k] = [
          clampVal(entry[0], 0, 88, m.x),
          clampVal(entry[1], 0, 88, m.y),
          clampVal(entry[2], 0.65, 1.5, m.s),
          entry[3] ? 1 : 0,
        ];
      } else if (entry && typeof entry === 'object') {
        targetMap[k] = [
          clampVal(entry.x, 0, 88, m.x),
          clampVal(entry.y, 0, 88, m.y),
          clampVal(entry.scale ?? entry.s, 0.65, 1.5, m.s),
          entry.visible === false || entry.v === 0 ? 0 : 1,
        ];
      }
    }
  };

  def.mv = MOBILE_LAYOUT_VERSION;
  sanitizeMap(raw.s, MOBILE_SURVIVAL_BTN_META, def.s);
  sanitizeMap(raw.r, MOBILE_RACING_BTN_META, def.r);
  return def;
}

// ----------------------------------------------------------------------------
// CRISP INLINE SVG ICONS (World-Matched Fortnite-Style Tactical Glyphs)
// ----------------------------------------------------------------------------

function getBtnIconSvg(key) {
  switch (key) {
    case 'fire':
      return `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>`;
    case 'use':
      return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-5.9-2.5L3.3 16a2 2 0 0 1 2.8-2.8L8 15"/></svg>`;
    case 'rel':
      return `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>`;
    case 'crouch':
      return `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/><line x1="6" y1="19" x2="18" y2="19"/></svg>`;
    case 'flash':
      return `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6c0 2-2 2-2 4v10a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V10c0-2-2-2-2-4V2h12z"/><line x1="6" y1="6" x2="18" y2="6"/><line x1="12" y1="12" x2="12" y2="14"/></svg>`;
    case 'sprint':
      return `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`;
    case 'cctv':
      return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M2 8l13-4 4 8-13 4z"/><path d="M15 11l4 2v4"/><path d="M4 14l2 5h4"/></svg>`;
    case 'insp':
      return `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`;
    case 'ping':
      return `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z"/><circle cx="12" cy="10" r="2.5"/></svg>`;
    case 'menu':
      return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>`;
    case 'steerL':
      return `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>`;
    case 'steerR':
      return `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>`;
    case 'gas':
      return `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 11 12 6 7 11"/><polyline points="17 18 12 13 7 18"/></svg>`;
    case 'brake':
      return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="5" width="14" height="14" rx="3"/><line x1="9" y1="12" x2="15" y2="12"/></svg>`;
    case 'drift':
      return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17c4 0 5-9 10-9h6"/><polyline points="16 4 20 8 16 12"/></svg>`;
    case 'nitro':
      return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/></svg>`;
    case 'item':
      return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
    case 'cam':
      return `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`;
    case 'reset':
      return `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><polyline points="3 3 3 8 8 8"/></svg>`;
    default:
      return '';
  }
}

// ----------------------------------------------------------------------------
// MULTI-TOUCH CONTROLLER (Fortnite Mobile Survival + Calvanico GP)
// ----------------------------------------------------------------------------

export class MobileTouchController {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.config = createDefaultMobileConfig();
    this.detectedIsMobile = detectIsMobileDevice();
    this.activeDeviceMode = resolveActiveDeviceMode(this.config.dm);
    this.screen = 'splash';
    this.modalBlocked = false;

    // Live analog & button state read by main.js and racing_mode.js at 60Hz
    this.state = {
      moveX: 0,
      moveY: 0,
      moveMag: 0,
      autoSprint: false,
      sprintLock: false,
      fireHeld: false,
      useHeld: false,
      lookDeltaX: 0,
      lookDeltaY: 0,
      // Racing inputs
      steerLeft: false,
      steerRight: false,
      gas: false,
      brake: false,
      drift: false,
    };

    this._joyPointerId = null;
    this._joyOriginX = 0;
    this._joyOriginY = 0;
    this._lookPointerId = null;
    this._lookLastX = 0;
    this._lookLastY = 0;
    this._firePointerId = null;
    this._fireLastX = 0;
    this._fireLastY = 0;
    this._btnPointers = new Map(); // pointerId -> { key, el }

    this._buildDOM();
    this._bindGlobalEvents();
    this._syncDeviceClasses(false);
    this.applyConfig(this.config);
  }

  isMobileActive() {
    return this.activeDeviceMode === 'mobile';
  }

  getDetectedIsMobile() {
    return this.detectedIsMobile;
  }

  getActiveDeviceMode() {
    return this.activeDeviceMode;
  }

  getConfig() {
    return this.config;
  }

  applyConfig(rawCfg) {
    this.config = sanitizeMobileConfig(rawCfg);
    this._syncDeviceClasses(true);
    this._applyLayoutStyles();
    this._syncVisibility();
  }

  setDevicePreference(mode) {
    const valid = ['auto', 'mobile', 'desktop'].includes(mode) ? mode : 'auto';
    this.config.dm = valid;
    this._syncDeviceClasses(true);
    this._syncVisibility();
  }

  setScreen(nextScreen) {
    this.screen = nextScreen || 'lobby';
    if (this.screen !== 'game' && this.screen !== 'race' && this.screen !== 'royale') {
      this.releaseAllInputs();
    }
    this._syncVisibility();
  }

  setModalBlocked(blocked) {
    this.modalBlocked = !!blocked;
    if (this.modalBlocked) this.releaseAllInputs();
    this._syncVisibility();
  }

  releaseAllInputs() {
    this._joyPointerId = null;
    this._lookPointerId = null;
    this._firePointerId = null;
    this.state.moveX = 0;
    this.state.moveY = 0;
    this.state.moveMag = 0;
    this.state.autoSprint = false;
    if (this.state.fireHeld) {
      this.state.fireHeld = false;
      this.cb.onFireEnd?.();
    }
    if (this.state.useHeld) {
      this.state.useHeld = false;
      this.cb.onUseEnd?.();
    }
    this.state.lookDeltaX = 0;
    this.state.lookDeltaY = 0;
    this.state.steerLeft = false;
    this.state.steerRight = false;
    this.state.gas = false;
    this.state.brake = false;
    this.state.drift = false;
    this._btnPointers.clear();
    if (this.joyKnobEl) {
      this.joyKnobEl.style.transform = 'translate(-50%, -50%)';
    }
    if (this.joyWrapEl) {
      this.joyWrapEl.classList.remove('is-active', 'is-autosprint');
    }
    if (this.rootEl) {
      this.rootEl.querySelectorAll('.mc-btn.mc-pressed').forEach((b) => b.classList.remove('mc-pressed'));
    }
  }

  consumeLookDelta() {
    const dx = this.state.lookDeltaX;
    const dy = this.state.lookDeltaY;
    this.state.lookDeltaX = 0;
    this.state.lookDeltaY = 0;
    return { dx, dy };
  }

  getSurvivalMoveInput() {
    // Forward is -ny (dragging up on joystick moves player forward)
    return {
      forward: -this.state.moveY,
      strafe: this.state.moveX,
      mag: this.state.moveMag,
      sprint:
        (this.config.as ? this.state.autoSprint : false) ||
        (this.state.sprintLock && this.state.moveMag > 0.15),
    };
  }

  getRacingInput() {
    const steer = (this.state.steerLeft ? 1 : 0) - (this.state.steerRight ? 1 : 0);
    const gasActive = this.state.gas || (!!this.config.ag && !this.state.brake);
    const accel = (gasActive ? 1 : 0) - (this.state.brake ? 1 : 0);
    return {
      steer,
      accel,
      drift: this.state.drift,
    };
  }

  // Called throttled from main.js & racing_mode.js to give Fortnite-style live button feedback
  updateContextVisuals(ctx = {}) {
    if (!this.isMobileActive() || !this.rootEl) return;

    if (this.screen === 'game') {
      const useBtn = this._survBtns.use;
      if (useBtn) {
        const hasTarget = !!ctx.interactLabel;
        useBtn.classList.toggle('mc-highlight', hasTarget);
        const lbl = useBtn.querySelector('.mc-btn-lbl');
        if (lbl) {
          const shortLbl = hasTarget ? String(ctx.interactLabel).replace(/^\[E\]\s*/i, '').slice(0, 10).toUpperCase() : 'USA';
          if (lbl.textContent !== shortLbl) lbl.textContent = shortLbl;
        }
      }
      const flashBtn = this._survBtns.flash;
      if (flashBtn) flashBtn.classList.toggle('mc-toggled', !!ctx.flashOn);
      const crouchBtn = this._survBtns.crouch;
      if (crouchBtn) crouchBtn.classList.toggle('mc-toggled', !!ctx.crouching);
      const sprintBtn = this._survBtns.sprint;
      if (sprintBtn) sprintBtn.classList.toggle('mc-toggled', !!(this.state.sprintLock || this.state.autoSprint));
      const relBtn = this._survBtns.rel;
      if (relBtn) relBtn.classList.toggle('mc-highlight', !!ctx.lowAmmo);
    } else if (this.screen === 'race') {
      const nitroBtn = this._raceBtns.nitro;
      if (nitroBtn) {
        nitroBtn.classList.toggle('mc-highlight', (ctx.nitro || 0) >= 50);
        nitroBtn.classList.toggle('mc-toggled', !!ctx.nitroActive);
      }
      const itemBtn = this._raceBtns.item;
      if (itemBtn) {
        const rawItem = String(ctx.itemName || '').trim();
        const hasItem = !!rawItem && !/^vuoto/i.test(rawItem) && rawItem !== '—';
        itemBtn.classList.toggle('mc-highlight', hasItem);
        const lbl = itemBtn.querySelector('.mc-btn-lbl');
        if (lbl) {
          const next = hasItem ? rawItem.slice(0, 8).toUpperCase() : 'ITEM';
          if (lbl.textContent !== next) lbl.textContent = next;
        }
      }
    }
  }

  _haptic(ms = 10) {
    try {
      if (navigator.vibrate) navigator.vibrate(ms);
    } catch {}
  }

  _syncDeviceClasses(notify = false) {
    const prev = this.activeDeviceMode;
    this.detectedIsMobile = detectIsMobileDevice();
    this.activeDeviceMode = resolveActiveDeviceMode(this.config.dm);
    const isMob = this.activeDeviceMode === 'mobile';
    const w = typeof window !== 'undefined' ? window.innerWidth || 1280 : 1280;
    const h = typeof window !== 'undefined' ? window.innerHeight || 720 : 720;
    const needsRotate = shouldRequireLandscapeLock({ isMobile: isMob, innerWidth: w, innerHeight: h });
    const vpScale = computeMobileHudScale({ innerWidth: w, innerHeight: h });
    const uiScale = computeMobileUiScale({ innerWidth: w, innerHeight: h });
    const ewScale = computeMobileEmoteWheelScale({ innerWidth: w, innerHeight: h });
    this.portraitLocked = needsRotate;

    if (typeof document !== 'undefined') {
      document.documentElement.dataset.device = this.activeDeviceMode;
      document.documentElement.dataset.orientation = w >= h ? 'landscape' : 'portrait';
      document.documentElement.style.setProperty('--mc-vp-scale', String(vpScale));
      document.documentElement.style.setProperty('--mob-ui-scale', String(uiScale));
      document.documentElement.style.setProperty('--mob-ew-scale', String(ewScale));
      document.body.dataset.device = this.activeDeviceMode;
      document.body.classList.toggle('is-mobile', isMob);
      document.body.classList.toggle('is-desktop', !isMob);
      document.body.classList.toggle('is-landscape', w >= h);
      document.body.classList.toggle('is-portrait', h > w);
      document.body.classList.toggle('mobile-rotate-locked', needsRotate);
      if (this.rotateOverlayEl) {
        this.rotateOverlayEl.style.display = needsRotate ? 'flex' : 'none';
        this.rotateOverlayEl.setAttribute('aria-hidden', needsRotate ? 'false' : 'true');
      }
      if (needsRotate) {
        this.releaseAllInputs();
      }
    }
    if (notify && prev !== this.activeDeviceMode) {
      this.releaseAllInputs();
      this.cb.onDeviceChange?.(this.activeDeviceMode === 'mobile', this.activeDeviceMode);
    }
  }

  async requestLandscapeFullscreen() {
    if (typeof document === 'undefined') return false;
    let locked = false;
    try {
      const el = document.documentElement;
      if (!document.fullscreenElement && !document.webkitFullscreenElement) {
        if (el.requestFullscreen) {
          await el.requestFullscreen({ navigationUI: 'hide' }).catch(() => el.requestFullscreen());
        } else if (el.webkitRequestFullscreen) {
          el.webkitRequestFullscreen();
        }
      }
    } catch {}
    try {
      if (screen.orientation && typeof screen.orientation.lock === 'function') {
        await screen.orientation.lock('landscape');
        locked = true;
      }
    } catch {}
    setTimeout(() => {
      this._syncDeviceClasses(false);
      this._syncVisibility();
      try {
        window.dispatchEvent(new Event('resize'));
      } catch {}
    }, 140);
    return locked;
  }

  _syncVisibility() {
    if (!this.rootEl) return;
    const isMob = this.isMobileActive();
    const locked = !!this.portraitLocked;
    // Calvanico Royale reuses the on-foot layout (joystick, look, fire, use, reload, crouch)
    const showSurv = isMob && !locked && (this.screen === 'game' || this.screen === 'royale') && !this.modalBlocked;
    const showRace = isMob && !locked && this.screen === 'race' && !this.modalBlocked;
    this.rootEl.classList.toggle('mc-royale', this.screen === 'royale');
    this.rootEl.style.display = showSurv || showRace ? 'block' : 'none';
    if (this.survLayer) this.survLayer.style.display = showSurv ? 'block' : 'none';
    if (this.raceLayer) this.raceLayer.style.display = showRace ? 'block' : 'none';
  }

  _buildDOM() {
    if (typeof document === 'undefined') return;
    let root = document.getElementById('mobile-controls-root');
    if (root) root.remove();

    root = document.createElement('div');
    root.id = 'mobile-controls-root';
    root.className = 'mc-root';
    root.style.display = 'none';

    // Survival layer
    const survLayer = document.createElement('div');
    survLayer.id = 'mobile-survival-controls';
    survLayer.className = 'mc-layer';
    survLayer.style.display = 'none';

    // Right/center multi-touch camera look zone (behind buttons)
    const lookZone = document.createElement('div');
    lookZone.id = 'mc-look-zone';
    lookZone.className = 'mc-look-zone';
    survLayer.appendChild(lookZone);
    this.lookZoneEl = lookZone;

    // Virtual movement joystick (with Fortnite auto-sprint ring)
    const joyWrap = document.createElement('div');
    joyWrap.className = 'mc-joystick-wrap';
    joyWrap.dataset.mcBtn = 'joy';
    joyWrap.innerHTML = `
      <div class="mc-joy-sprint-badge">⚡ CORSA</div>
      <div class="mc-joy-ring">
        <div class="mc-joy-crosshair"></div>
        <div class="mc-joy-knob"></div>
      </div>
    `;
    survLayer.appendChild(joyWrap);
    this.joyWrapEl = joyWrap;
    this.joyKnobEl = joyWrap.querySelector('.mc-joy-knob');

    this._survBtns = { joy: joyWrap };
    for (const [key, meta] of Object.entries(MOBILE_SURVIVAL_BTN_META)) {
      if (key === 'joy') continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mc-btn mc-kind-${meta.kind}`;
      btn.dataset.mcMode = 's';
      btn.dataset.mcBtn = key;
      btn.setAttribute('aria-label', meta.label);
      btn.innerHTML = `<span class="mc-btn-ico">${getBtnIconSvg(key)}</span><span class="mc-btn-lbl">${meta.short}</span>`;
      survLayer.appendChild(btn);
      this._survBtns[key] = btn;
    }

    // Racing layer (Calvanico GP)
    const raceLayer = document.createElement('div');
    raceLayer.id = 'mobile-racing-controls';
    raceLayer.className = 'mc-layer';
    raceLayer.style.display = 'none';

    this._raceBtns = {};
    for (const [key, meta] of Object.entries(MOBILE_RACING_BTN_META)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mc-btn mc-kind-${meta.kind}`;
      btn.dataset.mcMode = 'r';
      btn.dataset.mcBtn = key;
      btn.setAttribute('aria-label', meta.label);
      btn.innerHTML = `<span class="mc-btn-ico">${getBtnIconSvg(key)}</span><span class="mc-btn-lbl">${meta.short}</span>`;
      raceLayer.appendChild(btn);
      this._raceBtns[key] = btn;
    }

    root.appendChild(survLayer);
    root.appendChild(raceLayer);
    document.body.appendChild(root);

    // Mandatory Rotate-to-Landscape Lock Overlay for Smartphones
    let rotOverlay = document.getElementById('mobile-rotate-overlay');
    if (rotOverlay) rotOverlay.remove();
    rotOverlay = document.createElement('div');
    rotOverlay.id = 'mobile-rotate-overlay';
    rotOverlay.className = 'mc-rotate-overlay';
    rotOverlay.style.display = 'none';
    rotOverlay.setAttribute('role', 'dialog');
    rotOverlay.setAttribute('aria-modal', 'true');
    rotOverlay.setAttribute('aria-label', 'Ruota il telefono in orizzontale');
    rotOverlay.innerHTML = `
      <div class="mc-rotate-card">
        <div class="mc-rotate-anim" aria-hidden="true">
          <svg class="mc-rotate-phone-svg" viewBox="0 0 64 64" width="76" height="76" fill="none">
            <rect x="18" y="8" width="28" height="48" rx="6" stroke="#f5c518" stroke-width="3" fill="rgba(245,197,24,0.12)"/>
            <line x1="28" y1="14" x2="36" y2="14" stroke="#f5c518" stroke-width="2.2" stroke-linecap="round"/>
            <circle cx="32" cy="49" r="2.2" fill="#f5c518"/>
          </svg>
          <svg class="mc-rotate-arc-svg" viewBox="0 0 80 80" width="96" height="96" fill="none">
            <path d="M56 18 A28 28 0 0 1 62 56" stroke="#38bdf8" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="4 4"/>
            <polyline points="55 54 63 58 66 49" stroke="#38bdf8" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>
        <h2 class="mc-rotate-title">RUOTA IL TELEFONO IN ORIZZONTALE</h2>
        <p class="mc-rotate-sub">
          Five Nights at Calvanico su smartphone richiede lo schermo <strong>orizzontale</strong> per lobby, garage e controlli touch completi.
        </p>
        <button type="button" id="mc-rotate-fs-btn" class="mc-rotate-fs-btn">
          ⛶ SCHERMO INTERO + ORIZZONTALE
        </button>
        <div id="mc-rotate-hint" class="mc-rotate-hint">
          Sblocca la rotazione automatica del telefono e ruotalo di 90°
        </div>
      </div>
    `;
    document.body.appendChild(rotOverlay);
    this.rotateOverlayEl = rotOverlay;

    const fsBtn = rotOverlay.querySelector('#mc-rotate-fs-btn');
    const hintEl = rotOverlay.querySelector('#mc-rotate-hint');
    if (fsBtn) {
      fsBtn.addEventListener('click', async () => {
        this._haptic(12);
        const ok = await this.requestLandscapeFullscreen();
        if (!ok && hintEl) {
          hintEl.textContent = 'Ruota fisicamente il telefono di 90° (assicurati che la rotazione automatica sia attiva).';
        }
      });
    }

    this.rootEl = root;
    this.survLayer = survLayer;
    this.raceLayer = raceLayer;

    this._bindTouchControls();
  }

  _applyLayoutStyles() {
    if (!this.rootEl) return;
    this.rootEl.style.setProperty('--mc-opacity', String(this.config.op));

    const applySet = (cfgMap, domMap) => {
      for (const [key, el] of Object.entries(domMap)) {
        const tuple = cfgMap[key];
        if (!tuple || !el) continue;
        const [x, y, s, v] = tuple;
        el.style.left = `${x}%`;
        el.style.top = `${y}%`;
        el.style.setProperty('--mc-scale', String(s));
        el.style.display = v ? '' : 'none';
      }
    };
    applySet(this.config.s, this._survBtns);
    applySet(this.config.r, this._raceBtns);
  }

  _bindTouchControls() {
    if (!this.rootEl) return;

    // 1. Virtual Movement Joystick
    if (this.joyWrapEl) {
      const ring = this.joyWrapEl.querySelector('.mc-joy-ring');
      const updateJoy = (clientX, clientY) => {
        const radius = Math.max(42, ((ring?.offsetWidth || 116) * 0.45));
        const dx = clientX - this._joyOriginX;
        const dy = clientY - this._joyOriginY;
        const v = computeJoystickVector(dx, dy, radius, 0.14);
        this.state.moveX = v.nx;
        this.state.moveY = v.ny;
        this.state.moveMag = v.mag;
        this.state.autoSprint = v.autoSprint;
        if (this.joyKnobEl) {
          this.joyKnobEl.style.transform = `translate(calc(-50% + ${v.clampedX}px), calc(-50% + ${v.clampedY}px))`;
        }
        this.joyWrapEl.classList.toggle('is-autosprint', !!(this.config.as && v.autoSprint));
      };

      this.joyWrapEl.addEventListener('pointerdown', (e) => {
        if (!this.isMobileActive() || this.modalBlocked) return;
        e.preventDefault();
        e.stopPropagation();
        if (this._joyPointerId !== null) return;
        this._joyPointerId = e.pointerId;
        const rect = (ring || this.joyWrapEl).getBoundingClientRect();
        this._joyOriginX = rect.left + rect.width / 2;
        this._joyOriginY = rect.top + rect.height / 2;
        this.joyWrapEl.classList.add('is-active');
        try {
          this.joyWrapEl.setPointerCapture(e.pointerId);
        } catch {}
        updateJoy(e.clientX, e.clientY);
      });

      this.joyWrapEl.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this._joyPointerId) return;
        e.preventDefault();
        updateJoy(e.clientX, e.clientY);
      });

      const endJoy = (e) => {
        if (e.pointerId !== this._joyPointerId) return;
        this._joyPointerId = null;
        this.state.moveX = 0;
        this.state.moveY = 0;
        this.state.moveMag = 0;
        this.state.autoSprint = false;
        this.joyWrapEl.classList.remove('is-active', 'is-autosprint');
        if (this.joyKnobEl) this.joyKnobEl.style.transform = 'translate(-50%, -50%)';
      };
      this.joyWrapEl.addEventListener('pointerup', endJoy);
      this.joyWrapEl.addEventListener('pointercancel', endJoy);
    }

    // 2. Right-side Multi-Touch Camera Look Pad
    if (this.lookZoneEl) {
      this.lookZoneEl.addEventListener('pointerdown', (e) => {
        if (!this.isMobileActive() || this.modalBlocked) return;
        if (this._lookPointerId !== null) return;
        e.preventDefault();
        this._lookPointerId = e.pointerId;
        this._lookLastX = e.clientX;
        this._lookLastY = e.clientY;
        try {
          this.lookZoneEl.setPointerCapture(e.pointerId);
        } catch {}
      });

      this.lookZoneEl.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this._lookPointerId) return;
        e.preventDefault();
        const dx = e.clientX - this._lookLastX;
        const dy = e.clientY - this._lookLastY;
        this._lookLastX = e.clientX;
        this._lookLastY = e.clientY;
        const sens = this.config.sens || 1.0;
        this.state.lookDeltaX += dx * sens;
        this.state.lookDeltaY += dy * sens;
      });

      const endLook = (e) => {
        if (e.pointerId !== this._lookPointerId) return;
        this._lookPointerId = null;
      };
      this.lookZoneEl.addEventListener('pointerup', endLook);
      this.lookZoneEl.addEventListener('pointercancel', endLook);
    }

    // 3. Delegated Multi-Touch Action Buttons (Survival + Calvanico GP)
    const onBtnDown = (e) => {
      const btn = e.target.closest('.mc-btn');
      if (!btn || !this.isMobileActive() || this.modalBlocked) return;
      e.preventDefault();
      e.stopPropagation();
      const key = btn.dataset.mcBtn;
      const mode = btn.dataset.mcMode;
      btn.classList.add('mc-pressed');
      this._btnPointers.set(e.pointerId, { key, mode, el: btn });
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {}
      this._haptic(key === 'fire' || key === 'nitro' ? 14 : 8);

      if (mode === 's') {
        if (key === 'fire') {
          this.state.fireHeld = true;
          this._firePointerId = e.pointerId;
          this._fireLastX = e.clientX;
          this._fireLastY = e.clientY;
          this.cb.onFireStart?.();
        } else if (key === 'use') {
          this.state.useHeld = true;
          this.cb.onUseStart?.();
        } else if (key === 'rel') {
          this.cb.onReload?.();
        } else if (key === 'crouch') {
          this.cb.onCrouch?.();
        } else if (key === 'flash') {
          this.cb.onFlashlight?.();
        } else if (key === 'sprint') {
          this.state.sprintLock = !this.state.sprintLock;
          btn.classList.toggle('mc-toggled', this.state.sprintLock);
        } else if (key === 'cctv') {
          this.cb.onCctv?.();
        } else if (key === 'insp') {
          this.cb.onInspect?.();
        } else if (key === 'ping') {
          this.cb.onPing?.();
        } else if (key === 'menu') {
          this.cb.onMenu?.();
        }
      } else if (mode === 'r') {
        if (key === 'steerL') this.state.steerLeft = true;
        else if (key === 'steerR') this.state.steerRight = true;
        else if (key === 'gas') this.state.gas = true;
        else if (key === 'brake') this.state.brake = true;
        else if (key === 'drift') this.state.drift = true;
        else if (key === 'nitro') this.cb.onRaceNitro?.();
        else if (key === 'item') this.cb.onRaceItem?.();
        else if (key === 'cam') this.cb.onRaceCam?.();
        else if (key === 'reset') this.cb.onRaceReset?.();
      }
    };

    const onBtnMove = (e) => {
      // Fortnite-style Fire + Drag Aim: dragging your thumb on the fire button smoothly aims!
      if (e.pointerId === this._firePointerId) {
        const dx = e.clientX - this._fireLastX;
        const dy = e.clientY - this._fireLastY;
        this._fireLastX = e.clientX;
        this._fireLastY = e.clientY;
        const sens = (this.config.sens || 1.0) * 0.85;
        this.state.lookDeltaX += dx * sens;
        this.state.lookDeltaY += dy * sens;
      }
    };

    const onBtnUp = (e) => {
      const rec = this._btnPointers.get(e.pointerId);
      if (!rec) return;
      this._btnPointers.delete(e.pointerId);
      rec.el.classList.remove('mc-pressed');
      if (rec.mode === 's') {
        if (rec.key === 'fire') {
          if (e.pointerId === this._firePointerId) this._firePointerId = null;
          this.state.fireHeld = false;
          this.cb.onFireEnd?.();
        } else if (rec.key === 'use') {
          this.state.useHeld = false;
          this.cb.onUseEnd?.();
        }
      } else if (rec.mode === 'r') {
        if (rec.key === 'steerL') this.state.steerLeft = false;
        else if (rec.key === 'steerR') this.state.steerRight = false;
        else if (rec.key === 'gas') this.state.gas = false;
        else if (rec.key === 'brake') this.state.brake = false;
        else if (rec.key === 'drift') this.state.drift = false;
      }
    };

    this.rootEl.addEventListener('pointerdown', onBtnDown);
    this.rootEl.addEventListener('pointermove', onBtnMove);
    this.rootEl.addEventListener('pointerup', onBtnUp);
    this.rootEl.addEventListener('pointercancel', onBtnUp);
  }

  _bindGlobalEvents() {
    if (typeof window === 'undefined') return;
    let resizeTimer = null;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        this._syncDeviceClasses(true);
        this._syncVisibility();
      }, 90);
    };
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('orientationchange', onResize, { passive: true });
    try {
      screen.orientation?.addEventListener?.('change', onResize);
    } catch {}
    window.addEventListener('blur', () => this.releaseAllInputs());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.releaseAllInputs();
    });
  }
}
