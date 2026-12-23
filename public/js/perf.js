// ============================================================================
// PERFORMANCE LAYER — shared by lobby, game, GP and royale
//  * bakeJoints     a character made of ~100 small meshes becomes one mesh per
//                   joint and material (same look, same animation)
//  * LightBudget    only the N lights that matter are shaded; N is constant, so
//                   shaders are never recompiled while walking around
//  * setCheapShading  low / potato: no specular lobe and no bump lookups
// ============================================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------------------------------------------------------------------------
export function bakeJoints(root, skip = []) {
  const pins = new Set([root]);
  const seen = new Set();
  const scan = (v, depth) => {
    if (!v || typeof v !== 'object' || seen.has(v)) return;
    seen.add(v);
    if (v.isObject3D) {
      pins.add(v);
      return;
    }
    if (v.isMaterial || v.isTexture || v.isBufferGeometry) return;
    if (depth < 3) for (const x of Array.isArray(v) ? v : Object.values(v)) scan(x, depth + 1);
  };
  scan(root.userData, 0);
  const closed = new Set(skip.filter(Boolean));
  root.updateMatrixWorld(true);
  const buckets = new Map();
  const visit = (o, joint) => {
    if (closed.has(o) || (o !== root && !o.visible)) return;
    if (pins.has(o)) joint = o;
    for (const c of o.children) visit(c, joint);
    if (!o.isMesh || pins.has(o) || o.isInstancedMesh || o.isSkinnedMesh || o.children.length || Object.keys(o.userData).length) return;
    const m = o.material;
    if (!m || Array.isArray(m) || m.transparent || !o.geometry?.attributes?.position?.count) return;
    const k = `${joint.uuid}|${m.uuid}|${o.renderOrder}`;
    let b = buckets.get(k);
    if (!b) buckets.set(k, (b = { joint, m, list: [] }));
    b.list.push(o);
  };
  visit(root, root);
  const mat = new THREE.Matrix4();
  for (const b of buckets.values()) {
    if (b.list.length < 2) continue;
    const inv = new THREE.Matrix4().copy(b.joint.matrixWorld).invert();
    const geos = b.list.map((o) => {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'uv' && !(n === 'color' && b.m.vertexColors)) g.deleteAttribute(n);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.morphAttributes = {};
      return g.applyMatrix4(mat.multiplyMatrices(inv, o.matrixWorld));
    });
    const geo = mergeGeometries(geos, false);
    if (!geo) continue; // incompatible attributes: keep the originals
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, b.m);
    const f = b.list[0];
    mesh.castShadow = b.list.some((o) => o.castShadow);
    mesh.receiveShadow = b.list.some((o) => o.receiveShadow);
    mesh.renderOrder = f.renderOrder;
    mesh.frustumCulled = f.frustumCulled;
    for (const o of b.list) o.parent.remove(o);
    b.joint.add(mesh);
  }
  const prune = (o) => {
    for (let i = o.children.length - 1; i >= 0; i--) {
      const c = o.children[i];
      if (closed.has(c)) continue;
      prune(c);
      if (c.type === 'Group' && !c.children.length && !pins.has(c)) o.remove(c);
    }
  };
  prune(root);
  return root;
}

// ---------------------------------------------------------------------------
const _w = new THREE.Vector3();
const OFF_LAYER = 31;

export class LightBudget {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.points = 99;
    this.spots = 99;
    this.scanAt = -1e9;
    this.at = -1e9;
    this.lights = [];
    this.pinned = new Set(); // short flashes must never miss their frame
  }

  // `layers` is used instead of `visible`, which belongs to the game code
  _set(l, on) {
    const want = on ? 1 : 1 << OFF_LAYER;
    if (l.layers.mask !== want) l.layers.mask = want | 0;
  }

  update(now) {
    if (now - this.scanAt > 400) {
      this.scanAt = now;
      this.lights.length = 0;
      this.scene.traverseVisible((o) => {
        if (o.isPointLight || o.isSpotLight) this.lights.push(o);
      });
      this.at = -1e9;
    }
    if (now - this.at < 110) return;
    this.at = now;
    this._pick('isPointLight', this.points);
    this._pick('isSpotLight', this.spots);
  }

  _pick(flag, max) {
    const list = this.lights.filter((l) => l[flag]);
    if (list.length <= max) {
      for (const l of list) this._set(l, true);
      return;
    }
    const cam = this.camera.position;
    for (const l of list) {
      if (this.pinned.has(l) || l.castShadow) {
        l._rank = 1e9;
        continue;
      }
      _w.setFromMatrixPosition(l.matrixWorld);
      const d = _w.distanceTo(cam);
      const reach = l.distance || 40;
      // lights already on keep a small advantage: no flicker between two equals
      l._rank = l.intensity <= 0.001 ? -d : (l.intensity * reach * (l.layers.mask === 1 ? 1.35 : 1)) / (4 + Math.max(0, d - reach * 0.35) ** 2);
    }
    list.sort((a, b) => b._rank - a._rank);
    for (let i = 0; i < list.length; i++) this._set(list[i], i < max);
  }
}

// ---------------------------------------------------------------------------
const FULL = {
  spec: THREE.ShaderChunk.lights_physical_pars_fragment,
  maps: THREE.ShaderChunk.normal_fragment_maps,
};
const SPEC_LINE = 'reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );';
const BUMP_LINE = 'normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );';
let cheap = false;
// A torch held in the hand burns everything near the eye (your own weapon first): soften it there
{
  const C = THREE.ShaderChunk;
  const L = 'getSpotLightInfo( spotLight, geometryPosition, directLight );';
  if (!C.lights_fragment_begin.includes(L)) console.warn('spot light chunk changed');
  C.lights_fragment_begin = C.lights_fragment_begin.replace(L, `${L}\n\t\tdirectLight.color *= mix( 0.06, 1.0, smoothstep( 0.45, 2.4, length( geometryPosition ) ) );`);
}

const baseKey = THREE.Material.prototype.customProgramCacheKey;
THREE.Material.prototype.customProgramCacheKey = function () {
  return `${baseKey.call(this)}${cheap ? '|cheap' : ''}`;
};

export function setCheapShading(on, scene) {
  on = !!on;
  if (on === cheap) return;
  cheap = on;
  THREE.ShaderChunk.lights_physical_pars_fragment = on ? FULL.spec.replace(SPEC_LINE, 'reflectedLight.directDiffuse += irradiance * material.specularColor * 0.26;') : FULL.spec;
  THREE.ShaderChunk.normal_fragment_maps = on ? FULL.maps.replace(BUMP_LINE, '') : FULL.maps;
  const done = new Set();
  scene?.traverse((o) => {
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m || done.has(m) || !(m.isMeshStandardMaterial)) continue;
      done.add(m);
      m.needsUpdate = true;
    }
  });
}
