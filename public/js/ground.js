// Natural ground: grass, dirt, sand, rock and forest floor mixed per vertex.
//   aCol  colour (square root of the linear value)   aMix  dirt, sand, rock, forest floor
import * as THREE from 'three';
import { SURF_GLSL, surfaceUniforms } from './surfaces.js';
import { patchNight } from './nightlight.js';

export function groundMaterial({ rich = true, bump = true, night = false } = {}) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, surfaceUniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aCol;\nattribute vec4 aMix;\nvarying vec3 vTc;\nvarying vec4 vMx;\nvarying vec2 vGw;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTc = aCol.rgb; vMx = aMix; vGw = position.xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vTc;\nvarying vec4 vMx;\nvarying vec2 vGw;\n${rich ? SURF_GLSL : ''}\nvec3 gN = vec3(0.0);
float gH(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float gNo(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(gH(i), gH(i+vec2(1,0)), f.x), mix(gH(i+vec2(0,1)), gH(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `diffuseColor.rgb *= vTc * vTc;
${rich ? `{
vec2 g = vGw / 3.0; vec2 dx = dFdx(g), dy = dFdy(g);
vec4 w = vMx; float gw = max(0.0, 1.0 - w.x - w.y - w.z - w.w);
vec3 a = vec3(0.0); vec2 nn = vec2(0.0);
#define LAY(k, l, s) if (k > 0.015) { vec2 u = g * s; a += k * textureGrad(uSurfA, vec3(u, l), dx * s, dy * s).rgb; ${bump ? 'nn += k * (textureGrad(uSurfN, vec3(u, l), dx * s, dy * s).xy * 2.0 - 1.0);' : ''} }
LAY(gw, 0.0, 1.0)
LAY(w.x, 1.0, 1.0)
LAY(w.y, 2.0, 1.0)
LAY(w.z, 3.0, 0.55)
LAY(w.w, 14.0, 1.3)
a /= max(0.001, gw + w.x + w.y + w.z + w.w);
float far1 = gNo(vGw * 0.09) * 0.6 + gNo(vGw * 0.31) * 0.4;
diffuseColor.rgb *= pow(a * 2.0, vec3(1.5)) * (0.8 + 0.4 * far1);
gN = vec3(nn, 1.0);
}` : ''}`)
      .replace('#include <normal_fragment_maps>', bump ? '#include <normal_fragment_maps>\nnormal = surfN(normal, -vViewPosition, vGw, vec2(gN.x, -gN.y), 0.8);' : '#include <normal_fragment_maps>');
    if (night) patchNight(sh);
  };
  mat.customProgramCacheKey = () => `royground|${rich ? 1 : 0}|${bump ? 1 : 0}|${night ? 1 : 0}`;
  return mat;
}
