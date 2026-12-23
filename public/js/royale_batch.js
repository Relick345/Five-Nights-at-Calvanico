// ============================================================================
// CALVANICO ROYALE — chunked static geometry with per-piece removal.
// Everything on the island is written into a few big buffers (one per 80 m
// chunk and layer) that share ONE material. Bricks, plaster, planks, roof
// tiles... are layers of a texture array (surfaces.js) chosen per vertex, so a
// whole city block with its furniture costs a couple of draw calls. Removing a
// piece just collapses its vertices and re-uploads that slice of the buffer.
// ============================================================================
import * as THREE from 'three';
import { LAYER, SURF_GLSL, surfaceUniforms } from './surfaces.js';
import { kitNow } from './kit.js';
import { PROP_DIMS } from './props_dims.js';
import { patchNight } from './nightlight.js';

export const CHUNK = 80;

// surface patterns: 0 = plain colour, n = texture layer n-1, 30+ = road markings
export const DET = {
  flat: 0, plaster: LAYER.plaster + 1, brick: LAYER.brick + 1, planks: LAYER.planks + 1, tiles: LAYER.roof + 1, stone: LAYER.stone + 1,
  asphalt: LAYER.asphalt + 1, paving: LAYER.paving + 1, metal: LAYER.metal + 1, leaf: LAYER.leaf + 1, ceramic: LAYER.tile + 1,
  concrete: LAYER.concrete + 1, parquet: LAYER.parquet + 1, cobble: LAYER.cobble + 1, bark: LAYER.bark + 1, paint: LAYER.paint + 1,
  wood: LAYER.wood + 1, fabric: LAYER.fabric + 1, grass: LAYER.grass + 1, dirt: LAYER.dirt + 1, sand: LAYER.sand + 1, rock: LAYER.rock + 1,
  street: 30, zebra: 31,
};

export const F_PX = 1;
export const F_NX = 2;
export const F_PY = 4;
export const F_NY = 8;
export const F_PZ = 16;
export const F_NZ = 32;
export const F_ALL = 63;

const _c = new THREE.Color();
const srgbCache = new Map();
export function rgbOf(hex) {
  let v = srgbCache.get(hex);
  if (!v) {
    _c.set(hex); // converts sRGB hex to linear working space
    v = [_c.r, _c.g, _c.b];
    srgbCache.set(hex, v);
  }
  return v;
}

const FRAG_PATTERN = `
float rdk = floor(vDet.x + 0.5);
float rRough = 0.8;
#ifdef ROY_DETAIL
vec2 rUv = vec2(0.0); float rLay = -1.0;
if (rdk > 0.5) {
  rLay = rdk > 29.5 ? ${LAYER.asphalt}.0 : rdk - 1.0;
  rUv = vDuv * surfM(rLay);
  vec3 rt = texture(uSurfA, vec3(rUv, rLay)).rgb * 2.0;
  diffuseColor.rgb *= pow(rt, vec3(rLay > 17.5 && rLay < 18.5 ? 0.5 : rLay < 4.5 && rLay > 3.5 ? 0.8 : 1.45)) * (0.92 + 0.16 * rNoise(vDuv * 0.21));
}
#endif
if (rdk > 29.5) {
  vec2 q = vDuv; float m = 0.0;
  float wear = 0.72 + 0.28 * rNoise(q * 3.1);
  if (rdk < 30.5) {
    float aw = max(fwidth(q.x), 0.01);
    float edge = 1.0 - smoothstep(0.07, 0.07 + aw, abs(abs(q.x) - (vDet.z * 0.05 - 0.45)));
    float mid = (1.0 - smoothstep(0.08, 0.08 + aw, abs(q.x))) * step(fract(q.y / 6.0), 0.5);
    m = max(edge * 0.8, mid) * (1.0 - smoothstep(0.25, 0.9, aw));
  } else m = mix(0.4, step(fract(q.x), 0.5), 1.0 - smoothstep(0.2, 0.7, max(fwidth(q.x), fwidth(q.y))));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.61, 0.57), m * wear * 0.9);
}
`;
const FRAG_NORMAL = `
#ifdef ROY_DETAIL
if (rLay > -0.5) {
  vec3 rn = texture(uSurfN, vec3(rUv, rLay)).xyz;
  rRough = rn.z;
  normal = surfN(normal, -vViewPosition, rUv, vec2(rn.x, 1.0 - rn.y) * 2.0 - 1.0, rLay > 17.5 && rLay < 18.5 ? 0.25 : rLay > 4.5 && rLay < 5.5 ? 0.38 : 1.0);
}
#endif
`;

// One shared material. `transparent` variant is used for window glass; `pbr` adds reflections (high quality).
export function makeBatchMaterial({ detail = true, glass = false, finish = false, pbr = false, night = false } = {}) {
  const std = finish || pbr;
  const mat = std ? new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.18, roughness: 0.36 }) : new THREE.MeshLambertMaterial({ vertexColors: true });
  if (glass) {
    mat.transparent = true;
    mat.opacity = 0.42;
    mat.depthWrite = false;
    mat.side = THREE.DoubleSide;
    if (std) {
      mat.roughness = 0.05;
      mat.metalness = 0.3;
    }
  }
  if (detail && !glass) mat.defines = { ...(mat.defines || {}), ROY_DETAIL: 1 };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, surfaceUniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aDet;\nattribute vec2 aUv;\nvarying vec4 vDet;\nvarying vec2 vDuv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDet = aDet; vDuv = aUv;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec4 vDet;
varying vec2 vDuv;
float rHash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float rNoise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(rHash(i), rHash(i+vec2(1,0)), f.x), mix(rHash(i+vec2(0,1)), rHash(i+vec2(1,1)), f.x), f.y); }
${detail && !glass ? SURF_GLSL : ''}`
      )
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FRAG_PATTERN}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${FRAG_NORMAL}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * (vDet.y * 0.02);');
    if (pbr && !glass) {
      // the normal map also carries the roughness: read it before the light set-up
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = 0.8;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vDet.w / 255.0;')
        .replace('#include <lights_physical_fragment>', 'roughnessFactor = mix(clamp(rRough, 0.08, 1.0), 0.32, metalnessFactor);\n#include <lights_physical_fragment>');
    }
    if (night) {
      patchNight(sh);
      sh.fragmentShader = sh.fragmentShader.replace('(vDet.y * 0.02)', '(vDet.y * 0.02 * lampsOn())');
    }
  };
  mat.customProgramCacheKey = () => `roybatch2|${detail ? 1 : 0}|${glass ? 1 : 0}|${std ? 1 : 0}|${pbr ? 1 : 0}|${night ? 1 : 0}`;
  return mat;
}

// how the zones of the Blender props look in the batch: [texture layer, glow, metal]
const ZONE = {
  main: [DET.paint, 0, 0], accent: [DET.fabric, 0, 0], wood: [DET.wood, 0, 0], wood2: [DET.wood, 0, 0], pine: [DET.wood, 0, 0], white: [DET.paint, 0, 0], dark: [DET.flat, 0, 40],
  metal: [DET.paint, 0, 150], steel: [DET.flat, 0, 230], iron: [DET.paint, 0, 120], gold: [DET.flat, 0, 230], ceramic: [DET.flat, 0, 20], stone: [DET.concrete, 0, 0], marble: [DET.plaster, 0, 0],
  brick: [DET.brick, 0, 0], paper: [DET.fabric, 0, 0], glow: [DET.flat, 45, 0], screen: [DET.flat, 32, 0], leaf: [DET.leaf, 0, 0], straw: [DET.fabric, 0, 0], fire: [DET.flat, 48, 0], water: [DET.flat, 5, 90],
  concrete: [DET.concrete, 0, 0], bark: [DET.bark, 0, 0],
};
const SOFT = new Set(['sofa', 'sofa3', 'armchair', 'bed', 'bed_single', 'bunk', 'chair', 'stool', 'booth', 'theatre_seat', 'curtain', 'office_chair', 'tent', 'scarecrow', 'cafe', 'altar']);
const ROCKY = /^rock\d/;
const FALL = { sofa: 0x8c3b34, bed: 0x8a5a34 };

class Buf {
  constructor() {
    this.cap = 2048;
    this.n = 0;
    this.pos = new Float32Array(this.cap * 3);
    this.nor = new Int8Array(this.cap * 4);
    this.col = new Uint8Array(this.cap * 4);
    this.uv = new Float32Array(this.cap * 2);
    this.det = new Uint8Array(this.cap * 4);
    this.icap = 4096;
    this.in = 0;
    this.idx = new Uint32Array(this.icap);
  }

  need(k) {
    if (this.n + k <= this.cap) return;
    while (this.n + k > this.cap) this.cap *= 2;
    const grow = (a, T, s) => {
      const b = new T(this.cap * s);
      b.set(a);
      return b;
    };
    this.pos = grow(this.pos, Float32Array, 3);
    this.nor = grow(this.nor, Int8Array, 4);
    this.col = grow(this.col, Uint8Array, 4);
    this.uv = grow(this.uv, Float32Array, 2);
    this.det = grow(this.det, Uint8Array, 4);
  }

  tri(a, b, c) {
    if (this.in + 3 > this.icap) {
      this.icap *= 2;
      const t = new Uint32Array(this.icap);
      t.set(this.idx);
      this.idx = t;
    }
    this.idx[this.in++] = a;
    this.idx[this.in++] = b;
    this.idx[this.in++] = c;
  }

  vert(x, y, z, nx, ny, nz, r, g, b, u, v, det, emi, extra, met = 0) {
    const i = this.n++;
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.nor[i * 4] = Math.round(nx * 127);
    this.nor[i * 4 + 1] = Math.round(ny * 127);
    this.nor[i * 4 + 2] = Math.round(nz * 127);
    this.col[i * 4] = Math.max(0, Math.min(255, Math.round(r * 255)));
    this.col[i * 4 + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
    this.col[i * 4 + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
    this.col[i * 4 + 3] = 255;
    this.uv[i * 2] = u;
    this.uv[i * 2 + 1] = v;
    this.det[i * 4] = det;
    this.det[i * 4 + 1] = emi;
    this.det[i * 4 + 2] = extra;
    this.det[i * 4 + 3] = met;
    return i;
  }
}

const HEAVY = (g) => [g.attributes.normal, g.attributes.color, g.attributes.aUv, g.attributes.aDet, g.index];
function dropArray() {
  this.array = null;
}

// small chunks for the things that are only drawn close by
const SIZE = { inner: 30, detail: 45, car: 45, carfar: 45 };

export class ChunkBatcher {
  constructor() {
    // main = walls and roofs (seen from far), detail = street props, inner = furniture (only close), glass
    this.layers = { main: new Map(), detail: new Map(), inner: new Map(), car: new Map(), carfar: new Map(), glass: new Map() };
    this.meshes = [];
    this.piece = null; // current piece collecting vertex ranges
  }

  _buf(layer, x, z) {
    const m = this.layers[layer];
    const C = SIZE[layer] || CHUNK;
    const k = `${Math.floor(x / C)},${Math.floor(z / C)}`;
    let b = m.get(k);
    if (!b) m.set(k, (b = new Buf()));
    return b;
  }

  _range(buf, start) {
    if (this.piece) this.piece.ranges.push({ buf, start, count: buf.n - start });
  }

  // axis-aligned box; ao darkens the lower edge a little (cheap contact shadow)
  box(layer, x0, y0, z0, x1, y1, z1, hex, det = 0, { faces = F_ALL, ao = 0, emi = 0, at = null, met = 0 } = {}) {
    let [r, g, b] = rgbOf(hex);
    if (layer === 'inner') {
      // rooms get less sky than facades
      r *= 0.8;
      g *= 0.8;
      b *= 0.8;
    }
    const buf = this._buf(layer, at ? at[0] : (x0 + x1) / 2, at ? at[1] : (z0 + z1) / 2);
    buf.need(24);
    const start = buf.n;
    const lo = 1 - ao;
    const quad = (ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, nx, ny, nz, ua, va, ub, vb, kLow, kHigh) => {
      const i = buf.n;
      buf.vert(ax, ay, az, nx, ny, nz, r * kLow, g * kLow, b * kLow, ua, va, det, emi, 0, met);
      buf.vert(bx, by, bz, nx, ny, nz, r * kLow, g * kLow, b * kLow, ub, va, det, emi, 0, met);
      buf.vert(cx, cy, cz, nx, ny, nz, r * kHigh, g * kHigh, b * kHigh, ub, vb, det, emi, 0, met);
      buf.vert(dx, dy, dz, nx, ny, nz, r * kHigh, g * kHigh, b * kHigh, ua, vb, det, emi, 0, met);
      buf.tri(i, i + 1, i + 2);
      buf.tri(i, i + 2, i + 3);
    };
    if (faces & F_PX) quad(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1, 1, 0, 0, -z1, y0, -z0, y1, lo, 1);
    if (faces & F_NX) quad(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, -1, 0, 0, z0, y0, z1, y1, lo, 1);
    if (faces & F_PZ) quad(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, 0, 0, 1, x0, y0, x1, y1, lo, 1);
    if (faces & F_NZ) quad(x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0, 0, 0, -1, -x1, y0, -x0, y1, lo, 1);
    if (faces & F_PY) quad(x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0, 0, 1, 0, x0, -z1, x1, -z0, 1, 1);
    if (faces & F_NY) quad(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, 0, -1, 0, x0, z0, x1, z1, 0.8, 0.8);
    this._range(buf, start);
  }

  // free quad (a,b,c,d counter-clockwise) with explicit pattern coordinates
  quad(layer, a, b, c, d, hex, det = 0, uv = null, extra = 0, k = 1) {
    const [r, g, bl] = rgbOf(hex);
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = d[0] - a[0];
    const vy = d[1] - a[1];
    const vz = d[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const L = Math.hypot(nx, ny, nz) || 1;
    nx /= L;
    ny /= L;
    nz /= L;
    const buf = this._buf(layer, (a[0] + c[0]) / 2, (a[2] + c[2]) / 2);
    buf.need(4);
    const start = buf.n;
    const lu = Math.hypot(ux, uy, uz);
    const lv = Math.hypot(vx, vy, vz);
    const t = uv || [0, 0, lu, 0, lu, lv, 0, lv];
    [a, b, c, d].forEach((p, i) => buf.vert(p[0], p[1], p[2], nx, ny, nz, r * k, g * k, bl * k, t[i * 2], t[i * 2 + 1], det, 0, extra));
    buf.tri(start, start + 1, start + 2);
    buf.tri(start, start + 2, start + 3);
    this._range(buf, start);
  }

  // any THREE geometry, already positioned (cylinders, spheres, gables...)
  geo(layer, g, hex, det = 0, emi = 0, met = 0, at = null) {
    const [r, gg, b] = rgbOf(hex);
    const p = g.attributes.position;
    const n = g.attributes.normal;
    g.computeBoundingSphere();
    const c = g.boundingSphere.center;
    const buf = this._buf(layer, at ? at[0] : c.x, at ? at[1] : c.z);
    buf.need(p.count);
    const start = buf.n;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      const up = Math.abs(n.getY(i)) > 0.8;
      buf.vert(x, y, z, n.getX(i), n.getY(i), n.getZ(i), r, gg, b, up ? x : x + z, up ? z : y, det, emi, 0, met);
    }
    if (g.index) for (let i = 0; i < g.index.count; i += 3) buf.tri(start + g.index.getX(i), start + g.index.getX(i + 1), start + g.index.getX(i + 2));
    else for (let i = 0; i < p.count; i += 3) buf.tri(start + i, start + i + 1, start + i + 2);
    this._range(buf, start);
    g.dispose();
  }

  /** a Blender prop: rot about the vertical, s = scale (number or [x,y,z]), colors = { zone: hex }, det = { zone: pattern } */
  model(layer, part, x, y, z, rot = 0, s = 1, colors = null, det = null) {
    const recs = (this.lo && kitNow('props_lo')?.get(part)) || (kitNow('props') || kitNow('props_lo'))?.get(part);
    const S = Array.isArray(s) ? s : [s, s, s];
    if (!recs) {
      // the models did not arrive: a plain volume keeps the world playable and equal for everybody
      const d = PROP_DIMS[part];
      if (!d) return;
      const swap = Math.abs(Math.sin(rot)) > 0.7;
      const w = ((d[3] - d[0]) / 2) * S[0];
      const e = ((d[5] - d[2]) / 2) * S[2];
      this.box(layer, x - (swap ? e : w), y + d[1] * S[1], z - (swap ? w : e), x + (swap ? e : w), y + d[4] * S[1], z + (swap ? w : e), colors?.main ?? FALL[part] ?? 0x9a8a74);
      return;
    }
    const c = Math.cos(rot);
    const q = Math.sin(rot);
    for (const r of recs) {
      const glass = r.zone === 'clear';
      const [r0, g0, b0] = colors?.[r.zone] != null ? rgbOf(colors[r.zone]) : [r.base.r, r.base.g, r.base.b];
      const zs = ZONE[r.zone] || [DET.paint, 0, 0];
      const pat = det?.[r.zone] ?? (r.zone === 'main' && SOFT.has(part) ? DET.fabric : r.zone === 'stone' && ROCKY.test(part) ? DET.rock : zs[0]);
      const buf = this._buf(glass ? 'glass' : layer, x, z);
      const n = r.pos.length / 3;
      buf.need(n);
      const start = buf.n;
      for (let i = 0; i < n; i++) {
        const px = r.pos[i * 3] * S[0];
        const py = r.pos[i * 3 + 1] * S[1];
        const pz = r.pos[i * 3 + 2] * S[2];
        let nx = r.nor[i * 4] / 127 / S[0];
        let ny = r.nor[i * 4 + 1] / 127 / S[1];
        let nz = r.nor[i * 4 + 2] / 127 / S[2];
        const L = Math.hypot(nx, ny, nz) || 1;
        nx /= L;
        ny /= L;
        nz /= L;
        const ax = Math.abs(nx);
        const ay = Math.abs(ny);
        const az = Math.abs(nz);
        const u = ax > ay && ax > az ? pz : px;
        const v = ay >= ax && ay >= az ? pz : py;
        buf.vert(x + px * c + pz * q, y + py, z - px * q + pz * c, nx * c + nz * q, ny, -nx * q + nz * c,
          (r0 * r.col[i * 3]) / 255, (g0 * r.col[i * 3 + 1]) / 255, (b0 * r.col[i * 3 + 2]) / 255, u, v, glass ? 0 : pat, zs[1], 0, zs[2]);
      }
      const I = r.idx;
      for (let i = 0; i < I.length; i += 3) buf.tri(start + I[i], start + I[i + 1], start + I[i + 2]);
      this._range(buf, start);
    }
  }

  finish(group, { detail = true, shadows = false, pbr = false, night = false, free = false } = {}) {
    const solid = makeBatchMaterial({ detail, pbr, night });
    const glass = makeBatchMaterial({ glass: true, pbr, night });
    this.materials = [solid, glass];
    for (const [layer, map] of Object.entries(this.layers)) {
      for (const [, b] of map) {
        if (!b.n) continue;
        const g = new THREE.BufferGeometry();
        const pos = new THREE.BufferAttribute(b.pos.slice(0, b.n * 3), 3);
        pos.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('position', pos);
        g.setAttribute('normal', new THREE.BufferAttribute(b.nor.slice(0, b.n * 4), 4, true));
        g.setAttribute('color', new THREE.BufferAttribute(b.col.slice(0, b.n * 4), 4, true));
        g.setAttribute('aUv', new THREE.BufferAttribute(b.uv.slice(0, b.n * 2), 2));
        g.setAttribute('aDet', new THREE.BufferAttribute(b.det.slice(0, b.n * 4), 4));
        g.setIndex(new THREE.BufferAttribute(b.n > 65535 ? b.idx.slice(0, b.in) : new Uint16Array(b.idx.subarray(0, b.in)), 1));
        g.computeBoundingSphere();
        // once on the graphics card only the positions are still needed here (breaking pieces)
        if (free) for (const a of HEAVY(g)) a.onUpload(dropArray);
        const mesh = new THREE.Mesh(g, layer === 'glass' ? glass : solid);
        mesh.matrixAutoUpdate = false;
        mesh.userData.layer = layer;
        mesh.castShadow = shadows && (layer === 'main' || layer === 'detail' || layer === 'car');
        mesh.receiveShadow = shadows && layer !== 'glass';
        if (layer === 'glass') mesh.renderOrder = 2;
        b.mesh = mesh;
        // builder buffers are no longer needed
        b.pos = b.nor = b.col = b.uv = b.det = b.idx = null;
        this.meshes.push(mesh);
        group.add(mesh);
      }
    }
    this.layers = null;
  }

  /** the graphics card lost everything: take the freed arrays from a twin built from the same seed */
  refill(twin) {
    this.meshes.forEach((m, i) => {
      const t = twin.meshes[i];
      const a = HEAVY(m.geometry);
      if (!a.some((q) => !q.array)) return;
      const b = t ? HEAVY(t.geometry) : [];
      if (!t || a.some((q, k) => q.count !== b[k].count)) m.geometry.setDrawRange(0, 0);
      a.forEach((q, k) => (q.array = b[k]?.count === q.count ? b[k].array : new Uint8Array(q.count * q.itemSize)));
    });
  }

  static collapse(piece) {
    for (const r of piece.ranges) {
      const a = r.buf.mesh?.geometry.attributes.position;
      if (!a) continue;
      const s = r.start * 3;
      const x = a.array[s];
      const y = a.array[s + 1];
      const z = a.array[s + 2];
      for (let i = 0; i < r.count; i++) {
        a.array[s + i * 3] = x;
        a.array[s + i * 3 + 1] = y;
        a.array[s + i * 3 + 2] = z;
      }
      a.addUpdateRange(s, r.count * 3);
      a.needsUpdate = true;
    }
    piece.ranges.length = 0;
  }

  cull(cx, cy, cz, far, detailDist, innerDist = 60, carDist = detailDist) {
    for (const m of this.meshes) {
      const s = m.geometry.boundingSphere;
      const d = Math.hypot(s.center.x - cx, s.center.y - cy, s.center.z - cz) - s.radius;
      const l = m.userData.layer;
      m.visible = d < (l === 'main' ? far : l === 'carfar' ? d >= carDist && d < far ? 1e9 : -1e9 : l === 'inner' ? innerDist : l === 'car' ? carDist : detailDist);
    }
  }
}
