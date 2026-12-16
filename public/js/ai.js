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

export function isTileWalkableForEntity(col, row, doors) {
  if (row < 0 || row >= MAP_ROWS || col < 0 || col >= MAP_COLS) return false;
  const ch = RAW_MAP[row][col];
  if (ch === '#' || ch === 'V') return false;
  if (ch === 'R' && doors && doors.R && !doors.R.unlocked) return false;
  if (ch === 'B' && doors && doors.B && !doors.B.unlocked) return false;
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
    if (!isTileWalkableForEntity(g.col, g.row, doors)) return false;
  }
  return true;
}

export function findNextStepAStar(sc, sr, gc, gr, doors) {
  if (sc === gc && sr === gr) return null;
  if (!isTileWalkableForEntity(gc, gr, doors)) return null;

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
      if (closed.has(nk) || !isTileWalkableForEntity(nc, nr, doors)) continue;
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

export function getRandomWalkableTile(doors) {
  const list = [];
  for (let r = 0; r < MAP_ROWS; r++) {
    for (let c = 0; c < MAP_COLS; c++) {
      if (isTileWalkableForEntity(c, r, doors)) list.push({ col: c, row: r });
    }
  }
  return list[Math.floor(Math.random() * list.length)] || { col: 1, row: 1 };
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

export function hasClearCatchLine(x1, z1, x2, z2, doors) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const dist = Math.hypot(dx, dz);
  const steps = Math.max(2, Math.ceil(dist / 0.18));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const g = worldToGrid(x1 + dx * t, z1 + dz * t);
    if (!isTileWalkableForEntity(g.col, g.row, doors)) return false;
  }
  return true;
}

export function canEntityCatchPlayer(ent, p, doors) {
  if (!p || !p.alive || p.downed) return false;
  if ((p.invulnTimer || 0) > 0) return false;
  if (ent.koTimer > 0 || ent.stunTimer > 0 || ent.trappedTimer > 0) return false;
  if (isInsideVentCoords(p.x, p.z)) return false;
  if (p.hiding && ent.mode !== 'CHASE') return false;
  if (Math.hypot(p.x - ent.x, p.z - ent.z) >= 1.28) return false;
  return hasClearCatchLine(ent.x, ent.z, p.x, p.z, doors);
}

export function createEntityState(entityId) {
  const spec = ENTITIES[entityId] || ENTITIES.gaudieri;
  const pos = tileCenter(spec.spawnTile.col, spec.spawnTile.row);
  return {
    id: spec.id,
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
    eyesOpen: false,
    gazeSlowed: false,
    contactTimers: {},
  };
}

// Snap lure coordinates to the nearest guaranteed walkable tile & override patrol/search/distant chase!
export function applySoundLure(entities, rawX, rawZ, range = 52, duration = 8.5, doors = null) {
  const snapped = findNearestWalkableTile(rawX, rawZ, {
    red: doors && doors.R ? doors.R.unlocked : false,
    blue: doors && doors.B ? doors.B.unlocked : false,
    exit: doors && doors.E ? doors.E.unlocked : false,
  });
  const luredIds = [];
  for (const ent of entities) {
    if (ent.koTimer > 0) continue;
    const spec = ENTITIES[ent.id] || ENTITIES.gaudieri;
    const dist = Math.hypot(ent.x - snapped.x, ent.z - snapped.z);
    if (dist <= range * (spec.hearingMult || 1.0)) {
      ent.lureTarget = {
        x: snapped.x,
        z: snapped.z,
        col: snapped.col,
        row: snapped.row,
        timer: duration,
      };
      ent.investigatePos = { x: snapped.x, z: snapped.z };
      ent.searchTimer = 4.5;
      if (ent.stunTimer <= 0 && ent.trappedTimer <= 0) {
        ent.mode = 'LURED';
      }
      luredIds.push(ent.id);
    }
  }
  return { snapped, luredIds };
}

export function damageEntity(ent, dmg, stunSec = 0.6, knockbackX = 0, knockbackZ = 0, doors = null) {
  if (!ent || ent.koTimer > 0) return { hit: false, ko: false, hp: 0 };
  const spec = ENTITIES[ent.id] || ENTITIES.gaudieri;
  ent.hp = Math.max(0, (ent.hp ?? spec.maxHp ?? 120) - dmg);
  ent.hitFlash = 1.0;

  // Wall-safe knockback
  const kbDist = Math.hypot(knockbackX, knockbackZ);
  if (kbDist > 0.05) {
    const steps = Math.max(1, Math.ceil(kbDist / 0.3));
    for (let i = 1; i <= steps; i++) {
      const nx = ent.x + knockbackX / steps;
      const nz = ent.z + knockbackZ / steps;
      const ng = worldToGrid(nx, nz);
      if (isTileWalkableForEntity(ng.col, ng.row, doors)) {
        ent.x = nx;
        ent.z = nz;
      } else {
        break;
      }
    }
  }

  if (ent.hp <= 0) {
    ent.hp = 0;
    ent.koTimer = spec.koDuration || 14;
    ent.stunTimer = 0;
    ent.trappedTimer = 0;
    ent.lureTarget = null;
    ent.mode = 'KO';
    ent.vx = 0;
    ent.vz = 0;
    ent.contactTimers = {};
    return { hit: true, ko: true, hp: 0 };
  }

  if (stunSec > 0) {
    ent.stunTimer = Math.max(ent.stunTimer || 0, stunSec * (spec.stunMult || 1.0));
    ent.mode = 'STUNNED';
  }
  return { hit: true, ko: false, hp: ent.hp };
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
    if (!ent.contactTimers) ent.contactTimers = {};
    if (ent.hitFlash > 0) ent.hitFlash = Math.max(0, ent.hitFlash - dt * 3.2);

    // 1. Knocked Out state (revives after koDuration with full HP)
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

    // 3. Stunned (Flash Stun / Taser / Shotgun stagger)
    if (ent.stunTimer > 0) {
      ent.stunTimer = Math.max(0, ent.stunTimer - dt);
      ent.mode = 'STUNNED';
      ent.vx = 0;
      ent.vz = 0;
      ent.eyesOpen = false;
      ent.gazeSlowed = false;
      ent.contactTimers = {};
      continue;
    }

    // 4. Check Shock Trap collision
    if (traps) {
      let triggeredTrap = false;
      for (const trap of Object.values(traps)) {
        if (trap.triggered) continue;
        if (Math.hypot(ent.x - trap.x, ent.z - trap.z) < 1.25) {
          trap.triggered = true;
          trap.expireTimer = 6.2;
          ent.trappedTimer = 6.0;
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

    // Tick active lure timer
    if (ent.lureTarget) {
      ent.lureTarget.timer -= dt;
      if (ent.lureTarget.timer <= 0) {
        ent.lureTarget = null;
      }
    }

    if (standing.length === 0) {
      ent.mode = 'PATROL';
      ent.vx = 0;
      ent.vz = 0;
      continue;
    }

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
          hasClearCatchLine(ent.x, ent.z, p.x, p.z, doors)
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

      const effectiveSight = spec.sightRange * (p.flashlight ? 1.0 : 0.62);
      const canSee = d < effectiveSight && los;
      const hearDist = p.noise * spec.hearingMult;
      const canHear = hearDist > 1.2 && d < hearDist;
      const nekoAmbush = ent.id === 'neko' && !p.flashlight && d < 16 && los;

      if (canSee || canHear || nekoAmbush) {
        if (d < bestD) {
          bestD = d;
          chased = p;
        }
      }

      if (ent.id === 'diva' && los && isPlayerLookingAt(p, ent, 0.78)) {
        someoneStaringAtDiva = true;
      }
    }

    // Sound lure priority! Overrides chase unless player is practically touching the entity (< 2.8m)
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
        if (distToLure > 0.45) {
          targetPos = { x: ent.lureTarget.x, z: ent.lureTarget.z };
        } else {
          // Arrived at decoy: look around confused until lure expires
          ent.yaw += 2.6 * dt;
        }
      } else {
        const next = findNextStepAStar(ag.col, ag.row, lg.col, lg.row, doors);
        if (next) targetPos = tileCenter(next.col, next.row);
        else ent.lureTarget = null;
      }
    } else if (chased) {
      ent.mode = 'CHASE';
      ent.investigatePos = { x: chased.x, z: chased.z };
      ent.searchTimer = 4.5;
      speed = spec.chaseSpeed * speedMult;

      if (ent.id === 'neko' && !isPlayerLookingAt(chased, ent, 0.4)) {
        speed *= 1.14;
      }
      if (ent.id === 'diva' && ent.gazeSlowed) {
        speed *= 0.28;
      }

      const pg = worldToGrid(chased.x, chased.z);
      if (ag.col === pg.col && ag.row === pg.row) {
        targetPos = { x: chased.x, z: chased.z };
      } else {
        const next = findNextStepAStar(ag.col, ag.row, pg.col, pg.row, doors);
        if (next) targetPos = tileCenter(next.col, next.row);
      }
    } else if (ent.investigatePos) {
      ent.mode = ent.searchTimer > 0 ? 'SEARCH' : 'INVESTIGATE';
      speed = ((spec.patrolSpeed + spec.chaseSpeed) * 0.55) * speedMult;
      const ig = worldToGrid(ent.investigatePos.x, ent.investigatePos.z);
      if (ag.col === ig.col && ag.row === ig.row) {
        if (ent.searchTimer > 0) {
          ent.searchTimer = Math.max(0, ent.searchTimer - dt);
          ent.yaw += 2.2 * dt;
        } else {
          ent.investigatePos = null;
        }
      } else {
        const next = findNextStepAStar(ag.col, ag.row, ig.col, ig.row, doors);
        if (next) targetPos = tileCenter(next.col, next.row);
        else ent.investigatePos = null;
      }
    } else {
      ent.mode = 'PATROL';
      if (!ent.targetTile || (ag.col === ent.targetTile.col && ag.row === ent.targetTile.row)) {
        ent.targetTile = getRandomWalkableTile(doors);
      }
      const next = findNextStepAStar(ag.col, ag.row, ent.targetTile.col, ent.targetTile.row, doors);
      if (next) targetPos = tileCenter(next.col, next.row);
      else ent.targetTile = getRandomWalkableTile(doors);
    }

    if (targetPos) {
      let vx = targetPos.x - ent.x;
      let vz = targetPos.z - ent.z;
      const dist = Math.hypot(vx, vz);
      if (dist > 0.04) {
        vx /= dist;
        vz /= dist;

        // Anti-stacking separation between active entities
        for (let j = 0; j < entities.length; j++) {
          if (i === j) continue;
          const other = entities[j];
          if (other.koTimer > 0) continue;
          const sx = ent.x - other.x;
          const sz = ent.z - other.z;
          const sd = Math.hypot(sx, sz);
          if (sd > 0.01 && sd < 1.8) {
            const push = (1.8 - sd) * 0.45;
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
        if (isTileWalkableForEntity(ng.col, ng.row, doors)) {
          ent.x = nx;
          ent.z = nz;
        }
        ent.vx = (ent.x - prevX) / dt;
        ent.vz = (ent.z - prevZ) / dt;
        ent.yaw = Math.atan2(vx, vz);
      } else {
        ent.vx = 0;
        ent.vz = 0;
      }
    } else {
      ent.vx = 0;
      ent.vz = 0;
    }

    // Raycast-validated catch/attack check with 0.22s lunge confirmation window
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
