import * as THREE from 'three';
import { visualGeometry, barrelCollar } from './visual_meshes.js';
import { bakeJoints } from './perf.js';
import { COSMETIC_COLORS, COSMETIC_JACKETS, COSMETIC_PANTS, COSMETIC_SHOES, ENTITIES, SKINS, TILE_SIZE, WEAPON_LIVERIES, isVentNorthSouth } from './config.js';

export function makeTextSprite(text, color = '#ffffff') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(8, 8, 14, 0.82)';
  ctx.fillRect(35, 22, 442, 84);
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.strokeRect(35, 22, 442, 84);
  ctx.font = 'bold 36px Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, 256, 64, 410);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sp.scale.set(2.05, 0.51, 1);
  return sp;
}

export function createContactShadow(TEX, radius = 0.65) {
  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({
      map: TEX.contactShadow,
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
    })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.015;
  return sh;
}

// Smooth organic limb (lathe profile with a muscle bulge), hanging down from y=0 to y=-len.
// Shared per-profile geometry cache keeps lobbies with 8 players cheap.
const LIMB_GEO_CACHE = new Map();
function organicLimbGeo(rTop, rBulge, rBot, len, bulgeAt = 0.35, segs = 18) {
  const key = [rTop, rBulge, rBot, len, bulgeAt, segs].join('|');
  if (LIMB_GEO_CACHE.has(key)) return LIMB_GEO_CACHE.get(key);
  const pts = [];
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    let r;
    if (t < bulgeAt) {
      const k = t / bulgeAt;
      r = rTop + (rBulge - rTop) * Math.sin((k * Math.PI) / 2);
    } else {
      const k = (t - bulgeAt) / (1 - bulgeAt);
      r = rBulge + (rBot - rBulge) * (1 - Math.cos((k * Math.PI) / 2));
    }
    pts.push(new THREE.Vector2(r, -t * len));
  }
  // rounded caps so joints never show an open/flat edge
  pts.unshift(new THREE.Vector2(rTop * 0.55, rTop * 0.32), new THREE.Vector2(0.001, rTop * 0.42));
  pts.push(new THREE.Vector2(rBot * 0.55, -len - rBot * 0.32), new THREE.Vector2(0.001, -len - rBot * 0.42));
  // Lathe wants bottom->top ordering for outward normals
  pts.reverse();
  const g = new THREE.LatheGeometry(pts, segs);
  g.computeVertexNormals();
  LIMB_GEO_CACHE.set(key, g);
  return g;
}

// Gloved / bare hand: palm, four slightly curled fingers and an opposable thumb.
function buildHand(mat, sideX) {
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), mat);
  palm.scale.set(0.95, 1.18, 0.55);
  palm.position.y = -0.04;
  g.add(palm);
  const fingerGeo = new THREE.CapsuleGeometry(0.0115, 0.045, 3, 8);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(fingerGeo, mat);
    f.position.set(-0.03 + i * 0.02, -0.1 + Math.abs(i - 1.5) * 0.007, 0.006);
    f.rotation.x = 0.32;
    f.scale.y = i === 3 ? 0.78 : 1;
    g.add(f);
  }
  const thumb = new THREE.Mesh(fingerGeo, mat);
  thumb.scale.set(1.15, 0.85, 1.15);
  thumb.position.set(sideX < 0 ? 0.045 : -0.045, -0.045, 0.024);
  thumb.rotation.set(0.5, 0, sideX < 0 ? 0.75 : -0.75);
  g.add(thumb);
  return g;
}

// =========================================================
// GUARDIA 3D SCOLPITA (Giocatori Squadra)
// =========================================================
export function buildBlenderGuard(
  TEX,
  name,
  ready,
  isHostMember,
  skinId = 'guard',
  showLabel = true,
  custom = null,
  squadColorHex = null
) {
  const sk = SKINS.find((s) => s.id === skinId) || SKINS[0];
  const cust = custom && typeof custom === 'object' ? custom : {};
  const colorEntry = COSMETIC_COLORS.find((c) => c.id === cust.color);
  const shirtHex = colorEntry && colorEntry.hex != null ? colorEntry.hex : sk.shirt;
  const root = new THREE.Group();
  root.add(createContactShadow(TEX, 0.55));

  const isCyborg = sk.id === 'cyborg';
  const isSci = sk.id === 'scientist';
  const shirtMat = new THREE.MeshStandardMaterial({
    color: shirtHex,
    roughness: isCyborg ? 0.22 : isSci ? 0.48 : 0.52,
    metalness: isCyborg ? 0.78 : 0.1,
  });
  const pantsEntry = COSMETIC_PANTS.find((p) => p.id === cust.pants) || COSMETIC_PANTS[0];
  const shoesEntry = COSMETIC_SHOES.find((s) => s.id === cust.shoes) || COSMETIC_SHOES[0];
  const pantsHex = pantsEntry && pantsEntry.hex != null ? pantsEntry.hex : sk.pants;
  const pantsMat = new THREE.MeshStandardMaterial({
    color: pantsHex,
    roughness: pantsEntry.style === 'gold' ? 0.25 : pantsEntry.style === 'neon' ? 0.35 : 0.68,
    metalness: pantsEntry.style === 'gold' ? 0.72 : pantsEntry.style === 'neon' ? 0.25 : 0.06,
  });
  const pantsAccentMat =
    pantsEntry.accent != null
      ? new THREE.MeshStandardMaterial({
          color: pantsEntry.accent,
          emissive: pantsEntry.style === 'neon' ? pantsEntry.accent : 0x000000,
          emissiveIntensity: pantsEntry.style === 'neon' ? 0.48 : 0,
          roughness: pantsEntry.style === 'gold' ? 0.2 : 0.42,
          metalness: pantsEntry.style === 'gold' ? 0.8 : 0.15,
        })
      : null;
  const shoeMainMat = new THREE.MeshStandardMaterial({
    color: shoesEntry.main,
    roughness: shoesEntry.style === 'loafer' || shoesEntry.style === 'heels' ? 0.24 : 0.44,
    metalness: shoesEntry.style === 'loafer' ? 0.25 : shoesEntry.style === 'heels' ? 0.35 : 0.1,
  });
  const shoeSoleMat = new THREE.MeshStandardMaterial({
    color: shoesEntry.sole,
    roughness: 0.72,
    metalness: 0.08,
  });
  const shoeAccentMat = new THREE.MeshStandardMaterial({
    color: shoesEntry.accent,
    emissive: shoesEntry.style === 'heels' || shoesEntry.style === 'runner' ? shoesEntry.accent : 0x000000,
    emissiveIntensity: shoesEntry.style === 'heels' || shoesEntry.style === 'runner' ? 0.42 : 0,
    roughness: 0.3,
    metalness: 0.3,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: isCyborg ? 0x94a3b8 : 0xe5b794,
    roughness: isCyborg ? 0.24 : 0.52,
    metalness: isCyborg ? 0.8 : 0.02,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x101218, roughness: 0.34, metalness: 0.35 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.55, metalness: 0.18 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf5c518, roughness: 0.2, metalness: 0.88 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x261811, roughness: 0.78 });

  const pelvis = new THREE.Group();
  pelvis.position.y = 0.92;
  root.add(pelvis);

  const hipMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.16, 16), pantsMat);
  hipMesh.scale.set(1.15, 1, 0.78);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.226, 0.226, 0.08, 16), darkMat);
  belt.scale.set(1.16, 1, 0.8);
  belt.position.y = 0.06;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.048), goldMat);
  buckle.position.set(0, 0.06, 0.186);
  const radio = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.14, 0.055), darkMat);
  radio.position.set(-0.26, 0.04, 0.03);
  const radioLed = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  radioLed.position.set(-0.26, 0.09, 0.06);
  const radioAnt = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), darkMat);
  radioAnt.position.set(-0.26, 0.16, 0.03);
  const pouchR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.06), darkMat);
  pouchR.position.set(0.25, 0.03, 0.05);
  pelvis.add(hipMesh, belt, buckle, radio, radioLed, radioAnt, pouchR);

  function makeLeg(sideX) {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(sideX, -0.04, 0);
    const outDir = sideX < 0 ? -1 : 1;
    const thigh = new THREE.Mesh(organicLimbGeo(0.112, 0.118, 0.084, 0.44, 0.22), pantsMat);
    thigh.castShadow = true;
    const thighStrap = new THREE.Mesh(new THREE.TorusGeometry(0.113, 0.012, 6, 20), darkMat);
    thighStrap.rotation.x = Math.PI / 2;
    thighStrap.position.y = -0.17;
    thighStrap.visible = pantsEntry.id === 'default';
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10), pantsMat);
    knee.position.y = -0.44;
    const kneePad = new THREE.Mesh(
      visualGeometry('armour').scale(0.75, 0.69, 0.9),
      pantsEntry.style === 'jeans' ? skinMat : pantsEntry.id === 'default' ? darkMat : pantsAccentMat || pantsMat
    );
    kneePad.position.set(0, -0.44, 0.094);
    const shinPivot = new THREE.Group();
    shinPivot.position.y = -0.44;
    const shin = new THREE.Mesh(organicLimbGeo(0.084, 0.094, 0.066, 0.37, 0.3), pantsMat);
    shin.castShadow = true;
    shinPivot.add(shin);

    // Pants style details (side stripes, cargo pockets, pajama bands, neon piping)
    if (pantsAccentMat && (pantsEntry.style === 'tracksuit' || pantsEntry.style === 'stripe' || pantsEntry.style === 'neon')) {
      const stripeThigh = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.42, 0.036), pantsAccentMat);
      stripeThigh.position.set(outDir * 0.106, -0.22, 0);
      hipPivot.add(stripeThigh);
      const stripeShin = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.35, 0.032), pantsAccentMat);
      stripeShin.position.set(outDir * 0.088, -0.18, 0);
      shinPivot.add(stripeShin);
    } else if (pantsEntry.style === 'cargo') {
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.14, 0.11), pantsAccentMat || darkMat);
      pocket.position.set(outDir * 0.105, -0.24, 0.015);
      hipPivot.add(pocket);
    } else if (pantsEntry.style === 'pajama' && pantsAccentMat) {
      for (const py of [-0.14, -0.32]) {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.105, 0.036, 12), pantsAccentMat);
        band.position.y = py;
        hipPivot.add(band);
      }
      const shinBand = new THREE.Mesh(new THREE.CylinderGeometry(0.091, 0.086, 0.036, 12), pantsAccentMat);
      shinBand.position.y = -0.16;
      shinPivot.add(shinBand);
    } else if (pantsEntry.id === 'default') {
      const shinGuard = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.22, 0.036), darkMat);
      shinGuard.position.set(0, -0.18, 0.084);
      shinPivot.add(shinGuard);
    }

    // 3D Footwear Geometry tailored to selected shoe style
    const st = shoesEntry.style || 'boot';
    if (st === 'air4' || st === 'air2' || st === 'runner') {
      // High-top / Mid-top iconic sneakers (Air Gaudieri 4, Air Gaudieri 2, Voto Zero Jordan, Runner)
      const collarH = st === 'air4' ? 0.13 : st === 'air2' ? 0.1 : 0.075;
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.098, collarH, 12), shoeMainMat);
      collar.position.y = -0.365 + (collarH - 0.1) * 0.5;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.082, 0.285), shoeMainMat);
      upper.position.set(0, -0.405, 0.058);
      const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.084, 12, 10), shoeMainMat);
      toeCap.scale.set(0.98, 0.62, 1.25);
      toeCap.position.set(0, -0.415, 0.165);
      const midsole = new THREE.Mesh(new THREE.BoxGeometry(0.178, 0.044, 0.315), shoeSoleMat);
      midsole.position.set(0, -0.452, 0.06);
      // Iconic Air Gaudieri bubble window & lace wings / side swoosh
      const airBubble = new THREE.Mesh(new THREE.BoxGeometry(0.184, 0.022, 0.085), shoeAccentMat);
      airBubble.position.set(0, -0.448, -0.025);
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.056, 0.13), shoeAccentMat);
      wingL.position.set(outDir * 0.086, -0.388, 0.055);
      const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.078, 0.028), shoeAccentMat);
      tongue.position.set(0, -0.345, 0.096);
      const heelTab = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.065, 0.026), shoeAccentMat);
      heelTab.position.set(0, -0.352, -0.094);
      shinPivot.add(collar, upper, toeCap, midsole, airBubble, wingL, tongue, heelTab);
    } else if (st === 'crocs') {
      // Zio Benni Crocs: rounded chunky clogs with heel strap & ventilation dots
      const clog = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 10), shoeMainMat);
      clog.scale.set(1.02, 0.64, 1.56);
      clog.position.set(0, -0.415, 0.065);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.036, 0.3), shoeSoleMat);
      sole.position.set(0, -0.456, 0.058);
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.016, 8, 14, Math.PI), shoeAccentMat);
      strap.rotation.y = Math.PI / 2;
      strap.rotation.z = -0.35;
      strap.position.set(0, -0.39, -0.06);
      shinPivot.add(clog, sole, strap);
    } else if (st === 'slide') {
      // Neko Slide / Ciabatte da Corridoio: flat footbed + broad band + white athletic sock
      const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.076, 0.12, 10), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 }));
      sock.position.y = -0.37;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.055, 0.25), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 }));
      foot.position.set(0, -0.422, 0.055);
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.052, 0.11), shoeMainMat);
      band.position.set(0, -0.41, 0.085);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.018, 0.04), shoeAccentMat);
      stripe.position.set(0, -0.392, 0.085);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.028, 0.295), shoeSoleMat);
      sole.position.set(0, -0.458, 0.058);
      shinPivot.add(sock, foot, band, stripe, sole);
    } else if (st === 'heels') {
      // Diva Tacchi Neon: sleek pointed upper + stiletto heel
      const heel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.011, 0.11, 8), shoeAccentMat);
      heel.position.set(0, -0.415, -0.058);
      const vamp = new THREE.Mesh(new THREE.ConeGeometry(0.078, 0.22, 10), shoeMainMat);
      vamp.rotation.x = Math.PI / 2 + 0.18;
      vamp.position.set(0, -0.425, 0.095);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.022, 0.21), shoeSoleMat);
      sole.position.set(0, -0.46, 0.09);
      const ankleStrap = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.012, 8, 14), shoeAccentMat);
      ankleStrap.rotation.x = Math.PI / 2;
      ankleStrap.position.y = -0.365;
      shinPivot.add(heel, vamp, sole, ankleStrap);
    } else if (st === 'loafer') {
      // Mocassini del Preside: glossy dress shoe + golden buckle bar
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.092, 12, 10), shoeMainMat);
      body.scale.set(0.94, 0.62, 1.62);
      body.position.set(0, -0.418, 0.068);
      const bit = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.032), shoeAccentMat);
      bit.position.set(0, -0.382, 0.11);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.168, 0.03, 0.3), shoeSoleMat);
      sole.position.set(0, -0.456, 0.056);
      shinPivot.add(body, bit, sole);
    } else {
      // Default Anfibi / Stivali Bidello
      const shaftH = st === 'heavy_boot' ? 0.19 : 0.13;
      const bootShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.102, shaftH, 12), shoeMainMat);
      bootShaft.position.y = -0.36 + (shaftH - 0.13) * 0.4;
      const bootToe = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), shoeMainMat);
      bootToe.scale.set(0.98, 0.72, 1.56);
      bootToe.position.set(0, -0.405, 0.072);
      const bootSole = new THREE.Mesh(new THREE.BoxGeometry(0.184, 0.04, 0.308), shoeSoleMat);
      bootSole.position.set(0, -0.455, 0.055);
      shinPivot.add(bootShaft, bootToe, bootSole);
      if (st === 'heavy_boot') {
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.106, 0.102, 0.04, 12), shoeAccentMat);
        cuff.position.y = -0.265;
        shinPivot.add(cuff);
      }
    }

    hipPivot.add(thigh, thighStrap, knee, kneePad, shinPivot);
    return { hipPivot, shinPivot };
  }
  const legL = makeLeg(-0.135);
  const legR = makeLeg(0.135);
  pelvis.add(legL.hipPivot, legR.hipPivot);

  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.1;
  pelvis.add(torsoGroup);
  const torsoPts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.195, 0.015),
    new THREE.Vector2(0.205, 0.06),
    new THREE.Vector2(0.188, 0.15),
    new THREE.Vector2(0.2, 0.25),
    new THREE.Vector2(0.237, 0.36),
    new THREE.Vector2(0.252, 0.44),
    new THREE.Vector2(0.248, 0.5),
    new THREE.Vector2(0.205, 0.545),
    new THREE.Vector2(0.12, 0.568),
    new THREE.Vector2(0.01, 0.575),
  ];
  const chest = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 28), shirtMat);
  chest.scale.set(1.08, 1, 0.68);
  chest.castShadow = true;
  // Sleek sculpted tactical vest chest rig & beveled shoulder armor pads
  const vestMat = new THREE.MeshStandardMaterial({ color: 0x161922, roughness: 0.46, metalness: 0.38 });
  const vestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.052), vestMat);
  vestPlate.position.set(0, 0.32, 0.155);
  const vestBack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.052), vestMat);
  vestBack.position.set(0, 0.32, -0.155);
  const strapL = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.16, 0.26), vestMat);
  strapL.position.set(-0.12, 0.49, 0);
  const strapR = strapL.clone();
  strapR.position.x = 0.12;
  const scL = new THREE.Mesh(new THREE.SphereGeometry(0.104, 16, 12), shirtMat);
  scL.scale.set(1, 0.86, 0.96);
  scL.position.set(-0.312, 0.468, 0);
  const scR = scL.clone();
  scR.position.x = 0.312;
  const padL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.15), vestMat);
  padL.position.set(-0.29, 0.51, 0);
  padL.rotation.z = 0.25;
  const padR = padL.clone();
  padR.position.x = 0.29;
  padR.rotation.z = -0.25;
  padL.visible = padR.visible = sk.id === 'swat';
  const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.024, 8), goldMat);
  badge.rotation.x = Math.PI / 2;
  badge.position.set(0.13, 0.41, 0.186);
  // Tactical collar + chest rig pouches + rivets
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.024, 8, 16), vestMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.555, 0);
  const magPouchL = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.095, 0.038), darkMat);
  magPouchL.position.set(-0.085, 0.23, 0.19);
  const magPouchM = magPouchL.clone();
  magPouchM.position.x = 0;
  const magPouchR = magPouchL.clone();
  magPouchR.position.x = 0.085;
  torsoGroup.add(chest, vestPlate, vestBack, strapL, strapR, scL, scR, padL, padR, badge, collar, magPouchL, magPouchM, magPouchR);

  // Optional Jacket/Jacket overlay — wraps the same torso silhouette, worn over the tactical vest
  const jacketEntry = COSMETIC_JACKETS.find((j) => j.id === cust.jacket) || COSMETIC_JACKETS[0];
  if (jacketEntry.style !== 'none') {
    const jacketMat = new THREE.MeshStandardMaterial({
      color: jacketEntry.main,
      roughness: jacketEntry.style === 'racer' ? 0.3 : jacketEntry.style === 'blazer' ? 0.42 : 0.6,
      metalness: jacketEntry.style === 'racer' ? 0.25 : 0.08,
    });
    const jacketAccentMat = new THREE.MeshStandardMaterial({
      color: jacketEntry.accent,
      emissive: jacketEntry.style === 'hi_vis' ? jacketEntry.accent : 0x000000,
      emissiveIntensity: jacketEntry.style === 'hi_vis' ? 0.55 : 0,
      roughness: 0.4,
      metalness: 0.15,
    });
    const jacketBody = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 28), jacketMat);
    jacketBody.scale.set(1.16, 1.02, 0.78);
    jacketBody.position.y = 0.01;
    jacketBody.castShadow = true;
    torsoGroup.add(jacketBody);

    if (jacketEntry.style === 'hi_vis') {
      [0.22, 0.4].forEach((hy) => {
        const stripeF = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.045, 0.02), jacketAccentMat);
        stripeF.position.set(0, hy, 0.2);
        const stripeB = stripeF.clone();
        stripeB.position.z = -0.2;
        torsoGroup.add(stripeF, stripeB);
      });
    } else if (jacketEntry.style === 'hoodie') {
      const hood = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
        jacketMat
      );
      hood.position.set(0, 0.58, -0.08);
      hood.rotation.x = 0.3;
      torsoGroup.add(hood);
      const drawL = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 6), jacketAccentMat);
      drawL.position.set(-0.045, 0.45, 0.19);
      const drawR = drawL.clone();
      drawR.position.x = 0.045;
      torsoGroup.add(drawL, drawR);
    } else if (jacketEntry.style === 'blazer') {
      [-1, 1].forEach((sx) => {
        const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.02), jacketAccentMat);
        lapel.position.set(sx * 0.07, 0.44, 0.19);
        lapel.rotation.z = sx * 0.3;
        torsoGroup.add(lapel);
      });
    } else if (jacketEntry.style === 'racer') {
      const zip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.5, 0.015), jacketAccentMat);
      zip.position.set(0, 0.3, 0.2);
      torsoGroup.add(zip);
      [0.1, 0.3].forEach((hy) => {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 0.02), jacketAccentMat);
        stripe.position.set(0, hy, 0.19);
        torsoGroup.add(stripe);
      });
    } else if (jacketEntry.style === 'bomber') {
      const ribKnit = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.05, 16), jacketAccentMat);
      ribKnit.position.y = 0.02;
      torsoGroup.add(ribKnit);
      const collarB = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.03, 8, 16), jacketAccentMat);
      collarB.rotation.x = Math.PI / 2;
      collarB.position.set(0, 0.565, 0);
      torsoGroup.add(collarB);
    }
  }

  // Skin-specific high-detail visual accents
  if (sk.id === 'medic') {
    const crossMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const cH = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.032, 0.018), crossMat);
    cH.position.set(-0.09, 0.41, 0.186);
    const cV = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.11, 0.018), crossMat);
    cV.position.set(-0.09, 0.41, 0.186);
    torsoGroup.add(cH, cV);
  } else if (sk.id === 'cyborg' || sk.id === 'tech') {
    const coreCol = sk.id === 'cyborg' ? 0x22d3ee : 0x38bdf8;
    const coreMat = new THREE.MeshBasicMaterial({ color: coreCol });
    const chestCore = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.02, 12), coreMat);
    chestCore.rotation.x = Math.PI / 2;
    chestCore.position.set(0, 0.36, 0.186);
    torsoGroup.add(chestCore);
  } else if (sk.id === 'swat') {
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.4 });
    const tag = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.015), stripeMat);
    tag.position.set(0, 0.42, -0.185);
    torsoGroup.add(tag);
  } else if (sk.id === 'ninja') {
    const sashMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 });
    const sash = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.055, 0.02), sashMat);
    sash.position.set(0, 0.34, 0.186);
    sash.rotation.z = -0.62;
    torsoGroup.add(sash);
  } else if (sk.id === 'scientist') {
    const vial = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.09, 8), new THREE.MeshBasicMaterial({ color: 0x4ade80 }));
    vial.position.set(-0.1, 0.39, 0.19);
    torsoGroup.add(vial);
  } else if (sk.id === 'punk') {
    const neonMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    for (let si = -2; si <= 2; si++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.04, 6), neonMat);
      spike.position.set(si * 0.055, 0.52, 0.16);
      spike.rotation.x = Math.PI / 2;
      torsoGroup.add(spike);
    }
  } else if (sk.id === 'detective') {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.24, 0.02), new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.6 }));
    tie.position.set(0, 0.36, 0.184);
    torsoGroup.add(tie);
  } else if (sk.id === 'pilot') {
    const furCollar = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.036, 8, 16), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.92 }));
    furCollar.rotation.x = Math.PI / 2;
    furCollar.position.set(0, 0.56, 0);
    torsoGroup.add(furCollar);
  }

  // Subtle squad color shoulder light + base ring so teammates match HUD & Minimap dots instantly
  if (squadColorHex) {
    const sqMat = new THREE.MeshBasicMaterial({ color: squadColorHex });
    const shLightL = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.055, 0.11), sqMat);
    shLightL.position.set(-0.34, 0.51, 0);
    const shLightR = shLightL.clone();
    shLightR.position.x = 0.34;
    torsoGroup.add(shLightL, shLightR);
    const baseRing = new THREE.Mesh(
      new THREE.RingGeometry(0.46, 0.54, 24),
      new THREE.MeshBasicMaterial({ color: squadColorHex, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = 0.02;
    root.add(baseRing);
  }

  const headGroup = new THREE.Group();
  headGroup.position.y = 0.58;
  torsoGroup.add(headGroup);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.092, 0.14, 12), skinMat);
  neck.position.y = 0.05;
  // Sculpted Blender-style head profile (cranium + jawline + chin + ears + brows + nose)
  const headPts = [
    new THREE.Vector2(0.008, 0.085),
    new THREE.Vector2(0.06, 0.092),
    new THREE.Vector2(0.115, 0.125),
    new THREE.Vector2(0.15, 0.17),
    new THREE.Vector2(0.172, 0.225),
    new THREE.Vector2(0.184, 0.29),
    new THREE.Vector2(0.183, 0.35),
    new THREE.Vector2(0.168, 0.405),
    new THREE.Vector2(0.132, 0.448),
    new THREE.Vector2(0.07, 0.472),
    new THREE.Vector2(0.008, 0.478),
  ];
  const cranium = new THREE.Mesh(new THREE.LatheGeometry(headPts, 30), skinMat);
  cranium.scale.set(0.93, 1.0, 1.04);
  cranium.castShadow = true;
  const skinTone = isCyborg ? 0x94a3b8 : 0xe5b794;
  const earL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), skinMat);
  earL.scale.set(0.4, 1.2, 0.75);
  earL.position.set(-0.17, 0.27, -0.012);
  const earR = earL.clone();
  earR.position.x = 0.17;
  // Nose: bridge + rounded tip + nostril wings
  const noseMat = skinMat;
  const nose = new THREE.Group();
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.07, 0.03), noseMat);
  bridge.position.set(0, 0.268, 0.178);
  bridge.rotation.x = -0.32;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), noseMat);
  tip.position.set(0, 0.235, 0.197);
  const wingLm = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), noseMat);
  wingLm.position.set(-0.019, 0.228, 0.186);
  const wingRm = wingLm.clone();
  wingRm.position.x = 0.019;
  nose.add(bridge, tip, wingLm, wingRm);
  const browL = new THREE.Mesh(new THREE.CapsuleGeometry(0.0065, 0.046, 3, 6), hairMat);
  browL.rotation.z = Math.PI / 2 + 0.1;
  browL.position.set(-0.064, 0.336, 0.176);
  const browR = browL.clone();
  browR.rotation.z = Math.PI / 2 - 0.1;
  browR.position.x = 0.064;
  // Lips: upper + lower in a natural lip tone
  const lipMat = new THREE.MeshStandardMaterial({ color: isCyborg ? 0x475569 : 0xb4675a, roughness: 0.55 });
  const mouth = new THREE.Group();
  const lipU = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.044, 3, 8), lipMat);
  lipU.rotation.z = Math.PI / 2;
  lipU.position.set(0, 0.188, 0.172);
  const lipD = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.036, 3, 8), lipMat);
  lipD.rotation.z = Math.PI / 2;
  lipD.position.set(0, 0.172, 0.168);
  mouth.add(lipU, lipD);
  // Eyes: sclera set into the head, coloured iris, pupil, and skin eyelids
  const eyeW = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.2 });
  const irisM = new THREE.MeshBasicMaterial({ color: isCyborg ? 0x22d3ee : 0x5b3a1f });
  const pupM = new THREE.MeshBasicMaterial({ color: 0x0b0b0f });
  const lidM = new THREE.MeshStandardMaterial({ color: skinTone, roughness: 0.55, metalness: isCyborg ? 0.6 : 0 });
  const makeEye = (x) => {
    const e = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 12), eyeW);
    ball.scale.set(1.15, 0.8, 0.7);
    const iris = new THREE.Mesh(new THREE.CircleGeometry(0.0148, 18), irisM);
    iris.position.z = 0.0185;
    const pup = new THREE.Mesh(new THREE.CircleGeometry(0.0072, 12), pupM);
    pup.position.z = 0.0188;
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.029, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.34), lidM);
    lid.scale.set(1.12, 0.85, 0.78);
    lid.rotation.x = 0.12;
    e.add(ball, iris, pup, lid);
    e.position.set(x, 0.298, 0.166);
    return e;
  };
  const eyeL = makeEye(-0.064);
  const eyeR = makeEye(0.064);
  const pupL = new THREE.Group();
  const pupR = new THREE.Group();
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.194, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.47),
    hairMat
  );
  hair.position.set(0, 0.3, -0.016);
  hair.scale.set(0.98, 1.02, 1.06);
  hair.rotation.x = -0.42; // hairline lifts above the brow, nape drops at the back
  // Swept fringe: a flattened hair lobe over the forehead (reads as hair, never as a visor bar)
  const hairFringe = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), hairMat);
  hairFringe.scale.set(1.45, 0.34, 0.62);
  hairFringe.position.set(0.012, 0.418, 0.118);
  hairFringe.rotation.set(0.35, 0, -0.12);
  headGroup.add(neck, cranium, earL, earR, nose, browL, browR, mouth, eyeL, eyeR, pupL, pupR, hair, hairFringe);

  const hatMat = new THREE.MeshStandardMaterial({ color: sk.hatCol, roughness: 0.45 });
  const activeHat = cust.hat && cust.hat !== 'default' ? cust.hat : sk.hat;
  if (activeHat && activeHat !== 'none') hairFringe.visible = false; // the fringe would poke through hats
  if (activeHat === 'cap') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.205, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), hatMat);
    dome.position.set(0, 0.34, 0);
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.025, 14, 1, false, -0.85, 1.7), darkMat);
    visor.position.set(0, 0.36, 0.12);
    headGroup.add(dome, visor);
  } else if (activeHat === 'helmet') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hatMat);
    dome.position.set(0, 0.33, 0);
    headGroup.add(dome);
  } else if (activeHat === 'chef') {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.1, 16), hatMat);
    band.position.y = 0.42;
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), hatMat);
    puff.position.y = 0.55;
    headGroup.add(band, puff);
  } else if (activeHat === 'fedora') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.31, 0.025, 18), hatMat);
    brim.position.y = 0.4;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.16, 16), hatMat);
    top.position.y = 0.49;
    headGroup.add(brim, top);
  } else if (activeHat === 'unicorn') {
    // 🦄 Magical Rainbow Unicorn Headband + Spiral Glowing Horn + Cute Ears!
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.195, 0.02, 8, 18, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.35 })
    );
    band.position.set(0, 0.36, 0);
    const horn = new THREE.Mesh(
      new THREE.ConeGeometry(0.052, 0.34, 12),
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xec4899,
        emissiveIntensity: 0.45,
        metalness: 0.65,
        roughness: 0.2,
      })
    );
    horn.position.set(0, 0.61, 0.11);
    horn.rotation.x = 0.28;
    const rainbowCols = [0xef4444, 0xfacc15, 0x22c55e, 0x38bdf8, 0xa855f7];
    rainbowCols.forEach((rc, ri) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.048 - ri * 0.008, 0.008, 6, 12),
        new THREE.MeshBasicMaterial({ color: rc })
      );
      ring.position.set(0, 0.49 + ri * 0.052, 0.075 + ri * 0.015);
      ring.rotation.x = Math.PI / 2 + 0.28;
      headGroup.add(ring);
    });
    const earOuter = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const earInner = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.5 });
    [-1, 1].forEach((sx) => {
      const eo = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 8), earOuter);
      eo.position.set(sx * 0.15, 0.49, 0.02);
      eo.rotation.z = sx * -0.35;
      const ei = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.11, 8), earInner);
      ei.position.set(sx * 0.15, 0.48, 0.045);
      ei.rotation.z = sx * -0.35;
      headGroup.add(eo, ei);
    });
    headGroup.add(band, horn);
  } else if (activeHat === 'crown') {
    const cBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.17, 0.11, 14), goldMat);
    cBase.position.y = 0.48;
    headGroup.add(cBase);
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 6), goldMat);
      sp.position.set(Math.cos(a) * 0.16, 0.58, Math.sin(a) * 0.16);
      const gem = new THREE.Mesh(
        new THREE.SphereGeometry(0.018, 6, 6),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xef4444 : 0x38bdf8 })
      );
      gem.position.set(Math.cos(a) * 0.185, 0.48, Math.sin(a) * 0.185);
      headGroup.add(sp, gem);
    }
  } else if (activeHat === 'party') {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.15, 0.34, 12),
      new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.4 })
    );
    cone.position.y = 0.58;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    pom.position.y = 0.76;
    headGroup.add(cone, pom);
  } else if (activeHat === 'viking') {
    const helm = new THREE.Mesh(
      new THREE.SphereGeometry(0.215, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.85, roughness: 0.3 })
    );
    helm.position.y = 0.35;
    const hornM = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.5 });
    [-1, 1].forEach((sx) => {
      const vh = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.24, 8), hornM);
      vh.position.set(sx * 0.25, 0.48, 0);
      vh.rotation.z = sx * -0.85;
      headGroup.add(vh);
    });
    headGroup.add(helm);
  } else if (activeHat === 'cat') {
    const catM = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.7 });
    const pinkM = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.6 });
    [-1, 1].forEach((sx) => {
      const ce = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.17, 8), catM);
      ce.position.set(sx * 0.14, 0.50, 0);
      ce.rotation.z = sx * -0.25;
      const ci = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.11, 8), pinkM);
      ci.position.set(sx * 0.14, 0.49, 0.03);
      ci.rotation.z = sx * -0.25;
      headGroup.add(ce, ci);
    });
  } else if (activeHat === 'astro') {
    const glass = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 16, 14),
      new THREE.MeshStandardMaterial({
        color: 0x93c5fd,
        transparent: true,
        opacity: 0.36,
        roughness: 0.08,
        metalness: 0.5,
      })
    );
    glass.position.y = 0.29;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.032, 8, 16), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.08;
    headGroup.add(glass, collar);
  } else if (activeHat === 'cowboy') {
    const cowM = new THREE.MeshStandardMaterial({ color: 0x7c4a21, roughness: 0.72 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.03, 18), cowM);
    brim.position.y = 0.41;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.2, 16), cowM);
    crown.position.y = 0.51;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.192, 0.192, 0.04, 16), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
    band.position.y = 0.43;
    headGroup.add(brim, crown, band);
  } else if (activeHat === 'halo') {
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.022, 8, 22),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.62;
    headGroup.add(halo);
  } else if (activeHat === 'devil') {
    const dM = new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x7f1d1d, emissiveIntensity: 0.45, roughness: 0.3 });
    [-1, 1].forEach((sx) => {
      const dh = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.24, 10), dM);
      dh.position.set(sx * 0.13, 0.53, 0.04);
      dh.rotation.z = sx * -0.42;
      dh.rotation.x = 0.15;
      headGroup.add(dh);
    });
  } else if (activeHat === 'wizard') {
    const wizM = new THREE.MeshStandardMaterial({ color: 0x4c1d95, roughness: 0.55 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.35, 0.025, 18), wizM);
    brim.position.y = 0.42;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.48, 14), wizM);
    cone.position.set(0, 0.65, -0.02);
    cone.rotation.x = -0.12;
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.04, 0), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    star.position.set(0, 0.54, 0.14);
    headGroup.add(brim, cone, star);
  } else if (activeHat === 'headphones') {
    const hpM = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35, metalness: 0.5 });
    const neonM = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.024, 8, 18, Math.PI), hpM);
    arch.position.y = 0.34;
    headGroup.add(arch);
    [-0.21, 0.21].forEach((sx) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.055, 12), hpM);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(sx, 0.31, 0);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.008, 6, 14), neonM);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(sx + (sx > 0 ? 0.03 : -0.03), 0.31, 0);
      headGroup.add(cup, ring);
    });
  } else if (activeHat === 'samurai') {
    const kabM = new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.72, roughness: 0.26 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), kabM);
    dome.position.y = 0.34;
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.27, 0.14, 16, 1, true, Math.PI * 0.65, Math.PI * 1.7), kabM);
    guard.position.set(0, 0.27, -0.02);
    const crest = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.018, 6, 14, Math.PI * 1.15), goldMat);
    crest.position.set(0, 0.54, 0.18);
    crest.rotation.z = Math.PI * 0.92;
    headGroup.add(dome, guard, crest);
  } else if (activeHat === 'beret') {
    const berM = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.76 });
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 10), berM);
    cap.scale.set(1.12, 0.45, 1.08);
    cap.position.set(0.04, 0.45, -0.01);
    cap.rotation.z = -0.22;
    const pin = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), goldMat);
    pin.position.set(-0.07, 0.43, 0.18);
    headGroup.add(cap, pin);
  } else if (activeHat === 'tophat') {
    const topM = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.42, metalness: 0.15 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.3, 0.025, 18), topM);
    brim.position.y = 0.43;
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.36, 18), topM);
    cyl.position.y = 0.61;
    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.176, 0.174, 0.06, 18), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 }));
    ribbon.position.y = 0.47;
    headGroup.add(brim, cyl, ribbon);
  } else if (activeHat === 'ushanka') {
    const furM = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.92 });
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.18, 16), furM);
    crown.position.y = 0.45;
    const front = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.07), furM);
    front.position.set(0, 0.44, 0.18);
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    star.position.set(0, 0.45, 0.22);
    [-0.21, 0.21].forEach((sx) => {
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.14), furM);
      flap.position.set(sx, 0.30, 0);
      headGroup.add(flap);
    });
    headGroup.add(crown, front, star);
  } else if (activeHat === 'knight') {
    const steelM = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.88, roughness: 0.22 });
    const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.225, 0.36, 16), steelM);
    helm.position.y = 0.32;
    const topCap = new THREE.Mesh(new THREE.SphereGeometry(0.215, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), steelM);
    topCap.position.y = 0.49;
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.04), new THREE.MeshBasicMaterial({ color: 0x09090b }));
    slit.position.set(0, 0.31, 0.21);
    const plume = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.32), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.7 }));
    plume.position.set(0, 0.65, -0.02);
    headGroup.add(helm, topCap, slit, plume);
  }

  // Crazy Glasses & Visors from Locker!
  const gType = cust.glasses || 'none';
  if (gType === 'pixel') {
    const pixM = new THREE.MeshBasicMaterial({ color: 0x09090b });
    const glintM = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.024, 0.03), pixM);
    bar.position.set(0, 0.33, 0.19);
    const lLens = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, 0.03), pixM);
    lLens.position.set(-0.078, 0.30, 0.19);
    const rLens = lLens.clone();
    rLens.position.x = 0.078;
    const g1 = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.035), glintM);
    g1.position.set(-0.095, 0.31, 0.192);
    const g2 = g1.clone();
    g2.position.x = 0.06;
    headGroup.add(bar, lLens, rLens, g1, g2);
  } else if (gType === 'star') {
    const starM = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.5,
      metalness: 0.7,
      roughness: 0.2,
    });
    [-0.085, 0.085].forEach((sx) => {
      const s1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.062, 0), starM);
      s1.scale.set(1, 1, 0.28);
      s1.position.set(sx, 0.305, 0.195);
      headGroup.add(s1);
    });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.018, 0.02), starM);
    bridge.position.set(0, 0.305, 0.195);
    headGroup.add(bridge);
  } else if (gType === 'spiral') {
    const rimM = new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x9333ea, emissiveIntensity: 0.6 });
    const swM = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    [-0.08, 0.08].forEach((sx) => {
      const outer = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.012, 8, 14), rimM);
      outer.position.set(sx, 0.305, 0.196);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.008, 6, 12), swM);
      inner.position.set(sx, 0.305, 0.202);
      headGroup.add(outer, inner);
    });
  } else if (gType === 'laser') {
    const vBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.062, 0.06),
      new THREE.MeshBasicMaterial({ color: 0x00f5d4 })
    );
    vBar.position.set(0, 0.305, 0.19);
    headGroup.add(vBar);
  } else if (gType === 'heart') {
    const pinkM = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.45 });
    [-0.082, 0.082].forEach((sx) => {
      const h1 = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), pinkM);
      h1.position.set(sx - 0.02, 0.315, 0.195);
      const h2 = h1.clone();
      h2.position.x = sx + 0.02;
      const hb = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.065, 6), pinkM);
      hb.rotation.x = Math.PI;
      hb.position.set(sx, 0.28, 0.195);
      headGroup.add(h1, h2, hb);
    });
  } else if (gType === 'googly') {
    const wM = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const bM = new THREE.MeshBasicMaterial({ color: 0x050505 });
    [-0.085, 0.085].forEach((sx, idx) => {
      const ge = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), wM);
      ge.position.set(sx, 0.31, 0.195);
      const gp = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), bM);
      gp.position.set(sx + (idx === 0 ? 0.018 : -0.022), 0.30 + (idx === 0 ? 0.015 : -0.012), 0.252);
      headGroup.add(ge, gp);
    });
  } else if (gType === '3d') {
    const fM = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.072, 0.025), fM);
    bar.position.set(0, 0.305, 0.192);
    const lRed = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.05, 0.03), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    lRed.position.set(-0.076, 0.305, 0.196);
    const rCyan = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.05, 0.03), new THREE.MeshBasicMaterial({ color: 0x06b6d4 }));
    rCyan.position.set(0.076, 0.305, 0.196);
    headGroup.add(bar, lRed, rCyan);
  } else if (gType === 'pirate') {
    const pM = new THREE.MeshBasicMaterial({ color: 0x09090b });
    const patch = new THREE.Mesh(new THREE.CircleGeometry(0.052, 12), pM);
    patch.position.set(0.074, 0.305, 0.195);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.016, 0.02), pM);
    strap.position.set(0, 0.32, 0.185);
    strap.rotation.z = -0.18;
    headGroup.add(patch, strap);
  } else if (gType === 'cybermask') {
    const mM = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.25 });
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.15, 0.1), mM);
    mask.position.set(0, 0.21, 0.155);
    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.024, 0.11), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
    glow.position.set(0, 0.21, 0.155);
    headGroup.add(mask, glow);
  } else if (gType === 'nvg') {
    const nvgM = new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.65, roughness: 0.32 });
    const lensM = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.08), nvgM);
    mount.position.set(0, 0.33, 0.19);
    headGroup.add(mount);
    [-0.105, -0.04, 0.04, 0.105].forEach((tx) => {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.11, 10), nvgM);
      tube.rotation.x = Math.PI / 2;
      tube.position.set(tx, 0.305, 0.235);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.021, 10), lensM);
      lens.position.set(tx, 0.305, 0.292);
      headGroup.add(tube, lens);
    });
  } else if (gType === 'aviator') {
    const tintM = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.85, roughness: 0.12 });
    [-0.074, 0.074].forEach((sx) => {
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.056, 12), tintM);
      lens.scale.set(1.05, 0.88, 1);
      lens.position.set(sx, 0.295, 0.194);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.006, 6, 14), goldMat);
      rim.scale.set(1.05, 0.88, 1);
      rim.position.set(sx, 0.295, 0.195);
      headGroup.add(lens, rim);
    });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.01, 0.012), goldMat);
    bridge.position.set(0, 0.325, 0.196);
    headGroup.add(bridge);
  } else if (gType === 'monocle') {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.008, 6, 14), goldMat);
    rim.position.set(0.072, 0.298, 0.196);
    const glass = new THREE.Mesh(
      new THREE.CircleGeometry(0.048, 12),
      new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.38, roughness: 0.05 })
    );
    glass.position.set(0.072, 0.298, 0.194);
    headGroup.add(rim, glass);
  } else if (gType === 'welder') {
    const brassM = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.82, roughness: 0.28 });
    const darkGlass = new THREE.MeshStandardMaterial({ color: 0x0e7490, metalness: 0.6, roughness: 0.14 });
    [-0.076, 0.076].forEach((sx) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.058, 0.06, 12), brassM);
      cup.rotation.x = Math.PI / 2;
      cup.position.set(sx, 0.305, 0.198);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.044, 12), darkGlass);
      lens.position.set(sx, 0.305, 0.23);
      headGroup.add(cup, lens);
    });
  } else if (gType === 'oni_mask') {
    const oniM = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.34, metalness: 0.22 });
    const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.125, 0.17, 12, 1, false, -1.1, 2.2), oniM);
    jaw.position.set(0, 0.2, 0.095);
    headGroup.add(jaw);
    [-0.06, 0.06].forEach((fx) => {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.068, 6), goldMat);
      fang.position.set(fx, 0.22, 0.22);
      headGroup.add(fang);
    });
  }
  // When gType === 'none', intentionally render NO glasses and NO default visor bar!

  // Backpacks, Wings & Capes from Locker!
  const bType = cust.back || 'none';
  if (bType === 'angel_wings') {
    const wMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xe0f2fe, emissiveIntensity: 0.28, roughness: 0.4 });
    [-1, 1].forEach((sx) => {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.05), wMat);
      wing.position.set(sx * 0.34, 0.32, -0.2);
      wing.rotation.y = sx * -0.45;
      wing.rotation.z = sx * -0.22;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.36, 6), wMat);
      tip.position.set(sx * 0.52, 0.56, -0.27);
      tip.rotation.z = sx * -0.65;
      torsoGroup.add(wing, tip);
    });
  } else if (bType === 'dragon_wings') {
    const dMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0x450a0a, emissiveIntensity: 0.35, roughness: 0.45 });
    [-1, 1].forEach((sx) => {
      const w1 = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.46, 0.045), dMat);
      w1.position.set(sx * 0.38, 0.36, -0.22);
      w1.rotation.y = sx * -0.42;
      w1.rotation.z = sx * 0.25;
      torsoGroup.add(w1);
    });
  } else if (bType === 'jetpack') {
    const jpM = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.28 });
    const flameM = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    [-0.12, 0.12].forEach((sx) => {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.44, 12), jpM);
      tank.position.set(sx, 0.28, -0.22);
      const fl = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 8), flameM);
      fl.rotation.x = Math.PI;
      fl.position.set(sx, -0.02, -0.22);
      torsoGroup.add(tank, fl);
    });
  } else if (bType === 'cape') {
    const cape = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.92, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.7 })
    );
    cape.position.set(0, 0.08, -0.2);
    cape.rotation.x = 0.14;
    torsoGroup.add(cape);
  } else if (bType === 'backpack') {
    const bp = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.42, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.65 })
    );
    bp.position.set(0, 0.28, -0.22);
    const pocket = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.16, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 })
    );
    pocket.position.set(0, 0.16, -0.32);
    torsoGroup.add(bp, pocket);
  } else if (bType === 'katana') {
    const scabbardM = new THREE.MeshStandardMaterial({ color: 0x111318, metalness: 0.45, roughness: 0.3 });
    const wrapM = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65 });
    [-1, 1].forEach((dir) => {
      const sword = new THREE.Group();
      sword.position.set(0, 0.34, -0.22);
      sword.rotation.z = dir * 0.62;
      const scb = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.92, 8), scabbardM);
      const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.018, 10), goldMat);
      tsuba.position.y = 0.46;
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.26, 8), wrapM);
      hilt.position.y = 0.6;
      sword.add(scb, tsuba, hilt);
      torsoGroup.add(sword);
    });
  } else if (bType === 'shield') {
    const shM = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.32 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.78, 0.055), shM);
    body.position.set(0, 0.26, -0.23);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.11, 0.065), new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.6 }));
    visor.position.set(0, 0.44, -0.23);
    torsoGroup.add(body, visor);
  } else if (bType === 'oxygen_tank') {
    const tankM = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.55, roughness: 0.3 });
    [-0.1, 0.1].forEach((tx) => {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.48, 12), tankM);
      t.position.set(tx, 0.26, -0.22);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), tankM);
      cap.position.set(tx, 0.5, -0.22);
      const val = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.08, 8), darkMat);
      val.position.set(tx, 0.58, -0.22);
      torsoGroup.add(t, cap, val);
    });
  } else if (bType === 'guitar') {
    const gtr = new THREE.Group();
    gtr.position.set(0, 0.28, -0.22);
    gtr.rotation.z = -0.58;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.06), new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.35, roughness: 0.25 }));
    body.position.y = -0.16;
    const neckG = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.58, 0.04), new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.6 }));
    neckG.position.y = 0.32;
    const headG = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.04), darkMat);
    headG.position.y = 0.64;
    gtr.add(body, neckG, headG);
    torsoGroup.add(gtr);
  } else if (bType === 'bat_wings') {
    const batM = new THREE.MeshStandardMaterial({ color: 0x3b0764, emissive: 0x581c87, emissiveIntensity: 0.32, roughness: 0.45 });
    [-1, 1].forEach((sx) => {
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.34, 0.036), batM);
      upper.position.set(sx * 0.36, 0.38, -0.22);
      upper.rotation.y = sx * -0.4;
      upper.rotation.z = sx * 0.32;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.38, 5), batM);
      tip.position.set(sx * 0.6, 0.5, -0.32);
      tip.rotation.z = sx * -0.82;
      torsoGroup.add(upper, tip);
    });
  }

  function makeArm(sideX, hasFlash) {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(sideX, 0.48, 0);
    const upperArm = new THREE.Mesh(organicLimbGeo(0.078, 0.084, 0.064, 0.29, 0.38), shirtMat);
    upperArm.castShadow = true;
    // short sleeve hem sits on the bicep, the rest of the arm is skin
    const sleeveHem = new THREE.Mesh(new THREE.TorusGeometry(0.077, 0.0065, 6, 20), shirtMat);
    sleeveHem.rotation.x = Math.PI / 2;
    sleeveHem.position.y = -0.17;
    const bareUpper = new THREE.Mesh(organicLimbGeo(0.074, 0.074, 0.06, 0.13, 0.2), skinMat);
    bareUpper.position.y = -0.17;
    upperArm.scale.y = 0.62; // sleeve covers the top ~60% of the upper arm
    const elbowPad = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), skinMat);
    elbowPad.position.y = -0.3;
    const elbowPivot = new THREE.Group();
    elbowPivot.position.y = -0.3;
    const forearm = new THREE.Mesh(organicLimbGeo(0.06, 0.066, 0.045, 0.23, 0.25), skinMat);
    forearm.castShadow = true;
    const wristCuff = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.012, 6, 16), gloveMat);
    wristCuff.rotation.x = Math.PI / 2;
    wristCuff.position.y = -0.225;
    const hand = buildHand(gloveMat, sideX);
    hand.position.y = -0.235;
    elbowPivot.add(forearm, wristCuff, hand);
    shoulderPivot.add(sleeveHem, bareUpper);
    if (hasFlash) {
      const fl = new THREE.Group();
      fl.position.set(0, -0.28, 0.06);
      fl.rotation.x = Math.PI / 2;
      const fb = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.24, 10), darkMat);
      const lens = new THREE.Mesh(
        new THREE.CylinderGeometry(0.048, 0.048, 0.01, 10),
        new THREE.MeshBasicMaterial({ color: 0xfff3c4 })
      );
      lens.position.y = 0.13;
      fl.add(fb, lens);
      elbowPivot.add(fl);
    }
    shoulderPivot.add(upperArm, elbowPad, elbowPivot);
    return { shoulderPivot, elbowPivot };
  }
  const armL = makeArm(-0.33, false);
  const armR = makeArm(0.33, true);
  armR.shoulderPivot.rotation.x = -0.55;
  armR.elbowPivot.rotation.x = -0.5;
  torsoGroup.add(armL.shoulderPivot, armR.shoulderPivot);

  // 3D Cosmetic Aura Effects (animated in lobby & in-game!)
  const auraType = cust.aura || 'none';
  let auraGroup = null;
  if (auraType !== 'none') {
    auraGroup = new THREE.Group();
    auraGroup.userData = { auraType };
    const auraPalette = {
      sparks: 0x38bdf8,
      ember: 0xf97316,
      frost: 0xbae6fd,
      cyber_ring: 0x22d3ee,
      shadow_mist: 0xa855f7,
      golden_halo: 0xfacc15,
    };
    const col = auraPalette[auraType] || 0x38bdf8;
    const aMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.82 });
    if (auraType === 'cyber_ring' || auraType === 'golden_halo') {
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.016, 8, 28), aMat);
      r1.rotation.x = Math.PI / 2;
      r1.position.y = 0.18;
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.014, 8, 24), aMat);
      r2.rotation.x = Math.PI / 2 + 0.35;
      r2.position.y = 1.05;
      auraGroup.add(r1, r2);
    } else {
      const count = 8;
      for (let i = 0; i < count; i++) {
        const geo =
          auraType === 'frost'
            ? new THREE.OctahedronGeometry(0.045, 0)
            : auraType === 'sparks'
              ? new THREE.BoxGeometry(0.032, 0.09, 0.032)
              : new THREE.SphereGeometry(0.042, 6, 6);
        const p = new THREE.Mesh(geo, aMat);
        const ang = (i / count) * Math.PI * 2;
        p.position.set(Math.cos(ang) * 0.52, 0.3 + (i % 4) * 0.42, Math.sin(ang) * 0.52);
        p.userData = { baseAngle: ang, baseY: p.position.y, speed: 1.1 + (i % 3) * 0.35 };
        auraGroup.add(p);
      }
    }
    root.add(auraGroup);
  }

  let sosSprite = null;
  if (showLabel) {
    const label = makeTextSprite(
      `${name} ${isHostMember ? '👑' : ready ? '✓' : ''}`,
      isHostMember ? '#f5c518' : ready ? '#4eff8f' : '#ffffff'
    );
    label.position.y = 2.48;
    root.add(label);
    sosSprite = makeTextSprite('SOS! RIANIMA [E]', '#ff3b3b');
    sosSprite.position.y = 1.65;
    sosSprite.visible = false;
    root.add(sosSprite);
  }

  root.userData = { pelvis, torsoGroup, headGroup, legL, legR, armL, armR, walkPhase: 0, sosSprite, auraGroup };
  return bakeJoints(root, [auraGroup]);
}

// =========================================================
// ANIMATRONIC HORROR DI CALVANICO (FNAF ENDOSCHELETRO + VOLTO REALE 3D)
// =========================================================
export function buildCalvanicoEntity(entityId, TEX, withLight = true, options = {}) {
  const spec = ENTITIES[entityId] || ENTITIES.gaudieri;
  const isJumpscare = !!options.jumpscare;
  const root = new THREE.Group();
  if (!isJumpscare) root.add(createContactShadow(TEX, 0.78));

  const isHeavy = entityId === 'votozero' || entityId === 'ziobenni';
  const isFeminine = entityId === 'neko' || entityId === 'diva';
  const widthScale = isHeavy ? 1.18 : isFeminine ? 0.90 : 1.0;

  const skinToneMap = {
    gaudieri: 0xd9ad8b,
    votozero: 0xdfb192,
    ziobenni: 0xd6a584,
    neko: 0xdcae8e,
    diva: 0xd69f84,
  };
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinToneMap[entityId] || 0xd9ad8b,
    roughness: 0.54,
    metalness: 0.05,
  });
  const endoMat = new THREE.MeshStandardMaterial({
    color: 0x525b6a,
    map: TEX.brushedSteel || null,
    roughness: 0.28,
    metalness: 0.88,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdce4f0,
    roughness: 0.14,
    metalness: 0.94,
  });
  const wireRedMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.4, metalness: 0.3 });
  const wireCopperMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.35, metalness: 0.7 });
  const bloodSmudgeMat = new THREE.MeshStandardMaterial({
    color: 0x6f080e,
    roughness: 0.25,
    metalness: 0.12,
    transparent: true,
    opacity: 0.88,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x101015, roughness: 0.35, metalness: 0.28 });

  let shirtMat;
  let pantsMat;
  if (entityId === 'gaudieri') {
    shirtMat = new THREE.MeshStandardMaterial({ color: 0x171820, roughness: 0.72, metalness: 0.08 });
    pantsMat = new THREE.MeshStandardMaterial({ color: 0x111218, roughness: 0.8 });
  } else if (entityId === 'votozero') {
    shirtMat = new THREE.MeshStandardMaterial({
      color: 0xb29a7a,
      bumpMap: TEX.sweaterBump || TEX.grimeBump,
      bumpScale: 0.035,
      roughness: 0.86,
    });
    pantsMat = new THREE.MeshStandardMaterial({ color: 0x242228, roughness: 0.82 });
  } else if (entityId === 'ziobenni') {
    shirtMat = new THREE.MeshStandardMaterial({ color: 0x861829, roughness: 0.7 });
    pantsMat = new THREE.MeshStandardMaterial({ color: 0x525d42, roughness: 0.78 });
  } else if (entityId === 'neko') {
    shirtMat = new THREE.MeshStandardMaterial({ color: 0x181018, roughness: 0.56, metalness: 0.14 });
    pantsMat = new THREE.MeshStandardMaterial({ color: 0x0e0a0f, roughness: 0.65 });
  } else {
    shirtMat = new THREE.MeshStandardMaterial({
      map: TEX.sequin,
      bumpMap: TEX.sequinBump,
      bumpScale: 0.045,
      roughness: 0.22,
      metalness: 0.72,
    });
    pantsMat = shirtMat;
  }

  // Pelvis + endoskeleton hip joints
  const pelvis = new THREE.Group();
  pelvis.position.y = 1.02;
  root.add(pelvis);

  const pelvisMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.28 * widthScale, 16, 12),
    entityId === 'diva' ? shirtMat : pantsMat
  );
  pelvisMesh.scale.set(1.06, 0.5, 0.82);
  const endoWaistRing = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * widthScale, 0.22 * widthScale, 0.08, 16), endoMat);
  endoWaistRing.position.y = 0.07;
  pelvis.add(pelvisMesh, endoWaistRing);

  // Articulated FNAF-style legs with metallic knee ball-joints & pistons
  function makeLeg(sx) {
    const hip = new THREE.Group();
    hip.position.set(sx * widthScale, -0.04, 0);
    const hipBall = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), endoMat);
    const thighMat = entityId === 'diva' ? shirtMat : pantsMat;
    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.135 * widthScale, 0.112 * widthScale, 0.42, 14),
      thighMat
    );
    thigh.position.y = -0.23;
    thigh.castShadow = !isJumpscare;

    // Cargo pocket on Zio Benni's olive shorts
    if (entityId === 'ziobenni') {
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.15, 0.14), pantsMat);
      pocket.position.set(sx < 0 ? -0.14 : 0.14, -0.28, 0.01);
      hip.add(pocket);
    }

    const knee = new THREE.Group();
    knee.position.y = -0.46;
    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.108, 12, 10), endoMat);
    const kneeBolt = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.24, 8), chromeMat);
    kneeBolt.rotation.z = Math.PI / 2;

    const shinMat = entityId === 'ziobenni' || entityId === 'diva' ? skinMat : pantsMat;
    const shin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.108 * widthScale, 0.086 * widthScale, 0.40, 14),
      shinMat
    );
    shin.position.y = -0.22;
    shin.castShadow = !isJumpscare;

    // Exposed hydraulic shin rod on back of leg
    const shinRod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.36, 8), chromeMat);
    shinRod.position.set(0, -0.22, -0.095);

    const shoeMat =
      entityId === 'ziobenni'
        ? new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.6 })
        : darkMat;
    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), shoeMat);
    shoe.scale.set(0.96, 0.62, 1.58);
    shoe.position.set(0, -0.46, 0.07);

    // Metallic animatronic toe plates
    const toePlate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.12), endoMat);
    toePlate.position.set(0, -0.47, 0.18);

    const armour = new THREE.Mesh(visualGeometry('armour'), endoMat);
    armour.scale.set(widthScale, 1, 1);
    armour.position.z = 0.109;
    knee.add(kneeCap, kneeBolt, shin, shinRod, shoe, toePlate, armour);
    hip.add(hipBall, thigh, knee);
    return { hip, knee };
  }
  const legL = makeLeg(-0.18);
  const legR = makeLeg(0.18);
  pelvis.add(legL.hip, legR.hip);

  // Torso with exposed FNAF endoskeleton spine/chest seams & subtle bloodstains
  const torso = new THREE.Group();
  torso.position.y = 0.08;
  pelvis.add(torso);

  const torsoPts = isHeavy
    ? [
        new THREE.Vector2(0.01, 0.0),
        new THREE.Vector2(0.32, 0.04),
        new THREE.Vector2(0.39, 0.28),
        new THREE.Vector2(0.40, 0.56),
        new THREE.Vector2(0.36, 0.78),
        new THREE.Vector2(0.18, 0.88),
        new THREE.Vector2(0.01, 0.90),
      ]
    : isFeminine
      ? [
          new THREE.Vector2(0.01, 0.0),
          new THREE.Vector2(0.24, 0.04),
          new THREE.Vector2(0.20, 0.26),
          new THREE.Vector2(0.28, 0.56),
          new THREE.Vector2(0.29, 0.76),
          new THREE.Vector2(0.15, 0.86),
          new THREE.Vector2(0.01, 0.88),
        ]
      : [
          new THREE.Vector2(0.01, 0.0),
          new THREE.Vector2(0.26, 0.04),
          new THREE.Vector2(0.28, 0.30),
          new THREE.Vector2(0.33, 0.58),
          new THREE.Vector2(0.32, 0.78),
          new THREE.Vector2(0.16, 0.88),
          new THREE.Vector2(0.01, 0.90),
        ];

  const chest = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 20), shirtMat);
  chest.scale.set(1.06, 1, 0.76);
  chest.castShadow = !isJumpscare;
  torso.add(chest);

  // Exposed mechanical spine vertebrae & ribcage armor slats flanking chest cavity
  for (let v = 0; v < 5; v++) {
    const vert = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.068, 0.085), endoMat);
    vert.position.set(0, 0.18 + v * 0.145, -0.245 * widthScale);
    torso.add(vert);
    const spinePin = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.18, 6), chromeMat);
    spinePin.rotation.z = Math.PI / 2;
    spinePin.position.set(0, 0.18 + v * 0.145, -0.26 * widthScale);
    torso.add(spinePin);
  }
  // Ribbed mechanical clavicle & chest armor plates
  [-1, 1].forEach((sx) => {
    const clav = new THREE.Mesh(new THREE.BoxGeometry(0.18 * widthScale, 0.032, 0.05), endoMat);
    clav.position.set(sx * 0.16 * widthScale, 0.81, 0.14 * widthScale);
    clav.rotation.z = sx * -0.18;
    clav.rotation.y = sx * -0.22;
    const ribSlat = new THREE.Mesh(new THREE.BoxGeometry(0.08 * widthScale, 0.024, 0.032), chromeMat);
    ribSlat.position.set(sx * 0.125 * widthScale, 0.52, 0.24 * (isHeavy ? 1.15 : isFeminine ? 0.88 : 1.0));
    ribSlat.rotation.y = sx * -0.3;
    const ribSlat2 = ribSlat.clone();
    ribSlat2.position.y = 0.45;
    torso.add(clav, ribSlat, ribSlat2);
  });

  // Torn animatronic chest cavity slit revealing glowing endo core
  const coreMat = new THREE.MeshStandardMaterial({
    color: spec.accentColor,
    emissive: spec.accentColor,
    emissiveIntensity: 0.95,
    roughness: 0.18,
  });
  const chestCore = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.042, 14), coreMat);
  chestCore.rotation.x = Math.PI / 2;
  chestCore.position.set(0, 0.52, 0.238 * (isHeavy ? 1.15 : isFeminine ? 0.88 : 1.0));
  const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.015, 8, 18), endoMat);
  coreRing.position.copy(chestCore.position);
  coreRing.position.z += 0.012;
  const coreCageBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.014, 0.014), chromeMat);
  coreCageBar.position.copy(coreRing.position);
  coreCageBar.position.z += 0.01;
  torso.add(chestCore, coreRing, coreCageBar);
  // Mechanical ribs on the rear follow the animated torso joint.
  for (const side of [-1, 1]) {
    const rib = new THREE.Mesh(visualGeometry('armour'), endoMat);
    rib.position.set(side * 0.13 * widthScale, 0.48, -0.22 * widthScale);
    rib.rotation.y = Math.PI - side * 0.32;
    rib.scale.set(0.85, 1.25, 0.65);
    torso.add(rib);
  }

  // Subtle dark bloodstains on chest / collar
  const chestBlood = new THREE.Mesh(new THREE.CircleGeometry(0.13, 12), bloodSmudgeMat);
  chestBlood.position.set(-0.11, 0.42, 0.26 * (isHeavy ? 1.15 : 0.94));
  chestBlood.rotation.y = -0.25;
  torso.add(chestBlood);

  // Polo collar & bespoke outfit details per animatronic
  if (entityId === 'gaudieri') {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.032, 8, 16), shirtMat);
    collar.rotation.x = Math.PI / 2 + 0.15;
    collar.position.set(0, 0.87, 0.01);
    const tieMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45, metalness: 0.12 });
    const tieKnot = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.03), tieMat);
    tieKnot.position.set(0, 0.82, 0.22);
    const tieBlade = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.34, 4), tieMat);
    tieBlade.rotation.x = Math.PI;
    tieBlade.rotation.y = Math.PI / 4;
    tieBlade.scale.set(1.0, 1.0, 0.35);
    tieBlade.position.set(0, 0.63, 0.245);
    const tieClip = new THREE.Mesh(
      new THREE.BoxGeometry(0.068, 0.014, 0.025),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.92, roughness: 0.18 })
    );
    tieClip.position.set(0, 0.66, 0.255);
    torso.add(collar, tieKnot, tieBlade, tieClip);
  } else if (entityId === 'votozero') {
    // Heavy ribbed sweater collar + glowing crimson "0" chest projector badge
    const swCollar = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.042, 10, 18), shirtMat);
    swCollar.rotation.x = Math.PI / 2 + 0.12;
    swCollar.position.set(0, 0.86, 0.01);
    const zeroRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.068, 0.014, 8, 18),
      new THREE.MeshStandardMaterial({
        color: 0xff2222,
        emissive: 0xdc2626,
        emissiveIntensity: 1.45,
        roughness: 0.2,
      })
    );
    zeroRing.scale.set(0.76, 1.18, 1);
    zeroRing.position.set(-0.15, 0.64, 0.295);
    zeroRing.rotation.y = -0.26;
    torso.add(swCollar, zeroRing);
  } else if (entityId === 'ziobenni') {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.036, 8, 16), shirtMat);
    collar.rotation.x = Math.PI / 2 + 0.15;
    collar.position.set(0, 0.87, 0.01);
    const placket = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.21, 0.028), darkMat);
    placket.position.set(0, 0.76, 0.22 * widthScale);
    // Reinforced heavy utility belt + oversized chrome buckle
    const heavyBelt = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.09, 20), darkMat);
    heavyBelt.scale.set(1.06, 1, 0.8);
    heavyBelt.position.set(0, 0.07, 0);
    const bucklePlate = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.10, 0.045), chromeMat);
    bucklePlate.position.set(0, 0.07, 0.295);
    torso.add(collar, placket, heavyBelt, bucklePlate);
  } else if (entityId === 'neko') {
    // Articulated segmented mechanical cyber-feline tail with neon accent tip
    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.08, -0.22);
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.06, -0.08, -0.26),
      new THREE.Vector3(0.14, 0.14, -0.46),
      new THREE.Vector3(0.05, 0.42, -0.52),
    ]);
    const tailMesh = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 14, 0.028, 8, false), endoMat);
    const tailTip = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 1.35, roughness: 0.2 })
    );
    tailTip.position.set(0.05, 0.42, -0.52);
    tailGroup.add(tailMesh, tailTip);
    torso.add(tailGroup);
  } else if (entityId === 'diva') {
    // Dual-tier sequined stage skirt + crystalline waist sash
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.37, 0.46, 22), shirtMat);
    skirt.scale.set(1.06, 1, 0.86);
    skirt.position.y = -0.15;
    const ruffle = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.032, 8, 22), shirtMat);
    ruffle.rotation.x = Math.PI / 2;
    ruffle.scale.set(1.06, 0.86, 1);
    ruffle.position.y = -0.35;
    const crystalBelt = new THREE.Mesh(
      new THREE.TorusGeometry(0.25, 0.018, 8, 20),
      new THREE.MeshStandardMaterial({ color: 0x93c5fd, emissive: 0x3b82f6, emissiveIntensity: 0.7, metalness: 0.85, roughness: 0.12 })
    );
    crystalBelt.rotation.x = Math.PI / 2;
    crystalBelt.scale.set(1.06, 0.84, 1);
    crystalBelt.position.y = 0.09;
    torso.add(skirt, ruffle, crystalBelt);
  }

  // Hydraulic neck pistons + tangled red/copper animatronic wires
  [-1, 1].forEach((sx) => {
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.24, 8), chromeMat);
    piston.position.set(sx * 0.11, 0.93, -0.04);
    piston.rotation.z = sx * -0.18;
    torso.add(piston);
  });
  const neckCable = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.16, 0.80, -0.12),
        new THREE.Vector3(-0.24, 0.92, -0.02),
        new THREE.Vector3(-0.12, 1.00, 0.06),
      ]),
      10,
      0.016,
      6,
      false
    ),
    wireRedMat
  );
  const neckCableR = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.15, 0.82, -0.10),
        new THREE.Vector3(0.22, 0.94, 0.01),
        new THREE.Vector3(0.11, 0.99, 0.07),
      ]),
      10,
      0.013,
      6,
      false
    ),
    wireCopperMat
  );
  torso.add(neckCable, neckCableR);

  // Mechanical Neck + Sculpted Head + Real 3D Photo Face Mask + Articulated Endo-Jaw
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.105, 0.22, 12), endoMat);
  neck.position.y = 0.93;
  torso.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.y = 0.99;
  torso.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.272, 26, 20), skinMat);
  cranium.scale.set(0.98, 1.13, 1.03);
  cranium.position.y = 0.28;
  cranium.castShadow = !isJumpscare;

  // Sculpted 3D ears + metallic animatronic jaw hinges & hydraulic temple struts on cheeks
  [-1, 1].forEach((sx) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), skinMat);
    ear.scale.set(0.42, 1.15, 0.72);
    ear.position.set(sx * 0.268, 0.27, -0.02);
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.058, 10), endoMat);
    hinge.rotation.z = Math.PI / 2;
    hinge.position.set(sx * 0.255, 0.155, 0.05);
    const hingeBolt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.072, 8), chromeMat);
    hingeBolt.rotation.z = Math.PI / 2;
    hingeBolt.position.copy(hinge.position);
    const cheekSeam = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.15, 0.042), darkMat);
    cheekSeam.position.set(sx * 0.23, 0.20, 0.14);
    cheekSeam.rotation.y = sx * 0.45;
    headGroup.add(ear, hinge, hingeBolt, cheekSeam);
  });

  // Articulated lower mechanical animatronic jaw with upper + lower teeth (snaps violently during chase & jumpscare!)
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, 0.10, 0.06);
  const jawPlate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.23), endoMat);
  jawPlate.position.set(0, -0.02, 0.08);
  jawGroup.add(jawPlate);
  const toothMat = new THREE.MeshStandardMaterial({ color: 0xf1eee2, roughness: 0.26, metalness: 0.2 });
  for (let t = -3; t <= 3; t++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.046, 0.024), toothMat);
    tooth.position.set(t * 0.031, 0.026, 0.182 - Math.abs(t) * 0.008);
    jawGroup.add(tooth);
  }
  headGroup.add(jawGroup);

  const noseBridge = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.065, 8), skinMat);
  noseBridge.rotation.x = Math.PI / 2.2;
  noseBridge.position.set(0, 0.245, 0.258);
  headGroup.add(cranium, noseBridge);

  // ULTRA-SHARP Curved 3D Real Photo Face Mask centered facing +Z (with subtle self-illumination so faces are crystal clear!)
  const faceKey =
    entityId === 'gaudieri'
      ? 'face_gaudieri'
      : entityId === 'votozero'
        ? 'face_votozero'
        : entityId === 'ziobenni'
          ? 'face_ziobenni'
          : entityId === 'neko'
            ? 'face_neko'
            : 'face_diva_closed';

  const faceTex = TEX[faceKey] || null;
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    emissiveMap: faceTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: isJumpscare ? 0.44 : 0.24,
    transparent: true,
    alphaTest: 0.02,
    roughness: 0.38,
    metalness: 0.02,
  });

  const faceGeo = new THREE.SphereGeometry(
    0.282,
    32,
    26,
    Math.PI * 0.19,
    Math.PI * 0.62,
    Math.PI * 0.14,
    Math.PI * 0.72
  );
  const faceMask = new THREE.Mesh(faceGeo, faceMat);
  faceMask.scale.set(0.98, 1.13, 1.04);
  faceMask.position.set(0, 0.28, 0.012);
  headGroup.add(faceMask);

  // Glowing animatronic eye pinpoints + subtle metallic optic rings (ignite during CHASE / JUMPSCARE!)
  const eyeGlintMat = new THREE.MeshBasicMaterial({
    color: entityId === 'diva' ? 0x38bdf8 : spec.accentColor,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const eyeGlintL = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 8), eyeGlintMat);
  eyeGlintL.position.set(-0.076, 0.305, 0.286);
  const eyeGlintR = eyeGlintL.clone();
  eyeGlintR.position.x = 0.076;
  headGroup.add(eyeGlintL, eyeGlintR);

  // Real glowing-eyes point light (not just an emissive dot) so a chasing animatronic
  // actually casts colored light on nearby walls/floor in the dark — classic jump-scare tension.
  let eyeGlowLight = null;
  if (withLight && entityId !== 'diva') {
    eyeGlowLight = new THREE.PointLight(spec.accentColor, 0, 5.8, 1.6);
    eyeGlowLight.position.set(0, 0.305, 0.32);
    headGroup.add(eyeGlowLight);
  }

  // Capelli & Accessori 3D distintivi fedeli alle foto caricate
  const hairDark = new THREE.MeshStandardMaterial({ color: 0x181210, roughness: 0.85 });
  const hairAuburn = new THREE.MeshStandardMaterial({ color: 0x7a250e, roughness: 0.74 });
  const hairSandy = new THREE.MeshStandardMaterial({ color: 0x52402f, roughness: 0.82 });
  const hairGrey = new THREE.MeshStandardMaterial({ color: 0x7e8086, roughness: 0.82 });
  const hairBlonde = new THREE.MeshStandardMaterial({ color: 0xe2dcd0, roughness: 0.62 });

  if (entityId === 'gaudieri') {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.27, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.44),
      hairSandy
    );
    hair.scale.set(0.97, 1.04, 1.01);
    hair.position.set(0, 0.325, -0.02);
    const backHair = new THREE.Mesh(
      new THREE.SphereGeometry(0.266, 14, 10, Math.PI * 0.55, Math.PI * 0.9, Math.PI * 0.22, Math.PI * 0.45),
      hairSandy
    );
    backHair.position.set(0, 0.27, -0.03);
    headGroup.add(hair, backHair);

    // Lanyard & School ID badge on chest + gold lapel pin
    const strap = new THREE.Mesh(
      new THREE.TorusGeometry(0.145, 0.012, 6, 16, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.5 })
    );
    strap.rotation.z = Math.PI;
    strap.rotation.x = 0.22;
    strap.position.set(0, 0.84, 0.14);
    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.15, 0.016),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 })
    );
    badge.position.set(0.11, 0.64, 0.26);
    const badgeRed = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.03, 0.018), wireRedMat);
    badgeRed.position.set(0.11, 0.69, 0.262);
    torso.add(strap, badge, badgeRed);
  } else if (entityId === 'votozero') {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.27, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.45),
      hairGrey
    );
    hair.scale.set(0.98, 1.02, 1.01);
    hair.position.set(0, 0.31, -0.02);
    headGroup.add(hair);

    // Occhiali tondi 3D tartarugati + aste metalliche + lenti semi-trasparenti con riflesso
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x2b1810, roughness: 0.28, metalness: 0.25 });
    const lensMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.26,
      roughness: 0.06,
      metalness: 0.4,
    });
    const rimL = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.009, 8, 18), frameMat);
    rimL.position.set(-0.075, 0.30, 0.26);
    rimL.rotation.y = -0.18;
    const lensL = new THREE.Mesh(new THREE.CircleGeometry(0.053, 14), lensMat);
    lensL.position.copy(rimL.position);
    lensL.rotation.copy(rimL.rotation);
    const rimR = rimL.clone();
    rimR.position.x = 0.075;
    rimR.rotation.y = 0.18;
    const lensR = lensL.clone();
    lensR.position.copy(rimR.position);
    lensR.rotation.copy(rimR.rotation);
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.04, 6), frameMat);
    bridge.rotation.z = Math.PI / 2;
    bridge.position.set(0, 0.305, 0.27);
    [-1, 1].forEach((sx) => {
      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.012, 0.24), frameMat);
      temple.position.set(sx * 0.155, 0.305, 0.14);
      temple.rotation.y = sx * 0.24;
      headGroup.add(temple);
    });
    headGroup.add(rimL, rimR, lensL, lensR, bridge);
  } else if (entityId === 'ziobenni') {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.285, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.49),
      hairDark
    );
    hair.scale.set(0.99, 1.06, 1.03);
    hair.position.set(0, 0.31, -0.02);
    const beard = new THREE.Mesh(
      new THREE.SphereGeometry(0.268, 16, 10, Math.PI * 0.15, Math.PI * 0.7, Math.PI * 0.56, Math.PI * 0.32),
      hairDark
    );
    beard.scale.set(0.98, 1.06, 1.03);
    beard.position.set(0, 0.26, 0.015);
    headGroup.add(hair, beard);

    // Iconic Blue Chair Trophy strapped to Giant Zio Benni's back with steel harness brackets
    const blueChairMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.38, metalness: 0.22 });
    const chairBack = new THREE.Group();
    chairBack.position.set(0, 0.55, -0.34);
    chairBack.rotation.z = 0.22;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.06, 0.44), blueChairMat);
    const backRest = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.44, 0.06), blueChairMat);
    backRest.position.set(0, 0.26, -0.2);
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.48, 0.06), blueChairMat);
    railL.position.set(-0.22, 0.22, -0.2);
    const railR = railL.clone();
    railR.position.x = 0.22;
    const strapCross = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.045, 0.03), chromeMat);
    strapCross.position.set(0, 0.14, -0.05);
    chairBack.add(seat, backRest, railL, railR, strapCross);
    torso.add(chairBack);
  } else if (entityId === 'neko') {
    // Choker in pelle con O-ring cromato + LED rosa cyber
    const choker = new THREE.Mesh(new THREE.CylinderGeometry(0.116, 0.122, 0.062, 16), darkMat);
    choker.position.set(0, -0.02, 0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.0085, 8, 16), chromeMat);
    ring.position.set(0, -0.03, 0.128);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.038, 0.02), chromeMat);
    buckle.position.set(0, -0.005, 0.122);
    const ledDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.012, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e })
    );
    ledDot.position.set(0, -0.005, 0.135);
    headGroup.add(choker, ring, buckle, ledDot);

    // Capelli lunghi scuri + punte ramate/rame
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.276, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hairDark
    );
    crown.position.set(0, 0.30, -0.025);
    const sideL = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.128, 0.58, 10), hairAuburn);
    sideL.position.set(-0.22, 0.04, 0.01);
    sideL.rotation.z = 0.12;
    const sideR = sideL.clone();
    sideR.position.x = 0.22;
    sideR.rotation.z = -0.12;
    const backMane = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.32, 0.58, 14, 1, false, Math.PI * 0.65, Math.PI * 0.7),
      hairAuburn
    );
    backMane.position.set(0, 0.04, -0.06);
    headGroup.add(crown, sideL, sideR, backMane);

    // Orecchie da volpe/gatto 3D con doppi anellini metallici
    const earOuterMat = new THREE.MeshStandardMaterial({ color: 0x3b0b0b, roughness: 0.85 });
    const earInnerMat = new THREE.MeshStandardMaterial({ color: 0xebd9c5, roughness: 0.9 });
    [-1, 1].forEach((sx) => {
      const earG = new THREE.Group();
      earG.position.set(sx * 0.18, 0.55, 0.02);
      earG.rotation.z = sx * -0.28;
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.28, 12), earOuterMat);
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.20, 10), earInnerMat);
      inner.position.set(0, -0.01, 0.04);
      const p1 = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.0045, 6, 12), chromeMat);
      p1.position.set(sx * 0.064, 0.048, 0.02);
      p1.rotation.y = Math.PI / 2;
      const p2 = p1.clone();
      p2.position.y = 0.016;
      earG.add(outer, inner, p1, p2);
      headGroup.add(earG);
    });
  } else if (entityId === 'diva') {
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.278, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairBlonde
    );
    crown.position.set(0, 0.31, -0.025);
    const drapeL = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.145, 0.58, 12), hairBlonde);
    drapeL.position.set(-0.22, 0.05, -0.04);
    drapeL.rotation.z = 0.14;
    const drapeR = drapeL.clone();
    drapeR.position.x = 0.22;
    drapeR.rotation.z = -0.14;
    const backHair = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.31, 0.58, 14, 1, false, Math.PI * 0.68, Math.PI * 0.64),
      hairBlonde
    );
    backHair.position.set(0, 0.04, -0.06);

    // Floating Luminous Stage Halo Ring + Crystal Tiara Arc
    const haloRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.011, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.72 })
    );
    haloRing.rotation.x = Math.PI / 2 - 0.12;
    haloRing.position.set(0, 0.66, -0.02);
    headGroup.add(haloRing);

    const earGemMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.65,
      metalness: 0.45,
      roughness: 0.18,
    });
    const goldCenter = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.2 });
    [-1, 1].forEach((sx) => {
      const clover = new THREE.Group();
      clover.position.set(sx * 0.26, 0.20, 0.02);
      [
        [0, 0.018],
        [0, -0.018],
        [-0.018, 0],
        [0.018, 0],
      ].forEach(([py, pz]) => {
        const petal = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), earGemMat);
        petal.position.set(0, py, pz);
        clover.add(petal);
      });
      const ctr = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 6), goldCenter);
      clover.add(ctr);
      headGroup.add(clover);
    });
    headGroup.add(crown, drapeL, drapeR, backHair);

    if (withLight) {
      eyeGlowLight = new THREE.PointLight(0x38bdf8, 0, 5.5, 1.5);
      eyeGlowLight.position.set(0, 0.31, 0.42);
      headGroup.add(eyeGlowLight);
    }
  }

  let aura = null;
  if (withLight) {
    aura = new THREE.PointLight(spec.accentColor, 2.0, 6.2, 1.6);
    aura.position.set(0, 0.32, 0.5);
    headGroup.add(aura);
  }

  // Braccia articolate con spallacci endoscheletro, pistoni avambraccio e artigli/dita insanguinate
  function makeArm(sx) {
    const shoulder = new THREE.Group();
    shoulder.position.set(sx * widthScale, 0.78, 0);
    const shoulderJoint = new THREE.Mesh(new THREE.SphereGeometry(0.118, 12, 10), endoMat);
    // Mechanical animatronic pauldron rim
    const pauldron = new THREE.Mesh(
      new THREE.CylinderGeometry(0.125, 0.115, 0.065, 12, 1, false, 0, Math.PI),
      entityId === 'ziobenni' ? chromeMat : endoMat
    );
    pauldron.rotation.z = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
    pauldron.position.set(sx * 0.02, 0.04, 0);

    const sleeveMat = entityId === 'diva' ? skinMat : shirtMat;
    const ua = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.088, 0.34, 12), sleeveMat);
    ua.position.y = -0.18;
    const elbow = new THREE.Group();
    elbow.position.y = -0.36;
    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 10), endoMat);
    const elbowPin = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.19, 8), chromeMat);
    elbowPin.rotation.z = Math.PI / 2;
    const fa = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.068, 0.30, 12), skinMat);
    fa.position.y = -0.16;
    // Exposed chrome hydraulic forearm piston rod
    const faPiston = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.26, 6), chromeMat);
    faPiston.position.set(sx * 0.052, -0.16, -0.042);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), skinMat);
    hand.position.y = -0.33;
    elbow.add(elbowJoint, elbowPin, fa, faPiston, hand);

    // Dita metalliche / artigli cyber / macchiate di sangue
    const fingerMat =
      entityId === 'neko'
        ? new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0x9f1239, emissiveIntensity: 0.75, metalness: 0.75, roughness: 0.25 })
        : bloodSmudgeMat;
    for (let f = -1; f <= 1; f++) {
      const finger = new THREE.Mesh(new THREE.ConeGeometry(0.016, entityId === 'neko' ? 0.125 : 0.10, 6), fingerMat);
      finger.rotation.x = Math.PI;
      finger.position.set(f * 0.028, -0.40, 0.015);
      elbow.add(finger);
    }

    if (entityId === 'gaudieri' && sx > 0) {
      // Professor's wooden clipboard / gradebook
      const clipBoard = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.32, 0.24),
        new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.6 })
      );
      clipBoard.position.set(0.04, -0.35, 0.10);
      const clipPaper = new THREE.Mesh(
        new THREE.BoxGeometry(0.036, 0.26, 0.19),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 })
      );
      clipPaper.position.set(0.042, -0.35, 0.10);
      elbow.add(clipBoard, clipPaper);
    }
    if (entityId === 'ziobenni' && sx < 0) {
      const watch = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.045, 12), chromeMat);
      watch.position.y = -0.27;
      elbow.add(watch);
    }
    if (entityId === 'votozero' && sx < 0) {
      const chalk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.11, 8),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 })
      );
      chalk.rotation.x = Math.PI / 2;
      chalk.position.set(0, -0.36, 0.07);
      elbow.add(chalk);
    }
    if (entityId === 'votozero' && sx > 0) {
      const reg = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.36, 0.28),
        new THREE.MeshStandardMaterial({
          color: 0x991b1b,
          emissive: 0x7f1d1d,
          emissiveIntensity: 0.45,
          roughness: 0.5,
        })
      );
      reg.position.set(0, -0.36, 0.12);
      elbow.add(reg);
    }

    shoulder.add(shoulderJoint, pauldron, ua, elbow);
    return { shoulder, elbow };
  }
  const armL = makeArm(-0.38);
  const armR = makeArm(0.38);
  torso.add(armL.shoulder, armR.shoulder);

  // Electric cage ring (shown when caught in a Shock Trap)
  const trapCage = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.025, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending })
  );
  trapCage.rotation.x = Math.PI / 2;
  trapCage.position.y = 1.05;
  trapCage.visible = false;
  root.add(trapCage);

  // Cryo-frost cage ring (shown when frozen by Fire Extinguisher!)
  const frostCage = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.78, 0),
    new THREE.MeshStandardMaterial({
      color: 0xa5f3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.34,
      roughness: 0.15,
      metalness: 0.25,
      wireframe: false,
    })
  );
  frostCage.scale.set(0.92, 1.55, 0.92);
  frostCage.position.y = 1.15;
  frostCage.visible = false;
  root.add(frostCage);

  if (isJumpscare) {
    // Guarantee jumpscare rig renders in front of walls and never clips!
    root.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        obj.renderOrder = 999;
        obj.frustumCulled = false;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          m.depthTest = false;
        });
      }
    });
  }

  const setEyesOpen = (open) => {
    if (entityId !== 'diva') return;
    const targetTex = open ? TEX.face_diva_open : TEX.face_diva_closed;
    if (targetTex && faceMat.map !== targetTex) {
      faceMat.map = targetTex;
      faceMat.emissiveMap = targetTex;
      faceMat.needsUpdate = true;
    }
    if (eyeGlowLight) eyeGlowLight.intensity = open ? 4.5 : 0;
    eyeGlintMat.opacity = open ? 0.95 : 0.0;
  };

  // Apply Giant Zio Benni towering scale (except jumpscare rig which uses camera-fitted scale)
  const bodyScale = isJumpscare ? (entityId === 'ziobenni' ? 1.15 : 1.0) : (spec.scale || 1.0);
  root.scale.setScalar(bodyScale);

  const setCombatState = ({ chasing = false, hitFlash = 0, ko = false, trapped = false, frozen = false, lured = false } = {}) => {
    if (entityId !== 'diva') {
      const glintOpacity = ko ? 0.0 : frozen ? 0.35 : chasing ? 0.92 : lured ? 0.55 : 0.18;
      eyeGlintMat.opacity = glintOpacity;
      if (eyeGlowLight) eyeGlowLight.intensity = glintOpacity * 4.8;
    }
    if (hitFlash > 0.02) {
      shirtMat.emissive.setHex(0xff2222);
      shirtMat.emissiveIntensity = hitFlash * 1.1;
    } else if (frozen) {
      shirtMat.emissive.setHex(0x67e8f9);
      shirtMat.emissiveIntensity = 0.78;
    } else if (trapped) {
      shirtMat.emissive.setHex(0x38bdf8);
      shirtMat.emissiveIntensity = 0.55;
    } else {
      shirtMat.emissive.setHex(0x000000);
      shirtMat.emissiveIntensity = 0;
    }
    trapCage.visible = !!trapped;
    frostCage.visible = !!frozen;
    coreMat.emissiveIntensity = ko ? 0.05 : frozen ? 0.25 : chasing ? 1.8 : 0.85;
  };

  root.userData = {
    entityId,
    pelvis,
    torso,
    headGroup,
    jawGroup,
    legL,
    legR,
    armL,
    armR,
    aura,
    faceMat,
    trapCage,
    frostCage,
    bodyScale,
    setEyesOpen,
    setCombatState,
  };
  return bakeJoints(root);
}

// =========================================================
// ARMI & STRUMENTI FIRST-PERSON (VIEWMODELS 3D)
// =========================================================
export function createFlashlightViewmodel() {
  const root = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x222733, metalness: 0.86, roughness: 0.25 });
  const grip = new THREE.MeshStandardMaterial({ color: 0x0e1015, roughness: 0.78 });
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.030, 0.28, 14), grip);
  barrel.rotation.x = Math.PI / 2;
  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.035, 0.085, 14), metal);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.z = -0.17;
  // Strike teeth on bezel for melee bash
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI * 2) / 6;
    const spike = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.022), metal);
    spike.position.set(Math.cos(ang) * 0.044, Math.sin(ang) * 0.044, -0.22);
    root.add(spike);
  }
  const lensMat = new THREE.MeshBasicMaterial({ color: 0xfff5d6 });
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.043, 14), lensMat);
  lens.rotation.y = Math.PI;
  lens.position.z = -0.213;
  const ledMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  const batLed = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), ledMat);
  batLed.position.set(0, 0.036, -0.05);
  root.add(barrel, bezel, lens, batLed);
  root.position.set(0.28, -0.24, -0.45);
  root.rotation.set(0.06, -0.08, 0);
  return {
    group: root,
    setState(on, batteryPct) {
      lensMat.color.setHex(on ? 0xfff5d6 : 0x1f2430);
      ledMat.color.setHex(batteryPct > 45 ? 0x22c55e : batteryPct > 18 ? 0xfacc15 : 0xef4444);
    },
  };
}

export function createTaserViewmodel() {
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x171922, roughness: 0.4, metalness: 0.55 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.3 });
  const copperMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.22, metalness: 0.9 });
  const arcMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
  });

  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.072, 0.26), bodyMat);
  const stripeL = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.022, 0.21), yellowMat);
  stripeL.position.y = 0.012;
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.14, 0.068), bodyMat);
  grip.position.set(0, -0.08, 0.08);
  grip.rotation.x = 0.22;

  const prongL = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.07, 8), copperMat);
  prongL.rotation.x = Math.PI / 2;
  prongL.position.set(-0.02, 0.01, -0.165);
  const prongR = prongL.clone();
  prongR.position.x = 0.02;

  const arc = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.008, 0.012), arcMat);
  arc.position.set(0, 0.01, -0.19);

  const chargeLed = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.012, 0.01), arcMat);
  chargeLed.position.set(0, 0.039, 0.04);

  root.add(slide, stripeL, grip, prongL, prongR, arc, chargeLed);
  root.position.set(0.27, -0.23, -0.46);
  root.rotation.set(0.04, -0.06, 0);
  return {
    group: root,
    update(now, hasAmmo) {
      arc.visible = hasAmmo && Math.sin(now * 0.045) > 0.2;
      arc.rotation.z = Math.sin(now * 0.08) * 0.35;
      arcMat.color.setHex(hasAmmo ? 0x38bdf8 : 0xef4444);
    },
  };
}

export function createPistolViewmodel() {
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e222c, roughness: 0.34, metalness: 0.7 });
  const slideMat = new THREE.MeshStandardMaterial({ color: 0x2b303c, roughness: 0.26, metalness: 0.82 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: 0.72, metalness: 0.1 });
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffe29a,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
  });

  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.06, 0.225), slideMat);
  slide.position.set(0, 0.018, -0.015);
  slide.userData.liveryZone = 'wrap';
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.155), bodyMat);
  frame.position.set(0, -0.012, 0.02);
  frame.userData.liveryZone = 'hardware';
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.1, 0.05), gripMat);
  grip.position.set(0, -0.078, 0.07);
  grip.rotation.x = 0.17;
  grip.userData.liveryZone = 'hardware';
  const trigger = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.004, 6, 10), bodyMat);
  trigger.position.set(0, -0.028, 0.04);
  trigger.userData.liveryZone = 'hardware';
  const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.012, 0.006), slideMat);
  frontSight.position.set(0, 0.052, -0.118);
  frontSight.userData.liveryZone = 'hardware';
  const rearSight = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.012, 0.006), slideMat);
  rearSight.position.set(0, 0.052, 0.08);
  rearSight.userData.liveryZone = 'hardware';
  const barrelTip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 10), bodyMat);
  barrelTip.rotation.x = Math.PI / 2;
  barrelTip.position.set(0, 0.018, -0.133);
  barrelTip.userData.liveryZone = 'hardware';
  const muzzleFlash = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.09, 8), flashMat);
  muzzleFlash.rotation.x = -Math.PI / 2;
  muzzleFlash.position.set(0, 0.018, -0.175);

  root.add(slide, frame, grip, trigger, frontSight, rearSight, barrelTip, muzzleFlash);
  root.add(barrelCollar(0, 0.018, -0.147, 0.016, bodyMat));
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const groove = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.032, 0.004), gripMat);
      groove.position.set(side * 0.026, 0.019, 0.036 + i * 0.008);
      groove.userData.liveryZone = 'hardware';
      root.add(groove);
    }
  }
  root.position.set(0.255, -0.21, -0.42);
  root.rotation.set(0.03, -0.05, 0);
  return {
    group: root,
    flashMat,
    muzzleFlash,
  };
}

export function createShotgunViewmodel() {
  const root = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x262a34, metalness: 0.88, roughness: 0.26 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x12141a, metalness: 0.78, roughness: 0.35 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c2e16, roughness: 0.62 });
  const sightMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });

  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.085, 0.24), darkSteel);
  receiver.position.set(0, 0, 0.06);
  receiver.userData.liveryZone = 'wrap';
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.09, 0.22), woodMat);
  stock.position.set(0, -0.03, 0.26);
  stock.rotation.x = 0.14;
  stock.userData.liveryZone = 'wrap';

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.56, 12), steelMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.024, -0.32);
  barrel.userData.liveryZone = 'hardware';

  const magTube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.46, 10), darkSteel);
  magTube.rotation.x = Math.PI / 2;
  magTube.position.set(0, -0.014, -0.27);
  magTube.userData.liveryZone = 'hardware';

  const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.20, 12), woodMat);
  pump.rotation.x = Math.PI / 2;
  pump.position.set(0, -0.015, -0.26);
  pump.userData.liveryZone = 'wrap';

  const frontSight = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), sightMat);
  frontSight.position.set(0, 0.052, -0.58);

  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffb703,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const muzzleFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), flashMat);
  muzzleFlash.position.set(0, 0.025, -0.66);

  root.add(receiver, stock, barrel, magTube, pump, frontSight, muzzleFlash);
  root.add(barrelCollar(0, 0.024, -0.604, 0.024, steelMat));
  for (let i = 0; i < 6; i++) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.003, 5, 12), darkSteel);
    band.rotation.x = Math.PI / 2;
    band.position.y = -0.077 + i * 0.028;
    band.userData.liveryZone = 'hardware';
    pump.add(band); // moves with the pump during reload
  }
  root.position.set(0.24, -0.24, -0.44);
  root.rotation.set(0.03, -0.05, 0);
  return {
    group: root,
    pump,
    muzzleFlash,
    flashMat,
  };
}

export function createTrapViewmodel() {
  const root = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0x3b4252, metalness: 0.85, roughness: 0.3 });
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.045, 12), steel);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.115, 0.015, 8, 16),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.018;
  const led = new THREE.Mesh(
    new THREE.SphereGeometry(0.022, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xef4444 })
  );
  led.position.y = 0.036;
  root.add(pad, ring, led);
  root.position.set(0.28, -0.26, -0.48);
  root.rotation.set(0.45, -0.2, 0.12);
  return { group: root, led };
}

export function createSMGViewmodel() {
  const root = new THREE.Group();
  const gunmetal = new THREE.MeshStandardMaterial({ color: 0x1e2430, metalness: 0.85, roughness: 0.28 });
  const polymer = new THREE.MeshStandardMaterial({ color: 0x11141a, roughness: 0.72, metalness: 0.2 });
  const accent = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.095, 0.34), gunmetal);
  body.position.set(0, 0, -0.06);
  const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.068, 0.19), polymer);
  shroud.position.set(0, 0.008, -0.29);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.015, 0.2, 10), gunmetal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.012, -0.42);
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.17, 0.052), polymer);
  mag.position.set(0, -0.11, -0.14);
  mag.rotation.x = 0.18;
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.12, 0.055), polymer);
  grip.position.set(0, -0.09, 0.04);
  grip.rotation.x = 0.24;
  const sightFrame = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.038, 0.06), gunmetal);
  sightFrame.position.set(0, 0.065, -0.06);
  const redDot = new THREE.Mesh(new THREE.SphereGeometry(0.007, 6, 6), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  redDot.position.set(0, 0.066, -0.06);
  const railStripL = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.012, 0.22), accent);
  railStripL.position.set(-0.036, 0.016, -0.12);
  const railStripR = railStripL.clone();
  railStripR.position.x = 0.036;

  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const muzzleFlash = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.22, 6), flashMat);
  muzzleFlash.rotation.x = -Math.PI / 2;
  muzzleFlash.position.set(0, 0.012, -0.58);

  root.add(body, shroud, barrel, mag, grip, sightFrame, redDot, railStripL, railStripR, muzzleFlash);
  root.add(barrelCollar(0, 0.012, -0.526, 0.019, gunmetal));
  for (let i = 0; i < 6; i++) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.009, 0.015), gunmetal);
    rail.position.set(0, 0.05, -0.37 + i * 0.024);
    rail.userData.liveryZone = 'hardware';
    root.add(rail);
  }
  root.position.set(0.24, -0.22, -0.44);
  root.rotation.set(0.03, -0.05, 0);
  return { group: root, muzzleFlash, flashMat };
}

export function createCrowbarViewmodel() {
  const root = new THREE.Group();
  const redSteel = new THREE.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.72, roughness: 0.34 });
  const rawSteel = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.24 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: 0.85 });

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.44, 8), redSteel);
  shaft.position.set(0, 0.06, 0);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.022, 0.16, 8), gripMat);
  handle.position.set(0, -0.12, 0);

  // Curved steel hook pry-tip with blood-tipped edge
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.015, 8, 14, Math.PI * 1.15), rawSteel);
  hook.position.set(0, 0.28, -0.052);
  hook.rotation.y = Math.PI / 2;
  hook.rotation.z = -0.25;

  const clawTip = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.055, 0.018), rawSteel);
  clawTip.position.set(0, 0.275, -0.122);
  clawTip.rotation.x = 0.55;

  root.add(shaft, handle, hook, clawTip);
  root.position.set(0.3, -0.26, -0.44);
  root.rotation.set(-0.32, -0.16, 0.14);
  return { group: root };
}

export function createFlashbangViewmodel() {
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.32 });
  const bandMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.8,
    roughness: 0.3,
  });
  const pinMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.25 });

  const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.16, 14), bodyMat);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.034, 14), bandMat);
  band.position.y = 0.01;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.038, 0.04, 12), bodyMat);
  cap.position.y = 0.095;
  const pinRing = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.004, 6, 12), pinMat);
  pinRing.position.set(-0.036, 0.098, 0);
  const spoon = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.11, 0.014), bodyMat);
  spoon.position.set(0.05, 0.04, 0);
  spoon.rotation.z = -0.12;

  root.add(canister, band, cap, pinRing, spoon);
  root.position.set(0.28, -0.24, -0.45);
  root.rotation.set(0.24, -0.2, 0.16);
  return { group: root, bandMat };
}

export function createFlashbangBlastMesh(x, z) {
  const g = new THREE.Group();
  const domeMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 12), domeMat);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.72, 16), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  g.add(dome, ring);
  g.position.set(x, 0.25, z);
  g.userData = { dome, domeMat, ring, ringMat };
  return g;
}

// =========================================================
// PICKUP & DEPLOYABLES (MUNIZIONI, MEDIKIT, TRAPPOLA, ESCA)
// =========================================================
export function createAmmoPickup(TEX, x, z, y = 0, ry = 0) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.32, 0.36),
    new THREE.MeshStandardMaterial({ map: TEX.ammoCrate, roughness: 0.55, metalness: 0.25 })
  );
  box.position.y = 0.16;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.018, 8, 18),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: y > 0.05 ? 0.5 : 0.8 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.02;
  g.add(box, ring);
  g.position.set(x, y, z);
  g.rotation.y = ry;
  g.userData = { baseY: y, onSurface: y > 0.05 };
  return g;
}

export function createMedkitPickup(TEX, x, z, y = 0, ry = 0) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.22, 0.32),
    new THREE.MeshStandardMaterial({ map: TEX.medkit, roughness: 0.38 })
  );
  box.position.y = 0.11;
  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.075, 0.016, 6, 12, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 })
  );
  handle.position.set(0, 0.22, 0);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.016, 8, 18),
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: y > 0.05 ? 0.45 : 0.85 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.02;
  g.add(box, handle, ring);
  g.position.set(x, y, z);
  g.rotation.y = ry;
  g.userData = { baseY: y, onSurface: y > 0.05 };
  return g;
}

export function createShockTrapMesh(x, z) {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.88, roughness: 0.28 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 0.08, 14), steel);
  base.position.y = 0.04;
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.85 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.024, 8, 22), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.07;

  // 4 jaw teeth
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const prong = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.18, 6), steel);
    prong.position.set(Math.cos(a) * 0.30, 0.13, Math.sin(a) * 0.30);
    g.add(prong);
  }

  const ledMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), ledMat);
  led.position.y = 0.11;

  const arcMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    wireframe: true,
  });
  const shockDome = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.85, 12, 2, true), arcMat);
  shockDome.position.y = 0.95;
  shockDome.visible = false;

  g.add(base, ring, led, shockDome);
  g.position.set(x, 0, z);
  g.userData = { ringMat, ledMat, shockDome };
  return g;
}

export function createThrownDecoyMesh(x, z) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.16, 0.10, 12),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 })
  );
  body.position.y = 0.06;
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), beaconMat);
  beacon.position.y = 0.13;
  const pulseMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const pulseRing = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.28, 20), pulseMat);
  pulseRing.rotation.x = -Math.PI / 2;
  pulseRing.position.y = 0.03;
  g.add(body, beacon, pulseRing);
  g.position.set(x, 0, z);
  g.userData = { beaconMat, pulseRing, pulseMat };
  return g;
}

// =========================================================
// ARREDI ARCHITETTONICI & INTERAGIBILI CALVANICO
// =========================================================
export function createSecurityDesk(TEX, x, z, animatedMonitors) {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x2b2d38, roughness: 0.45, metalness: 0.55 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.09, 0.92), metal);
  top.position.y = 0.85;
  top.castShadow = true;
  top.receiveShadow = true;
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.85, 0.82), metal);
  legL.position.set(-0.9, 0.425, 0);
  const legR = legL.clone();
  legR.position.x = 0.9;
  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.045, 0.11, 10),
    new THREE.MeshStandardMaterial({ color: 0xd92626 })
  );
  mug.position.set(-0.72, 0.95, 0.22);
  g.add(top, legL, legR, mug);

  const scrTex = TEX.poster_fng_dark || TEX.arcadeScreen;
  for (let i = -1; i <= 1; i++) {
    const crt = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.4, 0.36), metal);
    crt.position.set(i * 0.56, 1.1, -0.12);
    crt.rotation.y = -i * 0.18;
    const scrMat = new THREE.MeshBasicMaterial({ map: i === 0 ? scrTex : TEX.arcadeScreen });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.3), scrMat);
    scr.position.set(0, 0, 0.185);
    crt.add(scr);
    g.add(crt);
    if (i === 0 && animatedMonitors) animatedMonitors.push(scrMat);
  }
  const fanBlades = new THREE.Group();
  fanBlades.position.set(0.68, 1.12, 0.25);
  for (let b = 0; b < 3; b++) {
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.02), metal);
    bl.rotation.z = (b * Math.PI * 2) / 3;
    fanBlades.add(bl);
  }
  g.add(fanBlades);
  g.position.set(x, 0, z);
  return { group: g, fan: fanBlades };
}

export function createArcadeMachine(TEX, x, z, rotY = 0, accentColor = 0xe63946, useGtg = false) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x161620, roughness: 0.55 });
  const accMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.4 });
  const scrMat = new THREE.MeshBasicMaterial({
    map: useGtg && TEX.poster_gtg_cover ? TEX.poster_gtg_cover : TEX.arcadeScreen,
  });
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.15, 0.78), bodyMat);
  base.position.y = 0.575;
  base.castShadow = true;
  const topC = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.55), bodyMat);
  topC.position.set(0, 1.55, -0.1);
  const marq = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.22, 0.62), accMat);
  marq.position.set(0, 1.98, -0.05);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.52), scrMat);
  scr.position.set(0, 1.48, 0.18);
  scr.rotation.x = -0.15;
  const ctrl = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.12, 0.35), accMat);
  ctrl.position.set(0, 1.08, 0.28);
  g.add(base, topC, marq, scr, ctrl);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

export function createPartyTable(TEX, x, z, rotY = 0) {
  const g = new THREE.Group();
  const clothMat = new THREE.MeshStandardMaterial({
    map: TEX.partyCloth || TEX.floor,
    roughness: 0.78,
  });
  const table = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.11, 1.05), clothMat);
  table.position.y = 0.79;
  table.castShadow = true;
  table.receiveShadow = true;
  // Draped tablecloth skirts
  const skirtF = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.34, 0.03), clothMat);
  skirtF.position.set(0, 0.62, 0.52);
  const skirtB = skirtF.clone();
  skirtB.position.z = -0.52;
  const legMat = new THREE.MeshStandardMaterial({ map: TEX.wood, roughness: 0.7 });
  [
    [-0.82, -0.38],
    [0.82, -0.38],
    [-0.82, 0.38],
    [0.82, 0.38],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.76, 8), legMat);
    leg.position.set(lx, 0.38, lz);
    g.add(leg);
  });

  // Table runner, party plates, colorful streamers & floating balloons (movable chairs/cakes/pizzas spawn separately as real throwables!)
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
  const runner = new THREE.Mesh(
    new THREE.BoxGeometry(1.92, 0.02, 0.28),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 })
  );
  runner.position.set(0, 0.855, 0);
  g.add(runner);
  [-0.65, 0, 0.65].forEach((px, idx) => {
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.02, 12), plateMat);
    plate.position.set(px, 0.86, idx % 2 === 0 ? 0.28 : -0.28);
    g.add(plate);
  });

  // Party Cone Hat on table
  const hat = new THREE.Mesh(
    new THREE.ConeGeometry(0.085, 0.22, 10),
    new THREE.MeshStandardMaterial({ color: 0xa855f7, roughness: 0.45 })
  );
  hat.position.set(0.55, 0.96, 0.2);
  hat.rotation.z = 0.15;

  // Floating colorful helium balloons tied to the table corner!
  const stringMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
  [
    [0.86, 1.82, -0.35, 0xef4444],
    [0.72, 2.02, -0.22, 0x38bdf8],
    [0.95, 1.94, -0.12, 0xfacc15],
  ].forEach(([bx, by, bz, bcol]) => {
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, by - 0.85, 4), stringMat);
    str.position.set(bx, 0.85 + (by - 0.85) / 2, bz);
    const bal = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 12, 10),
      new THREE.MeshStandardMaterial({ color: bcol, roughness: 0.22, metalness: 0.12 })
    );
    bal.scale.set(0.88, 1.12, 0.88);
    bal.position.set(bx, by, bz);
    g.add(str, bal);
  });

  g.add(table, skirtF, skirtB, hat);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

export function createPottedPlant(x, z) {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.18, 0.42, 10),
    new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.78 })
  );
  pot.position.y = 0.21;
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.65 });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.55, 6), new THREE.MeshStandardMaterial({ color: 0x3f6212 }));
  stem.position.y = 0.62;
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.52, 6), leafMat);
    leaf.position.set(Math.cos(a) * 0.2, 0.88 + (i % 2) * 0.12, Math.sin(a) * 0.2);
    leaf.rotation.z = -Math.cos(a) * 0.65;
    leaf.rotation.x = Math.sin(a) * 0.65;
    g.add(leaf);
  }
  g.add(pot, stem);
  g.position.set(x, 0, z);
  return g;
}

export function createChalkboard(TEX, x, z, rotY = 0) {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(2.15, 1.15, 0.08),
    new THREE.MeshStandardMaterial({ map: TEX.wood, roughness: 0.7 })
  );
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(1.98, 0.98),
    new THREE.MeshStandardMaterial({ color: 0x143326, roughness: 0.88 })
  );
  board.position.z = 0.045;
  const tray = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.06, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 })
  );
  tray.position.set(0, -0.58, 0.06);
  g.add(frame, board, tray);
  g.position.set(x, 1.72, z);
  g.rotation.y = rotY;
  return g;
}

export function createFilingCabinet(x, z, rotY = 0) {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.45 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.4 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.48, 0.62), metal);
  body.position.y = 0.74;
  g.add(body);
  for (let i = 0; i < 4; i++) {
    const dr = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.3, 0.04), dark);
    dr.position.set(0, 0.24 + i * 0.34, 0.31);
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.06), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.8 }));
    h.position.set(0, 0.26 + i * 0.34, 0.34);
    g.add(dr, h);
  }
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

export function createAreaRug(x, z, rotY = 0) {
  const g = new THREE.Group();
  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(3.0, 2.2),
    new THREE.MeshStandardMaterial({ color: 0x581c3a, roughness: 0.95 })
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.y = 0.015;
  const border = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.05, 4),
    new THREE.MeshBasicMaterial({ color: 0xd97706, side: THREE.DoubleSide })
  );
  border.rotation.x = -Math.PI / 2;
  border.rotation.z = Math.PI / 4;
  border.scale.set(1.35, 0.98, 1);
  border.position.y = 0.018;
  g.add(rug, border);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

export function createPartyChair(x, z, rotY = 0, color = 0x2563eb) {
  const g = new THREE.Group();
  const seatMat = new THREE.MeshStandardMaterial({ color, roughness: 0.45 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.35 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.44), seatMat);
  seat.position.y = 0.46;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.42, 0.05), seatMat);
  back.position.set(0, 0.72, -0.2);
  [
    [-0.19, -0.18],
    [0.19, -0.18],
    [-0.19, 0.18],
    [0.19, 0.18],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.46, 6), frameMat);
    leg.position.set(lx, 0.23, lz);
    g.add(leg);
  });
  g.add(seat, back);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

export function createBookshelf(TEX, x, z, rotY = 0) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: TEX.wood, roughness: 0.72 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 0.42), wood);
  frame.position.y = 1.1;
  frame.castShadow = true;
  g.add(frame);
  const bookCols = [0xdc2626, 0x2563eb, 0x16a34a, 0xd97706, 0x7c3aed, 0xe2e8f0];
  for (let shelf = 0; shelf < 4; shelf++) {
    const sy = 0.42 + shelf * 0.48;
    for (let b = 0; b < 7; b++) {
      const bh = 0.22 + ((shelf * 7 + b) % 3) * 0.05;
      const bm = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, bh, 0.26),
        new THREE.MeshStandardMaterial({ color: bookCols[(shelf + b) % bookCols.length], roughness: 0.65 })
      );
      bm.position.set(-0.52 + b * 0.17, sy + bh / 2 - 0.14, 0.12);
      g.add(bm);
    }
  }
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

export function createVendingMachine(TEX, x, z, rotY = 0) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.05, 2.15, 0.75),
    new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.35, metalness: 0.45 })
  );
  body.position.y = 1.075;
  body.castShadow = true;
  const front = new THREE.Mesh(
    new THREE.PlaneGeometry(0.72, 1.35),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  front.position.set(-0.08, 1.25, 0.382);
  const slot = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.26, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7 })
  );
  slot.position.set(-0.06, 0.34, 0.36);
  g.add(body, front, slot);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

// Tight structural archway ('a' tile): players & normal animatronics pass, GIANT Zio Benni CANNOT squeeze through!
export function createNarrowAlleyArch(TEX, col, row, isNS = true) {
  const cx = (col + 0.5) * TILE_SIZE;
  const cz = (row + 0.5) * TILE_SIZE;
  const g = new THREE.Group();
  g.position.set(cx, 0, cz);
  if (!isNS) g.rotation.y = Math.PI / 2;

  const concrete = new THREE.MeshStandardMaterial({ map: TEX.wall, roughness: 0.86, metalness: 0.06 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.34 });
  const haz = new THREE.MeshStandardMaterial({ map: TEX.hazard, roughness: 0.48 });

  // Clean non-overlapping bounds inside 4x4 tile (inset 0.03m from adjacent '#' walls -> zero Z-fighting!)
  const archD = TILE_SIZE - 0.08; // 3.92m
  const pilW = 1.19; // spans [-1.97..-0.78] and [+0.78..+1.97], leaving 1.56m walkway
  const pilH = 2.54;
  const pilL = new THREE.Mesh(new THREE.BoxGeometry(pilW, pilH, archD), concrete);
  pilL.position.set(-1.375, pilH * 0.5, 0);
  const pilR = pilL.clone();
  pilR.position.x = 1.375;

  // Header sits cleanly ON TOP of pillars (y: 2.54..3.78) with zero face intersection
  const headH = 1.24;
  const header = new THREE.Mesh(new THREE.BoxGeometry(3.94, headH, archD), concrete);
  header.position.set(0, pilH + headH * 0.5, 0);

  // Protective steel jambs flush inside the opening (zero overlap with concrete pillars)
  const barL = new THREE.Mesh(new THREE.BoxGeometry(0.06, pilH - 0.02, archD + 0.02), steel);
  barL.position.set(-0.75, (pilH - 0.02) * 0.5, 0);
  const barR = barL.clone();
  barR.position.x = 0.75;

  // Overhead hazard clearance beam cleanly below header
  const topHaz = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.14, archD + 0.03), haz);
  topHaz.position.set(0, pilH - 0.07, 0);

  // Subtle metallic floor threshold plate marking the narrow passage
  const thresh = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.025, archD), steel);
  thresh.position.set(0, 0.0125, 0);

  if (TEX.alleySign) {
    const signMat = new THREE.MeshBasicMaterial({ map: TEX.alleySign });
    const zSign = archD * 0.5 + 0.02;
    const s1 = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.5), signMat);
    s1.position.set(0, 3.12, zSign);
    const s2 = s1.clone();
    s2.position.z = -zSign;
    s2.rotation.y = Math.PI;
    g.add(s1, s2);
  }
  g.add(pilL, pilR, header, barL, barR, topHaz, thresh);
  return g;
}

export function createLabBench(x, z, rotY = 0) {
  const g = new THREE.Group();
  const topMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.4 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.1, 0.88), topMat);
  top.position.y = 0.88;
  top.castShadow = true;
  for (const lx of [-0.82, 0.82]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.88, 0.76), topMat);
    leg.position.set(lx, 0.44, 0);
    g.add(leg);
  }
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.04, 0.62), topMat);
  shelf.position.y = 0.26;
  g.add(shelf);
  // Decorative flasks lined neatly along back edge so front/sides hold throwables & pickups cleanly
  const flaskColors = [0x22c55e, 0x38bdf8, 0xa855f7];
  flaskColors.forEach((col, i) => {
    const f = new THREE.Mesh(
      new THREE.ConeGeometry(0.09, 0.24, 10),
      new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 0.88,
      })
    );
    f.position.set(-0.56 + i * 0.28, 1.05, -0.26);
    g.add(f);
  });
  g.add(top);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

export function createSchoolDesk(TEX, x, z, rotY = 0) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: TEX.wood, roughness: 0.65 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x262932, metalness: 0.7, roughness: 0.4 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.05, 0.66), wood);
  top.position.y = 0.75;
  top.castShadow = true;
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.03, 0.46), iron);
  tray.position.y = 0.62;
  const l1 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.75, 6), iron);
  l1.position.set(-0.43, 0.375, -0.25);
  const l2 = l1.clone();
  l2.position.x = 0.43;
  const l3 = l1.clone();
  l3.position.z = 0.25;
  const l4 = l2.clone();
  l4.position.z = 0.25;
  g.add(top, tray, l1, l2, l3, l4);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

let _extSignTex = null;
function getExtinguisherSignTex() {
  if (_extSignTex) return _extSignTex;
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(0, 0, 192, 96);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 182, 86);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ESTINTORE', 96, 48);
  _extSignTex = new THREE.CanvasTexture(c);
  _extSignTex.colorSpace = THREE.SRGBColorSpace;
  return _extSignTex;
}

let _medSignTex = null;
function getMedkitSignTex() {
  if (_medSignTex) return _medSignTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#15803d';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 116, 116);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(50, 24, 28, 80);
  ctx.fillRect(24, 50, 80, 28);
  _medSignTex = new THREE.CanvasTexture(c);
  _medSignTex.colorSpace = THREE.SRGBColorSpace;
  return _medSignTex;
}

// Wall-mounted red restaurant/school fire extinguisher cabinet & cradle (extinguisher rests inside at y=0.86)
export function createExtinguisherWallSlot(TEX, x, z, rotY = 0) {
  const g = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, metalness: 0.5, roughness: 0.38 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.72, roughness: 0.42 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.4, roughness: 0.35 });

  // Recessed red wall housing (backplate at local z = -0.14 so it mounts flush on the wall)
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.94, 0.05), darkMat);
  back.position.set(0, 1.28, -0.11);
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.94, 0.26), redMat);
  sideL.position.set(-0.21, 1.28, 0.01);
  const sideR = sideL.clone();
  sideR.position.x = 0.21;
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.28), trimMat);
  topCap.position.set(0, 1.74, 0.01);
  // Bottom cradle shelf at y = 0.84 -> top face at y = 0.86
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.28), trimMat);
  shelf.position.set(0, 0.84, 0.01);
  // Metal retainer strap
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.014, 6, 14, Math.PI), darkMat);
  strap.rotation.x = Math.PI / 2;
  strap.position.set(0, 1.22, -0.02);
  // Official "ESTINTORE" safety sign mounted above the cabinet
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.22, 0.03),
    new THREE.MeshBasicMaterial({ map: getExtinguisherSignTex() })
  );
  sign.position.set(0, 1.96, -0.1);

  g.add(back, sideL, sideR, topCap, shelf, strap, sign);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

// Wall-mounted First-Aid cabinet bracket (medkit sits on shelf at y=1.15)
export function createMedkitWallSlot(TEX, x, z, rotY = 0) {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.42, metalness: 0.25 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.48, 0.04), whiteMat);
  back.position.set(0, 1.36, -0.12);
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.04, 0.34), whiteMat);
  shelf.position.set(0, 1.13, 0.03);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.04, 0.26), redMat);
  top.position.set(0, 1.6, -0.01);
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.48, 0.28), whiteMat);
  sideL.position.set(-0.275, 1.36, 0);
  const sideR = sideL.clone();
  sideR.position.x = 0.275;
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.28, 0.025),
    new THREE.MeshBasicMaterial({ map: getMedkitSignTex() })
  );
  sign.position.set(0, 1.82, -0.11);

  g.add(back, shelf, top, sideL, sideR, sign);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

// Pizzeria / Restaurant Service Counter (top surface y = 0.96)
export function createRestaurantCounter(TEX, x, z, rotY = 0) {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.62 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.48 });
  const topMat = new THREE.MeshStandardMaterial({ map: TEX.wood, roughness: 0.42, metalness: 0.12 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.25 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.88, 0.78), baseMat);
  body.position.y = 0.44;
  body.castShadow = true;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.37, 0.14, 0.8), trimMat);
  stripe.position.y = 0.72;
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.08, 0.92), topMat);
  counterTop.position.y = 0.92;
  counterTop.receiveShadow = true;
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.25, 8), chromeMat);
  rail.rotation.z = Math.PI / 2;
  rail.position.set(0, 0.16, 0.48);

  g.add(body, stripe, counterTop, rail);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

// Classic Diner / Pizzeria Booth with padded benches (tabletop surface y = 0.82)
export function createDiningBooth(TEX, x, z, rotY = 0) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: TEX.wood, roughness: 0.55 });
  const vinyl = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.45 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.8, roughness: 0.3 });

  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.07, 0.84), wood);
  tableTop.position.y = 0.785;
  tableTop.castShadow = true;
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.76, 8), chrome);
  pedestal.position.y = 0.38;
  g.add(tableTop, pedestal);

  [-0.84, 0.84].forEach((bz) => {
    const dir = bz < 0 ? -1 : 1;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.12, 0.48), vinyl);
    seat.position.set(0, 0.44, bz);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.38, 0.42), wood);
    base.position.set(0, 0.19, bz);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.56, 0.12), vinyl);
    back.position.set(0, 0.76, bz + dir * 0.22);
    g.add(seat, base, back);
  });

  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

// Teacher / Reception Desk (desktop surface y = 0.80)
export function createTeacherDesk(TEX, x, z, rotY = 0) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: TEX.wood, roughness: 0.58 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.3 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.07, 0.84), wood);
  top.position.y = 0.765;
  top.castShadow = true;
  const pedL = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.74, 0.76), wood);
  pedL.position.set(-0.62, 0.37, 0);
  const pedR = pedL.clone();
  pedR.position.x = 0.62;
  const frontPanel = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.62, 0.05), dark);
  frontPanel.position.set(0, 0.42, -0.34);
  g.add(top, pedL, pedR, frontPanel);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

// Corridor / Reception Waiting Bench (seat surface y = 0.48)
export function createHallBench(TEX, x, z, rotY = 0) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ map: TEX.wood, roughness: 0.68 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.35 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.06, 0.46), wood);
  seat.position.y = 0.45;
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.28, 0.05), wood);
  back.position.set(0, 0.72, -0.2);
  [-0.72, 0.72].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.42), iron);
    leg.position.set(lx, 0.225, 0);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 0.05), iron);
    post.position.set(lx, 0.64, -0.2);
    g.add(leg, post);
  });
  g.add(seat, back);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

// Industrial Storage Shelf Rack (mid shelf surface y = 0.98)
export function createStorageShelf(TEX, x, z, rotY = 0) {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.38 });
  const plank = new THREE.MeshStandardMaterial({ map: TEX.wood, roughness: 0.72 });
  [
    [-0.74, -0.26],
    [0.74, -0.26],
    [-0.74, 0.26],
    [0.74, 0.26],
  ].forEach(([px, pz]) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.08, 0.05), steel);
    post.position.set(px, 1.04, pz);
    g.add(post);
  });
  [0.26, 0.96, 1.66].forEach((sy) => {
    const sh = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.04, 0.56), plank);
    sh.position.y = sy;
    g.add(sh);
  });
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

export function createFusePanel(TEX, x, z, rotY = 0) {
  const g = new THREE.Group();
  const boxMat = new THREE.MeshStandardMaterial({ color: 0x29303d, roughness: 0.4, metalness: 0.7 });
  const hazMat = new THREE.MeshStandardMaterial({ map: TEX.hazard, roughness: 0.5 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.95, 0.24), boxMat);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.26), hazMat);
  trim.position.y = -0.44;
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), ledMat);
  led.position.set(0, 0.22, 0.14);
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.14), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
  lever.position.set(0.22, -0.05, 0.15);
  const light = new THREE.PointLight(0xff2222, 3.0, 5.2, 1.5);
  light.position.set(0, 0.22, 0.45);

  const sparkCount = 14;
  const sparkGeo = new THREE.BufferGeometry();
  const sparkPos = new Float32Array(sparkCount * 3);
  for (let i = 0; i < sparkCount; i++) {
    sparkPos[i * 3] = (Math.random() - 0.5) * 0.4;
    sparkPos[i * 3 + 1] = (Math.random() - 0.5) * 0.4;
    sparkPos[i * 3 + 2] = 0.18 + Math.random() * 0.25;
  }
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparks = new THREE.Points(
    sparkGeo,
    new THREE.PointsMaterial({
      color: 0xfacc15,
      size: 0.065,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
    })
  );

  g.add(body, trim, led, lever, light, sparks);
  g.position.set(x, 1.45, z);
  g.rotation.y = rotY;
  let isFixed = false;
  return {
    group: g,
    updateSparks(now, dt) {
      if (isFixed) {
        sparks.visible = false;
        return;
      }
      sparks.visible = Math.sin(now * 0.025 + x) > -0.2;
      const arr = sparkGeo.attributes.position.array;
      for (let i = 0; i < sparkCount; i++) {
        arr[i * 3 + 1] -= 1.4 * dt;
        if (arr[i * 3 + 1] < -0.5) {
          arr[i * 3] = (Math.random() - 0.5) * 0.36;
          arr[i * 3 + 1] = 0.1 + (Math.random() - 0.5) * 0.25;
          arr[i * 3 + 2] = 0.16 + Math.random() * 0.28;
        }
      }
      sparkGeo.attributes.position.needsUpdate = true;
    },
    setFixed(fixed) {
      isFixed = !!fixed;
      ledMat.color.setHex(fixed ? 0x22c55e : 0xff2222);
      light.color.setHex(fixed ? 0x22c55e : 0xff2222);
      lever.rotation.x = fixed ? -0.6 : 0.4;
      sparks.visible = !fixed;
    },
  };
}

export function createLockerMesh(lk) {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.45, metalness: 0.68 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x151820, roughness: 0.5 });
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.35, 0.08), metal);
  back.position.set(0, 1.175, -0.32);
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.35, 0.68), metal);
  sideL.position.set(-0.44, 1.175, 0);
  const sideR = sideL.clone();
  sideR.position.x = 0.44;
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.68), metal);
  top.position.set(0, 2.31, 0);

  // Hinged door pivot at left front edge so animatronics can kick it wide open!
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-0.42, 0, 0.32);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.84, 2.22, 0.05), metal);
  door.position.set(0.42, 1.13, 0);
  door.castShadow = true;
  doorPivot.add(door);
  for (let v = 0; v < 4; v++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.07), dark);
    slot.position.set(0.42, 1.75 - v * 0.11, 0.01);
    doorPivot.add(slot);
  }
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.06), dark);
  handle.position.set(0.74, 1.15, 0.04);
  const ledMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.06), ledMat);
  led.position.set(0.42, 2.15, 0.03);
  doorPivot.add(handle, led);

  g.add(back, sideL, sideR, top, doorPivot);
  g.position.set(lk.x, 0, lk.z);
  g.rotation.y = lk.ry;
  g.userData = { doorPivot, ledMat, bustTimer: 0 };
  return g;
}

export function createVentTile(TEX, col, row, ventFans) {
  const cx = (col + 0.5) * TILE_SIZE;
  const cz = (row + 0.5) * TILE_SIZE;
  const isNS = isVentNorthSouth(col, row);
  const g = new THREE.Group();
  g.position.set(cx, 0, cz);
  if (!isNS) g.rotation.y = Math.PI / 2;

  const wallMat = new THREE.MeshStandardMaterial({ map: TEX.wall, roughness: 0.85 });
  const ventMat = new THREE.MeshStandardMaterial({ map: TEX.ventMetal, roughness: 0.4, metalness: 0.78 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x232730, roughness: 0.35, metalness: 0.8 });
  const hazMat = new THREE.MeshStandardMaterial({ map: TEX.hazard, roughness: 0.5 });

  const upperWall = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE, 2.45, TILE_SIZE), wallMat);
  upperWall.position.y = 1.35 + 1.225;
  g.add(upperWall);

  const sideBlockL = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.35, TILE_SIZE), wallMat);
  sideBlockL.position.set(-1.625, 0.675, 0);
  const sideBlockR = sideBlockL.clone();
  sideBlockR.position.x = 1.625;
  g.add(sideBlockL, sideBlockR);

  const ductWallL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.28, TILE_SIZE * 0.99), ventMat);
  ductWallL.position.set(-1.22, 0.64, 0);
  const ductWallR = ductWallL.clone();
  ductWallR.position.x = 1.22;
  const ductCeil = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.08, TILE_SIZE * 0.99), ventMat);
  ductCeil.position.set(0, 1.28, 0);
  const ductFloor = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.05, TILE_SIZE * 0.99), ventMat);
  ductFloor.position.set(0, 0.025, 0);
  g.add(ductWallL, ductWallR, ductCeil, ductFloor);

  [-1.94, 1.94].forEach((endZ) => {
    const collarTop = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.16, 0.16), hazMat);
    collarTop.position.set(0, 1.32, endZ);
    const collarL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.32, 0.16), frameMat);
    collarL.position.set(-1.3, 0.66, endZ);
    const collarR = collarL.clone();
    collarR.position.x = 1.3;
    g.add(collarTop, collarL, collarR);
  });

  const vBlades = new THREE.Group();
  vBlades.position.set(0, 1.2, 0);
  for (let b = 0; b < 4; b++) {
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.95), ventMat);
    bl.rotation.y = (b * Math.PI) / 4;
    vBlades.add(bl);
  }
  ventFans.push(vBlades);

  const ledStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.04, TILE_SIZE * 0.8),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  ledStrip.position.set(-1.14, 1.05, 0);
  g.add(vBlades, ledStrip);
  return g;
}

export function createBlastDoor(TEX, ch, cx, cz, vertical = false) {
  const group = new THREE.Group();
  group.position.set(cx, 0, cz);
  if (vertical) group.rotation.y = Math.PI / 2;

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1d1f26, roughness: 0.4, metalness: 0.7 });
  const doorColors = { R: 0xc92a2a, B: 0x1c7ed6, G: 0x16a34a, E: 0xe6b800, S: 0x475569 };
  const panelMat = new THREE.MeshStandardMaterial({ color: doorColors[ch] || 0x94a3b8, roughness: 0.45, metalness: 0.5 });

  const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.8, TILE_SIZE * 0.98), frameMat);
  pillarL.position.set(-TILE_SIZE / 2 + 0.22, 1.9, 0);
  const pillarR = pillarL.clone();
  pillarR.position.x = TILE_SIZE / 2 - 0.22;
  const header = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE, 0.45, TILE_SIZE * 0.98), frameMat);
  header.position.set(0, 3.6, 0);
  group.add(pillarL, pillarR, header);

  const panel = new THREE.Group();
  const slab = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE - 0.7, 3.45, 0.45), panelMat);
  slab.position.y = 1.72;
  slab.castShadow = true;
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(TILE_SIZE - 0.68, 0.35, 0.48),
    new THREE.MeshStandardMaterial({ map: TEX.hazard, roughness: 0.5 })
  );
  stripe.position.y = 0.25;
  const lockPadMat = new THREE.MeshBasicMaterial({ color: doorColors[ch] || 0x38bdf8 });
  const lockPad = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.52), lockPadMat);
  lockPad.position.y = 1.65;
  panel.add(slab, stripe, lockPad);
  group.add(panel);

  if (ch === 'E') {
    const exitCanvas = document.createElement('canvas');
    exitCanvas.width = 256;
    exitCanvas.height = 96;
    const ectx = exitCanvas.getContext('2d');
    ectx.fillStyle = '#061f12';
    ectx.fillRect(0, 0, 256, 96);
    ectx.strokeStyle = '#22c55e';
    ectx.lineWidth = 6;
    ectx.strokeRect(4, 4, 248, 88);
    ectx.fillStyle = '#4ade80';
    ectx.font = 'bold 42px sans-serif';
    ectx.textAlign = 'center';
    ectx.textBaseline = 'middle';
    ectx.fillText('USCITA', 128, 48);
    const exitTex = new THREE.CanvasTexture(exitCanvas);
    exitTex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.55, 0.14),
      new THREE.MeshBasicMaterial({ map: exitTex })
    );
    sign.position.set(0, 3.6, -0.35);
    group.add(sign);
  }

  return { group, panel, panelMat, lockPadMat, unlocked: false, open: false, breachCount: 0, broken: false, hitFlash: 0 };
}

export function createSecurityCameraProp(camCfg) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x22252e, metalness: 0.6, roughness: 0.4 });
  const mount = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.25), mat);
  const camHead = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.36), mat);
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xff1111 });
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), ledMat);
  led.position.set(0.05, 0.04, 0.19);
  camHead.add(body, led);
  camHead.position.set(0, -0.05, 0.15);
  g.add(mount, camHead);
  g.position.set(camCfg.x, camCfg.y, camCfg.z);
  g.rotation.y = camCfg.yaw + Math.PI;
  return { group: g, head: camHead, ledMat, phase: camCfg.id * 1.3, broken: false, punchTimer: 0 };
}

export function createCoffeePickup(x, z, y = 0.0, ry = 0) {
  const g = new THREE.Group();
  const cup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.08, 0.28, 12),
    new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.45 })
  );
  cup.position.y = 0.14;
  const lid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 0.04, 12),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
  );
  lid.position.y = 0.3;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.016, 8, 18),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: y > 0.05 ? 0.48 : 0.75 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.02;
  g.add(cup, lid, ring);
  g.position.set(x, y, z);
  g.rotation.y = ry;
  g.userData = { baseY: y, onSurface: y > 0.05 };
  return g;
}

export function createKeyPickup(TEX, keyObj) {
  const kColors = { red: 0xff2b2b, blue: 0x2b8bff, green: 0x22c55e, gold: 0xffd700 };
  const col = kColors[keyObj.id] || 0xfacc15;
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: col,
    emissive: col,
    emissiveIntensity: 0.9,
    metalness: 0.75,
    roughness: 0.2,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 8, 16), mat);
  ring.position.y = 0.24;
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), mat);
  gem.position.y = 0.24;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.48, 8), mat);
  shaft.position.y = -0.14;
  const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.06), mat);
  t1.position.set(0.09, -0.24, 0);
  const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.07, 0.06), mat);
  t2.position.set(0.11, -0.35, 0);
  const glowSp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: TEX.glow,
      color: kColors[keyObj.id],
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
    })
  );
  glowSp.scale.set(2.3, 2.3, 1);
  g.add(ring, gem, shaft, t1, t2, glowSp);
  g.position.set(keyObj.x, 1.15, keyObj.z);
  return g;
}

// =========================================================
// OGGETTI LANCIABILI REALISTICI (BLENDER-GRADE LATHE & MULTI-PART)
// =========================================================
const PROP_MAT_CACHE = new Map();
function getSharedPropMat(key, factory) {
  if (!PROP_MAT_CACHE.has(key)) PROP_MAT_CACHE.set(key, factory());
  return PROP_MAT_CACHE.get(key);
}

export function createThrowablePropMesh(propType, TEX) {
  const g = new THREE.Group();
  const darkMetal = getSharedPropMat('darkMetal', () => new THREE.MeshStandardMaterial({ color: 0x1e2430, metalness: 0.78, roughness: 0.34 }));
  const chromeMat = getSharedPropMat('chrome', () => new THREE.MeshStandardMaterial({ color: 0xd4dde8, metalness: 0.9, roughness: 0.16 }));
  const brassMat = getSharedPropMat('brass', () => new THREE.MeshStandardMaterial({ color: 0xd99b26, metalness: 0.82, roughness: 0.24 }));

  if (propType === 'chair') {
    // Sculpted restaurant bistro chair with contoured backrest slats, cushion & H-stretcher rails
    const frameM = getSharedPropMat('chairFrame', () => new THREE.MeshStandardMaterial({ color: 0x4a2c18, roughness: 0.56 }));
    const seatM = getSharedPropMat('chairSeat', () => new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.65 }));
    const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.045, 0.44), frameM);
    seatBase.position.y = 0.45;
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.055, 0.4), seatM);
    cushion.position.y = 0.49;
    g.add(seatBase, cushion);
    [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.017, 0.46, 8), frameM);
      leg.position.set(lx, 0.23, lz);
      g.add(leg);
    });
    const railL = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 6), frameM);
    railL.rotation.x = Math.PI / 2;
    railL.position.set(-0.19, 0.16, 0);
    const railR = railL.clone();
    railR.position.x = 0.19;
    const railMid = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.38, 6), frameM);
    railMid.rotation.z = Math.PI / 2;
    railMid.position.set(0, 0.16, 0);
    g.add(railL, railR, railMid);
    [-0.19, 0.19].forEach((bx) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.5, 8), frameM);
      post.position.set(bx, 0.72, -0.19);
      post.rotation.x = -0.08;
      g.add(post);
    });
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 0.036), frameM);
    topRail.position.set(0, 0.94, -0.21);
    g.add(topRail);
    [-0.09, 0, 0.09].forEach((sx) => {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.38, 0.02), frameM);
      slat.position.set(sx, 0.71, -0.2);
      slat.rotation.x = -0.07;
      g.add(slat);
    });
  } else if (propType === 'bottle') {
    // Contoured LatheGeometry glass wine/soda bottle with shoulder, foil cap & paper label
    const glass = getSharedPropMat('bottleGlass', () => new THREE.MeshStandardMaterial({
      color: 0x16a34a,
      roughness: 0.08,
      metalness: 0.18,
      transparent: true,
      opacity: 0.9,
    }));
    const pts = [
      new THREE.Vector2(0.005, 0.0),
      new THREE.Vector2(0.072, 0.0),
      new THREE.Vector2(0.078, 0.04),
      new THREE.Vector2(0.076, 0.24),
      new THREE.Vector2(0.068, 0.285),
      new THREE.Vector2(0.032, 0.335),
      new THREE.Vector2(0.026, 0.42),
      new THREE.Vector2(0.031, 0.435),
      new THREE.Vector2(0.024, 0.445),
    ];
    const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 16), glass);
    const label = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0785, 0.0785, 0.12, 16, 1, true),
      getSharedPropMat('bottleLbl', () => new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.78 }))
    );
    label.position.y = 0.15;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.029, 0.052, 12), brassMat);
    cap.position.y = 0.42;
    g.add(body, label, cap);
  } else if (propType === 'extinguisher') {
    // High-detail CO2 Fire Extinguisher: Lathe domed tank, pressure gauge, squeeze lever, curved hose & flared horn
    const red = getSharedPropMat('extRed', () => new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.55, roughness: 0.24 }));
    const tankPts = [
      new THREE.Vector2(0.005, 0.0),
      new THREE.Vector2(0.105, 0.0),
      new THREE.Vector2(0.114, 0.03),
      new THREE.Vector2(0.114, 0.46),
      new THREE.Vector2(0.095, 0.53),
      new THREE.Vector2(0.045, 0.575),
      new THREE.Vector2(0.032, 0.61),
    ];
    const tank = new THREE.Mesh(new THREE.LatheGeometry(tankPts, 16), red);
    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.116, 0.116, 0.16, 16, 1, true),
      getSharedPropMat('extLbl', () => new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }))
    );
    stripe.position.y = 0.29;
    const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.08, 10), brassMat);
    valve.position.y = 0.63;
    const leverTop = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.024, 0.17), darkMetal);
    leverTop.position.set(0, 0.68, -0.05);
    leverTop.rotation.x = 0.22;
    const leverBot = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.024, 0.15), darkMetal);
    leverBot.position.set(0, 0.63, -0.06);
    const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.02, 10), chromeMat);
    gauge.rotation.x = Math.PI / 2;
    gauge.position.set(0, 0.625, 0.042);
    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.03, 0.62, 0.02),
      new THREE.Vector3(0.14, 0.56, 0.04),
      new THREE.Vector3(0.16, 0.36, 0.07),
      new THREE.Vector3(0.12, 0.26, 0.12),
    ]);
    const hose = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 12, 0.016, 7, false), darkMetal);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.14, 10, 1, true), darkMetal);
    horn.position.set(0.115, 0.2, 0.15);
    horn.rotation.x = Math.PI * 0.72;
    g.add(tank, stripe, valve, leverTop, leverBot, gauge, hose, horn);
  } else if (propType === 'monitor') {
    // Detailed Retro CRT Monitor: beveled front bezel, tapered rear casing, recessed glass screen, LED & swivel base
    const beige = getSharedPropMat('crtCase', () => new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.48, metalness: 0.28 }));
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.4, 0.16), beige);
    bezel.position.set(0, 0.29, 0.08);
    const rear = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.3, 0.24), beige);
    rear.position.set(0, 0.29, -0.1);
    const standNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.08, 12), darkMetal);
    standNeck.position.y = 0.06;
    const standBase = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.035, 0.28), beige);
    standBase.position.y = 0.02;
    const scr = new THREE.Mesh(
      new THREE.PlaneGeometry(0.38, 0.28),
      new THREE.MeshBasicMaterial({ map: TEX.arcadeScreen || null, color: 0x38bdf8 })
    );
    scr.position.set(0, 0.30, 0.164);
    const pwrLed = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    pwrLed.position.set(0.17, 0.135, 0.165);
    g.add(bezel, rear, standNeck, standBase, scr, pwrLed);
  } else if (propType === 'toolbox') {
    // Gabled steel mechanic toolbox with twin chrome latches & tubular handle
    const red = getSharedPropMat('tbRed', () => new THREE.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.68, roughness: 0.32 }));
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.26), red);
    base.position.y = 0.1;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.5, 4), red);
    lid.rotation.z = Math.PI / 2;
    lid.rotation.x = Math.PI / 4;
    lid.position.y = 0.24;
    [-0.14, 0.14].forEach((lx) => {
      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.022), chromeMat);
      latch.position.set(lx, 0.19, 0.136);
      g.add(latch);
    });
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.016, 6, 12, Math.PI), chromeMat);
    handle.position.set(0, 0.3, 0);
    g.add(base, lid, handle);
  } else if (propType === 'cake') {
    // 2-tier frosted birthday cake on platter with strawberries & 3 candles
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.025, 16), chromeMat);
    plate.position.y = 0.014;
    const tier1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.23, 0.24, 0.13, 16),
      getSharedPropMat('cakePink', () => new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.52 }))
    );
    tier1.position.y = 0.09;
    const tier2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.16, 0.1, 16),
      getSharedPropMat('cakeCream', () => new THREE.MeshStandardMaterial({ color: 0xfff1f2, roughness: 0.38 }))
    );
    tier2.position.y = 0.20;
    const berryM = getSharedPropMat('berry', () => new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.3 }));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), berryM);
      b.position.set(Math.cos(a) * 0.19, 0.165, Math.sin(a) * 0.19);
      g.add(b);
    }
    const flameM = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    [[-0.05, 0.02], [0, -0.04], [0.05, 0.02]].forEach(([cx, cz], idx) => {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 6), new THREE.MeshBasicMaterial({ color: idx === 1 ? 0x38bdf8 : 0xf472b6 }));
      c.position.set(cx, 0.29, cz);
      const fl = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.04, 6), flameM);
      fl.position.set(cx, 0.36, cz);
      g.add(c, fl);
    });
    g.add(plate, tier1, tier2);
  } else if (propType === 'lamp') {
    // Articulated brass architect desk lamp
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.045, 14), brassMat);
    base.position.y = 0.024;
    const arm1 = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.26, 8), brassMat);
    arm1.position.set(-0.04, 0.15, 0);
    arm1.rotation.z = 0.28;
    const joint = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), darkMetal);
    joint.position.set(-0.08, 0.27, 0);
    const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.22, 8), brassMat);
    arm2.position.set(0.0, 0.35, 0);
    arm2.rotation.z = -0.62;
    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.18, 14, 1, true),
      getSharedPropMat('lampShade', () => new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.42, side: THREE.DoubleSide }))
    );
    shade.position.set(0.08, 0.4, 0);
    shade.rotation.z = -0.32;
    g.add(base, arm1, joint, arm2, shade);
  } else if (propType === 'books') {
    // Tilted stack of 4 hardcover books with cream page blocks & gold spine bands
    const cols = [0x991b1b, 0x1d4ed8, 0x15803d, 0x6d28d9];
    const pageM = getSharedPropMat('pages', () => new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.85 }));
    cols.forEach((c, i) => {
      const bk = new THREE.Group();
      const cover = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.062, 0.23), new THREE.MeshStandardMaterial({ color: c, roughness: 0.65 }));
      const pages = new THREE.Mesh(new THREE.BoxGeometry(0.305, 0.048, 0.215), pageM);
      pages.position.x = 0.012;
      const spineBand = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.018, 0.234), brassMat);
      spineBand.position.x = -0.158;
      bk.add(cover, pages, spineBand);
      bk.position.y = 0.032 + i * 0.064;
      bk.rotation.y = (i - 1.5) * 0.22;
      g.add(bk);
    });
  } else if (propType === 'trashbin') {
    const binM = getSharedPropMat('galvBin', () => new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.76, roughness: 0.34, side: THREE.DoubleSide }));
    const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.165, 0.46, 16, 1, true), binM);
    bin.position.y = 0.23;
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.165, 16), darkMetal);
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.y = 0.01;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.018, 8, 18), darkMetal);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.46;
    const midRib = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.009, 6, 18), chromeMat);
    midRib.rotation.x = Math.PI / 2;
    midRib.position.y = 0.24;
    g.add(bin, bottom, rim, midRib);
  } else if (propType === 'speaker') {
    // Ported Hi-Fi studio speaker with recessed woofer cone, dust cap, tweeter & bass port
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.54, 0.28),
      getSharedPropMat('spkCab', () => new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.52 }))
    );
    cab.position.y = 0.27;
    const wooferRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.016, 8, 16), chromeMat);
    wooferRing.position.set(0, 0.21, 0.142);
    const wooferCone = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.045, 14), darkMetal);
    wooferCone.rotation.x = -Math.PI / 2;
    wooferCone.position.set(0, 0.21, 0.128);
    const dustCap = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.6 }));
    dustCap.position.set(0, 0.21, 0.135);
    const tweeter = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.01, 8, 14), brassMat);
    tweeter.position.set(0, 0.41, 0.142);
    const port = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.02, 10), new THREE.MeshBasicMaterial({ color: 0x050507 }));
    port.rotation.x = Math.PI / 2;
    port.position.set(0, 0.07, 0.14);
    g.add(cab, wooferRing, wooferCone, dustCap, tweeter, port);
  } else if (propType === 'stool') {
    // Turned diner barstool with tufted leather cushion, splayed chrome legs & footrest ring
    const seat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.20, 0.075, 16),
      getSharedPropMat('stoolLeather', () => new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45 }))
    );
    seat.position.y = 0.5;
    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.208, 0.014, 8, 18), chromeMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.47;
    const footRing = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.012, 8, 18), chromeMat);
    footRing.rotation.x = Math.PI / 2;
    footRing.position.y = 0.16;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.5, 8), chromeMat);
      leg.position.set(Math.cos(a) * 0.155, 0.24, Math.sin(a) * 0.155);
      leg.rotation.z = Math.cos(a) * 0.11;
      leg.rotation.x = -Math.sin(a) * 0.11;
      g.add(leg);
    }
    g.add(seat, trim, footRing);
  } else if (propType === 'vase') {
    // Sculpted LatheGeometry ceramic amphora vase with gilded lip & collar
    const vaseMat = getSharedPropMat('vaseCer', () => new THREE.MeshStandardMaterial({ color: 0x7e22ce, roughness: 0.18, metalness: 0.22 }));
    const vPts = [
      new THREE.Vector2(0.006, 0.0),
      new THREE.Vector2(0.10, 0.0),
      new THREE.Vector2(0.085, 0.045),
      new THREE.Vector2(0.165, 0.18),
      new THREE.Vector2(0.155, 0.29),
      new THREE.Vector2(0.075, 0.37),
      new THREE.Vector2(0.082, 0.45),
      new THREE.Vector2(0.115, 0.50),
      new THREE.Vector2(0.095, 0.51),
    ];
    const body = new THREE.Mesh(new THREE.LatheGeometry(vPts, 18), vaseMat);
    const goldBand = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.01, 6, 16), brassMat);
    goldBand.rotation.x = Math.PI / 2;
    goldBand.position.y = 0.37;
    g.add(body, goldBand);
  } else if (propType === 'crate') {
    // Reinforced slatted wooden supply crate with diagonal cross-brace & iron corner brackets
    const woodM = getSharedPropMat('crateWood', () => new THREE.MeshStandardMaterial({ map: TEX.wood, roughness: 0.78 }));
    const frameM = getSharedPropMat('crateFrame', () => new THREE.MeshStandardMaterial({ color: 0x6b3e1b, roughness: 0.72 }));
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), woodM);
    core.position.y = 0.26;
    g.add(core);
    [-0.24, 0.24].forEach((off) => {
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.53, 0.06, 0.06), frameM);
      topBar.position.set(0, 0.48, off);
      const botBar = topBar.clone();
      botBar.position.y = 0.04;
      const sideBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.53), frameM);
      sideBar.position.set(off, 0.48, 0);
      const sideBot = sideBar.clone();
      sideBot.position.y = 0.04;
      const diag = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.055, 0.03), frameM);
      diag.position.set(0, 0.26, off * 1.03);
      diag.rotation.z = Math.PI / 4;
      g.add(topBar, botBar, sideBar, sideBot, diag);
    });
  } else {
    // pizza_stack
    const pm = getSharedPropMat('pizzaBox', () => new THREE.MeshStandardMaterial({ map: TEX.pizzaBox, roughness: 0.72 }));
    const twineM = getSharedPropMat('twine', () => new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.8 }));
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.062, 0.48), pm);
      b.position.y = 0.032 + i * 0.065;
      b.rotation.y = (i - 1) * 0.14;
      g.add(b);
    }
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.205, 0.022), twineM);
    strap.position.y = 0.1;
    g.add(strap);
  }
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.34, 16),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.025;
  g.add(ring);
  g.userData = { propType, ring };
  return g;
}

// =========================================================
// GRIGLIA VENTOLA SOFFITTO (AMBUSH / DROP-DOWN JUMPSCARE)
// =========================================================
export function createCeilingVentGrate(TEX, x, z) {
  const g = new THREE.Group();
  const steelMat = getSharedPropMat('ventSteel', () => new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.78,
    roughness: 0.36,
  }));
  const darkShaftMat = getSharedPropMat('ventShaft', () => new THREE.MeshBasicMaterial({ color: 0x020306 }));

  // Dark duct recess right under ceiling
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 1.18), darkShaftMat);
  shaft.position.y = 0.04;
  g.add(shaft);

  // Outer industrial riveted frame
  const f1 = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.08, 0.1), steelMat);
  f1.position.set(0, -0.02, -0.62);
  const f2 = f1.clone();
  f2.position.z = 0.62;
  const f3 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 1.34), steelMat);
  f3.position.set(-0.62, -0.02, 0);
  const f4 = f3.clone();
  f4.position.x = 0.62;
  g.add(f1, f2, f3, f4);

  // Hinged louvered hatch pivot (rattles on telegraph, slams open when animatronic drops!)
  const hatch = new THREE.Group();
  hatch.position.set(0, -0.05, -0.58);
  const hatchFrame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.04, 1.16), steelMat);
  hatchFrame.position.set(0, 0, 0.58);
  hatch.add(hatchFrame);
  for (let i = 0; i < 6; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.055, 0.045), darkShaftMat);
    slat.position.set(0, -0.008, 0.14 + i * 0.18);
    slat.rotation.x = 0.35;
    hatch.add(slat);
  }
  g.add(hatch);

  g.position.set(x, 3.74, z);
  g.userData = { hatch, rattleTimer: 0, openTimer: 0 };
  return g;
}

// =========================================================
// NUOVI VIEWMODEL ARMI, UTILITY & OGGETTI (ARSENALE 21 PEZZI)
// =========================================================
export function createDoubleBarrelViewmodel() {
  const root = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0x262a34, metalness: 0.9, roughness: 0.24 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b3216, roughness: 0.58 });
  const bL = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.58, 10), steel);
  bL.rotation.x = Math.PI / 2;
  bL.position.set(-0.026, 0.022, -0.32);
  const bR = bL.clone();
  bR.position.x = 0.026;
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.09, 0.26), wood);
  stock.position.set(0, -0.02, 0.14);
  stock.rotation.x = 0.15;
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.055, 0.22), wood);
  grip.position.set(0, -0.015, -0.18);
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xff9f1c,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const muzzleFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), flashMat);
  muzzleFlash.position.set(0, 0.022, -0.66);
  root.add(bL, bR, stock, grip, muzzleFlash);
  for (const x of [-0.026, 0.026]) root.add(barrelCollar(x, 0.022, -0.618, 0.025, steel));
  root.position.set(0.24, -0.24, -0.44);
  return { group: root, muzzleFlash, flashMat };
}

export function createAutoShotgunViewmodel() {
  const root = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x151820, metalness: 0.84, roughness: 0.28 });
  const orange = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.1, 0.42), dark);
  body.position.set(0, 0, -0.12);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.36, 10), dark);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.02, -0.42);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.07, 12), dark);
  drum.rotation.x = Math.PI / 2;
  drum.position.set(0, -0.09, -0.16);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.016, 0.32), orange);
  stripe.position.set(0, 0.02, -0.14);
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffb703,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const muzzleFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), flashMat);
  muzzleFlash.position.set(0, 0.02, -0.64);
  root.add(body, barrel, drum, stripe, muzzleFlash);
  root.add(barrelCollar(0, 0.02, -0.608, 0.027, dark));
  for (let i = 0; i < 5; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.009, 0.025), dark);
    rib.position.set(0, 0.055, -0.31 + i * 0.044);
    rib.userData.liveryZone = 'hardware';
    root.add(rib);
  }
  root.position.set(0.24, -0.24, -0.44);
  return { group: root, muzzleFlash, flashMat };
}

export function createRPGViewmodel() {
  const root = new THREE.Group();
  const olive = new THREE.MeshStandardMaterial({ color: 0x365314, metalness: 0.45, roughness: 0.55 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.28 });
  const warheadMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, metalness: 0.5, roughness: 0.35 });
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.72, 14), steel);
  tube.rotation.x = Math.PI / 2;
  tube.position.set(0, 0.02, -0.16);
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.32, 14), olive);
  sleeve.rotation.x = Math.PI / 2;
  sleeve.position.set(0, 0.02, -0.18);
  const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.24, 12), warheadMat);
  warhead.rotation.x = -Math.PI / 2;
  warhead.position.set(0, 0.02, -0.62);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.13, 0.055), olive);
  grip.position.set(0, -0.09, -0.14);
  root.add(tube, sleeve, warhead, grip);
  root.add(barrelCollar(0, 0.02, -0.53, 0.054, steel));
  root.add(barrelCollar(0, 0.02, 0.207, 0.052, steel));
  root.position.set(0.26, -0.22, -0.4);
  return { group: root, warhead };
}

export function createBowViewmodel() {
  const root = new THREE.Group();
  const limbMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.52 });
  const stringMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.014, 8, 18, Math.PI * 1.15), limbMat);
  arc.rotation.z = -Math.PI * 0.57;
  arc.rotation.y = Math.PI / 2;
  const bowStr = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.62, 6), stringMat);
  bowStr.position.set(0, 0, 0.05);
  const arrow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.006, 0.006, 0.55, 6),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.6 })
  );
  arrow.rotation.x = Math.PI / 2;
  arrow.position.set(0.02, 0, -0.18);
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.016, 0.06, 6),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9 })
  );
  tip.rotation.x = -Math.PI / 2;
  tip.position.set(0.02, 0, -0.48);
  root.add(arc, bowStr, arrow, tip);
  root.position.set(0.26, -0.18, -0.48);
  root.rotation.set(0.02, -0.08, -0.18);
  return { group: root, arrow };
}

export function createDaggerViewmodel() {
  const root = new THREE.Group();
  const blade = new THREE.Mesh(
    new THREE.ConeGeometry(0.026, 0.3, 4),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.15 })
  );
  blade.position.y = 0.18;
  blade.scale.set(0.45, 1, 1);
  const guard = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.018, 0.026),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8 })
  );
  guard.position.y = 0.03;
  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.018, 0.13, 8),
    new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.7 })
  );
  grip.position.y = -0.04;
  root.add(blade, guard, grip);
  root.position.set(0.28, -0.24, -0.42);
  root.rotation.set(-0.48, -0.22, 0.22);
  return { group: root };
}

export function createKnucklesViewmodel() {
  const root = new THREE.Group();
  const brass = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.92, roughness: 0.2 });
  for (let i = 0; i < 4; i++) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.008, 8, 12), brass);
    r.position.set(-0.066 + i * 0.044, 0.02, 0);
    root.add(r);
  }
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.025), brass);
  palm.position.set(0, -0.022, 0);
  root.add(palm);
  root.position.set(0.24, -0.22, -0.4);
  root.rotation.set(-0.18, -0.35, 0.12);
  return { group: root };
}

export function createBatViewmodel() {
  const root = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.56 });
  const grip = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  const nailM = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.95, roughness: 0.2 });
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.018, 0.52, 12), wood);
  barrel.position.y = 0.14;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.18, 10), grip);
  handle.position.y = -0.18;
  for (let i = 0; i < 6; i++) {
    const nail = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.055, 6), nailM);
    const a = (i * Math.PI * 2) / 6;
    nail.position.set(Math.cos(a) * 0.042, 0.24 + (i % 3) * 0.055, Math.sin(a) * 0.042);
    nail.rotation.z = -Math.cos(a) * 1.3;
    nail.rotation.x = Math.sin(a) * 1.3;
    root.add(nail);
  }
  root.add(barrel, handle);
  root.position.set(0.32, -0.26, -0.45);
  root.rotation.set(-0.35, -0.18, 0.22);
  return { group: root };
}

export function createEMPViewmodel() {
  const root = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.072, 14, 12),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.25 })
  );
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.01, 8, 18), ringMat);
  const r2 = r1.clone();
  r2.rotation.y = Math.PI / 2;
  root.add(body, r1, r2);
  root.position.set(0.28, -0.24, -0.46);
  return { group: root, r1, r2 };
}

export function createDecoyViewmodel() {
  const root = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.1, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.4 })
  );
  const speaker = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.036, 0.015, 12),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
  );
  speaker.rotation.x = Math.PI / 2;
  speaker.position.set(-0.025, 0, 0.032);
  const ant = new THREE.Mesh(
    new THREE.CylinderGeometry(0.004, 0.004, 0.18, 6),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9 })
  );
  ant.position.set(0.05, 0.12, 0);
  root.add(body, speaker, ant);
  root.position.set(0.28, -0.24, -0.46);
  return { group: root };
}

export function createConsumableViewmodel(itemId) {
  const root = new THREE.Group();
  if (itemId === 'energy_drink') {
    const can = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, 0.16, 14),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x15803d, emissiveIntensity: 0.4, metalness: 0.7, roughness: 0.2 })
    );
    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044, 0.044, 0.035, 14),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    root.add(can, stripe);
  } else if (itemId === 'adrenaline') {
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.16, 10),
      new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: 0.6 })
    );
    const needle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.004, 0.004, 0.08, 6),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9 })
    );
    needle.position.y = 0.12;
    root.add(tube, needle);
  } else if (itemId === 'medkit_bag') {
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.12, 0.07),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 })
    );
    const cr1 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.022, 0.075), new THREE.MeshBasicMaterial({ color: 0xdc2626 }));
    const cr2 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.07, 0.075), new THREE.MeshBasicMaterial({ color: 0xdc2626 }));
    root.add(bag, cr1, cr2);
  } else if (itemId === 'battery_pack') {
    const bat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044, 0.044, 0.14, 12),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.45, metalness: 0.6 })
    );
    root.add(bat);
  } else {
    // ammo_pouch
    const pouch = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.11, 0.09),
      new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.65 })
    );
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.025, 0.095), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    root.add(pouch, belt);
  }
  root.position.set(0.28, -0.24, -0.45);
  root.rotation.set(0.15, -0.2, 0.1);
  return { group: root };
}

export function createExplosionMesh(x, z, color = 0xff6b00) {
  const g = new THREE.Group();
  const domeMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.94,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 12), domeMat);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.85, 16), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.1;
  g.add(dome, ring);
  g.position.set(x, 0.35, z);
  g.userData = { dome, domeMat, ring, ringMat };
  return g;
}

// =========================================================
// SISTEMA LIVREE ARMI PBR (Con Cache Materiali & Animazioni)
// =========================================================
const LIVERY_MAT_CACHE = new Map();

export function getLiveryMaterial(liveryId, TEX) {
  if (!liveryId || liveryId === 'default') return null;
  if (LIVERY_MAT_CACHE.has(liveryId)) return LIVERY_MAT_CACHE.get(liveryId);
  const spec = WEAPON_LIVERIES.find((l) => l.id === liveryId);
  if (!spec || spec.id === 'default') return null;

  const tex = TEX && TEX.liveries ? TEX.liveries[spec.pattern] || TEX.liveries[spec.id] || null : null;
  const fallbackColor = spec.color ?? spec.baseColor ?? 0xffffff;
  const isCarbon = spec.category === 'carbon';
  const isGold = spec.category === 'gold';
  const mat = new THREE.MeshStandardMaterial({
    color: tex ? 0xffffff : fallbackColor,
    map: tex,
    bumpMap: tex,
    bumpScale: isCarbon ? 0.045 : isGold ? 0.032 : 0.022,
    metalness: Math.min(0.98, (spec.metalness ?? 0.55) + (isGold ? 0.12 : 0.05)),
    roughness: Math.max(0.08, (spec.roughness ?? 0.3) - (isGold ? 0.06 : 0.03)),
    envMapIntensity: isGold ? 1.85 : 1.55,
    emissive: new THREE.Color(spec.emissive || 0x000000),
    emissiveMap: spec.animated || spec.category === 'neon' || spec.id === 'gold_damascus' ? tex : null,
    emissiveIntensity: spec.emissiveIntensity || 0,
  });
  mat.userData = {
    liveryId: spec.id,
    animated: !!spec.animated,
    baseEmissiveIntensity: spec.emissiveIntensity || 0,
    pattern: spec.pattern || spec.id,
  };
  LIVERY_MAT_CACHE.set(liveryId, mat);
  return mat;
}

export function updateAnimatedLiveryMaterials(dt, now) {
  for (const mat of LIVERY_MAT_CACHE.values()) {
    if (!mat.userData || !mat.userData.animated) continue;
    const pat = mat.userData.pattern;
    if (mat.map) {
      if (pat === 'anim_magma' || pat === 'anim_lava_gold') {
        mat.map.offset.x = (mat.map.offset.x + dt * 0.16) % 1;
        mat.map.offset.y = (mat.map.offset.y + dt * 0.09) % 1;
      } else if (pat === 'anim_circuit') {
        mat.map.offset.x = (mat.map.offset.x + dt * 0.28) % 1;
      } else if (pat === 'anim_holo') {
        mat.map.offset.x = (mat.map.offset.x + dt * 0.22) % 1;
        mat.map.offset.y = (mat.map.offset.y - dt * 0.14 + 1) % 1;
      } else if (pat === 'anim_galaxy') {
        mat.map.offset.x = (mat.map.offset.x + dt * 0.07) % 1;
        mat.map.offset.y = (mat.map.offset.y + dt * 0.05) % 1;
      } else if (pat === 'anim_matrix') {
        mat.map.offset.y = (mat.map.offset.y - dt * 0.45 + 1) % 1;
      } else {
        mat.map.offset.y = (mat.map.offset.y + dt * 0.42) % 1;
      }
    }
    const baseI = mat.userData.baseEmissiveIntensity || 0.72;
    mat.emissiveIntensity = baseI * (0.8 + Math.sin(now * 0.0055) * 0.28);
  }
}

export function applyLiveryToViewmodel(vmObj, liveryId, TEX) {
  const group = vmObj && vmObj.group ? vmObj.group : vmObj;
  if (!group) return;
  const livMat = getLiveryMaterial(liveryId, TEX);
  const skipSet = new Set();
  if (vmObj && vmObj.muzzleFlash) skipSet.add(vmObj.muzzleFlash);
  if (vmObj && vmObj.led) skipSet.add(vmObj.led);

  // Pass 1: gather eligible meshes and measure geometry volume/dimensions so liveries wrap
  // ONLY primary receiver/chassis/slide/handguard/stock/body panels — keeping barrels, rails,
  // triggers, sights, grips, and small steel hardware in realistic contrasting finishes!
  const candidates = [];
  const tmpSize = new THREE.Vector3();
  group.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    if (skipSet.has(obj)) return;
    if (!obj.userData._origMat) obj.userData._origMat = obj.material;
    const orig = obj.userData._origMat;
    if (orig.isMeshBasicMaterial) return;
    if (orig.transparent && orig.opacity < 0.85) return;

    if (!livMat) {
      obj.material = orig;
      return;
    }

    let vol = 0.0001;
    let minDim = 0.01;
    let maxDim = 0.05;
    let geoType = '';
    if (obj.geometry) {
      geoType = obj.geometry.type || '';
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      if (obj.geometry.boundingBox) {
        obj.geometry.boundingBox.getSize(tmpSize);
        const sx = Math.abs(tmpSize.x * (obj.scale?.x || 1));
        const sy = Math.abs(tmpSize.y * (obj.scale?.y || 1));
        const sz = Math.abs(tmpSize.z * (obj.scale?.z || 1));
        vol = sx * sy * sz;
        minDim = Math.min(sx, sy, sz);
        maxDim = Math.max(sx, sy, sz);
      }
    }
    candidates.push({ obj, orig, vol, minDim, maxDim, geoType });
  });

  if (!livMat || candidates.length === 0) return;

  // Sort descending by volume to identify primary receiver/body chassis panels
  const sorted = [...candidates].sort((a, b) => b.vol - a.vol);
  const maxVol = sorted[0].vol || 0.0001;
  let wrappedCount = 0;

  for (const item of candidates) {
    const { obj, orig, vol, minDim, maxDim, geoType } = item;
    const zone = obj.userData.liveryZone;

    if (zone === 'wrap') {
      obj.material = livMat;
      wrappedCount++;
      continue;
    }
    if (zone === 'hardware') {
      obj.material = orig;
      continue;
    }

    // Automatic hardware preservation for untagged weapon viewmodels:
    // 1. Triggers, rings, springs, and tiny screws/sights/pins
    const isSmallHardware = geoType === 'TorusGeometry' || vol < maxVol * 0.14 || (minDim < 0.018 && maxDim < 0.14);
    // 2. Thin barrels, magazine tubes, rods, prongs, and suppressors
    const isThinBarrel =
      geoType === 'CylinderGeometry' &&
      minDim <= 0.044 &&
      maxDim >= 0.14 &&
      orig.metalness >= 0.65 &&
      vol < maxVol * 0.72;
    // 3. Dark matte polymer grips / rubber handles / lower triggers
    const colSum = orig.color ? orig.color.r + orig.color.g + orig.color.b : 1;
    const isMatteGrip = orig.roughness >= 0.72 && colSum < 0.34 && vol < maxVol * 0.55;
    // 4. High-polish steel/chrome/brass accents (bolts, iron rails, rings) when secondary to main body
    const isAccentMetal = orig.metalness >= 0.86 && vol < maxVol * 0.45;
    // 5. Tilted pistol/foregrip handles
    const isAngledGrip = Math.abs(obj.rotation?.x || 0) > 0.14 && vol < maxVol * 0.5 && obj.position.y < -0.04;

    if (isSmallHardware || isThinBarrel || isMatteGrip || isAccentMetal || isAngledGrip) {
      obj.material = orig;
    } else {
      obj.material = livMat;
      wrappedCount++;
    }
  }

  // Guarantee primary chassis panel(s) always showcase the livery cleanly
  if (wrappedCount === 0) {
    for (const top of sorted) {
      if (top.obj.userData.liveryZone !== 'hardware') {
        top.obj.material = livMat;
        break;
      }
    }
  }
}

export function createWeaponViewmodelById(id) {
  if (id === 'shotgun') return createShotgunViewmodel();
  if (id === 'double_barrel') return createDoubleBarrelViewmodel();
  if (id === 'auto_shotgun') return createAutoShotgunViewmodel();
  if (id === 'pistol') return createPistolViewmodel();
  if (id === 'rpg') return createRPGViewmodel();
  if (id === 'smg') return createSMGViewmodel();
  if (id === 'bow') return createBowViewmodel();
  if (id === 'dagger') return createDaggerViewmodel();
  if (id === 'knuckles') return createKnucklesViewmodel();
  if (id === 'bat') return createBatViewmodel();
  if (id === 'crowbar') return createCrowbarViewmodel();
  if (id === 'taser') return createTaserViewmodel();
  if (id === 'flashbang') return createFlashbangViewmodel();
  if (id === 'trap') return createTrapViewmodel();
  if (id === 'emp') return createEMPViewmodel();
  if (id === 'decoy') return createDecoyViewmodel();
  if (id === 'flashlight') return createFlashlightViewmodel();
  return createConsumableViewmodel(id);
}



// =========================================================
// PROFESSIONAL KITCHEN (Istituto Alberghiero) — shared materials, low draw-call
// =========================================================
let _kitchenMats = null;
function getKitchenMats(TEX) {
  if (_kitchenMats) return _kitchenMats;
  const steelMap = TEX?.brushedSteel || null;
  _kitchenMats = {
    steel: new THREE.MeshStandardMaterial({ color: 0xc9d1d9, map: steelMap, metalness: 0.82, roughness: 0.34 }),
    steelDark: new THREE.MeshStandardMaterial({ color: 0x7b8591, map: steelMap, metalness: 0.78, roughness: 0.42 }),
    black: new THREE.MeshStandardMaterial({ color: 0x15171b, metalness: 0.3, roughness: 0.55 }),
    burner: new THREE.MeshStandardMaterial({ color: 0x3a3f46, metalness: 0.6, roughness: 0.5 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.2, roughness: 0.08, transparent: true, opacity: 0.78 }),
    handle: new THREE.MeshStandardMaterial({ color: 0xe5e7eb, metalness: 0.95, roughness: 0.18 }),
    knob: new THREE.MeshStandardMaterial({ color: 0x0f0f10, roughness: 0.4 }),
    ember: new THREE.MeshStandardMaterial({ color: 0x2a0b05, emissive: 0xff4a1a, emissiveIntensity: 0.55, roughness: 0.6 }),
    copper: new THREE.MeshStandardMaterial({ color: 0xb8643a, metalness: 0.85, roughness: 0.3 }),
    board: new THREE.MeshStandardMaterial({ color: 0xc89a62, map: TEX?.wood || null, roughness: 0.6 }),
    led: new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
  };
  return _kitchenMats;
}

function kBox(w, h, d, mat, x, y, z, cast = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}

// Freestanding stainless prep island (work top y = 0.95) with an undershelf of pots
export function createKitchenIsland(TEX, x, z, rotY = 0) {
  const M = getKitchenMats(TEX);
  const g = new THREE.Group();
  g.add(kBox(2.4, 0.06, 1.1, M.steel, 0, 0.92, 0));
  g.add(kBox(2.3, 0.04, 1.0, M.steelDark, 0, 0.26, 0, false));
  for (const sx of [-1.12, 1.12]) {
    for (const sz of [-0.47, 0.47]) g.add(kBox(0.06, 0.9, 0.06, M.steel, sx, 0.45, sz));
  }
  // splash rail on the working side
  g.add(kBox(2.4, 0.12, 0.03, M.steel, 0, 1.0, -0.54, false));
  // pots on the undershelf
  const potGeo = new THREE.CylinderGeometry(0.2, 0.18, 0.24, 14);
  for (const px of [-0.7, 0.05, 0.75]) {
    const pot = new THREE.Mesh(potGeo, px > 0.5 ? M.copper : M.steelDark);
    pot.position.set(px, 0.4, 0.05);
    g.add(pot);
  }
  // cutting board at the far end of the top (keeps the centre free for props/supplies)
  g.add(kBox(0.48, 0.03, 0.34, M.board, -0.86, 0.965, -0.24, false));
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

// Wall gas range: 4 burners, oven with glowing window, extractor hood above
export function createStoveRange(TEX, x, z, rotY = 0) {
  const M = getKitchenMats(TEX);
  const g = new THREE.Group();
  g.add(kBox(1.8, 0.88, 0.82, M.steel, 0, 0.44, 0));
  g.add(kBox(1.8, 0.05, 0.82, M.black, 0, 0.905, 0, false));
  const ringGeo = new THREE.TorusGeometry(0.15, 0.022, 6, 18);
  const capGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.03, 10);
  for (const bx of [-0.45, 0.45]) {
    for (const bz of [-0.18, 0.2]) {
      const ring = new THREE.Mesh(ringGeo, M.burner);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(bx, 0.94, bz);
      const cap = new THREE.Mesh(capGeo, M.burner);
      cap.position.set(bx, 0.945, bz);
      g.add(ring, cap);
    }
  }
  // oven door + window with a dim ember glow
  g.add(kBox(1.5, 0.5, 0.03, M.steelDark, 0, 0.4, 0.42, false));
  g.add(kBox(1.0, 0.24, 0.02, M.ember, 0, 0.42, 0.44, false));
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.2, 8), M.handle);
  handle.rotation.z = Math.PI / 2;
  handle.position.set(0, 0.7, 0.47);
  g.add(handle);
  const knobGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.04, 10);
  for (let i = 0; i < 4; i++) {
    const k = new THREE.Mesh(knobGeo, M.knob);
    k.rotation.x = Math.PI / 2;
    k.position.set(-0.6 + i * 0.4, 0.8, 0.43);
    g.add(k);
  }
  // extractor hood (trapezoid body + duct up to the ceiling)
  const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 1.05, 0.46, 4, 1), M.steel);
  hood.rotation.y = Math.PI / 4;
  hood.scale.set(1.15, 1, 0.62);
  hood.position.set(0, 2.25, -0.05);
  hood.castShadow = true;
  g.add(hood);
  g.add(kBox(0.42, 1.0, 0.36, M.steelDark, 0, 2.95, -0.18, false));
  // pan resting on a burner
  const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.06, 16), M.black);
  pan.position.set(0.45, 0.98, 0.2);
  g.add(pan);
  g.add(kBox(0.32, 0.03, 0.04, M.black, 0.79, 0.99, 0.2, false));
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

// Tall double-door stainless fridge with temperature display
export function createKitchenFridge(TEX, x, z, rotY = 0) {
  const M = getKitchenMats(TEX);
  const g = new THREE.Group();
  g.add(kBox(1.12, 2.05, 0.78, M.steel, 0, 1.025, 0));
  g.add(kBox(0.005, 1.86, 0.01, M.black, 0, 1.08, 0.395, false));
  const hGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.9, 8);
  for (const hx of [-0.06, 0.06]) {
    const h = new THREE.Mesh(hGeo, M.handle);
    h.position.set(hx, 1.25, 0.43);
    g.add(h);
  }
  g.add(kBox(0.2, 0.08, 0.01, M.black, -0.3, 1.78, 0.395, false));
  g.add(kBox(0.12, 0.04, 0.012, M.led, -0.3, 1.78, 0.401, false));
  g.add(kBox(1.12, 0.1, 0.72, M.black, 0, 0.05, 0.02, false));
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}
