import * as THREE from 'three';
import {
  RACE_TRACKS,
  RACE_ITEMS,
  RACE_AI_DRIVERS,
  SQUAD_COLORS,
  computeCarStats,
  sanitizeCarConfig,
} from './config.js';
import {
  CalvanicoRacingWorld,
  createVantaCarMesh,
  createManholeProjectileMesh,
  createRpgProjectileMesh,
  createTrapHazardMesh,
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
} from './audio.js';

const ITEM_POOL = ['manhole', 'triple_manhole', 'turbo_coffee', 'rpg_shell', 'emp_shield', 'extinguisher_trap'];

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
  constructor({ engine, TEX, net, onFeed, onFinish }) {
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

    this.world = null;
    this.racers = new Map(); // id -> racer state
    this.racerMeshes = new Map(); // id -> THREE.Group
    this.hazards = []; // active projectiles / traps
    this.hazardMeshes = new Map(); // hazardId -> THREE.Object3D
    this.landingRings = []; // red warning targets on asphalt for airborne manholes

    this.phase = 'countdown'; // 'countdown' | 'racing' | 'finished'
    this.countdownStartAt = 0;
    this.raceStartedAt = 0;
    this.lastCountdownStage = -1;
    this.camMode = 'chase'; // 'chase' | 'hood'
    this.lastHostBroadcastAt = 0;
    this.lastClientSendAt = 0;
    this.hazardSeq = 1;
    this.finishedBroadcasted = false;

    // Reusable vectors (zero per-frame GC)
    this._camTarget = new THREE.Vector3();
    this._camLook = new THREE.Vector3();
  }

  start({ initState, localCode, isSimHost }) {
    this.stop();
    this.active = true;
    this.localCode = localCode;
    this.isSimHost = !!isSimHost;
    this.finishedBroadcasted = false;

    const trackId = initState?.trackId || 'calvanico_night';
    this.trackDef = RACE_TRACKS.find((t) => t.id === trackId) || RACE_TRACKS[0];
    this.totalLaps = Math.max(1, Math.min(5, initState?.laps || this.trackDef.laps || 3));

    // Switch engine scene cleanly to racing world
    this.engine.lobbyGroup.visible = false;
    this.engine.gameGroup.visible = false;
    if (this.engine.liveryPreviewGroup) this.engine.liveryPreviewGroup.visible = false;
    if (this.engine.lobbyCarGroup) this.engine.lobbyCarGroup.visible = false;

    this.engine.scene.background = new THREE.Color(this.trackDef.skyColor || 0x07060a);
    this.engine.scene.fog = new THREE.FogExp2(this.trackDef.fogColor || 0x0c0a12, 0.0022);
    this.engine.camera.fov = 68;
    this.engine.camera.updateProjectionMatrix();

    this.world = new CalvanicoRacingWorld(this.trackDef, this.TEX);
    this.engine.scene.add(this.world.group);

    // Build grid racers (human squad + all 5 Calvanico animatronics!)
    const roster = Array.isArray(initState?.racers) ? initState.racers : [];
    const totalGrid = roster.length;
    roster.forEach((entry, idx) => {
      const row = Math.floor(idx / 2);
      const col = idx % 2 === 0 ? -3.4 : 3.4;
      const startT = (1 - ((row + 1) * 7.5) / this.world.totalLength + 1) % 1;
      const s = this.world.sampleAt(startT);
      const x = s.x + s.rx * col;
      const z = s.z + s.rz * col;
      const carCfg = sanitizeCarConfig(entry.carConfig);
      const stats = computeCarStats(carCfg);

      const racer = {
        id: entry.id,
        name: entry.name,
        isAI: !!entry.isAI,
        entityId: entry.entityId || null,
        carConfig: carCfg,
        stats,
        scale: entry.scale || 1,
        skill: entry.skill || 0.95,
        throwItem: entry.throwItem || 'manhole',
        accent: entry.accent || SQUAD_COLORS[idx % SQUAD_COLORS.length].hex,
        x,
        y: 0,
        z,
        yaw: s.yaw,
        speed: 0,
        steer: 0,
        drifting: false,
        driftDir: 0,
        driftCharge: 0,
        boostUntil: 0,
        shieldUntil: 0,
        spinUntil: 0,
        item: null,
        itemAmmo: 0,
        lap: 1,
        maxSampleIdx: 0,
        lastSampleIdx: Math.floor(startT * this.world.sampleCount),
        progress: -0.02 - idx * 0.0005,
        finished: false,
        finishTime: 0,
        place: idx + 1,
        laneTarget: (Math.random() - 0.5) * (this.world.roadWidth * 0.55),
        aiNextActionAt: 5500 + idx * 900,
        // Interpolation targets for remote cars
        targetX: x,
        targetZ: z,
        targetYaw: s.yaw,
        wheelSpin: 0,
      };
      this.racers.set(racer.id, racer);

      const mesh = createVantaCarMesh(carCfg, {
        animatronicId: racer.isAI ? racer.entityId : null,
        TEX: this.TEX,
        scale: racer.scale,
        label: racer.id === this.localCode ? '' : racer.name,
        labelColor: racer.accent,
      });
      mesh.position.set(x, 0, z);
      mesh.rotation.y = s.yaw;
      this.world.group.add(mesh);
      this.racerMeshes.set(racer.id, mesh);
    });

    this.phase = 'countdown';
    this.countdownStartAt = performance.now();
    this.raceStartedAt = this.countdownStartAt + 3400;
    this.lastCountdownStage = -1;
    this.world.setStartLightsState(0);

    // Position camera right behind local VANTA R immediately
    const me = this.racers.get(this.localCode);
    if (me) {
      const bx = me.x + Math.sin(me.yaw) * 10.5;
      const bz = me.z + Math.cos(me.yaw) * 10.5;
      this.engine.camera.position.set(bx, 4.2, bz);
      this.engine.camera.lookAt(me.x, 1.4, me.z);
    }

    this.onFeed(
      `🏁 ${this.trackDef.name} (${this.totalLaps} giri) — Attento ai TOMBINI lanciati dagli Animatronic!`,
      '#f5c518'
    );
    return totalGrid;
  }

  stop() {
    this.active = false;
    stopRaceEngineAudio();
    if (this.world && this.world.group) {
      this.engine.scene.remove(this.world.group);
      this.world.group.traverse((obj) => {
        if (obj.geometry && typeof obj.geometry.dispose === 'function') {
          try {
            obj.geometry.dispose();
          } catch {}
        }
      });
    }
    this.world = null;
    this.racers.clear();
    this.racerMeshes.clear();
    this.hazards = [];
    this.hazardMeshes.clear();
    this.landingRings = [];
  }

  toggleCamera() {
    this.camMode = this.camMode === 'chase' ? 'hood' : 'chase';
  }

  resetLocalToTrack() {
    const me = this.racers.get(this.localCode);
    if (!me || !this.world || this.phase !== 'racing') return;
    const closest = this.world.findClosestSample(me.x, me.z, me.lastSampleIdx);
    me.x = closest.sample.x;
    me.z = closest.sample.z;
    me.yaw = closest.sample.yaw;
    me.speed = Math.min(me.speed, 12);
    me.spinUntil = 0;
    this.onFeed('🔄 VANTA R riposizionata in pista!', '#38bdf8');
  }

  triggerUseItem() {
    if (!this.active || this.phase !== 'racing') return;
    const me = this.racers.get(this.localCode);
    if (!me || !me.item) return;

    const itemId = me.item;
    if (me.itemAmmo > 1) {
      me.itemAmmo--;
    } else {
      me.item = null;
      me.itemAmmo = 0;
    }

    if (this.isSimHost) {
      this._executeItemAction(me, itemId, performance.now());
    } else {
      // Instant responsive client feedback for self-buffs + notify host
      if (itemId === 'turbo_coffee') {
        me.boostUntil = Math.max(me.boostUntil, performance.now() + 2500);
        playRaceBoost();
      } else if (itemId === 'emp_shield') {
        me.shieldUntil = Math.max(me.shieldUntil, performance.now() + 6200);
        playEMPPulse();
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
          rec.targetX = r.x;
          rec.targetZ = r.z;
          rec.targetYaw = r.y;
          rec.speed = r.sp ?? rec.speed;
          rec.drifting = !!r.dr;
          rec.boostUntil = r.bo ? now + 350 : 0;
          rec.shieldUntil = r.sh ? now + 350 : 0;
          rec.spinUntil = r.sn ? now + 350 : 0;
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
      if (msg.kind === 'explosion') {
        playRPGExplosion();
      } else if (msg.kind === 'manhole_throw' || msg.kind === 'ambush_manhole') {
        playManholeClang();
      }
      if (msg.msg) this.onFeed(msg.msg, msg.color || '#f97316');
      return true;
    }

    if (msg.type === 'RACE_HIT') {
      const me = this.racers.get(this.localCode);
      if (me && now > me.shieldUntil) {
        me.spinUntil = now + 1350;
        me.speed *= 0.25;
        playManholeClang();
        this.onFeed(msg.reason || '💥 Colpito da un TOMBINO volante!', '#ef4444');
      }
      return true;
    }

    if (msg.type === 'RACE_EVENT') {
      if (msg.msg) this.onFeed(msg.msg, msg.color || '#f5c518');
      return true;
    }

    if (msg.type === 'RACE_FINISH') {
      this.phase = 'finished';
      stopRaceEngineAudio();
      playLapFanfare(true);
      this.onFinish({
        trackName: this.trackDef.name,
        standings: msg.standings || this._buildStandings(),
      });
      return true;
    }

    // Host-only incoming client telemetry & item usage
    if (!this.isSimHost) return false;

    if (msg.type === 'RACE_STATE' && msg.code) {
      const r = this.racers.get(msg.code);
      if (r && !r.isAI) {
        r.targetX = msg.x;
        r.targetZ = msg.z;
        r.targetYaw = msg.yaw;
        r.x = msg.x;
        r.z = msg.z;
        r.yaw = msg.yaw;
        r.speed = msg.speed || 0;
        r.drifting = !!msg.drifting;
        r.lap = msg.lap || r.lap;
        r.progress = msg.progress ?? r.progress;
        if (msg.boost) r.boostUntil = Math.max(r.boostUntil, now + 300);
        if (msg.shield) r.shieldUntil = Math.max(r.shieldUntil, now + 300);
        if (msg.finished && !r.finished) {
          r.finished = true;
          r.finishTime = msg.finishTime || (now - this.raceStartedAt) / 1000;
          this._checkAllHumansFinished(now);
        }
      }
      return true;
    }

    if (msg.type === 'RACE_USE_ITEM' && msg.code) {
      const r = this.racers.get(msg.code);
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
  // ITEMS, MANHOLES & TRACKSIDE AMBUSHES (AUTHORITATIVE HOST)
  // =========================================================
  _executeItemAction(racer, itemId, now) {
    const fx = -Math.sin(racer.yaw);
    const fz = -Math.cos(racer.yaw);

    if (itemId === 'turbo_coffee') {
      racer.boostUntil = Math.max(racer.boostUntil, now + 2600 * (racer.stats?.boostMult || 1));
      if (racer.id === this.localCode) playRaceBoost();
      this._broadcastRaceEvent(`⚡ ${racer.name} attiva TURBO CAFFÈ VANTA!`, '#38bdf8');
      return;
    }

    if (itemId === 'emp_shield') {
      racer.shieldUntil = Math.max(racer.shieldUntil, now + 6200);
      if (racer.id === this.localCode) playEMPPulse();
      this._broadcastRaceEvent(`🛡️ ${racer.name} attiva Scudo EMP Calvanico!`, '#a855f7');
      return;
    }

    if (itemId === 'manhole' || itemId === 'triple_manhole') {
      const count = itemId === 'triple_manhole' ? 3 : 1;
      for (let i = 0; i < count; i++) {
        const spread = count === 3 ? (i - 1) * 0.14 : 0;
        const ang = racer.yaw + spread;
        const dx = -Math.sin(ang);
        const dz = -Math.cos(ang);
        this._spawnHazard({
          kind: 'manhole',
          ownerId: racer.id,
          ownerName: racer.name,
          x: racer.x + dx * (3.6 + i * 1.4),
          y: 0.7,
          z: racer.z + dz * (3.6 + i * 1.4),
          vx: dx * 74,
          vy: 5.5,
          vz: dz * 74,
          life: 4.5,
        });
      }
      playManholeClang();
      this._broadcastHazardFx('manhole_throw', `🕳️ ${racer.name} ha lanciato un TOMBINO DI GHISA!`, '#e2e8f0');
      return;
    }

    if (itemId === 'rpg_shell') {
      // Lock onto nearest racer ahead in standings!
      let targetId = null;
      let bestPlaceDiff = 999;
      for (const other of this.racers.values()) {
        if (other.id === racer.id || other.finished) continue;
        if (other.progress > racer.progress && other.progress - racer.progress < bestPlaceDiff) {
          bestPlaceDiff = other.progress - racer.progress;
          targetId = other.id;
        }
      }
      this._spawnHazard({
        kind: 'rpg',
        ownerId: racer.id,
        ownerName: racer.name,
        targetId,
        x: racer.x + fx * 3.8,
        y: 1.05,
        z: racer.z + fz * 3.8,
        vx: fx * 82,
        vy: 0,
        vz: fz * 82,
        life: 5.5,
      });
      playRPGExplosion();
      this._broadcastHazardFx('explosion', `🚀 ${racer.name} lancia un RAZZO RPG-7 GUIDATO!`, '#ef4444');
      return;
    }

    if (itemId === 'extinguisher_trap') {
      this._spawnHazard({
        kind: 'trap',
        ownerId: racer.id,
        ownerName: racer.name,
        x: racer.x - fx * 4.2,
        y: 0.1,
        z: racer.z - fz * 4.2,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 24,
      });
      this._broadcastRaceEvent(`🧯 ${racer.name} ha sganciato una trappola Estintore + Sedia!`, '#f97316');
    }
  }

  _spawnHazard(h) {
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
    else if (h.kind === 'trap') mesh = createTrapHazardMesh();
    else mesh = createManholeProjectileMesh();
    mesh.position.set(h.x, h.y || 0.6, h.z);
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
        m.position.set(h.x, h.y, h.z);
        if (h.k === 'manhole') m.rotation.y += 0.25;
      }
    }
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      if (!keep.has(this.hazards[i].id)) {
        const id = this.hazards[i].id;
        const m = this.hazardMeshes.get(id);
        if (m && this.world) this.world.group.remove(m);
        this.hazardMeshes.delete(id);
        this.hazards.splice(i, 1);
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
  // MAIN 60 FPS RACING UPDATE LOOP
  // =========================================================
  update(now, dt, keysPressed) {
    if (!this.active || !this.world) return;

    this.world.updateAnimated(now, dt);

    // 1. Countdown Sequence (3 - 2 - 1 - VIA!)
    if (this.phase === 'countdown') {
      const elapsed = now - this.countdownStartAt;
      let stage = 0;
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
      } else {
        stage = 1;
        banner = '3';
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

    // 2. Drive Local Player's Customized VANTA R Coupe
    const me = this.racers.get(this.localCode);
    if (me) {
      if (this.phase === 'racing') {
        this._stepLocalCarPhysics(me, dt, now, keysPressed);
      } else {
        me.speed *= 0.94;
      }
    }

    // 3. Host Simulates AI Animatronics, Trackside Manhole Ambushers & Projectiles
    if (this.isSimHost && this.phase === 'racing') {
      this._stepAllAIDrivers(dt, now);
      this._stepTracksideAmbushers(now);
      this._stepHazardsHost(dt, now);
      this._updateStandings();

      if (now - this.lastHostBroadcastAt >= 50) {
        this.lastHostBroadcastAt = now;
        this._broadcastRaceTick(now);
      }
    } else if (!this.isSimHost && this.phase === 'racing') {
      // Smoothly interpolate remote teammates & animatronics
      const lerpK = 1 - Math.exp(-13 * dt);
      for (const r of this.racers.values()) {
        if (r.id === this.localCode) continue;
        r.x += (r.targetX - r.x) * lerpK;
        r.z += (r.targetZ - r.z) * lerpK;
        r.yaw += wrapAngle(r.targetYaw - r.yaw) * lerpK;
      }
      this._updateStandings();

      if (me && now - this.lastClientSendAt >= 50) {
        this.lastClientSendAt = now;
        this.net?.send({
          type: 'RACE_STATE',
          x: Math.round(me.x * 100) / 100,
          z: Math.round(me.z * 100) / 100,
          yaw: Math.round(me.yaw * 1000) / 1000,
          speed: Math.round(me.speed * 10) / 10,
          drifting: me.drifting,
          boost: now < me.boostUntil,
          shield: now < me.shieldUntil,
          lap: me.lap,
          progress: Math.round(me.progress * 10000) / 10000,
          finished: me.finished,
          finishTime: me.finishTime,
        });
      }
    }

    // 4. Update all 3D Car Meshes (wheel spin, front wheel steer, body roll, exhaust flames, drift sparks, EMP shield)
    for (const r of this.racers.values()) {
      const m = this.racerMeshes.get(r.id);
      if (!m) continue;
      const spinningOut = now < r.spinUntil;
      m.position.set(r.x, r.y || 0, r.z);
      m.rotation.y = spinningOut ? r.yaw + (r.spinUntil - now) * 0.012 : r.yaw;

      const u = m.userData;
      if (u) {
        // Subtle suspension roll on steering / drift
        const targetRoll = (r.steer || 0) * (r.drifting ? 0.12 : 0.06);
        u.chassis.rotation.z += (targetRoll - u.chassis.rotation.z) * Math.min(1, dt * 10);

        // Rotate wheel rims (calipers stay static!)
        r.wheelSpin = (r.wheelSpin || 0) - r.speed * dt * 2.1;
        for (const w of u.wheels) {
          if (w.userData.isFront) {
            w.rotation.y = (r.steer || 0) * 0.42;
          }
          w.userData.spinGroup.rotation.x = r.wheelSpin;
        }

        // Nitro exhaust flames
        const isBoost = now < r.boostUntil;
        for (const fl of u.exhaustFlames) {
          fl.visible = isBoost;
          if (isBoost) {
            const flick = 0.8 + Math.random() * 0.65;
            fl.scale.set(1, flick, 1);
          }
        }

        // Drift sparks color shifts Blue -> Orange -> Crimson!
        const showSparks = r.drifting && Math.abs(r.speed) > 14;
        if (u.sparkMat && showSparks) {
          u.sparkMat.color.setHex(r.driftCharge >= 1.8 ? 0xc42a2a : r.driftCharge >= 0.9 ? 0xf97316 : 0x38bdf8);
        }
        for (const sp of u.driftSparks) {
          sp.visible = showSparks;
          if (showSparks) sp.scale.setScalar(0.75 + Math.random() * 0.5);
        }

        // EMP Shield dome
        if (u.shieldMesh) {
          u.shieldMesh.visible = now < r.shieldUntil;
          if (u.shieldMesh.visible) u.shieldMesh.rotation.y += dt * 2.5;
        }
      }
    }

    // 5. Update Landing Warning Rings (airborne trackside manholes)
    for (let i = this.landingRings.length - 1; i >= 0; i--) {
      const lr = this.landingRings[i];
      lr.life -= dt;
      if (lr.life <= 0) {
        this.world.group.remove(lr.mesh);
        this.landingRings.splice(i, 1);
      } else {
        const pulse = 0.85 + Math.sin(now * 0.024) * 0.25;
        lr.mesh.scale.set(pulse, pulse, 1);
      }
    }

    // 6. Camera Follow (Dynamic Chase Cam or Cockpit Hood Cam with Speed FOV!)
    if (me) {
      const isBoost = now < me.boostUntil;
      const targetFov = this.camMode === 'hood' ? (isBoost ? 84 : 74) : isBoost ? 82 : 68 + Math.min(8, Math.abs(me.speed) * 0.14);
      this.engine.camera.fov += (targetFov - this.engine.camera.fov) * Math.min(1, dt * 6);
      this.engine.camera.updateProjectionMatrix();

      const fx = -Math.sin(me.yaw);
      const fz = -Math.cos(me.yaw);
      if (this.camMode === 'hood') {
        this._camTarget.set(me.x + fx * 0.4, 1.48, me.z + fz * 0.4);
        this._camLook.set(me.x + fx * 24, 1.15, me.z + fz * 24);
        this.engine.camera.position.lerp(this._camTarget, Math.min(1, dt * 22));
      } else {
        const camDist = isBoost ? 11.4 : 9.8;
        const camH = isBoost ? 3.85 : 4.25;
        this._camTarget.set(me.x - fx * camDist, camH, me.z - fz * camDist);
        this._camLook.set(me.x + fx * 9.5, 1.35, me.z + fz * 9.5);
        this.engine.camera.position.lerp(this._camTarget, Math.min(1, dt * 10));
      }
      this.engine.camera.lookAt(this._camLook);

      // Update procedural V8/Turbo engine sound
      updateRaceEngineAudio(Math.abs(me.speed) / 56, me.drifting, isBoost);
    }

    // 7. Update Motorsport HUD & Live Track Radar
    this._renderHUD(now);
  }

  _stepLocalCarPhysics(me, dt, now, keys) {
    const accelIn = (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) - (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0);
    const steerIn = (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0) - (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0);
    const driftKey = !!(keys['Space'] || keys['ShiftLeft'] || keys['ShiftRight']);
    const isBoost = now < me.boostUntil;
    const isSpin = now < me.spinUntil;

    const maxSpeed = 52 * (me.stats?.speedMult || 1) * (isBoost ? 1.38 : 1.0);
    const accelRate = 34 * (me.stats?.accelMult || 1) * (isBoost ? 1.5 : 1.0);
    const grip = me.stats?.gripMult || 1.0;

    if (isSpin) {
      me.speed *= Math.max(0.2, 1 - 3.2 * dt);
      me.drifting = false;
      me.driftCharge = 0;
    } else {
      if (accelIn > 0) {
        me.speed += accelRate * dt;
      } else if (accelIn < 0) {
        me.speed -= (me.speed > 2 ? 48 : 22) * dt;
      } else {
        me.speed *= Math.max(0, 1 - 0.72 * dt);
      }
      if (isBoost && me.speed < maxSpeed * 0.92) {
        me.speed += 44 * dt;
      }
      me.speed = Math.max(-16, Math.min(maxSpeed, me.speed));

      // Mario Kart Drift & Mini-Turbo Charge
      if (driftKey && me.speed > 18 && (Math.abs(steerIn) > 0 || me.drifting)) {
        if (!me.drifting) {
          me.drifting = true;
          me.driftDir = steerIn !== 0 ? steerIn : 1;
          me.driftCharge = 0;
        }
        me.driftCharge = Math.min(2.4, me.driftCharge + dt * (1.0 + Math.abs(steerIn) * 0.35));
      } else if (me.drifting) {
        // Release Mini-Turbo!
        if (me.driftCharge >= 1.8) {
          me.boostUntil = Math.max(me.boostUntil, now + 1950 * (me.stats?.boostMult || 1));
          playRaceBoost();
          this.onFeed('🔥 ULTRA MINI-TURBO VANTA!', '#c42a2a');
        } else if (me.driftCharge >= 0.9) {
          me.boostUntil = Math.max(me.boostUntil, now + 1150 * (me.stats?.boostMult || 1));
          playRaceBoost();
        } else if (me.driftCharge >= 0.45) {
          me.boostUntil = Math.max(me.boostUntil, now + 620);
          playRaceBoost();
        }
        me.drifting = false;
        me.driftCharge = 0;
      }

      const targetSteer = me.drifting ? me.driftDir * 0.65 + steerIn * 0.55 : steerIn;
      me.steer += (targetSteer - me.steer) * Math.min(1, dt * 11);
      const speedFactor = Math.min(1, Math.abs(me.speed) / 14);
      const turnRate = (me.drifting ? 2.15 : 1.72) * Math.min(1.22, grip);
      const dirSign = me.speed >= -0.5 ? 1 : -1;
      me.yaw = wrapAngle(me.yaw + me.steer * turnRate * speedFactor * dirSign * dt);
    }

    // Move car along forward vector
    const fx = -Math.sin(me.yaw);
    const fz = -Math.cos(me.yaw);
    me.x += fx * me.speed * dt;
    me.z += fz * me.speed * dt;

    // Keep car inside track guardrails + soft off-curb slowdown
    const closest = this.world.findClosestSample(me.x, me.z, me.lastSampleIdx);
    const maxLat = this.world.roadWidth * 0.5 + 1.15;
    if (Math.abs(closest.lateral) > maxLat) {
      const clampedLat = Math.sign(closest.lateral) * maxLat;
      me.x = closest.sample.x + closest.sample.rx * clampedLat;
      me.z = closest.sample.z + closest.sample.rz * clampedLat;
      me.speed *= 0.86;
      // Gently nudge yaw back toward track tangent so player never gets wedged on a guardrail
      const diff = wrapAngle(closest.sample.yaw - me.yaw);
      me.yaw = wrapAngle(me.yaw + diff * 0.25);
    }

    // Track lap & progress
    this._updateRacerTrackProgress(me, closest.idx, now);

    // Boost Pads
    for (const pad of this.world.boostPads) {
      if (Math.hypot(me.x - pad.x, me.z - pad.z) < pad.radius) {
        if (now > me.boostUntil - 600) playRaceBoost();
        me.boostUntil = Math.max(me.boostUntil, now + 1350 * (me.stats?.boostMult || 1));
      }
    }

    // Mario Kart Item Boxes
    for (const box of this.world.itemBoxes) {
      if (now < box.respawnAt) continue;
      if (Math.hypot(me.x - box.x, me.z - box.z) < 2.55) {
        box.respawnAt = now + 5500;
        if (!me.item) {
          // Better items when further back (Mario Kart rubber-band fairness!)
          const pick =
            me.place >= 4 && Math.random() < 0.55
              ? ['turbo_coffee', 'rpg_shell', 'triple_manhole'][Math.floor(Math.random() * 3)]
              : ITEM_POOL[Math.floor(Math.random() * ITEM_POOL.length)];
          me.item = pick;
          me.itemAmmo = pick === 'triple_manhole' ? 3 : 1;
          playItemPickup();
          const def = RACE_ITEMS[pick];
          if (def) this.onFeed(`📦 Oggetto: ${def.icon} ${def.name}! Premi [E] o Click!`, def.color);
        }
      }
    }
  }

  _stepAllAIDrivers(dt, now) {
    // Find average human progress for gentle competitive rubber-banding
    let humanMaxProg = 0;
    for (const r of this.racers.values()) {
      if (!r.isAI && r.progress > humanMaxProg) humanMaxProg = r.progress;
    }

    for (const ai of this.racers.values()) {
      if (!ai.isAI) continue;
      if (ai.finished) {
        ai.speed *= 0.96;
        continue;
      }

      const isSpin = now < ai.spinUntil;
      const isBoost = now < ai.boostUntil;

      // Look ahead on spline
      const closest = this.world.findClosestSample(ai.x, ai.z, ai.lastSampleIdx);
      const lookIdx = (closest.idx + 12) % this.world.sampleCount;
      const tgtS = this.world.samples[lookIdx];
      const tx = tgtS.x + tgtS.rx * ai.laneTarget;
      const tz = tgtS.z + tgtS.rz * ai.laneTarget;

      const desiredYaw = Math.atan2(-(tx - ai.x), -(tz - ai.z));
      const yawErr = wrapAngle(desiredYaw - ai.yaw);
      ai.steer = Math.max(-1, Math.min(1, yawErr * 2.6));
      ai.drifting = Math.abs(yawErr) > 0.34 && ai.speed > 26;

      // Gentle Mario Kart rubber-banding so race stays intense!
      const progGap = humanMaxProg - ai.progress;
      const rubber = Math.max(0.84, Math.min(1.14, 1.0 + progGap * 0.45));
      const targetSpeed = (isSpin ? 8 : 44.5 * ai.skill * rubber * (isBoost ? 1.28 : 1.0));
      ai.speed += (targetSpeed - ai.speed) * Math.min(1, dt * 3.5);
      ai.yaw = wrapAngle(ai.yaw + ai.steer * 2.45 * dt);

      ai.x += -Math.sin(ai.yaw) * ai.speed * dt;
      ai.z += -Math.cos(ai.yaw) * ai.speed * dt;

      // Boost pad check
      for (const pad of this.world.boostPads) {
        if (Math.hypot(ai.x - pad.x, ai.z - pad.z) < pad.radius) {
          ai.boostUntil = Math.max(ai.boostUntil, now + 1100);
        }
      }

      this._updateRacerTrackProgress(ai, closest.idx, now);

      // AI Animatronic throws manholes / traps / RPGs periodically!
      if (now >= ai.aiNextActionAt && !isSpin) {
        ai.aiNextActionAt = now + 7500 + Math.random() * 5500;
        ai.laneTarget = (Math.random() - 0.5) * (this.world.roadWidth * 0.58);
        // Only throw if a human or rival is within 48m so track feels alive without unfair spam
        let hasNearbyTarget = false;
        for (const other of this.racers.values()) {
          if (other.id !== ai.id && Math.hypot(other.x - ai.x, other.z - ai.z) < 52) {
            hasNearbyTarget = true;
            break;
          }
        }
        if (hasNearbyTarget) {
          const item = Math.random() < 0.72 ? ai.throwItem || 'manhole' : 'extinguisher_trap';
          this._executeItemAction(ai, item, now);
        }
      }
    }
  }

  _stepTracksideAmbushers(now) {
    // Trackside animatronics (Giant Zio Benni, Prof. Voto=0, Prof. Gaudieri) lob spinning manholes onto the road!
    for (const amb of this.world.ambushers) {
      if (now < amb.nextThrowAt) continue;
      // Check if any racer is approaching this ambush tower
      let targetRacer = null;
      for (const r of this.racers.values()) {
        if (r.finished) continue;
        const d = Math.hypot(r.x - amb.roadX, r.z - amb.roadZ);
        if (d < 46) {
          targetRacer = r;
          break;
        }
      }
      if (!targetRacer) continue;
      amb.nextThrowAt = now + 6800 + Math.random() * 3400;

      // Lob a heavy iron manhole onto a predicted lane spot on the asphalt!
      const lat = (Math.random() - 0.5) * (this.world.roadWidth * 0.62);
      const landX = amb.roadX + amb.rx * lat;
      const landZ = amb.roadZ + amb.rz * lat;
      const flightTime = 0.85;
      const vx = (landX - amb.x) / flightTime;
      const vz = (landZ - amb.z) / flightTime;
      const vy = (0.5 - amb.y + 0.5 * 22 * flightTime * flightTime) / flightTime;

      this._spawnHazard({
        kind: 'manhole',
        ownerId: `ambush_${amb.entityId}`,
        ownerName: amb.entityId.toUpperCase(),
        x: amb.x,
        y: amb.y,
        z: amb.z,
        vx,
        vy,
        vz,
        life: 6.2,
        isAmbush: true,
      });

      // Red target warning ring on asphalt!
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.4, 2.0, 24),
        new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(landX, 0.08, landZ);
      this.world.group.add(ring);
      this.landingRings.push({ mesh: ring, life: 1.4 });

      this._broadcastHazardFx(
        'ambush_manhole',
        `⚠️ ${amb.entityId === 'ziobenni' ? 'Zio Benni GIGANTE' : 'Animatronic'} ha lanciato un TOMBINO in pista!`,
        '#ef4444'
      );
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
          if (h.isAmbush) {
            h.vx *= 0.25;
            h.vz *= 0.25;
          }
        }
      } else if (h.kind === 'rpg') {
        const tgt = h.targetId ? this.racers.get(h.targetId) : null;
        if (tgt && !tgt.finished) {
          const dx = tgt.x - h.x;
          const dz = tgt.z - h.z;
          const dist = Math.max(0.1, Math.hypot(dx, dz));
          const desiredVx = (dx / dist) * 86;
          const desiredVz = (dz / dist) * 86;
          h.vx += (desiredVx - h.vx) * Math.min(1, dt * 6.5);
          h.vz += (desiredVz - h.vz) * Math.min(1, dt * 6.5);
        }
        h.x += h.vx * dt;
        h.z += h.vz * dt;
      }

      const m = this.hazardMeshes.get(h.id);
      if (m) {
        m.position.set(h.x, h.y || 0.4, h.z);
        if (h.kind === 'manhole') {
          m.rotation.y += dt * 11;
        } else if (h.kind === 'rpg') {
          m.rotation.y = Math.atan2(-h.vx, -h.vz);
        }
      }

      // Collision with racers!
      let hit = false;
      for (const r of this.racers.values()) {
        if (r.id === h.ownerId && h.life > (h.kind === 'trap' ? 23.0 : 4.1)) continue;
        const d = Math.hypot(r.x - h.x, r.z - h.z);
        if (d < 2.65 * (r.scale || 1) && (h.y || 0) < 2.8) {
          hit = true;
          if (now < r.shieldUntil) {
            this._broadcastRaceEvent(`🛡️ ${r.name} ha respinto l'attacco con lo Scudo EMP!`, '#a855f7');
          } else {
            r.spinUntil = now + 1350;
            r.speed *= 0.24;
            const reason =
              h.kind === 'rpg'
                ? `🚀 ${r.name} colpito dal Razzo RPG di ${h.ownerName}!`
                : h.kind === 'trap'
                  ? `🧯 ${r.name} ha centrato la trappola Estintore+Sedia!`
                  : `🕳️ ${r.name} è stato centrato da un TOMBINO DI GHISA!`;
            if (r.id === this.localCode) {
              playManholeClang();
              this.onFeed(reason, '#ef4444');
            } else if (!r.isAI) {
              this.net?.send({ type: 'RACE_HIT', targetCode: r.id, reason });
            }
            this._broadcastHazardFx(h.kind === 'rpg' ? 'explosion' : 'manhole_throw', reason, '#ef4444');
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

  _updateRacerTrackProgress(r, sampleIdx, now) {
    const N = this.world.sampleCount;
    const prev = r.lastSampleIdx;
    // Detect finish-line crossing (wrapped forward from > 82% to < 18%)
    if (prev > N * 0.82 && sampleIdx < N * 0.18 && r.maxSampleIdx > N * 0.55) {
      r.lap++;
      r.maxSampleIdx = sampleIdx;
      if (r.id === this.localCode) {
        if (r.lap > this.totalLaps) {
          playLapFanfare(true);
        } else {
          playLapFanfare(false);
          this.onFeed(
            r.lap === this.totalLaps ? '🔥 ULTIMO GIRO! Dai tutto con la VANTA R!' : `🏁 Giro ${r.lap} / ${this.totalLaps}!`,
            '#facc15'
          );
        }
      }
      if (r.lap > this.totalLaps && !r.finished) {
        r.finished = true;
        r.finishTime = (now - this.raceStartedAt) / 1000;
        if (r.id === this.localCode) {
          this.onFeed(`🏆 TRAGUARDO! Tempo finale: ${formatRaceTime(r.finishTime)}`, '#4ade80');
        }
        if (this.isSimHost) this._checkAllHumansFinished(now);
      }
    } else if (sampleIdx > r.maxSampleIdx && sampleIdx - prev < N * 0.3) {
      r.maxSampleIdx = sampleIdx;
    }
    r.lastSampleIdx = sampleIdx;
    r.progress = (r.lap - 1) + sampleIdx / N;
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
      finishTime: r.finished ? r.finishTime : null,
      lap: Math.min(this.totalLaps, r.lap),
      paint: r.carConfig?.paint || 'crimson',
      accent: r.accent,
    }));
  }

  _checkAllHumansFinished(now) {
    if (this.finishedBroadcasted) return;
    const humans = Array.from(this.racers.values()).filter((r) => !r.isAI);
    const allDone = humans.length > 0 && humans.every((h) => h.finished);
    if (allDone) {
      this.finishedBroadcasted = true;
      // Estimate finish times for AI still on track
      const elapsed = (now - this.raceStartedAt) / 1000;
      for (const r of this.racers.values()) {
        if (!r.finished) {
          const remFrac = Math.max(0.05, this.totalLaps - r.progress);
          r.finishTime = elapsed + remFrac * 18;
        }
      }
      const standings = this._buildStandings();
      this.net?.send({ type: 'RACE_FINISH', standings });
      this.phase = 'finished';
      stopRaceEngineAudio();
      playLapFanfare(true);
      this.onFinish({ trackName: this.trackDef.name, standings });
    }
  }

  _broadcastRaceTick(now) {
    const racersPayload = [];
    for (const r of this.racers.values()) {
      racersPayload.push({
        id: r.id,
        x: Math.round(r.x * 100) / 100,
        z: Math.round(r.z * 100) / 100,
        y: Math.round(r.yaw * 1000) / 1000,
        sp: Math.round(r.speed * 10) / 10,
        dr: r.drifting ? 1 : 0,
        bo: now < r.boostUntil ? 1 : 0,
        sh: now < r.shieldUntil ? 1 : 0,
        sn: now < r.spinUntil ? 1 : 0,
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
  // MOTORSPORT HUD & LIVE CIRCUIT RADAR RENDERING
  // =========================================================
  _renderHUD(now) {
    const me = this.racers.get(this.localCode);
    if (!me) return;

    const posEl = document.getElementById('race-pos-val');
    const totalEl = document.getElementById('race-pos-total');
    const lapEl = document.getElementById('race-lap-val');
    const timeEl = document.getElementById('race-time-val');
    const spdEl = document.getElementById('race-speed-val');
    const rpmFill = document.getElementById('race-rpm-fill');
    const driftFill = document.getElementById('race-drift-fill');
    const itemIcon = document.getElementById('race-item-icon');
    const itemName = document.getElementById('race-item-name');
    const itemBox = document.getElementById('race-item-slot');

    if (posEl) posEl.textContent = `${me.place}°`;
    if (totalEl) totalEl.textContent = `/ ${this.racers.size}`;
    if (lapEl) lapEl.textContent = `${Math.min(this.totalLaps, me.lap)} / ${this.totalLaps}`;
    if (timeEl) {
      const elapsed = this.phase === 'countdown' ? 0 : (now - this.raceStartedAt) / 1000;
      timeEl.textContent = formatRaceTime(elapsed);
    }

    const kmh = Math.round(Math.abs(me.speed) * 6.0);
    if (spdEl) spdEl.textContent = String(kmh);
    if (rpmFill) {
      const pct = Math.min(100, Math.round((kmh / (me.stats?.topSpeedKmh || 320)) * 100));
      rpmFill.style.width = `${pct}%`;
      rpmFill.style.background = now < me.boostUntil ? '#38bdf8' : pct > 85 ? '#c42a2a' : '#f0ece9';
    }
    if (driftFill) {
      const dpct = Math.min(100, Math.round((me.driftCharge / 1.8) * 100));
      driftFill.style.width = `${dpct}%`;
      driftFill.style.background =
        me.driftCharge >= 1.8 ? '#c42a2a' : me.driftCharge >= 0.9 ? '#f97316' : '#38bdf8';
    }

    if (itemIcon && itemName && itemBox) {
      if (me.item && RACE_ITEMS[me.item]) {
        const def = RACE_ITEMS[me.item];
        itemIcon.textContent = def.icon;
        itemName.textContent = me.itemAmmo > 1 ? `${def.short} x${me.itemAmmo}` : def.short;
        itemBox.style.borderColor = def.color;
      } else {
        itemIcon.textContent = '—';
        itemName.textContent = 'VUOTO';
        itemBox.style.borderColor = 'rgba(255,255,255,0.14)';
      }
    }

    // Mini circuit radar canvas
    const mm = document.getElementById('race-minimap-canvas');
    if (mm && (!this._lastMm || now - this._lastMm > 60)) {
      this._lastMm = now;
      this._drawRaceMinimap(mm);
    }
  }

  _drawRaceMinimap(canvas) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Compute track bounds once
    if (!this._mmBounds) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const s of this.world.samples) {
        if (s.x < minX) minX = s.x;
        if (s.x > maxX) maxX = s.x;
        if (s.z < minZ) minZ = s.z;
        if (s.z > maxZ) maxZ = s.z;
      }
      this._mmBounds = { minX: minX - 24, maxX: maxX + 24, minZ: minZ - 24, maxZ: maxZ + 24 };
    }
    const b = this._mmBounds;
    const mapX = (x) => ((x - b.minX) / (b.maxX - b.minX)) * (w - 20) + 10;
    const mapY = (z) => ((z - b.minZ) / (b.maxZ - b.minZ)) * (h - 20) + 10;

    // Draw closed spline
    ctx.strokeStyle = 'rgba(240, 236, 233, 0.34)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    this.world.samples.forEach((s, i) => {
      const px = mapX(s.x);
      const py = mapY(s.z);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.stroke();

    // Start line marker
    const s0 = this.world.samples[0];
    ctx.fillStyle = '#facc15';
    ctx.fillRect(mapX(s0.x) - 3, mapY(s0.z) - 3, 6, 6);

    // Flying manholes / hazards
    for (const hz of this.hazards) {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(mapX(hz.x), mapY(hz.z), 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Racers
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

export function buildRaceInitState({ members, settings }) {
  const trackId = settings?.raceTrack || 'calvanico_night';
  const laps = Math.max(1, Math.min(5, settings?.raceLaps || 3));
  const racers = [];

  (members || []).forEach((m, idx) => {
    racers.push({
      id: m.code,
      name: m.name,
      isAI: false,
      carConfig: sanitizeCarConfig(m.carConfig),
      scale: 1,
      accent: SQUAD_COLORS[(m.colorIdx ?? idx) % SQUAD_COLORS.length].hex,
    });
  });

  // Always add all 5 Calvanico Animatronic drivers (up to 8 total grid slots or all 5 alongside squad!)
  for (const ai of RACE_AI_DRIVERS) {
    racers.push({
      id: ai.id,
      entityId: ai.entityId,
      name: ai.name,
      isAI: true,
      carConfig: sanitizeCarConfig(ai.carConfig),
      scale: ai.scale,
      skill: ai.skill,
      throwItem: ai.throwItem,
      accent: ai.accent,
    });
  }

  return {
    mode: 'racing',
    trackId,
    laps,
    racers,
  };
}
