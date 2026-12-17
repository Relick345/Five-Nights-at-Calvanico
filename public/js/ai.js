import {
  ENTITIES,
  MAP_COLS,
  MAP_ROWS,
  RAW_MAP,
  TILE_SIZE,
  findNearestWalkableTile,
  tileCenter,
  worldToGrid,
} from './config.js';

export function isTileWalkableForEntity(col, row, doors, isGiant = false) {
  if (row < 0 || row >= MAP_ROWS || col < 0 || col >= MAP_COLS) return false;
  const ch = RAW_MAP[row][col];
  if (ch === '#' || ch === 'V') return false;
  // Giant Zio Benni CANNOT fit through narrow alleys ('a')!
  if (isGiant && ch === 'a') return false;
  if (ch === 'R' && doors && doors.R && !doors.R.unlocked) return false;
  if (ch === 'B' && doors && doors.B && !doors.B.unlocked) return false;
  if (ch === 'G' && doors && doors.G && !doors.G.unlocked) return false;
  if (ch === 'E' && doors && doors.E && !doors.E.unlocked) return false;
  return true;
}

export function hasLineOfSight(x1, z1, x2, z2, doors) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const dist = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(dist / 0.55));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const g = worldToGrid(x1 + dx * t, z1 + dz * t);
    // Sight passes through narrow alleys ('a') even for Giant Zio Benni
    if (!isTileWalkableForEntity(g.col, g.row, doors, false)) return false;
  }
  return true;
}

export function findNextStepAStar(sc, sr, gc, gr, doors, isGiant = false) {
  if (sc === gc && sr === gr) return null;
  if (!isTileWalkableForEntity(gc, gr, doors, isGiant)) return null;

  const startKey = `${sc},${sr}`;
  const goalKey = `${gc},${gr}`;
  const open = [{ col: sc, row: sr, g: 0, f: Math.abs(gc - sc) + Math.abs(gr - sr) }];
  const gScore = new Map([[startKey, 0]]);
  const cameFrom = new Map();
  const closed = new Set();
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (open.length > 0) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const cur = open.splice(bestIdx, 1)[0];
    const curKey = `${cur.col},${cur.row}`;
    if (curKey === goalKey) {
      let stepKey = curKey;
      let prevKey = cameFrom.get(stepKey);
      while (prevKey && prevKey !== startKey) {
        stepKey = prevKey;
        prevKey = cameFrom.get(stepKey);
      }
      const [colStr, rowStr] = stepKey.split(',');
      return { col: parseInt(colStr, 10), row: parseInt(rowStr, 10) };
    }

    closed.add(curKey);
    for (const [dc, dr] of dirs) {
      const nc = cur.col + dc;
      const nr = cur.row + dr;
      const nk = `${nc},${nr}`;
      if (closed.has(nk) || !isTileWalkableForEntity(nc, nr, doors, isGiant)) continue;
      const tentativeG = cur.g + 1;
      if (tentativeG < (gScore.get(nk) ?? Infinity)) {
        cameFrom.set(nk, curKey);
        gScore.set(nk, tentativeG);
        const h = Math.abs(gc - nc) + Math.abs(gr - nr);
        const existing = open.find((o) => o.col === nc && o.row === nr);
        if (existing) {
          existing.g = tentativeG;
          existing.f = tentativeG + h;
        } else {
          open.push({ col: nc, row: nr, g: tentativeG, f: tentativeG + h });
        }
      }
    }
  }
  return null;
}

export function getRandomWalkableTile(doors, isGiant = false, preferFarFrom = null) {
  const list = [];
  for (let r = 0; r < MAP_ROWS; r++) {
    for (let c = 0; c < MAP_COLS; c++) {
      if (isTileWalkableForEntity(c, r, doors, isGiant)) list.push({ col: c, row: r });
    }
  }
  if (list.length === 0) return { col: 1, row: 1 };
  if (preferFarFrom) {
    const far = list.filter((t) => Math.abs(t.col - preferFarFrom.col) + Math.abs(t.row - preferFarFrom.row) >= 4);
    if (far.length > 0) return far[Math.floor(Math.random() * far.length)];
  }
  return list[Math.floor(Math.random() * list.length)];
}

export function isPlayerLookingAt(player, entity, threshold = 0.72) {
  const dx = entity.x - player.x;
  const dz = entity.z - player.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.05 || dist > 22) return false;
  const fx = -Math.sin(player.yaw);
  const fz = -Math.cos(player.yaw);
  const dot = (dx / dist) * fx + (dz / dist) * fz;
  return dot > threshold;
}

export function isInsideVentCoords(x, z) {
  const r = 0.36;
  const check = (px, pz) => {
    const col = Math.floor(px / TILE_SIZE);
    const row = Math.floor(pz / TILE_SIZE);
    if (row < 0 || row >= MAP_ROWS || col < 0 || col >= MAP_COLS) return false;
    return RAW_MAP[row][col] === 'V';
  };
  return check(x - r, z - r) || check(x + r, z - r) || check(x - r, z + r) || check(x + r, z + r);
}

export function isInsideNarrowAlleyCoords(x, z) {
  const col = Math.floor(x / TILE_SIZE);
  const row = Math.floor(z / TILE_SIZE);
  if (row < 0 || row >= MAP_ROWS || col < 0 || col >= MAP_COLS) return false;
  return RAW_MAP[row][col] === 'a';
}

export function hasClearCatchLine(x1, z1, x2, z2, doors, isGiant = false) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const dist = Math.hypot(dx, dz);
  const steps = Math.max(2, Math.ceil(dist / 0.18));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const g = worldToGrid(x1 + dx * t, z1 + dz * t);
    if (!isTileWalkableForEntity(g.col, g.row, doors, isGiant)) return false;
  }
  return true;
}

export function canEntityCatchPlayer(ent, p, doors) {
  if (!p || !p.alive || p.downed) return false;
  if ((p.invulnTimer || 0) > 0) return false;
  if (ent.koTimer > 0 || ent.stunTimer > 0 || ent.trappedTimer > 0) return false;
  if (isInsideVentCoords(p.x, p.z)) return false;
  const spec = ENTITIES[ent.id] || ENTITIES.gaudieri;
  const isGiant = !!spec.isGiant;
  if (isGiant && isInsideNarrowAlleyCoords(p.x, p.z)) return false;
  if (p.hiding && ent.mode !== 'CHASE') return false;
  const reach = isGiant ? 1.52 : 1.28;
  if (Math.hypot(p.x - ent.x, p.z - ent.z) >= reach) return false;
  return hasClearCatchLine(ent.x, ent.z, p.x, p.z, doors, isGiant);
}

export function createEntityState(entityId) {
  const spec = ENTITIES[entityId] || ENTITIES.gaudieri;
  const pos = tileCenter(spec.spawnTile.col, spec.spawnTile.row);
  return {
    id: spec.id,
    name: spec.name,
    x: pos.x,
    z: pos.z,
    vx: 0,
    vz: 0,
    yaw: 0,
    hp: spec.maxHp || 120,
    maxHp: spec.maxHp || 120,
    mode: 'PATROL',
    targetTile: null,
    investigatePos: null,
    lureTarget: null,
    searchTimer: 0,
    stunTimer: 0,
    koTimer: 0,
    trappedTimer: 0,
    hitFlash: 0,
    frozenTimer: 0,
    knockbackVx: 0,
    knockbackVz: 0,
    knockbackTimer: 0,
    lookBaseYaw: 0,
    lookPhase: 0,
    eyesOpen: false,
    gazeSlowed: false,
    stuckTimer: 0,
    lastProgressX: pos.x,
    lastProgressZ: pos.z,
    patrolHoldTimer: 0,
    contactTimers: {},
  };
}

export function applySoundLure(entities, rawX, rawZ, range = 52, duration = 8.5, doors = null, excludeIds = null) {
  const doorFlags = {
    red: doors && doors.R ? doors.R.unlocked : false,
    blue: doors && doors.B ? doors.B.unlocked : false,
    green: doors && doors.G ? doors.G.unlocked : false,
    exit: doors && doors.E ? doors.E.unlocked : false,
  };
  const snapped = findNearestWalkableTile(rawX, rawZ, doorFlags, false);
  const snappedGiant = findNearestWalkableTile(rawX, rawZ, doorFlags, true);
  const excluded = excludeIds ? new Set(Array.isArray(excludeIds) ? excludeIds : [excludeIds]) : null;
  const luredIds = [];
  for (const ent of entities) {
    if (ent.koTimer > 0) continue;
    if (excluded && excluded.has(ent.id)) continue;
    const spec = ENTITIES[ent.id] || ENTITIES.gaudieri;
    const tgt = spec.isGiant ? snappedGiant : snapped;
    const dist = Math.hypot(ent.x - tgt.x, ent.z - tgt.z);
    // Do NOT lure an entity already standing right on the noise tile (prevents pointless spinning/clustering)
    if (dist <= range * (spec.hearingMult || 1.0) && dist > 1.15) {
      ent.lureTarget = {
        x: tgt.x,
        z: tgt.z,
        col: tgt.col,
        row: tgt.row,
        timer: duration,
        arrivedTimer: 0,
      };
      ent.investigatePos = { x: tgt.x, z: tgt.z };
      ent.searchTimer = 1.6;
      if (ent.stunTimer <= 0 && ent.trappedTimer <= 0 && ent.frozenTimer <= 0) {
        ent.mode = 'LURED';
      }
      luredIds.push(ent.id);
    }
  }
  return { snapped, luredIds };
}

export function damageEntity(ent, dmg, stunSec = 0.6, knockbackX = 0, knockbackZ = 0, doors = null, opts = null) {
  if (!ent || ent.koTimer > 0) return { hit: false, ko: false, hp: 0 };
  const spec = ENTITIES[ent.id] || ENTITIES.gaudieri;
  const isGiant = !!spec.isGiant;
  const freeze = !!(opts && opts.freeze);
  ent.hp = Math.max(0, (ent.hp ?? spec.maxHp ?? 120) - dmg);
  ent.hitFlash = 1.0;
  // Clear lure on direct hit so struck animatronics never spin on the impact tile!
  ent.lureTarget = null;

  // Wall-safe weight-proportional knockback: immediate jolt (45%) + smooth visible slide (55% over 0.28s)
  const kbScale = isGiant ? 0.62 : 1.0;
  const kbx = knockbackX * kbScale;
  const kbz = knockbackZ * kbScale;
  const kbDist = Math.hypot(kbx, kbz);
  if (kbDist > 0.05) {
    const immFrac = 0.48;
    const immX = kbx * immFrac;
    const immZ = kbz * immFrac;
    const steps = Math.max(1, Math.ceil(Math.hypot(immX, immZ) / 0.25));
    for (let i = 1; i <= steps; i++) {
      const nx = ent.x + immX / steps;
      const nz = ent.z + immZ / steps;
      const ng = worldToGrid(nx, nz);
      if (isTileWalkableForEntity(ng.col, ng.row, doors, isGiant)) {
        ent.x = nx;
        ent.z = nz;
      } else {
        break;
      }
    }
    const slideDur = 0.28;
    const remFrac = 1 - immFrac;
    ent.knockbackVx = (kbx * remFrac) / slideDur;
    ent.knockbackVz = (kbz * remFrac) / slideDur;
    ent.knockbackTimer = slideDur;
  }

  if (ent.hp <= 0) {
    ent.hp = 0;
    ent.koTimer = spec.koDuration || 14;
    ent.stunTimer = 0;
    ent.frozenTimer = 0;
    ent.trappedTimer = 0;
    ent.knockbackTimer = 0;
    ent.lureTarget = null;
    ent.mode = 'KO';
    ent.vx = 0;
    ent.vz = 0;
    ent.contactTimers = {};
    return { hit: true, ko: true, hp: 0 };
  }

  if (stunSec > 0) {
    const dur = stunSec * (spec.stunMult || 1.0);
    ent.stunTimer = Math.max(ent.stunTimer || 0, dur);
    if (freeze) {
      ent.frozenTimer = Math.max(ent.frozenTimer || 0, dur);
    }
    ent.mode = 'STUNNED';
  }
  return { hit: true, ko: false, hp: ent.hp, frozen: freeze && stunSec > 0 };
}

export function applyFlashbangArea(entities, fx, fz, radius = 9.5, dmg = 45, stunSec = 5.5, knockback = 5.2, doors = null) {
  const hits = [];
  for (const ent of entities) {
    if (!ent || ent.koTimer > 0) continue;
    const dx = ent.x - fx;
    const dz = ent.z - fz;
    const dist = Math.hypot(dx, dz);
    if (dist > radius) continue;
    if (!hasLineOfSight(fx, fz, ent.x, ent.z, doors)) continue;
    const falloff = Math.max(0.55, 1.1 - dist / (radius * 1.25));
    const dSafe = Math.max(0.25, dist);
    const res = damageEntity(
      ent,
      Math.round(dmg * falloff),
      stunSec * falloff,
      (dx / dSafe) * knockback * falloff,
      (dz / dSafe) * knockback * falloff,
      doors
    );
    if (res.hit) hits.push({ ent, ...res });
  }
  return hits;
}

export function applyExplosionArea(
  entities,
  fx,
  fz,
  radius = 7.5,
  dmg = 180,
  stunSec = 4.5,
  knockback = 10.0,
  doors = null,
  ignoreWalls = false,
  opts = null
) {
  const hits = [];
  for (const ent of entities) {
    if (!ent || ent.koTimer > 0) continue;
    const dx = ent.x - fx;
    const dz = ent.z - fz;
    const dist = Math.hypot(dx, dz);
    if (dist > radius) continue;
    if (!ignoreWalls && !hasLineOfSight(fx, fz, ent.x, ent.z, doors)) continue;
    const falloff = Math.max(0.42, 1.12 - dist / (radius * 1.15));
    const dSafe = Math.max(0.25, dist);
    const res = damageEntity(
      ent,
      Math.round(dmg * falloff),
      stunSec * falloff,
      (dx / dSafe) * knockback * falloff,
      (dz / dSafe) * knockback * falloff,
      doors,
      opts
    );
    if (res.hit) hits.push({ ent, ...res });
  }
  return hits;
}

export function stepEntitiesAI({
  entities,
  players,
  doors,
  traps = null,
  speedMult = 1,
  dt = 0.05,
  onCatchPlayer,
  onLockerCheck,
  onLungeStart,
  onTrapTrigger,
}) {
  const standing = Object.values(players).filter((p) => p.alive && !p.downed);

  for (let i = 0; i < entities.length; i++) {
    const ent = entities[i];
    const spec = ENTITIES[ent.id] || ENTITIES.gaudieri;
    const isGiant = !!spec.isGiant;
    if (!ent.contactTimers) ent.contactTimers = {};
    if (ent.hitFlash > 0) ent.hitFlash = Math.max(0, ent.hitFlash - dt * 3.2);
    if (ent.frozenTimer > 0) ent.frozenTimer = Math.max(0, ent.frozenTimer - dt);

    // Smooth wall-safe knockback slide (so thrown CRT monitors / chairs / shotguns visibly push animatronics back!)
    if (ent.knockbackTimer > 0) {
      const kDt = Math.min(dt, ent.knockbackTimer);
      ent.knockbackTimer = Math.max(0, ent.knockbackTimer - dt);
      const decay = 0.55 + 0.45 * (ent.knockbackTimer / 0.28);
      const nx = ent.x + (ent.knockbackVx || 0) * kDt * decay;
      const nz = ent.z + (ent.knockbackVz || 0) * kDt * decay;
      const ng = worldToGrid(nx, nz);
      if (isTileWalkableForEntity(ng.col, ng.row, doors, isGiant)) {
        ent.x = nx;
        ent.z = nz;
      } else {
        const ngx = worldToGrid(nx, ent.z);
        const ngz = worldToGrid(ent.x, nz);
        if (isTileWalkableForEntity(ngx.col, ngx.row, doors, isGiant)) ent.x = nx;
        else if (isTileWalkableForEntity(ngz.col, ngz.row, doors, isGiant)) ent.z = nz;
        else ent.knockbackTimer = 0;
      }
    }

    // 1. Knocked Out state
    if (ent.koTimer > 0) {
      ent.koTimer = Math.max(0, ent.koTimer - dt);
      ent.mode = 'KO';
      ent.vx = 0;
      ent.vz = 0;
      ent.eyesOpen = false;
      ent.gazeSlowed = false;
      ent.contactTimers = {};
      if (ent.koTimer <= 0) {
        ent.hp = ent.maxHp || spec.maxHp || 120;
        ent.mode = 'PATROL';
      }
      continue;
    }

    // 2. Caught in Shock Trap
    if (ent.trappedTimer > 0) {
      ent.trappedTimer = Math.max(0, ent.trappedTimer - dt);
      ent.mode = 'TRAPPED';
      ent.vx = 0;
      ent.vz = 0;
      ent.eyesOpen = false;
      ent.contactTimers = {};
      continue;
    }

    // 3. Stunned / Frozen (Extinguisher cryo-block, Taser, Flashbang, EMP)
    if (ent.stunTimer > 0) {
      ent.stunTimer = Math.max(0, ent.stunTimer - dt);
      ent.mode = ent.frozenTimer > 0 ? 'FROZEN' : 'STUNNED';
      ent.vx = 0;
      ent.vz = 0;
      ent.eyesOpen = false;
      ent.gazeSlowed = false;
      ent.contactTimers = {};
      continue;
    }

    // 4. Shock Trap collision
    if (traps) {
      let triggeredTrap = false;
      for (const trap of Object.values(traps)) {
        if (trap.triggered) continue;
        if (Math.hypot(ent.x - trap.x, ent.z - trap.z) < (isGiant ? 1.55 : 1.25)) {
          trap.triggered = true;
          trap.expireTimer = 3.2;
          ent.trappedTimer = 2.8;
          ent.mode = 'TRAPPED';
          ent.lureTarget = null;
          ent.vx = 0;
          ent.vz = 0;
          ent.hp = Math.max(10, (ent.hp ?? spec.maxHp ?? 120) - 45);
          ent.hitFlash = 1.0;
          if (onTrapTrigger) onTrapTrigger(trap, ent);
          triggeredTrap = true;
          break;
        }
      }
      if (triggeredTrap) continue;
    }

    if (ent.lureTarget) {
      ent.lureTarget.timer -= dt;
      if (ent.lureTarget.timer <= 0) ent.lureTarget = null;
    }

    // Never freeze when all players are downed! Keep actively patrolling and prowling the halls.
    let chased = null;
    let bestD = Infinity;
    let someoneStaringAtDiva = false;

    for (const p of standing) {
      const d = Math.hypot(p.x - ent.x, p.z - ent.z);
      const los = hasLineOfSight(ent.x, ent.z, p.x, p.z, doors);

      if (p.hiding) {
        if (
          ent.id === 'votozero' &&
          d < 3.6 &&
          !p.holdingBreath &&
          (p.invulnTimer || 0) <= 0 &&
          hasClearCatchLine(ent.x, ent.z, p.x, p.z, doors, false)
        ) {
          if (onLockerCheck) onLockerCheck(p, ent);
        } else if (ent.mode === 'CHASE' && d < 4.5 && los) {
          if (d < bestD) {
            bestD = d;
            chased = p;
          }
        }
        continue;
      }

      if (isInsideVentCoords(p.x, p.z)) continue;

      const effectiveSight = spec.sightRange * (p.flashlight ? 1.38 : 0.54);
      const canSee = d < effectiveSight && los;
      const flashlightBeamSpotted = p.flashlight && d < 10.5 && (los || d < 7.2);
      const hearDist = p.noise * spec.hearingMult;
      const canHear = hearDist > 1.2 && d < hearDist;
      const nekoAmbush = ent.id === 'neko' && !p.flashlight && d < 15 && los;

      if (canSee || flashlightBeamSpotted || canHear || nekoAmbush) {
        if (d < bestD) {
          bestD = d;
          chased = p;
        }
      }

      if (ent.id === 'diva' && los && isPlayerLookingAt(p, ent, 0.78)) {
        someoneStaringAtDiva = true;
      }
    }

    const luredPriority = Boolean(ent.lureTarget && (!chased || bestD > 2.8));

    ent.gazeSlowed = ent.id === 'diva' && someoneStaringAtDiva;
    ent.eyesOpen = ent.id === 'diva' && (Boolean(chased && !luredPriority) || someoneStaringAtDiva);

    const ag = worldToGrid(ent.x, ent.z);
    let targetPos = null;
    let speed = spec.patrolSpeed * speedMult;

    if (luredPriority) {
      ent.mode = 'LURED';
      speed = (spec.chaseSpeed * 0.94) * speedMult;
      const lg = worldToGrid(ent.lureTarget.x, ent.lureTarget.z);
      if (ag.col === lg.col && ag.row === lg.row) {
        const distToLure = Math.hypot(ent.lureTarget.x - ent.x, ent.lureTarget.z - ent.z);
        if (distToLure > 0.55) {
          targetPos = { x: ent.lureTarget.x, z: ent.lureTarget.z };
        } else {
          // Natural brief look-around (NEVER spin endlessly in circles!)
          if (!ent.lureTarget.arrivedTimer) {
            ent.lookBaseYaw = ent.yaw || 0;
            ent.lookPhase = 0;
          }
          ent.lureTarget.arrivedTimer = (ent.lureTarget.arrivedTimer || 0) + dt;
          ent.lookPhase = (ent.lookPhase || 0) + dt * 2.4;
          ent.yaw = (ent.lookBaseYaw || 0) + Math.sin(ent.lookPhase) * 0.55;
          if (ent.lureTarget.arrivedTimer >= 1.25) {
            ent.lureTarget = null;
            ent.investigatePos = null;
            ent.targetTile = getRandomWalkableTile(doors, isGiant, ag);
          }
        }
      } else {
        const next = findNextStepAStar(ag.col, ag.row, lg.col, lg.row, doors, isGiant);
        if (next) targetPos = tileCenter(next.col, next.row);
        else ent.lureTarget = null;
      }
    } else if (chased) {
      ent.mode = 'CHASE';
      ent.investigatePos = { x: chased.x, z: chased.z };
      ent.searchTimer = 1.6;
      speed = spec.chaseSpeed * speedMult;

      if (ent.id === 'neko' && !isPlayerLookingAt(chased, ent, 0.4)) {
        speed *= 1.14;
      }
      if (ent.id === 'diva' && ent.gazeSlowed) {
        speed *= 0.28;
      }

      const pg = worldToGrid(chased.x, chased.z);
      // If Giant Zio Benni sees a player hiding inside a narrow alley, path to nearest giant-walkable tile!
      if (isGiant && !isTileWalkableForEntity(pg.col, pg.row, doors, true)) {
        const near = findNearestWalkableTile(chased.x, chased.z, {
          red: doors && doors.R ? doors.R.unlocked : false,
          blue: doors && doors.B ? doors.B.unlocked : false,
          green: doors && doors.G ? doors.G.unlocked : false,
          exit: doors && doors.E ? doors.E.unlocked : false,
        }, true);
        if (ag.col === near.col && ag.row === near.row) {
          // Giant stares angrily at the narrow alley entrance unable to squeeze in!
          ent.yaw = Math.atan2(chased.x - ent.x, chased.z - ent.z);
        } else {
          const next = findNextStepAStar(ag.col, ag.row, near.col, near.row, doors, true);
          if (next) targetPos = tileCenter(next.col, next.row);
        }
      } else if (ag.col === pg.col && ag.row === pg.row) {
        targetPos = { x: chased.x, z: chased.z };
      } else {
        const next = findNextStepAStar(ag.col, ag.row, pg.col, pg.row, doors, isGiant);
        if (next) targetPos = tileCenter(next.col, next.row);
      }
    } else if (ent.investigatePos) {
      ent.mode = ent.searchTimer > 0 ? 'SEARCH' : 'INVESTIGATE';
      speed = ((spec.patrolSpeed + spec.chaseSpeed) * 0.62) * speedMult;
      const ig = worldToGrid(ent.investigatePos.x, ent.investigatePos.z);
      if (isGiant && !isTileWalkableForEntity(ig.col, ig.row, doors, true)) {
        ent.investigatePos = null;
      } else if (ag.col === ig.col && ag.row === ig.row) {
        if (ent.searchTimer > 0) {
          if (ent.searchTimer > 1.5) {
            ent.lookBaseYaw = ent.yaw || 0;
            ent.lookPhase = 0;
          }
          ent.searchTimer = Math.max(0, ent.searchTimer - dt);
          ent.lookPhase = (ent.lookPhase || 0) + dt * 2.2;
          ent.yaw = (ent.lookBaseYaw || 0) + Math.sin(ent.lookPhase) * 0.52;
          if (ent.searchTimer <= 0.25) {
            ent.investigatePos = null;
            ent.targetTile = getRandomWalkableTile(doors, isGiant, ag);
          }
        } else {
          ent.investigatePos = null;
        }
      } else {
        const next = findNextStepAStar(ag.col, ag.row, ig.col, ig.row, doors, isGiant);
        if (next) targetPos = tileCenter(next.col, next.row);
        else ent.investigatePos = null;
      }
    } else {
      ent.mode = 'PATROL';
      speed = (spec.patrolSpeed * 1.12) * speedMult;
      if (!ent.targetTile || (ag.col === ent.targetTile.col && ag.row === ent.targetTile.row)) {
        ent.targetTile = getRandomWalkableTile(doors, isGiant, ag);
      }
      const next = findNextStepAStar(ag.col, ag.row, ent.targetTile.col, ent.targetTile.row, doors, isGiant);
      if (next) targetPos = tileCenter(next.col, next.row);
      else ent.targetTile = getRandomWalkableTile(doors, isGiant, ag);
    }

    if (targetPos) {
      let vx = targetPos.x - ent.x;
      let vz = targetPos.z - ent.z;
      const dist = Math.hypot(vx, vz);
      if (dist > 0.04) {
        vx /= dist;
        vz /= dist;

        for (let j = 0; j < entities.length; j++) {
          if (i === j) continue;
          const other = entities[j];
          if (other.koTimer > 0) continue;
          const sx = ent.x - other.x;
          const sz = ent.z - other.z;
          const sd = Math.hypot(sx, sz);
          if (sd > 0.01 && sd < 1.85) {
            const push = (1.85 - sd) * 0.42;
            vx += (sx / sd) * push;
            vz += (sz / sd) * push;
          }
        }
        const vlen = Math.hypot(vx, vz) || 1;
        vx /= vlen;
        vz /= vlen;

        const prevX = ent.x;
        const prevZ = ent.z;
        const step = Math.min(dist, speed * dt);
        const nx = ent.x + vx * step;
        const nz = ent.z + vz * step;
        const ng = worldToGrid(nx, nz);

        // Smooth wall-corner sliding so animatronics never snag on doorways or corners
        if (isTileWalkableForEntity(ng.col, ng.row, doors, isGiant)) {
          ent.x = nx;
          ent.z = nz;
        } else {
          const ngx = worldToGrid(nx, ent.z);
          const ngz = worldToGrid(ent.x, nz);
          if (isTileWalkableForEntity(ngx.col, ngx.row, doors, isGiant)) {
            ent.x = nx;
          } else if (isTileWalkableForEntity(ngz.col, ngz.row, doors, isGiant)) {
            ent.z = nz;
          } else {
            // Gently pull toward current walkable tile center to unstick
            const tc = tileCenter(ag.col, ag.row);
            ent.x += (tc.x - ent.x) * Math.min(1, dt * 4.5);
            ent.z += (tc.z - ent.z) * Math.min(1, dt * 4.5);
          }
        }

        const moved = Math.hypot(ent.x - prevX, ent.z - prevZ);
        ent.vx = (ent.x - prevX) / Math.max(0.001, dt);
        ent.vz = (ent.z - prevZ) / Math.max(0.001, dt);
        ent.yaw = Math.atan2(vx, vz);

        // Anti-stuck watchdog: if barely moving for >0.85s while trying to walk, re-center & re-plan
        const progDist = Math.hypot(ent.x - (ent.lastProgressX ?? ent.x), ent.z - (ent.lastProgressZ ?? ent.z));
        if (moved < step * 0.18 || progDist < 0.08) {
          ent.stuckTimer = (ent.stuckTimer || 0) + dt;
          if (ent.stuckTimer > 0.85) {
            const tc = tileCenter(ag.col, ag.row);
            ent.x += (tc.x - ent.x) * 0.6;
            ent.z += (tc.z - ent.z) * 0.6;
            ent.targetTile = getRandomWalkableTile(doors, isGiant, ag);
            if (!chased) ent.investigatePos = null;
            ent.stuckTimer = 0;
            ent.lastProgressX = ent.x;
            ent.lastProgressZ = ent.z;
          }
        } else {
          ent.stuckTimer = 0;
          ent.lastProgressX = ent.x;
          ent.lastProgressZ = ent.z;
        }
      } else {
        ent.vx = 0;
        ent.vz = 0;
      }
    } else {
      ent.vx = 0;
      ent.vz = 0;
    }

    for (const p of standing) {
      if (canEntityCatchPlayer(ent, p, doors)) {
        const prevTimer = ent.contactTimers[p.code] || 0;
        if (prevTimer === 0 && onLungeStart) onLungeStart(p, ent);
        const nextTimer = prevTimer + dt;
        ent.contactTimers[p.code] = nextTimer;
        if (nextTimer >= 0.22) {
          ent.contactTimers[p.code] = 0;
          if (onCatchPlayer) onCatchPlayer(p, ent);
          break;
        }
      } else {
        ent.contactTimers[p.code] = 0;
      }
    }
  }
}
