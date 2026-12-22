import { bevel } from './sculpt.js';
// ============================================================================
// CALVANICO ROYALE — 3D models: weapons, pickaxes, flying school bus, chests,
// ammo boxes, loot visuals with rarity beams, glider, storm wall, and
// animatronic LOD templates (rig-baked near model + fully merged far model).
// ============================================================================
import * as THREE from 'three';
import { barrelCollar } from './visual_meshes.js';
import { RARITIES, ROYALE_WEAPONS, ROYALE_CONSUMABLES, AMMO_TYPES, getPickaxe } from './royale_data.js';
import { buildCalvanicoEntity, buildBlenderGuard } from './models.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeBatchMaterial } from './royale_batch.js';

const matCache = new Map();
function M(hex, rough = 0.6, metal = 0.2, emissive = 0) {
  const k = `${hex}|${rough}|${metal}|${emissive}`;
  let m = matCache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: hex,
      roughness: rough,
      metalness: metal,
      emissive: emissive ? new THREE.Color(hex) : new THREE.Color(0),
      emissiveIntensity: emissive,
    });
    matCache.set(k, m);
  }
  return m;
}

function box(g, w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(Math.min(w,h,d) >= 0.023 ? bevel(w,h,d) : new THREE.BoxGeometry(w,h,d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  g.add(m);
  return m;
}
function cyl(g, rt, rb, h, mat, x = 0, y = 0, z = 0, axis = 'z', seg = 18) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  if (axis === 'z') m.rotation.x = Math.PI / 2;
  else if (axis === 'x') m.rotation.z = Math.PI / 2;
  m.position.set(x, y, z);
  m.castShadow = true;
  g.add(m);
  return m;
}

// Collapse a group of plain-coloured meshes into ONE vertex-coloured mesh (one draw call).
// Textured parts are kept as separate meshes. Shared Lambert material, cached geometry.
let _flatMat = null;
function flatMat() {
  if (!_flatMat) _flatMat = makeBatchMaterial({ detail: false });
  return _flatMat;
}
function collectColored(root, meshes, inv) {
  const pos = [];
  const nor = [];
  const col = [];
  const det = [];
  const m4 = new THREE.Matrix4();
  const n3 = new THREE.Matrix3();
  const v = new THREE.Vector3();
  for (const o of meshes) {
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    const p = g.attributes.position;
    const n = g.attributes.normal;
    m4.multiplyMatrices(inv, o.matrixWorld);
    n3.getNormalMatrix(m4);
    const c = o.material.color || new THREE.Color(1, 1, 1);
    const e = o.material.emissive;
    const ei = e && e.r + e.g + e.b > 0 ? Math.min(3, o.material.emissiveIntensity || 0) : 0;
    const flip = m4.determinant() < 0;
    for (let k = 0; k < p.count; k++) {
      const i = flip ? k - (k % 3) + [0, 2, 1][k % 3] : k;
      v.fromBufferAttribute(p, i).applyMatrix4(m4);
      pos.push(v.x, v.y, v.z);
      if (n) v.fromBufferAttribute(n, i).applyMatrix3(n3).normalize();
      else v.set(0, 1, 0);
      nor.push(v.x, v.y, v.z);
      if (ei) col.push(Math.max(c.r, e.r * 0.8), Math.max(c.g, e.g * 0.8), Math.max(c.b, e.b * 0.8));
      else col.push(c.r, c.g, c.b);
      det.push(0, ei * 40, 0, 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aDet', new THREE.Float32BufferAttribute(det, 4));
  g.setAttribute('aUv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeBoundingSphere();
  return g;
}
const plain = (o) => o.isMesh && !Array.isArray(o.material) && !o.material.transparent && !o.material.map && !o.isInstancedMesh && !o.isSkinnedMesh;
export function mergeColored(group, castShadow = true) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const list = [];
  group.traverse((o) => {
    if (plain(o)) list.push(o);
  });
  if (!list.length) return group;
  const out = new THREE.Mesh(collectColored(group, list, inv), flatMat());
  out.castShadow = castShadow;
  out.userData.shared = true;
  return out;
}
const mergedCache = new Map();
function cached(key, make) {
  let g = mergedCache.get(key);
  if (!g) {
    g = mergeColored(make());
    mergedCache.set(key, g);
  }
  return g.clone();
}

export function rarityHex(r) {
  return parseInt((RARITIES[r] || RARITIES[0]).color.slice(1), 16);
}

// Fillet in model space so long stocks retain their corner radius.
function housing(g, w, h, d, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(bevel(w,h,d,Math.min(w,h,d)*0.28), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  g.add(mesh);
  return mesh;
}
function triggerGuard(g, y, z, material) {
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.037, 0.006, 5, 12), material);
  guard.rotation.y = Math.PI / 2;
  guard.scale.set(1.13, 0.82, 1);
  guard.position.set(0, y, z);
  g.add(guard);
  return guard;
}

// Weapon model: barrel points to -Z (forward), grip at origin. ~real-world scale in metres.
export function buildWeaponMesh(weaponId, rarity = 0) {
  return cached(`w|${weaponId}|${rarity}`, () => rawWeaponMesh(weaponId, rarity));
}
function rawWeaponMesh(weaponId, rarity = 0) {
  const g = new THREE.Group();
  const dark = M(0x1f2328, 0.45, 0.6);
  const metal = M(0x4b5563, 0.35, 0.8);
  const accent = M(rarityHex(rarity), 0.4, 0.4, 0.25);
  const wood = M(0x7c4a21, 0.7, 0.05);
  switch (weaponId) {
    case 'ar':
      housing(g, 0.07, 0.11, 0.5, dark, 0, 0.05, -0.12);
      cyl(g, 0.018, 0.018, 0.36, metal, 0, 0.07, -0.55);
      housing(g, 0.05, 0.13, 0.06, dark, 0, -0.06, -0.02);
      housing(g, 0.045, 0.16, 0.07, accent, 0, -0.06, -0.2).rotation.x = 0.25;
      housing(g, 0.06, 0.09, 0.24, dark, 0, 0.04, 0.24);
      housing(g, 0.035, 0.05, 0.16, accent, 0, 0.14, -0.1);
      housing(g, 0.088, 0.092, 0.29, metal, 0, 0.065, -0.37);
      housing(g, 0.056, 0.08, 0.16, dark, 0, 0.05, 0.30);
      triggerGuard(g, -0.027, -0.075, metal);
      for (const side of [-1, 1]) {
        for (let i=0;i<5;i++) box(g, .004, .022, .025, dark, side*.046, .075, -.46+i*.041);
      }
      break;
    case 'smg':
      housing(g, 0.07, 0.1, 0.36, dark, 0, 0.04, -0.1);
      cyl(g, 0.016, 0.016, 0.16, metal, 0, 0.06, -0.36);
      housing(g, 0.045, 0.2, 0.05, accent, 0, -0.1, -0.12);
      housing(g, 0.05, 0.12, 0.05, dark, 0, -0.06, 0.03);
      housing(g, 0.03, 0.04, 0.18, metal, 0, 0.04, 0.18);
      housing(g, 0.09, 0.069, 0.18, metal, 0, 0.055, -.21);
      housing(g, 0.043, 0.038, 0.09, dark, 0, .13, -0.02);
      triggerGuard(g, -0.028, -.055, metal);
      break;
    case 'pump':
    case 'tactical':
      housing(g, 0.07, 0.1, 0.4, dark, 0, 0.05, -0.1);
      cyl(g, 0.026, 0.026, 0.46, metal, 0, 0.08, -0.48);
      cyl(g, 0.036, 0.036, 0.2, weaponId === 'pump' ? wood : accent, 0, 0.01, -0.42);
      housing(g, 0.06, 0.12, 0.3, weaponId === 'pump' ? wood : dark, 0, 0.0, 0.25).rotation.x = -0.12;
      housing(g, 0.05, 0.12, 0.05, dark, 0, -0.06, 0.02);
      housing(g, 0.02, 0.03, 0.4, accent, 0.04, 0.08, -0.2);
      triggerGuard(g, -0.035, -.05, metal);
      housing(g, 0.085, 0.11, 0.035, dark, 0, -.012, 0.40);
      break;
    case 'pistol':
      housing(g, 0.05, 0.07, 0.22, dark, 0, 0.06, -0.06);
      housing(g, 0.045, 0.14, 0.06, accent, 0, -0.03, 0.02).rotation.x = 0.2;
      cyl(g, 0.012, 0.012, 0.05, metal, 0, 0.07, -0.19);
      housing(g, 0.055, 0.037, 0.17, metal, 0, 0.089, -.047);
      triggerGuard(g, -.027, -.04, metal);
      for(const side of [-1,1]) for(let i=0;i<4;i++) box(g,.003,.022,.005,dark,side*.029,.09,.015+i*.009);
      break;
    case 'sniper':
      housing(g, 0.07, 0.1, 0.62, dark, 0, 0.04, -0.05);
      cyl(g, 0.02, 0.02, 0.62, metal, 0, 0.07, -0.66);
      cyl(g, 0.035, 0.035, 0.3, dark, 0, 0.17, -0.1);
      cyl(g, 0.04, 0.04, 0.02, accent, 0, 0.17, -0.26);
      housing(g, 0.06, 0.13, 0.28, accent, 0, 0.0, 0.32);
      housing(g, 0.05, 0.12, 0.05, dark, 0, -0.06, 0.04);
      housing(g, 0.094, 0.065, 0.34, metal, 0, 0.035, -.34);
      housing(g, 0.06, 0.035, .12, accent, 0, .12, .005);
      triggerGuard(g, -.027, -.03, metal);
      break;
    case 'rocket':
      cyl(g, 0.085, 0.085, 1.05, M(0x3f6212, 0.6, 0.2), 0, 0.1, -0.2);
      cyl(g, 0.1, 0.1, 0.08, accent, 0, 0.1, -0.74);
      cyl(g, 0.1, 0.1, 0.08, accent, 0, 0.1, 0.33);
      housing(g, 0.05, 0.14, 0.06, dark, 0, -0.04, 0.0);
      housing(g, 0.04, 0.07, 0.12, metal, -0.09, 0.2, -0.2);
      for (const z of [-.54,-.31,.06,.24]) cyl(g,.092,.092,.028,dark,0,.1,z);
      housing(g,.14,.065,.30,dark,0,.197,-.18);
      housing(g,.034,.14,.05,metal,0,-.045,.16);
      break;
    default:
      housing(g, 0.06, 0.1, 0.3, dark);
  }
  const brass = M(0xd59841, .32, .64);
  const lens = M(0x5eceed, .2, .5, .42);
  if (weaponId === 'sniper') {
    for (const z of [-.185, -.01]) {
      housing(g,.055,.052,.034,metal,0,.112,z);
      cyl(g,.041,.041,.025,metal,0,.17,z);
    }
    cyl(g,.049,.034,.064,metal,0,.17,.066);
    cyl(g,.041,.041,.009,lens,0,.17,.1);
    cyl(g,.04,.05,.06,dark,0,.17,-.293);
    cyl(g,.046,.046,.006,lens,0,.17,-.325);
    cyl(g,.024,.021,.036,metal,0,.215,-.112,'y');
    housing(g,.065,.044,.18,dark,0,.067,.335);
    housing(g,.072,.15,.033,metal,0,0,.46);
    housing(g,.058,.094,.1,metal,0,-.045,-.14).rotation.x=.12;
    for (const sign of [-1,1]) {
      const leg = cyl(g,.009,.012,.27,dark,sign*.044,.006,-.572,'y');
      leg.rotation.x=1.36;
    }
    cyl(g,.019,.019,.105,dark,0,.033,-.459,'x');
  } else if (weaponId === 'ar' || weaponId === 'smg') {
    const ar = weaponId === 'ar';
    const z = ar ? -.105 : -.02;
    housing(g,.066,.029,.127,dark,0,.107,z);
    housing(g,.064,.066,.028,metal,0,.148,z);
    housing(g,.048,.045,.032,lens,0,.15,z);
    housing(g,.068,.142,.037,metal,0,.024,ar ? .374:.269);
    if (!ar) housing(g,.052,.045,.16,dark,0,.002,.172).rotation.x=.21;
    for (let i=0;i<3;i++) {
      cyl(g,.024,.024,.016,dark,0,ar ? .07:.06,(ar?-.696:-.42)+i*.037);
    }
  } else if (weaponId === 'pump' || weaponId === 'tactical') {
    cyl(g,.018,.019,.37,dark,0,.015,-.469);
    cyl(g,.02,.02,.028,brass,0,.015,-.656);
    for(let i=0;i<4;i++) {
      const z=-.21+i*.047;
      cyl(g,.017,.017,.072,M(0xa03721),-.047,.049,z,'y');
      cyl(g,.018,.018,.016,brass,-.047,.089,z,'y');
    }
    housing(g,.014,.025,.02,accent,0,.113,-.665);
  } else if (weaponId === 'rocket') {
    cyl(g,.135,.087,.113,dark,0,.1,.414);
    cyl(g,.118,.118,.012,metal,0,.1,.472);
    cyl(g,.1,.1,.014,M(0x090b0f),0,.1,.477);
    for(let i=0;i<8;i++) cyl(g,.087,.087,.009,metal,0,.1,-.507+i*.022);
    housing(g,.082,.038,.12,dark,0,.24,-.14);
    cyl(g,.032,.032,.105,metal,0,.271,-.14);
    cyl(g,.026,.026,.008,lens,0,.271,-.086);
  } else if (weaponId === 'pistol') {
    housing(g,.052,.022,.071,dark,0,-.095,.008);
    for (const z of [-.14,.026]) housing(g,.018,.016,.024,accent,0,.114,z);
  }
  if (weaponId !== 'rocket') {
    const x = weaponId === 'pistol' ? .027 : .036;
    for (const side of [-1,1]) {
      housing(g,.006,.02,.073,metal,x*side,.064,-.074);
      for(const z of [-.1,.032]) cyl(g,.007,.007,.008,brass,x*side,.038,z,'x',10);
    }
  }
  const muzzle = { ar: [0.07, -0.735, 0.022], smg: [0.06, -0.445, 0.020],
    pump: [0.08, -0.715, 0.028], tactical: [0.08, -0.715, 0.028],
    pistol: [0.07, -0.22, 0.015], sniper: [0.07, -0.975, 0.023], rocket: [0.1, -0.775, 0.09] }[weaponId];
  if (muzzle) g.add(barrelCollar(0, muzzle[0], muzzle[1], muzzle[2], metal));
  if (weaponId === 'ar' || weaponId === 'smg') {
    const start = weaponId === 'ar' ? -0.32 : -0.22;
    for (let i = 0; i < 6; i++) housing(g, 0.062, 0.012, 0.018, metal, 0, 0.115, start + i * 0.036);
  } else if (weaponId === 'pump' || weaponId === 'tactical') {
    for (let i = 0; i < 5; i++) cyl(g, 0.037, 0.037, 0.012, dark, 0, 0.01, -0.50 + i * 0.035);
  }
  return g;
}

// Pickaxe: handle along +Y from the grip at origin, head on top
export function buildPickaxeMesh(pickId) {
  return cached(`p|${pickId}`, () => rawPickaxeMesh(pickId));
}
function rawPickaxeMesh(pickId) {
  const p = getPickaxe(pickId);
  const g = new THREE.Group();
  const head = M(parseInt(p.head.slice(1), 16), 0.35, 0.6, p.glow ? 0.6 : 0);
  const handle = M(parseInt(p.handle.slice(1), 16), 0.7, 0.1);
  const acc = M(parseInt(p.accent.slice(1), 16), 0.4, 0.4, p.glow ? 0.4 : 0.05);
  const H = 0.95;
  switch (p.shape) {
    case 'ladle': {
      cyl(g, 0.02, 0.022, H, handle, 0, H / 2, 0, 'y');
      const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), head);
      bowl.position.set(0, H + 0.08, 0.1);
      bowl.rotation.x = -0.9;
      g.add(bowl);
      box(g, 0.05, 0.12, 0.05, acc, 0, 0.12, 0);
      break;
    }
    case 'wrench': {
      box(g, 0.06, H, 0.03, handle, 0, H / 2, 0);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.04, 8, 16, Math.PI * 1.5), head);
      ring.position.set(0, H + 0.1, 0);
      ring.rotation.z = Math.PI * 0.75;
      g.add(ring);
      box(g, 0.08, 0.2, 0.04, acc, 0, 0.2, 0);
      break;
    }
    case 'ruler': {
      box(g, 0.08, H + 0.25, 0.015, head, 0, (H + 0.25) / 2, 0);
      for (let i = 0; i < 12; i++) box(g, i % 2 ? 0.03 : 0.05, 0.006, 0.017, acc, 0.02, 0.1 + i * 0.09, 0);
      break;
    }
    case 'guitar': {
      cyl(g, 0.025, 0.025, H * 0.7, handle, 0, H * 0.35, 0, 'y');
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.06, 18), head);
      body.rotation.x = Math.PI / 2;
      body.position.set(0, H * 0.82, 0);
      g.add(body);
      const body2 = body.clone();
      body2.scale.set(0.75, 1, 0.75);
      body2.position.y = H * 1.02;
      g.add(body2);
      box(g, 0.08, 0.03, 0.07, acc, 0, H * 0.82, 0.03);
      break;
    }
    case 'broom': {
      cyl(g, 0.02, 0.02, H + 0.1, handle, 0, (H + 0.1) / 2, 0, 'y');
      cyl(g, 0.05, 0.16, 0.32, head, 0, H + 0.24, 0, 'y');
      cyl(g, 0.055, 0.055, 0.04, acc, 0, H + 0.08, 0, 'y');
      break;
    }
    case 'axe': {
      cyl(g, 0.022, 0.024, H, handle, 0, H / 2, 0, 'y');
      const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.025, 16, 1, false, 0, Math.PI), head);
      blade.rotation.z = Math.PI / 2;
      blade.rotation.y = Math.PI / 2;
      blade.position.set(0.04, H - 0.06, 0);
      g.add(blade);
      box(g, 0.05, 0.05, 0.05, acc, 0, H, 0);
      break;
    }
    case 'scepter': {
      cyl(g, 0.022, 0.026, H, handle, 0, H / 2, 0, 'y');
      const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 1), acc);
      orb.position.y = H + 0.12;
      g.add(orb);
      for (let i = 0; i < 4; i++) {
        const prong = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.2, 6), head);
        const a = (i / 4) * Math.PI * 2;
        prong.position.set(Math.cos(a) * 0.09, H + 0.1, Math.sin(a) * 0.09);
        prong.rotation.z = -Math.cos(a) * 0.5;
        prong.rotation.x = Math.sin(a) * 0.5;
        g.add(prong);
      }
      cyl(g, 0.045, 0.045, 0.06, head, 0, H - 0.02, 0, 'y');
      break;
    }
    default: {
      cyl(g, 0.022, 0.026, H, handle, 0, H / 2, 0, 'y');
      const curve = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.028, 8, 18, Math.PI * 0.8), head);
      curve.position.set(0, H - 0.2, 0);
      curve.rotation.z = Math.PI * 0.1;
      g.add(curve);
      box(g, 0.06, 0.08, 0.06, acc, 0, H, 0);
    }
  }
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  return g;
}

export function buildConsumableMesh(itemId) {
  return cached(`c|${itemId}`, () => rawConsumableMesh(itemId));
}
function rawConsumableMesh(itemId) {
  const g = new THREE.Group();
  const c = ROYALE_CONSUMABLES[itemId];
  switch (itemId) {
    case 'bandage':
      cyl(g, 0.09, 0.09, 0.12, M(0xf5f5f4, 0.9, 0), 0, 0.08, 0, 'x');
      box(g, 0.05, 0.13, 0.13, M(0xdc2626, 0.6, 0), 0, 0.08, 0);
      break;
    case 'medkit':
      box(g, 0.36, 0.22, 0.24, M(0xf8fafc, 0.5, 0.1), 0, 0.11, 0);
      box(g, 0.08, 0.02, 0.18, M(0xdc2626, 0.5, 0), 0, 0.225, 0);
      box(g, 0.2, 0.02, 0.06, M(0xdc2626, 0.5, 0), 0, 0.225, 0);
      break;
    case 'minishield':
      cyl(g, 0.06, 0.07, 0.16, M(0x38bdf8, 0.15, 0.1, 0.5), 0, 0.1, 0, 'y');
      cyl(g, 0.03, 0.03, 0.05, M(0xe2e8f0, 0.4, 0.6), 0, 0.2, 0, 'y');
      break;
    case 'shield': {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), M(0x2563eb, 0.1, 0.1, 0.6));
      b.position.y = 0.13;
      g.add(b);
      cyl(g, 0.035, 0.045, 0.12, M(0x93c5fd, 0.2, 0.2, 0.3), 0, 0.27, 0, 'y');
      break;
    }
    case 'espresso':
      cyl(g, 0.07, 0.06, 0.1, M(0xf8fafc, 0.3, 0.05), 0, 0.06, 0, 'y');
      cyl(g, 0.062, 0.062, 0.01, M(0x3b1f0e, 0.4, 0), 0, 0.105, 0, 'y');
      g.add(new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.01, 6, 10), M(0xf8fafc, 0.3, 0.05)));
      g.children[g.children.length - 1].position.set(0.08, 0.07, 0);
      break;
    case 'grenade': {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), M(0x3f6212, 0.6, 0.3));
      b.position.y = 0.08;
      g.add(b);
      cyl(g, 0.025, 0.025, 0.05, M(0x9ca3af, 0.3, 0.8), 0, 0.17, 0, 'y');
      break;
    }
    default:
      box(g, 0.2, 0.2, 0.2, M(0xffffff));
  }
  g.userData.rarity = c ? c.rarity : 0;
  return g;
}

export function buildAmmoMesh(ammoType) {
  return cached(`a|${ammoType}`, () => rawAmmoMesh(ammoType));
}
function rawAmmoMesh(ammoType) {
  const g = new THREE.Group();
  const col = parseInt((AMMO_TYPES[ammoType]?.color || '#ffffff').slice(1), 16);
  box(g, 0.32, 0.16, 0.2, M(0x4d5a3a, 0.7, 0.2), 0, 0.08, 0);
  box(g, 0.33, 0.04, 0.21, M(col, 0.5, 0.2, 0.3), 0, 0.12, 0);
  return g;
}

// floating loot pickup with a rarity-coloured light beam + base ring
const beamGeo = (() => {
  const a = new THREE.CylinderGeometry(0.05, 0.22, 2.6, 8, 1, true).toNonIndexed();
  a.translate(0, 1.3, 0);
  const b = new THREE.RingGeometry(0.3, 0.44, 20).toNonIndexed();
  b.rotateX(-Math.PI / 2);
  b.translate(0, 0.04, 0);
  return mergeGeometries([a, b], false);
})();
const beamMats = RARITIES.map((r) =>
  new THREE.MeshBasicMaterial({ color: r.color, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
);

export function buildLootVisual(item) {
  const root = new THREE.Group();
  let inner;
  let rarity = 0;
  if (item.kind === 'weapon') {
    inner = buildWeaponMesh(item.id, item.rarity);
    inner.rotation.y = Math.PI / 2;
    rarity = item.rarity;
  } else if (item.kind === 'item') {
    inner = buildConsumableMesh(item.id);
    rarity = ROYALE_CONSUMABLES[item.id]?.rarity || 0;
  } else {
    inner = buildAmmoMesh(item.id);
  }
  inner.position.y = 0.35;
  root.add(inner);
  root.userData.spin = inner;
  if (item.kind !== 'ammo') {
    const beam = new THREE.Mesh(beamGeo, beamMats[rarity]);
    beam.renderOrder = 3;
    beam.userData.shared = true;
    root.add(beam);
  }
  return root;
}

export function buildChestMesh() {
  if (chestParts) return assembleChest();
  const g = new THREE.Group(), lid = new THREE.Group();
  const wood = [M(0x783c23), M(0x94502c), M(0xac6533)];
  const bronze = M(0x935729), gold = M(0xf0b657,.32,.6,.16), iron = M(0x27323c);
  // A hollow box with individually inset boards, hinges and a velvet lining.
  box(g,.95,.092,.60,iron,0,.05);
  box(g,.87,.02,.51,M(0x54233c),0,.1);
  for (const sign of [-1,1]) {
    for (let j=0;j<3;j++) {
      box(g,.94,.13,.048,wood[j],0,.16+j*.132,sign*.269);
      box(g,.05,.13,.51,wood[2-j],sign*.445,.16+j*.132);
    }
    for (const y of [.083,.459]) {
      box(g,.995,.061,.055,bronze,0,y,sign*.288);
      box(g,.055,.061,.54,bronze,sign*.469,y);
      box(g,.99,.012,.018,gold,0,y+.016,sign*.312);
    }
    for (const x of [-.395,.395]) {
      box(g,.078,.436,.034,iron,x,.268,sign*.307);
      for(const y of [.104,.253,.436]) cyl(g,.017,.019,.018,gold,x,y,sign*.327);
    }
    cyl(g,.034,.034,.135,bronze,sign*.32,.5,-.295,'x');
    box(g,.04,.14,.23,iron,sign*.48,.294);
    box(g,.052,.042,.154,gold,sign*.51,.29);
  }
  // Arched wooden lid. The pivot stays on its rear edge during opening.
  const arch = (x, width, radius, thickness, mat) => {
    const shape = new THREE.Shape();
    shape.absarc(0,0,radius,0,Math.PI,false);
    shape.absarc(0,0,radius-thickness,Math.PI,0,true);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {depth:width,bevelEnabled:false,curveSegments:12});
    geo.rotateY(Math.PI/2);
    const m = new THREE.Mesh(geo,mat);
    m.position.set(x-width/2,0,.3);
    lid.add(m);
  };
  arch(0,.92,.294,.033,wood[1]);
  for(const sign of [-1,1]) {
    arch(sign*.45,.04,.295,.294,wood[0]);
    arch(sign*.394,.079,.308,.027,iron);
    arch(sign*.394,.018,.314,.01,gold);
  }
  for(let i=1;i<8;i++) {
    const a=i*Math.PI/8;
    box(lid,.93,.01,.012,wood[0],0,.292*Math.sin(a),.3+.292*Math.cos(a));
  }
  arch(0,.09,.306,.02,bronze);
  box(g,.19,.18,.05,iron,0,.394,.326).rotation.z=Math.PI/4;
  box(g,.142,.142,.056,gold,0,.394,.331).rotation.z=Math.PI/4;
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(.081),M(0x31cef4,.22,.35,.68));
  gem.position.set(0,.397,.368);
  g.add(gem);
  chestParts = { body: mergeColored(g), lid: mergeColored(lid) };
  return assembleChest();
}
let chestParts = null;
let glowMat = null;
function assembleChest() {
  const g = new THREE.Group();
  g.add(chestParts.body.clone());
  const lid = chestParts.lid.clone();
  lid.position.set(0, 0.5, -0.3);
  g.add(lid);
  // no dynamic light: a light entering the view recompiles every shader in the scene (visible hitch)
  if (!glowMat) {
    const data = new Uint8Array(64*64*4);
    for(let y=0;y<64;y++) for(let x=0;x<64;x++) {
      const falloff = Math.max(0,1-Math.hypot(x-31.5,y-31.5)/32);
      data.set([255,255,255,Math.round(165*falloff**2)],(y*64+x)*4);
    }
    const map = new THREE.DataTexture(data,64,64);
    map.magFilter = THREE.LinearFilter;
    map.needsUpdate = true;
    glowMat = new THREE.SpriteMaterial({map,color:0xffae39,depthWrite:false,blending:THREE.AdditiveBlending});
  }
  const glow = new THREE.Sprite(glowMat);
  glow.position.y = .76;
  glow.scale.set(1.94,1.56,1);
  glow.userData.shared = true;
  g.add(glow);
  g.userData.lid = lid;
  g.userData.glow = glow;
  return g;
}

let ammoBoxMesh = null;
export function buildAmmoBoxMesh() {
  if (ammoBoxMesh) return ammoBoxMesh.clone();
  const g = new THREE.Group();
  box(g, 0.8, 0.45, 0.5, M(0x4d5a3a, 0.7, 0.2), 0, 0.22, 0);
  box(g, 0.82, 0.06, 0.52, M(0x22c55e, 0.5, 0.2, 0.3), 0, 0.42, 0);
  const steel = M(0x252f35), clasp = M(0xc9bb8f);
  for(const sign of [-1,1]) {
    for (const x of [-.31,-.23,.23,.31]) box(g,.024,.29,.02,steel,x,.205,sign*.25);
    box(g,.092,.148,.027,clasp,sign*.265,.372,.262);
    box(g,.059,.065,.027,steel,sign*.265,.373,.276);
    box(g,.03,.067,.056,steel,sign*.115,.474);
  }
  box(g,.25,.034,.06,steel,0,.509);
  for (const x of [-.065,0,.065]) box(g,.036,.137,.018,clasp,x,.24,.253).rotation.z=-.24;
  return (ammoBoxMesh = mergeColored(g)).clone();
}

// Flying school bus with four drone rotors
export function buildRoyaleBus() {
  const g = new THREE.Group();
  const yellow = M(0xf5b700, 0.45, 0.2);
  const black = M(0x111827, 0.5, 0.3);
  const glass = M(0x7dd3fc, 0.1, 0.4, 0.15);
  box(g, 2.7, 2.6, 10, yellow, 0, 0, 0);
  box(g, 2.6, 1.6, 2.2, yellow, 0, -0.5, -5.9);
  box(g, 2.72, 0.2, 10.1, black, 0, -0.4, 0);
  for (let i = 0; i < 6; i++) {
    box(g, 0.05, 0.8, 1.1, glass, 1.36, 0.55, -3.8 + i * 1.45);
    box(g, 0.05, 0.8, 1.1, glass, -1.36, 0.55, -3.8 + i * 1.45);
  }
  box(g, 2.3, 0.8, 0.05, glass, 0, 0.2, -7.0);
  for (const [x, z] of [[1.4, -6], [-1.4, -6], [1.4, 3.6], [-1.4, 3.6]]) cyl(g, 0.55, 0.55, 0.4, black, x, -1.3, z, 'x', 14);
  const rotors = [];
  for (const [x, z] of [[2.4, -3.2], [-2.4, -3.2], [2.4, 3.2], [-2.4, 3.2]]) {
    box(g, Math.abs(x) - 1.2, 0.15, 0.25, black, x / 2 + Math.sign(x) * 0.6, 1.5, z);
    cyl(g, 0.12, 0.12, 0.7, black, x, 1.85, z, 'y', 8);
    const rotor = new THREE.Group();
    rotor.position.set(x, 2.25, z);
    box(rotor, 3.2, 0.05, 0.28, M(0x374151, 0.4, 0.6));
    box(rotor, 0.28, 0.05, 3.2, M(0x374151, 0.4, 0.6));
    g.add(rotor);
    rotors.push(rotor);
  }
  // Calvanico banner
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#f5c518';
  ctx.font = 'bold 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SCUOLABUS CALVANICO', 256, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  for (const sx of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.4), new THREE.MeshBasicMaterial({ map: tex }));
    p.position.set(sx * 1.37, -0.65, 0);
    p.rotation.y = sx * Math.PI / 2;
    g.add(p);
  }
  // one mesh for the body, one per rotor
  g.updateMatrixWorld(true);
  const out = new THREE.Group();
  const rot = rotors.map((r) => {
    g.remove(r);
    const m = mergeColored(r, false);
    m.position.copy(r.position);
    out.add(m);
    return m;
  });
  const banners = g.children.filter((o) => o.isMesh && o.material.map);
  for (const b of banners) g.remove(b);
  out.add(mergeColored(g, false), ...banners);
  out.userData.rotors = rot;
  return out;
}

const gliderCache = new Map();
export function buildGlider(colorHex = 0xef4444) {
  if (!gliderCache.has(colorHex)) gliderCache.set(colorHex, makeGlider(colorHex));
  return gliderCache.get(colorHex).clone(true);
}

function makeGlider(colorHex) {
  const g = new THREE.Group();
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(2.1, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.32),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.7, side: THREE.DoubleSide })
  );
  canopy.scale.set(1.3, 0.55, 0.85);
  canopy.position.y = 2.6;
  g.add(canopy);
  const stripe = new THREE.Mesh(
    new THREE.SphereGeometry(2.12, 18, 4, 0, Math.PI * 2, Math.PI * 0.2, Math.PI * 0.06),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, side: THREE.DoubleSide })
  );
  stripe.scale.copy(canopy.scale);
  stripe.position.copy(canopy.position);
  g.add(stripe);
  const lineMat = new THREE.LineBasicMaterial({ color: 0x222222 });
  const pts = [];
  for (const [x, z] of [[-2.2, -1.1], [2.2, -1.1], [-2.2, 1.1], [2.2, 1.1]]) {
    pts.push(new THREE.Vector3(x * 1.1, 2.55, z), new THREE.Vector3(0, 1.4, 0));
  }
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
  return g;
}

// Translucent animated storm wall (scaled each frame to the current radius)
export function buildStormWall() {
  const geo = new THREE.CylinderGeometry(1, 1, 600, 96, 1, true);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(0x9b30ff) } },
    vertexShader:
      'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader:
      'uniform float uTime; uniform vec3 uColor; varying vec2 vUv; varying vec3 vW;\n' +
      'float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }\n' +
      'float n(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }\n' +
      'void main(){\n' +
      '  vec2 p = vec2(vUv.x*80.0, vUv.y*40.0 - uTime*0.6);\n' +
      '  float s = n(p)*0.6 + n(p*2.3+uTime*0.2)*0.4;\n' +
      '  float d = length(vW.xz - cameraPosition.xz);\n' +
      '  float near = 1.0 - smoothstep(30.0, 420.0, d);\n' +
      '  float a = (0.10 + s*0.16) + near*(0.22 + s*0.26);\n' +
      '  a *= 1.0 - smoothstep(0.42, 0.95, vUv.y);\n' +
      '  a *= smoothstep(0.0, 0.03, vUv.y);\n' +
      '  float boltCol = step(0.994, n(vec2(vUv.x*260.0, floor(uTime*6.0))));\n' +
      '  float bolt = boltCol * step(0.55, n(vec2(vUv.x*260.0, vUv.y*30.0 + uTime*9.0))) * near;\n' +
      '  vec3 c = mix(uColor, vec3(0.95,0.75,1.0), s*0.45 + bolt);\n' +
      '  gl_FragColor = vec4(c, clamp(a + bolt*0.5, 0.0, 0.85));\n' +
      '}',
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 5;
  m.frustumCulled = false;
  return m;
}

// ---------------------------------------------------------------------------
// actor templates: player avatars + animatronic LOD
// ---------------------------------------------------------------------------
function nameRigNodes(root, ud) {
  const map = {
    legL_hip: ud.legL?.hip || ud.legL?.hipPivot,
    legL_knee: ud.legL?.knee || ud.legL?.shinPivot,
    legR_hip: ud.legR?.hip || ud.legR?.hipPivot,
    legR_knee: ud.legR?.knee || ud.legR?.shinPivot,
    armL_sh: ud.armL?.shoulder || ud.armL?.shoulderPivot,
    armL_el: ud.armL?.elbow || ud.armL?.elbowPivot,
    armR_sh: ud.armR?.shoulder || ud.armR?.shoulderPivot,
    armR_el: ud.armR?.elbow || ud.armR?.elbowPivot,
    head: ud.headGroup,
    torso: ud.torso || ud.torsoGroup,
    pelvis: ud.pelvis,
  };
  const pivots = new Set();
  for (const [k, node] of Object.entries(map)) {
    if (node && node.isObject3D) {
      node.name = `rig_${k}`;
      pivots.add(node);
    }
  }
  return pivots;
}

// Merge every mesh into its nearest rig pivot (one mesh per material per pivot)
function bakeRig(root, pivots) {
  root.updateMatrixWorld(true);
  // plain-coloured parts: a single vertex-coloured mesh per joint instead of one per material
  const perPivot = new Map();
  root.traverse((o) => {
    if (!plain(o)) return;
    let pv = o.parent;
    while (pv && pv !== root && !pivots.has(pv)) pv = pv.parent;
    pv = pv || root;
    if (!perPivot.has(pv)) perPivot.set(pv, []);
    perPivot.get(pv).push(o);
  });
  for (const [pv, list] of perPivot) {
    const geo = collectColored(pv, list, new THREE.Matrix4().copy(pv.matrixWorld).invert());
    for (const o of list) o.parent && o.parent.remove(o);
    const mesh = new THREE.Mesh(geo, flatMat());
    mesh.castShadow = true;
    mesh.userData.shared = true;
    mesh.userData.merged = true;
    pv.add(mesh);
  }
  const buckets = new Map();
  const victims = [];
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.merged) return;
    const m = o.material;
    if (!m || Array.isArray(m) || m.transparent) return;
    let pv = o.parent;
    while (pv && pv !== root && !pivots.has(pv)) pv = pv.parent;
    if (!pv) pv = root;
    const key = `${pv.uuid}|${m.uuid}`;
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = { pv, mat: m, geos: [] }));
    let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const n of Object.keys(geo.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'uv') geo.deleteAttribute(n);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    geo.morphAttributes = {};
    const inv = new THREE.Matrix4().copy(pv.matrixWorld).invert();
    geo.applyMatrix4(inv.multiply(o.matrixWorld));
    b.geos.push(geo);
    victims.push(o);
  });
  for (const o of victims) o.parent && o.parent.remove(o);
  for (const b of buckets.values()) {
    const geo = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
    if (!geo) continue;
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, b.mat);
    mesh.castShadow = true;
    b.pv.add(mesh);
  }
}

function measureHeight(obj) {
  const bb = new THREE.Box3().setFromObject(obj);
  return Math.max(0.5, bb.max.y - bb.min.y);
}

function mergeFar(list, cell = 0.06) {
  const pos = [];
  const nor = [];
  const col = [];
  const det = [];
  const n3 = new THREE.Matrix3();
  const v = new THREE.Vector3();
  for (const o of list) {
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const vc = g.attributes.aDet ? g.attributes.color : null;
    const c = o.material.map ? averageColor(o.material) : o.material.color;
    n3.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(n3).normalize();
      nor.push(v.x, v.y, v.z);
      if (vc) col.push(vc.getX(i), vc.getY(i), vc.getZ(i));
      else col.push(c.r, c.g, c.b);
      det.push(0, vc ? g.attributes.aDet.getY(i) : 0, 0, 0);
    }
  }
  return clusterDecimate(pos, nor, col, det, cell);
}

// Cheap simplification: snap vertices to a grid and drop the triangles that collapse.
function clusterDecimate(pos, nor, col, det, cell) {
  const P = [];
  const N = [];
  const C = [];
  const D = [];
  const seen = new Set();
  const key = [0, 0, 0];
  for (let t = 0; t < pos.length; t += 9) {
    const q = [];
    for (let k = 0; k < 9; k++) q.push(Math.round(pos[t + k] / cell));
    for (let k = 0; k < 3; k++) key[k] = `${q[k * 3]},${q[k * 3 + 1]},${q[k * 3 + 2]}`;
    if (key[0] === key[1] || key[1] === key[2] || key[0] === key[2]) continue;
    const id = [...key].sort().join('|');
    if (seen.has(id)) continue;
    seen.add(id);
    for (let k = 0; k < 9; k++) {
      P.push(q[k] * cell);
      N.push(nor[t + k]);
      C.push(col[t + k]);
    }
    const o = (t / 3) * 4;
    for (let k = 0; k < 12; k++) D.push(det[o + k]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('aDet', new THREE.Float32BufferAttribute(D, 4));
  g.setAttribute('aUv', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2));
  g.computeBoundingSphere();
  return g;
}

const avgCache = new Map();
function averageColor(m) {
  if (avgCache.has(m.map.uuid)) return avgCache.get(m.map.uuid);
  const out = new THREE.Color(0.5, 0.5, 0.5);
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 8;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(m.map.image, 0, 0, 8, 8);
    const d = x.getImageData(0, 0, 8, 8).data;
    let r = 0;
    let g = 0;
    let b = 0;
    for (let i = 0; i < d.length; i += 4) {
      r += d[i];
      g += d[i + 1];
      b += d[i + 2];
    }
    out.setRGB(r / 64 / 255, g / 64 / 255, b / 64 / 255, THREE.SRGBColorSpace).multiply(m.color);
  } catch {}
  avgCache.set(m.map.uuid, out);
  return out;
}

const entityTemplates = new Map();
export function getAnimatronicTemplates(entityId, TEX) {
  if (entityTemplates.has(entityId)) return entityTemplates.get(entityId);
  const near = buildCalvanicoEntity(entityId, TEX, false, {});
  // drop lights / sprites / transparent auras: they cost a lot with 50+ bots
  const strip = [];
  near.traverse((o) => {
    if (o.isLight || o.isSprite || o.isPoints || (o.isMesh && o.material && o.material.transparent)) strip.push(o);
  });
  for (const o of strip) o.parent && o.parent.remove(o);
  const pivots = nameRigNodes(near, near.userData);
  near.userData = {};
  const h = measureHeight(near);
  const targetH = entityId === 'ziobenni' ? 2.35 : entityId === 'votozero' ? 2.1 : 1.95;
  const scale = targetH / h;
  bakeRig(near, pivots);
  const far = near.clone(true);
  const farRoot = new THREE.Group();
  farRoot.add(far);
  // the far version is one single mesh: textured parts take their material colour
  farRoot.updateMatrixWorld(true);
  const all = [];
  farRoot.traverse((o) => {
    if (o.isMesh && !Array.isArray(o.material)) all.push(o);
  });
  const one = new THREE.Mesh(mergeFar(all, 0.055 / scale), flatMat());
  one.userData.shared = true;
  farRoot.clear();
  farRoot.add(one);
  farRoot.traverse((o) => {
    if (o.isMesh) o.castShadow = false;
  });
  const t = { near, far: farRoot, scale };
  entityTemplates.set(entityId, t);
  return t;
}

export function rigFromNamed(root) {
  const f = (n) => root.getObjectByName(`rig_${n}`) || null;
  return {
    legLHip: f('legL_hip'),
    legLKnee: f('legL_knee'),
    legRHip: f('legR_hip'),
    legRKnee: f('legR_knee'),
    armLSh: f('armL_sh'),
    armLEl: f('armL_el'),
    armRSh: f('armR_sh'),
    armREl: f('armR_el'),
    head: f('head'),
    torso: f('torso'),
  };
}

export function buildPlayerAvatar(TEX, name, skin, custom, squadHex) {
  const g = buildBlenderGuard(TEX, name, false, false, skin || 'guard', false, custom || null, squadHex || null);
  const pivots = nameRigNodes(g, g.userData);
  g.userData = { pivots };
  try {
    bakeRig(g, pivots);
  } catch {}
  return g;
}

export { RARITIES, ROYALE_WEAPONS };
