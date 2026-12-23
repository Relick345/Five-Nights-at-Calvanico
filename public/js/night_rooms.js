// ============================================================================
// FIVE NIGHTS — turns a map (night_maps.js) into furnished rooms. Pure data, no
// drawing: every player computes the same layout from the same night, and the
// tests can check it without a browser. night_world.js draws the result.
//   props    Blender parts      boxes/cyls  things built on the spot
//   furniture  what stops people and thrown things (kind, x, z, hx, hz, h)
// ============================================================================
import { PROP_DIMS } from './props_dims.js';
import { NIGHT_ROOMS, NIGHT_PLACES } from './night_maps.js';

const TILE = 4;
const ROT = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 };
const OUT = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] };

function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// how a room looks: floor [surface, colour, second colour of a check, size],
// wall below / above, ceiling [surface, colour], height, lamp, footsteps
// ---------------------------------------------------------------------------
const L = (floor, step, low, up, trim, ceil, lamp, H = 3.8) => ({ floor, step, low, up, trim, ceil, lamp, H });
export const LOOKS = {
  // school
  office: L(['paint', 0x5b6470, 0x525a66, 1], 'linoleum', ['paint', 0x3d5a6c, 1.2], ['plaster', 0xb9bdb4], 0x2a2f35, ['plaster', 0x9a9c96], 'neon'),
  classroom: L(['paint', 0x9a8f74, 0x8d8268, 1], 'linoleum', ['paint', 0x5f7f6a, 1.35], ['plaster', 0xd6cfb4], 0x4a3a28, ['plaster', 0xb8b4a6], 'neon'),
  lab: L(['ceramic', 0xb4bcbc], 'epoxy', ['ceramic', 0xc4d0ce, 1.6], ['plaster', 0xb8c6c4], 0x47545a, ['plaster', 0xaab0ae], 'neon'),
  hall_school: L(['paint', 0x8a9086, 0x6d7a70, 1], 'tile', ['paint', 0x3f6a7d, 1.35], ['plaster', 0xcfcab2], 0x22343d, ['plaster', 0xa8a698], 'neon'),
  library: L(['parquet', 0x7a5434], 'parquet', ['wood', 0x6b4428, 1.1], ['plaster', 0xb9a888], 0x3d2616, ['plaster', 0x9c9484], 'pendant'),
  music: L(['parquet', 0x8a6440], 'parquet', ['fabric', 0x6a4040, 2.2], ['plaster', 0xb8a890], 0x3a241a, ['plaster', 0x8f887c], 'pendant'),
  principal: L(['fabric', 0x3c4a3a], 'parquet', ['wood', 0x5a3a22, 1.3], ['plaster', 0xa8b090], 0x33200f, ['plaster', 0xa09a88], 'pendant'),
  // pizzeria
  dining: L(['ceramic', 0xd0c8b8, 0x7c2622, 0.8], 'kitchen_tile', ['wood', 0x6e2c22, 1.15], ['paint', 0xc2a05a], 0x3a1a12, ['paint', 0x4a2a2e], 'pendant', 5.2),
  sound: L(['fabric', 0x2c2632], 'parquet', ['fabric', 0x4a3a56, 2.4], ['paint', 0x3a3040], 0x1d1822, ['paint', 0x2a2430], 'bulb'),
  bathroom: L(['ceramic', 0xa8b4b8, 0x6f7f86, 0.5], 'pastry_tile', ['ceramic', 0xbcd0d0, 2.1], ['plaster', 0xb0b8b4], 0x5a686c, ['plaster', 0x9aa2a0], 'neon'),
  hall_pizza: L(['ceramic', 0xb8ae9c, 0x33302e, 0.8], 'tile', ['wood', 0x7a3426, 1.15], ['paint', 0xb38a48], 0x38190f, ['paint', 0x4a3230], 'bulb'),
  kitchen: L(['ceramic', 0xb09a86], 'kitchen_tile', ['ceramic', 0xd2d4ce, 2.2], ['plaster', 0xbab4a4], 0x5c5a56, ['plaster', 0xa6a298], 'neon'),
  arcade: L(['fabric', 0x26204a, 0x34205a, 2], 'parquet', ['paint', 0x2a2450, 1.2], ['paint', 0x46306a], 0x17122c, ['paint', 0x1c1830], 'bulb'),
  parts: L(['concrete', 0x6a6460], 'epoxy', ['concrete', 0x5a504c, 1.4], ['brick', 0x7a4a3c], 0x2a2422, ['concrete', 0x4c4644], 'bulb'),
  changing: L(['ceramic', 0x9aa6a4], 'epoxy', ['ceramic', 0xa8c0bc, 1.8], ['plaster', 0xb6beb4], 0x4a585a, ['plaster', 0x9aa09a], 'neon'),
  storage: L(['concrete', 0x77736c], 'epoxy', ['concrete', 0x6c6a66, 1.2], ['brick', 0x86604e], 0x37322e, ['concrete', 0x5c5854], 'industrial'),
  // hospital
  waiting: L(['ceramic', 0xb2bcb4, 0x8ea39a, 1], 'linoleum', ['paint', 0x5f8f84, 1.3], ['plaster', 0xc6d0c4], 0x33564e, ['plaster', 0xaab2aa], 'neon'),
  surgery: L(['ceramic', 0x9cb4ae], 'pastry_tile', ['ceramic', 0x8fc0b2, 2.4], ['plaster', 0xb4c8c0], 0x4a6a62, ['plaster', 0xa6b0ac], 'neon'),
  morgue: L(['ceramic', 0x8c9698], 'pastry_tile', ['ceramic', 0x9eb0b4, 3.8], ['plaster', 0x98a4a6], 0x3c484c, ['concrete', 0x7a8284], 'neon'),
  ward: L(['paint', 0x9cac9e, 0x90a294, 1], 'linoleum', ['paint', 0x6fa08e, 1.3], ['plaster', 0xccd2c0], 0x3a6256, ['plaster', 0xacb2a6], 'neon'),
  hall_hospital: L(['paint', 0xa2aca2, 0x8c9a90, 1], 'linoleum', ['paint', 0x4f8074, 1.3], ['plaster', 0xbecabc], 0x2b4a43, ['plaster', 0xa2aaa0], 'neon'),
  chapel: L(['paving', 0x9a9082], 'marble', ['wood', 0x4a2f1c, 1.2], ['plaster', 0xb0a48c], 0x2e1c10, ['wood', 0x4a3524], 'chandelier', 6),
  pharmacy: L(['ceramic', 0xb8c0bc], 'epoxy', ['paint', 0x7aa696, 1.2], ['plaster', 0xc6cec4], 0x3f5f55, ['plaster', 0xaab0aa], 'neon'),
  // theatre
  foyer: L(['ceramic', 0xb8a888, 0x4a2a2a, 1], 'marble', ['wood', 0x5a2a1c, 1.3], ['paint', 0x8c3038], 0xb08a3a, ['plaster', 0xb8a27a], 'chandelier', 5),
  costumes: L(['parquet', 0x6e4c30], 'parquet', ['wood', 0x553422, 1.1], ['paint', 0x7a5a6a], 0x2e1b12, ['plaster', 0x8c8478], 'pendant'),
  auditorium: L(['fabric', 0x5a1a22], 'parquet', ['wood', 0x4a2216, 1.5], ['fabric', 0x6a2430], 0xa88238, ['plaster', 0x7a5f48], 'chandelier', 7.5),
  backstage: L(['planks', 0x5c4430], 'parquet', ['brick', 0x3a2c2a, 2.6], ['brick', 0x2e2422], 0x1a1412, ['paint', 0x1c1818], 'spot', 7.5),
  dressing: L(['parquet', 0x7a5638], 'parquet', ['paint', 0x7a4458, 1.2], ['paint', 0xb08a92], 0x3a2028, ['plaster', 0xa09088], 'bulb'),
  vault: L(['ceramic', 0x6c6a72], 'metal', ['metal', 0x50545c, 3.8], ['metal', 0x50545c], 0x2a2c32, ['metal', 0x3c4048], 'bulb'),
  hall_theatre: L(['fabric', 0x6a2028], 'parquet', ['wood', 0x4e2618, 1.25], ['paint', 0x7a3236], 0xa07c36, ['plaster', 0x9a8262], 'pendant'),
  // power station
  hall_plant: L(['metal', 0x6e6a60], 'metal', ['concrete', 0x8a7a4a, 1.1], ['concrete', 0x6f6d68], 0x2f2c26, ['concrete', 0x4a4844], 'industrial'),
  canteen: L(['ceramic', 0xa09a84, 0x8a846e, 1], 'linoleum', ['paint', 0x8a7a3c, 1.3], ['plaster', 0xb0aa92], 0x3c3620, ['plaster', 0x8e8a7c], 'neon'),
  panels: L(['metal', 0x5c6066], 'metal', ['metal', 0x5a6470, 1.2], ['concrete', 0x7a7c7c], 0x2c3036, ['concrete', 0x4c4e50], 'industrial'),
  turbines: L(['concrete', 0x7a766c], 'epoxy', ['paint', 0x4a6a5a, 2], ['concrete', 0x8a8478], 0x2c3a32, ['metal', 0x4a4c4a], 'industrial', 8),
  workshop: L(['concrete', 0x6c6860], 'epoxy', ['paint', 0x5c6a78, 1.3], ['brick', 0x7c5644], 0x2f3338, ['concrete', 0x55524e], 'industrial'),
  boilers: L(['concrete', 0x5a4e46], 'metal', ['brick', 0x6a3a2a, 3.8], ['brick', 0x6a3a2a], 0x2a1c16, ['metal', 0x3c3430], 'industrial', 5.5),
  archive: L(['concrete', 0x7c7a70], 'linoleum', ['paint', 0x6a6a58, 1.2], ['plaster', 0x9a9682], 0x35342a, ['concrete', 0x5c5a50], 'bulb'),
  pumps: L(['metal', 0x4e5a60], 'metal', ['ceramic', 0x5a7a86, 1.6], ['concrete', 0x66706e], 0x26343a, ['concrete', 0x464e4e], 'industrial'),
  control: L(['paint', 0x4c545c, 0x444c54, 1], 'linoleum', ['paint', 0x3a4650, 1.2], ['metal', 0x6a727a], 0x20262c, ['metal', 0x4a5058], 'neon'),
  // hotel
  lobby: L(['ceramic', 0xc4b89c, 0x5c4a3c, 1], 'marble', ['wood', 0x6a4226, 1.2], ['paint', 0xb49a6c], 0x9a7a3a, ['plaster', 0xc0b294], 'chandelier', 4.6),
  restaurant: L(['parquet', 0x8a5c38], 'parquet', ['wood', 0x5a3822, 1.2], ['paint', 0x7a8a70], 0x3a2414, ['plaster', 0xb4aa94], 'pendant'),
  pastry: L(['ceramic', 0xd0c0b8, 0xb890a0, 0.6], 'pastry_tile', ['ceramic', 0xe0d2cc, 2], ['paint', 0xc8a0a8], 0x7a5a5e, ['plaster', 0xbcb0a8], 'neon'),
  bedrooms: L(['fabric', 0x4a3a5a], 'parquet', ['wood', 0x6c482c, 1.1], ['paint', 0x9a8a72], 0x3f2a18, ['plaster', 0xb0a490], 'pendant'),
  banquet: L(['parquet', 0x7a4e30], 'parquet', ['wood', 0x5a3420, 1.3], ['paint', 0x8a4a46], 0xa07c3a, ['plaster', 0xb8a684], 'chandelier', 5),
  hall_hotel: L(['fabric', 0x6a2a30, 0x5c242a, 2], 'parquet', ['wood', 0x5e3a22, 1.2], ['paint', 0xa89468], 0x8a6a34, ['plaster', 0xb0a080], 'pendant'),
};

// height and free spots of the tops: things to pick up lie there
const TOPS = {
  desk: [0.77, 'desk', [0.38, 0.12], [0.05, 0.16]],
  school_desk: [0.765, 'desk', [0.02, 0.02]],
  party_table: [0.785, 'tabletop', [-0.8, 0.12], [0.72, -0.1], [0.36, 0.2]],
  dining_table: [0.76, 'tabletop', [-0.45, 0.02], [0.4, 0.08]],
  round_table: [0.775, 'tabletop', [0.3, 0.1]],
  booth: [0.78, 'tabletop', [-0.3, 0], [0.28, 0]],
  counter: [1.07, 'counter', [-0.65, 0.02], [0.08, 0.04], [0.68, 0]],
  workbench: [0.9, 'lab', [-0.42, 0.12], [0.62, 0.18]],
  shelf_metal: [0.76, 'shelf', [-0.05, 0.12]],
  shelf_shop: [0.89, 'shelf', [-0.3, 0.2], [0.3, 0.2]],
  kitchen: [0.91, 'counter', [-0.4, 0.1], [0.4, 0.1]],
  kitchen_half: [0.91, 'counter', [0.22, 0.12]],
  file_cabinet: [1.33, 'cabinet', [0, 0]],
  nightstand: [0.53, 'desk', [0, 0]],
  dresser: [0.87, 'cabinet', [0.2, 0.02]],
  bench: [0.47, 'bench', [-0.35, 0.02]],
  pew: [0.48, 'bench', [0.7, 0]],
  gurney: [0.83, 'lab', [0, 0.35]],
  washer: [0.87, 'cabinet', [0, 0]],
  crate: [1.03, 'shelf', [0, 0]],
  piano: [1.36, 'cabinet', [0.3, -0.15]],
};
// names the rest of the game and the tests already use
const KIND = { school_desk: 'desk_chair', blackboard: 'chalkboard', booth: 'dining_booth', counter: 'restaurant_counter', plant: 'plant', plant_tall: 'plant', file_cabinet: 'cabinet', bench: 'hall_bench', shelf_metal: 'storage_shelf', bookshelf: 'bookshelf', desk: 'teacher_desk' };

const shadeOf = (hex) => (((hex >> 16) & 255) * 0.6 << 16) | (((hex >> 8) & 255) * 0.6 << 8) | ((hex & 255) * 0.6);

class Room {
  constructor(lay, [name, kind, c1, r1, c2, r2, cam]) {
    Object.assign(this, { lay, name, kind, c1, r1, c2, r2, cam: !!cam });
    this.look = LOOKS[kind];
    this.x0 = c1 * TILE + 0.03;
    this.x1 = (c2 + 1) * TILE - 0.03;
    this.z0 = r1 * TILE + 0.03;
    this.z1 = (r2 + 1) * TILE - 0.03;
    this.w = this.x1 - this.x0;
    this.d = this.z1 - this.z0;
    this.cx = (this.x0 + this.x1) / 2;
    this.cz = (this.z0 + this.z1) / 2;
    this.rnd = lay.rnd;
    this.occ = [];
    const { map } = lay;
    // the way in, the fuse boxes and the keys stay free
    this.doors = [];
    const edge = (c, r, side) => {
      const [ox, oz] = OUT[side];
      const ch = map[r - oz]?.[c - ox];
      if (!ch || ch === '#') return;
      const x = (c + 0.5) * TILE - (ox * TILE) / 2;
      const z = (r + 0.5) * TILE - (oz * TILE) / 2;
      this.doors.push([x, z, side]);
      const D = 1.5;
      const W = 1.75;
      this.block(x - (ox ? 0.1 - Math.min(0, ox) * D : W), z - (oz ? 0.1 - Math.min(0, oz) * D : W), x + (ox ? 0.1 + Math.max(0, ox) * D : W), z + (oz ? 0.1 + Math.max(0, oz) * D : W), 99);
    };
    for (let c = c1; c <= c2; c++) {
      edge(c, r1, 'n');
      edge(c, r2, 's');
    }
    for (let r = r1; r <= r2; r++) {
      edge(c1, r, 'w');
      edge(c2, r, 'e');
      for (let c = c1; c <= c2; c++) {
        const x = (c + 0.5) * TILE;
        const z = (r + 0.5) * TILE;
        const ch = map[r][c];
        if ('1234P'.includes(ch)) this.block(x - 0.9, z - 0.9, x + 0.9, z + 0.9, 99);
        if (ch === 'F') {
          const s = fuseSide(map, c, r);
          const [ox, oz] = OUT[s];
          const px = x - ox * 1.3;
          const pz = z - oz * 1.3;
          this.block(px - 0.75, pz - 0.75, px + 0.75, pz + 0.75, 99);
        }
      }
    }
    if (c1 <= 2 && r1 <= 1) {
      // control desk and charger of the guards
      this.block(9.4, 4, 12, 7.4, 99);
      this.block(5.4, 4, 6.6, 5.6, 99);
    }
  }

  block(x0, z0, x1, z1, h = 1) {
    this.occ.push([x0, z0, x1, z1, h]);
  }

  dims(part, rot = 0, s = 1) {
    const d = PROP_DIMS[part] || EXTRA[part];
    const S = Array.isArray(s) ? s : [s, s, s];
    const w = (d[3] - d[0]) * S[0];
    const e = (d[5] - d[2]) * S[2];
    return Math.abs(Math.sin(rot)) > 0.7 ? [e, w, d[4] * S[1]] : [w, e, d[4] * S[1]];
  }

  free(x0, z0, x1, z1, gap = 0.04) {
    if (x0 < this.x0 - 0.02 || z0 < this.z0 - 0.02 || x1 > this.x1 + 0.02 || z1 > this.z1 + 0.02) return false;
    for (const o of this.occ) if (x0 - gap < o[2] && x1 + gap > o[0] && z0 - gap < o[3] && z1 + gap > o[1]) return false;
    return true;
  }

  /** centre position; null when it does not fit. front = free space kept before it */
  at(part, x, z, rot = 0, o = {}) {
    const [w, d, h] = this.dims(part, rot, o.scale);
    if (!o.force && !this.free(x - w / 2, z - d / 2, x + w / 2, z + d / 2, o.gap)) return null;
    this.block(x - w / 2, z - d / 2, x + w / 2, z + d / 2, h + (o.up || 0));
    if (o.front) {
      const fx = Math.sin(rot);
      const fz = Math.cos(rot);
      const px = x + fx * (w / 2 + o.front / 2);
      const pz = z + fz * (d / 2 + o.front / 2);
      const a = Math.abs(fx) > 0.7 ? o.front / 2 : w / 2;
      const b = Math.abs(fx) > 0.7 ? d / 2 : o.front / 2;
      this.occ.push([px - a, pz - b, px + a, pz + b, 0]);
    }
    if (PROP_DIMS[part]) this.put(part, x, o.up || 0, z, rot, o);
    if (o.solid !== false && !(o.up > 1.2)) this.lay.solid(KIND[part] || part, x, z, w, d, h, rot, this.name);
    const T = TOPS[part];
    if (T && o.tops !== false) for (const [lx, lz] of T.slice(2)) this.top(x, z, rot, lx, lz, T[0], T[1]);
    return { x, z, w, d, h, rot, side: o.side, part };
  }

  top(x, z, rot, lx, lz, y, kind) {
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    this.lay.slots.push({ x: x + lx * c + lz * s, y, z: z - lx * s + lz * c, ry: rot, kind, zone: this.name, used: false });
  }

  /** only drawn; x,z = middle of the piece */
  put(part, x, y, z, rot = 0, o = {}) {
    const D = PROP_DIMS[part];
    const S = Array.isArray(o.scale) ? o.scale : [o.scale || 1, o.scale || 1, o.scale || 1];
    const ox = ((D[0] + D[3]) / 2) * S[0];
    const oz = ((D[2] + D[5]) / 2) * S[2];
    this.lay.props.push({ part, x: x - (ox * Math.cos(rot) + oz * Math.sin(rot)), y, z: z - (-ox * Math.sin(rot) + oz * Math.cos(rot)), rot, s: o.scale || 1, colors: o.colors || null });
  }

  on(part, x, y, z, rot = 0, o) {
    this.put(part, x, y, z, rot, o);
  }

  box(x0, y0, z0, x1, y1, z1, hex, det = 'flat', o = {}) {
    this.lay.boxes.push([Math.min(x0, x1), y0, Math.min(z0, z1), Math.max(x0, x1), y1, Math.max(z0, z1), hex, det, o.emi || 0, o.met || 0]);
  }

  /** axis: 'y' up, 'x' or 'z' lying down; y = middle */
  cyl(x, y, z, r0, r1, len, hex, o = {}) {
    this.lay.cyls.push([x, y, z, r0, r1, len, hex, o.axis || 'y', o.det || 'flat', o.emi || 0, o.met || 0]);
  }

  rug(x, z, w, d, hex, edge = 0xb08a4a) {
    this.box(x - w / 2, 0, z - d / 2, x + w / 2, 0.012, z + d / 2, edge, 'fabric');
    this.box(x - w / 2 + 0.12, 0, z - d / 2 + 0.12, x + w / 2 - 0.12, 0.016, z + d / 2 - 0.12, hex, 'fabric');
  }

  ax(side) {
    return side === 'n' || side === 's';
  }

  len(side) {
    return this.ax(side) ? this.w : this.d;
  }

  /** point at distance `out` from a wall, `a` along it (world coordinate) */
  pt(side, a, out) {
    if (side === 'n') return [a, this.z0 + out];
    if (side === 's') return [a, this.z1 - out];
    if (side === 'w') return [this.x0 + out, a];
    return [this.x1 - out, a];
  }

  /** a piece with its back to a wall. pos 0..1 = where along the wall */
  wall(part, o = {}) {
    const sides = o.sides || this.mix(['n', 'w', 'e', 's']);
    for (const side of sides) {
      const rot = ROT[side];
      const [w, d] = this.dims(part, rot, o.scale);
      const ax = this.ax(side);
      const half = (ax ? w : d) / 2;
      const lo = (ax ? this.x0 : this.z0) + half;
      const hi = (ax ? this.x1 : this.z1) - half;
      if (hi < lo) continue;
      const start = o.pos ?? this.rnd();
      const n = Math.max(1, Math.ceil((hi - lo) / 0.25));
      for (let k = 0; k <= n * 2; k++) {
        const q = start * n + (k % 2 ? 1 : -1) * Math.ceil(k / 2);
        if (q < -0.001 || q > n + 0.001) continue;
        const [x, z] = this.pt(side, lo + ((hi - lo) * q) / n, (ax ? d : w) / 2 + (o.off || 0));
        if (!this.backed(side, x, z, half)) continue;
        const g = this.at(part, x, z, rot, { front: 0.75, ...o, side });
        if (g) return g;
      }
    }
    return null;
  }

  /** is there really a wall behind it? (corridors open into each other) */
  backed(side, x, z, half) {
    const [ox, oz] = OUT[side];
    const ax = this.ax(side);
    for (const a of [-half, half]) {
      const px = x + (ax ? a : 0);
      const pz = z + (ax ? 0 : a);
      const c = side === 'w' ? this.c1 - 1 : side === 'e' ? this.c2 + 1 : Math.floor(px / TILE);
      const r = side === 'n' ? this.r1 - 1 : side === 's' ? this.r2 + 1 : Math.floor(pz / TILE);
      if (this.lay.map[r]?.[c] !== '#') return false;
    }
    void ox;
    void oz;
    return true;
  }

  /** pieces side by side along one wall: kitchens, shelves, rows of lockers */
  run(parts, o = {}) {
    const need = parts.reduce((s, p) => s + this.dims(p)[0] + 0.01, 0);
    const sides = o.sides || ['n', 'w', 'e', 's'].sort((a, b) => this.len(b) - this.len(a));
    const dep = Math.max(...parts.map((p) => this.dims(p)[1]));
    for (const side of sides) {
      const ax = this.ax(side);
      const A0 = ax ? this.x0 : this.z0;
      const span = this.len(side) - need;
      if (span < 0) continue;
      const n = Math.max(1, Math.floor(span / 0.25));
      const st = o.pos ?? 0.5;
      for (let k = 0; k <= n * 2; k++) {
        const q = Math.round(st * n) + (k % 2 ? 1 : -1) * Math.ceil(k / 2);
        if (q < 0 || q > n) continue;
        const s = A0 + (span * q) / n;
        const mid = this.pt(side, s + need / 2, dep / 2);
        const hw = (ax ? need : dep) / 2;
        const hd = (ax ? dep : need) / 2;
        if (!this.free(mid[0] - hw, mid[1] - hd, mid[0] + hw, mid[1] + hd) || !this.backed(side, mid[0], mid[1], need / 2)) continue;
        const out = [];
        let a = s;
        for (const p of side === 's' || side === 'w' ? parts.slice().reverse() : parts) {
          const [pw, pd] = this.dims(p);
          const [x, z] = this.pt(side, a + pw / 2, pd / 2);
          out.push(this.at(p, x, z, ROT[side], { front: 0.8, ...o, force: true, side }));
          a += pw + 0.01;
        }
        return { side, items: out, a: s + need / 2 };
      }
    }
    return null;
  }

  /** as many as fit on a wall */
  fill(part, side, n, o = {}) {
    for (let i = 0; i < n; i++) if (!this.wall(part, { sides: [side], pos: n > 1 ? i / (n - 1) : 0.5, ...o })) return i;
    return n;
  }

  /** hung on a wall at height y; only where nothing tall stands */
  hang(part, side, a, y, o = {}) {
    const [w, d] = this.dims(part, ROT[side], o.scale);
    const [x, z] = this.pt(side, a, (this.ax(side) ? d : w) / 2 - 0.01);
    this.put(part, x, y, z, ROT[side], o);
  }

  wallFree(side, a, half, y) {
    const [x, z] = this.pt(side, a, 0.1);
    if (!this.backed(side, x, z, half)) return false;
    const ax = this.ax(side);
    const lo = ax ? this.x0 : this.z0;
    if (a - half < lo + 0.1 || a + half > lo + this.len(side) - 0.1) return false;
    for (const o of this.occ) {
      if (o[4] <= y) continue;
      const near = side === 'n' ? o[1] < this.z0 + 0.5 : side === 's' ? o[3] > this.z1 - 0.5 : side === 'w' ? o[0] < this.x0 + 0.5 : o[2] > this.x1 - 0.5;
      if (near && a - half < (ax ? o[2] : o[3]) && a + half > (ax ? o[0] : o[1])) return false;
    }
    return true;
  }

  /** first free stretch of wall for something flat; marks it as taken */
  flat(half, y, o = {}) {
    for (const side of o.sides || this.mix(['n', 'e', 's', 'w'])) {
      const L0 = this.ax(side) ? this.x0 : this.z0;
      const n = Math.floor(this.len(side) / 0.5);
      const st = Math.floor((o.pos ?? this.rnd()) * n);
      for (let k = 0; k <= n * 2; k++) {
        const q = st + (k % 2 ? 1 : -1) * Math.ceil(k / 2);
        if (q < 0 || q > n) continue;
        const a = L0 + q * 0.5;
        if (!this.wallFree(side, a, half, y)) continue;
        const [x, z] = this.pt(side, a, 0.12);
        const ax = this.ax(side);
        if (o.take !== false) this.wallTaken(side, a, half);
        return { side, a, x, z, rot: ROT[side], ax };
      }
    }
    return null;
  }

  wallTaken(side, a, half) {
    // only against other flat things: it does not stop furniture below
    const [x, z] = this.pt(side, a, 0.05);
    const ax = this.ax(side);
    this.occ.push([x - (ax ? half : 0.06), z - (ax ? 0.06 : half), x + (ax ? half : 0.06), z + (ax ? 0.06 : half), 99]);
  }

  picture(n = 1) {
    for (let i = 0; i < n; i++) {
      const f = this.flat(0.6, 1.4);
      if (f) this.hang('painting', f.side, f.a, 1.55, { colors: { blue: [0x5a7f9c, 0x9c6a4a, 0x6a5a80, 0x406a60][Math.floor(this.rnd() * 4)] } });
    }
  }

  seat(x, z, rot, part = 'chair', type = 'chair', share = 0.5) {
    if (type && this.rnd() < share) this.lay.prop(type, x, z, rot, this.name);
    else this.put(part, x, 0, z, rot + (this.rnd() - 0.5) * 0.35);
  }

  /** chairs around a table */
  chairs(t, part = 'chair', type = 'chair', share = 0.4) {
    if (!t) return;
    const along = t.w >= t.d;
    const LL = along ? t.w : t.d;
    const n = Math.max(1, Math.floor(LL / 0.72));
    for (const s of [-1, 1]) {
      for (let i = 0; i < n; i++) {
        if (this.rnd() < 0.12) continue; // somebody took it
        const a = ((i + 0.5) / n - 0.5) * LL;
        const g = (along ? t.d : t.w) / 2 + 0.2;
        const x = t.x + (along ? a : s * g);
        const z = t.z + (along ? s * g : a);
        this.seat(x, z, along ? (s > 0 ? Math.PI : 0) : s > 0 ? -Math.PI / 2 : Math.PI / 2, part, type, share);
      }
    }
  }

  /** a regular grid of the same thing with ways between */
  grid(w, d, fn, m = 0.6) {
    const nx = Math.max(1, Math.floor((this.w - m) / w));
    const nz = Math.max(1, Math.floor((this.d - m) / d));
    let k = 0;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) fn(this.x0 + (this.w * (i + 0.5)) / nx, this.z0 + (this.d * (j + 0.5)) / nz, k++, i, j);
  }

  mix(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.rnd() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  spot(r = 0.4, tries = 20) {
    for (let t = 0; t < tries; t++) {
      const x = this.x0 + r + this.rnd() * (this.w - r * 2);
      const z = this.z0 + r + this.rnd() * (this.d - r * 2);
      if (this.free(x - r, z - r, x + r, z + r, 0.1)) return [x, z];
    }
    return null;
  }

  light(x, y, z, color, power = 5, type = 'glow') {
    this.lay.glows.push({ x, y, z, color, power, type });
  }

  /** laboratory bench built on the spot: cupboards below, dark top, a sink */
  labBench(x, z, rot = 0) {
    const g = this.at('lab_bench', x, z, rot, { gap: 0.5 });
    if (!g) return null;
    const { w, d } = g;
    this.box(x - w / 2 + 0.05, 0.08, z - d / 2 + 0.05, x + w / 2 - 0.05, 0.86, z + d / 2 - 0.05, 0xc9d0cc, 'paint');
    this.box(x - w / 2, 0.86, z - d / 2, x + w / 2, 0.93, z + d / 2, 0x23282c, 'flat', { met: 40 });
    const ax = w > d;
    for (let i = -1; i <= 1; i++) {
      const a = i * (ax ? w : d) * 0.31;
      if (ax) this.box(x + a - 0.09, 0.62, z + d / 2 - 0.05, x + a + 0.09, 0.65, z + d / 2 - 0.02, 0x6a7276, 'flat', { met: 220 });
      else this.box(x + w / 2 - 0.05, 0.62, z + a - 0.09, x + w / 2 - 0.02, 0.65, z + a + 0.09, 0x6a7276, 'flat', { met: 220 });
    }
    this.cyl(x, 1.06, z, 0.018, 0.018, 0.28, 0xb8c0c4, { met: 230 });
    this.cyl(x + (ax ? 0 : 0.08), 1.2, z + (ax ? 0.08 : 0), 0.015, 0.015, 0.17, 0xb8c0c4, { met: 230, axis: ax ? 'z' : 'x' });
    this.top(x, z, ax ? 0 : Math.PI / 2, -0.6, 0.1, 0.935, 'lab');
    this.top(x, z, ax ? 0 : Math.PI / 2, 0.55, 0.12, 0.935, 'lab');
    return g;
  }

  /** raised block with a front: stage, dais, base of a machine */
  dais(x0, z0, x1, z1, h, hex, det, edge) {
    this.block(x0, z0, x1, z1, h);
    this.box(x0, 0, z0, x1, h, z1, hex, det);
    this.box(x0 - 0.02, h - 0.08, z0 - 0.02, x1 + 0.02, h + 0.004, z1 + 0.02, edge, 'wood');
    this.lay.solid('stage', (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, h, 0, this.name);
  }
}

// pieces that are not Blender parts (same order as PROP_DIMS)
const EXTRA = {
  lab_bench: [-0.95, 0, -0.42, 0.95, 0.93, 0.42],
  LOCKER: [-0.5, 0, -0.38, 0.5, 2.38, 0.38],
  drawers: [-1.2, 0, -0.45, 1.2, 2.3, 0.45],
  cage: [-0.7, 0, -0.7, 0.7, 2.2, 0.7],
  turbine: [-1.7, 0, -4.2, 1.7, 3.3, 4.2],
  rack: [-1.1, 0, -0.32, 1.1, 1.95, 0.32],
  steel_table: [-0.95, 0, -0.42, 0.95, 0.9, 0.42],
  console: [-1.1, 0, -0.45, 1.1, 1.15, 0.45],
  safe: [-0.45, 0, -0.42, 0.45, 1.3, 0.42],
};

function fuseSide(map, c, r) {
  if (map[r - 1]?.[c] === '#') return 'n';
  if (map[r + 1]?.[c] === '#') return 's';
  if (map[r][c - 1] === '#') return 'w';
  return 'e';
}

// ---------------------------------------------------------------------------
// what is inside every kind of room
// ---------------------------------------------------------------------------
const CLOTH = [0x8c3b34, 0x3f5d7d, 0x5a6b45, 0x9a7440, 0x6a4a6e, 0x4a6e6a];
const pick = (P, a) => a[Math.floor(P.rnd() * a.length)];

/** desk against a wall with its chair and a computer */
function workplace(P, o = {}) {
  const d = P.wall('desk', { front: 1, ...o });
  if (!d) return null;
  const [ox, oz] = OUT[d.side];
  P.put('office_chair', d.x + ox * 0.75, 0, d.z + oz * 0.75, d.rot + Math.PI + 0.3, { colors: { main: 0x2c3440 } });
  if (o.pc !== false) P.put('computer', d.x + (P.ax(d.side) ? -0.25 : 0), 0.77, d.z + (P.ax(d.side) ? 0 : -0.25), d.rot);
  return d;
}

/** things that stand free in the middle, in rows that leave ways to walk */
function tables(P, part, w, d, max, chair = 'chair', o = {}) {
  let n = 0;
  P.grid(w, d, (x, z, k, i, j) => {
    if (n >= max || (o.skip && o.skip(k, i, j))) return;
    const t = P.at(part, x, z, o.rot || 0, { gap: 0.55, colors: o.colors });
    if (!t) return;
    n++;
    if (chair) P.chairs(t, chair);
    o.each?.(t, k);
  });
  return n;
}

const ROOMS = {
  office(P) {
    const s = P.wall('shelf_metal', { sides: ['s'], pos: 0.1 });
    void s;
    P.wall('file_cabinet', { sides: ['w'], pos: 0.7 });
    P.wall('file_cabinet', { sides: ['w'], pos: 0.8 });
    P.wall('sofa', { sides: ['s'], pos: 0.9, colors: { main: 0x4a4034 } });
    P.wall('water_cooler', { sides: ['s', 'w'], pos: 0.5 });
    P.wall('plant_tall', { sides: ['w', 'e'], pos: 1 });
    const b = P.flat(0.75, 1.1, { sides: ['w'], pos: 0.4 });
    if (b) {
      // cork board with the notes of the last guard
      const [x, z] = P.pt('w', b.a, 0.02);
      P.box(x - 0.02, 1.15, z - 0.75, x + 0.03, 2.05, z + 0.75, 0x9a6f42, 'fabric');
      for (let i = 0; i < 9; i++) P.box(x + 0.03, 1.25 + (i % 3) * 0.26, z - 0.62 + Math.floor(i / 3) * 0.44 + (i % 2) * 0.05, x + 0.036, 1.45 + (i % 3) * 0.26, z - 0.44 + Math.floor(i / 3) * 0.44, [0xe8e2cc, 0xd8c070, 0xd4d8dc][i % 3], 'flat');
    }
  },
  classroom(P) {
    const b = P.wall('blackboard', { sides: ['n'], pos: 0.5, front: 0.5, up: 0, solid: false });
    const x = b ? b.x : P.cx;
    if (b) P.lay.furniture.push({ kind: 'chalkboard', x: b.x, z: b.z, ry: 0, zone: P.name, hx: 1.3, hz: 0.06, h: 2.1, thin: true });
    const t = P.at('desk', x - 1.2, P.z0 + 1.75, Math.PI, { gap: 0.1, front: 0.2 });
    if (t) {
      P.put('office_chair', t.x, 0, t.z - 0.75, 0.2, { colors: { main: 0x3a2c22 } });
      P.put('computer', t.x + 0.2, 0.77, t.z, Math.PI);
    }
    // desks in pairs, everybody looks at the board
    const n = Math.floor((P.w - 2) / 2.35);
    const rows = Math.floor((P.d - 4.6) / 1.75);
    for (let r = 0; r < rows; r++) {
      for (let i = 0; i < n; i++) {
        const cx = P.cx + (i - (n - 1) / 2) * 2.35;
        const z = P.z0 + 4.2 + r * 1.75;
        for (const s of [-0.37, 0.37]) {
          if (P.rnd() < 0.08) continue;
          const turned = P.rnd() < 0.07 ? 0.5 : 0;
          if (!P.at('school_desk', cx + s, z, Math.PI + turned, { gap: 0 })) continue;
          P.seat(cx + s, z + 0.52, Math.PI + (P.rnd() - 0.5) * 0.4, 'school_chair', 'chair', 0.22);
        }
      }
    }
    P.wall('bookshelf_low', { sides: ['s', 'w'], pos: 0.2 });
    P.wall('bookshelf', { sides: ['s', 'e'], pos: 0.95 });
    P.wall('radiator', { sides: ['w', 'e'], solid: false, front: 0 });
    P.wall('bin', { sides: ['n'], pos: 0.05 });
    const f = P.flat(0.9, 1.3, { sides: ['s', 'e', 'w'] });
    if (f) P.lay.posters.push({ ...f, y: 1.9, tex: 'map' });
  },
  lab(P) {
    const b = P.wall('blackboard', { sides: ['n'], pos: 0.5, front: 0.6, solid: false });
    if (b) P.lay.furniture.push({ kind: 'chalkboard', x: b.x, z: b.z, ry: 0, zone: P.name, hx: 1.3, hz: 0.06, h: 2.1, thin: true });
    P.grid(3.7, 3.1, (x, z) => {
      const t = P.labBench(x, z + 0.4);
      if (!t) return;
      for (const s of [-0.5, 0.5]) P.seat(x + s, t.z + 0.78, Math.PI, 'stool', 'stool', 0.45);
      P.put(P.rnd() < 0.5 ? 'computer' : 'monitor', x + 0.1, P.rnd() < 2 ? 0.93 : 0, t.z - 0.05, Math.PI, { scale: 0.55 });
    });
    P.run(['kitchen', 'kitchen_sink', 'kitchen'], { sides: ['s', 'e'], pos: 0.8, colors: { main: 0xb8c2c0 } });
    P.wall('shelf_metal', { sides: ['e', 'w'] });
    P.wall('shelf_metal', { sides: ['w', 'e'] });
    P.wall('gas_bottle', { sides: ['w', 'e'], pos: 0.95, colors: { main: 0x7a2a26 } });
    P.wall('file_cabinet', {});
  },
  hall_school(P) {
    const col = [0x2c5f8a, 0x8a6a2a, 0x7a3230];
    for (let i = 0; i < 4; i++) {
      const c = { blue: col[i % 3] };
      if (!P.run(['lockers', 'lockers', 'lockers'], { sides: i % 2 ? ['s', 'n'] : ['n', 's'], pos: 0.1 + i * 0.25, colors: c })) P.run(['lockers', 'lockers'], { colors: c, pos: i * 0.3 });
    }
    P.fill('bench', 's', 2, { pos: 0.4 });
    P.wall('vending', { sides: ['s', 'n'], colors: { main: 0x7a2a2a } });
    P.wall('trophy', { solid: false, front: 0, up: 0 });
    P.wall('plant', { pos: 0 });
    P.wall('bin', {});
    for (let i = 0; i < 2; i++) {
      const f = P.flat(0.9, 1.2);
      if (f) P.lay.posters.push({ ...f, y: 1.85, tex: ['notice', 'poster'][i] });
    }
  },
  library(P) {
    for (const s of ['n', 'w']) for (let i = 0; i < 6; i++) P.wall('bookshelf', { sides: [s], pos: i / 5 });
    // free standing shelves back to back
    const n = Math.floor((P.d - 5) / 3);
    for (let j = 0; j < n; j++) {
      for (const k of [-1, 0, 1]) {
        P.at('bookshelf', P.x0 + P.w * 0.36 + k * 1.12, P.z0 + 4 + j * 3 - 0.18, Math.PI, { gap: 0 });
        P.at('bookshelf', P.x0 + P.w * 0.36 + k * 1.12, P.z0 + 4 + j * 3 + 0.18, 0, { force: true });
      }
    }
    const t = P.at('dining_table', P.x1 - 2.6, P.cz + 0.5, Math.PI / 2, { gap: 0.6, front: 0 });
    P.chairs(t);
    if (t) P.put('table_lamp', t.x, 0.75, t.z, 0);
    const t2 = P.at('round_table', P.x1 - 2.6, P.z1 - 2.4, 0, { gap: 0.6 });
    P.chairs(t2);
    P.wall('counter', { sides: ['s'], pos: 0.2, off: 0.9 });
    P.wall('armchair', { sides: ['e', 's'], colors: { main: 0x5a3a2a } });
    P.wall('floor_lamp', { sides: ['e'], front: 0 });
    P.picture(1);
  },
  music(P) {
    P.wall('piano', { sides: ['w', 'n'], pos: 0.3, front: 1 });
    P.at('drums', P.x1 - 2.4, P.z0 + 2, Math.PI + 2.6, { gap: 0.2 });
    P.wall('speaker', { sides: ['n'], pos: 0.05 });
    P.wall('speaker', { sides: ['n'], pos: 0.95 });
    // half circle of chairs around the conductor
    const cx = P.cx;
    const cz = P.cz + 0.6;
    P.put('mic', cx, 0, cz - 1.6, 0);
    for (let r = 0; r < 2; r++) {
      const R = 2.6 + r * 1.35;
      for (let i = 0; i < 7 + r * 2; i++) {
        const a = Math.PI * (0.1 + (0.8 * i) / (6 + r * 2));
        const x = cx + Math.cos(a) * R;
        const z = cz - 1.6 + Math.sin(a) * R * 0.95;
        if (P.free(x - 0.3, z - 0.3, x + 0.3, z + 0.3)) P.seat(x, z, Math.atan2(cx - x, cz - 1.6 - z), 'school_chair', 'chair', 0.25);
      }
    }
    P.wall('bookshelf_low', { sides: ['s', 'e'] });
    P.wall('shelf_metal', { sides: ['s', 'w'] });
    P.wall('file_cabinet', { sides: ['s', 'e'] });
    P.picture(2);
  },
  principal(P) {
    const d = P.at('desk', P.cx, P.z0 + 2.4, Math.PI, { gap: 0.4, scale: 1.15 });
    if (d) {
      P.put('office_chair', d.x, 0, d.z - 0.9, 0.1, { colors: { main: 0x4a2a1c } });
      P.put('computer', d.x + 0.35, 0.88, d.z, Math.PI);
      for (const s of [-0.6, 0.6]) P.seat(d.x + s, d.z + 1.1, Math.PI, 'chair', 'chair', 0.5);
    }
    P.rug(P.cx, P.z0 + 3, 4.6, 3.6, 0x6a2a2a);
    for (let i = 0; i < 3; i++) P.wall('bookshelf', { sides: ['n'], pos: 0.1 + i * 0.4 });
    P.wall('sofa', { sides: ['e', 'w'], pos: 0.7, colors: { main: 0x3c4a34 } });
    P.wall('wardrobe', { sides: ['w', 'e'] });
    P.wall('trophy', { solid: false, front: 0 });
    P.wall('plant_tall', { pos: 1 });
    P.wall('file_cabinet', {});
    P.picture(3);
  },
  dining(P) {
    // the stage of the show, with its curtain
    const x0 = P.cx - 6;
    const x1 = P.cx + 6;
    P.dais(x0, P.z0, x1, P.z0 + 3.6, 0.75, 0x7a4a2c, 'planks', 0xc79a3c);
    for (let i = 0; i < 4; i++) P.put('curtain', x0 + 1.4 + i * 3.05, 0.75, P.z0 + 0.25, 0, { colors: { main: 0x8a1f2c, red: 0x8a1f2c }, scale: [1.2, 1.35, 1] });
    P.put('mic', P.cx, 0.75, P.z0 + 2.7, 0);
    P.put('drums', P.cx + 2.8, 0.75, P.z0 + 1.7, -0.3);
    P.put('piano', P.cx - 3.4, 0.75, P.z0 + 1.6, 0.5);
    P.put('speaker', x0 + 0.6, 0.75, P.z0 + 3, 0.3);
    P.put('speaker', x1 - 0.6, 0.75, P.z0 + 3, -0.3);
    for (let i = 0; i < 9; i++) P.box(x0 + 0.7 + i * 1.32, 0.28, P.z0 + 3.6, x0 + 0.86 + i * 1.32, 0.44, P.z0 + 3.66, i % 2 ? 0xffc860 : 0xff7a50, 'flat', { emi: 45 });
    P.light(P.cx, 2.6, P.z0 + 4.4, 0xff9a50, 7, 'stage');
    // birthday tables in long rows
    let k = 0;
    for (const z of [P.z0 + 8.2, P.z0 + 12, P.z0 + 15.8, P.z0 + 19.6, P.z0 + 23.4]) {
      if (z > P.z1 - 2) break;
      for (const x of [P.cx - 9.5, P.cx - 4.8, P.cx + 4.8, P.cx + 9.5]) {
        const t = P.at('party_table', x, z, 0, { gap: 0.45, colors: { main: [0x8c2a2a, 0x2f5a7c, 0x8a6a22][k++ % 3] } });
        P.chairs(t, 'chair', 'chair', 0.3);
      }
    }
    for (let i = 0; i < 4; i++) P.wall('booth', { sides: ['w', 'e'], pos: 0.25 + i * 0.18, front: 0.5, colors: { main: 0xa03028 } });
    P.wall('counter', { sides: ['s'], pos: 0.12, off: 0.9, front: 1 });
    P.wall('counter', { sides: ['s'], pos: 0.3, off: 0.9, front: 1 });
    P.wall('jukebox', { sides: ['w', 'e'], pos: 0.95 });
    P.wall('vending', { sides: ['s'], colors: { main: 0x8a2a26 } });
    // bunting between the walls
    for (let r = 0; r < 3; r++) for (let i = 0; i < 22; i++) {
      const u = i / 21;
      const y = 4.4 - Math.sin(u * Math.PI) * 0.9;
      const x = P.x0 + 0.6 + u * (P.w - 1.2);
      P.box(x - 0.13, y - 0.3, P.z0 + 7 + r * 7, x + 0.13, y, P.z0 + 7.012 + r * 7, [0xa2322a, 0xb48c30, 0x32667e, 0x4c7e40][i % 4], 'fabric');
      const y2 = 4.4 - Math.sin(Math.min(1, (i + 1) / 21) * Math.PI) * 0.9;
      for (let k = 0; k < 3 && i < 21; k++) P.box(x + ((P.w - 1.2) / 21) * (k / 3), y + ((y2 - y) * k) / 3 - 0.012, P.z0 + 7 + r * 7, x + ((P.w - 1.2) / 21) * ((k + 1) / 3), y + ((y2 - y) * k) / 3 + 0.004, P.z0 + 7.012 + r * 7, 0x2a2420, 'flat');
    }
  },
  sound(P) {
    workplace(P, { sides: ['w'], pos: 0.3 });
    P.wall('speaker', {});
    P.wall('speaker', {});
    P.wall('shelf_metal', { sides: ['e'] });
    P.wall('sofa', { sides: ['s', 'e'], colors: { main: 0x5a2a4a } });
    P.wall('mic', { front: 0, solid: false });
    P.picture(1);
  },
  bathroom(P) {
    const n = Math.floor((P.len('n') > P.len('w') ? P.w : P.d) / 1.5);
    const side = P.w > P.d ? 's' : 'e';
    for (let i = 0; i < n; i++) {
      const t = P.wall('toilet', { sides: [side], pos: n > 1 ? i / (n - 1) : 0.5, front: 0.7 });
      if (!t) continue;
      // cubicle walls
      const ax = P.ax(side);
      for (const s of [-0.62, 0.62]) {
        const [x, z] = P.pt(side, (ax ? t.x : t.z) + s, 0.75);
        P.box(x - (ax ? 0.02 : 0.75), 0.15, z - (ax ? 0.75 : 0.02), x + (ax ? 0.02 : 0.75), 2.05, z + (ax ? 0.75 : 0.02), 0x6f8f94, 'paint');
      }
    }
    for (let i = 0; i < 3; i++) P.wall('basin', { front: 0.7 });
    P.wall('bin', {});
  },
  hall_pizza(P) {
    P.wall('claw', { colors: { main: 0x9a2a4a } });
    P.wall('bench', {});
    P.wall('vending', { colors: { main: 0x2a5a7a } });
    P.wall('bench', {});
    P.wall('plant', {});
    P.wall('bin', {});
    P.wall('crate', {});
    for (let i = 0; i < 3; i++) {
      const f = P.flat(0.7, 1.2);
      if (f) P.lay.posters.push({ ...f, y: 1.85, tex: ['stage', 'gtg', 'smile'][i] });
    }
  },
  kitchen(P) {
    const steel = { main: 0xaab0b2 };
    P.wall('pizza_oven', { sides: ['n', 'e'], pos: 0, front: 1.1 });
    const big = P.w > 20;
    P.run(big ? ['fridge', 'fridge', 'kitchen', 'stove', 'stove', 'kitchen', 'kitchen_sink'] : ['fridge', 'stove', 'kitchen_sink', 'kitchen'], { sides: big ? ['n', 's'] : undefined, colors: steel });
    if (big) P.run(['kitchen', 'stove', 'stove', 'kitchen_half', 'kitchen_sink', 'fridge'], { sides: ['s', 'n'], colors: steel });
    // steel islands with the pots hanging above
    P.grid(big ? 5.6 : 4.4, big ? 4.6 : 4, (x, z, k, i) => {
      if (big && i % 4 === 3) {
        for (const q of [-0.76, 0.76]) P.at('shelf_metal', x, z + q, Math.PI / 2, { gap: 0.02 });
        return;
      }
      const t = P.at('steel_table', x, z, 0, { gap: 0.8 });
      if (!t) return;
      P.box(x - 0.95, 0.84, z - 0.42, x + 0.95, 0.9, z + 0.42, 0xb8bec0, 'paint', { met: 200 });
      P.box(x - 0.9, 0.24, z - 0.38, x + 0.9, 0.28, z + 0.38, 0x9aa2a4, 'paint', { met: 190 });
      for (const a of [-0.88, 0.88]) for (const b of [-0.36, 0.36]) P.box(x + a - 0.03, 0, z + b - 0.03, x + a + 0.03, 0.86, z + b + 0.03, 0x90989a, 'flat', { met: 210 });
      P.cyl(x - 0.5, 0.4, z, 0.2, 0.2, 0.24, 0x9aa0a2, { met: 210 });
      P.cyl(x + 0.3, 0.37, z + 0.05, 0.16, 0.16, 0.18, 0x8a5a3a, { met: 180 });
      P.top(x, z, 0, -0.5, 0.1, 0.905, 'counter');
      P.top(x, z, 0, 0.55, 0.05, 0.905, 'counter');
      P.cyl(x, 2.5, z, 0.02, 0.02, 1.7, 0x6a7072, { axis: 'x', met: 200 });
      for (let i = 0; i < 5; i++) {
        P.cyl(x - 0.7 + i * 0.35, 2.36, z, 0.008, 0.008, 0.26, 0x6a7072, { met: 200 });
        P.cyl(x - 0.7 + i * 0.35, 2.14, z, 0.1 + (i % 2) * 0.03, 0.09, 0.14, i % 2 ? 0x9a5a34 : 0x9aa0a2, { met: 200 });
      }
    });
    P.wall('shelf_metal', {});
    P.wall('shelf_metal', {});
    P.wall('bin', {});
    P.wall('crate', {});
  },
  arcade(P) {
    const cols = [0x8c2f34, 0x2f5a8c, 0x3a7a4a, 0x7a3a8c, 0xb0782a, 0x2a8c8a];
    let k = 0;
    for (const s of ['w', 'e', 's', 'n']) for (let i = 0; i < 7; i++) {
      const a = P.wall(k % 5 === 4 ? 'claw' : 'arcade', { sides: [s], pos: i / 6, front: 0.8, colors: { main: cols[k % 6] } });
      if (a) k++;
    }
    // island back to back
    const n = Math.floor((P.w - 6) / 1);
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) P.at('arcade', P.cx + (i - (n - 1) / 2) * 0.95, P.cz + s * 0.42, s > 0 ? 0 : Math.PI, { gap: -0.02, colors: { main: cols[(i + 2 + s) % 6 < 0 ? 0 : (i + 2 + s) % 6] } });
    P.light(P.cx, 1.9, P.cz + 1.6, 0x7a5aff, 5, 'screen');
    P.light(P.x0 + 1.8, 1.9, P.cz, 0xff4a8a, 4, 'screen');
    P.light(P.x1 - 1.8, 1.9, P.cz, 0x3ac0ff, 4, 'screen');
  },
  parts(P) {
    // workshop of the animatronics: benches, cages, spare bodies
    P.wall('workbench', { sides: ['n'], pos: 0.2, front: 1 });
    P.wall('workbench', { sides: ['n'], pos: 0.8, front: 1 });
    for (let i = 0; i < 2; i++) {
      const g = P.at('gurney', P.cx + (i ? 1.6 : -1.6), P.cz + 0.4, 0, { gap: 0.7 });
      if (g) {
        // a body under repair, covered by a sheet
        P.box(g.x - 0.28, 0.84, g.z - 0.6, g.x + 0.28, 1.06, g.z + 0.55, 0x8a8478, 'fabric');
        P.cyl(g.x, 1.0, g.z - 0.72, 0.15, 0.15, 0.26, 0x9a8a6a, { axis: 'z', met: 120 });
      }
    }
    for (let i = 0; i < 2; i++) {
      const c = P.wall('cage', { sides: ['s', 'e', 'w'], front: 0.8 });
      if (c) cage(P, c);
    }
    P.wall('toolbox', {});
    P.wall('shelf_metal', {});
    P.wall('barrel', { colors: { main: 0x5a4a2a } });
    P.wall('electric_panel', {});
    P.light(P.cx, 1.4, P.cz, 0xff3a2a, 2.5, 'led');
  },
  changing(P) {
    for (const s of ['n', 's', 'w', 'e']) P.run(['lockers', 'lockers', 'lockers'], { sides: [s], colors: { blue: 0x4a6a6a } });
    P.grid(4, 3, (x, z) => P.at('bench', x, z, P.w > P.d ? 0 : Math.PI / 2, { gap: 0.9 }));
    P.wall('basin', {});
    if (P.w > 10) for (let i = 0; i < 2; i++) P.wall('shower', {});
    P.wall('bin', {});
  },
  storage(P) {
    if (Math.min(P.w, P.d) < 6) {
      const side = P.w > P.d ? 'n' : 'w';
      P.fill('shelf_metal', side, Math.floor(P.len(side) / 2.2), {});
      for (let i = 0; i < 6; i++) P.wall(['crate', 'barrel', 'curtain', 'crate', 'crate', 'pallet'][i], { front: 0.4, pos: i / 5, sides: [side === 'n' ? 's' : 'e'] });
      return;
    }
    // aisles of shelves
    const along = P.w >= P.d;
    const LL = along ? P.w : P.d;
    const n = Math.floor((LL - 2.4) / 3.3);
    const m = Math.max(1, Math.floor(((along ? P.d : P.w) - 3.2) / 1.6));
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const a = (along ? P.x0 : P.z0) + 1.9 + (i + 0.35) * ((LL - 2.4) / n);
      const b = (along ? P.cz : P.cx) + (j - (m - 1) / 2) * 1.47;
      P.at('shelf_metal', along ? a : b, along ? b : a, along ? Math.PI / 2 : 0, { gap: 0.02 });
    }
    for (let i = 0; i < 7; i++) P.wall(['crate', 'barrel', 'crate', 'pallet', 'crate', 'barrel', 'gas_bottle'][i], { front: 0.5, colors: { main: [0x2f5d7a, 0x7a2f2a, 0x8a6a2a][i % 3] } });
    const c = P.wall('crate', { front: 0.4 });
    if (c) P.put('crate', c.x + 0.08, 1.02, c.z, 0.3, { scale: 0.7 });
    P.wall('electric_panel', { front: 0.8 });
  },
  waiting(P) {
    const c = P.wall('counter', { sides: ['n'], pos: 0.4, off: 1, front: 1 });
    const c2 = P.wall('counter', { sides: ['n'], pos: 0.6, off: 1, front: 1 });
    for (const q of [c, c2]) if (q) {
      P.put('computer', q.x - 0.3, 1.06, q.z - 0.05, Math.PI);
      P.put('office_chair', q.x, 0, q.z - 0.9, 0, { colors: { main: 0x3a5a5a } });
    }
    // rows of seats back to back
    P.grid(4.6, 3.6, (x, z, k, i, j) => {
      if (z < P.z0 + 4.4 || z > P.z1 - 2.4) return;
      void j;
      P.at('bench', x, z - 0.3, Math.PI, { gap: 0.5 });
      P.at('bench', x, z + 0.3, 0, { gap: -0.1 });
    });
    P.wall('bench', { sides: ['e', 'w'] });
    P.wall('water_cooler', {});
    P.wall('vending', { colors: { main: 0x2a6a6a } });
    P.wall('plant_tall', {});
    P.wall('gurney', { sides: ['s', 'e', 'w'] });
    const f = P.flat(0.9, 1.2);
    if (f) P.lay.posters.push({ ...f, y: 1.9, tex: 'health' });
  },
  surgery(P) {
    for (const s of P.w > 18 ? [-0.26, 0.2] : [0]) {
      const x = P.cx + s * P.w;
      const t = P.at('gurney', x, P.cz, Math.PI / 2, { gap: 0.8 });
      if (!t) continue;
      P.box(x - 0.8, 0.83, P.cz - 0.36, x + 0.85, 0.86, P.cz + 0.36, 0x4f8a80, 'fabric');
      // the big round lamp above the table
      P.cyl(x, 3.05, P.cz, 0.04, 0.04, 1.5, 0xb0b8b8, { met: 160 });
      P.cyl(x, 2.32, P.cz, 0.62, 0.5, 0.16, 0xc8d0d0, { met: 90 });
      for (let i = 0; i < 6; i++) P.cyl(x + Math.cos(i * 1.047) * 0.36, 2.235, P.cz + Math.sin(i * 1.047) * 0.36, 0.1, 0.1, 0.02, 0xe8fff4, { emi: 40 });
      P.light(x, 2.1, P.cz, 0xc8ffe8, 7, 'op');
      P.at('monitor', x + 1.35, P.cz - 1, Math.PI + 0.5, { gap: 0 });
      P.at('monitor', x - 1.35, P.cz - 1, Math.PI - 0.5, { gap: 0 });
      const b = P.at('nightstand', x + 0.4, P.cz + 1.1, Math.PI, { gap: 0, colors: { wood: 0xb0b8ba, main: 0xb0b8ba } });
      if (b) for (let i = 0; i < 4; i++) P.box(b.x - 0.15 + i * 0.08, 0.525, b.z - 0.1, b.x - 0.13 + i * 0.08, 0.535, b.z + 0.1, 0xd0d8da, 'flat', { met: 240 });
    }
    P.run(['kitchen', 'kitchen_sink', 'kitchen'], { sides: ['n', 'w'], colors: { main: 0xc0ccc8 } });
    P.wall('shelf_metal', {});
    P.wall('gas_bottle', { colors: { main: 0x3a6a8a } });
    P.wall('gas_bottle', { colors: { main: 0xc0c4c4 } });
    P.wall('gurney', {});
    P.wall('first_aid', { up: 1.35, solid: false, front: 0 });
  },
  morgue(P) {
    // cold drawers on the long wall
    for (let i = 0; i < 6; i++) {
      const g = P.wall('drawers', { sides: i < 3 ? ['n'] : ['w', 's'], pos: (i % 3) / 2, front: 1 });
      if (g) drawers(P, g);
    }
    P.grid(3.6, 4.4, (x, z, k) => {
      const t = P.at('gurney', x, z + 0.8, 0, { gap: 0.9 });
      if (t && k % 3 !== 1) P.box(x - 0.3, 0.84, t.z - 0.75, x + 0.3, 1.06, t.z + 0.75, 0xc8ccc4, 'fabric');
    });
    P.run(['kitchen_sink', 'kitchen'], { sides: ['e', 's'], colors: { main: 0xa8b2b4 } });
    P.wall('file_cabinet', {});
    P.light(P.cx, 1.2, P.z0 + 1.2, 0x7ab0ff, 3, 'cold');
  },
  ward(P) {
    const n = Math.floor((P.w - 1) / 2.9);
    for (const side of ['n', 's']) for (let i = 0; i < n; i++) {
      const b = P.wall('bed_single', { sides: [side], pos: n > 1 ? i / (n - 1) : 0.5, front: 0.9, colors: { main: 0xb8c8c0, wood: 0xa8b0b0, wood2: 0xa8b0b0 } });
      if (!b) continue;
      const s = side === 'n' ? 1 : -1;
      P.at('monitor', b.x + 0.85, side === 'n' ? P.z0 + 0.4 : P.z1 - 0.4, b.rot, { gap: 0 });
      P.at('nightstand', b.x - 0.8, side === 'n' ? P.z0 + 0.25 : P.z1 - 0.25, b.rot, { gap: 0, colors: { wood: 0xa8b4b0, main: 0xa8b4b0 } });
      // drip stand
      P.cyl(b.x + 0.62, 0.95, b.z + s * 0.5, 0.012, 0.012, 1.9, 0xb0b8b8, { met: 220 });
      P.box(b.x + 0.55, 1.6, b.z + s * 0.5 - 0.03, b.x + 0.69, 1.88, b.z + s * 0.5 + 0.03, 0xc8dcd8, 'flat');
      if (i < n - 1) {
        // curtain between the beds
        const x = b.x + 1.42;
        for (let k = 0; k < 9; k++) P.box(x - 0.03 + (k % 2) * 0.05, 0.35, b.z - 1 + k * 0.22, x + (k % 2) * 0.05, 2.35, b.z - 0.78 + k * 0.22, k % 2 ? 0x7fa89c : 0x8ab4a8, 'fabric');
        P.cyl(x, 2.38, b.z, 0.015, 0.015, 2.1, 0xb0b8b8, { axis: 'z', met: 220 });
      }
    }
    P.wall('file_cabinet', { sides: ['w', 'e'] });
    P.wall('basin', { sides: ['w', 'e'] });
  },
  hall_hospital(P) {
    P.wall('gurney', {});
    P.wall('bench', {});
    P.wall('bench', {});
    P.wall('water_cooler', {});
    P.wall('gurney', {});
    P.wall('file_cabinet', {});
    P.wall('plant', {});
    P.wall('bin', {});
    P.wall('gas_bottle', { colors: { main: 0x3a6a8a } });
    const f = P.flat(0.9, 1.2);
    if (f) P.lay.posters.push({ ...f, y: 1.85, tex: 'health' });
  },
  chapel(P) {
    P.dais(P.x0 + 0.1, P.cz - 3, P.x0 + 2.9, P.cz + 3, 0.22, 0x8a8074, 'paving', 0x5a4030);
    P.put('altar', P.x0 + 1.3, 0.22, P.cz, Math.PI / 2);
    for (const s of [-1, 1]) {
      P.put('candelabra', P.x0 + 1.2, 0.22, P.cz + s * 2.1, Math.PI / 2);
      P.put('statue', P.x0 + 0.9, 0, P.cz + s * 4.2, Math.PI / 2, { scale: 0.9 });
      P.lay.solid('statue', P.x0 + 0.9, P.cz + s * 4.2, 1, 1, 2.6, 0, P.name);
      P.block(P.x0, P.cz + s * 4.2 - 0.6, P.x0 + 1.5, P.cz + s * 4.2 + 0.6, 3);
      P.light(P.x0 + 1.6, 1.9, P.cz + s * 2.1, 0xffa040, 4, 'fire');
    }
    const n = Math.floor((P.w - 8) / 1.6);
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) P.at('pew', P.x0 + 6 + i * 1.6, P.cz + s * 2.4, -Math.PI / 2, { gap: 0.02 });
    P.box(P.x0 + 3, 0, P.cz - 0.7, P.x1 - 1, 0.012, P.cz + 0.7, 0x7a1f28, 'fabric');
    P.wall('organ', { sides: ['s', 'n'], pos: 0.9, front: 1 });
    P.wall('candelabra', { sides: ['e'], front: 0.2 });
  },
  pharmacy(P) {
    P.wall('counter', { sides: ['w', 'n'], off: 1.2, front: 1 });
    for (const s of ['n', 'e', 's']) for (let i = 0; i < 4; i++) P.wall('shelf_metal', { sides: [s], pos: i / 3 });
    P.at('shelf_shop', P.cx, P.cz + 0.4, 0, { gap: 0.8 });
    P.at('shelf_shop', P.cx, P.z1 - 2.8, 0, { gap: 0.8 });
    P.wall('fridge_display', {});
    P.wall('file_cabinet', {});
  },
  foyer(P) {
    P.rug(P.cx, P.cz, Math.min(P.w - 4, 12), P.d - 5, 0x7a1f2a);
    const c = P.wall('counter', { sides: ['n'], pos: 0.42, off: 0.9, front: 1 });
    P.wall('counter', { sides: ['n'], pos: 0.58, off: 0.9, front: 1 });
    if (c) P.put('register', c.x + 0.4, 1.06, c.z, Math.PI);
    for (const [a, b] of [[0.22, 0.3], [0.78, 0.3], [0.22, 0.75], [0.78, 0.75]]) P.at('column', P.x0 + P.w * a, P.z0 + P.d * b, 0, { scale: [1, P.look.H / 3.4, 1], gap: 0.5 });
    P.at('statue', P.cx, P.cz + 1, 0, { gap: 0.8 });
    P.wall('sofa', { colors: { main: 0x7a2030 } });
    P.wall('sofa', { colors: { main: 0x7a2030 } });
    P.wall('plant_tall', {});
    P.wall('plant_tall', {});
    for (let i = 0; i < 3; i++) {
      const f = P.flat(0.7, 1.2);
      if (f) P.lay.posters.push({ ...f, y: 1.95, tex: ['stage', 'votozero', 'dark'][i] });
    }
  },
  costumes(P) {
    // racks full of costumes
    const cols = [0x7a2a34, 0x2a4a6a, 0x6a5a2a, 0x3a5a3a, 0x5a2a5a, 0x8a7a60];
    P.grid(3.6, 3.2, (x, z) => {
      const r = P.at('rack', x, z, 0, { gap: 0.8 });
      if (!r) return;
      P.cyl(x, 1.78, z, 0.02, 0.02, 2.1, 0x8a9094, { axis: 'x', met: 220 });
      for (const s of [-1, 1]) {
        P.cyl(x + s * 1.02, 0.9, z, 0.018, 0.018, 1.76, 0x8a9094, { met: 220 });
        P.box(x + s * 1.02 - 0.03, 0.04, z - 0.3, x + s * 1.02 + 0.03, 0.08, z + 0.3, 0x5a6064, 'flat', { met: 200 });
      }
      for (let i = 0; i < 11; i++) {
        const a = x - 0.88 + i * 0.176;
        const l = 0.7 + P.rnd() * 0.45;
        P.box(a - 0.05, 1.7 - l, z - 0.24, a + 0.04, 1.7, z + 0.24, pick(P, cols), 'fabric');
      }
    });
    P.wall('workbench', { sides: ['n', 'e'], colors: { red: 0x4a4a5a } });
    P.wall('wardrobe', {});
    P.wall('wardrobe', {});
    P.wall('dresser', {});
    P.wall('crate', {});
    P.picture(1);
  },
  auditorium(P) {
    // private boxes along the walls: a low platform, armchairs, a curtain
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
      const z = P.z0 + 1 + i * 6.2;
      const x0 = side < 0 ? P.x0 : P.x1 - 4.6;
      if (!P.free(x0, z, x0 + 4.6, z + 5.2)) continue;
      P.dais(x0, z, x0 + 4.6, z + 5.2, 0.45, 0x5a2c1e, 'wood', 0xa88238);
      const f = side < 0 ? x0 + 4.5 : x0 + 0.1;
      P.box(f - 0.07, 0.45, z, f + 0.07, 1.15, z + 5.2, 0x6a2430, 'fabric');
      P.box(f - 0.1, 1.15, z, f + 0.1, 1.24, z + 5.2, 0xa88238, 'wood');
      for (const e of [z + 0.06, z + 5.14]) P.box(x0, 0.45, e - 0.06, x0 + 4.6, 2.9, e + 0.06, 0x4a2216, 'wood');
      for (const q of [1.3, 2.6, 3.9]) P.put('armchair', side < 0 ? x0 + 2.9 : x0 + 1.7, 0.45, z + q, Math.PI * 0 + (side < 0 ? 0.5 : -0.5), { colors: { main: 0x7a1c28 } });
      P.box(x0, 2.9, z, x0 + 4.6, 3.2, z + 5.2, 0x4a2216, 'wood');
      P.light(side < 0 ? x0 + 2 : x0 + 2.6, 2.4, z + 2.6, 0xffa050, 2.2, 'fire');
      P.box((side < 0 ? P.x0 : P.x1 - 0.1), 2.2, z + 2.5, (side < 0 ? P.x0 + 0.1 : P.x1), 2.45, z + 2.7, 0xffb060, 'flat', { emi: 26 });
    }
    // seats look at the stage (south): an aisle in the middle, two at the sides and one across
    const n = 11;
    const rows = Math.floor((P.d - 9) / 1.35);
    for (let r = 0; r < rows; r++) {
      if (r === Math.floor(rows / 2)) continue;
      for (const s of [-1, 1]) for (let i = 0; i < n * 2; i++) {
        const x = P.cx + s * (1.6 + 0.35 + i * 0.7 + (i >= n ? 1.7 : 0));
        const z = P.z0 + 3 + r * 1.35;
        if (P.rnd() < 0.03) continue;
        P.at('theatre_seat', x, z, 0, { gap: -0.02, scale: [1.08, 1, 1], colors: { main: 0x7a1c28, red: 0x7a1c28 } });
      }
    }
    P.box(P.cx - 1, 0, P.z0 + 0.2, P.cx + 1, 0.012, P.z1 - 0.2, 0x8a6a34, 'fabric');
    for (const s of [-1, 1]) P.at('speaker', P.cx + s * (P.w / 2 - 2.4), P.z1 - 1, Math.PI, { scale: 1.3 });
    P.light(P.cx, 4.5, P.z1 - 1, 0xff9060, 5, 'stage');
  },
  backstage(P) {
    // the stage itself: curtain, spotlights, a set left behind
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) P.put('curtain', P.cx + s * (P.w / 2 - 1.2 - i * 0.9), 0, P.z0 + 0.35 + i * 0.12, 0, { colors: { main: 0x8a1a26, red: 0x8a1a26 }, scale: [0.8, 2.45, 1.4] });
    P.box(P.x0, 6.2, P.z0 + 0.1, P.x1, 7.5, P.z0 + 0.5, 0x8a1a26, 'fabric');
    P.box(P.x0, 6.05, P.z0 + 0.06, P.x1, 6.2, P.z0 + 0.54, 0xb89038, 'fabric');
    P.put('mic', P.cx, 0, P.z0 + 2.2, Math.PI);
    P.at('piano', P.x0 + 2.4, P.z0 + 3.6, 0.6, { gap: 0.2 });
    P.at('drums', P.x1 - 2.6, P.z0 + 3.8, Math.PI + 0.3, { gap: 0.2 });
    for (const s of [-1, 1]) {
      const x = P.cx + s * 3;
      P.at('statue', x, P.z0 + 7.2, Math.PI, { scale: 0.75, gap: 0.5 });
      P.cyl(x, 5.6, P.z0 + 2.2, 0.16, 0.22, 0.45, 0x22242a, { met: 120 });
      P.cyl(x, 5.36, P.z0 + 2.2, 0.17, 0.17, 0.03, 0xffe0a0, { emi: 40 });
    }
    P.cyl(P.cx, 5.95, P.z0 + 2.2, 0.05, 0.05, P.w - 0.4, 0x4a4e54, { axis: 'x', met: 200 });
    P.light(P.cx, 4.2, P.z0 + 3, 0xffc070, 8, 'stage');
    P.wall('crate', { sides: ['w', 'e'] });
    P.wall('crate', { sides: ['w', 'e'] });
    P.wall('wardrobe', { sides: ['w', 'e'] });
    P.wall('workbench', { sides: ['w', 'e'] });
  },
  dressing(P) {
    // mirrors with bulbs around
    for (let i = 0; i < 3; i++) {
      const d = P.wall('dresser', { sides: ['n', 'w', 'e'], front: 0.9, tops: true });
      if (!d) continue;
      const [ox, oz] = OUT[d.side];
      const ax = P.ax(d.side);
      const [x, z] = P.pt(d.side, ax ? d.x : d.z, 0.04);
      for (let k = 0; k < 8; k++) {
        const u = k < 4 ? -0.55 : 0.55;
        const y = 0.95 + (k % 4) * 0.22;
        P.box(x + (ax ? u : 0) - 0.035, y, z + (ax ? 0 : u) - 0.035, x + (ax ? u : 0) + 0.035, y + 0.07, z + (ax ? 0 : u) + 0.035, 0xffd8a0, 'flat', { emi: 45 });
      }
      P.seat(d.x + ox * 0.75, d.z + oz * 0.75, d.rot + Math.PI, 'stool', 'stool', 0.5);
      if (i === 0) P.light(d.x + ox * 0.8, 1.5, d.z + oz * 0.8, 0xffc890, 4, 'glow');
    }
    P.wall('wardrobe', {});
    P.wall('wardrobe', {});
    P.wall('sofa', { colors: { main: pick(P, CLOTH) } });
    P.wall('plant', {});
    P.rug(P.cx, P.cz, 3.4, 2.4, 0x5a3a5a);
    P.wall('basin', {});
    P.picture(2);
  },
  vault(P) {
    for (let i = 0; i < 4; i++) {
      const s = P.wall('safe', { front: 0.8 });
      if (!s) continue;
      P.box(s.x - s.w / 2, 0, s.z - s.d / 2, s.x + s.w / 2, 1.3, s.z + s.d / 2, 0x3c4a50, 'paint', { met: 120 });
      const [ox, oz] = OUT[s.side];
      const fx = s.x + ox * (s.w / 2 + 0.02);
      const fz = s.z + oz * (s.d / 2 + 0.02);
      P.cyl(fx, 0.75, fz, 0.11, 0.11, 0.05, 0xc0c4c4, { axis: P.ax(s.side) ? 'z' : 'x', met: 230 });
    }
    P.wall('shelf_metal', {});
    P.wall('shelf_metal', {});
    P.wall('file_cabinet', {});
    P.wall('desk', {});
  },
  hall_theatre(P) {
    P.wall('sofa', { colors: { main: 0x7a2434 } });
    P.wall('plant_tall', {});
    P.wall('bench', {});
    P.wall('statue', { scale: 0.7 });
    P.wall('dresser', {});
    P.wall('sofa', { colors: { main: 0x7a2434 } });
    P.wall('plant_tall', {});
    P.picture(3);
    for (let i = 0; i < 2; i++) {
      const f = P.flat(0.7, 1.2);
      if (f) P.lay.posters.push({ ...f, y: 1.95, tex: ['votozero', 'stage'][i] });
    }
  },
  canteen(P) {
    P.run(['fridge', 'kitchen', 'stove', 'kitchen_sink'], { sides: ['n', 'e'], pos: 0.3, colors: { main: 0x9aa09a } });
    const c = P.at('counter', P.cx - 4, P.z0 + 2.9, 0, { gap: 0.1 });
    void c;
    P.at('counter', P.cx - 1.9, P.z0 + 2.9, 0, { gap: -0.02 });
    tables(P, 'dining_table', 4.4, 3.2, 12, 'chair', { skip: (k, i, j) => j === 0 });
    P.wall('vending', { colors: { main: 0x7a5a22 } });
    P.wall('water_cooler', {});
    P.wall('bin', {});
  },
  panels(P) {
    // cabinets with switches: the whole wall, and one row in the middle
    for (const s of ['n', 'w', 'e']) for (let i = 0; i < 8; i++) P.wall('electric_panel', { sides: [s], pos: i / 7, front: 1 });
    const n = Math.floor((P.w - 6) / 0.95);
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) P.at('electric_panel', P.cx + (i - (n - 1) / 2) * 0.92, P.cz + s * 0.2, s > 0 ? 0 : Math.PI, { gap: -0.4 });
    for (let i = 0; i < 6; i++) P.cyl(P.cx, 3.3 + (i % 2) * 0.16, P.z0 + 1.2 + i * 0.3, 0.05, 0.05, P.w - 0.6, [0x5a5f64, 0x8a3a2a, 0x3a5a7a][i % 3], { axis: 'x', met: 150 });
    P.wall('workbench', { sides: ['s'] });
    P.wall('toolbox', { sides: ['s'] });
    P.light(P.cx, 1.8, P.cz + 1.4, 0x40ff80, 2, 'led');
  },
  turbines(P) {
    const n = Math.max(1, Math.floor((P.w - 4) / 8));
    for (let i = 0; i < n; i++) for (const s of P.d > 24 ? [-1, 1] : [0]) {
      const x = P.cx + (i - (n - 1) / 2) * 9.5;
      const z = P.cz + s * P.d * 0.24;
      const t = P.at('turbine', x, z, 0, { gap: 0.6 });
      if (t) turbine(P, x, z);
    }
    // yellow lines on the floor around the machines
    for (const s of [-1, 1]) P.box(P.cx + s * (P.w / 2 - 1.9) - 0.06, 0, P.z0 + 1.8, P.cx + s * (P.w / 2 - 1.9) + 0.06, 0.008, P.z1 - 1.8, 0xb08a20, 'paint');
    // crane under the roof
    P.box(P.x0, 6.9, P.cz - 0.5, P.x1, 7.5, P.cz - 0.2, 0xa8842a, 'paint', { met: 80 });
    P.box(P.x0, 6.9, P.cz + 0.2, P.x1, 7.5, P.cz + 0.5, 0xa8842a, 'paint', { met: 80 });
    P.box(P.cx - 1, 6.5, P.cz - 0.6, P.cx + 0.6, 7, P.cz + 0.6, 0x5a4a20, 'paint', { met: 90 });
    P.cyl(P.cx - 0.2, 5.6, P.cz, 0.03, 0.03, 2, 0x2a2c30, { met: 200 });
    P.wall('electric_panel', {});
    P.wall('electric_panel', {});
    P.wall('generator', {});
    P.wall('barrel', { colors: { main: 0x8a6a2a } });
    P.wall('toolbox', {});
    P.wall('barrel', { colors: { main: 0x8a6a2a } });
  },
  workshop(P) {
    for (let i = 0; i < 3; i++) P.wall('workbench', { sides: ['n'], pos: i / 2, front: 1 });
    P.at('car_lift', P.cx - 3, P.cz + 1.4, 0, { gap: 0.7 });
    P.at('steel_table', P.cx + 3.6, P.cz + 1, 0, { gap: 0.8 });
    P.box(P.cx + 2.65, 0.78, P.cz + 0.58, P.cx + 4.55, 0.9, P.cz + 1.42, 0x5a4a38, 'wood');
    for (const a of [-0.85, 0.85]) for (const b of [-0.34, 0.34]) P.box(P.cx + 3.6 + a - 0.05, 0, P.cz + 1 + b - 0.05, P.cx + 3.6 + a + 0.05, 0.8, P.cz + 1 + b + 0.05, 0x3a4048, 'metal', { met: 150 });
    for (let i = 0; i < 2; i++) P.wall('toolbox', { colors: { red: i ? 0x24507c : 0x7a2620 } });
    P.wall('shelf_metal', {});
    P.wall('shelf_metal', {});
    P.wall('tires', {});
    P.wall('gas_bottle', { colors: { main: 0x7a2a26 } });
    P.wall('barrel', { colors: { main: 0x2f5d7a } });
  },
  boilers(P) {
    for (let i = 0; i < 4; i++) {
      const b = P.wall('boiler', { sides: ['n', 'e'], pos: (i % 3) / 2, front: 1.1 });
      if (!b) continue;
      const [ox, oz] = OUT[b.side];
      P.light(b.x + ox * 0.9, 0.9, b.z + oz * 0.9, 0xff6a20, 4, 'fire');
    }
    for (let i = 0; i < 4; i++) P.cyl(P.cx, 3.9 + (i % 2) * 0.35, P.z0 + 1 + i * 0.45, 0.14, 0.14, P.w - 0.3, i % 2 ? 0x8a4a30 : 0x6a6e70, { axis: 'x', met: 140 });
    P.at('generator', P.cx, P.cz + 2, 0, { gap: 0.8 });
    P.at('barrel', P.cx + 2, P.z1 - 3, 0, { gap: 0.4, colors: { main: 0x5a4030 } });
    P.wall('pallet', {});
    P.wall('barrel', { colors: { main: 0x6a3a22 } });
    P.wall('gas_bottle', { colors: { main: 0x8a6a2a } });
    P.wall('electric_panel', {});
  },
  archive(P) {
    const n = Math.floor((P.w - 1.5) / 2.1);
    for (let i = 0; i < n; i++) P.at('bookshelf', P.x0 + 1.4 + i * 2.1, P.z0 + 1.6, Math.PI / 2, { gap: 0.02 });
    for (const s of ['s', 'w', 'e']) for (let i = 0; i < 8; i++) P.wall('file_cabinet', { sides: [s], pos: i / 7, front: 0.9 });
    workplace(P, {});
    P.wall('crate', {});
  },
  pumps(P) {
    const n = Math.floor((P.w - 3) / 3.4);
    for (let i = 0; i < n; i++) {
      const x = P.x0 + 1.5 + (P.w - 3) * ((i + 0.5) / n);
      const g = P.at('generator', x, P.cz + 0.3, 0, { gap: 0.8 });
      if (!g) continue;
      P.cyl(x - 0.5, 2.3, g.z, 0.11, 0.11, 2.2, 0x3a6a7a, { met: 140 });
      P.cyl(x - 0.5, 1.28, g.z, 0.17, 0.17, 0.08, 0x2a4a56, { met: 160 });
    }
    P.cyl(P.cx, 3.4, P.cz + 0.3, 0.16, 0.16, P.w - 0.3, 0x3a6a7a, { axis: 'x', met: 140 });
    P.cyl(P.cx, 3.1, P.z1 - 0.4, 0.12, 0.12, P.w - 0.3, 0x7a4a2a, { axis: 'x', met: 140 });
    P.wall('electric_panel', { sides: ['w', 'e'] });
    P.wall('workbench', { sides: ['n', 's'] });
    P.wall('barrel', { colors: { main: 0x2f5d7a } });
    P.wall('gas_bottle', {});
    P.wall('toolbox', {});
  },
  control(P) {
    // wall of screens and a curved line of desks
    const [x0, z0] = P.pt('n', P.cx, 0.05);
    if (P.wallFree('n', P.cx, 4.2, 1)) {
      P.box(x0 - 4.3, 1.1, z0 - 0.04, x0 + 4.3, 3.1, z0 + 0.06, 0x14181c, 'flat', { met: 60 });
      for (let i = 0; i < 6; i++) {
        const a = x0 - 3.5 + i * 1.4;
        P.box(a - 0.64, 1.2, z0 + 0.06, a + 0.64, 2.05, z0 + 0.08, [0x1c5a6a, 0x5a4a1a, 0x1c5a3a][i % 3], 'flat', { emi: 26 });
        P.box(a - 0.64, 2.14, z0 + 0.06, a + 0.64, 3, z0 + 0.08, [0x1c5a3a, 0x1c4a6a, 0x5a2a1a][i % 3], 'flat', { emi: 26 });
        for (let k = 0; k < 4; k++) P.box(a - 0.5, 1.35 + k * 0.17, z0 + 0.08, a - 0.5 + 0.25 + P.rnd() * 0.7, 1.39 + k * 0.17, z0 + 0.09, 0xa0e8c8, 'flat', { emi: 30 });
      }
      P.wallTaken('n', P.cx, 4.3);
      P.light(P.cx, 1.9, P.z0 + 1.6, 0x50d0c0, 4, 'screen');
    }
    for (let i = 0; i < 4; i++) {
      const x = P.cx + (i - 1.5) * 2.35;
      const g = P.at('console', x, P.cz + 0.4, Math.PI, { gap: -0.01 });
      if (!g) continue;
      P.box(x - 1.1, 0, g.z - 0.45, x + 1.1, 0.8, g.z + 0.35, 0x4a555c, 'metal', { met: 90 });
      P.box(x - 1.12, 0.8, g.z - 0.47, x + 1.12, 0.86, g.z + 0.45, 0x2a3036, 'flat', { met: 60 });
      for (let k = 0; k < 14; k++) P.box(x - 0.95 + (k % 7) * 0.13, 0.86, g.z + 0.05 + Math.floor(k / 7) * 0.13, x - 0.89 + (k % 7) * 0.13, 0.885, g.z + 0.11 + Math.floor(k / 7) * 0.13, [0xff5040, 0x40ff80, 0xffc040][k % 3], 'flat', { emi: 30 });
      P.put('computer', x + 0.55, 0.86, g.z - 0.1, 0);
      P.put('office_chair', x + 0.2, 0, g.z + 1, Math.PI + 0.3, { colors: { main: 0x22282e } });
      P.top(x, g.z, 0, 0.1, 0.1, 0.865, 'desk');
    }
    P.wall('electric_panel', { sides: ['w', 'e'] });
    P.wall('electric_panel', { sides: ['w', 'e'] });
    P.wall('file_cabinet', {});
    P.wall('file_cabinet', {});
  },
  hall_plant(P) {
    P.wall('barrel', {});
  },
  lobby(P) {
    P.rug(P.cx, P.cz, P.w * 0.55, P.d * 0.5, 0x6a2430);
    const c = P.wall('counter', { sides: ['n'], pos: 0.42, off: 1, front: 1.1 });
    P.wall('counter', { sides: ['n'], pos: 0.58, off: 1, front: 1.1 });
    if (c) {
      P.put('computer', c.x, 1.06, c.z, Math.PI);
      P.hang('kitchen_top', 'n', c.x + 1.4, 1.35, { colors: { main: 0x6a4428 } });
    }
    // lounges
    P.grid(P.w > 40 ? 10 : 7.5, P.w > 40 ? 8 : 6.5, (x, z) => {
      const t = P.at('coffee_table', x, z, 0, { gap: 1 });
      if (!t) return;
      const col = { main: pick(P, [0x6a2a34, 0x3a5a4a, 0x7a5a34]) };
      P.at('sofa', x, z + 1.35, Math.PI, { gap: 0, colors: col });
      P.at('armchair', x - 1.6, z, Math.PI / 2, { gap: 0, colors: col });
      P.at('armchair', x + 1.6, z, -Math.PI / 2, { gap: 0, colors: col });
    });
    if (P.w > 20) for (const [a, b] of [[0.18, 0.25], [0.82, 0.25], [0.18, 0.75], [0.82, 0.75]]) P.at('column', P.x0 + P.w * a, P.z0 + P.d * b, 0, { scale: [1, P.look.H / 3.4, 1], gap: 0.4 });
    P.wall('plant_tall', {});
    P.wall('plant_tall', {});
    P.wall('bookshelf_low', {});
    P.wall('piano', {});
    P.wall('floor_lamp', { front: 0 });
    P.picture(2);
  },
  restaurant(P) {
    const c = P.wall('counter', { sides: ['w'], pos: 0.3, off: 0.9, front: 1 });
    if (c) P.put('register', c.x, 1.06, c.z, -Math.PI / 2);
    P.wall('fridge_display', { sides: ['w'] });
    let k = 0;
    P.grid(5.2, 4.4, (x, z) => {
      const round = k++ % 3 === 1;
      const t = P.at(round ? 'round_table' : 'dining_table', x, z, 0, { gap: 0.7 });
      if (!t) return;
      if (!round) {
        // white cloth
        P.box(x - 0.85, 0.752, z - 0.5, x + 0.85, 0.765, z + 0.5, 0xc8c0ac, 'fabric');
        for (const s of [-1, 1]) P.box(x - 0.85, 0.5, z + s * 0.5 - 0.006, x + 0.85, 0.765, z + s * 0.5 + 0.006, 0xc8c0ac, 'fabric');
      }
      P.chairs(t, 'chair', 'chair', 0.3);
    });
    for (let i = 0; i < 3; i++) P.wall('booth', { sides: ['e', 's'], front: 0.4, colors: { main: 0x4a5a3a } });
    P.wall('dresser', {});
    P.wall('plant_tall', {});
    P.wall('piano', {});
    P.picture(3);
  },
  pastry(P) {
    P.run(['fridge', 'kitchen', 'stove', 'kitchen_sink', 'kitchen', 'fridge'], { sides: ['n', 's'], colors: { main: 0xc8a0a6 } }) || ROOMS.kitchen(P);
    P.grid(4.6, 4.4, (x, z) => {
      const t = P.at('steel_table', x, z + 0.4, 0, { gap: 0.9 });
      if (!t) return;
      P.box(x - 0.95, 0.8, t.z - 0.42, x + 0.95, 0.9, t.z + 0.42, 0xc8beb4, 'plaster');
      P.box(x - 0.85, 0, t.z - 0.34, x + 0.85, 0.8, t.z + 0.34, 0xb08a90, 'paint');
      // a cake forgotten on the table
      P.cyl(x + 0.4, 0.97, t.z, 0.2, 0.2, 0.14, 0xe0c0b8, {});
      P.cyl(x + 0.4, 1.1, t.z, 0.13, 0.13, 0.12, 0xe8d8cc, {});
      P.top(x, t.z, 0, -0.4, 0.1, 0.905, 'counter');
    });
    P.wall('fridge_display', {});
    P.wall('shelf_metal', {});
    P.wall('shelf_metal', {});
    P.wall('counter', { off: 0.8 });
  },
  bedrooms(P) {
    // guest corners on both long sides, divided by partition walls
    const n = Math.max(1, Math.floor(P.w / 7));
    const D = Math.min(6.4, P.d * 0.36);
    for (const side of P.d > 9 ? ['n', 's'] : ['n']) for (let i = 0; i < n; i++) {
      const dir = side === 'n' ? 1 : -1;
      const zw = side === 'n' ? P.z0 : P.z1;
      if (i) {
        const x = P.x0 + (P.w * i) / n;
        const [a, e] = side === 'n' ? [P.z0, P.z0 + D] : [P.z1 - D, P.z1];
        if (!P.free(x - 0.3, a, x + 0.3, e)) continue;
        P.box(x - 0.08, 0, a, x + 0.08, 2.5, e, 0x7a6a52, 'plaster');
        P.box(x - 0.1, 2.5, a, x + 0.1, 2.58, e, 0x3f2a18, 'wood');
        P.box(x - 0.1, 0, a, x + 0.1, 0.14, e, 0x3f2a18, 'wood');
        P.lay.solid('screen', x, (a + e) / 2, 0.16, D, 2.5, 0, P.name);
        P.block(x - 0.3, a, x + 0.3, e, 2.5);
      }
      const c = P.x0 + (P.w * (i + 0.5)) / n;
      const cloth = pick(P, CLOTH);
      const b = P.wall('bed', { sides: [side], pos: (i + 0.5) / n, front: 1, colors: { main: cloth } });
      if (b) {
        for (const s of [-1, 1]) {
          const q = P.at('nightstand', b.x + s * 1.15, zw + dir * 0.25, b.rot, { gap: 0 });
          if (q) P.put('table_lamp', q.x, 0.52, q.z, 0);
        }
        P.rug(b.x, b.z + dir * 1.4, 2.8, 1.7, shadeOf(cloth));
        P.light(b.x + 1.15, 1.1, zw + dir * 0.5, 0xffb870, 1.3, 'fire');
      }
      P.wall('wardrobe', { sides: [side], pos: (i + 0.12) / n, front: 0.7 });
      P.wall(i % 2 ? 'dresser' : 'tv_old', { sides: [side], pos: (i + 0.9) / n, front: 0.7 });
      P.at(i % 3 === 1 ? 'coffee_table' : 'armchair', c + P.w / n / 2 - 1.2, zw + dir * (D - 1), side === 'n' ? 2.4 : 0.8, { colors: { main: cloth } });
    }
    // the hall between the rooms: a long carpet and trolleys
    P.box(P.x0 + 1, 0, P.cz - 1, P.x1 - 1, 0.012, P.cz + 1, 0x5a2430, 'fabric');
    P.wall('bathtub', {});
    P.picture(3);
  },
  banquet(P) {
    // long tables like a wedding, head table on a dais
    P.dais(P.cx - 5, P.z1 - 3.2, P.cx + 5, P.z1 - 0.1, 0.3, 0x7a4a2c, 'planks', 0xa8843a);
    for (const s of [-2.6, 0, 2.6]) P.put('party_table', P.cx + s, 0.3, P.z1 - 1.5, 0, { colors: { main: 0xb8b0a0 } });
    for (const s of [-1, 1]) P.put('candelabra', P.cx + s * 4.5, 0.3, P.z1 - 1.5, 0);
    P.light(P.cx, 2, P.z1 - 2.2, 0xffb060, 5, 'fire');
    const rows = Math.floor((P.d - 7) / 4);
    const cols = Math.floor(P.w / 8.5);
    for (let s = 0; s < cols; s++) for (let j = 0; j < rows; j++) for (const q of [0, 1]) {
      const t = P.at('party_table', P.x0 + (P.w * (s + 0.5)) / cols, P.z0 + 3.2 + j * 5.2 + q * 2.48, Math.PI / 2, { gap: q ? 0 : 0.4, colors: { main: 0x8a2a34 } });
      P.chairs(t, 'chair', 'chair', 0.2);
    }
    P.wall('piano', { sides: ['w', 'e'] });
    P.wall('speaker', { sides: ['w', 'e'] });
    P.wall('counter', { sides: ['n'], off: 0.9 });
    P.wall('plant_tall', {});
    P.wall('plant_tall', {});
    P.picture(3);
  },
  hall_hotel() {},
};

function cage(P, c) {
  const k = 0.68;
  for (const y of [0.05, 2.12]) for (const s of [-k, k]) {
    P.box(c.x - k, y, c.z + s - 0.03, c.x + k, y + 0.06, c.z + s + 0.03, 0x4a4038, 'metal', { met: 170 });
    P.box(c.x + s - 0.03, y, c.z - k, c.x + s + 0.03, y + 0.06, c.z + k, 0x4a4038, 'metal', { met: 170 });
  }
  for (let i = 0; i < 8; i++) for (const s of [-k, k]) {
    const a = -k + (i * 2 * k) / 7;
    P.box(c.x + a - 0.012, 0.05, c.z + s - 0.012, c.x + a + 0.012, 2.15, c.z + s + 0.012, 0x5a5048, 'flat', { met: 190 });
    P.box(c.x + s - 0.012, 0.05, c.z + a - 0.012, c.x + s + 0.012, 2.15, c.z + a + 0.012, 0x5a5048, 'flat', { met: 190 });
  }
  // two eyes in the dark
  const [ox, oz] = OUT[c.side];
  for (const s of [-0.07, 0.07]) P.box(c.x + ox * 0.2 + (ox ? 0 : s) - 0.02, 1.62, c.z + oz * 0.2 + (oz ? 0 : s) - 0.02, c.x + ox * 0.2 + (ox ? 0 : s) + 0.02, 1.66, c.z + oz * 0.2 + (oz ? 0 : s) + 0.02, 0xff3020, 'flat', { emi: 60 });
  P.box(c.x - 0.3, 0.05, c.z - 0.3, c.x + 0.3, 1.45, c.z + 0.3, 0x2a2420, 'fabric');
  P.cyl(c.x, 1.63, c.z, 0.2, 0.2, 0.34, 0x2a2420, { det: 'fabric' });
}

function drawers(P, g) {
  P.box(g.x - g.w / 2, 0, g.z - g.d / 2, g.x + g.w / 2, 2.3, g.z + g.d / 2, 0x7f8a8e, 'paint', { met: 150 });
  const [ox, oz] = OUT[g.side];
  const ax = P.ax(g.side);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) {
    const a = (i - 1) * 0.78;
    const x = g.x + (ax ? a : (ox * g.w) / 2);
    const z = g.z + (ax ? (oz * g.d) / 2 : a);
    const y = 0.42 + r * 0.72;
    P.box(x - (ax ? 0.35 : 0.02), y - 0.3, z - (ax ? 0.02 : 0.35), x + (ax ? 0.35 : 0.02), y + 0.3, z + (ax ? 0.02 : 0.35), 0xa8b2b6, 'paint', { met: 190 });
    P.box(x + ox * 0.04 - (ax ? 0.12 : 0.02), y - 0.02, z + oz * 0.04 - (ax ? 0.02 : 0.12), x + ox * 0.04 + (ax ? 0.12 : 0.02), y + 0.02, z + oz * 0.04 + (ax ? 0.02 : 0.12), 0x3a4246, 'flat', { met: 200 });
  }
}

function turbine(P, x, z) {
  P.box(x - 1.5, 0, z - 4.1, x + 1.5, 0.45, z + 4.1, 0x5c5a52, 'concrete');
  P.cyl(x, 1.75, z - 1.5, 1.35, 1.35, 4.2, 0x4a6e60, { axis: 'z', det: 'paint', met: 90 });
  P.cyl(x, 1.75, z + 2.2, 1.0, 1.0, 2.4, 0x8a8468, { axis: 'z', det: 'paint', met: 120 });
  P.cyl(x, 1.75, z + 3.7, 0.5, 0.5, 0.8, 0x6a6e70, { axis: 'z', met: 200 });
  for (const q of [-3.62, -2.2, -0.8, 0.62]) P.cyl(x, 1.75, z + q, 1.46, 1.46, 0.14, 0x39564b, { axis: 'z', met: 130 });
  for (const s of [-1, 1]) {
    P.box(x + s * 0.7, 0.45, z - 3.2, x + s * 1.2, 1.3, z - 2.7, 0x3a3e3e, 'metal', { met: 120 });
    P.cyl(x + s * 0.95, 4.6, z - 2, 0.22, 0.22, 4, 0x7a4a32, { met: 120 });
    // guard rail
    P.cyl(x + s * 1.66, 1.02, z, 0.025, 0.025, 8.2, 0xb8901e, { axis: 'z', met: 90 });
    P.cyl(x + s * 1.66, 0.56, z, 0.02, 0.02, 8.2, 0xb8901e, { axis: 'z', met: 90 });
    for (let i = 0; i < 5; i++) P.cyl(x + s * 1.66, 0.52, z - 4.05 + i * 2.02, 0.025, 0.025, 1.04, 0xb8901e, { met: 90 });
  }
  for (let i = 0; i < 3; i++) P.box(x - 0.5 + i * 0.4, 3.04, z - 1.6, x - 0.3 + i * 0.4, 3.3, z - 1.4, 0x2a3030, 'flat', { met: 160 });
  P.box(x - 0.16, 1.6, z + 4.12, x + 0.16, 1.9, z + 4.16, 0xff4030, 'flat', { emi: 30 });
  P.light(x, 1.9, z + 4.7, 0xff4030, 2, 'led');
}

// small extra furniture for every corridor of a place
const HALL_SET = {
  hall_plant: ['barrel', 'electric_panel', 'crate', 'toolbox', 'gas_bottle', 'barrel', 'electric_panel', 'pallet'],
  hall_hotel: ['plant_tall', 'dresser', 'sofa', 'bench', 'nightstand', 'plant_tall', 'armchair', 'vending'],
};

/** 1-tile wide ways through a wall, where a steel shutter can close behind you */
export function securityDoorTiles(map) {
  const rows = map.length;
  const cols = map[0].length;
  const out = [];
  for (let r = 2; r < rows - 2; r++) {
    for (let c = 2; c < cols - 2; c++) {
      if (map[r][c] !== '.' || (c <= 4 && r <= 4)) continue;
      const wall = (dc, dr) => map[r + dr][c + dc] === '#';
      const open = (dc, dr) => map[r + dr][c + dc] === '.';
      const horiz = wall(0, -1) && wall(0, 1) && open(-1, 0) && open(1, 0);
      const vert = wall(-1, 0) && wall(1, 0) && open(0, -1) && open(0, 1);
      if (!horiz && !vert) continue;
      // a way into a room, not a point in the middle of a long corridor
      const wide = (cc, rr) => (horiz ? map[rr - 1]?.[cc] === '.' || map[rr + 1]?.[cc] === '.' : map[rr]?.[cc - 1] === '.' || map[rr]?.[cc + 1] === '.');
      if (horiz ? !wide(c - 1, r) || !wide(c + 1, r) : !wide(c, r - 1) || !wide(c, r + 1)) continue;
      out.push({ col: c, row: r, vertical: horiz });
    }
  }
  return out;
}

export function pickSecurityDoors(map) {
  const picked = [];
  for (const t of securityDoorTiles(map)) {
    if (picked.length >= 4) break;
    if (picked.some((p) => Math.hypot(p.col - t.col, p.row - t.row) < 4.5)) continue;
    picked.push(t);
  }
  return picked;
}

const NO_WINDOWS = new Set(['vault', 'morgue', 'arcade', 'parts', 'backstage', 'sound', 'surgery']);
const isHall = (k) => k.startsWith('hall_');

export function buildNightLayout(map, night) {
  const rows = map.length;
  const cols = map[0].length;
  const place = NIGHT_PLACES[night];
  const furniture = [];
  const throwables = [];
  const surfaceSlots = [];
  const medkitWallSlots = [];
  const lay = {
    map, night, rnd: seeded(night * 7919 + 11), props: [], boxes: [], cyls: [], glows: [], posters: [], furniture, slots: surfaceSlots,
    solid(kind, x, z, w, d, h, ry, zone) {
      furniture.push({ kind, x, z, ry, zone, hx: w / 2, hz: d / 2, h });
    },
    prop(type, x, z, ry, zone, y = 0, surface = 'floor') {
      throwables.push({ id: `prop_${throwables.length}`, type, x, y, z, ry, zone, surface });
    },
  };

  // ---- rooms ---------------------------------------------------------------
  const rooms = NIGHT_ROOMS[night].map((z) => new Room(lay, z));
  const zones = rooms.map((q) => ({ name: q.name, theme: q.kind, c1: q.c1, r1: q.r1, c2: q.c2, r2: q.r2, col: (q.c1 + q.c2) / 2, row: (q.r1 + q.r2) / 2, cam: q.cam }));
  const roomAt = (c, r) => rooms.find((q) => c >= q.c1 && c <= q.c2 && r >= q.r1 && r <= q.r2) || null;
  const getZoneForTile = (c, r) => roomAt(c, r)?.name || 'CORRIDOIO';
  // the desk of the guards is always there
  surfaceSlots.push({ x: 10.48, y: 0.895, z: 5.5, ry: 0, kind: 'desk', zone: 'UFFICIO', used: false }, { x: 9.88, y: 0.895, z: 5.45, ry: 0.2, kind: 'desk', zone: 'UFFICIO', used: false });

  const lockers = [];
  const locker = (P, o = {}) => {
    const g = P.wall('LOCKER', { front: 1.1, ...o });
    if (g) lockers.push({ id: lockers.length, x: g.x, z: g.z, ry: g.rot });
    return g;
  };
  // the big things first, then a hiding place in every room, then what hangs on the walls
  const early = new Set(['changing', 'storage', 'archive', 'panels']);
  for (const P of rooms) {
    if (early.has(P.kind) && P.w * P.d > 60) locker(P);
    ROOMS[P.kind]?.(P);
    const set = HALL_SET[P.kind];
    if (set) {
      const n = Math.min(set.length, Math.floor(Math.max(P.w, P.d) / 5.5));
      for (let i = 0; i < n; i++) P.wall(set[(i + P.c1) % set.length], { pos: (i + 0.5) / n, front: 0.4, colors: { main: [0x6a5a2a, 0x2f4d5a, 0x6a2f2a][i % 3] } });
      if (P.kind === 'hall_hotel') P.picture(Math.floor(P.w / 12));
    }
  }
  const lockerMax = Math.min(12, 6 + night);
  const order = rooms.slice(1).sort((a, b) => b.w * b.d - a.w * a.d);
  for (let round = 0; round < 3; round++) for (const P of order) if (lockers.length < lockerMax) locker(P);

  // ---- extinguishers and first aid boxes on the walls ------------------------
  const wallBox = (P, kind) => {
    const f = P.flat(0.4, 0.5);
    if (!f) return null;
    const [x, z] = P.pt(f.side, f.a, 0.11);
    furniture.push({ kind, x, z, ry: f.rot, zone: P.name, hx: 0.1, hz: 0.1, h: 0, thin: true });
    const [ox, oz] = OUT[f.side];
    return { x: x + ox * 0.03, z: z + oz * 0.03, ry: f.rot };
  };
  let ext = 0;
  for (const P of lay.rnd() < 2 ? order : []) {
    if (ext >= 4 + night * 2) break;
    const s = wallBox(P, 'extinguisher_slot');
    if (!s) continue;
    ext++;
    lay.prop('extinguisher', s.x, s.z, s.ry, P.name, 0.86, 'wall_slot');
  }
  const medOrder = [...rooms.filter((q) => isHall(q.kind)), ...order];
  for (const P of medOrder) {
    if (medkitWallSlots.length >= 2 + Math.ceil(night / 2)) break;
    if (medkitWallSlots.some((m) => m.zone === P.name)) continue;
    const s = wallBox(P, 'medkit_slot');
    if (s) medkitWallSlots.push({ x: s.x, y: 1.15, z: s.z, ry: s.ry, zone: P.name, used: false });
  }

  // ---- windows on the outer walls: the moon comes in ------------------------
  const windows = [];
  for (const P of rooms) {
    if (NO_WINDOWS.has(P.kind)) continue;
    for (const [side, out] of [['n', P.r1 === 1], ['s', P.r2 === rows - 2], ['w', P.c1 === 1], ['e', P.c2 === cols - 2]]) {
      if (!out) continue;
      const n = Math.max(1, Math.floor(P.len(side) / 5));
      const base = P.ax(side) ? P.x0 : P.z0;
      for (let i = 0; i < n; i++) {
        const mid = base + (P.len(side) * (i + 0.5)) / n;
        for (const off of [0, 0.6, -0.6, 1.2, -1.2]) {
          const a = mid + off;
          if (!P.wallFree(side, a, 0.95, 1.05)) continue;
          const [x, z] = P.pt(side, a, 0);
          const top = Math.min(P.look.H - 0.75, 4.4);
          P.wallTaken(side, a, 0.95);
          windows.push({ side, x, z, y0: 1.1, y1: Math.max(2.7, top), w: 1.6, kind: P.kind, broken: lay.rnd() < 0.25 });
          const [ox, oz] = OUT[side];
          lay.glows.push({ x: x + ox * 1.2, y: 2, z: z + oz * 1.2, color: 0x6f94d8, power: 2.4, type: 'moon' });
          break;
        }
      }
    }
  }

  // ---- doorways: a real door frame where a room opens on a corridor ---------
  const shutters = new Set(pickSecurityDoors(map).map((d) => `${d.col},${d.row}`));
  const doorways = [];
  const signs = [];
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      const ch = map[r][c];
      if (ch === '#' || roomAt(c, r)) continue;
      const vert = map[r][c - 1] === '#' && map[r][c + 1] === '#'; // you walk north-south
      const horiz = map[r - 1][c] === '#' && map[r + 1][c] === '#';
      if (!vert && !horiz) continue;
      const A = vert ? roomAt(c, r - 1) : roomAt(c - 1, r);
      const B = vert ? roomAt(c, r + 1) : roomAt(c + 1, r);
      const x = (c + 0.5) * TILE;
      const z = (r + 0.5) * TILE;
      for (const [me, other, s] of [[A, B, 1], [B, A, -1]]) {
        if (!me || isHall(me.kind)) continue;
        if (other && !isHall(other.kind) && s < 0 && ch === 'V') continue;
        signs.push({ text: me.name, x: x + (vert ? 0 : s * 2.03), z: z + (vert ? s * 2.03 : 0), y: ch === 'V' ? 2.9 : 3.42, rot: vert ? (s > 0 ? 0 : Math.PI) : s > 0 ? Math.PI / 2 : -Math.PI / 2 });
      }
      if (ch !== '.' || shutters.has(`${c},${r}`) || (!A && !B)) continue;
      // the frame stands on the side of the corridor
      const s = !B || isHall(B.kind) || (A && !isHall(A.kind)) ? 1 : -1;
      const dz = vert ? s * 1.86 : 0;
      const dx = vert ? 0 : s * 1.86;
      doorways.push({ x: x + dx, z: z + dz, vert, inward: -s, kind: (s > 0 ? A : B)?.kind || place.hall, col: c, row: r });
      for (const k of [-1, 1]) lay.solid('frame', x + dx + (vert ? k * 1.64 : 0), z + dz + (vert ? 0 : k * 1.64), vert ? 0.72 : 0.24, vert ? 0.24 : 0.72, 3.8, 0, getZoneForTile(c, r));
    }
  }
  const exit = map.findIndex((row) => row.includes('E'));
  if (exit > 0) signs.push({ text: 'USCITA', exit: true, x: (map[exit].indexOf('E') + 0.5) * TILE, z: exit * TILE - 0.05, y: 3.42, rot: Math.PI });

  // ---- lamps ----------------------------------------------------------------
  const lamps = [];
  const covered = new Set();
  for (const P of rooms) {
    const S = P.look.lamp === 'chandelier' ? 10 : 7.5;
    const nx = Math.max(1, Math.round(P.w / S));
    const nz = Math.max(1, Math.round(P.d / S));
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) lamps.push({ x: P.x0 + (P.w * (i + 0.5)) / nx, z: P.z0 + (P.d * (j + 0.5)) / nz, H: P.look.H, type: P.look.lamp, along: P.w >= P.d });
    for (let r = P.r1; r <= P.r2; r++) for (let c = P.c1; c <= P.c2; c++) covered.add(`${c},${r}`);
  }
  for (let r = 1; r < rows - 1; r++) for (let c = 1; c < cols - 1; c++) if (map[r][c] === '.' && !covered.has(`${c},${r}`) && (r * 2 + c) % 4 === 0) lamps.push({ x: (c + 0.5) * TILE, z: (r + 0.5) * TILE, H: 3.8, type: LOOKS[place.hall].lamp, along: true });

  // ---- things left on the floor ----------------------------------------------
  const FLOOR = { storage: ['crate', 'toolbox', 'bottle'], parts: ['toolbox', 'monitor', 'crate'], workshop: ['toolbox', 'crate'], arcade: ['speaker', 'bottle'], sound: ['speaker', 'monitor'], library: ['books', 'books'], archive: ['books', 'crate'], kitchen: ['bottle', 'trashbin'], dining: ['bottle', 'pizza_stack', 'speaker'], backstage: ['speaker', 'crate'], music: ['speaker', 'books'] };
  for (const P of rooms) {
    const set = FLOOR[P.kind] || (isHall(P.kind) ? ['trashbin', 'bottle'] : ['trashbin', 'books', 'bottle']);
    const n = Math.min(4, 1 + Math.floor((P.w * P.d) / 130));
    for (let i = 0; i < n; i++) {
      const s = P.spot(0.35);
      if (!s) continue;
      P.block(s[0] - 0.35, s[1] - 0.35, s[0] + 0.35, s[1] + 0.35, 0.4);
      lay.prop(set[i % set.length], s[0], s[1], lay.rnd() * 6.28, P.name);
    }
  }

  // ---- what can be picked up: on tables, shelves and in the wall boxes -------
  const claimSurfaceSlots = (preferredKinds, count, seedOffset = 0, preferredZones = null) => {
    const picked = [];
    const tryList = (pool) => {
      if (!pool.length || picked.length >= count) return;
      const stride = Math.max(1, Math.floor(pool.length / Math.max(1, count - picked.length + 1)));
      let idx = seedOffset % pool.length;
      for (let step = 0; step < pool.length && picked.length < count; step++) {
        const s = pool[(idx + step * stride) % pool.length];
        if (!s.used && !picked.some((p) => Math.hypot(p.x - s.x, p.z - s.z) < 2.2)) {
          s.used = true;
          picked.push(s);
        }
      }
    };
    if (preferredZones) {
      tryList(surfaceSlots.filter((s) => !s.used && preferredKinds.includes(s.kind) && preferredZones.includes(s.zone)));
    }
    tryList(surfaceSlots.filter((s) => !s.used && preferredKinds.includes(s.kind)));
    tryList(surfaceSlots.filter((s) => !s.used));
    return picked;
  };

  const batCount = 4 + night;
  const coffeeCount = 4 + Math.floor(night / 2);
  const ammoCount = 4 + night * 2;
  const medkitCount = 3 + night;

  // COFFEES -> on party tables, restaurant counters, school/security desks, and benches!
  const coffeeSurfaces = claimSurfaceSlots(
    ['counter', 'tabletop', 'desk', 'bench'],
    coffeeCount,
    night * 17 + 1,
    ['UFFICIO', 'SALA FESTE ZIO BENNI', 'MENSA OPERAI', 'RISTORANTE DIDATTICO', 'ACCETTAZIONE']
  );
  const coffees = coffeeSurfaces.map((s, i) => ({
    id: i,
    x: s.x,
    y: s.y,
    z: s.z,
    ry: s.ry,
    surface: s.kind,
  }));

  // BATTERIES -> on desks, lab benches, storage shelves, filing cabinets, hall benches!
  const batSurfaces = claimSurfaceSlots(
    ['desk', 'lab', 'shelf', 'cabinet', 'bench', 'counter'],
    batCount,
    night * 11 + 3
  );
  const bats = batSurfaces.map((s, i) => ({
    id: i,
    x: s.x,
    y: s.y,
    z: s.z,
    ry: s.ry,
    surface: s.kind,
  }));

  // MEDKITS -> inside real Wall First-Aid Cabinets FIRST, then on lab benches, desks & shelves!
  const medkits = [];
  for (const mw of medkitWallSlots) {
    if (medkits.length >= medkitCount) break;
    mw.used = true;
    medkits.push({
      id: medkits.length,
      x: mw.x,
      y: mw.y,
      z: mw.z,
      ry: mw.ry,
      surface: 'wall_slot',
    });
  }
  if (medkits.length < medkitCount) {
    const extraMeds = claimSurfaceSlots(['lab', 'shelf', 'desk', 'bench', 'tabletop'], medkitCount - medkits.length, night * 29 + 5);
    extraMeds.forEach((s) => {
      medkits.push({
        id: medkits.length,
        x: s.x,
        y: s.y,
        z: s.z,
        ry: s.ry,
        surface: s.kind,
      });
    });
  }

  // AMMO CRATES -> on storage shelves, lab benches, counters, desks, and neatly by walls!
  const ammoSurfaces = claimSurfaceSlots(['shelf', 'lab', 'counter', 'bench', 'desk', 'tabletop'], ammoCount, night * 23 + 2);
  const ammos = ammoSurfaces.map((s, i) => ({
    id: i,
    x: s.x,
    y: s.y,
    z: s.z,
    ry: s.ry,
    surface: s.kind,
  }));


  // things to throw lie on the tops that are still free
  const LOOSE = {
    tabletop: ['bottle', 'pizza_stack', 'cake', 'bottle', 'lamp'],
    counter: ['pizza_stack', 'bottle', 'monitor', 'cake'],
    desk: ['books', 'lamp', 'bottle', 'books'],
    lab: ['bottle', 'toolbox', 'books', 'bottle'],
    shelf: ['toolbox', 'books', 'bottle', 'vase'],
    cabinet: ['vase', 'lamp', 'books'],
    bench: ['books', 'bottle'],
  };
  const freeTops = surfaceSlots.filter((s) => !s.used);
  const want = Math.max(8, Math.min(60 + night * 12, Math.floor(freeTops.length * 0.55)));
  const step = Math.max(1, freeTops.length / want);
  for (let k = 0; k < want; k++) {
    const s = freeTops[Math.floor(k * step)];
    if (!s || s.used) continue;
    s.used = true;
    const pool = LOOSE[s.kind] || LOOSE.desk;
    lay.prop(pool[(k + night) % pool.length], s.x, s.z, s.ry + (lay.rnd() - 0.5) * 0.7, s.zone, s.y, s.kind);
  }

  // Every throwable is synced and drawn on its own: the ones over the budget become fixed decor.
  const decor = [];
  const budget = Math.min(throwables.length, 110 + night * 12);
  if (throwables.length > budget) {
    const kept = [];
    let acc = 0;
    for (const t of throwables) {
      if (t.surface === 'wall_slot') {
        kept.push(t);
        continue;
      }
      acc += budget / throwables.length;
      if (acc >= 1 - 1e-9) {
        acc -= 1;
        kept.push(t);
      } else decor.push({ type: t.type, x: t.x, y: t.y, z: t.z, ry: t.ry, zone: t.zone });
    }
    throwables.length = 0;
    kept.forEach((t, i) => throwables.push({ ...t, id: `prop_${i}` }));
  }

  // more supplies for big squads: free tops first, then free spots on the floor
  const supplyPool = [
    ...surfaceSlots.filter((s) => !s.used).map((s) => ({ x: s.x, y: s.y, z: s.z, ry: s.ry, surface: s.kind })),
    ...medkitWallSlots.filter((s) => !s.used).map((s) => ({ x: s.x, y: s.y, z: s.z, ry: s.ry, surface: 'wall_slot' })),
  ];
  for (const P of rooms) for (let i = 0; i < 2 + Math.floor((P.w * P.d) / 200); i++) {
    const s = P.spot(0.3);
    if (s) supplyPool.push({ x: s[0], y: 0, z: s[1], ry: 0, surface: 'wall_floor' });
  }

  // ---- cameras ---------------------------------------------------------------
  const openTiles = [];
  for (let r = 1; r < rows - 1; r++) for (let c = 1; c < cols - 1; c++) if (map[r][c] === '.') openTiles.push({ col: c, row: r });
  const raySightScore = (col, row, dirX, dirZ) => {
    let steps = 0;
    for (let s = 1; s <= 10; s++) {
      const nc = col + Math.round(dirX * s);
      const nr = row + Math.round(dirZ * s);
      if (nr <= 0 || nr >= rows - 1 || nc <= 0 || nc >= cols - 1) break;
      const ch = map[nr][nc];
      if (ch === '#') break;
      steps += ch === '.' || ch === 'a' ? 1 : 0.6;
    }
    return steps;
  };
  const pickBestYawForTile = (col, row) => {
    // Three.js camera looks down -Z when yaw=0 -> forward = (-sin(yaw), -cos(yaw))
    const dirs = [
      { yaw: 0, dx: 0, dz: -1 },
      { yaw: Math.PI, dx: 0, dz: 1 },
      { yaw: Math.PI / 2, dx: -1, dz: 0 },
      { yaw: -Math.PI / 2, dx: 1, dz: 0 },
      { yaw: Math.PI / 4, dx: -0.71, dz: -0.71 },
      { yaw: -Math.PI / 4, dx: 0.71, dz: -0.71 },
      { yaw: (3 * Math.PI) / 4, dx: -0.71, dz: 0.71 },
      { yaw: (-3 * Math.PI) / 4, dx: 0.71, dz: 0.71 },
    ];
    let best = dirs[0];
    let bestScore = -1;
    for (const d of dirs) {
      const sc = raySightScore(col, row, d.dx, d.dz);
      if (sc > bestScore) {
        bestScore = sc;
        best = d;
      }
    }
    return best;
  };
  const makeCamAt = (id, name, targetCol, targetRow) => {
    // Snap to closest open '.' tile with best visibility
    let bestTile = null;
    let bestMetric = -999;
    for (const t of openTiles) {
      const dist = Math.hypot(t.col - targetCol, t.row - targetRow);
      if (dist > 6) continue;
      const sight = pickBestYawForTile(t.col, t.row);
      const sightLen = raySightScore(t.col, t.row, sight.dx, sight.dz);
      const metric = sightLen * 1.4 - dist * 1.65;
      if (metric > bestMetric) {
        bestMetric = metric;
        bestTile = { col: t.col, row: t.row, yaw: sight.yaw, dx: sight.dx, dz: sight.dz };
      }
    }
    if (!bestTile) {
      const fb = openTiles[Math.min(openTiles.length - 1, Math.floor(openTiles.length * 0.5))] || { col: 5, row: 2 };
      const sight = pickBestYawForTile(fb.col, fb.row);
      bestTile = { col: fb.col, row: fb.row, yaw: sight.yaw, dx: sight.dx, dz: sight.dz };
    }
    // Mount slightly offset toward the back of the tile (away from look direction) for wide framing without wall clipping
    const cx = (bestTile.col + 0.5) * TILE - bestTile.dx * 0.75;
    const cz = (bestTile.row + 0.5) * TILE - bestTile.dz * 0.75;
    return {
      id,
      name,
      x: cx,
      y: 3.18,
      z: cz,
      yaw: bestTile.yaw,
      pitch: -0.24,
      zone: getZoneForTile(bestTile.col, bestTile.row),
    };
  };

  const cctvs = zones.filter((z) => z.cam).sort((a, b) => (b.c2 - b.c1 + 1) * (b.r2 - b.r1 + 1) - (a.c2 - a.c1 + 1) * (a.r2 - a.r1 + 1)).slice(0, 6)
    .map((z, i) => makeCamAt(i, `CAM-0${i + 1} ${z.name}`, Math.round(z.col), Math.round(z.row)));

  // ---- grates in the ceiling: they come down from there ----------------------
  const near = (c, r) => {
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if ('RBGEVaF'.includes(map[r + b]?.[c + a] || '#')) return true;
    return false;
  };
  const cand = openTiles.filter((t) => !(t.col <= 4 && t.row <= 4) && !near(t.col, t.row) && (roomAt(t.col, t.row)?.look.H || 3.8) === 3.8);
  const vents = [];
  for (let i = 0, k = night * 61 + 7; i < cand.length * 2 && vents.length < 6 + night * 2; i++, k += 17) {
    const t = cand[k % cand.length];
    if (!vents.some((v) => Math.hypot(v.col - t.col, v.row - t.row) < 3.2)) vents.push(t);
  }
  const ceilingVents = vents.map((t, i) => ({ id: `cvent_${i}`, col: t.col, row: t.row, x: (t.col + 0.5) * TILE, z: (t.row + 0.5) * TILE, zone: getZoneForTile(t.col, t.row) }));

  // ---- how every tile looks and sounds ---------------------------------------
  const tiles = [];
  for (let r = 1; r < rows; r++) for (let c = 1; c < cols; c++) {
    const ch = map[r][c];
    if (ch === '#') continue;
    let kind = roomAt(c, r)?.kind;
    if (!kind) {
      // a way in belongs to the room, the rest to the corridor
      const n = [roomAt(c, r - 1), roomAt(c, r + 1), roomAt(c - 1, r), roomAt(c + 1, r)].filter(Boolean);
      kind = n.length <= 2 ? n.find((q) => !isHall(q.kind))?.kind : null;
      kind = kind || place.hall;
      tiles.push({ col: c, row: r, ch, kind, H: 3.8, surface: ch === 'V' ? 'metal' : LOOKS[kind].step });
    } else tiles.push({ col: c, row: r, ch, kind, H: LOOKS[kind].H, surface: LOOKS[kind].step });
  }
  // tiles where the middle is taken by furniture: the professors walk around them
  const busy = new Set();
  for (const f of furniture) {
    if (f.thin || f.kind === 'frame') continue;
    for (let r = Math.floor((f.z - f.hz) / TILE); r <= Math.floor((f.z + f.hz) / TILE); r++) for (let c = Math.floor((f.x - f.hx) / TILE); c <= Math.floor((f.x + f.hx) / TILE); c++) {
      if (Math.abs((c + 0.5) * TILE - f.x) < f.hx + 0.45 && Math.abs((r + 0.5) * TILE - f.z) < f.hz + 0.45) busy.add(`${c},${r}`);
    }
  }
  return {
    zones, lockers, bats, coffees, ammos, medkits, throwables, decor, furniture, supplyPool, cctvs, ceilingVents, busy,
    floorSurfaces: tiles.map((t) => ({ col: t.col, row: t.row, surface: t.surface })),
    look: { night, place, tiles, props: lay.props, boxes: lay.boxes, cyls: lay.cyls, glows: lay.glows, posters: lay.posters, windows, doorways, signs, lamps },
  };
}
