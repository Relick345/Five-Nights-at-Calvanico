const PEER_PREFIX = 'fnac-calv-v3-';

const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ],
  iceCandidatePoolSize: 6,
};

const HIGH_FREQ_TYPES = new Set(['FAST_TICK', 'PLAYER_MOVE']);

function sendUnreliableFast(conn, payload) {
  if (!conn || !conn.open) return false;
  const dc = conn.dataChannel;
  if (dc && dc.bufferedAmount > 8192) return false;
  try {
    conn.send(payload);
    return true;
  } catch {
    return false;
  }
}

export function createUnthrottledTicker(callback, intervalMs = 50) {
  try {
    const src = `setInterval(() => postMessage(1), ${intervalMs});`;
    const blob = new Blob([src], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    worker.onmessage = () => callback();
    return () => {
      worker.terminate();
      URL.revokeObjectURL(url);
    };
  } catch {
    const id = setInterval(callback, intervalMs);
    return () => clearInterval(id);
  }
}

export class CalvanicoNetwork {
  constructor(handlers) {
    this.handlers = handlers || {};
    this.transport = 'detecting'; // 'ws' | 'p2p'
    this.connected = false;
    this.rttMs = null;
    this.destroyed = false;

    this.code = '';
    this.name = 'Giocatore';
    this.skin = 'guard';

    this.isHost = true;
    this.roomId = '';
    this.roomState = 'lobby';
    this.members = [];
    this.settings = {
      night: 1,
      activeEntities: ['gaudieri', 'ziobenni'],
      publicRoom: true,
    };

    // Primary WebSocket state (works across all Wi-Fi / 4G / NAT / firewalls)
    this.ws = null;
    this.wsReconnectTimer = null;
    this.wsReconnectAttempt = 0;
    this.wsOutQueue = [];
    this.wsPingTimer = null;

    // Fallback PeerJS P2P state (for static hosting without server.js)
    this.peer = null;
    this.hostConn = null;
    this.clientConns = new Map();
    this.p2pPingTimer = null;
    this.idRetryCount = 0;

    this._onOnline = () => {
      if (this.destroyed || !this.code) return;
      if (this.transport === 'ws' && (!this.ws || this.ws.readyState !== WebSocket.OPEN)) {
        this.wsReconnectAttempt = 0;
        this._connectWs();
      } else if (this.transport === 'p2p' && this.peer && this.peer.disconnected && !this.peer.destroyed) {
        try { this.peer.reconnect(); } catch {}
      }
    };
    window.addEventListener('online', this._onOnline);
    window.addEventListener('pagehide', () => this.destroy());
  }

  destroy() {
    this.destroyed = true;
    window.removeEventListener('online', this._onOnline);
    if (this.wsReconnectTimer) {
      clearTimeout(this.wsReconnectTimer);
      this.wsReconnectTimer = null;
    }
    if (this.wsPingTimer) {
      clearInterval(this.wsPingTimer);
      this.wsPingTimer = null;
    }
    if (this.p2pPingTimer) {
      clearInterval(this.p2pPingTimer);
      this.p2pPingTimer = null;
    }
    if (this.ws) {
      try { this.ws.close(1000, 'Leaving'); } catch {}
      this.ws = null;
    }
    if (this.hostConn) {
      try { this.hostConn.close(); } catch {}
      this.hostConn = null;
    }
    for (const c of this.clientConns.values()) {
      try { c.close(); } catch {}
    }
    this.clientConns.clear();
    if (this.peer) {
      try { this.peer.destroy(); } catch {}
      this.peer = null;
    }
  }

  async connect({ code, name, skin }) {
    this.destroyed = false;
    this.code = String(code || '').trim().toUpperCase();
    this.name = String(name || this.code).trim().slice(0, 16);
    this.skin = skin || 'guard';
    this.idRetryCount = 0;
    this.wsReconnectAttempt = 0;

    this._resetToSoloHostRoom(false);
    this._notifyConn(false, null, 'Connessione al server...');

    // Detect if our WebSocket server is live on the current host (fixes all cross-WiFi / NAT issues!)
    const hasServer = await this._probeBackendServer();
    if (this.destroyed) return;

    if (hasServer) {
      this.transport = 'ws';
      this._connectWs();
    } else {
      this.transport = 'p2p';
      this._initPeer(PEER_PREFIX + this.code);
    }
  }

  async _probeBackendServer() {
    if (location.protocol === 'file:') return false;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 2200);
      const res = await fetch('/api/status', { cache: 'no-store', signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) return false;
      const data = await res.json();
      return Boolean(data && data.ok);
    } catch {
      return false;
    }
  }

  // =========================================================
  // PRIMARY TRANSPORT: RELIABLE WEBSOCKET (WORKS ON ANY WI-FI)
  // =========================================================
  _connectWs() {
    if (this.destroyed) return;
    if (this.wsReconnectTimer) {
      clearTimeout(this.wsReconnectTimer);
      this.wsReconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.close();
      } catch {}
      this.ws = null;
    }

    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${location.host}`;

    let ws;
    try {
      ws = new WebSocket(wsUrl);
    } catch {
      this._scheduleWsReconnect();
      return;
    }
    this.ws = ws;

    const connectGuard = setTimeout(() => {
      if (ws.readyState !== WebSocket.OPEN) {
        try { ws.close(); } catch {}
      }
    }, 6000);

    ws.onopen = () => {
      clearTimeout(connectGuard);
      this.connected = true;
      this.wsReconnectAttempt = 0;
      const rejoinRoomId = !this.isHost && this.roomId && this.roomId !== this.code ? this.roomId : undefined;
      ws.send(
        JSON.stringify({
          type: 'REGISTER',
          code: this.code,
          name: this.name,
          skin: this.skin,
          rejoinRoomId,
        })
      );
      this._flushWsQueue();
      this._startWsPing();
      this._notifyConn(true, this.rttMs, 'Server Online (Wi-Fi stabile)');
    };

    ws.onmessage = (ev) => {
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'PONG') {
        if (typeof msg.ts === 'number') {
          this.rttMs = Math.max(1, Date.now() - msg.ts);
          this._notifyConn(true, this.rttMs, 'Server Online (Wi-Fi stabile)');
        }
        return;
      }

      if (msg.type === 'LOBBY_STATE') {
        this.roomId = msg.roomId || this.code;
        this.isHost = msg.hostCode === this.code;
        this.roomState = msg.state || 'lobby';
        this.members = msg.members || [];
        if (msg.settings) this.settings = msg.settings;
      } else if (msg.type === 'START_GAME') {
        this.roomState = 'playing';
      } else if (msg.type === 'RETURN_LOBBY') {
        this.roomState = 'lobby';
      }

      this._emit(msg);
    };

    ws.onerror = () => {
      // Handled cleanly in onclose
    };

    ws.onclose = (ev) => {
      clearTimeout(connectGuard);
      if (this.ws !== ws) return;
      this.connected = false;
      this.rttMs = null;
      if (this.wsPingTimer) {
        clearInterval(this.wsPingTimer);
        this.wsPingTimer = null;
      }
      if (this.destroyed || ev.code === 4000) return;
      this._notifyConn(false, null, 'Riconnessione Wi-Fi in corso...');
      this._scheduleWsReconnect();
    };
  }

  _scheduleWsReconnect() {
    if (this.destroyed || this.wsReconnectTimer) return;
    this.wsReconnectAttempt++;
    const delay = Math.min(5000, 600 * Math.pow(1.5, Math.min(this.wsReconnectAttempt, 6)));
    this.wsReconnectTimer = setTimeout(() => {
      this.wsReconnectTimer = null;
      this._connectWs();
    }, delay);
  }

  _startWsPing() {
    if (this.wsPingTimer) clearInterval(this.wsPingTimer);
    this.wsPingTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'PING', ts: Date.now() }));
      }
    }, 2500);
  }

  _flushWsQueue() {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    while (this.wsOutQueue.length > 0) {
      const payload = this.wsOutQueue.shift();
      try {
        this.ws.send(JSON.stringify(payload));
      } catch {
        break;
      }
    }
  }

  _sendWs(payload) {
    const isHighFreq = HIGH_FREQ_TYPES.has(payload.type);
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      if (!isHighFreq && this.wsOutQueue.length < 30) {
        this.wsOutQueue.push(payload);
      }
      return false;
    }
    if (isHighFreq && this.ws.bufferedAmount > 16384) return false;
    try {
      this.ws.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  // =========================================================
  // FALLBACK TRANSPORT: PEERJS P2P (STATIC HOSTING ONLY)
  // =========================================================
  _initPeer(peerId) {
    if (this.peer) {
      try { this.peer.destroy(); } catch {}
    }
    if (typeof window.Peer !== 'function') {
      this._notifyConn(false, null, 'Modalità Offline (Solo)');
      this._emit({ type: 'REGISTERED', code: this.code, roomId: this.roomId });
      return;
    }

    const peer = new window.Peer(peerId, {
      debug: 0,
      config: ICE_CONFIG,
    });
    this.peer = peer;

    peer.on('open', () => {
      this.connected = true;
      this.idRetryCount = 0;
      this._notifyConn(true, this.rttMs, 'Connesso P2P (Cross-WiFi)');
      this._startP2PPingLoop();
      this._emit({ type: 'REGISTERED', code: this.code, roomId: this.roomId });
    });

    peer.on('disconnected', () => {
      this.connected = false;
      this._notifyConn(false, null, 'Riconnessione P2P...');
      if (this.peer && !this.peer.destroyed && !this.destroyed) {
        setTimeout(() => {
          try { this.peer.reconnect(); } catch {}
        }, 1200);
      }
    });

    peer.on('error', (err) => {
      if (err && err.type === 'unavailable-id') {
        this.idRetryCount++;
        if (this.idRetryCount <= 2) {
          setTimeout(() => this._initPeer(PEER_PREFIX + this.code), 1500);
        } else {
          const altCode = `${this.code.slice(0, 5)}-${Math.floor(1000 + Math.random() * 9000)}`;
          this.code = altCode;
          this._resetToSoloHostRoom();
          this._initPeer(PEER_PREFIX + this.code);
        }
      } else if (err && err.type === 'peer-unavailable') {
        this._emit({ type: 'JOIN_REJECTED', reason: 'Amico offline o codice non raggiungibile.' });
      }
    });

    peer.on('connection', (conn) => {
      this._bindIncomingConn(conn);
    });
  }

  _startP2PPingLoop() {
    if (this.p2pPingTimer) clearInterval(this.p2pPingTimer);
    this.p2pPingTimer = setInterval(() => {
      const ts = Date.now();
      if (!this.isHost && this.hostConn && this.hostConn.open) {
        sendUnreliableFast(this.hostConn, { type: 'P2P_PING', ts });
      } else if (this.isHost && this.clientConns.size > 0) {
        for (const c of this.clientConns.values()) {
          if (c.open) sendUnreliableFast(c, { type: 'P2P_PING', ts });
        }
      } else {
        this.rttMs = null;
        this._notifyConn(this.connected, null, 'Connesso P2P (Cross-WiFi)');
      }
    }, 2000);
  }

  _notifyConn(connected, rttMs, label = '') {
    if (this.handlers.onConnectionChange) {
      this.handlers.onConnectionChange(connected, rttMs, label);
    }
  }

  _emit(msg) {
    if (this.handlers.onMessage) this.handlers.onMessage(msg);
  }

  _resetToSoloHostRoom(emitNow = true) {
    if (this.hostConn) {
      try { this.hostConn.close(); } catch {}
      this.hostConn = null;
    }
    for (const c of this.clientConns.values()) {
      try { c.close(); } catch {}
    }
    this.clientConns.clear();
    this.isHost = true;
    this.roomId = this.code;
    this.roomState = 'lobby';
    this.members = [
      {
        code: this.code,
        name: this.name,
        skin: this.skin,
        ready: true,
        isHost: true,
      },
    ];
    if (emitNow) this._emitLobbyState();
  }

  _buildLobbyState() {
    return {
      type: 'LOBBY_STATE',
      roomId: this.roomId,
      hostCode: this.isHost ? this.code : this.roomId,
      state: this.roomState,
      members: this.members,
      settings: this.settings,
    };
  }

  _emitLobbyState() {
    const st = this._buildLobbyState();
    this._emit(st);
    if (this.isHost) this._broadcastClients(st);
  }

  _broadcastClients(payload, excludeCode = null, fast = false) {
    for (const [code, conn] of this.clientConns.entries()) {
      if (excludeCode && code === excludeCode) continue;
      if (!conn.open) continue;
      if (fast) sendUnreliableFast(conn, payload);
      else conn.send(payload);
    }
  }

  _bindIncomingConn(conn) {
    conn.on('data', (data) => {
      if (!data || typeof data.type !== 'string') return;

      if (data.type === 'P2P_PING') {
        if (conn.open) conn.send({ type: 'P2P_PONG', ts: data.ts });
        return;
      }
      if (data.type === 'P2P_PONG') {
        this.rttMs = Math.max(1, Date.now() - data.ts);
        this._notifyConn(this.connected, this.rttMs, 'Connesso P2P (Cross-WiFi)');
        return;
      }
      if (data.type === 'ONLINE_PROBE') {
        if (conn.open) {
          conn.send({
            type: 'ONLINE_PROBE_ACK',
            code: this.code,
            name: this.name,
            inGame: this.roomState === 'playing',
            roomId: this.roomId,
          });
        }
        return;
      }
      if (data.type === 'INVITE') {
        this._emit({
          type: 'INVITE',
          fromCode: data.fromCode,
          fromName: data.fromName,
          hostCode: data.hostCode,
          roomId: data.roomId || data.hostCode,
        });
        return;
      }
      if (data.type === 'INVITE_DECLINED') {
        this._emit({ type: 'INVITE_DECLINED', fromCode: data.fromCode, fromName: data.fromName });
        return;
      }

      if (data.type === 'JOIN_REQUEST') {
        if (!this.isHost || this.roomState !== 'lobby' || this.members.length >= 4) {
          if (conn.open) {
            conn.send({
              type: 'JOIN_REJECTED',
              reason: this.roomState !== 'lobby' ? 'Partita già in corso!' : 'Squadra piena (max 4)!',
            });
          }
          setTimeout(() => { try { conn.close(); } catch {} }, 200);
          return;
        }
        const joinCode = String(data.code || '').toUpperCase();
        const joinName = String(data.name || joinCode).slice(0, 16);
        const joinSkin = data.skin || 'guard';

        conn._playerCode = joinCode;
        conn._playerName = joinName;
        this.clientConns.set(joinCode, conn);

        this.members = this.members.filter((m) => m.code !== joinCode);
        this.members.push({
          code: joinCode,
          name: joinName,
          skin: joinSkin,
          ready: false,
          isHost: false,
        });
        this._emitLobbyState();
        return;
      }

      if (!this.isHost) return;
      const senderCode = conn._playerCode || data.code;
      if (!senderCode) return;

      if (data.type === 'CHANGE_SKIN') {
        const m = this.members.find((x) => x.code === senderCode);
        if (m) {
          m.skin = data.skin;
          this._emitLobbyState();
        }
        return;
      }
      if (data.type === 'TOGGLE_READY') {
        const m = this.members.find((x) => x.code === senderCode);
        if (m && !m.isHost) {
          m.ready = typeof data.ready === 'boolean' ? data.ready : !m.ready;
          this._emitLobbyState();
        }
        return;
      }
      if (data.type === 'UPDATE_PROFILE') {
        const m = this.members.find((x) => x.code === senderCode);
        if (m) {
          if (data.name) m.name = String(data.name).slice(0, 16);
          if (data.skin) m.skin = data.skin;
          this._emitLobbyState();
        }
        return;
      }
      if (data.type === 'LOBBY_CHAT') {
        const chatMsg = {
          type: 'LOBBY_CHAT',
          fromCode: senderCode,
          fromName: data.fromName || senderCode,
          text: String(data.text || '').slice(0, 160),
        };
        this._emit(chatMsg);
        this._broadcastClients(chatMsg, senderCode);
        return;
      }

      this._emit({ ...data, code: senderCode });
    });

    conn.on('close', () => {
      const cCode = conn._playerCode;
      if (cCode && this.clientConns.get(cCode) === conn) {
        this.clientConns.delete(cCode);
        this.members = this.members.filter((m) => m.code !== cCode);
        this._emit({ type: 'PLAYER_LEFT', code: cCode, name: conn._playerName || cCode });
        this._emitLobbyState();
      }
    });
  }

  _joinHostPeer(targetCode) {
    const cleanTarget = String(targetCode || '').trim().toUpperCase();
    if (!cleanTarget || cleanTarget === this.code) return;
    if (!this.peer || !this.connected) {
      this._emit({ type: 'JOIN_REJECTED', reason: 'Connessione P2P non ancora pronta.' });
      return;
    }

    if (this.hostConn) {
      try { this.hostConn.close(); } catch {}
      this.hostConn = null;
    }
    for (const c of this.clientConns.values()) {
      try { c.close(); } catch {}
    }
    this.clientConns.clear();

    this.isHost = false;
    this.roomId = cleanTarget;
    const conn = this.peer.connect(PEER_PREFIX + cleanTarget, { reliable: true });
    this.hostConn = conn;

    const joinTimeout = setTimeout(() => {
      if (!conn.open && this.hostConn === conn) {
        this._emit({ type: 'JOIN_REJECTED', reason: `Impossibile connettersi a ${cleanTarget}.` });
        this._resetToSoloHostRoom();
      }
    }, 8000);

    conn.on('open', () => {
      clearTimeout(joinTimeout);
      conn.send({
        type: 'JOIN_REQUEST',
        code: this.code,
        name: this.name,
        skin: this.skin,
      });
      conn.send({ type: 'P2P_PING', ts: Date.now() });
    });

    conn.on('data', (data) => {
      if (!data || typeof data.type !== 'string') return;
      if (data.type === 'P2P_PING') {
        if (conn.open) sendUnreliableFast(conn, { type: 'P2P_PONG', ts: data.ts });
        return;
      }
      if (data.type === 'P2P_PONG') {
        this.rttMs = Math.max(1, Date.now() - data.ts);
        this._notifyConn(this.connected, this.rttMs, 'Connesso P2P (Cross-WiFi)');
        return;
      }
      if (data.type === 'LOBBY_STATE') {
        this.roomId = data.roomId;
        this.roomState = data.state || 'lobby';
        this.members = data.members || [];
        if (data.settings) this.settings = data.settings;
        this._emit(data);
        return;
      }
      if (data.type === 'JOIN_REJECTED') {
        clearTimeout(joinTimeout);
        this._resetToSoloHostRoom();
        this._emit(data);
        return;
      }
      if (data.type === 'START_GAME') {
        this.roomState = 'playing';
      } else if (data.type === 'RETURN_LOBBY') {
        this.roomState = 'lobby';
      }
      this._emit(data);
    });

    conn.on('close', () => {
      clearTimeout(joinTimeout);
      if (!this.isHost && this.hostConn === conn) {
        this.hostConn = null;
        this._emit({ type: 'HOST_LEFT', reason: "L'Host ha chiuso la lobby." });
        this._resetToSoloHostRoom();
      }
    });
  }

  _probeOnlineFriends(codes) {
    if (!this.peer || !this.connected || !Array.isArray(codes) || codes.length === 0) return;
    const statuses = {};
    let pending = codes.length;

    const finishOne = () => {
      pending--;
      if (pending <= 0) this._emit({ type: 'ONLINE_STATUS', statuses });
    };

    for (const rawCode of codes) {
      const uc = String(rawCode).toUpperCase();
      if (uc === this.code) {
        statuses[uc] = { online: true, inGame: this.roomState === 'playing', name: this.name };
        finishOne();
        continue;
      }
      const existingClient = this.clientConns.get(uc);
      if (existingClient && existingClient.open) {
        const m = this.members.find((x) => x.code === uc);
        statuses[uc] = { online: true, inGame: this.roomState === 'playing', name: m ? m.name : uc };
        finishOne();
        continue;
      }

      let done = false;
      const pConn = this.peer.connect(PEER_PREFIX + uc, { reliable: true });
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        statuses[uc] = { online: false, inGame: false };
        try { pConn.close(); } catch {}
        finishOne();
      }, 1800);

      pConn.on('open', () => pConn.send({ type: 'ONLINE_PROBE' }));
      pConn.on('data', (d) => {
        if (!done && d && d.type === 'ONLINE_PROBE_ACK') {
          done = true;
          clearTimeout(timer);
          statuses[uc] = { online: true, inGame: !!d.inGame, name: d.name, roomId: d.roomId };
          try { pConn.close(); } catch {}
          finishOne();
        }
      });
      pConn.on('error', () => {
        if (!done) {
          done = true;
          clearTimeout(timer);
          statuses[uc] = { online: false, inGame: false };
          finishOne();
        }
      });
    }
  }

  updateProfile({ name, skin }) {
    if (name) this.name = String(name).trim().slice(0, 16);
    if (skin) this.skin = skin;

    if (this.transport === 'ws') {
      this._sendWs({ type: 'UPDATE_PROFILE', name: this.name, skin: this.skin });
      return;
    }

    if (this.isHost) {
      const m = this.members.find((x) => x.code === this.code);
      if (m) {
        m.name = this.name;
        m.skin = this.skin;
        this._emitLobbyState();
      }
    } else if (this.hostConn && this.hostConn.open) {
      this.hostConn.send({ type: 'UPDATE_PROFILE', name: this.name, skin: this.skin });
    }
  }

  send(payload) {
    if (!payload || !payload.type) return false;

    if (this.transport === 'ws') {
      if (payload.type === 'START_GAME') this.roomState = 'playing';
      if (payload.type === 'RETURN_LOBBY') this.roomState = 'lobby';
      return this._sendWs(payload);
    }

    // P2P fallback routing
    const t = payload.type;
    if (t === 'JOIN_ROOM') {
      this._joinHostPeer(payload.roomId);
      return true;
    }
    if (t === 'LEAVE_ROOM' || t === 'CREATE_ROOM') {
      this._resetToSoloHostRoom();
      return true;
    }
    if (t === 'CHECK_ONLINE') {
      this._probeOnlineFriends(payload.codes || []);
      return true;
    }
    if (t === 'LIST_ROOMS') {
      this._emit({ type: 'ROOMS_LIST', rooms: [] });
      return true;
    }
    if (t === 'INVITE' || t === 'INVITE_DECLINED') {
      if (!this.peer || !this.connected) return false;
      const toCode = String(payload.toCode || '').toUpperCase();
      const ic = this.peer.connect(PEER_PREFIX + toCode, { reliable: true });
      ic.on('open', () => {
        ic.send({
          ...payload,
          fromCode: this.code,
          fromName: this.name,
          roomId: this.roomId || this.code,
        });
        setTimeout(() => { try { ic.close(); } catch {} }, 400);
      });
      ic.on('error', () => {
        if (t === 'INVITE') {
          this._emit({ type: 'INVITE_ERROR', reason: `${toCode} è offline o non raggiungibile.` });
        }
      });
      return true;
    }

    if (t === 'CHANGE_SKIN') {
      this.skin = payload.skin;
      if (this.isHost) {
        const m = this.members.find((x) => x.code === this.code);
        if (m) m.skin = this.skin;
        this._emitLobbyState();
      } else if (this.hostConn && this.hostConn.open) {
        this.hostConn.send(payload);
      }
      return true;
    }

    if (t === 'TOGGLE_READY') {
      if (!this.isHost && this.hostConn && this.hostConn.open) {
        this.hostConn.send(payload);
      }
      return true;
    }

    if (t === 'SET_SETTINGS') {
      if (!this.isHost) return false;
      if (typeof payload.night === 'number') this.settings.night = payload.night;
      if (Array.isArray(payload.activeEntities)) this.settings.activeEntities = payload.activeEntities;
      if (typeof payload.publicRoom === 'boolean') this.settings.publicRoom = payload.publicRoom;
      this._emitLobbyState();
      return true;
    }

    if (t === 'LOBBY_CHAT') {
      const chatMsg = {
        type: 'LOBBY_CHAT',
        fromCode: this.code,
        fromName: this.name,
        text: String(payload.text || '').slice(0, 160),
      };
      if (this.isHost) {
        this._emit(chatMsg);
        this._broadcastClients(chatMsg);
      } else if (this.hostConn && this.hostConn.open) {
        this.hostConn.send(chatMsg);
      }
      return true;
    }

    if (t === 'START_GAME') {
      if (!this.isHost) return false;
      this.roomState = 'playing';
      this._broadcastClients({ ...payload, settings: this.settings });
      return true;
    }
    if (t === 'RETURN_LOBBY') {
      if (!this.isHost) return false;
      this.roomState = 'lobby';
      for (const m of this.members) m.ready = m.isHost;
      this._broadcastClients(payload);
      this._emitLobbyState();
      return true;
    }
    if (t === 'FAST_TICK') {
      if (!this.isHost) return false;
      this._broadcastClients(payload, null, true);
      return true;
    }
    if (
      [
        'WORLD_SYNC',
        'GAME_STATE',
        'GAME_EVENT',
        'MATCH_END',
        'WEAPON_FX',
        'BLOOD_EVENT',
        'TRAP_EVENT',
        'TAUNT_EVENT',
      ].includes(t)
    ) {
      if (!this.isHost) return false;
      this._broadcastClients(payload, null, false);
      return true;
    }
    if (['JUMPSCARE', 'GIVE_BATTERY', 'GIVE_COFFEE', 'GIVE_AMMO', 'GIVE_MEDKIT', 'PLAYER_HIT'].includes(t)) {
      if (!this.isHost) return false;
      const targetConn = this.clientConns.get(String(payload.targetCode || '').toUpperCase());
      if (targetConn && targetConn.open) targetConn.send(payload);
      return true;
    }

    if (!this.isHost && this.hostConn && this.hostConn.open) {
      if (t === 'PLAYER_MOVE') {
        return sendUnreliableFast(this.hostConn, { ...payload, code: this.code });
      }
      this.hostConn.send({ ...payload, code: this.code });
      return true;
    }
    return false;
  }
}
