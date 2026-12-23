// ============================================================================
// CALVANICO ROYALE — the architect. Buildings are drawn as little floor plans
// (one letter per 5 x 5 m tile, one storey = 3.75 m, the same grid players build
// on). Walls, doorways, windows, stairs, floors, roofs and the furniture of
// every room follow from the plan. Mixed into RoyaleIsland.
//   S stairs  h hall  l living  k kitchen  d dining  b bedroom  c bathroom
//   o office  m meeting  e lobby  p shop  r store room  a classroom  y gym
//   w workshop  u church  i pizzeria  z pizza kitchen  q arcade  f barn
//   v warehouse  n machine room  t stage / theatre  j bar
// Upper case = another room of the same kind.
// ============================================================================
import * as THREE from 'three';
import { DET, F_ALL, F_PX, F_NX, F_PY, F_NY, F_PZ, F_NZ } from './royale_batch.js';
import { PROP_DIMS } from './props_dims.js';

export const TILE = 5;
export const LH = 3.75;
const T = 0.26; // outer wall
const TI = 0.16; // inner wall
const SL = 0.25; // slab

export const PLANS = {
  cottage: [['lk', 'lb']],
  cottage2: [['kll', 'cbb']],
  cabin: [['lb', 'lc']],
  bungalow: [['llk', 'bbc']],
  villa: [['Sll', 'hkk'], ['Sbb', 'hcB']],
  farmhouse: [['Sll', 'hll', 'hkk'], ['Sbb', 'hBB', 'hcc']],
  flats: [['Shrr', 'hhpp', 'hhpp'], ['Shbb', 'kkcC', 'llBB'], ['Shbb', 'kkcC', 'llBB'], ['Shbb', 'kkcC', 'llBB']],
  office: [['See', 'hee', 'hee'], ['Soo', 'hoo', 'hmm'], ['SOo', 'hOo', 'hcr'], ['Smm', 'hoo', 'hoo'], ['Soo', 'hoo', 'hmm']],
  tower: [['Sjj', 'hjj', 'hjj'], ['Sll', 'hkk', 'hbc'], ['Soo', 'hoo', 'hmm'], ['Sbb', 'hll', 'hck'], ['Soo', 'hoo', 'hrc'], ['Sll', 'hkk', 'hbc']],
  shop: [['Sr', 'pp', 'pp'], ['Sc', 'kb', 'll']],
  bar: [['Sr', 'jj', 'jj'], ['Sc', 'bb', 'll']],
  pizzeria: [['Szzz', 'hiii', 'hiii'], ['SooR', 'hqqq', 'hqqq']],
  cinema: [['Seep', 'heep', 'tttt'], ['Soor', 'hqqq', 'hqqq']],
  townhall: [['Seeo', 'heeo', 'heeO'], ['Soom', 'hoom', 'hhhm'], ['Sbbo', 'hbbo', 'hrco']],
  school: [['aaAASyy', 'hhhhhyy', 'ccOOhyy'], ['aaAASoo', 'hhhhhoo', 'AAaahrr']],
  church: [['uuu', 'uuu', 'uuu', 'uuu']],
  barn: [['ffff', 'ffff', 'ffff']],
  warehouse: [['vvvv', 'vvvv', 'vvvv']],
  garage: [['wwwwo', 'wwwwo', 'wwwwr']],
  hut: [['r']],
  station: [['pp', 'pr']],
  control: [['nnn', 'oor']],
  keep: [['Shee', 'hhee', 'hhee'], ['Sbbo', 'hbbo', 'hlll'], ['Srrr', 'hvvv', 'hvvv']],
  portable: [['oc']],
};

// what covers the floor of every room: [pattern, colour]
const FLOOR = {
  h: [DET.ceramic, 0xc9b79c], S: [DET.ceramic, 0xc9b79c], l: [DET.parquet, 0x9a6b42], k: [DET.ceramic, 0xd8d2c4], d: [DET.parquet, 0x9a6b42], b: [DET.parquet, 0xa87b50], c: [DET.ceramic, 0x9fc3cc],
  o: [DET.fabric, 0x5c6672], m: [DET.fabric, 0x5a4a4a], e: [DET.ceramic, 0xe1d9c8], p: [DET.ceramic, 0xe6e0d2], r: [DET.concrete, 0x9b978e], a: [DET.parquet, 0xb08a5e], y: [DET.parquet, 0xc98f4e],
  w: [DET.concrete, 0x8b8983], u: [DET.ceramic, 0xcdb79c], i: [DET.ceramic, 0xc8553c], z: [DET.ceramic, 0xe6e4de], q: [DET.fabric, 0x3b2a57], f: [DET.dirt, 0x9a7a52], v: [DET.concrete, 0x95938c], n: [DET.concrete, 0x7d7f80], t: [DET.fabric, 0x6b2229], j: [DET.parquet, 0x6b4327],
};
const WALLIN = { l: 0xe9dcc2, k: 0xe4e2d6, b: 0xcfd9e0, c: 0xd5e6e8, o: 0xdfe2e3, m: 0xd8cfc0, e: 0xeee6d6, p: 0xf1ece0, a: 0xe8e3b8, y: 0xd9d5c9, w: 0xc3c6c8, u: 0xf2ead9, i: 0xf0dcb4, z: 0xeeeeea, q: 0x4a3568, v: 0xbfc0bc, n: 0xa9adae, t: 0x5a2228, j: 0xc99f6a, f: 0xa5744a, h: 0xe8dfcd, r: 0xc9c5ba, d: 0xe3d3b4 };
const typeOf = (c) => (c === 'S' ? 'h' : c.toLowerCase());
// rooms that flow into each other without a wall
const OPEN = new Set(['kl', 'lk', 'dk', 'kd', 'ld', 'dl']);

const PALETTE = [0xe8c98f, 0xe2a878, 0xd08a62, 0xf1e2c3, 0xdf9a86, 0xe3cd85, 0xc3d0ab, 0xf3eee3, 0xc9b594, 0x9dbac8, 0xcf8463];
const SHUTTER = [0x2f5d46, 0x35536e, 0x6b3a2a, 0x4a4f4a, 0x7a2f2a];
const TILES = [0xb25a3c, 0xa24b34, 0xb86d48, 0x8d4632];
const METALS = new Set(['fridge', 'stove', 'lockers', 'file_cabinet', 'shelf_metal', 'toolbox', 'generator', 'electric_panel', 'boiler', 'barrel', 'car_lift', 'gas_bottle', 'gurney', 'vending', 'washer', 'arcade', 'claw', 'fridge_display', 'speaker', 'street_lamp', 'road_lamp', 'traffic_light', 'bin', 'dumpster', 'hydrant', 'mailbox', 'phone_booth', 'signpost', 'container', 'gas_pump', 'water_tower', 'swing', 'slide', 'ac_unit', 'dish', 'antenna', 'bunk', 'radiator', 'pipes', 'monitor', 'drums', 'computer', 'extinguisher', 'candelabra', 'kitchen_sink', 'jukebox']);
const STONES = new Set(['toilet', 'basin', 'bathtub', 'pizza_oven', 'fireplace', 'altar', 'column', 'tomb1', 'tomb2', 'tomb3', 'statue', 'fountain', 'planter', 'barrier', 'chimney', 'well', 'rock1', 'rock2', 'rock3', 'rock4']);

export const HouseMixin = {
  /** a Blender prop as a breakable piece with its own collision */
  put(part, x, y, z, rot = 0, o = {}) {
    const d = PROP_DIMS[part];
    const s = Array.isArray(o.scale) ? o.scale : [o.scale || 1, o.scale || 1, o.scale || 1];
    const kind = o.kind || (METALS.has(part) ? 'metal' : STONES.has(part) ? 'stone' : 'furn');
    const p = this.piece(kind, o.tone || (kind === 'metal' ? 0x7d858d : kind === 'stone' ? 0xc4bdb0 : 0x8a5f3a), () => {
      this.batch.model(o.layer || 'detail', part, x, y, z, rot, s, o.colors, o.det);
      if (o.also) o.also();
      if (o.solid !== false) {
        const c = Math.abs(Math.cos(rot));
        const q = Math.abs(Math.sin(rot));
        const mx = (((d[0] + d[3]) / 2) * Math.cos(rot) * s[0]) + (((d[2] + d[5]) / 2) * Math.sin(rot) * s[2]);
        const mz = (-((d[0] + d[3]) / 2) * Math.sin(rot) * s[0]) + (((d[2] + d[5]) / 2) * Math.cos(rot) * s[2]);
        const k = o.shrink || 1;
        const hx = (((d[3] - d[0]) / 2) * s[0] * c + ((d[5] - d[2]) / 2) * s[2] * q) * k;
        const hz = (((d[3] - d[0]) / 2) * s[0] * q + ((d[5] - d[2]) / 2) * s[2] * c) * k;
        this.addBox(x + mx - hx, y + Math.max(0, d[1] * s[1]), z + mz - hz, x + mx + hx, y + Math.min(d[4] * s[1], o.top || 99), z + mz + hz);
      }
    }, { hp: o.hp || (kind === 'stone' ? 220 : kind === 'metal' ? 110 : 60), level: o.level || 0 });
    if (o.on) o.on.push(p.id);
    return p;
  },

  /**
   * Building from a floor plan. (x0,z0) = north-west corner.
   * opts: y (floor), doors ['n','s','e','w'], floors (repeat/limit), tall (storeys per level), color, det, trim, roof 'flat'|'gable',
   * shop (sign index), awning, garage (side with a big opening), roofStairs, chest
   */
  house(x0, z0, plan, opts = {}) {
    const rnd = this.rnd;
    const all = PLANS[plan];
    const nF = opts.floors || all.length;
    const tall = opts.tall || 1;
    const lh = LH * tall;
    const nz = all[0].length;
    const nx = all[0][0].length;
    const W = nx * TILE;
    const D = nz * TILE;
    const x1 = x0 + W;
    const z1 = z0 + D;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const color = opts.color ?? PALETTE[Math.floor(rnd() * PALETTE.length)];
    const det = opts.det ?? DET.plaster;
    const trim = opts.trim ?? 0xe9e4d8;
    const st = { id: this.structures.length, pieces: [], x0, x1, z0, z1, floors: nF, fh: lh, slabs: new Map(), carry: new Map() };
    const gy = opts.y ?? this.heightAt(cx, cz);
    let minG = gy;
    for (const [a, b] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) minG = Math.min(minG, this.heightAt(a, b));
    const base = gy + (opts.lift ?? 0.18);
    st.base = base;
    this.structures.push(st);
    this._struct = null;
    const B = this.batch;
    const S = { nx, nz, x0, z0, x1, z1, cx, cz, st, base, lh, color, det, trim, opts, tall, shutter: SHUTTER[Math.floor(rnd() * SHUTTER.length)], plinth: opts.plinth ?? 0x9b958a, tile: opts.tile ?? TILES[Math.floor(rnd() * TILES.length)] };
    // foundation: never breaks, so there is always a floor to stand on
    this.sbox('main', x0 - 0.06, minG - 1.6, z0 - 0.06, x1 + 0.06, base, z1 + 0.06, S.plinth, DET.concrete, { faces: F_PX | F_NX | F_PZ | F_NZ | F_PY });
    this._struct = st;
    const doors = opts.doors || ['s'];
    for (let f = 0; f < nF; f++) {
      const G = all[f < all.length ? f : 1 + ((f - 1) % Math.max(1, all.length - 1))];
      const up = f + 1 < nF ? all[f + 1 < all.length ? f + 1 : 1 + (f % Math.max(1, all.length - 1))] : null;
      const at = (i, j) => (i < 0 || j < 0 || i >= nx || j >= nz ? null : G[j][i]);
      const room = (i, j) => (at(i, j) === 'S' ? 'h' : at(i, j));
      const y0 = base + f * lh;
      const y1 = y0 + lh - SL;
      const isTop = f === nF - 1;
      let stair = null;
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (at(i, j) === 'S') stair = [i, j];
      const climbs = stair && (!isTop || opts.roofStairs);
      // --- rooms: connected tiles with the same letter
      const rooms = [];
      const own = [];
      for (let j = 0; j < nz; j++) {
        for (let i = 0; i < nx; i++) {
          if (own[j * nx + i] !== undefined) continue;
          const c = room(i, j);
          const r = { c, type: typeOf(c), tiles: [], doors: [], wins: [], id: rooms.length };
          const stack = [[i, j]];
          own[j * nx + i] = r.id;
          while (stack.length) {
            const [a, b] = stack.pop();
            r.tiles.push([a, b]);
            for (const [p, q] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]]) {
              if (p < 0 || q < 0 || p >= nx || q >= nz || own[q * nx + p] !== undefined || room(p, q) !== c) continue;
              own[q * nx + p] = r.id;
              stack.push([p, q]);
            }
          }
          rooms.push(r);
        }
      }
      const rid = (i, j) => (i < 0 || j < 0 || i >= nx || j >= nz ? -1 : own[j * nx + i]);
      // --- inner edges: spanning tree of doorways + a few extra ones
      const edges = [];
      for (let j = 0; j < nz; j++) {
        for (let i = 0; i < nx; i++) {
          for (const [ax, p, q] of [[false, i + 1, j], [true, i, j + 1]]) {
            if (p >= nx || q >= nz || rid(i, j) === rid(p, q)) continue;
            const ty = rooms[rid(i, j)].type + rooms[rid(p, q)].type;
            // never a doorway behind the flights of stairs
            const bad = climbs && (at(i, j) === 'S' || at(p, q) === 'S') && (!ax ? this._flightSide(stair, nx) === (at(i, j) === 'S' ? 1 : -1) : false);
            edges.push({ ax, i, j, a: rid(i, j), b: rid(p, q), open: OPEN.has(ty), door: false, bad, w: (ty.includes('h') ? 0 : ty.includes('c') || ty.includes('r') ? 2 : 1) + rnd() * 0.5 });
          }
        }
      }
      const link = rooms.map((_, i) => i);
      const find = (a) => (link[a] === a ? a : (link[a] = find(link[a])));
      for (const e of edges) if (e.open) link[find(e.a)] = find(e.b);
      for (const e of edges.slice().sort((a, b) => a.w - b.w)) {
        if (e.open || e.bad) continue;
        if (find(e.a) !== find(e.b)) {
          link[find(e.a)] = find(e.b);
          e.door = true;
        } else if (rnd() < 0.16 && !edges.some((o) => o.door && o.a === e.a && o.b === e.b)) e.door = true;
      }
      // --- outer walls
      for (const side of ['n', 's', 'w', 'e']) {
        const ax = side === 'n' || side === 's';
        const n = ax ? nx : nz;
        let di = -1;
        if (f === 0 && doors.includes(side)) {
          let best = 99;
          for (let k = 0; k < n; k++) {
            const [i, j] = ax ? [k, side === 'n' ? 0 : nz - 1] : [side === 'w' ? 0 : nx - 1, k];
            const ty = at(i, j) === 'S' ? 'x' : typeOf(at(i, j));
            const s = Math.abs(k - (n - 1) / 2) + ('hlepijwfuvytonq'.includes(ty) ? 0 : ty === 'k' ? 3 : 9);
            if (s < best) {
              best = s;
              di = k;
            }
          }
        }
        for (let k = 0; k < n; k++) {
          const [i, j] = ax ? [k, side === 'n' ? 0 : nz - 1] : [side === 'w' ? 0 : nx - 1, k];
          const r = rooms[rid(i, j)];
          const isStair = at(i, j) === 'S';
          const a0 = (ax ? x0 : z0) + k * TILE;
          const door = k === di;
          let kind = this._opening(r.type, plan, f, isStair, rnd, side, opts);
          if (opts.garage === side && f === 0 && r.type === 'w') kind = 'gate';
          if (door) kind = plan === 'barn' || plan === 'warehouse' || plan === 'garage' ? 'gate' : plan === 'church' || plan === 'keep' || plan === 'townhall' || plan === 'school' ? 'portal' : 'door';
          this._outer(S, { ax, side, k, n, a0, y0, y1, f, kind, room: r, shop: door ? opts.shop : undefined, top: isTop, front: f === 0 && opts.shop !== undefined && kind === 'shop' });
          const c = a0 + TILE / 2;
          if (kind === 'door' || kind === 'gate' || kind === 'portal') r.doors.push([ax ? c : side === 'w' ? x0 + T : x1 - T, ax ? (side === 'n' ? z0 + T : z1 - T) : c, side, kind === 'door' ? 0.9 : 2]);
          else if (kind !== 'none') r.wins.push([side, a0, a0 + TILE, kind === 'shop' || kind === 'glass' ? 0.5 : 0.95]);
        }
      }
      // --- partitions
      for (const e of opts.shell ? [] : edges) {
        const x = x0 + (e.i + (e.ax ? 0 : 1)) * TILE;
        const z = z0 + (e.j + (e.ax ? 1 : 0)) * TILE;
        if (e.open) {
          // a low beam and two pillars instead of a wall
          this._part(S, e.ax, x, z, y0, y1, f, 'arch', rooms[e.a], rooms[e.b]);
          continue;
        }
        this._part(S, e.ax, x, z, y0, y1, f, e.door ? 'door' : 'wall', rooms[e.a], rooms[e.b]);
        if (e.door) {
          const mx = e.ax ? x + TILE / 2 : x;
          const mz = e.ax ? z : z + TILE / 2;
          rooms[e.a].doors.push([mx, mz, e.ax ? 's' : 'e', 0.75]);
          rooms[e.b].doors.push([mx, mz, e.ax ? 'n' : 'w', 0.75]);
        }
      }
      // --- finished floor of the ground storey (part of the foundation)
      const prev = this._piece;
      if (f === 0 && !opts.shell) {
        this._struct = null;
        for (const r of rooms) for (const [i, j] of r.tiles) this._floorTop(S, i, j, y0 + 0.012, r.type);
        this._struct = st;
      }
      this._piece = prev;
      // --- stairs
      if (climbs && !opts.shell) this._stairs(S, stair, f, y0);
      // --- slabs / flat roof
      const flat = isTop && opts.roof !== 'gable';
      if (!opts.shell || flat) for (let j = 0; j < nz; j++) {
        for (let i = 0; i < nx; i++) this._slab(S, i, j, f, y1, y0 + lh, isTop, flat, up ? typeOf(up[j][i]) : 'h', climbs && stair[0] === i && stair[1] === j ? stair : null);
      }
      if (opts.shell) continue;
      // --- furniture
      for (const r of rooms) this._room(S, r, f, y0, y1, climbs || (stair && f > 0) ? stair : null, plan);
      if (rnd() < (opts.chest ?? 0.55) * (f ? 0.75 : 1)) this._chestIn(S, rooms, y0, f);
    }
    const ry = base + nF * lh;
    if (opts.roof === 'gable') this._gableRoof(S, ry, nF);
    else this._flatRoof(S, ry, nF);
    if (rnd() < 0.3) this.lootSpots.push({ x: cx, y: ry + (opts.roof === 'gable' ? 1.6 : 0.02), z: cz, indoor: false });
    this._struct = null;
    this.buildingRects.push({ x0, z0, x1, z1, color: opts.roof === 'gable' ? S.tile : color, floors: nF });
    return { x0, x1, z0, z1, base, ry, struct: st, cx, cz };
  },

  _flightSide(stair, nx) {
    return stair[0] <= (nx - 1) / 2 ? -1 : 1; // flights lean on the west (-1) or east (+1) side of their tile
  },

  _opening(type, plan, f, isStair, rnd, side, opts) {
    if (opts.blind) return 'none';
    if (plan === 'church') return side === 'n' ? 'none' : 'gothic';
    if (plan === 'barn') return rnd() < 0.5 ? 'high' : 'none';
    if (plan === 'warehouse' || plan === 'garage') return 'high';
    if (plan === 'keep') return rnd() < 0.7 ? 'slit' : 'none';
    if (f === 0 && opts.shop !== undefined && 'pjeiqt'.includes(type)) return type === 't' ? 'none' : 'shop';
    if ((plan === 'office' || plan === 'townhall') && f > 0) return plan === 'office' ? 'glass' : 'twin';
    if (isStair) return 'one';
    if (type === 'c') return 'small';
    if (type === 'r' || type === 'n') return rnd() < 0.5 ? 'small' : 'none';
    if (type === 'a' || type === 'y') return 'wide';
    if (type === 'l') return rnd() < 0.35 ? 'wide' : 'twin';
    return rnd() < 0.62 ? 'twin' : rnd() < 0.75 ? 'one' : 'none';
  },

  // one 5 m panel of facade with its openings, frames, shutters, glass
  _outer(S, o) {
    const { ax, side, a0, y0, y1, f, kind } = o;
    const B = this.batch;
    const out = side === 's' || side === 'e' ? 1 : -1;
    const t0 = side === 'n' ? S.z0 : side === 's' ? S.z1 - T : side === 'w' ? S.x0 : S.x1 - T;
    const p0 = ax ? a0 : a0 + (o.k === 0 ? T : 0);
    const p1 = ax ? a0 + TILE : a0 + TILE - (o.k === o.n - 1 ? T : 0);
    const m = a0 + TILE / 2;
    const H = y1 - y0;
    // openings: [from, to, sill, head, style]
    let H0 = [];
    if (kind === 'twin') H0 = [[m - 1.75, m - 0.45, 0.95, 2.55], [m + 0.45, m + 1.75, 0.95, 2.55]];
    else if (kind === 'one') H0 = [[m - 0.7, m + 0.7, 0.95, 2.55]];
    else if (kind === 'small') H0 = [[m - 0.45, m + 0.45, 1.5, 2.45]];
    else if (kind === 'wide') H0 = [[m - 1.7, m + 1.7, 0.85, 2.75]];
    else if (kind === 'glass') H0 = [[m - 2.1, m + 2.1, 0.55, 3.05]];
    else if (kind === 'shop') H0 = [[m - 2.05, m + 2.05, 0.4, 2.75]];
    else if (kind === 'high') H0 = [[m - 1.6, m + 1.6, H - 2.2, H - 0.8]];
    else if (kind === 'gothic') H0 = [[m - 0.65, m + 0.65, 1.7, H - 1.2]];
    else if (kind === 'slit') H0 = [[m - 0.3, m + 0.3, 1.2, 2.9]];
    else if (kind === 'door') H0 = [[m - 0.8, m + 0.8, 0, 2.45, 'door']];
    else if (kind === 'portal') H0 = [[m - 1.2, m + 1.2, 0, Math.min(H - 0.4, 3.05), 'door']];
    else if (kind === 'gate') H0 = [[m - 1.95, m + 1.95, 0, Math.min(H - 0.3, 4.1), 'gate']];
    const FO = ax ? (out > 0 ? F_PZ : F_NZ) : out > 0 ? F_PX : F_NX;
    const FI = ax ? (out > 0 ? F_NZ : F_PZ) : out > 0 ? F_NX : F_PX;
    const FE = ax ? F_PX | F_NX : F_PZ | F_NZ;
    const inner = WALLIN[o.room.type] || 0xe9e2d3;
    const wall = (q0, b0, q1, b1, sides) => {
      if (q1 - q0 < 0.02 || b1 - b0 < 0.02) return;
      const X0 = ax ? q0 : t0;
      const X1 = ax ? q1 : t0 + T;
      const Z0 = ax ? t0 : q0;
      const Z1 = ax ? t0 + T : q1;
      const low = b0 < 0.01 && f === 0;
      B.box('main', X0, y0 + b0, Z0, X1, y0 + b1, Z1, S.color, S.det, { faces: FO, ao: low ? 0.3 : 0 });
      B.box('inner', X0, y0 + b0, Z0, X1, y0 + b1, Z1, inner, 'wfvn'.includes(o.room.type) ? S.det : DET.plaster, { faces: FI, ao: b0 < 0.01 ? 0.22 : 0 });
      if (sides) B.box('main', X0, y0 + b0, Z0, X1, y0 + b1, Z1, S.trim, DET.plaster, { faces: sides });
      this.addBox(X0, y0 + b0, Z0, X1, y0 + b1, Z1);
    };
    const face = out > 0 ? t0 + T : t0;
    // proud strip on the outside
    const strip = (q0, b0, q1, b1, proud, hex, d = DET.plaster, layer = 'main') => {
      const r0 = out > 0 ? face - 0.02 : face - proud;
      const r1 = out > 0 ? face + proud : face + 0.02;
      if (ax) B.box(layer, q0, y0 + b0, r0, q1, y0 + b1, r1, hex, d);
      else B.box(layer, r0, y0 + b0, q0, r1, y0 + b1, q1, hex, d);
    };
    const rot = ax ? (out > 0 ? 0 : Math.PI) : (out * Math.PI) / 2;
    const prop = (part, q, b, off, sc, colors, dd = null, layer = 'detail') => B.model(layer, part, ax ? q : face + out * off, y0 + b, ax ? face + out * off : q, rot, sc, colors, dd);
    const p = this.piece('wall', S.color, () => {
      let cur = p0;
      for (const [q0, q1, b0, b1] of H0) {
        wall(cur, 0, q0, H, FE);
        if (b0 > 0) wall(q0, 0, q1, b0, F_PY);
        wall(q0, b1, q1, H, F_NY);
        cur = q1;
      }
      wall(cur, 0, p1, H, H0.length ? FE : 0);
      const fancy = !['warehouse', 'barn', 'garage'].includes(S.plan);
      if (f === 0) strip(p0, -0.02, kind === 'door' || kind === 'portal' || kind === 'gate' ? H0[0][0] - 0.14 : p1, 0.42, 0.05, S.plinth, DET.concrete);
      if (f === 0 && (kind === 'door' || kind === 'portal' || kind === 'gate')) strip(H0[0][1] + 0.14, -0.02, p1, 0.42, 0.05, S.plinth, DET.concrete);
      if (fancy && !o.top) strip(p0, H + 0.02, p1, H + SL - 0.02, 0.07, S.trim); // string course
      for (const [q0, q1, b0, b1, how] of H0) {
        const w = q1 - q0;
        const c = (q0 + q1) / 2;
        if (how) {
          strip(q0 - 0.14, 0, q0, b1 + 0.14, 0.07, S.trim);
          strip(q1, 0, q1 + 0.14, b1 + 0.14, 0.07, S.trim);
          strip(q0, b1, q1, b1 + 0.14, 0.07, S.trim);
          if (how === 'door') {
            // door leaves pushed open against the inside
            const leaf = (q, s) => B.model('detail', 'door', ax ? q : t0 + T / 2 - out * 0.62 * (w > 2 ? 1 : 1), y0, ax ? t0 + T / 2 - out * 0.62 : q, rot + s * 1.75, [w > 2 ? 1.2 : 1.45, b1 / 2.12, 1], { main: S.opts.doorColor ?? S.shutter });
            if (!S.opts.shell) {
              leaf(q0 + 0.02, 1);
              if (w > 2) leaf(q1 - 0.02, -1);
            }
          }
        } else if (kind === 'shop') {
          strip(q0 - 0.12, b0 - 0.12, q1 + 0.12, b0, 0.12, 0x3a3d42, DET.paint);
          strip(q0 - 0.12, b1, q1 + 0.12, b1 + 0.1, 0.1, 0x3a3d42, DET.paint);
          for (const q of [q0 - 0.06, q0 + w / 3, q0 + (w * 2) / 3, q1 + 0.01]) strip(q, b0, q + 0.06, b1, 0.03, 0x3a3d42, DET.paint, 'detail');
        } else if (kind === 'glass') {
          for (let i = 0; i <= 3; i++) strip(q0 + (w * i) / 3 - 0.03, b0, q0 + (w * i) / 3 + 0.03, b1, 0.05, 0x4a5058, DET.paint, 'detail');
          strip(q0, (b0 + b1) / 2 - 0.02, q1, (b0 + b1) / 2 + 0.03, 0.04, 0x4a5058, DET.paint, 'detail');
        } else {
          prop('win', c, (b0 + b1) / 2, -0.06, [w, b1 - b0, 1], { white: S.opts.frame ?? 0xf1ede3 });
          if (fancy) {
            strip(q0 - 0.12, b0 - 0.09, q1 + 0.12, b0, 0.14, S.trim); // sill
            strip(q0 - 0.1, b1, q1 + 0.1, b1 + 0.12, 0.06, S.trim); // lintel
          }
          if ((kind === 'twin' || kind === 'one') && S.opts.shutters !== false && S.det !== DET.metal) {
            const sw = kind === 'twin' ? 0.4 : 0.55;
            for (const s of [-1, 1]) prop('shutter', s < 0 ? q0 - sw / 2 - 0.03 : q1 + sw / 2 + 0.03, (b0 + b1) / 2, 0.03, [sw / 0.5, b1 - b0, 1], { green: S.shutter });
          }
          if (kind === 'one' && f > 0 && (o.k + f) % 2 === 0 && S.opts.flowers !== false) prop('planter', c, b0 - 0.05, 0.22, [0.85, 0.36, 0.5]);
        }
      }
      if (o.shop !== undefined) this.signOn(o.shop, ax ? 'x' : 'z', m, y0 + 2.98, face + out * 0.13, out, 4.7, 0.56);
      if (kind === 'shop' && S.opts.awning) this._awning(ax, out, face, m, y0, S.opts.awning);
      // balcony on every other window of the upper floors
      if (S.opts.balcony === side && f > 0 && kind === 'twin' && (o.k + f) % 2) {
        const r0 = out > 0 ? face : face - 1.15;
        const r1 = out > 0 ? face + 1.15 : face;
        const bx = (q0, b0, q1, b1, u0, u1, hex, d, solid) => (ax ? this.sbox('detail', q0, y0 + b0, u0, q1, y0 + b1, u1, hex, d, { collide: solid }) : this.sbox('detail', u0, y0 + b0, q0, u1, y0 + b1, q1, hex, d, { collide: solid }));
        bx(m - 2, -0.2, m + 2, 0, r0, r1, S.trim, DET.concrete, true);
        const e0 = out > 0 ? r1 - 0.06 : r0;
        bx(m - 2, 0.92, m + 2, 0.98, e0, e0 + 0.06, 0x2b2f35, DET.paint, true);
        for (let k = 0; k <= 16; k++) bx(m - 1.98 + k * 0.245, 0, m - 1.95 + k * 0.245, 0.92, e0 + 0.015, e0 + 0.045, 0x2b2f35, 0, false);
        for (const s of [-2, 1.95]) bx(m + s, 0.92, m + s + 0.05, 0.98, r0, r1, 0x2b2f35, 0, false);
      }
      if (f > 0 && kind === 'none' && this.rnd() < 0.3 && fancy) prop('ac_unit', m, 0.6, 0.2, 1);
      else if (fancy) this.rnd();
    }, { level: f, wall: true });
    p.name = kind;
    // --- glass panes break on their own
    if (S.opts.shell) {
      this._shut(S, o, H0, ax, out, t0, y0);
      return;
    }
    H0.forEach(([q0, q1, b0, b1, how]) => {
      if (how || kind === 'slit') return;
      const c = t0 + T / 2;
      this.piece('glass', 0xbfe3f5, () => {
        const hex = kind === 'gothic' ? [0xd08a4a, 0x6a8fd0, 0xb04a5a][(o.k + f) % 3] : 0x9fd0e8;
        if (ax) B.quad('glass', [q0, y0 + b0, c], [q1, y0 + b0, c], [q1, y0 + b1, c], [q0, y0 + b1, c], hex);
        else B.quad('glass', [c, y0 + b0, q0], [c, y0 + b0, q1], [c, y0 + b1, q1], [c, y0 + b1, q0], hex);
        if (ax) this.addBox(q0, y0 + b0, c - 0.03, q1, y0 + b1, c + 0.03, 'glass');
        else this.addBox(c - 0.03, y0 + b0, q0, c + 0.03, y0 + b1, q1, 'glass');
      }, { level: f });
    });
  },

  // shells (race tracks): panes with a light behind them, closed doors
  _shut(S, o, H0, ax, out, t0, y0) {
    const B = this.batch;
    const lit = S.opts.lit ?? 0;
    const glow = [0xffc06a, 0xffd592, 0xf2a04e, 0xffcf80];
    for (const [q0, q1, b0, b1, how] of H0) {
      const c = t0 + T / 2;
      const on = !how && this.rnd() < lit;
      const pick = Math.floor(this.rnd() * 4);
      const hex = how ? (how === 'gate' ? 0x4a3524 : S.opts.doorColor ?? S.shutter) : on ? glow[pick] : 0x10161d;
      const r = ax ? [q0, y0 + b0, c - 0.03, q1, y0 + b1, c + 0.03] : [c - 0.03, y0 + b0, q0, c + 0.03, y0 + b1, q1];
      B.box('main', ...r, hex, how ? DET.planks : DET.flat, { emi: on ? 24 + pick * 7 : 0, met: how || on ? 0 : 120 });
      if (on && this.windowLight && o.kind !== 'small') {
        const q = (q0 + q1) / 2;
        this.windowLight(ax ? q : c + out * 0.8, y0 + (b0 + b1) / 2, ax ? c + out * 0.8 : q);
      }
    }
  },

  _awning(ax, out, face, m, y0, hex) {
    const B = this.batch;
    const g = face + out * 1.35;
    const ya = y0 + 2.98;
    const yb = y0 + 2.45;
    const P = (a, y, t) => (ax ? [a, y, t] : [t, y, a]);
    const flip = ax ? out > 0 : out < 0;
    for (let i = 0; i < 9; i++) {
      const a0 = m - 2.25 + i * 0.5;
      const c = i % 2 ? 0xf3efe4 : hex;
      for (const [y2, t2, y3, t3] of [[yb, g, ya, face], [yb - 0.22, g, yb, g]]) {
        const q = [P(a0, y2, t2), P(a0 + 0.5, y2, t2), P(a0 + 0.5, y3, t3), P(a0, y3, t3)];
        if (!flip) q.reverse();
        B.quad('detail', ...q, c, DET.fabric);
        B.quad('detail', q[3], q[2], q[1], q[0], c, DET.fabric, null, 0, 0.6);
      }
    }
  },

  // 5 m of partition: wall, wall with a doorway, or an open arch
  _part(S, ax, x, z, y0, y1, f, how, ra, rb) {
    const B = this.batch;
    const H = y1 - y0;
    const a0 = ax ? x : z;
    const c = ax ? z : x;
    const lo = (ax ? a0 - S.x0 : a0 - S.z0) < 0.1 ? T : 0;
    const hi = (ax ? S.x1 : S.z1) - (a0 + TILE) < 0.1 ? T : 0;
    const p0 = a0 + lo;
    const p1 = a0 + TILE - hi;
    const m = a0 + TILE / 2;
    const ca = WALLIN[ra.type] || 0xe9e2d3;
    const cb = WALLIN[rb.type] || 0xe9e2d3;
    this.piece('wall', ca, () => {
      const box = (q0, b0, q1, b1) => {
        const X0 = ax ? q0 : c - TI / 2;
        const X1 = ax ? q1 : c + TI / 2;
        const Z0 = ax ? c - TI / 2 : q0;
        const Z1 = ax ? c + TI / 2 : q1;
        const o = { ao: b0 < 0.01 ? 0.2 : 0 };
        B.box('inner', X0, y0 + b0, Z0, X1, y0 + b1, Z1, ca, DET.plaster, { ...o, faces: ax ? F_NZ : F_NX });
        B.box('inner', X0, y0 + b0, Z0, X1, y0 + b1, Z1, cb, DET.plaster, { ...o, faces: ax ? F_PZ : F_PX });
        B.box('inner', X0, y0 + b0, Z0, X1, y0 + b1, Z1, S.trim, DET.plaster, { faces: (ax ? F_PX | F_NX : F_PZ | F_NZ) | F_NY });
        this.addBox(X0, y0 + b0, Z0, X1, y0 + b1, Z1);
      };
      const skirt = (q0, q1) => {
        const e = TI / 2 + 0.018;
        if (ax) B.box('inner', q0, y0, c - e, q1, y0 + 0.13, c + e, 0xf1ece0, DET.wood, { faces: F_PZ | F_NZ | F_PY });
        else B.box('inner', c - e, y0, q0, c + e, y0 + 0.13, q1, 0xf1ece0, DET.wood, { faces: F_PX | F_NX | F_PY });
      };
      if (how === 'wall') {
        box(p0, 0, p1, H);
        skirt(p0, p1);
      } else {
        const w = how === 'arch' ? 1.95 : 0.68;
        const h = how === 'arch' ? 2.85 : 2.3;
        box(p0, 0, m - w, H);
        box(m + w, 0, p1, H);
        box(m - w, h, m + w, H);
        skirt(p0, m - w);
        skirt(m + w, p1);
        const e = TI / 2 + 0.03;
        const fr = (q0, b0, q1, b1) => (ax ? B.box('inner', q0, y0 + b0, c - e, q1, y0 + b1, c + e, 0xdcd3c0, DET.wood) : B.box('inner', c - e, y0 + b0, q0, c + e, y0 + b1, q1, 0xdcd3c0, DET.wood));
        fr(m - w - 0.09, 0, m - w + 0.01, h + 0.09);
        fr(m + w - 0.01, 0, m + w + 0.09, h + 0.09);
        fr(m - w, h, m + w, h + 0.09);
        if (how === 'door') B.model('inner', 'door', ax ? m - w + 0.03 : c - 0.62, y0, ax ? c - 0.62 : m - w + 0.03, (ax ? 0 : Math.PI / 2) + 1.65, [1.3, h / 2.12, 1], { main: 0xc9b38e });
      }
    }, { level: f, hp: 110 });
  },

  _floorTop(S, i, j, y, type) {
    const [d, hex] = FLOOR[type] || FLOOR.h;
    const x0 = S.x0 + i * TILE;
    const z0 = S.z0 + j * TILE;
    this.batch.quad('main', [x0, y, z0 + TILE], [x0 + TILE, y, z0 + TILE], [x0 + TILE, y, z0], [x0, y, z0], hex, d, [x0, -z0 - TILE, x0 + TILE, -z0 - TILE, x0 + TILE, -z0, x0, -z0], 0, 0.86);
  },

  _slab(S, i, j, f, y0, y1, isTop, flat, above, stair) {
    const B = this.batch;
    const e = 0;
    const X0 = S.x0 + i * TILE - (i ? 0 : e);
    const X1 = S.x0 + (i + 1) * TILE;
    const Z0 = S.z0 + j * TILE;
    const Z1 = Z0 + TILE;
    let [d, hex] = isTop ? [DET.concrete, S.opts.roofColor ?? 0x8f8d88] : FLOOR[above] || FLOOR.h;
    const list = [];
    if (stair) {
      const west = this._flightSide(stair, S.nx) < 0;
      const c = this._column(S, stair, f);
      const down = f % 2; // odd flights climb towards -z
      const h0 = down ? Z0 + 0.62 : Z0 + 1.5;
      const h1 = down ? Z1 - 1.5 : Z1 - 0.62;
      list.push([X0, Z0, X1, h0], [X0, h1, X1, Z1], [X0, h0, c[0], h1], [c[1], h0, X1, h1]);
      void west;
    } else list.push([X0, Z0, X1, Z1]);
    const p = this.piece(isTop ? 'roof' : 'slab', isTop ? 0x9a978f : hex, () => {
      for (const [a, b, c, g] of list) {
        if (c - a < 0.03 || g - b < 0.03) continue;
        B.box('main', a, y0, b, c, y1, g, hex, d, { faces: F_PY });
        B.box('inner', a, y0, b, c, y1, g, isTop && !flat ? 0xcdb894 : 0xeae6dc, S.opts.ceil === 'f' || (isTop && !flat && S.det === DET.planks) ? DET.planks : DET.plaster, { faces: F_NY, emi: 13 });
        B.box('main', a, y0, b, c, y1, g, S.trim, DET.plaster, { faces: F_PX | F_NX | F_PZ | F_NZ });
        this.addBox(a, y0, b, c, y1, g);
      }
    }, { level: f + 1 });
    S.st.slabs.set(`${f + 1}|${i}|${j}`, p.id);
    p.carry = [];
    S.st.carry.set(`${f + 1}|${i}|${j}`, p.carry);
  },

  // x range of the flight that leaves storey f
  _column(S, stair, f) {
    const X0 = S.x0 + stair[0] * TILE;
    const west = this._flightSide(stair, S.nx) < 0;
    const a = f % 2 ? 1.95 : 0.3;
    return west ? [X0 + a, X0 + a + 1.5] : [X0 + TILE - a - 1.5, X0 + TILE - a];
  },

  _stairs(S, stair, f, y0) {
    const [cx0, cx1] = this._column(S, stair, f);
    const Z0 = S.z0 + stair[1] * TILE;
    const n = 12;
    const run = 3.9;
    const dn = f % 2;
    const zs = dn ? Z0 + TILE - 0.5 : Z0 + 0.5;
    const dir = dn ? -1 : 1;
    const rise = S.lh;
    this.piece('stairs', 0x9a7b52, () => {
      for (let i = 0; i < n; i++) {
        const a = zs + dir * (i * run) / n;
        const b = zs + dir * ((i + 1) * run) / n;
        const y = y0 + ((i + 1) * rise) / n;
        this.batch.box('inner', cx0, Math.max(y0, y - 0.62), Math.min(a, b), cx1, y - 0.05, Math.max(a, b), 0xe6dfd0, DET.plaster, { faces: F_ALL & ~F_PY });
        this.batch.box('inner', cx0 - 0.03, y - 0.05, Math.min(a, b) - (dir > 0 ? 0.04 : 0), cx1 + 0.03, y, Math.max(a, b) + (dir < 0 ? 0.04 : 0), 0x8a5a34, DET.wood);
      }
      // hand rail on the open side
      const west = this._flightSide(stair, S.nx) < 0;
      const rx = west ? cx1 - 0.04 : cx0 + 0.04;
      for (let i = 0; i < n; i += 1) {
        const z = zs + (dir * (i + 0.5) * run) / n;
        const y = y0 + ((i + 1) * rise) / n;
        this.batch.box('inner', rx - 0.015, y, z - 0.015, rx + 0.015, y + 0.9, z + 0.015, 0x2b2f35);
      }
      const A = [zs, y0 + 0.95 + rise / n];
      const E = [zs + dir * run, y0 + rise + 0.95];
      for (const s of [-1, 1]) {
        const q = [[rx + s * 0.035, A[1], A[0]], [rx + s * 0.035, E[1], E[0]], [rx + s * 0.035, E[1] + 0.07, E[0]], [rx + s * 0.035, A[1] + 0.07, A[0]]];
        if ((s > 0) === (dir > 0)) q.reverse();
        this.batch.quad('inner', ...q, 0x7a4a28, DET.wood);
      }
      const b = this.addBox(cx0, y0, Math.min(zs, zs + dir * run), cx1, y0 + rise, Math.max(zs, zs + dir * run));
      b.hf = (_x, z) => y0 + rise * Math.max(0, Math.min(1, ((z - zs) * dir) / run + 0.06));
      b.thick = 0.6;
      b.down = [0, -dir, rise / run];
    }, { level: f });
  },

  _flatRoof(S, ry, nF) {
    const B = this.batch;
    const { x0, x1, z0, z1, trim, opts } = S;
    const h = opts.battlements ? 0.6 : 0.62;
    const seg = (ax, a, b, c0, c1) => this.piece('roof', trim, () => {
      const box = (q0, u0, q1, u1, b0, b1, hex, d, solid) => (ax ? this.sbox('main', q0, ry + b0, u0, q1, ry + b1, u1, hex, d, { collide: solid }) : this.sbox('main', u0, ry + b0, q0, u1, ry + b1, q1, hex, d, { collide: solid }));
      box(a, c0, b, c1, -SL, h, S.color, S.det, true);
      box(a - 0.06, c0 - 0.1, b + 0.06, c1 + 0.1, h, h + 0.11, trim, DET.concrete, false);
      box(a - 0.04, c0 - 0.07, b + 0.04, c1 + 0.07, -SL - 0.05, -SL + 0.12, trim, DET.concrete, false);
      if (opts.battlements) for (let q = a; q < b - 0.6; q += 1.7) box(q, c0, q + 0.95, c1, h + 0.1, h + 0.95, S.color, S.det, true);
    }, { level: nF, hp: 90 });
    for (let i = 0; i < S.nx; i++) {
      seg(true, x0 + i * TILE, x0 + (i + 1) * TILE, z0 - 0.06, z0 + 0.2);
      seg(true, x0 + i * TILE, x0 + (i + 1) * TILE, z1 - 0.2, z1 + 0.06);
    }
    for (let j = 0; j < S.nz; j++) {
      seg(false, z0 + j * TILE + (j ? 0 : 0.2), z0 + (j + 1) * TILE - (j === S.nz - 1 ? 0.2 : 0), x0 - 0.06, x0 + 0.2);
      seg(false, z0 + j * TILE + (j ? 0 : 0.2), z0 + (j + 1) * TILE - (j === S.nz - 1 ? 0.2 : 0), x1 - 0.2, x1 + 0.06);
    }
    if (opts.battlements) return;
    // rooftop life = cover
    const rnd = this.rnd;
    const free = [];
    for (let j = 0; j < S.nz; j++) for (let i = 0; i < S.nx; i++) if (i || j) free.push([i, j]);
    const take = () => free.splice(Math.floor(rnd() * free.length), 1)[0];
    const list = S.nx * S.nz > 5 ? ['ac_unit', 'dish', 'chimney', 'water', 'antenna', 'ac_unit'] : ['antenna', 'dish'];
    for (const what of list) {
      if (!free.length || rnd() < 0.35) continue;
      const [i, j] = take();
      const x = x0 + (i + 0.5) * TILE + (rnd() - 0.5) * 1.6;
      const z = z0 + (j + 0.5) * TILE + (rnd() - 0.5) * 1.6;
      const on = S.st.carry.get(`${nF}|${i}|${j}`);
      if (what === 'water') this.put('barrel', x, ry, z, 0, { scale: [2.6, 1.9, 2.6], colors: { main: 0x5b7f9a }, level: nF, hp: 120, on });
      else if (what === 'ac_unit') this.put('ac_unit', x, ry, z, Math.floor(rnd() * 4) * (Math.PI / 2), { scale: 1.9, level: nF, on });
      else this.put(what, x, ry, z, rnd() * 6, { level: nF, on, shrink: 0.5 });
    }
  },

  // pitched roof along the long side: every 5 m of pitch is a piece you can walk on
  _gableRoof(S, y, level) {
    const { x0, x1, z0, z1, tile } = S;
    const B = this.batch;
    const e = 0.55;
    const alongX = S.opts.ridge ? S.opts.ridge === 'x' : x1 - x0 >= z1 - z0;
    const half = (alongX ? z1 - z0 : x1 - x0) / 2;
    const rise = Math.min(S.opts.pitch ?? 3.4, half * (S.opts.steep ?? 0.55));
    const drop = (rise * e) / half;
    const th = 0.2;
    const P = (a, h, t) => (alongX ? [a, h, t] : [t, h, a]);
    const A0 = alongX ? x0 : z0;
    const n = alongX ? S.nx : S.nz;
    const c = alongX ? (z0 + z1) / 2 : (x0 + x1) / 2;
    const slope = Math.hypot(half + e, rise + drop);
    const face = (q, flip, ...r) => B.quad('main', ...(flip ? q.slice().reverse() : q), ...r);
    const rdet = S.opts.roofDet ?? DET.tiles;
    for (let k = 0; k < n; k++) {
      const a0 = A0 + k * TILE - (k ? 0 : e);
      const a1 = A0 + (k + 1) * TILE + (k === n - 1 ? e : 0);
      for (const s of [-1, 1]) {
        this.piece('roof', tile, () => {
          const lo = c + s * (half + e);
          const flip = (s > 0) !== alongX;
          const q = [P(a0, y - drop + th, lo), P(a1, y - drop + th, lo), P(a1, y + rise + th, c), P(a0, y + rise + th, c)];
          const uv = flip ? [a0, slope, a1, slope, a1, 0, a0, 0] : [a0, 0, a1, 0, a1, slope, a0, slope];
          face(q, flip, tile, rdet, uv);
          const u = [P(a0, y - drop, lo), P(a1, y - drop, lo), P(a1, y + rise, c), P(a0, y + rise, c)];
          face(u, !flip, 0x8a6442, DET.planks, null, 0, 0.75);
          // eaves board + gutter
          const g0 = Math.min(lo, lo + s * 0.12);
          const box = (q0, h0, u0, q1, h1, u1, hex, d) => (alongX ? B.box('main', q0, h0, u0, q1, h1, u1, hex, d) : B.box('main', u0, h0, q0, u1, h1, q1, hex, d));
          box(a0, y - drop - 0.02, g0, a1, y - drop + th - 0.02, g0 + 0.12, 0x6e4a32, DET.paint);
          // barge boards on the gable ends
          for (const [on, a] of [[k === 0, a0], [k === n - 1, a1]]) {
            if (!on) continue;
            const w = [P(a, y - drop - 0.06, lo), P(a, y + rise - 0.06, c), P(a, y + rise + th + 0.03, c), P(a, y - drop + th + 0.03, lo)];
            face(w, false, 0xe9e4d8, DET.wood);
            face(w, true, 0xe9e4d8, DET.wood);
          }
          if (s > 0) {
            // ridge tiles
            const r = P(0, 0, 0);
            void r;
            box(a0, y + rise + th - 0.05, c - 0.13, a1, y + rise + th + 0.09, c + 0.13, tile, DET.plaster);
          }
          const t0 = Math.min(c, lo);
          const t1 = Math.max(c, lo);
          const b = alongX ? this.addBox(a0, y - drop, t0, a1, y + rise + th, t1) : this.addBox(t0, y - drop, a0, t1, y + rise + th, a1);
          b.hf = alongX ? (_x, z) => y + th + rise * (1 - Math.abs(z - c) / half) : (x) => y + th + rise * (1 - Math.abs(x - c) / half);
          b.thick = 0.32;
          b.down = alongX ? [0, s, rise / half] : [s, 0, rise / half];
        }, { level });
      }
    }
    for (const s of [-1, 1]) {
      const a = s < 0 ? A0 : A0 + n * TILE;
      this.piece('roof', S.color, () => {
        const q = [P(a, y, c - half), P(a, y, c + half), P(a, y + rise, c), P(a, y + rise, c)];
        const f = [q[1], q[0], q[2], q[2]];
        const uv = [0, 0, half * 2, 0, half, rise, half, rise];
        const front = (s > 0) === alongX;
        B.quad('main', ...(front ? f : q), S.color, S.det, uv);
        B.quad('inner', ...(front ? q : f), 0x9a8468, DET.plaster, uv, 0, 0.8);
        if (rise > 1.8) {
          const w = [a + s * 0.03, y + rise * 0.36, c];
          B.model('detail', 'win', alongX ? w[0] : c, w[1], alongX ? c : w[0], alongX ? (s * Math.PI) / 2 : s > 0 ? 0 : Math.PI, [0.8, 0.8, 1]);
          const g = P(a + s * 0.02, 0, 0);
          void g;
        }
      }, { level, hp: 80 });
    }
    if (S.opts.chimney !== false && this.rnd() < 0.8) {
      const a = A0 + (n - 0.6) * TILE;
      const t = c + half * 0.45;
      this.put('chimney', alongX ? a : t, y + rise * 0.3, alongX ? t : a, 0, { level, scale: 1.05 });
    }
  },
};

// ---------------------------------------------------------------------------
// furnishing: a room is a set of rectangles, things lean on its walls
// ---------------------------------------------------------------------------
const ROT = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 };
const BACK = { n: 's', s: 'n', w: 'e', e: 'w' };

// same order on every browser (Array.sort with a random comparator is not)
function shuffle(a, rnd) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

class Placer {
  constructor(isl, S, r, f, y0, y1, stair) {
    this.isl = isl;
    this.S = S;
    this.r = r;
    this.f = f;
    this.y = y0 + 0.014;
    this.h = y1 - y0;
    this.rnd = isl.rnd;
    this.occ = [];
    let i0 = 99, j0 = 99, i1 = -1, j1 = -1;
    for (const [i, j] of r.tiles) {
      i0 = Math.min(i0, i); i1 = Math.max(i1, i);
      j0 = Math.min(j0, j); j1 = Math.max(j1, j);
    }
    const pad = (edge) => (edge ? T : TI / 2) + 0.03;
    this.x0 = S.x0 + i0 * TILE + pad(i0 === 0);
    this.x1 = S.x0 + (i1 + 1) * TILE - pad(i1 === S.nx - 1);
    this.z0 = S.z0 + j0 * TILE + pad(j0 === 0);
    this.z1 = S.z0 + (j1 + 1) * TILE - pad(j1 === S.nz - 1);
    this.w = this.x1 - this.x0;
    this.d = this.z1 - this.z0;
    this.cx = (this.x0 + this.x1) / 2;
    this.cz = (this.z0 + this.z1) / 2;
    // tiles of the bounding box that belong to somebody else
    const mine = new Set(r.tiles.map(([i, j]) => `${i}|${j}`));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (!mine.has(`${i}|${j}`)) this.occ.push([S.x0 + i * TILE, S.z0 + j * TILE, S.x0 + (i + 1) * TILE, S.z0 + (j + 1) * TILE]);
    for (const [x, z, , hw] of r.doors) {
      const q = Math.max(0.9, hw);
      const L = 1.35;
      this.occ.push([x - Math.max(q, L), z - Math.max(q, L), x + Math.max(q, L), z + Math.max(q, L)]);
    }
    if (stair && r.tiles.some(([i, j]) => i === stair[0] && j === stair[1])) this.occ.push([S.x0 + stair[0] * TILE, S.z0 + stair[1] * TILE, S.x0 + (stair[0] + 1) * TILE, S.z0 + (stair[1] + 1) * TILE]);
  }

  dims(part, rot, sc = 1) {
    const d = PROP_DIMS[part];
    const q = Math.abs(Math.sin(rot)) > 0.7;
    const [a, b, c] = Array.isArray(sc) ? sc : [sc, sc, sc];
    const w = (d[3] - d[0]) * a;
    const e = (d[5] - d[2]) * c;
    return q ? [e, w, d[4] * b] : [w, e, d[4] * b];
  }

  free(x0, z0, x1, z1, gap = 0.04) {
    if (x0 < this.x0 - 0.02 || z0 < this.z0 - 0.02 || x1 > this.x1 + 0.02 || z1 > this.z1 + 0.02) return false;
    for (const o of this.occ) if (x0 - gap < o[2] && x1 + gap > o[0] && z0 - gap < o[3] && z1 + gap > o[1]) return false;
    return true;
  }

  /** centre position; null when it does not fit */
  at(part, x, z, rot = 0, o = {}) {
    const [w, d, h] = this.dims(part, rot, o.scale || 1);
    if (!o.force && !this.free(x - w / 2, z - d / 2, x + w / 2, z + d / 2, o.gap)) return null;
    this.occ.push([x - w / 2, z - d / 2, x + w / 2, z + d / 2]);
    // models are not always centred on their origin
    const D = PROP_DIMS[part];
    const s = Array.isArray(o.scale) ? o.scale : [o.scale || 1, 1, o.scale || 1];
    const ox = ((D[0] + D[3]) / 2) * s[0];
    const oz = ((D[2] + D[5]) / 2) * s[2];
    const px = x - (ox * Math.cos(rot) + oz * Math.sin(rot));
    const pz = z - (-ox * Math.sin(rot) + oz * Math.cos(rot));
    const i = Math.floor((x - this.S.x0) / TILE);
    const j = Math.floor((z - this.S.z0) / TILE);
    const on = this.f ? this.S.st.carry.get(`${this.f}|${i}|${j}`) : null;
    this.isl.put(part, px, this.y + (o.up || 0), pz, rot, { layer: 'inner', level: this.f, on, ...o });
    return { x, z, w, d, h, rot, side: o.side };
  }

  /** thing on top of another one: no piece of its own on the floor */
  on(part, x, y, z, rot = 0, o = {}) {
    this.isl.put(part, x, this.y + y, z, rot, { layer: 'inner', level: this.f, hp: 25, ...o });
  }

  len(side) {
    return side === 'n' || side === 's' ? this.w : this.d;
  }

  hasWin(side, a, b, h) {
    for (const [s, w0, w1, sill] of this.r.wins) if (s === side && a < w1 - 0.7 && b > w0 + 0.7 && h > sill + 0.15) return true;
    return false;
  }

  /** leans a thing on a wall. sides = preferred walls; pos 0..1 = where along the wall */
  wall(part, o = {}) {
    const sides = o.sides || shuffle(['n', 'w', 'e', 's'], this.rnd);
    const sc = o.scale || 1;
    for (const side of sides) {
      const rot = ROT[side];
      const [w, d, h] = this.dims(part, rot, sc);
      const ax = side === 'n' || side === 's';
      const L = ax ? w : d;
      const lo = (ax ? this.x0 : this.z0) + L / 2;
      const hi = (ax ? this.x1 : this.z1) - L / 2;
      if (hi < lo) continue;
      const start = o.pos ?? this.rnd();
      const n = Math.max(1, Math.ceil((hi - lo) / 0.3));
      for (let k = 0; k <= n * 2; k++) {
        const q = start * n + (k % 2 ? 1 : -1) * Math.ceil(k / 2);
        if (q < -0.001 || q > n + 0.001) continue;
        const a = lo + ((hi - lo) * q) / n;
        if (h > 1 && !o.window && this.hasWin(side, a - L / 2, a + L / 2, h)) continue;
        const x = ax ? a : side === 'w' ? this.x0 + w / 2 : this.x1 - w / 2;
        const z = ax ? (side === 'n' ? this.z0 + d / 2 : this.z1 - d / 2) : a;
        const g = this.at(part, x, z, rot, { ...o, side });
        if (g) return g;
      }
    }
    return null;
  }

  /** a run of things side by side along the longest free wall (kitchens, shelves, lockers) */
  run(parts, o = {}) {
    const need = parts.reduce((s, p) => s + this.dims(p, 0)[0] + 0.01, 0);
    const sides = (o.sides || ['n', 'w', 'e', 's']).slice().sort((a, b) => this.len(b) - this.len(a));
    for (const side of sides) {
      const ax = side === 'n' || side === 's';
      const A0 = ax ? this.x0 : this.z0;
      const A1 = ax ? this.x1 : this.z1;
      for (let s = A0; s + need <= A1 + 0.02; s += 0.25) {
        const dep = Math.max(...parts.map((p) => this.dims(p, 0)[1]));
        const r = ax ? [s, side === 'n' ? this.z0 : this.z1 - dep, s + need, side === 'n' ? this.z0 + dep : this.z1] : [side === 'w' ? this.x0 : this.x1 - dep, s, side === 'w' ? this.x0 + dep : this.x1, s + need];
        if (!this.free(...r)) continue;
        if (o.tall && this.hasWin(side, s, s + need, 2)) continue;
        const out = [];
        let a = s;
        for (const p of side === 's' || side === 'w' ? parts.slice().reverse() : parts) {
          const [w, d] = this.dims(p, ROT[side]);
          const L = ax ? w : d;
          const c = a + L / 2;
          const x = ax ? c : side === 'w' ? this.x0 + w / 2 : this.x1 - w / 2;
          const z = ax ? (side === 'n' ? this.z0 + d / 2 : this.z1 - d / 2) : c;
          out.push({ part: p, ...this.at(p, x, z, ROT[side], { force: true, side, ...(o.each?.[p] || {}), colors: o.colors }) });
          a += L + 0.01;
        }
        return { side, items: out };
      }
    }
    return null;
  }

  /** hung on the wall, above something or alone */
  hang(part, side, a, y, o = {}) {
    const [w, d] = this.dims(part, ROT[side], o.scale || 1);
    const x = side === 'w' ? this.x0 + w / 2 - 0.02 : side === 'e' ? this.x1 - w / 2 + 0.02 : a;
    const z = side === 'n' ? this.z0 + d / 2 - 0.02 : side === 's' ? this.z1 - d / 2 + 0.02 : a;
    this.on(part, x, y, z, ROT[side], o);
  }

  picture() {
    for (const side of shuffle(['n', 'e', 's', 'w'], this.rnd)) {
      const ax = side === 'n' || side === 's';
      const a = (ax ? this.x0 : this.z0) + this.len(side) * (0.3 + this.rnd() * 0.4);
      if (this.hasWin(side, a - 0.6, a + 0.6, 2)) continue;
      const x = ax ? a : side === 'w' ? this.x0 : this.x1;
      const z = ax ? (side === 'n' ? this.z0 : this.z1) : a;
      if (this.r.doors.some((d) => Math.hypot(d[0] - x, d[1] - z) < 1.6)) continue;
      this.hang('painting', side, a, 1.45, { solid: false, colors: { blue: [0x5a8fc0, 0xd08a5a, 0x7a5aa0, 0x406a80][Math.floor(this.rnd() * 4)] } });
      return;
    }
  }

  chairs(t, part = 'chair', o = {}) {
    // around a table: long sides first
    const along = t.w >= t.d;
    const L = along ? t.w : t.d;
    const n = Math.max(1, Math.floor(L / 0.75));
    for (const s of [-1, 1]) {
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n - 0.5) * L;
        const g = (along ? t.d : t.w) / 2 + 0.16;
        const x = t.x + (along ? a : s * g);
        const z = t.z + (along ? s * g : a);
        this.at(part, x, z, along ? (s > 0 ? Math.PI : 0) : s > 0 ? -Math.PI / 2 : Math.PI / 2, { force: true, shrink: 0.8, hp: 30, ...o });
      }
    }
  }

  rug(x, z, w, d, hex) {
    // drawn with the piece it belongs to
    return () => this.isl.batch.box('inner', x - w / 2, this.y, z - d / 2, x + w / 2, this.y + 0.016, z + d / 2, hex, DET.fabric);
  }

  lamp() {
    this.isl.put('ceiling_lamp', this.cx, this.y + this.h, this.cz, 0, { layer: 'inner', level: this.f, hp: 15, solid: false });
  }

  spot(r = 0.4) {
    for (let t = 0; t < 14; t++) {
      const x = this.x0 + r + this.rnd() * (this.w - r * 2);
      const z = this.z0 + r + this.rnd() * (this.d - r * 2);
      if (this.free(x - r, z - r, x + r, z + r, 0)) return [x, z];
    }
    return null;
  }
}

const FABRIC = [0x8c3b34, 0x3f5d7d, 0x5a6b45, 0x9a7440, 0x6a4a6e, 0x4a6e6a, 0xb08a6a];
const FRONTS = [0x8f3a32, 0x47645a, 0x4b6480, 0xc9b48a, 0x5b4a3e, 0xe0dccf];

const ROOMS = {
  l(P, R) {
    const col = FABRIC[Math.floor(R() * FABRIC.length)];
    const tv = P.wall(R() < 0.75 ? 'tv' : 'tv_old', { window: true, pos: 0.5 });
    if (tv) {
      const ax = tv.side === 'n' || tv.side === 's';
      const s = tv.side === 'n' || tv.side === 'w' ? 1 : -1;
      const dist = Math.min(3.1, (ax ? P.d : P.w) - 1.1);
      const x = ax ? tv.x : tv.x + s * dist;
      const z = ax ? tv.z + s * dist : tv.z;
      const mx = ax ? x : tv.x + s * dist * 0.52;
      const mz = ax ? tv.z + s * dist * 0.52 : z;
      const rug = P.rug(mx, mz, ax ? 2.7 : 1.9, ax ? 1.9 : 2.7, [0x7c4a3a, 0x4a5a6c, 0x8a7a58][Math.floor(R() * 3)]);
      P.at('sofa', x, z, ROT[BACK[tv.side]], { colors: { main: col }, also: rug });
      P.at('coffee_table', mx, mz, ax ? 0 : Math.PI / 2);
    } else P.wall('sofa', { colors: { main: col } });
    P.wall('armchair', { colors: { main: col } });
    if (R() < 0.4) P.wall('fireplace');
    P.wall(R() < 0.6 ? 'bookshelf' : 'bookshelf_low');
    P.wall('plant', { pos: R() < 0.5 ? 0 : 1 });
    P.wall('floor_lamp', { pos: R() < 0.5 ? 0 : 1 });
    if (R() < 0.35) P.wall('radiator');
    P.picture();
  },
  k(P, R) {
    const front = FRONTS[Math.floor(R() * FRONTS.length)];
    const big = Math.max(P.w, P.d) > 6;
    const K = P.run(big ? ['fridge', 'kitchen', 'stove', 'kitchen_half', 'kitchen_sink'] : ['fridge', 'stove', 'kitchen_sink', 'kitchen_half'], { colors: { main: front } }) || P.run(['stove', 'kitchen_sink'], { colors: { main: front } });
    if (K) {
      for (const it of K.items) {
        if (it.part === 'stove' && it.x !== undefined) P.hang('hood', K.side, K.side === 'n' || K.side === 's' ? it.x : it.z, 1.75, { solid: false });
        if (it.part === 'kitchen' && !P.hasWin(K.side, (K.side === 'n' || K.side === 's' ? it.x : it.z) - 0.8, (K.side === 'n' || K.side === 's' ? it.x : it.z) + 0.8, 2)) P.hang('kitchen_top', K.side, K.side === 'n' || K.side === 's' ? it.x : it.z, 1.5, { solid: false, colors: { main: front } });
      }
    }
    const s = K ? { n: [0, 0.9], s: [0, -0.9], w: [0.9, 0], e: [-0.9, 0] }[K.side] : [0, 0];
    if (big || Math.min(P.w, P.d) > 4.4) {
      const t = big ? P.at('dining_table', P.cx + s[0], P.cz + s[1], P.w >= P.d ? 0 : Math.PI / 2) : P.at('round_table', P.cx + s[0] * 0.8, P.cz + s[1] * 0.8);
      if (t) P.chairs(t);
    }
    P.wall('bin', { pos: 0 });
    P.lamp();
  },
  d(P) {
    const t = P.at('dining_table', P.cx, P.cz, P.w >= P.d ? 0 : Math.PI / 2);
    if (t) P.chairs(t);
    P.wall('dresser');
    P.wall('plant');
    P.lamp();
  },
  b(P, R) {
    const col = FABRIC[Math.floor(R() * FABRIC.length)];
    const kid = R() < 0.22;
    const b = P.wall(kid ? 'bunk' : R() < 0.75 ? 'bed' : 'bed_single', { pos: kid ? 0 : 0.5, window: true, colors: { main: col } });
    if (b && !kid) {
      const ax = b.side === 'n' || b.side === 's';
      for (const s of [-1, 1]) {
        const g = (ax ? b.w : b.d) / 2 + 0.27;
        const x = ax ? b.x + s * g : b.side === 'w' ? P.x0 + 0.2 : P.x1 - 0.2;
        const z = ax ? (b.side === 'n' ? P.z0 + 0.2 : P.z1 - 0.2) : b.z + s * g;
        const n = P.at('nightstand', x, z, b.rot);
        if (n && s > 0) P.on('table_lamp', n.x, 0.52, n.z, 0, { solid: false });
      }
    }
    P.wall('wardrobe');
    if (R() < 0.7) P.wall('dresser', { window: true });
    if (R() < 0.5) {
      const d = P.wall('desk', { window: true });
      if (d) {
        const f = { n: [0, 0.75], s: [0, -0.75], w: [0.75, 0], e: [-0.75, 0] }[d.side];
        P.at('office_chair', d.x + f[0], d.z + f[1], d.rot + Math.PI, { colors: { main: col } });
        P.on('computer', d.x - f[0] * 0.1, 0.76, d.z - f[1] * 0.1, d.rot, { solid: false });
      }
    }
    if (R() < 0.18) P.wall('crib');
    P.picture();
  },
  c(P, R) {
    P.wall(R() < 0.55 ? 'bathtub' : 'shower', { window: true, pos: 0 });
    P.wall('toilet', { window: true });
    P.wall('basin');
    if (R() < 0.6) P.wall('washer', { window: true });
    if (P.w * P.d > 35) {
      P.wall('toilet', { window: true });
      P.wall('basin');
    }
    P.wall('first_aid', { up: 1.3, solid: false });
  },
  o(P, R) {
    const col = FABRIC[Math.floor(R() * FABRIC.length)];
    // rows of desks that face the longest side
    const nx = Math.max(1, Math.floor((P.w - 0.8) / 2.3));
    const nz = Math.max(1, Math.floor((P.d - 0.8) / 2.6));
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const x = P.x0 + (P.w * (i + 0.5)) / nx;
        const z = P.z0 + (P.d * (j + 0.5)) / nz - 0.2;
        const d = P.at('desk', x, z, 0);
        if (!d) continue;
        P.on('computer', x - 0.1, 0.76, z - 0.05, 0, { solid: false });
        P.at('office_chair', x - 0.1, z + 0.75, Math.PI, { colors: { main: col }, force: true, shrink: 0.7 });
      }
    }
    P.wall('file_cabinet');
    P.wall('file_cabinet');
    P.wall('water_cooler', { window: true });
    P.wall('bookshelf');
    P.wall('plant_tall');
    P.picture();
  },
  m(P) {
    const along = P.w >= P.d;
    for (const s of Math.max(P.w, P.d) > 8 ? [-0.8, 0.8] : [0]) {
      const t = P.at('dining_table', P.cx + (along ? s * 1.02 : 0), P.cz + (along ? 0 : s * 1.02), along ? 0 : Math.PI / 2, { gap: -0.05 });
      if (t) P.chairs(t, 'office_chair', { colors: { main: 0x2b2f35 } });
    }
    P.wall('blackboard', { solid: false });
    P.wall('plant_tall');
    P.wall('bookshelf_low', { window: true });
    P.lamp();
  },
  h(P, R) {
    P.wall('plant_tall');
    if (P.S.plan === 'school') for (let i = 0; i < 6; i++) P.wall('lockers', { colors: { blue: [0x2c5fa8, 0xb08a2a, 0x8a3a34][i % 3] } });
    else {
      P.wall('nightstand', { colors: { wood: 0x6a452a } });
      if (P.w * P.d > 30) P.wall('bench', { window: true });
    }
    P.wall('extinguisher', { solid: false });
    if (R() < 0.7) P.picture();
  },
  e(P, R) {
    const col = FABRIC[Math.floor(R() * FABRIC.length)];
    const c = P.wall('counter', { pos: 0.5 });
    if (c) P.on('computer', c.x, 1.06, c.z, c.rot + Math.PI, { solid: false });
    P.wall('sofa', { window: true, colors: { main: col } });
    P.wall('sofa', { window: true, colors: { main: col } });
    P.at('coffee_table', P.cx, P.cz, 0, { also: P.rug(P.cx, P.cz, 3.4, 2.6, 0x7a2f35) });
    for (const [a, b] of [[0.2, 0.2], [0.8, 0.8]]) P.at('column', P.x0 + P.w * a, P.z0 + P.d * b, 0, { scale: [1, (P.h - 0.02) / 3.39, 1], shrink: 0.75, hp: 400 });
    P.wall('plant_tall');
    P.wall('vending');
    P.picture();
  },
  p(P, R) {
    const c = P.wall('counter', { pos: 0.15 });
    if (c) P.on('register', c.x + (c.rot ? 0 : 0.5), 1.06, c.z, c.rot + Math.PI, { solid: false });
    P.wall('fridge_display');
    if (R() < 0.7) P.wall('fridge_display');
    const along = P.w >= P.d;
    const n = Math.floor(((along ? P.w : P.d) - 1.6) / 2.1);
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n - 0.5) * ((along ? P.w : P.d) - 1.6);
      for (const s of (along ? P.d : P.w) > 7 ? [-1, 1] : [0]) P.at('shelf_shop', along ? P.cx + a : P.cx + s * 1.5, along ? P.cz + s * 1.5 : P.cz + a, along ? Math.PI / 2 : 0, { gap: 0.3 });
    }
    P.wall('vending');
    P.wall('crate');
    P.lamp();
  },
  j(P, R) {
    const c = P.wall('counter', { pos: 0.5 });
    if (c) {
      const f = { n: [0, 0.75], s: [0, -0.75], w: [0.75, 0], e: [-0.75, 0] }[c.side];
      const ax = c.side === 'n' || c.side === 's';
      for (const s of [-0.65, 0, 0.65]) P.at('stool', c.x + f[0] + (ax ? s : 0), c.z + f[1] + (ax ? 0 : s), 0, { force: true, shrink: 0.8 });
      P.on('register', c.x + (ax ? 0.6 : 0), 1.06, c.z + (ax ? 0 : 0.6), c.rot, { solid: false });
    }
    P.wall('jukebox');
    P.wall('booth', { window: true });
    P.wall('bookshelf');
    for (let i = 0; i < 4; i++) {
      const s = P.spot(0.95);
      if (!s) break;
      const t = P.at('round_table', s[0], s[1], 0, { gap: 0.3 });
      if (t) for (const a of [0.4, 2.5, 4.6]) P.at('chair', s[0] + Math.cos(a) * 0.72, s[1] + Math.sin(a) * 0.72, Math.PI / 2 - a + Math.PI, { force: true, shrink: 0.6, hp: 30 });
    }
    if (R() < 0.5) P.wall('piano');
    P.lamp();
  },
  r(P, R) {
    P.wall('shelf_metal');
    P.wall('shelf_metal');
    P.wall('crate', { pos: 0 });
    for (let i = 0; i < 3; i++) P.wall(['barrel', 'crate', 'pallet', 'gas_bottle', 'washer'][Math.floor(R() * 5)], { colors: { main: [0x2f5d8a, 0x8a2f2a, 0x3a6a44][i] } });
    P.wall('electric_panel');
  },
  a(P) {
    const b = P.wall('blackboard', { pos: 0.5 });
    const side = b ? b.side : 'n';
    const ax = side === 'n' || side === 's';
    const f = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] }[side];
    const D = P.wall('desk', { sides: [side], pos: 0.1 });
    void D;
    const L = ax ? P.w : P.d;
    const depth = ax ? P.d : P.w;
    const n = Math.floor((L - 0.6) / 1.35);
    for (let r = 0; r < Math.floor((depth - 2) / 1.25); r++) {
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n - 0.5) * (L - 0.6);
        const g = 1.9 + r * 1.25;
        const x = ax ? P.cx + a : (side === 'w' ? P.x0 : P.x1) + f[0] * g;
        const z = ax ? (side === 'n' ? P.z0 : P.z1) + f[1] * g : P.cz + a;
        const rot = ROT[side] + Math.PI;
        if (P.at('school_desk', x, z, rot, { hp: 35 })) P.at('school_chair', x + f[0] * 0.48, z + f[1] * 0.48, rot, { force: true, solid: false, hp: 20 });
      }
    }
    P.wall('bookshelf_low', { window: true });
    P.wall('trophy', { solid: false });
    P.lamp();
  },
  y(P) {
    for (const s of ['n', 's']) P.wall('bench', { sides: [s], pos: 0.5 });
    P.wall('lockers');
    P.wall('trophy');
    for (let i = 0; i < 3; i++) P.wall('tires');
    P.wall('speaker');
  },
  w(P, R) {
    const n = Math.max(1, Math.floor(P.w / 5.5));
    for (let i = 0; i < n; i++) P.at('car_lift', P.x0 + (P.w * (i + 0.5)) / n, P.cz, 0, { solid: false });
    P.wall('workbench', { window: true });
    P.wall('workbench', { window: true });
    P.wall('toolbox');
    P.wall('toolbox', { colors: { red: 0x24507c } });
    P.wall('shelf_metal');
    for (let i = 0; i < 4; i++) P.wall(R() < 0.5 ? 'tires' : 'barrel', { colors: { main: 0x2f5d8a } });
    P.wall('vending');
    P.wall('extinguisher', { solid: false });
  },
  u(P) {
    P.at('altar', P.cx, P.z0 + 2.2, 0);
    for (const s of [-1, 1]) {
      P.at('candelabra', P.cx + s * 2, P.z0 + 2.2, 0);
      for (let j = 0; j < 4; j++) P.at('column', P.cx + s * (P.w / 2 - 1.5), P.z0 + 3.6 + j * 4.2, 0, { scale: 1, shrink: 0.75, hp: 500, also: null });
      for (let j = 0; j < 6; j++) P.at('pew', P.cx + s * 2.3, P.z0 + 5.4 + j * 1.55, Math.PI, { hp: 80 });
    }
    P.wall('organ', { sides: ['e', 'w'], pos: 0.05, window: true });
    P.at('statue', P.x0 + 1.2, P.z0 + 1.2, 0.5, { scale: 0.8, shrink: 0.6 });
    P.at('statue', P.x1 - 1.2, P.z0 + 1.2, -0.5, { scale: 0.8, shrink: 0.6 });
    // red carpet
    const y = P.y;
    P.isl.batch.box('inner', P.cx - 0.8, y, P.z0 + 3, P.cx + 0.8, y + 0.014, P.z1 - 0.2, 0x8a1f26, DET.fabric);
  },
  i(P, R) {
    P.wall('jukebox');
    P.wall('arcade', { colors: { main: 0x5a2f8a } });
    P.wall('arcade', { colors: { main: 0x2f7a5a } });
    for (let i = 0; i < 4; i++) P.wall('booth', { window: true, gap: 0.05, colors: { main: 0xa8322a } });
    const t = P.at('party_table', P.cx, P.cz, 0);
    if (t) P.chairs(t);
    for (let i = 0; i < 4; i++) {
      const s = P.spot(1);
      if (!s) break;
      const q = P.at('round_table', s[0], s[1], 0, { gap: 0.3 });
      if (q) for (const a of [0.4, 2.5, 4.6]) P.at('chair', s[0] + Math.cos(a) * 0.72, s[1] + Math.sin(a) * 0.72, Math.PI / 2 - a + Math.PI, { force: true, shrink: 0.6, hp: 30 });
    }
    void R;
    P.picture();
    P.lamp();
  },
  z(P) {
    P.wall('pizza_oven', { pos: 0.1 });
    P.run(['fridge', 'fridge', 'kitchen_sink', 'kitchen', 'stove'], { colors: { main: 0xd7dadd } });
    const t = P.at('counter', P.cx, P.cz + 0.4, 0);
    if (t) P.on('plant', t.x + 0.7, 1.06, t.z, 0, { solid: false, scale: 0.5 });
    P.wall('shelf_metal');
    P.wall('extinguisher', { solid: false });
    P.lamp();
  },
  q(P, R) {
    const cols = [0x8c2f34, 0x2f5a8c, 0x3a7a4a, 0x7a3a8c, 0xb0782a, 0x2a8c8a];
    for (let i = 0; i < 9; i++) P.wall('arcade', { colors: { main: cols[i % 6] } });
    P.wall('claw');
    P.wall('jukebox');
    for (let i = 0; i < 5; i++) P.at(i === 4 ? 'claw' : 'arcade', P.cx + (i - 2) * 0.95, P.cz - 0.45, 0, { colors: { main: cols[(i + 2) % 6] } });
    for (let i = 0; i < 4; i++) P.at('arcade', P.cx + (i - 1.5) * 0.95, P.cz + 0.55, Math.PI, { colors: { main: cols[(i + 4) % 6] }, force: true });
    void R;
  },
  t(P) {
    P.wall('curtain', { sides: ['s'], pos: 0.32 });
    P.wall('curtain', { sides: ['s'], pos: 0.68 });
    P.wall('speaker', { sides: ['s'], pos: 0.1 });
    P.wall('speaker', { sides: ['s'], pos: 0.9 });
    const n = Math.floor((P.w - 2.6) / 0.62);
    for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) P.at('theatre_seat', P.x0 + 1.3 + 0.31 + i * 0.62, P.z0 + 1.2 + r * 1.1, 0, { hp: 30, gap: 0 });
  },
  f(P, R) {
    for (let i = 0; i < 9; i++) P.wall(i % 3 === 2 ? 'hay' : 'hay_bale', { kind: 'hedge', tone: 0xd2ae5a });
    const x = P.x0 + 2;
    for (let i = 0; i < 3; i++) P.at('hay_bale', x, P.z1 - 1.6, 0, { force: true, up: i * 0.48, kind: 'hedge', tone: 0xd2ae5a });
    P.wall('workbench');
    P.wall('crate');
    P.wall('barrel', { colors: { main: 0x6a4a2e } });
    P.wall('shelf_metal');
    P.wall('gas_bottle');
    P.at('hay', P.cx + (R() - 0.5) * 4, P.cz - 1.5, 0.4, { kind: 'hedge', tone: 0xd2ae5a, shrink: 0.8 });
  },
  v(P, R) {
    const n = Math.floor((P.w - 3) / 3.2);
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) for (const y of P.h > 5 ? [0, 2] : [0]) P.at('shelf_metal', P.x0 + 2.6 + i * 3.2, P.cz + s * P.d * 0.24, Math.PI / 2, { up: y, force: y > 0, gap: 0.4 });
    for (let i = 0; i < 7; i++) P.wall(['crate', 'crate', 'pallet', 'barrel', 'barrel'][Math.floor(R() * 5)], { colors: { main: [0x2f5d8a, 0x8a2f2a, 0xb0782a][i % 3] } });
    P.wall('electric_panel');
  },
  n(P) {
    P.wall('boiler', { pos: 0 });
    P.wall('boiler', { pos: 0.2 });
    P.wall('generator', { pos: 0.6 });
    P.wall('generator', { pos: 1 });
    for (let i = 0; i < 3; i++) P.wall('electric_panel');
    P.wall('pipes', { up: 2.2, solid: false });
    P.wall('extinguisher', { solid: false });
    P.at('desk', P.cx, P.cz, 0);
  },
};

Object.assign(HouseMixin, {
  _room(S, r, f, y0, y1, stair, plan) {
    S.plan = plan;
    const P = new Placer(this, S, r, f, y0, y1, stair);
    r.P = P;
    const fn = ROOMS[r.type];
    if (fn) fn(P, this.rnd);
    // loot on the free floor
    const n = Math.max(1, Math.round(r.tiles.length / 3));
    for (let i = 0; i < n; i++) {
      const s = P.spot(0.35);
      if (s && (i === 0 ? this.rnd() < 0.62 : this.rnd() < 0.5)) this.lootSpots.push({ x: s[0], y: y0 + 0.02, z: s[1], indoor: true, level: f });
    }
    if (this.rnd() < 0.09) {
      const s = P.spot(0.45);
      if (s) {
        P.occ.push([s[0] - 0.4, s[1] - 0.4, s[0] + 0.4, s[1] + 0.4]);
        this.ammoBoxSpots.push({ x: s[0], y: y0 + 0.02, z: s[1], level: f });
      }
    }
  },

  _chestIn(S, rooms, y0, f) {
    // back against a free wall, biggest rooms first
    for (const r of rooms.slice().sort((a, b) => b.tiles.length - a.tiles.length || a.id - b.id)) {
      const P = r.P;
      for (const side of ['n', 'e', 's', 'w']) {
        const ax = side === 'n' || side === 's';
        for (const q of [0.12, 0.88, 0.35, 0.65]) {
          const x = ax ? P.x0 + P.w * q : side === 'w' ? P.x0 + 0.4 : P.x1 - 0.4;
          const z = ax ? (side === 'n' ? P.z0 + 0.4 : P.z1 - 0.4) : P.z0 + P.d * q;
          if (!P.free(x - 0.5, z - 0.35, x + 0.5, z + 0.35, 0.02) && !P.free(x - 0.35, z - 0.5, x + 0.35, z + 0.5, 0.02)) continue;
          this.chestSpots.push({ x, y: y0 + 0.02, z, ry: ROT[side], level: f });
          P.occ.push([x - 0.5, z - 0.5, x + 0.5, z + 0.5]);
          return;
        }
      }
    }
  },
});
