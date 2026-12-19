import {
  ENTITIES,
  FURNITURE_SPOTS,
  THROWABLE_PROP_TYPES,
  TILE_SIZE,
  WEAPONS,
  worldToGrid,
} from './config.js';
import {
  applyExplosionArea,
  applyFlashbangArea,
  applySoundLure,
  damageEntity,
  hasLineOfSight,
} from './ai.js';

export function checkSegmentHitsEntity(ox, oz, dx, dz, maxRange, ent, radius = 0.92) {
  const vx = ent.x - ox;
  const vz = ent.z - oz;
  const proj = vx * dx + vz * dz;
  if (proj < 0 || proj > maxRange) return null;
  const px = ox + dx * proj;
  const pz = oz + dz * proj;
  const perp = Math.hypot(ent.x - px, ent.z - pz);
  const isGiant = !!(ent.isGiant || ENTITIES[ent.id]?.isGiant);
  const hitRad = isGiant ? radius * 1.48 : radius;
  if (perp <= hitRad) return proj;
  return null;
}

export function checkSegmentHitsPlayer(ox, oz, dx, dz, maxRange, p, radius = 0.62) {
  const vx = p.x - ox;
  const vz = p.z - oz;
  const proj = vx * dx + vz * dz;
  if (proj < 0.35 || proj > maxRange) return null;
  const px = ox + dx * proj;
  const pz = oz + dz * proj;
  const perp = Math.hypot(p.x - px, p.z - pz);
  if (perp <= radius) return proj;
  return null;
}

export function raycastWallPoint(ox, oz, dx, dz, maxRange, isSolidAt) {
  const steps = Math.max(8, Math.ceil(maxRange / 0.25));
  for (let i = 1; i <= steps; i++) {
    const dist = (i / steps) * maxRange;
    const x = ox + dx * dist;
    const z = oz + dz * dist;
    if (isSolidAt(x, z, false)) {
      return { x: ox + dx * Math.max(0.2, dist - 0.2), z: oz + dz * Math.max(0.2, dist - 0.2), dist };
    }
  }
  return { x: ox + dx * maxRange, z: oz + dz * maxRange, dist: maxRange };
}

export function applyFriendlyFireDamage({
  attacker,
  victim,
  rawDamage,
  weaponName,
  now,
  roomSettings,
  gameState,
  emitEvent,
  broadcastBlood,
  sendFriendlyFireHit,
  onTeamChanged,
}) {
  if (!roomSettings.friendlyFire) return false;
  if (!victim || !victim.alive || victim.downed || victim.hiding || victim.code === attacker.code) {
    return false;
  }
  const dmg = Math.max(8, Math.min(72, Math.round(rawDamage)));
  victim.hp = Math.max(0, (victim.hp ?? 100) - dmg);
  broadcastBlood(victim.x, 1.2, victim.z, false, 1.0);

  if (victim.hp <= 0) {
    victim.downed = true;
    victim.bleedout = 28;
    victim.caughtBy = null;
    emitEvent(`⚠️ FUOCO AMICO! ${attacker.name} ha abbattuto ${victim.name} con ${weaponName}!`, '#f97316');
  } else {
    emitEvent(`⚠️ Fuoco amico: ${attacker.name} ha colpito ${victim.name} (-${dmg} HP)!`, '#fb923c');
  }

  sendFriendlyFireHit(victim.code, {
    attackerName: attacker.name,
    weaponName,
    damage: dmg,
    hp: victim.hp,
    downed: victim.downed,
  });

  if (onTeamChanged) onTeamChanged();
  return true;
}

export function hostProcessWeaponAction({
  p,
  weaponId,
  ox,
  oz,
  dx,
  dz,
  now,
  roomSettings,
  gameState,
  isSolidAt,
  emitEvent,
  broadcastWeaponFx,
  broadcastBlood,
  broadcastFlashbangFx,
  broadcastRocketFx,
  broadcastEmpFx,
  broadcastConsumableFx,
  sendFriendlyFireHit,
  onSyncWorld,
  onTeamChanged,
  chargeFrac = 0,
}) {
  const def = WEAPONS[weaponId];
  if (!def || !p || !p.alive || p.downed || p.hiding) return { hitCount: 0, koName: null };
  const chargeT = def.chargeable ? Math.max(0, Math.min(1, chargeFrac)) : 0;
  const chargeDmgMult = chargeT > 0 ? 1 + chargeT * ((def.chargeDamageMult || 1) - 1) : 1;
  const chargeKbMult = chargeT > 0 ? 1 + chargeT * ((def.chargeKnockbackMult || 1) - 1) : 1;
  const isHeavyCharge = chargeT >= 0.92;

  // Noise alert only for distant patrolling entities (never overrides entities already close/struck)
  if (def.noiseRange && def.noiseRange > 14 && !def.isDecoy) {
    const closeIds = gameState.entities
      .filter((e) => Math.hypot(e.x - ox, e.z - oz) < 10)
      .map((e) => e.id);
    applySoundLure(gameState.entities, ox, oz, def.noiseRange, 5.0, gameState.doors, closeIds);
  }

  // --- CONSUMABLE ITEMS ---
  if (def.isItem) {
    if (weaponId === 'energy_drink') {
      p.speedBoostUntil = Math.max(now, p.speedBoostUntil || 0) + 10000;
      p.stamina = 100;
      broadcastConsumableFx(p.code, weaponId, p.x, p.z);
      emitEvent(`🥫 ${p.name} ha bevuto Energy Drink Turbo (+50% velocità 10s)!`, '#38bdf8');
      return { hitCount: 0, koName: null };
    }
    if (weaponId === 'adrenaline') {
      p.selfRevives = Math.min(3, (p.selfRevives ?? 0) + 1);
      p.hp = Math.min(100, (p.hp ?? 100) + 40);
      broadcastConsumableFx(p.code, weaponId, p.x, p.z);
      emitEvent(`💉 ${p.name} ha usato Adrenalina (+40 HP, Auto-Rianima x${p.selfRevives})!`, '#4ade80');
      return { hitCount: 0, koName: null };
    }
    if (weaponId === 'medkit_bag') {
      p.hp = Math.min(100, (p.hp ?? 100) + 75);
      for (const mate of Object.values(gameState.players)) {
        if (mate.code !== p.code && mate.alive && !mate.downed && Math.hypot(mate.x - p.x, mate.z - p.z) <= 4.2) {
          mate.hp = Math.min(100, (mate.hp ?? 100) + 40);
        }
      }
      broadcastConsumableFx(p.code, weaponId, p.x, p.z);
      emitEvent(`🩹 ${p.name} ha usato la Borsa Medica sulla squadra!`, '#4ade80');
      return { hitCount: 0, koName: null };
    }
    if (weaponId === 'battery_pack' || weaponId === 'ammo_pouch') {
      broadcastConsumableFx(p.code, weaponId, p.x, p.z);
      emitEvent(
        weaponId === 'battery_pack'
          ? `🔋 ${p.name} ha inserito un Pacco Batterie (+85% Torcia)!`
          : `🎒 ${p.name} ha ricaricato tutte le munizioni sul campo!`,
        '#facc15'
      );
      return { hitCount: 0, koName: null };
    }
    return { hitCount: 0, koName: null };
  }

  // --- EMP PULSE ---
  if (def.isEmp) {
    const affected = applyExplosionArea(
      gameState.entities,
      ox,
      oz,
      def.aoeRadius || 13.0,
      def.damage || 26,
      def.stunSec ?? 1.9,
      def.knockback || 3.0,
      gameState.doors
    );
    broadcastEmpFx(ox, oz, def.aoeRadius || 14.0);
    for (const a of affected) {
      broadcastBlood(a.ent.x, 1.3, a.ent.z, true, 1.2);
    }
    emitEvent(
      affected.length > 0
        ? `📡 ${p.name} ha lanciato un IMPULSO EMP! ${affected.length} prof paralizzati!`
        : `📡 ${p.name} ha attivato un Impulso EMP nel corridoio!`,
      '#38bdf8'
    );
    return { hitCount: affected.length, koName: affected.find((x) => x.ko)?.ent.name || null };
  }

  // --- DECOY RADIO ---
  if (def.isDecoy) {
    const wall = raycastWallPoint(ox, oz, dx, dz, Math.min(def.range || 12, 11), isSolidAt);
    const luredRes = applySoundLure(
      gameState.entities,
      wall.x,
      wall.z,
      def.lureRange || 58,
      def.lureDuration || 10.5,
      gameState.doors
    );
    const luredCount = Array.isArray(luredRes?.luredIds) ? luredRes.luredIds.length : 0;
    gameState.decoys.push({ x: wall.x, z: wall.z, born: now });
    emitEvent(
      luredCount > 0
        ? `📻 ${p.name} ha lanciato una Radiolina Esca! ${luredCount} prof attirati!`
        : `📻 ${p.name} ha lanciato una Radiolina Esca!`,
      '#38bdf8'
    );
    if (onSyncWorld) onSyncWorld();
    return { hitCount: 0, koName: null };
  }

  // --- FLASHBANG ---
  if (def.throwable) {
    const wall = raycastWallPoint(ox, oz, dx, dz, def.range || 11.5, isSolidAt);
    const affected = applyFlashbangArea(
      gameState.entities,
      wall.x,
      wall.z,
      def.aoeRadius || 9.5,
      def.damage || 32,
      def.stunSec ?? 2.1,
      def.knockback || 3.4,
      gameState.doors
    );
    broadcastFlashbangFx(wall.x, wall.z);
    for (const a of affected) {
      broadcastBlood(a.ent.x, 1.3, a.ent.z, true, 1.0);
    }
    // Friendly fire check for flashbang blast
    if (roomSettings.friendlyFire) {
      for (const mate of Object.values(gameState.players)) {
        if (mate.code === p.code || !mate.alive || mate.downed || mate.hiding) continue;
        const d = Math.hypot(mate.x - wall.x, mate.z - wall.z);
        if (d < 5.2) {
          applyFriendlyFireDamage({
            attacker: p,
            victim: mate,
            rawDamage: (def.damage || 48) * (def.ffMult || 0.22),
            weaponName: def.name,
            now,
            roomSettings,
            gameState,
            emitEvent,
            broadcastBlood,
            sendFriendlyFireHit,
            onTeamChanged,
          });
        }
      }
    }
    emitEvent(
      affected.length > 0
        ? `💣 ${p.name} ha stordito ${affected.length} prof con la Flashbang!`
        : `💣 ${p.name} ha lanciato una Flashbang!`,
      '#fde047'
    );
    return { hitCount: affected.length, koName: affected.find((x) => x.ko)?.ent.name || null };
  }

  // --- RPG-7 ROCKET LAUNCHER ---
  if (def.isRocket) {
    const wall = raycastWallPoint(ox, oz, dx, dz, def.range || 32, isSolidAt);
    let impactX = wall.x;
    let impactZ = wall.z;
    let bestDist = wall.dist;

    for (const ent of gameState.entities) {
      if (ent.koTimer > 0) continue;
      const d = checkSegmentHitsEntity(ox, oz, dx, dz, bestDist, ent, 1.15);
      if (d !== null && d < bestDist && hasLineOfSight(ox, oz, ent.x, ent.z, gameState.doors)) {
        bestDist = d;
        impactX = ent.x;
        impactZ = ent.z;
      }
    }

    const affected = applyExplosionArea(
      gameState.entities,
      impactX,
      impactZ,
      def.aoeRadius || 7.6,
      def.damage || 215,
      def.stunSec || 5.0,
      def.knockback || 12.5,
      gameState.doors
    );

    // Destroy nearby throwable props in blast radius!
    if (gameState.props) {
      let brokeAny = false;
      for (const pr of Object.values(gameState.props)) {
        if (!pr.broken && !pr.heldBy && Math.hypot(pr.x - impactX, pr.z - impactZ) <= (def.aoeRadius || 7.6)) {
          pr.broken = true;
          brokeAny = true;
        }
      }
      if (brokeAny && onSyncWorld) onSyncWorld();
    }

    broadcastWeaponFx(p.code, weaponId, ox, oz, impactX, impactZ, affected.length > 0);
    broadcastRocketFx(impactX, impactZ, def.aoeRadius || 7.6);
    for (const a of affected) {
      broadcastBlood(a.ent.x, 1.35, a.ent.z, true, 1.7);
    }

    // Friendly fire splash (including teammates close to explosion)
    if (roomSettings.friendlyFire) {
      for (const mate of Object.values(gameState.players)) {
        if (mate.code === p.code || !mate.alive || mate.downed || mate.hiding) continue;
        const d = Math.hypot(mate.x - impactX, mate.z - impactZ);
        if (d <= (def.aoeRadius || 7.6) * 0.85) {
          const falloff = 1 - d / ((def.aoeRadius || 7.6) * 0.9);
          applyFriendlyFireDamage({
            attacker: p,
            victim: mate,
            rawDamage: (def.damage || 215) * (def.ffMult || 0.34) * Math.max(0.35, falloff),
            weaponName: def.name,
            now,
            roomSettings,
            gameState,
            emitEvent,
            broadcastBlood,
            sendFriendlyFireHit,
            onTeamChanged,
          });
        }
      }
    }

    const koEnt = affected.find((a) => a.ko)?.ent || null;
    if (koEnt) {
      emitEvent(`🚀 ${p.name} ha POLVERIZZATO ${koEnt.name} col Lanciarazzi RPG-7!`, '#f97316');
    } else if (affected.length > 0) {
      emitEvent(`🚀 BOOOM! ${p.name} ha centrato ${affected.length} prof con l'RPG-7!`, '#fb923c');
    } else {
      emitEvent(`🚀 ${p.name} ha sparato un razzo RPG-7!`, '#facc15');
    }
    return { hitCount: affected.length, koName: koEnt ? koEnt.name : null };
  }

  // --- MELEE WEAPONS (dagger, knuckles, bat, crowbar) ---
  if (def.melee) {
    let hitCount = 0;
    let koName = null;
    let damageStunned = false;
    for (const ent of gameState.entities) {
      if (ent.koTimer > 0) continue;
      const isGiant = !!(ent.isGiant || ENTITIES[ent.id]?.isGiant);
      const vx = ent.x - ox;
      const vz = ent.z - oz;
      const dist = Math.hypot(vx, vz);
      const reach = (def.range || 3.8) + (isGiant ? 0.65 : 0);
      if (dist > reach) continue;
      const dot = dist > 0.01 ? (vx * dx + vz * dz) / dist : 1;
      if (dot < 0.22) continue;
      if (!hasLineOfSight(ox, oz, ent.x, ent.z, gameState.doors)) continue;

      const kb = (def.knockback || 5.0) * chargeKbMult;
      const res = damageEntity(
        ent,
        Math.round(def.damage * chargeDmgMult),
        def.stunSec ?? 0,
        (vx / Math.max(0.2, dist)) * kb,
        (vz / Math.max(0.2, dist)) * kb,
        gameState.doors
      );
      hitCount++;
      broadcastBlood(ent.x, 1.3, ent.z, true, isHeavyCharge ? 1.6 : 1.25);
      if (res.ko) {
        koName = ent.name;
        emitEvent(
          isHeavyCharge
            ? `💥 ${p.name} ha SFONDATO ${ent.name} con un colpo CARICO di ${def.shortName}! (KO 15s)`
            : `${def.icon} ${p.name} ha steso ${ent.name} con ${def.shortName}! (KO 15s)`,
          '#facc15'
        );
      } else if (res.damageStunned) {
        damageStunned = true;
        emitEvent(`⚡ ${p.name} ha STORDITO ${ent.name} a forza di danni!`, '#38bdf8');
      } else if (isHeavyCharge) {
        emitEvent(`💥 ${p.name} ha caricato un colpo pesante con ${def.shortName}!`, '#fb923c');
      }
    }

    // Friendly Fire Melee
    if (roomSettings.friendlyFire) {
      for (const mate of Object.values(gameState.players)) {
        if (mate.code === p.code || !mate.alive || mate.downed || mate.hiding) continue;
        const vx = mate.x - ox;
        const vz = mate.z - oz;
        const dist = Math.hypot(vx, vz);
        if (dist <= (def.range || 3.5) * 0.85) {
          const dot = dist > 0.01 ? (vx * dx + vz * dz) / dist : 1;
          if (dot >= 0.45) {
            applyFriendlyFireDamage({
              attacker: p,
              victim: mate,
              rawDamage: def.damage * chargeDmgMult * (def.ffMult || 0.4),
              weaponName: def.name,
              now,
              roomSettings,
              gameState,
              emitEvent,
              broadcastBlood,
              sendFriendlyFireHit,
              onTeamChanged,
            });
          }
        }
      }
    }

    broadcastWeaponFx(p.code, weaponId, ox, oz, ox + dx * 2.2, oz + dz * 2.2, hitCount > 0);
    return { hitCount, koName, damageStunned };
  }

  // --- HITSCAN / PROJECTILE RANGED (shotgun, double_barrel, auto_shotgun, smg, bow, taser) ---
  const wall = raycastWallPoint(ox, oz, dx, dz, def.range || 18, isSolidAt);
  const isSpread = weaponId === 'shotgun' || weaponId === 'double_barrel' || weaponId === 'auto_shotgun';
  const hitRadius = isSpread ? 1.48 : weaponId === 'taser' ? 1.0 : 0.85;

  const hits = [];
  for (const ent of gameState.entities) {
    if (ent.koTimer > 0) continue;
    const d = checkSegmentHitsEntity(ox, oz, dx, dz, wall.dist + 0.5, ent, hitRadius);
    if (d !== null && hasLineOfSight(ox, oz, ent.x, ent.z, gameState.doors)) {
      hits.push({ ent, dist: d });
    }
  }
  hits.sort((a, b) => a.dist - b.dist);

  let hitCount = 0;
  let koName = null;
  let damageStunned = false;
  let tx = wall.x;
  let tz = wall.z;

  const maxTargets = isSpread ? 2 : 1;
  const targets = hits.slice(0, maxTargets);
  if (targets.length > 0) {
    tx = targets[0].ent.x;
    tz = targets[0].ent.z;
  }

  for (const h of targets) {
    const closeBonus = h.dist < 6.0 && def.pointBlankBonus ? def.pointBlankBonus : 0;
    const falloff = isSpread ? Math.max(0.5, 1 - (h.dist / (def.range || 16)) * 0.42) : 1.0;
    const finalDmg = Math.round((def.damage + closeBonus) * falloff);
    const kb = def.knockback || 4.0;
    const stunDuration = def.stunSec ?? 0;
    const res = damageEntity(h.ent, finalDmg, stunDuration, dx * kb, dz * kb, gameState.doors);
    hitCount++;
    broadcastBlood(h.ent.x, 1.35, h.ent.z, true, isSpread ? 1.45 : 1.0);
    if (res.ko) {
      koName = h.ent.name;
      emitEvent(`${def.icon} ${p.name} ha mandato KO ${h.ent.name} con ${def.shortName}!`, '#facc15');
    } else if (weaponId === 'taser') {
      emitEvent(`⚡ ${p.name} ha paralizzato ${h.ent.name} col Taser!`, '#38bdf8');
    } else if (res.damageStunned) {
      damageStunned = true;
      emitEvent(`⚡ ${p.name} ha STORDITO ${h.ent.name} a forza di danni!`, '#38bdf8');
    }
  }

  // Friendly fire ranged raycast
  if (roomSettings.friendlyFire) {
    for (const mate of Object.values(gameState.players)) {
      if (mate.code === p.code || !mate.alive || mate.downed || mate.hiding) continue;
      const d = checkSegmentHitsPlayer(ox, oz, dx, dz, Math.min(wall.dist, def.range || 18), mate, isSpread ? 0.85 : 0.58);
      if (d !== null && hasLineOfSight(ox, oz, mate.x, mate.z, gameState.doors)) {
        applyFriendlyFireDamage({
          attacker: p,
          victim: mate,
          rawDamage: def.damage * (def.ffMult || 0.35),
          weaponName: def.name,
          now,
          roomSettings,
          gameState,
          emitEvent,
          broadcastBlood,
          sendFriendlyFireHit,
          onTeamChanged,
        });
        break;
      }
    }
  }

  broadcastWeaponFx(p.code, weaponId, ox, oz, tx, tz, hitCount > 0);
  return { hitCount, koName, damageStunned };
}

// =========================================================
// THROWABLE PHYSICS PROPS (PICKUP / DROP / THROW / SHATTER)
// =========================================================
export function hostPickupOrDropProp(p, gameState, propId, onSyncWorld) {
  if (!p || !p.alive || p.downed || p.hiding || !gameState.props) return null;

  // If already holding something, drop it cleanly on the floor at feet
  if (p.heldPropId && gameState.props[p.heldPropId]) {
    const cur = gameState.props[p.heldPropId];
    cur.heldBy = null;
    cur.x = p.x;
    cur.y = 0;
    cur.z = p.z;
    cur.surface = 'floor';
    p.heldPropId = null;
    p.heldPropType = null;
    if (onSyncWorld) onSyncWorld();
    return { action: 'drop', prop: cur };
  }

  let best = propId ? gameState.props[propId] : null;
  if (!best || best.broken || best.heldBy) {
    best = null;
    let bestD = 2.65;
    for (const pr of Object.values(gameState.props)) {
      if (pr.broken || pr.heldBy) continue;
      const d = Math.hypot(pr.x - p.x, pr.z - p.z);
      if (d < bestD) {
        bestD = d;
        best = pr;
      }
    }
  }
  if (!best) return null;
  best.heldBy = p.code;
  p.heldPropId = best.id;
  p.heldPropType = best.type;
  if (onSyncWorld) onSyncWorld();
  return { action: 'pickup', prop: best };
}

export function hostThrowHeldProp({
  p,
  ox,
  oy,
  oz,
  dx,
  dy,
  dz,
  gameState,
  broadcastPropThrow,
  onSyncWorld,
}) {
  if (!p || !p.alive || p.downed || !p.heldPropId || !gameState.props) return null;
  const pr = gameState.props[p.heldPropId];
  if (!pr || pr.broken) {
    p.heldPropId = null;
    p.heldPropType = null;
    return null;
  }

  const def = THROWABLE_PROP_TYPES[pr.type] || THROWABLE_PROP_TYPES.chair;
  pr.broken = true;
  pr.heldBy = null;
  p.heldPropId = null;
  p.heldPropType = null;

  const speed = def.speed || 14.5;
  const vx = dx * speed;
  const vy = Math.max(-1.0, dy * speed * 0.65 + (def.upBoost || 3.6));
  const vz = dz * speed;

  const proj = {
    id: `fp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    ownerCode: p.code,
    ownerName: p.name,
    propType: pr.type,
    x: ox + dx * 0.65,
    y: Math.max(0.8, oy || 1.45),
    z: oz + dz * 0.65,
    vx,
    vy,
    vz,
    life: 2.2,
  };
  gameState.flyingProps.push(proj);
  broadcastPropThrow(proj);
  if (onSyncWorld) onSyncWorld();
  return proj;
}

export function hostStepFlyingProps({
  dt,
  now,
  gameState,
  roomSettings,
  isSolidAt,
  emitEvent,
  broadcastPropShatter,
  broadcastBlood,
  sendFriendlyFireHit,
  onSyncWorld,
  onTeamChanged,
}) {
  if (!gameState.flyingProps || gameState.flyingProps.length === 0) return;

  for (let i = gameState.flyingProps.length - 1; i >= 0; i--) {
    const fp = gameState.flyingProps[i];
    fp.life -= dt;
    fp.vy -= 14.5 * dt;
    const nx = fp.x + fp.vx * dt;
    const ny = fp.y + fp.vy * dt;
    const nz = fp.z + fp.vz * dt;

    const def = THROWABLE_PROP_TYPES[fp.propType] || THROWABLE_PROP_TYPES.chair;
    let impacted = false;
    let hitEntity = null;
    let hitPlayer = null;
    let hitStandingProp = null;

    // 1. Check Animatronic hit
    for (const ent of gameState.entities) {
      if (ent.koTimer > 0) continue;
      const isGiant = !!(ent.isGiant || ENTITIES[ent.id]?.isGiant);
      const rad = isGiant ? 1.44 : 0.94;
      if (Math.hypot(nx - ent.x, nz - ent.z) <= rad && ny >= 0.08 && ny <= (isGiant ? 3.5 : 2.55)) {
        hitEntity = ent;
        impacted = true;
        break;
      }
    }

    // 2. Check Friendly Fire teammate hit
    if (!impacted && roomSettings.friendlyFire) {
      for (const mate of Object.values(gameState.players)) {
        if (mate.code === fp.ownerCode || !mate.alive || mate.downed || mate.hiding) continue;
        if (Math.hypot(nx - mate.x, nz - mate.z) <= 0.72 && ny >= 0.08 && ny <= 2.1) {
          hitPlayer = mate;
          impacted = true;
          break;
        }
      }
    }

    // 3. Check Wall / Closed Door / Floor / Ceiling / Timeout
    if (!impacted) {
      if (ny <= 0.24 || ny >= 3.35 || isSolidAt(nx, nz, false) || fp.life <= 0) {
        impacted = true;
      }
    }

    // 4. Check Furniture collision (tables, booths, counters, desks, lab benches, shelves, benches, cabinets, arcades, vending, plants)
    if (!impacted && Array.isArray(FURNITURE_SPOTS)) {
      for (const f of FURNITURE_SPOTS) {
        if (f.kind === 'extinguisher_slot' || f.kind === 'medkit_slot') continue;
        let fRad = 0.85;
        let fHeight = 1.5;
        if (f.kind === 'party_table' || f.kind === 'rug_table' || f.kind === 'lab_bench' || f.kind === 'dining_booth') {
          fRad = 1.02;
          fHeight = 1.05;
        } else if (f.kind === 'restaurant_counter') {
          fRad = 1.12;
          fHeight = 1.02;
        } else if (f.kind === 'desk_chair' || f.kind === 'teacher_desk') {
          fRad = 0.88;
          fHeight = 0.92;
        } else if (f.kind === 'hall_bench') {
          fRad = 0.82;
          fHeight = 0.78;
        } else if (f.kind === 'bookshelf' || f.kind === 'vending' || f.kind === 'arcade' || f.kind === 'storage_shelf') {
          fRad = 0.78;
          fHeight = 2.15;
        } else if (f.kind === 'cabinet') {
          fRad = 0.62;
          fHeight = 1.55;
        } else if (f.kind === 'chalkboard') {
          fRad = 0.72;
          fHeight = 2.4;
        } else if (f.kind === 'plant') {
          fRad = 0.52;
          fHeight = 1.3;
        }
        if (ny <= fHeight && Math.hypot(nx - f.x, nz - f.z) <= fRad) {
          impacted = true;
          break;
        }
      }
    }

    // 5. Check other standing/tabletop/wall-slot throwable props collision (shatters both on impact!)
    if (!impacted && gameState.props) {
      for (const pr of Object.values(gameState.props)) {
        if (pr.broken || pr.heldBy) continue;
        const baseY = pr.y || 0;
        if (ny >= baseY - 0.12 && ny <= baseY + 1.0 && Math.hypot(nx - pr.x, nz - pr.z) <= 0.58) {
          hitStandingProp = pr;
          impacted = true;
          break;
        }
      }
    }

    fp.x = nx;
    fp.y = Math.max(0.22, Math.min(3.35, ny));
    fp.z = nz;

    if (!impacted) continue;

    // SHATTER + DAMAGE (only sound-lure when hitting wall/floor/furniture, NOT on direct hit to avoid clustering/spinning!)
    gameState.flyingProps.splice(i, 1);
    let luredCount = 0;
    if (!hitEntity && !def.explosive) {
      const luredRes = applySoundLure(
        gameState.entities,
        fp.x,
        fp.z,
        def.noiseRange || 30,
        5.5,
        gameState.doors
      );
      luredCount = Array.isArray(luredRes?.luredIds) ? luredRes.luredIds.length : 0;
    }

    const hSpeed = Math.hypot(fp.vx, fp.vz) || 1;
    const dirX = fp.vx / hSpeed;
    const dirZ = fp.vz / hSpeed;

    if (def.explosive) {
      const propDmg = def.damage || 0;
      const affected = applyExplosionArea(
        gameState.entities,
        fp.x,
        fp.z,
        def.aoeRadius || 5.8,
        propDmg,
        def.stunSec ?? 1.65,
        def.knockback ?? 9.8,
        gameState.doors,
        false,
        { freeze: !!def.freeze }
      );
      for (const a of affected) broadcastBlood(a.ent.x, 1.3, a.ent.z, true, 1.15);
      emitEvent(
        affected.length > 0
          ? `🧊🧯 ${fp.ownerName} ha RESPINTO e CONGELATO ${affected.length} prof con l'Estintore!`
          : `🧯 ${fp.ownerName} ha fatto esplodere un Estintore!`,
        '#38bdf8'
      );
    } else if (hitEntity) {
      const kb = def.knockback ?? 2.2;
      const propDmg = def.damage || 0;
      damageEntity(
        hitEntity,
        propDmg,
        def.stunSec ?? 0,
        dirX * kb,
        dirZ * kb,
        gameState.doors
      );
      emitEvent(
        `${def.icon} ${fp.ownerName} ha respinto ${hitEntity.name} con ${def.name} (Spinta ${def.weightLabel || 'Media'})!`,
        '#facc15'
      );
    } else if (hitPlayer) {
      emitEvent(`${def.icon} ${fp.ownerName} ha colpito ${hitPlayer.name} con ${def.name} (solo spinta)!`, '#fb923c');
    } else if (luredCount > 0) {
      emitEvent(`${def.icon} ${def.name} in frantumi! Il rumore ha attirato ${luredCount} prof!`, '#94a3b8');
    }

    // If our thrown object smashed another standing prop, shatter that prop too (chain freeze-explosion if extinguisher!)
    if (hitStandingProp && !hitStandingProp.broken) {
      hitStandingProp.broken = true;
      const hitDef = THROWABLE_PROP_TYPES[hitStandingProp.type] || THROWABLE_PROP_TYPES.chair;
      if (hitDef.explosive) {
        const chainHits = applyExplosionArea(
          gameState.entities,
          hitStandingProp.x,
          hitStandingProp.z,
          hitDef.aoeRadius || 5.6,
          hitDef.damage,
          hitDef.stunSec,
          hitDef.knockback,
          gameState.doors,
          false,
          { freeze: !!hitDef.freeze }
        );
        for (const a of chainHits) broadcastBlood(a.ent.x, 1.3, a.ent.z, true, 1.45);
        emitEvent(`🧊💥 REAZIONE A CATENA! ${hitDef.name} esploso e congelante!`, '#38bdf8');
      }
      broadcastPropShatter({
        id: null,
        x: hitStandingProp.x,
        y: (hitStandingProp.y || 0) + 0.4,
        z: hitStandingProp.z,
        propType: hitStandingProp.type,
        color: hitDef.shatterColor || 0x94a3b8,
        sound: hitDef.sound || 'wood',
        explosive: !!hitDef.explosive,
      });
      if (onSyncWorld) onSyncWorld();
    }

    broadcastPropShatter({
      id: fp.id,
      x: fp.x,
      y: fp.y,
      z: fp.z,
      propType: fp.propType,
      color: def.shatterColor || 0x3b82f6,
      sound: def.sound || 'wood',
      explosive: !!def.explosive,
    });
  }
}
