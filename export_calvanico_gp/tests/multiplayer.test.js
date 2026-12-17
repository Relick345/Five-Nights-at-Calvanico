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

  // Verify Sound Lure (including wall-adjacent CCTV camera CAM-02 at x=74.5, z=5.0)
  const lureEnt = ai.createEntityState('gaudieri');
  // Place Gaudieri at row 3, col 15 (x=62, z=14) and a distant player at x=62, z=30 (16m away)
  lureEnt.x = 62.0;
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

  // Verify 20-item armory config (10 weapons + 5 utilities + 5 items), 4-slot loadout, and buffed shotgun
  assert.strictEqual(cfg.ALL_WEAPON_IDS.length, 20, 'Armory must define exactly 20 distinct items');
  assert.strictEqual(cfg.WEAPON_IDS_BY_CAT.weapon.length, 10, 'Must have 10 main/melee weapons');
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

  const expectedDims = { 1: 16, 2: 18, 3: 20, 4: 22, 5: 26 };
  for (let n = 1; n <= 5; n++) {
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
      assert.ok(state.keys[d.keyId], `Night ${n} door ${d.id} requires missing key ${d.keyId}`);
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
  cfg.setActiveNightMap(3);
  const classroomFurn = cfg.FURNITURE_SPOTS.filter((f) => f.zone === 'AULA VOTO=0');
  const labFurn = cfg.FURNITURE_SPOTS.filter((f) => f.zone === 'LAB SCIENZE');
  const partyFurn = cfg.FURNITURE_SPOTS.filter((f) => f.zone === 'SALA FESTE ZIO BENNI');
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

  console.log('✓ Sound lure, 20-item armory, Night 1-5 maps, zone furniture, throwable physics, Giant Zio Benni & AI tests passed');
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
      activeEntities: ['gaudieri', 'votozero', 'diva'],
    });
    const setState = await guest1.waitFor((m) => m.type === 'LOBBY_STATE' && m.settings.night === 3 && m.settings.difficulty === 'hard');
    assert.deepStrictEqual(setState.settings.activeEntities, ['gaudieri', 'votozero', 'diva']);
    assert.strictEqual(setState.settings.friendlyFire, true);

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

async function testRacingAndCarConfig() {
  const cfgUrl = `file://${path.join(__dirname, '..', 'public', 'js', 'config.js')}`;
  const cfg = await import(cfgUrl);

  assert.strictEqual(cfg.VANTA_PAINTS.length, 4, 'Must define all 4 VANTA R paints (Crimson, Ember, Carbon, Bone)');
  assert.strictEqual(cfg.VANTA_WHEELS.length, 3, 'Must define all 3 VANTA R wheel designs');
  assert.strictEqual(cfg.VANTA_INTERIORS.length, 5, 'Must define all 5 VANTA R interior materials');
  assert.strictEqual(cfg.VANTA_POWER_TIERS.length, 3, 'Must define all 3 VANTA R power tiers');
  assert.strictEqual(cfg.VANTA_AERO_KITS.length, 3, 'Must define all 3 VANTA R aero kits');
  assert.ok(cfg.RACE_TRACKS.length >= 2, 'Must define at least 2 Calvanico GP circuits');
  assert.ok(cfg.RACE_ITEMS.manhole, 'Must include heavy iron manhole item');
  assert.ok(cfg.RACE_ITEMS.triple_manhole, 'Must include triple manhole item');
  assert.strictEqual(cfg.RACE_AI_DRIVERS.length, 5, 'All 5 Calvanico animatronics must race as AI drivers');

  const sanitized = cfg.sanitizeCarConfig({ paint: 'crimson', wheel: 'turbine', interior: 'leather', power: 'hyper_hybrid', aero: 'time_attack' });
  assert.strictEqual(sanitized.paint, 'crimson');
  assert.strictEqual(sanitized.wheel, 'turbine');
  assert.strictEqual(sanitized.power, 'hyper_hybrid');
  const stats = cfg.computeCarStats(sanitized);
  assert.ok(stats.totalPrice > cfg.VANTA_BASE_PRICE, 'Upgraded VANTA R build price must reflect options');
  assert.ok(stats.topSpeedKmh >= 300, 'Computed topSpeedKmh must reflect VANTA R supercar performance');

  const srv = createCalvanicoServer();
  await new Promise((res) => srv.httpServer.listen(0, '127.0.0.1', res));
  const { port } = srv.httpServer.address();
  try {
    const host = await connectClient(port);
    const guest = await connectClient(port);

    host.sendJson({
      type: 'REGISTER',
      token: 'tok-race-host',
      name: 'PilotHost',
      skin: 'guard',
      carConfig: { paint: 'crimson', wheel: 'mesh', interior: 'alcantara', power: 'twin_turbo', aero: 'gt_wing' },
    });
    await host.waitFor((m) => m.type === 'REGISTERED');
    await host.waitFor((m) => m.type === 'LOBBY_STATE');

    guest.sendJson({
      type: 'REGISTER',
      token: 'tok-race-guest',
      name: 'PilotGuest',
      skin: 'tech',
      carConfig: { paint: 'bone', wheel: 'aero', interior: 'carbon', power: 'v8_track', aero: 'street' },
    });
    await guest.waitFor((m) => m.type === 'REGISTERED');
    await guest.waitFor((m) => m.type === 'LOBBY_STATE');

    // Join host squad directly
    guest.sendJson({ type: 'JOIN_ROOM', roomId: 'PILOTHOST' });
    await guest.waitFor((m) => m.type === 'JOINED_ROOM');
    const lobbyWithCars = await host.waitFor((m) => m.type === 'LOBBY_STATE' && m.members.length === 2);
    assert.strictEqual(lobbyWithCars.members.find((m) => m.code === 'PILOTHOST').carConfig.paint, 'crimson');
    assert.strictEqual(lobbyWithCars.members.find((m) => m.code === 'PILOTGUEST').carConfig.paint, 'bone');

    // Live UPDATE_CAR_CONFIG broadcasts updated VANTA R build to squad
    guest.sendJson({
      type: 'UPDATE_CAR_CONFIG',
      carConfig: { paint: 'ember', wheel: 'turbine', interior: 'leather', power: 'hyper_hybrid', aero: 'time_attack' },
    });
    const updatedLobby = await host.waitFor(
      (m) => m.type === 'LOBBY_STATE' && m.members.find((x) => x.code === 'PILOTGUEST')?.carConfig?.paint === 'ember'
    );
    assert.strictEqual(updatedLobby.members.find((x) => x.code === 'PILOTGUEST').carConfig.wheel, 'turbine');

    // Host switches squad mode to Calvanico GP Racing + selects track & laps
    host.sendJson({ type: 'SET_SETTINGS', mode: 'racing', raceTrack: 'vanta_autodromo', raceLaps: 5 });
    const raceSettingsLobby = await guest.waitFor(
      (m) => m.type === 'LOBBY_STATE' && m.settings.mode === 'racing' && m.settings.raceTrack === 'vanta_autodromo'
    );
    assert.strictEqual(raceSettingsLobby.settings.raceLaps, 5);

    // Ready up & launch racing match
    guest.sendJson({ type: 'TOGGLE_READY', ready: true });
    await host.waitFor((m) => m.type === 'LOBBY_STATE' && m.members.find((x) => x.code === 'PILOTGUEST')?.ready);

    host.sendJson({ type: 'START_GAME', initState: { mode: 'racing', trackId: 'vanta_autodromo', laps: 5, grid: [] } });
    const startGuest = await guest.waitFor((m) => m.type === 'START_GAME');
    assert.strictEqual(startGuest.settings.mode, 'racing');
    assert.strictEqual(startGuest.initState.trackId, 'vanta_autodromo');

    // Verify racing relays (Client -> Host & Host -> Clients)
    guest.sendJson({ type: 'RACE_STATE', x: 12, z: -40, yaw: 1.1, speed: 62, lap: 1, t: 0.25 });
    const stMsg = await host.waitFor((m) => m.type === 'RACE_STATE' && m.code === 'PILOTGUEST');
    assert.strictEqual(stMsg.speed, 62);

    guest.sendJson({ type: 'RACE_USE_ITEM', itemId: 'manhole', x: 12, z: -40, yaw: 1.1 });
    const itemMsg = await host.waitFor((m) => m.type === 'RACE_USE_ITEM' && m.code === 'PILOTGUEST');
    assert.strictEqual(itemMsg.itemId, 'manhole');

    host.sendJson({ type: 'RACE_TICK', cars: [], projectiles: [{ id: 'm1', kind: 'manhole', x: 14, y: 1, z: -44 }] });
    const tickMsg = await guest.waitFor((m) => m.type === 'RACE_TICK');
    assert.strictEqual(tickMsg.projectiles[0].kind, 'manhole');

    host.sendJson({ type: 'RACE_HAZARD_FX', kind: 'manhole_impact', x: 14, z: -44, attackerName: 'Zio Benni' });
    const fxMsg = await guest.waitFor((m) => m.type === 'RACE_HAZARD_FX');
    assert.strictEqual(fxMsg.attackerName, 'Zio Benni');

    host.sendJson({ type: 'RACE_HIT', targetCode: 'PILOTGUEST', kind: 'manhole', attackerName: 'Prof. Gaudieri' });
    const hitMsg = await guest.waitFor((m) => m.type === 'RACE_HIT');
    assert.strictEqual(hitMsg.attackerName, 'Prof. Gaudieri');

    host.sendJson({ type: 'RACE_FINISH', standings: [{ id: 'PILOTHOST', rank: 1 }, { id: 'PILOTGUEST', rank: 2 }] });
    const finMsg = await guest.waitFor((m) => m.type === 'RACE_FINISH');
    assert.strictEqual(finMsg.standings.length, 2);

    host.close();
    guest.close();
    console.log('✓ VANTA R car customization sync, Fortnite-style mode switching & Calvanico GP racing relays passed');
  } finally {
    await srv.close();
  }
}

(async () => {
  await testMapAndAStar();
  await testMultiplayerServer();
  await testSocialPersistence();
  await testRacingAndCarConfig();
  console.log('\nALL AUTOMATED TESTS PASSED!');
  process.exit(0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
