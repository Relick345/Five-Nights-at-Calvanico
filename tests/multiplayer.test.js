const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { pathToFileURL } = require('url');
const { WebSocket } = require('ws');
const { createCalvanicoServer } = require('../server');

function connectClient(port) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    const queue = [];
    const waiters = [];

    ws.on('message', (buf) => {
      const msg = JSON.parse(buf.toString('utf8'));
      const idx = waiters.findIndex((w) => w.pred(msg));
      if (idx !== -1) {
        const w = waiters.splice(idx, 1)[0];
        clearTimeout(w.timer);
        w.resolve(msg);
      } else {
        queue.push(msg);
      }
    });

    ws.waitFor = (pred, timeoutMs = 4000) => {
      const qIdx = queue.findIndex(pred);
      if (qIdx !== -1) {
        return Promise.resolve(queue.splice(qIdx, 1)[0]);
      }
      return new Promise((res, rej) => {
        const timer = setTimeout(() => {
          const i = waiters.findIndex((w) => w.resolve === res);
          if (i !== -1) waiters.splice(i, 1);
          rej(new Error('Timeout waiting for WS message'));
        }, timeoutMs);
        waiters.push({ pred, resolve: res, timer });
      });
    };

    ws.sendJson = (obj) => ws.send(JSON.stringify(obj));
    ws.on('open', () => resolve(ws));
    ws.on('error', reject);
  });
}

function httpGet(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    }).on('error', reject);
  });
}

async function testMapAndAStar() {
  const cfgUrl = pathToFileURL(path.join(__dirname, '..', 'public', 'js', 'config.js')).href;
  const aiUrl = pathToFileURL(path.join(__dirname, '..', 'public', 'js', 'ai.js')).href;
  const cfg = await import(cfgUrl);
  const ai = await import(aiUrl);

  assert.strictEqual(cfg.RAW_MAP.length, 20);
  for (const row of cfg.RAW_MAP) {
    assert.strictEqual(row.length, 20, `Row length mismatch: ${row}`);
  }

  // Verify A* reaches Science Lab (Key 1) from Gaudieri spawn with all doors locked
  const lockedDoors = {
    R: { unlocked: false },
    B: { unlocked: false },
    E: { unlocked: false },
  };
  const k1 = cfg.findTile('1');
  const gSpawn = cfg.ENTITIES.gaudieri.spawnTile;
  const step1 = ai.findNextStepAStar(gSpawn.col, gSpawn.row, k1.col, k1.row, lockedDoors);
  assert.ok(step1, 'A* must find path from Gaudieri spawn to Lab Key 1');

  // Verify Key 2 inside Aula Voto=0 is gated when R is locked, and reachable when R is unlocked
  const k2 = cfg.findTile('2');
  assert.strictEqual(ai.findNextStepAStar(gSpawn.col, gSpawn.row, k2.col, k2.row, lockedDoors), null);
  const openDoors = { R: { unlocked: true }, B: { unlocked: true }, E: { unlocked: true } };
  assert.ok(ai.findNextStepAStar(gSpawn.col, gSpawn.row, k2.col, k2.row, openDoors), 'Key 2 reachable once R opens');

  // Verify Key 3 inside Sala Zio Benni is gated when B is locked, and reachable when B is unlocked
  const k3 = cfg.findTile('3');
  assert.strictEqual(ai.findNextStepAStar(gSpawn.col, gSpawn.row, k3.col, k3.row, lockedDoors), null);
  assert.ok(ai.findNextStepAStar(gSpawn.col, gSpawn.row, k3.col, k3.row, openDoors), 'Key 3 reachable once B opens');

  // Verify 2 Fuse tiles exist and are reachable
  const fuses = cfg.findAllTiles('F');
  assert.strictEqual(fuses.length, 2, 'Should have exactly 2 Fuse panels');
  for (const f of fuses) {
    assert.ok(ai.findNextStepAStar(gSpawn.col, gSpawn.row, f.col, f.row, lockedDoors), 'Fuse tile must be reachable');
  }

  // Verify catch raycast safety: wall #, vent V, locked door R, invulnTimer, and lunge confirmation
  // Wall at row 1, col 4 (x=16..20, z=4..8): entity at x=20.4, z=6.0 vs player at x=15.6? Use thinner gap across col 4 wall?
  // Wait: row 2 col 4 is '#' (x=16..20, z=8..12) and row 5 col 3 is '#' (x=12..16, z=20..24)
  // Better: test locked door 'R' at col 7, row 7 (x=28..32, z=28..32): player at x=27.6, z=30.0 (col 6), entity at x=32.4? Wait dist = 4.8m;
  // Wait: across a 4m tile wall, distance > 4m, so test corner/adjacent edge across a wall corner at (col 4, row 2):
  // Let's test player just inside col 3, row 2 (x=15.8, z=10.0) and entity at x=16.5, z=10.0 (inside '#' edge / crossing wall tile):
  const entTest = ai.createEntityState('gaudieri');
  entTest.x = 27.6;
  entTest.z = 30.0; // col 6, row 7 (inside Aula Voto=0)
  const pAcrossDoor = { code: 'P1', alive: true, downed: false, hiding: false, invulnTimer: 0, x: 28.4, z: 30.0 }; // col 7, row 7 (door 'R')
  assert.strictEqual(ai.canEntityCatchPlayer(entTest, pAcrossDoor, lockedDoors), false, 'Must NOT catch across locked door R');

  // Player inside vent V at col 4, row 3 (x=18.0, z=14.0)
  entTest.x = 18.0;
  entTest.z = 14.0;
  const pInVent = { code: 'P2', alive: true, downed: false, hiding: false, invulnTimer: 0, x: 18.0, z: 14.5 };
  assert.strictEqual(ai.canEntityCatchPlayer(entTest, pInVent, openDoors), false, 'Must NOT catch player inside vent V');

  // Player with active 4s spawn/revive grace shield in open corridor (col 5, row 10: x=22.0, z=42.0)
  entTest.x = 22.0;
  entTest.z = 42.0;
  const pShielded = { code: 'P3', alive: true, downed: false, hiding: false, invulnTimer: 2.5, x: 22.5, z: 42.0 };
  assert.strictEqual(ai.canEntityCatchPlayer(entTest, pShielded, openDoors), false, 'Must NOT catch shielded player');

  // Open corridor catch requires 0.22s continuous lunge confirmation
  const pExposed = { code: 'P4', alive: true, downed: false, hiding: false, invulnTimer: 0, x: 22.7, z: 42.0, noise: 0, flashlight: true };
  assert.strictEqual(ai.canEntityCatchPlayer(entTest, pExposed, openDoors), true, 'Open corridor within 1.22m is valid catch');
  let caughtCount = 0;
  for (let t = 0; t < 4; t++) {
    ai.stepEntitiesAI({
      entities: [entTest],
      players: { P4: pExposed },
      doors: openDoors,
      dt: 0.05,
      onCatchPlayer: () => { caughtCount++; },
    });
  }
  assert.strictEqual(caughtCount, 0, 'Must NOT catch before 0.22s lunge window');
  let caughtPlayerCode = null;
  let caughtByEntityId = null;
  let caughtByEntityName = null;
  ai.stepEntitiesAI({
    entities: [entTest],
    players: { P4: pExposed },
    doors: openDoors,
    dt: 0.05,
    onCatchPlayer: (p, ent) => {
      caughtCount++;
      caughtPlayerCode = p?.code;
      caughtByEntityId = ent?.id;
      caughtByEntityName = ent?.name;
    },
  });
  assert.strictEqual(caughtCount, 1, 'Must catch after >= 0.22s lunge confirmation');
  assert.strictEqual(caughtPlayerCode, 'P4', 'onCatchPlayer arg 1 must be the caught player');
  assert.strictEqual(caughtByEntityId, 'gaudieri', 'onCatchPlayer arg 2 must be the entity');
  assert.strictEqual(caughtByEntityName, 'Prof. Gaudieri', 'Caught entity must expose .name');

  // Verify every roster entity cardImg exists on disk and every weapon has an SVG icon
  const iconsUrl = pathToFileURL(path.join(__dirname, '..', 'public', 'js', 'weapon_icons.js')).href;
  const icons = await import(iconsUrl);
  for (const id of cfg.ENTITY_ORDER) {
    const ent = cfg.ENTITIES[id];
    assert.ok(ent.cardImg, `Entity ${id} must define cardImg`);
    const relPath = ent.cardImg.replace(/^\.\//, '');
    const fullPath = path.join(__dirname, '..', 'public', relPath);
    assert.ok(fs.existsSync(fullPath), `Roster image missing on disk: ${fullPath}`);
  }
  for (const wid of cfg.ALL_WEAPON_IDS) {
    const svg = icons.getWeaponSvg(wid);
    assert.ok(typeof svg === 'string' && svg.includes('<svg'), `Missing SVG icon for weapon ${wid}`);
  }
  assert.ok(cfg.COSMETIC_HATS.length >= 13, 'Expanded hats list must have >= 13 options');
  assert.ok(cfg.COSMETIC_GLASSES.length >= 10, 'Expanded glasses list must have >= 10 options');
  assert.ok(cfg.COSMETIC_BACKS.length >= 6, 'Cosmetic backs/wings list must have >= 6 options');
  assert.ok(cfg.COSMETIC_COLORS.length >= 12, 'Expanded colors list must have >= 12 options');

  console.log('✓ Map geometry, A* pathfinding, roster assets, SVG icons & anti-wallhack/lunge tests passed');

  // Verify Sound Lure (including wall-adjacent CCTV camera CAM-02)
  const lureEnt = ai.createEntityState('gaudieri');
  // Place Gaudieri at row 3, col 18 (x=74, z=14), far from the camera, and a distant player behind walls
  lureEnt.x = 74.0;
  lureEnt.z = 14.0;
  lureEnt.mode = 'CHASE';
  const distantPlayer = { code: 'FAR1', alive: true, downed: false, hiding: false, invulnTimer: 0, x: 62.0, z: 30.0, noise: 0, flashlight: false };
  const cam2 = cfg.CCTV_CAMERAS[1]; // CAM-02 near wall
  const lureRes = ai.applySoundLure([lureEnt], cam2.x, cam2.z, 55, 8.5, openDoors);
  assert.ok(lureRes.luredIds.includes('gaudieri'), 'Gaudieri must hear sound lure within range');
  assert.strictEqual(lureEnt.mode, 'LURED', 'Sound lure must switch entity to LURED mode');
  const startLureDist = Math.hypot(lureEnt.x - lureRes.snapped.x, lureEnt.z - lureRes.snapped.z);
  for (let step = 0; step < 30; step++) {
    ai.stepEntitiesAI({
      entities: [lureEnt],
      players: { FAR1: distantPlayer },
      doors: openDoors,
      dt: 0.05,
    });
  }
  const endLureDist = Math.hypot(lureEnt.x - lureRes.snapped.x, lureEnt.z - lureRes.snapped.z);
  assert.ok(endLureDist < startLureDist - 1.5, `Lured entity must actively move toward lure (start=${startLureDist.toFixed(2)}, end=${endLureDist.toFixed(2)})`);

  // Verify Combat Damage, KO, and Revival
  const combatEnt = ai.createEntityState('neko');
  const initialHp = combatEnt.hp;
  const hit1 = ai.damageEntity(combatEnt, 35, 0.5, 0, 0, openDoors);
  assert.strictEqual(hit1.hit, true);
  assert.strictEqual(hit1.ko, false);
  assert.strictEqual(combatEnt.hp, initialHp - 35);
  assert.strictEqual(combatEnt.mode, 'STUNNED');

  const hitKO = ai.damageEntity(combatEnt, 999, 0.5, 0, 0, openDoors);
  assert.strictEqual(hitKO.ko, true);
  assert.strictEqual(combatEnt.mode, 'KO');
  assert.ok(combatEnt.koTimer > 0, 'KO must set koTimer');
  // Tick past KO duration to confirm revival
  combatEnt.koTimer = 0.04;
  ai.stepEntitiesAI({ entities: [combatEnt], players: { FAR1: distantPlayer }, doors: openDoors, dt: 0.05 });
  assert.strictEqual(combatEnt.mode, 'PATROL', 'Entity must revive to PATROL after KO timer expires');
  assert.strictEqual(combatEnt.hp, combatEnt.maxHp, 'Entity must revive with full HP');

  // Verify Shock Trap pinning & damage
  const trapEnt = ai.createEntityState('ziobenni');
  trapEnt.x = 22.0;
  trapEnt.z = 42.0;
  const hpBeforeTrap = trapEnt.hp;
  const traps = { t1: { id: 't1', x: 22.4, z: 42.0, triggered: false, expireTimer: 90 } };
  let trapFired = false;
  ai.stepEntitiesAI({
    entities: [trapEnt],
    players: { FAR1: distantPlayer },
    doors: openDoors,
    traps,
    dt: 0.05,
    onTrapTrigger: () => { trapFired = true; },
  });
  assert.strictEqual(trapFired, true, 'Shock trap must trigger when animatronic steps near it');
  assert.strictEqual(traps.t1.triggered, true);
  assert.strictEqual(trapEnt.mode, 'TRAPPED');
  assert.ok(trapEnt.trappedTimer >= 2.2 && trapEnt.trappedTimer <= 3.3, `Shock trap must pin entity briefly (~2.8s), got ${trapEnt.trappedTimer}`);
  assert.strictEqual(trapEnt.hp, hpBeforeTrap - 45, 'Shock trap must deal 45 damage');

  // Verify shorter utility stuns so weapons remain essential
  assert.ok(cfg.WEAPONS.taser.stunSec <= 2.2, 'Taser stun must be short (<=2.2s)');
  assert.ok(cfg.WEAPONS.flashbang.stunSec <= 2.3, 'Flashbang stun must be short (<=2.3s)');
  assert.ok(cfg.WEAPONS.trap.stunSec <= 3.0, 'Shock trap stun must be short (<=3.0s)');
  assert.ok(cfg.WEAPONS.emp.stunSec <= 2.1, 'EMP stun must be short (<=2.1s)');

  // Verify throwable props: non-explosives have ZERO stun & proportional knockback; ONLY extinguisher explodes + brief stun
  const bottleDef = cfg.THROWABLE_PROP_TYPES.glass_bottle || cfg.THROWABLE_PROP_TYPES.bottle;
  const chairDef = cfg.THROWABLE_PROP_TYPES.wooden_chair || cfg.THROWABLE_PROP_TYPES.chair;
  const extDef = cfg.THROWABLE_PROP_TYPES.fire_ext || cfg.THROWABLE_PROP_TYPES.extinguisher;
  assert.ok(bottleDef && chairDef && extDef, 'Core throwable props must exist');
  assert.strictEqual(bottleDef.stunSec, 0, 'Glass bottle must NOT stun animatronics');
  assert.strictEqual(chairDef.stunSec, 0, 'Wooden chair must NOT stun animatronics');
  assert.ok(bottleDef.knockback < chairDef.knockback, 'Bottle knockback must be smaller than chair knockback');
  assert.ok(chairDef.knockback < extDef.knockback, 'Chair knockback must be smaller than extinguisher knockback');
  assert.strictEqual(extDef.explosive, true, 'Extinguisher must be explosive');
  assert.ok(extDef.stunSec > 0 && extDef.stunSec <= 1.8, 'Extinguisher must have brief stun (<=1.8s)');
  const explosiveProps = Object.values(cfg.THROWABLE_PROP_TYPES).filter((d) => d.explosive);
  assert.strictEqual(explosiveProps.length, 1, 'Extinguisher must be the ONLY explosive prop');

  // Verify AI keeps moving/patrolling when all players are downed (never freezes!)
  const prowler = ai.createEntityState('gaudieri');
  prowler.x = 22.0;
  prowler.z = 42.0;
  prowler.mode = 'PATROL';
  const startPX = prowler.x;
  const startPZ = prowler.z;
  const downedOnly = { D1: { code: 'D1', alive: true, downed: true, hiding: false, invulnTimer: 0, x: 22.0, z: 42.0, noise: 0, flashlight: false } };
  for (let s = 0; s < 35; s++) {
    ai.stepEntitiesAI({ entities: [prowler], players: downedOnly, doors: openDoors, dt: 0.05 });
  }
  const movedDist = Math.hypot(prowler.x - startPX, prowler.z - startPZ);
  assert.ok(movedDist > 1.2, `Animatronic must stay active & keep moving when players are downed (moved ${movedDist.toFixed(2)}m)`);

  // Verify 21-item armory config (11 weapons + 5 utilities + 5 items), 4-slot loadout, and buffed shotgun
  assert.strictEqual(cfg.ALL_WEAPON_IDS.length, 21, 'Armory must define exactly 21 distinct items');
  assert.strictEqual(cfg.WEAPON_IDS_BY_CAT.weapon.length, 11, 'Must have 11 main/melee weapons');
  assert.strictEqual(cfg.WEAPON_IDS_BY_CAT.utility.length, 5, 'Must have 5 tactical utilities');
  assert.strictEqual(cfg.WEAPON_IDS_BY_CAT.item.length, 5, 'Must have 5 consumable items');
  assert.strictEqual(cfg.MAX_LOADOUT_SLOTS, 4, 'Max loadout slots must be 4 (2 weapons + 1 utility + 1 item)');
  assert.strictEqual(cfg.DEFAULT_LOADOUT.length, 4, 'Default loadout must have 4 slots');
  assert.strictEqual(cfg.DRAFT_DURATION_SEC, 30, 'Pre-match draft must be 30 seconds');
  assert.ok(cfg.WEAPONS.shotgun.damage >= 115, `Shotgun must be buffed (>=115 dmg, got ${cfg.WEAPONS.shotgun.damage})`);
  assert.ok(cfg.WEAPONS.rpg.isRocket && cfg.WEAPONS.rpg.damage >= 200, 'RPG-7 rocket launcher must exist');

  // Verify Progressive Night Maps 1..5 increase in size, have narrow alleys ('a'), valid non-office keys, wall-mounted fuses, and expanded throwables
  const gsUrl = pathToFileURL(path.join(__dirname, '..', 'public', 'js', 'game_state.js')).href;
  const gs = await import(gsUrl);
  assert.ok(Object.keys(cfg.THROWABLE_PROP_TYPES).length >= 14, 'Must define at least 14 throwable prop types');

  // Verify 8-player dynamic supply scaling modulated by difficulty
  cfg.setActiveNightMap(3);
  const onePlayerState = gs.createInitialGameState(
    [{ code: 'P1', name: 'P1', skin: 'guard' }],
    { night: 3, difficulty: 'normal', friendlyFire: true, activeEntities: ['gaudieri'] }
  );
  // ♾️ Notte Infinita: flag + wave carried into match state, HUD shows the wave and never the exit gate
  assert.strictEqual(onePlayerState.endless, false, 'Classic match must not be endless');
  const endlessState = gs.createInitialGameState(
    [{ code: 'P1', name: 'P1', skin: 'guard' }],
    { night: 3, difficulty: 'normal', friendlyFire: true, endless: true, activeEntities: ['gaudieri'] }
  );
  assert.strictEqual(endlessState.endless, true);
  assert.strictEqual(endlessState.endlessWave, 1);
  const fakeObjEl = { innerHTML: '' };
  gs.renderObjectivesHUD(fakeObjEl, endlessState.keys, endlessState.doors, endlessState.fuses, { wave: 4 });
  assert.ok(fakeObjEl.innerHTML.includes('Ondata 4') && !fakeObjEl.innerHTML.includes('Fuggi'), 'Endless HUD must show the wave, not the exit');
  gs.renderObjectivesHUD(fakeObjEl, endlessState.keys, endlessState.doors, endlessState.fuses);
  assert.ok(fakeObjEl.innerHTML.includes('Fuggi'), 'Classic HUD must keep the exit objective');
  const eightPlayers = Array.from({ length: 8 }, (_, i) => ({ code: `P${i + 1}`, name: `Player${i + 1}`, skin: 'guard' }));
  const eightPlayerNormal = gs.createInitialGameState(
    eightPlayers,
    { night: 3, difficulty: 'normal', friendlyFire: true, activeEntities: ['gaudieri'] }
  );
  const eightPlayerHard = gs.createInitialGameState(
    eightPlayers,
    { night: 3, difficulty: 'hard', friendlyFire: true, activeEntities: ['gaudieri'] }
  );
  const countSupplies = (st) => st.batteries.length + st.coffees.length + st.ammos.length + st.medkits.length;
  assert.ok(
    countSupplies(eightPlayerNormal) > countSupplies(onePlayerState),
    `8-player squad must spawn more supplies than 1-player (${countSupplies(eightPlayerNormal)} vs ${countSupplies(onePlayerState)})`
  );
  assert.ok(
    countSupplies(eightPlayerHard) < countSupplies(eightPlayerNormal),
    `Hard difficulty must reduce scaled 8-player supplies (${countSupplies(eightPlayerHard)} vs ${countSupplies(eightPlayerNormal)})`
  );

  const findAllTilesIn = (m, ch) => {
    const out = [];
    m.forEach((row, r) => [...row].forEach((c, col) => c === ch && out.push([col, r])));
    return out;
  };
  const expectedDims = { 1: 16, 2: 18, 3: 20, 4: 22, 5: 26, 6: 30 };
  for (let n = 1; n <= 6; n++) {
    const info = cfg.setActiveNightMap(n);
    assert.strictEqual(info.rows, expectedDims[n], `Night ${n} rows mismatch`);
    assert.strictEqual(info.cols, expectedDims[n], `Night ${n} cols mismatch`);
    assert.ok(cfg.findAllTiles('a').length > 0, `Night ${n} must include narrow alley tiles 'a'`);
    assert.ok(cfg.THROWABLE_SPOTS.length > 0, `Night ${n} must spawn throwable physics props`);
    assert.ok(cfg.FURNITURE_SPOTS.length > 0, `Night ${n} must spawn procedural furniture`);

    // Every fuse tile 'F' must have at least one adjacent '#' wall
    for (const ft of cfg.findAllTiles('F')) {
      const hasAdjWall =
        (ft.row > 0 && cfg.RAW_MAP[ft.row - 1][ft.col] === '#') ||
        (ft.row < cfg.MAP_ROWS - 1 && cfg.RAW_MAP[ft.row + 1][ft.col] === '#') ||
        (ft.col > 0 && cfg.RAW_MAP[ft.row][ft.col - 1] === '#') ||
        (ft.col < cfg.MAP_COLS - 1 && cfg.RAW_MAP[ft.row][ft.col + 1] === '#');
      assert.ok(hasAdjWall, `Night ${n} fuse at (${ft.col},${ft.row}) must touch a '#' wall`);
    }

    // Validate createInitialGameState: zero office keys, zero overlapping keys, every key matches a real door
    const state = gs.createInitialGameState(
      [{ code: 'TEST-1', name: 'Tester', skin: 'guard' }],
      { night: n, difficulty: 'normal', friendlyFire: true, activeEntities: ['gaudieri'] }
    );
    const doorKeyIds = new Set(Object.values(state.doors).map((d) => d.keyId));
    const seenKeyPos = new Set();
    for (const k of Object.values(state.keys)) {
      const g = cfg.worldToGrid(k.x, k.z);
      assert.ok(!(g.col <= 3 && g.row <= 3), `Night ${n} key ${k.id} must NOT spawn in Office (${g.col},${g.row})`);
      const posSig = `${Math.round(k.x * 10)},${Math.round(k.z * 10)}`;
      assert.ok(!seenKeyPos.has(posSig), `Night ${n} key ${k.id} overlaps another key at ${posSig}`);
      seenKeyPos.add(posSig);
      assert.ok(doorKeyIds.has(k.id), `Night ${n} key ${k.id} must unlock a real door`);
    }
    for (const d of Object.values(state.doors)) {
      if (d.keyId) {
        assert.ok(state.keys[d.keyId], `Night ${n} door ${d.id} requires missing key ${d.keyId}`);
      }
    }
    // Verify coffee [E] interactable works
    if (state.coffees.length > 0) {
      const c0 = state.coffees[0];
      const hit = gs.findNearestInteractable({
        localPlayer: { x: c0.x + 0.5, z: c0.z, alive: true, downed: false, heldPropId: null },
        localCode: 'TEST-1',
        gameKeys: {},
        gameDoors: {},
        gameFuses: {},
        gameProps: {},
        gameCoffees: state.coffees,
        gameBatteries: [],
        gameAmmos: [],
        gameMedkits: [],
        players: {},
        inLocker: false,
      });
      assert.ok(hit && hit.type === 'coffee', `Night ${n} must return coffee interactable on [E]`);
    }
  }
  // Every night must be WINNABLE: walking from 'P' and opening each door only with a key already
  // collected, all keys AND all fuses must be reachable (Night 6 once hid keys behind their own doors).
  for (let n = 1; n <= 6; n++) {
    const m = cfg.NIGHT_MAPS[n];
    const find = (ch) => {
      for (let r = 0; r < m.length; r++) {
        const c = m[r].indexOf(ch);
        if (c >= 0) return [c, r];
      }
      return null;
    };
    const st = gs.createInitialGameState([{ code: 'W', name: 'W', skin: 'guard' }], { night: n, difficulty: 'normal', activeEntities: ['gaudieri'] });
    const doorOfKey = {};
    for (const d of Object.values(st.doors)) if (d.keyId) doorOfKey[d.keyId] = d.id;
    const opened = new Set();
    let reach = new Set();
    for (let guard = 0; guard < 8; guard++) {
      const start = find('P');
      reach = new Set([start.join(',')]);
      const q = [start];
      while (q.length) {
        const [x, y] = q.shift();
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ch = m[y + dy]?.[x + dx];
          if (!ch || ch === '#') continue;
          if ('RBGE'.includes(ch) && !opened.has(ch)) continue;
          const k = `${x + dx},${y + dy}`;
          if (reach.has(k)) continue;
          reach.add(k);
          q.push([x + dx, y + dy]);
        }
      }
      let changed = false;
      for (const k of Object.values(st.keys)) {
        if (reach.has(`${k.col},${k.row}`) && doorOfKey[k.id] && !opened.has(doorOfKey[k.id])) {
          opened.add(doorOfKey[k.id]);
          changed = true;
        }
      }
      if (!changed) break;
    }
    for (const k of Object.values(st.keys)) {
      assert.ok(reach.has(`${k.col},${k.row}`), `Night ${n}: key ${k.id} at (${k.col},${k.row}) is unreachable`);
    }
    for (const ft of findAllTilesIn(m, 'F')) {
      assert.ok(reach.has(`${ft[0]},${ft[1]}`), `Night ${n}: fuse at (${ft[0]},${ft[1]}) is unreachable`);
    }
    assert.ok(opened.has('E'), `Night ${n}: exit gate can never be opened`);
    cfg.setActiveNightMap(n);
    for (const id of cfg.ENTITY_ORDER) {
      const t = cfg.ENTITIES[id].spawnTile;
      assert.strictEqual(m[t.row][t.col], '.', `Night ${n}: ${id} must spawn on an open floor tile`);
    }
  }

  // Verify Giant Zio Benni cannot walk through narrow alley ('a') while normal entities can
  cfg.setActiveNightMap(3);
  const alley = cfg.findAllTiles('a')[0];
  assert.strictEqual(cfg.isWalkableTile(alley.col, alley.row, openDoors, false), true, 'Normal player/entity can enter narrow alley');
  assert.strictEqual(cfg.isWalkableTile(alley.col, alley.row, openDoors, true), false, 'Giant Zio Benni MUST be blocked by narrow alley');
  assert.strictEqual(cfg.ENTITIES.ziobenni.isGiant, true, 'Zio Benni must be flagged isGiant');
  assert.ok(cfg.ENTITIES.ziobenni.scale >= 1.5, 'Giant Zio Benni must be towering (>=1.5x)');

  // Verify RPG Explosion AOE
  const exp1 = ai.createEntityState('gaudieri');
  const exp2 = ai.createEntityState('votozero');
  exp1.x = 22.0; exp1.z = 42.0;
  exp2.x = 25.0; exp2.z = 42.0;
  const expHits = ai.applyExplosionArea([exp1, exp2], 23.0, 42.0, 7.6, 215, 5.0, 12.0, openDoors);
  assert.strictEqual(expHits.length, 2, 'RPG explosion AOE must hit both nearby animatronics');
  assert.ok(exp1.koTimer > 0 || exp1.hp < exp1.maxHp, 'RPG must heavily damage or KO entity');

  // Verify Night Unlock Progression (group OR all individuals)
  const sqMembers = [
    { code: 'A-1', name: 'A', clearedNights: [1, 2, 3, 4] },
    { code: 'B-2', name: 'B', clearedNights: [1, 2] },
  ];
  assert.strictEqual(cfg.isNightUnlockedForSquad(5, sqMembers, {}).unlocked, false, 'Night 5 locked if B has not cleared 1..4');
  const gKey = cfg.getGroupKeyFromMembers(sqMembers);
  assert.strictEqual(cfg.isNightUnlockedForSquad(5, sqMembers, { [gKey]: [1, 2, 3, 4] }).unlocked, true, 'Night 5 unlocked if group cleared 1..4');
  const allIndivMembers = [
    { code: 'A-1', name: 'A', clearedNights: [1, 2, 3, 4] },
    { code: 'C-3', name: 'C', clearedNights: [1, 2, 3, 4] },
  ];
  assert.strictEqual(cfg.isNightUnlockedForSquad(5, allIndivMembers, {}).unlocked, true, 'Night 5 unlocked if all individuals cleared 1..4');

  // Verify Time-Based Endings
  assert.strictEqual(cfg.getTimeBasedEnding(90, 1, 'normal').rank, 'S+');
  assert.strictEqual(cfg.getTimeBasedEnding(220, 1, 'normal').rank, 'A');
  assert.strictEqual(cfg.getTimeBasedEnding(360, 1, 'normal').rank, 'B');
  assert.strictEqual(cfg.getTimeBasedEnding(600, 1, 'normal').rank, 'C');

  // Verify Flashbang AOE stuns & damages multiple nearby animatronics
  const fb1 = ai.createEntityState('gaudieri');
  const fb2 = ai.createEntityState('neko');
  fb1.x = 22.0; fb1.z = 42.0;
  fb2.x = 24.5; fb2.z = 42.0;
  const fb1Hp0 = fb1.hp;
  const fb2Hp0 = fb2.hp;
  const fbHit = ai.applyFlashbangArea([fb1, fb2], 23.0, 42.0, 9.5, 45, 5.5, 4.0, openDoors);
  assert.strictEqual(fbHit.length, 2, 'Flashbang AOE must hit both nearby animatronics');
  assert.strictEqual(fb1.mode, 'STUNNED');
  assert.strictEqual(fb2.mode, 'STUNNED');
  assert.ok(fb1.hp < fb1Hp0 && fb2.hp < fb2Hp0, 'Flashbang must deal area damage');

  // Verify Flashlight visibility detection: ON spotted farther away (~27m), OFF stays stealth at ~17m
  const sightEntOff = ai.createEntityState('gaudieri'); // base sightRange = 25
  sightEntOff.x = 14.0; sightEntOff.z = 42.0; sightEntOff.mode = 'PATROL';
  const darkPlayer = { code: 'DARK', alive: true, downed: false, hiding: false, invulnTimer: 0, x: 31.0, z: 42.0, noise: 0, flashlight: false };
  ai.stepEntitiesAI({ entities: [sightEntOff], players: { DARK: darkPlayer }, doors: openDoors, dt: 0.05 });
  assert.notStrictEqual(sightEntOff.mode, 'CHASE', 'Player with flashlight OFF at 17m should remain stealthy');

  const sightEntOn = ai.createEntityState('gaudieri');
  sightEntOn.x = 14.0; sightEntOn.z = 42.0; sightEntOn.mode = 'PATROL';
  const litPlayer = { code: 'LIT', alive: true, downed: false, hiding: false, invulnTimer: 0, x: 41.0, z: 42.0, noise: 0, flashlight: true };
  ai.stepEntitiesAI({ entities: [sightEntOn], players: { LIT: litPlayer }, doors: openDoors, dt: 0.05 });
  assert.strictEqual(sightEntOn.mode, 'CHASE', 'Player with flashlight ON at 27m must be spotted and chased');

  // Verify Zone-Themed Furniture placement, tabletop/shelf item surfaces & wall-mounted extinguisher/medkit slots
  cfg.setActiveNightMap(1);
  const classroomFurn = cfg.FURNITURE_SPOTS.filter((f) => f.zone === 'AULA VOTO=0');
  const labFurn = cfg.FURNITURE_SPOTS.filter((f) => f.zone === 'LAB SCIENZE');
  cfg.setActiveNightMap(2);
  const partyFurn = cfg.FURNITURE_SPOTS.filter((f) => f.zone === 'SALA FESTE ZIO BENNI');
  cfg.setActiveNightMap(3);
  const extSlots = cfg.FURNITURE_SPOTS.filter((f) => f.kind === 'extinguisher_slot');
  const medSlots = cfg.FURNITURE_SPOTS.filter((f) => f.kind === 'medkit_slot');
  assert.ok(cfg.FURNITURE_SPOTS.length >= 45, `Night 3 must have rich furniture density (>=45), got ${cfg.FURNITURE_SPOTS.length}`);
  assert.ok(classroomFurn.length >= 6 && classroomFurn.some((f) => f.kind === 'desk_chair') && classroomFurn.some((f) => f.kind === 'chalkboard'), 'AULA VOTO=0 must have structured desks & chalkboard');
  assert.ok(labFurn.length >= 5 && labFurn.some((f) => f.kind === 'lab_bench'), 'LAB SCIENZE must contain lab benches');
  assert.ok(partyFurn.length >= 5 && partyFurn.some((f) => f.kind === 'party_table' || f.kind === 'rug_table' || f.kind === 'dining_booth'), 'SALA FESTE ZIO BENNI must contain restaurant/party tables');
  assert.ok(extSlots.length >= 4, `Map must mount wall fire extinguisher slots (>=4), got ${extSlots.length}`);
  assert.ok(medSlots.length >= 2, `Map must mount wall first-aid cabinets (>=2), got ${medSlots.length}`);

  // Every fire extinguisher must sit inside a wall slot (y >= 0.8), never floating in open space!
  const mapExts = cfg.THROWABLE_SPOTS.filter((p) => p.type === 'extinguisher');
  assert.ok(mapExts.length >= 4, 'Map must spawn fire extinguishers inside wall slots');
  assert.ok(mapExts.every((e) => e.surface === 'wall_slot' && e.y >= 0.8), 'Every fire extinguisher must mount cleanly inside its wall slot');

  // Bottles / monitors / cakes / books must spawn ON TOP of tables/desks/counters/benches (y > 0.45) AND floor items on floor (y === 0)
  const elevatedThrowables = cfg.THROWABLE_SPOTS.filter((p) => p.surface !== 'wall_slot' && (p.y || 0) > 0.45);
  const floorThrowables = cfg.THROWABLE_SPOTS.filter((p) => (p.y || 0) === 0);
  assert.ok(elevatedThrowables.length >= 10, `Must have >=10 tabletop/desk/shelf throwables, got ${elevatedThrowables.length}`);
  assert.ok(floorThrowables.length >= 10, `Must have >=10 realistic floor throwables (chairs/stools/crates/etc), got ${floorThrowables.length}`);
  assert.ok(cfg.COFFEE_SPOTS.every((c) => (c.y || 0) > 0.4), 'Coffees must rest on real tables/counters/desks/benches');
  assert.ok(cfg.MEDKIT_SPOTS.some((m) => m.surface === 'wall_slot' && (m.y || 0) >= 1.1), 'Medkits must mount inside wall first-aid cabinets');
  assert.ok(cfg.BATTERY_SPOTS.every((b) => (b.y || 0) > 0.4), 'Batteries must rest on real desks/benches/shelves');

  // Verify picking up an elevated/wall-slot prop and dropping it puts it cleanly on the floor (y = 0)
  const propsCombatUrl = pathToFileURL(path.join(__dirname, '..', 'public', 'js', 'props_combat.js')).href;
  const pc = await import(propsCombatUrl);
  const dropTestPlayer = { code: 'DROP1', alive: true, downed: false, hiding: false, x: 10, z: 10, heldPropId: null, heldPropType: null };
  const dropTestState = {
    props: {
      wall_ext: { id: 'wall_ext', type: 'extinguisher', x: 10.5, y: 0.86, z: 10.2, surface: 'wall_slot', heldBy: null, broken: false },
    },
  };
  const pickRes = pc.hostPickupOrDropProp(dropTestPlayer, dropTestState, 'wall_ext', () => {});
  assert.strictEqual(pickRes.action, 'pickup');
  const dropRes = pc.hostPickupOrDropProp(dropTestPlayer, dropTestState, null, () => {});
  assert.strictEqual(dropRes.action, 'drop');
  assert.strictEqual(dropTestState.props.wall_ext.y, 0, 'Dropped prop must rest cleanly on the floor (y=0)');
  assert.strictEqual(dropTestState.props.wall_ext.surface, 'floor', 'Dropped prop surface must reset to floor');

  // Verify thrown props shatter on furniture AND on other standing props (with id & chain shatter)
  cfg.setActiveNightMap(1);
  const targetFurn = cfg.FURNITURE_SPOTS[0];
  const shatteredEvents = [];
  const furnState = {
    entities: [],
    players: {},
    doors: {},
    props: {},
    flyingProps: [
      {
        id: 'fp-furn-1',
        type: 'glass_bottle',
        ownerCode: 'TEST-1',
        x: targetFurn.x - 1.1,
        y: 0.7,
        z: targetFurn.z,
        vx: 14,
        vy: 0,
        vz: 0,
        damage: 28,
        stun: 1.5,
        life: 2.0,
      },
    ],
  };
  pc.hostStepFlyingProps({
    dt: 0.08,
    roomSettings: { friendlyFire: false },
    gameState: furnState,
    isSolidAt: () => false,
    emitEvent: () => {},
    broadcastPropShatter: (ev) => shatteredEvents.push(ev),
    broadcastRocketFx: () => {},
    broadcastBlood: () => {},
    sendFriendlyFireHit: () => {},
    onSyncWorld: () => {},
  });
  assert.strictEqual(furnState.flyingProps.length, 0, 'Flying prop hitting furniture must be destroyed immediately');
  assert.strictEqual(shatteredEvents.length, 1, 'Flying prop hitting furniture must emit shatter event');
  assert.strictEqual(shatteredEvents[0].id, 'fp-furn-1', 'Shatter event must carry flying prop id');

  const chainEvents = [];
  let syncedWorld = false;
  const chainState = {
    entities: [],
    players: {},
    doors: {},
    props: {
      'prop-target': { id: 'prop-target', type: 'wooden_chair', x: 5.0, z: 5.0, broken: false, heldBy: null },
    },
    flyingProps: [
      {
        id: 'fp-chain-1',
        type: 'fire_ext',
        ownerCode: 'TEST-1',
        x: 4.3,
        y: 0.6,
        z: 5.0,
        vx: 15,
        vy: 0,
        vz: 0,
        damage: 65,
        stun: 2.5,
        life: 2.0,
      },
    ],
  };
  pc.hostStepFlyingProps({
    dt: 0.05,
    roomSettings: { friendlyFire: false },
    gameState: chainState,
    isSolidAt: () => false,
    emitEvent: () => {},
    broadcastPropShatter: (ev) => chainEvents.push(ev),
    broadcastRocketFx: () => {},
    broadcastBlood: () => {},
    sendFriendlyFireHit: () => {},
    onSyncWorld: () => { syncedWorld = true; },
  });
  assert.strictEqual(chainState.flyingProps.length, 0, 'Flying prop hitting standing prop must shatter');
  assert.strictEqual(chainState.props['prop-target'].broken, true, 'Standing prop hit by thrown object must chain-shatter');
  assert.ok(chainEvents.length >= 2, 'Both thrown prop and struck prop must emit shatter effects');
  assert.strictEqual(syncedWorld, true, 'Chain-shattering a standing prop must trigger world sync');

  // Verify weight-proportional knockback (bottle < chair < monitor), extinguisher FREEZE, and ZERO spinning bug!
  {
    const bottleDef = cfg.THROWABLE_PROP_TYPES.bottle;
    const chairDef = cfg.THROWABLE_PROP_TYPES.chair;
    const monitorDef = cfg.THROWABLE_PROP_TYPES.monitor;
    const extDef = cfg.THROWABLE_PROP_TYPES.extinguisher;
    assert.ok(bottleDef.knockback < chairDef.knockback && chairDef.knockback < monitorDef.knockback, 'Throwable knockback must scale by object weight (bottle < chair < monitor)');
    assert.strictEqual(extDef.freeze, true, 'Fire extinguisher must freeze/block animatronics');
    assert.strictEqual(bottleDef.stunSec, 0, 'Standard throwables must push back without spinning/freezing');

    // Step stunned & lured & frozen entities to confirm ZERO yaw spinning bug
    const testEnt = {
      id: 'gaudieri',
      name: 'Prof. Gaudieri',
      x: 10,
      z: 10,
      yaw: 1.23,
      mode: 'PATROL',
      hp: 120,
      maxHp: 120,
      stunTimer: 1.2,
      frozenTimer: 0,
      trappedTimer: 0,
      koTimer: 0,
      knockbackVx: 4.5,
      knockbackVz: 0,
      knockbackTimer: 0.35,
      lureTarget: null,
      lureTimer: 0,
      path: [],
      pathIdx: 0,
      repathTimer: 0,
    };
    ai.stepEntitiesAI({ entities: [testEnt], players: {}, doors: {}, traps: {}, speedMult: 1, dt: 0.1 });
    assert.strictEqual(testEnt.yaw, 1.23, 'Stunned/knocked-back animatronic MUST NOT spin in place!');
    assert.ok(testEnt.x > 10, 'Knockback velocity must push animatronic backward cleanly');

    const extState = {
      entities: [
        { id: 'gaudieri', name: 'Prof. Gaudieri', x: 6.0, z: 6.0, yaw: 0.5, mode: 'PATROL', hp: 160, maxHp: 160, koTimer: 0, stunTimer: 0, frozenTimer: 0 },
        { id: 'votozero', name: 'Voto Zero', x: 6.8, z: 6.0, yaw: 0.5, mode: 'PATROL', hp: 160, maxHp: 160, koTimer: 0, stunTimer: 0, frozenTimer: 0 },
      ],
      players: {},
      doors: {},
      props: {},
      flyingProps: [
        { id: 'fp-ext-1', propType: 'extinguisher', ownerCode: 'T1', ownerName: 'Tester', x: 5.7, y: 0.9, z: 6.0, vx: 12, vy: 0, vz: 0, life: 2.0 },
      ],
    };
    pc.hostStepFlyingProps({
      dt: 0.05,
      roomSettings: { friendlyFire: false },
      gameState: extState,
      isSolidAt: () => false,
      emitEvent: () => {},
      broadcastPropShatter: () => {},
      broadcastRocketFx: () => {},
      broadcastBlood: () => {},
      sendFriendlyFireHit: () => {},
      onSyncWorld: () => {},
    });
    assert.ok(extState.entities[0].frozenTimer > 0, 'Extinguisher blast must freeze struck animatronic');
    ai.stepEntitiesAI({ entities: extState.entities, players: {}, doors: {}, traps: {}, speedMult: 1, dt: 0.05 });
    assert.strictEqual(extState.entities[0].mode, 'FROZEN', 'Frozen animatronic must enter FROZEN mode');
    assert.strictEqual(extState.entities[0].yaw, 0.5, 'Frozen animatronic must stay locked in place without spinning');
  }

  console.log('✓ Sound lure, 21-item armory, Night 1-6 maps, zone furniture, throwable physics, Giant Zio Benni & AI tests passed');
}

async function testMultiplayerServer() {
  const srv = createCalvanicoServer();
  await new Promise((res) => srv.httpServer.listen(0, '127.0.0.1', res));
  const { port } = srv.httpServer.address();

  try {
    // 1. Check /api/status, /api/health and video range request
    const statusRes = await httpGet(`http://127.0.0.1:${port}/api/status`);
    assert.strictEqual(statusRes.status, 200);
    const statusJson = JSON.parse(statusRes.body.toString('utf8'));
    assert.strictEqual(statusJson.ok, true);
    assert.strictEqual(statusJson.serverName, 'Five Nights at Calvanico');

    const healthRes = await httpGet(`http://127.0.0.1:${port}/api/health`);
    assert.strictEqual(healthRes.status, 200);
    assert.strictEqual(JSON.parse(healthRes.body.toString('utf8')).ok, true);

    const videoRangeRes = await new Promise((resolve, reject) => {
      http.get(`http://127.0.0.1:${port}/assets/videos/loading_vhs.mp4`, { headers: { Range: 'bytes=0-1023' } }, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode, len: Buffer.concat(chunks).length }));
      }).on('error', reject);
    });
    assert.strictEqual(videoRangeRes.status, 206);
    assert.strictEqual(videoRangeRes.len, 1024);

    // Verify /public/?join=... route also serves index.html cleanly without 404
    const publicRouteRes = await httpGet(`http://127.0.0.1:${port}/public/?join=RICCARDO`);
    assert.strictEqual(publicRouteRes.status, 200);
    assert.ok(publicRouteRes.body.toString('utf8').includes('Five Nights at Calvanico'));

    // 2. Connect 3 clients with unique nicknames & tokens + verify NICK_TAKEN rejection
    const host = await connectClient(port);
    const guest1 = await connectClient(port);
    const guest2 = await connectClient(port);
    const imposter = await connectClient(port);

    host.sendJson({
      type: 'REGISTER',
      token: 'tok-riccardo',
      name: 'Riccardo',
      skin: 'guard',
      custom: { hat: 'unicorn', glasses: 'star', back: 'angel_wings', color: 'pink' },
      clearedNights: [1, 2],
    });
    const hostReg = await host.waitFor((m) => m.type === 'REGISTERED');
    assert.strictEqual(hostReg.code, 'RICCARDO');
    await host.waitFor((m) => m.type === 'LOBBY_STATE');
    await host.waitFor((m) => m.type === 'SOCIAL_SYNC');

    // Duplicate unique nickname with different token MUST be rejected with NICK_TAKEN!
    imposter.sendJson({ type: 'REGISTER', token: 'tok-other', name: 'riccardo', skin: 'guard' });
    const takenMsg = await imposter.waitFor((m) => m.type === 'NICK_TAKEN');
    assert.ok(takenMsg.reason, 'Duplicate nickname must be rejected with NICK_TAKEN');
    imposter.close();

    guest1.sendJson({ type: 'REGISTER', token: 'tok-marco', name: 'Marco', skin: 'tech', clearedNights: [1, 2] });
    const g1Reg = await guest1.waitFor((m) => m.type === 'REGISTERED');
    assert.strictEqual(g1Reg.code, 'MARCO');
    await guest1.waitFor((m) => m.type === 'LOBBY_STATE');
    await guest1.waitFor((m) => m.type === 'SOCIAL_SYNC');

    guest2.sendJson({ type: 'REGISTER', token: 'tok-luca', name: 'Luca', skin: 'swat', clearedNights: [1] });
    const g2Reg = await guest2.waitFor((m) => m.type === 'REGISTERED');
    assert.strictEqual(g2Reg.code, 'LUCA');
    await guest2.waitFor((m) => m.type === 'LOBBY_STATE');
    await guest2.waitFor((m) => m.type === 'SOCIAL_SYNC');

    // 3. Ping / Pong latency
    const ts = Date.now();
    host.sendJson({ type: 'PING', ts });
    const pong = await host.waitFor((m) => m.type === 'PONG');
    assert.strictEqual(pong.ts, ts);

    // 4. Online list, friends-only invite block BEFORE friendship, and mutual Friend Request/Accept
    host.sendJson({ type: 'LIST_ONLINE' });
    const onlineList = await host.waitFor((m) => m.type === 'ONLINE_LIST');
    assert.ok(onlineList.players.some((p) => p.code === 'MARCO'));

    // Inviting non-friend MUST fail with INVITE_ERROR!
    host.sendJson({ type: 'INVITE', toName: 'Marco' });
    const invBlocked = await host.waitFor((m) => m.type === 'INVITE_ERROR');
    assert.ok(invBlocked.reason, 'Cannot invite non-friend');

    // Send Friend Request: must appear ONLY in incoming/outgoing requests, NOT in friends yet!
    host.sendJson({ type: 'FRIEND_REQUEST', toName: 'Marco' });
    const freq = await guest1.waitFor((m) => m.type === 'FRIEND_REQUEST');
    assert.strictEqual(freq.fromCode, 'RICCARDO');
    const hostPendingSync = await host.waitFor((m) => m.type === 'SOCIAL_SYNC' && m.outgoingRequests.length === 1);
    assert.strictEqual(hostPendingSync.friends.length, 0, 'Must NOT be friends before acceptance');
    const g1PendingSync = await guest1.waitFor((m) => m.type === 'SOCIAL_SYNC' && m.incomingRequests.length === 1);
    assert.strictEqual(g1PendingSync.friends.length, 0, 'Target must NOT see sender as friend before acceptance');

    // Accept Friend Request: BOTH become mutual friends!
    guest1.sendJson({ type: 'FRIEND_ACCEPT', fromCode: 'RICCARDO' });
    const facc = await host.waitFor((m) => m.type === 'FRIEND_ACCEPTED');
    assert.strictEqual(facc.fromCode, 'MARCO');
    const hostFriendSync = await host.waitFor((m) => m.type === 'SOCIAL_SYNC' && m.friends.some((f) => f.code === 'MARCO'));
    const g1FriendSync = await guest1.waitFor((m) => m.type === 'SOCIAL_SYNC' && m.friends.some((f) => f.code === 'RICCARDO'));
    assert.strictEqual(hostFriendSync.friends.length, 1);
    assert.strictEqual(g1FriendSync.friends.length, 1);

    // Also make Marco & Luca friends so we can test Guest inviting their own friend into Host's room!
    guest1.sendJson({ type: 'FRIEND_REQUEST', toName: 'Luca' });
    await guest2.waitFor((m) => m.type === 'FRIEND_REQUEST');
    guest2.sendJson({ type: 'FRIEND_ACCEPT', fromCode: 'MARCO' });
    await guest1.waitFor((m) => m.type === 'SOCIAL_SYNC' && m.friends.some((f) => f.code === 'LUCA'));

    guest1.sendJson({ type: 'LIST_ROOMS' });
    const roomsMsg = await guest1.waitFor((m) => m.type === 'ROOMS_LIST');
    assert.ok(roomsMsg.rooms.some((r) => r.roomId === 'RICCARDO' && r.max === 8));

    // 5. Host invites friend Marco -> Marco joins -> Guest Marco invites his friend Luca into Riccardo's room!
    host.sendJson({ type: 'INVITE', toName: 'Marco' });
    const inviteMsg = await guest1.waitFor((m) => m.type === 'INVITE');
    assert.strictEqual(inviteMsg.roomId, 'RICCARDO');
    const g1InvSync = await guest1.waitFor((m) => m.type === 'SOCIAL_SYNC' && m.pendingInvites.length === 1);
    assert.strictEqual(g1InvSync.pendingInvites[0].roomId, 'RICCARDO');

    guest1.sendJson({ type: 'JOIN_ROOM', roomId: 'https://calvanico.example/public/?join=Riccardo' });
    const joinedG1 = await guest1.waitFor((m) => m.type === 'JOINED_ROOM');
    assert.strictEqual(joinedG1.roomId, 'RICCARDO');
    assert.strictEqual(joinedG1.hostName, 'Riccardo');
    await host.waitFor((m) => m.type === 'LOBBY_STATE' && m.members.length === 2);

    // Guest (non-host!) invites their friend Luca into the current lobby
    guest1.sendJson({ type: 'INVITE', toName: 'Luca' });
    const guestInv = await guest2.waitFor((m) => m.type === 'INVITE');
    assert.strictEqual(guestInv.fromCode, 'MARCO');
    assert.strictEqual(guestInv.roomId, 'RICCARDO');

    guest2.sendJson({ type: 'JOIN_ROOM', roomId: 'RICCARDO' });
    const joinedG2 = await guest2.waitFor((m) => m.type === 'JOINED_ROOM');
    assert.strictEqual(joinedG2.roomId, 'RICCARDO');
    const hostLobby = await host.waitFor((m) => m.type === 'LOBBY_STATE' && m.members.length === 3);
    assert.strictEqual(hostLobby.members.length, 3);
    assert.strictEqual(hostLobby.members[0].custom.hat, 'unicorn');
    assert.strictEqual(hostLobby.members[0].custom.back, 'angel_wings');

    // 5b. Host Role Transfer (and transfer back so Riccardo hosts the match)
    host.sendJson({ type: 'TRANSFER_HOST', toCode: 'MARCO' });
    const xfer1 = await guest1.waitFor((m) => m.type === 'HOST_TRANSFERRED');
    assert.strictEqual(xfer1.newHostCode, 'MARCO');
    const newHostLobby = await guest1.waitFor((m) => m.type === 'LOBBY_STATE' && m.hostCode === 'MARCO');
    assert.strictEqual(newHostLobby.hostCode, 'MARCO');
    guest1.sendJson({ type: 'TRANSFER_HOST', toCode: 'RICCARDO' });
    await host.waitFor((m) => m.type === 'LOBBY_STATE' && m.hostCode === 'RICCARDO');

    // 6. Ready toggle, mandatory all-ready start gate, difficulty, friendlyFire, night settings & 30s Draft relay
    guest1.sendJson({ type: 'TOGGLE_READY', ready: true });
    const readyState = await host.waitFor((m) => m.type === 'LOBBY_STATE' && m.members.find((x) => x.code === 'MARCO').ready);
    assert.ok(readyState);

    host.sendJson({
      type: 'SET_SETTINGS',
      night: 3,
      difficulty: 'hard',
      friendlyFire: true,
      endless: true,
      activeEntities: ['gaudieri', 'votozero', 'diva'],
    });
    const setState = await guest1.waitFor((m) => m.type === 'LOBBY_STATE' && m.settings.night === 3 && m.settings.difficulty === 'hard');
    assert.deepStrictEqual(setState.settings.activeEntities, ['gaudieri', 'votozero', 'diva']);
    assert.strictEqual(setState.settings.friendlyFire, true);
    assert.strictEqual(setState.settings.endless, true, 'Notte Infinita toggle must reach guests');

    // Host MUST be blocked from starting draft while LUCA is not ready!
    host.sendJson({ type: 'DRAFT_START', seconds: 30, settings: setState.settings });
    const startBlocked = await host.waitFor((m) => m.type === 'START_BLOCKED');
    assert.ok(startBlocked.unreadyNames.includes('Luca'), 'Host must not start match until every non-host teammate is Ready');

    // Now LUCA marks Ready -> draft and match can start!
    guest2.sendJson({ type: 'TOGGLE_READY', ready: true });
    await host.waitFor((m) => m.type === 'LOBBY_STATE' && m.members.find((x) => x.code === 'LUCA').ready);

    host.sendJson({ type: 'DRAFT_START', seconds: 30, settings: setState.settings });
    const draftMsg = await guest1.waitFor((m) => m.type === 'DRAFT_START');
    assert.strictEqual(draftMsg.seconds, 30);
    guest1.sendJson({ type: 'DRAFT_READY' });
    const draftRdy = await host.waitFor((m) => m.type === 'DRAFT_READY' && m.code === 'MARCO');
    assert.strictEqual(draftRdy.code, 'MARCO');

    // 7. Start game & gameplay relays (including throwable props, rockets, friendly fire, pickups)
    host.sendJson({ type: 'START_GAME', initState: { keys: {}, doors: {}, players: {} } });
    const startG1 = await guest1.waitFor((m) => m.type === 'START_GAME');
    const startG2 = await guest2.waitFor((m) => m.type === 'START_GAME');
    assert.strictEqual(startG1.settings.night, 3);
    assert.strictEqual(startG2.settings.night, 3);

    guest1.sendJson({ type: 'PLAYER_MOVE', x: 12.5, z: 14.0, yaw: 0.4, pitch: -0.1, flashOn: true });
    const moveMsg = await host.waitFor((m) => m.type === 'PLAYER_MOVE' && m.code === 'MARCO');
    assert.strictEqual(moveMsg.x, 12.5);

    guest2.sendJson({ type: 'THROW_PROP', ox: 10, oy: 1.5, oz: 10, dx: 1, dy: 0.2, dz: 0 });
    const throwMsg = await host.waitFor((m) => m.type === 'THROW_PROP' && m.code === 'LUCA');
    assert.strictEqual(throwMsg.ox, 10);

    host.sendJson({ type: 'ROCKET_FX', x: 20, z: 20, radius: 7.6 });
    const rktMsg = await guest1.waitFor((m) => m.type === 'ROCKET_FX');
    assert.strictEqual(rktMsg.radius, 7.6);

    host.sendJson({ type: 'FRIENDLY_FIRE_HIT', targetCode: 'MARCO', attackerName: 'Luca', damage: 28, hp: 72 });
    const ffMsg = await guest1.waitFor((m) => m.type === 'FRIENDLY_FIRE_HIT');
    assert.strictEqual(ffMsg.hp, 72);

    guest1.sendJson({ type: 'SELF_REVIVE' });
    const srMsg = await host.waitFor((m) => m.type === 'SELF_REVIVE' && m.code === 'MARCO');
    assert.strictEqual(srMsg.code, 'MARCO');

    // 7b. Squad Chat echo with msgId (sender must also receive their own message)
    guest1.sendJson({ type: 'LOBBY_CHAT', msgId: 'chat-test-1', text: 'Ciao squadra!' });
    const chatEchoSelf = await guest1.waitFor((m) => m.type === 'LOBBY_CHAT' && m.msgId === 'chat-test-1');
    const chatHost = await host.waitFor((m) => m.type === 'LOBBY_CHAT' && m.msgId === 'chat-test-1');
    assert.strictEqual(chatEchoSelf.text, 'Ciao squadra!');
    assert.strictEqual(chatHost.fromCode, 'MARCO');

    // 7c. Fortnite-style Leave-Match-to-Lobby, READY_BLOCKED, and Spectate-Only flow
    guest1.sendJson({ type: 'LEAVE_MATCH_TO_LOBBY' });
    const leftMatchLobby = await guest1.waitFor(
      (m) => m.type === 'LOBBY_STATE' && m.state === 'playing' && m.members.find((x) => x.code === 'MARCO')?.inMatch === false
    );
    assert.strictEqual(leftMatchLobby.members.find((x) => x.code === 'RICCARDO').inMatch, true, 'Host must remain marked IN PARTITA');
    assert.strictEqual(leftMatchLobby.members.find((x) => x.code === 'MARCO').inMatch, false, 'Returning guest must be in lobby');
    const hostNotif = await host.waitFor((m) => m.type === 'PLAYER_LEFT_MATCH' && m.code === 'MARCO');
    assert.strictEqual(hostNotif.code, 'MARCO');

    // Guest cannot toggle ready while squad is in match
    guest1.sendJson({ type: 'TOGGLE_READY', ready: true });
    const blocked = await guest1.waitFor((m) => m.type === 'READY_BLOCKED');
    assert.ok(blocked.reason, 'Ready toggle must be rejected with READY_BLOCKED while match is active');

    // Guest can spectate active match
    guest1.sendJson({ type: 'SPECTATE_MATCH' });
    const specReq = await host.waitFor((m) => m.type === 'SPECTATE_REQUEST' && m.code === 'MARCO');
    assert.strictEqual(specReq.code, 'MARCO');
    host.sendJson({ type: 'SPECTATE_SYNC', targetCode: 'MARCO', initState: { night: 3, keys: {}, doors: {}, players: {} }, settings: setState.settings });
    const specSync = await guest1.waitFor((m) => m.type === 'SPECTATE_SYNC');
    assert.strictEqual(specSync.initState.night, 3);
    const specLobby = await guest1.waitFor(
      (m) => m.type === 'LOBBY_STATE' && m.members.find((x) => x.code === 'MARCO')?.inMatch === true
    );
    assert.ok(specLobby);

    // 7d. Host returning to Lobby individually MUST NOT kick teammates — migrates simulation host seamlessly!
    host.sendJson({ type: 'LEAVE_MATCH_TO_LOBBY', simSnapshot: { night: 3, status: 'playing', players: { MARCO: { alive: true }, LUCA: { alive: true } } } });
    const simChanged = await guest1.waitFor((m) => m.type === 'SIM_HOST_CHANGED');
    assert.ok(simChanged.simHostCode === 'MARCO' || simChanged.simHostCode === 'LUCA', 'Simulation host must transfer to an active in-match teammate');
    const hostBackLobby = await host.waitFor(
      (m) => m.type === 'LOBBY_STATE' && m.state === 'playing' && m.members.find((x) => x.code === 'RICCARDO')?.inMatch === false
    );
    assert.strictEqual(hostBackLobby.members.find((x) => x.code === 'LUCA').inMatch, true, 'Teammates MUST stay in match when Host returns to lobby');
    const newSimClient = simChanged.simHostCode === 'MARCO' ? guest1 : guest2;
    const handoffMsg = await newSimClient.waitFor((m) => m.type === 'SIM_HANDOFF');
    assert.strictEqual(handoffMsg.snapshot.night, 3, 'New simulation host must receive live match snapshot');

    // New simHost ending match unlocks lobby for everyone
    newSimClient.sendJson({ type: 'MATCH_END', won: true, reason: 'Turno finito' });
    const unlockedLobby = await guest1.waitFor((m) => m.type === 'LOBBY_STATE' && m.state === 'lobby');
    assert.ok(unlockedLobby.members.every((m) => m.inMatch === false), 'All members must leave IN PARTITA state on MATCH_END');

    // 8. Verify 8-player Lobby Capacity (add 5 more players -> 8 total, then 9th gets JOIN_REJECTED)
    const extraClients = [];
    for (let i = 4; i <= 8; i++) {
      const c = await connectClient(port);
      extraClients.push(c);
      c.sendJson({ type: 'REGISTER', token: `tok-p${i}`, name: `Player${i}`, skin: 'guard' });
      await c.waitFor((m) => m.type === 'REGISTERED');
      c.sendJson({ type: 'JOIN_ROOM', roomId: 'RICCARDO' });
      await host.waitFor((m) => m.type === 'LOBBY_STATE' && m.members.length === i);
    }
    const ninth = await connectClient(port);
    ninth.sendJson({ type: 'REGISTER', token: 'tok-p9', name: 'Player9', skin: 'guard' });
    await ninth.waitFor((m) => m.type === 'REGISTERED');
    ninth.sendJson({ type: 'JOIN_ROOM', roomId: 'RICCARDO' });
    const rej9 = await ninth.waitFor((m) => m.type === 'JOIN_REJECTED');
    assert.ok(rej9.reason.includes('8'), '9th player must be rejected because max lobby size is 8');
    ninth.close();
    for (const c of extraClients) c.close();
    await host.waitFor((m) => m.type === 'LOBBY_STATE' && m.members.length === 3);

    // 9. Graceful guest disconnect + Host LEAVE_ROOM randomly reassigns Host to remaining squad member
    guest2.close();
    const leftMsg = await host.waitFor((m) => m.type === 'PLAYER_LEFT' && m.code === 'LUCA');
    assert.strictEqual(leftMsg.code, 'LUCA');

    host.sendJson({ type: 'LEAVE_ROOM' });
    const hostLeftNotif = await guest1.waitFor((m) => m.type === 'PLAYER_LEFT' && m.code === 'RICCARDO');
    assert.strictEqual(hostLeftNotif.wasHost, true, 'PLAYER_LEFT must flag wasHost when Host leaves squad');
    assert.strictEqual(hostLeftNotif.newHostCode, 'MARCO', 'Remaining squad member must inherit Host role');
    const hostXferDueToLeave = await guest1.waitFor((m) => m.type === 'HOST_TRANSFERRED' && m.dueToLeave === true);
    assert.strictEqual(hostXferDueToLeave.newHostCode, 'MARCO');

    host.close();
    guest1.close();
    console.log('✓ Unique nicknames, mutual friends, friends-only guest invites, host transfer, random host-leave inheritance, mandatory ready-check, individual host-leave sim handoff, 8-player lobby & draft tests passed');
  } finally {
    await srv.close();
  }
}

async function testSocialPersistence() {
  const os = require('os');
  const persistFile = path.join(os.tmpdir(), `calvanico_social_test_${Date.now()}.json`);
  try {
    const srv1 = createCalvanicoServer({ persistPath: persistFile });
    await new Promise((res) => srv1.httpServer.listen(0, '127.0.0.1', res));
    const port1 = srv1.httpServer.address().port;
    try {
      const a = await connectClient(port1);
      const b = await connectClient(port1);
      a.sendJson({ type: 'REGISTER', token: 'tok-a', name: 'Alice', skin: 'guard' });
      await a.waitFor((m) => m.type === 'REGISTERED');
      b.sendJson({ type: 'REGISTER', token: 'tok-b', name: 'Bob', skin: 'tech' });
      await b.waitFor((m) => m.type === 'REGISTERED');
      a.sendJson({ type: 'FRIEND_REQUEST', toName: 'Bob' });
      await b.waitFor((m) => m.type === 'FRIEND_REQUEST');
      b.sendJson({ type: 'FRIEND_ACCEPT', fromCode: 'ALICE' });
      await a.waitFor((m) => m.type === 'SOCIAL_SYNC' && m.friends.some((f) => f.code === 'BOB'));
      a.close();
      b.close();
    } finally {
      await srv1.close();
    }

    // Restart server against the same persist file -> friendship must still exist!
    const srv2 = createCalvanicoServer({ persistPath: persistFile });
    await new Promise((res) => srv2.httpServer.listen(0, '127.0.0.1', res));
    const port2 = srv2.httpServer.address().port;
    try {
      const a2 = await connectClient(port2);
      a2.sendJson({ type: 'REGISTER', token: 'tok-a', name: 'Alice', skin: 'guard' });
      await a2.waitFor((m) => m.type === 'REGISTERED');
      const syncAfterRestart = await a2.waitFor((m) => m.type === 'SOCIAL_SYNC');
      assert.ok(syncAfterRestart.friends.some((f) => f.code === 'BOB'), 'Friendship must persist across server restarts');
      a2.close();
    } finally {
      await srv2.close();
    }
    console.log('✓ Social persistence across restarts passed');
  } finally {
    try { fs.unlinkSync(persistFile); } catch {}
  }
}

function httpJson(method, url, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const data = body ? Buffer.from(JSON.stringify(body), 'utf8') : null;
    const req = http.request(
      {
        hostname: parsed.hostname,
        port: parsed.port,
        path: parsed.pathname + parsed.search,
        method,
        headers: {
          ...(data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}),
          ...headers,
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {}
          resolve({ status: res.statusCode, headers: res.headers, json, text });
        });
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function testAccountAuthAndRenamePersistence() {
  const os = require('os');
  const persistFile = path.join(os.tmpdir(), `calvanico_accounts_test_${Date.now()}.json`);
  try {
    let accAId = '';
    let accBId = '';

    const srv1 = createCalvanicoServer({ persistPath: persistFile });
    await new Promise((res) => srv1.httpServer.listen(0, '127.0.0.1', res));
    const port1 = srv1.httpServer.address().port;
    const base1 = `http://127.0.0.1:${port1}`;

    try {
      // 1. Register two secure Username + Password accounts
      const regA = await httpJson('POST', `${base1}/api/auth/register`, {
        username: 'marco_99',
        password: 'passwordSicura123',
        displayName: 'MarcoOriginal',
      });
      assert.strictEqual(regA.status, 201, `Expected 201 on register, got ${regA.status}: ${regA.text}`);
      assert.strictEqual(regA.json.ok, true);
      assert.ok(regA.json.account.accountId.startsWith('ACC_'), 'Account ID must be immutable ACC_...');
      assert.ok(regA.json.sessionToken, 'Register must return Bearer sessionToken');
      accAId = regA.json.account.accountId;

      // Duplicate username MUST be rejected with 409
      const dupA = await httpJson('POST', `${base1}/api/auth/register`, {
        username: 'MARCO_99',
        password: 'otherPassword123',
        displayName: 'Impostore',
      });
      assert.strictEqual(dupA.status, 409, 'Duplicate username must fail with 409');

      const regB = await httpJson('POST', `${base1}/api/auth/register`, {
        username: 'sara_pro',
        password: 'altraPassword99',
        displayName: 'SaraPro',
      });
      assert.strictEqual(regB.status, 201);
      accBId = regB.json.account.accountId;

      // Wrong password MUST fail with 401
      const badLogin = await httpJson('POST', `${base1}/api/auth/login`, {
        username: 'marco_99',
        password: 'wrongPassword',
      });
      assert.strictEqual(badLogin.status, 401, 'Wrong password must return 401');

      // Valid login returns fresh Bearer token
      const loginA = await httpJson('POST', `${base1}/api/auth/login`, {
        username: 'marco_99',
        password: 'passwordSicura123',
      });
      assert.strictEqual(loginA.status, 200);
      assert.strictEqual(loginA.json.account.accountId, accAId);
      const tokenA = loginA.json.sessionToken;
      const tokenB = regB.json.sessionToken;

      // /api/auth/me requires valid Bearer token
      const unauthMe = await httpJson('GET', `${base1}/api/auth/me`);
      assert.strictEqual(unauthMe.status, 401, '/api/auth/me without Bearer token must return 401');
      const authMe = await httpJson('GET', `${base1}/api/auth/me`, null, { Authorization: `Bearer ${tokenA}` });
      assert.strictEqual(authMe.status, 200);
      assert.strictEqual(authMe.json.account.name, 'MarcoOriginal');

      // /api/auth/profile saves cosmetics/progress securely
      const saveProf = await httpJson(
        'POST',
        `${base1}/api/auth/profile`,
        { skin: 'swat', clearedNights: [1, 2] },
        { Authorization: `Bearer ${tokenA}` }
      );
      assert.strictEqual(saveProf.status, 200);

      // 2. Connect both authenticated accounts via WS (forging ACC_ without valid sessionToken MUST be rejected!)
      const badWs = await connectClient(port1);
      badWs.sendJson({ type: 'REGISTER', accountId: accAId, sessionToken: 'fake-token', name: 'MarcoOriginal' });
      const authReqMsg = await badWs.waitFor((m) => m.type === 'AUTH_REQUIRED');
      assert.ok(authReqMsg.reason, 'WS REGISTER with invalid ACC_ sessionToken must return AUTH_REQUIRED');
      badWs.close();

      const wsA = await connectClient(port1);
      const wsB = await connectClient(port1);
      wsA.sendJson({ type: 'REGISTER', accountId: accAId, sessionToken: tokenA, name: 'MarcoOriginal', skin: 'swat' });
      const regMsgA = await wsA.waitFor((m) => m.type === 'REGISTERED');
      assert.strictEqual(regMsgA.code, accAId, 'WS code must remain immutable accountId');
      await wsA.waitFor((m) => m.type === 'SOCIAL_SYNC');

      wsB.sendJson({ type: 'REGISTER', accountId: accBId, sessionToken: tokenB, name: 'SaraPro', skin: 'tech' });
      const regMsgB = await wsB.waitFor((m) => m.type === 'REGISTERED');
      assert.strictEqual(regMsgB.code, accBId);
      await wsB.waitFor((m) => m.type === 'SOCIAL_SYNC');

      // Become mutual friends by display name
      wsA.sendJson({ type: 'FRIEND_REQUEST', toName: 'SaraPro' });
      const reqToB = await wsB.waitFor((m) => m.type === 'FRIEND_REQUEST');
      assert.strictEqual(reqToB.fromCode, accAId);
      wsB.sendJson({ type: 'FRIEND_ACCEPT', fromCode: accAId });
      await wsA.waitFor((m) => m.type === 'SOCIAL_SYNC' && m.friends.some((f) => f.code === accBId));
      await wsB.waitFor((m) => m.type === 'SOCIAL_SYNC' && m.friends.some((f) => f.code === accAId));

      // 3. Account A changes display name -> immutable code MUST stay unchanged & Account B MUST keep friendship with NEW name!
      wsA.sendJson({ type: 'RENAME_NICK', name: 'SuperMarco' });
      const renA = await wsA.waitFor((m) => m.type === 'NICK_RENAMED');
      assert.strictEqual(renA.code, accAId, 'Rename must NOT change immutable accountId');
      assert.strictEqual(renA.name, 'SuperMarco');
      const syncBAfterRename = await wsB.waitFor(
        (m) => m.type === 'SOCIAL_SYNC' && m.friends.some((f) => f.code === accAId && f.name === 'SuperMarco')
      );
      assert.ok(syncBAfterRename, 'Friend must immediately see updated display name without losing friendship!');

      // 4. Live invite & join room after rename works seamlessly
      wsA.sendJson({ type: 'INVITE', toCode: accBId });
      const invB = await wsB.waitFor((m) => m.type === 'INVITE');
      assert.strictEqual(invB.fromName, 'SuperMarco');
      assert.strictEqual(invB.roomId, accAId);
      wsB.sendJson({ type: 'JOIN_ROOM', roomId: invB.roomId });
      const joinedB = await wsB.waitFor((m) => m.type === 'JOINED_ROOM');
      assert.strictEqual(joinedB.roomId, accAId);
      assert.strictEqual(joinedB.hostName, 'SuperMarco');

      // 5. Case-sensitive Firebase Cloud UIDs + SYNC_CLOUD_FRIENDS stay case-exact & support invites + rename!
      const fb1 = await connectClient(port1);
      const fb2 = await connectClient(port1);
      const uid1 = 'FbUid_AbC123xYz99';
      const uid2 = 'FbUid_DeF456uVw88';
      fb1.sendJson({
        type: 'REGISTER',
        accountId: uid1,
        name: 'CloudOne',
        cloudFriends: [{ code: uid2, name: 'CloudTwo' }],
      });
      const fbReg1 = await fb1.waitFor((m) => m.type === 'REGISTERED');
      assert.strictEqual(fbReg1.code, uid1, 'Case-sensitive Firebase UID must never be uppercased');
      fb2.sendJson({
        type: 'REGISTER',
        accountId: uid2,
        name: 'CloudTwo',
        cloudFriends: [{ code: uid1, name: 'CloudOne' }],
      });
      const fbReg2 = await fb2.waitFor((m) => m.type === 'REGISTERED');
      assert.strictEqual(fbReg2.code, uid2);

      // Cloud friend can immediately invite over WS without extra friend request
      fb1.sendJson({ type: 'INVITE', toCode: uid2 });
      const fbInv = await fb2.waitFor((m) => m.type === 'INVITE');
      assert.strictEqual(fbInv.fromCode, uid1);
      assert.strictEqual(fbInv.roomId, uid1);

      wsA.close();
      wsB.close();
      fb1.close();
      fb2.close();
    } finally {
      await srv1.close();
    }

    // 6. Restart server -> login with password still works, renamed name & friends STILL exist!
    const srv2 = createCalvanicoServer({ persistPath: persistFile });
    await new Promise((res) => srv2.httpServer.listen(0, '127.0.0.1', res));
    const port2 = srv2.httpServer.address().port;
    const base2 = `http://127.0.0.1:${port2}`;
    try {
      const loginAgain = await httpJson('POST', `${base2}/api/auth/login`, {
        username: 'marco_99',
        password: 'passwordSicura123',
      });
      assert.strictEqual(loginAgain.status, 200);
      assert.strictEqual(loginAgain.json.account.accountId, accAId);
      assert.strictEqual(loginAgain.json.account.name, 'SuperMarco', 'Renamed display name must persist across restarts');
      assert.strictEqual(loginAgain.json.account.profileData.skin, 'swat', 'Saved skin must persist across restarts');

      const wsA2 = await connectClient(port2);
      wsA2.sendJson({
        type: 'REGISTER',
        accountId: accAId,
        sessionToken: loginAgain.json.sessionToken,
        name: 'SuperMarco',
      });
      await wsA2.waitFor((m) => m.type === 'REGISTERED');
      const syncAfterRestart = await wsA2.waitFor((m) => m.type === 'SOCIAL_SYNC');
      assert.ok(
        syncAfterRestart.friends.some((f) => f.code === accBId && f.name === 'SaraPro'),
        'Account friendship must survive rename AND server restart'
      );
      wsA2.close();
    } finally {
      await srv2.close();
    }
    console.log('✓ Secure Username/Password auth, immutable-account rename persistence & case-sensitive Firebase UID sync tests passed');
  } finally {
    try { fs.unlinkSync(persistFile); } catch {}
  }
}

async function testPerAccountFoldersAndNewGameplay() {
  const os = require('os');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'calvanico_folders_test_'));
  const persistFile = path.join(tmpDir, 'social_store.json');
  const accountsRoot = path.join(tmpDir, 'accounts');

  const cfgUrl = pathToFileURL(path.join(__dirname, '..', 'public', 'js', 'config.js')).href;
  const aiUrl = pathToFileURL(path.join(__dirname, '..', 'public', 'js', 'ai.js')).href;
  const gsUrl = pathToFileURL(path.join(__dirname, '..', 'public', 'js', 'game_state.js')).href;
  const cfg = await import(cfgUrl);
  const ai = await import(aiUrl);
  const gs = await import(gsUrl);

  // 1. Verify Security Corridor Doors, starting selfRevives=0, CCTV state array & 8 Lobby Emotes
  cfg.setActiveNightMap(3);
  const st = gs.createInitialGameState(
    [{ code: 'SOLO1', name: 'SoloPlayer', skin: 'guard' }],
    { night: 3, difficulty: 'normal', friendlyFire: true, activeEntities: ['gaudieri', 'votozero'] }
  );
  assert.strictEqual(st.players.SOLO1.selfRevives, 0, 'Players must start with 0 self-revives unless collecting a medkit/adrenaline');
  assert.ok(Array.isArray(st.cctv) && st.cctv.length === cfg.CCTV_CAMERAS.length, 'Initial state must include CCTV camera state array');
  assert.ok(st.doors.sec_0 && st.doors.sec_0.closable, 'Map must spawn closable security corridor doors');
  assert.ok(cfg.LOBBY_EMOTES.length >= 8 && cfg.LOBBY_EMOTES.some((e) => e.id === 'gaudieri_panic'), 'Must define >=8 lobby emotes including Appena Vedo Gaudieri');

  // Verify CCTV 2nd lure forces ALL animatronics to rush camera & destroy it on arrival
  const e1 = ai.createEntityState('gaudieri');
  const e2 = ai.createEntityState('votozero');
  const cam0 = cfg.CCTV_CAMERAS[0];
  const rushRes = ai.applySoundLure([e1, e2], cam0.x, cam0.z, 120, 18.0, st.doors, null, { forceAll: true, destroyCamIdx: 0 });
  assert.strictEqual(rushRes.luredIds.length, 2, '2nd CCTV lure with forceAll must summon ALL animatronics');
  assert.strictEqual(e1.lureTarget.destroyCamIdx, 0, 'Entity lureTarget must be flagged to smash target camera 0');
  e1.x = e1.lureTarget.x;
  e1.z = e1.lureTarget.z;
  let smashedCam = -1;
  ai.stepEntitiesAI({
    entities: [e1],
    players: {},
    doors: st.doors,
    dt: 0.05,
    onCameraSmash: ({ camIdx }) => { smashedCam = camIdx; },
  });
  assert.strictEqual(smashedCam, 0, 'First animatronic arriving at 2nd-lure camera must punch and destroy it');

  // Verify closed security door blocks walking & breaks permanently on 2nd timed breach (3-7s random)
  const secDoor = st.doors.sec_0;
  secDoor.open = false;
  secDoor.breachCount = 0;
  secDoor.maxBreaches = 2;
  secDoor.breachHp = 1;
  secDoor.breachDuration = 0;
  secDoor.broken = false;
  const walkFlags = gs.buildDoorWalkFlags(st.doors);
  assert.strictEqual(cfg.isWalkableTile(secDoor.col, secDoor.row, walkFlags, false), false, 'Closed security door must block walkability');

  const breacher = ai.createEntityState('gaudieri');
  let lastBreach = null;
  let bangCount = 0;
  for (let b = 1; b <= 2; b++) {
    secDoor.open = false;
    secDoor.breachHp = 1;
    secDoor.breachDuration = 0;
    breacher.x = secDoor.x;
    breacher.z = secDoor.z;
    breacher.doorBreachCd = 0;
    let sawMidHp = false;
    for (let tick = 0; tick < 120 && !secDoor.open; tick++) {
      ai.stepEntitiesAI({
        entities: [breacher],
        players: {},
        doors: st.doors,
        dt: 0.08,
        onDoorBang: () => { bangCount++; },
        onDoorBreach: (info) => { lastBreach = info; },
      });
      if (!secDoor.open && secDoor.breachHp > 0 && secDoor.breachHp < 1) {
        sawMidHp = true;
        assert.ok(
          secDoor.breachDuration >= 3 && secDoor.breachDuration <= 7,
          `Door breachDuration must be between 3 and 7s, got ${secDoor.breachDuration}`
        );
      }
    }
    assert.ok(sawMidHp, `Door breach #${b} must visibly drain breachHp over 3-7 seconds`);
    assert.strictEqual(secDoor.breachCount, b, `Door breachCount must be ${b} after breach #${b}`);
  }
  assert.ok(bangCount >= 2, 'Animatronic must emit periodic door bangs while breaching');
  assert.strictEqual(secDoor.broken, true, 'Door must break permanently after 2nd breach');
  assert.strictEqual(lastBreach?.broken, true, 'onDoorBreach must emit broken=true on 2nd breach');

  // 2. Verify Per-Account Isolated Server Folders + Full Profile Persistence + Racing & Horror Event Relays
  try {
    let accAId = '';
    let accBId = '';
    const srv1 = createCalvanicoServer({ persistPath: persistFile });
    await new Promise((res) => srv1.httpServer.listen(0, '127.0.0.1', res));
    const port1 = srv1.httpServer.address().port;
    const base1 = `http://127.0.0.1:${port1}`;

    try {
      const regA = await httpJson('POST', `${base1}/api/auth/register`, {
        username: 'pilota_alfa',
        password: 'passwordAlfa123',
        displayName: 'PilotaAlfa',
      });
      const regB = await httpJson('POST', `${base1}/api/auth/register`, {
        username: 'pilota_beta',
        password: 'passwordBeta123',
        displayName: 'PilotaBeta',
      });
      assert.strictEqual(regA.status, 201);
      assert.strictEqual(regB.status, 201);
      accAId = regA.json.account.accountId;
      accBId = regB.json.account.accountId;

      const wsA = await connectClient(port1);
      const wsB = await connectClient(port1);
      wsA.sendJson({ type: 'REGISTER', accountId: accAId, sessionToken: regA.json.sessionToken, name: 'PilotaAlfa' });
      await wsA.waitFor((m) => m.type === 'REGISTERED');
      wsB.sendJson({ type: 'REGISTER', accountId: accBId, sessionToken: regB.json.sessionToken, name: 'PilotaBeta' });
      await wsB.waitFor((m) => m.type === 'REGISTERED');

      // Save full profile data for Account A & distinct data for Account B via SAVE_ACCOUNT_PROFILE
      wsA.sendJson({
        type: 'SAVE_ACCOUNT_PROFILE',
        profileData: {
          skin: 'swat',
          custom: { hat: 'crown', glasses: 'visor', back: 'cape', aura: 'fire', color: 'gold' },
          liveries: { weapon1: 'gold_luxury', weapon2: 'neon_cyber', utility: 'crimson_fury', item: 'default' },
          activePresetIdx: 2,
          arsenalPresets: [
            { name: 'Assalto', loadout: { weapons: ['shotgun', 'smg'], utility: 'flashbang', item: 'adrenaline' } },
            { name: 'Stealth', loadout: { weapons: ['bow', 'dagger'], utility: 'decoy', item: 'energy_drink' } },
            { name: 'BossKiller', loadout: { weapons: ['rpg', 'auto_shotgun'], utility: 'emp', item: 'medkit_bag' } },
          ],
          clearedNights: [1, 2, 3],
          groupCleared: { 'ACC_TEAM': [1, 2] },
          carConfig: { paint: 'ember', wheel: 'turbine', interior: 'alcantara', power: 'hyper_hybrid', aero: 'time_attack' },
        },
      });
      await wsA.waitFor((m) => m.type === 'ACCOUNT_PROFILE_SAVED');

      wsB.sendJson({
        type: 'SAVE_ACCOUNT_PROFILE',
        profileData: {
          skin: 'medic',
          clearedNights: [1],
          carConfig: { paint: 'bone', wheel: 'mesh', interior: 'leather', power: 'v8_track', aero: 'gt_wing' },
        },
      });
      await wsB.waitFor((m) => m.type === 'ACCOUNT_PROFILE_SAVED');

      // Verify separate isolated folders exist on disk under accounts/<accountId>/profile.json
      const folderA = path.join(accountsRoot, accAId, 'profile.json');
      const folderB = path.join(accountsRoot, accBId, 'profile.json');
      assert.ok(fs.existsSync(folderA), 'Account A must have its own isolated server folder profile.json');
      assert.ok(fs.existsSync(folderB), 'Account B must have its own isolated server folder profile.json');
      const savedA = JSON.parse(fs.readFileSync(folderA, 'utf8'));
      const savedB = JSON.parse(fs.readFileSync(folderB, 'utf8'));
      assert.strictEqual(savedA.profileData.activePresetIdx, 2);
      assert.strictEqual(savedA.profileData.carConfig.paint, 'ember');
      assert.strictEqual(savedB.profileData.carConfig.paint, 'bone');

      // Verify Calvanico GP mode settings, UPDATE_CAR_CONFIG, and racing/horror relays
      wsB.sendJson({ type: 'JOIN_ROOM', roomId: accAId });
      await wsB.waitFor((m) => m.type === 'JOINED_ROOM');
      wsA.sendJson({ type: 'SET_SETTINGS', mode: 'racing', raceTrack: 'vanta_autodromo', raceLaps: 4 });
      const raceLobby = await wsB.waitFor((m) => m.type === 'LOBBY_STATE' && m.settings.mode === 'racing');
      assert.strictEqual(raceLobby.settings.raceTrack, 'vanta_autodromo');
      assert.strictEqual(raceLobby.settings.raceLaps, 4);

      wsB.sendJson({ type: 'TOGGLE_READY', ready: true });
      await wsA.waitFor((m) => m.type === 'LOBBY_STATE' && m.members.find((x) => x.code === accBId)?.ready);
      wsA.sendJson({ type: 'START_GAME', initState: { mode: 'racing', trackId: 'vanta_autodromo', laps: 4, racers: [] } });
      await wsB.waitFor((m) => m.type === 'START_GAME');

      wsA.sendJson({ type: 'RACE_TICK', racers: [{ id: accAId, x: 10, z: 20 }] });
      const rt = await wsB.waitFor((m) => m.type === 'RACE_TICK');
      assert.strictEqual(rt.racers[0].id, accAId);

      wsA.sendJson({ type: 'CCTV_CAM_EVENT', phase: 'smashed', camIdx: 0, entityName: 'Prof. Gaudieri' });
      const camEv = await wsB.waitFor((m) => m.type === 'CCTV_CAM_EVENT');
      assert.strictEqual(camEv.phase, 'smashed');

      wsA.sendJson({ type: 'DOOR_BREACH_EVENT', doorId: 'sec_0', breachCount: 3, broken: true });
      const dbEv = await wsB.waitFor((m) => m.type === 'DOOR_BREACH_EVENT');
      assert.strictEqual(dbEv.broken, true);

      wsA.close();
      wsB.close();
    } finally {
      await srv1.close();
    }

    // 3. Restart server -> verify Account A's isolated folder restores presets, liveries, nights & VANTA R config!
    const srv2 = createCalvanicoServer({ persistPath: persistFile });
    await new Promise((res) => srv2.httpServer.listen(0, '127.0.0.1', res));
    const port2 = srv2.httpServer.address().port;
    const base2 = `http://127.0.0.1:${port2}`;
    try {
      const loginA2 = await httpJson('POST', `${base2}/api/auth/login`, {
        username: 'pilota_alfa',
        password: 'passwordAlfa123',
      });
      assert.strictEqual(loginA2.status, 200);
      const pd = loginA2.json.account.profileData;
      assert.strictEqual(pd.skin, 'swat');
      assert.strictEqual(pd.activePresetIdx, 2);
      assert.strictEqual(pd.arsenalPresets[2].name, 'BossKiller');
      assert.strictEqual(pd.liveries.weapon1, 'gold_luxury');
      assert.deepStrictEqual(pd.clearedNights, [1, 2, 3]);
      assert.strictEqual(pd.carConfig.paint, 'ember');

      const wsA2 = await connectClient(port2);
      wsA2.sendJson({ type: 'REGISTER', accountId: accAId, sessionToken: loginA2.json.sessionToken, name: 'PilotaAlfa' });
      const reg2 = await wsA2.waitFor((m) => m.type === 'REGISTERED');
      assert.strictEqual(reg2.profileData.carConfig.paint, 'ember', 'REGISTERED must hydrate carConfig from isolated account folder');
      assert.strictEqual(reg2.profileData.liveries.weapon1, 'gold_luxury', 'REGISTERED must hydrate liveries from isolated account folder');
      wsA2.close();
    } finally {
      await srv2.close();
    }

    console.log('✓ Per-account isolated server folders, full persistence across restart, CCTV smash, 3-breach doors & Calvanico GP relay tests passed');
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}

async function testRacingUpgradeAndVerifiedAdmin() {
  const os = require('os');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'calv_admin_gp_'));
  const persistFile = path.join(tmpDir, 'social_db.json');
  const accountsRoot = path.join(tmpDir, 'accounts');

  // Verify config exports: 14 emotes with music, 5 progressive tracks with branches, 4 racing difficulties
  const cfgMod = await import(pathToFileURL(path.join(__dirname, '..', 'public', 'js', 'config.js')).href);
  assert.strictEqual(cfgMod.LOBBY_EMOTES.length, 14, 'Must have 14 lobby emotes/dances');
  const audioSrc = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'audio.js'), 'utf8');
  for (const e of cfgMod.LOBBY_EMOTES) {
    assert.ok(e.duration > 0 && e.bpm > 0, `Emote ${e.id} needs duration and bpm`);
    assert.ok(e.music && audioSrc.includes(`  ${e.music}: {`), `Emote ${e.id} music style "${e.music}" must exist in audio.js`);
  }
  assert.strictEqual(new Set(cfgMod.LOBBY_EMOTES.map((e) => e.id)).size, cfgMod.LOBBY_EMOTES.length, 'Emote ids must be unique');
  assert.ok(cfgMod.LOBBY_EMOTES.every((e) => e.name && e.short && e.desc), 'All lobby emotes must have name, short, and desc');
  assert.strictEqual(cfgMod.RACE_TRACKS.length, 5, 'Must have 5 progressive Calvanico GP tracks');
  assert.ok(cfgMod.RACE_TRACKS.every((t) => Array.isArray(t.branches) && t.branches.length >= 1), 'Each GP track must include split alternate road branches');
  assert.ok(cfgMod.RACE_DIFFICULTIES.easy && cfgMod.RACE_DIFFICULTIES.nightmare, 'Must export racing difficulty presets');

  // Verify 6 balanced engines & 6 balanced wheels with real trade-offs (no single maxed-out option) and zero prices
  assert.strictEqual(cfgMod.VANTA_POWER_TIERS.length, 6, 'Must have 6 balanced engines');
  assert.strictEqual(cfgMod.VANTA_WHEELS.length, 6, 'Must have 6 balanced wheel types');
  const v12Stats = cfgMod.computeCarStats({ paint: 'crimson', wheel: 'split_y', interior: 'carbon', power: 'v12_topspeed', aero: 'street' });
  const evStats = cfgMod.computeCarStats({ paint: 'crimson', wheel: 'turbine', interior: 'carbon', power: 'electric_torque', aero: 'gt_wing' });
  const meshStats = cfgMod.computeCarStats({ paint: 'crimson', wheel: 'mesh', interior: 'carbon', power: 'v8_track', aero: 'time_attack' });
  assert.strictEqual(v12Stats.totalPrice, 0, 'Garage prices must be removed (totalPrice === 0)');
  assert.strictEqual(evStats.totalPrice, 0, 'Garage prices must be removed for all builds');
  assert.ok(v12Stats.speedMult > evStats.speedMult, 'V12 must beat EV on top speed');
  assert.ok(evStats.accelMult > v12Stats.accelMult, 'EV must beat V12 on acceleration (real trade-off)');
  assert.ok(meshStats.gripMult > evStats.gripMult, 'Mesh slick + Time Attack must beat Turbine on grip');
  assert.ok(evStats.accelMult > meshStats.accelMult, 'Turbine + EV must beat heavy grip setup on acceleration');

  // Verify buildRaceInitState supports 0 bots and friendlyFire toggle
  const zeroBotInit = cfgMod.buildRaceInitState({
    members: [{ code: 'P1', name: 'Pilota1', carConfig: { paint: 'crimson', wheel: 'rally_deep', interior: 'carbon', power: 'rotary_drift', aero: 'gt_wing' } }],
    settings: {
      raceTrack: 'amalfi_coast',
      raceLaps: 3,
      raceDifficulty: 'hard',
      raceActiveEntities: [],
      friendlyFire: false,
    },
  });
  assert.strictEqual(zeroBotInit.trackId, 'amalfi_coast');
  assert.strictEqual(zeroBotInit.racers.length, 1, '0-bot race must spawn ONLY human racers');
  assert.strictEqual(zeroBotInit.racers[0].carConfig.power, 'rotary_drift');
  assert.strictEqual(zeroBotInit.racers[0].carConfig.wheel, 'rally_deep');
  assert.strictEqual(zeroBotInit.activeRaceEntities.length, 0, '0-bot race must have 0 active animatronics');
  assert.strictEqual(zeroBotInit.friendlyFire, false, 'Ghost mode friendlyFire=false must propagate to race init');

  // Deterministic verifier simulating cryptographic Firebase ID token validation
  const mockVerifyFirebaseIdToken = async (tok) => {
    if (tok === 'VALID_ADMIN_TOKEN_RICCARDO_1234567890') {
      return { uid: 'FB_RICCARDO_ADMIN', email: 'riccardonicchi27@gmail.com', email_verified: true };
    }
    if (tok === 'UNVERIFIED_ADMIN_TOKEN_1234567890') {
      return { uid: 'FB_UNVERIFIED', email: 'riccardonicchi27@gmail.com', email_verified: false };
    }
    if (tok === 'OTHER_USER_TOKEN_1234567890') {
      return { uid: 'FB_OTHER_USER', email: 'someoneelse@gmail.com', email_verified: true };
    }
    return null;
  };

  try {
    const srv = createCalvanicoServer({
      persistPath: persistFile,
      verifyFirebaseIdToken: mockVerifyFirebaseIdToken,
    });
    await new Promise((res) => srv.httpServer.listen(0, '127.0.0.1', res));
    const port = srv.httpServer.address().port;
    const base = `http://127.0.0.1:${port}`;

    try {
      // 1. Register a regular local account (victim to be inspected, edited, then deleted by verified admin)
      const regTarget = await httpJson('POST', `${base}/api/auth/register`, {
        username: 'utente_normale',
        password: 'passwordTest123',
        displayName: 'UtenteNormale',
      });
      assert.strictEqual(regTarget.status, 201);
      const targetUid = regTarget.json.account.accountId;

      const wsNormal = await connectClient(port);
      wsNormal.sendJson({
        type: 'REGISTER',
        accountId: targetUid,
        sessionToken: regTarget.json.sessionToken,
        name: 'UtenteNormale',
        isAdmin: true, // Spoofed client flag — MUST be ignored!
      });
      const regNormal = await wsNormal.waitFor((m) => m.type === 'REGISTERED');
      assert.strictEqual(regNormal.isAdmin, false, 'Regular user must NEVER get admin even if spoofing isAdmin=true');

      // 2. Test Racing GP settings with all 5 tracks, raceDifficulty, 0 bots, and friendlyFire=false
      wsNormal.sendJson({
        type: 'SET_SETTINGS',
        mode: 'racing',
        raceTrack: 'calvanico_nightmare_gp',
        raceDifficulty: 'nightmare',
        raceActiveEntities: [],
        friendlyFire: false,
      });
      const gpLobby = await wsNormal.waitFor(
        (m) => m.type === 'LOBBY_STATE' && m.settings.raceTrack === 'calvanico_nightmare_gp'
      );
      assert.strictEqual(gpLobby.settings.raceDifficulty, 'nightmare');
      assert.deepStrictEqual(gpLobby.settings.raceActiveEntities, [], 'Server must accept 0 racing bots ([])');
      assert.strictEqual(gpLobby.settings.friendlyFire, false);

      // 2b. Verify ALL 5 real bots (including votozero & neko) are accepted by server SET_SETTINGS
      const all5Bots = ['gaudieri', 'votozero', 'ziobenni', 'neko', 'diva'];
      wsNormal.sendJson({
        type: 'SET_SETTINGS',
        raceActiveEntities: all5Bots,
      });
      const gpLobbyAll5 = await wsNormal.waitFor(
        (m) => m.type === 'LOBBY_STATE' && m.settings.raceActiveEntities.length === 5
      );
      assert.deepStrictEqual(gpLobbyAll5.settings.raceActiveEntities, all5Bots, 'Server must accept all 5 GP bots including votozero & neko');

      // 2c. Verify enlarged tracks, new racing items (max-2 pool), and nerfed infinite melee weapons
      const cfgUrl2 = pathToFileURL(path.join(__dirname, '..', 'public', 'js', 'config.js')).href;
      const cfg2 = await import(cfgUrl2);
      assert.strictEqual(cfg2.RACE_TRACKS.length, 5, 'Must define 5 GP tracks');
      for (const tr of cfg2.RACE_TRACKS) {
        assert.ok(tr.roadWidth >= 24, `Track ${tr.id} roadWidth must be >= 24m, got ${tr.roadWidth}`);
      }
      assert.ok(cfg2.RACE_ITEMS.oil_slick && cfg2.RACE_ITEMS.shock_wave && cfg2.RACE_ITEMS.nitro_refill, 'New GP items must exist');
      assert.strictEqual(cfg2.RACE_ITEMS.triple_manhole, undefined, 'triple_manhole must be removed for 2-slot balance');
      assert.ok(cfg2.RACE_ITEMS.blue_shell, 'Blue Shell catch-up item must exist');
      // Progress & wardrobe persistence: Night 6 must survive every sanitizer, jacket/pants/shoes too
      const lobbyUi = await import(pathToFileURL(path.join(__dirname, '..', 'public', 'js', 'lobby_ui.js')).href);
      assert.strictEqual(cfg2.MAX_NIGHT_NUMBER, 6, 'MAX_NIGHT_NUMBER must cover Night 6');
      assert.deepStrictEqual(lobbyUi.sanitizeClearedNights([6, 1, 7, 0, 'x', 6]), [1, 6], 'Night 6 progress must be kept, invalid nights dropped');
      const jacketId = cfg2.COSMETIC_JACKETS[1].id;
      const merged = lobbyUi.sanitizeCustom({ ...{ jacket: jacketId, pants: cfg2.COSMETIC_PANTS[1].id }, ...{ hat: 'default', color: 'default' } });
      assert.strictEqual(merged.jacket, jacketId, 'Jacket must survive a cloud custom merge');
      assert.strictEqual(merged.pants, cfg2.COSMETIC_PANTS[1].id, 'Pants must survive a cloud custom merge');
      assert.ok(cfg2.WEAPONS.bat.damage <= 40 && cfg2.WEAPONS.dagger.damage <= 28, 'Infinite melee weapons must be rebalanced');

      // 3. Regular user attempting admin commands MUST get ADMIN_ERROR
      wsNormal.sendJson({ type: 'ADMIN_LIST_ACCOUNTS' });
      const errList = await wsNormal.waitFor((m) => m.type === 'ADMIN_ERROR');
      assert.ok(errList.reason.toLowerCase().includes('negato'));

      wsNormal.sendJson({ type: 'ADMIN_BROADCAST', text: 'Hack attempt' });
      await wsNormal.waitFor((m) => m.type === 'ADMIN_ERROR');

      // 4. Unverified admin email & other Google email MUST NOT get admin
      const wsUnverified = await connectClient(port);
      wsUnverified.sendJson({
        type: 'REGISTER',
        accountId: 'FB_UNVERIFIED',
        firebaseIdToken: 'UNVERIFIED_ADMIN_TOKEN_1234567890',
        name: 'FakeAdmin',
      });
      const regUnv = await wsUnverified.waitFor((m) => m.type === 'REGISTERED');
      assert.strictEqual(regUnv.isAdmin, false, 'Unverified email token must NEVER receive admin privileges');

      const wsOther = await connectClient(port);
      wsOther.sendJson({
        type: 'REGISTER',
        accountId: 'FB_OTHER_USER',
        firebaseIdToken: 'OTHER_USER_TOKEN_1234567890',
        name: 'OtherGoogle',
      });
      const regOther = await wsOther.waitFor((m) => m.type === 'REGISTERED');
      assert.strictEqual(regOther.isAdmin, false, 'Different Google email must NEVER receive admin privileges');

      // 5. Verified Admin (riccardonicchi27@gmail.com) connects with valid signed token
      const wsAdmin = await connectClient(port);
      wsAdmin.sendJson({
        type: 'REGISTER',
        accountId: 'FB_RICCARDO_ADMIN',
        firebaseIdToken: 'VALID_ADMIN_TOKEN_RICCARDO_1234567890',
        name: 'RiccardoAdmin',
      });
      const regAdmin = await wsAdmin.waitFor((m) => m.type === 'REGISTERED');
      assert.strictEqual(regAdmin.isAdmin, true, 'Verified riccardonicchi27@gmail.com must receive isAdmin=true');

      // Admin automatically sees ALL online/registered players in SOCIAL_SYNC friends!
      const adminSocial = await wsAdmin.waitFor((m) => m.type === 'SOCIAL_SYNC');
      assert.ok(
        adminSocial.friends.some((f) => f.code === targetUid && f.online === true),
        'Admin must automatically be friends with and see every online player'
      );

      // Admin can invite anyone without prior friend request
      wsAdmin.sendJson({ type: 'INVITE', toCode: targetUid });
      const invReceived = await wsNormal.waitFor((m) => m.type === 'INVITE');
      assert.strictEqual(invReceived.fromCode, 'FB_RICCARDO_ADMIN');

      // Admin global broadcast reaches EVERY online socket!
      wsAdmin.sendJson({ type: 'ADMIN_BROADCAST', text: 'Torneo Calvanico GP tra 2 minuti!' });
      const bAdmin = await wsAdmin.waitFor((m) => m.type === 'ADMIN_BROADCAST');
      const bNormal = await wsNormal.waitFor((m) => m.type === 'ADMIN_BROADCAST');
      const bOther = await wsOther.waitFor((m) => m.type === 'ADMIN_BROADCAST');
      assert.strictEqual(bAdmin.text, 'Torneo Calvanico GP tra 2 minuti!');
      assert.strictEqual(bNormal.text, 'Torneo Calvanico GP tra 2 minuti!');
      assert.strictEqual(bOther.text, 'Torneo Calvanico GP tra 2 minuti!');

      // Admin lists & edits target account profile live
      wsAdmin.sendJson({ type: 'ADMIN_LIST_ACCOUNTS' });
      const accList = await wsAdmin.waitFor((m) => m.type === 'ADMIN_ACCOUNTS_LIST');
      assert.ok(accList.accounts.some((a) => a.code === targetUid), 'Admin list must include registered accounts');

      wsAdmin.sendJson({
        type: 'ADMIN_UPDATE_ACCOUNT',
        targetCode: targetUid,
        name: 'UtenteModificato',
        skin: 'swat',
        clearedNights: [1, 2, 3, 4],
      });
      const updAck = await wsAdmin.waitFor((m) => m.type === 'ADMIN_ACCOUNT_UPDATED');
      assert.strictEqual(updAck.name, 'UtenteModificato');
      const liveMod = await wsNormal.waitFor((m) => m.type === 'ADMIN_PROFILE_MODIFIED');
      assert.strictEqual(liveMod.name, 'UtenteModificato');
      assert.deepStrictEqual(liveMod.profileData.clearedNights, [1, 2, 3, 4]);

      // Admin cannot delete own admin account
      wsAdmin.sendJson({ type: 'ADMIN_DELETE_ACCOUNT', targetCode: 'FB_RICCARDO_ADMIN' });
      await wsAdmin.waitFor((m) => m.type === 'ADMIN_ERROR');

      // Admin deletes target account -> isolated folder deleted & online client disconnected!
      const targetFolder = path.join(accountsRoot, targetUid);
      assert.ok(fs.existsSync(targetFolder), 'Target account folder must exist before admin delete');
      wsAdmin.sendJson({ type: 'ADMIN_DELETE_ACCOUNT', targetCode: targetUid });
      const delNotice = await wsNormal.waitFor((m) => m.type === 'ACCOUNT_DELETED_BY_ADMIN');
      assert.ok(delNotice.reason);
      const delAck = await wsAdmin.waitFor((m) => m.type === 'ADMIN_ACCOUNT_DELETED');
      assert.strictEqual(delAck.code, targetUid);
      assert.strictEqual(fs.existsSync(targetFolder), false, 'Admin delete must remove target isolated account folder');

      wsAdmin.close();
      wsOther.close();
      wsUnverified.close();
      wsNormal.close();
    } finally {
      await srv.close();
    }
    console.log('✓ Calvanico GP 5 tracks / 0-bot / friendly-fire & Verified Admin (auth, auto-friends, CRUD, broadcast, rejection) tests passed');
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}

async function testPermanentSessionAndGoogleEmailLinking() {
  const os = require('os');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'calvanico-perm-auth-'));
  const persistFile = path.join(tmpDir, 'social.json');

  const extractSessionCookie = (headers) => {
    const raw = headers && headers['set-cookie'];
    const arr = Array.isArray(raw) ? raw : raw ? [raw] : [];
    const found = arr.find((c) => c.startsWith('fnc_session='));
    assert.ok(found, `Expected fnc_session Set-Cookie header, got: ${JSON.stringify(arr)}`);
    return {
      rawHeader: found,
      cookiePair: found.split(';')[0],
    };
  };

  const mockVerifyFirebaseIdToken = async (tok) => {
    if (tok === 'EMANUELE_VERIFIED_GOOGLE_TOKEN_1234567890') {
      return { uid: 'FB_EMANUELE_UID', email: 'Emanuele.Orlandi@gmail.com', email_verified: true };
    }
    if (tok === 'EMANUELE_UNVERIFIED_GOOGLE_TOKEN_1234567890') {
      return { uid: 'FB_UNVERIFIED_SPOOF', email: 'emanuele.orlandi@gmail.com', email_verified: false };
    }
    if (tok === 'NUOVO_GOOGLE_USER_TOKEN_1234567890') {
      return { uid: 'FB_GIULIA_UID', email: 'giulia.rossi@gmail.com', email_verified: true };
    }
    return null;
  };

  try {
    let emanueleAccountId = '';
    let emanueleCookie = '';
    let giuliaAccountId = '';

    // PHASE 1: Register with Email + Password, verify persistent HttpOnly cookie
    {
      const srv1 = createCalvanicoServer({
        persistPath: persistFile,
        verifyFirebaseIdToken: mockVerifyFirebaseIdToken,
      });
      await new Promise((res) => srv1.httpServer.listen(0, '127.0.0.1', res));
      const base = `http://127.0.0.1:${srv1.httpServer.address().port}`;
      try {
        const reg = await httpJson('POST', `${base}/api/auth/register`, {
          email: 'emanuele.orlandi@gmail.com',
          password: 'PasswordSicura99',
          displayName: 'EmanueleO',
          clearedNights: [1, 2],
        });
        assert.strictEqual(reg.status, 201, `Expected 201 on email register, got ${reg.status}: ${reg.text}`);
        assert.strictEqual(reg.json.account.email, 'emanuele.orlandi@gmail.com');
        assert.strictEqual(reg.json.account.hasPassword, true);
        assert.strictEqual(reg.json.account.hasGoogle, false);
        emanueleAccountId = reg.json.account.accountId;

        const ck = extractSessionCookie(reg.headers);
        assert.ok(ck.rawHeader.includes('HttpOnly'), 'Session cookie must be HttpOnly');
        assert.ok(ck.rawHeader.includes('Max-Age=315360000'), 'Session cookie must be permanent (10 years)');
        emanueleCookie = ck.cookiePair;
      } finally {
        await srv1.close();
      }
    }

    // PHASE 2: Restart server — permanent session cookie MUST still work without expiring!
    {
      const srv2 = createCalvanicoServer({
        persistPath: persistFile,
        verifyFirebaseIdToken: mockVerifyFirebaseIdToken,
      });
      await new Promise((res) => srv2.httpServer.listen(0, '127.0.0.1', res));
      const base = `http://127.0.0.1:${srv2.httpServer.address().port}`;
      try {
        const me = await httpJson('GET', `${base}/api/auth/me`, null, { Cookie: emanueleCookie });
        assert.strictEqual(me.status, 200, `Session must survive server restart without expiring, got ${me.status}`);
        assert.strictEqual(me.json.account.accountId, emanueleAccountId);
        assert.strictEqual(me.json.account.name, 'EmanueleO');
        assert.deepStrictEqual(me.json.account.profileData.clearedNights, [1, 2]);
        assert.ok(me.json.sessionToken && me.json.sessionToken.startsWith('sess_'));

        // Unverified Google token with same email MUST NOT link to Emanuele's account and must require password setup!
        const spoofRes = await httpJson('POST', `${base}/api/auth/google`, {
          firebaseIdToken: 'EMANUELE_UNVERIFIED_GOOGLE_TOKEN_1234567890',
          mode: 'login',
        });
        assert.strictEqual(spoofRes.status, 200);
        assert.strictEqual(spoofRes.json.needsPasswordSetup, true, 'First-time Google login must require mandatory password setup');
        assert.strictEqual(spoofRes.json.sessionToken, undefined, 'No session token may be issued before mandatory password is set');
        assert.notStrictEqual(
          spoofRes.json.accountId,
          emanueleAccountId,
          'Unverified Google email must NEVER auto-link into an existing Email+Password account'
        );

        // Verified Google login with SAME email MUST automatically link into Emanuele's EXACT existing account (already has password -> NO password prompt)!
        const googleLinkRes = await httpJson('POST', `${base}/api/auth/google`, {
          firebaseIdToken: 'EMANUELE_VERIFIED_GOOGLE_TOKEN_1234567890',
          mode: 'login',
        });
        assert.strictEqual(googleLinkRes.status, 200);
        assert.strictEqual(googleLinkRes.json.needsPasswordSetup, undefined, 'Existing account with password must NOT be asked for password on Google login');
        assert.strictEqual(googleLinkRes.json.linkedExisting, true, 'Must flag linkedExisting=true');
        assert.strictEqual(googleLinkRes.json.account.accountId, emanueleAccountId, 'Must enter the exact existing accountId');
        assert.strictEqual(googleLinkRes.json.account.name, 'EmanueleO', 'Must preserve original nickname');
        assert.deepStrictEqual(googleLinkRes.json.account.profileData.clearedNights, [1, 2], 'Must preserve progress');
        assert.strictEqual(googleLinkRes.json.account.hasPassword, true, 'Must keep password login enabled');
        assert.strictEqual(googleLinkRes.json.account.hasGoogle, true, 'Must now have Google linked');

        // Afterwards, BOTH Email+Password login AND Google login work and land in the exact same account!
        const passLogin = await httpJson('POST', `${base}/api/auth/login`, {
          identifier: 'emanuele.orlandi@gmail.com',
          password: 'PasswordSicura99',
        });
        assert.strictEqual(passLogin.status, 200);
        assert.strictEqual(passLogin.json.account.accountId, emanueleAccountId);

        const googleAgain = await httpJson('POST', `${base}/api/auth/google`, {
          firebaseIdToken: 'EMANUELE_VERIFIED_GOOGLE_TOKEN_1234567890',
          mode: 'login',
        });
        assert.strictEqual(googleAgain.status, 200);
        assert.strictEqual(googleAgain.json.needsPasswordSetup, undefined);
        assert.strictEqual(googleAgain.json.account.accountId, emanueleAccountId);

        // PHASE 3: Brand-new user clicks "Continua con Google" (even on LOGIN tab!) -> MANDATORY password setup!
        const gLoginFirst = await httpJson('POST', `${base}/api/auth/google`, {
          firebaseIdToken: 'NUOVO_GOOGLE_USER_TOKEN_1234567890',
          mode: 'login',
        });
        assert.strictEqual(gLoginFirst.status, 200);
        assert.strictEqual(gLoginFirst.json.needsPasswordSetup, true, 'First Google login without password MUST require password setup');
        assert.strictEqual(gLoginFirst.json.sessionToken, undefined, 'Must not issue session before password setup');
        assert.strictEqual(gLoginFirst.json.email, 'giulia.rossi@gmail.com');

        const gSignupStep2 = await httpJson('POST', `${base}/api/auth/google/complete`, {
          firebaseIdToken: 'NUOVO_GOOGLE_USER_TOKEN_1234567890',
          displayName: 'GiuliaR',
          password: 'GiuliaPass2026!',
        });
        assert.strictEqual(gSignupStep2.status, 201);
        assert.strictEqual(gSignupStep2.json.account.hasGoogle, true);
        assert.strictEqual(gSignupStep2.json.account.hasPassword, true);
        assert.strictEqual(gSignupStep2.json.account.email, 'giulia.rossi@gmail.com');
        giuliaAccountId = gSignupStep2.json.account.accountId;

        // Giulia can now sign in with Email + Password OR with Google (without being asked for password again)!
        const giuliaPassLogin = await httpJson('POST', `${base}/api/auth/login`, {
          identifier: 'giulia.rossi@gmail.com',
          password: 'GiuliaPass2026!',
        });
        assert.strictEqual(giuliaPassLogin.status, 200);
        assert.strictEqual(giuliaPassLogin.json.account.accountId, giuliaAccountId);

        const giuliaGoogleLogin = await httpJson('POST', `${base}/api/auth/google`, {
          firebaseIdToken: 'NUOVO_GOOGLE_USER_TOKEN_1234567890',
          mode: 'login',
        });
        assert.strictEqual(giuliaGoogleLogin.status, 200);
        assert.strictEqual(giuliaGoogleLogin.json.needsPasswordSetup, undefined, 'Returning Google user with saved password must NOT be asked again');
        assert.strictEqual(giuliaGoogleLogin.json.account.accountId, giuliaAccountId);

        // PHASE 3b: Automated Firebase Password Reset Sync (/api/auth/sync-firebase-password)
        const badSync = await httpJson('POST', `${base}/api/auth/sync-firebase-password`, {
          firebaseIdToken: 'INVALID_FAKE_TOKEN',
          password: 'ResetPassword99!',
        });
        assert.strictEqual(badSync.status, 401, 'Invalid Firebase token must be rejected on password sync');

        const goodSync = await httpJson('POST', `${base}/api/auth/sync-firebase-password`, {
          firebaseIdToken: 'NUOVO_GOOGLE_USER_TOKEN_1234567890',
          password: 'GiuliaReset2027!',
        });
        assert.strictEqual(goodSync.status, 200, 'Verified Firebase token must sync reset password cleanly');
        assert.strictEqual(goodSync.json.account.accountId, giuliaAccountId);

        const oldPassBlocked = await httpJson('POST', `${base}/api/auth/login`, {
          identifier: 'giulia.rossi@gmail.com',
          password: 'GiuliaPass2026!',
        });
        assert.strictEqual(oldPassBlocked.status, 401, 'Old password must stop working after Firebase reset sync');

        const newPassWorks = await httpJson('POST', `${base}/api/auth/login`, {
          identifier: 'giulia.rossi@gmail.com',
          password: 'GiuliaReset2027!',
        });
        assert.strictEqual(newPassWorks.status, 200, 'New password from Firebase reset must work immediately');
        assert.strictEqual(newPassWorks.json.account.accountId, giuliaAccountId);

        // PHASE 4: CSRF check on cookie-authenticated POST + explicit Logout revocation
        const csrfBlocked = await httpJson(
          'POST',
          `${base}/api/auth/password`,
          { currentPassword: 'PasswordSicura99', newPassword: 'NewPassword77!' },
          { Cookie: emanueleCookie }
        );
        assert.strictEqual(csrfBlocked.status, 403, 'Cookie POST without CSRF header/origin must be rejected with 403');

        const csrfAllowed = await httpJson(
          'POST',
          `${base}/api/auth/password`,
          { currentPassword: 'PasswordSicura99', newPassword: 'NewPassword77!' },
          { Cookie: emanueleCookie, 'X-Requested-With': 'FNC-Auth' }
        );
        assert.strictEqual(csrfAllowed.status, 200, 'Cookie POST with X-Requested-With must succeed');

        const logoutRes = await httpJson('POST', `${base}/api/auth/logout`, {}, {
          Cookie: emanueleCookie,
          'X-Requested-With': 'FNC-Auth',
        });
        assert.strictEqual(logoutRes.status, 200);
        const clearedCk = extractSessionCookie(logoutRes.headers);
        assert.ok(clearedCk.rawHeader.includes('Max-Age=0'), 'Logout must clear fnc_session cookie');

        const afterLogout = await httpJson('GET', `${base}/api/auth/me`, null, { Cookie: emanueleCookie });
        assert.strictEqual(afterLogout.status, 401, 'Revoked session cookie must be rejected after explicit logout');

        // PHASE 5: Verify scoped CORS (allows *.github.io, blocks untrusted origins) & public Firebase config file
        const corsAllowed = await httpJson('OPTIONS', `${base}/api/auth/google`, null, {
          Origin: 'https://calvanico.github.io',
        });
        assert.strictEqual(corsAllowed.status, 204);
        assert.strictEqual(corsAllowed.headers['access-control-allow-origin'], 'https://calvanico.github.io');
        assert.strictEqual(corsAllowed.headers['access-control-allow-credentials'], 'true');

        const corsBlocked = await httpJson('OPTIONS', `${base}/api/auth/google`, null, {
          Origin: 'https://evil-untrusted.example',
        });
        assert.strictEqual(corsBlocked.status, 204);
        assert.strictEqual(corsBlocked.headers['access-control-allow-origin'], undefined);

        const pubFbCfgPath = path.join(__dirname, '..', 'public', 'firebase-applet-config.json');
        assert.ok(fs.existsSync(pubFbCfgPath), 'public/firebase-applet-config.json must exist for GitHub Pages Google login');
        const pubFbCfg = JSON.parse(fs.readFileSync(pubFbCfgPath, 'utf8'));
        assert.ok(pubFbCfg.apiKey && pubFbCfg.projectId && pubFbCfg.firestoreDatabaseId);
      } finally {
        await srv2.close();
      }
    }
    console.log('✓ Never-expiring sessions across restarts, automatic Email↔Google linking, Google+Password signup, CSRF, CORS & logout revocation tests passed');
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}

async function testPlaytestBugfixesSuite() {
  const os = require('os');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'calvanico-bugfixes-'));
  const persistFile = path.join(tmpDir, 'social.json');

  try {
    // 1. Verify Locker Pants & Shoes (Air Gaudieri 4, Air Gaudieri 2) & sanitizeCustom
    const cfgUrl = pathToFileURL(path.join(__dirname, '..', 'public', 'js', 'config.js')).href;
    const lobbyUiUrl = pathToFileURL(path.join(__dirname, '..', 'public', 'js', 'lobby_ui.js')).href;
    const gsUrl = pathToFileURL(path.join(__dirname, '..', 'public', 'js', 'game_state.js')).href;
    const cfg = await import(cfgUrl);
    const lobbyUi = await import(lobbyUiUrl);
    const gs = await import(gsUrl);

    assert.ok(Array.isArray(cfg.COSMETIC_PANTS) && cfg.COSMETIC_PANTS.length >= 6, 'COSMETIC_PANTS must have multiple options');
    assert.ok(Array.isArray(cfg.COSMETIC_SHOES) && cfg.COSMETIC_SHOES.length >= 8, 'COSMETIC_SHOES must have multiple options');
    const ag4 = cfg.COSMETIC_SHOES.find((s) => s.id === 'air_gaudieri_4');
    const ag2 = cfg.COSMETIC_SHOES.find((s) => s.id === 'air_gaudieri_2');
    assert.ok(ag4 && ag4.name === 'Air Gaudieri 4', 'Air Gaudieri 4 must exist in COSMETIC_SHOES');
    assert.ok(ag2 && ag2.name === 'Air Gaudieri 2', 'Air Gaudieri 2 must exist in COSMETIC_SHOES');
    assert.ok(Array.isArray(cfg.COSMETIC_JACKETS) && cfg.COSMETIC_JACKETS.length >= 4, 'COSMETIC_JACKETS must have multiple options');
    const san = lobbyUi.sanitizeCustom({ pants: 'tuta_calvanico', shoes: 'air_gaudieri_4', hat: 'crown', jacket: 'hi_vis' });
    assert.strictEqual(san.pants, 'tuta_calvanico');
    assert.strictEqual(san.shoes, 'air_gaudieri_4');
    assert.strictEqual(san.jacket, 'hi_vis');
    const sanBad = lobbyUi.sanitizeCustom({ pants: 'invalid_x', shoes: 'invalid_y', jacket: 'invalid_z' });
    assert.strictEqual(sanBad.pants, 'default');
    assert.strictEqual(sanBad.shoes, 'default');
    assert.strictEqual(sanBad.jacket, 'none');

    // 2. Verify Adrenaline self-revive strictly requires adrenaline (inventory or selfRevives) and blocks at 0
    const st = gs.createInitialGameState(
      [{ code: 'GUEST01', name: 'Amico', skin: 'guard' }],
      { night: 1, difficulty: 'normal' }
    );
    const guest = st.players.GUEST01;
    guest.downed = true;
    guest.selfRevives = 0;
    const noAdrPrompt = gs.findNearestInteractable({
      localPlayer: guest,
      localCode: 'guest01',
      players: st.players,
      inLocker: false,
      localAmmo: { adrenaline: 0 },
    });
    assert.strictEqual(noAdrPrompt, null, 'Downed player with 0 selfRevives and 0 inventory adrenaline must NOT get self-revive prompt');
    const withInvAdrPrompt = gs.findNearestInteractable({
      localPlayer: guest,
      localCode: 'guest01',
      players: st.players,
      inLocker: false,
      localAmmo: { adrenaline: 2 },
    });
    assert.ok(withInvAdrPrompt && withInvAdrPrompt.type === 'self_revive', 'Downed guest with 2 inventory adrenaline MUST get self-revive prompt');

    // 3. Verify Key doors start non-closable and become 2-breach closable doors after unlock
    const keyDoor = st.doors.R;
    assert.strictEqual(keyDoor.closable, false, 'Locked key door must not be closable before unlocking');
    assert.strictEqual(keyDoor.maxBreaches, 2, 'Key door must have maxBreaches=2 once unlocked');

    // 4. Verify mid-match Host LEAVE_ROOM keeps teammates in-match, transfers Host, delivers SIM_HANDOFF & preserves pants/shoes
    const srv = createCalvanicoServer({ persistPath: persistFile });
    await new Promise((res) => srv.httpServer.listen(0, '127.0.0.1', res));
    const port = srv.httpServer.address().port;
    try {
      const wsHost = await connectClient(port);
      const wsGuest = await connectClient(port);

      wsHost.sendJson({ type: 'REGISTER', accountId: 'HOST01', name: 'HostPlayer' });
      const regHost = await wsHost.waitFor((m) => m.type === 'REGISTERED');
      const hostLobby = await wsHost.waitFor((m) => m.type === 'LOBBY_STATE');
      const hostCode = regHost.code;

      wsGuest.sendJson({ type: 'REGISTER', accountId: 'GUEST02', name: 'GuestPlayer' });
      const regGuest = await wsGuest.waitFor((m) => m.type === 'REGISTERED');
      const guestCode = regGuest.code;

      // Test pants & shoes sanitization over WebSocket CHANGE_SKIN
      wsGuest.sendJson({
        type: 'CHANGE_SKIN',
        skin: 'guard',
        custom: { hat: 'default', glasses: 'none', back: 'none', color: 'default', aura: 'none', pants: 'tuta_calvanico', shoes: 'air_gaudieri_4' },
      });
      const skinLobby = await wsGuest.waitFor(
        (m) => m.type === 'LOBBY_STATE' && m.members.some((x) => x.code === guestCode && x.custom?.shoes === 'air_gaudieri_4')
      );
      assert.strictEqual(skinLobby.members.find((x) => x.code === guestCode).custom.pants, 'tuta_calvanico');

      // Guest joins Host room and starts match
      wsGuest.sendJson({ type: 'JOIN_ROOM', roomId: hostLobby.roomId });
      await wsGuest.waitFor((m) => m.type === 'LOBBY_STATE' && m.members.length === 2);
      wsGuest.sendJson({ type: 'TOGGLE_READY', ready: true });
      await wsHost.waitFor((m) => m.type === 'LOBBY_STATE' && m.members.length === 2 && m.members.every((x) => x.code === hostCode || x.ready));

      wsHost.sendJson({ type: 'START_GAME', initState: { keys: {}, doors: {}, players: {} } });
      await wsGuest.waitFor((m) => m.type === 'START_GAME');

      // Host leaves squad MID-MATCH with simSnapshot -> Guest must STAY IN-MATCH, become new Host, and receive SIM_HANDOFF!
      wsHost.sendJson({
        type: 'LEAVE_ROOM',
        simSnapshot: { simTime: 42.5, genDone: 2 },
      });
      const handoff = await wsGuest.waitFor((m) => m.type === 'SIM_HANDOFF');
      assert.strictEqual(handoff.snapshot?.genDone, 2, 'New Host must receive simSnapshot in SIM_HANDOFF');
      const leftMsg = await wsGuest.waitFor((m) => m.type === 'PLAYER_LEFT' && m.code === hostCode);
      assert.strictEqual(leftMsg.wasHost, true, 'PLAYER_LEFT must flag wasHost=true');
      assert.strictEqual(leftMsg.newHostCode, guestCode, 'PLAYER_LEFT must report newHostCode');
      const xferMsg = await wsGuest.waitFor((m) => m.type === 'HOST_TRANSFERRED' && m.newHostCode === guestCode);
      assert.strictEqual(xferMsg.oldHostName, 'HostPlayer');
      assert.strictEqual(xferMsg.dueToLeave, true);

      wsHost.close();
      wsGuest.close();
    } finally {
      await srv.close();
    }

    console.log('✓ Playtest bugfixes suite (Air Gaudieri 4/2 & pants, adrenaline revive, 2-breach key doors, mid-match Host leave handoff) passed');
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}

(async () => {
  await testMapAndAStar();
  await testMultiplayerServer();
  await testSocialPersistence();
  await testAccountAuthAndRenamePersistence();
  await testPerAccountFoldersAndNewGameplay();
  await testRacingUpgradeAndVerifiedAdmin();
  await testPermanentSessionAndGoogleEmailLinking();
  await testPlaytestBugfixesSuite();
  console.log('\nALL AUTOMATED TESTS PASSED!');
  process.exit(0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
