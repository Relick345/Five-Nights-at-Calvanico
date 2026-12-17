const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { WebSocketServer, WebSocket } = require('ws');

const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
};

const HOST_BROADCAST_TYPES = new Set([
  'FAST_TICK',
  'WORLD_SYNC',
  'GAME_STATE',
  'GAME_EVENT',
  'MATCH_END',
  'WEAPON_FX',
  'BLOOD_EVENT',
  'TRAP_EVENT',
  'TAUNT_EVENT',
  'FLASHBANG_FX',
  'PROP_THROW_FX',
  'PROP_SHATTER_FX',
  'ROCKET_FX',
  'EMP_FX',
  'CONSUMABLE_FX',
  'DRAFT_START',
  'DRAFT_TICK',
  'GROUP_PROGRESS',
  'SIM_HOST_CHANGED',
  'PING_BROADCAST',
  'RACE_TICK',
  'RACE_EVENT',
  'RACE_HAZARD_FX',
  'RACE_FINISH',
]);

const HOST_TARGETED_TYPES = new Set([
  'JUMPSCARE',
  'GIVE_BATTERY',
  'GIVE_COFFEE',
  'GIVE_AMMO',
  'GIVE_MEDKIT',
  'PLAYER_HIT',
  'FRIENDLY_FIRE_HIT',
  'SPECTATE_SYNC',
  'SIM_HANDOFF',
  'RACE_HIT',
]);

const CLIENT_TO_HOST_TYPES = new Set([
  'PLAYER_MOVE',
  'INTERACT',
  'FUSE_PROGRESS',
  'REVIVE_PLAYER',
  'SELF_REVIVE',
  'FLASH_STUN',
  'DECOY_NOISE',
  'PING_MARKER',
  'TRANSFER_BATTERY',
  'CCTV_LURE',
  'WEAPON_FIRE',
  'MELEE_BASH',
  'PLACE_TRAP',
  'TAUNT_SHOUT',
  'RESYNC_REQUEST',
  'DRAFT_READY',
  'PICKUP_PROP',
  'THROW_PROP',
  'USE_ITEM',
  'USE_EMP',
  'RACE_STATE',
  'RACE_USE_ITEM',
  'RACE_ITEM_PICKUP',
]);

const DROPPABLE_HIGH_FREQ = new Set(['FAST_TICK', 'PLAYER_MOVE', 'RACE_TICK', 'RACE_STATE']);

function sanitizeCarConfig(c) {
  const paints = ['crimson', 'ember', 'carbon', 'bone'];
  const wheels = ['aero', 'mesh', 'turbine'];
  const interiors = ['carbon', 'leather', 'alcantara', 'nappa', 'mix'];
  const powers = ['v8_track', 'twin_turbo', 'hyper_hybrid'];
  const aeros = ['street', 'gt_wing', 'time_attack'];
  if (!c || typeof c !== 'object') {
    return { paint: 'crimson', wheel: 'aero', interior: 'carbon', power: 'v8_track', aero: 'gt_wing' };
  }
  return {
    paint: paints.includes(c.paint) ? c.paint : 'crimson',
    wheel: wheels.includes(c.wheel) ? c.wheel : 'aero',
    interior: interiors.includes(c.interior) ? c.interior : 'carbon',
    power: powers.includes(c.power) ? c.power : 'v8_track',
    aero: aeros.includes(c.aero) ? c.aero : 'gt_wing',
  };
}

function sanitizeCustom(c) {
  if (!c || typeof c !== 'object') return { hat: 'default', glasses: 'none', back: 'none', color: 'default' };
  return {
    hat: String(c.hat || 'default').slice(0, 20),
    glasses: String(c.glasses || 'none').slice(0, 20),
    back: String(c.back || 'none').slice(0, 20),
    color: String(c.color || 'default').slice(0, 20),
  };
}

function sanitizeClearedNights(arr) {
  if (!Array.isArray(arr)) return [];
  const set = new Set();
  for (const n of arr) {
    const v = parseInt(n, 10);
    if (v >= 1 && v <= 5) set.add(v);
  }
  return Array.from(set).sort((a, b) => a - b);
}

function getLanUrls(port) {
  const urls = [];
  const ifaces = os.networkInterfaces();
  for (const list of Object.values(ifaces)) {
    if (!list) continue;
    for (const iface of list) {
      if (iface.family === 'IPv4' && !iface.internal) {
        urls.push(`http://${iface.address}:${port}`);
      }
    }
  }
  return urls;
}

const MAX_ROOM_PLAYERS = 8;

function normNick(str) {
  return String(str || '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 16);
}

function nickKey(str) {
  return normNick(str).toUpperCase();
}

function createCalvanicoServer(options = {}) {
  const clientsByCode = new Map();
  const rooms = new Map();
  // Unique nickname accounts + mutual social graph
  const accounts = new Map();
  const persistPath = options.persistPath || null;
  let saveTimer = null;

  function loadPersistedAccounts() {
    if (!persistPath) return;
    try {
      if (!fs.existsSync(persistPath)) return;
      const raw = JSON.parse(fs.readFileSync(persistPath, 'utf8'));
      if (!raw || typeof raw !== 'object') return;
      for (const [key, item] of Object.entries(raw)) {
        if (!key || !item || typeof item !== 'object') continue;
        const incoming = new Map();
        if (Array.isArray(item.incomingRequests)) {
          for (const r of item.incomingRequests) {
            if (r && r.fromCode) incoming.set(String(r.fromCode).toUpperCase(), r);
          }
        }
        const outgoing = new Map();
        if (Array.isArray(item.outgoingRequests)) {
          for (const r of item.outgoingRequests) {
            if (r && r.toCode) outgoing.set(String(r.toCode).toUpperCase(), r);
          }
        }
        accounts.set(key, {
          key,
          name: normNick(item.name || key) || key,
          token: String(item.token || key),
          friends: new Set(Array.isArray(item.friends) ? item.friends.map((f) => nickKey(f)).filter(Boolean) : []),
          incomingRequests: incoming,
          outgoingRequests: outgoing,
          invites: new Map(),
        });
      }
    } catch {}
  }

  function flushPersistNow() {
    if (!persistPath) return;
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    try {
      const dir = path.dirname(persistPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const dump = {};
      for (const [key, acc] of accounts.entries()) {
        dump[key] = {
          name: acc.name,
          token: acc.token,
          friends: Array.from(acc.friends),
          incomingRequests: Array.from(acc.incomingRequests.values()),
          outgoingRequests: Array.from(acc.outgoingRequests.values()),
        };
      }
      const tmp = `${persistPath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(dump, null, 2), 'utf8');
      fs.renameSync(tmp, persistPath);
    } catch {}
  }

  function schedulePersist() {
    if (!persistPath) return;
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = null;
      flushPersistNow();
    }, 250);
    if (saveTimer.unref) saveTimer.unref();
  }

  loadPersistedAccounts();

  function getOrCreateAccount(key, name, token) {
    let acc = accounts.get(key);
    if (!acc) {
      acc = {
        key,
        name: name || key,
        token: token || key,
        friends: new Set(),
        incomingRequests: new Map(), // fromKey -> { fromCode, fromName, ts }
        outgoingRequests: new Map(), // toKey -> { toCode, toName, ts }
        invites: new Map(), // roomId -> { roomId, fromCode, fromName, hostName, night, count, max, ts }
      };
      accounts.set(key, acc);
      schedulePersist();
    } else if (name && acc.name !== name) {
      acc.name = name;
      schedulePersist();
    }
    return acc;
  }

  function buildSocialSyncPayload(key) {
    const acc = accounts.get(key);
    if (!acc) {
      return { type: 'SOCIAL_SYNC', friends: [], incomingRequests: [], outgoingRequests: [], pendingInvites: [] };
    }
    const friends = [];
    for (const fKey of acc.friends) {
      const fAcc = accounts.get(fKey);
      const targetWs = clientsByCode.get(fKey);
      const online = !!(targetWs && targetWs.readyState === WebSocket.OPEN);
      const tr = online ? rooms.get(targetWs._meta.roomId) : null;
      friends.push({
        code: fKey,
        name: online ? targetWs._meta.name : fAcc?.name || fKey,
        online,
        inGame: tr ? tr.state === 'playing' : false,
        roomId: online ? targetWs._meta.roomId : null,
      });
    }
    friends.sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));

    // Prune stale invites (closed or full rooms)
    const pendingInvites = [];
    for (const [rId, inv] of acc.invites.entries()) {
      const r = rooms.get(rId);
      if (!r || r.state !== 'lobby' || r.members.length >= MAX_ROOM_PLAYERS) {
        acc.invites.delete(rId);
        continue;
      }
      const hostM = r.members.find((m) => m.code === r.hostCode);
      pendingInvites.push({
        ...inv,
        hostName: hostM ? hostM.name : r.hostCode,
        night: r.settings.night,
        count: r.members.length,
        max: MAX_ROOM_PLAYERS,
      });
    }

    return {
      type: 'SOCIAL_SYNC',
      friends,
      incomingRequests: Array.from(acc.incomingRequests.values()).sort((a, b) => b.ts - a.ts),
      outgoingRequests: Array.from(acc.outgoingRequests.values()).sort((a, b) => b.ts - a.ts),
      pendingInvites: pendingInvites.sort((a, b) => b.ts - a.ts),
    };
  }

  function pushSocialSync(key) {
    const ws = clientsByCode.get(key);
    if (ws && ws.readyState === WebSocket.OPEN) {
      sendJson(ws, buildSocialSyncPayload(key));
    }
  }

  function notifyFriendsPresence(key) {
    const acc = accounts.get(key);
    if (!acc) return;
    for (const fKey of acc.friends) {
      pushSocialSync(fKey);
    }
  }

  function getPublicRoomsSummary() {
    const out = [];
    for (const room of rooms.values()) {
      if (room.settings.publicRoom && room.state === 'lobby' && room.members.length < MAX_ROOM_PLAYERS) {
        const host = room.members.find((m) => m.code === room.hostCode);
        out.push({
          roomId: room.id,
          hostCode: room.hostCode,
          hostName: host ? host.name : room.hostCode,
          count: room.members.length,
          max: MAX_ROOM_PLAYERS,
          night: room.settings.night,
          difficulty: room.settings.difficulty || 'normal',
          mode: room.settings.mode || 'survival',
          raceTrack: room.settings.raceTrack || 'calvanico_night',
        });
      }
    }
    return out;
  }

  function getOnlinePlayersSummary(excludeCode) {
    const out = [];
    for (const [code, clientWs] of clientsByCode.entries()) {
      if (code === excludeCode || clientWs.readyState !== WebSocket.OPEN) continue;
      const tr = rooms.get(clientWs._meta.roomId);
      out.push({
        code,
        name: clientWs._meta.name,
        skin: clientWs._meta.skin,
        inGame: tr ? tr.state === 'playing' : false,
        roomId: clientWs._meta.roomId,
      });
    }
    return out.slice(0, 60);
  }

  const httpServer = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

    if (reqUrl.pathname === '/api/status' || reqUrl.pathname === '/api/health') {
      const address = httpServer.address();
      const port = typeof address === 'object' && address ? address.port : 3000;
      const body = JSON.stringify({
        ok: true,
        serverName: 'Five Nights at Calvanico',
        onlineCount: clientsByCode.size,
        publicRooms: getPublicRoomsSummary(),
        lanUrls: getLanUrls(port),
      });
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(body);
      return;
    }

    let relPath = decodeURIComponent(reqUrl.pathname);
    if (relPath === '/public' || relPath === '/public/') relPath = '/index.html';
    else if (relPath.startsWith('/public/')) relPath = relPath.slice('/public'.length);
    if (relPath === '/') relPath = '/index.html';
    const filePath = path.normalize(path.join(PUBLIC_DIR, relPath));

    if (!filePath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    fs.stat(filePath, (err, stat) => {
      if (err || !stat.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const total = stat.size;
      const range = req.headers.range;

      if (range) {
        const match = /bytes=(\d*)-(\d*)/.exec(range);
        if (!match) {
          res.writeHead(416, { 'Content-Range': `bytes */${total}` });
          res.end();
          return;
        }
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
        if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
          res.writeHead(416, { 'Content-Range': `bytes */${total}` });
          res.end();
          return;
        }
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${total}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': end - start + 1,
          'Content-Type': contentType,
          'Cache-Control': 'public, max-age=3600',
        });
        const stream = fs.createReadStream(filePath, { start, end });
        stream.on('error', () => {
          try { res.end(); } catch {}
        });
        stream.pipe(res);
      } else {
        res.writeHead(200, {
          'Content-Length': total,
          'Accept-Ranges': 'bytes',
          'Content-Type': contentType,
          'Cache-Control':
            ext === '.html' || ext === '.js' || ext === '.css'
              ? 'no-cache'
              : 'public, max-age=86400',
        });
        const stream = fs.createReadStream(filePath);
        stream.on('error', () => {
          try { res.end(); } catch {}
        });
        stream.pipe(res);
      }
    });
  });

  const wss = new WebSocketServer({
    server: httpServer,
    maxPayload: 512 * 1024,
  });

  function sendJson(ws, payload, droppable = false) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (droppable && ws.bufferedAmount > 24576) return;
    try {
      ws.send(JSON.stringify(payload));
    } catch {}
  }

  function broadcastRoom(room, payload, excludeCode = null, droppable = false) {
    if (!room) return;
    const raw = JSON.stringify(payload);
    for (const member of room.members) {
      if (excludeCode && member.code === excludeCode) continue;
      const client = clientsByCode.get(member.code);
      if (client && client.readyState === WebSocket.OPEN) {
        if (droppable && client.bufferedAmount > 24576) continue;
        try {
          client.send(raw);
        } catch {}
      }
    }
  }

  let directoryTimer = null;
  function broadcastDirectoryUpdate() {
    if (directoryTimer) return;
    directoryTimer = setTimeout(() => {
      directoryTimer = null;
      const roomsPayload = { type: 'ROOMS_LIST', rooms: getPublicRoomsSummary() };
      for (const [code, clientWs] of clientsByCode.entries()) {
        if (clientWs.readyState !== WebSocket.OPEN) continue;
        const r = rooms.get(clientWs._meta.roomId);
        if (r && r.state === 'playing') continue;
        sendJson(clientWs, { type: 'ONLINE_LIST', players: getOnlinePlayersSummary(code) });
        sendJson(clientWs, roomsPayload);
      }
    }, 120);
    if (directoryTimer.unref) directoryTimer.unref();
  }

  function pickFreeColorIdx(room) {
    const used = new Set((room?.members || []).map((m) => m.colorIdx).filter((v) => typeof v === 'number'));
    for (let i = 0; i < 8; i++) {
      if (!used.has(i)) return i;
    }
    return (room?.members?.length || 0) % 8;
  }

  function buildLobbyStatePayload(room) {
    return {
      type: 'LOBBY_STATE',
      roomId: room.id,
      hostCode: room.hostCode,
      simHostCode: room.simHostCode || room.hostCode,
      state: room.state,
      members: room.members,
      settings: room.settings,
    };
  }

  function createSoloRoomForClient(meta) {
    const roomId = meta.code;
    const room = {
      id: roomId,
      hostCode: meta.code,
      simHostCode: null,
      state: 'lobby',
      members: [
        {
          code: meta.code,
          name: meta.name,
          skin: meta.skin || 'guard',
          custom: sanitizeCustom(meta.custom),
          carConfig: sanitizeCarConfig(meta.carConfig),
          clearedNights: sanitizeClearedNights(meta.clearedNights),
          ready: true,
          isHost: true,
          inMatch: false,
          colorIdx: 0,
        },
      ],
      settings: {
        mode: 'survival',
        raceTrack: 'calvanico_night',
        raceLaps: 3,
        night: 1,
        difficulty: 'normal',
        friendlyFire: true,
        activeEntities: ['gaudieri', 'ziobenni'],
        publicRoom: true,
      },
    };
    rooms.set(roomId, room);
    meta.roomId = roomId;
    return room;
  }

  function removeClientFromCurrentRoom(meta, reason = 'left') {
    if (!meta || !meta.roomId) return;
    const room = rooms.get(meta.roomId);
    meta.roomId = null;
    if (!room) return;

    const wasHost = room.hostCode === meta.code;
    const wasSimHost = room.simHostCode === meta.code;
    const oldHostName = meta.name;
    room.members = room.members.filter((m) => m.code !== meta.code);

    if (room.members.length === 0) {
      rooms.delete(room.id);
      return;
    }

    let nextHost = null;
    if (wasHost) {
      // Assign new Host RANDOMLY among remaining squad members!
      const randIdx = Math.floor(Math.random() * room.members.length);
      nextHost = room.members[randIdx];
      room.hostCode = nextHost.code;
      for (const m of room.members) {
        m.isHost = m.code === nextHost.code;
      }
      nextHost.ready = true;
    }

    if (room.state === 'playing') {
      const stillInMatch = room.members.filter((m) => m.inMatch);
      if (stillInMatch.length === 0) {
        room.state = 'lobby';
        room.simHostCode = null;
        for (const m of room.members) {
          m.inMatch = false;
          m.ready = m.isHost;
        }
      } else if (wasSimHost || !room.simHostCode || !stillInMatch.some((m) => m.code === room.simHostCode)) {
        const nextSim = stillInMatch[Math.floor(Math.random() * stillInMatch.length)];
        room.simHostCode = nextSim.code;
        const simWs = clientsByCode.get(nextSim.code);
        if (simWs && simWs.readyState === WebSocket.OPEN) {
          sendJson(simWs, {
            type: 'SIM_HANDOFF',
            simHostCode: nextSim.code,
            simHostName: nextSim.name,
            fromClientState: true,
            reason: `${oldHostName} è uscito dalla squadra`,
          });
        }
        broadcastRoom(room, {
          type: 'SIM_HOST_CHANGED',
          simHostCode: nextSim.code,
          simHostName: nextSim.name,
        });
      }
    }

    broadcastRoom(room, {
      type: 'PLAYER_LEFT',
      code: meta.code,
      name: meta.name,
      reason,
      wasHost,
      newHostCode: nextHost ? nextHost.code : null,
      newHostName: nextHost ? nextHost.name : null,
    });
    if (wasHost && nextHost) {
      broadcastRoom(room, {
        type: 'HOST_TRANSFERRED',
        newHostCode: nextHost.code,
        newHostName: nextHost.name,
        oldHostName,
        dueToLeave: true,
      });
    }
    broadcastRoom(room, buildLobbyStatePayload(room));
  }

  wss.on('connection', (ws) => {
    ws.isAlive = true;
    ws._meta = {
      code: null,
      name: 'Giocatore',
      skin: 'guard',
      custom: { hat: 'default', glasses: 'none', color: 'default' },
      carConfig: sanitizeCarConfig(null),
      clearedNights: [],
      roomId: null,
      lastSeen: Date.now(),
    };

    ws.on('error', () => {});
    ws.on('pong', () => {
      ws.isAlive = true;
      ws._meta.lastSeen = Date.now();
    });

    ws.on('message', (rawBuf) => {
      ws.isAlive = true;
      ws._meta.lastSeen = Date.now();
      let msg;
      try {
        msg = JSON.parse(rawBuf.toString('utf8'));
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      const meta = ws._meta;

      if (msg.type === 'PING') {
        sendJson(ws, { type: 'PONG', ts: msg.ts });
        return;
      }

      if (msg.type === 'REGISTER') {
        const rawName = normNick(msg.name || msg.code);
        const key = nickKey(rawName || msg.code);
        if (!key || key.length < 2) {
          sendJson(ws, { type: 'NICK_TAKEN', reason: 'Inserisci un nickname di almeno 2 caratteri.' });
          return;
        }
        const name = rawName || key;
        const clientToken = String(msg.token || msg.code || key).slice(0, 64);
        const skin = String(msg.skin || 'guard');
        const custom = sanitizeCustom(msg.custom);
        const carConfig = sanitizeCarConfig(msg.carConfig);
        const clearedNights = sanitizeClearedNights(msg.clearedNights);

        const existingAcc = accounts.get(key);
        const prevWs = clientsByCode.get(key);
        if (existingAcc && existingAcc.token !== clientToken) {
          // Nickname is owned by another player!
          sendJson(ws, {
            type: 'NICK_TAKEN',
            name,
            reason: `Il nickname "${name}" è già in uso da un altro giocatore! Scegline un altro.`,
          });
          return;
        }

        if (prevWs && prevWs !== ws) {
          removeClientFromCurrentRoom(prevWs._meta, 'replaced');
          try {
            prevWs.close(4000, 'Session replaced');
          } catch {}
        }

        getOrCreateAccount(key, name, clientToken);
        meta.code = key;
        meta.name = name;
        meta.token = clientToken;
        meta.skin = skin;
        meta.custom = custom;
        meta.carConfig = carConfig;
        meta.clearedNights = clearedNights;
        clientsByCode.set(key, ws);

        let joinedRoom = null;
        if (msg.rejoinRoomId) {
          const tgt = rooms.get(String(msg.rejoinRoomId).trim().toUpperCase());
          if (tgt && tgt.state === 'lobby' && tgt.members.length < MAX_ROOM_PLAYERS && tgt.id !== key) {
            tgt.members = tgt.members.filter((m) => m.code !== key);
            tgt.members.push({
              code: key,
              name,
              skin,
              custom,
              carConfig,
              clearedNights,
              ready: false,
              isHost: false,
              inMatch: false,
              colorIdx: pickFreeColorIdx(tgt),
            });
            meta.roomId = tgt.id;
            joinedRoom = tgt;
          }
        }

        const room = joinedRoom || createSoloRoomForClient(meta);
        const addr = httpServer.address();
        const port = typeof addr === 'object' && addr ? addr.port : 3000;
        sendJson(ws, {
          type: 'REGISTERED',
          code: key,
          name,
          roomId: room.id,
          lanUrls: getLanUrls(port),
        });
        if (joinedRoom) {
          broadcastRoom(room, buildLobbyStatePayload(room));
        } else {
          sendJson(ws, buildLobbyStatePayload(room));
        }
        pushSocialSync(key);
        notifyFriendsPresence(key);
        broadcastDirectoryUpdate();
        return;
      }

      if (!meta.code) return;

      if (msg.type === 'RENAME_NICK') {
        const newName = normNick(msg.name);
        const newKey = nickKey(newName);
        if (!newKey || newKey.length < 2) {
          sendJson(ws, { type: 'NICK_TAKEN', reason: 'Inserisci un nickname di almeno 2 caratteri.' });
          return;
        }
        const oldKey = meta.code;
        if (newKey !== oldKey) {
          const taken = accounts.get(newKey);
          if (taken && taken.token !== meta.token) {
            sendJson(ws, {
              type: 'NICK_TAKEN',
              name: newName,
              reason: `Il nickname "${newName}" è già in uso da un altro giocatore!`,
            });
            return;
          }
          const oldAcc = accounts.get(oldKey);
          if (oldAcc) {
            accounts.delete(oldKey);
            oldAcc.key = newKey;
            oldAcc.name = newName;
            accounts.set(newKey, oldAcc);
            // Update references in friends and requests
            for (const other of accounts.values()) {
              if (other.friends.has(oldKey)) {
                other.friends.delete(oldKey);
                other.friends.add(newKey);
              }
              if (other.incomingRequests.has(oldKey)) {
                const req = other.incomingRequests.get(oldKey);
                other.incomingRequests.delete(oldKey);
                other.incomingRequests.set(newKey, { ...req, fromCode: newKey, fromName: newName });
              }
              if (other.outgoingRequests.has(oldKey)) {
                const req = other.outgoingRequests.get(oldKey);
                other.outgoingRequests.delete(oldKey);
                other.outgoingRequests.set(newKey, { ...req, toCode: newKey, toName: newName });
              }
            }
          }
          clientsByCode.delete(oldKey);
          clientsByCode.set(newKey, ws);
          meta.code = newKey;
          meta.name = newName;

          const curRoom = rooms.get(meta.roomId);
          if (curRoom) {
            if (curRoom.hostCode === oldKey) curRoom.hostCode = newKey;
            const m = curRoom.members.find((x) => x.code === oldKey);
            if (m) {
              m.code = newKey;
              m.name = newName;
            }
            if (curRoom.id === oldKey) {
              rooms.delete(oldKey);
              curRoom.id = newKey;
              rooms.set(newKey, curRoom);
              for (const rm of curRoom.members) {
                const rws = clientsByCode.get(rm.code);
                if (rws && rws._meta) rws._meta.roomId = newKey;
              }
            }
            broadcastRoom(curRoom, buildLobbyStatePayload(curRoom));
          }
        } else {
          meta.name = newName;
          const acc = accounts.get(oldKey);
          if (acc) acc.name = newName;
          const curRoom = rooms.get(meta.roomId);
          if (curRoom) {
            const m = curRoom.members.find((x) => x.code === oldKey);
            if (m) m.name = newName;
            broadcastRoom(curRoom, buildLobbyStatePayload(curRoom));
          }
        }
        sendJson(ws, { type: 'NICK_RENAMED', code: meta.code, name: meta.name });
        schedulePersist();
        pushSocialSync(meta.code);
        notifyFriendsPresence(meta.code);
        broadcastDirectoryUpdate();
        return;
      }

      if (
        msg.type === 'UPDATE_PROFILE' ||
        msg.type === 'UPDATE_CUSTOM' ||
        msg.type === 'SYNC_PROGRESS' ||
        msg.type === 'UPDATE_CAR_CONFIG'
      ) {
        if (msg.skin) meta.skin = String(msg.skin);
        if (msg.custom) meta.custom = sanitizeCustom(msg.custom);
        if (msg.carConfig) meta.carConfig = sanitizeCarConfig(msg.carConfig);
        if (msg.clearedNights) meta.clearedNights = sanitizeClearedNights(msg.clearedNights);
        const room = rooms.get(meta.roomId);
        if (room) {
          const m = room.members.find((x) => x.code === meta.code);
          if (m) {
            m.name = meta.name;
            m.skin = meta.skin;
            m.custom = meta.custom;
            m.carConfig = meta.carConfig;
            m.clearedNights = meta.clearedNights;
          }
          broadcastRoom(room, buildLobbyStatePayload(room));
        }
        return;
      }

      if (msg.type === 'REQUEST_SOCIAL_SYNC') {
        pushSocialSync(meta.code);
        return;
      }

      if (msg.type === 'CHECK_ONLINE') {
        const codes = Array.isArray(msg.codes) ? msg.codes : [];
        const statuses = {};
        for (const c of codes) {
          const uc = nickKey(c);
          const target = clientsByCode.get(uc);
          if (target && target.readyState === WebSocket.OPEN) {
            const tr = rooms.get(target._meta.roomId);
            statuses[uc] = {
              online: true,
              inGame: tr ? tr.state === 'playing' : false,
              roomId: target._meta.roomId,
              name: target._meta.name,
            };
          } else {
            statuses[uc] = { online: false, inGame: false };
          }
        }
        sendJson(ws, { type: 'ONLINE_STATUS', statuses });
        return;
      }

      if (msg.type === 'LIST_ONLINE') {
        sendJson(ws, { type: 'ONLINE_LIST', players: getOnlinePlayersSummary(meta.code) });
        return;
      }

      if (msg.type === 'LIST_ROOMS') {
        sendJson(ws, { type: 'ROOMS_LIST', rooms: getPublicRoomsSummary() });
        return;
      }

      // Server-Authoritative Mutual Friend Requests (by unique Nickname!)
      if (msg.type === 'FRIEND_REQUEST') {
        const rawTarget = normNick(msg.toName || msg.toCode);
        const toKey = nickKey(rawTarget);
        if (!toKey) return;
        if (toKey === meta.code) {
          sendJson(ws, { type: 'FRIEND_ERROR', reason: 'Non puoi mandare la richiesta di amicizia a te stesso!' });
          return;
        }
        const myAcc = getOrCreateAccount(meta.code, meta.name, meta.token);
        const targetAcc = accounts.get(toKey);
        if (!targetAcc) {
          sendJson(ws, {
            type: 'FRIEND_ERROR',
            code: toKey,
            reason: `Nessun giocatore trovato con nickname "${rawTarget}". Controlla che abbia effettuato l'accesso!`,
          });
          return;
        }
        if (myAcc.friends.has(toKey)) {
          sendJson(ws, { type: 'FRIEND_ERROR', code: toKey, reason: `Tu e ${targetAcc.name} siete già amici!` });
          return;
        }
        // If target already sent us a request, accept mutually right away!
        if (myAcc.incomingRequests.has(toKey)) {
          myAcc.incomingRequests.delete(toKey);
          targetAcc.outgoingRequests.delete(meta.code);
          myAcc.friends.add(toKey);
          targetAcc.friends.add(meta.code);
          schedulePersist();
          sendJson(ws, { type: 'FRIEND_ACCEPTED', fromCode: toKey, fromName: targetAcc.name });
          const targetWs = clientsByCode.get(toKey);
          if (targetWs && targetWs.readyState === WebSocket.OPEN) {
            sendJson(targetWs, { type: 'FRIEND_ACCEPTED', fromCode: meta.code, fromName: meta.name });
          }
          pushSocialSync(meta.code);
          pushSocialSync(toKey);
          return;
        }
        if (myAcc.outgoingRequests.has(toKey)) {
          sendJson(ws, { type: 'FRIEND_ERROR', code: toKey, reason: `Richiesta di amicizia già inviata a ${targetAcc.name}!` });
          return;
        }

        const ts = Date.now();
        targetAcc.incomingRequests.set(meta.code, { fromCode: meta.code, fromName: meta.name, ts });
        myAcc.outgoingRequests.set(toKey, { toCode: toKey, toName: targetAcc.name, ts });
        schedulePersist();

        const targetWs = clientsByCode.get(toKey);
        if (targetWs && targetWs.readyState === WebSocket.OPEN) {
          sendJson(targetWs, {
            type: 'FRIEND_REQUEST',
            fromCode: meta.code,
            fromName: meta.name,
          });
          pushSocialSync(toKey);
        }
        sendJson(ws, {
          type: 'FRIEND_SENT',
          toCode: toKey,
          toName: targetAcc.name,
        });
        pushSocialSync(meta.code);
        return;
      }

      if (msg.type === 'FRIEND_ACCEPT') {
        const fromKey = nickKey(msg.fromCode || msg.toCode);
        const myAcc = getOrCreateAccount(meta.code, meta.name, meta.token);
        const otherAcc = accounts.get(fromKey);
        if (!otherAcc || !myAcc.incomingRequests.has(fromKey)) {
          pushSocialSync(meta.code);
          return;
        }
        myAcc.incomingRequests.delete(fromKey);
        otherAcc.outgoingRequests.delete(meta.code);
        myAcc.friends.add(fromKey);
        otherAcc.friends.add(meta.code);
        schedulePersist();

        sendJson(ws, { type: 'FRIEND_ACCEPTED', fromCode: fromKey, fromName: otherAcc.name });
        const otherWs = clientsByCode.get(fromKey);
        if (otherWs && otherWs.readyState === WebSocket.OPEN) {
          sendJson(otherWs, {
            type: 'FRIEND_ACCEPTED',
            fromCode: meta.code,
            fromName: meta.name,
          });
          pushSocialSync(fromKey);
        }
        pushSocialSync(meta.code);
        return;
      }

      if (msg.type === 'FRIEND_DECLINE') {
        const fromKey = nickKey(msg.fromCode || msg.toCode);
        const myAcc = getOrCreateAccount(meta.code, meta.name, meta.token);
        const otherAcc = accounts.get(fromKey);
        myAcc.incomingRequests.delete(fromKey);
        if (otherAcc) otherAcc.outgoingRequests.delete(meta.code);
        schedulePersist();
        const otherWs = clientsByCode.get(fromKey);
        if (otherWs && otherWs.readyState === WebSocket.OPEN) {
          sendJson(otherWs, {
            type: 'FRIEND_DECLINED',
            fromCode: meta.code,
            fromName: meta.name,
          });
          pushSocialSync(fromKey);
        }
        pushSocialSync(meta.code);
        return;
      }

      if (msg.type === 'FRIEND_REMOVE') {
        const otherKey = nickKey(msg.code || msg.toCode);
        const myAcc = accounts.get(meta.code);
        const otherAcc = accounts.get(otherKey);
        if (myAcc) myAcc.friends.delete(otherKey);
        if (otherAcc) otherAcc.friends.delete(meta.code);
        schedulePersist();
        pushSocialSync(meta.code);
        pushSocialSync(otherKey);
        return;
      }

      // Friends-only Invites — ANY member in the lobby (Host OR Guest) can invite their friends!
      if (msg.type === 'INVITE') {
        const toKey = nickKey(msg.toName || msg.toCode);
        const myAcc = getOrCreateAccount(meta.code, meta.name, meta.token);
        if (!myAcc.friends.has(toKey)) {
          sendJson(ws, {
            type: 'INVITE_ERROR',
            reason: 'Puoi invitare solo chi è già tuo amico! Invia prima una richiesta di amicizia.',
          });
          return;
        }
        const curRoom = rooms.get(meta.roomId);
        if (!curRoom) return;
        if (curRoom.state !== 'lobby') {
          sendJson(ws, { type: 'INVITE_ERROR', reason: 'Non puoi invitare mentre la partita è già iniziata.' });
          return;
        }
        if (curRoom.members.length >= MAX_ROOM_PLAYERS) {
          sendJson(ws, { type: 'INVITE_ERROR', reason: `Squadra già piena (${MAX_ROOM_PLAYERS}/${MAX_ROOM_PLAYERS})!` });
          return;
        }
        if (curRoom.members.some((m) => m.code === toKey)) {
          sendJson(ws, { type: 'INVITE_ERROR', reason: 'Questo amico è già nella tua squadra!' });
          return;
        }
        const target = clientsByCode.get(toKey);
        const targetAcc = accounts.get(toKey);
        if (!target || target.readyState !== WebSocket.OPEN || !targetAcc) {
          sendJson(ws, { type: 'INVITE_ERROR', reason: `${targetAcc?.name || toKey} è offline.` });
          return;
        }
        const hostMember = curRoom.members.find((m) => m.code === curRoom.hostCode);
        const invObj = {
          roomId: curRoom.id,
          hostCode: curRoom.hostCode,
          hostName: hostMember ? hostMember.name : curRoom.hostCode,
          fromCode: meta.code,
          fromName: meta.name,
          night: curRoom.settings.night,
          count: curRoom.members.length,
          max: MAX_ROOM_PLAYERS,
          ts: Date.now(),
        };
        targetAcc.invites.set(curRoom.id, invObj);
        sendJson(target, { type: 'INVITE', ...invObj });
        pushSocialSync(toKey);
        sendJson(ws, { type: 'INVITE_SENT', toCode: toKey, toName: target._meta.name });
        return;
      }

      if (msg.type === 'INVITE_DECLINED') {
        const myAcc = accounts.get(meta.code);
        if (myAcc && msg.roomId) myAcc.invites.delete(String(msg.roomId).toUpperCase());
        const target = clientsByCode.get(nickKey(msg.toCode));
        if (target) {
          sendJson(target, {
            type: 'INVITE_DECLINED',
            fromCode: meta.code,
            fromName: meta.name,
          });
        }
        pushSocialSync(meta.code);
        return;
      }

      if (msg.type === 'CREATE_ROOM' || msg.type === 'LEAVE_ROOM') {
        removeClientFromCurrentRoom(meta, 'left');
        const room = createSoloRoomForClient(meta);
        sendJson(ws, buildLobbyStatePayload(room));
        notifyFriendsPresence(meta.code);
        broadcastDirectoryUpdate();
        return;
      }

      if (msg.type === 'JOIN_ROOM') {
        let rawRoom = String(msg.roomId || '').trim();
        const joinMatch = /[?&#]join=([^&#\s]+)/i.exec(rawRoom);
        if (joinMatch) {
          try {
            rawRoom = decodeURIComponent(joinMatch[1]);
          } catch {
            rawRoom = joinMatch[1];
          }
        }
        const targetId = nickKey(rawRoom);
        let targetRoom = rooms.get(targetId);
        if (!targetRoom) {
          const hostClient = clientsByCode.get(targetId);
          if (hostClient && hostClient._meta.roomId) {
            targetRoom = rooms.get(hostClient._meta.roomId);
          }
        }
        if (!targetRoom) {
          sendJson(ws, { type: 'JOIN_REJECTED', reason: `Stanza "${rawRoom || targetId}" non trovata o chiusa.` });
          return;
        }
        if (targetRoom.id === meta.roomId) {
          sendJson(ws, { type: 'JOINED_ROOM', roomId: targetRoom.id, alreadyInRoom: true });
          return;
        }
        if (targetRoom.state !== 'lobby') {
          sendJson(ws, { type: 'JOIN_REJECTED', reason: 'Partita già in corso!' });
          return;
        }
        if (targetRoom.members.length >= MAX_ROOM_PLAYERS) {
          sendJson(ws, { type: 'JOIN_REJECTED', reason: `Squadra piena (max ${MAX_ROOM_PLAYERS} giocatori)!` });
          return;
        }

        const myAcc = accounts.get(meta.code);
        if (myAcc) myAcc.invites.delete(targetRoom.id);

        removeClientFromCurrentRoom(meta, 'switched');
        targetRoom.members = targetRoom.members.filter((m) => m.code !== meta.code);
        targetRoom.members.push({
          code: meta.code,
          name: meta.name,
          skin: meta.skin,
          custom: meta.custom,
          carConfig: meta.carConfig,
          clearedNights: meta.clearedNights,
          ready: false,
          isHost: false,
          inMatch: false,
          colorIdx: pickFreeColorIdx(targetRoom),
        });
        meta.roomId = targetRoom.id;
        const hostM = targetRoom.members.find((m) => m.code === targetRoom.hostCode);
        sendJson(ws, {
          type: 'JOINED_ROOM',
          roomId: targetRoom.id,
          hostName: hostM ? hostM.name : targetRoom.hostCode,
        });
        broadcastRoom(targetRoom, buildLobbyStatePayload(targetRoom));
        pushSocialSync(meta.code);
        notifyFriendsPresence(meta.code);
        broadcastDirectoryUpdate();
        return;
      }

      const room = rooms.get(meta.roomId);
      if (!room) return;

      if (msg.type === 'TRANSFER_HOST') {
        if (room.hostCode !== meta.code || room.state !== 'lobby') return;
        const toKey = nickKey(msg.toCode || msg.targetCode);
        const targetM = room.members.find((x) => x.code === toKey);
        if (!targetM || targetM.code === meta.code) return;
        const oldHostM = room.members.find((x) => x.code === meta.code);
        if (oldHostM) {
          oldHostM.isHost = false;
          oldHostM.ready = false;
        }
        targetM.isHost = true;
        targetM.ready = true;
        room.hostCode = targetM.code;
        broadcastRoom(room, {
          type: 'HOST_TRANSFERRED',
          newHostCode: targetM.code,
          newHostName: targetM.name,
          oldHostName: meta.name,
        });
        broadcastRoom(room, buildLobbyStatePayload(room));
        return;
      }

      if (msg.type === 'CHANGE_SKIN') {
        meta.skin = String(msg.skin || 'guard');
        if (msg.custom) meta.custom = sanitizeCustom(msg.custom);
        const m = room.members.find((x) => x.code === meta.code);
        if (m) {
          m.skin = meta.skin;
          m.custom = meta.custom;
        }
        broadcastRoom(room, buildLobbyStatePayload(room));
        return;
      }

      if (msg.type === 'TOGGLE_READY') {
        if (room.state === 'playing') {
          sendJson(ws, {
            type: 'READY_BLOCKED',
            reason: 'Non puoi mettere Pronto: i tuoi compagni sono ancora in partita! Puoi solo osservare.',
          });
          return;
        }
        const m = room.members.find((x) => x.code === meta.code);
        if (m && !m.isHost) {
          m.ready = typeof msg.ready === 'boolean' ? msg.ready : !m.ready;
          broadcastRoom(room, buildLobbyStatePayload(room));
        }
        return;
      }

      if (msg.type === 'SET_SETTINGS') {
        if (room.hostCode !== meta.code) return;
        if (typeof msg.mode === 'string' && ['survival', 'racing'].includes(msg.mode)) {
          room.settings.mode = msg.mode;
        }
        if (typeof msg.raceTrack === 'string' && ['calvanico_night', 'vanta_autodromo'].includes(msg.raceTrack)) {
          room.settings.raceTrack = msg.raceTrack;
        }
        if (typeof msg.raceLaps === 'number') {
          room.settings.raceLaps = Math.max(1, Math.min(5, Math.round(msg.raceLaps)));
        }
        if (typeof msg.night === 'number') room.settings.night = Math.max(1, Math.min(5, msg.night));
        if (typeof msg.difficulty === 'string' && ['easy', 'normal', 'hard', 'nightmare'].includes(msg.difficulty)) {
          room.settings.difficulty = msg.difficulty;
        }
        if (typeof msg.friendlyFire === 'boolean') room.settings.friendlyFire = msg.friendlyFire;
        if (Array.isArray(msg.activeEntities) && msg.activeEntities.length > 0) {
          room.settings.activeEntities = msg.activeEntities.slice(0, 5);
        }
        if (typeof msg.publicRoom === 'boolean') room.settings.publicRoom = msg.publicRoom;
        broadcastRoom(room, buildLobbyStatePayload(room));
        broadcastDirectoryUpdate();
        return;
      }

      if (msg.type === 'LOBBY_CHAT') {
        const text = String(msg.text || '').trim().slice(0, 160);
        if (!text) return;
        broadcastRoom(room, {
          type: 'LOBBY_CHAT',
          msgId: msg.msgId ? String(msg.msgId).slice(0, 48) : `${meta.code}_${Date.now()}`,
          fromCode: meta.code,
          fromName: meta.name,
          text,
          ts: Date.now(),
        });
        return;
      }

      if (msg.type === 'LOBBY_EMOTE') {
        const emoteId = String(msg.emoteId || 'wave').slice(0, 24);
        broadcastRoom(room, {
          type: 'LOBBY_EMOTE',
          fromCode: meta.code,
          fromName: meta.name,
          emoteId,
          ts: Date.now(),
        });
        return;
      }

      if (msg.type === 'DRAFT_START') {
        if (room.hostCode !== meta.code) return;
        const unready = room.members.filter((m) => !m.isHost && !m.ready);
        if (unready.length > 0) {
          sendJson(ws, {
            type: 'START_BLOCKED',
            reason: `Tutti devono mettere Pronto! Mancano: ${unready.map((u) => u.name).join(', ')}`,
            unreadyNames: unready.map((u) => u.name),
          });
          return;
        }
        broadcastRoom(room, msg, meta.code, false);
        return;
      }

      if (msg.type === 'START_GAME') {
        if (room.hostCode !== meta.code) return;
        const unready = room.members.filter((m) => !m.isHost && !m.ready);
        if (unready.length > 0) {
          sendJson(ws, {
            type: 'START_BLOCKED',
            reason: `Tutti devono mettere Pronto! Mancano: ${unready.map((u) => u.name).join(', ')}`,
            unreadyNames: unready.map((u) => u.name),
          });
          return;
        }
        room.state = 'playing';
        room.simHostCode = meta.code;
        for (const m of room.members) {
          m.inMatch = true;
        }
        broadcastRoom(
          room,
          {
            type: 'START_GAME',
            initState: msg.initState,
            settings: room.settings,
            simHostCode: room.simHostCode,
          },
          meta.code
        );
        broadcastRoom(room, buildLobbyStatePayload(room));
        return;
      }

      if (msg.type === 'LEAVE_MATCH_TO_LOBBY') {
        // Individual Fortnite-style return to lobby — NEVER kicks teammates out, even if Host clicks it!
        const m = room.members.find((x) => x.code === meta.code);
        if (m) {
          m.inMatch = false;
          m.ready = m.isHost;
        }
        const stillInMatch = room.members.filter((x) => x.inMatch);
        if (stillInMatch.length === 0) {
          room.state = 'lobby';
          room.simHostCode = null;
          for (const mem of room.members) {
            mem.inMatch = false;
            mem.ready = mem.isHost;
          }
          broadcastRoom(room, buildLobbyStatePayload(room));
          return;
        }

        // Notify everyone still in the room/match that this player returned to lobby
        broadcastRoom(room, { type: 'PLAYER_LEFT_MATCH', code: meta.code, name: meta.name }, meta.code);

        // If the simulation host returned to lobby, hand off live authoritative simulation to an active in-match teammate!
        if (room.simHostCode === meta.code) {
          const nextSim = stillInMatch[0];
          room.simHostCode = nextSim.code;
          const simWs = clientsByCode.get(nextSim.code);
          if (simWs && simWs.readyState === WebSocket.OPEN) {
            sendJson(simWs, {
              type: 'SIM_HANDOFF',
              simHostCode: nextSim.code,
              simHostName: nextSim.name,
              snapshot: msg.simSnapshot || null,
              fromClientState: !msg.simSnapshot,
              reason: `${meta.name} è tornato in lobby`,
            });
          }
          broadcastRoom(room, {
            type: 'SIM_HOST_CHANGED',
            simHostCode: nextSim.code,
            simHostName: nextSim.name,
          });
        }
        broadcastRoom(room, buildLobbyStatePayload(room));
        return;
      }

      if (msg.type === 'SPECTATE_MATCH') {
        if (room.state !== 'playing') {
          sendJson(ws, { type: 'JOIN_REJECTED', reason: 'Nessuna partita attiva da osservare.' });
          return;
        }
        const simCode = room.simHostCode || room.hostCode;
        const simWs = clientsByCode.get(simCode);
        if (simWs && simWs.readyState === WebSocket.OPEN) {
          sendJson(simWs, { type: 'SPECTATE_REQUEST', code: meta.code, name: meta.name });
        }
        return;
      }

      if (msg.type === 'RETURN_LOBBY') {
        if (room.hostCode !== meta.code && room.simHostCode !== meta.code) return;
        room.state = 'lobby';
        room.simHostCode = null;
        for (const m of room.members) {
          m.inMatch = false;
          m.ready = m.isHost;
        }
        broadcastRoom(room, { type: 'RETURN_LOBBY' }, meta.code);
        broadcastRoom(room, buildLobbyStatePayload(room));
        return;
      }

      const activeSimCode = room.state === 'playing' && room.simHostCode ? room.simHostCode : room.hostCode;

      if (HOST_BROADCAST_TYPES.has(msg.type)) {
        if (activeSimCode !== meta.code && room.hostCode !== meta.code) return;
        if (msg.type === 'MATCH_END') {
          room.state = 'lobby';
          room.simHostCode = null;
          for (const m of room.members) {
            m.inMatch = false;
            m.ready = m.isHost;
          }
        }
        broadcastRoom(room, msg, meta.code, DROPPABLE_HIGH_FREQ.has(msg.type));
        if (msg.type === 'MATCH_END') {
          broadcastRoom(room, buildLobbyStatePayload(room));
        }
        return;
      }

      if (HOST_TARGETED_TYPES.has(msg.type)) {
        if (activeSimCode !== meta.code && room.hostCode !== meta.code) return;
        const targetCode = String(msg.targetCode || '').toUpperCase();
        const target = clientsByCode.get(targetCode);
        if (target && target._meta.roomId === room.id) {
          if (msg.type === 'SPECTATE_SYNC') {
            const tm = room.members.find((x) => x.code === targetCode);
            if (tm) tm.inMatch = true;
            sendJson(target, msg, false);
            broadcastRoom(room, buildLobbyStatePayload(room));
            return;
          }
          sendJson(target, msg, false);
        }
        return;
      }

      if (CLIENT_TO_HOST_TYPES.has(msg.type)) {
        const simWs = clientsByCode.get(activeSimCode);
        if (simWs && simWs !== ws && simWs.readyState === WebSocket.OPEN) {
          sendJson(simWs, { ...msg, code: meta.code }, DROPPABLE_HIGH_FREQ.has(msg.type));
        }
      }
    });

    ws.on('close', () => {
      const meta = ws._meta;
      if (meta.code && clientsByCode.get(meta.code) === ws) {
        clientsByCode.delete(meta.code);
      }
      removeClientFromCurrentRoom(meta, 'disconnected');
      if (meta.code) notifyFriendsPresence(meta.code);
      broadcastDirectoryUpdate();
    });
  });

  const sweepTimer = setInterval(() => {
    const now = Date.now();
    for (const ws of wss.clients) {
      if (!ws.isAlive && now - ws._meta.lastSeen > 22000) {
        try {
          ws.terminate();
        } catch {}
        continue;
      }
      ws.isAlive = false;
      try {
        ws.ping();
      } catch {}
    }
  }, 7000);
  sweepTimer.unref();

  return {
    httpServer,
    wss,
    close: () =>
      new Promise((resolve) => {
        clearInterval(sweepTimer);
        if (directoryTimer) clearTimeout(directoryTimer);
        if (saveTimer) flushPersistNow();
        for (const ws of wss.clients) {
          try {
            ws.terminate();
          } catch {}
        }
        wss.close(() => httpServer.close(resolve));
      }),
  };
}

if (require.main === module) {
  const PORT = parseInt(process.env.PORT || '3000', 10);
  const srv = createCalvanicoServer({
    persistPath: path.join(__dirname, 'data', 'social_db.json'),
  });
  const shutdown = () => {
    srv.close().finally(() => process.exit(0));
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  srv.httpServer.listen(PORT, '0.0.0.0', () => {
    console.log('\n=== FIVE NIGHTS AT CALVANICO — ONLINE SERVER ===');
    console.log(`Locale: http://localhost:${PORT}`);
    for (const u of getLanUrls(PORT)) {
      console.log(`LAN:    ${u}`);
    }
    console.log('================================================\n');
  });
}

module.exports = { createCalvanicoServer };
