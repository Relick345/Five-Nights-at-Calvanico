import * as THREE from 'three';
import { ENTITIES, SKINS, TILE_SIZE, isVentNorthSouth } from './config.js';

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

// =========================================================
// GUARDIA 3D SCOLPITA (Giocatori Squadra)
// =========================================================
export function buildBlenderGuard(TEX, name, ready, isHostMember, skinId = 'guard', showLabel = true) {
  const sk = SKINS.find((s) => s.id === skinId) || SKINS[0];
  const root = new THREE.Group();
  root.add(createContactShadow(TEX, 0.55));

  const isCyborg = sk.id === 'cyborg';
  const shirtMat = new THREE.MeshStandardMaterial({
    color: sk.shirt,
    roughness: isCyborg ? 0.25 : 0.55,
    metalness: isCyborg ? 0.75 : 0.08,
  });
  const pantsMat = new THREE.MeshStandardMaterial({ color: sk.pants, roughness: 0.7 });
  const skinMat = new THREE.MeshStandardMaterial({
    color: isCyborg ? 0x94a3b8 : 0xe3b593,
    roughness: isCyborg ? 0.25 : 0.55,
    metalness: isCyborg ? 0.8 : 0,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x101014, roughness: 0.35, metalness: 0.3 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf5c518, roughness: 0.22, metalness: 0.85 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x2a1c14, roughness: 0.82 });

  const pelvis = new THREE.Group();
  pelvis.position.y = 0.92;
  root.add(pelvis);

  const hipMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.16, 16), pantsMat);
  hipMesh.scale.set(1.15, 1, 0.78);
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.075, 16), darkMat);
  belt.scale.set(1.16, 1, 0.8);
  belt.position.y = 0.06;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.085, 0.04), goldMat);
  buckle.position.set(0, 0.06, 0.18);
  const radio = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.14, 0.055), darkMat);
  radio.position.set(-0.26, 0.04, 0.03);
  pelvis.add(hipMesh, belt, buckle, radio);

  function makeLeg(sideX) {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(sideX, -0.04, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.095, 0.44, 14), pantsMat);
    thigh.position.y = -0.22;
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), darkMat);
    knee.position.y = -0.44;
    const shinPivot = new THREE.Group();
    shinPivot.position.y = -0.44;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.078, 0.38, 14), pantsMat);
    shin.position.y = -0.19;
    const bootShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.095, 0.12, 12), darkMat);
    bootShaft.position.y = -0.36;
    const bootToe = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), darkMat);
    bootToe.scale.set(0.95, 0.72, 1.55);
    bootToe.position.set(0, -0.41, 0.07);
    shinPivot.add(shin, bootShaft, bootToe);
    hipPivot.add(thigh, knee, shinPivot);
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
    new THREE.Vector2(0.2, 0.02),
    new THREE.Vector2(0.19, 0.16),
    new THREE.Vector2(0.25, 0.38),
    new THREE.Vector2(0.26, 0.5),
    new THREE.Vector2(0.14, 0.56),
    new THREE.Vector2(0.01, 0.57),
  ];
  const chest = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 18), shirtMat);
  chest.scale.set(1.08, 1, 0.68);
  chest.castShadow = true;
  const scL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), shirtMat);
  scL.position.set(-0.27, 0.48, 0);
  const scR = scL.clone();
  scR.position.x = 0.27;
  const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.02, 8), goldMat);
  badge.rotation.x = Math.PI / 2;
  badge.position.set(0.14, 0.41, 0.17);
  torsoGroup.add(chest, scL, scR, badge);

  const headGroup = new THREE.Group();
  headGroup.position.y = 0.58;
  torsoGroup.add(headGroup);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.14, 12), skinMat);
  neck.position.y = 0.05;
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.19, 18, 16), skinMat);
  cranium.scale.set(0.95, 1.08, 1.0);
  cranium.position.y = 0.28;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.075, 8), skinMat);
  nose.rotation.x = Math.PI / 2.2;
  nose.position.set(0, 0.25, 0.195);
  const eyeW = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pupM = new THREE.MeshBasicMaterial({ color: 0x1e293b });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 10), eyeW);
  eyeL.position.set(-0.068, 0.3, 0.155);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.068;
  const pupL = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), pupM);
  pupL.position.set(-0.068, 0.3, 0.176);
  const pupR = pupL.clone();
  pupR.position.x = 0.068;
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.195, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    hairMat
  );
  hair.position.set(0, 0.29, -0.015);
  headGroup.add(neck, cranium, nose, eyeL, eyeR, pupL, pupR, hair);

  const hatMat = new THREE.MeshStandardMaterial({ color: sk.hatCol, roughness: 0.45 });
  if (sk.hat === 'cap') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.205, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), hatMat);
    dome.position.set(0, 0.34, 0);
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.025, 14, 1, false, -0.85, 1.7), darkMat);
    visor.position.set(0, 0.36, 0.12);
    headGroup.add(dome, visor);
  } else if (sk.hat === 'helmet') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hatMat);
    dome.position.set(0, 0.33, 0);
    headGroup.add(dome);
  } else if (sk.hat === 'chef') {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.1, 16), hatMat);
    band.position.y = 0.42;
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), hatMat);
    puff.position.y = 0.55;
    headGroup.add(band, puff);
  } else if (sk.hat === 'fedora') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.31, 0.025, 18), hatMat);
    brim.position.y = 0.4;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.16, 16), hatMat);
    top.position.y = 0.49;
    headGroup.add(brim, top);
  }
  if (sk.visor) {
    const vBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.055, 0.06),
      new THREE.MeshBasicMaterial({ color: sk.visor })
    );
    vBar.position.set(0, 0.3, 0.18);
    headGroup.add(vBar);
  }

  function makeArm(sideX, hasFlash) {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(sideX, 0.48, 0);
    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 0.3, 12), shirtMat);
    upperArm.position.y = -0.15;
    const elbowPivot = new THREE.Group();
    elbowPivot.position.y = -0.3;
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.26, 12), skinMat);
    forearm.position.y = -0.13;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 10), skinMat);
    hand.position.y = -0.27;
    elbowPivot.add(forearm, hand);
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
    shoulderPivot.add(upperArm, elbowPivot);
    return { shoulderPivot, elbowPivot };
  }
  const armL = makeArm(-0.33, false);
  const armR = makeArm(0.33, true);
  armR.shoulderPivot.rotation.x = -0.55;
  armR.elbowPivot.rotation.x = -0.5;
  torsoGroup.add(armL.shoulderPivot, armR.shoulderPivot);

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

  root.userData = { pelvis, torsoGroup, headGroup, legL, legR, armL, armR, walkPhase: 0, sosSprite };
  return root;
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

    knee.add(kneeCap, kneeBolt, shin, shinRod, shoe, toePlate);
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

  // Exposed mechanical spine vertebrae & rib pistons on the back
  for (let v = 0; v < 4; v++) {
    const vert = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.075, 0.08), endoMat);
    vert.position.set(0, 0.22 + v * 0.16, -0.24 * widthScale);
    torso.add(vert);
  }

  // Torn animatronic chest cavity slit revealing glowing endo core
  const coreMat = new THREE.MeshStandardMaterial({
    color: spec.accentColor,
    emissive: spec.accentColor,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const chestCore = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 12), coreMat);
  chestCore.rotation.x = Math.PI / 2;
  chestCore.position.set(0, 0.52, 0.235 * (isHeavy ? 1.15 : isFeminine ? 0.88 : 1.0));
  const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.014, 8, 16), endoMat);
  coreRing.position.copy(chestCore.position);
  coreRing.position.z += 0.01;
  torso.add(chestCore, coreRing);

  // Subtle dark bloodstains on chest / collar
  const chestBlood = new THREE.Mesh(new THREE.CircleGeometry(0.13, 12), bloodSmudgeMat);
  chestBlood.position.set(-0.11, 0.42, 0.26 * (isHeavy ? 1.15 : 0.94));
  chestBlood.rotation.y = -0.25;
  torso.add(chestBlood);

  // Polo collar for Gaudieri & Zio Benni, sequined skirt for Diva
  if (entityId === 'gaudieri' || entityId === 'ziobenni') {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.032, 8, 16), shirtMat);
    collar.rotation.x = Math.PI / 2 + 0.15;
    collar.position.set(0, 0.87, 0.01);
    const placket = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.19, 0.025), darkMat);
    placket.position.set(0, 0.76, 0.21 * widthScale);
    torso.add(collar, placket);
  } else if (entityId === 'diva') {
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.36, 0.45, 20), shirtMat);
    skirt.scale.set(1.06, 1, 0.86);
    skirt.position.y = -0.15;
    torso.add(skirt);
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

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.26, 22, 18), skinMat);
  cranium.scale.set(0.96, 1.12, 1.02);
  cranium.position.y = 0.28;
  cranium.castShadow = !isJumpscare;

  // Exposed metallic jaw hinge plates on cheeks
  [-1, 1].forEach((sx) => {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 10), endoMat);
    hinge.rotation.z = Math.PI / 2;
    hinge.position.set(sx * 0.245, 0.16, 0.05);
    headGroup.add(hinge);
  });

  // Articulated lower mechanical animatronic jaw with metallic teeth (snaps during chase & jumpscare!)
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, 0.11, 0.06);
  const jawPlate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.075, 0.22), endoMat);
  jawPlate.position.set(0, -0.02, 0.08);
  jawGroup.add(jawPlate);
  const toothMat = new THREE.MeshStandardMaterial({ color: 0xebe8dc, roughness: 0.3, metalness: 0.25 });
  for (let t = -2; t <= 2; t++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.042, 0.024), toothMat);
    tooth.position.set(t * 0.036, 0.025, 0.175 - Math.abs(t) * 0.008);
    jawGroup.add(tooth);
  }
  headGroup.add(jawGroup);

  const noseBridge = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.08, 8), skinMat);
  noseBridge.rotation.x = Math.PI / 2.2;
  noseBridge.position.set(0, 0.25, 0.248);
  headGroup.add(cranium, noseBridge);

  // Curved 3D Face Patch centered facing +Z (phi = PI/2)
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

  const faceMat = new THREE.MeshStandardMaterial({
    map: TEX[faceKey] || null,
    transparent: true,
    alphaTest: 0.03,
    roughness: 0.48,
    metalness: 0.04,
  });

  const faceGeo = new THREE.SphereGeometry(
    0.268,
    28,
    22,
    Math.PI * 0.20,
    Math.PI * 0.60,
    Math.PI * 0.16,
    Math.PI * 0.68
  );
  const faceMask = new THREE.Mesh(faceGeo, faceMat);
  faceMask.scale.set(0.96, 1.12, 1.03);
  faceMask.position.set(0, 0.28, 0.008);
  headGroup.add(faceMask);

  // Glowing animatronic eye pinpoints (ignite during CHASE / JUMPSCARE!)
  const eyeGlintMat = new THREE.MeshBasicMaterial({
    color: entityId === 'diva' ? 0x38bdf8 : spec.accentColor,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const eyeGlintL = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), eyeGlintMat);
  eyeGlintL.position.set(-0.072, 0.305, 0.268);
  const eyeGlintR = eyeGlintL.clone();
  eyeGlintR.position.x = 0.072;
  headGroup.add(eyeGlintL, eyeGlintR);

  // Capelli & Accessori 3D distintivi fedeli alle foto caricate
  const hairDark = new THREE.MeshStandardMaterial({ color: 0x181210, roughness: 0.85 });
  const hairAuburn = new THREE.MeshStandardMaterial({ color: 0x7a250e, roughness: 0.74 });
  const hairSandy = new THREE.MeshStandardMaterial({ color: 0x52402f, roughness: 0.82 });
  const hairGrey = new THREE.MeshStandardMaterial({ color: 0x7e8086, roughness: 0.82 });
  const hairBlonde = new THREE.MeshStandardMaterial({ color: 0xe2dcd0, roughness: 0.62 });

  let eyeGlowLight = null;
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

    // Lanyard & School ID badge on chest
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
    badge.position.set(0.08, 0.64, 0.27);
    const badgeRed = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.03, 0.018), wireRedMat);
    badgeRed.position.set(0.08, 0.69, 0.272);
    torso.add(strap, badge, badgeRed);
  } else if (entityId === 'votozero') {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.27, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.45),
      hairGrey
    );
    hair.scale.set(0.98, 1.02, 1.01);
    hair.position.set(0, 0.31, -0.02);
    headGroup.add(hair);

    // Occhiali tondi 3D tartarugati + lenti semi-trasparenti con riflesso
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
    headGroup.add(rimL, rimR, lensL, lensR, bridge);
  } else if (entityId === 'ziobenni') {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.27, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.49),
      hairDark
    );
    hair.scale.set(0.98, 1.06, 1.02);
    hair.position.set(0, 0.31, -0.02);
    // Sculpted 3D beard wrap framing lower jaw
    const beard = new THREE.Mesh(
      new THREE.SphereGeometry(0.255, 16, 10, Math.PI * 0.15, Math.PI * 0.7, Math.PI * 0.56, Math.PI * 0.32),
      hairDark
    );
    beard.scale.set(0.97, 1.06, 1.02);
    beard.position.set(0, 0.26, 0.015);
    headGroup.add(hair, beard);
  } else if (entityId === 'neko') {
    // Choker in pelle con O-ring cromato
    const choker = new THREE.Mesh(new THREE.CylinderGeometry(0.116, 0.122, 0.062, 16), darkMat);
    choker.position.set(0, -0.02, 0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.0085, 8, 16), chromeMat);
    ring.position.set(0, -0.03, 0.128);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.038, 0.02), chromeMat);
    buckle.position.set(0, -0.005, 0.122);
    headGroup.add(choker, ring, buckle);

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

  // Braccia articolate con giunti endoscheletro + artigli/dita insanguinate
  function makeArm(sx) {
    const shoulder = new THREE.Group();
    shoulder.position.set(sx * widthScale, 0.78, 0);
    const shoulderJoint = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 10), endoMat);
    const sleeveMat = entityId === 'diva' ? skinMat : shirtMat;
    const ua = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.088, 0.34, 12), sleeveMat);
    ua.position.y = -0.18;
    const elbow = new THREE.Group();
    elbow.position.y = -0.36;
    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), endoMat);
    const fa = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.068, 0.30, 12), skinMat);
    fa.position.y = -0.16;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), skinMat);
    hand.position.y = -0.33;
    elbow.add(elbowJoint, fa, hand);

    // Dita metalliche / macchiate di sangue
    const fingerMat = entityId === 'neko' ? darkMat : bloodSmudgeMat;
    for (let f = -1; f <= 1; f++) {
      const finger = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.10, 6), fingerMat);
      finger.rotation.x = Math.PI;
      finger.position.set(f * 0.028, -0.40, 0.015);
      elbow.add(finger);
    }

    if (entityId === 'ziobenni' && sx < 0) {
      const watch = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 12), chromeMat);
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

    shoulder.add(shoulderJoint, ua, elbow);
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
      faceMat.needsUpdate = true;
    }
    if (eyeGlowLight) eyeGlowLight.intensity = open ? 4.5 : 0;
    eyeGlintMat.opacity = open ? 0.95 : 0.0;
  };

  const setCombatState = ({ chasing = false, hitFlash = 0, ko = false, trapped = false, lured = false } = {}) => {
    if (entityId !== 'diva') {
      eyeGlintMat.opacity = ko ? 0.0 : chasing ? 0.92 : lured ? 0.55 : 0.18;
    }
    if (hitFlash > 0.02) {
      shirtMat.emissive.setHex(0xff2222);
      shirtMat.emissiveIntensity = hitFlash * 1.1;
    } else if (trapped) {
      shirtMat.emissive.setHex(0x38bdf8);
      shirtMat.emissiveIntensity = 0.55;
    } else {
      shirtMat.emissive.setHex(0x000000);
      shirtMat.emissiveIntensity = 0;
    }
    trapCage.visible = !!trapped;
    coreMat.emissiveIntensity = ko ? 0.05 : chasing ? 1.8 : 0.85;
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
    setEyesOpen,
    setCombatState,
  };
  return root;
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

export function createShotgunViewmodel() {
  const root = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x262a34, metalness: 0.88, roughness: 0.26 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x12141a, metalness: 0.78, roughness: 0.35 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c2e16, roughness: 0.62 });
  const sightMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });

  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.085, 0.24), darkSteel);
  receiver.position.set(0, 0, 0.06);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.09, 0.22), woodMat);
  stock.position.set(0, -0.03, 0.26);
  stock.rotation.x = 0.14;

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.56, 12), steelMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.024, -0.32);

  const magTube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.46, 10), darkSteel);
  magTube.rotation.x = Math.PI / 2;
  magTube.position.set(0, -0.014, -0.27);

  const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.20, 12), woodMat);
  pump.rotation.x = Math.PI / 2;
  pump.position.set(0, -0.015, -0.26);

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

// =========================================================
// PICKUP & DEPLOYABLES (MUNIZIONI, MEDIKIT, TRAPPOLA, ESCA)
// =========================================================
export function createAmmoPickup(TEX, x, z) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.34, 0.38),
    new THREE.MeshStandardMaterial({ map: TEX.ammoCrate, roughness: 0.55, metalness: 0.25 })
  );
  box.position.y = 0.17;
  box.castShadow = true;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.36, 0.022, 8, 18),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.8 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.04;
  g.add(box, ring);
  g.position.set(x, 0, z);
  return g;
}

export function createMedkitPickup(TEX, x, z) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.22, 0.38),
    new THREE.MeshStandardMaterial({ map: TEX.medkit, roughness: 0.38 })
  );
  box.position.y = 0.14;
  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.08, 0.018, 6, 12, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 })
  );
  handle.position.set(0, 0.25, 0);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.34, 0.022, 8, 18),
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.85 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.04;
  g.add(box, handle, ring);
  g.position.set(x, 0, z);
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

export function createPartyTable(TEX, x, z) {
  const g = new THREE.Group();
  const table = new THREE.Mesh(
    new THREE.BoxGeometry(1.55, 0.08, 0.92),
    new THREE.MeshStandardMaterial({ map: TEX.floor, roughness: 0.8 })
  );
  table.position.y = 0.78;
  table.castShadow = true;
  table.receiveShadow = true;
  const leg = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.12, 0.76, 10),
    new THREE.MeshStandardMaterial({ map: TEX.wood, roughness: 0.7 })
  );
  leg.position.y = 0.38;
  const pizza = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.06, 0.45),
    new THREE.MeshStandardMaterial({ map: TEX.pizzaBox })
  );
  pizza.position.set(0, 0.85, 0);
  pizza.rotation.y = 0.3;
  g.add(table, leg, pizza);
  g.position.set(x, 0, z);
  return g;
}

export function createLabBench(x, z, rotY = 0) {
  const g = new THREE.Group();
  const topMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.4 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.8), topMat);
  top.position.y = 0.88;
  top.castShadow = true;
  for (const lx of [-0.8, 0.8]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.88, 0.7), topMat);
    leg.position.set(lx, 0.44, 0);
    g.add(leg);
  }
  const flaskColors = [0x22c55e, 0x38bdf8, 0xa855f7];
  flaskColors.forEach((col, i) => {
    const f = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.28, 10),
      new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.75,
        transparent: true,
        opacity: 0.88,
      })
    );
    f.position.set(-0.45 + i * 0.42, 1.07, 0);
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
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.05, 0.62), wood);
  top.position.y = 0.75;
  top.castShadow = true;
  const l1 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.75, 6), iron);
  l1.position.set(-0.4, 0.375, -0.24);
  const l2 = l1.clone();
  l2.position.x = 0.4;
  const l3 = l1.clone();
  l3.position.z = 0.24;
  const l4 = l2.clone();
  l4.position.z = 0.24;
  g.add(top, l1, l2, l3, l4);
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
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.84, 2.22, 0.05), metal);
  door.position.set(0, 1.13, 0.32);
  door.castShadow = true;
  for (let v = 0; v < 4; v++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.07), dark);
    slot.position.set(0, 1.75 - v * 0.11, 0.32);
    g.add(slot);
  }
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.06), dark);
  handle.position.set(0.32, 1.15, 0.36);
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.06), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  led.position.set(0, 2.15, 0.35);
  g.add(back, sideL, sideR, top, door, handle, led);
  g.position.set(lk.x, 0, lk.z);
  g.rotation.y = lk.ry;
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
  const doorColors = { R: 0xc92a2a, B: 0x1c7ed6, E: 0xe6b800 };
  const panelMat = new THREE.MeshStandardMaterial({ color: doorColors[ch], roughness: 0.45, metalness: 0.5 });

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
  const lockPad = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.52, 0.52),
    new THREE.MeshBasicMaterial({ color: doorColors[ch] })
  );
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

  return { group, panel, unlocked: false };
}

export function createSecurityCameraProp(camCfg) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x22252e, metalness: 0.6, roughness: 0.4 });
  const mount = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.25), mat);
  const camHead = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.36), mat);
  const led = new THREE.Mesh(
    new THREE.SphereGeometry(0.032, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0xff1111 })
  );
  led.position.set(0.05, 0.04, 0.19);
  camHead.add(body, led);
  camHead.position.set(0, -0.05, 0.15);
  g.add(mount, camHead);
  g.position.set(camCfg.x, camCfg.y, camCfg.z);
  g.rotation.y = camCfg.yaw + Math.PI;
  return { group: g, head: camHead, phase: camCfg.id * 1.3 };
}

export function createCoffeePickup(x, z) {
  const g = new THREE.Group();
  const cup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.09, 0.32, 12),
    new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.45 })
  );
  const lid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 0.05, 12),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
  );
  lid.position.y = 0.18;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.02, 8, 18),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.75 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.14;
  g.add(cup, lid, ring);
  g.position.set(x, 0.9, z);
  return g;
}

export function createKeyPickup(TEX, keyObj) {
  const kColors = { red: 0xff2b2b, blue: 0x2b8bff, gold: 0xffd700 };
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: kColors[keyObj.id],
    emissive: kColors[keyObj.id],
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
