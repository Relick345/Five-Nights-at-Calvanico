import { bevel } from './sculpt.js';
// ============================================================================
// CALVANICO ROYALE — the island: baked height field, sea, roads, city blocks,
// multi-storey buildings with stairs, parked cars, forests. Every wall panel,
// window, roof, lamp, car and tree is a "piece" with its own hit points that
// can be broken (same ids on every client: the world only depends on the seed).
// Collision is made of axis-aligned boxes in a spatial hash.
// ============================================================================
import * as THREE from 'three';
import { visualGeometry } from './visual_meshes.js';
import { ROYALE_POIS, ROYALE_MAP_SIZE, mulberry32 } from './royale_data.js';
import { ChunkBatcher, DET, F_ALL, F_PX, F_NX, F_PY, F_NY, F_PZ, F_NZ } from './royale_batch.js';
import { batchCar, buildCarMesh, carBoxes, CAR_PAINTS, CAR_TYPES } from './royale_cars.js';

const CELL = 8;
const KEY = 8192;
const cellKey = (c, r) => (c + 512) * KEY + (r + 512);

// city layout: n x n blocks of BLOCK metres divided by STREET-wide roads
const STREET = 10;
const BLOCK = 24;
const PITCH = STREET + BLOCK;
const CITY_N = { piazza: 4, pizzeria: 2, chiesa: 2 };

// hit points by piece kind
export const PIECE_HP = {
  wall: 170, glass: 12, roof: 220, slab: 280, stairs: 220, furn: 60, lamp: 70, fence: 50, hedge: 40,
  tree: 130, rock: 320, car: 400, crate: 90, metal: 260, stone: 420, sign: 40,
};

function smooth01(t) {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return c * c * (3 - 2 * c);
}

export function coastRadius(theta) {
  return 520 + 26 * Math.sin(3 * theta + 0.7) + 18 * Math.sin(5 * theta + 2.1) + 10 * Math.sin(11 * theta + 0.3);
}

function rawHeight(x, z) {
  const d = Math.hypot(x, z);
  const edge = coastRadius(Math.atan2(z, x)) - d;
  const land = smooth01(edge / 70);
  const hills =
    6 +
    7 * Math.sin(x * 0.0061 + 1.3) * Math.cos(z * 0.0053 + 0.4) +
    4 * Math.sin(x * 0.013 + z * 0.009) +
    2.2 * Math.sin(x * 0.031 - z * 0.027) +
    0.9 * Math.sin(x * 0.071 + z * 0.063);
  const mountain = 46 * Math.exp(-((x + 260) ** 2 + (z + 250) ** 2) / (2 * 95 * 95));
  const ridge = 16 * Math.exp(-((x + 60) ** 2 + (z + 455) ** 2) / (2 * 55 * 55));
  const hillN = 18 * Math.exp(-((x - 20) ** 2 + (z - 420) ** 2) / (2 * 80 * 80));
  const pit = -15 * Math.exp(-((x + 330) ** 2 + (z - 140) ** 2) / (2 * 34 * 34));
  return -9 + land * (9.5 + hills + mountain + ridge + hillN + pit);
}

const POI_TARGET = ROYALE_POIS.map((p) => {
  const n = CITY_N[p.id] || 0;
  const half = n ? (n * PITCH) / 2 + STREET / 2 : 0;
  return { ...p, h: Math.max(1.8, rawHeight(p.x, p.z)), n, half, flat: n ? half * 1.42 + 3 : p.r - 6 };
});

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
  return h;
}

// The height function costs a dozen trig calls and used to run thousands of
// times per frame (rays, feet, bots): bake it once into a 3 m grid.
const HF_STEP = 3;
const HF_HALF = ROYALE_MAP_SIZE / 2 + 210;
const HF_N = Math.floor((HF_HALF * 2) / HF_STEP) + 1;
let HF = null;
function bakeHeights() {
  HF = new Float32Array(HF_N * HF_N);
  for (let j = 0; j < HF_N; j++) {
    const z = -HF_HALF + j * HF_STEP;
    for (let i = 0; i < HF_N; i++) HF[j * HF_N + i] = exactHeight(-HF_HALF + i * HF_STEP, z);
  }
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
];

function makeSignAtlas() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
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

function makeGrassTexture() {
  const rnd = mulberry32(99);
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f4f4f4';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5200; i++) {
    const v = 196 + Math.floor(rnd() * 59);
    g.fillStyle = `rgba(${v - 22},${v},${v - 34},${0.25 + rnd() * 0.4})`;
    g.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 1.6, 2 + rnd() * 5);
  }
  for (let i = 0; i < 70; i++) {
    g.fillStyle = `rgba(110,105,80,${0.05 + rnd() * 0.09})`;
    g.beginPath();
    g.arc(rnd() * 256, rnd() * 256, 4 + rnd() * 16, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(190, 190);
  t.anisotropy = 4;
  return t;
}

// ---------------------------------------------------------------------------
// world
// ---------------------------------------------------------------------------
export class RoyaleIsland {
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
    this.signs = [];
    this._piece = null;
    this._struct = null;
    this._near = [];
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
    if (p.rockIndex !== undefined) {
      this.rocks.setMatrixAt(p.rockIndex, ZERO_M);
      this.rocks.instanceMatrix.needsUpdate = true;
    }
    this.version = (this.version || 0) + 1;
    return p;
  }

  // Pieces left without support after `id` broke: everything above a storey that lost most of its walls
  unsupportedBy(id) {
    const p = this.pieces[id];
    const s = p?.struct;
    if (!s || !p.wall) return [];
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
      if (b.maxY > lim || b.maxY <= g) continue;
      if (x + rad < b.minX || x - rad > b.maxX || z + rad < b.minZ || z - rad > b.maxZ) continue;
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
      if (b.minY < y || b.minY >= c) continue;
      if (x + rad < b.minX || x - rad > b.maxX || z + rad < b.minZ || z - rad > b.maxZ) continue;
      c = b.minY;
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
    this._buildSky();
    this._buildRoads();
    for (const poi of POI_TARGET) this._buildPoi(poi);
    this._buildScatterHouses();
    this._parkRoadCars();
    this._buildTerrain(q === 'potato' || q === 'low' ? 150 : this.isMobile ? 170 : 210);
    this._buildWater();
    this._buildVegetation(q);
    this._buildSigns();
    const g = new THREE.Group();
    g.name = 'royale_statics';
    this.group.add(g);
    this.batch.finish(g, { detail: q !== 'potato', shadows: q === 'high' && !this.isMobile });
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
  vec3 top = vec3(0.028,0.16,0.55); vec3 mid = vec3(0.30,0.57,0.84); vec3 hor = vec3(0.86,0.80,0.70);
  vec3 c = h > 0.16 ? mix(mid, top, smoothstep(0.16,0.85,h)) : mix(hor, mid, smoothstep(-0.04,0.16,h));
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

  _buildTerrain(seg) {
    const size = ROYALE_MAP_SIZE + 160;
    const n = seg + 1;
    const step = size / seg;
    const pos = new Float32Array(n * n * 3);
    const nor = new Float32Array(n * n * 3);
    const uv = new Float32Array(n * n * 2);
    const cols = new Float32Array(n * n * 3);
    const c = new THREE.Color();
    const sand = new THREE.Color(0xe8d49c);
    const grass = new THREE.Color(0x729850);
    const grass2 = new THREE.Color(0x365a30);
    const dry = new THREE.Color(0xb7a66e);
    const dirt = new THREE.Color(0xa1845c);
    const rock = new THREE.Color(0x918d86);
    const seabed = new THREE.Color(0xc8b57e);
    // the visual ground dips slightly under the roads so the asphalt never z-fights
    const dip = new Uint8Array(n * n);
    for (const r of this.roads) {
      const ci = Math.round((r.x + size / 2) / step);
      const cj = Math.round((r.z + size / 2) / step);
      for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) if (i >= 0 && j >= 0 && i < n && j < n) dip[j * n + i] = 1;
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
        nor[k * 3] = -sx / L;
        nor[k * 3 + 1] = 1 / L;
        nor[k * 3 + 2] = -sz / L;
        pos[k * 3] = x;
        pos[k * 3 + 1] = h - (dip[k] ? 0.16 : 0);
        pos[k * 3 + 2] = z;
        uv[k * 2] = i / seg;
        uv[k * 2 + 1] = j / seg;
        const slope = Math.hypot(sx, sz);
        if (h < 0.4) c.copy(seabed).lerp(sand, smooth01((h + 6) / 6));
        else if (h < 2.2) c.copy(sand).lerp(grass, smooth01((h - 1.2) / 1));
        else {
          const m = 0.5 + 0.5 * Math.sin(x * 0.021 + Math.cos(z * 0.017) * 2.0) * Math.cos(z * 0.019);
          const m2 = 0.5 + 0.5 * Math.sin(x * 0.047 - z * 0.039) * Math.cos(x * 0.029 + z * 0.051);
          c.copy(grass).lerp(grass2, m * 0.85).lerp(dry, m2 * 0.32);
          if (h > 38) c.lerp(rock, smooth01((h - 38) / 12) * 0.7);
        }
        if (slope > 0.5) c.lerp(rock, smooth01((slope - 0.5) / 0.35));
        // Subtle deterministic mineral/soil variation follows the terrain mesh.
        const detail = Math.sin(x * 0.13 + z * 0.07) * Math.cos(z * 0.11 - x * 0.03);
        c.multiplyScalar(1 + detail * 0.065);
        for (const p of POI_TARGET) {
          if (p.n) continue;
          const d = Math.hypot(x - p.x, z - p.z);
          if (d < p.r * 0.9) {
            const w = smooth01((p.r * 0.9 - d) / 22) * (p.kind === 'quarry' ? 0.9 : p.kind === 'harbor' ? 0.6 : p.kind === 'suburb' ? 0.12 : 0.34);
            c.lerp(p.kind === 'quarry' ? rock : dirt, w);
          }
        }
        cols[k * 3] = c.r;
        cols[k * 3 + 1] = c.g;
        cols[k * 3 + 2] = c.b;
      }
    }
    const aP = new THREE.BufferAttribute(pos, 3);
    const aN = new THREE.BufferAttribute(nor, 3);
    const aU = new THREE.BufferAttribute(uv, 2);
    const aC = new THREE.BufferAttribute(cols, 3);
    this.grassTex = makeGrassTexture();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: this.grassTex });
    // tiles share the vertex buffers but are frustum-culled one by one; the open sea floor is skipped
    const T = 8;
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
        g.setAttribute('uv', aU);
        g.setAttribute('color', aC);
        g.setIndex(idx);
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
    const N = 256;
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

  // ---------------- roads -----------------
  _buildRoads() {
    const order = ['scuola', 'piazza', 'benzina', 'pizzeria', 'chiesa', 'faro', 'chiesa', 'scuola', 'villette', 'castello', 'villette', 'cava', 'fattoria', 'officina', 'porto', 'officina', 'piazza', 'pizzeria', 'chiesa', 'castello'];
    const stop = { scuola: 46, castello: 34, cava: 30, porto: 24, fattoria: 30, benzina: 20, villette: 12, officina: 30, faro: 12 };
    const byId = Object.fromEntries(POI_TARGET.map((p) => [p.id, p]));
    const done = new Set();
    this.roadSegs = [];
    const inside = (p, x, z) => (p.n ? Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) < p.half - 1 : Math.hypot(x - p.x, z - p.z) < (stop[p.id] || 10));
    const hw = 3.6;
    for (let i = 0; i < order.length - 1; i++) {
      const a = byId[order[i]];
      const b = byId[order[i + 1]];
      const key = [a.id, b.id].sort().join('-');
      if (done.has(key)) continue;
      done.add(key);
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const L = Math.hypot(dx, dz);
      const nx = -dz / L;
      const nz = dx / L;
      const n = Math.ceil(L / 4);
      const pts = [];
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const bend = Math.sin(t * Math.PI) * Math.sin(L * 0.013) * 22 + Math.sin(t * Math.PI * 2) * 7;
        const x = a.x + dx * t + nx * bend;
        const z = a.z + dz * t + nz * bend;
        if (inside(a, x, z) || inside(b, x, z)) continue;
        // a third town between the two: go through its streets, not its houses
        if (POI_TARGET.some((p) => p !== a && p !== b && inside(p, x, z))) continue;
        pts.push({ x, z });
      }
      let prev = null;
      let v = 0;
      for (let k = 0; k < pts.length; k++) {
        const p0 = pts[Math.max(0, k - 1)];
        const p1 = pts[Math.min(pts.length - 1, k + 1)];
        const tl = Math.hypot(p1.x - p0.x, p1.z - p0.z) || 1;
        const tx = (p1.x - p0.x) / tl;
        const tz = (p1.z - p0.z) / tl;
        const p = pts[k];
        // left / right edges (up-facing winding below)
        const lx = p.x + tz * hw;
        const lz = p.z - tx * hw;
        const rx = p.x - tz * hw;
        const rz = p.z + tx * hw;
        const cur = {
          l: [lx, Math.max(0.35, terrainHeight(lx, lz)) + 0.07, lz],
          r: [rx, Math.max(0.35, terrainHeight(rx, rz)) + 0.07, rz],
        };
        if (prev && Math.hypot(p.x - pts[k - 1].x, p.z - pts[k - 1].z) < 9) {
          const len = Math.hypot(p.x - pts[k - 1].x, p.z - pts[k - 1].z);
          this.batch.quad('main', prev.r, cur.r, cur.l, prev.l, 0x4a4c52, DET.street, [-hw, v, -hw, v + len, hw, v + len, hw, v], hw * 20);
          v += len;
        }
        prev = cur;
        this.roads.push({ x: p.x, z: p.z, yaw: Math.atan2(-tx, -tz) });
      }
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

  tree(x, z, sc, pine, h = null, tint = null) {
    const y = h ?? terrainHeight(x, z);
    const t = { x, y: y - 0.2, z, sc, rot: this.rnd() * Math.PI * 2, pine, tint: tint ?? this.rnd() };
    const p = this.piece('tree', pine ? 0x2f6b34 : 0x5d9a3a, () => {
      this.addBox(x - 0.3 * sc, y - 1, z - 0.3 * sc, x + 0.3 * sc, y + 3.6 * sc, z + 0.3 * sc, 'tree');
    }, { hp: Math.round(PIECE_HP.tree * (0.7 + sc * 0.4)) });
    p.tree = t;
    p.size = 3 * sc;
    this.trees.push(t);
    return p;
  }

  lamp(x, z, y, dx, dz) {
    this.piece('lamp', 0x374151, () => {
      this.addBox(x - 0.11, y, z - 0.11, x + 0.11, y + 5.2, z + 0.11, 'solid');
      const b = this.batch;
      b.box('detail', x - 0.14, y, z - 0.14, x + 0.14, y + 0.5, z + 0.14, 0x2b323c);
      b.box('detail', x - 0.06, y + 0.5, z - 0.06, x + 0.06, y + 5.2, z + 0.06, 0x3b4450);
      const ax = x + dx * 1.3;
      const az = z + dz * 1.3;
      b.box('detail', Math.min(x, ax) - 0.05, y + 5.1, Math.min(z, az) - 0.05, Math.max(x, ax) + 0.05, y + 5.2, Math.max(z, az) + 0.05, 0x3b4450);
      b.box('detail', ax - 0.22, y + 4.98, az - 0.22, ax + 0.22, y + 5.1, az + 0.22, 0xfff0c2, 0, { emi: 30 });
    });
  }

  bench(x, z, y, alongX) {
    this.piece('furn', 0x8b5a2b, () => {
      const w = alongX ? 0.9 : 0.25;
      const d = alongX ? 0.25 : 0.9;
      this.addBox(x - w, y, z - d, x + w, y + 0.48, z + d);
      this.batch.box('detail', x - w, y + 0.4, z - d, x + w, y + 0.48, z + d, 0x9a6232, DET.planks);
      const e = alongX ? 0.8 : 0.18;
      const f = alongX ? 0.18 : 0.8;
      for (const s of [-1, 1]) this.batch.box('detail', x + (alongX ? s * e : 0) - 0.05, y, z + (alongX ? 0 : s * f) - 0.05, x + (alongX ? s * e : 0) + 0.05, y + 0.4, z + (alongX ? 0 : s * f) + 0.05, 0x2b323c);
      if (alongX) this.batch.box('detail', x - w, y + 0.6, z - d - 0.03, x + w, y + 0.9, z - d + 0.03, 0x9a6232, DET.planks);
      else this.batch.box('detail', x - w - 0.03, y + 0.6, z - d, x - w + 0.03, y + 0.9, z + d, 0x9a6232, DET.planks);
    });
  }

  fence(x0, z0, x1, z1, hex = 0xf1efe8) {
    // axis-aligned run of 3 m picket panels
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const L = alongX ? x1 - x0 : z1 - z0;
    const n = Math.max(1, Math.round(Math.abs(L) / 3));
    for (let i = 0; i < n; i++) {
      const a = (alongX ? x0 : z0) + (L * i) / n;
      const b = (alongX ? x0 : z0) + (L * (i + 1)) / n;
      const c = alongX ? z0 : x0;
      const y = terrainHeight(alongX ? (a + b) / 2 : c, alongX ? c : (a + b) / 2);
      this.piece('fence', hex, () => {
        const box = (p0, y0, p1, y1, t) =>
          alongX ? this.batch.box('detail', p0, y0, c - t, p1, y1, c + t, hex, DET.flat) : this.batch.box('detail', c - t, y0, p0, c + t, y1, p1, hex, DET.flat);
        box(a, y + 0.32, b, y + 0.42, 0.03);
        box(a, y + 0.78, b, y + 0.88, 0.03);
        for (let k = 0; k < 6; k++) {
          const q = a + ((b - a) * (k + 0.5)) / 6;
          box(q - 0.07, y - 0.1, q + 0.07, y + 1.05, 0.045);
        }
        if (alongX) this.addBox(a, y, c - 0.06, b, y + 1.0, c + 0.06);
        else this.addBox(c - 0.06, y, a, c + 0.06, y + 1.0, b);
      });
    }
  }

  signOn(idx, axis, a, y, face, out, w = 4.6, h = 0.58) {
    this.signs.push({ idx, axis, a, y, face, out, w, h, piece: this._piece });
  }

  // ---------------- buildings -----------------
  _palette() {
    const list = [0xf1d9a7, 0xf0bd8c, 0xe39a72, 0xf6e7c8, 0xe9a795, 0xe9d38b, 0xcfdcb8, 0xf7f3ea, 0xd2bfa0, 0x9fc0cf, 0xd98f6a];
    return list[Math.floor(this.rnd() * list.length)];
  }

  /* An enterable building made of breakable panels.
     w along x, d along z. opts: floors, fh, color, det, doors ['n','s','e','w'], doorW, pitched, rooms,
     shop (sign index), roofColor, trim, blind (no windows), chestChance */
  building(cx, cz, w, d, opts = {}) {
    const rnd = this.rnd;
    const floors = opts.floors || 1;
    const fh = opts.fh || opts.h || 3.4;
    const T = 0.3;
    const SL = 0.24;
    const color = opts.color || this._palette();
    const det = opts.det ?? (rnd() < 0.3 ? DET.brick : DET.plaster);
    const trim = opts.trim || 0xece7dd;
    const inner = opts.inner || 0xe9e2d3;
    const floorHex = opts.floorColor || (rnd() < 0.5 ? 0xb58a5c : 0xcfc7b8);
    const floorDet = floorHex === 0xb58a5c ? DET.planks : DET.paving;
    const roofHex = opts.roofColor || 0x8b9099;
    const x0 = cx - w / 2;
    const x1 = cx + w / 2;
    const z0 = cz - d / 2;
    const z1 = cz + d / 2;
    const doors = opts.doors || ['s'];
    const doorW = opts.doorW || 1.7;
    const doorH = Math.min(opts.doorH || 2.5, fh - SL - 0.3);
    const gy = opts.y ?? terrainHeight(cx, cz);
    const minG = Math.min(terrainHeight(x0, z0), terrainHeight(x1, z0), terrainHeight(x0, z1), terrainHeight(x1, z1), gy);
    const base = gy + 0.16;
    const st = { id: this.structures.length, pieces: [], x0, x1, z0, z1, base, floors, fh };
    this.structures.push(st);
    this._struct = null;
    // foundation: never breaks, so there is always a floor to stand on
    this.sbox('main', x0, minG - 1.2, z0, x1, base, z1, floorHex, floorDet, { faces: F_PY | F_PX | F_NX | F_PZ | F_NZ });
    this._struct = st;
    const B = this.batch;
    const stairs = floors > 1 || opts.roofStairs;
    const stairSteps = Math.ceil(fh / 0.34);
    const stairLen = stairSteps * 0.36;
    const stairX = (f) => (f % 2 ? [x1 - T - 1.55, x1 - T - 0.05] : [x0 + T + 0.05, x0 + T + 1.55]);
    const stairZ = z0 + T + 0.25;

    for (let f = 0; f < floors; f++) {
      const fy = base + f * fh;
      const top = fy + fh - SL;
      // ---- walls
      for (const side of ['n', 's', 'w', 'e']) {
        const ax = side === 'n' || side === 's';
        const a0 = ax ? x0 : z0 + T;
        const a1 = ax ? x1 : z1 - T;
        const t0 = side === 'n' ? z0 : side === 's' ? z1 - T : side === 'w' ? x0 : x1 - T;
        const out = side === 's' || side === 'e' ? 1 : -1;
        const L = a1 - a0;
        const hasDoor = f === 0 && doors.includes(side);
        const dw = hasDoor ? Math.min(doorW, L - 1) : 0;
        // the door sits in its own central panel
        const cuts = [a0];
        if (hasDoor) {
          const pw = Math.max(dw + 0.8, 2.6);
          const m = (a0 + a1) / 2;
          const k = Math.max(1, Math.round((L - pw) / 2 / 3.3));
          for (let i = 1; i <= k; i++) cuts.push(a0 + ((m - pw / 2 - a0) * i) / k);
          for (let i = 0; i <= k; i++) cuts.push(m + pw / 2 + ((a1 - m - pw / 2) * i) / k);
        } else {
          const k = Math.max(1, Math.round(L / 3.3));
          for (let i = 1; i <= k; i++) cuts.push(a0 + (L * i) / k);
        }
        const doorIdx = hasDoor ? (cuts.length - 2) >> 1 : -1;
        const shopFront = opts.shop !== undefined && f === 0 && doors.includes(side);
        for (let i = 0; i < cuts.length - 1; i++) {
          const p0 = cuts[i];
          const p1 = cuts[i + 1];
          const isDoor = i === doorIdx;
          const win = !isDoor && !opts.blind && p1 - p0 > 1.6 && (shopFront || rnd() < (opts.winChance ?? 0.78));
          this._panel({ ax, p0, p1, t0, T, out, y0: fy, y1: top, color, det, trim, inner, level: f, isDoor, dw, doorH, win, big: shopFront, first: f === 0, awning: shopFront && !isDoor ? opts.awning : 0, sign: isDoor && opts.shop !== undefined ? opts.shop : -1, balcony: opts.balcony === side && f > 0 && win && i % 2 === 1 });
        }
      }
      // ---- stairs up
      const isTop = f === floors - 1;
      const hasStairs = stairs && (!isTop || opts.roofStairs !== false) && floors + (opts.roofStairs ? 1 : 0) > 1;
      if (hasStairs) {
        const [sx0, sx1] = stairX(f);
        this.piece('stairs', 0x9a7b52, () => {
          for (let i = 0; i < stairSteps; i++) {
            const sy = fy + ((i + 1) * fh) / stairSteps;
            const zz = stairZ + i * 0.36;
            this.sbox('main', sx0, Math.max(fy, sy - 0.45), zz, sx1, sy, zz + 0.36, 0xa88158, DET.planks, { faces: F_PY | F_NZ | F_PX | F_NX | F_NY });
          }
        }, { level: f });
      }
      // ---- slab / roof above this storey, with the stairwell cut out
      const sy0 = top;
      const sy1 = fy + fh;
      const topHex = isTop ? roofHex : floorHex;
      const topDet = isTop ? DET.asphalt : floorDet;
      const o = isTop ? 0.14 : 0.07;
      const rect = (rx0, rz0, rx1, rz1) => {
        if (rx1 - rx0 < 0.05 || rz1 - rz0 < 0.05) return;
        this.piece(isTop ? 'roof' : 'slab', topHex, () => {
          B.box('main', rx0, sy0, rz0, rx1, sy1, rz1, topHex, topDet, { faces: F_PY });
          B.box('main', rx0, sy0, rz0, rx1, sy1, rz1, inner, DET.flat, { faces: F_NY });
          B.box('main', rx0, sy0, rz0, rx1, sy1, rz1, trim, DET.flat, { faces: F_PX | F_NX | F_PZ | F_NZ });
          this.addBox(rx0, sy0, rz0, rx1, sy1, rz1);
        }, { level: f + 1 });
      };
      const X0 = x0 - o;
      const X1 = x1 + o;
      const Z0 = z0 - o;
      const Z1 = z1 + o;
      if (hasStairs) {
        const [sx0, sx1] = stairX(f);
        const hz0 = stairZ + 1.05;
        const hz1 = stairZ + stairLen;
        rect(X0, Z0, X1, hz0);
        rect(X0, hz0, sx0, hz1);
        rect(sx1, hz0, X1, hz1);
        const mid = w > 11 ? cx : X1;
        rect(X0, hz1, mid, Z1);
        rect(mid, hz1, X1, Z1);
      } else if (w > 11) {
        rect(X0, Z0, cx, Z1);
        rect(cx, Z0, X1, Z1);
      } else rect(X0, Z0, X1, Z1);
      this._furnish(st, f, fy, top, { x0, x1, z0, z1, T, cx, cz, w, d, inner, doors, doorW, hasStairs, stairX, stairZ, stairLen }, opts);
    }

    // ---- roof top
    const ry = base + floors * fh;
    const lv = floors;
    if (opts.pitched) this._gable(x0, z0, x1, z1, ry, opts.tile || 0xb5563a, color, det, lv);
    else {
      const e = 0.14;
      const par = (a, b, c, g) => this.piece('roof', trim, () => this.sbox('main', a, ry, b, c, ry + 0.52, g, trim, DET.plaster), { level: lv, hp: 90 });
      par(x0 - e, z0 - e, x1 + e, z0 + 0.12);
      par(x0 - e, z1 - 0.12, x1 + e, z1 + e);
      par(x0 - e, z0 + 0.12, x0 + 0.12, z1 - 0.12);
      par(x1 - 0.12, z0 + 0.12, x1 + e, z1 - 0.12);
      if (w > 10) {
        // rooftop clutter = cover
        const ux = cx + (rnd() - 0.5) * w * 0.4;
        const uz = cz + d * 0.16 + (rnd() - 0.5) * d * 0.2;
        this.piece('metal', 0xb9c0c7, () => {
          this.sbox('detail', ux - 1, ry, uz - 0.7, ux + 1, ry + 1.25, uz + 0.7, 0xb9c0c7, DET.metal);
          B.box('detail', ux - 0.6, ry + 1.25, uz - 0.45, ux + 0.6, ry + 1.33, uz + 0.45, 0x3b4450);
        }, { level: lv, hp: 120 });
        if (rnd() < 0.5) {
          const tx = x1 - 2.2;
          const tz = z1 - 2.2;
          const g = new THREE.CylinderGeometry(0.95, 0.95, 1.9, 10);
          g.translate(tx, ry + 1.5, tz);
          this.piece('metal', 0x7b5b3e, () => {
            B.geo('detail', g, 0x8a6744, DET.planks);
            B.box('detail', tx - 0.7, ry, tz - 0.7, tx + 0.7, ry + 0.56, tz + 0.7, 0x3b4450);
            this.addBox(tx - 0.8, ry, tz - 0.8, tx + 0.8, ry + 2.45, tz + 0.8);
          }, { level: lv, hp: 120 });
        }
      }
    }
    if (rnd() < 0.3) this.lootSpots.push({ x: cx, y: ry + (opts.pitched ? 1.6 : 0.02), z: cz, indoor: false });
    this._struct = null;
    this.buildingRects.push({ x0, z0, x1, z1, color: opts.pitched ? opts.tile || 0xb5563a : color, floors });
    return { x0, x1, z0, z1, fy: base, ry, struct: st };
  }

  // one wall panel: solid, with a window, or with the door opening
  _panel(o) {
    const { ax, p0, p1, t0, T, out, y0, y1, color, det, trim, inner } = o;
    const B = this.batch;
    // map (along, y, thickness) to world and face masks
    const FO = ax ? (out > 0 ? F_PZ : F_NZ) : out > 0 ? F_PX : F_NX;
    const FI = ax ? (out > 0 ? F_NZ : F_PZ) : out > 0 ? F_NX : F_PX;
    const FA1 = ax ? F_PX : F_PZ;
    const FA0 = ax ? F_NX : F_NZ;
    const put = (a0, b0, a1, b1, sides, solid = true) => {
      if (a1 - a0 < 0.02 || b1 - b0 < 0.02) return;
      const X0 = ax ? a0 : t0;
      const X1 = ax ? a1 : t0 + T;
      const Z0 = ax ? t0 : a0;
      const Z1 = ax ? t0 + T : a1;
      const ao = o.first && b0 <= y0 + 0.01 ? 0.22 : 0;
      B.box('main', X0, b0, Z0, X1, b1, Z1, color, det, { faces: FO, ao });
      B.box('main', X0, b0, Z0, X1, b1, Z1, inner, DET.plaster, { faces: FI | sides, ao: ao * 0.6 });
      if (solid) this.addBox(X0, b0, Z0, X1, b1, Z1);
    };
    const strip = (a0, b0, a1, b1, proud, hex, thick = 0.09, layer = 'detail', d = 0) => {
      const f = out > 0 ? t0 + T : t0;
      const q0 = out > 0 ? f - 0.02 : f - proud;
      const q1 = out > 0 ? f + proud : f + 0.02;
      if (ax) B.box(layer, a0, b0, q0, a1, b1, q1, hex, d);
      else B.box(layer, q0, b0, a0, q1, b1, a1, hex, d);
    };
    this.piece('wall', color, () => {
      if (o.isDoor) {
        const m = (p0 + p1) / 2;
        const d0 = m - o.dw / 2;
        const d1 = m + o.dw / 2;
        put(p0, y0, d0, y1, FA0 | FA1);
        put(d1, y0, p1, y1, FA0 | FA1);
        put(d0, y0 + o.doorH, d1, y1, F_NY);
        strip(d0 - 0.12, y0, d0, y0 + o.doorH + 0.12, 0.06, trim);
        strip(d1, y0, d1 + 0.12, y0 + o.doorH + 0.12, 0.06, trim);
        strip(d0, y0 + o.doorH, d1, y0 + o.doorH + 0.12, 0.06, trim);
        if (o.sign >= 0) this.signOn(o.sign, ax ? 'x' : 'z', m, y1 - 0.42, out > 0 ? t0 + T + 0.12 : t0 - 0.12, out, Math.max(4.4, Math.min(5.6, p1 - p0 + 2)), 0.66);
      } else if (o.win) {
        const L = p1 - p0;
        const ww = o.big ? L - 0.7 : Math.min(1.5, L * 0.5);
        const w0 = (p0 + p1) / 2 - ww / 2;
        const w1 = w0 + ww;
        const b0 = y0 + (o.big ? 0.45 : 0.95);
        const b1 = o.big ? y1 - 0.75 : Math.min(y1 - 0.4, b0 + 1.4);
        put(p0, y0, w0, y1, FA0 | FA1);
        put(w1, y0, p1, y1, FA0 | FA1);
        put(w0, y0, w1, b0, F_PY);
        put(w0, b1, w1, y1, F_NY);
        // The Blender stone surround is part of the same destructible wall panel.
        const surround = visualGeometry('window');
        surround.scale(ww, b1 - b0, 0.7);
        surround.rotateY(ax ? (out > 0 ? 0 : Math.PI) : out * Math.PI / 2);
        const face = out > 0 ? t0 + T : t0;
        surround.translate(ax ? (w0 + w1) / 2 : face, (b0 + b1) / 2, ax ? face : (w0 + w1) / 2);
        B.geo('detail', surround, trim);
        if (!o.big && !o.balcony && ww > 1.1 && (o.level + Math.round(p0)) % 3 !== 0) {
          // shutters
          const sh = 0x4d7358;
          strip(w0 - 0.46, b0, w0 - 0.04, b1, 0.06, sh, 0.06, 'detail', DET.planks);
          strip(w1 + 0.04, b0, w1 + 0.46, b1, 0.06, sh, 0.06, 'detail', DET.planks);
        }
        if (o.balcony) {
          const f = out > 0 ? t0 + T : t0;
          const q0 = out > 0 ? f : f - 1.1;
          const q1 = out > 0 ? f + 1.1 : f;
          const bxx = (a0, c0, a1, c1, r0, r1, hex, col) => {
            if (ax) this.sbox('detail', a0, c0, r0, a1, c1, r1, hex, 0, { collide: col });
            else this.sbox('detail', r0, c0, a0, r1, c1, a1, hex, 0, { collide: col });
          };
          bxx(p0 + 0.1, y0 - 0.2, p1 - 0.1, y0, q0, q1, trim, true);
          const e0 = out > 0 ? q1 - 0.06 : q0;
          bxx(p0 + 0.1, y0 + 0.86, p1 - 0.1, y0 + 0.94, e0, e0 + 0.06, 0x30363f, true);
          for (let k = 0; k <= 5; k++) {
            const q = p0 + 0.13 + ((p1 - p0 - 0.3) * k) / 5;
            bxx(q, y0, q + 0.04, y0 + 0.9, e0 + 0.01, e0 + 0.05, 0x30363f, false);
          }
        }
        // sloped shop awning
        if (o.awning) {
          const f = out > 0 ? t0 + T : t0;
          const g = f + out * 1.25;
          const ya = y1 - 0.62;
          const yb = y1 - 1.05;
          const P = (a, y, t) => (ax ? [a, y, t] : [t, y, a]);
          const flip = ax ? out > 0 : out < 0;
          const k = 5;
          for (let i = 0; i < k; i++) {
            const a0 = p0 + 0.1 + ((L - 0.2) * i) / k;
            const a1 = p0 + 0.1 + ((L - 0.2) * (i + 1)) / k;
            const hex = i % 2 ? 0xf8f5ee : o.awning;
            const q = [P(a0, yb, g), P(a1, yb, g), P(a1, ya, f), P(a0, ya, f)];
            if (!flip) q.reverse();
            B.quad('detail', ...q, hex);
            B.quad('detail', q[3], q[2], q[1], q[0], hex, 0, null, 0, 0.7);
          }
        }
        o.glass = [w0, b0, w1, b1];
      } else put(p0, y0, p1, y1, FA0 | FA1);
    }, { level: o.level, wall: true });
    if (o.glass) {
      const [w0, b0, w1, b1] = o.glass;
      const c = t0 + T / 2;
      this.piece('glass', 0xbfe3f5, () => {
        if (ax) {
          B.quad('glass', [w0, b0, c], [w1, b0, c], [w1, b1, c], [w0, b1, c], 0x9fd0e8);
          this.addBox(w0, b0, c - 0.03, w1, b1, c + 0.03, 'glass');
        } else {
          B.quad('glass', [c, b0, w0], [c, b0, w1], [c, b1, w1], [c, b1, w0], 0x9fd0e8);
          this.addBox(c - 0.03, b0, w0, c + 0.03, b1, w1, 'glass');
        }
        const m = (w0 + w1) / 2;
        if (ax) B.box('detail', m - 0.03, b0, c - 0.03, m + 0.03, b1, c + 0.03, 0xf4f1ea);
        else B.box('detail', c - 0.03, b0, m - 0.03, c + 0.03, b1, m + 0.03, 0xf4f1ea);
      }, { level: o.level });
    }
  }

  _gable(x0, z0, x1, z1, y, tile, wallHex, det, level) {
    const e = 0.45;
    const alongX = x1 - x0 >= z1 - z0;
    const half = (alongX ? z1 - z0 : x1 - x0) / 2;
    const rise = Math.min(2.7, half * 0.55);
    const drop = (rise * e) / half;
    const P = (a, h, t) => (alongX ? [a, h, t] : [t, h, a]);
    const a0 = (alongX ? x0 : z0) - e;
    const a1 = (alongX ? x1 : z1) + e;
    const c = alongX ? (z0 + z1) / 2 : (x0 + x1) / 2;
    const B = this.batch;
    for (const s of [-1, 1]) {
      this.piece('roof', tile, () => {
        const lo = c + s * (half + e);
        const q = [P(a0, y - drop, lo), P(a1, y - drop, lo), P(a1, y + rise, c), P(a0, y + rise, c)];
        if ((s > 0) !== alongX) q.reverse();
        const slope = Math.hypot(half + e, rise + drop);
        const uv = (s > 0) !== alongX ? [0, slope, a1 - a0, slope, a1 - a0, 0, 0, 0] : [0, 0, a1 - a0, 0, a1 - a0, slope, 0, slope];
        B.quad('main', ...q, tile, DET.tiles, uv);
        B.quad('main', q[3], q[2], q[1], q[0], 0x6b5138, DET.planks, null, 0, 0.8);
        // stepped collision that follows the slope
        const k = 5;
        for (let i = 0; i < k; i++) {
          const t0 = c + s * half * (1 - i / k);
          const t1 = c + s * half * (1 - (i + 1) / k);
          const lo2 = Math.min(t0, t1);
          const hi2 = Math.max(t0, t1);
          const h = y + (rise * (i + 0.7)) / k;
          if (alongX) this.addBox(a0 + e, y, lo2, a1 - e, h, hi2);
          else this.addBox(lo2, y, a0 + e, hi2, h, a1 - e);
        }
      }, { level });
    }
    // gable ends
    for (const s of [-1, 1]) {
      const a = s < 0 ? a0 + e : a1 - e;
      this.piece('roof', wallHex, () => {
        const q = [P(a, y, c - half), P(a, y, c + half), P(a, y + rise, c), P(a, y + rise, c)];
        const f = [q[1], q[0], q[2], q[2]];
        const front = (s > 0) === alongX;
        B.quad('main', ...(front ? f : q), wallHex, det);
        B.quad('main', ...(front ? q : f), 0x8a7a66, DET.flat, null, 0, 0.8);
      }, { level, hp: 80 });
    }
  }

  _furnish(st, f, fy, top, G, opts) {
    const rnd = this.rnd;
    const { x0, x1, z0, z1, T, cx, cz, w, d, inner, doors, doorW } = G;
    const B = this.batch;
    const blocked = (x, z, r) => {
      if (f === 0) {
        if ((doors.includes('n') && z < z0 + 2.6 + r) || (doors.includes('s') && z > z1 - 2.6 - r)) if (Math.abs(x - cx) < doorW / 2 + r + 0.3) return true;
        if ((doors.includes('w') && x < x0 + 2.6 + r) || (doors.includes('e') && x > x1 - 2.6 - r)) if (Math.abs(z - cz) < doorW / 2 + r + 0.3) return true;
      }
      if (st.floors > 1 || opts.roofStairs) {
        for (const k of [f, f - 1]) {
          if (k < 0) continue;
          const [a, b] = G.stairX(k);
          if (x > a - r - 0.5 && x < b + r + 0.5 && z < G.stairZ + G.stairLen + r + 1.2) return true;
        }
      }
      return false;
    };
    // partition wall with a doorway
    const rooms = (opts.rooms || st.floors > 1) && w > 11 && d > 8;
    const px = cx + (rnd() - 0.5) * w * 0.16;
    if (rooms) {
      const g0 = cz - 0.9;
      const g1 = cz + 0.9;
      const zs = [[z0 + T, (z0 + T + g0) / 2], [(z0 + T + g0) / 2, g0], [g1, (z1 - T + g1) / 2], [(z1 - T + g1) / 2, z1 - T]];
      for (const [a, b] of zs) this.piece('wall', inner, () => this.sbox('main', px - 0.09, fy, a, px + 0.09, top, b, inner, DET.plaster, { faces: F_PX | F_NX | F_PZ | F_NZ }), { level: f, hp: 110 });
    }
    const spot = (r) => {
      for (let t = 0; t < 6; t++) {
        const x = x0 + 0.9 + r + rnd() * (w - 1.8 - r * 2);
        const z = z0 + 0.9 + r + rnd() * (d - 1.8 - r * 2);
        if (blocked(x, z, r)) continue;
        if (rooms && Math.abs(x - px) < r + 0.3) continue;
        return [x, z];
      }
      return null;
    };
    const nF = Math.max(1, Math.min(5, Math.floor((w * d) / 42)));
    const placed = [];
    for (let i = 0; i < nF; i++) {
      const s = spot(1.0);
      if (!s) continue;
      const [x, z] = s;
      const kind = Math.floor(rnd() * 5);
      if (placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < 2.6)) continue;
      placed.push(s);
      if (kind <= 1) {
        // table with chairs
        this.piece('furn', 0x8b5a2b, () => {
          B.box('detail', x - 0.8, fy + 0.7, z - 0.5, x + 0.8, fy + 0.78, z + 0.5, 0x9c6a3c, DET.planks);
          for (const [a, b] of [[-0.7, -0.4], [0.7, -0.4], [-0.7, 0.4], [0.7, 0.4]]) B.box('detail', x + a - 0.05, fy, z + b - 0.05, x + a + 0.05, fy + 0.7, z + b + 0.05, 0x6f4a28, 0, { faces: F_PX | F_NX | F_PZ | F_NZ });
          this.addBox(x - 0.8, fy, z - 0.5, x + 0.8, fy + 0.78, z + 0.5);
          for (const b of [-0.85, 0.85]) {
            for(const a of [-.172,.172]) for(const c of [-.153,.153]) {
              B.box('detail', x+a-.023,fy,z+b+c-.023,x+a+.023,fy+.41,z+b+c+.023,0x51331f);
            }
            B.geo('detail',bevel(.43,.068,.36).translate(x,fy+.48,z+b),0x6e3031);
            B.box('detail', x - 0.22, fy + 0.4, z + b - 0.2, x + 0.22, fy + 0.46, z + b + 0.2, 0x7a5230);
            B.box('detail', x - 0.22, fy + 0.46, z + b + (b > 0 ? 0.16 : -0.2), x + 0.22, fy + 0.95, z + b + (b > 0 ? 0.2 : -0.16), 0x7a5230);
          }
        }, { level: f });
        this.lootSpots.push({ x, y: fy + 0.8, z, indoor: true, level: f });
      } else if (kind === 2) {
        const nearX = x - x0 < x1 - x ? x0 + T : x1 - T - 0.5;
        if (blocked(nearX + 0.25, z, 0.9)) continue;
        this.piece('furn', 0x6b4a2f, () => {
          this.addBox(nearX,fy,z-.9,nearX+.5,fy+2,z+.9);
          const o = nearX < cx ? 1 : -1;
          const rear = nearX + (o===1 ? 0 : .45);
          B.box('detail',rear,fy,z-.9,rear+.05,fy+2,z+.9,0x382519,DET.planks);
          for(const j of [-.87,.87]) B.box('detail',nearX,fy,z+j-.03,nearX+.5,fy+2,z+j+.03,0x714124,DET.planks);
          const cols = [0x823f35,0x315174,0x40655a,0xd39844,0x513d61,0xaf7958];
          for(let k=0;k<5;k++) {
            const y = fy+.071+k*.461;
            B.box('detail',nearX,y,z-.84,nearX+.5,y+.064,z+.84,0x91663d,DET.planks);
            if(k===4) break;
            for(let j=0;j<6-(k%3);j++) {
              const u = (j*7+k*17+i)%13, start=z-.825+j*.222;
              const edge=nearX+.25+o*(u*.004-.03);
              B.box('detail',edge-.17,y+.064,start,edge+.17,y+.32+u*.009,start+.211,cols[(u+k)%6]);
              const spine=edge+o*.17;
              B.box('detail',spine-.005,y+.145,start,spine+.005,y+.17,start+.211,0xe2c795);
            }
          }
        }, { level: f });
        this.lootSpots.push({ x: nearX < cx ? nearX + 1.1 : nearX - 0.6, y: fy, z, indoor: true, level: f });
      } else if (kind === 3) {
        // sofa
        const col = [0xa33b3b, 0x3b5fa3, 0x5b7a4a, 0x8a6d3b][Math.floor(rnd() * 4)];
        this.piece('furn', col, () => {
          this.addBox(x-1,fy,z-.42,x+1,fy+.45,z+.42);
          B.box('detail',x-.963,fy+.055,z-.409,x+.963,fy+.296,z+.4,0x342729);
          for (const sign of [-1,1]) {
            B.geo('detail',bevel(.815,.18,.66).translate(x+sign*.414,fy+.37,z+.087),col);
            B.geo('detail',bevel(.817,.563,.216).rotateX(-.12).translate(x+sign*.414,fy+.621,z-.286),col);
            B.geo('detail',bevel(.18,.45,.84).translate(x+sign*.915,fy+.424,z),col);
          }
        }, { level: f });
      } else {
        // crates
        this.piece('crate', 0xb08850, () => {
          this.sbox('detail', x - 0.55, fy, z - 0.55, x + 0.55, fy + 1.1, z + 0.55, 0xb08850, DET.planks);
          this.sbox('detail', x + 0.6, fy, z - 0.4, x + 1.35, fy + 0.75, z + 0.35, 0xa57c46, DET.planks);
          for(const [a,b,size] of [[x,z,1.1],[x+.975,z-.025,.75]]) {
            const h=size*.5;
            for (const sign of [-1,1]) {
              const pos=a+sign*(h-.086);
              B.box('detail',pos-.038,fy,b-h-.012,pos+.038,fy+size+.012,b+h+.012,0x544d42,DET.metal);
              for(const dir of [-1,1]) {
                const end=b+dir*(h-.028);
                B.box('detail',a-h-.01,fy+h+sign*(h-.082)-.048,end-.036,a+h+.01,fy+h+sign*(h-.082)+.048,end+.036,0x79502e,DET.planks);
              }
            }
          }
        }, { level: f });
      }
    }
    const nLoot = Math.max(1, Math.floor((w * d) / (f === 0 ? 70 : 110)));
    for (let i = 0; i < nLoot; i++) {
      const s = spot(0.4);
      if (s) this.lootSpots.push({ x: s[0], y: fy, z: s[1], indoor: true, level: f });
    }
    const chance = f === 0 ? opts.chestChance ?? 0.6 : 0.4;
    if (rnd() < chance) {
      const corner = 2 + Math.floor(rnd() * 2); // back corners: never on the stairs
      this.chestSpots.push({ x: corner % 2 ? x1 - 1.0 : x0 + 1.0, y: fy, z: z1 - 1.0, ry: corner % 2 ? -Math.PI / 2 : Math.PI / 2, level: f });
    }
    if (rnd() < 0.22) {
      const s = spot(0.5);
      if (s) this.ammoBoxSpots.push({ x: s[0], y: fy, z: s[1], level: f });
    }
  }

  // ---------------- cities -----------------
  _buildCity(p) {
    const rnd = this.rnd;
    const B = this.batch;
    const n = p.n;
    const gy = p.h;
    const ox = p.x - (n * PITCH) / 2;
    const oz = p.z - (n * PITCH) / 2;
    const ST = 0x4a4c52;
    const Y = gy + 0.05;
    const hw = STREET / 2;
    const flat = (x0, z0, x1, z1, hex, det, y = Y, uv = null, extra = 0) => B.quad('main', [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], hex, det, uv, extra);
    this.streetRects.push({ x0: p.x - p.half, z0: p.z - p.half, x1: p.x + p.half, z1: p.z + p.half });
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= n; j++) {
        const x = ox + i * PITCH;
        const z = oz + j * PITCH;
        flat(x - hw, z - hw, x + hw, z + hw, ST, DET.asphalt, Y, [x, z, x + STREET, z, x + STREET, z + STREET, x, z + STREET]);
        for (const [ax, k, m] of [[true, i, j], [false, j, i]]) {
          if (k >= n) continue;
          // street segment towards +x (ax) or +z
          const a0 = (ax ? x : z) + hw;
          const a1 = a0 + BLOCK;
          const c = ax ? z : x;
          if (ax) {
            flat(a0 + 2.2, c - hw, a1 - 2.2, c + hw, ST, DET.street, Y, [hw, 0, hw, BLOCK - 4.4, -hw, BLOCK - 4.4, -hw, 0], hw * 20);
            for (const s of [a0, a1 - 2.2]) flat(s, c - hw, s + 2.2, c + hw, 0x5a5c62, DET.zebra, Y, [0, 0, 0, 2.2, STREET, 2.2, STREET, 0]);
          } else {
            flat(c - hw, a0 + 2.2, c + hw, a1 - 2.2, ST, DET.street, Y, [-hw, BLOCK - 4.4, hw, BLOCK - 4.4, hw, 0, -hw, 0], hw * 20);
            for (const s of [a0, a1 - 2.2]) flat(c - hw, s, c + hw, s + 2.2, 0x5a5c62, DET.zebra, Y, [0, 2.2, STREET, 2.2, STREET, 0, 0, 0]);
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
        if (i > 0 && j > 0 && i < n && j < n) for (const s of [-1, 1]) this._trafficLight(x + s * (hw + 0.5), z + s * (hw + 0.5), gy + 0.18, s);
      }
    }
    // blocks
    const plans = {
      piazza: ['shops', 'tower', 'flats', 'shops', 'flats', 'plaza', 'hall', 'tower', 'tower', 'shops', 'park', 'flats', 'parking', 'flats', 'shops', 'tower'],
      pizzeria: ['pizzeria', 'flats', 'parking', 'shops'],
      chiesa: ['church', 'flats', 'park', 'shops'],
    };
    const plan = plans[p.id];
    let signI = 1 + Math.floor(rnd() * 5);
    const shopSigns = [1, 2, 3, 4, 5, 7, 10, 11, 12, 13, 14];
    const awn = [0xc0392b, 0x1d6b43, 0x1e4fa3, 0xb7791f, 0x7c2d6b];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const cx = ox + i * PITCH + PITCH / 2;
        const cz = oz + j * PITCH + PITCH / 2;
        const h = BLOCK / 2;
        const kind = plan[(j * n + i) % plan.length];
        const top = gy + 0.18;
        const ground = kind === 'park' ? 0x6fa646 : kind === 'parking' ? 0x55575d : kind === 'plaza' ? 0xd9c9ae : 0xb9b4aa;
        this._piece = null;
        B.box('main', cx - h, gy - 0.6, cz - h, cx + h, top, cz + h, 0xc9c4b9, DET.paving, { faces: F_ALL & ~F_NY & ~F_PY });
        if (kind === 'park' || kind === 'parking') {
          const s = 2.4;
          flat(cx - h, cz - h, cx + h, cz - h + s, 0xc2bdb2, DET.paving, top, [0, 0, BLOCK, 0, BLOCK, s, 0, s]);
          flat(cx - h, cz + h - s, cx + h, cz + h, 0xc2bdb2, DET.paving, top, [0, 0, BLOCK, 0, BLOCK, s, 0, s]);
          flat(cx - h, cz - h + s, cx - h + s, cz + h - s, 0xc2bdb2, DET.paving, top, [0, 0, s, 0, s, BLOCK, 0, BLOCK]);
          flat(cx + h - s, cz - h + s, cx + h, cz + h - s, 0xc2bdb2, DET.paving, top, [0, 0, s, 0, s, BLOCK, 0, BLOCK]);
          flat(cx - h + s, cz - h + s, cx + h - s, cz + h - s, ground, kind === 'park' ? DET.leaf : DET.asphalt, top, [0, 0, BLOCK, 0, BLOCK, BLOCK, 0, BLOCK]);
        } else flat(cx - h, cz - h, cx + h, cz + h, ground, DET.paving, top, [0, 0, BLOCK, 0, BLOCK, BLOCK, 0, BLOCK]);
        this.addBox(cx - h, gy - 0.6, cz - h, cx + h, top, cz + h);
        const sign = () => shopSigns[signI++ % shopSigns.length];
        const face = ['s', 'n'][(i + j) % 2];
        if (kind === 'tower') {
          const fl = 4 + Math.floor(rnd() * 3);
          this.building(cx, cz, 17, 16, { y: top - 0.1, floors: fl, fh: 3.4, doors: ['s', 'n', 'e'], color: [0xb9c3cc, 0xc9b79a, 0xa9b7a2, 0xc98f78][Math.floor(rnd() * 4)], det: rnd() < 0.5 ? DET.plaster : DET.brick, winChance: 0.92, rooms: true, chestChance: 0.8, trim: 0xf3efe6, shop: sign(), awning: awn[signI % 5] });
        } else if (kind === 'flats') {
          this.building(cx, cz, 18, 14, { y: top - 0.1, floors: 3 + Math.floor(rnd() * 2), fh: 3.3, doors: [face, 'w'], balcony: face, rooms: true, winChance: 0.88, roofStairs: true });
        } else if (kind === 'shops') {
          // two terraced shops with flats above
          for (const s of [-1, 1]) {
            this.building(cx + s * 5.1, cz, 10, 16, { y: top - 0.1, floors: 2 + (rnd() < 0.4 ? 1 : 0), fh: 3.5, doors: ['s', 'n'], shop: sign(), awning: awn[Math.floor(rnd() * 5)], winChance: 0.85, chestChance: 0.55 });
          }
        } else if (kind === 'pizzeria') {
          this.building(cx, cz, 18, 15, { y: top - 0.1, floors: 2, fh: 4, color: 0xd9563f, trim: 0xfff4dc, doors: ['s', 'e'], doorW: 2.4, shop: 0, awning: 0xb91c1c, rooms: true, chestChance: 1, roofStairs: true });
        } else if (kind === 'hall') {
          this.building(cx, cz, 19, 15, { y: top - 0.1, floors: 3, fh: 4, color: 0xe9dfc9, trim: 0xffffff, det: DET.plaster, doors: ['s', 'n'], doorW: 2.6, shop: 6, rooms: true, chestChance: 1, winChance: 1, roofStairs: true });
        } else if (kind === 'church') {
          this.building(cx - 1, cz + 1, 13, 19, { y: top - 0.1, h: 7.6, color: 0xf2ead9, trim: 0xffffff, det: DET.plaster, doors: ['s'], doorW: 2.6, doorH: 3.4, pitched: true, chestChance: 1, winChance: 0.5 });
          const tx = cx + 8.4;
          const tz = cz - 6;
          for (let k = 0; k < 5; k++) this.prop('stone', tx - 2, top + k * 3.6, tz - 2, tx + 2, top + (k + 1) * 3.6, tz + 2, k === 4 ? 0xe6d3ad : 0xeee4d0, DET.stone, { layer: 'main', ao: k ? 0 : 0.2 });
          this.piece('roof', 0xb5563a, () => {
            const g = new THREE.ConeGeometry(3.1, 3.4, 4);
            g.rotateY(Math.PI / 4);
            g.translate(tx, top + 19.7, tz);
            B.geo('main', g.toNonIndexed(), 0xb5563a, DET.tiles);
            this.addBox(tx - 1.4, top + 18, tz - 1.4, tx + 1.4, top + 20.4, tz + 1.4);
          });
        } else if (kind === 'plaza') this._plaza(cx, cz, top);
        else if (kind === 'park') this._park(cx, cz, top);
        else if (kind === 'parking') {
          for (let k = 0; k < 5; k++) {
            const x = cx - 7.6 + k * 3.8;
            for (const s of [-1, 1]) {
              flat(x + 1.86, cz + s * 7.2 - 2.4, x + 1.94, cz + s * 7.2 + 2.4, 0xf2f2ec, DET.flat, top + 0.015);
              if (rnd() < 0.62) this.car(x, cz + s * 7.2, s > 0 ? Math.PI : 0, null, null, top);
            }
          }
          this.lootSpots.push({ x: cx, y: top, z: cz, indoor: false });
        }
        // sidewalk: lamps, trees, benches, bins, hydrants
        const e = h - 0.55;
        this.lamp(cx - 5.5, cz - e, top, 0, -1);
        this.lamp(cx + 5.5, cz + e, top, 0, 1);
        this.lamp(cx - e, cz + 5.5, top, -1, 0);
        this.lamp(cx + e, cz - 5.5, top, 1, 0);
        for (const [tx, tz] of [[8.2, -e], [-8.2, e], [e, 8.2], [-e, -8.2]]) if (rnd() < 0.6) this.tree(cx + tx * 0.985, cz + tz * 0.985, 0.62 + rnd() * 0.18, false, top);
        if (rnd() < 0.7) this.bench(cx + 2.5, cz + e - 0.2, top, true);
        if (rnd() < 0.7) this.bench(cx - 2.5, cz - e + 0.2, top, true);
        if (rnd() < 0.6) this.piece('metal', 0xc0261f, () => {
          const hx = cx - 9.6;
          const hz = cz + e;
          this.sbox('detail', hx - 0.14, top, hz - 0.14, hx + 0.14, top + 0.62, hz + 0.14, 0xc0261f);
          B.box('detail', hx - 0.24, top + 0.34, hz - 0.08, hx + 0.24, top + 0.48, hz + 0.08, 0xd9b22a);
        }, { hp: 60 });
        if (rnd() < 0.6) this.prop('metal', cx + e - 0.3, top, cz + 1.2, cx + e + 0.3, top + 0.95, cz + 1.8, 0x2f6b4a, DET.metal, { hp: 50 });
        if (rnd() < 0.35) this._busStop(cx + (rnd() < 0.5 ? -1 : 1) * 4, cz + e - 0.3, top);
      }
    }
    for (let k = 0; k < n * 3; k++) this.lootSpots.push({ x: p.x + (rnd() - 0.5) * p.half * 1.7, y: gy + 0.05, z: oz + Math.floor(rnd() * (n + 1)) * PITCH, indoor: false });
  }

  _trafficLight(x, z, y, s) {
    this.piece('lamp', 0x2b323c, () => {
      const B = this.batch;
      this.addBox(x - 0.1, y, z - 0.1, x + 0.1, y + 3.9, z + 0.1);
      B.box('detail', x - 0.06, y, z - 0.06, x + 0.06, y + 3.9, z + 0.06, 0x2b323c);
      B.box('detail', x - 0.17, y + 2.9, z - 0.17, x + 0.17, y + 3.95, z + 0.17, 0x15181d);
      [[0xff3b30, 3.68], [0xffb020, 3.38], [0x30d158, 3.08]].forEach(([c, h], i) => {
        const on = i === (s > 0 ? 0 : 2);
        for (const q of [-1, 1]) {
          B.box('detail', x - 0.09, y + h - 0.09, z + q * 0.18 - 0.02, x + 0.09, y + h + 0.09, z + q * 0.18 + 0.02, c, 0, { emi: on ? 45 : 2 });
          B.box('detail', x + q * 0.18 - 0.02, y + h - 0.09, z - 0.09, x + q * 0.18 + 0.02, y + h + 0.09, z + 0.09, c, 0, { emi: on ? 45 : 2 });
        }
      });
    });
  }

  _busStop(x, z, y) {
    this.piece('metal', 0x3b4450, () => {
      const B = this.batch;
      this.sbox('detail', x - 1.6, y + 2.3, z - 0.75, x + 1.6, y + 2.42, z + 0.45, 0x2f6fb0);
      for (const s of [-1.5, 1.5]) this.sbox('detail', x + s - 0.05, y, z - 0.7, x + s + 0.05, y + 2.3, z - 0.6, 0x3b4450);
      B.box('glass', x - 1.45, y + 0.4, z - 0.68, x + 1.45, y + 2.1, z - 0.64, 0x9fd0e8);
      this.addBox(x - 1.45, y, z - 0.7, x + 1.45, y + 2.1, z - 0.62);
      B.box('detail', x - 1.1, y + 0.42, z - 0.55, x + 1.1, y + 0.5, z - 0.15, 0x9a6232, DET.planks);
    }, { hp: 90 });
  }

  _plaza(cx, cz, y) {
    const B = this.batch;
    // fountain
    this.piece('stone', 0xe6e0d4, () => {
      for (const [r, h0, h1, hex] of [[4.2, 0, 0.75, 0xe0d8c8], [3.8, 0.72, 0.78, 0x3fa9d6], [0.55, 0.7, 2.6, 0xe6e0d4], [1.5, 2.3, 2.55, 0xe0d8c8], [0.3, 2.5, 3.5, 0xe6e0d4]]) {
        const g = new THREE.CylinderGeometry(r, r * (h1 === 2.55 ? 0.5 : 1), h1 - h0, 18);
        g.translate(cx, y + (h0 + h1) / 2, cz);
        B.geo('main', g, hex, hex === 0x3fa9d6 ? DET.flat : DET.stone, hex === 0x3fa9d6 ? 6 : 0);
      }
      this.addBox(cx - 3.6, y, cz - 3.6, cx + 3.6, y + 0.76, cz + 3.6);
      this.addBox(cx - 0.55, y, cz - 0.55, cx + 0.55, y + 3.4, cz + 0.55);
    }, { hp: 700 });
    for (const [a, b] of [[-7, -3], [7, 3], [-7, 3], [7, -3]]) this.bench(cx + a, cz + b, y, false);
    for (const [a, b] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) {
      this.prop('stone', cx + a - 1, y, cz + b - 1, cx + a + 1, y + 0.5, cz + b + 1, 0xd8cdb8, DET.stone, { hp: 160 });
      this.tree(cx + a, cz + b, 0.85, false, y + 0.45);
    }
    // two cafe kiosks with parasols
    for (const s of [-1, 1]) {
      const kx = cx + s * 1;
      const kz = cz + s * 8.4;
      this.piece('furn', 0xe5533d, () => {
        this.addBox(kx - 0.06, y, kz - 0.06, kx + 0.06, y + 2.3, kz + 0.06);
        B.box('detail', kx - 0.04, y, kz - 0.04, kx + 0.04, y + 2.3, kz + 0.04, 0xf4f1ea);
        const g = new THREE.ConeGeometry(1.7, 0.6, 8);
        g.translate(kx, y + 2.45, kz);
        B.geo('detail', g, s > 0 ? 0xe5533d : 0x2f7d4f);
        B.box('detail', kx - 0.6, y + 0.7, kz - 0.6, kx + 0.6, y + 0.76, kz + 0.6, 0xf8f5ee);
      });
    }
    this.lootSpots.push({ x: cx + 5, y, z: cz, indoor: false }, { x: cx - 5, y, z: cz, indoor: false });
    this.chestSpots.push({ x: cx, y: y + 0.76, z: cz + 2, ry: 0 });
  }

  _park(cx, cz, y) {
    const rnd = this.rnd;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + rnd() * 0.4;
      this.tree(cx + Math.cos(a) * (6.5 + rnd() * 1.8), cz + Math.sin(a) * (6.5 + rnd() * 1.8), 0.8 + rnd() * 0.35, rnd() < 0.2, y);
    }
    // playground: slide tower + swings
    this.piece('furn', 0x2f7bd6, () => {
      this.sbox('detail', cx - 1, y, cz - 1, cx + 1, y + 1.5, cz + 1, 0x2f7bd6, DET.planks);
      for (const [a, b] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) this.batch.box('detail', cx + a - 0.06, y + 1.5, cz + b - 0.06, cx + a + 0.06, y + 3, cz + b + 0.06, 0xe5b52f);
      this.batch.box('detail', cx - 1.1, y + 3, cz - 1.1, cx + 1.1, y + 3.12, cz + 1.1, 0xd94c3a);
      this.batch.quad('detail', [cx + 1, y + 0.1, cz + 0.4], [cx + 1, y + 0.1, cz - 0.4], [cx + 1, y + 1.5, cz - 0.4], [cx + 1, y + 1.5, cz + 0.4], 0xe5b52f);
      for (let k = 0; k < 4; k++) this.sbox('detail', cx - 1.4 - k * 0.4, y, cz - 0.5, cx - 1 - k * 0.4, y + 1.2 - k * 0.3, cz + 0.5, 0xe5b52f);
    }, { hp: 120 });
    this.bench(cx + 4, cz, y, false);
    this.bench(cx - 4.4, cz, y, false);
    this.lootSpots.push({ x: cx, y: y + 1.5, z: cz, indoor: false }, { x: cx + 3, y, z: cz - 3, indoor: false });
  }

  // ---------------- points of interest -----------------
  _buildPoi(p) {
    if (p.n) return this._buildCity(p);
    const rnd = this.rnd;
    const B = this.batch;
    const gy = p.h;
    // houses on a ring, shifted when they would sit on a road or on another building
    const ring = (n, rad, cb, clear = 7) => {
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2 + rnd() * 0.4;
        for (let t = 0; t < 14; t++) {
          const a = a0 + (t % 2 ? 1 : -1) * Math.ceil(t / 2) * 0.17;
          const x = p.x + Math.cos(a) * rad;
          const z = p.z + Math.sin(a) * rad;
          if (terrainHeight(x, z) < 1.4 || this.nearRoad(x, z, clear + 4.5)) continue;
          if (this.buildingRects.some((b) => x > b.x0 - clear && x < b.x1 + clear && z > b.z0 - clear && z < b.z1 + clear)) continue;
          cb(x, z, a, i);
          break;
        }
      }
    };
    const crate = (x, z, y = terrainHeight(x, z)) => this.prop('crate', x - 0.6, y, z - 0.6, x + 0.6, y + 1.2, z + 0.6, 0xb08850, DET.planks);
    switch (p.kind) {
      case 'school': {
        this.building(p.x, p.z - 14, 36, 16, { floors: 2, fh: 4, color: 0xeed9b0, trim: 0xb4552d, doors: ['s', 'n', 'e'], doorW: 2.6, rooms: true, chestChance: 1, shop: 8, winChance: 0.95, roofStairs: true });
        this.building(p.x - 27, p.z + 16, 14, 22, { h: 5.2, color: 0xd9835a, det: DET.brick, doors: ['e', 'w'], doorW: 2.6, chestChance: 1 });
        const flat = (x0, z0, x1, z1, hex, det, y) => B.quad('main', [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], hex, det);
        flat(p.x - 8, p.z + 4, p.x + 24, p.z + 32, 0xc4553b, DET.plaster, gy + 0.05);
        for (const [a, b, c, d] of [[-7, 5, 23, 5.15], [-7, 30.85, 23, 31], [-7, 5, -6.85, 31], [22.85, 5, 23, 31], [-7, 17.9, 23, 18.05]]) flat(p.x + a, p.z + b, p.x + c, p.z + d, 0xf8fafc, DET.flat, gy + 0.065);
        for (const zz of [p.z + 5.3, p.z + 30.7]) {
          this.piece('metal', 0xf8fafc, () => {
            this.sbox('detail', p.x + 6, gy, zz - 0.07, p.x + 6.14, gy + 2.3, zz + 0.07, 0xf8fafc);
            this.sbox('detail', p.x + 10, gy, zz - 0.07, p.x + 10.14, gy + 2.3, zz + 0.07, 0xf8fafc);
            this.sbox('detail', p.x + 6, gy + 2.2, zz - 0.07, p.x + 10.14, gy + 2.34, zz + 0.07, 0xf8fafc);
          }, { hp: 90 });
        }
        // school bus + staff cars
        this.car(p.x + 27, p.z + 12, 0, 'van', 0xf5b700, gy);
        for (const k of [0, 1, 2]) this.car(p.x + 27, p.z + 19 + k * 3.4, Math.PI / 2, null, null, gy);
        ring(p.houses, p.r * 0.86, (x, z) => this.building(x, z, 9 + rnd() * 2, 8 + rnd() * 2, { doors: [rnd() < 0.5 ? 's' : 'n', 'e'], pitched: rnd() < 0.6 }));
        this.lootSpots.push({ x: p.x + 8, y: gy, z: p.z + 18, indoor: false });
        for (let i = 0; i < 6; i++) this.tree(p.x - 14 + i * 7, p.z - 2.6, 0.75, false);
        break;
      }
      case 'castle': {
        const R = 22;
        const sh = 0xd9d0bd;
        const seg = (x0, z0, x1, z1, y0, y1) => {
          const ax = x1 - x0 > z1 - z0;
          const L = ax ? x1 - x0 : z1 - z0;
          const k = Math.max(1, Math.round(L / 5));
          for (let i = 0; i < k; i++) {
            const a = (L * i) / k;
            const b = (L * (i + 1)) / k;
            if (ax) this.prop('stone', x0 + a, y0, z0, x0 + b, y1, z1, sh, DET.stone, { layer: 'main', ao: 0.2 });
            else this.prop('stone', x0, y0, z0 + a, x1, y1, z0 + b, sh, DET.stone, { layer: 'main', ao: 0.2 });
          }
        };
        seg(p.x - R, p.z - R, p.x + R, p.z - R + 1.6, gy - 2, gy + 7);
        seg(p.x - R, p.z - R + 1.6, p.x - R + 1.6, p.z + R - 1.6, gy - 2, gy + 7);
        seg(p.x + R - 1.6, p.z - R + 1.6, p.x + R, p.z + R - 1.6, gy - 2, gy + 7);
        seg(p.x - R, p.z + R - 1.6, p.x - 3, p.z + R, gy - 2, gy + 7);
        seg(p.x + 3, p.z + R - 1.6, p.x + R, p.z + R, gy - 2, gy + 7);
        seg(p.x - 3, p.z + R - 1.6, p.x + 3, p.z + R, gy + 4, gy + 7);
        for (const [tx, tz] of [[-R, -R], [R, -R], [-R, R], [R, R]]) {
          for (const [a, b] of [[-2, 4], [4, 8], [8, 11]]) this.prop('stone', p.x + tx - 3, gy + a, p.z + tz - 3, p.x + tx + 3, gy + b, p.z + tz + 3, 0xcfc5b0, DET.stone, { layer: 'main', hp: 600 });
        }
        this.building(p.x, p.z - 4, 15, 13, { floors: 2, fh: 4.4, color: 0xbfb49c, det: DET.stone, doors: ['s'], doorW: 2.4, chestChance: 1, roofColor: 0x8d8a84, trim: 0xa79c86, roofStairs: true });
        for (let i = -R; i < R; i += 3) {
          B.box('detail', p.x + i, gy + 7, p.z - R, p.x + i + 1.4, gy + 8.1, p.z - R + 0.7, sh, DET.stone);
          B.box('detail', p.x - R, gy + 7, p.z + i, p.x - R + 0.7, gy + 8.1, p.z + i + 1.4, sh, DET.stone);
          B.box('detail', p.x + R - 0.7, gy + 7, p.z + i, p.x + R, gy + 8.1, p.z + i + 1.4, sh, DET.stone);
        }
        ring(p.houses, p.r * 0.95, (x, z) => this.building(x, z, 8, 8, { pitched: true, doors: ['s', 'w'], color: 0xd6c3a5, det: DET.stone }));
        for (let i = 0; i < 5; i++) this.lootSpots.push({ x: p.x + (rnd() - 0.5) * 30, y: gy, z: p.z + 6 + rnd() * 10, indoor: false });
        for (let i = 0; i < 5; i++) crate(p.x - 14 + rnd() * 28, p.z + 8 + rnd() * 8, gy);
        break;
      }
      case 'quarry': {
        for (let i = 0; i < 18; i++) {
          const a = rnd() * Math.PI * 2;
          const d = 10 + rnd() * (p.r - 14);
          const x = p.x + Math.cos(a) * d;
          const z = p.z + Math.sin(a) * d;
          const s = 1.3 + rnd() * 2.6;
          if (this.nearRoad(x, z, s + 5)) continue;
          const y = terrainHeight(x, z);
          this.prop('rock', x - s, y - 1, z - s * 0.8, x + s, y + s * 1.2, z + s * 0.8, 0xcfc6b6, DET.stone, { layer: 'main', ao: 0.25 });
        }
        this.piece('metal', 0xd97706, () => {
          this.sbox('main', p.x - 16, gy + 2.4, p.z - 1, p.x + 16, gy + 2.9, p.z + 1, 0xd97706, DET.metal);
          B.box('detail', p.x - 16, gy + 2.9, p.z - 0.7, p.x + 16, gy + 2.95, p.z + 0.7, 0x23262b);
          for (let i = -16; i <= 16; i += 8) this.sbox('main', p.x + i - 0.2, gy, p.z - 0.2, p.x + i + 0.2, gy + 2.4, p.z + 0.2, 0xb45f06);
        }, { hp: 500 });
        for (const k of [0, 1]) this.car(p.x + 12 - k * 6, p.z + 12, Math.PI / 2, 'van', 0xf2b01e, gy);
        ring(p.houses, p.r * 0.85, (x, z) => this.building(x, z, 10, 8, { doors: ['s', 'e'], color: 0xbac4cf, det: DET.metal, roofColor: 0x64748b }));
        for (let i = 0; i < 6; i++) this.lootSpots.push({ x: p.x + (rnd() - 0.5) * 40, y: gy, z: p.z + (rnd() - 0.5) * 40, indoor: false });
        for (let i = 0; i < 6; i++) crate(p.x + (rnd() - 0.5) * 44, p.z - 6 - rnd() * 14);
        break;
      }
      case 'harbor': {
        const cont = [0xb8322a, 0x2456b8, 0x1f7a45, 0xdd6a1a, 0x0f766e];
        ring(p.houses, p.r * 0.6, (x, z) => this.building(x, z, 10, 9, { doors: ['s', 'n'], pitched: rnd() < 0.4 }));
        this.building(p.x, p.z, 20, 14, { h: 6, color: 0x6b8fa3, det: DET.metal, doors: ['w', 'e'], doorW: 3.6, doorH: 3.4, chestChance: 1, roofColor: 0x475569 });
        const a = Math.atan2(p.z, p.x);
        const dx = Math.cos(a);
        const dz = Math.sin(a);
        for (let i = 0; i < 3; i++) {
          const off = (i - 1) * 16;
          const sx = p.x + dx * (p.r * 0.75) - dz * off;
          const sz = p.z + dz * (p.r * 0.75) + dx * off;
          for (let k = 0; k < 12; k++) {
            const px = sx + dx * k * 4;
            const pz = sz + dz * k * 4;
            const y = Math.max(1.35, terrainHeight(px, pz) + 0.2);
            this.piece('crate', 0x8a6a44, () => {
              this.sbox('main', px - 2.4, y - 0.35, pz - 2.4, px + 2.4, y, pz + 2.4, 0x9a7650, DET.planks);
              B.box('main', px - 0.2, -5, pz - 0.2, px + 0.2, y - 0.35, pz + 0.2, 0x6b5033, DET.planks);
            }, { hp: 200 });
          }
        }
        for (let i = 0; i < 12; i++) {
          const x = p.x + (rnd() - 0.5) * p.r * 1.35;
          const z = p.z + (rnd() - 0.5) * p.r * 1.35;
          const y = terrainHeight(x, z);
          const along = rnd() < 0.5;
          if (y < 1.2 || this.nearRoad(x, z, 8) || this.buildingRects.some((b) => x > b.x0 - 5 && x < b.x1 + 5 && z > b.z0 - 5 && z < b.z1 + 5)) continue;
          const n = rnd() < 0.35 ? 2 : 1;
          for (let k = 0; k < n; k++) {
            const hx = along ? 3 : 1.25;
            const hz = along ? 1.25 : 3;
            this.prop('metal', x - hx, y + k * 2.6 - (k ? 0 : 0.4), z - hz, x + hx, y + (k + 1) * 2.6, z + hz, cont[(i + k) % 5], DET.metal, { layer: 'main', ao: k ? 0 : 0.2 });
          }
          this.lootSpots.push({ x, y: y + 2.6 * n, z, indoor: false });
        }
        this.car(p.x - 14, p.z + 12, 0.4);
        this.car(p.x + 16, p.z - 14, 2.2, 'van');
        break;
      }
      case 'farm': {
        this.building(p.x, p.z, 19, 13, { h: 6, color: 0xb0402f, det: DET.planks, trim: 0xf5f5f4, doors: ['s', 'n'], doorW: 3.4, doorH: 3.4, chestChance: 1, pitched: true, tile: 0x6b6f76, winChance: 0.4 });
        this.building(p.x + 24, p.z - 15, 11, 10, { floors: 2, color: 0xf6e7c8, doors: ['w', 's'], pitched: true, chestChance: 0.8, roofStairs: false });
        for (const k of [0, 1]) {
          const sx = p.x - 16 - k * 6;
          const sz = p.z - 12;
          this.piece('metal', 0xd1d5db, () => {
            const g = new THREE.CylinderGeometry(2.4, 2.4, 10, 16);
            g.translate(sx, gy + 5, sz);
            B.geo('main', g, 0xc4cad1, DET.metal);
            const c = new THREE.ConeGeometry(2.6, 1.6, 16);
            c.translate(sx, gy + 10.8, sz);
            B.geo('main', c, 0x8f979f, DET.metal);
            this.addBox(sx - 2.1, gy, sz - 2.1, sx + 2.1, gy + 10.6, sz + 2.1);
          }, { hp: 600 });
        }
        for (let i = 0; i < 12; i++) {
          const hx = p.x + (rnd() - 0.5) * 60;
          const hz = p.z + 14 + rnd() * 20;
          if (this.nearRoad(hx, hz, 5)) continue;
          const y = terrainHeight(hx, hz);
          this.prop('hedge', hx - 0.9, y, hz - 0.6, hx + 0.9, y + 1.1, hz + 0.6, 0xe2c56b, DET.leaf, { ao: 0.2 });
        }
        this.fence(p.x - 30, p.z + 38, p.x + 30, p.z + 38, 0x8a6a48);
        this.fence(p.x - 30, p.z + 11, p.x - 30, p.z + 38, 0x8a6a48);
        this.car(p.x + 13, p.z + 11, 0.2, 'suv', 0x3f7d3a, gy);
        ring(p.houses - 1, p.r * 0.88, (x, z) => this.building(x, z, 8, 8, { pitched: true, doors: ['s'] }));
        break;
      }
      case 'gas': {
        this.building(p.x - 12, p.z, 12, 10, { doors: ['e', 's'], color: 0xf4f6f8, trim: 0xdc2626, det: DET.plaster, chestChance: 1, shop: 15, awning: 0xdc2626 });
        for (const [ox, oz] of [[0, -6], [12, -6], [0, 6], [12, 6]]) this.prop('metal', p.x + ox - 0.25, gy, p.z + oz - 0.25, p.x + ox + 0.25, gy + 5, p.z + oz + 0.25, 0xf4f6f8, DET.flat, { layer: 'main' });
        this.piece('roof', 0xdc2626, () => {
          this.sbox('main', p.x - 2, gy + 5, p.z - 8, p.x + 14, gy + 5.6, p.z + 8, 0xdc2626, DET.flat);
          B.box('detail', p.x - 1, gy + 4.97, p.z - 0.3, p.x + 13, gy + 5, p.z + 0.3, 0xfffbe8, 0, { emi: 30 });
        });
        B.quad('main', [p.x - 5, gy + 0.05, p.z + 11], [p.x + 17, gy + 0.05, p.z + 11], [p.x + 17, gy + 0.05, p.z - 11], [p.x - 5, gy + 0.05, p.z - 11], 0x55575d, DET.asphalt);
        for (const oz of [-3, 3]) {
          const q = this.piece('car', 0xdc2626, () => {
            this.sbox('main', p.x + 5.2, gy, p.z + oz - 0.45, p.x + 6.8, gy + 1.7, p.z + oz + 0.45, 0xf4f6f8);
            B.box('detail', p.x + 5.4, gy + 1.05, p.z + oz - 0.48, p.x + 6.6, gy + 1.5, p.z + oz + 0.48, 0x1f2937, 0, { emi: 4 });
            B.box('main', p.x + 5.1, gy + 1.7, p.z + oz - 0.5, p.x + 6.9, gy + 2.0, p.z + oz + 0.5, 0xdc2626);
          }, { hp: 150 });
          q.explosive = true;
        }
        this.car(p.x + 6, p.z + 6.2, Math.PI / 2, null, null, gy);
        this.car(p.x + 2, p.z - 5.6, -Math.PI / 2, null, null, gy);
        ring(p.houses, p.r * 0.95, (x, z) => this.building(x, z, 8, 8, { doors: ['n'], pitched: true }));
        this.lootSpots.push({ x: p.x + 6, y: gy + 5.6, z: p.z, indoor: false });
        break;
      }
      case 'lighthouse': {
        for (let i = 0; i < 6; i++) {
          this.piece('stone', i % 2 ? 0xd83a2f : 0xf8fafc, () => {
            const g = new THREE.CylinderGeometry(3.1 - i * 0.18, 3.28 - i * 0.18, 4, 18);
            g.translate(p.x, gy + 2 + i * 4, p.z);
            B.geo('main', g, i % 2 ? 0xd83a2f : 0xf8fafc, DET.plaster);
            const r = 2.6 - i * 0.1;
            this.addBox(p.x - r, gy + i * 4, p.z - r, p.x + r, gy + i * 4 + 4, p.z + r);
          }, { hp: 900 });
        }
        const g = new THREE.CylinderGeometry(1.8, 1.8, 2.2, 12);
        g.translate(p.x, gy + 25.1, p.z);
        B.geo('main', g, 0xfde68a, 0, 40);
        const c = new THREE.ConeGeometry(2.3, 1.6, 12);
        c.translate(p.x, gy + 27, p.z);
        B.geo('main', c, 0xd83a2f);
        ring(p.houses, 16, (x, z) => this.building(x, z, 8, 8, { doors: ['s', 'e'], color: 0xf6e7c8, pitched: true }));
        break;
      }
      case 'garage': {
        this.building(p.x, p.z, 25, 15, { floors: 1, h: 6.2, color: 0x46566b, det: DET.metal, trim: 0xf5c518, doors: ['s', 'n', 'e'], doorW: 4.2, doorH: 3.6, chestChance: 1, roofColor: 0x1e293b, rooms: true, shop: 9 });
        this.building(p.x + 4, p.z + 24, 16, 11, { h: 4.6, color: 0x5b6b80, det: DET.metal, trim: 0xf5c518, doors: ['w', 'n'], doorW: 3 });
        const carCols = [0xe11d48, 0xf5c518, 0x2563eb, 0x16a34a];
        for (let i = 0; i < 4; i++) this.car(p.x - 21 + i * 4.2, p.z + 15, 0, 'sport', carCols[i], gy);
        for (let i = 0; i < 5; i++) {
          this.piece('crate', 0x1b1d21, () => {
            const g = new THREE.CylinderGeometry(0.42, 0.42, 1.0, 12);
            const x = p.x + 15 + (i % 3) * 1.1;
            const z = p.z + 9 + Math.floor(i / 3) * 1.1;
            g.translate(x, gy + 0.5, z);
            B.geo('detail', g, 0x1b1d21, DET.metal);
            this.addBox(x - 0.36, gy, z - 0.36, x + 0.36, gy + 1.0, z + 0.36);
          });
        }
        break;
      }
      default: {
        // garden suburb: houses along the lane, each with fence, hedge, driveway and a car
        ring(p.houses, p.r * 0.58, (x, z, a) => this._villa(x, z, a), 9);
        ring(5, p.r * 0.98, (x, z, a) => this._villa(x, z, a), 9);
        this._parkAt(p.x, p.z);
      }
    }
  }

  _parkAt(x, z) {
    if (this.nearRoad(x, z, 6)) return;
    const y = terrainHeight(x, z);
    this.lootSpots.push({ x, y, z, indoor: false });
    for (let i = 0; i < 5; i++) this.tree(x + Math.cos(i * 1.26) * 6, z + Math.sin(i * 1.26) * 6, 0.9, false);
  }

  _villa(x, z, a) {
    const rnd = this.rnd;
    const side = Math.abs(Math.cos(a)) > Math.abs(Math.sin(a)) ? (Math.cos(a) > 0 ? 'w' : 'e') : Math.sin(a) > 0 ? 'n' : 's';
    const w = 9 + rnd() * 2;
    const d = 8.5 + rnd() * 1.5;
    const two = rnd() < 0.45;
    this.building(x, z, two ? Math.max(w, 11) : w, two ? Math.max(d, 10) : d, { doors: [side, rnd() < 0.5 ? 'e' : 's'], pitched: true, floors: two ? 2 : 1, fh: 3.3, roofStairs: false, tile: [0xb5563a, 0x9c4a35, 0x5f6b77, 0x7a4a3a][Math.floor(rnd() * 4)], chestChance: 0.6 });
    const f = side === 's' ? 1 : side === 'n' ? -1 : 0;
    if (f && !this.nearRoad(x, z + f * 9, 5)) {
      this.fence(x - 7, z + f * 8.6, x - 1.5, z + f * 8.6);
      this.fence(x + 1.5, z + f * 8.6, x + 7, z + f * 8.6);
    }
    const hx = x + (rnd() < 0.5 ? -1 : 1) * 7.4;
    const y = terrainHeight(hx, z);
    if (!this.nearRoad(hx, z, 6)) this.prop('hedge', hx - 0.4, y - 0.3, z - 3.5, hx + 0.4, y + 1.2, z + 3.5, 0x3f7d2c, DET.leaf, { ao: 0.3 });
    if (rnd() < 0.6) {
      const cx = x - (hx - x) * 1.02;
      if (Math.abs(terrainHeight(cx, z + 2) - terrainHeight(cx, z - 2)) < 0.4 && !this.boxesNear(cx, z, 3).some((b) => b.tag !== 'tree' && b.minX < cx + 2 && b.maxX > cx - 2 && b.minZ < z + 3 && b.maxZ > z - 3)) this.car(cx, z, rnd() < 0.5 ? 0 : Math.PI);
    }
  }

  _buildScatterHouses() {
    let placed = 0;
    for (let tries = 0; tries < 240 && placed < 24; tries++) {
      const x = (this.rnd() - 0.5) * 900;
      const z = (this.rnd() - 0.5) * 900;
      if (terrainHeight(x, z) < 2.5) continue;
      if (POI_TARGET.some((p) => Math.hypot(x - p.x, z - p.z) < Math.max(p.r, p.half * 1.4) + 30)) continue;
      const slope = Math.abs(terrainHeight(x + 5, z) - terrainHeight(x - 5, z)) + Math.abs(terrainHeight(x, z + 5) - terrainHeight(x, z - 5));
      if (slope > 3.4 || this.nearRoad(x, z, 12)) continue;
      const two = this.rnd() < 0.3;
      this.building(x, z, two ? 11 : 8 + this.rnd() * 2, two ? 10 : 7.5 + this.rnd() * 2, { doors: ['s', 'n'], pitched: this.rnd() < 0.75, floors: two ? 2 : 1, roofStairs: false, chestChance: 0.6 });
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
      const v1 = 1 - Math.floor(s.idx / 2) / 8;
      const v0 = v1 - 1 / 8;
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
    const nTrees = 820;
    let nt = 0;
    const far = (x, z, k) => POI_TARGET.every((pp) => (pp.n ? Math.max(Math.abs(x - pp.x), Math.abs(z - pp.z)) > pp.half + 4 : Math.hypot(x - pp.x, z - pp.z) > pp.r * k));
    const roadCells = new Set();
    for (const r of this.roads) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) roadCells.add(`${Math.floor(r.x / 5) + i},${Math.floor(r.z / 5) + j}`);
    const onRoad = (x, z) => roadCells.has(`${Math.floor(x / 5)},${Math.floor(z / 5)}`);
    for (let tries = 0; tries < nTrees * 5 && nt < nTrees; tries++) {
      const x = (this.rnd() - 0.5) * 1060;
      const z = (this.rnd() - 0.5) * 1060;
      const h = terrainHeight(x, z);
      if (h < 2.6 || h > 52) continue;
      const dens = 0.5 + 0.5 * Math.sin(x * 0.011 + 1) * Math.cos(z * 0.012 - 0.5);
      if (this.rnd() > dens * 0.9 + 0.08) continue;
      if (!far(x, z, 0.98) || onRoad(x, z)) continue;
      if (this.boxesNear(x, z, 3).some((b) => x > b.minX - 3 && x < b.maxX + 3 && z > b.minZ - 3 && z < b.maxZ + 3)) continue;
      this.tree(x, z, 0.8 + this.rnd() * 0.65, h > 22 || this.rnd() < 0.3, h);
      nt++;
    }
    this._instanceTrees(q);

    const m = new THREE.Matrix4();
    const qn = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const col = new THREE.Color();
    // rocks
    const nRocks = 190;
    const rockGeo = new THREE.DodecahedronGeometry(1, 1);
    const rockMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, nRocks);
    let nr = 0;
    for (let tries = 0; tries < nRocks * 5 && nr < nRocks; tries++) {
      const x = (this.rnd() - 0.5) * 1080;
      const z = (this.rnd() - 0.5) * 1080;
      const h = terrainHeight(x, z);
      if (h < 1.2 || !far(x, z, 0.9) || onRoad(x, z) || onRoad(x + 2, z + 2)) continue;
      const sc = 0.7 + this.rnd() * 2;
      p.set(x, h + sc * 0.25, z);
      qn.setFromEuler(new THREE.Euler(this.rnd(), this.rnd() * 6, this.rnd()));
      s.set(sc * 1.3, sc * 0.8, sc);
      m.compose(p, qn, s);
      rocks.setMatrixAt(nr, m);
      col.setHSL(0.1, 0.05 + this.rnd() * 0.05, 0.48 + this.rnd() * 0.14);
      rocks.setColorAt(nr, col);
      const pc = this.piece('rock', 0x8b8a85, () => this.addBox(x - sc * 0.9, h - 1, z - sc * 0.8, x + sc * 0.9, h + sc * 0.95, z + sc * 0.8, 'rock'));
      pc.rockIndex = nr++;
    }
    rocks.count = nr;
    rocks.castShadow = q === 'high' && !this.isMobile;
    rocks.receiveShadow = true;
    rocks.computeBoundingSphere();
    this.rocks = rocks;
    this.group.add(rocks);

    const nBush = 360;
    const bushes = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: false }), nBush);
    let nb = 0;
    for (let tries = 0; tries < nBush * 3 && nb < nBush; tries++) {
      const x = (this.rnd() - 0.5) * 1060;
      const z = (this.rnd() - 0.5) * 1060;
      const h = terrainHeight(x, z);
      const sc = 0.7 + this.rnd() * 0.7;
      const hue = this.rnd();
      if (h < 2 || !far(x, z, 0.6) || onRoad(x, z)) continue;
      p.set(x, h + sc * 0.35, z);
      qn.setFromAxisAngle(UP, hue * 6);
      s.set(sc * 1.4, sc * 0.9, sc * 1.3);
      m.compose(p, qn, s);
      bushes.setMatrixAt(nb, m);
      col.setHSL(0.25 + hue * 0.07, 0.46, 0.3 + hue * 0.08);
      bushes.setColorAt(nb++, col);
    }
    bushes.count = nb;
    bushes.receiveShadow = true;
    bushes.computeBoundingSphere();
    this.bushes = bushes;
    this.group.add(bushes);

    for (let i = 0; i < 70; i++) {
      const x = (this.rnd() - 0.5) * 900;
      const z = (this.rnd() - 0.5) * 900;
      if (terrainHeight(x, z) < 2) continue;
      this.lootSpots.push({ x, y: terrainHeight(x, z), z, indoor: false });
    }
  }

  _instanceTrees(q) {
    // merged trunk + crown with baked vertex shading, instanced per 170 m region with a cheap far version
    const paint = (g, fn, centre = null) => {
      const n = g.index ? g.toNonIndexed() : g;
      n.computeVertexNormals();
      if (centre) {
        // leafy crowns: blend facet normals with a sphere so they read as soft volumes
        const q = n.attributes.position;
        const w = n.attributes.normal;
        const v = new THREE.Vector3();
        const f = new THREE.Vector3();
        for (let i = 0; i < q.count; i++) {
          v.set(q.getX(i) - centre[0], q.getY(i) - centre[1], q.getZ(i) - centre[2]).normalize();
          f.fromBufferAttribute(w, i);
          v.multiplyScalar(0.72).addScaledVector(f, 0.28).normalize();
          w.setXYZ(i, v.x, v.y, v.z);
        }
      }
      const p = n.attributes.position;
      const c = new Float32Array(p.count * 3);
      const col = new THREE.Color();
      for (let i = 0; i < p.count; i++) {
        fn(col, p.getX(i), p.getY(i), p.getZ(i));
        c[i * 3] = col.r;
        c[i * 3 + 1] = col.g;
        c[i * 3 + 2] = col.b;
      }
      n.setAttribute('color', new THREE.BufferAttribute(c, 3));
      n.deleteAttribute('uv');
      return n;
    };
    const join = (list) => {
      const total = list.reduce((a, g) => a + g.attributes.position.count, 0);
      const out = new THREE.BufferGeometry();
      for (const name of ['position', 'normal', 'color']) {
        const arr = new Float32Array(total * 3);
        let o = 0;
        for (const g of list) {
          arr.set(g.attributes[name].array, o);
          o += g.attributes[name].array.length;
        }
        out.setAttribute(name, new THREE.BufferAttribute(arr, 3));
      }
      return out;
    };
    const trunk = (seg) => {
      const g = new THREE.CylinderGeometry(0.2, 0.36, 3.4, seg, 1, true);
      g.translate(0, 1.7, 0);
      return paint(g, (c, x, y) => c.setRGB(0.16 + y * 0.02, 0.085 + y * 0.012, 0.045 + y * 0.006));
    };
    const blob = (r, x, y, z, detail, sy = 0.86) => {
      const g = new THREE.IcosahedronGeometry(r, detail);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const a = p.getX(i);
        const b = p.getY(i);
        const c = p.getZ(i);
        const k = 1 + 0.13 * Math.sin(a * 3.1 + b * 2.3) * Math.cos(c * 2.7 - b * 1.9);
        p.setXYZ(i, a * k + x, b * k * sy + y, c * k + z);
      }
      return paint(g, (c, _x, py) => {
        const t = Math.max(0, Math.min(1, (py - (y - r)) / (r * 2)));
        c.setRGB(0.05 + t * 0.17, 0.14 + t * 0.29, 0.02 + t * 0.045);
      }, [x, y - r * 0.2, z]);
    };
    const cone = (r, h, y, seg) => {
      const g = new THREE.ConeGeometry(r, h, seg, seg>7?3:1, false);
      const p=g.attributes.position;
      for(let i=0;i<p.count;i++) {
        const a=p.getX(i), b=p.getY(i), c=p.getZ(i);
        const angle=Math.atan2(a,c);
        const branch=1+.17*Math.sin(angle*5+b)+.08*Math.cos(angle*3);
        p.setXYZ(i,a*branch,b+.11*(a+c),c*branch);
      }
      g.translate(0, y, 0);
      return paint(g, (c, _x, py) => {
        const t = Math.max(0, Math.min(1, (py - (y - h / 2)) / h));
        c.setRGB(0.02 + t * 0.055, 0.075 + t * 0.15, 0.03 + t * 0.05);
      });
    };
    const lowEnd = q === 'potato' || q === 'low';
    const limb = (sign) => {
      const g = new THREE.CylinderGeometry(.098,.19,2.1,6,1,true);
      g.rotateZ(sign*.665).translate(-sign*.58,2.85,sign*.15);
      return paint(g,c=>c.setRGB(.16,.085,.044));
    };
    const G = {
      leafN: lowEnd
        ? join([trunk(6),blob(1.97,0,4.74,0,1),blob(1.33,1.14,3.98,.33,0),blob(1.42,-.9,4,-.79,0)])
        : join([trunk(9),limb(-1),limb(1),blob(1.96,0,5.08,0,2),blob(1.46,1.27,4,.56,1),
          blob(1.46,-1.23,4.26,-.77,1),blob(1.12,-.91,4,1.12,1),blob(1.41,.63,4.56,-1.21,1)]),
      leafF: join([trunk(4),blob(2.35,0,4.5,0,1)]),
      pineN: lowEnd ? join([trunk(5),cone(2.22,4.6,4.19,7),cone(1.46,3.65,6.35,7)])
        : join([trunk(8),cone(2.3,3,3.2,15),cone(2.02,2.8,4.4,14),cone(1.73,2.6,5.52,13),cone(1.22,2.67,6.8,12)]),
      pineF: join([trunk(4),cone(2.1,4.7,4.4,7),cone(1.46,3.5,6.35,6)]),
    };
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: false });
    this.wind = { value: 0 };
    if (!lowEnd) {
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uWind = this.wind;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uWind;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat wk = max(0.0, transformed.y - 2.5) * 0.028; float wp = instanceMatrix[3][0]*0.21 + instanceMatrix[3][2]*0.17; transformed.x += sin(uWind*1.5 + wp + transformed.y*0.6)*wk; transformed.z += cos(uWind*1.2 + wp)*wk*0.7;\n#endif');
      };
      mat.customProgramCacheKey = () => 'roytree-wind';
    }
    this.treeMat = mat;
    const R = 170;
    const regions = new Map();
    for (const t of this.trees) {
      const k = `${Math.floor(t.x / R)},${Math.floor(t.z / R)},${t.pine ? 'p' : 'l'}`;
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
      const pine = list[0].pine;
      const near = new THREE.InstancedMesh(pine ? G.pineN : G.leafN, mat, list.length);
      const farM = new THREE.InstancedMesh(pine ? G.pineF : G.leafF, mat, list.length);
      list.forEach((t, i) => {
        p.set(t.x, t.y, t.z);
        qn.setFromAxisAngle(UP, t.rot);
        s.set(t.sc, t.sc * (0.92 + t.tint * 0.2), t.sc);
        near.setMatrixAt(i, m.compose(p, qn, s));
        // warm/cool variation around white
        col.setRGB(0.85 + t.tint * 0.4, 0.92 + (1 - t.tint) * 0.16, 0.85);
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

  // ---------------- grass tufts around the camera (desktop, medium/high) -----------------
  _buildGrass(q) {
    if (this.isMobile || (q !== 'high' && q !== 'medium')) return;
    const N = q === 'high' ? 4600 : 2200;
    const span = q === 'high' ? 48 : 38;
    const pos = [];
    const nor = [];
    const col = [];
    for (let b = 0; b < 9; b++) {
      const a = b * 2.39 + 0.3;
      const r0 = 0.05 + (b % 4) * 0.055;
      const x = Math.cos(a) * r0;
      const z = Math.sin(a) * r0;
      const px = -Math.sin(a) * 0.017;
      const pz = Math.cos(a) * 0.017;
      const h = 0.16 + ((b * 5) % 4) * 0.05;
      pos.push(x - px, 0, z - pz, x + px, 0, z + pz, x * 1.7, h, z * 1.7);
      nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
      col.push(0.2, 0.4, 0.075, 0.2, 0.4, 0.075, 0.42, 0.62, 0.17);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    // both faces are lit from above (no black blades seen from behind)
    mat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    };
    const im = new THREE.InstancedMesh(g, mat, N);
    im.frustumCulled = false;
    im.receiveShadow = q === 'high';
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const rnd = mulberry32(5);
    this.grass = { im, N, span, ox: new Float32Array(N), oz: new Float32Array(N), sc: new Float32Array(N), rot: new Float32Array(N), cx: 1e9, cz: 1e9, cur: 0 };
    for (let i = 0; i < N; i++) {
      this.grass.ox[i] = rnd() * span;
      this.grass.oz[i] = rnd() * span;
      this.grass.sc[i] = 0.7 + rnd() * 0.9;
      this.grass.rot[i] = rnd() * 6.28;
    }
    this.group.add(im);
  }

  _updateGrass(cam) {
    const G = this.grass;
    if (!G) return;
    const y = terrainHeight(cam.x, cam.z);
    const show = cam.y - y < 22 && !this.grassOff;
    G.im.visible = show;
    if (!show) return;
    if (Math.abs(cam.x - G.cx) + Math.abs(cam.z - G.cz) < 1.2) return;
    G.cx = cam.x;
    G.cz = cam.z;
    const a = G.im.instanceMatrix.array;
    const { span, N } = G;
    const hs = span / 2;
    let n = 0;
    for (let i = 0; i < N; i++) {
      // wrap each tuft into the square around the camera
      let x = G.ox[i] - cam.x + hs;
      x = x - Math.floor(x / span) * span + cam.x - hs;
      let z = G.oz[i] - cam.z + hs;
      z = z - Math.floor(z / span) * span + cam.z - hs;
      const h = terrainHeight(x, z);
      if (h < 2.4 || h > 44 || this._noGrass(x, z)) continue;
      const d = Math.max(Math.abs(x - cam.x), Math.abs(z - cam.z)) / hs;
      const s = G.sc[i] * (d > 0.75 ? (1 - d) * 4 : 1);
      const c = Math.cos(G.rot[i]) * s;
      const w = Math.sin(G.rot[i]) * s;
      const o = n * 16;
      a[o] = c; a[o + 1] = 0; a[o + 2] = -w; a[o + 3] = 0;
      a[o + 4] = 0; a[o + 5] = s; a[o + 6] = 0; a[o + 7] = 0;
      a[o + 8] = w; a[o + 9] = 0; a[o + 10] = c; a[o + 11] = 0;
      a[o + 12] = x; a[o + 13] = h - 0.03; a[o + 14] = z; a[o + 15] = 1;
      n++;
    }
    G.im.count = n;
    G.im.instanceMatrix.needsUpdate = true;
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
      for (const p of POI_TARGET) if (p.kind === 'quarry' || p.kind === 'gas') fill(p.x - 18, p.z - 18, p.x + 18, p.z + 18);
      const sc = POI_TARGET.find((p) => p.kind === 'school');
      fill(sc.x - 8, sc.z + 4, sc.x + 24, sc.z + 32);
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

  // Distance culling per chunk; `view` = fog distance
  cull(cam, view, detailDist) {
    this.batch.cull(cam.x, cam.y, cam.z, view, detailDist);
    const nearD = this.quality === 'high' ? 190 : this.quality === 'medium' ? 130 : 70;
    for (const t of this.treeRegions) {
      const d = Math.hypot(t.c.x - cam.x, t.c.z - cam.z) - t.r;
      t.near.visible = d < nearD * 0.35;
      t.far.visible = !t.near.visible && d < view;
    }
    for (const m of this.terrainTiles) {
      const s = m.geometry.boundingSphere;
      m.visible = Math.hypot(s.center.x - cam.x, s.center.z - cam.z) - s.radius < view * 1.15;
    }
    this.bushes.visible = cam.y < 140;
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
      if (o.geometry) o.geometry.dispose();
      if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
    });
    this.grassTex?.dispose();
    this.signTex?.dispose();
    this.depthTex?.dispose();
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const ZERO_M = new THREE.Matrix4().makeScale(0, 0, 0);

export { POI_TARGET as ROYALE_POI_LIST };
