// ============================================================================
// CALVANICO GP: what each circuit looks like. LOOKS = light, ground, sky and
// materials; PLACES = the buildings, props and frights along the lap.
// Frames: W.side(t, side, dist, fn) stands beside the road with +z looking at
// it; W.at(t, lat, fn) stands on the road with -z ahead. side 1 = right.
// ============================================================================
import * as THREE from 'three';
import { DET } from './royale_batch.js';
import { patchNight } from './nightlight.js';
import { buildCalvanicoEntity } from './models.js';
import { fbm, noise, BOARD, blockBarriers, moverTrolley } from './race_kit.js';

const sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const clamp = (v) => Math.max(0, Math.min(1, v));
const CROWD = [0xa33a2e, 0x2f5a8c, 0xd9a21c, 0xe6e1d4, 0x2f7a5a, 0x3b4450, 0x8a4a7a, 0xc96f2a, 0x1f2933];

// ---------------------------------------------------------------------------
// ready-made pieces
// ---------------------------------------------------------------------------
function tube(W, a, b, r, hex, met = 120, layer = 'detail', sides = 5, det = DET.flat) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const g = new THREE.CylinderGeometry(r, r, d.length(), sides);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  W.batch.geo(layer, g, hex, det, 0, met);
}

/** square lattice beam between two points on the same line */
function truss(W, a, b, s, hex) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const n = Math.max(1, Math.round(L / (s * 1.8)));
  const up = Math.abs(b[1] - a[1]) > L * 0.7;
  const P = (t, u, v) => {
    const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    if (up) return [p[0] + u * s, p[1], p[2] + v * s];
    return [p[0], p[1] + u * s, p[2] + v * s];
  };
  for (const u of [-0.5, 0.5]) for (const v of [-0.5, 0.5]) tube(W, P(0, u, v), P(1, u, v), 0.055, hex, 170, 'main', 4);
  for (let i = 0; i < n; i++) {
    const f = i % 2 ? 1 : -1;
    for (const q of [-0.5, 0.5]) {
      tube(W, P(i / n, -0.5 * f, q), P((i + 1) / n, 0.5 * f, q), 0.03, hex, 170, 'detail', 4);
      tube(W, P(i / n, q, -0.5 * f), P((i + 1) / n, q, 0.5 * f), 0.03, hex, 170, 'detail', 4);
    }
  }
}

/** start gate over the road with the three lamps */
function gantry(W, idx, hex = 0x8b9196) {
  W.at(0.0016, 0, () => {
    const w = W.roadWidth / 2 + 3;
    const B = W.batch;
    for (const s of [-1, 1]) {
      truss(W, [s * w, -0.5, 0], [s * w, 8.6, 0], 0.9, hex);
      B.box('main', s * w - 0.9, -0.6, -0.9, s * w + 0.9, 0.35, 0.9, 0xb4b2aa, DET.concrete);
    }
    truss(W, [-w, 8.1, 0], [w, 8.1, 0], 1, hex);
    B.box('main', -w + 1, 7.35, 0.56, w - 1, 9.3, 0.7, 0x15181d, DET.paint);
    W.board(idx, 0, 8.32, 0.74, w * 1.7, 1.7, 0.75);
    B.box('main', -w + 1, 7.35, -0.7, w - 1, 9.3, -0.56, 0x15181d, DET.paint);
    W._in(0, 0, 0, Math.PI, () => W.board(BOARD.finish, 0, 8.32, 0.74, w * 1.5, 1.7, 0.75));
    B.box('main', -2.7, 5.9, -0.2, 2.7, 7.3, 0.5, 0x101216, DET.paint);
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20), new THREE.MeshBasicMaterial({ color: 0x261010, fog: false }));
      m.position.set(...W.world(-1.6 + i * 1.6, 6.6, 0.53));
      m.rotation.y = W._frame.yaw;
      W.group.add(m);
      W.startLights.push(m.material);
      B.box('detail', -1.6 + i * 1.6 - 0.62, 7.12, 0.5, -1.6 + i * 1.6 + 0.62, 7.2, 1.05, 0x101216);
    }
    for (const x of [-w * 0.7, -w * 0.35, w * 0.35, w * 0.7]) {
      B.box('detail', x - 0.4, 7.0, -0.2, x + 0.4, 7.3, 0.4, 0xfff0d0, 0, { emi: 50 });
      if (W.trackDef.night > 0.2) W.light(x, 6.8, 0, 0xffe2b0, 40, 26, 1.1);
    }
  });
}

/** people: one instanced mesh for the whole track, they bob on the spot */
class Crowd {
  constructor(W) {
    this.W = W;
    this.l = [];
  }

  add(x, y, z, yaw = 0) {
    const p = this.W.world(x, y, z);
    this.l.push([...p, this.W._frame.yaw + yaw]);
  }

  done(quiet = false) {
    const W = this.W;
    let l = this.l;
    if (W.lowEnd) l = l.filter((_, i) => i % 3 === 0);
    if (!l.length || W.quality === 'potato') return;
    const parts = [];
    const add = (g, part) => {
      const n = g.attributes.position.count;
      g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(n).fill(part), 1));
      parts.push(g.index ? g.toNonIndexed() : g);
    };
    const t = new THREE.CylinderGeometry(0.2, 0.15, 0.62, 7);
    t.scale(1, 1, 0.66);
    add(t.translate(0, 1.13, 0), 0);
    add(new THREE.SphereGeometry(0.125, 7, 6).translate(0, 1.62, 0), 1);
    for (const s of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.08, 0.065, 0.84, 5).translate(s * 0.095, 0.42, 0), 2);
      const a = new THREE.CylinderGeometry(0.055, 0.045, 0.6, 5);
      a.rotateZ(s * 2.5).translate(s * 0.34, 1.6, 0.02);
      add(a, 3);
    }
    const n = parts.reduce((a, g) => a + g.attributes.position.count, 0);
    const g = new THREE.BufferGeometry();
    for (const [k, s] of [['position', 3], ['normal', 3], ['aPart', 1]]) {
      const arr = new Float32Array(n * s);
      let o = 0;
      for (const q of parts) {
        arr.set(q.attributes[k].array, o);
        o += q.attributes[k].array.length;
      }
      g.setAttribute(k, new THREE.BufferAttribute(arr, s));
    }
    const u = { uT: { value: 0 } };
    const mat = new THREE.MeshLambertMaterial();
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = u.uT;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aPart; uniform float uT; varying float vPart; varying float vSeed;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vPart = aPart; vSeed = fract(instanceMatrix[3].x * 7.31 + instanceMatrix[3].z * 3.17);
{ float t = uT * (4.0 + vSeed * 4.0) + vSeed * 40.0; transformed.y += ${quiet ? '0.0' : 'max(0.0, sin(t)) * 0.13 * step(0.4, vSeed)'}; if (aPart > 2.5) { float r = ${quiet ? '1.0' : 'step(vSeed, 0.55)'}; transformed.y = mix(transformed.y + sin(t) * 0.06, 2.45 - transformed.y, r); transformed.x = mix(transformed.x, transformed.x * 0.72, r); } }`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vPart; varying float vSeed;')
        .replace('#include <color_fragment>', `vec3 skin = mix(vec3(0.62, 0.4, 0.28), vec3(0.32, 0.18, 0.11), step(0.8, vSeed));
#include <color_fragment>
diffuseColor.rgb = vPart < 0.5 ? diffuseColor.rgb : vPart < 1.5 ? mix(skin, vec3(0.04, 0.025, 0.02), 0.45) : vPart < 2.5 ? vec3(0.03, 0.04, 0.07) : mix(diffuseColor.rgb, skin, 0.35);`);
      patchNight(sh, { glow: false });
    };
    const R = new Map();
    for (const e of l) {
      const k = `${Math.floor(e[0] / 90)},${Math.floor(e[2] / 90)}`;
      if (R.has(k)) R.get(k).push(e);
      else R.set(k, [e]);
    }
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const c = new THREE.Color();
    const o = [0, 0, 0];
    const Y = new THREE.Vector3(0, 1, 0);
    for (const list of R.values()) {
      const im = new THREE.InstancedMesh(g, mat, list.length);
      list.forEach(([x, y, z, yaw], i) => {
        const s = 0.93 + W.rnd() * 0.14;
        im.setMatrixAt(i, m4.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(Y, yaw + (W.rnd() - 0.5) * 0.5), new THREE.Vector3(s, s, s)));
        c.set(CROWD[Math.floor(W.rnd() * CROWD.length)]);
        W.lamps.at(x, y + 1, z, 0, 1, 0, o, 0.8);
        c.setRGB(c.r * (1 + o[0] * 3), c.g * (1 + o[1] * 3), c.b * (1 + o[2] * 3));
        im.setColorAt(i, c);
      });
      im.computeBoundingSphere();
      W.group.add(im);
      (W.crowds ||= []).push(im);
    }
    W.tick.push((now) => { u.uT.value = (now * 0.001) % 1000; });
  }
}

/** grandstand, w metres along the road, `rows` steps going up and away */
function stand(W, crowd, w, rows, { roof = true, seat = 0x2c5fa8, full = 0.75, y0 = 1.2, dead = false } = {}) {
  const D = rows * 0.95 + 1.5;
  if (!W.claim(w + 1, D + 1, -D / 2)) return false;
  W.flat(w + 5, D + 6, 6, -D / 2);
  const B = W.batch;
  for (let x = -w / 2; x < w / 2 - 0.1; x += 6) {
    const x1 = Math.min(w / 2, x + 6);
    B.box('main', x, -0.6, -0.9, x1, y0, 0, 0xb4b2aa, DET.concrete);
    for (let r = 0; r < rows; r++) {
      const z = -0.95 - r * 0.95;
      const h = y0 + r * 0.48;
      B.box('main', x, r ? h - 0.6 : -0.6, z - 0.95, x1, h, z, 0xa9a498, DET.concrete, { faces: 4 | 16 | (x < -w / 2 + 0.1 ? 2 : 0) | (x1 > w / 2 - 0.1 ? 1 : 0) });
      const n = Math.floor((x1 - x) / 0.62);
      for (let i = 0; i < n; i++) {
        const sx = x + 0.3 + i * 0.62;
        const g = (Math.floor(sx / 6.2) + (r >> 2)) % 5 ? seat : 0xe6e1d4;
        if (W.rnd() < (dead ? 0.35 : 0.02)) continue;
        B.box('detail', sx - 0.24, h, z - 0.75, sx + 0.24, h + 0.36, z - 0.35, g, DET.paint, { faces: 4 | 16 });
        B.box('detail', sx - 0.24, h + 0.36, z - 0.8, sx + 0.24, h + 0.78, z - 0.73, g, DET.paint, { faces: 4 | 16 });
        if (W.rnd() < full) crowd.add(sx, h + 0.02, z - 0.32);
      }
    }
  }
  // back, sides and rails
  const top = y0 + rows * 0.48;
  B.box('main', -w / 2, -0.6, -D, w / 2, top + 1.1, -D + 0.25, 0x8d9398, DET.metal);
  for (const s of [-1, 1]) for (let r = 0; r < rows; r += 2) B.box('main', s * (w / 2) - 0.1, -0.6, -0.95 - (r + 2) * 0.95, s * (w / 2) + 0.1, y0 + (r + 2) * 0.48 + 0.4, -0.95 - r * 0.95, 0x8d9398, DET.metal);
  tube(W, [-w / 2, y0 + 1, -0.06], [w / 2, y0 + 1, -0.06], 0.04, 0xc7ccd0, 200);
  tube(W, [-w / 2, y0 + 0.55, -0.06], [w / 2, y0 + 0.55, -0.06], 0.03, 0xc7ccd0, 200);
  for (let x = -w / 2; x <= w / 2 + 0.1; x += 3) tube(W, [x, y0, -0.06], [x, y0 + 1, -0.06], 0.035, 0xc7ccd0, 200);
  if (roof) {
    const H = top + 4.2;
    for (let x = -w / 2 + 1; x <= w / 2; x += Math.max(6, (w - 2) / Math.round((w - 2) / 8))) {
      truss(W, [x, -0.5, -D + 0.6], [x, H + 0.4, -D + 0.6], 0.5, 0x6d7276);
      tube(W, [x, H + 0.2, -D + 0.6], [x, H + 1.6, 1.2], 0.12, 0x6d7276, 150, 'main');
      tube(W, [x, H - 2.6, -D + 0.6], [x, H + 0.9, -D * 0.42], 0.08, 0x6d7276, 150, 'main');
    }
    const q = [[-w / 2 - 1, H + 1.7, 1.6], [w / 2 + 1, H + 1.7, 1.6], [w / 2 + 1, H + 0.25, -D], [-w / 2 - 1, H + 0.25, -D]];
    B.quad('main', ...q, 0x7a8288, DET.metal);
    B.quad('main', q[3], q[2], q[1], q[0], 0x5f666b, DET.metal, null, 0, 0.7);
    B.box('main', -w / 2 - 1, H + 1.0, 1.55, w / 2 + 1, H + 1.9, 1.7, 0x15181d, DET.paint);
    for (let x = -w / 2 + 5; x < w / 2; x += 11) {
      W.board([BOARD.vanta, BOARD.motori, BOARD.olio, BOARD.gp][Math.floor((x + w) / 11) % 4], x, H + 1.45, 1.74, 9, 0.8, 0.6);
      if (W.trackDef.night > 0.5 && !dead) {
        B.box('detail', x - 0.8, H + 0.7, 0.2, x + 0.8, H + 0.85, 0.5, 0xf4f1e2, 0, { emi: 50 });
        W.light(x, H + 0.2, 0, 0xffeecb, 60, 26, 0.7);
      }
    }
  }
  return true;
}

/** tall mast with a bank of lamps looking at the road */
function flood(W, h = 22, on = true, hex = 0xdfe9ff) {
  const B = W.batch;
  W.flat(3, 3, 5);
  B.box('main', -1.1, -1, -1.1, 1.1, 0.5, 1.1, 0xb4b2aa, DET.concrete);
  const g = new THREE.CylinderGeometry(0.2, 0.42, h, 8);
  g.translate(0, h / 2, 0);
  B.geo('main', g, 0x7a8086, DET.paint, 0, 120);
  B.box('main', -2.7, h - 0.4, -0.12, 2.7, h + 2.4, 0.06, 0x3b4148, DET.paint);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
    const x = -2.1 + i * 1.05;
    const y = h + 0.05 + j * 0.85;
    B.box('detail', x - 0.4, y - 0.3, 0.06, x + 0.4, y + 0.34, 0.4, on ? 0xeef3ff : 0x2a2d30, 0, { emi: on ? 60 : 0 });
  }
  if (!on) return;
  W.light(0, h + 0.8, 2.5, hex, 0, 1, 5.2);
  // the pool of light on the road
  W.light(-7, 13, 12, hex, 150, 46, 0);
  W.light(7, 13, 14, hex, 150, 46, 0);
}

function fireBarrel(W, x, z) {
  W.batch.model('detail', 'barrel', x, 0, z, 0, 1.15, { main: 0x5a3a2a });
  W.batch.box('detail', x - 0.24, 0.95, z - 0.24, x + 0.24, 1.15, z + 0.24, 0xff7a1a, 0, { emi: 60 });
  W.light(x, 1.7, z, 0xff7a2a, 26, 20, 1.9);
}

/** rows of the same prop: [part, dx] */
const model = (W, part, x, y, z, r = 0, s = 1, c = null, layer = 'detail') => W.batch.model(layer, part, x, y, z, r, s, c);

/** place things on both sides of the road every `step` metres; fn(side, i) runs in the frame */
function along(W, t0, t1, step, sides, dist, fn, room = 0) {
  const n = Math.floor(((t1 - t0) * W.totalLength) / step);
  for (let i = 0; i < n; i++) {
    const t = (((t0 + ((i + 0.5) * step) / W.totalLength) % 1) + 1) % 1;
    const f = W.fine[Math.floor(t * W.fineN)];
    if (f.flag || f.cut) continue;
    for (const s of sides) {
      W.side(t, s, dist, () => {
        const p = W.world(0, 0, 0);
        const r = W.near(p[0], p[2], 40, 0);
        if (r && r.d < r.s.hw + 2 + room) return;
        fn(s, i, t);
      });
    }
  }
}

/** follow a short cut: prof = cross section [[lat, height, colour, pattern]...] drawn from f0 to f1 */
function sweepBranch(W, bi, f0, f1, prof, shade = 1) {
  const L = W.branches[bi].fine;
  const i0 = Math.floor(f0 * (L.length - 1));
  const i1 = Math.floor(f1 * (L.length - 1));
  const P = (s, o, h) => [s.x + s.rx * o, s.y + h, s.z + s.rz * o];
  for (let i = i0; i < i1; i += 2) {
    const a = L[i];
    const b = L[Math.min(i + 2, i1)];
    for (let q = 0; q < prof.length - 1; q++) {
      const [o0, h0, hex, det] = prof[q];
      const [o1, h1] = prof[q + 1];
      if (hex === null) continue;
      W.batch.quad('main', P(b, o0, h0), P(a, o0, h0), P(a, o1, h1), P(b, o1, h1), hex, det, null, 0, shade);
    }
  }
}

function onBranch(W, bi, f, fn, turn = 0) {
  const L = W.branches[bi].fine;
  const s = L[Math.max(0, Math.min(L.length - 1, Math.floor(f * (L.length - 1))))];
  W._in(s.x, s.y, s.z, s.yaw + turn, () => fn(s));
}

/** dark flat front for a hall end: opening w x h */
function facade(W, w, h, W2, H, hex, det) {
  const B = W.batch;
  for (const s of [-1, 1]) B.box('main', Math.min(s * w, s * W2), -0.6, -0.5, Math.max(s * w, s * W2), H, 0.5, hex, det);
  B.box('main', -w, h, -0.5, w, H, 0.5, hex, det);
}


// ---------------------------------------------------------------------------
// light and matter of each circuit
// ---------------------------------------------------------------------------
export const LOOKS = {
  // autumn, the sun is going down behind the school
  school: {
    relief: (x, z, W) => W.trend(x, z) + (fbm(x * 0.012, z * 0.012) - 0.5) * 7 + (fbm(x * 0.05, z * 0.05) - 0.5) * 1.6 + 26 * sm((Math.hypot(x - 170, z + 20) - 390) / 190) - (W.trackDef && riverDip(W, x, z)),
    cover: (x, z, y, s, e, m, m2) => [clamp(sm((3.6 - e) / 3) * 0.9 + sm((m2 - 0.62) * 8) * 0.5), 0, clamp((s - 0.62) * 2.2), clamp(sm((m - 0.38) * 4) * 0.85) * (e > 6 ? 1 : 0.2)],
    ground: { a: 0x6d7038, b: 0x7a6b34, dry: 0xa38a48, dirt: 0x7b5f40, sand: 0xb59a68, rock: 0x837c70 },
    sky: { top: 0x23365e, mid: 0x8d6a78, hor: 0xffa45c, glow: 0xff9a4a, cloud: 0xc98a78, clouds: 0.78, sun: [-0.62, 0.17, -0.5], sunK: 1 },
    hemi: [0xd6a58c, 0x5c4a34, 1.35], key: [0xffa562, 2.7], amb: 0x9a7a62, ridge: 0x6a4a50, floorTint: 0x5a4a30, haze: 0xd98f62,
    shadow: true, tufts: 1.1, tuftTint: [1.25, 1.02, 0.7], leaf: [1.12, 0.98, 0.82], leafLamp: 1.5, haloK: 0.85, lampK: 0.55, lit: 0.22, head: 0.5,
    weather: { kind: 'leaves', n: 360, color: 0xb5662a, alpha: 0.95, v: [2.6, -1.1, 1.4], size: 0.07 },
    wall: [0xb5a68a, DET.stone], branchEdge: 'concrete', fence: false, gate: [0x8d8371, DET.stone], bridge: [0xb5a68a, DET.stone],
    lamps: [[0.9, 1.06, 34, 0, 'street_lamp', 0xffc070, 40], [0.78, 0.9, 42, 'alt', 'road_lamp', 0xffb45e, 60]],
    mover: moverTractor, watch: 120, view: 760, water: undefined,
  },
  // rain at night between stone houses
  village: {
    relief: (x, z, W) => W.trend(x, z) + (fbm(x * 0.014, z * 0.014) - 0.5) * 8 + 46 * sm((Math.hypot((x + 310) * 0.86, z + 20) - 330) / 210) - riverDip(W, x, z),
    cover: (x, z, y, s, e, m, m2) => [clamp(sm((4.2 - e) / 3) * 0.8 + sm((m2 - 0.55) * 7) * 0.6), 0, clamp((s - 0.55) * 2.4), clamp(sm((m - 0.45) * 4) * 0.7)],
    ground: { a: 0x3c4a34, b: 0x35402c, dry: 0x545238, dirt: 0x4c4236, sand: 0x6d6450, rock: 0x5a5a5c },
    sky: { top: 0x05070d, mid: 0x0b1220, hor: 0x1b2638, glow: 0x3a5478, cloud: 0x18202e, clouds: 0.95, sun: [0.5, 0.55, -0.6], sunK: 0.35, moon: true, moonColor: 0xaebfd8 },
    hemi: [0x8aa2c8, 0x2a2a34, 0.95], key: [0x9ab6e4, 0.6], amb: 0x2c3a52, ridge: 0x0a0f18, floorTint: 0x0c0e12,
    wet: 0.85, road: 'asphalt', shoulder: 'cobble', kerbs: false, lines: 2, tufts: 0.7, leaf: [0.62, 0.72, 0.72], lit: 0.34, deadLamps: 0.16, haloK: 1.05, head: 3.2,
    weather: { kind: 'rain', n: 2600, color: 0xa9bedb, alpha: 0.34, v: [2.2, -24, 1.5] }, lightning: [9000, 14000, 5],
    wall: [0x8c8474, DET.stone], branchEdge: 'wall', bridge: [0x8c8474, DET.stone], gate: [0x6d675c, DET.stone],
    lamps: [[0.0, 0.3, 27, 'alt', 'street_lamp', 0xffa04a, 62], [0.3, 0.56, 24, 'alt', 'street_lamp', 0xffa04a, 62], [0.62, 0.74, 44, 'alt', 'road_lamp', 0xffb45e, 70], [0.82, 1.0, 30, 'alt', 'street_lamp', 0xffa04a, 62]],
    mover: moverCart, block: blockCrates, view: 520, watch: 110,
  },
  // floodlit night race, half of the lamps go out
  autodromo: {
    relief: (x, z, W) => W.trend(x, z) * 0.9 + (fbm(x * 0.01, z * 0.01) - 0.5) * 5 + 16 * sm((Math.hypot(x - 290, (z + 80) * 0.86) - 440) / 150),
    cover: (x, z, y, s, e, m, m2) => [clamp(sm((m2 - 0.68) * 9) * 0.6), clamp((e > 4.4 && e < 13 ? 0 : 0)), clamp((s - 0.75) * 2), 0],
    ground: { a: 0x47603a, b: 0x3f5733, dry: 0x66683c, dirt: 0x5d5040, sand: 0xb8a47c, rock: 0x77777a },
    sky: { top: 0x03050b, mid: 0x070d1a, hor: 0x14233c, glow: 0x24507e, cloud: 0x101826, clouds: 0.35, sun: [-0.4, 0.42, -0.7], sunK: 1, stars: true, moon: true, moonColor: 0xe6ecf6 },
    hemi: [0x86a2d0, 0x2a342c, 1.0], key: [0xa9c4f0, 0.75], amb: 0x34445e, ridge: 0x070b13, floorTint: 0x101418, envLamp: 0xdfe9ff,
    tufts: 0.55, leaf: [0.6, 0.72, 0.66], lit: 0.6, deadLamps: 0.1, haloK: 1.15, head: 2.8, wet: 0.35,
    kerb: ['vec3(0.02,0.16,0.42)', 'vec3(0.66,0.66,0.66)'], wall: [0xb4b2aa, DET.concrete], branchEdge: 'concrete', shoulder: 'concrete',
    lining: [0xd8d4c8, DET.concrete, 0x7a8086, DET.metal], tunnelLamp: 0xe8f1ff, portal: [0x5d656d, DET.concrete], cover0: [0x7a8288, DET.metal], portalSign: BOARD.vanta,
    lamps: [], mover: moverForklift, block: blockBarriers, view: 800, watch: 120, gate: [0x8a8a86, DET.concrete], weather: { kind: 'dust', n: 260, color: 0xc8d6ea, alpha: 0.3, v: [0.7, -0.15, 0.4], size: 0.03 },
  },
  // cliffs over the sea, a storm is coming in
  coastal: {
    relief: coast,
    cover: (x, z, y, s, e, m, m2) => [clamp(sm((3.4 - e) / 3) * 0.7 + sm((m2 - 0.6) * 7) * 0.45), clamp(sm((3.2 - y) / 2.4)), clamp((s - 0.5) * 2.3), clamp(sm((m - 0.55) * 4) * 0.55)],
    ground: { a: 0x6f7a44, b: 0x5d6a3a, dry: 0x9c8d55, dirt: 0x8d7250, sand: 0xcbb488, rock: 0xa29a8a },
    sky: { top: 0x3d5a80, mid: 0x7793ad, hor: 0xd3c3a8, glow: 0xffd9a0, cloud: 0x6b7686, clouds: 0.85, sun: [-0.55, 0.36, 0.62], sunK: 1 },
    hemi: [0xb9cbe0, 0x8a7a5c, 1.5], key: [0xffe0b0, 2.9], amb: 0xb4b8b8, ridge: 0x8199ae, ridgeY: -30, hills: (a, q) => -30 + (100 + 120 * fbm(Math.cos(a) * 3 + q * 7, Math.sin(a) * 3) + q * 50) * sm((0.25 - Math.sin(a)) * 1.8), floorTint: 0x8a8064, haze: 0xb9c2c6,
    water: 0, waterColor: [0x0d3b50, 0x8fa9ba], waves: 0.9, shadow: true, tufts: 0.9, leaf: [1, 1, 0.92], leafLamp: 0, haloK: 0.35, lampK: 0.3, lit: 0.12, head: 0.12,
    weather: { kind: 'dust', n: 200, color: 0xffffff, alpha: 0.35, v: [5, -0.6, -3], size: 0.03 }, lightning: [14000, 20000, 0.8],
    wall: [0xcfc3a8, DET.stone], branchEdge: 'wood', bridge: [0xc4b698, DET.stone], gate: [0x9c9484, DET.rock], portal: [0xc4b698, DET.stone], lining: [0xa29a8a, DET.concrete, 0x857d6f, DET.rock], cover0: [0x7d8450, DET.grass],
    lamps: [[0.85, 1.02, 36, 1, 'street_lamp', 0xffd9a0, 10]], mover: moverBoat, block: blockRocks, view: 900, watch: 130, pad: 230,
  },
  // the burnt fair: ash, lava, a red moon
  nightmare: {
    relief: (x, z, W) => W.trend(x, z) + (fbm(x * 0.013, z * 0.013) - 0.5) * 12 + (Math.abs(noise(x * 0.03, z * 0.03) - 0.5) - 0.2) * 5 + 52 * sm((Math.hypot((x + 240) * 0.92, (z - 50) * 0.86) - 350) / 170),
    cover: (x, z, y, s, e, m, m2) => [clamp(0.45 + sm((m2 - 0.4) * 4) * 0.5), 0, clamp((s - 0.42) * 2.4 + sm((m - 0.62) * 6) * 0.6), clamp(sm((0.35 - m) * 5) * 0.6)],
    ground: { a: 0x3a322a, b: 0x2c2622, dry: 0x4a3c30, dirt: 0x3a2c24, sand: 0x5a4a3c, rock: 0x453d3a },
    sky: { top: 0x0a0306, mid: 0x26090c, hor: 0x74200f, glow: 0xb02812, cloud: 0x2c0f10, clouds: 0.9, sun: [0.32, 0.34, -0.8], sunK: 1.1, moon: true, moonColor: 0xff5a3a },
    hemi: [0xb86a58, 0x3a1c18, 1.15], key: [0xff7a5a, 1.0], amb: 0x5a2c24, ridge: 0x16060a, floorTint: 0x120808, envLamp: 0xff7a3a,
    tufts: 0.35, tuftTint: [0.8, 0.55, 0.42], leaf: [0.62, 0.5, 0.45], lit: 0.16, deadLamps: 0.38, haloK: 1.15, head: 3.4,
    kerb: ['vec3(0.36,0.02,0.02)', 'vec3(0.16,0.14,0.13)'], shoulder: 'dirt', wall: [0x5a4f48, DET.brick], branchEdge: 'rail', bridge: [0x4a4d52, DET.metal], gate: [0x3a302c, DET.rock], fence: true,
    portal: [0x5a3a30, DET.brick], lining: [0x5a4038, DET.brick, 0x4a3a34, DET.metal], tunnelLamp: 0xff5a1a, cover0: [0x3a322c, DET.dirt], portalSign: BOARD.back, inTunnel: furnace,
    weather: { kind: 'embers', n: 700, color: 0xff7a2a, alpha: 0.95, v: [1.6, 1.4, 0.9], size: 0.035 }, lightning: [11000, 15000, 3.5],
    lamps: [[0.9, 1.08, 30, 'alt', 'street_lamp', 0xff8a3a, 60], [0.66, 0.84, 46, 'alt', 'street_lamp', 0xffb060, 44], [0.2, 0.28, 36, 'alt', 'road_lamp', 0xff7a3a, 60], [0.38, 0.45, 36, 'alt', 'road_lamp', 0xff7a3a, 60]],
    mover: moverPendulum, block: blockHead, view: 620, watch: 150,
  },
};

/** the valley under a bridge that has a river jump */
function riverDip(W, x, z) {
  const R = (W._rivers ||= (W.trackDef.chasmJumps || []).filter((j) => j.kind === 'river').map((j) => {
    const s = W.sampleAt(j.t + 18 / W.totalLength);
    return { x: s.x, z: s.z, tx: s.tx, tz: s.tz };
  }));
  let d = 0;
  for (const r of R) {
    const l = (x - r.x) * -r.tz + (z - r.z) * r.tx;
    const a = Math.abs((x - r.x) * r.tx + (z - r.z) * r.tz + Math.sin(l * 0.017) * 22 * sm((Math.abs(l) - 20) / 60));
    d = Math.max(d, 13 * (1 - sm((a - 9) / 46)) * (1 - sm((Math.abs(l) - 110) / 70)));
  }
  return d;
}

function coast(x, z, W) {
  // land rises to the north; the sea bites in from the west and the south
  const shore = x < 330 ? 440 - 30 * Math.sin(x * 0.02) : x < 420 ? 440 - (x - 330) * 2.4 : 224 + 24 * Math.sin(x * 0.017) + sm((x - 720) / 90) * 130;
  const d = Math.min(x + 46 + 14 * Math.sin(z * 0.021), shore - z, 900 - x) + (fbm(x * 0.03, z * 0.03) - 0.5) * 26;
  const hi = Math.max(8, W.trend(x, z)) + (fbm(x * 0.011, z * 0.011) - 0.42) * 22 + 60 * sm((-z - 330) / 200) + 34 * sm((x - 790) / 120);
  const h = -11 + (hi + 11) * sm(d / 17) ** 0.8;
  return h + (d > 0 && d < 24 ? (fbm(x * 0.09, z * 0.09) - 0.5) * 6 : 0);
}

// ---------------------------------------------------------------------------
// things in the way
// ---------------------------------------------------------------------------
function moverTractor(B, w) {
  B.box('main', -w / 2, 0.75, -1.1, w / 2, 0.95, 1.1, 0x8a5a34, DET.planks);
  for (const s of [-1, 1]) B.box('main', -w / 2, 0.95, s * 1.06 - 0.05, w / 2, 1.35, s * 1.06 + 0.05, 0x9a3a2a, DET.planks);
  for (let i = 0; i < 4; i++) B.model('detail', 'hay', -w / 2 + 0.85 + i * ((w - 1.7) / 3), 0.95, 0, 0.1 * i, 0.95);
  for (const x of [-w * 0.32, w * 0.32]) for (const s of [-1, 1]) {
    const g = new THREE.CylinderGeometry(0.48, 0.48, 0.24, 14);
    g.rotateX(Math.PI / 2).translate(x, 0.48, s * 1.2);
    B.geo('detail', g, 0x17181a);
  }
}
function moverCart(B, w) {
  B.box('main', -w / 2, 0.55, -0.9, w / 2, 1.5, 0.9, 0x6a4a32, DET.planks);
  for (let i = 0; i < 9; i++) {
    const g = new THREE.SphereGeometry(0.34, 8, 6);
    g.translate(-w / 2 + 0.4 + i * ((w - 0.8) / 8), 1.55, (i % 3) * 0.4 - 0.4);
    B.geo('detail', g, [0xc4622a, 0x8a3a2a, 0x6a7a3a][i % 3]);
  }
  for (const x of [-w * 0.34, w * 0.34]) for (const s of [-1, 1]) {
    const g = new THREE.TorusGeometry(0.5, 0.07, 5, 16);
    g.translate(x, 0.52, s * 1.02);
    B.geo('detail', g, 0x4a3626);
  }
  for (const x of [-w / 2 + 0.2, w / 2 - 0.2]) {
    B.box('detail', x - 0.04, 1.5, -0.04, x + 0.04, 2.5, 0.04, 0x3a2a1e);
    B.box('detail', x - 0.14, 2.2, -0.14, x + 0.14, 2.52, 0.14, 0xffa03a, 0, { emi: 55 });
  }
}
function moverForklift(B, w) {
  moverTrolley(B, w);
  B.model('detail', 'tires', -w * 0.3, 1.5, 0, 0, 1.3);
  B.model('detail', 'tires', w * 0.3, 1.5, 0, 1, 1.3);
}
function moverBoat(B, w) {
  B.box('main', -w / 2, 0.4, -0.8, w / 2, 0.6, 0.8, 0x5c6166, DET.metal);
  B.model('main', 'boat', 0, 0.75, 0, Math.PI / 2, [0.8, 1, w / 4.6]);
  for (const x of [-w * 0.36, w * 0.36]) for (const s of [-1, 1]) {
    const g = new THREE.CylinderGeometry(0.36, 0.36, 0.2, 12);
    g.rotateX(Math.PI / 2).translate(x, 0.36, s * 0.8);
    B.geo('detail', g, 0x17181a);
  }
}
function moverPendulum(B, w) {
  // a saw blade on a trolley
  B.box('main', -w / 2, 0.15, -0.7, w / 2, 0.75, 0.7, 0x3a2622, DET.metal, { met: 60 });
  const n = 26;
  const R = w * 0.3;
  for (const x of [-w * 0.24, w * 0.24]) {
    const s = new THREE.Shape();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283;
      s.lineTo(Math.cos(a) * R, Math.sin(a) * R);
      s.lineTo(Math.cos(a + 0.2) * R * 1.16, Math.sin(a + 0.2) * R * 1.16);
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false });
    g.translate(x, 1.1, -0.03);
    B.geo('main', g, 0x9a8f88, DET.metal, 0, 190);
    const c = new THREE.CylinderGeometry(0.32, 0.32, 0.3, 14);
    c.rotateX(Math.PI / 2).translate(x, 1.1, 0);
    B.geo('main', c, 0x7a1a14, DET.paint, 12);
  }
}
function blockCrates(W, i) {
  model(W, 'crate', -0.9, 0, 0, 0.2, 1.4);
  model(W, 'crate', 0.8, 0, 0.2, 0.7, 1.4);
  model(W, 'crate', -0.1, 1.4, 0, 0.4, 1.2);
  model(W, 'barrel', 1.6, 0, -1.2, 0, 1.25);
  model(W, 'barrel', -1.8, 0, -1, 0, 1.25);
  model(W, i % 2 ? 'signpost' : 'cone', 0, 0, 2.2, 0, 1);
}
function blockRocks(W, i) {
  model(W, 'rock4', 0, 0.2, 0, i, 1.15, null, 'main');
  model(W, 'rock2', 1.6, 0.1, 1.2, i + 1, 0.8);
  model(W, 'rock3', -1.5, 0.3, 1.1, i + 2, 0.7);
  for (const x of [-2.6, 0, 2.6]) model(W, 'cone', x, 0, 2.7, 0, 1.2);
}
/** the head of an old animatronic, fallen on the track, eyes still on */
function blockHead(W, i) {
  const B = W.batch;
  const hex = [0x6a4630, 0x4a3a5a, 0x6a5a34][i % 3];
  const ball = (x, y, z, r, c, sx = 1, sy = 1, sz = 1, emi = 0) => {
    const g = new THREE.SphereGeometry(r, 18, 13);
    g.scale(sx, sy, sz).translate(x, y, z);
    B.geo('main', g, c, emi ? 0 : DET.fabric, emi);
  };
  W._in(0, 0, 0, 0.5 - (i % 3) * 0.4, () => {
    ball(0, 1.35, 0, 1.6, hex, 1.08, 0.95, 0.96);
    ball(0, 0.95, 1.25, 0.85, 0x8a7258, 1.15, 0.7, 0.8);
    ball(0, 1.35, 1.95, 0.24, 0x15100e, 1.2, 0.8, 0.8);
    for (const s of [-1, 1]) {
      ball(s * 1.35, 2.6, -0.1, 0.55, hex, 1, 1, 0.5);
      ball(s * 0.62, 1.85, 1.22, 0.36, 0x0a0808);
      ball(s * 0.62, 1.85, 1.48, 0.17, 0xff3010, 1, 1, 0.7, 60);
      W.light(s * 0.62, 1.85, 1.75, 0xff3010, 0, 1, 0.8);
    }
    for (let k = 0; k < 7; k++) B.box('detail', -0.6 + k * 0.18, 0.52, 1.75, -0.46 + k * 0.18, 0.72, 1.9, 0xcfc4a4);
    W.light(0, 1.6, 3.2, 0xff3010, 5, 9, 0);
  });
}

function furnace(W, B, hw, i) {
  // red boilers and hot pipes behind the walls
  for (const s of [-1, 1]) {
    if ((i + (s > 0 ? 1 : 0)) % 2) {
      B.box('detail', s * (hw - 0.35) - 0.3, 0.7, -1.1, s * (hw - 0.35) + 0.3, 2.3, 1.1, 0x17100e, DET.metal);
      B.box('detail', s * (hw - 0.68) - 0.04, 1.0, -0.8, s * (hw - 0.68) + 0.04, 2.0, 0.8, 0xff5a14, 0, { emi: 60 });
      for (let k = 0; k < 5; k++) B.box('detail', s * (hw - 0.74) - 0.03, 1.0, -0.72 + k * 0.33, s * (hw - 0.74) + 0.03, 2.0, -0.64 + k * 0.33, 0x120c0a);
      W.light(s * (hw - 1.4), 1.6, 0, 0xff5a1a, 30, 17, 1.4);
    }
    tube(W, [s * hw * 0.88, 4.3, -5], [s * hw * 0.88, 4.3, 5], 0.24, 0x6a3a2a, 90, 'main', 7);
  }
  if (i % 3 === 1) W.board(BOARD.dont, 0, 5.8, 0.2, 7, 0.9, 0.5);
}

// ---------------------------------------------------------------------------
// the circuits
// ---------------------------------------------------------------------------
export const PLACES = {
  school(W) {
    const crowd = new Crowd(W);
    const B = W.batch;
    gantry(W, BOARD.gp);
    // the school along the start, its yard on the short cut
    W.side(0.022, 1, 13, () => {
      if (W.build('school', { y: 0, color: 0xb9774c, det: DET.brick, trim: 0xf3ead6, shop: 8, shutters: false, roof: 'flat', lit: 0.3, soft: 12, doorColor: 0x2c4d84 })) {
        for (let i = 0; i < 7; i++) if (i !== 2 && i !== 3) W.tree(-20 + i * 6.5, 5.6, 0.62, 'autumn');
        for (const x of [-9, 9]) { model(W, 'bench', x, 0, 3, Math.PI, 1); model(W, 'bin', x + 1.6, 0, 3, 0, 1); }
        for (const x of [-3, 3]) { tube(W, [x, 0, 6.5], [x, 7.5, 6.5], 0.05, 0xc7ccd0, 200); B.box('detail', x, 6.1, 6.47, x + 1.7, 7.3, 6.53, x < 0 ? 0x2f7a4a : 0x2c4d84, DET.fabric); }
      }
    });
    W.side(0.072, 1, 12, () => W.build('warehouse', { y: 0, tall: 1, color: 0xc9b48a, det: DET.plaster, roof: 'gable', roofDet: DET.metal, tile: 0x7d5a4a, pitch: 2, chimney: false, shop: 17, shutters: false }));
    // the other side: small stands, parents, buses
    W.side(0.03, -1, 8, () => stand(W, crowd, 30, 7, { roof: true, seat: 0xb5532e, full: 0.55 }));
    W.side(0.985, -1, 8, () => stand(W, crowd, 24, 6, { roof: false, seat: 0x2f5a8c, full: 0.5 }));
    for (let i = 0; i < 4; i++) W.side(0.955 - i * 0.0075, 1, 9, () => bus(W, i));
    W.side(0.93, -1, 6, () => W._busStop(0, 0, 0));
    // football pitch inside the first bend
    W.free(88, -172, 0.15, () => {
      if (!W.claim(66, 40)) return;
      W.flat(70, 44, 14);
      W._stadium({ x: 0, z: 0, h: 0 }, () => {});
    }, 4);
    // yard: basketball, arcades, low walls, desks thrown outside
    onBranch(W, 0, 0.33, () => {
      for (const s of [-1, 1]) {
        W._in(s * 15, 0, 0, (s * -Math.PI) / 2, () => {
          if (!W.claim(26, 13, -4)) return;
          W.flat(30, 18, 8, -4);
          W.pad(-13, -10, 13, 3, 0x8a4a36, DET.asphalt, 0.03);
          for (const q of [-1, 1]) {
            tube(W, [q * 12, 0, -3.5], [q * 12, 3.6, -3.5], 0.09, 0x55595e, 100);
            B.box('detail', q * 11.4 - 0.05, 2.7, -4.4, q * 11.4 + 0.05, 3.9, -2.6, 0xe8e4da, DET.paint);
          }
          for (let i = 0; i < 9; i++) model(W, i % 2 ? 'school_desk' : 'school_chair', -8 + W.rnd() * 16, 0, -7 + W.rnd() * 8, W.rnd() * 6, 1.1);
        });
      }
    });
    for (const [f, s] of [[0.52, 1], [0.6, -1], [0.72, 1], [0.8, -1]]) {
      onBranch(W, 0, f, () => W._in(s * 13, 0, 0, (-s * Math.PI) / 2, () => W.build(f < 0.6 ? 'office' : 'portable', { y: 0, floors: 1, tall: 1, roof: 'flat', color: 0xb9774c, det: DET.brick, shutters: false, lit: 0.25 })));
    }
    // houses of the suburb on the way out and on the way home
    W.row(0.1, 0.19, -1, 11, ['cottage', 'villa', 'bungalow', 'cottage2'], { gap: 7, jitter: 6, after: garden(W) });
    W.row(0.77, 0.905, -1, 10, ['villa', 'cottage', 'shop', 'bungalow', 'farmhouse'], { gap: 6, jitter: 5, after: garden(W) });
    W.row(0.79, 0.88, 1, 10, ['cottage2', 'bar', 'cottage', 'villa'], { gap: 8, jitter: 5, opts: {}, after: garden(W) });
    // farmland with scarecrows that are not all scarecrows
    along(W, 0.605, 0.72, 17, [1, -1], 12, (s, i) => {
      if (i % 3 === 0) model(W, 'scarecrow', (i % 2) * 5, W.heightAt((i % 2) * 5, -8), -8, 0.3, 1.25);
      else for (let k = 0; k < 2; k++) model(W, 'hay', -4 + k * 7 + W.rnd() * 2, W.heightAt(-4 + k * 7, -4 - k * 6), -4 - k * 6, W.rnd() * 3, 1.25);
    });
    W.side(0.66, -1, 30, () => W.build('barn', { y: W.heightAt(0, -7), color: 0x8a3a2a, det: DET.planks, trim: 0xe8e0cc, roof: 'gable', roofDet: DET.metal, tile: 0x5a5450, pitch: 3.4, shutters: false, chimney: false, lit: 0 }));
    W.side(0.63, 1, 24, () => model(W, 'water_tower', 0, W.heightAt(0, 0), 0, 0, 1.3, null, 'main'));
    // camp in the pine wood, abandoned
    W.side(0.345, -1, 12, () => {
      W.flat(16, 12, 7);
      if (!W.claim(16, 12)) return;
      for (const [x, z, r] of [[-5, -2, 0.4], [0, -4, 0], [5, -2, -0.5]]) model(W, 'tent', x, 0, z, r, 1.15);
      model(W, 'campfire', 0, 0, 1.5, 0, 1.3);
      W.light(0, 1, 1.5, 0xff7a2a, 40, 24, 1.7);
      model(W, 'log', -2.4, 0, 2.4, 1, 1);
      model(W, 'log', 2.6, 0, 2, 2, 1);
    });
    W.side(0.4, 1, 6, () => W.sign(BOARD.back, 4, 0.9, 2.2, 0.3), -0.7);
    W.side(0.15, 1, 4, () => W.sign(BOARD.km, 4, 0.9, 2.4, 0.25), -0.8);
    for (const [t, s, i] of [[0.12, 1, 21], [0.47, -1, 9], [0.7, 1, 0], [0.92, 1, 8]]) W.side(t, s, 6, () => W.billboard(0, 0, 0, i, 'x', 1, 3.6), s * -0.7);
    for (let i = 0; i < 6; i++) W.side(0.2 + i * 0.045, i % 2 ? 1 : -1, 34, () => { if (W.gap(...pick(W.world(0, 0, 0)), 60) > 20) W._pylon(0, 0); });
    W.chevrons();
    // woods: pines in the first half, autumn trees after
    W.scatter(11, (x, z, g, r) => {
      const d = fbm(x * 0.012 + 3, z * 0.012);
      const forest = x > 200 && z < -40 ? 1 : 0;
      if (g < 6 || r() > (forest ? 0.95 : d > 0.5 ? 0.7 : 0.16) || (z > 60 && z < 290 && x > 250 && g < 60)) return null;
      return [r() < (forest ? 0.72 : 0.12) ? 'fir' : r() < 0.62 ? 'autumn' : 'oak', 0.75 + r() * 0.65];
    });
    for (const [t, s, d, id] of [[0.33, -1, 26, 'gaudieri'], [0.42, 1, 24, 'votozero'], [0.645, 1, 22, 'diva'], [0.71, -1, 24, 'neko']]) stare(W, t, s, d, id);
    crowd.done();
  },

  village(W) {
    const crowd = new Crowd(W);
    const B = W.batch;
    gantry(W, BOARD.welcome, 0x4a4d52);
    const stone = { color: 0x9a8c74, det: DET.stone, trim: 0xb8ab92, shutters: true, tile: 0x7a4434 };
    const cols = [0xb09268, 0xa87a58, 0xbfae8c, 0x9a8c74, 0x9c6a4c, 0xa8a088];
    const each = (i, plan) => {
      const st = W.rnd() < 0.45;
      return { color: cols[Math.floor(W.rnd() * cols.length)], det: st ? DET.stone : DET.plaster, trim: 0xb8ab92, tile: 0x7a4434, shop: plan === 'shop' || plan === 'bar' ? [1, 3, 4, 13, 14, 22, 23, 11][i % 8] : undefined };
    };
    // houses pressed against the road, both sides, the whole village
    const tall = ['flats', 'villa', 'shop', 'bar', 'flats', 'cottage2'];
    W.row(0.008, 0.094, -1, 5.4, tall, { each, gap: 0.4 });
    W.row(0.008, 0.094, 1, 5.4, tall, { each, gap: 0.4 });
    W.row(0.105, 0.185, 1, 5.2, ['villa', 'flats', 'shop', 'cottage2'], { each, gap: 1 });
    W.row(0.105, 0.24, -1, 5.2, ['shop', 'villa', 'bar', 'flats'], { each, gap: 1 });
    W.row(0.335, 0.52, 1, 6, ['villa', 'cottage', 'cottage2', 'farmhouse'], { each, gap: 3, jitter: 3 });
    W.row(0.4, 0.545, -1, 6, ['cottage', 'villa', 'cottage2'], { each, gap: 5, jitter: 3 });
    W.row(0.86, 0.985, 1, 5.4, tall, { each, gap: 0.6 });
    W.row(0.835, 0.985, -1, 5.4, tall, { each, gap: 0.6 });
    W.side(0.25, 1, 8, () => W.build('townhall', { ...stone, y: 0, shop: 6, roof: 'flat', lit: 0.5 }));
    // the short cut is an alley: houses, arches, washing lines
    for (let i = 0; i < 14; i++) for (const s of [-1, 1]) {
      onBranch(W, 0, 0.12 + i * 0.056, () => W._in(s * 10.4, 0, 0, (-s * Math.PI) / 2, () => W.build(['cottage', 'flats', 'cottage2', 'villa'][(i * 3 + (s > 0 ? 1 : 0)) % 4], { y: 0, ...each(i, 'x'), roof: 'gable' })));
    }
    for (const f of [0.22, 0.38, 0.55, 0.7]) onBranch(W, 0, f, () => {
      arch(W, 7.9, 5.6, 1.6, 0x8c8474);
      W.light(0, 5, 1.6, 0xffa04a, 40, 22, 1.4);
      B.box('detail', -0.16, 4.7, 0.9, 0.16, 5.2, 1.2, 0xffb45e, 0, { emi: 55 });
    });
    // church and graveyard above the hairpin
    W.side(0.292, 1, 16, () => {
      if (!W.claim(34, 26, -12)) return;
      W.flat(40, 32, 10, -12);
      W._church(-4, -12, 0);
      W.light(3.5, 18, -7, 0xffb45e, 30, 26, 2.6);
      W.light(-4, 6, 2, 0xffc890, 46, 26, 1.2);
    });
    W.side(0.265, -1, 15, () => {
      if (!W.claim(26, 26, -12)) return;
      W.flat(30, 30, 9, -12);
      W._cemetery(0, -12, 0);
      W.fence(-12, 0.6, 12, 0.6, 0x26282b, true);
      for (const x of [-6, 0, 6]) W.light(x, 0.7, -8 - Math.abs(x), 0xff3a1a, 7, 9, 0.6);
    });
    for (let i = 0; i < 7; i++) W.side(0.60 + i * 0.012, 1, 13 + (i % 3) * 8, () => {
      for (let k = 0; k < 5; k++) model(W, ['tomb1', 'tomb2', 'tomb1'][k % 3], -5 + k * 2.6, W.heightAt(-5 + k * 2.6, -k % 2), -k % 2, W.rnd() * 0.3 - 0.15, 1);
    });
    // square with the fountain after the river
    W.side(0.822, 1, 15, () => {
      if (!W.claim(26, 24, -10)) return;
      W.flat(30, 28, 8, -10);
      W.pad(-13, -22, 13, 2, 0x8a8478, DET.cobble, 0.03);
      W._plaza(0, -10, 0);
      for (const [x, z] of [[-9, -2], [9, -2], [-9, -18], [9, -18]]) { model(W, 'street_lamp', x, 0, z, 0, 1.2); W.light(x, 4, z, 0xffa04a, 60, 30, 1.2); }
    });
    // market crates, barrels, bins, parked cars in the street
    along(W, 0.0, 0.24, 13, [-1, 1], 3.3, (s, i) => street(W, i + (s > 0 ? 5 : 0)));
    along(W, 0.34, 0.54, 19, [-1, 1], 3.4, (s, i) => street(W, i * 2 + (s > 0 ? 3 : 0)));
    along(W, 0.84, 0.99, 13, [-1, 1], 3.3, (s, i) => street(W, i + (s > 0 ? 2 : 7)));
    // washing lines and paper lamps over the road
    for (const t of [0.018, 0.045, 0.075, 0.13, 0.17, 0.22, 0.88, 0.92, 0.955]) W.at(t, 0, () => lights(W, W.roadWidth / 2 + 5, 7.2));
    W.side(0.075, 1, 4.3, () => { for (let i = 0; i < 8; i++) crowd.add(-6 + i * 1.6, 0, W.rnd()); });
    W.side(0.96, -1, 4.3, () => { for (let i = 0; i < 12; i++) crowd.add(-8 + i * 1.4, 0, W.rnd()); });
    W.side(0.99, 1, 4.3, () => { for (let i = 0; i < 12; i++) crowd.add(-8 + i * 1.4, 0, W.rnd()); });
    for (const [t, s, i] of [[0.31, -1, BOARD.back], [0.58, 1, BOARD.dont], [0.65, -1, BOARD.closed], [0.79, 1, BOARD.km]]) W.side(t, s, 3.6, () => W.sign(i, 3.8, 0.95, 2.2, 0.45), s * -0.75);
    W.chevrons();
    W.scatter(12, (x, z, g, r) => {
      if (r() > (g > 26 ? 0.72 : 0.2)) return null;
      return [['cypress', 'olive', 'oak', 'dead', 'fir'][Math.floor(r() * 5)], 0.8 + r() * 0.6];
    });
    W.blackout(0.29, 120, 4.5);
    W.blackout(0.47, 95, 3.5);
    for (const [t, s, d, id] of [[0.27, -1, 13, 'gaudieri'], [0.55, 1, 12, 'ziobenni'], [0.6, 1, 16, 'diva'], [0.66, -1, 18, 'votozero'], [0.72, 1, 16, 'neko']]) stare(W, t, s, d, id);
    crowd.done(true);
  },

  autodromo(W) {
    const crowd = new Crowd(W);
    const B = W.batch;
    gantry(W, BOARD.vanta);
    // pit building on the inside of the straight
    for (let i = 0; i < 4; i++) W.side(0.013 + i * 0.0175, 1, 12, () => pitBox(W, i, crowd));
    W.side(0.09, 1, 13, () => raceTower(W));
    // main stands
    for (let i = 0; i < 3; i++) W.side(0.018 + i * 0.0215, -1, 9, () => stand(W, crowd, 56, 14, { seat: [0x1f5fa8, 0x2a7fb8, 0x1f5fa8][i], full: 0.7 }));
    W.side(0.972, -1, 9, () => stand(W, crowd, 44, 11, { seat: 0x2a7fb8, full: 0.6 }));
    W.side(0.945, 1, 10, () => stand(W, crowd, 34, 9, { seat: 0xa8322a, full: 0.55 }));
    W.side(0.225, -1, 16, () => stand(W, crowd, 40, 10, { seat: 0xa8322a, full: 0.5 }));
    W.side(0.505, -1, 14, () => stand(W, crowd, 38, 9, { seat: 0xd9a21c, full: 0.4 }));
    // the closed stand: empty seats, no light, one who claps
    W.side(0.685, -1, 12, () => { if (stand(W, crowd, 46, 12, { seat: 0x4a4d52, full: 0, dead: true })) W._closed = W.world(0, 1.2 + 8 * 0.48, -8.6); });
    if (W._closed) W.watcher('gaudieri', W._closed[0], W._closed[1], W._closed[2], 0, 1.05);
    // gravel traps with tyre walls on the hard bends
    for (const s of W.fine) if (Math.abs(s.k) > 0.013 && !s.flag) (W._traps ||= []).push([s.x + s.rx * Math.sign(s.k) * 20, s.z + s.rz * Math.sign(s.k) * 20]);
    const traps = W._traps || [];
    const cov = W.look.cover;
    W.look = { ...W.look, cover: (x, z, y, s, e, m, m2) => {
      const w = cov(x, z, y, s, e, m, m2);
      let k = 0;
      if (e > 3 && e < 22) for (const q of traps) k = Math.max(k, 1 - sm((Math.hypot(x - q[0], z - q[1]) - 7) / 6));
      w[1] = k;
      return w;
    } };
    // the bowl: a ring road wall with adverts
    along(W, 0.0, 0.11, 9.6, [-1], 2.55, (s, i) => ad(W, i));
    along(W, 0.17, 0.33, 14, [-1], 4.4, (s, i) => ad(W, i + 2));
    along(W, 0.62, 0.8, 16, [-1], 4.4, (s, i) => ad(W, i + 1));
    along(W, 0.86, 0.99, 9.6, [1], 2.55, (s, i) => ad(W, i));
    // floodlights: some are dead, that is where they stand
    const dead = new Set([7, 8, 15, 16, 17, 22]);
    const n = 28;
    for (let i = 0; i < n; i++) {
      const t = i / n + 0.012;
      if (W.fine[Math.floor(t * W.fineN)].flag) continue;
      for (const d of [15, 20, 27]) {
        let ok = false;
        W.side(t, i % 2 ? 1 : -1, d, () => {
          const p = W.world(0, 0, 0);
          if (W.gap(p[0], p[2], 40) > 5 && !W.taken(p[0], p[2], 2.5)) {
            W.rects.push({ x: p[0], z: p[2], c: 1, s: 0, w: 1.6, d: 1.6 });
            flood(W, 20, !dead.has(i));
            ok = true;
          }
        });
        if (ok) break;
      }
    }
    // paddock behind the pits: lorries, containers, tyres, tents
    W.free(150, -150, 0, () => {
      W.flat(110, 200, 16);
      for (let j = 0; j < 7; j++) for (let i = 0; i < 4; i++) {
        W._in(-42 + i * 27, 0, -84 + j * 27, 0, () => {
          if (!W.claim(12, 14)) return;
          const k = (i * 3 + j) % 5;
          if (k < 2) lorry(W, [0x1f5fa8, 0xa8322a, 0x2f7a5a, 0xd9a21c][(i + j) % 4]);
          else if (k === 2) { for (let q = 0; q < 3; q++) model(W, 'container', -3.2 + q * 3, q === 1 ? 0 : 0, 0, 0, 1, { main: [0x1f5fa8, 0x8a3a2a, 0x3b6a4a][q] }, 'main'); model(W, 'container', -1.7, 2.62, 0, 0.05, 1, { main: 0xc98a1a }, 'main'); }
          else if (k === 3) { for (let q = 0; q < 8; q++) model(W, 'tires', -3 + (q % 4) * 1.6, 0, -2 + (q >> 2) * 1.7, q, 1.5); W.car(3.2, 3, 0.4, 'van'); }
          else for (let q = 0; q < 4; q++) W.car(-4.2 + q * 2.8, 0, 0, ['sport', 'suv', 'hatch', 'sport'][q]);
        });
      }
      W.pad(-55, -100, 55, 100, 0x53565c, DET.asphalt, 0.05);
      for (const [x, z] of [[-30, -60], [30, 0], [-30, 60], [30, 90]]) { model(W, 'road_lamp', x, 0, z, 0, 1.2); W.light(x, 7, z + 2, 0xdfe9ff, 110, 44, 1.6); }
    }, 0);
    // pit lane short cut: walls, tyre stacks, light arches
    for (let i = 0; i < 9; i++) onBranch(W, 0, 0.16 + i * 0.08, () => neonArch(W, 8.6, 6.4, i % 2 ? 0x38bdf8 : 0xffffff));
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) onBranch(W, 0, 0.24 + i * 0.09, () => W._in(s * 12.4, 0, 0, (-s * Math.PI) / 2, () => W.build('garage', { y: 0, color: 0x3d4853, det: DET.metal, trim: 0x38bdf8, garage: 's', shutters: false, plinth: 0x3b4048, roof: 'flat', lit: 0.7, shop: 9 })));
    // stadium short cut: straight through the old football ground
    onBranch(W, 1, 0.5, () => {
      for (const s of [-1, 1]) W._in(s * 11, 0, 0, (-s * Math.PI) / 2, () => stand(W, crowd, 50, 12, { seat: s > 0 ? 0x2f7a5a : 0xe6e1d4, full: 0.35, roof: s > 0 }));
      for (const z of [-32, 32]) W._in(0, 0, z, 0, () => { arch(W, 8.4, 6.8, 1.4, 0x8d9398, DET.concrete); W.board(17, 0, 8.4, 0.75, 9, 1.1, 0.7); W._in(0, 0, 0, Math.PI, () => W.board(17, 0, 8.4, 0.75, 9, 1.1, 0.7)); });
      for (const [x, z] of [[-14, -30], [14, -30], [-14, 30], [14, 30]]) W.light(x, 13, z * 0.6, 0xdfe9ff, 150, 44, 0);
    });
    for (const [t, i] of [[0.13, BOARD.gp], [0.4, BOARD.motori], [0.66, BOARD.olio], [0.88, BOARD.vanta]]) W.at(t, 0, () => bridgeSign(W, i));
    for (const t of [0.19, 0.44, 0.71]) W.side(t, 1, 9, () => bigScreen(W));
    W.chevrons();
    W.scatter(15, (x, z, g, r) => (g < 32 || r() > 0.62 ? null : [r() < 0.6 ? 'oak' : r() < 0.6 ? 'fir' : 'cypress', 0.8 + r() * 0.6]));
    W.blackout(0.268, 150, 5);
    W.blackout(0.56, 130, 4);
    W.blackout(0.78, 150, 5);
    for (const [t, s, d, id] of [[0.27, 1, 20, 'votozero'], [0.295, -1, 16, 'neko'], [0.555, 1, 18, 'diva'], [0.8, 1, 18, 'gaudieri']]) stare(W, t, s, d, id);
    crowd.done();
  },

  coastal(W) {
    const crowd = new Crowd(W);
    const B = W.batch;
    gantry(W, BOARD.gp);
    const bright = [0xf0d9a4, 0xeab38a, 0xf4ece0, 0xe89a7c, 0xf2e2b4, 0xd8e0d0, 0xf6c9a0, 0xe8a0a0];
    const each = (i, plan) => ({ color: bright[Math.floor(W.rnd() * bright.length)], trim: 0xfaf6ec, det: DET.plaster, tile: 0xb8623e, shop: plan === 'shop' || plan === 'bar' ? [1, 11, 13, 0, 20, 12][i % 6] : undefined });
    // terraces of houses that climb the slope behind the harbour town
    for (const [d, skip] of [[6, 0], [24, 0.15], [43, 0.3]]) {
      W.row(0.875, 0.99, 1, d, ['villa', 'cottage2', 'shop', 'flats', 'villa'], { each, gap: 1.6, jitter: 2, skip });
      W.row(0.01, 0.105, 1, d, ['villa', 'flats', 'cottage2', 'bar', 'villa'], { each, gap: 1.6, jitter: 2, skip });
    }
    W.row(0.225, 0.31, -1, 8, ['villa', 'bungalow', 'villa'], { each, gap: 14, jitter: 4 });
    W.row(0.36, 0.42, 1, 8, ['villa', 'cottage2'], { each, gap: 10, jitter: 4 });
    W.side(0.125, 1, 12, () => {
      if (!W.claim(34, 26, -12)) return;
      W.flat(40, 32, 9, -12);
      W._church(-3, -12, 0);
    });
    W.side(0.335, -1, 9, () => W.build('tower', { y: 0, color: 0xf0d9a4, trim: 0xfaf6ec, roof: 'flat', shop: 12, tile: 0xb8623e }));
    // the old keep over the viaduct
    W.free(520, 175, 0.4, () => {
      W.flat(34, 34, 12);
      if (W.claim(30, 30)) W._in(0, 0, 10, 0, () => W.house(-10, -17.5, 'keep', { y: 0, shell: true, color: 0xb4a68a, det: DET.stone, trim: 0x8f8470, doors: ['s'], battlements: true, lit: 0.1, shutters: false, flowers: false }));
    }, 34);
    // harbour under the first straight
    W.free(-74, -20, Math.PI / 2, () => {
      B.box('main', -60, -9, -3, 60, 1.5, 3, 0xa9a08c, DET.stone);
      for (let i = 0; i < 9; i++) model(W, 'boat', -48 + i * 12, -0.1, (i % 2 ? 1 : -1) * 6, 0.2 * (i % 3), 1.5, { main: [0x2f5a8c, 0xa8322a, 0xf1efe8][i % 3] });
      for (let i = 0; i < 6; i++) { model(W, 'crate', -50 + i * 19, 1.5, 1, i, 1.1); model(W, 'barrel', -46 + i * 19, 1.5, -1.4, 0, 1.1); }
      lighthouse(W, 64, 0);
    }, 0);
    // umbrellas, tables, parked cars, people
    along(W, 0.88, 1.1, 15, [1], 3.4, (s, i) => {
      if (i % 3 === 0) model(W, 'cafe', 0, 0, 0, i, 1.05, { main: [0xa8322a, 0x2a5e84, 0xd9a21c][i % 3] });
      else if (i % 3 === 1) { model(W, 'planter', 0, 0, 0.4, 0, [1.4, 1.2, 1.4]); for (let k = 0; k < 4; k++) crowd.add(-3 + k * 1.3, 0, W.rnd() * 1.2); }
      else W.car(0, 0, Math.PI / 2, i % 2 ? 'hatch' : 'sport');
    });
    W.side(0.985, -1, 6, () => stand(W, crowd, 34, 8, { seat: 0xc96f2a, full: 0.6 }));
    W.side(0.02, -1, 6, () => stand(W, crowd, 34, 8, { seat: 0x2a5e84, full: 0.6 }));
    // lemon terraces with dry-stone walls
    along(W, 0.23, 0.42, 22, [1, -1], 15, (s, i) => {
      for (let k = 0; k < 3; k++) {
        const z = -k * 7;
        const y = W.heightAt(0, z);
        B.box('main', -9, y - 1.2, z - 0.4, 9, y + 0.8, z + 0.2, 0xb8ab90, DET.stone);
        for (let q = 0; q < 3; q++) W.tree(-6 + q * 6 + W.rnd(), z - 3, 0.42 + W.rnd() * 0.15, 'olive');
      }
    }, 14);
    // pass on the cliff: wooden galleries, falling rocks nets
    for (let i = 0; i < 6; i++) onBranch(W, 0, 0.2 + i * 0.11, () => woodFrame(W, 8.4, 6.2));
    along(W, 0.43, 0.55, 16, [-1, 1], 6, (s, i) => model(W, ['rock1', 'rock4', 'rock2', 'rock3'][i % 4], 0, W.heightAt(0, 0) + 0.3, 0, i * 1.3, 1.4 + W.rnd() * 1.6, null, 'main'));
    // rocks out at sea
    for (let i = 0; i < 26; i++) {
      const a = i * 0.7;
      const x = i % 2 ? -90 - W.rnd() * 150 : 340 + W.rnd() * 420;
      const z = i % 2 ? -200 + W.rnd() * 600 : 300 + W.rnd() * 160;
      if (W.gap(x, z, 60) < 24 || W.worldHeight(x, z) > -2) continue;
      W.batch.model('main', ['rock4', 'rock3', 'rock1'][i % 3], x, -1.5, z, a, 3 + W.rnd() * 6);
    }
    for (const [t, i] of [[0.115, BOARD.gp], [0.52, BOARD.olio], [0.84, BOARD.motori]]) W.at(t, 0, () => bridgeSign(W, i));
    for (const [t, s, i] of [[0.13, -1, 20], [0.25, 1, 12], [0.4, -1, BOARD.danger], [0.625, 1, BOARD.back], [0.8, -1, BOARD.km]]) W.side(t, s, 4, () => W.sign(i, 4, 1, 2.3, 0.15), s * -0.75);
    W.chevrons();
    W.scatter(11, (x, z, g, r) => {
      const y = W.look.relief(x, z, W);
      if (y < 5 || g < 5.5 || r() > (fbm(x * 0.015, z * 0.015) > 0.47 ? 0.8 : 0.28)) return null;
      const k = r();
      return [y < 17 && k < 0.22 ? 'palm' : k < 0.45 ? 'umbrella' : k < 0.68 ? 'olive' : k < 0.86 ? 'cypress' : 'oak', 0.75 + r() * 0.6];
    }, 160);
    for (const [t, s, d, id] of [[0.27, 1, 18, 'ziobenni'], [0.47, 1, 16, 'gaudieri'], [0.62, 1, 16, 'diva']]) stare(W, t, s, d, id);
    crowd.done();
  },

  nightmare(W) {
    const crowd = new Crowd(W);
    const B = W.batch;
    gantry(W, BOARD.show, 0x4a3430);
    const burnt = { color: 0x4c4038, det: DET.brick, trim: 0x3a322c, tile: 0x2e2622, shutters: false, flowers: false, lit: 0.14 };
    // dead stands, a silent crowd that does not move
    W.side(0.022, -1, 9, () => stand(W, crowd, 40, 10, { seat: 0x5a1f1a, full: 0.5, dead: true }));
    W.side(0.978, -1, 9, () => stand(W, crowd, 34, 9, { seat: 0x5a1f1a, full: 0.4, dead: true, roof: false }));
    // the pizzeria where it all started
    W.side(0.03, 1, 9, () => {
      if (W.build('pizzeria', { ...burnt, y: 0, color: 0x6a2a22, shop: 0, roof: 'flat', lit: 0.6 })) for (const x of [-7, 0, 7]) W.light(x, 3, 3, 0xff4a2a, 34, 20, 0.8);
    });
    W.side(0.058, 1, 9, () => W.build('cinema', { ...burnt, y: 0, shop: 10, roof: 'flat', lit: 0.3 }));
    // the fair itself, in the middle of the circuit
    W.free(-118, -120, 0.35, () => {
      if (!W.claim(88, 88)) return;
      W.flat(96, 96, 16);
      const lit = W.batch.box;
      W.batch.box = function (l, a, b, c, d, e, f, hex, det, o) { return lit.call(this, l, a, b, c, d, e, f, hex, det, o && o.emi && W.rnd() < 0.4 ? { ...o, emi: 0 } : o); };
      W._fair({ x: 0, z: 0, h: 0 }, () => {}, () => {});
      delete W.batch.box;
      for (const [x, y, z, h] of [[-24, 14, -21, 0xff5a3a], [23, 6, -21, 0xffa04a], [0, 6, 40, 0xff3a5a], [0, 4, 0, 0xff7a3a], [-20, 4, 20, 0xff7a3a], [20, 4, 20, 0xff5a3a]]) W.light(x, y, z, h, 130, 46, 3.2);
    }, 4);
    // board walk with stalls between planks and lava
    along(W, 0.066, 0.135, 11, [-1, 1], 5, (s, i) => {
      if (!W.claim(5.4, 4.4, -1)) return;
      W._in(0, 0, -1, -Math.PI / 2, () => W._stall(0, 0, 0, 1, [0x7a2a22, 0x4a3a5a, 0x6a5a24, 0x2a4a44][i % 4]));
      W.light(0, 2.6, 1, [0xff5a2a, 0xffa03a, 0xc83aff][i % 3], 34, 18, 1);
    });
    for (let i = 0; i < 4; i++) W.at(0.075 + i * 0.019, 0, () => tentArch(W, i));
    // hospital: the corridor is the short cut
    hospital(W);
    W.side(0.17, 1, 14, () => W.build('office', { ...burnt, y: 0, color: 0x6a6a60, det: DET.plaster, roof: 'flat', lit: 0.22 }));
    W.side(0.2, -1, 12, () => W.build('tower', { ...burnt, y: 0, color: 0x5a5852, det: DET.concrete, roof: 'flat', lit: 0.18 }));
    // foundry before and after the furnace halls
    W.row(0.225, 0.282, -1, 9, ['warehouse', 'garage', 'warehouse'], { opts: { ...burnt, det: DET.metal, color: 0x4a4a4c, roof: 'gable', roofDet: DET.metal, pitch: 2, chimney: false }, gap: 5 });
    W.row(0.342, 0.44, 1, 9, ['warehouse', 'garage'], { opts: { ...burnt, det: DET.metal, color: 0x4c423e, roof: 'gable', roofDet: DET.metal, pitch: 2, chimney: false }, gap: 9 });
    for (const [t, s] of [[0.25, 1], [0.275, 1], [0.35, -1], [0.44, -1], [0.51, 1]]) W.side(t, s, 13, () => { if (W.claim(6, 6)) stack(W, 26 + W.rnd() * 10); });
    // burnt village and the graveyard of the machines on the dirt part
    W.row(0.525, 0.615, -1, 8, ['cottage', 'villa', 'cottage2', 'farmhouse'], { opts: { ...burnt, roof: 'gable' }, gap: 5, jitter: 5 });
    W.row(0.525, 0.6, 1, 8, ['villa', 'cottage', 'flats'], { opts: { ...burnt, roof: 'gable' }, gap: 8, jitter: 5 });
    along(W, 0.67, 0.83, 12, [-1, 1], 7, (s, i) => {
      const y = W.heightAt(0, 0);
      if (i % 4 === 0) W._in(0, y, 0, W.rnd(), () => blockHead(W, i));
      else if (i % 4 === 1) for (let k = 0; k < 4; k++) model(W, ['tomb1', 'tomb2'][k % 2], -3 + k * 2.2, W.heightAt(-3 + k * 2.2, -(k % 2) * 2), -(k % 2) * 2, W.rnd() * 0.5 - 0.25, 1.15);
      else if (i % 4 === 2) hand(W, y);
      else W._in(0, y, 0, W.rnd() * 3, () => W.car(0, 0, 0, 'sedan', 0x3a2a24, 0));
    });
    // fires along the way
    along(W, 0.0, 0.07, 26, [-1, 1], 3.2, () => fireBarrel(W, 0, 0));
    along(W, 0.2, 0.28, 30, [-1], 3.2, () => fireBarrel(W, 0, 0));
    along(W, 0.52, 0.62, 24, [1, -1], 3.4, (s, i) => { if (i % 2) fireBarrel(W, 0, 0); });
    along(W, 0.83, 0.99, 24, [-1, 1], 3.3, (s, i) => { if ((i + s) % 2) fireBarrel(W, 0, 0); });
    // nightmare short cut: ribs of something enormous
    for (let i = 0; i < 12; i++) onBranch(W, 1, 0.13 + i * 0.066, () => rib(W, 8.6, 8.4));
    for (let i = 0; i < 6; i++) onBranch(W, 1, 0.2 + i * 0.12, () => W.light(0, 6.6, 0, 0xff2a1a, 60, 28, 1.6));
    W.row(0.84, 0.965, 1, 10, ['shop', 'bar', 'flats', 'villa'], { opts: { ...burnt, roof: 'flat' }, gap: 4, jitter: 4 });
    for (const [t, i] of [[0.115, BOARD.show], [0.5201, BOARD.back], [0.83, BOARD.dont]]) W.at(t, 0, () => bridgeSign(W, i));
    for (const [t, s, i] of [[0.05, -1, BOARD.show], [0.19, 1, BOARD.hospital], [0.41, -1, BOARD.dont], [0.61, 1, BOARD.back], [0.86, -1, BOARD.closed]]) W.side(t, s, 3.8, () => W.sign(i, 4.4, 1.1, 2.4, 0.5), s * -0.75);
    W.chevrons();
    W.scatter(12.5, (x, z, g, r) => (g < 6 || r() > (g > 20 ? 0.6 : 0.3) ? null : ['dead', 0.8 + r() * 0.8]));
    W.blackout(0.212, 120, 4);
    W.blackout(0.7, 140, 6);
    W.blackout(0.95, 120, 4);
    for (const [t, s, d, id] of [[0.215, 1, 14, 'votozero'], [0.36, 1, 15, 'diva'], [0.55, 1, 12, 'neko'], [0.68, -1, 13, 'gaudieri'], [0.75, 1, 13, 'ziobenni'], [0.81, -1, 13, 'diva'], [0.87, -1, 12, 'votozero']]) stare(W, t, s, d, id);
    giant(W);
    crowd.done(true);
  },
};

// ---------------------------------------------------------------------------
// pieces used by the circuits
// ---------------------------------------------------------------------------
const pick = (p) => [p[0], p[2]];

function stare(W, t, side, dist, id) {
  W.side(t, side, dist, () => {
    const p = W.world(0, 0, 0);
    if (W.gap(p[0], p[2], 40) < 4 || W.taken(p[0], p[2], 1)) return;
    W.watcher(id, p[0], W.worldHeight(p[0], p[2]), p[2], W._frame.yaw, id === 'ziobenni' ? 1.1 : 1.35);
  });
}

function garden(W) {
  return (w, d, i) => {
    W.fence(-w / 2 - 2, 4.4, w / 2 + 2, 4.4, 0xe8e2d4, i % 2 === 0);
    if (i % 2) W.car(-w / 2 - 2.6, -2, 0);
    else W.tree(w / 2 + 2.2, 1.5, 0.6, i % 4 ? 'autumn' : 'oak');
    model(W, i % 3 ? 'mailbox' : 'planter', 1.8, W.heightAt(1.8, 3.6), 3.6, 0, 1);
    if (i % 4 === 1) model(W, 'swing', -w / 2 + 1, W.heightAt(-w / 2 + 1, 2), 2, 0.3, 1);
  };
}

function bus(W, i) {
  if (!W.claim(3.4, 10.4, -4)) return;
  W.flat(6, 13, 5, -4);
  const B = W.batch;
  const hex = 0xd9921c;
  const z0 = -9;
  B.box('main', -1.25, 0.55, z0, 1.25, 1.5, z0 + 9.6, hex, DET.paint, { met: 60 });
  B.box('main', -1.2, 1.5, z0 + 0.1, 1.2, 2.4, z0 + 9.4, 0x18222b, 0, { met: 170 });
  B.box('main', -1.25, 2.4, z0, 1.25, 2.85, z0 + 9.6, hex, DET.paint, { met: 60 });
  for (let k = 0; k <= 8; k++) for (const s of [-1, 1]) B.box('detail', s * 1.23 - 0.04, 1.5, z0 + k * 1.18, s * 1.23 + 0.04, 2.4, z0 + k * 1.18 + 0.12, hex, DET.paint);
  for (const s of [-1, 1]) {
    B.box('detail', s * 1.26 - 0.01, 1.05, z0, s * 1.26 + 0.01, 1.15, z0 + 9.6, 0x17181a);
    B.box('detail', s * 0.85 - 0.2, 0.75, z0 + 9.6, s * 0.85 + 0.2, 1.0, z0 + 9.66, i === 2 ? 0xfff0c0 : 0xb8b4a8, 0, { emi: i === 2 ? 50 : 0, met: 120 });
    for (const z of [1.9, 7.6]) {
      const g = new THREE.CylinderGeometry(0.5, 0.5, 0.3, 16);
      g.rotateZ(Math.PI / 2).translate(s * 1.1, 0.5, z0 + z);
      B.geo('detail', g, 0x17181a);
    }
  }
}

function lorry(W, hex) {
  const B = W.batch;
  B.box('main', -1.3, 1.1, -5.4, 1.3, 4, 2.6, hex, DET.metal, { met: 40 });
  B.box('main', -1.2, 0.8, 2.9, 1.2, 3.1, 5.2, 0xe6e4de, DET.paint, { met: 90 });
  B.box('detail', -1.1, 1.9, 5.18, 1.1, 2.9, 5.24, 0x121a22, 0, { met: 180 });
  B.box('main', -0.9, 0.6, -5.2, 0.9, 1.1, 4.6, 0x26282b);
  for (const s of [-1, 1]) {
    B.box('detail', s * 0.8 - 0.2, 0.95, 5.2, s * 0.8 + 0.2, 1.2, 5.26, 0xe8e4d0, 0, { met: 120 });
    for (const z of [-4.3, -3.1, 1.4, 4.1]) {
      const g = new THREE.CylinderGeometry(0.52, 0.52, 0.34, 16);
      g.rotateZ(Math.PI / 2).translate(s * 1.05, 0.52, z);
      B.geo('detail', g, 0x17181a);
    }
  }
}

function pitBox(W, i, crowd) {
  const w = 34;
  const d = 12;
  if (!W.claim(w, d, -d / 2)) return;
  W.flat(w + 6, d + 12, 8, -d / 2);
  const B = W.batch;
  const white = 0xd8d8d4;
  B.box('main', -w / 2, -0.6, -d, w / 2, 4.2, -d + 0.3, white, DET.concrete);
  B.box('main', -w / 2, 4.0, -d, w / 2, 4.5, 1.6, white, DET.concrete);
  B.box('main', -w / 2, 4.5, -d, w / 2, 8, -2.2, 0x232a33, 0, { met: 170 });
  B.box('main', -w / 2 - 0.5, 8, -d - 0.5, w / 2 + 0.5, 8.5, 2.6, white, DET.metal);
  tube(W, [-w / 2, 5.5, 1.5], [w / 2, 5.5, 1.5], 0.04, 0xc7ccd0, 200);
  W.pad(-w / 2, -d, w / 2, 6, 0x6d7075, DET.concrete, 0.04);
  for (let k = 0; k < 6; k++) {
    const x = -w / 2 + (k * w) / 6;
    const c = [0xa8322a, 0x1f5fa8, 0xd9a21c, 0x2f7a5a, 0xe06a1a, 0x7a868f][(k + i * 2) % 6];
    B.box('main', x - 0.25, 0, -d, x + 0.25, 4, 0.2, white, DET.concrete);
    for (let q = 0; q < 3; q++) B.box('detail', x + 0.3 + q * 1.8, 4.6, -2.18, x + 1.95 + q * 1.8, 7.9, -2.1, k % 3 === 1 ? 0xffe2b0 : 0x1a222b, 0, { emi: k % 3 === 1 ? 18 : 0, met: 150 });
    B.box('detail', x + 0.3, 3.3, 0.1, x + w / 6 - 0.3, 3.95, 0.25, c, DET.paint);
    if ((k + i) % 4 === 3) {
      B.box('main', x + 0.25, 0, -0.1, x + w / 6 - 0.25, 3.3, 0, 0x8d9398, DET.metal);
      continue;
    }
    B.box('detail', x + 0.6, 3.2, -d + 3, x + w / 6 - 0.6, 3.3, -d + 3.3, 0xf4f8ff, 0, { emi: 55 });
    W.light(x + w / 12, 3, -4, 0xeef4ff, 26, 14, 0.5);
    B.box('detail', x + 0.3, 0, -d + 0.3, x + w / 6 - 0.3, 2, -d + 0.8, c, DET.paint);
    if (k % 2) W.car(x + w / 12, -5, 0, 'sport', c, 0.04);
    else { model(W, 'toolbox', x + 1.2, 0, -d + 1.4, 0, 1.2); model(W, 'tires', x + 4.2, 0, -2, 0, 1.4); model(W, 'tires', x + 3, 0, -d + 2, 1, 1.4); }
    crowd.add(x + 1.4, 0.04, 0.9, W.rnd());
    crowd.add(x + 3.6, 0.04, 1.4, -W.rnd());
    if (k % 2) crowd.add(x + 2.4, 4.52, 0.8);
  }
  W.board([BOARD.gp, BOARD.vanta, BOARD.motori, BOARD.olio][i % 4], 0, 8.27, 2.63, 14, 0.46, 0.8);
}

function raceTower(W) {
  if (!W.claim(12, 12, -5)) return;
  W.flat(16, 16, 8, -5);
  const B = W.batch;
  for (let f = 0; f < 6; f++) {
    const s = f === 5 ? 5.2 : 3.6;
    B.box('main', -s, f * 3.6, -5 - s, s, f * 3.6 + 1.2, -5 + s, 0xd8d8d4, DET.concrete);
    B.box('main', -s + 0.15, f * 3.6 + 1.2, -5 - s + 0.15, s - 0.15, f * 3.6 + 3.6, -5 + s - 0.15, f % 2 ? 0x1a222b : 0xcfe2f4, 0, { emi: f % 2 ? 0 : 14, met: 160 });
  }
  B.box('main', -5.6, 21.6, -10.6, 5.6, 22.2, 0.6, 0xd8d8d4, DET.concrete);
  tube(W, [0, 22, -5], [0, 32, -5], 0.12, 0xc42a2a, 80, 'main');
  W.light(0, 32, -5, 0xff2a1a, 0, 1, 2.4);
  W.board(BOARD.vanta, 0, 20.4, 0.36, 9, 1.3, 0.9);
}

function ad(W, i) {
  const list = [BOARD.vanta, BOARD.motori, BOARD.olio, BOARD.pizza, BOARD.gp];
  W.batch.box('detail', -4.6, 0, -0.2, 4.6, 1.15, 0, 0x2a2d33, DET.paint);
  W.board(list[i % list.length], 0, 0.6, 0.03, 9, 1.02, 0.3);
}

function bigScreen(W) {
  if (!W.claim(11, 5, -1)) return;
  W.flat(13, 7, 6, -1);
  const B = W.batch;
  for (const x of [-3.4, 3.4]) truss(W, [x, -0.5, -1], [x, 5, -1], 0.7, 0x7a8086);
  B.box('main', -5, 4.4, -1.6, 5, 10.6, -0.5, 0x101216, DET.paint);
  B.box('detail', -4.7, 4.7, -0.5, 4.7, 10.3, -0.44, 0x0d1a26, 0, { emi: 20 });
  W.board(BOARD.vanta, 0, 9.3, -0.4, 8.6, 1.2, 1);
  W.board(BOARD.dont, 0, 6.6, -0.4, 8.6, 1.2, 1);
  W.light(0, 7.5, 3, 0x7fb8ff, 70, 30, 2.6);
}

/** advert bridge over the road */
function bridgeSign(W, idx) {
  const w = W.roadWidth / 2 + 3.4;
  const p = W.world(0, 0, 0);
  if (W.near(p[0], p[2], 34, 0)?.d < 26) return;
  for (const s of [-1, 1]) {
    truss(W, [s * w, -1.5, 0], [s * w, 8.4, 0], 0.8, 0x6d7276);
  }
  truss(W, [-w, 8, 0], [w, 8, 0], 0.8, 0x6d7276);
  const B = W.batch;
  B.box('main', -w + 1.4, 7.1, 0.46, w - 1.4, 8.9, 0.58, 0x15181d, DET.paint);
  W.board(idx, 0, 8, 0.62, w * 1.6, 1.55, 0.6);
  B.box('main', -w + 1.4, 7.1, -0.58, w - 1.4, 8.9, -0.46, 0x15181d, DET.paint);
  W._in(0, 0, 0, Math.PI, () => W.board(idx, 0, 8, 0.62, w * 1.6, 1.55, 0.6));
}

/** stone arch over a lane: half width, height, depth */
function arch(W, hw, h, d, hex, det = DET.stone) {
  const B = W.batch;
  for (const s of [-1, 1]) B.box('main', s * hw - 0.8 + (s < 0 ? -0.4 : 0.4), -1.5, -d / 2, s * hw + 0.8 + (s < 0 ? -0.4 : 0.4), h + 1.6, d / 2, hex, det);
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI;
    const a1 = ((i + 1) / n) * Math.PI;
    const P = (a, k) => [Math.cos(a) * (hw - 0.2) * k, h - 2.4 + Math.sin(a) * 2.6 * k];
    const [x0, y0] = P(a0, 1);
    const [x1, y1] = P(a1, 1);
    const T = h + 1.6;
    B.quad('main', [x1, y1, d / 2], [x0, y0, d / 2], [x0, T, d / 2], [x1, T, d / 2], hex, det, [x1, y1, x0, y0, x0, T, x1, T]);
    B.quad('main', [x0, y0, -d / 2], [x1, y1, -d / 2], [x1, T, -d / 2], [x0, T, -d / 2], hex, det, [x0, y0, x1, y1, x1, T, x0, T]);
    B.quad('main', [x1, y1, -d / 2], [x0, y0, -d / 2], [x0, y0, d / 2], [x1, y1, d / 2], hex, det, null, 0, 0.6);
  }
  B.box('main', -hw - 1.4, h + 1.5, -d / 2 - 0.15, hw + 1.4, h + 1.9, d / 2 + 0.15, 0xb8ab92, DET.concrete);
}

function neonArch(W, hw, h, hex) {
  const B = W.batch;
  for (const s of [-1, 1]) {
    B.box('main', s * hw - 0.35, -0.5, -0.35, s * hw + 0.35, h, 0.35, 0x2a2f36, DET.metal);
    B.box('detail', s * (hw - 0.4) - 0.04, 0.3, -0.12, s * (hw - 0.4) + 0.04, h, 0.12, hex, 0, { emi: 55 });
  }
  B.box('main', -hw - 0.35, h, -0.35, hw + 0.35, h + 0.7, 0.35, 0x2a2f36, DET.metal);
  B.box('detail', -hw, h - 0.08, -0.12, hw, h, 0.12, hex, 0, { emi: 55 });
  W.light(0, h - 0.7, 0, hex, 46, 24, 0.9);
}

function woodFrame(W, hw, h) {
  const B = W.batch;
  for (const s of [-1, 1]) {
    B.box('main', s * hw - 0.2, -1.5, -0.2, s * hw + 0.2, h, 0.2, 0x7a5c40, DET.wood);
    tube(W, [s * hw, h - 2, 0], [s * (hw - 2.2), h, 0], 0.13, 0x7a5c40, 0, 'main', 4, DET.wood);
  }
  B.box('main', -hw - 0.6, h, -0.25, hw + 0.6, h + 0.45, 0.25, 0x7a5c40, DET.wood);
  for (let i = 0; i < 6; i++) tube(W, [-hw + 1.4 + i * 2.8, h, 0], [-hw + 1.4 + i * 2.8 + (i % 2 ? 0.2 : -0.2), h - 0.7, 0], 0.02, 0x4a3a2a, 0);
}

function lights(W, w, h) {
  const B = W.batch;
  const n = 13;
  let last = null;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = [-w + 2 * w * t, h - Math.sin(t * Math.PI) * 1.3, 0];
    if (last) tube(W, last, p, 0.018, 0x111111, 0, 'detail', 3);
    last = p;
    if (i && i < n && i % 2) {
      const hex = [0xffc870, 0xff8a4a, 0xffe0a0][i % 3];
      B.box('detail', p[0] - 0.13, p[1] - 0.42, -0.13, p[0] + 0.13, p[1] - 0.08, 0.13, hex, 0, { emi: 55 });
      W.light(p[0], p[1] - 0.25, 0, hex, i === 7 ? 34 : 0, 22, 0.55);
    }
  }
}

function street(W, i) {
  const k = i % 7;
  if (k === 0) { model(W, 'crate', -0.8, 0, 0, 0.2, 1); model(W, 'crate', 0.5, 0, 0.1, 0.5, 1); model(W, 'crate', -0.1, 1, 0, 0.9, 0.9); }
  else if (k === 1) { model(W, 'barrel', 0, 0, 0, 0, 1.1); model(W, 'barrel', 0.8, 0, 0.2, 0, 1.1); model(W, 'bin', -1.2, 0, 0.1, 0, 1); }
  else if (k === 2) model(W, 'dumpster', 0, 0, 0, 0, 1);
  else if (k === 3) { model(W, 'planter', 0, 0, 0, 0, [1.2, 1.2, 1.4]); model(W, 'planter', 2.2, 0, 0, 0, [1.2, 1.2, 1.4]); }
  else if (k === 4) model(W, 'cafe', 0, 0, 0.1, i, 0.8, { main: 0x5a1f1a });
  else if (k === 5) { model(W, 'phone_booth', 0, 0, -0.4, 0, 1); W.light(0, 2, 0.3, 0xcfe4ff, 9, 9, 0.5); }
  else W.car(0, 0, Math.PI / 2, ['hatch', 'van', 'sedan'][i % 3], [0x5a2a26, 0x8a8a84, 0x2f4a5c][i % 3]);
}

function lighthouse(W, x, z) {
  const B = W.batch;
  for (let i = 0; i < 5; i++) {
    const g = new THREE.CylinderGeometry(3 - (i + 1) * 0.28, 3 - i * 0.28, 4.4, 16);
    g.translate(x, 3.5 + i * 4.4, z);
    B.geo('main', g, i % 2 ? 0xb03a2e : 0xf1ede2, DET.plaster);
  }
  B.box('main', x - 5, -9, z - 5, x + 5, 1.6, z + 5, 0xa9a08c, DET.stone);
  const g = new THREE.CylinderGeometry(1.3, 1.3, 2.2, 12);
  g.translate(x, 24.4, z);
  B.geo('main', g, 0xffeebb, 0, 45);
  const c = new THREE.ConeGeometry(2, 1.7, 12);
  c.translate(x, 26.3, z);
  B.geo('main', c, 0xb03a2e, DET.metal);
  W.light(x, 24.5, z, 0xffe9b0, 0, 1, 7);
}

function tentArch(W, i) {
  const B = W.batch;
  const w = W.roadWidth / 2 + 2.6;
  const hex = [0x7a1f1a, 0x4a2a6a, 0x6a5a1a, 0x1f4a4a][i % 4];
  for (const s of [-1, 1]) for (const z of [-7, 7]) tube(W, [s * w, -1, z], [s * w, 6.4, z], 0.16, 0x3a2a22, 0, 'main', 6, DET.wood);
  const n = 8;
  for (let k = 0; k < n; k++) {
    if ((k * 7 + i * 3) % 11 < 2) continue; // torn canvas
    const a = -w + (2 * w * k) / n;
    const b = a + (2 * w) / n;
    const y = (x) => 9.6 - Math.abs(x / w) ** 1.5 * 3.2;
    const q = [[a, y(a), 7], [b, y(b), 7], [b, y(b), -7], [a, y(a), -7]];
    B.quad('main', ...q, k % 2 ? 0x8a7a64 : hex, DET.fabric);
    B.quad('main', q[3], q[2], q[1], q[0], k % 2 ? 0x8a7a64 : hex, DET.fabric, null, 0, 0.6);
  }
  for (const x of [-w * 0.5, 0, w * 0.5]) {
    B.box('detail', x - 0.14, 7.5, -0.14, x + 0.14, 7.9, 0.14, 0xffb060, 0, { emi: i === 2 ? 0 : 55 });
    if (i !== 2) W.light(x, 7.4, 0, x ? 0xff9a4a : 0xff4a3a, 34, 24, 0.9);
  }
}

function hospital(W) {
  const B = W.batch;
  const hw = 7.9;
  const H = 7.2;
  const wall = [[hw, -0.5, 0x5f7a6c, DET.ceramic], [hw, 2.2, 0xb8b4a2, DET.plaster], [hw, H, 0x9a978a, DET.ceramic], [-hw, H, 0xb8b4a2, DET.plaster], [-hw, 2.2, 0x5f7a6c, DET.ceramic], [-hw, -0.5, null, 0]];
  sweepBranch(W, 0, 0.2, 0.8, wall, 0.55);
  const out = [[-hw - 0.5, -1, 0x6a6a60, DET.plaster], [-hw - 0.5, H + 0.6, 0x4a4844, DET.metal], [hw + 0.5, H + 0.6, 0x6a6a60, DET.plaster], [hw + 0.5, -1, null, 0]];
  sweepBranch(W, 0, 0.2, 0.8, out);
  for (const [f, r] of [[0.2, 0], [0.8, Math.PI]]) onBranch(W, 0, f, () => {
    facade(W, hw, H - 0.6, hw + 9, H + 5, 0x7a786c, DET.plaster);
    W.board(BOARD.hospital, 0, H + 1.7, 0.56, 11, 1.4, 0.9);
    B.box('detail', -9.5, H + 0.6, 0.5, -7.5, H + 2.6, 0.7, 0xc42a2a, 0, { emi: 40 });
    W.light(0, H + 0.4, 2, 0xff5a4a, 50, 28, 1.5);
    for (const x of [-12, 12]) for (const y of [3, 7.4]) B.box('detail', x - 1.4, y, 0.5, x + 1.4, y + 2, 0.56, 0x141a1c, 0, { met: 120 });
  }, r);
  for (let i = 0; i < 17; i++) onBranch(W, 0, 0.225 + i * 0.034, () => {
    const on = i % 4 !== 2;
    B.box('detail', -1.8, H - 0.14, -0.3, 1.8, H - 0.02, 0.3, on ? 0xdff2e4 : 0x3a3f3c, 0, { emi: on ? 45 : 0 });
    if (on) W.light(0, H - 0.8, 0, 0xc8f0d8, 40, 22, 0.8);
    for (const s of [-1, 1]) {
      if ((i + (s > 0 ? 1 : 0)) % 2) {
        B.box('detail', s * hw - 0.06, 0.02, -0.8, s * hw + 0.06, 2.9, 0.8, 0x3f5248, DET.paint);
        B.box('detail', s * hw - 0.09, 1.7, -0.35, s * hw + 0.09, 2.4, 0.35, i % 3 ? 0x0c1210 : 0xff3a1a, 0, { emi: i % 3 ? 0 : 35 });
      } else model(W, ['gurney', 'monitor', 'gurney', 'pipes'][i % 4], s * (hw - 0.9), i % 4 === 3 ? 4.4 : 0, 0, i % 4 === 3 ? Math.PI / 2 : W.rnd() * 0.6, 1.2);
    }
  });
}

/** chimney with a red lamp and a glow at the top */
function stack(W, h) {
  W.flat(7, 7, 7);
  const B = W.batch;
  const n = 5;
  for (let i = 0; i < n; i++) {
    const g = new THREE.CylinderGeometry(2.5 - (i + 1) * 0.22, 2.5 - i * 0.22, h / n, 12);
    g.translate(0, (h / n) * (i + 0.5) - 0.5, 0);
    B.geo('main', g, i === n - 1 ? 0x6a2a22 : 0x5a463c, DET.brick);
  }
  const g = new THREE.CylinderGeometry(1.1, 1.1, 0.2, 12);
  g.translate(0, h - 0.4, 0);
  B.geo('main', g, 0xff6a1a, 0, 60);
  W.light(0, h + 0.6, 0, 0xff5a1a, 0, 1, 5);
}

/** an iron hand reaching out of the ground */
function hand(W, y) {
  const seg = (a, b, r, c = 0x6a5a50) => {
    tube(W, a, b, r, c, 150, 'main', 7, DET.metal);
    const g = new THREE.SphereGeometry(r * 1.25, 8, 6);
    g.translate(...b);
    W.batch.geo('main', g, 0x4a3e38, DET.metal, 0, 150);
  };
  W._in(0, y - 0.4, 0, W.rnd() * 6, () => {
    seg([0, -0.6, 0], [0.3, 2.2, 0], 0.42);
    seg([0.3, 2.2, 0], [0.5, 3.3, 0.1], 0.62);
    for (let i = 0; i < 4; i++) {
      const x = -0.35 + i * 0.55;
      const c = i === 1 ? 0.4 : 0;
      seg([x, 3.6, 0.1], [x - 0.12 + i * 0.1, 4.6 + c, 0.25], 0.17);
      seg([x - 0.12 + i * 0.1, 4.6 + c, 0.25], [x - 0.1 + i * 0.1, 5.2 + c, 0.8], 0.14);
      seg([x - 0.1 + i * 0.1, 5.2 + c, 0.8], [x + i * 0.05, 5.3 + c, 1.4], 0.11);
    }
    seg([-0.1, 2.8, 0.1], [-1.05, 3.3, 0.5], 0.18);
    seg([-1.05, 3.3, 0.5], [-1.2, 4, 0.9], 0.14);
  });
}

function rib(W, hw, h) {
  const bone = 0x8a7c6c;
  for (const s of [-1, 1]) {
    const p = [[s * (hw + 0.6), -1, 0], [s * (hw + 1.1), 2.6, 0.2], [s * hw, 5.6, 0.3], [s * hw * 0.62, h - 0.6, 0.2], [s * hw * 0.12, h, 0]];
    for (let i = 0; i < p.length - 1; i++) {
      tube(W, p[i], p[i + 1], 0.42 - i * 0.05, bone, 0, 'main', 7, DET.concrete);
      const g = new THREE.SphereGeometry(0.44 - i * 0.05, 8, 6);
      g.translate(...p[i + 1]);
      W.batch.geo('main', g, bone, DET.concrete);
    }
  }
  tube(W, [0, h + 0.1, -4.4], [0, h + 0.1, 4.4], 0.5, bone, 0, 'main', 7, DET.concrete);
}

/** behind the hills: as high as a house, it turns its head after you */
function giant(W) {
  if (W.quality === 'potato') return;
  const list = [['gaudieri', -150, 90, 15], ['ziobenni', -430, 180, 10]];
  for (const [id, x, z, k] of W.isMobile ? list.slice(0, 1) : list) {
    let rig;
    try {
      rig = buildCalvanicoEntity(id, W.TEX, false);
    } catch {
      continue;
    }
    const y = W.trend(x, z);
    rig.scale.setScalar(k);
    rig.position.set(x, y - k * 0.75, z);
    W.group.add(rig);
    W.flats.push({ x, z, c: 1, s: 0, w: 8, d: 8, h: y, soft: 12 });
    W.rects.push({ x, z, c: 1, s: 0, w: 12, d: 12 });
    W.lamps.add(x, y + k * 0.9, z + 14, 0xff3a1a, 220, 48);
    W.lamps.add(x + 14, y + k * 0.6, z, 0xff5a2a, 180, 46);
    const L = new THREE.PointLight(0xff4a22, 900, 90, 1.7);
    L.position.set(x + 8, y + k * 0.4, z + 18);
    if (W.quality === 'high') W.group.add(L);
    let yaw = null;
    W.tick.push((now, dt, cam) => {
      if (!cam) return;
      const p = cam.position;
      const want = Math.atan2(p.x - x, p.z - z);
      yaw ??= want;
      let d = want - yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      yaw += d * Math.min(1, dt * 0.7);
      rig.rotation.y = yaw;
      rig.position.y = y - k * 0.75 + Math.sin(now * 0.0006) * 0.6;
      const h = rig.userData.headGroup;
      if (h) h.rotation.z = Math.sin(now * 0.0004) * 0.12;
    });
  }
}
