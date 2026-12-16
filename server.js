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
]);

const HOST_TARGETED_TYPES = new Set([
  'JUMPSCARE',
  'GIVE_BATTERY',
  'GIVE_COFFEE',
  'GIVE_AMMO',
  'GIVE_MEDKIT',
  'PLAYER_HIT',
]);

const CLIENT_TO_HOST_TYPES = new Set([
  'PLAYER_MOVE',
  'INTERACT',
  'FUSE_PROGRESS',
  'REVIVE_PLAYER',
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
]);

const DROPPABLE_HIGH_FREQ = new Set(['FAST_TICK', 'PLAYER_MOVE']);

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

function createCalvanicoServer() {
  const clientsByCode = new Map();
  const rooms = new Map();

  function getPublicRoomsSummary() {
    const out = [];
    for (const room of rooms.values()) {
      if (room.settings.publicRoom && room.state === 'lobby' && room.members.length < 4) {
        const host = room.members.find((m) => m.code === room.hostCode);
        out.push({
          roomId: room.id,
          hostCode: room.hostCode,
          hostName: host ? host.name : room.hostCode,
          count: room.members.length,
          max: 4,
          night: room.settings.night,
        });
      }
    }
    return out;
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
    // Prevent slow Wi-Fi clients from building up stale movement buffers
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

  function buildLobbyStatePayload(room) {
    return {
      type: 'LOBBY_STATE',
      roomId: room.id,
      hostCode: room.hostCode,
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
      state: 'lobby',
      members: [
        {
          code: meta.code,
          name: meta.name,
          skin: meta.skin || 'guard',
          ready: true,
          isHost: true,
        },
      ],
      settings: {
        night: 1,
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
    room.members = room.members.filter((m) => m.code !== meta.code);

    if (room.members.length === 0) {
      rooms.delete(room.id);
      return;
    }

    if (wasHost) {
      if (room.state === 'playing') {
        broadcastRoom(room, { type: 'HOST_LEFT', reason: "L'Host si è disconnesso." });
        for (const rem of room.members) {
          const remWs = clientsByCode.get(rem.code);
          if (remWs && remWs._meta) {
            remWs._meta.roomId = null;
            const solo = createSoloRoomForClient(remWs._meta);
            sendJson(remWs, buildLobbyStatePayload(solo));
          }
        }
        rooms.delete(room.id);
        return;
      }
      const nextHost = room.members[0];
      room.hostCode = nextHost.code;
      nextHost.isHost = true;
      nextHost.ready = true;
    }

    broadcastRoom(room, {
      type: 'PLAYER_LEFT',
      code: meta.code,
      name: meta.name,
      reason,
    });
    broadcastRoom(room, buildLobbyStatePayload(room));
  }

  wss.on('connection', (ws) => {
    ws.isAlive = true;
    ws._meta = {
      code: null,
      name: 'Giocatore',
      skin: 'guard',
      roomId: null,
      lastSeen: Date.now(),
    };

    ws.on('error', () => {
      // Absorb network reset errors cleanly on flaky Wi-Fi
    });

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
        const code = String(msg.code || '').trim().toUpperCase().slice(0, 20);
        if (!code) return;
        const name = String(msg.name || code).trim().slice(0, 16) || code;
        const skin = String(msg.skin || 'guard');

        const prevWs = clientsByCode.get(code);
        if (prevWs && prevWs !== ws) {
          removeClientFromCurrentRoom(prevWs._meta, 'replaced');
          try {
            prevWs.close(4000, 'Session replaced');
          } catch {}
        }

        meta.code = code;
        meta.name = name;
        meta.skin = skin;
        clientsByCode.set(code, ws);

        // If reconnecting to a specific room that still exists in lobby, rejoin cleanly
        let joinedRoom = null;
        if (msg.rejoinRoomId) {
          const tgt = rooms.get(String(msg.rejoinRoomId).trim().toUpperCase());
          if (tgt && tgt.state === 'lobby' && tgt.members.length < 4 && tgt.id !== code) {
            tgt.members = tgt.members.filter((m) => m.code !== code);
            tgt.members.push({
              code,
              name,
              skin,
              ready: false,
              isHost: false,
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
          code,
          roomId: room.id,
          lanUrls: getLanUrls(port),
        });
        if (joinedRoom) {
          broadcastRoom(room, buildLobbyStatePayload(room));
        } else {
          sendJson(ws, buildLobbyStatePayload(room));
        }
        return;
      }

      if (!meta.code) return;

      if (msg.type === 'UPDATE_PROFILE') {
        if (msg.name) meta.name = String(msg.name).trim().slice(0, 16) || meta.name;
        if (msg.skin) meta.skin = String(msg.skin);
        const room = rooms.get(meta.roomId);
        if (room) {
          const m = room.members.find((x) => x.code === meta.code);
          if (m) {
            m.name = meta.name;
            m.skin = meta.skin;
          }
          broadcastRoom(room, buildLobbyStatePayload(room));
        }
        return;
      }

      if (msg.type === 'CHECK_ONLINE') {
        const codes = Array.isArray(msg.codes) ? msg.codes : [];
        const statuses = {};
        for (const c of codes) {
          const uc = String(c).toUpperCase();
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

      if (msg.type === 'LIST_ROOMS') {
        sendJson(ws, { type: 'ROOMS_LIST', rooms: getPublicRoomsSummary() });
        return;
      }

      if (msg.type === 'INVITE') {
        const toCode = String(msg.toCode || '').toUpperCase();
        const target = clientsByCode.get(toCode);
        if (!target || target.readyState !== WebSocket.OPEN) {
          sendJson(ws, { type: 'INVITE_ERROR', reason: `${toCode} è offline.` });
          return;
        }
        sendJson(target, {
          type: 'INVITE',
          fromCode: meta.code,
          fromName: meta.name,
          hostCode: msg.hostCode || meta.roomId || meta.code,
          roomId: meta.roomId || meta.code,
        });
        return;
      }

      if (msg.type === 'INVITE_DECLINED') {
        const target = clientsByCode.get(String(msg.toCode || '').toUpperCase());
        if (target) {
          sendJson(target, {
            type: 'INVITE_DECLINED',
            fromCode: meta.code,
            fromName: meta.name,
          });
        }
        return;
      }

      if (msg.type === 'CREATE_ROOM' || msg.type === 'LEAVE_ROOM') {
        removeClientFromCurrentRoom(meta, 'left');
        const room = createSoloRoomForClient(meta);
        sendJson(ws, buildLobbyStatePayload(room));
        return;
      }

      if (msg.type === 'JOIN_ROOM') {
        const targetId = String(msg.roomId || '').trim().toUpperCase();
        let targetRoom = rooms.get(targetId);
        if (!targetRoom) {
          const hostClient = clientsByCode.get(targetId);
          if (hostClient && hostClient._meta.roomId) {
            targetRoom = rooms.get(hostClient._meta.roomId);
          }
        }
        if (!targetRoom) {
          sendJson(ws, { type: 'JOIN_REJECTED', reason: 'Stanza o codice non trovato.' });
          return;
        }
        if (targetRoom.id === meta.roomId) return;
        if (targetRoom.state !== 'lobby') {
          sendJson(ws, { type: 'JOIN_REJECTED', reason: 'Partita già in corso!' });
          return;
        }
        if (targetRoom.members.length >= 4) {
          sendJson(ws, { type: 'JOIN_REJECTED', reason: 'Squadra piena (max 4 giocatori)!' });
          return;
        }

        removeClientFromCurrentRoom(meta, 'switched');
        targetRoom.members = targetRoom.members.filter((m) => m.code !== meta.code);
        targetRoom.members.push({
          code: meta.code,
          name: meta.name,
          skin: meta.skin,
          ready: false,
          isHost: false,
        });
        meta.roomId = targetRoom.id;
        broadcastRoom(targetRoom, buildLobbyStatePayload(targetRoom));
        return;
      }

      const room = rooms.get(meta.roomId);
      if (!room) return;

      if (msg.type === 'CHANGE_SKIN') {
        meta.skin = String(msg.skin || 'guard');
        const m = room.members.find((x) => x.code === meta.code);
        if (m) m.skin = meta.skin;
        broadcastRoom(room, buildLobbyStatePayload(room));
        return;
      }

      if (msg.type === 'TOGGLE_READY') {
        const m = room.members.find((x) => x.code === meta.code);
        if (m && !m.isHost) {
          m.ready = typeof msg.ready === 'boolean' ? msg.ready : !m.ready;
          broadcastRoom(room, buildLobbyStatePayload(room));
        }
        return;
      }

      if (msg.type === 'SET_SETTINGS') {
        if (room.hostCode !== meta.code) return;
        if (typeof msg.night === 'number') room.settings.night = Math.max(1, Math.min(5, msg.night));
        if (Array.isArray(msg.activeEntities) && msg.activeEntities.length > 0) {
          room.settings.activeEntities = msg.activeEntities.slice(0, 5);
        }
        if (typeof msg.publicRoom === 'boolean') room.settings.publicRoom = msg.publicRoom;
        broadcastRoom(room, buildLobbyStatePayload(room));
        return;
      }

      if (msg.type === 'LOBBY_CHAT') {
        const text = String(msg.text || '').trim().slice(0, 160);
        if (!text) return;
        broadcastRoom(room, {
          type: 'LOBBY_CHAT',
          fromCode: meta.code,
          fromName: meta.name,
          text,
          ts: Date.now(),
        });
        return;
      }

      if (msg.type === 'START_GAME') {
        if (room.hostCode !== meta.code) return;
        room.state = 'playing';
        // Only send to non-host clients (host starts locally) unless tests expect broadcast;
        // Broadcast to all OTHER members? Wait: keep broadcastRoom for full compatibility!
        broadcastRoom(room, {
          type: 'START_GAME',
          initState: msg.initState,
          settings: room.settings,
        }, meta.code);
        return;
      }

      if (msg.type === 'RETURN_LOBBY') {
        if (room.hostCode !== meta.code) return;
        room.state = 'lobby';
        for (const m of room.members) {
          m.ready = m.isHost;
        }
        broadcastRoom(room, { type: 'RETURN_LOBBY' }, meta.code);
        broadcastRoom(room, buildLobbyStatePayload(room));
        return;
      }

      // Host -> Clients authoritative relays
      if (HOST_BROADCAST_TYPES.has(msg.type)) {
        if (room.hostCode !== meta.code) return;
        broadcastRoom(room, msg, meta.code, DROPPABLE_HIGH_FREQ.has(msg.type));
        return;
      }

      if (HOST_TARGETED_TYPES.has(msg.type)) {
        if (room.hostCode !== meta.code) return;
        const target = clientsByCode.get(String(msg.targetCode || '').toUpperCase());
        if (target && target._meta.roomId === room.id) {
          sendJson(target, msg, false);
        }
        return;
      }

      // Client -> Host authoritative action relays
      if (CLIENT_TO_HOST_TYPES.has(msg.type)) {
        const hostWs = clientsByCode.get(room.hostCode);
        if (hostWs && hostWs !== ws && hostWs.readyState === WebSocket.OPEN) {
          sendJson(hostWs, { ...msg, code: meta.code }, DROPPABLE_HIGH_FREQ.has(msg.type));
        }
      }
    });

    ws.on('close', () => {
      const meta = ws._meta;
      if (meta.code && clientsByCode.get(meta.code) === ws) {
        clientsByCode.delete(meta.code);
      }
      removeClientFromCurrentRoom(meta, 'disconnected');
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
  const srv = createCalvanicoServer();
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
