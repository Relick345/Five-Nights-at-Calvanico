// ============================================================================
// CALVANICO GP: road, ground, light and weather. A circuit is a closed curve
// with height and banking; the ground is a height field cut around it, so the
// road can climb, cross valleys on pillars and go through rock. Buildings and
// props are the ones of the Royale island, written into the same big buffers
// but turned to follow the road. Scenery of each circuit: race_places.js.
// ============================================================================
import * as THREE from 'three';
import { ChunkBatcher, DET } from './royale_batch.js';
import { HouseMixin, PLANS, TILE } from './royale_houses.js';
import { RoyaleIsland } from './royale_world.js';
import { batchCar, CAR_PAINTS } from './royale_cars.js';
import { SURF_GLSL, surfaceUniforms, LAYER, FOLIAGE } from './surfaces.js';
import { cachedTree, bushGeometry, tuftGeometry, foliageMaterial, wind } from './flora.js';
import { groundMaterial } from './ground.js';
import { LampField, NIGHT_GLSL, nightUniforms, patchNight } from './nightlight.js';
import { mulberry32 } from './royale_data.js';
import { buildCalvanicoEntity } from './models.js';
import { createItemBoxMesh, createShockwaveRingMesh } from './racing_engine.js';
import { BOARD, ROWS, boardAtlas, hash2, noise, fbm, moverTrolley, blockWreck } from './race_kit.js';
import { PLACES, LOOKS } from './race_places.js';

const UP = new THREE.Vector3(0, 1, 0);
const sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const lerp = (a, b, k) => a + (b - a) * k;
const wrap = (t) => ((t % 1) + 1) % 1;
const inRange = (t, [a, b]) => (a <= b ? t >= a && t <= b : t >= a || t <= b);
// ---------------------------------------------------------------------------
/** ChunkBatcher that can write into a turned and moved frame; indoor faces are skipped */
class RoadBatch extends ChunkBatcher {
  constructor() {
    super();
    this.F = null;
  }

  _buf(layer, x, z) {
    if (layer === 'inner') return (this._trash ||= super._buf('inner', 1e5, 1e5));
    const f = this.F;
    return f ? super._buf(layer, f.x + x * f.c + z * f.s, f.z - x * f.s + z * f.c) : super._buf(layer, x, z);
  }

  _range(buf, start) {
    if (buf === this._trash) {
      buf.n = 0;
      buf.in = 0;
      return;
    }
    const f = this.F;
    if (!f) return;
    for (let i = start; i < buf.n; i++) {
      const p = i * 3;
      const x = buf.pos[p];
      const z = buf.pos[p + 2];
      buf.pos[p] = f.x + x * f.c + z * f.s;
      buf.pos[p + 1] += f.y;
      buf.pos[p + 2] = f.z - x * f.s + z * f.c;
      const q = i * 4;
      const a = buf.nor[q];
      const b = buf.nor[q + 2];
      buf.nor[q] = Math.round(a * f.c + b * f.s);
      buf.nor[q + 2] = Math.round(b * f.c - a * f.s);
    }
  }

  finish(group, o) {
    this.layers.inner.clear();
    const at = this.meshes.length;
    super.finish(group, o);
    if (o.lamps) for (let i = at; i < this.meshes.length; i++) o.lamps.bake(this.meshes[i].geometry, 0.06);
  }
}

// ---------------------------------------------------------------------------
const ROAD_FRAG = `
float rn1(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float rn(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(rn1(i), rn1(i+vec2(1,0)), f.x), mix(rn1(i+vec2(0,1)), rn1(i+vec2(1,1)), f.x), f.y); }
`;

/** asphalt with rubber, patches, cracks, painted lines, kerbs and puddles */
function roadMaterial({ std, detail, wet, night, lines, kerb, sky }) {
  const mat = std ? new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 }) : new THREE.MeshLambertMaterial();
  const lampU = { uLp: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) }, uLc: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) } };
  const mirror = wet > 0 && std && night;
  mat.userData.lamps = mirror ? lampU : null;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, surfaceUniforms, lampU);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aRoad;\nattribute vec2 aPos;\nvarying vec4 vRoad;\nvarying vec2 vRp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = aRoad; vRp = aPos;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec4 vRoad; varying vec2 vRp; float rdRough = 0.9; float rdPud = 0.0; vec2 rdN = vec2(0.0);
${detail ? SURF_GLSL : ''}${ROAD_FRAG}
${mirror ? 'uniform vec4 uLp[6]; uniform vec3 uLc[6];' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float lay = floor(vRoad.x + 0.5); float hw = vRoad.y; vec2 p = vRp; float al = abs(p.x);
  float big = rn(p * vec2(0.23, 0.06)); float mid = rn(p * vec2(0.9, 0.35) + 7.0);
  vec3 c; bool tar = lay > 3.5 && lay < 4.5; bool ker = lay > 39.5;
  if (ker) {
    float st = step(fract(p.y / 3.2), 0.5);
    c = mix(${kerb[0]}, ${kerb[1]}, st) * (0.62 + 0.38 * mid);
    rdRough = 0.55;
  } else {
    c = tar ? vec3(0.1, 0.101, 0.106) : lay > 15.5 && lay < 16.5 ? vec3(0.17, 0.155, 0.14) : lay > 6.5 && lay < 7.5 ? vec3(0.2, 0.135, 0.085) : lay > 0.5 && lay < 1.5 ? vec3(0.17, 0.12, 0.075) : vec3(0.3, 0.29, 0.27);
    ${detail ? `vec2 uv = p * surfM(lay); vec3 rt = texture(uSurfA, vec3(uv, lay)).rgb * 2.0; vec3 nt = texture(uSurfN, vec3(uv, lay)).xyz;
    c *= pow(rt, vec3(tar ? 1.2 : 1.6)); rdRough = nt.z; rdN = (vec2(nt.x, 1.0 - nt.y) * 2.0 - 1.0);` : ''}
    c *= 0.78 + 0.44 * big;
    if (tar) {
      // newer strips of tar, cracks, the dark line where everybody brakes
      vec2 cell = floor(vec2(p.x / 5.3 + 40.0, p.y / 17.0)); float patchy = step(0.86, rn1(cell));
      c = mix(c, vec3(0.062), patchy * 0.7);
      float cr = abs(rn(p * vec2(0.8, 0.5)) - 0.5) + 0.02 * rn(p * 9.0);
      c *= 1.0 - 0.55 * (1.0 - smoothstep(0.012, 0.022, cr)) * step(0.45, big);
      float rub = exp(-pow((al - hw * 0.24) / (hw * 0.17), 2.0)); 
      c *= 1.0 - rub * (0.26 + 0.2 * rn(vec2(p.x * 3.5, p.y * 0.05)));
      ${lines ? `float aw = max(fwidth(p.x), 0.012);
      float ed = 1.0 - smoothstep(0.09, 0.09 + aw, abs(al - (hw - 0.55)));
      float ce = (1.0 - smoothstep(0.08, 0.08 + aw, al)) * step(fract(p.y / 9.0), 0.4) * ${lines === 2 ? '0.0' : '1.0'};
      float ln = max(ed, ce) * (0.35 + 0.65 * smoothstep(0.25, 0.6, mid)) * (1.0 - smoothstep(0.35, 1.1, aw));
      c = mix(c, vec3(0.55, 0.54, 0.5), ln * 0.85);` : ''}
    }
    c = mix(c, vec3(0.12, 0.1, 0.075), smoothstep(hw - 1.5, hw + 0.4, al + mid * 0.8) * 0.55);
    ${wet > 0 ? `rdPud = smoothstep(${(0.68 - wet * 0.22).toFixed(2)}, ${(0.86 - wet * 0.2).toFixed(2)}, rn(p * vec2(0.17, 0.1) + 3.0) * 0.75 + mid * 0.25);
    c *= mix(0.72, 0.42, rdPud); rdRough = mix(rdRough * 0.45, 0.04, rdPud); rdN *= mix(0.7, 0.0, rdPud);` : ''}
  }
  diffuseColor.rgb *= c * vRoad.z;
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
${detail && std ? 'normal = surfN(normal, -vViewPosition, vRp, vec2(rdN.x, rdN.y), 0.8);' : ''}`);
    if (std) sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rdRough, 0.04, 1.0);');
    if (night) patchNight(sh);
    if (wet > 0) {
      // the sky in the puddles
      sh.uniforms.uSkyC = { value: new THREE.Color(sky) };
      sh.fragmentShader = sh.fragmentShader.replace('varying vec2 vRp;', 'varying vec2 vRp; uniform vec3 uSkyC;')
        .replace('#include <opaque_fragment>', `{ float fr = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.5); outgoingLight += uSkyC * fr * mix(0.28, 1.0, rdPud) * step(vRoad.x, 39.0) * step(0.5, vRoad.z); }
#include <opaque_fragment>`);
    }
    if (mirror) {
      // lamps mirrored in the wet road: long smeared streaks
      sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
{ vec3 V = normalize(cameraPosition - vNw); vec3 Nw = inverseTransformDirection(normal, viewMatrix); vec3 R = reflect(-V, normalize(mix(vec3(0.0, 1.0, 0.0), Nw, mix(0.35, 0.04, rdPud)))); vec3 s = vec3(0.0);
  for (int i = 0; i < 6; i++) { vec3 d = uLp[i].xyz - vNw; float L = length(d); vec3 e = d / L; vec2 hR = normalize(R.xz), hE = normalize(e.xz);
    float az = max(dot(hR, hE), 0.0); float el = abs(R.y - e.y);
    s += uLc[i] * uLp[i].w * pow(az, 700.0) * exp(-el * mix(3.5, 9.0, rdPud)) / (1.0 + L * 0.03); }
  reflectedLight.directSpecular += s * lampsOn() * mix(0.18, 0.7, rdPud) * step(vRoad.x, 39.0); }`);
    }
  };
  mat.customProgramCacheKey = () => `gproad|${std}|${detail}|${wet}|${night}|${lines}|${kerb.join()}`;
  return mat;
}

// flat pictures that lie on the road: start line, grid, boost arrows, mud, slicks
function decalMaterial(amb) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uT: { value: 0 }, uAmb: { value: new THREE.Color(amb) }, ...nightUniforms },
    vertexShader: `attribute vec4 aKind; attribute vec3 aGlow; varying vec3 vG; varying vec4 vK; varying vec2 vU; varying vec3 vNw;
#include <fog_pars_vertex>
void main(){ vG = aGlow; vK = aKind; vU = uv; vNw = position; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `uniform float uT; uniform vec3 uAmb; varying vec3 vG; varying vec4 vK; varying vec2 vU;
#include <fog_pars_fragment>
${NIGHT_GLSL}${ROAD_FRAG}
void main(){
  float k = vK.x; vec2 m = (vU - 0.5) * vK.yz; vec3 c = vec3(0.0); float a = 0.0; vec3 light = uAmb + headLight(vec3(0.0, 1.0, 0.0)) + vG * vG * 4.0 * lampsOn();
  if (k < 0.5) { vec2 q = floor(m / 0.7); c = mix(vec3(0.02), vec3(0.75), mod(q.x + q.y, 2.0)) * light; a = 0.94; }
  else if (k < 1.5) { float b = max(step(vK.y * 0.5 - 0.14, abs(m.x)), step(0.9, vU.y)); c = vec3(0.7) * light; a = b * 0.8 * smoothstep(0.2, 0.5, rn(m * 3.0)); }
  else if (k < 2.5) { float w = fract((m.y - abs(m.x) * 0.75) / 2.3 - uT * 1.6); float ar = smoothstep(0.42, 0.5, w) * (1.0 - smoothstep(0.86, 0.95, w)); float in1 = 1.0 - smoothstep(0.42, 0.47, abs(vU.x - 0.5));
    float rim = smoothstep(0.44, 0.47, abs(vU.x - 0.5)); c = mix(vec3(0.02, 0.05, 0.07), vec3(1.0, 0.62, 0.08) * 1.5, ar * in1) + rim * vec3(0.1, 0.65, 1.0); a = (0.5 + 0.5 * max(ar * in1, rim)) * smoothstep(0.0, 0.04, vU.y) * smoothstep(1.0, 0.96, vU.y); }
  else { float d = length(vU - 0.5) * 2.0 + (rn(m * 0.55 + vK.w) - 0.5) * 0.7 + (rn(m * 2.3) - 0.5) * 0.18; a = 1.0 - smoothstep(0.72, 0.86, d);
    if (k < 3.5) { float t = rn(vec2(m.x * 2.2, m.y * 0.35)); c = mix(vec3(0.075, 0.045, 0.022), vec3(0.17, 0.11, 0.06), t) * light; a *= 0.93; }
    else { vec3 V = normalize(cameraPosition - vNw); float f = pow(1.0 - max(V.y, 0.0), 3.0); float h = d * 7.0 + rn(m * 0.7) * 4.0; vec3 oil = 0.5 + 0.5 * cos(h + vec3(0.0, 2.1, 4.2)); c = vec3(0.01) + oil * (0.05 + 0.3 * f) * light + vec3(0.6, 0.75, 0.9) * f * 0.35; a *= 0.86; } }
  if (a < 0.02) discard;
  gl_FragColor = vec4(c, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
  });
}

// ---------------------------------------------------------------------------
export class RaceWorld {
  constructor(def, TEX, opts = {}) {
    this.trackDef = def;
    this.TEX = TEX;
    this.perfTier = this.quality = opts.quality || 'medium';
    this.isMobile = !!opts.isMobile;
    this.lowEnd = this.isMobile || this.quality === 'potato' || this.quality === 'low';
    this.activeRaceEntities = Array.isArray(opts.activeRaceEntities) ? opts.activeRaceEntities : [];
    this.group = new THREE.Group();
    this.group.name = 'race_world';
    this.roadWidth = def.roadWidth || 25;
    this.look = LOOKS[def.theme];
    this.rnd = mulberry32(def.level * 7919 + 13);
    this.batch = new RoadBatch();
    this.batch.lo = this.lowEnd;
    this.lamps = new LampField();
    this.halos = [];
    this.boards = [];
    this.trees = [];
    this.tufts = [];
    this.flats = [];
    this.rects = [];
    this.pits = [];
    this.tick = [];
    this.watchers = [];
    this.blackouts = [];
    // what the race logic reads
    this.boostPads = [];
    this.jumps = [];
    this.chasms = [];
    this.airRings = [];
    this.movingBarriers = [];
    this.staticBarriers = [];
    this.surfaceZones = [];
    this.itemBoxes = [];
    this.ambushers = [];
    this.startLights = [];
    this.boxBursts = [];
    // what the island builders expect
    this.structures = [];
    this.lootSpots = [];
    this.chestSpots = [];
    this.buildingRects = [];
    this.pieces = [];
    this._frame = null;

    this._plan();
    this._decals = { pos: [], uv: [], kind: [], idx: [] };
    this._buildGates();
    this._buildObstacles();
    PLACES[def.theme](this);
    this._buildEdges();
    this._buildTunnels();
    this._buildLamps();
    this._buildSky();
    this._buildGround();
    this._buildRoad();
    this._buildWater();
    this._buildBoards();
    this._buildTrees();
    this._buildTufts();
    this._finishDecals();
    const hi = this.quality === 'high' && !this.isMobile;
    this.batch.finish(this.group, { detail: this.quality !== 'potato', pbr: hi, night: true, shadows: !!this.shadows, lamps: this.lamps });
    this._buildHalos();
    this._buildWeather();
    this._buildItemBoxes();
    this._buildAmbushers();
  }

  // ---------------- the line of the road -----------------
  _plan() {
    const def = this.trackDef;
    const curve = new THREE.CatmullRomCurve3(def.waypoints.map(([x, z, h = 0]) => new THREE.Vector3(x, h, z)), true, 'catmullrom', 0.5);
    curve.arcLengthDivisions = 900;
    this.totalLength = curve.getLength();
    const M = (this.fineN = Math.round(this.totalLength / 3));
    const F = [];
    for (let i = 0; i < M; i++) {
      const p = curve.getPointAt(i / M);
      F.push({ t: i / M, x: p.x, y: p.y, z: p.z, hw: this.roadWidth / 2, id: 0, flag: 0 });
    }
    const dirs = (L, closed) => {
      const n = L.length;
      for (let i = 0; i < n; i++) {
        const a = L[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
        const b = L[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const l = Math.hypot(dx, dz) || 1;
        const s = L[i];
        s.tx = dx / l;
        s.tz = dz / l;
        s.rx = -s.tz;
        s.rz = s.tx;
        s.yaw = Math.atan2(-s.tx, -s.tz);
        s.sl = (b.y - a.y) / l;
      }
      for (let i = 0; i < n; i++) {
        const a = L[closed ? (i - 4 + n) % n : Math.max(0, i - 4)];
        const b = L[closed ? (i + 4) % n : Math.min(n - 1, i + 4)];
        L[i].k = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)) / 24; // > 0 turns left
      }
      const gain = def.bank || 2.2;
      for (let i = 0; i < n; i++) {
        let s = 0;
        let w = 0;
        for (let q = -9; q <= 9; q++) {
          const j = closed ? (i + q + n) % n : i + q;
          if (j < 0 || j >= n) continue;
          s += L[j].k * (10 - Math.abs(q));
          w += 10 - Math.abs(q);
        }
        L[i].bk = Math.max(-0.15, Math.min(0.15, (s / w) * gain));
      }
    };
    dirs(F, true);
    this.fine = F;
    for (const s of F) {
      if ((def.bridge || []).some((r) => inRange(s.t, r))) s.flag = 1;
      if ((def.tunnel || []).some((r) => inRange(s.t, r))) s.flag = 2;
    }
    for (const r of def.surf || []) for (const s of F) if (inRange(s.t, r)) s.lay = LAYER[r[2]];
    this.sampleCount = 420;
    this.samples = [];
    for (let i = 0; i < this.sampleCount; i++) this.samples.push(this.sampleAt(i / this.sampleCount));

    this.branches = [];
    (def.branches || []).forEach((b, bi) => {
      const c = new THREE.CatmullRomCurve3(b.points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.45);
      const len = c.getLength();
      const pts = [];
      const n = Math.round(len / 3);
      const ends = [b.points[0], b.points[b.points.length - 1]].map(([x, z]) => this.findClosestSample(x, z));
      for (let i = 0; i <= n; i++) {
        const p = c.getPointAt(i / n);
        pts.push({ t: i / n, x: p.x, z: p.z, y: 0, hw: b.width / 2, id: bi + 1, flag: 0 });
      }
      for (const s of pts) {
        // on the main road it lies on it, then it goes its own way
        const m = this.findClosestSample(s.x, s.z);
        const w = sm((m.dist - this.roadWidth * 0.5) / 26);
        const own = lerp(ends[0].sample.y, ends[1].sample.y, sm(s.t));
        s.y = lerp(this._hAt(m.sample, s.x, s.z), own, w);
      }
      dirs(pts, false);
      for (const s of pts) {
        const m = this.findClosestSample(s.x, s.z);
        const w = sm((m.dist - this.roadWidth * 0.5) / 26);
        s.bk = lerp(m.sample.bk * (m.sample.rx * s.rx + m.sample.rz * s.rz), 0, w);
        s.lay = b.surf ? LAYER[b.surf] : undefined;
      }
      const samples = [];
      for (let i = 0; i <= 56; i++) {
        const q = pts[Math.round((i / 56) * n)];
        samples.push({ ...q, f: i / 56 });
      }
      this.branches.push({ name: b.name || 'Bivio', width: b.width, length: len, samples, fine: pts, boostFracs: b.boostFracs || [], startMainIdx: ends[0].idx, endMainIdx: ends[1].idx });
    });

    // hash of every road point: distance queries for ground, trees and buildings
    this._cell = 32;
    this._road = new Map();
    for (const L of [F, ...this.branches.map((b) => b.fine)]) {
      for (const s of L) {
        const k = Math.floor(s.x / 32) * 4096 + Math.floor(s.z / 32);
        const m = this._road.get(k);
        if (m) m.push(s);
        else this._road.set(k, [s]);
      }
    }
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const s of F) {
      x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x);
      z0 = Math.min(z0, s.z); z1 = Math.max(z1, s.z);
    }
    this.bounds = { minX: x0, maxX: x1, minZ: z0, maxZ: z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, radius: Math.max(x1 - x0, z1 - z0) * 0.55 + 60 };
  }

  sampleAt(t) {
    const w = wrap(t);
    const f = w * this.fineN;
    const i = Math.floor(f) % this.fineN;
    const a = f - Math.floor(f);
    const p = this.fine[i];
    const q = this.fine[(i + 1) % this.fineN];
    const tx = lerp(p.tx, q.tx, a);
    const tz = lerp(p.tz, q.tz, a);
    const l = Math.hypot(tx, tz) || 1;
    return {
      t: w, x: lerp(p.x, q.x, a), y: lerp(p.y, q.y, a), z: lerp(p.z, q.z, a), tx: tx / l, tz: tz / l, rx: -tz / l, rz: tx / l,
      yaw: Math.atan2(-tx, -tz), sl: lerp(p.sl, q.sl, a), bk: lerp(p.bk, q.bk, a), k: lerp(p.k, q.k, a), flag: p.flag,
    };
  }

  /** height of the road plane of a sample at a point */
  _hAt(s, x, z) {
    const dx = x - s.x;
    const dz = z - s.z;
    return s.y + (dx * s.tx + dz * s.tz) * s.sl + Math.max(-15, Math.min(15, dx * s.rx + dz * s.rz)) * s.bk;
  }

  findClosestSample(x, z, hintIdx = -1) {
    const N = this.sampleCount;
    const S = this.samples;
    let best = 0;
    let bd = Infinity;
    if (hintIdx >= 0) {
      for (let o = -28; o <= 28; o++) {
        const i = (((hintIdx + o) % N) + N) % N;
        const d = (x - S[i].x) ** 2 + (z - S[i].z) ** 2;
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
    }
    if (bd >= 28 * 28) {
      bd = Infinity;
      for (let i = 0; i < N; i++) {
        const d = (x - S[i].x) ** 2 + (z - S[i].z) ** 2;
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
    }
    const s = S[best];
    return { idx: best, sample: s, dist: Math.sqrt(bd), lateral: (x - s.x) * s.rx + (z - s.z) * s.rz };
  }

  /** main circuit and short cuts, so cars slide from one into the other */
  findClosestRoad(x, z, hintIdx = -1) {
    const main = this.findClosestSample(x, z, hintIdx);
    let best = { onBranch: false, branchIdx: -1, mainIdx: main.idx, sample: main.sample, lateral: main.lateral, maxLat: this.roadWidth * 0.5 + 1.35, dist: main.dist };
    for (let bi = 0; bi < this.branches.length; bi++) {
      const br = this.branches[bi];
      let b = null;
      let bd = Infinity;
      for (const s of br.samples) {
        const d = (x - s.x) ** 2 + (z - s.z) ** 2;
        if (d < bd) {
          bd = d;
          b = s;
        }
      }
      const dist = Math.sqrt(bd);
      const lim = br.width * 0.5 + 1.25;
      if (dist < lim + 4.5 && (dist < main.dist || Math.abs(main.lateral) > this.roadWidth * 0.45) && (dist < best.dist || Math.abs(best.lateral) > best.maxLat)) {
        best = { onBranch: true, branchIdx: bi, branchName: br.name, mainIdx: main.idx, sample: b, lateral: (x - b.x) * b.rx + (z - b.z) * b.rz, maxLat: lim, dist };
      }
    }
    return best;
  }

  /** where a car stands: height of the road, pitch and roll for its heading */
  footing(x, z, yaw, hintIdx, out) {
    const s = this.near(x, z, 32)?.s || this.findClosestRoad(x, z, hintIdx).sample;
    out.y = this._hAt(s, x, z);
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const along = fx * s.tx + fz * s.tz;
    const cross = fx * s.rx + fz * s.rz;
    out.pitch = Math.atan(s.sl * along + s.bk * cross);
    out.roll = Math.atan(s.bk * along - s.sl * cross);
    out.flag = s.flag;
    return out;
  }

  groundY(x, z) {
    return this._hAt(this.near(x, z, 32)?.s || this.findClosestRoad(x, z).sample, x, z);
  }

  /** what the land around would be if the road had always been there */
  trend(x, z) {
    const g = (this._trend ||= new Map());
    const i = Math.floor(x / 48);
    const j = Math.floor(z / 48);
    const at = (a, b) => {
      const k = a * 4096 + b;
      let v = g.get(k);
      if (v === undefined) {
        let h = 0;
        let w = 0;
        for (let q = 0; q < this.fineN; q += 9) {
          const f = this.fine[q];
          const d = 1 / ((f.x - a * 48) ** 2 + (f.z - b * 48) ** 2 + 900);
          h += f.y * d * d;
          w += d * d;
        }
        g.set(k, (v = h / w));
      }
      return v;
    };
    const u = sm(x / 48 - i);
    const v = sm(z / 48 - j);
    return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v);
  }

  /** nearest road point; `not` = road id to leave out */
  near(x, z, max = 64, not = -1) {
    let b = null;
    let bd = max * max;
    const n = Math.ceil(max / 32);
    const i = Math.floor(x / 32);
    const j = Math.floor(z / 32);
    for (let a = -n; a <= n; a++) {
      for (let c = -n; c <= n; c++) {
        const m = this._road.get((i + a) * 4096 + j + c);
        if (m) for (const s of m) {
          if (s.id === not) continue;
          const d = (x - s.x) ** 2 + (z - s.z) ** 2;
          if (d < bd) {
            bd = d;
            b = s;
          }
        }
      }
    }
    return b ? { s: b, d: Math.sqrt(bd) } : null;
  }

  /** metres from the nearest edge of any road */
  gap(x, z, max = 64) {
    const r = this.near(x, z, max);
    return r ? r.d - r.s.hw : max;
  }

  // ---------------- frames -----------------
  _in(x, y, z, yaw, fn) {
    const p = this._frame;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const f = p
      ? { x: p.x + x * p.c + z * p.s, y: p.y + y, z: p.z - x * p.s + z * p.c, yaw: p.yaw + yaw }
      : { x, y, z, yaw };
    f.c = p ? Math.cos(f.yaw) : c;
    f.s = p ? Math.sin(f.yaw) : s;
    this._frame = this.batch.F = f;
    fn(f);
    this._frame = this.batch.F = p;
  }

  /** local axes: x = right of the driver, -z = ahead */
  at(t, lat, fn, turn = 0, y = 0) {
    const s = this.sampleAt(t);
    this._in(s.x + s.rx * lat, s.y + lat * s.bk + y, s.z + s.rz * lat, s.yaw + turn, () => fn(s));
  }

  /** beside the road: +z looks at the road, x runs along it. side 1 = right, -1 = left */
  side(t, side, dist, fn, turn = 0) {
    const s = this.sampleAt(t);
    const lat = side * (this.roadWidth / 2 + dist);
    this._in(s.x + s.rx * lat, s.y + side * (this.roadWidth / 2) * s.bk, s.z + s.rz * lat, s.yaw - (side * Math.PI) / 2 + turn, () => fn(s));
  }

  free(x, z, yaw, fn, y = null) {
    this._in(x, y ?? this.worldHeight(x, z), z, yaw, fn);
  }

  /** local point -> world */
  world(x, y, z) {
    const f = this._frame;
    return f ? [f.x + x * f.c + z * f.s, f.y + y, f.z - x * f.s + z * f.c] : [x, y, z];
  }

  heightAt(x, z) {
    if (!this._frame) return this.worldHeight(x, z);
    const p = this.world(x, 0, z);
    return this.worldHeight(p[0], p[2]) - this._frame.y;
  }

  // ---------------- building helpers used by the shared builders -----------------
  piece(kind, color, fn) {
    const p = { id: 0, ranges: [], boxes: [], kind };
    fn(p);
    return p;
  }

  addBox() {
    return {};
  }

  nearRoad(x, z, d) {
    const p = this.world(x, 0, z);
    return this.gap(p[0], p[2], 40) < d - 5;
  }

  signOn(idx, axis, a, y, face, out, w = 4.6, h = 0.58) {
    const lr = axis === 'x' ? (out > 0 ? [a - w / 2, a + w / 2] : [a + w / 2, a - w / 2]) : out > 0 ? [a + w / 2, a - w / 2] : [a - w / 2, a + w / 2];
    const P = (q, v) => (axis === 'x' ? this.world(q, v, face) : this.world(face, v, q));
    this.boards.push({ idx, q: [P(lr[0], y - h / 2), P(lr[1], y - h / 2), P(lr[1], y + h / 2), P(lr[0], y + h / 2)], glow: 0.55 });
  }

  /** picture on a board that looks towards local +z */
  board(idx, x, y, z, w, h, glow = 0.25) {
    this.boards.push({ idx, glow, q: [this.world(x - w / 2, y - h / 2, z), this.world(x + w / 2, y - h / 2, z), this.world(x + w / 2, y + h / 2, z), this.world(x - w / 2, y + h / 2, z)] });
  }

  windowLight(x, y, z) {
    if (this.rnd() < 0.5) this.light(x, y, z, 0xffb35c, 5, 13, 0);
  }

  /** lamp in the current frame; halo = size of the glow drawn around it */
  light(x, y, z, hex, power = 60, range = 34, halo = 1) {
    const p = this.world(x, y, z);
    if (power) this.lamps.add(p[0], p[1], p[2], hex, power * (this.look.lampK ?? 1), range);
    if (halo) this.halos.push([p[0], p[1], p[2], hex, halo]);
  }

  tree(x, z, sc = 1, kind = 'oak') {
    const p = this.world(x, 0, z);
    this.trees.push({ x: p[0], y: null, z: p[2], sc, kind: kind || 'oak', rot: this.rnd() * 6.28, tint: this.rnd() });
    return {};
  }

  car(x, z, yaw, type = null, paint = null, y = null) {
    const types = ['sedan', 'hatch', 'suv', 'sedan', 'van', 'hatch', 'sport', 'suv'];
    type = type || types[Math.floor(this.rnd() * types.length)];
    if (paint === null) paint = type === 'taxi' ? 0xf6c21c : type === 'police' ? 0x12316b : CAR_PAINTS[Math.floor(this.rnd() * CAR_PAINTS.length)];
    batchCar(this.batch, type, paint, x, (y ?? this.heightAt(x, z)) + 0.04, z, yaw);
  }

  /** keeps the ground level around a building */
  flat(w, d, soft = 7, dz = 0) {
    const f = this._frame;
    const p = this.world(0, 0, dz);
    this.flats.push({ x: p[0], z: p[2], c: f.c, s: f.s, w: w / 2, d: d / 2, h: f.y, soft });
  }

  /** is a rectangle (local, centre z = dz) free of roads and other buildings? then it is taken */
  claim(w, d, dz = 0, margin = 2.4) {
    const c = this.world(0, 0, dz);
    for (let a = -1; a <= 1; a += 0.5) {
      for (let b = -1; b <= 1; b += 0.5) {
        const p = this.world((a * w) / 2, 0, dz + (b * d) / 2);
        if (this.gap(p[0], p[2], 40) < margin) return false;
        for (const r of this.rects) {
          const dx = p[0] - r.x;
          const dz2 = p[2] - r.z;
          if (Math.abs(dx * r.c - dz2 * r.s) < r.w && Math.abs(dx * r.s + dz2 * r.c) < r.d) return false;
        }
      }
    }
    const f = this._frame;
    for (const r of this.rects) {
      const dx = r.x - c[0];
      const dz2 = r.z - c[2];
      if (Math.abs(dx * f.c - dz2 * f.s) < w / 2 && Math.abs(dx * f.s + dz2 * f.c) < d / 2) return false;
    }
    this.rects.push({ x: c[0], z: c[2], c: f.c, s: f.s, w: w / 2 + 0.3, d: d / 2 + 0.3 });
    return true;
  }

  /** a building whose front (door) looks at the road */
  build(plan, o = {}) {
    const g = PLANS[plan][0];
    const W = g[0].length * TILE;
    const D = g.length * TILE;
    if (!this.claim(W + 1.2, D + 1.2, -D / 2)) return false;
    this.flat(W + 5, D + 5, o.soft ?? 8, -D / 2);
    this.house(-W / 2, -D, plan, { y: 0, shell: true, doors: ['s'], lit: this.look.lit ?? 0.4, chest: 0, ...o });
    return true;
  }

  /** houses side by side along the road */
  row(t0, t1, side, dist, plans, o = {}) {
    const len = (t1 - t0) * this.totalLength;
    let a = 0;
    let i = 0;
    while (a < len) {
      const plan = plans[Math.floor(this.rnd() * plans.length)];
      const W = PLANS[plan][0][0].length * TILE;
      const t = t0 + (a + W / 2) / this.totalLength;
      let done = false;
      if (this.rnd() >= (o.skip || 0)) {
        this.side(wrap(t), side, dist + this.rnd() * (o.jitter || 0), () => {
          const x = typeof o.each === 'function' ? o.each(i, plan) : {};
          done = this.build(plan, { roof: this.rnd() < 0.75 ? 'gable' : 'flat', ...(o.opts || {}), ...x });
          if (done && o.after) o.after(W, PLANS[plan][0].length * TILE, i);
        });
      }
      a += (done ? W : 6) + (o.gap ?? 0.6);
      i++;
    }
  }

  // ---------------- ground -----------------
  worldHeight(x, z) {
    const r = this.near(x, z, 96);
    let h = this.look.relief(x, z, this, r);
    this._flag = 0;
    if (r) {
      const e = r.d - r.s.hw;
      const y = this._hAt(r.s, x, z);
      if (r.s.flag === 1) {
        const top = y - 3.4;
        if (e < 14) h = Math.min(h, lerp(top, h, sm((e - 5) / 9)));
      } else if (r.s.flag === 2) {
        if (e < 3) this._flag = 2;
        const up = y + 9.8;
        h = e < 14 ? lerp(up, Math.max(h, up), sm((e - 6) / 8)) : Math.max(h, lerp(up, h, sm((e - 14) / 40)));
      } else {
        const to = y - (e < 0 ? 0.7 : 0.13);
        h = lerp(to, h, sm((e - 7) / (12 + Math.abs(h - to) * 1.7)));
      }
      this._edge = e;
    } else this._edge = 99;
    for (const f of this.flats) {
      const dx = x - f.x;
      const dz = z - f.z;
      const u = Math.max(0, Math.abs(dx * f.c - dz * f.s) - f.w);
      const v = Math.max(0, Math.abs(dx * f.s + dz * f.c) - f.d);
      if (u < f.soft && v < f.soft) h = lerp(f.h, h, sm(Math.hypot(u, v) / f.soft));
    }
    for (const p of this.pits) {
      const dx = x - p.x;
      const dz = z - p.z;
      const a = Math.abs(dx * p.tx + dz * p.tz);
      const l = Math.abs(dx * p.rx + dz * p.rz);
      if (a > p.halfL + 2 || l > p.reach) continue;
      const k = (1 - sm((a - p.halfL * 0.62) / (p.halfL * 0.45))) * (1 - sm((l - p.reach * 0.55) / (p.reach * 0.45)));
      h = Math.min(h, lerp(h, p.y - p.depth, k));
    }
    return h;
  }

  _buildGround() {
    const L = this.look;
    const b = this.bounds;
    const pad = L.pad ?? 170;
    const step = this.quality === 'potato' ? 9 : this.lowEnd ? 6.5 : 4.6;
    const nx = Math.ceil((b.maxX - b.minX + pad * 2) / step) + 1;
    const nz = Math.ceil((b.maxZ - b.minZ + pad * 2) / step) + 1;
    const n = nx * nz;
    const pos = new Float32Array(n * 3);
    const nor = new Int8Array(n * 4);
    const col = new Uint8Array(n * 4);
    const mix = new Uint8Array(n * 4);
    const hole = new Uint8Array(n);
    const edge = new Float32Array(n);
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        const x = b.minX - pad + i * step;
        const z = b.minZ - pad + j * step;
        pos[k * 3] = x;
        pos[k * 3 + 1] = this.worldHeight(x, z);
        pos[k * 3 + 2] = z;
        hole[k] = this._flag === 2 ? 1 : 0;
        edge[k] = this._edge;
      }
    }
    this._grid = { pos, nx, nz, step, x0: b.minX - pad, z0: b.minZ - pad };
    const C = Object.fromEntries(Object.entries(L.ground).map(([k, v]) => [k, new THREE.Color(v)]));
    const c = new THREE.Color();
    const shade = new Float32Array(n).fill(1);
    const sunD = L.sky.sun;
    const dim = (x, z, rad, k) => {
      const u = (x - b.minX + pad) / step;
      const v = (z - b.minZ + pad) / step;
      const q = Math.ceil(rad / step);
      for (let j = Math.round(v) - q; j <= Math.round(v) + q; j++) for (let i = Math.round(u) - q; i <= Math.round(u) + q; i++) {
        if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
        const d = Math.hypot(i - u, j - v) * step;
        if (d < rad) shade[j * nx + i] = Math.max(0.38, shade[j * nx + i] * (1 - k * (1 - d / rad)));
      }
    };
    for (const t of this.trees) dim(t.x - sunD[0] * 2, t.z - sunD[2] * 2, 5.4 * t.sc, 0.62);
    const H = (i, j) => pos[(Math.max(0, Math.min(nz - 1, j)) * nx + Math.max(0, Math.min(nx - 1, i))) * 3 + 1];
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        const x = pos[k * 3];
        const z = pos[k * 3 + 2];
        const y = pos[k * 3 + 1];
        const sx = (H(i + 1, j) - H(i - 1, j)) / (2 * step);
        const sz = (H(i, j + 1) - H(i, j - 1)) / (2 * step);
        const l = Math.hypot(sx, 1, sz);
        nor[k * 4] = (-sx / l) * 127;
        nor[k * 4 + 1] = 127 / l;
        nor[k * 4 + 2] = (-sz / l) * 127;
        const slope = Math.hypot(sx, sz);
        const m = noise(x * 0.021, z * 0.021);
        const m2 = fbm(x * 0.035 + 40, z * 0.035);
        const w = L.cover(x, z, y, slope, edge[k], m, m2, this); // [dirt, sand, rock, floor]
        c.copy(C.a).lerp(C.b, m * 0.8).lerp(C.dry, sm((m2 - 0.45) * 3) * 0.5);
        c.lerp(C.b, w[3] * 0.4).lerp(C.dirt, w[0]).lerp(C.sand, w[1]).lerp(C.rock, w[2]);
        c.multiplyScalar((0.94 + hash2(i, j) * 0.12) * shade[k]);
        col[k * 4] = Math.min(255, Math.sqrt(c.r) * 255);
        col[k * 4 + 1] = Math.min(255, Math.sqrt(c.g) * 255);
        col[k * 4 + 2] = Math.min(255, Math.sqrt(c.b) * 255);
        col[k * 4 + 3] = 255;
        for (let q = 0; q < 4; q++) mix[k * 4 + q] = Math.max(0, Math.min(1, w[q])) * 255;
      }
    }
    const A = {
      position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 4, true),
      aCol: new THREE.BufferAttribute(col, 4, true), aMix: new THREE.BufferAttribute(mix, 4, true),
    };
    const all = new THREE.BufferGeometry();
    all.setAttribute('position', A.position);
    all.setAttribute('normal', A.normal);
    this.lamps.bake(all, 0.1);
    A.aGlow = all.attributes.aGlow;
    const rich = this.quality !== 'potato';
    this.groundMat = groundMaterial({ rich, bump: rich && !this.lowEnd, night: true });
    const T = Math.ceil(96 / step);
    this.tiles = [];
    for (let tj = 0; tj * T < nz - 1; tj++) {
      for (let ti = 0; ti * T < nx - 1; ti++) {
        const idx = [];
        let lo = 1e9;
        let hi = -1e9;
        for (let j = tj * T; j < Math.min(nz - 1, (tj + 1) * T); j++) {
          for (let i = ti * T; i < Math.min(nx - 1, (ti + 1) * T); i++) {
            const a = j * nx + i;
            if (hole[a] || hole[a + 1] || hole[a + nx] || hole[a + nx + 1]) continue;
            const y = pos[a * 3 + 1];
            lo = Math.min(lo, y);
            hi = Math.max(hi, y);
            idx.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1);
          }
        }
        if (!idx.length || (L.water !== undefined && hi < L.water - 8)) continue;
        const g = new THREE.BufferGeometry();
        for (const [k, v] of Object.entries(A)) g.setAttribute(k, v);
        g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
        const w = T * step;
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(b.minX - pad + (ti + 0.5) * w, (lo + hi) / 2, b.minZ - pad + (tj + 0.5) * w), Math.hypot(w * 0.71, (hi - lo) / 2) + 2);
        const m = new THREE.Mesh(g, this.groundMat);
        m.matrixAutoUpdate = false;
        m.receiveShadow = !!this.shadows;
        this.tiles.push(m);
        this.group.add(m);
      }
    }
  }

  /** ground height read from the finished grid (what is really drawn) */
  drawn(x, z) {
    const g = this._grid;
    const u = (x - g.x0) / g.step;
    const v = (z - g.z0) / g.step;
    const i = Math.max(0, Math.min(g.nx - 2, Math.floor(u)));
    const j = Math.max(0, Math.min(g.nz - 2, Math.floor(v)));
    const a = Math.min(1, Math.max(0, u - i));
    const b = Math.min(1, Math.max(0, v - j));
    const h = (p, q) => g.pos[((j + q) * g.nx + i + p) * 3 + 1];
    return a + b < 1 ? h(0, 0) + (h(1, 0) - h(0, 0)) * a + (h(0, 1) - h(0, 0)) * b : h(1, 1) + (h(0, 1) - h(1, 1)) * (1 - a) + (h(1, 0) - h(1, 1)) * (1 - b);
  }

  // ---------------- road surface -----------------
  _buildRoad() {
    const pos = [];
    const nor = [];
    const rp = [];
    const ro = [];
    const idx = [];
    const vert = (s, lat, dy, along, lay, shade) => {
      pos.push(s.x + s.rx * lat, s.y + lat * s.bk + dy, s.z + s.rz * lat);
      const n = Math.hypot(s.bk, 1, s.sl);
      nor.push((-s.bk * s.rx - s.sl * s.tx) / n, 1 / n, (-s.bk * s.rz - s.sl * s.tz) / n);
      rp.push(lat, along);
      ro.push(lay, s.hw, shade, 0);
      return pos.length / 3 - 1;
    };
    const strip = (L, closed, cols, layOf, use = null, lift = 0) => {
      const n = L.length;
      let prev = null;
      for (let i = 0; i <= (closed ? n : n - 1); i++) {
        const s = L[i % n];
        const al = i * 3;
        const on = !use || use(s, L[(i + 1) % n]);
        if (s.cut) {
          prev = null;
          continue;
        }
        const lay = layOf(s);
        const shade = s.flag === 2 ? this.look.tunnelShade ?? 0.25 : 1;
        if (prev && prev.lay !== lay) prev.row = prev.vs.map(([lat, dy]) => vert(prev.s, lat, dy, prev.al, lay, prev.sh));
        const vs = typeof cols === 'function' ? cols(s) : cols;
        const row = vs.map(([lat, dy]) => vert(s, lat, dy + lift, al, lay, shade));
        if (prev && prev.on) for (let q = 0; q < row.length - 1; q++) idx.push(prev.row[q], prev.row[q + 1], row[q], prev.row[q + 1], row[q + 1], row[q]);
        prev = { row, s, al, lay, on, sh: shade, vs: vs.map(([a, b]) => [a, b + lift]) };
      }
    };
    const across = (hw) => Array.from({ length: 9 }, (_, i) => [-hw + (hw * 2 * i) / 8, 0]);
    const base = LAYER[this.look.road || 'asphalt'];
    const lay = (s) => s.lay ?? base;
    strip(this.fine, true, across(this.roadWidth / 2), lay);
    this.branches.forEach((b, i) => strip(b.fine, false, across(b.width / 2), lay, null, 0.018 + i * 0.004));
    // shoulders and kerbs
    const shoulder = LAYER[this.look.shoulder || 'dirt'];
    const open = (s, side) => {
      // the mouth of a short cut has no kerb
      const q = s.hw + 1;
      const r = this.near(s.x + s.rx * q * side, s.z + s.rz * q * side, 24, s.id);
      return r && r.d < r.s.hw + 1.4;
    };
    for (const [L, closed] of [[this.fine, true], ...this.branches.map((b) => [b.fine, false])]) {
      for (const side of [-1, 1]) {
        const o = (a) => (side > 0 ? a : a.slice().reverse()).map(([l, d]) => [l * side, d]);
        const hw = L[0].hw;
        const kerbOn = (s) => this.look.kerbs !== false && s.id === 0 && Math.abs(s.k) > 0.0052 && !(s.lay && s.lay !== LAYER.asphalt);
        for (const s of L) s[side > 0 ? 'oR' : 'oL'] = open(s, side);
        const free = (s, q) => !(side > 0 ? s.oR || q?.oR : s.oL || q?.oL);
        strip(L, closed, o([[hw - 0.02, 0.004], [hw + 1.3, 0.004], [hw + 4.4, -0.5]]), () => shoulder, free);
        strip(L, closed, o([[hw - 0.05, 0.012], [hw + 0.5, 0.085], [hw + 1.05, 0.085], [hw + 1.3, 0.01]]), () => 40, (s, q) => free(s, q) && kerbOn(s) && kerbOn(q));
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aPos', new THREE.Float32BufferAttribute(rp, 2));
    g.setAttribute('aRoad', new THREE.Float32BufferAttribute(ro, 4));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
    this.lamps.bake(g, 0.05);
    const K = this.look.kerb || ['vec3(0.52,0.045,0.035)', 'vec3(0.66,0.64,0.6)'];
    this.roadMat = roadMaterial({ std: this.quality === 'high' || (this.quality === 'medium' && !this.isMobile), detail: this.quality !== 'potato', wet: this.look.wet || 0, night: true, lines: this.look.lines ?? 1, kerb: K, sky: this.look.sky.hor });
    const m = new THREE.Mesh(g, this.roadMat);
    m.matrixAutoUpdate = false;
    m.frustumCulled = false;
    m.receiveShadow = !!this.shadows;
    this.roadMesh = m;
    this.group.add(m);
  }

  // ---------------- jumps: a ramp, a real gap, the far edge -----------------
  _buildGates() {
    const def = this.trackDef;
    const L = this.totalLength;
    const rampW = this.roadWidth * 0.74;
    const hl = 6.75;
    const H = 2.6;
    for (const j of def.chasmJumps || []) {
      const s = this.sampleAt(j.t);
      const len = j.chasmLen || 20;
      this.jumps.push({ x: s.x, z: s.z, t: j.t, tx: s.tx, tz: s.tz, rx: s.rx, rz: s.rz, yaw: s.yaw, halfW: rampW / 2 + 0.5, halfL: hl + 0.6, height: H, launchVy: j.launchVy || 16, chasmLen: len });
      const off = hl + len / 2 + 1.5;
      const cx = s.x + s.tx * off;
      const cz = s.z + s.tz * off;
      const mid = this.sampleAt(j.t + off / L);
      const safe = this.sampleAt(j.t - 0.022);
      this.chasms.push({ x: cx, z: cz, tx: s.tx, tz: s.tz, rx: s.rx, rz: s.rz, halfW: this.roadWidth / 2 + 1.1, halfL: len / 2 - 1.2, kind: j.kind || 'pit', coreMat: null, safeX: safe.x, safeZ: safe.z, safeYaw: safe.yaw });
      const from = j.t + (hl + 1.2) / L;
      const to = j.t + (hl + 1.5 + len) / L;
      for (const f of this.fine) if (f.t > from && f.t < to) f.cut = true;
      const depth = j.kind === 'lava' ? 9 : j.kind === 'pit' ? 11 : 9;
      if (mid.flag !== 1 || j.kind === 'lava') this.pits.push({ x: cx, z: cz, tx: s.tx, tz: s.tz, rx: s.rx, rz: s.rz, halfL: len / 2 + 1.5, reach: j.kind === 'pit' ? 46 : 70, depth, y: mid.y });
      j._mid = mid;
      j._depth = depth;
      const wall = this.look.gate || [0x8d8371, DET.stone];
      // broken edges of the road
      for (const [t, dir] of [[from, 1], [to, -1]]) {
        const e = this.sampleAt(t);
        // the last drawn row of road, so the wall closes it exactly
        const near = this.fine.filter((f) => !f.cut).reduce((a, f) => (Math.hypot(f.x - e.x, f.z - e.z) < Math.hypot(a.x - e.x, a.z - e.z) ? f : a));
        this._in(near.x, near.y, near.z, near.yaw, () => {
          const w = this.roadWidth / 2 + 4.4;
          const n = 9;
          const deep = near.flag === 1 ? 1.7 : depth + 2;
          for (let i = 0; i < n; i++) {
            const a = -w + (2 * w * i) / n;
            const b = a + (2 * w) / n;
            const q = [[a, -deep, 0], [b, -deep, 0], [b, b * near.bk, 0], [a, a * near.bk, 0]];
            if (dir > 0) q.reverse();
            this.batch.quad('main', ...q, wall[0], wall[1], null, 0, 0.8);
          }
          if (dir < 0) this.batch.box('detail', -w + 3, -0.06, 0.02, w - 3, 0.1, 0.5, 0xd8a514, DET.paint);
          // rubble and twisted steel hanging in the gap
          for (let i = 0; i < 7; i++) {
            const x = -w + 4 + ((w * 2 - 8) * (i + this.rnd() * 0.6)) / 7;
            this.batch.box('detail', x, -0.5 - this.rnd() * 0.3, -dir * (0.4 + this.rnd()), x + 0.07, -0.36, dir * 0.2, 0x4a2f22, DET.metal, { met: 60 });
          }
        });
      }
      this._ramp(s, rampW, hl, H);
      if (j.hasRing !== false) this._ring(cx, mid.y + 5.4, cz, s.yaw);
      if (j.kind === 'lava') {
        this._in(cx, mid.y, cz, s.yaw, () => {
          for (const x of [-14, 0, 14]) this.light(x, -depth + 3, 0, 0xff4a12, 95, 38, x ? 0 : 5);
          for (const z of [-1, 1]) this.light(0, 1.4, z * (len / 2), 0xff5a1a, 26, 24, 0);
        });
      }
    }
  }

  _ramp(s, w, hl, H) {
    const B = this.batch;
    this._in(s.x, s.y, s.z, s.yaw, () => {
      const h = w / 2;
      const n = 6;
      for (let i = 0; i < n; i++) {
        const a = -h + (w * i) / n;
        const b = a + w / n;
        B.quad('main', [a, 0.03, hl], [b, 0.03, hl], [b, H, -hl], [a, H, -hl], i === 0 || i === n - 1 ? 0xd8a514 : 0x8a6a48, i === 0 || i === n - 1 ? DET.paint : DET.planks, [0, a, 0, b, hl * 2, b, hl * 2, a]);
      }
      for (let i = 1; i < 6; i++) {
        const z = hl - (i * hl * 2) / 6;
        B.box('detail', -h, (H * i) / 6 - 0.02, z - 0.08, h, (H * i) / 6 + 0.05, z + 0.08, 0x3a3d42, DET.paint, { met: 120 });
      }
      for (const q of [-1, 1]) {
        const e = [[q * h, 0, hl], [q * h, 0, -hl], [q * h, H, -hl], [q * h, H, -hl]];
        if (q < 0) e.reverse();
        B.quad('main', ...e, 0x4a4d52, DET.metal);
        for (let i = 1; i < 7; i++) this._stripe(q * h + q * 0.02, 0, H, hl, i / 7, q);
      }
      B.quad('main', [h, 0, -hl], [-h, 0, -hl], [-h, H, -hl], [h, H, -hl], 0x3a3d42, DET.metal);
      B.box('detail', -h, H - 0.05, -hl - 0.12, h, H + 0.05, -hl + 0.05, 0xffb020, 0, { emi: 40 });
      this.light(0, H + 0.6, -hl + 1, 0xffb020, 16, 18, 0);
      for (const q of [-1, 1]) this.light(q * (h + 0.4), H + 0.3, -hl, 0xffb020, 0, 1, 1.1);
    });
  }

  _stripe(x, _y, H, hl, f, q) {
    const z = hl - f * hl * 2;
    const top = H * f;
    const e = [[x, 0.05, z + 0.35], [x, 0.05, z - 0.35], [x, top - 0.05, z - 0.35], [x, top - 0.12, z + 0.35]];
    if (q < 0) e.reverse();
    this.batch.quad('detail', ...e, 0xd8a514, DET.paint);
  }

  _ring(x, y, z, yaw) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.13, 8, 36), new THREE.MeshBasicMaterial({ color: 0xffc53a }));
    const o = new THREE.Mesh(new THREE.TorusGeometry(4.55, 0.07, 6, 36), new THREE.MeshBasicMaterial({ color: 0xff6a1a }));
    g.add(m, o);
    const bulb = new THREE.SphereGeometry(0.16, 6, 5);
    for (let i = 0; i < 12; i++) {
      const b = new THREE.Mesh(bulb, o.material);
      b.position.set(Math.cos((i / 12) * 6.283) * 4.38, Math.sin((i / 12) * 6.283) * 4.38, 0);
      g.add(b);
    }
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    this.group.add(g);
    this.halos.push([x, y, z, 0xffa020, 3.4]);
    this.airRings.push({ x, y: 5.4, z, radius: 4.8, mesh: g, cooldownMap: new Map() });
  }

  // ---------------- things in the way -----------------
  /** separate mesh (for things that move) written with the same builders */
  baked(fn) {
    const keep = [this.batch, this._frame];
    this.batch = new RoadBatch();
    this.batch.lo = this.lowEnd;
    this._frame = null;
    fn(this.batch);
    const g = new THREE.Group();
    const hi = this.quality === 'high' && !this.isMobile;
    this.batch.finish(g, { detail: this.quality !== 'potato', pbr: hi, night: true, lamps: new LampField() });
    [this.batch, this._frame] = keep;
    g.traverse((o) => { o.matrixAutoUpdate = true; });
    return g;
  }

  _buildObstacles() {
    const def = this.trackDef;
    const L = this.look;
    (def.movingBarriers || []).forEach((d, i) => {
      const s = this.sampleAt(d.t);
      const w = d.width || 6;
      const mesh = this.baked((B) => (L.mover || moverTrolley)(B, w, this, i));
      mesh.position.set(s.x, s.y, s.z);
      mesh.rotation.y = s.yaw;
      this.group.add(mesh);
      this.movingBarriers.push({
        baseX: s.x, baseZ: s.z, x: s.x, z: s.z, y: s.y, bk: s.bk, t: d.t, rx: s.rx, rz: s.rz, tx: s.tx, tz: s.tz, halfW: w / 2 + 0.5, halfL: 1.3,
        maxLat: Math.max(3.5, this.roadWidth / 2 - w / 2 - 1.4), speed: d.speed || 1.8, phase: i * 1.7, lat: 0, mesh,
      });
      this.at(d.t, 0, () => {
        // the rail it runs on
        for (const z of [-0.5, 0.5]) this.batch.box('detail', -this.roadWidth / 2, 0.0, z - 0.05, this.roadWidth / 2, 0.035, z + 0.05, 0x4a4d52, 0, { met: 160 });
      });
      for (const k of [-1, 1]) this.side(d.t + 0.012 * -1, k, 2.6, () => this.sign(BOARD.danger, 2.6, 0.7, 2.1));
    });
    (def.staticBarriers || []).forEach((d, i) => {
      const lat = Math.max(-this.roadWidth * 0.36, Math.min(this.roadWidth * 0.36, d.lat || 0));
      let p = null;
      this.at(d.t, lat, () => {
        p = this.world(0, 0, 0);
        (L.block || blockWreck)(this, i);
        this.light(0, 2.1, 0.5, 0xff8a1a, 9, 14, 1.3);
      });
      this.staticBarriers.push({ x: p[0], z: p[2], t: d.t, lat, radius: 2.55, mesh: null });
    });
    (def.surfaceZones || []).forEach((d) => {
      const s = this.sampleAt(d.t);
      const r = d.radius || 7;
      this.decal(d.t, d.lat || 0, r * 2.2, r * 2.2, d.kind === 'ice' ? 4 : 3);
      this.surfaceZones.push({ x: s.x + s.rx * d.lat, z: s.z + s.rz * d.lat, t: d.t, lat: d.lat || 0, radius: r, kind: d.kind || 'mud' });
    });
    (def.boostT || []).forEach((t, i) => {
      const lat = i % 2 ? 3.4 : -3.4;
      const s = this.sampleAt(t);
      this.decal(t, lat, 4.4, 8, 2);
      this.boostPads.push({ x: s.x + s.rx * lat, z: s.z + s.rz * lat, radius: 3.7, mesh: null });
    });
    for (const br of this.branches) {
      for (const f of br.boostFracs) {
        const i = Math.floor(f * (br.fine.length - 1));
        const s = br.fine[i];
        this.decal(s, 0, 4.4, 8, 2, br.fine);
        this.boostPads.push({ x: s.x, z: s.z, radius: 3.8, mesh: null });
      }
    }
    // start line and grid
    this.decal(0, 0, this.roadWidth - 1.3, 2.8, 0);
    for (let i = 0; i < 12; i++) this.decal(1 - ((Math.floor(i / 2) + 1) * 8.2 - 2.4) / this.totalLength, i % 2 ? 4.5 : -4.5, 3, 5, 1);
  }

  /** picture on the road, following its shape */
  decal(t, lat, w, len, kind, L = null) {
    const D = this._decals;
    const nl = Math.max(2, Math.round(len / 1.4));
    const nw = Math.max(1, Math.round(w / 2.5));
    const k = D.pos.length / 3;
    const seed = this.rnd() * 50;
    for (let i = 0; i <= nl; i++) {
      const f = i / nl;
      let s;
      if (L) {
        const q = Math.max(0, Math.min(L.length - 1.001, L.indexOf(t) + ((f - 0.5) * len) / 3));
        const a = L[Math.floor(q)];
        const b = L[Math.floor(q) + 1];
        const m = q - Math.floor(q);
        s = { x: lerp(a.x, b.x, m), y: lerp(a.y, b.y, m) + 0.02, z: lerp(a.z, b.z, m), rx: a.rx, rz: a.rz, bk: a.bk };
      } else s = this.sampleAt(t + ((f - 0.5) * len) / this.totalLength);
      for (let j = 0; j <= nw; j++) {
        const a = lat + (j / nw - 0.5) * w;
        D.pos.push(s.x + s.rx * a, s.y + a * s.bk + 0.035, s.z + s.rz * a);
        D.uv.push(j / nw, f);
        D.kind.push(kind, w, len, seed);
        if (i < nl && j < nw) {
          const p = k + i * (nw + 1) + j;
          D.idx.push(p, p + 1, p + nw + 1, p + 1, p + nw + 2, p + nw + 1);
        }
      }
    }
  }

  _finishDecals() {
    const D = this._decals;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(D.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(D.uv, 2));
    g.setAttribute('aKind', new THREE.Float32BufferAttribute(D.kind, 4));
    g.setIndex(D.idx);
    g.setAttribute('normal', new THREE.Float32BufferAttribute(D.pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    this.lamps.bake(g, 0.05);
    this.decalMat = decalMaterial(this.look.amb ?? 0x8890a0);
    const m = new THREE.Mesh(g, this.decalMat);
    m.frustumCulled = false;
    m.renderOrder = 1;
    this.group.add(m);
    this.tick.push((now) => { this.decalMat.uniforms.uT.value = (now * 0.001) % 1000; });
  }

  // ---------------- what stands along the road -----------------
  _buildEdges() {
    const def = this.trackDef;
    const B = this.batch;
    const typeAt = (t) => {
      let k = 'rail';
      for (const [a, b, q] of def.edge || []) if (inRange(t, [a, b])) k = q;
      return k;
    };
    for (const [L, closed] of [[this.fine, true], ...this.branches.map((b) => [b.fine, false])]) {
      const n = L.length;
      const st = 2;
      for (const side of [-1, 1]) {
        for (let i = 0; i < (closed ? n : n - st); i += st) {
          const a = L[i];
          const b = L[(i + st) % n];
          if (a.flag === 2 && b.flag === 2) continue;
          if (a.cut || b.cut || L[(i + 1) % n].cut) continue;
          const off = (a.hw + 1.9) * side;
          const P = (s, o, h) => [s.x + s.rx * o, s.y + Math.sign(o) * s.hw * s.bk + h, s.z + s.rz * o];
          const p = P(a, off, 0);
          const p2 = P(b, off, 0);
          const ra = this.near(p[0], p[2], 30, a.id);
          const rb = this.near(p2[0], p2[2], 30, a.id);
          if ((ra && ra.d < ra.s.hw + 2.2) || (rb && rb.d < rb.s.hw + 2.2)) continue;
          const type = a.flag === 1 ? 'parapet' : a.id ? this.look.branchEdge || 'rail' : typeAt(a.t);
          // profile [out, up]; faces look at the road, then a back
          const sweep = (prof, hex, det, two = false, k = 1) => {
            for (let q = 0; q < prof.length - 1; q++) {
              const [o0, h0] = prof[q];
              const [o1, h1] = prof[q + 1];
              const f = [P(a, off + o0 * side, h0), P(b, off + o0 * side, h0), P(b, off + o1 * side, h1), P(a, off + o1 * side, h1)];
              if (side > 0) f.reverse();
              const l = i * 3;
              const m = Math.hypot(o1 - o0, h1 - h0);
              const uv = side > 0 ? [l, m, l + 6, m, l + 6, 0, l, 0] : [l, 0, l + 6, 0, l + 6, m, l, m];
              B.quad('main', ...f, hex, det, uv, 0, k);
              if (two) B.quad('main', f[3], f[2], f[1], f[0], hex, det, uv, 0, 0.7);
            }
          };
          const post = (w, h, hex, det, at = a, o = 0.1) => {
            const q = P(at, off + o * side, 0);
            this._in(q[0], q[1], q[2], at.yaw, () => B.box('detail', -w, -0.6, -w, w, h, w, hex, det, { met: det === DET.paint ? 90 : 0 }));
          };
          if (type === 'rail') {
            sweep([[0, 0.34], [-0.07, 0.42], [0.01, 0.54], [-0.07, 0.66], [0, 0.76]], 0xa4aaae, DET.paint, true);
            post(0.07, 0.7, 0x6d7276, DET.paint);
            if (i % 10 === 0) this._in(...P(a, off, 0.55), a.yaw, () => B.box('detail', -0.09 * side - 0.03, -0.05, -0.05, -0.09 * side + 0.03, 0.05, 0.05, 0xff7a1a, 0, { emi: 20 }));
          } else if (type === 'wall' || type === 'parapet') {
            const h = type === 'parapet' ? 1.05 : 0.92;
            const [hex, det] = this.look.wall || [0xa3967f, DET.stone];
            sweep([[0, -0.5], [0, h], [0.42, h], [0.42, -0.9]], hex, det);
            sweep([[-0.05, h - 0.02], [-0.05, h + 0.12], [0.48, h + 0.12], [0.48, h - 0.02]], 0xbdb29c, DET.concrete);
          } else if (type === 'concrete') {
            sweep([[-0.18, 0], [-0.1, 0.32], [0.05, 1.05], [0.25, 1.05], [0.4, -0.3]], 0xb4b2aa, DET.concrete);
            sweep([[-0.13, 0.34], [-0.08, 0.6]], (i / st) % 4 < 2 ? 0xc42a2a : 0xe8e4da, DET.paint);
            // catch fence
            if (this.look.fence !== false) {
              post(0.045, 4.2, 0x7a8086, DET.paint, a, 0.2);
              for (const h of [1.5, 2.4, 3.3, 4.15]) sweep([[0.2, h], [0.2, h + 0.03]], 0x8b9196, 0, true);
            }
          } else if (type === 'tyres') {
            const red = (i / st) % 2;
            sweep([[-0.35, 0], [-0.42, 0.25], [-0.35, 0.5]], red ? 0xc42a2a : 0xe8e4da, DET.fabric);
            sweep([[-0.35, 0.5], [-0.42, 0.75], [-0.35, 1.0], [0.4, 1.0], [0.4, -0.3]], 0x17181a, DET.fabric);
          } else if (type === 'wood') {
            post(0.075, 1.15, 0x7a6248, DET.wood);
            for (const h of [0.35, 0.7, 1.02]) sweep([[-0.03, h - 0.07], [-0.03, h + 0.07]], 0x8a7256, DET.wood, true);
          }
        }
      }
    }
    this._buildDecks();
  }

  _buildDecks() {
    // sides, belly and pillars of the bridges
    const B = this.batch;
    const F = this.fine;
    const n = F.length;
    const [hex, det] = this.look.bridge || [0xb0a48e, DET.stone];
    let last = -99;
    for (let i = 0; i < n; i += 2) {
      const a = F[i];
      const b = F[(i + 2) % n];
      if (a.flag !== 1 || b.flag !== 1 || a.cut || b.cut || F[(i + 1) % n].cut) continue;
      const w = a.hw + 2.4;
      const P = (s, o, h) => [s.x + s.rx * o, s.y + o * s.bk + h, s.z + s.rz * o];
      for (const s of [-1, 1]) {
        const f = [P(a, w * s, -1.8), P(b, w * s, -1.8), P(b, w * s, 0.02), P(a, w * s, 0.02)];
        if (s < 0) f.reverse();
        B.quad('main', f[1], f[0], f[3], f[2], hex, det);
      }
      B.quad('main', P(a, -w, -1.8), P(a, w, -1.8), P(b, w, -1.8), P(b, -w, -1.8), hex, det, null, 0, 0.55);
      if (i - last < 8) continue;
      const g = this.worldHeight(a.x, a.z);
      if (a.y - g < 3) continue;
      last = i;
      this._in(a.x, g, a.z, a.yaw, () => {
        const h = a.y - g - 1.8;
        for (const s of [-1, 1]) {
          const x = s * a.hw * 0.55;
          B.box('main', x - 1.3, -2, -1.1, x + 1.3, h, 1.1, hex, det);
          B.box('main', x - 1.7, -2, -1.5, x + 1.7, 1.2, 1.5, hex, det);
        }
        B.box('main', -a.hw - 1, h - 1.3, -1.25, a.hw + 1, h, 1.25, hex, det);
      });
    }
  }

  _buildTunnels() {
    const F = this.fine;
    const n = F.length;
    const B = this.batch;
    const L = this.look;
    for (const [t0, t1] of this.trackDef.tunnel || []) {
      const i0 = Math.ceil(t0 * n);
      const i1 = Math.floor(t1 * n);
      const hw = this.roadWidth / 2 + 1.55;
      const kind = L.tunnel || 'rock';
      // arch: straight sides, round top
      const prof = [[hw, -0.2], [hw, 2.6], [hw * 0.93, 4.6], [hw * 0.72, 6.4], [hw * 0.4, 7.6], [0, 8.1], [-hw * 0.4, 7.6], [-hw * 0.72, 6.4], [-hw * 0.93, 4.6], [-hw, 2.6], [-hw, -0.2]];
      const [c0, d0, c1, d1] = L.lining || [0x9a948a, DET.concrete, 0x6f6b64, DET.stone];
      const P = (s, o, h) => [s.x + s.rx * o, s.y + o * s.bk * (h < 3 ? 1 : 0.4) + h, s.z + s.rz * o];
      const st = 2;
      for (let i = i0; i < i1; i += st) {
        const a = F[i % n];
        const b = F[Math.min(i + st, i1) % n];
        // joints with the short cuts stay open
        for (let q = 0; q < prof.length - 1; q++) {
          const [o0, h0] = prof[q];
          const [o1, h1] = prof[q + 1];
          const low = q === 0 || q === prof.length - 2;
          B.quad('main', P(b, o0, h0), P(a, o0, h0), P(a, o1, h1), P(b, o1, h1), low ? c0 : c1, low ? d0 : d1, null, 0, 0.34);
        }
        for (const s of [-1, 1]) {
          // kerb and hand rail
          B.quad('main', ...(s > 0 ? [P(a, hw * s, 0.35), P(b, hw * s, 0.35), P(b, (hw - 0.9) * s, 0.35), P(a, (hw - 0.9) * s, 0.35)] : [P(a, (hw - 0.9) * s, 0.35), P(b, (hw - 0.9) * s, 0.35), P(b, hw * s, 0.35), P(a, hw * s, 0.35)]), 0x8d8b85, DET.concrete, null, 0, 0.4);
          const f = [P(a, (hw - 0.9) * s, 0), P(b, (hw - 0.9) * s, 0), P(b, (hw - 0.9) * s, 0.35), P(a, (hw - 0.9) * s, 0.35)];
          if (s > 0) f.reverse();
          B.quad('main', ...f, (i / st) % 2 ? 0xd8a514 : 0x1a1a1a, DET.paint, null, 0, 0.7);
        }
        if (((i - i0) / st) % 3 === 0) {
          this._in(a.x, a.y, a.z, a.yaw, () => {
            const hex = L.tunnelLamp || 0xffb25c;
            for (const s of [-1, 1]) {
              B.box('detail', s * hw * 0.62 - 0.5, 6.55, -0.9, s * hw * 0.62 + 0.5, 6.75, 0.9, hex, 0, { emi: 50 });
              this.light(s * hw * 0.6, 6.2, 0, hex, 34, 24, 1.1);
            }
            if (L.inTunnel) L.inTunnel(this, B, hw, (i - i0) / st / 3);
          });
        }
      }
      // cover: grass or rock over the vault
      const cols = [-(hw + 13), -(hw + 5), -hw * 0.5, hw * 0.5, hw + 5, hw + 13];
      const lift = [9.2, 9.9, 10.9, 10.9, 9.9, 9.2];
      const cov = L.cover0 || [0x55603a, DET.grass];
      for (let i = i0; i < i1; i += st) {
        const a = F[i % n];
        const b = F[Math.min(i + st, i1) % n];
        for (let q = 0; q < cols.length - 1; q++) B.quad('main', P(a, cols[q], lift[q]), P(a, cols[q + 1], lift[q + 1]), P(b, cols[q + 1], lift[q + 1]), P(b, cols[q], lift[q]), cov[0], cov[1]);
      }
      // portals
      const [ph, pd] = L.portal || [0xa3967f, DET.stone];
      for (const [i, dir] of [[i0, 1], [i1, -1]]) {
        const s = F[i % n];
        this._in(s.x, s.y, s.z, dir > 0 ? s.yaw : s.yaw + Math.PI, () => {
          const W = hw + 14;
          const T = 12.6;
          const half = prof.slice(0, 6); // right half, ground to key stone
          for (const m of [-1, 1]) {
            for (let q = 0; q < half.length - 1; q++) {
              const [o0, h0] = half[q];
              const [o1, h1] = half[q + 1];
              const e = [[m * o0, h0, 0.15], [m * W, h0, 0.15], [m * W, h1, 0.15], [m * o1, h1, 0.15]];
              if (m < 0) e.reverse();
              B.quad('main', ...e, ph, pd, m > 0 ? [o0, h0, W, h0, W, h1, o1, h1] : [o1, h1, W, h1, W, h0, o0, h0]);
            }
            const e = [[0, 8.1, 0.15], [m * W, 8.1, 0.15], [m * W, T - 1.6, 0.15], [0, T, 0.15]];
            if (m < 0) e.reverse();
            B.quad('main', ...e, ph, pd);
            // voussoirs round the arch
            for (let q = 0; q < half.length - 1; q++) {
              const [o0, h0] = half[q];
              const [o1, h1] = half[q + 1];
              const g = 1.09;
              const v = [[m * o0, h0, 0.42], [m * (o0 * g + 0.3), h0 * 1.05, 0.42], [m * (o1 * g + 0.3 * (o1 ? 1 : 0)), h1 * 1.1, 0.42], [m * o1, h1, 0.42]];
              if (m < 0) v.reverse();
              B.quad('main', ...v, 0xc9bda4, DET.concrete);
              const u = [[m * o0, h0, 0.42], [m * o1, h1, 0.42], [m * o1, h1, -0.4], [m * o0, h0, -0.4]];
              if (m < 0) u.reverse();
              B.quad('main', ...u, 0xb6aa92, DET.concrete);
            }
          }
          B.box('main', -hw * 0.75, 10, 0.1, hw * 0.75, 11.4, 0.5, 0x2a2d33, DET.paint);
          this.board(dir > 0 ? L.portalSign ?? BOARD.danger : BOARD.gp, 0, 10.7, 0.54, hw * 1.45, 1.2, 0.8);
          for (const m of [-1, 1]) this.light(m * hw * 0.6, 9.6, 1.4, 0xffc070, 40, 26, 1.6);
        });
      }
    }
  }

  /** road lamps: [from, to, step, side ('alt' | 1 | -1 | 0 both), model, colour, power] */
  _buildLamps() {
    for (const [t0, t1, step, side, part = 'road_lamp', hex = 0xffb45e, power = 78] of this.look.lamps || []) {
      const len = (t1 - t0) * this.totalLength;
      const n = Math.floor(len / step);
      for (let i = 0; i < n; i++) {
        const t = wrap(t0 + ((i + 0.5) * step) / this.totalLength);
        const s = this.sampleAt(t);
        if (s.flag === 2 || this.fine[Math.floor(t * this.fineN)].cut) continue;
        const dead = this.rnd() < (this.look.deadLamps || 0);
        for (const k of side === 0 ? [-1, 1] : [side === 'alt' ? (i % 2 ? 1 : -1) : side]) {
          this.side(t, k, 2.75, () => {
            const p = this.world(0, 0, 0);
            const r = this.near(p[0], p[2], 30, 0);
            if (r && r.d < r.s.hw + 2) return;
            this.batch.model('detail', part, 0, -0.1, 0, 0, part === 'road_lamp' ? [1, 1.12, 1.1] : 1.25, dead ? { glow: 0x3a3a38 } : null);
            if (!dead) this.light(0, part === 'road_lamp' ? 7.2 : 4.1, part === 'road_lamp' ? 2.1 : 0, hex, power, 38, part === 'road_lamp' ? 1.7 : 1.2);
          });
        }
      }
    }
  }

  /** small sign on two posts, looking at the driver when `turn` is set by the caller */
  sign(idx, w = 3, h = 0.8, y = 2, glow = 0.3) {
    const B = this.batch;
    for (const s of [-1, 1]) B.box('detail', s * w * 0.4 - 0.05, -0.6, -0.05, s * w * 0.4 + 0.05, y + h / 2, 0.05, 0x5c6166, DET.paint, { met: 120 });
    B.box('detail', -w / 2 - 0.06, y - h / 2 - 0.06, 0.02, w / 2 + 0.06, y + h / 2 + 0.06, 0.08, 0x2a2d33, DET.paint);
    this.board(idx, 0, y, 0.1, w, h, glow);
  }

  /** arrow boards on the outside of the hard bends */
  chevrons() {
    let last = -99;
    for (let i = 0; i < this.fineN; i += 1) {
      const s = this.fine[i];
      if (Math.abs(s.k) < 0.0095 || s.flag === 2 || s.cut || i - last < 6) continue;
      last = i;
      const out = s.k > 0 ? 1 : -1;
      this.side(s.t, out, 3.1, () => {
        const p = this.world(0, 0, 0);
        const r = this.near(p[0], p[2], 30, 0);
        if (r && r.d < r.s.hw + 4) return;
        this.sign(s.k > 0 ? BOARD.left : BOARD.right, 3.4, 0.95, 1.7, 0.4);
      }, out * 0.62);
    }
  }

  // ---------------- pictures -----------------
  _buildBoards() {
    const pos = [];
    const uv = [];
    const col = [];
    const idx = [];
    for (const b of this.boards) {
      const k = pos.length / 3;
      const u0 = (b.idx % 2) * 0.5;
      const v1 = 1 - Math.floor(b.idx / 2) / ROWS;
      const v0 = v1 - 1 / ROWS;
      for (const p of b.q) pos.push(...p);
      const e = 0.004;
      uv.push(u0 + e, v0 + e, u0 + 0.5 - e, v0 + e, u0 + 0.5 - e, v1 - e, u0 + e, v1 - e);
      for (let i = 0; i < 4; i++) col.push(b.glow, b.glow, b.glow);
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    if (!idx.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aEm', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    this.lamps.bake(g, 0.2);
    this.boardTex = boardAtlas();
    const mat = new THREE.MeshLambertMaterial({ map: this.boardTex });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aEm; varying float vEm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEm = aEm.x;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vEm;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vEm * lampsOn();');
      patchNight(sh);
      // lampsOn is declared by the patch, which must come first
      sh.fragmentShader = sh.fragmentShader.replace('varying float vEm;', '').replace(NIGHT_GLSL, `${NIGHT_GLSL}\nvarying float vEm;`);
    };
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    this.group.add(m);
  }

  // ---------------- plants -----------------
  /** fn(x, z, gap, rnd) -> [kind, size] or nothing; one try every `step` metres */
  scatter(step, fn, pad = 120) {
    const b = this.bounds;
    const k = this.quality === 'potato' ? 1.9 : this.lowEnd ? 1.45 : this.quality === 'medium' ? 1.12 : 1;
    const st = step * k;
    for (let x = b.minX - pad; x < b.maxX + pad; x += st) {
      for (let z = b.minZ - pad; z < b.maxZ + pad; z += st) {
        const px = x + (this.rnd() - 0.5) * st * 0.95;
        const pz = z + (this.rnd() - 0.5) * st * 0.95;
        const g = this.gap(px, pz, 90);
        if (g < 4.5) continue;
        const t = fn(px, pz, g, this.rnd);
        if (!t) continue;
        const r = this.near(px, pz, 24);
        if (r && r.s.flag === 2 && g < 16) continue;
        if (this.taken(px, pz, 1.8)) continue;
        this.trees.push({ x: px, y: null, z: pz, sc: t[1], kind: t[0], rot: this.rnd() * 6.28, tint: this.rnd() });
      }
    }
  }

  taken(x, z, m = 0) {
    for (const r of this.rects) {
      const dx = x - r.x;
      const dz = z - r.z;
      if (Math.abs(dx * r.c - dz * r.s) < r.w + m && Math.abs(dx * r.s + dz * r.c) < r.d + m) return true;
    }
    return false;
  }

  _buildTrees() {
    const L = this.look;
    this.leafMat = foliageMaterial({ night: true });
    const R = 110;
    const map = new Map();
    for (const t of this.trees) {
      t.y = this.drawn(t.x, t.z) - 0.14;
      if (L.water !== undefined && t.y < L.water + 0.6) continue;
      const k = `${Math.floor(t.x / R)},${Math.floor(t.z / R)},${t.kind}`;
      const m = map.get(k);
      if (m) m.push(t);
      else map.set(k, [t]);
    }
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    const c = new THREE.Color();
    const o = [0, 0, 0];
    const T = L.leaf || [1, 1, 1];
    this.treeRegions = [];
    for (const list of map.values()) {
      const kind = list[0].kind;
      const near = new THREE.InstancedMesh(cachedTree(kind, this.lowEnd ? 1 : 0), this.leafMat, list.length);
      const far = new THREE.InstancedMesh(cachedTree(kind, this.lowEnd ? 2 : 1), this.leafMat, list.length);
      list.forEach((t, i) => {
        near.setMatrixAt(i, m4.compose(p.set(t.x, t.y, t.z), q.setFromAxisAngle(UP, t.rot), s.set(t.sc, t.sc * (0.92 + t.tint * 0.2), t.sc)));
        this.lamps.at(t.x, t.y + 3 * t.sc, t.z, 0, 1, 0, o, 0.75);
        const k = L.leafLamp ?? 5;
        near.setColorAt(i, c.setRGB((0.85 + t.tint * 0.32) * T[0] + o[0] * k, (0.92 + (1 - t.tint) * 0.14) * T[1] + o[1] * k, (0.84 + t.tint * 0.12) * T[2] + o[2] * k));
      });
      far.instanceMatrix = near.instanceMatrix;
      far.instanceColor = near.instanceColor;
      near.computeBoundingSphere();
      far.boundingSphere = near.boundingSphere;
      near.castShadow = !!this.shadows;
      this.treeRegions.push({ near, far, c: near.boundingSphere.center, r: near.boundingSphere.radius });
      this.group.add(near, far);
    }
  }

  _buildTufts() {
    this.tuftRegions = [];
    const L = this.look;
    if (this.quality === 'potato' || !L.tufts) return;
    const n = Math.floor(this.totalLength * L.tufts * (this.lowEnd ? 0.8 : this.quality === 'medium' ? 3 : 5.5));
    const map = new Map();
    const o = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const s = this.fine[Math.floor(this.rnd() * this.fineN)];
      if (s.flag || s.cut) continue;
      const side = this.rnd() < 0.5 ? 1 : -1;
      const d = s.hw + 2.7 + this.rnd() ** 1.8 * 17;
      const x = s.x + s.rx * d * side + s.tx * this.rnd() * 3;
      const z = s.z + s.rz * d * side + s.tz * this.rnd() * 3;
      if (this.gap(x, z, 40) < 2.5 || this.taken(x, z)) continue;
      const y = this.drawn(x, z);
      if (L.water !== undefined && y < L.water + 0.4) continue;
      const kind = this.rnd() < 0.13 ? 'bush' : 'tuft';
      const k = `${kind},${Math.floor(x / 55)},${Math.floor(z / 55)}`;
      const e = [x, y, z, this.rnd()];
      const m = map.get(k);
      if (m) m.push(e);
      else map.set(k, [e]);
    }
    const mat = foliageMaterial({ sway: 3, night: true });
    const G = { tuft: tuftGeometry(FOLIAGE.grass), bush: bushGeometry(1) };
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const c = new THREE.Color();
    const T = L.leaf || [1, 1, 1];
    for (const [k, list] of map) {
      const kind = k.split(',')[0];
      const im = new THREE.InstancedMesh(G[kind], mat, list.length);
      list.forEach(([x, y, z, r], i) => {
        const sc = kind === 'bush' ? 0.6 + r * 0.9 : 0.9 + r * 1.1;
        im.setMatrixAt(i, m4.compose(new THREE.Vector3(x, y - 0.05, z), q.setFromAxisAngle(UP, r * 40), new THREE.Vector3(sc, sc, sc)));
        this.lamps.at(x, y + 0.5, z, 0, 1, 0, o, 0.4);
        const h = L.leafLamp ?? 5;
        im.setColorAt(i, c.setRGB((0.9 + r * 0.3) * T[0] * (L.tuftTint?.[0] ?? 1) + o[0] * h, T[1] * (L.tuftTint?.[1] ?? 1) + o[1] * h, 0.9 * T[2] * (L.tuftTint?.[2] ?? 1) + o[2] * h));
      });
      im.computeBoundingSphere();
      this.tuftRegions.push(im);
      this.group.add(im);
    }
  }

  // ---------------- sky, water, weather -----------------
  _buildSky() {
    const S = this.look.sky;
    const V = (h) => {
      const c = new THREE.Color(h);
      return new THREE.Vector3(c.r, c.g, c.b);
    };
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      defines: { ...(S.stars ? { STARS: 1 } : {}), ...(S.moon ? { MOON: 1 } : {}), ...(S.clouds && this.quality !== 'potato' ? { CLOUDS: 1 } : {}) },
      uniforms: {
        uT: { value: 0 }, uTop: { value: V(S.top) }, uMid: { value: V(S.mid) }, uHor: { value: V(S.hor) }, uGlow: { value: V(S.glow) }, uCl: { value: V(S.cloud || 0xffffff) },
        uSun: { value: new THREE.Vector3(...S.sun).normalize() }, uFlash: { value: 0 }, uCov: { value: S.clouds || 0 }, uSunK: { value: S.sunK ?? 1 }, uMoonC: { value: V(S.moonColor || 0xe8ecf4) },
      },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uT, uFlash, uCov, uSunK; uniform vec3 uTop, uMid, uHor, uGlow, uCl, uSun, uMoonC; varying vec3 vP;
${ROAD_FRAG}
void main(){
  vec3 d = normalize(vP); float h = d.y;
  vec3 c = h > 0.2 ? mix(uMid, uTop, smoothstep(0.2, 0.8, h)) : mix(uHor, uMid, smoothstep(-0.02, 0.22, h));
  float s = max(dot(d, uSun), 0.0);
  c += uGlow * (pow(s, 3.0) * 0.35 + pow(s, 24.0) * 0.5) * (1.0 - smoothstep(0.0, 0.7, h));
#ifdef MOON
  float md = acos(clamp(s, 0.0, 1.0)); float r = 0.052;
  if (md < r) { vec3 e = normalize(cross(uSun, vec3(0.0, 1.0, 0.0))); vec3 f = cross(uSun, e); vec2 q = vec2(dot(d, e), dot(d, f)) / r; float cr = rn(q * 2.2 + 3.0) * 0.6 + rn(q * 5.0) * 0.4; c = mix(c, uMoonC * (0.75 + 0.55 * cr) * uSunK, smoothstep(r, r * 0.95, md)); }
  c += uMoonC * exp(-md * 9.0) * 0.16 * uSunK;
#else
  c += uGlow * pow(s, 900.0) * 9.0 * uSunK;
#endif
#ifdef STARS
  { vec2 q = vec2(atan(d.z, d.x) * 70.0, asin(d.y) * 90.0); vec2 i = floor(q); float r1 = rn1(i); vec2 f = fract(q) - 0.5 - (vec2(rn1(i + 3.1), rn1(i + 7.7)) - 0.5) * 0.7; c += step(0.94, r1) * smoothstep(0.09, 0.0, length(f)) * smoothstep(0.03, 0.3, h) * (0.6 + 0.4 * sin(uT * 2.0 + r1 * 90.0)); }
#endif
#ifdef CLOUDS
  if (h > 0.015) { vec2 p = d.xz / (h + 0.14) * 1.25 + vec2(uT * 0.008, uT * 0.004); float a = rn(p) * 0.52 + rn(p * 2.2 + 7.0) * 0.29 + rn(p * 5.3) * 0.19; float k = smoothstep(0.72 - uCov * 0.42, 0.92 - uCov * 0.36, a) * smoothstep(0.015, 0.2, h);
    float edge = smoothstep(0.35, 0.85, a); vec3 cl = uCl * (1.15 - edge * 0.62) + uGlow * pow(s, 5.0) * 0.55 * (1.0 - edge * 0.6); c = mix(c, cl + uFlash * vec3(0.5, 0.58, 0.8) * (0.4 + rn(p * 1.4 + 2.0)), k * 0.93); }
#endif
  c += uFlash * vec3(0.1, 0.12, 0.17);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 18), this.skyMat);
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    this.group.add(this.sky);
    this.hemi = new THREE.HemisphereLight(this.look.hemi[0], this.look.hemi[1], this.look.hemi[2] * (this.quality === 'high' ? 1 : this.quality === 'medium' ? 1.15 : this.trackDef.night > 0.5 ? 1.75 : 1.35));
    this.sun = new THREE.DirectionalLight(this.look.key[0], this.look.key[1]);
    this.sun.position.set(...S.sun).normalize().multiplyScalar(200);
    this._hemi0 = this.hemi.intensity;
    this._sun0 = this.sun.intensity;
    this.group.add(this.hemi, this.sun);
    if (this.quality === 'high' && !this.isMobile && this.look.shadow) {
      const c = this.sun;
      c.castShadow = true;
      c.shadow.mapSize.set(2048, 2048);
      Object.assign(c.shadow.camera, { left: -78, right: 78, top: 78, bottom: -78, near: 10, far: 420 });
      c.shadow.bias = -0.0006;
      c.shadow.normalBias = 0.05;
      c.shadow.autoUpdate = false;
      this.group.add(c.target);
      this.shadows = true;
    }
    // far hills, painted by the fog
    const ridge = [];
    const idx = [];
    const n = 96;
    for (let q = 0; q < 2; q++) {
      const R = 640 + q * 170;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const up = this.look.hills ? this.look.hills(a, q) : 60 + 90 * fbm(Math.cos(a) * 3 + q * 9, Math.sin(a) * 3 + 4) + q * 45;
        ridge.push(Math.cos(a) * R, -60, Math.sin(a) * R, Math.cos(a) * R, up, Math.sin(a) * R);
        if (i < n) {
          const k = q * (n + 1) * 2 + i * 2;
          idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(ridge, 3));
    g.setIndex(idx);
    this.ridge = new THREE.Mesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, fog: false, depthWrite: false,
      uniforms: { uA: { value: V(this.look.ridge ?? 0x222222) }, uB: { value: V(this.look.haze ?? this.trackDef.fogColor) }, uT2: { value: V(S.mid) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 uA, uB, uT2; varying vec3 vP; ${ROAD_FRAG}
void main(){ float a = atan(vP.z, vP.x); float n = rn(vec2(a * 34.0, vP.y * 0.05)) * 0.6 + rn(vec2(a * 110.0, vP.y * 0.14)) * 0.4; vec3 c = mix(uB, uA, smoothstep(-20.0, 95.0, vP.y + (n - 0.5) * 46.0)); c *= 0.86 + 0.28 * n; if (length(vP.xz) > 700.0) c = mix(c, uT2, 0.35); gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`,
    }));
    this.ridge.frustumCulled = false;
    this.ridge.renderOrder = -9;
    this.group.add(this.ridge);
  }

  makeEnv(renderer) {
    if (this.envRT || !renderer) return this.envRT?.texture || null;
    const sc = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 14), this.skyMat);
    const gr = new THREE.Mesh(new THREE.CircleGeometry(48, 24), new THREE.MeshBasicMaterial({ color: this.look.floorTint ?? 0x33332c }));
    gr.rotation.x = -Math.PI / 2;
    gr.position.y = -2.5;
    sc.add(sky, gr);
    if (this.trackDef.night > 0.5) {
      // a few bright lamps so paint and chrome have something to show
      const lm = new THREE.MeshBasicMaterial({ color: new THREE.Color(this.look.envLamp ?? 0xffc080).multiplyScalar(9) });
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * 6.283;
        const b = new THREE.Mesh(new THREE.BoxGeometry(3, 0.7, 3), lm);
        b.position.set(Math.cos(a) * 26, 9 + (i % 3) * 5, Math.sin(a) * 26);
        sc.add(b);
      }
    }
    const pm = new THREE.PMREMGenerator(renderer);
    this.envRT = pm.fromScene(sc, 0.02, 0.1, 100);
    pm.dispose();
    sc.traverse((o) => { if (o.isMesh && o !== sky) { o.geometry.dispose(); } });
    sky.geometry.dispose();
    return this.envRT.texture;
  }

  _buildWater() {
    const L = this.look;
    const lava = (this.trackDef.chasmJumps || []).filter((j) => j.kind === 'lava');
    const rivers = (this.trackDef.chasmJumps || []).filter((j) => j.kind === 'river');
    if (L.water !== undefined || rivers.length) {
      const mat = new THREE.ShaderMaterial({
        transparent: true, fog: true,
        uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uT: { value: 0 }, uDeep: { value: new THREE.Color(L.waterColor?.[0] ?? 0x0b2a3a) }, uSky: { value: new THREE.Color(L.waterColor?.[1] ?? 0x7f9bb4) }, uGl: { value: new THREE.Color(L.sky.glow) }, uSun: { value: new THREE.Vector3(...L.sky.sun).normalize() }, uWave: { value: L.waves ?? 0.3 }, ...nightUniforms },
        vertexShader: `uniform float uT, uWave; varying vec3 vNw; varying float vH;
#include <fog_pars_vertex>
void main(){ vec4 w = modelMatrix * vec4(position, 1.0); float a = sin(w.x * 0.05 + uT * 1.1) + sin(w.z * 0.07 + uT * 0.8) + 0.6 * sin((w.x + w.z) * 0.13 + uT * 1.7); vH = a; w.y += a * uWave * 0.35; vNw = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
        fragmentShader: `uniform float uT, uWave; uniform vec3 uDeep, uSky, uGl, uSun; varying float vH;
#include <fog_pars_fragment>
${NIGHT_GLSL}${ROAD_FRAG}
void main(){
  vec2 p = vNw.xz; float a = rn(p * 0.22 + uT * 0.5), b = rn(p * 0.6 - uT * 0.7), c0 = rn(p * 1.7 + uT);
  vec3 N = normalize(vec3((a - 0.5) * 0.5 + (b - 0.5) * 0.3, 1.0, (b - 0.5) * 0.5 + (c0 - 0.5) * 0.25)); vec3 V = normalize(cameraPosition - vNw);
  float fr = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 4.0); vec3 c = mix(uDeep * (0.7 + 0.6 * a), uSky, fr * 0.8);
  c += uGl * pow(max(dot(reflect(-V, N), uSun), 0.0), 140.0) * 1.6;
  float foam = smoothstep(0.62, 0.86, a * 0.5 + b * 0.3 + c0 * 0.2 + vH * 0.05 * uWave) * uWave; c = mix(c, vec3(0.8) * (uSky + 0.15), clamp(foam, 0.0, 0.7));
  c += headLight(vec3(0.0, 1.0, 0.0)) * 0.05;
  gl_FragColor = vec4(c, 0.95);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
      });
      this.tick.push((now) => { mat.uniforms.uT.value = (now * 0.001) % 2000; });
      for (const j of rivers) {
        const s = this.sampleAt(j.t + 18 / this.totalLength);
        const g = new THREE.PlaneGeometry(330, 70, 40, 8);
        g.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(g, mat);
        let lo = 1e9;
        for (let a = -20; a <= 20; a += 4) lo = Math.min(lo, this.worldHeight(s.x + s.tx * a, s.z + s.tz * a));
        m.position.set(s.x, lo + 1.5, s.z);
        m.rotation.y = s.yaw;
        this.group.add(m);
      }
      if (L.water === undefined) return this._lava(lava);
      const geo = new THREE.PlaneGeometry(3000, 3000, 90, 90);
      geo.rotateX(-Math.PI / 2);
      this.water = new THREE.Mesh(geo, mat);
      this.water.position.set(this.bounds.cx, L.water, this.bounds.cz);
      this.water.frustumCulled = false;
      this.group.add(this.water);
    }
    this._lava(lava);
  }

  _lava(lava) {
    if (lava.length) {
      const mat = new THREE.ShaderMaterial({
        fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uT: { value: 0 } },
        vertexShader: `varying vec2 vP;
#include <fog_pars_vertex>
void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
        fragmentShader: `uniform float uT; varying vec2 vP;
#include <fog_pars_fragment>
${ROAD_FRAG}
void main(){ vec2 q = vP * 0.16; q += vec2(rn(q + uT * 0.07), rn(q.yx - uT * 0.05)) * 1.6; float a = rn(q * 1.5) * 0.6 + rn(q * 4.0 + uT * 0.12) * 0.4; float k = 1.0 - smoothstep(0.0, 0.16, abs(a - 0.5)); vec3 c = mix(vec3(0.035, 0.012, 0.01), vec3(0.9, 0.1, 0.01), smoothstep(0.1, 0.7, k)); c = mix(c, vec3(1.0, 0.62, 0.14) * 1.5, smoothstep(0.72, 1.0, k));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
      });
      for (const j of lava) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(150, j.chasmLen + 16), mat);
        const s = this.sampleAt(j.t);
        const off = 6.75 + j.chasmLen / 2 + 1.5;
        m.rotation.order = 'YXZ';
        m.rotation.set(-Math.PI / 2, s.yaw, 0);
        m.position.set(s.x + s.tx * off, j._mid.y - j._depth + 1.7, s.z + s.tz * off);
        this.group.add(m);
      }
      this.tick.push((now) => { mat.uniforms.uT.value = (now * 0.001) % 2000; });
    }
  }

  _buildHalos() {
    if (!this.halos.length) return;
    const pos = [];
    const col = [];
    const c = new THREE.Color();
    for (const [x, y, z, hex, s] of this.halos) {
      pos.push(x, y, z);
      c.set(hex);
      col.push(c.r, c.g, c.b, s);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aC', new THREE.Float32BufferAttribute(col, 4));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uH: { value: 900 }, uK: { value: this.look.haloK ?? 1 }, ...nightUniforms },
      vertexShader: `attribute vec4 aC; uniform float uH; varying vec3 vC; varying vec3 vNw; varying float vF; void main(){ vNw = position; vC = aC.rgb; vec4 v = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; float d = -v.z; gl_PointSize = min(uH * aC.w * 2.3 / max(d, 1.0), 420.0); vF = exp(-d * 0.0035) * smoothstep(1.5, 9.0, d); }`,
      fragmentShader: `uniform float uK; varying vec3 vC; varying float vF; ${NIGHT_GLSL} void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; float a = pow(1.0 - r, 2.6) * 0.62 + pow(max(0.0, 1.0 - r * 3.6), 2.0) * 1.1; gl_FragColor = vec4(vC * a * vF * uK * lampsOn(), 1.0);
  #include <colorspace_fragment>
}`,
    });
    this.haloMat = mat;
    const m = new THREE.Points(g, mat);
    m.frustumCulled = false;
    m.renderOrder = 4;
    this.group.add(m);
  }

  /** rain, dead leaves, embers or dust in a box that follows the camera */
  _buildWeather() {
    const w = this.look.weather;
    if (!w || this.quality === 'potato') return;
    const rain = w.kind === 'rain';
    const n = Math.floor((w.n || 900) * (this.lowEnd ? 0.4 : 1));
    const pos = [];
    const rnd = this.rnd;
    for (let i = 0; i < n; i++) {
      const p = [rnd(), rnd(), rnd()];
      if (rain) pos.push(...p, 0, ...p, 1);
      else pos.push(...p, rnd());
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 4) * 3), 3));
    g.setAttribute('aP', new THREE.Float32BufferAttribute(pos, 4));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: w.kind === 'embers' ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uT: { value: 0 }, uC: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color(w.color) }, uA: { value: w.alpha ?? 0.4 }, uH: { value: 900 }, uV: { value: new THREE.Vector3(...(w.v || [1, -20, 0.5])) } },
      vertexShader: `attribute vec4 aP; uniform float uT, uH; uniform vec3 uC, uV; varying float vA; varying float vS;
void main(){ vec3 B = vec3(60.0, 26.0, 60.0); vec3 p = aP.xyz * B + uV * uT${rain ? '' : ' + vec3(sin(uT * 0.9 + aP.w * 40.0), sin(uT * 0.7 + aP.w * 20.0) * 0.5, cos(uT * 0.8 + aP.w * 30.0)) * 1.6'}; p = mod(p - uC + B * 0.5, B) + uC - B * 0.5;
${rain ? 'p -= normalize(uV) * aP.w * 0.95;' : ''} vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; float d = -v.z; vA = smoothstep(30.0, 12.0, d) * smoothstep(0.6, 3.0, d); vS = aP.w; ${rain ? '' : `gl_PointSize = uH * ${(w.size || 0.06).toFixed(3)} * (0.6 + aP.w) / max(d, 0.5);`} }`,
      fragmentShader: `uniform vec3 uCol; uniform float uA, uT; varying float vA; varying float vS; void main(){ float a = uA * vA; vec3 c = uCol; ${rain ? '' : w.kind === 'leaves' ? 'vec2 q = gl_PointCoord - 0.5; float t = uT * 3.0 + vS * 60.0; q = mat2(cos(t), sin(t), -sin(t), cos(t)) * q; q.x /= 0.35 + 0.65 * abs(sin(t * 1.3)); if (abs(q.x) * 1.6 + q.y * q.y * 3.0 > 0.36) discard; c *= 0.7 + vS * 0.6;' : 'float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; a *= 1.0 - r;'} gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}`,
    });
    const m = rain ? new THREE.LineSegments(g, mat) : new THREE.Points(g, mat);
    m.frustumCulled = false;
    m.renderOrder = 5;
    this.weather = m;
    this.group.add(m);
  }

  // ---------------- race objects -----------------
  _buildItemBoxes() {
    let id = 0;
    const cols = this.quality === 'potato' ? [-5.5, 5.5] : [-7, 0, 7];
    for (const t of this.trackDef.itemBoxT || []) {
      const s = this.sampleAt(t);
      for (const lat of cols) {
        const x = s.x + s.rx * lat;
        const z = s.z + s.rz * lat;
        const mesh = createItemBoxMesh(this.quality);
        const gy = s.y + lat * s.bk;
        mesh.position.set(x, gy + 1.35, z);
        this.group.add(mesh);
        this.itemBoxes.push({ id: `box_${id++}`, x, z, gy, mesh, respawnAt: 0 });
      }
    }
  }

  triggerBoxBreakFx(x, y, z, hex = 0x38bdf8) {
    if (this.quality === 'potato') return;
    const gy = this.groundY(x, z);
    this._shard ||= new THREE.TetrahedronGeometry(0.3);
    const mat = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.92 });
    const ring = createShockwaveRingMesh();
    ring.material = ring.material.clone();
    ring.material.color.setHex(hex);
    ring.position.set(x, gy + 0.22, z);
    ring.scale.setScalar(0.8);
    this.group.add(ring);
    const shards = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283 + Math.random() * 0.4;
      const v = 6 + Math.random() * 6;
      const m = new THREE.Mesh(this._shard, mat);
      m.position.set(x, gy + (y || 1.35), z);
      this.group.add(m);
      shards.push({ mesh: m, vx: Math.cos(a) * v, vy: 5.5 + Math.random() * 4.5, vz: Math.sin(a) * v });
    }
    this.boxBursts.push({ shards, ring, mat, life: 0.55, maxLife: 0.55, gy });
  }

  _buildAmbushers() {
    const ids = this.activeRaceEntities;
    if (!ids.length) return;
    const ts = this.trackDef.ambushT || [];
    const n = Math.min(ts.length, ids.length);
    for (let i = 0; i < n; i++) {
      const s = this.sampleAt(ts[i]);
      const side = i % 2 ? -1 : 1;
      const d = this.roadWidth / 2 + 5.6;
      const x = s.x + s.rx * side * d;
      const z = s.z + s.rz * side * d;
      const id = ids[i % ids.length];
      const g = this.baked((B) => {
        // a scaffold with a red lamp
        for (const [a, b] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) B.box('detail', a - 0.09, -2, b - 0.09, a + 0.09, 3.6, b + 0.09, 0x4a4d52, DET.paint, { met: 130 });
        B.box('main', -2, 3.45, -2, 2, 3.65, 2, 0x7a5c40, DET.planks);
        for (const h of [0.9, 2.2]) {
          B.box('detail', -1.75, h, 1.66, 1.75, h + 0.1, 1.74, 0x4a4d52, DET.paint);
          B.box('detail', -1.75, h, -1.74, 1.75, h + 0.1, -1.66, 0x4a4d52, DET.paint);
        }
        B.box('detail', -2, 3.0, 1.98, 2, 3.45, 2.06, 0xc42a2a, DET.paint, { emi: 14 });
      });
      g.position.set(x, s.y, z);
      g.rotation.y = s.yaw - (side * Math.PI) / 2;
      let rig = null;
      try {
        rig = buildCalvanicoEntity(id, this.TEX, false);
        rig.position.y = 3.66;
        rig.scale.setScalar(id === 'ziobenni' ? 1.15 : 1.5);
        g.add(rig);
      } catch {}
      this.group.add(g);
      this.ambushers.push({ entityId: id, t: ts[i], x, y: s.y + 6.2, z, roadX: s.x, roadZ: s.z, rx: s.rx, rz: s.rz, rig, nextThrowAt: 9500 + i * 3500 });
    }
  }

  /** an animatronic standing out there. It is gone when you come close. */
  watcher(id, x, z, y, yaw, scale = 1.25) {
    if (this.quality === 'potato' || (this.isMobile && this.watchers.length >= 3)) return;
    try {
      const rig = buildCalvanicoEntity(id, this.TEX, false);
      rig.scale.setScalar(scale);
      rig.position.set(x, y, z);
      rig.rotation.y = yaw;
      rig.visible = false;
      this.group.add(rig);
      this.watchers.push({ rig, x, z, gone: false });
    } catch {}
  }

  setStartLightsState(stage) {
    this.startLights.forEach((m, i) => m.color.setHex(stage >= 4 ? 0x22ff66 : stage > i ? 0xff2a1a : 0x261010));
  }

  // ---------------- every frame -----------------
  updateAnimated(now, dt, cam = null, me = null) {
    for (const b of this.itemBoxes) {
      const on = now >= b.respawnAt;
      b.mesh.visible = on;
      if (!on) continue;
      b.mesh.rotation.y += dt * 1.9;
      const s = now - b.respawnAt;
      b.mesh.scale.setScalar(s < 320 && b.respawnAt > 0 ? Math.min(1, s / 320) : 1);
      if (this.quality !== 'potato') b.mesh.position.y = b.gy + 1.35 + Math.sin(now * 0.004 + b.z) * 0.2;
    }
    for (let i = this.boxBursts.length - 1; i >= 0; i--) {
      const b = this.boxBursts[i];
      b.life -= dt;
      if (b.life <= 0) {
        for (const s of b.shards) this.group.remove(s.mesh);
        this.group.remove(b.ring);
        b.mat.dispose();
        b.ring.material.dispose();
        this.boxBursts.splice(i, 1);
        continue;
      }
      const f = b.life / b.maxLife;
      b.mat.opacity = f;
      b.ring.scale.setScalar(0.8 + (1 - f) * 4.2);
      b.ring.material.opacity = f * 0.85;
      for (const s of b.shards) {
        s.vy -= 18 * dt;
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y = Math.max(b.gy + 0.2, s.mesh.position.y + s.vy * dt);
        s.mesh.position.z += s.vz * dt;
        s.mesh.rotation.x += dt * 8;
        s.mesh.rotation.y += dt * 6;
        s.mesh.scale.setScalar(Math.max(0.1, f));
      }
    }
    for (const a of this.ambushers) {
      const arm = a.rig?.userData?.armR?.shoulder;
      if (arm) arm.rotation.x = -1.35 + Math.sin(now * 0.007 + a.t * 10) * 0.4;
    }
    for (const r of this.airRings) r.mesh.rotation.z += dt * 1.1;
    for (const m of this.movingBarriers) {
      // same place for everybody: it only depends on the clock
      m.lat = Math.sin(now * 0.001 * m.speed + m.phase) * m.maxLat;
      m.x = m.baseX + m.rx * m.lat;
      m.z = m.baseZ + m.rz * m.lat;
      m.mesh.position.set(m.x, m.y + m.lat * m.bk + 0.02, m.z);
      const w = m.mesh.userData.swing;
      if (w) w(now, m);
    }
    for (const f of this.tick) f(now, dt, cam, me, this);
    if (!cam) return;
    const p = cam.position;
    const T = (now * 0.001) % 4000;
    wind.value = T;
    this.sky.position.copy(p);
    this.ridge.position.set(p.x, this.look.ridgeY ?? 0, p.z);
    this.skyMat.uniforms.uT.value = T;
    if (this.weather) {
      this.weather.material.uniforms.uT.value = T;
      this.weather.material.uniforms.uC.value.copy(p);
      this.weather.visible = !this._inside;
    }
    if (this.haloMat || this.weather) {
      const h = (cam.projectionMatrix.elements[5] * (this._vh ||= window.innerHeight * Math.min(window.devicePixelRatio || 1, 1.5))) / 2;
      if (this.haloMat) this.haloMat.uniforms.uH.value = h;
      if (this.weather) this.weather.material.uniforms.uH.value = h;
    }
    this._cullN = ((this._cullN || 0) + 1) % 5;
    if (this._cullN === 1) this._cull(p);
    this._lightning(now);
    this._scares(now, dt, p, me);
  }

  _cull(p) {
    if (this.shadows) {
      const f = this._fwd || { x: 0, z: -1 };
      const x = p.x + f.x * 52;
      const z = p.z + f.z * 52;
      const S = this.look.sky.sun;
      const l = Math.hypot(...S);
      this.sun.target.position.set(x, p.y - 3, z);
      this.sun.target.updateMatrixWorld();
      this.sun.position.set(x + (S[0] / l) * 210, p.y + (S[1] / l) * 210, z + (S[2] / l) * 210);
      this.sun.shadow.needsUpdate = true;
    }
    const rd = this.near(p.x, p.z, 20);
    this._inside = !!rd && rd.s.flag === 2;
    const far = this.look.view ?? 700;
    const view = this.quality === 'potato' ? Math.min(far, 260) : this.lowEnd ? Math.min(far, 380) : far;
    const det = this.quality === 'high' ? 170 : this.quality === 'medium' ? 120 : 75;
    this.batch.cull(p.x, p.y, p.z, view, det, 0, this.quality === 'high' ? 70 : 32);
    const nd = this.quality === 'high' ? 60 : this.quality === 'medium' ? 32 : 10;
    for (const t of this.treeRegions) {
      const d = Math.hypot(t.c.x - p.x, t.c.z - p.z) - t.r;
      t.near.visible = d < nd;
      t.far.visible = !t.near.visible && d < view;
    }
    const td = this.quality === 'high' ? 75 : this.quality === 'medium' ? 50 : 28;
    for (const t of this.tuftRegions) t.visible = Math.hypot(t.boundingSphere.center.x - p.x, t.boundingSphere.center.z - p.z) - t.boundingSphere.radius < td;
    for (const t of this.crowds || []) t.visible = Math.hypot(t.boundingSphere.center.x - p.x, t.boundingSphere.center.z - p.z) - t.boundingSphere.radius < det * 1.3;
    for (const m of this.tiles) {
      const s = m.geometry.boundingSphere;
      m.visible = Math.hypot(s.center.x - p.x, s.center.z - p.z) - s.radius < view * 1.1;
    }
    const U = this.roadMat.userData.lamps;
    if (U) {
      // the six lamps that mirror in the road: nearest ahead of the camera
      const L = this.lamps.list;
      const best = [];
      const f = this._fwd || { x: 0, z: -1 };
      for (const l of L) {
        if (l.power < 20) continue;
        const dx = l.x - p.x;
        const dz = l.z - p.z;
        const d = Math.hypot(dx, dz);
        if (d > 130 || (dx * f.x + dz * f.z) / (d + 0.1) < 0.2) continue;
        best.push([d, l]);
      }
      best.sort((a, b) => a[0] - b[0]);
      for (let i = 0; i < 6; i++) {
        const l = best[i]?.[1];
        U.uLp.value[i].set(l?.x ?? 0, l?.y ?? 900, l?.z ?? 0, l ? 1 : 0);
        if (l) U.uLc.value[i].set(l.r / l.power, l.g / l.power, l.b / l.power).multiplyScalar(5);
      }
    }
  }

  setView(fx, fz) {
    this._fwd = { x: fx, z: fz };
  }

  _lightning(now) {
    const L = this.look.lightning;
    if (!L) return;
    if (!this._nextBolt) this._nextBolt = now + 5000;
    if (now > this._nextBolt) {
      this._bolt = now;
      this._nextBolt = now + L[0] + Math.random() * L[1];
      if (this.onThunder) setTimeout(() => this.onThunder?.(), 500 + Math.random() * 1400);
    }
    const a = now - (this._bolt || -9999);
    const k = a < 700 ? Math.max(0, 1 - a / 700) * (Math.floor(a / 70) % 2 ? 0.35 : 1) : 0;
    if (k !== this._flash) {
      this._flash = k;
      this.skyMat.uniforms.uFlash.value = k;
      this.hemi.intensity = this._hemi0 * (1 + k * (L[2] ?? 3));
    }
  }

  _scares(now, dt, p, me) {
    for (const w of this.watchers) {
      const d = Math.hypot(w.x - p.x, w.z - p.z);
      if (d < 34) w.gone = true;
      else if (d > 190) w.gone = false;
      w.rig.visible = !w.gone && d < (this.look.watch ?? 150);
      if (w.rig.visible) w.rig.rotation.y = Math.atan2(p.x - w.x, p.z - w.z);
    }
    const u = nightUniforms.uOut.value;
    const b = this._black;
    if (b) {
      const a = (now - b.at) / 1000;
      if (a > b.dur + 1.2) {
        this._black = null;
        u.w = 0;
      } else {
        const on = a < 0.5 ? (Math.floor(a * 14) % 2 ? 0.2 : 1) : a > b.dur ? (Math.floor(a * 11) % 2 ? 1 : 0.1) : 1;
        u.set(b.x, b.z, b.r, on);
      }
    } else if (me) {
      for (const k of this.blackouts) {
        if (now < (k.next || 0) || Math.hypot(k.x - me.x, k.z - me.z) > 46) continue;
        k.next = now + 60000;
        this._black = { ...k, at: now };
        this.onBlackout?.();
        break;
      }
    }
  }

  /** the lamps around this place go out when the player gets there */
  blackout(t, r = 130, dur = 4) {
    const s = this.sampleAt(t);
    this.blackouts.push({ x: s.x, z: s.z, r, dur });
  }

  headlights(x, y, z, yaw, pitch, k) {
    const u = nightUniforms;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    u.uHead.value.set(x + fx * 1.9, y + 0.75, z + fz * 1.9, k * (this.look.head ?? 1.6));
    u.uHeadD.value.set(fx, Math.tan(pitch) - 0.05, fz).normalize();
  }

  dispose() {
    nightUniforms.uHead.value.w = 0;
    nightUniforms.uOut.value.w = 0;
    this.group.traverse((o) => {
      if (o.userData?.shared) return;
      if (o.geometry && !o.geometry.userData?.keep) o.geometry.dispose?.();
      const m = o.material;
      if (m && !o.userData?.shared) for (const q of Array.isArray(m) ? m : [m]) q.dispose?.();
      if (o.isInstancedMesh) o.dispose();
    });
    this.boardTex?.dispose();
    this.envRT?.dispose();
  }
}

for (const k of ['sbox', 'prop', 'lamp', 'bench', 'fence', 'mesh', 'hedge', 'pad', 'billboard', '_busStop', '_church', '_cemetery', '_plaza', '_park', '_stall', '_fair', '_stadium', '_pylon']) {
  RaceWorld.prototype[k] = RoyaleIsland.prototype[k];
}
Object.assign(RaceWorld.prototype, HouseMixin);
// only the outside of the buildings is ever seen from a car
RaceWorld.prototype.house = function house(x, z, plan, o = {}) {
  return HouseMixin.house.call(this, x, z, plan, { lit: this.look.lit ?? 0.4, ...o, shell: true, chest: 0 });
};
