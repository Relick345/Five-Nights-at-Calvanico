import * as THREE from 'three';
import { buildWallDetails } from './visual_meshes.js';
import { LightBudget, setCheapShading } from './perf.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  CCTV_CAMERAS,
  LOBBY_EMOTES,
  CEILING_VENT_SPOTS,
  CHARGE_STATION,
  ENTITY_ORDER,
  FURNITURE_SPOTS,
  DECOR_SPOTS,
  FLOOR_SURFACES,
  LOCKERS,
  MAP_COLS,
  MAP_ROWS,
  RAW_MAP,
  TILE_SIZE,
  getSquadColorHex,
  isVentNorthSouth,
} from './config.js';
import { createVantaCarMesh, createSuperbikeMesh } from './racing_engine.js';
import {
  applyLiveryToViewmodel,
  buildBlenderGuard,
  buildCalvanicoEntity,
  createAmmoPickup,
  createArcadeMachine,
  createAreaRug,
  createAutoShotgunViewmodel,
  createBatViewmodel,
  createBlastDoor,
  createBookshelf,
  createBowViewmodel,
  createCeilingVentGrate,
  createChalkboard,
  createCoffeePickup,
  createConsumableViewmodel,
  createCrowbarViewmodel,
  createDaggerViewmodel,
  createDecoyViewmodel,
  createDiningBooth,
  createDoubleBarrelViewmodel,
  createEMPViewmodel,
  createExplosionMesh,
  createExtinguisherWallSlot,
  createFilingCabinet,
  createFlashbangBlastMesh,
  createFlashbangViewmodel,
  createFlashlightViewmodel,
  createFusePanel,
  createHallBench,
  createKeyPickup,
  createKnucklesViewmodel,
  createLabBench,
  createLockerMesh,
  createMedkitPickup,
  createMedkitWallSlot,
  createNarrowAlleyArch,
  createPartyChair,
  createPartyTable,
  createPistolViewmodel,
  createPottedPlant,
  createRPGViewmodel,
  createRestaurantCounter,
  createKitchenIsland,
  createStoveRange,
  createKitchenFridge,
  createSMGViewmodel,
  createSchoolDesk,
  createSecurityCameraProp,
  createSecurityDesk,
  createShockTrapMesh,
  createShotgunViewmodel,
  createStorageShelf,
  createTaserViewmodel,
  createTeacherDesk,
  createThrowablePropMesh,
  createThrownDecoyMesh,
  createTrapViewmodel,
  createVendingMachine,
  createVentTile,
  createWeaponViewmodelById,
  updateAnimatedLiveryMaterials,
} from './models.js';

const HorrorCinematicShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uDanger: { value: 0 },
    uSanity: { value: 0 },
    uJumpscare: { value: 0 },
    uBlood: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uDanger;
    uniform float uSanity;
    uniform float uJumpscare;
    uniform float uBlood;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 uv = vUv;
      float chaos = clamp(uDanger * 0.55 + uSanity + uJumpscare * 1.55, 0.0, 1.6);

      if (chaos > 0.35) {
        float tearBand = smoothstep(0.0, 0.05, abs(sin(uv.y * 14.0 - uTime * 4.2)));
        float tearShift = (hash12(vec2(floor(uv.y * 140.0), floor(uTime * 20.0))) - 0.5) * 0.016 * (chaos - 0.35) * (1.0 - tearBand);
        uv.x = clamp(uv.x + tearShift, 0.0, 1.0);
      }

      float ab = 0.00045 + chaos * 0.0038 + uJumpscare * 0.012;
      float r = texture2D(tDiffuse, vec2(clamp(uv.x + ab, 0.0, 1.0), uv.y)).r;
      float g = texture2D(tDiffuse, uv).g;
      float b = texture2D(tDiffuse, vec2(clamp(uv.x - ab, 0.0, 1.0), uv.y)).b;
      vec3 col = vec3(r, g, b);

      col = mix(col, col * vec3(0.96, 0.98, 1.04), 0.1);
      if (uJumpscare > 0.05) {
        col = mix(col, col * vec3(1.32, 0.82, 0.80), uJumpscare * 0.62);
      }

      float scan = 0.994 + 0.006 * sin(vUv.y * 540.0 + uTime * 6.0);
      float grain = (hash12(vUv * 900.0 + fract(uTime * 13.7)) - 0.5) * (0.008 + chaos * 0.028);
      col = col * scan + grain;

      vec2 d = vUv - 0.5;
      float distSq = dot(d, d);
      float vig = smoothstep(0.98, 0.28, distSq * (1.05 + chaos * 0.42));
      col *= mix(1.0, vig, 0.22 + chaos * 0.16);

      if (uBlood > 0.01) {
        float edge = smoothstep(0.14, 0.52, distSq);
        col = mix(col, vec3(0.58, 0.02, 0.04), edge * uBlood * 0.72);
      }

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

function detectSoftwareGl(renderer) {
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const info = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    return /SwiftShader|llvmpipe|Software|Mesa|Microsoft Basic Render/i.test(String(info || ''));
  } catch {
    return false;
  }
}

// =========================================================
// STATIC BATCHING — merges non-moving meshes that share a material look into one mesh per
// spatial cell. Materials are matched by their visual signature (not identity), so the
// per-instance materials the furniture builders create collapse into a handful of batches.
// Transparent, multi-material, skinned/instanced and vertex-coloured meshes stay as they are.
// =========================================================
function materialSignature(m) {
  const hex = (c) => (c && c.isColor ? c.getHexString() : '');
  const id = (t) => (t ? t.uuid : '');
  return [
    m.type, hex(m.color), hex(m.emissive), m.emissiveIntensity ?? '', m.roughness ?? '', m.metalness ?? '',
    id(m.map), id(m.normalMap), id(m.roughnessMap), id(m.metalnessMap), id(m.emissiveMap), id(m.aoMap), id(m.bumpMap),
    m.side, m.flatShading ? 1 : 0, m.envMapIntensity ?? '', m.clearcoat ?? '', m.sheen ?? '', m.alphaTest || 0,
    m.depthWrite ? 1 : 0, m.toneMapped ? 1 : 0, m.fog ? 1 : 0, m.wireframe ? 1 : 0,
  ].join('|');
}

export function bakeStaticBatches(root, cellSize = 16) {
  if (!root) return null;
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  const victims = [];
  let before = 0;
  const visibleChain = (o) => {
    for (let p = o; p && p !== root; p = p.parent) if (!p.visible) return false;
    return true;
  };
  root.traverse((o) => {
    if (!o.isMesh) return;
    before++;
    const m = o.material;
    if (!m || Array.isArray(m) || o.isSkinnedMesh || o.isInstancedMesh || o.morphTargetInfluences) return;
    if (m.transparent || m.vertexColors || !visibleChain(o) || o.userData.noBatch) return;
    const g = o.geometry;
    if (!g || !g.attributes.position || g.attributes.position.count === 0) return;
    o.getWorldPosition(_bakeTmp);
    const key = `${materialSignature(m)}#${Math.floor(_bakeTmp.x / cellSize)},${Math.floor(_bakeTmp.z / cellSize)}`;
    let b = buckets.get(key);
    if (!b) {
      b = { mat: m, geos: [], cast: false, recv: false };
      buckets.set(key, b);
    }
    let geo = g.index ? g.toNonIndexed() : g.clone();
    for (const name of Object.keys(geo.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') geo.deleteAttribute(name);
    }
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    geo.morphAttributes = {};
    geo.applyMatrix4(_bakeMat.multiplyMatrices(invRoot, o.matrixWorld));
    b.geos.push(geo);
    b.cast = b.cast || o.castShadow;
    b.recv = b.recv || o.receiveShadow;
    victims.push(o);
  });
  if (victims.length < 2) return { before, after: before, batches: 0 };
  const merged = [];
  for (const b of buckets.values()) {
    const geo = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
    if (!geo) return { before, after: before, batches: 0 }; // incompatible attributes: keep originals
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, b.mat);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.recv;
    mesh.matrixAutoUpdate = false;
    mesh.userData.staticBatch = true;
    merged.push(mesh);
  }
  for (const o of victims) o.parent && o.parent.remove(o);
  // prune now-empty groups so traversal stays cheap
  const prune = (o) => {
    for (let i = o.children.length - 1; i >= 0; i--) {
      const c = o.children[i];
      prune(c);
      if (c.type === 'Group' && c.children.length === 0) o.remove(c);
    }
  };
  prune(root);
  for (const mesh of merged) root.add(mesh);
  root.updateMatrixWorld(true);
  let after = 0;
  root.traverse((o) => {
    if (o.isMesh) after++;
  });
  return { before, after, batches: merged.length };
}
const _bakeTmp = new THREE.Vector3();
const _bakeMat = new THREE.Matrix4();

export class CalvanicoEngine {
  constructor(TEX) {
    this.TEX = TEX;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05050a);
    this.scene.fog = new THREE.FogExp2(0x05050a, 0.041);

    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 92);
    this.camera.rotation.order = 'YXZ';

    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.domElement.id = 'game-canvas';
    this.isSoftwareGl = detectSoftwareGl(this.renderer);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.35));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.body.appendChild(this.renderer.domElement);

    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = envTex;
      this.scene.environmentIntensity = 0.36;
      pmrem.dispose();
    } catch {
      // Optional fallback
    }

    this.contextLost = false;
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
    });

    this.useComposer = !this.isSoftwareGl;
    this.lightBudget = new LightBudget(this.scene, this.camera);
    this.composer = null;
    this.bloomPass = null;
    this.cinemaPass = null;
    if (this.useComposer) {
      try {
        this.composer = new EffectComposer(this.renderer);
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        this.bloomPass = new UnrealBloomPass(
          new THREE.Vector2(window.innerWidth, window.innerHeight),
          0.42,
          0.32,
          0.8
        );
        this.composer.addPass(this.bloomPass);
        this.cinemaPass = new ShaderPass(HorrorCinematicShader);
        this.composer.addPass(this.cinemaPass);
        // SMAA instead of MSAA: the canvas itself is created with antialias:false
        // for GPU headroom, so this is what actually removes jaggies on "high" quality.
        this.smaaPass = new SMAAPass(
          window.innerWidth * this.renderer.getPixelRatio(),
          window.innerHeight * this.renderer.getPixelRatio()
        );
        this.composer.addPass(this.smaaPass);
        this.composer.addPass(new OutputPass());
      } catch {
        this.useComposer = false;
        this.composer = null;
      }
    }

    // Player tactical flashlight (clean directional SpotLight beam with ZERO volumetric cone mesh in front of screen!)
    this.flashlight = new THREE.SpotLight(0xfff5e4, 0, 44, Math.PI / 3.9, 0.45, 1.12);
    this.flashlight.position.set(0.16, -0.1, -0.05);
    this.flashlight.target.position.set(0, -0.04, -1);
    this.flashlight.castShadow = !this.isSoftwareGl;
    this.flashlight.shadow.mapSize.set(512, 512);
    this.flashlight.shadow.camera.near = 0.4;
    this.flashlight.shadow.camera.far = 32;
    this.flashlight.shadow.focus = 0.85;
    this.flashlight.shadow.bias = -0.0005;
    this.flashlight.shadow.normalBias = 0.03;
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlight.target);

    // Muzzle / RPG / Taser weapon dynamic flash light
    this.weaponFlashLight = new THREE.PointLight(0xffb703, 0, 18, 1.45);
    this.weaponFlashLight.position.set(0.18, -0.1, -0.65);
    this.camera.add(this.weaponFlashLight);
    this.weaponFlashTimer = 0;

    // No screen-blocking volumetric cone mesh (kept null for clean vision!)
    this.flashVolCone = null;

    // All 20 Arsenal First-Person 3D Viewmodels + flashlight fallback
    this.flashlightVM = createFlashlightViewmodel();
    this.weaponVMs = {
      flashlight: this.flashlightVM,
      shotgun: createShotgunViewmodel(),
      double_barrel: createDoubleBarrelViewmodel(),
      auto_shotgun: createAutoShotgunViewmodel(),
      pistol: createPistolViewmodel(),
      rpg: createRPGViewmodel(),
      smg: createSMGViewmodel(),
      bow: createBowViewmodel(),
      dagger: createDaggerViewmodel(),
      knuckles: createKnucklesViewmodel(),
      bat: createBatViewmodel(),
      crowbar: createCrowbarViewmodel(),
      taser: createTaserViewmodel(),
      flashbang: createFlashbangViewmodel(),
      trap: createTrapViewmodel(),
      emp: createEMPViewmodel(),
      decoy: createDecoyViewmodel(),
      energy_drink: createConsumableViewmodel('energy_drink'),
      adrenaline: createConsumableViewmodel('adrenaline'),
      medkit_bag: createConsumableViewmodel('medkit_bag'),
      battery_pack: createConsumableViewmodel('battery_pack'),
      ammo_pouch: createConsumableViewmodel('ammo_pouch'),
    };
    Object.values(this.weaponVMs).forEach((vm) => {
      vm.group.visible = false;
      this.camera.add(vm.group);
    });
    this.activeWeaponId = 'shotgun';
    this.weaponRecoil = 0;
    this.meleeSwing = 0;
    this.shotgunPump = 0;
    this.throwAnim = 0;
    this.inspectTimer = 0;
    this._projVec = new THREE.Vector3();
    this._tmpVec = new THREE.Vector3();

    // Held throwable prop viewmodel (appears in front of player when carrying chair/bottle/extinguisher/etc.)
    this.heldPropGroup = new THREE.Group();
    this.heldPropGroup.position.set(0.0, -0.34, -0.78);
    this.heldPropGroup.visible = false;
    this.heldPropType = null;
    this.camera.add(this.heldPropGroup);

    this.qualityLevel = this.isSoftwareGl ? 'low' : 'high';
    this.lockerPreviewActive = false;
    this.lockerPreviewAngle = 0;
    this.lobbyViewMode = 'lobby';
    this.localLobbyAvatar = null;
    this.liveryPreviewGroup = new THREE.Group();
    this.liveryPreviewGroup.visible = false;
    this.liveryPreviewVM = null;
    this.liveryPreviewWeaponId = null;
    this.liveryPreviewAngle = 0;
    this.lobbyEmoteStates = new Map();

    // Prebuild wall-clip-proof Jumpscare rigs attached to camera
    this.jumpscareRigs = {};
    for (const id of ENTITY_ORDER) {
      const rig = buildCalvanicoEntity(id, TEX, false, { jumpscare: true });
      rig.position.set(0, -1.75, -1.12);
      rig.rotation.y = 0;
      rig.visible = false;
      if (id === 'diva' && rig.userData.setEyesOpen) rig.userData.setEyesOpen(true);
      this.camera.add(rig);
      this.jumpscareRigs[id] = rig;
    }
    this.activeJumpscareId = null;
    this.jumpscareLight = new THREE.PointLight(0xff2222, 0, 7.5, 1.15);
    this.jumpscareLight.position.set(0, 0.16, -0.22);
    this.jumpscareRimLight = new THREE.PointLight(0xdbeafe, 0, 6.8, 1.25);
    this.jumpscareRimLight.position.set(0.35, 0.45, -0.72);
    this.camera.add(this.jumpscareLight, this.jumpscareRimLight);

    this.scene.add(this.camera);

    this.lobbyGroup = new THREE.Group();
    this.gameGroup = new THREE.Group();
    this.scene.add(this.lobbyGroup);
    this.scene.add(this.gameGroup);

    this.lobbyAvatarsGroup = new THREE.Group();
    this.lobbyCarGroup = new THREE.Group();
    this.lobbyCarGroup.visible = false;
    this.lobbyGroup.add(this.lobbyCarGroup);
    this.lobbyCarMesh = null;
    this.showLobbyCar = false;
    this.lobbyDust = null;
    this.lobbyEntities = [];

    this.keyMeshes = {};
    this.doorMeshes = {};
    this.lockerMeshes = [];
    this.fusePanels = {};
    this.batteryMeshes = {};
    this.coffeeMeshes = {};
    this.ammoMeshes = {};
    this.medkitMeshes = {};
    this.trapMeshes = {};
    this.propMeshes = {};
    this.remoteMeshes = {};
    this.entityMeshes = {};
    this.decoyMeshes = [];
    this.flashbangMeshes = [];
    this.explosionMeshes = [];
    this.flyingPropMeshes = [];
    this.pingBeacons = [];
    this.bloodDecals = [];
    this.impactParticles = [];
    this.tracers = [];
    this.ceilingFans = [];
    this.ventFans = [];
    this.securityCams = [];
    this.ceilingVentMeshes = {};
    this.ambushCinematic = null;
    this.powerSurgeTimer = 0;
    this.animatedMonitors = [];
    this.corridorLightSpots = [];
    this.corridorLightPool = [];
    this.corridorDust = null;
    this.lastLightPoolUpdate = 0;
    this.exitBeacon = null;

    this._bloodFloorGeo = new THREE.PlaneGeometry(1.55, 1.55);
    this._bloodWallGeo = new THREE.PlaneGeometry(1.35, 1.45);
    this._dropGeo = new THREE.SphereGeometry(0.044, 6, 5);
    this._shardGeo = new THREE.BoxGeometry(0.11, 0.08, 0.05);
    this._bloodFloorMat = new THREE.MeshStandardMaterial({
      map: TEX.bloodPool,
      transparent: true,
      roughness: 0.22,
      metalness: 0.08,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this._oilFloorMat = new THREE.MeshStandardMaterial({
      map: TEX.oilSplat,
      transparent: true,
      roughness: 0.16,
      metalness: 0.35,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this._bloodWallMat = new THREE.MeshStandardMaterial({
      map: TEX.bloodWall,
      transparent: true,
      roughness: 0.28,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });

    this.buildLobbyEnvironment();
    window.addEventListener('resize', () => this.onResize());
  }

  onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) this.composer.setSize(w, h);
  }

  setLockerPreview(active, angle = null) {
    this.lockerPreviewActive = !!active;
    if (active) this.lobbyViewMode = 'locker';
    else if (this.lobbyViewMode === 'locker') this.lobbyViewMode = 'lobby';
    if (typeof angle === 'number') this.lockerPreviewAngle = angle;
    this._syncLobbyViewVisibility();
  }

  setLobbyViewMode(mode, angle = null) {
    this.lobbyViewMode = mode || 'lobby';
    this.lockerPreviewActive = this.lobbyViewMode === 'locker';
    if (typeof angle === 'number') {
      if (this.lobbyViewMode === 'liveries') this.liveryPreviewAngle = angle;
      else this.lockerPreviewAngle = angle;
    }
    this._syncLobbyViewVisibility();
  }

  _syncLobbyViewVisibility() {
    const showLivery = this.lobbyViewMode === 'liveries';
    if (this.liveryPreviewGroup) this.liveryPreviewGroup.visible = showLivery;
    if (this.lobbyAvatarsGroup) {
      this.lobbyAvatarsGroup.visible = !showLivery;
      if (this.lobbyViewMode === 'lobby' || this.lobbyViewMode === 'arsenal') {
        this.lobbyAvatarsGroup.children.forEach((av) => {
          av.visible = true;
        });
      }
    }
    if (this.lobbyCarGroup) {
      this.lobbyCarGroup.visible = !!this.showLobbyCar && this.lobbyViewMode === 'lobby';
    }
  }

  setLobbyCarShowcase(visible, carConfig = null, vehicleType = 'car', bikeConfig = null) {
    this.showLobbyCar = !!visible;
    const isBike = vehicleType === 'bike';
    if ((carConfig || bikeConfig) && this.lobbyCarGroup) {
      const sig = isBike
        ? `bike:${JSON.stringify(bikeConfig || {})}`
        : `car:${JSON.stringify(carConfig || {})}`;
      if (this._lobbyVehicleSig !== sig || !this.lobbyCarMesh) {
        this._lobbyVehicleSig = sig;
        while (this.lobbyCarGroup.children.length > 0) {
          this.lobbyCarGroup.remove(this.lobbyCarGroup.children[0]);
        }
        const vehicle = isBike
          ? createSuperbikeMesh(bikeConfig, { scale: 1.05, showroomClean: true })
          : createVantaCarMesh(carConfig, { scale: 0.72 });
        vehicle.position.set(0, 0.04, -2.55);
        vehicle.rotation.y = isBike ? Math.PI * 0.28 : Math.PI * 0.22;
        this.lobbyCarGroup.add(vehicle);
        this.lobbyCarMesh = vehicle;
      }
    }
    this._syncLobbyViewVisibility();
  }

  rotateLiveryPreview(deltaYaw) {
    this.liveryPreviewAngle += deltaYaw;
  }

  setLiveryPreviewWeapon(weaponId, liveryId) {
    if (!this.liveryPreviewGroup) return;
    if (this.liveryPreviewWeaponId !== weaponId || !this.liveryPreviewVM) {
      while (this.liveryPreviewGroup.children.length > 0) {
        this.liveryPreviewGroup.remove(this.liveryPreviewGroup.children[0]);
      }
      // Dedicated studio key & rim lighting so every livery (matte, gold, carbon, neon, animated) pops!
      const studioKey = new THREE.PointLight(0xfff4d6, 30, 12, 1.15);
      studioKey.position.set(1.4, 1.35, 1.85);
      const studioRim = new THREE.PointLight(0x38bdf8, 18, 12, 1.2);
      studioRim.position.set(-1.5, 0.85, -1.1);
      const studioFill = new THREE.PointLight(0xffffff, 12, 10, 1.2);
      studioFill.position.set(0, -0.4, 1.6);

      // Studio turntable pedestal
      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.78, 0.09, 28),
        new THREE.MeshStandardMaterial({ color: 0x161a24, metalness: 0.72, roughness: 0.32 })
      );
      ped.position.set(0, -0.58, 0);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.69, 0.018, 8, 32),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, -0.53, 0);
      this.liveryPreviewGroup.add(studioKey, studioRim, studioFill, ped, ring);

      const vm = createWeaponViewmodelById(weaponId || 'shotgun');
      vm.group.visible = true;
      vm.group.position.set(0, 0, 0);
      vm.group.rotation.set(0, 0, 0);
      vm.group.scale.setScalar(1);
      vm.group.updateMatrixWorld(true);

      // Auto-center & normalize scale via Box3 so EVERY weapon fits dead-center in frame!
      const box = new THREE.Box3().setFromObject(vm.group);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const maxDim = Math.max(0.18, size.x, size.y, size.z);
      const targetSpan = 1.25;
      const sc = Math.max(1.35, Math.min(3.6, targetSpan / maxDim));
      vm.group.position.set(-center.x * sc, -center.y * sc, -center.z * sc);
      vm.group.scale.setScalar(sc);

      const holder = new THREE.Group();
      holder.add(vm.group);
      this.liveryPreviewGroup.add(holder);
      this.liveryPreviewVM = { vm, holder };
      this.liveryPreviewWeaponId = weaponId;
    }
    if (this.liveryPreviewVM) {
      applyLiveryToViewmodel(this.liveryPreviewVM.vm, liveryId || 'default', this.TEX);
    }
  }

  applyPlayerLiveries(loadoutIds, liveriesMap = {}) {
    // Reset all viewmodels first, then apply per-slot liveries cleanly
    for (const vm of Object.values(this.weaponVMs)) {
      applyLiveryToViewmodel(vm, 'default', this.TEX);
    }
    const slotKeys = ['weapon1', 'weapon2', 'utility', 'item'];
    (loadoutIds || []).forEach((wId, idx) => {
      const slotKey = slotKeys[idx];
      const livId = slotKey ? liveriesMap[slotKey] || 'default' : 'default';
      if (wId && this.weaponVMs[wId]) {
        applyLiveryToViewmodel(this.weaponVMs[wId], livId, this.TEX);
      }
    });
  }

  triggerWeaponInspect() {
    if (this.heldPropType || this.activeJumpscareId) return;
    this.inspectTimer = 2.55;
  }

  triggerLobbyEmote(memberCode, emoteId) {
    if (!memberCode || !emoteId) return;
    const em = LOBBY_EMOTES.find((x) => x.id === emoteId);
    const durMap = { [emoteId]: em ? em.duration : 3.4 };
    this.lobbyEmoteStates.set(memberCode, {
      id: emoteId,
      startedAt: performance.now(),
      duration: durMap[emoteId] || 3.4,
      bpm: (em && em.bpm) || 120,
    });
  }

  stepLobbyEmote(av, now) {
    const code = av?.userData?.memberCode;
    const state = code ? this.lobbyEmoteStates.get(code) : null;
    const u = av.userData;
    if (!u || !u.armL || !u.armR || !u.torsoGroup || !u.headGroup) return false;
    if (!state) return false;
    const elapsed = (now - state.startedAt) / 1000;
    if (elapsed > state.duration) {
      this.lobbyEmoteStates.delete(code);
      u.pelvis.position.y = 0.92;
      u.pelvis.position.x = 0;
      u.pelvis.position.z = 0;
      u.pelvis.rotation.set(0, 0, 0);
      u.torsoGroup.rotation.set(0, 0, 0);
      u.headGroup.rotation.set(0, 0, 0);
      u.armL.shoulderPivot.rotation.set(0, 0, 0);
      u.armL.elbowPivot.rotation.set(0, 0, 0);
      u.armR.shoulderPivot.rotation.set(-0.55, 0, 0);
      u.armR.elbowPivot.rotation.set(-0.5, 0, 0);
      u.legL.hipPivot.rotation.set(0, 0, 0);
      u.legR.hipPivot.rotation.set(0, 0, 0);
      if (u.legL.kneePivot) u.legL.kneePivot.rotation.set(0, 0, 0);
      if (u.legR.kneePivot) u.legR.kneePivot.rotation.set(0, 0, 0);
      return false;
    }
    const t = elapsed;
    // Reset base offsets cleanly each frame
    u.pelvis.position.x = 0;
    u.pelvis.position.z = 0;
    u.pelvis.rotation.set(0, 0, 0);
    if (u.legL.kneePivot) u.legL.kneePivot.rotation.set(0, 0, 0);
    if (u.legR.kneePivot) u.legR.kneePivot.rotation.set(0, 0, 0);

    if (state.id === 'gaudieri_panic') {
      // Clean comedic horror-panic reaction ("Appena Vedo Gaudieri"):
      // 1) Jumps back in shock, 2) clutches head & shivers violently, 3) frantic run-in-place / knees buckle!
      if (t < 0.65) {
        const p = t / 0.65;
        u.pelvis.position.y = 0.92 + Math.sin(p * Math.PI) * 0.42;
        u.pelvis.position.z = -Math.sin(p * Math.PI) * 0.35;
        u.torsoGroup.rotation.x = -0.25 * Math.sin(p * Math.PI);
        u.armL.shoulderPivot.rotation.set(-2.5, 0, -0.8);
        u.armR.shoulderPivot.rotation.set(-2.5, 0, 0.8);
        u.headGroup.rotation.x = -0.22;
      } else if (t < 2.6) {
        const shake = Math.sin(t * 42) * 0.11;
        u.pelvis.position.y = 0.84 + Math.abs(Math.sin(t * 14)) * 0.08;
        u.pelvis.position.x = shake * 0.45;
        u.torsoGroup.rotation.set(0.14, shake * 1.4, shake * 0.9);
        u.headGroup.rotation.set(-0.18, Math.sin(t * 28) * 0.32, shake);
        // Hands clutching head in cartoon terror
        u.armL.shoulderPivot.rotation.set(-2.25, 0.45, -0.55);
        u.armL.elbowPivot.rotation.set(-1.55, 0, -0.4);
        u.armR.shoulderPivot.rotation.set(-2.25, -0.45, 0.55);
        u.armR.elbowPivot.rotation.set(-1.55, 0, 0.4);
        u.legL.hipPivot.rotation.x = Math.sin(t * 22) * 0.42;
        u.legR.hipPivot.rotation.x = -Math.sin(t * 22) * 0.42;
      } else {
        // Dramatic faint-to-knees then quick recovery
        const p = Math.min(1, (t - 2.6) / 1.1);
        const drop = Math.sin(p * Math.PI);
        u.pelvis.position.y = 0.92 - drop * 0.36;
        u.torsoGroup.rotation.set(drop * 0.35, 0, Math.sin(t * 20) * 0.08);
        u.armL.shoulderPivot.rotation.set(-1.2 - drop * 0.9, 0, -0.7);
        u.armR.shoulderPivot.rotation.set(-1.2 - drop * 0.9, 0, 0.7);
        u.legL.hipPivot.rotation.x = -drop * 0.9;
        u.legR.hipPivot.rotation.x = -drop * 0.9;
        if (u.legL.kneePivot) u.legL.kneePivot.rotation.x = drop * 1.45;
        if (u.legR.kneePivot) u.legR.kneePivot.rotation.x = drop * 1.45;
      }
    } else if (state.id === 'salute') {
      u.armR.shoulderPivot.rotation.set(-2.05, -0.35, 0.35);
      u.armR.elbowPivot.rotation.set(-1.35, 0, 0.45);
      u.armL.shoulderPivot.rotation.set(0.08, 0, 0.08);
      u.torsoGroup.rotation.x = -0.05;
      u.headGroup.rotation.set(0, 0, 0);
    } else if (state.id === 'victory') {
      const jump = Math.abs(Math.sin(t * 5.6)) * 0.28;
      u.pelvis.position.y = 0.92 + jump;
      u.armL.shoulderPivot.rotation.set(-2.75, 0, -0.35 - Math.sin(t * 8) * 0.2);
      u.armR.shoulderPivot.rotation.set(-2.75, 0, 0.35 + Math.sin(t * 8) * 0.2);
      u.armL.elbowPivot.rotation.set(0, 0, 0);
      u.armR.elbowPivot.rotation.set(0, 0, 0);
      u.torsoGroup.rotation.y = Math.sin(t * 6) * 0.22;
    } else if (state.id === 'floss' || state.id === 'dance') {
      const beat = ((t * (state.bpm || 136)) / 60) * Math.PI * 2 * 0.5;
      const sway = Math.sin(beat);
      u.pelvis.position.y = 0.92 + Math.abs(Math.cos(beat)) * 0.08;
      u.pelvis.position.x = sway * 0.14;
      u.torsoGroup.rotation.z = -sway * 0.18;
      u.torsoGroup.rotation.y = Math.sin(beat * 0.5) * 0.24;
      u.armL.shoulderPivot.rotation.set(sway * 0.75, 0, -0.25 + sway * 0.65);
      u.armR.shoulderPivot.rotation.set(-sway * 0.75, 0, 0.25 + sway * 0.65);
      u.armL.elbowPivot.rotation.set(-0.25, 0, 0);
      u.armR.elbowPivot.rotation.set(-0.25, 0, 0);
      u.legL.hipPivot.rotation.x = Math.sin(beat) * 0.18;
      u.legR.hipPivot.rotation.x = -Math.sin(beat) * 0.18;
    } else if (state.id === 'moonwalk') {
      const glide = ((t * (state.bpm || 106)) / 60) * Math.PI;
      u.pelvis.position.y = 0.92 + Math.abs(Math.sin(glide)) * 0.05;
      u.pelvis.position.x = Math.sin(t * 1.8) * 0.38;
      u.torsoGroup.rotation.y = 0.55;
      u.torsoGroup.rotation.z = -0.08;
      u.headGroup.rotation.y = -0.42;
      u.armL.shoulderPivot.rotation.set(-0.55, 0, -0.45);
      u.armR.shoulderPivot.rotation.set(-1.35, -0.4, 0.35);
      u.armR.elbowPivot.rotation.set(-0.9, 0, 0);
      u.legL.hipPivot.rotation.x = Math.sin(glide) * 0.52;
      u.legR.hipPivot.rotation.x = -Math.sin(glide) * 0.52;
    } else if (state.id === 'dab') {
      const hold = Math.min(1, t * 4.5) * (t < 2.2 ? 1 : Math.max(0, (2.8 - t) / 0.6));
      u.pelvis.position.y = 0.92 - hold * 0.12;
      u.torsoGroup.rotation.set(hold * 0.18, -hold * 0.35, hold * 0.18);
      u.headGroup.rotation.set(hold * 0.45, hold * 0.55, hold * 0.25);
      u.armR.shoulderPivot.rotation.set(-hold * 1.55, hold * 0.75, hold * 0.65);
      u.armR.elbowPivot.rotation.set(-hold * 1.25, 0, 0);
      u.armL.shoulderPivot.rotation.set(-hold * 2.2, 0, -hold * 0.95);
      u.armL.elbowPivot.rotation.set(0, 0, 0);
    } else if (state.id === 'electro_shock') {
      const zap = Math.sin(t * 52);
      u.pelvis.position.y = 0.92 + Math.abs(Math.sin(t * 18)) * 0.14;
      u.torsoGroup.rotation.set(zap * 0.14, Math.cos(t * 36) * 0.22, zap * 0.16);
      u.headGroup.rotation.set(zap * 0.2, Math.sin(t * 44) * 0.28, zap * 0.18);
      u.armL.shoulderPivot.rotation.set(-1.4 + zap * 0.5, 0, -1.05 + zap * 0.35);
      u.armR.shoulderPivot.rotation.set(-1.4 - zap * 0.5, 0, 1.05 - zap * 0.35);
      u.armL.elbowPivot.rotation.set(-0.6 + zap * 0.4, 0, 0);
      u.armR.elbowPivot.rotation.set(-0.6 - zap * 0.4, 0, 0);
      u.legL.hipPivot.rotation.x = zap * 0.24;
      u.legR.hipPivot.rotation.x = -zap * 0.24;
    } else if (state.id === 'vip_spin') {
      u.pelvis.rotation.y = t * Math.PI * 2.4;
      u.pelvis.position.y = 0.92 + Math.abs(Math.sin(t * 6.5)) * 0.16;
      u.armL.shoulderPivot.rotation.set(-1.55, 0, -1.25);
      u.armR.shoulderPivot.rotation.set(-1.55, 0, 1.25);
      u.headGroup.rotation.y = Math.sin(t * 8) * 0.2;
    } else if (state.id === 'backflip') {
      if (t < 0.45) {
        // Crouch prep
        const p = t / 0.45;
        u.pelvis.position.y = 0.92 - p * 0.26;
        u.torsoGroup.rotation.x = p * 0.42;
        u.armL.shoulderPivot.rotation.set(0.8 * p, 0, -0.35);
        u.armR.shoulderPivot.rotation.set(0.8 * p, 0, 0.35);
        u.legL.hipPivot.rotation.x = -p * 0.65;
        u.legR.hipPivot.rotation.x = -p * 0.65;
        if (u.legL.kneePivot) u.legL.kneePivot.rotation.x = p * 1.1;
        if (u.legR.kneePivot) u.legR.kneePivot.rotation.x = p * 1.1;
      } else if (t < 1.65) {
        // Full 360-degree mid-air tuck backflip!
        const p = (t - 0.45) / 1.2;
        u.pelvis.position.y = 0.92 + Math.sin(p * Math.PI) * 1.25;
        u.pelvis.rotation.x = -p * Math.PI * 2;
        u.armL.shoulderPivot.rotation.set(-1.8, 0, -0.45);
        u.armR.shoulderPivot.rotation.set(-1.8, 0, 0.45);
        u.legL.hipPivot.rotation.x = -1.2;
        u.legR.hipPivot.rotation.x = -1.2;
        if (u.legL.kneePivot) u.legL.kneePivot.rotation.x = 1.6;
        if (u.legR.kneePivot) u.legR.kneePivot.rotation.x = 1.6;
      } else {
        // Heroic landing pose!
        const p = Math.min(1, (t - 1.65) / 0.45);
        u.pelvis.position.y = 0.92 - (1 - p) * 0.16;
        u.armL.shoulderPivot.rotation.set(-2.45, 0, -0.75);
        u.armR.shoulderPivot.rotation.set(-2.45, 0, 0.75);
        u.torsoGroup.rotation.x = -0.1;
      }
    } else if (state.id === 'guitar_solo') {
      const strum = Math.sin(t * 22);
      const headbang = Math.sin(t * 10);
      u.pelvis.position.y = 0.92 - 0.08 + Math.abs(headbang) * 0.05;
      u.torsoGroup.rotation.set(0.18 + headbang * 0.12, -0.35, -0.14);
      u.headGroup.rotation.set(headbang * 0.34, 0.22, 0);
      // Left hand holds invisible guitar neck, right hand shreds furiously!
      u.armL.shoulderPivot.rotation.set(-1.15, 0.45, -0.55);
      u.armL.elbowPivot.rotation.set(-0.95, 0, 0);
      u.armR.shoulderPivot.rotation.set(-0.85 + strum * 0.25, -0.3, 0.25);
      u.armR.elbowPivot.rotation.set(-1.25 + strum * 0.45, 0, 0);
      u.legL.hipPivot.rotation.set(-0.22, 0, -0.18);
      u.legR.hipPivot.rotation.set(0.18, 0, 0.18);
    } else if (state.id === 'tarantella') {
      // Campanian folk dance: hop on alternate feet, spin every 4 beats, tambourine hand overhead
      const beat = (t * state.bpm) / 60;
      const ph = beat * Math.PI;
      const side = Math.sin(ph);
      u.pelvis.position.y = 0.92 + Math.abs(Math.sin(ph)) * 0.13;
      u.pelvis.rotation.y = Math.floor(beat / 4) % 2 === 1 ? ((beat % 4) / 4) * Math.PI * 2 : Math.sin(ph * 0.5) * 0.25;
      u.torsoGroup.rotation.set(0.05, 0, -side * 0.12);
      u.headGroup.rotation.set(-0.08, side * 0.2, side * 0.1);
      u.armR.shoulderPivot.rotation.set(-2.7, 0, 0.35 + Math.sin(ph * 2) * 0.15);
      u.armR.elbowPivot.rotation.set(-0.35 + Math.sin(ph * 4) * 0.25, 0, 0);
      u.armL.shoulderPivot.rotation.set(-0.35, 0, -0.95);
      u.armL.elbowPivot.rotation.set(-1.7, 0, 0);
      const kick = Math.max(0, side);
      const kick2 = Math.max(0, -side);
      u.legL.hipPivot.rotation.x = -kick * 0.75;
      u.legR.hipPivot.rotation.x = -kick2 * 0.75;
      if (u.legL.kneePivot) u.legL.kneePivot.rotation.x = kick * 1.2;
      if (u.legR.kneePivot) u.legR.kneePivot.rotation.x = kick2 * 1.2;
    } else if (state.id === 'robot') {
      // Stop-motion animatronic: poses snap on every beat with a tiny overshoot
      const beat = (t * state.bpm) / 60;
      const n = Math.floor(beat);
      const f = beat - n;
      const settle = f < 0.12 ? 1 + Math.sin((f / 0.12) * Math.PI) * 0.12 : 1;
      const pose = n % 4;
      const tz = [0.0, 0.35, 0.0, -0.35][pose];
      const armA = [-1.57, -1.57, 0, -1.57][pose];
      const armB = [0, -1.57, -1.57, -1.57][pose];
      u.pelvis.position.y = 0.9 + (pose % 2) * 0.03;
      u.torsoGroup.rotation.set(0, tz * settle, 0);
      u.headGroup.rotation.set(0, -tz * 1.4 * settle, pose === 2 ? 0.18 : 0);
      u.armL.shoulderPivot.rotation.set(armA * settle, 0, -0.1);
      u.armL.elbowPivot.rotation.set(pose % 2 ? -1.57 : 0, 0, 0);
      u.armR.shoulderPivot.rotation.set(armB * settle, 0, 0.1);
      u.armR.elbowPivot.rotation.set(pose % 2 ? 0 : -1.57, 0, 0);
      u.legL.hipPivot.rotation.x = pose === 1 ? -0.3 : 0;
      u.legR.hipPivot.rotation.x = pose === 3 ? -0.3 : 0;
    } else if (state.id === 'shuffle') {
      // Running-man shuffle: knee lifts on the beat while the standing foot slides back
      const beat = (t * state.bpm) / 60;
      const ph = beat * Math.PI;
      const a = Math.sin(ph);
      const liftL = Math.max(0, a);
      const liftR = Math.max(0, -a);
      u.pelvis.position.y = 0.9 + Math.abs(Math.cos(ph)) * 0.05;
      u.pelvis.position.x = Math.sin(ph * 0.25) * 0.12;
      u.torsoGroup.rotation.set(0.16, Math.sin(ph * 0.5) * 0.15, 0);
      u.headGroup.rotation.set(Math.abs(a) * 0.12 - 0.05, 0, 0);
      u.legL.hipPivot.rotation.x = -liftL * 1.05 + liftR * 0.35;
      u.legR.hipPivot.rotation.x = -liftR * 1.05 + liftL * 0.35;
      if (u.legL.kneePivot) u.legL.kneePivot.rotation.x = liftL * 1.35;
      if (u.legR.kneePivot) u.legR.kneePivot.rotation.x = liftR * 1.35;
      u.armL.shoulderPivot.rotation.set(-0.5 - a * 0.55, 0, -0.18);
      u.armR.shoulderPivot.rotation.set(-0.5 + a * 0.55, 0, 0.18);
      u.armL.elbowPivot.rotation.set(-1.3, 0, 0);
      u.armR.elbowPivot.rotation.set(-1.3, 0, 0);
    } else if (state.id === 'disco') {
      // 70s disco: point up-cross-down on the beat with hip sways
      const beat = (t * state.bpm) / 60;
      const ph = beat * Math.PI;
      const up = (Math.floor(beat) % 2) === 0;
      const sway = Math.sin(ph);
      u.pelvis.position.y = 0.9 + Math.abs(Math.sin(ph)) * 0.05;
      u.pelvis.position.x = sway * 0.1;
      u.pelvis.rotation.y = 0.3;
      u.torsoGroup.rotation.set(0, -0.15, -sway * 0.14);
      u.headGroup.rotation.set(up ? -0.25 : 0.15, up ? 0.25 : -0.2, 0);
      u.armR.shoulderPivot.rotation.set(up ? -2.75 : -0.5, 0, up ? 0.5 : -0.6);
      u.armR.elbowPivot.rotation.set(0, 0, 0);
      u.armL.shoulderPivot.rotation.set(-0.2, 0, -0.35);
      u.armL.elbowPivot.rotation.set(-1.4, 0, 0);
      u.legL.hipPivot.rotation.set(-0.12, 0, -0.12 - Math.max(0, sway) * 0.2);
      u.legR.hipPivot.rotation.set(0.05, 0, 0.12);
      if (u.legL.kneePivot) u.legL.kneePivot.rotation.x = 0.35 + Math.max(0, sway) * 0.3;
    } else {
      // Fallback wave
      u.armL.shoulderPivot.rotation.set(-0.15, 0, -2.55);
      u.armL.elbowPivot.rotation.set(0, 0, Math.sin(t * 11) * 0.45);
      u.headGroup.rotation.z = Math.sin(t * 5) * 0.1;
    }
    return true;
  }

  projectWorldToScreen(x, y, z) {
    this._projVec.set(x, y, z);
    this._projVec.project(this.camera);
    const inFront = this._projVec.z < 1.0 && this._projVec.z > -1.0;
    return {
      x: (this._projVec.x * 0.5 + 0.5) * window.innerWidth,
      y: (-this._projVec.y * 0.5 + 0.5) * window.innerHeight,
      inFront,
    };
  }

  buildLobbyEnvironment() {
    const TEX = this.TEX;
    this.lobbyHemi = new THREE.HemisphereLight(0x2d385e, 0x0b0910, 0.85);
    this.lobbyHemi.userData.base = 0.85;
    this.lobbyGroup.add(this.lobbyHemi);

    const spotRed = new THREE.SpotLight(0xff2a44, 118, 26, Math.PI / 4, 0.55, 1.5);
    spotRed.position.set(-4.5, 7.5, 4.5);
    spotRed.castShadow = !this.isSoftwareGl;
    const spotBlue = new THREE.SpotLight(0x2a7bff, 118, 26, Math.PI / 4, 0.55, 1.5);
    spotBlue.position.set(4.5, 7.5, 4.5);
    spotBlue.castShadow = !this.isSoftwareGl;
    const rimBack = new THREE.PointLight(0xffaa55, 36, 16, 1.5);
    rimBack.position.set(0, 3.6, -3.5);
    this.lobbyGroup.add(spotRed, spotBlue, rimBack);

    const lobbyFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 22),
      new THREE.MeshStandardMaterial({ map: TEX.floor, bumpMap: TEX.floorBump, bumpScale: 0.015, roughness: 0.7 })
    );
    lobbyFloor.rotation.x = -Math.PI / 2;
    lobbyFloor.position.set(0, -0.45, 0);
    lobbyFloor.receiveShadow = true;
    this.lobbyGroup.add(lobbyFloor);

    const stageBase = new THREE.Mesh(
      new THREE.CylinderGeometry(6.1, 6.4, 0.26, 28),
      new THREE.MeshStandardMaterial({ color: 0x221d2a, roughness: 0.5 })
    );
    stageBase.position.set(0, -0.32, 0);
    const stageTop = new THREE.Mesh(
      new THREE.CylinderGeometry(5.5, 5.7, 0.24, 28),
      new THREE.MeshStandardMaterial({ map: TEX.wood, roughness: 0.55 })
    );
    stageTop.position.set(0, -0.12, 0);
    stageTop.receiveShadow = true;
    const brassRim = new THREE.Mesh(
      new THREE.TorusGeometry(5.52, 0.055, 8, 36),
      new THREE.MeshStandardMaterial({ color: 0xf5c518, metalness: 0.85, roughness: 0.25 })
    );
    brassRim.rotation.x = Math.PI / 2;
    const carpet = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.03, 5.5),
      new THREE.MeshStandardMaterial({ color: 0x7c121e, roughness: 0.9 })
    );
    carpet.position.set(0, 0.01, 0.8);
    this.lobbyGroup.add(stageBase, stageTop, brassRim, carpet);

    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(22, 8.5, 0.5),
      new THREE.MeshStandardMaterial({ map: TEX.wall, roughness: 0.85 })
    );
    backWall.position.set(0, 3.8, -4.8);
    this.lobbyGroup.add(backWall);

    const signFrame = new THREE.Mesh(
      new THREE.BoxGeometry(6.6, 1.5, 0.2),
      new THREE.MeshStandardMaterial({ color: 0x161620, metalness: 0.6, roughness: 0.4 })
    );
    signFrame.position.set(0, 4.65, -4.45);
    const signFace = new THREE.Mesh(
      new THREE.PlaneGeometry(6.3, 1.32),
      new THREE.MeshBasicMaterial({ map: TEX.neonSign })
    );
    signFace.position.set(0, 4.65, -4.34);
    this.lobbyGroup.add(signFrame, signFace);

    const curtainGeo = new THREE.PlaneGeometry(4.0, 7.4, 18, 12);
    const posAttr = curtainGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      posAttr.setZ(i, Math.sin(vx * 5.2) * 0.18 + Math.cos(vy * 0.6) * 0.05);
    }
    curtainGeo.computeVertexNormals();
    const curtainMat = new THREE.MeshStandardMaterial({ color: 0x6b0c18, roughness: 0.88, side: THREE.DoubleSide });
    const curtL = new THREE.Mesh(curtainGeo, curtainMat);
    curtL.position.set(-4.6, 3.3, -4.1);
    const curtR = new THREE.Mesh(curtainGeo, curtainMat);
    curtR.position.set(4.6, 3.3, -4.1);
    this.lobbyGroup.add(curtL, curtR);

    this.lobbyGroup.add(createArcadeMachine(TEX, -4.8, -2.5, 0.65, 0xff2a6d, true));
    this.lobbyGroup.add(createPartyTable(TEX, 4.4, -1.6, -0.4));

    const bgOffsets = [
      { id: 'votozero', x: -3.25, z: -3.0, ry: 0.35 },
      { id: 'neko', x: -1.65, z: -3.35, ry: 0.18 },
      { id: 'gaudieri', x: 0.0, z: -3.55, ry: 0.0 },
      { id: 'diva', x: 1.65, z: -3.35, ry: -0.18 },
      { id: 'ziobenni', x: 3.35, z: -3.1, ry: -0.36 },
    ];
    for (const cfg of bgOffsets) {
      const ent = buildCalvanicoEntity(cfg.id, TEX, false);
      ent.position.set(cfg.x, 0, cfg.z);
      ent.rotation.y = cfg.ry;
      if (cfg.id === 'diva' && ent.userData.setEyesOpen) ent.userData.setEyesOpen(true);
      this.lobbyGroup.add(ent);
      this.lobbyEntities.push(ent);
    }

    const dustGeo = new THREE.BufferGeometry();
    const dustVerts = [];
    for (let i = 0; i < 120; i++) {
      dustVerts.push((Math.random() - 0.5) * 12, Math.random() * 5.2, (Math.random() - 0.5) * 9);
    }
    dustGeo.setAttribute('position', new THREE.Float32BufferAttribute(dustVerts, 3));
    this.lobbyDust = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({ color: 0xffe4b5, size: 0.045, transparent: true, opacity: 0.42 })
    );
    this.lobbyGroup.add(this.lobbyDust);
    this.lobbyGroup.add(this.lobbyAvatarsGroup);
    // 3D Weapon Livery preview stage (positioned cleanly in front of Lobby camera when LIVREE tab is open)
    this.liveryPreviewGroup.position.set(0, 1.48, 2.25);
    this.lobbyGroup.add(this.liveryPreviewGroup);
  }

  rebuildLobbyAvatars(members, localCode = null) {
    while (this.lobbyAvatarsGroup.children.length > 0) {
      this.lobbyAvatarsGroup.remove(this.lobbyAvatarsGroup.children[0]);
    }
    this.localLobbyAvatar = null;
    const total = Math.max(1, members.length);
    const frontCount = total <= 4 ? total : Math.ceil(total / 2);
    const backCount = total - frontCount;
    const localLower = localCode ? String(localCode).trim().toLowerCase() : '';

    members.forEach((m, i) => {
      const displayName = m.inMatch ? `${m.name} [IN PARTITA]` : m.name;
      const av = buildBlenderGuard(
        this.TEX,
        displayName,
        m.inMatch ? false : m.ready,
        m.isHost,
        m.skin || 'guard',
        true,
        m.custom || null,
        m.inMatch ? '#64748b' : getSquadColorHex(m)
      );
      if (m.inMatch) {
        // Visually grey out teammates who are still playing in-match while we are back in lobby
        av.traverse((ch) => {
          if (!ch.isMesh || !ch.material || ch.isSprite) return;
          const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
          const cloned = mats.map((mat) => {
            const cMat = mat.clone();
            if (cMat.color) {
              const lum = cMat.color.r * 0.299 + cMat.color.g * 0.587 + cMat.color.b * 0.114;
              const g = Math.max(0.18, Math.min(0.62, lum * 0.72 + 0.14));
              cMat.color.setRGB(g, g, g);
            }
            if (cMat.emissive) cMat.emissive.setRGB(0.04, 0.04, 0.05);
            cMat.transparent = true;
            cMat.opacity = 0.76;
            return cMat;
          });
          ch.material = Array.isArray(ch.material) ? cloned : cloned[0];
        });
        if (av.userData.auraGroup) av.userData.auraGroup.visible = false;
      }
      const isBackRow = i >= frontCount;
      const rowIdx = isBackRow ? i - frontCount : i;
      const rowTotal = isBackRow ? backCount : frontCount;
      const spacing = total > 4 ? 1.92 : 2.25;
      const startX = -((rowTotal - 1) * spacing) / 2;
      const px = startX + rowIdx * spacing;
      const pz = isBackRow
        ? -0.65 + Math.abs(rowIdx - (rowTotal - 1) / 2) * -0.22
        : 1.15 + Math.abs(rowIdx - (rowTotal - 1) / 2) * -0.28;
      av.position.set(px, 0.02, pz);
      av.rotation.y = px * -0.065;
      // Prevent 3D nameplate overlap horizontally & vertically between front and back rows!
      av.traverse((ch) => {
        if (ch.isSprite && ch.position.y > 2.2) {
          ch.scale.set(1.62, 0.40, 1);
          ch.position.y = isBackRow ? 2.84 : 2.48;
        }
      });
      av.userData.baseRotY = av.rotation.y;
      av.userData.memberCode = m.code;
      av.userData.memberName = m.name;
      av.userData.inMatch = !!m.inMatch;
      av.traverse((ch) => {
        ch.userData.lobbyMemberCode = m.code;
        ch.userData.lobbyMemberName = m.name;
      });
      if (localLower && String(m.code || '').trim().toLowerCase() === localLower) {
        this.localLobbyAvatar = av;
      }
      this.lobbyAvatarsGroup.add(av);
    });
    this.lobbyMemberCount = total;
    if (!this.localLobbyAvatar && this.lobbyAvatarsGroup.children.length > 0) {
      this.localLobbyAvatar = this.lobbyAvatarsGroup.children[0];
    }
  }

  updateSingleLobbyAvatar(member) {
    if (!member) return false;
    const targetLower = String(member.code || '').trim().toLowerCase();
    let oldAv = null;
    for (const ch of this.lobbyAvatarsGroup.children) {
      const cCode = String(ch.userData?.memberCode || '').trim().toLowerCase();
      if ((targetLower && cCode === targetLower) || ch === this.localLobbyAvatar) {
        oldAv = ch;
        if (targetLower && cCode === targetLower) break;
      }
    }
    if (!oldAv) {
      this.rebuildLobbyAvatars([member], member.code);
      return true;
    }

    const displayName = member.inMatch ? `${member.name} [IN PARTITA]` : member.name;
    const av = buildBlenderGuard(
      this.TEX,
      displayName,
      member.inMatch ? false : member.ready,
      member.isHost,
      member.skin || 'guard',
      true,
      member.custom || null,
      member.inMatch ? '#64748b' : getSquadColorHex(member)
    );
    av.position.copy(oldAv.position);
    av.rotation.copy(oldAv.rotation);
    av.userData.baseRotY = oldAv.userData.baseRotY ?? oldAv.rotation.y;
    av.userData.memberCode = member.code;
    av.userData.memberName = member.name;
    av.userData.inMatch = !!member.inMatch;
    const oldSpriteY = (() => {
      let y = 2.48;
      oldAv.traverse((ch) => {
        if (ch.isSprite && ch.position.y > 2.2) y = ch.position.y;
      });
      return y;
    })();
    av.traverse((ch) => {
      if (ch.isSprite && ch.position.y > 2.2) {
        ch.scale.set(1.62, 0.40, 1);
        ch.position.y = oldSpriteY;
      }
      ch.userData.lobbyMemberCode = member.code;
      ch.userData.lobbyMemberName = member.name;
    });

    const isLocal = oldAv === this.localLobbyAvatar || (targetLower && String(oldAv.userData?.memberCode || '').trim().toLowerCase() === targetLower);
    this.lobbyAvatarsGroup.remove(oldAv);
    this.lobbyAvatarsGroup.add(av);
    if (isLocal) this.localLobbyAvatar = av;
    return true;
  }

  pickLobbyAvatarAt(clientX, clientY) {
    if (!this.lobbyGroup.visible || !this.lobbyAvatarsGroup.children.length) return null;
    if (!this._lobbyRaycaster) {
      this._lobbyRaycaster = new THREE.Raycaster();
      this._lobbyPointer = new THREE.Vector2();
    }
    const rect = this.renderer.domElement.getBoundingClientRect();
    this._lobbyPointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this._lobbyPointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this._lobbyRaycaster.setFromCamera(this._lobbyPointer, this.camera);
    const hits = this._lobbyRaycaster.intersectObjects(this.lobbyAvatarsGroup.children, true);
    for (const h of hits) {
      if (h.object && h.object.userData && h.object.userData.lobbyMemberCode) {
        return {
          code: h.object.userData.lobbyMemberCode,
          name: h.object.userData.lobbyMemberName,
        };
      }
    }
    return null;
  }

  hideFirstPersonRig() {
    this.activeWeaponId = null;
    this.weaponRecoil = 0;
    this.meleeSwing = 0;
    this.weaponFlashTimer = 0;
    if (this.weaponFlashLight) this.weaponFlashLight.intensity = 0;
    if (this.flashlight) this.flashlight.intensity = 0;
    if (this.flashVolCone) this.flashVolCone.visible = false;
    if (this.weaponVMs) {
      for (const vm of Object.values(this.weaponVMs)) {
        if (vm && vm.group) vm.group.visible = false;
        if (vm && vm.flashMat) vm.flashMat.opacity = 0;
      }
    }
    this.setHeldProp(null);
  }

  clearGameWorld() {
    const sharedGeos = new Set([this._bloodFloorGeo, this._bloodWallGeo, this._dropGeo, this._shardGeo]);
    const sharedMats = new Set([
      this._bloodFloorMat,
      this._oilFloorMat,
      this._bloodWallMat,
      ...(this._shardMatCache ? this._shardMatCache.values() : []),
      ...(this._dropMatCache ? this._dropMatCache.values() : []),
    ]);

    this.gameGroup.traverse((obj) => {
      if (obj.geometry && !sharedGeos.has(obj.geometry) && typeof obj.geometry.dispose === 'function') {
        obj.geometry.dispose();
      }
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && !sharedMats.has(m) && typeof m.dispose === 'function') {
            m.dispose();
          }
        }
      }
    });

    while (this.gameGroup.children.length > 0) {
      this.gameGroup.remove(this.gameGroup.children[0]);
    }
    this.keyMeshes = {};
    this.doorMeshes = {};
    this.lockerMeshes = [];
    this.fusePanels = {};
    this.batteryMeshes = {};
    this.coffeeMeshes = {};
    this.ammoMeshes = {};
    this.medkitMeshes = {};
    this.trapMeshes = {};
    this.propMeshes = {};
    this.remoteMeshes = {};
    this.entityMeshes = {};
    this.decoyMeshes = [];
    this.flashbangMeshes = [];
    this.explosionMeshes = [];
    this.flyingPropMeshes = [];
    this.pingBeacons = [];
    this.bloodDecals = [];
    this.impactParticles = [];
    this.tracers = [];
    this.ceilingFans = [];
    this.ventFans = [];
    this.securityCams = [];
    this.ceilingVentMeshes = {};
    this.ambushCinematic = null;
    this.powerSurgeTimer = 0;
    this.animatedMonitors = [];
    this.corridorLightSpots = [];
    this.corridorLightPool = [];
    this.teammateSpotPool = [];
    this.corridorDust = null;
    this.exitBeacon = null;
    this.hideFirstPersonRig();
  }

  triggerPowerSurge(durationSec = 2.2) {
    this.powerSurgeTimer = Math.max(this.powerSurgeTimer || 0, durationSec);
  }

  triggerCeilingVentAnim(ventId, phase) {
    const vent = this.ceilingVentMeshes && this.ceilingVentMeshes[ventId];
    if (!vent || !vent.userData) return;
    if (phase === 'rattle') {
      vent.userData.rattleTimer = 1.25;
    } else if (phase === 'drop') {
      vent.userData.rattleTimer = 0;
      vent.userData.openTimer = 5.5;
      this.spawnImpactBurst(vent.position.x, 3.35, vent.position.z, 0x94a3b8, 12);
    }
  }

  triggerLockerBust(lockerIdx) {
    const lk = this.lockerMeshes && this.lockerMeshes[lockerIdx];
    if (!lk || !lk.userData) return;
    lk.userData.bustTimer = 4.5;
    if (lk.userData.ledMat) lk.userData.ledMat.color.setHex(0xff2222);
    this.spawnImpactBurst(lk.position.x, 1.35, lk.position.z, 0xf59e0b, 16);
    if (this.fxLight) {
      this.fxLight.color.setHex(0xff3b30);
      this.fxLight.position.set(lk.position.x, 1.8, lk.position.z);
      this.fxLight.intensity = 45;
      this.fxLightUntil = performance.now() + 520;
    }
  }

  triggerDoorBangFx(doorKey) {
    const d = this.doorMeshes && this.doorMeshes[doorKey];
    if (!d) return;
    d.rattleTimer = 0.42;
    d.hitFlash = 0.55;
    const p = d.group.position;
    this.spawnImpactBurst(p.x, 1.55, p.z, 0xf59e0b, 7);
    if (this.fxLight) {
      this.fxLight.color.setHex(0xf97316);
      this.fxLight.position.set(p.x, 1.9, p.z);
      this.fxLight.intensity = 26;
      this.fxLightUntil = performance.now() + 260;
    }
  }

  triggerDoorBreachFx(doorKey, breachCount = 1, broken = false) {
    const d = this.doorMeshes && this.doorMeshes[doorKey];
    if (!d) return;
    d.breachCount = breachCount;
    d.broken = !!broken;
    d.hitFlash = 0.95;
    d.rattleTimer = 0.6;
    const p = d.group.position;
    this.spawnImpactBurst(p.x, 1.65, p.z, broken ? 0xef4444 : 0xfacc15, broken ? 28 : 16);
    if (broken && !d.shatteredDone) {
      d.shatteredDone = true;
      this._spawnDoorDestructionDebris(d);
    }
    if (this.fxLight) {
      this.fxLight.color.setHex(broken ? 0xef4444 : 0xf59e0b);
      this.fxLight.position.set(p.x, 2.0, p.z);
      this.fxLight.intensity = broken ? 68 : 40;
      this.fxLightUntil = performance.now() + (broken ? 700 : 520);
    }
  }

  _spawnDoorDestructionDebris(door) {
    if (!door || !door.group) return;
    const p = door.group.position;
    const isVert = Math.abs(door.group.rotation.y) > 0.5;
    const colors = [0x334155, 0x475569, 0x1e293b, 0xb91c1c, 0xf59e0b];
    const count = this.qualityLevel === 'potato' || this.qualityLevel === 'low' ? 10 : 16;
    for (let i = 0; i < count; i++) {
      const w = 0.22 + Math.random() * 0.45;
      const h = 0.18 + Math.random() * 0.55;
      const dep = 0.06 + Math.random() * 0.08;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, dep),
        new THREE.MeshStandardMaterial({
          color: colors[i % colors.length],
          roughness: 0.72,
          metalness: 0.35,
        })
      );
      const along = (Math.random() - 0.5) * 2.4;
      mesh.position.set(
        p.x + (isVert ? (Math.random() - 0.5) * 0.3 : along),
        0.55 + Math.random() * 2.2,
        p.z + (isVert ? along : (Math.random() - 0.5) * 0.3)
      );
      mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      this.gameGroup.add(mesh);
      const sideSign = i % 2 === 0 ? 1 : -1;
      const blast = 3.2 + Math.random() * 4.8;
      this.impactParticles.push({
        mesh,
        vx: isVert ? sideSign * blast : (Math.random() - 0.5) * 5.2,
        vy: 1.8 + Math.random() * 4.2,
        vz: isVert ? (Math.random() - 0.5) * 5.2 : sideSign * blast,
        life: 2.2 + Math.random() * 1.4,
      });
    }
  }

  triggerCameraSmashFx(camIdx) {
    const sc = this.securityCams && this.securityCams[camIdx];
    if (!sc) return;
    sc.broken = true;
    sc.punchTimer = 1.4;
    if (sc.ledMat) sc.ledMat.color.setHex(0x111111);
    const p = sc.group.position;
    this.spawnImpactBurst(p.x, p.y - 0.1, p.z, 0xfacc15, 18);
  }

  triggerAmbushCinematic({ targetPos, lookAtPos, durationMs = 1450 }) {
    if (!targetPos || !lookAtPos) return;
    const now = performance.now();
    this.ambushCinematic = {
      startedAt: now,
      durationMs,
      fromPos: this.camera.position.clone(),
      fromQuat: this.camera.quaternion.clone(),
      camPos: new THREE.Vector3(targetPos.x, targetPos.y ?? 1.55, targetPos.z),
      lookAt: new THREE.Vector3(lookAtPos.x, lookAtPos.y ?? 1.45, lookAtPos.z),
    };
    if (this.fxLight) {
      this.fxLight.color.setHex(0xff2a44);
      this.fxLight.position.set(lookAtPos.x, 2.1, lookAtPos.z);
      this.fxLight.intensity = 52;
      this.fxLightUntil = now + durationMs;
    }
  }

  isAmbushCinematicActive() {
    return !!(this.ambushCinematic && performance.now() - this.ambushCinematic.startedAt < this.ambushCinematic.durationMs);
  }

  updateAmbushCinematic(now) {
    const ac = this.ambushCinematic;
    if (!ac) return false;
    const elapsed = now - ac.startedAt;
    if (elapsed >= ac.durationMs) {
      this.ambushCinematic = null;
      return false;
    }
    const u = elapsed / ac.durationMs;
    // Fast whip-in (0..0.22), dramatic horror focus with micro-shake (0.22..0.78), smooth return (0.78..1.0)
    let blend = 1;
    if (u < 0.22) blend = 1 - Math.pow(1 - u / 0.22, 3);
    else if (u > 0.78) blend = Math.max(0, 1 - (u - 0.78) / 0.22);

    const shakeAmp = u > 0.18 && u < 0.75 ? 0.055 : 0.01;
    const sx = (Math.sin(now * 0.065) + Math.cos(now * 0.11)) * shakeAmp;
    const sy = Math.cos(now * 0.082) * shakeAmp;

    const targetCamPos = ac.camPos.clone().add(new THREE.Vector3(sx, sy, sx * 0.5));
    this.camera.position.lerpVectors(ac.fromPos, targetCamPos, blend);
    this.camera.lookAt(ac.lookAt.x + sx * 1.5, ac.lookAt.y + sy * 1.5, ac.lookAt.z);
    if (this.fpLight) {
      this.fpLight.position.copy(this.camera.position);
      this.fpLightTarget.position.copy(ac.lookAt);
    }
    return true;
  }

  buildGameWorld(gameState, localCode) {
    this.clearGameWorld();
    const TEX = this.TEX;

    // Dedicated SpotLight pool for teammates (smart scaling for potato/low so GPU light loops stay fast!)
    this.teammateSpotPool = [];
    const spotPoolCount = this.qualityLevel === 'potato' ? 1 : (this.qualityLevel === 'low' || this.isSoftwareGl ? 2 : 4);
    for (let i = 0; i < spotPoolCount; i++) {
      const sp = new THREE.SpotLight(0xfff5e4, 0, 34, Math.PI / 4.0, 0.44, 1.2);
      sp.castShadow = false;
      const tgt = new THREE.Object3D();
      this.gameGroup.add(sp, tgt);
      sp.target = tgt;
      this.teammateSpotPool.push({ light: sp, target: tgt });
    }

    // Genuine blackout darkness BEFORE generators/fuses are repaired (flashlight is essential!)
    this.ambientHemi = new THREE.HemisphereLight(0x1b2748, 0x05050a, 0.1);
    this.gameGroup.add(this.ambientHemi);
    this.scene.environmentIntensity = 0.08;
    if (this.scene.fog) this.scene.fog.density = 0.068;

    const worldW = MAP_COLS * TILE_SIZE;
    const worldH = MAP_ROWS * TILE_SIZE;

    // Match repeating floor/ceiling textures to active map size (16x16 .. 26x26)
    if (TEX.floor) TEX.floor.repeat.set(MAP_COLS, MAP_ROWS);
    if (TEX.floorBump) TEX.floorBump.repeat.set(MAP_COLS, MAP_ROWS);
    if (TEX.ceiling) TEX.ceiling.repeat.set(MAP_COLS, MAP_ROWS);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(worldW, worldH),
      new THREE.MeshStandardMaterial({
        map: TEX.floor,
        bumpMap: TEX.floorBump,
        bumpScale: 0.028,
        roughness: 0.48,
        metalness: 0.14,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(worldW / 2, 0, worldH / 2);
    floor.receiveShadow = true;
    this.gameGroup.add(floor);

    // Themed room floors: one merged quad mesh per finish, laid just above the base checkerboard
    const FLOOR_LOOK = {
      parquet: { roughness: 0.52, metalness: 0.0 },
      kitchen_tile: { roughness: 0.34, metalness: 0.02 },
      pastry_tile: { roughness: 0.3, metalness: 0.0 },
      linoleum: { roughness: 0.46, metalness: 0.0 },
      marble: { roughness: 0.16, metalness: 0.04 },
      epoxy: { roughness: 0.28, metalness: 0.06 },
    };
    const bySurface = new Map();
    for (const f of FLOOR_SURFACES || []) {
      if (!f.overlay || !TEX.floorThemes || !TEX.floorThemes[f.surface]) continue;
      if (!bySurface.has(f.surface)) bySurface.set(f.surface, []);
      bySurface.get(f.surface).push(f);
    }
    for (const [surface, tiles] of bySurface) {
      const pos = new Float32Array(tiles.length * 18);
      const uv = new Float32Array(tiles.length * 12);
      const nrm = new Float32Array(tiles.length * 18);
      tiles.forEach((t, i) => {
        const x0 = t.col * TILE_SIZE, x1 = x0 + TILE_SIZE, z0 = t.row * TILE_SIZE, z1 = z0 + TILE_SIZE;
        // two triangles, counter-clockwise seen from above (normal +Y)
        pos.set([x0, 0, z0, x0, 0, z1, x1, 0, z1, x0, 0, z0, x1, 0, z1, x1, 0, z0], i * 18);
        uv.set([0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1], i * 12);
        for (let k = 0; k < 6; k++) nrm.set([0, 1, 0], i * 18 + k * 3);
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.computeBoundingSphere();
      const look = FLOOR_LOOK[surface] || { roughness: 0.5, metalness: 0 };
      const m = new THREE.Mesh(
        g,
        new THREE.MeshStandardMaterial({
          map: TEX.floorThemes[surface],
          roughness: look.roughness,
          metalness: look.metalness,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -2,
        })
      );
      m.position.y = 0.003;
      m.receiveShadow = true;
      m.name = `floor_${surface}`;
      this.gameGroup.add(m);
    }

    const dustCount = this.isSoftwareGl ? 130 : Math.min(420, Math.round(MAP_COLS * MAP_ROWS * 0.72));
    const dustGeo = new THREE.BufferGeometry();
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = 4 + Math.random() * (worldW - 8);
      dustPos[i * 3 + 1] = 0.35 + Math.random() * 3.1;
      dustPos[i * 3 + 2] = 4 + Math.random() * (worldH - 8);
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    this.corridorDust = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        color: 0xcbd5e1,
        size: 0.065,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.gameGroup.add(this.corridorDust);

    const ceil = new THREE.Mesh(
      new THREE.PlaneGeometry(worldW, worldH),
      new THREE.MeshStandardMaterial({ map: TEX.ceiling, roughness: 0.92 })
    );
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(worldW / 2, 3.8, worldH / 2);
    this.gameGroup.add(ceil);

    const fuseList = Object.values(gameState.fuses || {});
    const fuseCount = Math.max(1, fuseList.length);

    const wallPositions = [];
    const fixtureHousings = [];
    for (let r = 0; r < MAP_ROWS; r++) {
      for (let c = 0; c < MAP_COLS; c++) {
        const ch = RAW_MAP[r][c];
        const cx = (c + 0.5) * TILE_SIZE;
        const cz = (r + 0.5) * TILE_SIZE;

        if (ch === '#') {
          wallPositions.push({ cx, cz });
        } else if (ch === 'V') {
          this.gameGroup.add(createVentTile(TEX, c, r, this.ventFans));
        } else if (ch === 'a') {
          this.gameGroup.add(createNarrowAlleyArch(TEX, c, r, isVentNorthSouth(c, r)));
        } else if (ch === 'R' || ch === 'B' || ch === 'G' || ch === 'E') {
          const isVertical =
            r > 0 && r < MAP_ROWS - 1 && RAW_MAP[r - 1][c] === '#' && RAW_MAP[r + 1][c] === '#';
          const door = createBlastDoor(TEX, ch, cx, cz, isVertical);
          this.gameGroup.add(door.group);
          this.doorMeshes[ch] = door;

          if (ch === 'E') {
            const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
            const beaconMesh = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), beaconMat);
            beaconMesh.position.set(cx, 3.45, cz - 1.6);
            const beaconLight = new THREE.PointLight(0xff3333, 14, 14, 1.5);
            beaconLight.position.set(cx, 3.2, cz - 1.6);
            this.gameGroup.add(beaconMesh, beaconLight);
            this.exitBeacon = { meshMat: beaconMat, light: beaconLight };
          }
        } else {
          if ((r + c) % 6 === 0 && ch === '.') {
            // Map each ceiling fixture to the nearest fuse sector so repairing a fuse physically ignites its corridor lights!
            let sectorIdx = 0;
            if (fuseList.length > 0) {
              let bestD = Infinity;
              fuseList.forEach((f, idx) => {
                const d = (f.x - cx) * (f.x - cx) + (f.z - cz) * (f.z - cz);
                if (d < bestD) {
                  bestD = d;
                  sectorIdx = idx;
                }
              });
            }
            const fixtureMat = new THREE.MeshBasicMaterial({ color: 0x3b1218 });
            const fixture = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.36), fixtureMat);
            fixture.position.set(cx, 3.74, cz);
            const haloMat = new THREE.SpriteMaterial({
              map: TEX.glow,
              color: 0x7f1d1d,
              transparent: true,
              opacity: 0.14,
              blending: THREE.AdditiveBlending,
            });
            const halo = new THREE.Sprite(haloMat);
            halo.position.set(cx, 3.55, cz);
            halo.scale.set(3.2, 2.2, 1);
            // The luminous insert sits inside a ceiling-mounted metal housing.
            fixtureHousings.push([cx, cz]);
            this.gameGroup.add(fixture, halo);

            this.corridorLightSpots.push({
              x: cx,
              y: 3.42,
              z: cz,
              baseX: cx,
              baseZ: cz,
              fixture,
              fixtureMat,
              halo,
              haloMat,
              sectorIdx: sectorIdx % fuseCount,
              alwaysOn: false,
              seed: r * 11 + c * 7,
              poweredAt: 0,
            });
          }
          if (ch === 'P') {
            this.corridorLightSpots.push({
              x: cx,
              y: 3.3,
              z: cz,
              baseX: cx,
              baseZ: cz,
              fixture: null,
              fixtureMat: null,
              halo: null,
              haloMat: null,
              sectorIdx: -1,
              alwaysOn: true,
              seed: 1,
              poweredAt: 0,
            });
          }
        }
      }
    }

    // Dynamic Corridor Light Pool (1 in potato, 2 in low/perf, 4 in medium, 6 in high)
    const poolCount = this.qualityLevel === 'potato'
      ? 1
      : (this.qualityLevel === 'low' || this.isSoftwareGl ? 2 : this.qualityLevel === 'medium' ? 4 : 6);
    for (let i = 0; i < poolCount; i++) {
      const pl = new THREE.PointLight(0x7aa8ff, 12, 18, 1.42);
      pl.position.set(6, 3.3, 6);
      this.gameGroup.add(pl);
      this.corridorLightPool.push({ light: pl, spot: null });
    }

    // Single permanent reusable explosion/flash FX PointLight (ZERO runtime shader recompilations!)
    this.fxLight = new THREE.PointLight(0xff6b00, 0, 22, 1.3);
    this.fxLight.position.set(6, 2, 6);
    this.lightBudget.pinned = new Set([this.fxLight, this.weaponFlashLight, this.flashlight]);
    this.fxLightUntil = 0;
    this.gameGroup.add(this.fxLight);
    if (!this._shardMatCache) this._shardMatCache = new Map();
    if (!this._dropMatCache) this._dropMatCache = new Map();

    // Permanent CCTV Night-Vision light (always in scene at intensity 0 -> ZERO shader recompile stutter on [M]!)
    this.cctvNvLight = new THREE.PointLight(0x86efac, 0, 26, 1.35);
    this.cctvNvLight.position.set(6, 3.2, 6);
    this.gameGroup.add(this.cctvNvLight);

    // Instanced walls & trims (super fast even on 26x26 Night 5! Walls receiveShadow without redundant castShadow -> huge GPU win, identical quality!)
    const wallMat = new THREE.MeshStandardMaterial({
      map: TEX.wall,
      bumpMap: TEX.grimeBump,
      bumpScale: 0.02,
      roughness: 0.86,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x101016, roughness: 0.6, metalness: 0.3 });
    const wallInst = new THREE.InstancedMesh(new THREE.BoxGeometry(TILE_SIZE, 3.8, TILE_SIZE), wallMat, wallPositions.length);
    const baseInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(TILE_SIZE + 0.08, 0.22, TILE_SIZE + 0.08),
      trimMat,
      wallPositions.length
    );
    const crownInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(TILE_SIZE + 0.08, 0.18, TILE_SIZE + 0.08),
      trimMat,
      wallPositions.length
    );
    wallInst.castShadow = false;
    wallInst.receiveShadow = true;
    wallInst.frustumCulled = false;
    baseInst.frustumCulled = false;
    crownInst.frustumCulled = false;

    const dummy = new THREE.Object3D();
    if (fixtureHousings.length) {
      const housing = new THREE.InstancedMesh(new THREE.BoxGeometry(1.58, 0.08, 0.52),
        new THREE.MeshStandardMaterial({ color: 0x3a414b, roughness: 0.53, metalness: 0.55 }), fixtureHousings.length);
      fixtureHousings.forEach(([x, z], i) => {
        dummy.position.set(x, 3.78, z);
        dummy.updateMatrix();
        housing.setMatrixAt(i, dummy.matrix);
      });
      this.gameGroup.add(housing);
    }
    const railInst =
      this.perfTier !== 'potato'
        ? new THREE.InstancedMesh(
            new THREE.BoxGeometry(TILE_SIZE + 0.06, 0.11, TILE_SIZE + 0.06),
            new THREE.MeshStandardMaterial({ color: 0x3b1f24, roughness: 0.52, metalness: 0.32 }),
            wallPositions.length
          )
        : null;
    if (railInst) railInst.frustumCulled = false;

    wallPositions.forEach((wp, idx) => {
      dummy.position.set(wp.cx, 1.9, wp.cz);
      dummy.updateMatrix();
      wallInst.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(wp.cx, 0.11, wp.cz);
      dummy.updateMatrix();
      baseInst.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(wp.cx, 3.71, wp.cz);
      dummy.updateMatrix();
      crownInst.setMatrixAt(idx, dummy.matrix);
      if (railInst) {
        dummy.position.set(wp.cx, 1.18, wp.cz);
        dummy.updateMatrix();
        railInst.setMatrixAt(idx, dummy.matrix);
      }
    });
    this.gameGroup.add(wallInst, baseInst, crownInst);
    if (this.qualityLevel !== 'potato') this.gameGroup.add(buildWallDetails(RAW_MAP, TILE_SIZE));
    if (railInst) this.gameGroup.add(railInst);

    // Overhead industrial pipes & structural ceiling beams scaled to map width/height
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x3b424d, roughness: 0.38, metalness: 0.78 });
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x171b24, roughness: 0.7, metalness: 0.35 });
    for (let z = 10; z < worldH - 6; z += 18) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, worldW - 8, 8), pipeMat);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(worldW / 2, 3.58, z);
      this.gameGroup.add(pipe);
      if (this.perfTier !== 'potato') {
        const pipe2 = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, worldW - 8, 6), pipeMat);
        pipe2.rotation.z = Math.PI / 2;
        pipe2.position.set(worldW / 2, 3.52, z + 0.36);
        const beam = new THREE.Mesh(new THREE.BoxGeometry(worldW - 8, 0.24, 0.32), beamMat);
        beam.position.set(worldW / 2, 3.68, z - 0.65);
        this.gameGroup.add(pipe2, beam);
      }
    }

    // Battery Recharger in Security Office
    const chGroup = new THREE.Group();
    chGroup.position.set(CHARGE_STATION.x, 1.4, CHARGE_STATION.z);
    const chBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.85, 0.25),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.4 })
    );
    const chLed = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.35), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    chLed.position.set(0, 0.1, 0.13);
    chGroup.add(chBox, chLed);
    this.gameGroup.add(chGroup);

    // Security Desk near spawn
    const desk = createSecurityDesk(TEX, 10.6, 5.2, this.animatedMonitors);
    this.gameGroup.add(desk.group);
    this.ceilingFans.push(desk.fan);

    // Static furniture + decor are parented to one root so they can be merged into a few batches.
    const staticRoot = new THREE.Group();
    staticRoot.name = 'static_furniture';
    this.gameGroup.add(staticRoot);
    // Rich Structured Interior Furniture Placement (tables, booths, counters, desks, benches, storage racks, wall extinguisher & medkit cabinets!)
    for (const fs of FURNITURE_SPOTS || []) {
      const rot = fs.ry ?? fs.rot ?? 0;
      const fKind = fs.kind || fs.type;
      if (fKind === 'party_table') {
        staticRoot.add(createPartyTable(TEX, fs.x, fs.z, rot));
      } else if (fKind === 'rug_table') {
        staticRoot.add(createAreaRug(fs.x, fs.z, rot, 3.0, 2.3, 0x7f1d1d));
        staticRoot.add(createPartyTable(TEX, fs.x, fs.z, rot));
      } else if (fKind === 'dining_booth') {
        staticRoot.add(createDiningBooth(TEX, fs.x, fs.z, rot));
      } else if (fKind === 'restaurant_counter') {
        staticRoot.add(createRestaurantCounter(TEX, fs.x, fs.z, rot));
      } else if (fKind === 'teacher_desk') {
        staticRoot.add(createTeacherDesk(TEX, fs.x, fs.z, rot));
      } else if (fKind === 'desk_chair') {
        staticRoot.add(createSchoolDesk(TEX, fs.x, fs.z, rot));
      } else if (fKind === 'lab_bench') {
        staticRoot.add(createLabBench(fs.x, fs.z, rot));
      } else if (fKind === 'hall_bench') {
        staticRoot.add(createHallBench(TEX, fs.x, fs.z, rot));
      } else if (fKind === 'storage_shelf') {
        staticRoot.add(createStorageShelf(TEX, fs.x, fs.z, rot));
      } else if (fKind === 'extinguisher_slot') {
        staticRoot.add(createExtinguisherWallSlot(TEX, fs.x, fs.z, rot));
      } else if (fKind === 'medkit_slot') {
        staticRoot.add(createMedkitWallSlot(TEX, fs.x, fs.z, rot));
      } else if (fKind === 'vending') {
        staticRoot.add(createVendingMachine(TEX, fs.x, fs.z, rot));
      } else if (fKind === 'bookshelf') {
        staticRoot.add(createBookshelf(TEX, fs.x, fs.z, rot));
      } else if (fKind === 'arcade') {
        staticRoot.add(createArcadeMachine(TEX, fs.x, fs.z, rot, 0xf59e0b, true));
      } else if (fKind === 'plant') {
        staticRoot.add(createPottedPlant(fs.x, fs.z, rot));
      } else if (fKind === 'chalkboard') {
        staticRoot.add(createChalkboard(TEX, fs.x, fs.z, rot));
      } else if (fKind === 'cabinet') {
        staticRoot.add(createFilingCabinet(fs.x, fs.z, rot));
      } else if (fKind === 'kitchen_island') {
        staticRoot.add(createKitchenIsland(TEX, fs.x, fs.z, rot));
      } else if (fKind === 'stove_range') {
        staticRoot.add(createStoveRange(TEX, fs.x, fs.z, rot));
      } else if (fKind === 'fridge') {
        staticRoot.add(createKitchenFridge(TEX, fs.x, fs.z, rot));
      } else if (fKind === 'party_chairs') {
        staticRoot.add(createAreaRug(fs.x, fs.z, rot, 2.5, 2.0, 0x1e3a5f));
      }
    }

    // Static decor: same models as throwables but not interactive (over the per-night prop budget)
    for (const d of DECOR_SPOTS || []) {
      const m = createThrowablePropMesh(d.type, TEX);
      if (m.userData && m.userData.ring) {
        m.remove(m.userData.ring);
        m.userData.ring = null;
      }
      m.position.set(d.x, d.y || 0, d.z);
      m.rotation.y = d.ry || 0;
      m.userData.staticDecor = true;
      staticRoot.add(m);
    }

    // Ambient eerie blood puddles spread dynamically across map
    const bloodSeeds = [
      [worldW * 0.48, worldH * 0.28, false],
      [worldW * 0.22, worldH * 0.42, false],
      [worldW * 0.74, worldH * 0.22, true],
      [worldW * 0.5, worldH * 0.74, false],
      [worldW * 0.78, worldH * 0.65, true],
    ];
    for (const [bx, bz, oil] of bloodSeeds) {
      this.spawnBloodDecal(bx, 0.02, bz, 'floor', 1.25, oil);
    }

    // Wall Posters placed safely along outer perimeter walls inside any map size
    const posters = [
      { tex: TEX.poster_fng_dark, x: Math.min(worldW - 10, 26), z: 4.08, ry: 0, w: 1.9, h: 1.1 },
      { tex: TEX.poster_gtg_cover, x: worldW * 0.5, z: 4.08, ry: 0, w: 1.1, h: 1.45 },
      { tex: TEX.poster_votozero, x: 4.08, z: worldH * 0.45, ry: Math.PI / 2, w: 0.95, h: 1.45 },
      { tex: TEX.poster_ziobenni_stage, x: worldW - 4.08, z: worldH * 0.45, ry: -Math.PI / 2, w: 0.95, h: 1.45 },
      { tex: TEX.poster_fng_smile, x: worldW * 0.5, z: worldH - 4.08, ry: Math.PI, w: 1.9, h: 1.1 },
    ];
    for (const p of posters) {
      if (!p.tex) continue;
      const pm = new THREE.Mesh(
        new THREE.PlaneGeometry(p.w, p.h),
        new THREE.MeshStandardMaterial({ map: p.tex, roughness: 0.65 })
      );
      pm.position.set(p.x, 1.95, p.z);
      pm.rotation.y = p.ry;
      this.gameGroup.add(pm);
    }

    // Glowing overhead corridor emergency signs for richer institutional atmosphere (single shared material!)
    if (TEX.corridorSign) {
      const signMat = new THREE.MeshBasicMaterial({ map: TEX.corridorSign });
      const signGeo = new THREE.BoxGeometry(1.45, 0.48, 0.08);
      const signSpots = [
        { x: worldW * 0.25, z: 4.16, ry: 0 },
        { x: worldW * 0.75, z: 4.16, ry: 0 },
        { x: worldW * 0.5, z: worldH - 4.16, ry: Math.PI },
      ];
      for (const ss of signSpots) {
        const sm = new THREE.Mesh(signGeo, signMat);
        sm.position.set(ss.x, 3.28, ss.z);
        sm.rotation.y = ss.ry;
        this.gameGroup.add(sm);
      }
    }

    LOCKERS.forEach((lk) => {
      const lm = createLockerMesh(lk);
      this.gameGroup.add(lm);
      this.lockerMeshes.push(lm);
    });

    // Build any dynamic closable Security Corridor Doors (sec_0, sec_1, ...)
    if (gameState && gameState.doors) {
      for (const [dKey, dObj] of Object.entries(gameState.doors)) {
        if (this.doorMeshes[dKey] || !dObj || dObj.type !== 'security') continue;
        const door = createBlastDoor(TEX, 'S', dObj.x, dObj.z, !!dObj.vertical);
        door.unlocked = true;
        door.open = !!dObj.open;
        this.gameGroup.add(door.group);
        this.doorMeshes[dKey] = door;
      }
    }

    CCTV_CAMERAS.forEach((camCfg) => {
      const prop = createSecurityCameraProp(camCfg);
      this.gameGroup.add(prop.group);
      this.securityCams.push(prop);
    });

    // Ceiling Vent Ambush Grates (rattle & slam open when an animatronic drops from above!)
    (CEILING_VENT_SPOTS || []).forEach((v) => {
      const grate = createCeilingVentGrate(TEX, v.x, v.z);
      this.gameGroup.add(grate);
      this.ceilingVentMeshes[v.id] = grate;
    });

    if (gameState.fuses) {
      for (const f of Object.values(gameState.fuses)) {
        const panel = createFusePanel(TEX, f.x, f.z, f.ry || 0);
        panel.setFixed(f.fixed);
        this.gameGroup.add(panel.group);
        this.fusePanels[f.id] = panel;
      }
    }

    // Battery pickups (rest flush on desks/benches/shelves when b.y > 0)
    const batMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xfacc15,
      emissiveIntensity: 0.65,
      metalness: 0.6,
    });
    const batCapMat = new THREE.MeshStandardMaterial({ color: 0x333333, metalness: 0.8 });
    (gameState.batteries || []).forEach((b) => {
      const bg = new THREE.Group();
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.3, 12), batMat);
      cyl.position.y = 0.15;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 10), batCapMat);
      cap.position.y = 0.325;
      bg.add(cyl, cap);
      const baseY = b.y || 0;
      bg.position.set(b.x, baseY > 0.05 ? baseY : 0.42, b.z);
      bg.rotation.y = b.ry || 0;
      bg.userData = { baseY, onSurface: baseY > 0.05 };
      this.gameGroup.add(bg);
      this.batteryMeshes[b.id] = bg;
    });

    (gameState.coffees || []).forEach((c) => {
      const cg = createCoffeePickup(c.x, c.z, c.y || 0, c.ry || 0);
      this.gameGroup.add(cg);
      this.coffeeMeshes[c.id] = cg;
    });

    (gameState.ammos || []).forEach((a) => {
      const ag = createAmmoPickup(TEX, a.x, a.z, a.y || 0, a.ry || 0);
      this.gameGroup.add(ag);
      this.ammoMeshes[a.id] = ag;
    });

    (gameState.medkits || []).forEach((m) => {
      const mg = createMedkitPickup(TEX, m.x, m.z, m.y || 0, m.ry || 0);
      this.gameGroup.add(mg);
      this.medkitMeshes[m.id] = mg;
    });

    Object.values(gameState.keys).forEach((k) => {
      const km = createKeyPickup(TEX, k);
      this.gameGroup.add(km);
      this.keyMeshes[k.id] = km;
    });

    // Interactive Throwable Physics Props
    if (gameState.props) {
      this.syncThrowableProps(gameState.props);
    }

    // Calvanico Entities (skip per-entity PointLight in low/potato mode for huge FPS boost!)
    const useEntLights = !this.isSoftwareGl && this.qualityLevel !== 'low' && this.qualityLevel !== 'potato';
    (gameState.entities || []).forEach((ent) => {
      const mesh = buildCalvanicoEntity(ent.id, TEX, useEntLights);
      mesh.position.set(ent.x, 0, ent.z);
      this.gameGroup.add(mesh);
      this.entityMeshes[ent.id] = mesh;
    });

    // Remote Players (case-insensitive guard so local player NEVER spawns a self-mesh!)
    const localLower = String(localCode || '').trim().toLowerCase();
    Object.values(gameState.players).forEach((p) => {
      if (String(p.code || '').trim().toLowerCase() !== localLower) this.ensureRemotePlayer(p);
    });

    // Merge static furniture/decor into per-material, per-cell batches (thousands of draw calls -> ~100s)
    try {
      this.staticBatchStats = bakeStaticBatches(staticRoot, TILE_SIZE * 8);
    } catch (err) {
      console.warn('Static batching skipped:', err);
      this.staticBatchStats = null;
    }
  }

  async prewarmWorld() {
    await new Promise((r) => requestAnimationFrame(r));
    this.updateCorridorLightPool(performance.now(), true);
    if (!this.isSoftwareGl) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {
        // Ignore
      }
    }
    this.render();
    await new Promise((r) => requestAnimationFrame(r));
    this.render();
    await new Promise((r) => requestAnimationFrame(r));
  }

  // Endless mode can add a Professor mid-match: build its mesh the first time it shows up.
  ensureEntityMesh(entityId, x = 0, z = 0) {
    if (this.entityMeshes[entityId]) return this.entityMeshes[entityId];
    if (!this.gameGroup) return null;
    const useEntLights = !this.isSoftwareGl && this.qualityLevel !== 'low' && this.qualityLevel !== 'potato';
    const mesh = buildCalvanicoEntity(entityId, this.TEX, useEntLights);
    mesh.position.set(x, 0, z);
    this.gameGroup.add(mesh);
    this.entityMeshes[entityId] = mesh;
    return mesh;
  }

  ensureRemotePlayer(p) {
    const existing = this.remoteMeshes[p.code];
    const sqHex = getSquadColorHex(p);
    if (existing) {
      // Rebuild once if full skin/custom arrived after initial spawn
      if (p.skin && existing.userData.skinId !== p.skin) {
        this.gameGroup.remove(existing);
        delete this.remoteMeshes[p.code];
      } else {
        return existing;
      }
    }
    const g = buildBlenderGuard(this.TEX, p.name, false, false, p.skin || 'guard', true, p.custom || null, sqHex);

    // Crisp glowing flashlight lens bulb on teammate's hand (NO bulky cone mesh blocking view!)
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff8dc })
    );
    bulb.position.set(0.32, 1.36, 0.42);
    g.add(bulb);

    g.position.set(p.x, 0, p.z);
    g.visible = true;
    g.userData.skinId = p.skin || 'guard';
    g.userData.squadColor = sqHex;
    g.userData.cone = bulb;
    g.userData.spotLight = null;
    g.userData.spotTarget = null;
    g.userData.flashOn = !!p.flashOn;
    g.userData.targetX = p.x;
    g.userData.targetZ = p.z;
    g.userData.vx = 0;
    g.userData.vz = 0;
    g.userData.lastNetTime = performance.now();
    g.userData.targetYaw = p.yaw || 0;
    g.userData.targetPitch = p.pitch || 0;
    g.userData.crouching = !!p.crouching;
    g.userData.downed = !!p.downed;
    this.gameGroup.add(g);
    this.remoteMeshes[p.code] = g;
    return g;
  }

  updateTeammateFlashlightPool() {
    if (!this.teammateSpotPool || !this.teammateSpotPool.length) return;
    const cx = this.camera.position.x;
    const cz = this.camera.position.z;
    const candidates = [];
    for (const g of Object.values(this.remoteMeshes)) {
      const isFlashOn = !!(g.userData.flashOn || (g.userData.cone && g.userData.cone.visible));
      if (!g.visible || !isFlashOn) continue;
      const d2 = (g.position.x - cx) ** 2 + (g.position.z - cz) ** 2;
      if (d2 < 42 * 42) candidates.push({ g, d2 });
    }
    candidates.sort((a, b) => a.d2 - b.d2);
    for (let i = 0; i < this.teammateSpotPool.length; i++) {
      const slot = this.teammateSpotPool[i];
      const pick = candidates[i];
      if (!pick) {
        slot.light.intensity = 0;
        continue;
      }
      const g = pick.g;
      const yaw = g.rotation.y || 0;
      const pitch = g.userData.targetPitch || 0;
      const yOff = g.userData.crouching ? 0.96 : 1.48;
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      slot.light.position.set(g.position.x + fx * 0.38, yOff, g.position.z + fz * 0.38);
      slot.target.position.set(
        g.position.x + fx * 10.5,
        Math.max(0.15, yOff + Math.sin(pitch) * 8.0),
        g.position.z + fz * 10.5
      );
      slot.light.intensity = 68;
    }
  }

  removeStaleRemotePlayers(activeCodesSet) {
    for (const code of Object.keys(this.remoteMeshes)) {
      if (!activeCodesSet.has(code)) {
        this.gameGroup.remove(this.remoteMeshes[code]);
        delete this.remoteMeshes[code];
      }
    }
  }

  setMobileMode(isMobile) {
    const next = !!isMobile;
    if (this.isMobileDevice === next) return;
    this.isMobileDevice = next;
    this.setQuality(this.qualityLevel || 'medium');
  }

  setQuality(level) {
    const valid = ['potato', 'low', 'medium', 'high'].includes(level) ? level : 'medium';
    this.qualityLevel = valid;
    const isMob =
      typeof this.isMobileDevice === 'boolean'
        ? this.isMobileDevice
        : typeof document !== 'undefined' && document.body?.classList?.contains('is-mobile');
    const isPotato = valid === 'potato';
    if (typeof document !== 'undefined') {
      for (const q of ['potato', 'low', 'medium', 'high']) document.body.classList.toggle(`perf-${q}`, q === valid);
    }
    const LB = this.lightBudget;
    [LB.points, LB.spots] = { potato: [4, 1], low: [5, 2], medium: isMob ? [6, 2] : [8, 3], high: isMob ? [7, 3] : [12, 5] }[valid] || [8, 3];
    LB.scanAt = -1e9;
    // without the reflection map the lobby would be too dark
    if (this.lobbyHemi) this.lobbyHemi.intensity = isPotato || valid === 'low' ? 3.4 : 0.85;
    setCheapShading(isPotato || valid === 'low' || (isMob && valid === 'medium'), this.scene);
    const isLow = valid === 'low' || this.isSoftwareGl;

    // Preserve original IBL envMap so toggling back to medium/high restores it cleanly
    if (this._savedEnvMap === undefined && this.scene.environment) {
      this._savedEnvMap = this.scene.environment;
    }

    if (isPotato) {
      // "PC Scrauso" — keeps image sharp while cutting expensive GPU work:
      // disables IBL cubemap lookups, shadow maps, post-processing, dust, and tightens frustum culling!
      this._setBaseRatio(isMob ? 0.78 : 0.85);
      this.renderer.shadowMap.enabled = false;
      this.useComposer = false;
      this.scene.environment = null;
      this.camera.far = this.gameGroup?.visible ? (isMob ? 58 : 68) : isMob ? 220 : 260;
      this.camera.updateProjectionMatrix();
      if (this.corridorDust) this.corridorDust.visible = false;
      if (this.lobbyDust) this.lobbyDust.visible = false;
      if (this.flashlight) this.flashlight.castShadow = false;
    } else if (isLow) {
      // "Prestazioni" — crisp native-ish DPR, zero shadows/post-FX/IBL overhead, tighter frustum culling
      this._setBaseRatio(isMob ? 0.88 : 0.95);
      this.renderer.shadowMap.enabled = false;
      this.useComposer = false;
      this.scene.environment = null;
      this.camera.far = this.gameGroup?.visible ? (isMob ? 78 : 92) : isMob ? 270 : 320;
      this.camera.updateProjectionMatrix();
      if (this.corridorDust) this.corridorDust.visible = false;
      if (this.lobbyDust) this.lobbyDust.visible = false;
      if (this.flashlight) this.flashlight.castShadow = false;
    } else if (valid === 'medium') {
      // Balanced crisp pixel ratio with IBL enabled, without expensive shadow/bloom passes
      this._setBaseRatio(isMob ? 1.0 : 1.0);
      this.renderer.shadowMap.enabled = false;
      this.useComposer = false;
      if (this._savedEnvMap) this.scene.environment = this._savedEnvMap;
      this.camera.far = isMob ? 360 : 480;
      this.camera.updateProjectionMatrix();
      if (this.corridorDust) this.corridorDust.visible = !isMob;
      if (this.lobbyDust) this.lobbyDust.visible = !isMob;
      if (this.flashlight) this.flashlight.castShadow = false;
    } else {
      // High quality — capped at 1.12 DPR on phones (1.25 desktop) and skips multi-pass bloom on mobile GPUs
      this._setBaseRatio(isMob ? 1.12 : 1.25);
      this.renderer.shadowMap.enabled = !isMob;
      this.useComposer = !!this.composer && !isMob;
      if (this._savedEnvMap) this.scene.environment = this._savedEnvMap;
      if (this.bloomPass) this.bloomPass.enabled = !isMob;
      this.camera.far = isMob ? 460 : 620;
      this.camera.updateProjectionMatrix();
      if (this.corridorDust) this.corridorDust.visible = !isMob;
      if (this.lobbyDust) this.lobbyDust.visible = true;
      if (this.flashlight) {
        this.flashlight.castShadow = !this.isSoftwareGl && !isMob;
        this.flashlight.shadow.mapSize.set(512, 512);
      }
    }
    // Disable lobby shadow casters on potato/low/medium/mobile so lobby stays 60fps
    if (this.lobbyGroup) {
      const castLobbyShadows = valid === 'high' && !this.isSoftwareGl && !isMob;
      this.lobbyGroup.traverse((ch) => {
        if (ch.isLight && ch.shadow && (ch.isSpotLight || ch.isDirectionalLight)) {
          ch.castShadow = castLobbyShadows;
        }
      });
    }
    this.onResize();
  }

  // =========================================================
  // WEAPON VIEWMODELS & HELD THROWABLE PROP
  // =========================================================
  setHeldProp(propType) {
    if (this.heldPropType === propType) return;
    this.heldPropType = propType || null;
    while (this.heldPropGroup.children.length > 0) {
      this.heldPropGroup.remove(this.heldPropGroup.children[0]);
    }
    if (!propType) {
      this.heldPropGroup.visible = false;
      return;
    }
    const m = createThrowablePropMesh(propType, this.TEX);
    if (m.userData.ring) m.userData.ring.visible = false;
    const sc = propType === 'chair' ? 0.56 : propType === 'monitor' ? 0.65 : 0.78;
    m.scale.setScalar(sc);
    m.position.set(0, -0.14, 0);
    m.rotation.set(0.22, 0.35, 0);
    this.heldPropGroup.add(m);
    this.heldPropGroup.visible = true;
  }

  setActiveWeapon(weaponId) {
    if (this.activeWeaponId !== weaponId) this.inspectTimer = 0;
    this.activeWeaponId = weaponId;
    for (const [id, vm] of Object.entries(this.weaponVMs)) {
      vm.group.visible = !this.heldPropType && id === weaponId;
    }
  }

  triggerWeaponRecoil(weaponId) {
    this.inspectTimer = 0;
    if (['flashlight', 'crowbar', 'bat', 'dagger', 'knuckles'].includes(weaponId)) {
      this.meleeSwing = 1.0;
    } else if (weaponId === 'shotgun' || weaponId === 'double_barrel' || weaponId === 'auto_shotgun') {
      this.weaponRecoil = weaponId === 'double_barrel' ? 1.65 : weaponId === 'auto_shotgun' ? 0.85 : 1.25;
      if (weaponId === 'shotgun') this.shotgunPump = 1.0;
      this.weaponFlashLight.color.setHex(0xff9f1c);
      this.weaponFlashLight.intensity = weaponId === 'double_barrel' ? 56 : 40;
      this.weaponFlashTimer = 0.095;
      const vm = this.weaponVMs[weaponId];
      if (vm && vm.flashMat) {
        vm.flashMat.opacity = 1.0;
        vm.muzzleFlash.scale.setScalar(weaponId === 'double_barrel' ? 1.7 : 1.35);
        vm.muzzleFlash.rotation.z = Math.random() * Math.PI;
      }
    } else if (weaponId === 'rpg') {
      this.weaponRecoil = 1.8;
      this.weaponFlashLight.color.setHex(0xff5500);
      this.weaponFlashLight.intensity = 62;
      this.weaponFlashTimer = 0.14;
    } else if (weaponId === 'smg') {
      this.weaponRecoil = 0.42;
      this.weaponFlashLight.color.setHex(0xffd166);
      this.weaponFlashLight.intensity = 22;
      this.weaponFlashTimer = 0.055;
      const vm = this.weaponVMs.smg;
      if (vm && vm.flashMat) {
        vm.flashMat.opacity = 0.95;
        vm.muzzleFlash.rotation.z = Math.random() * Math.PI;
      }
    } else if (weaponId === 'pistol') {
      this.weaponRecoil = 0.58;
      this.weaponFlashLight.color.setHex(0xffe29a);
      this.weaponFlashLight.intensity = 26;
      this.weaponFlashTimer = 0.07;
      const vm = this.weaponVMs.pistol;
      if (vm && vm.flashMat) {
        vm.flashMat.opacity = 1.0;
        vm.muzzleFlash.scale.setScalar(0.9 + Math.random() * 0.2);
        vm.muzzleFlash.rotation.z = Math.random() * Math.PI;
      }
    } else if (weaponId === 'bow') {
      this.weaponRecoil = 0.65;
    } else if (weaponId === 'taser' || weaponId === 'emp') {
      this.weaponRecoil = 0.62;
      this.weaponFlashLight.color.setHex(0x38bdf8);
      this.weaponFlashLight.intensity = 28;
      this.weaponFlashTimer = 0.12;
    } else if (weaponId === 'flashbang' || weaponId === 'decoy') {
      this.throwAnim = 1.0;
    } else {
      this.weaponRecoil = 0.48;
    }
  }

  updateWeaponViewmodels(
    now,
    dt,
    {
      weaponId,
      flashOn,
      battery,
      hasAmmo,
      reloadPct = 0,
      chargePct = 0,
      bobX = 0,
      bobY = 0,
      swayX = 0,
      swayY = 0,
      visible = true,
    }
  ) {
    this.weaponRecoil = Math.max(0, this.weaponRecoil - dt * 4.8);
    this.meleeSwing = Math.max(0, this.meleeSwing - dt * 4.5);
    this.shotgunPump = Math.max(0, this.shotgunPump - dt * 1.48);
    this.throwAnim = Math.max(0, this.throwAnim - dt * 3.8);

    if (this.weaponFlashTimer > 0) {
      this.weaponFlashTimer = Math.max(0, this.weaponFlashTimer - dt);
      if (this.weaponFlashTimer <= 0) {
        this.weaponFlashLight.intensity = 0;
        for (const id of ['shotgun', 'double_barrel', 'auto_shotgun', 'smg', 'pistol']) {
          const vm = this.weaponVMs[id];
          if (vm && vm.flashMat) vm.flashMat.opacity = 0;
        }
      }
    }

    const carrying = !!this.heldPropType && visible;
    this.heldPropGroup.visible = carrying;
    if (carrying) {
      this.heldPropGroup.position.set(0.0 + bobX * 1.1 + swayX, -0.32 + bobY * 1.1 + swayY, -0.78);
      this.heldPropGroup.rotation.y = Math.sin(now * 0.002) * 0.06;
    }

    for (const [id, vm] of Object.entries(this.weaponVMs)) {
      vm.group.visible = visible && !carrying && id === weaponId;
    }
    if (!visible || carrying) return;

    const vm = this.weaponVMs[weaponId];
    if (!vm) return;

    const rKickZ = this.weaponRecoil * 0.11;
    const rKickPitch = this.weaponRecoil * 0.24;

    if (weaponId === 'flashlight') {
      vm.setState(flashOn, battery);
      const sw = Math.sin(this.meleeSwing * Math.PI);
      vm.group.position.set(0.28 + bobX + swayX - sw * 0.22, -0.24 + bobY + swayY + sw * 0.08, -0.45 - sw * 0.18);
      vm.group.rotation.set(0.06 + swayY * 1.4 - sw * 0.55, -0.08 - swayX * 1.4 + sw * 0.65, sw * 0.55);
    } else if (weaponId === 'crowbar' || weaponId === 'bat' || weaponId === 'dagger' || weaponId === 'knuckles') {
      const sw = Math.sin(this.meleeSwing * Math.PI);
      const jab = weaponId === 'knuckles' || weaponId === 'dagger';
      vm.group.position.set(
        0.29 + bobX + swayX - sw * (jab ? 0.16 : 0.36),
        -0.25 + bobY + swayY + sw * 0.12,
        -0.43 - sw * (jab ? 0.32 : 0.22)
      );
      vm.group.rotation.set(
        -0.34 + swayY * 1.3 - sw * (jab ? 0.45 : 1.05),
        -0.18 - swayX * 1.3 + sw * (jab ? 0.35 : 0.92),
        0.16 + sw * (jab ? 0.2 : 0.78)
      );
    } else if (weaponId === 'taser') {
      vm.update(now, hasAmmo);
      vm.group.position.set(0.27 + bobX + swayX, -0.23 + bobY + swayY, -0.46 + rKickZ);
      vm.group.rotation.set(0.04 + swayY * 1.2 + rKickPitch, -0.06 - swayX * 1.2, 0);
    } else if (weaponId === 'shotgun') {
      vm.group.position.set(0.24 + bobX + swayX, -0.24 + bobY + swayY, -0.44 + rKickZ * 1.35);
      vm.group.rotation.set(0.03 + swayY * 1.1 + rKickPitch * 1.25, -0.05 - swayX * 1.1, 0);
      const pumpWave =
        this.shotgunPump > 0.2 && this.shotgunPump < 0.72
          ? Math.sin(((this.shotgunPump - 0.2) / 0.52) * Math.PI)
          : 0;
      vm.pump.position.z = -0.26 + pumpWave * 0.11;
    } else if (weaponId === 'double_barrel' || weaponId === 'auto_shotgun' || weaponId === 'rpg') {
      vm.group.position.set(0.24 + bobX + swayX, -0.23 + bobY + swayY, -0.43 + rKickZ * 1.45);
      vm.group.rotation.set(0.03 + swayY * 1.1 + rKickPitch * 1.3, -0.05 - swayX * 1.1, 0);
      if (weaponId === 'rpg' && vm.warhead) vm.warhead.visible = !!hasAmmo;
    } else if (weaponId === 'smg') {
      vm.group.position.set(0.24 + bobX + swayX, -0.22 + bobY + swayY, -0.44 + rKickZ * 0.85);
      vm.group.rotation.set(
        0.03 + swayY * 1.15 + rKickPitch * 0.72,
        -0.05 - swayX * 1.15,
        (Math.random() - 0.5) * this.weaponRecoil * 0.05
      );
    } else if (weaponId === 'pistol') {
      vm.group.position.set(0.255 + bobX + swayX, -0.21 + bobY + swayY, -0.42 + rKickZ * 0.9);
      vm.group.rotation.set(0.03 + swayY * 1.1 + rKickPitch * 1.1, -0.05 - swayX * 1.1, 0);
    } else if (weaponId === 'bow') {
      vm.group.position.set(0.26 + bobX + swayX, -0.18 + bobY + swayY, -0.48 + rKickZ);
      vm.group.rotation.set(0.02 + swayY + rKickPitch * 0.5, -0.08 - swayX, -0.18);
      if (vm.arrow) vm.arrow.visible = !!hasAmmo;
    } else if (weaponId === 'flashbang' || weaponId === 'decoy') {
      const throwArc = Math.sin(this.throwAnim * Math.PI);
      vm.group.position.set(0.28 + bobX + swayX - throwArc * 0.12, -0.24 + bobY + swayY + throwArc * 0.14, -0.45 - throwArc * 0.24);
      vm.group.rotation.set(0.24 - throwArc * 0.85, -0.2, 0.16);
      if (vm.bandMat) vm.bandMat.emissiveIntensity = hasAmmo ? 0.65 + Math.sin(now * 0.009) * 0.35 : 0.05;
    } else if (weaponId === 'emp') {
      vm.group.position.set(0.28 + bobX + swayX, -0.24 + bobY + swayY, -0.46 + rKickZ);
      if (vm.r1) vm.r1.rotation.z = now * 0.004;
      if (vm.r2) vm.r2.rotation.x = now * 0.005;
    } else if (weaponId === 'trap') {
      vm.group.position.set(0.28 + bobX + swayX, -0.26 + bobY + swayY, -0.48 + rKickZ);
      vm.led.material.color.setHex(Math.floor(now / 260) % 2 === 0 ? 0xef4444 : 0xfacc15);
    } else {
      // Consumable items (energy_drink, adrenaline, medkit_bag, battery_pack, ammo_pouch)
      vm.group.position.set(0.28 + bobX + swayX, -0.24 + bobY + swayY + rKickZ * 0.6, -0.45 + rKickZ);
      vm.group.rotation.set(0.15 + rKickPitch, -0.2, 0.1);
    }

    // Reload choreography: weapon dips down & tilts while the magazine/cylinder is swapped
    if (reloadPct > 0 && reloadPct < 1) {
      const dip = Math.sin(Math.min(1, reloadPct) * Math.PI);
      vm.group.position.y -= dip * 0.17;
      vm.group.position.z += dip * 0.06;
      vm.group.rotation.x += dip * 0.52;
      vm.group.rotation.z += dip * 0.14;
    }

    // Charged heavy melee wind-up: weapon pulls back & glows hotter the longer it's held
    if (chargePct > 0) {
      const cp = Math.min(1, chargePct);
      vm.group.position.z += cp * 0.1;
      vm.group.position.y -= cp * 0.05;
      vm.group.rotation.x -= cp * 0.24;
      vm.group.rotation.z += Math.sin(now * 0.03) * cp * 0.03;
    }

    // Smooth First-Person Weapon Inspect Choreography ([I] key) to admire weapon & custom livery!
    if (this.inspectTimer > 0) {
      this.inspectTimer = Math.max(0, this.inspectTimer - dt);
      const p = 1 - this.inspectTimer / 2.55;
      const env = Math.sin(p * Math.PI);
      const twist = Math.sin(p * Math.PI * 2);
      vm.group.position.x -= env * 0.14;
      vm.group.position.y += env * 0.085;
      vm.group.position.z += env * 0.07;
      vm.group.rotation.y += env * 0.78 + twist * 0.28;
      vm.group.rotation.z += env * 0.42 - twist * 0.18;
      vm.group.rotation.x += env * 0.16;
    }

    // Animate UV-scrolling & pulsing PBR liveries
    updateAnimatedLiveryMaterials(dt, now);
  }

  // =========================================================
  // THROWABLE PROPS, SHATTER DEBRIS, EXPLOSIONS & BLOOD VFX
  // =========================================================
  syncThrowableProps(propsMap) {
    const activeIds = new Set(Object.keys(propsMap || {}));
    for (const id of Object.keys(this.propMeshes)) {
      if (!activeIds.has(id)) {
        this.gameGroup.remove(this.propMeshes[id]);
        delete this.propMeshes[id];
      }
    }
    for (const [id, pr] of Object.entries(propsMap || {})) {
      let mesh = this.propMeshes[id];
      if (!mesh) {
        mesh = this.instantiatePropMesh(pr.type);
        this.gameGroup.add(mesh);
        this.propMeshes[id] = mesh;
      }
      mesh.visible = !pr.broken && !pr.heldBy;
      mesh.position.set(pr.x, pr.y || 0, pr.z);
      mesh.rotation.y = pr.ry || 0;
      if (mesh.userData && mesh.userData.ring) {
        mesh.userData.ring.visible = pr.surface !== 'wall_slot';
        mesh.userData.ring.material.opacity = (pr.y || 0) > 0.05 ? 0.28 : 0.42;
      }
    }
  }

  // Throwable props: each type is built once, its meshes merged per material, then cloned
  // (clones share geometry + materials; only the pickup ring gets its own material).
  instantiatePropMesh(propType) {
    if (!this._propTemplates) this._propTemplates = new Map();
    let tpl = this._propTemplates.get(propType);
    if (!tpl) {
      tpl = createThrowablePropMesh(propType, this.TEX);
      if (tpl.userData.ring) tpl.userData.ring.userData.noBatch = true;
      try {
        bakeStaticBatches(tpl, 1e6);
      } catch {}
      this._propTemplates.set(propType, tpl);
    }
    const m = tpl.clone();
    const ringSrc = tpl.userData.ring;
    m.userData = { ...tpl.userData };
    if (ringSrc) {
      const r = m.children[tpl.children.indexOf(ringSrc)];
      if (r) {
        r.material = ringSrc.material.clone();
        m.userData.ring = r;
      }
    }
    return m;
  }

  spawnFlyingProp(propType, x, y, z, vx, vy, vz, maxLife = 1.6, id = null) {
    const m = this.instantiatePropMesh(propType);
    if (m.userData.ring) m.userData.ring.visible = false;
    m.position.set(x, y, z);
    this.gameGroup.add(m);
    const entry = {
      id,
      mesh: m,
      vx,
      vy,
      vz,
      rx: (Math.random() - 0.5) * 14,
      ry: (Math.random() - 0.5) * 14,
      life: maxLife,
    };
    this.flyingPropMeshes.push(entry);
    return entry;
  }

  removeFlyingProp(id, x = null, z = null) {
    if (!this.flyingPropMeshes.length) return;
    let idx = -1;
    if (id) {
      idx = this.flyingPropMeshes.findIndex((fp) => fp.id === id);
    }
    if (idx === -1 && x != null && z != null) {
      let bestD = 3.2;
      this.flyingPropMeshes.forEach((fp, i) => {
        const d = Math.hypot(fp.mesh.position.x - x, fp.mesh.position.z - z);
        if (d < bestD) {
          bestD = d;
          idx = i;
        }
      });
    }
    if (idx !== -1) {
      const removed = this.flyingPropMeshes.splice(idx, 1)[0];
      this.gameGroup.remove(removed.mesh);
    }
  }

  spawnPropShatter(x, y, z, color = 0x3b82f6, count = 16, explosive = false, id = null) {
    this.removeFlyingProp(id, x, z);
    if (!this._shardMatCache) this._shardMatCache = new Map();
    let mat = this._shardMatCache.get(color);
    if (!mat) {
      mat = new THREE.MeshLambertMaterial({ color });
      this._shardMatCache.set(color, mat);
    }
    const isLowPerf = this.qualityLevel === 'potato' || this.qualityLevel === 'low';
    const maxP = this.qualityLevel === 'potato' ? 16 : this.qualityLevel === 'low' ? 28 : this.qualityLevel === 'medium' ? 54 : 88;
    const spawnCount = this.qualityLevel === 'potato' ? Math.min(4, count) : isLowPerf ? Math.min(7, count) : this.qualityLevel === 'medium' ? Math.min(11, count) : Math.min(16, count);
    for (let i = 0; i < spawnCount; i++) {
      const m = new THREE.Mesh(this._shardGeo, mat);
      m.position.set(x, Math.max(0.25, y), z);
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * 6.0;
      m.scale.set(0.6 + Math.random() * 1.0, 0.5 + Math.random() * 0.8, 0.6 + Math.random() * 0.9);
      this.gameGroup.add(m);
      this.impactParticles.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 1.8 + Math.random() * 4.2,
        vz: Math.sin(ang) * spd,
        life: 0.72 + Math.random() * 0.45,
        spin: true,
      });
    }
    if (explosive) {
      this.spawnExplosionEffect(x, z, 0xff5500, 6.0);
    }
    while (this.impactParticles.length > maxP) {
      const old = this.impactParticles.shift();
      this.gameGroup.remove(old.mesh);
    }
  }

  spawnExplosionEffect(x, z, color = 0xff6b00, radius = 7.5) {
    const g = createExplosionMesh(x, z, color);
    this.gameGroup.add(g);
    this.explosionMeshes.push({ group: g, born: performance.now(), radius });
    if (this.fxLight) {
      this.fxLight.color.setHex(color);
      this.fxLight.position.set(x, 1.5, z);
      this.fxLight.intensity = 62;
      this.fxLightUntil = performance.now() + 580;
    }
    this.spawnImpactBurst(x, 0.85, z, color, (this.qualityLevel === 'potato' || this.qualityLevel === 'low') ? 6 : 16);
  }

  spawnBloodDecal(x, y, z, orientation = 'floor', scale = 1.0, isOil = false) {
    let mesh;
    if (orientation === 'floor') {
      mesh = new THREE.Mesh(this._bloodFloorGeo, isOil ? this._oilFloorMat : this._bloodFloorMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = Math.random() * Math.PI * 2;
      mesh.position.set(x, 0.022 + (this.bloodDecals.length % 7) * 0.0005, z);
    } else {
      mesh = new THREE.Mesh(this._bloodWallGeo, this._bloodWallMat);
      mesh.position.set(x, y, z);
      if (orientation === 'wall_nz') mesh.rotation.y = Math.PI;
      else if (orientation === 'wall_x') mesh.rotation.y = Math.PI / 2;
      else if (orientation === 'wall_nx') mesh.rotation.y = -Math.PI / 2;
    }
    mesh.scale.set(scale, scale, 1);
    this.gameGroup.add(mesh);
    this.bloodDecals.push(mesh);
    const maxDecals = this.qualityLevel === 'potato' ? 10 : this.qualityLevel === 'low' ? 16 : this.qualityLevel === 'medium' ? 30 : 48;
    while (this.bloodDecals.length > maxDecals) {
      const old = this.bloodDecals.shift();
      this.gameGroup.remove(old);
    }
  }

  spawnImpactBurst(x, y, z, color = 0xb91c1c, count = 12) {
    if (!this._dropMatCache) this._dropMatCache = new Map();
    let mat = this._dropMatCache.get(color);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color });
      this._dropMatCache.set(color, mat);
    }
    const spawnCount = this.qualityLevel === 'potato' ? Math.min(4, count) : this.qualityLevel === 'low' ? Math.min(6, count) : Math.min(12, count);
    for (let i = 0; i < spawnCount; i++) {
      const m = new THREE.Mesh(this._dropGeo, mat);
      m.position.set(x, y, z);
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.4 + Math.random() * 4.2;
      this.gameGroup.add(m);
      this.impactParticles.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 1.2 + Math.random() * 3.2,
        vz: Math.sin(ang) * spd,
        life: 0.55 + Math.random() * 0.45,
      });
    }
    while (this.impactParticles.length > 130) {
      const old = this.impactParticles.shift();
      this.gameGroup.remove(old.mesh);
    }
  }

  spawnTracer(x1, y1, z1, x2, y2, z2, color = 0xffd166, isLightning = false) {
    const pts = [];
    const segs = isLightning ? 7 : 2;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const jitter = isLightning && i > 0 && i < segs ? 0.16 : 0;
      pts.push(
        new THREE.Vector3(
          x1 + (x2 - x1) * t + (Math.random() - 0.5) * jitter,
          y1 + (y2 - y1) * t + (Math.random() - 0.5) * jitter,
          z1 + (z2 - z1) * t + (Math.random() - 0.5) * jitter
        )
      );
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95 });
    const line = new THREE.Line(geo, mat);
    this.gameGroup.add(line);
    this.tracers.push({ line, geo, mat, life: isLightning ? 0.25 : 0.15 });
  }

  syncShockTraps(trapsMap) {
    const activeIds = new Set(Object.keys(trapsMap || {}));
    for (const id of Object.keys(this.trapMeshes)) {
      if (!activeIds.has(id)) {
        this.gameGroup.remove(this.trapMeshes[id]);
        delete this.trapMeshes[id];
      }
    }
    for (const [id, trap] of Object.entries(trapsMap || {})) {
      let mesh = this.trapMeshes[id];
      if (!mesh) {
        mesh = createShockTrapMesh(trap.x, trap.z);
        this.gameGroup.add(mesh);
        this.trapMeshes[id] = mesh;
      }
      mesh.position.set(trap.x, 0, trap.z);
      if (mesh.userData.shockDome) {
        mesh.userData.shockDome.visible = !!trap.triggered;
        mesh.userData.ringMat.color.setHex(trap.triggered ? 0x38bdf8 : 0xfacc15);
      }
    }
  }

  spawnDecoyEffect(x, z) {
    const g = createThrownDecoyMesh(x, z);
    this.gameGroup.add(g);
    this.decoyMeshes.push({ group: g, born: performance.now() });
  }

  spawnFlashbangExplosion(x, z) {
    const g = createFlashbangBlastMesh(x, z);
    this.gameGroup.add(g);
    this.flashbangMeshes.push({ group: g, born: performance.now() });
    if (this.fxLight) {
      this.fxLight.color.setHex(0xe0f2fe);
      this.fxLight.position.set(x, 1.5, z);
      this.fxLight.intensity = 58;
      this.fxLightUntil = performance.now() + 450;
    }
    this.spawnImpactBurst(x, 0.85, z, 0xe0f2fe, this.qualityLevel === 'low' ? 8 : 18);
  }

  spawnPingBeacon(x, z, labelText = 'PING') {
    const g = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 3.4, 12),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
      })
    );
    beam.position.y = 1.7;
    g.add(beam);
    g.position.set(x, 0, z);
    this.gameGroup.add(g);
    this.pingBeacons.push({ group: g, born: performance.now(), labelText });
  }

  startJumpscare(entityId) {
    for (const id of ENTITY_ORDER) {
      if (this.jumpscareRigs[id]) {
        const show = id === entityId;
        this.jumpscareRigs[id].visible = show;
        if (show && this.jumpscareRigs[id].userData.setCombatState) {
          this.jumpscareRigs[id].userData.setCombatState({ mode: 'CHASE', hitFlash: 0.55 });
        }
      }
    }
    this.activeJumpscareId = entityId;
    this.flashlight.intensity = 0;
    if (this.flashVolCone) this.flashVolCone.visible = false;
    this.heldPropGroup.visible = false;
    Object.values(this.weaponVMs).forEach((vm) => {
      vm.group.visible = false;
    });
  }

  stopJumpscare() {
    for (const id of ENTITY_ORDER) {
      if (this.jumpscareRigs[id]) this.jumpscareRigs[id].visible = false;
    }
    this.activeJumpscareId = null;
    this.jumpscareLight.intensity = 0;
    if (this.jumpscareRimLight) this.jumpscareRimLight.intensity = 0;
    if (this.camera.fov !== 72) {
      this.camera.fov = 72;
      this.camera.updateProjectionMatrix();
    }
  }

  updateCorridorLightPool(now, force = false) {
    if (!force && now - this.lastLightPoolUpdate < 160) return;
    this.lastLightPoolUpdate = now;
    if (this.corridorLightPool.length === 0 || this.corridorLightSpots.length === 0) return;

    const cx = this.camera.position.x;
    const cz = this.camera.position.z;
    for (let i = 0; i < this.corridorLightSpots.length; i++) {
      const sp = this.corridorLightSpots[i];
      const dx = sp.x - cx;
      const dz = sp.z - cz;
      sp._d2 = dx * dx + dz * dz;
    }
    this.corridorLightSpots.sort((a, b) => a._d2 - b._d2);

    for (let i = 0; i < this.corridorLightPool.length; i++) {
      const slot = this.corridorLightPool[i];
      const pick = this.corridorLightSpots[i];
      if (!pick) {
        slot.light.intensity = 0;
        slot.spot = null;
        continue;
      }
      slot.spot = pick;
      slot.light.position.set(pick.x, pick.y, pick.z);
    }
  }

  updateAnimatedEffects(
    now,
    dt,
    { danger = 0, sanity = 0, jumpscare = 0, blood = 0, doors = {}, fuses = {}, allFusesFixed = false }
  ) {
    const smooth = 1 - Math.exp(-15 * dt);
    const fuseArr = Object.values(fuses || {});
    const fixedCount = fuseArr.filter((f) => f.fixed).length;
    const powerRatio = fuseArr.length > 0 ? fixedCount / fuseArr.length : 0;

    if (this.powerSurgeTimer > 0) {
      this.powerSurgeTimer = Math.max(0, this.powerSurgeTimer - dt);
    }
    const surgeFlicker = this.powerSurgeTimer > 0 ? (Math.sin(now * 0.09) > 0.15 ? 0.28 : 1.0) : 1.0;

    // Pitch-dark atmosphere BEFORE generators are repaired -> smoothly brightens as fuses come online!
    if (this.ambientHemi) {
      // Without IBL (low/potato) the scene loses its soft fill: compensate with the hemisphere light
      const envOff = !this.scene.environment;
      const targetHemi = (0.1 + powerRatio * 0.36 + (envOff ? 0.07 + powerRatio * 0.22 : 0)) * surgeFlicker;
      this.ambientHemi.intensity += (targetHemi - this.ambientHemi.intensity) * Math.min(1, dt * 2.5);
    }
    const targetEnv = (0.07 + powerRatio * 0.23) * surgeFlicker;
    this.scene.environmentIntensity += (targetEnv - (this.scene.environmentIntensity || 0.08)) * Math.min(1, dt * 2.5);
    if (this.scene.fog && typeof this.scene.fog.density === 'number') {
      const targetFog = 0.068 - powerRatio * 0.032;
      this.scene.fog.density += (targetFog - this.scene.fog.density) * Math.min(1, dt * 2.2);
    }

    // Throttle corridor fixture flicker updates on potato/low (every 3rd/2nd frame) to cut CPU overhead
    this._visFrame = (this._visFrame || 0) + 1;
    const skipFixtureFrame =
      (this.qualityLevel === 'potato' && this._visFrame % 3 !== 0) ||
      (this.qualityLevel === 'low' && this._visFrame % 2 !== 0);

    // Update fixture visuals + physical vibration/flicker whenever their sector's Fuse is repaired!
    if (!skipFixtureFrame) for (const spot of this.corridorLightSpots) {
      const sectorFuse = spot.sectorIdx >= 0 ? fuseArr[spot.sectorIdx] : null;
      const isPowered = spot.alwaysOn || (sectorFuse && sectorFuse.fixed) || allFusesFixed;

      if (isPowered && !spot.poweredAt) {
        spot.poweredAt = now;
      }

      if (spot.fixture && spot.fixtureMat && spot.haloMat) {
        if (isPowered) {
          const ageSec = (now - spot.poweredAt) / 1000;
          const bootSurge = ageSec < 2.2 ? Math.sin(now * 0.085 + spot.seed) > -0.25 : true;
          const vibBuzz = Math.sin(now * 0.062 + spot.seed) * Math.sin(now * 0.023 + spot.seed * 1.7);
          const onNow = bootSurge && vibBuzz > -0.68 && surgeFlicker > 0.5;
          spot.fixtureMat.color.setHex(onNow ? 0xe0f2fe : 0x334155);
          spot.haloMat.color.setHex(0x93c5fd);
          spot.haloMat.opacity = onNow ? 0.36 + vibBuzz * 0.08 : 0.05;
          const jitter = (ageSec < 2.5 ? 0.026 : 0.008) * Math.sin(now * 0.14 + spot.seed);
          spot.fixture.position.x = spot.baseX + jitter;
          spot.fixture.position.z = spot.baseZ - jitter * 0.6;
        } else {
          spot.fixtureMat.color.setHex(0x280a0e);
          spot.haloMat.color.setHex(0x7f1d1d);
          spot.haloMat.opacity = 0.06 + Math.sin(now * 0.004 + spot.seed) * 0.02;
          spot.fixture.position.x = spot.baseX;
          spot.fixture.position.z = spot.baseZ;
        }
      }
      spot._powered = isPowered;
    }

    this.updateCorridorLightPool(now, false);
    this.updateTeammateFlashlightPool();
    for (const slot of this.corridorLightPool) {
      if (!slot.spot) continue;
      if (slot.spot._powered) {
        const ageSec = (now - (slot.spot.poweredAt || 0)) / 1000;
        const n = Math.sin(now * 0.055 + slot.spot.seed) * Math.sin(now * 0.019 + slot.spot.seed * 2);
        slot.light.color.setHex(slot.spot.alwaysOn ? 0x93c5fd : 0xe0f2fe);
        const baseInt = slot.spot.alwaysOn ? 11 : 26;
        slot.light.intensity =
          (ageSec < 2.2
            ? n > -0.2
              ? baseInt * 1.15
              : 3
            : n > 0.72
              ? baseInt * 0.35
              : baseInt + n * 3.5) * surgeFlicker;
      } else {
        // Unpowered sectors remain genuinely dark with just a faint emergency red ember
        slot.light.color.setHex(0x7f1d1d);
        slot.light.intensity = 0.85 + Math.sin(now * 0.005 + slot.spot.seed) * 0.3;
      }
    }

    // Animate Ceiling Vent Ambush Grates (rattle telegraph -> slam open!)
    for (const v of Object.values(this.ceilingVentMeshes || {})) {
      const u = v.userData;
      if (!u || !u.hatch) continue;
      if (u.rattleTimer > 0) {
        u.rattleTimer = Math.max(0, u.rattleTimer - dt);
        u.hatch.rotation.x = Math.sin(now * 0.095) * 0.18;
      } else if (u.openTimer > 0) {
        u.openTimer = Math.max(0, u.openTimer - dt);
        u.hatch.rotation.x += (1.82 - u.hatch.rotation.x) * Math.min(1, dt * 16);
      } else {
        u.hatch.rotation.x += (0 - u.hatch.rotation.x) * Math.min(1, dt * 3.2);
      }
    }

    // Animate 3D cosmetic auras on teammates in-game
    for (const rm of Object.values(this.remoteMeshes)) {
      if (rm.visible && rm.userData && rm.userData.auraGroup) {
        this._animateAuraGroup(rm.userData.auraGroup, now, dt);
      }
    }

    for (const [dKey, door] of Object.entries(this.doorMeshes)) {
      const stDoor = doors && doors[dKey];
      const isOpen = stDoor ? !!(stDoor.broken || (stDoor.unlocked && stDoor.open !== false)) : !!door.unlocked;
      const bCount = stDoor ? stDoor.breachCount || 0 : door.breachCount || 0;
      const isBroken = stDoor ? !!stDoor.broken : !!door.broken;
      const breachHp = stDoor && typeof stDoor.breachHp === 'number' ? stDoor.breachHp : 1;
      const isUnderAttack = !isBroken && !isOpen && stDoor && (stDoor.breachingBy || breachHp < 0.99);
      door.breachCount = bCount;
      door.broken = isBroken;
      if (isBroken) {
        if (!door.shatteredDone) {
          door.shatteredDone = true;
          this._spawnDoorDestructionDebris(door);
        }
        // Shattered door panel completely destroyed — leave empty broken frame!
        door.panel.visible = false;
        if (door.lockPadMat) door.lockPadMat.color.setHex(0x1f2937);
      } else {
        door.panel.visible = true;
        const targetY = isOpen ? 3.55 : 0;
        door.panel.position.y += (targetY - door.panel.position.y) * smooth;
        if (door.rattleTimer > 0) door.rattleTimer = Math.max(0, door.rattleTimer - dt);
        const shakeAmt = isUnderAttack ? 0.07 + (1 - breachHp) * 0.08 : door.rattleTimer > 0 ? 0.06 : 0;
        if (shakeAmt > 0 && !isOpen) {
          door.panel.position.x = Math.sin(now * 0.075) * shakeAmt;
          door.panel.rotation.z = (bCount >= 1 ? 0.06 : 0) + Math.cos(now * 0.09) * shakeAmt * 0.9;
          door.panel.rotation.x = Math.sin(now * 0.085) * shakeAmt * 0.7;
        } else {
          door.panel.position.x += (0 - door.panel.position.x) * smooth;
          const targetTilt = bCount >= 1 ? 0.06 : 0;
          door.panel.rotation.z += (targetTilt - door.panel.rotation.z) * smooth;
          door.panel.rotation.x += (0 - door.panel.rotation.x) * smooth;
        }
        if (isUnderAttack) {
          if (door.lockPadMat) door.lockPadMat.color.setHex(Math.floor(now / 120) % 2 === 0 ? 0xff2222 : 0xf97316);
        } else if (door.hitFlash > 0) {
          door.hitFlash = Math.max(0, door.hitFlash - dt * 2.2);
          if (door.lockPadMat) door.lockPadMat.color.setHex(0xff2222);
        } else if (door.lockPadMat && bCount > 0) {
          door.lockPadMat.color.setHex(0xef4444);
        }
      }
    }

    // Animate hinged locker doors (violent kick-open on animatronic ambush)
    for (const lk of this.lockerMeshes) {
      const u = lk.userData;
      if (!u || !u.doorPivot) continue;
      if (u.bustTimer > 0) {
        u.bustTimer = Math.max(0, u.bustTimer - dt);
        u.doorPivot.rotation.y += (-2.25 - u.doorPivot.rotation.y) * Math.min(1, dt * 18);
      } else {
        u.doorPivot.rotation.y += (0 - u.doorPivot.rotation.y) * Math.min(1, dt * 2.4);
        if (u.ledMat) u.ledMat.color.setHex(0x22c55e);
      }
    }

    for (const [id, panel] of Object.entries(this.fusePanels)) {
      if (fuses[id]) panel.setFixed(fuses[id].fixed);
      panel.updateSparks(now, dt);
    }

    if (this.exitBeacon) {
      const ready = allFusesFixed && doors.E && !doors.E.unlocked;
      const open = doors.E && doors.E.unlocked;
      this.exitBeacon.meshMat.color.setHex(open ? 0x22c55e : ready ? 0xfacc15 : 0xff2222);
      this.exitBeacon.light.color.setHex(open ? 0x22c55e : ready ? 0xfacc15 : 0xff2222);
      this.exitBeacon.light.intensity = open ? 20 : ready ? 10 + Math.sin(now * 0.01) * 8 : 6;
    }

    this.ceilingFans.forEach((f) => {
      f.rotation.z += 12 * dt;
    });
    this.ventFans.forEach((f) => {
      f.rotation.y += 7 * dt;
    });
    this.securityCams.forEach((sc) => {
      if (sc.broken) {
        if (sc.punchTimer > 0) sc.punchTimer = Math.max(0, sc.punchTimer - dt);
        sc.head.rotation.x += (1.15 - sc.head.rotation.x) * Math.min(1, dt * 14);
        sc.head.rotation.z += (0.45 - sc.head.rotation.z) * Math.min(1, dt * 14);
        if (sc.ledMat) sc.ledMat.color.setHex(0x111111);
      } else {
        sc.head.rotation.y = Math.sin(now * 0.0009 + sc.phase) * 0.55;
      }
    });

    if (this.animatedMonitors.length > 0 && this.TEX.poster_fng_dark && this.TEX.poster_fng_smile) {
      const smile = Math.floor(now / 2800) % 5 === 0;
      const targetTex = smile ? this.TEX.poster_fng_smile : this.TEX.poster_fng_dark;
      this.animatedMonitors.forEach((m) => {
        if (m.map !== targetTex) {
          m.map = targetTex;
          m.needsUpdate = true;
        }
      });
    }

    for (const km of Object.values(this.keyMeshes)) {
      if (km.visible) {
        km.rotation.y += 2.2 * dt;
        km.position.y = 1.15 + Math.sin(now * 0.004) * 0.12;
      }
    }
    for (const bm of Object.values(this.batteryMeshes)) {
      if (bm.visible) {
        bm.rotation.y += 1.4 * dt;
        if (bm.userData?.onSurface) {
          bm.position.y = bm.userData.baseY;
        } else {
          bm.position.y = 0.42 + Math.sin(now * 0.005) * 0.06;
        }
      }
    }
    for (const cm of Object.values(this.coffeeMeshes)) {
      if (cm.visible) {
        if (cm.userData?.onSurface) {
          cm.position.y = cm.userData.baseY;
        } else {
          cm.rotation.y += 1.3 * dt;
          cm.position.y = 0.35 + Math.sin(now * 0.006) * 0.06;
        }
      }
    }
    for (const am of Object.values(this.ammoMeshes)) {
      if (am.visible && !am.userData?.onSurface) am.rotation.y += 0.9 * dt;
    }
    for (const mm of Object.values(this.medkitMeshes)) {
      if (mm.visible && !mm.userData?.onSurface) mm.rotation.y += 1.0 * dt;
    }
    for (const tm of Object.values(this.trapMeshes)) {
      if (tm.userData.shockDome && tm.userData.shockDome.visible) {
        tm.userData.shockDome.rotation.y += 10 * dt;
      }
      if (tm.userData.ledMat) {
        tm.userData.ledMat.color.setHex(Math.floor(now / 240) % 2 === 0 ? 0xef4444 : 0xfacc15);
      }
    }

    // Update tumbling flying throwable prop meshes (auto-clean on floor/ceiling to prevent visual ghosting)
    for (let i = this.flyingPropMeshes.length - 1; i >= 0; i--) {
      const fp = this.flyingPropMeshes[i];
      fp.life -= dt;
      fp.vy -= 14.5 * dt;
      fp.mesh.position.x += fp.vx * dt;
      fp.mesh.position.y += fp.vy * dt;
      fp.mesh.position.z += fp.vz * dt;
      fp.mesh.rotation.x += fp.rx * dt;
      fp.mesh.rotation.y += fp.ry * dt;
      if (fp.life <= 0 || fp.mesh.position.y <= 0.2 || fp.mesh.position.y >= 3.4) {
        this.gameGroup.remove(fp.mesh);
        this.flyingPropMeshes.splice(i, 1);
      }
    }

    // Update 3D blood/spark/shatter debris particles
    for (let i = this.impactParticles.length - 1; i >= 0; i--) {
      const p = this.impactParticles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.gameGroup.remove(p.mesh);
        this.impactParticles.splice(i, 1);
      } else {
        p.vy -= 10.5 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y = Math.max(0.04, p.mesh.position.y + p.vy * dt);
        p.mesh.position.z += p.vz * dt;
        if (p.mesh.position.y <= 0.05) {
          p.vx *= 0.85;
          p.vz *= 0.85;
        }
        if (p.spin) {
          p.mesh.rotation.x += 9 * dt;
          p.mesh.rotation.z += 7 * dt;
        }
        const s = Math.max(0.12, p.life * 1.25);
        p.mesh.scale.setScalar(s);
      }
    }

    // Update weapon tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.gameGroup.remove(tr.line);
        tr.geo.dispose();
        tr.mat.dispose();
        this.tracers.splice(i, 1);
      } else {
        tr.mat.opacity = Math.min(1, tr.life * 6);
      }
    }

    // Decoys pulse loudly
    for (let i = this.decoyMeshes.length - 1; i >= 0; i--) {
      const d = this.decoyMeshes[i];
      const age = (now - d.born) / 1000;
      if (age > 8.5) {
        this.gameGroup.remove(d.group);
        this.decoyMeshes.splice(i, 1);
      } else {
        const phase = (age * 2.4) % 1;
        const s = 1 + phase * 11;
        d.group.userData.pulseRing.scale.set(s, s, 1);
        d.group.userData.pulseMat.opacity = Math.max(0, 0.9 - phase);
        d.group.userData.beaconMat.color.setHex(Math.floor(now / 130) % 2 === 0 ? 0xff2222 : 0xfacc15);
      }
    }

    if (this.corridorDust) {
      this.corridorDust.position.y = Math.sin(now * 0.0007) * 0.14;
    }

    // Reusable FX Light smooth fadeout (zero runtime light additions)
    if (this.fxLight && this.fxLight.intensity > 0.1) {
      const rem = Math.max(0, (this.fxLightUntil - now) / 560);
      this.fxLight.intensity = rem > 0 ? rem * 60 : 0;
    }

    // Flashbang shockwaves
    for (let i = this.flashbangMeshes.length - 1; i >= 0; i--) {
      const fb = this.flashbangMeshes[i];
      const age = (now - fb.born) / 1000;
      if (age > 0.72) {
        this.gameGroup.remove(fb.group);
        this.flashbangMeshes.splice(i, 1);
      } else {
        const p = age / 0.72;
        const u = fb.group.userData;
        u.dome.scale.setScalar(1 + p * 11.5);
        u.domeMat.opacity = Math.max(0, (1 - p) * 0.85);
        u.ring.scale.set(1 + p * 14.5, 1 + p * 14.5, 1);
        u.ringMat.opacity = Math.max(0, 1 - p);
      }
    }

    // RPG / Extinguisher / EMP Explosions
    for (let i = this.explosionMeshes.length - 1; i >= 0; i--) {
      const ex = this.explosionMeshes[i];
      const age = (now - ex.born) / 1000;
      if (age > 0.82) {
        this.gameGroup.remove(ex.group);
        this.explosionMeshes.splice(i, 1);
      } else {
        const p = age / 0.82;
        const u = ex.group.userData;
        const sc = 1 + p * (ex.radius * 1.45);
        u.dome.scale.setScalar(sc);
        u.domeMat.opacity = Math.max(0, (1 - p) * 0.92);
        u.ring.scale.set(sc * 1.25, sc * 1.25, 1);
        u.ringMat.opacity = Math.max(0, 1 - p);
      }
    }

    for (let i = this.pingBeacons.length - 1; i >= 0; i--) {
      const b = this.pingBeacons[i];
      if ((now - b.born) / 1000 > 8) {
        this.gameGroup.remove(b.group);
        this.pingBeacons.splice(i, 1);
      }
    }

    if (this.cinemaPass) {
      this.cinemaPass.uniforms.uTime.value = now * 0.001;
      this.cinemaPass.uniforms.uDanger.value = danger;
      this.cinemaPass.uniforms.uSanity.value = sanity;
      this.cinemaPass.uniforms.uJumpscare.value = jumpscare;
      this.cinemaPass.uniforms.uBlood.value = blood;
    }
  }

  _animateAuraGroup(ag, now, dt) {
    if (!ag || !ag.userData) return;
    const t = ag.userData.auraType;
    if (t === 'cyber_ring' || t === 'golden_halo') {
      ag.rotation.y += dt * 1.45;
      if (ag.children[1]) ag.children[1].rotation.z = Math.sin(now * 0.0025) * 0.45;
    } else {
      ag.rotation.y += dt * 0.9;
      for (const p of ag.children) {
        const u = p.userData;
        if (!u) continue;
        const ang = u.baseAngle + now * 0.0012 * u.speed;
        p.position.x = Math.cos(ang) * 0.52;
        p.position.z = Math.sin(ang) * 0.52;
        p.position.y = ((u.baseY + now * 0.00045 * u.speed) % 1.85) + 0.15;
        p.rotation.y += dt * 2.4;
      }
    }
  }

  updateLobbyVisuals(now, dt) {
    // Keep Lobby / Locker / Livery studio brightly illuminated regardless of in-game darkness state
    if (this.lobbyGroup && this.lobbyGroup.visible) {
      this.scene.environmentIntensity = 0.42;
      if (this.scene.fog) this.scene.fog.density = 0.036;
      for (const av of this.lobbyAvatarsGroup.children) {
        if (av.userData && av.userData.auraGroup) {
          this._animateAuraGroup(av.userData.auraGroup, now, dt);
        }
      }
    }
    updateAnimatedLiveryMaterials(dt, now);
    if (this.liveryPreviewGroup && this.liveryPreviewGroup.visible && this.liveryPreviewVM) {
      if (!this.liveryUserDragging) {
        this.liveryPreviewAngle += dt * 0.65;
      }
      this.liveryPreviewVM.holder.rotation.y = this.liveryPreviewAngle;
      this.liveryPreviewVM.holder.rotation.x = Math.sin(now * 0.0016) * 0.1;
      this.liveryPreviewVM.holder.position.y = Math.sin(now * 0.0024) * 0.04;
    }
    if (this.lobbyCarGroup && this.lobbyCarGroup.visible && this.lobbyCarMesh) {
      this.lobbyCarMesh.rotation.y += dt * 0.24;
    }
  }

  // Base sharpness of the quality level x automatic resolution scale (see stepAutoQuality in main.js)
  _setBaseRatio(r) {
    this._baseRatio = r;
    this._applyRatio();
  }

  setResolutionScale(k) {
    k = Math.max(0.5, Math.min(1, k));
    if (Math.abs(k - (this.resScale || 1)) < 0.01) return;
    this.resScale = k;
    this._applyRatio();
  }

  _applyRatio() {
    if (!this._baseRatio) return;
    const r = Math.min(window.devicePixelRatio || 1, this._baseRatio) * (this.resScale || 1);
    if (Math.abs(this.renderer.getPixelRatio() - r) < 0.005) return;
    this.renderer.setPixelRatio(r);
    this.composer?.setPixelRatio(r);
  }

  render() {
    if (this.contextLost) return;
    this.lightBudget.update(performance.now());
    if (this.useComposer && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
