// ============================================================================
// Five Nights at Calvanico — Device-Aware Interactive HUD & Touch Controls Editor
// Supports PC & Telefono layouts for both Five Nights Survival & Calvanico GP
// Persists locally + syncs to Firebase Cloud via onChange callback (<= 4096 B)
// ============================================================================

import {
  MOBILE_SURVIVAL_BTN_META,
  MOBILE_RACING_BTN_META,
  createDefaultMobileConfig,
  sanitizeMobileConfig,
  detectIsMobileDevice,
} from './mobile_controls.js';

const HUD_STORAGE_KEY = 'fnac_hud_layout_v1';

export const HUD_NODE_META = {
  survival: {
    bars: {
      selector: '#bars',
      label: 'Salute / Stamina / Batteria',
      previewHtml: '<div style="font-size:0.68rem;color:#ef4444;font-weight:800;">HP 100% · STAMINA · TORCIA</div>',
      x: 2,
      y: 78,
    },
    ammo: {
      selector: '#ammo-hud',
      label: 'Munizioni & Caricatore',
      previewHtml: '<div style="font-size:0.78rem;font-weight:900;color:#f5c518;">12 / 48 <span style="font-size:0.62rem;color:#94a3b8;">COLPI</span></div>',
      x: 76,
      y: 74,
    },
    hotbar: {
      selector: '#bottom-hud-center',
      label: 'Hotbar Armi & Abilità',
      previewHtml: '<div style="font-size:0.68rem;color:#cbd5e1;">[1] ARMA 1 · [2] ARMA 2 · [3] UTIL · [4] ITEM</div>',
      x: 28,
      y: 86,
    },
    objectives: {
      selector: '#objectives',
      label: 'Obiettivi Fuga & Squadra',
      previewHtml: '<div style="font-size:0.68rem;color:#fde047;">OBIETTIVI NOTTE · 02:14 · SQUADRA</div>',
      x: 2,
      y: 6,
    },
    minimap: {
      selector: '#minimap-wrap',
      label: 'Minimappa Tattica',
      previewHtml: '<div style="font-size:0.68rem;color:#38bdf8;">MINIMAPPA · [M] CCTV</div>',
      x: 78,
      y: 6,
    },
  },
  racing: {
    speedo: {
      selector: '.race-bottom-right',
      label: 'Tachimetro, RPM & Nitro',
      previewHtml: '<div style="font-size:0.86rem;font-weight:900;color:#ffffff;">284 <span style="font-size:0.62rem;color:#38bdf8;">KM/H · NITRO</span></div>',
      x: 74,
      y: 72,
    },
    pos: {
      selector: '.race-top-left',
      label: 'Posizione, Giri & Tempo',
      previewHtml: '<div style="font-size:0.78rem;font-weight:900;color:#facc15;">1° / 6 · GIRO 2/3 · 01:12.4</div>',
      x: 2,
      y: 5,
    },
    items: {
      selector: '.race-top-center',
      label: 'Slot Oggetti Gara',
      previewHtml: '<div style="font-size:0.68rem;color:#fde047;">[ATTIVO] TOMBINO · [2°] NITRO</div>',
      x: 38,
      y: 5,
    },
    minimap: {
      selector: '.race-top-right',
      label: 'Minimappa Circuito & Tasti',
      previewHtml: '<div style="font-size:0.68rem;color:#38bdf8;">CIRCUITO GP · [C] CAM · [R] PISTA</div>',
      x: 78,
      y: 5,
    },
  },
};

export const SURVIVAL_TOOL_META = [
  { key: 'fpsPing', label: 'Contatore FPS & Ping live' },
  { key: 'compass', label: 'Bussola Direzionale (N/E/S/O)' },
  { key: 'timer', label: 'Cronometro Turno Compatto' },
  { key: 'exactHpPct', label: 'Badge Salute Esatta (%)' },
  { key: 'ammoReserve', label: 'Riepilogo Munizioni Totali' },
  { key: 'miniRadio', label: 'Mini Banner Radio / Spotify' },
];

export const RACING_TOOL_META = [
  { key: 'fpsPing', label: 'Contatore FPS & Ping live' },
  { key: 'timer', label: 'Cronometro Gara Compatto' },
  { key: 'rpmGforce', label: 'Telemetria RPM & Spinta G' },
  { key: 'miniRadio', label: 'Mini Banner Radio / Spotify' },
];

export function createDefaultHudConfig() {
  const survivalNodes = {};
  for (const [key, m] of Object.entries(HUD_NODE_META.survival)) {
    survivalNodes[key] = { x: m.x, y: m.y, scale: 1, visible: true, moved: false };
  }
  const racingNodes = {};
  for (const [key, m] of Object.entries(HUD_NODE_META.racing)) {
    racingNodes[key] = { x: m.x, y: m.y, scale: 1, visible: true, moved: false };
  }
  return {
    survival: {
      nodes: survivalNodes,
      hpStyle: 'both', // 'bar' | 'percent' | 'both'
      tools: {
        fpsPing: false,
        compass: false,
        timer: false,
        exactHpPct: false,
        ammoReserve: false,
        miniRadio: false,
      },
    },
    racing: {
      nodes: racingNodes,
      tools: {
        fpsPing: false,
        timer: false,
        rpmGforce: false,
        miniRadio: false,
      },
    },
    // Compact mobile Fortnite-style touch buttons + device control preferences
    m: createDefaultMobileConfig(),
  };
}

export const DEFAULT_HUD_CONFIG = createDefaultHudConfig();

function clampNum(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n * 100) / 100));
}

export function sanitizeHudConfig(raw) {
  const def = createDefaultHudConfig();
  if (!raw || typeof raw !== 'object') return def;

  for (const mode of ['survival', 'racing']) {
    const srcMode = raw[mode] && typeof raw[mode] === 'object' ? raw[mode] : {};
    const srcNodes = srcMode.nodes && typeof srcMode.nodes === 'object' ? srcMode.nodes : {};
    for (const key of Object.keys(def[mode].nodes)) {
      const nDef = def[mode].nodes[key];
      const s = srcNodes[key] && typeof srcNodes[key] === 'object' ? srcNodes[key] : {};
      def[mode].nodes[key] = {
        x: clampNum(s.x, 0, 88, nDef.x),
        y: clampNum(s.y, 0, 88, nDef.y),
        scale: clampNum(s.scale, 0.65, 1.45, 1),
        visible: typeof s.visible === 'boolean' ? s.visible : true,
        moved: typeof s.moved === 'boolean' ? s.moved : false,
      };
    }
    const srcTools = srcMode.tools && typeof srcMode.tools === 'object' ? srcMode.tools : {};
    for (const tk of Object.keys(def[mode].tools)) {
      if (typeof srcTools[tk] === 'boolean') def[mode].tools[tk] = srcTools[tk];
    }
    if (mode === 'survival') {
      def.survival.hpStyle = ['bar', 'percent', 'both'].includes(srcMode.hpStyle)
        ? srcMode.hpStyle
        : 'both';
    }
  }

  def.m = sanitizeMobileConfig(raw.m);
  return def;
}

function loadHudConfig() {
  try {
    const raw = localStorage.getItem(HUD_STORAGE_KEY);
    if (!raw) return createDefaultHudConfig();
    return sanitizeHudConfig(JSON.parse(raw));
  } catch {
    return createDefaultHudConfig();
  }
}

function saveHudConfig(cfg) {
  try {
    localStorage.setItem(HUD_STORAGE_KEY, JSON.stringify(cfg));
  } catch {}
}

function yawToCompass(yawRad) {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  const deg = (((-yawRad * 180) / Math.PI) % 360 + 360) % 360;
  const idx = Math.round(deg / 45) % 8;
  return `${dirs[idx]} ${String(Math.round(deg)).padStart(3, '0')}°`;
}

function formatSec(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export class HudEditorManager {
  constructor({ onChange, onMobileConfigChange, getIsMobileActive } = {}) {
    this.onChange = typeof onChange === 'function' ? onChange : null;
    this.onMobileConfigChange = typeof onMobileConfigChange === 'function' ? onMobileConfigChange : null;
    this.getIsMobileActive =
      typeof getIsMobileActive === 'function' ? getIsMobileActive : () => detectIsMobileDevice();
    this.config = loadHudConfig();
    this.isOpen = false;
    this.activeTab = 'survival'; // 'survival' | 'racing'
    this.activeDevice = this.getIsMobileActive() ? 'mobile' : 'desktop'; // 'desktop' | 'mobile'
    this.selectedKey = this.activeDevice === 'mobile' ? 'fire' : 'bars';
    this.activeLiveMode = 'lobby'; // 'lobby' | 'game' | 'racing'
    this._lastToolsUpdateMs = 0;
    this._dragState = null;

    this._ensureToolsStrip();
    this._ensureOverlay();
    this.applyToLiveDOM('lobby');
  }

  getState() {
    return this.config;
  }

  getMobileConfig() {
    return this.config.m;
  }

  setMobileDevicePreference(mode, notifyCloud = true) {
    const valid = ['auto', 'mobile', 'desktop'].includes(mode) ? mode : 'auto';
    if (!this.config.m) this.config.m = createDefaultMobileConfig();
    this.config.m.dm = valid;
    this._commit(notifyCloud);
    if (this.isOpen) this._renderEditor();
  }

  applyState(rawCfg, persist = true) {
    this.config = sanitizeHudConfig(rawCfg);
    if (persist) saveHudConfig(this.config);
    this.applyToLiveDOM(this.activeLiveMode);
    this.onMobileConfigChange?.(this.config.m);
    if (this.isOpen) this._renderEditor();
  }

  _commit(notifyCloud = true) {
    saveHudConfig(this.config);
    this.applyToLiveDOM(this.activeLiveMode);
    this.onMobileConfigChange?.(this.config.m);
    if (notifyCloud && this.onChange) {
      try {
        this.onChange(this.config);
      } catch {}
    }
  }

  _getMobileModeKey() {
    return this.activeTab === 'racing' ? 'r' : 's';
  }

  _getMobileMetaMap() {
    return this.activeTab === 'racing' ? MOBILE_RACING_BTN_META : MOBILE_SURVIVAL_BTN_META;
  }

  _ensureValidSelection() {
    if (this.activeDevice === 'mobile') {
      const keys = Object.keys(this._getMobileMetaMap());
      if (!keys.includes(this.selectedKey)) this.selectedKey = keys[0];
    } else {
      const keys = Object.keys(HUD_NODE_META[this.activeTab]);
      if (!keys.includes(this.selectedKey)) this.selectedKey = keys[0];
    }
  }

  _ensureToolsStrip() {
    if (typeof document === 'undefined') return;
    let strip = document.getElementById('hud-extra-tools-strip');
    if (!strip) {
      strip = document.createElement('div');
      strip.id = 'hud-extra-tools-strip';
      strip.setAttribute('aria-live', 'off');
      document.body.appendChild(strip);
    }
    this.toolsStripEl = strip;
  }

  _ensureOverlay() {
    if (typeof document === 'undefined') return;
    let el = document.getElementById('hud-editor-overlay');
    if (!el) {
      el = document.createElement('div');
      el.id = 'hud-editor-overlay';
      el.className = 'hude-overlay';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-label', 'Editor Layout HUD & Controlli Touch');
      el.innerHTML = `
        <div class="hude-topbar">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <strong style="font-family:var(--font-display);font-size:0.96rem;letter-spacing:1.1px;color:#f5c518;">✦ EDITOR HUD &amp; CONTROLLI</strong>
            <div class="hude-tabs" role="tablist" aria-label="Dispositivo">
              <button type="button" class="hude-tab" data-hude-device="desktop">🖥 PC</button>
              <button type="button" class="hude-tab" data-hude-device="mobile">📱 Telefono</button>
            </div>
            <div class="hude-tabs" role="tablist" aria-label="Modalità">
              <button type="button" class="hude-tab is-active" data-hude-tab="survival">Five Nights</button>
              <button type="button" class="hude-tab" data-hude-tab="racing">Calvanico GP</button>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span id="hude-detected-badge" class="hude-detected-badge"></span>
            <button type="button" class="btn-dark" id="hude-reset-btn" style="padding:7px 11px;font-size:0.75rem;">↻ Ripristina</button>
            <button type="button" class="btn-green" id="hude-save-btn" style="padding:7px 14px;font-size:0.78rem;">✓ Salva &amp; Chiudi</button>
          </div>
        </div>
        <div class="hude-body">
          <div class="hude-stage-wrap" id="hude-stage"></div>
          <aside class="hude-side" id="hude-side"></aside>
        </div>
      `;
      document.body.appendChild(el);
    }
    this.overlayEl = el;
    this.stageEl = el.querySelector('#hude-stage');
    this.sideEl = el.querySelector('#hude-side');

    if (!el._hudeBound) {
      el._hudeBound = true;
      el.addEventListener('click', (e) => {
        const devBtn = e.target.closest('[data-hude-device]');
        if (devBtn) {
          this.activeDevice = devBtn.getAttribute('data-hude-device') === 'mobile' ? 'mobile' : 'desktop';
          this._ensureValidSelection();
          this._renderEditor();
          return;
        }
        const tabBtn = e.target.closest('[data-hude-tab]');
        if (tabBtn) {
          this.activeTab = tabBtn.getAttribute('data-hude-tab') === 'racing' ? 'racing' : 'survival';
          this._ensureValidSelection();
          this._renderEditor();
          return;
        }
        const dmBtn = e.target.closest('[data-hude-dm]');
        if (dmBtn) {
          this.setMobileDevicePreference(dmBtn.getAttribute('data-hude-dm'), true);
          return;
        }
        if (e.target.closest('#hude-save-btn')) {
          this._commit(true);
          this.close();
          return;
        }
        if (e.target.closest('#hude-reset-btn')) {
          const def = createDefaultHudConfig();
          if (this.activeDevice === 'mobile') {
            const mk = this._getMobileModeKey();
            this.config.m[mk] = def.m[mk];
          } else {
            this.config[this.activeTab] = def[this.activeTab];
          }
          this._commit(true);
          this._renderEditor();
          return;
        }
        const hpBtn = e.target.closest('[data-hude-hp]');
        if (hpBtn) {
          this.config.survival.hpStyle = hpBtn.getAttribute('data-hude-hp');
          this._commit(true);
          this._renderEditor();
          return;
        }
        const resetNodeBtn = e.target.closest('#hude-reset-node-btn');
        if (resetNodeBtn) {
          const def = createDefaultHudConfig();
          if (this.activeDevice === 'mobile') {
            const mk = this._getMobileModeKey();
            if (def.m[mk][this.selectedKey]) {
              this.config.m[mk][this.selectedKey] = [...def.m[mk][this.selectedKey]];
              this._commit(true);
              this._renderEditor();
            }
          } else if (def[this.activeTab].nodes[this.selectedKey]) {
            this.config[this.activeTab].nodes[this.selectedKey] = {
              ...def[this.activeTab].nodes[this.selectedKey],
            };
            this._commit(true);
            this._renderEditor();
          }
        }
      });

      el.addEventListener('input', (e) => {
        if (e.target?.id === 'hude-scale-slider') {
          const nextScale = clampNum(Number(e.target.value) / 100, 0.65, 1.5, 1);
          const lbl = el.querySelector('#hude-scale-val');
          if (lbl) lbl.textContent = `${Math.round(nextScale * 100)}%`;
          if (this.activeDevice === 'mobile') {
            const mk = this._getMobileModeKey();
            const tuple = this.config.m[mk]?.[this.selectedKey];
            if (!tuple) return;
            tuple[2] = nextScale;
            const domNode = this.stageEl?.querySelector(`[data-hude-node="${this.selectedKey}"]`);
            if (domNode) domNode.style.transform = `scale(${nextScale})`;
            this._commit(false);
          } else {
            const node = this.config[this.activeTab]?.nodes?.[this.selectedKey];
            if (!node) return;
            node.scale = clampNum(nextScale, 0.65, 1.45, 1);
            const domNode = this.stageEl?.querySelector(`[data-hude-node="${this.selectedKey}"]`);
            if (domNode) domNode.style.transform = `scale(${node.scale})`;
            this._commit(false);
          }
        } else if (e.target?.id === 'hude-mc-opacity') {
          this.config.m.op = clampNum(Number(e.target.value) / 100, 0.35, 1.0, 0.86);
          const lbl = el.querySelector('#hude-mc-opacity-val');
          if (lbl) lbl.textContent = `${Math.round(this.config.m.op * 100)}%`;
          this.stageEl?.style.setProperty('--hude-mc-op', String(this.config.m.op));
          this._commit(false);
        } else if (e.target?.id === 'hude-mc-sens') {
          this.config.m.sens = clampNum(Number(e.target.value) / 100, 0.45, 2.2, 1.0);
          const lbl = el.querySelector('#hude-mc-sens-val');
          if (lbl) lbl.textContent = `${this.config.m.sens.toFixed(2)}x`;
          this._commit(false);
        }
      });

      el.addEventListener('change', (e) => {
        if (
          e.target?.id === 'hude-scale-slider' ||
          e.target?.id === 'hude-mc-opacity' ||
          e.target?.id === 'hude-mc-sens'
        ) {
          this._commit(true);
          return;
        }
        if (e.target?.id === 'hude-vis-chk') {
          if (this.activeDevice === 'mobile') {
            const mk = this._getMobileModeKey();
            const tuple = this.config.m[mk]?.[this.selectedKey];
            if (!tuple) return;
            tuple[3] = e.target.checked ? 1 : 0;
            this._commit(true);
            this._renderEditor();
          } else {
            const node = this.config[this.activeTab]?.nodes?.[this.selectedKey];
            if (!node) return;
            node.visible = !!e.target.checked;
            this._commit(true);
            this._renderEditor();
          }
          return;
        }
        if (e.target?.id === 'hude-mc-autosprint') {
          this.config.m.as = e.target.checked ? 1 : 0;
          this._commit(true);
          return;
        }
        if (e.target?.id === 'hude-mc-autogas') {
          this.config.m.ag = e.target.checked ? 1 : 0;
          this._commit(true);
          return;
        }
        const toolKey = e.target?.getAttribute?.('data-hude-tool');
        if (toolKey && this.config[this.activeTab]?.tools) {
          this.config[this.activeTab].tools[toolKey] = !!e.target.checked;
          this._commit(true);
          this._renderStagePreview();
        }
      });

      // Touch & Mouse Pointer drag-and-drop on preview stage
      this.stageEl.addEventListener('pointerdown', (e) => {
        const nodeEl = e.target.closest('[data-hude-node]');
        if (!nodeEl) return;
        e.preventDefault();
        const key = nodeEl.getAttribute('data-hude-node');
        if (!key) return;
        this.selectedKey = key;
        this._renderSidePanel();
        this.stageEl.querySelectorAll('.hude-node').forEach((n) => {
          n.classList.toggle('is-selected', n.getAttribute('data-hude-node') === key);
        });

        const rect = this.stageEl.getBoundingClientRect();
        let origX = 0;
        let origY = 0;
        if (this.activeDevice === 'mobile') {
          const tuple = this.config.m[this._getMobileModeKey()]?.[key];
          if (!tuple) return;
          origX = tuple[0];
          origY = tuple[1];
        } else {
          const nodeCfg = this.config[this.activeTab]?.nodes?.[key];
          if (!nodeCfg) return;
          origX = nodeCfg.x;
          origY = nodeCfg.y;
        }

        this._dragState = {
          key,
          device: this.activeDevice,
          pointerId: e.pointerId,
          startClientX: e.clientX,
          startClientY: e.clientY,
          origX,
          origY,
          stageW: Math.max(1, rect.width),
          stageH: Math.max(1, rect.height),
          nodeEl,
          movedEnough: false,
        };
        try {
          nodeEl.setPointerCapture(e.pointerId);
        } catch {}
        nodeEl.style.cursor = 'grabbing';
      });

      this.stageEl.addEventListener('pointermove', (e) => {
        const d = this._dragState;
        if (!d || e.pointerId !== d.pointerId) return;
        e.preventDefault();
        const dxPx = e.clientX - d.startClientX;
        const dyPx = e.clientY - d.startClientY;
        if (Math.abs(dxPx) > 3 || Math.abs(dyPx) > 3) d.movedEnough = true;
        if (!d.movedEnough) return;

        const nx = clampNum(d.origX + (dxPx / d.stageW) * 100, 0, 88, d.origX);
        const ny = clampNum(d.origY + (dyPx / d.stageH) * 100, 0, 88, d.origY);
        if (d.device === 'mobile') {
          const tuple = this.config.m[this._getMobileModeKey()]?.[d.key];
          if (tuple) {
            tuple[0] = nx;
            tuple[1] = ny;
          }
        } else {
          const nodeCfg = this.config[this.activeTab].nodes[d.key];
          nodeCfg.x = nx;
          nodeCfg.y = ny;
          nodeCfg.moved = true;
        }
        d.nodeEl.style.left = `${nx}%`;
        d.nodeEl.style.top = `${ny}%`;
      });

      const finishDrag = (e) => {
        const d = this._dragState;
        if (!d || (e.pointerId !== undefined && e.pointerId !== d.pointerId)) return;
        d.nodeEl.style.cursor = 'grab';
        const didMove = d.movedEnough;
        this._dragState = null;
        if (didMove) {
          this._commit(true);
          this._renderSidePanel();
        }
      };
      this.stageEl.addEventListener('pointerup', finishDrag);
      this.stageEl.addEventListener('pointercancel', finishDrag);
    }
  }

  open(initialMode = 'survival', preferredDevice = null) {
    this.activeTab = initialMode === 'racing' ? 'racing' : 'survival';
    this.activeDevice =
      preferredDevice === 'mobile' || preferredDevice === 'desktop'
        ? preferredDevice
        : this.getIsMobileActive()
          ? 'mobile'
          : 'desktop';
    this._ensureValidSelection();
    this.isOpen = true;
    this.overlayEl?.classList.add('is-open');
    if (typeof document !== 'undefined') document.body.classList.add('hud-editor-open');
    this._renderEditor();
  }

  close() {
    this.isOpen = false;
    this._dragState = null;
    this.overlayEl?.classList.remove('is-open');
    if (typeof document !== 'undefined') document.body.classList.remove('hud-editor-open');
  }

  handleEscape() {
    if (!this.isOpen) return false;
    this._commit(true);
    this.close();
    return true;
  }

  _renderEditor() {
    if (!this.overlayEl) return;
    this.overlayEl.querySelectorAll('[data-hude-tab]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-hude-tab') === this.activeTab);
    });
    this.overlayEl.querySelectorAll('[data-hude-device]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-hude-device') === this.activeDevice);
    });
    const badge = this.overlayEl.querySelector('#hude-detected-badge');
    if (badge) {
      const isMob = this.getIsMobileActive();
      badge.textContent = isMob ? '📱 Modalità Attiva: Telefono' : '🖥 Modalità Attiva: PC';
    }
    this._renderStagePreview();
    this._renderSidePanel();
  }

  _renderStagePreview() {
    if (!this.stageEl) return;
    const mode = this.activeTab;
    this.stageEl.classList.toggle('is-mobile-stage', this.activeDevice === 'mobile');
    this.stageEl.style.setProperty('--hude-mc-op', String(this.config.m?.op ?? 0.86));

    if (this.activeDevice === 'mobile') {
      const metaMap = this._getMobileMetaMap();
      const cfgMap = this.config.m[this._getMobileModeKey()];

      const nodesHtml = Object.entries(metaMap)
        .map(([key, meta]) => {
          const [x, y, s, v] = cfgMap[key] || [meta.x, meta.y, meta.s, meta.v];
          const isSel = key === this.selectedKey;
          const isJoy = meta.kind === 'joystick';
          return `
            <div
              class="hude-node hude-mc-node hude-mc-kind-${meta.kind} ${isJoy ? 'hude-mc-joy' : ''} ${isSel ? 'is-selected' : ''} ${v ? '' : 'is-hidden'}"
              data-hude-node="${key}"
              style="left:${x}%;top:${y}%;transform:scale(${s});"
              title="${meta.label}"
            >
              <span class="hude-mc-short">${meta.short}</span>
            </div>
          `;
        })
        .join('');

      this.stageEl.innerHTML = `
        <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;opacity:0.2;font-family:var(--font-display);font-size:1.1rem;letter-spacing:0.16em;text-align:center;padding:16px;">
          ${mode === 'survival' ? 'TOUCH LAYOUT · FIVE NIGHTS MOBILE' : 'TOUCH LAYOUT · CALVANICO GP MOBILE'}
        </div>
        ${nodesHtml}
        <div style="position:absolute;bottom:10px;left:14px;font-size:0.68rem;color:rgba(203,213,225,0.72);pointer-events:none;">
          Trascina i tasti touch stile Fortnite · Tocca un tasto per scala e visibilità
        </div>
      `;
      return;
    }

    const metaMap = HUD_NODE_META[mode];
    const preset = this.config[mode];

    const activeTools = [];
    if (preset.tools.fpsPing) activeTools.push('60 FPS · 28ms');
    if (mode === 'survival' && preset.tools.compass) activeTools.push('🧭 N 004°');
    if (preset.tools.timer) activeTools.push('⏱ 02:14');
    if (mode === 'survival' && preset.tools.exactHpPct) activeTools.push('❤ 100%');
    if (mode === 'survival' && preset.tools.ammoReserve) activeTools.push('🔫 12/48');
    if (mode === 'racing' && preset.tools.rpmGforce) activeTools.push('⚙ 8400 RPM · 1.4G');
    if (preset.tools.miniRadio) activeTools.push('♫ Radio Live');

    const toolsPreview = activeTools.length
      ? `<div style="position:absolute;top:12px;left:50%;transform:translateX(-50%);display:flex;gap:6px;flex-wrap:wrap;pointer-events:none;z-index:4;">${activeTools
          .map((t) => `<span class="hud-tool-chip">${t}</span>`)
          .join('')}</div>`
      : '';

    const nodesHtml = Object.entries(metaMap)
      .map(([key, meta]) => {
        const cfg = preset.nodes[key];
        const isSel = key === this.selectedKey;
        return `
          <div
            class="hude-node ${isSel ? 'is-selected' : ''} ${cfg.visible ? '' : 'is-hidden'}"
            data-hude-node="${key}"
            style="left:${cfg.x}%;top:${cfg.y}%;transform:scale(${cfg.scale});"
          >
            <div style="font-size:0.62rem;color:#94a3b8;letter-spacing:0.06em;text-transform:uppercase;margin-bottom:3px;">${meta.label}</div>
            ${meta.previewHtml}
          </div>
        `;
      })
      .join('');

    this.stageEl.innerHTML = `
      <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;opacity:0.22;font-family:var(--font-display);font-size:1.35rem;letter-spacing:0.2em;">
        ${mode === 'survival' ? 'ANTEPRIMA LIVE · FIVE NIGHTS SURVIVAL' : 'ANTEPRIMA LIVE · CALVANICO GP'}
      </div>
      ${toolsPreview}
      ${nodesHtml}
      <div style="position:absolute;bottom:10px;left:14px;font-size:0.68rem;color:rgba(203,213,225,0.68);pointer-events:none;">
        Trascina i blocchi · Seleziona un blocco per scala e visibilità
      </div>
    `;
  }

  _renderSidePanel() {
    if (!this.sideEl) return;
    const mode = this.activeTab;

    if (this.activeDevice === 'mobile') {
      const mk = this._getMobileModeKey();
      const meta = this._getMobileMetaMap()[this.selectedKey];
      const tuple = this.config.m[mk][this.selectedKey] || [10, 50, 1, 1];
      const [x, y, s, v] = tuple;
      const dm = this.config.m.dm || 'auto';

      this.sideEl.innerHTML = `
        <div class="hude-sec-title">Rilevamento Dispositivo</div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;">
          ${[
            ['auto', 'Auto'],
            ['mobile', '📱 Telefono'],
            ['desktop', '🖥 PC'],
          ]
            .map(
              ([id, lbl]) => `
            <button type="button" class="btn-dark" data-hude-dm="${id}" style="padding:6px 4px;font-size:0.7rem;${
              dm === id ? 'border-color:#f5c518;color:#fde047;background:rgba(245,197,24,0.16);' : ''
            }">${lbl}</button>
          `
            )
            .join('')}
        </div>

        <div class="hude-sec-title">Tasto Touch Selezionato</div>
        <div style="padding:10px;border-radius:10px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);display:flex;flex-direction:column;gap:8px;">
          <strong style="font-size:0.84rem;color:#ffffff;">${meta?.label || ''}</strong>
          <div style="font-family:var(--font-mono);font-size:0.68rem;color:#94a3b8;">
            Posizione: X ${Math.round(x)}% · Y ${Math.round(y)}%
          </div>
          <div class="hude-row">
            <span>Dimensione (<span id="hude-scale-val">${Math.round(s * 100)}%</span>)</span>
            <input type="range" id="hude-scale-slider" min="65" max="150" value="${Math.round(s * 100)}" style="width:126px;" />
          </div>
          <label class="hude-row" style="cursor:pointer;">
            <span>Visibile su schermo</span>
            <input type="checkbox" id="hude-vis-chk" ${v ? 'checked' : ''} />
          </label>
          <button type="button" class="btn-dark" id="hude-reset-node-btn" style="padding:5px 8px;font-size:0.72rem;">Ripristina questo tasto</button>
        </div>

        <div class="hude-sec-title">Impostazioni Touch Mobile</div>
        <div style="padding:10px;border-radius:10px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);display:flex;flex-direction:column;gap:9px;">
          <div class="hude-row">
            <span>Opacità (<span id="hude-mc-opacity-val">${Math.round(this.config.m.op * 100)}%</span>)</span>
            <input type="range" id="hude-mc-opacity" min="35" max="100" value="${Math.round(this.config.m.op * 100)}" style="width:120px;" />
          </div>
          <div class="hude-row">
            <span>Sensibilità Visuale (<span id="hude-mc-sens-val">${this.config.m.sens.toFixed(2)}x</span>)</span>
            <input type="range" id="hude-mc-sens" min="45" max="220" value="${Math.round(this.config.m.sens * 100)}" style="width:110px;" />
          </div>
          <label class="hude-row" style="cursor:pointer;">
            <span>Auto-Corsa bordo Joystick</span>
            <input type="checkbox" id="hude-mc-autosprint" ${this.config.m.as ? 'checked' : ''} />
          </label>
          <label class="hude-row" style="cursor:pointer;">
            <span>Accelerazione Auto in GP</span>
            <input type="checkbox" id="hude-mc-autogas" ${this.config.m.ag ? 'checked' : ''} />
          </label>
        </div>
      `;
      return;
    }

    const preset = this.config[mode];
    const meta = HUD_NODE_META[mode][this.selectedKey];
    const nodeCfg = preset.nodes[this.selectedKey];
    const toolsMeta = mode === 'survival' ? SURVIVAL_TOOL_META : RACING_TOOL_META;

    const hpStyleHtml =
      mode === 'survival'
        ? `
        <div class="hude-sec-title">Stile Visualizzazione Vita</div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;">
          ${[
            ['bar', 'Solo Barra'],
            ['percent', 'Solo %'],
            ['both', 'Barra + %'],
          ]
            .map(
              ([id, lbl]) => `
            <button type="button" class="btn-dark" data-hude-hp="${id}" style="padding:6px 4px;font-size:0.7rem;${
              preset.hpStyle === id ? 'border-color:#f5c518;color:#fde047;background:rgba(245,197,24,0.16);' : ''
            }">${lbl}</button>
          `
            )
            .join('')}
        </div>
      `
        : '';

    this.sideEl.innerHTML = `
      <div class="hude-sec-title">Elemento Selezionato (PC)</div>
      <div style="padding:10px;border-radius:10px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);display:flex;flex-direction:column;gap:8px;">
        <strong style="font-size:0.84rem;color:#ffffff;">${meta?.label || ''}</strong>
        <div style="font-family:var(--font-mono);font-size:0.68rem;color:#94a3b8;">
          Posizione: X ${Math.round(nodeCfg.x)}% · Y ${Math.round(nodeCfg.y)}% ${nodeCfg.moved ? '(Personalizzata)' : '(Default)'}
        </div>
        <div class="hude-row">
          <span>Scala (<span id="hude-scale-val">${Math.round(nodeCfg.scale * 100)}%</span>)</span>
          <input type="range" id="hude-scale-slider" min="65" max="145" value="${Math.round(nodeCfg.scale * 100)}" style="width:130px;" />
        </div>
        <label class="hude-row" style="cursor:pointer;">
          <span>Visibile in partita</span>
          <input type="checkbox" id="hude-vis-chk" ${nodeCfg.visible ? 'checked' : ''} />
        </label>
        <button type="button" class="btn-dark" id="hude-reset-node-btn" style="padding:5px 8px;font-size:0.72rem;">Ripristina posizione blocco</button>
      </div>

      ${hpStyleHtml}

      <div class="hude-sec-title">Strumenti Tattici Extra</div>
      <div style="display:flex;flex-direction:column;gap:7px;">
        ${toolsMeta
          .map(
            (t) => `
          <label class="hude-row" style="cursor:pointer;padding:6px 8px;border-radius:8px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);">
            <span>${t.label}</span>
            <input type="checkbox" data-hude-tool="${t.key}" ${preset.tools[t.key] ? 'checked' : ''} />
          </label>
        `
          )
          .join('')}
      </div>
    `;
  }

  applyToLiveDOM(liveMode = this.activeLiveMode) {
    if (typeof document === 'undefined') return;
    this.activeLiveMode = liveMode;
    const isMob = this.getIsMobileActive();

    // Apply Survival HUD node styles (on mobile, keep responsive CSS positioning unless user explicitly moved on desktop; visibility & scale always apply)
    for (const [key, meta] of Object.entries(HUD_NODE_META.survival)) {
      const el = document.querySelector(meta.selector);
      if (!el) continue;
      const cfg = this.config.survival.nodes[key];
      el.classList.toggle('hud-node-hidden', !cfg.visible);
      if (!isMob && cfg.moved) {
        el.style.position = 'fixed';
        el.style.left = `${cfg.x}%`;
        el.style.top = `${cfg.y}%`;
        el.style.right = 'auto';
        el.style.bottom = 'auto';
        el.style.transformOrigin = 'top left';
        el.style.transform = `scale(${cfg.scale})`;
      } else {
        el.style.position = '';
        el.style.left = '';
        el.style.top = '';
        el.style.right = '';
        el.style.bottom = '';
        el.style.transformOrigin = '';
        el.style.transform = !isMob && cfg.scale !== 1 ? `scale(${cfg.scale})` : '';
      }
    }

    // Apply Calvanico GP HUD node styles
    for (const [key, meta] of Object.entries(HUD_NODE_META.racing)) {
      const el = document.querySelector(meta.selector);
      if (!el) continue;
      const cfg = this.config.racing.nodes[key];
      el.classList.toggle('hud-node-hidden', !cfg.visible);
      if (!isMob && cfg.moved) {
        el.style.position = 'fixed';
        el.style.left = `${cfg.x}%`;
        el.style.top = `${cfg.y}%`;
        el.style.right = 'auto';
        el.style.bottom = 'auto';
        el.style.transformOrigin = 'top left';
        el.style.transform = `scale(${cfg.scale})`;
      } else {
        el.style.position = '';
        el.style.left = '';
        el.style.top = '';
        el.style.right = '';
        el.style.bottom = '';
        el.style.transformOrigin = '';
        el.style.transform = !isMob && cfg.scale !== 1 ? `scale(${cfg.scale})` : '';
      }
    }

    // Apply HP Display Style class on body
    const hpStyle = this.config.survival.hpStyle || 'both';
    document.body.classList.toggle('hud-hp-bar', hpStyle === 'bar');
    document.body.classList.toggle('hud-hp-percent', hpStyle === 'percent');
    document.body.classList.toggle('hud-hp-both', hpStyle === 'both');

    // Toggle live tactical tools strip visibility
    if (this.toolsStripEl) {
      const inGameplay = liveMode === 'game' || liveMode === 'racing';
      const toolsObj = liveMode === 'racing' ? this.config.racing.tools : this.config.survival.tools;
      const anyEnabled = inGameplay && Object.values(toolsObj || {}).some(Boolean);
      this.toolsStripEl.style.display = anyEnabled ? 'flex' : 'none';
      if (!anyEnabled) this.toolsStripEl.innerHTML = '';
    }
  }

  updateLiveTools({
    mode = 'game',
    fps = 60,
    pingMs = 0,
    yawRad = 0,
    matchSec = 0,
    hpPct = 100,
    ammoMag = 0,
    ammoRes = 0,
    speedKmh = 0,
    rpmPct = 0,
    gForce = 0,
    radioInfo = null,
  } = {}) {
    if (!this.toolsStripEl || (mode !== 'game' && mode !== 'racing')) return;
    const now = performance.now();
    if (now - this._lastToolsUpdateMs < 130) return;
    this._lastToolsUpdateMs = now;

    const tools = mode === 'racing' ? this.config.racing.tools : this.config.survival.tools;
    const chips = [];

    if (tools.fpsPing) {
      const pTxt = pingMs > 0 ? `${Math.round(pingMs)}ms` : 'LOC';
      chips.push(`<span class="hud-tool-chip">${Math.round(fps)} FPS · ${pTxt}</span>`);
    }
    if (mode === 'game' && tools.compass) {
      chips.push(`<span class="hud-tool-chip">🧭 ${yawToCompass(yawRad)}</span>`);
    }
    if (tools.timer) {
      chips.push(`<span class="hud-tool-chip">⏱ ${formatSec(matchSec)}</span>`);
    }
    if (mode === 'game' && tools.exactHpPct) {
      const hpInt = Math.max(0, Math.min(100, Math.round(hpPct)));
      const col = hpInt <= 30 ? '#f87171' : hpInt <= 60 ? '#fbbf24' : '#4ade80';
      chips.push(`<span class="hud-tool-chip" style="color:${col};">❤ ${hpInt}%</span>`);
    }
    if (mode === 'game' && tools.ammoReserve) {
      chips.push(`<span class="hud-tool-chip" style="color:#fde047;">🔫 ${ammoMag}/${ammoRes}</span>`);
    }
    if (mode === 'racing' && tools.rpmGforce) {
      const rpmVal = Math.round(1400 + Math.max(0, Math.min(1, rpmPct)) * 8200);
      chips.push(
        `<span class="hud-tool-chip" style="color:#38bdf8;">⚙ ${rpmVal} RPM · ${gForce.toFixed(1)}G · ${Math.round(speedKmh)} km/h</span>`
      );
    }
    if (tools.miniRadio && radioInfo && radioInfo.playing && radioInfo.title) {
      const safeTitle = String(radioInfo.title).replace(/[<>&"]/g, '').slice(0, 26);
      chips.push(`<span class="hud-tool-chip" style="color:#86efac;">♫ ${safeTitle}</span>`);
    }

    if (chips.length === 0) {
      this.toolsStripEl.style.display = 'none';
      return;
    }
    this.toolsStripEl.style.display = 'flex';
    this.toolsStripEl.innerHTML = chips.join('');
  }
}
