import { bevel, detail } from './sculpt.js';
import * as THREE from 'three';
import { visualGeometry } from './visual_meshes.js';
import {
  VANTA_PAINTS,
  VANTA_WHEELS,
  VANTA_INTERIORS,
  VANTA_AERO_KITS,
  VANTA_POWER_TIERS,
  BIKE_PAINTS,
  BIKE_ENGINES,
  BIKE_TIRES,
  BIKE_SUSPENSIONS,
  BIKE_EXHAUSTS,
  sanitizeCarConfig,
  sanitizeBikeConfig,
} from './config.js';
import { buildCalvanicoEntity } from './models.js';

// =========================================================
// CACHED PROCEDURAL TEXTURES & SHARED GEOMETRIES (ULTRA-FAST FPS)
// =========================================================
let cachedManholeTex = null;
let cachedBrakeDiscTex = null;
let cachedCarbonTex = null;
let sharedGeos = null;

// Tiny zero-dependency BufferGeometry merger (converts to non-indexed pos+normal+uv) so complex multi-spoke rims & trims are 1 SINGLE draw call!
function mergeSimpleGeos(geoList) {
  let totalVerts = 0;
  const normalized = geoList.map((raw) => {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    totalVerts += g.attributes.position.count;
    return g;
  });
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const g of normalized) {
    const pos = g.attributes.position.array;
    const norm = g.attributes.normal.array;
    positions.set(pos, offset * 3);
    normals.set(norm, offset * 3);
    offset += g.attributes.position.count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.computeBoundingSphere();
  return merged;
}

function createBrakeDiscTexture() {
  if (cachedBrakeDiscTex) return cachedBrakeDiscTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const cx = 64;
  const cy = 64;
  ctx.fillStyle = '#3a3f47';
  ctx.fillRect(0, 0, 128, 128);

  // Metallic concentric rotor brushing
  const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, 62);
  grad.addColorStop(0, '#1e2128');
  grad.addColorStop(0.32, '#252932');
  grad.addColorStop(0.38, '#7a828f');
  grad.addColorStop(0.75, '#5f6773');
  grad.addColorStop(0.95, '#8c95a3');
  grad.addColorStop(1, '#262a31');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 62, 0, Math.PI * 2);
  ctx.fill();

  // Cross-drilled ventilation holes (matching GT reference photo!)
  ctx.fillStyle = '#14171c';
  for (let i = 0; i < 16; i++) {
    const baseA = (i / 16) * Math.PI * 2;
    for (let k = 0; k < 3; k++) {
      const r = 30 + k * 10;
      const a = baseA + k * 0.14;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedBrakeDiscTex = tex;
  return tex;
}

function createCarbonWeaveTexture() {
  if (cachedCarbonTex) return cachedCarbonTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#14161b';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      ctx.fillStyle = (x + y) % 16 === 0 ? '#232730' : '#181b22';
      ctx.fillRect(x, y, 6, 4);
      ctx.fillStyle = (x + y) % 16 === 0 ? '#181b22' : '#262b35';
      ctx.fillRect(x + 2, y + 4, 6, 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedCarbonTex = tex;
  return tex;
}

function buildExtrudedSideProfile(shape, width, bevelThick = 0.12, bevelSize = 0.07, bevelSegs = 2, curveSegs = 12) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: bevelThick > 0,
    bevelThickness: bevelThick,
    bevelSize,
    bevelSegments: bevelSegs,
    curveSegments: curveSegs,
  });
  geo.translate(0, 0, -width * 0.5);
  // Rotate -90 deg around Y: shape X maps to +Z (front=-2.45, rear=+2.38), shape Y stays Y, extrusion depth maps to X!
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildSculptedCarGeos() {
  // 1) PRIMARY GT COUPE BODY HULL (exact side silhouette matching photo, with carved front & rear wheel wells!)
  const hull = new THREE.Shape();
  // Start at lower front nose splitter edge (-2.42, 0.25)
  hull.moveTo(-2.42, 0.25);
  // Swept low aggressive nose up to headlight crease
  hull.quadraticCurveTo(-2.46, 0.44, -2.26, 0.57);
  // Sleek sloping hood over front arch to base of windshield
  hull.bezierCurveTo(-1.95, 0.72, -1.52, 0.84, -1.04, 0.87);
  // Door shoulder / beltline smoothly sweeping to muscular rear quarter haunch
  hull.bezierCurveTo(-0.32, 0.88, 0.48, 0.90, 1.08, 0.97);
  // Rear muscular fender crest dropping gently into integrated rear decklid lip
  hull.bezierCurveTo(1.58, 1.00, 2.02, 0.94, 2.30, 0.89);
  // Subtle rear ducktail kick & taillight recess
  hull.quadraticCurveTo(2.40, 0.84, 2.37, 0.68);
  // Rear bumper bevel down to diffuser
  hull.quadraticCurveTo(2.38, 0.46, 2.26, 0.29);
  hull.lineTo(1.88, 0.24);
  // Carved REAR wheel arch cutout (center z=1.36, y=0.43, r=0.49)
  hull.absarc(1.36, 0.43, 0.49, -0.36, Math.PI + 0.36, false);
  // Low sculpted sill between wheels
  hull.lineTo(-0.92, 0.23);
  // Carved FRONT wheel arch cutout (center z=-1.42, y=0.43, r=0.49)
  hull.absarc(-1.42, 0.43, 0.49, -0.36, Math.PI + 0.36, false);
  // Under-nose tuck back to front chin
  hull.lineTo(-2.12, 0.23);
  hull.quadraticCurveTo(-2.34, 0.22, -2.42, 0.25);
  const bodyHull = buildExtrudedSideProfile(hull, 1.78, 0.16, 0.08, 3, 14);

  // 2) FASTBACK GREENHOUSE / CANOPY (curved dark tinted glass dome flowing into rear deck)
  const canopyShape = new THREE.Shape();
  canopyShape.moveTo(-1.08, 0.83);
  // Raked windshield up to curved roof peak
  canopyShape.bezierCurveTo(-0.68, 1.15, -0.34, 1.32, 0.08, 1.33);
  // Fastback sloping rear glass flowing seamlessly to tail deck
  canopyShape.bezierCurveTo(0.66, 1.33, 1.24, 1.14, 1.84, 0.92);
  canopyShape.lineTo(1.76, 0.84);
  canopyShape.lineTo(-1.08, 0.83);
  const canopyGlass = buildExtrudedSideProfile(canopyShape, 1.30, 0.11, 0.05, 2, 12);

  // 3) GLOSS-CARBON ROOF CAP (contrasting black roof arch over greenhouse like photo!)
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-0.54, 1.21);
  roofShape.bezierCurveTo(-0.22, 1.35, 0.16, 1.37, 0.62, 1.28);
  roofShape.quadraticCurveTo(0.84, 1.23, 0.94, 1.18);
  roofShape.quadraticCurveTo(0.42, 1.29, -0.10, 1.30);
  roofShape.quadraticCurveTo(-0.36, 1.28, -0.54, 1.21);
  const roofCap = buildExtrudedSideProfile(roofShape, 1.22, 0.06, 0.03, 2, 10);

  // 4) PAINTED FASTBACK A/B/C-PILLAR ROOF ARCH FRAME (red arch framing the side glass like photo!)
  const archShape = new THREE.Shape();
  archShape.moveTo(-1.02, 0.86);
  archShape.bezierCurveTo(-0.62, 1.15, -0.26, 1.30, 0.12, 1.31);
  archShape.bezierCurveTo(0.64, 1.30, 1.14, 1.13, 1.68, 0.93);
  archShape.lineTo(1.42, 0.90);
  archShape.bezierCurveTo(0.98, 1.07, 0.56, 1.21, 0.12, 1.22);
  archShape.bezierCurveTo(-0.22, 1.22, -0.54, 1.09, -0.84, 0.87);
  archShape.closePath();
  const roofArchFrame = buildExtrudedSideProfile(archShape, 1.48, 0.05, 0.03, 2, 10);

  // 5) SIDE SCULPTED AIR INTAKE SCOOP (triangular dark carbon side duct behind door!)
  const scoopShape = new THREE.Shape();
  scoopShape.moveTo(0.32, 0.42);
  scoopShape.lineTo(0.92, 0.40);
  scoopShape.lineTo(0.88, 0.72);
  scoopShape.quadraticCurveTo(0.62, 0.56, 0.32, 0.42);
  const sideScoop = buildExtrudedSideProfile(scoopShape, 1.98, 0.03, 0.02, 1, 6);

  // 6) FRONT CARBON SPLITTER BLADE (low protruding race chin lip matching photo)
  const splitterShape = new THREE.Shape();
  splitterShape.moveTo(-2.54, 0.21);
  splitterShape.lineTo(-2.06, 0.20);
  splitterShape.lineTo(-2.06, 0.26);
  splitterShape.lineTo(-2.48, 0.26);
  splitterShape.closePath();
  const frontSplitter = buildExtrudedSideProfile(splitterShape, 2.04, 0.04, 0.02, 1, 4);

  // 7) SWAN-NECK GT WING AIRFOIL & ANGLED ENDPLATES (exact angled profile from photo!)
  const foilShape = new THREE.Shape();
  foilShape.moveTo(1.94, 1.28);
  foilShape.quadraticCurveTo(2.24, 1.34, 2.54, 1.37);
  foilShape.lineTo(2.55, 1.32);
  foilShape.quadraticCurveTo(2.24, 1.27, 1.95, 1.24);
  foilShape.closePath();
  const gtWingBlade = buildExtrudedSideProfile(foilShape, 2.02, 0.02, 0.015, 1, 6);

  const endplateShape = new THREE.Shape();
  endplateShape.moveTo(1.92, 1.21);
  endplateShape.lineTo(2.58, 1.32);
  endplateShape.lineTo(2.64, 1.46);
  endplateShape.lineTo(2.04, 1.38);
  endplateShape.closePath();
  const gtWingEndplate = buildExtrudedSideProfile(endplateShape, 0.045, 0.01, 0.01, 1, 4);

  const strutShape = new THREE.Shape();
  strutShape.moveTo(1.88, 0.90);
  strutShape.lineTo(2.06, 0.90);
  strutShape.lineTo(2.30, 1.28);
  strutShape.lineTo(2.14, 1.28);
  strutShape.closePath();
  const gtWingStrut = buildExtrudedSideProfile(strutShape, 0.055, 0.01, 0.01, 1, 4);

  // 8) CARVED WHEEL WELL LINERS (dark inner arches so zero see-through gaps!)
  const archLiner = new THREE.CylinderGeometry(0.475, 0.475, 0.46, 16, 1, false);
  archLiner.rotateZ(Math.PI / 2);

  // 9) SCULPTED CRESCENT BRAKE CALIPER (red multi-piston Brembo look!)
  const calShape = new THREE.Shape();
  calShape.absarc(0, 0, 0.295, -0.58, 0.58, false);
  calShape.absarc(0, 0, 0.215, 0.58, -0.58, true);
  calShape.closePath();
  const caliperGeo = buildExtrudedSideProfile(calShape, 0.11, 0.015, 0.01, 1, 10);

  return {
    bodyHull,
    canopyGlass,
    roofCap,
    roofArchFrame,
    sideScoop,
    frontSplitter,
    gtWingBlade,
    gtWingEndplate,
    gtWingStrut,
    archLiner,
    caliperGeo,
  };
}

function buildBakedWheelSpokes(style) {
  const parts = [];
  const addBar = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    parts.push(g);
  };

  if (style === 'y_split') {
    // 5 twin Y-spokes (10 outer tips!) — exact match to reference GT photo!
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      for (const sgn of [-1, 1]) {
        const g = new THREE.BoxGeometry(0.036, 0.26, 0.03);
        g.translate(0, 0.18, sgn * 0.048);
        g.rotateX(a + sgn * 0.13);
        parts.push(g);
      }
      // Inner stem connecting pair to center hub
      const stem = new THREE.BoxGeometry(0.04, 0.14, 0.046);
      stem.translate(0, 0.08, 0);
      stem.rotateX(a);
      parts.push(stem);
    }
  } else if (style === 'mesh') {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const g = new THREE.BoxGeometry(0.034, 0.31, 0.026);
      g.translate(0, 0.16, 0);
      g.rotateX(a + (i % 2 === 0 ? 0.18 : -0.18));
      parts.push(g);
    }
  } else if (style === 'turbine') {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const g = new THREE.BoxGeometry(0.038, 0.30, 0.068);
      g.translate(0, 0.16, 0);
      g.rotateZ(0.14);
      g.rotateX(a);
      parts.push(g);
    }
  } else if (style === 'aero_disc') {
    const disc = new THREE.CylinderGeometry(0.30, 0.30, 0.032, 16);
    disc.rotateZ(Math.PI / 2);
    parts.push(disc);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const fin = new THREE.BoxGeometry(0.046, 0.28, 0.04);
      fin.translate(0.008, 0.15, 0);
      fin.rotateX(a);
      parts.push(fin);
    }
  } else if (style === 'deep_dish') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const g = new THREE.BoxGeometry(0.044, 0.30, 0.056);
      g.translate(-0.02, 0.16, 0);
      g.rotateX(a);
      parts.push(g);
    }
  } else {
    // split5 / aero default
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      addBar(0.038, 0.31, 0.048, 0, 0.16, 0, a);
    }
  }

  return mergeSimpleGeos(parts);
}

function getSharedGeos() {
  if (sharedGeos) return sharedGeos;
  const tireFront = new THREE.CylinderGeometry(0.435, 0.435, 0.31, 20);
  tireFront.rotateZ(Math.PI / 2);
  const tireRear = new THREE.CylinderGeometry(0.445, 0.445, 0.36, 20);
  tireRear.rotateZ(Math.PI / 2);
  const rimOuter = new THREE.TorusGeometry(0.33, 0.032, 8, 22);
  rimOuter.rotateY(Math.PI / 2);
  const rimInnerBarrel = new THREE.CylinderGeometry(0.315, 0.315, 0.24, 16, 1, true);
  rimInnerBarrel.rotateZ(Math.PI / 2);
  const brakeDisc = new THREE.CylinderGeometry(0.285, 0.285, 0.038, 18);
  brakeDisc.rotateZ(Math.PI / 2);
  const hubCap = new THREE.CylinderGeometry(0.075, 0.075, 0.055, 12);
  hubCap.rotateZ(Math.PI / 2);
  const exhaustPipe = new THREE.CylinderGeometry(0.075, 0.085, 0.26, 10);
  exhaustPipe.rotateX(Math.PI / 2);
  const exhaustFlame = new THREE.ConeGeometry(0.11, 1.05, 8);
  exhaustFlame.rotateX(Math.PI / 2);
  const sparkCone = new THREE.ConeGeometry(0.24, 1.25, 6);
  sparkCone.rotateX(Math.PI / 2);
  const shadowPlane = new THREE.PlaneGeometry(3.15, 5.75);
  shadowPlane.rotateX(-Math.PI / 2);
  const shieldSphere = new THREE.IcosahedronGeometry(2.75, 1);

  const sculpted = buildSculptedCarGeos();
  const spokeGeos = {
    y_split: buildBakedWheelSpokes('y_split'),
    split5: buildBakedWheelSpokes('split5'),
    mesh: buildBakedWheelSpokes('mesh'),
    turbine: buildBakedWheelSpokes('turbine'),
    aero_disc: buildBakedWheelSpokes('aero_disc'),
    deep_dish: buildBakedWheelSpokes('deep_dish'),
  };

  sharedGeos = {
    ...sculpted,
    spokeGeos,
    tireFront,
    tireRear,
    rimOuter,
    rimInnerBarrel,
    brakeDisc,
    hubCap,
    exhaustPipe,
    exhaustFlame,
    sparkCone,
    shadowPlane,
    shieldSphere,
    manholeDisc: new THREE.CylinderGeometry(0.92, 0.96, 0.2, 16),
    manholeRing: new THREE.TorusGeometry(1.04, 0.065, 6, 16),
    rpgBody: new THREE.CylinderGeometry(0.16, 0.2, 1.65, 8),
    rpgWarhead: new THREE.ConeGeometry(0.28, 0.65, 8),
    rpgPlume: new THREE.ConeGeometry(0.22, 1.35, 6),
    trapTank: new THREE.CylinderGeometry(0.32, 0.32, 1.15, 10),
    trapChair: new THREE.BoxGeometry(0.9, 0.12, 0.9),
    trapRing: new THREE.RingGeometry(1.15, 1.38, 18),
  };
  return sharedGeos;
}




function createManholeTexture() {
  if (cachedManholeTex) return cachedManholeTex;
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d3138';
  ctx.fillRect(0, 0, 192, 192);

  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(96, 96, 84, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#181a1f';
  ctx.lineWidth = 4;
  for (let r = 26; r <= 72; r += 20) {
    ctx.beginPath();
    ctx.arc(96, 96, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('CALVANICO', 96, 93);
  ctx.fillStyle = '#ef4444';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('GHISA', 96, 110);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedManholeTex = tex;
  return tex;
}

function createNameplateSprite(text, colorHex = '#f8fafc') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 64);
  ctx.fillStyle = 'rgba(10, 8, 12, 0.84)';
  ctx.beginPath();
  ctx.roundRect(10, 10, 236, 44, 8);
  ctx.fill();
  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = "700 21px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(text || '').slice(0, 18), 128, 33);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(4.1, 0.96, 1);
  sp.renderOrder = 15;
  return sp;
}

function makeMat(type, params, perfTier) {
  if (perfTier === 'potato') {
    const basicParams = { color: params.color };
    if (params.map) basicParams.map = params.map;
    if (params.transparent) {
      basicParams.transparent = true;
      basicParams.opacity = params.opacity ?? 1;
    }
    if (params.emissive) {
      basicParams.emissive = params.emissive;
      basicParams.emissiveIntensity = params.emissiveIntensity ?? 0.5;
    }
    if (params.side !== undefined) basicParams.side = params.side;
    return new THREE.MeshLambertMaterial(basicParams);
  }
  if (perfTier === 'high' && type === 'physical') {
    return new THREE.MeshPhysicalMaterial(params);
  }
  const stdParams = {
    color: params.color,
    metalness: params.metalness ?? 0.25,
    roughness: params.roughness ?? 0.45,
  };
  if (params.map) stdParams.map = params.map;
  if (params.emissive) {
    stdParams.emissive = params.emissive;
    stdParams.emissiveIntensity = params.emissiveIntensity ?? 0.5;
  }
  if (params.transparent) {
    stdParams.transparent = true;
    stdParams.opacity = params.opacity ?? 1;
  }
  if (params.side !== undefined) stdParams.side = params.side;
  return new THREE.MeshStandardMaterial(stdParams);
}

// =========================================================
// SCULPTED FASTBACK GT COUPE BUILDER (SINGLE-DRAW-CALL SPOKES & EXTRUDED HULL)
// =========================================================
function buildVantaWheelAssembly(wheelSpec, isFront, sideSign, perfTier, sharedMats) {
  const g = getSharedGeos();
  const pivot = new THREE.Group();
  const width = isFront ? 0.31 : 0.36;

  const spinGroup = new THREE.Group();
  pivot.add(spinGroup);

  const tire = new THREE.Mesh(isFront ? g.tireFront : g.tireRear, sharedMats.tireMat);
  spinGroup.add(tire);

  const rimOuter = new THREE.Mesh(g.rimOuter, sharedMats.rimMat);
  rimOuter.position.x = sideSign * (width * 0.46);
  spinGroup.add(rimOuter);

  const brakeDisc = new THREE.Mesh(g.brakeDisc, sharedMats.discMat);
  brakeDisc.position.x = sideSign * (width * 0.22);
  spinGroup.add(brakeDisc);

  // Single merged BufferGeometry for ALL spokes of this rim style (1 draw call instead of 10!)
  const spokeGeo = g.spokeGeos[wheelSpec.spokeStyle] || g.spokeGeos.y_split;
  const spokesMesh = new THREE.Mesh(spokeGeo, sharedMats.rimMat);
  spokesMesh.position.x = sideSign * (width * 0.43);
  if (sideSign < 0) spokesMesh.scale.x = -1;
  spinGroup.add(spokesMesh);

  const cap = new THREE.Mesh(g.hubCap, sharedMats.capMat);
  cap.position.x = sideSign * (width * 0.46);
  spinGroup.add(cap);

  // Static sculpted crimson multi-piston caliper (matching reference GT photo!)
  const caliper = new THREE.Mesh(g.caliperGeo, sharedMats.caliperMat);
  caliper.position.set(sideSign * (width * 0.30), 0, 0);
  if (isFront) caliper.rotation.x = Math.PI; // Rear-facing on front axle, forward-facing on rear axle
  pivot.add(caliper);

  pivot.userData = { spinGroup, isFront };
  return pivot;
}

export function createVantaCarMesh(carConfig, opts = {}) {
  const cfg = sanitizeCarConfig(carConfig);
  const perfTier = opts.quality || 'medium';
  const paintSpec = VANTA_PAINTS.find((p) => p.id === cfg.paint) || VANTA_PAINTS[0];
  const wheelSpec = VANTA_WHEELS.find((w) => w.id === cfg.wheel) || VANTA_WHEELS[0];
  const intSpec = VANTA_INTERIORS.find((m) => m.id === cfg.interior) || VANTA_INTERIORS[0];
  const aeroSpec = VANTA_AERO_KITS.find((a) => a.id === cfg.aero) || VANTA_AERO_KITS[1];
  const powerSpec = VANTA_POWER_TIERS.find((p) => p.id === cfg.power) || VANTA_POWER_TIERS[0];
  const g = getSharedGeos();

  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);

  // Deep automotive metallic clearcoat paint (matches reference metallic crimson gleam!)
  const paintMat = makeMat(
    'physical',
    {
      color: paintSpec.hex,
      metalness: Math.max(0.55, paintSpec.metalness || 0.72),
      roughness: Math.min(0.24, paintSpec.roughness || 0.16),
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      emissive: paintSpec.hex,
      emissiveIntensity: perfTier === 'potato' ? 0.12 : 0.06,
    },
    perfTier
  );
  const carbonMat = makeMat(
    'standard',
    {
      color: 0x1a1c22,
      map: perfTier === 'potato' ? null : createCarbonWeaveTexture(),
      metalness: 0.48,
      roughness: 0.32,
    },
    perfTier
  );
  const blackTrimMat = makeMat('standard', { color: 0x0b0c10, metalness: 0.3, roughness: 0.55 }, perfTier);
  const glassMat = makeMat(
    'physical',
    {
      color: 0x101824,
      metalness: 0.72,
      roughness: 0.08,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.88,
    },
    perfTier
  );
  const seatMat = makeMat('standard', { color: intSpec.cabinHex, roughness: 0.72, metalness: 0.08 }, perfTier);
  const stitchMat = new THREE.MeshBasicMaterial({ color: intSpec.stitchHex });

  // 1) PRIMARY SCULPTED FASTBACK HULL (1 beveled extruded mesh!)
  const bodyMesh = new THREE.Mesh(g.bodyHull, paintMat);
  chassis.add(bodyMesh);

  // 2) TINTED FASTBACK CANOPY + GLOSS CARBON ROOF + PAINTED ROOF ARCHES
  const canopyMesh = new THREE.Mesh(g.canopyGlass, glassMat);
  chassis.add(canopyMesh);

  const roofMesh = new THREE.Mesh(g.roofCap, carbonMat);
  chassis.add(roofMesh);

  const archMesh = new THREE.Mesh(g.roofArchFrame, paintMat);
  chassis.add(archMesh);

  // 3) SCULPTED SIDE CARBON AIR INTAKES, CONTINUOUS SKIRTS, FRONT SPLITTER & REAR DIFFUSER
  const scoopMesh = new THREE.Mesh(g.sideScoop, blackTrimMat);
  chassis.add(scoopMesh);

  const splitterMesh = new THREE.Mesh(g.frontSplitter, carbonMat);
  chassis.add(splitterMesh);

  // Carbon rocker skirts & undertray
  const undertray = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.07, 2.25), carbonMat);
  undertray.position.set(0, 0.21, -0.02);
  chassis.add(undertray);

  // Dark wheel well backing liners so arches look deep & solid from every angle
  for (const [wx, wz] of [
    [-0.92, -1.42],
    [0.92, -1.42],
    [-0.94, 1.36],
    [0.94, 1.36],
  ]) {
    const liner = new THREE.Mesh(g.archLiner, blackTrimMat);
    liner.position.set(wx, 0.43, wz);
    chassis.add(liner);
  }

  // Front aggressive lower air intakes & aero wing mirrors + flush door handles
  const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.22, 0.16), blackTrimMat);
  frontGrille.position.set(0, 0.36, -2.38);
  chassis.add(frontGrille);
  if (perfTier !== 'potato') {
    const mesh = new THREE.Mesh(visualGeometry('vent'), blackTrimMat);
    mesh.scale.set(1.80, 0.37, 0.52);
    mesh.rotation.y = Math.PI;
    mesh.position.set(0, 0.36, -2.467);
    chassis.add(mesh);
  }

  for (const sx of [-1, 1]) {
    // Sleek stalk + aerodynamic mirror housing
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.085, 0.16), paintMat);
    mirror.position.set(sx * 0.98, 0.95, -0.58);
    mirror.rotation.y = sx * -0.18;
    chassis.add(mirror);

    // Flush coupe door handle
    if (perfTier !== 'potato') {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, 0.18), blackTrimMat);
      handle.position.set(sx * 1.045, 0.78, 0.18);
      chassis.add(handle);
    }
  }

  // Sculpted interior bucket seats visible through tinted fastback glass
  if (perfTier !== 'potato') {
    for (const sx of [-0.34, 0.34]) {
      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.52, 0.12), seatMat);
      seatBack.position.set(sx, 0.96, 0.24);
      seatBack.rotation.x = 0.22;
      chassis.add(seatBack);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.13), stitchMat);
      stripe.position.set(sx, 0.96, 0.23);
      stripe.rotation.x = 0.22;
      chassis.add(stripe);
    }
  }

  // Rear carbon diffuser with vertical aero strakes + twin titanium exhaust pipes + boost flames
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.26, 0.34), carbonMat);
  diffuser.position.set(0, 0.31, 2.24);
  chassis.add(diffuser);
  if (perfTier !== 'potato') {
    for (const fx of [-0.62, -0.22, 0.22, 0.62]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.22, 0.38), blackTrimMat);
      fin.position.set(fx, 0.28, 2.28);
      chassis.add(fin);
    }
  }

  const exhaustFlames = [];
  const flameMat = new THREE.MeshBasicMaterial({
    color: powerSpec.flameHex || 0x38bdf8,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pipeMat = makeMat('standard', { color: 0x94a3b8, metalness: 0.9, roughness: 0.2 }, perfTier);
  for (const sx of [-0.46, 0.46]) {
    const pipe = new THREE.Mesh(g.exhaustPipe, pipeMat);
    pipe.position.set(sx, 0.31, 2.38);
    chassis.add(pipe);

    const flame = new THREE.Mesh(g.exhaustFlame, flameMat);
    flame.position.set(sx, 0.31, 2.94);
    flame.visible = false;
    chassis.add(flame);
    exhaustFlames.push(flame);
  }

  // 4) SELECTABLE AERO KIT (Ducktail / Exact Swan-Neck Carbon GT Wing / Time Attack)
  if (aeroSpec.wingStyle === 'ducktail') {
    const duck = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.10, 0.26), paintMat);
    duck.position.set(0, 0.93, 2.24);
    duck.rotation.x = -0.32;
    chassis.add(duck);
  } else {
    const isTA = aeroSpec.wingStyle === 'time_attack';
    const wingBlade = new THREE.Mesh(g.gtWingBlade, carbonMat);
    if (isTA) {
      wingBlade.scale.set(1.14, 1.08, 1.08);
      wingBlade.position.y = 0.06;
    }
    chassis.add(wingBlade);

    for (const sx of [-0.44, 0.44]) {
      const strut = new THREE.Mesh(g.gtWingStrut, carbonMat);
      strut.position.x = sx;
      chassis.add(strut);
    }
    const epX = isTA ? 1.16 : 1.02;
    for (const sx of [-epX, epX]) {
      const ep = new THREE.Mesh(g.gtWingEndplate, carbonMat);
      ep.position.x = sx;
      if (isTA) ep.scale.set(1, 1.15, 1.12);
      chassis.add(ep);
    }
    if (isTA) {
      for (const sx of [-1, 1]) {
        const canard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, 0.36), carbonMat);
        canard.position.set(sx * 1.06, 0.38, -2.14);
        canard.rotation.z = sx * 0.28;
        chassis.add(canard);
      }
    }
  }

  // 5) SHARP BOOMERANG LED HEADLIGHTS & WRAP-AROUND CRIMSON TAILLIGHTS (matching photo!)
  const headMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  for (const sx of [-0.74, 0.74]) {
    const hl = new THREE.Mesh(bevel(0.42, 0.068, 0.26), headMat);
    hl.position.set(sx, 0.58, -2.18);
    hl.rotation.set(0.18, sx * 0.32, sx * -0.14);
    chassis.add(hl);
  }
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff1e2d });
  const tailBar = new THREE.Mesh(bevel(1.88, 0.075, 0.12), tailMat);
  tailBar.position.set(0, 0.78, 2.432);
  const graphite = new THREE.MeshStandardMaterial({color:0x171b23, metalness:.26, roughness:.39});
  detail(chassis, bevel(1.95,.148,.086),graphite,0,.782,2.4);
  detail(chassis, bevel(.526,.129,.045),new THREE.MeshStandardMaterial({color:0xc2cbd4,metalness:.36}),0,.55,2.439);
  for(const sign of [-1,1]) {
    const lamp = detail(chassis,bevel(.515,.052,.095),headMat,sign*.71,.596,-2.36);
    lamp.rotation.z = sign*.13;
    for(let i=0;i<4;i++) {
      const blade = detail(chassis,bevel(.026,.13,.32),graphite,sign*(.155+.104*i),.284,2.29);
      blade.rotation.x = .18;
    }
    for (let i=0;i<3;i++) {
      detail(chassis,bevel(.069,.063,.029),tailMat,sign*(.658+i*.11),.693,2.443).rotation.z=sign*.25;
    }
  }
  chassis.add(tailBar);

  // 6) SHARED WHEEL MATERIALS + 4 DETAILED FORGED WHEELS WITH DRILLED DISCS & RED CALIPERS
  const sharedWheelMats = {
    tireMat: makeMat('standard', { color: 0x111216, roughness: 0.84, metalness: 0.05 }, perfTier),
    rimMat: makeMat('standard', { color: wheelSpec.rimColor, metalness: 0.88, roughness: 0.2 }, perfTier),
    discMat: makeMat(
      'standard',
      {
        color: 0xa6aebc,
        map: createBrakeDiscTexture(),
        metalness: 0.82,
        roughness: 0.32,
      },
      perfTier
    ),
    capMat: makeMat('standard', { color: wheelSpec.centerColor, metalness: 0.85, roughness: 0.18 }, perfTier),
    caliperMat: new THREE.MeshBasicMaterial({ color: 0xdc2626 }),
  };

  const wheelCoords = [
    { x: -1.01, y: 0.435, z: -1.42, isFront: true, side: -1 },
    { x: 1.01, y: 0.435, z: -1.42, isFront: true, side: 1 },
    { x: -1.03, y: 0.445, z: 1.36, isFront: false, side: -1 },
    { x: 1.03, y: 0.445, z: 1.36, isFront: false, side: 1 },
  ];
  const wheels = [];
  for (const wc of wheelCoords) {
    const w = buildVantaWheelAssembly(wheelSpec, wc.isFront, wc.side, perfTier, sharedWheelMats);
    w.position.set(wc.x, wc.y, wc.z);
    root.add(w);
    wheels.push(w);
  }

  // Contact shadow plane
  const shadow = new THREE.Mesh(
    g.shadowPlane,
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.56, depthWrite: false })
  );
  shadow.position.y = 0.03;
  root.add(shadow);

  // EMP Shield Dome
  const shieldMesh = new THREE.Mesh(
    g.shieldSphere,
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.28,
      wireframe: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  shieldMesh.position.y = 0.95;
  shieldMesh.visible = false;
  root.add(shieldMesh);

  // Drift Spark Glows
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const driftSparks = [];
  for (const sx of [-1.02, 1.02]) {
    const sp = new THREE.Mesh(g.sparkCone, sparkMat);
    sp.position.set(sx, 0.22, 2.08);
    sp.visible = false;
    root.add(sp);
    driftSparks.push(sp);
  }

  // Optional Animatronic Driver peeking out of roof cockpit
  if (opts.animatronicId && opts.TEX) {
    try {
      const anim = buildCalvanicoEntity(opts.animatronicId, opts.TEX, false);
      const isGiant = opts.animatronicId === 'ziobenni';
      const sc = isGiant ? 0.42 : 0.62;
      anim.scale.setScalar(sc);
      anim.position.set(0, 0.54, 0.22);
      anim.rotation.y = Math.PI;
      chassis.add(anim);
    } catch {}
  }

  let nameplate = null;
  if (opts.label) {
    nameplate = createNameplateSprite(opts.label, opts.labelColor || '#f8fafc');
    nameplate.position.set(0, opts.scale && opts.scale > 1.2 ? 3.35 : 2.65, 0);
    if (opts.isLocal) nameplate.scale.set(3.3, 0.76, 1);
    root.add(nameplate);
  }

  if (opts.scale && opts.scale !== 1) {
    root.scale.setScalar(opts.scale);
  }

  root.userData = {
    chassis,
    leanGroup: null,
    isBike: false,
    wheels,
    exhaustFlames,
    flameMat,
    tailMat,
    shieldMesh,
    driftSparks,
    sparkMat,
    nameplate,
    carConfig: cfg,
  };
  return root;
}

// =========================================================
// SCULPTED 3D SUPERBIKE (MOTO GP) BUILDER WITH LEAN KINEMATICS
// =========================================================
function buildBikeWheelAssembly(rimColor, caliperColor, isFront, perfTier) {
  const wheelRoot = new THREE.Group();
  const spinGroup = new THREE.Group();
  wheelRoot.add(spinGroup);

  const radius = isFront ? 0.39 : 0.41;
  const width = isFront ? 0.16 : 0.23;

  const tireMat = makeMat('standard', { color: 0x101217, roughness: 0.86, metalness: 0.05 }, perfTier);
  const rimMat = makeMat('standard', { color: rimColor, metalness: 0.88, roughness: 0.2 }, perfTier);
  const discMat = makeMat(
    'standard',
    { color: 0xadb5c2, map: createBrakeDiscTexture(), metalness: 0.85, roughness: 0.28 },
    perfTier
  );
  const caliperMat = new THREE.MeshBasicMaterial({ color: caliperColor || 0xef4444 });

  const tireGeo = new THREE.TorusGeometry(radius - 0.08, 0.085, perfTier === 'potato' ? 8 : 12, perfTier === 'potato' ? 16 : 36);
  tireGeo.rotateY(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.scale.set(width / 0.17, 1, 1);
  spinGroup.add(tire);

  const rimRingGeo = new THREE.TorusGeometry(radius - 0.125, 0.028, 8, perfTier === 'potato' ? 14 : 20);
  rimRingGeo.rotateY(Math.PI / 2);
  spinGroup.add(new THREE.Mesh(rimRingGeo, rimMat));

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, width * 1.28, 18), rimMat);
  hub.rotation.z = Math.PI / 2;
  spinGroup.add(hub);

  const spokeCount = perfTier === 'potato' ? 5 : 6;
  const spokeGeo = bevel(0.026, (radius - 0.13) * 1.9, 0.032);
  for (let i = 0; i < spokeCount; i++) {
    const sp = new THREE.Mesh(spokeGeo, rimMat);
    sp.rotation.x = (i / spokeCount) * Math.PI;
    spinGroup.add(sp);
  }

  // Cross-drilled brake rotor(s) & radial caliper
  const outer = radius*.568;
  const disc = new THREE.Shape();
  disc.absarc(0,0,outer,0,Math.PI*2);
  const slot = new THREE.Path();
  slot.absarc(0,0,outer*.73,0,Math.PI*2,true);
  disc.holes.push(slot);
  const discGeo = new THREE.ExtrudeGeometry(disc,{depth:.014,bevelEnabled:false,curveSegments:14});
  discGeo.translate(0,0,-.007);
  discGeo.rotateY(Math.PI / 2);
  for (const sx of isFront ? [-0.075, 0.075] : [0.095]) {
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.x = sx;
    spinGroup.add(disc);
  }

  if (perfTier !== 'potato') {
    const cal = new THREE.Mesh(bevel(0.06, 0.12, 0.08), caliperMat);
    cal.position.set(isFront ? 0.095 : 0.115, -0.06, isFront ? 0.16 : -0.15);
    wheelRoot.add(cal);
  }

  wheelRoot.userData = { spinGroup, isFront };
  return wheelRoot;
}

export function createSuperbikeMesh(bikeConfig, opts = {}) {
  const cfg = sanitizeBikeConfig(bikeConfig);
  const paintSpec = BIKE_PAINTS.find((p) => p.id === cfg.paint) || BIKE_PAINTS[0];
  const engineSpec = BIKE_ENGINES.find((e) => e.id === cfg.engine) || BIKE_ENGINES[0];
  const tiresSpec = BIKE_TIRES.find((w) => w.id === cfg.tires) || BIKE_TIRES[0];
  const suspSpec = BIKE_SUSPENSIONS.find((s) => s.id === cfg.suspension) || BIKE_SUSPENSIONS[0];
  const exhaustSpec = BIKE_EXHAUSTS.find((x) => x.id === cfg.exhaust) || BIKE_EXHAUSTS[0];
  const perfTier = opts.quality || 'medium';
  const g = getSharedGeos();

  const root = new THREE.Group();
  const leanGroup = new THREE.Group();
  root.add(leanGroup);
  const chassis = new THREE.Group();
  leanGroup.add(chassis);

  const paintMat =
    perfTier === 'high'
      ? new THREE.MeshPhysicalMaterial({
          color: paintSpec.hex,
          metalness: paintSpec.metalness,
          roughness: paintSpec.roughness,
          clearcoat: 1.0,
          clearcoatRoughness: 0.07,
        })
      : makeMat(
          'standard',
          {
            color: paintSpec.hex,
            metalness: paintSpec.metalness,
            roughness: paintSpec.roughness,
            emissive: paintSpec.sheen || paintSpec.hex,
            emissiveIntensity: 0.08,
          },
          perfTier
        );
  const carbonMat = makeMat(
    'standard',
    { color: 0x161920, map: perfTier === 'potato' ? null : createCarbonWeaveTexture(), metalness: 0.55, roughness: 0.34 },
    perfTier
  );
  const frameMat = makeMat('standard', { color: 0x262c38, metalness: 0.82, roughness: 0.28 }, perfTier);
  const forkMat = makeMat('standard', { color: suspSpec.forkColor || 0xeab308, metalness: 0.88, roughness: 0.18 }, perfTier);
  const chromeMat = makeMat('standard', { color: 0xdbe3ee, metalness: 0.94, roughness: 0.14 }, perfTier);
  const glassMat = makeMat(
    'standard',
    { color: 0x090e18, metalness: 0.72, roughness: 0.08, transparent: true, opacity: 0.82 },
    perfTier
  );
  const accentMat = new THREE.MeshBasicMaterial({ color: paintSpec.accent || 0xfde047 });

  // 1) SCULPTED AERODYNAMIC FRONT FAIRING & SIDE COWLS
  const fairingShape = new THREE.Shape();
  fairingShape.moveTo(-1.325,.907);
  fairingShape.quadraticCurveTo(-1.03,1.119,-.76,1.123);
  fairingShape.lineTo(-.56,1.01);
  fairingShape.lineTo(-.208,1.015);
  fairingShape.lineTo(-.348,.872);
  fairingShape.lineTo(-.096,.85);
  fairingShape.lineTo(-.36,.639);
  fairingShape.lineTo(-.169,.357);
  fairingShape.lineTo(-.544,.369);
  fairingShape.quadraticCurveTo(-.675,.617,-.746,.829);
  fairingShape.lineTo(-1.225,.845);
  fairingShape.closePath();
  const fairingGeo = buildExtrudedSideProfile(fairingShape,.435,.048,.021,3,10);
  const fairingMesh = new THREE.Mesh(fairingGeo, paintMat);
  chassis.add(fairingMesh);

  // Dark lower belly pan & engine block core
  const belly = new THREE.Mesh(bevel(0.42, 0.163, 0.89), carbonMat);
  belly.position.set(0, 0.335, -0.05);
  chassis.add(belly);

  const engineCore = new THREE.Mesh(bevel(0.44, 0.34, 0.56), frameMat);
  engineCore.position.set(0, 0.62, 0.02);
  chassis.add(engineCore);

  // Fin stack, fuel feed, subframe and contrasting racing inlay.
  const stripe = new THREE.Shape();
  stripe.moveTo(-1.19,.907);
  stripe.lineTo(-.67,.975);
  stripe.lineTo(-.389,.928);
  stripe.lineTo(-.703,.922);
  stripe.closePath();
  detail(chassis,buildExtrudedSideProfile(stripe,.54,0,0),accentMat,0,0,0);
  for(const sign of [-1,1]) {
    const tube = (a,b,r,mat) => {
      const from = new THREE.Vector3(sign*.238,...a), to = new THREE.Vector3(sign*.238,...b);
      const axis=to.clone().sub(from);
      const mesh=detail(chassis,new THREE.CylinderGeometry(r,r,axis.length(),10),mat,...from.lerp(to,.5).toArray());
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());
    };
    tube([.48,.29],[.85,.56],.024,frameMat);
    tube([.85,.56],[.927,.143],.024,frameMat);
    tube([.927,.143],[.653,.27],.021,accentMat);
    tube([.78,-.31],[.92,.17],.031,frameMat);
    tube([.596,.232],[.88,-.012],.02,accentMat);
    tube([.72,-.16],[.976,-.36],.059,frameMat);
    for(let i=0;i<5;i++) {
      const fin=detail(chassis,bevel(.064,.012,.2),chromeMat,sign*.24,.542+i*.036,-.144);
      fin.rotation.x=-.19;
    }
  }

  // Tubular Trellis Frame rails (visible on sides)
  for (const sx of [-0.24, 0.24]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.82, 12), accentMat);
    rail.rotation.x = Math.PI / 2 - 0.28;
    rail.position.set(sx, 0.78, 0.06);
    chassis.add(rail);
  }

  // Sculpted Fuel Tank
  const tank = new THREE.Mesh(new THREE.SphereGeometry(0.28, 32, 20), paintMat);
  tank.scale.set(0.92, 0.68, 1.48);
  tank.position.set(0, 1.05, -0.18);
  chassis.add(tank);

  // Aerodynamic MotoGP Downforce Winglets on front fairing
  for (const sx of [-1, 1]) {
    const winglet = new THREE.Mesh(bevel(0.26, 0.032, 0.22), carbonMat);
    winglet.position.set(sx * 0.35, 0.858, -0.96);
    winglet.rotation.z = sx * -0.18;
    winglet.rotation.y = sx * 0.24;
    chassis.add(winglet);
  }

  // Tinted Racing Windscreen Bubble
  const wind = new THREE.Mesh(new THREE.SphereGeometry(0.24, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), glassMat);
  wind.scale.set(0.95, 0.85, 1.72);
  wind.position.set(0, 1.06, -0.82);
  wind.rotation.x = 0.42;
  chassis.add(wind);

  // Sculpted Rear Tail Cowl & Racing Seat Pad
  const seatPad = new THREE.Mesh(bevel(0.30, 0.07, 0.48), carbonMat);
  seatPad.position.set(0, 0.91, 0.35);
  seatPad.rotation.x = -0.12;
  chassis.add(seatPad);

  const tailShape = new THREE.Shape();
  tailShape.moveTo(0.22, 0.86);
  tailShape.quadraticCurveTo(0.76, 1.06, 1.24, 1.12);
  tailShape.lineTo(1.28, 1.02);
  tailShape.quadraticCurveTo(0.84, 0.86, 0.34, 0.74);
  tailShape.closePath();
  const tailCowl = new THREE.Mesh(buildExtrudedSideProfile(tailShape, 0.26, 0.04, 0.03, 1, 8), paintMat);
  chassis.add(tailCowl);

  // Inverted USD Front Forks + Clip-On Handlebars + Rear Swingarm
  for (const sx of [-0.14, 0.14]) {
    const forkUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.03, 0.54, 8), forkMat);
    forkUpper.position.set(sx, 0.82, -0.96);
    forkUpper.rotation.x = 0.42;
    const forkLower = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.44, 8), chromeMat);
    forkLower.position.set(sx, 0.52, -1.10);
    forkLower.rotation.x = 0.42;
    chassis.add(forkUpper, forkLower);

    // Clip-on handlebar + grip
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.28, 6), carbonMat);
    bar.rotation.z = Math.PI / 2 + sx * -0.9;
    bar.position.set(sx * 2.1, 1.132, -0.698);
    chassis.add(bar);

    // Rear aluminum swingarm beam
    const swing = new THREE.Mesh(bevel(0.055, 0.09, 0.78), frameMat);
    swing.position.set(sx * 1.15, 0.45, 0.68);
    swing.rotation.x = 0.06;
    chassis.add(swing);
  }

  // Front mudguard hugger
  const arch = new THREE.Shape();
  arch.absarc(0,0,.456,.62,2.52,false);
  arch.absarc(0,0,.424,2.52,.62,true);
  arch.closePath();
  detail(chassis, buildExtrudedSideProfile(arch,.19,.008,.006,2,14),paintMat,0,.39,-1.16);
  detail(chassis,new THREE.CylinderGeometry(.075,.078,.018,24),chromeMat,0,1.235,-.18);
  for (const sign of [-1,1]) {
    const cover = detail(chassis,new THREE.CylinderGeometry(.142,.153,.055,24),frameMat,sign*.27,.577,.097);
    cover.rotation.z=Math.PI/2;
    const ring = detail(chassis,new THREE.TorusGeometry(.117,.012,6,24),chromeMat,sign*.301,.577,.097);
    ring.rotation.y=Math.PI/2;
    for(let i=0;i<3;i++) {
      detail(chassis,bevel(.023,.026,.253),carbonMat,sign*.263,.653+i*.068,-.526).rotation.x=.29;
    }
    const route = new THREE.CatmullRomCurve3([
      [sign*.20,.52,-.4],[sign*.245,.3,-.29],[sign*.25,.26,.27],[sign*.25,.48,.72]
    ].map(p=>new THREE.Vector3(...p)));
    detail(chassis,new THREE.TubeGeometry(route,13,.031,8,false),chromeMat,0,0,0);
    detail(chassis,bevel(.132,.037,.089),frameMat,sign*.31,.455,.281);
  }

  // Twin aggressive LED DRL Headlights & Crimson Tail Bar
  const headMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  for (const sx of [-0.15, 0.15]) {
    const hl = new THREE.Mesh(bevel(0.14, 0.045, 0.14), headMat);
    hl.position.set(sx, 0.9, -1.27);
    hl.rotation.set(0.2, sx * 0.45, sx * -0.2);
    chassis.add(hl);
  }
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff1e2d });
  const tailBar = new THREE.Mesh(bevel(0.24, 0.05, 0.08), tailMat);
  tailBar.position.set(0, 1.05, 1.24);
  chassis.add(tailBar);

  // Custom Exhaust System (side / undertail / twin) + Nitro Flames
  const exhaustFlames = [];
  const flameMat = new THREE.MeshBasicMaterial({
    color: engineSpec.flameHex || 0x38bdf8,
    transparent: true,
    opacity: 0.94,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pipeMat = makeMat('standard', { color: 0x94a3b8, metalness: 0.92, roughness: 0.18 }, perfTier);
  const exhaustPositions =
    exhaustSpec.exhaustStyle === 'undertail'
      ? [[0, 0.96, 1.22]]
      : exhaustSpec.exhaustStyle === 'twin'
        ? [[-0.24, 0.56, 0.96], [0.24, 0.56, 0.96]]
        : [[0.25, 0.54, 0.92]];

  for (const [ex, ey, ez] of exhaustPositions) {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.072, 0.54, 10), pipeMat);
    can.rotation.x = Math.PI / 2 - 0.22;
    can.position.set(ex, ey, ez);
    chassis.add(can);

    const flame = new THREE.Mesh(g.exhaustFlame, flameMat);
    flame.scale.set(0.75, 0.95, 0.75);
    flame.position.set(ex, ey + 0.06, ez + 0.65);
    flame.visible = false;
    chassis.add(flame);
    exhaustFlames.push(flame);
  }

  // Front & Rear Superbike Wheels (attached to leanGroup so they bank with the bike!)
  const frontW = buildBikeWheelAssembly(tiresSpec.rimColor, tiresSpec.caliperColor, true, perfTier);
  frontW.position.set(0, 0.39, -1.16);
  const rearW = buildBikeWheelAssembly(tiresSpec.rimColor, tiresSpec.caliperColor, false, perfTier);
  rearW.position.set(0, 0.41, 1.04);
  leanGroup.add(frontW, rearW);
  const wheels = [frontW, rearW];

  // Rider Silhouette in Race-Tuck Position (unless showroomClean: true)
  if (!opts.showroomClean) {
    if (opts.animatronicId && opts.TEX) {
      try {
        const anim = buildCalvanicoEntity(opts.animatronicId, opts.TEX, false);
        const isGiant = opts.animatronicId === 'ziobenni';
        anim.scale.setScalar(isGiant ? 0.36 : 0.54);
        anim.position.set(0, 0.76, 0.22);
        anim.rotation.y = Math.PI;
        anim.rotation.x = 0.42;
        chassis.add(anim);
      } catch {}
    } else {
      const suitMat = makeMat('standard', { color: 0x14171f, roughness: 0.48, metalness: 0.22 }, perfTier);
      const visorMat = makeMat('standard', { color: paintSpec.accent || 0x38bdf8, metalness: 0.92, roughness: 0.1 }, perfTier);
      const rider = new THREE.Group();
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.48, 0.26), suitMat);
      torso.position.set(0, 1.24, 0.12);
      torso.rotation.x = 0.78;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.27), paintMat);
      stripe.position.copy(torso.position);
      stripe.rotation.copy(torso.rotation);
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.185, 12, 10), paintMat);
      helmet.position.set(0, 1.44, -0.22);
      const visor = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8, Math.PI * 0.25, Math.PI * 0.5, Math.PI * 0.35, Math.PI * 0.35), visorMat);
      visor.rotation.y = Math.PI;
      visor.position.copy(helmet.position);
      rider.add(torso, stripe, helmet, visor);
      for (const sx of [-0.21, 0.21]) {
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.48, 6), suitMat);
        arm.position.set(sx, 1.18, -0.34);
        arm.rotation.x = 1.25;
        const knee = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.32, 0.18), suitMat);
        knee.position.set(sx * 1.15, 0.82, 0.12);
        knee.rotation.x = -0.65;
        rider.add(arm, knee);
      }
      chassis.add(rider);
    }
  }

  // Contact shadow
  const shadowGeo = new THREE.PlaneGeometry(1.5, 3.4);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.56, depthWrite: false })
  );
  shadow.position.y = 0.03;
  root.add(shadow);

  // EMP Shield Dome
  const shieldMesh = new THREE.Mesh(
    g.shieldSphere,
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.28,
      wireframe: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  shieldMesh.scale.setScalar(0.84);
  shieldMesh.position.y = 0.92;
  shieldMesh.visible = false;
  root.add(shieldMesh);

  // Drift Spark Glows
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const driftSparks = [];
  for (const sx of [-0.36, 0.36]) {
    const sp = new THREE.Mesh(g.sparkCone, sparkMat);
    sp.scale.setScalar(0.75);
    sp.position.set(sx, 0.18, 1.35);
    sp.visible = false;
    leanGroup.add(sp);
    driftSparks.push(sp);
  }

  let nameplate = null;
  if (opts.label) {
    nameplate = createNameplateSprite(opts.label, opts.labelColor || '#f8fafc');
    nameplate.position.set(0, 2.38, 0);
    if (opts.isLocal) nameplate.scale.set(3.2, 0.74, 1);
    root.add(nameplate);
  }

  if (opts.scale && opts.scale !== 1) {
    root.scale.setScalar(opts.scale);
  }

  root.userData = {
    chassis,
    leanGroup,
    isBike: true,
    wheels,
    exhaustFlames,
    flameMat,
    tailMat,
    shieldMesh,
    driftSparks,
    sparkMat,
    nameplate,
    bikeConfig: cfg,
  };
  return root;
}

// =========================================================
// 3D RACING HAZARD & ITEM MESHES (SHARED GEOS)
// =========================================================
export function createManholeProjectileMesh() {
  const g = getSharedGeos();
  const grp = new THREE.Group();
  const disc = new THREE.Mesh(
    g.manholeDisc,
    new THREE.MeshLambertMaterial({ map: createManholeTexture(), color: 0xb0b8c4 })
  );
  grp.add(disc);
  const ring = new THREE.Mesh(
    g.manholeRing,
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.9 })
  );
  ring.rotation.x = Math.PI / 2;
  grp.add(ring);
  return grp;
}

export function createRpgProjectileMesh() {
  const g = getSharedGeos();
  const grp = new THREE.Group();
  const body = new THREE.Mesh(g.rpgBody, new THREE.MeshLambertMaterial({ color: 0x4b5563 }));
  body.rotation.x = Math.PI / 2;
  grp.add(body);

  const warhead = new THREE.Mesh(g.rpgWarhead, new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  warhead.rotation.x = -Math.PI / 2;
  warhead.position.z = -1.05;
  grp.add(warhead);

  const plume = new THREE.Mesh(
    g.rpgPlume,
    new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending })
  );
  plume.rotation.x = Math.PI / 2;
  plume.position.z = 1.35;
  grp.add(plume);
  return grp;
}

export function createBlueShellProjectileMesh() {
  const grp = new THREE.Group();
  const shellMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.32, metalness: 0.2 });
  const spotMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4, metalness: 0.05 });

  // Solid flattened sphere for the shell body — robust from every viewing angle (no open hemisphere rim to catch the camera)
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 12), shellMat);
  dome.scale.set(1, 0.72, 1);
  grp.add(dome);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 8, 16), new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.4 }));
  rim.rotation.x = Math.PI / 2;
  grp.add(rim);

  const belly = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.36, 0.1, 16),
    new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.5 })
  );
  belly.position.y = -0.16;
  grp.add(belly);

  // Pale spots as small flattened bumps embedded in the dome surface — reads correctly from any angle,
  // unlike a flat decal that needs exact tangent orientation.
  for (const [sx, sz, scale] of [
    [0, 0, 0.13],
    [0.22, 0.2, 0.1],
    [-0.22, 0.2, 0.1],
    [0.22, -0.2, 0.1],
    [-0.22, -0.2, 0.1],
  ]) {
    const spot = new THREE.Mesh(new THREE.SphereGeometry(scale, 10, 8), spotMat);
    spot.scale.set(1, 0.4, 1);
    spot.position.set(sx, 0.16, sz);
    grp.add(spot);
  }

  // Small flat flight fins on either side so it visibly reads as "flying" toward its target
  const finMat = new THREE.MeshBasicMaterial({
    color: 0xbfdbfe,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });
  const finGeo = new THREE.ConeGeometry(0.2, 0.42, 3);
  const finL = new THREE.Mesh(finGeo, finMat);
  finL.rotation.z = Math.PI / 2;
  finL.position.set(-0.46, 0, 0);
  const finR = finL.clone();
  finR.position.set(0.46, 0, 0);
  finR.rotation.z = -Math.PI / 2;
  grp.add(finL, finR);

  return grp;
}

export function createTrapHazardMesh() {
  const g = getSharedGeos();
  const grp = new THREE.Group();
  const tank = new THREE.Mesh(g.trapTank, new THREE.MeshLambertMaterial({ color: 0xdc2626 }));
  tank.position.set(-0.35, 0.58, 0);
  grp.add(tank);

  const chair = new THREE.Mesh(g.trapChair, new THREE.MeshLambertMaterial({ color: 0x2563eb }));
  chair.position.set(0.35, 0.55, 0.1);
  chair.rotation.set(0.45, 0.3, -0.5);
  grp.add(chair);

  const warnRing = new THREE.Mesh(
    g.trapRing,
    new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide, transparent: true, opacity: 0.82 })
  );
  warnRing.rotation.x = -Math.PI / 2;
  warnRing.position.y = 0.06;
  grp.add(warnRing);
  return grp;
}

let _oilGeo = null;
let _oilRimGeo = null;
let _shockRingGeo = null;

export function createOilSlickMesh() {
  if (!_oilGeo) {
    _oilGeo = new THREE.CircleGeometry(2.35, 16);
    _oilRimGeo = new THREE.RingGeometry(2.15, 2.55, 16);
  }
  const grp = new THREE.Group();
  const puddle = new THREE.Mesh(
    _oilGeo,
    new THREE.MeshBasicMaterial({ color: 0x0b1218, transparent: true, opacity: 0.92, depthWrite: false })
  );
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.y = 0.05;
  grp.add(puddle);

  const sheen = new THREE.Mesh(
    _oilRimGeo,
    new THREE.MeshBasicMaterial({ color: 0x14b8a6, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false })
  );
  sheen.rotation.x = -Math.PI / 2;
  sheen.position.y = 0.06;
  grp.add(sheen);
  return grp;
}

export function createShockwaveRingMesh() {
  if (!_shockRingGeo) _shockRingGeo = new THREE.RingGeometry(0.85, 1.18, 24);
  const mesh = new THREE.Mesh(
    _shockRingGeo,
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

let boxMat = null;
let boxGeo = null;
/** prize crate: gold frame, dark glass, a "?" on every side; one draw call */
export function createItemBoxMesh() {
  if (!boxMat) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    const glass = x.createLinearGradient(0, 0, 256, 256);
    glass.addColorStop(0, 'rgba(46,120,160,0.62)');
    glass.addColorStop(0.5, 'rgba(18,44,66,0.55)');
    glass.addColorStop(1, 'rgba(40,104,140,0.62)');
    x.fillStyle = glass;
    x.fillRect(0, 0, 256, 256);
    x.fillStyle = 'rgba(200,235,255,0.16)';
    x.beginPath();
    x.moveTo(30, 256);
    x.lineTo(150, 0);
    x.lineTo(205, 0);
    x.lineTo(85, 256);
    x.fill();
    x.strokeStyle = '#6d4d0c';
    x.lineWidth = 50;
    x.strokeRect(0, 0, 256, 256);
    x.strokeStyle = '#f0b91f';
    x.lineWidth = 36;
    x.strokeRect(0, 0, 256, 256);
    x.strokeStyle = '#ffe38a';
    x.lineWidth = 8;
    x.strokeRect(0, 0, 256, 256);
    x.fillStyle = '#f0b91f';
    for (const [a, b] of [[0, 0], [212, 0], [0, 212], [212, 212]]) x.fillRect(a, b, 44, 44);
    x.fillStyle = '#6d4d0c';
    for (const [a, b] of [[25, 25], [231, 25], [25, 231], [231, 231]]) {
      x.beginPath();
      x.arc(a, b, 7, 0, 7);
      x.fill();
    }
    x.font = '900 168px "Barlow Condensed", "Arial Black", Arial, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.lineJoin = 'round';
    x.lineWidth = 18;
    x.strokeStyle = '#2a1c03';
    x.strokeText('?', 128, 138);
    x.fillStyle = '#ffd84d';
    x.fillText('?', 128, 138);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    boxMat = new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, forceSinglePass: true });
    boxGeo = new THREE.BoxGeometry(1.55, 1.55, 1.55);
  }
  return new THREE.Mesh(boxGeo, boxMat);
}
