// ============================================================================
// CALVANICO ROYALE — building: walls, floors, ramps and roofs in wood, stone
// and metal on a world grid, with a plank-by-plank construction animation,
// editing (3x3 walls, 2x2 floors), structural support and shared hit points.
//   BuildSystem   geometry, instancing, collision, support graph (every client)
//   RoyaleBuild   mixin for CalvanicoRoyaleMode: input, host rules, bots
// Every piece is identified by its slot on the grid ("Bw:x:3:0:-2"), so a
// client can place it at once and the host only has to confirm it.
// ============================================================================
import * as THREE from 'three';
import { terrainHeight } from './royale_world.js';
import { ROYALE_MATS, ROYALE_MAT_IDS, ROYALE_MAT_CAP, ROYALE_BUILD_COST } from './royale_data.js';
import { playTone, playPropShatter } from './audio.js';

export const TILE = 5;
export const LEVEL = 3.75;
// heights count in fifths of a level: a new structure starts at the ground under
// your feet, everything built next to it keeps the same five-step rhythm
const UP = 5;
const STEP = LEVEL / UP;
const TH = 0.2;
const T3 = TILE / 3;
const H3 = LEVEL / 3;
const FULL = 0;
const DIR = [[0, -1], [-1, 0], [0, 1], [1, 0]]; // rot -> uphill direction (rot 0 = looking north, -z)
const PAL = {
  wood: { a: [0xb98a56, 0xa87845, 0xc69a66, 0x9c6d3d], frame: 0x7a5229, trim: 0x5f3e1e, s: [205, 0, 0, 120] },
  stone: { a: [0x9d9a92, 0x8b8982, 0xb0ada4, 0x7f7e79], frame: 0x6d6b66, trim: 0xb9b5aa, s: [225, 0, 0, 0] },
  metal: { a: [0x8ea2b1, 0x7d92a2, 0x9db0be, 0x889caa], frame: 0x4f6170, trim: 0xd9a63a, s: [92, 215, 0, 0] },
};
const _c = new THREE.Color();
const hashN = (a, b = 0, c = 0) => {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

// ---------------------------------------------------------------------------
// GEOMETRY: boards collected one by one (each knows its centre and its turn)
// ---------------------------------------------------------------------------
class Boards {
  constructor() {
    this.p = [];
    this.n = [];
    this.c = [];
    this.s = [];
    this.o = [];
    this.i = [];
  }

  /** solid with 8 corners: q = 4 bottom points then 4 top points (same winding) */
  hexa(q, hex, surf, order, k = 1) {
    const cx = q.reduce((a, v) => a + v[0], 0) / 8;
    const cy = q.reduce((a, v) => a + v[1], 0) / 8;
    const cz = q.reduce((a, v) => a + v[2], 0) / 8;
    _c.set(hex);
    const F = [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
    for (const f of F) {
      const [a, b, c, d] = f.map((i) => q[i]);
      let nx = (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]);
      let ny = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]);
      let nz = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
      const L = Math.hypot(nx, ny, nz);
      if (L < 1e-9) continue;
      nx /= L;
      ny /= L;
      nz /= L;
      const v0 = this.p.length / 3;
      // outward whatever the winding of the caller
      const out = nx * (a[0] - cx) + ny * (a[1] - cy) + nz * (a[2] - cz) >= 0;
      if (!out) nx = -nx, ny = -ny, nz = -nz;
      for (const v of [a, b, c, d]) {
        this.p.push(v[0], v[1], v[2]);
        this.n.push(nx * 127, ny * 127, nz * 127, 0);
        this.c.push(_c.r * k, _c.g * k, _c.b * k);
        this.s.push(...surf);
        this.o.push(cx, cy, cz, order);
      }
      if (out) this.i.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3);
      else this.i.push(v0, v0 + 2, v0 + 1, v0, v0 + 3, v0 + 2);
    }
  }

  box(x0, y0, z0, x1, y1, z1, hex, surf, order, b = 0.012, k = 1) {
    // a slightly tapered face catches the light like a real chamfer
    const w = Math.min(b, (x1 - x0) / 4, (y1 - y0) / 4, (z1 - z0) / 4);
    if (w <= 0.002) return this.hexa([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], hex, surf, order, k);
    const zt = z1 - z0 < y1 - y0;
    if (zt) {
      this.hexa([[x0, y0, z0 + w], [x1, y0, z0 + w], [x1, y0, z1 - w], [x0, y0, z1 - w], [x0, y1, z0 + w], [x1, y1, z0 + w], [x1, y1, z1 - w], [x0, y1, z1 - w]], hex, surf, order, k * 0.8);
      this.hexa([[x0 + w, y0 + w, z0], [x1 - w, y0 + w, z0], [x1 - w, y0 + w, z1], [x0 + w, y0 + w, z1], [x0 + w, y1 - w, z0], [x1 - w, y1 - w, z0], [x1 - w, y1 - w, z1], [x0 + w, y1 - w, z1]], hex, surf, order, k);
    } else {
      this.hexa([[x0, y0 + w, z0], [x1, y0 + w, z0], [x1, y0 + w, z1], [x0, y0 + w, z1], [x0, y1 - w, z0], [x1, y1 - w, z0], [x1, y1 - w, z1], [x0, y1 - w, z1]], hex, surf, order, k * 0.8);
      this.hexa([[x0 + w, y0, z0 + w], [x1 - w, y0, z0 + w], [x1 - w, y0, z1 - w], [x0 + w, y0, z1 - w], [x0 + w, y1, z0 + w], [x1 - w, y1, z0 + w], [x1 - w, y1, z1 - w], [x0 + w, y1, z1 - w]], hex, surf, order, k);
    }
    return undefined;
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.n), 4, true));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aSurf', new THREE.BufferAttribute(new Uint8Array(this.s), 4, true));
    g.setAttribute('aPc', new THREE.Float32BufferAttribute(this.o, 4));
    g.setIndex(this.i);
    return g;
  }
}

/**
 * Panel in its own plane: u along, v up, n = thickness. nu x nv tiles, `mask` bit = removed tile.
 * put(u0,v0,n0,u1,v1,n1, ...) maps it to a wall or to a floor.
 */
function panel(B, mat, U, W, nu, nv, mask, put, frame = true) {
  const P = PAL[mat];
  const du = U / nu;
  const dv = W / nv;
  const has = (i, j) => i >= 0 && j >= 0 && i < nu && j < nv && !(mask & (1 << (j * nu + i)));
  const h = TH / 2;
  const fr = 0.13;
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      if (!has(i, j) || has(i - 1, j)) continue;
      let e = i;
      while (has(e + 1, j)) e++;
      const u0 = i * du;
      const u1 = (e + 1) * du;
      const v0 = j * dv;
      const ord = (v0 / W) * 0.7;
      if (mat === 'wood') {
        const rows = 3;
        for (let r = 0; r < rows; r++) {
          const a = v0 + (dv * r) / rows + 0.012;
          const b = v0 + (dv * (r + 1)) / rows - 0.012;
          const k = hashN(j * 3 + r, i, 3);
          // two planks butt-jointed at a different place on every row
          const cut = u1 - u0 > 2.4 ? u0 + (u1 - u0) * (0.3 + 0.4 * k) : null;
          const segs = cut ? [[u0, cut - 0.008], [cut + 0.008, u1]] : [[u0, u1]];
          segs.forEach(([s0, s1], q) => put(s0, a, -h * 0.55, s1, b, h * (0.5 + 0.12 * hashN(r, j, q)), P.a[Math.floor(hashN(j * 3 + r, q, i) * 4)], P.s, ord + 0.03 * r + 0.08 * q));
        }
      } else if (mat === 'stone') {
        const rows = 3;
        for (let r = 0; r < rows; r++) {
          const a = v0 + (dv * r) / rows + 0.01;
          const b = v0 + (dv * (r + 1)) / rows - 0.01;
          const bw = 0.62;
          const off = ((j * rows + r) % 2) * bw * 0.5;
          for (let s = Math.floor((u0 - off) / bw); ; s++) {
            const s0 = Math.max(u0, off + s * bw + 0.01);
            const s1 = Math.min(u1, off + (s + 1) * bw - 0.01);
            if (s0 >= u1 - 0.02) break;
            if (s1 - s0 < 0.05) continue;
            const q = hashN(s, j * 3 + r, 7);
            put(s0, a, -h * (0.78 + 0.2 * q), s1, b, h * (0.78 + 0.22 * hashN(s, r, j)), P.a[Math.floor(q * 4)], P.s, ord + 0.1 * hashN(s, r, 1), 0.03);
          }
          put(u0, a - 0.02, -h * 0.6, u1, b + 0.02, h * 0.6, 0x5c5a55, P.s, ord, 0); // mortar
        }
      } else {
        const n = Math.max(1, Math.round((u1 - u0) / 0.84));
        for (let s = 0; s < n; s++) {
          const s0 = u0 + ((u1 - u0) * s) / n + 0.008;
          const s1 = u0 + ((u1 - u0) * (s + 1)) / n - 0.008;
          put(s0, v0 + 0.008, -h * 0.4, s1, v0 + dv - 0.008, h * 0.4, P.a[(s + j) % 4], P.s, ord + 0.05 * s);
          const m = (s0 + s1) / 2;
          for (const w of [-0.24, 0, 0.24]) put(m + w - 0.035, v0 + 0.05, -h * 0.75, m + w + 0.035, v0 + dv - 0.05, h * 0.75, P.a[(s + 2) % 4], P.s, ord + 0.05 * s + 0.05, 0.02);
        }
      }
      i = e;
    }
  }
  if (!frame) return;
  // posts and beams on every free edge: the frame follows the edited outline
  const beam = (u0, v0, u1, v1, o) => put(u0, v0, -h, u1, v1, h, mat === 'wood' ? P.frame : P.frame, P.s, o, 0.02);
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      if (!has(i, j)) continue;
      const u0 = i * du;
      const u1 = u0 + du;
      const v0 = j * dv;
      const v1 = v0 + dv;
      const o = (v0 / W) * 0.6;
      if (!has(i - 1, j)) beam(u0, v0, u0 + fr, v1, o);
      if (!has(i + 1, j)) beam(u1 - fr, v0, u1, v1, o + 0.05);
      if (!has(i, j - 1)) beam(u0, v0, u1, v0 + fr, o);
      if (!has(i, j + 1)) beam(u0, v1 - fr, u1, v1, o + 0.25);
    }
  }
  if (!mask && nu === 3) {
    // full wall: the brace / rivets that tell the material from far away
    if (mat === 'wood') {
      const t = 0.09;
      for (const s of [1, -1]) {
        const a = [fr, fr];
        const b = [U - fr, W - fr];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const nx = (-(b[1] - a[1]) / L) * t;
        const ny = ((b[0] - a[0]) / L) * t;
        put.quad([[a[0] + nx, a[1] + ny], [a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny]], s > 0 ? h * 0.55 : -h * 1.0, s > 0 ? h * 1.0 : -h * 0.55, P.frame, P.s, 0.72);
      }
    } else if (mat === 'metal') {
      for (const s of [1, -1]) for (const v of [0.34, 0.66]) put(fr, W * v - 0.07, s > 0 ? h * 0.7 : -h, U - fr, W * v + 0.07, s > 0 ? h : -h * 0.7, P.frame, P.s, 0.6, 0.02);
      for (const s of [1, -1]) for (let k = 0; k < 7; k++) put(0.35 + k * ((U - 0.76) / 6), W * 0.5 - 0.03, s > 0 ? h * 0.7 : -h * 0.86, 0.41 + k * ((U - 0.76) / 6), W * 0.5 + 0.03, s > 0 ? h * 0.86 : -h * 0.7, P.trim, P.s, 0.75, 0.01);
    } else {
      put(0, W - 0.24, -h * 1.12, U, W - fr * 0.6, h * 1.12, P.trim, P.s, 0.7, 0.03);
    }
  }
}

const geoCache = new Map();
/** geometry in piece space: wall along x centred on the edge; floor/ramp/roof centred on the cell, y from the level */
function pieceGeometry(type, mat, mask) {
  const key = `${type}|${mat}|${mask}`;
  let g = geoCache.get(key);
  if (g) return g;
  const B = new Boards();
  const P = PAL[mat];
  const H = TILE / 2;
  if (type === 'w') {
    const put = (u0, v0, n0, u1, v1, n1, hex, s, o, b, k) => B.box(u0 - H, v0, n0, u1 - H, v1, n1, hex, s, o, b, k);
    put.quad = (q, n0, n1, hex, s, o) => B.hexa([...q.map(([u, v]) => [u - H, v, n0]), ...q.map(([u, v]) => [u - H, v, n1])], hex, s, o);
    panel(B, mat, TILE, LEVEL, 3, 3, mask, put);
  } else if (type === 'f') {
    const put = (u0, v0, n0, u1, v1, n1, hex, s, o, b, k) => B.box(u0 - H, n0, v0 - H, u1 - H, n1, v1 - H, hex, s, o, b, k);
    put.quad = () => {};
    panel(B, mat, TILE, TILE, 2, 2, mask, put);
  } else if (type === 'r') {
    // uphill towards -z; mask 1 = only the left half, 2 = only the right half
    const x0 = mask === 2 ? 0 : -H;
    const x1 = mask === 1 ? 0 : H;
    const N = 11;
    for (let i = 0; i < N; i++) {
      const y1 = ((i + 1) / N) * LEVEL;
      const z1 = H - (i / N) * TILE;
      const z0 = H - ((i + 1) / N) * TILE - 0.05;
      const hx = P.a[(i * 3) % 4];
      const o = (i / N) * 0.75;
      if (mat === 'wood') {
        const m = x0 + (x1 - x0) * (0.35 + 0.3 * hashN(i));
        B.box(x0 + 0.06, y1 - 0.09, z0, m - 0.008, y1, z1, hx, P.s, o);
        B.box(m + 0.008, y1 - 0.09, z0, x1 - 0.06, y1, z1, P.a[(i * 3 + 1) % 4], P.s, o + 0.05);
      } else if (mat === 'stone') {
        const n = mask ? 2 : 4;
        for (let k = 0; k < n; k++) {
          const a = x0 + ((x1 - x0) * k) / n;
          B.box(a + 0.01, y1 - LEVEL / N - 0.02, z0, a + (x1 - x0) / n - 0.01, y1 - 0.012 * hashN(i, k), z1, P.a[Math.floor(hashN(i, k) * 4)], P.s, o + 0.03 * k, 0.03);
        }
      } else {
        B.box(x0 + 0.05, y1 - 0.06, z0 + 0.03, x1 - 0.05, y1, z1, hx, P.s, o);
        B.box(x0 + 0.05, y1 - 0.1, z1 - 0.05, x1 - 0.05, y1 + 0.012, z1, P.trim, P.s, o + 0.04, 0.01);
      }
    }
    const rail = (x, w, hex) => B.hexa([[x, -0.18, H], [x + w, -0.18, H], [x + w, LEVEL - 0.42, -H], [x, LEVEL - 0.42, -H], [x, 0.2, H], [x + w, 0.2, H], [x + w, LEVEL - 0.02, -H], [x, LEVEL - 0.02, -H]], hex, P.s, 0);
    rail(x0, 0.12, P.frame);
    rail(x1 - 0.12, 0.12, P.frame);
    rail((x0 + x1) / 2 - 0.05, 0.1, P.trim);
  } else {
    // roof: 0 = pyramid, 1..4 = single slope rising towards rot
    const top = LEVEL * 0.5;
    if (!mask) {
      const N = 7;
      for (let s = 0; s < 4; s++) {
        const [ox, oz] = DIR[s];
        const tx = -oz;
        const tz = ox;
        for (let i = 0; i < N; i++) {
          const a = i / N;
          const b = (i + 1) / N;
          const pt = (k, side, lift) => {
            const r = H * (1 - k);
            return [ox * r + tx * r * side, top * k + lift, oz * r + tz * r * side];
          };
          const t = mat === 'stone' ? 0.17 : 0.1;
          B.hexa([pt(a, -1, -t), pt(a, 1, -t), pt(b, 1, -t), pt(b, -1, -t), pt(a, -1, 0.02), pt(a, 1, 0.02), pt(b + 0.02, 1, 0), pt(b + 0.02, -1, 0)], P.a[(i + s) % 4], P.s, a * 0.8 + s * 0.03);
        }
        // hip beam
        const r = 0.09;
        const cx = ox * H + tx * H;
        const cz = oz * H + tz * H;
        const L = Math.SQRT2 * H;
        const px = (-cz / L) * r;
        const pz = (cx / L) * r;
        B.hexa([[cx + px, -0.12, cz + pz], [cx - px, -0.12, cz - pz], [-px, top - 0.12, -pz], [px, top - 0.12, pz], [cx + px, 0.09, cz + pz], [cx - px, 0.09, cz - pz], [-px, top + 0.09, -pz], [px, top + 0.09, pz]], P.frame, P.s, 0.8);
      }
    } else {
      const N = 8;
      for (let i = 0; i < N; i++) {
        const a = i / N;
        const b = (i + 1) / N;
        const z = (k) => H - k * TILE;
        B.hexa([[-H, a * top - 0.12, z(a)], [H, a * top - 0.12, z(a)], [H, b * top - 0.12, z(b)], [-H, b * top - 0.12, z(b)], [-H, a * top + 0.02, z(a)], [H, a * top + 0.02, z(a)], [H, b * top, z(b)], [-H, b * top, z(b)]], P.a[i % 4], P.s, a * 0.8);
      }
      for (const x of [-H, H - 0.14]) B.hexa([[x, -0.16, H], [x + 0.14, -0.16, H], [x + 0.14, top - 0.16, -H], [x, top - 0.16, -H], [x, 0.08, H], [x + 0.14, 0.08, H], [x + 0.14, top + 0.08, -H], [x, top + 0.08, -H]], P.frame, P.s, 0.8);
    }
  }
  g = B.geometry();
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, LEVEL / 2, 0), 4.4);
  geoCache.set(key, g);
  return g;
}

let mats3 = null;
function materials() {
  if (mats3) return mats3;
  const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  solid.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aSurf; attribute vec4 aPc; attribute vec4 iB;
varying vec4 vSurf; varying vec3 vRest; varying vec3 vB;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vSurf = aSurf; vRest = position;
float kOrd = aPc.w * .82;
float kIn = iB.x >= 1. ? 1. : smoothstep(kOrd, kOrd + .18, iB.x);
vec3 kOff = vec3(sin(aPc.x * 9. + aPc.y * 5.), .9, cos(aPc.z * 7. + aPc.y * 3.)) * (1. - kIn);
float kPop = kIn * (1. + .22 * sin(kIn * 3.1416));
transformed = aPc.xyz + (position - aPc.xyz) * kPop + kOff * .8;
transformed += normal * .05 * iB.z * sin(aPc.x * 11. + aPc.y * 17.);
vB = vec3(iB.y, 1. - kIn, iB.z);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec4 vSurf; varying vec3 vRest; varying vec3 vB;
float bH(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float bN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
 return mix(mix(mix(bH(i),bH(i+vec3(1,0,0)),f.x),mix(bH(i+vec3(0,1,0)),bH(i+vec3(1,1,0)),f.x),f.y),mix(mix(bH(i+vec3(0,0,1)),bH(i+vec3(1,0,1)),f.x),mix(bH(i+vec3(0,1,1)),bH(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float w = fwidth(vRest.x) + fwidth(vRest.y) + fwidth(vRest.z);
  float near = 1. - smoothstep(.01, .06, w);
  float wood = step(.2, vSurf.w), met = step(.5, vSurf.y);
  float grain = wood > .5 ? bN(vRest * vec3(2.2, 38., 38.)) : met > .5 ? bN(vRest * vec3(60., 1.5, 60.)) : bN(vRest * 26.);
  diffuseColor.rgb *= 1. + near * (grain - .5) * (wood > .5 ? .5 : met > .5 ? .16 : .38);
  diffuseColor.rgb *= .86 + .28 * bN(vRest * 1.7);
  float hurt = 1. - vB.x;
  float cr = abs(bN(vRest * 3.1) - .5);
  diffuseColor.rgb *= mix(1., smoothstep(.0, .09, cr) * .55 + .35, smoothstep(.15, .9, hurt) * step(cr, .09 + hurt * .08));
}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.12,.5,1.) * (vB.y * 1.4) + vec3(.5) * vB.z * .35;');
  };
  solid.customProgramCacheKey = () => 'roybuild2';
  const holo = (hex, op) => {
    const m = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, fog: false });
    return m;
  };
  mats3 = { solid, ghost: holo(0x57b6ff, 0.3), bad: holo(0xff4d4d, 0.3), site: holo(0x4aa8ff, 0.16), line: new THREE.LineBasicMaterial({ color: 0xd6efff, transparent: true, opacity: 0.85, fog: false }), lineBad: new THREE.LineBasicMaterial({ color: 0xffb3b3, transparent: true, opacity: 0.85, fog: false }) };
  return mats3;
}

// ---------------------------------------------------------------------------
// SYSTEM
// ---------------------------------------------------------------------------
export class BuildSystem {
  constructor(world, group) {
    this.world = world;
    this.group = group;
    this.map = new Map(); // id -> build
    this.cells = new Map(); // "ix,iz" -> Set(build)
    this.pools = new Map();
    this.sites = new Set();
    this.dirty = false;
    this.M = materials();
    this.dummy = new THREE.Matrix4();
  }

  static parse(id) {
    const [t, a, b, c, d] = id.slice(1).split(':');
    return t === 'w' ? { type: 'w', axis: a, ix: +b, iy: +c, iz: +d } : { type: t, ix: +a, iy: +b, iz: +c };
  }
  static slot(s) {
    return s.type === 'w' ? `Bw:${s.axis}:${s.ix}:${s.iy}:${s.iz}` : `B${s.type === 'c' || s.type === 'r' ? 'v' : 'f'}:${s.ix}:${s.iy}:${s.iz}`;
  }

  /** bounds of a slot */
  static bounds(s) {
    const y0 = s.iy * STEP;
    if (s.type === 'w') {
      if (s.axis === 'x') return [s.ix * TILE, y0, s.iz * TILE - TH / 2, (s.ix + 1) * TILE, y0 + LEVEL, s.iz * TILE + TH / 2];
      return [s.ix * TILE - TH / 2, y0, s.iz * TILE, s.ix * TILE + TH / 2, y0 + LEVEL, (s.iz + 1) * TILE];
    }
    const x = s.ix * TILE;
    const z = s.iz * TILE;
    if (s.type === 'f') return [x, y0 - TH / 2, z, x + TILE, y0 + TH / 2, z + TILE];
    return [x, y0, z, x + TILE, y0 + (s.type === 'c' ? LEVEL * 0.5 : LEVEL), z + TILE];
  }

  _near(b, fn) {
    const cx = Math.floor((b[0] + b[3]) / 2 / TILE);
    const cz = Math.floor((b[2] + b[5]) / 2 / TILE);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const s = this.cells.get(`${cx + i},${cz + j}`);
      if (s) for (const q of s) if (fn(q)) return q;
    }
    return null;
  }

  static touch(a, b) {
    const e = 0.12;
    const ox = Math.min(a[3], b[3]) - Math.max(a[0], b[0]) + e;
    const oy = Math.min(a[4], b[4]) - Math.max(a[1], b[1]) + e;
    const oz = Math.min(a[5], b[5]) - Math.max(a[2], b[2]) + e;
    return ox > 0 && oy > 0 && oz > 0 && Math.max(ox, oy, oz) > 1.2;
  }

  /** level (in steps) an actor builds on: the nearest structure sets the rhythm, else the ground does */
  baseLevel(x, y, z, dx = 0, dz = 0) {
    const cx = Math.floor(x / TILE);
    const cz = Math.floor(z / TILE);
    let near = null;
    let nd = 1e9;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      const c = this.cells.get(`${cx + i},${cz + j}`);
      if (c) for (const q of c) {
        const d = Math.hypot(q.x - x, q.y - y - 1, q.z - z);
        if (d < nd) {
          nd = d;
          near = q;
        }
      }
    }
    if (near) return near.iy + Math.floor(((y + 0.5) / STEP - near.iy) / UP) * UP;
    const h = terrainHeight(x + dx * 3.2, z + dz * 3.2);
    return Math.floor(((h < y && y - h < 1.6 ? h : y) + 0.1) / STEP);
  }

  /** does the slot rest on the terrain or on something of the map? */
  grounded(s) {
    const b = BuildSystem.bounds(s);
    for (const [x, z] of [[b[0], b[2]], [b[3], b[2]], [b[0], b[5]], [b[3], b[5]], [(b[0] + b[3]) / 2, (b[2] + b[5]) / 2]]) if (terrainHeight(x, z) > b[1] - 0.35) return true;
    const arr = this.world.boxesNear((b[0] + b[3]) / 2, (b[2] + b[5]) / 2, 2.9);
    for (let i = 0; i < arr.length; i++) {
      const q = arr[i];
      if (q.piece?.build || q.tag === 'vehicle' || q.tag === 'glass') continue;
      if (q.minX < b[3] + 0.15 && q.maxX > b[0] - 0.15 && q.minZ < b[5] + 0.15 && q.maxZ > b[2] - 0.15 && q.minY < b[4] + 0.1 && q.maxY > b[1] - 0.15) return true;
    }
    return false;
  }

  valid(s) {
    const b = BuildSystem.bounds(s);
    const cx = (b[0] + b[3]) / 2;
    const cz = (b[2] + b[5]) / 2;
    if (Math.abs(cx) > 760 || Math.abs(cz) > 760 || s.iy > 40 * UP) return false;
    if (b[4] < terrainHeight(cx, cz) + 0.35) return false;
    const have = this.map.get(BuildSystem.slot(s));
    if (have) return false;
    // same place, other rhythm: two structures may touch but not cross
    const flat = s.type === 'f' ? 3 : UP;
    const v = s.type === 'r' || s.type === 'c';
    if (this._near(b, (q) => !q.dead && q.ix === s.ix && q.iz === s.iz && Math.abs(q.iy - s.iy) < flat && (v ? q.type === 'r' || q.type === 'c' : q.type === s.type && q.axis === s.axis))) return false;
    return !!this._near(b, (q) => !q.dead && BuildSystem.touch(b, q.bounds)) || this.grounded(s);
  }

  add(s, { mat = 'wood', owner = '', team = -1, mask = FULL, at = performance.now(), damage = 0, instant = false } = {}) {
    const id = BuildSystem.slot(s);
    const old = this.map.get(id);
    if (old) this.remove(id);
    const R = ROYALE_MATS[mat];
    const bounds = BuildSystem.bounds(s);
    const b = {
      id, build: true, kind: 'build', ...s, rot: s.rot || 0, mat, owner, team, mask, at: instant ? at - 60000 : at, damage, bounds,
      maxHp: R.hp, color: PAL[mat].a[0], dead: false, boxes: [], ranges: [], struct: null, size: 3,
      x: (bounds[0] + bounds[3]) / 2, y: (bounds[1] + bounds[4]) / 2, z: (bounds[2] + bounds[5]) / 2, hitAt: 0, pool: null,
      grounded: this.grounded(s),
    };
    Object.defineProperty(b, 'hp', { get: () => this.hpOf(b), set: (v) => { b.damage += this.hpOf(b) - v; } });
    this.map.set(id, b);
    const ck = `${Math.floor(b.x / TILE)},${Math.floor(b.z / TILE)}`;
    if (!this.cells.has(ck)) this.cells.set(ck, new Set());
    this.cells.get(ck).add(b);
    b.ck = ck;
    this._boxes(b);
    this.sites.add(b);
    this.dirty = true;
    return b;
  }

  hpOf(b, now = performance.now()) {
    const R = ROYALE_MATS[b.mat];
    const k = Math.min(1, Math.max(0, (now - b.at) / 1000 / R.build));
    return Math.max(0, R.hp0 + (R.hp - R.hp0) * k - b.damage);
  }

  remove(id) {
    const b = this.map.get(id);
    if (!b) return null;
    b.dead = true;
    for (const q of b.boxes) this.world.removeBox(q);
    b.boxes.length = 0;
    this.cells.get(b.ck)?.delete(b);
    this.sites.delete(b);
    this.map.delete(id);
    this.dirty = true;
    return b;
  }

  edit(id, mask, rot) {
    const b = this.map.get(id);
    if (!b) return;
    b.mask = mask;
    if (rot != null) b.rot = rot;
    for (const q of b.boxes) this.world.removeBox(q);
    b.boxes.length = 0;
    this._boxes(b);
    this.dirty = true;
  }

  _boxes(b) {
    const w = this.world;
    const put = (x0, y0, z0, x1, y1, z1) => {
      const q = w.addBox(x0, y0, z0, x1, y1, z1, 'build');
      q.piece = b;
      b.boxes.push(q);
      return q;
    };
    const [x0, y0, z0, x1, y1, z1] = b.bounds;
    if (b.type === 'w') {
      if (!b.mask) return void put(x0, y0, z0, x1, y1, z1);
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
        if (b.mask & (1 << (j * 3 + i))) continue;
        let e = i;
        while (e < 2 && !(b.mask & (1 << (j * 3 + e + 1)))) e++;
        if (b.axis === 'x') put(x0 + i * T3, y0 + j * H3, z0, x0 + (e + 1) * T3, y0 + (j + 1) * H3, z1);
        else put(x0, y0 + j * H3, z1 - (e + 1) * T3, x1, y0 + (j + 1) * H3, z1 - i * T3);
        i = e;
      }
    } else if (b.type === 'f') {
      if (!b.mask) return void put(x0, y0, z0, x1, y1, z1);
      const h = TILE / 2;
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) if (!(b.mask & (1 << (j * 2 + i)))) put(x0 + i * h, y0, z0 + j * h, x0 + (i + 1) * h, y1, z0 + (j + 1) * h);
    } else {
      const [dx, dz] = DIR[b.rot];
      let a = [x0, z0, x1, z1];
      if (b.type === 'r' && b.mask) {
        // half ramps: left or right of the uphill direction
        const side = b.mask === 1 ? -1 : 1;
        const rx = -dz * side;
        const rz = dx * side;
        const mx = (x0 + x1) / 2;
        const mz = (z0 + z1) / 2;
        a = [rx > 0 ? mx : x0, rz > 0 ? mz : z0, rx < 0 ? mx : x1, rz < 0 ? mz : z1];
      }
      const q = put(a[0], y0 - 0.1, a[1], a[2], y1, a[3]);
      if (b.type === 'c' && !b.mask) {
        const cx = (x0 + x1) / 2;
        const cz = (z0 + z1) / 2;
        q.hf = (x, z) => y0 + LEVEL * 0.5 * Math.max(0, 1 - Math.max(Math.abs(x - cx), Math.abs(z - cz)) / (TILE / 2));
      } else {
        const rise = b.type === 'r' ? LEVEL : LEVEL * 0.5;
        const sx = dx > 0 ? x0 : x1;
        const sz = dz > 0 ? z0 : z1;
        q.hf = (x, z) => y0 + rise * Math.max(0, Math.min(1, (dx ? (x - sx) * dx : (z - sz) * dz) / TILE));
        q.down = [-dx, -dz, rise / TILE];
      }
      q.thick = 0.22;
    }
    return undefined;
  }

  /** ids that lost every path to the ground */
  floating() {
    const seen = new Set();
    const q = [];
    for (const b of this.map.values()) {
      if (b.grounded && !this.grounded(b)) b.grounded = false;
      if (b.grounded) {
        seen.add(b);
        q.push(b);
      }
    }
    while (q.length) {
      const b = q.pop();
      this._near(b.bounds, (o) => {
        if (!seen.has(o) && !o.dead && BuildSystem.touch(b.bounds, o.bounds)) {
          seen.add(o);
          q.push(o);
        }
        return false;
      });
    }
    const out = [];
    for (const b of this.map.values()) if (!seen.has(b)) out.push(b.id);
    return out;
  }

  static matrix(b, out) {
    const x0 = b.ix * TILE;
    const z0 = b.iz * TILE;
    const y = b.iy * STEP;
    if (b.type === 'w') {
      if (b.axis === 'x') return out.makeTranslation(x0 + TILE / 2, y, z0);
      return out.makeRotationY(Math.PI / 2).setPosition(x0, y, z0 + TILE / 2);
    }
    out.makeRotationY(b.type === 'f' ? 0 : (b.rot || 0) * (Math.PI / 2));
    return out.setPosition(x0 + TILE / 2, y, z0 + TILE / 2);
  }

  _pool(key, geo) {
    let p = this.pools.get(key);
    if (!p) this.pools.set(key, (p = { key, geo, mesh: null, cap: 0, list: [] }));
    return p;
  }

  update(now, cam) {
    if (this.dirty) {
      this.dirty = false;
      for (const p of this.pools.values()) p.list.length = 0;
      for (const b of this.map.values()) {
        const k = `${b.type}|${b.mat}|${b.mask}`;
        const p = this._pool(k, null);
        p.geo = p.geo || pieceGeometry(b.type, b.mat, b.mask);
        b.pool = p;
        b.pi = p.list.length;
        p.list.push(b);
      }
      for (const p of this.pools.values()) this._fill(p, now);
    }
    // only what changes: pieces under construction, hits
    for (const b of this.sites) {
      const R = ROYALE_MATS[b.mat];
      const k = Math.min(1, (now - b.at) / 1000 / Math.min(R.build, 6));
      this._write(b, now, k);
      if (k >= 1 && now - b.hitAt > 260) this.sites.delete(b);
    }
    // blue outline of the pieces still going up
    this._site(now, cam);
  }

  _fill(p, now) {
    if (!p.list.length) {
      if (p.mesh) p.mesh.count = 0, (p.mesh.visible = false);
      return;
    }
    if (p.cap < p.list.length) {
      if (p.mesh) {
        this.group.remove(p.mesh);
        p.mesh.dispose();
      }
      p.cap = Math.max(16, p.list.length * 2);
      const g = p.geo.clone();
      g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(p.cap * 4), 4).setUsage(THREE.DynamicDrawUsage));
      p.mesh = new THREE.InstancedMesh(g, this.M.solid, p.cap);
      p.mesh.castShadow = p.mesh.receiveShadow = true;
      p.mesh.frustumCulled = false;
      this.group.add(p.mesh);
    }
    p.mesh.visible = true;
    p.mesh.count = p.list.length;
    p.list.forEach((b, i) => {
      p.mesh.setMatrixAt(i, BuildSystem.matrix(b, this.dummy));
      const R = ROYALE_MATS[b.mat];
      this._write(b, now, Math.min(1, (now - b.at) / 1000 / Math.min(R.build, 6)));
    });
    p.mesh.instanceMatrix.needsUpdate = true;
  }

  _write(b, now, k) {
    const a = b.pool?.mesh?.geometry.attributes.iB;
    if (!a || b.dead) return;
    // building starts with the frame already up, like a real site
    const hit = Math.max(0, 1 - (now - b.hitAt) / 240);
    a.setXYZW(b.pi, k >= 1 ? 1 : 0.16 + k * 0.84, this.hpOf(b, now) / ROYALE_MATS[b.mat].hp, hit, 0);
    a.needsUpdate = true;
  }

  _site(now, cam) {
    if (!this.siteMesh) {
      this.siteMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.M.site, 48);
      this.siteMesh.frustumCulled = false;
      this.siteMesh.renderOrder = 4;
      this.group.add(this.siteMesh);
    }
    let n = 0;
    const v = new THREE.Vector3();
    const s = new THREE.Vector3();
    const q = new THREE.Quaternion();
    for (const b of this.sites) {
      if (n >= 48 || b.type === 'r' || b.type === 'c') continue;
      const R = ROYALE_MATS[b.mat];
      if ((now - b.at) / 1000 >= Math.min(R.build, 6) || (cam && Math.hypot(b.x - cam.x, b.z - cam.z) > 90)) continue;
      const B = b.bounds;
      s.set(B[3] - B[0], B[4] - B[1], B[5] - B[2]);
      this.siteMesh.setMatrixAt(n++, this.dummy.compose(v.set(b.x, b.y, b.z), q, s));
    }
    this.siteMesh.count = n;
    this.siteMesh.visible = n > 0;
    if (n) this.siteMesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const p of this.pools.values()) p.mesh?.dispose();
    this.pools.clear();
    this.map.clear();
  }
}

// ---------------------------------------------------------------------------
// MODE MIXIN
// ---------------------------------------------------------------------------
export const BUILD_PIECES = [
  { t: 'w', name: 'Muro', key: 'Z' },
  { t: 'f', name: 'Pavimento', key: 'X' },
  { t: 'r', name: 'Scala', key: 'C' },
  { t: 'c', name: 'Tetto', key: 'V' },
];

export const RoyaleBuild = {
  _initBuild() {
    this.builds = new BuildSystem(this.world, this.fxGroup);
    this.world.builds = this.builds;
    this.mats = { wood: 0, stone: 0, metal: 0 };
    this.buildMode = false;
    this.buildPiece = 'w';
    this.buildMat = 'wood';
    this.buildTarget = null;
    this.editing = null;
    this._placeAt = 0;
    this._pending = new Map();
    this.previewG = new THREE.Group();
    this.previewG.renderOrder = 6;
    this.world.group.add(this.previewG);
    this.matPops = [];
  },

  addMat(id, n) {
    const got = Math.min(ROYALE_MAT_CAP - this.mats[id], Math.round(n));
    if (got <= 0) return 0;
    this.mats[id] += got;
    this._hudDirty = true;
    this._matPop(id, got);
    return got;
  },

  _nextMat() {
    for (let k = 1; k <= 3; k++) {
      const m = ROYALE_MAT_IDS[(ROYALE_MAT_IDS.indexOf(this.buildMat) + k) % 3];
      if (this.mats[m] >= ROYALE_BUILD_COST || k === 3) {
        this.buildMat = m;
        break;
      }
    }
    this._hudDirty = true;
    this._ghostKey = '';
    playTone(620, 0.05, 'triangle', 0.05);
  },

  setBuildMode(on, piece = null) {
    const me = this.actors.get(this.localId);
    if (on && (!me || !me.alive || me.phase !== 'ground' || me.knocked || me.veh)) return;
    if (this.editing) this._endEdit(false);
    this.buildMode = !!on;
    if (piece) this.buildPiece = piece;
    if (on) {
      this.input.ads = false;
      this.reloadUntil = 0;
      this.useUntil = 0;
      if (this.mats[this.buildMat] < ROYALE_BUILD_COST) {
        const m = ROYALE_MAT_IDS.find((i) => this.mats[i] >= ROYALE_BUILD_COST);
        if (m) this.buildMat = m;
      }
      playTone(500, 0.04, 'triangle', 0.05);
    } else this.buildTarget = null;
    this.input.fire = false;
    this._hudDirty = true;
    this._ghostKey = '';
  },

  /** best slot for the piece in hand: the one whose centre is closest to the point we look at */
  _aimSlot(me, type) {
    const cp = Math.cos(this.camPitch);
    const dx = -Math.sin(this.camYaw) * cp;
    const dy = Math.sin(this.camPitch);
    const dz = -Math.cos(this.camYaw) * cp;
    const ex = me.x;
    const ey = me.y + 1.5;
    const ez = me.z;
    const D = type === 'w' ? 3.1 : type === 'f' ? 3.3 : 3.4;
    const px = ex + dx * D;
    const py = ey + dy * D * 1.25 + (type === 'c' ? 0.9 : 0);
    const pz = ez + dz * D;
    const cx = Math.floor(me.x / TILE);
    const cz = Math.floor(me.z / TILE);
    const cy = this.builds.baseLevel(me.x, me.y, me.z, -Math.sin(this.camYaw), -Math.cos(this.camYaw));
    const rot = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 3 : 1) : dz < 0 ? 0 : 2;
    let best = null;
    let bestD = 99;
    let free = null;
    let freeD = 99;
    const see = (s, mx, my, mz, w = 0) => {
      if ((mx - ex) * dx + (mz - ez) * dz < -1.6) return;
      const d = Math.hypot(mx - px, (my - py) * 0.9, mz - pz) + w;
      if (d < bestD) {
        bestD = d;
        best = s;
      }
      if (d < freeD && d < 4.6 && this.builds.valid(s)) {
        freeD = d;
        free = s;
      }
    };
    for (let ly = -1; ly <= 1; ly++) {
      const iy = cy + ly * UP;
      const y = iy * STEP;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const ix = cx + i;
        const iz = cz + j;
        const x = ix * TILE;
        const z = iz * TILE;
        const h = TILE / 2;
        const low = ly < 0 ? 0.9 : 0;
        if (type === 'w') {
          const ax = Math.abs(dz) >= Math.abs(dx);
          see({ type: 'w', axis: 'x', ix, iy, iz }, x + h, y + LEVEL / 2, z, (ax ? 0 : 2.1) + low);
          see({ type: 'w', axis: 'z', ix, iy, iz }, x, y + LEVEL / 2, z + h, (ax ? 2.1 : 0) + low);
        } else if (type === 'f') see({ type: 'f', ix, iy, iz }, x + h, y, z + h);
        else if (type === 'r') see({ type: 'r', ix, iy, iz, rot }, x + h, y + LEVEL / 2, z + h, low);
        else see({ type: 'c', ix, iy, iz, rot }, x + h, y + LEVEL * 0.25, z + h, low);
      }
    }
    return free || best;
  },

  _stepBuild(me, now) {
    const G = this.previewG;
    // unconfirmed pieces of a client disappear if the host said no
    for (const [id, t] of this._pending) if (now > t) {
      this._pending.delete(id);
      const b = this.builds.map.get(id);
      if (b && b.pending) {
        this.builds.remove(id);
        this.mats[b.mat] = Math.min(ROYALE_MAT_CAP, this.mats[b.mat] + ROYALE_BUILD_COST);
        this._hudDirty = true;
      }
    }
    const on = me && me.alive && me.phase === 'ground' && !me.knocked && !me.veh;
    if (!on) {
      if (this.buildMode) this.setBuildMode(false);
      if (this.editing) this._endEdit(false);
    }
    if (this.editing) {
      this._stepEdit(me, now);
      return;
    }
    if (!this.buildMode || !on) {
      this._tapPlace = false;
      G.visible = false;
      return;
    }
    const s = this._aimSlot(me, this.buildPiece);
    this.buildTarget = s;
    if (!s) {
      G.visible = false;
      return;
    }
    const ok = this.builds.valid(s) && this.mats[this.buildMat] >= ROYALE_BUILD_COST;
    const key = `${BuildSystem.slot(s)}|${s.rot || 0}|${this.buildMat}|${ok}`;
    G.visible = !this.builds.map.has(BuildSystem.slot(s));
    if (key !== this._ghostKey) {
      this._ghostKey = key;
      G.clear();
      const geo = pieceGeometry(s.type, this.buildMat, 0);
      const m = new THREE.Mesh(geo, ok ? this.builds.M.ghost : this.builds.M.bad);
      BuildSystem.matrix({ ...s, rot: s.rot || 0 }, m.matrix);
      m.matrixAutoUpdate = false;
      m.frustumCulled = false;
      const e = (geo.userData.edges = geo.userData.edges || new THREE.EdgesGeometry(outline(s.type)));
      const l = new THREE.LineSegments(e, ok ? this.builds.M.line : this.builds.M.lineBad);
      l.matrix.copy(m.matrix);
      l.matrixAutoUpdate = false;
      G.add(m, l);
    }
    if ((this.input.fire || this._tapPlace) && now >= this._placeAt) {
      this._tapPlace = false;
      if (ok) {
        this._placeAt = now + 95; // turbo building while the button is held
        this._place(me, s);
      } else if (this.mats[this.buildMat] < ROYALE_BUILD_COST) {
        const m = ROYALE_MAT_IDS.find((i) => this.mats[i] >= ROYALE_BUILD_COST);
        if (m) {
          this.buildMat = m;
          this._hudDirty = true;
        } else {
          this._placeAt = now + 700;
          this._banner('Materiali finiti: usa il piccone su alberi, muri e auto', '#fbbf24', 1400);
          playTone(150, 0.08, 'square', 0.05);
        }
      }
    }
  },

  _place(me, s) {
    const id = BuildSystem.slot(s);
    this.mats[this.buildMat] -= ROYALE_BUILD_COST;
    this._hudDirty = true;
    this.builtCount = (this.builtCount || 0) + 1;
    if (!this.isSimHost) {
      const b = this.builds.add(s, { mat: this.buildMat, owner: me.id, team: me.team });
      b.pending = true;
      this._pending.set(id, performance.now() + 1800);
      this._buildSound(b, true);
      this._liftOut(me, b);
    }
    this._sendAction({ k: 'bld', id, t: s.type, rt: s.rot || 0, m: this.buildMat });
  },

  _hostPlace(p, a) {
    if (!p.alive || p.knocked) return false;
    if (!/^B[wfv]:/.test(String(a.id)) || !ROYALE_MATS[a.m]) return false;
    const s = BuildSystem.parse(a.id);
    if (s.type === 'v') s.type = a.t === 'c' ? 'c' : 'r';
    s.rot = (a.rt | 0) & 3;
    const b = BuildSystem.bounds(s);
    if (![s.ix, s.iy, s.iz].every(Number.isInteger)) return false;
    if (Math.hypot((b[0] + b[3]) / 2 - p.x, (b[2] + b[5]) / 2 - p.z) > 15) return false;
    if (!this.builds.valid(s)) return false;
    if (this.builds.map.size > 900) {
      // very long matches: the oldest forgotten piece makes room
      const old = this.builds.map.values().next().value;
      this._emit({ k: 'bgone', ids: [old.id], q: 1 });
    }
    this._emit({ k: 'bld', id: a.id, t: s.type, rt: s.rot, m: a.m, o: p.id });
    return true;
  },

  _applyBuild(ev) {
    const s = BuildSystem.parse(ev.id);
    if (s.type === 'v') s.type = ev.t;
    s.rot = ev.rt || 0;
    const o = this.actors.get(ev.o);
    const have = this.builds.map.get(ev.id);
    if (have && have.pending && ev.o === this.localId && have.mat === ev.m) {
      have.pending = false;
      this._pending.delete(ev.id);
      return;
    }
    const b = this.builds.add(s, { mat: ev.m, owner: ev.o, team: o ? o.team : -1 });
    this._buildSound(b, ev.o === this.localId);
    if (o && (o.id === this.localId || o.ai)) this._liftOut(o, b);
  },

  /** a ramp or a floor placed on our own feet carries us up */
  _liftOut(a, b) {
    if (b.type === 'w') return;
    for (const q of b.boxes) {
      if (a.x < q.minX - 0.3 || a.x > q.maxX + 0.3 || a.z < q.minZ - 0.3 || a.z > q.maxZ + 0.3) continue;
      const top = q.hf ? q.hf(a.x, a.z) : q.maxY;
      if (top > a.y && top - a.y < (b.type === 'f' ? 1.2 : 2.6)) a.y = top + 0.02;
    }
  },

  _buildSound(b, mine) {
    const c = this.engine.camera.position;
    const d = Math.hypot(b.x - c.x, b.z - c.z);
    if (d > 60) return;
    const v = (mine ? 0.09 : 0.05) * (1 - d / 64);
    const f = b.mat === 'wood' ? 190 : b.mat === 'stone' ? 120 : 330;
    playTone(f, 0.07, b.mat === 'metal' ? 'square' : 'triangle', v);
    setTimeout(() => playTone(f * 1.5, 0.05, 'triangle', v * 0.8), 70);
  },

  _hostHitBuild(b, d, p) {
    if (!b || b.dead || d <= 0) return;
    b.damage += d;
    if (this.builds.hpOf(b) <= 0) this._hostBreakBuilds([b.id]);
    else this._emit({ k: 'bhit', id: b.id, d: Math.round(b.damage) });
  },
  _hostBreakBuilds(ids) {
    const list = ids.filter((i) => this.builds.map.has(i));
    if (list.length) this._emit({ k: 'bgone', ids: list });
    this._supportAt = performance.now() + 120;
  },
  /** host, after something fell: whatever hangs in the air follows */
  _stepSupport(now) {
    if (!this._supportAt || now < this._supportAt) return;
    this._supportAt = 0;
    const f = this.builds.floating();
    if (f.length) this._emit({ k: 'bgone', ids: f });
  },

  _applyBuildHit(ev) {
    const b = this.builds.map.get(ev.id);
    if (!b) return;
    b.damage = Math.max(b.damage, ev.d);
    b.hitAt = performance.now();
    this.builds.sites.add(b);
  },
  _applyBuildGone(ev) {
    let snd = 0;
    const cam = this.engine.camera.position;
    let n = 0;
    for (const id of ev.ids || []) {
      const b = this.builds.remove(id);
      if (!b) continue;
      if (this.editing?.b === b) this._endEdit(false);
      const d = Math.hypot(b.x - cam.x, b.z - cam.z);
      if (ev.q || d > 140 || n++ > 14) continue;
      const g = this.world.groundAt(b.x, b.z, b.y);
      this.fx.debris(b.x, b.y, b.z, 1.7, b.color, 14, g);
      this.fx.dust(b.x, b.y, b.z, 1.6, b.mat === 'wood' ? 0xb79a70 : 0xb5b2aa, 4);
      if (d < 70) snd = b.mat;
    }
    if (snd) playPropShatter(snd === 'metal' ? 'metal' : 'wood');
    if (this.breakBar?.piece.dead) this.breakBar.until = Math.min(this.breakBar.until, performance.now() + 150);
  },

  // ------------------------------------------------------------------ edit
  _lookBuild(me, max = 5.6) {
    const c = this.engine.camera;
    const d = new THREE.Vector3();
    c.getWorldDirection(d);
    const o = c.position;
    const h = this.world.raycast(o.x, o.y, o.z, d.x, d.y, d.z, this._camDist + max);
    return h.box?.piece?.build ? h.box.piece : null;
  },
  toggleEdit() {
    const me = this.actors.get(this.localId);
    if (this.editing) return this._endEdit(true);
    if (!me || !me.alive || me.phase !== 'ground' || me.knocked) return undefined;
    const b = this._lookBuild(me);
    if (!b || b.team !== me.team || b.pending) {
      this._banner('Guarda una tua costruzione per modificarla', '#94a3b8', 1000);
      return undefined;
    }
    this.editing = { b, mask: b.mask, rot: b.rot, wasBuild: this.buildMode, paint: null, last: -1 };
    this.buildMode = false;
    this.input.fire = false;
    this.input.ads = false;
    this._drawEdit();
    playTone(700, 0.05, 'sine', 0.05);
    this._hudDirty = true;
    return undefined;
  },
  resetEdit() {
    if (!this.editing) return;
    this.editing.mask = 0;
    this._drawEdit();
    playTone(420, 0.05, 'sine', 0.05);
  },
  _endEdit(save) {
    const E = this.editing;
    this.editing = null;
    this._ghostKey = '';
    this.previewG.clear();
    this._hudDirty = true;
    if (E?.wasBuild) this.buildMode = true;
    if (!E || !save || E.b.dead) return;
    if (E.mask === E.b.mask && E.rot === E.b.rot) return;
    if (!this.isSimHost) this.builds.edit(E.b.id, E.mask, E.rot);
    this._sendAction({ k: 'bed', id: E.b.id, e: E.mask, rt: E.rot });
    playTone(880, 0.07, 'triangle', 0.06);
  },
  _hostEdit(p, a) {
    const b = this.builds.map.get(a.id);
    if (!b || b.team !== p.team || Math.hypot(b.x - p.x, b.z - p.z) > 14) return;
    const lim = b.type === 'w' ? 511 : b.type === 'f' ? 15 : 2;
    const mask = clampI(a.e, 0, lim);
    if ((b.type === 'w' && mask === 511) || (b.type === 'f' && mask === 15)) return;
    this._emit({ k: 'bed', id: a.id, e: mask, rt: (a.rt | 0) & 3 });
  },
  _applyBuildEdit(ev) {
    this.builds.edit(ev.id, ev.e, ev.rt);
  },

  /** tile under the crosshair: wall 0..8, floor 0..3, ramp/roof 0..8 on the plan */
  _editTile() {
    const b = this.editing.b;
    const c = this.engine.camera;
    const d = new THREE.Vector3();
    c.getWorldDirection(d);
    const o = c.position;
    const [x0, y0, z0, x1, y1, z1] = b.bounds;
    if (b.type === 'w') {
      const ax = b.axis === 'x';
      const pl = ax ? (z0 + z1) / 2 : (x0 + x1) / 2;
      const t = (pl - (ax ? o.z : o.x)) / (ax ? d.z : d.x);
      if (!(t > 0)) return -1;
      const u = ax ? (o.x + d.x * t - x0) / T3 : (z1 - (o.z + d.z * t)) / T3;
      const v = (o.y + d.y * t - y0) / H3;
      if (u < -0.35 || u >= 3.35 || v < -0.35 || v >= 3.35) return -1;
      return clampI(Math.floor(v), 0, 2) * 3 + clampI(Math.floor(u), 0, 2);
    }
    const py = b.type === 'f' ? (y0 + y1) / 2 : b.type === 'c' ? y0 + 0.6 : (y0 + y1) / 2;
    const t = (py - o.y) / d.y;
    if (!(t > 0)) return -1;
    const n = b.type === 'f' ? 2 : 3;
    const u = ((o.x + d.x * t - x0) / TILE) * n;
    const v = ((o.z + d.z * t - z0) / TILE) * n;
    if (u < -0.4 || v < -0.4 || u > n + 0.4 || v > n + 0.4) return -1;
    return clampI(Math.floor(v), 0, n - 1) * n + clampI(Math.floor(u), 0, n - 1);
  },
  _stepEdit(me, now) {
    const E = this.editing;
    const b = E.b;
    if (b.dead || Math.hypot(b.x - me.x, b.z - me.z) > 9) return this._endEdit(false);
    this.previewG.visible = true;
    const k = this._editTile();
    if (k !== E.hover) {
      E.hover = k;
      this._drawEdit();
    }
    if (!this.input.fire) {
      E.paint = null;
      E.last = -1;
      return undefined;
    }
    if (k < 0 || k === E.last) return undefined;
    E.last = k;
    if (b.type === 'w' || b.type === 'f') {
      const bit = 1 << k;
      if (E.paint === null) E.paint = !(E.mask & bit);
      const m = E.paint ? E.mask | bit : E.mask & ~bit;
      if (m !== (b.type === 'w' ? 511 : 15)) E.mask = m;
    } else {
      // plan view: a side turns the piece that way, a corner makes it half as wide
      const i = (k % 3) - 1;
      const j = Math.floor(k / 3) - 1;
      if (!i && !j) E.mask = 0;
      else if (!i || !j) {
        E.rot = i ? (i > 0 ? 3 : 1) : j < 0 ? 0 : 2;
        E.mask = b.type === 'c' ? 1 : 0;
      } else if (b.type === 'r') {
        const [dx, dz] = DIR[E.rot];
        E.mask = i * -dz + j * dx < 0 ? 1 : 2;
      }
    }
    playTone(560 + k * 20, 0.04, 'triangle', 0.05);
    this._drawEdit();
    return undefined;
  },
  _drawEdit() {
    const E = this.editing;
    const b = E.b;
    const G = this.previewG;
    G.clear();
    const [x0, y0, z0, x1, y1, z1] = b.bounds;
    if (!this._tileMats) {
      const mk = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, depthTest: false, side: THREE.DoubleSide, fog: false });
      this._tileMats = [mk(0x2f8fff, 0.42), mk(0xffffff, 0.12), mk(0x9fe0ff, 0.6)];
      this._tileGeo = new THREE.PlaneGeometry(1, 1);
    }
    const quad = (cx, cy, cz, w, h, flat, ry, m) => {
      const q = new THREE.Mesh(this._tileGeo, this._tileMats[m]);
      q.position.set(cx, cy, cz);
      if (flat) q.rotation.x = -Math.PI / 2;
      else q.rotation.y = ry;
      q.scale.set(w * 0.95, h * 0.95, 1);
      q.renderOrder = 8;
      G.add(q);
    };
    if (b.type === 'w') {
      for (let k = 0; k < 9; k++) {
        const u = k % 3;
        const v = Math.floor(k / 3);
        const m = k === E.hover ? 2 : E.mask & (1 << k) ? 1 : 0;
        if (b.axis === 'x') quad(x0 + (u + 0.5) * T3, y0 + (v + 0.5) * H3, (z0 + z1) / 2, T3, H3, false, 0, m);
        else quad((x0 + x1) / 2, y0 + (v + 0.5) * H3, z1 - (u + 0.5) * T3, T3, H3, false, Math.PI / 2, m);
      }
    } else if (b.type === 'f') {
      for (let k = 0; k < 4; k++) quad(x0 + ((k % 2) + 0.5) * (TILE / 2), y1 + 0.05, z0 + (Math.floor(k / 2) + 0.5) * (TILE / 2), TILE / 2, TILE / 2, true, 0, k === E.hover ? 2 : E.mask & (1 << k) ? 1 : 0);
    } else {
      const m = new THREE.Mesh(pieceGeometry(b.type, b.mat, E.mask), this.builds.M.ghost);
      BuildSystem.matrix({ ...b, rot: E.rot }, m.matrix);
      m.matrixAutoUpdate = false;
      G.add(m);
      for (let k = 0; k < 9; k++) quad(x0 + ((k % 3) + 0.5) * T3, b.type === 'c' ? y0 + 0.6 : (y0 + y1) / 2, z0 + (Math.floor(k / 3) + 0.5) * T3, T3, T3, true, 0, k === E.hover ? 2 : 1);
    }
  },

  // ------------------------------------------------------------------ bots
  /** a bot under fire puts a wall between itself and the shooter, sometimes a ramp to fight back */
  _botDefend(a, from, now) {
    const ai = a.ai;
    if (!ai || a.phase !== 'ground' || a.knocked || a.veh || (ai.buildAt || 0) > now || (ai.mats ?? 60) < ROYALE_BUILD_COST) return;
    ai.buildAt = now + 2600 + Math.random() * 3000;
    const skill = this.skill.aim;
    if (Math.random() > 0.35 + skill * 0.7) return;
    const dx = from.x - a.x;
    const dz = from.z - a.z;
    if (Math.hypot(dx, dz) < 6) return;
    const ix = Math.floor(a.x / TILE);
    const iz = Math.floor(a.z / TILE);
    const iy = this.builds.baseLevel(a.x, a.y, a.z);
    const ax = Math.abs(dz) > Math.abs(dx);
    const m = ai.mat || (ai.mat = ['wood', 'wood', 'stone', 'metal'][Math.floor(Math.random() * 4)]);
    const w = ax ? { type: 'w', axis: 'x', ix, iy, iz: iz + (dz > 0 ? 1 : 0) } : { type: 'w', axis: 'z', ix: ix + (dx > 0 ? 1 : 0), iy, iz };
    const go = (s) => {
      if ((ai.mats ?? 60) < ROYALE_BUILD_COST) return;
      if (this._hostPlace(a, { id: BuildSystem.slot(s), t: s.type, rt: s.rot || 0, m })) ai.mats = (ai.mats ?? 60) - ROYALE_BUILD_COST;
    };
    go(w);
    if (Math.random() < skill) setTimeout(() => {
      if (!this.active || !a.alive || !this.isSimHost) return;
      go({ type: 'r', ix, iy, iz, rot: ax ? (dz < 0 ? 0 : 2) : dx < 0 ? 1 : 3 });
    }, 260 + Math.random() * 240);
    if (Math.random() < skill * 0.5) setTimeout(() => {
      if (!this.active || !a.alive || !this.isSimHost) return;
      for (const s of ax ? [{ type: 'w', axis: 'z', ix, iy, iz }, { type: 'w', axis: 'z', ix: ix + 1, iy, iz }] : [{ type: 'w', axis: 'x', ix, iy, iz }, { type: 'w', axis: 'x', ix, iy, iz: iz + 1 }]) go(s);
    }, 620);
  },
};

function clampI(v, a, b) {
  v = Math.round(Number(v) || 0);
  return v < a ? a : v > b ? b : v;
}
const outlines = {};
function outline(type) {
  if (outlines[type]) return outlines[type];
  const H = TILE / 2;
  let g;
  if (type === 'w') g = new THREE.BoxGeometry(TILE, LEVEL, TH).translate(0, LEVEL / 2, 0);
  else if (type === 'f') g = new THREE.BoxGeometry(TILE, TH, TILE);
  else if (type === 'r') g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-H, 0, H, H, 0, H, H, LEVEL, -H, -H, 0, H, H, LEVEL, -H, -H, LEVEL, -H], 3));
  else g = new THREE.ConeGeometry(H * Math.SQRT2, LEVEL / 2, 4, 1, true).rotateY(Math.PI / 4).translate(0, LEVEL / 4, 0);
  return (outlines[type] = g);
}
