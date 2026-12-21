// ============================================================================
// Five Nights at Calvanico — UI Theme, Lobby Layout & Spicetify Lyrics Studio
// ============================================================================

const UI_STUDIO_STORAGE_KEY = 'fnac_ui_studio_v1';

export const UI_THEMES = [
  {
    id: 'cinema',
    name: 'Cinema Horror',
    desc: 'Ossidiana, oro caldo e cremisi',
    swatches: ['#090b12', '#f5c518', '#dc2626'],
  },
  {
    id: 'spicetify',
    name: 'Studio Spicetify',
    desc: 'Vetro liquido e smeraldo vivo',
    swatches: ['#0b0f12', '#1db954', '#38bdf8'],
  },
  {
    id: 'arcade',
    name: 'Tattico Arcade',
    desc: 'Linee affilate, ambra e ciano',
    swatches: ['#060b14', '#f59e0b', '#06b6d4'],
  },
  {
    id: 'minimal',
    name: 'Minimal Scuro',
    desc: 'Carbonio opaco e avorio pulito',
    swatches: ['#0d0e11', '#f4f4f5', '#71717a'],
  },
];

export const LYRICS_ANIMATIONS = [
  { id: 'karaoke', name: 'Karaoke Fluido', desc: 'Riempimento progressivo + bagliore' },
  { id: 'bounce_dot', name: 'Pallino Rimbalzante', desc: 'Salta ad arco parola per parola' },
  { id: 'wave', name: 'Onda Elastica', desc: 'Le parole saltano a onda sul ritmo' },
  { id: 'spotlight', name: 'Spotlight Cinema', desc: 'Fuoco nitido attivo, resto sfocato' },
  { id: 'underline', name: 'Traccia Fluorescente', desc: 'Sottolineatura viva che scorre' },
  { id: 'bass_pulse', name: 'Impulso Ritmico', desc: 'Pulsa seguendo i bassi reali' },
];

export const LYRICS_BACKGROUNDS = [
  { id: 'obsidian', name: 'Nero Profondo', desc: 'Alto contrasto pulito (Default)', preview: 'linear-gradient(135deg,#050608,#0c0d12)' },
  { id: 'liquid_cover', name: 'Cover Liquida', desc: 'Copertina sfocata e contorta in moto', preview: 'radial-gradient(circle at 25% 25%,#dc2626,#1e1b4b 58%,#09090b)' },
  { id: 'aurora', name: 'Aurora Dinamica', desc: 'Onde fluide dai colori del disco', preview: 'linear-gradient(135deg,#0f172a,#1db954 48%,#312e81)' },
  { id: 'frosted', name: 'Vetro Smerigliato', desc: 'Traslucido integrato col palco 3D', preview: 'linear-gradient(135deg,rgba(24,28,40,0.75),rgba(10,12,20,0.88))' },
  { id: 'vinyl', name: 'Vinile Atmosferico', desc: 'Solchi concentrici in rotazione', preview: 'repeating-radial-gradient(circle at 50% 50%,#18181b 0 4px,#0b0b0f 4px 8px)' },
  { id: 'nebula', name: 'Nebulosa Bassi', desc: 'Bagliori reattivi all\'audio reale', preview: 'radial-gradient(circle at 70% 35%,#f59e0b,#7e22ce 52%,#090a12)' },
  { id: 'gradient', name: 'Gradiente Editoriale', desc: 'Sfumatura morbida coordinata', preview: 'linear-gradient(160deg,#27182c,#111827 55%,#090b10)' },
];

export const LYRICS_COLOR_SWATCHES = [
  { hex: '#ffffff', label: 'Bianco Puro' },
  { hex: '#f5c518', label: 'Oro Calvanico' },
  { hex: '#1db954', label: 'Verde Spicetify' },
  { hex: '#fb7185', label: 'Cremisi Vivo' },
  { hex: '#38bdf8', label: 'Ghiaccio Ciano' },
  { hex: '#c084fc', label: 'Lavanda Neon' },
  { hex: '#fb923c', label: 'Ambra Calda' },
];

export const LOBBY_BLOCK_META = {
  squad: { label: 'Squadra (1/8)', defaultSide: 'left', defaultOrder: 0 },
  chat: { label: 'Chat Squadra', defaultSide: 'left', defaultOrder: 1 },
  mode: { label: 'Modalità Squadra', defaultSide: 'right', defaultOrder: 0 },
  roster: { label: 'Roster / Bot GP', defaultSide: 'right', defaultOrder: 1 },
  preset: { label: 'Preset / Auto GP', defaultSide: 'right', defaultOrder: 2 },
  lyrics: { label: 'Quadrante Testi', defaultSide: 'right', defaultOrder: 3 },
};

export const NAV_TAB_META = {
  lobby: 'Lobby',
  locker: 'Armadietto',
  arsenal: 'Arsenale',
  liveries: 'Livree',
  garage: 'Garage',
};

const DEFAULT_NAV_ORDER = ['lobby', 'locker', 'arsenal', 'liveries', 'garage'];

export function createDefaultUiStudioState() {
  const blocks = {};
  for (const [id, m] of Object.entries(LOBBY_BLOCK_META)) {
    blocks[id] = { side: m.defaultSide, order: m.defaultOrder, visible: true };
  }
  return {
    theme: 'cinema',
    density: 'comfortable',
    panelOpacity: 0.9,
    radiusScale: 'balanced',
    navOrder: [...DEFAULT_NAV_ORDER],
    blocks,
    lyrics: {
      enabledInLobby: true,
      collapsed: false,
      animation: 'karaoke',
      background: 'obsidian',
      textColorMode: 'auto',
      customColor: '#f5c518',
      fontSize: 'md',
      align: 'left',
    },
  };
}

function sanitizeHex(hex, fallback = '#f5c518') {
  const s = String(hex || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : fallback;
}

function sanitizeStudioState(raw) {
  const def = createDefaultUiStudioState();
  if (!raw || typeof raw !== 'object') return def;

  const theme = UI_THEMES.some((t) => t.id === raw.theme) ? raw.theme : def.theme;
  const density = raw.density === 'compact' ? 'compact' : 'comfortable';
  const panelOpacity =
    typeof raw.panelOpacity === 'number' && Number.isFinite(raw.panelOpacity)
      ? Math.max(0.72, Math.min(0.98, Math.round(raw.panelOpacity * 100) / 100))
      : def.panelOpacity;
  const radiusScale = ['sharp', 'balanced', 'soft'].includes(raw.radiusScale) ? raw.radiusScale : def.radiusScale;

  // Preserve exact set of nav tabs
  const navSet = new Set(DEFAULT_NAV_ORDER);
  const navOrder = Array.isArray(raw.navOrder)
    ? raw.navOrder.filter((id) => navSet.has(id))
    : [];
  for (const id of DEFAULT_NAV_ORDER) {
    if (!navOrder.includes(id)) navOrder.push(id);
  }

  const blocks = {};
  for (const [id, meta] of Object.entries(LOBBY_BLOCK_META)) {
    const src = raw.blocks && typeof raw.blocks === 'object' ? raw.blocks[id] : null;
    blocks[id] = {
      side: src?.side === 'left' || src?.side === 'right' ? src.side : meta.defaultSide,
      order: typeof src?.order === 'number' && Number.isFinite(src.order) ? Math.max(0, Math.min(20, Math.round(src.order))) : meta.defaultOrder,
      visible: typeof src?.visible === 'boolean' ? src.visible : true,
    };
  }

  const lr = raw.lyrics && typeof raw.lyrics === 'object' ? raw.lyrics : {};
  const lyrics = {
    enabledInLobby: typeof lr.enabledInLobby === 'boolean' ? lr.enabledInLobby : def.lyrics.enabledInLobby,
    collapsed: typeof lr.collapsed === 'boolean' ? lr.collapsed : def.lyrics.collapsed,
    animation: LYRICS_ANIMATIONS.some((a) => a.id === lr.animation) ? lr.animation : def.lyrics.animation,
    background: LYRICS_BACKGROUNDS.some((b) => b.id === lr.background) ? lr.background : def.lyrics.background,
    textColorMode: lr.textColorMode === 'custom' ? 'custom' : 'auto',
    customColor: sanitizeHex(lr.customColor, def.lyrics.customColor),
    fontSize: ['sm', 'md', 'lg'].includes(lr.fontSize) ? lr.fontSize : def.lyrics.fontSize,
    align: lr.align === 'center' ? 'center' : 'left',
  };

  return { theme, density, panelOpacity, radiusScale, navOrder, blocks, lyrics };
}

function loadStudioState() {
  try {
    const raw = localStorage.getItem(UI_STUDIO_STORAGE_KEY);
    if (!raw) return createDefaultUiStudioState();
    return sanitizeStudioState(JSON.parse(raw));
  } catch {
    return createDefaultUiStudioState();
  }
}

function saveStudioState(state) {
  try {
    localStorage.setItem(UI_STUDIO_STORAGE_KEY, JSON.stringify(state));
  } catch {}
}

// ============================================================================
// AUTO-CONTRAST COLOR EXTRACTOR (Cover Art + Background Luminance -> WCAG AA)
// ============================================================================
const _coverSwatchCache = new Map();

function hexToRgb(hex) {
  const clean = sanitizeHex(hex, '#dc2626').slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHex(r, g, b) {
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h /= 6;
  }
  return { h: h * 360, s, l };
}

function hslToRgb(h, s, l) {
  const hn = ((h % 360) + 360) % 360 / 360;
  if (s === 0) {
    const v = Math.round(l * 255);
    return { r: v, g: v, b: v };
  }
  const hue2rgb = (p, q, t) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return {
    r: Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, hn) * 255),
    b: Math.round(hue2rgb(p, q, hn - 1 / 3) * 255),
  };
}

function relLuminance({ r, g, b }) {
  const lin = [r, g, b].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrastRatio(c1, c2) {
  const l1 = relLuminance(c1);
  const l2 = relLuminance(c2);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

export function extractCoverColorsAsync(imgSrc, fallbackHex = '#dc2626') {
  const key = `${imgSrc || ''}|${fallbackHex}`;
  if (_coverSwatchCache.has(key)) return Promise.resolve(_coverSwatchCache.get(key));

  const fallbackRgb = hexToRgb(fallbackHex);
  const fallbackResult = {
    dominant: fallbackRgb,
    vibrant: fallbackRgb,
    dominantHex: sanitizeHex(fallbackHex),
    vibrantHex: sanitizeHex(fallbackHex),
  };
  if (!imgSrc || typeof document === 'undefined') {
    _coverSwatchCache.set(key, fallbackResult);
    return Promise.resolve(fallbackResult);
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 24;
        canvas.height = 24;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          _coverSwatchCache.set(key, fallbackResult);
          resolve(fallbackResult);
          return;
        }
        ctx.drawImage(img, 0, 0, 24, 24);
        const data = ctx.getImageData(0, 0, 24, 24).data;
        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let count = 0;
        let bestVib = null;
        let bestScore = -1;

        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          if (a < 120) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const hsl = rgbToHsl(r, g, b);
          if (hsl.l > 0.08 && hsl.l < 0.92) {
            rSum += r;
            gSum += g;
            bSum += b;
            count++;
            const score = hsl.s * (1 - Math.abs(hsl.l - 0.52) * 1.4);
            if (score > bestScore) {
              bestScore = score;
              bestVib = { r, g, b };
            }
          }
        }
        const dom = count > 0 ? { r: rSum / count, g: gSum / count, b: bSum / count } : fallbackRgb;
        const vib = bestVib && bestScore > 0.16 ? bestVib : fallbackRgb;
        const res = {
          dominant: dom,
          vibrant: vib,
          dominantHex: rgbToHex(dom.r, dom.g, dom.b),
          vibrantHex: rgbToHex(vib.r, vib.g, vib.b),
        };
        _coverSwatchCache.set(key, res);
        resolve(res);
      } catch {
        _coverSwatchCache.set(key, fallbackResult);
        resolve(fallbackResult);
      }
    };
    img.onerror = () => {
      _coverSwatchCache.set(key, fallbackResult);
      resolve(fallbackResult);
    };
    img.src = imgSrc;
  });
}

export function computeLyricsPalette({
  textColorMode = 'auto',
  customColor = '#f5c518',
  bgMode = 'obsidian',
  trackColor = '#dc2626',
  coverInfo = null,
}) {
  const trackRgb = hexToRgb(trackColor || '#dc2626');
  const vibRgb = coverInfo?.vibrant || trackRgb;
  const domRgb = coverInfo?.dominant || trackRgb;

  // Estimate background surface RGB for contrast calculation
  const bgSample =
    bgMode === 'obsidian'
      ? { r: 6, g: 7, b: 10 }
      : bgMode === 'vinyl'
        ? { r: 14, g: 14, b: 18 }
        : bgMode === 'frosted'
          ? { r: 16, g: 19, b: 28 }
          : {
              r: Math.round(domRgb.r * 0.34 + 12),
              g: Math.round(domRgb.g * 0.34 + 12),
              b: Math.round(domRgb.b * 0.34 + 18),
            };

  let activeRgb;
  let accentRgb;

  if (textColorMode === 'custom') {
    activeRgb = hexToRgb(customColor);
    accentRgb = activeRgb;
    // Guarantee legibility even if user picks a dark custom color on a dark bg
    if (contrastRatio(activeRgb, bgSample) < 4.5) {
      const hsl = rgbToHsl(activeRgb.r, activeRgb.g, activeRgb.b);
      activeRgb = hslToRgb(hsl.h, Math.min(0.95, Math.max(0.45, hsl.s)), 0.78);
    }
  } else {
    // Auto smart contrast: pick luminous high-contrast tint harmonizing with cover + track
    const hslTrack = rgbToHsl(trackRgb.r, trackRgb.g, trackRgb.b);
    const hslVib = rgbToHsl(vibRgb.r, vibRgb.g, vibRgb.b);
    // Blend hue toward track/vibrant with rich saturation & crisp luminance
    const baseHue = hslVib.s > 0.25 ? hslVib.h : hslTrack.h;
    if (bgMode === 'obsidian' || bgMode === 'vinyl' || bgMode === 'frosted') {
      // Crisp warm/cool high-luminance tint on deep dark backgrounds
      accentRgb = hslToRgb(baseHue, Math.min(0.92, Math.max(0.62, hslVib.s + 0.15)), 0.72);
      activeRgb = hslToRgb(baseHue, Math.min(0.42, Math.max(0.18, hslVib.s * 0.45)), 0.94);
    } else {
      // On rich liquid/aurora/nebula backgrounds, crisp luminous pearl-white + complementary vibrant accent
      accentRgb = hslToRgb((baseHue + 28) % 360, 0.92, 0.76);
      activeRgb = { r: 255, g: 255, b: 255 };
    }
    if (contrastRatio(activeRgb, bgSample) < 7.0) {
      activeRgb = { r: 255, g: 255, b: 255 };
    }
    if (contrastRatio(accentRgb, bgSample) < 4.8) {
      const ah = rgbToHsl(accentRgb.r, accentRgb.g, accentRgb.b);
      accentRgb = hslToRgb(ah.h, Math.min(0.95, ah.s), 0.78);
    }
  }

  const activeHex = rgbToHex(activeRgb.r, activeRgb.g, activeRgb.b);
  const accentHex = rgbToHex(accentRgb.r, accentRgb.g, accentRgb.b);
  const orb1Hex = rgbToHex(
    Math.min(255, trackRgb.r * 1.15 + 18),
    Math.min(255, trackRgb.g * 1.15 + 12),
    Math.min(255, trackRgb.b * 1.15 + 18)
  );
  const orb2Hex = rgbToHex(vibRgb.r, vibRgb.g, vibRgb.b);
  const orb3Hsl = rgbToHsl(trackRgb.r, trackRgb.g, trackRgb.b);
  const orb3Rgb = hslToRgb((orb3Hsl.h + 52) % 360, Math.min(0.9, Math.max(0.55, orb3Hsl.s)), 0.48);
  const orb3Hex = rgbToHex(orb3Rgb.r, orb3Rgb.g, orb3Rgb.b);

  return {
    activeHex,
    accentHex,
    glowRgba: `rgba(${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}, 0.56)`,
    sungColor: activeHex,
    dimColor: 'rgba(255, 255, 255, 0.36)',
    pastColor: 'rgba(255, 255, 255, 0.58)',
    orb1Hex,
    orb2Hex,
    orb3Hex,
  };
}

// ============================================================================
// UI CUSTOMIZER MANAGER
// ============================================================================
export class UiCustomizerManager {
  constructor({ onOpenHudEditor, getDeviceStatus, onDevicePreferenceChange } = {}) {
    this.state = loadStudioState();
    this.listeners = new Set();
    this.activeStudioSubtab = 'lyrics'; // 'lyrics' | 'layout'
    this.onOpenHudEditor = typeof onOpenHudEditor === 'function' ? onOpenHudEditor : null;
    this.getDeviceStatus = typeof getDeviceStatus === 'function' ? getDeviceStatus : null;
    this.onDevicePreferenceChange =
      typeof onDevicePreferenceChange === 'function' ? onDevicePreferenceChange : null;
    this.applyAllToDom();
  }

  setOpenHudEditorHandler(fn) {
    this.onOpenHudEditor = typeof fn === 'function' ? fn : null;
  }

  applyExternalState(rawState) {
    if (!rawState || typeof rawState !== 'object') return;
    this.state = sanitizeStudioState(rawState);
    saveStudioState(this.state);
    this.applyAllToDom();
    this.renderCustomizerPane();
  }

  getState() {
    return this.state;
  }

  subscribe(fn) {
    if (typeof fn === 'function') this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit() {
    saveStudioState(this.state);
    this.applyAllToDom();
    for (const fn of this.listeners) {
      try {
        fn(this.state);
      } catch {}
    }
    this.renderCustomizerPane();
  }

  update(patch) {
    if (!patch || typeof patch !== 'object') return;
    this.state = sanitizeStudioState({
      ...this.state,
      ...patch,
      blocks: patch.blocks ? { ...this.state.blocks, ...patch.blocks } : this.state.blocks,
      lyrics: patch.lyrics ? { ...this.state.lyrics, ...patch.lyrics } : this.state.lyrics,
    });
    this._emit();
  }

  updateLyrics(patch) {
    this.update({ lyrics: { ...this.state.lyrics, ...patch } });
  }

  setTheme(themeId) {
    if (!UI_THEMES.some((t) => t.id === themeId)) return;
    this.update({ theme: themeId });
  }

  moveNavTab(tabId, delta) {
    const arr = [...this.state.navOrder];
    const idx = arr.indexOf(tabId);
    const nextIdx = idx + delta;
    if (idx < 0 || nextIdx < 0 || nextIdx >= arr.length) return;
    [arr[idx], arr[nextIdx]] = [arr[nextIdx], arr[idx]];
    this.update({ navOrder: arr });
  }

  _normalizeSideOrders(blocks, side) {
    const items = Object.entries(blocks)
      .filter(([, cfg]) => cfg.side === side)
      .sort((a, b) => a[1].order - b[1].order);
    items.forEach(([id], i) => {
      blocks[id] = { ...blocks[id], order: i };
    });
  }

  moveBlockOrder(blockId, delta) {
    const blocks = {};
    for (const [k, v] of Object.entries(this.state.blocks)) blocks[k] = { ...v };
    const target = blocks[blockId];
    if (!target) return;
    const sameSide = Object.entries(blocks)
      .filter(([, cfg]) => cfg.side === target.side)
      .sort((a, b) => a[1].order - b[1].order);
    const idx = sameSide.findIndex(([id]) => id === blockId);
    const swapIdx = idx + delta;
    if (idx < 0 || swapIdx < 0 || swapIdx >= sameSide.length) return;
    const otherId = sameSide[swapIdx][0];
    const tmp = blocks[blockId].order;
    blocks[blockId].order = blocks[otherId].order;
    blocks[otherId].order = tmp;
    this._normalizeSideOrders(blocks, target.side);
    this.update({ blocks });
  }

  swapBlockSide(blockId) {
    const blocks = {};
    for (const [k, v] of Object.entries(this.state.blocks)) blocks[k] = { ...v };
    const target = blocks[blockId];
    if (!target) return;
    const nextSide = target.side === 'left' ? 'right' : 'left';
    const maxOrder = Object.values(blocks)
      .filter((b) => b.side === nextSide)
      .reduce((m, b) => Math.max(m, b.order), -1);
    target.side = nextSide;
    target.order = maxOrder + 1;
    this._normalizeSideOrders(blocks, 'left');
    this._normalizeSideOrders(blocks, 'right');
    this.update({ blocks });
  }

  toggleBlockVisible(blockId) {
    const blocks = {};
    for (const [k, v] of Object.entries(this.state.blocks)) blocks[k] = { ...v };
    if (!blocks[blockId]) return;
    blocks[blockId].visible = !blocks[blockId].visible;
    const patch = { blocks };
    if (blockId === 'lyrics') {
      patch.lyrics = { ...this.state.lyrics, enabledInLobby: blocks[blockId].visible };
    }
    this.update(patch);
  }

  setLyricsEnabledInLobby(enabled) {
    const blocks = { ...this.state.blocks, lyrics: { ...this.state.blocks.lyrics, visible: !!enabled } };
    this.update({
      blocks,
      lyrics: { ...this.state.lyrics, enabledInLobby: !!enabled },
    });
  }

  setLyricsCollapsed(collapsed) {
    this.updateLyrics({ collapsed: !!collapsed });
  }

  resetLayoutOnly() {
    const def = createDefaultUiStudioState();
    this.update({
      theme: def.theme,
      density: def.density,
      panelOpacity: def.panelOpacity,
      radiusScale: def.radiusScale,
      navOrder: def.navOrder,
      blocks: def.blocks,
    });
  }

  resetLyricsOnly() {
    const def = createDefaultUiStudioState();
    this.update({
      blocks: { ...this.state.blocks, lyrics: { ...def.blocks.lyrics } },
      lyrics: def.lyrics,
    });
  }

  resetAll() {
    this.state = createDefaultUiStudioState();
    this._emit();
  }

  applyAllToDom() {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const body = document.body;
    const st = this.state;

    // 1. Theme, density, radius & panel opacity tokens
    root.setAttribute('data-ui-theme', st.theme);
    body?.setAttribute('data-ui-theme', st.theme);
    root.setAttribute('data-ui-density', st.density);
    root.setAttribute('data-ui-radius', st.radiusScale);
    root.style.setProperty('--ui-panel-alpha', String(st.panelOpacity));

    // 2. Top Navigation tab order
    const navSlider = document.querySelector('#lobby-top-nav .nav-slider');
    if (navSlider) {
      st.navOrder.forEach((tabId, idx) => {
        const btn = navSlider.querySelector(`[data-nav="${tabId}"]`);
        if (btn) {
          btn.style.order = String(idx);
        }
      });
    }

    // 3. Lobby Columns: move block DOM elements to chosen column + apply CSS order & visibility
    const leftPanel = document.getElementById('left-panel');
    const rightPanel = document.getElementById('right-panel');
    if (leftPanel && rightPanel) {
      for (const [blockId, cfg] of Object.entries(st.blocks)) {
        const nodes = document.querySelectorAll(`[data-lobby-block="${blockId}"]`);
        const targetParent = cfg.side === 'left' ? leftPanel : rightPanel;
        nodes.forEach((el) => {
          if (el.parentElement !== targetParent) {
            targetParent.appendChild(el);
          }
          el.style.order = String(cfg.order);
          const isLyrics = blockId === 'lyrics';
          const hiddenByUser = isLyrics ? !st.lyrics.enabledInLobby || st.lyrics.collapsed : !cfg.visible;
          el.classList.toggle('ui-block-hidden', hiddenByUser);
        });
      }
    }
  }

  setActiveStudioSubtab(tab) {
    this.activeStudioSubtab = tab === 'layout' ? 'layout' : 'lyrics';
    this.renderCustomizerPane();
  }

  renderCustomizerPane() {
    const host = document.getElementById('drawer-pane-customize');
    if (!host) return;
    const st = this.state;
    const lr = st.lyrics;
    const sub = this.activeStudioSubtab;

    const leftBlocks = Object.entries(st.blocks)
      .filter(([, b]) => b.side === 'left')
      .sort((a, b) => a[1].order - b[1].order);
    const rightBlocks = Object.entries(st.blocks)
      .filter(([, b]) => b.side === 'right')
      .sort((a, b) => a[1].order - b[1].order);

    const renderBlockRow = ([id, cfg], idx, arr) => {
      const meta = LOBBY_BLOCK_META[id];
      const isVis = id === 'lyrics' ? lr.enabledInLobby : cfg.visible;
      return `
        <div class="uic-block-row ${isVis ? '' : 'is-off'}">
          <div class="uic-block-info">
            <span class="uic-block-name">${meta.label}</span>
            <span class="uic-block-side">${cfg.side === 'left' ? 'Sinistra' : 'Destra'}</span>
          </div>
          <div class="uic-block-actions">
            <button type="button" class="uic-mini-btn" data-uic-act="block-up" data-id="${id}" ${idx === 0 ? 'disabled' : ''} title="Sposta su">↑</button>
            <button type="button" class="uic-mini-btn" data-uic-act="block-down" data-id="${id}" ${idx === arr.length - 1 ? 'disabled' : ''} title="Sposta giù">↓</button>
            <button type="button" class="uic-mini-btn" data-uic-act="block-swap" data-id="${id}" title="Sposta sull'altro lato">⇄</button>
            <button type="button" class="uic-mini-btn ${isVis ? 'is-on' : ''}" data-uic-act="block-vis" data-id="${id}" title="${isVis ? 'Nascondi blocco' : 'Mostra blocco'}">${isVis ? 'ON' : 'OFF'}</button>
          </div>
        </div>
      `;
    };

    const devStatus = this.getDeviceStatus
      ? this.getDeviceStatus()
      : { active: 'desktop', detectedMobile: false, pref: 'auto' };
    const isMobActive = devStatus.active === 'mobile';

    host.innerHTML = `
      <div class="uic-device-bar">
        <div class="uic-device-head">
          <span>${isMobActive ? '📱 Modalità Telefono (Touch)' : '🖥 Modalità PC (Tastiera & Mouse)'}</span>
          <span class="uic-meta">${devStatus.detectedMobile ? 'Rilevato: Telefono' : 'Rilevato: PC'}</span>
        </div>
        <div class="uic-seg-row" style="margin-top:6px;">
          <button type="button" class="uic-seg-btn ${devStatus.pref === 'auto' ? 'active' : ''}" data-uic-act="device-pref" data-val="auto">Auto</button>
          <button type="button" class="uic-seg-btn ${devStatus.pref === 'mobile' ? 'active' : ''}" data-uic-act="device-pref" data-val="mobile">📱 Telefono</button>
          <button type="button" class="uic-seg-btn ${devStatus.pref === 'desktop' ? 'active' : ''}" data-uic-act="device-pref" data-val="desktop">🖥 PC</button>
        </div>
      </div>
      <div style="margin-bottom:8px;">
        <button type="button" class="btn-primary" data-uic-act="open-hud-editor" style="width:100%;padding:9px 12px;font-size:0.78rem;letter-spacing:0.04em;">
          ${isMobActive ? '📱 Personalizza Tasti Touch &amp; HUD (Survival &amp; GP)' : '✦ Apri Editor HUD In-Game (Survival &amp; Calvanico GP)'}
        </button>
      </div>
      <div class="uic-subtabs" role="tablist">
        <button type="button" class="uic-subtab ${sub === 'lyrics' ? 'active' : ''}" data-uic-subtab="lyrics">Testi &amp; Spicetify</button>
        <button type="button" class="uic-subtab ${sub === 'layout' ? 'active' : ''}" data-uic-subtab="layout">Tema &amp; Layout Lobby</button>
      </div>

      ${
        sub === 'lyrics'
          ? `
        <div class="uic-scroll">
          <div class="uic-group">
            <div class="uic-group-head">
              <span>Quadrante Testi in Lobby</span>
              <span class="uic-meta">${st.blocks.lyrics.side === 'left' ? 'Lato Sinistro' : 'Lato Destro'}</span>
            </div>
            <div class="uic-toggle-grid">
              <button type="button" class="uic-chip-btn ${lr.enabledInLobby ? 'active' : ''}" data-uic-act="lyrics-enable">
                ${lr.enabledInLobby ? 'Visibile in Lobby' : 'Nascosto in Lobby'}
              </button>
              <button type="button" class="uic-chip-btn ${lr.collapsed ? 'active' : ''}" data-uic-act="lyrics-collapse" ${lr.enabledInLobby ? '' : 'disabled'}>
                ${lr.collapsed ? 'Barra Fluttuante' : 'Quadrante Esteso'}
              </button>
              <button type="button" class="uic-chip-btn" data-uic-act="block-swap" data-id="lyrics">
                Sposta a ${st.blocks.lyrics.side === 'left' ? 'Destra' : 'Sinistra'}
              </button>
            </div>
          </div>

          <div class="uic-group">
            <div class="uic-group-head">
              <span>Animazione Parola-per-Parola</span>
              <span class="uic-meta">${LYRICS_ANIMATIONS.find((a) => a.id === lr.animation)?.name || ''}</span>
            </div>
            <div class="uic-card-grid">
              ${LYRICS_ANIMATIONS.map(
                (anim) => `
                <button type="button" class="uic-opt-card ${lr.animation === anim.id ? 'active' : ''}" data-uic-act="lyrics-anim" data-val="${anim.id}">
                  <strong>${anim.name}</strong>
                  <small>${anim.desc}</small>
                </button>
              `
              ).join('')}
            </div>
          </div>

          <div class="uic-group">
            <div class="uic-group-head">
              <span>Sfondo Riquadro Testi</span>
              <span class="uic-meta">${LYRICS_BACKGROUNDS.find((b) => b.id === lr.background)?.name || ''}</span>
            </div>
            <div class="uic-bg-grid">
              ${LYRICS_BACKGROUNDS.map(
                (bg) => `
                <button type="button" class="uic-bg-card ${lr.background === bg.id ? 'active' : ''}" data-uic-act="lyrics-bg" data-val="${bg.id}">
                  <span class="uic-bg-swatch" style="background:${bg.preview};"></span>
                  <span class="uic-bg-text">
                    <strong>${bg.name}</strong>
                    <small>${bg.desc}</small>
                  </span>
                </button>
              `
              ).join('')}
            </div>
          </div>

          <div class="uic-group">
            <div class="uic-group-head">
              <span>Colore Testo Attivo</span>
              <span class="uic-meta">${lr.textColorMode === 'auto' ? 'Automatico (Contrasto)' : lr.customColor.toUpperCase()}</span>
            </div>
            <div class="uic-seg-row">
              <button type="button" class="uic-seg-btn ${lr.textColorMode === 'auto' ? 'active' : ''}" data-uic-act="lyrics-color-mode" data-val="auto">
                Automatico · Contrasto Ottimale
              </button>
              <button type="button" class="uic-seg-btn ${lr.textColorMode === 'custom' ? 'active' : ''}" data-uic-act="lyrics-color-mode" data-val="custom">
                Personalizzato
              </button>
            </div>
            <div class="uic-swatch-row">
              ${LYRICS_COLOR_SWATCHES.map(
                (sw) => `
                <button type="button" class="uic-color-dot ${lr.textColorMode === 'custom' && lr.customColor === sw.hex ? 'active' : ''}" style="--dot-c:${sw.hex};" data-uic-act="lyrics-color-hex" data-val="${sw.hex}" title="${sw.label}" aria-label="${sw.label}"></button>
              `
              ).join('')}
              <label class="uic-color-picker" title="Scegli un colore libero">
                <input type="color" id="uic-lyrics-color-input" value="${lr.customColor}" />
                <span>+</span>
              </label>
            </div>
          </div>

          <div class="uic-group">
            <div class="uic-group-head">
              <span>Tipografia Testo</span>
            </div>
            <div class="uic-two-col">
              <div>
                <div class="uic-sub-lbl">Dimensione</div>
                <div class="uic-seg-row">
                  <button type="button" class="uic-seg-btn ${lr.fontSize === 'sm' ? 'active' : ''}" data-uic-act="lyrics-size" data-val="sm">S</button>
                  <button type="button" class="uic-seg-btn ${lr.fontSize === 'md' ? 'active' : ''}" data-uic-act="lyrics-size" data-val="md">M</button>
                  <button type="button" class="uic-seg-btn ${lr.fontSize === 'lg' ? 'active' : ''}" data-uic-act="lyrics-size" data-val="lg">L</button>
                </div>
              </div>
              <div>
                <div class="uic-sub-lbl">Allineamento</div>
                <div class="uic-seg-row">
                  <button type="button" class="uic-seg-btn ${lr.align === 'left' ? 'active' : ''}" data-uic-act="lyrics-align" data-val="left">Sinistra</button>
                  <button type="button" class="uic-seg-btn ${lr.align === 'center' ? 'active' : ''}" data-uic-act="lyrics-align" data-val="center">Centro</button>
                </div>
              </div>
            </div>
          </div>

          <button type="button" class="btn-dark uic-reset-btn" data-uic-act="reset-lyrics">
            Ripristina Stile Testi Predefinito
          </button>
        </div>
      `
          : `
        <div class="uic-scroll">
          <div class="uic-group">
            <div class="uic-group-head">
              <span>Tema Grafico Globale</span>
              <span class="uic-meta">${UI_THEMES.find((t) => t.id === st.theme)?.name || ''}</span>
            </div>
            <div class="uic-theme-grid">
              ${UI_THEMES.map(
                (t) => `
                <button type="button" class="uic-theme-card ${st.theme === t.id ? 'active' : ''}" data-uic-act="theme" data-val="${t.id}">
                  <div class="uic-theme-swatches">
                    ${t.swatches.map((c) => `<i style="background:${c};"></i>`).join('')}
                  </div>
                  <strong>${t.name}</strong>
                  <small>${t.desc}</small>
                </button>
              `
              ).join('')}
            </div>
          </div>

          <div class="uic-group">
            <div class="uic-group-head">
              <span>Superfici &amp; Proporzioni</span>
            </div>
            <div class="uic-slider-row">
              <span>Opacità Pannelli</span>
              <input type="range" id="uic-opacity-slider" min="72" max="98" value="${Math.round(st.panelOpacity * 100)}" />
              <span class="mono-num uic-val-tag">${Math.round(st.panelOpacity * 100)}%</span>
            </div>
            <div class="uic-two-col" style="margin-top:8px;">
              <div>
                <div class="uic-sub-lbl">Densità</div>
                <div class="uic-seg-row">
                  <button type="button" class="uic-seg-btn ${st.density === 'comfortable' ? 'active' : ''}" data-uic-act="density" data-val="comfortable">Standard</button>
                  <button type="button" class="uic-seg-btn ${st.density === 'compact' ? 'active' : ''}" data-uic-act="density" data-val="compact">Compatta</button>
                </div>
              </div>
              <div>
                <div class="uic-sub-lbl">Angoli</div>
                <div class="uic-seg-row">
                  <button type="button" class="uic-seg-btn ${st.radiusScale === 'sharp' ? 'active' : ''}" data-uic-act="radius" data-val="sharp">Netti</button>
                  <button type="button" class="uic-seg-btn ${st.radiusScale === 'balanced' ? 'active' : ''}" data-uic-act="radius" data-val="balanced">Medi</button>
                  <button type="button" class="uic-seg-btn ${st.radiusScale === 'soft' ? 'active' : ''}" data-uic-act="radius" data-val="soft">Morbidi</button>
                </div>
              </div>
            </div>
          </div>

          <div class="uic-group">
            <div class="uic-group-head">
              <span>Ordine Barra Superiore</span>
              <span class="uic-meta">Sposta i tab ← →</span>
            </div>
            <div class="uic-nav-order-list">
              ${st.navOrder
                .map(
                  (id, idx) => `
                <div class="uic-nav-item">
                  <span>${NAV_TAB_META[id] || id}</span>
                  <div class="uic-block-actions">
                    <button type="button" class="uic-mini-btn" data-uic-act="nav-left" data-id="${id}" ${idx === 0 ? 'disabled' : ''} title="Sposta a sinistra">←</button>
                    <button type="button" class="uic-mini-btn" data-uic-act="nav-right" data-id="${id}" ${idx === st.navOrder.length - 1 ? 'disabled' : ''} title="Sposta a destra">→</button>
                  </div>
                </div>
              `
                )
                .join('')}
            </div>
          </div>

          <div class="uic-group">
            <div class="uic-group-head">
              <span>Colonna Sinistra</span>
              <span class="uic-meta">${leftBlocks.length} blocchi</span>
            </div>
            <div class="uic-blocks-list">
              ${leftBlocks.length ? leftBlocks.map(renderBlockRow).join('') : '<div class="uic-empty-col">Nessun blocco a sinistra</div>'}
            </div>
          </div>

          <div class="uic-group">
            <div class="uic-group-head">
              <span>Colonna Destra</span>
              <span class="uic-meta">${rightBlocks.length} blocchi</span>
            </div>
            <div class="uic-blocks-list">
              ${rightBlocks.length ? rightBlocks.map(renderBlockRow).join('') : '<div class="uic-empty-col">Nessun blocco a destra</div>'}
            </div>
          </div>

          <button type="button" class="btn-dark uic-reset-btn" data-uic-act="reset-layout">
            Ripristina Tema &amp; Layout Predefiniti
          </button>
        </div>
      `
      }
    `;

    // Bind delegated click & input handlers once cleanly
    if (!host._uicBound) {
      host._uicBound = true;
      host.addEventListener('click', (e) => {
        const subBtn = e.target.closest('[data-uic-subtab]');
        if (subBtn) {
          this.setActiveStudioSubtab(subBtn.getAttribute('data-uic-subtab'));
          return;
        }
        const btn = e.target.closest('[data-uic-act]');
        if (!btn || btn.disabled) return;
        const act = btn.getAttribute('data-uic-act');
        const val = btn.getAttribute('data-val');
        const id = btn.getAttribute('data-id');

        if (act === 'theme') this.setTheme(val);
        else if (act === 'density') this.update({ density: val });
        else if (act === 'radius') this.update({ radiusScale: val });
        else if (act === 'nav-left') this.moveNavTab(id, -1);
        else if (act === 'nav-right') this.moveNavTab(id, 1);
        else if (act === 'block-up') this.moveBlockOrder(id, -1);
        else if (act === 'block-down') this.moveBlockOrder(id, 1);
        else if (act === 'block-swap') this.swapBlockSide(id);
        else if (act === 'block-vis') this.toggleBlockVisible(id);
        else if (act === 'lyrics-enable') this.setLyricsEnabledInLobby(!this.state.lyrics.enabledInLobby);
        else if (act === 'lyrics-collapse') this.setLyricsCollapsed(!this.state.lyrics.collapsed);
        else if (act === 'lyrics-anim') this.updateLyrics({ animation: val });
        else if (act === 'lyrics-bg') this.updateLyrics({ background: val });
        else if (act === 'lyrics-color-mode') this.updateLyrics({ textColorMode: val });
        else if (act === 'lyrics-color-hex') this.updateLyrics({ textColorMode: 'custom', customColor: val });
        else if (act === 'lyrics-size') this.updateLyrics({ fontSize: val });
        else if (act === 'lyrics-align') this.updateLyrics({ align: val });
        else if (act === 'open-hud-editor') this.onOpenHudEditor?.();
        else if (act === 'device-pref') {
          this.onDevicePreferenceChange?.(val);
          this.renderCustomizerPane();
        }
        else if (act === 'reset-lyrics') this.resetLyricsOnly();
        else if (act === 'reset-layout') this.resetLayoutOnly();
      });

      host.addEventListener('input', (e) => {
        if (e.target?.id === 'uic-opacity-slider') {
          const v = Math.max(0.72, Math.min(0.98, Number(e.target.value) / 100));
          this.state.panelOpacity = v;
          document.documentElement.style.setProperty('--ui-panel-alpha', String(v));
          const tag = host.querySelector('.uic-val-tag');
          if (tag) tag.textContent = `${Math.round(v * 100)}%`;
          saveStudioState(this.state);
        } else if (e.target?.id === 'uic-lyrics-color-input') {
          const hex = sanitizeHex(e.target.value);
          this.updateLyrics({ textColorMode: 'custom', customColor: hex });
        }
      });

      host.addEventListener('change', (e) => {
        if (e.target?.id === 'uic-opacity-slider') {
          this._emit();
        }
      });
    }
  }
}
