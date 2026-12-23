// =========================================================
// CALVANICO GP — 3D PODIUM CELEBRATION
// Small standalone scene shown in the final-standings card: gold/silver/bronze
// steps with the top 3 racers (players as their guard avatar, bots as their
// Professor) celebrating on top. Own renderer, disposed when the card closes.
// =========================================================
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildBlenderGuard, buildCalvanicoEntity } from './models.js';

const STEP_DEFS = [
  // place 1, 2, 3 → x position, height, metal colour
  { x: 0, h: 1.05, color: 0xf5c518, emissive: 0x6b4f00, label: '1' },
  { x: -1.75, h: 0.72, color: 0xcbd5e1, emissive: 0x2a3340, label: '2' },
  { x: 1.75, h: 0.48, color: 0xc2783f, emissive: 0x3d1d08, label: '3' },
];
const TARGET_HEIGHT = 1.75;

function makeNumberTexture(text, color) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  g.font = "900 96px 'Barlow Condensed', Arial, sans-serif";
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 8;
  g.strokeStyle = 'rgba(0,0,0,0.55)';
  g.strokeText(text, 64, 70);
  g.fillStyle = color;
  g.fillText(text, 64, 70);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildStep(def) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: def.color,
    metalness: 0.85,
    roughness: 0.28,
    emissive: def.emissive,
    emissiveIntensity: 0.35,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, def.h, 1.3), mat);
  body.position.y = def.h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);
  // dark trim on top edge
  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(1.66, 0.06, 1.36),
    new THREE.MeshStandardMaterial({ color: 0x111114, metalness: 0.4, roughness: 0.5 })
  );
  trim.position.y = def.h + 0.03;
  trim.receiveShadow = true;
  group.add(trim);
  const num = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.62),
    new THREE.MeshBasicMaterial({ map: makeNumberTexture(def.label, '#ffffff'), transparent: true })
  );
  num.position.set(0, Math.max(0.3, def.h * 0.5), 0.651);
  group.add(num);
  group.position.x = def.x;
  return group;
}

function armShoulder(arm) {
  return arm?.shoulderPivot || arm?.shoulder || null;
}
function armElbow(arm) {
  return arm?.elbowPivot || arm?.elbow || null;
}

function buildFigure(entry, TEX) {
  let model;
  if (entry.kind === 'entity') {
    model = buildCalvanicoEntity(entry.entityId, TEX, false);
  } else {
    model = buildBlenderGuard(TEX, entry.name || '', false, false, entry.skin || 'guard', false, entry.custom || null);
  }
  // Normalise height so giants and guards share the podium nicely.
  const box = new THREE.Box3().setFromObject(model);
  const h = Math.max(0.5, box.max.y - box.min.y);
  const s = TARGET_HEIGHT / h;
  const holder = new THREE.Group();
  holder.add(model);
  holder.scale.setScalar(s);
  model.position.y = -box.min.y;
  model.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = false;
    }
  });
  return { holder, model, u: model.userData || {} };
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {object} TEX procedural textures
 * @param {Array<{kind:'entity'|'guard', entityId?:string, skin?:string, custom?:object, name?:string}>} top3 in finishing order
 * @returns {{ dispose: () => void }}
 */
export function createPodiumCelebration(canvas, TEX, top3) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(34, 2, 0.1, 60);
  camera.position.set(0, 2.35, 7.3);
  camera.lookAt(0, 1.5, 0);

  scene.add(new THREE.HemisphereLight(0x8fa3d6, 0x1a0d10, 0.55));
  const key = new THREE.SpotLight(0xfff1d6, 70, 22, 0.55, 0.6, 1.4);
  key.position.set(1.5, 7.5, 5.5);
  key.target.position.set(0, 1.2, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0004;
  scene.add(key, key.target);
  const redRim = new THREE.SpotLight(0xff3344, 45, 20, 0.6, 0.7, 1.3);
  redRim.position.set(-5, 4.5, -3);
  redRim.target.position.set(0, 1.4, 0);
  const blueRim = new THREE.SpotLight(0x4f7dff, 40, 20, 0.6, 0.7, 1.3);
  blueRim.position.set(5, 4.5, -3);
  blueRim.target.position.set(0, 1.4, 0);
  scene.add(redRim, redRim.target, blueRim, blueRim.target);

  // Stage floor: dark glossy disc with a gold ring
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(4.6, 64),
    new THREE.MeshStandardMaterial({ color: 0x0d0b10, metalness: 0.6, roughness: 0.32 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(4.45, 4.6, 64),
    new THREE.MeshBasicMaterial({ color: 0xc42a2a, transparent: true, opacity: 0.85 })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.005;
  scene.add(ring);

  const figures = [];
  STEP_DEFS.forEach((def, i) => {
    scene.add(buildStep(def));
    const entry = top3[i];
    if (!entry) return;
    try {
      const fig = buildFigure(entry, TEX);
      fig.baseY = def.h + 0.06;
      fig.holder.position.set(def.x, fig.baseY, 0.05);
      fig.place = i + 1;
      fig.phase = i * 1.7;
      scene.add(fig.holder);
      figures.push(fig);
    } catch (err) {
      console.warn('[Podium3D] figure build failed:', err?.message || err);
    }
  });

  // Winner sparkle: slow rotating gold particles around the top step
  const sparkGeo = new THREE.BufferGeometry();
  const SPARKS = 90;
  const sparkPos = new Float32Array(SPARKS * 3);
  const sparkSeed = new Float32Array(SPARKS);
  for (let i = 0; i < SPARKS; i++) {
    sparkSeed[i] = Math.random();
  }
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparks = new THREE.Points(
    sparkGeo,
    new THREE.PointsMaterial({ color: 0xffd65a, size: 0.07, transparent: true, opacity: 0.9, depthWrite: false })
  );
  scene.add(sparks);

  function resize() {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
  }

  function animate(t) {
    for (const f of figures) {
      const u = f.u;
      const tt = t + f.phase;
      const shL = armShoulder(u.armL);
      const shR = armShoulder(u.armR);
      const elL = armElbow(u.armL);
      const elR = armElbow(u.armR);
      if (f.place === 1) {
        // Winner: jumps and pumps both arms
        const hop = Math.abs(Math.sin(tt * 4.2));
        f.holder.position.y = f.baseY + hop * 0.32;
        f.holder.rotation.y = Math.sin(tt * 1.3) * 0.25;
        if (shL) shL.rotation.set(-2.8 + Math.sin(tt * 8.4) * 0.25, 0, -0.35);
        if (shR) shR.rotation.set(-2.8 - Math.sin(tt * 8.4) * 0.25, 0, 0.35);
        if (elL) elL.rotation.set(-0.2, 0, 0);
        if (elR) elR.rotation.set(-0.2, 0, 0);
      } else if (f.place === 2) {
        // Runner-up: claps in front of the chest
        f.holder.position.y = f.baseY + Math.abs(Math.sin(tt * 2.4)) * 0.06;
        f.holder.rotation.y = 0.28 + Math.sin(tt * 0.9) * 0.08;
        const clap = Math.sin(tt * 10) * 0.22;
        if (shL) shL.rotation.set(-1.25, 0, 0.55 + clap);
        if (shR) shR.rotation.set(-1.25, 0, -0.55 - clap);
        if (elL) elL.rotation.set(-0.9, 0, 0);
        if (elR) elR.rotation.set(-0.9, 0, 0);
      } else {
        // Third: waves at the crowd
        f.holder.position.y = f.baseY;
        f.holder.rotation.y = -0.3 + Math.sin(tt * 0.8) * 0.08;
        if (shR) shR.rotation.set(-2.6, 0, 0.2 + Math.sin(tt * 6) * 0.35);
        if (elR) elR.rotation.set(-0.35, 0, 0);
        if (shL) shL.rotation.set(0.05, 0, -0.08);
      }
      if (u.headGroup) u.headGroup.rotation.y = Math.sin(tt * 1.7) * 0.18;
    }
    for (let i = 0; i < SPARKS; i++) {
      const s = sparkSeed[i];
      const ang = s * Math.PI * 2 + t * (0.35 + s * 0.4);
      const r = 0.9 + s * 0.8;
      sparkPos[i * 3] = Math.cos(ang) * r;
      sparkPos[i * 3 + 1] = 1.2 + ((s * 7.3 + t * 0.45) % 1) * 2.6;
      sparkPos[i * 3 + 2] = Math.sin(ang) * r * 0.6;
    }
    sparkGeo.attributes.position.needsUpdate = true;
  }

  let raf = 0;
  let disposed = false;
  const t0 = performance.now();
  function frame() {
    if (disposed) return;
    resize();
    animate((performance.now() - t0) / 1000);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  frame();

  return {
    renderOnce(seconds = 0.8) {
      resize();
      animate(seconds);
      renderer.render(scene, camera);
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss?.();
    },
  };
}
