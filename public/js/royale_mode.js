// ============================================================================
// CALVANICO ROYALE — battle royale mode with building.
// Host-authoritative: the sim host runs bots, storm, loot ownership, health and
// eliminations. Every client moves its own player and reports hits it sees.
// ============================================================================
import * as THREE from 'three';
import {
  ROYALE_WEAPONS,
  ROYALE_CONSUMABLES,
  AMMO_TYPES,
  RARITIES,
  ROYALE_MOVE,
  STORM_PHASES,
  STORM_START_RADIUS,
  ROYALE_TEAM_MODES,
  ROYALE_BOT_SKILL,
  ROYALE_MAX_HP,
  ROYALE_MAX_SHIELD,
  ROYALE_INV_SLOTS,
  ROYALE_POIS,
  ROYALE_MAP_SIZE,
  getPickaxe,
  mulberry32,
  rollWeapon,
  rollConsumable,
  weaponDamage,
  applyDamage,
  applyConsumable,
  nextStormCircle,
  makeBotName,
  ROYALE_MATS,
  ROYALE_MAT_IDS,
  ROYALE_MAT_CAP,
  ROYALE_BUILD_COST,
  HARVEST,
} from './royale_data.js';
import { RoyaleIsland, terrainHeight, isLand } from './royale_world.js';
import { RoyaleFx, SoundRadar } from './royale_fx.js';
import { RoyalePlay, PIECE_LABEL } from './royale_play.js';
import { RoyaleBuild, BUILD_PIECES } from './royale_build.js';
import { makePoser, holdItem, animateBody, muzzleWorld, modelId } from './royale_pose.js';
import { weaponPicture, weaponsReady } from './weapons3d.js';
import { whenKits } from './kit.js';
import { getLookSens, touchBoost, lookSettings } from './look_settings.js';
import {
  buildWeaponMesh,
  buildPickaxeMesh,
  buildLootVisual,
  buildConsumableMesh,
  buildChestMesh,
  buildAmmoBoxMesh,
  buildRoyaleBus,
  buildGlider,
  buildStormWall,
  getAnimatronicTemplates,
  rigFromNamed,
  buildPlayerAvatar,
  bodiesReady,
  cloneRig,
} from './royale_models.js';
import { createUnthrottledTicker } from './network.js';
import {
  playTone,
  playRoyaleShot,
  playRoyaleHitMarker,
  playRoyaleUiBlip,
  playPropShatter,
  playAmmoPickup,
  playItemPickup,
  playMedkitUse,
  playFootstep,
} from './audio.js';

const ENTITY_IDS = ['gaudieri', 'votozero', 'ziobenni', 'neko', 'diva'];
const PHASE_CODE = { bus: 0, fall: 1, glide: 2, ground: 3 };
const PHASE_NAME = ['bus', 'fall', 'glide', 'ground'];
const TEAM_COLORS = ['#38bdf8', '#f472b6', '#a3e635', '#fbbf24'];
const _v = new THREE.Vector3();

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}
function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
function fmtTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// match setup (host)
// ---------------------------------------------------------------------------
export function buildRoyaleInitState({ members = [], settings = {} } = {}) {
  const seed = (Math.random() * 2 ** 31) >>> 0;
  const rnd = mulberry32(seed);
  const teamMode = ROYALE_TEAM_MODES[settings.royaleTeam] ? settings.royaleTeam : 'solo';
  const teamSize = ROYALE_TEAM_MODES[teamMode].size;
  const total = clamp(Math.round(Number(settings.royalePlayers) || 50), 8, 100);
  const players = [];
  let team = 0;
  members.forEach((m, i) => {
    if (teamSize > 1 && i > 0 && i % teamSize === 0) team++;
    players.push({
      id: m.code,
      name: m.name || 'Giocatore',
      isAI: false,
      skin: m.skin || 'guard',
      custom: m.custom || null,
      team: teamSize > 1 ? team : i,
    });
  });
  let nextTeam = teamSize > 1 ? team + 1 : players.length;
  let inTeam = teamSize > 1 ? players.length % teamSize : 0;
  if (teamSize > 1 && inTeam === 0 && players.length > 0) nextTeam = team + 1;
  // fill the human team with bots only in team modes (so friends are not alone)
  let botN = 0;
  if (teamSize > 1 && players.length % teamSize !== 0) {
    while (players.length % teamSize !== 0 && players.length < total) {
      const eid = ENTITY_IDS[botN % ENTITY_IDS.length];
      players.push({ id: `bot${botN}`, name: makeBotName(eid, botN), isAI: true, entityId: eid, team });
      botN++;
    }
    nextTeam = team + 1;
  }
  let slot = 0;
  while (players.length < total) {
    const eid = ENTITY_IDS[Math.floor(rnd() * ENTITY_IDS.length)];
    players.push({ id: `bot${botN}`, name: makeBotName(eid, botN), isAI: true, entityId: eid, team: nextTeam });
    botN++;
    slot++;
    if (teamSize === 1 || slot % teamSize === 0) nextTeam++;
  }
  const a = rnd() * Math.PI * 2;
  const off = (rnd() - 0.5) * 260;
  const dx = Math.cos(a);
  const dz = Math.sin(a);
  const bus = {
    ax: -dx * 700 - dz * off,
    az: -dz * 700 + dx * off,
    bx: dx * 700 - dz * off,
    bz: dz * 700 + dx * off,
  };
  let botSkill = settings.royaleDifficulty && ROYALE_BOT_SKILL[settings.royaleDifficulty] ? settings.royaleDifficulty : 'normal';
  if (settings.royaleRanked && Number.isFinite(settings.rankIdx)) {
    botSkill = settings.rankIdx >= 15 ? 'nightmare' : settings.rankIdx >= 9 ? 'hard' : settings.rankIdx >= 3 ? 'normal' : 'easy';
  }
  return {
    mode: 'royale',
    seed,
    teamMode,
    teamSize,
    ranked: !!settings.royaleRanked,
    botSkill,
    players,
    bus,
  };
}

export function computeStormCircles(seed) {
  const rnd = mulberry32((seed ^ 0x51ed270b) >>> 0);
  const out = [];
  let cur = { x: 0, z: 0, r: STORM_START_RADIUS };
  // first circle always on a good chunk of land
  for (const ph of STORM_PHASES) {
    const room = cur.r === STORM_START_RADIUS ? { x: 0, z: 0, r: 330 } : cur;
    const nxt = nextStormCircle(room.r > ph.radius ? room : cur, ph.radius, rnd, (x, z) => isLand(x, z));
    out.push(nxt);
    cur = nxt;
  }
  return out;
}

// ---------------------------------------------------------------------------
// mode
// ---------------------------------------------------------------------------
const PROJ = {
  rocket: new THREE.CylinderGeometry(0.07, 0.07, 0.6, 8),
  flame: new THREE.ConeGeometry(0.1, 0.5, 8),
  nade: new THREE.SphereGeometry(0.09, 10, 8),
  metal: new THREE.MeshLambertMaterial({ color: 0x4b5563 }),
  fire: new THREE.MeshBasicMaterial({ color: 0xffa31a }),
  green: new THREE.MeshLambertMaterial({ color: 0x3f6212 }),
};

const buildLootModel = (id) => buildConsumableMesh(id);

export class CalvanicoRoyaleMode {
  constructor({ engine, TEX, net, onFeed, onFinish, getPickaxeId, getLivery, isMobile }) {
    this.engine = engine;
    this.TEX = TEX;
    this.net = net;
    this.onFeed = onFeed || (() => {});
    this.onFinish = onFinish || (() => {});
    this.getPickaxeId = getPickaxeId || (() => 'pick');
    this.getLivery = getLivery || (() => null);
    this.isMobile = isMobile || (() => false);
    whenKits('people', 'gear', 'profs', 'weapons').catch(() => {});
    this.active = false;
  }

  // =========================================================
  // LIFECYCLE
  // =========================================================
  start({ initState, localCode, isSimHost }) {
    this.stop();
    this.active = true;
    this.init = initState;
    this.localId = localCode;
    this.isSimHost = !!isSimHost;
    this.quality = this.engine.qualityLevel || 'medium';
    this.seed = initState.seed >>> 0;
    this.teamSize = initState.teamSize || 1;
    this.ranked = !!initState.ranked;
    this.skill = ROYALE_BOT_SKILL[initState.botSkill] || ROYALE_BOT_SKILL.normal;
    this.rnd = mulberry32(this.seed ^ 0x1234567);
    this.t0 = performance.now();
    this.busStart = 5;
    const bus = initState.bus;
    this.busLen = Math.hypot(bus.bx - bus.ax, bus.bz - bus.az);
    this.busDur = this.busLen / ROYALE_MOVE.busSpeed;
    this.stormStart = this.busStart + this.busDur + 18;
    this.circles = computeStormCircles(this.seed);
    this.phaseTimes = [];
    let t = this.stormStart;
    for (const ph of STORM_PHASES) {
      this.phaseTimes.push({ waitStart: t, shrinkStart: t + ph.wait, shrinkEnd: t + ph.wait + ph.shrink });
      t += ph.wait + ph.shrink;
    }
    this.ended = false;
    this.finishSent = false;
    this.resultSent = false;
    this.lastStormTick = 0;
    this.lastStormPhaseAnnounced = -1;
    this.fxQueue = [];
    this.pendingEvents = [];
    this.killFeed = [];
    this.dmgNumbers = [];
    this.projectiles = [];
    this.teamsPlaced = new Map(); // team -> place
    this.nextDynId = 1;
    this.mapOpen = false;
    this.spectateId = null;
    this.input = { fwd: 0, str: 0, sprint: false, fire: false, ads: false, use: false };
    this.useHoldStart = 0;
    this.camYaw = 0;
    this.camPitch = -0.15;
    this.bloom = 0;
    this.recoil = 0;
    this.lastShotAt = 0;
    this.lastStateSentAt = 0;
    this.lastInvSentAt = 0;
    this.lastTickSentAt = 0;
    this.lastLootCullAt = 0;
    this.footDist = 0;
    this._camDist = 3;
    this.hitFlash = 0;
    this.dmgDirs = [];
    this.myKills = 0;

    this._setupScene();
    const how = { seed: this.seed, quality: this.quality, isMobile: this.isMobile() };
    this.world = new RoyaleIsland(how);
    this.engine.onContextRestored = () => {
      if (!this.world) return;
      const twin = new RoyaleIsland(how);
      this.world.batch.refill(twin.batch);
      twin.dispose();
    };
    this.engine.scene.add(this.world.group);
    // sky reflections for guns, armour and metal builds
    this._saved.env = this.engine.scene.environment;
    this.engine.scene.environment = this.world.makeEnv(this.engine.renderer) || this._saved.env;

    this.bus = buildRoyaleBus();
    this.world.group.add(this.bus);
    this.storm = buildStormWall();
    this.world.group.add(this.storm);
    this.fxGroup = new THREE.Group();
    this.world.group.add(this.fxGroup);
    this.fx = new RoyaleFx(this.fxGroup, { low: this.quality === 'potato' || this.quality === 'low' || this.isMobile() });
    this._initPlay();
    this._initBuild();
    this.lootGroup = new THREE.Group();
    this.world.group.add(this.lootGroup);

    this._createActors(initState.players || []);
    this._spawnLoot();
    this._buildHud();
    this._resetInventory();

    // models are prepared one per frame during the bus ride, so nothing is built in the middle of a fight
    const q = [];
    for (const id of new Set([...this.actors.values()].filter((a) => a.isAI).map((a) => a.entityId || 'gaudieri'))) q.push(() => getAnimatronicTemplates(id, this.TEX));
    q.push(() => buildChestMesh(), () => buildAmmoBoxMesh());
    for (const id of Object.keys(ROYALE_WEAPONS)) q.push(() => buildWeaponMesh(id));
    this._warm = q;
    weaponsReady().then(() => (this._hudDirty = true), () => {});

    const me = this.actors.get(this.localId);
    if (me) this.camYaw = Math.atan2(-(bus.bx - bus.ax), -(bus.bz - bus.az));

    if (this._netTicker) try { this._netTicker(); } catch {}
    this._netTicker = createUnthrottledTicker(() => this._netStep(), 50);
    this.onFeed(`🪂 CALVANICO ROYALE · ${ROYALE_TEAM_MODES[initState.teamMode]?.name || 'Solo'} · ${(initState.players || []).length} giocatori${this.ranked ? ' · RANKED' : ''}`, '#f5c518');
  }

  stop() {
    if (!this.active && !this.world) return;
    this.active = false;
    if (this._netTicker) {
      try { this._netTicker(); } catch {}
      this._netTicker = null;
    }
    this._stopEngine?.();
    if (this.world) {
      this.engine.scene.remove(this.world.group);
      try { this.builds?.dispose(); } catch {}
      try { this.world.dispose(); } catch {}
      this.world = null;
      this.engine.onContextRestored = null;
    }
    if (this.lights) for (const l of this.lights) this.engine.scene.remove(l), l.target && this.engine.scene.remove(l.target);
    this.lights = null;
    this._restoreScene();
    if (this.hudRoot) this.hudRoot.remove();
    this.hudRoot = null;
    if (this.actors) this.actors.clear();
    if (document.pointerLockElement) {
      try { document.exitPointerLock(); } catch {}
    }
  }

  promoteToSimHost(flag = true) {
    const was = this.isSimHost;
    this.isSimHost = !!flag;
    if (!this.isSimHost || was || !this.actors) return;
    // take over the bots where the previous host left them
    const now = performance.now();
    for (const a of this.actors.values()) {
      if (!a.isAI || a.ai) continue;
      a.ai = this._newBrain(a);
      a.ai.mag = a.wid ? ROYALE_WEAPONS[a.wid].mag : 0;
      a.ai.landedAt = now;
      a.ai.state = a.phase === 'ground' ? 'roam' : 'bus';
      a.ai.tx = a.x;
      a.ai.tz = a.z;
      a.tx = a.x;
      a.ty = a.y;
      a.tz = a.z;
    }
    let maxId = 0;
    for (const id of this.loot.keys()) if (id[0] === 'D') maxId = Math.max(maxId, parseInt(id.slice(1), 10) || 0);
    this.nextDynId = Math.max(this.nextDynId, maxId + 1000);
    this.lastTickSentAt = 0;
    for (const a of this.actors.values()) if (a.leftMatch && a.alive) this._eliminate(a, null, 'Abbandono', false, false);
  }

  _setupScene() {
    const e = this.engine;
    this._saved = {
      bg: e.scene.background,
      fog: e.scene.fog,
      fov: e.camera.fov,
      far: e.camera.far,
      near: e.camera.near,
      envI: e.scene.environmentIntensity,
      lobbyVis: e.lobbyGroup.visible,
      gameVis: e.gameGroup.visible,
      exposure: e.renderer.toneMappingExposure,
      bloom: e.bloomPass?.enabled,
    };
    if (e.bloomPass) e.bloomPass.enabled = false; // daylight: bloom only costs frames here
    e.lobbyGroup.visible = false;
    e.gameGroup.visible = false;
    if (e.liveryPreviewGroup) e.liveryPreviewGroup.visible = false;
    if (e.lobbyCarGroup) e.lobbyCarGroup.visible = false;
    e.scene.background = new THREE.Color(0xc9dae6);
    const mob = this.isMobile();
    // draw distance on the ground; from the bus / while gliding it opens up a little (see _updateView)
    this.viewDist = { potato: 230, low: 300, medium: mob ? 340 : 460, high: mob ? 420 : 680 }[this.quality] || 400;
    this._viewNow = this.viewDist;
    e.scene.fog = new THREE.Fog(0xc9dae6, this.viewDist * 0.35, this.viewDist);
    e.scene.environmentIntensity = 0.55;
    e.camera.fov = 72;
    e.camera.near = 0.12;
    e.camera.far = 1000;
    e.camera.updateProjectionMatrix();
    e.renderer.toneMappingExposure = 1.0;
    const hemi = new THREE.HemisphereLight(0xcfe0f4, 0x8f8676, 1.5);
    const sun = new THREE.DirectionalLight(0xffeccb, 2.9);
    sun.position.set(180, 260, 120);
    const shadows = e.renderer.shadowMap.enabled && this.quality === 'high' && !mob;
    sun.castShadow = shadows;
    if (shadows) {
      sun.shadow.mapSize.set(this.quality === 'high' ? 2048 : 1024, this.quality === 'high' ? 2048 : 1024);
      const s = sun.shadow.camera;
      s.left = -62;
      s.right = 62;
      s.top = 62;
      s.bottom = -62;
      s.near = 60;
      s.far = 560;
      // the shadow map is refreshed a few times per second, not every frame (see _updateView)
      this._shadowAuto = e.renderer.shadowMap.autoUpdate;
      e.renderer.shadowMap.autoUpdate = false;
      e.renderer.shadowMap.needsUpdate = true;
      sun.shadow.bias = -0.0006;
      sun.shadow.normalBias = 0.04;
    }
    e.scene.add(hemi, sun, sun.target);
    this.sun = sun;
    this.lights = [hemi, sun];
  }

  // the automatic quality changed in the middle of a match
  onQuality(level) {
    if (!this.active || !this.world || !this._saved) return;
    const e = this.engine;
    const mob = this.isMobile();
    this.quality = level;
    this.viewDist = { potato: 230, low: 300, medium: mob ? 340 : 460, high: mob ? 420 : 680 }[level] || 400;
    e.camera.far = 1000;
    e.camera.updateProjectionMatrix();
    if (e.bloomPass) e.bloomPass.enabled = false;
    if (this.sun && level !== 'high') this.sun.castShadow = false;
    this.fx.low = level === 'potato' || level === 'low' || mob;
    this.world.grassOff = level === 'potato' || level === 'low';
    this._cullAt = 0;
  }

  _restoreScene() {
    const e = this.engine;
    const s = this._saved;
    if (!s) return;
    e.scene.background = s.bg;
    e.scene.fog = s.fog;
    e.scene.environmentIntensity = s.envI;
    if (s.env !== undefined) e.scene.environment = s.env;
    e.camera.fov = s.fov;
    e.camera.far = s.far;
    e.camera.near = s.near;
    e.camera.updateProjectionMatrix();
    e.renderer.toneMappingExposure = s.exposure;
    if (this._shadowAuto !== undefined) {
      e.renderer.shadowMap.autoUpdate = this._shadowAuto;
      this._shadowAuto = undefined;
    }
    if (e.bloomPass && s.bloom !== undefined) e.bloomPass.enabled = s.bloom;
    e.lobbyGroup.visible = s.lobbyVis;
    e.gameGroup.visible = s.gameVis;
    this._saved = null;
  }

  elapsed(now = performance.now()) {
    return (now - this.t0) / 1000;
  }

  // =========================================================
  // ACTORS
  // =========================================================
  _createActors(list) {
    this.actors = new Map();
    const me = list.find((p) => p.id === this.localId);
    this.myTeam = me ? me.team : -1;
    for (const p of list) {
      const a = {
        id: p.id,
        name: p.name,
        isAI: !!p.isAI,
        entityId: p.entityId || null,
        skin: p.skin,
        custom: p.custom,
        team: p.team,
        x: 0, y: ROYALE_MOVE.busHeight, z: 0,
        vx: 0, vy: 0, vz: 0,
        yaw: 0, pitch: 0,
        hp: ROYALE_MAX_HP, sh: 0,
        alive: true, knocked: false, kHp: 100,
        phase: 'bus',
        wid: null, wr: 0,
        moving: false, crouch: false,
        kills: 0, place: 0,
        lastFireAt: 0,
        pick: p.isAI ? ['pick', 'wrench', 'ladle', 'broom'][Math.abs(hashStr(p.id)) % 4] : 'pick',
        mesh: null, lod: -1,
        tx: 0, ty: 0, tz: 0, tyaw: 0,
        lastSeenTick: 0,
        inv: null,
      };
      if (a.isAI && this.isSimHost) a.ai = this._newBrain(a);
      this.actors.set(a.id, a);
    }
    this.totalTeams = new Set(list.map((p) => p.team)).size;
  }

  _teammates(a) {
    const out = [];
    for (const b of this.actors.values()) if (b.team === a.team && b.id !== a.id) out.push(b);
    return out;
  }

  _ensureActorMesh(a, lod) {
    // lod 0 = near (animated), 1 = far (one static mesh), 2 = hidden.
    // Each version is built once and then only shown/hidden: rebuilding on every distance change caused hitches
    if (a.lod === lod) return lod === 2 ? null : a.mesh;
    if (a.mesh) a.mesh.visible = false;
    a.lod = lod;
    if (lod === 2) {
      a.mesh = null;
      return null;
    }
    a.lods = a.lods || [null, null];
    let L = a.lods[lod];
    if (!L) {
      const root = new THREE.Group();
      let rig = null;
      let poser = null;
      if (!bodiesReady(a.isAI)) {
        // models still on their way: try again in a moment
        a.lod = -1;
        a.mesh = null;
        return null;
      }
      if (a.isAI) {
        const t = getAnimatronicTemplates(a.entityId || 'gaudieri', this.TEX);
        const inner = lod === 0 ? cloneRig(t.near) : t.far.clone(true);
        inner.scale.setScalar(t.scale);
        root.add(inner);
        rig = lod === 0 ? rigFromNamed(inner) : null;
        if (rig) poser = makePoser(inner, rig, false);
      } else {
        const isMate = a.team === this.myTeam && a.id !== this.localId;
        const avatar = buildPlayerAvatar(this.TEX, a.name, a.skin, a.custom, isMate ? 0x38bdf8 : null, this.quality === 'potato' && a.id !== this.localId);
        root.add(avatar);
        rig = rigFromNamed(avatar);
        poser = makePoser(avatar, rig, true);
      }
      if (a.team === this.myTeam && a.id !== this.localId) {
        const tag = makeTag(a.name, TEAM_COLORS[0]);
        tag.position.y = 2.45;
        root.add(tag);
      }
      this.world.group.add(root);
      L = a.lods[lod] = { root, rig, poser, glider: null };
    }
    L.root.visible = true;
    a.mesh = L.root;
    a.rig = L.rig;
    a.poser = L.poser;
    a.L = L;
    return L.root;
  }

  _showGlider(a, on) {
    const L = a.L;
    if (!L || (!on && !L.glider)) return;
    if (!L.glider) {
      L.glider = buildGlider(a.isAI ? 0x7c3aed : a.team === this.myTeam ? 0x0ea5e9 : 0xef4444);
      L.glider.position.y = 0.6;
      L.root.add(L.glider);
    }
    L.glider.visible = on;
  }

  // =========================================================
  // LOOT
  // =========================================================
  _spawnLoot() {
    this.loot = new Map();
    const rnd = mulberry32(this.seed ^ 0xabcdef);
    let n = 0;
    for (const s of this.world.lootSpots) {
      if (rnd() > (s.indoor ? 0.82 : 0.6)) continue;
      const roll = rnd();
      const id = `L${n++}`;
      if (roll < 0.52) {
        const w = rollWeapon(rnd, 0);
        this._addLootLocal({ id, kind: 'weapon', wid: w.id, r: w.rarity, m: ROYALE_WEAPONS[w.id].mag || 0, x: s.x, y: s.y, z: s.z });
        const ammoT = ROYALE_WEAPONS[w.id].ammo;
        if (ammoT) this._addLootLocal({ id: `L${n++}`, kind: 'ammo', wid: ammoT, c: AMMO_TYPES[ammoT].pickup, x: s.x + 0.7, y: s.y, z: s.z + 0.3 });
      } else if (roll < 0.62) {
        const m = ROYALE_MAT_IDS[Math.floor(rnd() * 3)];
        this._addLootLocal({ id, kind: 'mat', wid: m, c: ROYALE_MATS[m].pickup, x: s.x, y: s.y, z: s.z });
      } else if (roll < 0.86) {
        const c = rollConsumable(rnd, 0);
        this._addLootLocal({ id, kind: 'item', wid: c.id, c: c.count, x: s.x, y: s.y, z: s.z });
      } else {
        const types = Object.keys(AMMO_TYPES).filter((k) => k !== 'rockets');
        const t = types[Math.floor(rnd() * types.length)];
        this._addLootLocal({ id, kind: 'ammo', wid: t, c: AMMO_TYPES[t].pickup, x: s.x, y: s.y, z: s.z });
      }
    }
    this.chests = this.world.chestSpots.map((c, i) => ({ id: `C${i}`, ...c, opened: false, mesh: null }));
    this.ammoBoxes = this.world.ammoBoxSpots.map((c, i) => ({ id: `A${i}`, ...c, opened: false, mesh: null }));
  }

  _addLootLocal(item) {
    if (this.loot.has(item.id)) return;
    item.mesh = null;
    this.loot.set(item.id, item);
  }

  _removeLootLocal(id) {
    const it = this.loot.get(id);
    if (!it) return null;
    if (it.mesh) it.mesh.parent && it.mesh.parent.remove(it.mesh);
    this.loot.delete(id);
    return it;
  }

  _lootLabel(it) {
    if (it.kind === 'weapon') return `${ROYALE_WEAPONS[it.wid]?.name || 'Arma'} · ${RARITIES[it.r]?.name || ''}`;
    if (it.kind === 'item') return `${ROYALE_CONSUMABLES[it.wid]?.name || 'Oggetto'} ×${it.c}`;
    if (it.kind === 'mat') return `${ROYALE_MATS[it.wid]?.name || 'Materiale'} ×${it.c}`;
    return `${AMMO_TYPES[it.wid]?.name || 'Munizioni'} ×${it.c}`;
  }

  _chestLoot(rnd, x, y, z, bias = 1) {
    const out = [];
    const w = rollWeapon(rnd, bias);
    out.push({ id: `D${this.nextDynId++}`, kind: 'weapon', wid: w.id, r: w.rarity, m: ROYALE_WEAPONS[w.id].mag || 0, x: x + 0.8, y, z });
    const c = rollConsumable(rnd, bias);
    out.push({ id: `D${this.nextDynId++}`, kind: 'item', wid: c.id, c: c.count, x: x - 0.8, y, z });
    const at = ROYALE_WEAPONS[w.id].ammo || 'light';
    const mt = ROYALE_MAT_IDS[Math.floor(rnd() * 3)];
    out.push({ id: `D${this.nextDynId++}`, kind: 'mat', wid: mt, c: 30, x: x - 0.1, y, z: z + 1.25 });
    out.push({ id: `D${this.nextDynId++}`, kind: 'ammo', wid: at, c: AMMO_TYPES[at].pickup, x, y, z: z + 0.8 });
    return out;
  }

  // =========================================================
  // INVENTORY (local)
  // =========================================================
  _resetInventory() {
    this.slots = new Array(ROYALE_INV_SLOTS).fill(null);
    this.ammo = { light: 0, medium: 0, heavy: 0, shells: 0, rockets: 0, arrows: 0 };
    this.mats = { wood: 0, stone: 0, metal: 0 };
    this.boostUntil = 0;
    this.sel = 0; // 0 = pickaxe, 1..5 slots
    this.reloadUntil = 0;
    this.useUntil = 0;
    this.useItem = null;
    this.nextFireAt = 0;
  }

  _selSlot() {
    return this.sel > 0 ? this.slots[this.sel - 1] : null;
  }

  _select(i) {
    if (this.buildMode) this.setBuildMode(false);
    if (this.editing) this._endEdit(false);
    if (i === this.sel) return;
    this.sel = clamp(i, 0, ROYALE_INV_SLOTS);
    this.pullAt = performance.now();
    this.reloadUntil = 0;
    this.useUntil = 0;
    this.useItem = null;
    this.input.ads = false;
    playRoyaleUiBlip(0);
    this._hudDirty = true;
  }

  _tryPickup(it) {
    const me = this.actors.get(this.localId);
    if (!me || !me.alive || me.knocked) return;
    if (it.kind === 'weapon') {
      let idx = this.slots.findIndex((s) => !s);
      if (idx < 0) {
        idx = this.sel > 0 ? this.sel - 1 : 0;
        this._dropSlot(idx);
      }
      this.slots[idx] = { kind: 'weapon', id: it.wid, r: it.r, mag: it.m ?? ROYALE_WEAPONS[it.wid].mag };
      this._select(idx + 1);
    } else if (it.kind === 'item') {
      const c = ROYALE_CONSUMABLES[it.wid];
      let left = it.c;
      for (const s of this.slots) {
        if (s && s.kind === 'item' && s.id === it.wid && s.count < c.stack) {
          const add = Math.min(left, c.stack - s.count);
          s.count += add;
          left -= add;
        }
      }
      while (left > 0) {
        let idx = this.slots.findIndex((s) => !s);
        if (idx < 0) {
          idx = this.sel > 0 ? this.sel - 1 : 0;
          this._dropSlot(idx);
        }
        const add = Math.min(left, c.stack);
        this.slots[idx] = { kind: 'item', id: it.wid, count: add };
        left -= add;
      }
      playItemPickup();
    } else if (it.kind === 'mat') {
      this.addMat(it.wid, it.c);
      playItemPickup();
    } else {
      this.ammo[it.wid] = Math.min(AMMO_TYPES[it.wid].stack, (this.ammo[it.wid] || 0) + it.c);
      playAmmoPickup();
    }
    this._hudDirty = true;
  }

  _dropSlot(idx) {
    const s = this.slots[idx];
    if (!s) return;
    this.slots[idx] = null;
    const me = this.actors.get(this.localId);
    const item = s.kind === 'weapon' ? { kind: 'weapon', wid: s.id, r: s.r, m: s.mag } : { kind: 'item', wid: s.id, c: s.count };
    this._sendAction({ k: 'drop', item, x: me.x - Math.sin(me.yaw) * 1.2, y: me.y, z: me.z - Math.cos(me.yaw) * 1.2 });
  }

  _invSummary() {
    const out = [];
    for (const s of this.slots) {
      if (!s) continue;
      if (s.kind === 'weapon') out.push(['w', s.id, s.r, s.mag]);
      else out.push(['i', s.id, s.count]);
    }
    for (const [k, v] of Object.entries(this.ammo)) if (v > 0) out.push(['a', k, Math.min(v, 120)]);
    for (const k of ROYALE_MAT_IDS) if (this.mats[k] > 0) out.push(['m', k, this.mats[k]]);
    return out;
  }

  // =========================================================
  // NETWORK
  // =========================================================
  _sendAction(a) {
    if (this.isSimHost) this._hostAction(this.localId, a);
    else this.net?.send({ type: 'ROY_ACTION', a });
  }

  _emit(ev) {
    // host: apply locally + broadcast
    this._applyEvent(ev);
    this.pendingEvents.push(ev);
  }

  _netStep() {
    if (!this.active) return;
    const now = performance.now();
    const me = this.actors?.get(this.localId);
    if (this.isSimHost) {
      if (now - this.lastTickSentAt >= 100) {
        this.lastTickSentAt = now;
        this._broadcastTick(now);
      }
    } else if (me && now - this.lastStateSentAt >= 50) {
      this.lastStateSentAt = now;
      const msg = {
        type: 'ROY_STATE',
        x: Math.round(me.x * 100) / 100,
        y: Math.round(me.y * 100) / 100,
        z: Math.round(me.z * 100) / 100,
        yw: Math.round(me.yaw * 1000) / 1000,
        ph: PHASE_CODE[me.phase] ?? 3,
        mv: me.moving ? 1 : 0,
        cr: me.crouch ? 1 : 0,
        w: me.heldKeyNet || '',
        pt: Math.round(this.camPitch * 100) / 100,
        ai: this.input.ads ? 1 : 0,
        fa: me.lastFireAt && now - me.lastFireAt < 400 ? 1 : 0,
        pk: this.getPickaxeId(),
      };
      if (now - this.lastInvSentAt > 1000) {
        this.lastInvSentAt = now;
        msg.inv = this._invSummary();
      }
      this.net?.send(msg);
    }
  }

  _broadcastTick(now) {
    const a = [];
    for (const b of this.actors.values()) {
      const flags = (b.alive ? 1 : 0) | (b.knocked ? 2 : 0) | (b.moving ? 4 : 0) | (b.crouch ? 8 : 0) | ((PHASE_CODE[b.phase] ?? 3) << 4);
      a.push([
        b.id,
        Math.round(b.x * 10) / 10,
        Math.round(b.y * 10) / 10,
        Math.round(b.z * 10) / 10,
        Math.round(b.yaw * 100) / 100,
        Math.round(b.hp),
        Math.round(b.sh),
        flags,
        b.isAI ? (b.wid ? `${b.wid}:${b.wr}` : '') : b.heldKeyNet || '',
        b.kills,
        b.isAI ? 0 : Math.round((b.id === this.localId ? this.camPitch : b.pitch || 0) * 50),
        (b.lastFireAt && now - b.lastFireAt < 400 ? 1 : 0) | ((b.id === this.localId ? this.input.ads : b.aiming) ? 2 : 0),
      ]);
    }
    const msg = { type: 'ROY_TICK', t: Math.round(now - this.t0), a, fx: this.fxQueue.splice(0, 60) };
    if (this.pendingEvents.length) msg.ev = this.pendingEvents.splice(0, this.pendingEvents.length);
    this.net?.send(msg);
  }

  handleNetworkMessage(msg) {
    if (!this.active) return false;
    const now = performance.now();
    if (msg.type === 'ROY_TICK') {
      if (this.isSimHost) return true;
      // clock sync (smooth)
      const target = now - msg.t;
      this.t0 = Math.abs(target - this.t0) > 1500 ? target : this.t0 + (target - this.t0) * 0.1;
      for (const ev of msg.ev || []) this._applyEvent(ev);
      for (const r of msg.a || []) {
        const b = this.actors.get(r[0]);
        if (!b) continue;
        const wasAlive = b.alive;
        b.hp = r[5];
        b.sh = r[6];
        b.alive = !!(r[7] & 1);
        b.knocked = !!(r[7] & 2);
        b.kills = r[9] || 0;
        if (b.id === this.localId) {
          if (wasAlive && !b.alive) this._onLocalEliminated();
          continue;
        }
        b.moving = !!(r[7] & 4);
        b.crouch = !!(r[7] & 8);
        b.phase = PHASE_NAME[(r[7] >> 4) & 3] || 'ground';
        b.tx = r[1];
        b.ty = r[2];
        b.tz = r[3];
        b.tyaw = r[4];
        if (!b.seen) {
          b.x = r[1];
          b.y = r[2];
          b.z = r[3];
          b.yaw = r[4];
          b.seen = true;
        }
        b.netHeld = r[8] || '';
        b.pitch = (r[10] || 0) / 50;
        b.aiming = !!((r[11] || 0) & 2);
        if (r[11] & 1 && now - (b.lastFireAt || 0) > 350) b.lastFireAt = now;
        if (b.isAI) {
          const [w, rr] = String(r[8] || '').split(':');
          b.wid = ROYALE_WEAPONS[w] ? w : null;
          b.wr = clamp(+rr || 0, 0, 4);
        }
      }
      for (const f of msg.fx || []) this._playFx(f);
      return true;
    }
    if (msg.type === 'ROY_STATE') {
      if (!this.isSimHost) return true;
      const b = this.actors.get(msg.from || msg.code);
      if (!b || b.isAI) return true;
      if (b.alive) {
        b.x = +msg.x || 0;
        b.y = +msg.y || 0;
        b.z = +msg.z || 0;
        b.tx = b.x;
        b.ty = b.y;
        b.tz = b.z;
        b.yaw = +msg.yw || 0;
        b.tyaw = b.yaw;
        b.phase = PHASE_NAME[msg.ph] || 'ground';
        b.moving = !!msg.mv;
        b.crouch = !!msg.cr;
        b.heldKeyNet = String(msg.w || '').slice(0, 48);
        b.pitch = clamp(+msg.pt || 0, -1.4, 1.4);
        b.aiming = !!msg.ai;
        if (msg.fa && now - (b.lastFireAt || 0) > 350) b.lastFireAt = now;
        b.netHeld = b.heldKeyNet;
        b.seen = true;
      }
      if (Array.isArray(msg.inv)) b.inv = msg.inv.slice(0, 16);
      return true;
    }
    if (msg.type === 'ROY_ACTION') {
      if (!this.isSimHost) return true;
      const from = msg.from || msg.code;
      if (this.actors.has(from) && msg.a && typeof msg.a === 'object') this._hostAction(from, msg.a);
      return true;
    }
    if (msg.type === 'ROY_FINISH') {
      if (!this.isSimHost) this._showFinish(msg.standings || [], msg.winnerTeam);
      return true;
    }
    return true;
  }

  // =========================================================
  // HOST: actions from players
  // =========================================================
  _hostAction(fromId, a) {
    const p = this.actors.get(fromId);
    if (!p) return;
    switch (a.k) {
      case 'hit': {
        const t = this.actors.get(a.t);
        if (!t || !t.alive || !p.alive || p.knocked) return;
        if (t.team === p.team && t.id !== p.id) return;
        const d = clamp(+a.d || 0, 0, 260);
        this._damage(t, d, p, a.w || '', !!a.hs);
        break;
      }
      case 'brk':
        if (p.alive) this._hostBreakHit(p, a);
        break;
      case 'bld':
        this._hostPlace(p, a);
        break;
      case 'bed':
        if (p.alive) this._hostEdit(p, a);
        break;
      case 'push': {
        const t = this.actors.get(a.t);
        if (t && t.alive && t.team !== p.team && Math.hypot(t.x - p.x, t.z - p.z) < 5) this._emit({ k: 'push', t: t.id, x: r2(clamp(+a.x || 0, -12, 12)), z: r2(clamp(+a.z || 0, -12, 12)), st: a.st ? 1 : 0 });
        break;
      }
      case 'drive':
        this._hostDrive(p, a.id);
        break;
      case 'exitcar':
        this._hostExitCar(p);
        break;
      case 'shotfx':
        this.fxQueue.push([+a.sx, +a.sy, +a.sz, +a.ex, +a.ey, +a.ez, String(a.c || 'ar').slice(0, 10), fromId]);
        if (fromId === this.localId) break;
        this._playFx([+a.sx, +a.sy, +a.sz, +a.ex, +a.ey, +a.ez, String(a.c || 'ar'), fromId]);
        break;
      case 'pick': {
        const it = this.loot.get(a.id);
        if (!it || !p.alive) return;
        if (Math.hypot(it.x - p.x, it.z - p.z) > 4.5) return;
        this._emit({ k: 'lootGone', id: a.id, by: fromId, it: this._lootWire(it) });
        break;
      }
      case 'chest': {
        const c = this.chests.find((cc) => cc.id === a.id);
        if (!c || c.opened) return;
        const rnd = mulberry32((this.seed + hashStr(c.id) + this.nextDynId) >>> 0);
        const items = this._chestLoot(rnd, c.x, c.y, c.z, 1).map((i) => this._lootWire(i));
        this._emit({ k: 'chest', id: c.id, items });
        break;
      }
      case 'abox': {
        const c = this.ammoBoxes.find((cc) => cc.id === a.id);
        if (!c || c.opened) return;
        const rnd = mulberry32((this.seed + hashStr(c.id)) >>> 0);
        const types = ['light', 'medium', 'heavy', 'shells'];
        const items = [];
        for (let i = 0; i < 2; i++) {
          const t = types[Math.floor(rnd() * types.length)];
          items.push({ id: `D${this.nextDynId++}`, kind: 'ammo', wid: t, c: AMMO_TYPES[t].pickup * 2, x: c.x + (i - 0.5), y: c.y, z: c.z + 0.6 });
        }
        if (rnd() < 0.3) items.push({ id: `D${this.nextDynId++}`, kind: 'ammo', wid: 'rockets', c: 3, x: c.x, y: c.y, z: c.z - 0.6 });
        this._emit({ k: 'abox', id: c.id, items });
        break;
      }
      case 'drop': {
        const it = a.item || {};
        const kind = ['weapon', 'item', 'ammo', 'mat'].includes(it.kind) ? it.kind : null;
        if (!kind) return;
        const item = { id: `D${this.nextDynId++}`, kind, wid: String(it.wid || ''), r: clamp(+it.r || 0, 0, 4), m: +it.m || 0, c: clamp(+it.c || 1, 1, 999), x: +a.x, y: +a.y, z: +a.z };
        this._emit({ k: 'lootAdd', items: [this._lootWire(item)] });
        break;
      }
      case 'use': {
        if (!p.alive || p.knocked) return;
        const res = applyConsumable(a.item, p.hp, p.sh);
        const bag = ROYALE_CONSUMABLES[a.item];
        if (bag?.team) for (const m of this._teammates(p)) if (m.alive && !m.knocked && Math.hypot(m.x - p.x, m.z - p.z) < bag.team) {
          m.hp = 100;
          m.sh = Math.min(100, m.sh + 50);
        }
        if (res) {
          p.hp = res.hp;
          p.sh = res.sh;
        }
        break;
      }
      case 'rocket':
        this._emit({ k: 'proj', t: 'rocket', id: `P${this.nextDynId++}`, by: fromId, x: +a.x, y: +a.y, z: +a.z, vx: +a.dx * 70, vy: +a.dy * 70, vz: +a.dz * 70, r: clamp(+a.r || 3, 0, 4) });
        break;
      case 'nade':
        this._emit({ k: 'proj', t: ['flashbang', 'emp', 'decoy', 'trap'].includes(a.t) ? a.t : 'nade', id: `P${this.nextDynId++}`, by: fromId, x: +a.x, y: +a.y, z: +a.z, vx: +a.vx, vy: +a.vy, vz: +a.vz, r: 1 });
        break;
      case 'revive': {
        const t = this.actors.get(a.t);
        if (!t || !t.knocked || !t.alive || t.team !== p.team || !p.alive || p.knocked) return;
        if (Math.hypot(t.x - p.x, t.z - p.z) > 3.5) return;
        t.knocked = false;
        t.hp = 30;
        t.sh = 0;
        this._emit({ k: 'revived', t: t.id, by: p.id });
        break;
      }
      case 'exitBus':
        if (p.phase === 'bus') p.phase = 'fall';
        break;
      default:
    }
  }

  _lootWire(i) {
    return { id: i.id, kind: i.kind, wid: i.wid, r: i.r || 0, m: i.m || 0, c: i.c || 0, x: Math.round(i.x * 100) / 100, y: Math.round(i.y * 100) / 100, z: Math.round(i.z * 100) / 100 };
  }

  // =========================================================
  // EVENTS (applied on every client, host included)
  // =========================================================
  _applyEvent(ev) {
    switch (ev.k) {
      case 'lootGone': {
        const it = this._removeLootLocal(ev.id) || ev.it;
        if (ev.by === this.localId && it) this._tryPickup(it);
        if (this.isSimHost && ev.by !== this.localId) {
          const b = this.actors.get(ev.by);
          if (b && b.ai && it) this._botTakeLoot(b, it);
        }
        break;
      }
      case 'lootAdd':
        for (const i of ev.items || []) this._addLootLocal({ ...i });
        break;
      case 'chest': {
        const c = this.chests.find((cc) => cc.id === ev.id);
        if (c) {
          c.opened = true;
          if (c.mesh) {
            c.mesh.userData.openedAt = performance.now();
            if (c.mesh.userData.glow) c.mesh.userData.glow.visible = false;
          }
          this._sparkleAt(c.x, c.y + 0.6, c.z, 0xfde047);
          if (this._near(c.x, c.z, 40)) playTone(1046, 0.25, 'triangle', 0.08), playTone(1568, 0.35, 'sine', 0.06);
        }
        for (const i of ev.items || []) this._addLootLocal({ ...i });
        break;
      }
      case 'abox': {
        const c = this.ammoBoxes.find((cc) => cc.id === ev.id);
        if (c) {
          c.opened = true;
          if (c.mesh) c.mesh.visible = false;
        }
        for (const i of ev.items || []) this._addLootLocal({ ...i });
        break;
      }
      case 'dmg': {
        if (ev.by === this.localId && ev.t !== this.localId) {
          this._spawnDmgNumber(ev.t, ev.d, ev.hs, ev.s);
        }
        if (ev.t === this.localId) {
          const src = this.actors.get(ev.by);
          this.shake = Math.min(1, (this.shake || 0) + 0.35);
          if (src) this.dmgDirs.push({ x: src.x, z: src.z, until: performance.now() + 1200 });
          this.hitFlash = 1;
        }
        break;
      }
      case 'elim': {
        const v = this.actors.get(ev.v);
        const by = this.actors.get(ev.by);
        if (v) {
          if (!ev.knock) {
            v.alive = false;
            v.knocked = false;
          } else v.knocked = true;
        }
        this._pushKill(by, v, ev.w, ev.knock, ev.storm);
        if (ev.by === this.localId && ev.v !== this.localId && !ev.knock) {
          this.myKills++;
          this._banner(`ELIMINATO ${v ? v.name : ''}`, '#f5c518', 1600);
          playTone(660, 0.12, 'square', 0.08);
          setTimeout(() => playTone(990, 0.2, 'square', 0.08), 90);
        }
        if (ev.v === this.localId && !ev.knock) this._onLocalEliminated(by);
        if (ev.v === this.localId && ev.knock) this._banner('SEI A TERRA! Striscia via o aspetta un compagno', '#ef4444', 2600);
        break;
      }
      case 'revived': {
        const t = this.actors.get(ev.t);
        if (t) t.knocked = false;
        if (ev.t === this.localId) this._banner('RIANIMATO!', '#22c55e', 1500);
        break;
      }
      case 'proj':
        this._spawnProjectile(ev);
        break;
      case 'boom':
        this._explosionFx(ev.x, ev.y, ev.z, ev.s || 4.8);
        this.radar.push('boom', `b${Math.round(ev.x)}`, ev.x, ev.y, ev.z, this._listener(), performance.now());
        break;
      case 'bld':
        this._applyBuild(ev);
        break;
      case 'bhit':
        this._applyBuildHit(ev);
        break;
      case 'bgone':
        this._applyBuildGone(ev);
        break;
      case 'bed':
        this._applyBuildEdit(ev);
        break;
      case 'push': {
        const t = this.actors.get(ev.t);
        if (t) {
          if (ev.st) t.stunUntil = performance.now() + 1600;
          if (t.id === this.localId || t.ai) {
            t.vx += ev.x;
            t.vz += ev.z;
          }
        }
        break;
      }
      case 'effect':
        this._applyEffect(ev);
        break;
      case 'broken':
        if (this.isSimHost) this._supportAt = performance.now() + 150;
        this._applyBroken(ev.ids || []);
        break;
      case 'carin':
        this._applyCarIn(ev);
        break;
      case 'carout':
        this._applyCarOut(ev);
        break;
      case 'carboom':
        this._applyCarBoom(ev);
        break;
      case 'carhp': {
        const v = this.vehicles.get(ev.id);
        if (v && !this.isSimHost) v.hp = ev.hp;
        break;
      }
      case 'teamOut':
        this.teamsPlaced.set(ev.team, ev.place);
        if (ev.team === this.myTeam) this._onTeamOut(ev.place);
        break;
      default:
    }
  }

  // =========================================================
  // HOST: damage, eliminations, placements
  // =========================================================
  _damage(t, dmg, by, weapon, headshot, isStorm = false) {
    if (!t.alive || dmg <= 0 || this.ended) return;
    if (t.phase === 'bus') return;
    if (t.knocked) {
      t.kHp -= dmg;
      if (t.kHp <= 0) this._eliminate(t, by, weapon, false, isStorm);
      return;
    }
    const sh0 = t.sh;
    const r = applyDamage(t.hp, t.sh, dmg);
    t.hp = r.hp;
    t.sh = r.sh;
    t.lastHitBy = by ? by.id : t.lastHitBy;
    t.lastHitAt = performance.now();
    if (t.ai && by && by.id !== t.id) {
      t.ai.threat = by.id;
      t.ai.threatAt = performance.now();
      this._botDefend(t, by, performance.now());
    }
    if (!isStorm && by && (!t.isAI || !by.isAI)) {
      this._emit({ k: 'dmg', t: t.id, by: by.id, d: Math.round(dmg), hs: headshot ? 1 : 0, s: sh0 > 0 ? 1 : 0 });
    }
    if (t.hp <= 0) {
      const mates = this._teammates(t).filter((m) => m.alive && !m.knocked);
      if (this.teamSize > 1 && mates.length > 0) {
        t.knocked = true;
        t.kHp = 100;
        t.hp = 1;
        t.sh = 0;
        this._emit({ k: 'elim', v: t.id, by: by ? by.id : '', w: weapon, knock: 1, storm: isStorm ? 1 : 0 });
        if (t.ai) t.ai.state = 'crawl';
      } else {
        this._eliminate(t, by, weapon, false, isStorm);
      }
    }
  }

  _eliminate(t, by, weapon, knock, isStorm) {
    if (!t.alive) return;
    t.alive = false;
    t.knocked = false;
    t.hp = 0;
    t.sh = 0;
    if (by && by.id !== t.id) by.kills++;
    this._emit({ k: 'elim', v: t.id, by: by ? by.id : '', w: weapon || '', storm: isStorm ? 1 : 0 });
    this._dropDeathLoot(t);
    // if the whole team is down, knocked mates die too and the team is placed
    const mates = this._teammates(t);
    const anyUp = mates.some((m) => m.alive && !m.knocked);
    if (!anyUp) {
      for (const m of mates) if (m.alive) this._eliminate(m, by, weapon, false, isStorm);
      if (!this.teamsPlaced.has(t.team)) {
        const aliveTeams = new Set();
        for (const b of this.actors.values()) if (b.alive) aliveTeams.add(b.team);
        const place = aliveTeams.size + 1;
        this._emit({ k: 'teamOut', team: t.team, place });
      }
    }
    this._checkEnd();
  }

  _dropDeathLoot(t) {
    const items = [];
    const rnd = mulberry32((this.seed + hashStr(t.id) + this.nextDynId) >>> 0);
    const push = (o, i) => items.push({ id: `D${this.nextDynId++}`, x: t.x + Math.cos(i * 1.3) * 1.1, y: t.y, z: t.z + Math.sin(i * 1.3) * 1.1, ...o });
    if (t.isAI) {
      if (t.wid) push({ kind: 'weapon', wid: t.wid, r: t.wr, m: ROYALE_WEAPONS[t.wid].mag || 0 }, 0);
      push({ kind: 'mat', wid: ROYALE_MAT_IDS[Math.floor(rnd() * 3)], c: 30 + Math.floor(rnd() * 5) * 10 }, 4);
      if (t.wid && ROYALE_WEAPONS[t.wid].ammo) push({ kind: 'ammo', wid: ROYALE_WEAPONS[t.wid].ammo, c: AMMO_TYPES[ROYALE_WEAPONS[t.wid].ammo].pickup }, 1);
      const c = rollConsumable(rnd, 0);
      push({ kind: 'item', wid: c.id, c: c.count }, 2);
      if (rnd() < 0.4) push({ kind: 'item', wid: 'minishield', c: 2 }, 3);
    } else if (Array.isArray(t.inv)) {
      t.inv.forEach((e, i) => {
        if (e[0] === 'w' && ROYALE_WEAPONS[e[1]]) push({ kind: 'weapon', wid: e[1], r: clamp(+e[2] || 0, 0, 4), m: +e[3] || 0 }, i);
        else if (e[0] === 'i' && ROYALE_CONSUMABLES[e[1]]) push({ kind: 'item', wid: e[1], c: clamp(+e[2] || 1, 1, 30) }, i);
        else if (e[0] === 'm' && ROYALE_MATS[e[1]]) push({ kind: 'mat', wid: e[1], c: clamp(+e[2] || 1, 1, ROYALE_MAT_CAP) }, i);
        else if (e[0] === 'a' && AMMO_TYPES[e[1]]) push({ kind: 'ammo', wid: e[1], c: clamp(+e[2] || 1, 1, 120) }, i);
      });
    }
    if (items.length) this._emit({ k: 'lootAdd', items: items.map((i) => this._lootWire(i)) });
  }

  _checkEnd() {
    if (this.ended || !this.isSimHost) return;
    const aliveTeams = new Set();
    for (const b of this.actors.values()) if (b.alive) aliveTeams.add(b.team);
    if (aliveTeams.size <= 1) {
      this.ended = true;
      const winnerTeam = aliveTeams.size ? [...aliveTeams][0] : -1;
      if (winnerTeam >= 0 && !this.teamsPlaced.has(winnerTeam)) this._emit({ k: 'teamOut', team: winnerTeam, place: 1 });
      const standings = this._standings();
      setTimeout(() => {
        this._broadcastTick(performance.now());
        this.net?.send({ type: 'ROY_FINISH', standings, winnerTeam });
        this._showFinish(standings, winnerTeam);
      }, 600);
    }
  }

  _standings() {
    const out = [];
    for (const b of this.actors.values()) {
      out.push([b.id, b.name, this.teamsPlaced.get(b.team) || 1, b.kills, b.team, b.isAI ? 1 : 0]);
    }
    out.sort((a, b) => a[2] - b[2] || b[3] - a[3]);
    return out.slice(0, 100);
  }

  // =========================================================
  // STORM
  // =========================================================
  stormState(t) {
    if (t < this.stormStart) {
      return { cur: { x: 0, z: 0, r: STORM_START_RADIUS }, next: this.circles[0], phase: -1, stage: 'pre', endsIn: this.stormStart + STORM_PHASES[0].wait - t, dps: 0 };
    }
    for (let i = 0; i < STORM_PHASES.length; i++) {
      const pt = this.phaseTimes[i];
      const prev = i === 0 ? { x: 0, z: 0, r: STORM_START_RADIUS } : this.circles[i - 1];
      const nxt = this.circles[i];
      if (t < pt.shrinkStart) return { cur: prev, next: nxt, phase: i, stage: 'wait', endsIn: pt.shrinkStart - t, dps: STORM_PHASES[i].dps };
      if (t < pt.shrinkEnd) {
        const k = (t - pt.shrinkStart) / (pt.shrinkEnd - pt.shrinkStart);
        return {
          cur: { x: prev.x + (nxt.x - prev.x) * k, z: prev.z + (nxt.z - prev.z) * k, r: prev.r + (nxt.r - prev.r) * k },
          next: nxt,
          phase: i,
          stage: 'shrink',
          endsIn: pt.shrinkEnd - t,
          dps: STORM_PHASES[i].dps,
        };
      }
    }
    const last = this.circles[this.circles.length - 1];
    return { cur: last, next: last, phase: STORM_PHASES.length, stage: 'final', endsIn: 0, dps: 15 };
  }

  // =========================================================
  // INPUT
  // =========================================================
  onMouseMove(dx, dy, touch = false) {
    if (!this.active || this.mapOpen) return;
    const me = this.actors.get(this.localId);
    const L = lookSettings();
    let sens = getLookSens('royale', touch) * (this._isScoped() ? L.scope : this.input.ads ? L.ads : 1);
    if (touch) sens *= touchBoost(dx, dy);
    this.camYaw -= dx * sens;
    this.camPitch = clamp(this.camPitch - dy * sens * (L.invert ? -1 : 1), -1.35, 1.2);
    this._carLookAt = performance.now();
    if (me && me.phase === 'ground') me.yaw = this.camYaw;
  }

  onLookDelta(dx, dy) {
    this.onMouseMove(dx, dy, true);
  }

  onMouseDown(btn) {
    if (!this.active) return;
    if (this.mapOpen) return;
    if (btn === 0) this._fireDown();
    if (btn === 2 && this.editing) return this.resetEdit();
    if (btn === 2 && this.buildMode) return this._nextMat();
    if (btn === 2) this.input.ads = !this._isUsingItem() && !!this._selSlot()?.kind && this._selSlot().kind === 'weapon';
  }

  onMouseUp(btn) {
    if (btn === 0) this.input.fire = false;
    if (btn === 2) this.input.ads = false;
  }

  onWheel(dir) {
    if (!this.active || this.editing) return;
    if (this.buildMode) {
      const i = BUILD_PIECES.findIndex((b) => b.t === this.buildPiece);
      this.setBuildMode(true, BUILD_PIECES[(i + (dir > 0 ? 1 : 3)) % 4].t);
      return;
    }
    let i = this.sel;
    for (let k = 0; k < 6; k++) {
      i = (i + (dir > 0 ? 1 : -1) + 6) % 6;
      if (i === 0 || this.slots[i - 1]) break;
    }
    this._select(i);
  }

  onKey(code, down) {
    if (!this.active) return false;
    const me = this.actors.get(this.localId);
    if (down) {
      if (code === 'KeyM') {
        this.mapOpen = !this.mapOpen;
        this._hudDirty = true;
        return true;
      }
      if (code === 'Space') {
        if (me && me.veh) this.input.brake = true;
        else this._jump();
        return true;
      }
      if (code === 'KeyN') {
        this.toggleVisualSound();
        return true;
      }
      if (code === 'KeyQ') {
        this.setBuildMode(!this.buildMode);
        return true;
      }
      const bp = BUILD_PIECES.find((b) => `Key${b.key}` === code);
      if (bp && !this.editing) {
        this.setBuildMode(true, bp.t);
        return true;
      }
      if (code === 'KeyG') {
        this.toggleEdit();
        return true;
      }
      if (code === 'KeyF') {
        this._select(0);
        return true;
      }
      if (/^Digit[1-5]$/.test(code)) {
        this._select(+code.slice(5));
        return true;
      }
      if (code === 'KeyR') {
        this._reload();
        return true;
      }
      if (code === 'ControlLeft' || code === 'KeyB') {
        if (me && me.phase === 'ground') me.crouch = !me.crouch;
        return true;
      }
      if (code === 'KeyE') {
        this.input.use = true;
        this.useHoldStart = performance.now();
        this._interact(true);
        return true;
      }
      if (code === 'KeyT') {
        if (this.sel > 0 && this.slots[this.sel - 1]) {
          this._dropSlot(this.sel - 1);
          this._hudDirty = true;
        }
        return true;
      }
      if (code === 'Tab') {
        this.spectateNext();
        return true;
      }
    } else if (code === 'KeyE') {
      this.input.use = false;
      this.reviveTarget = null;
    } else if (code === 'Space') this.input.brake = false;
    return false;
  }

  // mobile buttons
  _lowAmmo() {
    const s = this._selSlot();
    if (!s || s.kind !== 'weapon' || this.reloadUntil) return false;
    const m = ROYALE_WEAPONS[s.id]?.mag;
    return !!m && (s.mag ?? m) <= Math.ceil(m * 0.25);
  }

  touchAction(name, down = true) {
    if (name === 'fire') return down ? this._fireDown() : (this.input.fire = false);
    if (name === 'use') return this.onKey('KeyE', down);
    if (name === 'jump' && down) return this._jump();
    if (name === 'brake') return (this.input.brake = down);
    if (name === 'reload' && down) return this._reload();
    if (name === 'crouch' && down) return this.onKey('KeyB', true);
    if (name === 'build' && down) return this.setBuildMode(!this.buildMode);
    if (name === 'edit' && down) return this.toggleEdit();
    if (name === 'resetedit' && down) return this.resetEdit();
    if (name === 'mat' && down) return this._nextMat();
    if (name.startsWith('piece:') && down) {
      // like on console: one tap picks the piece and puts it down
      this.setBuildMode(true, name.slice(6));
      this._tapPlace = this.buildMode; // a tap shorter than a frame still counts
      return (this.input.fire = true);
    }
    if (name.startsWith('piece:')) return (this.input.fire = false);
    if (name === 'drop' && down) return this.onKey('KeyT', true);
    if (name === 'map' && down) return this.onKey('KeyM', true);
    if (name === 'ads' && down) this.input.ads = !this.input.ads;
    return null;
  }

  _fireDown() {
    const me = this.actors.get(this.localId);
    if (!me || !me.alive) return;
    if (me.phase === 'bus') return this._jump();
    this.input.fire = true;
    this._tapPlace = this.buildMode;
    if (this.buildMode || this.editing) return;
    const s = this._selSlot();
    if (s && s.kind === 'item') {
      const c = ROYALE_CONSUMABLES[s.id];
      if (c.throwable) {
        this._throwGrenade(s.id);
        this.input.fire = false;
      } else if (!this.useUntil) {
        if (!applyConsumable(s.id, me.hp, me.sh)) {
          this._banner(c.hp && !c.sh ? 'Salute già al massimo' : 'Scudo già al massimo', '#94a3b8', 1100);
          this.input.fire = false;
          return;
        }
        this.useUntil = performance.now() + c.use * 1000;
        this.useStart = performance.now();
        this.useItem = s.id;
        if (c.hp) playMedkitUse();
        else playTone(520, 0.4, 'sine', 0.05);
      }
    }
  }

  _jump() {
    const me = this.actors.get(this.localId);
    if (!me || !me.alive) return;
    const t = this.elapsed();
    if (me.phase === 'bus') {
      if (t < this.busStart + 2.5) {
        this._banner('Le porte si aprono tra un attimo…', '#fbbf24', 900);
        return;
      }
      this._exitBus(me);
      return;
    }
    if (me.phase === 'fall') {
      const g = this.world.groundAt(me.x, me.z, me.y);
      if (me.y - g < 160) {
        me.phase = 'glide';
        playTone(220, 0.25, 'sawtooth', 0.05);
      }
      return;
    }
    if (me.veh) return;
    if (me.phase === 'ground' && me.onGround && !me.knocked) {
      me.vy = ROYALE_MOVE.jumpVel;
      me.onGround = false;
      me.crouch = false;
    }
  }

  _exitBus(me) {
    const bp = this._busPos(this.elapsed());
    me.phase = 'fall';
    me.x = bp.x;
    me.z = bp.z;
    me.y = ROYALE_MOVE.busHeight - 4;
    me.vx = bp.dx * 10;
    me.vz = bp.dz * 10;
    playTone(300, 0.3, 'sawtooth', 0.04);
    this._sendAction({ k: 'exitBus' });
  }

  _busPos(t) {
    const b = this.init.bus;
    const k = clamp((t - this.busStart) / this.busDur, 0, 1);
    const dx = (b.bx - b.ax) / this.busLen;
    const dz = (b.bz - b.az) / this.busLen;
    return { x: b.ax + (b.bx - b.ax) * k, z: b.az + (b.bz - b.az) * k, k, dx, dz };
  }

  _isUsingItem() {
    return !!this.useUntil;
  }

  _isScoped() {
    const s = this._selSlot();
    return this.input.ads && s && s.kind === 'weapon' && ROYALE_WEAPONS[s.id].scope;
  }

  _reload() {
    const s = this._selSlot();
    if (!s || s.kind !== 'weapon' || this.reloadUntil) return;
    const w = ROYALE_WEAPONS[s.id];
    if (w.melee || s.mag >= w.mag) return;
    if ((this.ammo[w.ammo] || 0) <= 0) {
      this._banner(`Niente ${AMMO_TYPES[w.ammo].name.toLowerCase()}!`, '#f87171', 1000);
      return;
    }
    this.reloadUntil = performance.now() + w.reload[s.r] * 1000;
    this.reloadStart = performance.now();
    playTone(330, 0.08, 'square', 0.04);
  }

  _interact(pressed) {
    const me = this.actors.get(this.localId);
    if (!me || !me.alive || me.knocked || me.phase !== 'ground') return;
    if (me.veh) {
      this._sendAction({ k: 'exitcar' });
      return;
    }
    const tgt = this._interactTarget(me);
    if (!tgt) return;
    if (tgt.type === 'car') this._sendAction({ k: 'drive', id: tgt.id });
    else if (tgt.type === 'loot') this._sendAction({ k: 'pick', id: tgt.it.id });
    else if (tgt.type === 'chest') this._sendAction({ k: 'chest', id: tgt.c.id });
    else if (tgt.type === 'abox') this._sendAction({ k: 'abox', id: tgt.c.id });
    else if (tgt.type === 'revive' && pressed) {
      this.reviveTarget = tgt.a.id;
      this.reviveStart = performance.now();
    }
  }

  // the prompt only needs a fresh answer a few times per second
  _interactCached(me, now) {
    if (!this._itAt || now - this._itAt > 80) {
      this._itAt = now;
      this._it = this._interactTarget(me);
    }
    return this._it;
  }

  _interactTarget(me) {
    let best = null;
    let bestD = 2.4;
    const fx = -Math.sin(this.camYaw);
    const fz = -Math.cos(this.camYaw);
    const score = (x, y, z) => {
      const dx = x - me.x;
      const dz = z - me.z;
      const d = Math.hypot(dx, dz);
      if (Math.abs(y - me.y) > 1.8) return 99;
      const facing = d > 0.01 ? (dx * fx + dz * fz) / d : 1;
      return d - facing * 0.6;
    };
    for (const it of this.loot.values()) {
      if (Math.abs(it.x - me.x) > 3 || Math.abs(it.z - me.z) > 3) continue;
      const s = score(it.x, it.y, it.z);
      if (s < bestD) {
        bestD = s;
        best = { type: 'loot', it };
      }
    }
    for (const c of this.chests) {
      if (c.opened || Math.abs(c.x - me.x) > 3 || Math.abs(c.z - me.z) > 3) continue;
      const s = score(c.x, c.y, c.z) - 0.3;
      if (s < bestD) {
        bestD = s;
        best = { type: 'chest', c };
      }
    }
    for (const c of this.ammoBoxes) {
      if (c.opened || Math.abs(c.x - me.x) > 3 || Math.abs(c.z - me.z) > 3) continue;
      const s = score(c.x, c.y, c.z) - 0.2;
      if (s < bestD) {
        bestD = s;
        best = { type: 'abox', c };
      }
    }
    for (const a of this.actors.values()) {
      if (a.id === me.id || !a.knocked || !a.alive || a.team !== me.team) continue;
      const s = score(a.x, a.y, a.z) - 0.5;
      if (s < bestD + 0.5) {
        bestD = s;
        best = { type: 'revive', a };
      }
    }
    if (!best) {
      const c = this._carNear(me);
      if (c) return { type: 'car', id: c.id, name: c.name };
    }
    return best;
  }

  // =========================================================
  // UPDATE
  // =========================================================
  update(now, dt, keys, mobileMove) {
    if (!this.active || !this.world) return;
    dt = Math.min(dt, 0.05);
    const t = this.elapsed(now);
    const me = this.actors.get(this.localId);

    // movement input
    if (mobileMove && (mobileMove.mag > 0.02)) {
      this.input.fwd = mobileMove.forward;
      this.input.str = mobileMove.strafe;
      this.input.sprint = !!mobileMove.sprint;
    } else {
      this.input.fwd = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
      this.input.str = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
      this.input.sprint = !!(keys.ShiftLeft || keys.ShiftRight);
    }

    if (me) this._stepLocal(me, now, dt, t);
    if (this.isSimHost) this._hostStep(now, dt, t);
    this._stepRemoteActors(now, dt);
    this._stepProjectiles(now, dt);
    this._stepBuild(me, now);
    this.builds.update(now, this.engine.camera.position);
    this._stepWeak(now);
    this._stepVehicles(now, dt);
    this._stepSounds(now, me);
    this._updateBus(t, dt);
    this._updateStormVisual(t, now);
    this._updateLootVisuals(now, me);
    this._updateActorVisuals(now, dt);
    this._updateFx(now, dt);
    if (this._warm?.length) this._warm.shift()();
    this._updateCamera(me, now, dt, t);
    this._updateView(now, dt, me);
    this._renderHud(now, t, me);
  }

  // Draw distance, chunk culling and shadow refresh
  _updateView(now, dt, me) {
    const e = this.engine;
    const c = e.camera.position;
    this.world.update(now, dt, c);
    const high = Math.max(0, Math.min(1, (c.y - terrainHeight(c.x, c.z) - 25) / 120));
    const want = this.viewDist * (1 + high * (this.quality === 'potato' ? 0.5 : 0.9));
    this._viewNow += (want - this._viewNow) * Math.min(1, dt * 1.5);
    const v = this._viewNow;
    e.scene.fog.near = v * 0.38;
    e.scene.fog.far = v;
    if (!this._cullAt || now - this._cullAt > 120) {
      this._cullAt = now;
      this.world.cull(c, v, this.viewDist * (high > 0.4 ? 0.12 : 0.3));
    }
    if (this.sun) {
      const sh = this.sun.castShadow;
      if (!sh || !this._shAt || now - this._shAt > 90) {
        this._shAt = now;
        // snap to whole shadow texels so edges do not crawl
        const k = 124 / 2048;
        const x = Math.round(c.x / k) * k;
        const z = Math.round(c.z / k) * k;
        this.sun.position.set(x + 180, c.y + 260, z + 120);
        this.sun.target.position.set(x, c.y - 4, z);
        this.sun.target.updateMatrixWorld();
        if (sh) e.renderer.shadowMap.needsUpdate = true;
      }
    }
  }

  _stepLocal(me, now, dt, t) {
    if (!me.alive) return;
    const M = ROYALE_MOVE;
    if (me.phase === 'bus') {
      const bp = this._busPos(t);
      me.x = bp.x;
      me.z = bp.z;
      me.y = M.busHeight;
      if (bp.k >= 0.985) this._exitBus(me);
      return;
    }
    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    let wx = -sinY * this.input.fwd + cosY * this.input.str;
    let wz = -cosY * this.input.fwd - sinY * this.input.str;
    const wl = Math.hypot(wx, wz);
    if (wl > 1) {
      wx /= wl;
      wz /= wl;
    }
    if (me.phase === 'fall' || me.phase === 'glide') {
      const g = this.world.groundAt(me.x, me.z, me.y);
      const gliding = me.phase === 'glide';
      const steer = gliding ? M.gliderSpeed : M.fallSteer;
      me.vx += (wx * steer - me.vx) * Math.min(1, dt * 1.6);
      me.vz += (wz * steer - me.vz) * Math.min(1, dt * 1.6);
      const diving = !gliding && this.input.fwd > 0.5 && this.camPitch < -0.6;
      const vyT = gliding ? -M.gliderSink : -(diving ? M.diveSpeed : M.fallSpeed);
      me.vy += (vyT - me.vy) * Math.min(1, dt * 2);
      me.x += me.vx * dt;
      me.z += me.vz * dt;
      me.y += me.vy * dt;
      me.yaw = this.camYaw;
      if (!gliding && me.y - g < M.autoGliderAt) {
        me.phase = 'glide';
        playTone(220, 0.25, 'sawtooth', 0.05);
      }
      const col = this.world.collide(me.x, me.z, me.y, 0.4, 1.8, 0.3);
      me.x = col.x;
      me.z = col.z;
      const g2 = this.world.groundAt(me.x, me.z, me.y, 1.0);
      if (me.y <= g2 + 0.05) {
        me.y = g2;
        me.phase = 'ground';
        me.vy = 0;
        me.onGround = true;
        playFootstep('tile', 0.5);
      }
      me.moving = true;
      return;
    }
    if (me.veh && me.knocked) this._sendAction({ k: 'exitcar' });
    if (me.veh && this._stepInCar(me, now, dt)) return;
    if (!me.veh) this._stepOnFoot(me, now, dt, wx, wz);
    if (me.knocked) return;
    this._stepHands(me, now, dt);
  }

  _stepOnFoot(me, now, dt, wx, wz) {
    const M = ROYALE_MOVE;
    const crawling = me.knocked;
    let speed = crawling ? 1.6 : me.crouch ? M.crouch : this.input.sprint && this.input.fwd > 0.3 && !this.input.ads ? M.sprint : M.walk;
    if (this.input.ads && !crawling) speed *= M.adsMult;
    if (this.useUntil) speed = Math.min(speed, M.walk * 0.55);
    if (now < (this.boostUntil || 0)) speed *= 1.22;
    if (now < (me.stunUntil || 0)) speed *= 0.35;
    const inWater = terrainHeight(me.x, me.z) < -0.9 && me.y < 0.2;
    if (inWater) speed *= 0.55;
    const accel = me.onGround ? 14 : 3;
    me.vx += (wx * speed - me.vx) * Math.min(1, dt * accel);
    me.vz += (wz * speed - me.vz) * Math.min(1, dt * accel);
    me.vy -= M.gravity * dt;
    let nx = me.x + me.vx * dt;
    let nz = me.z + me.vz * dt;
    let ny = me.y + me.vy * dt;
    const hgt = me.crouch || crawling ? 1.2 : 1.8;
    const col = this.world.collide(nx, nz, me.y, 0.4, hgt);
    nx = col.x;
    nz = col.z;
    let g = this.world.groundAt(nx, nz, me.y);
    if (inWater || g < -0.9) g = Math.max(g, -0.9);
    const ceil = this.world.ceilingAt(nx, nz, me.y + 0.2);
    if (ny + hgt > ceil && me.vy > 0) {
      me.vy = 0;
      ny = ceil - hgt;
    }
    if (ny <= g) {
      if (!me.onGround && me.vy < -14) playFootstep('tile', 0.6);
      ny = g;
      me.vy = 0;
      me.onGround = true;
    } else if (ny - g > 0.08) {
      me.onGround = false;
    } else if (me.vy <= 0) {
      ny = g;
      me.onGround = true;
    }
    const moved = Math.hypot(nx - me.x, nz - me.z);
    me.x = nx;
    me.z = nz;
    me.y = ny;
    me.moving = moved > dt * 0.8;
    me.yaw = this.camYaw;
    if (me.moving && me.onGround) {
      this.footDist += moved;
      if (this.footDist > (speed > 6 ? 1.75 : 1.3)) {
        this.footDist = 0;
        playFootstep(inWater ? 'epoxy' : this._surfaceAt(me.x, me.z, me.y), me.crouch ? 0.12 : speed > 6 ? 0.5 : 0.3);
      }
    }
  }

  // pickups, reload, consumables, revive, fire
  _stepHands(me, now, dt) {
    // auto pickup ammo you walk over
    for (const it of this.loot.values()) {
      if (it.kind !== 'ammo' || it.pending) continue;
      if (Math.abs(it.x - me.x) < 1.3 && Math.abs(it.z - me.z) < 1.3 && Math.abs(it.y - me.y) < 1.5) {
        it.pending = true;
        this._sendAction({ k: 'pick', id: it.id });
        setTimeout(() => (it.pending = false), 1200);
      }
    }

    // reload completion
    if (this.reloadUntil && now >= this.reloadUntil) {
      const s = this._selSlot();
      this.reloadUntil = 0;
      if (s && s.kind === 'weapon') {
        const w = ROYALE_WEAPONS[s.id];
        const need = w.mag - s.mag;
        const take = Math.min(need, this.ammo[w.ammo] || 0);
        s.mag += take;
        this.ammo[w.ammo] -= take;
        playTone(520, 0.06, 'square', 0.05);
        this._hudDirty = true;
      }
    }
    // consumable completion
    if (this.useUntil && now >= this.useUntil) {
      const s = this._selSlot();
      const id = this.useItem;
      this.useUntil = 0;
      this.useItem = null;
      if (s && s.kind === 'item' && s.id === id) {
        this._sendAction({ k: 'use', item: id });
        const C = ROYALE_CONSUMABLES[id];
        if (C.boost) this.boostUntil = now + C.boost * 1000;
        if (C.ammo) for (const [k, v] of Object.entries(AMMO_TYPES)) this.ammo[k] = Math.min(v.stack, (this.ammo[k] || 0) + v.pickup);
        s.count--;
        if (s.count <= 0) this.slots[this.sel - 1] = null;
        playTone(880, 0.12, 'sine', 0.06);
        this._hudDirty = true;
      }
    }
    // revive hold
    if (this.reviveTarget) {
      const tgt = this.actors.get(this.reviveTarget);
      if (!this.input.use || !tgt || !tgt.knocked || Math.hypot(tgt.x - me.x, tgt.z - me.z) > 3) this.reviveTarget = null;
      else if (now - this.reviveStart > 4500) {
        this._sendAction({ k: 'revive', t: tgt.id });
        this.reviveTarget = null;
      }
    }
    // firing
    if (this.input.fire && !this.buildMode && !this.editing) this._tryFire(me, now);
    this.bloom = Math.max(0, this.bloom - dt * 0.09);
    this.recoil = Math.max(0, this.recoil - dt * 4);

    // held item (for others to see)
    const s = this._selSlot();
    me.heldKeyNet = this.buildMode || this.editing ? 'build' : this.sel === 0 || !s ? `pk:${this.getPickaxeId()}` : s.kind === 'weapon' ? `${s.id}:${s.r}:${this.getLivery(s.id) || ''}` : `it:${s.id}`;
  }

  _surfaceAt(x, z, y) {
    const s = this.world.surfaceAt(x, z, y);
    return s === 'tile' ? 'parquet' : s === 'asphalt' ? 'tile' : 'linoleum';
  }

  // =========================================================
  // SHOOTING (local)
  // =========================================================
  _tryFire(me, now) {
    if (now < this.nextFireAt || this.reloadUntil || this.useUntil || me.phase !== 'ground' || (me.veh && me.seat === 0)) return;
    if (this.sel === 0) {
      this._swingPickaxe(me, now);
      return;
    }
    const s = this._selSlot();
    if (!s || s.kind !== 'weapon') return;
    const w = ROYALE_WEAPONS[s.id];
    if (w.melee) {
      this._swingMelee(me, now, s, w);
      return;
    }
    if (s.mag <= 0) {
      this.input.fire = false;
      if ((this.ammo[w.ammo] || 0) > 0) this._reload();
      else {
        playTone(180, 0.05, 'square', 0.04);
        this._banner('Caricatore vuoto', '#f87171', 700);
      }
      return;
    }
    s.mag--;
    this.nextFireAt = now + 1000 / w.rate;
    if (!w.auto && !this.isMobile()) this.input.fire = false;
    const cam = this.engine.camera;
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    // the ray starts level with the chest: nothing between camera and player can stop it
    const origin = cam.position.clone().addScaledVector(dir, Math.max(0.1, (me.x - cam.position.x) * dir.x + (me.y + 1.4 - cam.position.y) * dir.y + (me.z - cam.position.z) * dir.z + 0.35));
    let spread = w.spread + this.bloom;
    if (w.hipSpread && !this.input.ads) spread = w.hipSpread;
    if (this.input.ads) spread *= w.scope ? 0 : 0.45;
    if (me.crouch) spread *= 0.7;
    if (me.moving) spread *= 1.5;
    if (!me.onGround) spread *= 2.2;
    this.bloom = Math.min(w.maxBloom, this.bloom + w.bloom);
    this.shake = Math.min(1, (this.shake || 0) + (w.cls === 'sniper' || w.cls === 'rocket' ? 0.5 : w.cls === 'shotgun' ? 0.42 : 0.1));
    this.recoil = Math.min(0.06, this.recoil + (w.cls === 'sniper' ? 0.05 : w.cls === 'shotgun' ? 0.04 : 0.012));
    this.camPitch += w.cls === 'sniper' ? 0.035 : w.cls === 'shotgun' ? 0.03 : 0.006;
    me.lastFireAt = now;
    const muzzle = this._muzzlePos(me);
    playRoyaleShot(w.cls, 1, 0);
    if (w.projectile) {
      const d = this._spreadDir(dir, spread);
      this._sendAction({ k: 'rocket', x: muzzle.x, y: muzzle.y, z: muzzle.z, dx: d.x, dy: d.y, dz: d.z, r: s.r });
      this._hudDirty = true;
      return;
    }
    const pellets = w.pellets || 1;
    const perTarget = new Map();
    const brk = new Map();
    let endPt = null;
    for (let i = 0; i < pellets; i++) {
      const d = this._spreadDir(dir, spread);
      const hit = this._traceShot(origin, d, me);
      if (i === 0 || pellets === 1) endPt = hit.point;
      if (hit.actor) {
        const dist = hit.dist;
        const dmg = weaponDamage(s.id, s.r, dist, hit.head) / pellets;
        const rec = perTarget.get(hit.actor.id) || { a: hit.actor, d: 0, hs: false };
        rec.d += dmg;
        rec.hs = rec.hs || hit.head;
        perTarget.set(hit.actor.id, rec);
      } else {
        const dmg = (weaponDamage(s.id, s.r, Math.min(hit.dist, 60), false) / pellets) * 0.9;
        if (hit.vehicle !== undefined) brk.set(hit.vehicle, (brk.get(hit.vehicle) || 0) + dmg);
        else if (hit.piece) brk.set(hit.piece, (brk.get(hit.piece) || 0) + dmg);
        if (hit.dist < 599 && i < 4) this._impactFx(hit.point, hit.piece?.color);
      }
      for (const g of hit.glass) brk.set(g, 99);
    }
    for (const [k, d] of brk) {
      if (typeof k === 'number') this._sendAction({ k: 'brk', id: k, d: Math.round(d) });
      else this._hitPiece(k, d, null);
    }
    for (const rec of perTarget.values()) {
      this._sendAction({ k: 'hit', t: rec.a.id, d: Math.round(rec.d), hs: rec.hs ? 1 : 0, w: w.name });
      if (!this.isSimHost) this._spawnDmgNumber(rec.a.id, Math.round(rec.d), rec.hs, rec.a.sh > 0 ? 1 : 0);
      this.hitMarkerAt = now;
      this.hitMarkerHead = rec.hs;
      playRoyaleHitMarker(rec.hs, rec.a.sh > 0);
      if (w.stun) this._sendAction({ k: 'push', t: rec.a.id, x: 0, z: 0, st: 1 });
    }
    if (endPt) {
      this._tracer(muzzle, endPt, w.cls);
      this._sendAction({ k: 'shotfx', sx: r2(muzzle.x), sy: r2(muzzle.y), sz: r2(muzzle.z), ex: r2(endPt.x), ey: r2(endPt.y), ez: r2(endPt.z), c: w.cls });
    }
    if (s.mag === 0 && (this.ammo[w.ammo] || 0) > 0) setTimeout(() => this._reload(), 250);
    this._hudDirty = true;
  }

  _swingPickaxe(me, now) {
    this.nextFireAt = now + 520;
    this.swingAt = now;
    me.lastFireAt = now;
    playTone(160, 0.1, 'triangle', 0.06);
    const fx = -Math.sin(this.camYaw);
    const fz = -Math.cos(this.camYaw);
    for (const a of this.actors.values()) {
      if (a.id === me.id || !a.alive || (a.team === me.team)) continue;
      const dx = a.x - me.x;
      const dz = a.z - me.z;
      const d = Math.hypot(dx, dz);
      if (d < 2.4 && Math.abs(a.y - me.y) < 1.6 && (dx * fx + dz * fz) / (d || 1) > 0.5) {
        this._sendAction({ k: 'hit', t: a.id, d: 20, hs: 0, w: getPickaxe(this.getPickaxeId()).name });
        if (!this.isSimHost) this._spawnDmgNumber(a.id, 20, false, a.sh > 0 ? 1 : 0);
        playRoyaleHitMarker(false, a.sh > 0);
        this.hitMarkerAt = now;
        return;
      }
    }
    // no enemy in reach: hit the wall / tree / car in front of us
    this._hitWorld(me, now, 55, true);
  }

  /** pickaxe or melee blow against the world; the pickaxe also collects material */
  _hitWorld(me, now, dmg, harvest) {
    const dir = new THREE.Vector3();
    this.engine.camera.getWorldDirection(dir);
    const ey = me.y + (me.crouch ? 1.0 : 1.45);
    const h = this.world.raycast(me.x, ey, me.z, dir.x, dir.y, dir.z, 3.1);
    const o = { x: me.x, y: ey, z: me.z };
    const v = this._rayVehicles(o, dir, h.dist, null);
    const at = (D) => ({ x: o.x + dir.x * D, y: o.y + dir.y * D, z: o.z + dir.z * D });
    const strike = 170; // the head lands a moment after the click
    if (v || h.box?.vehicle !== undefined) {
      const id = v ? v.v.id : h.box.vehicle;
      const q = at(v ? v.dist : h.dist);
      setTimeout(() => {
        if (!this.active) return;
        this.fx.impact(q.x, q.y, q.z, 0xffd27a);
        this._sendAction({ k: 'brk', id, d: dmg });
        playPropShatter('metal');
        if (harvest) this.addMat('metal', 8);
      }, strike);
    } else if (h.box?.piece && !h.box.piece.dead) {
      const p = h.box.piece;
      const q = at(h.dist);
      // the blue target: hit it for double damage and extra material
      const W = this.weak;
      const crit = harvest && W && W.piece === p && Math.hypot(W.x - q.x, W.y - q.y, W.z - q.z) < 0.5;
      const chain = crit ? Math.min(6, (W.n || 0) + 1) : 0;
      const d = Math.round(dmg * (crit ? 2 : 1) * (p.kind === 'tree' || p.kind === 'rock' ? 1.15 : 1));
      setTimeout(() => {
        if (!this.active) return;
        this._hitPiece(p, d, q);
        this.hitMarkerAt = performance.now();
        this.hitMarkerHead = crit;
        this.shake = Math.min(1, (this.shake || 0) + 0.16);
        playTone((p.kind === 'tree' ? 130 : p.kind === 'build' && p.mat === 'metal' ? 320 : 210) * (1 + chain * 0.12), 0.08, 'square', 0.07);
        if (!harvest) return;
        const m = p.build ? p.mat : HARVEST[p.kind];
        if (m) this.addMat(m, (p.kind === 'tree' ? 9 : p.kind === 'rock' ? 10 : p.build ? 5 : p.kind === 'car' ? 9 : 6) + (crit ? 5 : 0));
        if (p.hp > d && p.size > 0.9) this._newWeak(p, q, me, chain);
        else this.weak = null;
      }, strike);
    }
  }

  _newWeak(p, q, me, n) {
    // somewhere near the last blow, facing us
    const side = Math.random() < 0.5 ? -1 : 1;
    const a = this.camYaw + side * 0.25;
    const w = 0.35 + Math.random() * 0.4;
    const y = clamp(q.y + (Math.random() - 0.5) * 0.9, me.y + 0.7, me.y + 2.1);
    const tx = q.x + Math.cos(a) * w * side;
    const tz = q.z - Math.sin(a) * w * side;
    const ey = me.y + 1.45;
    const L = Math.hypot(tx - me.x, y - ey, tz - me.z) || 1;
    const h = this.world.raycast(me.x, ey, me.z, (tx - me.x) / L, (y - ey) / L, (tz - me.z) / L, 3.4);
    if (h.box?.piece !== p) return void (this.weak = null);
    this.weak = { piece: p, n, x: me.x + ((tx - me.x) / L) * h.dist, y: ey + ((y - ey) / L) * h.dist, z: me.z + ((tz - me.z) / L) * h.dist, until: performance.now() + 5000 };
  }

  _stepWeak(now) {
    const W = this.weak;
    if (!this.weakSprite) {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const x = c.getContext('2d');
      x.strokeStyle = '#7fd4ff';
      x.lineWidth = 6;
      x.beginPath();
      x.arc(32, 32, 24, 0, 7);
      x.stroke();
      x.fillStyle = '#fff';
      x.beginPath();
      x.arc(32, 32, 9, 0, 7);
      x.fill();
      this.weakSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true, fog: false }));
      this.weakSprite.renderOrder = 9;
      this.fxGroup.add(this.weakSprite);
    }
    const on = W && !W.piece.dead && now < W.until && this.sel === 0 && !this.buildMode;
    this.weakSprite.visible = !!on;
    if (on) {
      this.weakSprite.position.set(W.x, W.y, W.z);
      this.weakSprite.scale.setScalar(0.3 + 0.03 * Math.sin(now * 0.012));
    } else if (W) this.weak = null;
  }

  _swingMelee(me, now, s, w) {
    this.nextFireAt = now + 1000 / w.rate;
    me.lastFireAt = now;
    if (!w.auto && !this.isMobile()) this.input.fire = false;
    playTone(150, 0.08, 'triangle', 0.06);
    const fx = -Math.sin(this.camYaw);
    const fz = -Math.cos(this.camYaw);
    let hit = false;
    for (const a of this.actors.values()) {
      if (a.id === me.id || !a.alive || a.team === me.team) continue;
      const dx = a.x - me.x;
      const dz = a.z - me.z;
      const d = Math.hypot(dx, dz);
      if (d > w.reach || Math.abs(a.y - me.y) > 1.7 || (dx * fx + dz * fz) / (d || 1) < 0.35) continue;
      // a dagger in the back hurts twice as much
      const back = w.back && -Math.sin(a.yaw) * fx - Math.cos(a.yaw) * fz > 0.5;
      const dmg = Math.round(weaponDamage(s.id, s.r, 0, false) * (back ? w.back : 1));
      this._sendAction({ k: 'hit', t: a.id, d: dmg, hs: back ? 1 : 0, w: w.name });
      if (w.push) this._sendAction({ k: 'push', t: a.id, x: fx * w.push, z: fz * w.push });
      if (!this.isSimHost) this._spawnDmgNumber(a.id, dmg, back, a.sh > 0 ? 1 : 0);
      playRoyaleHitMarker(!!back, a.sh > 0);
      this.hitMarkerAt = now;
      this.hitMarkerHead = !!back;
      this.shake = Math.min(1, (this.shake || 0) + 0.25);
      hit = true;
      break;
    }
    if (!hit) this._hitWorld(me, now, w.wall || 25, false);
  }

  _throwGrenade(kind = 'grenade') {
    const me = this.actors.get(this.localId);
    const s = this._selSlot();
    if (!me || !s) return;
    const dir = new THREE.Vector3();
    this.engine.camera.getWorldDirection(dir);
    const p = this._muzzlePos(me);
    me.lastFireAt = performance.now();
    this._sendAction({ k: 'nade', t: kind, x: p.x, y: p.y + 0.2, z: p.z, vx: dir.x * 19, vy: dir.y * 19 + 5, vz: dir.z * 19 });
    s.count--;
    if (s.count <= 0) this.slots[this.sel - 1] = null;
    this._hudDirty = true;
    playTone(400, 0.12, 'triangle', 0.05);
  }

  _spreadDir(dir, spread) {
    if (spread <= 0) return dir.clone();
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * spread;
    const up = Math.abs(dir.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(dir, up).normalize();
    const up2 = new THREE.Vector3().crossVectors(right, dir).normalize();
    return dir.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(up2, Math.sin(a) * r).normalize();
  }

  _muzzlePos(me) {
    const m = me.poser && muzzleWorld(me.poser, new THREE.Vector3());
    if (m && Math.hypot(m.x - me.x, m.z - me.z) < 2) return m;
    return new THREE.Vector3(me.x + Math.cos(me.yaw) * 0.28 - Math.sin(me.yaw) * 0.6, me.y + (me.crouch ? 0.9 : 1.35), me.z - Math.sin(me.yaw) * 0.28 - Math.cos(me.yaw) * 0.6);
  }

  _traceShot(o, d, me) {
    const maxD = 600;
    const glass = [];
    let wh = this.world.raycast(o.x, o.y, o.z, d.x, d.y, d.z, maxD);
    // windows shatter and the bullet goes on
    let from = 0;
    while (wh.box?.tag === 'glass' && glass.length < 4) {
      glass.push(wh.box.piece);
      from += wh.dist + 0.12;
      wh = this.world.raycast(o.x + d.x * from, o.y + d.y * from, o.z + d.z * from, d.x, d.y, d.z, maxD - from);
    }
    wh.dist += from;
    let best = wh.dist;
    const car = this._rayVehicles(o, d, best, me.veh || null);
    let vehicle = wh.box?.vehicle;
    let piece = wh.box?.piece || null;
    let actor = null;
    let head = false;
    for (const a of this.actors.values()) {
      if (a === me || !a.alive || a.team === me.team || !a.mesh || a.phase === 'bus') continue;
      const p = a.mesh.position;
      const toX = p.x - o.x;
      const toZ = p.z - o.z;
      const along = toX * d.x + toZ * d.z;
      if (along < 0 || along > best + 2) continue;
      const scale = a.isAI ? (a.entityId === 'ziobenni' ? 1.2 : 1.07) : 1;
      const crouchK = a.crouch || a.knocked ? 0.62 : 1;
      // head sphere
      const hy = p.y + 1.66 * scale * crouchK;
      const th = raySphere(o, d, p.x, hy, p.z, 0.25 * scale);
      if (th > 0 && th < best) {
        best = th;
        actor = a;
        head = true;
      }
      // body capsule (vertical segment)
      const tb = rayCylinder(o, d, p.x, p.z, 0.42 * scale, p.y + 0.05, p.y + 1.45 * scale * crouchK);
      if (tb > 0 && tb < best - 0.05) {
        best = tb;
        actor = a;
        head = false;
      }
    }
    if (car && car.dist < best && !(actor && actor.veh === car.v.id && best - car.dist < 2.2)) {
      best = car.dist;
      actor = null;
      vehicle = car.v.id;
      piece = null;
    }
    const point = new THREE.Vector3(o.x + d.x * best, o.y + d.y * best, o.z + d.z * best);
    return { actor, head, dist: best, point, piece: actor ? null : piece, vehicle: actor ? undefined : vehicle, glass };
  }

  // =========================================================
  // PROJECTILES (rockets / grenades) — simulated everywhere, resolved by host
  // =========================================================
  _spawnProjectile(ev) {
    const mesh = new THREE.Group();
    if (ev.t === 'rocket') {
      const body = new THREE.Mesh(PROJ.rocket, PROJ.metal);
      body.rotation.x = Math.PI / 2;
      mesh.add(body);
      const flame = new THREE.Mesh(PROJ.flame, PROJ.fire);
      flame.rotation.x = -Math.PI / 2;
      flame.position.z = 0.5;
      mesh.add(flame);
      if (this._near(ev.x, ev.z, 120)) playRoyaleShot('rocket', 0.6, 0);
    } else {
      mesh.add(buildLootModel(ev.t === 'nade' ? 'grenade' : ev.t));
    }
    mesh.position.set(ev.x, ev.y, ev.z);
    this.fxGroup.add(mesh);
    this.projectiles.push({ ...ev, mesh, born: performance.now(), r: ev.r || 3 });
  }

  _stepProjectiles(now, dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const age = (now - p.born) / 1000;
      if (p.t !== 'rocket') p.vy -= 22 * dt;
      const nx = p.x + p.vx * dt;
      const ny = p.y + p.vy * dt;
      const nz = p.z + p.vz * dt;
      const sp = Math.hypot(p.vx, p.vy, p.vz) || 1;
      const hit = this.world.raycast(p.x, p.y, p.z, p.vx / sp, p.vy / sp, p.vz / sp, sp * dt + 0.1);
      let explode = false;
      if (p.t === 'rocket' && this.vehicles.size && this._rayVehicles(p, { x: p.vx / sp, y: p.vy / sp, z: p.vz / sp }, sp * dt + 0.1, null)) explode = true;
      if (hit.box?.tag === 'glass') {
        // rockets and grenades go through windows
        if (this.isSimHost) this._hostBreak([hit.box.piece.id], p.by);
        p.x = nx;
        p.y = ny;
        p.z = nz;
      } else if (hit.dist < sp * dt + 0.05) {
        if (p.t === 'rocket') explode = true;
        else {
          // grenade bounce
          p.vx *= -0.35;
          p.vz *= -0.35;
          p.vy = Math.abs(p.vy) * 0.35;
          if (p.t === 'trap') explode = true;
        }
      } else {
        p.x = nx;
        p.y = ny;
        p.z = nz;
      }
      if (p.t === 'rocket') {
        // a rocket covers more than a body's width per frame: test the whole step
        const step = sp * dt;
        for (const a of this.actors.values()) {
          if (!a.alive || a.id === p.by) continue;
          const back = Math.max(0, Math.min(step, ((p.x - a.x) * p.vx + (p.y - a.y - 1) * p.vy + (p.z - a.z) * p.vz) / sp));
          const qx = p.x - (p.vx / sp) * back;
          const qy = p.y - (p.vy / sp) * back;
          const qz = p.z - (p.vz / sp) * back;
          if (Math.hypot(a.x - qx, a.z - qz) > 0.65 || qy < a.y || qy > a.y + 2) continue;
          p.x = qx;
          p.y = qy;
          p.z = qz;
          explode = true;
          break;
        }
      }
      if ((p.t === 'nade' && age > 2.3) || (['flashbang', 'emp', 'decoy'].includes(p.t) && age > 1.5) || (p.t === 'trap' && age > 4) || (p.t === 'rocket' && age > 6)) explode = true;
      p.mesh.position.set(p.x, p.y, p.z);
      if (p.t === 'rocket') p.mesh.lookAt(p.x - p.vx, p.y - p.vy, p.z - p.vz);
      if (explode) {
        this.fxGroup.remove(p.mesh);
        this.projectiles.splice(i, 1);
        if (this.isSimHost) this._hostExplode(p);
      }
    }
  }

  _hostExplode(p) {
    const by = this.actors.get(p.by);
    if (['flashbang', 'emp', 'decoy', 'trap'].includes(p.t)) return this._hostEffect(p, by);
    const isRocket = p.t === 'rocket';
    const rad = isRocket ? ROYALE_WEAPONS.rocket.splash : 5.5;
    const base = isRocket ? ROYALE_WEAPONS.rocket.dmg[clamp(p.r, 3, 4)] : 100;
    this._emit({ k: 'boom', x: r2(p.x), y: r2(p.y), z: r2(p.z), s: rad });
    this._hostBlast(p.x, p.y, p.z, rad * 0.85, isRocket ? 420 : 260, p.by);
    for (const a of this.actors.values()) {
      if (!a.alive) continue;
      const d = Math.hypot(a.x - p.x, a.y + 0.9 - p.y, a.z - p.z);
      if (d > rad) continue;
      if (by && a.team === by.team && a.id !== by.id) continue;
      const dmg = base * (1 - (d / rad) * 0.6) * (a.id === p.by ? 0.5 : 1);
      this._damage(a, dmg, by, isRocket ? 'Lanciarazzi' : 'Granata', false);
    }
  }

  // flash, EMP, decoy and bear trap
  _hostEffect(p, by) {
    const C = ROYALE_CONSUMABLES[p.t];
    const y = p.t === 'trap' ? this.world.groundAt(p.x, p.z, p.y + 0.5) : p.y;
    this._emit({ k: 'effect', t: p.t, id: p.id, x: r2(p.x), y: r2(y), z: r2(p.z), by: p.by });
    for (const a of this.actors.values()) {
      if (!a.alive || a.phase !== 'ground') continue;
      const d = Math.hypot(a.x - p.x, a.y + 1 - y, a.z - p.z);
      if (d > C.splash) continue;
      const foe = !by || a.team !== by.team;
      if (p.t === 'flashbang' && a.ai && foe) {
        a.ai.fireAt = performance.now() + 3200;
        a.ai.target = null;
        a.ai.healUntil = Math.max(a.ai.healUntil, performance.now() + 1800);
        a.ai.pendingHeal = '';
      } else if (p.t === 'emp' && foe && a.sh > 0) this._damage(a, Math.min(a.sh, C.dmg), by, C.name, false);
      else if (p.t === 'decoy' && a.ai && foe && !a.ai.target) {
        a.ai.tx = p.x + (Math.random() - 0.5) * 5;
        a.ai.tz = p.z + (Math.random() - 0.5) * 5;
        a.ai.lootTarget = null;
        a.ai.nextThink = performance.now() + 4500;
      }
    }
    if (p.t === 'emp') for (const v of this.vehicles.values()) if (Math.hypot(v.x - p.x, v.z - p.z) < C.splash) v.speed *= 0.1;
  }

  _applyEffect(ev) {
    const me = this.actors.get(this.localId);
    const d = me ? Math.hypot(me.x - ev.x, me.z - ev.z) : 99;
    if (ev.t === 'trapgone') {
      const t = this.traps?.get(ev.id);
      if (t) {
        this.fxGroup.remove(t.mesh);
        this.traps.delete(ev.id);
        if (d < 40) playPropShatter('metal');
      }
      return;
    }
    if (ev.t === 'trap') {
      this.traps = this.traps || new Map();
      const mesh = buildLootModel('trap');
      mesh.position.set(ev.x, ev.y + 0.06, ev.z);
      mesh.scale.setScalar(1.5);
      this.fxGroup.add(mesh);
      const o = this.actors.get(ev.by);
      this.traps.set(ev.id, { ...ev, mesh, team: o ? o.team : -1, armAt: performance.now() + 900 });
      return;
    }
    if (ev.t === 'flashbang') {
      this.fx.explosion(ev.x, ev.y + 0.3, ev.z, 1.6);
      playTone(2400, 0.5, 'sine', d < 30 ? 0.07 : 0.02);
      const by = this.actors.get(ev.by);
      if (me && me.alive && d < 12 && (!by || by.team !== me.team || by.id === me.id)) {
        const see = this.world.lineOfSight(me.x, me.y + 1.5, me.z, ev.x, ev.y + 0.3, ev.z);
        if (see) this.blind = 1;
      }
    } else if (ev.t === 'emp') {
      this.fx.sparkle(ev.x, ev.y + 0.4, ev.z, 0x67e8f9);
      this.fx.explosion(ev.x, ev.y + 0.2, ev.z, 1.2);
      playTone(90, 0.7, 'sawtooth', d < 40 ? 0.09 : 0.02);
    } else if (ev.t === 'decoy') {
      this.radar.push('boom', ev.id, ev.x, ev.y, ev.z, this._listener(), performance.now());
      for (let i = 0; i < 5; i++) setTimeout(() => this.active && playTone(880 + (i % 2) * 220, 0.16, 'square', d < 40 ? 0.05 : 0.015), i * 420);
      this.fx.sparkle(ev.x, ev.y + 0.4, ev.z, 0xfb923c);
    }
  }

  _hostTraps(now) {
    if (!this.traps?.size) return;
    for (const t of this.traps.values()) {
      if (now < t.armAt) continue;
      for (const a of this.actors.values()) {
        if (!a.alive || a.team === t.team || a.phase !== 'ground' || Math.abs(a.y - t.y) > 1 || Math.hypot(a.x - t.x, a.z - t.z) > 0.85) continue;
        this._emit({ k: 'effect', t: 'trapgone', id: t.id, x: t.x, y: t.y, z: t.z });
        this._emit({ k: 'push', t: a.id, x: 0, z: 0, st: 1 });
        this._damage(a, ROYALE_CONSUMABLES.trap.dmg, this.actors.get(t.by) || null, 'Tagliola', false);
        break;
      }
    }
  }

  // =========================================================
  // HOST SIMULATION: storm damage, bots
  // =========================================================
  _hostStep(now, dt, t) {
    const st = this.stormState(t);
    this._hostTraps(now);
    this._stepSupport(now);
    if (st.phase !== this.lastStormPhaseAnnounced && st.stage === 'wait') {
      this.lastStormPhaseAnnounced = st.phase;
    }
    if (now - this.lastStormTick > 1000) {
      this.lastStormTick = now;
      for (const a of this.actors.values()) {
        if (this.ended) break;
        if (!a.alive || a.phase === 'bus') continue;
        const out = Math.hypot(a.x - st.cur.x, a.z - st.cur.z) > st.cur.r;
        if (out && st.dps > 0) this._damage(a, st.dps, null, 'Blackout', false, true);
        if (a.knocked) {
          a.kHp -= 4;
          if (a.kHp <= 0) this._eliminate(a, this.actors.get(a.lastHitBy) || null, 'Dissanguato', false, false);
        }
      }
    }
    // spatial hash of actors for bot perception
    if (!this._hash || now - this._hashAt > 100) {
      this._hashAt = now;
      this._hash = this._hash || new Map();
      for (const arr of this._hash.values()) arr.length = 0;
      for (const a of this.actors.values()) {
        if (!a.alive || a.phase === 'bus') continue;
        const k = Math.floor(a.x / 40) * 1000 + Math.floor(a.z / 40);
        const arr = this._hash.get(k);
        if (arr) arr.push(a);
        else this._hash.set(k, [a]);
      }
    }
    // bots nobody can see are simulated every third frame with the accumulated time
    this._frame = (this._frame || 0) + 1;
    let n = 0;
    for (const a of this.actors.values()) {
      if (!a.ai || !a.alive) continue;
      const ai = a.ai;
      ai.acc = (ai.acc || 0) + dt;
      if (ai.farAway && (this._frame + n++) % 3) continue;
      this._botStep(a, now, Math.min(0.1, ai.acc), t, st);
      ai.acc = 0;
    }
  }

  _newBrain(a) {
    return {
      state: 'bus',
      jumpK: 0.15 + Math.random() * 0.75,
      tx: 0, tz: 0,
      nextThink: 0,
      target: null,
      seenAt: 0,
      strafe: Math.random() < 0.5 ? -1 : 1,
      strafeUntil: 0,
      stuckT: 0,
      lastX: 0, lastZ: 0,
      fireAt: 0,
      mag: 0,
      reloadUntil: 0,
      landedAt: 0,
      lootTarget: null,
      ignoreLoot: new Set(),
      heals: 1 + Math.floor(Math.random() * 2),
      shieldPots: Math.random() < 0.4 ? 1 : 0,
      healUntil: 0,
      detourUntil: 0,
      detourX: 0, detourZ: 0,
      aim: this.skill.aim * (0.75 + Math.random() * 0.5),
    };
  }

  _botStep(a, now, dt, t, st) {
    const ai = a.ai;
    const M = ROYALE_MOVE;
    if (a.phase === 'bus') {
      const bp = this._busPos(t);
      a.x = bp.x;
      a.z = bp.z;
      a.y = M.busHeight;
      if (t > this.busStart + 2.5 && (bp.k >= ai.jumpK || bp.k >= 0.97)) {
        a.phase = 'fall';
        a.y = M.busHeight - 4;
        // choose a landing spot: a POI or loot spot near where we jumped, some go to hot drops
        const pois = ROYALE_POIS.slice().sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z));
        const p = Math.random() < 0.7 ? pois[Math.floor(Math.random() * 3)] : pois[Math.floor(Math.random() * pois.length)];
        ai.tx = p.x + (Math.random() - 0.5) * p.r * 1.4;
        ai.tz = p.z + (Math.random() - 0.5) * p.r * 1.4;
      }
      return;
    }
    if (a.phase === 'fall' || a.phase === 'glide') {
      const dx = ai.tx - a.x;
      const dz = ai.tz - a.z;
      const d = Math.hypot(dx, dz) || 1;
      const g = this.world.groundAt(a.x, a.z, a.y);
      const gl = a.phase === 'glide';
      const sp = Math.min(gl ? M.gliderSpeed : M.fallSteer, d);
      a.x += (dx / d) * sp * dt;
      a.z += (dz / d) * sp * dt;
      a.y += -(gl ? M.gliderSink : d > 150 ? M.fallSpeed : M.diveSpeed) * dt;
      a.yaw = Math.atan2(-dx, -dz);
      a.moving = true;
      if (!gl && a.y - g < M.autoGliderAt) a.phase = 'glide';
      const g2 = this.world.groundAt(a.x, a.z, a.y, 1.0);
      if (a.y <= g2) {
        a.y = g2;
        a.phase = 'ground';
        ai.state = 'loot';
        ai.landedAt = now;
      }
      return;
    }
    // --- on the ground ---
    if (now >= ai.nextThink) this._botThink(a, now, t, st);
    // movement towards (tx,tz)
    let mx = 0;
    let mz = 0;
    let speed = M.walk;
    if (now < (a.stunUntil || 0)) speed *= 0.35;
    if (ai.healUntil > now) {
      speed = 0;
    } else if (a.knocked) {
      speed = 1.4;
    }
    const goX = ai.detourUntil > now ? ai.detourX : ai.tx;
    const goZ = ai.detourUntil > now ? ai.detourZ : ai.tz;
    const tgt = ai.target ? this.actors.get(ai.target) : null;
    if (tgt && tgt.alive && !a.knocked && ai.healUntil <= now) {
      // fight: hold a preferred distance and strafe
      const dx = tgt.x - a.x;
      const dz = tgt.z - a.z;
      const d = Math.hypot(dx, dz) || 1;
      const w = a.wid ? ROYALE_WEAPONS[a.wid] : null;
      const pref = !w || w.melee ? 1.5 : w.cls === 'shotgun' ? 5 : w.cls === 'smg' ? 12 : w.cls === 'sniper' ? 70 : w.cls === 'pistol' ? 16 : 28;
      const radial = d > pref + 3 ? 1 : d < pref - 3 ? -0.7 : 0;
      if (now > ai.strafeUntil) {
        ai.strafe = -ai.strafe;
        ai.strafeUntil = now + 700 + Math.random() * 1400;
      }
      mx = (dx / d) * radial + (-dz / d) * ai.strafe * 0.8;
      mz = (dz / d) * radial + (dx / d) * ai.strafe * 0.8;
      a.yaw = Math.atan2(-dx, -dz);
      speed = M.walk;
      this._botShoot(a, tgt, d, now);
    } else {
      const dx = goX - a.x;
      const dz = goZ - a.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.6) {
        mx = dx / d;
        mz = dz / d;
        a.yaw = Math.atan2(-dx, -dz);
        if (ai.state === 'rotate') speed = M.sprint;
      }
    }
    const ml = Math.hypot(mx, mz);
    if (ml > 0.01 && speed > 0) {
      mx /= ml;
      mz /= ml;
    } else {
      mx = 0;
      mz = 0;
    }
    a.vx += (mx * speed - a.vx) * Math.min(1, dt * 10);
    a.vz += (mz * speed - a.vz) * Math.min(1, dt * 10);
    a.vy -= M.gravity * dt;
    let nx = a.x + a.vx * dt;
    let nz = a.z + a.vz * dt;
    let ny = a.y + a.vy * dt;
    const col = this.world.collide(nx, nz, a.y, 0.4, 1.8);
    nx = col.x;
    nz = col.z;
    let g = this.world.groundAt(nx, nz, a.y);
    if (g < -0.9) g = -0.9;
    if (ny <= g) {
      ny = g;
      a.vy = 0;
      a.onGround = true;
    } else if (a.vy <= 0 && ny - g < 0.1) {
      ny = g;
      a.onGround = true;
    } else a.onGround = false;
    a.moving = Math.hypot(nx - a.x, nz - a.z) > dt * 0.6;
    a.x = nx;
    a.z = nz;
    a.y = ny;
    // stuck handling: hop + detour
    if (ml > 0.01 && !a.moving) ai.stuckT += dt;
    else ai.stuckT = Math.max(0, ai.stuckT - dt * 2);
    if (ai.stuckT > 0.8) {
      ai.stuckT = 0;
      if (a.onGround) a.vy = M.jumpVel;
      const ang = Math.atan2(goZ - a.z, goX - a.x) + (Math.random() < 0.5 ? 1.6 : -1.6);
      ai.detourX = a.x + Math.cos(ang) * 6;
      ai.detourZ = a.z + Math.sin(ang) * 6;
      ai.detourUntil = now + 1500;
      ai.stuckCount = (ai.stuckCount || 0) + 1;
      // blocked again and again: break through with the pickaxe
      const bp = col.box?.piece;
      if (ai.stuckCount > 1 && bp?.build && !bp.dead) this._hostHitBuild(bp, 120, a);
      else if (ai.stuckCount > 1 && bp && !bp.dead && bp.kind !== 'rock') {
        a.lastFireAt = now;
        bp.hp -= 90;
        if (bp.hp <= 0) this._hostBreak([bp.id], a.id);
      }
      if (ai.lootTarget && ai.stuckCount > 4) {
        ai.ignoreLoot.add(ai.lootTarget);
        ai.lootTarget = null;
        ai.stuckCount = 0;
      }
    }
    // reach loot
    if (ai.lootTarget) {
      const it = this.loot.get(ai.lootTarget);
      if (!it) ai.lootTarget = null;
      else if (Math.hypot(it.x - a.x, it.z - a.z) < 1.4 && Math.abs(it.y - a.y) < 1.6) {
        this._emit({ k: 'lootGone', id: it.id, by: a.id, it: this._lootWire(it) });
        ai.lootTarget = null;
        ai.stuckCount = 0;
      } else if (Math.hypot(it.x - a.x, it.z - a.z) < 1) {
        // right above or below it: another floor, look elsewhere
        ai.ignoreLoot.add(it.id);
        ai.lootTarget = null;
        ai.nextThink = 0;
      }
    }
    // heal finish
    if (ai.healUntil && now >= ai.healUntil) {
      ai.healUntil = 0;
      if (ai.pendingHeal === 'shield') a.sh = Math.min(100, a.sh + 50);
      else a.hp = Math.min(100, a.hp + 50);
    }
    // reload
    if (ai.reloadUntil && now >= ai.reloadUntil) {
      ai.reloadUntil = 0;
      ai.mag = a.wid ? ROYALE_WEAPONS[a.wid].mag : 0;
    }
  }

  _botThink(a, now, t, st) {
    const ai = a.ai;
    // far from every human: think less often
    let nearHuman = 9999;
    for (const h of this.actors.values()) if (!h.isAI && h.alive) nearHuman = Math.min(nearHuman, Math.abs(h.x - a.x) + Math.abs(h.z - a.z));
    ai.nextThink = now + (nearHuman < 200 ? 220 : 650) + Math.random() * 120;
    ai.farAway = nearHuman > 170;
    if (a.knocked) {
      // crawl toward a teammate
      const mate = this._teammates(a).find((m) => m.alive && !m.knocked);
      if (mate) {
        ai.tx = mate.x;
        ai.tz = mate.z;
      }
      ai.target = null;
      return;
    }
    // teammates bots revive knocked mates nearby
    for (const m of this._teammates(a)) {
      if (m.alive && m.knocked && Math.hypot(m.x - a.x, m.z - a.z) < 2.5 && !ai.target) {
        ai.reviveUntil = ai.reviveUntil || now + 4500;
        ai.tx = a.x;
        ai.tz = a.z;
        if (now >= ai.reviveUntil) {
          m.knocked = false;
          m.hp = 30;
          ai.reviveUntil = 0;
          this._emit({ k: 'revived', t: m.id, by: a.id });
        }
        return;
      }
    }
    // perception
    // unarmed bots only fight what is right next to them (or whoever hits them) and keep looting
    const range = a.wid === 'sniper' ? 150 : a.wid && !ROYALE_WEAPONS[a.wid].melee ? 85 : a.wid ? 18 : 7;
    let best = null;
    let bestD = range;
    const cx = Math.floor(a.x / 40);
    const cz = Math.floor(a.z / 40);
    const reach = Math.ceil(range / 40);
    for (let i = -reach; i <= reach; i++) {
      for (let j = -reach; j <= reach; j++) {
        const arr = this._hash.get((cx + i) * 1000 + (cz + j));
        if (!arr) continue;
        for (const b of arr) {
          if (b === a || b.team === a.team || !b.alive || b.phase !== 'ground') continue;
          let d = Math.hypot(b.x - a.x, b.z - a.z);
          if (b.isAI) d *= 1.45; // bots notice humans first (players are the stars of the match)
          if (b.crouch) d *= 1.5;
          if (d < bestD) {
            bestD = d;
            best = b;
          }
        }
      }
    }
    // the one who shot us recently is a priority
    if (ai.threat && now - (ai.threatAt || 0) < 4000) {
      const th = this.actors.get(ai.threat);
      if (th && th.alive && Math.hypot(th.x - a.x, th.z - a.z) < Math.max(range * 1.3, 40)) best = th;
    }
    if (best) {
      const vis = this.world.lineOfSight(a.x, a.y + 1.5, a.z, best.x, best.y + 1.3, best.z);
      if (vis) {
        if (ai.target !== best.id) {
          ai.target = best.id;
          ai.seenAt = now;
        }
      } else if (ai.target === best.id) {
        // covered by a build: shoot it down
        if (a.wid && !ROYALE_WEAPONS[a.wid].melee) {
          const L = Math.hypot(best.x - a.x, best.y - a.y, best.z - a.z) || 1;
          const h = this.world.raycast(a.x, a.y + 1.5, a.z, (best.x - a.x) / L, (best.y - 0.2 - a.y) / L, (best.z - a.z) / L, L, true);
          if (h.box?.piece?.build) {
            a.lastFireAt = now;
            const w = ROYALE_WEAPONS[a.wid];
            this._hostHitBuild(h.box.piece, Math.min(110, (w.dmg[a.wr] || 30) * Math.min(4, w.rate * 0.4 + 0.6)), a);
            ai.keep = (ai.keep || 0) + 1;
            if (ai.keep < 12) return;
          }
        }
        ai.keep = 0;
        ai.tx = best.x;
        ai.tz = best.z;
        ai.target = null;
      }
    } else {
      ai.target = null;
    }
    if (ai.target) return;
    // heal when safe
    if (a.hp < 60 && ai.heals > 0 && !ai.healUntil) {
      ai.heals--;
      ai.pendingHeal = 'hp';
      ai.healUntil = now + 4000;
      return;
    }
    if (a.sh < 50 && ai.shieldPots > 0 && !ai.healUntil) {
      ai.shieldPots--;
      ai.pendingHeal = 'shield';
      ai.healUntil = now + 4000;
      return;
    }
    // storm rotation
    const safe = st.stage === 'pre' ? null : st.next;
    if (safe) {
      const dSafe = Math.hypot(a.x - safe.x, a.z - safe.z);
      const curOut = Math.hypot(a.x - st.cur.x, a.z - st.cur.z) > st.cur.r * 0.92;
      if (dSafe > safe.r * 0.8 || curOut) {
        ai.state = 'rotate';
        const ang = Math.atan2(a.z - safe.z, a.x - safe.x) + (Math.random() - 0.5) * 0.6;
        const rr = safe.r * 0.45 * Math.random();
        ai.tx = safe.x + Math.cos(ang) * rr;
        ai.tz = safe.z + Math.sin(ang) * rr;
        ai.lootTarget = null;
        return;
      }
    }
    // looting: walk to the nearest useful item
    const wantsWeapon = !a.wid || ROYALE_WEAPONS[a.wid].melee || (a.wr < 2 && Math.random() < 0.3);
    if (!ai.lootTarget && (wantsWeapon || a.sh < 50 || Math.random() < 0.15)) {
      let bi = null;
      let bd = a.wid ? 45 : 70;
      for (const it of this.loot.values()) {
        if (ai.ignoreLoot.has(it.id)) continue;
        if (it.kind === 'ammo' || it.kind === 'mat') continue;
        if (it.kind === 'weapon' && !wantsWeapon && !(it.r > a.wr)) continue;
        if (it.kind === 'item' && !['shield', 'minishield', 'medkit', 'bandage', 'espresso'].includes(it.wid)) continue;
        const dx = Math.abs(it.x - a.x);
        const dz = Math.abs(it.z - a.z);
        if (dx > bd || dz > bd || it.y > a.y + 1.8 + (dx + dz) * 0.3) continue; // not the ones upstairs
        const d = Math.hypot(dx, dz) + Math.abs(it.y - a.y) * 3;
        if (d < bd) {
          bd = d;
          bi = it;
        }
      }
      if (bi) {
        ai.lootTarget = bi.id;
        ai.tx = bi.x;
        ai.tz = bi.z;
        ai.state = 'loot';
        return;
      }
    }
    if (ai.lootTarget) {
      const it = this.loot.get(ai.lootTarget);
      if (it) {
        ai.tx = it.x;
        ai.tz = it.z;
        return;
      }
      ai.lootTarget = null;
    }
    // no weapon after a while: grab whatever (keeps bots dangerous)
    if (!a.wid && now - ai.landedAt > 22000) {
      const w = rollWeapon(Math.random, 0);
      a.wid = w.id;
      a.wr = w.rarity;
      ai.mag = ROYALE_WEAPONS[w.id].mag;
    }
    // roam: next waypoint inside the safe zone
    if (Math.hypot(ai.tx - a.x, ai.tz - a.z) < 2 || ai.state !== 'roam') {
      ai.state = 'roam';
      const c = safe || { x: a.x, z: a.z, r: 120 };
      for (let k = 0; k < 8; k++) {
        const ang = Math.random() * Math.PI * 2;
        const rr = Math.min(80, c.r * 0.8) * Math.sqrt(Math.random());
        const x = (safe ? c.x : a.x) + Math.cos(ang) * rr;
        const z = (safe ? c.z : a.z) + Math.sin(ang) * rr;
        if (isLand(x, z)) {
          ai.tx = x;
          ai.tz = z;
          break;
        }
      }
    }
  }

  _botTakeLoot(b, it) {
    if (it.kind === 'weapon') {
      if (!b.wid || ROYALE_WEAPONS[b.wid].melee || (!ROYALE_WEAPONS[it.wid].melee && (it.r >= b.wr || ROYALE_WEAPONS[it.wid].cls !== 'pistol'))) {
        if (b.wid) {
          this._emit({ k: 'lootAdd', items: [this._lootWire({ id: `D${this.nextDynId++}`, kind: 'weapon', wid: b.wid, r: b.wr, m: ROYALE_WEAPONS[b.wid].mag || 0, x: b.x + 0.6, y: b.y, z: b.z })] });
        }
        b.wid = it.wid;
        b.wr = it.r;
        b.ai.mag = ROYALE_WEAPONS[it.wid].mag || 0;
      }
    } else if (it.kind === 'item') {
      if (it.wid === 'shield') b.ai.shieldPots += it.c;
      else if (it.wid === 'minishield') b.sh = Math.min(50, Math.max(b.sh, b.sh + 25 * Math.min(2, it.c)));
      else if (it.wid === 'espresso') b.sh = Math.min(100, b.sh + 25);
      else b.ai.heals += 1;
    }
  }

  _botShoot(a, tgt, d, now) {
    const ai = a.ai;
    const mw = a.wid && ROYALE_WEAPONS[a.wid].melee ? ROYALE_WEAPONS[a.wid] : null;
    if (!a.wid || mw) {
      // pickaxe or melee swing
      if (d < 2.3 && now >= ai.fireAt) {
        ai.fireAt = now + 650;
        a.lastFireAt = now;
        this._damage(tgt, (mw ? mw.dmg[a.wr] * 0.55 : 20) * (tgt.isAI ? 0.6 : 1), a, mw ? mw.name : 'Piccone', false);
      }
      return;
    }
    if (now - ai.seenAt < this.skill.react * 1000) return;
    if (ai.reloadUntil || now < ai.fireAt) return;
    const w = ROYALE_WEAPONS[a.wid];
    if (ai.mag <= 0) {
      ai.reloadUntil = now + w.reload[a.wr] * 1000;
      return;
    }
    const rate = w.auto ? w.rate * 0.8 : w.rate * 0.85;
    ai.fireAt = now + 1000 / rate + Math.random() * 120;
    ai.mag--;
    a.lastFireAt = now;
    let p;
    if (w.cls === 'shotgun') p = d < 7 ? 0.92 : d < 14 ? 0.6 : d < 25 ? 0.25 : 0.05;
    else if (w.cls === 'sniper') p = d < 250 ? 0.6 : 0.3;
    else if (w.cls === 'smg') p = clamp(1 - d / 70, 0.05, 1);
    else if (w.cls === 'pistol') p = clamp(1 - d / 80, 0.05, 1);
    else p = clamp(1 - d / 160, 0.08, 1);
    p *= ai.aim * 1.6;
    if (tgt.isAI) p *= 0.42;
    else {
      if (tgt.moving) p *= 0.72;
      if (tgt.onGround === false || tgt.y > (this.world.groundAt(tgt.x, tgt.z, tgt.y) + 0.4)) p *= 0.6;
      if (tgt.crouch) p *= 0.85;
    }
    if (a.moving) p *= 0.85;
    const hit = Math.random() < clamp(p, 0, 0.95);
    const hs = hit && Math.random() < ai.aim * 0.18;
    let ex = tgt.x;
    let ey = tgt.y + (hs ? 1.65 : 1.1);
    let ez = tgt.z;
    if (!hit) {
      ex += (Math.random() - 0.5) * 2.5;
      ey += (Math.random() - 0.3) * 1.6;
      ez += (Math.random() - 0.5) * 2.5;
    } else {
      let dmg = weaponDamage(a.wid, a.wr, d, hs);
      if (w.pellets) dmg *= 0.55 + Math.random() * 0.45;
      if (tgt.isAI) dmg *= 0.7;
      this._damage(tgt, dmg, a, w.name, hs);
    }
    // tracer for clients that may see it
    let nearH = false;
    for (const h of this.actors.values()) if (!h.isAI && Math.abs(h.x - a.x) + Math.abs(h.z - a.z) < 260) nearH = true;
    if (nearH) {
      const f = [r2(a.x - Math.sin(a.yaw) * 0.6), r2(a.y + 1.35), r2(a.z - Math.cos(a.yaw) * 0.6), r2(ex), r2(ey), r2(ez), w.cls, a.id];
      this.fxQueue.push(f);
      this._playFx(f);
    }
  }

  // =========================================================
  // REMOTE ACTORS (client interpolation)
  // =========================================================
  _stepRemoteActors(now, dt) {
    if (this.isSimHost) return;
    const k = Math.min(1, dt * 10);
    for (const a of this.actors.values()) {
      if (a.id === this.localId || !a.seen || (a.veh && a.seat)) continue;
      if (Math.hypot(a.tx - a.x, a.tz - a.z) > 30) {
        a.x = a.tx;
        a.y = a.ty;
        a.z = a.tz;
      } else {
        a.x += (a.tx - a.x) * k;
        a.y += (a.ty - a.y) * k;
        a.z += (a.tz - a.z) * k;
      }
      a.yaw += wrapAngle(a.tyaw - a.yaw) * k;
    }
  }

  // =========================================================
  // VISUALS
  // =========================================================
  _updateBus(t, dt) {
    const bp = this._busPos(t);
    const visible = t < this.busStart + this.busDur + 2;
    this.bus.visible = visible;
    if (!visible) return;
    this.bus.position.set(bp.x, ROYALE_MOVE.busHeight + 2, bp.z);
    this.bus.rotation.y = Math.atan2(bp.dx, bp.dz) + Math.PI;
    this.bus.rotation.z = Math.sin(t * 1.3) * 0.03;
    for (const r of this.bus.userData.rotors) r.rotation.y += dt * 40;
  }

  _updateStormVisual(t, now) {
    const st = this.stormState(t);
    this.stormNow = st;
    // the first ring sits out at sea: only show the wall once it is over the island
    this.storm.visible = st.cur.r < 640;
    this.storm.position.set(st.cur.x, 150, st.cur.z);
    this.storm.scale.set(Math.max(1, st.cur.r), 1, Math.max(1, st.cur.r));
    this.storm.material.uniforms.uTime.value = now * 0.001;
    // announcements
    if (st.phase >= 0 && st.stage !== this._lastStage) {
      if (st.stage === 'wait' && st.phase < STORM_PHASES.length) this._banner('Il BLACKOUT si sta formando: guarda la mappa!', '#c084fc', 3200);
      if (st.stage === 'shrink') {
        this._banner('Il BLACKOUT si sta chiudendo!', '#e879f9', 3200);
        playTone(110, 1.0, 'sawtooth', 0.05);
      }
      this._lastStage = st.stage;
    }
  }

  _updateLootVisuals(now, me) {
    const cam = this.engine.camera.position;
    const R = this.quality === 'potato' ? 34 : this.quality === 'low' || this.isMobile() ? 44 : 62;
    if (now - this.lastLootCullAt > 300) {
      this.lastLootCullAt = now;
      for (const it of this.loot.values()) {
        const near = Math.abs(it.x - cam.x) < R && Math.abs(it.z - cam.z) < R && Math.abs(it.y - cam.y) < 40;
        if (near && !it.mesh) {
          it.mesh = buildLootVisual({ kind: it.kind, id: it.wid, rarity: it.r });
          it.mesh.position.set(it.x, it.y + 0.02, it.z);
          this.lootGroup.add(it.mesh);
        } else if (!near && it.mesh) {
          this.lootGroup.remove(it.mesh);
          it.mesh = null;
        }
      }
      for (const c of this.chests) {
        const near = Math.abs(c.x - cam.x) < R && Math.abs(c.z - cam.z) < R;
        if (near && !c.mesh) {
          c.mesh = buildChestMesh();
          c.mesh.position.set(c.x, c.y, c.z);
          c.mesh.rotation.y = c.ry || 0;
          if (c.opened) {
            c.mesh.userData.lid.rotation.x = -1.9;
            c.mesh.userData.glow.visible = false;
          }
          this.lootGroup.add(c.mesh);
        } else if (!near && c.mesh) {
          this.lootGroup.remove(c.mesh);
          c.mesh = null;
        }
      }
      for (const c of this.ammoBoxes) {
        const near = !c.opened && Math.abs(c.x - cam.x) < R && Math.abs(c.z - cam.z) < R;
        if (near && !c.mesh) {
          c.mesh = buildAmmoBoxMesh();
          c.mesh.position.set(c.x, c.y, c.z);
          this.lootGroup.add(c.mesh);
        } else if (!near && c.mesh) {
          this.lootGroup.remove(c.mesh);
          c.mesh = null;
        }
      }
    }
    const spin = now * 0.0015;
    for (const it of this.loot.values()) {
      if (!it.mesh) continue;
      const s = it.mesh.userData.spin;
      if (s) {
        s.rotation.y = spin + it.x;
        s.position.y = 0.35 + Math.sin(spin * 2 + it.z) * 0.06;
      }
    }
    for (const c of this.chests) {
      if (!c.mesh) continue;
      const data = c.mesh.userData;
      if (data.openedAt != null) {
        const t = THREE.MathUtils.clamp((now - data.openedAt) / 420, 0, 1);
        data.lid.rotation.x = -1.9 * (1 - Math.pow(1 - t, 3) + 0.045 * Math.sin(t * Math.PI));
        if (t === 1) delete data.openedAt;
      } else if (!c.opened && data.glow) {
        data.glow.scale.y = 1.56 + 0.09 * Math.sin(now * 0.003 + c.x);
      }
    }
  }

  _updateActorVisuals(now, dt) {
    const cam = this.engine.camera.position;
    const farD = this.quality === 'potato' ? 150 : 260;
    const nearD = this.quality === 'potato' ? 28 : 48;
    const me = this.actors.get(this.localId);
    for (const a of this.actors.values()) {
      const inBus = a.phase === 'bus';
      const d = Math.hypot(a.x - cam.x, a.z - cam.z);
      const showSelf = a.id === this.localId && (!this._firstPerson);
      let lod = !a.alive || inBus ? 2 : a.id === this.localId ? (showSelf ? 0 : 2) : d < nearD ? 0 : d < farD ? 1 : 2;
      if (!a.isAI && lod === 1) lod = 0;
      const m = this._ensureActorMesh(a, lod);
      if (!m) continue;
      m.position.set(a.x, a.y, a.z);
      m.rotation.z = 0;
      m.rotation.y = a.yaw + Math.PI;
      const gl = a.phase === 'glide';
      this._showGlider(a, gl);
      m.rotation.x = 0;
      if (lod !== 0 || !a.poser) continue;
      const local = a.id === this.localId;
      let key = local ? a.heldKeyNet || '' : a.isAI ? (a.wid ? `${a.wid}:${a.wr}` : a.netHeld || '') : a.netHeld || `pk:${a.pick}`;
      if (a.phase !== 'ground' || a.knocked || a.veh) key = '';
      holdItem(a.poser, key, this.TEX);
      const v = a.veh ? this.vehicles.get(a.veh) : null;
      const bike = v?.type === 'bike';
      if (v) {
        if (a.seat === 0) {
          this._seatPos(v, 0, m.position);
          m.rotation.y = v.yaw + Math.PI;
        }
        m.position.y = a.y + (bike ? 0.07 : -0.42);
        if (bike) m.rotation.z = -v.mesh.rotation.z;
      }
      let pitch = local ? this.camPitch : a.pitch || 0;
      if (a.isAI && a.ai?.target) {
        const t = this.actors.get(a.ai.target);
        if (t) pitch = Math.atan2(t.y - a.y, Math.hypot(t.x - a.x, t.z - a.z));
      }
      m.position.y += animateBody(a.poser, {
        phase: a.phase,
        moving: a.moving,
        crouch: a.crouch,
        knocked: a.knocked,
        onGround: a.onGround,
        pitch,
        aim: local ? this.input.ads : a.aiming || !!a.ai?.target,
        fireAt: a.lastFireAt || 0,
        reload: local && this.reloadUntil ? clamp(1 - (this.reloadUntil - now) / (this.reloadUntil - this.reloadStart), 0.001, 1) : 0,
        use: local && this.useUntil ? clamp(1 - (this.useUntil - now) / (this.useUntil - this.useStart), 0.001, 1) : 0,
        now,
        dt: Math.max(dt, 0.001),
        x: a.x,
        z: a.z,
        yaw: a.yaw,
        veh: !!v,
        bike,
      });
      if (local && this.pullAt && now - this.pullAt < 260) {
        // the new tool comes up from the side
        const q = 1 - (now - this.pullAt) / 260;
        a.poser.gun.position.y -= q * q * 0.35;
      }
    }
    // hide the local avatar when scoped
    const self = me && me.mesh;
    if (self) self.visible = !this._isScoped() && !(this._camDist < 0.75 && !me.veh);
  }

  _updateCamera(me, now, dt, t) {
    const cam = this.engine.camera;
    let target = me;
    if (me && !me.alive) {
      const cur = this.spectateId && this.actors.get(this.spectateId);
      if (!cur || !cur.alive) {
        this.spectateId = null;
        this.spectateNext(true);
      }
      if (this.spectateId) target = this.actors.get(this.spectateId);
    }
    if (!target) return;
    // over the right shoulder: every value glides, so nothing ever snaps
    const mine = target === me;
    const hold = mine ? this._selSlot() : null;
    let dist = 3.35;
    let right = 0.74;
    let height = target.crouch ? 1.28 : 1.72;
    let fov = 78;
    let soft = 9;
    if (target.phase === 'bus') {
      dist = 22;
      right = 0;
      height = 6;
    } else if (target.phase === 'fall' || target.phase === 'glide') {
      dist = target.phase === 'fall' ? 7.8 : 6.6;
      right = 0;
      height = 2.4;
      fov = target.phase === 'fall' ? 88 : 80;
      soft = 3;
    } else if (this.buildMode || this.editing) {
      dist = 4.1;
      right = 0.62;
      height = target.crouch ? 1.4 : 1.95;
      fov = 82;
    } else if (this.input.ads && mine) {
      const w = hold && hold.kind === 'weapon' ? ROYALE_WEAPONS[hold.id] : null;
      dist = 1.55;
      right = 0.56;
      height = target.crouch ? 1.2 : 1.62;
      fov = 78 / (w ? w.zoom : 1.25);
      soft = 16;
    } else if (mine && target.moving && this.input.sprint && this.input.fwd > 0.3 && !target.crouch) {
      dist = 3.6;
      fov = 84;
    }
    if (target.veh) {
      dist = this.input.ads && mine && me.seat ? 3.4 : 7.4;
      right = 0;
      height = 2.1;
      const v = this.vehicles.get(target.veh);
      fov = 74 + Math.min(16, Math.abs(v?.speed || 0) * 0.5);
    }
    if (mine && me.knocked) {
      dist = 3.6;
      height = 0.9;
    }
    this._firstPerson = this._isScoped();
    const C = this._cam || (this._cam = { dist, right, height, y: target.y, free: 1, id: target.id });
    if (C.id !== target.id || Math.abs(C.y - target.y) > 6) Object.assign(C, { id: target.id, y: target.y, dist, right, height });
    const k = 1 - Math.exp(-soft * dt);
    C.dist += (dist - C.dist) * k;
    C.right += (right - C.right) * k;
    C.height += (height - C.height) * k;
    // steps and ramps do not shake the view
    C.y += (target.y - C.y) * (target.onGround === false ? 1 : 1 - Math.exp(-16 * dt));
    if (Math.abs(C.y - target.y) > 0.9) C.y = target.y + Math.sign(C.y - target.y) * 0.9;
    dist = C.dist;
    right = C.right;
    height = C.height;
    let ty = C.y;
    if (this._firstPerson) {
      dist = 0;
      right = 0;
      height = 1.6;
      ty = target.y;
    }
    const yaw = mine || !me || !me.alive ? this.camYaw : target.yaw;
    const pitch = clamp(this.camPitch + this.recoil * 0.5, -1.45, 1.45);
    const cy = Math.cos(pitch);
    const fx = -Math.sin(yaw) * cy;
    const fy = Math.sin(pitch);
    const fz = -Math.cos(yaw) * cy;
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const world = this.world;
    // shoulder first: never put the pivot inside a wall
    let side = right;
    if (right > 0.05) {
      const h = world.raycast(target.x, ty + height, target.z, rx, 0, rz, right + 0.25);
      if (h.dist < right + 0.25) side = Math.max(0, h.dist - 0.25);
    }
    const px = target.x + rx * side;
    const py = ty + height;
    const pz = target.z + rz * side;
    if (dist > 0) {
      // three thin rays instead of one: corners do not pop in front of the lens
      let ok = dist;
      for (const [ox, oy] of [[0, 0], [0.2, 0.1], [-0.2, 0.1]]) {
        const h = world.raycast(px + rx * ox, py + oy, pz + rz * ox, -fx, -fy, -fz, dist + 0.25);
        ok = Math.min(ok, Math.max(0.3, h.dist - 0.25));
      }
      const f = ok / dist;
      // in at once, out slowly
      C.free = f < C.free ? f : C.free + (f - C.free) * (1 - Math.exp(-6 * dt));
      dist *= C.free;
    }
    let cx = px - fx * dist;
    let cyy = py - fy * dist;
    let cz = pz - fz * dist;
    if (dist > 0) cyy = Math.max(cyy, terrainHeight(cx, cz) + 0.3);
    this.shake = Math.max(0, (this.shake || 0) - dt * 3.2);
    const sh = this.shake * this.shake * 0.045 * (this.input.ads ? 0.5 : 1);
    this._camDist = Math.hypot(cx - px, cyy - py, cz - pz);
    cam.position.set(cx, cyy, cz);
    cam.rotation.order = 'YXZ';
    cam.rotation.set(pitch + Math.sin(now * 0.067) * sh, yaw + Math.sin(now * 0.083) * sh, Math.sin(now * 0.051) * sh * 0.7);
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov += (fov - cam.fov) * (1 - Math.exp(-(this.input.ads ? 16 : 9) * dt));
      cam.updateProjectionMatrix();
    }
  }

  // ---------------- fx ----------------
  _tracer(from, to, cls) {
    this.fx.tracer(from.x, from.y, from.z, to.x, to.y, to.z, cls);
  }

  _listener() {
    const me = this.actors.get(this.localId);
    return me && me.alive ? me : (this.spectateId && this.actors.get(this.spectateId)) || me;
  }

  _playFx(f) {
    const [sx, sy, sz, ex, ey, ez, cls, who] = f;
    if (who === this.localId) return;
    const cam = this.engine.camera.position;
    const d = Math.hypot(sx - cam.x, sz - cam.z);
    if (d < 260) {
      this.fx.tracer(sx, sy, sz, ex, ey, ez, cls);
      if (Math.hypot(ex - cam.x, ez - cam.z) < 60) this.fx.impact(ex, ey, ez);
    }
    const src = this.actors.get(who);
    const L = this._listener();
    if (L && src !== L && (!src || src.team !== L.team)) this.radar.push('shot', who || `${Math.round(sx)}`, sx, sy, sz, L, performance.now());
    if (d < 320) {
      const dx = sx - cam.x;
      const dz = sz - cam.z;
      const L = Math.hypot(dx, dz) || 1;
      const yaw = this.engine.camera.rotation.y;
      const pan = (dx / L) * Math.cos(yaw) - (dz / L) * Math.sin(yaw);
      playRoyaleShot(cls, clamp(1 - d / 320, 0.04, 1), pan);
    }
  }

  _impactFx(p, hex) {
    this.fx.impact(p.x, p.y, p.z, hex);
  }

  _sparkleAt(x, y, z, color) {
    this.fx.sparkle(x, y, z, color);
  }

  _explosionFx(x, y, z, s) {
    this.fx.explosion(x, y, z, s);
    this._boomSound(x, z);
  }

  _updateFx(now, dt) {
    const cam = this.engine.camera;
    this.fx.step(dt, (this.engine.renderer.domElement.height || 700) / (2 * Math.tan((cam.fov * Math.PI) / 360)));
  }

  _near(x, z, r) {
    const c = this.engine.camera.position;
    return Math.abs(x - c.x) < r && Math.abs(z - c.z) < r;
  }

  // =========================================================
  // LOCAL ELIMINATION / FINISH
  // =========================================================
  _onLocalEliminated(by) {
    if (this._localDeadShown) return;
    this._localDeadShown = true;
    const killer = by || null;
    this.spectateId = killer && killer.alive ? killer.id : this._firstAliveMate()?.id || null;
    this.input.fire = false;
    this._banner(killer ? `Eliminato da ${killer.name}` : 'Sei stato eliminato', '#ef4444', 4000);
    // in solo the team placement arrives with teamOut; in teams we wait for the whole team
  }

  _onTeamOut(place) {
    if (this.resultSent) return;
    this.resultSent = true;
    const res = {
      place,
      total: this.totalTeams,
      kills: this.myKills,
      won: place === 1,
      ranked: this.ranked,
      teamSize: this.teamSize,
    };
    this.myResult = res;
    this.onFinish(res);
    this._showResultCard(res);
  }

  _firstAliveMate() {
    const me = this.actors.get(this.localId);
    if (!me) return null;
    return this._teammates(me).find((m) => m.alive) || null;
  }

  spectateNext(preferMates = false) {
    const me = this.actors.get(this.localId);
    if (me && me.alive) return;
    if (preferMates) {
      const mate = this._firstAliveMate();
      if (mate) {
        this.spectateId = mate.id;
        return;
      }
    }
    const alive = [...this.actors.values()].filter((a) => a.alive && a.phase !== 'bus');
    if (!alive.length) return;
    const idx = alive.findIndex((a) => a.id === this.spectateId);
    this.spectateId = alive[(idx + 1) % alive.length].id;
  }

  _showFinish(standings, winnerTeam) {
    this.ended = true;
    if (!this.resultSent) {
      const mine = standings.find((s) => s[0] === this.localId);
      this._onTeamOut(mine ? mine[2] : 1);
    }
    this.finalStandings = standings;
    this._hudDirty = true;
    if (this.myResult) this._showResultCard(this.myResult, true);
  }

  // =========================================================
  // HUD
  // =========================================================
  _buildHud() {
    const old = document.getElementById('royale-hud');
    if (old) old.remove();
    const root = document.createElement('div');
    root.id = 'royale-hud';
    root.innerHTML = `
      <div class="ry-topright">
        <canvas id="ry-minimap" width="200" height="200"></canvas>
        <div class="ry-stats">
          <span class="ry-stat" title="Zona"><i>${ICO.time}</i><b id="ry-storm-time">0:00</b></span>
          <span class="ry-stat" title="Giocatori in vita"><i>${ICO.alive}</i><b id="ry-alive">0</b></span>
          <span class="ry-stat" title="Eliminazioni"><i>${ICO.kill}</i><b id="ry-kills">0</b></span>
        </div>
        <div class="ry-poi" id="ry-poi"></div>
      </div>
      <div class="ry-feed" id="ry-feed"></div>
      <div class="ry-team" id="ry-team"></div>
      <div class="ry-banner" id="ry-banner"></div>
      <div class="ry-cross" id="ry-cross"><span></span><span></span><span></span><span></span><i class="ry-hitmark" id="ry-hitmark"></i></div>
      <canvas class="ry-radar" id="ry-radar" width="380" height="380"></canvas>
      <div class="ry-brk" id="ry-brk"><span id="ry-brk-n"></span><div><i id="ry-brk-f"></i></div></div>
      <div class="ry-speed" id="ry-speed"><b id="ry-kmh">0</b><small>km/h</small><div><i id="ry-carhp"></i></div></div>
      <div class="ry-scope" id="ry-scope"></div>
      <div class="ry-dmglayer" id="ry-dmglayer"></div>
      <div class="ry-dmgdirs" id="ry-dmgdirs"></div>
      <div class="ry-storm-tint" id="ry-storm-tint"></div>
      <div class="ry-hitflash" id="ry-hitflash"></div>
      <div class="ry-prompt" id="ry-prompt"></div>
      <div class="ry-progress" id="ry-progress"><div class="ry-progress-ring"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" class="bg"/><circle cx="20" cy="20" r="17" class="fg" id="ry-progress-fg"/></svg></div><span id="ry-progress-lbl"></span></div>
      <div class="ry-phase" id="ry-phase"></div>
      <div class="ry-vitals">
        <div class="ry-bar ry-shield"><div class="ry-fill" id="ry-sh-fill"></div><span id="ry-sh-txt">0</span></div>
        <div class="ry-bar ry-health"><div class="ry-fill" id="ry-hp-fill"></div><span id="ry-hp-txt">100</span></div>
      </div>
      <div class="ry-blind" id="ry-blind"></div>
      <div class="ry-kit">
        <div class="ry-matpop" id="ry-matpop"></div>
        <div class="ry-ammo" id="ry-ammo"></div>
        <div class="ry-mats" id="ry-mats"></div>
        <div class="ry-hotbar" id="ry-hotbar"></div>
        <div class="ry-pieces" id="ry-pieces"></div>
      </div>
      <div class="ry-hint" id="ry-hint"></div>
      <div class="ry-map" id="ry-map"><canvas id="ry-bigmap" width="640" height="640"></canvas><div class="ry-map-hint">[M] chiudi mappa · [N] visualizza suoni sì/no</div></div>
      <div class="ry-result" id="ry-result"></div>
      <div class="ry-touch" id="ry-touch">
        <button class="ry-tbtn ry-t-jump" data-act="jump" aria-label="Salta">${ICO.jump}</button>
        <button class="ry-tbtn ry-t-ads" data-act="ads" aria-label="Mira">${ICO.ads}</button>
        <button class="ry-tbtn ry-t-build" data-act="build" aria-label="Costruisci">${ICO.build}</button>
        <button class="ry-tbtn ry-t-edit" data-act="edit" aria-label="Modifica">${ICO.edit}</button>
        <button class="ry-tbtn ry-t-reset" data-act="resetedit" aria-label="Annulla modifica">${ICO.reset}</button>
        <button class="ry-tbtn ry-t-brake" data-act="brake" aria-label="Freno">${ICO.brake}</button>
        ${BUILD_PIECES.map((b) => `<button class="ry-tbtn ry-t-pc ry-t-pc-${b.t}" data-act="piece:${b.t}" aria-label="${b.name}">${ICO[b.t]}</button>`).join('')}
      </div>
    `;
    document.body.appendChild(root);
    this.hudRoot = root;
    const refs = new Map();
    this.$ = (id) => {
      let el = refs.get(id);
      if (el === undefined) refs.set(id, (el = root.querySelector(`#${id}`)));
      return el;
    };
    this.radar = new SoundRadar(this.$('ry-radar'));
    this.mmCanvas = this.$('ry-minimap');
    this.bigCanvas = this.$('ry-bigmap');
    root.querySelectorAll('.ry-tbtn').forEach((b) => {
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.touchAction(b.dataset.act, true);
      });
      for (const e2 of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(e2, () => /^(brake|piece)/.test(b.dataset.act) && this.touchAction(b.dataset.act, false));
    });
    this.$('ry-pieces').addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-pc]');
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      this.setBuildMode(true, b.dataset.pc);
    });
    this.$('ry-mats').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this._nextMat();
    });
    this.$('ry-touch').addEventListener('touchend', (e) => e.cancelable && e.preventDefault(), { passive: false });
    this.$('ry-hotbar').addEventListener('pointerdown', (e) => {
      const slot = e.target.closest('[data-slot]');
      if (!slot) return;
      e.preventDefault();
      e.stopPropagation();
      this._select(+slot.dataset.slot);
      // keep the finger on a slot to throw that thing on the ground
      clearTimeout(this._dropHold);
      if (+slot.dataset.slot > 0) this._dropHold = setTimeout(() => this.active && this.touchAction('drop', true), 650);
    });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) this.$('ry-hotbar').addEventListener(ev, () => clearTimeout(this._dropHold));
    this.mmCanvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.touchAction('map', true);
    });
    this.bigCanvas.addEventListener('pointerdown', (e) => {
      const r = this.bigCanvas.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * ROYALE_MAP_SIZE - ROYALE_MAP_SIZE / 2;
      const z = ((e.clientY - r.top) / r.height) * ROYALE_MAP_SIZE - ROYALE_MAP_SIZE / 2;
      this.marker = { x, z };
      playRoyaleUiBlip(1);
    });
    this._hudDirty = true;
    this._hudCache = {};
  }

  _text(id, v) {
    if (this._hudCache[id] === v) return;
    this._hudCache[id] = v;
    const el = this.$(id);
    if (el) el.textContent = v;
  }

  _style(id, prop, v) {
    const k = `${id}~${prop}`;
    if (this._hudCache[k] === v) return;
    this._hudCache[k] = v;
    const el = this.$(id);
    if (el) el.style[prop] = v;
  }

  _banner(text, color = '#fff', ms = 2000) {
    const el = this.$ && this.$('ry-banner');
    if (!el) return;
    el.textContent = text;
    el.style.color = color;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(this._bannerT);
    this._bannerT = setTimeout(() => el.classList.remove('show'), ms);
  }

  _pushKill(by, v, w, knock, storm) {
    const el = this.$ && this.$('ry-feed');
    if (!el || !v) return;
    const mine = (by && by.id === this.localId) || v.id === this.localId;
    const row = document.createElement('div');
    row.className = `ry-feed-row${mine ? ' mine' : ''}`;
    const verb = storm ? (knock ? 'è crollato nel Blackout' : 'è stato divorato dal Blackout') : knock ? 'ha atterrato' : 'ha eliminato';
    const soloVerb = storm ? verb : w === 'Abbandono' ? 'ha abbandonato la partita' : w === 'Dissanguato' ? 'è stato eliminato' : 'è stato eliminato';
    row.innerHTML = storm || !by || by.id === v.id
      ? `<b>${esc(v.name)}</b> ${soloVerb}`
      : `<b>${esc(by.name)}</b> ${verb} <b>${esc(v.name)}</b>${w ? ` <i>· ${esc(w)}</i>` : ''}`;
    el.prepend(row);
    while (el.children.length > 6) el.lastChild.remove();
    setTimeout(() => row.classList.add('fade'), 6500);
    setTimeout(() => row.remove(), 7400);
  }

  /** "+9 legno" next to the materials; repeated hits add up */
  _matPop(id, n) {
    const el = this.$ && this.$('ry-matpop');
    if (!el) return;
    const now = performance.now();
    const L = this.matPopLast;
    if (L && L.id === id && now - L.at < 1600 && L.el.isConnected) {
      L.n += n;
      L.at = now;
      L.el.innerHTML = `+${L.n} ${ICO[`m_${id}`]}`;
      L.el.classList.remove('go');
      void L.el.offsetWidth;
      L.el.classList.add('go');
      return;
    }
    const d = document.createElement('div');
    d.className = 'go';
    d.innerHTML = `+${n} ${ICO[`m_${id}`]}`;
    el.append(d);
    d.addEventListener('animationend', () => d.remove());
    this.matPopLast = { id, n, at: now, el: d };
  }

  _spawnDmgNumber(targetId, d, hs, shield) {
    const a = this.actors.get(targetId);
    if (!a) return;
    this.dmgNumbers.push({
      x: a.x + (Math.random() - 0.5) * 0.6,
      y: a.y + 1.9,
      z: a.z,
      d,
      hs,
      shield,
      born: performance.now(),
      el: null,
    });
  }

  _renderHud(now, t, me) {
    if (!this.hudRoot) return;
    const st = this.stormNow || this.stormState(t);
    const dead = !me || !me.alive;
    if (this._hudCache.dead !== dead) {
      this._hudCache.dead = dead;
      this.hudRoot.classList.toggle('ry-dead', dead);
    }
    // stats
    let alive = 0;
    for (const a of this.actors.values()) if (a.alive) alive++;
    this._text('ry-alive', String(alive));
    this._text('ry-kills', String(this.myKills));
    const stTxt = st.stage === 'final' ? '—' : fmtTime(st.endsIn);
    this._text('ry-storm-time', stTxt);
    const stat = this.$('ry-storm-time')?.parentElement;
    if (stat) stat.classList.toggle('closing', st.stage === 'shrink');

    // phase line (bus / fall)
    let phaseTxt = '';
    if (me && me.alive) {
      if (me.phase === 'bus') {
        phaseTxt = t < this.busStart ? `Il pullman parte tra ${Math.ceil(this.busStart - t)}…` : t < this.busStart + 2.5 ? 'Porte in apertura…' : this.isMobile() ? 'Tocca SALTA per lanciarti!' : '[SPAZIO] Lanciati dal pullman';
      } else if (me.phase === 'fall') {
        const h = Math.round(me.y - this.world.groundAt(me.x, me.z, me.y));
        phaseTxt = `Altitudine ${h} m · ${this.isMobile() ? 'SALTA' : '[SPAZIO]'} apri il paracadute`;
      } else if (me.phase === 'glide') {
        phaseTxt = `Altitudine ${Math.round(me.y - this.world.groundAt(me.x, me.z, me.y))} m`;
      } else if (me.knocked) phaseTxt = 'A TERRA — striscia verso un compagno';
    } else if (this.spectateId) {
      const s = this.actors.get(this.spectateId);
      phaseTxt = s ? `Stai osservando ${s.name} · [TAB] cambia` : '';
    }
    this._text('ry-phase', phaseTxt);

    // vitals
    if (me) {
      const hp = Math.max(0, Math.round(me.hp));
      const sh = Math.max(0, Math.round(me.sh));
      if (this._hudCache.hp !== hp) {
        this._hudCache.hp = hp;
        this.$('ry-hp-fill').style.width = `${hp}%`;
        this._text('ry-hp-txt', String(hp));
      }
      if (this._hudCache.sh !== sh) {
        this._hudCache.sh = sh;
        this.$('ry-sh-fill').style.width = `${(sh / ROYALE_MAX_SHIELD) * 100}%`;
        this._text('ry-sh-txt', String(sh));
      }
    }

    // hotbar + ammo
    const s = this._selSlot();
    if (this._hudDirty || this._hudCache.sel !== this.sel) {
      this._hudCache.sel = this.sel;
      const pk = getPickaxe(this.getPickaxeId());
      const pic = (id, o = {}) => {
        const u = weaponPicture(id, { w: 160, h: 160, TEX: this.TEX, ...o });
        return u ? `<img alt="" src="${u}">` : '';
      };
      const on = this.buildMode || this.editing;
      const sel = (i) => (this.sel === i && !on ? ' sel' : '');
      let html = `<div class="ry-slot ry-slot-pick${sel(0)}" data-slot="0" style="--rc:#64748b">${pic(`pick:${this.getPickaxeId()}`, { pick: pk })}<span class="ry-key">F</span></div>`;
      this.slots.forEach((sl, i) => {
        if (!sl) html += `<div class="ry-slot empty${sel(i + 1)}" data-slot="${i + 1}"><span class="ry-key">${i + 1}</span></div>`;
        else {
          const gun = sl.kind === 'weapon';
          const D = gun ? ROYALE_WEAPONS[sl.id] : ROYALE_CONSUMABLES[sl.id];
          const n = gun ? (D.melee ? '' : sl.mag) : sl.count;
          html += `<div class="ry-slot${sel(i + 1)}${gun && !D.melee && !sl.mag ? ' dry' : ''}" data-slot="${i + 1}" title="${esc(D.name)}" style="--rc:${RARITIES[gun ? sl.r : D.rarity].color}">${pic(modelId(sl.id), { livery: gun ? this.getLivery(sl.id) : null })}<span class="ry-cnt">${n}</span><span class="ry-key">${i + 1}</span></div>`;
        }
      });
      this.$('ry-hotbar').innerHTML = html;
      this.$('ry-mats').innerHTML = ROYALE_MAT_IDS.map((m) => `<span class="ry-mat${on && this.buildMat === m ? ' sel' : ''}${this.mats[m] < ROYALE_BUILD_COST ? ' low' : ''}">${ICO[`m_${m}`]}<b>${this.mats[m]}</b></span>`).join('');
      this.$('ry-pieces').innerHTML = on ? BUILD_PIECES.map((b) => `<div class="ry-pc${this.buildPiece === b.t && !this.editing ? ' sel' : ''}" data-pc="${b.t}">${ICO[b.t]}<span class="ry-key">${b.key}</span></div>`).join('') : '';
      this.hudRoot.classList.toggle('ry-building', !!on);
      this.hudRoot.classList.toggle('ry-editing', !!this.editing);
      const mob = this.isMobile();
      this.$('ry-hint').innerHTML = mob ? '' : this.editing ? '<kbd>Clic</kbd> scegli i quadri <kbd>Destro</kbd> azzera <kbd>G</kbd> conferma' : on ? '<kbd>Clic</kbd> costruisci <kbd>Destro</kbd> materiale <kbd>G</kbd> modifica <kbd>Q</kbd> armi' : '';
      let ammoHtml = '';
      let name = this.sel === 0 || !s ? pk.name : '';
      let rar = null;
      if (s && s.kind === 'weapon') {
        const w = ROYALE_WEAPONS[s.id];
        name = w.name;
        rar = RARITIES[s.r];
        if (!w.melee) ammoHtml = `<div class="ry-ammo-main"><b>${s.mag}</b><span>${this.ammo[w.ammo] || 0}</span></div>`;
      } else if (s && s.kind === 'item') {
        name = ROYALE_CONSUMABLES[s.id].name;
        rar = RARITIES[ROYALE_CONSUMABLES[s.id].rarity];
      }
      this.$('ry-ammo').innerHTML = on ? '' : `<div class="ry-ammo-name">${rar ? `<i style="background:${rar.color}">${rar.name}</i>` : ''}${esc(name)}</div>${ammoHtml}`;
      this._hudDirty = false;
    }

    // crosshair bloom
    const w = s && s.kind === 'weapon' && !ROYALE_WEAPONS[s.id].melee ? ROYALE_WEAPONS[s.id] : null;
    let spread = w ? (w.hipSpread && !this.input.ads ? w.hipSpread : (w.spread + this.bloom) * (this.input.ads ? 0.45 : 1)) : 0.02;
    if (me && me.moving) spread *= 1.5;
    const gap = Math.round(6 + spread * 520);
    if (this._hudCache.gap !== gap) {
      this._hudCache.gap = gap;
      this.$('ry-cross').style.setProperty('--gap', `${gap}px`);
    }
    const crossVis = me && me.alive && me.phase === 'ground' && !this._isScoped() && !this.mapOpen;
    this._style('ry-cross', 'display', crossVis && !(me.veh && me.seat === 0) ? 'block' : 'none');
    this._style('ry-scope', 'display', this._isScoped() ? 'block' : 'none');
    const hm = this.$('ry-hitmark');
    const hmOn = this.hitMarkerAt && now - this.hitMarkerAt < 180;
    this._style('ry-hitmark', 'opacity', hmOn ? '1' : '0');
    if (hmOn) hm.classList.toggle('head', !!this.hitMarkerHead);

    // prompt
    let prompt = '';
    if (me && me.alive && me.phase === 'ground' && !me.knocked && !me.veh) {
      const tgt = this._interactCached(me, now);
      const key = this.isMobile() ? '' : '[E] ';
      if (tgt) {
        if (tgt.type === 'loot') prompt = `${key}Raccogli <b style="color:${tgt.it.kind === 'weapon' ? RARITIES[tgt.it.r].color : tgt.it.kind === 'item' ? RARITIES[ROYALE_CONSUMABLES[tgt.it.wid].rarity].color : '#e5e7eb'}">${esc(this._lootLabel(tgt.it))}</b>`;
        else if (tgt.type === 'car') prompt = `${key}${tgt.name}`;
        else if (tgt.type === 'chest') prompt = `${key}Apri il forziere`;
        else if (tgt.type === 'abox') prompt = `${key}Apri la cassa munizioni`;
        else if (tgt.type === 'revive') prompt = `${this.isMobile() ? 'Tieni USA' : 'Tieni premuto [E]'}: rianima ${esc(tgt.a.name)}`;
      }
    }
    if (this.isMobile() && now - (this._canEditAt || 0) > 220) {
      this._canEditAt = now;
      const b = me?.alive && me.phase === 'ground' && !this.editing ? this._lookBuild(me) : null;
      this.hudRoot.classList.toggle('ry-canedit', !!b && b.team === me.team && !b.pending);
    }
    this.touchCtx = {
      interactLabel: me?.veh ? 'ESCI' : prompt ? { loot: 'PRENDI', car: 'GUIDA', chest: 'APRI', abox: 'APRI', revive: 'RIANIMA' }[this._interactCached(me, now)?.type] || 'USA' : '',
      holding: !!this.reviveTarget,
      crouching: !!me?.crouch,
      lowAmmo: this._lowAmmo(),
    };
    if (this._hudCache.prompt !== prompt) {
      this._hudCache.prompt = prompt;
      const el = this.$('ry-prompt');
      el.innerHTML = prompt;
      el.style.display = prompt ? 'block' : 'none';
    }

    // progress ring (reload / use / revive)
    let prog = 0;
    let plbl = '';
    if (this.reloadUntil) {
      const tot = this.reloadUntil - this.reloadStart;
      prog = 1 - (this.reloadUntil - now) / tot;
      plbl = 'Ricarica';
    } else if (this.useUntil) {
      prog = 1 - (this.useUntil - now) / (this.useUntil - this.useStart);
      plbl = ROYALE_CONSUMABLES[this.useItem]?.name || '';
    } else if (this.reviveTarget) {
      prog = (now - this.reviveStart) / 4500;
      plbl = 'Rianimazione';
    }
    const pEl = this.$('ry-progress');
    if (pEl) this._style('ry-progress', 'display', prog > 0 ? 'flex' : 'none');
    if (prog > 0) {
      this.$('ry-progress-fg').style.strokeDashoffset = String(107 * (1 - clamp(prog, 0, 1)));
      this._text('ry-progress-lbl', plbl);
    }

    // storm tint + hit flash
    const outside = me && me.alive && me.phase !== 'bus' && Math.hypot(me.x - st.cur.x, me.z - st.cur.z) > st.cur.r;
    this._style('ry-storm-tint', 'opacity', outside ? '1' : '0');
    if (this.blind || this._hudCache['ry-blind~opacity'] !== '0') {
      this.blind = Math.max(0, (this.blind || 0) - 0.006);
      this._style('ry-blind', 'opacity', this.blind ? Math.min(1, this.blind * 2.2).toFixed(2) : '0');
    }
    this.hitFlash = Math.max(0, this.hitFlash - 0.05);
    this._style('ry-hitflash', 'opacity', (this.hitFlash * 0.6).toFixed(2));

    // structure under attack
    const bb = this.breakBar;
    const bbOn = bb && now < bb.until;
    this._style('ry-brk', 'display', bbOn ? 'block' : 'none');
    if (bbOn) {
      const left = bb.piece.dead ? 0 : clamp((bb.piece.build ? bb.piece.hp : bb.piece.shown ?? bb.piece.maxHp) / bb.piece.maxHp, 0.04, 1);
      this._text('ry-brk-n', PIECE_LABEL[bb.piece.kind] || 'Struttura');
      this._style('ry-brk-f', 'width', `${Math.round(left * 100)}%`);
    }
    // speedometer
    const veh = me && me.veh ? this.vehicles.get(me.veh) : null;
    this._style('ry-speed', 'display', veh ? 'flex' : 'none');
    if (this._hudCache.inCar !== !!veh) {
      this._hudCache.inCar = !!veh;
      this.hudRoot.classList.toggle('ry-incar', !!veh && me.seat === 0);
    }
    if (veh) {
      this._text('ry-kmh', String(Math.round(Math.abs(veh.speed) * 3.6)));
      this._style('ry-carhp', 'width', `${Math.round(clamp(veh.hp / veh.T.hp, 0, 1) * 100)}%`);
    }
    // sound ring
    const focus = this._listener();
    if (focus) this.radar.draw(now, focus, this.engine.camera.rotation.y, Math.min(400, Math.min(window.innerWidth, window.innerHeight) * 0.62));

    // damage numbers
    const layer = this.$('ry-dmglayer');
    const cam = this.engine.camera;
    const W = window.innerWidth;
    const H = window.innerHeight;
    for (let i = this.dmgNumbers.length - 1; i >= 0; i--) {
      const n = this.dmgNumbers[i];
      const age = (now - n.born) / 1000;
      if (age > 0.9) {
        n.el && n.el.remove();
        this.dmgNumbers.splice(i, 1);
        continue;
      }
      if (!n.el) {
        n.el = document.createElement('div');
        n.el.className = `ry-dmg${n.hs ? ' hs' : ''}${n.shield ? ' sh' : ''}`;
        n.el.textContent = String(n.d);
        layer.appendChild(n.el);
      }
      _v.set(n.x, n.y + age * 0.8, n.z).project(cam);
      if (_v.z > 1) {
        n.el.style.display = 'none';
        continue;
      }
      n.el.style.display = 'block';
      n.el.style.transform = `translate(${((_v.x + 1) / 2) * W}px, ${((1 - _v.y) / 2) * H}px) translate(-50%,-50%) scale(${1.25 - age * 0.4})`;
      n.el.style.opacity = String(1 - Math.max(0, age - 0.5) * 2.5);
    }

    // damage direction indicators
    const dd = this.$('ry-dmgdirs');
    this.dmgDirs = this.dmgDirs.filter((d) => d.until > now);
    if (me && this.dmgDirs.length) {
      dd.innerHTML = this.dmgDirs
        .map((d) => {
          const ang = Math.atan2(d.x - me.x, d.z - me.z);
          const rel = wrapAngle(ang - (this.camYaw + Math.PI));
          return `<i style="transform: rotate(${(-rel * 180) / Math.PI}deg); opacity:${clamp((d.until - now) / 1200, 0, 1)}"></i>`;
        })
        .join('');
    } else if (dd.innerHTML) dd.innerHTML = '';

    // team list
    if (this.teamSize > 1 && me && (!this._teamAt || now - this._teamAt > 250)) {
      this._teamAt = now;
      const rows = [me, ...this._teammates(me)].map((a, i) => {
        const hp = Math.max(0, Math.round(a.hp));
        const sh = Math.max(0, Math.round(a.sh));
        const status = !a.alive ? 'out' : a.knocked ? 'down' : '';
        return `<div class="ry-mate ${status}"><span class="dot" style="background:${TEAM_COLORS[i % 4]}"></span><b>${esc(a.name)}</b><div class="mbar"><i class="s" style="width:${sh}%"></i></div><div class="mbar"><i class="h" style="width:${hp}%"></i></div></div>`;
      });
      this.$('ry-team').innerHTML = rows.join('');
    }

    // POI name under minimap
    if (me && (!this._poiAt || now - this._poiAt > 500)) {
      this._poiAt = now;
      let poi = null;
      for (const p of ROYALE_POIS) if (Math.hypot(me.x - p.x, me.z - p.z) < p.r + 10) poi = p;
      this._text('ry-poi', poi ? poi.name : '');
    }

    // maps
    if (!this._mmAt || now - this._mmAt > (this.isMobile() ? 130 : 80)) {
      this._mmAt = now;
      this._drawMinimap(me, st, t);
    }
    const mapEl = this.$('ry-map');
    if (mapEl) this._style('ry-map', 'display', this.mapOpen ? 'flex' : 'none');
    if (this.mapOpen && (!this._bmAt || now - this._bmAt > 120)) {
      this._bmAt = now;
      this._drawBigMap(me, st, t);
    }
    this._style('ry-touch', 'display', this.isMobile() ? 'block' : 'none');
  }

  _drawMinimap(me, st, t) {
    const c = this.mmCanvas;
    const ctx = c.getContext('2d');
    const N = c.width;
    const focus = me && me.alive ? me : (this.spectateId && this.actors.get(this.spectateId)) || me;
    if (!focus) return;
    const span = focus.phase === 'bus' || focus.phase === 'fall' ? 520 : 240; // metres shown
    const sc = N / span;
    const img = this.world.mapImage;
    const pxPerM = img.width / ROYALE_MAP_SIZE;
    const sx = (focus.x + ROYALE_MAP_SIZE / 2 - span / 2) * pxPerM;
    const sy = (focus.z + ROYALE_MAP_SIZE / 2 - span / 2) * pxPerM;
    ctx.fillStyle = '#1e5f8f';
    ctx.fillRect(0, 0, N, N);
    ctx.drawImage(img, sx, sy, span * pxPerM, span * pxPerM, 0, 0, N, N);
    const toX = (x) => (x - focus.x) * sc + N / 2;
    const toY = (z) => (z - focus.z) * sc + N / 2;
    // storm: shade outside current circle
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, N, N);
    ctx.arc(toX(st.cur.x), toY(st.cur.z), st.cur.r * sc, 0, Math.PI * 2, true);
    ctx.fillStyle = 'rgba(120,40,200,0.42)';
    ctx.fill('evenodd');
    ctx.restore();
    if (st.stage !== 'pre') {
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(toX(st.next.x), toY(st.next.z), st.next.r * sc, 0, Math.PI * 2);
      ctx.stroke();
    }
    // bus path
    if (t < this.busStart + this.busDur) {
      const b = this.init.bus;
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(toX(b.ax), toY(b.az));
      ctx.lineTo(toX(b.bx), toY(b.bz));
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // marker
    if (this.marker) {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(toX(this.marker.x), toY(this.marker.z), 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // teammates
    if (me) {
      this._teammates(me).forEach((m, i) => {
        if (!m.alive) return;
        ctx.fillStyle = TEAM_COLORS[(i + 1) % 4];
        ctx.beginPath();
        ctx.arc(toX(m.x), toY(m.z), 4, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    // player arrow
    ctx.save();
    ctx.translate(N / 2, N / 2);
    ctx.rotate(-(focus === me ? this.camYaw : focus.yaw));
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    // recent noises on the minimap
    if (this.radar.on) {
      const now = performance.now();
      for (const e of this.radar.list.values()) {
        if (e.kind === 'chest' || e.until < now) continue;
        ctx.globalAlpha = Math.min(1, (e.until - now) / e.life + 0.15);
        ctx.fillStyle = e.kind === 'step' ? '#ffffff' : e.kind === 'car' ? '#fbbf24' : '#ff4a3a';
        const x = clamp(toX(e.x), 6, N - 6);
        const y = clamp(toY(e.z), 6, N - 6);
        ctx.beginPath();
        ctx.arc(x, y, e.kind === 'step' ? 3 : 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  _drawBigMap(me, st, t) {
    const c = this.bigCanvas;
    const ctx = c.getContext('2d');
    const N = c.width;
    const sc = N / ROYALE_MAP_SIZE;
    const toX = (x) => (x + ROYALE_MAP_SIZE / 2) * sc;
    const toY = (z) => (z + ROYALE_MAP_SIZE / 2) * sc;
    ctx.fillStyle = '#1e5f8f';
    ctx.fillRect(0, 0, N, N);
    ctx.drawImage(this.world.mapImage, 0, 0, N, N);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    for (let i = 1; i < 10; i++) {
      ctx.beginPath();
      ctx.moveTo((i * N) / 10, 0);
      ctx.lineTo((i * N) / 10, N);
      ctx.moveTo(0, (i * N) / 10);
      ctx.lineTo(N, (i * N) / 10);
      ctx.stroke();
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, N, N);
    ctx.arc(toX(st.cur.x), toY(st.cur.z), st.cur.r * sc, 0, Math.PI * 2, true);
    ctx.fillStyle = 'rgba(120,40,200,0.38)';
    ctx.fill('evenodd');
    ctx.restore();
    if (st.stage !== 'pre') {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(toX(st.next.x), toY(st.next.z), st.next.r * sc, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.font = "bold 12px 'Plus Jakarta Sans', sans-serif";
    ctx.textAlign = 'center';
    for (const p of ROYALE_POIS) {
      ctx.fillStyle = 'rgba(15,23,42,0.75)';
      const w = ctx.measureText(p.name.toUpperCase()).width + 10;
      ctx.fillRect(toX(p.x) - w / 2, toY(p.z) - 9, w, 17);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(p.name.toUpperCase(), toX(p.x), toY(p.z) + 4);
    }
    if (t < this.busStart + this.busDur) {
      const b = this.init.bus;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(toX(b.ax), toY(b.az));
      ctx.lineTo(toX(b.bx), toY(b.bz));
      ctx.stroke();
      ctx.setLineDash([]);
      const bp = this._busPos(t);
      ctx.fillStyle = '#f5b700';
      ctx.fillRect(toX(bp.x) - 6, toY(bp.z) - 4, 12, 8);
    }
    if (this.marker) {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(toX(this.marker.x), toY(this.marker.z), 6, 0, Math.PI * 2);
      ctx.fill();
    }
    if (me) {
      this._teammates(me).forEach((m, i) => {
        if (!m.alive) return;
        ctx.fillStyle = TEAM_COLORS[(i + 1) % 4];
        ctx.beginPath();
        ctx.arc(toX(m.x), toY(m.z), 5, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.save();
      ctx.translate(toX(me.x), toY(me.z));
      ctx.rotate(-this.camYaw);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(8, 8);
      ctx.lineTo(0, 4);
      ctx.lineTo(-8, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  _showResultCard(res, final = false) {
    const el = this.$ && this.$('ry-result');
    if (!el) return;
    const won = res.place === 1;
    const rankHtml = res.rankInfo
      ? `<div class="ry-rank"><div class="ry-rank-name" style="color:${res.rankInfo.color}">${esc(res.rankInfo.name)}</div><div class="ry-rank-bar"><i style="width:${Math.min(100, res.rankInfo.pct)}%"></i></div><div class="ry-rank-delta ${res.rankInfo.delta >= 0 ? 'up' : 'down'}">${res.rankInfo.delta >= 0 ? '+' : ''}${res.rankInfo.delta}%${res.rankInfo.promoted ? ' · PROMOZIONE!' : ''}</div></div>`
      : '';
    el.innerHTML = `
      <div class="ry-result-card ${won ? 'win' : ''}">
        <div class="ry-result-place">${won ? '#1' : `#${res.place}`}</div>
        <div class="ry-result-title">${won ? 'VITTORIA A CALVANICO!' : 'PARTITA FINITA'}</div>
        <div class="ry-result-sub">Eliminazioni: <b>${res.kills}</b> · ${res.teamSize > 1 ? 'Squadre' : 'Giocatori'}: ${res.total}${res.ranked ? ' · Ranked' : ''}</div>
        ${rankHtml}
        <div class="ry-result-btns">
          ${final || !this.isSimHost ? '<button class="ry-btn" data-r="lobby">Torna alla lobby</button>' : ''}
          ${!final ? '<button class="ry-btn ghost" data-r="spec">Osserva</button>' : ''}
        </div>
        ${this.isSimHost && !final ? '<div class="ry-result-note">Sei l’host: resta finché la partita non finisce per tutti.</div>' : ''}
      </div>`;
    el.style.display = 'flex';
    if (won && final) {
      this._banner('#1 VITTORIA!', '#f5c518', 5000);
      playTone(523, 0.2, 'square', 0.08);
      setTimeout(() => playTone(659, 0.2, 'square', 0.08), 160);
      setTimeout(() => playTone(784, 0.4, 'square', 0.08), 320);
    }
    el.querySelectorAll('[data-r]').forEach((b) =>
      b.addEventListener('click', () => {
        if (b.dataset.r === 'spec') {
          el.style.display = 'none';
          this.spectateNext();
        } else this.onExitRequest?.();
      })
    );
  }

  // the local player quits mid-match: report the placement they had reached
  forfeit() {
    if (!this.active || this.resultSent || this.ended) return;
    const me = this.actors?.get(this.localId);
    if (!me) return;
    const teams = new Set();
    for (const a of this.actors.values()) if (a.alive) teams.add(a.team);
    const place = Math.max(1, teams.size);
    this.resultSent = true;
    this.myResult = { place, total: this.totalTeams, kills: this.myKills, won: false, ranked: this.ranked, teamSize: this.teamSize };
    this.onFinish(this.myResult);
    if (this.isSimHost) {
      // the host's character drops out of the match for everyone else too
      for (const m of [me, ...this._teammates(me).filter((x) => x.isAI)]) if (m.alive) this._eliminate(m, null, 'Abbandono', false, false);
      try {
        this._broadcastTick(performance.now());
      } catch {}
    }
  }

  // a human left the match (quit or disconnected): the host removes their character
  dropPlayer(code, name) {
    if (!this.actors) return;
    const a = [...this.actors.values()].find((x) => !x.isAI && String(x.id).toLowerCase() === String(code).toLowerCase());
    if (!a || !a.alive || a.id === this.localId) return;
    a.leftMatch = true;
    if (this.isSimHost) this._eliminate(a, null, 'Abbandono', false, false);
  }

  setRankInfo(info) {
    if (this.myResult) {
      this.myResult.rankInfo = info;
      this._showResultCard(this.myResult, this.ended);
    }
  }
}

Object.assign(CalvanicoRoyaleMode.prototype, RoyalePlay, RoyaleBuild);

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
function r2(v) {
  return Math.round(v * 100) / 100;
}

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < String(s).length; i++) {
    h ^= String(s).charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h | 0;
}

function raySphere(o, d, cx, cy, cz, r) {
  const ox = o.x - cx;
  const oy = o.y - cy;
  const oz = o.z - cz;
  const b = ox * d.x + oy * d.y + oz * d.z;
  const c = ox * ox + oy * oy + oz * oz - r * r;
  const disc = b * b - c;
  if (disc < 0) return -1;
  const t = -b - Math.sqrt(disc);
  return t > 0 ? t : -1;
}

function rayCylinder(o, d, cx, cz, r, y0, y1) {
  const ox = o.x - cx;
  const oz = o.z - cz;
  const a = d.x * d.x + d.z * d.z;
  if (a < 1e-8) return -1;
  const b = ox * d.x + oz * d.z;
  const c = ox * ox + oz * oz - r * r;
  const disc = b * b - a * c;
  if (disc < 0) return -1;
  const t = (-b - Math.sqrt(disc)) / a;
  if (t <= 0) return -1;
  const y = o.y + d.y * t;
  if (y < y0 || y > y1) return -1;
  return t;
}

// line icons of the HUD: one stroke weight, no emoji
const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;
const ICO = {
  time: svg('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/>'),
  alive: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>'),
  kill: svg('<circle cx="12" cy="12" r="8"/><path d="M12 1v6M12 17v6M1 12h6M17 12h6"/>'),
  jump: svg('<path d="M12 19V6M6 12l6-6 6 6M6 21h12"/>'),
  ads: svg('<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>'),
  build: svg('<path d="M3 21V10l9-7 9 7v11zM9 21v-7h6v7"/>'),
  edit: svg('<path d="M4 4h16v16H4zM4 9.3h16M4 14.6h16M9.3 4v16M14.6 4v16"/><path d="M9.3 9.3h5.3v5.3H9.3z" fill="currentColor"/>'),
  reset: svg('<path d="M4 5v5h5"/><path d="M4.6 10A8 8 0 1 1 4 14"/>'),
  map: svg('<path d="M9 4 3 6.5v13L9 17l6 3 6-2.5v-13L15 7zM9 4v13M15 7v13"/>'),
  brake: svg('<circle cx="12" cy="12" r="6"/><path d="M12 9v3.5M12 15.2v.1M4 6a10 10 0 0 0 0 12M20 6a10 10 0 0 1 0 12"/>'),
  w: svg('<path d="M4 4h16v16H4zM4 9.3h16M4 14.6h16M10 4v5.3M15 9.3v5.3M10 14.600V20"/>'),
  f: svg('<path d="M2 14l10-5 10 5-10 5zM7 11.500l10 5M17 11.500l-10 5"/>'),
  r: svg('<path d="M3 20h5v-4.500h5V11h4V6.500h4"/><path d="M21 6.500V20H3"/>'),
  c: svg('<path d="M12 5 2 16l10 4 10-4zM12 5v15"/>'),
  m_wood: '<svg viewBox="0 0 24 24" aria-hidden="true"><g transform="rotate(-24 12 12)"><rect x="2" y="5" width="20" height="4.200" rx="1" fill="#c08a54"/><rect x="2" y="10" width="20" height="4.200" rx="1" fill="#a87341"/><rect x="2" y="15" width="20" height="4.200" rx="1" fill="#d19d66"/></g></svg>',
  m_stone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 13h9v6H2zM12.500 13H22v6h-9.500z" fill="#a9a69d"/><path d="M6 5.500h11v6H6z" fill="#c9c6bd"/></svg>',
  m_metal: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h14l3 9H2z" fill="#8fa6b7"/><path d="M7.500 5h9L19 9H5z" fill="#c9d9e4"/></svg>',
};

function makeTag(text, color) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 48;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(15,23,42,0.7)';
  ctx.fillRect(0, 0, 256, 48);
  ctx.fillStyle = color;
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(text).slice(0, 16), 128, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(1.6, 0.3, 1);
  s.renderOrder = 10;
  return s;
}
