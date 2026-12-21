// ============================================================================
// CALVANICO ROYALE — low-poly cars. The same parts feed the static city batch
// (parked cars) and the standalone mesh used when somebody drives one.
// Local axes: forward = -Z, up = +Y, wheels touch y = 0.
// ============================================================================
import * as THREE from 'three';
import { DET, rgbOf, makeBatchMaterial } from './royale_batch.js';

export const CAR_PAINTS = [0xc0392b, 0x2563eb, 0xf1f5f9, 0x1f2937, 0x9ca3af, 0x15803d, 0xd97706, 0x0e7490, 0xe8dcc0, 0x64748b];

export const CAR_TYPES = {
  sedan: { L: 4.4, W: 1.8, H: 1.45, wheel: 1.36, speed: 27, hp: 400 },
  hatch: { L: 3.7, W: 1.68, H: 1.5, wheel: 1.16, speed: 25, hp: 360 },
  suv: { L: 4.6, W: 1.92, H: 1.78, wheel: 1.42, speed: 24, hp: 520 },
  van: { L: 5.2, W: 2.0, H: 2.3, wheel: 1.62, speed: 21, hp: 600 },
  taxi: { L: 4.4, W: 1.8, H: 1.45, wheel: 1.36, speed: 27, hp: 400 },
  police: { L: 4.4, W: 1.8, H: 1.45, wheel: 1.36, speed: 31, hp: 450 },
  sport: { L: 4.3, W: 1.9, H: 1.18, wheel: 1.32, speed: 36, hp: 340 },
};

function extrude(points, width, arches = null) {
  const s = new THREE.Shape();
  points.forEach((p, i) => (i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])));
  if (arches) for (const c of arches) {
    s.lineTo(c + 0.41, points[0][1]);
    s.absarc(c, points[0][1], 0.41, 0, Math.PI, false);
  }
  s.closePath();
  const b = 0.05;
  const g = new THREE.ExtrudeGeometry(s, { depth: width - b * 2, bevelEnabled: true, bevelThickness: b, bevelSize: b * 0.7, bevelSegments: 1, curveSegments: 5 });
  g.translate(0, 0, -(width - b * 2) / 2);
  g.rotateY(Math.PI / 2); // shape +x (front) -> -z
  return g;
}

function bx(x0, y0, z0, x1, y1, z1) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
}

// each part: [geometry, colour (null = paint), pattern, emissive 0-50]
const cache = new Map();
function carParts(type) {
  if (cache.has(type)) return cache.get(type);
  const t = CAR_TYPES[type] || CAR_TYPES.sedan;
  const hl = t.L / 2;
  const w = t.W;
  const y0 = 0.3;
  const parts = [];
  const arch = [t.wheel, -t.wheel];
  let belt = 0.92;
  let body;
  let cabin;
  if (type === 'van') {
    belt = 1.15;
    body = [[-hl, y0], [-hl, t.H - 0.12], [-hl + 0.12, t.H], [hl - 1.55, t.H], [hl - 0.75, belt + 0.05], [hl - 0.05, 0.92], [hl, 0.7], [hl, y0]];
    cabin = null;
  } else if (type === 'suv') {
    belt = 1.08;
    body = [[-hl + 0.02, y0], [-hl, 0.95], [-hl + 0.12, belt], [hl - 1.35, belt], [hl - 0.15, 0.95], [hl, 0.75], [hl, y0]];
    cabin = [[-hl + 0.18, belt], [-hl + 0.42, t.H], [hl - 2.3, t.H], [hl - 1.45, belt]];
  } else if (type === 'hatch') {
    body = [[-hl + 0.02, y0], [-hl, 0.85], [-hl + 0.08, belt], [hl - 1.15, belt], [hl - 0.12, 0.8], [hl, 0.62], [hl, y0]];
    cabin = [[-hl + 0.12, belt], [-hl + 0.5, t.H], [hl - 1.95, t.H], [hl - 1.15, belt]];
  } else if (type === 'sport') {
    belt = 0.78;
    body = [[-hl + 0.05, y0], [-hl, 0.72], [-hl + 0.1, belt + 0.05], [hl - 1.5, belt], [hl - 0.2, 0.58], [hl, 0.46], [hl, y0]];
    cabin = [[-hl + 0.75, belt + 0.02], [-hl + 1.45, t.H], [hl - 2.35, t.H], [hl - 1.45, belt]];
  } else {
    body = [[-hl + 0.05, y0], [-hl, 0.8], [-hl + 0.15, belt], [hl - 1.2, belt], [hl - 0.15, 0.78], [hl, 0.62], [hl, y0]];
    cabin = [[-hl + 0.55, belt], [-hl + 1.1, t.H], [hl - 1.95, t.H], [hl - 1.2, belt]];
  }
  parts.push([extrude(body, w, arch), null, DET.flat, 0]);
  const glass = 0x18222e;
  if (cabin) {
    parts.push([extrude(cabin, w - 0.24), glass, DET.flat, 0]);
    // roof skin + pillars in body colour
    const rb = -cabin[1][0];
    const rf = -cabin[2][0];
    parts.push([bx(-w / 2 + 0.13, t.H - 0.03, rf - 0.04, w / 2 - 0.13, t.H + 0.05, rb + 0.04), null, DET.flat, 0]);
    const mid = (rb + rf) / 2;
    parts.push([bx(-w / 2 + 0.09, cabin[0][1], mid - 0.05, w / 2 - 0.09, t.H, mid + 0.05), null, DET.flat, 0]);
  } else {
    const wz = -(hl - 1.18);
    parts.push([bx(-w / 2 + 0.12, belt + 0.15, wz - 0.18, w / 2 - 0.12, t.H - 0.18, wz + 0.02), glass, DET.flat, 0]);
    for (const s of [-1, 1]) parts.push([bx(s > 0 ? w / 2 - 0.02 : -w / 2 - 0.015, belt + 0.2, -(hl - 1.7), s > 0 ? w / 2 + 0.015 : -w / 2 + 0.02, t.H - 0.3, -(hl - 2.4)), glass, DET.flat, 0]);
  }
  // bumpers, sills, grille, plate
  const dark = 0x16181c;
  parts.push([bx(-w / 2 + 0.04, 0.24, -hl - 0.05, w / 2 - 0.04, 0.44, -hl + 0.18), dark, DET.flat, 0]);
  parts.push([bx(-w / 2 + 0.04, 0.24, hl - 0.18, w / 2 - 0.04, 0.44, hl + 0.05), dark, DET.flat, 0]);
  parts.push([bx(-0.26, 0.45, hl - 0.02, 0.26, 0.57, hl + 0.045), 0xf5f5f4, DET.flat, 0]);
  for (const s of [-1, 1]) {
    const lx = s * (w / 2 - 0.3);
    const ly = type === 'sport' ? 0.47 : 0.6;
    parts.push([bx(lx - 0.17, ly, -hl - 0.035, lx + 0.17, ly + 0.13, -hl + 0.12), 0xfff6d6, DET.flat, 26]);
    parts.push([bx(lx - 0.17, ly + 0.05, hl - 0.12, lx + 0.17, ly + 0.18, hl + 0.035), 0xd11a1a, DET.flat, 20]);
    parts.push([bx(s * (w / 2 + 0.07) - 0.09, belt, -(hl - 1.42), s * (w / 2 + 0.07) + 0.09, belt + 0.13, -(hl - 1.55)), dark, DET.flat, 0]);
    for (const wz of [-t.wheel, t.wheel]) {
      const tire = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 12);
      tire.rotateZ(Math.PI / 2);
      tire.translate(s * (w / 2 - 0.12), 0.34, wz);
      parts.push([tire, 0x14161a, DET.flat, 0]);
      const hub = new THREE.CylinderGeometry(0.19, 0.19, 0.26, 8);
      hub.rotateZ(Math.PI / 2);
      hub.translate(s * (w / 2 - 0.115), 0.34, wz);
      parts.push([hub, 0xaab2bd, DET.flat, 0]);
    }
  }
  if (type === 'taxi') parts.push([bx(-0.35, t.H + 0.05, -0.12, 0.35, t.H + 0.24, 0.12), 0xfff3b0, DET.flat, 30]);
  if (type === 'police') {
    parts.push([bx(-0.55, t.H + 0.05, -0.12, -0.05, t.H + 0.2, 0.12), 0x2f7bff, DET.flat, 40]);
    parts.push([bx(0.05, t.H + 0.05, -0.12, 0.55, t.H + 0.2, 0.12), 0x2f7bff, DET.flat, 40]);
    for (const s of [-1, 1]) parts.push([bx(s > 0 ? w / 2 : -w / 2 - 0.012, 0.56, -1.0, s > 0 ? w / 2 + 0.012 : -w / 2, 0.8, 1.1), 0xffffff, DET.flat, 0]);
  }
  for (const p of parts) if (!p[0].attributes.normal) p[0].computeVertexNormals();
  cache.set(type, parts);
  return parts;
}

const _m = new THREE.Matrix4();
const _r = new THREE.Matrix4();
export function batchCar(batch, type, paint, x, y, z, yaw, layer = 'main') {
  _m.makeTranslation(x, y, z).multiply(_r.makeRotationY(yaw));
  for (const [g, hex, det, emi] of carParts(type)) {
    const c = g.clone();
    c.applyMatrix4(_m);
    batch.geo(layer, c, hex === null ? paint : hex, det, emi);
  }
}

const meshGeo = new Map();
let carMat = null;
export function buildCarMesh(type, paint) {
  const key = `${type}|${paint}`;
  if (!meshGeo.has(key)) {
    const pos = [];
    const nor = [];
    const col = [];
    const det = [];
    for (const [g0, hex, d, emi] of carParts(type)) {
      const g = g0.index ? g0.toNonIndexed() : g0;
      const [r, gg, b] = rgbOf(hex === null ? paint : hex);
      const p = g.attributes.position;
      const n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        pos.push(p.getX(i), p.getY(i), p.getZ(i));
        nor.push(n.getX(i), n.getY(i), n.getZ(i));
        col.push(r, gg, b);
        det.push(d, emi, 0, 0);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aDet', new THREE.Float32BufferAttribute(det, 4));
    g.setAttribute('aUv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    meshGeo.set(key, g);
  }
  if (!carMat) carMat = makeBatchMaterial({ detail: false });
  const m = new THREE.Mesh(meshGeo.get(key), carMat);
  m.castShadow = true;
  m.userData.shared = true;
  return m;
}

// Collision: three square-ish boxes along the car axis (works for any yaw)
export function carBoxes(type, x, y, z, yaw) {
  const t = CAR_TYPES[type] || CAR_TYPES.sedan;
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const c = Math.abs(fx);
  const s = Math.abs(fz);
  const out = [];
  const aligned = c < 0.05 || s < 0.05;
  if (aligned) {
    const hx = c > s ? t.L / 2 : t.W / 2;
    const hz = c > s ? t.W / 2 : t.L / 2;
    out.push([x - hx, y, z - hz, x + hx, y + 0.95, z + hz]);
    if (t.H > 1.05) {
      const k = type === 'van' ? 0.92 : 0.52;
      out.push([x - hx * (c > s ? k : 0.86), y + 0.95, z - hz * (c > s ? 0.86 : k), x + hx * (c > s ? k : 0.86), y + t.H, z + hz * (c > s ? 0.86 : k)]);
    }
    return out;
  }
  const hw = t.W * 0.5;
  for (const k of [-1, 0, 1]) {
    const px = x + fx * k * (t.L / 2 - hw);
    const pz = z + fz * k * (t.L / 2 - hw);
    out.push([px - hw, y, pz - hw, px + hw, y + (k === 0 ? t.H : 0.95), pz + hw]);
  }
  return out;
}
