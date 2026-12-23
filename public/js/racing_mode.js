import { getLookSens, touchBoost } from './look_settings.js';
import * as THREE from 'three';
import {
  RACE_TRACKS,
  RACE_ITEMS,
  RACE_DIFFICULTIES,
  SQUAD_COLORS,
  computeVehicleStats,
  sanitizeCarConfig,
  sanitizeBikeConfig,
  sanitizeVehicleType,
} from './config.js';
import { RaceWorld } from './race_world.js';
import { createVantaCarMesh, createSuperbikeMesh } from './vehicles.js';
import {
  createManholeProjectileMesh,
  createRpgProjectileMesh,
  createBlueShellProjectileMesh,
  createTrapHazardMesh,
  createOilSlickMesh,
  createShockwaveRingMesh,
} from './racing_engine.js';
import {
  playRaceCountdown,
  playRaceBoost,
  playManholeClang,
  playItemPickup,
  playLapFanfare,
  playRPGExplosion,
  playEMPPulse,
  updateRaceEngineAudio,
  stopRaceEngineAudio,
  playThunder,
  playBlackout,
} from './audio.js';
import { createUnthrottledTicker } from './network.js';

const ITEM_POOL = [
  'manhole',
  'turbo_coffee',
  'rpg_shell',
  'emp_shield',
  'extinguisher_trap',
  'oil_slick',
  'shock_wave',
  'nitro_refill',
];

const CATCHUP_ITEMS = ['turbo_coffee', 'emp_shield', 'rpg_shell', 'nitro_refill', 'shock_wave'];

function formatRaceTime(sec) {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${tenths}`;
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class CalvanicoRacingMode {
  constructor({ engine, TEX, net, onFeed, onFinish, isMobile }) {
    this.isMobile = isMobile || (() => false);
    this.engine = engine;
    this.TEX = TEX;
    this.net = net;
    this.onFeed = onFeed || (() => {});
    this.onFinish = onFinish || (() => {});

    this.active = false;
    this.isSimHost = false;
    this.localCode = '';
    this.trackDef = RACE_TRACKS[0];
    this.totalLaps = 3;
    this.difficulty = 'normal';
    this.diffSpec = RACE_DIFFICULTIES.normal;
    this.friendlyFire = true;
    this.activeRaceEntities = [];

    this.world = null;
    this.racers = new Map();
    this.racerMeshes = new Map();
    this.hazards = [];
    this.hazardMeshes = new Map();
    this.shockFx = [];

    this.phase = 'countdown';
    this.countdownStartAt = 0;
    this.raceStartedAt = 0;
    this.lastCountdownStage = -1;
    this.camMode = 'chase';
    this.lastHostBroadcastAt = 0;
    this.lastClientSendAt = 0;
    this.lastHudAt = 0;
    this.lastMmAt = 0;
    this.lastBumpSoundAt = 0;
    this.lastFullBagToastAt = 0;
    this.hazardSeq = 1;
    this.finishedBroadcasted = false;
    this.finishPendingAt = 0;
    this.pendingFinishStandings = null;

    // Wrong-way directional HUD state
    this.wrongWayActive = false;
    this.wrongWayArrowDeg = 180;

    // Offscreen static track minimap cache
    this._mmBaseCanvas = null;
    this._mmBounds = null;
    this._hudCache = {};

    // Post-finish live spectator & provisional standings state
    this.spectateTargetId = null;
    this.allHumansDoneAt = 0;

    // Reusable vectors (zero per-frame allocations)
    this._camTarget = new THREE.Vector3();
    this._camLook = new THREE.Vector3();
  }

  _findRacer(id) {
    if (!id) return null;
    const direct = this.racers.get(id);
    if (direct) return direct;
    const lower = String(id).trim().toLowerCase();
    for (const r of this.racers.values()) {
      if (String(r.id || '').trim().toLowerCase() === lower) return r;
    }
    return null;
  }

  _getLocalRacer() {
    return this._findRacer(this.localCode);
  }

  stopRace() {
    this.stop();
  }

  promoteToSimHost() {
    if (!this.active) return;
    this.isSimHost = true;
    this.onFeed('👑 Sei diventato il nuovo Host della gara! La corsa continua!', '#f5c518');
  }

  cycleSpectator(dir = 1) {
    if (!this.active) return;
    const activeRacers = Array.from(this.racers.values()).filter((r) => !r.finished);
    const pool = activeRacers.length > 0 ? activeRacers : Array.from(this.racers.values());
    if (pool.length === 0) return;
    // Prefer human teammates first in cycling order
    pool.sort((a, b) => (a.isAI === b.isAI ? a.place - b.place : a.isAI ? 1 : -1));
    const idx = pool.findIndex((r) => r.id === this.spectateTargetId);
    const nextIdx = idx < 0 ? 0 : (idx + dir + pool.length) % pool.length;
    this.spectateTargetId = pool[nextIdx].id;
  }

  forceFinishWait() {
    if (!this.active || !this.isSimHost || this.finishedBroadcasted) return;
    this._finalizeRaceNow(performance.now());
  }

  start({ initState, localCode, isSimHost }) {
    this.stop();
    this.active = true;
    this.localCode = localCode;
    this.isSimHost = !!isSimHost;
    this.finishedBroadcasted = false;
    this.finishPendingAt = 0;
    this.pendingFinishStandings = null;
    this.spectateTargetId = null;
    this.allHumansDoneAt = 0;
    this.wrongWayActive = false;
    this.wrongWayArrowDeg = 180;
    this._hudCache = {};
    this._mmBaseCanvas = null;
    this._mmBounds = null;

    const trackId = initState?.trackId || 'calvanico_school';
    this.trackDef = RACE_TRACKS.find((t) => t.id === trackId) || RACE_TRACKS[0];
    this.totalLaps = Math.max(1, Math.min(5, initState?.laps || this.trackDef.laps || 3));
    this.difficulty = RACE_DIFFICULTIES[initState?.difficulty] ? initState.difficulty : 'normal';
    this.diffSpec = RACE_DIFFICULTIES[this.difficulty] || RACE_DIFFICULTIES.normal;
    this.friendlyFire = initState?.friendlyFire !== undefined ? !!initState.friendlyFire : true;
    this.activeRaceEntities = Array.isArray(initState?.activeRaceEntities) ? initState.activeRaceEntities : [];

    const quality = this.engine.qualityLevel || 'medium';

    // Switch engine scene cleanly to racing world
    this.engine.lobbyGroup.visible = false;
    this.engine.gameGroup.visible = false;
    if (this.engine.liveryPreviewGroup) this.engine.liveryPreviewGroup.visible = false;
    if (this.engine.lobbyCarGroup) this.engine.lobbyCarGroup.visible = false;

    const sc = this.engine.scene;
    const rd = this.engine.renderer;
    this._saved = { bg: sc.background, fog: sc.fog, env: sc.environment, envI: sc.environmentIntensity, far: this.engine.camera.far, shadow: rd?.shadowMap?.autoUpdate };
    sc.background = new THREE.Color(this.trackDef.fogColor);
    sc.fog = new THREE.FogExp2(this.trackDef.fogColor, this.trackDef.fogDensity * (quality === 'potato' ? 1.7 : 1));
    this.engine.camera.fov = 68;
    this.engine.camera.far = 1250;
    this.engine.camera.updateProjectionMatrix();

    this.world = new RaceWorld(this.trackDef, this.TEX, {
      quality,
      isMobile: this.isMobile(),
      activeRaceEntities: this.activeRaceEntities,
    });
    this.engine.scene.add(this.world.group);
    this.world.onThunder = () => playThunder(0.5);
    this.world.onBlackout = () => playBlackout();
    if (quality === 'high' || quality === 'medium') sc.environment = this.world.makeEnv(rd) || sc.environment;
    else if (this._saved.env) sc.environment = null;
    sc.environmentIntensity = this.trackDef.night > 0.5 ? 0.75 : 0.6;
    // colour of the street lamps on the player's own car
    this.carLight = quality === 'high' || (quality === 'medium' && !this.isMobile()) ? new THREE.PointLight(0xffffff, 0, 12, 1.4) : null;
    if (this.carLight) this.world.group.add(this.carLight);

    // Hide finish banner & wrong-way banner cleanly on start
    const fb = document.getElementById('race-finish-banner');
    if (fb) fb.style.display = 'none';
    const ww = document.getElementById('race-wrong-way');
    if (ww) ww.style.display = 'none';

    // Build grid racers (human squad + selected animatronic bots)
    const roster = Array.isArray(initState?.racers) ? initState.racers : [];
    const totalGrid = roster.length;
    const localLower = String(localCode || '').trim().toLowerCase();
    roster.forEach((entry, idx) => {
      const row = Math.floor(idx / 2);
      const col = idx % 2 === 0 ? -4.5 : 4.5;
      const startT = (1 - ((row + 1) * 8.2) / this.world.totalLength + 1) % 1;
      const s = this.world.sampleAt(startT);
      const x = s.x + s.rx * col;
      const z = s.z + s.rz * col;
      const vehicleType = sanitizeVehicleType(entry.vehicleType);
      const carCfg = sanitizeCarConfig(entry.carConfig);
      const bikeCfg = sanitizeBikeConfig(entry.bikeConfig);
      const stats = computeVehicleStats(vehicleType, carCfg, bikeCfg);
      const isLocal = !entry.isAI && String(entry.id || '').trim().toLowerCase() === localLower;
      if (isLocal) {
        this.localCode = entry.id;
      }

      const racer = {
        id: entry.id,
        name: entry.name,
        isAI: !!entry.isAI,
        stuckTimer: 0,
        lastProgressSnap: -1,
        entityId: entry.entityId || null,
        vehicleType,
        carConfig: carCfg,
        bikeConfig: bikeCfg,
        stats,
        scale: entry.scale || 1,
        skill: entry.skill || 0.95,
        accent: entry.accent || SQUAD_COLORS[idx % SQUAD_COLORS.length].hex,
        x,
        y: 0,
        z,
        yaw: s.yaw,
        speed: 0,
        vxBump: 0,
        vzBump: 0,
        steer: 0,
        drifting: false,
        driftDir: 0,
        driftCharge: 0,
        nitro: 40, // Separate Nitro tank (0..100), spent with [F] / [Q]
        nitroActive: false,
        boostUntil: 0,
        shieldUntil: 0,
        spinUntil: 0,
        invulnUntil: 0,
        lastWallHitAt: 0,
        items: [], // Strict max 2 items queue for BOTH players and AI!
        itemRollUntil: 0,
        lap: 1,
        sectorMask: 0, // 4-sector bitmask (bits 0..3) for 100% reliable lap counting
        lastSampleIdx: Math.floor(startT * this.world.sampleCount),
        progress: -0.02 - idx * 0.0005,
        finished: false,
        finishTime: 0,
        place: idx + 1,
        laneTarget: (Math.random() - 0.5) * (this.world.roadWidth * 0.45),
        aiNextLaneAt: 4000 + idx * 900,
        aiNextUseAt: 7500 + idx * 1400,
        aiNitroUntil: 0,
        targetX: x,
        targetZ: z,
        targetYaw: s.yaw,
        wheelSpin: 0,
      };
      this.racers.set(racer.id, racer);

      const meshOpts = {
        quality,
        animatronicId: racer.isAI ? racer.entityId : null,
        TEX: this.TEX,
        scale: racer.scale,
        label: racer.name,
        labelColor: racer.accent,
        isLocal,
      };
      const mesh =
        vehicleType === 'bike'
          ? createSuperbikeMesh(bikeCfg, meshOpts)
          : createVantaCarMesh(carCfg, meshOpts);
      mesh.position.set(x, this.world.groundY(x, z), z);
      mesh.rotation.y = s.yaw;
      if (this.world.shadows) mesh.traverse((o) => { if (o.isMesh && !o.material?.transparent) o.castShadow = true; });
      this.world.group.add(mesh);
      this.racerMeshes.set(racer.id, mesh);
    });

    this.phase = 'countdown';
    this.countdownStartAt = performance.now();
    this.raceStartedAt = this.countdownStartAt + 3400;
    this.lastCountdownStage = -1;
    this.lastAmbushAt = this.raceStartedAt + 3500;
    this.world.setStartLightsState(0);

    // Unthrottled background network ticker prevents freeze/desync if either tab is backgrounded!
    if (this._netTicker) {
      try { this._netTicker(); } catch {}
      this._netTicker = null;
    }
    this._netTicker = createUnthrottledTicker(() => {
      if (!this.active) return;
      const now = performance.now();
      if (this.isSimHost) {
        if (now - this.lastHostBroadcastAt >= 50) {
          this.lastHostBroadcastAt = now;
          this._broadcastRaceTick(now);
        }
      } else {
        const meNow = this._getLocalRacer();
        if (meNow && now - this.lastClientSendAt >= 50) {
          this.lastClientSendAt = now;
          this._sendLocalRaceState(meNow, now);
        }
      }
    }, 55);

    const me = this.racers.get(this.localCode);
    if (me) {
      const bx = me.x + Math.sin(me.yaw) * 11.2;
      const bz = me.z + Math.cos(me.yaw) * 11.2;
      const gy = this.world.groundY(me.x, me.z);
      this.engine.camera.position.set(bx, gy + 4.4, bz);
      this.engine.camera.lookAt(me.x, gy + 1.4, me.z);
    }

    const botCount = roster.filter((r) => r.isAI).length;
    const ffTxt = this.friendlyFire ? 'Scontri Auto ON' : 'Passa-Attraverso Amici ON';
    this.onFeed(
      `🏁 ${this.trackDef.name} (${this.totalLaps} giri · ${this.diffSpec.label} · ${botCount} Bot · ${ffTxt})`,
      '#f5c518'
    );
    return totalGrid;
  }

  promoteToSimHost(flag = true) {
    this.isSimHost = !!flag;
  }

  stop() {
    this.active = false;
    if (this._netTicker) {
      try { this._netTicker(); } catch {}
      this._netTicker = null;
    }
    stopRaceEngineAudio();
    if (this.world && this.world.group) {
      this.engine.scene.remove(this.world.group);
      this.world.dispose();
      const sc = this.engine.scene;
      const v = this._saved;
      if (v) {
        sc.background = v.bg;
        sc.fog = v.fog;
        sc.environment = v.env;
        sc.environmentIntensity = v.envI;
        this.engine.camera.far = v.far;
        this.engine.camera.updateProjectionMatrix();
      }
      this._saved = null;
      this.carLight = null;
    }
    this.world = null;
    this.racers.clear();
    this.racerMeshes.clear();
    this.hazards = [];
    this.hazardMeshes.clear();
    this.shockFx = [];
    this._mmBaseCanvas = null;
    this._mmBounds = null;
    const ww = document.getElementById('race-wrong-way');
    if (ww) ww.style.display = 'none';
    const fb = document.getElementById('race-finish-banner');
    if (fb) fb.style.display = 'none';
    const ls = document.getElementById('race-live-standings');
    if (ls) ls.style.display = 'none';
    const sb = document.getElementById('race-spectate-bar');
    if (sb) sb.style.display = 'none';
  }

  /** look around while driving: drag (phone) or hold a mouse button; it comes back by itself */
  onLook(dx, dy, touch = false) {
    if (!this.active || this.phase === 'finished') return;
    const k = getLookSens('gp', touch) * (touch ? touchBoost(dx, dy) : 1.6);
    this.lookYaw = Math.max(-Math.PI, Math.min(Math.PI, (this.lookYaw || 0) - dx * k));
    this.lookPitch = Math.max(-0.25, Math.min(0.75, (this.lookPitch || 0) + dy * k * 0.6));
    this.lookAt = performance.now();
  }

  toggleCamera() {
    this.camMode = this.camMode === 'chase' ? 'hood' : 'chase';
  }

  resetLocalToTrack() {
    const me = this._getLocalRacer();
    if (!me || !this.world || this.phase !== 'racing') return;
    const closest = this.world.findClosestSample(me.x, me.z, me.lastSampleIdx);
    me.x = closest.sample.x;
    me.z = closest.sample.z;
    me.yaw = closest.sample.yaw;
    me.speed = Math.min(me.speed, 16);
    me.vxBump = 0;
    me.vzBump = 0;
    me.spinUntil = 0;
    this.wrongWayActive = false;
    this.onFeed('🔄 Auto riposizionata sulla carreggiata!', '#38bdf8');
  }

  // Single-press Nitro toggle on [F] / [Q] — requires >= 50% gauge, burns until empty or pressed again!
  triggerNitro() {
    if (!this.active || this.phase !== 'racing') return;
    const me = this._getLocalRacer();
    if (!me || me.finished) return;
    if (me.nitroActive) {
      me.nitroActive = false;
      return;
    }
    if (me.nitro >= 50) {
      me.nitroActive = true;
      playRaceBoost();
      this.onFeed('🔥 NITRO ATTIVATO!', '#38bdf8');
    } else {
      this.onFeed(`⛽ Nitro al ${Math.round(me.nitro)}% — serve almeno il 50% per attivarlo!`, '#f59e0b');
    }
  }

  // Triggered on [SPAZIO], [E], or Left Click — consumes Slot 1, or cycles spectator after finish!
  triggerUseItem() {
    if (!this.active || this.phase !== 'racing') return;
    const me = this._getLocalRacer();
    if (!me) return;
    if (me.finished) {
      this.cycleSpectator(1);
      return;
    }
    if (!me.items || me.items.length === 0) return;

    const now = performance.now();
    // Wait briefly if roulette animation just started (<180ms)
    if (now < me.itemRollUntil - 340) return;

    const itemId = me.items.shift();
    if (!itemId) return;

    if (this.isSimHost) {
      this._executeItemAction(me, itemId, now);
    } else {
      if (itemId === 'turbo_coffee') {
        me.boostUntil = Math.max(me.boostUntil, now + 2300 * (me.stats?.boostMult || 1));
        playRaceBoost();
      } else if (itemId === 'nitro_refill') {
        me.nitro = 100;
        me.boostUntil = Math.max(me.boostUntil, now + 1000);
        playRaceBoost();
      } else if (itemId === 'emp_shield') {
        me.shieldUntil = Math.max(me.shieldUntil, now + 6200);
        playEMPPulse();
      } else if (itemId === 'shock_wave') {
        playEMPPulse();
        this._spawnShockwaveFx(me.x, me.z);
      } else {
        playManholeClang();
      }
      this.net?.send({
        type: 'RACE_USE_ITEM',
        itemId,
        x: Math.round(me.x * 100) / 100,
        z: Math.round(me.z * 100) / 100,
        yaw: Math.round(me.yaw * 1000) / 1000,
      });
    }
  }

  // =========================================================
  // NETWORK MESSAGE HANDLERS
  // =========================================================
  handleNetworkMessage(msg) {
    if (!this.active) return false;
    const now = performance.now();

    if (msg.type === 'RACE_TICK') {
      if (this.isSimHost) return true;
      if (Array.isArray(msg.racers)) {
        for (const r of msg.racers) {
          const rec = this.racers.get(r.id);
          if (!rec) continue;
          if (r.id === this.localCode) {
            rec.place = r.pl ?? rec.place;
            continue;
          }
          const dtTick = rec.lastNetTickAt ? (now - rec.lastNetTickAt) / 1000 : 0;
          if (dtTick > 0.015 && dtTick < 0.45 && typeof rec.targetX === 'number' && typeof rec.targetZ === 'number') {
            const dx = r.x - rec.targetX;
            const dz = r.z - rec.targetZ;
            if (Math.hypot(dx, dz) < 22) {
              rec.netVx = dx / dtTick;
              rec.netVz = dz / dtTick;
            } else {
              rec.netVx = 0;
              rec.netVz = 0;
              rec.x = r.x;
              rec.z = r.z;
            }
          } else {
            rec.netVx = 0;
            rec.netVz = 0;
          }
          rec.lastNetTickAt = now;
          rec.targetX = r.x;
          rec.targetZ = r.z;
          rec.targetY = r.h ?? 0;
          rec.targetPitch = r.p ?? 0;
          rec.targetYaw = r.y;
          rec.speed = r.sp ?? rec.speed;
          rec.drifting = !!r.dr;
          rec.boostUntil = r.bo ? now + 350 : 0;
          rec.shieldUntil = r.sh ? now + 350 : 0;
          rec.spinUntil = r.sn ? now + 350 : 0;
          rec.invulnUntil = r.iv ? now + 350 : 0;
          rec.lap = r.lp ?? rec.lap;
          rec.progress = r.pr ?? rec.progress;
          rec.place = r.pl ?? rec.place;
          rec.finished = !!r.fn;
          rec.finishTime = r.ft || rec.finishTime;
        }
      }
      if (Array.isArray(msg.hazards)) {
        this._syncHazardsFromHost(msg.hazards);
      }
      return true;
    }

    if (msg.type === 'RACE_HAZARD_FX') {
      if (msg.kind === 'explosion') playRPGExplosion();
      else if (msg.kind === 'shock_wave') playEMPPulse();
      else if (msg.kind === 'manhole_throw') playManholeClang();
      if (msg.msg) this.onFeed(msg.msg, msg.color || '#f97316');
      return true;
    }

    if (msg.type === 'RACE_HIT') {
      const me = this.racers.get(this.localCode);
      if (me && now > me.shieldUntil && now > me.invulnUntil) {
        me.spinUntil = now + 1150;
        me.invulnUntil = now + 2600;
        me.speed *= 0.42;
        playManholeClang();
        this.onFeed(msg.reason || '💥 Colpito da un ostacolo!', '#ef4444');
      }
      return true;
    }

    if (msg.type === 'RACE_EVENT') {
      if (msg.msg) this.onFeed(msg.msg, msg.color || '#f5c518');
      return true;
    }

    if (msg.type === 'RACE_FINISH') {
      this._enterFinishCelebration(now, msg.standings || this._buildStandings(), true);
      return true;
    }

    if (!this.isSimHost) return false;

    if (msg.type === 'RACE_STATE' && msg.code) {
      const r = this._findRacer(msg.code);
      if (r && !r.isAI) {
        const dtTick = r.lastRemoteStateAt ? (now - r.lastRemoteStateAt) / 1000 : 0;
        if (dtTick > 0.015 && dtTick < 0.45 && typeof r.targetX === 'number' && typeof r.targetZ === 'number') {
          const dx = msg.x - r.targetX;
          const dz = msg.z - r.targetZ;
          if (Math.hypot(dx, dz) < 22) {
            r.netVx = dx / dtTick;
            r.netVz = dz / dtTick;
          } else {
            r.netVx = 0;
            r.netVz = 0;
          }
        } else {
          r.netVx = 0;
          r.netVz = 0;
        }
        r.targetX = msg.x;
        r.targetZ = msg.z;
        r.targetY = msg.h ?? 0;
        r.targetPitch = msg.p ?? 0;
        r.targetYaw = msg.yaw;
        // Snap if far (>20m), otherwise let host update loop interpolate smoothly so dropped packets never freeze!
        if (Math.hypot((msg.x || 0) - r.x, (msg.z || 0) - r.z) > 20) {
          r.x = msg.x;
          r.z = msg.z;
          r.y = msg.h ?? 0;
          r.yaw = msg.yaw;
        }
        r.speed = msg.speed || 0;
        r.lastRemoteStateAt = now;
        r.lastNetTickAt = now;
        r.drifting = !!msg.drifting;
        r.lap = msg.lap || r.lap;
        r.progress = msg.progress ?? r.progress;
        if (msg.boost) r.boostUntil = Math.max(r.boostUntil, now + 300);
        if (msg.shield) r.shieldUntil = Math.max(r.shieldUntil, now + 300);
        if (msg.finished && !r.finished) {
          r.finished = true;
          r.finishTime = msg.finishTime || (now - this.raceStartedAt) / 1000;
          this._checkRaceCompletion(now);
        }
      }
      return true;
    }

    if (msg.type === 'RACE_USE_ITEM' && msg.code) {
      const r = this._findRacer(msg.code);
      if (r && msg.itemId) {
        if (typeof msg.x === 'number') r.x = msg.x;
        if (typeof msg.z === 'number') r.z = msg.z;
        if (typeof msg.yaw === 'number') r.yaw = msg.yaw;
        this._executeItemAction(r, msg.itemId, now);
      }
      return true;
    }

    return false;
  }

  // =========================================================
  // BALANCED ITEMS & HAZARDS (STRICTLY FROM ITEM BOXES ONLY!)
  // =========================================================
  _rollItemForRacer(racer) {
    // Blue Shell: a rare Mario-Kart-style equalizer, only ever handed to whoever is dead last.
    if (racer.place >= this.racers.size && this.racers.size >= 3 && Math.random() < 0.22) {
      return 'blue_shell';
    }
    if (racer.place >= 4 && Math.random() < 0.54) {
      return CATCHUP_ITEMS[Math.floor(Math.random() * CATCHUP_ITEMS.length)];
    }
    return ITEM_POOL[Math.floor(Math.random() * ITEM_POOL.length)];
  }

  _collectItemBox(racer, box, now) {
    box.respawnAt = now + 7200;
    const isLocal = racer.id === this.localCode;
    const hadRoom = racer.items.length < 2;

    if (hadRoom) {
      const pick = this._rollItemForRacer(racer);
      racer.items.push(pick);
      const def = RACE_ITEMS[pick];
      this.world?.triggerBoxBreakFx(box.x, 1.35, box.z, def ? parseInt(def.color.replace('#', '0x'), 16) : 0x38bdf8);
      if (isLocal) {
        racer.itemRollUntil = now + 520;
        playItemPickup();
        const slotTxt = racer.items.length === 1 ? 'Pronto [SPAZIO / Click]' : 'In coda (2/2)';
        if (def) this.onFeed(`📦 Preso: ${def.icon} ${def.name} · ${slotTxt}`, def.color);
      }
    } else {
      // Max 2 items reached: shatter box cleanly with zero extra item!
      this.world?.triggerBoxBreakFx(box.x, 1.35, box.z, 0x94a3b8);
      if (isLocal && now - this.lastFullBagToastAt > 2800) {
        this.lastFullBagToastAt = now;
        playManholeClang();
        this.onFeed('📦 Cubo rotto! Inventario pieno (max 2 oggetti).', '#94a3b8');
      }
    }
  }

  _spawnShockwaveFx(x, z) {
    if (!this.world) return;
    const ring = createShockwaveRingMesh();
    ring.position.set(x, this.world.groundY(x, z) + 0.35, z);
    ring.scale.setScalar(1.2);
    this.world.group.add(ring);
    this.shockFx.push({ mesh: ring, life: 0.45, maxLife: 0.45 });
  }

  _executeItemAction(racer, itemId, now) {
    const fx = -Math.sin(racer.yaw);
    const fz = -Math.cos(racer.yaw);

    if (itemId === 'turbo_coffee') {
      racer.boostUntil = Math.max(racer.boostUntil, now + 2250 * (racer.stats?.boostMult || 1));
      if (racer.id === this.localCode) playRaceBoost();
      this._broadcastRaceEvent(`⚡ ${racer.name} attiva TURBO CAFFÈ!`, '#38bdf8');
      return;
    }

    if (itemId === 'nitro_refill') {
      racer.nitro = 100;
      racer.boostUntil = Math.max(racer.boostUntil, now + 1100);
      if (racer.id === this.localCode) playRaceBoost();
      this._broadcastRaceEvent(`🔥 ${racer.name} ricarica NITRO al 100%!`, '#fb7185');
      return;
    }

    if (itemId === 'emp_shield') {
      racer.shieldUntil = Math.max(racer.shieldUntil, now + 6200);
      if (racer.id === this.localCode) playEMPPulse();
      this._broadcastRaceEvent(`🛡️ ${racer.name} attiva Scudo EMP!`, '#a855f7');
      return;
    }

    if (itemId === 'shock_wave') {
      this._spawnShockwaveFx(racer.x, racer.z);
      if (racer.id === this.localCode) playEMPPulse();
      let hitCount = 0;
      for (const other of this.racers.values()) {
        if (other.id === racer.id || other.finished) continue;
        if (!this.friendlyFire && !racer.isAI && !other.isAI) continue;
        if (now < other.invulnUntil) continue;
        const dx = other.x - racer.x;
        const dz = other.z - racer.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 15.5) {
          if (now < other.shieldUntil) {
            this._broadcastRaceEvent(`🛡️ ${other.name} blocca l'Onda d'Urto con lo Scudo!`, '#a855f7');
            continue;
          }
          hitCount++;
          const nx = dx / Math.max(0.1, dist);
          const nz = dz / Math.max(0.1, dist);
          other.vxBump = (other.vxBump || 0) + nx * 24;
          other.vzBump = (other.vzBump || 0) + nz * 24;
          other.spinUntil = now + 950;
          other.invulnUntil = now + 2200;
          other.speed *= 0.5;
          if (other.id === this.localCode) {
            playEMPPulse();
            this.onFeed(`💥 Travolto dall'Onda d'Urto di ${racer.name}!`, '#facc15');
          } else if (!other.isAI) {
            this.net?.send({
              type: 'RACE_HIT',
              targetCode: other.id,
              reason: `💥 Travolto dall'Onda d'Urto di ${racer.name}!`,
            });
          }
        }
      }
      this._broadcastHazardFx(
        'shock_wave',
        hitCount > 0 ? `💥 ${racer.name} scatena ONDA D'URTO (${hitCount} colpiti)!` : `💥 ${racer.name} rilascia un'Onda d'Urto!`,
        '#facc15'
      );
      return;
    }

    // Cap active track hazards so it never becomes spammy
    const maxHz = (this.diffSpec.maxHazards || 4) + 2;
    if (racer.isAI && this.hazards.length >= maxHz) return;

    if (itemId === 'manhole') {
      this._spawnHazard({
        kind: 'manhole',
        ownerId: racer.id,
        ownerName: racer.name,
        ownerIsHuman: !racer.isAI,
        x: racer.x + fx * 4.0,
        y: 0.7,
        z: racer.z + fz * 4.0,
        vx: fx * 76,
        vy: 4.4,
        vz: fz * 76,
        life: 4.2,
      });
      if (racer.id === this.localCode) playManholeClang();
      this._broadcastHazardFx('manhole_throw', `🕳️ ${racer.name} lancia un TOMBINO!`, '#e2e8f0');
      return;
    }

    if (itemId === 'rpg_shell') {
      // Lock onto nearest rival ahead (human OR AI — free-for-all combat!)
      let targetId = null;
      let bestDiff = 999;
      for (const other of this.racers.values()) {
        if (other.id === racer.id || other.finished) continue;
        if (!this.friendlyFire && !racer.isAI && !other.isAI) continue;
        if (other.progress > racer.progress && other.progress - racer.progress < bestDiff) {
          bestDiff = other.progress - racer.progress;
          targetId = other.id;
        }
      }
      // Fallback: if 1st place fires RPG, lock onto closest nearby rival behind/beside
      if (!targetId) {
        let bestDist = 75;
        for (const other of this.racers.values()) {
          if (other.id === racer.id || other.finished) continue;
          if (!this.friendlyFire && !racer.isAI && !other.isAI) continue;
          const d = Math.hypot(other.x - racer.x, other.z - racer.z);
          if (d < bestDist) {
            bestDist = d;
            targetId = other.id;
          }
        }
      }
      this._spawnHazard({
        kind: 'rpg',
        ownerId: racer.id,
        ownerName: racer.name,
        ownerIsHuman: !racer.isAI,
        targetId,
        x: racer.x + fx * 4.0,
        y: 1.05,
        z: racer.z + fz * 4.0,
        vx: fx * 82,
        vy: 0,
        vz: fz * 82,
        life: 5.0,
      });
      if (racer.id === this.localCode) playRPGExplosion();
      this._broadcastHazardFx('explosion', `🚀 ${racer.name} lancia un RAZZO RPG-7!`, '#ef4444');
      return;
    }

    if (itemId === 'blue_shell') {
      // Always locks onto whoever currently holds 1st place, however far ahead — unblockable on impact.
      let leaderId = null;
      let bestPlace = 999;
      for (const other of this.racers.values()) {
        if (other.id === racer.id || other.finished) continue;
        if (other.place < bestPlace) {
          bestPlace = other.place;
          leaderId = other.id;
        }
      }
      if (!leaderId) return;
      this._spawnHazard({
        kind: 'blue_shell',
        ownerId: racer.id,
        ownerName: racer.name,
        ownerIsHuman: !racer.isAI,
        targetId: leaderId,
        x: racer.x + fx * 4.0,
        y: 4.2,
        z: racer.z + fz * 4.0,
        vx: fx * 60,
        vy: 0,
        vz: fz * 60,
        life: 9.0,
      });
      if (racer.id === this.localCode) playRPGExplosion();
      this._broadcastHazardFx('explosion', `🔵 ${racer.name} scatena il GUSCIO BLU sul primo in classifica!`, '#2563eb');
      return;
    }

    if (itemId === 'extinguisher_trap') {
      this._spawnHazard({
        kind: 'trap',
        ownerId: racer.id,
        ownerName: racer.name,
        ownerIsHuman: !racer.isAI,
        x: racer.x - fx * 4.8,
        y: 0.1,
        z: racer.z - fz * 4.8,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 16,
      });
      this._broadcastRaceEvent(`🧯 ${racer.name} lascia una Trappola Estintore!`, '#f97316');
      return;
    }

    if (itemId === 'oil_slick') {
      this._spawnHazard({
        kind: 'oil',
        ownerId: racer.id,
        ownerName: racer.name,
        ownerIsHuman: !racer.isAI,
        x: racer.x - fx * 4.8,
        y: 0.05,
        z: racer.z - fz * 4.8,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 18,
      });
      this._broadcastRaceEvent(`🛢️ ${racer.name} versa una Chiazza d'Olio!`, '#14b8a6');
    }
  }

  _spawnHazard(h) {
    const hardCap = (this.diffSpec.maxHazards || 4) + 4;
    while (this.hazards.length >= hardCap) {
      this._removeHazardAt(0);
    }
    const id = `hz_${this.hazardSeq++}`;
    const rec = { id, ...h };
    this.hazards.push(rec);
    this._ensureHazardMesh(rec);
    return rec;
  }

  _ensureHazardMesh(h) {
    if (this.hazardMeshes.has(h.id) || !this.world) return;
    let mesh;
    if (h.kind === 'rpg') mesh = createRpgProjectileMesh();
    else if (h.kind === 'blue_shell') mesh = createBlueShellProjectileMesh();
    else if (h.kind === 'trap') mesh = createTrapHazardMesh();
    else if (h.kind === 'oil') mesh = createOilSlickMesh();
    else mesh = createManholeProjectileMesh();
    mesh.position.set(h.x, this.world.groundY(h.x, h.z) + (h.y || 0.6), h.z);
    this.world.group.add(mesh);
    this.hazardMeshes.set(h.id, mesh);
  }

  _syncHazardsFromHost(list) {
    const keep = new Set();
    for (const h of list) {
      keep.add(h.id);
      let existing = this.hazards.find((x) => x.id === h.id);
      if (!existing) {
        existing = { id: h.id, kind: h.k, x: h.x, y: h.y, z: h.z, vx: 0, vy: 0, vz: 0 };
        this.hazards.push(existing);
        this._ensureHazardMesh(existing);
      } else {
        existing.x = h.x;
        existing.y = h.y;
        existing.z = h.z;
      }
      const m = this.hazardMeshes.get(h.id);
      if (m) {
        m.position.set(h.x, this.world.groundY(h.x, h.z) + h.y, h.z);
        if (h.k === 'manhole') m.rotation.y += 0.25;
      }
    }
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      if (!keep.has(this.hazards[i].id)) {
        this._removeHazardAt(i);
      }
    }
  }

  _broadcastRaceEvent(msg, color) {
    this.onFeed(msg, color);
    if (this.isSimHost) this.net?.send({ type: 'RACE_EVENT', msg, color });
  }

  _broadcastHazardFx(kind, msg, color) {
    if (msg) this.onFeed(msg, color);
    if (this.isSimHost) this.net?.send({ type: 'RACE_HAZARD_FX', kind, msg, color });
  }

  // =========================================================
  // HARD GUARDRAIL WALL COLLISION (ELASTIC BOUNCE, NEVER INSTANT 0!)
  // =========================================================
  _applyHardWallContainment(racer, road, dt, now, isLocal = false) {
    const wallLat = road.maxLat - 0.55;
    if (Math.abs(road.lateral) <= wallLat) return false;

    const sideSign = Math.sign(road.lateral) || 1;
    const clampedLat = sideSign * wallLat;
    racer.x = road.sample.x + road.sample.rx * clampedLat;
    racer.z = road.sample.z + road.sample.rz * clampedLat;

    // Inward wall normal pointing back toward track center
    const nx = -sideSign * road.sample.rx;
    const nz = -sideSign * road.sample.rz;
    const fx = -Math.sin(racer.yaw);
    const fz = -Math.cos(racer.yaw);

    // Component of velocity directed INTO the wall (positive = hitting wall)
    const intoWall = -(fx * racer.speed * nx + fz * racer.speed * nz);
    const absSpd = Math.abs(racer.speed);
    const impactRatio = absSpd > 2 ? Math.max(0, Math.min(1, intoWall / absSpd)) : 0;

    // Fresh wall impact -> crisp elastic bounce + angle-scaled speed loss (NEVER drops to 0!)
    if (now - (racer.lastWallHitAt || 0) > 260) {
      racer.lastWallHitAt = now;
      const keepFactor = 1 - Math.min(0.36, 0.08 + impactRatio * 0.28);
      racer.speed *= keepFactor;
      const bounceMag = Math.min(18, 4.5 + intoWall * 0.42);
      racer.vxBump = (racer.vxBump || 0) + nx * bounceMag;
      racer.vzBump = (racer.vzBump || 0) + nz * bounceMag;
      if (isLocal && absSpd > 10 && now - this.lastBumpSoundAt > 240) {
        this.lastBumpSoundAt = now;
        playManholeClang();
      }
    } else {
      // Scraping gently along barrier: mild friction only, keeps sliding smoothly!
      racer.speed *= Math.max(0.82, 1 - 0.55 * dt);
      racer.vxBump = (racer.vxBump || 0) + nx * 2.2;
      racer.vzBump = (racer.vzBump || 0) + nz * 2.2;
    }

    // Gently deflect heading along wall tangent so nose doesn't stick into guardrail.
    // For AI, ALWAYS align forward along track tangent so an AI never gets pinned backwards!
    const tangDot = fx * road.sample.tx + fz * road.sample.tz;
    const alignYaw = (racer.isAI || tangDot >= 0) ? road.sample.yaw : wrapAngle(road.sample.yaw + Math.PI);
    const diff = wrapAngle(alignYaw - racer.yaw);
    racer.yaw = wrapAngle(racer.yaw + diff * Math.min(0.55, dt * (racer.isAI ? 9.0 : 6.5)));
    return true;
  }

  _stepJumpPhysics(racer, dt, now, isLocal = false) {
    const jumps = this.world?.jumps || [];
    let onRampHeight = 0;
    let rampSlopePitch = 0;
    let hitLaunchLip = null;

    for (const j of jumps) {
      const dx = racer.x - j.x;
      const dz = racer.z - j.z;
      const along = dx * j.tx + dz * j.tz; // positive = forward toward launch lip
      const across = dx * j.rx + dz * j.rz;
      if (Math.abs(across) <= j.halfW && Math.abs(along) <= j.halfL) {
        const frac = Math.max(0, Math.min(1, (along + j.halfL) / (j.halfL * 2)));
        onRampHeight = Math.max(onRampHeight, frac * j.height);
        rampSlopePitch = 0.24;
        if (frac > 0.78 && racer.speed > 14) {
          hitLaunchLip = j;
        }
      }
    }

    racer.y = racer.y || 0;
    racer.vy = racer.vy || 0;
    racer.pitch = racer.pitch || 0;

    if (hitLaunchLip && racer.y <= onRampHeight + 0.45 && racer.vy <= 2) {
      const spdFactor = Math.max(0.65, Math.min(1.45, racer.speed / 38));
      racer.vy = (hitLaunchLip.launchVy || 14) * spdFactor;
      racer.y = Math.max(racer.y, onRampHeight + 0.15);
      racer.wasAirborne = true;
      racer.airTime = 0;
      if (isLocal) {
        playRaceBoost();
      }
    } else if (racer.y > onRampHeight + 0.05 || racer.vy > 0) {
      racer.vy -= 27.5 * dt;
      racer.y += racer.vy * dt;
      racer.airTime = (racer.airTime || 0) + dt;
      if (racer.y <= onRampHeight) {
        racer.y = onRampHeight;
        const bigJump = racer.wasAirborne && (racer.airTime || 0) > 0.42;
        racer.vy = 0;
        racer.wasAirborne = false;
        racer.airTime = 0;
        if (bigJump) {
          // Stunt landing mini-turbo!
          racer.boostUntil = Math.max(racer.boostUntil || 0, now + 1150);
          racer.nitro = Math.min(100, (racer.nitro || 0) + 16);
          if (isLocal) {
            playRaceBoost();
            this.onFeed('🚀 SUPER SALTO! +Turbo & +Nitro all\'atterraggio!', '#38bdf8');
          }
        }
      }
    } else {
      racer.y = onRampHeight;
      racer.vy = 0;
    }

    const targetPitch = racer.y > onRampHeight + 0.15
      ? Math.max(-0.28, Math.min(0.32, racer.vy * 0.022))
      : rampSlopePitch;
    racer.pitch += (targetPitch - racer.pitch) * Math.min(1, dt * 10);

    // 1. Air Nitro Rings (suspended mid-jump above chasms!)
    for (const ring of this.world?.airRings || []) {
      const lastHit = ring.cooldownMap.get(racer.id) || 0;
      if (now - lastHit < 3000) continue;
      const dx = racer.x - ring.x;
      const dz = racer.z - ring.z;
      if (dx * dx + dz * dz < ring.radius * ring.radius && (racer.y || 0) > 1.6) {
        ring.cooldownMap.set(racer.id, now);
        racer.nitro = Math.min(100, (racer.nitro || 0) + 35);
        racer.boostUntil = Math.max(racer.boostUntil || 0, now + 1500);
        if (isLocal) {
          playRaceBoost();
          this.onFeed('💍 ANELLO AEREO! +35% Nitro & Super Turbo!', '#facc15');
        }
      }
    }

    // 2. Chasms / Crepacci — MUST be cleared by jumping (y >= 0.45)! Falling triggers instant Drone Respawn!
    if ((racer.y || 0) < 0.45 && now > (racer.chasmGraceUntil || 0)) {
      for (const ch of this.world?.chasms || []) {
        const dx = racer.x - ch.x;
        const dz = racer.z - ch.z;
        const along = dx * ch.tx + dz * ch.tz;
        const across = dx * ch.rx + dz * ch.rz;
        if (Math.abs(across) <= ch.halfW && Math.abs(along) <= ch.halfL) {
          racer.x = ch.safeX;
          racer.z = ch.safeZ;
          racer.y = 1.8;
          racer.vy = 0;
          racer.yaw = ch.safeYaw;
          racer.speed = 18;
          racer.vxBump = 0;
          racer.vzBump = 0;
          racer.chasmGraceUntil = now + 1600;
          racer.invulnUntil = Math.max(racer.invulnUntil || 0, now + 1400);
          if (isLocal) {
            playManholeClang();
            this.onFeed('🕳️ Caduto nel crepaccio! Prendi la rampa in velocità per saltarlo!', '#ef4444');
          }
          break;
        }
      }
    }

    // 3. Moving & Static Track Barriers (skip if airborne over them!)
    const hasShield = now < (racer.shieldUntil || 0);
    if ((racer.y || 0) < 1.55) {
      for (const mb of this.world?.movingBarriers || []) {
        const dx = racer.x - mb.x;
        const dz = racer.z - mb.z;
        const along = dx * mb.tx + dz * mb.tz;
        const across = dx * mb.rx + dz * mb.rz;
        if (Math.abs(across) < mb.halfW + 0.9 && Math.abs(along) < mb.halfL + 1.4) {
          if (!hasShield && now - (racer.lastBarrierHitAt || 0) > 650) {
            racer.lastBarrierHitAt = now;
            racer.speed *= 0.45;
            const pushSign = along >= 0 ? 1 : -1;
            racer.vxBump = (racer.vxBump || 0) + mb.tx * pushSign * 14;
            racer.vzBump = (racer.vzBump || 0) + mb.tz * pushSign * 14;
            if (isLocal) {
              playManholeClang();
              this.onFeed('🚧 Barriera mobile colpita!', '#f97316');
            }
          }
        }
      }
      for (const sb of this.world?.staticBarriers || []) {
        const dx = racer.x - sb.x;
        const dz = racer.z - sb.z;
        const d2 = dx * dx + dz * dz;
        const hitR = sb.radius + 1.1;
        if (d2 < hitR * hitR) {
          const d = Math.max(0.01, Math.sqrt(d2));
          const nx = dx / d;
          const nz = dz / d;
          racer.x = sb.x + nx * hitR;
          racer.z = sb.z + nz * hitR;
          if (!hasShield && now - (racer.lastBarrierHitAt || 0) > 550) {
            racer.lastBarrierHitAt = now;
            racer.speed *= 0.55;
            racer.vxBump = (racer.vxBump || 0) + nx * 11;
            racer.vzBump = (racer.vzBump || 0) + nz * 11;
            if (isLocal) {
              playManholeClang();
              this.onFeed('🚧 Ostacolo in pista!', '#f59e0b');
            }
          }
        }
      }
    }

    // 4. Mud (slowdown) & Ice (low-grip slide) Surface Zones
    if ((racer.y || 0) < 0.35 && now > (racer.boostUntil || 0) && !racer.nitroActive) {
      for (const sz of this.world?.surfaceZones || []) {
        const dx = racer.x - sz.x;
        const dz = racer.z - sz.z;
        if (dx * dx + dz * dz < sz.radius * sz.radius) {
          if (sz.kind === 'mud') {
            racer.speed *= Math.max(0.55, 1 - 2.1 * dt);
          } else if (sz.kind === 'ice') {
            racer.yaw = wrapAngle(racer.yaw + Math.sin(now * 0.011 + (racer.aiSeed || 1)) * 0.42 * dt);
            racer.drifting = racer.speed > 18;
          }
        }
      }
    }

    // 5. Slipstream / Drafting (Scia Aerodinamica) behind rivals
    if (racer.speed > 24 && !racer.finished) {
      const fx = -Math.sin(racer.yaw);
      const fz = -Math.cos(racer.yaw);
      let drafting = false;
      for (const other of this.racers.values()) {
        if (other.id === racer.id || other.finished) continue;
        const dx = other.x - racer.x;
        const dz = other.z - racer.z;
        const d = Math.hypot(dx, dz);
        if (d > 5.5 && d < 26) {
          const dot = (dx * fx + dz * fz) / d;
          if (dot > 0.91) {
            drafting = true;
            break;
          }
        }
      }
      if (drafting) {
        racer.draftTimer = (racer.draftTimer || 0) + dt;
        if (racer.draftTimer > 0.7) {
          racer.speed += 7.5 * dt;
          racer.nitro = Math.min(100, (racer.nitro || 0) + 6 * dt);
          if (isLocal && now - (racer.lastDraftFeedAt || 0) > 4500) {
            racer.lastDraftFeedAt = now;
            this.onFeed('💨 SCIA AERODINAMICA! Velocità aumentata!', '#38bdf8');
          }
        }
      } else {
        racer.draftTimer = Math.max(0, (racer.draftTimer || 0) - dt * 2);
      }
    }
  }

  // =========================================================
  // CAR-TO-CAR PHYSICS (SOLID PUSH WHEN FF ON, GHOST WHEN OFF)
  // =========================================================
  _resolveCarCollisions(dt, now) {
    const arr = Array.from(this.racers.values());
    const n = arr.length;
    for (let i = 0; i < n; i++) {
      const a = arr[i];
      for (let j = i + 1; j < n; j++) {
        const b = arr[j];
        const bothHumans = !a.isAI && !b.isAI;
        if (bothHumans && !this.friendlyFire) continue;

        const minDist = 1.65 * (a.scale || 1) + 1.65 * (b.scale || 1);
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d2 = dx * dx + dz * dz;
        if (d2 >= minDist * minDist || d2 < 0.0001) continue;

        const d = Math.sqrt(d2);
        const nx = dx / d;
        const nz = dz / d;
        const overlap = minDist - d;

        const mA = a.scale > 1.2 ? 1.8 : 1.0;
        const mB = b.scale > 1.2 ? 1.8 : 1.0;
        const invSum = 1 / (mA + mB);

        if (this.isSimHost || a.id === this.localCode) {
          a.x -= nx * overlap * (mB * invSum);
          a.z -= nz * overlap * (mB * invSum);
          a.vxBump = (a.vxBump || 0) - nx * 13.5 * (mB * invSum);
          a.vzBump = (a.vzBump || 0) - nz * 13.5 * (mB * invSum);
        }
        if (this.isSimHost || b.id === this.localCode) {
          b.x += nx * overlap * (mA * invSum);
          b.z += nz * overlap * (mA * invSum);
          b.vxBump = (b.vxBump || 0) + nx * 13.5 * (mA * invSum);
          b.vzBump = (b.vzBump || 0) + nz * 13.5 * (mA * invSum);
        }

        if ((a.id === this.localCode || b.id === this.localCode) && now - this.lastBumpSoundAt > 340) {
          this.lastBumpSoundAt = now;
          playManholeClang();
        }
      }
    }
  }

  // =========================================================
  // MAIN RACING UPDATE LOOP
  // =========================================================
  update(now, dt, keysPressed, mobileInput = null) {
    if (!this.active || !this.world) return;
    const clampedDt = Math.min(0.05, dt);

    this.world.updateAnimated(now, clampedDt, this.engine.camera, this._getLocalRacer());

    // Update shockwave rings
    for (let i = this.shockFx.length - 1; i >= 0; i--) {
      const sf = this.shockFx[i];
      sf.life -= clampedDt;
      if (sf.life <= 0) {
        this.world.group.remove(sf.mesh);
        sf.mesh.material?.dispose?.();
        this.shockFx.splice(i, 1);
      } else {
        const f = sf.life / sf.maxLife;
        sf.mesh.scale.setScalar(1.2 + (1 - f) * 16.5);
        sf.mesh.material.opacity = f * 0.9;
      }
    }

    // Delayed podium launch after finish celebration banner
    if (this.finishPendingAt > 0 && now >= this.finishPendingAt) {
      this.finishPendingAt = 0;
      const standings = this.pendingFinishStandings || this._buildStandings();
      this.pendingFinishStandings = null;
      const fb = document.getElementById('race-finish-banner');
      if (fb) fb.style.display = 'none';
      this.onFinish({ trackName: this.trackDef.name, standings });
      return;
    }

    // 1. Countdown Sequence (3 - 2 - 1 - VIA!)
    if (this.phase === 'countdown') {
      const elapsed = now - this.countdownStartAt;
      let stage = 1;
      let banner = '3';
      if (elapsed >= 2700) {
        stage = 4;
        banner = 'VIA!';
      } else if (elapsed >= 1800) {
        stage = 3;
        banner = '1';
      } else if (elapsed >= 900) {
        stage = 2;
        banner = '2';
      }
      if (stage !== this.lastCountdownStage) {
        this.lastCountdownStage = stage;
        this.world.setStartLightsState(stage);
        playRaceCountdown(stage === 4);
        const cdEl = document.getElementById('race-countdown');
        if (cdEl) {
          cdEl.style.display = 'flex';
          cdEl.textContent = banner;
          cdEl.style.color = stage === 4 ? '#4ade80' : '#f0ece9';
        }
      }
      if (elapsed >= 3400) {
        this.phase = 'racing';
        this.raceStartedAt = now;
        const cdEl = document.getElementById('race-countdown');
        if (cdEl) cdEl.style.display = 'none';
      }
    }

    // 2. Local Player Physics
    const me = this._getLocalRacer();
    if (me) {
      if (this.phase === 'racing' && !me.finished) {
        this._stepLocalCarPhysics(me, clampedDt, now, keysPressed || {}, mobileInput);
      } else {
        me.speed *= Math.max(0, 1 - 1.8 * clampedDt);
        me.drifting = false;
        me.nitroActive = false;
        this.wrongWayActive = false;
      }
    }

    // 3. Authoritative Host Simulation vs Client Interpolation (velocity-assisted dead-reckoning!)
    const lerpK = 1 - Math.exp(-16 * clampedDt);
    if (this.isSimHost) {
      // Smoothly interpolate & extrapolate remote human players on Host so dropped packets never freeze!
      for (const r of this.racers.values()) {
        if (r.isAI || r.id === this.localCode) continue;
        if (typeof r.targetX === 'number' && typeof r.targetZ === 'number') {
          const extrap = r.lastNetTickAt ? Math.min(0.11, Math.max(0, (now - r.lastNetTickAt) / 1000)) : 0;
          const goalX = r.targetX + (r.netVx || 0) * extrap;
          const goalZ = r.targetZ + (r.netVz || 0) * extrap;
          r.x += (goalX - r.x) * lerpK;
          r.z += (goalZ - r.z) * lerpK;
          r.y = (r.y || 0) + ((r.targetY || 0) - (r.y || 0)) * lerpK;
          r.pitch = (r.pitch || 0) + ((r.targetPitch || 0) - (r.pitch || 0)) * lerpK;
          r.yaw = wrapAngle(r.yaw + wrapAngle((r.targetYaw ?? r.yaw) - r.yaw) * lerpK);
        }
      }
      if (this.phase === 'racing') {
        this._stepAllAIDrivers(clampedDt, now);
        this._resolveCarCollisions(clampedDt, now);
        // Re-clamp AI onto track after car-to-car bumps so no AI is ever pushed into a wall trap!
        for (const ai of this.racers.values()) {
          if (!ai.isAI || ai.finished) continue;
          const cl = this.world.findClosestSample(ai.x, ai.z, ai.lastSampleIdx);
          const aiRoad = {
            sample: cl.sample,
            lateral: cl.lateral,
            maxLat: this.world.roadWidth * 0.5 + 1.35,
            mainIdx: cl.idx,
          };
          this._applyHardWallContainment(ai, aiRoad, clampedDt, now, false);
        }
        this._stepAmbushersHost(now);
        this._stepHazardsHost(clampedDt, now);
        this._updateStandings();
        this._checkRaceCompletion(now);
      }

      if (now - this.lastHostBroadcastAt >= 50) {
        this.lastHostBroadcastAt = now;
        this._broadcastRaceTick(now);
      }
    } else {
      for (const r of this.racers.values()) {
        if (r.id === this.localCode) continue;
        const extrap = r.lastNetTickAt ? Math.min(0.11, Math.max(0, (now - r.lastNetTickAt) / 1000)) : 0;
        const goalX = r.targetX + (r.netVx || 0) * extrap;
        const goalZ = r.targetZ + (r.netVz || 0) * extrap;
        r.x += (goalX - r.x) * lerpK;
        r.z += (goalZ - r.z) * lerpK;
        r.y = (r.y || 0) + ((r.targetY || 0) - (r.y || 0)) * lerpK;
        r.pitch = (r.pitch || 0) + ((r.targetPitch || 0) - (r.pitch || 0)) * lerpK;
        r.yaw = wrapAngle(r.yaw + wrapAngle(r.targetYaw - r.yaw) * lerpK);
      }
      if (this.phase === 'racing') {
        this._resolveCarCollisions(clampedDt, now);
        this._updateStandings();
      }

      if (me && now - this.lastClientSendAt >= 55) {
        this.lastClientSendAt = now;
        this._sendLocalRaceState(me, now);
      }
    }

    // 4. Update 3D Car Meshes (wheel spin, steer, roll, pitch/jumps, flames, sparks, nameplates)
    const isPotato = this.engine.qualityLevel === 'potato';
    for (const r of this.racers.values()) {
      const m = this.racerMeshes.get(r.id);
      if (!m) continue;
      const spinningOut = now < r.spinUntil;
      const invuln = now < r.invulnUntil;
      m.visible = !invuln || Math.floor(now / 90) % 2 === 0;
      const foot = (r._foot ||= { y: 0, pitch: 0, roll: 0 });
      this.world.footing(r.x, r.z, r.yaw, r.lastSampleIdx, foot);
      const k = r._gy === undefined || Math.abs(r._gy - foot.y) > 3 ? 1 : Math.min(1, clampedDt * 22);
      r._gy = (r._gy ?? foot.y) + (foot.y - (r._gy ?? foot.y)) * k;
      const grip = (r.y || 0) > 0.3 ? 0 : 1; // no tilt with the road while flying
      r._gp = (r._gp || 0) + (foot.pitch * grip - (r._gp || 0)) * Math.min(1, clampedDt * 12);
      r._gr = (r._gr || 0) + (foot.roll * grip - (r._gr || 0)) * Math.min(1, clampedDt * 12);
      m.position.set(r.x, r._gy + (r.y || 0), r.z);
      m.rotation.order = 'YXZ';
      m.rotation.y = spinningOut ? r.yaw + (r.spinUntil - now) * 0.012 : r.yaw;
      m.rotation.x = (r.pitch || 0) + r._gp;
      m.rotation.z = r._gr;

      const u = m.userData;
      if (u) {
        const isBoost = now < r.boostUntil || r.nitroActive;
        if (u.isBike && u.leanGroup) {
          // Authentic MotoGP corner lean banking proportional to speed & steer!
          const maxLean = r.stats?.leanMaxRad || 0.50;
          const speedLeanFrac = Math.min(1, Math.abs(r.speed) / 24);
          const targetLean = (r.steer || 0) * speedLeanFrac * (r.drifting ? maxLean * 1.08 : maxLean);
          u.leanGroup.rotation.z += (targetLean - u.leanGroup.rotation.z) * Math.min(1, clampedDt * 9.5);
          // Subtle front-end wheelie lift under Nitro boost!
          const targetWheelie = isBoost && r.speed > 14 && (r.y || 0) < 0.15 ? 0.14 : 0;
          const w = (r._wheelie = (r._wheelie || 0) + (targetWheelie - (r._wheelie || 0)) * Math.min(1, clampedDt * 8));
          // the whole bike turns around the rear axle, so the wheel stays on the road
          u.leanGroup.rotation.x = w;
          u.leanGroup.position.y = 0.4 - (0.4 * Math.cos(w) - 0.86 * Math.sin(w));
          u.leanGroup.position.z = 0.86 - (0.4 * Math.sin(w) + 0.86 * Math.cos(w));
        } else {
          const targetRoll = (r.steer || 0) * (r.drifting ? 0.12 : 0.06);
          u.chassis.rotation.z += (targetRoll - u.chassis.rotation.z) * Math.min(1, clampedDt * 10);
        }

        r.wheelSpin = (r.wheelSpin || 0) - r.speed * clampedDt * (u.isBike ? 2.4 : 2.1);
        for (const w of u.wheels) {
          if (w.userData.isFront) w.rotation.y = (r.steer || 0) * (u.isBike ? 0.32 : 0.42);
          w.userData.spinGroup.rotation.x = r.wheelSpin;
        }

        for (const fl of u.exhaustFlames) {
          fl.visible = isBoost;
          if (isBoost && !isPotato) {
            fl.scale.set(u.isBike ? 0.78 : 1, 0.8 + Math.random() * 0.65, u.isBike ? 0.78 : 1);
          }
        }

        const showSparks = !isPotato && r.drifting && Math.abs(r.speed) > 14;
        if (u.sparkMat && showSparks) {
          u.sparkMat.color.setHex(r.driftCharge >= 1.7 ? 0xc42a2a : r.driftCharge >= 0.85 ? 0xf97316 : 0x38bdf8);
        }
        for (const sp of u.driftSparks) {
          sp.visible = showSparks;
        }

        if (u.shieldMesh) {
          u.shieldMesh.visible = now < r.shieldUntil;
          if (u.shieldMesh.visible) u.shieldMesh.rotation.y += clampedDt * 2.5;
        }

        if (u.nameplate) {
          // your own name is never in the way, nor one that is right against the lens
          const cam = this.engine.camera.position;
          const near = (m.position.x - cam.x) ** 2 + (m.position.z - cam.z) ** 2 < 49;
          u.nameplate.visible = r.id !== this.localCode && !near;
          if (near && r.id !== this.localCode && (m.position.x - cam.x) ** 2 + (m.position.z - cam.z) ** 2 < 9) m.visible = false;
        }
      }
    }

    // 5. Smooth Motorsport Chase / Hood / Post-Finish Teammate Spectator / Finish-Orbit Camera
    if (me) {
      let camSubject = me;
      if (me.finished && this.phase === 'racing') {
        const unfinished = Array.from(this.racers.values()).filter((r) => !r.finished);
        if (unfinished.length > 0) {
          unfinished.sort((a, b) => (a.isAI === b.isAI ? a.place - b.place : a.isAI ? 1 : -1));
          let chosen = unfinished.find((r) => r.id === this.spectateTargetId);
          if (!chosen) {
            chosen = unfinished[0];
            this.spectateTargetId = chosen.id;
          }
          camSubject = chosen;
        }
      }

      if (this._camFree) {
        this.engine.camera.position.copy(this._camKeep);
        this._camFree = false;
      }
      const isBoost = now < camSubject.boostUntil || camSubject.nitroActive;
      const gy = camSubject._gy ?? this.world.groundY(camSubject.x, camSubject.z);
      const jump = Math.max(-6, camSubject.y || 0);
      this.world.setView(-Math.sin(camSubject.yaw), -Math.cos(camSubject.yaw));
      this.world.headlights(camSubject.x, gy + jump, camSubject.z, camSubject.yaw, (camSubject._gp || 0) + (camSubject.pitch || 0), 1);
      if (this.carLight) {
        const o = this.world.lamps.at(camSubject.x, gy + 1.6, camSubject.z, 0, 1, 0, (this._lampOut ||= [0, 0, 0]), 0.75);
        const top = Math.max(o[0], o[1], o[2], 0.001);
        this.carLight.color.setRGB(o[0] / top, o[1] / top, o[2] / top);
        this.carLight.intensity += (Math.min(1.6, top) * 26 - this.carLight.intensity) * Math.min(1, clampedDt * 9);
        this.carLight.position.set(camSubject.x, gy + 5, camSubject.z);
      }
      if (this.phase === 'finished') {
        const orbitA = now * 0.0014;
        this._camTarget.set(me.x + Math.cos(orbitA) * 11, gy + 4.6, me.z + Math.sin(orbitA) * 11);
        this._camLook.set(me.x, gy + 1.3, me.z);
        this.engine.camera.position.lerp(this._camTarget, Math.min(1, clampedDt * 6));
        this.engine.camera.lookAt(this._camLook);
      } else {
        const isSpec = camSubject.id !== me.id;
        const targetFov =
          !isSpec && this.camMode === 'hood'
            ? isBoost ? 85 : 74
            : isBoost ? 83 : 68 + Math.min(9, Math.abs(camSubject.speed) * 0.14);
        if (Math.abs(targetFov - this.engine.camera.fov) > 0.15) {
          this.engine.camera.fov += (targetFov - this.engine.camera.fov) * Math.min(1, clampedDt * 6);
          this.engine.camera.updateProjectionMatrix();
        }

        const fx = -Math.sin(camSubject.yaw);
        const fz = -Math.cos(camSubject.yaw);
        let roll = 0;
        if (!isSpec && this.camMode === 'hood') {
          const tilt = (camSubject._gp || 0) + (camSubject.pitch || 0);
          const up = Math.tan(tilt) * 26;
          const bike = camSubject.vehicleType === 'bike';
          const fwd = bike ? 0.5 : 0.8;
          roll = bike ? this.racerMeshes.get(camSubject.id)?.userData.leanGroup.rotation.z || 0 : 0;
          const high = bike ? 1.47 : 1.4;
          const side = -Math.sin(roll) * high; // the eye leans in with the bike
          this._camTarget.set(camSubject.x + fx * fwd - fz * side, gy + jump + high * Math.cos(roll) + Math.tan(tilt) * fwd, camSubject.z + fz * fwd + fx * side);
          this._camLook.set(camSubject.x + fx * 26, gy + jump + 1.15 + up, camSubject.z + fz * 26);
          const y = this.engine.camera.position.y;
          this.engine.camera.position.copy(this._camTarget); // bolted to the vehicle: any delay would show its inside
          if (Math.abs(y - this._camTarget.y) < 1) this.engine.camera.position.y += (y - this._camTarget.y) * Math.exp(-clampedDt * 30);
        } else {
          const near = camSubject.vehicleType === 'bike' ? 0.72 : 0.92;
          const camDist = (isBoost ? 11.8 : 10.6) * near;
          const camH = (isBoost ? 4.0 : 4.55) * near;
          const bx = camSubject.x - fx * camDist;
          const bz = camSubject.z - fz * camDist;
          const up = Math.tan(camSubject._gp || 0) * 11.5;
          this._camTarget.set(bx, Math.max(gy + camH + Math.max(0, jump) * 0.6 - up * 0.55, this.world.groundY(bx, bz) + 2.4), bz);
          this._camLook.set(camSubject.x + fx * 11.5, gy + 1.35 + Math.max(0, jump) * 0.75 + up, camSubject.z + fz * 11.5);
          this.engine.camera.position.lerp(this._camTarget, Math.min(1, clampedDt * 11));
        }
        if (this.engine.camera.position.distanceToSquared(this._camTarget) > 900) this.engine.camera.position.copy(this._camTarget); // put back on the road: no long flight
        this.engine.camera.lookAt(this._camLook);
        if (roll) this.engine.camera.rotateZ(roll * 0.7);
        if (this.lookYaw || this.lookPitch) {
          if (now - this.lookAt > 650) {
            const d = Math.exp(-clampedDt * 5);
            this.lookYaw *= d;
            this.lookPitch *= d;
            if (Math.abs(this.lookYaw) + Math.abs(this.lookPitch) < 0.004) this.lookYaw = this.lookPitch = 0;
          }
          // the free look is added on top and taken away again, the follow camera never sees it
          const c = this.engine.camera;
          const keep = this._camKeep || (this._camKeep = c.position.clone());
          keep.copy(c.position);
          if (this.camMode === 'hood' && !isSpec) {
            c.rotateOnWorldAxis(c.up, this.lookYaw);
            c.rotateX(-this.lookPitch);
          } else {
            const ox = c.position.x - camSubject.x;
            const oz = c.position.z - camSubject.z;
            const s = Math.sin(this.lookYaw);
            const co = Math.cos(this.lookYaw);
            c.position.set(camSubject.x + ox * co + oz * s, c.position.y + this.lookPitch * 7, camSubject.z + oz * co - ox * s);
            c.lookAt(camSubject.x, gy + 1.4 + (camSubject.y || 0), camSubject.z);
          }
          this._camFree = true;
        }

        updateRaceEngineAudio(Math.abs(camSubject.speed) / 56, camSubject.drifting, isBoost);
      }
    }

    // 6. Throttled HUD & Minimap (~12 Hz -> zero DOM thrashing)
    if (now - this.lastHudAt >= 80) {
      this.lastHudAt = now;
      this._renderHUD(now);
    }
  }

  _sendLocalRaceState(me, now) {
    this.net?.send({
      type: 'RACE_STATE',
      x: Math.round(me.x * 100) / 100,
      z: Math.round(me.z * 100) / 100,
      h: Math.round((me.y || 0) * 100) / 100,
      p: Math.round((me.pitch || 0) * 100) / 100,
      yaw: Math.round(me.yaw * 1000) / 1000,
      speed: Math.round(me.speed * 10) / 10,
      drifting: me.drifting,
      boost: now < me.boostUntil || me.nitroActive,
      shield: now < me.shieldUntil,
      lap: me.lap,
      progress: Math.round(me.progress * 10000) / 10000,
      finished: me.finished,
      finishTime: me.finishTime,
    });
  }

  // =========================================================
  // PROGRESSIVE CAR PHYSICS + SEPARATE DRIFT [SHIFT] & NITRO [F]
  // =========================================================
  _stepLocalCarPhysics(me, dt, now, keys, mobileInput = null) {
    const keyAccel = (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) - (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0);
    const keySteer = (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0) - (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0);
    const accelIn = keyAccel !== 0 ? keyAccel : Math.max(-1, Math.min(1, Number(mobileInput?.accel) || 0));
    const steerIn = keySteer !== 0 ? keySteer : Math.max(-1, Math.min(1, Number(mobileInput?.steer) || 0));
    // Strict control separation: [SHIFT] = Drift, [F/Q] = Single-press Nitro toggle (>=50%), [SPAZIO/E/Click] = Item!
    const driftKey = !!(keys['ShiftLeft'] || keys['ShiftRight'] || mobileInput?.drift);
    const isSpin = now < me.spinUntil;

    const speedMult = me.stats?.speedMult || 1.0;
    const accelMult = me.stats?.accelMult || 1.0;
    const grip = me.stats?.gripMult || 1.0;
    const boostMult = me.stats?.boostMult || 1.0;

    // Single-press Nitro burn: once activated at >=50%, keeps burning automatically until empty or toggled off!
    if (me.nitroActive && !isSpin && me.nitro > 0.2) {
      me.nitro = Math.max(0, me.nitro - 27 * dt);
      if (me.nitro <= 0.2) {
        me.nitro = 0;
        me.nitroActive = false;
      }
    } else {
      if (isSpin) me.nitroActive = false;
      // Gentle passive Nitro regen while driving fast
      if (!isSpin && me.speed > 18) {
        me.nitro = Math.min(100, me.nitro + 3.4 * dt);
      }
    }

    const isItemBoost = now < me.boostUntil;
    const isBoost = isItemBoost || me.nitroActive;

    // Realistic progressive speed ceiling:
    // Natural cruise ~46*speedMult, true peak ~56*speedMult only with long straight/high accel,
    // Nitro/Boost overdrive up to ~68*speedMult!
    const naturalMax = 53.5 * speedMult;
    const overdriveMax = naturalMax * (isItemBoost ? 1.28 : me.nitroActive ? 1.21 : 1.0) * (0.94 + boostMult * 0.06);
    const baseLaunchAccel = 30.5 * accelMult;

    if (isSpin) {
      me.speed *= Math.max(0.28, 1 - 2.6 * dt);
      me.drifting = false;
      me.driftCharge = 0;
      me.nitroActive = false;
    } else {
      if (accelIn > 0) {
        // Progressive torque taper: crisp launch, realistic gradual climb toward top speed!
        const speedFrac = Math.max(0, Math.min(1.15, me.speed / Math.max(1, naturalMax)));
        const torqueCurve = Math.max(0.11, 1 - speedFrac * 0.84);
        const turnDrag = Math.abs(me.steer) * (me.drifting ? 0.14 : 0.08);
        me.speed += baseLaunchAccel * torqueCurve * (1 - turnDrag) * dt;
      } else if (accelIn < 0) {
        me.speed -= (me.speed > 2 ? 46 : 22) * dt;
      } else {
        // Rolling resistance
        me.speed *= Math.max(0, 1 - 0.52 * dt);
      }

      // Aerodynamic drag naturally limits steady-state speed unless boosting
      if (me.speed > 0 && !isBoost) {
        const drag = 0.0029 * me.speed * me.speed * dt;
        me.speed = Math.max(0, me.speed - drag);
      }

      // Active Nitro or Turbo Boost thrust
      if (isItemBoost) {
        me.speed += 36 * boostMult * dt;
      } else if (me.nitroActive) {
        me.speed += 27 * boostMult * dt;
      }

      // Smooth bleed back down when boost ends
      if (!isBoost && me.speed > naturalMax) {
        me.speed += (naturalMax - me.speed) * Math.min(1, dt * 1.4);
      }
      me.speed = Math.max(-18, Math.min(overdriveMax, me.speed));

      // Drift with [SHIFT]: builds BOTH Mini-Turbo charge AND Nitro tank!
      if (driftKey && me.speed > 17 && (Math.abs(steerIn) > 0 || me.drifting)) {
        if (!me.drifting) {
          me.drifting = true;
          me.driftDir = steerIn !== 0 ? steerIn : 1;
          me.driftCharge = 0;
        }
        const driftBonus = me.stats?.driftMult || 1.0;
        me.driftCharge = Math.min(2.4, me.driftCharge + dt * (1.05 + Math.abs(steerIn) * 0.36) * driftBonus);
        // Drifting rapidly fills Nitro gauge for [F]!
        me.nitro = Math.min(100, me.nitro + dt * 24 * driftBonus);
      } else if (me.drifting) {
        if (me.driftCharge >= 1.7) {
          me.boostUntil = Math.max(me.boostUntil, now + 1850 * boostMult);
          me.nitro = Math.min(100, me.nitro + 12);
          playRaceBoost();
          this.onFeed('🔥 ULTRA MINI-TURBO!', '#c42a2a');
        } else if (me.driftCharge >= 0.85) {
          me.boostUntil = Math.max(me.boostUntil, now + 1100 * boostMult);
          playRaceBoost();
        } else if (me.driftCharge >= 0.42) {
          me.boostUntil = Math.max(me.boostUntil, now + 620);
          playRaceBoost();
        }
        me.drifting = false;
        me.driftCharge = 0;
      }

      const targetSteer = me.drifting ? me.driftDir * 0.62 + steerIn * 0.56 : steerIn;
      me.steer += (targetSteer - me.steer) * Math.min(1, dt * 12);
      const speedFactor = Math.min(1, Math.abs(me.speed) / 13);
      const turnRate = (me.drifting ? 2.2 : 1.76) * Math.min(1.24, grip);
      const dirSign = me.speed >= -0.5 ? 1 : -1;
      me.yaw = wrapAngle(me.yaw + me.steer * turnRate * speedFactor * dirSign * dt);
    }

    // Apply elastic bump velocity decay (car bumps & wall rebounds)
    if (me.vxBump || me.vzBump) {
      me.x += me.vxBump * dt;
      me.z += me.vzBump * dt;
      const decay = Math.exp(-7.5 * dt);
      me.vxBump *= decay;
      me.vzBump *= decay;
      if (Math.abs(me.vxBump) < 0.08) me.vxBump = 0;
      if (Math.abs(me.vzBump) < 0.08) me.vzBump = 0;
    }

    const fx = -Math.sin(me.yaw);
    const fz = -Math.cos(me.yaw);
    me.x += fx * me.speed * dt;
    me.z += fz * me.speed * dt;

    // Hard Guardrail Containment on BOTH main road & shortcut branches (bounce, never instant 0!)
    const road = this.world.findClosestRoad(me.x, me.z, me.lastSampleIdx);
    this._applyHardWallContainment(me, road, dt, now, true);
    this._stepJumpPhysics(me, dt, now, true);

    // Wrong-Way Directional Detection (live rotating arrow until straightened!)
    const dot = fx * road.sample.tx + fz * road.sample.tz;
    if (!this.wrongWayActive && (dot < -0.28 || (me.speed < -7 && dot > 0.3))) {
      this.wrongWayActive = true;
    } else if (this.wrongWayActive && dot > 0.42 && me.speed >= -2) {
      this.wrongWayActive = false;
    }
    if (this.wrongWayActive) {
      // Signed turn angle from current car forward to correct road tangent
      const cross = fx * road.sample.tz - fz * road.sample.tx;
      const turnRad = Math.atan2(cross, dot);
      this.wrongWayArrowDeg = (turnRad * 180) / Math.PI;
    }

    this._updateRacerTrackProgress(me, road.mainIdx, now);

    // Boost Pads
    for (const pad of this.world.boostPads) {
      const dx = me.x - pad.x;
      const dz = me.z - pad.z;
      if (dx * dx + dz * dz < pad.radius * pad.radius) {
        if (now > me.boostUntil - 600) playRaceBoost();
        me.boostUntil = Math.max(me.boostUntil, now + 1350 * boostMult);
        me.nitro = Math.min(100, me.nitro + 12 * dt * 10);
      }
    }

    // Item Boxes (strict max 2 slots; extra boxes still shatter!)
    for (const box of this.world.itemBoxes) {
      if (now < box.respawnAt) continue;
      const dx = me.x - box.x;
      const dz = me.z - box.z;
      if (dx * dx + dz * dz < 2.85 * 2.85) {
        this._collectItemBox(me, box, now);
      }
    }
  }

  // =========================================================
  // SMART ON-ROAD AI: STAYS ON TRACK, COLLECTS BOXES, FIGHTS EVERYONE!
  // =========================================================
  _stepAllAIDrivers(dt, now) {
    let leaderProg = 0;
    for (const r of this.racers.values()) {
      if (r.progress > leaderProg) leaderProg = r.progress;
    }

    // Progressive difficulty: the race gets tenser lap after lap, Mario-Kart style —
    // AI drivers push harder and fire items more often as the leader nears the finish.
    const raceProgressFrac = this.totalLaps > 0 ? Math.max(0, Math.min(1, leaderProg / this.totalLaps)) : 0;
    const lapDifficultyMult = 1 + raceProgressFrac * 0.16;
    const lapItemCooldownMult = 1 - raceProgressFrac * 0.35;

    const halfSafeLane = Math.max(4, this.world.roadWidth * 0.5 - 3.0);

    for (const ai of this.racers.values()) {
      if (!ai.isAI) continue;
      if (ai.finished) {
        ai.speed *= Math.max(0, 1 - 1.5 * dt);
        continue;
      }

      const isSpin = now < ai.spinUntil;
      const isBoost = now < ai.boostUntil || now < ai.aiNitroUntil;

      // Apply bump decay
      if (ai.vxBump || ai.vzBump) {
        ai.x += ai.vxBump * dt;
        ai.z += ai.vzBump * dt;
        const decay = Math.exp(-7 * dt);
        ai.vxBump *= decay;
        ai.vzBump *= decay;
        if (Math.abs(ai.vxBump) < 0.08) ai.vxBump = 0;
        if (Math.abs(ai.vzBump) < 0.08) ai.vzBump = 0;
      }

      // Periodically pick a fresh racing line inside the road
      if (now >= ai.aiNextLaneAt) {
        ai.aiNextLaneAt = now + 3500 + Math.random() * 4500;
        ai.laneTarget = (Math.random() - 0.5) * halfSafeLane * 1.5;
      }

      // If AI has room for items (<2), nudge lane toward an upcoming active Item Box!
      let targetBoxX = null;
      let targetBoxZ = null;
      if (ai.items.length < 2) {
        const fx = -Math.sin(ai.yaw);
        const fz = -Math.cos(ai.yaw);
        let bestBoxD = 38;
        for (const box of this.world.itemBoxes) {
          if (now < box.respawnAt) continue;
          const dx = box.x - ai.x;
          const dz = box.z - ai.z;
          const d = Math.hypot(dx, dz);
          if (d > 4 && d < bestBoxD) {
            const forwardDot = (dx * fx + dz * fz) / d;
            if (forwardDot > 0.72) {
              bestBoxD = d;
              targetBoxX = box.x;
              targetBoxZ = box.z;
            }
          }
        }
      }

      const closest = this.world.findClosestSample(ai.x, ai.z, ai.lastSampleIdx);
      const N = this.world.sampleCount;
      const turnSkill = this.diffSpec.aiTurnSkill || 0.95;
      const errRate = this.diffSpec.aiErrorRate ?? 0.06;

      // Multi-point curvature lookahead: detect sharp corners early, hug inside apex, and brake smoothly!
      const s4 = this.world.samples[(closest.idx + 4) % N];
      const s10 = this.world.samples[(closest.idx + 10) % N];
      const s18 = this.world.samples[(closest.idx + 18) % N];
      const signedTurnNear = wrapAngle(s10.yaw - closest.sample.yaw);
      const signedTurnFar = wrapAngle(s18.yaw - s4.yaw);
      const turnNear = Math.abs(signedTurnNear);
      const turnFar = Math.abs(signedTurnFar);
      const upcomingTurn = Math.max(turnNear, turnFar * 0.9);

      // Shorter lookahead in tight corners so AI never cuts across the inside guardrail!
      const baseLook = upcomingTurn > 0.55 ? 5 : Math.round(ai.speed * 0.19);
      const lookAheadSteps = Math.max(4, Math.min(13, baseLook));
      const lookIdx = (closest.idx + lookAheadSteps) % N;
      const tgtS = this.world.samples[lookIdx];

      // Smart Apex-Hugging Racing Line + proactive wall clearance
      const wallProximity = Math.abs(closest.lateral) / Math.max(4, this.world.roadWidth * 0.5);
      const curveCentering = Math.max(0.08, (1 - upcomingTurn * 1.55) * (wallProximity > 0.68 ? 0.25 : 1));
      let desiredLane = Math.max(-halfSafeLane, Math.min(halfSafeLane, ai.laneTarget)) * curveCentering;
      if (upcomingTurn > 0.24 && wallProximity < 0.72) {
        const apexSign = Math.sign(Math.abs(signedTurnNear) > Math.abs(signedTurnFar) ? signedTurnNear : signedTurnFar);
        // Positive yaw change turns left (-rx), negative turns right (+rx)
        desiredLane = -apexSign * halfSafeLane * Math.min(0.62, upcomingTurn * 0.85);
      }

      // Dynamic Overtaking: detect slower vehicle directly ahead and shift into open passing lane!
      const fxAI = -Math.sin(ai.yaw);
      const fzAI = -Math.cos(ai.yaw);
      let overtakingBias = 0;
      for (const other of this.racers.values()) {
        if (other.id === ai.id || other.finished) continue;
        const dx = other.x - ai.x;
        const dz = other.z - ai.z;
        const d = Math.hypot(dx, dz);
        if (d > 2.4 && d < 18.5) {
          const fDot = (dx * fxAI + dz * fzAI) / d;
          if (fDot > 0.78 && other.speed < ai.speed + 4.5) {
            const latDiff = (dx * closest.sample.rx + dz * closest.sample.rz);
            overtakingBias = latDiff >= 0 ? -halfSafeLane * 0.72 : halfSafeLane * 0.72;
            break;
          }
        }
      }
      if (overtakingBias !== 0) {
        desiredLane = Math.max(-halfSafeLane, Math.min(halfSafeLane, overtakingBias));
      }
      let approachingJump = false;

      // A) Prioritize dead-center alignment + speed boost for upcoming Chasm Jump Ramps!
      for (const j of this.world.jumps || []) {
        const dx = j.x - ai.x;
        const dz = j.z - ai.z;
        const d = Math.hypot(dx, dz);
        if (d > 2 && d < 72) {
          const fDot = (dx * fxAI + dz * fzAI) / d;
          if (fDot > 0.68) {
            approachingJump = true;
            desiredLane = 0; // Line up dead-center on the jump ramp & air ring!
            if (d < 34 && ai.nitro >= 30 && now > (ai.aiNitroUntil || 0)) {
              ai.aiNitroUntil = now + 1300;
              ai.nitro = Math.max(0, ai.nitro - 25);
            }
            break;
          }
        }
      }

      // B) Dodge Moving Barriers, Static Roadblocks & Mud/Ice zones dynamically!
      if (!approachingJump) {
        let bestHazardDist = 52;
        let dodgeLane = null;
        for (const mb of this.world.movingBarriers || []) {
          const dx = mb.baseX - ai.x;
          const dz = mb.baseZ - ai.z;
          const d = Math.hypot(dx, dz);
          if (d > 2 && d < bestHazardDist) {
            const fDot = (dx * fxAI + dz * fzAI) / d;
            if (fDot > 0.65) {
              bestHazardDist = d;
              // Predict barrier's lateral offset ~0.45s ahead and aim for the wide open gap!
              const predLat = Math.sin((now + 450) * 0.001 * mb.speed + mb.phase) * mb.maxLat;
              dodgeLane = predLat >= 0 ? -halfSafeLane * 0.82 : halfSafeLane * 0.82;
            }
          }
        }
        for (const sb of this.world.staticBarriers || []) {
          const dx = sb.x - ai.x;
          const dz = sb.z - ai.z;
          const d = Math.hypot(dx, dz);
          if (d > 2 && d < bestHazardDist) {
            const fDot = (dx * fxAI + dz * fzAI) / d;
            if (fDot > 0.68) {
              bestHazardDist = d;
              dodgeLane = sb.lat >= 0 ? -halfSafeLane * 0.78 : halfSafeLane * 0.78;
            }
          }
        }
        for (const sz of this.world.surfaceZones || []) {
          const dx = sz.x - ai.x;
          const dz = sz.z - ai.z;
          const d = Math.hypot(dx, dz);
          if (d > 3 && d < Math.min(bestHazardDist, 42)) {
            const fDot = (dx * fxAI + dz * fzAI) / d;
            if (fDot > 0.72) {
              bestHazardDist = d;
              dodgeLane = sz.lat >= 0 ? -halfSafeLane * 0.76 : halfSafeLane * 0.76;
            }
          }
        }
        if (dodgeLane !== null) {
          desiredLane = dodgeLane;
        }
      }

      const tx = !approachingJump && targetBoxX !== null && upcomingTurn < 0.30 && wallProximity < 0.6 ? targetBoxX : tgtS.x + tgtS.rx * desiredLane;
      const tz = !approachingJump && targetBoxZ !== null && upcomingTurn < 0.30 && wallProximity < 0.6 ? targetBoxZ : tgtS.z + tgtS.rz * desiredLane;

      // Occasional mild human-like line wander on lower difficulties (disabled when aligning for a jump!)
      const wander = (!approachingJump && errRate > 0) ? Math.sin(now * 0.0017 + (ai.aiSeed || 1)) * errRate * 0.22 : 0;
      const desiredYaw = Math.atan2(-(tx - ai.x), -(tz - ai.z)) + wander;
      const yawErr = wrapAngle(desiredYaw - ai.yaw);
      ai.steer = Math.max(-1, Math.min(1, yawErr * (3.2 * turnSkill)));
      ai.drifting = !approachingJump && (Math.abs(yawErr) > 0.34 || upcomingTurn > 0.45) && ai.speed > 22;
      if (ai.drifting) ai.nitro = Math.min(100, ai.nitro + dt * 18);

      // Predictive corner braking (keep full speed when charging a chasm jump ramp!)
      const turnSeverity = Math.max(Math.abs(yawErr) * 1.1, upcomingTurn * 0.95);
      const cornerFactor = approachingJump ? Math.max(0.88, 1 - Math.abs(yawErr) * 0.2) : Math.max(0.34, 1 - turnSeverity * 0.58);

      // Fair difficulty-scaled pace & gentle rubber-banding
      const progGap = leaderProg - ai.progress;
      const rubber = Math.max(0.84, Math.min(this.diffSpec.rubberBandMax || 1.08, 1.0 + progGap * 0.28));
      const baseCruise = 45.5 * (this.diffSpec.aiSpeedMult || 0.94) * ai.skill * rubber * cornerFactor * lapDifficultyMult;
      let targetSpeed = isSpin ? 10 : baseCruise * (isBoost ? 1.24 : 1.0);

      // Active reverse-and-recover maneuver if AI is currently recovering from a wall jam
      if ((ai.recoverUntil || 0) > now) {
        const toCenterYaw = Math.atan2(-(closest.sample.x - ai.x), -(closest.sample.z - ai.z));
        ai.yaw = wrapAngle(ai.yaw + wrapAngle(closest.sample.yaw - ai.yaw) * Math.min(1, dt * 8.5));
        ai.x += (closest.sample.x - ai.x) * Math.min(1, dt * 3.8);
        ai.z += (closest.sample.z - ai.z) * Math.min(1, dt * 3.8);
        targetSpeed = 20;
        void toCenterYaw;
      }

      // Progressive AI acceleration & responsive difficulty-scaled steering
      const accelRate = targetSpeed > ai.speed ? 17.5 : 32.0;
      ai.speed += Math.sign(targetSpeed - ai.speed) * Math.min(Math.abs(targetSpeed - ai.speed), accelRate * dt);
      const turnRate = Math.min(4.8, 3.45 * turnSkill);
      ai.yaw = wrapAngle(ai.yaw + ai.steer * turnRate * dt);

      ai.x += -Math.sin(ai.yaw) * ai.speed * dt;
      ai.z += -Math.cos(ai.yaw) * ai.speed * dt;

      // Keep AI containment aligned with the MAIN spline so branch fork mouths NEVER trap an AI!
      const mainRoad = {
        sample: closest.sample,
        lateral: closest.lateral,
        maxLat: this.world.roadWidth * 0.5 + 1.35,
        mainIdx: closest.idx,
      };
      const hitWall = this._applyHardWallContainment(ai, mainRoad, dt, now, false);
      this._stepJumpPhysics(ai, dt, now, false);

      // True distance-based anti-stuck detector (never resets prematurely from small nudges!)
      if (!ai._stuckAnchorAt) {
        ai._stuckAnchorAt = now;
        ai._stuckAnchorX = ai.x;
        ai._stuckAnchorZ = ai.z;
      }
      if (now - ai._stuckAnchorAt >= 350) {
        const moved = Math.hypot(ai.x - ai._stuckAnchorX, ai.z - ai._stuckAnchorZ);
        ai._stuckAnchorAt = now;
        ai._stuckAnchorX = ai.x;
        ai._stuckAnchorZ = ai.z;
        if (!isSpin && (moved < 2.2 || (hitWall && moved < 3.6))) {
          ai.stuckTimer = (ai.stuckTimer || 0) + 0.35;
          if (ai.stuckTimer >= 0.7 && ai.stuckTimer < 1.65) {
            ai.recoverUntil = now + 550;
          } else if (ai.stuckTimer >= 1.65) {
            const recS = this.world.samples[(closest.idx + 4) % N];
            ai.x = recS.x;
            ai.z = recS.z;
            ai.y = 0;
            ai.vy = 0;
            ai.yaw = recS.yaw;
            ai.speed = 24;
            ai.vxBump = 0;
            ai.vzBump = 0;
            ai.stuckTimer = 0;
            ai.recoverUntil = 0;
          }
        } else {
          ai.stuckTimer = Math.max(0, (ai.stuckTimer || 0) - 0.35);
        }
      }

      // AI Boost Pads
      for (const pad of this.world.boostPads) {
        const dx = ai.x - pad.x;
        const dz = ai.z - pad.z;
        if (dx * dx + dz * dz < pad.radius * pad.radius) {
          ai.boostUntil = Math.max(ai.boostUntil, now + 1150);
        }
      }

      // AI picks up Item Boxes just like players (strict max 2 slots!)
      for (const box of this.world.itemBoxes) {
        if (now < box.respawnAt) continue;
        const dx = ai.x - box.x;
        const dz = ai.z - box.z;
        if (dx * dx + dz * dz < 2.85 * 2.85) {
          this._collectItemBox(ai, box, now);
        }
      }

      this._updateRacerTrackProgress(ai, mainRoad.mainIdx, now);

      // AI uses Nitro on straightaways when charged
      if (!isSpin && ai.nitro >= 65 && Math.abs(yawErr) < 0.14 && now > ai.aiNitroUntil) {
        ai.aiNitroUntil = now + 1700;
        ai.nitro = Math.max(0, ai.nitro - 50);
      }

      // AI ONLY uses items it actually holds in ai.items — and fights ALL rivals (AI & Humans)!
      if (!isSpin && ai.items.length > 0 && now >= ai.aiNextUseAt) {
        const nextItem = ai.items[0];
        const fx = -Math.sin(ai.yaw);
        const fz = -Math.cos(ai.yaw);
        let rivalAhead = false;
        let rivalBehind = false;
        let rivalClose = false;

        for (const other of this.racers.values()) {
          if (other.id === ai.id || other.finished) continue;
          const dx = other.x - ai.x;
          const dz = other.z - ai.z;
          const d = Math.hypot(dx, dz);
          if (d < 13.5) rivalClose = true;
          if (d > 5 && d < 46) {
            const dot = (dx * fx + dz * fz) / d;
            if (dot > 0.72) rivalAhead = true;
            else if (dot < -0.55 && d < 28) rivalBehind = true;
          }
        }

        let shouldUse = false;
        if (nextItem === 'turbo_coffee' || nextItem === 'nitro_refill') {
          shouldUse = Math.abs(yawErr) < 0.25;
        } else if (nextItem === 'emp_shield') {
          shouldUse = rivalClose || this.hazards.length > 0;
        } else if (nextItem === 'shock_wave') {
          shouldUse = rivalClose;
        } else if (nextItem === 'extinguisher_trap' || nextItem === 'oil_slick') {
          shouldUse = rivalBehind || ai.items.length >= 2;
        } else if (nextItem === 'manhole' || nextItem === 'rpg_shell') {
          shouldUse = rivalAhead || (nextItem === 'rpg_shell' && ai.place > 1);
        } else if (nextItem === 'blue_shell') {
          // Too good to sit on — an AI holding one always fires immediately.
          shouldUse = true;
        }

        if (shouldUse) {
          const itemId = ai.items.shift();
          const baseCd = (this.diffSpec.aiActionCooldownMs || 9000) * lapItemCooldownMult;
          ai.aiNextUseAt = now + baseCd * (0.72 + Math.random() * 0.45);
          this._executeItemAction(ai, itemId, now);
        }
      }
    }
  }

  _stepAmbushersHost(now) {
    const ambushers = this.world?.ambushers || [];
    if (ambushers.length === 0) return;
    const cd = this.diffSpec.ambushCooldownMs || 11000;
    if (now - (this.lastAmbushAt || 0) < cd) return;
    const maxH = this.diffSpec.maxHazards || 4;
    if (this.hazards.length >= maxH) return;

    for (const amb of ambushers) {
      let target = null;
      let bestD = 42;
      for (const r of this.racers.values()) {
        if (r.finished) continue;
        const d = Math.hypot(r.x - amb.x, r.z - amb.z);
        if (d < bestD) {
          bestD = d;
          target = r;
        }
      }
      if (target) {
        this.lastAmbushAt = now;
        const id = `amb_${Date.now()}_${Math.floor(Math.random() * 999)}`;
        const ang = Math.atan2(target.x - amb.x, target.z - amb.z);
        const speed = 34;
        const mesh = createManholeProjectileMesh();
        mesh.position.set(amb.x, amb.y, amb.z);
        this.world.group.add(mesh);
        this.hazardMeshes.set(id, mesh);
        this.hazards.push({
          id,
          kind: 'manhole',
          ownerId: 'ambusher',
          x: amb.x,
          y: 5.2,
          z: amb.z,
          vx: Math.sin(ang) * speed,
          vy: 5.5,
          vz: Math.cos(ang) * speed,
          expiresAt: now + 3600,
        });
        this.onFeed(`⚠️ ${amb.name || 'Animatronic'} ha lanciato un tombino in pista!`, '#f97316');
        break;
      }
    }
  }

  _stepHazardsHost(dt, now) {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.life -= dt;
      if (h.life <= 0) {
        this._removeHazardAt(i);
        continue;
      }

      if (h.kind === 'manhole') {
        h.vy -= 22 * dt;
        h.x += h.vx * dt;
        h.y += h.vy * dt;
        h.z += h.vz * dt;
        if (h.y <= 0.35) {
          h.y = 0.35;
          h.vy = Math.abs(h.vy) > 3.5 ? Math.abs(h.vy) * 0.45 : 0;
        }
        // Bounce manholes off road guardrails!
        const road = this.world.findClosestRoad(h.x, h.z);
        if (Math.abs(road.lateral) > road.maxLat - 0.4) {
          const sgn = Math.sign(road.lateral) || 1;
          h.x = road.sample.x + road.sample.rx * sgn * (road.maxLat - 0.5);
          h.z = road.sample.z + road.sample.rz * sgn * (road.maxLat - 0.5);
          const nx = -sgn * road.sample.rx;
          const nz = -sgn * road.sample.rz;
          const vn = h.vx * nx + h.vz * nz;
          if (vn < 0) {
            h.vx -= 2 * vn * nx;
            h.vz -= 2 * vn * nz;
          }
        }
      } else if (h.kind === 'rpg' || h.kind === 'blue_shell') {
        const tgt = h.targetId ? this.racers.get(h.targetId) : null;
        if (tgt && !tgt.finished) {
          const dx = tgt.x - h.x;
          const dz = tgt.z - h.z;
          const dist = Math.max(0.1, Math.hypot(dx, dz));
          const homeSpeed = h.kind === 'blue_shell' ? 92 : 84;
          const desiredVx = (dx / dist) * homeSpeed;
          const desiredVz = (dz / dist) * homeSpeed;
          h.vx += (desiredVx - h.vx) * Math.min(1, dt * (h.kind === 'blue_shell' ? 7.5 : 6.2));
          h.vz += (desiredVz - h.vz) * Math.min(1, dt * (h.kind === 'blue_shell' ? 7.5 : 6.2));
        }
        h.x += h.vx * dt;
        h.z += h.vz * dt;
        // Blue Shell flies high, then dives down onto its target in the final stretch
        if (h.kind === 'blue_shell') {
          h.y = Math.max(0.85, (h.y ?? 4.2) - dt * 1.65);
        }
      }

      const m = this.hazardMeshes.get(h.id);
      if (m) {
        m.position.set(h.x, this.world.groundY(h.x, h.z) + (h.y || 0.4), h.z);
        if (h.kind === 'manhole') m.rotation.y += dt * 10;
        else if (h.kind === 'rpg' || h.kind === 'blue_shell') m.rotation.y = Math.atan2(-h.vx, -h.vz);
      }

      let hit = false;
      const hitRadiusBase = h.kind === 'oil' ? 2.75 : 2.55;
      const hitCeiling = h.kind === 'blue_shell' ? 5.0 : 2.6;
      for (const r of this.racers.values()) {
        if (r.id === h.ownerId && h.life > (h.kind === 'trap' || h.kind === 'oil' ? 14.5 : 3.6)) continue;
        if (!this.friendlyFire && h.ownerIsHuman && !r.isAI && r.id !== h.ownerId) continue;
        if (now < r.invulnUntil) continue;

        const d = Math.hypot(r.x - h.x, r.z - h.z);
        if (d < hitRadiusBase * (r.scale || 1) && (h.y || 0) < hitCeiling) {
          hit = true;
          if (now < r.shieldUntil && h.kind !== 'blue_shell') {
            this._broadcastRaceEvent(`🛡️ ${r.name} ha respinto l'attacco con lo Scudo EMP!`, '#a855f7');
          } else {
            r.spinUntil = now + (h.kind === 'oil' ? 1300 : h.kind === 'blue_shell' ? 1500 : 1150);
            r.invulnUntil = now + 2600;
            r.speed *= h.kind === 'oil' ? 0.52 : h.kind === 'blue_shell' ? 0.35 : 0.42;
            const reason =
              h.kind === 'rpg'
                ? `🚀 ${r.name} colpito dal Razzo RPG di ${h.ownerName}!`
                : h.kind === 'blue_shell'
                  ? `🔵 ${r.name} centrato dal GUSCIO BLU di ${h.ownerName}! Niente scudo che tenga!`
                  : h.kind === 'trap'
                    ? `🧯 ${r.name} ha centrato la Trappola di ${h.ownerName}!`
                    : h.kind === 'oil'
                      ? `🛢️ ${r.name} è scivolato sull'Olio di ${h.ownerName}!`
                      : `🕳️ ${r.name} colpito dal TOMBINO di ${h.ownerName}!`;
            if (r.id === this.localCode) {
              playManholeClang();
              this.onFeed(reason, '#ef4444');
            } else if (!r.isAI) {
              this.net?.send({ type: 'RACE_HIT', targetCode: r.id, reason });
            }
            this._broadcastHazardFx(h.kind === 'rpg' || h.kind === 'blue_shell' ? 'explosion' : 'manhole_throw', reason, '#ef4444');
          }
          break;
        }
      }
      if (hit) this._removeHazardAt(i);
    }
  }

  _removeHazardAt(idx) {
    const h = this.hazards[idx];
    const m = this.hazardMeshes.get(h.id);
    if (m && this.world) this.world.group.remove(m);
    this.hazardMeshes.delete(h.id);
    this.hazards.splice(idx, 1);
  }

  // =========================================================
  // 100% RELIABLE 4-SECTOR CHECKPOINT LAP & FINISH PROGRESSION
  // =========================================================
  _updateRacerTrackProgress(r, sampleIdx, now) {
    const N = this.world.sampleCount;
    const prev = r.lastSampleIdx;
    const prevSec = Math.floor((prev / N) * 4);
    const curSec = Math.floor((sampleIdx / N) * 4);

    // Record checkpoint sectors cleanly even when taking shortcuts!
    if (curSec === 0 && r.sectorMask === 0) {
      r.sectorMask |= 1;
    } else if (curSec === 1 && (r.sectorMask & 1 || prevSec === 0)) {
      r.sectorMask |= 3;
    } else if (curSec === 2 && (r.sectorMask & 2)) {
      r.sectorMask |= 7;
    } else if (curSec === 3 && (r.sectorMask & 4)) {
      r.sectorMask |= 15;
    }

    // Crossed Start/Finish line going forward after clearing sectors 1, 2, 3!
    const crossedForward = prev > N * 0.72 && sampleIdx < N * 0.28;
    const hasClearedCircuit = (r.sectorMask & 14) === 14; // bits 1, 2, 3 set!

    if (crossedForward && hasClearedCircuit) {
      r.lap++;
      r.sectorMask = 1; // Sector 0 of new lap
      if (r.id === this.localCode) {
        if (r.lap > this.totalLaps) {
          playLapFanfare(true);
        } else {
          playLapFanfare(false);
          this.onFeed(
            r.lap === this.totalLaps ? '🔥 ULTIMO GIRO! Spingi al massimo!' : `🏁 Giro ${r.lap} / ${this.totalLaps}!`,
            '#facc15'
          );
        }
      }
      if (r.lap > this.totalLaps && !r.finished) {
        r.finished = true;
        r.finishTime = Math.max(1, (now - this.raceStartedAt) / 1000);
        if (r.id === this.localCode) {
          this.onFeed(`🏆 TRAGUARDO! Tempo finale: ${formatRaceTime(r.finishTime)} — Classifica provvisoria attiva!`, '#4ade80');
          if (!this.isSimHost) {
            this._sendLocalRaceState(r, now);
          }
        }
        if (this.isSimHost) {
          this._checkRaceCompletion(now);
        }
      }
    }

    r.lastSampleIdx = sampleIdx;
    // Keep progress accurate when sitting behind the line at start
    const lapBase = r.finished ? this.totalLaps : r.lap - 1;
    const frac = r.sectorMask === 0 && sampleIdx > N * 0.75 ? (sampleIdx - N) / N : sampleIdx / N;
    r.progress = lapBase + frac;
  }

  _updateStandings() {
    const arr = Array.from(this.racers.values());
    arr.sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    arr.forEach((r, idx) => {
      r.place = idx + 1;
    });
    return arr;
  }

  _buildStandings() {
    return this._updateStandings().map((r) => ({
      id: r.id,
      name: r.name,
      isAI: r.isAI,
      place: r.place,
      finished: r.finished,
      finishTime: r.finished ? r.finishTime : 0,
      lap: Math.min(this.totalLaps, r.lap),
      paint: r.carConfig?.paint || 'crimson',
      accent: r.accent,
      entityId: r.isAI ? r.entityId || null : null,
    }));
  }

  _enterFinishCelebration(now, standings, fromNetwork = false) {
    if (this.phase === 'finished') return;
    this.phase = 'finished';
    stopRaceEngineAudio();
    playLapFanfare(true);
    const fb = document.getElementById('race-finish-banner');
    if (fb) fb.style.display = 'flex';
    const ww = document.getElementById('race-wrong-way');
    if (ww) ww.style.display = 'none';
    const ls = document.getElementById('race-live-standings');
    if (ls) ls.style.display = 'none';
    const sb = document.getElementById('race-spectate-bar');
    if (sb) sb.style.display = 'none';
    this.pendingFinishStandings = standings;
    this.finishPendingAt = now + (fromNetwork ? 950 : 1300);
  }

  _finalizeRaceNow(now) {
    if (this.finishedBroadcasted) return;
    this.finishedBroadcasted = true;
    const elapsed = (now - this.raceStartedAt) / 1000;
    for (const r of this.racers.values()) {
      if (!r.finished) {
        const remFrac = Math.max(0.05, this.totalLaps - r.progress);
        r.finishTime = elapsed + remFrac * 24;
      }
    }
    const standings = this._buildStandings();
    this.net?.send({ type: 'RACE_FINISH', standings });
    this._enterFinishCelebration(now, standings, false);
  }

  _checkRaceCompletion(now) {
    if (this.finishedBroadcasted) return;
    const allRacers = Array.from(this.racers.values());
    const humans = allRacers.filter((r) => !r.isAI);
    const allHumansDone = humans.length > 0 && humans.every((h) => h.finished);
    const everyoneDone = allRacers.length > 0 && allRacers.every((r) => r.finished);

    // Let AI drivers continue racing until they cross the finish line!
    // Safety cap: once ALL humans have finished, give remaining AI up to 30s to finish so nobody waits forever.
    if (everyoneDone) {
      this._finalizeRaceNow(now);
      return;
    }
    if (allHumansDone) {
      if (!this.allHumansDoneAt) {
        this.allHumansDoneAt = now;
      } else if (now - this.allHumansDoneAt >= 30000) {
        this._finalizeRaceNow(now);
      }
    }
  }

  _broadcastRaceTick(now) {
    const racersPayload = [];
    for (const r of this.racers.values()) {
      racersPayload.push({
        id: r.id,
        x: Math.round(r.x * 100) / 100,
        z: Math.round(r.z * 100) / 100,
        h: Math.round((r.y || 0) * 100) / 100,
        p: Math.round((r.pitch || 0) * 100) / 100,
        y: Math.round(r.yaw * 1000) / 1000,
        sp: Math.round(r.speed * 10) / 10,
        dr: r.drifting ? 1 : 0,
        bo: now < r.boostUntil || r.nitroActive ? 1 : 0,
        sh: now < r.shieldUntil ? 1 : 0,
        sn: now < r.spinUntil ? 1 : 0,
        iv: now < r.invulnUntil ? 1 : 0,
        lp: r.lap,
        pr: Math.round(r.progress * 10000) / 10000,
        pl: r.place,
        fn: r.finished ? 1 : 0,
        ft: r.finishTime ? Math.round(r.finishTime * 100) / 100 : 0,
      });
    }
    const hazardsPayload = this.hazards.map((h) => ({
      id: h.id,
      k: h.kind,
      x: Math.round(h.x * 100) / 100,
      y: Math.round((h.y || 0.4) * 100) / 100,
      z: Math.round(h.z * 100) / 100,
    }));
    this.net?.send({ type: 'RACE_TICK', racers: racersPayload, hazards: hazardsPayload });
  }

  // =========================================================
  // DIRTY-CHECKED HUD, 2-SLOT ITEM QUEUE, WRONG-WAY ARROW & MINIMAP
  // =========================================================
  _setTextCached(id, val) {
    if (this._hudCache[id] === val) return;
    this._hudCache[id] = val;
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  }

  _renderHUD(now) {
    const me = this._getLocalRacer();
    if (!me) return;

    this._setTextCached('race-pos-val', `${me.place}°`);
    this._setTextCached('race-pos-total', `/ ${this.racers.size}`);
    this._setTextCached('race-lap-val', `${Math.min(this.totalLaps, me.lap)} / ${this.totalLaps}`);
    const elapsed = this.phase === 'countdown' ? 0 : me.finished ? me.finishTime : (now - this.raceStartedAt) / 1000;
    this._setTextCached('race-time-val', formatRaceTime(elapsed));

    const kmh = Math.round(Math.abs(me.speed) * 6.0);
    this._setTextCached('race-speed-val', String(kmh));

    const isBoost = now < me.boostUntil || me.nitroActive;
    const rpmFill = document.getElementById('race-rpm-fill');
    if (rpmFill) {
      const pct = Math.min(100, Math.round((kmh / (me.stats?.topSpeedKmh || 324)) * 100));
      rpmFill.style.width = `${pct}%`;
      rpmFill.style.background = isBoost ? '#38bdf8' : pct > 86 ? '#c42a2a' : '#f0ece9';
    }

    const nitroFill = document.getElementById('race-nitro-fill');
    if (nitroFill) {
      const npct = Math.max(0, Math.min(100, Math.round(me.nitro)));
      nitroFill.style.width = `${npct}%`;
      nitroFill.style.background = me.nitroActive ? '#fb7185' : npct >= 50 ? '#22d3ee' : '#64748b';
    }

    const driftFill = document.getElementById('race-drift-fill');
    if (driftFill) {
      const dpct = Math.min(100, Math.round((me.driftCharge / 1.7) * 100));
      driftFill.style.width = `${dpct}%`;
      driftFill.style.background =
        me.driftCharge >= 1.7 ? '#c42a2a' : me.driftCharge >= 0.85 ? '#f97316' : '#facc15';
    }

    // Post-Finish Live Provisional Standings + Spectator Bar while waiting for teammates / AI to finish!
    const liveWrap = document.getElementById('race-live-standings');
    const specBar = document.getElementById('race-spectate-bar');
    const showWaiting = me.finished && this.phase === 'racing';
    if (liveWrap) {
      if (this._hudCache.showWaiting !== showWaiting) {
        this._hudCache.showWaiting = showWaiting;
        liveWrap.style.display = showWaiting ? 'flex' : 'none';
      }
      if (showWaiting) {
        const ordered = this._updateStandings();
        const rowsHtml = ordered
          .map((r) => {
            const isMe = r.id === this.localCode;
            const statusTxt = r.finished
              ? `<span class="rls-time">✓ ${formatRaceTime(r.finishTime)}</span>`
              : `<span class="rls-lap">Giro ${Math.min(this.totalLaps, r.lap)}/${this.totalLaps}</span>`;
            const badge = r.isAI ? 'BOT' : isMe ? 'TU' : 'AMICO';
            return `<div class="rls-row${isMe ? ' me' : ''}${r.finished ? ' done' : ''}">
              <span class="rls-pos">${r.place}°</span>
              <span class="rls-name">${r.name} <small>${badge}</small></span>
              ${statusTxt}
            </div>`;
          })
          .join('');
        const listEl = document.getElementById('race-live-standings-list');
        if (listEl && this._hudCache.liveStandingsHtml !== rowsHtml) {
          this._hudCache.liveStandingsHtml = rowsHtml;
          listEl.innerHTML = rowsHtml;
        }
        const skipBtn = document.getElementById('race-skip-bots-btn');
        if (skipBtn) {
          const allHumansDone = Array.from(this.racers.values())
            .filter((r) => !r.isAI)
            .every((h) => h.finished);
          skipBtn.style.display = this.isSimHost && allHumansDone ? 'block' : 'none';
        }
      }
    }
    if (specBar) {
      const specTgt = showWaiting ? this._findRacer(this.spectateTargetId) : null;
      const showSpec = !!(showWaiting && specTgt && specTgt.id !== me.id);
      if (this._hudCache.showSpec !== showSpec) {
        this._hudCache.showSpec = showSpec;
        specBar.style.display = showSpec ? 'flex' : 'none';
      }
      if (showSpec && specTgt) {
        this._setTextCached(
          'race-spectate-name',
          `${specTgt.name} (${specTgt.isAI ? 'BOT' : 'COMPAGNO'} · Giro ${Math.min(this.totalLaps, specTgt.lap)}/${this.totalLaps})`
        );
      }
    }

    // Wrong-Way live rotating directional arrow
    const wwEl = document.getElementById('race-wrong-way');
    const wwArrow = document.getElementById('race-wrong-way-arrow');
    if (wwEl) {
      const showWw = this.wrongWayActive && this.phase === 'racing' && !me.finished;
      if (this._hudCache.showWw !== showWw) {
        this._hudCache.showWw = showWw;
        wwEl.style.display = showWw ? 'flex' : 'none';
      }
      if (showWw && wwArrow) {
        wwArrow.style.transform = `rotate(${Math.round(this.wrongWayArrowDeg)}deg)`;
      }
    }

    // Strict 2-Slot Item Queue HUD (Active Big Slot 1 + Always-Visible Smaller Slot 2 right beside it!)
    const rolling = now < me.itemRollUntil;
    const activeId = me.items[0] || null;
    const nextId = me.items[1] || null;
    const rollTick = rolling ? Math.floor(now / 75) % ITEM_POOL.length : -1;
    const itemKey = `${activeId || 'none'}_${nextId || 'none'}_${rollTick}`;

    if (this._hudCache.itemKey !== itemKey) {
      this._hudCache.itemKey = itemKey;
      const itemIcon = document.getElementById('race-item-icon');
      const itemName = document.getElementById('race-item-name');
      const itemBox = document.getElementById('race-item-slot');
      const nextBox = document.getElementById('race-item-next');
      const nextIcon = document.getElementById('race-item-next-icon');
      const nextName = document.getElementById('race-item-next-name');

      if (itemIcon && itemName && itemBox) {
        itemBox.classList.toggle('rolling', rolling);
        if (rolling) {
          const fakeDef = RACE_ITEMS[ITEM_POOL[rollTick]];
          itemIcon.textContent = fakeDef?.icon || '❓';
          itemName.textContent = 'ESTRAZIONE...';
          itemBox.style.borderColor = '#facc15';
        } else if (activeId && RACE_ITEMS[activeId]) {
          const def = RACE_ITEMS[activeId];
          itemIcon.textContent = def.icon;
          itemName.textContent = def.short;
          itemBox.style.borderColor = def.color;
        } else {
          itemIcon.textContent = '—';
          itemName.textContent = 'VUOTO (0/2)';
          itemBox.style.borderColor = 'rgba(255,255,255,0.16)';
        }
      }

      if (nextBox && nextIcon && nextName) {
        nextBox.style.display = 'flex';
        if (nextId && RACE_ITEMS[nextId]) {
          const ndef = RACE_ITEMS[nextId];
          nextBox.style.opacity = '1';
          nextBox.style.borderColor = ndef.color;
          nextIcon.textContent = ndef.icon;
          nextName.textContent = ndef.short;
        } else {
          nextBox.style.opacity = '0.52';
          nextBox.style.borderColor = 'rgba(255,255,255,0.16)';
          nextIcon.textContent = '·';
          nextName.textContent = '2° SLOT';
        }
      }
    }

    const mm = document.getElementById('race-minimap-canvas');
    if (mm && now - this.lastMmAt >= 100) {
      this.lastMmAt = now;
      this._drawRaceMinimap(mm);
    }
  }

  _buildStaticMinimapCache(w, h) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const s of this.world.samples) {
      if (s.x < minX) minX = s.x;
      if (s.x > maxX) maxX = s.x;
      if (s.z < minZ) minZ = s.z;
      if (s.z > maxZ) maxZ = s.z;
    }
    this._mmBounds = { minX: minX - 42, maxX: maxX + 42, minZ: minZ - 42, maxZ: maxZ + 42 };
    const b = this._mmBounds;
    const mapX = (x) => ((x - b.minX) / (b.maxX - b.minX)) * (w - 20) + 10;
    const mapY = (z) => ((z - b.minZ) / (b.maxZ - b.minZ)) * (h - 20) + 10;

    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const ctx = off.getContext('2d');

    for (const br of this.world.branches) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      br.samples.forEach((s, i) => {
        const px = mapX(s.x);
        const py = mapY(s.z);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(240, 236, 233, 0.48)';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    this.world.samples.forEach((s, i) => {
      const px = mapX(s.x);
      const py = mapY(s.z);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.stroke();

    const s0 = this.world.samples[0];
    ctx.fillStyle = '#facc15';
    ctx.fillRect(mapX(s0.x) - 3.5, mapY(s0.z) - 3.5, 7, 7);

    this._mmBaseCanvas = off;
  }

  _drawRaceMinimap(canvas) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    if (!this._mmBaseCanvas) this._buildStaticMinimapCache(w, h);

    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this._mmBaseCanvas, 0, 0);

    const b = this._mmBounds;
    const mapX = (x) => ((x - b.minX) / (b.maxX - b.minX)) * (w - 20) + 10;
    const mapY = (z) => ((z - b.minZ) / (b.maxZ - b.minZ)) * (h - 20) + 10;

    for (const hz of this.hazards) {
      ctx.fillStyle = hz.kind === 'oil' ? '#14b8a6' : '#ef4444';
      ctx.beginPath();
      ctx.arc(mapX(hz.x), mapY(hz.z), 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const r of this.racers.values()) {
      const isMe = r.id === this.localCode;
      ctx.fillStyle = isMe ? '#4ade80' : r.isAI ? '#c42a2a' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(mapX(r.x), mapY(r.z), isMe ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (isMe) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
  }
}

export { buildRaceInitState } from './config.js';
