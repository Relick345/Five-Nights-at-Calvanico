// ============================================================================
// FIVE NIGHTS — draws the place of the night: walls with their skirting and
// wainscot, floors, ceilings, windows, doorways, lamps, furniture. Everything
// goes in a few big buffers (ChunkBatcher), so a whole building costs little.
// The layout comes from night_rooms.js.
// ============================================================================
import * as THREE from 'three';
import { ChunkBatcher, DET, F_NX, F_NY, F_NZ, F_PX, F_PY, F_PZ } from './royale_batch.js';
import { LOOKS } from './night_rooms.js';
import { kitModel, kitNow, loadKit } from './kit.js';
import { loadSurfaces } from './surfaces.js';

const T = 4;
// old, dirty, badly lit: no clean white anywhere
const DIM = { floor: 0.8, low: 0.8, up: 0.74, ceil: 0.62 };
const SIDES = { n: [0, -1, F_PZ], s: [0, 1, F_NZ], w: [-1, 0, F_PX], e: [1, 0, F_NX] };

function shade(hex, k) {
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return (f((hex >> 16) & 255) << 16) | (f((hex >> 8) & 255) << 8) | f(hex & 255);
}

const dimCache = new Map();
function dimmed(kind) {
  let L = dimCache.get(kind);
  if (!L) {
    const o = LOOKS[kind];
    L = { ...o, floor: [o.floor[0], shade(o.floor[1], DIM.floor), o.floor[2] == null ? null : shade(o.floor[2], DIM.floor), o.floor[3]], low: [o.low[0], shade(o.low[1], DIM.low), o.low[2]], up: [o.up[0], shade(o.up[1], DIM.up)], ceil: [o.ceil[0], shade(o.ceil[1], DIM.ceil)] };
    dimCache.set(kind, L);
  }
  return L;
}

/** small models of loose things that are only decor */
export const LOOSE_PART = { chair: ['chair', 1], stool: ['stool', 1], trashbin: ['bin', 0.75], lamp: ['table_lamp', 1], monitor: ['computer', 1.05], speaker: ['speaker', 0.62], crate: ['crate', 0.62], extinguisher: ['extinguisher', 1] };

/** what you can pick up and throw: same models, as single meshes */
export function looseMesh(type) {
  const g = new THREE.Group();
  const P = LOOSE_PART[type];
  if (P) {
    const kit = kitNow('props') ? 'props' : 'props_lo';
    if (!kitNow(kit)) return null;
    const m = kitModel(kit, P[0]);
    m.scale.setScalar(P[1]);
    g.add(m);
  } else {
    const b = new ChunkBatcher();
    looseShape(b, { x: 0, y: 0, z: 0, type });
    b.finish(g, { detail: true, pbr: true });
    for (const m of g.children) m.castShadow = true;
  }
  return g;
}

function looseShape(b, d) {
  const [x, y, z] = [d.x, d.y || 0, d.z];
  const P = LOOSE_PART[d.type];
  if (P) return b.model('inner', P[0], x, y, z, d.ry, P[1]);
  const cyl = (r0, r1, h, yy, hex, det = 0, met = 0) => b.geo('inner', new THREE.CylinderGeometry(r0, r1, h, 12).translate(x, y + yy, z), hex, det, 0, met);
  const turn = (pts, hex, det = 0, met = 0) => b.geo('inner', new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), 18).translate(x, y, z), hex, det, 0, met);
  if (d.type === 'bottle') {
    turn([[0.001, 0], [0.036, 0], [0.038, 0.02], [0.038, 0.17], [0.03, 0.2], [0.014, 0.23], [0.013, 0.285], [0.016, 0.29], [0.001, 0.295]], 0x2f5a34, 0, 90);
    turn([[0.0385, 0.06], [0.0385, 0.14]], 0xb8a878, DET.fabric);
  } else if (d.type === 'cake') {
    cyl(0.2, 0.17, 0.015, 0.008, 0xa8a8a4, 0, 200);
    cyl(0.16, 0.165, 0.1, 0.065, 0xc89aa0, DET.plaster);
    cyl(0.1, 0.105, 0.08, 0.15, 0xcabfae, DET.plaster);
    for (let i = 0; i < 6; i++) b.geo('inner', new THREE.SphereGeometry(0.016, 6, 5).translate(x + Math.cos(i * 1.047) * 0.13, y + 0.12, z + Math.sin(i * 1.047) * 0.13), 0x8a1c26, 0);
    for (let i = -1; i < 2; i++) cyl(0.006, 0.006, 0.07, 0.225, i ? 0xc8b45a : 0x5a7a9a, 0, 0);
  } else if (d.type === 'vase') turn([[0.001, 0], [0.055, 0], [0.05, 0.025], [0.09, 0.11], [0.086, 0.17], [0.045, 0.23], [0.05, 0.28], [0.062, 0.3]], 0x4f6c78, DET.ceramic, 30);
  else if (d.type === 'pizza_stack') for (let i = 0; i < 3; i++) b.geo('inner', new THREE.BoxGeometry(0.36, 0.042, 0.36).rotateY([0.05, -0.12, 0.2][i]).translate(x, y + 0.021 + i * 0.044, z), [0xa88a62, 0xb4966c, 0x9c7e58][i], DET.fabric);
  else if (d.type === 'books') for (let i = 0; i < 4; i++) {
    const at = (g, dx = 0) => g.translate(dx, 0, 0).rotateY([0.1, -0.2, 0.25, -0.05][i]).translate(x, y + 0.02 + i * 0.04, z);
    const w = 0.15 + (i % 2) * 0.02;
    b.geo('inner', at(new THREE.BoxGeometry(w, 0.03, 0.21), 0.004), 0xb8ae94, DET.fabric);
    for (const q of [-0.017, 0.017]) b.geo('inner', new THREE.BoxGeometry(w + 0.014, 0.005, 0.225).translate(0, q, 0).rotateY([0.1, -0.2, 0.25, -0.05][i]).translate(x, y + 0.02 + i * 0.04, z), [0x6a2f2a, 0x2f4860, 0x5a5230, 0x3a5040][i], DET.fabric);
    b.geo('inner', at(new THREE.BoxGeometry(0.006, 0.04, 0.225), -w / 2 - 0.004), [0x6a2f2a, 0x2f4860, 0x5a5230, 0x3a5040][i], DET.fabric);
  }
  else if (d.type === 'toolbox') {
    b.box('inner', x - 0.2, y, z - 0.1, x + 0.2, y + 0.15, z + 0.1, 0x7a2420, DET.paint, { met: 110 });
    b.box('inner', x - 0.205, y + 0.15, z - 0.105, x + 0.205, y + 0.19, z + 0.105, 0x6a1e1a, DET.paint, { met: 110 });
    for (const q of [-0.1, 0.1]) b.box('inner', x + q - 0.02, y + 0.12, z + 0.1, x + q + 0.02, y + 0.17, z + 0.112, 0xa0a4a6, 0, { met: 220 });
    for (const q of [-0.08, 0.08]) b.box('inner', x + q - 0.008, y + 0.19, z - 0.008, x + q + 0.008, y + 0.23, z + 0.008, 0x2a2a2c, 0, { met: 180 });
    b.box('inner', x - 0.088, y + 0.225, z - 0.012, x + 0.088, y + 0.245, z + 0.012, 0x1e1e20, 0);
  }
  else b.box('inner', x - 0.2, y, z - 0.12, x + 0.2, y + 0.2, z + 0.12, 0x8a2a22, DET.paint, { met: 90 });
}

// ---------------------------------------------------------------------------
// pictures painted on a canvas: room signs and notices
// ---------------------------------------------------------------------------
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const PAPERS = {
  map: (g, w, h) => {
    g.fillStyle = '#b9c8c4';
    g.fillRect(0, 0, w, h);
    const land = ['#a8a06a', '#b08a5a', '#8a9a62', '#a87a62'];
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 26; i++) {
      g.fillStyle = land[i % 4];
      g.beginPath();
      const x = w * (0.2 + 0.6 * r());
      const y = h * (0.15 + 0.7 * r());
      for (let k = 0; k < 9; k++) g.lineTo(x + Math.cos(k * 0.7) * w * (0.05 + r() * 0.09), y + Math.sin(k * 0.7) * h * (0.06 + r() * 0.1));
      g.fill();
    }
    g.strokeStyle = 'rgba(40,50,60,.35)';
    for (let i = 1; i < 8; i++) {
      g.strokeRect((w * i) / 8, 0, 0.5, h);
      g.strokeRect(0, (h * i) / 8, w, 0.5);
    }
  },
  notice: (g, w, h) => {
    g.fillStyle = '#7d5c38';
    g.fillRect(0, 0, w, h);
    const col = ['#d8d2be', '#c8b86a', '#c9d2d4', '#d0a894'];
    for (let i = 0; i < 9; i++) {
      const x = 14 + (i % 3) * (w / 3.1);
      const y = 12 + Math.floor(i / 3) * (h / 3.1);
      g.save();
      g.translate(x, y);
      g.rotate(((i * 37) % 9) / 90 - 0.05);
      g.fillStyle = col[i % 4];
      g.fillRect(0, 0, w / 3.8, h / 3.7);
      g.fillStyle = '#4a4a48';
      for (let k = 0; k < 5; k++) g.fillRect(6, 9 + k * 9, w / 5.4 - ((i + k) % 3) * 9, 2.5);
      g.restore();
    }
  },
  health: (g, w, h) => {
    g.fillStyle = '#c4cfc6';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#3f8574';
    g.fillRect(0, 0, w, h * 0.2);
    g.fillStyle = '#e8eee8';
    g.font = `700 ${h * 0.11}px sans-serif`;
    g.textAlign = 'center';
    g.fillText('LAVARSI LE MANI', w / 2, h * 0.145);
    for (let i = 0; i < 6; i++) {
      const x = w * (0.2 + (i % 3) * 0.3);
      const y = h * (0.4 + Math.floor(i / 3) * 0.32);
      g.fillStyle = '#8fb8ac';
      g.beginPath();
      g.arc(x, y, h * 0.11, 0, 7);
      g.fill();
      g.fillStyle = '#40605a';
      g.fillRect(x - 14, y - 4, 28, 9);
      g.fillRect(x - 4, y - 14, 9, 26);
      g.fillRect(x - 22, y + h * 0.13, 44, 3);
    }
  },
  poster: (g, w, h) => {
    g.fillStyle = '#23405a';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#c9a24a';
    g.font = `700 ${h * 0.15}px sans-serif`;
    g.textAlign = 'center';
    g.fillText('SILENZIO', w / 2, h * 0.42);
    g.fillStyle = '#c8c4b4';
    g.font = `500 ${h * 0.075}px sans-serif`;
    g.fillText('durante le lezioni', w / 2, h * 0.58);
    g.fillRect(w * 0.2, h * 0.7, w * 0.6, 2);
  },
};

// ---------------------------------------------------------------------------
export class NightWorld {
  /** quality: 'high' | 'medium' | 'low' | 'potato' */
  constructor(look, { quality = 'high', TEX = {}, decor = [] } = {}) {
    this.look = look;
    this.quality = quality;
    this.TEX = TEX;
    this.decor = decor;
    this.group = new THREE.Group();
    this.group.name = 'night_world';
    this.lampSpots = [];
    this.low = quality === 'low' || quality === 'potato';
    this.dead = false;
    loadSurfaces().catch?.(() => {});
    this._structure();
    this._signs();
    this._furniture();
    // built before the models arrived: draw the furniture again when they are here
    const kit = this.low ? 'props_lo' : 'props';
    if (!kitNow(kit) && !kitNow('props')) loadKit(kit).then(() => !this.dead && this._furniture(), () => {});
  }

  /** colours for the narrow archway of that tile: the walls of the place next to it */
  wallPaint(col, row) {
    const t = this.look.tiles.find((q) => q.col === col && q.row === row);
    const L = dimmed(t ? t.kind : 'storage');
    return [L.low[1], shade(L.trim, 1.2)];
  }

  _finish(b, cast) {
    b.finish(this.group, { detail: this.quality !== 'potato', pbr: !this.low });
    for (const m of b.meshes) {
      m.receiveShadow = !this.low && m.userData.layer !== 'glass';
      m.castShadow = cast && !this.low && m.userData.layer === 'inner';
      m.matrixAutoUpdate = false;
      if (m.userData.layer !== 'glass') m.material.color.setHex(cast ? 0xd2d2d2 : 0xf0f0f0);
    }
    return b;
  }

  // ---- walls, floors, ceilings --------------------------------------------
  _structure() {
    const { tiles, place, windows, doorways, lamps } = this.look;
    const b = new ChunkBatcher();
    const at = new Map(tiles.map((t) => [t.col + t.row * 100, t]));
    const box = (x0, y0, z0, x1, y1, z1, hex, det = 'flat', o) => b.box('main', x0, y0, z0, x1, y1, z1, hex, DET[det] || 0, o);
    for (const t of tiles) {
      const L = dimmed(t.kind);
      const x0 = t.col * T;
      const z0 = t.row * T;
      const [fd, c1, c2, size] = L.floor;
      // floor
      if (t.ch !== 'V') {
        if (c2 != null && !this.low) {
          const n = Math.max(1, Math.round(T / size));
          const s = T / n;
          for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) box(x0 + i * s, -0.05, z0 + j * s, x0 + (i + 1) * s, 0, z0 + (j + 1) * s, (i + j + (t.col + t.row) * n) % 2 ? c1 : c2, fd, { faces: F_PY });
        } else box(x0, -0.05, z0, x0 + T, 0, z0 + T, c1, fd, { faces: F_PY });
        box(x0, t.H, z0, x0 + T, t.H + 0.05, z0 + T, L.ceil[1], L.ceil[0], { faces: F_NY });
      }
      // walls: what you see from inside this tile
      for (const [side, [dx, dz, face]] of Object.entries(SIDES)) {
        const o = at.get(t.col + dx + (t.row + dz) * 100);
        const wall = (y0, y1, hex, det, out = 0, ao = 0) => {
          if (side === 'n') box(x0, y0, z0 - 0.1, x0 + T, y1, z0 + out, hex, det, { faces: face | (out ? F_PY | F_NY : 0), ao });
          else if (side === 's') box(x0, y0, z0 + T - out, x0 + T, y1, z0 + T + 0.1, hex, det, { faces: face | (out ? F_PY | F_NY : 0), ao });
          else if (side === 'w') box(x0 - 0.1, y0, z0, x0 + out, y1, z0 + T, hex, det, { faces: face | (out ? F_PY | F_NY : 0), ao });
          else box(x0 + T - out, y0, z0, x0 + T + 0.1, y1, z0 + T, hex, det, { faces: face | (out ? F_PY | F_NY : 0), ao });
        };
        if (o) {
          // the next space is lower: the wall goes on above it
          if (o.H < t.H - 0.05) wall(o.H, t.H, L.up[1], L.up[0]);
          continue;
        }
        const [ld, lc, lh] = L.low;
        const top = Math.min(lh, t.H);
        wall(0.12, top, lc, ld, 0, 0.42);
        if (top < t.H - 0.05) {
          wall(top, t.H, L.up[1], L.up[0]);
          wall(top - 0.05, top + 0.03, L.trim, 'wood', 0.035);
        }
        wall(0, 0.13, L.trim, 'wood', 0.03);
        wall(t.H - 0.1, t.H, shade(L.trim, 1.2), 'paint', 0.05);
      }
    }
    this._ceilings(box, b);
    for (const w of windows) this._window(b, w);
    for (const d of doorways) this._doorway(box, d);
    for (const l of lamps) this._lamp(b, l, place);
    this._finish(b, false);
    this.shell = b;
  }

  _ceilings(box, b) {
    if (this.quality === 'potato') return;
    // one pass per room: panels, beams or pipes, depending on the place
    const done = new Set();
    const { tiles } = this.look;
    const rooms = new Map();
    for (const t of tiles) {
      const k = `${t.kind}|${t.H}`;
      if (!rooms.has(k)) rooms.set(k, []);
      rooms.get(k).push(t);
    }
    void done;
    for (const list of rooms.values()) for (const t of list) {
      if (t.ch === 'V' || t.ch === 'a') continue;
      const L = dimmed(t.kind);
      const x0 = t.col * T;
      const z0 = t.row * T;
      const y = t.H;
      if (L.lamp === 'neon' && L.ceil[0] === 'plaster') {
        // hanging panels in a thin metal grid; now and then one is missing
        for (let i = 0; i < 4; i++) {
          box(x0 + i, y - 0.018, z0, x0 + i + 0.03, y, z0 + T, 0x8c8f8c, 'flat', { faces: F_NY | F_PX | F_NX });
          if (i % 2 === 0) box(x0, y - 0.018, z0 + i, x0 + T, y, z0 + i + 0.03, 0x8c8f8c, 'flat', { faces: F_NY | F_PZ | F_NZ });
        }
        const h = (t.col * 73 + t.row * 37) % 23;
        if (h < 3) box(x0 + h + 0.03, y - 0.004, z0 + 0.03, x0 + h + 1, y, z0 + 2, 0x0c0d0e, 'flat', { faces: F_NY });
        else if (h < 6) box(x0 + h - 3 + 0.03, y - 0.006, z0 + 2.03, x0 + h - 2, y, z0 + 4, shade(L.ceil[1], 0.55), 'plaster', { faces: F_NY });
      } else if (L.lamp === 'industrial') {
        if (t.row % 2 === 0) box(x0, y - 0.3, z0 + 1.85, x0 + T, y, z0 + 2.15, 0x4a4640, 'metal', { faces: F_NY | F_PZ | F_NZ, met: 110 });
        if (y < 5) {
          const pipe = (dz, r, hex) => b.geo('main', new THREE.CylinderGeometry(r, r, T, this.low ? 6 : 10, 1, true).rotateZ(Math.PI / 2).translate(x0 + T / 2, y - 0.42 - r, z0 + dz), hex, DET.paint, 0, 120);
          if (t.kind.startsWith('hall') ? t.row % 13 === 6 || t.row === 24 : t.row % 3 === 0) {
            pipe(0.4, 0.1, 0x7a4a34);
            pipe(0.72, 0.07, 0x4a6a72);
          }
        }
      } else if (L.lamp !== 'neon' && L.lamp !== 'bulb' && L.lamp !== 'spot' && (t.col + 1) % 2 === 0) {
        box(x0 + 1.86, y - 0.22, z0, x0 + 2.14, y, z0 + T, shade(L.trim, 1.35), 'wood', { faces: F_NY | F_PX | F_NX });
      }
    }
  }

  _window(b, w) {
    const ax = w.side === 'n' || w.side === 's';
    const s = w.side === 'n' || w.side === 'w' ? 1 : -1;
    // local: a = along the wall, o = out of the wall into the room
    const box = (a0, y0, o0, a1, y1, o1, hex, det = 'flat', o = {}) => {
      const A = ax ? w.x : w.z;
      const B = ax ? w.z : w.x;
      const p0 = Math.min(B + s * o0, B + s * o1);
      const p1 = Math.max(B + s * o0, B + s * o1);
      if (ax) b.box('main', A + a0, y0, p0, A + a1, y1, p1, hex, DET[det] || 0, o);
      else b.box('main', p0, y0, A + a0, p1, y1, A + a1, hex, DET[det] || 0, o);
    };
    const L = dimmed(w.kind);
    const h = w.w / 2;
    const { y0, y1 } = w;
    // night sky behind the glass: lighter below, a bit of haze
    const n = 4;
    for (let i = 0; i < n; i++) box(-h, y0 + ((y1 - y0) * i) / n, -0.02, h, y0 + ((y1 - y0) * (i + 1)) / n, 0.012, [0x33496b, 0x2b4066, 0x24385c, 0x1e3052][i], 'flat', { emi: 26 });
    const frame = shade(L.trim, 1.5);
    box(-h - 0.09, y0 - 0.02, 0, -h, y1 + 0.09, 0.07, frame, 'wood');
    box(h, y0 - 0.02, 0, h + 0.09, y1 + 0.09, 0.07, frame, 'wood');
    box(-h, y1, 0, h, y1 + 0.09, 0.07, frame, 'wood');
    box(-h - 0.14, y0 - 0.07, 0, h + 0.14, y0, 0.16, frame, 'wood');
    box(-0.025, y0, 0.01, 0.025, y1, 0.05, frame, 'wood');
    for (let y = y0 + 0.75; y < y1 - 0.3; y += 0.78) box(-h, y - 0.02, 0.01, h, y + 0.02, 0.045, frame, 'wood');
    if (w.broken) {
      // boards nailed across
      for (let i = 0; i < 3; i++) box(-h - 0.12, y0 + 0.2 + i * 0.52, 0.07, h + 0.12, y0 + 0.37 + i * 0.52, 0.1, [0x7a5a38, 0x6a4c2e, 0x856340][i], 'planks');
    } else {
      this.beams = this.beams || [];
      this.beams.push([w, ax, s, h]);
      if (/principal|foyer|hall_theatre|lobby|hall_hotel|restaurant|bedrooms|banquet|library|office/.test(w.kind)) {
        const c = { foyer: 0x7a1f2a, hall_theatre: 0x7a1f2a, principal: 0x4a5a3a, library: 0x5a4a32, office: 0x4a545c }[w.kind] || 0x7a5a3a;
        for (const q of [-1, 1]) for (let i = 0; i < 4; i++) box(q * (h + 0.16) + (q > 0 ? -i * 0.1 - 0.09 : i * 0.1), Math.max(0.35, y0 - 0.75), 0.08 + (i % 2) * 0.04, q * (h + 0.16) + (q > 0 ? -i * 0.1 : i * 0.1 + 0.09), y1 + 0.16, 0.13 + (i % 2) * 0.04, i % 2 ? c : shade(c, 0.8), 'fabric');
        box(-h - 0.3, y1 + 0.14, 0.07, h + 0.3, y1 + 0.19, 0.19, 0x8a7038, 'paint', { met: 120 });
      }
    }
  }

  _doorway(box, d) {
    const L = dimmed(d.kind);
    const q = (a0, y0, o0, a1, y1, o1, hex, det, o) => (d.vert ? box(d.x + a0, y0, d.z + Math.min(o0, o1), d.x + a1, y1, d.z + Math.max(o0, o1), hex, det, o) : box(d.x + Math.min(o0, o1), y0, d.z + a0, d.x + Math.max(o0, o1), y1, d.z + a1, hex, det, o));
    const t = 0.12;
    const [ld, lc, lh] = L.low;
    for (const s of [-1, 1]) {
      const a0 = s < 0 ? -2 : 1.3;
      q(a0, 0, -t, a0 + 0.7, Math.min(lh, 3.08), t, lc, ld, { ao: 0.3 });
      if (lh < 3) q(a0, lh, -t, a0 + 0.7, 3.8, t, L.up[1], L.up[0]);
      q(s * 1.3 - 0.07, 0, -t - 0.03, s * 1.3 + 0.07, 3.12, t + 0.03, shade(L.trim, 1.3), 'wood');
      // leaf, open against the side
      const k = d.inward;
      q(s * 1.34 - 0.03, 0.02, k * 0.14, s * 1.34 + 0.03, 3.02, k * 1.42, shade(L.low[1], 0.75), 'paint');
      q(s * 1.34 - 0.036, 1.55, k * 0.45, s * 1.34 + 0.036, 2.55, k * 1.1, 0x6a8a94, 'flat', { met: 120 });
      q(s * 1.34 - 0.07, 1.0, k * 1.24, s * 1.34 + 0.07, 1.16, k * 1.3, 0xb0a070, 'flat', { met: 220 });
    }
    q(-1.3, 3.06, -t, 1.3, 3.8, t, L.up[1], L.up[0]);
    q(-1.37, 3.02, -t - 0.03, 1.37, 3.14, t + 0.03, shade(L.trim, 1.3), 'wood');
  }

  // the body of the lamp is fixed; the part that shines is its own mesh, because it flickers
  _lamp(b, l, place) {
    const { x, z, H } = l;
    const cyl = (r0, r1, h, y, hex, met = 90, px = x, pz = z) => b.geo('main', new THREE.CylinderGeometry(r0, r1, h, this.low ? 8 : 14).translate(px, y, pz), hex, DET.flat, 0, met);
    let y = H - 0.1;
    let geo;
    if (l.type === 'neon') {
      const w = l.along ? 0.72 : 0.17;
      const d = l.along ? 0.17 : 0.72;
      b.box('main', x - w - 0.05, H - 0.09, z - d - 0.05, x + w + 0.05, H, z + d + 0.05, 0x9a9e9c, DET.paint, { faces: 63 & ~F_PY, met: 60 });
      geo = new THREE.BoxGeometry(w * 2, 0.03, d * 2);
      y = H - 0.1;
    } else if (l.type === 'pendant') {
      y = Math.max(2.75, H - 1.05);
      cyl(0.012, 0.012, H - y, (H + y) / 2, 0x1c1a18);
      cyl(0.05, 0.26, 0.2, y + 0.1, 0x3a5a4a, 60);
      geo = new THREE.SphereGeometry(0.085, 10, 8);
    } else if (l.type === 'chandelier') {
      y = Math.max(3, H - 1.7);
      cyl(0.02, 0.02, H - y, (H + y) / 2, 0x9a7a34, 200);
      cyl(0.09, 0.05, 0.4, y + 0.1, 0xa8843a, 200);
      const parts = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const px = x + Math.cos(a) * 0.62;
        const pz = z + Math.sin(a) * 0.62;
        const g = new THREE.CylinderGeometry(0.014, 0.014, 0.62, 5).rotateZ(Math.PI / 2).translate(0.31, 0, 0).rotateY(-a).translate(x, y, z);
        b.geo('main', g, 0xa8843a, DET.flat, 0, 200);
        cyl(0.055, 0.02, 0.05, y + 0.03, 0xa8843a, 200, px, pz);
        parts.push(new THREE.CylinderGeometry(0.018, 0.022, 0.13, 6).translate(px - x, 0.11, pz - z));
      }
      geo = mergeAll(parts);
    } else if (l.type === 'industrial') {
      y = Math.max(3.15, H - 1.4);
      cyl(0.02, 0.02, H - y, (H + y) / 2, 0x2a2c2e, 160);
      cyl(0.09, 0.32, 0.22, y + 0.13, 0x5a6058, 150);
      geo = new THREE.CylinderGeometry(0.2, 0.2, 0.04, 14);
    } else if (l.type === 'spot') {
      y = 5.4;
      geo = new THREE.SphereGeometry(0.06, 8, 6);
    } else {
      y = H - 0.55;
      cyl(0.008, 0.008, H - y, (H + y) / 2, 0x141414);
      cyl(0.03, 0.03, 0.07, y + 0.07, 0x2a2622);
      geo = new THREE.SphereGeometry(0.06, 10, 8);
    }
    const mat = new THREE.MeshBasicMaterial({ color: 0x1a1616 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    this.group.add(mesh);
    this.lampSpots.push({ x, y: Math.min(y, H) - 0.28, z, baseX: x, baseZ: z, baseY: y, fixture: mesh, fixtureMat: mat, color: place.lamp, big: l.type === 'chandelier' || H > 5, H });
  }

  // ---- signs, papers on the walls, moonlight on the floor ------------------
  _signs() {
    const { signs, posters } = this.look;
    if (signs.length) {
      const rowH = 64;
      const texts = [...new Set(signs.map((s) => s.text))];
      const tex = canvasTex(512, rowH * texts.length, (g) => {
        texts.forEach((t, i) => {
          const out = t === 'USCITA';
          g.fillStyle = out ? '#0d5a34' : '#1d2a33';
          g.fillRect(0, i * rowH, 512, rowH);
          g.strokeStyle = out ? '#6fd49a' : '#8f8a72';
          g.lineWidth = 3;
          g.strokeRect(5, i * rowH + 5, 502, rowH - 10);
          g.fillStyle = out ? '#c4f5d8' : '#ddd6bd';
          let fs = 34;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          do g.font = `600 ${fs--}px "Barlow Condensed", "Arial Narrow", sans-serif`;
          while (g.measureText(t).width > 460 && fs > 16);
          g.fillText(t, 256, i * rowH + rowH / 2 + 2);
        });
      });
      const pos = [];
      const uv = [];
      const idx = [];
      for (const s of signs) {
        const i = texts.indexOf(s.text);
        const c = Math.cos(s.rot);
        const q = Math.sin(s.rot);
        const w = 1.0;
        const h = 0.15;
        const n = pos.length / 3;
        for (const [a, y] of [[-w, -h], [w, -h], [w, h], [-w, h]]) pos.push(s.x + a * c + q * 0.06, s.y + y, s.z - a * q + c * 0.06);
        const v0 = 1 - (i + 1) / texts.length;
        const v1 = 1 - i / texts.length;
        uv.push(0, v0, 1, v0, 1, v1, 0, v1);
        idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      this.group.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, color: 0x8a8a8a })));
    }
    const mats = new Map();
    const TX = { stage: 'poster_ziobenni_stage', gtg: 'poster_gtg_cover', smile: 'poster_fng_smile', votozero: 'poster_votozero', dark: 'poster_fng_dark' };
    for (const p of posters) {
      let m = mats.get(p.tex);
      if (!m) {
        const map = PAPERS[p.tex] ? canvasTex(384, 288, PAPERS[p.tex]) : this.TEX[TX[p.tex]];
        if (!map) continue;
        m = new THREE.MeshStandardMaterial({ map, roughness: 0.8 });
        mats.set(p.tex, m);
      }
      const wide = PAPERS[p.tex] ? 1.6 : p.tex === 'smile' || p.tex === 'dark' ? 1.7 : 0.95;
      const tall = PAPERS[p.tex] ? 1.2 : p.tex === 'smile' || p.tex === 'dark' ? 1 : 1.4;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wide, tall), m);
      const o = -0.09; // back onto the wall
      mesh.position.set(p.x + Math.sin(p.rot) * o, p.y, p.z + Math.cos(p.rot) * o);
      mesh.rotation.y = p.rot;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    // moonlight that falls through the windows
    if (this.beams?.length && this.quality !== 'potato') {
      const tex = canvasTex(64, 128, (g, w, h) => {
        const G = g.createLinearGradient(0, 0, 0, h);
        G.addColorStop(0, 'rgba(150,180,235,.75)');
        G.addColorStop(1, 'rgba(150,180,235,0)');
        g.fillStyle = '#000';
        g.fillRect(0, 0, w, h);
        g.fillStyle = G;
        for (let c = 0; c < 2; c++) for (let r = 0; r < 3; r++) g.fillRect(6 + c * 28, 5 + r * 41, 23, 35);
      });
      const pos = [];
      const uv = [];
      const idx = [];
      for (const [w, ax, s, h] of this.beams) {
        const n = pos.length / 3;
        const B = ax ? w.z : w.x;
        const A = ax ? w.x : w.z;
        for (const [a, o] of [[-h, 0.5], [h, 0.5], [h + 0.9, 3.1], [-h + 0.9, 3.1]]) ax ? pos.push(A + a, 0.018, B + s * o) : pos.push(B + s * o, 0.018, A + a);
        uv.push(0, 1, 1, 1, 1, 0, 0, 0);
        idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, color: 0x3a4a6a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      m.renderOrder = 1;
      this.group.add(m);
    }
  }

  // ---- furniture -------------------------------------------------------------
  _furniture() {
    if (this.stuff) {
      for (const m of this.stuff.meshes) {
        this.group.remove(m);
        m.geometry.dispose();
      }
      this.stuff.materials.forEach((m) => m.dispose());
    }
    const b = new ChunkBatcher();
    b.lo = this.low;
    const { props, boxes, cyls } = this.look;
    for (const p of props) b.model('inner', p.part, p.x, p.y, p.z, p.rot, p.s, p.colors);
    for (const [x0, y0, z0, x1, y1, z1, hex, det, emi, met] of boxes) b.box('inner', x0, y0, z0, x1, y1, z1, hex, DET[det] || 0, { emi, met });
    for (const [x, y, z, r0, r1, len, hex, axis, det, emi, met] of cyls) {
      const big = Math.max(r0, r1) > 0.4;
      const g = new THREE.CylinderGeometry(r0, r1, len, this.low ? (big ? 14 : 6) : big ? 32 : 10);
      if (axis === 'x') g.rotateZ(Math.PI / 2);
      else if (axis === 'z') g.rotateX(Math.PI / 2);
      b.geo('inner', g.translate(x, y, z), hex, DET[det] || 0, emi, met);
    }
    for (const d of this.decor) looseShape(b, d);
    this._finish(b, true);
    this.stuff = b;
  }

  /** hide what the dark hides anyway */
  cull(x, z, far) {
    for (const b of [this.shell, this.stuff]) for (const m of b.meshes) {
      const s = m.geometry.boundingSphere;
      m.visible = Math.hypot(s.center.x - x, s.center.z - z) - s.radius < (m.userData.layer === 'main' ? far * 1.25 : far);
    }
  }

  dispose() {
    this.dead = true;
    this.group.traverse((o) => {
      o.geometry?.dispose();
      if (o.material) {
        if (o.material.map && o.material.map.isCanvasTexture) o.material.map.dispose();
        o.material.dispose();
      }
    });
    this.group.removeFromParent();
  }
}

function mergeAll(list) {
  let n = 0;
  let k = 0;
  for (const g of list) {
    n += g.attributes.position.count;
    k += g.index.count;
  }
  const pos = new Float32Array(n * 3);
  const idx = new Uint16Array(k);
  let a = 0;
  let i = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, a * 3);
    for (let q = 0; q < g.index.count; q++) idx[i++] = g.index.getX(q) + a;
    a += g.attributes.position.count;
    g.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}
