import * as THREE from 'three';
import {
  applySoundLure,
  createEntityState,
  damageEntity,
  hasLineOfSight,
  isPlayerLookingAt,
  stepEntitiesAI,
} from './ai.js';
import {
  ensureAudio,
  getMuted,
  playAmmoPickup,
  playBloodHit,
  playCharacterCue,
  playDecoyAlarm,
  playEntityKO,
  playHeartbeat,
  playJumpscareSound,
  playMedkitUse,
  playMeleeWhoosh,
  playShotgunBlast,
  playTaserZap,
  playTauntHorn,
  playTone,
  playTrapSnap,
  toggleMute,
  updateHorrorMusic,
} from './audio.js';
import { LiveCCTVSystem } from './cctv.js';
import {
  AMMO_SPOTS,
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
  MEDKIT_SPOTS,
  RAW_MAP,
  SKINS,
  SURVIVAL_TIPS,
  TAUNT_LINES,
  TILE_SIZE,
  WEAPONS,
  WEAPON_ORDER,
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
// 2. STATO APPLICAZIONE & RETE DUAL-TRANSPORT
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
let gameAmmos = [];
let gameMedkits = [];
let gameTraps = {};
let gameEntities = [];
let gamePlayers = {};
let activePings = [];
let activeDecoys = [];
let hostLoopStop = null;
let fastTickSeq = 0;
let lastFastTickSeq = 0;
let worldDirty = true;
let lastWorldSyncAt = 0;
let camSwayX = 0;
let camSwayY = 0;
let camShake = 0;
let bloodFlash = 0;
let hitmarkerTimer = 0;
let lastKillerId = 'gaudieri';
let matchStartTime = 0;
let matchStats = { hits: 0, kos: 0, revives: 0 };
let spectatorIndex = 0;
let lastBleedDripAt = 0;
let isMatchLoading = false;

const radarPingMap = new Map();
let lastRadarSweep = 0;

let localPlayer = createDefaultLocalPlayer(6, 6);

function createDefaultLocalPlayer(x, z) {
  return {
    x,
    y: 1.7,
    z,
    vx: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    hp: 100,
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
    weaponId: 'flashlight',
    ammo: {
      taser: WEAPONS.taser.startAmmo,
      shotgun: WEAPONS.shotgun.startAmmo,
      trap: WEAPONS.trap.startAmmo,
    },
    weaponCd: 0,
    stunCd: 0,
    decoyCd: 0,
    tauntCd: 0,
    pingCd: 0,
    lureCd: 0,
    holdProgress: 0,
    holdKind: null,
    jumpscareTimer: 0,
  };
}

const keysPressed = {};

const network = new CalvanicoNetwork({
  onConnectionChange(connected, rttMs, label) {
    const netEl = document.getElementById('net-status');
    const pingEl = document.getElementById('ping-badge');
    if (connected) {
      netEl.textContent = `● ${label || 'Connesso (Wi-Fi stabile)'}`;
      netEl.style.color = '#4ade80';
      pingEl.textContent = rttMs ? `${rttMs} ms` : 'ONLINE';
      pingEl.style.color = rttMs && rttMs > 160 ? '#facc15' : '#4ade80';
      if (currentScreen === 'game' && !isHost) {
        network.send({ type: 'RESYNC_REQUEST' });
      }
    } else {
      netEl.textContent = `● ${label || 'Riconnessione Wi-Fi...'}`;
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

    case 'WEAPON_FX': {
      if (currentScreen === 'game') renderWeaponFX(msg);
      break;
    }

    case 'BLOOD_EVENT': {
      if (currentScreen === 'game' && engine) {
        engine.spawnBloodDecal(msg.x, 0.02, msg.z, 'floor', msg.scale || 1.0, !!msg.isOil);
        engine.spawnImpactBurst(msg.x, msg.y || 1.2, msg.z, msg.isOil ? 0x26121a : 0xb91c1c, msg.count || 14);
      }
      break;
    }

    case 'PLAYER_HIT': {
      if (currentScreen === 'game') {
        localPlayer.hp = Math.max(0, msg.hp ?? localPlayer.hp - 50);
        bloodFlash = 1.0;
        camShake = 0.28;
        playBloodHit();
        if (msg.knockX || msg.knockZ) {
          const canCrawl = localPlayer.crouching || localPlayer.downed;
          if (canMoveTo(localPlayer.x + (msg.knockX || 0), localPlayer.z, canCrawl)) localPlayer.x += msg.knockX || 0;
          if (canMoveTo(localPlayer.x, localPlayer.z + (msg.knockZ || 0), canCrawl)) localPlayer.z += msg.knockZ || 0;
        }
        const spec = ENTITIES[msg.entityId] || ENTITIES.gaudieri;
        addFeed(`🩸 ${spec.name} ti ha colpito! (${Math.ceil(localPlayer.hp)} HP rimasti)`, 'danger');
      }
      break;
    }

    case 'JUMPSCARE': {
      lastKillerId = msg.entityId || 'gaudieri';
      triggerLocalJumpscare(lastKillerId);
      break;
    }

    case 'GIVE_BATTERY': {
      localPlayer.battery = Math.min(100, localPlayer.battery + (msg.amount || 25));
      playTone(740, 0.15, 'sine', 0.2);
      addFeed(`🔋 ${msg.fromName} ti ha passato +${msg.amount}% batteria!`, 'key');
      break;
    }

    case 'GIVE_COFFEE': {
      localPlayer.stamina = 100;
      localPlayer.speedBoostTimer = msg.duration || 10;
      playTone(920, 0.18, 'triangle', 0.24);
      addFeed('☕ Caffè di Zio Benni! +28% velocità per 10s!', 'key');
      break;
    }

    case 'GIVE_AMMO': {
      localPlayer.ammo.taser = Math.min(WEAPONS.taser.maxAmmo, localPlayer.ammo.taser + (msg.taser || 3));
      localPlayer.ammo.shotgun = Math.min(WEAPONS.shotgun.maxAmmo, localPlayer.ammo.shotgun + (msg.shotgun || 2));
      localPlayer.ammo.trap = Math.min(WEAPONS.trap.maxAmmo, localPlayer.ammo.trap + (msg.trap || 1));
      updateWeaponHotbarUI();
      playAmmoPickup();
      addFeed('📦 Munizioni raccolte! (+3 Taser, +2 Pompa, +1 Trappola)', 'key');
      break;
    }

    case 'GIVE_MEDKIT': {
      localPlayer.hp = Math.min(100, localPlayer.hp + (msg.amount || 60));
      playMedkitUse();
      addFeed(`🩹 Medikit usato! Salute: ${Math.round(localPlayer.hp)} HP`, 'key');
      break;
    }

    case 'MATCH_END': {
      if (msg.killerId) lastKillerId = msg.killerId;
      setTimeout(
        () => showEndScreen(msg.status, msg.message),
        localPlayer.jumpscareTimer > 0 ? 2250 : 120
      );
      break;
    }

    // Host receives client actions
    case 'RESYNC_REQUEST': {
      if (isHost && currentScreen === 'game') worldDirty = true;
      break;
    }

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

    case 'WEAPON_FIRE': {
      if (isHost && currentScreen === 'game') {
        handleWeaponFire(msg.code, msg.weaponId, msg.x, msg.y, msg.z, msg.yaw, msg.pitch);
      }
      break;
    }

    case 'PLACE_TRAP': {
      if (isHost && currentScreen === 'game') handlePlaceTrap(msg.code, msg.x, msg.z);
      break;
    }

    case 'TAUNT_SHOUT': {
      if (isHost && currentScreen === 'game') handleTauntShout(msg.code, msg.x, msg.z, msg.line);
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
        showToast("Solo l'Host può modificare il roster.", '#f59e0b');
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
// 4. ZERO-STUTTER MATCH LOADING & PRE-WARMING
// =========================================================
let assetsPromise = null;

function setLoadingProgress(pct, stageText) {
  const fill = document.getElementById('load-bar-fill');
  const lbl = document.getElementById('load-pct');
  const stg = document.getElementById('load-stage');
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  if (fill) fill.style.width = `${clamped}%`;
  if (lbl) lbl.textContent = `${clamped}%`;
  if (stg && stageText) stg.textContent = stageText;
}

function ensureAssetsLoaded() {
  if (!assetsPromise) {
    assetsPromise = createAllTextures((pct) => {
      if (isMatchLoading) setLoadingProgress(pct * 35, 'CARICAMENTO TEXTURE & VOLTI');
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
  if (isMatchLoading) return;
  isMatchLoading = true;

  const loadEl = document.getElementById('match-loading-screen');
  const vid = document.getElementById('match-loading-video');
  const skipBtn = document.getElementById('skip-load-btn');
  const tipEl = document.getElementById('load-tip');

  document.getElementById('lobby-ui').style.display = 'none';
  document.getElementById('bottom-center-lobby').style.display = 'none';
  document.getElementById('end-screen').style.display = 'none';

  loadEl.style.opacity = '1';
  loadEl.style.display = 'flex';
  skipBtn.style.display = 'none';
  tipEl.textContent = SURVIVAL_TIPS[Math.floor(Math.random() * SURVIVAL_TIPS.length)];
  setLoadingProgress(10, 'CONNESSIONE AL SISTEMA CALVANICO');

  try {
    vid.currentTime = 0;
    vid.muted = getMuted();
    await vid.play().catch(() => {
      vid.muted = true;
      return vid.play().catch(() => {});
    });
  } catch {}

  await ensureAssetsLoaded();
  setLoadingProgress(45, 'COSTRUZIONE ISTITUTO & ANIMATRONIC 3D');
  await new Promise((r) => requestAnimationFrame(r));

  // Build world & set camera BEFORE revealing canvas so zero hitches occur on entry!
  prepareGameWorld(initState);
  setLoadingProgress(75, 'PRE-COMPILAZIONE SHADER & LUCI GPU');

  await engine.prewarmWorld();
  setLoadingProgress(100, 'TURNO PRONTO!');
  skipBtn.style.display = 'inline-block';

  await new Promise((resolve) => {
    skipLoadResolver = resolve;
    setTimeout(resolve, 950);
  });
  skipLoadResolver = null;

  // Reveal pre-warmed game smoothly
  activateLoadedGame();
  loadEl.style.opacity = '0';
  await new Promise((r) => setTimeout(r, 260));
  vid.pause();
  loadEl.style.display = 'none';
  loadEl.style.opacity = '1';
  isMatchLoading = false;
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
// 5. LOGICA PARTITA, COMBATTIMENTO, SANGUE & MECCANICHE CO-OP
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
      hp: 100,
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
      killerId: null,
    };
  });

  const fusesObj = {};
  fuseTiles.forEach((ft, idx) => {
    const c = tileCenter(ft.col, ft.row);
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
    ammos: AMMO_SPOTS.map((a) => ({ ...a, available: true, respawnTimer: 0 })),
    medkits: MEDKIT_SPOTS.map((m) => ({ ...m, available: true, respawnTimer: 0 })),
    traps: {},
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
let lastHpPct = -1;
let lastCrouchLabel = '';
let lastStunLabel = '';
let lastDecoyLabel = '';
let lastTauntLabel = '';

function prepareGameWorld(initState) {
  gameStatus = 'playing';
  gameKeys = initState.keys;
  gameDoors = initState.doors;
  gameFuses = initState.fuses || {};
  gameBatteries = initState.batteries || [];
  gameCoffees = initState.coffees || [];
  gameAmmos = initState.ammos || [];
  gameMedkits = initState.medkits || [];
  gameTraps = initState.traps || {};
  gameEntities = initState.entities || [];
  gamePlayers = initState.players;
  activePings = [];
  activeDecoys = [];
  radarPingMap.clear();
  matchStartTime = performance.now();
  matchStats = { hits: 0, kos: 0, revives: 0 };
  lastKillerId = 'gaudieri';
  bloodFlash = 0;
  camShake = 0;
  spectatorIndex = 0;

  lastTeamHtml = '';
  lastPromptText = '';
  lastNoiseBucket = -1;
  lastHpPct = -1;

  engine.lobbyGroup.visible = false;
  engine.gameGroup.visible = true;
  engine.scene.fog = new THREE.FogExp2(0x05050a, 0.045);
  engine.stopJumpscare();
  engine.buildGameWorld(initState, profile.code);
  minimap.reset();

  fastTickSeq = 0;
  lastFastTickSeq = 0;
  worldDirty = true;
  lastWorldSyncAt = performance.now();

  const me = gamePlayers[profile.code];
  localPlayer = createDefaultLocalPlayer(me ? me.x : 6, me ? me.z : 6);
  engine.camera.position.set(localPlayer.x, localPlayer.y, localPlayer.z);
  engine.camera.rotation.set(0, 0, 0);
  engine.setActiveWeapon('flashlight');

  syncRemotePlayerMeshes();
  syncGameVisuals();
  updateWeaponHotbarUI();
}

function activateLoadedGame() {
  currentScreen = 'game';
  document.getElementById('lobby-ui').style.display = 'none';
  document.getElementById('bottom-center-lobby').style.display = 'none';
  document.getElementById('end-screen').style.display = 'none';
  document.getElementById('jumpscare-hud').style.display = 'none';
  document.getElementById('locker-overlay').style.display = 'none';
  document.getElementById('tablet-overlay').style.display = 'none';
  document.getElementById('downed-banner').style.display = 'none';
  document.getElementById('spectator-hud').style.display = 'none';
  document.getElementById('danger-vignette').style.opacity = '0';
  document.getElementById('blood-overlay').style.opacity = '0';
  document.getElementById('hud').style.display = 'block';
  document.getElementById('feed').innerHTML = '';

  safeLockPointer(engine.renderer.domElement);
  addFeed('Trova le 3 Chiavi, ripara i 2 Quadri (F) e usa [1-4] per difenderti!', 'door');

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
  Object.values(engine.weaponVMs).forEach((vm) => {
    vm.group.visible = false;
  });
  document.getElementById('threat-arc').style.opacity = '0';
  engine.gameGroup.visible = false;
  engine.lobbyGroup.visible = true;
  engine.scene.fog = new THREE.FogExp2(0x05050a, 0.042);

  document.getElementById('hud').style.display = 'none';
  document.getElementById('end-screen').style.display = 'none';
  document.getElementById('jumpscare-hud').style.display = 'none';
  document.getElementById('locker-overlay').style.display = 'none';
  document.getElementById('tablet-overlay').style.display = 'none';
  document.getElementById('downed-banner').style.display = 'none';
  document.getElementById('spectator-hud').style.display = 'none';
  document.getElementById('danger-vignette').style.opacity = '0';
  document.getElementById('blood-overlay').style.opacity = '0';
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

function broadcastBlood(x, y, z, scale = 1.0, isOil = false, count = 14) {
  if (engine) {
    engine.spawnBloodDecal(x, 0.02, z, 'floor', scale, isOil);
    engine.spawnImpactBurst(x, y, z, isOil ? 0x26121a : 0xb91c1c, count);
  }
  if (isHost) {
    network.send({ type: 'BLOOD_EVENT', x, y, z, scale, isOil, count });
  }
}

function triggerHitmarker(isKO = false) {
  const hm = document.getElementById('hitmarker');
  if (!hm) return;
  hm.classList.remove('ko');
  if (isKO) hm.classList.add('ko');
  hm.classList.add('show');
  hitmarkerTimer = isKO ? 0.42 : 0.2;
}

function selectWeapon(weaponId) {
  if (!WEAPONS[weaponId] || localPlayer.downed || !localPlayer.alive) return;
  localPlayer.weaponId = weaponId;
  if (engine) engine.setActiveWeapon(weaponId);
  updateWeaponHotbarUI();
  playTone(520, 0.04, 'triangle', 0.1);
}

function updateWeaponHotbarUI() {
  document.querySelectorAll('#weapon-hotbar .wp-slot').forEach((slot) => {
    slot.classList.toggle('active', slot.dataset.weapon === localPlayer.weaponId);
  });
  const tEl = document.getElementById('ammo-taser');
  const sEl = document.getElementById('ammo-shotgun');
  const trEl = document.getElementById('ammo-trap');
  if (tEl) tEl.textContent = `${localPlayer.ammo.taser}/${WEAPONS.taser.maxAmmo}`;
  if (sEl) sEl.textContent = `${localPlayer.ammo.shotgun}/${WEAPONS.shotgun.maxAmmo}`;
  if (trEl) trEl.textContent = `${localPlayer.ammo.trap}/${WEAPONS.trap.maxAmmo}`;
}

function fireLocalWeapon() {
  if (
    currentScreen !== 'game' ||
    gameStatus !== 'playing' ||
    !localPlayer.alive ||
    localPlayer.downed ||
    localPlayer.hidingLockerId !== -1 ||
    localPlayer.tabletOpen ||
    localPlayer.jumpscareTimer > 0
  ) {
    return;
  }
  if (localPlayer.weaponCd > 0) return;

  const wId = localPlayer.weaponId;
  const spec = WEAPONS[wId];
  if (!spec) return;

  if (wId === 'trap') {
    if (localPlayer.ammo.trap <= 0) {
      showToast('Nessuna Trappola! Raccogli Casse Munizioni.', '#ef4444');
      return;
    }
    const tx = localPlayer.x - Math.sin(localPlayer.yaw) * 1.45;
    const tz = localPlayer.z - Math.cos(localPlayer.yaw) * 1.45;
    if (!canMoveTo(tx, tz, false, 0.3)) {
      showToast('Spazio bloccato davanti a te!', '#f59e0b');
      return;
    }
    localPlayer.ammo.trap--;
    localPlayer.weaponCd = spec.cooldown;
    updateWeaponHotbarUI();
    engine.triggerWeaponRecoil('trap');
    playTone(340, 0.12, 'square', 0.22);
    if (isHost) handlePlaceTrap(profile.code, tx, tz);
    else network.send({ type: 'PLACE_TRAP', x: tx, z: tz });
    return;
  }

  if (wId === 'taser') {
    if (localPlayer.ammo.taser <= 0) {
      showToast('Taser scarico! Raccogli Casse Munizioni.', '#ef4444');
      playTone(180, 0.08, 'square', 0.12);
      return;
    }
    localPlayer.ammo.taser--;
    updateWeaponHotbarUI();
    playTaserZap();
  } else if (wId === 'shotgun') {
    if (localPlayer.ammo.shotgun <= 0) {
      showToast('Pompa scarico! Raccogli Casse Munizioni.', '#ef4444');
      playTone(180, 0.08, 'square', 0.12);
      return;
    }
    localPlayer.ammo.shotgun--;
    camShake = 0.22;
    updateWeaponHotbarUI();
    playShotgunBlast();
  } else {
    playMeleeWhoosh();
  }

  localPlayer.weaponCd = spec.cooldown;
  engine.triggerWeaponRecoil(wId);

  if (isHost) {
    handleWeaponFire(
      profile.code,
      wId,
      localPlayer.x,
      localPlayer.y,
      localPlayer.z,
      localPlayer.yaw,
      localPlayer.pitch
    );
  } else {
    network.send({
      type: 'WEAPON_FIRE',
      weaponId: wId,
      x: localPlayer.x,
      y: localPlayer.y,
      z: localPlayer.z,
      yaw: localPlayer.yaw,
      pitch: localPlayer.pitch,
    });
  }
}

function renderWeaponFX(fx) {
  if (!engine) return;
  if (fx.shooterCode !== profile.code) {
    if (fx.weaponId === 'shotgun') playShotgunBlast();
    else if (fx.weaponId === 'taser') playTaserZap();
  }
  if (fx.weaponId === 'taser') {
    engine.spawnTracer(fx.x1, fx.y1, fx.z1, fx.x2, fx.y2, fx.z2, 0x38bdf8, true);
    if (fx.hit) engine.spawnImpactBurst(fx.x2, fx.y2, fx.z2, 0x38bdf8, 14);
  } else if (fx.weaponId === 'shotgun') {
    for (let p = 0; p < 4; p++) {
      engine.spawnTracer(
        fx.x1,
        fx.y1,
        fx.z1,
        fx.x2 + (Math.random() - 0.5) * 0.65,
        fx.y2 + (Math.random() - 0.5) * 0.45,
        fx.z2 + (Math.random() - 0.5) * 0.65,
        0xffd166,
        false
      );
    }
  }
  if (fx.hit && fx.shooterCode === profile.code) {
    triggerHitmarker(!!fx.ko);
    if (fx.ko) playEntityKO();
    else playBloodHit();
  }
}

function handleWeaponFire(code, weaponId, px, py, pz, yaw, pitch) {
  const p = gamePlayers[code];
  const w = WEAPONS[weaponId];
  if (!p || !w || !p.alive || p.downed || gameStatus !== 'playing') return;

  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const fy = Math.sin(pitch || 0);

  // Noise alerts nearby animatronics
  if (w.noiseRange > 14) {
    gameEntities.forEach((ent) => {
      if (ent.koTimer <= 0 && !ent.lureTarget && Math.hypot(ent.x - px, ent.z - pz) < w.noiseRange) {
        ent.investigatePos = { x: px, z: pz };
        ent.searchTimer = 4.0;
      }
    });
  }

  // Find best hit entity inside weapon cone & range with clear LOS
  const minDot = weaponId === 'shotgun' ? 0.84 : weaponId === 'flashlight' ? 0.72 : 0.91;
  let hitEnt = null;
  let bestDist = w.range;

  for (const ent of gameEntities) {
    if (ent.koTimer > 0) continue;
    const dx = ent.x - px;
    const dz = ent.z - pz;
    const dist = Math.hypot(dx, dz);
    if (dist > bestDist || dist < 0.15) continue;
    const dot = (dx / dist) * fx + (dz / dist) * fz;
    if (dot < minDot) continue;
    if (!hasLineOfSight(px, pz, ent.x, ent.z, gameDoors)) continue;
    bestDist = dist;
    hitEnt = ent;
  }

  let endX = px + fx * Math.min(w.range, 12);
  let endY = Math.max(0.4, py + fy * 6);
  let endZ = pz + fz * Math.min(w.range, 12);
  let didHit = false;
  let didKO = false;

  if (hitEnt) {
    didHit = true;
    endX = hitEnt.x;
    endY = 1.35;
    endZ = hitEnt.z;
    const dist = Math.max(0.5, Math.hypot(hitEnt.x - px, hitEnt.z - pz));
    const falloff = weaponId === 'shotgun' ? Math.max(0.55, 1.15 - dist / (w.range * 1.15)) : 1.0;
    const dmg = Math.round(w.damage * falloff);
    const kbX = ((hitEnt.x - px) / dist) * w.knockback;
    const kbZ = ((hitEnt.z - pz) / dist) * w.knockback;

    const res = damageEntity(hitEnt, dmg, w.stunSec, kbX, kbZ, gameDoors);
    didKO = res.ko;
    matchStats.hits++;
    if (res.ko) matchStats.kos++;

    // Blood + animatronic oil splatter!
    broadcastBlood(hitEnt.x, 1.35, hitEnt.z, weaponId === 'shotgun' ? 1.35 : 0.85, true, weaponId === 'shotgun' ? 20 : 12);
    broadcastBlood(hitEnt.x + (Math.random() - 0.5) * 0.5, 1.2, hitEnt.z + (Math.random() - 0.5) * 0.5, 0.9, false, 10);

    const spec = ENTITIES[hitEnt.id] || ENTITIES.gaudieri;
    if (res.ko) {
      broadcastEvent({
        type: 'GAME_EVENT',
        kind: 'key',
        text: `💥 ${p.name} ha mandato KO ${spec.name} per ${spec.koDuration}s!`,
      });
    } else if (weaponId === 'taser') {
      broadcastEvent({
        type: 'GAME_EVENT',
        kind: 'door',
        text: `⚡ ${p.name} ha folgorato ${spec.name} (${res.hp}/${hitEnt.maxHp} HP)!`,
      });
    }
  }

  const fxPayload = {
    type: 'WEAPON_FX',
    shooterCode: code,
    weaponId,
    x1: px + fx * 0.5,
    y1: py - 0.14,
    z1: pz + fz * 0.5,
    x2: endX,
    y2: endY,
    z2: endZ,
    hit: didHit,
    ko: didKO,
  };
  renderWeaponFX(fxPayload);
  network.send(fxPayload);
}

function handlePlaceTrap(code, tx, tz) {
  const p = gamePlayers[code];
  if (!p || !p.alive || p.downed || gameStatus !== 'playing') return;
  const id = `tr_${Date.now().toString(36)}_${Math.floor(Math.random() * 999)}`;
  gameTraps[id] = { id, x: tx, z: tz, owner: p.name, triggered: false, expireTimer: 90 };
  worldDirty = true;
  if (engine) engine.syncShockTraps(gameTraps);
  broadcastEvent({ type: 'GAME_EVENT', kind: 'door', text: `⚙️ ${p.name} ha piazzato una Trappola Shock!` });
}

function handleTauntShout(code, px, pz, line) {
  const p = gamePlayers[code];
  if (!p || !p.alive || p.downed || gameStatus !== 'playing') return;
  const { luredIds } = applySoundLure(gameEntities, px, pz, 40, 6.5, gameDoors);
  const countTxt = luredIds.length > 0 ? ` (${luredIds.length} attirati!)` : '';
  broadcastEvent({
    type: 'GAME_EVENT',
    kind: 'locked',
    text: `📢 ${p.name}: "${line}"${countTxt}`,
    isTaunt: true,
  });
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
    tgt.hp = 75;
    tgt.bleedout = 35;
    tgt.invulnTimer = 4.0;
    matchStats.revives++;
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
    if (ent.koTimer > 0) continue;
    const dx = ent.x - px;
    const dz = ent.z - pz;
    const dist = Math.hypot(dx, dz);
    const dot = dist > 0.01 ? (dx / dist) * fx + (dz / dist) * fz : 1;
    if (dist < 13.5 && dot > 0.28) {
      const spec = ENTITIES[ent.id] || ENTITIES.gaudieri;
      ent.stunTimer = 3.6 * spec.stunMult;
      ent.mode = 'STUNNED';
      stunnedAny = true;
    }
  }
  if (stunnedAny) {
    broadcastEvent({ type: 'GAME_EVENT', kind: 'door', text: `⚡ ${p.name} ha accecato la minaccia!` });
  }
}

// FIXED SOUND LURE: snapped to walkable tile, overrides chases & announces who was lured!
function handleDecoyNoise(code, px, pz) {
  const p = gamePlayers[code];
  if (!p || !p.alive || gameStatus !== 'playing') return;
  const { snapped, luredIds } = applySoundLure(gameEntities, px, pz, 54, 9.0, gameDoors);
  const luredNames = luredIds.map((id) => (ENTITIES[id] ? ENTITIES[id].name.replace('Prof. ', '') : id)).join(', ');
  const msgText =
    luredIds.length > 0
      ? `🔊 ${p.name} ha lanciato un'esca! Attirati: ${luredNames}`
      : `🔊 ${p.name} ha lanciato un'esca sonora (nessuno a portata)`;
  broadcastEvent({
    type: 'GAME_EVENT',
    kind: 'locked',
    text: msgText,
    x: snapped.x,
    z: snapped.z,
    isDecoy: true,
  });
}

function handleCCTVLure(code, camId) {
  const cam = CCTV_CAMERAS.find((c) => c.id === camId);
  const p = gamePlayers[code];
  if (!cam || !p) return;
  const { snapped, luredIds } = applySoundLure(gameEntities, cam.x, cam.z, 60, 9.5, gameDoors);
  const luredNames = luredIds.map((id) => (ENTITIES[id] ? ENTITIES[id].name.replace('Prof. ', '') : id)).join(', ');
  const msgText =
    luredIds.length > 0
      ? `📡 Allarme ${cam.name}! Attirati: ${luredNames}`
      : `📡 ${p.name} ha attivato la sirena su ${cam.name}!`;
  broadcastEvent({
    type: 'GAME_EVENT',
    kind: 'locked',
    text: msgText,
    x: snapped.x,
    z: snapped.z,
    isDecoy: true,
  });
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
    const spec = ENTITIES[lastKillerId] || ENTITIES.gaudieri;
    const msg = `Nessuno è sopravvissuto al turno notturno! Ultima cattura: ${spec.name}.`;
    network.send({ type: 'MATCH_END', status: 'gameover', message: msg, killerId: lastKillerId });
    setTimeout(() => showEndScreen('gameover', msg), localPlayer.jumpscareTimer > 0 ? 2250 : 120);
  }
}

function catchPlayerByEntity(p, ent) {
  const spec = ENTITIES[ent.id] || ENTITIES.gaudieri;
  const dmg = spec.attackDamage || 50;
  p.hp = Math.max(0, (p.hp ?? 100) - dmg);
  p.hiding = false;
  lastKillerId = ent.id;

  // Arterial blood pool + droplets on every hit!
  broadcastBlood(p.x, 1.25, p.z, 1.15, false, 18);

  // If player still has HP left (non-fatal slash) -> wounded knockback + brief escape window
  if (p.hp > 0) {
    p.invulnTimer = 2.2;
    ent.stunTimer = Math.max(ent.stunTimer || 0, 1.05);
    const dx = p.x - ent.x;
    const dz = p.z - ent.z;
    const d = Math.hypot(dx, dz) || 1;
    const knockX = (dx / d) * 1.15;
    const knockZ = (dz / d) * 1.15;

    if (p.code === profile.code) {
      localPlayer.hp = p.hp;
      localPlayer.hidingLockerId = -1;
      document.getElementById('locker-overlay').style.display = 'none';
      document.getElementById('breath-row').style.display = 'none';
      bloodFlash = 1.0;
      camShake = 0.28;
      playBloodHit();
      const canCrawl = localPlayer.crouching || localPlayer.downed;
      if (canMoveTo(localPlayer.x + knockX, localPlayer.z, canCrawl)) localPlayer.x += knockX;
      if (canMoveTo(localPlayer.x, localPlayer.z + knockZ, canCrawl)) localPlayer.z += knockZ;
      addFeed(`🩸 ${spec.name} ti ha ferito! (${Math.ceil(p.hp)} HP rimasti — cerca un Medikit!)`, 'danger');
    } else {
      network.send({
        type: 'PLAYER_HIT',
        targetCode: p.code,
        hp: p.hp,
        entityId: ent.id,
        knockX,
        knockZ,
      });
    }
    return;
  }

  // Fatal hit (0 HP): Downed if teammate standing, otherwise Captured with full Jumpscare!
  const standing = Object.values(gamePlayers).filter((o) => o.alive && !o.downed);
  const otherStanding = standing.some((o) => o.code !== p.code);

  if (otherStanding) {
    p.downed = true;
    p.hp = 0;
    p.bleedout = 35;
    p.hiding = false;
    ent.stunTimer = 2.4;
    if (p.code === profile.code) {
      syncLocalStateFromAuthoritative(p);
    }
    broadcastEvent({
      type: 'GAME_EVENT',
      kind: 'danger',
      text: `🆘 ${spec.name} ha steso ${p.name}! Rianimalo con [E]!`,
    });
  } else {
    p.alive = false;
    p.downed = false;
    p.hp = 0;
    p.killerId = ent.id;
    if (p.code === profile.code) {
      triggerLocalJumpscare(ent.id);
    } else {
      network.send({ type: 'JUMPSCARE', targetCode: p.code, entityId: ent.id });
    }
    broadcastEvent({
      type: 'GAME_EVENT',
      kind: 'danger',
      text: `💀 ${p.name} è stato catturato da ${spec.name}!`,
    });
    checkGameOver();
  }
}

// CRITICAL FIX: Keep localPlayer synced with authoritative gamePlayers on BOTH Host and Clients!
function syncLocalStateFromAuthoritative(me) {
  if (!me) return;
  if (me.downed && !localPlayer.downed) {
    localPlayer.hidingLockerId = -1;
    localPlayer.tabletOpen = false;
    document.getElementById('locker-overlay').style.display = 'none';
    document.getElementById('tablet-overlay').style.display = 'none';
    document.getElementById('breath-row').style.display = 'none';
    bloodFlash = 1.0;
    camShake = 0.3;
    playBloodHit();
  }
  if (!me.alive && localPlayer.alive && localPlayer.jumpscareTimer <= 0) {
    triggerLocalJumpscare(me.killerId || lastKillerId || 'gaudieri');
  }
  localPlayer.hp = me.hp ?? localPlayer.hp;
  localPlayer.alive = me.alive;
  localPlayer.downed = me.downed;
  localPlayer.bleedout = me.bleedout;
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

  // Zio Benni's Coffee (now works for BOTH Host AND Clients!)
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
          } else {
            network.send({ type: 'GIVE_COFFEE', targetCode: p.code, duration: 10 });
          }
          break;
        }
      }
    }
  });

  // Ammo Crates (Host + Clients)
  gameAmmos.forEach((a) => {
    if (!a.available) {
      a.respawnTimer -= dt;
      if (a.respawnTimer <= 0) {
        a.available = true;
        worldDirty = true;
      }
    } else {
      for (const p of Object.values(gamePlayers)) {
        if (p.alive && !p.downed && Math.hypot(p.x - a.x, p.z - a.z) < 1.4) {
          a.available = false;
          a.respawnTimer = 42;
          worldDirty = true;
          if (p.code === profile.code) {
            localPlayer.ammo.taser = Math.min(WEAPONS.taser.maxAmmo, localPlayer.ammo.taser + 3);
            localPlayer.ammo.shotgun = Math.min(WEAPONS.shotgun.maxAmmo, localPlayer.ammo.shotgun + 2);
            localPlayer.ammo.trap = Math.min(WEAPONS.trap.maxAmmo, localPlayer.ammo.trap + 1);
            updateWeaponHotbarUI();
            playAmmoPickup();
            addFeed('📦 Munizioni raccolte! (+3 Taser, +2 Pompa, +1 Trappola)', 'key');
          } else {
            network.send({ type: 'GIVE_AMMO', targetCode: p.code, taser: 3, shotgun: 2, trap: 1 });
          }
          break;
        }
      }
    }
  });

  // Medikits (Host + Clients)
  gameMedkits.forEach((m) => {
    if (!m.available) {
      m.respawnTimer -= dt;
      if (m.respawnTimer <= 0) {
        m.available = true;
        worldDirty = true;
      }
    } else {
      for (const p of Object.values(gamePlayers)) {
        if (p.alive && !p.downed && (p.hp ?? 100) < 98 && Math.hypot(p.x - m.x, p.z - m.z) < 1.4) {
          m.available = false;
          m.respawnTimer = 48;
          p.hp = Math.min(100, (p.hp ?? 100) + 60);
          worldDirty = true;
          if (p.code === profile.code) {
            localPlayer.hp = p.hp;
            playMedkitUse();
            addFeed(`🩹 Medikit usato! Salute: ${Math.round(p.hp)} HP`, 'key');
          } else {
            network.send({ type: 'GIVE_MEDKIT', targetCode: p.code, amount: 60 });
          }
          break;
        }
      }
    }
  });

  // Expire triggered traps
  for (const [id, trap] of Object.entries(gameTraps)) {
    if (trap.triggered) {
      trap.expireTimer -= dt;
      if (trap.expireTimer <= 0) {
        delete gameTraps[id];
        worldDirty = true;
      }
    }
  }

  // Grace shield & Bleedout
  Object.values(gamePlayers).forEach((p) => {
    if ((p.invulnTimer || 0) > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.alive && p.downed) {
      p.bleedout = Math.max(0, p.bleedout - dt);
      if (p.bleedout <= 0) {
        p.alive = false;
        p.downed = false;
        p.killerId = lastKillerId || 'gaudieri';
        if (p.code === profile.code) triggerLocalJumpscare(p.killerId);
        else network.send({ type: 'JUMPSCARE', targetCode: p.code, entityId: p.killerId });
        broadcastEvent({ type: 'GAME_EVENT', kind: 'danger', text: `${p.name} è morto dissanguato!` });
        checkGameOver();
      }
    }
  });

  stepEntitiesAI({
    entities: gameEntities,
    players: gamePlayers,
    doors: gameDoors,
    traps: gameTraps,
    speedMult: diff.speedMult,
    dt,
    onLungeStart(p) {
      if (p.code === profile.code) playTone(220, 0.14, 'sawtooth', 0.24);
    },
    onCatchPlayer: catchPlayerByEntity,
    onLockerCheck(p, ent) {
      p.hiding = false;
      catchPlayerByEntity(p, ent);
    },
    onTrapTrigger(trap, ent) {
      worldDirty = true;
      playTrapSnap();
      broadcastBlood(ent.x, 1.0, ent.z, 1.0, true, 16);
      const spec = ENTITIES[ent.id] || ENTITIES.gaudieri;
      broadcastEvent({
        type: 'GAME_EVENT',
        kind: 'key',
        text: `⚡ ${spec.name} è caduto nella Trappola Shock di ${trap.owner} (bloccato 6s)!`,
      });
    },
  });

  // Sync host localPlayer from authoritative state!
  syncLocalStateFromAuthoritative(gamePlayers[profile.code]);

  // Compact 20Hz FAST_TICK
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
      hp: Math.round(p.hp ?? 100),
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
      hp: Math.round(ent.hp ?? 100),
      hf: q2(ent.hitFlash || 0),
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
      ammos: gameAmmos,
      medkits: gameMedkits,
      traps: gameTraps,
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
      if (typeof sp.hp === 'number') p.hp = sp.hp;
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
      if (typeof se.hp === 'number') ent.hp = se.hp;
      ent.hitFlash = se.hf || 0;
      ent.stunTimer = se.s;
      ent.eyesOpen = Boolean(se.o);
      ent.gazeSlowed = Boolean(se.g);
      ent._lastNetTime = now;
    }
  }

  syncLocalStateFromAuthoritative(gamePlayers[profile.code]);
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
  if (st.ammos) gameAmmos = st.ammos;
  if (st.medkits) gameMedkits = st.medkits;
  if (st.traps) gameTraps = st.traps;

  syncLocalStateFromAuthoritative(gamePlayers[profile.code]);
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
          : `<span style="color:#4ade80">${Math.round(p.hp ?? 100)} HP</span>`;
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
  gameAmmos.forEach((a) => {
    if (engine.ammoMeshes[a.id]) engine.ammoMeshes[a.id].visible = a.available;
  });
  gameMedkits.forEach((m) => {
    if (engine.medkitMeshes[m.id]) engine.medkitMeshes[m.id].visible = m.available;
  });
  if (engine) engine.syncShockTraps(gameTraps);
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
  if (ev.kind === 'locked' && !ev.isDecoy && !ev.isTaunt) playTone(130, 0.2, 'sawtooth', 0.15);
  if (ev.isTaunt) playTauntHorn();
  if (ev.isDecoy && engine) {
    engine.spawnDecoyEffect(ev.x, ev.z);
    activeDecoys.push({ x: ev.x, z: ev.z, createdAt: performance.now() });
    playDecoyAlarm();
  }
  if (ev.isPing && engine) {
    engine.spawnPingBeacon(ev.x, ev.z, ev.labelText);
    activePings.push({ x: ev.x, z: ev.z, createdAt: performance.now() });
  }
}

function triggerLocalJumpscare(entityId = 'gaudieri') {
  if (localPlayer.jumpscareTimer > 0) return;
  const spec = ENTITIES[entityId] || ENTITIES.gaudieri;
  lastKillerId = spec.id;
  localPlayer.alive = false;
  localPlayer.downed = false;
  localPlayer.hp = 0;
  localPlayer.hidingLockerId = -1;
  localPlayer.tabletOpen = false;
  localPlayer.jumpscareTimer = 2.25;
  bloodFlash = 1.0;

  document.getElementById('locker-overlay').style.display = 'none';
  document.getElementById('tablet-overlay').style.display = 'none';
  document.getElementById('downed-banner').style.display = 'none';
  document.getElementById('spectator-hud').style.display = 'none';
  document.getElementById('danger-vignette').style.opacity = '0';

  const portrait = document.getElementById('jumpscare-portrait');
  if (portrait) portrait.src = spec.cardImg;
  document.getElementById('jumpscare-name').textContent = `${spec.name.toUpperCase()} TI HA PRESO!`;
  document.getElementById('jumpscare-quote').textContent = `"${spec.catchphrase}"`;
  document.getElementById('jumpscare-hud').style.display = 'flex';

  engine.startJumpscare(spec.id);
  playJumpscareSound(spec.id);
}

function showEndScreen(status, message) {
  gameStatus = status;
  if (document.pointerLockElement) document.exitPointerLock();
  document.getElementById('locker-overlay').style.display = 'none';
  document.getElementById('tablet-overlay').style.display = 'none';
  document.getElementById('jumpscare-hud').style.display = 'none';
  document.getElementById('spectator-hud').style.display = 'none';
  document.getElementById('downed-banner').style.display = 'none';
  engine.stopJumpscare();

  const endEl = document.getElementById('end-screen');
  endEl.style.display = 'flex';
  const title = document.getElementById('end-title');
  title.textContent = status === 'victory' ? 'SIETE FUGGITI DA CALVANICO!' : 'SEI STATO CATTURATO — GAME OVER';
  title.style.color = status === 'victory' ? '#4ade80' : '#ff3b3b';

  const killerImg = document.getElementById('end-killer-img');
  if (status !== 'victory') {
    const spec = ENTITIES[lastKillerId] || ENTITIES.gaudieri;
    killerImg.src = spec.cardImg;
    killerImg.style.display = 'block';
  } else {
    killerImg.style.display = 'none';
  }

  const elapsedSec = Math.max(1, Math.round((performance.now() - matchStartTime) / 1000));
  const mins = Math.floor(elapsedSec / 60);
  const secs = String(elapsedSec % 60).padStart(2, '0');
  const keysDone = Object.values(gameKeys).filter((k) => k.collected).length;

  document.getElementById('end-stats').innerHTML = `
    <div class="end-stat-box"><div class="end-stat-val">${mins}:${secs}</div><div class="end-stat-lbl">Tempo</div></div>
    <div class="end-stat-box"><div class="end-stat-val">${keysDone}/3</div><div class="end-stat-lbl">Chiavi</div></div>
    <div class="end-stat-box"><div class="end-stat-val">${matchStats.hits}</div><div class="end-stat-lbl">Colpi</div></div>
    <div class="end-stat-box"><div class="end-stat-val">${matchStats.kos}</div><div class="end-stat-lbl">Nemici KO</div></div>
  `;

  document.getElementById('end-msg').textContent = isHost
    ? message
    : `${message} (In attesa dell'Host...)`;
  document.getElementById('replay-btn').style.display = isHost ? 'inline-block' : 'none';
  document.getElementById('back-lobby-btn').style.display = isHost ? 'inline-block' : 'none';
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

// Compute safe throw landing spot along player aim direction (up to 8.5m, stops before walls)
function computeThrownSpot(x, z, yaw, maxDist = 8.5) {
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  let lastX = x;
  let lastZ = z;
  const steps = Math.ceil(maxDist / 0.35);
  for (let i = 1; i <= steps; i++) {
    const d = (i / steps) * maxDist;
    const nx = x + fx * d;
    const nz = z + fz * d;
    if (isSolidAt(nx, nz, false)) break;
    lastX = nx;
    lastZ = nz;
  }
  return { x: lastX, z: lastZ };
}

function safeLockPointer(el) {
  if (!el || !el.requestPointerLock) return;
  try {
    const res = el.requestPointerLock();
    if (res && typeof res.catch === 'function') res.catch(() => {});
  } catch {}
}

function toggleCCTVTablet() {
  if (localPlayer.downed || !localPlayer.alive) return;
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
    currentScreen === 'game' &&
    gameStatus === 'playing' &&
    localPlayer.alive &&
    !locked &&
    !localPlayer.tabletOpen
      ? 'block'
      : 'none';
});

document.addEventListener('mousedown', (e) => {
  if (
    currentScreen === 'game' &&
    gameStatus === 'playing' &&
    !localPlayer.tabletOpen &&
    engine &&
    e.target === engine.renderer.domElement &&
    e.button === 0
  ) {
    ensureAudio();
    const locked = document.pointerLockElement === engine.renderer.domElement;
    if (!locked) {
      safeLockPointer(engine.renderer.domElement);
    }
    if (localPlayer.alive && !localPlayer.downed) {
      fireLocalWeapon();
    }
  }
});

window.addEventListener(
  'wheel',
  (e) => {
    if (currentScreen !== 'game' || gameStatus !== 'playing' || !localPlayer.alive || localPlayer.downed || localPlayer.tabletOpen) return;
    const idx = WEAPON_ORDER.indexOf(localPlayer.weaponId);
    const nextIdx = (idx + (e.deltaY > 0 ? 1 : -1) + WEAPON_ORDER.length) % WEAPON_ORDER.length;
    selectWeapon(WEAPON_ORDER[nextIdx]);
  },
  { passive: true }
);

document.addEventListener('mousemove', (e) => {
  if (currentScreen !== 'game' || !engine || localPlayer.tabletOpen || !localPlayer.alive) return;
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

  if (currentScreen !== 'game' || gameStatus !== 'playing') return;

  // Spectator switch target
  if (!localPlayer.alive && localPlayer.jumpscareTimer <= 0) {
    if (e.code === 'Space' && !e.repeat) {
      spectatorIndex++;
      playTone(540, 0.05, 'sine', 0.12);
    }
    return;
  }

  if (!localPlayer.alive) return;

  if (e.code === 'KeyN' && !e.repeat) {
    minimap.toggleExpand();
    return;
  }

  // Weapon switching [1-4] when CCTV tablet is closed
  if (!localPlayer.tabletOpen && !localPlayer.downed && !e.repeat) {
    if (e.code === 'Digit1') selectWeapon('flashlight');
    if (e.code === 'Digit2') selectWeapon('taser');
    if (e.code === 'Digit3') selectWeapon('shotgun');
    if (e.code === 'Digit4') selectWeapon('trap');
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

  if (e.code === 'KeyH' && !e.repeat && !localPlayer.downed && localPlayer.hidingLockerId === -1) {
    if (localPlayer.tauntCd > 0) {
      showToast(`Provocazione in ricarica (${Math.ceil(localPlayer.tauntCd)}s)`, '#f59e0b');
    } else {
      localPlayer.tauntCd = 9;
      const line = TAUNT_LINES[Math.floor(Math.random() * TAUNT_LINES.length)];
      if (isHost) handleTauntShout(profile.code, localPlayer.x, localPlayer.z, line);
      else network.send({ type: 'TAUNT_SHOUT', x: localPlayer.x, z: localPlayer.z, line });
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
      localPlayer.stunCd = 15;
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

  // THROWN SOUND DECOY [G] — throws forward along aim ray so enemies run away from YOU!
  if (e.code === 'KeyG' && !e.repeat && !localPlayer.downed) {
    if (localPlayer.decoyCd > 0) {
      showToast(`Esca in ricarica (${Math.ceil(localPlayer.decoyCd)}s)`, '#f59e0b');
    } else {
      localPlayer.decoyCd = 9;
      const spot = computeThrownSpot(localPlayer.x, localPlayer.z, localPlayer.yaw, 8.5);
      if (isHost) handleDecoyNoise(profile.code, spot.x, spot.z);
      else network.send({ type: 'DECOY_NOISE', x: spot.x, z: spot.z });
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
  localPlayer.lureCd = 12;
  const cam = cctv.getActiveCamera();
  if (isHost) handleCCTVLure(profile.code, cam.id);
  else network.send({ type: 'CCTV_LURE', camId: cam.id });
}

let lastT = performance.now();
let lastSend = 0;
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

    if (localPlayer.weaponCd > 0) localPlayer.weaponCd = Math.max(0, localPlayer.weaponCd - dt);
    if (localPlayer.stunCd > 0) localPlayer.stunCd = Math.max(0, localPlayer.stunCd - dt);
    if (localPlayer.decoyCd > 0) localPlayer.decoyCd = Math.max(0, localPlayer.decoyCd - dt);
    if (localPlayer.tauntCd > 0) localPlayer.tauntCd = Math.max(0, localPlayer.tauntCd - dt);
    if (localPlayer.pingCd > 0) localPlayer.pingCd = Math.max(0, localPlayer.pingCd - dt);
    if (localPlayer.lureCd > 0) localPlayer.lureCd = Math.max(0, localPlayer.lureCd - dt);
    if (localPlayer.speedBoostTimer > 0) localPlayer.speedBoostTimer = Math.max(0, localPlayer.speedBoostTimer - dt);
    if (bloodFlash > 0) bloodFlash = Math.max(0, bloodFlash - dt * 1.8);
    if (camShake > 0) camShake = Math.max(0, camShake - dt * 1.4);
    if (hitmarkerTimer > 0) {
      hitmarkerTimer -= dt;
      if (hitmarkerTimer <= 0) document.getElementById('hitmarker').classList.remove('show', 'ko');
    }

    // Expire old minimap decoy markers
    activeDecoys = activeDecoys.filter((d) => (now - d.createdAt) / 1000 < 8.6);

    const lowHpBlood = localPlayer.alive
      ? Math.max(0, (100 - localPlayer.hp) / 100) * 0.72 + (localPlayer.downed ? 0.45 : 0)
      : 0.45;
    const bloodIntensity = Math.min(1, Math.max(bloodFlash, lowHpBlood * (0.75 + Math.sin(now * 0.006) * 0.25)));
    document.getElementById('blood-overlay').style.opacity = bloodIntensity.toFixed(2);

    if (localPlayer.jumpscareTimer > 0) {
      localPlayer.jumpscareTimer -= dt;
      jumpscareAmt = 1.0;
      const t = 2.25 - localPlayer.jumpscareTimer;
      const lungeZ = -1.28 + Math.min(1, t * 5.0) * 0.56;
      const rig = engine.jumpscareRigs[engine.activeJumpscareId];
      if (rig) {
        rig.position.set((Math.random() - 0.5) * 0.1, -1.74 + (Math.random() - 0.5) * 0.1, lungeZ);
        rig.rotation.z = (Math.random() - 0.5) * 0.18;
        const ju = rig.userData;
        ju.armL.shoulder.rotation.x = -1.35;
        ju.armR.shoulder.rotation.x = -1.35;
        if (ju.jawGroup) ju.jawGroup.rotation.x = 0.25 + Math.abs(Math.sin(now * 0.04)) * 0.45;
      }
      engine.jumpscareLight.intensity = Math.floor(now / 50) % 2 === 0 ? 22 : 6;
      engine.jumpscareLight.color.setHex(Math.floor(now / 65) % 2 === 0 ? 0xff2222 : 0xffffff);

      if (localPlayer.jumpscareTimer <= 0) {
        engine.stopJumpscare();
        document.getElementById('jumpscare-hud').style.display = 'none';
      }
    } else if (localPlayer.alive && gameStatus === 'playing') {
      document.getElementById('spectator-hud').style.display = 'none';
      const isHiding = localPlayer.hidingLockerId !== -1;
      const diff = DIFFICULTIES.find((d) => d.night === roomSettings.night) || DIFFICULTIES[0];

      const nearMate = Object.values(gamePlayers).some(
        (p) => p.code !== profile.code && p.alive && !p.downed && Math.hypot(localPlayer.x - p.x, localPlayer.z - p.z) < 8.0
      );

      // Bleeding floor blood trail when downed or critically wounded
      if ((localPlayer.downed || localPlayer.hp <= 45) && now - lastBleedDripAt > (localPlayer.downed ? 750 : 2100)) {
        lastBleedDripAt = now;
        engine.spawnBloodDecal(localPlayer.x, 0.02, localPlayer.z, 'floor', localPlayer.downed ? 0.65 : 0.42, false);
      }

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

        const boostMult = localPlayer.speedBoostTimer > 0 && !localPlayer.downed ? 1.28 : 1.0;
        // Downed crawl speed is STRICTLY slow (1.42) — never normal walk speed!
        const speed =
          (localPlayer.downed ? 1.42 : localPlayer.crouching ? 2.85 : sprinting ? 7.15 : 4.55) * boostMult;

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

      // Closest active enemy
      let minDist = Infinity;
      let closestEnt = null;
      for (const ent of gameEntities) {
        if (ent.mode === 'KO') continue;
        const d = Math.hypot(localPlayer.x - ent.x, localPlayer.z - ent.z);
        if (d < minDist) {
          minDist = d;
          closestEnt = ent;
        }
        if (ent.id === 'diva' && ent.gazeSlowed && d < 20 && isPlayerLookingAt(localPlayer, ent, 0.72)) {
          divaSanity = Math.max(divaSanity, Math.min(1, 1 - d / 20));
        }
      }

      const flashActive = localPlayer.flashlightOn && !localPlayer.downed && !isHiding;
      let flashFlicker = 1.0;
      if (flashActive && (minDist < 8.5 || localPlayer.battery < 14)) {
        flashFlicker = Math.sin(now * 0.045) * Math.sin(now * 0.09) > 0.55 ? 0.22 : 1.0;
      }
      engine.flashlight.intensity = flashActive ? 60 * flashFlicker : 0;
      engine.flashVolCone.visible = flashActive && flashFlicker > 0.5 && localPlayer.weaponId === 'flashlight';

      // Camera positioning + head-bob + weapon viewmodels + recoil/hit shake
      const baseTargetY = isHiding ? 1.55 : localPlayer.downed ? 0.52 : localPlayer.crouching ? 0.74 : 1.7;
      localPlayer.y += (baseTargetY - localPlayer.y) * (1 - Math.exp(-14 * dt));
      const bob = !isHiding && currentNoise > 2 ? Math.sin(walkBobPhase) * 0.032 : 0;
      const vmBobX = !isHiding && currentNoise > 2 ? Math.cos(walkBobPhase * 0.5) * 0.015 : 0;
      const vmBobY = !isHiding && currentNoise > 2 ? Math.abs(Math.sin(walkBobPhase)) * -0.018 : 0;
      camSwayX *= Math.exp(-10 * dt);
      camSwayY *= Math.exp(-10 * dt);

      const hasAmmo =
        localPlayer.weaponId === 'flashlight' || (localPlayer.ammo[localPlayer.weaponId] || 0) > 0;
      engine.updateWeaponViewmodels(now, dt, {
        weaponId: localPlayer.weaponId,
        flashOn: flashActive && flashFlicker > 0.5,
        battery: localPlayer.battery,
        hasAmmo,
        bobX: vmBobX,
        bobY: vmBobY,
        swayX: camSwayX,
        swayY: camSwayY,
        visible: !isHiding && !localPlayer.downed && !localPlayer.tabletOpen,
      });

      const shakeX = camShake > 0 ? (Math.random() - 0.5) * camShake * 0.28 : 0;
      const shakeY = camShake > 0 ? (Math.random() - 0.5) * camShake * 0.28 : 0;
      engine.camera.position.set(localPlayer.x + shakeX, localPlayer.y + bob + shakeY, localPlayer.z);
      engine.camera.rotation.y = localPlayer.yaw;
      engine.camera.rotation.x = localPlayer.pitch;
      engine.camera.rotation.z = localPlayer.downed ? 0.14 : camShake > 0 ? (Math.random() - 0.5) * camShake * 0.22 : 0;

      // Hold [E]: Revive or Repair Fuse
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

      if (now - lastRadarSweep > 1100) {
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
        ammos: gameAmmos,
        medkits: gameMedkits,
        traps: gameTraps,
        decoys: activeDecoys,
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
        dv.style.opacity = (dangerLevel * 0.85).toFixed(2);
        playHeartbeat(now, Math.max(dangerLevel, (100 - localPlayer.hp) / 100));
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
        if (localPlayer.hp <= 55) playHeartbeat(now, (100 - localPlayer.hp) / 120);
        if (gameEntities.some((e) => e.mode === 'CHASE')) chaseIntensity = 0.22;
      }

      // HUD bars
      const hpPct = Math.round(localPlayer.hp);
      if (hpPct !== lastHpPct) {
        lastHpPct = hpPct;
        const hf = document.getElementById('hp-fill');
        hf.style.width = `${hpPct}%`;
        hf.style.background = hpPct > 55 ? 'linear-gradient(90deg, #16a34a, #22c55e)' : hpPct > 30 ? '#f59e0b' : '#dc2626';
        const ht = document.getElementById('hp-txt');
        ht.textContent = `${hpPct} HP`;
        ht.style.color = hpPct > 55 ? '#4ade80' : hpPct > 30 ? '#facc15' : '#ff4242';
      }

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
        localPlayer.stunCd > 0 ? `${Math.ceil(localPlayer.stunCd)}s` : localPlayer.battery < 35 ? 'Poca bat.' : 'Pronto';
      if (sLbl !== lastStunLabel) {
        lastStunLabel = sLbl;
        const ss = document.getElementById('stun-status');
        ss.textContent = sLbl;
        ss.style.color = localPlayer.stunCd > 0 ? '#f59e0b' : localPlayer.battery < 35 ? '#ef4444' : '#4ade80';
      }
      const dLbl = localPlayer.decoyCd > 0 ? `${Math.ceil(localPlayer.decoyCd)}s` : 'Pronto';
      if (dLbl !== lastDecoyLabel) {
        lastDecoyLabel = dLbl;
        const ds = document.getElementById('decoy-status');
        ds.textContent = dLbl;
        ds.style.color = localPlayer.decoyCd > 0 ? '#f59e0b' : '#4ade80';
      }
      const tLbl = localPlayer.tauntCd > 0 ? `${Math.ceil(localPlayer.tauntCd)}s` : 'Urla!';
      if (tLbl !== lastTauntLabel) {
        lastTauntLabel = tLbl;
        const ts = document.getElementById('taunt-status');
        ts.textContent = tLbl;
        ts.style.color = localPlayer.tauntCd > 0 ? '#f59e0b' : '#4ade80';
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
    } else if (!localPlayer.alive && gameStatus === 'playing') {
      // FIXED SPECTATOR CAMERA: Inside corridors (y = 1.95, NEVER above ceiling y = 3.8!) following teammates or entities
      document.getElementById('spectator-hud').style.display = 'block';
      engine.flashlight.intensity = 0;
      engine.flashVolCone.visible = false;
      Object.values(engine.weaponVMs).forEach((vm) => {
        vm.group.visible = false;
      });

      const aliveMates = Object.values(gamePlayers).filter((p) => p.alive && p.code !== profile.code);
      const targets = aliveMates.length > 0 ? aliveMates : gameEntities;
      if (targets.length > 0) {
        const tgt = targets[spectatorIndex % targets.length];
        const tgtName = tgt.name || (ENTITIES[tgt.id] ? ENTITIES[tgt.id].name : 'Istituto Calvanico');
        document.getElementById('spectator-target-name').textContent = tgtName;

        // Place spectator camera cleanly behind target at indoor shoulder height (y = 1.95) with wall clamping
        const backYaw = tgt.yaw || 0;
        const backDist = 2.6;
        let camX = tgt.x;
        let camZ = tgt.z;
        for (let step = 1; step <= 8; step++) {
          const d = (step / 8) * backDist;
          const cx = tgt.x + Math.sin(backYaw) * d;
          const cz = tgt.z + Math.cos(backYaw) * d;
          if (isSolidAt(cx, cz, false)) break;
          camX = cx;
          camZ = cz;
        }
        engine.camera.position.set(camX, 1.95, camZ);
        engine.camera.lookAt(tgt.x, 1.45, tgt.z);
        engine.camera.rotation.z = 0;
      }
    }

    // Animate remote players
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

    // Animate Calvanico Animatronics (including KO collapse, Trapped convulsions, Lured sprint & Jaw snapping!)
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
      if (u.setCombatState) {
        u.setCombatState({
          chasing: ent.mode === 'CHASE',
          hitFlash: ent.hitFlash || 0,
          ko: ent.mode === 'KO',
          trapped: ent.mode === 'TRAPPED',
          lured: ent.mode === 'LURED',
        });
      }

      if (ent.mode === 'KO') {
        // Collapsed on the floor sparking while KO'd
        mesh.rotation.x += (-Math.PI / 2.08 - mesh.rotation.x) * smooth;
        mesh.position.y += (0.24 - mesh.position.y) * smooth;
        if (u.aura) u.aura.intensity = 0.2;
      } else {
        mesh.rotation.x += (0 - mesh.rotation.x) * smooth;
        mesh.position.y += (0 - mesh.position.y) * smooth;
        if (ent.mode === 'STUNNED' || ent.mode === 'TRAPPED') {
          u.headGroup.rotation.z = Math.sin(now * 0.055) * 0.38;
          u.headGroup.rotation.y *= 0.85;
          u.torso.rotation.x = -0.18;
          u.armL.shoulder.rotation.x = -1.35 + Math.sin(now * 0.07) * 0.25;
          u.armR.shoulder.rotation.x = -1.35 - Math.sin(now * 0.07) * 0.25;
          if (u.jawGroup) u.jawGroup.rotation.x = 0.35;
          if (u.aura) {
            u.aura.intensity = 3.2;
            u.aura.color.setHex(Math.floor(now / 70) % 2 === 0 ? 0xffffff : 0x38bdf8);
          }
          if (u.trapCage && ent.mode === 'TRAPPED') u.trapCage.rotation.z += 10 * dt;
        } else {
          const spec = ENTITIES[ent.id] || ENTITIES.gaudieri;
          if (u.aura) {
            u.aura.intensity = ent.mode === 'CHASE' ? 3.0 : 1.9;
            u.aura.color.setHex(ent.mode === 'LURED' ? 0xfacc15 : spec.accentColor);
          }
          const fast = ent.mode === 'CHASE' || ent.mode === 'LURED';
          const phase = now * (fast ? 0.015 : 0.0085);
          const s = Math.sin(phase);
          u.pelvis.position.y = 1.02 + Math.abs(Math.cos(phase)) * 0.06;
          u.torso.rotation.z = s * 0.05;
          u.torso.rotation.x = fast ? 0.16 : 0.04;
          u.legL.hip.rotation.x = s * 0.62;
          u.legR.hip.rotation.x = -s * 0.62;
          u.legL.knee.rotation.x = Math.max(0, -s * 0.65);
          u.legR.knee.rotation.x = Math.max(0, s * 0.65);
          u.armL.shoulder.rotation.x = ent.mode === 'CHASE' ? -0.95 + s * 0.28 : -s * 0.45;
          u.armR.shoulder.rotation.x = ent.mode === 'CHASE' ? -0.95 - s * 0.28 : s * 0.45;
          u.headGroup.rotation.z = Math.sin(now * 0.003) * 0.09;
          if (u.jawGroup) {
            u.jawGroup.rotation.x = ent.mode === 'CHASE' ? 0.14 + Math.abs(Math.sin(now * 0.018)) * 0.28 : 0.03;
          }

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
    }

    engine.updateAnimatedEffects(now, dt, {
      danger: dangerLevel,
      sanity: divaSanity,
      jumpscare: jumpscareAmt,
      blood: bloodIntensity,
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

// Inline Rename Modal (no window.prompt!)
document.getElementById('change-nick-btn').onclick = () => {
  const modal = document.getElementById('nick-modal');
  const inp = document.getElementById('rename-nick-input');
  inp.value = profile.nickname;
  modal.style.display = 'flex';
  inp.focus();
};
document.getElementById('rename-cancel-btn').onclick = () => {
  document.getElementById('nick-modal').style.display = 'none';
};
document.getElementById('rename-save-btn').onclick = () => {
  const n = document.getElementById('rename-nick-input').value.trim();
  if (n) {
    profile.nickname = n.slice(0, 14);
    saveProfile();
    network.updateProfile({ name: profile.nickname });
    updateLobbyUI();
    showToast(`Nickname aggiornato: ${profile.nickname}`, '#4ade80');
  }
  document.getElementById('nick-modal').style.display = 'none';
};

document.getElementById('copy-code-btn').onclick = () => {
  navigator.clipboard.writeText(profile.code).catch(() => {});
  showToast('Codice Amico copiato!', '#4ade80');
};

document.getElementById('copy-link-btn').onclick = () => {
  navigator.clipboard.writeText(`${location.origin}${location.pathname}?join=${profile.code}`).catch(() => {});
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

document.getElementById('replay-btn').onclick = () => {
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

document.getElementById('spectator-next-btn').onclick = () => {
  spectatorIndex++;
  playTone(540, 0.05, 'sine', 0.12);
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

document.querySelectorAll('#weapon-hotbar .wp-slot').forEach((slot) => {
  slot.onclick = (e) => {
    e.stopPropagation();
    selectWeapon(slot.dataset.weapon);
  };
});

// Start preloading textures immediately in the background during splash video
ensureAssetsLoaded();
requestAnimationFrame(animate);
