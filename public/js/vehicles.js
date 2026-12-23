// ============================================================================
// CALVANICO GP — the player's GT car and superbike, made in Blender (kit
// "vehicles"). Body, wing, exhaust and rider are composed into one mesh with
// one material; only wheels, fork and glass stay apart because they move.
// ============================================================================
import * as THREE from 'three';
import { compose, kitGlass, kitMaterial, kitNow, loadKit } from './kit.js';
import {
  VANTA_PAINTS, VANTA_WHEELS, VANTA_INTERIORS, VANTA_AERO_KITS, VANTA_POWER_TIERS,
  BIKE_PAINTS, BIKE_ENGINES, BIKE_TIRES, BIKE_SUSPENSIONS, BIKE_EXHAUSTS, sanitizeCarConfig, sanitizeBikeConfig,
} from './config.js';
import { buildCalvanicoEntity } from './models.js';
import { createNameplateSprite } from './racing_engine.js';

export const FRONT_AXLE = [0, 0.385, -0.88];
export const REAR_AXLE = [0, 0.4, 0.86];
const pick = (list, id) => list.find((x) => x.id === id) || list[0];
const paintSurf = (p) => [Math.max(0.16, Math.min(0.28, (p.roughness || 0.2) + 0.05)), Math.max(0.3, Math.min(0.6, (p.metalness || 0.5) * 0.7)), 0, 0];
const T = (x, y, z, sx = 1) => new THREE.Matrix4().makeTranslation(x, y, z).scale(new THREE.Vector3(sx, 1, 1));

let coat = null;
/** car paint with a clear coat, for the garage and the best quality */
const material = (tier) => (tier === 'high' ? (coat ||= kitMaterial({ own: true, coat: true })) : kitMaterial());

let geos = null;
const shared = () => (geos ||= {
  flame: new THREE.ConeGeometry(0.1, 1.05, 8).rotateX(Math.PI / 2),
  spark: new THREE.ConeGeometry(0.2, 1.2, 6).rotateX(Math.PI / 2),
  shield: new THREE.IcosahedronGeometry(2.6, 3),
});
let blob = null;
function shadowMat() {
  if (blob) return blob;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const x = c.getContext('2d');
  // soft edges without canvas filters: Safari has none
  for (let i = 0; i < 12; i++) {
    x.fillStyle = 'rgba(0,0,0,.16)';
    x.beginPath();
    x.roundRect(4 + i * 1.3, 5 + i * 1.3, 56 - i * 2.6, 118 - i * 2.6, 14);
    x.fill();
  }
  return (blob = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
}

/** what both vehicles share: shadow, shield, sparks, flames, name */
function dress(root, body, opts, { w, l, flames, flameHex, sparkX, sparkZ, plateY, shield }) {
  const g = shared();
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.55, l * 1.24).rotateX(-Math.PI / 2), shadowMat());
  shadow.position.y = 0.03;
  shadow.renderOrder = opts.showroom ? 2 : -1; // the garage floor is glassy and drawn first
  shadow.name = 'shadow';
  root.add(shadow);
  const shieldMesh = new THREE.Mesh(g.shield, new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }));
  shieldMesh.scale.set(shield[0], shield[1], shield[2]);
  shieldMesh.position.y = 0.8;
  shieldMesh.visible = false;
  root.add(shieldMesh);
  const add = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  const flameMat = add(flameHex || 0x38bdf8, 0.92);
  const exhaustFlames = flames.map((p) => {
    const f = new THREE.Mesh(g.flame, flameMat);
    f.position.set(p[0], p[1], p[2] + 0.5);
    f.visible = false;
    body.add(f);
    return f;
  });
  const sparkMat = add(0x38bdf8, 0.85);
  const driftSparks = [-1, 1].map((s) => {
    const m = new THREE.Mesh(g.spark, sparkMat);
    m.position.set(s * sparkX, 0.18, sparkZ);
    m.visible = false;
    root.add(m);
    return m;
  });
  let nameplate = null;
  if (opts.label) {
    nameplate = createNameplateSprite(opts.label, opts.labelColor || '#f8fafc');
    nameplate.position.set(0, plateY, 0);
    root.add(nameplate);
  }
  if (opts.scale && opts.scale !== 1) root.scale.setScalar(opts.scale);
  return { shieldMesh, exhaustFlames, flameMat, driftSparks, sparkMat, nameplate };
}

const mesh = (geo, mat, opts) => {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = !!opts.shadows;
  return m;
};
/** runs now when the models are here, otherwise as soon as they arrive */
const whenReady = (fn) => (kitNow('vehicles') ? fn() : loadKit('vehicles').then(fn, () => {}));

/** the professors drive with their own head, no helmet */
function professorHead(opts, parent, pos, scale, tilt = 0) {
  if (!opts.animatronicId || !opts.TEX) return;
  try {
    const h = buildCalvanicoEntity(opts.animatronicId, opts.TEX, false).userData.headGroup;
    h.removeFromParent();
    h.traverse((o) => { if (o.isLight) o.visible = false; });
    h.position.set(...pos);
    h.rotation.set(tilt, Math.PI, 0);
    h.scale.setScalar(scale);
    parent.add(h);
  } catch { /* the helmet is not worth a crash */ }
}

export function createVantaCarMesh(carConfig, opts = {}) {
  const cfg = sanitizeCarConfig(carConfig);
  const tier = opts.quality || 'medium';
  const lo = tier === 'potato' || tier === 'low' ? '_lo' : '';
  const paint = pick(VANTA_PAINTS, cfg.paint);
  const wheel = pick(VANTA_WHEELS, cfg.wheel);
  const trim = pick(VANTA_INTERIORS, cfg.interior);
  const aero = pick(VANTA_AERO_KITS, cfg.aero);
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);
  const wheels = [[-0.885, -1.42], [0.885, -1.42], [-0.89, 1.36], [0.89, 1.36]].map(([x, z], i) => {
    const w = new THREE.Group();
    w.position.set(x, 0.44, z);
    w.userData = { spinGroup: new THREE.Group(), isFront: i < 2 };
    w.add(w.userData.spinGroup);
    root.add(w);
    return w;
  });
  whenReady(() => {
    const kit = 'vehicles';
    const mat = material(tier);
    const colors = { main: paint.hex, accent: paint.accent || 0xe8e4da, leather: trim.cabinHex, stitch: trim.stitchHex };
    const surf = { main: paintSurf(paint), polymer: [0.42, 0.25, 0, 0], dark: [0.4, 0.1, 0, 0], clear: [0.06, 0.4, 0, 0] };
    const wing = { ducktail: 'aero_ducktail', time_attack: 'aero_ta' }[aero.wingStyle] || 'aero_gt';
    const list = [{ kit, part: `car_body${lo}`, surf }, { kit, part: wing + lo, surf }];
    if (!opts.empty) {
      const suit = { main: opts.suit || paint.hex, accent: 0xf2efe6 };
      list.push({ kit, part: `driver${lo}`, colors: suit });
      if (!opts.animatronicId) list.push({ kit, part: `driver_helmet${lo}`, colors: suit, surf });
    }
    for (const [x, z] of [[-1, -1.42], [1, -1.42], [-1, 1.36], [1, 1.36]]) {
      list.push({ kit, part: `car_cal${lo}`, matrix: T(x * 0.885, 0.44, z, x).multiply(new THREE.Matrix4().makeRotationX(z < 0 ? Math.PI : 0)) });
    }
    const { solid, glass } = compose(list, { colors, glassZones: tier === 'potato' ? [] : ['clear'] });
    chassis.add(mesh(solid, mat, opts));
    if (glass) chassis.add(new THREE.Mesh(glass, tintedGlass()));
    if (!opts.empty) professorHead(opts, chassis, [-0.33, 0.93, 0.21], 0.5);
    const rim = { metal: wheel.rimColor, accent: wheel.centerColor };
    const one = compose([{ kit, part: `whl_${wheel.spokeStyle}${lo}`, colors: rim }]).solid;
    wheels.forEach((w, i) => {
      const m = mesh(one, mat, opts);
      if (i % 2 === 0) m.rotation.y = Math.PI;
      w.userData.spinGroup.add(m);
    });
    opts.onReady?.(root);
  });
  const extra = dress(root, chassis, opts, {
    w: 2.1, l: 4.9, flames: [[-0.3, 0.5, 2.42], [0.3, 0.5, 2.42]], flameHex: pick(VANTA_POWER_TIERS, cfg.power).flameHex, sparkX: 0.95, sparkZ: 2.0, plateY: 2.3, shield: [0.72, 0.62, 1.12],
  });
  root.userData = { chassis, leanGroup: null, isBike: false, wheels, carConfig: cfg, ...extra };
  return root;
}

let tinted = null;
function tintedGlass() {
  if (!tinted) {
    tinted = kitGlass().clone();
    tinted.opacity = 0.62;
    tinted.metalness = 0.5;
    tinted.roughness = 0.05;
    tinted.side = THREE.FrontSide;
  }
  return tinted;
}

export function createSuperbikeMesh(bikeConfig, opts = {}) {
  const cfg = sanitizeBikeConfig(bikeConfig);
  const tier = opts.quality || 'medium';
  const lo = tier === 'potato' || tier === 'low' ? '_lo' : '';
  const paint = pick(BIKE_PAINTS, cfg.paint);
  const tires = pick(BIKE_TIRES, cfg.tires);
  const fork = pick(BIKE_SUSPENSIONS, cfg.suspension);
  const pipe = pick(BIKE_EXHAUSTS, cfg.exhaust).exhaustStyle;
  const root = new THREE.Group();
  const leanGroup = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(leanGroup);
  leanGroup.add(chassis);
  const wheels = [FRONT_AXLE, REAR_AXLE].map((p, i) => {
    const w = new THREE.Group();
    w.position.set(...p);
    w.userData = { spinGroup: new THREE.Group(), isFront: i === 0 };
    w.add(w.userData.spinGroup);
    leanGroup.add(w);
    return w;
  });
  whenReady(() => {
    const kit = 'vehicles';
    const mat = material(tier);
    const colors = { main: paint.hex, accent: paint.accent || 0xfde047 };
    const surf = { main: paintSurf(paint), polymer: [0.45, 0.2, 0, 0], clear: [0.06, 0.4, 0, 0] };
    const list = [{ kit, part: `bike_body${lo}`, surf }, { kit, part: `ex_${{ undertail: 'under', twin: 'twin' }[pipe] || 'side'}${lo}` }];
    if (!opts.showroomClean) {
      list.push({ kit, part: `rider${lo}`, surf: { main: [0.55, 0, 0, 0.2] } });
      if (!opts.animatronicId) list.push({ kit, part: `rider_helmet${lo}`, surf });
    }
    const { solid, glass } = compose(list, { colors, glassZones: tier === 'potato' ? [] : ['clear'] });
    chassis.add(mesh(solid, mat, opts));
    if (glass) chassis.add(new THREE.Mesh(glass, tintedGlass()));
    if (!opts.showroomClean) professorHead(opts, chassis, [0, 1.36, -0.33], 0.62, 0.1);
    const rim = { metal: tires.rimColor, accent: paint.accent || 0xfde047 };
    // the fork turns with the front wheel
    const forkGeo = compose([{ kit, part: `bike_fork${lo}`, surf, colors: { gold: fork.forkColor, red: tires.caliperColor }, matrix: T(-FRONT_AXLE[0], -FRONT_AXLE[1], -FRONT_AXLE[2]) }], { colors }).solid;
    wheels[0].add(mesh(forkGeo, mat, opts));
    ['f', 'r'].forEach((k, i) => wheels[i].userData.spinGroup.add(mesh(compose([{ kit, part: `bike_wheel_${k}${lo}`, colors: rim }]).solid, mat, opts)));
    opts.onReady?.(root);
  });
  const flames = { undertail: [[-0.05, 1.09, 0.98], [0.05, 1.09, 0.98]], twin: [[-0.22, 0.55, 0.7], [0.22, 0.55, 0.7]] }[pipe] || [[0.2, 0.55, 0.72]];
  const extra = dress(root, chassis, opts, {
    w: 0.6, l: 2.4, flames, flameHex: pick(BIKE_ENGINES, cfg.engine).flameHex, sparkX: 0.2, sparkZ: 1.25, plateY: 2.35, shield: [0.42, 0.6, 0.62],
  });
  root.userData = { chassis, leanGroup, isBike: true, wheels, bikeConfig: cfg, ...extra };
  return root;
}

/** raw geometry per colour zone, for the Royale street traffic: [geometry, zone, base colour, axle|null] */
export function bikeZones() {
  const parts = kitNow('vehicles');
  if (!parts) return null;
  const out = [];
  for (const [part, at] of [['bike_body_lo'], ['ex_side_lo'], ['bike_fork_lo'], ['bike_wheel_f_lo', FRONT_AXLE], ['bike_wheel_r_lo', REAR_AXLE]]) {
    for (const r of parts.get(part) || []) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(r.pos.slice(), 3));
      const n = new Float32Array(r.pos.length);
      for (let i = 0; i < n.length / 3; i++) for (let k = 0; k < 3; k++) n[i * 3 + k] = r.nor[i * 4 + k] / 127;
      g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
      g.setIndex(new THREE.BufferAttribute(r.idx.slice(), 1));
      if (at) g.translate(...at);
      out.push([g, r.zone, r.base.getHex(), at || null]);
    }
  }
  return out;
}
