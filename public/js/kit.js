// ============================================================================
// CALVANICO KIT — loads the Blender-made GLB models and turns them into cheap
// game meshes. Every model is split in named zones ("main", "metal", "glow"...);
// a composed object is ONE mesh with one shared material: the zone colours and
// their shine are written per vertex, so liveries and outfits cost no draw call.
// ============================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const VER = '20261224c';
const base = new URL('../assets/models/', import.meta.url);
const loading = new Map();
const ready = new Map();
let loader = null;

/** Promise of a Map: part name -> [{ zone, pos, nor, col, idx, skin, wgt, joints }] */
export function loadKit(name) {
  if (loading.has(name)) return loading.get(name);
  const go = async (tries) => {
    loader = loader || new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    try {
      const gltf = await loader.loadAsync(new URL(`${name}.glb?v=${VER}`, base).href);
      const parts = unpack(gltf.scene);
      ready.set(name, parts);
      return parts;
    } catch (e) {
      if (tries <= 0) {
        loading.delete(name); // a later call may try again
        throw e;
      }
      await new Promise((r) => setTimeout(r, 900));
      return go(tries - 1);
    }
  };
  const p = go(3);
  p.catch(() => {});
  loading.set(name, p);
  return p;
}
export const kitNow = (name) => ready.get(name) || null;
export const whenKits = (...names) => Promise.all(names.map(loadKit));

function unpack(scene) {
  scene.updateMatrixWorld(true);
  const out = new Map();
  const M = new THREE.Matrix4();
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    // undo the quantisation: skinned meshes carry it in the inverse bind matrices
    if (o.isSkinnedMesh) M.multiplyMatrices(o.skeleton.bones[0].matrixWorld, o.skeleton.boneInverses[0]);
    else M.copy(o.matrixWorld);
    const n3 = new THREE.Matrix3().getNormalMatrix(M);
    const P = g.attributes.position;
    const N = g.attributes.normal;
    const C = g.attributes.color;
    const n = P.count;
    const pos = new Float32Array(n * 3);
    const nor = new Int8Array(n * 4);
    const col = new Uint8Array(n * 3).fill(255);
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(M).toArray(pos, i * 3);
      v.fromBufferAttribute(N, i).applyMatrix3(n3).normalize();
      nor[i * 4] = Math.round(v.x * 127);
      nor[i * 4 + 1] = Math.round(v.y * 127);
      nor[i * 4 + 2] = Math.round(v.z * 127);
      if (C) {
        col[i * 3] = C.getX(i) * 255;
        col[i * 3 + 1] = C.getY(i) * 255;
        col[i * 3 + 2] = C.getZ(i) * 255;
      }
    }
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    const rec = { zone: m.name, base: m.color, pos, nor, col, idx: g.index ? new Uint32Array(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i) };
    if (o.isSkinnedMesh) {
      const S = g.attributes.skinIndex;
      const W = g.attributes.skinWeight;
      rec.joints = o.skeleton.bones.map((b) => b.name);
      rec.skin = new Uint8Array(n * 4);
      rec.wgt = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        const w = [W.getX(i), W.getY(i), W.getZ(i), W.getW(i)];
        const s = w[0] + w[1] + w[2] + w[3] || 1;
        rec.skin.set([S.getX(i), S.getY(i), S.getZ(i), S.getW(i)], i * 4);
        for (let k = 0; k < 4; k++) rec.wgt[i * 4 + k] = w[k] / s;
      }
    }
    // several materials on one Blender object arrive as children of a named group
    const host = o.parent && o.parent.isGroup && o.name.startsWith(o.parent.name) && o.parent !== scene ? o.parent.name : o.name;
    if (!out.has(host)) out.set(host, []);
    out.get(host).push(rec);
  });
  return out;
}

// zone -> [roughness, metalness, glow, cloth weave]
export const SURF = {
  skin: [0.56, 0, 0, 0], hair: [0.62, 0, 0, 0], eyew: [0.18, 0, 0, 0], iris: [0.12, 0, 0, 0], pupil: [0.06, 0, 0, 0],
  main: [0.86, 0, 0, 1], accent: [0.8, 0, 0, 0.8], dark: [0.66, 0.05, 0, 0.35], metal: [0.32, 0.92, 0, 0], gold: [0.28, 0.95, 0, 0], white: [0.8, 0, 0, 0.6],
  red: [0.7, 0, 0, 0.5], pants: [0.9, 0, 0, 1], pants2: [0.86, 0, 0, 1], shoe: [0.55, 0, 0, 0.2], shoe2: [0.6, 0, 0, 0.2], sole: [0.85, 0, 0, 0], glow: [0.4, 0, 1, 0],
  glass: [0.06, 0.55, 0, 0], clear: [0.05, 0.1, 0, 0], bone: [0.5, 0, 0, 0], wood: [0.6, 0, 0, 0], fur: [0.98, 0, 0, 1], leather: [0.6, 0, 0, 0.3], pink: [0.55, 0, 0, 0],
  blue: [0.7, 0, 0, 0.7], purple: [0.7, 0, 0, 0.6], green: [0.3, 0, 1, 0], yellow: [0.42, 0.25, 0, 0], wrap: [0.42, 0.25, 0, 0], steel: [0.3, 0.95, 0, 0], polymer: [0.62, 0.05, 0, 0],
  rubber: [0.92, 0, 0, 0], paint: [0.24, 0.35, 0, 0], chrome: [0.1, 1, 0, 0], lamp: [0.2, 0, 1, 0], brake: [0.3, 0, 0.7, 0], plastic: [0.5, 0, 0, 0],
};
const DEF = [0.7, 0, 0, 0];
const _c = new THREE.Color();

let _mat = null;
/** one material for everything composed from the kit */
export function kitMaterial(opts = {}) {
  const make = (extra) => {
    const m = opts.coat
      ? new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: THREE.DoubleSide, clearcoat: 1, clearcoatRoughness: 0.05, ...extra })
      : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: THREE.DoubleSide, ...extra });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aSurf;\nvarying vec4 vSurf;\nvarying vec3 vRest;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf; vRest = position;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec4 vSurf;
varying vec3 vRest;
float kHash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
{
  float kw = fwidth(vRest.x) + fwidth(vRest.y) + fwidth(vRest.z);
  float kf = vSurf.w * (1. - smoothstep(.0012, .006, kw));
  if (kf > .01) { vec3 q = vRest * 620.; diffuseColor.rgb *= 1. + kf * (.13 * sin(q.x + q.y) * sin(q.y - q.z) + .10 * (kHash(floor(vRest * 430.)) - .5)); }
}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vSurf.z * 1.7;');
      // clear coat only on paint, not on tyres or steel
      if (opts.coat) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= (1. - step(.3, vSurf.x)) * step(.1, vSurf.y) * (1. - step(.75, vSurf.y));');
    };
    m.customProgramCacheKey = () => (opts.coat ? 'calvkit1c' : 'calvkit1');
    m.userData.shared = true;
    return m;
  };
  if (opts.own) return make(opts.extra || {});
  return (_mat = _mat || make({}));
}
let _glass = null;
export function kitGlass() {
  if (!_glass) {
    _glass = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.3, roughness: 0.04, metalness: 0.2, depthWrite: false, side: THREE.DoubleSide });
    _glass.userData.shared = true;
  }
  return _glass;
}

const linear = (hex) => (hex && hex.isColor ? hex : _c.set(hex).clone());

/**
 * Merge kit parts into one geometry.
 * list: [{ kit, part, colors:{zone:hex}, surf:{zone:[r,m,g,w]}, matrix, joint }]
 * jointNames: when given the result is skinned; rigid parts follow `joint` (matrix places them in rest space).
 * Returns { solid, glass } (either may be null).
 */
export function compose(list, { colors = {}, jointNames = null, glassZones = ['clear'], aux = null } = {}) {
  const jobs = [];
  for (const it of list) {
    const recs = kitNow(it.kit)?.get(it.part);
    if (!recs) continue;
    for (const r of recs) if (!it.only || it.only(r.zone)) jobs.push([it, r]);
  }
  const build = (sel) => {
    let nv = 0;
    let ni = 0;
    for (const [, r] of sel) {
      nv += r.pos.length / 3;
      ni += r.idx.length;
    }
    if (!nv) return null;
    const pos = new Float32Array(nv * 3);
    const nor = new Int8Array(nv * 4);
    const lin = new Float32Array(nv * 3); // colours are linear for the shader
    const srf = new Uint8Array(nv * 4);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const ski = jointNames ? new Uint8Array(nv * 4) : null;
    const wgt = jointNames ? new Uint8Array(nv * 4) : null;
    let v0 = 0;
    let i0 = 0;
    const v = new THREE.Vector3();
    const n3 = new THREE.Matrix3();
    for (const [it, r] of sel) {
      const n = r.pos.length / 3;
      const hex = it.colors?.[r.zone] ?? colors[r.zone];
      const c = hex != null ? linear(hex) : r.base;
      const s = it.surf?.[r.zone] || SURF[r.zone] || DEF;
      if (it.matrix) n3.getNormalMatrix(it.matrix);
      const flip = it.matrix && it.matrix.determinant() < 0;
      const map = jointNames && r.joints ? r.joints.map((j) => Math.max(0, jointNames.indexOf(j))) : null;
      const rigidJ = jointNames ? Math.max(0, jointNames.indexOf(it.joint)) : 0;
      for (let i = 0; i < n; i++) {
        const k = v0 + i;
        v.fromArray(r.pos, i * 3);
        if (it.matrix) v.applyMatrix4(it.matrix);
        v.toArray(pos, k * 3);
        if (it.matrix) {
          v.set(r.nor[i * 4], r.nor[i * 4 + 1], r.nor[i * 4 + 2]).applyMatrix3(n3).normalize();
          nor[k * 4] = v.x * 127;
          nor[k * 4 + 1] = v.y * 127;
          nor[k * 4 + 2] = v.z * 127;
        } else nor.set(r.nor.subarray(i * 4, i * 4 + 3), k * 4);
        lin[k * 3] = (c.r * r.col[i * 3]) / 255;
        lin[k * 3 + 1] = (c.g * r.col[i * 3 + 1]) / 255;
        lin[k * 3 + 2] = (c.b * r.col[i * 3 + 2]) / 255;
        srf[k * 4] = s[0] * 255;
        srf[k * 4 + 1] = s[1] * 255;
        srf[k * 4 + 2] = s[2] * 255;
        srf[k * 4 + 3] = s[3] * 255;
        if (ski) {
          if (map) {
            for (let q = 0; q < 4; q++) {
              ski[k * 4 + q] = map[r.skin[i * 4 + q]];
              wgt[k * 4 + q] = Math.round(r.wgt[i * 4 + q] * 255);
            }
          } else {
            ski[k * 4] = rigidJ;
            wgt[k * 4] = 255;
          }
        }
      }
      for (let i = 0; i < r.idx.length; i += 3) {
        idx[i0 + i] = r.idx[i] + v0;
        idx[i0 + i + 1] = r.idx[i + (flip ? 2 : 1)] + v0;
        idx[i0 + i + 2] = r.idx[i + (flip ? 1 : 2)] + v0;
      }
      v0 += n;
      i0 += r.idx.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    g.setAttribute('color', new THREE.BufferAttribute(lin, 3));
    g.setAttribute('aSurf', new THREE.BufferAttribute(srf, 4, true));
    if (ski) {
      g.setAttribute('skinIndex', new THREE.BufferAttribute(ski, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(wgt, 4, true));
    }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    if (aux) aux(g, sel);
    return g;
  };
  const isGlass = ([it, r]) => (it.glassZones || glassZones).includes(r.zone);
  return { solid: build(jobs.filter((j) => !isGlass(j))), glass: build(jobs.filter(isGlass)) };
}

/** ready-to-use group for one static model */
export function kitModel(kit, part, colors = {}, opts = {}) {
  const g = new THREE.Group();
  const add = () => {
    const { solid, glass } = compose([{ kit, part, colors, ...opts }], opts);
    if (solid) {
      const m = new THREE.Mesh(solid, kitMaterial());
      m.castShadow = opts.shadow !== false;
      m.receiveShadow = true;
      g.add(m);
    }
    if (glass) g.add(new THREE.Mesh(glass, kitGlass()));
    opts.onReady?.(g);
  };
  if (kitNow(kit)) add();
  else loadKit(kit).then(add, () => {});
  return g;
}
