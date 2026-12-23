// ============================================================================
// CALVANICO ROYALE — the island: baked height field with lake and river, sea,
// roads and bridges, city blocks, villages, castle, harbour, fun fair... Every
// wall panel, window, roof, lamp, car, sofa and tree is a "piece" with its own
// hit points that can be broken (same ids on every client: the world only
// depends on the seed). Collision is made of boxes in a spatial hash; sloped
// boxes carry a height function (`hf`).
// ============================================================================
import * as THREE from 'three';
import { ROYALE_POIS, ROYALE_MAP_SIZE, mulberry32 } from './royale_data.js';
import { ChunkBatcher, DET, F_ALL, F_NY, F_PY } from './royale_batch.js';
import { batchCar, buildCarMesh, carBoxes, CAR_PAINTS, CAR_TYPES } from './royale_cars.js';
import { HouseMixin, LH } from './royale_houses.js';
import { SURF_GLSL, surfaceUniforms, FOLIAGE } from './surfaces.js';
import { cachedTree, bushGeometry, tuftGeometry, foliageMaterial, wind } from './flora.js';

const CELL = 8;
const KEY = 8192;
const cellKey = (c, r) => (c + 512) * KEY + (r + 512);

// city layout: n x n blocks of BLOCK metres divided by STREET-wide roads (everything on the 5 m building grid)
const STREET = 10;
const BLOCK = 25;
const PITCH = STREET + BLOCK;
const CITY_N = { piazza: 4, pizzeria: 2, chiesa: 2 };

// hit points by piece kind
export const PIECE_HP = {
  wall: 170, glass: 12, roof: 200, slab: 240, stairs: 220, furn: 60, lamp: 70, fence: 50, hedge: 40,
  tree: 130, rock: 320, car: 400, crate: 90, metal: 260, stone: 420, sign: 40,
};

function smooth01(t) {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return c * c * (3 - 2 * c);
}

export function coastRadius(theta) {
  let bay = Math.abs(theta - 0.785);
  bay = Math.exp(-(bay * bay) / 0.03);
  return 520 + 26 * Math.sin(3 * theta + 0.7) + 18 * Math.sin(5 * theta + 2.1) + 10 * Math.sin(11 * theta + 0.3) - 44 * bay;
}

function rawHeight(x, z) {
  const d = Math.hypot(x, z);
  const edge = coastRadius(Math.atan2(z, x)) - d;
  const land = smooth01(edge / 62);
  const hills =
    6 +
    7 * Math.sin(x * 0.0061 + 1.3) * Math.cos(z * 0.0053 + 0.4) +
    4 * Math.sin(x * 0.013 + z * 0.009) +
    2.2 * Math.sin(x * 0.031 - z * 0.027) +
    0.9 * Math.sin(x * 0.071 + z * 0.063);
  const mountain = 48 * Math.exp(-((x + 265) ** 2 + (z + 255) ** 2) / (2 * 88 * 88));
  const crag = 26 * Math.exp(-((x + 365) ** 2 + (z + 235) ** 2) / (2 * 42 * 42)) * (0.75 + 0.25 * Math.sin(x * 0.12) * Math.cos(z * 0.1));
  const ridge = 16 * Math.exp(-((x + 60) ** 2 + (z + 455) ** 2) / (2 * 55 * 55));
  const hillE = 20 * Math.exp(-((x - 400) ** 2 + (z + 60) ** 2) / (2 * 50 * 50));
  const hillS = 17 * Math.exp(-((x - 190) ** 2 + (z - 390) ** 2) / (2 * 48 * 48));
  const pit = -12 * Math.exp(-((x + 350) ** 2 + (z - 140) ** 2) / (2 * 34 * 34));
  const h = 0.5 + hills + mountain + crag + ridge + hillE + hillS + pit;
  // no puddles in the middle of the island
  const dry = h > 5 ? h : 2.6 + 2.4 * Math.exp((h - 5) / 2.4);
  return -9 + land * (9 + dry);
}

// lake and the river that leaves it
const LAKE = { x: 5, z: 160, r: 30 };
const RIVER = [[5, 160], [-14, 215], [-34, 262], [-20, 318], [14, 368], [8, 430], [30, 580]];
function waterDist(x, z) {
  let best = Math.hypot(x - LAKE.x, (z - LAKE.z) * 1.1) - LAKE.r - 3 * Math.sin(Math.atan2(z - LAKE.z, x - LAKE.x) * 3);
  for (let i = 0; i < RIVER.length - 1; i++) {
    const [ax, az] = RIVER[i];
    const [bx, bz] = RIVER[i + 1];
    const ex = bx - ax;
    const ez = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)));
    const d = Math.hypot(x - ax - ex * t, z - az - ez * t) - 5.5 - i * 0.5;
    if (d < best) best = d;
  }
  return best;
}

const POI_TARGET = ROYALE_POIS.map((p) => {
  const n = CITY_N[p.id] || 0;
  const half = n ? (n * PITCH) / 2 + STREET / 2 : 0;
  // storeys of the houses line up with what players build: heights are multiples of one level
  const h = p.kind === 'lake' || p.kind === 'harbor' ? LH : Math.max(1, Math.round(rawHeight(p.x, p.z) / LH)) * LH;
  return { ...p, h, n, half, flat: n ? half * 1.42 + 3 : p.r - 2 };
});
const poiById = Object.fromEntries(POI_TARGET.map((p) => [p.id, p]));

function exactHeight(x, z) {
  let h = rawHeight(x, z);
  for (const p of POI_TARGET) {
    const dx = x - p.x;
    const dz = z - p.z;
    const R = p.flat + 40;
    const d2 = dx * dx + dz * dz;
    if (d2 > R * R) continue;
    h += (p.h - h) * smooth01((R - Math.sqrt(d2)) / 40);
  }
  const w = waterDist(x, z);
  if (w < 22 && h > -2.2) h = -2.2 + (h + 2.2) * smooth01((w + 5) / 27);
  return h;
}

// ---------------------------------------------------------------- roads: centre lines, levelled before the ground is baked
const ROAD_LINKS = [
  ['piazza', 'scuola'], ['piazza', 'benzina'], ['benzina', 'pizzeria'], ['pizzeria', 'chiesa'], ['chiesa', 'scuola'], ['chiesa', 'faro'], ['chiesa', 'centrale'], ['pizzeria', 'centrale'],
  ['scuola', 'campeggio'], ['campeggio', 'castello'], ['scuola', 'villette'], ['villette', 'stadio'], ['villette', 'castello'], ['villette', 'cava'], ['cava', 'lunapark'], ['lunapark', 'scuola'],
  ['lunapark', 'fattoria'], ['fattoria', 'officina'], ['officina', 'piazza'], ['officina', 'porto'], ['porto', 'benzina'], ['cava', 'fattoria'],
];
const ROAD_STOP = { scuola: 44, castello: 34, cava: 30, porto: 26, fattoria: 32, benzina: 17, villette: 12, officina: 26, faro: 14, lunapark: 44, campeggio: 14, centrale: 30, stadio: 46, lago: 30 };
const ROAD_HW = 3.6;
let ROADS = null;
function planRoads() {
  ROADS = [];
  const inside = (p, x, z) => (p.n ? Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) < p.half - 1 : Math.hypot(x - p.x, z - p.z) < (ROAD_STOP[p.id] || 10));
  for (const [ia, ib] of ROAD_LINKS) {
    const a = poiById[ia];
    const b = poiById[ib];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const L = Math.hypot(dx, dz);
    const nx = -dz / L;
    const nz = dx / L;
    const n = Math.ceil(L / 4);
    let run = [];
    const flush = () => {
      if (run.length > 3) {
        // gentle slopes, and a level deck over the water
        for (const p of run) p.h = p.t < 1.5 ? 2.3 : p.t;
        for (let k = 0; k < 16; k++) {
          const h = run.map((p) => p.h);
          for (let i = 1; i < run.length - 1; i++) run[i].h = (h[i - 1] + h[i] * 2 + h[i + 1]) / 4;
        }
        ROADS.push(run);
      }
      run = [];
    };
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const bend = Math.sin(t * Math.PI) * Math.sin(L * 0.013) * 22 + Math.sin(t * Math.PI * 2) * 7;
      const x = a.x + dx * t + nx * bend;
      const z = a.z + dz * t + nz * bend;
      if (POI_TARGET.some((p) => inside(p, x, z))) {
        flush();
        continue;
      }
      run.push({ x, z, t: exactHeight(x, z), h: 0 });
    }
    flush();
  }
}

// The height function costs a dozen trig calls and used to run thousands of
// times per frame (rays, feet, bots): bake it once into a 3 m grid.
const HF_STEP = 3;
const HF_HALF = ROYALE_MAP_SIZE / 2 + 210;
const HF_N = Math.floor((HF_HALF * 2) / HF_STEP) + 1;
let HF = null;
function bakeHeights() {
  planRoads();
  const F = new Float32Array(HF_N * HF_N);
  for (let j = 0; j < HF_N; j++) {
    const z = -HF_HALF + j * HF_STEP;
    for (let i = 0; i < HF_N; i++) F[j * HF_N + i] = exactHeight(-HF_HALF + i * HF_STEP, z);
  }
  // level the ground under the roads
  const near = new Map();
  for (const r of ROADS) {
    for (const p of r) {
      if (p.t < 1.5) continue;
      const i0 = Math.round((p.x + HF_HALF) / HF_STEP);
      const j0 = Math.round((p.z + HF_HALF) / HF_STEP);
      for (let j = j0 - 5; j <= j0 + 5; j++) {
        for (let i = i0 - 5; i <= i0 + 5; i++) {
          const d = Math.hypot(i * HF_STEP - HF_HALF - p.x, j * HF_STEP - HF_HALF - p.z);
          if (d > 14) continue;
          const k = j * HF_N + i;
          const o = near.get(k);
          if (!o || d < o[0]) near.set(k, [d, p.h]);
        }
      }
    }
  }
  for (const [k, [d, h]] of near) F[k] += (h - F[k]) * smooth01((14 - d) / 7);
  HF = F;
}

export function terrainHeight(x, z) {
  if (!HF) bakeHeights();
  const fx = (x + HF_HALF) / HF_STEP;
  const fz = (z + HF_HALF) / HF_STEP;
  if (!(fx >= 0 && fz >= 0 && fx < HF_N - 1 && fz < HF_N - 1)) return -9;
  const i = fx | 0;
  const j = fz | 0;
  const u = fx - i;
  const v = fz - j;
  const k = j * HF_N + i;
  return (HF[k] * (1 - u) + HF[k + 1] * u) * (1 - v) + (HF[k + HF_N] * (1 - u) + HF[k + HF_N + 1] * u) * v;
}

export function isLand(x, z) {
  return terrainHeight(x, z) > 0.8;
}

// ---------------------------------------------------------------------------
// shop signs: one small atlas for the whole island
// ---------------------------------------------------------------------------
const SIGNS = [
  ['PIZZERIA ZIO BENNI', '#b91c1c', '#fff7ed'], ['BAR CALVANICO', '#14532d', '#fef9c3'], ['FARMACIA', '#ffffff', '#15803d'],
  ['ALIMENTARI', '#1e3a8a', '#fef08a'], ['TABACCHI', '#0b2a6b', '#ffffff'], ['EDICOLA', '#f59e0b', '#1f2937'],
  ['MUNICIPIO', '#e7e5e4', '#44403c'], ['BANCA IRNO', '#0f766e', '#ecfeff'], ['SCUOLA CALVANICO', '#fef3c7', '#7c2d12'],
  ['OFFICINA GP', '#111827', '#f5c518'], ['CINEMA FREDDIE', '#7f1d1d', '#fde047'], ['GELATERIA', '#fbcfe8', '#9d174d'],
  ['HOTEL IRNO', '#312e81', '#e0e7ff'], ['PANIFICIO', '#92400e', '#fff7ed'], ['FERRAMENTA', '#374151', '#fb923c'], ['BENZINA', '#dc2626', '#ffffff'],
  ['LUNA PARK FREDDIE', '#4c1d95', '#fde047'], ['STADIO IRNO', '#0b3d2e', '#ffffff'], ['CENTRALE CALVANICO', '#1f2937', '#fbbf24'], ['CAMPEGGIO', '#3f2a14', '#fde68a'],
  ['PORTO VECCHIO', '#0c2a43', '#ffffff'], ['FATTORIA GAUDIERI', '#5a1f14', '#fff7ed'], ['LIBRERIA', '#3b2a20', '#fef3c7'], ['BARBIERE', '#111827', '#e5e7eb'],
];

function makeSignAtlas() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const g = c.getContext('2d');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  SIGNS.forEach(([t, bg, fg], i) => {
    const x = (i % 2) * 512;
    const y = Math.floor(i / 2) * 64;
    g.fillStyle = bg;
    g.fillRect(x, y, 512, 64);
    g.strokeStyle = fg;
    g.lineWidth = 3;
    g.strokeRect(x + 5, y + 5, 502, 54);
    g.fillStyle = fg;
    let s = 40;
    do g.font = `900 ${s--}px "Arial Black", Arial, sans-serif`;
    while (g.measureText(t).width > 470);
    g.fillText(t, x + 256, y + 34);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ---------------------------------------------------------------------------
// world
// ---------------------------------------------------------------------------
export class RoyaleIsland {
  heightAt(x, z) {
    return terrainHeight(x, z);
  }

  constructor({ seed = 1, quality = 'medium', isMobile = false } = {}) {
    this.seed = seed >>> 0;
    this.quality = quality;
    this.isMobile = isMobile;
    this.group = new THREE.Group();
    this.group.name = 'royale_island';
    this.boxes = [];
    this.grid = new Map();
    this.stamp = 0;
    this.pieces = [];
    this.structures = [];
    this.cars = []; // {id (piece id), x, y, z, yaw, type, paint}
    this.lootSpots = []; // {x,y,z, indoor}
    this.chestSpots = []; // {x,y,z, ry}
    this.ammoBoxSpots = [];
    this.buildingRects = []; // minimap
    this.streetRects = []; // minimap
    this.roads = [];
    this.trees = [];
    this.rnd = mulberry32(this.seed ^ 0x9e3779b9);
    this.batch = new ChunkBatcher();
    this.batch.lo = isMobile || quality === 'potato' || quality === 'low';
    this.signs = [];
    this._piece = null;
    this._struct = null;
    this._near = [];
    this.roadSegs = [];
    this._build();
  }

  // ---------------- pieces -----------------
  // Everything emitted inside fn() (visuals, boxes, signs) belongs to one breakable piece
  piece(kind, color, fn, { hp = 0, level = 0, wall = false } = {}) {
    const prev = this._piece;
    const p = {
      id: this.pieces.length, kind, color, hp: hp || PIECE_HP[kind] || 150, maxHp: 0, level, wall,
      boxes: [], ranges: [], struct: this._struct, dead: false, x: 0, y: 0, z: 0, size: 1,
    };
    p.maxHp = p.hp;
    this.pieces.push(p);
    this._piece = p;
    this.batch.piece = p;
    fn(p);
    this._piece = prev;
    this.batch.piece = prev;
    if (p.boxes.length) {
      let a = Infinity, b = Infinity, c = Infinity, d = -Infinity, e = -Infinity, f = -Infinity;
      for (const q of p.boxes) {
        a = Math.min(a, q.minX); b = Math.min(b, q.minY); c = Math.min(c, q.minZ);
        d = Math.max(d, q.maxX); e = Math.max(e, q.maxY); f = Math.max(f, q.maxZ);
      }
      p.x = (a + d) / 2; p.y = (b + e) / 2; p.z = (c + f) / 2;
      p.size = Math.max(d - a, e - b, f - c);
    }
    if (this._struct) this._struct.pieces.push(p.id);
    return p;
  }

  // Breaks one piece: hides its geometry and frees its collision. Returns the piece (or null)
  breakPiece(id) {
    const p = this.pieces[id];
    if (!p || p.dead) return null;
    p.dead = true;
    p.hp = 0;
    for (const b of p.boxes) this.removeBox(b);
    ChunkBatcher.collapse(p);
    if (p.tree) this._hideTree(p.tree);
    this.version = (this.version || 0) + 1;
    return p;
  }

  // Pieces left without support after `id` broke: everything above a storey that lost most of its walls
  unsupportedBy(id) {
    const p = this.pieces[id];
    const s = p?.struct;
    if (!s) return [];
    // furniture falls with the floor it stands on
    if (p.carry) return p.carry.filter((q) => !this.pieces[q].dead);
    if (!p.wall) return [];
    let alive = 0;
    let total = 0;
    for (const q of s.pieces) {
      const w = this.pieces[q];
      if (w.wall && w.level === p.level) {
        total++;
        if (!w.dead) alive++;
      }
    }
    if (!total || alive / total > 0.38) return [];
    const out = [];
    for (const q of s.pieces) {
      const w = this.pieces[q];
      if (!w.dead && w.level > p.level) out.push(q);
    }
    return out;
  }

  piecesInSphere(x, y, z, r) {
    const found = [];
    const seen = ++this.stamp;
    for (let c = Math.floor((x - r) / CELL); c <= Math.floor((x + r) / CELL); c++) {
      for (let q = Math.floor((z - r) / CELL); q <= Math.floor((z + r) / CELL); q++) {
        const arr = this.grid.get(cellKey(c, q));
        if (!arr) continue;
        for (const b of arr) {
          if (b.st === seen || !b.piece || b.piece.dead) continue;
          b.st = seen;
          const dx = Math.max(b.minX - x, 0, x - b.maxX);
          const dy = Math.max(b.minY - y, 0, y - b.maxY);
          const dz = Math.max(b.minZ - z, 0, z - b.maxZ);
          const d = Math.hypot(dx, dy, dz);
          if (d > r) continue;
          const e = found.find((f) => f.piece === b.piece);
          if (e) e.dist = Math.min(e.dist, d);
          else found.push({ piece: b.piece, dist: d });
        }
      }
    }
    return found;
  }

  // ---------------- collision -----------------
  addBox(minX, minY, minZ, maxX, maxY, maxZ, tag = 'solid') {
    const b = { minX, minY, minZ, maxX, maxY, maxZ, tag, id: this.boxes.length, st: 0, piece: this._piece };
    this.boxes.push(b);
    if (this._piece) this._piece.boxes.push(b);
    this._gridInsert(b);
    return b;
  }

  _gridInsert(b) {
    const c1 = Math.floor(b.maxX / CELL);
    const r1 = Math.floor(b.maxZ / CELL);
    for (let c = Math.floor(b.minX / CELL); c <= c1; c++) {
      for (let r = Math.floor(b.minZ / CELL); r <= r1; r++) {
        const k = cellKey(c, r);
        const arr = this.grid.get(k);
        if (arr) arr.push(b);
        else this.grid.set(k, [b]);
      }
    }
  }

  removeBox(b) {
    const c1 = Math.floor(b.maxX / CELL);
    const r1 = Math.floor(b.maxZ / CELL);
    for (let c = Math.floor(b.minX / CELL); c <= c1; c++) {
      for (let r = Math.floor(b.minZ / CELL); r <= r1; r++) {
        const arr = this.grid.get(cellKey(c, r));
        const i = arr ? arr.indexOf(b) : -1;
        if (i >= 0) {
          arr[i] = arr[arr.length - 1];
          arr.pop();
        }
      }
    }
  }

  // Reused array: copy it if you need to keep it
  boxesNear(x, z, rad = 2) {
    const out = this._near;
    out.length = 0;
    const c0 = Math.floor((x - rad) / CELL);
    const c1 = Math.floor((x + rad) / CELL);
    const r0 = Math.floor((z - rad) / CELL);
    const r1 = Math.floor((z + rad) / CELL);
    if (c0 === c1 && r0 === r1) {
      const arr = this.grid.get(cellKey(c0, r0));
      return arr || out;
    }
    const s = ++this.stamp;
    for (let c = c0; c <= c1; c++) {
      for (let r = r0; r <= r1; r++) {
        const arr = this.grid.get(cellKey(c, r));
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const b = arr[i];
          if (b.st === s) continue;
          b.st = s;
          out.push(b);
        }
      }
    }
    return out;
  }

  // Highest walkable surface under (x,z) that is at most `stepUp` above feetY
  groundAt(x, z, feetY = 9999, stepUp = 0.55, rad = 0.3) {
    let g = terrainHeight(x, z);
    const lim = feetY + stepUp;
    const arr = this.boxesNear(x, z, rad + 0.1);
    for (let i = 0; i < arr.length; i++) {
      const b = arr[i];
      if (b.maxY <= g || x + rad < b.minX || x - rad > b.maxX || z + rad < b.minZ || z - rad > b.maxZ) continue;
      if (b.hf) {
        // sloped piece: height under the feet, seen from inside its footprint
        const h = b.hf(x < b.minX ? b.minX : x > b.maxX ? b.maxX : x, z < b.minZ ? b.minZ : z > b.maxZ ? b.maxZ : z);
        if (h <= lim + 0.1 && h > g) g = h;
        continue;
      }
      if (b.maxY > lim) continue;
      g = b.maxY;
    }
    return g;
  }

  // Push a vertical cylinder (feet at y, height hgt) out of boxes. Returns {x,z,hit}
  collide(x, z, y, rad = 0.4, hgt = 1.8, stepUp = 0.55, skip = null) {
    let hit = false;
    let box = null;
    const lo = y + stepUp;
    const hi = y + hgt;
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      const arr = this.boxesNear(x, z, rad + 0.2);
      for (let i = 0; i < arr.length; i++) {
        const b = arr[i];
        if (b.maxY <= lo || b.minY >= hi) continue;
        if (x + rad <= b.minX || x - rad >= b.maxX || z + rad <= b.minZ || z - rad >= b.maxZ) continue;
        if (skip && b.owner === skip) continue;
        if (b.hf) {
          const top = b.hf(x < b.minX ? b.minX : x > b.maxX ? b.maxX : x, z < b.minZ ? b.minZ : z > b.maxZ ? b.maxZ : z);
          if (top <= lo || top - b.thick >= hi) continue;
          if (b.down && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && top - b.thick > y + 0.4) {
            // under a ramp: slide back towards its high side
            const m = Math.min(0.25, (hi - top + b.thick) / b.down[2]);
            x -= b.down[0] * m;
            z -= b.down[1] * m;
            hit = moved = true;
            box = b;
            continue;
          }
        }
        const cx = x < b.minX ? b.minX : x > b.maxX ? b.maxX : x;
        const cz = z < b.minZ ? b.minZ : z > b.maxZ ? b.maxZ : z;
        const dx = x - cx;
        const dz = z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= rad * rad) continue;
        hit = true;
        box = b;
        moved = true;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          x = cx + (dx / d) * rad;
          z = cz + (dz / d) * rad;
        } else {
          // centre inside the box: push out along the shallowest axis
          const p0 = x - b.minX;
          const p1 = b.maxX - x;
          const p2 = z - b.minZ;
          const p3 = b.maxZ - z;
          const m = Math.min(p0, p1, p2, p3);
          if (m === p0) x = b.minX - rad;
          else if (m === p1) x = b.maxX + rad;
          else if (m === p2) z = b.minZ - rad;
          else z = b.maxZ + rad;
        }
      }
      if (!moved) break;
    }
    const lim = ROYALE_MAP_SIZE / 2 + 200;
    x = Math.max(-lim, Math.min(lim, x));
    z = Math.max(-lim, Math.min(lim, z));
    return { x, z, hit, box };
  }

  // Ceiling above the head (for jumps inside buildings)
  ceilingAt(x, z, y, rad = 0.3) {
    let c = Infinity;
    const arr = this.boxesNear(x, z, rad);
    for (let i = 0; i < arr.length; i++) {
      const b = arr[i];
      if (x + rad < b.minX || x - rad > b.maxX || z + rad < b.minZ || z - rad > b.maxZ) continue;
      const lowY = b.hf ? b.hf(x, z) - b.thick : b.minY;
      if (lowY < y || lowY >= c) continue;
      c = lowY;
    }
    return c;
  }

  // Ray against boxes + terrain. seeThrough = ignore window glass (line of sight)
  raycast(ox, oy, oz, dx, dy, dz, maxDist = 400, seeThrough = false) {
    let best = maxDist;
    let hitBox = null;
    const s = ++this.stamp;
    // exact 2D grid walk
    let c = Math.floor(ox / CELL);
    let r = Math.floor(oz / CELL);
    const sc = dx > 0 ? 1 : -1;
    const sr = dz > 0 ? 1 : -1;
    const tdx = Math.abs(dx) > 1e-9 ? CELL / Math.abs(dx) : Infinity;
    const tdz = Math.abs(dz) > 1e-9 ? CELL / Math.abs(dz) : Infinity;
    let tx = Math.abs(dx) > 1e-9 ? ((c + (dx > 0 ? 1 : 0)) * CELL - ox) / dx : Infinity;
    let tz = Math.abs(dz) > 1e-9 ? ((r + (dz > 0 ? 1 : 0)) * CELL - oz) / dz : Infinity;
    const ix = Math.abs(dx) > 1e-9 ? 1 / dx : 1e18;
    const iy = Math.abs(dy) > 1e-9 ? 1 / dy : 1e18;
    const iz = Math.abs(dz) > 1e-9 ? 1 / dz : 1e18;
    let t = 0;
    for (let guard = 0; guard < 400 && t <= best; guard++) {
      const arr = this.grid.get(cellKey(c, r));
      if (arr) {
        for (let i = 0; i < arr.length; i++) {
          const b = arr[i];
          if (b.st === s) continue;
          b.st = s;
          if (seeThrough && b.tag === 'glass') continue;
          let a0 = (b.minX - ox) * ix;
          let a1 = (b.maxX - ox) * ix;
          let lo = a0 < a1 ? a0 : a1;
          let hi = a0 < a1 ? a1 : a0;
          a0 = (b.minY - oy) * iy;
          a1 = (b.maxY - oy) * iy;
          if (a0 > a1) { const q = a0; a0 = a1; a1 = q; }
          if (a0 > lo) lo = a0;
          if (a1 < hi) hi = a1;
          a0 = (b.minZ - oz) * iz;
          a1 = (b.maxZ - oz) * iz;
          if (a0 > a1) { const q = a0; a0 = a1; a1 = q; }
          if (a0 > lo) lo = a0;
          if (a1 < hi) hi = a1;
          if (lo > hi || hi < 0) continue;
          if (lo < 0) lo = 0;
          if (b.hf) {
            // march through the sloped sheet (12 steps + refinement)
            const n = 12;
            const end = Math.min(hi, best);
            const f = (q) => oy + dy * q - b.hf(ox + dx * q, oz + dz * q);
            let p0 = lo;
            let v0 = f(lo + 1e-4);
            let got = -1;
            if (v0 <= 0 && v0 > -b.thick) got = lo;
            for (let k = 1; k <= n && got < 0; k++) {
              const q = lo + ((end - lo) * k) / n;
              const v = f(q);
              if (v > 0 !== v0 > 0) {
                let a = p0;
                let z1 = q;
                for (let m = 0; m < 8; m++) {
                  const mid = (a + z1) / 2;
                  if (f(mid) > 0 === v0 > 0) a = mid;
                  else z1 = mid;
                }
                got = a;
              }
              p0 = q;
              v0 = v;
            }
            if (got < 0) continue;
            lo = got;
          }
          if (lo < best) {
            best = lo;
            hitBox = b;
          }
        }
      }
      if (tx < tz) { t = tx; tx += tdx; c += sc; } else { t = tz; tz += tdz; r += sr; }
    }
    // terrain: march coarse then refine
    if (!(dy >= 0 && oy > 70)) {
      const tStep = 2.5;
      let prevT = 0;
      for (let q = Math.min(tStep, best); ; q = Math.min(q + tStep, best)) {
        const py = oy + dy * q;
        if (py < 75 && py < terrainHeight(ox + dx * q, oz + dz * q)) {
          let lo = prevT;
          let hi = q;
          for (let k = 0; k < 6; k++) {
            const mid = (lo + hi) * 0.5;
            if (oy + dy * mid < terrainHeight(ox + dx * mid, oz + dz * mid)) hi = mid;
            else lo = mid;
          }
          return { dist: hi, box: null, terrain: true };
        }
        prevT = q;
        if (q >= best) break;
      }
    }
    return { dist: best, box: hitBox, terrain: false };
  }

  lineOfSight(ax, ay, az, bx, by, bz) {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const L = Math.hypot(dx, dy, dz);
    if (L < 0.01) return true;
    return this.raycast(ax, ay, az, dx / L, dy / L, dz / L, L, true).dist >= L - 0.3;
  }

  // ---------------- build -----------------
  _build() {
    const q = this.quality;
    this.tufts = [];
    this.ground = []; // painted ground: [x0,z0,x1,z1,kind]
    terrainHeight(0, 0);
    this._buildSky();
    this._buildRoads();
    for (const poi of POI_TARGET) this._buildPoi(poi);
    this._buildScatterHouses();
    this._parkRoadCars();
    this._buildVegetation(q);
    this._settleLoot();
    this._buildTerrain(q === 'potato' ? 150 : this.isMobile || q === 'low' ? 190 : q === 'high' ? 320 : 260);
    this._buildWater();
    this._buildSigns();
    const g = new THREE.Group();
    g.name = 'royale_statics';
    this.group.add(g);
    this.batch.finish(g, { detail: q !== 'potato', shadows: q === 'high' && !this.isMobile, pbr: q === 'high' && !this.isMobile });
    this._buildGrass(q);
    this._buildMinimapImage();
  }

  _buildSky() {
    const clouds = this.quality === 'medium' || this.quality === 'high';
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      defines: clouds ? { CLOUDS: 1 } : {},
      uniforms: { uT: { value: 0 }, sun: { value: new THREE.Vector3(0.45, 0.62, 0.35).normalize() } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: `uniform float uT; uniform vec3 sun; varying vec3 vP;
float h2(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n2(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec3 d = normalize(vP); float h = d.y;
  vec3 top = vec3(0.035,0.15,0.46); vec3 mid = vec3(0.28,0.50,0.74); vec3 hor = vec3(0.60,0.72,0.82);
  vec3 c = h > 0.16 ? mix(mid, top, smoothstep(0.16,0.85,h)) : mix(hor, mid, smoothstep(-0.01,0.18,h));
  float s = max(dot(d, sun), 0.0);
  c += vec3(1.0,0.86,0.6) * (pow(s, 700.0)*6.0 + pow(s, 24.0)*0.28);
#ifdef CLOUDS
  if (h > 0.03) {
    vec2 p = d.xz / (h + 0.12) * 1.5 + vec2(uT*0.006, uT*0.003);
    float a = n2(p)*0.55 + n2(p*2.3+7.0)*0.28 + n2(p*5.1)*0.17;
    float k = smoothstep(0.50, 0.74, a) * smoothstep(0.03, 0.22, h);
    float lit = 0.80 + 0.35*smoothstep(0.55, 0.9, a) + 0.2*s;
    c = mix(c, vec3(0.98,0.97,0.95)*lit, k*0.88);
  }
#endif
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 14), mat);
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    this.group.add(this.sky);
  }

  // loot lies on something: parked cars, ridges and crates may have ended up under a spot
  _settleLoot() {
    for (const l of [...this.lootSpots, ...this.chestSpots]) {
      const g = this.groundAt(l.x, l.z, l.y + (l.indoor || l.level !== undefined ? 0.6 : 6));
      if (!l.indoor && l.level === undefined && Math.abs(g - l.y) < 6) l.y = g + 0.01;
      else if (Math.abs(g - l.y) < 1.4) l.y = g + 0.01;
    }
  }

  _buildTerrain(seg) {
    const size = ROYALE_MAP_SIZE + 160;
    const n = seg + 1;
    const step = size / seg;
    const pos = new Float32Array(n * n * 3);
    const nor = new Int8Array(n * n * 4);
    const cols = new Uint8Array(n * n * 4);
    const mix = new Uint8Array(n * n * 4); // dirt, sand, rock, forest floor
    const c = new THREE.Color();
    const grass = new THREE.Color(0x71863f);
    const grass2 = new THREE.Color(0x475f2c);
    const dry = new THREE.Color(0xa89a5c);
    const sandC = new THREE.Color(0xe2cc94);
    const bed = new THREE.Color(0xa99a6c);
    const dirtC = new THREE.Color(0xa08257);
    const rockC = new THREE.Color(0x9a958b);
    const dip = new Uint8Array(n * n);
    for (const r of this.roads) {
      const ci = Math.round((r.x + size / 2) / step);
      const cj = Math.round((r.z + size / 2) / step);
      const w = Math.ceil(4 / step);
      for (let j = cj - w; j <= cj + w; j++) for (let i = ci - w; i <= ci + w; i++) if (i >= 0 && j >= 0 && i < n && j < n) dip[j * n + i] = 1;
    }
    const paint = this.ground;
    const wood = new Map();
    for (const t of this.trees) {
      const k = `${Math.floor(t.x / 6)},${Math.floor(t.z / 6)}`;
      wood.set(k, (wood.get(k) || 0) + 1);
    }
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * n + i;
        const x = -size / 2 + i * step;
        const z = -size / 2 + j * step;
        const h = terrainHeight(x, z);
        const e = 3;
        const sx = (terrainHeight(x + e, z) - terrainHeight(x - e, z)) / (2 * e);
        const sz = (terrainHeight(x, z + e) - terrainHeight(x, z - e)) / (2 * e);
        const L = Math.hypot(sx, 1, sz);
        nor[k * 4] = (-sx / L) * 127;
        nor[k * 4 + 1] = 127 / L;
        nor[k * 4 + 2] = (-sz / L) * 127;
        pos[k * 3] = x;
        pos[k * 3 + 1] = h - (dip[k] ? 0.34 : 0);
        pos[k * 3 + 2] = z;
        const slope = Math.hypot(sx, sz);
        const m = 0.5 + 0.5 * Math.sin(x * 0.021 + Math.cos(z * 0.017) * 2.0) * Math.cos(z * 0.019);
        const m2 = 0.5 + 0.5 * Math.sin(x * 0.047 - z * 0.039) * Math.cos(x * 0.029 + z * 0.051);
        const jit = Math.sin(x * 0.31 + z * 0.17) * Math.cos(z * 0.27 - x * 0.11);
        let sand = 1 - smooth01((h - 1.5 - jit * 0.5) / 1.1);
        let rock = smooth01((slope - 0.62 + jit * 0.08) / 0.3);
        if (h > 40) rock = Math.max(rock, smooth01((h - 40) / 10) * 0.8);
        let dirt = Math.max(0, m2 - 0.86) * 3 + smooth01((slope - 0.4) / 0.4) * 0.6;
        let floor = 0;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) floor += (wood.get(`${Math.floor(x / 6) + a},${Math.floor(z / 6) + b}`) || 0) * 0.11;
        for (const [x0, z0, x1, z1, kind, soft] of paint) {
          const dx = Math.max(x0 - x, 0, x - x1);
          const dz = Math.max(z0 - z, 0, z - z1);
          const d = Math.hypot(dx, dz) + jit * (soft || 0) * 0.4;
          if (d > (soft || 3)) continue;
          const w = smooth01(1 - d / (soft || 3));
          if (kind === 'dirt') dirt = Math.max(dirt, w);
          else if (kind === 'rock') rock = Math.max(rock, w);
          else if (kind === 'sand') sand = Math.max(sand, w);
        }
        dirt = Math.min(1, dirt);
        floor = Math.min(0.75, floor);
        c.copy(grass).lerp(grass2, m * 0.8).lerp(dry, m2 * 0.34);
        c.lerp(grass2, floor * 0.5).lerp(dirtC, dirt).lerp(rockC, rock);
        if (sand > 0) c.lerp(h < 0.2 ? bed : sandC, sand * (1 - rock));
        c.multiplyScalar(1 + jit * 0.05);
        // colours are linear, stored with a square root to keep the dark greens smooth
        cols[k * 4] = Math.min(255, Math.sqrt(c.r) * 255);
        cols[k * 4 + 1] = Math.min(255, Math.sqrt(c.g) * 255);
        cols[k * 4 + 2] = Math.min(255, Math.sqrt(c.b) * 255);
        cols[k * 4 + 3] = 255;
        mix[k * 4] = dirt * (1 - rock) * (1 - sand) * 255;
        mix[k * 4 + 1] = sand * (1 - rock) * 255;
        mix[k * 4 + 2] = rock * 255;
        mix[k * 4 + 3] = floor * (1 - rock) * (1 - sand) * (1 - dirt) * 255;
      }
    }
    const aP = new THREE.BufferAttribute(pos, 3);
    const aN = new THREE.BufferAttribute(nor, 4, true);
    const aC = new THREE.BufferAttribute(cols, 4, true);
    const aM = new THREE.BufferAttribute(mix, 4, true);
    const rich = this.quality !== 'potato';
    const bump = rich && !this.isMobile && this.quality !== 'low';
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, surfaceUniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aCol;\nattribute vec4 aMix;\nvarying vec3 vTc;\nvarying vec4 vMx;\nvarying vec2 vGw;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTc = aCol.rgb; vMx = aMix; vGw = position.xz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vTc;\nvarying vec4 vMx;\nvarying vec2 vGw;\n${rich ? SURF_GLSL : ''}\nvec3 gN = vec3(0.0);
float gH(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float gNo(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(gH(i), gH(i+vec2(1,0)), f.x), mix(gH(i+vec2(0,1)), gH(i+vec2(1,1)), f.x), f.y); }`)
        .replace('#include <color_fragment>', `diffuseColor.rgb *= vTc * vTc;
${rich ? `{
  vec2 g = vGw / 3.0; vec2 dx = dFdx(g), dy = dFdy(g);
  vec4 w = vMx; float gw = max(0.0, 1.0 - w.x - w.y - w.z - w.w);
  vec3 a = vec3(0.0); vec2 nn = vec2(0.0);
  #define LAY(k, l, s) if (k > 0.015) { vec2 u = g * s; a += k * textureGrad(uSurfA, vec3(u, l), dx * s, dy * s).rgb; ${bump ? 'nn += k * (textureGrad(uSurfN, vec3(u, l), dx * s, dy * s).xy * 2.0 - 1.0);' : ''} }
  LAY(gw, 0.0, 1.0)
  LAY(w.x, 1.0, 1.0)
  LAY(w.y, 2.0, 1.0)
  LAY(w.z, 3.0, 0.55)
  LAY(w.w, 14.0, 1.3)
  a /= max(0.001, gw + w.x + w.y + w.z + w.w);
  float far1 = gNo(vGw * 0.09) * 0.6 + gNo(vGw * 0.31) * 0.4;
  diffuseColor.rgb *= pow(a * 2.0, vec3(1.5)) * (0.8 + 0.4 * far1);
  gN = vec3(nn, 1.0);
}` : ''}`)
        .replace('#include <normal_fragment_maps>', bump ? '#include <normal_fragment_maps>\nnormal = surfN(normal, -vViewPosition, vGw, vec2(gN.x, -gN.y), 0.8);' : '#include <normal_fragment_maps>');
    };
    mat.customProgramCacheKey = () => `royground|${rich ? 1 : 0}|${bump ? 1 : 0}`;
    // tiles share the vertex buffers but are frustum-culled one by one; the open sea floor is skipped
    const T = 10;
    const per = Math.ceil(seg / T);
    this.terrainTiles = [];
    for (let tj = 0; tj < T; tj++) {
      for (let ti = 0; ti < T; ti++) {
        const idx = [];
        let top = -99;
        let bot = 99;
        for (let j = tj * per; j < Math.min(seg, (tj + 1) * per); j++) {
          for (let i = ti * per; i < Math.min(seg, (ti + 1) * per); i++) {
            const a = j * n + i;
            const y = pos[a * 3 + 1];
            if (y > top) top = y;
            if (y < bot) bot = y;
            idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
          }
        }
        if (!idx.length || top < -7) continue;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', aP);
        g.setAttribute('normal', aN);
        g.setAttribute('aCol', aC);
        g.setAttribute('aMix', aM);
        g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
        const w = per * step;
        const cx = -size / 2 + (ti + 0.5) * w;
        const cz = -size / 2 + (tj + 0.5) * w;
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, (top + bot) / 2, cz), Math.hypot(w * 0.71, (top - bot) / 2) + 2);
        const m = new THREE.Mesh(g, mat);
        m.receiveShadow = true;
        m.matrixAutoUpdate = false;
        m.name = 'terrain';
        this.terrainTiles.push(m);
        this.group.add(m);
      }
    }
  }

  _buildWater() {
    // depth map from the height field: turquoise shallows and an animated foam line on the beaches
    const N = 512;
    const data = new Uint8Array(N * N);
    const half = ROYALE_MAP_SIZE / 2;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const h = terrainHeight(-half + ((i + 0.5) / N) * ROYALE_MAP_SIZE, -half + ((j + 0.5) / N) * ROYALE_MAP_SIZE);
        data[j * N + i] = Math.max(0, Math.min(255, Math.round((-h / 9) * 255)));
      }
    }
    const depth = new THREE.DataTexture(data, N, N, THREE.RedFormat);
    depth.magFilter = depth.minFilter = THREE.LinearFilter;
    depth.needsUpdate = true;
    this.depthTex = depth;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 }, uD: { value: null } }]),
      vertexShader: `varying vec3 vW;
#include <fog_pars_vertex>
void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vec4 mvPosition = viewMatrix*w; gl_Position = projectionMatrix*mvPosition;
#include <fog_vertex>
}`,
      fragmentShader: `uniform float uT; uniform sampler2D uD; varying vec3 vW;
#include <fog_pars_fragment>
float h2(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n2(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec2 uv = vW.xz / ${ROYALE_MAP_SIZE.toFixed(1)} + 0.5;
  float d = (uv.x<0.0||uv.y<0.0||uv.x>1.0||uv.y>1.0) ? 1.0 : texture2D(uD, uv).r;
  float w = n2(vW.xz*0.16 + uT*0.35) * 0.6 + n2(vW.xz*0.42 - uT*0.5) * 0.4;
  vec3 c = mix(vec3(0.10,0.55,0.60), vec3(0.012,0.115,0.26), smoothstep(0.0, 0.75, d));
  c *= 0.82 + 0.36*w;
  vec3 V = normalize(cameraPosition - vW);
  float fr = pow(1.0 - max(V.y, 0.0), 3.0);
  c = mix(c, vec3(0.42,0.62,0.80), fr*0.55);
  vec3 N = normalize(vec3((w-0.5)*0.35, 1.0, (n2(vW.zx*0.3+uT*0.4)-0.5)*0.35));
  c += vec3(1.0,0.92,0.75) * pow(max(dot(reflect(-V, N), normalize(vec3(0.45,0.62,0.35))), 0.0), 90.0) * 0.9;
  float foam = smoothstep(0.085, 0.0, d + (w-0.5)*0.08) * (0.55+0.45*sin(uT*1.1 + d*60.0));
  c = mix(c, vec3(0.95), clamp(foam, 0.0, 0.8));
  gl_FragColor = vec4(c, mix(0.72, 0.97, smoothstep(0.0, 0.35, d)));
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
    });
    mat.uniforms.uD.value = depth;
    const geo = new THREE.PlaneGeometry(4200, 4200, 1, 1);
    geo.rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(geo, mat);
    this.water.renderOrder = 1;
    this.group.add(this.water);
  }

  // ---------------- roads and bridges -----------------
  _buildRoads() {
    const hw = ROAD_HW;
    const B = this.batch;
    for (const run of ROADS) {
      let prev = null;
      let v = 0;
      run.forEach((p, k) => {
        const p0 = run[Math.max(0, k - 1)];
        const p1 = run[Math.min(run.length - 1, k + 1)];
        const tl = Math.hypot(p1.x - p0.x, p1.z - p0.z) || 1;
        const tx = (p1.x - p0.x) / tl;
        const tz = (p1.z - p0.z) / tl;
        const over = p.h - terrainHeight(p.x, p.z);
        const y = Math.max(p.h, terrainHeight(p.x, p.z)) + 0.07;
        const side = (w, dy = 0) => [p.x + tz * w, y + dy, p.z - tx * w];
        const cur = { p, y, l: side(hw), r: side(-hw), L: side(hw + 0.9), R: side(-hw - 0.9), side, over };
        if (prev) {
          const len = Math.hypot(p.x - prev.p.x, p.z - prev.p.z);
          B.quad('main', prev.r, cur.r, cur.l, prev.l, 0x55565a, DET.street, [-hw, v, -hw, v + len, hw, v + len, hw, v], hw * 20);
          if (over > 0.55 || prev.over > 0.55) this._bridge(prev, cur, len, v);
          else {
            // gravel shoulders
            const low = (q, s) => [q.p.x + (q.side(s)[0] - q.p.x), q.y - 0.12, q.side(s)[2]];
            B.quad('main', prev.l, cur.l, low(cur, hw + 0.8), low(prev, hw + 0.8), 0x8f8672, DET.dirt);
            B.quad('main', low(prev, -hw - 0.8), low(cur, -hw - 0.8), cur.r, prev.r, 0x8f8672, DET.dirt);
          }
          v += len;
        }
        prev = cur;
        this.roads.push({ x: p.x, z: p.z, yaw: Math.atan2(-tx, -tz) });
      });
    }
  }

  // 4 m of stone deck: the box follows the road with a height function (nothing outside the lane)
  _bridge(a, b, len, v) {
    const B = this.batch;
    const hw = ROAD_HW + 0.7;
    const st = 0xb8ae9c;
    const dx = (b.p.x - a.p.x) / len;
    const dz = (b.p.z - a.p.z) / len;
    for (const s of [1, -1]) {
      const A = a.side(s * hw);
      const C = b.side(s * hw);
      const Ai = a.side(s * ROAD_HW);
      const Ci = b.side(s * ROAD_HW);
      const up = (p, h) => [p[0], p[1] + h, p[2]];
      const both = (...q) => {
        if (s > 0) q.reverse();
        B.quad('main', ...q, st, DET.stone);
      };
      both(up(A, -0.9), up(C, -0.9), up(C, 0.95), up(A, 0.95));
      both(up(C, 0.95), up(Ci, 0.95), up(Ai, 0.95), up(A, 0.95));
      both(Ci, Ai, up(Ai, 0.95), up(Ci, 0.95));
    }
    const under = [a.side(-hw, -0.9), a.side(hw, -0.9), b.side(hw, -0.9), b.side(-hw, -0.9)];
    B.quad('main', ...under, 0x8f8778, DET.stone);
    const box = (w0, w1, lift, tag) => {
      const P = [a.side(w0), a.side(w1), b.side(w0), b.side(w1)];
      const X = P.map((q) => q[0]);
      const Z = P.map((q) => q[2]);
      const bb = this.addBox(Math.min(...X), Math.min(a.y, b.y) - 0.9, Math.min(...Z), Math.max(...X), Math.max(a.y, b.y) + lift, Math.max(...Z), tag);
      const lo = Math.min(w0, w1) - 0.02;
      const hi = Math.max(w0, w1) + 0.02;
      bb.hf = (x, z) => {
        const u = (x - a.p.x) * dx + (z - a.p.z) * dz;
        const w = (x - a.p.x) * dz - (z - a.p.z) * dx;
        if (u < -0.25 || u > len + 0.25 || w < lo || w > hi) return -99;
        return a.y + (b.y - a.y) * Math.max(0, Math.min(1, u / len)) + lift;
      };
      bb.thick = 0.9 + lift;
    };
    box(-hw, hw, 0);
    box(ROAD_HW, hw, 0.95);
    box(-hw, -ROAD_HW, 0.95);
    if (Math.round(v / 4) % 3 === 0) {
      const y = terrainHeight(a.p.x, a.p.z) - 1.5;
      B.box('main', a.p.x - 1.1, y, a.p.z - 1.1, a.p.x + 1.1, a.y - 0.85, a.p.z + 1.1, st, DET.stone);
      this.addBox(a.p.x - 1.1, y, a.p.z - 1.1, a.p.x + 1.1, a.y - 0.9, a.p.z + 1.1);
    }
  }

  nearRoad(x, z, d) {
    const d2 = d * d;
    for (const r of this.roads) if ((r.x - x) ** 2 + (r.z - z) ** 2 < d2) return true;
    return false;
  }

  // ---------------- cars -----------------
  car(x, z, yaw, type = null, paint = null, y = null) {
    const types = ['sedan', 'hatch', 'suv', 'sedan', 'bike', 'van', 'sport', 'suv'];
    const r = this.rnd();
    const pr = this.rnd();
    type = type || types[Math.floor(r * types.length)];
    if (paint === null) paint = type === 'taxi' ? 0xf6c21c : type === 'police' ? 0x12316b : CAR_PAINTS[Math.floor(pr * CAR_PAINTS.length)];
    const gy = y ?? terrainHeight(x, z);
    const p = this.piece('car', paint, () => {
      batchCar(this.batch, type, paint, x, gy + 0.04, z, yaw);
      for (const b of carBoxes(type, x, gy, z, yaw)) this.addBox(...b, 'car');
    }, { hp: CAR_TYPES[type].hp });
    this.cars.push({ id: p.id, x, y: gy, z, yaw, type, paint });
    p.car = this.cars[this.cars.length - 1];
    return p;
  }

  buildCarMesh(type, paint) {
    return buildCarMesh(type, paint);
  }

  _parkRoadCars() {
    // a few cars pulled over along the country roads
    let last = -99;
    for (let i = 6; i < this.roads.length - 6; i++) {
      if (i - last < 26 || this.rnd() > 0.06) continue;
      const r = this.roads[i];
      const side = this.rnd() < 0.5 ? 1 : -1;
      const x = r.x + Math.cos(r.yaw) * side * 2.3;
      const z = r.z - Math.sin(r.yaw) * side * 2.3;
      const h = terrainHeight(x, z);
      if (h < 1.5 || Math.abs(terrainHeight(x + 2, z) - terrainHeight(x - 2, z)) > 0.5) continue;
      if (this.boxesNear(x, z, 4).length) continue;
      this.car(x, z, r.yaw + (side > 0 ? 0 : Math.PI), null, null, h);
      last = i;
    }
  }

  // ---------------- small helpers -----------------
  // visible box + collision inside the current piece
  sbox(layer, x0, y0, z0, x1, y1, z1, hex, det = 0, o = {}) {
    if (x1 - x0 <= 0 || y1 - y0 <= 0 || z1 - z0 <= 0) return;
    this.batch.box(layer, x0, y0, z0, x1, y1, z1, hex, det, o);
    if (o.collide !== false) this.addBox(x0, y0, z0, x1, y1, z1, o.tag || 'solid');
  }

  prop(kind, x0, y0, z0, x1, y1, z1, hex, det = 0, o = {}) {
    return this.piece(kind, hex, () => this.sbox(o.layer || 'detail', x0, y0, z0, x1, y1, z1, hex, det, o), o);
  }

  tree(x, z, sc, kind = 'oak', h = null) {
    if (kind === true) kind = 'fir';
    else if (!kind) kind = 'oak';
    const y = h ?? terrainHeight(x, z);
    const t = { x, y: y - 0.12, z, sc, rot: this.rnd() * Math.PI * 2, kind, tint: this.rnd() };
    const p = this.piece('tree', kind === 'fir' || kind === 'cypress' ? 0x35603a : kind === 'autumn' ? 0xb8742c : 0x5d8a3a, () => {
      const r = (kind === 'cypress' ? 0.5 : 0.38) * sc;
      this.addBox(x - r, y - 1, z - r, x + r, y + (kind === 'cypress' ? 6 : kind === 'olive' ? 2.2 : 4) * sc, z + r, 'tree');
    }, { hp: Math.round(PIECE_HP.tree * (0.7 + sc * 0.4)) });
    p.tree = t;
    p.size = 3 * sc;
    this.trees.push(t);
    return p;
  }

  lamp(x, z, y, dx, dz, tall = false) {
    this.put(tall ? 'road_lamp' : 'street_lamp', x, y, z, Math.atan2(dx, dz), { kind: 'lamp', tone: 0x374151, shrink: 0.16, top: 4 });
  }

  bench(x, z, y, rot = 0) {
    this.put('bench', x, y, z, rot === true ? 0 : rot === false ? Math.PI / 2 : rot, { top: 0.5 });
  }

  fence(x0, z0, x1, z1, hex = 0xf1efe8, rail = false) {
    // axis-aligned run of 2.5 m panels
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const L = alongX ? x1 - x0 : z1 - z0;
    const n = Math.max(1, Math.round(Math.abs(L) / 2.5));
    for (let i = 0; i < n; i++) {
      const a = Math.min((alongX ? x0 : z0) + (L * i) / n, (alongX ? x0 : z0) + (L * (i + 1)) / n);
      const b = a + Math.abs(L) / n;
      const c = alongX ? z0 : x0;
      const y = terrainHeight(alongX ? (a + b) / 2 : c, alongX ? c : (a + b) / 2);
      if (y < 0.6) continue;
      this.piece('fence', hex, () => {
        const box = (p0, y0, p1, y1, t) =>
          alongX ? this.batch.box('detail', p0, y0, c - t, p1, y1, c + t, hex, DET.wood) : this.batch.box('detail', c - t, y0, p0, c + t, y1, p1, hex, DET.wood);
        if (rail) {
          for (const h of [0.35, 0.7, 1.05]) box(a, y + h - 0.05, b, y + h + 0.05, 0.025);
          box(a - 0.06, y - 0.3, a + 0.06, y + 1.2, 0.06);
          box(b - 0.06, y - 0.3, b + 0.06, y + 1.2, 0.06);
        } else {
          box(a, y + 0.3, b, y + 0.38, 0.035);
          box(a, y + 0.76, b, y + 0.84, 0.035);
          for (let k = 0; k < 11; k++) {
            const q = a + ((b - a) * (k + 0.5)) / 11;
            box(q - 0.055, y - 0.05, q + 0.055, y + 0.98 + (k % 2) * 0.05, 0.05);
          }
        }
        if (alongX) this.addBox(a, y, c - 0.07, b, y + 1.05, c + 0.07);
        else this.addBox(c - 0.07, y, a, c + 0.07, y + 1.05, b);
      });
    }
  }

  // chain-link fence: posts, rails and a see-through net
  mesh(x0, z0, x1, z1, h = 2.6) {
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const L = alongX ? x1 - x0 : z1 - z0;
    const n = Math.max(1, Math.round(Math.abs(L) / 5));
    for (let i = 0; i < n; i++) {
      const a = (alongX ? x0 : z0) + (Math.min(0, L) + (Math.abs(L) * i) / n);
      const b = a + Math.abs(L) / n;
      const c = alongX ? z0 : x0;
      const y = terrainHeight(alongX ? (a + b) / 2 : c, alongX ? c : (a + b) / 2);
      if (y < 0.6 || this.nearRoad(alongX ? (a + b) / 2 : c, alongX ? c : (a + b) / 2, 5)) continue;
      this.piece('metal', 0x8b939c, () => {
        const box = (p0, y0, p1, y1, t) => (alongX ? this.batch.box('detail', p0, y0, c - t, p1, y1, c + t, 0x8b939c, DET.paint) : this.batch.box('detail', c - t, y0, p0, c + t, y1, p1, 0x8b939c, DET.paint));
        box(a - 0.04, y - 0.3, a + 0.04, y + h, 0.04);
        box(b - 0.04, y - 0.3, b + 0.04, y + h, 0.04);
        for (const q of [0.1, h / 2, h - 0.05]) box(a, y + q - 0.02, b, y + q + 0.02, 0.02);
        for (let k = 1; k < 20; k++) box(a + ((b - a) * k) / 20 - 0.008, y + 0.1, a + ((b - a) * k) / 20 + 0.008, y + h - 0.05, 0.008);
        if (alongX) this.addBox(a, y, c - 0.05, b, y + h, c + 0.05, 'glass');
        else this.addBox(c - 0.05, y, a, c + 0.05, y + h, b, 'glass');
      }, { hp: 70 });
    }
  }

  hedge(x0, z0, x1, z1, y = null, h = 1.15) {
    const alongX = x1 - x0 > z1 - z0;
    const n = Math.max(1, Math.round((alongX ? x1 - x0 : z1 - z0) / 3));
    for (let i = 0; i < n; i++) {
      const a = alongX ? [x0 + ((x1 - x0) * i) / n, z0, x0 + ((x1 - x0) * (i + 1)) / n, z1] : [x0, z0 + ((z1 - z0) * i) / n, x1, z0 + ((z1 - z0) * (i + 1)) / n];
      const g = y ?? terrainHeight((a[0] + a[2]) / 2, (a[1] + a[3]) / 2);
      this.prop('hedge', a[0], g - 0.3, a[1], a[2], g + h, a[3], 0x55803a, DET.leaf, { ao: 0.45 });
    }
  }

  // painted ground slab slightly above the terrain
  pad(x0, z0, x1, z1, hex, det, y, uv = null) {
    this.batch.quad('main', [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], hex, det, uv || [x0, -z1, x1, -z1, x1, -z0, x0, -z0]);
  }

  // building placed on the 5 m grid around a centre
  houseAt(cx, cz, plan, o = {}, nx = 3, nz = 2) {
    const x0 = Math.round((cx - nx * 2.5) / 5) * 5;
    const z0 = Math.round((cz - nz * 2.5) / 5) * 5;
    return this.house(x0, z0, plan, o);
  }

  billboard(x, z, y, idx, axis = 'x', out = 1, h = 4) {
    this.piece('sign', 0x6b5138, () => {
      const w = 3.6;
      const b = (a0, y0, a1, y1, t0, t1, hex, d) => (axis === 'x' ? this.sbox('detail', x + a0, y0, z + t0, x + a1, y1, z + t1, hex, d) : this.sbox('detail', x + t0, y0, z + a0, x + t1, y1, z + a1, hex, d));
      b(-w + 0.4, y, -w + 0.6, y + h + 1, -0.1, 0.1, 0x6b5138, DET.wood);
      b(w - 0.6, y, w - 0.4, y + h + 1, -0.1, 0.1, 0x6b5138, DET.wood);
      b(-w, y + h - 0.65, w, y + h + 0.75, -0.06, 0.06, 0x2a2d33, DET.planks);
      this.signOn(idx, axis, axis === 'x' ? x : z, y + h + 0.05, (axis === 'x' ? z : x) + out * 0.09, out, 6.8, 0.92);
    }, { hp: 90 });
  }

  signOn(idx, axis, a, y, face, out, w = 4.6, h = 0.58) {
    this.signs.push({ idx, axis, a, y, face, out, w, h, piece: this._piece });
  }

  // ---------------- cities -----------------
  _buildCity(p) {
    const rnd = this.rnd;
    const B = this.batch;
    const n = p.n;
    const gy = p.h;
    const ox = p.x - (n * PITCH) / 2;
    const oz = p.z - (n * PITCH) / 2;
    const ST = 0x55565a;
    const Y = gy + 0.05;
    const hw = STREET / 2;
    const flat = (x0, z0, x1, z1, hex, det, y = Y, uv = null, extra = 0) => B.quad('main', [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], hex, det, uv || [x0, -z1, x1, -z1, x1, -z0, x0, -z0], extra);
    this.streetRects.push({ x0: p.x - p.half, z0: p.z - p.half, x1: p.x + p.half, z1: p.z + p.half });
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= n; j++) {
        const x = ox + i * PITCH;
        const z = oz + j * PITCH;
        flat(x - hw, z - hw, x + hw, z + hw, ST, DET.asphalt);
        for (const [ax, k, m] of [[true, i, j], [false, j, i]]) {
          if (k >= n) continue;
          // street segment towards +x (ax) or +z
          const a0 = (ax ? x : z) + hw;
          const a1 = a0 + BLOCK;
          const c = ax ? z : x;
          if (ax) {
            flat(a0 + 2.2, c - hw, a1 - 2.2, c + hw, ST, DET.street, Y, [hw, 0, hw, BLOCK - 4.4, -hw, BLOCK - 4.4, -hw, 0], hw * 20);
            for (const s of [a0, a1 - 2.2]) flat(s, c - hw, s + 2.2, c + hw, ST, DET.zebra, Y, [0, 0, 0, 2.2, STREET, 2.2, STREET, 0]);
          } else {
            flat(c - hw, a0 + 2.2, c + hw, a1 - 2.2, ST, DET.street, Y, [-hw, BLOCK - 4.4, hw, BLOCK - 4.4, hw, 0, -hw, 0], hw * 20);
            for (const s of [a0, a1 - 2.2]) flat(c - hw, s, c + hw, s + 2.2, ST, DET.zebra, Y, [0, 2.2, STREET, 2.2, STREET, 0, 0, 0]);
          }
          // parked cars on both sides
          const edgeOut = m === 0 ? 1 : m === n ? -1 : 0; // outer ring: keep the outside lane free for incoming roads
          for (const s of [-1, 1]) {
            if (edgeOut && s === -edgeOut) continue;
            for (const q of [0.3, 0.68]) {
              if (rnd() > 0.46) continue;
              const a = a0 + BLOCK * q + (rnd() - 0.5) * 1.6;
              const t = rnd();
              const type = t < 0.07 ? 'taxi' : t < 0.11 ? 'police' : null;
              if (ax) this.car(a, c + s * (hw - 1.15), s > 0 ? -Math.PI / 2 : Math.PI / 2, type, null, gy);
              else this.car(c + s * (hw - 1.15), a, s > 0 ? 0 : Math.PI, type, null, gy);
            }
          }
        }
        // traffic lights on two opposite corners of inner crossings
        if (i > 0 && j > 0 && i < n && j < n) for (const s of [-1, 1]) this.put('traffic_light', x + s * (hw + 0.5), gy + 0.18, z + s * (hw + 0.5), s > 0 ? 0 : Math.PI, { kind: 'lamp', shrink: 0.5 });
      }
    }
    // blocks
    const plans = {
      piazza: ['shops', 'office', 'flats', 'bar', 'flats', 'plaza', 'hall', 'tower', 'tower', 'shops', 'park', 'flats', 'parking', 'flats', 'cinema', 'office'],
      pizzeria: ['pizzeria', 'flats', 'parking', 'shops'],
      chiesa: ['church', 'flats', 'cemetery', 'shops'],
    };
    const plan = plans[p.id];
    let signI = 1 + Math.floor(rnd() * 5);
    const shopSigns = [2, 3, 4, 5, 7, 11, 13, 14, 22, 23];
    const awn = [0xa8322a, 0x2a5e44, 0x2c4d84, 0xa87422, 0x6a2f5c];
    const DOORC = [0x5a2f22, 0x2f4a3a, 0x34455c, 0x6b1f1f];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const cx = ox + i * PITCH + PITCH / 2;
        const cz = oz + j * PITCH + PITCH / 2;
        const h = BLOCK / 2;
        const kind = plan[(j * n + i) % plan.length];
        const top = gy + 0.18;
        const green = kind === 'park' || kind === 'cemetery';
        this._piece = null;
        // kerb stones + pavement
        B.box('main', cx - h, gy - 0.6, cz - h, cx + h, top, cz + h, 0xa9a498, DET.concrete, { faces: F_ALL & ~F_NY & ~F_PY });
        const pave = kind === 'plaza' ? [0xcbb896, DET.cobble] : [0xb0aba0, DET.paving];
        if (green || kind === 'parking') {
          const s = 2.5;
          flat(cx - h, cz - h, cx + h, cz - h + s, 0xb0aba0, DET.paving, top);
          flat(cx - h, cz + h - s, cx + h, cz + h, 0xb0aba0, DET.paving, top);
          flat(cx - h, cz - h + s, cx - h + s, cz + h - s, 0xb0aba0, DET.paving, top);
          flat(cx + h - s, cz - h + s, cx + h, cz + h - s, 0xb0aba0, DET.paving, top);
          flat(cx - h + s, cz - h + s, cx + h - s, cz + h - s, green ? 0x6f8540 : ST, green ? DET.grass : DET.asphalt, top);
        } else flat(cx - h, cz - h, cx + h, cz + h, pave[0], pave[1], top);
        this.addBox(cx - h, gy - 0.6, cz - h, cx + h, top, cz + h);
        const sign = () => shopSigns[signI++ % shopSigns.length];
        const face = ['s', 'n'][(i + j) % 2];
        const o = { y: top, lift: 0.02, doorColor: DOORC[Math.floor(rnd() * 4)] };
        const pick = (a) => a[Math.floor(rnd() * a.length)];
        if (kind === 'office') this.house(cx - 7.5, cz - 7.5, 'office', { ...o, floors: 4 + Math.floor(rnd() * 2), color: pick([0xb4bcc2, 0xc7b8a0, 0x9aa7a8]), det: DET.concrete, shop: sign(), awning: 0, doors: ['s', 'e'], shutters: false, roofStairs: true, chest: 0.7, roofColor: 0x7d7b77 });
        else if (kind === 'tower') this.house(cx - 7.5, cz - 7.5, 'tower', { ...o, floors: 4 + Math.floor(rnd() * 3), color: pick([0xb5684a, 0xa8573f, 0xc08a5c]), det: DET.brick, shop: 1, awning: pick(awn), doors: ['s', 'n'], balcony: face, roofStairs: true, chest: 0.6, plinth: 0x7a7267 });
        else if (kind === 'flats') this.house(cx - 10, cz - 7.5, 'flats', { ...o, floors: 3 + Math.floor(rnd() * 2), shop: sign(), awning: pick(awn), doors: [face, 'e'], balcony: face, roofStairs: true, roof: 'flat' });
        else if (kind === 'shops' || kind === 'bar') {
          // terraced shops with a flat above
          for (const s of [0, 1]) this.house(cx - 10 + s * 10, cz - 7.5, s === 0 && kind === 'bar' ? 'bar' : 'shop', { ...o, shop: s === 0 && kind === 'bar' ? 1 : sign(), awning: pick(awn), doors: ['s', 'n'], roof: 'gable', ridge: 'x', pitch: 2.6, chimney: s > 0, chest: 0.5, det: rnd() < 0.3 ? DET.brick : DET.plaster });
        } else if (kind === 'pizzeria') {
          this.house(cx - 10, cz - 7.5, 'pizzeria', { ...o, color: 0xb8493a, trim: 0xfbefd2, det: DET.brick, doors: ['s', 'e'], shop: 0, awning: 0xa8322a, chest: 1, roofStairs: true });
          for (const s of [-7, 0, 7]) this.put('cafe', cx + s, top, cz + 10.2, rnd() * 3, { shrink: 0.3, colors: { main: 0xa8322a } });
        } else if (kind === 'cinema') this.house(cx - 10, cz - 7.5, 'cinema', { ...o, color: 0x7a2d35, trim: 0xf0c95a, doors: ['n', 'e'], shop: 10, awning: 0x24232b, chest: 1, roofStairs: true, shutters: false });
        else if (kind === 'hall') {
          this.house(cx - 10, cz - 7.5, 'townhall', { ...o, color: 0xe6d9bd, trim: 0xfaf6ec, doors: ['s', 'n'], shop: 6, awning: 0, chest: 1, roofStairs: true, roof: 'flat', balcony: 's' });
          for (const s of [-8.5, -4.5, 4.5, 8.5]) this.put('column', cx + s, top, cz + 8.7, 0, { shrink: 0.7, hp: 500 });
          for (const s of [-1, 1]) this.put('planter', cx + s * 6.5, top, cz + 10.4, 0);
        } else if (kind === 'church') this._church(cx, cz, top);
        else if (kind === 'plaza') this._plaza(cx, cz, top);
        else if (kind === 'park') this._park(cx, cz, top);
        else if (kind === 'cemetery') this._cemetery(cx, cz, top);
        else if (kind === 'parking') {
          for (let k = 0; k < 5; k++) {
            const x = cx - 7.6 + k * 3.8;
            for (const s of [-1, 1]) {
              flat(x + 1.84, cz + s * 7.2 - 2.4, x + 1.96, cz + s * 7.2 + 2.4, 0xd8d6cc, DET.flat, top + 0.015);
              if (rnd() < 0.62) this.car(x, cz + s * 7.2, s > 0 ? Math.PI : 0, null, null, top);
            }
          }
          this.put('dumpster', cx - 9.2, top, cz, Math.PI / 2);
          for (const s of [-1, 1]) this.put('barrier', cx + s * 3, top, cz, 0);
          this.lamp(cx, cz, top, 0, 1, true);
          this.lootSpots.push({ x: cx + 1.5, y: top, z: cz + 1.5, indoor: false });
        }
        // sidewalk life
        const e = h - 0.6;
        this.lamp(cx - 5.5, cz - e, top, 1, 0);
        this.lamp(cx + 5.5, cz + e, top, 1, 0);
        this.lamp(cx - e, cz + 5.5, top, 0, 1);
        this.lamp(cx + e, cz - 5.5, top, 0, 1);
        for (const [tx, tz] of [[8.6, -e], [-8.6, e], [e, 8.6], [-e, -8.6]]) if (rnd() < 0.6) this.tree(cx + tx * 0.98, cz + tz * 0.98, 0.62 + rnd() * 0.16, rnd() < 0.75 ? 'oak' : 'autumn', top);
        if (rnd() < 0.7) this.bench(cx + 2.4, cz + e - 0.4, top, Math.PI);
        if (rnd() < 0.7) this.bench(cx - 2.4, cz - e + 0.4, top, 0);
        if (rnd() < 0.5) this.put('hydrant', cx - 9.8, top, cz + e, 0);
        if (rnd() < 0.6) this.put('bin', cx + e, top, cz + 1.4, 0);
        if (rnd() < 0.5) this.put('bin', cx - e, top, cz - 1.4, 0);
        if (rnd() < 0.4) this.put('mailbox', cx + 9.6, top, cz - e + 0.2, Math.PI);
        if (rnd() < 0.3) this.put('phone_booth', cx + e - 0.2, top, cz + 3.4, Math.PI / 2, { hp: 90 });
        if (rnd() < 0.4) this._busStop(cx + (rnd() < 0.5 ? -1 : 1) * 4.6, cz + e - 0.3, top);
        if (rnd() < 0.5 && !green && kind !== 'plaza') this.put('dumpster', cx - e + 0.5, top, cz + 2.2, Math.PI / 2);
      }
    }
    for (let k = 0; k < n * 3; k++) this.lootSpots.push({ x: p.x + (rnd() - 0.5) * p.half * 1.7, y: gy + 0.05, z: oz + Math.floor(rnd() * (n + 1)) * PITCH, indoor: false });
  }

  _busStop(x, z, y) {
    this.piece('metal', 0x3b4450, () => {
      const B = this.batch;
      this.sbox('detail', x - 1.7, y + 2.3, z - 0.8, x + 1.7, y + 2.4, z + 0.5, 0x2c4d6e, DET.paint);
      for (const s of [-1.6, 1.55]) this.sbox('detail', x + s, y, z - 0.75, x + s + 0.06, y + 2.3, z - 0.69, 0x3b4450, DET.paint);
      B.box('glass', x - 1.54, y + 0.3, z - 0.73, x + 1.55, y + 2.2, z - 0.7, 0x9fd0e8);
      this.addBox(x - 1.54, y, z - 0.74, x + 1.55, y + 2.2, z - 0.68);
      B.box('detail', x - 1.1, y + 0.42, z - 0.6, x + 1.1, y + 0.47, z - 0.2, 0x8a5a34, DET.wood);
      B.box('detail', x + 1.5, y + 0.6, z - 0.66, x + 1.62, y + 2.1, z + 0.3, 0xd9a441, 0, { emi: 8 });
    }, { hp: 90 });
  }

  _church(cx, cz, y) {
    const B = this.batch;
    this.house(cx - 10, cz - 10, 'church', { y, lift: 0.02, tall: 2, color: 0xe9dfc8, det: DET.plaster, doors: ['s'], roof: 'gable', pitch: 4.4, steep: 0.62, chest: 1, chimney: false, doorColor: 0x5a3a24, shutters: false });
    const tx = cx + 7.5;
    const tz = cz + 5;
    for (let k = 0; k < 5; k++) {
      this.piece('stone', 0xe2d6ba, () => {
        const h0 = y + k * 3.75;
        const s = k === 4 ? 2.2 : 2.5;
        this.sbox('main', tx - s, h0, tz - s, tx + s, h0 + 3.75, tz + s, k < 1 ? 0xb0a48e : 0xe2d6ba, k < 1 ? DET.stone : DET.plaster, { ao: k ? 0 : 0.25 });
        B.box('main', tx - s - 0.14, h0 + 3.6, tz - s - 0.14, tx + s + 0.14, h0 + 3.85, tz + s + 0.14, 0xfaf6ec, DET.plaster);
        if (k === 4) for (const [a, b, r] of [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]]) B.box('detail', tx + a * (s + 0.01) - (b ? 0.6 : 0.02), h0 + 0.7, tz + b * (s + 0.01) - (a ? 0.6 : 0.02), tx + a * (s + 0.01) + (b ? 0.6 : 0.02), h0 + 2.9, tz + b * (s + 0.01) + (a ? 0.6 : 0.02), 0x1f1a16, r ? 0 : 0);
      }, { hp: 420 });
    }
    this.piece('roof', 0xa24b34, () => {
      const g = new THREE.ConeGeometry(3.6, 5, 4);
      g.rotateY(Math.PI / 4);
      g.translate(tx, y + 21.2, tz);
      B.geo('main', g.toNonIndexed(), 0xa24b34, DET.tiles);
      B.box('detail', tx - 0.05, y + 23.6, tz - 0.05, tx + 0.05, y + 25.4, tz + 0.05, 0xc99a3c, 0, { met: 220 });
      B.box('detail', tx - 0.5, y + 24.7, tz - 0.05, tx + 0.5, y + 24.8, tz + 0.05, 0xc99a3c, 0, { met: 220 });
      this.addBox(tx - 1.6, y + 18.7, tz - 1.6, tx + 1.6, y + 21.4, tz + 1.6);
    });
    this.tree(cx + 7.5, cz - 6, 0.8, 'cypress', y);
    this.tree(cx + 9.6, cz - 9, 0.7, 'cypress', y);
    this.put('statue', cx + 7, y, cz - 1.5, 0, { shrink: 0.7 });
  }

  _cemetery(cx, cz, y) {
    const rnd = this.rnd;
    this.pad(cx - 1.2, cz - 10, cx + 1.2, cz + 10, 0x9a8f7c, DET.cobble, y + 0.012);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) for (let j = 0; j < 5; j++) {
      if (rnd() < 0.2) continue;
      this.put(['tomb1', 'tomb2', 'tomb3', 'tomb1'][Math.floor(rnd() * 4)], cx + s * (2.9 + (i % 2) * 3.4) + (rnd() - 0.5) * 0.3, y, cz - 8 + j * 4 + (i > 1 ? 2 : 0), rnd() * 0.12 - 0.06, { scale: 0.9 + rnd() * 0.25 });
    }
    this.put('statue', cx, y, cz - 8.4, 0, { scale: 1.2, shrink: 0.7 });
    for (const [a, b] of [[-9, -9], [9, -9], [-9, 9], [9, 9], [-9, 0], [9, 0]]) this.tree(cx + a, cz + b, 0.7 + rnd() * 0.2, 'cypress', y);
    this.tree(cx + 6.2, cz + 5.5, 0.8, 'dead', y);
    this.lootSpots.push({ x: cx, y, z: cz + 3, indoor: false });
    this.chestSpots.push({ x: cx, y, z: cz - 6.6, ry: 0 });
  }

  _plaza(cx, cz, y) {
    this.put('fountain', cx, y, cz, 0, { scale: 1.45, shrink: 0.76, top: 0.9, hp: 700 });
    this.addBox(cx - 0.6, y, cz - 0.6, cx + 0.6, y + 3.6, cz + 0.6);
    for (const [a, b] of [[-7, -3], [7, 3], [-7, 3], [7, -3]]) this.bench(cx + a, cz + b, y, a < 0 ? Math.PI / 2 : -Math.PI / 2);
    for (const [a, b] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) {
      this.put('planter', cx + a, y, cz + b, 0, { scale: [1.3, 1, 2.6] });
      this.tree(cx + a, cz + b, 0.8, 'oak', y + 0.35);
    }
    for (const [a, b] of [[-3.4, 8.6], [3.4, 8.6], [-3.4, -8.6], [3.4, -8.6]]) this.put('cafe', cx + a, y, cz + b, a, { shrink: 0.3, colors: { main: b > 0 ? 0xa8322a : 0x2a5e44 } });
    this.lootSpots.push({ x: cx + 5.4, y, z: cz, indoor: false }, { x: cx - 5.4, y, z: cz, indoor: false });
    this.chestSpots.push({ x: cx + 5, y, z: cz + 5, ry: 0 });
  }

  _park(cx, cz, y) {
    const rnd = this.rnd;
    this.pad(cx - 0.9, cz - 10, cx + 0.9, cz + 10, 0xb0a184, DET.dirt, y + 0.012);
    this.pad(cx - 10, cz - 0.9, cx + 10, cz + 0.9, 0xb0a184, DET.dirt, y + 0.013);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.39 + rnd() * 0.2;
      this.tree(cx + Math.cos(a) * (7.4 + rnd()), cz + Math.sin(a) * (7.4 + rnd()), 0.75 + rnd() * 0.3, ['oak', 'autumn', 'umbrella'][Math.floor(rnd() * 3)], y);
    }
    this.put('swing', cx - 4.4, y, cz - 4.4, 0.0, { shrink: 0.5 });
    this.put('slide', cx + 4.4, y, cz - 4, 0, { top: 1.6 });
    this.put('well', cx + 4.4, y, cz + 4.4, 0.3);
    this.bench(cx - 3, cz + 1.7, y, Math.PI);
    this.bench(cx + 3, cz + 1.7, y, Math.PI);
    this.hedge(cx - 9.8, cz - 10, cx - 1.6, cz - 9.3, y, 0.9);
    this.hedge(cx + 1.6, cz - 10, cx + 9.8, cz - 9.3, y, 0.9);
    this.lootSpots.push({ x: cx - 4, y, z: cz + 4.4, indoor: false }, { x: cx + 3, y, z: cz - 1.5, indoor: false });
  }

  // ---------------- points of interest -----------------
  _buildPoi(p) {
    if (p.n) return this._buildCity(p);
    const rnd = this.rnd;
    const B = this.batch;
    const gy = p.h;
    // houses on a ring, shifted when they would sit on a road or on another building
    const ring = (n, rad, cb, clear = 8) => {
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2 + rnd() * 0.4;
        for (let t = 0; t < 18; t++) {
          const a = a0 + (t % 2 ? 1 : -1) * Math.ceil(t / 2) * 0.17;
          const x = p.x + Math.cos(a) * rad;
          const z = p.z + Math.sin(a) * rad;
          if (terrainHeight(x, z) < 1.6 || this.nearRoad(x, z, clear + 6)) continue;
          if (this.buildingRects.some((b) => x > b.x0 - clear && x < b.x1 + clear && z > b.z0 - clear && z < b.z1 + clear)) continue;
          cb(x, z, a, i);
          break;
        }
      }
    };
    const loot = (dx, dz, dy = 0) => this.lootSpots.push({ x: p.x + dx, y: gy + dy + 0.02, z: p.z + dz, indoor: false });
    const paint = (x0, z0, x1, z1, kind = 'dirt', soft = 6) => this.ground.push([p.x + x0, p.z + z0, p.x + x1, p.z + z1, kind, soft]);
    const line = (a, b, c, d, y, hex = 0xe9e7dd) => this.pad(p.x + a, p.z + b, p.x + c, p.z + d, hex, DET.flat, y);
    switch (p.kind) {
      case 'school': {
        this.house(p.x - 20, p.z - 30, 'school', { y: gy, color: 0xcf8f5c, det: DET.brick, trim: 0xf3ead6, doors: ['s', 'n', 'e'], shop: 8, shutters: false, chest: 1, roofStairs: true, doorColor: 0x2c4d84 });
        // courtyard + basketball and football pitch
        this.pad(p.x - 20, p.z - 15, p.x + 15, p.z - 2, 0xb5afa2, DET.paving, gy + 0.03);
        this.pad(p.x - 8, p.z + 4, p.x + 24, p.z + 32, 0xa8503a, DET.asphalt, gy + 0.05);
        for (const [a, b, c, d] of [[-7, 5, 23, 5.12], [-7, 30.88, 23, 31], [-7, 5, -6.88, 31], [22.88, 5, 23, 31], [-7, 17.94, 23, 18.06], [4, 5, 4.12, 10], [12, 5, 12.12, 10], [4, 10, 12.12, 10.12], [4, 26, 4.12, 31], [12, 26, 12.12, 31], [4, 25.9, 12.12, 26]]) line(a, b, c, d, gy + 0.065);
        for (const [zz, s] of [[5.3, 1], [30.7, -1]]) {
          this.piece('metal', 0xe9e7dd, () => {
            const x = p.x + 8;
            const z = p.z + zz;
            this.sbox('detail', x - 0.09, gy, z - s * 0.6 - 0.09, x + 0.09, gy + 3.9, z - s * 0.6 + 0.09, 0x3b4450, DET.paint);
            B.box('detail', x - 0.05, gy + 3.3, Math.min(z, z - s * 0.6), x + 0.05, gy + 3.4, Math.max(z, z - s * 0.6), 0x3b4450, DET.paint);
            this.sbox('detail', x - 0.9, gy + 2.9, z - 0.03, x + 0.9, gy + 3.95, z + 0.03, 0xf1efe8, DET.paint);
            const g = new THREE.TorusGeometry(0.23, 0.02, 5, 14);
            g.rotateX(Math.PI / 2);
            g.translate(x, gy + 3.05, z + s * 0.28);
            B.geo('detail', g, 0xd05a1a);
          }, { hp: 90 });
        }
        this.mesh(p.x - 9, p.z + 33, p.x + 25, p.z + 33);
        this.mesh(p.x + 25.5, p.z + 3, p.x + 25.5, p.z + 33);
        this.house(p.x - 40, p.z + 5, 'cottage2', { y: gy, color: 0xe3d2ae, doors: ['e', 's'], roof: 'gable' });
        this.car(p.x - 14, p.z + 9, 0, 'van', 0xd9a21c, gy);
        for (const k of [0, 1, 2]) this.car(p.x - 14, p.z + 17 + k * 3.4, Math.PI / 2, null, null, gy);
        for (let i = 0; i < 5; i++) {
          this.tree(p.x - 18 + i * 8, p.z - 5.2, 0.72, i % 2 ? 'autumn' : 'oak', gy);
          this.bench(p.x - 14 + i * 8, p.z - 7, gy + 0.03, 0);
        }
        for (const s of [-1, 1]) this.put('planter', p.x - 2.5 + s * 4, gy + 0.03, p.z - 13.6, 0);
        this.put('statue', p.x - 2.5, gy + 0.03, p.z - 6, 0, { shrink: 0.7 });
        this.lamp(p.x - 10, p.z + 1, gy, 1, 0);
        this.lamp(p.x + 12, p.z + 1, gy, 1, 0);
        ring(p.houses, p.r * 0.88, (x, z, a) => this._villa(x, z, a));
        loot(8, 18);
        loot(-12, -10);
        break;
      }
      case 'castle': {
        const R = 25;
        const sh = 0xbfb29a;
        paint(-R, -R, R, R, 'dirt', 8);
        const seg = (x0, z0, x1, z1, y0, y1) => {
          const ax = x1 - x0 > z1 - z0;
          const L = ax ? x1 - x0 : z1 - z0;
          const k = Math.max(1, Math.round(L / 5));
          for (let i = 0; i < k; i++) {
            const a = (L * i) / k;
            const b = (L * (i + 1)) / k;
            this.piece('stone', sh, () => {
              const q = ax ? [x0 + a, z0, x0 + b, z1] : [x0, z0 + a, x1, z0 + b];
              this.sbox('main', q[0], y0, q[1], q[2], y1, q[3], sh, DET.stone, { ao: 0.25 });
              for (let m = 0; m < 3; m++) {
                const u = a + 0.25 + (m * (b - a)) / 3;
                for (const w of [0, 1]) {
                  const e = 0.42;
                  const M = ax ? [x0 + u, w ? z1 - e : z0, x0 + u + 1, w ? z1 : z0 + e] : [w ? x1 - e : x0, z0 + u, w ? x1 : x0 + e, z0 + u + 1];
                  this.sbox('main', M[0], y1, M[1], M[2], y1 + (w === 0 === (x0 < p.x && z0 < p.z) ? 1.2 : 0.5), M[3], sh, DET.stone);
                }
              }
            });
          }
        };
        const T = 2.4;
        const H = 7.5;
        seg(p.x - R + 3, p.z - R, p.x + R - 3, p.z - R + T, gy - 2, gy + H);
        seg(p.x - R, p.z - R + 3, p.x - R + T, p.z + R - 3, gy - 2, gy + H);
        seg(p.x + R - T, p.z - R + 3, p.x + R, p.z + R - 3, gy - 2, gy + H);
        seg(p.x - R + 3, p.z + R - T, p.x - 3, p.z + R, gy - 2, gy + H);
        seg(p.x + 3, p.z + R - T, p.x + R - 3, p.z + R, gy - 2, gy + H);
        seg(p.x - 3, p.z + R - T, p.x + 3, p.z + R, gy + 4.4, gy + H);
        for (const [tx, tz] of [[-R, -R], [R, -R], [-R, R], [R, R]]) {
          for (let k = 0; k < 4; k++) {
            this.piece('stone', sh, () => {
              const g = new THREE.CylinderGeometry(3.7, k ? 3.7 : 4.1, 3.75, 16);
              const y = gy - 1.6 + k * 3.75;
              g.translate(p.x + tx, y + 1.875, p.z + tz);
              B.geo('main', g, 0xb3a68e, DET.stone);
              this.addBox(p.x + tx - 3.1, y, p.z + tz - 3.1, p.x + tx + 3.1, y + 3.75, p.z + tz + 3.1);
            }, { hp: 600 });
          }
          this.piece('roof', 0x4a5563, () => {
            const g = new THREE.ConeGeometry(4.5, 5.4, 16);
            g.translate(p.x + tx, gy + 16.1, p.z + tz);
            B.geo('main', g, 0x55606c, DET.tiles);
            this.addBox(p.x + tx - 2.2, gy + 13.4, p.z + tz - 2.2, p.x + tx + 2.2, gy + 16.2, p.z + tz + 2.2);
          });
        }
        // wooden stairs up to the wall walk
        for (const s of [-1, 1]) this._ramp(p.x + s * (R - T - 1.2), p.z - 12, p.z + 4, 2.2, gy, gy + H, 1);
        this.house(p.x - 10, p.z - 17.5, 'keep', { y: gy, color: 0xada089, det: DET.stone, trim: 0x8f8470, doors: ['s'], battlements: true, roofStairs: true, chest: 1, shutters: false, flowers: false, doorColor: 0x4a3222 });
        this.put('well', p.x + 12, gy, p.z + 8, 0.4);
        for (let i = 0; i < 3; i++) this.put('tent', p.x - 16 + i * 5, gy, p.z + 14, 0, { top: 1.4, colors: { main: [0x7a2f2a, 0x2f4a6a, 0x5a5a34][i] } });
        for (let i = 0; i < 6; i++) this.put(i % 3 ? 'crate' : 'barrel', p.x + 6 + rnd() * 12, gy, p.z + 13 + rnd() * 6, rnd() * 0.4, { colors: { main: 0x5f4630 } });
        this.put('campfire', p.x - 3, gy, p.z + 9, 0, { top: 0.4 });
        this.put('statue', p.x - 12, gy, p.z + 5, 0.4, { shrink: 0.7 });
        ring(p.houses, p.r * 0.98, (x, z) => this.houseAt(x, z, rnd() < 0.5 ? 'cottage' : 'cottage2', { roof: 'gable', doors: ['s', 'w'], color: 0xb9a98d, det: DET.stone }));
        for (const [a, b] of [[7, 34], [-7, 34], [7, 41], [-7, 41]]) if (!this.nearRoad(p.x + a, p.z + b, 4)) this.tree(p.x + a, p.z + b, 0.95, 'cypress');
        for (const [a, b] of [[-10, 2], [8, 3], [0, 15], [-18, 0], [18, 14]]) loot(a, b);
        this.chestSpots.push({ x: p.x - R + 5, y: gy, z: p.z + R - 5, ry: Math.PI / 2 });
        break;
      }
      case 'quarry': {
        paint(-42, -42, 42, 42, 'rock', 12);
        for (let i = 0; i < 26; i++) {
          const a = rnd() * Math.PI * 2;
          const d = 12 + rnd() * (p.r - 14);
          const x = p.x + Math.cos(a) * d;
          const z = p.z + Math.sin(a) * d;
          const s = 1.1 + rnd() * 2.2;
          if (this.nearRoad(x, z, s + 5)) continue;
          this.put(`rock${1 + Math.floor(rnd() * 4)}`, x, terrainHeight(x, z) - 0.35, z, rnd() * 6, { kind: 'rock', tone: 0x9a948a, scale: s, shrink: 0.8 });
        }
        // conveyor belt to the crusher
        this.piece('metal', 0xc47a1c, () => {
          for (let i = 0; i < 8; i++) {
            const x0 = p.x - 16 + i * 4;
            const y = gy + 1 + i * 0.75;
            B.quad('main', [x0, y, p.z + 0.9], [x0 + 4, y + 0.75, p.z + 0.9], [x0 + 4, y + 0.75, p.z - 0.9], [x0, y, p.z - 0.9], 0x2a2c30, DET.fabric);
            for (const s of [-1, 1]) {
              B.quad('main', [x0, y - 0.5, p.z + s * 0.92], [x0 + 4, y + 0.25, p.z + s * 0.92], [x0 + 4, y + 0.95, p.z + s * 0.92], [x0, y + 0.2, p.z + s * 0.92], 0xc47a1c, DET.metal);
              B.quad('main', [x0, y + 0.2, p.z + s * 0.92], [x0 + 4, y + 0.95, p.z + s * 0.92], [x0 + 4, y + 0.25, p.z + s * 0.92], [x0, y - 0.5, p.z + s * 0.92], 0xc47a1c, DET.metal);
            }
            this.sbox('main', x0 + 1.8, gy - 0.4, p.z - 0.15, x0 + 2.1, y + 0.3, p.z + 0.15, 0x8a5a1c, DET.paint);
            const b = this.addBox(x0, y - 0.5, p.z - 0.95, x0 + 4, y + 0.8, p.z + 0.95);
            b.hf = (x) => y + ((x - x0) / 4) * 0.75;
            b.thick = 0.6;
            b.down = [-1, 0, 0.19];
          }
        }, { hp: 500 });
        this.piece('metal', 0x8a6a3a, () => {
          const x = p.x + 19;
          this.sbox('main', x - 3, gy - 0.5, p.z - 3, x + 3, gy + 5.4, p.z + 3, 0x9a7a3c, DET.metal, { ao: 0.2 });
          const g = new THREE.CylinderGeometry(4.2, 2.4, 2.6, 4);
          g.rotateY(Math.PI / 4);
          g.translate(x, gy + 6.7, p.z);
          B.geo('main', g.toNonIndexed(), 0x7a5f2c, DET.metal);
          this.addBox(x - 2.4, gy + 5.4, p.z - 2.4, x + 2.4, gy + 8, p.z + 2.4);
        }, { hp: 500 });
        // heaps of gravel
        for (const [a, b, s] of [[26, -10, 4.4], [27, 9, 3.6], [-20, 12, 4]]) {
          this.piece('rock', 0x9a948a, () => {
            const g = new THREE.ConeGeometry(s, s * 0.62, 14, 3);
            g.translate(p.x + a, gy + s * 0.3, p.z + b);
            B.geo('main', g, 0x9a948a, DET.dirt);
            for (let k = 0; k < 3; k++) this.addBox(p.x + a - s * (0.75 - k * 0.24), gy, p.z + b - s * (0.75 - k * 0.24), p.x + a + s * (0.75 - k * 0.24), gy + s * (0.16 + k * 0.16), p.z + b + s * (0.75 - k * 0.24));
          }, { hp: 400 });
        }
        for (const k of [0, 1]) this.car(p.x + 6 - k * 7, p.z + 14, Math.PI / 2, 'van', 0xd9a21c, gy);
        this.houseAt(p.x - 22, p.z - 20, 'warehouse', { y: gy, tall: 1, color: 0x8f9aa3, det: DET.metal, doors: ['s', 'e'], roof: 'gable', roofDet: DET.metal, tile: 0x6a737c, pitch: 1.8, chest: 1, chimney: false }, 4, 3);
        ring(p.houses, p.r * 0.86, (x, z) => this.houseAt(x, z, 'portable', { doors: ['s', 'n'], color: 0xd6d2c4, det: DET.metal, shutters: false }, 2, 1));
        for (let i = 0; i < 7; i++) this.put(['crate', 'barrel', 'pallet', 'cone', 'barrier', 'tires', 'generator'][i], p.x - 6 + rnd() * 24, gy, p.z - 8 - rnd() * 10, rnd() * 3, { colors: i === 1 ? { main: 0x2f5d8a } : null });
        this.lamp(p.x, p.z + 8, gy, 0, -1, true);
        for (const [a, b] of [[4, 6], [-12, 4], [14, -8], [-4, -10], [22, 3], [-26, 14]]) loot(a, b);
        break;
      }
      case 'harbor': {
        const cont = [0x9a3a30, 0x2f5590, 0x2f6b4a, 0xb8702a, 0x2a7a78, 0xa8a49a];
        paint(-40, -40, 34, 34, 'dirt', 10);
        this.pad(p.x - 30, p.z - 25, p.x + 20, p.z + 20, 0x9a978e, DET.concrete, gy + 0.04);
        this.house(p.x - 20, p.z - 15, 'warehouse', { y: gy, tall: 2, color: 0x7d95a2, det: DET.metal, doors: ['w', 'e', 's'], chest: 1, roof: 'gable', roofDet: DET.metal, tile: 0x5a656e, pitch: 2.4, chimney: false, shop: 20 });
        const dx = Math.SQRT1_2;
        const dz = Math.SQRT1_2;
        for (let i = 0; i < 3; i++) {
          const off = (i - 1) * 17;
          const sx = p.x + dx * 34 - dz * off;
          const sz = p.z + dz * 34 + dx * off;
          for (let k = 0; k < 15; k++) {
            const px = sx + dx * k * 3.6;
            const pz = sz + dz * k * 3.6;
            const t = terrainHeight(px, pz);
            const y = Math.max(1.35, Math.min(gy, t + 0.25));
            this.piece('crate', 0x8a6a44, () => {
              this.sbox('main', px - 2.4, y - 0.3, pz - 2.4, px + 2.4, y, pz + 2.4, 0x8f7350, DET.planks);
              for (const s of [-1, 1]) B.box('main', px - s * 2.1 - 0.16, Math.min(t, 0) - 1, pz + s * 2.1 - 0.16, px - s * 2.1 + 0.16, y + 0.5, pz + s * 2.1 + 0.16, 0x5b4733, DET.bark);
            }, { hp: 200 });
          }
          for (const s of [-1, 1]) {
            const k = 8 + i * 2;
            const bx = sx + dx * k * 3.6 - dz * s * 4.3;
            const bz = sz + dz * k * 3.6 + dx * s * 4.3;
            if (terrainHeight(bx, bz) < -0.8) this.put('boat', bx, -0.12, bz, Math.PI / 4 + (s > 0 ? Math.PI : 0), { scale: 1.35, shrink: 0.7, colors: { white: [0xe9e6df, 0x3a6a9a, 0xa8322a][i] } });
          }
          this.lamp(sx, sz, gy, dx, dz);
        }
        // stacks of containers in rows, with lanes in between
        for (let i = 0; i < 4; i++) {
          for (let j = 0; j < 3; j++) {
            const x = p.x - 26 + i * 4.4;
            const z = p.z + 12 + j * 7.2;
            if (rnd() < 0.18 || this.nearRoad(x, z, 8)) continue;
            const n = 1 + Math.floor(rnd() * 2.6);
            const y = terrainHeight(x, z);
            for (let k = 0; k < n; k++) this.put('container', x, y + k * 2.6 - 0.05, z, rnd() < 0.5 ? 0 : Math.PI, { colors: { main: cont[Math.floor(rnd() * 6)] }, hp: 300 });
            if (rnd() < 0.5) this.lootSpots.push({ x, y: y + 2.6 * n, z, indoor: false });
          }
        }
        // gantry crane across the yard
        const gx = p.x + 12;
        const gz = p.z + 22;
        this.piece('metal', 0xd0932a, () => {
          for (const a of [-1, 1]) for (const b of [-1, 1]) this.sbox('main', gx + a * 9 - 0.35, gy, gz + b * 3 - 0.35, gx + a * 9 + 0.35, gy + 12, gz + b * 3 + 0.35, 0xc78a22, DET.paint);
          for (const b of [-1, 1]) this.sbox('main', gx - 13, gy + 12, gz + b * 3 - 0.4, gx + 13, gy + 13, gz + b * 3 + 0.4, 0xc78a22, DET.paint);
          for (const a of [-1, 1]) this.sbox('main', gx + a * 9 - 0.3, gy + 5, gz - 3, gx + a * 9 + 0.3, gy + 5.5, gz + 3, 0xa8741c, DET.paint);
          this.sbox('main', gx - 4, gy + 13, gz - 3.4, gx, gy + 14.8, gz + 3.4, 0x3b4450, DET.metal);
          B.box('detail', gx - 2.05, gy + 7.2, gz - 0.04, gx - 1.95, gy + 12, gz + 0.04, 0x1b1c1f);
        }, { hp: 700 });
        this.put('container', gx - 2, gy + 4.6, gz, Math.PI / 2, { colors: { main: 0x9a3a30 }, hp: 200 });
        for (let i = 0; i < 8; i++) this.put(['crate', 'barrel', 'pallet', 'crate'][i % 4], p.x + 6 + rnd() * 12, gy + 0.04, p.z - 20 + rnd() * 30, rnd(), { colors: { main: 0x2f5d8a } });
        ring(p.houses, p.r * 0.72, (x, z) => this.houseAt(x, z, rnd() < 0.5 ? 'cottage2' : 'villa', { doors: ['s', 'n'], roof: 'gable', shutters: true }));
        this.car(p.x - 26, p.z - 4, 0.1, 'van', null, gy);
        this.car(p.x + 10, p.z - 18, 1.6, null, null, gy);
        loot(4, 12);
        loot(16, 4);
        break;
      }
      case 'farm': {
        this.house(p.x - 10, p.z - 10, 'barn', { y: gy, tall: 2, color: 0x9a3a2c, det: DET.planks, trim: 0xf0ebdf, doors: ['s', 'n'], chest: 1, roof: 'gable', tile: 0x5f6468, roofDet: DET.metal, pitch: 4, steep: 0.6, chimney: false, ceil: 'f' });
        this.house(p.x + 20, p.z - 25, 'farmhouse', { y: gy, color: 0xe6d3ab, doors: ['w', 's'], roof: 'gable', chest: 0.9, shop: undefined });
        paint(-16, -16, 20, 12, 'dirt', 6);
        for (const k of [0, 1]) {
          const sx = p.x - 17 - k * 6.4;
          const sz = p.z - 6;
          this.piece('metal', 0xb9bfc5, () => {
            const g = new THREE.CylinderGeometry(2.6, 2.6, 11, 20);
            g.translate(sx, gy + 5.5, sz);
            B.geo('main', g, 0xaeb4b8, DET.metal, 0, 90);
            const c = new THREE.SphereGeometry(2.62, 18, 6, 0, Math.PI * 2, 0, Math.PI / 2);
            c.scale(1, 0.6, 1);
            c.translate(sx, gy + 11, sz);
            B.geo('main', c, 0x9aa1a6, DET.paint, 0, 90);
            for (let i = 0; i < 18; i++) B.box('detail', sx - 0.25, gy + 0.6 + i * 0.6, sz + 2.62, sx + 0.25, gy + 0.66 + i * 0.6, sz + 2.72, 0x55595e);
            this.addBox(sx - 2.2, gy, sz - 2.2, sx + 2.2, gy + 11.6, sz + 2.2);
          }, { hp: 600 });
        }
        // fields: ploughed rows, wheat, bales
        this.ground.push([p.x - 34, p.z + 14, p.x - 4, p.z + 42, 'dirt', 3]);
        for (let r = 0; r < 9; r++) for (let k = 0; k < 22; k++) this.tufts.push([p.x - 33 + r * 3.4, p.z + 15 + k * 1.25, 1.5 + rnd() * 0.5, 1]);
        for (let i = 0; i < 9; i++) {
          const hx = p.x + 4 + rnd() * 30;
          const hz = p.z + 15 + rnd() * 24;
          if (this.nearRoad(hx, hz, 5)) continue;
          this.put(rnd() < 0.6 ? 'hay' : 'hay_bale', hx, terrainHeight(hx, hz), hz, rnd() * 3, { kind: 'hedge', tone: 0xd2ae5a, shrink: 0.85 });
        }
        this.put('scarecrow', p.x - 18, terrainHeight(p.x - 18, p.z + 28), p.z + 28, 0.4, { shrink: 0.4, colors: { main: 0x5a6a8a } });
        this.put('water_tower', p.x + 12, gy, p.z - 22, 0, { shrink: 0.85, hp: 300 });
        this.put('well', p.x + 14, gy, p.z + 5, 0.3);
        this.fence(p.x - 36, p.z + 44, p.x + 38, p.z + 44, 0x8a6a48, true);
        this.fence(p.x - 36, p.z + 13, p.x - 36, p.z + 44, 0x8a6a48, true);
        this.fence(p.x + 2, p.z + 13, p.x + 38, p.z + 13, 0x8a6a48, true);
        this.car(p.x + 16, p.z - 3, 0.2, 'suv', 0x3f6a3a, gy);
        for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
          const x = p.x + 40 + i * 6;
          const z = p.z - 12 + j * 6;
          if (terrainHeight(x, z) > 2 && !this.nearRoad(x, z, 5) && waterDist(x, z) > 8) this.tree(x, z, 0.85 + rnd() * 0.3, 'olive');
        }
        this.billboard(p.x - 2, p.z + 12, gy, 21, 'x', 1, 2.6);
        ring(p.houses, p.r * 0.92, (x, z) => this.houseAt(x, z, 'cottage2', { roof: 'gable', doors: ['s'] }));
        loot(4, 24);
        loot(-20, 34);
        break;
      }
      case 'gas': {
        this.pad(p.x - 20, p.z - 14, p.x + 18, p.z + 14, 0x55565a, DET.asphalt, gy + 0.05);
        this.house(p.x - 20, p.z - 5, 'station', { y: gy, doors: ['e', 's'], color: 0xe9e7e0, trim: 0xb3312a, chest: 1, shop: 15, awning: 0xb3312a, shutters: false, roof: 'flat' });
        this.piece('roof', 0xb3312a, () => {
          this.sbox('main', p.x - 3, gy + 5, p.z - 8.5, p.x + 13, gy + 5.75, p.z + 8.5, 0xb3312a, DET.paint, { faces: F_ALL & ~F_PY });
          this.sbox('main', p.x - 3.02, gy + 5.2, p.z - 8.52, p.x + 13.02, gy + 5.45, p.z + 8.52, 0xf1efe8, DET.paint, { faces: F_ALL & ~F_PY & ~F_NY, collide: false });
          B.box('main', p.x - 3, gy + 5, p.z - 8.5, p.x + 13, gy + 5.75, p.z + 8.5, 0x8f8d88, DET.concrete, { faces: F_PY });
          for (const a of [-3.5, 3.5]) B.box('detail', p.x - 1, gy + 4.96, p.z + a - 0.3, p.x + 11, gy + 5, p.z + a + 0.3, 0xfffbe8, 0, { emi: 40 });
        });
        for (const [a, b] of [[0, -6], [10, -6], [0, 6], [10, 6]]) this.prop('metal', p.x + a - 0.22, gy, p.z + b - 0.22, p.x + a + 0.22, gy + 5, p.z + b + 0.22, 0xe9e7e0, DET.paint, { layer: 'main' });
        for (const oz of [-3.5, 3.5]) {
          this.prop('stone', p.x + 1.4, gy, p.z + oz - 0.8, p.x + 8.6, gy + 0.18, p.z + oz + 0.8, 0xb0aba0, DET.concrete);
          for (const ox of [3, 7]) this.put('gas_pump', p.x + ox, gy + 0.18, p.z + oz, 0, { kind: 'car', hp: 150, colors: { main: 0xb3312a } }).explosive = true;
        }
        this.car(p.x + 5, p.z + 6.8, Math.PI / 2, null, null, gy);
        this.car(p.x + 3, p.z, -Math.PI / 2, null, null, gy);
        this.car(p.x - 14, p.z + 9.5, Math.PI / 2, null, null, gy);
        this.billboard(p.x + 17, p.z - 12, gy, 15, 'z', 1, 5);
        this.put('vending', p.x - 9.4, gy + 0.05, p.z - 3.5, Math.PI / 2, { colors: { main: 0x2c5fa8 } });
        this.put('phone_booth', p.x - 9.4, gy + 0.05, p.z - 7, Math.PI / 2, { hp: 90 });
        this.put('tires', p.x - 8.8, gy + 0.05, p.z + 7, 0);
        this.put('dumpster', p.x - 18, gy + 0.05, p.z + 8, 0);
        this.lamp(p.x + 15, p.z + 10, gy, -1, 0, true);
        ring(p.houses, p.r * 1.0, (x, z) => this.houseAt(x, z, 'bungalow', { doors: ['n', 's'], roof: 'gable' }));
        loot(6, 0, 5.75);
        loot(12, 11);
        break;
      }
      case 'lighthouse': {
        for (let i = 0; i < 6; i++) {
          this.piece('stone', i % 2 ? 0xb3402f : 0xf1ede3, () => {
            const g = new THREE.CylinderGeometry(3.1 - i * 0.18, 3.28 - i * 0.18, 4, 22);
            g.translate(p.x, gy + 2 + i * 4, p.z);
            B.geo('main', g, i % 2 ? 0xb3402f : 0xf1ede3, DET.plaster);
            if (i) B.box('detail', p.x - 0.35, gy + i * 4 + 1.4, p.z + 3.05 - i * 0.18, p.x + 0.35, gy + i * 4 + 2.6, p.z + 3.2 - i * 0.18, 0x24303a);
            else B.model('detail', 'door', p.x, gy, p.z + 3.2, 0, [1.3, 1.1, 1.6], { main: 0x3a5a4a });
            const r = 2.6 - i * 0.1;
            this.addBox(p.x - r, gy + i * 4, p.z - r, p.x + r, gy + i * 4 + 4, p.z + r);
          }, { hp: 900 });
        }
        this.piece('metal', 0x3b4450, () => {
          const d = new THREE.CylinderGeometry(3, 2.8, 0.3, 22);
          d.translate(p.x, gy + 24.1, p.z);
          B.geo('main', d, 0x3b4450, DET.paint);
          const g = new THREE.CylinderGeometry(1.7, 1.7, 2.2, 12);
          g.translate(p.x, gy + 25.3, p.z);
          B.geo('main', g, 0xfde8a6, 0, 50);
          for (let k = 0; k < 12; k++) B.box('detail', p.x + Math.cos(k * 0.524) * 2.8 - 0.03, gy + 24.2, p.z + Math.sin(k * 0.524) * 2.8 - 0.03, p.x + Math.cos(k * 0.524) * 2.8 + 0.03, gy + 25.2, p.z + Math.sin(k * 0.524) * 2.8 + 0.03, 0x24282e);
          const c = new THREE.ConeGeometry(2.3, 1.7, 16);
          c.translate(p.x, gy + 27.2, p.z);
          B.geo('main', c, 0xb3402f, DET.paint);
          this.addBox(p.x - 1.6, gy + 24, p.z - 1.6, p.x + 1.6, gy + 27, p.z + 1.6);
        });
        ring(p.houses, 17, (x, z) => this.houseAt(x, z, 'cottage', { doors: ['s', 'e'], color: 0xf1ede3, det: DET.stone, roof: 'gable', tile: 0xa24b34 }, 2, 2));
        for (let i = 0; i < 9; i++) {
          const a = i * 0.7 + rnd() * 0.3;
          const x = p.x + Math.cos(a) * (24 + rnd() * 12);
          const z = p.z + Math.sin(a) * (24 + rnd() * 12);
          if (terrainHeight(x, z) > 0.5 && !this.nearRoad(x, z, 6)) this.put(`rock${1 + (i % 4)}`, x, terrainHeight(x, z) - 0.3, z, rnd() * 6, { kind: 'rock', tone: 0x9a948a, scale: 1.2 + rnd(), shrink: 0.8 });
        }
        this.bench(p.x + 6, p.z + 6, gy, 0.6);
        loot(5, 5);
        loot(-6, 3);
        break;
      }
      case 'garage': {
        this.pad(p.x - 24, p.z - 16, p.x + 24, p.z + 22, 0x55565a, DET.asphalt, gy + 0.05);
        this.house(p.x - 15, p.z - 15, 'garage', { y: gy, color: 0x4c5a6a, det: DET.metal, trim: 0xd9a21c, doors: ['s', 'n', 'e'], garage: 's', chest: 1, shop: 9, shutters: false, plinth: 0x3b4048 });
        this.houseAt(p.x + 14, p.z + 30, 'warehouse', { y: gy, tall: 1, color: 0x66717c, det: DET.metal, trim: 0xd9a21c, doors: ['n', 'w'], roof: 'gable', roofDet: DET.metal, tile: 0x4a545c, pitch: 1.6, chimney: false }, 4, 3);
        const cols = [0xa8322a, 0xd9a21c, 0x2c5fa8, 0x2f7a4a];
        for (let i = 0; i < 4; i++) this.car(p.x - 21 + i * 4.4, p.z + 9, 0, 'sport', cols[i], gy);
        for (let i = 0; i < 3; i++) this.car(p.x - 20 + i * 2, p.z + 17, 0, 'bike', cols[i + 1], gy);
        // practice straight with tyres and kerbs
        for (let i = 0; i < 8; i++) this.put('tires', p.x + 2 + i * 1.6, gy + 0.05, p.z + 20.5, i, { scale: 1.1, hp: 60 });
        for (let i = 0; i < 6; i++) this.put('cone', p.x - 2 + i * 3, gy + 0.05, p.z + 13 + (i % 2) * 1.6, 0, { hp: 20 });
        for (let i = 0; i < 12; i++) this.pad(p.x + i * 1.6 + 1, p.z + 18, p.x + i * 1.6 + 2.6, p.z + 19, i % 2 ? 0xb3312a : 0xf1efe8, DET.paint, gy + 0.07);
        for (let i = 0; i < 5; i++) this.put('barrel', p.x + 17 + (i % 3) * 0.75, gy + 0.05, p.z - 3 + Math.floor(i / 3) * 0.75, 0, { colors: { main: i % 2 ? 0x2f5d8a : 0x3a3d42 } });
        this.put('container', p.x + 21, gy, p.z - 11, 0, { colors: { main: 0xb8702a } });
        this.billboard(p.x - 19, p.z - 8, gy, 9, 'x', 1, 4);
        this.lamp(p.x - 22, p.z + 12, gy, 1, 0, true);
        this.lamp(p.x + 21, p.z + 6, gy, -1, 0, true);
        ring(p.houses, p.r * 1.0, (x, z) => this.houseAt(x, z, 'bungalow', { roof: 'gable', doors: ['s', 'n'] }));
        loot(4, 14);
        loot(-8, 4);
        break;
      }
      case 'fair': return this._fair(p, loot, paint);
      case 'camp': {
        paint(-14, -14, 14, 14, 'dirt', 8);
        this.put('campfire', p.x, gy, p.z, 0, { top: 0.4, scale: 1.3 });
        for (let i = 0; i < 5; i++) {
          const a = i * 1.257 + 0.3;
          this.put('log', p.x + Math.cos(a) * 3.2, gy, p.z + Math.sin(a) * 3.2, Math.PI / 2 - a, { top: 0.46, shrink: 0.7 });
          const t = a + 0.6;
          this.put('tent', p.x + Math.cos(t) * 11, gy, p.z + Math.sin(t) * 11, Math.PI * 1.5 - t, { top: 1.4, shrink: 0.75, colors: { main: [0xb8702a, 0x2f5d8a, 0x3a6a44, 0x9a3a30, 0x6a4a7a][i] } });
        }
        ring(p.houses, 27, (x, z) => this.houseAt(x, z, 'cabin', { y: null, color: 0x8a5f3c, det: DET.planks, trim: 0x5b3f28, roof: 'gable', tile: 0x5a4a3c, roofDet: DET.planks, doors: ['s', 'n'], shutters: true, plinth: 0x8f8778 }, 2, 2), 9);
        for (let i = 0; i < 70; i++) {
          const a = rnd() * 6.283;
          const d = 18 + rnd() * 34;
          const x = p.x + Math.cos(a) * d;
          const z = p.z + Math.sin(a) * d;
          if (this.nearRoad(x, z, 6) || this.buildingRects.some((b) => x > b.x0 - 3 && x < b.x1 + 3 && z > b.z0 - 3 && z < b.z1 + 3)) continue;
          this.tree(x, z, 0.95 + rnd() * 0.6, rnd() < 0.8 ? 'fir' : 'oak');
        }
        this.put('signpost', p.x + 6, gy, p.z - 4, 0.5);
        this.put('stump', p.x + 5, gy, p.z + 5, 0);
        this.put('crate', p.x - 7, gy, p.z - 3, 0.3);
        this.car(p.x - 9, p.z + 6, 0.8, 'van', 0xe8dcc0, gy);
        this.billboard(p.x + 9, p.z + 14, gy, 19, 'x', 1, 2.6);
        loot(3, 7);
        loot(-6, -8);
        this.chestSpots.push({ x: p.x + 7.5, y: gy, z: p.z - 7, ry: 0.4 });
        break;
      }
      case 'power': {
        this.pad(p.x - 28, p.z - 24, p.x + 28, p.z + 24, 0x9a978e, DET.concrete, gy + 0.04);
        this.house(p.x - 10, p.z + 5, 'control', { y: gy, color: 0xb9b3a4, det: DET.concrete, doors: ['n', 's'], shutters: false, chest: 1, shop: 18, trim: 0xd9a21c });
        // cooling towers
        for (const s of [-1, 1]) {
          const x = p.x + s * 13;
          const z = p.z - 12;
          const pts = [];
          for (let i = 0; i <= 10; i++) pts.push(new THREE.Vector2(5.2 + 3.6 * Math.pow(Math.abs(i / 10 - 0.72) / 0.72, 1.8), i * 2.2));
          for (let k = 0; k < 2; k++) {
            this.piece('stone', 0xc9c4b8, () => {
              const g = new THREE.LatheGeometry(pts.slice(k * 5, k * 5 + 6), 26);
              g.translate(x, gy, z);
              const i = g.clone();
              i.index.array.reverse();
              const n = i.attributes.normal;
              for (let q = 0; q < n.array.length; q++) n.array[q] *= -1;
              const flip = g.attributes.normal.getX(0) * 1 < 0;
              void flip;
              B.geo('main', g, 0xc4beb0, DET.concrete);
              B.geo('main', i, 0x8f8a80, DET.concrete);
              const r = k ? 4.6 : 6.4;
              this.addBox(x - r, gy + k * 11, z - r, x + r, gy + (k + 1) * 11, z + r);
            }, { hp: 1200 });
          }
          for (let q = 0; q < 2; q++) this.piece('stone', 0xb3312a, () => {
            const g = new THREE.CylinderGeometry(5.35 + q * 0.05, 5.3, 0.9, 26, 1, true);
            g.translate(x, gy + 19 + q * 1.9, z);
            B.geo('detail', g, q ? 0xb3312a : 0xf1efe8, DET.paint);
            this.addBox(x - 0.1, gy + 19, z - 0.1, x + 0.1, gy + 19.1, z + 0.1);
          });
        }
        // transformers
        for (let i = 0; i < 4; i++) {
          this.put('generator', p.x + 14 + (i % 2) * 5, gy + 0.04, p.z + 5 + Math.floor(i / 2) * 5, 0, { colors: { yellow: 0x7a8a80 }, hp: 160 });
          this.put('electric_panel', p.x - 16 - i * 1.2, gy + 0.04, p.z + 6, Math.PI);
        }
        for (const [a, b] of [[-24, 18], [24, 18]]) this._pylon(p.x + a, p.z + b);
        this._pylon(p.x + 62, p.z + 38);
        this._pylon(p.x - 62, p.z + 34);
        this.mesh(p.x - 29, p.z - 25, p.x + 29, p.z - 25, 3);
        this.mesh(p.x - 29, p.z - 25, p.x - 29, p.z + 25, 3);
        this.mesh(p.x + 29, p.z - 25, p.x + 29, p.z + 25, 3);
        for (let i = 0; i < 6; i++) this.put(['barrel', 'crate', 'gas_bottle'][i % 3], p.x - 22 + rnd() * 8, gy + 0.04, p.z - 2 + rnd() * 6, rnd(), { colors: { main: 0xd9a21c } });
        this.car(p.x + 1, p.z + 21, Math.PI / 2, 'van', 0xe9e7e0, gy);
        ring(p.houses, p.r * 1.05, (x, z) => this.houseAt(x, z, 'portable', { doors: ['s'], color: 0xd6d2c4, det: DET.metal, shutters: false }, 2, 1));
        loot(0, -3);
        loot(-20, 12);
        loot(18, 14);
        break;
      }
      case 'stadium': return this._stadium(p, loot);
      case 'lake': {
        // huts, jetty and boats around the water
        ring(p.houses, 47, (x, z) => this.houseAt(x, z, 'cabin', { color: 0x8a5f3c, det: DET.planks, trim: 0x5b3f28, roof: 'gable', tile: 0x5a4a3c, roofDet: DET.planks, doors: ['s', 'n'], plinth: 0x8f8778 }, 2, 2), 7);
        for (let k = 0; k < 6; k++) {
          const px = p.x + 36 - k * 3.4;
          const pz = p.z - 4;
          this.piece('crate', 0x8a6a44, () => {
            this.sbox('main', px - 1.75, 0.95, pz - 1.3, px + 1.75, 1.2, pz + 1.3, 0x8f7350, DET.planks);
            for (const s of [-1, 1]) B.box('main', px - 0.12, -3, pz + s * 1.2 - 0.12, px + 0.12, 1.7, pz + s * 1.2 + 0.12, 0x5b4733, DET.bark);
          }, { hp: 120 });
        }
        this.put('boat', p.x + 16, -0.1, p.z + 1, 0.8, { shrink: 0.7 });
        this.put('boat', p.x - 12, -0.1, p.z + 8, 2.4, { shrink: 0.7, colors: { white: 0x7a3a2c } });
        this.lootSpots.push({ x: p.x + 20, y: 1.22, z: p.z - 4, indoor: false });
        for (let i = 0; i < 16; i++) {
          const a = i * 0.393 + rnd() * 0.2;
          const x = p.x + Math.cos(a) * (42 + rnd() * 6);
          const z = p.z + Math.sin(a) * (40 + rnd() * 6);
          if (terrainHeight(x, z) < 1.4 || this.nearRoad(x, z, 6) || this.buildingRects.some((b) => x > b.x0 - 3 && x < b.x1 + 3 && z > b.z0 - 3 && z < b.z1 + 3)) continue;
          if (i % 4 === 0) this.bench(x, z, terrainHeight(x, z), Math.atan2(p.x - x, p.z - z));
          else this.tree(x, z, 0.8 + rnd() * 0.5, ['oak', 'umbrella', 'autumn'][i % 3]);
        }
        break;
      }
      default: {
        // garden suburb: houses along the lane, each with fence, hedge, driveway and a car
        ring(p.houses, p.r * 0.56, (x, z, a) => this._villa(x, z, a), 9);
        ring(6, p.r * 1.02, (x, z, a) => this._villa(x, z, a), 9);
        this.lootSpots.push({ x: p.x, y: gy, z: p.z, indoor: false });
        for (let i = 0; i < 4; i++) {
          const x = p.x + Math.cos(i * 1.57 + 0.7) * 8;
          const z = p.z + Math.sin(i * 1.57 + 0.7) * 8;
          if (!this.nearRoad(x, z, 5.5)) this.tree(x, z, 0.8, i % 2 ? 'autumn' : 'oak');
        }
      }
    }
  }

  // straight wooden ramp along z
  _ramp(x, z0, z1, w, y0, y1, dir) {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const a = z0 + ((z1 - z0) * i) / n;
      const b = z0 + ((z1 - z0) * (i + 1)) / n;
      const t = (q) => (dir > 0 ? (q - z0) / (z1 - z0) : (z1 - q) / (z1 - z0));
      const ya = y0 + (y1 - y0) * t(a);
      const yb = y0 + (y1 - y0) * t(b);
      this.piece('stairs', 0x7a5a3a, () => {
        const B = this.batch;
        const l = x - w / 2;
        const r = x + w / 2;
        B.quad('main', [l, yb, b], [r, yb, b], [r, ya, a], [l, ya, a], 0x8a6844, DET.planks, [0, 0, 0, w, b - a, w, b - a, 0]);
        B.quad('main', [l, ya - 0.2, a], [r, ya - 0.2, a], [r, yb - 0.2, b], [l, yb - 0.2, b], 0x6a4e32, DET.planks);
        for (const [q, s] of [[l, -1], [r, 1]]) {
          const f = [[q, ya - 0.2, a], [q, yb - 0.2, b], [q, yb, b], [q, ya, a]];
          B.quad('main', ...(s < 0 ? f : f.reverse()), 0x5b4128, DET.wood);
          const yy = (ya + yb) / 2;
          if (yy - y0 > 0.8) this.sbox('main', q - 0.12, y0 - 0.3, (a + b) / 2 - 0.12, q + 0.12, yy - 0.15, (a + b) / 2 + 0.12, 0x5b4128, DET.wood);
        }
        const bb = this.addBox(l, Math.min(ya, yb) - 0.2, a, r, Math.max(ya, yb), b);
        bb.hf = (_x, z) => ya + ((yb - ya) * (z - a)) / (b - a);
        bb.thick = 0.25;
        bb.down = [0, -dir, (y1 - y0) / (z1 - z0)];
      }, { hp: 160 });
    }
  }

  _pylon(x, z) {
    const y = terrainHeight(x, z);
    if (y < 1) return;
    this.piece('metal', 0x7d858d, () => {
      const B = this.batch;
      const H = 16;
      const bar = (a, b, r = 0.07) => {
        const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        const g = new THREE.CylinderGeometry(r, r, d.length(), 4);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize()));
        g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
        B.geo('detail', g, 0x7d858d, DET.flat, 0, 120);
      };
      const at = (sx, sz, t) => [x + sx * (1.7 - 1.35 * t), y + t * H, z + sz * (1.7 - 1.35 * t)];
      for (const [a, b] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
        bar(at(a, b, 0), at(a, b, 1), 0.1);
        for (let k = 0; k < 5; k++) {
          bar(at(a, b, k / 5), at(b, -a, (k + 1) / 5));
          bar(at(a, b, (k + 1) / 5), at(b, -a, (k + 1) / 5));
        }
      }
      for (const h of [11, 13.5]) for (const s of [-1, 1]) {
        bar([x, y + h, z], [x + s * 4.4, y + h, z], 0.08);
        bar([x, y + h + 1.1, z], [x + s * 4.4, y + h, z]);
        B.box('detail', x + s * 4.3, y + h - 0.7, z - 0.08, x + s * 4.46, y + h, z + 0.08, 0x9a6a4a);
      }
      this.addBox(x - 1.3, y, z - 1.3, x + 1.3, y + 9, z + 1.3);
    }, { hp: 300 });
  }

  // ---------------- fun fair -----------------
  _fair(p, loot, paint) {
    const rnd = this.rnd;
    const B = this.batch;
    const gy = p.h;
    paint(-46, -46, 46, 46, 'dirt', 9);
    this.pad(p.x - 5, p.z - 40, p.x + 5, p.z + 40, 0xb0a184, DET.cobble, gy + 0.03);
    this.pad(p.x - 40, p.z - 5, p.x + 40, p.z + 5, 0xb0a184, DET.cobble, gy + 0.035);
    // entrance arch
    this.piece('metal', 0x5a2f8a, () => {
      for (const s of [-1, 1]) this.sbox('main', p.x + s * 5.5 - 0.6, gy, p.z + 41.4, p.x + s * 5.5 + 0.6, gy + 6.4, p.z + 42.6, s > 0 ? 0xa8322a : 0x2f5a8c, DET.planks);
      this.sbox('main', p.x - 6.1, gy + 5, p.z + 41.6, p.x + 6.1, gy + 6.9, p.z + 42.4, 0x4a2a70, DET.planks);
      this.signOn(16, 'x', p.x, gy + 5.95, p.z + 42.46, 1, 9.6, 1.3);
      this.signOn(16, 'x', p.x, gy + 5.95, p.z + 41.54, -1, 9.6, 1.3);
      for (let i = 0; i < 24; i++) B.box('detail', p.x - 6 + i * 0.52, gy + 6.95, p.z + 41.92, p.x - 5.84 + i * 0.52, gy + 7.11, p.z + 42.08, i % 2 ? 0xffd98a : 0xff7a5a, 0, { emi: 50 });
    }, { hp: 300 });
    // ferris wheel
    const wx = p.x - 24;
    const wz = p.z - 22;
    const R = 11;
    const cy = gy + R + 2.6;
    const bar = (a, b, r, hex, met = 0) => {
      const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const g = new THREE.CylinderGeometry(r, r, d.length(), 5);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
      g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      B.geo('main', g, hex, DET.paint, 0, met);
    };
    this.piece('metal', 0xd8d4c8, () => {
      for (const s of [-1, 1]) {
        for (const q of [-1, 1]) bar([wx + q * 5, gy - 0.3, wz + s * 2.6], [wx, cy, wz + s * 1.5], 0.24, 0xe6e1d4);
        this.addBox(wx - 5.4, gy, wz + s * 2.3 - 0.4, wx - 4.4, gy + 2.4, wz + s * 2.3 + 0.6);
        this.addBox(wx + 4.4, gy, wz + s * 2.3 - 0.4, wx + 5.4, gy + 2.4, wz + s * 2.3 + 0.6);
        const g = new THREE.TorusGeometry(R, 0.14, 5, 40);
        g.translate(wx, cy, wz + s * 1.1);
        B.geo('main', g, 0xa8322a, DET.paint);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          bar([wx, cy, wz + s * 1.1], [wx + Math.cos(a) * R, cy + Math.sin(a) * R, wz + s * 1.1], 0.05, 0xe6e1d4);
          B.box('detail', wx + Math.cos(a + 0.13) * (R + 0.2) - 0.12, cy + Math.sin(a + 0.13) * (R + 0.2) - 0.12, wz + s * 1.1 - 0.12, wx + Math.cos(a + 0.13) * (R + 0.2) + 0.12, cy + Math.sin(a + 0.13) * (R + 0.2) + 0.12, wz + s * 1.1 + 0.12, i % 2 ? 0xffd98a : 0x7ad0ff, 0, { emi: 50 });
        }
      }
      bar([wx, cy, wz - 1.9], [wx, cy, wz + 1.9], 0.5, 0x3b4450);
    }, { hp: 900 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const x = wx + Math.cos(a) * R;
      const y = cy + Math.sin(a) * R;
      this.piece('metal', 0x2f5a8c, () => {
        const hex = [0x2f5a8c, 0xd9a21c, 0x2f7a5a, 0xa8322a][i % 4];
        B.box('main', x - 0.08, y - 0.7, wz - 1.1, x + 0.08, y + 0.08, wz + 1.1, 0x3b4450);
        this.sbox('main', x - 0.9, y - 2.3, wz - 0.85, x + 0.9, y - 1.5, wz + 0.85, hex, DET.paint);
        B.box('main', x - 1, y - 0.75, wz - 0.95, x + 1, y - 0.62, wz + 0.95, hex, DET.paint);
        for (const q of [-0.85, 0.79]) for (const w of [-0.8, 0.74]) B.box('main', x + q, y - 1.5, wz + w, x + q + 0.06, y - 0.7, wz + w + 0.06, 0xe6e1d4);
      }, { hp: 120 });
    }
    // carousel
    const cx = p.x + 23;
    const cz = p.z - 21;
    this.piece('furn', 0xd9a21c, () => {
      const d = new THREE.CylinderGeometry(6, 6.2, 0.5, 28);
      d.translate(cx, gy + 0.25, cz);
      B.geo('main', d, 0xb07a44, DET.planks);
      this.addBox(cx - 4.6, gy, cz - 4.6, cx + 4.6, gy + 0.5, cz + 4.6);
      const c = new THREE.CylinderGeometry(1, 1, 4.4, 14);
      c.translate(cx, gy + 2.7, cz);
      B.geo('main', c, 0xe9dcc0, DET.paint);
      this.addBox(cx - 0.9, gy, cz - 0.9, cx + 0.9, gy + 4.8, cz + 0.9);
      for (let i = 0; i < 16; i++) {
        const g = new THREE.CylinderGeometry(0.3, 6.6, 2.2, 1, 1, true, (i / 16) * Math.PI * 2, Math.PI / 8);
        g.translate(cx, gy + 5.9, cz);
        B.geo('main', g, i % 2 ? 0xf1ead6 : 0xa8322a, DET.fabric);
        const u = new THREE.CylinderGeometry(6.6, 6.6, 0.5, 2, 1, true, (i / 16) * Math.PI * 2, Math.PI / 8);
        u.translate(cx, gy + 4.6, cz);
        B.geo('main', u, i % 2 ? 0xd9a21c : 0x2f5a8c, DET.paint);
        const a = (i / 16) * Math.PI * 2;
        B.box('detail', cx + Math.cos(a) * 6.62 - 0.1, gy + 4.7, cz + Math.sin(a) * 6.62 - 0.1, cx + Math.cos(a) * 6.62 + 0.1, gy + 4.9, cz + Math.sin(a) * 6.62 + 0.1, 0xffd98a, 0, { emi: 50 });
      }
      this.addBox(cx - 4.4, gy + 4.5, cz - 4.4, cx + 4.4, gy + 5.4, cz + 4.4);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const x = cx + Math.cos(a) * 4.4;
        const z = cz + Math.sin(a) * 4.4;
        const up = gy + 1.1 + (i % 2) * 0.35;
        B.box('detail', x - 0.03, gy + 0.5, z - 0.03, x + 0.03, gy + 4.6, z + 0.03, 0xc99a3c, 0, { met: 220 });
        // little horses: body, neck, head, legs
        const hx = -Math.sin(a);
        const hz = Math.cos(a);
        const hex = [0xf1ead6, 0x5b4a3e, 0xc9a27a, 0x8a8f96][i % 4];
        const ell = (dx, dy, rx, ry, rz, col) => {
          const g = new THREE.SphereGeometry(1, 9, 7);
          g.scale(rx, ry, rz);
          g.rotateY(Math.atan2(hx, hz));
          g.translate(x + hx * dx, up + dy, z + hz * dx);
          B.geo('detail', g, col, DET.paint);
        };
        ell(0, 0, 0.21, 0.24, 0.52, hex);
        ell(0.46, 0.33, 0.12, 0.34, 0.16, hex);
        ell(0.62, 0.6, 0.1, 0.12, 0.24, hex);
        ell(0, 0.2, 0.19, 0.1, 0.2, 0xa8322a);
        for (const l of [-0.36, 0.36]) for (const s of [-1, 1]) B.box('detail', x + hx * l + hz * s * 0.12 - 0.045, up - 0.62, z + hz * l - hx * s * 0.12 - 0.045, x + hx * l + hz * s * 0.12 + 0.045, up - 0.1, z + hz * l - hx * s * 0.12 + 0.045, hex);
      }
    }, { hp: 500 });
    // roller coaster round the fair
    const track = [];
    const N = 96;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const rr = 36 + 5 * Math.sin(a * 3 + 0.5);
      const h = 4.2 + 5.2 * Math.max(0, Math.sin(a * 2 - 0.6)) + 2.4 * Math.sin(a * 5) * Math.sin(a * 5);
      track.push([p.x + Math.cos(a) * rr, gy + h + (Math.abs(Math.cos(a)) < 0.22 && Math.sin(a) > 0 ? 2.6 : 0), p.z + Math.sin(a) * rr]);
    }
    for (let i = 0; i < N; i += 6) {
      this.piece('metal', 0xa8322a, () => {
        for (let k = i; k < i + 6; k++) {
          const a = track[k];
          const b = track[(k + 1) % N];
          const d = Math.hypot(b[0] - a[0], b[2] - a[2]);
          const nx = (-(b[2] - a[2]) / d) * 0.55;
          const nz = ((b[0] - a[0]) / d) * 0.55;
          for (const s of [-1, 1]) bar([a[0] + nx * s, a[1], a[2] + nz * s], [b[0] + nx * s, b[1], b[2] + nz * s], 0.08, 0xa8322a);
          bar([a[0] - nx, a[1] - 0.1, a[2] - nz], [a[0] + nx, a[1] - 0.1, a[2] + nz], 0.06, 0x3b4450);
          this.addBox(Math.min(a[0], b[0]) - 0.3, Math.min(a[1], b[1]) - 0.3, Math.min(a[2], b[2]) - 0.3, Math.max(a[0], b[0]) + 0.3, Math.max(a[1], b[1]), Math.max(a[2], b[2]) + 0.3);
          if (k % 3 === 0 && !this.nearRoad(a[0], a[2], 5)) {
            const g = terrainHeight(a[0], a[2]);
            bar([a[0], g - 0.5, a[2]], [a[0], a[1], a[2]], 0.14, 0xe6e1d4);
            this.addBox(a[0] - 0.16, g, a[2] - 0.16, a[0] + 0.16, a[1], a[2] + 0.16);
          }
        }
      }, { hp: 200 });
    }
    // arcade hall + stalls
    this.house(p.x - 32.5 + 2.5, p.z + 10, 'pizzeria', { y: gy, color: 0x5a3a78, trim: 0xf0c95a, doors: ['s', 'e'], shop: 0, awning: 0xa8322a, chest: 1, shutters: false, roofStairs: true });
    for (let i = 0; i < 6; i++) {
      const s = i % 2 ? 1 : -1;
      const x = p.x + s * 8;
      const z = p.z + 14 + Math.floor(i / 2) * 8 - (s < 0 ? 40 : 0) * (i > 3 ? 1 : 0);
      if (this.buildingRects.some((b) => x > b.x0 - 3 && x < b.x1 + 3 && z > b.z0 - 3 && z < b.z1 + 3)) continue;
      this._stall(x, z, gy, s > 0 ? -1 : 1, [0xa8322a, 0x2f5a8c, 0x2f7a5a, 0xd9a21c, 0x7a3a8c, 0xb8702a][i]);
    }
    for (const [a, b] of [[7, -8], [-7, -8], [7, 7], [-7, 7]]) this.lamp(p.x + a, p.z + b, gy, 1, 0);
    for (const [a, b, r] of [[6.4, 0, 0], [-6.4, -12, 1.57], [6.4, -14, -1.57], [16, 6.6, Math.PI]]) this.bench(p.x + a, p.z + b, gy, r);
    this.put('claw', p.x + 6.6, gy, p.z + 9, -Math.PI / 2, { colors: { main: 0x7a3a8c } });
    this.put('speaker', p.x + 12, gy, p.z + 34, 0.5);
    this.put('bin', p.x + 5.8, gy, p.z - 5.8, 0);
    this.car(p.x + 14, p.z + 46, Math.PI / 2, 'van', 0xf1ead6);
    for (const [a, b] of [[0, -20], [10, 3], [-12, 0], [0, 25], [23, -12], [-24, -14]]) loot(a, b);
    this.chestSpots.push({ x: cx, y: gy + 0.5, z: cz + 2.4, ry: 0 }, { x: wx, y: gy, z: wz + 1, ry: 0 });
    void rnd;
  }

  _stall(x, z, y, side, hex) {
    // wooden booth with a striped awning, open towards the lane (side = ±1 along x)
    this.piece('furn', hex, () => {
      const B = this.batch;
      this.sbox('detail', x - side * 1.6 - 0.08, y, z - 2.2, x - side * 1.6 + 0.08, y + 2.7, z + 2.2, 0xc7a374, DET.planks);
      for (const s of [-1, 1]) this.sbox('detail', x - 1.6, y, z + s * 2.2 - 0.07, x + 1.6, y + 2.7, z + s * 2.2 + 0.07, 0xb38f60, DET.planks);
      this.sbox('detail', x + side * 1.2 - 0.25, y, z - 2.1, x + side * 1.2 + 0.25, y + 1.05, z + 2.1, hex, DET.planks);
      B.box('detail', x + side * 1.2 - 0.35, y + 1.05, z - 2.15, x + side * 1.2 + 0.35, y + 1.12, z + 2.15, 0x8a5a34, DET.wood);
      this.addBox(x - 1.7, y + 2.7, z - 2.3, x + 1.7, y + 2.9, z + 2.3);
      for (let i = 0; i < 9; i++) {
        const a = z - 2.4 + i * 0.533;
        const c = i % 2 ? 0xf1ead6 : hex;
        const q = [[x + side * 2.4, y + 2.45, a], [x + side * 2.4, y + 2.45, a + 0.533], [x - side * 1.7, y + 3.3, a + 0.533], [x - side * 1.7, y + 3.3, a]];
        if (side > 0) q.reverse();
        B.quad('detail', ...q, c, DET.fabric);
        B.quad('detail', q[3], q[2], q[1], q[0], c, DET.fabric, null, 0, 0.7);
      }
      for (let i = 0; i < 6; i++) {
        const g = new THREE.SphereGeometry(0.16, 8, 6);
        g.translate(x - side * 1.35, y + 1.5 + (i % 2) * 0.5, z - 1.7 + i * 0.66);
        B.geo('detail', g, [0xd9a21c, 0xa8322a, 0x2f7a5a, 0x2f5a8c, 0xd06a9a, 0xf1ead6][i], DET.fabric);
      }
    }, { hp: 110 });
    this.lootSpots.push({ x, y, z, indoor: false });
  }

  _stadium(p, loot) {
    const B = this.batch;
    const gy = p.h;
    // striped pitch 52 x 34
    for (let i = 0; i < 10; i++) this.pad(p.x - 26 + i * 5.2, p.z - 17, p.x - 26 + (i + 1) * 5.2, p.z + 17, i % 2 ? 0x5a7a38 : 0x6f8d45, DET.grass, gy + 0.04);
    const W = 0xeeece2;
    const ln = (a, b, c, d) => this.pad(p.x + a, p.z + b, p.x + c, p.z + d, W, DET.flat, gy + 0.055);
    ln(-25, -16, 25, -15.88); ln(-25, 15.88, 25, 16); ln(-25, -16, -24.88, 16); ln(24.88, -16, 25, 16); ln(-0.06, -16, 0.06, 16);
    for (const s of [-1, 1]) {
      const a = s < 0 ? -25 : 17;
      ln(a, -8, a + 8, -7.88); ln(a, 7.88, a + 8, 8); ln(s < 0 ? -17 : 16.88, -8, s < 0 ? -16.88 : 17, 8);
      this.piece('metal', 0xf1efe8, () => {
        const x = p.x + s * 25;
        for (const q of [-3, 3]) this.sbox('detail', x - 0.07, gy, p.z + q - 0.07, x + 0.07, gy + 2.4, p.z + q + 0.07, 0xf1efe8, DET.paint);
        this.sbox('detail', x - 0.07, gy + 2.3, p.z - 3, x + 0.07, gy + 2.44, p.z + 3, 0xf1efe8, DET.paint);
        for (let k = 0; k < 13; k++) B.box('detail', x + s * 1.2 - 0.01, gy, p.z - 3 + k * 0.5 - 0.01, x + s * 1.2 + 0.01, gy + 1.8, p.z - 3 + k * 0.5 + 0.01, 0xd8d6cc);
      }, { hp: 90 });
    }
    const ring = new THREE.RingGeometry(4.4, 4.52, 40);
    ring.rotateX(-Math.PI / 2);
    ring.translate(p.x, gy + 0.056, p.z);
    this._piece = null;
    B.geo('main', ring, W);
    // grandstands: ten steps you can climb, a roof on the main one
    for (const s of [-1, 1]) {
      for (let k = 0; k < 8; k++) {
        this.piece('stone', 0xb0aba0, () => {
          const x0 = p.x - 20 + k * 5;
          for (let r = 0; r < 8; r++) {
            const z = p.z + s * (21 + r * 0.95);
            const h = gy + 0.5 + r * 0.5;
            this.sbox('main', x0, gy - 0.5, Math.min(z, z + s * 0.95), x0 + 5, h, Math.max(z, z + s * 0.95), 0xa9a498, DET.concrete, { faces: F_ALL & ~F_NY });
            for (let c = 0; c < 7; c++) if ((c + r * 3 + k) % 11) {
              const zz = z + s * 0.62;
              B.box('detail', x0 + 0.2 + c * 0.68, h, zz - 0.18, x0 + 0.68 + c * 0.68, h + 0.34, zz + 0.18, s > 0 ? 0x2c5fa8 : 0xa8322a, DET.paint);
              B.box('detail', x0 + 0.2 + c * 0.68, h + 0.34, zz + s * 0.14 - 0.03, x0 + 0.68 + c * 0.68, h + 0.75, zz + s * 0.14 + 0.03, s > 0 ? 0x2c5fa8 : 0xa8322a, DET.paint);
            }
          }
          if (s < 0) {
            const zz = p.z - 29.5;
            this.sbox('main', x0, gy + 8.6, zz - 0.6, x0 + 5, gy + 8.85, zz + 9.5, 0x9aa1a6, DET.metal);
            this.sbox('main', x0 + 2.4, gy + 4, zz - 0.4, x0 + 2.7, gy + 8.6, zz, 0x55595e, DET.paint);
          }
        }, { hp: 400 });
      }
      this.lootSpots.push({ x: p.x + s * 8, y: gy + 4.02, z: p.z + s * 28, indoor: false });
    }
    for (const [a, b] of [[-28, -20], [28, -20], [-28, 20], [28, 20]]) {
      this.piece('lamp', 0x7d858d, () => {
        const x = p.x + a;
        const z = p.z + b;
        this.sbox('main', x - 0.2, gy, z - 0.2, x + 0.2, gy + 14, z + 0.2, 0x7d858d, DET.paint);
        const dx = a > 0 ? -1 : 1;
        for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) B.box('main', x + dx * 0.2 - 0.12, gy + 13.6 + r * 0.8, z - 1.9 + c * 1, x + dx * 0.2 + 0.12, gy + 14.2 + r * 0.8, z - 1.1 + c * 1, 0xfff4d0, 0, { emi: 50 });
        B.box('main', x - 0.12, gy + 13.4, z - 2.1, x + 0.12, gy + 16.2, z + 2.3, 0x3b4450, DET.paint);
      }, { hp: 160 });
    }
    this.house(p.x + 30, p.z - 10, 'bungalow', { y: gy, color: 0xd6d2c4, doors: ['w', 's'], roof: 'flat', chest: 1, shop: 17, shutters: false });
    this.billboard(p.x - 29, p.z, gy, 17, 'z', 1, 4.4);
    for (let i = 0; i < 6; i++) this.put(i % 2 ? 'barrier' : 'bench', p.x - 15 + i * 6, gy + 0.04, p.z + 18.8, Math.PI, { top: 0.9 });
    loot(0, 0);
    loot(-18, 6);
    loot(18, -8);
    this.chestSpots.push({ x: p.x - 10, y: gy + 0.04, z: p.z - 18.8, ry: 0 });
  }

  _villa(x, z, a) {
    const rnd = this.rnd;
    const side = Math.abs(Math.cos(a)) > Math.abs(Math.sin(a)) ? (Math.cos(a) > 0 ? 'w' : 'e') : Math.sin(a) > 0 ? 'n' : 's';
    const plan = ['villa', 'bungalow', 'villa', 'cottage2', 'farmhouse'][Math.floor(rnd() * 5)];
    const nz = plan === 'farmhouse' ? 3 : 2;
    const h = this.houseAt(x, z, plan, { doors: [side, side === 'e' ? 's' : 'e'], roof: 'gable', chest: 0.55, det: rnd() < 0.25 ? DET.brick : DET.plaster }, 3, nz);
    const f = side === 's' ? 1 : side === 'n' ? -1 : 0;
    const zf = f > 0 ? h.z1 + 5 : h.z0 - 5;
    if (f && !this.nearRoad(h.cx, zf, 6)) {
      this.fence(h.x0 - 3, zf, h.cx - 1.4, zf);
      this.fence(h.cx + 1.4, zf, h.x1 + 3, zf);
      this.put('mailbox', h.cx + 1.9, terrainHeight(h.cx + 1.9, zf + f * 0.4), zf + f * 0.4, f > 0 ? 0 : Math.PI, { colors: { red: 0x3a4a5a } });
      for (const s of [-1, 1]) this.put('planter', h.cx + s * 3.4, terrainHeight(h.cx, zf - f * 3.6), zf - f * 3.8, 0);
    }
    const s = rnd() < 0.5 ? -1 : 1;
    const hx = s < 0 ? h.x0 - 3.2 : h.x1 + 3.2;
    if (!this.nearRoad(hx, h.cz, 6)) this.hedge(hx - 0.45, h.z0, hx + 0.45, h.z1);
    const cx = s < 0 ? h.x1 + 3 : h.x0 - 3;
    if (rnd() < 0.7 && !this.nearRoad(cx, h.cz, 5) && Math.abs(terrainHeight(cx, h.cz + 2) - terrainHeight(cx, h.cz - 2)) < 0.4 && !this.boxesNear(cx, h.cz, 3).some((b) => b.minX < cx + 1.4 && b.maxX > cx - 1.4 && b.minZ < h.cz + 3 && b.maxZ > h.cz - 3)) this.car(cx, h.cz, rnd() < 0.5 ? 0 : Math.PI);
    const back = f ? (f > 0 ? h.z0 - 4 : h.z1 + 4) : h.z0 - 4;
    if (!this.nearRoad(h.cx, back, 5)) {
      const extra = ['cafe', 'swing', 'well', 'slide'][Math.floor(rnd() * 4)];
      this.put(extra, h.cx + 2, terrainHeight(h.cx + 2, back), back, 0, { shrink: extra === 'cafe' ? 0.3 : extra === 'swing' ? 0.5 : 1, top: extra === 'slide' ? 1.6 : 99 });
      this.tree(h.cx - 4.5, back, 0.7 + rnd() * 0.2, ['oak', 'autumn', 'olive', 'umbrella'][Math.floor(rnd() * 4)]);
    }
  }

  _buildScatterHouses() {
    let placed = 0;
    for (let tries = 0; tries < 300 && placed < 26; tries++) {
      const x = (this.rnd() - 0.5) * 900;
      const z = (this.rnd() - 0.5) * 900;
      if (terrainHeight(x, z) < 2.8 || waterDist(x, z) < 16) continue;
      if (POI_TARGET.some((p) => Math.hypot(x - p.x, z - p.z) < Math.max(p.r, p.half * 1.4) + 30)) continue;
      const slope = Math.abs(terrainHeight(x + 8, z) - terrainHeight(x - 8, z)) + Math.abs(terrainHeight(x, z + 7) - terrainHeight(x, z - 7));
      if (slope > 3 || this.nearRoad(x, z, 15)) continue;
      if (this.buildingRects.some((b) => x > b.x0 - 14 && x < b.x1 + 14 && z > b.z0 - 14 && z < b.z1 + 14)) continue;
      const high = terrainHeight(x, z) > 18;
      const plan = high ? 'cabin' : ['cottage', 'villa', 'bungalow', 'farmhouse', 'cottage2'][Math.floor(this.rnd() * 5)];
      const y = Math.max(terrainHeight(x, z), terrainHeight(x - 6, z - 5), terrainHeight(x + 6, z - 5), terrainHeight(x - 6, z + 5), terrainHeight(x + 6, z + 5));
      this.houseAt(x, z, plan, high
        ? { y, color: 0x8a5f3c, det: DET.planks, trim: 0x5b3f28, roof: 'gable', tile: 0x5a4a3c, roofDet: DET.planks, doors: ['s', 'n'], plinth: 0x8f8778 }
        : { y, doors: ['s', 'n'], roof: 'gable', det: this.rnd() < 0.3 ? DET.stone : DET.plaster });
      if (this.rnd() < 0.5) this.put(['well', 'hay', 'log', 'crate'][Math.floor(this.rnd() * 4)], x + 11, terrainHeight(x + 11, z), z + 2, this.rnd() * 3);
      placed++;
    }
  }

  // ---------------- signs -----------------
  _buildSigns() {
    if (!this.signs.length) return;
    const pos = [];
    const uv = [];
    const nor = [];
    const idx = [];
    const buf = { mesh: null };
    for (const s of this.signs) {
      const u0 = (s.idx % 2) * 0.5;
      const v1 = 1 - Math.floor(s.idx / 2) / 16;
      const v0 = v1 - 1 / 16;
      const k = pos.length / 3;
      const a0 = s.a - s.w / 2;
      const a1 = s.a + s.w / 2;
      const y0 = s.y - s.h / 2;
      const y1 = s.y + s.h / 2;
      // left-to-right as seen from outside
      const lr = s.axis === 'x' ? (s.out > 0 ? [a0, a1] : [a1, a0]) : s.out > 0 ? [a1, a0] : [a0, a1];
      const P = (a, y) => (s.axis === 'x' ? [a, y, s.face] : [s.face, y, a]);
      pos.push(...P(lr[0], y0), ...P(lr[1], y0), ...P(lr[1], y1), ...P(lr[0], y1));
      uv.push(u0, v0, u0 + 0.5, v0, u0 + 0.5, v1, u0, v1);
      for (let i = 0; i < 4; i++) nor.push(s.axis === 'x' ? 0 : s.out, 0, s.axis === 'x' ? s.out : 0);
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
      if (s.piece) s.piece.ranges.push({ buf, start: k, count: 4 });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    this.signTex = makeSignAtlas();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: this.signTex, emissive: 0xffffff, emissiveMap: this.signTex, emissiveIntensity: 0.25 }));
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    buf.mesh = m;
    this.group.add(m);
  }

  // ---------------- vegetation -----------------
  _buildVegetation(q) {
    // same trees/rocks/loot for every quality level: collision and loot ids must match between players
    this.rnd = mulberry32(this.seed ^ 0x7e57a11);
    this._struct = null;
    const nTrees = 900;
    let nt = 0;
    const far = (x, z, k) => POI_TARGET.every((pp) => (pp.n ? Math.max(Math.abs(x - pp.x), Math.abs(z - pp.z)) > pp.half + 4 : Math.hypot(x - pp.x, z - pp.z) > pp.r * k));
    const roadCells = new Set();
    for (const r of this.roads) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) roadCells.add(`${Math.floor(r.x / 5) + i},${Math.floor(r.z / 5) + j}`);
    const onRoad = (x, z) => roadCells.has(`${Math.floor(x / 5)},${Math.floor(z / 5)}`);
    for (let tries = 0; tries < nTrees * 6 && nt < nTrees; tries++) {
      const x = (this.rnd() - 0.5) * 1060;
      const z = (this.rnd() - 0.5) * 1060;
      const h = terrainHeight(x, z);
      if (h < 1.7 || h > 54) continue;
      const dens = 0.5 + 0.5 * Math.sin(x * 0.011 + 1) * Math.cos(z * 0.012 - 0.5);
      if (this.rnd() > dens * dens * 1.15 + 0.06) continue;
      if (!far(x, z, 0.98) || onRoad(x, z)) continue;
      if (this.boxesNear(x, z, 3).some((b) => x > b.minX - 3 && x < b.maxX + 3 && z > b.minZ - 3 && z < b.maxZ + 3)) continue;
      const r = this.rnd();
      const kind = h < 2.9 ? 'palm' : h > 20 ? (r < 0.85 ? 'fir' : 'dead') : dens > 0.72 ? (r < 0.5 ? 'fir' : r < 0.85 ? 'oak' : 'autumn') : r < 0.42 ? 'oak' : r < 0.62 ? 'umbrella' : r < 0.76 ? 'autumn' : r < 0.86 ? 'olive' : r < 0.95 ? 'cypress' : 'dead';
      this.tree(x, z, 0.85 + this.rnd() * 0.55, kind, h);
      nt++;
    }
    this._instanceTrees(q);

    // boulders: single stones and groups on the slopes
    let nr = 0;
    for (let tries = 0; tries < 900 && nr < 170; tries++) {
      const x = (this.rnd() - 0.5) * 1080;
      const z = (this.rnd() - 0.5) * 1080;
      const h = terrainHeight(x, z);
      const a = this.rnd();
      const b = this.rnd();
      const sc = 0.5 + b * b * 1.9;
      const pick = 1 + Math.floor(this.rnd() * 4);
      if (h < 0.9 || !far(x, z, 0.95) || onRoad(x, z) || onRoad(x + 2, z + 2)) continue;
      if (this.boxesNear(x, z, 3).some((c) => x > c.minX - 2 && x < c.maxX + 2 && z > c.minZ - 2 && z < c.maxZ + 2)) continue;
      this.put(`rock${pick}`, x, h - 0.3 * sc, z, a * 6.28, { kind: 'rock', tone: 0x9a948a, scale: sc, shrink: 0.82, hp: 200 + Math.round(sc * 90) });
      nr++;
    }

    const lowEnd = q === 'potato' || q === 'low' || this.isMobile;
    const nBush = 420;
    const bushes = new THREE.InstancedMesh(bushGeometry(lowEnd ? 1 : 0), this.leafMat, nBush);
    const m = new THREE.Matrix4();
    const qn = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const col = new THREE.Color();
    let nb = 0;
    for (let tries = 0; tries < nBush * 3 && nb < nBush; tries++) {
      const x = (this.rnd() - 0.5) * 1060;
      const z = (this.rnd() - 0.5) * 1060;
      const h = terrainHeight(x, z);
      const sc = 0.7 + this.rnd() * 0.7;
      const hue = this.rnd();
      if (h < 2 || !far(x, z, 0.6) || onRoad(x, z)) continue;
      if (this.buildingRects.some((r) => x > r.x0 - 1.5 && x < r.x1 + 1.5 && z > r.z0 - 1.5 && z < r.z1 + 1.5)) continue;
      p.set(x, h, z);
      qn.setFromAxisAngle(UP, hue * 6);
      s.set(sc * 1.3, sc, sc * 1.2);
      bushes.setMatrixAt(nb, m.compose(p, qn, s));
      col.setRGB(0.9 + hue * 0.45, 1, 0.8 + hue * 0.2);
      bushes.setColorAt(nb++, col);
    }
    bushes.count = nb;
    bushes.receiveShadow = true;
    bushes.computeBoundingSphere();
    this.bushes = bushes;
    this.group.add(bushes);

    // crops and other planted tufts
    if (this.tufts.length) {
      const t = new THREE.InstancedMesh(tuftGeometry(FOLIAGE.grass, 0.9, 0.62), this.leafMat, this.tufts.length);
      this.tufts.forEach(([x, z, sc], i) => {
        p.set(x, terrainHeight(x, z), z);
        qn.setFromAxisAngle(UP, i * 1.7);
        s.set(sc, sc, sc);
        t.setMatrixAt(i, m.compose(p, qn, s));
        col.setRGB(1.75, 1.35, 0.62);
        t.setColorAt(i, col);
      });
      t.computeBoundingSphere();
      this.crops = t;
      this.group.add(t);
    }

    for (let i = 0; i < 80; i++) {
      const x = (this.rnd() - 0.5) * 900;
      const z = (this.rnd() - 0.5) * 900;
      if (terrainHeight(x, z) < 2) continue;
      this.lootSpots.push({ x, y: terrainHeight(x, z), z, indoor: false });
    }
  }

  _instanceTrees(q) {
    const lowEnd = q === 'potato' || q === 'low' || this.isMobile;
    this.leafMat = foliageMaterial();
    this.wind = wind;
    const R = 120;
    const regions = new Map();
    for (const t of this.trees) {
      const k = `${Math.floor(t.x / R)},${Math.floor(t.z / R)},${t.kind}`;
      let r = regions.get(k);
      if (!r) regions.set(k, (r = []));
      r.push(t);
    }
    const m = new THREE.Matrix4();
    const qn = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const col = new THREE.Color();
    this.treeRegions = [];
    for (const list of regions.values()) {
      const kind = list[0].kind;
      const near = new THREE.InstancedMesh(cachedTree(kind, lowEnd ? 1 : 0), this.leafMat, list.length);
      const farM = new THREE.InstancedMesh(cachedTree(kind, lowEnd ? 2 : 1), this.leafMat, list.length);
      list.forEach((t, i) => {
        p.set(t.x, t.y, t.z);
        qn.setFromAxisAngle(UP, t.rot);
        s.set(t.sc, t.sc * (0.92 + t.tint * 0.2), t.sc);
        near.setMatrixAt(i, m.compose(p, qn, s));
        col.setRGB(0.88 + t.tint * 0.3, 0.94 + (1 - t.tint) * 0.12, 0.86 + t.tint * 0.1);
        near.setColorAt(i, col);
        t.mesh = near;
        t.index = i;
      });
      farM.instanceMatrix = near.instanceMatrix; // same buffers, two levels of detail
      farM.instanceColor = near.instanceColor;
      near.computeBoundingSphere();
      farM.boundingSphere = near.boundingSphere;
      near.castShadow = q === 'high' && !this.isMobile;
      near.receiveShadow = false;
      this.treeRegions.push({ near, far: farM, c: near.boundingSphere.center, r: near.boundingSphere.radius });
      this.group.add(near, farM);
    }
  }

  _hideTree(t) {
    if (!t.mesh) return;
    t.mesh.setMatrixAt(t.index, ZERO_M);
    t.mesh.instanceMatrix.needsUpdate = true;
  }

  // ---------------- grass and wild flowers around the camera -----------------
  _buildGrass(q) {
    if (q === 'potato' || (this.isMobile && q === 'low')) return;
    const N = q === 'high' ? 3000 : q === 'medium' ? (this.isMobile ? 600 : 1700) : 700;
    const span = q === 'high' ? 58 : this.isMobile ? 30 : 44;
    const mat = foliageMaterial({ sway: 4 });
    const make = (cell, n, w, h) => {
      const im = new THREE.InstancedMesh(tuftGeometry(cell, w, h), mat, n);
      im.frustumCulled = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(im);
      return im;
    };
    const nF = Math.round(N * 0.035);
    const rnd = mulberry32(5);
    this.grass = { im: make(FOLIAGE.grass, N, 0.8, 0.3), fl: make(FOLIAGE.flowers, nF, 0.5, 0.4), N, nF, span, ox: new Float32Array(N), oz: new Float32Array(N), sc: new Float32Array(N), rot: new Float32Array(N), cx: 1e9, cz: 1e9, cur: 0 };
    for (let i = 0; i < N; i++) {
      this.grass.ox[i] = rnd() * span;
      this.grass.oz[i] = rnd() * span;
      this.grass.sc[i] = 0.7 + rnd() * 0.75;
      this.grass.rot[i] = rnd() * 6.28;
    }
  }

  _updateGrass(cam) {
    const G = this.grass;
    if (!G) return;
    const y = terrainHeight(cam.x, cam.z);
    const show = cam.y - y < 11 && !this.grassOff;
    G.im.visible = G.fl.visible = show;
    if (!show) return;
    if (Math.abs(cam.x - G.cx) + Math.abs(cam.z - G.cz) < 1.2) return;
    G.cx = cam.x;
    G.cz = cam.z;
    const { span, N } = G;
    const hs = span / 2;
    let n = 0;
    let f = 0;
    for (let i = 0; i < N; i++) {
      // wrap each tuft into the square around the camera
      let x = G.ox[i] - cam.x + hs;
      x = x - Math.floor(x / span) * span + cam.x - hs;
      let z = G.oz[i] - cam.z + hs;
      z = z - Math.floor(z / span) * span + cam.z - hs;
      const h = terrainHeight(x, z);
      if (h < 2.5 || h > 42 || this._noGrass(x, z)) continue;
      const d = Math.max(Math.abs(x - cam.x), Math.abs(z - cam.z)) / hs;
      const s = G.sc[i] * (d > 0.75 ? (1 - d) * 4 : 1);
      const c = Math.cos(G.rot[i]) * s;
      const w = Math.sin(G.rot[i]) * s;
      const flower = i < G.nF;
      const a = (flower ? G.fl : G.im).instanceMatrix.array;
      const o = (flower ? f++ : n++) * 16;
      a[o] = c; a[o + 1] = 0; a[o + 2] = -w; a[o + 3] = 0;
      a[o + 4] = 0; a[o + 5] = s; a[o + 6] = 0; a[o + 7] = 0;
      a[o + 8] = w; a[o + 9] = 0; a[o + 10] = c; a[o + 11] = 0;
      a[o + 12] = x; a[o + 13] = h - 0.03; a[o + 14] = z; a[o + 15] = 1;
    }
    G.im.count = n;
    G.fl.count = f;
    G.im.instanceMatrix.needsUpdate = true;
    G.fl.instanceMatrix.needsUpdate = true;
  }

  _noGrass(x, z) {
    if (!this._bare) {
      // 2 m mask of roads, streets, floors and bare POI ground
      const S = 2;
      const H = ROYALE_MAP_SIZE / 2;
      const n = ROYALE_MAP_SIZE / S;
      const m = new Uint8Array(n * n);
      const fill = (x0, z0, x1, z1) => {
        for (let j = Math.max(0, Math.floor((z0 + H) / S)); j <= Math.min(n - 1, Math.floor((z1 + H) / S)); j++)
          for (let i = Math.max(0, Math.floor((x0 + H) / S)); i <= Math.min(n - 1, Math.floor((x1 + H) / S)); i++) m[j * n + i] = 1;
      };
      for (const r of this.roads) fill(r.x - 4, r.z - 4, r.x + 4, r.z + 4);
      for (const r of this.streetRects) fill(r.x0, r.z0, r.x1, r.z1);
      for (const r of this.buildingRects) fill(r.x0 - 0.4, r.z0 - 0.4, r.x1 + 0.4, r.z1 + 0.4);
      for (const [x0, z0, x1, z1] of this.ground) fill(x0, z0, x1, z1);
      const P = poiById;
      for (const [id, a, b, c, d] of [['benzina', -20, -14, 18, 14], ['scuola', -20, -15, 25, 33], ['officina', -24, -16, 24, 22], ['centrale', -28, -24, 28, 24], ['stadio', -29, -30, 29, 30], ['porto', -30, -25, 20, 20]]) fill(P[id].x + a, P[id].z + b, P[id].x + c, P[id].z + d);
      this._bare = { m, n, S, H };
    }
    const b = this._bare;
    const i = Math.floor((x + b.H) / b.S);
    const j = Math.floor((z + b.H) / b.S);
    return i < 0 || j < 0 || i >= b.n || j >= b.n || b.m[j * b.n + i] === 1;
  }

  // 'asphalt' | 'grass' | 'sand' | 'tile' — for footsteps
  surfaceAt(x, z, y) {
    const h = terrainHeight(x, z);
    if (y - h > 0.3) return 'tile';
    if (h < 2.2) return 'sand';
    return this._noGrass(x, z) ? 'asphalt' : 'grass';
  }

  // top-down coloured map (also used by the minimap)
  _buildMinimapImage() {
    const N = 480;
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(N, N);
    const half = ROYALE_MAP_SIZE / 2;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x = -half + (i + 0.5) * (ROYALE_MAP_SIZE / N);
        const z = -half + (j + 0.5) * (ROYALE_MAP_SIZE / N);
        const h = terrainHeight(x, z);
        let r;
        let g;
        let b;
        if (h < 0.3) {
          const deep = smooth01(-h / 8);
          r = 78 - deep * 48;
          g = 178 - deep * 86;
          b = 214 - deep * 44;
        } else if (h < 2.2) {
          r = 232; g = 213; b = 158;
        } else {
          const shade = Math.max(0, Math.min(1, (h - 2) / 50));
          r = 112 + shade * 58;
          g = 172 - shade * 22;
          b = 84 + shade * 44;
          if (h > 40) { r = 158; g = 155; b = 146; }
        }
        const lit = 1 + Math.max(-0.25, Math.min(0.25, -(terrainHeight(x + 3, z) - h) * 0.12));
        const k = (j * N + i) * 4;
        img.data[k] = Math.min(255, r * lit);
        img.data[k + 1] = Math.min(255, g * lit);
        img.data[k + 2] = Math.min(255, b * lit);
        img.data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const toPx = (v) => ((v + half) / ROYALE_MAP_SIZE) * N;
    ctx.fillStyle = 'rgba(38,94,42,0.55)';
    for (const t of this.trees) ctx.fillRect(toPx(t.x) - 0.9, toPx(t.z) - 0.9, 1.8, 1.8);
    ctx.fillStyle = 'rgb(74,76,82)';
    for (const r of this.roads) ctx.fillRect(toPx(r.x) - 1.5, toPx(r.z) - 1.5, 3, 3);
    for (const s of this.streetRects) ctx.fillRect(toPx(s.x0), toPx(s.z0), toPx(s.x1) - toPx(s.x0), toPx(s.z1) - toPx(s.z0));
    for (const p of POI_TARGET) {
      if (!p.n) continue;
      ctx.fillStyle = 'rgb(188,182,170)';
      for (let j = 0; j < p.n; j++) for (let i = 0; i < p.n; i++) {
        const x = p.x - (p.n * PITCH) / 2 + i * PITCH + STREET / 2;
        const z = p.z - (p.n * PITCH) / 2 + j * PITCH + STREET / 2;
        ctx.fillRect(toPx(x), toPx(z), (BLOCK / ROYALE_MAP_SIZE) * N, (BLOCK / ROYALE_MAP_SIZE) * N);
      }
    }
    for (const b of this.buildingRects) {
      const w = Math.max(1.8, toPx(b.x1) - toPx(b.x0));
      const h = Math.max(1.8, toPx(b.z1) - toPx(b.z0));
      ctx.fillStyle = `#${b.color.toString(16).padStart(6, '0')}`;
      ctx.fillRect(toPx(b.x0), toPx(b.z0), w, h);
      ctx.strokeStyle = 'rgba(50,42,34,0.75)';
      ctx.lineWidth = 0.7;
      ctx.strokeRect(toPx(b.x0), toPx(b.z0), w, h);
    }
    this.mapImage = c;
  }

  /** sky + ground reflections for the shiny things (high quality) */
  makeEnv(renderer) {
    if (this.envTex || !renderer) return this.envTex || null;
    const sc = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 14), this.sky.material);
    const gr = new THREE.Mesh(new THREE.CircleGeometry(48, 24), new THREE.MeshBasicMaterial({ color: 0x7c7a66 }));
    gr.rotation.x = -Math.PI / 2;
    gr.position.y = -2.5;
    sc.add(sky, gr);
    const pm = new THREE.PMREMGenerator(renderer);
    this.envRT = pm.fromScene(sc, 0.02, 0.1, 100);
    this.envTex = this.envRT.texture;
    pm.dispose();
    sky.geometry.dispose();
    gr.geometry.dispose();
    gr.material.dispose();
    return this.envTex;
  }

  // Distance culling per chunk; `view` = fog distance
  cull(cam, view, detailDist) {
    const low = this.isMobile || this.quality === 'potato' || this.quality === 'low';
    const big = this.quality === 'high' && !this.isMobile;
    this.batch.cull(cam.x, cam.y, cam.z, view, detailDist, Math.min(detailDist, big ? 34 : low ? 10 : 20), big ? 60 : low ? 14 : 30);
    const nearD = this.quality === 'high' ? 46 : this.quality === 'medium' ? 26 : 8;
    for (const t of this.treeRegions) {
      const d = Math.hypot(t.c.x - cam.x, t.c.z - cam.z) - t.r;
      t.near.visible = d < nearD && cam.y - t.c.y < 60;
      t.far.visible = !t.near.visible && d < view;
    }
    for (const m of this.terrainTiles) {
      const s = m.geometry.boundingSphere;
      m.visible = Math.hypot(s.center.x - cam.x, s.center.z - cam.z) - s.radius < view * 1.15;
    }
    this.bushes.visible = cam.y < 140;
    if (this.crops) this.crops.visible = cam.y < 90;
  }

  update(now, dt, cam = null) {
    const t = now * 0.001;
    this.water.material.uniforms.uT.value = t % 1000;
    this.sky.material.uniforms.uT.value = t % 10000;
    if (this.wind) this.wind.value = t % 1000;
    if (cam) {
      this.sky.position.copy(cam);
      this.water.position.x = cam.x;
      this.water.position.z = cam.z;
      this._updateGrass(cam);
    }
  }

  dispose() {
    this.group.traverse((o) => {
      if (o.userData?.shared) return;
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose();
      if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
    });
    this.envRT?.dispose();
    this.signTex?.dispose();
    this.depthTex?.dispose();
  }
}

Object.assign(RoyaleIsland.prototype, HouseMixin);

const UP = new THREE.Vector3(0, 1, 0);
const ZERO_M = new THREE.Matrix4().makeScale(0, 0, 0);

export { POI_TARGET as ROYALE_POI_LIST };
