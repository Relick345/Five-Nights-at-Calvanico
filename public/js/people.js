// ============================================================================
// CALVANICO PEOPLE — the players. A human body modelled in Blender (kit "people")
// dressed with the locker choices, skinned to the 11 joints the game animates.
// ============================================================================
import * as THREE from 'three';
import { SKINS, DEFAULT_CUSTOM, COSMETIC_COLORS, COSMETIC_PANTS, COSMETIC_SHOES, COSMETIC_JACKETS } from './config.js';
import { compose, kitMaterial, kitGlass, kitNow, whenKits, kitModel } from './kit.js';

export const JOINTS = ['pelvis', 'torso', 'head', 'armL_sh', 'armL_el', 'armR_sh', 'armR_el', 'legL_hip', 'legL_knee', 'legR_hip', 'legR_knee'];
// rest position of every joint (scripts/blender/human.py prints them)
export const REST = {
  pelvis: [0, 0.92, 0], torso: [0, 1.07, 0], head: [0, 1.66, 0.0165],
  armL_sh: [-0.199, 1.53, 0.024], armL_el: [-0.24, 1.254, 0.018], armR_sh: [0.199, 1.53, 0.024], armR_el: [0.24, 1.254, 0.018],
  legL_hip: [-0.121, 1.031, -0.004], legL_knee: [-0.137, 0.559, 0.01], legR_hip: [0.121, 1.031, -0.004], legR_knee: [0.137, 0.559, 0.01],
};
const PARENT = { torso: 'pelvis', head: 'torso', armL_sh: 'torso', armR_sh: 'torso', armL_el: 'armL_sh', armR_el: 'armR_sh', legL_hip: 'pelvis', legR_hip: 'pelvis', legL_knee: 'legL_hip', legR_knee: 'legR_hip' };
// closed fist centre, seen from the elbow joint
export const HAND = [-0.0025, -0.4015, 0.0586];
// direction of a bar held in that fist (thumb side)
const BAR = new THREE.Vector3(-0.429, -0.058, 0.902).normalize();
/** frame of a held object inside the right elbow pivot: +y along the bar, -z away from the body */
export function gripFrame(o) {
  const z = new THREE.Vector3(0, 1, 0).addScaledVector(BAR, -BAR.y).normalize();
  const x = new THREE.Vector3().crossVectors(BAR, z).negate(); // the rig is mirrored
  o.matrix.makeBasis(x, BAR, z).setPosition(...HAND);
  o.matrixAutoUpdate = false;
  return o;
}

const OUTFIT = {
  guard: { top: 'top_uniform', over: ['vest_guard', 'belt'], legs: 'legs_classic', head: 'head_a', hair: 'hair_short' },
  tech: { top: 'top_uniform', over: ['vest_hivis'], legs: 'legs_cargo', head: 'head_b', hair: 'hair_buzz', beard: true, overColors: { main: 0xf97316, accent: 0xfde047 } },
  swat: { top: 'top_long', over: ['vest_heavy', 'belt'], legs: 'legs_cargo', head: 'head_b', hair: 'hair_buzz' },
  chef: { top: 'top_long', over: ['vest_apron'], legs: 'legs_classic', head: 'head_a', hair: 'hair_curls' },
  detective: { top: 'top_blazer', over: [], legs: 'legs_classic', head: 'head_a', hair: 'hair_short', shoe: 'shoe_loafer', colors: { accent: 0x7f1d1d } },
  cyborg: { top: 'top_long', over: ['vest_armor', 'belt'], legs: 'legs_tight', head: 'head_b', hair: null, skin: 0x8b98a8, skinSurf: [0.34, 0.75, 0, 0], colors: { iris: 0x22d3ee } },
  medic: { top: 'top_uniform', over: ['vest_guard', 'belt'], legs: 'legs_classic', head: 'head_c', hair: 'hair_bun', overColors: { dark: 0xb91c1c, accent: 0xf8fafc } },
  phantom: { top: 'top_hoodie', over: [], legs: 'legs_track', head: 'head_c', hair: null, hood: true, extra: 'gl_cybermask', colors: { iris: 0xc084fc } },
  hazmat: { top: 'top_hazmat', over: [], legs: 'legs_loose', head: 'head_b', hair: 'hair_buzz', extra: 'gl_welder' },
  royal: { top: 'top_royal', over: [], legs: 'legs_track', head: 'head_b', hair: 'hair_curls', colors: { accent: 0x1c1917, pants2: 0xd9a520 } },
};
const JACKET = { bomber: 'top_bomber', hoodie: 'top_hoodie', blazer: 'top_blazer', racer: 'top_racer' };
const LEGS = { classic: 'legs_classic', stripe: 'legs_track', tracksuit: 'legs_track', jeans: 'legs_jeans', cargo: 'legs_cargo', pajama: 'legs_loose', neon: 'legs_tight', gold: 'legs_classic' };
const SHOE = { boot: 'shoe_boot', heavy_boot: 'shoe_heavy_boot', air4: 'shoe_air4', air2: 'shoe_air2', crocs: 'shoe_crocs', slide: 'shoe_slide', heels: 'shoe_heels', loafer: 'shoe_loafer', runner: 'shoe_runner' };
const FULL_HATS = new Set(['cap', 'helmet', 'chef', 'fedora', 'viking', 'cowboy', 'wizard', 'samurai', 'beret', 'tophat', 'ushanka', 'knight']);
const TONES = [0xe3b394, 0xd9a585, 0xc68e6a, 0x9c6a48, 0x6d4630];
const HAIRS = [0x2a1c14, 0x120d0b, 0x5a3a1e, 0x8a5a2b, 0x3b2a20];

const hash = (s) => {
  let h = 2166136261;
  for (const ch of String(s || '')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
};

/** which parts and colours a skin + locker choice needs */
export function outfit(skinId, custom, name = '', squad = null) {
  const sk = SKINS.find((s) => s.id === skinId) || SKINS[0];
  const cu = { ...DEFAULT_CUSTOM, ...(custom || {}) };
  const O = OUTFIT[sk.id] || OUTFIT.guard;
  const h = hash(name);
  const tone = O.skin ?? TONES[h % TONES.length];
  const colorHex = COSMETIC_COLORS.find((c) => c.id === cu.color)?.hex;
  const jk = COSMETIC_JACKETS.find((j) => j.id === cu.jacket);
  const pt = COSMETIC_PANTS.find((p) => p.id === cu.pants);
  const sh = COSMETIC_SHOES.find((s) => s.id === cu.shoes) || COSMETIC_SHOES[0];
  const colors = {
    skin: tone, hair: HAIRS[(h >>> 5) % HAIRS.length], main: colorHex ?? sk.shirt, accent: squad ?? 0xf0b429, pants: sk.pants,
    pants2: new THREE.Color(sk.pants).lerp(new THREE.Color(0xffffff), 0.16).getHex(), shoe: sh.main, shoe2: sh.accent, sole: sh.sole, glow: squad ?? 0x38bdf8, ...(O.colors || {}),
  };
  if (squad && !O.colors?.accent) colors.accent = squad;
  let top = O.top;
  let over = O.over.map((p) => ({ part: p, colors: { ...(O.overColors || {}), ...(squad ? { accent: squad } : {}) } }));
  if (jk && jk.style !== 'none') {
    if (jk.style === 'hi_vis') {
      top = 'top_uniform';
      over = [{ part: 'vest_hivis', colors: { main: jk.main, accent: jk.accent } }];
    } else {
      top = JACKET[jk.style] || 'top_bomber';
      over = [];
      colors.main = colorHex ?? jk.main;
      colors.accent = jk.accent;
    }
  }
  let legs = O.legs;
  if (pt && pt.hex != null) {
    legs = LEGS[pt.style] || 'legs_classic';
    colors.pants = pt.hex;
    colors.pants2 = pt.accent;
  }
  let shoe = SHOE[sh.style] || 'shoe_boot';
  if (sh.id === 'default' && O.shoe) shoe = O.shoe;
  const hat = cu.hat && cu.hat !== 'default' ? cu.hat : sk.hat;
  const P = [{ part: O.head }, { part: top }, ...over, { part: legs }, { part: shoe }, { part: top === 'top_uniform' ? 'arms' : 'hands' }];
  if (['shoe_slide', 'shoe_crocs'].includes(shoe)) P.push({ part: 'socks' });
  else if (shoe === 'shoe_heels') P.push({ part: 'feet' });
  else if (!/boot/.test(shoe)) P.push({ part: 'socks', colors: { white: 0x1c1f26 } });
  if (O.skinSurf) for (const p of P) p.surf = { skin: O.skinSurf };
  const hooded = O.hood && (!hat || hat === 'none') && top === 'top_hoodie';
  const hair = FULL_HATS.has(hat) || hooded ? 'hair_buzz' : O.hair;
  if (hair && hat !== 'knight') P.push({ part: hair });
  if (O.beard && cu.glasses !== 'oni_mask' && cu.glasses !== 'cybermask') P.push({ part: 'beard' });
  const G = (part, joint, colors_ = {}) => P.push({ kit: 'gear', part, joint, colors: colors_, matrix: new THREE.Matrix4().makeTranslation(...REST[joint]) });
  if (hooded) G('hat_hood', 'head');
  if (hat && hat !== 'none') G(`hat_${hat}`, 'head', { main: sk.hatCol, accent: 0xf0b429, dark: ['cap', 'fedora'].includes(hat) ? 0x14161c : 0x1b1d23, glow: hat === 'halo' ? 0xfff3b0 : 0x38bdf8 });
  if (cu.glasses && cu.glasses !== 'none') G(`gl_${cu.glasses}`, 'head', { glow: cu.glasses === 'laser' ? 0x00f5d4 : 0x22d3ee });
  else if (O.extra) G(O.extra, 'head', { glow: colors.iris ?? 0x22d3ee });
  if (cu.back && cu.back !== 'none') G(`bk_${cu.back}`, 'torso');
  return { parts: P.map((p) => ({ kit: 'people', ...p })), colors, key: JSON.stringify([sk.id, cu, h % 25, h % TONES.length, (h >>> 5) % 5, squad]) };
}

const cache = new Map(); // key -> { near, lite, glass, users }
function bodyGeometry(o, lite) {
  const k = `${o.key}|${lite ? 1 : 0}`;
  let e = cache.get(k);
  if (!e) {
    const has = kitNow('people');
    const parts = lite ? o.parts.map((p) => (p.kit === 'people' && has.has(`${p.part}_lo`) ? { ...p, part: `${p.part}_lo` } : p)) : o.parts;
    const { solid, glass } = compose(parts, { colors: o.colors, jointNames: JOINTS });
    for (const g of [solid, glass]) if (g) g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.05, 0), 1.7);
    e = { solid, glass, at: 0 };
    cache.set(k, e);
    if (cache.size > 90) {
      // oldest outfit out (locker browsing creates many)
      const [ok, old] = [...cache].reduce((a, b) => (b[1].at < a[1].at ? b : a));
      if (old !== e) {
        cache.delete(ok);
      }
    }
  }
  e.at = performance.now();
  return e;
}

/** pivots only: { root, rig, J } — `rig` is mirrored so that armR really is the right hand */
export function personRig() {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  rig.scale.x = -1;
  root.add(rig);
  const J = {};
  for (const n of JOINTS) {
    const g = new THREE.Group();
    const p = PARENT[n];
    const a = REST[n];
    const b = p ? REST[p] : [0, 0, 0];
    g.position.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    (p ? J[p] : rig).add(g);
    J[n] = g;
  }
  return { root, rig, J };
}

const INV = JOINTS.map((n) => new THREE.Matrix4().makeTranslation(-REST[n][0], -REST[n][1], -REST[n][2]));
/** hang the dressed body on the pivots (now, or as soon as the models are in) */
export function dress(rig, J, skin, custom, { name = '', squad = null, lite = false, shadow = true, onReady = null } = {}) {
  const put = () => {
    const o = outfit(skin, custom, name, squad);
    const e = bodyGeometry(o, lite);
    const skel = new THREE.Skeleton(JOINTS.map((n) => J[n]), INV);
    const list = [];
    for (const [g, m] of [[e.solid, kitMaterial()], [e.glass, kitGlass()]]) {
      if (!g) continue;
      const s = new THREE.SkinnedMesh(g, m);
      s.userData.shared = true;
      s.castShadow = shadow && g === e.solid;
      s.receiveShadow = g === e.solid;
      s.bind(skel, new THREE.Matrix4());
      s.boundingSphere = g.boundingSphere;
      s.raycast = () => {};
      rig.add(s);
      list.push(s);
    }
    onReady?.(list);
    return list;
  };
  if (kitNow('people') && kitNow('gear')) return put();
  whenKits('people', 'gear').then(put, () => {});
  return null;
}

export const preloadPeople = () => whenKits('people', 'gear');
export { kitModel };

// ---------------------------------------------------------------------------
// FIRST PERSON: the forearm (with the outfit's own sleeve) cut out of the body.
// Arm space: fist at the origin, forearm along +Z (towards the camera), thumb up.
// ---------------------------------------------------------------------------
let me = { skin: 'guard', custom: null, name: '' };
export function setLocalPerson(p) {
  me = { ...me, ...p };
}
const armGeos = new Map();
export function fpArm(side, person) {
  const g = new THREE.Group();
  const put = () => {
    const p = person || me;
    const o = outfit(p.skin, p.custom, p.name);
    const key = `${side}|${o.key}`;
    let geo = armGeos.get(key);
    if (!geo) {
      const src = bodyGeometry(o, false).solid;
      const el = JOINTS.indexOf(`arm${side}_el`);
      const S = src.attributes.skinIndex;
      const W = src.attributes.skinWeight;
      const P = src.attributes.position;
      const R = REST[`arm${side}_el`];
      const on = (i) => {
        for (let k = 0; k < 4; k++) if (S.getComponent(i, k) === el && W.getComponent(i, k) > 0.45) return true;
        return false;
      };
      const flip = -1; // the body kit faces the viewer: mirror it into a real right / left
      const map = new Map();
      const idx = [];
      const get = (i) => {
        let n = map.get(i);
        if (n === undefined) map.set(i, (n = map.size));
        return n;
      };
      const I = src.index.array;
      for (let i = 0; i < I.length; i += 3) if (on(I[i]) && on(I[i + 1]) && on(I[i + 2])) idx.push(get(I[i]), get(I[i + 2]), get(I[i + 1]));
      const n = map.size;
      const pos = new Float32Array(n * 3);
      const nor = new Float32Array(n * 3);
      const col = new Float32Array(n * 3);
      const srf = new Float32Array(n * 4);
      const sgn = side === 'R' ? 1 : -1;
      const CB = Math.cos(0.443);
      const SB = Math.sin(0.443);
      const hx = HAND[0] * (side === 'R' ? 1 : -1);
      for (const [i, j] of map) {
        const x = (P.getX(i) - R[0] - hx) * flip;
        const y = P.getY(i) - R[1] - HAND[1];
        const z = P.getZ(i) - R[2] - HAND[2];
        const rot = (vx, vy, vz) => [vx * CB + vy * SB * sgn, -vx * SB * sgn + vy * CB, vz];
        // body: forearm down, thumb forward -> arm space: gun x = -x, up = +z, back = +y
        pos.set(rot(-x, z, y), j * 3);
        nor.set(rot(-src.attributes.normal.getX(i) * flip, src.attributes.normal.getZ(i), src.attributes.normal.getY(i)), j * 3);
        col.set([src.attributes.color.getX(i), src.attributes.color.getY(i), src.attributes.color.getZ(i)], j * 3);
        srf.set([src.attributes.aSurf.getX(i), src.attributes.aSurf.getY(i), src.attributes.aSurf.getZ(i), src.attributes.aSurf.getW(i)], j * 4);
      }
      geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setAttribute('aSurf', new THREE.BufferAttribute(srf, 4));
      geo.setIndex(idx);
      geo.computeBoundingSphere();
      armGeos.set(key, geo);
    }
    const m = new THREE.Mesh(geo, kitMaterial());
    m.userData.shared = true;
    g.add(m);
  };
  if (kitNow('people') && kitNow('gear')) put();
  else whenKits('people', 'gear').then(put, () => {});
  return g;
}

/**
 * Two-bone reach on the game rig: put the fist of arm `side` on `target` (torso space).
 * `pole` bends the elbow. Leaves the pivots with a quaternion; reset with restArm().
 */
const UP = 0.2795;
const LOW = Math.hypot(HAND[1], HAND[2]);
const BEND0 = Math.atan2(HAND[2], -HAND[1]);
const _t = new THREE.Vector3();
const _d = new THREE.Vector3();
const _n = new THREE.Vector3();
const _u = new THREE.Vector3();
const _x = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
export function reach(J, side, target, pole) {
  return reachArm(J[`arm${side}_sh`], J[`arm${side}_el`], target, pole);
}
const HUMAN_ARM = { up: UP, low: LOW, bend0: BEND0 };
export function reachArm(sh, el, target, pole, dims = HUMAN_ARM) {
  const { up: UP, low: LOW, bend0: BEND0 } = dims;
  _t.copy(target).sub(sh.position);
  const L = Math.min(UP + LOW - 0.004, Math.max(0.12, _t.length()));
  _d.copy(_t).normalize();
  _n.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize(); // elbow direction
  const ca = Math.max(-1, Math.min(1, (UP * UP + L * L - LOW * LOW) / (2 * UP * L)));
  const a = Math.acos(ca);
  _u.copy(_d).multiplyScalar(Math.cos(a)).addScaledVector(_n, Math.sin(a)); // upper arm
  const cb = Math.max(-1, Math.min(1, (UP * UP + LOW * LOW - L * L) / (2 * UP * LOW)));
  const bend = Math.PI - Math.acos(cb);
  // upper arm frame: -y along the bone, +z = the side the forearm folds to
  const fold = _n.copy(_d).addScaledVector(_u, -_d.dot(_u)).normalize(); // towards the target, also when the hand is close
  const y = _u.clone().negate();
  _x.crossVectors(y, fold);
  _m.makeBasis(_x, y, fold);
  sh.quaternion.setFromRotationMatrix(_m);
  el.rotation.set(-(bend - BEND0), 0, 0);
  return el;
}
export { _q as scratchQuat };
