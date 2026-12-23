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
let cachedAsphaltTex = null;
let cachedBranchAsphaltTex = null;
let cachedCurbTex = null;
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
    itemCube: new THREE.BoxGeometry(1.45, 1.45, 1.45),
    itemWire: new THREE.BoxGeometry(1.56, 1.56, 1.56),
  };
  return sharedGeos;
}

function createAsphaltTexture() {
  if (cachedAsphaltTex) return cachedAsphaltTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#15171d';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 16 + Math.floor(Math.random() * 22);
    ctx.fillStyle = `rgb(${v},${v},${v + 4})`;
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(54, 0, 32, 256);
  ctx.fillRect(170, 0, 32, 256);

  ctx.fillStyle = 'rgba(240,236,233,0.85)';
  ctx.fillRect(7, 0, 5, 256);
  ctx.fillRect(244, 0, 5, 256);

  ctx.fillStyle = 'rgba(225,52,52,0.88)';
  ctx.fillRect(125, 16, 6, 92);
  ctx.fillRect(125, 148, 6, 92);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedAsphaltTex = tex;
  return tex;
}

function createBranchAsphaltTexture() {
  if (cachedBranchAsphaltTex) return cachedBranchAsphaltTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#171c26';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 20 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(6, 0, 7, 256);
  ctx.fillRect(243, 0, 7, 256);

  ctx.fillStyle = 'rgba(250,204,21,0.85)';
  ctx.fillRect(124, 20, 8, 84);
  ctx.fillRect(124, 152, 8, 84);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedBranchAsphaltTex = tex;
  return tex;
}

function createCurbTexture() {
  if (cachedCurbTex) return cachedCurbTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c42a2a';
  ctx.fillRect(0, 0, 64, 128);
  ctx.fillStyle = '#f0ece9';
  ctx.fillRect(0, 128, 64, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedCurbTex = tex;
  return tex;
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
let _burstShardGeo = null;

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

function createItemBoxMesh(perfTier) {
  const g = getSharedGeos();
  const grp = new THREE.Group();
  const cube = new THREE.Mesh(
    g.itemCube,
    makeMat(
      'standard',
      {
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.55,
        roughness: 0.2,
        metalness: 0.2,
        transparent: true,
        opacity: 0.78,
      },
      perfTier
    )
  );
  grp.add(cube);

  const wire = new THREE.Mesh(g.itemWire, new THREE.MeshBasicMaterial({ color: 0xfacc15, wireframe: true }));
  grp.add(wire);

  if (perfTier !== 'potato') {
    const qSprite = createNameplateSprite('?', '#facc15');
    qSprite.scale.set(1.5, 1.5, 1);
    grp.add(qSprite);
  }
  return grp;
}

// =========================================================
// 3D CIRCUIT WITH SPLIT ROADS, INSTANCED SCENERY & OPTIONAL BOTS
// =========================================================
export class CalvanicoRacingWorld {
  constructor(trackDef, TEX, opts = {}) {
    this.trackDef = trackDef;
    this.TEX = TEX;
    this.perfTier = opts.quality || 'medium';
    this.activeRaceEntities = Array.isArray(opts.activeRaceEntities) ? opts.activeRaceEntities : [];
    this.group = new THREE.Group();
    this.roadWidth = trackDef.roadWidth || 17.5;

    const pts = trackDef.waypoints.map(([x, z]) => new THREE.Vector3(x, 0, z));
    this.curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.45);
    this.totalLength = this.curve.getLength();

    // Adaptive spline detail for PC Scrauso vs High
    this.sampleCount = this.perfTier === 'potato' ? 220 : this.perfTier === 'low' ? 300 : 420;
    this.samples = [];
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < this.sampleCount; i++) {
      const t = i / this.sampleCount;
      const p = this.curve.getPointAt(t);
      const tan = this.curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tan, up).normalize();
      const yaw = Math.atan2(-tan.x, -tan.z);
      this.samples.push({ t, x: p.x, z: p.z, tx: tan.x, tz: tan.z, rx: right.x, rz: right.z, yaw });
    }

    // Build Alternate Split Roads / Shortcuts!
    this.branches = [];
    const branchDefs = Array.isArray(trackDef.branches) ? trackDef.branches : [];
    for (const bDef of branchDefs) {
      if (!Array.isArray(bDef.points) || bDef.points.length < 3) continue;
      const bPts = bDef.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
      const bCurve = new THREE.CatmullRomCurve3(bPts, false, 'catmullrom', 0.45);
      const bLen = bCurve.getLength();
      const bCount = this.perfTier === 'potato' ? 36 : 56;
      const bSamples = [];
      for (let i = 0; i <= bCount; i++) {
        const f = i / bCount;
        const p = bCurve.getPointAt(f);
        const tan = bCurve.getTangentAt(f).normalize();
        const right = new THREE.Vector3().crossVectors(tan, up).normalize();
        const yaw = Math.atan2(-tan.x, -tan.z);
        bSamples.push({ f, x: p.x, z: p.z, tx: tan.x, tz: tan.z, rx: right.x, rz: right.z, yaw });
      }
      // Compute branch entry/exit main sample indices for smooth progress tracking & minimap
      const startMain = this.findClosestSample(bSamples[0].x, bSamples[0].z).idx;
      const endMain = this.findClosestSample(bSamples[bSamples.length - 1].x, bSamples[bSamples.length - 1].z).idx;
      this.branches.push({
        name: bDef.name || 'Bivio Alternativo',
        width: bDef.width || 10.5,
        length: bLen,
        samples: bSamples,
        boostFracs: bDef.boostFracs || [],
        startMainIdx: startMain,
        endMainIdx: endMain,
      });
    }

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
    this.airplanes = [];
    this.crowdInst = null;
    this.crowdEntries = [];
    this._animDummy = new THREE.Object3D();

    // Compute track center & bounding radius for rich background scenery
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const s of this.samples) {
      if (s.x < minX) minX = s.x;
      if (s.x > maxX) maxX = s.x;
      if (s.z < minZ) minZ = s.z;
      if (s.z > maxZ) maxZ = s.z;
    }
    this.bounds = {
      minX,
      maxX,
      minZ,
      maxZ,
      cx: (minX + maxX) * 0.5,
      cz: (minZ + maxZ) * 0.5,
      radius: Math.max(maxX - minX, maxZ - minZ) * 0.55 + 60,
    };

    this._buildEnvironment();
    this._buildRoadRibbon();
    this._buildBranchRibbons();
    this._buildStartGantry();
    this._buildBoostPads();
    this._buildJumpRamps();
    this._buildTrackObstaclesAndZones();
    this._buildThemeLandmarks();
    this._buildItemBoxes();
    this._buildTracksideAmbushers();
  }

  sampleAt(t) {
    const wrapped = ((t % 1) + 1) % 1;
    const f = wrapped * this.sampleCount;
    const i0 = Math.floor(f) % this.sampleCount;
    const i1 = (i0 + 1) % this.sampleCount;
    const a = f - Math.floor(f);
    const s0 = this.samples[i0];
    const s1 = this.samples[i1];
    return {
      t: wrapped,
      x: s0.x + (s1.x - s0.x) * a,
      z: s0.z + (s1.z - s0.z) * a,
      tx: s0.tx + (s1.tx - s0.tx) * a,
      tz: s0.tz + (s1.tz - s0.tz) * a,
      rx: s0.rx + (s1.rx - s0.rx) * a,
      rz: s0.rz + (s1.rz - s0.rz) * a,
      yaw: Math.atan2(-(s0.tx + (s1.tx - s0.tx) * a), -(s0.tz + (s1.tz - s0.tz) * a)),
    };
  }

  findClosestSample(x, z, hintIdx = -1) {
    let bestIdx = 0;
    let bestD2 = Infinity;
    if (hintIdx >= 0) {
      for (let offset = -28; offset <= 28; offset++) {
        const idx = (((hintIdx + offset) % this.sampleCount) + this.sampleCount) % this.sampleCount;
        const s = this.samples[idx];
        const dx = x - s.x;
        const dz = z - s.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestIdx = idx;
        }
      }
      if (bestD2 < 28 * 28) {
        const s = this.samples[bestIdx];
        const lateral = (x - s.x) * s.rx + (z - s.z) * s.rz;
        return { idx: bestIdx, sample: s, dist: Math.sqrt(bestD2), lateral };
      }
    }
    for (let i = 0; i < this.sampleCount; i++) {
      const s = this.samples[i];
      const dx = x - s.x;
      const dz = z - s.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
    const s = this.samples[bestIdx];
    const lateral = (x - s.x) * s.rx + (z - s.z) * s.rz;
    return { idx: bestIdx, sample: s, dist: Math.sqrt(bestD2), lateral };
  }

  // Checks BOTH main circuit AND all split alternate roads so cars seamlessly enter/exit forks!
  findClosestRoad(x, z, hintIdx = -1) {
    const main = this.findClosestSample(x, z, hintIdx);
    const mainLimit = this.roadWidth * 0.5 + 1.35;
    let best = {
      onBranch: false,
      branchIdx: -1,
      mainIdx: main.idx,
      sample: main.sample,
      lateral: main.lateral,
      maxLat: mainLimit,
      dist: main.dist,
    };

    for (let bi = 0; bi < this.branches.length; bi++) {
      const br = this.branches[bi];
      let bBest = null;
      let bBestD2 = Infinity;
      for (let i = 0; i < br.samples.length; i++) {
        const bs = br.samples[i];
        const dx = x - bs.x;
        const dz = z - bs.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bBestD2) {
          bBestD2 = d2;
          bBest = bs;
        }
      }
      if (bBest) {
        const bDist = Math.sqrt(bBestD2);
        const bLimit = br.width * 0.5 + 1.25;
        // Prefer branch when inside the branch road and clearly off the main road center
        if (bDist < bLimit + 4.5 && (bDist < main.dist || Math.abs(main.lateral) > this.roadWidth * 0.45)) {
          if (bDist < best.dist || Math.abs(best.lateral) > best.maxLat) {
            const bLat = (x - bBest.x) * bBest.rx + (z - bBest.z) * bBest.rz;
            best = {
              onBranch: true,
              branchIdx: bi,
              branchName: br.name,
              mainIdx: main.idx,
              sample: bBest,
              lateral: bLat,
              maxLat: bLimit,
              dist: bDist,
            };
          }
        }
      }
    }
    return best;
  }

  _isNearAnyRoad(x, z, clearance) {
    const c2 = clearance * clearance;
    const step = 3;
    for (let i = 0; i < this.sampleCount; i += step) {
      const s = this.samples[i];
      const dx = x - s.x;
      const dz = z - s.z;
      if (dx * dx + dz * dz < c2) return true;
    }
    for (const br of this.branches) {
      for (let i = 0; i < br.samples.length; i += 2) {
        const s = br.samples[i];
        const dx = x - s.x;
        const dz = z - s.z;
        if (dx * dx + dz * dz < c2) return true;
      }
    }
    return false;
  }

  _buildEnvironment() {
    const theme = this.trackDef.theme || 'village';
    const isPotato = this.perfTier === 'potato';
    const isLow = this.perfTier === 'low';
    const cx = this.bounds.cx;
    const cz = this.bounds.cz;
    const R = this.bounds.radius;

    // 1. Rich Terrain Expanse (themed ground color, zero void even on grand 1.5x circuits!)
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(4200, 4200),
      makeMat('standard', { color: this.trackDef.groundColor || 0x11151d, roughness: 0.94, metalness: 0.04 }, this.perfTier)
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(cx, -0.18, cz);
    this.group.add(ground);

    // Coastal shimmering sea/lake backdrop for Lv.4 Costiera!
    if (theme === 'coastal') {
      const sea = new THREE.Mesh(
        new THREE.PlaneGeometry(3800, 2200),
        new THREE.MeshBasicMaterial({ color: 0x0e3a5c })
      );
      sea.rotation.x = -Math.PI / 2;
      sea.position.set(cx + R * 0.95, -0.1, cz - R * 0.35);
      this.group.add(sea);
    }

    // 2. Efficient Lighting Rig (1 hemi + 1 key directional on potato/low; + rim light on medium/high)
    const hemiSky = theme === 'coastal' ? 0xfdba74 : theme === 'school' ? 0x93c5fd : 0xb5cdf3;
    const hemi = new THREE.HemisphereLight(hemiSky, 0x90929e, isPotato ? 2.2 : 2.05);
    this.group.add(hemi);

    const sunDir = new THREE.DirectionalLight(theme === 'coastal' ? 0xffedd5 : 0xe2ecff, isPotato ? 2.5 : 2.85);
    sunDir.position.set(cx + 140, 180, cz - 110);
    this.group.add(sunDir);

    if (!isPotato && !isLow) {
      const rimDir = new THREE.DirectionalLight(0xffd5a5, 1.45);
      rimDir.position.set(cx - 160, 85, cz + 150);
      this.group.add(rimDir);
    }

    // 3. Distant Panoramic Mountain / Hill Ring (1 InstancedMesh draw call!)
    const dummy = new THREE.Object3D();
    const mtnCount = isPotato ? 18 : 34;
    const mtnGeo = isPotato ? new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0) : visualGeometry('ridge');
    const mtnColor =
      theme === 'coastal' ? 0x2b2234 : theme === 'school' ? 0x162922 : theme === 'neon_nightmare' ? 0x1e0d24 : 0x141926;
    const mtnMat = new THREE.MeshLambertMaterial({ color: mtnColor });
    const mtnInst = new THREE.InstancedMesh(mtnGeo, mtnMat, mtnCount);
    for (let i = 0; i < mtnCount; i++) {
      const ang = (i / mtnCount) * Math.PI * 2;
      const rad = R + 120 + (i % 3) * 75;
      const sx = 85 + (i % 4) * 38;
      const sy = 68 + (i % 5) * 34;
      dummy.position.set(cx + Math.cos(ang) * rad, -0.5, cz + Math.sin(ang) * rad);
      dummy.rotation.set(0, ang * 1.7, 0);
      dummy.scale.set(sx * 0.7, sy, sx * 0.62);
      dummy.updateMatrix();
      mtnInst.setMatrixAt(i, dummy.matrix);
    }
    mtnInst.instanceMatrix.needsUpdate = true;
    this.group.add(mtnInst);

    // 4. Roadside Buildings / Grandstands / Calvanico Structures (1 InstancedMesh + 1 Neon Trim InstancedMesh!)
    const bldgCount = isPotato ? 16 : isLow ? 28 : 44;
    const bldgGeo = new THREE.BoxGeometry(1, 1, 1);
    const bldgColor =
      theme === 'coastal' ? 0x3b2c2a : theme === 'school' ? 0x262b38 : theme === 'autodromo' ? 0x181f2c : 0x171822;
    const bldgInst = new THREE.InstancedMesh(bldgGeo, new THREE.MeshLambertMaterial({ color: bldgColor }), bldgCount);
    const windowInst = new THREE.InstancedMesh(
      visualGeometry('window'), new THREE.MeshLambertMaterial({ color: 0xa2a7af }), bldgCount * 8);
    const glassInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshLambertMaterial({ color: 0x182b3b, emissive: 0x07121d }), bldgCount * 8);
    let windowCount = 0;
    const roofInst = new THREE.InstancedMesh(
      bldgGeo,
      new THREE.MeshBasicMaterial({ color: this.trackDef.accentHex || 0xc42a2a }),
      bldgCount
    );
    let bPlaced = 0;
    for (let i = 0; i < bldgCount * 3 && bPlaced < bldgCount; i++) {
      const ang = (i / bldgCount) * Math.PI * 2 + 0.13;
      const rad = R * (0.78 + (i % 4) * 0.14) + 32;
      const bx = cx + Math.cos(ang) * rad;
      const bz = cz + Math.sin(ang) * rad;
      if (this._isNearAnyRoad(bx, bz, 30)) continue;
      const bw = 14 + (i % 5) * 6;
      const bh = theme === 'autodromo' ? 14 + (i % 4) * 8 : 16 + (i % 6) * 10;
      const bd = 14 + ((i * 3) % 4) * 5;
      dummy.position.set(bx, bh * 0.5 - 0.2, bz);
      dummy.rotation.set(0, ang, 0);
      dummy.scale.set(bw, bh, bd);
      dummy.updateMatrix();
      bldgInst.setMatrixAt(bPlaced, dummy.matrix);

      dummy.position.set(bx, bh - 0.8, bz);
      dummy.scale.set(bw * 0.9, 0.75, bd * 0.9);
      dummy.updateMatrix();
      roofInst.setMatrixAt(bPlaced, dummy.matrix);
      if (!isPotato) {
        for (const side of [-1, 1]) {
          for (let floor = 0; floor < 2; floor++) {
            for (const col of [-1, 1]) {
              const localX = col * bw * 0.23;
              const localZ = side * bd * 0.5;
              dummy.position.set(bx + localX * Math.cos(ang) + localZ * Math.sin(ang),
                bh * (0.32 + floor * 0.38), bz - localX * Math.sin(ang) + localZ * Math.cos(ang));
              dummy.rotation.y = ang + (side < 0 ? Math.PI : 0);
              dummy.scale.set(bw * 0.23, bh * 0.22, 1.4);
              dummy.updateMatrix();
              windowInst.setMatrixAt(windowCount, dummy.matrix);
              dummy.position.addScaledVector(new THREE.Vector3(Math.sin(ang) * side, 0, Math.cos(ang) * side), 0.045);
              dummy.scale.set(bw * 0.23 * 1.04, bh * 0.22, 0.10);
              dummy.updateMatrix();
              glassInst.setMatrixAt(windowCount++, dummy.matrix);
            }
          }
        }
      }
      bPlaced++;
    }
    windowInst.count = windowCount;
    glassInst.count = windowCount;
    windowInst.instanceMatrix.needsUpdate = true;
    glassInst.instanceMatrix.needsUpdate = true;
    if (windowCount) this.group.add(windowInst, glassInst);
    else {
      windowInst.geometry.dispose(); windowInst.material.dispose();
      glassInst.geometry.dispose(); glassInst.material.dispose();
    }
    bldgInst.count = bPlaced;
    roofInst.count = bPlaced;
    bldgInst.instanceMatrix.needsUpdate = true;
    roofInst.instanceMatrix.needsUpdate = true;
    this.group.add(bldgInst, roofInst);

    // 5. Stylized Roadside Pine / Cypress Trees (2 InstancedMeshes total: trunks + crowns!)
    const treeTarget = isPotato ? 28 : isLow ? 55 : 96;
    const trunkGeo = new THREE.CylinderGeometry(0.4, 0.55, 4.2, 6);
    const crownGeo = isPotato ? new THREE.ConeGeometry(2.6, 8.8, 6) : mergeSimpleGeos([
      new THREE.ConeGeometry(2.65, 4.1, 9).translate(0, -1.65, 0),
      new THREE.ConeGeometry(2.12, 3.8, 9).translate(0, 0.15, 0),
      new THREE.ConeGeometry(1.55, 3.5, 9).translate(0, 2.0, 0),
    ]);
    const trunkInst = new THREE.InstancedMesh(trunkGeo, new THREE.MeshLambertMaterial({ color: 0x3b281c }), treeTarget);
    const crownColor =
      theme === 'neon_nightmare' ? 0x2c163a : theme === 'coastal' ? 0x1d4d32 : theme === 'school' ? 0x1f5c35 : 0x173b28;
    const crownInst = new THREE.InstancedMesh(crownGeo, new THREE.MeshLambertMaterial({ color: crownColor }), treeTarget);
    let tPlaced = 0;
    // Deterministic pseudo-random roadside placement along track edges & infield!
    let seed = 1337 + (this.trackDef.level || 1) * 97;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let tries = 0; tries < treeTarget * 4 && tPlaced < treeTarget; tries++) {
      const s = this.samples[Math.floor(rand() * this.sampleCount)];
      const side = rand() < 0.5 ? -1 : 1;
      const dist = this.roadWidth * 0.5 + 11 + rand() * 58;
      const tx = s.x + s.rx * side * dist;
      const tz = s.z + s.rz * side * dist;
      if (this._isNearAnyRoad(tx, tz, this.roadWidth * 0.5 + 7.5)) continue;
      const sc = 0.8 + rand() * 0.85;
      dummy.position.set(tx, 2.0 * sc, tz);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(tPlaced, dummy.matrix);

      dummy.position.set(tx, 6.2 * sc, tz);
      dummy.scale.set(sc, sc * (theme === 'coastal' ? 1.25 : 1.0), sc);
      dummy.updateMatrix();
      crownInst.setMatrixAt(tPlaced, dummy.matrix);
      tPlaced++;
    }
    trunkInst.count = tPlaced;
    crownInst.count = tPlaced;
    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    this.group.add(trunkInst, crownInst);

    // 6. Instanced Trackside Floodlight Posts & Overhead Neon Beams (only 3 draw calls total!)
    const archStep = isPotato ? 28 : 20;
    const archIndices = [];
    for (let i = 0; i < this.sampleCount; i += archStep) archIndices.push(i);
    const postGeo = new THREE.BoxGeometry(0.45, 7.6, 0.45);
    const postInst = new THREE.InstancedMesh(
      postGeo,
      new THREE.MeshLambertMaterial({ color: 0x262a35 }),
      archIndices.length * 2
    );
    const stripGeo = new THREE.BoxGeometry(0.2, 6.0, 0.2);
    const stripInst = new THREE.InstancedMesh(
      stripGeo,
      new THREE.MeshBasicMaterial({ color: this.trackDef.accentHex || 0xc42a2a }),
      archIndices.length * 2
    );
    const hw = this.roadWidth * 0.5 + 2.6;
    let pIdx = 0;
    const beamIndices = [];
    for (let ai = 0; ai < archIndices.length; ai++) {
      const s = this.samples[archIndices[ai]];
      for (const sx of [-1, 1]) {
        const px = s.x + s.rx * (sx * hw);
        const pz = s.z + s.rz * (sx * hw);
        // Avoid placing posts directly inside a split road fork mouth!
        if (this._isNearBranchOnly(px, pz, 8.5)) continue;
        dummy.position.set(px, 3.8, pz);
        dummy.rotation.set(0, s.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        postInst.setMatrixAt(pIdx, dummy.matrix);

        dummy.position.set(s.x + s.rx * (sx * (hw - 0.26)), 3.6, s.z + s.rz * (sx * (hw - 0.26)));
        dummy.updateMatrix();
        stripInst.setMatrixAt(pIdx, dummy.matrix);
        pIdx++;
      }
      if (ai % 2 === 0 && !this._isNearBranchOnly(s.x, s.z, 16)) {
        beamIndices.push(s);
      }
    }
    postInst.count = pIdx;
    stripInst.count = pIdx;
    postInst.instanceMatrix.needsUpdate = true;
    stripInst.instanceMatrix.needsUpdate = true;
    this.group.add(postInst, stripInst);

    if (beamIndices.length > 0 && !isPotato) {
      const beamGeo = new THREE.BoxGeometry(hw * 2 + 0.6, 0.42, 0.5);
      const beamInst = new THREE.InstancedMesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xf8fafc }), beamIndices.length);
      beamIndices.forEach((s, idx) => {
        dummy.position.set(s.x, 7.55, s.z);
        dummy.rotation.set(0, s.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        beamInst.setMatrixAt(idx, dummy.matrix);
      });
      beamInst.instanceMatrix.needsUpdate = true;
      this.group.add(beamInst);
    }

    // 7. Night Starfield Dome (skipped on potato)
    if (!isPotato && theme !== 'coastal') {
      const starCount = isLow ? 140 : 320;
      const starPos = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount; i++) {
        const th = rand() * Math.PI * 2;
        const ph = rand() * Math.PI * 0.42 + 0.08;
        const sr = R + 280;
        starPos[i * 3] = cx + Math.cos(th) * Math.cos(ph) * sr;
        starPos[i * 3 + 1] = Math.sin(ph) * sr + 25;
        starPos[i * 3 + 2] = cz + Math.sin(th) * Math.cos(ph) * sr;
      }
      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
      const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xe2e8f0, size: 2.2, sizeAttenuation: true }));
      this.group.add(stars);
    }

    // 8. CALVANICO GP INSTANCED ROADSIDE LED STREETLAMPS + WARM ROAD POOLS (4 draw calls total!)
    const lampStep = isPotato ? 24 : isLow ? 16 : 11;
    const lampSamples = [];
    for (let i = 4; i < this.sampleCount; i += lampStep) {
      lampSamples.push(this.samples[i]);
    }
    const maxLamps = lampSamples.length * 2;
    const lampPoleInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.14, 0.2, 8.6, 6),
      new THREE.MeshLambertMaterial({ color: 0x2a3140 }),
      maxLamps
    );
    const lampArmInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(2.6, 0.18, 0.22),
      new THREE.MeshLambertMaterial({ color: 0x363f52 }),
      maxLamps
    );
    const lampGlowColor = theme === 'autodromo' ? 0xbae6fd : theme === 'neon_nightmare' ? 0xf9a8d4 : 0xfef3c7;
    const lampHeadInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.1, 0.2, 0.48),
      new THREE.MeshBasicMaterial({ color: lampGlowColor }),
      maxLamps
    );
    const poolInst = !isPotato
      ? new THREE.InstancedMesh(
          new THREE.CircleGeometry(4.4, 12),
          new THREE.MeshBasicMaterial({
            color: lampGlowColor,
            transparent: true,
            opacity: isLow ? 0.08 : 0.13,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
          maxLamps
        )
      : null;

    let lampPlaced = 0;
    const lampRoadOffset = this.roadWidth * 0.5 + 3.15;
    for (let li = 0; li < lampSamples.length; li++) {
      const s = lampSamples[li];
      const sides = isPotato ? [li % 2 === 0 ? -1 : 1] : [-1, 1];
      for (const sx of sides) {
        const px = s.x + s.rx * (sx * lampRoadOffset);
        const pz = s.z + s.rz * (sx * lampRoadOffset);
        if (this._isNearBranchOnly(px, pz, 9.5)) continue;

        dummy.position.set(px, 4.3, pz);
        dummy.rotation.set(0, s.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lampPoleInst.setMatrixAt(lampPlaced, dummy.matrix);

        const armX = s.x + s.rx * (sx * (lampRoadOffset - 1.25));
        const armZ = s.z + s.rz * (sx * (lampRoadOffset - 1.25));
        dummy.position.set(armX, 8.55, armZ);
        dummy.rotation.set(0, s.yaw, 0);
        dummy.updateMatrix();
        lampArmInst.setMatrixAt(lampPlaced, dummy.matrix);

        const headX = s.x + s.rx * (sx * (lampRoadOffset - 2.25));
        const headZ = s.z + s.rz * (sx * (lampRoadOffset - 2.25));
        dummy.position.set(headX, 8.38, headZ);
        dummy.updateMatrix();
        lampHeadInst.setMatrixAt(lampPlaced, dummy.matrix);

        if (poolInst) {
          dummy.position.set(headX, 0.065, headZ);
          dummy.rotation.set(-Math.PI / 2, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          poolInst.setMatrixAt(lampPlaced, dummy.matrix);
        }
        lampPlaced++;
      }
    }
    lampPoleInst.count = lampPlaced;
    lampArmInst.count = lampPlaced;
    lampHeadInst.count = lampPlaced;
    lampPoleInst.instanceMatrix.needsUpdate = true;
    lampArmInst.instanceMatrix.needsUpdate = true;
    lampHeadInst.instanceMatrix.needsUpdate = true;
    this.group.add(lampPoleInst, lampArmInst, lampHeadInst);
    if (poolInst) {
      poolInst.count = lampPlaced;
      poolInst.instanceMatrix.needsUpdate = true;
      this.group.add(poolInst);
    }

    // 9. CALVANICO GP STADIUM GRANDSTANDS + CHEERING 3D SPECTATORS + TRACKSIDE BILLBOARDS
    if (!isPotato) {
      const standTs = [0.025, 0.965, 0.27, 0.54, 0.77];
      const standMat = new THREE.MeshLambertMaterial({ color: 0x1e2432 });
      const canopyMat = new THREE.MeshLambertMaterial({ color: 0x141822 });
      const stripeMat = new THREE.MeshBasicMaterial({ color: this.trackDef.accentHex || 0xc42a2a });
      const crowdEntries = [];

      for (let si = 0; si < standTs.length; si++) {
        const s = this.sampleAt(standTs[si]);
        const side = si % 2 === 0 ? -1 : 1;
        const dist = this.roadWidth * 0.5 + 14.5;
        const gx = s.x + s.rx * side * dist;
        const gz = s.z + s.rz * side * dist;
        if (this._isNearAnyRoad(gx, gz, this.roadWidth * 0.5 + 8.5)) continue;

        const stand = new THREE.Group();
        stand.position.set(gx, 0, gz);
        stand.rotation.y = s.yaw + (side > 0 ? Math.PI : 0);

        // Stepped concrete bleachers (3 tiers)
        for (let tier = 0; tier < 3; tier++) {
          const step = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.15 + tier * 1.1, 24), standMat);
          step.position.set(tier * 2.2 - 2.2, (1.15 + tier * 1.1) * 0.5, 0);
          stand.add(step);
        }
        // Overhead stadium roof + glowing Calvanico GP neon fascia
        const roof = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.55, 24.8), canopyMat);
        roof.position.set(0.4, 8.6, 0);
        roof.rotation.z = 0.12;
        const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.9, 24.6), stripeMat);
        fascia.position.set(-3.7, 8.2, 0);
        stand.add(roof, fascia);

        const bannerLabel = si % 3 === 0 ? 'CALVANICO GP' : si % 3 === 1 ? 'SUPERBIKE & GT' : 'VANTA RACING';
        const billboard = createNameplateSprite(bannerLabel, si % 2 === 0 ? '#facc15' : '#38bdf8');
        billboard.scale.set(11.5, 2.1, 1);
        billboard.position.set(-3.8, 9.7, 0);
        stand.add(billboard);

        this.group.add(stand);

        // Populate spectators in world space for single-draw-call instancing!
        const rows = isLow ? 2 : 3;
        const cols = isLow ? 7 : 12;
        stand.updateMatrixWorld(true);
        const localPt = new THREE.Vector3();
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            if ((r + c + si) % 5 === 0) continue;
            const zOff = -10.5 + (c / Math.max(1, cols - 1)) * 21;
            localPt.set(r * 2.2 - 2.2, 1.65 + r * 1.1, zOff);
            localPt.applyMatrix4(stand.matrixWorld);
            crowdEntries.push({
              x: localPt.x,
              y: localPt.y,
              z: localPt.z,
              phase: (r * 1.3 + c * 0.7 + si * 2.1),
              colorHex: [0xef4444, 0xfacc15, 0x38bdf8, 0x4ade80, 0xf472b6, 0xf8fafc][(c + r * 3 + si) % 6],
            });
          }
        }
      }

      if (crowdEntries.length > 0) {
        const specGeo = new THREE.CylinderGeometry(0.28, 0.34, 1.05, 6);
        const specMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
        const crowdInst = new THREE.InstancedMesh(specGeo, specMat, crowdEntries.length);
        const col = new THREE.Color();
        crowdEntries.forEach((ce, idx) => {
          dummy.position.set(ce.x, ce.y, ce.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          crowdInst.setMatrixAt(idx, dummy.matrix);
          col.setHex(ce.colorHex);
          crowdInst.setColorAt(idx, col);
        });
        crowdInst.instanceMatrix.needsUpdate = true;
        if (crowdInst.instanceColor) crowdInst.instanceColor.needsUpdate = true;
        this.group.add(crowdInst);
        this.crowdInst = crowdInst;
        this.crowdEntries = crowdEntries;
      }
    }

    // 10. ANIMATED OVERHEAD AIRPLANES FLYING ACROSS THE SKY WITH BLINKING NAV LIGHTS & CONTRAILS
    if (!isPotato) {
      const planeCount = isLow ? 1 : 2;
      const bodyMat = new THREE.MeshLambertMaterial({ color: 0xf1f5f9 });
      const wingMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
      const tailAccentMat = new THREE.MeshBasicMaterial({ color: this.trackDef.accentHex || 0xc42a2a });
      const contrailMat = new THREE.MeshBasicMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      });

      for (let pi = 0; pi < planeCount; pi++) {
        const plane = new THREE.Group();
        const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 16, 10), bodyMat);
        fuselage.rotation.x = Math.PI / 2;
        const nose = new THREE.Mesh(new THREE.ConeGeometry(1.1, 4.2, 10), bodyMat);
        nose.rotation.x = -Math.PI / 2;
        nose.position.z = -10.1;
        const wings = new THREE.Mesh(new THREE.BoxGeometry(20, 0.35, 3.8), wingMat);
        wings.position.set(0, -0.2, -0.8);
        const tailWing = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.25, 2.0), wingMat);
        tailWing.position.set(0, 0.3, 6.8);
        const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.8, 2.8), tailAccentMat);
        tailFin.position.set(0, 2.1, 6.6);
        plane.add(fuselage, nose, wings, tailWing, tailFin);

        // Twin under-wing jet pods + contrails
        for (const sx of [-4.5, 4.5]) {
          const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.52, 2.8, 8), wingMat);
          eng.rotation.x = Math.PI / 2;
          eng.position.set(sx, -0.85, -1.2);
          plane.add(eng);

          const trail = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 58), contrailMat);
          trail.rotation.x = -Math.PI / 2;
          trail.position.set(sx, -0.6, 30);
          plane.add(trail);
        }

        // Wingtip blinking navigation beacons (Port Red, Starboard Green, Tail White strobe)
        const navLMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
        const navRMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
        const navL = new THREE.Mesh(new THREE.SphereGeometry(0.55, 6, 6), navLMat);
        navL.position.set(-10.1, -0.1, -0.8);
        const navR = new THREE.Mesh(new THREE.SphereGeometry(0.55, 6, 6), navRMat);
        navR.position.set(10.1, -0.1, -0.8);
        plane.add(navL, navR);

        plane.scale.setScalar(1.35);
        this.group.add(plane);
        this.airplanes.push({
          mesh: plane,
          navL,
          navR,
          orbitRx: R * (0.85 + pi * 0.35),
          orbitRz: R * (0.72 + pi * 0.28),
          altitude: 86 + pi * 26,
          speed: (pi === 0 ? 0.085 : -0.068),
          phase: pi * 3.14,
          cx,
          cz,
        });
      }
    }
  }

  _isNearBranchOnly(x, z, radius) {
    const r2 = radius * radius;
    for (const br of this.branches) {
      for (let i = 0; i < br.samples.length; i += 2) {
        const s = br.samples[i];
        const dx = x - s.x;
        const dz = z - s.z;
        if (dx * dx + dz * dz < r2) return true;
      }
    }
    return false;
  }

  _buildRoadRibbon() {
    const N = this.sampleCount;
    const hw = this.roadWidth * 0.5;
    const curbW = 1.45;
    const wallOffset = hw + curbW + 0.35;

    const roadPos = [];
    const roadUV = [];
    const roadIdx = [];

    const curbPosL = [];
    const curbUVL = [];
    const curbIdxL = [];

    const curbPosR = [];
    const curbUVR = [];
    const curbIdxR = [];

    const railPosL = [];
    const railIdxL = [];
    const railPosR = [];
    const railIdxR = [];

    const segLen = this.totalLength / N;

    for (let i = 0; i <= N; i++) {
      const s = this.samples[i % N];
      const vCoord = (i * segLen) / 14;

      roadPos.push(s.x - s.rx * hw, 0.02, s.z - s.rz * hw);
      roadPos.push(s.x + s.rx * hw, 0.02, s.z + s.rz * hw);
      roadUV.push(0, vCoord, 1, vCoord);

      curbPosL.push(s.x - s.rx * (hw + curbW), 0.05, s.z - s.rz * (hw + curbW));
      curbPosL.push(s.x - s.rx * hw, 0.05, s.z - s.rz * hw);
      curbUVL.push(0, vCoord * 2.2, 1, vCoord * 2.2);

      curbPosR.push(s.x + s.rx * hw, 0.05, s.z + s.rz * hw);
      curbPosR.push(s.x + s.rx * (hw + curbW), 0.05, s.z + s.rz * (hw + curbW));
      curbUVR.push(0, vCoord * 2.2, 1, vCoord * 2.2);

      // Lower guardrail visually at branch junctions so players clearly see the fork opening!
      const lx = s.x - s.rx * wallOffset;
      const lz = s.z - s.rz * wallOffset;
      const rx = s.x + s.rx * wallOffset;
      const rz = s.z + s.rz * wallOffset;
      const lH = this._isNearBranchOnly(lx, lz, 13.5) ? 0.02 : 1.15;
      const rH = this._isNearBranchOnly(rx, rz, 13.5) ? 0.02 : 1.15;

      railPosL.push(lx, 0.0, lz);
      railPosL.push(lx, lH, lz);
      railPosR.push(rx, 0.0, rz);
      railPosR.push(rx, rH, rz);

      if (i < N) {
        const b = i * 2;
        roadIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        curbIdxL.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        curbIdxR.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        railIdxL.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        railIdxR.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUV, 2));
    roadGeo.setIndex(roadIdx);
    roadGeo.computeVertexNormals();
    this.group.add(
      new THREE.Mesh(
        roadGeo,
        makeMat('standard', { map: createAsphaltTexture(), roughness: 0.45, metalness: 0.14 }, this.perfTier)
      )
    );

    const curbMat = makeMat('standard', { map: createCurbTexture(), roughness: 0.55, metalness: 0.1 }, this.perfTier);
    for (const [pos, uv, idx] of [
      [curbPosL, curbUVL, curbIdxL],
      [curbPosR, curbUVR, curbIdxR],
    ]) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      this.group.add(new THREE.Mesh(geo, curbMat));
    }

    const railMat = makeMat(
      'standard',
      { color: 0x1e222c, metalness: 0.65, roughness: 0.36, side: THREE.DoubleSide },
      this.perfTier
    );
    for (const [pos, idx] of [
      [railPosL, railIdxL],
      [railPosR, railIdxR],
    ]) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      this.group.add(new THREE.Mesh(geo, railMat));
    }
  }

  _buildBranchRibbons() {
    if (!this.branches.length) return;
    const branchMat = makeMat(
      'standard',
      { map: createBranchAsphaltTexture(), roughness: 0.42, metalness: 0.16 },
      this.perfTier
    );
    const curbMat = makeMat('standard', { map: createCurbTexture(), roughness: 0.55, metalness: 0.1 }, this.perfTier);
    const railMat = makeMat(
      'standard',
      { color: 0x263244, metalness: 0.65, roughness: 0.34, side: THREE.DoubleSide },
      this.perfTier
    );
    const padMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.82 });
    const innerMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.92 });

    for (const br of this.branches) {
      const hw = br.width * 0.5;
      const curbW = 1.1;
      const wallOff = hw + curbW + 0.25;
      const pos = [];
      const uv = [];
      const idx = [];
      const curbPosL = [];
      const curbUVL = [];
      const curbPosR = [];
      const curbUVR = [];
      const railPosL = [];
      const railPosR = [];
      const railIdxL = [];
      const railIdxR = [];
      const N = br.samples.length - 1;
      const segLen = br.length / Math.max(1, N);

      for (let i = 0; i <= N; i++) {
        const s = br.samples[i];
        const vCoord = (i * segLen) / 12;
        pos.push(s.x - s.rx * hw, 0.035, s.z - s.rz * hw);
        pos.push(s.x + s.rx * hw, 0.035, s.z + s.rz * hw);
        uv.push(0, vCoord, 1, vCoord);

        curbPosL.push(s.x - s.rx * (hw + curbW), 0.055, s.z - s.rz * (hw + curbW));
        curbPosL.push(s.x - s.rx * hw, 0.055, s.z - s.rz * hw);
        curbUVL.push(0, vCoord * 2.0, 1, vCoord * 2.0);

        curbPosR.push(s.x + s.rx * hw, 0.055, s.z + s.rz * hw);
        curbPosR.push(s.x + s.rx * (hw + curbW), 0.055, s.z + s.rz * (hw + curbW));
        curbUVR.push(0, vCoord * 2.0, 1, vCoord * 2.0);

        // Solid guardrails / paracolpi along BOTH sides of every shortcut, lowered cleanly at entry/exit merges!
        const atJunction = i < 3 || i > N - 3;
        const rH = atJunction ? 0.02 : 1.08;
        const lx = s.x - s.rx * wallOff;
        const lz = s.z - s.rz * wallOff;
        const rx = s.x + s.rx * wallOff;
        const rz = s.z + s.rz * wallOff;
        railPosL.push(lx, 0.0, lz, lx, rH, lz);
        railPosR.push(rx, 0.0, rz, rx, rH, rz);

        if (i < N) {
          const b = i * 2;
          idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
          railIdxL.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
          railIdxR.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      this.group.add(new THREE.Mesh(geo, branchMat));

      for (const [cPos, cUv] of [
        [curbPosL, curbUVL],
        [curbPosR, curbUVR],
      ]) {
        const cGeo = new THREE.BufferGeometry();
        cGeo.setAttribute('position', new THREE.Float32BufferAttribute(cPos, 3));
        cGeo.setAttribute('uv', new THREE.Float32BufferAttribute(cUv, 2));
        cGeo.setIndex(idx);
        cGeo.computeVertexNormals();
        this.group.add(new THREE.Mesh(cGeo, curbMat));
      }

      for (const [rPos, rIdx] of [
        [railPosL, railIdxL],
        [railPosR, railIdxR],
      ]) {
        const rGeo = new THREE.BufferGeometry();
        rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
        rGeo.setIndex(rIdx);
        rGeo.computeVertexNormals();
        this.group.add(new THREE.Mesh(rGeo, railMat));
      }

      // Glowing fork entrance sign at start of branch
      const entry = br.samples[Math.min(3, br.samples.length - 1)];
      const sign = createNameplateSprite(`⚡ ${br.name.toUpperCase()}`, '#38bdf8');
      sign.scale.set(6.8, 1.55, 1);
      sign.position.set(entry.x, 4.5, entry.z);
      this.group.add(sign);

      // Modest boost pad along the shortcut (max 1 per branch so shortcuts stay fair!)
      for (const frac of br.boostFracs || []) {
        const s = br.samples[Math.min(br.samples.length - 1, Math.floor(frac * br.samples.length))];
        const pad = new THREE.Group();
        pad.position.set(s.x, 0.08, s.z);
        pad.rotation.y = s.yaw;
        const base = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 7.2), padMat);
        base.rotation.x = -Math.PI / 2;
        pad.add(base);
        const chev = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.2), innerMat);
        chev.rotation.x = -Math.PI / 2;
        chev.position.y = 0.02;
        pad.add(chev);
        this.group.add(pad);
        this.boostPads.push({ x: s.x, z: s.z, radius: 3.8, mesh: pad });
      }
    }
  }

  _buildStartGantry() {
    const s = this.sampleAt(0);
    const g = new THREE.Group();
    g.position.set(s.x, 0, s.z);
    g.rotation.y = s.yaw;

    const hw = this.roadWidth * 0.5 + 1.8;
    const frameMat = makeMat('standard', { color: 0x1a1c22, metalness: 0.8, roughness: 0.28 }, this.perfTier);

    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d');
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 8; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#f0ece9' : '#0b0a0c';
        ctx.fillRect(x * 32, y * 32, 32, 32);
      }
    }
    const chkTex = new THREE.CanvasTexture(c);
    chkTex.colorSpace = THREE.SRGBColorSpace;
    const lineMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(this.roadWidth, 2.8),
      new THREE.MeshBasicMaterial({ map: chkTex })
    );
    lineMesh.rotation.x = -Math.PI / 2;
    lineMesh.position.y = 0.06;
    g.add(lineMesh);

    for (const sx of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 10.2, 1.1), frameMat);
      pillar.position.set(sx * hw, 5.1, 0);
      g.add(pillar);
      const accentPillar = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 9.6, 1.18),
        new THREE.MeshBasicMaterial({ color: this.trackDef.accentHex || 0xc42a2a })
      );
      accentPillar.position.set(sx * (hw - 0.5), 4.9, 0);
      g.add(accentPillar);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 1.8, 2.4, 1.25), frameMat);
    header.position.set(0, 9.3, 0);
    g.add(header);

    const headerTrim = new THREE.Mesh(
      new THREE.BoxGeometry(hw * 2 + 1.9, 0.24, 1.32),
      new THREE.MeshBasicMaterial({ color: this.trackDef.accentHex || 0xc42a2a })
    );
    headerTrim.position.set(0, 10.55, 0);
    g.add(headerTrim);

    const banner = createNameplateSprite(`🏁 CALVANICO GP · LV.${this.trackDef.level || 1}`, '#facc15');
    banner.scale.set(13.2, 2.5, 1);
    banner.position.set(0, 9.35, 0.72);
    g.add(banner);

    this.startLights = [];
    const bulbGeo = new THREE.SphereGeometry(0.48, 10, 10);
    for (let i = -1; i <= 1; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x2a1212 });
      const bulb = new THREE.Mesh(bulbGeo, mat);
      bulb.position.set(i * 2.1, 7.55, 0.65);
      g.add(bulb);
      this.startLights.push(mat);
    }
    this.group.add(g);
  }

  setStartLightsState(stage) {
    this.startLights.forEach((mat, idx) => {
      if (stage >= 4) mat.color.setHex(0x22c55e);
      else if (stage > idx) mat.color.setHex(0xef4444);
      else mat.color.setHex(0x261414);
    });
  }

  _buildBoostPads() {
    const padMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 });
    const innerMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.9 });
    const baseGeo = new THREE.PlaneGeometry(4.2, 7.4);
    const chevGeo = new THREE.PlaneGeometry(2.6, 0.7);

    (this.trackDef.boostT || []).forEach((t, idx) => {
      const s = this.sampleAt(t);
      const lat = idx % 2 === 0 ? -3.0 : 3.0;
      const px = s.x + s.rx * lat;
      const pz = s.z + s.rz * lat;

      const pad = new THREE.Group();
      pad.position.set(px, 0.07, pz);
      pad.rotation.y = s.yaw;

      const base = new THREE.Mesh(baseGeo, padMat);
      base.rotation.x = -Math.PI / 2;
      pad.add(base);

      for (let c = -1; c <= 1; c++) {
        const chev = new THREE.Mesh(chevGeo, innerMat);
        chev.rotation.x = -Math.PI / 2;
        chev.position.set(0, 0.02, c * 2.1);
        pad.add(chev);
      }

      this.group.add(pad);
      this.boostPads.push({ x: px, z: pz, radius: 3.6, mesh: pad });
    });
  }

  _buildJumpRamps() {
    const chasmDefs = Array.isArray(this.trackDef.chasmJumps) && this.trackDef.chasmJumps.length > 0
      ? this.trackDef.chasmJumps
      : (this.trackDef.jumpT || []).map((t) => ({ t, chasmLen: 18, launchVy: 16, kind: 'pit', hasRing: true }));
    if (chasmDefs.length === 0) return;

    const rampW = Math.min(14.0, this.roadWidth * 0.58);
    const rampL = 13.5;
    const rampH = 2.6;

    const hw = rampW * 0.5;
    const hl = rampL * 0.5;
    const wedgeGeo = new THREE.BufferGeometry();
    const verts = new Float32Array([
      -hw, 0.05,  hl,   hw, 0.05,  hl,   hw, rampH, -hl,
      -hw, 0.05,  hl,   hw, rampH, -hl, -hw, rampH, -hl,
      -hw, 0.0,  -hl,  -hw, rampH, -hl,  hw, rampH, -hl,
      -hw, 0.0,  -hl,   hw, rampH, -hl,  hw, 0.0,  -hl,
      -hw, 0.0,   hl,  -hw, 0.0,  -hl,  -hw, rampH, -hl,
       hw, 0.0,   hl,   hw, rampH, -hl,  hw, 0.0,  -hl,
    ]);
    wedgeGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    wedgeGeo.computeVertexNormals();

    const deckMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.42,
      metalness: 0.45,
      emissive: this.trackDef.accentHex || 0xf59e0b,
      emissiveIntensity: 0.22,
    });
    const railMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const lipMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const lipGeo = new THREE.BoxGeometry(rampW + 0.35, 0.28, 0.72);
    const chevGeo = new THREE.PlaneGeometry(rampW * 0.62, 0.9);
    const railGeo = new THREE.BoxGeometry(0.3, 0.38, Math.hypot(rampL, rampH));
    const slopeAngle = Math.atan2(rampH, rampL);

    const chasmColors = {
      lava: { pit: 0x2b0705, glow: 0xff4500, warn: 0xfacc15 },
      sea: { pit: 0x051a2e, glow: 0x0ea5e9, warn: 0xf97316 },
      neon_void: { pit: 0x050816, glow: 0x38bdf8, warn: 0xec4899 },
      abyss: { pit: 0x0b0518, glow: 0xa855f7, warn: 0xf43f5e },
      pit: { pit: 0x070a10, glow: 0xef4444, warn: 0xfacc15 },
    };
    const ringGeo = new THREE.TorusGeometry(4.2, 0.36, 8, 20);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

    chasmDefs.forEach((def) => {
      const s = this.sampleAt(def.t);
      // Ramp sits centered on road for clean jump alignment
      const px = s.x;
      const pz = s.z;

      const g = new THREE.Group();
      g.position.set(px, 0.03, pz);
      g.rotation.y = s.yaw;

      const wedge = new THREE.Mesh(wedgeGeo, deckMat);
      g.add(wedge);

      const lip = new THREE.Mesh(lipGeo, lipMat);
      lip.position.set(0, rampH - 0.05, -hl + 0.25);
      g.add(lip);

      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(railGeo, railMat);
        rail.position.set(side * (hw + 0.08), rampH * 0.5 + 0.14, 0);
        rail.rotation.x = slopeAngle;
        g.add(rail);
      }

      for (let c = -1; c <= 1; c++) {
        const zLocal = c * 3.5;
        const frac = (hl - zLocal) / rampL;
        const chev = new THREE.Mesh(chevGeo, railMat);
        chev.position.set(0, 0.1 + frac * rampH, zLocal);
        chev.rotation.x = -Math.PI / 2 + slopeAngle;
        g.add(chev);
      }
      this.group.add(g);

      const chasmLen = def.chasmLen || 20;
      const launchVy = def.launchVy || (15.5 + (this.trackDef.level || 1) * 0.8);
      this.jumps.push({
        x: px,
        z: pz,
        t: def.t,
        tx: s.tx,
        tz: s.tz,
        rx: s.rx,
        rz: s.rz,
        yaw: s.yaw,
        halfW: hw + 0.85,
        halfL: hl + 0.6,
        height: rampH,
        launchVy,
        chasmLen,
      });

      // Build glowing CHASM / CREPACCIO immediately after the ramp launch lip!
      const chasmOffset = hl + chasmLen * 0.5 + 1.5;
      const cx = px + s.tx * chasmOffset;
      const cz = pz + s.tz * chasmOffset;
      const palette = chasmColors[def.kind] || chasmColors.pit;
      const chasmW = this.roadWidth + 2.2;

      const cg = new THREE.Group();
      cg.position.set(cx, 0.05, cz);
      cg.rotation.y = s.yaw;

      // Dark abyss pit covering the road surface
      const pitGeo = new THREE.PlaneGeometry(chasmW, chasmLen);
      const pitMat = new THREE.MeshBasicMaterial({ color: palette.pit });
      const pitMesh = new THREE.Mesh(pitGeo, pitMat);
      pitMesh.rotation.x = -Math.PI / 2;
      cg.add(pitMesh);

      // Glowing energy / lava fissure core inside the chasm
      const coreGeo = new THREE.PlaneGeometry(chasmW * 0.88, chasmLen * 0.62);
      const coreMat = new THREE.MeshBasicMaterial({ color: palette.glow, transparent: true, opacity: 0.48 });
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      coreMesh.rotation.x = -Math.PI / 2;
      coreMesh.position.y = 0.02;
      cg.add(coreMesh);

      // Caution warning bars on front & back edges of the chasm
      const barGeo = new THREE.BoxGeometry(chasmW, 0.22, 0.85);
      const barMat = new THREE.MeshBasicMaterial({ color: palette.warn });
      const frontBar = new THREE.Mesh(barGeo, barMat);
      frontBar.position.set(0, 0.1, chasmLen * 0.5);
      const backBar = new THREE.Mesh(barGeo, barMat);
      backBar.position.set(0, 0.1, -chasmLen * 0.5);
      cg.add(frontBar, backBar);

      this.group.add(cg);

      const safeS = this.sampleAt((def.t - 0.022 + 1) % 1);
      this.chasms.push({
        x: cx,
        z: cz,
        tx: s.tx,
        tz: s.tz,
        rx: s.rx,
        rz: s.rz,
        halfW: chasmW * 0.5,
        halfL: chasmLen * 0.5 - 1.2,
        kind: def.kind || 'pit',
        coreMat,
        safeX: safeS.x,
        safeZ: safeS.z,
        safeYaw: safeS.yaw,
      });

      // Floating glowing Air Nitro Ring suspended mid-jump over the chasm!
      if (def.hasRing !== false) {
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.position.set(cx, 5.4, cz);
        ringMesh.rotation.y = s.yaw;
        this.group.add(ringMesh);
        this.airRings.push({
          x: cx,
          y: 5.4,
          z: cz,
          radius: 4.8,
          mesh: ringMesh,
          cooldownMap: new Map(),
        });
      }
    });
  }

  _buildTrackObstaclesAndZones() {
    // 1. Moving Laser/Road Barriers sliding laterally across the track
    const mbList = this.trackDef.movingBarriers || [];
    const barBodyMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.4,
      metalness: 0.5,
      emissive: 0xef4444,
      emissiveIntensity: 0.35,
    });
    const laserMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });

    mbList.forEach((def, idx) => {
      const s = this.sampleAt(def.t);
      const w = def.width || 6.0;
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, 1.55, 1.4), barBodyMat);
      body.position.y = 0.8;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.15, 0.32, 1.5), laserMat);
      stripe.position.y = 1.25;
      g.add(body, stripe);
      g.position.set(s.x, 0.04, s.z);
      g.rotation.y = s.yaw;
      this.group.add(g);

      const maxLat = Math.max(3.5, this.roadWidth * 0.5 - w * 0.5 - 1.4);
      this.movingBarriers.push({
        baseX: s.x,
        baseZ: s.z,
        x: s.x,
        z: s.z,
        t: def.t,
        rx: s.rx,
        rz: s.rz,
        tx: s.tx,
        tz: s.tz,
        halfW: w * 0.5 + 0.5,
        halfL: 1.3,
        maxLat,
        speed: def.speed || 1.8,
        phase: idx * 1.7,
        lat: 0,
        mesh: g,
      });
    });

    // 2. Static Slalom / Chicane Roadblocks
    const sbList = this.trackDef.staticBarriers || [];
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45, metalness: 0.2 });
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const blockGeo = new THREE.BoxGeometry(4.4, 1.35, 1.6);
    const capGeo = new THREE.BoxGeometry(4.5, 0.28, 1.68);
    const beaconGeo = new THREE.SphereGeometry(0.35, 8, 8);

    sbList.forEach((def) => {
      const s = this.sampleAt(def.t);
      const lat = Math.max(-(this.roadWidth * 0.36), Math.min(this.roadWidth * 0.36, def.lat || 0));
      const bx = s.x + s.rx * lat;
      const bz = s.z + s.rz * lat;
      const g = new THREE.Group();
      const blk = new THREE.Mesh(blockGeo, baseMat);
      blk.position.y = 0.7;
      const cap = new THREE.Mesh(capGeo, pylonMat);
      cap.position.y = 1.25;
      const bcn = new THREE.Mesh(beaconGeo, beaconMat);
      bcn.position.y = 1.65;
      g.add(blk, cap, bcn);
      g.position.set(bx, 0.04, bz);
      g.rotation.y = s.yaw;
      this.group.add(g);

      this.staticBarriers.push({
        x: bx,
        z: bz,
        t: def.t,
        lat,
        radius: 2.55,
        mesh: g,
      });
    });

    // 3. Mud (slowdown) & Ice (low-grip slide) Surface Zones
    const szList = this.trackDef.surfaceZones || [];
    const mudMat = new THREE.MeshBasicMaterial({ color: 0x5c3a1e, transparent: true, opacity: 0.76 });
    const iceMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.56 });

    szList.forEach((def) => {
      const s = this.sampleAt(def.t);
      const lat = def.lat || 0;
      const rad = def.radius || 8.0;
      const zx = s.x + s.rx * lat;
      const zz = s.z + s.rz * lat;
      const disc = new THREE.Mesh(new THREE.CircleGeometry(rad, 16), def.kind === 'ice' ? iceMat : mudMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(zx, 0.06, zz);
      this.group.add(disc);
      this.surfaceZones.push({
        x: zx,
        z: zz,
        t: def.t,
        lat,
        radius: rad,
        kind: def.kind || 'mud',
      });
    });
  }

  _buildThemeLandmarks() {
    if (this.perfTier === 'potato') return;
    const theme = this.trackDef.theme || 'school';
    const accent = this.trackDef.accentHex || 0x38bdf8;
    const count = this.perfTier === 'low' ? 6 : 12;

    if (theme === 'autodromo' || theme === 'neon_nightmare') {
      // Overhead glowing neon racing arches across the track!
      const archMat = new THREE.MeshBasicMaterial({ color: accent });
      const pillarGeo = new THREE.BoxGeometry(0.9, 11, 0.9);
      const beamGeo = new THREE.BoxGeometry(this.roadWidth + 6.5, 0.85, 0.9);
      for (let i = 1; i <= count; i++) {
        const t = (i / (count + 1)) % 1;
        const s = this.sampleAt(t);
        const g = new THREE.Group();
        g.position.set(s.x, 0, s.z);
        g.rotation.y = s.yaw;
        const hw = this.roadWidth * 0.5 + 2.8;
        const lp = new THREE.Mesh(pillarGeo, archMat);
        lp.position.set(-hw, 5.5, 0);
        const rp = new THREE.Mesh(pillarGeo, archMat);
        rp.position.set(hw, 5.5, 0);
        const bm = new THREE.Mesh(beamGeo, archMat);
        bm.position.set(0, 10.8, 0);
        g.add(lp, rp, bm);
        this.group.add(g);
      }
    } else if (theme === 'coastal') {
      // Coastal lighthouse towers & warm cliffside beacons
      const towerMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
      const stripeMat = new THREE.MeshLambertMaterial({ color: 0xea580c });
      const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      const cylGeo = new THREE.CylinderGeometry(2.2, 3.6, 22, 8);
      const bandGeo = new THREE.CylinderGeometry(2.7, 3.1, 4.5, 8);
      const bulbGeo = new THREE.SphereGeometry(2.0, 8, 8);
      for (let i = 0; i < Math.min(5, count); i++) {
        const s = this.sampleAt((i + 0.35) / 5);
        const side = i % 2 === 0 ? 1 : -1;
        const dist = this.roadWidth * 0.5 + 28;
        const g = new THREE.Group();
        g.position.set(s.x + s.rx * side * dist, 0, s.z + s.rz * side * dist);
        const body = new THREE.Mesh(cylGeo, towerMat);
        body.position.y = 11;
        const band = new THREE.Mesh(bandGeo, stripeMat);
        band.position.y = 13;
        const lamp = new THREE.Mesh(bulbGeo, lampMat);
        lamp.position.y = 23.2;
        g.add(body, band, lamp);
        this.group.add(g);
      }
    } else if (theme === 'village') {
      // Warm medieval stone lanterns lining the nocturnal village road
      const postMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
      const postGeo = new THREE.CylinderGeometry(0.25, 0.32, 7.5, 6);
      const lanGeo = new THREE.BoxGeometry(0.95, 1.1, 0.95);
      for (let i = 0; i < count; i++) {
        const s = this.sampleAt((i + 0.15) / count);
        const side = i % 2 === 0 ? 1 : -1;
        const dist = this.roadWidth * 0.5 + 3.2;
        const g = new THREE.Group();
        g.position.set(s.x + s.rx * side * dist, 0, s.z + s.rz * side * dist);
        const p = new THREE.Mesh(postGeo, postMat);
        p.position.y = 3.75;
        const l = new THREE.Mesh(lanGeo, glowMat);
        l.position.y = 7.8;
        g.add(p, l);
        this.group.add(g);
      }
    }
  }

  _buildItemBoxes() {
    let boxId = 0;
    const cols = this.perfTier === 'potato' ? [-5.5, 5.5] : [-7.2, 0, 7.2];
    (this.trackDef.itemBoxT || []).forEach((t) => {
      const s = this.sampleAt(t);
      for (const lat of cols) {
        const bx = s.x + s.rx * lat;
        const bz = s.z + s.rz * lat;
        const mesh = createItemBoxMesh(this.perfTier);
        mesh.position.set(bx, 1.35, bz);
        this.group.add(mesh);
        this.itemBoxes.push({
          id: `box_${boxId++}`,
          x: bx,
          z: bz,
          mesh,
          respawnAt: 0,
        });
      }
    });
  }

  triggerBoxBreakFx(x, y, z, colorHex = 0x38bdf8) {
    if (this.perfTier === 'potato') return;
    if (!_burstShardGeo) _burstShardGeo = new THREE.BoxGeometry(0.42, 0.42, 0.42);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.92 });
    const ring = createShockwaveRingMesh();
    ring.material = ring.material.clone();
    ring.material.color.setHex(colorHex);
    ring.position.set(x, 0.22, z);
    ring.scale.setScalar(0.8);
    this.group.add(ring);

    const shards = [];
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 6 + Math.random() * 6;
      const sh = new THREE.Mesh(_burstShardGeo, mat);
      sh.position.set(x, y || 1.35, z);
      this.group.add(sh);
      shards.push({
        mesh: sh,
        vx: Math.cos(ang) * spd,
        vy: 5.5 + Math.random() * 4.5,
        vz: Math.sin(ang) * spd,
      });
    }
    this.boxBursts.push({ shards, ring, mat, life: 0.55, maxLife: 0.55 });
  }

  _buildTracksideAmbushers() {
    // ONLY spawn trackside animatronic ambushers for bots actually enabled in activeRaceEntities!
    // If the Host turned ALL animatronic bots OFF, 0 ambushers spawn!
    if (!this.activeRaceEntities || this.activeRaceEntities.length === 0) return;
    const bossIds = this.activeRaceEntities;
    const platMat = makeMat('standard', { color: 0x20181a, metalness: 0.65, roughness: 0.35 }, this.perfTier);
    const warnMat = new THREE.MeshBasicMaterial({ color: 0xc42a2a });
    const pedGeo = new THREE.BoxGeometry(4.4, 3.6, 4.4);
    const trimGeo = new THREE.BoxGeometry(4.6, 0.25, 4.6);

    const maxAmbushers = Math.min((this.trackDef.ambushT || []).length, Math.max(1, bossIds.length));
    for (let idx = 0; idx < maxAmbushers; idx++) {
      const t = this.trackDef.ambushT[idx];
      const s = this.sampleAt(t);
      const side = idx % 2 === 0 ? 1 : -1;
      const dist = this.roadWidth * 0.5 + 5.6;
      const px = s.x + s.rx * side * dist;
      const pz = s.z + s.rz * side * dist;

      const tower = new THREE.Group();
      tower.position.set(px, 0, pz);
      tower.lookAt(s.x, 0, s.z);

      const pedestal = new THREE.Mesh(pedGeo, platMat);
      pedestal.position.y = 1.8;
      tower.add(pedestal);

      const trim = new THREE.Mesh(trimGeo, warnMat);
      trim.position.y = 3.65;
      tower.add(trim);

      const entityId = bossIds[idx % bossIds.length];
      let rig = null;
      try {
        rig = buildCalvanicoEntity(entityId, this.TEX, false);
        rig.position.y = 3.7;
        rig.scale.setScalar(entityId === 'ziobenni' ? 1.15 : 1.55);
        tower.add(rig);
      } catch {}

      this.group.add(tower);
      this.ambushers.push({
        entityId,
        t,
        x: px,
        y: 6.2,
        z: pz,
        roadX: s.x,
        roadZ: s.z,
        rx: s.rx,
        rz: s.rz,
        rig,
        nextThrowAt: 9500 + idx * 3500,
      });
    }
  }

  updateAnimated(now, dt) {
    for (const box of this.itemBoxes) {
      const active = now >= box.respawnAt;
      box.mesh.visible = active;
      if (active) {
        box.mesh.rotation.y += dt * 1.9;
        // Smooth pop-in scale when box respawns!
        const sinceRespawn = now - box.respawnAt;
        const popScale = sinceRespawn < 320 && box.respawnAt > 0 ? Math.min(1, sinceRespawn / 320) : 1;
        box.mesh.scale.setScalar(popScale);
        if (this.perfTier !== 'potato') {
          box.mesh.position.y = 1.35 + Math.sin(now * 0.004 + box.z) * 0.2;
        }
      }
    }
    // Update 3D Item Box shatter bursts
    for (let i = this.boxBursts.length - 1; i >= 0; i--) {
      const b = this.boxBursts[i];
      b.life -= dt;
      if (b.life <= 0) {
        for (const sh of b.shards) this.group.remove(sh.mesh);
        this.group.remove(b.ring);
        b.mat.dispose?.();
        b.ring.material.dispose?.();
        this.boxBursts.splice(i, 1);
        continue;
      }
      const f = b.life / b.maxLife;
      b.mat.opacity = f;
      b.ring.scale.setScalar(0.8 + (1 - f) * 4.2);
      b.ring.material.opacity = f * 0.85;
      for (const sh of b.shards) {
        sh.vy -= 18 * dt;
        sh.mesh.position.x += sh.vx * dt;
        sh.mesh.position.y = Math.max(0.2, sh.mesh.position.y + sh.vy * dt);
        sh.mesh.position.z += sh.vz * dt;
        sh.mesh.rotation.x += dt * 8;
        sh.mesh.rotation.y += dt * 6;
        sh.mesh.scale.setScalar(Math.max(0.1, f));
      }
    }
    if (this.perfTier !== 'potato') {
      for (const amb of this.ambushers) {
        if (amb.rig?.userData?.armR?.shoulder) {
          amb.rig.userData.armR.shoulder.rotation.x = -1.35 + Math.sin(now * 0.007 + amb.t * 10) * 0.4;
        }
      }
      // Pulse glowing chasm fissures & rotate floating Air Nitro Rings
      for (const ch of this.chasms) {
        if (ch.coreMat) ch.coreMat.opacity = 0.38 + Math.sin(now * 0.005 + ch.x) * 0.18;
      }
      for (const ring of this.airRings) {
        if (ring.mesh) ring.mesh.rotation.z += dt * 1.6;
      }
      // Fly scenic overhead airplanes & blink wingtip nav strobes
      const tSec = now * 0.001;
      for (const ap of this.airplanes) {
        const ang = tSec * ap.speed + ap.phase;
        const x = ap.cx + Math.cos(ang) * ap.orbitRx;
        const z = ap.cz + Math.sin(ang) * ap.orbitRz;
        const vx = -Math.sin(ang) * ap.orbitRx * ap.speed;
        const vz = Math.cos(ang) * ap.orbitRz * ap.speed;
        ap.mesh.position.set(x, ap.altitude + Math.sin(tSec * 0.55 + ap.phase) * 2.5, z);
        ap.mesh.rotation.y = Math.atan2(-vx, -vz);
        ap.mesh.rotation.z = ap.speed > 0 ? 0.14 : -0.14;
        const blink = Math.floor(now / 520) % 2 === 0;
        if (ap.navL) ap.navL.visible = blink;
        if (ap.navR) ap.navR.visible = !blink;
      }
      // Subtle cheering wave for stadium spectators (throttled ~15Hz for zero CPU cost)
      if (this.crowdInst && this.crowdEntries.length > 0 && (!this._lastCrowdAt || now - this._lastCrowdAt > 66)) {
        this._lastCrowdAt = now;
        const dObj = this._animDummy;
        for (let i = 0; i < this.crowdEntries.length; i++) {
          const ce = this.crowdEntries[i];
          const bounce = Math.abs(Math.sin(tSec * 4.2 + ce.phase)) * 0.22;
          dObj.position.set(ce.x, ce.y + bounce, ce.z);
          dObj.rotation.set(0, 0, 0);
          dObj.scale.set(1, 1, 1);
          dObj.updateMatrix();
          this.crowdInst.setMatrixAt(i, dObj.matrix);
        }
        this.crowdInst.instanceMatrix.needsUpdate = true;
      }
    }
    // Slide moving barriers deterministically (identical across Host & Clients!)
    for (const mb of this.movingBarriers) {
      mb.lat = Math.sin(now * 0.001 * mb.speed + mb.phase) * mb.maxLat;
      mb.x = mb.baseX + mb.rx * mb.lat;
      mb.z = mb.baseZ + mb.rz * mb.lat;
      if (mb.mesh) {
        mb.mesh.position.x = mb.x;
        mb.mesh.position.z = mb.z;
      }
    }
  }
}
