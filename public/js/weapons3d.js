// ============================================================================
// CALVANICO WEAPONS — every weapon, tool and item made in Blender (kit
// "weapons"): the same models in first person, in the hand of the other
// players, on the ground, in the armoury and as inventory pictures.
//   barrel -> -Z, closed fist at the origin, metres.
//   zone "wrap" is its own mesh: that is the part a livery covers.
// ============================================================================
import { setPictureSource } from './weapon_icons.js';
import * as THREE from 'three';
import { compose, kitMaterial, kitGlass, kitNow, loadKit, whenKits } from './kit.js';
import { getLiveryMaterial } from './models.js';
import { fpArm } from './people.js';

export const VIEWMODEL_IDS = ['flashlight', 'shotgun', 'double_barrel', 'auto_shotgun', 'pistol', 'rpg', 'smg', 'bow', 'dagger', 'knuckles', 'bat', 'crowbar', 'taser', 'flashbang', 'trap', 'emp', 'decoy', 'energy_drink', 'adrenaline', 'medkit_bag', 'battery_pack', 'ammo_pouch'];

// muzzle [y, forward], left hand support [x, y, forward], default finish of the body
const INFO = {
  ar: { part: 'ar', muzzle: [0.066, 0.63], left: [0, 0.03, 0.27], tint: 0x5b5a4a },
  smg: { part: 'smg', muzzle: [0.058, 0.46], left: [0, 0.018, 0.27], tint: 0x30353d },
  shotgun: { part: 'shotgun', muzzle: [0.066, 0.71], left: [0, 0.008, 0.335], tint: 0x3a3f48, extra: ['shotgun_pump'] },
  double_barrel: { part: 'double_barrel', muzzle: [0.064, 0.66], left: [0, 0.008, 0.2], tint: 0x6b4a33 },
  auto_shotgun: { part: 'auto_shotgun', muzzle: [0.066, 0.64], left: [0, 0.0, 0.33], tint: 0x3d4a3c },
  tactical: { part: 'tactical', muzzle: [0.066, 0.62], left: [0, 0.018, 0.28], tint: 0x6a5b42 },
  sniper: { part: 'sniper', muzzle: [0.072, 0.89], left: [0, 0.0, 0.26], tint: 0x55604a },
  pistol: { part: 'pistol', muzzle: [0.05, 0.17], left: [-0.012, -0.03, 0.02], tint: 0x4a515c },
  rpg: { part: 'rpg', muzzle: [0.1, 0.82], left: [0, 0.03, -0.2], tint: 0x4b5a3a, extra: ['rpg_rocket'] },
  bow: { part: 'bow', muzzle: [0.08, 0.62], left: [0, 0.02, 0.0], tint: 0x51402e, extra: ['bow_string', 'arrow'], bow: true },
  dagger: { part: 'dagger', tint: 0x9aa4b1, melee: true },
  knuckles: { part: 'knuckles', tint: 0xb8862b, melee: true },
  bat: { part: 'bat', tint: 0xb07a45, melee: true, long: true },
  crowbar: { part: 'crowbar', tint: 0xb3261e, melee: true, long: true },
  taser: { part: 'taser', muzzle: [0.048, 0.15], tint: 0x3a3f48 },
  flashbang: { part: 'flashbang', tint: 0x5b6470, item: true },
  trap: { part: 'trap', tint: 0x4b5563, item: true, big: true },
  emp: { part: 'emp', tint: 0x334155, item: true },
  decoy: { part: 'decoy', tint: 0xb3472e, item: true },
  flashlight: { part: 'torch', torch: true },
  energy_drink: { part: 'energy_drink', item: true, colors: { main: 0x16a34a, accent: 0xfacc15 } },
  adrenaline: { part: 'adrenaline', item: true },
  medkit_bag: { part: 'medkit_bag', item: true, big: true },
  battery_pack: { part: 'battery_pack', item: true },
  ammo_pouch: { part: 'ammo_pouch', item: true, big: true },
  bandage: { part: 'bandage', item: true }, medkit: { part: 'medkit', item: true, big: true },
  minishield: { part: 'minishield', item: true, colors: { glow: 0x38bdf8 } }, shield: { part: 'shield', item: true, colors: { glow: 0x2563eb } },
  espresso: { part: 'espresso', item: true }, grenade: { part: 'grenade', item: true, colors: { main: 0x4d6b2c } },
};
export const weaponInfo = (id) => INFO[id] || INFO.pistol;

const geos = new Map();
function geometry(key, part, colors) {
  let e = geos.get(key);
  if (e) return e;
  const src = [{ kit: 'weapons', part, colors }];
  const wrap = compose([{ ...src[0], only: (z) => z === 'wrap' }]).solid;
  const rest = compose([{ ...src[0], only: (z) => z !== 'wrap' }]);
  if (wrap) boxUV(wrap, 4.2);
  e = { wrap, body: rest.solid, glass: rest.glass };
  for (const g of Object.values(e)) if (g) g.userData.shared = true;
  geos.set(key, e);
  return e;
}
function boxUV(g, k) {
  const P = g.attributes.position;
  const N = g.attributes.normal;
  const uv = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) {
    const nx = Math.abs(N.getX(i));
    const ny = Math.abs(N.getY(i));
    const nz = Math.abs(N.getZ(i));
    const [a, b] = nx >= ny && nx >= nz ? [P.getZ(i), P.getY(i)] : ny >= nz ? [P.getZ(i), P.getX(i)] : [P.getX(i), P.getY(i)];
    uv[i * 2] = a * k;
    uv[i * 2 + 1] = b * k;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/**
 * Group with the model. opts: livery (id), TEX, rarity colour (`glow`), shadow.
 * userData: { wrap: Mesh, parts: {pump, rocket, string, arrow} } — filled when the kit is in.
 */
export function weaponModel(id, { livery = null, TEX = null, glow = null, tint = null, shadow = true, extras = true, onReady = null } = {}) {
  const info = weaponInfo(id);
  const g = new THREE.Group();
  g.userData = { weaponId: id, parts: {}, wraps: [], livery, TEX };
  const put = () => {
    const colors = { wrap: tint ?? info.tint ?? 0x3a3f48, ...(info.colors || {}), ...(glow != null ? { glow, accent: glow } : {}) };
    const hang = (part, to) => {
      const e = geometry(`${id}|${part}|${JSON.stringify(colors)}`, part, colors);
      for (const [k, m] of [['body', kitMaterial()], ['wrap', kitMaterial()], ['glass', kitGlass()]]) {
        if (!e[k]) continue;
        const mesh = new THREE.Mesh(e[k], m);
        mesh.castShadow = shadow && k !== 'glass';
        mesh.userData.shared = true;
        to.add(mesh);
        if (k === 'wrap') g.userData.wraps.push(mesh);
      }
    };
    hang(info.part, g);
    if (extras) for (const x of info.extra || []) {
      const s = new THREE.Group();
      hang(x, s);
      g.add(s);
      g.userData.parts[x] = s;
    }
    setLivery(g, g.userData.livery, g.userData.TEX);
    onReady?.(g);
  };
  if (kitNow('weapons')) put();
  else loadKit('weapons').then(put, () => {});
  return g;
}
export function setLivery(g, livery, TEX) {
  g.userData.livery = livery;
  if (TEX) g.userData.TEX = TEX;
  const m = getLiveryMaterial(livery, g.userData.TEX) || kitMaterial();
  for (const w of g.userData.wraps || []) w.material = m;
}

// pickaxes -----------------------------------------------------------------
const PK = { pick: 'pk_pick', ladle: 'pk_ladle', wrench: 'pk_wrench', ruler: 'pk_ruler', guitar: 'pk_guitar', neon: 'pk_neon', broom: 'pk_broom', crown: 'pk_crown' };
export function pickaxeModel(p, shadow = true) {
  const g = new THREE.Group();
  const put = () => {
    const c = { wrap: p.head, main: p.handle, accent: p.accent, glow: p.glow ? p.head : p.accent };
    const { solid, glass } = compose([{ kit: 'weapons', part: PK[p.id] || 'pk_pick', colors: c, surf: { wrap: p.glow || ['pick', 'wrench', 'ladle', 'crown'].includes(p.id) ? [0.28, 0.9, 0, 0] : [0.5, 0.1, 0, 0] } }]);
    for (const [q, m] of [[solid, kitMaterial()], [glass, kitGlass()]]) if (q) {
      const mesh = new THREE.Mesh(q, m);
      mesh.castShadow = shadow;
      g.add(mesh);
    }
  };
  if (kitNow('weapons')) put();
  else loadKit('weapons').then(put, () => {});
  return g;
}

// ---------------------------------------------------------------------------
// FIRST PERSON: weapon + the player's own sleeves and hands
// ---------------------------------------------------------------------------
let flashTex = null;
function muzzleTexture() {
  if (flashTex) return flashTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.translate(64, 64);
  const g = x.createRadialGradient(0, 0, 2, 0, 0, 60);
  g.addColorStop(0, '#fff');
  g.addColorStop(0.25, 'rgba(255,224,150,.95)');
  g.addColorStop(0.6, 'rgba(255,150,40,.35)');
  g.addColorStop(1, 'rgba(255,90,0,0)');
  x.fillStyle = g;
  for (let i = 0; i < 9; i++) {
    x.rotate((Math.PI * 2) / 9);
    x.beginPath();
    x.moveTo(-9, 0);
    x.lineTo(0, -(i % 2 ? 60 : 38));
    x.lineTo(9, 0);
    x.fill();
  }
  x.beginPath();
  x.arc(0, 0, 26, 0, 7);
  x.fill();
  return (flashTex = new THREE.CanvasTexture(c));
}
export function muzzleSprite(size = 0.34) {
  const mat = new THREE.SpriteMaterial({ map: muzzleTexture(), color: 0xffe0a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const s = new THREE.Sprite(mat);
  s.scale.setScalar(size);
  return s;
}

/** right: fist at the origin; left: fist on the support point */
export function attachArms(vmGroup, info, person) {
  const old = vmGroup.userData.arms;
  if (old) vmGroup.remove(old);
  const arms = new THREE.Group();
  vmGroup.userData.arms = arms;
  vmGroup.add(arms);
  const R = fpArm('R', person);
  // forearm behind the grip, slightly down and out
  R.rotation.set(info.melee && !info.torch ? 0.25 : 0.42, 0.2, 0.1, 'YXZ');
  if (info.item) {
    R.position.set(0.012, -0.01, 0.0);
    R.rotation.set(0.7, 0.35, 0.15, 'YXZ');
  }
  if (info.torch) R.rotation.set(0.55, 0.15, 0, 'YXZ');
  arms.add(R);
  if (info.left) {
    const L = fpArm('L', person);
    const f = info.left;
    L.position.set(f[0], f[1], -f[2]);
    const d = new THREE.Vector3(0.5, 0.62, -0.6).normalize(); // elbow -> hand
    if (info.part === 'pistol') d.set(0.42, 0.3, -0.86).normalize();
    if (info.bow) d.set(0.1, 0.25, -0.96).normalize();
    // arm space: forearm runs along -z, thumb side +y. Handguard: thumb side points forward
    const rod = info.part === 'pistol' || info.bow ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0.25, 0.1, -1);
    const z = d.clone().negate();
    const y = rod.addScaledVector(z, -rod.dot(z)).normalize();
    const x = new THREE.Vector3().crossVectors(y, z);
    L.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    arms.add(L);
    vmGroup.userData.leftArm = L;
    L.userData.home = L.position.clone();
  }
  if (info.bow) {
    // the bow stays in the left hand: the right one draws the string
    R.position.set(0.0, 0.0, 0.13);
  }
  return arms;
}

export function createViewmodel(id, { arms = true, person = null, livery = null, TEX = null } = {}) {
  const info = weaponInfo(id);
  const group = new THREE.Group();
  const model = weaponModel(id, { shadow: false, livery, TEX });
  group.add(model);
  const vm = { id, info, group, model };
  if (info.muzzle) {
    const s = muzzleSprite(info.part === 'pistol' ? 0.24 : 0.36);
    s.position.set(0, info.muzzle[0], -info.muzzle[1] - 0.03);
    if (!info.bow && info.part !== 'taser') {
      vm.muzzleFlash = s;
      vm.flashMat = s.material;
      group.add(s);
    }
  }
  if (arms) {
    attachArms(group, info, person);
    vm.setPerson = (p) => attachArms(group, info, p);
  }
  vm.dispose = () => {};
  return vm;
}
export function applyLiveryToViewmodel(vm, livery, TEX) {
  const g = vm?.model || vm;
  if (g?.userData?.wraps) setLivery(g, livery, TEX);
}

/** hip pose, sway, recoil, swing and throw of the first-person model */
export function poseViewmodel(vm, s) {
  const { group: g, info, model } = vm;
  const { now = 0, recoil = 0, swing = 0, pump = 0, thrown = 0, bobX = 0, bobY = 0, swayX = 0, swayY = 0, ads = 0 } = s;
  const narrow = s.aspect && s.aspect < 1 ? 0.62 : 1; // portrait phones: closer to the middle
  const k = recoil;
  const long = info.left && info.part !== 'pistol';
  let x = 0.21;
  let y = -0.215;
  let z = long ? -0.36 : -0.44;
  let rx = 0.02;
  let ry = 0.045;
  let rz = 0;
  if (info.part === 'rpg') { x = 0.2; y = -0.2; z = -0.42; }
  if (info.part === 'pistol' || info.part === 'taser') { x = 0.17; y = -0.185; z = -0.5; }
  if (info.melee) { x = 0.25; y = -0.25; z = -0.5; rx = info.long ? -0.45 : 0.1; ry = info.long ? 0.1 : 0.35; rz = info.long ? 0.28 : 0.15; }
  if (info.item) { x = 0.2; y = info.big ? -0.26 : -0.19; z = -0.5; rx = 0.2; ry = -0.35; rz = 0.05; }
  if (info.torch) { x = 0.23; y = -0.21; z = -0.44; rx = 0.03; ry = 0.06; }
  if (info.bow) { x = 0.1; y = -0.14; z = -0.56; rz = -0.32; }
  if (ads > 0 && info.muzzle && !info.bow) {
    const top = info.part === 'sniper' ? 0.142 : info.part === 'rpg' ? 0.17 : info.part === 'ar' || info.part === 'tactical' ? 0.122 : 0.088;
    x += (0 - x) * ads;
    y += (-top - 0.012 - y) * ads;
    ry *= 1 - ads;
    z += (-0.34 - z) * ads * 0.5;
  }
  x *= narrow;
  g.position.set(x + bobX + swayX, y + bobY + swayY + k * 0.012, z + k * (long ? 0.1 : 0.075));
  g.rotation.set(rx + swayY * 1.1 + k * (long ? 0.12 : 0.22), ry - swayX * 1.1, rz + (info.part === 'smg' ? (Math.random() - 0.5) * k * 0.04 : 0));
  if (swing > 0 && (info.melee || info.torch || s.melee)) {
    const p = 1 - swing;
    const wind = Math.sin(Math.min(1, p / 0.25) * Math.PI * 0.5) * (p < 0.25 ? 1 : Math.max(0, 1 - (p - 0.25) / 0.2));
    const hit = p > 0.2 ? Math.sin(((p - 0.2) / 0.8) * Math.PI) : 0;
    const jab = !info.long && !s.melee;
    g.position.x += wind * 0.08 - hit * (jab ? 0.14 : 0.3);
    g.position.y += wind * 0.1 + hit * (jab ? 0.06 : 0.02);
    g.position.z += wind * 0.07 - hit * (jab ? 0.3 : 0.18);
    g.rotation.x += wind * 0.5 - hit * (jab ? 0.25 : 1.15);
    g.rotation.y += hit * (jab ? 0.2 : 0.5);
    g.rotation.z += -wind * 0.3 + hit * (jab ? 0.1 : 0.75);
  }
  const P = model.userData.parts;
  if (P.shotgun_pump) {
    const w = pump > 0.2 && pump < 0.72 ? Math.sin(((pump - 0.2) / 0.52) * Math.PI) : 0;
    P.shotgun_pump.position.z = w * 0.09;
    const L = g.userData.leftArm;
    if (L) L.position.z = L.userData.home.z + w * 0.09;
  }
  if (P.rpg_rocket) P.rpg_rocket.visible = s.hasAmmo !== false;
  if (P.arrow) P.arrow.visible = s.hasAmmo !== false;
  if (info.item && thrown > 0) {
    const a = Math.sin(thrown * Math.PI);
    g.position.x -= a * 0.12;
    g.position.y += a * 0.16;
    g.position.z -= a * 0.26;
    g.rotation.x -= a * 1.1;
  }
  if (info.part === 'emp') model.rotation.y = now * 0.0012;
}

// ---------------------------------------------------------------------------
// PICTURES: the real models, rendered once into small transparent images
// ---------------------------------------------------------------------------
const shots = new Map();
let studio = null;
function getStudio() {
  if (studio) return studio;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  r.setPixelRatio(1);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.25;
  const scene = new THREE.Scene();
  const key = new THREE.DirectionalLight(0xffffff, 4.6);
  key.position.set(-2, 3.5, 4);
  const rim = new THREE.DirectionalLight(0x9ad7ff, 3.8);
  rim.position.set(3, 2.5, -3);
  const low = new THREE.DirectionalLight(0xffd9a8, 1.6);
  low.position.set(2, -3, 2);
  scene.add(key, rim, low, new THREE.HemisphereLight(0xe8f1ff, 0x5b6270, 2.4));
  const pm = new THREE.PMREMGenerator(r);
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x2c333f);
  const card = (c, i, w, h, px, py, pz) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide }));
    m.position.set(px, py, pz);
    m.lookAt(0, 0, 0);
    env.add(m);
  };
  card(0xffffff, 9, 5, 3, 0, 5, 3);
  card(0x9fdcff, 5, 2, 5, 6, 1, -3);
  card(0xffcf9b, 3, 2, 4, -6, 0, 1);
  scene.environment = pm.fromScene(env, 0.03).texture;
  pm.dispose();
  studio = { r, scene, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 20), timer: 0 };
  return studio;
}
/** free the extra WebGL context once the pictures are done */
function parkStudio() {
  if (!studio) return;
  clearTimeout(studio.timer);
  studio.timer = setTimeout(() => {
    studio.r.dispose();
    studio.r.forceContextLoss?.();
    studio = null;
  }, 4000);
}
const VIEW = { item: [-0.55, 0.3], gun: [-Math.PI / 2 - 0.32, 0.12], tall: [-0.5, 0.05] };
function frame(obj, yaw, pitch, roll, w, h) {
  const { r, scene, cam } = getStudio();
  const hold = new THREE.Group();
  hold.rotation.set(pitch, yaw, 0, 'XYZ');
  hold.add(obj);
  const tilt = new THREE.Group();
  tilt.rotation.z = roll;
  tilt.add(hold);
  scene.add(tilt);
  tilt.updateMatrixWorld(true);
  const b = new THREE.Box3();
  const v = new THREE.Vector3();
  tilt.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    const p = o.geometry.attributes.position;
    const st = Math.max(1, Math.floor(p.count / 900));
    for (let i = 0; i < p.count; i += st) b.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
  });
  const s = b.getSize(new THREE.Vector3());
  const c = b.getCenter(new THREE.Vector3());
  const asp = w / h;
  const half = Math.max(s.y / 2, s.x / 2 / asp) * 1.07;
  cam.left = -half * asp;
  cam.right = half * asp;
  cam.top = half;
  cam.bottom = -half;
  cam.position.set(c.x, c.y, c.z + 6);
  cam.updateProjectionMatrix();
  cam.lookAt(c);
  r.setSize(w, h, false);
  r.render(scene, cam);
  scene.remove(tilt);
  return r.domElement.toDataURL('image/png');
}
/** data URL of a weapon / item / pickaxe; null until the kit is loaded */
export function weaponPicture(id, { livery = null, TEX = null, w = 256, h = 128, pick = null } = {}) {
  const key = `${id}|${livery}|${w}x${h}`;
  if (shots.has(key)) return shots.get(key);
  if (!kitNow('weapons')) {
    loadKit('weapons');
    return null;
  }
  let url = null;
  try {
    const info = INFO[id] || {};
    let obj;
    let view = VIEW.gun;
    let roll = 0.32;
    if (pick) {
      obj = pickaxeModel(pick, false);
      view = [Math.PI / 2 + 0.5, 0];
      roll = w > h * 1.4 ? -1.05 : -0.7;
    } else if (id.startsWith('part:')) {
      obj = new THREE.Group();
      const [, part, hex] = id.split(':');
      const { solid } = compose([{ kit: 'weapons', part, colors: hex ? { accent: `#${hex}` } : {} }]);
      obj.add(new THREE.Mesh(solid, kitMaterial()));
      view = VIEW.item;
      roll = 0;
    } else {
      obj = weaponModel(id, { livery, TEX, shadow: false });
      if (info.item || info.torch) {
        view = VIEW.item;
        roll = 0.12;
      }
      if (info.torch) view = [-0.9, 0.3];
      if (info.part === 'trap') view = [0.4, 0.75];
      if (info.part === 'knuckles') view = [0.3, 1.2];
      if (info.long) {
        view = [Math.PI / 2 + 0.4, 0];
        roll = -0.95;
      }
      if (info.bow) roll = w > h * 1.4 ? 1.15 : 0.5;
      if (info.part === 'dagger') roll = 0.45;
    }
    url = frame(obj, view[0], view[1], roll, w, h);
    parkStudio();
  } catch (e) {
    console.warn('[pictures]', e);
  }
  if (url) shots.set(key, url);
  return url;
}
/** <img> that fills itself as soon as the model is ready */
export function pictureTag(id, opts = {}) {
  const url = weaponPicture(id, opts);
  return url ? `<img class="wpn-pic" alt="" src="${url}">` : `<img class="wpn-pic" alt="" data-wpn-pic="${id}" data-liv="${opts.livery || ''}">`;
}
export const weaponsReady = () => whenKits('weapons');
let refs = null;
/** fill every waiting <img data-wpn-pic> in the page */
export function fillPictures(root = document, TEX = null) {
  refs = TEX || refs;
  for (const im of root.querySelectorAll('img[data-wpn-pic]')) {
    const u = weaponPicture(im.dataset.wpnPic, { livery: im.dataset.liv || null, TEX: refs });
    if (!u) return;
    im.src = u;
    im.removeAttribute('data-wpn-pic');
  }
}
loadKit('weapons').then(() => fillPictures(), () => {});
setPictureSource(VIEWMODEL_IDS, pictureTag);
