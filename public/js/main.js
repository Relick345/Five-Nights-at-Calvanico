import * as THREE from 'three';
import { applySoundLure, stepEntitiesAI } from './ai.js';
import {
  ensureAudio,
  getMuted,
  playAmmoPickup,
  playBatCrack,
  playBloodHit,
  playBowRelease,
  playCharacterCue,
  playCrowbarSwing,
  playDaggerSlash,
  playDecoyAlarm,
  playDoubleBarrelBlast,
  playDraftTick,
  playEMPPulse,
  playEnergyDrinkPop,
  playEntityKO,
  playFlashbangBoom,
  playFriendNotify,
  playFriendlyFireAlert,
  playFusePowerOn,
  playGiantStomp,
  playHeartbeat,
  playJumpscareSound,
  playKnucklesPunch,
  playMedkitUse,
  playPropGrab,
  playPropShatter,
  playPropThrow,
  playRPGExplosion,
  playRPGLaunch,
  playSMGShot,
  playSelfReviveComplete,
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
  CCTV_CAMERAS,
  CHARGE_STATION,
  DEFAULT_CUSTOM,
  DEFAULT_LOADOUT_CONFIG,
  DIFFICULTIES,
  DRAFT_DURATION_SEC,
  ENTITIES,
  GAME_DIFFICULTIES,
  LOCKERS,
  MAP_COLS,
  MAP_ROWS,
  RAW_MAP,
  SURVIVAL_TIPS,
  THROWABLE_PROP_TYPES,
  TILE_SIZE,
  WEAPONS,
  ZONES,
  getGroupKeyFromMembers,
  getTileAt,
  getTimeBasedEnding,
  isNightUnlockedForSquad,
  isVentNorthSouth,
  setActiveNightMap,
  tileCenter,
  worldToGrid,
} from './config.js';
import { CalvanicoEngine } from './engine.js';
import {
  buildStartAmmoMap,
  createInitialGameState,
  findNearestInteractable,
  getWeaponMaxAmmo,
  renderObjectivesHUD,
  renderTeamHUD,
  renderWeaponHotbar,
} from './game_state.js';
import {
  escapeHtml,
  formatClock,
  getLoadoutArray,
  populateNightSelect,
  renderDraftSquadStatus,
  renderDraftUI,
  renderLockerUI,
  renderOnlinePlayersList,
  renderPublicRoomsList,
  renderRosterCards,
  renderSkinGrid,
  sanitizeClearedNights,
  sanitizeCustom,
  sanitizeLoadoutConfig,
} from './lobby_ui.js';
import { TacticalMinimap } from './minimap.js';
import { CalvanicoNetwork, createUnthrottledTicker } from './network.js';
import {
  hostPickupOrDropProp,
  hostProcessWeaponAction,
  hostStepFlyingProps,
  hostThrowHeldProp,
} from './props_combat.js';
import { createAllTextures } from './textures.js';

const STORAGE_KEY = 'fnac_calvanico_profile_v4';
const LEGACY_KEY = 'fnac_calvanico_profile_v3';
const $ = (id) => document.getElementById(id);

function createClientToken() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tok_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

function loadProfile() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      const name = String(p.name || '').trim().slice(0, 16);
      const token = String(p.token || '').trim() || createClientToken();
      return {
        name,
        code: name ? name.toUpperCase() : '',
        token,
        skin: p.skin || 'guard',
        custom: sanitizeCustom(p.custom),
        loadoutCfg: sanitizeLoadoutConfig(p.loadoutCfg),
        clearedNights: sanitizeClearedNights(p.clearedNights),
        groupCleared: p.groupCleared && typeof p.groupCleared === 'object' ? p.groupCleared : {},
        quality: ['low', 'medium', 'high'].includes(p.quality) ? p.quality : 'high',
      };
    }
  } catch {}
  return {
    name: '',
    code: '',
    token: createClientToken(),
    skin: 'guard',
    custom: { ...DEFAULT_CUSTOM },
    loadoutCfg: { ...DEFAULT_LOADOUT_CONFIG, weapons: [...DEFAULT_LOADOUT_CONFIG.weapons] },
    clearedNights: [],
    groupCleared: {},
    quality: 'high',
  };
}

let profile = loadProfile();
function saveProfile() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {}
}

// =========================================================
// CORE STATE
// =========================================================
let screen = 'splash'; // splash | login | lobby | draft | loading | game | end
let isHost = true;
let myRoomId = '';
let lobbyRoomState = 'lobby';
let lobbyMembers = [];
let roomSettings = {
  night: 1,
  difficulty: 'normal',
  friendlyFire: true,
  activeEntities: ['gaudieri', 'ziobenni'],
  publicRoom: true,
};
let socialState = {
  friends: [],
  incomingRequests: [],
  outgoingRequests: [],
  pendingInvites: [],
};
function parseJoinParamFromUrl() {
  try {
    const fromSearch = new URLSearchParams(window.location.search).get('join');
    if (fromSearch && fromSearch.trim()) return fromSearch.trim().toUpperCase();
    const hash = String(window.location.hash || '').replace(/^#/, '');
    if (hash) {
      const m = hash.match(/(?:^|&|\?)join=([^&]+)/i);
      if (m && m[1]) return decodeURIComponent(m[1]).trim().toUpperCase();
    }
  } catch {}
  return '';
}

function parseJoinInputValue(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const m = s.match(/[?#&]join=([^&#\s]+)/i);
  if (m && m[1]) {
    try {
      return decodeURIComponent(m[1]).trim().toUpperCase();
    } catch {
      return m[1].trim().toUpperCase();
    }
  }
  return s.replace(/\s+/g, ' ').slice(0, 32).toUpperCase();
}

function buildCurrentInviteUrl() {
  const roomCode = myRoomId || profile.code;
  return `${window.location.origin}${window.location.pathname}?join=${encodeURIComponent(roomCode)}`;
}

async function copyTextReliable(text) {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return !!ok;
  } catch {
    return false;
  }
}

let onlinePlayers = [];
let publicRooms = [];
let pendingInvite = null;
let pendingFriendReq = null;
let pendingJoinRoomId = parseJoinParamFromUrl();
let activeSocialTab = 'friends';
let lockerOpen = false;
let lockerAngle = 0;
let ingameMenuOpen = false;
const seenChatIds = new Set();
let chatSeq = 0;
const _camTargetPos = new THREE.Vector3();

// 30s Draft state
let draftActive = false;
let draftSeconds = DRAFT_DURATION_SEC;
let draftReadySet = new Set();
let draftTimerInterval = null;
let draftLocalLocked = false;

// Engine & Systems
let TEX = null;
let engine = null;
let net = null;
let minimap = null;
let cctv = null;

// Game State
let hostState = null;
let hostTicker = null;
let clientMoveTimer = null;
let clientPlayers = {};
let clientEntities = [];
let gameKeys = {};
let gameDoors = {};
let gameFuses = {};
let gameBatteries = [];
let gameCoffees = [];
let gameAmmos = [];
let gameMedkits = [];
let gameProps = {};
let gameTraps = {};
let gameDecoys = [];
let matchStartedAt = 0;
let gameStatus = 'lobby';
let lastFixedFusesCount = 0;

// Local Player
const localPlayer = {
  x: 6,
  z: 6,
  yaw: 0,
  pitch: 0,
  alive: true,
  downed: false,
  bleedout: 28,
  hp: 100,
  selfRevives: 1,
  caughtBy: null,
  crouching: false,
  hiding: false,
  flashOn: true,
  battery: 100,
  stamina: 100,
  breath: 100,
  noise: 0,
  speedBoostUntil: 0,
  heldPropId: null,
  heldPropType: null,
};

let activeLoadout = getLoadoutArray(profile.loadoutCfg);
let activeSlot = 0;
let localAmmo = {};
let weaponCooldowns = {};
let pingCooldownUntil = 0;
let inLocker = false;
let lockerRef = null;
let preLockerPos = null;
let tabletOpen = false;
let pointerLocked = false;

function refreshHotbar(now = performance.now()) {
  renderWeaponHotbar($('weapon-hotbar'), activeLoadout, activeSlot, localAmmo, weaponCooldowns, now, (idx) => {
    if (idx >= 0 && idx < activeLoadout.length) {
      activeSlot = idx;
      refreshHotbar(performance.now());
    }
  });
}

function safeRequestPointerLock() {
  const el = engine?.renderer?.domElement;
  if (!el || typeof el.requestPointerLock !== 'function') return;
  try {
    const res = el.requestPointerLock();
    if (res && typeof res.catch === 'function') {
      res.catch(() => {});
    }
  } catch {}
}
let mouseDown = false;
let isHoldingE = false;
let holdProgress = 0;
let holdTargetType = null;
let jumpscareEndAt = 0;
let jumpscareEntityId = null;
let bloodFlash = 0;
let screenShake = 0;
let hitmarkerUntil = 0;
let lastStompAt = 0;
let spectatorTargetCode = null;
let skipLoadingNow = false;
const keysPressed = {};

// =========================================================
// UI HELPERS (TOAST, FEED, AUDIO)
// =========================================================
function showToast(msg, color = '#f5c518') {
  const box = $('toast-box');
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.style.borderLeftColor = color;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

function addFeed(msg, color = '#e2e8f0') {
  const feed = $('feed');
  if (!feed) return;
  const el = document.createElement('div');
  el.className = 'feed-item';
  el.style.color = color;
  el.textContent = msg;
  feed.appendChild(el);
  while (feed.children.length > 5) feed.firstChild.remove();
  setTimeout(() => el.remove(), 6000);
}

function addChatLine(sender, text, isSystem = false, msgId = null) {
  if (msgId) {
    if (seenChatIds.has(msgId)) return;
    seenChatIds.add(msgId);
    if (seenChatIds.size > 200) {
      const first = seenChatIds.values().next().value;
      if (first) seenChatIds.delete(first);
    }
  }
  const html = isSystem
    ? `<span style="color:#f5c518;">${escapeHtml(text)}</span>`
    : `<strong style="color:#38bdf8;">${escapeHtml(sender)}:</strong> ${escapeHtml(text)}`;

  for (const elId of ['chat-log', 'ig-chat-log']) {
    const log = $(elId);
    if (!log) continue;
    const div = document.createElement('div');
    div.style.marginBottom = '4px';
    div.innerHTML = html;
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
  }
}

function sendSquadChatFromInput(inputEl) {
  if (!inputEl) return;
  const txt = inputEl.value.trim().slice(0, 160);
  if (!txt) return;
  const msgId = `${profile.code}_${Date.now()}_${++chatSeq}`;
  addChatLine(profile.name, txt, false, msgId);
  net?.send({ type: 'LOBBY_CHAT', text: txt, msgId });
  inputEl.value = '';
}

function triggerHitmarker(big = false) {
  hitmarkerUntil = performance.now() + (big ? 280 : 180);
  const hm = $('hitmarker');
  if (hm) {
    hm.style.display = 'block';
    hm.style.color = big ? '#facc15' : '#ef4444';
    hm.style.transform = `translate(-50%,-50%) scale(${big ? 1.45 : 1.08})`;
  }
}

function playWeaponSound(weaponId) {
  if (weaponId === 'shotgun') playShotgunBlast();
  else if (weaponId === 'double_barrel') playDoubleBarrelBlast();
  else if (weaponId === 'auto_shotgun') playShotgunBlast();
  else if (weaponId === 'rpg') playRPGLaunch();
  else if (weaponId === 'smg') playSMGShot();
  else if (weaponId === 'bow') playBowRelease();
  else if (weaponId === 'dagger') playDaggerSlash();
  else if (weaponId === 'knuckles') playKnucklesPunch();
  else if (weaponId === 'bat') playBatCrack();
  else if (weaponId === 'crowbar') playCrowbarSwing();
  else if (weaponId === 'taser') playTaserZap();
  else if (weaponId === 'flashbang') playFlashbangBoom();
  else if (weaponId === 'emp') playEMPPulse();
  else if (weaponId === 'decoy') playDecoyAlarm();
  else if (weaponId === 'energy_drink') playEnergyDrinkPop();
  else if (weaponId === 'medkit_bag' || weaponId === 'adrenaline') playMedkitUse();
  else if (weaponId === 'ammo_pouch' || weaponId === 'battery_pack') playAmmoPickup();
  else playTone(420, 0.1, 'triangle', 0.15);
}

// =========================================================
// COLLISION & MAP HELPERS
// =========================================================
function isSolidAt(x, z, crouching = false) {
  const r = 0.34;
  const pts = [
    [x - r, z - r],
    [x + r, z - r],
    [x - r, z + r],
    [x + r, z + r],
  ];
  for (const [px, pz] of pts) {
    const ch = getTileAt(px, pz);
    if (ch === '#') return true;
    if (ch === 'V') {
      if (!crouching) return true;
      const col = Math.floor(px / TILE_SIZE);
      const row = Math.floor(pz / TILE_SIZE);
      const lx = px - (col + 0.5) * TILE_SIZE;
      const lz = pz - (row + 0.5) * TILE_SIZE;
      const isNS = isVentNorthSouth(col, row);
      if (isNS ? Math.abs(lx) > 1.18 : Math.abs(lz) > 1.18) return true;
    }
    if (ch === 'a') {
      const col = Math.floor(px / TILE_SIZE);
      const row = Math.floor(pz / TILE_SIZE);
      const lx = px - (col + 0.5) * TILE_SIZE;
      const lz = pz - (row + 0.5) * TILE_SIZE;
      const isNS = isVentNorthSouth(col, row);
      // Narrow alley side masonry pillars sit at ±0.78m..±2.0m off-axis
      if (isNS ? Math.abs(lx) > 0.72 : Math.abs(lz) > 0.72) return true;
    }
    if ((ch === 'R' || ch === 'B' || ch === 'G' || ch === 'E') && gameDoors[ch] && !gameDoors[ch].unlocked) {
      return true;
    }
  }
  return false;
}

function isInsideVentBounds(x, z) {
  const r = 0.34;
  const pts = [
    [x, z],
    [x - r, z - r],
    [x + r, z - r],
    [x - r, z + r],
    [x + r, z + r],
  ];
  for (const [px, pz] of pts) {
    if (getTileAt(px, pz) === 'V') return true;
  }
  return false;
}

function updateZoneLabel() {
  const zl = $('zone-label');
  if (!zl) return;
  const g = worldToGrid(localPlayer.x, localPlayer.z);
  const found = ZONES.find((z) => g.col >= z.c1 && g.col <= z.c2 && g.row >= z.r1 && g.row <= z.r2);
  zl.textContent = found ? found.name : 'CORRIDOIO';
}

function rebuildCCTVButtons() {
  const row = $('cctv-btn-row');
  if (!row || !cctv) return;
  row.innerHTML = '';
  CCTV_CAMERAS.forEach((cam, idx) => {
    const b = document.createElement('button');
    b.className = 'cctv-btn' + (idx === cctv.activeCamIndex ? ' active' : '');
    b.textContent = cam.name.split(' ')[0];
    b.title = cam.name;
    b.onclick = () => {
      cctv.setCamera(idx);
      rebuildCCTVButtons();
      playTone(640, 0.05, 'square', 0.09);
    };
    row.appendChild(b);
  });
}

// =========================================================
// LOBBY & LOCKER UI SYNC
// =========================================================
function refreshSkinAndLockerUI() {
  renderSkinGrid($('skin-selector'), profile.skin, (skinId) => {
    profile.skin = skinId;
    saveProfile();
    refreshSkinAndLockerUI();
    net?.send({ type: 'CHANGE_SKIN', skin: profile.skin, custom: profile.custom });
    playTone(520, 0.06, 'sine', 0.1);
  });
  renderLockerUI({
    skinsEl: $('locker-skins'),
    hatsEl: $('locker-hats'),
    glassesEl: $('locker-glasses'),
    backsEl: $('locker-backs'),
    colorsEl: $('locker-colors'),
    profile,
    onSelectSkin: (skinId) => {
      profile.skin = skinId;
      saveProfile();
      refreshSkinAndLockerUI();
      net?.send({ type: 'CHANGE_SKIN', skin: profile.skin, custom: profile.custom });
      playTone(540, 0.06, 'sine', 0.1);
    },
    onSelectCustom: (newCustom) => {
      profile.custom = sanitizeCustom(newCustom);
      saveProfile();
      refreshSkinAndLockerUI();
      net?.send({ type: 'CHANGE_SKIN', skin: profile.skin, custom: profile.custom });
      playTone(680, 0.06, 'triangle', 0.1);
    },
  });
}

function setLockerPanelOpen(open) {
  lockerOpen = !!open;
  const lp = $('locker-panel');
  if (lp) lp.style.display = lockerOpen ? 'flex' : 'none';
  if (engine) engine.setLockerPreview(lockerOpen, lockerAngle);
  if (lockerOpen) refreshSkinAndLockerUI();
}

function closeLobbyContextMenu() {
  const menu = $('lobby-context-menu');
  if (menu) {
    menu.style.display = 'none';
    menu.innerHTML = '';
  }
}

function openLobbyContextMenu(member, clientX, clientY) {
  const menu = $('lobby-context-menu');
  if (!menu || !member || member.code === profile.code) {
    closeLobbyContextMenu();
    return;
  }
  const isFriend = socialState.friends.some((f) => f.code === member.code);
  const isOutPending = socialState.outgoingRequests.some((r) => r.toCode === member.code);
  const isInPending = socialState.incomingRequests.some((r) => r.fromCode === member.code);

  menu.innerHTML = '';
  const head = document.createElement('div');
  head.className = 'ctx-header';
  head.innerHTML = `<span>${escapeHtml(member.name)}</span>${member.isHost ? '<span class="ctx-host-tag">★ HOST</span>' : ''}`;
  menu.appendChild(head);

  if (isFriend) {
    const item = document.createElement('div');
    item.className = 'ctx-info';
    item.textContent = '✓ Già nei tuoi Amici';
    menu.appendChild(item);
  } else if (isInPending) {
    const btn = document.createElement('button');
    btn.className = 'ctx-item ctx-green';
    btn.textContent = '🤝 Accetta Richiesta di Amicizia';
    btn.onclick = () => {
      net?.send({ type: 'FRIEND_ACCEPT', fromCode: member.code });
      closeLobbyContextMenu();
    };
    menu.appendChild(btn);
  } else if (isOutPending) {
    const item = document.createElement('div');
    item.className = 'ctx-info';
    item.textContent = '⏳ Richiesta amicizia già inviata';
    menu.appendChild(item);
  } else {
    const btn = document.createElement('button');
    btn.className = 'ctx-item';
    btn.textContent = '🤝 Invia Richiesta di Amicizia';
    btn.onclick = () => {
      net?.send({ type: 'FRIEND_REQUEST', toName: member.name });
      closeLobbyContextMenu();
    };
    menu.appendChild(btn);
  }

  if (isHost && lobbyRoomState === 'lobby' && !member.isHost) {
    const divLine = document.createElement('div');
    divLine.className = 'ctx-sep';
    menu.appendChild(divLine);
    const hostBtn = document.createElement('button');
    hostBtn.className = 'ctx-item ctx-gold';
    hostBtn.textContent = '👑 Cedi Ruolo di Host';
    hostBtn.onclick = () => {
      net?.send({ type: 'TRANSFER_HOST', toCode: member.code });
      closeLobbyContextMenu();
    };
    menu.appendChild(hostBtn);
  }

  menu.style.display = 'flex';
  const mw = 230;
  const mh = 150;
  const left = Math.min(window.innerWidth - mw - 10, Math.max(10, clientX));
  const top = Math.min(window.innerHeight - mh - 10, Math.max(10, clientY));
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
}

function renderSocialUI() {
  // Update tab badges
  const reqCount = (socialState.incomingRequests || []).length;
  const invCount = (socialState.pendingInvites || []).length;
  const reqBadge = $('req-badge');
  const invBadge = $('inv-badge');
  if (reqBadge) {
    reqBadge.textContent = String(reqCount);
    reqBadge.style.display = reqCount > 0 ? 'inline-flex' : 'none';
  }
  if (invBadge) {
    invBadge.textContent = String(invCount);
    invBadge.style.display = invCount > 0 ? 'inline-flex' : 'none';
  }

  // 1. Mutual Friends list (invite allowed for ANY lobby member!)
  const listEl = $('friends-list');
  if (listEl) {
    listEl.innerHTML = '';
    const friends = socialState.friends || [];
    if (friends.length === 0) {
      listEl.innerHTML =
        '<div class="social-empty">Nessun amico ancora. Cerca un nickname sopra o fai tasto destro su un compagno: apparirà qui solo dopo che avrà accettato!</div>';
    } else {
      friends.forEach((f) => {
        const dot = f.online ? (f.inGame ? 'dot-ingame' : 'dot-online') : 'dot-offline';
        const sub = f.online ? (f.inGame ? 'In Partita' : 'Online · In Lobby') : 'Offline';
        const inMyRoom = lobbyMembers.some((m) => m.code === f.code);
        const canInvite = f.online && !f.inGame && !inMyRoom && lobbyRoomState === 'lobby' && lobbyMembers.length < 8;
        const canJoin = f.online && !f.inGame && !inMyRoom;
        const row = document.createElement('div');
        row.className = 'friend-row';
        row.innerHTML = `
          <div class="friend-info">
            <span class="friend-name"><span class="${dot}"></span> ${escapeHtml(f.name)}</span>
            <span class="friend-sub">${inMyRoom ? 'Nella tua squadra' : sub}</span>
          </div>
          <div class="friend-actions">
            ${canInvite ? '<button class="btn-green act-inv">Invita</button>' : ''}
            ${canJoin ? '<button class="btn-blue act-join">Entra</button>' : ''}
            <button class="btn-dark act-del" title="Rimuovi amico">✕</button>
          </div>
        `;
        const inv = row.querySelector('.act-inv');
        if (inv) {
          inv.onclick = () => {
            net?.send({ type: 'INVITE', toName: f.name, toCode: f.code });
          };
        }
        const jn = row.querySelector('.act-join');
        if (jn) jn.onclick = () => net?.send({ type: 'JOIN_ROOM', roomId: f.roomId || f.code });
        row.querySelector('.act-del').onclick = () => {
          net?.send({ type: 'FRIEND_REMOVE', code: f.code });
          showToast(`${f.name} rimosso dagli amici.`, '#94a3b8');
        };
        listEl.appendChild(row);
      });
    }
  }

  // 2. Incoming & Outgoing Friend Requests
  const inEl = $('incoming-req-list');
  if (inEl) {
    inEl.innerHTML = '';
    const inc = socialState.incomingRequests || [];
    if (inc.length === 0) {
      inEl.innerHTML = '<div class="social-empty">Nessuna richiesta di amicizia in arrivo.</div>';
    } else {
      inc.forEach((r) => {
        const row = document.createElement('div');
        row.className = 'friend-row req-row';
        row.innerHTML = `
          <div class="friend-info">
            <span class="friend-name">${escapeHtml(r.fromName)}</span>
            <span class="friend-sub">Vuole aggiungerti agli amici</span>
          </div>
          <div class="friend-actions">
            <button class="btn-green act-acc">Accetta</button>
            <button class="btn-red act-dec">✕</button>
          </div>
        `;
        row.querySelector('.act-acc').onclick = () => {
          net?.send({ type: 'FRIEND_ACCEPT', fromCode: r.fromCode });
          if (pendingFriendReq?.fromCode === r.fromCode) {
            pendingFriendReq = null;
            $('friend-req-popup').style.display = 'none';
          }
        };
        row.querySelector('.act-dec').onclick = () => {
          net?.send({ type: 'FRIEND_DECLINE', fromCode: r.fromCode });
          if (pendingFriendReq?.fromCode === r.fromCode) {
            pendingFriendReq = null;
            $('friend-req-popup').style.display = 'none';
          }
        };
        inEl.appendChild(row);
      });
    }
  }

  const outEl = $('outgoing-req-list');
  if (outEl) {
    outEl.innerHTML = '';
    const out = socialState.outgoingRequests || [];
    if (out.length === 0) {
      outEl.innerHTML = '<div class="social-empty">Nessuna richiesta inviata in sospeso.</div>';
    } else {
      out.forEach((r) => {
        const row = document.createElement('div');
        row.className = 'friend-row';
        row.innerHTML = `
          <div class="friend-info">
            <span class="friend-name">${escapeHtml(r.toName)}</span>
            <span class="friend-sub">In attesa di risposta…</span>
          </div>
          <span class="pill-pending">Inviata</span>
        `;
        outEl.appendChild(row);
      });
    }
  }

  // 3. Pending Squad Invites tab
  const invEl = $('invites-list');
  if (invEl) {
    invEl.innerHTML = '';
    const invs = socialState.pendingInvites || [];
    if (invs.length === 0) {
      invEl.innerHTML = '<div class="social-empty">Nessun invito in squadra ricevuto. Solo i tuoi amici possono invitarti!</div>';
    } else {
      invs.forEach((inv) => {
        const row = document.createElement('div');
        row.className = 'friend-row inv-row';
        row.innerHTML = `
          <div class="friend-info">
            <span class="friend-name">${escapeHtml(inv.fromName)} ti invita!</span>
            <span class="friend-sub">Host: ${escapeHtml(inv.hostName)} · Notte ${inv.night} · <span class="mono-num">${inv.count}/${inv.max || 8}</span></span>
          </div>
          <div class="friend-actions">
            <button class="btn-green act-acc">Entra</button>
            <button class="btn-dark act-dec">✕</button>
          </div>
        `;
        row.querySelector('.act-acc').onclick = () => {
          net?.send({ type: 'JOIN_ROOM', roomId: inv.roomId });
          if (pendingInvite?.roomId === inv.roomId) {
            pendingInvite = null;
            $('invite-popup').style.display = 'none';
          }
        };
        row.querySelector('.act-dec').onclick = () => {
          net?.send({ type: 'INVITE_DECLINED', roomId: inv.roomId, toCode: inv.fromCode });
          if (pendingInvite?.roomId === inv.roomId) {
            pendingInvite = null;
            $('invite-popup').style.display = 'none';
          }
        };
        invEl.appendChild(row);
      });
    }
  }

  // Refresh Online list button states cleanly (even when empty)
  renderOnlinePlayersList({
    containerEl: $('online-list'),
    players: onlinePlayers,
    friends: socialState.friends,
    outgoingRequests: socialState.outgoingRequests,
    incomingRequests: socialState.incomingRequests,
    localCode: profile.code,
    onAddFriend: (name) => {
      net?.send({ type: 'FRIEND_REQUEST', toName: name });
    },
    onAcceptFriend: (fromCode) => {
      net?.send({ type: 'FRIEND_ACCEPT', fromCode });
      if (pendingFriendReq?.fromCode === fromCode) {
        pendingFriendReq = null;
        $('friend-req-popup').style.display = 'none';
      }
    },
  });
}

function renderLobbyState() {
  $('my-nick-display').textContent = profile.name;
  $('squad-count').textContent = String(lobbyMembers.length);

  const squadEl = $('squad-list');
  squadEl.innerHTML = '';
  const teamStillInMatch = lobbyRoomState === 'playing' && lobbyMembers.some((m) => m.inMatch);
  lobbyMembers.forEach((m) => {
    const div = document.createElement('div');
    const isPlayingNow = !!m.inMatch && lobbyRoomState === 'playing';
    const isMe = m.code === profile.code;
    div.className = 'squad-member' + (isPlayingNow ? ' in-match' : '') + (!isMe ? ' ctx-enabled' : '');
    const clr = Array.isArray(m.clearedNights) && m.clearedNights.length > 0
      ? `Notti superate: ${m.clearedNights.join(', ')}`
      : 'Nessuna notte completata';
    const badgeHtml = isPlayingNow
      ? '<span class="badge badge-inmatch">IN PARTITA</span>'
      : `<span class="badge ${m.ready || m.isHost ? 'badge-ready' : 'badge-wait'}">${m.ready || m.isHost ? 'PRONTO' : 'IN ATTESA'}</span>`;
    div.innerHTML = `
      <div>
        <strong>${escapeHtml(m.name)}</strong>${isMe ? ' <span style="color:#38bdf8; font-size:0.7rem;">(Tu)</span>' : ''} ${m.isHost ? '<span style="color:#f5c518; font-size:0.72rem;">★ HOST</span>' : ''}
        <div style="font-size:0.68rem; color:#94a3b8;">${escapeHtml(clr)}</div>
      </div>
      ${badgeHtml}
    `;
    if (!isMe) {
      div.title = 'Tasto destro per Amicizia o Cedi Host';
      div.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openLobbyContextMenu(m, e.clientX, e.clientY);
      });
    }
    squadEl.appendChild(div);
  });

  const gKey = getGroupKeyFromMembers(lobbyMembers);
  const gClr = profile.groupCleared[gKey] || [];
  const pb = $('progress-badge');
  if (pb) {
    pb.textContent =
      gClr.length > 0
        ? `Progressi gruppo: Notti superate ${gClr.join(', ')}`
        : `Progressi personali: ${profile.clearedNights.length > 0 ? 'Notti ' + profile.clearedNights.join(', ') : 'Nessuna notte completata'}`;
  }

  $('leave-lobby-btn').style.display = lobbyMembers.length > 1 || !isHost ? 'block' : 'none';
  $('start-btn').style.display = isHost && !teamStillInMatch ? 'inline-block' : 'none';
  $('ready-btn').style.display = !isHost ? 'inline-block' : 'none';
  renderSocialUI();

  const matchBanner = $('lobby-match-banner');
  const spectateBtn = $('spectate-match-btn');
  if (matchBanner) matchBanner.style.display = teamStillInMatch ? 'block' : 'none';
  if (spectateBtn) spectateBtn.style.display = teamStillInMatch ? 'inline-block' : 'none';

  const me = lobbyMembers.find((m) => m.code === profile.code);
  if (me && !isHost) {
    $('ready-btn').disabled = teamStillInMatch;
    $('ready-btn').style.opacity = teamStillInMatch ? '0.45' : '1';
    $('ready-btn').textContent = teamStillInMatch
      ? '⏳ PRONTO BLOCCATO (SQUADRA IN PARTITA)'
      : me.ready
        ? '✓ PRONTO (annulla)'
        : 'SEGNA PRONTO';
  }

  populateNightSelect({
    selectEl: $('night-select'),
    hintEl: $('night-lock-hint'),
    roomSettings,
    members: lobbyMembers,
    groupClearedMap: profile.groupCleared,
    isHost,
  });

  // Auto-clamp selected night if Host's squad hasn't unlocked it
  const chosenNight = parseInt($('night-select').value, 10) || 1;
  if (isHost && chosenNight !== roomSettings.night) {
    roomSettings.night = chosenNight;
    net?.send({ type: 'SET_SETTINGS', ...roomSettings });
  }

  $('difficulty-select').value = roomSettings.difficulty || 'normal';
  $('difficulty-select').disabled = !isHost;
  $('ff-chk').checked = !!roomSettings.friendlyFire;
  $('ff-chk').disabled = !isHost;
  $('public-room-chk').checked = !!roomSettings.publicRoom;
  $('public-room-chk').disabled = !isHost;

  renderRosterCards($('roster-grid'), roomSettings.activeEntities, isHost, (id) => {
    const set = new Set(roomSettings.activeEntities);
    if (set.has(id)) {
      if (set.size <= 1) {
        showToast('Serve almeno 1 animatronic attivo!', '#ef4444');
        return;
      }
      set.delete(id);
    } else {
      set.add(id);
    }
    roomSettings.activeEntities = Array.from(set);
    net?.send({ type: 'SET_SETTINGS', ...roomSettings });
    renderLobbyState();
  });

  if (engine && screen === 'lobby') {
    engine.rebuildLobbyAvatars(lobbyMembers, profile.code);
  }
}

// =========================================================
// 30-SECOND PRE-MATCH ARMORY DRAFT
// =========================================================
function openDraftScreen(sec, settings) {
  if (settings) roomSettings = { ...roomSettings, ...settings };
  draftActive = true;
  draftSeconds = sec ?? DRAFT_DURATION_SEC;
  draftLocalLocked = false;
  draftReadySet = new Set();
  screen = 'draft';
  setLockerPanelOpen(false);
  $('lobby-ui').style.display = 'none';
  $('bottom-center-lobby').style.display = 'none';
  $('end-screen').style.display = 'none';
  $('draft-screen').style.display = 'flex';
  $('draft-ready-btn').disabled = false;
  $('draft-ready-btn').textContent = '✓ PRONTO AL TURNO';
  updateDraftDisplay();
  playDraftTick(false);
}

function updateDraftDisplay() {
  const timerEl = $('draft-timer');
  if (timerEl) {
    timerEl.textContent = `${Math.max(0, draftSeconds)}s`;
    timerEl.style.color = draftSeconds <= 5 ? '#ef4444' : '#f5c518';
  }
  renderDraftUI({
    equippedBarEl: $('draft-equipped-bar'),
    weaponsGridEl: $('draft-weapons-grid'),
    utilityGridEl: $('draft-utility-grid'),
    itemGridEl: $('draft-item-grid'),
    weaponsCountEl: $('draft-weapons-count'),
    utilityCountEl: $('draft-utility-count'),
    itemCountEl: $('draft-item-count'),
    metaEl: $('draft-meta'),
    loadoutCfg: profile.loadoutCfg,
    roomSettings,
    locked: draftLocalLocked,
    onToggleWeapon: (id) => {
      const w = [...profile.loadoutCfg.weapons];
      const idx = w.indexOf(id);
      if (idx !== -1) {
        if (w.length <= 1) return;
        w.splice(idx, 1);
      } else {
        if (w.length >= 2) w.shift();
        w.push(id);
      }
      profile.loadoutCfg = sanitizeLoadoutConfig({ ...profile.loadoutCfg, weapons: w });
      saveProfile();
      playTone(560, 0.05, 'triangle', 0.1);
      updateDraftDisplay();
    },
    onSelectUtility: (id) => {
      profile.loadoutCfg = sanitizeLoadoutConfig({ ...profile.loadoutCfg, utility: id });
      saveProfile();
      playTone(620, 0.05, 'triangle', 0.1);
      updateDraftDisplay();
    },
    onSelectItem: (id) => {
      profile.loadoutCfg = sanitizeLoadoutConfig({ ...profile.loadoutCfg, item: id });
      saveProfile();
      playTone(700, 0.05, 'triangle', 0.1);
      updateDraftDisplay();
    },
  });
  renderDraftSquadStatus($('draft-squad-status'), lobbyMembers, draftReadySet);
}

function beginHostDraft() {
  if (!isHost) return;
  const check = isNightUnlockedForSquad(roomSettings.night, lobbyMembers, profile.groupCleared);
  if (!check.unlocked) {
    showToast(`Notte ${roomSettings.night} bloccata! ${check.reason}`, '#ef4444');
    return;
  }
  const notReady = lobbyMembers.filter((m) => !m.isHost && !m.ready);
  if (notReady.length > 0) {
    showToast(`Aspetta che siano pronti: ${notReady.map((m) => m.name).join(', ')}`, '#f59e0b');
    return;
  }
  if (draftTimerInterval) clearInterval(draftTimerInterval);
  openDraftScreen(DRAFT_DURATION_SEC, roomSettings);
  net.send({ type: 'DRAFT_START', seconds: DRAFT_DURATION_SEC, settings: roomSettings });

  draftTimerInterval = setInterval(() => {
    if (!draftActive) {
      clearInterval(draftTimerInterval);
      draftTimerInterval = null;
      return;
    }
    draftSeconds--;
    net.send({ type: 'DRAFT_TICK', seconds: draftSeconds, readyCodes: Array.from(draftReadySet) });
    if (draftSeconds <= 5 && draftSeconds > 0) playDraftTick(true);
    updateDraftDisplay();
    if (draftSeconds <= 0) {
      clearInterval(draftTimerInterval);
      draftTimerInterval = null;
      launchHostMatchAfterDraft();
    }
  }, 1000);
}

function checkAllDraftReady() {
  if (!isHost || !draftActive) return;
  const allReady = lobbyMembers.every((m) => draftReadySet.has(m.code));
  if (allReady) {
    if (draftTimerInterval) {
      clearInterval(draftTimerInterval);
      draftTimerInterval = null;
    }
    launchHostMatchAfterDraft();
  }
}

// =========================================================
// MATCH LOADING & WORLD PREP
// =========================================================
async function runSmoothLoadingAndStart(initState, spectateOnly = false) {
  draftActive = false;
  setIngameMenuOpen(false);
  $('draft-screen').style.display = 'none';
  $('lobby-ui').style.display = 'none';
  $('bottom-center-lobby').style.display = 'none';
  $('end-screen').style.display = 'none';
  $('hud').style.display = 'none';

  screen = 'loading';
  skipLoadingNow = false;
  const loadEl = $('match-loading-screen');
  const vid = $('match-loading-video');
  const fill = $('load-bar-fill');
  const pct = $('load-pct');
  const stage = $('load-stage');
  const tip = $('load-tip');
  const skipBtn = $('skip-load-btn');

  loadEl.style.display = 'flex';
  skipBtn.style.display = 'none';
  tip.textContent = SURVIVAL_TIPS[Math.floor(Math.random() * SURVIVAL_TIPS.length)];
  if (vid) {
    vid.currentTime = 0;
    vid.play().catch(() => {});
  }

  const setProg = (p, txt) => {
    fill.style.width = `${p}%`;
    pct.textContent = `${p}%`;
    stage.textContent = txt;
  };

  setProg(18, spectateOnly ? `CONNESSIONE SPETTATORE NOTTE ${initState.night}...` : `CARICAMENTO MAPPA NOTTE ${initState.night}...`);
  await new Promise((r) => requestAnimationFrame(r));

  prepareGameWorld(initState, spectateOnly);
  setProg(55, 'COSTRUZIONE ARREDI, LUCI E ANIMATRONIC 3D...');
  await new Promise((r) => requestAnimationFrame(r));

  setProg(82, 'PRE-COMPILAZIONE SHADER ANTI-SCATTI...');
  await engine.prewarmWorld();
  setProg(100, spectateOnly ? 'MODALITÀ SPETTATORE PRONTA!' : 'SISTEMA PRONTO — BUON TURNO!');
  skipBtn.style.display = 'inline-block';

  const startWait = performance.now();
  while (performance.now() - startWait < (spectateOnly ? 550 : 1150) && !skipLoadingNow) {
    await new Promise((r) => setTimeout(r, 40));
  }

  if (vid) vid.pause();
  loadEl.style.display = 'none';
  $('hud').style.display = 'block';
  screen = 'game';
  gameStatus = 'playing';

  // Pointer Lock requires a direct user gesture; show the click-to-resume banner for active players
  const pb = $('pause-banner');
  if (pb) pb.style.display = !spectateOnly && !pointerLocked ? 'block' : 'none';

  if (spectateOnly) {
    addFeed('👁️ Modalità Spettatore attiva — stai osservando la squadra in partita. Premi [P] per il menu.', '#38bdf8');
  } else {
    addFeed(
      `🔦 Notte ${initState.night} avviata (${(GAME_DIFFICULTIES[initState.difficulty] || GAME_DIFFICULTIES.normal).label}) · Fuoco Amico ${initState.friendlyFire ? 'ATTIVO' : 'OFF'}!`,
      '#f5c518'
    );
  }
}

function prepareGameWorld(initState, spectateOnly = false) {
  setActiveNightMap(initState.night || roomSettings.night || 1);
  roomSettings.night = initState.night || roomSettings.night;
  roomSettings.difficulty = initState.difficulty || roomSettings.difficulty;
  roomSettings.friendlyFire = !!initState.friendlyFire;

  gameKeys = initState.keys || {};
  gameDoors = initState.doors || {};
  gameFuses = initState.fuses || {};
  gameBatteries = initState.batteries || [];
  gameCoffees = initState.coffees || [];
  gameAmmos = initState.ammos || [];
  gameMedkits = initState.medkits || [];
  gameProps = initState.props || {};
  gameTraps = initState.traps || {};
  gameDecoys = initState.decoys || [];
  clientPlayers = initState.players || {};
  clientEntities = initState.entities || [];
  matchStartedAt = initState.startedAt || Date.now();
  lastFixedFusesCount = Object.values(gameFuses).filter((f) => f.fixed).length;

  const me = clientPlayers[profile.code];
  const spTile = tileCenter(1, 1);
  localPlayer.x = me ? me.x : spTile.x;
  localPlayer.z = me ? me.z : spTile.z;
  localPlayer.yaw = 0;
  localPlayer.pitch = 0;
  localPlayer.alive = !spectateOnly;
  localPlayer.downed = false;
  localPlayer.bleedout = 28;
  localPlayer.hp = spectateOnly ? 0 : 100;
  localPlayer.selfRevives = 1;
  localPlayer.caughtBy = null;
  localPlayer.crouching = false;
  localPlayer.hiding = false;
  localPlayer.flashOn = !spectateOnly;
  localPlayer.battery = 100;
  localPlayer.stamina = 100;
  localPlayer.breath = 100;
  localPlayer.noise = 0;
  localPlayer.speedBoostUntil = 0;
  localPlayer.heldPropId = null;
  localPlayer.heldPropType = null;

  inLocker = false;
  lockerRef = null;
  tabletOpen = false;
  ingameMenuOpen = false;
  $('tablet-overlay').style.display = 'none';
  $('locker-overlay').style.display = 'none';
  $('downed-banner').style.display = 'none';
  $('spectator-hud').style.display = spectateOnly ? 'block' : 'none';
  $('jumpscare-hud').style.display = 'none';
  $('held-prop-hud').style.display = 'none';
  $('ingame-menu-overlay').style.display = 'none';

  activeLoadout = getLoadoutArray(profile.loadoutCfg);
  activeSlot = 0;
  localAmmo = buildStartAmmoMap(activeLoadout, roomSettings.night, roomSettings.difficulty);
  weaponCooldowns = {};
  pingCooldownUntil = 0;
  bloodFlash = 0;
  screenShake = 0;
  jumpscareEndAt = 0;

  engine.lobbyGroup.visible = false;
  engine.gameGroup.visible = true;
  engine.setLockerPreview(false);
  engine.buildGameWorld(initState, profile.code);
  engine.setActiveWeapon(activeLoadout[activeSlot]);

  minimap.reset();
  cctv.setCamera(0);
  rebuildCCTVButtons();

  renderObjectivesHUD($('objectives-list'), gameKeys, gameDoors, gameFuses);
  renderTeamHUD($('team-status'), clientPlayers, profile.code);
  refreshHotbar(performance.now());
  updateZoneLabel();
}

function launchHostMatchAfterDraft() {
  if (!isHost) return;
  hostState = createInitialGameState(lobbyMembers, roomSettings);
  net.send({ type: 'START_GAME', initState: hostState, settings: roomSettings });
  startHostSimulationLoops();
  runSmoothLoadingAndStart(hostState);
}

// =========================================================
// HOST AUTHORITATIVE SIMULATION & NETWORK BROADCASTS
// =========================================================
function hostEmitEvent(msg, color = '#f5c518') {
  addFeed(msg, color);
  net.send({ type: 'GAME_EVENT', msg, color });
}

function hostSyncWorld() {
  if (!hostState) return;
  const payload = {
    type: 'WORLD_SYNC',
    keys: hostState.keys,
    doors: hostState.doors,
    fuses: hostState.fuses,
    batteries: hostState.batteries,
    coffees: hostState.coffees,
    ammos: hostState.ammos,
    medkits: hostState.medkits,
    props: hostState.props,
    traps: hostState.traps,
    decoys: hostState.decoys,
  };
  net.send(payload);
  applyWorldSyncLocal(payload);
}

function hostBroadcastBlood(x, y, z, isOil = false, scale = 1.0) {
  net.send({ type: 'BLOOD_EVENT', x, y, z, isOil, scale });
  engine?.spawnBloodDecal(x, 0.02, z, 'floor', scale, isOil);
  engine?.spawnImpactBurst(x, y, z, isOil ? 0x18181b : 0xb91c1c, 16);
}

function hostBroadcastWeaponFx(code, weaponId, x1, z1, x2, z2, hit) {
  net.send({ type: 'WEAPON_FX', code, weaponId, x1, z1, x2, z2, hit });
  renderWeaponFxLocal({ code, weaponId, x1, z1, x2, z2, hit });
}

function hostSendFriendlyFireHit(targetCode, info) {
  if (targetCode === profile.code) {
    applyFriendlyFireHitLocal(info);
  } else {
    net.send({ type: 'FRIENDLY_FIRE_HIT', targetCode, ...info });
  }
}

function hostBroadcastPropThrow(proj) {
  net.send({ type: 'PROP_THROW_FX', ...proj });
  engine?.spawnFlyingProp(proj.propType, proj.x, proj.y, proj.z, proj.vx, proj.vy, proj.vz, 1.8, proj.id);
  playPropThrow();
}

function hostBroadcastPropShatter(ev) {
  net.send({ type: 'PROP_SHATTER_FX', ...ev });
  engine?.spawnPropShatter(ev.x, ev.y, ev.z, ev.color, ev.explosive ? 26 : 16, ev.explosive, ev.id || null);
  playPropShatter(ev.sound);
  if (ev.explosive) screenShake = Math.max(screenShake, 0.55);
}

function hostBroadcastFlashbangFx(x, z) {
  net.send({ type: 'FLASHBANG_FX', x, z });
  engine?.spawnFlashbangExplosion(x, z);
  playFlashbangBoom();
}

function hostBroadcastRocketFx(x, z, radius) {
  net.send({ type: 'ROCKET_FX', x, z, radius });
  engine?.spawnExplosionEffect(x, z, 0xff5500, radius || 7.6);
  playRPGExplosion();
  if (Math.hypot(localPlayer.x - x, localPlayer.z - z) < 15) {
    screenShake = Math.max(screenShake, 0.85);
  }
}

function hostBroadcastEmpFx(x, z, radius) {
  net.send({ type: 'EMP_FX', x, z, radius });
  engine?.spawnExplosionEffect(x, z, 0x38bdf8, radius || 12);
  playEMPPulse();
}

function hostBroadcastConsumableFx(code, itemId, x, z) {
  net.send({ type: 'CONSUMABLE_FX', code, itemId, x, z });
  if (code === profile.code) {
    applyLocalConsumableImmediate(itemId);
  }
}

function startHostSimulationLoops() {
  stopHostSimulationLoops();
  let lastTick = performance.now();
  let syncCounter = 0;

  hostTicker = createUnthrottledTicker(() => {
    if (!hostState || hostState.status !== 'playing') return;
    const now = performance.now();
    const dt = Math.min(0.12, (now - lastTick) / 1000);
    lastTick = now;

    // Mirror local host player into hostState
    const me = hostState.players[profile.code];
    if (me) {
      me.x = localPlayer.x;
      me.z = localPlayer.z;
      me.yaw = localPlayer.yaw;
      me.pitch = localPlayer.pitch;
      me.crouching = localPlayer.crouching;
      me.hiding = localPlayer.hiding;
      me.flashOn = localPlayer.flashOn;
      me.flashlight = localPlayer.flashOn && localPlayer.battery > 0;
      me.noise = localPlayer.noise;
      me.stamina = localPlayer.stamina;
    }

    const nightDef = DIFFICULTIES.find((d) => d.night === hostState.night) || DIFFICULTIES[0];
    const diffDef = GAME_DIFFICULTIES[hostState.difficulty] || GAME_DIFFICULTIES.normal;
    const totalSpeedMult = (nightDef.speedMult || 1) * (diffDef.enemySpeedMult || 1);

    // Step AI (NOTE: ai.js passes (player, entity) to onCatchPlayer, onLockerCheck, onLungeStart!)
    stepEntitiesAI({
      entities: hostState.entities,
      players: hostState.players,
      doors: hostState.doors,
      traps: hostState.traps,
      speedMult: totalSpeedMult,
      dt,
      onCatchPlayer: (p, ent) => {
        if (!p || !p.alive || p.downed) return;
        if (now - (p.lastHitAt || 0) < 900) return;
        p.lastHitAt = now;
        const spec = ENTITIES[ent.id] || ENTITIES.gaudieri;
        const baseDmg = spec.attackDamage || 50;
        const dmg = Math.round(baseDmg * (diffDef.damageMult || 1));
        p.hp = Math.max(0, (p.hp ?? 100) - dmg);
        hostBroadcastBlood(p.x, 1.25, p.z, false, 1.4);

        if (p.hp <= 0) {
          p.downed = true;
          p.bleedout = 28;
          p.caughtBy = ent.id;
          hostEmitEvent(`🩸 ${ent.name} ha abbattuto ${p.name}! Correte a rianimarlo!`, '#ef4444');
          if (p.code === profile.code) {
            localPlayer.hp = 0;
            localPlayer.downed = true;
            localPlayer.bleedout = 28;
            triggerJumpscareLocal(ent.id, false);
          } else {
            net.send({ type: 'JUMPSCARE', targetCode: p.code, entityId: ent.id, fatal: false });
          }
        } else {
          if (p.code === profile.code) {
            localPlayer.hp = p.hp;
            bloodFlash = 1.0;
            screenShake = 0.78;
            playBloodHit();
            addFeed(`🩸 ${ent.name} ti ha colpito (-${dmg} HP)! (${p.hp} HP rimasti)`, '#ef4444');
          } else {
            net.send({ type: 'PLAYER_HIT', targetCode: p.code, hp: p.hp, damage: dmg, entityId: ent.id });
          }
        }
        ent.stunTimer = Math.max(ent.stunTimer || 0, 1.35);
      },
      onLockerCheck: (p, ent) => {
        if (!p || !p.hiding) return;
        hostEmitEvent(`👁️ ${ent.name} sta fiutando l'armadietto di ${p.name}!`, '#f59e0b');
      },
      onLungeStart: (p, ent) => {
        if (ent) playCharacterCue(ent.id);
      },
      onTrapTrigger: (trap, ent) => {
        hostEmitEvent(`⚙️ ${ent.name} è finito nella Trappola Shock! (-45 HP, 2.8s)`, '#facc15');
        playTrapSnap();
        hostSyncWorld();
      },
    });

    // Step throwable flying props physics
    hostStepFlyingProps({
      dt,
      now,
      gameState: hostState,
      roomSettings,
      isSolidAt,
      emitEvent: hostEmitEvent,
      broadcastPropShatter: hostBroadcastPropShatter,
      broadcastBlood: hostBroadcastBlood,
      sendFriendlyFireHit: hostSendFriendlyFireHit,
      onSyncWorld: hostSyncWorld,
      onTeamChanged: () => renderTeamHUD($('team-status'), hostState.players, profile.code),
    });

    // Step downed bleedout timers & automatic pickups & exit victory check
    let aliveCount = 0;
    let escapedAny = false;
    let worldDirty = false;
    const exitDoor = hostState.doors.E;

    for (const p of Object.values(hostState.players)) {
      if (!p.alive) continue;
      aliveCount++;
      if (p.downed) {
        p.bleedout = Math.max(0, (p.bleedout ?? 28) - dt);
        if (p.code === profile.code) {
          localPlayer.bleedout = p.bleedout;
        }
        if (p.bleedout <= 0) {
          p.alive = false;
          p.downed = false;
          aliveCount--;
          const killerId = p.caughtBy || hostState.entities[0]?.id || 'gaudieri';
          hostEmitEvent(`☠️ ${p.name} è stato catturato definitivamente!`, '#dc2626');
          if (p.code === profile.code) {
            localPlayer.alive = false;
            localPlayer.downed = false;
            localPlayer.bleedout = 0;
            triggerJumpscareLocal(killerId, true);
          } else {
            net.send({ type: 'JUMPSCARE', targetCode: p.code, entityId: killerId, fatal: true });
          }
        }
        continue;
      }

      // Check exit escape (proximity or standing inside Exit tile 'E' once unlocked)
      if (
        exitDoor &&
        exitDoor.unlocked &&
        (Math.hypot(p.x - exitDoor.x, p.z - exitDoor.z) < 2.65 || getTileAt(p.x, p.z) === 'E')
      ) {
        escapedAny = true;
      }

      // Auto-pickups (Batteries, Coffees, Ammo crates, Medkits — reliable 2.15m walk-over collection!)
      for (const b of hostState.batteries) {
        if (!b.taken && Math.hypot(p.x - b.x, p.z - b.z) < 2.15) {
          b.taken = true;
          worldDirty = true;
          if (p.code === profile.code) {
            localPlayer.battery = Math.min(100, localPlayer.battery + 45);
            playTone(760, 0.1, 'sine', 0.15);
            addFeed('🔋 Batteria raccolta (+45%)', '#facc15');
          } else {
            net.send({ type: 'GIVE_BATTERY', targetCode: p.code, amount: 45 });
          }
        }
      }
      for (const c of hostState.coffees) {
        if (!c.taken && Math.hypot(p.x - c.x, p.z - c.z) < 2.15) {
          c.taken = true;
          worldDirty = true;
          p.speedBoostUntil = Math.max(now, p.speedBoostUntil || 0) + 8000;
          if (p.code === profile.code) {
            localPlayer.speedBoostUntil = p.speedBoostUntil;
            localPlayer.stamina = 100;
            playEnergyDrinkPop();
            addFeed('☕ Caffè Espresso Calvanico! Velocità +35% per 8s!', '#38bdf8');
          } else {
            net.send({ type: 'GIVE_COFFEE', targetCode: p.code, ms: 8000 });
          }
        }
      }
      for (const a of hostState.ammos) {
        if (!a.taken && Math.hypot(p.x - a.x, p.z - a.z) < 2.15) {
          a.taken = true;
          worldDirty = true;
          if (p.code === profile.code) {
            refillAllLocalAmmo();
          } else {
            net.send({ type: 'GIVE_AMMO', targetCode: p.code });
          }
        }
      }
      for (const m of hostState.medkits) {
        if (!m.taken && Math.hypot(p.x - m.x, p.z - m.z) < 2.15) {
          m.taken = true;
          worldDirty = true;
          p.hp = Math.min(100, (p.hp ?? 100) + 55);
          p.selfRevives = Math.min(3, (p.selfRevives ?? 1) + 1);
          if (p.code === profile.code) {
            localPlayer.hp = p.hp;
            localPlayer.selfRevives = p.selfRevives;
            playMedkitUse();
            addFeed(`🩹 Medikit raccolto! (+55 HP, Auto-Rianima x${p.selfRevives})`, '#4ade80');
          } else {
            net.send({ type: 'GIVE_MEDKIT', targetCode: p.code, hp: p.hp, selfRevives: p.selfRevives });
          }
        }
      }
    }

    // Expire triggered traps & decoys
    for (const [tid, tr] of Object.entries(hostState.traps)) {
      if (tr.triggered) {
        tr.expireTimer = (tr.expireTimer ?? 6) - dt;
        if (tr.expireTimer <= 0) {
          delete hostState.traps[tid];
          worldDirty = true;
        }
      }
    }
    hostState.decoys = hostState.decoys.filter((d) => now - d.born < 9500);

    if (worldDirty) hostSyncWorld();

    // Check Victory / Defeat
    if (escapedAny) {
      hostFinishMatch(true, null);
      return;
    }
    if (aliveCount <= 0) {
      const killer = hostState.entities[0]?.id || 'gaudieri';
      hostFinishMatch(false, killer);
      return;
    }

    // Broadcast FAST_TICK (20 Hz for 1-4 players, adaptive 10 Hz network relay for 5-8 players to stay lag-free!)
    syncCounter++;
    const playerList = Object.values(hostState.players);
    const shouldRelayNet = playerList.length <= 4 || syncCounter % 2 === 0;
    const fastTick = {
      type: 'FAST_TICK',
      ts: Date.now(),
      p: playerList.map((p) => ({
        c: p.code,
        x: Math.round(p.x * 100) / 100,
        z: Math.round(p.z * 100) / 100,
        y: Math.round((p.yaw || 0) * 100) / 100,
        pi: Math.round((p.pitch || 0) * 100) / 100,
        a: p.alive ? 1 : 0,
        d: p.downed ? 1 : 0,
        bl: Math.ceil(p.bleedout || 0),
        hp: Math.round(p.hp ?? 100),
        sr: p.selfRevives ?? 1,
        cr: p.crouching ? 1 : 0,
        hi: p.hiding ? 1 : 0,
        fl: p.flashOn ? 1 : 0,
        hpId: p.heldPropId || null,
        hpTp: p.heldPropType || null,
      })),
      e: hostState.entities.map((e) => ({
        id: e.id,
        x: Math.round(e.x * 100) / 100,
        z: Math.round(e.z * 100) / 100,
        y: Math.round((e.yaw || 0) * 100) / 100,
        m: e.mode,
        hp: Math.round(e.hp ?? 100),
        mhp: e.maxHp || 120,
        eo: e.eyesOpen ? 1 : 0,
        ko: e.koTimer > 0 ? 1 : 0,
        st: e.stunTimer > 0 || e.trappedTimer > 0 ? 1 : 0,
        hf: Math.round((e.hitFlash || 0) * 10) / 10,
      })),
    };
    if (shouldRelayNet) net.send(fastTick);
    applyFastTickLocal(fastTick);

    if (syncCounter % 40 === 0) hostSyncWorld();
  }, 50);
}

function stopHostSimulationLoops() {
  if (hostTicker) {
    if (typeof hostTicker === 'function') hostTicker();
    else if (typeof hostTicker.stop === 'function') hostTicker.stop();
    hostTicker = null;
  }
}

function hostFinishMatch(won, killerId) {
  if (!hostState || hostState.status !== 'playing') return;
  hostState.status = won ? 'won' : 'lost';
  stopHostSimulationLoops();
  const elapsedSec = Math.max(1, Math.round((Date.now() - hostState.startedAt) / 1000));
  const playersSummary = Object.values(hostState.players || {}).map((p) => ({
    name: p.name,
    alive: !!p.alive,
    downed: !!p.downed,
    hp: Math.round(p.hp ?? 0),
  }));
  const payload = {
    type: 'MATCH_END',
    won,
    killerId,
    night: hostState.night,
    difficulty: hostState.difficulty,
    elapsedSec,
    stats: hostState.stats,
    playersSummary,
  };
  net.send(payload);

  if (won) {
    const gKey = getGroupKeyFromMembers(lobbyMembers);
    const set = new Set(profile.groupCleared[gKey] || []);
    set.add(hostState.night);
    profile.groupCleared[gKey] = Array.from(set).sort((a, b) => a - b);
    net.send({ type: 'GROUP_PROGRESS', groupKey: gKey, clearedNights: profile.groupCleared[gKey] });
  }
  showEndScreen(payload);
}

// =========================================================
// LOCAL CLIENT SYNC HANDLERS
// =========================================================
function applyFastTickLocal(msg) {
  if (!msg || screen !== 'game') return;
  if (Array.isArray(msg.p)) {
    const activeCodes = new Set();
    for (const item of msg.p) {
      activeCodes.add(item.c);
      const prev = clientPlayers[item.c] || { code: item.c, name: item.c };
      prev.x = item.x;
      prev.z = item.z;
      prev.yaw = item.y;
      prev.pitch = item.pi || 0;
      prev.alive = !!item.a;
      prev.downed = !!item.d;
      prev.bleedout = item.bl;
      prev.hp = item.hp;
      prev.selfRevives = item.sr;
      prev.crouching = !!item.cr;
      prev.hiding = !!item.hi;
      prev.flashOn = !!item.fl;
      prev.heldPropId = item.hpId || null;
      prev.heldPropType = item.hpTp || null;
      clientPlayers[item.c] = prev;

      if (item.c === profile.code) {
        const wasDowned = localPlayer.downed;
        localPlayer.alive = prev.alive;
        localPlayer.downed = prev.downed;
        localPlayer.bleedout = prev.bleedout;
        localPlayer.hp = prev.hp;
        localPlayer.selfRevives = prev.selfRevives;
        if (wasDowned && !prev.downed && isInsideVentBounds(localPlayer.x, localPlayer.z)) {
          localPlayer.crouching = true;
        }
        if (localPlayer.heldPropType !== prev.heldPropType) {
          localPlayer.heldPropId = prev.heldPropId;
          localPlayer.heldPropType = prev.heldPropType;
          engine?.setHeldProp(prev.heldPropType);
          updateHeldPropHUD();
        }
      } else if (engine) {
        const rm = engine.ensureRemotePlayer(prev);
        rm.userData.targetX = prev.x;
        rm.userData.targetZ = prev.z;
        rm.userData.targetYaw = prev.yaw;
        rm.userData.targetPitch = prev.pitch;
        rm.userData.crouching = prev.crouching;
        rm.userData.downed = prev.downed;
        rm.userData.flashOn = !!prev.flashOn;
        rm.visible = prev.alive && !prev.hiding;
        if (rm.userData.cone) rm.userData.cone.visible = prev.flashOn && !prev.downed && prev.alive;
      }
    }
    engine?.removeStaleRemotePlayers(activeCodes);
  }

  if (Array.isArray(msg.e)) {
    clientEntities = msg.e.map((e) => ({
      id: e.id,
      x: e.x,
      z: e.z,
      yaw: e.y,
      mode: e.m,
      hp: e.hp,
      maxHp: e.mhp,
      eyesOpen: !!e.eo,
      ko: !!e.ko,
      stunned: !!e.st,
      hitFlash: e.hf || 0,
    }));
  }

  renderTeamHUD($('team-status'), clientPlayers, profile.code);
}

function applyWorldSyncLocal(msg) {
  if (msg.keys) gameKeys = msg.keys;
  if (msg.doors) gameDoors = msg.doors;
  if (msg.fuses) {
    const newFixed = Object.values(msg.fuses).filter((f) => f.fixed).length;
    if (newFixed > lastFixedFusesCount) {
      playFusePowerOn();
      showToast(`⚡ Quadro Elettrico ATTIVATO! Le luci del settore si sono accese!`, '#38bdf8');
    }
    lastFixedFusesCount = newFixed;
    gameFuses = msg.fuses;
  }
  if (msg.batteries) gameBatteries = msg.batteries;
  if (msg.coffees) gameCoffees = msg.coffees;
  if (msg.ammos) gameAmmos = msg.ammos;
  if (msg.medkits) gameMedkits = msg.medkits;
  if (msg.props) {
    gameProps = msg.props;
    engine?.syncThrowableProps(gameProps);
  }
  if (msg.traps) {
    gameTraps = msg.traps;
    engine?.syncShockTraps(gameTraps);
  }
  if (msg.decoys) {
    for (const d of msg.decoys) {
      const exists = gameDecoys.some((old) => Math.abs(old.x - d.x) < 0.2 && Math.abs(old.z - d.z) < 0.2 && Math.abs(old.born - d.born) < 500);
      if (!exists) {
        engine?.spawnDecoyEffect(d.x, d.z);
        playDecoyAlarm();
      }
    }
    gameDecoys = msg.decoys;
  }

  // Sync pickup mesh visibility
  if (engine) {
    for (const [id, k] of Object.entries(gameKeys)) {
      if (engine.keyMeshes[id]) engine.keyMeshes[id].visible = !k.collected;
    }
    for (const [id, d] of Object.entries(gameDoors)) {
      if (engine.doorMeshes[id]) engine.doorMeshes[id].unlocked = !!d.unlocked;
    }
    for (const b of gameBatteries) {
      if (engine.batteryMeshes[b.id]) engine.batteryMeshes[b.id].visible = !b.taken;
    }
    for (const c of gameCoffees) {
      if (engine.coffeeMeshes[c.id]) engine.coffeeMeshes[c.id].visible = !c.taken;
    }
    for (const a of gameAmmos) {
      if (engine.ammoMeshes[a.id]) engine.ammoMeshes[a.id].visible = !a.taken;
    }
    for (const m of gameMedkits) {
      if (engine.medkitMeshes[m.id]) engine.medkitMeshes[m.id].visible = !m.taken;
    }
  }

  renderObjectivesHUD($('objectives-list'), gameKeys, gameDoors, gameFuses);
}

function renderWeaponFxLocal({ code, weaponId, x1, z1, x2, z2, hit }) {
  if (code !== profile.code) playWeaponSound(weaponId);
  if (hit && code === profile.code) {
    triggerHitmarker(weaponId === 'rpg' || weaponId === 'double_barrel' || weaponId === 'shotgun');
    playBloodHit();
  }
  if (!engine) return;
  const def = WEAPONS[weaponId];
  if (def && !def.melee && !def.isItem) {
    const col =
      weaponId === 'taser'
        ? 0x38bdf8
        : weaponId === 'rpg'
          ? 0xff5500
          : weaponId === 'bow'
            ? 0xfef08a
            : 0xffd166;
    engine.spawnTracer(x1, 1.48, z1, x2, 1.38, z2, col, weaponId === 'taser');
  }
}

function applyFriendlyFireHitLocal(info) {
  localPlayer.hp = info.hp;
  if (info.downed) localPlayer.downed = true;
  bloodFlash = 1.0;
  screenShake = Math.max(screenShake, 0.72);
  playFriendlyFireAlert();
  playBloodHit();
  showToast(`⚠️ FUOCO AMICO da ${info.attackerName} (${info.weaponName}) -${info.damage} HP!`, '#f97316');
}

function refillAllLocalAmmo() {
  for (const id of activeLoadout) {
    const def = WEAPONS[id];
    if (!def || def.melee) continue;
    const cap = getWeaponMaxAmmo(id, roomSettings.night);
    const add = def.ammoPerCrate || 2;
    localAmmo[id] = Math.min(cap, (localAmmo[id] || 0) + add);
  }
  playAmmoPickup();
  addFeed('🎒 Munizioni & Utility ricaricate!', '#facc15');
  refreshHotbar(performance.now());
}

function applyLocalConsumableImmediate(itemId) {
  if (itemId === 'energy_drink') {
    localPlayer.speedBoostUntil = Math.max(performance.now(), localPlayer.speedBoostUntil) + 10000;
    localPlayer.stamina = 100;
  } else if (itemId === 'battery_pack') {
    localPlayer.battery = Math.min(100, localPlayer.battery + 85);
  } else if (itemId === 'ammo_pouch') {
    refillAllLocalAmmo();
  } else if (itemId === 'adrenaline') {
    localPlayer.selfRevives = Math.min(3, localPlayer.selfRevives + 1);
    localPlayer.hp = Math.min(100, localPlayer.hp + 40);
  } else if (itemId === 'medkit_bag') {
    localPlayer.hp = Math.min(100, localPlayer.hp + 75);
  }
}

function updateHeldPropHUD() {
  const hud = $('held-prop-hud');
  const lbl = $('held-prop-label');
  if (!hud || !lbl) return;
  if (localPlayer.heldPropType && THROWABLE_PROP_TYPES[localPlayer.heldPropType]) {
    const def = THROWABLE_PROP_TYPES[localPlayer.heldPropType];
    lbl.textContent = `${def.icon} ${def.name.toUpperCase()} IN MANO (Danno ${def.damage})`;
    hud.style.display = 'flex';
  } else {
    hud.style.display = 'none';
  }
}

// =========================================================
// UPGRADED JUMPSCARE & TIME-BASED END SCREEN
// =========================================================
function triggerJumpscareLocal(entityId, fatal = false) {
  const ent = ENTITIES[entityId] || ENTITIES.gaudieri;
  jumpscareEntityId = ent.id;
  jumpscareEndAt = performance.now() + (fatal ? 2350 : 1450);
  bloodFlash = 1.0;
  screenShake = 1.0;

  if (tabletOpen) {
    tabletOpen = false;
    $('tablet-overlay').style.display = 'none';
  }
  if (inLocker) {
    inLocker = false;
    localPlayer.hiding = false;
    $('locker-overlay').style.display = 'none';
  }

  engine?.startJumpscare(ent.id);
  playJumpscareSound(ent.id);

  const hud = $('jumpscare-hud');
  const img = $('jumpscare-portrait');
  $('jumpscare-name').textContent = fatal ? `CATTURATO DA ${ent.name.toUpperCase()}!` : `${ent.name.toUpperCase()} TI HA PRESO!`;
  $('jumpscare-quote').textContent = `"${ent.catchphrase}"`;
  if (img) img.src = ent.faceTex || ent.cardTex || '';
  if (hud) hud.style.display = 'flex';
}

function showEndScreen(payload) {
  screen = 'end';
  gameStatus = payload.won ? 'won' : 'lost';
  stopHostSimulationLoops();
  document.exitPointerLock?.();
  engine?.hideFirstPersonRig();

  $('hud').style.display = 'none';
  $('jumpscare-hud').style.display = 'none';
  $('tablet-overlay').style.display = 'none';
  $('ingame-menu-overlay').style.display = 'none';
  $('end-screen').style.display = 'flex';

  const cardEl = $('end-card');
  const rankBadge = $('end-rank-badge');
  const killerImg = $('end-killer-img');
  const subEl = $('end-subtitle');
  const titleEl = $('end-title');
  const msgEl = $('end-msg');
  const statsEl = $('end-stats');
  const squadSumEl = $('end-squad-summary');
  const diffDef = GAME_DIFFICULTIES[payload.difficulty] || GAME_DIFFICULTIES.normal;

  if (cardEl) {
    cardEl.classList.toggle('is-win', !!payload.won);
    cardEl.classList.toggle('is-loss', !payload.won);
  }

  if (payload.won) {
    const ending = getTimeBasedEnding(payload.elapsedSec || 180, payload.night || 1, payload.difficulty || 'normal');
    rankBadge.style.display = 'flex';
    rankBadge.textContent = ending.rank;
    rankBadge.style.borderColor = ending.badgeColor;
    rankBadge.style.background = ending.badgeColor;
    rankBadge.style.boxShadow = `0 0 36px ${ending.badgeColor}99`;
    killerImg.style.display = 'none';
    if (subEl) subEl.textContent = `FUGA COMPLETATA · NOTTE ${payload.night || 1} · DIFFICOLTÀ ${diffDef.label.toUpperCase()}`;
    titleEl.textContent = ending.title;
    titleEl.style.color = ending.badgeColor;
    msgEl.textContent = ending.msg;
    playSelfReviveComplete();

    // Save personal night unlock & sync to server
    const n = parseInt(payload.night, 10) || 1;
    if (!profile.clearedNights.includes(n)) {
      profile.clearedNights = sanitizeClearedNights([...profile.clearedNights, n]);
      saveProfile();
      net?.updateProfile({
        name: profile.name,
        skin: profile.skin,
        custom: profile.custom,
        clearedNights: profile.clearedNights,
      });
    }
  } else {
    const killer = ENTITIES[payload.killerId] || ENTITIES.gaudieri;
    rankBadge.style.display = 'none';
    killerImg.style.display = 'block';
    killerImg.src = killer.cardImg || killer.faceTex;
    if (subEl) subEl.textContent = `TURNO FALLITO · NOTTE ${payload.night || 1} · DIFFICOLTÀ ${diffDef.label.toUpperCase()}`;
    titleEl.textContent = `CATTURATI DA ${killer.name.toUpperCase()}`;
    titleEl.style.color = '#f87171';
    msgEl.textContent = `"${killer.catchphrase}" — Nessuno è riuscito a fuggire dall'Istituto Calvanico.`;
    playJumpscareSound(killer.id);
  }

  const st = payload.stats || {};
  statsEl.innerHTML = `
    <div class="end-stat-box">
      <div class="end-stat-val mono-num">${formatClock(payload.elapsedSec || 0)}</div>
      <div class="end-stat-lbl">Tempo Turno</div>
    </div>
    <div class="end-stat-box">
      <div class="end-stat-val mono-num">Notte ${payload.night || 1}</div>
      <div class="end-stat-lbl">${escapeHtml(diffDef.label)}</div>
    </div>
    <div class="end-stat-box">
      <div class="end-stat-val mono-num">${st.entityKOs || 0}</div>
      <div class="end-stat-lbl">Prof KO</div>
    </div>
    <div class="end-stat-box">
      <div class="end-stat-val mono-num">${st.propsThrown || 0}</div>
      <div class="end-stat-lbl">Oggetti Lanciati</div>
    </div>
    <div class="end-stat-box">
      <div class="end-stat-val mono-num">${st.revives || 0}</div>
      <div class="end-stat-lbl">Rianimazioni</div>
    </div>
  `;

  if (squadSumEl) {
    const roster = Array.isArray(payload.playersSummary) && payload.playersSummary.length > 0
      ? payload.playersSummary
      : Object.values(clientPlayers || {}).map((p) => ({ name: p.name, alive: !!p.alive, downed: !!p.downed, hp: Math.round(p.hp ?? 0) }));
    if (roster.length > 0) {
      squadSumEl.style.display = 'flex';
      squadSumEl.innerHTML = roster
        .map((p) => {
          const ok = p.alive && !p.downed;
          return `<div class="end-player-chip ${ok ? 'survived' : 'fallen'}">
            <span>${ok ? '✓' : '☠'} ${escapeHtml(p.name)}</span>
            <span class="mono-num">${ok ? `${p.hp} HP` : 'Catturato'}</span>
          </div>`;
        })
        .join('');
    } else {
      squadSumEl.style.display = 'none';
    }
  }

  $('replay-btn').style.display = isHost ? 'inline-block' : 'none';
  $('back-lobby-btn').style.display = 'inline-block';
}

function setIngameMenuOpen(open) {
  ingameMenuOpen = !!open && screen === 'game';
  const ov = $('ingame-menu-overlay');
  if (ov) ov.style.display = ingameMenuOpen ? 'flex' : 'none';
  if (ingameMenuOpen) {
    if (tabletOpen) {
      tabletOpen = false;
      $('tablet-overlay').style.display = 'none';
    }
    document.exitPointerLock?.();
    renderIngameMenuContent();
    net?.send({ type: 'REQUEST_SOCIAL_SYNC' });
  } else if (screen === 'game' && localPlayer.alive) {
    safeRequestPointerLock();
  }
}

function renderIngameMenuContent() {
  const mBtn = $('ig-mute-btn');
  if (mBtn) mBtn.textContent = getMuted() ? '🔇 Audio OFF' : '🔊 Audio ON';
  const qSel = $('ig-quality-select');
  if (qSel) qSel.value = profile.quality;
  const lvBtn = $('ig-leave-lobby-btn');
  const lvHint = $('ig-leave-hint');
  if (lvBtn) {
    lvBtn.textContent = isHost ? '🚪 TERMINA PARTITA E TORNA IN LOBBY' : '🚪 TORNA ALLA LOBBY (I COMPAGNI CONTINUANO)';
  }
  if (lvHint) {
    lvHint.textContent = isHost
      ? 'Sei l’Host della partita: tornare in Lobby chiuderà il turno attuale per tutta la squadra.'
      : 'Tornerai subito in Lobby anche se i compagni restano in partita: li vedrai grigi "IN PARTITA" e potrai solo osservarli!';
  }

  const sqEl = $('ig-squad-list');
  if (sqEl) {
    const list = Object.values(clientPlayers || {});
    sqEl.innerHTML =
      list
        .map((p) => {
          const st = !p.alive
            ? '<span style="color:#ef4444; font-weight:700;">SPETTATORE / KO</span>'
            : p.downed
              ? `<span style="color:#f59e0b; font-weight:700;">A TERRA (${Math.ceil(p.bleedout || 0)}s)</span>`
              : `<span style="color:#4ade80; font-weight:700;">♥ ${Math.round(p.hp ?? 100)} HP</span>`;
          return `<div class="squad-member" style="padding:6px 8px;"><span>${escapeHtml(p.name)}${p.code === profile.code ? ' (Tu)' : ''}</span>${st}</div>`;
        })
        .join('') || '<div style="font-size:0.76rem; color:#64748b;">Nessun compagno connesso</div>';
  }

  const frEl = $('ig-friends-list');
  if (frEl) {
    const friends = socialState.friends || [];
    if (!friends.length) {
      frEl.innerHTML = '<div style="font-size:0.76rem; color:#64748b;">Nessun amico ancora.</div>';
    } else {
      frEl.innerHTML = '';
      friends.forEach((f) => {
        const row = document.createElement('div');
        row.className = 'squad-member';
        row.style.padding = '5px 8px';
        row.innerHTML = `
          <div>
            <strong style="font-size:0.8rem;">${escapeHtml(f.name)}</strong>
            <div style="font-size:0.66rem; color:${f.online ? '#4ade80' : '#64748b'};">${f.online ? (f.inGame ? '● In Partita' : '● Online') : '○ Offline'}</div>
          </div>
        `;
        frEl.appendChild(row);
      });
    }
  }
}

function returnToLobbyUI() {
  stopHostSimulationLoops();
  if (draftTimerInterval) {
    clearInterval(draftTimerInterval);
    draftTimerInterval = null;
  }
  draftActive = false;
  ingameMenuOpen = false;
  tabletOpen = false;
  screen = 'lobby';
  gameStatus = 'lobby';
  localPlayer.heldPropId = null;
  localPlayer.heldPropType = null;
  document.exitPointerLock?.();

  $('end-screen').style.display = 'none';
  $('hud').style.display = 'none';
  $('tablet-overlay').style.display = 'none';
  $('ingame-menu-overlay').style.display = 'none';
  $('draft-screen').style.display = 'none';
  $('match-loading-screen').style.display = 'none';
  $('lobby-ui').style.display = 'flex';
  $('bottom-center-lobby').style.display = 'flex';

  if (engine) {
    engine.stopJumpscare();
    engine.hideFirstPersonRig();
    engine.clearGameWorld();
    engine.gameGroup.visible = false;
    engine.lobbyGroup.visible = true;
    engine.rebuildLobbyAvatars(lobbyMembers, profile.code);
  }
  renderLobbyState();
}

// =========================================================
// LOCAL PLAYER ACTIONS (WEAPONS, THROW PROPS, INTERACT)
// =========================================================
function getLookDir() {
  const cosP = Math.cos(localPlayer.pitch);
  return {
    dx: -Math.sin(localPlayer.yaw) * cosP,
    dy: Math.sin(localPlayer.pitch),
    dz: -Math.cos(localPlayer.yaw) * cosP,
  };
}

function fireCurrentWeaponOrThrow() {
  if (screen !== 'game' || !localPlayer.alive || localPlayer.downed || inLocker || tabletOpen || ingameMenuOpen) return;
  const now = performance.now();

  // If holding a physical throwable prop, Left-Click throws it immediately!
  if (localPlayer.heldPropId && localPlayer.heldPropType) {
    triggerThrowHeldProp();
    return;
  }

  const weaponId = activeLoadout[activeSlot];
  const def = WEAPONS[weaponId];
  if (!def) return;
  if ((weaponCooldowns[weaponId] || 0) > now) return;

  if (!def.melee && (localAmmo[weaponId] || 0) <= 0) {
    playTone(180, 0.08, 'square', 0.12);
    addFeed(`❌ ${def.shortName} scarico! Trova casse munizioni o usa la Cintura Munizioni.`, '#f87171');
    return;
  }

  weaponCooldowns[weaponId] = now + (def.cooldown || 0.7) * 1000;
  if (!def.melee) localAmmo[weaponId] = Math.max(0, (localAmmo[weaponId] || 0) - 1);

  engine?.triggerWeaponRecoil(weaponId);
  playWeaponSound(weaponId);
  if (weaponId === 'shotgun' || weaponId === 'double_barrel' || weaponId === 'rpg') {
    screenShake = Math.max(screenShake, weaponId === 'rpg' ? 0.65 : 0.32);
  }
  refreshHotbar(now);

  const dir = getLookDir();
  const hLen = Math.hypot(dir.dx, dir.dz) || 1;
  const dx = dir.dx / hLen;
  const dz = dir.dz / hLen;

  if (def.isTrap) {
    const tx = localPlayer.x + dx * 1.4;
    const tz = localPlayer.z + dz * 1.4;
    if (isHost && hostState) {
      const tid = `trap_${Date.now()}`;
      hostState.traps[tid] = { id: tid, x: tx, z: tz, owner: profile.code, triggered: false };
      hostEmitEvent(`⚙️ ${profile.name} ha piazzato una Trappola Shock!`, '#facc15');
      hostSyncWorld();
    } else {
      net.send({ type: 'PLACE_TRAP', x: tx, z: tz });
    }
    return;
  }

  if (isHost && hostState) {
    const me = hostState.players[profile.code];
    if (hostState.stats) hostState.stats.shotsFired++;
    const res = hostProcessWeaponAction({
      p: me,
      weaponId,
      ox: localPlayer.x,
      oz: localPlayer.z,
      dx,
      dz,
      now,
      roomSettings,
      gameState: hostState,
      isSolidAt,
      emitEvent: hostEmitEvent,
      broadcastWeaponFx: hostBroadcastWeaponFx,
      broadcastBlood: hostBroadcastBlood,
      broadcastFlashbangFx: hostBroadcastFlashbangFx,
      broadcastRocketFx: hostBroadcastRocketFx,
      broadcastEmpFx: hostBroadcastEmpFx,
      broadcastConsumableFx: hostBroadcastConsumableFx,
      sendFriendlyFireHit: hostSendFriendlyFireHit,
      onSyncWorld: hostSyncWorld,
      onTeamChanged: () => renderTeamHUD($('team-status'), hostState.players, profile.code),
    });
    if (res.koName && hostState.stats) {
      hostState.stats.entityKOs++;
      playEntityKO();
    }
  } else {
    if (def.isItem) {
      applyLocalConsumableImmediate(weaponId);
      net.send({ type: 'USE_ITEM', weaponId });
    } else if (def.isEmp) {
      net.send({ type: 'USE_EMP', ox: localPlayer.x, oz: localPlayer.z });
    } else {
      net.send({ type: 'WEAPON_FIRE', weaponId, ox: localPlayer.x, oz: localPlayer.z, dx, dz });
    }
  }
}

function triggerThrowHeldProp() {
  if (!localPlayer.heldPropId || !localPlayer.heldPropType) return;
  const dir = getLookDir();
  if (isHost && hostState) {
    const me = hostState.players[profile.code];
    if (hostState.stats) hostState.stats.propsThrown++;
    hostThrowHeldProp({
      p: me,
      ox: localPlayer.x,
      oy: localPlayer.crouching ? 1.05 : 1.5,
      oz: localPlayer.z,
      dx: dir.dx,
      dy: dir.dy,
      dz: dir.dz,
      gameState: hostState,
      broadcastPropThrow: hostBroadcastPropThrow,
      onSyncWorld: hostSyncWorld,
    });
    localPlayer.heldPropId = null;
    localPlayer.heldPropType = null;
    engine?.setHeldProp(null);
    updateHeldPropHUD();
  } else {
    net.send({
      type: 'THROW_PROP',
      ox: localPlayer.x,
      oy: localPlayer.crouching ? 1.05 : 1.5,
      oz: localPlayer.z,
      dx: dir.dx,
      dy: dir.dy,
      dz: dir.dz,
    });
    localPlayer.heldPropId = null;
    localPlayer.heldPropType = null;
    engine?.setHeldProp(null);
    updateHeldPropHUD();
  }
}

function handleInstantInteract() {
  if (screen !== 'game' || !localPlayer.alive || tabletOpen) return;
  const inter = findNearestInteractable({
    localPlayer,
    localCode: profile.code,
    gameKeys,
    gameDoors,
    gameFuses,
    gameProps,
    gameCoffees,
    gameBatteries,
    gameAmmos,
    gameMedkits,
    players: clientPlayers,
    inLocker,
  });
  if (!inter) return;

  if (inter.type === 'locker_exit') {
    const lk = lockerRef;
    inLocker = false;
    lockerRef = null;
    localPlayer.hiding = false;
    if (lk) {
      const ex = lk.x + Math.sin(lk.ry) * 1.15;
      const ez = lk.z + Math.cos(lk.ry) * 1.15;
      if (!isSolidAt(ex, ez, false)) {
        localPlayer.x = ex;
        localPlayer.z = ez;
      } else if (preLockerPos) {
        localPlayer.x = preLockerPos.x;
        localPlayer.z = preLockerPos.z;
      }
      localPlayer.yaw = lk.ry + Math.PI;
    } else if (preLockerPos) {
      localPlayer.x = preLockerPos.x;
      localPlayer.z = preLockerPos.z;
    }
    preLockerPos = null;
    $('locker-overlay').style.display = 'none';
    playTone(300, 0.1, 'triangle', 0.14);
    return;
  }
  if (inter.type === 'locker') {
    const lk = inter.target;
    preLockerPos = { x: localPlayer.x, z: localPlayer.z, yaw: localPlayer.yaw };
    inLocker = true;
    lockerRef = lk;
    localPlayer.x = lk.x;
    localPlayer.z = lk.z;
    localPlayer.yaw = lk.ry + Math.PI;
    localPlayer.pitch = 0;
    localPlayer.crouching = false;
    localPlayer.hiding = true;
    localPlayer.flashOn = false;
    $('locker-overlay').style.display = 'block';
    playTone(220, 0.12, 'triangle', 0.16);
    return;
  }
  if (
    inter.type === 'key' ||
    inter.type === 'door' ||
    inter.type === 'coffee' ||
    inter.type === 'battery' ||
    inter.type === 'ammo' ||
    inter.type === 'medkit'
  ) {
    if (isHost && hostState) {
      hostHandleInteract(profile.code, inter.type, inter.target.id);
    } else {
      net.send({ type: 'INTERACT', kind: inter.type, id: inter.target.id });
    }
    return;
  }
  if (inter.type === 'prop_pickup' || inter.type === 'prop_drop') {
    if (isHost && hostState) {
      const res = hostPickupOrDropProp(
        hostState.players[profile.code],
        hostState,
        inter.target?.id || null,
        hostSyncWorld
      );
      if (res) {
        localPlayer.heldPropId = hostState.players[profile.code].heldPropId;
        localPlayer.heldPropType = hostState.players[profile.code].heldPropType;
        engine?.setHeldProp(localPlayer.heldPropType);
        updateHeldPropHUD();
        playPropGrab();
      }
    } else {
      net.send({ type: 'PICKUP_PROP', propId: inter.target?.id || null });
      playPropGrab();
    }
  }
}

function hostHandleInteract(playerCode, kind, id) {
  if (!hostState) return;
  const p = hostState.players[playerCode];
  if (!p || !p.alive || p.downed) return;

  if (kind === 'key' && hostState.keys[id] && !hostState.keys[id].collected) {
    hostState.keys[id].collected = true;
    playTone(880, 0.14, 'sine', 0.2);
    hostEmitEvent(`🔑 ${p.name} ha raccolto: ${hostState.keys[id].name}!`, '#facc15');
    hostSyncWorld();
    return;
  }
  if (kind === 'door' && hostState.doors[id] && !hostState.doors[id].unlocked) {
    const d = hostState.doors[id];
    const hasKey = hostState.keys[d.keyId] && hostState.keys[d.keyId].collected;
    if (!hasKey) return;
    if (d.id === 'E') {
      const allFixed = Object.values(hostState.fuses).every((f) => f.fixed);
      if (!allFixed) return;
    }
    d.unlocked = true;
    playTone(540, 0.2, 'sawtooth', 0.18);
    hostEmitEvent(`🚪 ${p.name} ha sbloccato ${d.label}!`, '#4ade80');
    hostSyncWorld();
    return;
  }
  if (kind === 'coffee') {
    const c = (hostState.coffees || []).find((x) => x.id === id && !x.taken);
    if (!c) return;
    c.taken = true;
    const now = performance.now();
    p.speedBoostUntil = Math.max(now, p.speedBoostUntil || 0) + 8000;
    if (p.code === profile.code) {
      localPlayer.speedBoostUntil = p.speedBoostUntil;
      localPlayer.stamina = 100;
      playEnergyDrinkPop();
      addFeed('☕ Caffè Espresso Calvanico! Velocità +35% per 8s!', '#38bdf8');
    } else {
      net.send({ type: 'GIVE_COFFEE', targetCode: p.code, ms: 8000 });
    }
    hostSyncWorld();
    return;
  }
  if (kind === 'battery') {
    const b = (hostState.batteries || []).find((x) => x.id === id && !x.taken);
    if (!b) return;
    b.taken = true;
    if (p.code === profile.code) {
      localPlayer.battery = Math.min(100, localPlayer.battery + 45);
      playTone(760, 0.1, 'sine', 0.15);
      addFeed('🔋 Batteria raccolta (+45%)', '#facc15');
    } else {
      net.send({ type: 'GIVE_BATTERY', targetCode: p.code, amount: 45 });
    }
    hostSyncWorld();
    return;
  }
  if (kind === 'ammo') {
    const a = (hostState.ammos || []).find((x) => x.id === id && !x.taken);
    if (!a) return;
    a.taken = true;
    if (p.code === profile.code) {
      refillAllLocalAmmo();
    } else {
      net.send({ type: 'GIVE_AMMO', targetCode: p.code });
    }
    hostSyncWorld();
    return;
  }
  if (kind === 'medkit') {
    const m = (hostState.medkits || []).find((x) => x.id === id && !x.taken);
    if (!m) return;
    m.taken = true;
    p.hp = Math.min(100, (p.hp ?? 100) + 55);
    p.selfRevives = Math.min(3, (p.selfRevives ?? 1) + 1);
    if (p.code === profile.code) {
      localPlayer.hp = p.hp;
      localPlayer.selfRevives = p.selfRevives;
      playMedkitUse();
      addFeed(`🩹 Medikit raccolto! (+55 HP, Auto-Rianima x${p.selfRevives})`, '#4ade80');
    } else {
      net.send({ type: 'GIVE_MEDKIT', targetCode: p.code, hp: p.hp, selfRevives: p.selfRevives });
    }
    hostSyncWorld();
  }
}

function hostHandleFuseProgress(playerCode, fuseId, amount) {
  if (!hostState || !hostState.fuses[fuseId]) return;
  const f = hostState.fuses[fuseId];
  if (f.fixed) return;
  f.progress = Math.min(1, (f.progress || 0) + amount);
  if (f.progress >= 1) {
    f.fixed = true;
    const p = hostState.players[playerCode];
    hostEmitEvent(`⚡ ${p ? p.name : 'Squadra'} ha riparato ${f.name}! Luci settore attive!`, '#38bdf8');
    hostSyncWorld();
  }
}

function hostHandleRevive(reviverCode, targetCode) {
  if (!hostState) return;
  const t = hostState.players[targetCode];
  const r = hostState.players[reviverCode];
  if (!t || !t.alive || !t.downed) return;
  t.downed = false;
  t.hp = 60;
  t.bleedout = 28;
  if (isInsideVentBounds(t.x, t.z)) {
    t.crouching = true;
    if (t.code === profile.code) localPlayer.crouching = true;
  }
  if (hostState.stats) hostState.stats.revives++;
  playSelfReviveComplete();
  hostEmitEvent(`💉 ${r ? r.name : 'Compagno'} ha rianimato ${t.name}!`, '#4ade80');
}

function hostHandleSelfRevive(playerCode) {
  if (!hostState) return;
  const p = hostState.players[playerCode];
  if (!p || !p.alive || !p.downed || (p.selfRevives || 0) <= 0) return;
  p.selfRevives--;
  p.downed = false;
  p.hp = 55;
  p.bleedout = 28;
  if (isInsideVentBounds(p.x, p.z)) {
    p.crouching = true;
    if (p.code === profile.code) localPlayer.crouching = true;
  }
  if (hostState.stats) hostState.stats.revives++;
  playSelfReviveComplete();
  hostEmitEvent(`💉 ${p.name} si è AUTO-RIANIMATO con l'Adrenalina!`, '#4ade80');
}

// =========================================================
// NETWORK MESSAGE HANDLER
// =========================================================
function handleNetworkMessage(msg) {
  if (!msg || !msg.type) return;

  if (msg.type === 'REGISTERED') {
    if (msg.code) profile.code = msg.code;
    if (msg.name) profile.name = msg.name;
    saveProfile();
    if ($('login-error')) $('login-error').style.display = 'none';
    if ($('login-screen')) $('login-screen').style.display = 'none';
    if (screen === 'login') {
      screen = 'lobby';
      $('lobby-ui').style.display = 'flex';
      $('bottom-center-lobby').style.display = 'flex';
    }
    renderLobbyState();
    net?.send({ type: 'LIST_ONLINE' });
    net?.send({ type: 'LIST_ROOMS' });
    if (pendingJoinRoomId) {
      const targetRoom = pendingJoinRoomId;
      pendingJoinRoomId = '';
      try {
        const cleanUrl = `${window.location.pathname}${window.location.hash && !window.location.hash.includes('join=') ? window.location.hash : ''}`;
        window.history.replaceState({}, '', cleanUrl);
      } catch {}
      if (targetRoom && targetRoom !== profile.code) {
        showToast(`Connessione alla squadra di ${targetRoom}...`, '#38bdf8');
        net?.send({ type: 'JOIN_ROOM', roomId: targetRoom });
      }
    }
    return;
  }

  if (msg.type === 'NICK_TAKEN') {
    const reason = msg.reason || 'Questo nickname è già in uso! Scegline un altro.';
    const modalOpen = $('nick-modal') && $('nick-modal').style.display === 'flex';
    if (modalOpen && $('rename-error')) {
      $('rename-error').textContent = reason;
      $('rename-error').style.display = 'block';
    } else {
      screen = 'login';
      $('lobby-ui').style.display = 'none';
      $('bottom-center-lobby').style.display = 'none';
      $('login-screen').style.display = 'flex';
      $('login-nick').value = profile.name || '';
      if ($('login-error')) {
        $('login-error').textContent = reason;
        $('login-error').style.display = 'block';
      }
      $('login-nick').focus();
    }
    showToast(reason, '#ef4444');
    return;
  }

  if (msg.type === 'NICK_RENAMED') {
    profile.code = msg.code || profile.code;
    profile.name = msg.name || profile.name;
    saveProfile();
    if ($('rename-error')) $('rename-error').style.display = 'none';
    $('nick-modal').style.display = 'none';
    showToast(`Nickname aggiornato: ${profile.name}`, '#4ade80');
    renderLobbyState();
    return;
  }

  if (msg.type === 'JOINED_ROOM') {
    pendingInvite = null;
    if ($('invite-popup')) $('invite-popup').style.display = 'none';
    if ($('join-room-input')) $('join-room-input').value = '';
    showToast(`✓ Entrato nella squadra di ${msg.hostName || msg.roomId}!`, '#4ade80');
    return;
  }

  if (msg.type === 'LOBBY_STATE') {
    myRoomId = msg.roomId || profile.code;
    isHost = msg.hostCode === profile.code;
    lobbyRoomState = msg.state || 'lobby';
    lobbyMembers = Array.isArray(msg.members) ? msg.members : [];
    if (msg.settings) roomSettings = { ...roomSettings, ...msg.settings };
    const linkBox = $('invite-link-box');
    const linkInp = $('invite-link-input');
    if (linkBox && linkBox.style.display !== 'none' && linkInp) {
      linkInp.value = buildCurrentInviteUrl();
    }
    const roomsBadge = $('rooms-badge');
    if (roomsBadge) {
      const otherRoomsCount = publicRooms.filter((r) => r.roomId !== myRoomId).length;
      roomsBadge.textContent = String(otherRoomsCount);
      roomsBadge.style.display = otherRoomsCount > 0 ? 'inline-flex' : 'none';
    }
    if (screen === 'lobby') renderLobbyState();
    else if (ingameMenuOpen) renderIngameMenuContent();
    return;
  }

  if (msg.type === 'HOST_TRANSFERRED') {
    const text = `👑 ${msg.oldHostName} ha ceduto il ruolo di Host a ${msg.newHostName}!`;
    showToast(text, '#f5c518');
    addChatLine('Sistema', text, true);
    return;
  }

  if (msg.type === 'READY_BLOCKED') {
    showToast(msg.reason || 'Non puoi mettere Pronto mentre la squadra è in partita!', '#f59e0b');
    return;
  }

  if (msg.type === 'SOCIAL_SYNC') {
    socialState = {
      friends: Array.isArray(msg.friends) ? msg.friends : [],
      incomingRequests: Array.isArray(msg.incomingRequests) ? msg.incomingRequests : [],
      outgoingRequests: Array.isArray(msg.outgoingRequests) ? msg.outgoingRequests : [],
      pendingInvites: Array.isArray(msg.pendingInvites) ? msg.pendingInvites : [],
    };
    renderSocialUI();
    if (ingameMenuOpen) renderIngameMenuContent();
    return;
  }

  if (msg.type === 'ONLINE_LIST') {
    onlinePlayers = msg.players || [];
    const onlineBadge = $('online-badge');
    if (onlineBadge) {
      const otherOnlineCount = onlinePlayers.filter((p) => p.code !== profile.code).length;
      onlineBadge.textContent = String(otherOnlineCount);
      onlineBadge.style.display = otherOnlineCount > 0 ? 'inline-flex' : 'none';
    }
    renderOnlinePlayersList({
      containerEl: $('online-list'),
      players: onlinePlayers,
      friends: socialState.friends,
      outgoingRequests: socialState.outgoingRequests,
      incomingRequests: socialState.incomingRequests,
      localCode: profile.code,
      onAddFriend: (name) => {
        net?.send({ type: 'FRIEND_REQUEST', toName: name });
      },
      onAcceptFriend: (fromCode) => {
        net?.send({ type: 'FRIEND_ACCEPT', fromCode });
        if (pendingFriendReq?.fromCode === fromCode) {
          pendingFriendReq = null;
          $('friend-req-popup').style.display = 'none';
        }
      },
    });
    return;
  }

  if (msg.type === 'ROOMS_LIST') {
    publicRooms = msg.rooms || [];
    const roomsBadge = $('rooms-badge');
    if (roomsBadge) {
      const otherRoomsCount = publicRooms.filter((r) => r.roomId !== myRoomId).length;
      roomsBadge.textContent = String(otherRoomsCount);
      roomsBadge.style.display = otherRoomsCount > 0 ? 'inline-flex' : 'none';
    }
    renderPublicRoomsList($('rooms-list'), publicRooms, myRoomId, (roomId) => {
      net?.send({ type: 'JOIN_ROOM', roomId });
    });
    return;
  }

  // Server-Authoritative Mutual Friend Requests
  if (msg.type === 'FRIEND_REQUEST') {
    pendingFriendReq = { fromCode: msg.fromCode, fromName: msg.fromName };
    $('friend-req-text').textContent = `${msg.fromName} ti ha inviato una richiesta di amicizia!`;
    $('friend-req-popup').style.display = 'flex';
    playFriendNotify();
    return;
  }
  if (msg.type === 'FRIEND_SENT') {
    showToast(`Richiesta di amicizia inviata a ${msg.toName}! Attendi che accetti.`, '#38bdf8');
    return;
  }
  if (msg.type === 'FRIEND_ACCEPTED') {
    playFriendNotify();
    showToast(`🤝 Tu e ${msg.fromName} ora siete amici!`, '#4ade80');
    return;
  }
  if (msg.type === 'FRIEND_DECLINED') {
    showToast(`${msg.fromName} ha rifiutato la richiesta di amicizia.`, '#f59e0b');
    return;
  }
  if (msg.type === 'FRIEND_ERROR') {
    showToast(msg.reason || 'Impossibile inviare richiesta di amicizia.', '#f59e0b');
    return;
  }

  if (msg.type === 'INVITE') {
    pendingInvite = msg;
    $('invite-text').textContent = `${msg.fromName} ti invita nella squadra (Notte ${msg.night || 1})!`;
    $('invite-popup').style.display = 'flex';
    playFriendNotify();
    return;
  }
  if (msg.type === 'INVITE_SENT') {
    showToast(`Invito squadra inviato a ${msg.toName}!`, '#4ade80');
    return;
  }
  if (msg.type === 'INVITE_DECLINED') {
    showToast(`${msg.fromName} ha rifiutato l'invito.`, '#94a3b8');
    return;
  }
  if (msg.type === 'INVITE_ERROR' || msg.type === 'JOIN_REJECTED' || msg.type === 'HOST_LEFT') {
    showToast(msg.reason || 'Connessione interrotta.', '#ef4444');
    if (msg.type === 'HOST_LEFT' && screen !== 'lobby') returnToLobbyUI();
    return;
  }
  if (msg.type === 'LOBBY_CHAT') {
    addChatLine(msg.fromName, msg.text, false, msg.msgId || null);
    return;
  }

  // 30s Draft Sync
  if (msg.type === 'DRAFT_START') {
    openDraftScreen(msg.seconds ?? DRAFT_DURATION_SEC, msg.settings);
    return;
  }
  if (msg.type === 'DRAFT_TICK') {
    draftSeconds = msg.seconds ?? draftSeconds;
    if (Array.isArray(msg.readyCodes)) draftReadySet = new Set(msg.readyCodes);
    if (draftSeconds <= 5 && draftSeconds > 0) playDraftTick(true);
    updateDraftDisplay();
    return;
  }
  if (msg.type === 'DRAFT_READY' && isHost && draftActive) {
    if (msg.code) draftReadySet.add(msg.code);
    net.send({ type: 'DRAFT_TICK', seconds: draftSeconds, readyCodes: Array.from(draftReadySet) });
    updateDraftDisplay();
    checkAllDraftReady();
    return;
  }

  if (msg.type === 'START_GAME') {
    if (msg.settings) roomSettings = { ...roomSettings, ...msg.settings };
    runSmoothLoadingAndStart(msg.initState, false);
    return;
  }
  if (msg.type === 'SPECTATE_SYNC') {
    if (msg.settings) roomSettings = { ...roomSettings, ...msg.settings };
    runSmoothLoadingAndStart(msg.initState, true);
    return;
  }
  if (msg.type === 'RETURN_LOBBY') {
    if (msg.reason) showToast(msg.reason, '#f59e0b');
    returnToLobbyUI();
    return;
  }
  if (msg.type === 'GROUP_PROGRESS') {
    if (msg.groupKey && Array.isArray(msg.clearedNights)) {
      profile.groupCleared[msg.groupKey] = sanitizeClearedNights(msg.clearedNights);
      saveProfile();
    }
    return;
  }

  // In-game Client Messages
  if (msg.type === 'FAST_TICK') {
    applyFastTickLocal(msg);
    return;
  }
  if (msg.type === 'WORLD_SYNC') {
    applyWorldSyncLocal(msg);
    return;
  }
  if (msg.type === 'GAME_EVENT') {
    addFeed(msg.msg, msg.color || '#f5c518');
    return;
  }
  if (msg.type === 'WEAPON_FX') {
    renderWeaponFxLocal(msg);
    return;
  }
  if (msg.type === 'BLOOD_EVENT') {
    engine?.spawnBloodDecal(msg.x, 0.02, msg.z, 'floor', msg.scale || 1.0, !!msg.isOil);
    engine?.spawnImpactBurst(msg.x, msg.y || 1.2, msg.z, msg.isOil ? 0x18181b : 0xb91c1c, 16);
    return;
  }
  if (msg.type === 'FLASHBANG_FX') {
    engine?.spawnFlashbangExplosion(msg.x, msg.z);
    playFlashbangBoom();
    return;
  }
  if (msg.type === 'ROCKET_FX') {
    engine?.spawnExplosionEffect(msg.x, msg.z, 0xff5500, msg.radius || 7.6);
    playRPGExplosion();
    if (Math.hypot(localPlayer.x - msg.x, localPlayer.z - msg.z) < 15) screenShake = Math.max(screenShake, 0.8);
    return;
  }
  if (msg.type === 'EMP_FX') {
    engine?.spawnExplosionEffect(msg.x, msg.z, 0x38bdf8, msg.radius || 12);
    playEMPPulse();
    return;
  }
  if (msg.type === 'PROP_THROW_FX') {
    engine?.spawnFlyingProp(msg.propType, msg.x, msg.y, msg.z, msg.vx, msg.vy, msg.vz, 1.8, msg.id || null);
    playPropThrow();
    return;
  }
  if (msg.type === 'PROP_SHATTER_FX') {
    engine?.spawnPropShatter(msg.x, msg.y, msg.z, msg.color, msg.explosive ? 26 : 16, !!msg.explosive, msg.id || null);
    playPropShatter(msg.sound);
    return;
  }
  if (msg.type === 'CONSUMABLE_FX') {
    if (msg.code !== profile.code) playWeaponSound(msg.itemId);
    return;
  }
  if (msg.type === 'JUMPSCARE') {
    if (msg.fatal) {
      localPlayer.alive = false;
      localPlayer.downed = false;
    } else {
      localPlayer.downed = true;
    }
    triggerJumpscareLocal(msg.entityId, !!msg.fatal);
    return;
  }
  if (msg.type === 'PLAYER_HIT') {
    localPlayer.hp = msg.hp;
    bloodFlash = 1.0;
    screenShake = 0.7;
    playBloodHit();
    return;
  }
  if (msg.type === 'FRIENDLY_FIRE_HIT') {
    applyFriendlyFireHitLocal(msg);
    return;
  }
  if (msg.type === 'GIVE_BATTERY') {
    localPlayer.battery = Math.min(100, localPlayer.battery + (msg.amount || 45));
    playTone(760, 0.1, 'sine', 0.15);
    addFeed('🔋 Batteria raccolta!', '#facc15');
    return;
  }
  if (msg.type === 'GIVE_COFFEE') {
    localPlayer.speedBoostUntil = Math.max(performance.now(), localPlayer.speedBoostUntil) + (msg.ms || 8000);
    localPlayer.stamina = 100;
    playEnergyDrinkPop();
    addFeed('☕ Caffè Espresso! Scatto potenziato!', '#38bdf8');
    return;
  }
  if (msg.type === 'GIVE_AMMO') {
    refillAllLocalAmmo();
    return;
  }
  if (msg.type === 'GIVE_MEDKIT') {
    localPlayer.hp = msg.hp ?? 100;
    localPlayer.selfRevives = msg.selfRevives ?? localPlayer.selfRevives;
    playMedkitUse();
    addFeed(`🩹 Medikit raccolto! (Auto-Rianima x${localPlayer.selfRevives})`, '#4ade80');
    return;
  }
  if (msg.type === 'MATCH_END') {
    if (screen === 'game') showEndScreen(msg);
    else showToast('La partita della squadra è terminata! Ora puoi mettere Pronto.', '#4ade80');
    return;
  }

  // Host-only client commands
  if (!isHost || !hostState || hostState.status !== 'playing') return;

  if (msg.type === 'PLAYER_LEFT_MATCH') {
    const leaver = hostState.players[msg.code];
    if (leaver) {
      leaver.alive = false;
      leaver.downed = false;
      leaver.hiding = false;
      hostEmitEvent(`🚪 ${leaver.name} è tornato in Lobby.`, '#94a3b8');
      renderTeamHUD($('team-status'), hostState.players, profile.code);
    }
    return;
  }
  if (msg.type === 'SPECTATE_REQUEST') {
    net.send({
      type: 'SPECTATE_SYNC',
      targetCode: msg.code,
      initState: hostState,
      settings: roomSettings,
    });
    hostEmitEvent(`👁️ ${msg.name || msg.code} sta osservando la partita!`, '#38bdf8');
    return;
  }

  const sender = hostState.players[msg.code];
  if (!sender) return;

  if (msg.type === 'PLAYER_MOVE') {
    sender.x = msg.x;
    sender.z = msg.z;
    sender.yaw = msg.yaw;
    sender.pitch = msg.pitch || 0;
    sender.crouching = !!msg.crouching;
    sender.hiding = !!msg.hiding;
    sender.flashOn = !!msg.flashOn;
    sender.flashlight = !!msg.flashOn;
    sender.noise = msg.noise || 0;
  } else if (msg.type === 'INTERACT') {
    hostHandleInteract(msg.code, msg.kind, msg.id);
  } else if (msg.type === 'FUSE_PROGRESS') {
    hostHandleFuseProgress(msg.code, msg.fuseId, msg.amount || 0.08);
  } else if (msg.type === 'REVIVE_PLAYER') {
    hostHandleRevive(msg.code, msg.targetCode);
  } else if (msg.type === 'SELF_REVIVE') {
    hostHandleSelfRevive(msg.code);
  } else if (msg.type === 'PICKUP_PROP') {
    hostPickupOrDropProp(sender, hostState, msg.propId, hostSyncWorld);
  } else if (msg.type === 'THROW_PROP') {
    if (hostState.stats) hostState.stats.propsThrown++;
    hostThrowHeldProp({
      p: sender,
      ox: msg.ox,
      oy: msg.oy,
      oz: msg.oz,
      dx: msg.dx,
      dy: msg.dy,
      dz: msg.dz,
      gameState: hostState,
      broadcastPropThrow: hostBroadcastPropThrow,
      onSyncWorld: hostSyncWorld,
    });
  } else if (msg.type === 'WEAPON_FIRE' || msg.type === 'USE_ITEM' || msg.type === 'USE_EMP') {
    const wId = msg.type === 'USE_EMP' ? 'emp' : msg.weaponId;
    if (hostState.stats) hostState.stats.shotsFired++;
    const res = hostProcessWeaponAction({
      p: sender,
      weaponId: wId,
      ox: msg.ox ?? sender.x,
      oz: msg.oz ?? sender.z,
      dx: msg.dx ?? 0,
      dz: msg.dz ?? -1,
      now: performance.now(),
      roomSettings,
      gameState: hostState,
      isSolidAt,
      emitEvent: hostEmitEvent,
      broadcastWeaponFx: hostBroadcastWeaponFx,
      broadcastBlood: hostBroadcastBlood,
      broadcastFlashbangFx: hostBroadcastFlashbangFx,
      broadcastRocketFx: hostBroadcastRocketFx,
      broadcastEmpFx: hostBroadcastEmpFx,
      broadcastConsumableFx: hostBroadcastConsumableFx,
      sendFriendlyFireHit: hostSendFriendlyFireHit,
      onSyncWorld: hostSyncWorld,
      onTeamChanged: () => renderTeamHUD($('team-status'), hostState.players, profile.code),
    });
    if (res.koName && hostState.stats) hostState.stats.entityKOs++;
  } else if (msg.type === 'PLACE_TRAP') {
    const tid = `trap_${Date.now()}_${msg.code}`;
    hostState.traps[tid] = { id: tid, x: msg.x, z: msg.z, owner: msg.code, triggered: false };
    hostEmitEvent(`⚙️ ${sender.name} ha piazzato una Trappola Shock!`, '#facc15');
    hostSyncWorld();
  } else if (msg.type === 'DECOY_NOISE' || msg.type === 'CCTV_LURE') {
    const lured = applySoundLure(hostState.entities, msg.x, msg.z, 54, 9.5, hostState.doors);
    hostState.decoys.push({ x: msg.x, z: msg.z, born: performance.now() });
    hostEmitEvent(`🔊 ${sender.name} ha attivato un richiamo sonoro! (${lured} prof attirati)`, '#38bdf8');
    hostSyncWorld();
  } else if (msg.type === 'TAUNT_SHOUT') {
    const lured = applySoundLure(hostState.entities, sender.x, sender.z, 56, 8.5, hostState.doors);
    hostEmitEvent(`📢 ${sender.name}: "${msg.line}" (${lured} prof ti hanno sentito!)`, '#f97316');
  } else if (msg.type === 'PING_MARKER') {
    engine?.spawnPingBeacon(msg.x, msg.z, sender.name);
    hostEmitEvent(`📍 ${sender.name} ha segnalato una posizione!`, '#38bdf8');
  } else if (msg.type === 'FLASH_STUN') {
    for (const ent of hostState.entities) {
      if (ent.koTimer <= 0 && Math.hypot(ent.x - sender.x, ent.z - sender.z) < 8.5) {
        ent.stunTimer = Math.max(ent.stunTimer || 0, 2.8);
      }
    }
    hostEmitEvent(`⚡ ${sender.name} ha usato Flash Stun ravvicinato!`, '#fde047');
  }
}

// =========================================================
// MAIN 60 FPS RENDER & GAMEPLAY LOOP
// =========================================================
let prevFrameTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, Math.max(0.001, (now - prevFrameTime) / 1000));
  prevFrameTime = now;
  if (!engine) return;

  // --- LOBBY & DRAFT 3D VIEW ---
  if (screen === 'lobby' || screen === 'draft' || screen === 'login' || screen === 'splash') {
    const t = now * 0.001;
    if (lockerOpen && engine.localLobbyAvatar) {
      const av = engine.localLobbyAvatar;
      av.rotation.y = lockerAngle;
      _camTargetPos.set(av.position.x - 0.55, 1.55, av.position.z + 2.45);
      engine.camera.position.lerp(_camTargetPos, Math.min(1, dt * 6));
      engine.camera.lookAt(av.position.x + 0.15, 1.25, av.position.z);
    } else {
      const camZ = lobbyMembers.length > 4 ? 7.4 : 6.1;
      const camY = lobbyMembers.length > 4 ? 2.35 : 2.15;
      _camTargetPos.set(Math.sin(t * 0.35) * 0.45, camY, camZ);
      engine.camera.position.lerp(_camTargetPos, Math.min(1, dt * 3.5));
      engine.camera.lookAt(0, 1.25, lobbyMembers.length > 4 ? -0.2 : 0.2);
      engine.lobbyAvatarsGroup.children.forEach((av, idx) => {
        av.rotation.y = (av.userData.baseRotY || 0) + Math.sin(t * 1.1 + idx) * 0.14;
      });
    }
    engine.render();
    return;
  }

  if (screen !== 'game') {
    engine.render();
    return;
  }

  // --- IN-GAME LOOP ---
  const diffDef = GAME_DIFFICULTIES[roomSettings.difficulty] || GAME_DIFFICULTIES.normal;
  const nightDef = DIFFICULTIES.find((d) => d.night === roomSettings.night) || DIFFICULTIES[0];

  // Match clock
  const clockEl = $('match-clock');
  if (clockEl) clockEl.textContent = formatClock((now ? (Date.now() - matchStartedAt) / 1000 : 0));

  // Smooth local bleedout countdown (keeps ticking even with Adrenaline!)
  if (localPlayer.alive && localPlayer.downed && !isHost) {
    localPlayer.bleedout = Math.max(0, (localPlayer.bleedout ?? 28) - dt);
  }

  // Hitmarker hide
  if (hitmarkerUntil > 0 && now > hitmarkerUntil) {
    hitmarkerUntil = 0;
    const hm = $('hitmarker');
    if (hm) hm.style.display = 'none';
  }

  // Rapid fire (SMG & Auto Shotgun) while holding mouse button
  if (mouseDown && pointerLocked && !ingameMenuOpen && !localPlayer.heldPropId) {
    const curW = WEAPONS[activeLoadout[activeSlot]];
    if (curW && curW.rapid) fireCurrentWeaponOrThrow();
  }

  // Force crouching while physically inside any vent duct ('V') so player never clips standing up
  if (localPlayer.alive && !localPlayer.downed && !inLocker && isInsideVentBounds(localPlayer.x, localPlayer.z)) {
    localPlayer.crouching = true;
  }

  // Movement & Physics (Standing, Crouching, Crawling Downed, Spectator)
  let moving = false;
  if (localPlayer.alive && !inLocker && !tabletOpen && !ingameMenuOpen && now > jumpscareEndAt) {
    let f = 0;
    let s = 0;
    if (keysPressed['KeyW'] || keysPressed['ArrowUp']) f += 1;
    if (keysPressed['KeyS'] || keysPressed['ArrowDown']) f -= 1;
    if (keysPressed['KeyA'] || keysPressed['ArrowLeft']) s -= 1;
    if (keysPressed['KeyD'] || keysPressed['ArrowRight']) s += 1;
    const mag = Math.hypot(f, s);
    const boosted = now < localPlayer.speedBoostUntil;

    let speed = 4.55;
    if (localPlayer.downed) {
      speed = 1.45; // Slow crawl when downed!
    } else if (localPlayer.crouching) {
      speed = 2.65;
    } else if ((keysPressed['ShiftLeft'] || keysPressed['ShiftRight']) && mag > 0 && (localPlayer.stamina > 3 || boosted)) {
      speed = boosted ? 9.1 : 6.95;
      if (!boosted) localPlayer.stamina = Math.max(0, localPlayer.stamina - 22 * dt);
    } else {
      localPlayer.stamina = Math.min(100, localPlayer.stamina + (boosted ? 45 : 17) * dt);
    }
    if (boosted && !localPlayer.downed && !localPlayer.crouching) speed *= 1.15;

    if (mag > 0) {
      moving = true;
      f /= mag;
      s /= mag;
      const fx = -Math.sin(localPlayer.yaw);
      const fz = -Math.cos(localPlayer.yaw);
      const rx = Math.cos(localPlayer.yaw);
      const rz = -Math.sin(localPlayer.yaw);
      const nx = localPlayer.x + (fx * f + rx * s) * speed * dt;
      const nz = localPlayer.z + (fz * f + rz * s) * speed * dt;
      const canCrouch = localPlayer.crouching || localPlayer.downed;
      if (!isSolidAt(nx, localPlayer.z, canCrouch)) localPlayer.x = nx;
      if (!isSolidAt(localPlayer.x, nz, canCrouch)) localPlayer.z = nz;
      localPlayer.noise = localPlayer.downed ? 12 : localPlayer.crouching ? 18 : speed > 6 ? 88 : 42;
      updateZoneLabel();
    } else {
      localPlayer.noise = Math.max(0, localPlayer.noise - 60 * dt);
    }
  }

  // Battery Drain (Scaled by Difficulty & Night!)
  const chargeDist = Math.hypot(localPlayer.x - CHARGE_STATION.x, localPlayer.z - CHARGE_STATION.z);
  if (chargeDist < 2.2 && localPlayer.alive) {
    localPlayer.battery = Math.min(100, localPlayer.battery + 18 * dt);
  } else if ((localPlayer.flashOn || tabletOpen) && localPlayer.alive && !inLocker) {
    const drain = (tabletOpen ? 2.6 : 1.55) * (diffDef.batteryDrainMult || 1) * (nightDef.batteryDrainMult || 1);
    localPlayer.battery = Math.max(0, localPlayer.battery - drain * dt);
    if (localPlayer.battery <= 0) {
      localPlayer.flashOn = false;
      if (tabletOpen) {
        tabletOpen = false;
        $('tablet-overlay').style.display = 'none';
      }
    }
  }

  // Hold [E] actions (Fuse Repair, Teammate Revive, Self-Revive) & Instant [E] prompts
  const inter = findNearestInteractable({
    localPlayer,
    localCode: profile.code,
    gameKeys,
    gameDoors,
    gameFuses,
    gameProps,
    gameCoffees,
    gameBatteries,
    gameAmmos,
    gameMedkits,
    players: clientPlayers,
    inLocker,
  });
  const promptEl = $('prompt');
  if (promptEl) {
    if (inter && localPlayer.alive && !tabletOpen) {
      promptEl.style.display = 'block';
      promptEl.textContent = inter.label;
    } else {
      promptEl.style.display = 'none';
    }
  }

  const holdWrap = $('hold-bar-wrap');
  if (isHoldingE && inter && (inter.type === 'fuse' || inter.type === 'revive' || inter.type === 'self_revive')) {
    holdWrap.style.display = 'block';
    const rate = inter.type === 'self_revive' ? 0.34 : inter.type === 'revive' ? 0.42 : 0.28;
    holdProgress = Math.min(1, holdProgress + rate * dt);
    $('hold-bar-label').textContent =
      inter.type === 'self_revive'
        ? '💉 Auto-Rianimazione in corso...'
        : inter.type === 'revive'
          ? `💉 Rianimando ${inter.target.name}...`
          : `⚡ Riparando ${inter.target.name}...`;
    $('hold-bar-fill').style.width = `${Math.round(holdProgress * 100)}%`;

    if (inter.type === 'fuse') {
      if (isHost) hostHandleFuseProgress(profile.code, inter.target.id, rate * dt);
      else net.send({ type: 'FUSE_PROGRESS', fuseId: inter.target.id, amount: rate * dt });
    } else if (holdProgress >= 1) {
      holdProgress = 0;
      isHoldingE = false;
      if (inter.type === 'self_revive') {
        if (isHost) hostHandleSelfRevive(profile.code);
        else net.send({ type: 'SELF_REVIVE' });
      } else if (inter.type === 'revive') {
        if (isHost) hostHandleRevive(profile.code, inter.target.code);
        else net.send({ type: 'REVIVE_PLAYER', targetCode: inter.target.code });
      }
    }
  } else {
    holdProgress = 0;
    if (holdWrap) holdWrap.style.display = 'none';
  }

  // Smooth remote players & animatronics interpolation + Giant Zio Benni stomps!
  const lerpK = 1 - Math.exp(-14 * dt);
  for (const rm of Object.values(engine.remoteMeshes)) {
    rm.position.x += ((rm.userData.targetX ?? rm.position.x) - rm.position.x) * lerpK;
    rm.position.z += ((rm.userData.targetZ ?? rm.position.z) - rm.position.z) * lerpK;
    rm.rotation.y = rm.userData.targetYaw ?? rm.rotation.y;
    rm.position.y = rm.userData.downed ? -0.95 : rm.userData.crouching ? -0.45 : 0;
    rm.rotation.x = rm.userData.downed ? -1.15 : 0;
  }

  let closestDist = 999;
  let maxChase = 0;
  for (const ent of clientEntities) {
    const m = engine.entityMeshes[ent.id];
    if (!m) continue;
    m.position.x += (ent.x - m.position.x) * lerpK;
    m.position.z += (ent.z - m.position.z) * lerpK;
    m.rotation.y = ent.yaw || 0;
    m.position.y = ent.ko ? 0.24 : 0;
    m.rotation.x = ent.ko ? -1.48 : 0;

    const u = m.userData;
    if (u) {
      if (u.setEyesOpen) u.setEyesOpen(!!ent.eyesOpen);
      if (u.setCombatState) {
        u.setCombatState({
          chasing: ent.mode === 'CHASE',
          hitFlash: ent.hitFlash || 0,
          ko: !!ent.ko,
          trapped: ent.mode === 'TRAPPED',
          lured: ent.mode === 'LURED',
        });
      }
      const stride = ent.ko || ent.stunned ? 0 : Math.sin(now * (ent.mode === 'CHASE' ? 0.014 : 0.008));
      if (u.legL?.hip) u.legL.hip.rotation.x = stride * 0.55;
      if (u.legR?.hip) u.legR.hip.rotation.x = -stride * 0.55;
      if (u.armL?.shoulder) u.armL.shoulder.rotation.x = ent.mode === 'CHASE' ? -1.15 + stride * 0.25 : -stride * 0.35;
      if (u.armR?.shoulder) u.armR.shoulder.rotation.x = ent.mode === 'CHASE' ? -1.15 - stride * 0.25 : stride * 0.35;
      if (u.jawGroup) u.jawGroup.rotation.x = ent.mode === 'CHASE' ? 0.22 + Math.abs(Math.sin(now * 0.018)) * 0.28 : 0.04;
    }

    const d = Math.hypot(ent.x - localPlayer.x, ent.z - localPlayer.z);
    if (!ent.ko && d < closestDist) closestDist = d;
    if (ent.mode === 'CHASE' && d < 22) maxChase = Math.max(maxChase, 1 - d / 22);

    // Giant Zio Benni heavy stomps & screen shake!
    if (ent.id === 'ziobenni' && !ent.ko && !ent.stunned && d < 18 && now - lastStompAt > 680) {
      lastStompAt = now;
      const intensity = Math.max(0.15, 1 - d / 18);
      playGiantStomp(intensity);
      screenShake = Math.max(screenShake, intensity * 0.28);
    }
  }

  // Camera Positioning (Jumpscare / Spectator / Locker / First-Person)
  const specHud = $('spectator-hud');
  const downedBanner = $('downed-banner');
  if (now < jumpscareEndAt && jumpscareEntityId) {
    const jShake = (Math.random() - 0.5) * 0.25;
    engine.camera.fov = 52 + Math.sin(now * 0.08) * 10;
    engine.camera.updateProjectionMatrix();
    engine.camera.rotation.z = jShake;
  } else {
    if ($('jumpscare-hud').style.display === 'flex') {
      $('jumpscare-hud').style.display = 'none';
      engine.stopJumpscare();
    }
    if (Math.abs(engine.camera.fov - 75) > 0.5) {
      engine.camera.fov += (75 - engine.camera.fov) * Math.min(1, dt * 8);
      engine.camera.updateProjectionMatrix();
    }

    if (!localPlayer.alive) {
      // Spectator Mode
      if (specHud) specHud.style.display = 'block';
      if (downedBanner) downedBanner.style.display = 'none';
      const aliveMates = Object.values(clientPlayers).filter((p) => p.alive);
      if (aliveMates.length > 0) {
        let tgt = aliveMates.find((m) => m.code === spectatorTargetCode) || aliveMates[0];
        spectatorTargetCode = tgt.code;
        $('spectator-target-name').textContent = tgt.name;
        engine.camera.position.set(tgt.x, 2.25, tgt.z);
        engine.camera.rotation.order = 'YXZ';
        engine.camera.rotation.set(-0.22, tgt.yaw || 0, 0);
      }
    } else {
      if (specHud) specHud.style.display = 'none';
      if (downedBanner) {
        downedBanner.style.display = localPlayer.downed ? 'block' : 'none';
        if (localPlayer.downed) {
          $('bleedout-sec').textContent = String(Math.ceil(localPlayer.bleedout || 0));
          $('self-revive-prompt').textContent =
            localPlayer.selfRevives > 0
              ? `💉 TIENI PREMUTO [E] PER AUTO-RIANIMARTI (Adrenalina x${localPlayer.selfRevives})`
              : '⚠️ Nessun Kit Adrenalina — striscia verso un compagno!';
        }
      }

      if (inLocker && lockerRef) {
        const camX = lockerRef.x + Math.sin(lockerRef.ry) * 0.38;
        const camZ = lockerRef.z + Math.cos(lockerRef.ry) * 0.38;
        engine.camera.position.set(camX, 1.54, camZ);
        engine.camera.rotation.order = 'YXZ';
        engine.camera.rotation.set(localPlayer.pitch, localPlayer.yaw, 0);
      } else {
        const eyeY = localPlayer.downed ? 0.58 : localPlayer.crouching ? 1.02 : 1.66;
        const bob = moving ? Math.sin(now * 0.012) * 0.045 : 0;
        const shkX = screenShake > 0.01 ? (Math.random() - 0.5) * screenShake * 0.22 : 0;
        const shkY = screenShake > 0.01 ? (Math.random() - 0.5) * screenShake * 0.18 : 0;
        screenShake = Math.max(0, screenShake - dt * 2.2);

        engine.camera.position.set(localPlayer.x + shkX, eyeY + bob + shkY, localPlayer.z);
        engine.camera.rotation.order = 'YXZ';
        engine.camera.rotation.set(localPlayer.pitch, localPlayer.yaw, localPlayer.downed ? 0.22 : 0);
      }
    }
  }

  // Local Flashlight & Viewmodels
  const flOn = localPlayer.flashOn && localPlayer.battery > 0 && localPlayer.alive && !inLocker;
  if (engine.flashlight) {
    engine.flashlight.intensity = flOn ? (localPlayer.battery < 15 && Math.sin(now * 0.06) > 0.3 ? 16 : 95) : 0;
  }
  if (engine.flashVolCone) {
    engine.flashVolCone.visible = flOn && now > jumpscareEndAt;
  }
  const activeWId = activeLoadout[activeSlot];
  engine.setActiveWeapon(activeWId);
  engine.updateWeaponViewmodels(now, dt, {
    weaponId: activeWId,
    flashOn: flOn,
    battery: localPlayer.battery,
    hasAmmo: WEAPONS[activeWId]?.melee || (localAmmo[activeWId] || 0) > 0,
    bobX: moving ? Math.cos(now * 0.008) * 0.012 : 0,
    bobY: moving ? Math.sin(now * 0.016) * 0.012 : 0,
    visible: localPlayer.alive && !localPlayer.downed && !inLocker && !tabletOpen && now > jumpscareEndAt,
  });

  // Update HUD bars
  const danger = closestDist < 15 ? Math.max(0, Math.min(1, 1 - closestDist / 15)) : 0;
  bloodFlash = Math.max(0, bloodFlash - dt * 1.4);
  const lowHpBlood = localPlayer.alive ? Math.max(0, (45 - localPlayer.hp) / 45) * 0.55 : 0;
  $('blood-overlay').style.opacity = String(Math.min(0.88, Math.max(bloodFlash * 0.72, lowHpBlood)));
  $('danger-vignette').style.opacity = String((danger * 0.75).toFixed(2));
  $('hp-fill').style.width = `${Math.max(0, Math.min(100, localPlayer.hp))}%`;
  $('hp-txt').textContent = `${Math.round(localPlayer.hp)} HP`;
  $('self-revive-badge').textContent = `💉x${localPlayer.selfRevives}`;
  $('noise-fill').style.width = `${Math.min(100, Math.round(localPlayer.noise))}%`;
  $('noise-txt').textContent = localPlayer.noise > 65 ? 'FORTE!' : localPlayer.noise > 25 ? 'Passi' : 'Silenzio';
  $('stamina-fill').style.width = `${Math.round(localPlayer.stamina)}%`;
  $('boost-txt').textContent = now < localPlayer.speedBoostUntil ? '⚡ TURBO!' : '';
  $('battery-fill').style.width = `${Math.round(localPlayer.battery)}%`;
  const flBadge = $('flash-stealth-badge');
  if (flBadge) {
    flBadge.textContent = flOn ? 'ACCESA · VISIBILE' : 'SPENTA · NASCOSTO';
    flBadge.style.color = flOn ? '#f59e0b' : '#4ade80';
  }
  $('crouch-status').textContent = localPlayer.crouching ? 'Accovacciato' : 'In piedi';

  // Heartbeat & Horror Music
  if (danger > 0.25 && localPlayer.alive) playHeartbeat(now, danger);
  updateHorrorMusic(now, screen, gameStatus, Math.max(danger, maxChase));

  // World VFX (Vibrating Fuse Lights, Explosions, Debris, Blood, Doors)
  const allFusesFixed = Object.values(gameFuses).length > 0 && Object.values(gameFuses).every((f) => f.fixed);
  engine.updateAnimatedEffects(now, dt, {
    danger,
    sanity: localPlayer.downed ? 0.65 : 0,
    jumpscare: now < jumpscareEndAt ? 1 : 0,
    blood: Math.max(bloodFlash, lowHpBlood),
    doors: gameDoors,
    fuses: gameFuses,
    allFusesFixed,
  });

  // Minimap (Pure Fog-of-War, ZERO Animatronics! Throttled for smooth FPS on low-end PCs)
  const mmInterval = engine.qualityLevel === 'low' ? 140 : 75;
  if (!animate._lastMm || now - animate._lastMm >= mmInterval) {
    animate._lastMm = now;
    minimap.render({
      now,
      localPlayer,
      localCode: profile.code,
      players: clientPlayers,
      keys: gameKeys,
      doors: gameDoors,
      fuses: gameFuses,
      ammos: gameAmmos,
      medkits: gameMedkits,
      traps: gameTraps,
      decoys: gameDecoys,
      pings: [],
    });
  }

  // Live CCTV feed (Zero-Freeze direct WebGL pass — skips player camera render while CCTV is open!)
  if (tabletOpen && cctv) {
    cctv.renderLiveFeed(engine.renderer, engine.scene, now, danger > 0.65);
  } else {
    engine.render();
  }
}

// =========================================================
// INPUT & DOM EVENT WIRING
// =========================================================
function initInputsAndUI() {
  // Splash Screen
  $('enter-game-btn').onclick = () => {
    ensureAudio();
    const sv = $('splash-video');
    if (sv) sv.pause();
    $('splash-screen').style.display = 'none';
    if (profile.name && profile.code) {
      enterLobby();
    } else {
      screen = 'login';
      $('login-screen').style.display = 'flex';
      $('login-nick').focus();
    }
  };
  $('splash-mute-btn').onclick = () => {
    const sv = $('splash-video');
    if (!sv) return;
    sv.muted = !sv.muted;
    $('splash-mute-btn').textContent = sv.muted ? '🔇 Audio Video: OFF' : '🔊 Audio Video: ON';
  };
  $('skip-load-btn').onclick = () => {
    skipLoadingNow = true;
  };

  // Login Screen (Unique Nickname)
  $('login-save-btn').onclick = () => {
    const n = $('login-nick').value.trim().replace(/\s+/g, ' ').slice(0, 16);
    if (n.length < 2) {
      if ($('login-error')) {
        $('login-error').textContent = 'Inserisci un nickname di almeno 2 caratteri!';
        $('login-error').style.display = 'block';
      }
      return;
    }
    if ($('login-error')) $('login-error').style.display = 'none';
    profile.name = n;
    profile.code = n.toUpperCase();
    saveProfile();
    $('login-screen').style.display = 'none';
    if (net) {
      net.connect({
        code: profile.code,
        name: profile.name,
        token: profile.token,
        skin: profile.skin,
        custom: profile.custom,
        clearedNights: profile.clearedNights,
      });
      screen = 'lobby';
      $('lobby-ui').style.display = 'flex';
      $('bottom-center-lobby').style.display = 'flex';
      renderLobbyState();
    } else {
      enterLobby();
    }
  };
  $('login-nick').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') $('login-save-btn').click();
  });

  // Rename Modal (Server-validated unique nickname)
  $('change-nick-btn').onclick = () => {
    $('rename-nick-input').value = profile.name;
    if ($('rename-error')) $('rename-error').style.display = 'none';
    $('nick-modal').style.display = 'flex';
    $('rename-nick-input').focus();
  };
  $('rename-cancel-btn').onclick = () => {
    if ($('rename-error')) $('rename-error').style.display = 'none';
    $('nick-modal').style.display = 'none';
  };
  $('rename-save-btn').onclick = () => {
    const n = $('rename-nick-input').value.trim().replace(/\s+/g, ' ').slice(0, 16);
    if (n.length < 2) {
      if ($('rename-error')) {
        $('rename-error').textContent = 'Il nickname deve avere almeno 2 caratteri.';
        $('rename-error').style.display = 'block';
      }
      return;
    }
    if ($('rename-error')) $('rename-error').style.display = 'none';
    net?.send({ type: 'RENAME_NICK', name: n });
  };
  $('rename-nick-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') $('rename-save-btn').click();
  });

  // Invite link / Fullscreen / Mute
  $('copy-link-btn').onclick = async () => {
    const url = buildCurrentInviteUrl();
    const linkBox = $('invite-link-box');
    const linkInp = $('invite-link-input');
    if (linkBox && linkInp) {
      linkInp.value = url;
      linkBox.style.display = 'flex';
      linkInp.focus();
      linkInp.select();
    }
    const copied = await copyTextReliable(url);
    if (copied) {
      showToast('✓ Link invito squadra copiato! Condividilo con i tuoi amici.', '#4ade80');
    } else {
      showToast('Link stanza visibile qui sotto: seleziona e premi Ctrl+C per copiarlo!', '#38bdf8');
    }
  };
  const inviteLinkInp = $('invite-link-input');
  if (inviteLinkInp) {
    inviteLinkInp.addEventListener('click', () => inviteLinkInp.select());
  }
  const inviteLinkClose = $('invite-link-close-btn');
  if (inviteLinkClose) {
    inviteLinkClose.onclick = () => {
      if ($('invite-link-box')) $('invite-link-box').style.display = 'none';
    };
  }
  $('fullscreen-btn').onclick = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  };
  $('mute-btn').onclick = () => {
    toggleMute();
    $('mute-btn').textContent = getMuted() ? '🔇 Muto' : '🔊 Audio';
  };

  // 3D Locker Panel ("Armadietto")
  $('open-locker-btn').onclick = () => setLockerPanelOpen(!lockerOpen);
  $('close-locker-btn').onclick = () => setLockerPanelOpen(false);
  const doneLocker = $('locker-done-btn');
  if (doneLocker) {
    doneLocker.onclick = () => {
      setLockerPanelOpen(false);
      showToast('🎨 Skin e accessori salvati!', '#4ade80');
    };
  }
  $('locker-rot-slider').oninput = (e) => {
    lockerAngle = (parseFloat(e.target.value) || 0) / 100;
    if (engine) engine.setLockerPreview(lockerOpen, lockerAngle);
  };

  // Social Tabs: Amici / Richieste / Inviti / Online / Stanze
  const switchTab = (tab) => {
    activeSocialTab = tab;
    $('friends-tab').style.display = tab === 'friends' ? 'block' : 'none';
    $('requests-tab').style.display = tab === 'requests' ? 'block' : 'none';
    $('invites-tab').style.display = tab === 'invites' ? 'block' : 'none';
    $('online-tab').style.display = tab === 'online' ? 'block' : 'none';
    $('rooms-tab').style.display = tab === 'rooms' ? 'block' : 'none';
    $('tab-friends-btn').classList.toggle('active', tab === 'friends');
    $('tab-requests-btn').classList.toggle('active', tab === 'requests');
    $('tab-invites-btn').classList.toggle('active', tab === 'invites');
    $('tab-online-btn').classList.toggle('active', tab === 'online');
    $('tab-rooms-btn').classList.toggle('active', tab === 'rooms');
    if (tab === 'friends' || tab === 'requests' || tab === 'invites') {
      net?.send({ type: 'REQUEST_SOCIAL_SYNC' });
    }
    if (tab === 'online') net?.send({ type: 'LIST_ONLINE' });
    if (tab === 'rooms') net?.send({ type: 'LIST_ROOMS' });
  };
  $('tab-friends-btn').onclick = () => switchTab('friends');
  $('tab-requests-btn').onclick = () => switchTab('requests');
  $('tab-invites-btn').onclick = () => switchTab('invites');
  $('tab-online-btn').onclick = () => switchTab('online');
  $('tab-rooms-btn').onclick = () => switchTab('rooms');
  $('refresh-online-btn').onclick = () => {
    if (!net?.connected) {
      showToast('Attendi la connessione online...', '#f59e0b');
      return;
    }
    net.send({ type: 'LIST_ONLINE' });
  };
  $('refresh-rooms-btn').onclick = () => {
    if (!net?.connected) {
      showToast('Attendi la connessione online...', '#f59e0b');
      return;
    }
    net.send({ type: 'LIST_ROOMS' });
  };

  const submitJoinRoom = () => {
    const raw = $('join-room-input')?.value || '';
    const roomId = parseJoinInputValue(raw);
    if (!roomId) {
      showToast('Inserisci il nickname dell\'Host o incolla il link invito!', '#ef4444');
      return;
    }
    if (roomId === myRoomId || roomId === profile.code) {
      showToast('Sei già in questa stanza!', '#f59e0b');
      return;
    }
    if (!net?.connected) {
      showToast('Connessione online in corso, riprova tra un attimo...', '#f59e0b');
      return;
    }
    showToast(`Connessione alla squadra ${roomId}...`, '#38bdf8');
    net.send({ type: 'JOIN_ROOM', roomId });
  };
  if ($('join-room-btn')) $('join-room-btn').onclick = submitJoinRoom;
  if ($('join-room-input')) {
    $('join-room-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submitJoinRoom();
    });
  }

  const submitFriendRequest = () => {
    const nick = $('add-friend-input').value.trim().replace(/\s+/g, ' ').slice(0, 16);
    if (nick.length < 2) {
      showToast('Inserisci il nickname esatto del giocatore!', '#ef4444');
      return;
    }
    if (nick.toUpperCase() === profile.code) {
      showToast('Non puoi mandare la richiesta di amicizia a te stesso!', '#ef4444');
      return;
    }
    if (!net?.connected) {
      showToast('Connessione online in corso, riprova tra un attimo...', '#f59e0b');
      return;
    }
    const ok = net.send({ type: 'FRIEND_REQUEST', toName: nick });
    if (ok === false) {
      showToast('Impossibile inviare la richiesta: riconnessione in corso.', '#ef4444');
      return;
    }
    $('add-friend-input').value = '';
  };
  $('add-friend-btn').onclick = submitFriendRequest;
  $('add-friend-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitFriendRequest();
  });

  // Close lobby right-click context menu on click outside or Escape
  window.addEventListener('click', (e) => {
    if (!e.target.closest('#lobby-context-menu')) closeLobbyContextMenu();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeLobbyContextMenu();
  });

  // Friend Request & Invite Popups
  $('accept-friend-btn').onclick = () => {
    if (pendingFriendReq) {
      net?.send({ type: 'FRIEND_ACCEPT', fromCode: pendingFriendReq.fromCode });
      pendingFriendReq = null;
    }
    $('friend-req-popup').style.display = 'none';
  };
  $('decline-friend-btn').onclick = () => {
    if (pendingFriendReq) {
      net?.send({ type: 'FRIEND_DECLINE', fromCode: pendingFriendReq.fromCode });
      pendingFriendReq = null;
    }
    $('friend-req-popup').style.display = 'none';
  };
  $('accept-invite-btn').onclick = () => {
    if (pendingInvite) {
      net?.send({ type: 'JOIN_ROOM', roomId: pendingInvite.roomId || pendingInvite.hostCode });
      pendingInvite = null;
    }
    $('invite-popup').style.display = 'none';
  };
  $('decline-invite-btn').onclick = () => {
    if (pendingInvite) {
      net?.send({ type: 'INVITE_DECLINED', roomId: pendingInvite.roomId, toCode: pendingInvite.fromCode });
      pendingInvite = null;
    }
    $('invite-popup').style.display = 'none';
  };

  // Lobby & In-Game Squad Chat (Optimistic + Deduplicated!)
  $('chat-send-btn').onclick = () => sendSquadChatFromInput($('chat-input'));
  $('chat-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') sendSquadChatFromInput($('chat-input'));
  });
  const igChatBtn = $('ig-chat-send-btn');
  const igChatInput = $('ig-chat-input');
  if (igChatBtn) igChatBtn.onclick = () => sendSquadChatFromInput(igChatInput);
  if (igChatInput) {
    igChatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') sendSquadChatFromInput(igChatInput);
    });
  }

  // Fortnite-Style In-Game Pause/Settings Menu ([P] key & HUD button)
  const openIgBtn = $('open-ingame-menu-btn');
  if (openIgBtn) openIgBtn.onclick = () => setIngameMenuOpen(!ingameMenuOpen);
  const igResumeBtn = $('ig-resume-btn');
  if (igResumeBtn) igResumeBtn.onclick = () => setIngameMenuOpen(false);
  const igMuteBtn = $('ig-mute-btn');
  if (igMuteBtn) {
    igMuteBtn.onclick = () => {
      toggleMute();
      const muted = getMuted();
      $('mute-btn').textContent = muted ? '🔇 Muto' : '🔊 Audio';
      igMuteBtn.textContent = muted ? '🔇 Audio OFF' : '🔊 Audio ON';
    };
  }
  const igQualitySel = $('ig-quality-select');
  if (igQualitySel) {
    igQualitySel.onchange = (e) => {
      profile.quality = e.target.value;
      saveProfile();
      $('quality-select').value = profile.quality;
      engine?.setQuality(profile.quality);
      showToast(`Grafica aggiornata: ${profile.quality.toUpperCase()}`, '#38bdf8');
    };
  }
  const igFsBtn = $('ig-fullscreen-btn');
  if (igFsBtn) {
    igFsBtn.onclick = () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.().catch(() => {});
    };
  }
  const igLeaveBtn = $('ig-leave-lobby-btn');
  if (igLeaveBtn) {
    igLeaveBtn.onclick = () => {
      net?.send({ type: 'LEAVE_MATCH_TO_LOBBY' });
      returnToLobbyUI();
      showToast(
        isHost ? 'Partita conclusa: tornato in Lobby.' : 'Tornato in Lobby! I compagni restano in partita: puoi osservarli.',
        '#38bdf8'
      );
    };
  }
  const spectateMatchBtn = $('spectate-match-btn');
  if (spectateMatchBtn) {
    spectateMatchBtn.onclick = () => {
      net?.send({ type: 'SPECTATE_MATCH' });
      showToast('👁️ Connessione alla partita in modalità Spettatore...', '#38bdf8');
    };
  }

  // Room Controls
  $('leave-lobby-btn').onclick = () => net?.send({ type: 'LEAVE_ROOM' });
  $('night-select').onchange = (e) => {
    if (!isHost) return;
    const n = parseInt(e.target.value, 10) || 1;
    const check = isNightUnlockedForSquad(n, lobbyMembers, profile.groupCleared);
    if (!check.unlocked) {
      showToast(`Notte ${n} bloccata! ${check.reason}`, '#ef4444');
      renderLobbyState();
      return;
    }
    roomSettings.night = n;
    const def = DIFFICULTIES.find((d) => d.night === n);
    if (def) roomSettings.activeEntities = [...def.defaultEntities];
    net?.send({ type: 'SET_SETTINGS', ...roomSettings });
    renderLobbyState();
  };
  $('difficulty-select').onchange = (e) => {
    if (!isHost) return;
    roomSettings.difficulty = e.target.value;
    net?.send({ type: 'SET_SETTINGS', ...roomSettings });
  };
  $('ff-chk').onchange = (e) => {
    if (!isHost) return;
    roomSettings.friendlyFire = !!e.target.checked;
    net?.send({ type: 'SET_SETTINGS', ...roomSettings });
  };
  $('public-room-chk').onchange = (e) => {
    if (!isHost) return;
    roomSettings.publicRoom = !!e.target.checked;
    net?.send({ type: 'SET_SETTINGS', ...roomSettings });
  };
  $('quality-select').value = profile.quality;
  $('quality-select').onchange = (e) => {
    profile.quality = e.target.value;
    saveProfile();
    engine?.setQuality(profile.quality);
  };

  $('start-btn').onclick = () => beginHostDraft();
  $('ready-btn').onclick = () => net?.send({ type: 'TOGGLE_READY' });

  // Draft Ready Button
  $('draft-ready-btn').onclick = () => {
    if (!draftActive || draftLocalLocked) return;
    draftLocalLocked = true;
    draftReadySet.add(profile.code);
    $('draft-ready-btn').disabled = true;
    $('draft-ready-btn').textContent = '✓ EQUIPAGGIAMENTO CONFERMATO';
    playTone(760, 0.1, 'sine', 0.16);
    if (isHost) {
      net.send({ type: 'DRAFT_TICK', seconds: draftSeconds, readyCodes: Array.from(draftReadySet) });
      updateDraftDisplay();
      checkAllDraftReady();
    } else {
      net.send({ type: 'DRAFT_READY' });
      updateDraftDisplay();
    }
  };

  // End screen buttons
  $('replay-btn').onclick = () => {
    if (isHost) beginHostDraft();
  };
  $('back-lobby-btn').onclick = () => {
    if (isHost) net?.send({ type: 'RETURN_LOBBY' });
    returnToLobbyUI();
  };

  // CCTV Controls
  $('tablet-close-btn').onclick = () => {
    tabletOpen = false;
    $('tablet-overlay').style.display = 'none';
  };
  $('cctv-lure-btn').onclick = () => triggerCCTVLure();

  // Spectator Switch
  $('spectator-next-btn').onclick = () => cycleSpectatorTarget();

  // Pointer Lock & Mouse Look
  document.addEventListener('pointerlockchange', () => {
    pointerLocked = document.pointerLockElement === engine?.renderer.domElement;
    const pb = $('pause-banner');
    if (pb) pb.style.display = screen === 'game' && !pointerLocked && !tabletOpen && !ingameMenuOpen && localPlayer.alive ? 'block' : 'none';
  });

  window.addEventListener('mousemove', (e) => {
    if (screen !== 'game' || !pointerLocked || tabletOpen || ingameMenuOpen || !localPlayer.alive) return;
    if (inLocker && lockerRef) {
      const centerYaw = lockerRef.ry + Math.PI;
      const nextYaw = localPlayer.yaw - e.movementX * 0.0022;
      localPlayer.yaw = Math.max(centerYaw - 0.55, Math.min(centerYaw + 0.55, nextYaw));
      localPlayer.pitch = Math.max(-0.45, Math.min(0.45, localPlayer.pitch - e.movementY * 0.0022));
      return;
    }
    localPlayer.yaw -= e.movementX * 0.0022;
    localPlayer.pitch = Math.max(-1.15, Math.min(1.15, localPlayer.pitch - e.movementY * 0.0022));
  });

  window.addEventListener('mousedown', (e) => {
    if (screen !== 'game' || tabletOpen || ingameMenuOpen) return;
    if (e.target.closest('button') || e.target.closest('.hotbar-cube') || e.target.closest('#open-ingame-menu-btn')) return;
    if (!pointerLocked) {
      safeRequestPointerLock();
      return;
    }
    if (e.button === 0) {
      mouseDown = true;
      fireCurrentWeaponOrThrow();
    }
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) mouseDown = false;
  });

  window.addEventListener('wheel', (e) => {
    if (screen !== 'game' || !pointerLocked || tabletOpen || ingameMenuOpen) return;
    activeSlot = (activeSlot + (e.deltaY > 0 ? 1 : -1) + activeLoadout.length) % activeLoadout.length;
    refreshHotbar(performance.now());
  });

  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    if (isTyping) return;

    keysPressed[e.code] = true;
    if (screen === 'loading' && e.code === 'Space') {
      skipLoadingNow = true;
      return;
    }
    if (screen !== 'game') return;

    // [P] opens / closes Fortnite-style Pause/Settings Menu (safe from browser ESC hijack!)
    if (e.code === 'KeyP') {
      e.preventDefault();
      setIngameMenuOpen(!ingameMenuOpen);
      return;
    }
    if (ingameMenuOpen) return;

    if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3' || e.code === 'Digit4') {
      const idx = parseInt(e.code.slice(-1), 10) - 1;
      if (idx < activeLoadout.length) {
        activeSlot = idx;
        refreshHotbar(performance.now());
      }
    } else if (e.code === 'KeyF') {
      if (localPlayer.battery > 0 && !inLocker) {
        localPlayer.flashOn = !localPlayer.flashOn;
        playTone(localPlayer.flashOn ? 620 : 320, 0.04, 'square', 0.08);
      }
    } else if (e.code === 'KeyC' || e.code === 'KeyX') {
      if (!inLocker && !localPlayer.downed) {
        if (localPlayer.crouching && isInsideVentBounds(localPlayer.x, localPlayer.z)) {
          showToast('Sei dentro un condotto! Esci prima di alzarti.', '#f59e0b');
        } else {
          localPlayer.crouching = !localPlayer.crouching;
        }
      }
    } else if (e.code === 'KeyE') {
      if (!isHoldingE) {
        isHoldingE = true;
        handleInstantInteract();
      }
    } else if (e.code === 'KeyR') {
      if (tabletOpen) triggerCCTVLure();
      else if (localPlayer.heldPropId) triggerThrowHeldProp();
    } else if (e.code === 'Tab' || e.code === 'KeyM') {
      e.preventDefault();
      if (!localPlayer.alive || localPlayer.downed || inLocker) return;
      tabletOpen = !tabletOpen;
      $('tablet-overlay').style.display = tabletOpen ? 'flex' : 'none';
      if (tabletOpen) document.exitPointerLock?.();
      else safeRequestPointerLock();
    } else if (e.code === 'KeyN') {
      minimap?.toggleExpand();
    } else if (e.code === 'KeyV') {
      triggerPing();
    } else if (e.code === 'Space' && !localPlayer.alive) {
      cycleSpectatorTarget();
    }
  });

  window.addEventListener('keyup', (e) => {
    keysPressed[e.code] = false;
    if (e.code === 'KeyE') isHoldingE = false;
  });
}

function triggerCCTVLure() {
  const cam = cctv?.getActiveCamera();
  if (!cam) return;
  if (isHost && hostState) {
    const lured = applySoundLure(hostState.entities, cam.x, cam.z, 54, 9.5, hostState.doors);
    hostState.decoys.push({ x: cam.x, z: cam.z, born: performance.now() });
    hostEmitEvent(`🔊 Sirena CCTV su ${cam.name}! (${lured} prof attirati)`, '#38bdf8');
    hostSyncWorld();
  } else {
    net.send({ type: 'CCTV_LURE', x: cam.x, z: cam.z });
  }
  playDecoyAlarm();
}

function triggerPing() {
  const now = performance.now();
  if (now < pingCooldownUntil || !localPlayer.alive) return;
  pingCooldownUntil = now + 4000;
  playTone(980, 0.08, 'sine', 0.14);
  engine?.spawnPingBeacon(localPlayer.x, localPlayer.z, profile.name);
  if (!isHost) net.send({ type: 'PING_MARKER', x: localPlayer.x, z: localPlayer.z });
  else hostEmitEvent(`📍 ${profile.name} ha segnalato un punto sulla mappa!`, '#38bdf8');
}

function cycleSpectatorTarget() {
  const aliveMates = Object.values(clientPlayers).filter((p) => p.alive);
  if (aliveMates.length === 0) return;
  const idx = aliveMates.findIndex((m) => m.code === spectatorTargetCode);
  spectatorTargetCode = aliveMates[(idx + 1) % aliveMates.length].code;
}

// =========================================================
// BOOTSTRAP & NETWORK START
// =========================================================
function enterLobby() {
  screen = 'lobby';
  $('lobby-ui').style.display = 'flex';
  $('bottom-center-lobby').style.display = 'flex';
  refreshSkinAndLockerUI();
  renderSocialUI();

  if (!net) {
    net = new CalvanicoNetwork({
      onMessage: handleNetworkMessage,
      onConnectionChange: (connected, rtt, label) => {
        const st = $('net-status');
        const pb = $('ping-badge');
        if (st) {
          st.textContent = connected ? `● ${label || 'Online'}` : '● Riconnessione...';
          st.style.color = connected ? '#4ade80' : '#f59e0b';
        }
        if (pb) pb.textContent = connected && rtt != null ? `${rtt} ms` : '-- ms';
      },
    });
    net.connect({
      code: profile.code,
      name: profile.name,
      token: profile.token,
      skin: profile.skin,
      custom: profile.custom,
      clearedNights: profile.clearedNights,
    });

    // Periodic social + active directory sync (friends online status, requests, invites, online/rooms)
    setInterval(() => {
      if (screen === 'lobby' && net && net.connected) {
        net.send({ type: 'REQUEST_SOCIAL_SYNC' });
        if (activeSocialTab === 'online') net.send({ type: 'LIST_ONLINE' });
        if (activeSocialTab === 'rooms') net.send({ type: 'LIST_ROOMS' });
      }
    }, 6500);

    // Client position sender (adaptive 16-20 Hz)
    clientMoveTimer = createUnthrottledTicker(() => {
      if (screen !== 'game' || isHost || !net) return;
      net.send({
        type: 'PLAYER_MOVE',
        x: Math.round(localPlayer.x * 100) / 100,
        z: Math.round(localPlayer.z * 100) / 100,
        yaw: Math.round(localPlayer.yaw * 100) / 100,
        pitch: Math.round(localPlayer.pitch * 100) / 100,
        crouching: localPlayer.crouching,
        hiding: localPlayer.hiding,
        flashOn: localPlayer.flashOn,
        noise: Math.round(localPlayer.noise),
      });
    }, 55);
  }
  renderLobbyState();
}

async function boot() {
  initInputsAndUI();
  TEX = await createAllTextures();
  engine = new CalvanicoEngine(TEX);
  engine.setQuality(profile.quality);

  // Right-click on any 3D lobby avatar opens the friend/host context menu!
  engine.renderer.domElement.addEventListener('contextmenu', (e) => {
    if (screen !== 'lobby' || lockerOpen) return;
    e.preventDefault();
    const picked = engine.pickLobbyAvatarAt(e.clientX, e.clientY);
    if (picked && picked.code && picked.code !== profile.code) {
      const member = lobbyMembers.find((m) => m.code === picked.code);
      if (member) {
        openLobbyContextMenu(member, e.clientX, e.clientY);
        return;
      }
    }
    closeLobbyContextMenu();
  });

  minimap = new TacticalMinimap($('minimap-canvas'));
  cctv = new LiveCCTVSystem($('cctv-canvas'));
  if (screen === 'lobby') {
    engine.rebuildLobbyAvatars(lobbyMembers, profile.code);
  }
  requestAnimationFrame(animate);
}

boot();
