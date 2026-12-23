import {
  CEILING_VENT_SPOTS,
  ENTITIES,
  LOCKERS,
  MAP_COLS,
  MAP_ROWS,
  RAW_MAP,
  TILE_SIZE,
  findNearestWalkableTile,
  tileCenter,
  BUSY_TILES,
  worldToGrid,
} from './config.js';

export function isTileWalkableForEntity(col, row, doors, isGiant = false) {
  if (row < 0 || row >= MAP_ROWS || col < 0 || col >= MAP_COLS) return false;
  const ch = RAW_MAP[row][col];
  if (ch === '#' || ch === 'V') return false;
  // Giant Zio Benni CANNOT fit through narrow alleys ('a')!
  if (isGiant && ch === 'a') return false;
  if (doors) {
    if (ch === 'R' && doors.R && !doors.R.broken && (!doors.R.unlocked || doors.R.open === false)) return false;
    if (ch === 'B' && doors.B && !doors.B.broken && (!doors.B.unlocked || doors.B.open === false)) return false;
    if (ch === 'G' && doors.G && !doors.G.broken && (!doors.G.unlocked || doors.G.open === false)) return false;
    if (ch === 'E' && doors.E && !doors.E.unlocked) return false;
    for (const d of Object.values(doors)) {
      if (!d || d.broken || !d.closable) continue;
      if (d.col === col && d.row === row && (!d.unlocked || d.open === false)) return false;
    }
  }
  return true;
}

export function canEntityStandAt(x, z, doors, isGiant = false) {
  const cg = worldToGrid(x, z);
  if (!isTileWalkableForEntity(cg.col, cg.row, doors, isGiant)) return false;
  const r = isGiant ? 0.62 : 0.32;
  const offsets = [
    [-r, -r],
    [r, -r],
    [-r, r],
    [r, r],
  ];
  for (const [ox, oz] of offsets) {
    const g = worldToGrid(x + ox, z + oz);
    if (!isTileWalkableForEntity(g.col, g.row, doors, isGiant)) return false;
  }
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

function isClosableClosedDoorAt(col, row, doors) {
  if (!doors) return false;
  for (const d of Object.values(doors)) {
    if (!d || d.broken || !d.closable || !d.unlocked || d.open !== false) continue;
    if (d.col === col && d.row === row) return true;
  }
  return false;
}

export function findNextStepAStar(sc, sr, gc, gr, doors, isGiant = false) {
  if (sc === gc && sr === gr) return null;
  if (!isTileWalkableForEntity(gc, gr, doors, isGiant) && !isClosableClosedDoorAt(gc, gr, doors)) return null;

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
      if (closed.has(nk)) continue;
      const walkable = isTileWalkableForEntity(nc, nr, doors, isGiant);
      const breakableDoor = !walkable && isClosableClosedDoorAt(nc, nr, doors);
      if (!walkable && !breakableDoor) continue;
      // Allow routing through closed closable doors with moderate extra cost so animatronics walk up and bash them!
      // (and around tables and shelves, unless the prey is right there)
      const tentativeG = cur.g + (breakableDoor ? 3.2 : 1) + (nk !== goalKey && BUSY_TILES.has(nk) ? 1.6 : 0);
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

function getDoorFlags(doors) {
  const closedTiles = {};
  if (doors) {
    for (const d of Object.values(doors)) {
      if (!d || d.broken) continue;
      if (!d.unlocked || d.open === false) {
        if (typeof d.col === 'number' && typeof d.row === 'number') {
          closedTiles[`${d.col},${d.row}`] = true;
        }
      }
    }
  }
  return {
    red: doors && doors.R ? !!(doors.R.broken || (doors.R.unlocked && doors.R.open !== false)) : false,
    blue: doors && doors.B ? !!(doors.B.broken || (doors.B.unlocked && doors.B.open !== false)) : false,
    green: doors && doors.G ? !!(doors.G.broken || (doors.G.unlocked && doors.G.open !== false)) : false,
    exit: doors && doors.E ? !!doors.E.unlocked : false,
    closedTiles,
  };
}

function pickSmartPatrolTile(doors, isGiant, ag, fuses, keys, standing) {
  const candidates = [];
  if (fuses) {
    for (const f of Object.values(fuses)) {
      if (!f.fixed) candidates.push({ x: f.x, z: f.z });
    }
  }
  if (keys) {
    for (const k of Object.values(keys)) {
      if (!k.collected) candidates.push({ x: k.x, z: k.z });
    }
  }
  if (standing && standing.length > 0) {
    for (const p of standing) {
      if (!p.hiding && !isInsideVentCoords(p.x, p.z)) {
        candidates.push({
          x: p.x + (Math.random() - 0.5) * 6.5,
          z: p.z + (Math.random() - 0.5) * 6.5,
        });
      }
    }
  }
  if (candidates.length > 0 && Math.random() < 0.58) {
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    const snapped = findNearestWalkableTile(pick.x, pick.z, getDoorFlags(doors), isGiant);
    if (snapped && (snapped.col !== ag.col || snapped.row !== ag.row)) {
      return { col: snapped.col, row: snapped.row };
    }
  }
  return getRandomWalkableTile(doors, isGiant, ag);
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
  if ((ent.dropAnimY || 0) > 0.7) return false;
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
  const maxHp = spec.maxHp || 120;
  return {
    id: spec.id,
    name: spec.name,
    isGiant: !!spec.isGiant,
    x: pos.x,
    z: pos.z,
    vx: 0,
    vz: 0,
    yaw: 0,
    hp: maxHp,
    maxHp,
    stunDamageAccum: 0,
    stunThreshold: Math.max(40, Math.round(maxHp * 0.44)),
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
    ambushTimer: 0,
    ambushCooldown: 10 + Math.random() * 6,
    ambushBoostTimer: 0,
    ventDropCooldown: 14 + Math.random() * 10,
    lockerAmbushCooldown: 16 + Math.random() * 12,
    doorBreachCd: 0,
    pendingVentDrop: null,
    dropAnimY: 0,
    alleyWaitTimer: 0,
    contactTimers: {},
  };
}

export function applySoundLure(entities, rawX, rawZ, range = 52, duration = 8.5, doors = null, excludeIds = null, opts = null) {
  const doorFlags = getDoorFlags(doors);
  const snapped = findNearestWalkableTile(rawX, rawZ, doorFlags, false);
  const snappedGiant = findNearestWalkableTile(rawX, rawZ, doorFlags, true);
  let effectiveExclude = excludeIds;
  let effectiveOpts = opts;
  if (!effectiveOpts && effectiveExclude && typeof effectiveExclude === 'object' && !Array.isArray(effectiveExclude) && !(effectiveExclude instanceof Set)) {
    effectiveOpts = effectiveExclude;
    effectiveExclude = null;
  }
  const excluded = effectiveExclude ? new Set(Array.isArray(effectiveExclude) ? effectiveExclude : [effectiveExclude]) : null;
  const forceAll = Boolean(effectiveOpts && effectiveOpts.forceAll);
  const destroyCamIdx = effectiveOpts && typeof effectiveOpts.destroyCamIdx === 'number' ? effectiveOpts.destroyCamIdx : null;
  const luredIds = [];
  for (const ent of entities) {
    if (ent.koTimer > 0) continue;
    if (excluded && excluded.has(ent.id)) continue;
    const spec = ENTITIES[ent.id] || ENTITIES.gaudieri;
    const tgt = spec.isGiant ? snappedGiant : snapped;
    const dist = Math.hypot(ent.x - tgt.x, ent.z - tgt.z);
    if (forceAll || (dist <= range * (spec.hearingMult || 1.0) && dist > 1.15)) {
      ent.lureTarget = {
        x: tgt.x,
        z: tgt.z,
        col: tgt.col,
        row: tgt.row,
        timer: forceAll ? Math.max(16, duration) : duration,
        arrivedTimer: 0,
        destroyCamIdx,
        rawCamX: rawX,
        rawCamZ: rawZ,
      };
      ent.investigatePos = { x: tgt.x, z: tgt.z };
      ent.searchTimer = 1.6;
      ent.ambushTimer = 0;
      if (ent.stunTimer <= 0 && ent.trappedTimer <= 0 && ent.frozenTimer <= 0) {
        ent.mode = 'LURED';
      }
      luredIds.push(ent.id);
    }
  }
  return { snapped, luredIds };
}

export function damageEntity(ent, dmg, stunSec = 0.6, knockbackX = 0, knockbackZ = 0, doors = null, opts = null) {
  if (!ent || ent.koTimer > 0) return { hit: false, ko: false, hp: 0, damageStunned: false };
  const spec = ENTITIES[ent.id] || ENTITIES.gaudieri;
  const isGiant = !!(ent.isGiant || spec.isGiant);
  const freeze = !!(opts && opts.freeze);
  const actualDmg = Math.max(0, Number(dmg) || 0);

  if (actualDmg > 0) {
    ent.hp = Math.max(0, (ent.hp ?? spec.maxHp ?? 120) - actualDmg);
    ent.stunDamageAccum = (ent.stunDamageAccum || 0) + actualDmg;
    ent.hitFlash = 1.0;
  } else {
    // Thrown object pushback (0 damage): brief physical recoil flash without touching HP or damage-stun meter
    ent.hitFlash = Math.max(ent.hitFlash || 0, 0.32);
  }
  // Clear lure & ambush on direct hit so struck animatronics react cleanly
  ent.lureTarget = null;
  ent.ambushTimer = 0;

  // Wall-safe & alley-safe weight-proportional knockback: immediate jolt (48%) + smooth visible slide (52% over 0.28s)
  const kbScale = isGiant ? 0.66 : 1.0;
  const kbx = knockbackX * kbScale;
  const kbz = knockbackZ * kbScale;
  const kbDist = Math.hypot(kbx, kbz);
  if (kbDist > 0.05) {
    const immFrac = 0.48;
    const immX = kbx * immFrac;
    const immZ = kbz * immFrac;
    const steps = Math.max(1, Math.ceil(Math.hypot(immX, immZ) / 0.22));
    for (let i = 1; i <= steps; i++) {
      const nx = ent.x + immX / steps;
      const nz = ent.z + immZ / steps;
      if (canEntityStandAt(nx, nz, doors, isGiant)) {
        ent.x = nx;
        ent.z = nz;
      } else if (canEntityStandAt(nx, ent.z, doors, isGiant)) {
        ent.x = nx;
      } else if (canEntityStandAt(ent.x, nz, doors, isGiant)) {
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
    ent.stunDamageAccum = 0;
    ent.koTimer = spec.koDuration || 14;
    ent.stunTimer = 0;
    ent.frozenTimer = 0;
    ent.trappedTimer = 0;
    ent.knockbackTimer = 0;
    ent.lureTarget = null;
    ent.pendingVentDrop = null;
    ent.dropAnimY = 0;
    ent.mode = 'KO';
    ent.vx = 0;
    ent.vz = 0;
    ent.contactTimers = {};
    return { hit: true, ko: true, hp: 0, damageStunned: false };
  }

  let damageStunned = false;
  if (stunSec > 0) {
    const dur = stunSec * (spec.stunMult || 1.0);
    ent.stunTimer = Math.max(ent.stunTimer || 0, dur);
    if (freeze) {
      ent.frozenTimer = Math.max(ent.frozenTimer || 0, dur);
    }
    ent.mode = 'STUNNED';
  } else if (actualDmg > 0) {
    const threshold = ent.stunThreshold || Math.max(40, Math.round((ent.maxHp || spec.maxHp || 120) * 0.44));
    if (ent.stunDamageAccum >= threshold) {
      ent.stunDamageAccum = 0;
      const dur = 2.4 * (spec.stunMult || 1.0);
      ent.stunTimer = Math.max(ent.stunTimer || 0, dur);
      ent.mode = 'STUNNED';
      damageStunned = true;
    }
  }
  return { hit: true, ko: false, hp: ent.hp, frozen: freeze && stunSec > 0, damageStunned };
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
  fuses = null,
  keys = null,
  ceilingVents = null,
  speedMult = 1,
  dt = 0.05,
  onCatchPlayer,
  onLockerCheck,
  onLungeStart,
  onTrapTrigger,
  onVentDrop = null,
  onAmbushBurst = null,
  onDoorBreach = null,
  onDoorBang = null,
  onLockerAmbush = null,
  onCameraSmash = null,
}) {
  const standing = Object.values(players).filter((p) => p.alive && !p.downed);
  const chasedCounts = new Map();
  if (entities && typeof entities._globalVentCd === 'number') {
    entities._globalVentCd = Math.max(0, entities._globalVentCd - dt);
  }
  if (entities && typeof entities._globalLockerCd === 'number') {
    entities._globalLockerCd = Math.max(0, entities._globalLockerCd - dt);
  }
  const activeVents = Array.isArray(ceilingVents) ? ceilingVents : null;

  for (let i = 0; i < entities.length; i++) {
    const ent = entities[i];
    const spec = ENTITIES[ent.id] || ENTITIES.gaudieri;
    const isGiant = !!(ent.isGiant || spec.isGiant);
    ent.isGiant = isGiant;
    if (!ent.contactTimers) ent.contactTimers = {};
    if (ent.hitFlash > 0) ent.hitFlash = Math.max(0, ent.hitFlash - dt * 3.2);
    if (ent.frozenTimer > 0) ent.frozenTimer = Math.max(0, ent.frozenTimer - dt);
    if (ent.dropAnimY > 0) ent.dropAnimY = Math.max(0, ent.dropAnimY - dt * 13.5);
    if (ent.ambushCooldown > 0) ent.ambushCooldown = Math.max(0, ent.ambushCooldown - dt);
    if (ent.ambushBoostTimer > 0) ent.ambushBoostTimer = Math.max(0, ent.ambushBoostTimer - dt);
    if (ent.ventDropCooldown > 0) ent.ventDropCooldown = Math.max(0, ent.ventDropCooldown - dt);
    if (ent.lockerAmbushCooldown > 0) ent.lockerAmbushCooldown = Math.max(0, ent.lockerAmbushCooldown - dt);
    if (ent.doorBreachCd > 0) ent.doorBreachCd = Math.max(0, ent.doorBreachCd - dt);

    // Smooth wall-safe & alley-safe knockback slide (so thrown chairs / monitors visibly push animatronics back without clipping!)
    if (ent.knockbackTimer > 0) {
      const kDt = Math.min(dt, ent.knockbackTimer);
      ent.knockbackTimer = Math.max(0, ent.knockbackTimer - dt);
      const decay = 0.55 + 0.45 * (ent.knockbackTimer / 0.28);
      const nx = ent.x + (ent.knockbackVx || 0) * kDt * decay;
      const nz = ent.z + (ent.knockbackVz || 0) * kDt * decay;
      if (canEntityStandAt(nx, nz, doors, isGiant)) {
        ent.x = nx;
        ent.z = nz;
      } else if (canEntityStandAt(nx, ent.z, doors, isGiant)) {
        ent.x = nx;
      } else if (canEntityStandAt(ent.x, nz, doors, isGiant)) {
        ent.z = nz;
      } else {
        ent.knockbackTimer = 0;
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
        ent.stunDamageAccum = 0;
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

    // 3. Stunned / Frozen (Extinguisher cryo-block, Damage Stun, Taser, Flashbang, EMP)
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
          ent.pendingVentDrop = null;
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

    // 4.5 Ceiling Vent Drop-Down Ambush (telegraph rattle -> sudden drop + scream + sprint chase!)
    if (!isGiant && activeVents && activeVents.length > 0) {
      if (ent.pendingVentDrop) {
        ent.pendingVentDrop.timer -= dt;
        ent.vx = 0;
        ent.vz = 0;
        ent.mode = 'VENT_AMBUSH';
        if (ent.pendingVentDrop.timer <= 0) {
          const { vent, targetCode } = ent.pendingVentDrop;
          const tgt = standing.find((pl) => pl.code === targetCode) || standing[0] || null;
          ent.x = vent.x;
          ent.z = vent.z;
          ent.dropAnimY = 3.45;
          ent.mode = 'CHASE';
          ent.targetTile = null;
          ent.lureTarget = null;
          ent.ambushBoostTimer = 3.2;
          ent.ventDropCooldown = 28 + Math.random() * 14;
          ent.investigatePos = tgt ? { x: tgt.x, z: tgt.z } : { x: vent.x, z: vent.z };
          ent.searchTimer = 2.8;
          if (tgt) ent.yaw = Math.atan2(tgt.x - vent.x, tgt.z - vent.z);
          ent.pendingVentDrop = null;
          if (onVentDrop) {
            onVentDrop({ phase: 'drop', vent, entity: ent, targetPlayer: tgt });
          }
        }
        continue;
      } else if (
        ent.mode === 'PATROL' &&
        (ent.ventDropCooldown || 0) <= 0 &&
        (entities._globalVentCd || 0) <= 0 &&
        standing.length > 0
      ) {
        let farFromEveryone = true;
        for (const p of standing) {
          if (Math.hypot(p.x - ent.x, p.z - ent.z) < 13.5) {
            farFromEveryone = false;
            break;
          }
        }
        if (farFromEveryone) {
          let chosenVent = null;
          let chosenPlayer = null;
          for (const p of standing) {
            if (p.hiding || isInsideVentCoords(p.x, p.z)) continue;
            for (const v of activeVents) {
              const dv = Math.hypot(p.x - v.x, p.z - v.z);
              if (dv >= 2.5 && dv <= 7.8) {
                const vg = worldToGrid(v.x, v.z);
                if (isTileWalkableForEntity(vg.col, vg.row, doors, false)) {
                  chosenVent = v;
                  chosenPlayer = p;
                  break;
                }
              }
            }
            if (chosenVent) break;
          }
          if (chosenVent && chosenPlayer && Math.random() < 0.08) {
            ent.pendingVentDrop = {
              vent: chosenVent,
              timer: 1.15,
              targetCode: chosenPlayer.code,
            };
            entities._globalVentCd = 25;
            if (onVentDrop) {
              onVentDrop({ phase: 'rattle', vent: chosenVent, entity: ent, targetPlayer: chosenPlayer });
            }
            continue;
          }
        }
      }
    }

    // 4.6 Locker Burst-Out Ambush (animatronic suddenly kicks open a nearby locker and charges!)
    if (
      !isGiant &&
      LOCKERS &&
      LOCKERS.length > 0 &&
      ent.mode === 'PATROL' &&
      !ent.lureTarget &&
      (ent.lockerAmbushCooldown || 0) <= 0 &&
      (entities._globalLockerCd || 0) <= 0 &&
      standing.length > 0
    ) {
      let farFromEveryone = true;
      for (const p of standing) {
        if (Math.hypot(p.x - ent.x, p.z - ent.z) < 12.5) {
          farFromEveryone = false;
          break;
        }
      }
      if (farFromEveryone && Math.random() < 0.045) {
        let pickLk = null;
        let pickIdx = -1;
        let pickPlayer = null;
        for (const p of standing) {
          if (p.hiding || isInsideVentCoords(p.x, p.z)) continue;
          for (let li = 0; li < LOCKERS.length; li++) {
            const lk = LOCKERS[li];
            const dl = Math.hypot(p.x - lk.x, p.z - lk.z);
            if (dl >= 2.6 && dl <= 6.8) {
              const occupied = standing.some((sp) => sp.hiding && Math.hypot(sp.x - lk.x, sp.z - lk.z) < 1.5);
              if (occupied) continue;
              const fx = lk.x + Math.sin(lk.ry) * 1.15;
              const fz = lk.z + Math.cos(lk.ry) * 1.15;
              if (canEntityStandAt(fx, fz, doors, false)) {
                pickLk = lk;
                pickIdx = li;
                pickPlayer = p;
                break;
              }
            }
          }
          if (pickLk) break;
        }
        if (pickLk && pickPlayer) {
          const fx = pickLk.x + Math.sin(pickLk.ry) * 1.15;
          const fz = pickLk.z + Math.cos(pickLk.ry) * 1.15;
          ent.x = fx;
          ent.z = fz;
          ent.yaw = Math.atan2(pickPlayer.x - fx, pickPlayer.z - fz);
          ent.mode = 'CHASE';
          ent.ambushBoostTimer = 2.8;
          ent.lockerAmbushCooldown = 32 + Math.random() * 14;
          entities._globalLockerCd = 28;
          ent.investigatePos = { x: pickPlayer.x, z: pickPlayer.z };
          ent.searchTimer = 2.5;
          if (onLockerAmbush) {
            onLockerAmbush({ entity: ent, locker: pickLk, lockerIdx: pickIdx, targetPlayer: pickPlayer });
          }
          continue;
        }
      }
    }

    // 4.7 Breakable Door Breach! Timed 3..7s random breach with live HP bar; 2 breaches = permanently destroyed!
    if (doors) {
      let activeDoor = null;
      let activeDist = Infinity;
      const reach = isGiant ? 4.4 : 3.9;
      for (const d of Object.values(doors)) {
        if (!d || !d.closable || !d.unlocked || d.broken || d.open !== false) {
          if (d && d.breachingBy === ent.id) {
            d.breachingBy = null;
            d.breachingByName = null;
          }
          continue;
        }
        const dd = Math.hypot(ent.x - d.x, ent.z - d.z);
        if (dd < reach && dd < activeDist) {
          activeDist = dd;
          activeDoor = d;
        } else if (d.breachingBy === ent.id) {
          d.breachingBy = null;
          d.breachingByName = null;
        }
      }

      if (activeDoor && (ent.doorBreachCd || 0) <= 0) {
        const d = activeDoor;
        if (!d.breachDuration || d.breachDuration < 2.9 || d.breachDuration > 7.1 || (typeof d.breachHp === 'number' && d.breachHp >= 0.999)) {
          d.breachDuration = 3 + Math.random() * 4;
          if (typeof d.breachHp !== 'number' || d.breachHp <= 0 || d.breachHp > 1) {
            d.breachHp = 1;
          }
        }
        d.breachingBy = ent.id;
        d.breachingByName = ent.name;
        ent.yaw = Math.atan2(d.x - ent.x, d.z - ent.z);
        ent.mode = 'CHASE';
        ent.eyesOpen = true;

        d.breachHp = Math.max(0, (typeof d.breachHp === 'number' ? d.breachHp : 1) - dt / d.breachDuration);

        ent.doorBangCd = (ent.doorBangCd || 0) - dt;
        if (ent.doorBangCd <= 0) {
          ent.doorBangCd = 0.62 + Math.random() * 0.25;
          if (onDoorBang) {
            onDoorBang({ entity: ent, door: d, breachHp: d.breachHp });
          }
        }

        if (d.breachHp <= 0) {
          const maxB = d.maxBreaches || 2;
          d.open = true;
          d.breachCount = (d.breachCount || 0) + 1;
          d.breachHp = 1;
          d.breachDuration = 0;
          d.breachingBy = null;
          d.breachingByName = null;
          if (d.breachCount >= maxB) {
            d.broken = true;
          }
          ent.doorBreachCd = 1.4;
          if (onDoorBreach) {
            onDoorBreach({ entity: ent, door: d, breachCount: d.breachCount, broken: d.broken, maxBreaches: maxB });
          }
        }
        continue;
      }
    }

    if (ent.lureTarget) {
      ent.lureTarget.timer -= dt;
      if (ent.lureTarget.timer <= 0) ent.lureTarget = null;
    }

    // Never freeze when all players are downed! Keep actively patrolling and prowling the halls.
    let chased = null;
    let bestD = Infinity;
    let someoneStaringAtDiva = false;
    let nearestHiddenCornerPlayer = null;
    let nearestHiddenCornerDist = Infinity;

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

      if (!los && d >= 5.5 && d <= 11.2 && d < nearestHiddenCornerDist) {
        nearestHiddenCornerDist = d;
        nearestHiddenCornerPlayer = p;
      }

      const effectiveSight = spec.sightRange * (p.flashlight ? 1.42 : 0.56);
      const canSee = d < effectiveSight && los;
      const flashlightBeamSpotted = p.flashlight && d < 11.2 && (los || d < 7.4);
      const hearDist = p.noise * spec.hearingMult;
      const canHear = hearDist > 1.2 && d < hearDist;
      const nekoAmbush = ent.id === 'neko' && !p.flashlight && d < 15.5 && los;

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

    // If waiting in corner AMBUSH and player appears in sight -> BURST SPRINT!
    if (chased && (ent.ambushTimer || 0) > 0) {
      ent.ambushTimer = 0;
      ent.ambushBoostTimer = 2.4;
      ent.ambushCooldown = 18;
      if (onAmbushBurst) onAmbushBurst(ent, chased);
    }

    ent.gazeSlowed = ent.id === 'diva' && someoneStaringAtDiva;
    ent.eyesOpen = ent.id === 'diva' && (Boolean(chased && !luredPriority) || someoneStaringAtDiva);

    const ag = worldToGrid(ent.x, ent.z);
    let targetPos = null;
    let speed = spec.patrolSpeed * speedMult;

    if (!isTileWalkableForEntity(ag.col, ag.row, doors, isGiant)) {
      const safeTile = findNearestWalkableTile(ent.x, ent.z, getDoorFlags(doors), isGiant);
      if (safeTile) {
        ent.x += (safeTile.x - ent.x) * Math.min(1, dt * 8);
        ent.z += (safeTile.z - ent.z) * Math.min(1, dt * 8);
      }
    }

    if (luredPriority) {
      ent.mode = 'LURED';
      ent.alleyWaitTimer = 0;
      const isDestroyRush = typeof ent.lureTarget.destroyCamIdx === 'number';
      speed = (isDestroyRush ? spec.chaseSpeed * 1.18 : spec.chaseSpeed * 0.94) * speedMult;
      const lg = worldToGrid(ent.lureTarget.x, ent.lureTarget.z);
      const distToLure = Math.hypot(ent.lureTarget.x - ent.x, ent.lureTarget.z - ent.z);
      const distToCam =
        isDestroyRush && typeof ent.lureTarget.rawCamX === 'number'
          ? Math.hypot(ent.lureTarget.rawCamX - ent.x, ent.lureTarget.rawCamZ - ent.z)
          : distToLure;

      if (isDestroyRush && (distToCam < 3.4 || (ag.col === lg.col && ag.row === lg.row && distToLure < 1.35))) {
        const smashedIdx = ent.lureTarget.destroyCamIdx;
        for (const other of entities) {
          if (other.lureTarget && other.lureTarget.destroyCamIdx === smashedIdx) {
            other.lureTarget.destroyCamIdx = null;
          }
        }
        ent.yaw = Math.atan2((ent.lureTarget.rawCamX ?? ent.lureTarget.x) - ent.x, (ent.lureTarget.rawCamZ ?? ent.lureTarget.z) - ent.z);
        ent.lureTarget.arrivedTimer = 0.01;
        if (onCameraSmash) {
          onCameraSmash({ entity: ent, camIdx: smashedIdx });
        }
      } else if (ag.col === lg.col && ag.row === lg.row) {
        if (distToLure > 0.55) {
          targetPos = { x: ent.lureTarget.x, z: ent.lureTarget.z };
        } else {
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
            ent.targetTile = pickSmartPatrolTile(doors, isGiant, ag, fuses, keys, standing);
          }
        }
      } else {
        const next = findNextStepAStar(ag.col, ag.row, lg.col, lg.row, doors, isGiant);
        if (next) targetPos = tileCenter(next.col, next.row);
        else ent.lureTarget = null;
      }
    } else if (chased) {
      ent.mode = 'CHASE';
      // Predictive last-seen point: anticipate player fleeing direction around corners
      const predFx = -Math.sin(chased.yaw || 0);
      const predFz = -Math.cos(chased.yaw || 0);
      const predX = chased.x + predFx * 2.2;
      const predZ = chased.z + predFz * 2.2;
      const predTile = findNearestWalkableTile(predX, predZ, getDoorFlags(doors), isGiant);
      ent.investigatePos = predTile ? { x: predTile.x, z: predTile.z } : { x: chased.x, z: chased.z };
      ent.searchTimer = 2.1;
      speed = spec.chaseSpeed * speedMult;
      if ((ent.ambushBoostTimer || 0) > 0) speed *= 1.22;

      if (ent.id === 'neko' && !isPlayerLookingAt(chased, ent, 0.4)) {
        speed *= 1.14;
      }
      if (ent.id === 'diva' && ent.gazeSlowed) {
        speed *= 0.28;
      }

      // Coordinated Flanking: if another animatronic is already pursuing this player and we're >5.5m away,
      // route to a pincer/intercept tile ahead of the player's escape vector instead of conga-lining!
      const tgtKey = chased.code || 'local';
      const pursuerRank = chasedCounts.get(tgtKey) || 0;
      chasedCounts.set(tgtKey, pursuerRank + 1);

      let goalX = chased.x;
      let goalZ = chased.z;
      if (pursuerRank >= 1 && bestD > 5.5 && !isGiant) {
        const flankSide = pursuerRank % 2 === 1 ? 1 : -1;
        const flankLead = 4.6;
        const flankLat = 3.8 * flankSide;
        const fx = chased.x + predFx * flankLead - predFz * flankLat;
        const fz = chased.z + predFz * flankLead + predFx * flankLat;
        const flankTile = findNearestWalkableTile(fx, fz, getDoorFlags(doors), false);
        if (flankTile && Math.hypot(flankTile.x - ent.x, flankTile.z - ent.z) > 2.2) {
          goalX = flankTile.x;
          goalZ = flankTile.z;
        }
      }

      const pg = worldToGrid(goalX, goalZ);
      // Giant Zio Benni vs Narrow Alley: path to edge briefly, roar, then FLANK instead of freezing forever!
      if (isGiant && !isTileWalkableForEntity(pg.col, pg.row, doors, true)) {
        const near = findNearestWalkableTile(chased.x, chased.z, getDoorFlags(doors), true);
        if (ag.col === near.col && ag.row === near.row) {
          ent.alleyWaitTimer = (ent.alleyWaitTimer || 0) + dt;
          ent.yaw = Math.atan2(chased.x - ent.x, chased.z - ent.z);
          if (ent.alleyWaitTimer >= 1.55) {
            ent.alleyWaitTimer = 0;
            ent.investigatePos = null;
            ent.mode = 'PATROL';
            ent.targetTile = getRandomWalkableTile(doors, true, ag);
            const nextFlank = findNextStepAStar(ag.col, ag.row, ent.targetTile.col, ent.targetTile.row, doors, true);
            if (nextFlank) targetPos = tileCenter(nextFlank.col, nextFlank.row);
          }
        } else {
          ent.alleyWaitTimer = 0;
          const next = findNextStepAStar(ag.col, ag.row, near.col, near.row, doors, true);
          if (next) targetPos = tileCenter(next.col, next.row);
          else {
            ent.targetTile = getRandomWalkableTile(doors, true, ag);
          }
        }
      } else {
        ent.alleyWaitTimer = 0;
        if (ag.col === pg.col && ag.row === pg.row) {
          targetPos = { x: chased.x, z: chased.z };
        } else {
          const next = findNextStepAStar(ag.col, ag.row, pg.col, pg.row, doors, isGiant);
          if (next) targetPos = tileCenter(next.col, next.row);
          else {
            const nearSafe = findNearestWalkableTile(chased.x, chased.z, getDoorFlags(doors), isGiant);
            const nextSafe = findNextStepAStar(ag.col, ag.row, nearSafe.col, nearSafe.row, doors, isGiant);
            if (nextSafe) targetPos = tileCenter(nextSafe.col, nextSafe.row);
          }
        }
      }
    } else if (!isGiant && (ent.ambushTimer || 0) > 0) {
      // Corner Ambush crouch-wait: listen quietly for approaching footsteps, ready to pounce!
      ent.mode = 'AMBUSH';
      ent.ambushTimer = Math.max(0, ent.ambushTimer - dt);
      if (nearestHiddenCornerPlayer) {
        ent.yaw = Math.atan2(nearestHiddenCornerPlayer.x - ent.x, nearestHiddenCornerPlayer.z - ent.z);
      }
      if (ent.ambushTimer <= 0) {
        ent.mode = 'PATROL';
        ent.targetTile = pickSmartPatrolTile(doors, isGiant, ag, fuses, keys, standing);
      }
    } else if (ent.investigatePos) {
      ent.mode = ent.searchTimer > 0 ? 'SEARCH' : 'INVESTIGATE';
      ent.alleyWaitTimer = 0;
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
            ent.targetTile = pickSmartPatrolTile(doors, isGiant, ag, fuses, keys, standing);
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
      ent.alleyWaitTimer = 0;
      // Opportunity to set up a corner ambush when a player approaches around a wall!
      if (!isGiant && nearestHiddenCornerPlayer && (ent.ambushCooldown || 0) <= 0 && Math.random() < 0.045) {
        ent.ambushTimer = 2.1;
        ent.ambushCooldown = 16;
        ent.mode = 'AMBUSH';
        ent.vx = 0;
        ent.vz = 0;
        ent.yaw = Math.atan2(nearestHiddenCornerPlayer.x - ent.x, nearestHiddenCornerPlayer.z - ent.z);
        continue;
      }
      speed = (spec.patrolSpeed * 1.12) * speedMult;
      if (!ent.targetTile || (ag.col === ent.targetTile.col && ag.row === ent.targetTile.row)) {
        ent.targetTile = pickSmartPatrolTile(doors, isGiant, ag, fuses, keys, standing);
      }
      const next = findNextStepAStar(ag.col, ag.row, ent.targetTile.col, ent.targetTile.row, doors, isGiant);
      if (next) targetPos = tileCenter(next.col, next.row);
      else ent.targetTile = pickSmartPatrolTile(doors, isGiant, ag, fuses, keys, standing);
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

        // Smooth wall-corner sliding (with extra safety radius for Giant Zio Benni)
        const canStep = isGiant
          ? canEntityStandAt(nx, nz, doors, true) || isTileWalkableForEntity(ng.col, ng.row, doors, true)
          : isTileWalkableForEntity(ng.col, ng.row, doors, false);
        if (canStep) {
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
            const tc = tileCenter(ag.col, ag.row);
            ent.x += (tc.x - ent.x) * Math.min(1, dt * 5.2);
            ent.z += (tc.z - ent.z) * Math.min(1, dt * 5.2);
          }
        }

        const moved = Math.hypot(ent.x - prevX, ent.z - prevZ);
        ent.vx = (ent.x - prevX) / Math.max(0.001, dt);
        ent.vz = (ent.z - prevZ) / Math.max(0.001, dt);
        ent.yaw = Math.atan2(vx, vz);

        // Anti-stuck watchdog: if barely moving for >0.75s while trying to walk, re-center & re-plan
        const progDist = Math.hypot(ent.x - (ent.lastProgressX ?? ent.x), ent.z - (ent.lastProgressZ ?? ent.z));
        if (moved < step * 0.18 || progDist < 0.08) {
          ent.stuckTimer = (ent.stuckTimer || 0) + dt;
          if (ent.stuckTimer > 0.75) {
            const safe = findNearestWalkableTile(ent.x, ent.z, getDoorFlags(doors), isGiant);
            ent.x += (safe.x - ent.x) * 0.72;
            ent.z += (safe.z - ent.z) * 0.72;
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
      // Extra watchdog when no targetPos was computed during PATROL/CHASE (fixes Giant standing idle after weird knockbacks)
      if (ent.mode === 'PATROL' || (ent.mode === 'CHASE' && ent.alleyWaitTimer === 0)) {
        ent.stuckTimer = (ent.stuckTimer || 0) + dt;
        if (ent.stuckTimer > 0.85) {
          const safe = findNearestWalkableTile(ent.x, ent.z, getDoorFlags(doors), isGiant);
          ent.x += (safe.x - ent.x) * 0.65;
          ent.z += (safe.z - ent.z) * 0.65;
          ent.targetTile = getRandomWalkableTile(doors, isGiant, ag);
          ent.investigatePos = null;
          ent.stuckTimer = 0;
        }
      }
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

export { CEILING_VENT_SPOTS };

