// ============================================================================
// Night lighting that costs nothing per lamp. Street lamps, windows and fires
// are baked into a vertex colour (aGlow) when the world is built; the head
// lamps of the player's car are worked out per pixel. A "blackout" bubble can
// switch the baked lamps off around a place.
// ============================================================================
import * as THREE from 'three';

export const nightUniforms = {
  uHead: { value: new THREE.Vector4(0, 1, 0, 0) }, // position, strength
  uHeadD: { value: new THREE.Vector3(0, 0, -1) },
  uOut: { value: new THREE.Vector4(0, 0, 1, 0) }, // x, z, radius, amount
};

export const NIGHT_GLSL = `
uniform vec4 uHead; uniform vec3 uHeadD; uniform vec4 uOut;
varying vec3 vNw;
float lampsOn(){ return 1.0 - uOut.w * (1.0 - smoothstep(uOut.z * 0.72, uOut.z, distance(vNw.xz, uOut.xy))); }
vec3 headLight(vec3 n){
  if (uHead.w <= 0.0) return vec3(0.0);
  vec3 d = vNw - uHead.xyz; float L = length(d); vec3 e = d / max(L, 0.1);
  vec3 f = normalize(vec3(e.x, (e.y - uHeadD.y) * 0.4, e.z));
  float side = dot(f.xz, normalize(uHeadD.xz)) * length(f.xz);
  float k = (smoothstep(0.8, 0.99, side) + 0.55 * smoothstep(0.35, 0.92, side)) * smoothstep(1.0, 9.0, L);
  k *= 1.35 * uHead.w / (1.0 + L * 0.01 + L * L * 0.0005) * (1.0 - smoothstep(75.0, 140.0, L));
  return vec3(1.0, 0.94, 0.82) * k * (0.3 + 0.7 * max(0.0, dot(n, -e) + 0.25));
}
`;

/** adds the night light to a three.js material inside onBeforeCompile */
export function patchNight(sh, { glow = true } = {}) {
  Object.assign(sh.uniforms, nightUniforms);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vNw;\n${glow ? 'attribute vec3 aGlow;\nvarying vec3 vGlow;' : ''}`)
    .replace('#include <project_vertex>', `#include <project_vertex>
{ vec4 nwp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  nwp = instanceMatrix * nwp;
#endif
  vNw = (modelMatrix * nwp).xyz; }
${glow ? 'vGlow = aGlow;' : ''}`);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>\n${NIGHT_GLSL}${glow ? 'varying vec3 vGlow;' : ''}`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * (headLight(inverseTransformDirection(normal, viewMatrix))${glow ? ' + vGlow * vGlow * 4.0 * lampsOn()' : ''});`);
}

// ---------------------------------------------------------------------------
/** lamps in a grid; `at` gives the light that reaches a point with a normal */
export class LampField {
  constructor(cell = 34) {
    this.cell = cell;
    this.map = new Map();
    this.list = [];
  }

  add(x, y, z, hex, power = 60, range = 34) {
    const c = new THREE.Color(hex);
    const l = { x, y, z, r: c.r * power, g: c.g * power, b: c.b * power, range: Math.min(range, this.cell * 1.45), power, hex };
    this.list.push(l);
    const n = Math.ceil(l.range / this.cell);
    const i = Math.floor(x / this.cell);
    const j = Math.floor(z / this.cell);
    for (let a = -n; a <= n; a++) {
      for (let b = -n; b <= n; b++) {
        const k = (i + a) * 4096 + j + b;
        const m = this.map.get(k);
        if (m) m.push(l);
        else this.map.set(k, [l]);
      }
    }
    return l;
  }

  at(x, y, z, nx, ny, nz, out, wrap = 0) {
    out[0] = out[1] = out[2] = 0;
    const near = this.map.get(Math.floor(x / this.cell) * 4096 + Math.floor(z / this.cell));
    if (!near) return out;
    for (const l of near) {
      const dx = l.x - x;
      const dy = l.y - y;
      const dz = l.z - z;
      const d2 = dx * dx + dy * dy + dz * dz;
      const r2 = l.range * l.range;
      if (d2 > r2) continue;
      const d = Math.sqrt(d2) + 0.01;
      const nl = ((nx * dx + ny * dy + nz * dz) / d) * (1 - wrap) + wrap;
      if (nl <= 0) continue;
      const w = 1 - (d2 / r2) * (d2 / r2);
      const e = (nl * w * w) / (d2 + 3);
      out[0] += l.r * e;
      out[1] += l.g * e;
      out[2] += l.b * e;
    }
    return out;
  }

  /** writes the aGlow attribute of a geometry that is already in world space */
  bake(g, wrap = 0) {
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const a = new Uint8Array(p.count * 4);
    const o = [0, 0, 0];
    const enc = (v) => Math.min(255, Math.sqrt(v * 0.25) * 255);
    const P = p.array;
    const byte = n.array instanceof Int8Array;
    const N = n.array;
    const st = n.itemSize;
    const k = byte ? 1 / 127 : 1;
    if (this.list.length) for (let i = 0; i < p.count; i++) {
      this.at(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * st] * k, N[i * st + 1] * k, N[i * st + 2] * k, o, wrap);
      a[i * 4] = enc(o[0]);
      a[i * 4 + 1] = enc(o[1]);
      a[i * 4 + 2] = enc(o[2]);
    }
    g.setAttribute('aGlow', new THREE.BufferAttribute(a, 4, true));
    return g;
  }
}
