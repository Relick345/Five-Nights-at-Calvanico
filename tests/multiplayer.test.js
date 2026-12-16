const assert = require('assert');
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
  ai.stepEntitiesAI({
    entities: [entTest],
    players: { P4: pExposed },
    doors: openDoors,
    dt: 0.05,
    onCatchPlayer: () => { caughtCount++; },
  });
  assert.strictEqual(caughtCount, 1, 'Must catch after >= 0.22s lunge confirmation');

  console.log('✓ Map geometry, A* pathfinding & anti-wallhack/vent/lunge tests passed');
}

async function testMultiplayerServer() {
  const srv = createCalvanicoServer();
  await new Promise((res) => srv.httpServer.listen(0, '127.0.0.1', res));
  const { port } = srv.httpServer.address();

  try {
    // 1. Check /api/status and video range request
    const statusRes = await httpGet(`http://127.0.0.1:${port}/api/status`);
    assert.strictEqual(statusRes.status, 200);
    const statusJson = JSON.parse(statusRes.body.toString('utf8'));
    assert.strictEqual(statusJson.ok, true);
    assert.strictEqual(statusJson.serverName, 'Five Nights at Calvanico');

    const videoRangeRes = await new Promise((resolve, reject) => {
      http.get(`http://127.0.0.1:${port}/assets/videos/loading_vhs.mp4`, { headers: { Range: 'bytes=0-1023' } }, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode, len: Buffer.concat(chunks).length }));
      }).on('error', reject);
    });
    assert.strictEqual(videoRangeRes.status, 206);
    assert.strictEqual(videoRangeRes.len, 1024);

    // 2. Connect 3 clients
    const host = await connectClient(port);
    const guest1 = await connectClient(port);
    const guest2 = await connectClient(port);

    host.sendJson({ type: 'REGISTER', code: 'HOST-1001', name: 'Riccardo', skin: 'guard' });
    await host.waitFor((m) => m.type === 'REGISTERED');
    await host.waitFor((m) => m.type === 'LOBBY_STATE');

    guest1.sendJson({ type: 'REGISTER', code: 'GUE1-2002', name: 'Marco', skin: 'tech' });
    await guest1.waitFor((m) => m.type === 'REGISTERED');
    await guest1.waitFor((m) => m.type === 'LOBBY_STATE');

    guest2.sendJson({ type: 'REGISTER', code: 'GUE2-3003', name: 'Luca', skin: 'swat' });
    await guest2.waitFor((m) => m.type === 'REGISTERED');
    await guest2.waitFor((m) => m.type === 'LOBBY_STATE');

    // 3. Ping / Pong latency
    const ts = Date.now();
    host.sendJson({ type: 'PING', ts });
    const pong = await host.waitFor((m) => m.type === 'PONG');
    assert.strictEqual(pong.ts, ts);

    // 4. Online presence check & public rooms list
    host.sendJson({ type: 'CHECK_ONLINE', codes: ['GUE1-2002', 'OFFL-9999'] });
    const onlineMsg = await host.waitFor((m) => m.type === 'ONLINE_STATUS');
    assert.strictEqual(onlineMsg.statuses['GUE1-2002'].online, true);
    assert.strictEqual(onlineMsg.statuses['OFFL-9999'].online, false);

    guest1.sendJson({ type: 'LIST_ROOMS' });
    const roomsMsg = await guest1.waitFor((m) => m.type === 'ROOMS_LIST');
    assert.ok(roomsMsg.rooms.some((r) => r.roomId === 'HOST-1001'));

    // 5. Invite & Join room
    host.sendJson({ type: 'INVITE', toCode: 'GUE1-2002', hostCode: 'HOST-1001' });
    const inviteMsg = await guest1.waitFor((m) => m.type === 'INVITE');
    assert.strictEqual(inviteMsg.hostCode, 'HOST-1001');

    guest1.sendJson({ type: 'JOIN_ROOM', roomId: 'HOST-1001' });
    guest2.sendJson({ type: 'JOIN_ROOM', roomId: 'HOST-1001' });
    const hostLobby = await host.waitFor((m) => m.type === 'LOBBY_STATE' && m.members.length === 3);
    assert.strictEqual(hostLobby.members.length, 3);

    // 6. Ready toggle, skin change, night settings
    guest1.sendJson({ type: 'TOGGLE_READY', ready: true });
    const readyState = await host.waitFor((m) => m.type === 'LOBBY_STATE' && m.members.find((x) => x.code === 'GUE1-2002').ready);
    assert.ok(readyState);

    host.sendJson({ type: 'SET_SETTINGS', night: 3, activeEntities: ['gaudieri', 'votozero', 'diva'] });
    const setState = await guest1.waitFor((m) => m.type === 'LOBBY_STATE' && m.settings.night === 3);
    assert.deepStrictEqual(setState.settings.activeEntities, ['gaudieri', 'votozero', 'diva']);

    // 7. Start game & gameplay relays
    host.sendJson({ type: 'START_GAME', initState: { keys: {}, doors: {}, players: {} } });
    const startG1 = await guest1.waitFor((m) => m.type === 'START_GAME');
    const startG2 = await guest2.waitFor((m) => m.type === 'START_GAME');
    assert.strictEqual(startG1.settings.night, 3);
    assert.strictEqual(startG2.settings.night, 3);

    guest1.sendJson({ type: 'PLAYER_MOVE', x: 12.5, z: 14.0, yaw: 0.4, flashlight: true });
    const moveMsg = await host.waitFor((m) => m.type === 'PLAYER_MOVE' && m.code === 'GUE1-2002');
    assert.strictEqual(moveMsg.x, 12.5);

    guest2.sendJson({ type: 'FUSE_PROGRESS', fuseId: 'f0' });
    const fuseMsg = await host.waitFor((m) => m.type === 'FUSE_PROGRESS' && m.code === 'GUE2-3003');
    assert.strictEqual(fuseMsg.fuseId, 'f0');

    host.sendJson({ type: 'GAME_STATE', tick: 1, players: {}, entities: [] });
    const stateG1 = await guest1.waitFor((m) => m.type === 'GAME_STATE');
    assert.strictEqual(stateG1.tick, 1);

    // 8. Graceful guest disconnect
    guest2.close();
    const leftMsg = await host.waitFor((m) => m.type === 'PLAYER_LEFT' && m.code === 'GUE2-3003');
    assert.strictEqual(leftMsg.code, 'GUE2-3003');

    host.close();
    guest1.close();
    console.log('✓ WebSocket multiplayer & HTTP range server tests passed');
  } finally {
    await srv.close();
  }
}

(async () => {
  await testMapAndAStar();
  await testMultiplayerServer();
  console.log('\nALL AUTOMATED TESTS PASSED!');
  process.exit(0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
