// ============================================================================
// CALVANICO ROYALE — chunked static geometry with per-piece removal.
// Everything on the island is written into a few big buffers (one per 80 m
// chunk and layer) that share ONE Lambert material: brick, plaster, planks,
// roof tiles, asphalt... are drawn by a tiny procedural pattern in the shader,
// so a whole city block costs a single draw call. Removing a piece just
// collapses its vertices and re-uploads that slice of the buffer.
// ============================================================================
import * as THREE from 'three';

export const CHUNK = 80;

// surface patterns (must match the shader below)
export const DET = {
  flat: 0, plaster: 1, brick: 2, planks: 3, tiles: 4, stone: 5,
  asphalt: 6, street: 7, paving: 8, zebra: 9, metal: 10, leaf: 11,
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
#ifdef ROY_DETAIL
{
  float dk = floor(vDet.x + 0.5);
  vec2 q = vDuv;
  float fw = max(fwidth(q.x), fwidth(q.y));
  float fade = 1.0 - smoothstep(0.06, 0.3, fw);
  if (dk > 0.5) {
    float m = 1.0;
    if (dk < 1.5) { m = 0.95 + 0.09 * rNoise(q * 1.7) ; m = mix(1.0, m, 1.0 - smoothstep(0.3, 1.2, fw)); }
    else if (dk < 2.5) {
      float row = floor(q.y / 0.22); vec2 b = vec2(q.x / 0.52 + mod(row, 2.0) * 0.5, q.y / 0.22);
      vec2 f = fract(b); float mortar = step(f.x, 0.05) + step(f.y, 0.1);
      m = mix(1.0, mix(0.86 + 0.22 * rHash(floor(b)), 1.25, min(mortar, 1.0)), fade);
    } else if (dk < 3.5) {
      float row = floor(q.y / 0.24); float f = fract(q.y / 0.24);
      m = mix(1.0, (0.86 + 0.2 * rHash(vec2(row, floor(q.x / 2.6 + rHash(vec2(row, 3.0)))))) * (f < 0.09 ? 0.62 : 1.0), fade);
    } else if (dk < 4.5) {
      vec2 b = q / vec2(0.42, 0.36); b.x += mod(floor(b.y), 2.0) * 0.5; vec2 f = fract(b);
      m = mix(1.0, (0.82 + 0.26 * rHash(floor(b))) * (0.72 + 0.34 * f.y) , fade);
    } else if (dk < 5.5) {
      float row = floor(q.y / 0.55); vec2 b = vec2(q.x / 1.1 + mod(row, 2.0) * 0.5, q.y / 0.55); vec2 f = fract(b);
      m = mix(1.0, (0.84 + 0.26 * rHash(floor(b))) * ((f.x < 0.04 || f.y < 0.07) ? 0.66 : 1.0), fade);
    } else if (dk < 6.5) { m = mix(1.0, 0.9 + 0.12 * rNoise(q * 1.3) + 0.16 * (rHash(floor(q * 34.0)) - 0.5) * (1.0 - smoothstep(0.01, 0.05, fw)), fade); }
    else if (dk < 7.5) {
      m = mix(1.0, 0.9 + 0.12 * rNoise(q * 1.1) + 0.18 * (rHash(floor(q * 34.0)) - 0.5) * (1.0 - smoothstep(0.01, 0.05, fw)), fade);
      float aw = max(fwidth(q.x), 0.01);
      float edge = 1.0 - smoothstep(0.07, 0.07 + aw, abs(abs(q.x) - (vDet.z * 0.05 - 0.45)));
      float mid = (1.0 - smoothstep(0.08, 0.08 + aw, abs(q.x))) * step(fract(q.y / 6.0), 0.5);
      m += (edge * 2.2 + mid * 3.4) * (1.0 - smoothstep(0.25, 0.9, aw));
    } else if (dk < 8.5) {
      vec2 f = fract(q / 0.8); m = mix(1.0, (0.92 + 0.12 * rHash(floor(q / 0.8))) * ((f.x < 0.05 || f.y < 0.05) ? 0.76 : 1.0), fade);
    } else if (dk < 9.5) { m = mix(2.4, fract(q.x / 1.0) < 0.5 ? 4.2 : 1.0, 1.0 - smoothstep(0.2, 0.7, fw)); }
    else if (dk < 10.5) { m = mix(1.0, 0.84 + 0.26 * abs(sin(q.x * 9.0)), fade); }
    else { m = mix(1.0, 0.72 + 0.5 * rNoise(q * 4.0), 1.0 - smoothstep(0.1, 0.5, fw)); }
    // Weathering lives in surface coordinates and fades out before it aliases.
    if (fade > 0.0 && dk < 6.5) {
      vec2 grain = dk == 3.0 ? vec2(1.6, 52.0) : vec2(18.0);
      m *= 1.0 + fade * (0.17 * (rNoise(q * grain) - 0.5)
          + 0.14 * (rNoise(q * vec2(3.2, 0.83)) - 0.5));
    }
    diffuseColor.rgb *= m;
  }
}
#endif
`;

// One shared material. `transparent` variant is used for window glass.
export function makeBatchMaterial({ detail = true, glass = false, finish = false } = {}) {
  const mat = finish ? new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.18, roughness: 0.36 }) : new THREE.MeshLambertMaterial({ vertexColors: true });
  if (glass) {
    mat.transparent = true;
    mat.opacity = 0.42;
    mat.depthWrite = false;
    mat.side = THREE.DoubleSide;
  }
  if (detail && !glass) mat.defines = { ...(mat.defines || {}), ROY_DETAIL: 1 };
  mat.onBeforeCompile = (sh) => {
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
float rNoise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(rHash(i), rHash(i+vec2(1,0)), f.x), mix(rHash(i+vec2(0,1)), rHash(i+vec2(1,1)), f.x), f.y); }`
      )
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FRAG_PATTERN}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * (vDet.y * 0.02);');
  };
  mat.customProgramCacheKey = () => `roybatch|${detail ? 1 : 0}|${glass ? 1 : 0}`;
  return mat;
}

class Buf {
  constructor() {
    this.cap = 2048;
    this.n = 0;
    this.pos = new Float32Array(this.cap * 3);
    this.nor = new Int8Array(this.cap * 4);
    this.col = new Uint8Array(this.cap * 4);
    this.uv = new Float32Array(this.cap * 2);
    this.det = new Uint8Array(this.cap * 4);
    this.idx = [];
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

  vert(x, y, z, nx, ny, nz, r, g, b, u, v, det, emi, extra) {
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
    return i;
  }
}

export class ChunkBatcher {
  constructor() {
    this.layers = { main: new Map(), detail: new Map(), glass: new Map() };
    this.meshes = [];
    this.piece = null; // current piece collecting vertex ranges
  }

  _buf(layer, x, z) {
    const m = this.layers[layer];
    const k = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
    let b = m.get(k);
    if (!b) m.set(k, (b = new Buf()));
    return b;
  }

  _range(buf, start) {
    if (this.piece) this.piece.ranges.push({ buf, start, count: buf.n - start });
  }

  // axis-aligned box; ao darkens the lower edge a little (cheap contact shadow)
  box(layer, x0, y0, z0, x1, y1, z1, hex, det = 0, { faces = F_ALL, ao = 0, emi = 0, at = null } = {}) {
    const [r, g, b] = rgbOf(hex);
    const buf = this._buf(layer, at ? at[0] : (x0 + x1) / 2, at ? at[1] : (z0 + z1) / 2);
    buf.need(24);
    const start = buf.n;
    const lo = 1 - ao;
    const quad = (ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, nx, ny, nz, ua, va, ub, vb, kLow, kHigh) => {
      const i = buf.n;
      buf.vert(ax, ay, az, nx, ny, nz, r * kLow, g * kLow, b * kLow, ua, va, det, emi, 0);
      buf.vert(bx, by, bz, nx, ny, nz, r * kLow, g * kLow, b * kLow, ub, va, det, emi, 0);
      buf.vert(cx, cy, cz, nx, ny, nz, r * kHigh, g * kHigh, b * kHigh, ub, vb, det, emi, 0);
      buf.vert(dx, dy, dz, nx, ny, nz, r * kHigh, g * kHigh, b * kHigh, ua, vb, det, emi, 0);
      buf.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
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
    buf.idx.push(start, start + 1, start + 2, start, start + 2, start + 3);
    this._range(buf, start);
  }

  // any THREE geometry, already positioned (cylinders, spheres, gables...)
  geo(layer, g, hex, det = 0, emi = 0) {
    const [r, gg, b] = rgbOf(hex);
    const p = g.attributes.position;
    const n = g.attributes.normal;
    g.computeBoundingSphere();
    const c = g.boundingSphere.center;
    const buf = this._buf(layer, c.x, c.z);
    buf.need(p.count);
    const start = buf.n;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      buf.vert(x, y, z, n.getX(i), n.getY(i), n.getZ(i), r, gg, b, x + z, y, det, emi, 0);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) buf.idx.push(start + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) buf.idx.push(start + i);
    this._range(buf, start);
    g.dispose();
  }

  finish(group, { detail = true, shadows = false } = {}) {
    const solid = makeBatchMaterial({ detail });
    const glass = makeBatchMaterial({ glass: true });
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
        g.setIndex(new THREE.BufferAttribute(b.n > 65535 ? new Uint32Array(b.idx) : new Uint16Array(b.idx), 1));
        g.computeBoundingSphere();
        const mesh = new THREE.Mesh(g, layer === 'glass' ? glass : solid);
        mesh.matrixAutoUpdate = false;
        mesh.userData.layer = layer;
        mesh.castShadow = shadows && layer === 'main';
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

  cull(cx, cy, cz, far, detailDist) {
    for (const m of this.meshes) {
      const s = m.geometry.boundingSphere;
      const d = Math.hypot(s.center.x - cx, s.center.y - cy, s.center.z - cz) - s.radius;
      m.visible = d < (m.userData.layer === 'main' ? far : detailDist);
    }
  }
}
