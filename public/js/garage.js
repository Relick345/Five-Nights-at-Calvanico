// ============================================================================
// CALVANICO GP — the garage. One 3D room for the car and the bike: turn it with
// a finger or the mouse, pick a part on the right, see it change at once.
// Every picture in the list is rendered from the real part.
// ============================================================================
import * as THREE from 'three';
import { compose, kitMaterial, kitNow, loadKit } from './kit.js';
import { createSuperbikeMesh, createVantaCarMesh } from './vehicles.js';
import {
  VANTA_PAINTS, VANTA_WHEELS, VANTA_INTERIORS, VANTA_POWER_TIERS, VANTA_AERO_KITS,
  BIKE_PAINTS, BIKE_ENGINES, BIKE_TIRES, BIKE_SUSPENSIONS, BIKE_EXHAUSTS,
  sanitizeCarConfig, sanitizeBikeConfig, sanitizeVehicleType, computeCarStats, computeBikeStats,
} from './config.js';

const rad = (d) => (d * Math.PI) / 180;
const css = (n) => `#${(n >>> 0).toString(16).padStart(6, '0')}`;
// view: [yaw, pitch, distance, look x, y, z]; the front of a vehicle is -z, so yaw 180 looks at the nose
const VIEWS = {
  car: { paint: [142, 11, 7, 0, 0.62, 0], wheel: [104, 5, 3.9, 0.6, 0.5, -1.1], aero: [28, 15, 5.2, 0, 0.8, 1.2], power: [18, 9, 4.4, 0, 0.6, 1.8], interior: [122, 27, 3.5, 0, 0.95, 0.1] },
  bike: { paint: [128, 8, 3.7, 0, 0.66, 0], engine: [86, 6, 2.6, 0, 0.6, 0], tires: [100, 3, 2.7, 0, 0.45, -0.4], suspension: [138, 9, 2.4, 0, 0.7, -0.7], exhaust: [42, 10, 2.3, 0, 0.66, 0.5] },
};
const TABS = {
  car: [['paint', 'Colore', VANTA_PAINTS], ['wheel', 'Cerchi', VANTA_WHEELS], ['aero', 'Alettone', VANTA_AERO_KITS], ['power', 'Motore', VANTA_POWER_TIERS], ['interior', 'Interni', VANTA_INTERIORS]],
  bike: [['paint', 'Colore', BIKE_PAINTS], ['engine', 'Motore', BIKE_ENGINES], ['tires', 'Gomme', BIKE_TIRES], ['suspension', 'Forcella', BIKE_SUSPENSIONS], ['exhaust', 'Scarico', BIKE_EXHAUSTS]],
};
const STATS = [['speedMult', 'Velocità'], ['accelMult', 'Scatto'], ['gripMult', 'Tenuta'], ['driftMult', 'Derapata'], ['boostMult', 'Nitro']];
const STEP_OF = { colours: 'paint', wheels: 'wheel', aero: 'aero', power: 'power', interior: 'interior' };
const bar = (v) => Math.round(Math.max(4, Math.min(100, ((v - 0.78) / 0.62) * 100)));
const ICON = {
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  dice: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h3l10 10h3M4 17h3l3-3M14 10l3-3h3M17 4l3 3-3 3M17 14l3 3-3 3"/></svg>',
};

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** old concrete: patches, oil, tyre marks, cracks and the painted bay */
function floorTextures() {
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const spots = [...Array(26)].map(() => [r() * 1024, r() * 1024, 8 + r() * r() * 60, r()]);
  const color = canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#5b5c5e';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const [x, y, q] = [r() * w, r() * h, 30 + r() * 150];
      const k = g.createRadialGradient(x, y, 0, x, y, q);
      k.addColorStop(0, r() > 0.5 ? 'rgba(140,138,132,.10)' : 'rgba(20,20,24,.13)');
      k.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = k;
      g.fillRect(x - q, y - q, q * 2, q * 2);
    }
    for (let i = 0; i < 14000; i++) {
      g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.10)';
      g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
    }
    g.strokeStyle = 'rgba(12,12,14,.75)';
    g.lineWidth = 2.5;
    for (const k of [256, 768]) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, h); g.moveTo(0, k); g.lineTo(w, k); g.stroke(); }
    g.lineWidth = 1.2;
    for (let i = 0; i < 9; i++) {
      let [x, y, a] = [r() * w, r() * h, r() * 6.28];
      g.beginPath();
      g.moveTo(x, y);
      for (let j = 0; j < 16; j++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 13; y += Math.sin(a) * 13; g.lineTo(x, y); }
      g.stroke();
    }
    g.strokeStyle = 'rgba(14,14,16,.30)';
    g.lineWidth = 17;
    for (const [x, q] of [[455, 30], [569, 24], [470, -50]]) { g.beginPath(); g.moveTo(x, 1024); g.quadraticCurveTo(x + q, 760, x + q * 0.4, 560); g.stroke(); }
    // the bay
    g.strokeStyle = 'rgba(214,170,30,.78)';
    g.lineWidth = 9;
    g.strokeRect(392, 300, 240, 440);
    g.save();
    g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 900; i++) { g.fillStyle = 'rgba(84,84,86,.55)'; const e = Math.floor(r() * 4); g.fillRect(e === 0 ? 386 + r() * 12 : e === 1 ? 626 + r() * 12 : 386 + r() * 252, e === 2 ? 294 + r() * 12 : e === 3 ? 734 + r() * 12 : 294 + r() * 452, 2 + r() * 7, 2 + r() * 5); }
    g.restore();
    for (const [x, y, q] of spots) {
      const k = g.createRadialGradient(x, y, 0, x, y, q);
      k.addColorStop(0, 'rgba(8,8,10,.5)');
      k.addColorStop(0.45, 'rgba(8,8,10,.26)');
      k.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = k;
      g.beginPath();
      g.ellipse(x, y, q, q * 0.7, x, 0, 7);
      g.fill();
    }
  });
  const rough = canvasTex(256, 256, (g) => {
    g.fillStyle = 'rgb(0,150,0)';
    g.fillRect(0, 0, 256, 256);
    for (const [x, y, q] of spots) {
      const k = g.createRadialGradient(x / 4, y / 4, 0, x / 4, y / 4, q / 3);
      k.addColorStop(0, 'rgba(0,30,0,.95)');
      k.addColorStop(1, 'rgba(0,150,0,0)');
      g.fillStyle = k;
      g.fillRect(0, 0, 256, 256);
    }
  }, false);
  return { color, rough };
}

const wallTexture = () => canvasTex(1024, 512, (g, w, h) => {
  g.fillStyle = '#2c2a29';
  g.fillRect(0, 0, w, h);
  let s = 11;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let y = 0, j = 0; y < h; y += 16, j++) {
    for (let x = (j % 2) * -20; x < w; x += 40) {
      const v = Math.floor(74 + r() * 34);
      g.fillStyle = `rgb(${v + 12},${Math.floor(v * 0.86)},${Math.floor(v * 0.78)})`;
      g.fillRect(x + 1, y + 1, 38, 14);
    }
  }
  // painted lower half, scratched, with a gold line
  g.fillStyle = 'rgba(20,24,30,.9)';
  g.fillRect(0, h * 0.62, w, h * 0.38);
  g.fillStyle = 'rgba(204,160,26,.85)';
  g.fillRect(0, h * 0.605, w, 7);
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${r() > 0.5 ? '120,110,100' : '0,0,0'},${r() * 0.16})`; g.fillRect(r() * w, r() * h, 2 + r() * 40, 1 + r() * 3); }
  for (let i = 0; i < 22; i++) { const x = r() * w; const k = g.createLinearGradient(0, 0, 0, h * (0.3 + r() * 0.6)); k.addColorStop(0, 'rgba(0,0,0,.34)'); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.fillRect(x, 0, 6 + r() * 26, h); }
});

const signTexture = () => canvasTex(1024, 160, (g, w) => {
  g.fillStyle = '#0a0b0e';
  g.fillRect(0, 0, w, 160);
  g.fillStyle = '#f5c518';
  g.fillRect(0, 0, w, 10);
  g.fillRect(0, 150, w, 10);
  g.font = "900 112px 'Barlow Condensed', Impact, sans-serif";
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('OFFICINA CALVANICO', w / 2, 84);
});

/** light boxes seen only by the reflections: this is what makes paint look like paint */
function studioEnv(renderer) {
  const sc = new THREE.Scene();
  sc.background = new THREE.Color(0x0b0c10);
  const box = (w, h, x, y, z, color, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    sc.add(m);
  };
  for (const x of [-2.2, 0, 2.2]) box(0.5, 7, x, 4.4, 0, 0xfff3dc, 9);
  box(9, 1.2, 0, 1.6, -7, 0xffc861, 1.4);
  box(9, 1.6, 0, 2.2, 7, 0x9ec5ff, 1.3);
  box(6, 1.4, 7, 1.6, 0, 0xffe3b0, 1.0);
  box(6, 1.4, -7, 1.6, 0, 0x7fa8e6, 0.9);
  box(16, 16, 0, -3, 0, 0x1a1a1c, 1);
  const g = new THREE.PMREMGenerator(renderer);
  const rt = g.fromScene(sc, 0.02);
  g.dispose();
  return rt.texture;
}

// [part, x, z, turn, scale, y]; walls are at x ±6.4 and z ±5.4
const FURNITURE = [
  ['workbench', -5.7, -2.2, 90], ['toolbox', -5.75, -0.1, 90], ['shelf_metal', -5.9, 2.2, 90], ['shelf_metal', -5.9, 3.7, 90],
  ['tires', 5.5, -3.9, 0], ['tires', 5.6, -2.7, 40], ['barrel', 5.7, -1.4, 0], ['barrel', 5.15, -1.05, 60], ['gas_bottle', 5.9, 0.2, -90], ['electric_panel', 6.28, 1.6, -90, 1, 1.2], ['generator', 5.5, 3.2, -90],
  ['crate', -4.9, -4.6, 12], ['crate', -4.75, -4.7, 30, 0.7, 0.8], ['cone', 2.9, -4.1, 0], ['cone', 3.5, -4.5, 0], ['extinguisher', 6.2, 2.6, -90, 1, 0.6], ['stool', -4.3, -1.6, 0], ['pallet', 3.9, 4.6, 5], ['radio', -5.6, -2.5, 70, 1, 0.95], ['trophy', -5.8, 2.1, 90, 1, 1.4],
];

export class VehicleGarage {
  constructor(rootEl, { initialConfig, initialBikeConfig, initialVehicleType, onChange, onSaveAndClose, quality } = {}) {
    this.root = rootEl;
    this.onChange = onChange || (() => {});
    this.onSaveAndClose = onSaveAndClose || (() => {});
    this.quality = quality || (() => 'high');
    this.type = sanitizeVehicleType(initialVehicleType);
    this.car = sanitizeCarConfig(initialConfig);
    this.bike = sanitizeBikeConfig(initialBikeConfig);
    this.tab = { car: 'paint', bike: 'paint' };
    this.isOpen = false;
    this.cam = { yaw: rad(142), pitch: 0.19, dist: 7, look: new THREE.Vector3(0, 0.6, 0) };
    this.goal = { yaw: this.cam.yaw, pitch: this.cam.pitch, dist: this.cam.dist, look: this.cam.look.clone() };
    this.pointers = new Map();
    this._frame = this._frame.bind(this);
    this._key = this._key.bind(this);
    this._size = this._size.bind(this);
    this._dom();
  }

  // ---- what the rest of the game uses -------------------------------------
  getConfig() { return sanitizeCarConfig(this.car); }
  getVehicleState() { return { vehicleType: this.type, carConfig: this.getConfig(), bikeConfig: sanitizeBikeConfig(this.bike) }; }
  setConfig(cfg) { this.setVehicleState({ carConfig: cfg }); }
  setVehicleState({ vehicleType, carConfig, bikeConfig } = {}) {
    if (vehicleType) this.type = sanitizeVehicleType(vehicleType);
    if (carConfig) this.car = sanitizeCarConfig(carConfig);
    if (bikeConfig) this.bike = sanitizeBikeConfig(bikeConfig);
    if (this.isOpen) this._refresh();
  }

  async open(step) {
    if (this.isOpen) return;
    this.isOpen = true;
    if (STEP_OF[step]) this.tab.car = STEP_OF[step];
    this.start = this._stats();
    this.root.style.display = '';
    this.root.classList.add('loading');
    window.addEventListener('resize', this._size);
    window.addEventListener('keydown', this._key, true);
    this._ui();
    try {
      await Promise.all([loadKit('vehicles'), loadKit(this._light() ? 'props_lo' : 'props').catch(() => {})]);
    } catch {
      if (this.isOpen) this.el.wait.textContent = 'Modelli non caricati. Controlla la rete e riapri il garage.';
      return;
    }
    if (!this.isOpen) return;
    try {
      this._stage();
    } catch (e) {
      console.warn('[garage]', e.message);
      this.el.wait.textContent = 'Il 3D non parte su questo dispositivo. Puoi scegliere lo stesso i pezzi.';
      return;
    }
    this.root.classList.remove('loading');
    this._refresh();
    Object.assign(this.cam, { yaw: this.goal.yaw + 0.9, dist: this.goal.dist * 1.25, pitch: this.goal.pitch });
    this.cam.look.copy(this.goal.look);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this._frame);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.style.display = 'none';
    window.removeEventListener('resize', this._size);
    window.removeEventListener('keydown', this._key, true);
    cancelAnimationFrame(this.raf);
    this.pointers.clear();
    this._free();
  }

  // ---- interface ------------------------------------------------------------
  _dom() {
    this.root.innerHTML = `
      <canvas class="gr-view" aria-label="Il tuo veicolo in 3D"></canvas>
      <p class="gr-wait" role="status">Apro il garage</p>
      <header class="gr-top">
        <button type="button" class="gr-btn" data-act="back">${ICON.back}<span>Lobby</span></button>
        <div class="gr-seg" role="group" aria-label="Veicolo"><button type="button" data-type="car">Auto</button><button type="button" data-type="bike">Moto</button></div>
      </header>
      <div class="gr-name"><h2></h2><p></p></div>
      <aside class="gr-panel">
        <nav class="gr-tabs" role="tablist"></nav>
        <div class="gr-list"></div>
        <dl class="gr-stats"></dl>
        <footer><button type="button" class="gr-btn" data-act="random">${ICON.dice}<span>A caso</span></button><button type="button" class="gr-btn gr-main" data-act="done">Fatto</button></footer>
      </aside>`;
    const q = (s) => this.root.querySelector(s);
    this.el = { view: q('.gr-view'), wait: q('.gr-wait'), title: q('.gr-name h2'), sub: q('.gr-name p'), tabs: q('.gr-tabs'), list: q('.gr-list'), stats: q('.gr-stats') };
    this.root.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.act === 'back' || b.dataset.act === 'done') this.onSaveAndClose(this.getConfig(), this.getVehicleState());
      else if (b.dataset.act === 'random') this._random();
      else if (b.dataset.type) this._setType(b.dataset.type);
      else if (b.dataset.tab) { this.tab[this.type] = b.dataset.tab; this._ui(); this._aim(); }
      else if (b.dataset.id) this._choose(b.dataset.id);
    });
    const v = this.el.view;
    v.addEventListener('pointerdown', (e) => { v.setPointerCapture?.(e.pointerId); this.pointers.set(e.pointerId, [e.clientX, e.clientY]); this.touched = performance.now(); });
    v.addEventListener('pointermove', (e) => this._drag(e));
    for (const t of ['pointerup', 'pointercancel']) v.addEventListener(t, (e) => this.pointers.delete(e.pointerId));
    v.addEventListener('wheel', (e) => { e.preventDefault(); this._zoom(e.deltaY > 0 ? 1.1 : 0.91); }, { passive: false });
  }

  _drag(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    const now = [e.clientX, e.clientY];
    if (this.pointers.size === 2) {
      const other = [...this.pointers].find(([k]) => k !== e.pointerId)[1];
      const d = (a) => Math.hypot(a[0] - other[0], a[1] - other[1]);
      this._zoom(d(p) / Math.max(1, d(now)));
    } else {
      this.goal.yaw -= (now[0] - p[0]) * 0.0075;
      this.goal.pitch = Math.max(0.02, Math.min(1.1, this.goal.pitch + (now[1] - p[1]) * 0.005));
    }
    this.pointers.set(e.pointerId, now);
    this.touched = performance.now();
  }

  _zoom(k) {
    this.goal.dist = Math.max(this.type === 'bike' ? 1.7 : 2.8, Math.min(this.type === 'bike' ? 5.2 : 8.4, this.goal.dist * k));
    this.touched = performance.now();
  }

  _key(e) {
    if (e.target.closest?.('input,textarea')) return;
    const tabs = TABS[this.type];
    const i = tabs.findIndex((t) => t[0] === this.tab[this.type]);
    if (e.key === 'Escape') this.onSaveAndClose(this.getConfig(), this.getVehicleState());
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      this.tab[this.type] = tabs[(i + (e.key === 'ArrowLeft' ? tabs.length - 1 : 1)) % tabs.length][0];
      this._ui();
      this._aim();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const list = tabs[i][2];
      const at = list.findIndex((o) => o.id === this._cfg()[tabs[i][0]]);
      this._choose(list[(at + (e.key === 'ArrowUp' ? list.length - 1 : 1)) % list.length].id);
      this.el.list.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }

  _cfg() { return this.type === 'bike' ? this.bike : this.car; }
  _stats() { return this.type === 'bike' ? computeBikeStats(this.bike) : computeCarStats(this.car); }

  _setType(t) {
    if (t === this.type) return;
    this.type = t;
    this.start = this._stats();
    this._changed();
    this._aim();
  }

  _choose(id) {
    const cfg = this._cfg();
    if (cfg[this.tab[this.type]] === id) return;
    cfg[this.tab[this.type]] = id;
    this._changed();
  }

  _random() {
    for (const [k, , list] of TABS[this.type]) this._cfg()[k] = list[Math.floor(Math.random() * list.length)].id;
    this._changed();
  }

  _changed() {
    this._refresh();
    this.onChange(this.getConfig(), this.getVehicleState());
  }

  _refresh() {
    this._ui();
    this._vehicle();
    if (!this.aimed) this._aim();
  }

  _ui() {
    const bike = this.type === 'bike';
    const cfg = this._cfg();
    const s = this._stats();
    this.root.querySelectorAll('[data-type]').forEach((b) => {
      b.classList.toggle('on', b.dataset.type === this.type);
      b.setAttribute('aria-pressed', b.dataset.type === this.type);
    });
    this.el.title.textContent = bike ? s.paintObj.modelName || 'Calvanico R1' : 'Vanta R';
    this.el.sub.textContent = `${s.paintObj.name}, ${(s.powerObj || s.engineObj).name}`;
    const tabs = TABS[this.type];
    const on = this.tab[this.type];
    const sig = `${this.type}:${on}`;
    if (this.shown !== sig) {
      this.shown = sig;
      this.el.tabs.innerHTML = tabs.map(([k, n]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${k === on}">${n}</button>`).join('');
      const list = tabs.find((t) => t[0] === on)[2];
      this.el.list.innerHTML = list.map((o) => {
        const pic = on === 'paint' ? `<i style="background:${css(o.hex)}"></i>` : on === 'interior' ? `<i style="background:${css(o.cabinHex)};box-shadow:inset 0 -9px 0 ${css(o.stitchHex)}"></i>` : on === 'suspension' ? `<i style="background:${css(o.forkColor)}"></i>` : on === 'power' || on === 'engine' ? `<b>${o.hp}<small>CV</small></b>` : '<canvas width="150" height="108"></canvas>';
        const text = on === 'paint' ? '' : o.proCon || [o.pro, o.con].filter(Boolean).join(' · ') || o.subtitle || '';
        return `<button type="button" data-id="${o.id}">${pic}<span><strong>${o.name || o.fullName}</strong>${text ? `<em>${text}</em>` : ''}</span></button>`;
      }).join('');
      this.el.list.scrollTop = 0;
      this._thumbs(on, list);
    }
    this.el.list.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('on', b.dataset.id === cfg[on]);
      b.setAttribute('aria-pressed', b.dataset.id === cfg[on]);
    });
    const from = this.start || s;
    this.el.stats.innerHTML = STATS.map(([k, n]) => {
      const [a, b] = [bar(from[k]), bar(s[k])];
      const d = b - a;
      const val = k === 'speedMult' ? `${s.topSpeedKmh} km/h` : b;
      return `<div><dt>${n}</dt><dd>${d ? `<span class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '+' : '−'}${Math.abs(d)}</span>` : ''}${val}</dd><i style="--v:${b}%"></i></div>`;
    }).join('');
  }

  /** the wheels, wings and pipes in the list are photographed with the same renderer */
  _thumbs(kind, list) {
    const part = { wheel: (o) => `whl_${o.spokeStyle}`, aero: (o) => ({ ducktail: 'aero_ducktail', time_attack: 'aero_ta' })[o.wingStyle] || 'aero_gt', tires: () => 'bike_wheel_f', exhaust: (o) => `ex_${{ undertail: 'under', twin: 'twin' }[o.exhaustStyle] || 'side'}` }[kind];
    if (!part || !this.renderer || !kitNow('vehicles')) return;
    const cv = [...this.el.list.querySelectorAll('canvas')];
    const { renderer } = this;
    const sc = new THREE.Scene();
    sc.environment = this.scene.environment;
    sc.environmentIntensity = 1.5;
    sc.background = new THREE.Color(0x171a22);
    const key = new THREE.DirectionalLight(0xfff0d8, 3);
    key.position.set(3, 3, 2);
    sc.add(key);
    const cam = new THREE.PerspectiveCamera(24, 150 / 108, 0.05, 40);
    const pr = renderer.getPixelRatio();
    renderer.setViewport(0, 0, 150 / pr, 108 / pr);
    renderer.setScissor(0, 0, 150 / pr, 108 / pr);
    renderer.setScissorTest(true);
    list.forEach((o, i) => {
      const colors = kind === 'wheel' ? { metal: o.rimColor, accent: o.centerColor } : kind === 'tires' ? { metal: o.rimColor, accent: o.caliperColor } : { main: 0x8a8f99, accent: 0xf5c518 };
      const geo = compose([{ kit: 'vehicles', part: part(o), colors }]).solid;
      const m = new THREE.Mesh(geo, kitMaterial());
      sc.add(m);
      geo.computeBoundingSphere();
      const { center: c, radius: r } = geo.boundingSphere;
      const dir = { wheel: [1, 0.12, -0.35], tires: [1, 0.12, -0.45], aero: [0.35, 0.4, 1], exhaust: [1, 0.25, 0.75] }[kind];
      cam.position.set(...dir).normalize().multiplyScalar(r * (kind === 'wheel' || kind === 'tires' ? 3.6 : kind === 'aero' ? 4.1 : 2.7)).add(c);
      cam.lookAt(c);
      renderer.render(sc, cam);
      const H = renderer.domElement.height;
      cv[i].getContext('2d').drawImage(renderer.domElement, 0, H - 108, 150, 108, 0, 0, 150, 108);
      sc.remove(m);
      geo.dispose();
    });
    renderer.setScissorTest(false);
    this._size();
  }

  // ---- room -------------------------------------------------------------------
  _light() { return ['potato', 'low'].includes(this.quality()); }

  _stage() {
    const light = this._light();
    const tier = this.quality();
    const renderer = this.gl || (this.gl = new THREE.WebGLRenderer({ canvas: this.el.view, antialias: !light, powerPreference: 'high-performance' }));
    this.renderer = renderer;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, light ? 1 : tier === 'high' ? 2 : 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !light;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = (this.scene = new THREE.Scene());
    scene.background = new THREE.Color(0x07080b);
    scene.fog = new THREE.Fog(0x07080b, 10, 24);
    scene.environment = studioEnv(renderer);
    scene.environmentIntensity = 0.85;
    this.camera = new THREE.PerspectiveCamera(39, 1, 0.1, 40);

    const tx = floorTextures();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(12.8, 10.8).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tx.color, roughnessMap: tx.rough, roughness: 1, metalness: 0, envMapIntensity: 0.4, transparent: !light, opacity: light ? 1 : 0.88 }));
    floor.receiveShadow = true;
    floor.renderOrder = 1;
    scene.add(floor);
    const wall = wallTexture();
    wall.wrapS = THREE.RepeatWrapping;
    const wallMat = new THREE.MeshStandardMaterial({ map: wall, roughness: 0.9, envMapIntensity: 0.25 });
    for (const [w, x, z, a] of [[12.8, 0, -5.4, 0], [12.8, 0, 5.4, 180], [10.8, -6.4, 0, 90], [10.8, 6.4, 0, -90]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 4.4), wallMat);
      m.position.set(x, 2.2, z);
      m.rotation.y = rad(a);
      m.receiveShadow = true;
      scene.add(m);
    }
    const dark = new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.75, metalness: 0.4, envMapIntensity: 0.4 });
    const add = (geo, mat, x, y, z, ry = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      scene.add(m);
      return m;
    };
    add(new THREE.BoxGeometry(12.8, 0.1, 10.8), dark, 0, 4.42, 0);
    for (const x of [-4.2, 0, 4.2]) add(new THREE.BoxGeometry(0.18, 0.26, 10.8), dark, x, 4.25, 0);
    // shutter behind the tail: the last strip stays open, and outside it is dark
    const slats = [];
    for (let i = 0; i < 15; i++) slats.push([0, 0.98 + i * 0.17]);
    const shutter = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.1, 4.6, 6).rotateZ(Math.PI / 2).scale(1, 0.95, 0.5), new THREE.MeshStandardMaterial({ color: 0x5b6068, roughness: 0.42, metalness: 0.75, envMapIntensity: 0.7 }), slats.length);
    slats.forEach(([x, y], i) => shutter.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, y, 5.28)));
    scene.add(shutter);
    add(new THREE.PlaneGeometry(4.6, 0.95), new THREE.MeshBasicMaterial({ color: 0x010102 }), 0, 0.47, 5.36, Math.PI);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.16, 3.6, 0.24), dark, s * 2.38, 1.8, 5.26);
    add(new THREE.BoxGeometry(5.1, 0.44, 0.42), dark, 0, 3.68, 5.16);
    this.eyes = new THREE.Group();
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.CircleGeometry(0.022, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.12, 0.08) }));
      e.position.x = s * 0.075;
      this.eyes.add(e);
    }
    this.eyes.position.set(1.4, 0.52, 5.33);
    this.eyes.rotation.y = Math.PI;
    this.eyes.visible = false;
    scene.add(this.eyes);
    const sign = signTexture();
    add(new THREE.PlaneGeometry(4.2, 0.66), new THREE.MeshStandardMaterial({ map: sign, emissiveMap: sign, emissive: 0xffffff, emissiveIntensity: 0.65, roughness: 0.6 }), 0, 3.1, -5.36);
    // lamps
    const tube = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.75, 1.45) });
    for (const x of [-2.2, 0, 2.2]) {
      add(new THREE.BoxGeometry(0.3, 0.07, 3.6), dark, x, 3.74, 0);
      add(new THREE.BoxGeometry(0.16, 0.05, 3.4), tube, x, 3.69, 0);
      for (const z of [-1.4, 1.4]) add(new THREE.CylinderGeometry(0.008, 0.008, 0.6, 4), dark, x, 4.05, z);
    }
    const key = new THREE.SpotLight(0xffe6bd, 95, 14, 0.95, 0.75, 1.7);
    key.position.set(1.4, 3.9, -1.6);
    key.target.position.set(0, 0, 0);
    key.castShadow = !light;
    key.shadow.mapSize.setScalar(tier === 'high' ? 2048 : 1024);
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 5;
    const back = new THREE.PointLight(0x8fb6ff, 14, 10, 1.8);
    back.position.set(-2.4, 3.2, 3.8);
    const bench = new THREE.PointLight(0xffb84d, 16, 7, 1.8);
    bench.position.set(-4.9, 2.4, -1.6);
    this.bench = bench;
    const right = new THREE.PointLight(0xffd9a0, 9, 7, 1.8);
    right.position.set(4.6, 2.9, -1.4);
    scene.add(key, key.target, back, bench, right, new THREE.HemisphereLight(0xbfcbe0, 0x2a2420, 0.5));

    // things of a real workshop, merged in one mesh
    const kit = kitNow('props') ? 'props' : 'props_lo';
    const parts = kitNow(kit);
    if (parts) {
      const m4 = (x, y, z, a, k) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rad(a)), new THREE.Vector3(k, k, k));
      const list = FURNITURE.filter(([p]) => parts.has(p)).map(([part, x, z, a = 0, k = 1, y = 0]) => ({ kit, part, matrix: m4(x, y, z, a, k) }));
      const { solid, glass } = compose(list, {});
      const m = new THREE.Mesh(solid, kitMaterial());
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
      if (glass) scene.add(new THREE.Mesh(glass, new THREE.MeshStandardMaterial({ color: 0x9fb4c4, transparent: true, opacity: 0.3, roughness: 0.1 })));
    }
    this.stand = new THREE.Group();
    this.mirror = new THREE.Group(); // the wet floor: the same vehicle upside down under it
    this.mirror.scale.y = -1;
    scene.add(this.stand);
    if (!light) scene.add(this.mirror);
    this.shown = null;
    this._size();
    this._ui();
  }

  _vehicle() {
    if (!this.scene) return;
    const bike = this.type === 'bike';
    const cfg = this._cfg();
    const sig = this.type + JSON.stringify(cfg);
    if (sig === this.sig) return;
    this.sig = sig;
    this._drop();
    const q = this._light() ? 'low' : 'high';
    const opts = { quality: q, showroom: true, showroomClean: true, empty: true, shadows: true };
    const v = bike ? createSuperbikeMesh(cfg, opts) : createVantaCarMesh(cfg, opts);
    this.stand.add(v);
    this.v = v;
    if (bike) this._paddock();
    else for (const w of v.userData.wheels) if (w.userData.isFront) w.rotation.y = 0.32;
    if (this.mirror.parent) {
      const copy = v.clone(false);
      const walk = (from, to) => from.children.forEach((c) => {
        const n = c.clone(false);
        to.add(n);
        walk(c, n);
      });
      walk(v, copy);
      copy.traverse((o) => { o.castShadow = false; if (o.name === 'shadow') o.visible = false; });
      this.mirror.add(copy);
    }
  }

  /** the bike stands on a paddock stand, not on thin air */
  _paddock() {
    const m = new THREE.MeshStandardMaterial({ color: 0xc42a2a, roughness: 0.35, metalness: 0.3 });
    const rod = (a, b, r = 0.017) => {
      const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
      const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, p.distanceTo(q), 10), m);
      o.position.copy(p).lerp(q, 0.5);
      o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.sub(p).normalize());
      o.castShadow = true;
      this.v.add(o);
    };
    for (const s of [-1, 1]) {
      rod([s * 0.17, 0.36, 0.86], [s * 0.23, 0.05, 0.98]);
      rod([s * 0.23, 0.05, 0.98], [s * 0.2, 0.09, 1.55]);
    }
    rod([-0.2, 0.09, 1.55], [0.2, 0.09, 1.55]);
    rod([-0.23, 0.05, 0.98], [0.23, 0.05, 0.98]);
  }

  _drop() {
    if (!this.v) return;
    this.v.traverse((o) => { if (o.isMesh && !o.userData.keep && !(o.geometry.type || '').match(/Cone|Icosa/)) o.geometry.dispose(); });
    this.stand.clear();
    this.mirror.clear();
    this.v = null;
  }

  _free() {
    if (!this.renderer) return;
    this._drop();
    const mats = new Set();
    this.scene.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      mats.add(o.material);
    });
    for (const m of mats) { if (m.userData.shared) continue; m.map?.dispose(); m.roughnessMap?.dispose(); m.dispose(); }
    this.scene.environment.dispose();
    this.gl.shadowMap.needsUpdate = true;
    this.gl.setSize(1, 1, false); // keep the context, give the memory back
    this.renderer = this.scene = this.sig = this.shown = null;
  }

  _aim() {
    const v = VIEWS[this.type][this.tab[this.type]];
    const now = this.goal.yaw;
    const want = rad(v[0]);
    this.goal.yaw = now + Math.atan2(Math.sin(want - now), Math.cos(want - now));
    this.goal.pitch = rad(v[1]);
    this.goal.dist = v[2] * (this.fit || 1);
    this.goal.look.set(v[3], v[4], v[5]);
    this.touched = performance.now();
    this.aimed = true;
  }

  _size() {
    if (!this.renderer) return;
    const w = this.root.clientWidth || window.innerWidth;
    const h = this.root.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    // the vehicle sits in the middle of the free part of the screen
    const panel = this.root.querySelector('.gr-panel').getBoundingClientRect();
    const box = this.root.getBoundingClientRect();
    const side = panel.width < w * 0.7;
    const [fw, fh] = side ? [panel.left - box.left, h] : [w, panel.top - box.top];
    this.camera.aspect = w / h;
    this.camera.setViewOffset(w, h, (w - fw) / 2, (h - fh) / 2, w, h);
    const fit = Math.max(1, 1.32 / (fw / fh)) * Math.max(1, h / fh);
    if (this.fit && fit !== this.fit) this.goal.dist *= fit / this.fit;
    this.fit = fit;
    this.camera.updateProjectionMatrix();
  }

  _frame(now) {
    if (!this.isOpen || !this.renderer) return;
    this.raf = requestAnimationFrame(this._frame);
    if (document.hidden) return;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const { cam, goal } = this;
    if (now - (this.touched || 0) > 5000 && !this.pointers.size && !matchMedia('(prefers-reduced-motion: reduce)').matches) goal.yaw += dt * 0.1;
    const k = 1 - Math.exp(-dt * 6);
    cam.yaw += (goal.yaw - cam.yaw) * k;
    cam.pitch += (goal.pitch - cam.pitch) * k;
    cam.dist += (goal.dist - cam.dist) * k;
    cam.look.lerp(goal.look, k);
    const c = this.camera;
    const h = Math.cos(cam.pitch) * cam.dist;
    c.position.set(cam.look.x + Math.sin(cam.yaw) * h, Math.max(0.22, cam.look.y + Math.sin(cam.pitch) * cam.dist), cam.look.z + Math.cos(cam.yaw) * h);
    // never through a wall
    const lim = Math.min(1, 6.1 / Math.max(6.1, Math.abs(c.position.x)), 5.05 / Math.max(5.05, Math.abs(c.position.z)));
    c.position.x *= lim;
    c.position.z *= lim;
    c.position.y = Math.min(3.5, c.position.y);
    c.lookAt(cam.look);
    // the old bench lamp flickers; now and then something looks in under the door
    this.bench.intensity = 16 * (Math.sin(now * 0.0007) > 0.96 && Math.sin(now * 0.05) > 0 ? 0.25 : 1);
    const t = (now / 1000) % 34;
    this.eyes.visible = t > 21 && t < 26 && !(t > 23.4 && t < 23.55);
    this.eyes.position.x = 1.5 - (t - 21) * 0.06;
    this.renderer.render(this.scene, c);
  }
}
