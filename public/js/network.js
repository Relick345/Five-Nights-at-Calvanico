const PEER_PREFIX = 'fnac-calv-v3-';
const SERVER_URL_STORAGE_KEY = 'fnac_online_server_url_v1';

export function normalizeServerBaseUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    const withProto = /^https?:\/\//i.test(s) ? s : `https://${s}`;
    const u = new URL(withProto);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
    return `${u.protocol}//${u.host}`;
  } catch {
    return '';
  }
}

export function getOnlineServerBaseUrl() {
  try {
    const q = new URLSearchParams(window.location.search).get('server');
    if (q) {
      const cleanQ = normalizeServerBaseUrl(q);
      if (cleanQ) {
        try { localStorage.setItem(SERVER_URL_STORAGE_KEY, cleanQ); } catch {}
        return cleanQ;
      }
    }
    const saved = localStorage.getItem(SERVER_URL_STORAGE_KEY);
    if (saved) {
      const cleanS = normalizeServerBaseUrl(saved);
      if (cleanS) return cleanS;
    }
  } catch {}
  return '';
}

export function setOnlineServerBaseUrl(raw) {
  const clean = normalizeServerBaseUrl(raw);
  try {
    if (clean) localStorage.setItem(SERVER_URL_STORAGE_KEY, clean);
    else localStorage.removeItem(SERVER_URL_STORAGE_KEY);
  } catch {}
  return clean;
}

export function buildApiUrl(pathname) {
  const base = getOnlineServerBaseUrl();
  const pathStr = pathname.startsWith('/') ? pathname : `/${pathname}`;
  return base ? `${base}${pathStr}` : pathStr;
}

export function getApiCredentialsMode() {
  return getOnlineServerBaseUrl() ? 'include' : 'same-origin';
}

function toPeerId(code) {
  const clean = String(code || 'PLAYER')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '_');
  return PEER_PREFIX + (clean || 'PLAYER');
}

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

const HIGH_FREQ_TYPES = new Set(['FAST_TICK', 'PLAYER_MOVE', 'RACE_TICK', 'RACE_STATE', 'ROY_STATE']);

const P2P_HOST_BROADCAST = new Set([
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
  'VENT_DROP_EVENT',
  'CCTV_CAM_EVENT',
  'DOOR_BANG_EVENT',
  'DOOR_BREACH_EVENT',
  'LOCKER_AMBUSH_EVENT',
  'RACE_TICK',
  'RACE_EVENT',
  'RACE_HAZARD_FX',
  'RACE_FINISH',
  'ROY_TICK',
  'ROY_FINISH',
]);

const P2P_HOST_TARGETED = new Set([
  'JUMPSCARE',
  'GIVE_BATTERY',
  'GIVE_COFFEE',
  'GIVE_AMMO',
  'GIVE_MEDKIT',
  'PLAYER_HIT',
  'FRIENDLY_FIRE_HIT',
  'SPECTATE_SYNC',
  'RACE_HIT',
]);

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
    this.custom = { hat: 'default', glasses: 'none', back: 'none', aura: 'none', color: 'default' };
    this.carConfig = { paint: 'crimson', wheel: 'aero', interior: 'carbon', power: 'v8_track', aero: 'gt_wing' };
    this.clearedNights = [];

    this.isHost = true;
    this.roomId = '';
    this.roomState = 'lobby';
    this.members = [];
    this.settings = {
      mode: 'survival',
      raceTrack: 'calvanico_school',
      raceLaps: 3,
      raceDifficulty: 'normal',
      raceActiveEntities: ['gaudieri', 'ziobenni'],
      royaleTeam: 'solo',
      royalePlayers: 50,
      royaleRanked: true,
      royaleDifficulty: 'normal',
      night: 1,
      difficulty: 'normal',
      friendlyFire: true,
      endless: false,
      activeEntities: ['gaudieri', 'ziobenni'],
      publicRoom: true,
    };

    this.ws = null;
    this.wsReconnectTimer = null;
    this.wsReconnectAttempt = 0;
    this.wsEverConnected = false;
    this.wsOutQueue = [];
    this.wsPingTimer = null;

    this.peer = null;
    this.hostConn = null;
    this.clientConns = new Map();
    this.p2pPingTimer = null;
    this.idRetryCount = 0;
    this.p2pSocial = {
      friends: [],
      incomingRequests: [],
      outgoingRequests: [],
      pendingInvites: [],
    };
    this.p2pPresence = new Map(); // code -> { online, inGame, roomId, name, night, count, max, publicRoom }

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

  disconnect() {
    this.destroyed = true;
    this.connected = false;
    this.rttMs = null;
    this.wsOutQueue = [];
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
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.close(1000, 'Logout');
      } catch {}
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
    this._notifyConn(false, null, 'Disconnesso');
  }

  async connect({ code, accountId, sessionToken, firebaseIdToken, getFirebaseIdToken, cloudFriends, name, token, skin, custom, carConfig, clearedNights }) {
    this.destroyed = false;
    this.name = String(name || code || 'Giocatore').trim().slice(0, 16);
    this.accountId = accountId ? String(accountId).trim().slice(0, 128) : '';
    this.sessionToken = sessionToken ? String(sessionToken) : '';
    this.firebaseIdToken = firebaseIdToken ? String(firebaseIdToken) : '';
    this.getFirebaseIdToken = typeof getFirebaseIdToken === 'function' ? getFirebaseIdToken : null;
    this.cloudFriends = Array.isArray(cloudFriends) ? cloudFriends : [];
    // Preserve exact case-sensitive UID when using an immutable accountId
    this.code = this.accountId || String(code || this.name).trim().toUpperCase();
    this.token = String(token || this.code);
    this.skin = skin || 'guard';
    if (custom) this.custom = { ...custom };
    if (carConfig) this.carConfig = { ...carConfig };
    if (Array.isArray(clearedNights)) this.clearedNights = [...clearedNights];
    this.idRetryCount = 0;
    this.wsReconnectAttempt = 0;
    this.wsEverConnected = false;
    this._loadP2PSocial();

    this._resetToSoloHostRoom(false);
    this._notifyConn(false, null, 'Connessione al server...');

    const hasServer = await this._probeBackendServer();
    if (this.destroyed) return;

    if (hasServer) {
      this.transport = 'ws';
      this._connectWs();
    } else {
      this.transport = 'p2p';
      this._initPeer(toPeerId(this.code));
    }
  }

  _p2pStorageKey() {
    return `fnac_p2p_social_v1_${this.code || 'DEFAULT'}`;
  }

  _loadP2PSocial() {
    try {
      const raw = localStorage.getItem(this._p2pStorageKey());
      if (raw) {
        const parsed = JSON.parse(raw);
        this.p2pSocial = {
          friends: Array.isArray(parsed.friends) ? parsed.friends : [],
          incomingRequests: Array.isArray(parsed.incomingRequests) ? parsed.incomingRequests : [],
          outgoingRequests: Array.isArray(parsed.outgoingRequests) ? parsed.outgoingRequests : [],
          pendingInvites: Array.isArray(parsed.pendingInvites) ? parsed.pendingInvites : [],
        };
        return;
      }
    } catch {}
    this.p2pSocial = { friends: [], incomingRequests: [], outgoingRequests: [], pendingInvites: [] };
  }

  _saveP2PSocial() {
    try {
      localStorage.setItem(this._p2pStorageKey(), JSON.stringify(this.p2pSocial));
    } catch {}
  }

  _emitP2PSocialSync() {
    const friends = this.p2pSocial.friends.map((f) => {
      const st = this.p2pPresence.get(f.code);
      return {
        code: f.code,
        name: st?.name || f.name || f.code,
        online: !!st?.online,
        inGame: !!st?.inGame,
        roomId: st?.roomId || f.code,
      };
    });
    friends.sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
    this._emit({
      type: 'SOCIAL_SYNC',
      friends,
      incomingRequests: [...this.p2pSocial.incomingRequests].sort((a, b) => (b.ts || 0) - (a.ts || 0)),
      outgoingRequests: [...this.p2pSocial.outgoingRequests].sort((a, b) => (b.ts || 0) - (a.ts || 0)),
      pendingInvites: [...this.p2pSocial.pendingInvites].sort((a, b) => (b.ts || 0) - (a.ts || 0)),
    });
  }

  _emitP2PDirectory() {
    const online = [];
    const rooms = [];
    for (const [code, st] of this.p2pPresence.entries()) {
      if (!st?.online || code === this.code) continue;
      online.push({
        code,
        name: st.name || code,
        skin: 'guard',
        inGame: !!st.inGame,
        roomId: st.roomId || code,
      });
      if (!st.inGame && st.publicRoom !== false && (st.count || 1) < (st.max || 8)) {
        rooms.push({
          roomId: st.roomId || code,
          hostCode: st.roomId || code,
          hostName: st.name || code,
          count: st.count || 1,
          max: st.max || 8,
          night: st.night || 1,
          difficulty: st.difficulty || 'normal',
        });
      }
    }
    this._emit({ type: 'ONLINE_LIST', players: online });
    this._emit({ type: 'ROOMS_LIST', rooms });
  }

  async _probeBackendServer() {
    const customBase = getOnlineServerBaseUrl();
    if (!customBase && (location.protocol === 'file:' || /\.github\.io$/i.test(location.hostname))) return false;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 2500);
      const res = await fetch(buildApiUrl('/api/status'), {
        cache: 'no-store',
        credentials: getApiCredentialsMode(),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!res.ok) return false;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('json')) return false;
      const data = await res.json();
      return Boolean(data && data.ok);
    } catch {
      return false;
    }
  }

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

    const customBase = getOnlineServerBaseUrl();
    let wsUrl = '';
    if (customBase) {
      const parsed = new URL(customBase);
      const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      wsUrl = `${wsProto}//${parsed.host}`;
    } else {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      wsUrl = `${proto}//${location.host}`;
    }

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

    ws.onopen = async () => {
      clearTimeout(connectGuard);
      this.connected = true;
      this.wsEverConnected = true;
      this.wsReconnectAttempt = 0;
      let freshFbToken = this.firebaseIdToken || '';
      if (this.getFirebaseIdToken) {
        try {
          const shouldForce = !this.lastFbTokenAt || Date.now() - this.lastFbTokenAt > 40 * 60 * 1000;
          const tok = await this.getFirebaseIdToken(shouldForce);
          if (tok) {
            freshFbToken = tok;
            this.firebaseIdToken = tok;
            this.lastFbTokenAt = Date.now();
          }
        } catch {}
      }
      if (ws.readyState !== WebSocket.OPEN) return;
      const rejoinRoomId = !this.isHost && this.roomId && this.roomId !== this.code ? this.roomId : undefined;
      this._pendingMatchResync = Boolean(rejoinRoomId && this.roomState === 'playing');
      ws.send(
        JSON.stringify({
          type: 'REGISTER',
          code: this.code,
          accountId: this.accountId || undefined,
          sessionToken: this.sessionToken || undefined,
          firebaseIdToken: freshFbToken || undefined,
          cloudFriends: this.cloudFriends?.length ? this.cloudFriends : undefined,
          name: this.name,
          token: this.token,
          skin: this.skin,
          custom: this.custom,
          carConfig: this.carConfig,
          clearedNights: this.clearedNights,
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

      if (msg.type === 'REGISTERED' || msg.type === 'NICK_RENAMED') {
        if (msg.code) this.code = msg.code;
        if (msg.name) this.name = msg.name;
      } else if (msg.type === 'LOBBY_STATE') {
        this.roomId = msg.roomId || this.code;
        this.isHost = msg.hostCode === this.code;
        this.roomState = msg.state || 'lobby';
        this.members = msg.members || [];
        if (msg.settings) this.settings = { ...this.settings, ...msg.settings };
        if (this._pendingMatchResync && this.roomState === 'playing' && !this.isHost) {
          this._pendingMatchResync = false;
          this._sendWs({ type: 'RESYNC_REQUEST' });
        } else if (this.roomState !== 'playing') {
          this._pendingMatchResync = false;
        }
      } else if (msg.type === 'START_GAME') {
        this.roomState = 'playing';
      } else if (msg.type === 'RETURN_LOBBY') {
        this.roomState = 'lobby';
      }

      this._emit(msg);
    };

    ws.onerror = () => {};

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
    if (!this.wsEverConnected && this.wsReconnectAttempt >= 2) {
      this.transport = 'p2p';
      this._notifyConn(false, null, 'Passaggio a P2P (Cross-WiFi)...');
      this._initPeer(toPeerId(this.code));
      return;
    }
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

    const peer = new window.Peer(peerId, { debug: 0, config: ICE_CONFIG });
    this.peer = peer;

    peer.on('open', () => {
      this.connected = true;
      this.idRetryCount = 0;
      this._notifyConn(true, this.rttMs, 'Connesso P2P (Cross-WiFi)');
      this._startP2PPingLoop();
      this._emit({ type: 'REGISTERED', code: this.code, name: this.name, roomId: this.roomId });
      this._emitLobbyState();
      this._emitP2PSocialSync();
      this._probeOnlineFriends(this.p2pSocial.friends.map((f) => f.code));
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
          setTimeout(() => this._initPeer(toPeerId(this.code)), 1500);
        } else {
          const altCode = `${this.code.slice(0, 5)}-${Math.floor(1000 + Math.random() * 9000)}`;
          this.code = altCode;
          this._resetToSoloHostRoom();
          this._initPeer(toPeerId(this.code));
        }
      } else if (err && err.type === 'peer-unavailable') {
        // "is my friend online?" checks end here too: only a room we are really joining deserves a message
        const joining = !this.isHost && this.hostConn && !this.hostConn.open && String(err.message || '').includes(toPeerId(this.roomId));
        if (joining) {
          this._emit({ type: 'JOIN_REJECTED', reason: 'Amico offline o codice non raggiungibile.' });
          this._resetToSoloHostRoom();
        }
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
        custom: this.custom,
        carConfig: this.carConfig,
        clearedNights: this.clearedNights,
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
            night: this.settings.night,
            count: this.members.length,
            max: 8,
            publicRoom: this.settings.publicRoom,
          });
        }
        return;
      }
      if (data.type === 'FRIEND_REQUEST') {
        const fromCode = String(data.fromCode || '').trim().toUpperCase();
        const fromName = String(data.fromName || fromCode).trim().slice(0, 16);
        if (fromCode && fromCode !== this.code) {
          if (this.p2pSocial.friends.some((f) => f.code === fromCode)) return;
          if (!this.p2pSocial.incomingRequests.some((r) => r.fromCode === fromCode)) {
            this.p2pSocial.incomingRequests.push({ fromCode, fromName, ts: Date.now() });
            this._saveP2PSocial();
          }
          this._emitP2PSocialSync();
          this._emit({ type: 'FRIEND_REQUEST', fromCode, fromName });
        }
        return;
      }
      if (data.type === 'FRIEND_ACCEPTED') {
        const fromCode = String(data.fromCode || '').trim().toUpperCase();
        const fromName = String(data.fromName || fromCode).trim().slice(0, 16);
        if (fromCode) {
          this.p2pSocial.outgoingRequests = this.p2pSocial.outgoingRequests.filter((r) => r.toCode !== fromCode);
          this.p2pSocial.incomingRequests = this.p2pSocial.incomingRequests.filter((r) => r.fromCode !== fromCode);
          if (!this.p2pSocial.friends.some((f) => f.code === fromCode)) {
            this.p2pSocial.friends.push({ code: fromCode, name: fromName });
          }
          this.p2pPresence.set(fromCode, {
            ...(this.p2pPresence.get(fromCode) || {}),
            online: true,
            name: fromName,
            roomId: data.roomId || fromCode,
          });
          this._saveP2PSocial();
          this._emitP2PSocialSync();
          this._emitP2PDirectory();
          this._emit({ type: 'FRIEND_ACCEPTED', fromCode, fromName });
        }
        return;
      }
      if (data.type === 'FRIEND_DECLINED') {
        const fromCode = String(data.fromCode || '').trim().toUpperCase();
        const fromName = String(data.fromName || fromCode).trim().slice(0, 16);
        this.p2pSocial.outgoingRequests = this.p2pSocial.outgoingRequests.filter((r) => r.toCode !== fromCode);
        this._saveP2PSocial();
        this._emitP2PSocialSync();
        this._emit({ type: 'FRIEND_DECLINED', fromCode, fromName });
        return;
      }
      if (data.type === 'FRIEND_REMOVED') {
        const fromCode = String(data.fromCode || '').trim().toUpperCase();
        this.p2pSocial.friends = this.p2pSocial.friends.filter((f) => f.code !== fromCode);
        this._saveP2PSocial();
        this._emitP2PSocialSync();
        return;
      }
      if (data.type === 'INVITE') {
        const roomId = String(data.roomId || data.fromCode || '').trim().toUpperCase();
        const fromCode = String(data.fromCode || '').trim().toUpperCase();
        const fromName = String(data.fromName || fromCode).trim().slice(0, 16);
        if (roomId) {
          this.p2pSocial.pendingInvites = this.p2pSocial.pendingInvites.filter((i) => i.roomId !== roomId);
          this.p2pSocial.pendingInvites.push({
            roomId,
            hostCode: data.hostCode || roomId,
            hostName: data.hostName || fromName,
            fromCode,
            fromName,
            night: data.night || 1,
            count: data.count || 1,
            max: data.max || 8,
            ts: Date.now(),
          });
          this._saveP2PSocial();
          this._emitP2PSocialSync();
          this._emit({ ...data, roomId, fromCode, fromName });
        }
        return;
      }
      if (data.type === 'INVITE_DECLINED') {
        this._emit(data);
        return;
      }

      if (data.type === 'JOIN_REQUEST') {
        if (!this.isHost || this.roomState !== 'lobby' || this.members.length >= 8) {
          if (conn.open) {
            conn.send({
              type: 'JOIN_REJECTED',
              reason: this.roomState !== 'lobby' ? 'Partita già in corso!' : 'Squadra piena (max 8)!',
            });
          }
          setTimeout(() => { try { conn.close(); } catch {} }, 200);
          return;
        }
        const joinCode = String(data.code || '').trim();
        const joinName = String(data.name || joinCode).slice(0, 16);
        const joinSkin = data.skin || 'guard';

        conn._playerCode = joinCode;
        conn._playerName = joinName;
        this.clientConns.set(joinCode, conn);

        const joinLower = joinCode.toLowerCase();
        this.members = this.members.filter((m) => String(m.code || '').toLowerCase() !== joinLower);
        this.members.push({
          code: joinCode,
          name: joinName,
          skin: joinSkin,
          custom: data.custom || { hat: 'default', glasses: 'none', color: 'default', back: 'none', aura: 'none', pants: 'default', shoes: 'default' },
          carConfig: data.carConfig || null,
          clearedNights: Array.isArray(data.clearedNights) ? data.clearedNights : [],
          ready: false,
          isHost: false,
          inMatch: false,
        });
        this._emitLobbyState();
        return;
      }

      if (!this.isHost) return;
      const senderCode = conn._playerCode || data.code;
      if (!senderCode) return;

      if (data.type === 'CHANGE_SKIN' || data.type === 'UPDATE_CUSTOM' || data.type === 'UPDATE_PROFILE' || data.type === 'UPDATE_CAR_CONFIG' || data.type === 'SYNC_PROGRESS') {
        const m = this.members.find((x) => x.code === senderCode);
        if (m) {
          if (data.name) m.name = String(data.name).slice(0, 16);
          if (data.skin) m.skin = data.skin;
          if (data.custom) m.custom = data.custom;
          if (data.carConfig) m.carConfig = data.carConfig;
          if (Array.isArray(data.clearedNights)) m.clearedNights = data.clearedNights;
          this._emitLobbyState();
        }
        return;
      }
      if (data.type === 'TOGGLE_READY') {
        if (this.roomState === 'playing') {
          conn.send({
            type: 'READY_BLOCKED',
            reason: 'Non puoi mettere Pronto: i tuoi compagni sono ancora in partita! Puoi solo osservare.',
          });
          return;
        }
        const m = this.members.find((x) => x.code === senderCode);
        if (m && !m.isHost) {
          m.ready = typeof data.ready === 'boolean' ? data.ready : !m.ready;
          this._emitLobbyState();
        }
        return;
      }
      if (data.type === 'LEAVE_MATCH_TO_LOBBY') {
        const m = this.members.find((x) => x.code === senderCode);
        if (m) {
          m.inMatch = false;
          m.ready = false;
        }
        const leftEv = { type: 'PLAYER_LEFT_MATCH', code: senderCode, name: m?.name || senderCode };
        this._emit(leftEv);
        this._broadcastClients(leftEv, senderCode);
        this._emitLobbyState();
        return;
      }
      if (data.type === 'SPECTATE_MATCH') {
        const m = this.members.find((x) => x.code === senderCode);
        this._emit({ type: 'SPECTATE_REQUEST', code: senderCode, name: m?.name || senderCode });
        return;
      }
      if (data.type === 'LOBBY_EMOTE') {
        const em = {
          type: 'LOBBY_EMOTE',
          fromCode: senderCode,
          fromName: data.fromName || senderCode,
          emoteId: String(data.emoteId || 'wave').slice(0, 24),
          ts: Date.now(),
        };
        this._emit(em);
        this._broadcastClients(em);
        return;
      }
      if (data.type === 'LOBBY_CHAT') {
        const chatMsg = {
          type: 'LOBBY_CHAT',
          msgId: data.msgId || `${senderCode}_${Date.now()}`,
          fromCode: senderCode,
          fromName: data.fromName || senderCode,
          text: String(data.text || '').slice(0, 160),
        };
        this._emit(chatMsg);
        this._broadcastClients(chatMsg);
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
    let rawTarget = String(targetCode || '').trim();
    const joinMatch = /[?&#]join=([^&#\s]+)/i.exec(rawTarget);
    if (joinMatch) {
      try {
        rawTarget = decodeURIComponent(joinMatch[1]);
      } catch {
        rawTarget = joinMatch[1];
      }
    }
    const cleanTarget = rawTarget.trim().toUpperCase();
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
    const conn = this.peer.connect(toPeerId(cleanTarget), { reliable: true });
    this.hostConn = conn;
    let joinedConfirmed = false;

    const joinTimeout = setTimeout(() => {
      if (!conn.open && this.hostConn === conn && !this.isHost) {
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
        custom: this.custom,
        carConfig: this.carConfig,
        clearedNights: this.clearedNights,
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
        if (data.settings) this.settings = { ...this.settings, ...data.settings };
        if (!joinedConfirmed) {
          joinedConfirmed = true;
          this.p2pSocial.pendingInvites = this.p2pSocial.pendingInvites.filter((i) => i.roomId !== data.roomId);
          this._saveP2PSocial();
          const hostM = this.members.find((m) => m.code === data.hostCode);
          this._emit({ type: 'JOINED_ROOM', roomId: data.roomId, hostName: hostM ? hostM.name : data.hostCode });
          this._emitP2PSocialSync();
        }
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
      if (pending <= 0) {
        for (const [k, v] of Object.entries(statuses)) {
          this.p2pPresence.set(k, v);
        }
        this._emit({ type: 'ONLINE_STATUS', statuses });
        this._emitP2PSocialSync();
        this._emitP2PDirectory();
      }
    };

    for (const rawCode of codes) {
      const uc = String(rawCode).toUpperCase();
      if (uc === this.code) {
        statuses[uc] = { online: true, inGame: this.roomState === 'playing', name: this.name, roomId: this.roomId };
        finishOne();
        continue;
      }
      const existingClient = this.clientConns.get(uc);
      if (existingClient && existingClient.open) {
        const m = this.members.find((x) => x.code === uc);
        statuses[uc] = { online: true, inGame: this.roomState === 'playing', name: m ? m.name : uc, roomId: this.roomId };
        finishOne();
        continue;
      }

      let done = false;
      const pConn = this.peer.connect(toPeerId(uc), { reliable: true });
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
          statuses[uc] = {
            online: true,
            inGame: !!d.inGame,
            name: d.name,
            roomId: d.roomId,
            night: d.night || 1,
            count: d.count || 1,
            max: d.max || 8,
            publicRoom: d.publicRoom !== false,
          };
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

  updateProfile({ name, skin, custom, clearedNights }) {
    if (name) this.name = String(name).trim().slice(0, 16);
    if (skin) this.skin = skin;
    if (custom) this.custom = { ...custom };
    if (Array.isArray(clearedNights)) this.clearedNights = [...clearedNights];

    if (this.transport === 'ws') {
      this._sendWs({
        type: 'UPDATE_PROFILE',
        name: this.name,
        skin: this.skin,
        custom: this.custom,
        clearedNights: this.clearedNights,
      });
      return;
    }

    if (this.isHost) {
      const m = this.members.find((x) => x.code === this.code);
      if (m) {
        m.name = this.name;
        m.skin = this.skin;
        m.custom = this.custom;
        m.clearedNights = this.clearedNights;
        this._emitLobbyState();
      }
    } else if (this.hostConn && this.hostConn.open) {
      this.hostConn.send({
        type: 'UPDATE_PROFILE',
        name: this.name,
        skin: this.skin,
        custom: this.custom,
        clearedNights: this.clearedNights,
      });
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
      if (t === 'LEAVE_ROOM' && this.isHost && this.members.length > 1) {
        const remaining = this.members.filter((m) => String(m.code || '').toLowerCase() !== String(this.code || '').toLowerCase());
        const pool = remaining.filter((m) => m.inMatch);
        const pickFrom = pool.length > 0 ? pool : remaining;
        const newHost = pickFrom[Math.floor(Math.random() * pickFrom.length)];
        const leftName = this.name;
        this._broadcastClients({ type: 'PLAYER_LEFT', code: this.code, name: leftName });
        if (newHost) {
          this._broadcastClients({
            type: 'HOST_TRANSFERRED',
            newHostCode: newHost.code,
            newHostName: newHost.name,
            oldHostName: leftName,
            leftName,
          });
          if (payload.simSnapshot) {
            this._broadcastClients({
              type: 'SIM_HANDOFF',
              ...payload.simSnapshot,
              newHostCode: newHost.code,
            });
          }
        }
        setTimeout(() => this._resetToSoloHostRoom(), 120);
        return true;
      }
      this._resetToSoloHostRoom();
      return true;
    }
    if (t === 'REQUEST_SOCIAL_SYNC') {
      this._emitP2PSocialSync();
      const friendCodes = this.p2pSocial.friends.map((f) => f.code);
      if (friendCodes.length > 0) this._probeOnlineFriends(friendCodes);
      return true;
    }
    if (t === 'CHECK_ONLINE') {
      this._probeOnlineFriends(payload.codes || []);
      return true;
    }
    if (t === 'LIST_ROOMS' || t === 'LIST_ONLINE') {
      this._emitP2PDirectory();
      const friendCodes = this.p2pSocial.friends.map((f) => f.code);
      if (friendCodes.length > 0) this._probeOnlineFriends(friendCodes);
      return true;
    }
    if (t === 'RENAME_NICK') {
      const nextName = String(payload.name || '').trim().replace(/\s+/g, ' ').slice(0, 16);
      if (nextName.length >= 2) {
        this.name = nextName;
        const m = this.members.find((x) => x.code === this.code);
        if (m) m.name = nextName;
        this._emit({ type: 'NICK_RENAMED', code: this.code, name: nextName });
        this._emitLobbyState();
      }
      return true;
    }
    if (t === 'FRIEND_REMOVE') {
      const targetCode = String(payload.code || payload.toCode || '').trim().toUpperCase();
      this.p2pSocial.friends = this.p2pSocial.friends.filter((f) => f.code !== targetCode);
      this._saveP2PSocial();
      this._emitP2PSocialSync();
      if (this.peer && this.connected && targetCode) {
        try {
          const ic = this.peer.connect(toPeerId(targetCode), { reliable: true });
          ic.on('open', () => {
            ic.send({ type: 'FRIEND_REMOVED', fromCode: this.code, fromName: this.name });
            setTimeout(() => { try { ic.close(); } catch {} }, 350);
          });
        } catch {}
      }
      return true;
    }
    if (t === 'INVITE_DECLINED') {
      const rid = String(payload.roomId || '').trim().toUpperCase();
      this.p2pSocial.pendingInvites = this.p2pSocial.pendingInvites.filter((i) => i.roomId !== rid);
      this._saveP2PSocial();
      this._emitP2PSocialSync();
    }
    if (['INVITE', 'INVITE_DECLINED', 'FRIEND_REQUEST', 'FRIEND_ACCEPT', 'FRIEND_DECLINE'].includes(t)) {
      const rawTo = String(payload.toCode || payload.toName || payload.fromCode || '').trim();
      const toCode = rawTo.length <= 10 ? rawTo.toUpperCase() : rawTo;
      if (!toCode) return false;
      if (toCode.toLowerCase() === String(this.code || '').toLowerCase() && t === 'FRIEND_REQUEST') {
        if (!payload.silentIfOffline) {
          this._emit({ type: 'FRIEND_ERROR', reason: 'Non puoi mandare la richiesta di amicizia a te stesso!' });
        }
        return true;
      }
      if (!this.peer || !this.connected) {
        if (!payload.silentIfOffline) {
          if (t === 'FRIEND_REQUEST') this._emit({ type: 'FRIEND_ERROR', reason: 'Connessione P2P non ancora pronta. Riprova tra un attimo.' });
          else if (t === 'INVITE') this._emit({ type: 'INVITE_ERROR', reason: 'Connessione P2P non ancora pronta.' });
        }
        return false;
      }

      if (t === 'FRIEND_ACCEPT') {
        const req = this.p2pSocial.incomingRequests.find((r) => String(r.fromCode || '').toLowerCase() === toCode.toLowerCase());
        const fname = req?.fromName || toCode;
        this.p2pSocial.incomingRequests = this.p2pSocial.incomingRequests.filter((r) => String(r.fromCode || '').toLowerCase() !== toCode.toLowerCase());
        if (!this.p2pSocial.friends.some((f) => String(f.code || '').toLowerCase() === toCode.toLowerCase())) {
          this.p2pSocial.friends.push({ code: toCode, name: fname });
        }
        this.p2pPresence.set(toCode, { ...(this.p2pPresence.get(toCode) || {}), online: true, name: fname, roomId: toCode });
        this._saveP2PSocial();
        this._emit({ type: 'FRIEND_ACCEPTED', fromCode: toCode, fromName: fname });
        this._emitP2PSocialSync();
      } else if (t === 'FRIEND_DECLINE') {
        this.p2pSocial.incomingRequests = this.p2pSocial.incomingRequests.filter((r) => String(r.fromCode || '').toLowerCase() !== toCode.toLowerCase());
        this._saveP2PSocial();
        this._emitP2PSocialSync();
      }

      const hostM = this.members.find((m) => m.isHost);
      const ic = this.peer.connect(toPeerId(toCode), { reliable: true });
      let settled = false;
      const failTimer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try { ic.close(); } catch {}
        if (!payload.silentIfOffline) {
          if (t === 'INVITE') {
            this._emit({ type: 'INVITE_ERROR', reason: `${toCode} è offline o non raggiungibile.` });
          } else if (t === 'FRIEND_REQUEST') {
            this._emit({ type: 'FRIEND_ERROR', code: toCode, reason: `${toCode} è offline o non raggiungibile.` });
          }
        }
      }, 4500);

      ic.on('open', () => {
        settled = true;
        clearTimeout(failTimer);
        ic.send({
          ...payload,
          type: t === 'FRIEND_ACCEPT' ? 'FRIEND_ACCEPTED' : t === 'FRIEND_DECLINE' ? 'FRIEND_DECLINED' : t,
          fromCode: this.code,
          fromName: this.name,
          roomId: this.roomId || this.code,
          hostCode: this.isHost ? this.code : this.roomId,
          hostName: hostM ? hostM.name : this.name,
          night: this.settings.night,
          count: this.members.length,
          max: 8,
        });
        if (t === 'FRIEND_REQUEST') {
          const toName = String(payload.toName || toCode).trim().slice(0, 16);
          if (!this.p2pSocial.outgoingRequests.some((r) => r.toCode === toCode)) {
            this.p2pSocial.outgoingRequests.push({ toCode, toName, ts: Date.now() });
            this._saveP2PSocial();
          }
          this._emit({ type: 'FRIEND_SENT', toCode, toName });
          this._emitP2PSocialSync();
        } else if (t === 'INVITE') {
          this._emit({ type: 'INVITE_SENT', toCode, toName: payload.toName || toCode });
        }
        setTimeout(() => { try { ic.close(); } catch {} }, 400);
      });
      ic.on('error', () => {
        if (settled) return;
        settled = true;
        clearTimeout(failTimer);
        if (!payload.silentIfOffline) {
          if (t === 'INVITE') {
            this._emit({ type: 'INVITE_ERROR', reason: `${toCode} è offline o non raggiungibile.` });
          } else if (t === 'FRIEND_REQUEST') {
            this._emit({ type: 'FRIEND_ERROR', code: toCode, reason: `${toCode} è offline o non raggiungibile.` });
          }
        }
      });
      return true;
    }

    if (t === 'CHANGE_SKIN' || t === 'UPDATE_CUSTOM' || t === 'UPDATE_CAR_CONFIG' || t === 'SYNC_PROGRESS') {
      if (payload.skin) this.skin = payload.skin;
      if (payload.custom) this.custom = { ...payload.custom };
      if (payload.carConfig) this.carConfig = { ...payload.carConfig };
      if (Array.isArray(payload.clearedNights)) this.clearedNights = [...payload.clearedNights];
      if (this.isHost) {
        const m = this.members.find((x) => x.code === this.code);
        if (m) {
          m.skin = this.skin;
          m.custom = this.custom;
          m.carConfig = this.carConfig;
          m.clearedNights = this.clearedNights;
        }
        this._emitLobbyState();
      } else if (this.hostConn && this.hostConn.open) {
        this.hostConn.send(payload);
      }
      return true;
    }

    if (t === 'TOGGLE_READY') {
      if (!this.isHost && this.hostConn && this.hostConn.open) this.hostConn.send(payload);
      return true;
    }

    if (t === 'SET_SETTINGS') {
      if (!this.isHost) return false;
      if (typeof payload.mode === 'string') this.settings.mode = ['racing', 'royale'].includes(payload.mode) ? payload.mode : 'survival';
      if (typeof payload.royaleTeam === 'string' && ['solo', 'duo', 'trio', 'squad'].includes(payload.royaleTeam)) this.settings.royaleTeam = payload.royaleTeam;
      if (typeof payload.royalePlayers === 'number') this.settings.royalePlayers = Math.max(8, Math.min(100, Math.round(payload.royalePlayers)));
      if (typeof payload.royaleRanked === 'boolean') this.settings.royaleRanked = payload.royaleRanked;
      if (typeof payload.royaleDifficulty === 'string') this.settings.royaleDifficulty = payload.royaleDifficulty;
      if (typeof payload.raceTrack === 'string') this.settings.raceTrack = payload.raceTrack;
      if (typeof payload.raceLaps === 'number') this.settings.raceLaps = Math.max(1, Math.min(5, Math.round(payload.raceLaps)));
      if (typeof payload.raceDifficulty === 'string') this.settings.raceDifficulty = payload.raceDifficulty;
      if (Array.isArray(payload.raceActiveEntities)) this.settings.raceActiveEntities = payload.raceActiveEntities;
      if (typeof payload.night === 'number') this.settings.night = payload.night;
      if (typeof payload.difficulty === 'string') this.settings.difficulty = payload.difficulty;
      if (typeof payload.friendlyFire === 'boolean') this.settings.friendlyFire = payload.friendlyFire;
      if (typeof payload.endless === 'boolean') this.settings.endless = payload.endless;
      if (Array.isArray(payload.activeEntities)) this.settings.activeEntities = payload.activeEntities;
      if (typeof payload.publicRoom === 'boolean') this.settings.publicRoom = payload.publicRoom;
      this._emitLobbyState();
      return true;
    }

    if (t === 'TRANSFER_HOST') {
      if (!this.isHost || this.roomState !== 'lobby') return false;
      const toCodeLower = String(payload.toCode || payload.targetCode || '').trim().toLowerCase();
      const targetM = this.members.find((m) => String(m.code || '').toLowerCase() === toCodeLower);
      if (!targetM || String(targetM.code || '').toLowerCase() === String(this.code || '').toLowerCase()) return false;
      const oldHostName = this.name;
      for (const m of this.members) {
        m.isHost = m.code === targetM.code;
        if (m.code === this.code) m.ready = false;
        if (m.code === targetM.code) m.ready = true;
      }
      const xferEv = {
        type: 'HOST_TRANSFERRED',
        newHostCode: targetM.code,
        newHostName: targetM.name,
        oldHostName,
      };
      this._emit(xferEv);
      this._broadcastClients(xferEv);
      // In P2P mode, keep transport relay alive on creator while updating logical host state
      this._emit({
        type: 'LOBBY_STATE',
        roomId: this.roomId || this.code,
        hostCode: targetM.code,
        state: this.roomState,
        members: this.members,
        settings: this.settings,
      });
      this._broadcastClients({
        type: 'LOBBY_STATE',
        roomId: this.roomId || this.code,
        hostCode: targetM.code,
        state: this.roomState,
        members: this.members,
        settings: this.settings,
      });
      return true;
    }

    if (t === 'LOBBY_EMOTE') {
      const em = {
        type: 'LOBBY_EMOTE',
        fromCode: this.code,
        fromName: this.name,
        emoteId: String(payload.emoteId || 'wave').slice(0, 24),
        ts: Date.now(),
      };
      if (this.isHost) {
        this._emit(em);
        this._broadcastClients(em);
      } else if (this.hostConn && this.hostConn.open) {
        this.hostConn.send(em);
      }
      return true;
    }

    if (t === 'LOBBY_CHAT') {
      const chatMsg = {
        type: 'LOBBY_CHAT',
        msgId: payload.msgId || `${this.code}_${Date.now()}`,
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
      for (const m of this.members) m.inMatch = true;
      this._broadcastClients({ ...payload, settings: this.settings });
      this._emitLobbyState();
      return true;
    }
    if (t === 'RETURN_LOBBY') {
      if (!this.isHost) return false;
      this.roomState = 'lobby';
      for (const m of this.members) {
        m.inMatch = false;
        m.ready = m.isHost;
      }
      this._broadcastClients({ type: 'RETURN_LOBBY' });
      this._emitLobbyState();
      return true;
    }
    if (t === 'LEAVE_MATCH_TO_LOBBY' && this.isHost) {
      // Individual Host return to lobby in P2P: keep remaining teammates in match!
      const me = this.members.find((m) => m.code === this.code);
      if (me) me.inMatch = false;
      const stillIn = this.members.filter((m) => m.inMatch);
      if (stillIn.length === 0) {
        this.roomState = 'lobby';
        for (const m of this.members) {
          m.inMatch = false;
          m.ready = m.isHost;
        }
      } else {
        this._broadcastClients({ type: 'PLAYER_LEFT_MATCH', code: this.code, name: this.name });
      }
      this._emitLobbyState();
      return true;
    }
    if (t === 'FAST_TICK') {
      if (!this.isHost) return false;
      this._broadcastClients(payload, null, true);
      return true;
    }
    if (P2P_HOST_BROADCAST.has(t)) {
      if (!this.isHost) return false;
      if (t === 'MATCH_END' || t === 'RACE_FINISH' || t === 'ROY_FINISH') {
        this.roomState = 'lobby';
        for (const m of this.members) {
          m.inMatch = false;
          m.ready = m.isHost;
        }
      }
      this._broadcastClients(payload, null, t === 'RACE_TICK');
      if (t === 'MATCH_END' || t === 'RACE_FINISH' || t === 'ROY_FINISH') this._emitLobbyState();
      return true;
    }
    if (P2P_HOST_TARGETED.has(t)) {
      if (!this.isHost) return false;
      const rawTarget = String(payload.targetCode || '').trim();
      const targetLower = rawTarget.toLowerCase();
      let targetConn = this.clientConns.get(rawTarget);
      if (!targetConn) {
        for (const [k, c] of this.clientConns.entries()) {
          if (String(k || '').toLowerCase() === targetLower) {
            targetConn = c;
            break;
          }
        }
      }
      if (targetConn && targetConn.open) {
        if (t === 'SPECTATE_SYNC') {
          const tm = this.members.find((x) => String(x.code || '').toLowerCase() === targetLower);
          if (tm) tm.inMatch = true;
          targetConn.send(payload);
          this._emitLobbyState();
          return true;
        }
        targetConn.send(payload);
      }
      return true;
    }

    if (!this.isHost && this.hostConn && this.hostConn.open) {
      if (t === 'PLAYER_MOVE' || t === 'RACE_STATE' || t === 'ROY_STATE') {
        return sendUnreliableFast(this.hostConn, { ...payload, code: this.code });
      }
      this.hostConn.send({ ...payload, code: this.code });
      return true;
    }
    return false;
  }
}
