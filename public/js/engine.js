import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  CCTV_CAMERAS,
  CHARGE_STATION,
  ENTITY_ORDER,
  LOCKERS,
  MAP_COLS,
  MAP_ROWS,
  RAW_MAP,
  TILE_SIZE,
} from './config.js';
import {
  buildBlenderGuard,
  buildCalvanicoEntity,
  createAmmoPickup,
  createArcadeMachine,
  createBlastDoor,
  createCoffeePickup,
  createFlashlightViewmodel,
  createFusePanel,
  createKeyPickup,
  createLabBench,
  createLockerMesh,
  createMedkitPickup,
  createPartyTable,
  createSchoolDesk,
  createSecurityCameraProp,
  createSecurityDesk,
  createShockTrapMesh,
  createShotgunViewmodel,
  createTaserViewmodel,
  createThrownDecoyMesh,
  createTrapViewmodel,
  createVentTile,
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
      float chaos = clamp(uDanger * 0.65 + uSanity + uJumpscare * 1.45, 0.0, 1.6);

      float tearBand = smoothstep(0.0, 0.06, abs(sin(uv.y * 14.0 - uTime * 3.8)));
      float tearShift = (hash12(vec2(floor(uv.y * 140.0), floor(uTime * 18.0))) - 0.5) * 0.022 * chaos * (1.0 - tearBand);
      uv.x = clamp(uv.x + tearShift, 0.0, 1.0);

      float ab = 0.001 + chaos * 0.007;
      float r = texture2D(tDiffuse, vec2(clamp(uv.x + ab, 0.0, 1.0), uv.y)).r;
      float g = texture2D(tDiffuse, uv).g;
      float b = texture2D(tDiffuse, vec2(clamp(uv.x - ab, 0.0, 1.0), uv.y)).b;
      vec3 col = vec3(r, g, b);

      col = mix(col, col * vec3(0.93, 0.96, 1.05), 0.18);

      float scan = 0.97 + 0.03 * sin(vUv.y * 540.0 + uTime * 8.0);
      float grain = (hash12(vUv * 900.0 + fract(uTime * 13.7)) - 0.5) * (0.04 + chaos * 0.065);
      col = col * scan + grain;

      vec2 d = vUv - 0.5;
      float distSq = dot(d, d);
      float vig = smoothstep(0.94, 0.26, distSq * (1.18 + chaos * 0.42));
      col *= mix(1.0, vig, 0.52);

      // Crimson edge pulse when wounded
      if (uBlood > 0.01) {
        float edge = smoothstep(0.14, 0.52, distSq);
        col = mix(col, vec3(0.55, 0.02, 0.04), edge * uBlood * 0.65);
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

export class CalvanicoEngine {
  constructor(TEX) {
    this.TEX = TEX;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05050a);
    this.scene.fog = new THREE.FogExp2(0x05050a, 0.042);

    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 85);
    this.camera.rotation.order = 'YXZ';

    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.domElement.id = 'game-canvas';
    this.isSoftwareGl = detectSoftwareGl(this.renderer);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.35));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    document.body.appendChild(this.renderer.domElement);

    // Subtle PBR environment reflections for endoskeleton metal, weapons, keys & Diva's sequins
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = envTex;
      this.scene.environmentIntensity = 0.28;
      pmrem.dispose();
    } catch {
      // Optional fallback
    }

    // WebGL context loss resilience
    this.contextLost = false;
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
    });

    // Post-processing composer (bypassed on software GL for crisp zero-lag frames)
    this.useComposer = !this.isSoftwareGl;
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
        this.composer.addPass(new OutputPass());
      } catch {
        this.useComposer = false;
        this.composer = null;
      }
    }

    // Player flashlight
    this.flashlight = new THREE.SpotLight(0xfff1dc, 0, 40, Math.PI / 4.4, 0.52, 1.28);
    this.flashlight.position.set(0.2, -0.14, 0);
    this.flashlight.target.position.set(0, -0.08, -1);
    this.flashlight.castShadow = !this.isSoftwareGl;
    this.flashlight.shadow.mapSize.set(1024, 1024);
    this.flashlight.shadow.focus = 0.85;
    this.flashlight.shadow.bias = -0.0004;
    this.flashlight.shadow.normalBias = 0.03;
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlight.target);

    // Muzzle / Taser weapon dynamic flash light
    this.weaponFlashLight = new THREE.PointLight(0xffb703, 0, 12, 1.6);
    this.weaponFlashLight.position.set(0.18, -0.1, -0.6);
    this.camera.add(this.weaponFlashLight);
    this.weaponFlashTimer = 0;

    // Subtle flashlight volumetric cone
    this.flashVolCone = new THREE.Mesh(
      new THREE.ConeGeometry(1.15, 5.5, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfff3d4,
        transparent: true,
        opacity: 0.035,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.flashVolCone.rotation.x = Math.PI / 2;
    this.flashVolCone.position.set(0.2, -0.14, -2.8);
    this.flashVolCone.visible = false;
    this.camera.add(this.flashVolCone);

    // First-person 3D weapon viewmodels
    this.flashlightVM = createFlashlightViewmodel();
    this.taserVM = createTaserViewmodel();
    this.shotgunVM = createShotgunViewmodel();
    this.trapVM = createTrapViewmodel();
    this.weaponVMs = {
      flashlight: this.flashlightVM,
      taser: this.taserVM,
      shotgun: this.shotgunVM,
      trap: this.trapVM,
    };
    Object.values(this.weaponVMs).forEach((vm) => {
      vm.group.visible = false;
      this.camera.add(vm.group);
    });
    this.activeWeaponId = 'flashlight';
    this.weaponRecoil = 0;
    this.meleeSwing = 0;
    this.shotgunPump = 0;

    this.qualityLevel = this.isSoftwareGl ? 'low' : 'high';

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
    this.jumpscareLight = new THREE.PointLight(0xff2222, 0, 5.5, 1.3);
    this.jumpscareLight.position.set(0, 0.12, -0.3);
    this.camera.add(this.jumpscareLight);

    this.scene.add(this.camera);

    this.lobbyGroup = new THREE.Group();
    this.gameGroup = new THREE.Group();
    this.scene.add(this.lobbyGroup);
    this.scene.add(this.gameGroup);

    this.lobbyAvatarsGroup = new THREE.Group();
    this.lobbyDust = null;
    this.lobbyEntities = [];

    this.keyMeshes = {};
    this.doorMeshes = {};
    this.fusePanels = {};
    this.batteryMeshes = {};
    this.coffeeMeshes = {};
    this.ammoMeshes = {};
    this.medkitMeshes = {};
    this.trapMeshes = {};
    this.remoteMeshes = {};
    this.entityMeshes = {};
    this.decoyMeshes = [];
    this.pingBeacons = [];
    this.bloodDecals = [];
    this.impactParticles = [];
    this.tracers = [];
    this.ceilingFans = [];
    this.ventFans = [];
    this.securityCams = [];
    this.animatedMonitors = [];
    this.corridorLightSpots = [];
    this.corridorLightPool = [];
    this.lastLightPoolUpdate = 0;
    this.exitBeacon = null;

    // Shared geometries/materials for zero-GC pooled VFX
    this._bloodFloorGeo = new THREE.PlaneGeometry(1.55, 1.55);
    this._bloodWallGeo = new THREE.PlaneGeometry(1.35, 1.45);
    this._dropGeo = new THREE.SphereGeometry(0.042, 6, 5);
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

  buildLobbyEnvironment() {
    const TEX = this.TEX;
    this.lobbyGroup.add(new THREE.HemisphereLight(0x2d385e, 0x0b0910, 0.78));

    const spotRed = new THREE.SpotLight(0xff2a44, 115, 26, Math.PI / 4, 0.55, 1.5);
    spotRed.position.set(-4.5, 7.5, 4.5);
    spotRed.castShadow = !this.isSoftwareGl;
    const spotBlue = new THREE.SpotLight(0x2a7bff, 115, 26, Math.PI / 4, 0.55, 1.5);
    spotBlue.position.set(4.5, 7.5, 4.5);
    spotBlue.castShadow = !this.isSoftwareGl;
    const rimBack = new THREE.PointLight(0xffaa55, 34, 15, 1.5);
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
    const pizzaMat = new THREE.MeshStandardMaterial({ map: TEX.pizzaBox, roughness: 0.7 });
    for (let p = 0; p < 3; p++) {
      const pb = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 0.65), pizzaMat);
      pb.position.set(-4.3, 0.04 + p * 0.082, -1.2);
      pb.rotation.y = p * 0.25;
      this.lobbyGroup.add(pb);
    }

    const bgOffsets = [
      { id: 'votozero', x: -3.2, z: -3.0, ry: 0.35 },
      { id: 'neko', x: -1.65, z: -3.35, ry: 0.18 },
      { id: 'gaudieri', x: 0.0, z: -3.55, ry: 0.0 },
      { id: 'diva', x: 1.65, z: -3.35, ry: -0.18 },
      { id: 'ziobenni', x: 3.2, z: -3.0, ry: -0.35 },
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
  }

  rebuildLobbyAvatars(members) {
    while (this.lobbyAvatarsGroup.children.length > 0) {
      this.lobbyAvatarsGroup.remove(this.lobbyAvatarsGroup.children[0]);
    }
    const spacing = 1.65;
    const total = members.length;
    const startX = -((total - 1) * spacing) / 2;
    members.forEach((m, i) => {
      const av = buildBlenderGuard(this.TEX, m.name, m.ready, m.isHost, m.skin || 'guard', true);
      av.position.set(startX + i * spacing, 0.02, 0.9 + Math.abs(i - (total - 1) / 2) * -0.35);
      av.rotation.y = (startX + i * spacing) * -0.08;
      this.lobbyAvatarsGroup.add(av);
    });
  }

  clearGameWorld() {
    while (this.gameGroup.children.length > 0) {
      this.gameGroup.remove(this.gameGroup.children[0]);
    }
    this.keyMeshes = {};
    this.doorMeshes = {};
    this.fusePanels = {};
    this.batteryMeshes = {};
    this.coffeeMeshes = {};
    this.ammoMeshes = {};
    this.medkitMeshes = {};
    this.trapMeshes = {};
    this.remoteMeshes = {};
    this.entityMeshes = {};
    this.decoyMeshes = [];
    this.pingBeacons = [];
    this.bloodDecals = [];
    this.impactParticles = [];
    this.tracers = [];
    this.ceilingFans = [];
    this.ventFans = [];
    this.securityCams = [];
    this.animatedMonitors = [];
    this.corridorLightSpots = [];
    this.corridorLightPool = [];
    this.exitBeacon = null;
  }

  buildGameWorld(gameState, localCode) {
    this.clearGameWorld();
    const TEX = this.TEX;

    this.gameGroup.add(new THREE.HemisphereLight(0x3a4a75, 0x120f18, 0.72));

    const worldW = MAP_COLS * TILE_SIZE;
    const worldH = MAP_ROWS * TILE_SIZE;

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(worldW, worldH),
      new THREE.MeshStandardMaterial({
        map: TEX.floor,
        bumpMap: TEX.floorBump,
        bumpScale: 0.02,
        roughness: 0.76,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(worldW / 2, 0, worldH / 2);
    floor.receiveShadow = true;
    this.gameGroup.add(floor);

    const ceil = new THREE.Mesh(
      new THREE.PlaneGeometry(worldW, worldH),
      new THREE.MeshStandardMaterial({ map: TEX.ceiling, roughness: 0.92 })
    );
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(worldW / 2, 3.8, worldH / 2);
    this.gameGroup.add(ceil);

    const wallPositions = [];
    const neonTubeMat = new THREE.MeshBasicMaterial({ color: 0xbfd7ff });
    const tubeHaloMat = new THREE.SpriteMaterial({
      map: TEX.glow,
      color: 0x7aa8ff,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
    });

    for (let r = 0; r < MAP_ROWS; r++) {
      for (let c = 0; c < MAP_COLS; c++) {
        const ch = RAW_MAP[r][c];
        const cx = (c + 0.5) * TILE_SIZE;
        const cz = (r + 0.5) * TILE_SIZE;

        if (ch === '#') {
          wallPositions.push({ cx, cz });
        } else if (ch === 'V') {
          this.gameGroup.add(createVentTile(TEX, c, r, this.ventFans));
        } else if (ch === 'R' || ch === 'B' || ch === 'E') {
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
          if ((r + c) % 7 === 0 && ch === '.') {
            const fixture = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.35), neonTubeMat);
            fixture.position.set(cx, 3.74, cz);
            const halo = new THREE.Sprite(tubeHaloMat);
            halo.position.set(cx, 3.55, cz);
            halo.scale.set(3.2, 2.2, 1);
            this.gameGroup.add(fixture, halo);
            // Register spot for pooled dynamic PointLights (zero shader bloat!)
            this.corridorLightSpots.push({
              x: cx,
              y: 3.4,
              z: cz,
              color: 0x7aa8ff,
              base: 16,
              flicker: (r + c) % 14 === 0,
              seed: r * 7 + c,
            });
          }
          if (ch === 'P') {
            this.corridorLightSpots.push({
              x: cx,
              y: 3.3,
              z: cz,
              color: 0x5599ff,
              base: 18,
              flicker: false,
              seed: 1,
            });
          }
        }
      }
    }

    // Dynamic Corridor Light Pool: only 5 active GPU PointLights smoothly assigned to nearest fixtures!
    for (let i = 0; i < 5; i++) {
      const pl = new THREE.PointLight(0x7aa8ff, 16, 15, 1.45);
      pl.position.set(6, 3.3, 6);
      this.gameGroup.add(pl);
      this.corridorLightPool.push({ light: pl, spot: null });
    }

    // Instanced walls & trims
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
    wallInst.castShadow = !this.isSoftwareGl;
    wallInst.receiveShadow = true;
    wallInst.frustumCulled = false;
    baseInst.frustumCulled = false;
    crownInst.frustumCulled = false;

    const dummy = new THREE.Object3D();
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
    });
    this.gameGroup.add(wallInst, baseInst, crownInst);

    // Overhead pipes
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x3b424d, roughness: 0.4, metalness: 0.75 });
    [10, 42, 58, 74].forEach((pz) => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 72, 8), pipeMat);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(40, 3.58, pz);
      this.gameGroup.add(pipe);
    });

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

    // Security Desk
    const desk = createSecurityDesk(TEX, 11.2, 5.2, this.animatedMonitors);
    this.gameGroup.add(desk.group);
    this.ceilingFans.push(desk.fan);

    // Science Lab Benches
    this.gameGroup.add(createLabBench(58.0, 5.5, 0));
    this.gameGroup.add(createLabBench(68.0, 15.0, Math.PI / 2));

    // Aula "VOTO = 0"
    const chalk = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 1.6),
      new THREE.MeshStandardMaterial({ map: TEX.chalkboard, roughness: 0.85 })
    );
    chalk.position.set(16.0, 2.05, 24.06);
    this.gameGroup.add(chalk);
    this.gameGroup.add(createSchoolDesk(TEX, 10.0, 29.0, 0));
    this.gameGroup.add(createSchoolDesk(TEX, 18.0, 29.0, 0));

    // Sala "Da Zio Benni"
    const zbCurtain = new THREE.Mesh(
      new THREE.PlaneGeometry(5.5, 3.4),
      new THREE.MeshStandardMaterial({ color: 0x6b0c18, roughness: 0.88 })
    );
    zbCurtain.position.set(60.0, 1.7, 24.06);
    this.gameGroup.add(zbCurtain);
    this.gameGroup.add(createArcadeMachine(TEX, 53.0, 25.0, 0, 0xf59e0b, true));
    this.gameGroup.add(createPartyTable(TEX, 62.0, 30.0));

    // Eerie ambient horror blood splatters across the institute
    this.spawnBloodDecal(38.0, 0.02, 22.0, 'floor', 1.25, false);
    this.spawnBloodDecal(14.5, 0.02, 29.5, 'floor', 1.05, false);
    this.spawnBloodDecal(60.0, 0.02, 11.5, 'floor', 1.3, true);
    this.spawnBloodDecal(38.0, 0.02, 58.0, 'floor', 1.4, false);
    this.spawnBloodDecal(22.0, 1.45, 4.06, 'wall_z', 1.15, false);
    this.spawnBloodDecal(40.0, 1.35, 75.94, 'wall_nz', 1.2, false);

    // Posters & signs
    const posterPlacements = [
      { tex: TEX.noSmoking, x: 15.9, z: 10.0, ry: -Math.PI / 2, w: 0.7, h: 0.9 },
      { tex: TEX.poster_fng_dark, x: 30.0, z: 4.08, ry: 0, w: 1.9, h: 1.1 },
      { tex: TEX.poster_votozero, x: 27.9, z: 30.0, ry: -Math.PI / 2, w: 0.9, h: 1.4 },
      { tex: TEX.poster_ziobenni_stage, x: 75.9, z: 30.0, ry: -Math.PI / 2, w: 0.9, h: 1.4 },
      { tex: TEX.poster_gtg_cover, x: 36.0, z: 40.08, ry: 0, w: 1.1, h: 1.45 },
      { tex: TEX.poster_fng_smile, x: 40.0, z: 75.92, ry: Math.PI, w: 1.9, h: 1.1 },
    ];
    for (const p of posterPlacements) {
      if (!p.tex) continue;
      const pm = new THREE.Mesh(
        new THREE.PlaneGeometry(p.w, p.h),
        new THREE.MeshStandardMaterial({ map: p.tex, roughness: 0.65 })
      );
      pm.position.set(p.x, 1.95, p.z);
      pm.rotation.y = p.ry;
      this.gameGroup.add(pm);
    }

    LOCKERS.forEach((lk) => this.gameGroup.add(createLockerMesh(lk)));

    CCTV_CAMERAS.forEach((camCfg) => {
      const prop = createSecurityCameraProp(camCfg);
      this.gameGroup.add(prop.group);
      this.securityCams.push(prop);
    });

    if (gameState.fuses) {
      for (const f of Object.values(gameState.fuses)) {
        const panel = createFusePanel(TEX, f.x, f.z, f.ry || 0);
        panel.setFixed(f.fixed);
        this.gameGroup.add(panel.group);
        this.fusePanels[f.id] = panel;
      }
    }

    // Battery pickups
    const batMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xfacc15,
      emissiveIntensity: 0.7,
      metalness: 0.6,
    });
    const batCapMat = new THREE.MeshStandardMaterial({ color: 0x333333, metalness: 0.8 });
    (gameState.batteries || []).forEach((b) => {
      const bg = new THREE.Group();
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.36, 12), batMat);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 10), batCapMat);
      cap.position.y = 0.21;
      bg.add(cyl, cap);
      bg.position.set(b.x, 0.85, b.z);
      this.gameGroup.add(bg);
      this.batteryMeshes[b.id] = bg;
    });

    // Coffee pickups
    (gameState.coffees || []).forEach((c) => {
      const cg = createCoffeePickup(c.x, c.z);
      this.gameGroup.add(cg);
      this.coffeeMeshes[c.id] = cg;
    });

    // Ammo crates
    (gameState.ammos || []).forEach((a) => {
      const ag = createAmmoPickup(TEX, a.x, a.z);
      this.gameGroup.add(ag);
      this.ammoMeshes[a.id] = ag;
    });

    // Medikits
    (gameState.medkits || []).forEach((m) => {
      const mg = createMedkitPickup(TEX, m.x, m.z);
      this.gameGroup.add(mg);
      this.medkitMeshes[m.id] = mg;
    });

    // Keys
    Object.values(gameState.keys).forEach((k) => {
      const km = createKeyPickup(TEX, k);
      this.gameGroup.add(km);
      this.keyMeshes[k.id] = km;
    });

    // Calvanico Entities
    (gameState.entities || []).forEach((ent) => {
      const mesh = buildCalvanicoEntity(ent.id, TEX, !this.isSoftwareGl);
      mesh.position.set(ent.x, 0, ent.z);
      this.gameGroup.add(mesh);
      this.entityMeshes[ent.id] = mesh;
    });

    // Remote Players
    Object.values(gameState.players).forEach((p) => {
      if (p.code !== localCode) this.ensureRemotePlayer(p);
    });
  }

  // Pre-compile shaders & warm up WebGL pipeline while loading screen is still visible (ZERO entry stutter!)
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
    // Render 2 warm-up frames while covered by the loading screen
    this.render();
    await new Promise((r) => requestAnimationFrame(r));
    this.render();
    await new Promise((r) => requestAnimationFrame(r));
  }

  ensureRemotePlayer(p) {
    if (this.remoteMeshes[p.code]) return this.remoteMeshes[p.code];
    const g = buildBlenderGuard(this.TEX, p.name, false, false, p.skin || 'guard', true);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.75, 4.5, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfff5d6,
        transparent: true,
        opacity: 0.08,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    cone.rotation.x = -Math.PI / 2;
    cone.position.set(0.32, 1.48, 2.55);
    g.add(cone);

    g.position.set(p.x, 0, p.z);
    g.userData.cone = cone;
    g.userData.targetX = p.x;
    g.userData.targetZ = p.z;
    g.userData.vx = 0;
    g.userData.vz = 0;
    g.userData.lastNetTime = performance.now();
    g.userData.targetYaw = 0;
    g.userData.crouching = false;
    g.userData.downed = false;
    this.gameGroup.add(g);
    this.remoteMeshes[p.code] = g;
    return g;
  }

  removeStaleRemotePlayers(activeCodesSet) {
    for (const code of Object.keys(this.remoteMeshes)) {
      if (!activeCodesSet.has(code)) {
        this.gameGroup.remove(this.remoteMeshes[code]);
        delete this.remoteMeshes[code];
      }
    }
  }

  setQuality(level) {
    this.qualityLevel = level;
    if (level === 'low' || this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.useComposer = false;
    } else if (level === 'medium') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.15));
      this.renderer.shadowMap.enabled = true;
      this.useComposer = !!this.composer;
      if (this.bloomPass) this.bloomPass.enabled = false;
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.35));
      this.renderer.shadowMap.enabled = true;
      this.useComposer = !!this.composer;
      if (this.bloomPass) this.bloomPass.enabled = true;
    }
    this.onResize();
  }

  // =========================================================
  // WEAPON VIEWMODELS, BLOOD DECALS, PARTICLES & TRAPS
  // =========================================================
  setActiveWeapon(weaponId) {
    this.activeWeaponId = weaponId;
    for (const [id, vm] of Object.entries(this.weaponVMs)) {
      vm.group.visible = id === weaponId;
    }
  }

  triggerWeaponRecoil(weaponId) {
    if (weaponId === 'flashlight') {
      this.meleeSwing = 1.0;
    } else if (weaponId === 'shotgun') {
      this.weaponRecoil = 1.0;
      this.shotgunPump = 1.0;
      this.weaponFlashLight.color.setHex(0xffb703);
      this.weaponFlashLight.intensity = 28;
      this.weaponFlashTimer = 0.08;
      if (this.shotgunVM && this.shotgunVM.flashMat) {
        this.shotgunVM.flashMat.opacity = 1.0;
        this.shotgunVM.muzzleFlash.rotation.z = Math.random() * Math.PI;
      }
    } else if (weaponId === 'taser') {
      this.weaponRecoil = 0.55;
      this.weaponFlashLight.color.setHex(0x38bdf8);
      this.weaponFlashLight.intensity = 20;
      this.weaponFlashTimer = 0.1;
    } else if (weaponId === 'trap') {
      this.weaponRecoil = 0.45;
    }
  }

  updateWeaponViewmodels(now, dt, { weaponId, flashOn, battery, hasAmmo, bobX = 0, bobY = 0, swayX = 0, swayY = 0, visible = true }) {
    this.weaponRecoil = Math.max(0, this.weaponRecoil - dt * 4.5);
    this.meleeSwing = Math.max(0, this.meleeSwing - dt * 4.2);
    this.shotgunPump = Math.max(0, this.shotgunPump - dt * 1.45);

    if (this.weaponFlashTimer > 0) {
      this.weaponFlashTimer = Math.max(0, this.weaponFlashTimer - dt);
      if (this.weaponFlashTimer <= 0) {
        this.weaponFlashLight.intensity = 0;
        if (this.shotgunVM && this.shotgunVM.flashMat) this.shotgunVM.flashMat.opacity = 0;
      }
    }

    for (const [id, vm] of Object.entries(this.weaponVMs)) {
      vm.group.visible = visible && id === weaponId;
    }
    if (!visible) return;

    const rKickZ = this.weaponRecoil * 0.11;
    const rKickPitch = this.weaponRecoil * 0.24;

    if (weaponId === 'flashlight') {
      this.flashlightVM.setState(flashOn, battery);
      const swingCurve = Math.sin(this.meleeSwing * Math.PI);
      this.flashlightVM.group.position.set(
        0.28 + bobX + swayX - swingCurve * 0.22,
        -0.24 + bobY + swayY + swingCurve * 0.08,
        -0.45 - swingCurve * 0.18
      );
      this.flashlightVM.group.rotation.set(
        0.06 + swayY * 1.4 - swingCurve * 0.55,
        -0.08 - swayX * 1.4 + swingCurve * 0.65,
        swingCurve * 0.55
      );
    } else if (weaponId === 'taser') {
      this.taserVM.update(now, hasAmmo);
      this.taserVM.group.position.set(0.27 + bobX + swayX, -0.23 + bobY + swayY, -0.46 + rKickZ);
      this.taserVM.group.rotation.set(0.04 + swayY * 1.2 + rKickPitch, -0.06 - swayX * 1.2, 0);
    } else if (weaponId === 'shotgun') {
      this.shotgunVM.group.position.set(0.24 + bobX + swayX, -0.24 + bobY + swayY, -0.44 + rKickZ * 1.35);
      this.shotgunVM.group.rotation.set(0.03 + swayY * 1.1 + rKickPitch * 1.25, -0.05 - swayX * 1.1, 0);
      // Slide pump back & forth after shot
      const pumpWave = this.shotgunPump > 0.2 && this.shotgunPump < 0.72 ? Math.sin(((this.shotgunPump - 0.2) / 0.52) * Math.PI) : 0;
      this.shotgunVM.pump.position.z = -0.26 + pumpWave * 0.11;
    } else if (weaponId === 'trap') {
      this.trapVM.group.position.set(0.28 + bobX + swayX, -0.26 + bobY + swayY, -0.48 + rKickZ);
      this.trapVM.led.material.color.setHex(Math.floor(now / 260) % 2 === 0 ? 0xef4444 : 0xfacc15);
    }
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
    // Keep decal count bounded for steady FPS
    while (this.bloodDecals.length > 48) {
      const old = this.bloodDecals.shift();
      this.gameGroup.remove(old);
    }
  }

  spawnImpactBurst(x, y, z, color = 0xb91c1c, count = 14) {
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this._dropGeo, mat);
      m.position.set(x, y, z);
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.4 + Math.random() * 3.8;
      this.gameGroup.add(m);
      this.impactParticles.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 1.2 + Math.random() * 3.0,
        vz: Math.sin(ang) * spd,
        life: 0.55 + Math.random() * 0.4,
      });
    }
    while (this.impactParticles.length > 96) {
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
    this.tracers.push({ line, geo, mat, life: isLightning ? 0.24 : 0.13 });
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
      if (this.jumpscareRigs[id]) this.jumpscareRigs[id].visible = id === entityId;
    }
    this.activeJumpscareId = entityId;
    this.flashlight.intensity = 0;
    this.flashVolCone.visible = false;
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
  }

  updateCorridorLightPool(now, force = false) {
    if (!force && now - this.lastLightPoolUpdate < 150) return;
    this.lastLightPoolUpdate = now;
    if (this.corridorLightPool.length === 0 || this.corridorLightSpots.length === 0) return;

    const cx = this.camera.position.x;
    const cz = this.camera.position.z;
    const scored = this.corridorLightSpots.map((spot) => {
      const dx = spot.x - cx;
      const dz = spot.z - cz;
      return { spot, d2: dx * dx + dz * dz };
    });
    scored.sort((a, b) => a.d2 - b.d2);

    for (let i = 0; i < this.corridorLightPool.length; i++) {
      const slot = this.corridorLightPool[i];
      const pick = scored[i];
      if (!pick) {
        slot.light.intensity = 0;
        slot.spot = null;
        continue;
      }
      slot.spot = pick.spot;
      slot.light.position.set(pick.spot.x, pick.spot.y, pick.spot.z);
      slot.light.color.setHex(pick.spot.color);
    }
  }

  updateAnimatedEffects(
    now,
    dt,
    { danger = 0, sanity = 0, jumpscare = 0, blood = 0, doors = {}, fuses = {}, allFusesFixed = false }
  ) {
    const smooth = 1 - Math.exp(-15 * dt);

    this.updateCorridorLightPool(now, false);
    for (const slot of this.corridorLightPool) {
      if (!slot.spot) continue;
      if (slot.spot.flicker) {
        const n = Math.sin(now * 0.017 + slot.spot.seed) * Math.sin(now * 0.043 + slot.spot.seed * 2);
        slot.light.intensity = n > 0.72 ? slot.spot.base * 0.25 : slot.spot.base;
      } else {
        slot.light.intensity = slot.spot.base;
      }
    }

    for (const door of Object.values(this.doorMeshes)) {
      const targetY = door.unlocked ? 3.55 : 0;
      door.panel.position.y += (targetY - door.panel.position.y) * smooth;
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
      this.exitBeacon.light.intensity = open ? 18 : ready ? 10 + Math.sin(now * 0.01) * 8 : 6;
    }

    this.ceilingFans.forEach((f) => {
      f.rotation.z += 12 * dt;
    });
    this.ventFans.forEach((f) => {
      f.rotation.y += 7 * dt;
    });
    this.securityCams.forEach((sc) => {
      sc.head.rotation.y = Math.sin(now * 0.0009 + sc.phase) * 0.55;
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
        bm.rotation.y += 1.8 * dt;
        bm.position.y = 0.85 + Math.sin(now * 0.005) * 0.08;
      }
    }
    for (const cm of Object.values(this.coffeeMeshes)) {
      if (cm.visible) {
        cm.rotation.y += 1.6 * dt;
        cm.position.y = 0.9 + Math.sin(now * 0.006) * 0.07;
      }
    }
    for (const am of Object.values(this.ammoMeshes)) {
      if (am.visible) {
        am.rotation.y += 1.1 * dt;
      }
    }
    for (const mm of Object.values(this.medkitMeshes)) {
      if (mm.visible) {
        mm.rotation.y += 1.3 * dt;
      }
    }
    for (const tm of Object.values(this.trapMeshes)) {
      if (tm.userData.shockDome && tm.userData.shockDome.visible) {
        tm.userData.shockDome.rotation.y += 10 * dt;
      }
      if (tm.userData.ledMat) {
        tm.userData.ledMat.color.setHex(Math.floor(now / 240) % 2 === 0 ? 0xef4444 : 0xfacc15);
      }
    }

    // Update 3D blood/spark droplets
    for (let i = this.impactParticles.length - 1; i >= 0; i--) {
      const p = this.impactParticles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.gameGroup.remove(p.mesh);
        this.impactParticles.splice(i, 1);
      } else {
        p.vy -= 9.5 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y = Math.max(0.03, p.mesh.position.y + p.vy * dt);
        p.mesh.position.z += p.vz * dt;
        const s = Math.max(0.1, p.life * 1.4);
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

    // Decoys pulse loudly for 8.5 seconds!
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

  render() {
    if (this.contextLost) return;
    if (this.useComposer && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
