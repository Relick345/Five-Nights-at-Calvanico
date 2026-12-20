import {
  AMMO_SPOTS,
  BATTERY_SPOTS,
  CCTV_CAMERAS,
  COFFEE_SPOTS,
  DEFAULT_CUSTOM,
  DIFFICULTIES,
  GAME_DIFFICULTIES,
  LOCKERS,
  MAP_COLS,
  MAP_ROWS,
  MEDKIT_SPOTS,
  RAW_MAP,
  SURFACE_SUPPLY_POOL,
  THROWABLE_PROP_TYPES,
  THROWABLE_SPOTS,
  TILE_SIZE,
  WEAPONS,
  findAllTiles,
  findTile,
  findTileOrNull,
  getSquadColorHex,
  setActiveNightMap,
  tileCenter,
} from './config.js';
import { createEntityState } from './ai.js';
import { escapeHtml } from './lobby_ui.js';
import { getWeaponSvg } from './weapon_icons.js';

export function buildStartAmmoMap(loadoutIds, night = 1, difficultyId = 'normal') {
  const nightDef = DIFFICULTIES.find((d) => d.night === night) || DIFFICULTIES[0];
  const diffDef = GAME_DIFFICULTIES[difficultyId] || GAME_DIFFICULTIES.normal;
  const scale = (nightDef.ammoScale || 1.0) * (diffDef.ammoStartMult || 1.0);
  const ammo = {};
  for (const id of loadoutIds) {
    const def = WEAPONS[id];
    if (!def) continue;
    if (def.melee) {
      ammo[id] = Infinity;
    } else if (def.startAmmo != null) {
      const cap = Math.max(def.maxAmmo || 10, Math.round((def.maxAmmo || 10) * (nightDef.ammoScale || 1)));
      ammo[id] = Math.min(cap, Math.max(1, Math.round(def.startAmmo * scale)));
    } else {
      ammo[id] = 0;
    }
  }
  return ammo;
}

export function getWeaponMaxAmmo(weaponId, night = 1) {
  const def = WEAPONS[weaponId];
  if (!def || def.melee) return Infinity;
  const nightDef = DIFFICULTIES.find((d) => d.night === night) || DIFFICULTIES[0];
  return Math.max(def.maxAmmo || 8, Math.round((def.maxAmmo || 8) * (nightDef.ammoScale || 1)));
}

function getExtraWalkableSupplyPool() {
  // Prefer unused tabletops, desks, shelves & wall slots FIRST so even 8-player extra supplies look natural!
  const pool = Array.isArray(SURFACE_SUPPLY_POOL) ? [...SURFACE_SUPPLY_POOL] : [];
  for (let r = 1; r < MAP_ROWS - 1; r++) {
    for (let c = 1; c < MAP_COLS - 1; c++) {
      const ch = RAW_MAP[r][c];
      if (ch === '.' || ch === ' ') {
        const pt = tileCenter(c, r);
        pool.push({
          x: pt.x + (((c * 31 + r * 17) % 5) - 2) * 0.24,
          y: 0,
          z: pt.z + (((c * 13 + r * 29) % 5) - 2) * 0.24,
          ry: 0,
          surface: 'floor',
        });
      }
    }
  }
  return pool;
}

function pickScaledSpots(spots, combinedMult, extraPool, seedOffset = 0, usedSet = null) {
  const base = Array.isArray(spots) ? spots : [];
  if (base.length === 0) return [];
  const targetCount = Math.max(1, Math.round(base.length * combinedMult));
  if (targetCount <= base.length) {
    return base.slice(0, targetCount);
  }
  const out = [...base];
  const pool = extraPool || [];
  if (pool.length > 0) {
    const stride = Math.max(1, Math.floor(pool.length / Math.max(1, targetCount - base.length + 2)));
    let cursor = seedOffset % pool.length;
    let guard = 0;
    while (out.length < targetCount && guard < pool.length) {
      const cand = pool[cursor];
      const sig = `${Math.round(cand.x)},${Math.round(cand.z)}`;
      if (!usedSet || !usedSet.has(sig)) {
        if (usedSet) usedSet.add(sig);
        out.push(cand);
      }
      cursor = (cursor + stride) % pool.length;
      guard++;
    }
  }
  return out;
}

export function createInitialGameState(lobbyMembers, roomSettings) {
  const night = Math.max(1, Math.min(6, parseInt(roomSettings.night, 10) || 1));
  setActiveNightMap(night);

  const diffDef = GAME_DIFFICULTIES[roomSettings.difficulty] || GAME_DIFFICULTIES.normal;
  const spawnTile = findTile('P') || { col: 1, row: 1 };
  const sp = tileCenter(spawnTile.col, spawnTile.row);

  // Dynamic doors FIRST so every single key strictly corresponds to an actual locked door on this Night!
  // Key doors (R, B, G) become closable/breakable ONLY AFTER being unlocked with their key (2 breaches = destroyed!)
  const doors = {};
  for (const [ch, keyId, label] of [
    ['R', 'red', 'Porta Rossa'],
    ['B', 'blue', 'Porta Blu'],
    ['G', 'green', 'Porta Verde'],
    ['E', 'gold', 'Cancello Uscita'],
  ]) {
    const t = findTileOrNull(ch);
    if (t) {
      const c = tileCenter(t.col, t.row);
      const nWall = t.row > 0 && RAW_MAP[t.row - 1][t.col] === '#';
      const sWall = t.row < MAP_ROWS - 1 && RAW_MAP[t.row + 1][t.col] === '#';
      const vertical = !!(nWall && sWall);
      doors[ch] = {
        id: ch,
        keyId,
        label,
        col: t.col,
        row: t.row,
        x: c.x,
        z: c.z,
        vertical,
        unlocked: false,
        open: false,
        closable: false,
        breachCount: 0,
        maxBreaches: 2,
        breachHp: 1,
        breachDuration: 0,
        breachingBy: null,
        breachingByName: null,
        broken: false,
      };
    }
  }

  // Add closable & breakable Security Corridor Doors on natural 1-tile doorway chokepoints!
  // Players can slam these shut behind them; animatronics take 3-7s to smash them open (2 breaches = destroyed forever!)
  const existingDoorTiles = new Set(Object.values(doors).map((d) => `${d.col},${d.row}`));
  const secCandidates = [];
  for (let r = 2; r < MAP_ROWS - 2; r++) {
    for (let c = 2; c < MAP_COLS - 2; c++) {
      if (RAW_MAP[r][c] !== '.') continue;
      if (c <= 4 && r <= 4) continue; // Keep starting office clear
      if (existingDoorTiles.has(`${c},${r}`)) continue;
      const nWall = RAW_MAP[r - 1][c] === '#';
      const sWall = RAW_MAP[r + 1][c] === '#';
      const wWall = RAW_MAP[r][c - 1] === '#';
      const eWall = RAW_MAP[r][c + 1] === '#';
      const horizPass = nWall && sWall && RAW_MAP[r][c - 1] === '.' && RAW_MAP[r][c + 1] === '.';
      const vertPass = wWall && eWall && RAW_MAP[r - 1][c] === '.' && RAW_MAP[r + 1][c] === '.';
      if (horizPass || vertPass) {
        secCandidates.push({ col: c, row: r, vertical: horizPass });
      }
    }
  }
  const pickedSec = [];
  for (const cand of secCandidates) {
    if (pickedSec.length >= 4) break;
    if (pickedSec.some((p) => Math.hypot(p.col - cand.col, p.row - cand.row) < 4.5)) continue;
    pickedSec.push(cand);
  }
  pickedSec.forEach((sc, idx) => {
    const id = `sec_${idx}`;
    const c = tileCenter(sc.col, sc.row);
    doors[id] = {
      id,
      type: 'security',
      keyId: null,
      label: `Porta Blindata #${idx + 1}`,
      col: sc.col,
      row: sc.row,
      x: c.x,
      z: c.z,
      vertical: !!sc.vertical,
      unlocked: true,
      open: true,
      closable: true,
      breachCount: 0,
      maxBreaches: 2,
      breachHp: 1,
      breachDuration: 0,
      breachingBy: null,
      breachingByName: null,
      broken: false,
    };
  });

  // Dynamic keys strictly matching existing doors (NEVER in Office col<=3&&row<=3, NEVER overlapping!)
  const k1 = findTileOrNull('1');
  const k2 = findTileOrNull('2');
  const k3 = findTileOrNull('3');
  const k4 = findTileOrNull('4');
  const hasB = !!doors.B;
  const hasG = !!doors.G;

  const keys = {};
  const usedKeyTiles = new Set();
  const registerKey = (id, name, color, tile) => {
    if (!tile) return;
    const tKey = `${tile.col},${tile.row}`;
    if (usedKeyTiles.has(tKey)) return;
    if (tile.col <= 3 && tile.row <= 3) return; // Never spawn keys in the starting Office!
    usedKeyTiles.add(tKey);
    const c = tileCenter(tile.col, tile.row);
    keys[id] = { id, name, color, col: tile.col, row: tile.row, x: c.x, z: c.z, collected: false };
  };

  if (k1 && doors.R) {
    registerKey('red', 'Chiave Rossa (Porta Rossa)', 0xef4444, k1);
  }
  if (k2) {
    if (!hasB) {
      // Night 1: '2' is the Gold Exit Key opening Cancello Uscita ('E')
      registerKey('gold', 'Chiave Uscita (Oro)', 0xfacc15, k2);
    } else {
      registerKey('blue', 'Chiave Blu (Porta Blu)', 0x3b82f6, k2);
    }
  }
  if (k3) {
    if (hasG) {
      registerKey('green', 'Chiave Verde (Porta Verde)', 0x22c55e, k3);
    } else {
      registerKey('gold', 'Chiave Uscita (Oro)', 0xfacc15, k3);
    }
  }
  if (k4 && doors.E) {
    registerKey('gold', 'Chiave Uscita (Oro)', 0xfacc15, k4);
  }

  // Dynamic fuses ('F') — mounted flush against an adjacent '#' wall!
  const fuses = {};
  const fuseTiles = findAllTiles('F');
  fuseTiles.forEach((ft, idx) => {
    const c = tileCenter(ft.col, ft.row);
    const wallOffset = TILE_SIZE * 0.5 - 0.14; // 1.86m -> physically flush on the wall surface
    let fx = c.x;
    let fz = c.z;
    let ry = 0;
    if (ft.row > 0 && RAW_MAP[ft.row - 1][ft.col] === '#') {
      ry = 0;
      fz = c.z - wallOffset;
    } else if (ft.row < MAP_ROWS - 1 && RAW_MAP[ft.row + 1][ft.col] === '#') {
      ry = Math.PI;
      fz = c.z + wallOffset;
    } else if (ft.col > 0 && RAW_MAP[ft.row][ft.col - 1] === '#') {
      ry = Math.PI / 2;
      fx = c.x - wallOffset;
    } else if (ft.col < MAP_COLS - 1 && RAW_MAP[ft.row][ft.col + 1] === '#') {
      ry = -Math.PI / 2;
      fx = c.x + wallOffset;
    }
    const id = `fuse_${idx + 1}`;
    fuses[id] = {
      id,
      name: `Quadro Elettrico #${idx + 1}`,
      x: fx,
      z: fz,
      ry,
      progress: 0,
      fixed: false,
    };
  });

  // Scale supplies with squad size (1..8 players) AND modulate by difficulty!
  const playerCount = Math.max(1, Math.min(8, lobbyMembers.length || 1));
  const playerSupplyScale = 1 + (playerCount - 1) * 0.24; // 1p=1.0x, 4p=1.72x, 8p=2.68x
  const diffMult = diffDef.itemSpawnMult || 1.0; // easy=1.45, normal=1.0, hard=0.7, nightmare=0.5
  const combinedMult = Math.max(0.5, playerSupplyScale * diffMult);
  const extraPool = getExtraWalkableSupplyPool();
  const usedExtra = new Set();

  const batteries = pickScaledSpots(BATTERY_SPOTS, combinedMult, extraPool, 3, usedExtra).map((b, i) => ({
    id: `bat_${i}`,
    x: b.x,
    y: b.y || 0,
    z: b.z,
    ry: b.ry || 0,
    surface: b.surface || 'floor',
    taken: false,
  }));
  const coffees = pickScaledSpots(COFFEE_SPOTS, combinedMult, extraPool, 11, usedExtra).map((c, i) => ({
    id: `cof_${i}`,
    x: c.x,
    y: c.y || 0,
    z: c.z,
    ry: c.ry || 0,
    surface: c.surface || 'floor',
    taken: false,
  }));
  const ammos = pickScaledSpots(AMMO_SPOTS, Math.max(0.75, combinedMult), extraPool, 19, usedExtra).map((a, i) => ({
    id: `ammo_${i}`,
    x: a.x,
    y: a.y || 0,
    z: a.z,
    ry: a.ry || 0,
    surface: a.surface || 'floor',
    taken: false,
  }));
  const medkits = pickScaledSpots(MEDKIT_SPOTS, combinedMult, extraPool, 27, usedExtra).map((m, i) => ({
    id: `med_${i}`,
    x: m.x,
    y: m.y || 0,
    z: m.z,
    ry: m.ry || 0,
    surface: m.surface || 'floor',
    taken: false,
  }));

  // Interactive throwable props (preserving tabletop / wall-slot elevation y & rotation ry!)
  const props = {};
  THROWABLE_SPOTS.forEach((p, idx) => {
    const id = `prop_${idx}`;
    props[id] = {
      id,
      type: p.type,
      x: p.x,
      y: p.y || 0,
      z: p.z,
      ry: p.ry || 0,
      surface: p.surface || 'floor',
      heldBy: null,
      broken: false,
    };
  });

  // Players (supports up to 8 cleanly spaced at spawn!)
  const players = {};
  lobbyMembers.forEach((m, i) => {
    const colIdx = i % 4;
    const rowIdx = Math.floor(i / 4);
    const ox = lobbyMembers.length > 1 ? (colIdx - Math.min(3, lobbyMembers.length - 1) / 2) * 0.62 : 0;
    const oz = lobbyMembers.length > 4 ? (rowIdx === 0 ? -0.45 : 0.45) : i >= 2 ? 0.48 : -0.22;
    players[m.code] = {
      code: m.code,
      name: m.name,
      colorIdx: typeof m.colorIdx === 'number' ? m.colorIdx : i % 8,
      skin: m.skin || 'guard',
      custom: m.custom || { ...DEFAULT_CUSTOM },
      x: sp.x + ox,
      z: sp.z + oz,
      yaw: 0,
      pitch: 0,
      alive: true,
      downed: false,
      bleedout: 28,
      hp: 100,
      selfRevives: 0,
      adrenalineStock: 0,
      caughtBy: null,
      crouching: false,
      hiding: false,
      flashOn: true,
      flashlight: true,
      noise: 0,
      stamina: 100,
      speedBoostUntil: 0,
      heldPropId: null,
      heldPropType: null,
      lastHitAt: 0,
    };
  });

  const activeIds =
    Array.isArray(roomSettings.activeEntities) && roomSettings.activeEntities.length > 0
      ? roomSettings.activeEntities
      : ['gaudieri', 'ziobenni'];
  const entities = activeIds.map((id) => createEntityState(id));

  const cctv = (CCTV_CAMERAS || []).map((cam, idx) => ({
    id: idx,
    name: cam.name,
    lureUses: 0,
    broken: false,
    punchUntil: 0,
    punchedBy: null,
  }));

  return {
    night,
    difficulty: roomSettings.difficulty || 'normal',
    friendlyFire: !!roomSettings.friendlyFire,
    endless: !!roomSettings.endless,
    endlessWave: 1,
    startedAt: Date.now(),
    status: 'playing',
    keys,
    doors,
    cctv,
    fuses,
    batteries,
    coffees,
    ammos,
    medkits,
    props,
    flyingProps: [],
    traps: {},
    decoys: [],
    players,
    entities,
    stats: {
      shotsFired: 0,
      entityKOs: 0,
      revives: 0,
      propsThrown: 0,
    },
  };
}

export function buildDoorWalkFlags(doors) {
  const closedTiles = {};
  if (doors) {
    for (const d of Object.values(doors)) {
      if (!d || d.broken) continue;
      const isClosed = !d.unlocked || d.open === false;
      if (isClosed && typeof d.col === 'number' && typeof d.row === 'number') {
        closedTiles[`${d.col},${d.row}`] = true;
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

export function renderObjectivesHUD(containerEl, gameKeys, gameDoors, gameFuses, endlessInfo = null) {
  if (!containerEl) return;
  const rows = [];
  const keyOrder = [
    ['red', '1. Trova Chiave Rossa'],
    ['blue', '2. Trova Chiave Blu'],
    ['green', '3. Trova Chiave Verde'],
    ['gold', 'Trova Chiave Uscita (Oro)'],
  ];
  let stepNum = 1;
  for (const [kid, baseLbl] of keyOrder) {
    const k = gameKeys[kid];
    if (!k) continue;
    const lbl = kid === 'gold' ? `${stepNum}. Trova Chiave Uscita (Oro)` : `${stepNum}. Trova ${k.name}`;
    stepNum++;
    rows.push(
      `<div class="obj-item ${k.collected ? 'done' : ''}">${k.collected ? '✓' : '☐'} ${escapeHtml(lbl)}</div>`
    );
  }
  const fuseList = Object.values(gameFuses || {});
  const fixedCount = fuseList.filter((f) => f.fixed).length;
  const allFixed = fuseList.length > 0 && fixedCount >= fuseList.length;
  rows.push(
    `<div class="obj-item ${allFixed ? 'done' : ''}">${allFixed ? '✓' : '☐'} ${stepNum}. Ripara Quadri Elettrici (${fixedCount}/${fuseList.length})</div>`
  );
  if (endlessInfo) {
    // Notte Infinita: keys & fuses still open rooms and gear, but the gate never opens.
    rows.push(
      `<div class="obj-item endless-wave">♾️ Ondata ${Math.max(1, endlessInfo.wave | 0)} · Sopravvivi il più a lungo possibile!</div>`
    );
    containerEl.innerHTML = rows.join('');
    return;
  }
  const exitOpen = gameDoors.E && gameDoors.E.unlocked;
  rows.push(
    `<div class="obj-item ${exitOpen ? 'done' : ''}">${exitOpen ? '✓' : '☐'} ${stepNum + 1}. Apri Cancello Uscita &amp; Fuggi!</div>`
  );
  containerEl.innerHTML = rows.join('');
}

export function renderWeaponHotbar(
  containerEl,
  loadoutIds,
  activeIndex,
  ammoMap,
  cooldowns,
  now,
  onSelectSlot = null,
  magMap = null,
  reloadMap = null
) {
  if (!containerEl) return;
  containerEl.innerHTML = '';
  loadoutIds.forEach((id, idx) => {
    const def = WEAPONS[id];
    if (!def) return;
    const active = idx === activeIndex;
    const am = ammoMap[id];
    const hasMagSys = !!def.magSize;
    const magVal = hasMagSys ? magMap?.[id] ?? 0 : null;
    const reload = reloadMap ? reloadMap[id] : null;
    const isEmpty = !def.melee && (hasMagSys ? magVal <= 0 && (am ?? 0) <= 0 : (am ?? 0) <= 0);
    const cdRem = Math.max(0, ((cooldowns[id] || 0) - now) / 1000);
    let ammoStr;
    let reloadPct = 0;
    if (reload) {
      reloadPct = Math.max(0, Math.min(1, 1 - (reload.until - now) / (reload.dur * 1000)));
      ammoStr = `RIC ${Math.round(reloadPct * 100)}%`;
    } else if (def.melee) {
      ammoStr = '∞';
    } else if (hasMagSys) {
      ammoStr = `${magVal}/${am ?? 0}`;
    } else {
      ammoStr = `${am ?? 0}`;
    }
    const slot = document.createElement('div');
    slot.className =
      'hotbar-cube' + (active ? ' active' : '') + (isEmpty ? ' empty' : '') + (reload ? ' reloading' : '');
    slot.title = `${def.name} (${def.role})`;
    slot.innerHTML = `
      <span class="hc-key">${idx + 1}</span>
      <span class="hc-ammo${cdRem > 0.15 && !reload ? ' cd' : ''}${reload ? ' reload' : ''}">${cdRem > 0.15 && !reload ? `${cdRem.toFixed(1)}s` : ammoStr}</span>
      <div class="hc-svg">${getWeaponSvg(id)}</div>
      <div class="hc-name">${escapeHtml(def.shortName)}</div>
      ${reload ? `<div class="hc-reload-bar" style="width:${(reloadPct * 100).toFixed(1)}%"></div>` : ''}
    `;
    if (typeof onSelectSlot === 'function') {
      slot.onclick = (e) => {
        e.stopPropagation();
        onSelectSlot(idx);
      };
    }
    containerEl.appendChild(slot);
  });
}

export function renderTeamHUD(containerEl, players, localCode) {
  if (!containerEl) return;
  const list = Object.values(players || {});
  containerEl.innerHTML = list
    .map((p) => {
      const sqCol = getSquadColorHex(p);
      const tag = p.code === localCode ? ' (Tu)' : '';
      const st = !p.alive
        ? '<span style="color:#ef4444;">☠️ KO</span>'
        : p.downed
          ? `<span style="color:#f59e0b;">🩸 A terra (${Math.ceil(p.bleedout || 0)}s)</span>`
          : `<span style="color:#4ade80;">♥ ${Math.round(p.hp ?? 100)}</span>`;
      const propTag = p.heldPropType && THROWABLE_PROP_TYPES[p.heldPropType]
        ? ` ${THROWABLE_PROP_TYPES[p.heldPropType].icon}`
        : '';
      return `<div class="team-row"><span class="team-name-wrap"><span class="squad-color-dot" style="background:${sqCol};box-shadow:0 0 8px ${sqCol}aa;"></span>${escapeHtml(p.name)}${tag}${propTag}</span>${st}</div>`;
    })
    .join('');
}

export function findNearestInteractable({
  localPlayer,
  localCode,
  gameKeys,
  gameDoors,
  gameFuses,
  gameProps,
  gameCoffees,
  gameBatteries,
  gameAmmos,
  gameMedkits,
  players,
  inLocker,
  localAmmo = null,
}) {
  if (inLocker) return { type: 'locker_exit', label: '[E] Esci dall’armadietto' };
  if (localPlayer.downed) {
    const totalAdr = (localPlayer.selfRevives || 0) + (localAmmo?.adrenaline || 0);
    if (totalAdr > 0) {
      return { type: 'self_revive', label: `[Tieni E] Auto-Rianimati (💉 Adrenalina x${totalAdr})` };
    }
    return null;
  }

  // 1. Revive downed teammate (highest priority!)
  const localLower = String(localCode || '').toLowerCase();
  for (const mate of Object.values(players || {})) {
    if (String(mate.code || '').toLowerCase() !== localLower && mate.alive && mate.downed) {
      if (Math.hypot(mate.x - localPlayer.x, mate.z - localPlayer.z) < 2.4) {
        return { type: 'revive', target: mate, label: `[Tieni E] Rianima ${mate.name}` };
      }
    }
  }

  // 2. Keys
  for (const k of Object.values(gameKeys || {})) {
    if (!k.collected && Math.hypot(k.x - localPlayer.x, k.z - localPlayer.z) < 2.3) {
      return { type: 'key', target: k, label: `[E] Prendi ${k.name}` };
    }
  }

  // 3. Doors (locked key doors, closable security/unlocked doors, and permanently broken doors!)
  for (const d of Object.values(gameDoors || {})) {
    const distD = Math.hypot(d.x - localPlayer.x, d.z - localPlayer.z);
    if (distD >= 2.95) continue;
    const maxB = d.maxBreaches || 2;
    if (d.broken) {
      return {
        type: 'door_broken',
        target: d,
        label: `💥 ${d.label} distrutta definitivamente (${maxB}/${maxB}) — Non richiudibile!`,
      };
    }
    if (!d.unlocked) {
      const hasKey = gameKeys[d.keyId] && gameKeys[d.keyId].collected;
      if (d.id === 'E') {
        const fuseArr = Object.values(gameFuses || {});
        const allFixed = fuseArr.every((f) => f.fixed);
        if (!allFixed) {
          return { type: 'door_locked', target: d, label: '⚡ Ripara prima tutti i Quadri Elettrici!' };
        }
      }
      return {
        type: 'door',
        target: d,
        label: hasKey ? `[E] Sblocca e Apri ${d.label}` : `🔒 Serve ${gameKeys[d.keyId]?.name || 'la Chiave'}`,
      };
    }
    if (d.closable) {
      const rem = Math.max(0, maxB - (d.breachCount || 0));
      const isOpen = d.open !== false;
      const underAttack = !isOpen && (d.breachingBy || (typeof d.breachHp === 'number' && d.breachHp < 0.99));
      const hpPct = Math.round((typeof d.breachHp === 'number' ? d.breachHp : 1) * 100);
      return {
        type: 'door_toggle',
        target: d,
        label: isOpen
          ? `[E] Chiudi ${d.label} (Resistenza ${rem}/${maxB})`
          : underAttack
            ? `[E] Apri ${d.label} — ⚠️ SFONDAMENTO ${hpPct}% (${rem}/${maxB})`
            : `[E] Apri ${d.label} (Resistenza ${rem}/${maxB})`,
      };
    }
  }

  // 4. Fuse panels (wider reach since mounted flush on wall!)
  for (const f of Object.values(gameFuses || {})) {
    if (!f.fixed && Math.hypot(f.x - localPlayer.x, f.z - localPlayer.z) < 2.75) {
      return { type: 'fuse', target: f, label: `[Tieni E] Ripara ${f.name} (${Math.round((f.progress || 0) * 100)}%)` };
    }
  }

  // 5. Coffees, Batteries, Ammo & Medkits via [E] (comfortable reach across tables & wall cabinets!)
  for (const c of gameCoffees || []) {
    if (!c.taken && Math.hypot(c.x - localPlayer.x, c.z - localPlayer.z) < 2.55) {
      return { type: 'coffee', target: c, label: '[E] Bevi ☕ Caffè Espresso (+35% Velocità)' };
    }
  }
  for (const b of gameBatteries || []) {
    if (!b.taken && Math.hypot(b.x - localPlayer.x, b.z - localPlayer.z) < 2.55) {
      return { type: 'battery', target: b, label: '[E] Raccogli 🔋 Batteria (+45%)' };
    }
  }
  for (const a of gameAmmos || []) {
    if (!a.taken && Math.hypot(a.x - localPlayer.x, a.z - localPlayer.z) < 2.55) {
      return { type: 'ammo', target: a, label: '[E] Raccogli 📦 Cassa Munizioni' };
    }
  }
  for (const m of gameMedkits || []) {
    if (!m.taken && Math.hypot(m.x - localPlayer.x, m.z - localPlayer.z) < 2.55) {
      return { type: 'medkit', target: m, label: '[E] Usa 🩹 Medikit (+60 HP)' };
    }
  }

  // 6. Lockers
  for (const lk of LOCKERS) {
    if (Math.hypot(lk.x - localPlayer.x, lk.z - localPlayer.z) < 2.25) {
      return { type: 'locker', target: lk, label: '[E] Nasconditi nell’armadietto' };
    }
  }

  // 7. Throwable props (if hands are empty, pick up; if holding, offer drop)
  if (localPlayer.heldPropType) {
    const def = THROWABLE_PROP_TYPES[localPlayer.heldPropType];
    return {
      type: 'prop_drop',
      label: `[R / Click SX] Lancia ${def?.name || 'Oggetto'} · [E] Posalo a terra`,
    };
  }
  let bestProp = null;
  let bestD = 2.7;
  for (const pr of Object.values(gameProps || {})) {
    if (pr.broken || pr.heldBy) continue;
    const d = Math.hypot(pr.x - localPlayer.x, pr.z - localPlayer.z);
    if (d < bestD) {
      bestD = d;
      bestProp = pr;
    }
  }
  if (bestProp) {
    const def = THROWABLE_PROP_TYPES[bestProp.type] || THROWABLE_PROP_TYPES.chair;
    return {
      type: 'prop_pickup',
      target: bestProp,
      label: `[E] Afferra ${def.icon} ${def.name} (Spinta ${def.weightLabel || 'Media'}${def.freeze ? ' · Congela' : ''})`,
    };
  }

  return null;
}
