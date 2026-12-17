import * as THREE from 'three';
import {
  VANTA_PAINTS,
  VANTA_WHEELS,
  VANTA_INTERIORS,
  VANTA_AERO_KITS,
  VANTA_POWER_TIERS,
  sanitizeCarConfig,
} from './config.js';
import { buildCalvanicoEntity } from './models.js';

// =========================================================
// PROCEDURAL PBR ASPHALT & CURB TEXTURES FOR RACING
// =========================================================
let cachedAsphaltTex = null;
let cachedCurbTex = null;
let cachedManholeTex = null;

function createAsphaltTexture() {
  if (cachedAsphaltTex) return cachedAsphaltTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Deep obsidian wet-asphalt base
  ctx.fillStyle = '#121317';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle aggregate grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 14 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v},${v},${v + 3})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle racing line rubber wear
  const wearL = ctx.createLinearGradient(95, 0, 175, 0);
  wearL.addColorStop(0, 'rgba(0,0,0,0)');
  wearL.addColorStop(0.5, 'rgba(0,0,0,0.34)');
  wearL.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = wearL;
  ctx.fillRect(95, 0, 80, 512);

  const wearR = ctx.createLinearGradient(335, 0, 415, 0);
  wearR.addColorStop(0, 'rgba(0,0,0,0)');
  wearR.addColorStop(0.5, 'rgba(0,0,0,0.34)');
  wearR.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = wearR;
  ctx.fillRect(335, 0, 80, 512);

  // Crisp edge lines (VANTA Bone off-white)
  ctx.fillStyle = 'rgba(240,236,233,0.78)';
  ctx.fillRect(14, 0, 9, 512);
  ctx.fillRect(489, 0, 9, 512);

  // Center dashed line (crimson accent)
  ctx.fillStyle = 'rgba(196,42,42,0.85)';
  ctx.fillRect(251, 36, 10, 180);
  ctx.fillRect(251, 296, 10, 180);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedAsphaltTex = tex;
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
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d3138';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#525864';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#181a1f';
  ctx.lineWidth = 5;
  for (let r = 34; r <= 96; r += 26) {
    ctx.beginPath();
    ctx.arc(128, 128, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 28, 128 + Math.sin(a) * 28);
    ctx.lineTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108);
    ctx.stroke();
  }

  ctx.fillStyle = '#9ca3af';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('CALVANICO', 128, 124);
  ctx.fillStyle = '#c42a2a';
  ctx.font = 'bold 16px monospace';
  ctx.fillText('GHISA 85KG', 128, 146);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedManholeTex = tex;
  return tex;
}

function createNameplateSprite(text, colorHex = '#f8fafc') {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 72;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 320, 72);
  ctx.fillStyle = 'rgba(10, 8, 10, 0.82)';
  ctx.beginPath();
  ctx.roundRect(14, 12, 292, 48, 8);
  ctx.fill();
  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 24px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(text || '').slice(0, 18), 160, 37);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(3.2, 0.72, 1);
  return sp;
}

// =========================================================
// AAA 3D PBR VANTA R SPORTS COUPE BUILDER
// =========================================================
function buildVantaWheelAssembly(wheelSpec, isFront, sideSign) {
  // Pivot for steering (front) + housing for static caliper + child spinGroup for rotating tire & spokes
  const pivot = new THREE.Group();
  const radius = 0.42;
  const width = isFront ? 0.3 : 0.34;

  // Rotating group (tire + barrel + spokes + center lock)
  const spinGroup = new THREE.Group();
  pivot.add(spinGroup);

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x101114,
    roughness: 0.78,
    metalness: 0.08,
  });
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  spinGroup.add(tire);

  // Forged rim barrel
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: wheelSpec.rimColor,
    metalness: 0.88,
    roughness: 0.22,
    clearcoat: 0.65,
  });
  const rimOuter = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.69, 0.036, 10, 24), rimMat);
  rimOuter.rotation.y = Math.PI / 2;
  rimOuter.position.x = sideSign * (width * 0.47);
  spinGroup.add(rimOuter);

  const discMat = new THREE.MeshStandardMaterial({
    color: 0x26282e,
    metalness: 0.75,
    roughness: 0.36,
  });
  const brakeDisc = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, 0.05, 18), discMat);
  brakeDisc.rotation.z = Math.PI / 2;
  brakeDisc.position.x = sideSign * (width * 0.28);
  spinGroup.add(brakeDisc);

  // Spokes matching Aero Spoke / Track Mesh / Turbine
  const spokeCount = wheelSpec.spokes || 5;
  for (let i = 0; i < spokeCount; i++) {
    const a = (i / spokeCount) * Math.PI * 2;
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, radius * 1.24, wheelSpec.id === 'turbine' ? 0.068 : 0.042),
      rimMat
    );
    spoke.position.x = sideSign * (width * 0.46);
    spoke.rotation.x = a;
    if (wheelSpec.id === 'turbine') spoke.rotation.z = sideSign * 0.14;
    spinGroup.add(spoke);
  }

  // Center lock cap
  const capMat = new THREE.MeshPhysicalMaterial({
    color: wheelSpec.centerColor,
    metalness: 0.85,
    roughness: 0.18,
  });
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 14), capMat);
  cap.rotation.z = Math.PI / 2;
  cap.position.x = sideSign * (width * 0.48);
  spinGroup.add(cap);

  // STATIC Crimson Brake Caliper (NEVER rotates!)
  const caliperMat = new THREE.MeshPhysicalMaterial({
    color: 0xc42a2a,
    emissive: 0x550808,
    emissiveIntensity: 0.35,
    metalness: 0.45,
    roughness: 0.25,
    clearcoat: 0.85,
  });
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.22, 0.14), caliperMat);
  caliper.position.set(sideSign * (width * 0.35), 0.04, isFront ? -0.17 : 0.17);
  pivot.add(caliper);

  pivot.userData = { spinGroup, isFront };
  return pivot;
}

export function createVantaCarMesh(carConfig, opts = {}) {
  const cfg = sanitizeCarConfig(carConfig);
  const paintSpec = VANTA_PAINTS.find((p) => p.id === cfg.paint) || VANTA_PAINTS[0];
  const wheelSpec = VANTA_WHEELS.find((w) => w.id === cfg.wheel) || VANTA_WHEELS[0];
  const intSpec = VANTA_INTERIORS.find((m) => m.id === cfg.interior) || VANTA_INTERIORS[0];
  const aeroSpec = VANTA_AERO_KITS.find((a) => a.id === cfg.aero) || VANTA_AERO_KITS[1];
  const powerSpec = VANTA_POWER_TIERS.find((p) => p.id === cfg.power) || VANTA_POWER_TIERS[0];

  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);

  // Studio Clearcoat Paint Material (VANTA R signature finish)
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: paintSpec.hex,
    metalness: paintSpec.metalness,
    roughness: paintSpec.roughness,
    clearcoat: 1.0,
    clearcoatRoughness: 0.07,
    reflectivity: 1.0,
  });

  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: 0x16171b,
    metalness: 0.55,
    roughness: 0.32,
    clearcoat: 0.7,
    clearcoatRoughness: 0.18,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d1118,
    metalness: 0.2,
    roughness: 0.08,
    transmission: 0.35,
    transparent: true,
    opacity: 0.84,
    clearcoat: 1.0,
  });

  const seatMat = new THREE.MeshStandardMaterial({
    color: intSpec.cabinHex,
    roughness: 0.65,
    metalness: 0.1,
  });
  const stitchMat = new THREE.MeshStandardMaterial({
    color: intSpec.stitchHex,
    emissive: intSpec.stitchHex,
    emissiveIntensity: 0.25,
    roughness: 0.45,
  });

  // Lower flat floorpan + aero splitter
  const floorpan = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.16, 4.78), carbonMat);
  floorpan.position.set(0, 0.28, 0);
  chassis.add(floorpan);

  const frontSplitter = new THREE.Mesh(
    new THREE.BoxGeometry(2.18, 0.07, aeroSpec.wingStyle === 'time_attack' ? 0.58 : 0.36),
    carbonMat
  );
  frontSplitter.position.set(0, 0.21, -2.38);
  chassis.add(frontSplitter);

  // Sculpted main coupe body (nose points along -Z so forward matches Three.js camera!)
  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.52, 4.55), paintMat);
  mainBody.position.set(0, 0.56, 0.02);
  chassis.add(mainBody);

  // Sloped front hood wedge
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.24, 1.65), paintMat);
  hood.position.set(0, 0.78, -1.42);
  hood.rotation.x = 0.16;
  chassis.add(hood);

  // Front aggressive bumper nose
  const nose = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.38, 0.55), paintMat);
  nose.position.set(0, 0.48, -2.18);
  nose.rotation.x = 0.24;
  chassis.add(nose);

  // Wide flared fenders (front & rear muscular haunches)
  for (const sx of [-1, 1]) {
    const frontFender = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 1.38), paintMat);
    frontFender.position.set(sx * 0.98, 0.62, -1.35);
    chassis.add(frontFender);

    const rearHaunch = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.54, 1.68), paintMat);
    rearHaunch.position.set(sx * 1.0, 0.68, 1.32);
    chassis.add(rearHaunch);

    // Side carbon intake blade
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 1.32), carbonMat);
    intake.position.set(sx * 0.99, 0.52, 0.08);
    chassis.add(intake);

    // Side skirt
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 2.35), carbonMat);
    skirt.position.set(sx * 1.04, 0.24, 0.02);
    chassis.add(skirt);

    // Side mirrors
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.16), paintMat);
    mirror.position.set(sx * 1.06, 0.98, -0.58);
    chassis.add(mirror);
  }

  // Fastback Cabin & Windshield
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.14, 1.55), paintMat);
  roof.position.set(0, 1.24, 0.12);
  chassis.add(roof);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 1.08), glassMat);
  windshield.position.set(0, 1.04, -0.82);
  windshield.rotation.x = -0.56;
  chassis.add(windshield);

  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 1.36), glassMat);
  rearGlass.position.set(0, 1.04, 1.32);
  rearGlass.rotation.x = 0.38;
  chassis.add(rearGlass);

  // Side glass pillars
  const cabinCore = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.42, 1.68), glassMat);
  cabinCore.position.set(0, 1.02, 0.15);
  chassis.add(cabinCore);

  // Visible Interior Racing Buckets (matching chosen interior config!)
  for (const sx of [-0.36, 0.36]) {
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.14), seatMat);
    seatBack.position.set(sx, 0.94, 0.42);
    seatBack.rotation.x = 0.18;
    chassis.add(seatBack);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.15), stitchMat);
    stripe.position.set(sx, 0.95, 0.41);
    stripe.rotation.x = 0.18;
    chassis.add(stripe);
  }

  // Rear Diffuser + Twin Titanium Exhausts
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.28, 0.38), carbonMat);
  diffuser.position.set(0, 0.32, 2.26);
  chassis.add(diffuser);

  const exhaustFlames = [];
  const flameMat = new THREE.MeshBasicMaterial({
    color: powerSpec.flameHex || 0x38bdf8,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (const sx of [-0.46, 0.46]) {
    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.095, 0.28, 12),
      new THREE.MeshStandardMaterial({ color: 0x787f8a, metalness: 0.92, roughness: 0.18 })
    );
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(sx, 0.31, 2.38);
    chassis.add(pipe);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.95, 10), flameMat);
    flame.rotation.x = Math.PI / 2;
    flame.position.set(sx, 0.31, 2.92);
    flame.visible = false;
    chassis.add(flame);
    exhaustFlames.push(flame);
  }

  // Selectable Aero Rear Wing (Street Ducktail / GT Carbon Wing / Time Attack Aero)
  if (aeroSpec.wingStyle === 'ducktail') {
    const duck = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.12, 0.24), paintMat);
    duck.position.set(0, 0.94, 2.18);
    duck.rotation.x = -0.32;
    chassis.add(duck);
  } else {
    const isTA = aeroSpec.wingStyle === 'time_attack';
    const wingW = isTA ? 2.28 : 2.02;
    const wingH = isTA ? 1.46 : 1.32;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.065, isTA ? 0.42 : 0.32), carbonMat);
    blade.position.set(0, wingH, 2.18);
    blade.rotation.x = -0.1;
    chassis.add(blade);
    if (isTA) {
      const upperFlap = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.05, 0.2), carbonMat);
      upperFlap.position.set(0, wingH + 0.11, 2.32);
      upperFlap.rotation.x = -0.24;
      chassis.add(upperFlap);
      // Front canards
      for (const sx of [-1, 1]) {
        const canard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.38), carbonMat);
        canard.position.set(sx * 1.12, 0.36, -2.08);
        canard.rotation.z = sx * 0.28;
        chassis.add(canard);
      }
    }
    // Swan-neck uprights + endplates
    for (const sx of [-0.52, 0.52]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, wingH - 0.82, 0.22), carbonMat);
      strut.position.set(sx, (wingH + 0.84) * 0.5, 2.1);
      chassis.add(strut);
    }
    for (const sx of [-1, 1]) {
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.045, isTA ? 0.34 : 0.24, isTA ? 0.52 : 0.4), carbonMat);
      endplate.position.set(sx * (wingW * 0.5), wingH, 2.2);
      chassis.add(endplate);
    }
  }

  // Sharp LED Headlights + Full-Width Crimson VANTA Taillight Bar
  const headMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  for (const sx of [-0.74, 0.74]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.12), headMat);
    hl.position.set(sx, 0.62, -2.28);
    hl.rotation.y = sx * 0.22;
    chassis.add(hl);
  }
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xff2222,
    emissive: 0xe11d28,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.085, 0.08), tailMat);
  tailBar.position.set(0, 0.72, 2.31);
  chassis.add(tailBar);

  // 4 Articulated Wheels (Rear & Front with static red calipers!)
  const wheelCoords = [
    { x: -1.02, y: 0.42, z: -1.42, isFront: true, side: -1 },
    { x: 1.02, y: 0.42, z: -1.42, isFront: true, side: 1 },
    { x: -1.04, y: 0.42, z: 1.38, isFront: false, side: -1 },
    { x: 1.04, y: 0.42, z: 1.38, isFront: false, side: 1 },
  ];
  const wheels = [];
  for (const wc of wheelCoords) {
    const w = buildVantaWheelAssembly(wheelSpec, wc.isFront, wc.side);
    w.position.set(wc.x, wc.y, wc.z);
    root.add(w);
    wheels.push(w);
  }

  // Ground contact shadow plane
  const shadowGeo = new THREE.PlaneGeometry(2.95, 5.55);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = 0.03;
  root.add(shadow);

  // EMP Shield Dome (hidden until item active)
  const shieldMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.28,
    wireframe: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const shieldMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(2.75, 1), shieldMat);
  shieldMesh.position.y = 0.95;
  shieldMesh.visible = false;
  root.add(shieldMesh);

  // Drift Spark Glows behind rear tires
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const driftSparks = [];
  for (const sx of [-1.04, 1.04]) {
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.25, 6), sparkMat);
    sp.rotation.x = Math.PI / 2;
    sp.position.set(sx, 0.22, 2.08);
    sp.visible = false;
    root.add(sp);
    driftSparks.push(sp);
  }

  // Optional Animatronic Driver peeking out of sunroof/roof-cockpit so players instantly recognize each professor!
  if (opts.animatronicId && opts.TEX) {
    try {
      const anim = buildCalvanicoEntity(opts.animatronicId, opts.TEX, false);
      const isGiant = opts.animatronicId === 'ziobenni';
      const sc = isGiant ? 0.42 : 0.62;
      anim.scale.setScalar(sc);
      anim.position.set(0, 0.52, 0.22);
      anim.rotation.y = Math.PI; // face forward (-Z)
      chassis.add(anim);
    } catch {}
  }

  // Optional floating nameplate
  if (opts.label) {
    const plate = createNameplateSprite(opts.label, opts.labelColor || '#f8fafc');
    plate.position.set(0, opts.scale && opts.scale > 1.2 ? 3.2 : 2.55, 0);
    root.add(plate);
  }

  if (opts.scale && opts.scale !== 1) {
    root.scale.setScalar(opts.scale);
  }

  root.userData = {
    chassis,
    wheels,
    exhaustFlames,
    flameMat,
    tailMat,
    shieldMesh,
    driftSparks,
    sparkMat,
    carConfig: cfg,
  };
  return root;
}

// =========================================================
// 3D RACING HAZARD & ITEM MESHES
// =========================================================
export function createManholeProjectileMesh() {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.92, 0.96, 0.2, 22),
    new THREE.MeshStandardMaterial({
      map: createManholeTexture(),
      color: 0x9ca3af,
      metalness: 0.78,
      roughness: 0.38,
    })
  );
  g.add(disc);

  // Crimson danger aura rim so drivers can spot flying manholes instantly at 300 km/h!
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.04, 0.065, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.9 })
  );
  ring.rotation.x = Math.PI / 2;
  g.add(ring);

  return g;
}

export function createRpgProjectileMesh() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.2, 1.65, 10),
    new THREE.MeshStandardMaterial({ color: 0x3f4a3c, metalness: 0.55, roughness: 0.35 })
  );
  body.rotation.x = Math.PI / 2;
  g.add(body);

  const warhead = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 0.65, 10),
    new THREE.MeshStandardMaterial({ color: 0xc42a2a, emissive: 0x991b1b, emissiveIntensity: 0.65 })
  );
  warhead.rotation.x = -Math.PI / 2;
  warhead.position.z = -1.05;
  g.add(warhead);

  const plume = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 1.35, 8),
    new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending })
  );
  plume.rotation.x = Math.PI / 2;
  plume.position.z = 1.35;
  g.add(plume);
  return g;
}

export function createTrapHazardMesh() {
  const g = new THREE.Group();
  // Fire extinguisher + overturned chair obstacle
  const tank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 1.15, 12),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.5, roughness: 0.25 })
  );
  tank.position.set(-0.35, 0.58, 0);
  g.add(tank);

  const chair = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.12, 0.9),
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45 })
  );
  chair.position.set(0.35, 0.55, 0.1);
  chair.rotation.set(0.45, 0.3, -0.5);
  g.add(chair);

  const warnRing = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.38, 24),
    new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
  );
  warnRing.rotation.x = -Math.PI / 2;
  warnRing.position.y = 0.06;
  g.add(warnRing);

  return g;
}

function createItemBoxMesh() {
  const g = new THREE.Group();
  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 1.45, 1.45),
    new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.65,
      roughness: 0.12,
      metalness: 0.2,
      transparent: true,
      opacity: 0.78,
      clearcoat: 1.0,
    })
  );
  g.add(cube);

  const wire = new THREE.Mesh(
    new THREE.BoxGeometry(1.56, 1.56, 1.56),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, wireframe: true })
  );
  g.add(wire);

  const qSprite = createNameplateSprite('?', '#facc15');
  qSprite.scale.set(1.6, 1.6, 1);
  g.add(qSprite);

  return g;
}

// =========================================================
// 3D CLOSED-LOOP CIRCUIT & TRACKSIDE ANIMATRONIC WORLD
// =========================================================
export class CalvanicoRacingWorld {
  constructor(trackDef, TEX) {
    this.trackDef = trackDef;
    this.TEX = TEX;
    this.group = new THREE.Group();
    this.roadWidth = trackDef.roadWidth || 16.5;

    const pts = trackDef.waypoints.map(([x, z]) => new THREE.Vector3(x, 0, z));
    this.curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.45);
    this.totalLength = this.curve.getLength();

    // Pre-sample 400 spline points for ultra-fast O(1)/O(N) lookup & minimap drawing
    this.sampleCount = 400;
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

    this.boostPads = [];
    this.itemBoxes = [];
    this.ambushers = [];
    this.startLights = [];

    this._buildEnvironment();
    this._buildRoadRibbon();
    this._buildStartGantry();
    this._buildBoostPads();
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
      // Search window around hint first
      for (let offset = -24; offset <= 24; offset++) {
        const idx = ((hintIdx + offset) % this.sampleCount + this.sampleCount) % this.sampleCount;
        const s = this.samples[idx];
        const dx = x - s.x;
        const dz = z - s.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestIdx = idx;
        }
      }
      if (bestD2 < 26 * 26) {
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

  _buildEnvironment() {
    // Rich dark nocturnal ground expanse (no void!)
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1400, 1400),
      new THREE.MeshStandardMaterial({
        color: 0x0c0e13,
        roughness: 0.92,
        metalness: 0.08,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.14;
    this.group.add(ground);

    // Subtle midnight racing lighting rig (key + rim + hemisphere)
    const hemi = new THREE.HemisphereLight(0x8fa8d8, 0x1a1215, 0.95);
    this.group.add(hemi);

    const moonDir = new THREE.DirectionalLight(0xe2ecff, 1.55);
    moonDir.position.set(110, 145, -80);
    this.group.add(moonDir);

    const rimDir = new THREE.DirectionalLight(this.trackDef.accentHex || 0xc42a2a, 0.72);
    rimDir.position.set(-120, 70, 130);
    this.group.add(rimDir);

    // Calvanico Campus & Mountain Silhouette Perimeter (adds grand scale!)
    const bldgMat = new THREE.MeshStandardMaterial({ color: 0x151821, roughness: 0.78, metalness: 0.22 });
    const winMat = new THREE.MeshBasicMaterial({ color: this.trackDef.accentHex || 0xc42a2a });
    const coolWinMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    for (let i = 0; i < 42; i++) {
      const ang = (i / 42) * Math.PI * 2;
      const rad = 245 + (i % 4) * 32;
      const bx = 65 + Math.cos(ang) * rad;
      const bz = 10 + Math.sin(ang) * rad;
      const bw = 18 + (i % 5) * 8;
      const bh = 22 + (i % 6) * 14;
      const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bw), bldgMat);
      b.position.set(bx, bh * 0.5 - 0.14, bz);
      this.group.add(b);

      // Glowing rooftop accent bar
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(bw * 0.85, 0.65, bw * 0.85),
        i % 3 === 0 ? winMat : coolWinMat
      );
      bar.position.set(bx, bh - 1.2, bz);
      this.group.add(bar);
    }

    // Trackside neon floodlight arches along the circuit
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x262932, metalness: 0.8, roughness: 0.3 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const accentMat = new THREE.MeshBasicMaterial({ color: this.trackDef.accentHex || 0xc42a2a });

    for (let i = 0; i < this.sampleCount; i += 20) {
      const s = this.samples[i];
      const hw = this.roadWidth * 0.5 + 2.4;
      const arch = new THREE.Group();
      arch.position.set(s.x, 0, s.z);
      arch.rotation.y = s.yaw;

      for (const sx of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.6, 0.45), poleMat);
        post.position.set(sx * hw, 3.8, 0);
        arch.add(post);

        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 6.2, 0.18), accentMat);
        strip.position.set(sx * (hw - 0.25), 3.6, 0);
        arch.add(strip);
      }
      if (i % 40 === 0) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 0.5, 0.48, 0.55), poleMat);
        beam.position.set(0, 7.5, 0);
        arch.add(beam);
        const led = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.75, 0.18, 0.22), lampMat);
        led.position.set(0, 7.22, 0);
        arch.add(led);
      }
      this.group.add(arch);
    }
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

      // Asphalt ribbon
      roadPos.push(s.x - s.rx * hw, 0.02, s.z - s.rz * hw);
      roadPos.push(s.x + s.rx * hw, 0.02, s.z + s.rz * hw);
      roadUV.push(0, vCoord, 1, vCoord);

      // Left & Right FIA Curbs
      curbPosL.push(s.x - s.rx * (hw + curbW), 0.05, s.z - s.rz * (hw + curbW));
      curbPosL.push(s.x - s.rx * hw, 0.05, s.z - s.rz * hw);
      curbUVL.push(0, vCoord * 2.2, 1, vCoord * 2.2);

      curbPosR.push(s.x + s.rx * hw, 0.05, s.z + s.rz * hw);
      curbPosR.push(s.x + s.rx * (hw + curbW), 0.05, s.z + s.rz * (hw + curbW));
      curbUVR.push(0, vCoord * 2.2, 1, vCoord * 2.2);

      // Guardrail ribbons
      railPosL.push(s.x - s.rx * wallOffset, 0.0, s.z - s.rz * wallOffset);
      railPosL.push(s.x - s.rx * wallOffset, 1.15, s.z - s.rz * wallOffset);

      railPosR.push(s.x + s.rx * wallOffset, 0.0, s.z + s.rz * wallOffset);
      railPosR.push(s.x + s.rx * wallOffset, 1.15, s.z + s.rz * wallOffset);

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
    const roadMesh = new THREE.Mesh(
      roadGeo,
      new THREE.MeshStandardMaterial({
        map: createAsphaltTexture(),
        roughness: 0.42,
        metalness: 0.18,
      })
    );
    this.group.add(roadMesh);

    const curbMat = new THREE.MeshStandardMaterial({
      map: createCurbTexture(),
      roughness: 0.55,
      metalness: 0.1,
    });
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

    const railMat = new THREE.MeshStandardMaterial({
      color: 0x1e2028,
      metalness: 0.72,
      roughness: 0.34,
      side: THREE.DoubleSide,
    });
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

  _buildStartGantry() {
    const s = this.sampleAt(0);
    const g = new THREE.Group();
    g.position.set(s.x, 0, s.z);
    g.rotation.y = s.yaw;

    const hw = this.roadWidth * 0.5 + 1.8;
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1a1c22, metalness: 0.85, roughness: 0.25 });

    // Checkered start line strip on asphalt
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

    // Gantry pillars & VANTA R banner
    for (const sx of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 9.2, 0.9), frameMat);
      pillar.position.set(sx * hw, 4.6, 0);
      g.add(pillar);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 1.2, 1.9, 1.05), frameMat);
    header.position.set(0, 8.6, 0);
    g.add(header);

    const banner = createNameplateSprite('VANTA R · CALVANICO GP', '#c42a2a');
    banner.scale.set(11, 2.1, 1);
    banner.position.set(0, 8.65, 0.65);
    g.add(banner);

    // 3 Start Countdown Lights
    this.startLights = [];
    for (let i = -1; i <= 1; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x2a1212 });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 14), mat);
      bulb.position.set(i * 1.9, 7.1, 0.55);
      g.add(bulb);
      this.startLights.push(mat);
    }

    this.group.add(g);
  }

  setStartLightsState(stage) {
    // stage: 0 = dark, 1 = 1 red, 2 = 2 red, 3 = 3 red, 4 = ALL GREEN!
    this.startLights.forEach((mat, idx) => {
      if (stage >= 4) mat.color.setHex(0x22c55e);
      else if (stage > idx) mat.color.setHex(0xef4444);
      else mat.color.setHex(0x261414);
    });
  }

  _buildBoostPads() {
    const padMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.78,
    });
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.9,
    });

    (this.trackDef.boostT || []).forEach((t, idx) => {
      const s = this.sampleAt(t);
      const lat = idx % 2 === 0 ? -3.0 : 3.0;
      const px = s.x + s.rx * lat;
      const pz = s.z + s.rz * lat;

      const pad = new THREE.Group();
      pad.position.set(px, 0.07, pz);
      pad.rotation.y = s.yaw;

      const base = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 7.4), padMat);
      base.rotation.x = -Math.PI / 2;
      pad.add(base);

      for (let c = -1; c <= 1; c++) {
        const chev = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.7), innerMat);
        chev.rotation.x = -Math.PI / 2;
        chev.position.set(0, 0.02, c * 2.1);
        pad.add(chev);
      }

      this.group.add(pad);
      this.boostPads.push({ x: px, z: pz, radius: 3.4, mesh: pad });
    });
  }

  _buildItemBoxes() {
    let boxId = 0;
    (this.trackDef.itemBoxT || []).forEach((t) => {
      const s = this.sampleAt(t);
      // 3 Mario Kart item cubes across the track width
      for (const lat of [-4.6, 0, 4.6]) {
        const bx = s.x + s.rx * lat;
        const bz = s.z + s.rz * lat;
        const mesh = createItemBoxMesh();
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

  _buildTracksideAmbushers() {
    const bossIds = ['ziobenni', 'votozero', 'gaudieri', 'diva'];
    const platMat = new THREE.MeshStandardMaterial({ color: 0x20181a, metalness: 0.7, roughness: 0.35 });
    const warnMat = new THREE.MeshBasicMaterial({ color: 0xc42a2a });

    (this.trackDef.ambushT || []).forEach((t, idx) => {
      const s = this.sampleAt(t);
      const side = idx % 2 === 0 ? 1 : -1;
      const dist = this.roadWidth * 0.5 + 5.2;
      const px = s.x + s.rx * side * dist;
      const pz = s.z + s.rz * side * dist;

      const tower = new THREE.Group();
      tower.position.set(px, 0, pz);
      tower.lookAt(s.x, 0, s.z);

      const pedestal = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.6, 4.4), platMat);
      pedestal.position.y = 1.8;
      tower.add(pedestal);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.25, 4.6), warnMat);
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
        nextThrowAt: 4000 + idx * 1700,
      });
    });
  }

  updateAnimated(now, dt) {
    // Rotate & bob item boxes
    for (const box of this.itemBoxes) {
      const active = now >= box.respawnAt;
      box.mesh.visible = active;
      if (active) {
        box.mesh.rotation.y += dt * 1.9;
        box.mesh.rotation.x = Math.sin(now * 0.002 + box.x) * 0.22;
        box.mesh.position.y = 1.35 + Math.sin(now * 0.004 + box.z) * 0.22;
      }
    }
    // Animate trackside ambush animatronics waving/throwing!
    for (const amb of this.ambushers) {
      if (amb.rig?.userData?.armR?.shoulder) {
        amb.rig.userData.armR.shoulder.rotation.x = -1.35 + Math.sin(now * 0.008 + amb.t * 10) * 0.45;
      }
      if (amb.rig?.userData?.armL?.shoulder) {
        amb.rig.userData.armL.shoulder.rotation.x = -0.8 + Math.cos(now * 0.007 + amb.t * 10) * 0.35;
      }
    }
  }
}
