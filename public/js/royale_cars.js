// ============================================================================
// CALVANICO ROYALE — parked and drivable vehicles. The same parts feed the static city batch
// (parked cars) and the standalone mesh used when somebody drives one.
// Local axes: forward = -Z, up = +Y, wheels touch y = 0.
// ============================================================================
import { createSuperbikeMesh } from './racing_engine.js';
import { bevel } from './sculpt.js';
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { visualGeometry } from './visual_meshes.js';
import { DET, rgbOf, makeBatchMaterial } from './royale_batch.js';

export const CAR_PAINTS = [0xc0392b, 0x2563eb, 0xf1f5f9, 0x1f2937, 0x9ca3af, 0x15803d, 0xd97706, 0x0e7490, 0xe8dcc0, 0x64748b];

export const CAR_TYPES = {
  bike: { L: 3.04, W: .86, H: 1.27, wheel: 1.10, speed: 35, hp: 255 },
  sedan: { L: 4.4, W: 1.8, H: 1.45, wheel: 1.36, speed: 27, hp: 400 },
  hatch: { L: 3.7, W: 1.68, H: 1.5, wheel: 1.16, speed: 25, hp: 360 },
  suv: { L: 4.6, W: 1.92, H: 1.78, wheel: 1.42, speed: 24, hp: 520 },
  van: { L: 5.2, W: 2.0, H: 2.3, wheel: 1.62, speed: 21, hp: 600 },
  taxi: { L: 4.4, W: 1.8, H: 1.45, wheel: 1.36, speed: 27, hp: 400 },
  police: { L: 4.4, W: 1.8, H: 1.45, wheel: 1.36, speed: 31, hp: 450 },
  sport: { L: 4.3, W: 1.9, H: 1.18, wheel: 1.32, speed: 36, hp: 340 },
};

function bx(x0, y0, z0, x1, y1, z1) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
}

// Bake the GP bike once. Both parked and moving vehicles use the same local axes.
function motorcycleParts() {
  const bike = createSuperbikeMesh({}, { quality:'low', showroomClean:true });
  const { chassis, wheels } = bike.userData;
  bike.updateMatrixWorld(true);
  const paint = chassis.children[0].material;
  const wheelPaint = wheels[0].userData.spinGroup.children[1].material;
  const parts = [];
  for(const root of [chassis,...wheels]) {
    const wheel = root === chassis ? null : root.position.clone();
    root.traverseVisible(o => {
      if(!o.isMesh || o.material.opacity < .4) return;
      const lit = o.material.isMeshBasicMaterial;
      const color = paint === o.material ? null
        : (wheel && (wheelPaint === o.material || o.material.color.getHex() === wheelPaint.color.getHex()))
          ? 0x997545 : o.material.color.getHex();
      const spin = wheel && o.parent === root.userData.spinGroup;
      parts.push([o.geometry.clone().applyMatrix4(o.matrixWorld),color,DET.flat,lit?22:0,spin ? wheel : null]);
    });
  }
  return parts;
}

// each part: [geometry, colour (null = paint), pattern, emissive 0-50]
const cache = new Map();
function carParts(type) {
  if (cache.has(type)) return cache.get(type);
  if(type === 'bike') {
    const bike = motorcycleParts();
    cache.set(type,bike);
    return bike;
  }
  const t = CAR_TYPES[type] || CAR_TYPES.sedan;
  const hl = t.L / 2;
  const w = t.W;
  const parts = [];
  const style = ['taxi', 'police'].includes(type) ? 'sedan' : (CAR_TYPES[type] ? type : 'sedan');
  const cabinSpecs = {
    sedan: { belt: 0.92, back: -1.1, front: 0.25 },
    hatch: { belt: 0.92, back: -1.32, front: -0.1 },
    suv: { belt: 1.08, back: -1.68, front: 0 },
    sport: { belt: 0.78, back: -0.72, front: -0.16 },
    van: { belt: 1.15 },
  };
  const { belt, back, front } = cabinSpecs[style];
  parts.push([visualGeometry(style + 'Body'), null, DET.flat, 0]);
  const glass = 0x22384a;
  const trim = (a,b,r,color) => {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b);
    const dir = to.clone().sub(from);
    const geo = new THREE.CylinderGeometry(r,r,dir.length(),8);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize()));
    geo.translate(...from.lerp(to,.5).toArray());
    parts.push([geo,color,DET.flat,0]);
  };
  if (style !== 'van') {
    parts.push([visualGeometry(style + 'Cabin'), glass, DET.flat, 0]);
    const roof = visualGeometry('receiver');
    roof.scale(w * 0.52, 0.052, front - back + 0.12);
    roof.translate(0, t.H + 0.005, -(back + front) / 2);
    parts.push([roof, null, DET.flat, 0]);
    for (const side of [-1, 1]) {
      const [nose,tail] = {sedan:[-1.02,1.62],suv:[-.92,2.05],sport:[-.7,1.44],hatch:[-.7,1.73]}[style];
      const sill = side*w*.43, crown=side*w*.313;
      for(const [low,high] of [[nose,-front],[tail,-back],[(nose+tail)*.5,-(front+back)*.5]]) {
        trim([sill,belt+.012,low],[crown,t.H-.024,high],.045,null);
      }
      trim([sill,belt+.016,nose],[sill,belt+.016,tail],.024,0x939caa);
      trim([crown,t.H-.022,-front],[crown,t.H-.022,-back],.047,null);
      if(style==='suv') trim([side*.49,t.H+.086,-.14],[side*.49,t.H+.086,1.79],.041,0x343a42);
      trim([side*.33,belt+.009,nose+.04],[side*.19,belt-.074,-hl+.426],.021,null);
    }
  } else {
    // Van uses painted integrated roof and shaped dark glazing panels.
    const windshield = visualGeometry('receiver');
    windshield.scale(w * 0.76, 0.052, 0.80);
    windshield.rotateX(-Math.PI * 0.30);
    windshield.translate(0, 1.76, -(hl - 1.12));
    parts.push([windshield, glass, DET.flat, 0]);
    for (const side of [-1, 1]) {
      const window = visualGeometry('receiver');
      window.scale(0.045, 0.60, 0.80);
      window.translate(side * (w * 0.465), 1.66, -(hl - 1.92));
      parts.push([window, glass, DET.flat, 0]);
    }
  }
  if(style==='sport') {
    for(const x of [-.54,.54]) trim([x,.631,hl-.21],[x,.926,hl-.14],.032,0x1e2329);
    parts.push([bevel(1.73,.064,.209).translate(0,.935,hl-.14),0x21242a,0,0]);
  }
  // Front fascia, contrasting air intake and ribbed trim, sized by chassis type.
  const grilleY = type === 'sport' ? 0.52 : 0.67;
  const grilleWidth = w * 0.23;
  parts.push([bx(-grilleWidth, grilleY - 0.10, -hl - 0.064, grilleWidth, grilleY + 0.07, -hl + 0.02), 0x171c23, DET.flat, 0]);
  for (let i = 0; i < 3; i++) {
    const y = grilleY - 0.07 + 0.05 * i;
    parts.push([bx(-grilleWidth + 0.04, y, -hl - 0.078, grilleWidth - 0.04, y + 0.013, -hl - 0.041), 0x65727c, DET.flat, 0]);
  }
  parts.push([bx(-0.25, 0.45, -hl - 0.076, 0.25, 0.55, -hl - 0.049), 0xe9ebea, DET.flat, 0]);
  // bumpers, sills, grille, plate
  const dark = 0x16181c;
  parts.push([bx(-w / 2 + 0.04, 0.24, -hl - 0.05, w / 2 - 0.04, 0.44, -hl + 0.18), dark, DET.flat, 0]);
  parts.push([bx(-w / 2 + 0.04, 0.24, hl - 0.18, w / 2 - 0.04, 0.44, hl + 0.05), dark, DET.flat, 0]);
  parts.push([bx(-0.26, 0.45, hl - 0.02, 0.26, 0.57, hl + 0.045), 0xf5f5f4, DET.flat, 0]);
  for (const s of [-1, 1]) {
    const lx = s * (w / 2 - 0.3);
    const ly = type === 'sport' ? 0.47 : 0.6;
    const lamp = (y,z,width,h,d,color,emission) => {
      const geo = bevel(width,h,d).rotateY(-s*Math.sign(z)*.21).translate(lx,y,z);
      parts.push([geo,color,DET.flat,emission]);
    };
    lamp(ly+.052,-hl+.045,.474,.154,.203,dark,0);
    lamp(ly+.081,-hl-.053,.393,.045,.052,0xc3ebff,41);
    lamp(ly+.013,-hl-.042,.265,.022,.059,0xfef5de,23);
    lamp(ly+.117,hl-.024,.47,.163,.154,0x4a1018,0);
    lamp(ly+.149,hl+.05,.423,.047,.046,0xff293a,30);
    lamp(ly+.07,hl+.041,.31,.033,.059,0xff8747,14);
    trim([lx,.302,hl-.04],[lx,.302,hl+.116],.061,0x9ea5ae);
    trim([lx,.302,hl+.111],[lx,.302,hl+.12],.049,0x151617);
    trim([s*w*.393,belt-.055,-(hl-1.6)],[s*(w*.5+.047),belt+.065,-(hl-1.48)],.038,dark);
    parts.push([bx(s * (w / 2 + 0.07) - 0.09, belt, -(hl - 1.42), s * (w / 2 + 0.07) + 0.09, belt + 0.13, -(hl - 1.55)), dark, DET.flat, 0]);
    const sx = s * w / 2;
    // Recessed rocker panels and door handles have their own geometry.
    parts.push([bx(sx - 0.023, 0.42, -t.wheel + 0.45, sx + 0.023, 0.49, t.wheel - 0.45), dark, DET.flat, 0]);
    for (const zz of [-0.38, 0.54]) {
      parts.push([bx(sx - 0.018, belt - 0.16, zz - 0.12, sx + 0.018, belt - 0.115, zz + 0.10), 0x9ca3af, DET.flat, 0]);
    }
    for (const wz of [-t.wheel, t.wheel]) {
      const lip = new THREE.TorusGeometry(.386,.046,6,24,Math.PI).rotateY(Math.PI/2);
      // The sport coupe's low bonnet dips below the crown of the front wheel.
      if(style==='sport') {
        const flare=new THREE.CylinderGeometry(.404,.404,.365,24,1,true,0,Math.PI).rotateZ(Math.PI/2);
        flare.translate(s*(w/2-.224),.34,wz);
        parts.push([flare,null,0,0]);
      }
      lip.translate(s*(w/2-.022),.34,wz);
      parts.push([lip,style==='suv'?dark:null,0,0]);
      const first = parts.length;
      const center = new THREE.Vector3(s*(w/2-.12),.34,wz);
      const tire = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 28);
      tire.rotateZ(Math.PI / 2);
      tire.translate(s * (w / 2 - 0.12), 0.34, wz);
      parts.push([tire, 0x14161a, DET.flat, 0]);
      const hub = new THREE.CylinderGeometry(0.205, 0.205, 0.012, 24);
      hub.rotateZ(Math.PI / 2);
      hub.translate(s * (w / 2 + 0.002), 0.34, wz);
      parts.push([hub, 0x30363c, DET.flat, 0]);
      const rim = visualGeometry('rim');
      rim.rotateZ(-s * Math.PI / 2);
      rim.translate(s * (w / 2 + 0.025), 0.34, wz);
      parts.push([rim, 0xbec5ce, DET.flat, 0]);
      for(let i=first;i<parts.length;i++) parts[i][4]=center;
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
const welded = new Map(); // shared corners: a third of the vertices
const FAR = {}; // plain shapes seen from far away
function farCar(type) {
  if (FAR[type]) return FAR[type];
  const t = CAR_TYPES[type];
  const w = t.W / 2;
  const l = t.L / 2;
  const bike = type === 'bike';
  const van = type === 'van';
  const out = bike ? [[bx(-0.16, 0.5, -0.9, 0.16, 1.05, 0.8), null], [bx(-0.08, 0, -1.4, 0.08, 0.62, 1.4), 0x15171a]] : [
    [bx(-w, 0.34, -l, w, 0.92, l), null], [bx(-w * 0.98, 0, -l * 0.78, w * 0.98, 0.5, l * 0.78), 0x15171a],
    [bx(-w * 0.9, 0.92, -l * (van ? 0.8 : 0.36), w * 0.9, t.H - 0.12, l * (van ? 0.96 : 0.6)), van ? null : 0x1d2833], [bx(-w * 0.84, t.H - 0.12, -l * (van ? 0.7 : 0.26), w * 0.84, t.H, l * (van ? 0.92 : 0.5)), null]];
  return (FAR[type] = out);
}
export function batchCar(batch, type, paint, x, y, z, yaw, layer = 'car') {
  _m.makeTranslation(x, y, z).multiply(_r.makeRotationY(yaw));
  if (!welded.has(type)) {
    welded.set(type, carParts(type).map(([g, hex, det, emi]) => {
      const c = new THREE.BufferGeometry();
      c.setAttribute('position', g.attributes.position);
      c.setAttribute('normal', g.attributes.normal);
      if (g.index) c.setIndex(g.index);
      return [mergeVertices(c, 1e-3), hex, det, emi];
    }));
  }
  const at = [x, z];
  for (const [g, hex, det, emi] of welded.get(type)) {
    const c = g.clone();
    c.applyMatrix4(_m);
    batch.geo(layer, c, hex === null ? paint : hex, det, emi, 0, at);
  }
  for (const [g, hex] of farCar(type)) {
    const c = g.clone();
    c.applyMatrix4(_m);
    batch.geo('carfar', c, hex === null ? paint : hex, 0, 0, 0, at);
  }
}

const meshGeo = new Map();
let carMat = null;
export function buildCarMesh(type, paint) {
  const parts = carParts(type);
  const pivots = [...new Set(parts.map(p=>p[4]).filter(Boolean))];
  const body = vehicleMesh(type,paint,parts,null);
  for (const center of pivots) {
    const wheel = vehicleMesh(type,paint,parts,center);
    wheel.rotation.order = 'YXZ';
    wheel.position.copy(center);
    wheel.userData.radius = center.y;
    body.add(wheel);
  }
  return body;
}

function vehicleMesh(type, paint, parts, pivot) {
  const key = type + '|' + (pivot ? pivot.toArray().join(',') : paint);
  if (!meshGeo.has(key)) {
    const pos = [];
    const nor = [];
    const col = [];
    const det = [];
    for (const [g0, hex, d, emi, center] of parts) {
      if ((center || null) !== pivot) continue;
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
    if(pivot) g.translate(-pivot.x,-pivot.y,-pivot.z);
    meshGeo.set(key, g);
  }
  if (!carMat) carMat = makeBatchMaterial({ detail: false, finish: true });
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
