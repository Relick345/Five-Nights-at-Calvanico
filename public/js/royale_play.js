// ============================================================================
// CALVANICO ROYALE — destruction, drivable cars and sound detection.
// Installed on CalvanicoRoyaleMode.prototype. The host owns the hit points:
//   action {k:'brk', id, d}            player damaged a wall / tree / car
//   event  {k:'broken', ids}           those pieces are gone on every client
//   action {k:'drive', id} / {k:'exitcar'}   get in / get out
//   event  {k:'carin', id, by, seat} / {k:'carout', ...} / {k:'carboom', ...}
// ============================================================================
import { terrainHeight } from './royale_world.js';
import { CAR_TYPES, carBoxes } from './royale_cars.js';
import { playPropShatter, playRPGExplosion, playTone, playEntityFootstep, playManholeClang, updateRaceEngineAudio, stopRaceEngineAudio, playRoyaleUiBlip } from './audio.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const r2 = (v) => Math.round(v * 100) / 100;
const wrap = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

export const PIECE_LABEL = {
  wall: 'Muro', glass: 'Vetro', roof: 'Tetto', slab: 'Solaio', stairs: 'Scale', furn: 'Arredo', lamp: 'Lampione', fence: 'Staccionata',
  hedge: 'Siepe', build: 'Costruzione', tree: 'Albero', rock: 'Roccia', car: 'Auto', crate: 'Cassa', metal: 'Metallo', stone: 'Pietra',
};
const SOFT = new Set(['fence', 'hedge', 'lamp', 'crate', 'furn', 'glass']); // a car drives straight through these

export const RoyalePlay = {
  _initPlay() {
    this.vehicles = new Map(); // piece id -> vehicle
    this.breakBar = null; // {id, until}
    this._stepAt = new Map();
    this._radarAt = 0;
    this._engineOn = false;
    this._hash = null;
    for (const k of ['_hashAt', '_itAt', '_cullAt', '_shAt', '_chestAt', '_mmAt', '_bmAt', '_poiAt', '_teamAt']) this[k] = 0;
  },

  // =========================================================
  // DESTRUCTION
  // =========================================================
  // Local player hit a piece: show the bar right away, let the host decide
  _hitPiece(piece, dmg, point) {
    if (!piece || piece.dead || dmg <= 0) return;
    const d = Math.round(dmg);
    if (!piece.build) piece.shown = (piece.shown ?? piece.maxHp) - d;
    this.breakBar = { piece, until: performance.now() + 1600 };
    if (point) this.fx.impact(point.x, point.y, point.z, piece.color);
    this._sendAction({ k: 'brk', id: piece.id, d });
  },

  _hostBreakHit(p, a) {
    const d = clamp(+a.d || 0, 0, 400);
    const v = this.vehicles.get(a.id);
    if (v) return this._hostHitVehicle(v, d, p);
    if (typeof a.id === 'string') return this._hostHitBuild(this.builds.map.get(a.id), d, p);
    const piece = this.world.pieces[a.id];
    if (!piece || piece.dead) return;
    // you must be somewhere near it (shots reach far, but not across the map)
    if (Math.abs(piece.x - p.x) > 620 || Math.abs(piece.z - p.z) > 620) return;
    piece.hp -= d;
    if (piece.hp <= 0) this._hostBreak([piece.id], p.id);
  },

  _hostBreak(ids, by = null) {
    const mine = ids.filter((i) => typeof i === 'string');
    if (mine.length) {
      this._hostBreakBuilds(mine);
      ids = ids.filter((i) => typeof i !== 'string');
    }
    const all = new Set(ids.filter((i) => this.world.pieces[i] && !this.world.pieces[i].dead));
    if (!all.size) return;
    // whatever loses its support comes down too (pretend the pieces are already gone while checking)
    const queue = [...all];
    const marked = [];
    for (const i of all) {
      this.world.pieces[i].dead = true;
      marked.push(i);
    }
    while (queue.length) {
      for (const j of this.world.unsupportedBy(queue.shift())) {
        if (all.has(j)) continue;
        all.add(j);
        this.world.pieces[j].dead = true;
        marked.push(j);
        queue.push(j);
      }
    }
    for (const i of marked) this.world.pieces[i].dead = false;
    const booms = [...all].map((i) => this.world.pieces[i]).filter((p) => p.kind === 'car' && (p.car || p.explosive));
    this._emit({ k: 'broken', ids: [...all] });
    for (const p of booms) this._hostCarExplosion(p.x, p.y, p.z, by);
  },

  _hostCarExplosion(x, y, z, by) {
    setTimeout(() => {
      if (!this.active || !this.isSimHost || !this.world) return;
      this._emit({ k: 'boom', x: r2(x), y: r2(y), z: r2(z), s: 6.5, car: 1 });
      const src = this.actors.get(by) || null;
      for (const a of this.actors.values()) {
        if (!a.alive || a.phase === 'bus') continue;
        const d = Math.hypot(a.x - x, a.y + 0.9 - y, a.z - z);
        if (d < 6) this._damage(a, 70 * (1 - (d / 6) * 0.7), src, 'Esplosione auto', false);
      }
      this._hostBlast(x, y, z, 5, 160, by);
    }, 160);
  },

  // explosion against structures, trees and cars
  _hostBlast(x, y, z, rad, dmg, by) {
    const broken = [];
    for (const { piece, dist } of this.world.piecesInSphere(x, y, z, rad)) {
      const d = dmg * (1 - (dist / rad) * 0.55);
      if (piece.build) {
        this._hostHitBuild(piece, d);
        continue;
      }
      piece.hp -= d;
      if (piece.hp <= 0) broken.push(piece.id);
    }
    if (broken.length) this._hostBreak(broken, by);
    const src = this.actors.get(by) || null;
    for (const v of [...this.vehicles.values()]) {
      const d = Math.hypot(v.x - x, v.y + 0.7 - y, v.z - z);
      if (!v.dead && d < rad + 1.5) this._hostHitVehicle(v, dmg * (1 - Math.min(0.6, (d / rad) * 0.6)), src);
    }
  },

  // on every client
  _applyBroken(ids) {
    const cam = this.engine.camera.position;
    const done = [];
    let fxLeft = 16;
    let snd = null;
    let sndD = 90;
    for (const id of ids) {
      const p = this.world.breakPiece(id);
      if (!p) continue;
      done.push(p);
      const d = Math.hypot(p.x - cam.x, p.z - cam.z);
      if (d < sndD) {
        sndD = d;
        snd = p;
      }
      if (d > 150 || fxLeft-- <= 0) continue;
      const floor = this.world.groundAt(p.x, p.z, p.y);
      if (p.tree) {
        const me = this.actors.get(this.localId);
        const L = Math.hypot(p.x - (me?.x ?? 0), p.z - (me?.z ?? 0)) || 1;
        this.fx.fallTree(p.tree, (p.x - (me?.x ?? 0)) / L, (p.z - (me?.z ?? 0)) / L);
        this.fx.debris(p.x, p.y + 2, p.z, 1.6, 0x5d9a3a, 8, floor);
        this.fx.debris(p.x, p.tree.y + 0.6, p.z, 0.5, 0x7a5230, 6, floor);
      } else {
        const s = clamp(p.size * 0.5, 0.3, 2.2);
        this.fx.debris(p.x, p.y, p.z, s, p.kind === 'glass' ? 0xcfeaf7 : p.color, p.kind === 'glass' ? 9 : 13, floor);
        if (p.kind !== 'glass') this.fx.dust(p.x, p.y, p.z, s, p.kind === 'hedge' ? 0x5a7a3a : 0xc2b7a4, 4);
      }
    }
    if (!done.length) return;
    if (snd) playPropShatter(snd.kind === 'glass' ? 'glass' : snd.kind === 'metal' || snd.kind === 'lamp' || snd.kind === 'car' ? 'metal' : 'wood');
    if (this.breakBar && this.breakBar.piece.dead) this.breakBar.until = Math.min(this.breakBar.until, performance.now() + 150);
    this._regroundLoot(done);
  },

  // loot, chests and wrecks fall when their floor disappears
  _regroundLoot(pieces) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of pieces) {
      if (p.kind === 'glass' || p.kind === 'tree') continue;
      const r = p.size * 0.5 + 1;
      x0 = Math.min(x0, p.x - r); x1 = Math.max(x1, p.x + r);
      z0 = Math.min(z0, p.z - r); z1 = Math.max(z1, p.z + r);
    }
    if (x0 === Infinity) return;
    const fix = (it, off = 0) => {
      if (it.x < x0 || it.x > x1 || it.z < z0 || it.z > z1) return;
      const g = this.world.groundAt(it.x, it.z, it.y, 0.1);
      if (g < it.y - 0.05) {
        it.y = g;
        if (it.mesh) it.mesh.position.y = g + off;
      }
    };
    for (const it of this.loot.values()) fix(it, 0.02);
    for (const c of this.chests) fix(c);
    for (const c of this.ammoBoxes) fix(c);
  },

  // =========================================================
  // CARS
  // =========================================================
  _carNear(me) {
    let best = null;
    let bd = 3.2;
    for (const v of this.vehicles.values()) {
      if (v.dead) continue;
      const d = Math.hypot(v.x - me.x, v.z - me.z) - 1.2;
      if (d < bd && Math.abs(v.y - me.y) < 2) {
        if (v.driver) {
          const dr = this.actors.get(v.driver);
          if (!dr || dr.team !== me.team || v.type === 'bike' || v.seats.length >= 3) continue;
        }
        bd = d;
        best = { id: v.id, name: v.driver ? 'Sali con il compagno' : 'Guida' };
      }
    }
    for (const c of this.world.cars) {
      if (Math.abs(c.x - me.x) > 5 || Math.abs(c.z - me.z) > 5 || this.world.pieces[c.id].dead) continue;
      const d = Math.hypot(c.x - me.x, c.z - me.z) - 1.2;
      if (d < bd && Math.abs(c.y - me.y) < 2) {
        bd = d;
        best = { id: c.id, name: c.type === 'bike' ? 'Guida la moto' : 'Guida' };
      }
    }
    return best;
  },

  _hostDrive(p, id) {
    if (!p.alive || p.knocked || p.veh || p.phase !== 'ground') return;
    const v = this.vehicles.get(id);
    if (v) {
      if (v.dead || Math.hypot(v.x - p.x, v.z - p.z) > 7) return;
      if (v.driver) {
        const dr = this.actors.get(v.driver);
        if (!dr || dr.team !== p.team || v.type === 'bike' || v.seats.length >= 3) return;
        this._emit({ k: 'carin', id, by: p.id, seat: v.seats.length + 1 });
      } else this._emit({ k: 'carin', id, by: p.id, seat: 0 });
      return;
    }
    const c = this.world.pieces[id];
    if (!c || c.dead || !c.car || Math.hypot(c.x - p.x, c.z - p.z) > 7) return;
    this._emit({ k: 'carin', id, by: p.id, seat: 0, hp: Math.max(40, c.hp) });
  },

  _hostExitCar(p) {
    if (!p.veh) return;
    const v = this.vehicles.get(p.veh);
    if (!v) {
      p.veh = null;
      return;
    }
    this._emit({ k: 'carout', id: v.id, by: p.id, x: r2(v.x), y: r2(v.y), z: r2(v.z), yw: r2(v.yaw) });
  },

  _hostHitVehicle(v, d, by) {
    if (v.dead) return;
    v.hp -= d;
    if (v.hp > 0) {
      this._emit({ k: 'carhp', id: v.id, hp: Math.round(v.hp) });
      return;
    }
    v.dead = true;
    const riders = [v.driver, ...v.seats].filter(Boolean);
    this._emit({ k: 'carboom', id: v.id, x: r2(v.x), y: r2(v.y), z: r2(v.z) });
    for (const id of riders) {
      const a = this.actors.get(id);
      if (a) this._damage(a, 45, by, 'Esplosione auto', false);
    }
    this._hostCarExplosion(v.x, v.y + 0.6, v.z, by?.id || null);
  },

  _applyCarIn(ev) {
    let v = this.vehicles.get(ev.id);
    if (!v) {
      const c = this.world.pieces[ev.id]?.car;
      if (!c) return;
      this.world.breakPiece(ev.id); // the parked copy becomes a real vehicle
      const mesh = this.world.buildCarMesh(c.type, c.paint);
      mesh.rotation.order = 'YXZ';
      this.world.group.add(mesh);
      v = { id: ev.id, type: c.type, paint: c.paint, T: CAR_TYPES[c.type] || CAR_TYPES.sedan, mesh, x: c.x, y: c.y, z: c.z, yaw: c.yaw, pitch: 0, roll: 0, speed: 0, hp: ev.hp || 400, driver: null, seats: [], boxes: [], dead: false };
      this.vehicles.set(ev.id, v);
    }
    this._clearCarBoxes(v);
    const a = this.actors.get(ev.by);
    if (!a) return;
    a.veh = v.id;
    a.seat = ev.seat;
    if (ev.seat === 0) v.driver = a.id;
    else if (!v.seats.includes(a.id)) v.seats.push(a.id);
    a.crouch = false;
    if (a.id === this.localId) {
      this.input.ads = false;
      this.input.fire = false;
      this.reloadUntil = 0;
      this.useUntil = 0;
      this.camYaw = v.yaw;
      this.camPitch = -0.2;
      this._carLookAt = 0;
      this._banner(ev.seat === 0 ? (this.isMobile() ? 'Joystick per guidare · USA per scendere' : '[WASD] guida · [SPAZIO] freno a mano · [E] scendi') : 'Sei a bordo: puoi sparare dal finestrino', '#fbbf24', 2600);
      playManholeClang();
    }
  },

  _applyCarOut(ev) {
    const v = this.vehicles.get(ev.id);
    const a = this.actors.get(ev.by);
    if (a) {
      const seat = a.seat || 0;
      a.veh = null;
      a.seat = 0;
      if (v) {
        if (a.id === this.localId || a.isAI) {
          // step out on the first free side
          const side = seat % 2 ? 1 : -1;
          for (const [r, f] of [[side * 1.75, 0], [-side * 1.75, 0], [0, 3.1], [0, -3.1]]) {
            const x = v.x + Math.cos(v.yaw) * r - Math.sin(v.yaw) * f;
            const z = v.z - Math.sin(v.yaw) * r - Math.cos(v.yaw) * f;
            const c = this.world.collide(x, z, v.y + 0.1, 0.4, 1.8);
            if (Math.hypot(c.x - x, c.z - z) > 0.5) continue;
            a.x = c.x;
            a.z = c.z;
            break;
          }
          a.y = Math.max(v.y, this.world.groundAt(a.x, a.z, v.y + 0.5));
          a.vx = a.vy = a.vz = 0;
          a.onGround = true;
        }
      }
      if (a.id === this.localId) this._stopEngine();
    }
    if (!v) return;
    v.seats = v.seats.filter((i) => i !== ev.by);
    if (v.driver === ev.by) {
      v.driver = null;
      v.speed = 0;
      if (a?.id !== this.localId) {
        v.x = ev.x;
        v.y = ev.y;
        v.z = ev.z;
        v.yaw = ev.yw;
      }
    }
    if (!v.driver && !v.seats.length && !v.dead) this._setCarBoxes(v);
  },

  _applyCarBoom(ev) {
    const v = this.vehicles.get(ev.id);
    if (!v) return;
    v.dead = true;
    for (const id of [v.driver, ...v.seats]) {
      const a = id && this.actors.get(id);
      if (!a) continue;
      a.veh = null;
      a.seat = 0;
      a.y = Math.max(a.y, v.y) + 0.3;
      a.vy = 5;
      a.onGround = false;
      if (a.id === this.localId) this._stopEngine();
    }
    this._clearCarBoxes(v);
    this.world.group.remove(v.mesh);
    this.fx.debris(v.x, v.y + 0.8, v.z, 1.6, v.paint, 14, v.y);
    this.vehicles.delete(ev.id);
  },

  _setCarBoxes(v) {
    this._clearCarBoxes(v);
    for (const b of carBoxes(v.type, v.x, v.y, v.z, v.yaw)) {
      const q = this.world.addBox(...b, 'vehicle');
      q.vehicle = v.id;
      v.boxes.push(q);
    }
  },
  _clearCarBoxes(v) {
    for (const b of v.boxes) this.world.removeBox(b);
    v.boxes.length = 0;
  },

  _stopEngine() {
    if (!this._engineOn) return;
    this._engineOn = false;
    try { stopRaceEngineAudio(); } catch {}
  },

  // The local player is in a car. Returns true when movement is handled here
  _stepInCar(me, now, dt) {
    const v = this.vehicles.get(me.veh);
    if (!v) {
      me.veh = null;
      return false;
    }
    if (me.seat !== 0) {
      this._seatPos(v, me.seat, me);
      me.moving = false;
      me.onGround = true;
      me.yaw = this.camYaw;
      return false; // passengers may still shoot, heal, reload
    }
    const T = v.T;
    const thr = this.input.fwd;
    const st = this.input.str;
    const hand = !!this.input.brake;
    const water = terrainHeight(v.x, v.z) < -0.7 && v.y < 0.1;
    const surf = this.world.surfaceAt(v.x, v.z, v.y);
    const grip = surf === 'grass' ? 0.78 : surf === 'sand' ? 0.62 : 1;
    const top = T.speed * grip * (water ? 0.12 : 1);
    if (thr > 0.05) v.speed += (v.speed < 0 ? 24 : (v.type === 'bike' ? 14 : 11) * (1 - Math.max(0, v.speed) / top)) * thr * dt;
    else if (thr < -0.05) v.speed += (v.speed > 0 ? -26 : -9 * (1 + v.speed / (top * 0.4))) * -thr * dt;
    else v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), 3.2 * dt);
    if (hand) v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), 20 * dt);
    if (v.speed > top) v.speed += (top - v.speed) * Math.min(1, dt * 2.5);
    const steerMax = (hand ? 2.7 : 1.95) * clamp(Math.abs(v.speed) / 7, 0, 1) * (1 - clamp(Math.abs(v.speed) / 60, 0, 0.55));
    v.steer = (v.steer || 0) + (st - (v.steer || 0)) * Math.min(1, dt * 7);
    v.yaw -= v.steer * steerMax * Math.sign(v.speed || 1) * dt;
    // the body slides a little behind the wheels
    v.slip = (v.slip ?? v.yaw) + wrap(v.yaw - (v.slip ?? v.yaw)) * Math.min(1, dt * (hand ? 2.2 : 9));
    const fx = -Math.sin(v.slip);
    const fz = -Math.cos(v.slip);
    let nx = v.x + fx * v.speed * dt;
    let nz = v.z + fz * v.speed * dt;
    // three circles along the body
    const hx = -Math.sin(v.yaw);
    const hz = -Math.cos(v.yaw);
    const off = T.L / 2 - T.W / 2;
    let push = 0;
    for (const k of [1, -1, 0]) {
      const cx = nx + hx * off * k;
      const cz = nz + hz * off * k;
      const c = this.world.collide(cx, cz, v.y, T.W * 0.5, 1.3, 0.55);
      if (!c.hit) continue;
      const sp = Math.abs(v.speed);
      const p = c.box?.piece;
      if (p && !p.dead && sp > 5 && (SOFT.has(p.kind) || p.maxHp <= 90)) {
        if (!p.ram) {
          p.ram = true;
          this._sendAction({ k: 'brk', id: p.id, d: 400 });
          v.speed *= 0.9;
        }
        continue;
      }
      const dx = c.x - cx;
      const dz = c.z - cz;
      const into = -(dx * fx + dz * fz) * Math.sign(v.speed);
      nx += dx;
      nz += dz;
      if (into > 0.005) push = Math.max(push, into / Math.max(0.001, Math.hypot(dx, dz)));
      if (sp > 9 && push > 0.5 && now - (this._crashAt || 0) > 600) {
        this._crashAt = now;
        if (p) this._sendAction({ k: 'brk', id: p.id, d: Math.round(sp * 9) });
        this._sendAction({ k: 'brk', id: v.id, d: Math.round((sp - 7) * 4) });
        playManholeClang();
        this.fx.impact(cx + hx, v.y + 0.7, cz + hz, 0xffd27a);
        this.recoil = 0.05;
      }
    }
    if (push > 0) v.speed *= Math.max(0, 1 - push * Math.min(1, dt * 22));
    v.x = nx;
    v.z = nz;
    // ride height and tilt from the ground under the axles
    const gF = this.world.groundAt(nx + hx * T.wheel, nz + hz * T.wheel, v.y, 0.7);
    const gB = this.world.groundAt(nx - hx * T.wheel, nz - hz * T.wheel, v.y, 0.7);
    const gL = this.world.groundAt(nx + hz * 0.8, nz - hx * 0.8, v.y, 0.7);
    const gR = this.world.groundAt(nx - hz * 0.8, nz + hx * 0.8, v.y, 0.7);
    const g = Math.max((gF + gB) / 2, water ? -0.9 : -99);
    if (v.y > g + 0.12) {
      v.vy = (v.vy || 0) - 20 * dt;
      v.y = Math.max(g, v.y + v.vy * dt);
    } else {
      v.vy = clamp((g - v.y) / Math.max(dt, 0.01), 0, 6);
      v.y += (g - v.y) * Math.min(1, dt * 16);
    }
    v.pitch += (Math.atan2(gF - gB, T.wheel * 2) - v.pitch) * Math.min(1, dt * 9);
    v.roll += (Math.atan2(gR - gL, 1.6) * 0.8 - v.steer * clamp(v.speed / 60, -0.08, 0.08) - v.roll) * Math.min(1, dt * 7);
    // run over enemies
    const sp = Math.abs(v.speed);
    if (sp > 7) {
      for (const a of this.actors.values()) {
        if (!a.alive || a.team === me.team || a.veh || Math.abs(a.y - v.y) > 1.6) continue;
        const dx = a.x - v.x;
        const dz = a.z - v.z;
        const f = dx * hx + dz * hz;
        const s = dx * hz - dz * hx;
        if (Math.abs(f) < T.L / 2 + 0.5 && Math.abs(s) < T.W / 2 + 0.45 && now - (a.ramAt || 0) > 900) {
          a.ramAt = now;
          this._sendAction({ k: 'hit', t: a.id, d: Math.round(sp * 3.4), hs: 0, w: 'Investimento' });
          this.hitMarkerAt = now;
          v.speed *= 0.86;
        }
      }
    }
    me.x = v.x;
    me.y = v.y;
    me.z = v.z;
    me.yaw = v.yaw;
    me.vx = me.vz = me.vy = 0;
    me.moving = false;
    me.onGround = true;
    me.heldKeyNet = '';
    // camera swings back behind the car when you are not looking around
    if (now - (this._carLookAt || 0) > 900 && sp > 2) this.camYaw += wrap((v.speed >= 0 ? v.yaw : v.yaw) - this.camYaw) * Math.min(1, dt * 2.6);
    try {
      updateRaceEngineAudio(clamp(sp / T.speed, 0, 1), hand && sp > 8, false);
      this._engineOn = true;
    } catch {}
    if (hand && sp > 8 && Math.random() < 0.5) this.fx.smokeAt(v.x - hx * T.wheel, v.y + 0.1, v.z - hz * T.wheel, false);
    return true;
  },

  _seatPos(v, seat, out) {
    const rx = Math.cos(v.yaw);
    const rz = -Math.sin(v.yaw);
    const fx = -Math.sin(v.yaw);
    const fz = -Math.cos(v.yaw);
    const r = v.type === 'bike' ? 0 : seat % 2 ? 0.4 : -0.4;
    const f = v.type === 'bike' ? -0.32 : seat < 2 ? 0.05 : -0.85;
    out.x = v.x + rx * r + fx * f;
    out.z = v.z + rz * r + fz * f;
    out.y = v.y;
  },

  _stepVehicles(now, dt) {
    for (const v of this.vehicles.values()) {
      const d = v.driver && this.actors.get(v.driver);
      if (d && d.id !== this.localId) {
        // follow the driver's replicated position
        const px = v.x;
        const pz = v.z;
        v.x = d.x;
        v.y = d.y;
        v.z = d.z;
        const yawGap = wrap(d.yaw - v.yaw);
        v.steer = clamp(-yawGap * 7,-1,1);
        v.yaw += yawGap * Math.min(1, dt * 12);
        const sp = Math.hypot(v.x - px, v.z - pz) / Math.max(dt, 0.004);
        v.speed += (sp - v.speed) * Math.min(1, dt * 5);
        const hx = -Math.sin(v.yaw) * 1.3;
        const hz = -Math.cos(v.yaw) * 1.3;
        const t = Math.atan2(terrainHeight(v.x + hx, v.z + hz) - terrainHeight(v.x - hx, v.z - hz), 2.6);
        v.pitch += ((Math.abs(terrainHeight(v.x, v.z) - v.y) < 0.8 ? t : 0) - v.pitch) * Math.min(1, dt * 8);
        if (!d.alive && this.isSimHost) this._hostExitCar(d);
      }
      if (this.isSimHost) for (const s of v.seats) {
        const a = this.actors.get(s);
        if (a && !a.alive) this._hostExitCar(a);
      }
      for (const s of v.seats) {
        const a = this.actors.get(s);
        if (a && a.id !== this.localId) this._seatPos(v, a.seat || 1, a);
      }
      v.mesh.position.set(v.x, v.y + 0.04, v.z);
      const steer = v.steer || 0;
      const bank = v.type === 'bike' ? -steer * clamp(v.speed/42,-.42,.42) : 0;
      v.mesh.rotation.set(v.pitch, v.yaw, bank-v.roll);
      for(const wheel of v.mesh.children) {
        if(!wheel.userData.radius) continue;
        wheel.rotation.x -= dt * v.speed / wheel.userData.radius;
        if(wheel.position.z < 0) wheel.rotation.y = -steer * .34;
      }
      if (v.hp < v.T.hp * 0.35 && Math.random() < dt * 14) this.fx.smokeAt(v.x - Math.sin(v.yaw) * 1.6, v.y + 1, v.z - Math.cos(v.yaw) * 1.6);
    }
  },

  // ray vs moving cars (oriented boxes). Returns {dist, v} or null
  _rayVehicles(o, d, maxD, skipId) {
    let best = null;
    let bd = maxD;
    for (const v of this.vehicles.values()) {
      if (v.id === skipId || v.boxes.length || v.dead) continue;
      const ox = o.x - v.x;
      const oz = o.z - v.z;
      const c = Math.cos(v.yaw);
      const s = Math.sin(v.yaw);
      const lx = ox * c - oz * s;
      const lz = ox * s + oz * c;
      const dx = d.x * c - d.z * s;
      const dz = d.x * s + d.z * c;
      const ly = o.y - v.y;
      let lo = 0;
      let hi = bd;
      let ok = true;
      for (const [p, q, h0, h1] of [[lx, dx, -v.T.W / 2, v.T.W / 2], [ly, d.y, 0.25, v.T.H], [lz, dz, -v.T.L / 2, v.T.L / 2]]) {
        if (Math.abs(q) < 1e-9) {
          if (p < h0 || p > h1) ok = false;
          continue;
        }
        const a = (h0 - p) / q;
        const b = (h1 - p) / q;
        lo = Math.max(lo, Math.min(a, b));
        hi = Math.min(hi, Math.max(a, b));
      }
      if (ok && lo <= hi && lo < bd) {
        bd = lo;
        best = { dist: lo, v };
      }
    }
    return best;
  },

  // =========================================================
  // SOUND DETECTOR: footsteps, engines, chests (shots come from _playFx)
  // =========================================================
  _stepSounds(now, me) {
    if (now - this._radarAt < 90) return;
    this._radarAt = now;
    const L = me && me.alive ? me : (this.spectateId && this.actors.get(this.spectateId)) || me;
    if (!L || L.phase === 'bus') return;
    const yaw = this.engine.camera.rotation.y;
    let played = 0;
    for (const a of this.actors.values()) {
      if (a === L || !a.alive || a.phase !== 'ground' || a.team === L.team || a.veh) continue;
      const dx = a.x - L.x;
      const dz = a.z - L.z;
      if (Math.abs(dx) > 42 || Math.abs(dz) > 42 || !a.moving || a.crouch || a.knocked) continue;
      const d = Math.hypot(dx, dz);
      if (d > 38) continue;
      const last = this._stepAt.get(a.id) || 0;
      if (now - last < 370) continue;
      this._stepAt.set(a.id, now + Math.random() * 40);
      this.radar.push('step', a.id, a.x, a.y, a.z, L, now);
      if (played < 2 && d < 30) {
        played++;
        const pan = ((dx / (d || 1)) * Math.cos(yaw) - (dz / (d || 1)) * Math.sin(yaw)) * 0.9;
        playEntityFootstep(this.world.surfaceAt(a.x, a.z, a.y) === 'grass' ? 'linoleum' : 'tile', 0.42 * (1 - d / 32), pan, false);
      }
    }
    for (const v of this.vehicles.values()) {
      if (!v.driver || Math.abs(v.speed) < 3 || v.id === L.veh) continue;
      const dr = this.actors.get(v.driver);
      if (dr && dr.team !== L.team) this.radar.push('car', v.id, v.x, v.y, v.z, L, now);
    }
    if (now - (this._chestAt || 0) > 600) {
      this._chestAt = now;
      let near = 99;
      for (const c of this.chests) {
        if (c.opened || Math.abs(c.x - L.x) > 18 || Math.abs(c.z - L.z) > 18) continue;
        this.radar.push('chest', c.id, c.x, c.y, c.z, L, now);
        near = Math.min(near, Math.hypot(c.x - L.x, c.z - L.z));
      }
      if (near < 14 && now - (this._chestSnd || 0) > 1500) {
        this._chestSnd = now;
        playTone(1318, 0.5, 'sine', 0.018 * (1 - near / 16));
        playTone(1976, 0.6, 'sine', 0.012 * (1 - near / 16));
      }
    }
  },

  toggleVisualSound() {
    this.radar.on = !this.radar.on;
    this.radar.save();
    playRoyaleUiBlip(1);
    this._banner(`Visualizza suoni: ${this.radar.on ? 'ATTIVO' : 'DISATTIVATO'}`, '#fbbf24', 1200);
  },

  _boomSound(x, z) {
    if (this._near(x, z, 220)) playRPGExplosion();
  },
};

