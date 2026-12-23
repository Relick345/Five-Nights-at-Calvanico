// ============================================================================
// Real surfaces for the outdoor worlds: one texture array (grass, bark, brick,
// roof tiles, asphalt...) shared by Royale, GP and the gardens, so a whole
// town still costs one material. Built by scripts/blender/build_textures.py.
//   albedo  ratio/2 (0.5 keeps the vertex colour)   normal  RG normal, B rough
// ============================================================================
import * as THREE from 'three';

export const VER = '20261224c';
export const LAYER = {
  grass: 0, dirt: 1, sand: 2, rock: 3, asphalt: 4, plaster: 5, brick: 6, planks: 7, roof: 8, stone: 9,
  paving: 10, metal: 11, tile: 12, concrete: 13, leaf: 14, parquet: 15, cobble: 16, bark: 17, paint: 18, wood: 19, fabric: 20,
};
export const LAYER_COUNT = 21;
/** metres covered by one repeat of every layer */
export const LAYER_M = [3, 3, 3, 4.5, 3, 3, 2, 2.4, 2.4, 3, 2.4, 2, 1.8, 4, 1.6, 2, 2, 1.4, 2, 1.2, 0.5];

const small = () => /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || window.__lowEnd === true;
const uniforms = { uSurfA: { value: null }, uSurfN: { value: null }, uSurfOn: { value: 0 } };
export const surfaceUniforms = uniforms;
let job = null;
let foliageJob = null;

// flat grey until the picture arrives: worlds can be built before the textures are ready
function blank(v) {
  const t = new THREE.DataArrayTexture(new Uint8Array(4 * LAYER_COUNT).map((_, i) => v[i & 3]), 1, 1, LAYER_COUNT);
  t.needsUpdate = true;
  return t;
}
uniforms.uSurfA.value = blank([127, 127, 127, 255]);
uniforms.uSurfN.value = blank([127, 127, 220, 255]);

async function picture(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
}
async function strip(name) {
  const bmp = await picture(new URL(`../assets/surf/${name}${small() ? '_s' : ''}.webp?v=${VER}`, import.meta.url));
  const N = bmp.width;
  const c = document.createElement('canvas');
  c.width = N;
  c.height = N;
  const g = c.getContext('2d', { willReadFrequently: true });
  const data = new Uint8Array(N * N * 4 * LAYER_COUNT);
  for (let i = 0; i < LAYER_COUNT; i++) {
    g.drawImage(bmp, 0, i * N, N, N, 0, 0, N, N);
    data.set(g.getImageData(0, 0, N, N).data, i * N * N * 4);
    if (i % 5 === 4) await new Promise((k) => setTimeout(k)); // keep the lobby smooth
  }
  bmp.close();
  const t = new THREE.DataArrayTexture(data, N, N, LAYER_COUNT);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = small() ? 2 : 8;
  t.needsUpdate = true;
  t.onUpdate = () => { t.source.data.data = null; t.onUpdate = null; }; // the GPU has its own copy
  return t;
}
export function loadSurfaces() {
  if (!job) {
    job = Promise.all([strip('albedo'), strip('normal')]).then(([a, n]) => {
      uniforms.uSurfA.value = a;
      uniforms.uSurfN.value = n;
      uniforms.uSurfOn.value = 1;
      return uniforms;
    });
    job.catch((e) => { console.warn('[surfaces]', e.message); job = null; });
  }
  return job;
}

/** the graphics card lost its memory (phone in the background): fetch the pictures again */
export function restoreSurfaces() {
  if (!job) return;
  uniforms.uSurfOn.value = 0;
  uniforms.uSurfA.value = blank([127, 127, 127, 255]);
  uniforms.uSurfN.value = blank([127, 127, 220, 255]);
  job = null;
  loadSurfaces().catch(() => {});
}

/** GLSL: declarations + helpers. Sample with surf(layer, uvMetres) */
export const SURF_GLSL = `
precision highp sampler2DArray;
uniform sampler2DArray uSurfA; uniform sampler2DArray uSurfN;
float surfM(float l){
  ${LAYER_M.map((m, i) => `if (l < ${i}.5) return ${(1 / m).toFixed(5)};`).join('\n  ')}
  return 0.5;
}
vec3 surfN(vec3 n, vec3 pos, vec2 uv, vec2 t, float k){
  vec3 q0 = dFdx(pos), q1 = dFdy(pos); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 a = cross(q1, n), b = cross(n, q0);
  vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
  float d = max(dot(T, T), dot(B, B));
  if (d <= 0.0) return n;
  float s = inversesqrt(d) * k;
  return normalize(n + (T * t.x + B * t.y) * s);
}
`;

/** leaves, needles, grass blades: 4 x 2 cells */
export const FOLIAGE = { oak: 0, olive: 1, fir: 2, pine: 3, bush: 4, grass: 5, flowers: 6, ivy: 7 };
export const foliageTex = new THREE.Texture();
foliageTex.colorSpace = THREE.SRGBColorSpace;
export function loadFoliage() {
  if (!foliageJob) {
    foliageJob = new Promise((ok, no) => {
      new THREE.ImageLoader().load(new URL(`../assets/surf/foliage${small() ? '_s' : ''}.webp?v=${VER}`, import.meta.url).href, (im) => {
        foliageTex.image = im;
        foliageTex.anisotropy = small() ? 1 : 4;
        foliageTex.needsUpdate = true;
        foliageUniform.uFolOn.value = 1;
        ok(foliageTex);
      }, undefined, no);
    });
    foliageJob.catch(() => { foliageJob = null; });
  }
  return foliageJob;
}
export const foliageUniform = { uFolOn: { value: 0 } };
