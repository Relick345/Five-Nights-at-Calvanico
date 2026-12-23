// ============================================================================
// Trees, bushes and grass made of leaf cards (foliage atlas drawn by
// scripts/blender/build_textures.py). Used by the Royale island, the GP tracks
// and the gardens: every species is one geometry, drawn with InstancedMesh.
// ============================================================================
import * as THREE from 'three';
import { patchNight } from './nightlight.js';
import { FOLIAGE, foliageTex, foliageUniform, loadFoliage } from './surfaces.js';

export const wind = { value: 0 };
export const SPECIES = ['oak', 'autumn', 'olive', 'umbrella', 'fir', 'cypress', 'palm', 'dead'];

function rng(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Plant {
  constructor() {
    this.p = [];
    this.n = [];
    this.u = [];
    this.c = [];
    this.i = [];
  }

  v(x, y, z, nx, ny, nz, u, v, r, g, b) {
    this.p.push(x, y, z);
    this.n.push(nx, ny, nz);
    this.u.push(u, v);
    this.c.push(r, g, b);
    return this.p.length / 3 - 1;
  }

  // tapered branch between two points (bark: uv.x < 0 tells the shader to skip the atlas)
  limb(a, b, r0, r1, seg = 6, col = [0.13, 0.08, 0.05]) {
    const d = new THREE.Vector3().subVectors(b, a);
    const L = d.length();
    d.divideScalar(L);
    const s = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const x = new THREE.Vector3().crossVectors(s, d).normalize();
    const y = new THREE.Vector3().crossVectors(d, x);
    const k = this.p.length / 3;
    for (const [c, r, t] of [[a, r0, 0], [b, r1, 1]]) {
      for (let i = 0; i <= seg; i++) {
        const q = (i / seg) * Math.PI * 2;
        const nx = x.x * Math.cos(q) + y.x * Math.sin(q);
        const ny = x.y * Math.cos(q) + y.y * Math.sin(q);
        const nz = x.z * Math.cos(q) + y.z * Math.sin(q);
        const m = 0.8 + 0.3 * t;
        this.v(c.x + nx * r, c.y + ny * r, c.z + nz * r, nx, ny, nz, -1 - i / seg, t * L, col[0] * m, col[1] * m, col[2] * m);
      }
    }
    for (let i = 0; i < seg; i++) this.i.push(k + i, k + i + seg + 1, k + i + 1, k + i + 1, k + i + seg + 1, k + i + seg + 2);
  }

  /** leaf card: centre, half axes, atlas cell, normal origin, shade. `bend` folds it along the middle */
  card(c, ax, ay, cell, o, k, tint = [1, 1, 1], bend = 0) {
    const u0 = (cell % 4) / 4;
    const v1 = 1 - Math.floor(cell / 4) / 2;
    const e = 0.004;
    const nn = new THREE.Vector3().crossVectors(ax, ay).normalize();
    const s = this.p.length / 3;
    const cols = bend ? 3 : 2;
    const v = new THREE.Vector3();
    const n = new THREE.Vector3();
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < cols; i++) {
        const a = (i / (cols - 1)) * 2 - 1;
        const b = j * 2 - 1;
        v.copy(c).addScaledVector(ax, a).addScaledVector(ay, b);
        if (bend) v.addScaledVector(nn, -Math.abs(a) * bend);
        n.copy(v).sub(o).normalize().lerp(new THREE.Vector3(0, 1, 0), 0.25).normalize();
        this.v(v.x, v.y, v.z, n.x, n.y, n.z, u0 + e + ((a + 1) / 2) * (0.25 - 2 * e), v1 - 0.5 + e + ((b + 1) / 2) * (0.5 - 2 * e), k * tint[0], k * tint[1], k * tint[2]);
      }
    }
    for (let i = 0; i < cols - 1; i++) this.i.push(s + i, s + i + 1, s + i + cols + 1, s + i, s + i + cols + 1, s + i + cols);
  }

  done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    return g;
  }
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// a crown: cards spread on (and a few inside) a group of ellipsoids
function crown(P, R, blobs, count, size, cell, tint = [1, 1, 1], flat = 0.35) {
  const vol = blobs.map((b) => b[3] * b[3] * b[4] || 1);
  const sum = vol.reduce((a, b) => a + b, 0);
  let lo = 1e9;
  let hi = -1e9;
  for (const b of blobs) {
    lo = Math.min(lo, b[1] - b[4]);
    hi = Math.max(hi, b[1] + b[4]);
  }
  blobs.forEach((b, bi) => {
    const m = Math.max(1, Math.round((count * vol[bi]) / sum));
    const o = V(b[0], b[1] - b[4] * 0.35, b[2]);
    for (let i = 0; i < m; i++) {
      // golden spiral: even cover without holes
      const y = 1 - (2 * (i + 0.5)) / m;
      const a = i * 2.39996 + R() * 0.7 + bi;
      const q = Math.sqrt(1 - y * y);
      const d = V(Math.cos(a) * q, y, Math.sin(a) * q);
      const rad = i % 5 === 0 ? 0.45 : 0.74 + R() * 0.24;
      const c = V(b[0] + d.x * b[3] * rad, b[1] + d.y * b[4] * rad, b[2] + d.z * b[3] * rad);
      const nrm = d.clone().add(V((R() - 0.5) * 1.1, (R() - 0.3) * 0.9 + flat, (R() - 0.5) * 1.1)).normalize();
      const ax = V(0, 1, 0).cross(nrm);
      if (ax.lengthSq() < 0.01) ax.set(1, 0, 0);
      ax.normalize().applyAxisAngle(nrm, R() * 6.28);
      const ay = nrm.clone().cross(ax);
      const s = size * (0.82 + R() * 0.4);
      const h = (c.y - lo) / (hi - lo);
      const k = (0.5 + 0.62 * h) * (rad < 0.6 ? 0.62 : 0.88 + R() * 0.24);
      P.card(c, ax.multiplyScalar(s), ay.multiplyScalar(s), cell, o, k, tint, s * 0.22);
    }
  });
}

// lod 0 = close, 1 = far, 2 = very cheap (phones)
export function treeGeometry(kind, lod = 0) {
  const R = rng(kind.length * 977 + kind.charCodeAt(0));
  const P = new Plant();
  const seg = lod ? 4 : 8;
  const N = (a, b, c) => (lod === 0 ? a : lod === 1 ? b : c);
  if (kind === 'oak' || kind === 'autumn') {
    const tint = kind === 'autumn' ? [2.35, 0.82, 0.42] : [1, 1, 1];
    const top = V(0.12, 3.1, -0.08);
    P.limb(V(0, -0.4, 0), top, 0.42, 0.27, seg);
    const B = [[0, 6.2, 0, 2.5, 1.9], [1.7, 4.9, 0.6, 1.7, 1.25], [-1.6, 5.1, -0.8, 1.75, 1.3], [-0.7, 4.7, 1.6, 1.6, 1.15], [0.8, 5.2, -1.6, 1.6, 1.2]];
    if (lod === 0) for (const b of B) P.limb(top.clone().add(V(0, -0.3, 0)), V(b[0] * 0.8, b[1] - 0.3, b[2] * 0.8), 0.19, 0.06, 5);
    crown(P, R, lod ? [[0, 5.5, 0, 2.7, 2.2]] : B, N(74, 22, 13), N(1.12, 1.8, 2.2), FOLIAGE.oak, tint);
  } else if (kind === 'olive') {
    P.limb(V(0, -0.3, 0), V(0.35, 1.2, 0.1), 0.42, 0.26, seg, [0.2, 0.17, 0.13]);
    if (lod === 0) for (const [x, z] of [[1.1, 0.5], [-0.8, 0.7], [0.2, -1.1]]) P.limb(V(0.33, 1.1, 0.1), V(x, 2.6, z), 0.18, 0.06, 5, [0.2, 0.17, 0.13]);
    crown(P, R, lod ? [[0.1, 3.1, 0, 2, 1.4]] : [[0.9, 3.1, 0.4, 1.4, 1.05], [-0.8, 3, 0.6, 1.35, 1], [0.1, 3.5, -0.8, 1.45, 1.1]], N(46, 16, 10), N(0.95, 1.5, 1.8), FOLIAGE.olive);
  } else if (kind === 'umbrella') {
    const bark = [0.2, 0.105, 0.065];
    P.limb(V(0, -0.4, 0), V(0.35, 4, 0.1), 0.38, 0.29, seg, bark);
    P.limb(V(0.35, 4, 0.1), V(0.15, 7.2, -0.1), 0.29, 0.19, seg, bark);
    if (lod === 0) for (let i = 0; i < 7; i++) {
      const a = i * 0.9;
      P.limb(V(0.18, 6.5 + (i % 3) * 0.35, 0), V(Math.cos(a) * 2.5, 8.6, Math.sin(a) * 2.5), 0.11, 0.04, 4, bark);
    }
    crown(P, R, lod ? [[0.1, 8.9, 0, 3.6, 1.2]] : [[0, 9.2, 0, 3, 1.05], [2, 8.7, 0.8, 1.9, 0.8], [-1.9, 8.7, 0.9, 1.9, 0.8], [0.1, 8.6, -2.1, 1.9, 0.8]], N(60, 20, 12), N(1.15, 1.8, 2.3), FOLIAGE.pine, [0.95, 1, 0.9], 0.9);
  } else if (kind === 'fir') {
    P.limb(V(0, -0.4, 0), V(0, 10.2, 0), 0.32, 0.03, seg, [0.12, 0.08, 0.06]);
    const L = N(11, 6, 4);
    for (let l = 0; l < L; l++) {
      const t = l / (L - 1);
      const y = 1.5 + t * 8.1;
      const len = (1 - t) * 2.75 + 0.42;
      const m = N(6, 4, 3);
      for (let i = 0; i < m; i++) {
        const a = (i / m) * Math.PI * 2 + l * 1.1 + R() * 0.3;
        const dir = V(Math.cos(a), -0.32 + t * 0.55, Math.sin(a)).normalize();
        const side = V(-Math.sin(a), 0, Math.cos(a));
        const w = len * N(0.52, 0.72, 0.9);
        P.card(V(0, y, 0).addScaledVector(dir, len * 0.5), dir.clone().multiplyScalar(len * 0.54), side.multiplyScalar(w), FOLIAGE.fir, V(0, y - 1.2, 0), 0.62 + 0.5 * t + R() * 0.15, [1, 1, 1]);
        P.card(V(0, y + 0.1, 0).addScaledVector(dir, len * 0.5), dir.clone().multiplyScalar(len * 0.54), V(0, w * 0.55, 0), FOLIAGE.fir, V(0, y - 1.2, 0), 0.5 + 0.45 * t, [1, 1, 1]);
      }
    }
    P.card(V(0, 10, 0), V(0, 0.75, 0), V(0.32, 0, 0), FOLIAGE.fir, V(0, 9, 0), 1.1);
  } else if (kind === 'cypress') {
    P.limb(V(0, -0.4, 0), V(0, 1.4, 0), 0.2, 0.15, seg);
    const L = N(12, 6, 4);
    for (let l = 0; l < L; l++) {
      const t = l / (L - 1);
      const y = 0.9 + t * 8;
      const r = 0.85 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.86)), 0.7) + 0.1;
      const m = N(5, 3, 3);
      for (let i = 0; i < m; i++) {
        const a = (i / m) * Math.PI * 2 + l * 0.8;
        const d = V(Math.cos(a), 0, Math.sin(a));
        P.card(V(0, y, 0).addScaledVector(d, r * 0.5), V(0, N(0.95, 1.4, 1.9), 0).addScaledVector(d, -0.15), V(-d.z, 0, d.x).multiplyScalar(r * 1.05), FOLIAGE.bush, V(0, y - 0.4, 0), 0.5 + 0.35 * t + R() * 0.1, [0.72, 0.86, 0.9], 0.12);
      }
    }
  } else if (kind === 'palm') {
    const bark = [0.24, 0.17, 0.1];
    P.limb(V(0, -0.4, 0), V(0.35, 3.4, 0), 0.27, 0.2, seg, bark);
    P.limb(V(0.35, 3.4, 0), V(0.95, 6.8, 0), 0.2, 0.17, seg, bark);
    const m = N(15, 9, 7);
    for (let i = 0; i < m; i++) {
      const a = i * 2.4;
      const up = 0.75 - (i / m) * 1.0;
      const side = V(-Math.sin(a), 0, Math.cos(a));
      let c = V(0.95, 6.8, 0);
      // three bent pieces per frond
      let e = up;
      for (let k = 0; k < (lod ? 1 : 2); k++) {
        const L = lod ? 1.5 : 1.0;
        const d = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
        P.card(c.clone().addScaledVector(d, L), d.clone().multiplyScalar(L * 1.02), side.clone().multiplyScalar(k ? 0.42 : 0.55), FOLIAGE.fir, V(0.95, 5.4, 0), 1.15 + R() * 0.3, [1.35, 1.25, 0.85]);
        c = c.addScaledVector(d, L * 1.9);
        e -= 0.75;
      }
    }
  } else if (kind === 'dead') {
    const bark = [0.16, 0.14, 0.125];
    P.limb(V(0, -0.4, 0), V(0.2, 2.8, 0.1), 0.34, 0.2, seg, bark);
    P.limb(V(0.2, 2.8, 0.1), V(-0.3, 5.4, -0.2), 0.2, 0.06, seg, bark);
    for (let i = 0; i < N(9, 5, 4); i++) {
      const a = i * 2.1;
      const y = 2 + i * 0.36;
      const b = V(Math.cos(a) * (1.9 - i * 0.1), y + 1.2, Math.sin(a) * (1.9 - i * 0.1));
      P.limb(V(0.1, y, 0), b, 0.1, 0.03, 4, bark);
      if (!lod) P.limb(b.clone().multiplyScalar(0.7).add(V(0, y * 0.3, 0)), b.clone().add(V(Math.sin(a) * 0.7, 0.6, Math.cos(a) * 0.7)), 0.045, 0.012, 3, bark);
    }
  }
  return P.done();
}

export function bushGeometry(lod = 0) {
  const P = new Plant();
  crown(P, rng(5), [[0, 0.45, 0, 1, 0.7]], lod ? 7 : 16, lod ? 0.8 : 0.58, FOLIAGE.bush);
  return P.done();
}

/** two crossed cards, 1 m tall */
export function tuftGeometry(cell = FOLIAGE.grass, w = 0.75, h = 0.6) {
  const P = new Plant();
  for (const a of [0.3, 1.87]) P.card(V(0, h * 0.5, 0), V(Math.cos(a) * w * 0.5, 0, Math.sin(a) * w * 0.5), V(0, h * 0.5, 0), cell, V(0, -2, 0), 1.75, [1.12, 1, 0.95]);
  const g = P.done();
  const c = g.attributes.color;
  const p = g.attributes.position;
  for (let i = 0; i < c.count; i++) if (p.getY(i) < 0.1) c.setXYZ(i, 1.15, 1.05, 0.9);
  return g;
}

/** shared leaf material (Lambert: the light comes from the baked soft normals) */
export function foliageMaterial({ sway = 1, still = false, night = false } = {}) {
  loadFoliage().catch(() => {});
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: foliageTex, side: THREE.DoubleSide, alphaTest: 0.4 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = wind;
    sh.uniforms.uFolOn = foliageUniform.uFolOn;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;').replace(
      '#include <begin_vertex>',
      still ? '#include <begin_vertex>' : `#include <begin_vertex>
#ifdef USE_INSTANCING
float wp = instanceMatrix[3][0] * 0.21 + instanceMatrix[3][2] * 0.17;
#else
float wp = 0.0;
#endif
float wk = max(0.0, transformed.y - ${sway > 1 ? '0.05' : '1.5'}) * ${(0.016 * sway).toFixed(3)};
transformed.x += sin(uWind * 1.5 + wp + transformed.y * 0.6) * wk;
transformed.z += cos(uWind * 1.2 + wp) * wk * 0.7;`
    );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFolOn;')
      .replace('#include <map_fragment>', `
if (vMapUv.x < 0.0) {
  float bk = sin(vMapUv.x * 75.0 + sin(vMapUv.y * 3.0) * 1.7) * 0.5 + 0.5;
  diffuseColor.rgb *= 0.65 + 0.6 * bk * (0.7 + 0.3 * sin(vMapUv.y * 21.0 + vMapUv.x * 9.0));
} else {
  vec4 tx = texture2D(map, vMapUv);
  vec2 dt = fwidth(vMapUv) * 1024.0;
  tx.a *= (1.0 + max(0.0, log2(max(dt.x, dt.y) + 0.001)) * 0.28) * uFolOn;
  diffuseColor *= tx;
}`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    if (night) patchNight(sh, { glow: false });
  };
  mat.customProgramCacheKey = () => `flora|${sway}|${still ? 1 : 0}|${night ? 1 : 0}`;
  return mat;
}

const _geo = new Map();
export function cachedTree(kind, lod) {
  const k = `${kind}|${lod}`;
  if (!_geo.has(k)) {
    const g = treeGeometry(kind, lod);
    g.userData.keep = true;
    _geo.set(k, g);
  }
  return _geo.get(k);
}
