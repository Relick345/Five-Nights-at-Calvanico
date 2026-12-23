// ============================================================================
// CALVANICO ROYALE — how a body moves: run cycle, jump, glide, crouch, two hands
// on the gun (inverse kinematics), pickaxe swing, building blueprint, drinking.
// Works on both rigs: the skinned players and the professors' animatronics.
// ============================================================================
import * as THREE from 'three';
import { HAND, gripFrame, reachArm } from './people.js';
import { weaponInfo, weaponModel, pickaxeModel, muzzleSprite } from './weapons3d.js';
import { getPickaxe, ROYALE_WEAPONS, ROYALE_CONSUMABLES } from './royale_data.js';

/** royale id -> model id of the arsenal */
export const MODEL_OF = { pump: 'shotgun', rocket: 'rpg' };
export const modelId = (id) => MODEL_OF[id] || id;

const V = () => new THREE.Vector3();
const _p = V();
const _q = V();
const _pole = V();
const _m = new THREE.Matrix4();
const BOT_ARM = { up: 0.36, low: 0.43, bend0: 0.06 };
const lerp = THREE.MathUtils.lerp;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

/** right hand of the rig: people are mirrored, animatronics are not */
export function makePoser(root, r, human) {
  const R = human ? { sh: r.armRSh, el: r.armREl } : { sh: r.armLSh, el: r.armLEl };
  const L = human ? { sh: r.armLSh, el: r.armLEl } : { sh: r.armRSh, el: r.armREl };
  const gun = new THREE.Group(); // two-handed things, placed in body space
  gun.rotation.order = 'YXZ';
  root.add(gun);
  const hand = new THREE.Group(); // things carried by the right fist
  if (human) gripFrame(hand);
  else {
    hand.position.set(0, -0.42, 0.035);
    hand.rotation.set(Math.PI / 2 - 0.25, Math.PI, 0, 'XYZ');
  }
  R.el?.add(hand);
  return { root, r, human, R, L, gun, hand, dims: human ? undefined : BOT_ARM, k: human ? 1 : 1.12, key: null, kind: '', info: null, model: null, aim: 0, reloadK: 0, legYaw: 0, lean: 0, gait: 0, phase: Math.random() * 6, air: 0, lx: 0, lz: 0, vf: 0, vs: 0, swing: 0 };
}

let paper = null;
function blueprint() {
  if (!paper) {
    const g = new THREE.Group();
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 96;
    const x = c.getContext('2d');
    x.fillStyle = '#1d5fb8';
    x.fillRect(0, 0, 128, 96);
    x.strokeStyle = 'rgba(255,255,255,.25)';
    for (let i = 8; i < 128; i += 10) x.strokeRect(i, -2, 0.5, 100), x.strokeRect(-2, i, 132, 0.5);
    x.strokeStyle = '#fff';
    x.lineWidth = 2.4;
    x.strokeRect(24, 40, 52, 40);
    x.beginPath();
    x.moveTo(18, 42);
    x.lineTo(50, 14);
    x.lineTo(82, 42);
    x.moveTo(42, 80);
    x.lineTo(42, 58);
    x.lineTo(58, 58);
    x.lineTo(58, 80);
    x.moveTo(94, 20);
    x.lineTo(94, 80);
    x.stroke();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(0.42, 0.31, 10, 1);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.05 * Math.cos(p.getX(i) * 7.4) - 0.04);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.8 }));
    m.rotation.set(-0.9, Math.PI, 0);
    g.add(m);
    paper = g;
  }
  return paper.clone(true);
}

/** key: '' | 'pk:<id>' | 'it:<id>' | 'build' | '<weapon>:<rarity>[:<livery>]' */
export function holdItem(P, key, TEX) {
  if (P.key === key) return;
  P.key = key;
  P.gun.clear();
  P.hand.clear();
  P.kind = '';
  P.info = null;
  P.model = null;
  P.flash = null;
  if (!key) return;
  if (key === 'build') {
    P.kind = 'build';
    P.gun.add(blueprint());
    return;
  }
  const [a, b, liv] = key.split(':');
  if (a === 'pk') {
    P.kind = 'pick';
    P.hand.add(pickaxeModel(getPickaxe(b)));
    return;
  }
  const item = a === 'it';
  const id = item ? b : a;
  if (!item && !ROYALE_WEAPONS[id]) return;
  if (item && !ROYALE_CONSUMABLES[id]) return;
  const info = (P.info = weaponInfo(modelId(id)));
  const model = (P.model = weaponModel(modelId(id), { livery: liv || null, TEX }));
  if (item) {
    P.kind = 'item';
    P.hand.add(model);
  } else if (info.melee) {
    P.kind = 'melee';
    P.hand.add(model);
  } else {
    P.kind = info.left && info.part !== 'pistol' ? (info.bow ? 'bow' : info.part === 'rpg' ? 'rpg' : 'rifle') : 'pistol';
    P.gun.add(model);
    if (info.muzzle && !info.bow && info.part !== 'taser') {
      P.flash = muzzleSprite(info.part === 'pistol' ? 0.3 : 0.5);
      P.flash.position.set(0, info.muzzle[0], -info.muzzle[1] - 0.05);
      P.flash.visible = false;
      P.gun.add(P.flash);
    }
  }
}

/** muzzle in world space (null when nothing is aimed) */
export function muzzleWorld(P, out) {
  if (!P?.info?.muzzle || !P.gun.children.length) return null;
  return P.gun.localToWorld(out.set(0, P.info.muzzle[0], -P.info.muzzle[1]));
}

const HOLD = {
  // fist from the right shoulder (right, up, forward), barrel yaw/roll at rest and aiming
  rifle: { rest: [-0.05, -0.2, 0.25], aim: [-0.085, -0.045, 0.27], ry: 0.34, rx: -0.24, rz: 0.1 },
  bow: { rest: [-0.16, -0.12, 0.42], aim: [-0.19, -0.02, 0.5], ry: 0.2, rx: -0.12, rz: -0.35 },
  rpg: { rest: [-0.04, -0.06, 0.2], aim: [-0.04, -0.03, 0.2], ry: 0.08, rx: -0.03, rz: 0 },
  pistol: { rest: [-0.14, -0.22, 0.36], aim: [-0.18, -0.04, 0.5], ry: 0.22, rx: -0.3, rz: 0 },
  build: { rest: [-0.18, -0.24, 0.36], aim: [-0.18, -0.22, 0.38], ry: 0, rx: 0, rz: 0 },
};

/**
 * One frame. s: { phase, moving, sprint, crouch, knocked, onGround, vy, pitch, aim (0..1), fireAt, reload (0..1 or 0), use, now, dt, x, z, yaw, veh, bike }
 * Returns the vertical offset of the body.
 */
export function animateBody(P, s) {
  const { r, R, L, dims, k } = P;
  const { now, dt } = s;
  const pel = r.pelvis;
  const T = r.torso;
  if (!T) return 0;
  // velocity seen from the body
  const ix = 1 / Math.max(dt, 1e-3);
  const dx = (s.x - P.lx) * ix;
  const dz = (s.z - P.lz) * ix;
  P.lx = s.x;
  P.lz = s.z;
  const sp = Math.hypot(dx, dz);
  const ok = sp < 14;
  const cy = Math.cos(s.yaw);
  const sy = Math.sin(s.yaw);
  P.vf = damp(P.vf, ok ? -dx * sy - dz * cy : 0, 10, dt);
  P.vs = damp(P.vs, ok ? dx * cy - dz * sy : 0, 10, dt);
  const ground = s.phase === 'ground' && !s.knocked;
  const speed = Math.hypot(P.vf, P.vs);
  P.gait = damp(P.gait, ground && s.onGround !== false && speed > 0.5 ? Math.min(1.25, speed / 5) : 0, 12, dt);
  P.air = damp(P.air, ground && s.onGround === false ? 1 : 0, 14, dt);
  const back = P.vf < -0.4 ? -1 : 1;
  // legs turn towards where we go, the chest keeps aiming
  let ly = speed > 0.6 && ground ? Math.atan2(-P.vs * back, Math.abs(P.vf) + 0.001) : 0;
  ly = Math.max(-1.05, Math.min(1.05, ly));
  P.legYaw = damp(P.legYaw, ly, 10, dt);
  P.phase += dt * back * (4.2 + speed * 1.25) * (P.gait > 0.02 ? 1 : 0);
  const mir = P.human ? -1 : 1; // the players' rig is mirrored
  const g = P.gait;
  const run = Math.max(0, Math.min(1, (speed - 5.4) / 1.6));
  const amp = (0.52 + run * 0.28) * g * (s.crouch ? 0.7 : 1);
  const crouch = (P.cr = damp(P.cr || 0, s.crouch && ground ? 1 : 0, 12, dt));
  let drop = 0;
  if (pel) {
    pel.rotation.y = P.legYaw * mir;
    pel.rotation.x = 0;
    pel.rotation.z = 0;
  }
  const leg = (hip, knee, ph) => {
    if (!hip) return;
    const c = Math.cos(ph);
    const w = Math.sin(ph);
    // stance: straight; swing: knee folds and comes forward
    hip.rotation.set(-w * amp - 0.16 * g * run - crouch * 0.95 + P.air * (ph > P.phase + 1 ? 0.15 : -0.75), 0, 0);
    if (knee) knee.rotation.set(Math.max(0, c) * (1.05 + run * 0.5) * g + 0.1 * g + crouch * 1.55 + P.air * (ph > P.phase + 1 ? 0.75 : 1.15), 0, 0);
  };
  const fall = s.phase === 'fall';
  const glide = s.phase === 'glide';
  if (s.veh) {
    const b = s.bike;
    for (const [h, q] of [[r.legLHip, r.legLKnee], [r.legRHip, r.legRKnee]]) {
      h?.rotation.set(b ? -0.95 : -1.45, 0, 0);
      q?.rotation.set(b ? 1.5 : 1.2, 0, 0);
    }
    if (pel) pel.rotation.set(0, 0, 0);
    T.rotation.set(b ? 0.45 : 0.02, 0, 0);
    r.head?.rotation.set(b ? -0.35 : 0, 0, 0);
    for (const [A, sx] of [[R, -1], [L, 1]]) armTo(P, A, _p.set(sx * (b ? 0.27 : 0.17), (b ? 1.22 : 1.24) * k, (b ? 0.52 : 0.46) * k), sx);
    P.gun.visible = P.hand.visible = false;
    return 0;
  }
  if (fall || glide) {
    const w = Math.sin(now * 0.005) * 0.08;
    for (const [h, q, i] of [[r.legLHip, r.legLKnee, 1], [r.legRHip, r.legRKnee, -1]]) {
      h?.rotation.set(fall ? 0.35 + w * i : 0.12 + w * i, 0, i * 0.18);
      q?.rotation.set(fall ? 0.75 - w * i : 0.35, 0, 0);
    }
    T.rotation.set(fall ? -0.25 : 0.05, 0, 0);
    r.head?.rotation.set(fall ? -0.5 : -0.1, 0, 0);
    for (const A of [R, L]) {
      const i = A.sh.position.x > 0 ? 1 : -1;
      A.sh.quaternion.identity();
      A.sh.rotation.set(fall ? -0.5 : -2.95, 0, i * (fall ? 1.25 + w : 0.32));
      A.el.rotation.set(fall ? -0.7 : -0.12, 0, 0);
    }
    P.gun.visible = P.hand.visible = false;
    return 0;
  }
  P.gun.visible = P.hand.visible = !s.knocked;
  leg(r.legLHip, r.legLKnee, P.phase);
  leg(r.legRHip, r.legRKnee, P.phase + Math.PI);
  const bob = Math.abs(Math.sin(P.phase)) * 0.055 * g;
  drop = bob - crouch * 0.4 * k;
  const breath = Math.sin(now * 0.0021) * 0.012;
  const gunKind = P.kind;
  const two = !!HOLD[gunKind];
  P.aim = damp(P.aim, two ? Math.max(s.aim ? 1 : 0, now - (s.fireAt || 0) < 900 ? 1 : 0, run > 0.5 ? 0 : 0.35) : 0, 13, dt);
  const twist = two ? 0.42 * (gunKind === 'pistol' ? 0.5 : 1) : 0;
  // chest: faces the aim whatever the hips do; right shoulder a little back
  T.rotation.set(0.04 + run * 0.2 + crouch * 0.28 + breath + (two ? -s.pitch * 0.3 : -s.pitch * 0.12), (-P.legYaw - twist * 0.6) * mir + Math.sin(P.phase) * 0.1 * g * (two ? 0.35 : 1), 0, 'YXZ');
  r.head?.rotation.set(-0.03 - run * 0.15 - crouch * 0.24 - s.pitch * 0.55, twist * 0.6 * mir, 0, 'YXZ');
  if (s.knocked) {
    for (const [h, q, i] of [[r.legLHip, r.legLKnee, 1], [r.legRHip, r.legRKnee, -1]]) {
      h?.rotation.set(-1.35 + Math.sin(now * 0.006) * 0.25 * i * (s.moving ? 1 : 0), 0, 0);
      q?.rotation.set(1.5, 0, 0);
    }
    if (pel) pel.rotation.set(1.15, 0, 0);
    r.head?.rotation.set(-0.8, 0, 0);
    for (const A of [R, L]) {
      const i = A.sh.position.x > 0 ? 1 : -1;
      A.sh.quaternion.identity();
      A.sh.rotation.set(-1.25 + Math.sin(now * 0.006) * 0.3 * i * (s.moving ? 1 : 0), 0, 0);
      A.el.rotation.set(-0.15, 0, 0);
    }
    return -0.42 * k;
  }
  if (two) {
    const H = HOLD[gunKind];
    const a = P.aim;
    const sh = shoulder(P, R, _q);
    const pit = s.pitch * (0.4 + 0.6 * a);
    const since = now - (s.fireAt || -1e9);
    const kick = since < 160 ? 1 - since / 160 : 0;
    const ox = lerp(H.rest[0], H.aim[0], a) * k;
    const oy = lerp(H.rest[1], H.aim[1], a) * k;
    const oz = (lerp(H.rest[2], H.aim[2], a) - kick * 0.05) * k;
    const c = Math.cos(pit);
    const n = Math.sin(pit);
    // body space: right is -x, forward is +z
    P.gun.position.set(sh.x - ox, sh.y + oy * c + oz * n, sh.z + oz * c - oy * n);
    const down = run * (1 - a);
    P.gun.rotation.set(pit + (H.rx - down * 0.35) * (1 - a) + kick * 0.05, Math.PI + (H.ry + down * 0.4) * (1 - a), H.rz * (1 - a));
    P.gun.updateMatrix();
    armTo(P, R, P.gun.position, -1, 0.55);
    const rel = s.reload || 0;
    if (gunKind === 'build') {
      P.gun.position.x -= 0.0;
      _p.set(-0.2, 0, 0).applyMatrix4(P.gun.matrix);
      armTo(P, L, _p, 1);
      _p.set(0.2, 0, 0).applyMatrix4(P.gun.matrix);
      armTo(P, R, _p, -1);
    } else {
      const f = P.info.left || [-0.012, -0.03, 0.02];
      let back2 = 0;
      let dn = 0;
      if (rel > 0) {
        const w = Math.sin(Math.min(1, (rel % 0.5) * 2) * Math.PI);
        back2 = w * 0.16;
        dn = w * 0.2;
      }
      const pump = P.info.part === 'shotgun' && since < 620 && since > 160 ? Math.sin(((since - 160) / 460) * Math.PI) * 0.09 : 0;
      if (P.model?.userData.parts.shotgun_pump) P.model.userData.parts.shotgun_pump.position.z = pump;
      _p.set(f[0], f[1] - dn, -f[2] + back2 + pump).applyMatrix4(P.gun.matrix);
      armTo(P, L, _p, 1);
    }
    if (P.flash) {
      const on = since < 55;
      P.flash.visible = on;
      if (on) {
        P.flash.material.opacity = 1;
        P.flash.material.rotation = now % 6;
      }
    }
    return drop;
  }
  // one hand: pickaxe, melee, items; both arms swing with the step
  const swing = Math.sin(P.phase) * g;
  const free = (A, i) => {
    A.sh.quaternion.identity();
    A.sh.rotation.set(-0.06 + i * swing * (0.55 + run * 0.35), 0, (A.sh.position.x > 0 ? 1 : -1) * (0.07 + run * 0.06));
    A.el.rotation.set(-0.28 - run * 1.0 - Math.max(0, i * swing) * 0.3, 0, 0);
  };
  free(L, 1);
  free(R, -1);
  const since = now - (s.fireAt || -1e9);
  if (P.kind === 'pick' || P.kind === 'melee') {
    const jab = P.kind === 'melee' && !P.info.long;
    const D = jab ? 330 : 470;
    // shoulder carry
    if (!(since < D)) {
      if (P.kind === 'pick' || P.info?.long) {
        const sh = shoulder(P, R, _q);
        _p.set(sh.x - 0.06, sh.y - 0.3 * k + breath, sh.z + 0.2 * k);
        armTo(P, R, _p, -1, 0.5);
      }
    } else {
      const u = since / D;
      const up = u < 0.32 ? u / 0.32 : Math.max(0, 1 - (u - 0.32) / 0.2);
      const hit = u < 0.32 ? 0 : Math.min(1, (u - 0.32) / 0.22) * (u > 0.75 ? 1 - (u - 0.75) / 0.25 : 1);
      T.rotation.y += (up * 0.5 - hit * 0.65) * -mir;
      T.rotation.x += -up * 0.12 + hit * 0.28;
      const sh = shoulder(P, R, _q);
      if (jab) _p.set(sh.x + 0.05 * hit, sh.y - 0.1 - s.pitch * -0.2 * hit, sh.z + (0.22 + 0.42 * hit) * k);
      else _p.set(sh.x - 0.12 * up + 0.34 * hit, sh.y + (0.42 * up - 0.3 * hit + s.pitch * 0.35 * hit) * k, sh.z + (0.12 + 0.44 * hit) * k);
      armTo(P, R, _p, -1, 0.4);
    }
  } else if (P.kind === 'item') {
    const sh = shoulder(P, R, _q);
    const u = s.use || 0;
    const drink = u > 0 ? Math.min(1, u * 5) : 0;
    if (since < 350) {
      const w = Math.sin((since / 350) * Math.PI);
      _p.set(sh.x, sh.y + 0.3 * w, sh.z + 0.1 + 0.4 * (since / 350));
    } else _p.set(sh.x + 0.06 + 0.1 * drink, sh.y - (0.22 - drink * 0.32) * k, sh.z + (0.34 - drink * 0.1) * k);
    armTo(P, R, _p, -1, 0.5);
  }
  return drop;
}

/** shoulder joint in body space */
function shoulder(P, A, out) {
  P.root.updateWorldMatrix(true, false);
  A.sh.parent.updateWorldMatrix(true, false);
  A.sh.getWorldPosition(out);
  return P.root.worldToLocal(out);
}
/** put a fist on a point of the body space; sx: -1 right arm, 1 left arm */
function armTo(P, A, point, sx, out = 0.35) {
  const par = A.sh.parent;
  par.updateWorldMatrix(true, false);
  _m.copy(par.matrixWorld).invert().multiply(P.root.matrixWorld);
  const t = V().copy(point).applyMatrix4(_m);
  _pole.set(sx * out, -1, -0.35).transformDirection(_m);
  reachArm(A.sh, A.el, t, _pole, P.dims);
}
export { HAND };
