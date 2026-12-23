import { bevel } from './sculpt.js';
// ============================================================================
// CALVANICO ROYALE — 3D models: weapons, pickaxes, flying school bus, chests,
// ammo boxes, loot visuals with rarity beams, glider, storm wall, and
// animatronic LOD templates (rig-baked near model + fully merged far model).
// ============================================================================
import * as THREE from 'three';
import { RARITIES, ROYALE_WEAPONS, ROYALE_CONSUMABLES, AMMO_TYPES, getPickaxe } from './royale_data.js';
import { buildCalvanicoEntity, buildBlenderGuard } from './models.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { makeBatchMaterial } from './royale_batch.js';
import { kitMaterial, kitModel, kitNow } from './kit.js';
import { weaponModel, pickaxeModel, weaponInfo } from './weapons3d.js';
import { modelId } from './royale_pose.js';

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

// Every weapon, tool and item is a Blender model (kit "weapons")
export function buildWeaponMesh(weaponId, rarity = 0, livery = null, TEX = null) {
  return weaponModel(modelId(weaponId), { livery, TEX });
}
export function buildPickaxeMesh(pickId) {
  return pickaxeModel(getPickaxe(pickId));
}
export function buildConsumableMesh(itemId) {
  return weaponModel(itemId);
}
export function buildAmmoMesh(ammoType) {
  return kitModel('weapons', 'ammo_pile', { accent: AMMO_TYPES[ammoType]?.color || '#ffffff', main: AMMO_TYPES[ammoType]?.color || '#ffffff' });
}

const beamGeo = new THREE.CylinderGeometry(0.02, 0.16, 1.5, 10, 1, true).translate(0, 0.75, 0);
const discGeo = new THREE.CircleGeometry(0.46, 24).rotateX(-Math.PI / 2);
let softTex = null;
function soft(kind) {
  if (!softTex) {
    const mk = (f) => {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      f(c.getContext('2d'));
      return new THREE.CanvasTexture(c);
    };
    softTex = {
      up: mk((x) => {
        const g = x.createLinearGradient(0, 0, 0, 64);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(1, 'rgba(255,255,255,.85)');
        x.fillStyle = g;
        x.fillRect(0, 0, 64, 64);
      }),
      disc: mk((x) => {
        const g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
        g.addColorStop(0, 'rgba(255,255,255,.75)');
        g.addColorStop(0.7, 'rgba(255,255,255,.28)');
        g.addColorStop(0.86, 'rgba(255,255,255,.7)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = g;
        x.fillRect(0, 0, 64, 64);
      }),
    };
  }
  return softTex[kind];
}
const glowMats = RARITIES.map(() => null);
function rarityGlow(r) {
  if (!glowMats[r]) {
    const o = { color: RARITIES[r].glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false };
    glowMats[r] = [new THREE.MeshBasicMaterial({ ...o, map: soft('up'), opacity: 0.32 + r * 0.06 }), new THREE.MeshBasicMaterial({ ...o, map: soft('disc'), opacity: 0.55 })];
  }
  return glowMats[r];
}

// The thing itself, floating and turning over a disc of its rarity colour
export function buildLootVisual(item) {
  const root = new THREE.Group();
  const spin = new THREE.Group();
  const inner = item.kind === 'weapon' ? buildWeaponMesh(item.id) : item.kind === 'item' ? buildConsumableMesh(item.id) : item.kind === 'mat' ? buildMaterialMesh(item.id) : buildAmmoMesh(item.id);
  const rarity = item.kind === 'weapon' ? item.rarity : item.kind === 'item' ? ROYALE_CONSUMABLES[item.id]?.rarity || 0 : -1;
  spin.position.y = 0.45;
  if (item.kind === 'weapon') {
    const inf = weaponInfo(modelId(item.id));
    inner.position.z = inf.muzzle ? inf.muzzle[1] * 0.42 : 0;
    inner.scale.setScalar(inf.part === 'pistol' || inf.part === 'dagger' || inf.part === 'knuckles' ? 1.55 : 1.15);
    if (inf.long) inner.rotation.set(1.2, 0, 0);
    spin.rotation.x = 0;
  } else if (item.kind === 'item') inner.scale.setScalar(1.35);
  spin.add(inner);
  root.add(spin);
  root.userData.spin = spin;
  if (rarity >= 0) {
    const [bm, dm] = rarityGlow(rarity);
    const beam = new THREE.Mesh(beamGeo, bm);
    const disc = new THREE.Mesh(discGeo, dm);
    disc.position.y = 0.03;
    beam.renderOrder = disc.renderOrder = 3;
    beam.userData.shared = disc.userData.shared = true;
    root.add(beam, disc);
  }
  return root;
}

/** stacks of building material */
export function buildMaterialMesh(id) {
  const g = new THREE.Group();
  const mat = kitMaterial();
  const put = (w, h, d, x, y, z, ry, hex, rough, metal) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const n = geo.attributes.position.count;
    const c = new THREE.Color(hex);
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
    geo.setAttribute('aSurf', new THREE.BufferAttribute(new Uint8Array(n * 4).map((_, i) => [rough, metal, 0, id === 'wood' ? 90 : 0][i % 4]), 4, true));
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.castShadow = true;
    g.add(m);
  };
  for (let i = 0; i < 5; i++) {
    if (id === 'wood') put(0.11, 0.05, 0.6, (i % 3) * 0.13 - 0.13, -0.1 + (i > 2 ? 0.055 : 0), 0, i * 0.05, [0xb8824c, 0xa06f3e, 0xc9935c][i % 3], 200, 0);
    else if (id === 'stone') put(0.3, 0.13, 0.16, (i % 2) * 0.32 - 0.16, -0.08 + Math.floor(i / 2) * 0.14, 0, i * 0.12, [0x9b9a95, 0x8a8985, 0xaeaca6][i % 3], 220, 0);
    else put(0.42, 0.03, 0.34, 0, -0.1 + i * 0.036, 0, i * 0.18, [0x9fb0bd, 0x7f8f9d, 0xb3c2cd][i % 3], 80, 225);
  }
  return g;
}

let glowMat = null;
export function buildChestMesh() {
  const g = new THREE.Group();
  g.add(kitModel('weapons', 'chest'));
  const lid = kitModel('weapons', 'chest_lid');
  lid.position.set(0, 0.45, -0.26);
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

export function buildAmmoBoxMesh() {
  const g = new THREE.Group();
  g.add(kitModel('weapons', 'ammo_box', { accent: 0x22c55e }));
  const lid = kitModel('weapons', 'ammo_box_lid', { accent: 0x22c55e });
  lid.position.set(0, 0.25, -0.16);
  g.add(lid);
  g.userData.lid = lid;
  g.scale.setScalar(1.3);
  return g;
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
    const vc = g.attributes.aDet || g.attributes.aSurf ? g.attributes.color : null;
    const c = o.material.map && !vc ? averageColor(o.material) : o.material.color;
    n3.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(n3).normalize();
      nor.push(v.x, v.y, v.z);
      if (vc) col.push(vc.getX(i), vc.getY(i), vc.getZ(i));
      else col.push(c.r, c.g, c.b);
      det.push(0, vc && g.attributes.aDet ? g.attributes.aDet.getY(i) : 0, 0, 0);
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
  const far = cloneRig(near);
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
    pelvis: f('pelvis'),
  };
}

export function buildPlayerAvatar(TEX, name, skin, custom, squadHex, lite = false) {
  const g = buildBlenderGuard(TEX, name, false, false, skin || 'guard', false, custom || null, squadHex || null, { lite, torch: false });
  nameRigNodes(g, g.userData);
  return g;
}
/** both kits an animatronic or a player needs are in memory */
export const bodiesReady = (ai) => (ai ? !!kitNow('profs') : !!kitNow('people') && !!kitNow('gear'));
export { cloneRig };
export { RARITIES, ROYALE_WEAPONS };
