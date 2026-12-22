import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Keep the original bounds, face UVs and pivot of each prop. Cache the expensive
// tessellation only for repeated sizes. Callers may transform or dispose a copy.
const profiles = new Map();
export function bevel(w, h, d, radius = 0.18 * Math.min(w, h, d)) {
  const key = [w, h, d, radius].join('/');
  let geo = profiles.get(key);
  if (!geo) {
    geo = new RoundedBoxGeometry(w, h, d, 1, Math.min(radius, 0.055));
    if (profiles.size < 384) profiles.set(key, geo);
  }
  return geo.clone();
}

// Sweep elliptical cross sections. y, lateral radius, front depth, back depth,
// and optional forward offset describe the silhouette in local joint space.
export function contour(rows, segments = 28, shape) {
  const positions = [], uv = [], indices = [];
  const curves = [1, 2, 3, 4].map(axis => new THREE.SplineCurve(
    rows.map(row => new THREE.Vector2(row[0], row[axis] || 0))
  ));
  const levels = (rows.length - 1) * 3;
  const stride = segments + 1;
  for (let i = 0; i <= levels; i++) {
    const t = i / levels;
    const [width, front, back, offset] = curves.map(curve => curve.getPoint(t));
    const y = width.x;
    for (let j = 0; j <= segments; j++) {
      const angle = (j / segments - 0.5) * 2 * Math.PI;
      const cos = Math.cos(angle);
      const x = Math.sin(angle) * width.y;
      const z = offset.y + cos * (cos > 0 ? front.y : back.y);
      const point = shape?.(x, y, z, cos);
      positions.push(x, y, point?.z ?? z);
      uv.push(point?.u ?? j / segments, point?.v ?? t);
      if (j === segments || i === levels) continue;
      const k = i * stride + j;
      indices.push(k, k + 1, k + stride, k + stride, k + 1, k + stride + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const normals = geo.attributes.normal;
  const normal = new THREE.Vector3();
  for (let i = 0; i <= levels; i++) {
    const left = i * stride;
    const right = left + segments;
    normal.fromBufferAttribute(normals, left).add(new THREE.Vector3().fromBufferAttribute(normals, right)).normalize();
    for (const index of [left, right]) normals.setXYZ(index, normal.x, normal.y, normal.z);
  }
  return geo;
}

// Project the original portraits onto cheeks, eye sockets, brow, nose and chin.
// Each portrait has a different crop, so the mouth stays on the lower face.
const portrait = {
  gaudieri: [0.50, 0.39, 0.74, 0.69],
  ziobenni: [0.50, 0.46, 0.73, 0.67],
  votozero: [0.57, 0.55, 0.81, 0.61],
  neko: [0.515, 0.39, 0.69, 0.70],
  diva: [0.535, 0.31, 0.57, 0.58],
};
export function portraitHead(id) {
  const [cx, eyes, lips, span] = portrait[id] || portrait.gaudieri;
  const bump = (x, y) => Math.exp(-x * x - y * y);
  return contour([
    [-0.015, 0.002, 0.002, 0.002, 0.11],
    [0.014, 0.105, 0.108, 0.119, 0.106],
    [0.077, 0.184, 0.186, 0.216, 0.06],
    [0.17, 0.229, 0.238, 0.248, 0.02],
    [0.258, 0.251, 0.266, 0.268],
    [0.34, 0.253, 0.268, 0.273],
    [0.443, 0.241, 0.235, 0.248],
    [0.53, 0.186, 0.178, 0.185],
    [0.58, 0.09, 0.096, 0.102],
    [0.595, 0.001, 0.001, 0.001],
  ], 48, (x, y, z, facing) => {
    const side = Math.abs(x);
    const relief = 0.049 * bump(x / 0.047, (y - 0.226) / 0.042)
      + 0.023 * bump(x / 0.032, (y - 0.273) / 0.083)
      - 0.017 * bump((side - 0.096) / 0.057, (y - 0.309) / 0.034)
      + 0.019 * bump((side - 0.126) / 0.068, (y - 0.233) / 0.052)
      + 0.012 * bump(x / 0.088, (y - 0.145) / 0.036);
    const u = cx + x * span / 0.43 + Math.sign(x) * 0.6 * Math.max(0, 0.46 - facing);
    const v = 1 - eyes + (y - 0.31) * (lips - eyes) / 0.166;
    return { z: z + relief * Math.max(0, facing), u, v };
  });
}

// A swept hairline that clears the eyes and follows the temples to the nape.
export function hairline(id) {
  const geo = new THREE.SphereGeometry(1,72,18,0,Math.PI*2,0,Math.PI-.001);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const fringe = {gaudieri:.43,votozero:.47,ziobenni:.421,neko:.447,diva:.486}[id];
  for (let i=0;i<pos.count;i++) {
    const angle=uv.getX(i)*Math.PI*2;
    const front=Math.sin(angle);
    const side=-Math.cos(angle);
    const t=1-uv.getY(i);
    const edge=.235 + (fringe-.235)*Math.max(front,0)**.68 + Math.min(front,0)*.13
      + .015*Math.sin(angle*5) + .008*Math.sin(angle*13);
    const phi=t*Math.acos((edge-.296)/.336);
    const wave=1+(.025*Math.sin(angle*16+phi*2)+.012*Math.cos(angle*27+phi))*t;
    const radius=wave*Math.sin(phi);
    const sweep=.045*(1-t)**2;
    pos.setXYZ(i,side*.286*radius+sweep, .296+.336*Math.cos(phi),front*.311*radius-.009);
  }
  geo.computeVertexNormals();
  return geo;
}

// Static details stay relative to their animated parent.
export function detail(parent, geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
