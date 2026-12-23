import { bevel, contour, portraitHead, hairline, detail } from './sculpt.js';
import * as THREE from 'three';
import { personRig, dress, gripFrame } from './people.js';
import { compose, kitMaterial, kitModel, kitNow, loadKit } from './kit.js';
import { bakeJoints } from './perf.js';
import { looseMesh } from './night_world.js';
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

// Gloved / bare hand: palm, four slightly curled fingers and an opposable thumb.

// =========================================================
// GIOCATORI: corpo modellato in Blender, vestito con l'armadietto (people.js)
// =========================================================
export function buildBlenderGuard(
  TEX,
  name,
  ready,
  isHostMember,
  skinId = 'guard',
  showLabel = true,
  custom = null,
  squadColorHex = null,
  opts = {}
) {
  const cust = custom && typeof custom === 'object' ? custom : {};
  const { root, rig, J } = personRig();
  root.add(createContactShadow(TEX, 0.55));
  const arm = (s) => ({ shoulderPivot: J[`arm${s}_sh`], elbowPivot: J[`arm${s}_el`] });
  const leg = (s) => ({ hipPivot: J[`leg${s}_hip`], shinPivot: J[`leg${s}_knee`] });
  const armL = arm('L');
  const armR = arm('R');
  armR.shoulderPivot.rotation.x = -0.55;
  armR.elbowPivot.rotation.x = -0.5;
  const grip = new THREE.Group();
  armR.elbowPivot.add(gripFrame(grip));
  if (opts.torch !== false) {
    const t = kitModel('weapons', 'torch', {}, { shadow: false });
    t.rotation.x = 0.6; // wrist turned down: the beam points forward with the arm half raised
    grip.add(t);
  }
  if (squadColorHex) {
    const baseRing = new THREE.Mesh(
      new THREE.RingGeometry(0.46, 0.54, 32),
      new THREE.MeshBasicMaterial({ color: squadColorHex, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = 0.02;
    root.add(baseRing);
  }
  dress(rig, J, skinId, cust, { name, squad: squadColorHex, lite: !!opts.lite });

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
              ? bevel(0.032, 0.09, 0.032)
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
      `${isHostMember ? '★ ' : ready ? '✓ ' : ''}${name}`,
      isHostMember ? '#f5c518' : ready ? '#4eff8f' : '#ffffff'
    );
    label.position.y = 2.34;
    root.add(label);
    sosSprite = makeTextSprite('SOS! RIANIMA [E]', '#ff3b3b');
    sosSprite.position.y = 1.65;
    sosSprite.visible = false;
    root.add(sosSprite);
  }

  root.userData = { pelvis: J.pelvis, torsoGroup: J.torso, headGroup: J.head, legL: leg('L'), legR: leg('R'), armL, armR, grip, walkPhase: 0, sosSprite, auraGroup };
  return root;
}

// =========================================================
// ANIMATRONIC HORROR DI CALVANICO (FNAF ENDOSCHELETRO + VOLTO REALE 3D)
// =========================================================
const PROF = {
  gaudieri: { main: 0x20232e, pants: 0x171920, accent: 0xb3161d, accent2: 0x343845, shoe: 0x14110f, props: [['prop', 'armR']] },
  votozero: { main: 0xc9b48d, pants: 0x2b2a33, accent: 0x991b1b, shoe: 0x2a1a12, props: [['prop', 'armR'], ['chalk', 'armL']], glow: 0xff3b3b },
  ziobenni: { main: 0x9b1c2e, pants: 0x5d6a49, accent: 0x5f0f1c, shoe: 0x6b7280, props: [['prop', 'armL']] },
  neko: { main: 0x1d161f, pants: 0x120e15, accent: 0xf43f5e, shoe: 0x0f0c12 },
  diva: { main: 0x1a49c8, pants: 0x141a33, accent: 0x6fb7ff, dark: 0x0f1a3d, shoe: 0x9fd0ff, glow: 0x9be7ff, surf: { main: [0.22, 0.72, 0, 0], accent: [0.2, 0.7, 0, 0] } },
};
const PROF_JOINTS = ['pelvis', 'torso', 'armLU', 'armLL', 'armRU', 'armRL', 'legLU', 'legLL', 'legRU', 'legRL'];
/** hang the Blender body of a professor on its pivots (one skinned mesh = one draw call) */
function dressEntity(id, P, root, material, skinHex, shadow) {
  const bones = [P.pelvis, P.torso, P.armL.shoulder, P.armL.elbow, P.armR.shoulder, P.armR.elbow, P.legL.hip, P.legL.knee, P.legR.hip, P.legR.knee];
  const rest = bones.map((b) => {
    const v = new THREE.Vector3();
    for (let o = b; o && o !== root; o = o.parent) v.add(o.position);
    return v;
  });
  const put = () => {
    const c = PROF[id] || PROF.gaudieri;
    const at = (part, j, mirror) => ({ kit: 'profs', part: `${id}_${part}`, joint: PROF_JOINTS[j], surf: c.surf, matrix: new THREE.Matrix4().makeTranslation(rest[j].x, rest[j].y, rest[j].z).multiply(new THREE.Matrix4().makeScale(mirror ? -1 : 1, 1, 1)) });
    const list = [at('pelvis', 0), at('torso', 1), at('armU', 2, true), at('armL', 3, true), at('armU', 4), at('armL', 5), at('legU', 6, true), at('legL', 7, true), at('legU', 8), at('legL', 9)];
    for (const [p, arm] of c.props || []) list.push(at(p, arm === 'armR' ? 5 : 3, arm === 'armL' && p !== 'chalk'));
    const { solid } = compose(list, { colors: { ...c, skin: skinHex }, jointNames: PROF_JOINTS });
    if (!solid) return;
    const mesh = new THREE.SkinnedMesh(solid, material);
    mesh.bind(new THREE.Skeleton(bones, rest.map((v) => new THREE.Matrix4().makeTranslation(-v.x, -v.y, -v.z))), new THREE.Matrix4());
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), 2.2);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.raycast = () => {};
    if (!shadow) {
      mesh.renderOrder = 999;
      mesh.frustumCulled = false;
    }
    root.add(mesh);
  };
  if (kitNow('profs')) put();
  else loadKit('profs').then(put, () => {});
}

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
  const bloodSmudgeMat = new THREE.MeshStandardMaterial({
    color: 0x6f080e,
    roughness: 0.25,
    metalness: 0.12,
    transparent: true,
    opacity: 0.88,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x101015, roughness: 0.35, metalness: 0.28 });

  // Pivots the game animates; the body itself is one skinned mesh made in Blender (kit "profs")
  const pivot = (parent, x, y, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const pelvis = pivot(root, 0, 1.02);
  const torso = pivot(pelvis, 0, 0.08);
  const makeLeg = (sx) => {
    const hip = pivot(pelvis, sx * widthScale, -0.04);
    return { hip, knee: pivot(hip, 0, -0.46) };
  };
  const makeArm = (sx) => {
    const shoulder = pivot(torso, sx * widthScale, 0.78);
    return { shoulder, elbow: pivot(shoulder, 0, -0.36) };
  };
  const legL = makeLeg(-0.18);
  const legR = makeLeg(0.18);
  const armL = makeArm(-0.38);
  const armR = makeArm(0.38);
  const suit = kitMaterial({ own: true });
  dressEntity(entityId, { pelvis, torso, armL, armR, legL, legR }, root, suit, skinToneMap[entityId], !isJumpscare);

  const coreMat = new THREE.MeshStandardMaterial({ color: spec.accentColor, emissive: spec.accentColor, emissiveIntensity: 0.95, roughness: 0.18 });
  const [coreY, coreZ, coreR] = { gaudieri: [0.33, 0.224, 0.04], votozero: [0.36, 0.264, 0.045], ziobenni: [0.36, 0.268, 0.046], neko: [0.27, 0.188, 0.036], diva: [0.6, 0.214, 0.033] }[entityId] || [0.33, 0.224, 0.04];
  const chestCore = new THREE.Mesh(new THREE.CylinderGeometry(coreR, coreR, 0.012, 20), coreMat);
  chestCore.rotation.x = Math.PI / 2;
  chestCore.position.set(0, coreY, coreZ + 0.016);
  torso.add(chestCore);

  const headGroup = new THREE.Group();
  headGroup.position.y = 0.99;
  torso.add(headGroup);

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

  // The head is a continuous surface. All facial features come from the portrait.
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
    map: faceTex, color: faceTex ? 0xffffff : skinMat.color,
    emissiveMap: faceTex, emissive: faceTex ? 0xffffff : 0,
    emissiveIntensity: isJumpscare ? 0.30 : 0.17,
    roughness: 0.64,
  });
  const head = new THREE.Mesh(portraitHead(entityId), faceMat);
  head.name = 'Portrait';
  head.castShadow = !isJumpscare;
  headGroup.add(head);

  // Glowing animatronic eye pinpoints + subtle metallic optic rings (ignite during CHASE / JUMPSCARE!)
  const eyeGlintMat = new THREE.MeshBasicMaterial({
    color: entityId === 'diva' ? 0x38bdf8 : spec.accentColor,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const eyeGlintL = new THREE.Mesh(new THREE.SphereGeometry(0.009, 12, 8), eyeGlintMat);
  eyeGlintL.position.set(-0.098, 0.31, 0.237);
  const eyeGlintR = eyeGlintL.clone();
  eyeGlintR.position.x = 0.098;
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
    headGroup.add(new THREE.Mesh(hairline(entityId), hairSandy));

  } else if (entityId === 'votozero') {
    headGroup.add(new THREE.Mesh(hairline(entityId), hairGrey));
  } else if (entityId === 'ziobenni') {
    headGroup.add(new THREE.Mesh(hairline(entityId), hairDark));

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
    const crown = new THREE.Mesh(hairline(entityId), hairDark);
    const sideL = new THREE.Mesh(contour([[-.29,.009,.012,.014,-.025],[-.2,.094,.075,.132],[-.028,.116,.097,.152],[.18,.087,.078,.115],[.29,.008,.01,.01]],18), hairAuburn);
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
    const crown = new THREE.Mesh(hairline(entityId), hairBlonde);
    const drapeL = new THREE.Mesh(contour([[-.29,.013,.017,.021],[-.17,.117,.108,.146],[.02,.101,.098,.129],[.18,.11,.08,.105],[.29,.018,.02,.026]],18), hairBlonde);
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
    // Keep self-occlusion on the face even when very close to the camera.
    root.traverse((obj) => {
      if (obj.isMesh) {
        obj.renderOrder = 999;
        obj.frustumCulled = false;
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
      suit.emissive.setHex(0xff2222);
      suit.emissiveIntensity = hitFlash * 1.1;
    } else if (frozen) {
      suit.emissive.setHex(0x67e8f9);
      suit.emissiveIntensity = 0.78;
    } else if (trapped) {
      suit.emissive.setHex(0x38bdf8);
      suit.emissiveIntensity = 0.55;
    } else {
      suit.emissive.setHex(0x000000);
      suit.emissiveIntensity = 0;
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
    bevel(0.54, 0.32, 0.36),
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
    bevel(0.42, 0.22, 0.32),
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
  const top = new THREE.Mesh(bevel(2.0, 0.09, 0.92), metal);
  top.position.y = 0.85;
  top.castShadow = true;
  top.receiveShadow = true;
  const legL = new THREE.Mesh(bevel(0.1, 0.85, 0.82), metal);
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
    const crt = new THREE.Mesh(bevel(0.46, 0.4, 0.36), metal);
    crt.position.set(i * 0.56, 1.1, -0.12);
    crt.rotation.y = -i * 0.18;
    const scrMat = new THREE.MeshBasicMaterial({ map: i === 0 ? scrTex : TEX.arcadeScreen });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.3), scrMat);
    scr.position.set(0, 0, 0.185);
    crt.add(scr);
    g.add(crt);
    if (i === 0 && animatedMonitors) animatedMonitors.push(scrMat);
  }
  detail(g, new THREE.TorusGeometry(0.145, 0.008, 6, 32), metal, 0.68, 1.12, 0.267);
  detail(g, new THREE.TorusGeometry(0.092, 0.004, 5, 28), metal, 0.68, 1.12, 0.27);
  detail(g, bevel(0.05, 0.23, 0.045), metal, 0.68, 1.0, 0.209);
  detail(g, bevel(0.25, 0.032, 0.14), metal, 0.68, 0.915, 0.223);
  detail(g, new THREE.TorusGeometry(0.039, 0.009, 6, 18), mug.material, -0.671, 0.95, 0.22);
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
  const base = new THREE.Mesh(bevel(0.85, 1.15, 0.78), bodyMat);
  base.position.y = 0.575;
  base.castShadow = true;
  const topC = new THREE.Mesh(bevel(0.85, 0.85, 0.55), bodyMat);
  topC.position.set(0, 1.55, -0.1);
  const marq = new THREE.Mesh(bevel(0.86, 0.22, 0.62), accMat);
  marq.position.set(0, 1.98, -0.05);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.52), scrMat);
  scr.position.set(0, 1.48, 0.18);
  scr.rotation.x = -0.15;
  const ctrl = new THREE.Mesh(bevel(0.85, 0.12, 0.35), accMat);
  ctrl.position.set(0, 1.08, 0.28);
  scr.position.z = 0.222;
  detail(g, bevel(0.737, 0.601, 0.06), bodyMat, 0, 1.48, 0.183).rotation.x = -0.15;
  detail(g, new THREE.CylinderGeometry(0.013, 0.017, 0.105, 12), bodyMat, -0.216, 1.185, 0.334);
  detail(g, new THREE.SphereGeometry(0.044, 18, 12), accMat, -0.216, 1.25, 0.334);
  for (const x of [0.078, 0.161, 0.244]) {
    detail(g, new THREE.CylinderGeometry(0.032, 0.036, 0.026, 16), bodyMat, x, 1.15, 0.345);
  }
  detail(g, bevel(0.25, 0.34, 0.048), accMat, 0, 0.665, 0.395);
  for (const x of [-0.054, 0.054]) detail(g, bevel(0.03, 0.12, 0.036), bodyMat, x, 0.72, 0.41);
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
  const table = new THREE.Mesh(bevel(1.95, 0.11, 1.05), clothMat);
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
    bevel(2.15, 1.15, 0.08),
    new THREE.MeshStandardMaterial({ map: TEX.wood, roughness: 0.7 })
  );
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(1.98, 0.98),
    new THREE.MeshStandardMaterial({ color: 0x143326, roughness: 0.88 })
  );
  board.position.z = 0.045;
  const tray = new THREE.Mesh(
    bevel(1.8, 0.06, 0.14),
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
  const body = new THREE.Mesh(bevel(0.68, 1.48, 0.62), metal);
  body.position.y = 0.74;
  g.add(body);
  for (let i = 0; i < 4; i++) {
    const dr = new THREE.Mesh(bevel(0.6, 0.3, 0.04), dark);
    dr.position.set(0, 0.24 + i * 0.34, 0.31);
    const h = new THREE.Mesh(bevel(0.16, 0.03, 0.06), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.8 }));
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
  const seat = new THREE.Mesh(bevel(0.46, 0.05, 0.44), seatMat);
  seat.position.y = 0.46;
  const back = new THREE.Mesh(bevel(0.44, 0.42, 0.05), seatMat);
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
  const frame = new THREE.Mesh(bevel(1.4, 2.2, 0.42), wood);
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
    bevel(1.05, 2.15, 0.75),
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
    bevel(0.7, 0.26, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7 })
  );
  slot.position.set(-0.06, 0.34, 0.36);
  front.material.color.setHex(0x101f2a);
  const aluminium = new THREE.MeshStandardMaterial({ color: 0x9ca7a9, metalness: 0.62, roughness: 0.38 });
  const cans = [0x9e2731, 0x247985, 0xc98e27, 0x718639].map(color =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.36 }));
  for (let shelf = 0; shelf < 4; shelf++) {
    const y = 0.65 + shelf * 0.31;
    detail(g, bevel(0.72, 0.027, 0.105), aluminium, -0.08, y, 0.424);
    for (let i = 0; i < 5; i++) {
      const cx = -0.358 + i * 0.139;
      detail(g, new THREE.CylinderGeometry(0.052, 0.052, 0.183, 12), cans[(shelf + i) % 4], cx, y + 0.105, 0.436);
      detail(g, new THREE.CylinderGeometry(0.05, 0.05, 0.018, 12), aluminium, cx, y + 0.201, 0.436);
    }
    detail(g, bevel(0.089, 0.055, 0.039), aluminium, 0.391, y + 0.12, 0.39);
  }
  detail(g, bevel(0.74, 0.04, 0.068), new THREE.MeshBasicMaterial({ color: 0xa2e9f4 }), -0.08, 1.895, 0.414);
  g.add(body, front, slot);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

// Tight structural archway ('a' tile): players & normal animatronics pass, GIANT Zio Benni CANNOT squeeze through!
export function createNarrowAlleyArch(TEX, col, row, isNS = true, colors = [0x6a625a, 0x33302c]) {
  const cx = (col + 0.5) * TILE_SIZE;
  const cz = (row + 0.5) * TILE_SIZE;
  const g = new THREE.Group();
  g.position.set(cx, 0, cz);
  if (!isNS) g.rotation.y = Math.PI / 2;

  // same paint as the walls around it
  const concrete = new THREE.MeshStandardMaterial({ color: colors[0], bumpMap: TEX.wall, bumpScale: 0.4, roughness: 0.9 });
  const steel = new THREE.MeshStandardMaterial({ color: colors[1], metalness: 0.3, roughness: 0.6 });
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
    const signMat = new THREE.MeshStandardMaterial({ map: TEX.alleySign, roughness: 0.7 });
    const zSign = archD * 0.5 + 0.02;
    const s1 = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.33), signMat);
    s1.position.set(0, 2.8, zSign);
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
  const top = new THREE.Mesh(bevel(1.85, 0.1, 0.88), topMat);
  top.position.y = 0.88;
  top.castShadow = true;
  for (const lx of [-0.82, 0.82]) {
    const leg = new THREE.Mesh(bevel(0.08, 0.88, 0.76), topMat);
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
  const top = new THREE.Mesh(bevel(1.02, 0.05, 0.66), wood);
  top.position.y = 0.75;
  top.castShadow = true;
  const tray = new THREE.Mesh(bevel(0.84, 0.03, 0.46), iron);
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
  const back = new THREE.Mesh(bevel(0.46, 0.94, 0.05), darkMat);
  back.position.set(0, 1.28, -0.11);
  const sideL = new THREE.Mesh(bevel(0.045, 0.94, 0.26), redMat);
  sideL.position.set(-0.21, 1.28, 0.01);
  const sideR = sideL.clone();
  sideR.position.x = 0.21;
  const topCap = new THREE.Mesh(bevel(0.46, 0.05, 0.28), trimMat);
  topCap.position.set(0, 1.74, 0.01);
  // Bottom cradle shelf at y = 0.84 -> top face at y = 0.86
  const shelf = new THREE.Mesh(bevel(0.46, 0.04, 0.28), trimMat);
  shelf.position.set(0, 0.84, 0.01);
  // Metal retainer strap
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.014, 6, 14, Math.PI), darkMat);
  strap.rotation.x = Math.PI / 2;
  strap.position.set(0, 1.22, -0.02);
  // Official "ESTINTORE" safety sign mounted above the cabinet
  const sign = new THREE.Mesh(
    bevel(0.46, 0.22, 0.03),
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
  const back = new THREE.Mesh(bevel(0.58, 0.48, 0.04), whiteMat);
  back.position.set(0, 1.36, -0.12);
  const shelf = new THREE.Mesh(bevel(0.58, 0.04, 0.34), whiteMat);
  shelf.position.set(0, 1.13, 0.03);
  const top = new THREE.Mesh(bevel(0.58, 0.04, 0.26), redMat);
  top.position.set(0, 1.6, -0.01);
  const sideL = new THREE.Mesh(bevel(0.035, 0.48, 0.28), whiteMat);
  sideL.position.set(-0.275, 1.36, 0);
  const sideR = sideL.clone();
  sideR.position.x = 0.275;
  const sign = new THREE.Mesh(
    bevel(0.28, 0.28, 0.025),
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

  const body = new THREE.Mesh(bevel(2.35, 0.88, 0.78), baseMat);
  body.position.y = 0.44;
  body.castShadow = true;
  const stripe = new THREE.Mesh(bevel(2.37, 0.14, 0.8), trimMat);
  stripe.position.y = 0.72;
  const counterTop = new THREE.Mesh(bevel(2.48, 0.08, 0.92), topMat);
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

  const tableTop = new THREE.Mesh(bevel(1.56, 0.07, 0.84), wood);
  tableTop.position.y = 0.785;
  tableTop.castShadow = true;
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.76, 8), chrome);
  pedestal.position.y = 0.38;
  g.add(tableTop, pedestal);

  [-0.84, 0.84].forEach((bz) => {
    const dir = bz < 0 ? -1 : 1;
    const seat = new THREE.Mesh(bevel(1.54, 0.12, 0.48), vinyl);
    seat.position.set(0, 0.44, bz);
    const base = new THREE.Mesh(bevel(1.48, 0.38, 0.42), wood);
    base.position.set(0, 0.19, bz);
    const back = new THREE.Mesh(bevel(1.54, 0.56, 0.12), vinyl);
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
  const top = new THREE.Mesh(bevel(1.74, 0.07, 0.84), wood);
  top.position.y = 0.765;
  top.castShadow = true;
  const pedL = new THREE.Mesh(bevel(0.44, 0.74, 0.76), wood);
  pedL.position.set(-0.62, 0.37, 0);
  const pedR = pedL.clone();
  pedR.position.x = 0.62;
  const frontPanel = new THREE.Mesh(bevel(1.16, 0.62, 0.05), dark);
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
  const seat = new THREE.Mesh(bevel(1.74, 0.06, 0.46), wood);
  seat.position.y = 0.45;
  const back = new THREE.Mesh(bevel(1.74, 0.28, 0.05), wood);
  back.position.set(0, 0.72, -0.2);
  [-0.72, 0.72].forEach((lx) => {
    const leg = new THREE.Mesh(bevel(0.08, 0.45, 0.42), iron);
    leg.position.set(lx, 0.225, 0);
    const post = new THREE.Mesh(bevel(0.05, 0.4, 0.05), iron);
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
  const body = new THREE.Mesh(bevel(0.72, 0.95, 0.24), boxMat);
  const trim = new THREE.Mesh(bevel(0.76, 0.14, 0.26), hazMat);
  trim.position.y = -0.44;
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), ledMat);
  led.position.set(0, 0.22, 0.14);
  const lever = new THREE.Mesh(bevel(0.08, 0.28, 0.14), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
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
  const back = new THREE.Mesh(bevel(0.95, 2.35, 0.08), metal);
  back.position.set(0, 1.175, -0.32);
  const sideL = new THREE.Mesh(bevel(0.08, 2.35, 0.68), metal);
  sideL.position.set(-0.44, 1.175, 0);
  const sideR = sideL.clone();
  sideR.position.x = 0.44;
  const top = new THREE.Mesh(bevel(0.95, 0.08, 0.68), metal);
  top.position.set(0, 2.31, 0);

  // Hinged door pivot at left front edge so animatronics can kick it wide open!
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-0.42, 0, 0.32);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.84, 2.22, 0.05), metal);
  door.position.set(0.42, 1.13, 0);
  door.castShadow = true;
  doorPivot.add(door);
  for (let v = 0; v < 4; v++) {
    const slot = new THREE.Mesh(bevel(0.55, 0.04, 0.07), dark);
    slot.position.set(0.42, 1.75 - v * 0.11, 0.01);
    doorPivot.add(slot);
  }
  const handle = new THREE.Mesh(bevel(0.05, 0.22, 0.06), dark);
  handle.position.set(0.74, 1.15, 0.04);
  const ledMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  const led = new THREE.Mesh(bevel(0.08, 0.08, 0.06), ledMat);
  led.position.set(0.42, 2.15, 0.03);
  for (const y of [0.27, 1.13, 1.97]) {
    detail(doorPivot, new THREE.CylinderGeometry(0.019, 0.019, 0.115, 12), dark, 0, y, 0.024);
  }
  for (let i = 0; i < 3; i++) detail(doorPivot, bevel(0.5, 0.032, 0.024), dark, 0.42, 0.23 + i * 0.072, 0.029);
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
    const collarTop = new THREE.Mesh(bevel(2.75, 0.16, 0.16), hazMat);
    collarTop.position.set(0, 1.32, endZ);
    const collarL = new THREE.Mesh(bevel(0.14, 1.32, 0.16), frameMat);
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
  const lockPad = new THREE.Mesh(bevel(0.42, 0.52, 0.52), lockPadMat);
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
      bevel(1.5, 0.55, 0.14),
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
  const mount = new THREE.Mesh(bevel(0.14, 0.14, 0.25), mat);
  const camHead = new THREE.Group();
  const body = new THREE.Mesh(bevel(0.18, 0.16, 0.36), mat);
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
  const t1 = new THREE.Mesh(bevel(0.16, 0.07, 0.06), mat);
  t1.position.set(0.09, -0.24, 0);
  const t2 = new THREE.Mesh(bevel(0.2, 0.07, 0.06), mat);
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

function createPickupRing() {
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.32, 24), new THREE.MeshBasicMaterial({ color: 0x5f9fb8, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.012;
  return ring;
}

export function createThrowablePropMesh(propType, TEX) {
  // the good models (Blender); the shapes below are for when they are not loaded yet
  const nice = looseMesh(propType);
  if (nice) {
    const ring = createPickupRing();
    ring.scale.setScalar(0.62);
    nice.add(ring);
    nice.userData = { propType, ring };
    return nice;
  }
  const g = new THREE.Group();
  const darkMetal = getSharedPropMat('darkMetal', () => new THREE.MeshStandardMaterial({ color: 0x1e2430, metalness: 0.78, roughness: 0.34 }));
  const chromeMat = getSharedPropMat('chrome', () => new THREE.MeshStandardMaterial({ color: 0xd4dde8, metalness: 0.9, roughness: 0.16 }));
  const brassMat = getSharedPropMat('brass', () => new THREE.MeshStandardMaterial({ color: 0xd99b26, metalness: 0.82, roughness: 0.24 }));

  if (propType === 'chair') {
    // Sculpted restaurant bistro chair with contoured backrest slats, cushion & H-stretcher rails
    const frameM = getSharedPropMat('chairFrame', () => new THREE.MeshStandardMaterial({ color: 0x4a2c18, roughness: 0.56 }));
    const seatM = getSharedPropMat('chairSeat', () => new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.65 }));
    const seatBase = new THREE.Mesh(bevel(0.46, 0.045, 0.44), frameM);
    seatBase.position.y = 0.45;
    const cushion = new THREE.Mesh(bevel(0.42, 0.055, 0.4), seatM);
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
    const topRail = new THREE.Mesh(bevel(0.44, 0.08, 0.036), frameM);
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
    const bezel = new THREE.Mesh(bevel(0.48, 0.4, 0.16), beige);
    bezel.position.set(0, 0.29, 0.08);
    const rear = new THREE.Mesh(bevel(0.36, 0.3, 0.24), beige);
    rear.position.set(0, 0.29, -0.1);
    const standNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.08, 12), darkMetal);
    standNeck.position.y = 0.06;
    const standBase = new THREE.Mesh(bevel(0.34, 0.035, 0.28), beige);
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
    const base = new THREE.Mesh(bevel(0.5, 0.2, 0.26), red);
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
      const cover = new THREE.Mesh(bevel(0.32, 0.062, 0.23), new THREE.MeshStandardMaterial({ color: c, roughness: 0.65 }));
      const pages = new THREE.Mesh(bevel(0.305, 0.048, 0.215), pageM);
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
      bevel(0.34, 0.54, 0.28),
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
    const core = new THREE.Mesh(bevel(0.48, 0.48, 0.48), woodM);
    core.position.y = 0.26;
    g.add(core);
    [-0.24, 0.24].forEach((off) => {
      const topBar = new THREE.Mesh(bevel(0.53, 0.06, 0.06), frameM);
      topBar.position.set(0, 0.48, off);
      const botBar = topBar.clone();
      botBar.position.y = 0.04;
      const sideBar = new THREE.Mesh(bevel(0.06, 0.06, 0.53), frameM);
      sideBar.position.set(off, 0.48, 0);
      const sideBot = sideBar.clone();
      sideBot.position.y = 0.04;
      const diag = new THREE.Mesh(bevel(0.56, 0.055, 0.03), frameM);
      diag.position.set(0, 0.26, off * 1.03);
      diag.rotation.z = Math.PI / 4;
      g.add(topBar, botBar, sideBar, sideBot, diag);
    });
  } else {
    // pizza_stack
    const pm = getSharedPropMat('pizzaBox', () => new THREE.MeshStandardMaterial({ map: TEX.pizzaBox, roughness: 0.72 }));
    const twineM = getSharedPropMat('twine', () => new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.8 }));
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(bevel(0.48, 0.062, 0.48), pm);
      b.position.y = 0.032 + i * 0.065;
      b.rotation.y = (i - 1) * 0.14;
      g.add(b);
    }
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.205, 0.022), twineM);
    strap.position.y = 0.1;
    g.add(strap);
  }
  const ring = createPickupRing();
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
  const shaft = new THREE.Mesh(bevel(1.18, 0.12, 1.18), darkShaftMat);
  shaft.position.y = 0.04;
  g.add(shaft);

  // Outer industrial riveted frame
  const f1 = new THREE.Mesh(bevel(1.34, 0.08, 0.1), steelMat);
  f1.position.set(0, -0.02, -0.62);
  const f2 = f1.clone();
  f2.position.z = 0.62;
  const f3 = new THREE.Mesh(bevel(0.1, 0.08, 1.34), steelMat);
  f3.position.set(-0.62, -0.02, 0);
  const f4 = f3.clone();
  f4.position.x = 0.62;
  g.add(f1, f2, f3, f4);

  // Hinged louvered hatch pivot (rattles on telegraph, slams open when animatronic drops!)
  const hatch = new THREE.Group();
  hatch.position.set(0, -0.05, -0.58);
  const hatchFrame = new THREE.Mesh(bevel(1.18, 0.04, 1.16), steelMat);
  hatchFrame.position.set(0, 0, 0.58);
  hatch.add(hatchFrame);
  for (let i = 0; i < 6; i++) {
    const slat = new THREE.Mesh(bevel(1.06, 0.055, 0.045), darkShaftMat);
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
