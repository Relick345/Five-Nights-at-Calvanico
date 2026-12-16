import * as THREE from 'three';
import {
  createEntityState,
  isPlayerLookingAt,
  stepEntitiesAI,
} from './ai.js';
import {
  ensureAudio,
  getMuted,
  playCharacterCue,
  playJumpscareSound,
  playTone,
  toggleMute,
  updateHorrorMusic,
} from './audio.js';
import { LiveCCTVSystem } from './cctv.js';
import {
  BATTERY_SPOTS,
  CCTV_CAMERAS,
  CHARGE_STATION,
  COFFEE_SPOTS,
  DIFFICULTIES,
  ENTITIES,
  ENTITY_ORDER,
  LOCKERS,
  MAP_COLS,
  MAP_ROWS,
  RAW_MAP,
  SKINS,
  SURVIVAL_TIPS,
  TILE_SIZE,
  ZONES,
  findAllTiles,
  findTile,
  getTileAt,
  isVentNorthSouth,
  tileCenter,
  worldToGrid,
} from './config.js';
import { CalvanicoEngine } from './engine.js';
import { TacticalMinimap } from './minimap.js';
import { CalvanicoNetwork, createUnthrottledTicker } from './network.js';
import { createAllTextures } from './textures.js';

// =========================================================
// 1. PROFILO PERSISTENTE
// =========================================================
const STORAGE_KEY = 'fnac_calvanico_profile_v2';
let profile = loadProfile();

function loadProfile() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (!p.skin) p.skin = 'guard';
      if (!Array.isArray(p.friends)) p.friends = [];
      return p;
    }
  } catch {}
  return { nickname: '', code: '', skin: 'guard', friends: [] };
}

function saveProfile() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
}

function generateFriendCode(nick) {
  const clean = nick.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) || 'CALV';
  return `${clean}-${Math.floor(1000 + Math.random() * 9000)}`;
}

function showToast(msg, color = '#fff') {
  const box = document.getElementById('toast-box');
  const el = document.createElement('div');
  el.className = 'toast';
  el.style.color = color;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

// =========================================================
// 2. STATO APPLICAZIONE & RETE WEBSOCKET
// =========================================================
let TEX = null;
let engine = null;
let minimap = null;
let cctv = null;

let currentScreen = 'splash';
let isHost = true;
let roomId = '';
let lobbyMembers = [];
let roomSettings = {
  night: 1,
  activeEntities: [...DIFFICULTIES[0].defaultEntities],
  publicRoom: true,
};
let onlineFriendsMap = {};
let pendingInvite = null;
let pendingJoinCode = new URLSearchParams(window.location.search).get('join');

let gameStatus = 'playing';
let gameKeys = {};
let gameDoors = {};
let gameFuses = {};
let gameBatteries = [];
let gameCoffees = [];
let gameEntities = [];
let gamePlayers = {};
let activePings = [];
let hostLoopStop = null;
let fastTickSeq = 0;
let lastFastTickSeq = 0;
let worldDirty = true;
let lastWorldSyncAt = 0;
let camSwayX = 0;
let camSwayY = 0;

const radarPingMap = new Map();
let lastRadarSweep = 0;

let localPlayer = {
  x: 6,
  y: 1.7,
  z: 6,
  yaw: 0,
  pitch: 0,
  stamina: 100,
  battery: 100,
  breath: 100,
  holdingBreath: false,
  speedBoostTimer: 0,
  flashlightOn: true,
  crouching: false,
  hidingLockerId: -1,
  tabletOpen: false,
  alive: true,
  downed: false,
  bleedout: 35,
  stunCd: 0,
  decoyCd: 0,
  pingCd: 0,
  lureCd: 0,
  holdProgress: 0,
  holdKind: null,
  jumpscareTimer: 0,
};
const keysPressed = {};

const network = new CalvanicoNetwork({
  onConnectionChange(connected, rttMs) {
    const netEl = document.getElementById('net-status');
    const pingEl = document.getElementById('ping-badge');
    if (connected) {
      netEl.textContent = '● Connesso P2P (Cross-WiFi)';
      netEl.style.color = '#4ade80';
      pingEl.textContent = rttMs ? `${rttMs} ms` : 'ONLINE';
      pingEl.style.color = rttMs && rttMs > 160 ? '#facc15' : '#4ade80';
    } else {
      netEl.textContent = '● Connessione P2P in corso...';
      netEl.style.color = '#f59e0b';
      pingEl.textContent = '-- ms';
      pingEl.style.color = '#f87171';
    }
  },
  onMessage(msg) {
    handleServerMessage(msg);
  },
});

function addFriendLocal(name, code) {
  const cleanCode = String(code || '').trim().toUpperCase();
  if (!cleanCode || cleanCode === profile.code) return;
  const ex = profile.friends.find((f) => f.code === cleanCode);
  if (!ex) {
    profile.friends.push({ name: name || cleanCode, code: cleanCode });
    saveProfile();
    renderFriends();
  } else if (name && ex.name === ex.code && name !== cleanCode) {
    ex.name = name;
    saveProfile();
    renderFriends();
  }
}

function handleServerMessage(msg) {
  switch (msg.type) {
    case 'REGISTERED': {
      if (pendingJoinCode && pendingJoinCode.toUpperCase() !== profile.code) {
        const tgt = pendingJoinCode.toUpperCase();
        pendingJoinCode = null;
        window.history.replaceState({}, '', window.location.pathname);
        network.send({ type: 'JOIN_ROOM', roomId: tgt });
      }
      if (profile.friends.length > 0) {
        network.send({ type: 'CHECK_ONLINE', codes: profile.friends.map((f) => f.code) });
      }
      break;
    }

    case 'ONLINE_STATUS': {
      onlineFriendsMap = msg.statuses || {};
      renderFriends();
      break;
    }

    case 'ROOMS_LIST': {
      renderPublicRooms(msg.rooms || []);
      break;
    }

    case 'LOBBY_STATE': {
      roomId = msg.roomId;
      isHost = msg.hostCode === profile.code;
      lobbyMembers = msg.members || [];
      if (msg.settings) roomSettings = msg.settings;
      updateLobbyUI();
      if (engine) engine.rebuildLobbyAvatars(lobbyMembers);
      break;
    }

    case 'JOIN_REJECTED': {
      showToast(msg.reason || 'Impossibile entrare nella stanza.', '#ef4444');
      break;
    }

    case 'INVITE': {
      pendingInvite = msg;
      document.getElementById('invite-text').textContent = `${msg.fromName} (${msg.fromCode}) ti ha invitato a Calvanico!`;
      document.getElementById('invite-popup').style.display = 'flex';
      ensureAudio();
      playTone(587, 0.14, 'triangle', 0.25);
      setTimeout(() => playTone(880, 0.2, 'triangle', 0.25), 120);
      break;
    }

    case 'INVITE_DECLINED': {
      showToast(`${msg.fromName} ha rifiutato l'invito.`, '#f59e0b');
      break;
    }

    case 'INVITE_ERROR': {
      showToast(msg.reason || 'Invito fallito.', '#ef4444');
      break;
    }

    case 'LOBBY_CHAT': {
      appendChatMessage(msg.fromName, msg.text);
      break;
    }

    case 'PLAYER_LEFT': {
      if (currentScreen === 'game' && isHost) {
        delete gamePlayers[msg.code];
        checkGameOver();
      }
      showToast(`${msg.name || msg.code} ha lasciato la squadra.`, '#facc15');
      break;
    }

    case 'HOST_LEFT': {
      showToast(msg.reason || "L'Host ha lasciato la partita.", '#ef4444');
      if (currentScreen === 'game') exitGameToLobby();
      break;
    }

    case 'START_GAME': {
      if (msg.settings) roomSettings = msg.settings;
      playMatchLoadingThenEnter(msg.initState);
      break;
    }

    case 'RETURN_LOBBY': {
      exitGameToLobby();
      break;
    }

    case 'FAST_TICK': {
      if (!isHost && currentScreen === 'game') applyFastTick(msg);
      break;
    }

    case 'WORLD_SYNC':
    case 'GAME_STATE': {
      if (!isHost && currentScreen === 'game') applyServerGameState(msg);
      break;
    }

    case 'GAME_EVENT': {
      handleGameEvent(msg);
      break;
    }

    case 'JUMPSCARE': {
      triggerLocalJumpscare(msg.entityId || 'gaudieri');
      break;
    }

    case 'GIVE_BATTERY': {
      localPlayer.battery = Math.min(100, localPlayer.battery + (msg.amount || 25));
      playTone(740, 0.15, 'sine', 0.2);
      addFeed(`🔋 ${msg.fromName} ti ha passato +${msg.amount}% batteria!`, 'key');
      break;
    }

    case 'MATCH_END': {
      setTimeout(
        () => showEndScreen(msg.status, msg.message),
        localPlayer.jumpscareTimer > 0 ? 2200 : 100
      );
      break;
    }

    // Host receives client actions
    case 'PLAYER_MOVE': {
      if (!isHost || currentScreen !== 'game') break;
      const p = gamePlayers[msg.code];
      if (p && p.alive) {
        p.x = msg.x;
        p.z = msg.z;
        p.vx = Number(msg.vx) || 0;
        p.vz = Number(msg.vz) || 0;
        p.yaw = msg.yaw;
        p.flashlight = !!msg.flashlight;
        p.sprinting = !!msg.sprinting;
        p.crouching = !!msg.crouching;
        p.hiding = !!msg.hiding;
        p.holdingBreath = !!msg.holdingBreath;
        p.noise = Number(msg.noise) || 0;
        syncRemotePlayerMeshes();
        if (!p.downed) checkWinCondition(p);
      }
      break;
    }

    case 'INTERACT': {
      if (isHost && currentScreen === 'game') handlePlayerInteract(msg.code);
      break;
    }

    case 'FUSE_PROGRESS': {
      if (isHost && currentScreen === 'game') handleFuseComplete(msg.code, msg.fuseId);
      break;
    }

    case 'REVIVE_PLAYER': {
      if (isHost && currentScreen === 'game') handleRevivePlayer(msg.code, msg.targetCode);
      break;
    }

    case 'FLASH_STUN': {
      if (isHost && currentScreen === 'game') handleFlashStun(msg.code, msg.x, msg.z, msg.yaw);
      break;
    }

    case 'DECOY_NOISE': {
      if (isHost && currentScreen === 'game') handleDecoyNoise(msg.code, msg.x, msg.z);
      break;
    }

    case 'CCTV_LURE': {
      if (isHost && currentScreen === 'game') handleCCTVLure(msg.code, msg.camId);
      break;
    }

    case 'PING_MARKER': {
      if (isHost && currentScreen === 'game') handlePingMarker(msg.code, msg.x, msg.z);
      break;
    }

    case 'TRANSFER_BATTERY': {
      if (!isHost || currentScreen !== 'game') break;
      if (msg.targetCode === profile.code) {
        localPlayer.battery = Math.min(100, localPlayer.battery + msg.amount);
        playTone(740, 0.15, 'sine', 0.2);
        addFeed(`🔋 ${msg.fromName} ti ha passato +${msg.amount}% batteria!`, 'key');
      } else {
        network.send({
          type: 'GIVE_BATTERY',
          targetCode: msg.targetCode,
          fromName: msg.fromName,
          amount: msg.amount,
        });
      }
      break;
    }
  }
}

// =========================================================
// 3. UI LOBBY, ROSTER, STANZE & CHAT
// =========================================================
function renderSkinButtons() {
  const box = document.getElementById('skin-selector');
  box.innerHTML = '';
  SKINS.forEach((sk) => {
    const btn = document.createElement('button');
    btn.className = 'skin-btn' + (profile.skin === sk.id ? ' active' : '');
    btn.textContent = sk.name;
    btn.onclick = () => {
      ensureAudio();
      profile.skin = sk.id;
      saveProfile();
      renderSkinButtons();
      network.updateProfile({ skin: sk.id });
      network.send({ type: 'CHANGE_SKIN', skin: sk.id });
    };
    box.appendChild(btn);
  });
}

function renderRosterCards() {
  const grid = document.getElementById('roster-grid');
  grid.innerHTML = '';
  const activeSet = new Set(roomSettings.activeEntities || []);
  ENTITY_ORDER.forEach((id) => {
    const ent = ENTITIES[id];
    const isActive = activeSet.has(id);
    const card = document.createElement('div');
    card.className = `roster-card ${isActive ? 'active' : 'inactive'}`;
    card.title = `${ent.name} (${ent.archetype})\n${ent.desc}`;
    card.innerHTML = `
      <img src="${ent.cardImg}" alt="${ent.name}" />
      <div class="roster-name">${ent.name.replace('Prof. ', '')}</div>
    `;
    card.onclick = () => {
      if (!isHost) {
        showToast('Solo l\'Host può modificare il roster.', '#f59e0b');
        return;
      }
      const next = new Set(roomSettings.activeEntities || ['gaudieri']);
      if (next.has(id)) {
        if (next.size <= 1) {
          showToast('Serve almeno 1 personaggio attivo!', '#ef4444');
          return;
        }
        next.delete(id);
      } else {
        next.add(id);
      }
      roomSettings.activeEntities = Array.from(next);
      network.send({ type: 'SET_SETTINGS', activeEntities: roomSettings.activeEntities });
      renderRosterCards();
    };
    grid.appendChild(card);
  });
}

function populateNightSelect() {
  const sel = document.getElementById('night-select');
  sel.innerHTML = '';
  DIFFICULTIES.forEach((d) => {
    const opt = document.createElement('option');
    opt.value = String(d.night);
    opt.textContent = d.label;
    sel.appendChild(opt);
  });
}

function updateLobbyUI() {
  document.getElementById('my-nick-display').textContent = profile.nickname;
  document.getElementById('my-code-display').textContent = profile.code;
  document.getElementById('squad-count').textContent = lobbyMembers.length;

  const squadEl = document.getElementById('squad-list');
  squadEl.innerHTML = '';
  lobbyMembers.forEach((m) => {
    const div = document.createElement('div');
    div.className = 'squad-member';
    div.innerHTML = `
      <span><strong>${m.name}</strong> ${m.isHost ? '👑' : ''}</span>
      <span class="${m.ready || m.isHost ? 'tag-ready' : 'tag-wait'}">
        ${m.isHost ? 'HOST' : m.ready ? 'PRONTO' : 'IN ATTESA'}
      </span>
    `;
    squadEl.appendChild(div);
  });

  const nightSel = document.getElementById('night-select');
  const pubChk = document.getElementById('public-room-chk');
  nightSel.value = String(roomSettings.night || 1);
  nightSel.disabled = !isHost;
  pubChk.checked = !!roomSettings.publicRoom;
  pubChk.disabled = !isHost;

  renderRosterCards();

  const startBtn = document.getElementById('start-btn');
  const readyBtn = document.getElementById('ready-btn');
  const leaveBtn = document.getElementById('leave-lobby-btn');

  if (isHost) {
    startBtn.style.display = 'inline-block';
    readyBtn.style.display = 'none';
    leaveBtn.style.display = lobbyMembers.length > 1 ? 'block' : 'none';
  } else {
    startBtn.style.display = 'none';
    readyBtn.style.display = 'inline-block';
    leaveBtn.style.display = 'block';
    const me = lobbyMembers.find((m) => m.code === profile.code);
    readyBtn.textContent = me && me.ready ? 'ANNULLA PRONTO' : 'PRONTO';
    readyBtn.className = me && me.ready ? 'btn-dark' : 'btn-green';
  }
}

function renderFriends() {
  const listEl = document.getElementById('friends-list');
  listEl.innerHTML = '';
  if (profile.friends.length === 0) {
    listEl.innerHTML = '<div style="color:#64748b; font-size:0.8rem;">Nessun amico salvato. Inserisci un codice sopra!</div>';
    return;
  }
  profile.friends.forEach((f) => {
    const st = onlineFriendsMap[f.code];
    const online = st && st.online;
    const row = document.createElement('div');
    row.className = 'friend-row';
    row.innerHTML = `
      <div class="friend-info">
        <span class="friend-name">
          <span class="${online ? 'dot-online' : 'dot-offline'}"></span>
          ${st && st.name ? st.name : f.name}
        </span>
        <span class="friend-code">${f.code}${online ? (st.inGame ? ' · In partita' : ' · Online') : ''}</span>
      </div>
      <div class="friend-actions">
        <button class="btn-blue" data-invite="${f.code}">Invita</button>
        <button class="btn-green" data-join="${f.code}">Entra</button>
        <button class="btn-dark" data-del="${f.code}">×</button>
      </div>
    `;
    row.querySelector('[data-invite]').onclick = () => {
      addFriendLocal(f.name, f.code);
      network.send({ type: 'INVITE', toCode: f.code, hostCode: roomId || profile.code });
      showToast(`Invito inviato a ${f.code}!`, '#4ade80');
    };
    row.querySelector('[data-join]').onclick = () => {
      network.send({ type: 'JOIN_ROOM', roomId: f.code });
    };
    row.querySelector('[data-del]').onclick = () => {
      profile.friends = profile.friends.filter((x) => x.code !== f.code);
      saveProfile();
      renderFriends();
    };
    listEl.appendChild(row);
  });
}

function renderPublicRooms(rooms) {
  const box = document.getElementById('rooms-list');
  box.innerHTML = '';
  const others = rooms.filter((r) => r.roomId !== roomId);
  if (others.length === 0) {
    box.innerHTML = '<div style="color:#64748b; font-size:0.8rem;">Nessuna altra stanza pubblica aperta ora.</div>';
    return;
  }
  others.forEach((r) => {
    const row = document.createElement('div');
    row.className = 'friend-row';
    row.innerHTML = `
      <div class="friend-info">
        <span class="friend-name">${r.hostName} (Notte ${r.night})</span>
        <span class="friend-code">${r.roomId} · ${r.count}/${r.max} giocatori</span>
      </div>
      <div class="friend-actions">
        <button class="btn-green">Unisciti</button>
      </div>
    `;
    row.querySelector('button').onclick = () => {
      network.send({ type: 'JOIN_ROOM', roomId: r.roomId });
    };
    box.appendChild(row);
  });
}

function appendChatMessage(author, text) {
  const log = document.getElementById('chat-log');
  const row = document.createElement('div');
  row.style.marginBottom = '3px';
  const strong = document.createElement('strong');
  strong.style.color = '#facc15';
  strong.textContent = `${author}: `;
  const span = document.createElement('span');
  span.textContent = text;
  row.append(strong, span);
  log.appendChild(row);
  log.scrollTop = log.scrollHeight;
}

// =========================================================
// 4. VIDEO LOADING & BOOTSTRAP
// =========================================================
let assetsPromise = null;

function ensureAssetsLoaded() {
  if (!assetsPromise) {
    assetsPromise = createAllTextures((pct) => {
      const fill = document.getElementById('load-bar-fill');
      const lbl = document.getElementById('load-pct');
      if (fill) fill.style.width = `${Math.round(pct * 100)}%`;
      if (lbl) lbl.textContent = `${Math.round(pct * 100)}%`;
    }).then((loadedTex) => {
      TEX = loadedTex;
      engine = new CalvanicoEngine(TEX);
      minimap = new TacticalMinimap(document.getElementById('minimap-canvas'));
      cctv = new LiveCCTVSystem(document.getElementById('cctv-canvas'));
      buildCCTVButtons();
      return loadedTex;
    });
  }
  return assetsPromise;
}

function buildCCTVButtons() {
  const row = document.getElementById('cctv-btn-row');
  row.innerHTML = '';
  CCTV_CAMERAS.forEach((c, idx) => {
    const b = document.createElement('button');
    b.className = 'cam-btn' + (idx === 0 ? ' active' : '');
    b.textContent = `[${idx + 1}] CAM-0${idx + 1}`;
    b.onclick = () => selectCCTVCamera(idx);
    row.appendChild(b);
  });
}

function selectCCTVCamera(idx) {
  if (!cctv) return;
  cctv.setCamera(idx);
  const btns = document.querySelectorAll('#cctv-btn-row .cam-btn');
  btns.forEach((b, i) => b.classList.toggle('active', i === cctv.activeCamIndex));
  playTone(620, 0.05, 'sine', 0.12);
}

let skipLoadResolver = null;
async function playMatchLoadingThenEnter(initState) {
  const loadEl = document.getElementById('match-loading-screen');
  const vid = document.getElementById('match-loading-video');
  const skipBtn = document.getElementById('skip-load-btn');
  const tipEl = document.getElementById('load-tip');

  // Alternate video if returning after match
  vid.src = './assets/videos/loading_cinematic.mp4';
  vid.currentTime = 0;
  vid.muted = getMuted();
  vid.play().catch(() => {
    vid.muted = true;
    vid.play().catch(() => {});
  });

  tipEl.textContent = SURVIVAL_TIPS[Math.floor(Math.random() * SURVIVAL_TIPS.length)];
  skipBtn.style.display = 'none';
  document.getElementById('lobby-ui').style.display = 'none';
  document.getElementById('bottom-center-lobby').style.display = 'none';
  loadEl.style.display = 'flex';

  await ensureAssetsLoaded();
  skipBtn.style.display = 'inline-block';

  await new Promise((resolve) => {
    skipLoadResolver = resolve;
    setTimeout(resolve, 2100);
  });
  skipLoadResolver = null;

  vid.pause();
  loadEl.style.display = 'none';
  setupAndEnterGame(initState);
}

function enterLobbyScreen() {
  currentScreen = 'lobby';
  document.getElementById('splash-screen').style.display = 'none';
  document.getElementById('login-screen').style.display = 'none';
  document.getElementById('lobby-ui').style.display = 'flex';
  document.getElementById('bottom-center-lobby').style.display = 'flex';
  populateNightSelect();
  renderSkinButtons();
  renderFriends();
  renderRosterCards();
  lobbyMembers = [
    { code: profile.code, name: profile.nickname, skin: profile.skin, ready: true, isHost: true },
  ];
  roomId = profile.code;
  updateLobbyUI();
  if (engine) engine.rebuildLobbyAvatars(lobbyMembers);
  network.connect({ code: profile.code, name: profile.nickname, skin: profile.skin });

  setInterval(() => {
    if (currentScreen === 'lobby' && network.connected && profile.friends.length > 0) {
      network.send({ type: 'CHECK_ONLINE', codes: profile.friends.map((f) => f.code) });
    }
  }, 8000);
}

// =========================================================
// 5. LOGICA PARTITA & MECCANICHE CO-OP
// =========================================================
function createInitialGameState() {
  const sp = findTile('P');
  const k1 = findTile('1');
  const k2 = findTile('2');
  const k3 = findTile('3');
  const fuseTiles = findAllTiles('F');

  const spawnC = tileCenter(sp.col, sp.row);
  const playersObj = {};
  lobbyMembers.forEach((m, idx) => {
    playersObj[m.code] = {
      code: m.code,
      name: m.name,
      skin: m.skin || 'guard',
      x: spawnC.x + ((idx % 2) - 0.5) * 0.9,
      z: spawnC.z + (Math.floor(idx / 2) - 0.5) * 0.9,
      vx: 0,
      vz: 0,
      yaw: 0,
      flashlight: true,
      sprinting: false,
      crouching: false,
      hiding: false,
      holdingBreath: false,
      noise: 0,
      alive: true,
      downed: false,
      bleedout: 35,
      invulnTimer: 4.0,
    };
  });

  const fusesObj = {};
  fuseTiles.forEach((ft, idx) => {
    const c = tileCenter(ft.col, ft.row);
    // Snap fuse panel cleanly near tile edge
    fusesObj[`f${idx}`] = {
      id: `f${idx}`,
      col: ft.col,
      row: ft.row,
      x: c.x,
      z: c.z - 1.75,
      ry: 0,
      fixed: false,
    };
  });

  const entIds =
    roomSettings.activeEntities && roomSettings.activeEntities.length > 0
      ? roomSettings.activeEntities
      : ['gaudieri', 'ziobenni'];

  return {
    keys: {
      red: { id: 'red', label: 'Chiave Rossa', collected: false, ...tileCenter(k1.col, k1.row) },
      blue: { id: 'blue', label: 'Chiave Blu', collected: false, ...tileCenter(k2.col, k2.row) },
      gold: { id: 'gold', label: "Chiave d'Oro", collected: false, ...tileCenter(k3.col, k3.row) },
    },
    doors: {
      R: { id: 'R', requiredKey: 'red', unlocked: false, ...findTile('R') },
      B: { id: 'B', requiredKey: 'blue', unlocked: false, ...findTile('B') },
      E: { id: 'E', requiredKey: 'gold', unlocked: false, requiresPower: true, ...findTile('E') },
    },
    fuses: fusesObj,
    batteries: BATTERY_SPOTS.map((b) => ({ ...b, available: true, respawnTimer: 0 })),
    coffees: COFFEE_SPOTS.map((c) => ({ ...c, available: true, respawnTimer: 0 })),
    entities: entIds.map((id) => createEntityState(id)),
    players: playersObj,
  };
}

function startHostGame() {
  const initState = createInitialGameState();
  network.send({ type: 'START_GAME', initState });
  playMatchLoadingThenEnter(initState);
}

let lastTeamHtml = '';
let lastPromptText = '';
let lastNoiseBucket = -1;
let lastStaminaPct = -1;
let lastBatPct = -1;
let lastCrouchLabel = '';
let lastStunLabel = '';
let lastDecoyLabel = '';

function setupAndEnterGame(initState) {
  currentScreen = 'game';
  gameStatus = 'playing';
  gameKeys = initState.keys;
  gameDoors = initState.doors;
  gameFuses = initState.fuses || {};
  gameBatteries = initState.batteries || [];
  gameCoffees = initState.coffees || [];
  gameEntities = initState.entities || [];
  gamePlayers = initState.players;
  activePings = [];
  radarPingMap.clear();

  lastTeamHtml = '';
  lastPromptText = '';
  lastNoiseBucket = -1;

  document.getElementById('lobby-ui').style.display = 'none';
  document.getElementById('bottom-center-lobby').style.display = 'none';
  document.getElementById('end-screen').style.display = 'none';
  document.getElementById('jumpscare-hud').style.display = 'none';
  document.getElementById('locker-overlay').style.display = 'none';
  document.getElementById('tablet-overlay').style.display = 'none';
  document.getElementById('downed-banner').style.display = 'none';
  document.getElementById('danger-vignette').style.opacity = '0';
  document.getElementById('hud').style.display = 'block';
  document.getElementById('feed').innerHTML = '';

  engine.lobbyGroup.visible = false;
  engine.gameGroup.visible = true;
  engine.scene.fog = new THREE.FogExp2(0x040408, 0.052);
  engine.stopJumpscare();
  engine.buildGameWorld(initState, profile.code);
  minimap.reset();

  fastTickSeq = 0;
  lastFastTickSeq = 0;
  worldDirty = true;
  lastWorldSyncAt = performance.now();

  const me = gamePlayers[profile.code];
  localPlayer = {
    x: me ? me.x : 6,
    y: 1.7,
    z: me ? me.z : 6,
    vx: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    stamina: 100,
    battery: 100,
    breath: 100,
    holdingBreath: false,
    speedBoostTimer: 0,
    flashlightOn: true,
    crouching: false,
    hidingLockerId: -1,
    tabletOpen: false,
    alive: true,
    downed: false,
    bleedout: 35,
    stunCd: 0,
    decoyCd: 0,
    pingCd: 0,
    lureCd: 0,
    holdProgress: 0,
    holdKind: null,
    jumpscareTimer: 0,
  };

  syncRemotePlayerMeshes();
  syncGameVisuals();
  safeLockPointer(engine.renderer.domElement);
  addFeed('Trova le 3 Chiavi, ripara i 2 Quadri (F) e fuggi da Calvanico!', 'door');

  if (isHost) {
    if (hostLoopStop) hostLoopStop();
    hostLoopStop = createUnthrottledTicker(hostGameTick, 50);
  }
}

function exitGameToLobby() {
  currentScreen = 'lobby';
  if (hostLoopStop) {
    hostLoopStop();
    hostLoopStop = null;
  }
  if (document.pointerLockElement) document.exitPointerLock();

  engine.clearGameWorld();
  engine.stopJumpscare();
  engine.flashlight.intensity = 0;
  engine.flashVolCone.visible = false;
  if (engine.flashlightVM) engine.flashlightVM.group.visible = false;
  document.getElementById('threat-arc').style.opacity = '0';
  engine.gameGroup.visible = false;
  engine.lobbyGroup.visible = true;
  engine.scene.fog = new THREE.FogExp2(0x040408, 0.045);

  document.getElementById('hud').style.display = 'none';
  document.getElementById('end-screen').style.display = 'none';
  document.getElementById('jumpscare-hud').style.display = 'none';
  document.getElementById('locker-overlay').style.display = 'none';
  document.getElementById('tablet-overlay').style.display = 'none';
  document.getElementById('downed-banner').style.display = 'none';
  document.getElementById('danger-vignette').style.opacity = '0';
  document.getElementById('lobby-ui').style.display = 'flex';
  document.getElementById('bottom-center-lobby').style.display = 'flex';
  updateLobbyUI();
  engine.rebuildLobbyAvatars(lobbyMembers);
}

function areAllFusesFixed() {
  const list = Object.values(gameFuses);
  return list.length === 0 || list.every((f) => f.fixed);
}

function broadcastEvent(ev) {
  handleGameEvent(ev);
  if (isHost) network.send(ev);
}

function handlePlayerInteract(code) {
  const p = gamePlayers[code];
  if (!p || !p.alive || p.downed || gameStatus !== 'playing') return;

  for (const kObj of Object.values(gameKeys)) {
    if (!kObj.collected && Math.hypot(p.x - kObj.x, p.z - kObj.z) < 3.1) {
      kObj.collected = true;
      worldDirty = true;
      broadcastEvent({ type: 'GAME_EVENT', kind: 'key', text: `${p.name} ha raccolto la ${kObj.label}!` });
      return;
    }
  }

  for (const dObj of Object.values(gameDoors)) {
    if (!dObj.unlocked) {
      const dc = tileCenter(dObj.col, dObj.row);
      if (Math.hypot(p.x - dc.x, p.z - dc.z) < 3.6) {
        if (dObj.requiresPower && !areAllFusesFixed()) {
          const ev = { type: 'GAME_EVENT', kind: 'locked', text: 'Serve corrente! Ripara prima i 2 Quadri Elettrici (F)!' };
          if (code === profile.code) handleGameEvent(ev);
          else network.send(ev);
          return;
        }
        const req = gameKeys[dObj.requiredKey];
        if (req && req.collected) {
          dObj.unlocked = true;
          worldDirty = true;
          gameEntities.forEach((ent) => {
            if (Math.hypot(ent.x - dc.x, ent.z - dc.z) < 32) ent.investigatePos = { x: dc.x, z: dc.z };
          });
          broadcastEvent({
            type: 'GAME_EVENT',
            kind: 'door',
            text:
              dObj.id === 'E'
                ? `${p.name} ha aperto l'USCITA DI CALVANICO! Correte fuori!`
                : `${p.name} ha sbloccato la porta (${req.label})!`,
          });
        } else {
          const ev = { type: 'GAME_EVENT', kind: 'locked', text: `Serve la ${req.label}!` };
          if (code === profile.code) handleGameEvent(ev);
          else network.send(ev);
        }
        return;
      }
    }
  }
}

function handleFuseComplete(code, fuseId) {
  const p = gamePlayers[code];
  const f = gameFuses[fuseId];
  if (!p || !f || f.fixed || !p.alive || p.downed) return;
  if (Math.hypot(p.x - f.x, p.z - f.z) < 3.4) {
    f.fixed = true;
    worldDirty = true;
    gameEntities.forEach((ent) => {
      if (Math.hypot(ent.x - f.x, ent.z - f.z) < 28) ent.investigatePos = { x: f.x, z: f.z };
    });
    const fixedCount = Object.values(gameFuses).filter((x) => x.fixed).length;
    const totalCount = Object.values(gameFuses).length;
    broadcastEvent({
      type: 'GAME_EVENT',
      kind: 'door',
      text: `⚡ ${p.name} ha riparato un Quadro Elettrico (${fixedCount}/${totalCount})!`,
    });
  }
}

function handleRevivePlayer(reviverCode, targetCode) {
  const rev = gamePlayers[reviverCode];
  const tgt = gamePlayers[targetCode];
  if (!rev || !tgt || !rev.alive || rev.downed || !tgt.alive || !tgt.downed) return;
  if (Math.hypot(rev.x - tgt.x, rev.z - tgt.z) < 3.3) {
    tgt.downed = false;
    tgt.bleedout = 35;
    tgt.invulnTimer = 4.0;
    broadcastEvent({ type: 'GAME_EVENT', kind: 'key', text: `💚 ${rev.name} ha rianimato ${tgt.name}!` });
  }
}

function handleFlashStun(code, px, pz, yaw) {
  const p = gamePlayers[code];
  if (!p || !p.alive || p.downed || gameStatus !== 'playing') return;
  let stunnedAny = false;
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  for (const ent of gameEntities) {
    const dx = ent.x - px;
    const dz = ent.z - pz;
    const dist = Math.hypot(dx, dz);
    const dot = dist > 0.01 ? (dx / dist) * fx + (dz / dist) * fz : 1;
    if (dist < 13 && dot > 0.28) {
      const spec = ENTITIES[ent.id] || ENTITIES.gaudieri;
      ent.stunTimer = 3.5 * spec.stunMult;
      ent.mode = 'STUNNED';
      stunnedAny = true;
    }
  }
  if (stunnedAny) {
    broadcastEvent({ type: 'GAME_EVENT', kind: 'door', text: `⚡ ${p.name} ha accecato la minaccia!` });
  }
}

function handleDecoyNoise(code, px, pz) {
  const p = gamePlayers[code];
  if (!p || !p.alive || gameStatus !== 'playing') return;
  gameEntities.forEach((ent) => {
    const spec = ENTITIES[ent.id] || ENTITIES.gaudieri;
    if (Math.hypot(ent.x - px, ent.z - pz) < 38 * spec.hearingMult) {
      ent.investigatePos = { x: px, z: pz };
      ent.searchTimer = 4.0;
    }
  });
  broadcastEvent({ type: 'GAME_EVENT', kind: 'locked', text: `🔊 ${p.name} ha lanciato un'esca sonora!`, x: px, z: pz, isDecoy: true });
}

function handleCCTVLure(code, camId) {
  const cam = CCTV_CAMERAS.find((c) => c.id === camId);
  const p = gamePlayers[code];
  if (!cam || !p) return;
  gameEntities.forEach((ent) => {
    if (Math.hypot(ent.x - cam.x, ent.z - cam.z) < 42) {
      ent.investigatePos = { x: cam.x, z: cam.z };
      ent.searchTimer = 5.0;
    }
  });
  broadcastEvent({ type: 'GAME_EVENT', kind: 'locked', text: `📡 ${p.name} ha attivato l'allarme su ${cam.name}!`, x: cam.x, z: cam.z, isDecoy: true });
}

function handlePingMarker(code, px, pz) {
  const p = gamePlayers[code];
  if (!p) return;
  broadcastEvent({
    type: 'GAME_EVENT',
    kind: 'door',
    text: `📍 ${p.name} ha segnalato una posizione!`,
    x: px,
    z: pz,
    isPing: true,
    labelText: p.name,
  });
}

function checkWinCondition(p) {
  if (gameStatus !== 'playing' || !gameDoors.E || !gameDoors.E.unlocked || p.downed) return;
  const ec = tileCenter(gameDoors.E.col, gameDoors.E.row);
  if (Math.hypot(p.x - ec.x, p.z - ec.z) < 2.2) {
    gameStatus = 'victory';
    const msg = `${p.name} ha guidato la fuga dall'Istituto Calvanico!`;
    network.send({ type: 'MATCH_END', status: 'victory', message: msg });
    showEndScreen('victory', msg);
  }
}

function checkGameOver() {
  if (gameStatus !== 'playing') return;
  const list = Object.values(gamePlayers);
  if (list.length > 0 && !list.some((p) => p.alive && !p.downed)) {
    gameStatus = 'gameover';
    const msg = 'Nessuno è sopravvissuto al turno notturno a Calvanico!';
    network.send({ type: 'MATCH_END', status: 'gameover', message: msg });
    setTimeout(() => showEndScreen('gameover', msg), localPlayer.jumpscareTimer > 0 ? 2200 : 100);
  }
}

function catchPlayerByEntity(p, ent) {
  const standing = Object.values(gamePlayers).filter((o) => o.alive && !o.downed);
  const otherStanding = standing.some((o) => o.code !== p.code);
  const spec = ENTITIES[ent.id] || ENTITIES.gaudieri;

  if (otherStanding) {
    p.downed = true;
    p.bleedout = 35;
    p.hiding = false;
    ent.stunTimer = 2.2;
    broadcastEvent({
      type: 'GAME_EVENT',
      kind: 'danger',
      text: `🆘 ${spec.name} ha steso ${p.name}! Rianimalo con [E]!`,
    });
  } else {
    p.alive = false;
    p.downed = false;
    if (p.code === profile.code) triggerLocalJumpscare(ent.id);
    else network.send({ type: 'JUMPSCARE', targetCode: p.code, entityId: ent.id });
    broadcastEvent({
      type: 'GAME_EVENT',
      kind: 'danger',
      text: `💀 ${p.name} è stato catturato da ${spec.name}!`,
    });
    checkGameOver();
  }
}

function hostGameTick() {
  if (currentScreen !== 'game' || gameStatus !== 'playing') return;
  const dt = 0.05;
  const diff = DIFFICULTIES.find((d) => d.night === roomSettings.night) || DIFFICULTIES[0];

  // Batteries
  gameBatteries.forEach((b) => {
    if (!b.available) {
      b.respawnTimer -= dt;
      if (b.respawnTimer <= 0) {
        b.available = true;
        worldDirty = true;
      }
    } else {
      for (const p of Object.values(gamePlayers)) {
        if (p.alive && !p.downed && Math.hypot(p.x - b.x, p.z - b.z) < 1.35) {
          b.available = false;
          b.respawnTimer = 45;
          worldDirty = true;
          if (p.code === profile.code) {
            localPlayer.battery = Math.min(100, localPlayer.battery + 45);
            playTone(840, 0.14, 'triangle', 0.22);
            addFeed('🔋 Batteria raccolta (+45%)!', 'key');
          } else {
            network.send({ type: 'GIVE_BATTERY', targetCode: p.code, fromName: 'Pila a terra', amount: 45 });
          }
          break;
        }
      }
    }
  });

  // Zio Benni's Coffee pickups
  gameCoffees.forEach((c) => {
    if (!c.available) {
      c.respawnTimer -= dt;
      if (c.respawnTimer <= 0) {
        c.available = true;
        worldDirty = true;
      }
    } else {
      for (const p of Object.values(gamePlayers)) {
        if (p.alive && !p.downed && Math.hypot(p.x - c.x, p.z - c.z) < 1.35) {
          c.available = false;
          c.respawnTimer = 50;
          worldDirty = true;
          if (p.code === profile.code) {
            localPlayer.stamina = 100;
            localPlayer.speedBoostTimer = 10;
            playTone(920, 0.18, 'triangle', 0.24);
            addFeed('☕ Caffè di Zio Benni! +28% velocità per 10s!', 'key');
          }
          break;
        }
      }
    }
  });

  // Grace shield & Bleedout
  Object.values(gamePlayers).forEach((p) => {
    if ((p.invulnTimer || 0) > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.alive && p.downed) {
      p.bleedout = Math.max(0, p.bleedout - dt);
      if (p.bleedout <= 0) {
        p.alive = false;
        p.downed = false;
        if (p.code === profile.code) triggerLocalJumpscare('gaudieri');
        else network.send({ type: 'JUMPSCARE', targetCode: p.code, entityId: 'gaudieri' });
        broadcastEvent({ type: 'GAME_EVENT', kind: 'danger', text: `${p.name} non è stato rianimato in tempo!` });
        checkGameOver();
      }
    }
  });

  stepEntitiesAI({
    entities: gameEntities,
    players: gamePlayers,
    doors: gameDoors,
    speedMult: diff.speedMult,
    dt,
    onLungeStart(p, ent) {
      if (p.code === profile.code) playTone(220, 0.14, 'sawtooth', 0.24);
    },
    onCatchPlayer: catchPlayerByEntity,
    onLockerCheck(p, ent) {
      p.hiding = false;
      catchPlayerByEntity(p, ent);
    },
  });

  // Compact 20Hz FAST_TICK for smooth cross-Wi-Fi P2P movement
  const q2 = (v) => Math.round((v || 0) * 100) / 100;
  const q3 = (v) => Math.round((v || 0) * 1000) / 1000;
  fastTickSeq++;
  network.send({
    type: 'FAST_TICK',
    seq: fastTickSeq,
    p: Object.values(gamePlayers).map((p) => ({
      c: p.code,
      x: q2(p.x),
      z: q2(p.z),
      vx: q2(p.vx),
      vz: q2(p.vz),
      y: q3(p.yaw),
      b: Math.ceil(p.bleedout || 0),
      f:
        (p.alive ? 1 : 0) |
        (p.downed ? 2 : 0) |
        (p.flashlight ? 4 : 0) |
        (p.sprinting ? 8 : 0) |
        (p.crouching ? 16 : 0) |
        (p.hiding ? 32 : 0) |
        (p.holdingBreath ? 64 : 0),
    })),
    e: gameEntities.map((ent) => ({
      i: ent.id,
      x: q2(ent.x),
      z: q2(ent.z),
      vx: q2(ent.vx),
      vz: q2(ent.vz),
      y: q3(ent.yaw),
      m: ent.mode,
      s: q2(ent.stunTimer),
      o: ent.eyesOpen ? 1 : 0,
      g: ent.gazeSlowed ? 1 : 0,
    })),
  });

  const nowMs = performance.now();
  if (worldDirty || nowMs - lastWorldSyncAt > 2000) {
    worldDirty = false;
    lastWorldSyncAt = nowMs;
    network.send({
      type: 'WORLD_SYNC',
      keys: gameKeys,
      doors: gameDoors,
      fuses: gameFuses,
      batteries: gameBatteries,
      coffees: gameCoffees,
      players: gamePlayers,
      entities: gameEntities,
    });
  }

  syncRemotePlayerMeshes();
  syncGameVisuals();
}

function wrapAngleDelta(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function syncRemotePlayerMeshes() {
  if (!engine || currentScreen !== 'game') return;
  const activeSet = new Set();
  const now = performance.now();
  for (const p of Object.values(gamePlayers)) {
    if (p.code === profile.code) continue;
    activeSet.add(p.code);
    const rm = engine.ensureRemotePlayer(p);
    rm.visible = p.alive && !p.hiding;
    rm.userData.targetX = p.x;
    rm.userData.targetZ = p.z;
    rm.userData.vx = p.vx || 0;
    rm.userData.vz = p.vz || 0;
    rm.userData.lastNetTime = now;
    rm.userData.targetYaw = p.yaw + Math.PI;
    rm.userData.crouching = !!p.crouching;
    rm.userData.downed = !!p.downed;
    if (rm.userData.cone) rm.userData.cone.visible = !!p.flashlight && !p.downed;
    if (rm.userData.sosSprite) rm.userData.sosSprite.visible = !!p.downed;
  }
  engine.removeStaleRemotePlayers(activeSet);
}

function applyFastTick(msg) {
  if (!msg || typeof msg.seq !== 'number' || msg.seq <= lastFastTickSeq) return;
  lastFastTickSeq = msg.seq;
  const now = performance.now();

  if (Array.isArray(msg.p)) {
    for (const sp of msg.p) {
      const p = gamePlayers[sp.c];
      if (!p) continue;
      p.x = sp.x;
      p.z = sp.z;
      p.vx = sp.vx || 0;
      p.vz = sp.vz || 0;
      p.yaw = sp.y;
      p.bleedout = sp.b;
      p.alive = Boolean(sp.f & 1);
      p.downed = Boolean(sp.f & 2);
      p.flashlight = Boolean(sp.f & 4);
      p.sprinting = Boolean(sp.f & 8);
      p.crouching = Boolean(sp.f & 16);
      p.hiding = Boolean(sp.f & 32);
      p.holdingBreath = Boolean(sp.f & 64);
    }
  }

  if (Array.isArray(msg.e)) {
    for (const se of msg.e) {
      const ent = gameEntities.find((x) => x.id === se.i);
      if (!ent) continue;
      ent.x = se.x;
      ent.z = se.z;
      ent.vx = se.vx || 0;
      ent.vz = se.vz || 0;
      ent.yaw = se.y;
      ent.mode = se.m;
      ent.stunTimer = se.s;
      ent.eyesOpen = Boolean(se.o);
      ent.gazeSlowed = Boolean(se.g);
      ent._lastNetTime = now;
    }
  }

  const me = gamePlayers[profile.code];
  if (me) {
    if (me.downed && !localPlayer.downed) {
      localPlayer.hidingLockerId = -1;
      document.getElementById('locker-overlay').style.display = 'none';
      document.getElementById('breath-row').style.display = 'none';
      playTone(110, 0.4, 'sawtooth', 0.3);
    }
    localPlayer.alive = me.alive;
    localPlayer.downed = me.downed;
    localPlayer.bleedout = me.bleedout;
  }

  syncRemotePlayerMeshes();
  syncGameVisuals();
}

function applyServerGameState(st) {
  if (st.keys) gameKeys = st.keys;
  if (st.doors) gameDoors = st.doors;
  if (st.fuses) gameFuses = st.fuses;
  if (st.entities) gameEntities = st.entities;
  if (st.players) gamePlayers = st.players;
  if (st.batteries) gameBatteries = st.batteries;
  if (st.coffees) gameCoffees = st.coffees;

  const me = gamePlayers[profile.code];
  if (me) {
    if (me.downed && !localPlayer.downed) {
      localPlayer.hidingLockerId = -1;
      document.getElementById('locker-overlay').style.display = 'none';
      document.getElementById('breath-row').style.display = 'none';
      playTone(110, 0.4, 'sawtooth', 0.3);
    }
    localPlayer.alive = me.alive;
    localPlayer.downed = me.downed;
    localPlayer.bleedout = me.bleedout;
  }

  syncRemotePlayerMeshes();
  syncGameVisuals();
}

function syncGameVisuals() {
  let teamHtml = '';
  Object.values(gamePlayers).forEach((p) => {
    const st = !p.alive
      ? '<span style="color:#ff4444">Catturato</span>'
      : p.downed
        ? `<span style="color:#ff9f1c; font-weight:bold;">SOS (${Math.ceil(p.bleedout)}s)</span>`
        : p.hiding
          ? '<span style="color:#38bdf8">Armadietto</span>'
          : '<span style="color:#4ade80">Vivo</span>';
    teamHtml += `<div class="mate-row"><span>${p.name}</span>${st}</div>`;
  });
  if (teamHtml !== lastTeamHtml) {
    lastTeamHtml = teamHtml;
    document.getElementById('team-status').innerHTML = teamHtml;
  }

  const banner = document.getElementById('downed-banner');
  if (localPlayer.alive && localPlayer.downed) {
    banner.style.display = 'block';
    document.getElementById('bleedout-sec').textContent = Math.ceil(localPlayer.bleedout);
  } else {
    banner.style.display = 'none';
  }

  for (const [id, k] of Object.entries(gameKeys)) {
    if (engine.keyMeshes[id]) engine.keyMeshes[id].visible = !k.collected;
    const el = document.getElementById(`key-${id}`);
    if (el) {
      const want = `${k.collected ? '[✓]' : '[ ]'} ${k.label}`;
      if (el.textContent !== want) {
        el.className = k.collected ? 'key-item collected' : 'key-item';
        el.textContent = want;
      }
    }
  }

  const fuseList = Object.values(gameFuses);
  const fixedCount = fuseList.filter((f) => f.fixed).length;
  const fEl = document.getElementById('fuse-status');
  if (fEl) {
    const done = fixedCount >= fuseList.length;
    fEl.className = done ? 'key-item collected' : 'key-item';
    fEl.textContent = `${done ? '[✓]' : '[ ]'} Quadri Elettrici: ${fixedCount}/${fuseList.length}`;
  }

  for (const [id, d] of Object.entries(gameDoors)) {
    if (engine.doorMeshes[id]) engine.doorMeshes[id].unlocked = d.unlocked;
  }
  gameBatteries.forEach((b) => {
    if (engine.batteryMeshes[b.id]) engine.batteryMeshes[b.id].visible = b.available;
  });
  gameCoffees.forEach((c) => {
    if (engine.coffeeMeshes[c.id]) engine.coffeeMeshes[c.id].visible = c.available;
  });
}

function addFeed(text, kind = 'info') {
  const feed = document.getElementById('feed');
  const div = document.createElement('div');
  div.className = 'feed-msg';
  const cols = { key: '#4ade80', door: '#ffd166', danger: '#ff3b3b', locked: '#ff9f1c' };
  div.style.borderLeftColor = cols[kind] || '#aaa';
  div.textContent = text;
  feed.appendChild(div);
  setTimeout(() => div.remove(), 5000);
}

function handleGameEvent(ev) {
  addFeed(ev.text, ev.kind);
  if (ev.kind === 'key') playTone(660, 0.25, 'triangle', 0.25);
  if (ev.kind === 'door') playTone(180, 0.45, 'sawtooth', 0.22);
  if (ev.kind === 'locked') playTone(130, 0.2, 'sawtooth', 0.15);
  if (ev.isDecoy && engine) engine.spawnDecoyEffect(ev.x, ev.z);
  if (ev.isPing && engine) {
    engine.spawnPingBeacon(ev.x, ev.z, ev.labelText);
    activePings.push({ x: ev.x, z: ev.z, createdAt: performance.now() });
  }
}

function triggerLocalJumpscare(entityId = 'gaudieri') {
  const spec = ENTITIES[entityId] || ENTITIES.gaudieri;
  localPlayer.alive = false;
  localPlayer.downed = false;
  localPlayer.hidingLockerId = -1;
  localPlayer.tabletOpen = false;
  localPlayer.jumpscareTimer = 2.2;

  document.getElementById('locker-overlay').style.display = 'none';
  document.getElementById('tablet-overlay').style.display = 'none';
  document.getElementById('downed-banner').style.display = 'none';
  document.getElementById('danger-vignette').style.opacity = '0';
  document.getElementById('jumpscare-name').textContent = `${spec.name.toUpperCase()} TI HA PRESO!`;
  document.getElementById('jumpscare-quote').textContent = `"${spec.catchphrase}"`;
  document.getElementById('jumpscare-hud').style.display = 'flex';

  engine.startJumpscare(entityId);
  playJumpscareSound(entityId);
}

function showEndScreen(status, message) {
  gameStatus = status;
  if (document.pointerLockElement) document.exitPointerLock();
  document.getElementById('locker-overlay').style.display = 'none';
  document.getElementById('tablet-overlay').style.display = 'none';
  document.getElementById('jumpscare-hud').style.display = 'none';
  engine.stopJumpscare();
  document.getElementById('end-screen').style.display = 'flex';
  const title = document.getElementById('end-title');
  title.textContent = status === 'victory' ? 'SIETE FUGGITI DA CALVANICO!' : 'GAME OVER';
  title.style.color = status === 'victory' ? '#4ade80' : '#ff3b3b';
  document.getElementById('end-msg').textContent = message;
  document.getElementById('back-lobby-btn').style.display = isHost ? 'inline-block' : 'none';
  if (!isHost) document.getElementById('end-msg').textContent += " (In attesa che l'Host torni in lobby...)";
}

// =========================================================
// 6. COLLISIONI, INPUT & LOOP 60FPS
// =========================================================
function isSolidAt(x, z, canCrawl) {
  const col = Math.floor(x / TILE_SIZE);
  const row = Math.floor(z / TILE_SIZE);
  if (row < 0 || row >= MAP_ROWS || col < 0 || col >= MAP_COLS) return true;
  const ch = RAW_MAP[row][col];
  if (ch === '#') return true;
  if (ch === 'V') {
    if (!canCrawl) return true;
    const lx = x - col * TILE_SIZE;
    const lz = z - row * TILE_SIZE;
    if (isVentNorthSouth(col, row)) return lx < 0.85 || lx > 3.15;
    return lz < 0.85 || lz > 3.15;
  }
  if (ch === 'R' && gameDoors.R && !gameDoors.R.unlocked) return true;
  if (ch === 'B' && gameDoors.B && !gameDoors.B.unlocked) return true;
  if (ch === 'E' && gameDoors.E && !gameDoors.E.unlocked) return true;
  return false;
}

function canMoveTo(x, z, canCrawl, r = 0.36) {
  return (
    !isSolidAt(x - r, z - r, canCrawl) &&
    !isSolidAt(x + r, z - r, canCrawl) &&
    !isSolidAt(x - r, z + r, canCrawl) &&
    !isSolidAt(x + r, z + r, canCrawl)
  );
}

function isInsideVent(x, z) {
  const r = 0.34;
  return (
    getTileAt(x - r, z - r) === 'V' ||
    getTileAt(x + r, z - r) === 'V' ||
    getTileAt(x - r, z + r) === 'V' ||
    getTileAt(x + r, z + r) === 'V'
  );
}

function safeLockPointer(el) {
  if (!el || !el.requestPointerLock) return;
  try {
    const res = el.requestPointerLock();
    if (res && typeof res.catch === 'function') res.catch(() => {});
  } catch {}
}

function toggleCCTVTablet() {
  if (localPlayer.downed) return;
  if (localPlayer.battery > 1 || localPlayer.tabletOpen) {
    localPlayer.tabletOpen = !localPlayer.tabletOpen;
    document.getElementById('tablet-overlay').style.display = localPlayer.tabletOpen ? 'flex' : 'none';
    playTone(localPlayer.tabletOpen ? 520 : 380, 0.07, 'sine', 0.12);
    if (localPlayer.tabletOpen && document.pointerLockElement) {
      document.exitPointerLock();
    } else if (!localPlayer.tabletOpen && engine) {
      safeLockPointer(engine.renderer.domElement);
    }
  }
}

document.addEventListener('pointerlockchange', () => {
  const pauseEl = document.getElementById('pause-banner');
  if (!pauseEl) return;
  const locked = engine && document.pointerLockElement === engine.renderer.domElement;
  pauseEl.style.display =
    currentScreen === 'game' && gameStatus === 'playing' && !locked && !localPlayer.tabletOpen
      ? 'block'
      : 'none';
});

document.addEventListener('click', (e) => {
  if (
    currentScreen === 'game' &&
    gameStatus === 'playing' &&
    !localPlayer.tabletOpen &&
    engine &&
    e.target === engine.renderer.domElement
  ) {
    ensureAudio();
    safeLockPointer(engine.renderer.domElement);
  }
});

document.addEventListener('mousemove', (e) => {
  if (currentScreen !== 'game' || !engine || localPlayer.tabletOpen) return;
  const locked = document.pointerLockElement === engine.renderer.domElement;
  const dragging = !locked && (e.buttons & 1) === 1;
  if (!locked && !dragging) return;
  if (Math.abs(e.movementX) > 180 || Math.abs(e.movementY) > 180) return;
  localPlayer.yaw -= e.movementX * 0.0022;
  localPlayer.pitch -= e.movementY * 0.0022;
  localPlayer.pitch = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, localPlayer.pitch));
  camSwayX = Math.max(-0.04, Math.min(0.04, camSwayX - e.movementX * 0.00025));
  camSwayY = Math.max(-0.04, Math.min(0.04, camSwayY + e.movementY * 0.00025));
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && skipLoadResolver) {
    skipLoadResolver();
    return;
  }
  if (
    currentScreen === 'game' &&
    ['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)
  ) {
    e.preventDefault();
  }
  keysPressed[e.code] = true;

  if (currentScreen !== 'game' || !localPlayer.alive || gameStatus !== 'playing') return;

  if (e.code === 'KeyN' && !e.repeat) {
    minimap.toggleExpand();
    return;
  }

  if ((e.code === 'KeyC' || e.code === 'KeyX') && !e.repeat && !localPlayer.downed && localPlayer.hidingLockerId === -1) {
    if (localPlayer.crouching && isInsideVent(localPlayer.x, localPlayer.z)) {
      showToast('Non puoi alzarti dentro un condotto!', '#f59e0b');
    } else {
      localPlayer.crouching = !localPlayer.crouching;
    }
  }

  if ((e.code === 'Tab' || e.code === 'KeyM') && !e.repeat) {
    toggleCCTVTablet();
  }

  if (localPlayer.tabletOpen && !e.repeat) {
    if (['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].includes(e.code)) {
      selectCCTVCamera(parseInt(e.code.replace('Digit', ''), 10) - 1);
    }
    if (e.code === 'KeyR') triggerCCTVLure();
  }

  if (e.code === 'KeyF' && !e.repeat && !localPlayer.downed && localPlayer.hidingLockerId === -1) {
    if (localPlayer.battery > 1) {
      localPlayer.flashlightOn = !localPlayer.flashlightOn;
      playTone(localPlayer.flashlightOn ? 900 : 500, 0.05, 'square', 0.08);
    }
  }

  if (e.code === 'KeyV' && !e.repeat && !localPlayer.downed) {
    if (localPlayer.pingCd > 0) {
      showToast(`Ping in ricarica (${Math.ceil(localPlayer.pingCd)}s)`, '#f59e0b');
    } else {
      localPlayer.pingCd = 5;
      const px = localPlayer.x - Math.sin(localPlayer.yaw) * 2.5;
      const pz = localPlayer.z - Math.cos(localPlayer.yaw) * 2.5;
      playTone(880, 0.1, 'sine', 0.16);
      if (isHost) handlePingMarker(profile.code, px, pz);
      else network.send({ type: 'PING_MARKER', x: px, z: pz });
    }
  }

  if (e.code === 'KeyB' && !e.repeat && !localPlayer.downed && localPlayer.battery >= 30) {
    for (const p of Object.values(gamePlayers)) {
      if (p.code !== profile.code && p.alive && Math.hypot(localPlayer.x - p.x, localPlayer.z - p.z) < 3.4) {
        localPlayer.battery -= 25;
        playTone(620, 0.15, 'sine', 0.2);
        addFeed(`🔋 Hai passato +25% batteria a ${p.name}!`, 'key');
        if (isHost) network.send({ type: 'GIVE_BATTERY', targetCode: p.code, fromName: profile.nickname, amount: 25 });
        else network.send({ type: 'TRANSFER_BATTERY', targetCode: p.code, fromName: profile.nickname, amount: 25 });
        break;
      }
    }
  }

  if (e.code === 'KeyQ' && !e.repeat && !localPlayer.downed && localPlayer.hidingLockerId === -1) {
    if (localPlayer.stunCd > 0) showToast(`Flash Stun in ricarica (${Math.ceil(localPlayer.stunCd)}s)`, '#f59e0b');
    else if (localPlayer.battery < 35) showToast('Serve almeno il 35% di batteria!', '#ef4444');
    else {
      localPlayer.battery -= 35;
      localPlayer.stunCd = 16;
      localPlayer.flashlightOn = true;
      const fl = document.getElementById('flash-overlay');
      fl.style.opacity = '0.85';
      setTimeout(() => {
        fl.style.opacity = '0';
      }, 90);
      playTone(1200, 0.18, 'sawtooth', 0.35);
      if (isHost) handleFlashStun(profile.code, localPlayer.x, localPlayer.z, localPlayer.yaw);
      else network.send({ type: 'FLASH_STUN', x: localPlayer.x, z: localPlayer.z, yaw: localPlayer.yaw });
    }
  }

  if (e.code === 'KeyG' && !e.repeat && !localPlayer.downed) {
    if (localPlayer.decoyCd > 0) showToast(`Esca in ricarica (${Math.ceil(localPlayer.decoyCd)}s)`, '#f59e0b');
    else {
      localPlayer.decoyCd = 10;
      playTone(750, 0.12, 'square', 0.3);
      setTimeout(() => playTone(980, 0.16, 'square', 0.25), 90);
      if (isHost) handleDecoyNoise(profile.code, localPlayer.x, localPlayer.z);
      else network.send({ type: 'DECOY_NOISE', x: localPlayer.x, z: localPlayer.z });
    }
  }

  if (e.code === 'KeyE' && !e.repeat && !localPlayer.downed) {
    if (localPlayer.hidingLockerId !== -1) {
      const lk = LOCKERS.find((l) => l.id === localPlayer.hidingLockerId);
      if (lk) {
        localPlayer.x = lk.x + Math.sin(lk.ry) * 1.05;
        localPlayer.z = lk.z + Math.cos(lk.ry) * 1.05;
      }
      localPlayer.hidingLockerId = -1;
      document.getElementById('locker-overlay').style.display = 'none';
      document.getElementById('breath-row').style.display = 'none';
      playTone(260, 0.12, 'triangle', 0.18);
      return;
    }

    for (const lk of LOCKERS) {
      if (Math.hypot(localPlayer.x - lk.x, localPlayer.z - lk.z) < 2.35) {
        localPlayer.hidingLockerId = lk.id;
        localPlayer.crouching = false;
        localPlayer.flashlightOn = false;
        localPlayer.x = lk.x;
        localPlayer.z = lk.z;
        localPlayer.yaw = lk.ry + Math.PI;
        localPlayer.pitch = 0;
        document.getElementById('locker-overlay').style.display = 'block';
        document.getElementById('breath-row').style.display = 'block';
        playTone(190, 0.14, 'triangle', 0.18);
        return;
      }
    }

    if (isHost) handlePlayerInteract(profile.code);
    else network.send({ type: 'INTERACT' });
  }
});

window.addEventListener('keyup', (e) => {
  keysPressed[e.code] = false;
});

function triggerCCTVLure() {
  if (!cctv) return;
  if (localPlayer.lureCd > 0) {
    showToast(`Allarme CCTV in ricarica (${Math.ceil(localPlayer.lureCd)}s)`, '#f59e0b');
    return;
  }
  localPlayer.lureCd = 14;
  const cam = cctv.getActiveCamera();
  playTone(950, 0.16, 'square', 0.22);
  if (isHost) handleCCTVLure(profile.code, cam.id);
  else network.send({ type: 'CCTV_LURE', camId: cam.id });
}

let lastT = performance.now();
let lastSend = 0;
let lastBeat = 0;
let lastStepSfx = 0;
let lastCueSfx = 0;
let walkBobPhase = 0;

function animate(now) {
  requestAnimationFrame(animate);
  if (!engine) return;

  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  let chaseIntensity = 0;

  if (currentScreen === 'lobby') {
    engine.camera.position.set(Math.sin(now * 0.0004) * 0.45, 2.25, 6.2);
    engine.camera.lookAt(0, 1.35, 0);
    engine.camera.rotation.z = 0;

    engine.lobbyAvatarsGroup.children.forEach((av, idx) => {
      const u = av.userData;
      if (!u || !u.torsoGroup) return;
      const t = now * 0.002 + idx * 1.3;
      u.torsoGroup.position.y = 0.1 + Math.sin(t) * 0.015;
      u.headGroup.rotation.y = Math.sin(t * 0.6) * 0.12;
    });
    engine.lobbyEntities.forEach((ent, idx) => {
      const u = ent.userData;
      if (!u) return;
      const t = now * 0.0014 + idx * 1.1;
      u.headGroup.rotation.z = Math.sin(t) * 0.06;
      u.headGroup.rotation.y = Math.sin(t * 0.5) * 0.08;
    });
    if (engine.lobbyDust) engine.lobbyDust.rotation.y = now * 0.00008;
    engine.updateAnimatedEffects(now, dt, {});
  } else if (currentScreen === 'game') {
    let sprinting = false;
    let currentNoise = 0;
    let divaSanity = 0;
    let dangerLevel = 0;
    let jumpscareAmt = 0;

    if (localPlayer.stunCd > 0) localPlayer.stunCd = Math.max(0, localPlayer.stunCd - dt);
    if (localPlayer.decoyCd > 0) localPlayer.decoyCd = Math.max(0, localPlayer.decoyCd - dt);
    if (localPlayer.pingCd > 0) localPlayer.pingCd = Math.max(0, localPlayer.pingCd - dt);
    if (localPlayer.lureCd > 0) localPlayer.lureCd = Math.max(0, localPlayer.lureCd - dt);
    if (localPlayer.speedBoostTimer > 0) localPlayer.speedBoostTimer = Math.max(0, localPlayer.speedBoostTimer - dt);

    if (localPlayer.jumpscareTimer > 0) {
      localPlayer.jumpscareTimer -= dt;
      jumpscareAmt = 1.0;
      const t = 2.2 - localPlayer.jumpscareTimer;
      const lungeZ = -1.35 + Math.min(1, t * 4.5) * 0.52;
      const rig = engine.jumpscareRigs[engine.activeJumpscareId];
      if (rig) {
        rig.position.set((Math.random() - 0.5) * 0.09, -1.78 + (Math.random() - 0.5) * 0.09, lungeZ);
        rig.rotation.z = (Math.random() - 0.5) * 0.16;
        const ju = rig.userData;
        ju.armL.shoulder.rotation.x = -1.25;
        ju.armR.shoulder.rotation.x = -1.25;
      }
      engine.jumpscareLight.intensity = Math.floor(now / 55) % 2 === 0 ? 18 : 5;
      engine.jumpscareLight.color.setHex(Math.floor(now / 70) % 2 === 0 ? 0xff2222 : 0xffffff);

      if (localPlayer.jumpscareTimer <= 0) {
        engine.stopJumpscare();
        document.getElementById('jumpscare-hud').style.display = 'none';
      }
    } else if (localPlayer.alive && gameStatus === 'playing') {
      const isHiding = localPlayer.hidingLockerId !== -1;
      const diff = DIFFICULTIES.find((d) => d.night === roomSettings.night) || DIFFICULTIES[0];

      const nearMate = Object.values(gamePlayers).some(
        (p) => p.code !== profile.code && p.alive && !p.downed && Math.hypot(localPlayer.x - p.x, localPlayer.z - p.z) < 8.0
      );

      if (isHiding) {
        if (keysPressed['Space'] && localPlayer.breath > 2) {
          localPlayer.holdingBreath = true;
          localPlayer.breath = Math.max(0, localPlayer.breath - 24 * dt);
        } else {
          localPlayer.holdingBreath = false;
          localPlayer.breath = Math.min(100, localPlayer.breath + 18 * dt);
        }
        document.getElementById('breath-fill').style.width = `${Math.round(localPlayer.breath)}%`;
      } else {
        localPlayer.holdingBreath = false;
        localPlayer.breath = Math.min(100, localPlayer.breath + 25 * dt);

        let mf = 0;
        let mr = 0;
        if (keysPressed['KeyW'] || keysPressed['ArrowUp']) mf += 1;
        if (keysPressed['KeyS'] || keysPressed['ArrowDown']) mf -= 1;
        if (keysPressed['KeyD'] || keysPressed['ArrowRight']) mr += 1;
        if (keysPressed['KeyA'] || keysPressed['ArrowLeft']) mr -= 1;

        const moving = mf !== 0 || mr !== 0;
        const canCrawl = localPlayer.crouching || localPlayer.downed;

        if (moving && !canCrawl && (keysPressed['ShiftLeft'] || keysPressed['ShiftRight']) && localPlayer.stamina > 2) {
          sprinting = true;
          localPlayer.stamina = Math.max(0, localPlayer.stamina - 27 * dt);
        } else {
          localPlayer.stamina = Math.min(100, localPlayer.stamina + (nearMate ? 21 : 14) * dt);
        }

        const boostMult = localPlayer.speedBoostTimer > 0 ? 1.28 : 1.0;
        const speed =
          (localPlayer.downed ? 1.55 : localPlayer.crouching ? 2.85 : sprinting ? 7.1 : 4.55) * boostMult;

        if (moving) {
          const prevX = localPlayer.x;
          const prevZ = localPlayer.z;
          const len = Math.hypot(mf, mr);
          const nf = mf / len;
          const nr = mr / len;
          const sin = Math.sin(localPlayer.yaw);
          const cos = Math.cos(localPlayer.yaw);
          const dx = (-sin * nf + cos * nr) * speed * dt;
          const dz = (-cos * nf - sin * nr) * speed * dt;
          if (canMoveTo(localPlayer.x + dx, localPlayer.z, canCrawl)) localPlayer.x += dx;
          if (canMoveTo(localPlayer.x, localPlayer.z + dz, canCrawl)) localPlayer.z += dz;
          localPlayer.vx = (localPlayer.x - prevX) / Math.max(0.001, dt);
          localPlayer.vz = (localPlayer.z - prevZ) / Math.max(0.001, dt);
          currentNoise = localPlayer.downed ? 3.5 : localPlayer.crouching ? 2.5 : sprinting ? 22 : 9.5;
          walkBobPhase += dt * (sprinting ? 13 : 8);

          const stepInt = sprinting ? 280 : localPlayer.crouching ? 500 : 410;
          if (now - lastStepSfx > stepInt) {
            lastStepSfx = now;
            if (isInsideVent(localPlayer.x, localPlayer.z)) playTone(215, 0.06, 'triangle', 0.08);
            else playTone(sprinting ? 95 : 70, 0.05, 'sine', sprinting ? 0.09 : 0.045);
          }
        } else {
          localPlayer.vx = 0;
          localPlayer.vz = 0;
        }
      }

      // Battery charge & drain
      const nearCharger = Math.hypot(localPlayer.x - CHARGE_STATION.x, localPlayer.z - CHARGE_STATION.z) < 2.3;
      if (nearCharger) localPlayer.battery = Math.min(100, localPlayer.battery + 18 * dt);

      const drain =
        ((localPlayer.flashlightOn && !localPlayer.downed && !isHiding ? 1.55 : 0) +
          (localPlayer.tabletOpen ? 1.35 : 0)) *
        diff.batteryDrainMult;
      if (drain > 0) {
        localPlayer.battery = Math.max(0, localPlayer.battery - drain * dt);
        if (localPlayer.battery <= 0) {
          localPlayer.flashlightOn = false;
          if (localPlayer.tabletOpen) toggleCCTVTablet();
        }
      } else if (!nearCharger) {
        localPlayer.battery = Math.min(100, localPlayer.battery + 3.8 * dt);
      }

      // Closest enemy calculations for flicker, audio cues & Diva sanity
      let minDist = Infinity;
      let closestEnt = null;
      for (const ent of gameEntities) {
        const d = Math.hypot(localPlayer.x - ent.x, localPlayer.z - ent.z);
        if (d < minDist) {
          minDist = d;
          closestEnt = ent;
        }
        if (ent.id === 'diva' && ent.gazeSlowed && d < 20 && isPlayerLookingAt(localPlayer, ent, 0.72)) {
          divaSanity = Math.max(divaSanity, Math.min(1, 1 - d / 20));
        }
      }

      // Flashlight physical intensity + flicker near danger or low battery
      const flashActive = localPlayer.flashlightOn && !localPlayer.downed && !isHiding;
      let flashFlicker = 1.0;
      if (flashActive && (minDist < 8.5 || localPlayer.battery < 14)) {
        flashFlicker = Math.sin(now * 0.045) * Math.sin(now * 0.09) > 0.55 ? 0.22 : 1.0;
      }
      engine.flashlight.intensity = flashActive ? 58 * flashFlicker : 0;
      engine.flashVolCone.visible = flashActive && flashFlicker > 0.5;

      // Camera positioning with subtle walking head-bob + 3D flashlight viewmodel
      const baseTargetY = isHiding ? 1.55 : localPlayer.downed ? 0.52 : localPlayer.crouching ? 0.74 : 1.7;
      localPlayer.y += (baseTargetY - localPlayer.y) * (1 - Math.exp(-14 * dt));
      const bob = !isHiding && currentNoise > 2 ? Math.sin(walkBobPhase) * 0.032 : 0;
      const vmBobX = !isHiding && currentNoise > 2 ? Math.cos(walkBobPhase * 0.5) * 0.015 : 0;
      const vmBobY = !isHiding && currentNoise > 2 ? Math.abs(Math.sin(walkBobPhase)) * -0.018 : 0;
      camSwayX *= Math.exp(-10 * dt);
      camSwayY *= Math.exp(-10 * dt);
      if (engine.flashlightVM) {
        engine.flashlightVM.group.visible = !isHiding && !localPlayer.downed && !localPlayer.tabletOpen;
        engine.updateFlashlightViewmodel(flashActive && flashFlicker > 0.5, localPlayer.battery, vmBobX, vmBobY, camSwayX, camSwayY);
      }
      engine.camera.position.set(localPlayer.x, localPlayer.y + bob, localPlayer.z);
      engine.camera.rotation.y = localPlayer.yaw;
      engine.camera.rotation.x = localPlayer.pitch;

      // Hold [E] actions: Revive downed teammate OR Repair Circuit Breaker (F)
      let reviveTarget = null;
      if (!localPlayer.downed && !isHiding) {
        for (const p of Object.values(gamePlayers)) {
          if (p.code !== profile.code && p.alive && p.downed && Math.hypot(localPlayer.x - p.x, localPlayer.z - p.z) < 2.8) {
            reviveTarget = p;
            break;
          }
        }
      }
      let fuseTarget = null;
      if (!localPlayer.downed && !isHiding && !reviveTarget) {
        for (const f of Object.values(gameFuses)) {
          if (!f.fixed && Math.hypot(localPlayer.x - f.x, localPlayer.z - f.z) < 2.9) {
            fuseTarget = f;
            break;
          }
        }
      }

      const holdWrap = document.getElementById('hold-bar-wrap');
      const holdLbl = document.getElementById('hold-bar-label');
      const holdFill = document.getElementById('hold-bar-fill');
      if (reviveTarget && keysPressed['KeyE']) {
        localPlayer.holdKind = 'revive';
        localPlayer.holdProgress += dt / 1.8;
        holdWrap.style.display = 'block';
        holdLbl.textContent = `Rianimazione ${reviveTarget.name}...`;
        holdFill.style.width = `${Math.min(100, localPlayer.holdProgress * 100)}%`;
        if (localPlayer.holdProgress >= 1) {
          localPlayer.holdProgress = 0;
          holdWrap.style.display = 'none';
          if (isHost) handleRevivePlayer(profile.code, reviveTarget.code);
          else network.send({ type: 'REVIVE_PLAYER', targetCode: reviveTarget.code });
        }
      } else if (fuseTarget && keysPressed['KeyE']) {
        localPlayer.holdKind = 'fuse';
        localPlayer.holdProgress += dt / 3.0;
        currentNoise = Math.max(currentNoise, 14);
        holdWrap.style.display = 'block';
        holdLbl.textContent = 'Riparazione Quadro Elettrico...';
        holdFill.style.width = `${Math.min(100, localPlayer.holdProgress * 100)}%`;
        if (localPlayer.holdProgress >= 1) {
          localPlayer.holdProgress = 0;
          holdWrap.style.display = 'none';
          playTone(540, 0.25, 'triangle', 0.25);
          if (isHost) handleFuseComplete(profile.code, fuseTarget.id);
          else network.send({ type: 'FUSE_PROGRESS', fuseId: fuseTarget.id });
        }
      } else {
        localPlayer.holdProgress = 0;
        localPlayer.holdKind = null;
        holdWrap.style.display = 'none';
      }

      // Contextual Prompt
      let promptTxt = '';
      if (isHiding) {
        promptTxt = '[E] Esci · [Tieni SPAZIO] Trattieni il respiro';
      } else if (reviveTarget) {
        promptTxt = `[Tieni E] Rianima ${reviveTarget.name}`;
      } else if (fuseTarget) {
        promptTxt = '[Tieni E] Ripara Quadro Elettrico';
      } else if (!localPlayer.downed) {
        for (const k of Object.values(gameKeys)) {
          if (!k.collected && Math.hypot(localPlayer.x - k.x, localPlayer.z - k.z) < 3.1) {
            promptTxt = `[E] Raccogli ${k.label}`;
            break;
          }
        }
        if (!promptTxt) {
          for (const d of Object.values(gameDoors)) {
            if (!d.unlocked) {
              const c = tileCenter(d.col, d.row);
              if (Math.hypot(localPlayer.x - c.x, localPlayer.z - c.z) < 3.6) {
                promptTxt = d.id === 'E' ? "[E] Apri l'Uscita Calvanico" : '[E] Sblocca Porta';
                break;
              }
            }
          }
        }
        if (!promptTxt) {
          for (const lk of LOCKERS) {
            if (Math.hypot(localPlayer.x - lk.x, localPlayer.z - lk.z) < 2.35) {
              promptTxt = "[E] Nasconditi nell'armadietto";
              break;
            }
          }
        }
        if (!promptTxt && nearCharger) promptTxt = '⚡ Stazione di Ricarica Batteria attiva';
        if (!promptTxt && !localPlayer.crouching) {
          const fx = localPlayer.x - Math.sin(localPlayer.yaw) * 1.8;
          const fz = localPlayer.z - Math.cos(localPlayer.yaw) * 1.8;
          if (getTileAt(fx, fz) === 'V') promptTxt = 'Premi [C] per strisciare nel condotto!';
        }
      }
      if (promptTxt !== lastPromptText) {
        lastPromptText = promptTxt;
        const pEl = document.getElementById('prompt');
        pEl.style.display = promptTxt ? 'block' : 'none';
        if (promptTxt) pEl.textContent = promptTxt;
      }

      // Zone name & Radar motion-sensor sweep
      const pg = worldToGrid(localPlayer.x, localPlayer.z);
      let zoneName = 'CORRIDOIO';
      let bestZD = Infinity;
      for (const z of ZONES) {
        const zd = Math.hypot(pg.col - z.col, pg.row - z.row);
        if (zd < bestZD) {
          bestZD = zd;
          zoneName = z.name;
        }
      }
      document.getElementById('zone-label').textContent = zoneName;

      if (now - lastRadarSweep > 1150) {
        lastRadarSweep = now;
        for (const ent of gameEntities) {
          radarPingMap.set(ent.id, { x: ent.x, z: ent.z, time: now });
        }
      }

      minimap.render({
        now,
        localPlayer,
        localCode: profile.code,
        players: gamePlayers,
        keys: gameKeys,
        doors: gameDoors,
        fuses: gameFuses,
        entities: gameEntities,
        pings: activePings,
        radarPingMap,
      });

      if (localPlayer.tabletOpen && cctv) {
        cctv.renderLiveFeed(engine.renderer, engine.scene, now, minDist < 12);
      }

      // Danger vignette, directional threat arc, heartbeat & character cues
      const dv = document.getElementById('danger-vignette');
      const threatEl = document.getElementById('threat-arc');
      if (minDist < 16) {
        dangerLevel = Math.max(0, 1 - minDist / 16);
        chaseIntensity =
          closestEnt && closestEnt.mode === 'CHASE' ? Math.max(0.45, dangerLevel) : dangerLevel * 0.55;
        dv.style.opacity = (dangerLevel * 0.9).toFixed(2);
        const iv = Math.max(270, minDist * 65);
        if (now - lastBeat > iv) {
          lastBeat = now;
          playTone(55, 0.12, 'sine', 0.15 + dangerLevel * 0.22);
        }
        if (closestEnt && minDist < 11 && now - lastCueSfx > 5200) {
          lastCueSfx = now;
          playCharacterCue(closestEnt.id);
        }
        if (closestEnt && minDist < 10.5) {
          const worldAng = Math.atan2(closestEnt.x - localPlayer.x, closestEnt.z - localPlayer.z);
          const relDeg = ((Math.PI - worldAng - localPlayer.yaw) * 180) / Math.PI;
          threatEl.style.opacity = Math.min(1, (10.5 - minDist) / 6).toFixed(2);
          threatEl.style.transform = `rotate(${-relDeg.toFixed(1)}deg)`;
        } else {
          threatEl.style.opacity = '0';
        }
      } else {
        dv.style.opacity = '0';
        threatEl.style.opacity = '0';
        if (gameEntities.some((e) => e.mode === 'CHASE')) chaseIntensity = 0.22;
      }

      // HUD bars
      const nBucket = Math.round((currentNoise / 22) * 100);
      if (nBucket !== lastNoiseBucket) {
        lastNoiseBucket = nBucket;
        const nf = document.getElementById('noise-fill');
        nf.style.width = `${nBucket}%`;
        nf.style.background = nBucket > 65 ? '#ff3b3b' : nBucket > 25 ? '#f5c518' : '#22c55e';
        document.getElementById('noise-txt').textContent =
          nBucket > 65 ? 'FORTE!' : nBucket > 25 ? 'Medio' : 'Silenzio';
      }
      const stPct = Math.round(localPlayer.stamina);
      if (stPct !== lastStaminaPct) {
        lastStaminaPct = stPct;
        document.getElementById('stamina-fill').style.width = `${stPct}%`;
      }
      document.getElementById('boost-txt').textContent =
        localPlayer.speedBoostTimer > 0 ? `⚡ ${Math.ceil(localPlayer.speedBoostTimer)}s` : '';

      const batPct = Math.round(localPlayer.battery);
      if (batPct !== lastBatPct) {
        lastBatPct = batPct;
        document.getElementById('battery-fill').style.width = `${batPct}%`;
      }

      const cLbl = localPlayer.crouching ? 'Abbassato' : 'In piedi';
      if (cLbl !== lastCrouchLabel) {
        lastCrouchLabel = cLbl;
        const cs = document.getElementById('crouch-status');
        cs.textContent = cLbl;
        cs.style.color = localPlayer.crouching ? '#38bdf8' : '#cbd5e1';
      }
      const sLbl =
        localPlayer.stunCd > 0
          ? `${Math.ceil(localPlayer.stunCd)}s`
          : localPlayer.battery < 35
            ? 'Poca bat.'
            : 'Pronto (-35%)';
      if (sLbl !== lastStunLabel) {
        lastStunLabel = sLbl;
        const ss = document.getElementById('stun-status');
        ss.textContent = sLbl;
        ss.style.color =
          localPlayer.stunCd > 0 ? '#f59e0b' : localPlayer.battery < 35 ? '#ef4444' : '#4ade80';
      }
      const dLbl = localPlayer.decoyCd > 0 ? `${Math.ceil(localPlayer.decoyCd)}s` : 'Pronto';
      if (dLbl !== lastDecoyLabel) {
        lastDecoyLabel = dLbl;
        const ds = document.getElementById('decoy-status');
        ds.textContent = dLbl;
        ds.style.color = localPlayer.decoyCd > 0 ? '#f59e0b' : '#4ade80';
      }

      // Network player sync
      if (isHost) {
        const me = gamePlayers[profile.code];
        if (me && me.alive) {
          me.x = localPlayer.x;
          me.z = localPlayer.z;
          me.vx = localPlayer.vx;
          me.vz = localPlayer.vz;
          me.yaw = localPlayer.yaw;
          me.flashlight = localPlayer.flashlightOn;
          me.sprinting = sprinting;
          me.crouching = localPlayer.crouching;
          me.hiding = isHiding;
          me.holdingBreath = localPlayer.holdingBreath;
          me.noise = currentNoise;
          if (!me.downed) checkWinCondition(me);
        }
      } else if (now - lastSend > 33) {
        lastSend = now;
        network.send({
          type: 'PLAYER_MOVE',
          x: Math.round(localPlayer.x * 100) / 100,
          z: Math.round(localPlayer.z * 100) / 100,
          vx: Math.round(localPlayer.vx * 100) / 100,
          vz: Math.round(localPlayer.vz * 100) / 100,
          yaw: Math.round(localPlayer.yaw * 1000) / 1000,
          flashlight: localPlayer.flashlightOn,
          sprinting,
          crouching: localPlayer.crouching,
          hiding: isHiding,
          holdingBreath: localPlayer.holdingBreath,
          noise: currentNoise,
        });
      }
    } else if (!localPlayer.alive && gameEntities.length > 0) {
      // Spectator cam follows lead entity
      const targetEnt = gameEntities[0];
      engine.camera.position.set(targetEnt.x, 6.8, targetEnt.z + 4.8);
      engine.camera.lookAt(targetEnt.x, 1.5, targetEnt.z);
      engine.flashlight.intensity = 0;
      engine.flashVolCone.visible = false;
      if (engine.flashlightVM) engine.flashlightVM.group.visible = false;
    }

    // Animate remote players with dead-reckoning velocity extrapolation + shortest-angle yaw
    const smooth = 1 - Math.exp(-15 * dt);
    for (const rm of Object.values(engine.remoteMeshes)) {
      const u = rm.userData;
      const age = Math.min(0.11, Math.max(0, (now - (u.lastNetTime || now)) / 1000));
      const tx = u.targetX + (u.vx || 0) * age;
      const tz = u.targetZ + (u.vz || 0) * age;
      const moveDist = Math.hypot(tx - rm.position.x, tz - rm.position.z);
      rm.position.x += (tx - rm.position.x) * smooth;
      rm.position.z += (tz - rm.position.z) * smooth;
      rm.rotation.y += wrapAngleDelta(u.targetYaw - rm.rotation.y) * smooth;
      rm.scale.y += ((u.downed ? 0.45 : u.crouching ? 0.65 : 1.0) - rm.scale.y) * smooth;

      if (moveDist > 0.015) {
        u.walkPhase += Math.min(0.45, moveDist * 1.4);
        const s = Math.sin(u.walkPhase);
        u.legL.hipPivot.rotation.x = s * 0.65;
        u.legR.hipPivot.rotation.x = -s * 0.65;
        u.legL.shinPivot.rotation.x = Math.max(0, -s * 0.55);
        u.legR.shinPivot.rotation.x = Math.max(0, s * 0.55);
        u.armL.shoulderPivot.rotation.x = -s * 0.5;
      } else {
        u.legL.hipPivot.rotation.x *= 0.85;
        u.legR.hipPivot.rotation.x *= 0.85;
        u.legL.shinPivot.rotation.x *= 0.85;
        u.legR.shinPivot.rotation.x *= 0.85;
        u.armL.shoulderPivot.rotation.x *= 0.85;
      }
    }

    // Animate Calvanico Entities with dead-reckoning + player head-tracking
    for (const ent of gameEntities) {
      const mesh = engine.entityMeshes[ent.id];
      if (!mesh) continue;
      const age = ent._lastNetTime ? Math.min(0.11, Math.max(0, (now - ent._lastNetTime) / 1000)) : 0;
      const ex = ent.x + (ent.vx || 0) * age;
      const ez = ent.z + (ent.vz || 0) * age;
      mesh.position.x += (ex - mesh.position.x) * smooth;
      mesh.position.z += (ez - mesh.position.z) * smooth;
      mesh.rotation.y += wrapAngleDelta(ent.yaw - mesh.rotation.y) * smooth;

      const u = mesh.userData;
      if (ent.id === 'diva' && u.setEyesOpen) {
        u.setEyesOpen(Boolean(ent.eyesOpen));
      }

      if (ent.mode === 'STUNNED') {
        u.headGroup.rotation.z = Math.sin(now * 0.05) * 0.35;
        u.headGroup.rotation.y *= 0.85;
        u.torso.rotation.x = -0.15;
        u.armL.shoulder.rotation.x = -1.3;
        u.armR.shoulder.rotation.x = -1.3;
        if (u.aura) u.aura.color.setHex(Math.floor(now / 80) % 2 === 0 ? 0xffffff : 0x38bdf8);
      } else {
        const spec = ENTITIES[ent.id] || ENTITIES.gaudieri;
        if (u.aura) u.aura.color.setHex(spec.accentColor);
        const chase = ent.mode === 'CHASE';
        const phase = now * (chase ? 0.014 : 0.0085);
        const s = Math.sin(phase);
        u.pelvis.position.y = 1.02 + Math.abs(Math.cos(phase)) * 0.06;
        u.torso.rotation.z = s * 0.05;
        u.torso.rotation.x = chase ? 0.14 : 0.04;
        u.legL.hip.rotation.x = s * 0.58;
        u.legR.hip.rotation.x = -s * 0.58;
        u.legL.knee.rotation.x = Math.max(0, -s * 0.65);
        u.legR.knee.rotation.x = Math.max(0, s * 0.65);
        u.armL.shoulder.rotation.x = chase ? -0.9 + s * 0.25 : -s * 0.45;
        u.armR.shoulder.rotation.x = chase ? -0.9 - s * 0.25 : s * 0.45;
        u.headGroup.rotation.z = Math.sin(now * 0.003) * 0.08;

        // Creepy head-tracking toward local player within 14m
        const distPlayer = Math.hypot(localPlayer.x - mesh.position.x, localPlayer.z - mesh.position.z);
        if (distPlayer < 14 && localPlayer.alive) {
          const desiredWorld = Math.atan2(localPlayer.x - mesh.position.x, localPlayer.z - mesh.position.z);
          const relYaw = Math.max(-0.65, Math.min(0.65, wrapAngleDelta(desiredWorld - mesh.rotation.y)));
          u.headGroup.rotation.y += (relYaw - u.headGroup.rotation.y) * smooth;
        } else {
          u.headGroup.rotation.y *= 0.9;
        }
      }
    }

    engine.updateAnimatedEffects(now, dt, {
      danger: dangerLevel,
      sanity: divaSanity,
      jumpscare: jumpscareAmt,
      doors: gameDoors,
      fuses: gameFuses,
      allFusesFixed: areAllFusesFixed(),
    });
  }

  updateHorrorMusic(now, currentScreen, gameStatus, chaseIntensity);
  engine.render();
}

// =========================================================
// 7. DOM EVENT LISTENERS & AVVIO
// =========================================================
document.getElementById('splash-mute-btn').onclick = () => {
  const vid = document.getElementById('splash-video');
  vid.muted = !vid.muted;
  document.getElementById('splash-mute-btn').textContent = vid.muted ? '🔇 Audio Video: OFF' : '🔊 Audio Video: ON';
};

document.getElementById('enter-game-btn').onclick = async () => {
  ensureAudio();
  const vid = document.getElementById('splash-video');
  vid.pause();
  document.getElementById('splash-screen').style.display = 'none';
  await ensureAssetsLoaded();
  if (profile.nickname && profile.code) {
    enterLobbyScreen();
  } else {
    currentScreen = 'login';
    document.getElementById('login-screen').style.display = 'flex';
  }
};

document.getElementById('login-save-btn').onclick = async () => {
  ensureAudio();
  const nick = document.getElementById('login-nick').value.trim();
  if (!nick) return showToast('Inserisci un nickname!', '#ef4444');
  profile.nickname = nick.slice(0, 14);
  if (!profile.code) profile.code = generateFriendCode(profile.nickname);
  saveProfile();
  await ensureAssetsLoaded();
  enterLobbyScreen();
};

document.getElementById('change-nick-btn').onclick = () => {
  const n = prompt('Nuovo nickname:', profile.nickname);
  if (n && n.trim()) {
    profile.nickname = n.trim().slice(0, 14);
    saveProfile();
    network.updateProfile({ name: profile.nickname });
    updateLobbyUI();
  }
};

document.getElementById('copy-code-btn').onclick = () => {
  navigator.clipboard.writeText(profile.code);
  showToast('Codice Amico copiato!', '#4ade80');
};

document.getElementById('copy-link-btn').onclick = () => {
  navigator.clipboard.writeText(`${location.origin}${location.pathname}?join=${profile.code}`);
  showToast('Link invito copiato! Mandalo agli amici.', '#4ade80');
};

document.getElementById('mute-btn').onclick = () => {
  ensureAudio();
  const m = toggleMute();
  document.getElementById('mute-btn').textContent = m ? '🔇 Muto' : '🔊 Audio';
};

document.getElementById('fullscreen-btn').onclick = async () => {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
  } catch {}
};

document.getElementById('add-friend-btn').onclick = () => {
  const val = document.getElementById('add-friend-input').value.trim().toUpperCase();
  if (!val || val === profile.code) return;
  addFriendLocal(val, val);
  document.getElementById('add-friend-input').value = '';
  showToast(`${val} aggiunto agli amici!`, '#4ade80');
  network.send({ type: 'CHECK_ONLINE', codes: profile.friends.map((f) => f.code) });
};

document.getElementById('quick-join-btn').onclick = () => {
  const val = document.getElementById('add-friend-input').value.trim().toUpperCase();
  if (!val || val === profile.code) return;
  network.send({ type: 'JOIN_ROOM', roomId: val });
};

document.getElementById('tab-friends-btn').onclick = () => {
  document.getElementById('tab-friends-btn').classList.add('active');
  document.getElementById('tab-rooms-btn').classList.remove('active');
  document.getElementById('friends-tab').style.display = 'block';
  document.getElementById('rooms-tab').style.display = 'none';
};

document.getElementById('tab-rooms-btn').onclick = () => {
  document.getElementById('tab-rooms-btn').classList.add('active');
  document.getElementById('tab-friends-btn').classList.remove('active');
  document.getElementById('rooms-tab').style.display = 'block';
  document.getElementById('friends-tab').style.display = 'none';
  network.send({ type: 'LIST_ROOMS' });
};

document.getElementById('refresh-rooms-btn').onclick = () => network.send({ type: 'LIST_ROOMS' });

document.getElementById('chat-send-btn').onclick = () => {
  const inp = document.getElementById('chat-input');
  const text = inp.value.trim();
  if (!text) return;
  network.send({ type: 'LOBBY_CHAT', text });
  inp.value = '';
};

document.getElementById('chat-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') document.getElementById('chat-send-btn').click();
});

document.getElementById('night-select').onchange = (e) => {
  if (!isHost) return;
  const n = parseInt(e.target.value, 10);
  const diff = DIFFICULTIES.find((d) => d.night === n) || DIFFICULTIES[0];
  roomSettings.night = n;
  roomSettings.activeEntities = [...diff.defaultEntities];
  network.send({
    type: 'SET_SETTINGS',
    night: n,
    activeEntities: roomSettings.activeEntities,
  });
  renderRosterCards();
};

document.getElementById('public-room-chk').onchange = (e) => {
  if (!isHost) return;
  roomSettings.publicRoom = e.target.checked;
  network.send({ type: 'SET_SETTINGS', publicRoom: roomSettings.publicRoom });
};

document.getElementById('accept-invite-btn').onclick = () => {
  document.getElementById('invite-popup').style.display = 'none';
  if (pendingInvite) {
    addFriendLocal(pendingInvite.fromName, pendingInvite.fromCode);
    network.send({ type: 'JOIN_ROOM', roomId: pendingInvite.roomId || pendingInvite.hostCode });
    pendingInvite = null;
  }
};

document.getElementById('decline-invite-btn').onclick = () => {
  document.getElementById('invite-popup').style.display = 'none';
  if (pendingInvite) {
    network.send({ type: 'INVITE_DECLINED', toCode: pendingInvite.fromCode });
    pendingInvite = null;
  }
};

document.getElementById('leave-lobby-btn').onclick = () => {
  network.send({ type: 'LEAVE_ROOM' });
  showToast('Tornato nella tua lobby.', '#cbd5e1');
};

document.getElementById('ready-btn').onclick = () => {
  const me = lobbyMembers.find((m) => m.code === profile.code);
  network.send({ type: 'TOGGLE_READY', ready: !(me && me.ready) });
};

document.getElementById('start-btn').onclick = () => {
  ensureAudio();
  if (isHost) startHostGame();
};

document.getElementById('back-lobby-btn').onclick = () => {
  if (isHost) {
    network.send({ type: 'RETURN_LOBBY' });
    exitGameToLobby();
  }
};

document.getElementById('skip-load-btn').onclick = () => {
  if (skipLoadResolver) skipLoadResolver();
};

document.getElementById('minimap-wrap').onclick = () => {
  if (minimap) minimap.toggleExpand();
};

document.getElementById('tablet-close-btn').onclick = () => {
  if (localPlayer.tabletOpen) toggleCCTVTablet();
};

document.getElementById('cctv-lure-btn').onclick = () => {
  triggerCCTVLure();
};

document.getElementById('quality-select').onchange = (e) => {
  if (engine) engine.setQuality(e.target.value);
};

// Start preloading textures immediately in the background during splash video
ensureAssetsLoaded();
requestAnimationFrame(animate);
