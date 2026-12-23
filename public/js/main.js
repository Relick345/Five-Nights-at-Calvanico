import './install_app.js';
import * as THREE from 'three';
import { applySoundLure, createEntityState, stepEntitiesAI } from './ai.js';
import { createPodiumCelebration } from './podium3d.js';
import {
  ensureAudio,
  getMuted,
  playAdminBroadcastChime,
  playAmmoPickup,
  playBatCrack,
  playBloodHit,
  playBowRelease,
  playCameraSmash,
  playCharacterCue,
  playCinematicSting,
  playCrowbarSwing,
  playDaggerSlash,
  playDamageStun,
  playDecoyAlarm,
  playDoorBreach,
  playDoorSlide,
  playDoubleBarrelBlast,
  playDraftTick,
  playEMPPulse,
  playEmoteWhoosh,
  playDanceMusic,
  playFootstep,
  playEntityFootstep,
  FOOTSTEP_NOISE_MULT,
  stopDanceMusic,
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
  playLockerBust,
  playMedkitUse,
  playPropGrab,
  playPropShatter,
  playPropThrow,
  playRPGExplosion,
  playRPGLaunch,
  playPistolShot,
  playSMGShot,
  playSelfReviveComplete,
  playShotgunBlast,
  playTaserZap,
  playTauntHorn,
  playTone,
  playTrapSnap,
  playVentDropScream,
  playVentRattle,
  setExternalLobbyMusicActive,
  stopRaceEngineAudio,
  toggleMute,
  updateHorrorMusic,
} from './audio.js';
import { VehicleGarage } from './garage.js';
import { LiveCCTVSystem } from './cctv.js';
import { HudEditorManager } from './hud_editor.js';
import { MobileTouchController, computeMobileQualityRecommendation } from './mobile_controls.js';
import { RecordWallManager } from './record_wall.js';
import { UiCustomizerManager } from './ui_customizer.js';
let uiCustomizer = null;
let hudEditor = null;
let mobileControls = null;
let lastMeasuredRttMs = 0;
let smoothedFps = 60;
import {
  BIKE_ENGINES,
  BIKE_PAINTS,
  BIKE_TIRES,
  CCTV_CAMERAS,
  CEILING_VENT_SPOTS,
  CHARGE_STATION,
  DEFAULT_ARSENAL_PRESETS,
  DEFAULT_BIKE_CONFIG,
  DEFAULT_CAR_CONFIG,
  DEFAULT_CUSTOM,
  DEFAULT_LIVERIES,
  DEFAULT_LOADOUT_CONFIG,
  DIFFICULTIES,
  DRAFT_DURATION_SEC,
  ENTITIES,
  ENTITY_ORDER,
  GAME_DIFFICULTIES,
  LOBBY_EMOTES,
  getFloorSurfaceAt,
  LOCKERS,
  MAP_COLS,
  MAP_ROWS,
  RACE_DIFFICULTIES,
  RACE_TRACKS,
  RAW_MAP,
  SURVIVAL_TIPS,
  THROWABLE_PROP_TYPES,
  TILE_SIZE,
  VANTA_AERO_KITS,
  VANTA_PAINTS,
  VANTA_POWER_TIERS,
  VANTA_WHEELS,
  WEAPONS,
  WEAPON_LIVERIES,
  ZONES,
  furnitureBlocks,
  computeBikeStats,
  computeCarStats,
  getGroupKeyFromMembers,
  getSquadColorHex,
  getTileAt,
  getTimeBasedEnding,
  isNightUnlockedForSquad,
  isVentNorthSouth,
  sanitizeBikeConfig,
  sanitizeCarConfig,
  sanitizeVehicleType,
  setActiveNightMap,
  tileCenter,
  worldToGrid,
} from './config.js';
import { CalvanicoEngine } from './engine.js';
import {
  buildDoorWalkFlags,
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
  renderArsenalPresetUI,
  renderDraftSquadStatus,
  renderDraftUI,
  renderLiveryUI,
  renderLockerUI,
  renderOnlinePlayersList,
  renderPresetMiniSummary,
  renderPublicRoomsList,
  renderRosterCards,
  renderSkinGrid,
  sanitizeArsenalPresets,
  sanitizeClearedNights,
  sanitizeCustom,
  sanitizeLiveries,
  sanitizeLoadoutConfig,
} from './lobby_ui.js';
import { TacticalMinimap } from './minimap.js';
import {
  CalvanicoNetwork,
  buildApiUrl,
  createUnthrottledTicker,
  getApiCredentialsMode,
  getOnlineServerBaseUrl,
  setOnlineServerBaseUrl,
} from './network.js';
import {
  hostPickupOrDropProp,
  hostProcessWeaponAction,
  hostStepFlyingProps,
  hostThrowHeldProp,
} from './props_combat.js';
import { CalvanicoRacingMode, buildRaceInitState } from './racing_mode.js';
import { CalvanicoRoyaleMode, buildRoyaleInitState } from './royale_mode.js';
import {
  parseRoyaleProfile,
  serializeRoyaleProfile,
  mergeRoyaleJson,
  applyRoyaleResult,
  renderRankCard,
  PickaxeLocker,
} from './royale_lobby.js';
import { createAllTextures } from './textures.js';
import { loadKit, kitNow } from './kit.js';
import { setLocalPerson } from './people.js';
import { loadSurfaces, loadFoliage } from './surfaces.js';
import { getLookSens, touchBoost, lookSettings, setLook, resetLook, LOOK_GAMES } from './look_settings.js';
import {
  acceptCloudFriendRequest,
  adminDeleteCloudUser,
  adminUpdateCloudUser,
  checkCloudNicknameAvailable,
  checkCloudUserProfileExists,
  currentFirebaseUserHasPasswordProvider,
  deleteCloudFriendship,
  deleteCloudInvite,
  ensureCloudProfile,
  ensureFirebaseEmailPasswordAccount,
  flushCloudProfileSave,
  getCurrentFirebaseIdToken,
  initFirebaseCloud,
  invalidateCloudSocialCache,
  isCloudAdminEmail,
  isFirebaseReady,
  linkFirebasePasswordToCurrentUser,
  loadCloudAdminUsers,
  loadCloudSocialGraph,
  onSlowCloud,
  PRESENCE_BEAT_MS,
  watchCloudSocial,
  loadCachedCloudSocialGraph,
  loadLocalAdminAliases,
  reloadCurrentFirebaseUser,
  renameCloudDisplayName,
  saveAdminAliases,
  onLateCloudProfile,
  scheduleCloudProfileSave,
  sendCloudFriendRequest,
  sendCloudInvite,
  sendFirebasePasswordReset,
  signInFirebaseEmailPassword,
  signInWithGoogleAccount,
  signOutGoogleAccount,
  updateCloudPresence,
  waitForInitialFirebaseAuth,
} from './firebase_cloud.js';

let adminAliases = loadLocalAdminAliases();
let cloudPresenceInterval = null;
let cloudPendingInvites = [];
const seenCloudInviteIds = new Set();
let authBootPromise = Promise.resolve();

function getAdminDisplayName(code, fallbackName) {
  if (authSession.isAdmin && code && adminAliases && adminAliases[code]) {
    return adminAliases[code];
  }
  return fallbackName || code || 'Operatore';
}

function formatLastSeen(ts) {
  if (!ts) return 'Mai registrato';
  const d = new Date(Number(ts));
  if (Number.isNaN(d.getTime())) return 'Sconosciuto';
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMin < 1) return 'Pochi secondi fa';
  if (diffMin < 60) return `${diffMin} min fa`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH} ore fa`;
  return d.toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

const STORAGE_KEY = 'fnac_calvanico_profile_v4';
const LEGACY_KEY = 'fnac_calvanico_profile_v3';
const $ = (id) => document.getElementById(id);

// =========================================================
// IN-MEMORY AUTH SESSION (NEVER store sessionToken or password in localStorage!)
// =========================================================
const authSession = {
  mode: null, // 'google' | 'local'
  accountId: '', // immutable Firebase UID or server ACC_...
  username: '',
  email: '',
  nickSlug: '',
  hasPassword: false,
  hasGoogle: false,
  googleUid: '',
  sessionToken: '', // kept strictly in JS memory (persistent HttpOnly cookie restores on reload!)
  firebaseUser: null,
  pendingGoogleSetup: null, // { user, firebaseIdToken, email, suggestedName, isNewAccount }
  isAdmin: false, // STRICTLY set from server-verified Firebase ID token only!
};

let adminModalOpen = false;
let adminAccountsCache = [];
let adminEditingCode = '';
let adminConfirmDeleteCode = '';
let adminBroadcastTimer = null;

let authFormMode = 'login'; // 'login' | 'register'
let authBusy = false;
let localProfileSaveTimer = null;
let lastLocalProfileFingerprint = '';
let serverProfileSaveTimer = null;
let lastServerProfileFingerprint = '';
let cloudSocialState = { friends: [], incomingRequests: [], outgoingRequests: [] };
let wsSocialState = { friends: [], incomingRequests: [], outgoingRequests: [], pendingInvites: [] };
let periodicSyncInterval = null;

// =========================================================
// ONLINE API HELPER & STATIC-HOST (GITHUB PAGES) PBKDF2 VAULT FALLBACK
// =========================================================
const STATIC_VAULT_KEY = 'fnac_static_accounts_v1';
const STATIC_ACTIVE_ACC_KEY = 'fnac_static_active_acc_v1';

function isStaticGithubHostWithoutBackend() {
  return !getOnlineServerBaseUrl() && (location.protocol === 'file:' || /\.github\.io$/i.test(location.hostname));
}

async function fetchAuthApi(pathname, options = {}) {
  if (isStaticGithubHostWithoutBackend()) {
    return { available: false, ok: false, status: 0, data: {} };
  }
  try {
    const res = await fetch(buildApiUrl(pathname), {
      credentials: getApiCredentialsMode(),
      ...options,
      headers: {
        'X-Requested-With': 'FNC-Auth',
        ...(options.headers || {}),
      },
    });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const isJsonApi = ct.includes('json') && res.status !== 404 && res.status !== 405;
    if (!isJsonApi) {
      return { available: false, ok: false, status: res.status, data: {} };
    }
    const data = await res.json().catch(() => ({}));
    return { available: true, ok: res.ok, status: res.status, data };
  } catch {
    return { available: false, ok: false, status: 0, data: {} };
  }
}

function normEmailClient(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || s.length > 120) return '';
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) ? s : '';
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex) {
  const out = new Uint8Array(Math.floor(hex.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function staticVaultHashPassword(password, saltHex = '') {
  const saltBytes = saltHex ? hexToBytes(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const enc = new TextEncoder();
  const keyMat = await crypto.subtle.importKey('raw', enc.encode(String(password)), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
    keyMat,
    256
  );
  return `${bytesToHex(saltBytes)}:${bytesToHex(new Uint8Array(bits))}`;
}

async function staticVaultVerifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [saltHex, expectedHex] = stored.split(':');
  if (!saltHex || !expectedHex) return false;
  const derived = await staticVaultHashPassword(password, saltHex);
  const actualHex = derived.split(':')[1] || '';
  if (actualHex.length !== expectedHex.length) return false;
  let diff = 0;
  for (let i = 0; i < actualHex.length; i++) {
    diff |= actualHex.charCodeAt(i) ^ expectedHex.charCodeAt(i);
  }
  return diff === 0;
}

function readStaticVault() {
  try {
    const raw = localStorage.getItem(STATIC_VAULT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeStaticVault(vault) {
  try {
    localStorage.setItem(STATIC_VAULT_KEY, JSON.stringify(vault || {}));
  } catch {}
}

function getStaticActiveAccountId() {
  try {
    return String(localStorage.getItem(STATIC_ACTIVE_ACC_KEY) || '').trim();
  } catch {
    return '';
  }
}

function setStaticActiveAccountId(accountId = '') {
  try {
    if (accountId) localStorage.setItem(STATIC_ACTIVE_ACC_KEY, String(accountId));
    else localStorage.removeItem(STATIC_ACTIVE_ACC_KEY);
  } catch {}
}

function findStaticAccountByIdentifier(rawIdent) {
  const vault = readStaticVault();
  const q = String(rawIdent || '').trim().toLowerCase();
  if (!q) return null;
  for (const acc of Object.values(vault)) {
    if (!acc || !acc.accountId) continue;
    if ((acc.email && acc.email.toLowerCase() === q) || (acc.username && acc.username.toLowerCase() === q)) {
      return acc;
    }
  }
  return null;
}

function findStaticAccountByGoogleOrEmail(googleUid, verifiedEmail) {
  const vault = readStaticVault();
  const em = normEmailClient(verifiedEmail);
  for (const acc of Object.values(vault)) {
    if (!acc || !acc.accountId) continue;
    if (googleUid && (acc.googleUid === googleUid || acc.accountId === googleUid)) return acc;
  }
  if (em) {
    for (const acc of Object.values(vault)) {
      if (!acc || !acc.accountId) continue;
      if ((acc.email && acc.email.toLowerCase() === em) || (acc.username && acc.username.toLowerCase() === em)) {
        return acc;
      }
    }
  }
  return null;
}

function upsertStaticVaultAccount(acc) {
  if (!acc?.accountId) return acc;
  const vault = readStaticVault();
  vault[acc.accountId] = acc;
  writeStaticVault(vault);
  return acc;
}

const EMAIL_LOGIN_OFF = 'La registrazione con email non è attiva in questo momento. Premi «Continua con Google»: entri subito.';

function formatGoogleAuthError(err) {
  const code = err?.code || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Accesso con Google annullato.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Popup bloccato dal browser: consenti i popup oppure usa Email e Password.';
  }
  if (code === 'auth/unauthorized-domain') {
    return `Dominio "${location.hostname}" non ancora autorizzato su Firebase Console → Authentication → Settings → Authorized domains. Nel frattempo puoi accedere con Email e Password!`;
  }
  if (code === 'auth/network-request-failed') {
    return 'Errore di rete durante il collegamento a Google. Riprova tra un attimo.';
  }
  return err?.message || 'Accesso con Google non riuscito.';
}

function createClientToken() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tok_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

function getProfileStorageKey(accountId = '') {
  return accountId ? `${STORAGE_KEY}_acc_${accountId}` : STORAGE_KEY;
}

function loadProfile(accountId = '') {
  try {
    const key = getProfileStorageKey(accountId);
    const raw = localStorage.getItem(key) || (!accountId ? localStorage.getItem(LEGACY_KEY) : null);
    if (raw) {
      const p = JSON.parse(raw);
      const name = String(p.name || '').trim().slice(0, 16);
      const token = String(p.token || '').trim() || createClientToken();
      const presets = sanitizeArsenalPresets(p.arsenalPresets);
      if (!Array.isArray(p.arsenalPresets) && p.loadoutCfg) {
        presets[0].loadout = sanitizeLoadoutConfig(p.loadoutCfg);
      }
      const activePresetIdx = Math.max(0, Math.min(2, parseInt(p.activePresetIdx, 10) || 0));
      const loadoutCfg = sanitizeLoadoutConfig(presets[activePresetIdx]?.loadout || p.loadoutCfg);
      return {
        name,
        code: accountId || (name ? name.toUpperCase() : ''),
        token,
        skin: p.skin || 'guard',
        custom: sanitizeCustom(p.custom),
        arsenalPresets: presets,
        activePresetIdx,
        loadoutCfg,
        liveries: sanitizeLiveries(p.liveries),
        clearedNights: sanitizeClearedNights(p.clearedNights),
        groupCleared: p.groupCleared && typeof p.groupCleared === 'object' ? p.groupCleared : {},
        carConfig: sanitizeCarConfig(p.carConfig || DEFAULT_CAR_CONFIG),
        vehicleType: sanitizeVehicleType(p.vehicleType),
        bikeConfig: sanitizeBikeConfig(p.bikeConfig || DEFAULT_BIKE_CONFIG),
        quality: ['potato', 'low', 'medium', 'high'].includes(p.quality) ? p.quality : 'high',
        lobbyMusic: p.lobbyMusic && typeof p.lobbyMusic === 'object' ? { ...p.lobbyMusic } : undefined,
        userSettings: p.userSettings && typeof p.userSettings === 'object' ? { ...p.userSettings } : undefined,
        endlessRecords: p.endlessRecords && typeof p.endlessRecords === 'object' ? { ...p.endlessRecords } : undefined,
        uiStudioJson: typeof p.uiStudioJson === 'string' ? p.uiStudioJson : undefined,
        hudConfigJson: typeof p.hudConfigJson === 'string' ? p.hudConfigJson : undefined,
        radioPrefsJson: typeof p.radioPrefsJson === 'string' ? p.radioPrefsJson : undefined,
        spotifyPrefsJson: typeof p.spotifyPrefsJson === 'string' ? p.spotifyPrefsJson : undefined,
        royaleJson: typeof p.royaleJson === 'string' ? p.royaleJson : undefined,
        extrasJson: typeof p.extrasJson === 'string' ? p.extrasJson : undefined,
        savedAt: Number(p.savedAt) || 0,
      };
    }
  } catch {}
  const defaultPresets = sanitizeArsenalPresets(DEFAULT_ARSENAL_PRESETS);
  return {
    name: '',
    code: accountId || '',
    token: createClientToken(),
    skin: 'guard',
    custom: { ...DEFAULT_CUSTOM },
    arsenalPresets: defaultPresets,
    activePresetIdx: 0,
    loadoutCfg: sanitizeLoadoutConfig(defaultPresets[0].loadout),
    liveries: { ...DEFAULT_LIVERIES },
    clearedNights: [],
    groupCleared: {},
    carConfig: sanitizeCarConfig(DEFAULT_CAR_CONFIG),
    vehicleType: 'car',
    bikeConfig: sanitizeBikeConfig(DEFAULT_BIKE_CONFIG),
    quality: 'high',
    lobbyMusic: undefined,
    userSettings: undefined,
    endlessRecords: undefined,
    uiStudioJson: undefined,
    hudConfigJson: undefined,
    radioPrefsJson: undefined,
    spotifyPrefsJson: undefined,
    royaleJson: undefined,
  };
}

let profile = loadProfile();
// Automatic-quality state (see AUTOMATIC QUALITY below)
const QUALITY_AUTO_KEY = 'fnac_quality_auto_v1';
const QUALITY_LADDER = ['potato', 'low', 'medium', 'high'];
let qualityAuto = (() => {
  try {
    return localStorage.getItem(QUALITY_AUTO_KEY) !== '0';
  } catch {
    return true;
  }
})();
let autoQ = { level: null, ceiling: 'high', lastChange: 0, frames: 0, time: 0, goodWindows: 0, ups: 0 };

function getCompactEndlessRecordsMap() {
  const localRecs = loadEndlessRecords();
  const out = {};
  for (const [k, v] of Object.entries(localRecs || {})) {
    const sec = typeof v === 'number' ? v : Number(v?.sec || 0);
    if (k && Number.isFinite(sec) && sec > 0) out[k] = Math.round(sec * 10) / 10;
  }
  if (profile.endlessRecords && typeof profile.endlessRecords === 'object') {
    for (const [k, v] of Object.entries(profile.endlessRecords)) {
      const sec = typeof v === 'number' ? v : Number(v?.sec || 0);
      if (k && Number.isFinite(sec) && sec > (out[k] || 0)) out[k] = Math.round(sec * 10) / 10;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function mergeEndlessRecordsFromCloud(remoteMap) {
  if (!remoteMap || typeof remoteMap !== 'object') return;
  const localRecs = loadEndlessRecords();
  let changed = false;
  for (const [k, v] of Object.entries(remoteMap)) {
    const sec = typeof v === 'number' ? v : Number(v?.sec || 0);
    if (!k || !Number.isFinite(sec) || sec <= 0) continue;
    const prevSec = typeof localRecs[k] === 'number' ? localRecs[k] : Number(localRecs[k]?.sec || 0);
    if (sec > prevSec) {
      localRecs[k] = {
        sec,
        wave: Math.max(1, Math.floor(sec / (ENDLESS_WAVE_MIN * 60)) + 1),
        at: Date.now(),
      };
      changed = true;
    }
  }
  if (changed) {
    try {
      localStorage.setItem(ENDLESS_RECORDS_KEY, JSON.stringify(localRecs));
    } catch {}
  }
}

function buildCurrentUserSettings() {
  const prev = profile.userSettings && typeof profile.userSettings === 'object' ? profile.userSettings : {};
  const mine = readLobbyPrefs() || {};
  const mode = mine.mode || prev.preferredMode;
  const difficulty = mine.difficulty || prev.preferredDifficulty;
  return {
    ...prev,
    qualityAuto: !!qualityAuto,
    muted: !!getMuted(),
    preferredMode: ['racing', 'royale'].includes(mode) ? mode : 'survival',
    preferredDifficulty: ['easy', 'normal', 'hard', 'nightmare'].includes(difficulty) ? difficulty : 'normal',
    preferredRaceTrack: String(mine.raceTrack || prev.preferredRaceTrack || 'calvanico_school')
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '')
      .slice(0, 32) || 'calvanico_school',
    preferredRaceLaps: Math.max(1, Math.min(10, parseInt(mine.raceLaps || prev.preferredRaceLaps || 3, 10) || 3)),
  };
}

function buildFullAccountProfilePayload() {
  const lobbyMusic = recordWall ? recordWall.getPrefs() : profile.lobbyMusic;
  const userSettings = buildCurrentUserSettings();
  const endlessRecords = getCompactEndlessRecordsMap();
  return {
    skin: profile.skin,
    custom: profile.custom,
    liveries: profile.liveries,
    activePresetIdx: profile.activePresetIdx,
    arsenalPresets: profile.arsenalPresets,
    clearedNights: profile.clearedNights,
    groupCleared: profile.groupCleared,
    carConfig: sanitizeCarConfig(profile.carConfig),
    vehicleType: sanitizeVehicleType(profile.vehicleType),
    bikeConfig: sanitizeBikeConfig(profile.bikeConfig),
    quality: ['potato', 'low', 'medium', 'high'].includes(profile.quality) ? profile.quality : 'high',
    ...(lobbyMusic ? { lobbyMusic } : {}),
    ...(userSettings ? { userSettings } : {}),
    ...(endlessRecords ? { endlessRecords } : {}),
    ...(profile.uiStudioJson ? { uiStudioJson: String(profile.uiStudioJson) } : {}),
    ...(profile.hudConfigJson ? { hudConfigJson: String(profile.hudConfigJson) } : {}),
    ...(profile.radioPrefsJson ? { radioPrefsJson: String(profile.radioPrefsJson) } : {}),
    ...(profile.spotifyPrefsJson ? { spotifyPrefsJson: String(profile.spotifyPrefsJson) } : {}),
    ...(profile.royaleJson ? { royaleJson: String(profile.royaleJson) } : {}),
    ...(profile.extrasJson ? { extrasJson: String(profile.extrasJson) } : {}),
  };
}

function scheduleServerFolderProfileSave() {
  if (!net || !net.connected || !profile.code) return;
  const payload = buildFullAccountProfilePayload();
  const fp = JSON.stringify(payload);
  if (fp === lastServerProfileFingerprint) return;
  if (serverProfileSaveTimer) clearTimeout(serverProfileSaveTimer);
  serverProfileSaveTimer = setTimeout(() => {
    serverProfileSaveTimer = null;
    if (!net || !net.connected || !profile.code) return;
    net.send({ type: 'SAVE_ACCOUNT_PROFILE', profileData: payload });
    lastServerProfileFingerprint = fp;
  }, 900);
}

function scheduleLocalAccountProfileSave() {
  if (!authSession.sessionToken) return;
  const payload = buildFullAccountProfilePayload();
  const fp = JSON.stringify(payload);
  if (fp === lastLocalProfileFingerprint) return;
  if (localProfileSaveTimer) clearTimeout(localProfileSaveTimer);
  localProfileSaveTimer = setTimeout(async () => {
    localProfileSaveTimer = null;
    if (!authSession.sessionToken) return;
    try {
      const api = await fetchAuthApi('/api/auth/profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authSession.sessionToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (api.available && api.ok) lastLocalProfileFingerprint = fp;
    } catch {}
  }, 1600);
}

// ---- Preferences kept by single modules (video playlist, sound radar, own lyrics...): they
// travel to the cloud together in one field, with the time of the last real change.
const LOBBY_PREFS_KEY = 'fnac_lobby_prefs_v1';
const EXTRA_KEYS = {
  vp: 'fnac_video_playlist_v1',
  vs: 'fnac_royale_visual_sound',
  sl: 'fnac_spotify_link_v1',
  sc: 'fnac_spotify_client_id_v1',
  lrc: 'fnac_custom_lrc_v1',
  lb: LOBBY_PREFS_KEY,
};
const EXTRAS_MAX = 32000;
let lastContentFingerprint = '';

// ---- Lobby choices (mode, night, difficulty, track, laps, professors, Royale options...)
const LOBBY_PREF_FIELDS = {
  mode: 'string', night: 'number', difficulty: 'string', friendlyFire: 'boolean', endless: 'boolean',
  publicRoom: 'boolean', activeEntities: 'list', raceTrack: 'string', raceLaps: 'number', raceDifficulty: 'string',
  raceActiveEntities: 'list', royaleTeam: 'string', royalePlayers: 'number', royaleRanked: 'boolean', royaleDifficulty: 'string',
};
let lobbyPrefsPending = false;

function pickLobbyPrefs(src) {
  const out = {};
  for (const [k, type] of Object.entries(LOBBY_PREF_FIELDS)) {
    const v = src?.[k];
    if (type === 'list') {
      if (Array.isArray(v)) out[k] = v.filter((id) => typeof id === 'string').slice(0, 5);
    } else if (typeof v === type) out[k] = v;
  }
  // The server ignores an empty survival roster, so an empty one is never worth restoring
  if (!out.activeEntities?.length) delete out.activeEntities;
  return out;
}

function readLobbyPrefs() {
  try {
    const o = JSON.parse(localStorage.getItem(LOBBY_PREFS_KEY) || 'null');
    return o && typeof o === 'object' ? pickLobbyPrefs(o) : null;
  } catch {
    return null;
  }
}

function sendRoomSettings() {
  if (isHost) {
    try {
      localStorage.setItem(LOBBY_PREFS_KEY, JSON.stringify(pickLobbyPrefs(roomSettings)));
      window.dispatchEvent(new Event('fnac-prefs-changed'));
    } catch {}
  }
  net?.send({ type: 'SET_SETTINGS', ...roomSettings });
}

// Puts the account's last choices back, only in the player's own room and only while alone in it
function restoreLobbyPrefs() {
  if (!lobbyPrefsPending || !net || !isHost || lobbyRoomState !== 'lobby' || lobbyMembers.length > 1) return;
  lobbyPrefsPending = false;
  const u = profile.userSettings || {};
  const saved = readLobbyPrefs() || pickLobbyPrefs({
    mode: u.preferredMode, difficulty: u.preferredDifficulty, raceTrack: u.preferredRaceTrack, raceLaps: u.preferredRaceLaps,
  });
  const sel = $('race-track-select');
  if (sel && saved.raceTrack && ![...sel.options].some((o) => o.value === saved.raceTrack)) delete saved.raceTrack;
  if (!Object.keys(saved).length) return;
  roomSettings = { ...roomSettings, ...saved };
  net.send({ type: 'SET_SETTINGS', ...roomSettings });
}

// These preferences live per browser. When another account signs in here, the previous one's
// values (already stored in its own profile) must not leak into the new account.
const PREFS_OWNER_KEY = 'fnac_prefs_owner_v1';
function claimDevicePrefs(accountId) {
  try {
    const owner = localStorage.getItem(PREFS_OWNER_KEY);
    if (owner && owner !== accountId) {
      for (const key of [...Object.values(EXTRA_KEYS), ENDLESS_RECORDS_KEY]) localStorage.removeItem(key);
      profile.endlessRecords = undefined;
    }
    localStorage.setItem(PREFS_OWNER_KEY, accountId);
  } catch {}
}

function collectExtras() {
  const out = {};
  for (const [k, key] of Object.entries(EXTRA_KEYS)) {
    try {
      const v = localStorage.getItem(key);
      if (v) out[k] = v;
    } catch {}
  }
  if (JSON.stringify(out).length > EXTRAS_MAX - 40) delete out.lrc;
  return out;
}

function parseExtras(json) {
  try {
    const o = JSON.parse(json || '{}');
    return o && typeof o === 'object' ? o : {};
  } catch {
    return {};
  }
}

function applyExtras(x) {
  for (const [k, key] of Object.entries(EXTRA_KEYS)) {
    if (typeof x[k] !== 'string') continue;
    try {
      localStorage.setItem(key, x[k]);
    } catch {}
  }
  recordWall?.reloadSavedExtras?.();
}

// Same settings again = no new date, so an old device that is only opened never looks "newer"
function stampProfileChange() {
  const extras = collectExtras();
  const { extrasJson, ...rest } = buildFullAccountProfilePayload();
  const fp = JSON.stringify([rest, extras]);
  if (fp !== lastContentFingerprint) {
    if (lastContentFingerprint) profile.savedAt = Date.now();
    lastContentFingerprint = fp;
  }
  profile.extrasJson = JSON.stringify({ t: profile.savedAt || 0, ...extras });
}

// JSON text, or the previous one when it does not fit: never a truncated string
function packJson(obj, max, prev) {
  try {
    const str = JSON.stringify(obj);
    return str && str.length <= max ? str : prev;
  } catch {
    return prev;
  }
}

let extrasSaveTimer = null;
window.addEventListener('fnac-prefs-changed', () => {
  clearTimeout(extrasSaveTimer);
  extrasSaveTimer = setTimeout(() => authSession.accountId && saveProfile(), 700);
});

function saveProfile() {
  setLocalPerson({ skin: profile.skin, custom: profile.custom, name: profile.name });
  if (recordWall) {
    profile.lobbyMusic = recordWall.getPrefs();
    profile.radioPrefsJson = packJson(recordWall.getRadioPrefs(), 1000, profile.radioPrefsJson);
    profile.spotifyPrefsJson = packJson(recordWall.getSpotifyPrefs(), 1000, profile.spotifyPrefsJson);
  }
  if (uiCustomizer) profile.uiStudioJson = packJson(uiCustomizer.getState(), 8000, profile.uiStudioJson);
  if (hudEditor) profile.hudConfigJson = packJson(hudEditor.getState(), 8000, profile.hudConfigJson);
  profile.userSettings = buildCurrentUserSettings();
  profile.endlessRecords = getCompactEndlessRecordsMap();
  stampProfileChange();
  try {
    // Store only non-sensitive cosmetic/settings cache (never sessionToken or credentials!)
    const safeCache = {
      name: profile.name,
      skin: profile.skin,
      custom: profile.custom,
      arsenalPresets: profile.arsenalPresets,
      activePresetIdx: profile.activePresetIdx,
      loadoutCfg: profile.loadoutCfg,
      liveries: profile.liveries,
      clearedNights: profile.clearedNights,
      groupCleared: profile.groupCleared,
      carConfig: sanitizeCarConfig(profile.carConfig),
      vehicleType: sanitizeVehicleType(profile.vehicleType),
      bikeConfig: sanitizeBikeConfig(profile.bikeConfig),
      quality: profile.quality,
      lobbyMusic: profile.lobbyMusic,
      userSettings: profile.userSettings,
      endlessRecords: profile.endlessRecords,
      uiStudioJson: profile.uiStudioJson,
      hudConfigJson: profile.hudConfigJson,
      radioPrefsJson: profile.radioPrefsJson,
      spotifyPrefsJson: profile.spotifyPrefsJson,
      royaleJson: profile.royaleJson,
      extrasJson: profile.extrasJson,
      savedAt: profile.savedAt,
      token: profile.token,
    };
    localStorage.setItem(getProfileStorageKey(authSession.accountId), JSON.stringify(safeCache));
  } catch {}
  if (authSession.firebaseUser?.uid) {
    scheduleCloudProfileSave(authSession.firebaseUser.uid, profile);
  }
  if (authSession.sessionToken) {
    scheduleLocalAccountProfileSave();
  }
  // Persist full profile (presets, liveries, nights, car/bike, UI Studio, HUD, music/radio, settings) in isolated per-account server folder
  scheduleServerFolderProfileSave();
}

function hydrateProfileFromAccount(accountId, remote) {
  claimDevicePrefs(accountId);
  const cached = loadProfile(accountId);
  if (cached.endlessRecords) mergeEndlessRecordsFromCloud(cached.endlessRecords);
  // If the last change on this device never reached the cloud, it wins over the older cloud copy.
  // Nights, records and ranks are always merged below, whichever side is newer.
  const remoteExtras = parseExtras(remote?.extrasJson);
  const localIsNewer = (cached.savedAt || 0) > (Number(remoteExtras.t) || 0);
  if (localIsNewer) {
    remote = { ...(remote || {}) };
    for (const k of [
      'skin', 'custom', 'liveries', 'arsenalPresets', 'activePresetIdx', 'carConfig', 'vehicleType', 'bikeConfig',
      'quality', 'lobbyMusic', 'userSettings', 'uiStudioJson', 'hudConfigJson', 'radioPrefsJson', 'spotifyPrefsJson',
    ]) {
      if (cached[k] !== undefined) remote[k] = cached[k];
    }
  }
  const extras = localIsNewer ? parseExtras(cached.extrasJson) : remoteExtras;
  const presets = Array.isArray(remote?.arsenalPresets) && remote.arsenalPresets.length > 0
    ? sanitizeArsenalPresets(remote.arsenalPresets)
    : cached.arsenalPresets;
  const activePresetIdx = Math.max(
    0,
    Math.min(2, typeof remote?.activePresetIdx === 'number' ? remote.activePresetIdx : cached.activePresetIdx || 0)
  );
  const mergedCleared = sanitizeClearedNights([...(cached.clearedNights || []), ...(remote?.clearedNights || [])]);
  const mergedGroupCleared = { ...(cached.groupCleared || {}) };
  if (remote?.groupCleared && typeof remote.groupCleared === 'object') {
    for (const [k, v] of Object.entries(remote.groupCleared)) {
      mergedGroupCleared[k] = sanitizeClearedNights([...(mergedGroupCleared[k] || []), ...(Array.isArray(v) ? v : [])]);
    }
  }
  if (remote?.endlessRecords && typeof remote.endlessRecords === 'object') {
    mergeEndlessRecordsFromCloud(remote.endlessRecords);
  }
  const mergedLobbyMusic =
    remote?.lobbyMusic && typeof remote.lobbyMusic === 'object'
      ? { ...remote.lobbyMusic }
      : cached.lobbyMusic;
  const mergedSettings =
    remote?.userSettings && typeof remote.userSettings === 'object'
      ? { ...(cached.userSettings || {}), ...remote.userSettings }
      : cached.userSettings;

  profile = {
    ...cached,
    code: accountId,
    name: String(remote?.displayName || remote?.name || cached.name || 'Operatore').trim().slice(0, 16),
    skin: remote?.skin || cached.skin || 'guard',
    // Merge (not replace): older cloud docs lack pants/shoes/jacket, so keep the local ones
    custom: sanitizeCustom({ ...(cached.custom || {}), ...(remote?.custom || {}) }),
    liveries: sanitizeLiveries(remote?.liveries || cached.liveries),
    arsenalPresets: presets,
    activePresetIdx,
    loadoutCfg: sanitizeLoadoutConfig(presets[activePresetIdx]?.loadout || cached.loadoutCfg),
    clearedNights: mergedCleared,
    groupCleared: mergedGroupCleared,
    carConfig: sanitizeCarConfig(remote?.carConfig || cached.carConfig || DEFAULT_CAR_CONFIG),
    vehicleType: sanitizeVehicleType(remote?.vehicleType || cached.vehicleType || 'car'),
    bikeConfig: sanitizeBikeConfig(remote?.bikeConfig || cached.bikeConfig || DEFAULT_BIKE_CONFIG),
    quality: ['potato', 'low', 'medium', 'high'].includes(remote?.quality) ? remote.quality : (cached.quality || 'high'),
    lobbyMusic: mergedLobbyMusic,
    userSettings: mergedSettings,
    endlessRecords: getCompactEndlessRecordsMap(),
    uiStudioJson: typeof remote?.uiStudioJson === 'string' && remote.uiStudioJson ? remote.uiStudioJson : cached.uiStudioJson,
    hudConfigJson: typeof remote?.hudConfigJson === 'string' && remote.hudConfigJson ? remote.hudConfigJson : cached.hudConfigJson,
    radioPrefsJson: typeof remote?.radioPrefsJson === 'string' && remote.radioPrefsJson ? remote.radioPrefsJson : cached.radioPrefsJson,
    spotifyPrefsJson: typeof remote?.spotifyPrefsJson === 'string' && remote.spotifyPrefsJson ? remote.spotifyPrefsJson : cached.spotifyPrefsJson,
    royaleJson: mergeRoyaleJson(cached.royaleJson, remote?.royaleJson, localIsNewer),
    savedAt: Math.max(cached.savedAt || 0, Number(remoteExtras.t) || 0),
  };
  applyExtras(extras);

  if (mergedSettings && typeof mergedSettings === 'object') {
    if (typeof mergedSettings.qualityAuto === 'boolean') {
      qualityAuto = mergedSettings.qualityAuto;
      try {
        localStorage.setItem(QUALITY_AUTO_KEY, qualityAuto ? '1' : '0');
      } catch {}
    }
    if (typeof mergedSettings.muted === 'boolean' && mergedSettings.muted !== getMuted()) {
      toggleMute();
      if ($('mute-btn')) $('mute-btn').textContent = getMuted() ? '🔇 Audio OFF' : '🔊 Audio ON';
      recordWall?.setMuted(getMuted());
    }
  }
  if (mergedLobbyMusic && recordWall) {
    recordWall.applyCloudPrefs(mergedLobbyMusic);
  }
  if (profile.radioPrefsJson && recordWall) {
    try {
      recordWall.applyRadioPrefs(JSON.parse(profile.radioPrefsJson));
    } catch {}
  }
  if (profile.spotifyPrefsJson && recordWall) {
    try {
      recordWall.applySpotifyPrefs(JSON.parse(profile.spotifyPrefsJson));
    } catch {}
  }
  if (profile.uiStudioJson && uiCustomizer) {
    try {
      uiCustomizer.applyExternalState(JSON.parse(profile.uiStudioJson));
    } catch {}
  }
  if (profile.hudConfigJson && hudEditor) {
    try {
      hudEditor.applyState(JSON.parse(profile.hudConfigJson), true);
    } catch {}
  }
  if (engine && profile.quality && !qualityAuto) {
    engine.setQuality(profile.quality);
  }
  if ($('quality-select') && profile.quality) {
    $('quality-select').value = qualityAuto ? 'auto' : profile.quality;
  }
  if (carConfigurator) {
    carConfigurator.setVehicleState?.({
      vehicleType: profile.vehicleType,
      carConfig: profile.carConfig,
      bikeConfig: profile.bikeConfig,
    });
  }
  activeLoadout = getLoadoutArray(profile.loadoutCfg);
  const fp = JSON.stringify(buildFullAccountProfilePayload());
  lastServerProfileFingerprint = fp;
  if (authSession.mode === 'local') {
    lastLocalProfileFingerprint = fp;
  }
  updateAccountMetaUI();
  // Write the merged result back (skipped by itself when the cloud already has it)
  lastContentFingerprint = '';
  if (authSession.accountId === accountId) {
    saveProfile();
    // Progress that never reached the cloud goes out at once, not with the next grouped save
    if (localIsNewer && authSession.firebaseUser?.uid === accountId) {
      flushCloudProfileSave(accountId, profile).catch(() => {});
    }
  }
  lobbyPrefsPending = true;
  if (screen === 'lobby') {
    restoreLobbyPrefs();
    renderLobbyState();
  }
}

// The cloud answered only later in the session: merge its copy and carry on
onLateCloudProfile((cloud) => {
  if (!authSession.firebaseUser?.uid || cloud.uid !== authSession.firebaseUser.uid) return;
  authSession.nickSlug = cloud.nickSlug || authSession.nickSlug || '';
  hydrateProfileFromAccount(authSession.accountId, cloud);
  refreshSkinAndLockerUI();
});

function updateAccountMetaUI() {
  const metaEl = $('my-account-meta');
  if (metaEl) {
    if (authSession.email) {
      const modeTag = authSession.hasGoogle && authSession.hasPassword
        ? 'Google + Password'
        : authSession.hasGoogle
        ? 'Google Cloud'
        : 'Email & Password';
      metaEl.textContent = `${modeTag} · ${authSession.email}`;
      metaEl.style.color = authSession.hasGoogle ? '#38bdf8' : '#4ade80';
    } else if (authSession.username) {
      metaEl.textContent = `@${authSession.username} · Account Unificato`;
      metaEl.style.color = '#4ade80';
    } else if (authSession.mode === 'google') {
      metaEl.textContent = 'Account Google · Cloud Sync';
      metaEl.style.color = '#38bdf8';
    } else {
      metaEl.textContent = 'Account Sicuro';
      metaEl.style.color = '#94a3b8';
    }
  }

  const gPill = $('acc-pill-google');
  if (gPill) {
    gPill.textContent = authSession.hasGoogle ? '✓ Google collegato' : 'Google non collegato';
    gPill.className = authSession.hasGoogle ? 'acc-pill ok' : 'acc-pill warn';
  }
  const pPill = $('acc-pill-pass');
  if (pPill) {
    pPill.textContent = authSession.hasPassword ? '✓ Password attiva' : 'Nessuna Password';
    pPill.className = authSession.hasPassword ? 'acc-pill ok' : 'acc-pill warn';
  }
  const setPassBtn = $('account-set-pass-btn');
  if (setPassBtn) {
    setPassBtn.textContent = authSession.hasPassword ? '🔑 Cambia Password' : '🔑 Imposta Password';
    setPassBtn.style.display = authSession.accountId ? 'block' : 'none';
  }
  const linkGoogleBtn = $('account-link-google-btn');
  if (linkGoogleBtn) {
    linkGoogleBtn.style.display =
      authSession.accountId && !authSession.hasGoogle ? 'block' : 'none';
  }

  const splashBadge = $('splash-session-badge');
  const splashName = $('splash-session-name');
  if (splashBadge && splashName) {
    if (authSession.accountId && profile.name) {
      splashName.textContent = profile.name;
      splashBadge.style.display = 'inline-flex';
    } else {
      splashBadge.style.display = 'none';
    }
  }

  // Ensure Admin button is visible whenever logged in as verified Admin email (even on GitHub Pages / P2P)
  const effectiveEmail = authSession.email || authSession.firebaseUser?.email || '';
  if (isCloudAdminEmail(effectiveEmail)) {
    authSession.isAdmin = true;
  }
  const openAdminBtn = $('open-admin-btn');
  if (openAdminBtn) {
    openAdminBtn.style.display = authSession.isAdmin ? 'inline-flex' : 'none';
  }
}

// =========================================================
// CORE STATE
// =========================================================
let screen = 'splash'; // splash | login | lobby | draft | loading | game | race | end
let isHost = true;
let isSimHost = false;
let myRoomId = '';
let lobbyRoomState = 'lobby';
let lobbyMembers = [];
let roomSettings = {
  mode: 'survival', // 'survival' | 'racing'
  night: 1,
  difficulty: 'normal',
  friendlyFire: true,
  endless: false, // ♾️ Notte Infinita: no exit, escalating waves, score = time survived
  activeEntities: ['gaudieri', 'ziobenni'],
  publicRoom: true,
  raceTrack: 'calvanico_school',
  raceLaps: 3,
  raceDifficulty: 'normal',
  raceActiveEntities: ['gaudieri', 'ziobenni'],
};
let socialState = {
  friends: [],
  incomingRequests: [],
  outgoingRequests: [],
  pendingInvites: [],
};

function applyMergedSocialState() {
  const hasCloud = Boolean(authSession.mode === 'google' || authSession.firebaseUser?.uid);
  const invMap = new Map();
  for (const inv of wsSocialState.pendingInvites || []) {
    if (inv?.roomId) invMap.set(String(inv.roomId), inv);
  }
  if (hasCloud) {
    const now = Date.now();
    cloudPendingInvites = cloudPendingInvites.filter((inv) => inv?.roomId && (!inv.ts || now - inv.ts < 15 * 60 * 1000));
    for (const inv of cloudPendingInvites) {
      if (!invMap.has(String(inv.roomId))) invMap.set(String(inv.roomId), inv);
    }
  }
  const mergedInvites = Array.from(invMap.values());

  if (!hasCloud) {
    socialState = {
      friends: Array.isArray(wsSocialState.friends) ? wsSocialState.friends : [],
      incomingRequests: Array.isArray(wsSocialState.incomingRequests) ? wsSocialState.incomingRequests : [],
      outgoingRequests: Array.isArray(wsSocialState.outgoingRequests) ? wsSocialState.outgoingRequests : [],
      pendingInvites: mergedInvites,
    };
  } else {
    // Merge persistent Firestore cloud friendships + real-time WS/P2P presence & invites
    const friendMap = new Map();
    const myCodeLow = String(profile.code || '').toLowerCase();
    for (const f of cloudSocialState.friends || []) {
      if (!f?.code || String(f.code).toLowerCase() === myCodeLow) continue;
      friendMap.set(String(f.code).toLowerCase(), { ...f });
    }
    for (const f of wsSocialState.friends || []) {
      if (!f?.code || String(f.code).toLowerCase() === myCodeLow) continue;
      const k = String(f.code).toLowerCase();
      const existing = friendMap.get(k);
      if (existing) {
        friendMap.set(k, {
          ...existing,
          name: f.online && f.name ? f.name : (existing.name || f.name),
          skin: f.skin || existing.skin,
          online: Boolean(f.online || existing.online),
          lastOnline: Math.max(Number(f.lastOnline || 0), Number(existing.lastOnline || 0)),
          inGame: !!f.inGame,
          roomId: f.roomId || existing.roomId || null,
        });
      } else {
        friendMap.set(k, { ...f });
      }
    }
    const friends = Array.from(friendMap.values()).sort(
      (a, b) => Number(b.online) - Number(a.online) || String(a.name).localeCompare(String(b.name))
    );

    const incMap = new Map();
    for (const r of cloudSocialState.incomingRequests || []) {
      const k = String(r?.fromCode || '').toLowerCase();
      if (k && !friendMap.has(k)) incMap.set(k, r);
    }
    for (const r of wsSocialState.incomingRequests || []) {
      const k = String(r?.fromCode || '').toLowerCase();
      if (k && !friendMap.has(k)) incMap.set(k, r);
    }

    const outMap = new Map();
    for (const r of cloudSocialState.outgoingRequests || []) {
      const k = String(r?.toCode || '').toLowerCase();
      if (k && !friendMap.has(k)) outMap.set(k, r);
    }
    for (const r of wsSocialState.outgoingRequests || []) {
      const k = String(r?.toCode || '').toLowerCase();
      if (k && !friendMap.has(k)) outMap.set(k, r);
    }

    socialState = {
      friends,
      incomingRequests: Array.from(incMap.values()),
      outgoingRequests: Array.from(outMap.values()),
      pendingInvites: mergedInvites,
    };
  }
  renderSocialUI();
  if (ingameMenuOpen) renderIngameMenuContent();
}

function syncCloudFriendsToServer() {
  if (!authSession.firebaseUser?.uid || !net?.connected) return;
  const list = (cloudSocialState.friends || []).map((f) => ({ code: f.code, name: f.name }));
  if (list.length > 0) {
    net.send({ type: 'SYNC_CLOUD_FRIENDS', friends: list });
  }
}

// Show the last saved friend list immediately (offline status) while Firestore loads.
function seedCloudSocialFromLocalCache(uid) {
  if (!uid || (cloudSocialState.friends || []).length > 0) return;
  const cachedGraph = loadCachedCloudSocialGraph(uid);
  if (cachedGraph) {
    cloudSocialState = cachedGraph;
    applyMergedSocialState();
  }
}

async function refreshCloudSocial(opts = false) {
  const fbUid = authSession.firebaseUser?.uid;
  if (!fbUid) return;
  try {
    cloudSocialState = await loadCloudSocialGraph(fbUid, opts);
    syncCloudFriendsToServer();
    applyMergedSocialState();
  } catch (err) {
    console.warn('[CloudSocial] refresh error:', err?.message || err);
  }
}

function parseJoinParamFromUrl() {
  try {
    const fromSearch = new URLSearchParams(window.location.search).get('join');
    if (fromSearch && fromSearch.trim()) return fromSearch.trim();
    const hash = String(window.location.hash || '').replace(/^#/, '');
    if (hash) {
      const m = hash.match(/(?:^|&|\?)join=([^&]+)/i);
      if (m && m[1]) return decodeURIComponent(m[1]).trim();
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
      return decodeURIComponent(m[1]).trim();
    } catch {
      return m[1].trim();
    }
  }
  return s.replace(/\s+/g, ' ').slice(0, 64);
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
let lobbyNavTab = 'lobby'; // lobby | locker | arsenal | liveries | garage
let activeLiverySlot = 'weapon1'; // weapon1 | weapon2 | utility | item
let activeLiveryCat = 'all';
let lockerOpen = false;
let lockerAngle = 0;
let emoteWheelOpen = false;
let optionDrawerOpen = false;
let optionDrawerMode = 'social'; // social | menu
let ingameMenuOpen = false;
let activePings = [];
const teammateMarkerPool = new Map();
const seenChatIds = new Set();
let chatSeq = 0;
let _lastLobbyDraw = 0;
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
let carConfigurator = null;
let recordWall = null;
let lastRwScreen = '';
let lastRwTab = '';
let racingMode = null;
let royaleMode = null;
let pickaxeLocker = null;

// Game State
let hostState = null;
let hostTicker = null;
let clientMoveTimer = null;
let clientPlayers = {};
let clientEntities = [];
let clientEndlessWave = 1;

// ♾️ NOTTE INFINITA records (per night + difficulty, saved on this device)
const ENDLESS_RECORDS_KEY = 'fnac_endless_records_v1';
const ENDLESS_WAVE_MIN = 1.25; // minutes per wave
function loadEndlessRecords() {
  try {
    const r = JSON.parse(localStorage.getItem(ENDLESS_RECORDS_KEY) || '{}');
    return r && typeof r === 'object' ? r : {};
  } catch {
    return {};
  }
}
function recordEndlessRun(night, difficulty, elapsedSec, wave) {
  const recs = loadEndlessRecords();
  const key = `${night}_${difficulty}`;
  const prev = recs[key] || null;
  const prevSec = typeof prev === 'number' ? prev : Number(prev?.sec || 0);
  const isNew = !prev || elapsedSec > prevSec;
  if (isNew) {
    recs[key] = { sec: elapsedSec, wave, at: Date.now() };
    try {
      localStorage.setItem(ENDLESS_RECORDS_KEY, JSON.stringify(recs));
    } catch {}
    profile.endlessRecords = getCompactEndlessRecordsMap();
    saveProfile();
    if (authSession.firebaseUser?.uid) {
      flushCloudProfileSave(authSession.firebaseUser.uid, profile).catch(() => {});
    }
  }
  return { isNew, best: isNew ? recs[key] : prev };
}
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
let gameCctv = [];
let horrorBannerTimer = null;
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
  selfRevives: 0,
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
let localMag = {};
let reloadState = {};
let meleeChargeStart = 0;
let moveVelX = 0;
let moveVelZ = 0;
let weaponCooldowns = {};
let pingCooldownUntil = 0;
let inLocker = false;
let lockerRef = null;
let preLockerPos = null;
let tabletOpen = false;
let pointerLocked = false;

function refreshHotbar(now = performance.now()) {
  renderWeaponHotbar(
    $('weapon-hotbar'),
    activeLoadout,
    activeSlot,
    localAmmo,
    weaponCooldowns,
    now,
    (idx) => {
      if (idx >= 0 && idx < activeLoadout.length) {
        activeSlot = idx;
        meleeChargeStart = 0;
        refreshHotbar(performance.now());
      }
    },
    localMag,
    reloadState
  );
}

/** "Sensibilità visuale" in the option drawer: one slider per game, for the device in use */
function buildLookSettings() {
  const box = $('look-settings');
  if (!box) return;
  const kind = mobileControls?.isMobileActive() || (!mobileControls && matchMedia('(pointer: coarse)').matches) ? 'touch' : 'mouse';
  const s = lookSettings();
  const row = (path, name, v, min, max) =>
    `<label class="ig-row look-row"><span>${name}</span><input type="range" data-look="${path}" min="${min}" max="${max}" step="5" value="${Math.round(v * 100)}"><output>${Math.round(v * 100)}%</output></label>`;
  const check = (path, name, v) => `<label class="ig-row"><span>${name}</span><input type="checkbox" data-look="${path}" ${v ? 'checked' : ''}></label>`;
  box.innerHTML =
    LOOK_GAMES.map((g) => row(`${kind}.${g.id}`, g.name, s[kind][g.id], 20, 400)).join('') +
    row('ads', 'Mentre miri', s.ads, 20, 150) +
    row('scope', 'Con il mirino', s.scope, 10, 120) +
    (kind === 'touch' ? check('boost', 'Scatto: gesto veloce, giro più ampio', s.boost) : '') +
    check('invert', 'Inverti su e giù', s.invert) +
    '<div class="ig-row"><span></span><button type="button" class="btn-dark" id="look-reset">Valori iniziali</button></div>';
  box.oninput = (e) => {
    const p = e.target.dataset.look;
    if (!p) return;
    if (e.target.type === 'checkbox') return setLook(p, e.target.checked);
    setLook(p, Number(e.target.value) / 100);
    e.target.parentElement.querySelector('output').textContent = `${e.target.value}%`;
  };
  $('look-reset').onclick = () => {
    resetLook();
    buildLookSettings();
  };
}

function safeRequestPointerLock() {
  if (mobileControls?.isMobileActive()) return;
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
let crosshairPulseTimer = null;
function pulseCrosshair() {
  const ch = $('crosshair');
  if (!ch) return;
  ch.classList.add('firing');
  clearTimeout(crosshairPulseTimer);
  crosshairPulseTimer = setTimeout(() => ch.classList.remove('firing'), 120);
}

function showToast(msg, color = '#f5c518') {
  const box = $('toast-box');
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.style.borderLeftColor = color;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => {
    el.classList.add('leaving');
    setTimeout(() => el.remove(), 240);
  }, 4000);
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
  setTimeout(() => {
    el.classList.add('leaving');
    setTimeout(() => el.remove(), 360);
  }, 5700);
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
  else if (weaponId === 'pistol') playPistolShot();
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
    const col = Math.floor(px / TILE_SIZE);
    const row = Math.floor(pz / TILE_SIZE);
    if (ch === '#') return true;
    if (ch === 'V') {
      if (!crouching) return true;
      const lx = px - (col + 0.5) * TILE_SIZE;
      const lz = pz - (row + 0.5) * TILE_SIZE;
      const isNS = isVentNorthSouth(col, row);
      if (isNS ? Math.abs(lx) > 1.18 : Math.abs(lz) > 1.18) return true;
    }
    if (ch === 'a') {
      const lx = px - (col + 0.5) * TILE_SIZE;
      const lz = pz - (row + 0.5) * TILE_SIZE;
      const isNS = isVentNorthSouth(col, row);
      // Narrow alley side masonry pillars sit at ±0.78m..±2.0m off-axis
      if (isNS ? Math.abs(lx) > 0.72 : Math.abs(lz) > 0.72) return true;
    }
    // Physical door slab collision (±0.44m along doorway normal instead of trapping inside whole 4m tile!)
    if (gameDoors) {
      for (const d of Object.values(gameDoors)) {
        if (!d || d.broken) continue;
        const isClosed = !d.unlocked || d.open === false;
        if (!isClosed) continue;
        if (d.col !== col || d.row !== row) continue;
        if (d.vertical) {
          if (Math.abs(px - d.x) < 0.44 && Math.abs(pz - d.z) < TILE_SIZE * 0.5) return true;
        } else {
          if (Math.abs(pz - d.z) < 0.44 && Math.abs(px - d.x) < TILE_SIZE * 0.5) return true;
        }
      }
    }
  }
  return false;
}

function isSameCode(a, b) {
  if (!a || !b) return false;
  return String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
}

function nudgeLocalOutOfClosedDoor(d) {
  if (!d || d.broken || (d.unlocked && d.open !== false)) return;
  const dx = localPlayer.x - d.x;
  const dz = localPlayer.z - d.z;
  if (Math.abs(dx) > 2.2 || Math.abs(dz) > 2.2) return;
  const clearDist = 0.88;
  if (d.vertical) {
    if (Math.abs(dx) < clearDist) {
      const sign = dx >= 0 ? 1 : -1;
      const nx = d.x + sign * clearDist;
      if (!isSolidAt(nx, localPlayer.z, localPlayer.crouching || localPlayer.downed)) localPlayer.x = nx;
      else if (!isSolidAt(d.x - sign * clearDist, localPlayer.z, localPlayer.crouching || localPlayer.downed)) localPlayer.x = d.x - sign * clearDist;
    }
  } else if (Math.abs(dz) < clearDist) {
    const sign = dz >= 0 ? 1 : -1;
    const nz = d.z + sign * clearDist;
    if (!isSolidAt(localPlayer.x, nz, localPlayer.crouching || localPlayer.downed)) localPlayer.z = nz;
    else if (!isSolidAt(localPlayer.x, d.z - sign * clearDist, localPlayer.crouching || localPlayer.downed)) localPlayer.z = d.z - sign * clearDist;
  }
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

function showHorrorEventBanner(text, variant = 'danger', durationMs = 3000) {
  const el = $('horror-event-banner');
  if (!el || screen !== 'game') return;
  el.textContent = text;
  el.classList.remove('hev-warn', 'hev-danger', 'hev-broken', 'hev-ambush');
  el.classList.add(`hev-${variant}`);
  el.style.display = 'block';
  clearTimeout(horrorBannerTimer);
  horrorBannerTimer = setTimeout(() => {
    if (el) el.style.display = 'none';
  }, durationMs);
}

function rebuildCCTVButtons() {
  const row = $('cctv-btn-row');
  if (!row || !cctv) return;
  row.innerHTML = '';
  CCTV_CAMERAS.forEach((cam, idx) => {
    const st = gameCctv[idx] || {};
    const b = document.createElement('button');
    let cls = 'cctv-btn' + (idx === cctv.activeCamIndex ? ' active' : '');
    if (st.broken) cls += ' cam-broken';
    else if ((st.lureUses || 0) >= 1) cls += ' cam-suspicious';
    b.className = cls;
    const prefix = st.broken ? '✖ ' : (st.lureUses || 0) >= 1 ? '⚠ ' : '';
    b.textContent = `${prefix}${cam.name.split(' ')[0]}`;
    b.title = st.broken ? `${cam.name} — DISTRUTTA` : cam.name;
    b.onclick = () => {
      cctv.setCamera(idx);
      rebuildCCTVButtons();
      playTone(st.broken ? 140 : 640, 0.05, 'square', 0.09);
    };
    row.appendChild(b);
  });
  const activeSt = gameCctv[cctv.activeCamIndex] || {};
  const lureBtn = $('cctv-lure-btn');
  if (lureBtn) {
    lureBtn.disabled = !!activeSt.broken;
    lureBtn.style.opacity = activeSt.broken ? '0.45' : '1';
    lureBtn.textContent = activeSt.broken
      ? '💥 TELECAMERA DISTRUTTA — SEGNALE ASSENTE'
      : (activeSt.lureUses || 0) >= 1
        ? '⚠️ Sirena Allarme [R] (PERICOLO: 100% Batteria · Tutti arrivano!)'
        : '🔊 Sirena Allarme [R] (Consuma 100% Batteria)';
  }
}

// =========================================================
// LOBBY TOP NAV, LOCKER, ARSENAL PRESETS, LIVERIES & DRAWER
// =========================================================
function getActivePreset() {
  profile.arsenalPresets = sanitizeArsenalPresets(profile.arsenalPresets);
  profile.activePresetIdx = Math.max(0, Math.min(2, profile.activePresetIdx || 0));
  return profile.arsenalPresets[profile.activePresetIdx];
}

/** livery the player gave to a weapon found in Royale: the same gun first, then its family */
function royaleLivery(id) {
  const L = profile.liveries || {};
  const own = { pump: 'shotgun', rocket: 'rpg' }[id] || id;
  for (const slot of ['weapon1', 'weapon2', 'utility', 'item']) {
    if (getSlotWeaponIdFromLoadout(profile.loadoutCfg, slot) === own) return L[slot] && L[slot] !== 'default' ? L[slot] : null;
  }
  const light = ['pistol', 'smg', 'taser', 'tactical', 'bow'];
  const melee = ['dagger', 'knuckles', 'bat', 'crowbar'];
  const l = L[melee.includes(id) ? 'utility' : light.includes(id) ? 'weapon2' : 'weapon1'];
  return l && l !== 'default' ? l : null;
}

function getSlotWeaponIdFromLoadout(loadoutCfg, slotKey) {
  const cfg = sanitizeLoadoutConfig(loadoutCfg);
  if (slotKey === 'weapon1') return cfg.weapons[0];
  if (slotKey === 'weapon2') return cfg.weapons[1];
  if (slotKey === 'utility') return cfg.utility;
  return cfg.item;
}

function refreshLobbyPresetSummary() {
  const preset = getActivePreset();
  profile.loadoutCfg = sanitizeLoadoutConfig(preset.loadout);
  renderPresetMiniSummary($('lobby-preset-summary'), preset, profile.liveries);
}

function applyInstantLocalLockerAvatar() {
  const myCodeLow = String(profile.code || '').trim().toLowerCase();
  let me = null;
  if (Array.isArray(lobbyMembers) && lobbyMembers.length > 0) {
    me = lobbyMembers.find((m) => String(m.code || '').trim().toLowerCase() === myCodeLow) || lobbyMembers[0];
    if (me) {
      me.skin = profile.skin;
      me.custom = { ...profile.custom };
    }
  }
  const avatarMember = me || {
    code: profile.code,
    name: profile.name || 'Operatore',
    skin: profile.skin,
    custom: { ...profile.custom },
    ready: false,
    isHost: true,
    inMatch: false,
  };
  if (engine && typeof engine.updateSingleLobbyAvatar === 'function') {
    engine.updateSingleLobbyAvatar(avatarMember);
  } else if (engine && typeof engine.rebuildLobbyAvatars === 'function') {
    engine.rebuildLobbyAvatars(lobbyMembers.length ? lobbyMembers : [avatarMember], profile.code);
  }
}

function refreshSkinAndLockerUI() {
  if ($('skin-selector')) {
    renderSkinGrid($('skin-selector'), profile.skin, (skinId) => {
      profile.skin = skinId;
      applyInstantLocalLockerAvatar();
      refreshSkinAndLockerUI();
      saveProfile();
      net?.send({ type: 'CHANGE_SKIN', skin: profile.skin, custom: profile.custom });
      playTone(520, 0.06, 'sine', 0.1);
    });
  }
  renderLockerUI({
    skinsEl: $('locker-skins'),
    hatsEl: $('locker-hats'),
    glassesEl: $('locker-glasses'),
    backsEl: $('locker-backs'),
    pantsEl: $('locker-pants'),
    shoesEl: $('locker-shoes'),
    jacketsEl: $('locker-jackets'),
    aurasEl: $('locker-aura-grid'),
    colorsEl: $('locker-colors'),
    profile,
    onSelectSkin: (skinId) => {
      profile.skin = skinId;
      applyInstantLocalLockerAvatar();
      refreshSkinAndLockerUI();
      saveProfile();
      net?.send({ type: 'CHANGE_SKIN', skin: profile.skin, custom: profile.custom });
      playTone(540, 0.06, 'sine', 0.1);
    },
    onSelectCustom: (newCustom) => {
      profile.custom = sanitizeCustom(newCustom);
      applyInstantLocalLockerAvatar();
      refreshSkinAndLockerUI();
      saveProfile();
      net?.send({ type: 'CHANGE_SKIN', skin: profile.skin, custom: profile.custom });
      playTone(680, 0.06, 'triangle', 0.1);
    },
  });
}

function refreshArsenalUI() {
  const preset = getActivePreset();
  profile.loadoutCfg = sanitizeLoadoutConfig(preset.loadout);
  renderArsenalPresetUI({
    presetTabsEl: $('arsenal-preset-tabs'),
    presetNameInputEl: $('arsenal-preset-name'),
    equippedBarEl: $('arsenal-equipped-bar'),
    weaponsGridEl: $('arsenal-weapons-grid'),
    utilityGridEl: $('arsenal-utility-grid'),
    itemGridEl: $('arsenal-item-grid'),
    weaponsCountEl: $('arsenal-weapons-count'),
    utilityCountEl: $('arsenal-utility-count'),
    itemCountEl: $('arsenal-item-count'),
    presets: profile.arsenalPresets,
    activePresetIdx: profile.activePresetIdx,
    roomSettings,
    onSelectPreset: (idx) => {
      profile.activePresetIdx = Math.max(0, Math.min(2, idx));
      profile.loadoutCfg = sanitizeLoadoutConfig(getActivePreset().loadout);
      saveProfile();
      playTone(620, 0.05, 'sine', 0.1);
      refreshArsenalUI();
      refreshLobbyPresetSummary();
    },
    onToggleWeapon: (id) => {
      const p = getActivePreset();
      const w = [...p.loadout.weapons];
      const idx = w.indexOf(id);
      if (idx !== -1) {
        if (w.length <= 1) return;
        w.splice(idx, 1);
      } else {
        if (w.length >= 2) w.shift();
        w.push(id);
      }
      p.loadout = sanitizeLoadoutConfig({ ...p.loadout, weapons: w });
      profile.loadoutCfg = sanitizeLoadoutConfig(p.loadout);
      saveProfile();
      playTone(560, 0.05, 'triangle', 0.1);
      refreshArsenalUI();
      refreshLobbyPresetSummary();
    },
    onSelectUtility: (id) => {
      const p = getActivePreset();
      p.loadout = sanitizeLoadoutConfig({ ...p.loadout, utility: id });
      profile.loadoutCfg = sanitizeLoadoutConfig(p.loadout);
      saveProfile();
      playTone(640, 0.05, 'triangle', 0.1);
      refreshArsenalUI();
      refreshLobbyPresetSummary();
    },
    onSelectItem: (id) => {
      const p = getActivePreset();
      p.loadout = sanitizeLoadoutConfig({ ...p.loadout, item: id });
      profile.loadoutCfg = sanitizeLoadoutConfig(p.loadout);
      saveProfile();
      playTone(700, 0.05, 'triangle', 0.1);
      refreshArsenalUI();
      refreshLobbyPresetSummary();
    },
  });
}

function refreshLiveriesUI() {
  const preset = getActivePreset();
  profile.loadoutCfg = sanitizeLoadoutConfig(preset.loadout);
  profile.liveries = sanitizeLiveries(profile.liveries);
  const wId = getSlotWeaponIdFromLoadout(profile.loadoutCfg, activeLiverySlot);
  const livId = profile.liveries[activeLiverySlot] || 'default';
  if (engine && lobbyNavTab === 'liveries') {
    engine.setLiveryPreviewWeapon(wId, livId);
  }
  renderLiveryUI({
    slotTabsEl: $('livery-slot-tabs'),
    catTabsEl: $('livery-cat-tabs'),
    gridEl: $('livery-grid'),
    weaponBannerEl: $('livery-active-weapon-label'),
    activeSlot: activeLiverySlot,
    activeCategory: activeLiveryCat,
    loadoutCfg: profile.loadoutCfg,
    liveries: profile.liveries,
    onSelectSlot: (slot) => {
      activeLiverySlot = slot;
      playTone(580, 0.05, 'sine', 0.1);
      refreshLiveriesUI();
    },
    onSelectCategory: (cat) => {
      activeLiveryCat = cat;
      playTone(520, 0.04, 'sine', 0.08);
      refreshLiveriesUI();
    },
    onSelectLivery: (newLivId) => {
      profile.liveries[activeLiverySlot] = newLivId;
      profile.liveries = sanitizeLiveries(profile.liveries);
      saveProfile();
      playTone(720, 0.06, 'triangle', 0.11);
      refreshLiveriesUI();
      refreshLobbyPresetSummary();
    },
  });
}

function renderVantaLobbySummary() {
  const isBike = sanitizeVehicleType(profile.vehicleType) === 'bike';
  const titleEl = $('vanta-lobby-card')?.querySelector('h3 span');
  if (titleEl) {
    titleEl.textContent = isBike ? 'La tua Superbike GP' : 'La tua Auto GP';
  }
  if (isBike) {
    const bCfg = sanitizeBikeConfig(profile.bikeConfig);
    const stats = computeBikeStats(bCfg);
    const paint = BIKE_PAINTS.find((p) => p.id === bCfg.paint) || BIKE_PAINTS[0];
    const eng = BIKE_ENGINES.find((e) => e.id === bCfg.engine) || BIKE_ENGINES[0];
    const tire = BIKE_TIRES.find((t) => t.id === bCfg.tires) || BIKE_TIRES[0];
    const sw = $('vanta-lobby-swatch');
    if (sw) sw.style.background = paint.swatch;
    if ($('vanta-lobby-spec')) {
      $('vanta-lobby-spec').textContent = `${paint.name} · ${eng.name} · ${tire.name}`;
    }
    if ($('vanta-lobby-stats')) {
      $('vanta-lobby-stats').innerHTML = `
        <div class="vanta-mini-stat"><div class="v">${stats.maxSpeedKmh}</div><div class="l">KM/H</div></div>
        <div class="vanta-mini-stat"><div class="v">${Math.round(stats.accel * 10)}</div><div class="l">SCATTO</div></div>
        <div class="vanta-mini-stat"><div class="v">${Math.round(stats.grip * 100)}</div><div class="l">GRIP</div></div>
        <div class="vanta-mini-stat"><div class="v">${Math.round(stats.drift * 100)}</div><div class="l">DRIFT</div></div>
      `;
    }
    return;
  }

  const cfg = sanitizeCarConfig(profile.carConfig);
  const stats = computeCarStats(cfg);
  const paint = VANTA_PAINTS.find((p) => p.id === cfg.paint) || VANTA_PAINTS[0];
  const wheel = VANTA_WHEELS.find((w) => w.id === cfg.wheel) || VANTA_WHEELS[0];
  const power = VANTA_POWER_TIERS.find((p) => p.id === cfg.power) || VANTA_POWER_TIERS[0];
  const aero = VANTA_AERO_KITS.find((a) => a.id === cfg.aero) || VANTA_AERO_KITS[0];

  const sw = $('vanta-lobby-swatch');
  if (sw) sw.style.background = paint.swatch;
  if ($('vanta-lobby-spec')) {
    $('vanta-lobby-spec').textContent = `${paint.name} · ${wheel.name} · ${power.name} · ${aero.name}`;
  }
  if ($('vanta-lobby-stats')) {
    $('vanta-lobby-stats').innerHTML = `
      <div class="vanta-mini-stat"><div class="v">${stats.maxSpeedKmh}</div><div class="l">KM/H</div></div>
      <div class="vanta-mini-stat"><div class="v">${Math.round(stats.accel * 10)}</div><div class="l">SCATTO</div></div>
      <div class="vanta-mini-stat"><div class="v">${Math.round(stats.grip * 100)}</div><div class="l">GRIP</div></div>
      <div class="vanta-mini-stat"><div class="v">${Math.round(stats.drift * 100)}</div><div class="l">DRIFT</div></div>
    `;
  }
}

function getEmoteStickSvg(emoteId) {
  const cls = `em-anim-${emoteId}`;
  return `
    <div class="ew-mini-stage">
      <svg class="ew-fig ${cls}" viewBox="0 0 42 42" aria-hidden="true">
        <g class="ew-body">
          <circle cx="21" cy="10" r="4.2"/>
          <line x1="21" y1="14.5" x2="21" y2="27.5"/>
          <line class="ew-arm-l" x1="21" y1="18.5" x2="12" y2="24.5"/>
          <line class="ew-arm-r" x1="21" y1="18.5" x2="30" y2="24.5"/>
          <line class="ew-leg-l" x1="21" y1="27.5" x2="15" y2="38"/>
          <line class="ew-leg-r" x1="21" y1="27.5" x2="27" y2="38"/>
        </g>
      </svg>
    </div>
  `;
}

let lastOwnDanceUntil = 0;
function triggerLobbyEmoteChoice(emoteId) {
  if (screen !== 'lobby') return;
  const em = LOBBY_EMOTES.find((x) => x.id === emoteId);
  if (!em) return;
  engine?.triggerLobbyEmote(profile.code, em.id);
  net?.send({ type: 'LOBBY_EMOTE', emoteId: em.id });
  playEmoteWhoosh();
  const dur = em.duration || 4;
  if (em.music) {
    recordWall?.pauseForDance(dur);
    playDanceMusic(em.music, dur, 1);
  }
  lastOwnDanceUntil = performance.now() + dur * 1000;
  setEmoteWheelOpen(false);
}

function buildEmoteWheel() {
  const ring = $('emote-wheel-slices');
  if (!ring) return;
  ring.innerHTML = '';
  const total = LOBBY_EMOTES.length;
  const radiusPct = 40.5;

  LOBBY_EMOTES.forEach((em, idx) => {
    const angle = (idx / total) * Math.PI * 2 - Math.PI / 2;
    const xPct = 50 + Math.cos(angle) * radiusPct;
    const yPct = 50 + Math.sin(angle) * radiusPct;
    const keyLabel = idx < 9 ? String(idx + 1) : idx === 9 ? '0' : '·';
    const shortLabel = em.short || em.name || em.id;
    const fullLabel = em.name || shortLabel;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ew-slice';
    btn.style.left = `${xPct}%`;
    btn.style.top = `${yPct}%`;
    btn.innerHTML = `
      <span class="ew-slice-num">${keyLabel}</span>
      ${getEmoteStickSvg(em.id)}
      <span class="ew-slice-label">${escapeHtml(shortLabel)}</span>
    `;
    btn.onmouseenter = () => {
      if ($('ew-center-title')) $('ew-center-title').textContent = `${em.icon || '🕺'} ${fullLabel}`;
      if ($('ew-center-desc')) $('ew-center-desc').textContent = em.desc || 'Clicca per ballare';
    };
    btn.onclick = () => triggerLobbyEmoteChoice(em.id);
    ring.appendChild(btn);
  });
}

function setEmoteWheelOpen(open) {
  const canOpen = screen === 'lobby' && lobbyNavTab === 'lobby' && !optionDrawerOpen && !adminModalOpen && (!carConfigurator || !carConfigurator.isOpen) && (!recordWall || !recordWall.isOpen);
  emoteWheelOpen = !!open && canOpen;
  const overlay = $('emote-wheel-overlay');
  if (overlay) {
    overlay.style.display = emoteWheelOpen ? 'flex' : 'none';
    overlay.setAttribute('aria-hidden', emoteWheelOpen ? 'false' : 'true');
  }
  if (emoteWheelOpen) {
    playEmoteWhoosh();
    if ($('ew-center-title')) $('ew-center-title').textContent = 'SCEGLI BALLETTO';
    if ($('ew-center-desc')) $('ew-center-desc').textContent = 'Premi [1-9 / 0] o clicca uno slot · [E] chiude';
  }
}

// =========================================================
// VERIFIED ADMIN PANEL & GLOBAL BROADCAST BANNER
// =========================================================
function showAdminBroadcastBanner(text, fromName = 'Amministratore') {
  const banner = $('admin-broadcast-banner');
  const senderEl = $('admin-broadcast-sender');
  const textEl = $('admin-broadcast-text');
  if (!banner || !textEl) return;
  if (senderEl) senderEl.textContent = `📢 ANNUNCIO ADMIN · ${String(fromName || 'Admin').toUpperCase()}`;
  textEl.textContent = String(text || '');
  banner.style.display = 'block';
  playAdminBroadcastChime();
  addChatLine(`👑 ADMIN (${fromName})`, text, true);
  if (screen === 'game') addFeed(`📢 ADMIN: ${text}`, '#fde047');
  if (screen === 'race') addRaceFeed(`📢 ADMIN: ${text}`, '#fde047');
  if (adminBroadcastTimer) clearTimeout(adminBroadcastTimer);
  adminBroadcastTimer = setTimeout(() => {
    banner.style.display = 'none';
    adminBroadcastTimer = null;
  }, 8500);
}

async function refreshAdminAccountsList(force = false) {
  if (!authSession.isAdmin) return;
  net?.send({ type: 'ADMIN_LIST_ACCOUNTS' });
  try {
    const cloudUsers = await loadCloudAdminUsers(force);
    if (Array.isArray(cloudUsers) && cloudUsers.length > 0) {
      const merged = new Map();
      for (const a of cloudUsers) {
        merged.set(String(a.code || a.uid).toLowerCase(), { ...a });
      }
      for (const a of adminAccountsCache || []) {
        const k = String(a.code || a.uid || '').toLowerCase();
        if (!k) continue;
        const prev = merged.get(k);
        if (prev) {
          merged.set(k, {
            ...prev,
            ...a,
            email: a.email || prev.email || '',
            lastOnline: Math.max(Number(a.lastSeenAt || a.lastOnline || 0), Number(prev.lastOnline || 0)),
            online: Boolean(a.online || prev.online),
          });
        } else {
          merged.set(k, { ...a });
        }
      }
      adminAccountsCache = Array.from(merged.values()).sort(
        (a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0) || (b.lastOnline || b.lastSeenAt || 0) - (a.lastOnline || a.lastSeenAt || 0)
      );
      renderAdminAccountsList();
    }
  } catch (err) {
    console.warn('[Admin] Cloud user list failed:', err?.message || err);
  }
}

function setAdminModalOpen(open) {
  if (open && !authSession.isAdmin) {
    showToast('Accesso negato: pannello riservato all\'amministratore verificato.', '#ef4444');
    return;
  }
  adminModalOpen = !!open;
  const modal = $('admin-panel-modal');
  if (modal) modal.style.display = adminModalOpen ? 'flex' : 'none';
  if (adminModalOpen) {
    setEmoteWheelOpen(false);
    adminEditingCode = '';
    adminConfirmDeleteCode = '';
    if ($('admin-edit-box')) $('admin-edit-box').style.display = 'none';
    refreshAdminAccountsList();
  }
}

function openAdminAccountEditor(acc) {
  if (!acc || !authSession.isAdmin) return;
  adminEditingCode = acc.code;
  const box = $('admin-edit-box');
  if (!box) return;
  box.style.display = 'block';
  if ($('admin-edit-title')) $('admin-edit-title').textContent = `MODIFICA PROFILO: ${acc.name} (${acc.code})`;
  if ($('admin-edit-name')) $('admin-edit-name').value = acc.name || '';
  if ($('admin-edit-skin')) $('admin-edit-skin').value = acc.skin || 'guard';
  if ($('admin-edit-paint')) $('admin-edit-paint').value = acc.carConfig?.paint || 'crimson';
  const clearedSet = new Set(Array.isArray(acc.clearedNights) ? acc.clearedNights : []);
  document.querySelectorAll('.admin-night-chk').forEach((chk) => {
    chk.checked = clearedSet.has(parseInt(chk.value, 10));
  });
}

function renderAdminAccountsList() {
  const listEl = $('admin-accounts-list');
  const statsEl = $('admin-stats-bar');
  if (!listEl) return;
  const q = String($('admin-search-input')?.value || '').trim().toLowerCase();
  const onlineTotal = adminAccountsCache.filter((a) => a.online).length;
  if (statsEl) {
    statsEl.textContent = `ONLINE ORA: ${onlineTotal} · ACCOUNT REGISTRATI: ${adminAccountsCache.length}`;
  }

  const filtered = adminAccountsCache.filter((a) => {
    if (!q) return true;
    const alias = String(adminAliases[a.code] || '').toLowerCase();
    return (
      String(a.name || '').toLowerCase().includes(q) ||
      alias.includes(q) ||
      String(a.email || '').toLowerCase().includes(q) ||
      String(a.code || '').toLowerCase().includes(q) ||
      String(a.username || '').toLowerCase().includes(q)
    );
  });

  listEl.innerHTML = '';
  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.style.cssText = 'color:#94a3b8; font-size:0.82rem; padding:14px; text-align:center;';
    empty.textContent = 'Nessun account trovato.';
    listEl.appendChild(empty);
    return;
  }

  for (const acc of filtered) {
    const isMe = String(acc.code || '').toLowerCase() === String(profile.code || '').toLowerCase();
    const row = document.createElement('div');
    row.className = 'admin-acc-row' + (acc.online ? ' online' : '');

    const info = document.createElement('div');
    info.className = 'admin-acc-info';
    const customAlias = adminAliases[acc.code] || '';
    const nameEl = document.createElement('div');
    nameEl.className = 'admin-acc-name';
    nameEl.textContent = `${acc.online ? '🟢' : '⚫'} ${customAlias ? `${customAlias} (${acc.name})` : acc.name}${acc.isAdmin || isCloudAdminEmail(acc.email) ? ' 👑' : ''}${isMe ? ' (Tu)' : ''}`;
    const metaEl = document.createElement('div');
    metaEl.className = 'admin-acc-meta';
    const nightsTxt = acc.clearedNights?.length ? `Notti ${acc.clearedNights.join(',')}` : 'Nessuna notte';
    const lastTxt = acc.online ? 'Online ora' : `Ultimo accesso: ${formatLastSeen(acc.lastOnline || acc.lastSeenAt)}`;
    const emailTxt = acc.email ? `📧 ${acc.email} · ` : '';
    metaEl.textContent = `${emailTxt}Nick: ${acc.name}${acc.username ? ` (@${acc.username})` : ''} · ${lastTxt} · Skin: ${acc.skin} · ${nightsTxt}${acc.inGame ? ' · IN PARTITA' : ''}`;
    info.appendChild(nameEl);
    info.appendChild(metaEl);

    const actions = document.createElement('div');
    actions.className = 'admin-acc-actions';

    if (!isMe) {
      const invBtn = document.createElement('button');
      invBtn.type = 'button';
      invBtn.className = 'btn-green';
      invBtn.style.cssText = 'padding:5px 9px; font-size:0.72rem;';
      invBtn.textContent = '📨 Invita';
      invBtn.title = 'Invita nella tua lobby (anche se non è amico o è offline)';
      invBtn.onclick = async () => {
        const myRoom = myRoomId || profile.code;
        net?.send({ type: 'INVITE', toCode: acc.code, toName: acc.name, silentIfOffline: true });
        if (authSession.firebaseUser?.uid) {
          const res = await sendCloudInvite({
            fromUid: authSession.firebaseUser.uid,
            fromName: profile.name,
            toUid: acc.uid || acc.code,
            roomId: myRoom,
            isAdminInvite: true,
            mode: roomSettings.mode || 'survival',
            night: roomSettings.night || 1,
            hostName: profile.name,
          });
          if (res.ok) {
            showToast(`👑 Invito Admin inviato a ${customAlias || acc.name}!`, '#4ade80');
            return;
          }
        }
        showToast(`👑 Invito inviato a ${customAlias || acc.name}!`, '#38bdf8');
      };
      actions.appendChild(invBtn);

      const aliasBtn = document.createElement('button');
      aliasBtn.type = 'button';
      aliasBtn.className = 'btn-dark';
      aliasBtn.style.cssText = 'padding:5px 9px; font-size:0.72rem; color:#fde047; border-color:rgba(245,197,24,0.45);';
      aliasBtn.textContent = customAlias ? '🏷️ Modifica Alias' : '🏷️ Alias';
      aliasBtn.title = 'Imposta un nickname visibile SOLO a te (Admin)';
      aliasBtn.onclick = async () => {
        const next = window.prompt(
          `Imposta un nickname personalizzato per "${acc.name}" (visibile SOLO a te come Admin; lascia vuoto per rimuoverlo):`,
          customAlias
        );
        if (next === null) return;
        const trimmed = String(next).trim().slice(0, 32);
        if (trimmed) adminAliases[acc.code] = trimmed;
        else delete adminAliases[acc.code];
        adminAliases = await saveAdminAliases(authSession.firebaseUser?.uid, adminAliases);
        renderAdminAccountsList();
        renderSocialUI();
        renderLobbyState();
        showToast(trimmed ? `🏷️ Alias "${trimmed}" salvato (visibile solo a te).` : '🏷️ Alias rimosso.', '#f5c518');
      };
      actions.appendChild(aliasBtn);
    }

    if (!isMe && acc.online && acc.roomId && !acc.inGame) {
      const joinBtn = document.createElement('button');
      joinBtn.type = 'button';
      joinBtn.className = 'btn-blue';
      joinBtn.style.cssText = 'padding:5px 9px; font-size:0.72rem;';
      joinBtn.textContent = 'Entra';
      joinBtn.onclick = () => {
        net?.send({ type: 'JOIN_ROOM', roomId: acc.roomId });
        setAdminModalOpen(false);
      };
      actions.appendChild(joinBtn);
    }

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn-dark';
    editBtn.style.cssText = 'padding:5px 9px; font-size:0.72rem;';
    editBtn.textContent = '✏️ Modifica';
    editBtn.onclick = () => openAdminAccountEditor(acc);
    actions.appendChild(editBtn);

    if (!isMe) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      const confirming = adminConfirmDeleteCode === acc.code;
      delBtn.className = confirming ? 'btn-red' : 'btn-dark';
      delBtn.style.cssText = confirming
        ? 'padding:5px 9px; font-size:0.72rem; font-weight:800;'
        : 'padding:5px 9px; font-size:0.72rem; color:#fca5a5; border-color:rgba(239,68,68,0.45);';
      delBtn.textContent = confirming ? '⚠️ Conferma Elimina' : '🗑️ Elimina';
      delBtn.onclick = async () => {
        if (adminConfirmDeleteCode !== acc.code) {
          adminConfirmDeleteCode = acc.code;
          renderAdminAccountsList();
          return;
        }
        adminConfirmDeleteCode = '';
        if (adminEditingCode === acc.code && $('admin-edit-box')) {
          $('admin-edit-box').style.display = 'none';
          adminEditingCode = '';
        }
        net?.send({ type: 'ADMIN_DELETE_ACCOUNT', targetCode: acc.code });
        if (acc.source === 'firestore' || acc.uid) {
          await adminDeleteCloudUser(acc.uid || acc.code);
          adminAccountsCache = adminAccountsCache.filter((x) => x.code !== acc.code);
          renderAdminAccountsList();
        }
      };
      actions.appendChild(delBtn);
    }

    row.appendChild(info);
    row.appendChild(actions);
    listEl.appendChild(row);
  }
}

function setLobbyNavTab(tab) {
  const valid = ['lobby', 'locker', 'arsenal', 'liveries', 'garage'].includes(tab) ? tab : 'lobby';
  lobbyNavTab = valid;
  lockerOpen = valid === 'locker';
  if (valid !== 'lobby') setEmoteWheelOpen(false);

  const navBar = $('lobby-top-nav');
  if (navBar) navBar.style.display = screen === 'lobby' && valid !== 'garage' ? 'flex' : 'none';
  ['lobby', 'locker', 'arsenal', 'liveries', 'garage'].forEach((t) => {
    const btn = $(`nav-tab-${t}`);
    if (btn) btn.classList.toggle('active', t === valid);
  });

  if (valid === 'garage' && screen === 'lobby') {
    if ($('lobby-ui')) $('lobby-ui').style.display = 'none';
    if ($('bottom-center-lobby')) $('bottom-center-lobby').style.display = 'none';
    if ($('locker-panel')) $('locker-panel').style.display = 'none';
    if ($('arsenal-panel')) $('arsenal-panel').style.display = 'none';
    if ($('liveries-panel')) $('liveries-panel').style.display = 'none';
    if (carConfigurator) {
      carConfigurator.setVehicleState?.({
        vehicleType: profile.vehicleType,
        carConfig: profile.carConfig,
        bikeConfig: profile.bikeConfig,
      });
      carConfigurator.open('colours');
    }
    return;
  }

  if (carConfigurator && carConfigurator.isOpen) {
    carConfigurator.close();
  }

  if (screen === 'lobby') {
    if ($('lobby-ui')) $('lobby-ui').style.display = valid === 'lobby' ? 'flex' : 'none';
    if ($('bottom-center-lobby')) $('bottom-center-lobby').style.display = valid === 'lobby' ? 'flex' : 'none';
    if ($('locker-panel')) $('locker-panel').style.display = valid === 'locker' ? 'flex' : 'none';
    if ($('arsenal-panel')) $('arsenal-panel').style.display = valid === 'arsenal' ? 'flex' : 'none';
    if ($('liveries-panel')) $('liveries-panel').style.display = valid === 'liveries' ? 'flex' : 'none';
  } else {
    if ($('locker-panel')) $('locker-panel').style.display = 'none';
    if ($('arsenal-panel')) $('arsenal-panel').style.display = 'none';
    if ($('liveries-panel')) $('liveries-panel').style.display = 'none';
  }

  if (engine) {
    engine.setLobbyViewMode(valid, valid === 'locker' ? lockerAngle : null);
    engine.setLobbyCarShowcase(
      screen === 'lobby' && valid === 'lobby' && roomSettings.mode === 'racing',
      profile.carConfig,
      profile.vehicleType,
      profile.bikeConfig
    );
  }
  if (valid === 'locker') refreshSkinAndLockerUI();
  else if (valid === 'arsenal') refreshArsenalUI();
  else if (valid === 'liveries') refreshLiveriesUI();
  else {
    refreshLobbyPresetSummary();
    renderVantaLobbySummary();
  }
}

function setLockerPanelOpen(open) {
  setLobbyNavTab(open ? 'locker' : 'lobby');
}

function syncRadioDrawerUI() {
  if (!recordWall) return;
  const rp = recordWall.getRadioPrefs();
  if ($('radio-survival-toggle')) $('radio-survival-toggle').checked = !!rp.enableSurvival;
  if ($('radio-racing-toggle')) $('radio-racing-toggle').checked = !!rp.enableRacing;
  if ($('radio-source-select')) $('radio-source-select').value = rp.source === 'spotify' ? 'spotify' : 'discs';
  if ($('radio-vol-slider')) $('radio-vol-slider').value = String(Math.round((rp.volume ?? 0.42) * 100));
  if ($('radio-vol-val')) $('radio-vol-val').textContent = `${Math.round((rp.volume ?? 0.42) * 100)}%`;
  if ($('radio-shuffle-toggle')) $('radio-shuffle-toggle').checked = rp.shuffle !== false;
  const info = recordWall.getCurrentRadioTrackInfo?.();
  if ($('radio-now-title')) {
    $('radio-now-title').textContent = info?.playing && info.title ? info.title : 'Radio spenta';
  }
  if ($('radio-now-sub')) {
    $('radio-now-sub').textContent = info?.playing
      ? info.subtitle || (info.source === 'spotify' ? 'Spotify Live' : 'Dischi Calvanico')
      : 'Attiva la radio sopra o apri il Muro dei Dischi';
  }
  if ($('radio-spotify-status')) {
    $('radio-spotify-status').textContent = info?.spotifyConnected
      ? `Connesso come ${info.spotifyUser || 'Spotify'}`
      : 'Non connesso — clicca sotto per collegare Spotify';
  }
}

function setOptionDrawerMode(mode) {
  optionDrawerMode =
    mode === 'menu' ? 'menu' : mode === 'customize' ? 'customize' : mode === 'radio' ? 'radio' : 'social';
  if ($('drawer-pane-social')) $('drawer-pane-social').style.display = optionDrawerMode === 'social' ? 'flex' : 'none';
  if ($('drawer-pane-customize')) $('drawer-pane-customize').style.display = optionDrawerMode === 'customize' ? 'flex' : 'none';
  if ($('drawer-pane-radio')) $('drawer-pane-radio').style.display = optionDrawerMode === 'radio' ? 'flex' : 'none';
  if ($('drawer-pane-menu')) $('drawer-pane-menu').style.display = optionDrawerMode === 'menu' ? 'flex' : 'none';
  if ($('drawer-tab-social')) $('drawer-tab-social').classList.toggle('active', optionDrawerMode === 'social');
  if ($('drawer-tab-customize')) $('drawer-tab-customize').classList.toggle('active', optionDrawerMode === 'customize');
  if ($('drawer-tab-radio')) $('drawer-tab-radio').classList.toggle('active', optionDrawerMode === 'radio');
  if ($('drawer-tab-menu')) $('drawer-tab-menu').classList.toggle('active', optionDrawerMode === 'menu');
  if (optionDrawerMode === 'customize') {
    uiCustomizer?.renderCustomizerPane();
  } else if (optionDrawerMode === 'radio') {
    syncRadioDrawerUI();
  }
}

function setTabletOpen(open) {
  const next = !!open && screen === 'game';
  tabletOpen = next;
  const ov = $('tablet-overlay');
  if (ov) ov.style.display = next ? 'flex' : 'none';
  const hud = $('hud');
  if (hud) hud.classList.toggle('cctv-mode-active', next);
  mobileControls?.setModalBlocked(optionDrawerOpen || tabletOpen || !!hudEditor?.isOpen);
  if (next) {
    document.exitPointerLock?.();
  } else if (screen === 'game' && localPlayer.alive && !ingameMenuOpen && !optionDrawerOpen) {
    safeRequestPointerLock();
  }
}

let drawerOpenedAt = 0;
function setOptionDrawerOpen(open, preferredMode = null) {
  if (open && !optionDrawerOpen) drawerOpenedAt = performance.now();
  const canOpen = screen === 'lobby' || screen === 'game' || screen === 'race' || screen === 'royale';
  optionDrawerOpen = !!open && canOpen;
  ingameMenuOpen = optionDrawerOpen && (screen === 'game' || screen === 'race' || screen === 'royale');

  const drawer = $('option-drawer');
  const backdrop = $('option-drawer-backdrop');
  if (drawer) drawer.classList.toggle('open', optionDrawerOpen);
  if (backdrop) backdrop.style.display = optionDrawerOpen ? 'block' : 'none';
  const raceHud = $('race-hud');
  if (raceHud) raceHud.classList.toggle('race-menu-open', optionDrawerOpen && screen === 'race');
  mobileControls?.setModalBlocked(optionDrawerOpen || tabletOpen || !!hudEditor?.isOpen);

  if (preferredMode) setOptionDrawerMode(preferredMode);
  else if (optionDrawerOpen && (screen === 'race' || screen === 'royale')) setOptionDrawerMode('menu');
  if (screen === 'royale') {
    if (optionDrawerOpen) document.exitPointerLock?.();
    else safeRequestPointerLock();
  }

  if (optionDrawerOpen) {
    if (screen === 'game') {
      if (tabletOpen) setTabletOpen(false);
      document.exitPointerLock?.();
    }
    renderIngameMenuContent();
    renderSocialUI();
    net?.send({ type: 'REQUEST_SOCIAL_SYNC' });
  } else if (screen === 'game' && localPlayer.alive && !tabletOpen) {
    safeRequestPointerLock();
  }
}

async function sendFriendRequestAction(targetQuery, targetCode = '') {
  const q = String(targetQuery || targetCode || '').trim();
  if (!q) return;
  if (q.toLowerCase() === String(profile.name || '').toLowerCase() || (targetCode && targetCode === profile.code)) {
    showToast('Non puoi mandare la richiesta di amicizia a te stesso!', '#ef4444');
    return;
  }
  const fbUid = authSession.firebaseUser?.uid;
  if (fbUid) {
    try {
      const res = await sendCloudFriendRequest(fbUid, targetCode || q);
      if (res.ok) {
        await refreshCloudSocial(true);
        if (res.autoAccepted) {
          showToast(`🤝 Tu e ${res.targetName} ora siete amici!`, '#4ade80');
          net?.send({ type: 'FRIEND_ACCEPT', fromCode: res.targetUid, silentIfOffline: true });
        } else {
          showToast(`📨 Richiesta di amicizia inviata a ${res.targetName}! (La riceverà anche se è offline)`, '#38bdf8');
          net?.send({ type: 'FRIEND_REQUEST', toCode: res.targetUid, toName: res.targetName, silentIfOffline: true });
        }
        return;
      }
      if (!res.notFoundInCloud && !res.notCloud) {
        showToast(res.reason || 'Impossibile inviare la richiesta.', '#f59e0b');
        return;
      }
    } catch (err) {
      console.warn('[CloudSocial] send request fallback:', err?.message || err);
    }
  }
  if (!net?.connected) {
    showToast('Connessione online in corso, riprova tra un attimo...', '#f59e0b');
    return;
  }
  net.send({ type: 'FRIEND_REQUEST', toName: q, toCode: targetCode || undefined });
}

async function acceptFriendRequestAction(fromCode) {
  if (!fromCode) return;
  if (pendingFriendReq?.fromCode === fromCode) {
    pendingFriendReq = null;
    if ($('friend-req-popup')) $('friend-req-popup').style.display = 'none';
  }
  const fbUid = authSession.firebaseUser?.uid;
  if (fbUid) {
    const cloudOk = await acceptCloudFriendRequest(fbUid, fromCode);
    if (cloudOk) await refreshCloudSocial(true);
  }
  net?.send({ type: 'FRIEND_ACCEPT', fromCode });
}

async function declineFriendRequestAction(fromCode) {
  if (!fromCode) return;
  if (pendingFriendReq?.fromCode === fromCode) {
    pendingFriendReq = null;
    if ($('friend-req-popup')) $('friend-req-popup').style.display = 'none';
  }
  const fbUid = authSession.firebaseUser?.uid;
  if (fbUid) {
    await deleteCloudFriendship(fbUid, fromCode);
    await refreshCloudSocial(true);
  }
  net?.send({ type: 'FRIEND_DECLINE', fromCode });
}

async function removeFriendAction(code, friendName = '') {
  if (!code) return;
  const fbUid = authSession.firebaseUser?.uid;
  if (fbUid) {
    await deleteCloudFriendship(fbUid, code);
    cloudSocialState.friends = (cloudSocialState.friends || []).filter((f) => f.code !== code);
    applyMergedSocialState();
  }
  net?.send({ type: 'FRIEND_REMOVE', code });
  showToast(`${friendName || 'Giocatore'} rimosso dagli amici.`, '#94a3b8');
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
      acceptFriendRequestAction(member.code);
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
      sendFriendRequestAction(member.name, member.code);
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
  const optBadge = $('option-total-badge');
  if (optBadge) {
    const tot = reqCount + invCount;
    optBadge.textContent = String(tot);
    optBadge.style.display = tot > 0 ? 'inline-flex' : 'none';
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
        const lastSeenPart = !f.online && f.lastOnline ? ` · ${formatLastSeen(f.lastOnline)}` : '';
        const sub = f.online ? (f.inGame ? 'In Partita' : 'Online · In Lobby') : `Offline${lastSeenPart}`;
        const displayFriendName = getAdminDisplayName(f.code, f.name);
        const inMyRoom = lobbyMembers.some((m) => String(m.code || '').toLowerCase() === String(f.code || '').toLowerCase());
        const canInvite = (f.online || authSession.isAdmin) && !f.inGame && !inMyRoom && lobbyRoomState === 'lobby' && lobbyMembers.length < 8;
        const canJoin = f.online && !f.inGame && !inMyRoom;
        const row = document.createElement('div');
        row.className = 'friend-row' + (f.online ? '' : ' friend-offline');
        row.innerHTML = `
          <div class="friend-info">
            <span class="friend-name"><span class="${dot}"></span> ${escapeHtml(displayFriendName)}</span>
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
          inv.onclick = async () => {
            const myRoom = myRoomId || profile.code;
            net?.send({ type: 'INVITE', toName: f.name, toCode: f.code, silentIfOffline: true });
            if (authSession.firebaseUser?.uid) {
              await sendCloudInvite({
                fromUid: authSession.firebaseUser.uid,
                fromName: profile.name,
                toUid: f.uid || f.code,
                roomId: myRoom,
                isAdminInvite: !!authSession.isAdmin,
                mode: roomSettings.mode || 'survival',
                night: roomSettings.night || 1,
                hostName: profile.name,
              });
            }
            showToast(`📨 Invito inviato a ${displayFriendName}!`, '#38bdf8');
          };
        }
        const jn = row.querySelector('.act-join');
        if (jn) jn.onclick = () => net?.send({ type: 'JOIN_ROOM', roomId: f.roomId || f.code });
        row.querySelector('.act-del').onclick = () => {
          removeFriendAction(f.code, f.name);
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
          acceptFriendRequestAction(r.fromCode);
        };
        row.querySelector('.act-dec').onclick = () => {
          declineFriendRequestAction(r.fromCode);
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
        const hostLabel = inv.hostName || inv.fromName || 'Host';
        const modeLabel = inv.mode === 'racing' ? '🏎️ Calvanico GP' : `Notte ${inv.night || 1}`;
        const countPart = inv.count ? ` · <span class="mono-num">${inv.count}/${inv.max || 8}</span>` : '';
        row.innerHTML = `
          <div class="friend-info">
            <span class="friend-name">${escapeHtml(inv.fromName)} ti invita!</span>
            <span class="friend-sub">Host: ${escapeHtml(hostLabel)} · ${modeLabel}${countPart}</span>
          </div>
          <div class="friend-actions">
            <button class="btn-green act-acc">Entra</button>
            <button class="btn-dark act-dec">✕</button>
          </div>
        `;
        row.querySelector('.act-acc').onclick = () => {
          cloudPendingInvites = cloudPendingInvites.filter((x) => x.roomId !== inv.roomId);
          net?.send({ type: 'JOIN_ROOM', roomId: inv.roomId });
          if (pendingInvite?.roomId === inv.roomId) {
            pendingInvite = null;
            $('invite-popup').style.display = 'none';
          }
          applyMergedSocialState();
        };
        row.querySelector('.act-dec').onclick = () => {
          cloudPendingInvites = cloudPendingInvites.filter((x) => x.roomId !== inv.roomId);
          net?.send({ type: 'INVITE_DECLINED', roomId: inv.roomId, toCode: inv.fromCode });
          if (pendingInvite?.roomId === inv.roomId) {
            pendingInvite = null;
            $('invite-popup').style.display = 'none';
          }
          applyMergedSocialState();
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
      const target = onlinePlayers.find((p) => p.name === name);
      sendFriendRequestAction(name, target?.code || '');
    },
    onAcceptFriend: (fromCode) => {
      acceptFriendRequestAction(fromCode);
    },
  });
}

function renderLobbyState() {
  if (waitingCloudInvites.length && screen === 'lobby') showWaitingCloudInvites();
  if ($('my-nick-display')) $('my-nick-display').textContent = profile.name;
  if ($('squad-count')) $('squad-count').textContent = String(lobbyMembers.length);

  const squadEl = $('squad-list');
  if (squadEl) {
    squadEl.innerHTML = '';
    const teamStillInMatch = lobbyRoomState === 'playing' && lobbyMembers.some((m) => m.inMatch);
    lobbyMembers.forEach((m) => {
      const div = document.createElement('div');
      const isPlayingNow = !!m.inMatch && lobbyRoomState === 'playing';
      const isMe = m.code === profile.code;
      const sqColor = getSquadColorHex(m);
      div.className = 'squad-member' + (isPlayingNow ? ' in-match' : '') + (!isMe ? ' ctx-enabled' : '');
      const clr =
        Array.isArray(m.clearedNights) && m.clearedNights.length > 0
          ? `Notti superate: ${m.clearedNights.join(', ')}`
          : 'Nessuna notte completata';
      const badgeHtml = isPlayingNow
        ? '<span class="badge badge-inmatch">IN PARTITA</span>'
        : `<span class="badge ${m.ready || m.isHost ? 'badge-ready' : 'badge-wait'}">${m.ready || m.isHost ? 'PRONTO' : 'IN ATTESA'}</span>`;
      const transferBtnHtml =
        isHost && lobbyRoomState === 'lobby' && !isMe && !m.isHost
          ? `<button class="btn-transfer-host" data-code="${escapeHtml(m.code)}" title="Cedi il ruolo di Host a ${escapeHtml(m.name)}">👑 Cedi Host</button>`
          : '';
      div.innerHTML = `
        <div style="min-width:0; flex:1;">
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <span class="squad-color-dot" style="background:${sqColor}; box-shadow:0 0 8px ${sqColor}99;"></span>
            <strong>${escapeHtml(m.name)}</strong>${isMe ? ' <span style="color:#38bdf8; font-size:0.7rem;">(Tu)</span>' : ''} ${m.isHost ? '<span style="color:#f5c518; font-size:0.72rem;">★ HOST</span>' : ''}
          </div>
          <div style="font-size:0.68rem; color:#94a3b8; margin-top:2px;">${escapeHtml(clr)}</div>
        </div>
        <div style="display:flex; align-items:center; gap:5px; flex-shrink:0;">
          ${transferBtnHtml}
          ${badgeHtml}
        </div>
      `;
      const trBtn = div.querySelector('.btn-transfer-host');
      if (trBtn) {
        trBtn.onclick = (e) => {
          e.stopPropagation();
          net?.send({ type: 'TRANSFER_HOST', toCode: m.code });
        };
      }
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
  }

  const teamStillInMatch = lobbyRoomState === 'playing' && lobbyMembers.some((m) => m.inMatch);
  const notReadyMembers = lobbyMembers.filter((m) => !m.isHost && !m.ready);
  const canStartNow = isHost && !teamStillInMatch && notReadyMembers.length === 0;

  const gKey = getGroupKeyFromMembers(lobbyMembers);
  const gClr = profile.groupCleared[gKey] || [];
  const pb = $('progress-badge');
  if (pb) {
    pb.textContent =
      gClr.length > 0
        ? `Progressi gruppo: Notti superate ${gClr.join(', ')}`
        : `Progressi personali: ${profile.clearedNights.length > 0 ? 'Notti ' + profile.clearedNights.join(', ') : 'Nessuna notte completata'}`;
  }

  const canLeaveSquad = lobbyMembers.length > 1 || !isHost;
  if ($('leave-lobby-btn')) $('leave-lobby-btn').style.display = canLeaveSquad ? 'block' : 'none';
  if ($('drawer-leave-squad-btn')) $('drawer-leave-squad-btn').style.display = canLeaveSquad ? 'block' : 'none';

  const isRacingMode = roomSettings.mode === 'racing';
  const isRoyaleMode = roomSettings.mode === 'royale';
  if ($('mode-btn-survival')) {
    $('mode-btn-survival').classList.toggle('active', !isRacingMode && !isRoyaleMode);
    $('mode-btn-survival').disabled = !isHost;
  }
  if ($('mode-btn-royale')) {
    $('mode-btn-royale').classList.toggle('active', isRoyaleMode);
    $('mode-btn-royale').disabled = !isHost;
  }
  renderRoyaleLobbyBar();
  if ($('mode-btn-racing')) {
    $('mode-btn-racing').classList.toggle('active', isRacingMode);
    $('mode-btn-racing').disabled = !isHost;
  }
  if ($('survival-roster-box')) $('survival-roster-box').style.display = isRacingMode || isRoyaleMode ? 'none' : 'block';
  if ($('racing-bot-roster-box')) $('racing-bot-roster-box').style.display = isRacingMode ? 'block' : 'none';
  if ($('survival-preset-box')) $('survival-preset-box').style.display = isRacingMode || isRoyaleMode ? 'none' : 'block';
  if ($('vanta-lobby-card')) $('vanta-lobby-card').style.display = isRacingMode ? 'block' : 'none';
  if ($('survival-settings-bar')) $('survival-settings-bar').style.display = isRacingMode || isRoyaleMode ? 'none' : 'flex';
  if ($('racing-settings-bar')) $('racing-settings-bar').style.display = isRacingMode ? 'flex' : 'none';
  if ($('race-track-select')) {
    $('race-track-select').value = roomSettings.raceTrack || 'calvanico_school';
    $('race-track-select').disabled = !isHost;
  }
  if ($('race-laps-select')) {
    $('race-laps-select').value = String(roomSettings.raceLaps || 3);
    $('race-laps-select').disabled = !isHost;
  }
  if ($('race-diff-select')) {
    $('race-diff-select').value = roomSettings.raceDifficulty || 'normal';
    $('race-diff-select').disabled = !isHost;
  }
  if ($('race-ff-chk')) {
    $('race-ff-chk').checked = !!roomSettings.friendlyFire;
    $('race-ff-chk').disabled = !isHost;
  }
  if ($('race-bots-all-on')) $('race-bots-all-on').disabled = !isHost;
  if ($('race-bots-all-off')) $('race-bots-all-off').disabled = !isHost;
  const raceBotsArr = Array.isArray(roomSettings.raceActiveEntities) ? roomSettings.raceActiveEntities : [];
  if ($('race-bots-count')) $('race-bots-count').textContent = String(raceBotsArr.length);
  if ($('race-roster-grid')) {
    renderRosterCards($('race-roster-grid'), raceBotsArr, isHost, (id) => {
      const set = new Set(Array.isArray(roomSettings.raceActiveEntities) ? roomSettings.raceActiveEntities : []);
      if (set.has(id)) set.delete(id);
      else set.add(id);
      roomSettings.raceActiveEntities = Array.from(set);
      sendRoomSettings();
      renderLobbyState();
    });
  }

  const startBtn = $('start-btn');
  const startHint = $('start-ready-hint');
  if (startBtn) {
    startBtn.style.display = isHost && !teamStillInMatch ? 'inline-block' : 'none';
    startBtn.textContent = isRacingMode ? '🏁 AVVIA GRAN PREMIO' : '▶ AVVIA PARTITA';
    startBtn.disabled = !canStartNow;
    startBtn.style.opacity = canStartNow ? '1' : '0.48';
    startBtn.style.cursor = canStartNow ? 'pointer' : 'not-allowed';
  }
  if (startHint) {
    if (isHost && !teamStillInMatch && notReadyMembers.length > 0) {
      startHint.style.display = 'block';
      startHint.textContent = `⏳ In attesa di Pronto: ${notReadyMembers.map((m) => m.name).join(', ')}`;
    } else {
      startHint.style.display = 'none';
    }
  }
  if ($('ready-btn')) $('ready-btn').style.display = !isHost ? 'inline-block' : 'none';
  renderSocialUI();
  refreshLobbyPresetSummary();
  renderVantaLobbySummary();

  const matchBanner = $('lobby-match-banner');
  const spectateBtn = $('spectate-match-btn');
  if (matchBanner) matchBanner.style.display = teamStillInMatch ? 'block' : 'none';
  if (spectateBtn) spectateBtn.style.display = teamStillInMatch ? 'inline-block' : 'none';

  const me = lobbyMembers.find((m) => m.code === profile.code);
  if (me && !isHost && $('ready-btn')) {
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
  const chosenNight = parseInt($('night-select')?.value, 10) || 1;
  if (isHost && chosenNight !== roomSettings.night) {
    roomSettings.night = chosenNight;
    net?.send({ type: 'SET_SETTINGS', ...roomSettings });
  }

  if ($('difficulty-select')) {
    $('difficulty-select').value = roomSettings.difficulty || 'normal';
    $('difficulty-select').disabled = !isHost;
  }
  if ($('ff-chk')) {
    $('ff-chk').checked = !!roomSettings.friendlyFire;
    $('ff-chk').disabled = !isHost;
  }
  if ($('endless-chk')) {
    $('endless-chk').checked = !!roomSettings.endless;
    $('endless-chk').disabled = !isHost;
  }
  if ($('public-room-chk')) {
    $('public-room-chk').checked = !!roomSettings.publicRoom;
    $('public-room-chk').disabled = !isHost;
  }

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
    sendRoomSettings();
    renderLobbyState();
  });

  if (engine && screen === 'lobby') {
    engine.rebuildLobbyAvatars(lobbyMembers, profile.code);
    engine.setLobbyViewMode(lobbyNavTab, lobbyNavTab === 'locker' ? lockerAngle : null);
    engine.setLobbyCarShowcase(
      lobbyNavTab === 'lobby' && isRacingMode,
      profile.carConfig,
      profile.vehicleType,
      profile.bikeConfig
    );
  }
}

// =========================================================
// 30-SECOND PRE-MATCH ARMORY DRAFT
// =========================================================
function openDraftScreen(sec, settings) {
  if (settings) roomSettings = { ...roomSettings, ...settings };
  // Auto-preload the player's active Arsenal Preset so they can click Ready right away or tweak!
  profile.loadoutCfg = sanitizeLoadoutConfig(getActivePreset().loadout);
  draftActive = true;
  loadNightAssets(); // ready by the time everybody has chosen
  draftSeconds = sec ?? DRAFT_DURATION_SEC;
  draftLocalLocked = false;
  draftReadySet = new Set();
  screen = 'draft';
  stopDanceMusic();
  setOptionDrawerOpen(false);
  lockerOpen = false;
  if ($('lobby-top-nav')) $('lobby-top-nav').style.display = 'none';
  if ($('locker-panel')) $('locker-panel').style.display = 'none';
  if ($('arsenal-panel')) $('arsenal-panel').style.display = 'none';
  if ($('liveries-panel')) $('liveries-panel').style.display = 'none';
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
  const switcher = $('draft-preset-switcher');
  if (switcher) {
    switcher.innerHTML = '';
    const presets = sanitizeArsenalPresets(profile.arsenalPresets);
    presets.forEach((p, idx) => {
      const btn = document.createElement('button');
      btn.className = 'preset-slot-btn' + (idx === profile.activePresetIdx ? ' active' : '');
      btn.textContent = `${idx + 1}. ${p.name}`;
      btn.disabled = draftLocalLocked;
      btn.onclick = () => {
        if (draftLocalLocked) return;
        profile.activePresetIdx = idx;
        profile.loadoutCfg = sanitizeLoadoutConfig(p.loadout);
        saveProfile();
        playTone(620, 0.05, 'sine', 0.1);
        updateDraftDisplay();
      };
      switcher.appendChild(btn);
    });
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

function addRaceFeed(msg, color = '#f5c518') {
  const feed = $('race-feed');
  if (!feed) return;
  const el = document.createElement('div');
  el.className = 'race-feed-line';
  el.style.borderLeftColor = color;
  el.style.color = color;
  el.textContent = msg;
  feed.appendChild(el);
  while (feed.children.length > 5) feed.firstChild.remove();
  setTimeout(() => {
    el.classList.add('leaving');
    setTimeout(() => el.remove(), 360);
  }, 4700);
}

const PODIUM_CONFETTI_COLORS = ['#facc15', '#c42a2a', '#38bdf8', '#4ade80', '#f8fafc', '#d97706'];
function spawnPodiumConfetti() {
  const host = $('race-podium-confetti');
  if (!host) return;
  host.innerHTML = '';
  const pieceCount = 70;
  for (let i = 0; i < pieceCount; i++) {
    const piece = document.createElement('div');
    piece.className = 'podium-confetti-piece';
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = PODIUM_CONFETTI_COLORS[i % PODIUM_CONFETTI_COLORS.length];
    piece.style.animationDuration = `${2.2 + Math.random() * 1.8}s`;
    piece.style.animationDelay = `${Math.random() * 1.4}s`;
    piece.style.borderRadius = Math.random() < 0.5 ? '50%' : '1px';
    host.appendChild(piece);
  }
  setTimeout(() => {
    if (host.isConnected) host.innerHTML = '';
  }, 5600);
}

let podiumCelebration = null;
function hideRacePodium() {
  if (podiumCelebration) {
    try {
      podiumCelebration.dispose();
    } catch {}
    podiumCelebration = null;
  }
  if ($('race-podium-screen')) $('race-podium-screen').style.display = 'none';
}

// Who stands on the 3D podium: bots as their Professor, players as their own avatar.
function buildPodiumFigures(standings) {
  return standings.slice(0, 3).map((r) => {
    if (r.isAI) return { kind: 'entity', entityId: ENTITIES[r.entityId] ? r.entityId : 'gaudieri', name: r.name };
    const isMe = isSameCode(r.id, profile.code);
    const mem = isMe ? null : lobbyMembers.find((m) => isSameCode(m.code, r.id)) || clientPlayers?.[r.id];
    return {
      kind: 'guard',
      name: r.name,
      skin: isMe ? profile.skin : mem?.skin || 'guard',
      custom: isMe ? profile.custom : mem?.custom || null,
    };
  });
}

function showRacePodium(payload = []) {
  const modal = $('race-podium-screen');
  const list = $('race-podium-list');
  const title = $('race-podium-title');
  const sub = $('race-podium-sub');
  if (!modal || !list) return;

  const standings = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.standings)
      ? payload.standings
      : [];
  const track = RACE_TRACKS.find((t) => t.id === roomSettings.raceTrack) || RACE_TRACKS[0];
  const trackLabel = (payload && !Array.isArray(payload) && payload.trackName) || track.name;
  const winner = standings[0];
  if (title) {
    title.textContent = winner
      ? `🏆 ${String(winner.name || 'PILOTA').toUpperCase()} VINCE IL GP!`
      : '🏆 FINE GRAN PREMIO CALVANICO!';
  }
  if (sub) {
    sub.textContent = `${String(trackLabel).toUpperCase()} · ${roomSettings.raceLaps || 3} GIRI`;
  }
  list.innerHTML = standings
    .map((r, i) => {
      const rank = i + 1;
      const cls = rank === 1 ? 'p1' : rank === 2 ? 'p2' : rank === 3 ? 'p3' : '';
      const isMe = r.id === profile.code;
      const timeTxt = r.finished ? `${Number(r.finishTime || 0).toFixed(1)}s` : 'DNF';
      return `<div class="race-podium-row ${cls}${isMe ? ' is-me' : ''}">
        <div class="race-podium-rank">${rank <= 3 ? ['🥇', '🥈', '🥉'][rank - 1] : `#${rank}`}</div>
        <div class="race-podium-name">${r.isAI ? '🤖 ' : '🏎️ '}${escapeHtml(r.name || 'Pilota')}${isMe ? ' (Tu)' : ''}</div>
        <div class="race-podium-time">${timeTxt}</div>
      </div>`;
    })
    .join('');

  if ($('race-rematch-btn')) $('race-rematch-btn').style.display = isHost ? 'inline-block' : 'none';
  if ($('race-replay-btn')) $('race-replay-btn').style.display = isHost ? 'inline-block' : 'none';
  modal.style.display = 'flex';
  spawnPodiumConfetti();

  const podiumCanvas = $('race-podium-3d');
  if (podiumCelebration) {
    try {
      podiumCelebration.dispose();
    } catch {}
    podiumCelebration = null;
  }
  if (podiumCanvas && TEX && standings.length > 0 && profile.quality !== 'potato') {
    podiumCanvas.style.display = 'block';
    try {
      podiumCelebration = createPodiumCelebration(podiumCanvas, TEX, buildPodiumFigures(standings));
    } catch (err) {
      console.warn('[Podium3D] unavailable:', err?.message || err);
      podiumCanvas.style.display = 'none';
    }
  } else if (podiumCanvas) {
    podiumCanvas.style.display = 'none';
  }
}

// =========================================================
// CALVANICO ROYALE (battle royale with building)
// =========================================================
let royaleProfileCacheKey = null;
let royaleProfileCache = null;
function getRoyaleProfile() {
  if (royaleProfileCacheKey !== (profile.royaleJson || '') || !royaleProfileCache) {
    royaleProfileCacheKey = profile.royaleJson || '';
    royaleProfileCache = parseRoyaleProfile(profile.royaleJson);
  }
  // copy so callers can edit it before saving
  return { rank: { ...royaleProfileCache.rank }, pick: royaleProfileCache.pick };
}

function setRoyaleProfile(st) {
  profile.royaleJson = serializeRoyaleProfile(st);
  saveProfile();
}

function royaleOtherHumansAlive() {
  if (!royaleMode?.actors) return false;
  for (const a of royaleMode.actors.values()) {
    if (!a.isAI && a.alive && !isSameCode(a.id, profile.code)) return true;
  }
  return false;
}

// models and textures of the island: fetched while the player is still in the lobby
let royaleAssets = null;
let royaleAssetsReady = false;
function loadRoyaleAssets() {
  if (royaleAssets) return royaleAssets;
  const light = !!mobileControls?.isMobileActive() || ['potato', 'low'].includes(engine?.qualityLevel);
  const jobs = [loadKit('people'), loadKit('gear'), loadKit('profs'), loadKit('weapons'), loadKit('vehicles'), loadKit(light ? 'props_lo' : 'props'), loadSurfaces(), loadFoliage()];
  royaleAssets = Promise.allSettled(jobs).then((r) => {
    royaleAssetsReady = r.every((x) => x.status === 'fulfilled');
    if (!royaleAssetsReady) royaleAssets = null; // try again before the next match
  });
  return royaleAssets;
}

// the same for the nights: models of the furniture, of the professors and the wall textures
let nightAssets = null;
let nightAssetsReady = false;
function loadNightAssets() {
  if (nightAssets) return nightAssets;
  const light = ['potato', 'low'].includes(engine?.qualityLevel);
  const jobs = [loadKit('people'), loadKit('gear'), loadKit('profs'), loadKit('weapons'), loadKit(light ? 'props_lo' : 'props'), loadSurfaces()];
  nightAssets = Promise.allSettled(jobs).then((r) => {
    nightAssetsReady = r.every((x) => x.status === 'fulfilled');
    if (!nightAssetsReady) nightAssets = null;
  });
  return nightAssets;
}
let nightSyncWaiting = null; // last state that arrived while the building was being prepared
let nightPreparing = false;
let royaleWaiting = null; // messages that arrive while the island is being prepared

let raceWaiting = null; // the same for a race
function showMatchLoading(title, text) {
  $('royale-loading')?.remove();
  const box = document.createElement('div');
  box.id = 'royale-loading';
  for (const [tag, t] of [['b', title], ['span', text], ['i', '']]) {
    const e = document.createElement(tag);
    e.textContent = t;
    box.appendChild(e);
  }
  document.body.appendChild(box);
}

function startRoyaleMatch(initState, hostFlag = false) {
  if (!royaleMode) return;
  draftActive = false;
  setOptionDrawerOpen(false);
  setEmoteWheelOpen(false);
  pickaxeLocker?.close();
  if (carConfigurator && carConfigurator.isOpen) carConfigurator.close();
  for (const id of ['lobby-top-nav', 'locker-panel', 'arsenal-panel', 'liveries-panel', 'race-hud']) {
    if ($(id)) $(id).style.display = 'none';
  }
  $('draft-screen').style.display = 'none';
  $('lobby-ui').style.display = 'none';
  $('bottom-center-lobby').style.display = 'none';
  $('end-screen').style.display = 'none';
  $('hud').style.display = 'none';
  hideRacePodium();

  screen = 'royale';
  stopDanceMusic();
  gameStatus = 'playing';
  isSimHost = !!hostFlag;
  mobileControls?.setScreen('royale');
  mobileControls?.setModalBlocked(false);
  royaleMode.onExitRequest = () => exitRoyaleToLobby();
  safeRequestPointerLock();
  const token = (royaleWaiting = []);
  const go = () => {
    if (royaleWaiting !== token) return; // left in the meantime
    royaleWaiting = null;
    $('royale-loading')?.remove();
    if (screen !== 'royale') return;
    royaleMode.start({ initState, localCode: profile.code, isSimHost });
    for (const m of token) royaleMode.handleNetworkMessage(m);
  };
  if (royaleAssetsReady) return go();
  showMatchLoading('CALVANICO ROYALE', 'Preparo l’isola…');
  // never keep the others waiting: after ten seconds the island starts with what has arrived
  Promise.race([loadRoyaleAssets(), new Promise((r) => setTimeout(r, 10000))]).then(go);
}

function exitRoyaleToLobby() {
  // leaving early counts as being eliminated right now (keeps Ranked honest)
  royaleMode?.forfeit();
  const ended = !!royaleMode?.ended;
  if (isHost && !ended && royaleOtherHumansAlive()) {
    // keep the match going for the others: the server hands the bots to another player
    net?.send({ type: 'LEAVE_MATCH_TO_LOBBY' });
  } else {
    net?.send({ type: isHost ? 'RETURN_LOBBY' : 'LEAVE_MATCH_TO_LOBBY' });
  }
  returnToLobbyUI();
}

function handleRoyaleFinish(res) {
  const { state, info, unlockedNow } = applyRoyaleResult(getRoyaleProfile(), res);
  setRoyaleProfile(state);
  if (info) royaleMode?.setRankInfo(info);
  for (const name of unlockedNow) showToast(`⛏ Nuovo piccone sbloccato: ${name}!`, '#c084fc');
  if (info?.promoted) showToast(`🏆 Promozione Ranked: ${info.name}!`, '#f5c518');
}

function openPickaxeLocker() {
  if (!pickaxeLocker) {
    pickaxeLocker = new PickaxeLocker({
      getState: () => getRoyaleProfile(),
      onEquip: (id) => {
        const st = getRoyaleProfile();
        st.pick = id;
        setRoyaleProfile(st);
        playTone(880, 0.06, 'triangle', 0.08);
        showToast(`⛏ Piccone equipaggiato!`, '#c084fc');
      },
    });
  }
  pickaxeLocker.open();
}

function renderRoyaleLobbyBar() {
  const bar = $('royale-settings-bar');
  if (!bar) return;
  const isRoyale = roomSettings.mode === 'royale';
  bar.classList.toggle('show', isRoyale);
  if (!isRoyale) return;
  renderRankCard($('royale-rank-card'), getRoyaleProfile().rank);
  const team = roomSettings.royaleTeam || 'solo';
  bar.querySelectorAll('#royale-team-seg button').forEach((b) => {
    b.classList.toggle('active', b.dataset.team === team);
    b.disabled = !isHost;
  });
  const ranked = roomSettings.royaleRanked !== false;
  bar.querySelectorAll('#royale-ranked-seg button').forEach((b) => {
    b.classList.toggle('active', (b.dataset.ranked === '1') === ranked);
    b.disabled = !isHost;
  });
  if ($('royale-players-select')) {
    $('royale-players-select').value = String(roomSettings.royalePlayers || 50);
    $('royale-players-select').disabled = !isHost;
  }
  if ($('royale-diff-select')) {
    $('royale-diff-select').value = roomSettings.royaleDifficulty || 'normal';
    // in ranked the bots follow your rank, like matchmaking
    $('royale-diff-select').disabled = !isHost || ranked;
    $('royale-diff-select').title = ranked ? 'In Ranked i bot si adattano al tuo grado' : '';
  }
}

function startRacingMatch(initState, hostFlag = false) {
  if (!racingMode) return;
  draftActive = false;
  setOptionDrawerOpen(false);
  setEmoteWheelOpen(false);
  if (carConfigurator && carConfigurator.isOpen) carConfigurator.close();
  if ($('lobby-top-nav')) $('lobby-top-nav').style.display = 'none';
  if ($('locker-panel')) $('locker-panel').style.display = 'none';
  if ($('arsenal-panel')) $('arsenal-panel').style.display = 'none';
  if ($('liveries-panel')) $('liveries-panel').style.display = 'none';
  $('draft-screen').style.display = 'none';
  $('lobby-ui').style.display = 'none';
  $('bottom-center-lobby').style.display = 'none';
  $('end-screen').style.display = 'none';
  $('hud').style.display = 'none';
  hideRacePodium();
  if ($('race-hud')) $('race-hud').style.display = 'block';

  screen = 'race';
  stopDanceMusic();
  gameStatus = 'playing';
  isSimHost = !!hostFlag;
  mobileControls?.setScreen('race');
  mobileControls?.setModalBlocked(false);
  hudEditor?.applyToLiveDOM('racing');
  if (racingMode.active) racingMode.stop();
  const token = (raceWaiting = []);
  const go = () => {
    if (raceWaiting !== token) return; // left in the meantime
    raceWaiting = null;
    $('royale-loading')?.remove();
    if (screen !== 'race') return;
    racingMode.start({ initState, localCode: profile.code, isSimHost, quality: profile.quality });
    for (const m of token) racingMode.handleNetworkMessage(m);
  };
  if (royaleAssetsReady) go();
  else {
    showMatchLoading('CALVANICO GP', 'Preparo la pista…');
    Promise.race([loadRoyaleAssets(), new Promise((r) => setTimeout(r, 10000))]).then(go);
  }
  const botCount = Array.isArray(initState?.activeRaceEntities) ? initState.activeRaceEntities.length : 0;
  const ffTxt = initState?.friendlyFire !== false ? 'Scontri ON (Puoi spingere le auto!)' : 'Scontri OFF (Modalità Ghost)';
  const diffLabel = (RACE_DIFFICULTIES[initState?.difficulty || initState?.raceDifficulty] || RACE_DIFFICULTIES.normal).label;
  addRaceFeed(`🏁 CALVANICO GP · ${diffLabel} · ${botCount} Bot · ${ffTxt} · Usa [E / Click] per Oggetti!`, '#f5c518');
}

function beginHostDraft() {
  if (!isHost) return;
  const notReady = lobbyMembers.filter((m) => !m.isHost && !m.ready);
  if (notReady.length > 0) {
    showToast(`Aspetta che siano pronti: ${notReady.map((m) => m.name).join(', ')}`, '#f59e0b');
    return;
  }

  // Calvanico Royale: straight onto the flying school bus
  if (roomSettings.mode === 'royale') {
    const rank = getRoyaleProfile().rank;
    const royaleInit = buildRoyaleInitState({
      members: lobbyMembers,
      settings: { ...roomSettings, rankIdx: rank.idx },
    });
    net.send({ type: 'START_GAME', initState: royaleInit, settings: roomSettings });
    startRoyaleMatch(royaleInit, true);
    return;
  }

  // Calvanico GP Racing Mode launches straight to the grid (no survival armory draft!)
  if (roomSettings.mode === 'racing') {
    const membersWithCar = lobbyMembers.map((m) =>
      m.code === profile.code
        ? {
            ...m,
            carConfig: sanitizeCarConfig(profile.carConfig),
            vehicleType: sanitizeVehicleType(profile.vehicleType),
            bikeConfig: sanitizeBikeConfig(profile.bikeConfig),
          }
        : m
    );
    const raceInit = buildRaceInitState({ members: membersWithCar, settings: roomSettings });
    net.send({ type: 'START_GAME', initState: raceInit, settings: roomSettings });
    startRacingMatch(raceInit, true);
    return;
  }

  const check = isNightUnlockedForSquad(roomSettings.night, lobbyMembers, profile.groupCleared);
  if (!check.unlocked) {
    showToast(`Notte ${roomSettings.night} bloccata! ${check.reason}`, '#ef4444');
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
  if (initState && initState.mode === 'racing') {
    startRacingMatch(initState, isSimHost);
    return;
  }
  if (initState && initState.mode === 'royale') {
    startRoyaleMatch(initState, isSimHost);
    return;
  }
  draftActive = false;
  setOptionDrawerOpen(false);
  setEmoteWheelOpen(false);
  if (carConfigurator && carConfigurator.isOpen) carConfigurator.close();
  if ($('lobby-top-nav')) $('lobby-top-nav').style.display = 'none';
  if ($('locker-panel')) $('locker-panel').style.display = 'none';
  if ($('arsenal-panel')) $('arsenal-panel').style.display = 'none';
  if ($('liveries-panel')) $('liveries-panel').style.display = 'none';
  $('draft-screen').style.display = 'none';
  $('lobby-ui').style.display = 'none';
  $('bottom-center-lobby').style.display = 'none';
  $('end-screen').style.display = 'none';
  $('hud').style.display = 'none';

  screen = 'loading';
  stopDanceMusic();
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
  nightPreparing = true;
  nightSyncWaiting = null;
  await new Promise((r) => requestAnimationFrame(r));
  // never keep the others waiting for a slow connection
  if (!nightAssetsReady) await Promise.race([loadNightAssets(), new Promise((r) => setTimeout(r, 8000))]);

  nightPreparing = false;
  prepareGameWorld(initState, spectateOnly);
  if (nightSyncWaiting) applyWorldSyncLocal(nightSyncWaiting);
  nightSyncWaiting = null;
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
  stopDanceMusic();
  gameStatus = 'playing';
  mobileControls?.setScreen('game');
  mobileControls?.setModalBlocked(false);

  // Pointer Lock requires a direct user gesture on PC; on mobile bypass it completely
  const pb = $('pause-banner');
  if (pb) pb.style.display = !spectateOnly && !pointerLocked && !mobileControls?.isMobileActive() ? 'block' : 'none';

  if (spectateOnly) {
    addFeed('👁️ Modalità Spettatore attiva — stai osservando la squadra in partita. Premi [P] per il menu.', '#38bdf8');
  } else {
    addFeed(
      `🔦 Notte ${initState.night} avviata (${(GAME_DIFFICULTIES[initState.difficulty] || GAME_DIFFICULTIES.normal).label}) · Fuoco Amico ${initState.friendlyFire ? 'ATTIVO' : 'OFF'}!`,
      '#f5c518'
    );
    if (initState.endless) {
      addFeed('♾️ NOTTE INFINITA: il cancello resta sigillato. Ogni ondata i Professori accelerano e arrivano rinforzi!', '#a78bfa');
    }
  }
}

function prepareGameWorld(initState, spectateOnly = false) {
  setActiveNightMap(initState.night || roomSettings.night || 1);
  roomSettings.night = initState.night || roomSettings.night;
  roomSettings.difficulty = initState.difficulty || roomSettings.difficulty;
  roomSettings.friendlyFire = !!initState.friendlyFire;
  roomSettings.endless = !!initState.endless;
  clientEndlessWave = initState.endlessWave || 1;
  const objTitle = document.querySelector('#objectives h3');
  if (objTitle) objTitle.textContent = roomSettings.endless ? '♾️ Notte Infinita' : 'Obiettivi Fuga';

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
  gameCctv = Array.isArray(initState.cctv)
    ? initState.cctv.map((c) => ({ ...c }))
    : CCTV_CAMERAS.map((c, idx) => ({ id: c.id, idx, name: c.name, lureUses: 0, broken: false, punchedBy: null, punchUntil: 0 }));
  // Deep-clone players so hostState.players and clientPlayers never alias each other!
  clientPlayers = {};
  for (const [k, p] of Object.entries(initState.players || {})) {
    const mem = lobbyMembers.find((m) => m.code === k);
    clientPlayers[k] = {
      ...p,
      skin: p.skin || mem?.skin || 'guard',
      custom: p.custom ? { ...p.custom } : mem?.custom ? { ...mem.custom } : null,
      colorIdx: typeof p.colorIdx === 'number' ? p.colorIdx : mem?.colorIdx,
    };
  }
  clientEntities = (initState.entities || []).map((e) => ({ ...e }));
  clientEntityById.clear();
  for (const ent of clientEntities) {
    if (ent && ent.id) clientEntityById.set(ent.id, ent);
  }
  lastTeamHudSig = '';
  lastWorldPropsSig = '';
  lastWorldTrapsSig = '';
  lastWorldCctvSig = '';
  lastWorldObjSig = '';
  matchStartedAt = initState.startedAt || Date.now();
  lastFixedFusesCount = Object.values(gameFuses).filter((f) => f.fixed).length;
  activePings = [];
  clearTeammateMarkers();

  const me = clientPlayers[profile.code];
  const spTile = tileCenter(1, 1);
  localPlayer.x = me ? me.x : spTile.x;
  localPlayer.z = me ? me.z : spTile.z;
  localPlayer.yaw = -2.36; // towards the middle of the office, not the wall
  localPlayer.pitch = 0;
  localPlayer.alive = !spectateOnly;
  localPlayer.downed = false;
  localPlayer.bleedout = 28;
  localPlayer.hp = spectateOnly ? 0 : 100;
  localPlayer.selfRevives = me ? (me.selfRevives ?? 0) : 0;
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
  setTabletOpen(false);
  ingameMenuOpen = false;
  optionDrawerOpen = false;
  $('tablet-overlay').style.display = 'none';
  $('locker-overlay').style.display = 'none';
  $('downed-banner').style.display = 'none';
  $('spectator-hud').style.display = spectateOnly ? 'block' : 'none';
  $('jumpscare-hud').style.display = 'none';
  $('held-prop-hud').style.display = 'none';
  if ($('option-drawer')) $('option-drawer').classList.remove('open');
  if ($('option-drawer-backdrop')) $('option-drawer-backdrop').style.display = 'none';

  {
    const hintEl = $('controls-hint');
    if (hintEl) {
      hintEl.classList.remove('hint-faded');
      clearTimeout(hintEl._fadeTimer);
      hintEl._fadeTimer = setTimeout(() => hintEl.classList.add('hint-faded'), 22000);
    }
  }
  activeLoadout = getLoadoutArray(profile.loadoutCfg);
  activeSlot = 0;
  localAmmo = buildStartAmmoMap(activeLoadout, roomSettings.night, roomSettings.difficulty);
  localMag = {};
  reloadState = {};
  for (const id of activeLoadout) {
    const wDef = WEAPONS[id];
    if (wDef && wDef.magSize) {
      // Start with a full magazine in the gun plus about half the starting ammo in reserve;
      // after that the reserve only grows from ammo boxes.
      localMag[id] = wDef.magSize;
      localAmmo[id] = Math.ceil((localAmmo[id] || 0) * 0.5);
    }
  }
  weaponCooldowns = {};
  pingCooldownUntil = 0;
  bloodFlash = 0;
  screenShake = 0;
  jumpscareEndAt = 0;

  engine.lobbyGroup.visible = false;
  engine.gameGroup.visible = true;
  engine.setLobbyViewMode('lobby');
  engine.buildGameWorld({ ...initState, players: clientPlayers }, profile.code);
  engine.applyPlayerLiveries(activeLoadout, profile.liveries);
  engine.setActiveWeapon(activeLoadout[activeSlot]);

  minimap.reset();
  cctv.setCamera(0);
  rebuildCCTVButtons();

  renderObjectivesHUD($('objectives-list'), gameKeys, gameDoors, gameFuses, roomSettings.endless ? { wave: clientEndlessWave } : null);
  renderTeamHUD($('team-status'), clientPlayers, profile.code);
  refreshHotbar(performance.now());
  updateZoneLabel();
  hudEditor?.applyToLiveDOM('game');
}

function launchHostMatchAfterDraft() {
  if (!isHost) return;
  isSimHost = true;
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
    cctv: hostState.cctv,
  };
  net.send(payload);
  applyWorldSyncLocal(payload);
}

function handleCctvCamEventLocal(msg) {
  if (!msg) return;
  const idx = msg.camIdx ?? 0;
  const cam = CCTV_CAMERAS[idx];
  const camName = msg.camName || cam?.name || `CAM-0${idx + 1}`;
  if (!gameCctv[idx] && cam) {
    gameCctv[idx] = { id: cam.id, idx, name: cam.name, lureUses: 0, broken: false, punchedBy: null, punchUntil: 0 };
  }
  if (msg.phase === 'suspicious') {
    if (gameCctv[idx]) gameCctv[idx].lureUses = Math.max(1, gameCctv[idx].lureUses || 0);
    showHorrorEventBanner(`⚠️ GLI ANIMATRONIC SI STANNO INSOSPETTENDO DI ${camName.toUpperCase()}!`, 'warn', 3400);
    addFeed(`⚠️ Gli animatronic si stanno insospettendo di ${camName}... un altro richiamo li farà impazzire!`, '#f59e0b');
    rebuildCCTVButtons();
  } else if (msg.phase === 'rush') {
    if (gameCctv[idx]) gameCctv[idx].lureUses = Math.max(2, gameCctv[idx].lureUses || 0);
    showHorrorEventBanner(`🚨 ALLARME! TUTTI GLI ANIMATRONIC STANNO CORRENDO VERSO ${camName.toUpperCase()}!`, 'danger', 3600);
    addFeed(`🚨 TUTTI gli animatronic hanno scoperto il trucco e stanno caricando ${camName}!`, '#ef4444');
    rebuildCCTVButtons();
  } else if (msg.phase === 'smashed') {
    if (gameCctv[idx]) {
      gameCctv[idx].broken = true;
      gameCctv[idx].punchedBy = msg.entityName || 'Animatronic';
      gameCctv[idx].punchUntil = performance.now() + 1450;
    }
    engine?.triggerCameraSmashFx(idx);
    playCameraSmash();
    if (tabletOpen && cctv && cctv.activeCamIndex === idx) {
      screenShake = Math.max(screenShake, 0.9);
    }
    showHorrorEventBanner(`💥 ${(msg.entityName || 'UN ANIMATRONIC').toUpperCase()} HA DISTRUTTO ${camName.toUpperCase()} CON UN PUGNO! SEGNALE PERSO!`, 'broken', 3800);
    addFeed(`💥 ${msg.entityName || 'Un animatronic'} ha tirato un pugno a ${camName} e l'ha distrutta definitivamente!`, '#ef4444');
    rebuildCCTVButtons();
  }
}

function handleDoorBangEventLocal(msg) {
  if (!msg) return;
  engine?.triggerDoorBangFx(msg.doorId);
  const dist = Math.hypot((localPlayer.x || 0) - (msg.x || 0), (localPlayer.z || 0) - (msg.z || 0));
  if (dist < 18) {
    playDoorBreach(false);
    screenShake = Math.max(screenShake, dist < 8 ? 0.32 : 0.14);
  }
}

function handleDoorBreachEventLocal(msg) {
  if (!msg) return;
  const doorLabel = msg.doorLabel || 'Porta';
  const count = msg.breachCount || 1;
  const maxB = msg.maxBreaches || 2;
  const broken = !!msg.broken;
  engine?.triggerDoorBreachFx(msg.doorId, count, broken);
  playDoorBreach(broken);
  const dist = Math.hypot((localPlayer.x || 0) - (msg.x || 0), (localPlayer.z || 0) - (msg.z || 0));
  if (dist < 16) {
    screenShake = Math.max(screenShake, broken ? 0.85 : 0.45);
  }
  if (broken) {
    showHorrorEventBanner(`💥 ${(msg.entityName || 'ANIMATRONIC').toUpperCase()} HA DISTRUTTO ${doorLabel.toUpperCase()} (${maxB}/${maxB})!`, 'broken', 3600);
    addFeed(`💥 ${msg.entityName || 'Animatronic'} ha distrutto ${doorLabel} definitivamente (${maxB}/${maxB})!`, '#ef4444');
    if (dist < 10 && localPlayer.alive && !localPlayer.downed && !inLocker && !tabletOpen) {
      playCinematicSting();
    }
  } else {
    showHorrorEventBanner(`🚪 ${(msg.entityName || 'ANIMATRONIC').toUpperCase()} HA SFONDATO ${doorLabel.toUpperCase()} (${count}/${maxB})!`, 'warn', 2800);
    addFeed(`🚪 ${msg.entityName || 'Animatronic'} ha sfondato ${doorLabel} (${count}/${maxB})!`, '#f59e0b');
  }
}

function handleLockerAmbushEventLocal(msg) {
  if (!msg) return;
  if (typeof msg.lockerIdx === 'number') {
    engine?.triggerLockerBust(msg.lockerIdx);
  }
  playLockerBust();
  playCharacterCue(msg.entityId || 'gaudieri');
  showHorrorEventBanner(`🚪😱 ${(msg.entityName || 'ANIMATRONIC').toUpperCase()} È SBUCATO FUORI DA UN ARMADIETTO!`, 'danger', 3400);
  addFeed(`😱 AGGUATO DALL'ARMADIETTO! ${msg.entityName || 'Un animatronic'} ha sfondato lo sportello!`, '#ef4444');
  const dist = Math.hypot((localPlayer.x || 0) - (msg.x || 0), (localPlayer.z || 0) - (msg.z || 0));
  if (dist < 12 && localPlayer.alive && !localPlayer.downed && !inLocker && !tabletOpen) {
    screenShake = Math.max(screenShake, 0.72);
    playCinematicSting();
  }
}

function hostHandleCctvLure(playerCode, camIdx) {
  if (!hostState) return;
  const idx = Math.max(0, Math.min(CCTV_CAMERAS.length - 1, parseInt(camIdx, 10) || 0));
  const cam = CCTV_CAMERAS[idx];
  if (!cam) return;
  if (!Array.isArray(hostState.cctv) || !hostState.cctv[idx]) {
    hostState.cctv = CCTV_CAMERAS.map((c, i) => ({ id: c.id, idx: i, name: c.name, lureUses: 0, broken: false, punchedBy: null, punchUntil: 0 }));
  }
  const st = hostState.cctv[idx];
  if (st.broken) return;

  st.lureUses = (st.lureUses || 0) + 1;
  const sender = hostState.players[playerCode];
  const senderName = sender?.name || 'Operatore';
  hostState.decoys.push({ x: cam.x, z: cam.z, born: performance.now() });

  if (st.lureUses === 1) {
    const luredRes = applySoundLure(hostState.entities, cam.x, cam.z, 58, 9.5, hostState.doors);
    const luredCount = luredRes?.luredIds?.length || 0;
    const ev = { type: 'CCTV_CAM_EVENT', phase: 'suspicious', camIdx: idx, camName: cam.name };
    net.send(ev);
    handleCctvCamEventLocal(ev);
    hostEmitEvent(`🔊 ${senderName} ha suonato la sirena su ${cam.name} (${luredCount} prof attirati · 1/2)`, '#38bdf8');
  } else {
    applySoundLure(hostState.entities, cam.x, cam.z, 120, 18.0, hostState.doors, null, { forceAll: true, destroyCamIdx: idx });
    const ev = { type: 'CCTV_CAM_EVENT', phase: 'rush', camIdx: idx, camName: cam.name };
    net.send(ev);
    handleCctvCamEventLocal(ev);
  }
  hostSyncWorld();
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
      me.adrenalineStock = Math.max(0, localAmmo.adrenaline || 0);
    }

    const nightDef = DIFFICULTIES.find((d) => d.night === hostState.night) || DIFFICULTIES[0];
    const diffDef = GAME_DIFFICULTIES[hostState.difficulty] || GAME_DIFFICULTIES.normal;

    // Progressive in-match escalation: the Professors grow steadily more aggressive
    // the longer the night drags on, just like the classic formula — capped at +22%.
    const matchElapsedMin = Math.max(0, (Date.now() - (hostState.startedAt || Date.now())) / 60000);
    let escalationMult = 1 + Math.min(0.22, matchElapsedMin * 0.028);
    if (hostState.endless) {
      const wave = 1 + Math.floor(matchElapsedMin / ENDLESS_WAVE_MIN);
      if (wave > (hostState.endlessWave || 1)) {
        hostState.endlessWave = wave;
        hostEndlessNextWave(wave);
      }
      escalationMult = 1 + Math.min(0.6, ((hostState.endlessWave || 1) - 1) * 0.065);
    } else if (!hostState.escalationWarned1 && matchElapsedMin >= 3) {
      hostState.escalationWarned1 = true;
      hostEmitEvent('⚠️ I Professori iniziano a muoversi più in fretta...', '#f97316');
    }
    if (!hostState.endless && !hostState.escalationWarned2 && matchElapsedMin >= 6.5) {
      hostState.escalationWarned2 = true;
      hostEmitEvent('🔴 ALLERTA MASSIMA: i Professori sono scatenati!', '#dc2626');
    }
    const totalSpeedMult = (nightDef.speedMult || 1) * (diffDef.enemySpeedMult || 1) * escalationMult;

    // Decrement invulnerability timers (cinematic ambush grace & spawn protection)
    for (const p of Object.values(hostState.players)) {
      if ((p.invulnTimer || 0) > 0) {
        p.invulnTimer = Math.max(0, p.invulnTimer - dt);
      }
    }

    // Check delayed solo-instant-defeat jumpscare finish
    if (hostState.pendingDefeatAt && now >= hostState.pendingDefeatAt) {
      const killer = hostState.pendingDefeatKiller || hostState.entities[0]?.id || 'gaudieri';
      hostState.pendingDefeatAt = 0;
      hostFinishMatch(false, killer);
      return;
    }

    // Step AI (NOTE: ai.js passes (player, entity) to onCatchPlayer, onLockerCheck, onLungeStart!)
    stepEntitiesAI({
      entities: hostState.entities,
      players: hostState.players,
      doors: hostState.doors,
      traps: hostState.traps,
      fuses: hostState.fuses,
      keys: hostState.keys,
      lockers: LOCKERS,
      ceilingVents: CEILING_VENT_SPOTS,
      speedMult: totalSpeedMult,
      dt,
      onCatchPlayer: (p, ent) => {
        if (!p || !p.alive || p.downed) return;
        if ((p.invulnTimer || 0) > 0) return;
        if (now - (p.lastHitAt || 0) < 900) return;
        p.lastHitAt = now;
        const spec = ENTITIES[ent.id] || ENTITIES.gaudieri;
        const baseDmg = spec.attackDamage || 50;
        const dmg = Math.round(baseDmg * (diffDef.damageMult || 1));
        p.hp = Math.max(0, (p.hp ?? 100) - dmg);
        hostBroadcastBlood(p.x, 1.25, p.z, false, 1.4);

        if (p.hp <= 0) {
          const otherAlive = Object.values(hostState.players).some((o) => !isSameCode(o.code, p.code) && o.alive);
          const hasReviveKit = (p.selfRevives || 0) > 0 || (p.adrenalineStock || 0) > 0;
          p.caughtBy = ent.id;

          if (!otherAlive && !hasReviveKit) {
            // SOLO INSTANT DEFEAT: no teammates alive & no Adrenaline kit -> skip crawl countdown!
            p.alive = false;
            p.downed = false;
            p.bleedout = 0;
            hostState.pendingDefeatAt = now + 1750;
            hostState.pendingDefeatKiller = ent.id;
            hostEmitEvent(`☠️ ${ent.name} ti ha preso! Nessun kit di rianimazione: HAI PERSO!`, '#dc2626');
            if (p.code === profile.code) {
              localPlayer.hp = 0;
              localPlayer.alive = false;
              localPlayer.downed = false;
              localPlayer.bleedout = 0;
              triggerJumpscareLocal(ent.id, true);
            } else {
              net.send({ type: 'JUMPSCARE', targetCode: p.code, entityId: ent.id, fatal: true });
            }
          } else {
            p.downed = true;
            p.bleedout = 28;
            hostEmitEvent(`🩸 ${ent.name} ha abbattuto ${p.name}! Correte a rianimarlo!`, '#ef4444');
            if (p.code === profile.code) {
              localPlayer.hp = 0;
              localPlayer.downed = true;
              localPlayer.bleedout = 28;
              triggerJumpscareLocal(ent.id, false);
            } else {
              net.send({ type: 'JUMPSCARE', targetCode: p.code, entityId: ent.id, fatal: false });
            }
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
      onVentDrop: ({ phase, vent, entity }) => {
        if (!vent || !entity) return;
        const payload = {
          type: 'VENT_DROP_EVENT',
          phase,
          ventId: vent.id,
          x: vent.x,
          z: vent.z,
          entityId: entity.id,
          entityName: entity.name,
        };
        net.send(payload);
        handleVentDropEventLocal(payload);
        if (phase === 'drop') {
          for (const pl of Object.values(hostState.players)) {
            if (pl.alive && !pl.downed && Math.hypot(pl.x - vent.x, pl.z - vent.z) < 9.5) {
              pl.invulnTimer = Math.max(pl.invulnTimer || 0, 1.85);
            }
          }
          hostEmitEvent(`😱 ${entity.name} è piombato dal condotto in ${vent.zone || 'corridoio'}! SCAPPA!`, '#ef4444');
        }
      },
      onDoorBang: ({ entity, door, breachHp }) => {
        if (!door || !entity) return;
        const payload = {
          type: 'DOOR_BANG_EVENT',
          doorId: door.id,
          x: door.x,
          z: door.z,
          breachHp: Math.round((breachHp ?? 1) * 100) / 100,
          entityId: entity.id,
          entityName: entity.name,
        };
        net.send(payload);
        handleDoorBangEventLocal(payload);
      },
      onDoorBreach: ({ entity, door, breachCount, broken, maxBreaches }) => {
        if (!door || !entity) return;
        const payload = {
          type: 'DOOR_BREACH_EVENT',
          doorId: door.id,
          doorLabel: door.label || 'Porta',
          x: door.x,
          z: door.z,
          breachCount,
          maxBreaches: maxBreaches || door.maxBreaches || 2,
          broken: !!broken,
          entityId: entity.id,
          entityName: entity.name,
        };
        net.send(payload);
        handleDoorBreachEventLocal(payload);
        hostSyncWorld();
      },
      onLockerAmbush: ({ entity, locker, lockerIdx, targetPlayer }) => {
        if (!locker || !entity) return;
        if (targetPlayer) {
          targetPlayer.invulnTimer = Math.max(targetPlayer.invulnTimer || 0, 1.95);
        }
        const payload = {
          type: 'LOCKER_AMBUSH_EVENT',
          lockerIdx,
          x: locker.x,
          z: locker.z,
          entityId: entity.id,
          entityName: entity.name,
        };
        net.send(payload);
        handleLockerAmbushEventLocal(payload);
      },
      onCameraSmash: ({ entity, camIdx }) => {
        if (!entity || typeof camIdx !== 'number') return;
        if (!Array.isArray(hostState.cctv) || !hostState.cctv[camIdx]) return;
        const st = hostState.cctv[camIdx];
        if (st.broken) return;
        st.broken = true;
        st.punchedBy = entity.name;
        st.punchUntil = performance.now() + 1450;
        const payload = {
          type: 'CCTV_CAM_EVENT',
          phase: 'smashed',
          camIdx,
          camName: st.name || CCTV_CAMERAS[camIdx]?.name || `CAM-0${camIdx + 1}`,
          entityId: entity.id,
          entityName: entity.name,
        };
        net.send(payload);
        handleCctvCamEventLocal(payload);
        hostSyncWorld();
      },
      onAmbushBurst: (ent, chased) => {
        if (!ent) return;
        playCharacterCue(ent.id);
        showHorrorEventBanner(`⚡ AGGUATO! ${ent.name.toUpperCase()} È SBUCATO DALL'OMBRA!`, 'danger', 2600);
        hostEmitEvent(`⚡ AGGUATO! ${ent.name} è sbucato dall'ombra contro ${chased?.name || 'la squadra'}!`, '#f97316');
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
        !hostState.endless &&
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
          b.takenAt = now;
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
          c.takenAt = now;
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
          a.takenAt = now;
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
          m.takenAt = now;
          worldDirty = true;
          p.hp = Math.min(100, (p.hp ?? 100) + 60);
          if (isSameCode(p.code, profile.code)) {
            localPlayer.hp = p.hp;
            playMedkitUse();
            addFeed('🩹 Medikit raccolto! (+60 HP)', '#4ade80');
          } else {
            net.send({ type: 'GIVE_MEDKIT', targetCode: p.code, hp: p.hp, selfRevives: p.selfRevives ?? 0 });
          }
        }
      }
    }

    // Supply respawn: batteries/coffees/ammo crates/medkits reappear after a cooldown
    const RESPAWN_MS = { battery: 75000, coffee: 70000, ammo: 95000, medkit: 110000 };
    for (const b of hostState.batteries) {
      if (b.taken && now - (b.takenAt || 0) > RESPAWN_MS.battery) {
        b.taken = false;
        b.takenAt = 0;
        worldDirty = true;
      }
    }
    for (const c of hostState.coffees) {
      if (c.taken && now - (c.takenAt || 0) > RESPAWN_MS.coffee) {
        c.taken = false;
        c.takenAt = 0;
        worldDirty = true;
      }
    }
    for (const a of hostState.ammos) {
      if (a.taken && now - (a.takenAt || 0) > RESPAWN_MS.ammo) {
        a.taken = false;
        a.takenAt = 0;
        worldDirty = true;
      }
    }
    for (const m of hostState.medkits) {
      if (m.taken && now - (m.takenAt || 0) > RESPAWN_MS.medkit) {
        m.taken = false;
        m.takenAt = 0;
        worldDirty = true;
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
    if (aliveCount <= 0 && !hostState.pendingDefeatAt) {
      const killer = hostState.pendingDefeatKiller || hostState.entities[0]?.id || 'gaudieri';
      hostFinishMatch(false, killer);
      return;
    }

    // Broadcast FAST_TICK (smooth 20 Hz up to 6 players, adaptive 10 Hz for 7-8 players)
    syncCounter++;
    const playerList = Object.values(hostState.players);
    const shouldRelayNet = playerList.length <= 6 || syncCounter % 2 === 0;
    const doorBreachList = Object.values(hostState.doors || {})
      .filter((d) => d && (d.closable || d.broken))
      .map((d) => ({
        id: d.id,
        o: d.open !== false ? 1 : 0,
        bc: d.breachCount || 0,
        br: d.broken ? 1 : 0,
        hp: Math.round((typeof d.breachHp === 'number' ? d.breachHp : 1) * 100) / 100,
        by: d.breachingBy || null,
        byn: d.breachingByName || null,
      }));
    const doorSig = doorBreachList.map((d) => `${d.id}:${d.o}:${d.bc}:${d.br}:${d.hp}:${d.by || ''}`).join('|');
    const includeDoors = doorSig !== hostState._lastDoorTickSig || syncCounter % 4 === 0;
    if (includeDoors) hostState._lastDoorTickSig = doorSig;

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
        sr: p.selfRevives ?? 0,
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
        fr: e.frozenTimer > 0 ? 1 : 0,
        hf: Math.round((e.hitFlash || 0) * 10) / 10,
        dy: Math.round((e.dropAnimY || 0) * 100) / 100,
      })),
      ...(includeDoors ? { dr: doorBreachList } : {}),
    };
    if (hostState.endless) fastTick.wv = hostState.endlessWave || 1;
    if (shouldRelayNet) net.send(fastTick);
    applyFastTickLocal(fastTick);

    // Periodic safety WORLD_SYNC every 8s (worldDirty still syncs immediately on any change!)
    if (syncCounter % 160 === 0) hostSyncWorld();
  }, 50);
}

function stopHostSimulationLoops() {
  if (hostTicker) {
    if (typeof hostTicker === 'function') hostTicker();
    else if (typeof hostTicker.stop === 'function') hostTicker.stop();
    hostTicker = null;
  }
}

// ♾️ Each new wave: refill every supply, and every 2nd wave a Professor not yet hunting joins in.
function hostEndlessNextWave(wave) {
  if (!hostState) return;
  for (const list of [hostState.batteries, hostState.coffees, hostState.ammos, hostState.medkits]) {
    for (const item of list || []) {
      item.taken = false;
      item.takenAt = 0;
    }
  }
  let reinforcement = null;
  if (wave % 2 === 0) {
    const nextId = ENTITY_ORDER.find((id) => !hostState.entities.some((e) => e.id === id));
    if (nextId) {
      const ent = createEntityState(nextId);
      ent.invulnTimer = 0;
      hostState.entities.push(ent);
      reinforcement = ENTITIES[nextId]?.name || nextId;
    }
  }
  hostEmitEvent(
    reinforcement
      ? `♾️ ONDATA ${wave}! 👹 RINFORZI: ${reinforcement} si unisce alla caccia! Rifornimenti ricomparsi.`
      : `♾️ ONDATA ${wave}! I Professori accelerano — rifornimenti ricomparsi in tutto l'Istituto.`,
    wave >= 6 ? '#dc2626' : '#a78bfa'
  );
  clientEndlessWave = wave;
  hostSyncWorld();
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
    endless: !!hostState.endless,
    wave: hostState.endlessWave || 1,
  };
  net.send(payload);

  if (won && !hostState.endless) {
    const gKey = getGroupKeyFromMembers(lobbyMembers);
    const set = new Set(profile.groupCleared[gKey] || []);
    set.add(hostState.night);
    profile.groupCleared[gKey] = Array.from(set).sort((a, b) => a - b);
    saveProfile();
    if (authSession.firebaseUser?.uid) {
      flushCloudProfileSave(authSession.firebaseUser.uid, profile).catch(() => {});
    }
    net.send({ type: 'GROUP_PROGRESS', groupKey: gKey, clearedNights: profile.groupCleared[gKey] });
  }
  showEndScreen(payload);
}

// =========================================================
// LOCAL CLIENT SYNC HANDLERS (Velocity-assisted + Dirty-checked)
// =========================================================
let lastTeamHudSig = '';
let lastWorldPropsSig = '';
let lastWorldTrapsSig = '';
let lastWorldCctvSig = '';
let lastWorldObjSig = '';
const clientEntityById = new Map();

function wrapAngleRad(a) {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function applyFastTickLocal(msg) {
  if (!msg || screen !== 'game') return;
  const tickNow = performance.now();
  if (Array.isArray(msg.p)) {
    const activeCodes = new Set();
    for (const item of msg.p) {
      const isMe = isSameCode(item.c, profile.code);
      if (!isMe) activeCodes.add(item.c);
      const mem = lobbyMembers.find((m) => isSameCode(m.code, item.c));
      const prev = clientPlayers[item.c] || {
        code: item.c,
        name: mem?.name || item.c,
        skin: mem?.skin || 'guard',
        custom: mem?.custom ? { ...mem.custom } : null,
        colorIdx: mem?.colorIdx,
      };
      if (!prev.skin && mem?.skin) prev.skin = mem.skin;
      if (!prev.custom && mem?.custom) prev.custom = { ...mem.custom };
      if (typeof prev.colorIdx !== 'number' && typeof mem?.colorIdx === 'number') prev.colorIdx = mem.colorIdx;
      prev.x = item.x;
      prev.z = item.z;
      prev.yaw = item.y;
      prev.pitch = item.pi || 0;
      prev.alive = !!item.a;
      prev.downed = !!item.d;
      prev.bleedout = item.bl;
      prev.hp = item.hp;
      prev.selfRevives = item.sr ?? 0;
      prev.crouching = !!item.cr;
      prev.hiding = !!item.hi;
      prev.flashOn = !!item.fl;
      prev.heldPropId = item.hpId || null;
      prev.heldPropType = item.hpTp || null;
      clientPlayers[item.c] = prev;

      if (isMe) {
        // Ensure our own character NEVER has a lagging remote 3D mesh!
        if (engine && engine.remoteMeshes[item.c]) {
          engine.gameGroup.remove(engine.remoteMeshes[item.c]);
          delete engine.remoteMeshes[item.c];
        }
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
        const u = rm.userData;
        const dtTick = u.lastTickAt ? (tickNow - u.lastTickAt) / 1000 : 0;
        if (dtTick > 0.015 && dtTick < 0.45 && typeof u.targetX === 'number' && typeof u.targetZ === 'number') {
          const dx = prev.x - u.targetX;
          const dz = prev.z - u.targetZ;
          if (Math.hypot(dx, dz) < 5.5) {
            u.vx = dx / dtTick;
            u.vz = dz / dtTick;
          } else {
            u.vx = 0;
            u.vz = 0;
            rm.position.x = prev.x;
            rm.position.z = prev.z;
          }
        } else {
          u.vx = 0;
          u.vz = 0;
        }
        u.lastTickAt = tickNow;
        u.targetX = prev.x;
        u.targetZ = prev.z;
        u.targetYaw = prev.yaw;
        u.targetPitch = prev.pitch;
        u.crouching = prev.crouching;
        u.downed = prev.downed;
        u.flashOn = !!prev.flashOn;
        const isBeingSpectated = !localPlayer.alive && isSameCode(spectatorTargetCode, prev.code);
        rm.visible = prev.alive && !prev.hiding && !isBeingSpectated;
        if (u.cone) u.cone.visible = prev.flashOn && !prev.downed && prev.alive && !isBeingSpectated;
      }
    }
    engine?.removeStaleRemotePlayers(activeCodes);
  }

  if (typeof msg.wv === 'number' && msg.wv !== clientEndlessWave) {
    clientEndlessWave = msg.wv;
    lastWorldObjSig = '';
    renderObjectivesHUD($('objectives-list'), gameKeys, gameDoors, gameFuses, roomSettings.endless ? { wave: clientEndlessWave } : null);
  }

  if (Array.isArray(msg.e)) {
    const seenIds = new Set();
    let listChanged = msg.e.length !== clientEntities.length;
    for (const e of msg.e) {
      seenIds.add(e.id);
      let rec = clientEntityById.get(e.id);
      if (!rec) {
        rec = {
          id: e.id,
          x: e.x,
          z: e.z,
          vx: 0,
          vz: 0,
          lastTickAt: tickNow,
          yaw: e.y,
          mode: e.m,
          hp: e.hp,
          maxHp: e.mhp,
          eyesOpen: !!e.eo,
          ko: !!e.ko,
          stunned: !!e.st,
          frozen: !!e.fr,
          hitFlash: e.hf || 0,
          dropY: e.dy || 0,
        };
        clientEntityById.set(e.id, rec);
        listChanged = true;
      } else {
        const dtTick = rec.lastTickAt ? (tickNow - rec.lastTickAt) / 1000 : 0;
        if (dtTick > 0.015 && dtTick < 0.45) {
          const dx = e.x - rec.x;
          const dz = e.z - rec.z;
          if (Math.hypot(dx, dz) < 6.0) {
            rec.vx = dx / dtTick;
            rec.vz = dz / dtTick;
          } else {
            rec.vx = 0;
            rec.vz = 0;
          }
        } else {
          rec.vx = 0;
          rec.vz = 0;
        }
        rec.lastTickAt = tickNow;
        rec.x = e.x;
        rec.z = e.z;
        rec.yaw = e.y;
        rec.mode = e.m;
        rec.hp = e.hp;
        rec.maxHp = e.mhp;
        rec.eyesOpen = !!e.eo;
        rec.ko = !!e.ko;
        rec.stunned = !!e.st;
        rec.frozen = !!e.fr;
        rec.hitFlash = e.hf || 0;
        rec.dropY = e.dy || 0;
      }
    }
    for (const id of Array.from(clientEntityById.keys())) {
      if (!seenIds.has(id)) {
        clientEntityById.delete(id);
        listChanged = true;
      }
    }
    if (listChanged) {
      clientEntities = Array.from(clientEntityById.values());
    }
  }

  if (Array.isArray(msg.dr) && gameDoors) {
    for (const item of msg.dr) {
      const d = gameDoors[item.id];
      if (!d) continue;
      const wasOpen = d.open !== false;
      d.open = !!item.o;
      d.breachCount = item.bc || 0;
      d.broken = !!item.br;
      d.breachHp = typeof item.hp === 'number' ? item.hp : 1;
      d.breachingBy = item.by || null;
      d.breachingByName = item.byn || null;
      if (wasOpen && !d.open && !d.broken) {
        nudgeLocalOutOfClosedDoor(d);
      }
    }
  }

  // Dirty-check team HUD to avoid 20Hz DOM rebuilds causing frame stutters!
  const sig = Object.values(clientPlayers)
    .map((p) => `${p.code}:${p.alive ? 1 : 0}:${p.downed ? 1 : 0}:${Math.round(p.hp ?? 0)}:${Math.ceil(p.bleedout || 0)}:${p.heldPropType || ''}`)
    .join('|');
  if (sig !== lastTeamHudSig) {
    lastTeamHudSig = sig;
    renderTeamHUD($('team-status'), clientPlayers, profile.code);
  }
}

function applyWorldSyncLocal(msg) {
  if (nightPreparing) {
    nightSyncWaiting = msg;
    return;
  }
  if (msg.keys) gameKeys = msg.keys;
  if (msg.doors) {
    const prevDoors = gameDoors || {};
    gameDoors = msg.doors;
    for (const [dk, d] of Object.entries(gameDoors)) {
      const prev = prevDoors[dk];
      if (d && !d.broken && d.unlocked && d.open === false && (!prev || prev.open !== false)) {
        nudgeLocalOutOfClosedDoor(d);
      }
    }
  }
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
    const propsSig = Object.values(gameProps)
      .map((p) => `${p.id}:${p.state || ''}:${Math.round((p.x || 0) * 10)},${Math.round((p.z || 0) * 10)}:${p.holder || ''}`)
      .join('|');
    if (propsSig !== lastWorldPropsSig) {
      lastWorldPropsSig = propsSig;
      engine?.syncThrowableProps(gameProps);
    }
  }
  if (msg.traps) {
    gameTraps = msg.traps;
    const trapsSig = Object.values(gameTraps)
      .map((t) => `${t.id}:${t.armed ? 1 : 0}:${t.triggered ? 1 : 0}:${Math.round((t.x || 0) * 10)},${Math.round((t.z || 0) * 10)}`)
      .join('|');
    if (trapsSig !== lastWorldTrapsSig) {
      lastWorldTrapsSig = trapsSig;
      engine?.syncShockTraps(gameTraps);
    }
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
  if (Array.isArray(msg.cctv)) {
    gameCctv = msg.cctv.map((c, idx) => ({
      ...c,
      punchUntil: gameCctv[idx]?.punchUntil || c.punchUntil || 0,
    }));
    const cctvSig = gameCctv.map((c) => `${c.id}:${c.broken ? 1 : 0}:${c.label || ''}`).join('|');
    if (cctvSig !== lastWorldCctvSig) {
      lastWorldCctvSig = cctvSig;
      rebuildCCTVButtons();
    }
  }

  // Sync pickup mesh visibility & door open/breach/broken states
  if (engine) {
    for (const [id, k] of Object.entries(gameKeys)) {
      if (engine.keyMeshes[id]) engine.keyMeshes[id].visible = !k.collected;
    }
    for (const [id, d] of Object.entries(gameDoors)) {
      const dm = engine.doorMeshes[id];
      if (dm) {
        dm.unlocked = !!d.unlocked;
        dm.open = !!d.open;
        dm.breachCount = d.breachCount || 0;
        dm.broken = !!d.broken;
      }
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

  const objSig = [
    Object.values(gameKeys).map((k) => `${k.id}:${k.collected ? 1 : 0}`).join(','),
    Object.values(gameDoors).map((d) => `${d.id}:${d.unlocked ? 1 : 0}:${d.broken ? 1 : 0}`).join(','),
    Object.values(gameFuses).map((f) => `${f.id}:${f.fixed ? 1 : 0}:${Math.round((f.progress || 0) * 20)}`).join(','),
    roomSettings.endless ? `w${clientEndlessWave}` : '',
  ].join('#');
  if (objSig !== lastWorldObjSig) {
    lastWorldObjSig = objSig;
    renderObjectivesHUD($('objectives-list'), gameKeys, gameDoors, gameFuses, roomSettings.endless ? { wave: clientEndlessWave } : null);
  }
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

let ammoHudFlashUntil = 0;
let ammoHudLastKey = '';
function refillAllLocalAmmo() {
  const gained = [];
  for (const id of activeLoadout) {
    const def = WEAPONS[id];
    // STRICTLY refill ranged firearms only — NEVER refill utilities (taser/flashbang/trap/emp/decoy)
    // or consumables (medkit_bag/adrenaline/ammo_pouch/energy_drink/battery_pack)!
    if (!def || def.melee || def.category !== 'weapon' || def.isItem || def.isUtility) continue;
    const cap = getWeaponMaxAmmo(id, roomSettings.night);
    const add = Math.max(def.ammoPerCrate || 2, def.magSize || 0);
    const before = localAmmo[id] || 0;
    localAmmo[id] = Math.min(cap, before + add);
    if (localAmmo[id] > before) gained.push(`+${localAmmo[id] - before} ${def.shortName || def.name || id}`);
  }
  playAmmoPickup();
  ammoHudFlashUntil = performance.now() + 900;
  addFeed(
    gained.length ? `📦 Cassa munizioni: ${gained.join(' · ')} (riserva)` : '📦 Munizioni armi già piene!',
    '#facc15'
  );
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
    const wLbl = def.weightLabel || 'Media';
    const extra = def.freeze ? ' · Congela' : '';
    lbl.textContent = `${def.icon} ${def.name.toUpperCase()} IN MANO (Spinta ${wLbl}${extra})`;
    hud.style.display = 'flex';
  } else {
    hud.style.display = 'none';
  }
}

let ventBannerTimeout = null;
function handleVentDropEventLocal({ phase, ventId, x, z, entityId, entityName }) {
  engine?.triggerCeilingVentAnim(ventId, phase);
  const banner = $('vent-ambush-banner');
  const dist = Math.hypot((localPlayer.x || 0) - (x || 0), (localPlayer.z || 0) - (z || 0));

  if (phase === 'rattle') {
    playVentRattle();
    showHorrorEventBanner('⚠️ GRIGLIA SUL SOFFITTO VIBRA... QUALCUNO STA SCENDENDO DAL TETTO!', 'warn', 2400);
    if (dist < 18 && banner) {
      banner.textContent = '⚠️ GRIGLIA SUL SOFFITTO VIBRA... GUARDA IN ALTO!';
      banner.classList.remove('drop');
      banner.style.display = 'block';
      clearTimeout(ventBannerTimeout);
      ventBannerTimeout = setTimeout(() => {
        if (banner) banner.style.display = 'none';
      }, 1500);
    }
  } else if (phase === 'drop') {
    playVentDropScream(entityId);
    engine?.triggerPowerSurge(2.4);
    showHorrorEventBanner(`😱 AHHH! ${(entityName || 'ANIMATRONIC').toUpperCase()} È PIOMBATO DAL CONDOTTO SUL TETTO! SCAPPA!`, 'danger', 3400);
    if (dist < 14) {
      screenShake = Math.max(screenShake, dist < 7 ? 0.92 : 0.48);
      if (dist < 8.5) bloodFlash = Math.max(bloodFlash, 0.38);
      if (banner) {
        banner.textContent = `😱 AHHH! ${(entityName || 'ANIMATRONIC').toUpperCase()} È CADUTO DAL CONDOTTO! SCAPPA!`;
        banner.classList.add('drop');
        banner.style.display = 'block';
        clearTimeout(ventBannerTimeout);
        ventBannerTimeout = setTimeout(() => {
          if (banner) banner.style.display = 'none';
        }, 2800);
      }
      if (dist < 9.5 && localPlayer.alive && !localPlayer.downed && !inLocker && !tabletOpen) {
        playCinematicSting();
      }
    }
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
    setTabletOpen(false);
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
  isSimHost = false;
  stopHostSimulationLoops();
  document.exitPointerLock?.();
  engine?.hideFirstPersonRig();
  clearTeammateMarkers();
  activePings = [];

  $('hud').style.display = 'none';
  $('jumpscare-hud').style.display = 'none';
  $('tablet-overlay').style.display = 'none';
  setOptionDrawerOpen(false);
  if ($('lobby-top-nav')) $('lobby-top-nav').style.display = 'none';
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
  } else if (payload.endless) {
    const killer = ENTITIES[payload.killerId] || ENTITIES.gaudieri;
    const sec = payload.elapsedSec || 0;
    const rec = recordEndlessRun(payload.night || 1, payload.difficulty || 'normal', sec, payload.wave || 1);
    rankBadge.style.display = 'flex';
    rankBadge.textContent = `W${payload.wave || 1}`;
    rankBadge.style.borderColor = '#a78bfa';
    rankBadge.style.background = '#7c3aed';
    rankBadge.style.boxShadow = '0 0 36px #a78bfa99';
    killerImg.style.display = 'none';
    if (subEl) subEl.textContent = `NOTTE INFINITA · NOTTE ${payload.night || 1} · DIFFICOLTÀ ${diffDef.label.toUpperCase()}`;
    titleEl.textContent = rec.isNew ? `🏆 NUOVO RECORD: ${formatClock(sec)}` : `SOPRAVVISSUTI ${formatClock(sec)}`;
    titleEl.style.color = rec.isNew ? '#facc15' : '#c4b5fd';
    msgEl.textContent = rec.isNew
      ? `Avete resistito fino all'ondata ${payload.wave || 1} prima che ${killer.name} vi prendesse tutti. Miglior tempo di sempre su questa notte!`
      : `Ondata ${payload.wave || 1} raggiunta, poi ${killer.name} ha chiuso i conti. Record da battere: ${formatClock(rec.best?.sec || 0)} (ondata ${rec.best?.wave || 1}).`;
    if (rec.isNew) playSelfReviveComplete();
    else playJumpscareSound(killer.id);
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
  setOptionDrawerOpen(open, open ? 'menu' : null);
}

function renderIngameMenuContent() {
  const inGame = screen === 'game';
  const inRace = screen === 'race';
  const inRoyale = screen === 'royale';
  const inMatch = inGame || inRace || inRoyale;
  if ($('my-nick-display')) $('my-nick-display').textContent = profile.name;
  if ($('mute-btn')) $('mute-btn').textContent = getMuted() ? '🔇 Audio OFF' : '🔊 Audio ON';
  if ($('quality-select')) $('quality-select').value = profile.quality;
  if ($('drawer-ingame-social-extra')) $('drawer-ingame-social-extra').style.display = inGame ? 'block' : 'none';
  if ($('drawer-ingame-actions')) $('drawer-ingame-actions').style.display = inMatch ? 'flex' : 'none';
  const canLeaveSquad = lobbyMembers.length > 1 || !isHost;
  if ($('drawer-leave-squad-btn')) $('drawer-leave-squad-btn').style.display = canLeaveSquad ? 'block' : 'none';

  const lvBtn = $('ig-leave-lobby-btn');
  const lvHint = $('ig-leave-hint');
  if (lvBtn) lvBtn.textContent = inRoyale ? '🏠 ABBANDONA E TORNA IN LOBBY' : inRace ? '🏠 TORNA ALLA LOBBY GP' : '🏠 TORNA ALLA LOBBY (SOLO TU)';
  if (lvHint) {
    lvHint.textContent = inRoyale
      ? 'Abbandonare conta come eliminazione per il Ranked. Gli altri giocatori continuano la partita.'
      : inRace
        ? 'Puoi uscire dalla gara e tornare in Lobby o cambiare auto nel Garage.'
        : 'Tornare in Lobby riguarda solo te: i compagni continuano normalmente la partita anche se sei l’Host!';
  }

  const sqEl = $('ig-squad-list');
  if (sqEl && inGame) {
    const list = Object.values(clientPlayers || {});
    sqEl.innerHTML =
      list
        .map((p) => {
          const sqCol = getSquadColorHex(p);
          const st = !p.alive
            ? '<span style="color:#ef4444; font-weight:700;">SPETTATORE / KO</span>'
            : p.downed
              ? `<span style="color:#f59e0b; font-weight:700;">A TERRA (${Math.ceil(p.bleedout || 0)}s)</span>`
              : `<span style="color:#4ade80; font-weight:700;">♥ ${Math.round(p.hp ?? 100)} HP</span>`;
          return `<div class="squad-member" style="padding:6px 8px;">
            <span style="display:flex; align-items:center; gap:6px;">
              <span class="squad-color-dot" style="background:${sqCol};"></span>
              <span>${escapeHtml(p.name)}${p.code === profile.code ? ' (Tu)' : ''}</span>
            </span>
            ${st}
          </div>`;
        })
        .join('') || '<div style="font-size:0.76rem; color:#64748b;">Nessun compagno connesso</div>';
  }
}

function clearTeammateMarkers() {
  const wrap = $('teammate-markers');
  if (wrap) wrap.innerHTML = '';
  teammateMarkerPool.clear();
}

function updateTeammateMarkers() {
  const wrap = $('teammate-markers');
  if (!wrap || !engine || screen !== 'game') return;
  if (tabletOpen) {
    wrap.style.display = 'none';
    return;
  }
  wrap.style.display = 'block';
  const activeCodes = new Set();

  for (const p of Object.values(clientPlayers || {})) {
    if (!p || p.code === profile.code || !p.alive) continue;
    activeCodes.add(p.code);
    let el = teammateMarkerPool.get(p.code);
    if (!el) {
      el = document.createElement('div');
      el.className = 'tm-marker';
      wrap.appendChild(el);
      teammateMarkerPool.set(p.code, el);
    }
    const rm = engine.remoteMeshes[p.code];
    const wx = rm ? rm.position.x : p.x;
    const wz = rm ? rm.position.z : p.z;
    const wy = p.downed ? 0.95 : p.crouching ? 1.55 : 2.15;
    const proj = engine.projectWorldToScreen(wx, wy, wz);
    if (!proj.inFront || proj.x < -80 || proj.x > window.innerWidth + 80 || proj.y < -40 || proj.y > window.innerHeight + 40) {
      el.style.display = 'none';
      continue;
    }
    const dist = Math.round(Math.hypot(wx - localPlayer.x, wz - localPlayer.z));
    const sqCol = getSquadColorHex(p);
    el.style.display = 'flex';
    el.style.transform = `translate3d(${Math.round(proj.x)}px, ${Math.round(proj.y)}px, 0) translate(-50%, -100%)`;
    el.classList.toggle('downed', !!p.downed);
    const sig = `${p.name}|${sqCol}|${p.downed ? 1 : 0}|${Math.round(p.hp ?? 100)}|${dist}`;
    if (el.dataset.sig !== sig) {
      el.dataset.sig = sig;
      el.innerHTML = `
        <span class="tm-dot" style="background:${sqCol}; box-shadow:0 0 8px ${sqCol};"></span>
        <span class="tm-name">${escapeHtml(p.name)}</span>
        <span class="tm-meta">${p.downed ? '🆘 A TERRA' : `${Math.round(p.hp ?? 100)}HP`} · ${dist}m</span>
      `;
    }
  }

  for (const [code, el] of teammateMarkerPool.entries()) {
    if (!activeCodes.has(code)) {
      el.remove();
      teammateMarkerPool.delete(code);
    }
  }
}

function buildSimSnapshotFromHostState() {
  if (!hostState) return null;
  try {
    const clone = JSON.parse(JSON.stringify(hostState));
    if (clone.players && clone.players[profile.code]) {
      clone.players[profile.code].alive = false;
      clone.players[profile.code].downed = false;
      clone.players[profile.code].hiding = false;
    }
    return clone;
  } catch {
    return null;
  }
}

function hydrateHostStateFromHandoff(msg) {
  if (screen !== 'game') return;
  if (msg && msg.snapshot && msg.snapshot.players) {
    hostState = msg.snapshot;
    hostState.status = 'playing';
    if (!Array.isArray(hostState.flyingProps)) hostState.flyingProps = [];
  } else {
    // Reconstruct authoritative hostState seamlessly from our live client world state!
    const playersCopy = {};
    for (const [c, p] of Object.entries(clientPlayers || {})) {
      playersCopy[c] = { ...p };
    }
    if (playersCopy[profile.code]) {
      playersCopy[profile.code].x = localPlayer.x;
      playersCopy[profile.code].z = localPlayer.z;
      playersCopy[profile.code].yaw = localPlayer.yaw;
      playersCopy[profile.code].pitch = localPlayer.pitch;
      playersCopy[profile.code].alive = localPlayer.alive;
      playersCopy[profile.code].downed = localPlayer.downed;
      playersCopy[profile.code].hp = localPlayer.hp;
      playersCopy[profile.code].selfRevives = localPlayer.selfRevives;
    }
    const entitiesCopy = (clientEntities || []).map((e) => {
      const spec = ENTITIES[e.id] || ENTITIES.gaudieri;
      return {
        id: e.id,
        name: spec.name,
        x: e.x,
        z: e.z,
        yaw: e.yaw || 0,
        mode: e.mode || 'PATROL',
        hp: e.hp ?? spec.maxHp ?? 120,
        maxHp: e.maxHp || spec.maxHp || 120,
        eyesOpen: !!e.eyesOpen,
        koTimer: e.ko ? 12 : 0,
        stunTimer: e.stunned ? 1.2 : 0,
        frozenTimer: e.frozen ? 1.5 : 0,
        trappedTimer: e.mode === 'TRAPPED' ? 2.0 : 0,
        hitFlash: e.hitFlash || 0,
        knockbackVx: 0,
        knockbackVz: 0,
        knockbackTimer: 0,
        path: [],
        pathIdx: 0,
        repathTimer: 0,
      };
    });
    hostState = {
      status: 'playing',
      night: roomSettings.night || 1,
      difficulty: roomSettings.difficulty || 'normal',
      friendlyFire: !!roomSettings.friendlyFire,
      endless: !!roomSettings.endless,
      endlessWave: clientEndlessWave || 1,
      startedAt: matchStartedAt || Date.now(),
      players: playersCopy,
      entities: entitiesCopy,
      keys: gameKeys || {},
      doors: gameDoors || {},
      fuses: gameFuses || {},
      batteries: gameBatteries || [],
      coffees: gameCoffees || [],
      ammos: gameAmmos || [],
      medkits: gameMedkits || [],
      props: gameProps || {},
      traps: gameTraps || {},
      decoys: gameDecoys || [],
      flyingProps: [],
      stats: { shotsFired: 0, entityKOs: 0, propsThrown: 0, revives: 0 },
    };
  }
  isSimHost = true;
  startHostSimulationLoops();
  hostSyncWorld();
}

function leaveMatchIndividually() {
  const simSnapshot = isSimHost && hostState ? buildSimSnapshotFromHostState() : null;
  stopHostSimulationLoops();
  isSimHost = false;
  hostState = null;
  net?.send({ type: 'LEAVE_MATCH_TO_LOBBY', simSnapshot });
  returnToLobbyUI();
  showToast('🏠 Sei tornato in Lobby! I compagni continuano normalmente la partita.', '#38bdf8');
}

function returnToLobbyUI() {
  stopHostSimulationLoops();
  isSimHost = false;
  if (racingMode && racingMode.active) {
    racingMode.stop();
  }
  royaleWaiting = null;
  raceWaiting = null;
  $('royale-loading')?.remove();
  if (royaleMode && (royaleMode.active || royaleMode.world)) {
    royaleMode.stop();
  }
  mobileControls?.setScreen('lobby');
  stopRaceEngineAudio();
  if (carConfigurator && carConfigurator.isOpen) {
    carConfigurator.close();
  }
  setEmoteWheelOpen(false);
  if (draftTimerInterval) {
    clearInterval(draftTimerInterval);
    draftTimerInterval = null;
  }
  draftActive = false;
  ingameMenuOpen = false;
  optionDrawerOpen = false;
  setTabletOpen(false);
  screen = 'lobby';
  gameStatus = 'lobby';
  mobileControls?.setScreen('lobby');
  mobileControls?.setModalBlocked(false);
  hudEditor?.applyToLiveDOM('lobby');
  localPlayer.heldPropId = null;
  localPlayer.heldPropType = null;
  activePings = [];
  clearTeammateMarkers();
  document.exitPointerLock?.();

  $('end-screen').style.display = 'none';
  $('hud').style.display = 'none';
  $('tablet-overlay').style.display = 'none';
  if ($('race-hud')) $('race-hud').style.display = 'none';
  hideRacePodium();
  if ($('horror-event-banner')) $('horror-event-banner').style.display = 'none';
  if ($('option-drawer')) $('option-drawer').classList.remove('open');
  if ($('option-drawer-backdrop')) $('option-drawer-backdrop').style.display = 'none';
  $('draft-screen').style.display = 'none';
  $('match-loading-screen').style.display = 'none';

  // Clear stale local inMatch flag immediately when returning to lobby so "[IN PARTITA]" never sticks!
  const meMember = lobbyMembers.find((m) => String(m.code || '').toLowerCase() === String(profile.code || '').toLowerCase());
  if (meMember) meMember.inMatch = false;
  if (isHost || !lobbyMembers.some((m) => m.inMatch)) {
    lobbyRoomState = 'lobby';
    for (const m of lobbyMembers) m.inMatch = false;
  }

  if (engine) {
    engine.stopJumpscare();
    engine.hideFirstPersonRig();
    engine.clearGameWorld();
    engine.gameGroup.visible = false;
    engine.lobbyGroup.visible = true;
    engine.rebuildLobbyAvatars(lobbyMembers, profile.code);
  }
  setLobbyNavTab('lobby');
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

function fireCurrentWeaponOrThrow(chargeFrac = 0) {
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
  if (reloadState[weaponId]) return; // can't fire while reloading

  const hasMagSys = !!def.magSize;

  if (hasMagSys && (localMag[weaponId] || 0) <= 0) {
    if ((localAmmo[weaponId] || 0) > 0) {
      triggerReload(weaponId);
    } else {
      playTone(180, 0.08, 'square', 0.12);
      addFeed(`❌ ${def.shortName} scarico! Trova casse munizioni o usa la Cintura Munizioni.`, '#f87171');
    }
    return;
  }

  if (!hasMagSys && !def.melee && (localAmmo[weaponId] || 0) <= 0) {
    playTone(180, 0.08, 'square', 0.12);
    addFeed(`❌ ${def.shortName} scarico! Trova casse munizioni o usa la Cintura Munizioni.`, '#f87171');
    return;
  }

  weaponCooldowns[weaponId] = now + (def.cooldown || 0.7) * 1000;
  if (hasMagSys) {
    localMag[weaponId] = Math.max(0, (localMag[weaponId] || 0) - 1);
  } else if (!def.melee) {
    localAmmo[weaponId] = Math.max(0, (localAmmo[weaponId] || 0) - 1);
  }

  engine?.triggerWeaponRecoil(weaponId);
  playWeaponSound(weaponId);
  if (weaponId === 'shotgun' || weaponId === 'double_barrel' || weaponId === 'rpg') {
    screenShake = Math.max(screenShake, weaponId === 'rpg' ? 0.65 : 0.32);
  }
  pulseCrosshair();
  refreshHotbar(now);

  const dir = getLookDir();
  const hLen = Math.hypot(dir.dx, dir.dz) || 1;
  const dx = dir.dx / hLen;
  const dz = dir.dz / hLen;

  if (def.isTrap) {
    const tx = localPlayer.x + dx * 1.4;
    const tz = localPlayer.z + dz * 1.4;
    if (isSimHost && hostState) {
      const tid = `trap_${Date.now()}`;
      hostState.traps[tid] = { id: tid, x: tx, z: tz, owner: profile.code, triggered: false };
      hostEmitEvent(`⚙️ ${profile.name} ha piazzato una Trappola Shock!`, '#facc15');
      hostSyncWorld();
    } else {
      net.send({ type: 'PLACE_TRAP', x: tx, z: tz });
    }
    return;
  }

  if (isSimHost && hostState) {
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
      chargeFrac,
    });
    if (res.koName && hostState.stats) {
      hostState.stats.entityKOs++;
      playEntityKO();
    } else if (res.damageStunned) {
      playDamageStun();
    }
  } else {
    if (def.isItem) {
      applyLocalConsumableImmediate(weaponId);
      net.send({ type: 'USE_ITEM', weaponId });
    } else if (def.isEmp) {
      net.send({ type: 'USE_EMP', ox: localPlayer.x, oz: localPlayer.z });
    } else {
      net.send({ type: 'WEAPON_FIRE', weaponId, ox: localPlayer.x, oz: localPlayer.z, dx, dz, chargeFrac });
    }
  }
}

// Fortnite-style ammo panel: rounds in the magazine (big) / rounds in reserve, reload progress,
// and clear hints for "press R" and "find an ammo box".
function updateAmmoHUD(now = performance.now()) {
  const box = $('ammo-hud');
  if (!box) return;
  const wId = activeLoadout[activeSlot];
  const def = WEAPONS[wId];
  const show = screen === 'game' && localPlayer.alive && !localPlayer.downed && !inLocker && !tabletOpen && !!def;
  if (!show) {
    if (box.style.display !== 'none') box.style.display = 'none';
    ammoHudLastKey = '';
    return;
  }
  if (box.style.display !== 'flex') box.style.display = 'flex';
  const rl = reloadState[wId];
  const rlPct = rl ? Math.max(0, Math.min(1, 1 - (rl.until - now) / (rl.dur * 1000))) : 0;
  const mag = def.magSize ? localMag[wId] || 0 : null;
  const reserve = def.melee ? null : localAmmo[wId] || 0;
  const flashing = now < ammoHudFlashUntil;
  const key = `${wId}|${mag}|${reserve}|${rl ? Math.round(rlPct * 40) : -1}|${flashing}`;
  if (key === ammoHudLastKey) return;
  ammoHudLastKey = key;

  let state = 'ok';
  let hint = '';
  if (def.melee) {
    hint = 'Corpo a corpo';
  } else if (rl) {
    state = 'reload';
    hint = `RICARICA... ${Math.round(rlPct * 100)}%`;
  } else if (def.magSize) {
    if (mag <= 0 && reserve <= 0) {
      state = 'empty';
      hint = '📦 Cerca una cassa munizioni!';
    } else if (mag <= Math.max(1, Math.floor(def.magSize * 0.25)) && reserve > 0) {
      state = 'low';
      hint = '[R] Ricarica';
    } else if (reserve <= 0) {
      state = 'low';
      hint = 'Ultimo caricatore · cerca una cassa 📦';
    }
  } else if (reserve <= 0) {
    state = 'empty';
    hint = '📦 Cerca una cassa munizioni!';
  }

  const name = def.shortName || def.name || wId;
  let main;
  if (def.melee) {
    main = `<span class="ammo-mag">∞</span>`;
  } else if (def.magSize) {
    const pips = def.magSize <= 12
      ? `<div class="ammo-pips">${Array.from({ length: def.magSize }, (_, i) => `<i class="${i < mag ? 'on' : ''}"></i>`).join('')}</div>`
      : `<div class="ammo-strip"><i style="width:${Math.round((mag / def.magSize) * 100)}%"></i></div>`;
    main = `<span class="ammo-mag">${mag}</span><span class="ammo-sep">/</span><span class="ammo-res">${reserve}</span>${pips}`;
  } else {
    main = `<span class="ammo-mag">${reserve}</span>`;
  }
  box.className = `ammo-${state}${flashing ? ' ammo-flash' : ''}`;
  box.innerHTML =
    `<div class="ammo-name">${name}${def.magSize ? '<small>IN CANNA / RISERVA</small>' : ''}</div>` +
    `<div class="ammo-main">${main}</div>` +
    (rl ? `<div class="ammo-reload"><i style="width:${Math.round(rlPct * 100)}%"></i></div>` : '') +
    (hint ? `<div class="ammo-hint">${hint}</div>` : '');
}

function triggerReload(weaponId) {
  const def = WEAPONS[weaponId];
  if (!def || !def.magSize || reloadState[weaponId]) return;
  if ((localMag[weaponId] || 0) >= def.magSize) return;
  if ((localAmmo[weaponId] || 0) <= 0) {
    playTone(180, 0.08, 'square', 0.12);
    addFeed(`❌ Nessuna riserva per ${def.shortName}: trova una cassa munizioni 📦`, '#f87171');
    return;
  }
  const dur = def.reloadTime || 2.0;
  reloadState[weaponId] = { until: performance.now() + dur * 1000, dur };
  playTone(210, 0.09, 'triangle', 0.1);
  playTone(340, 0.08, 'triangle', 0.09);
  refreshHotbar(performance.now());
}

function completeReload(weaponId) {
  const def = WEAPONS[weaponId];
  delete reloadState[weaponId];
  if (!def) return;
  const needed = Math.max(0, def.magSize - (localMag[weaponId] || 0));
  const take = Math.min(needed, localAmmo[weaponId] || 0);
  localMag[weaponId] = (localMag[weaponId] || 0) + take;
  localAmmo[weaponId] = Math.max(0, (localAmmo[weaponId] || 0) - take);
  playTone(460, 0.07, 'square', 0.1);
  refreshHotbar(performance.now());
}

function triggerThrowHeldProp() {
  if (!localPlayer.heldPropId || !localPlayer.heldPropType) return;
  const dir = getLookDir();
  if (isSimHost && hostState) {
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
    localAmmo,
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
    inter.type === 'door_toggle' ||
    inter.type === 'coffee' ||
    inter.type === 'battery' ||
    inter.type === 'ammo' ||
    inter.type === 'medkit'
  ) {
    if (isSimHost && hostState) {
      hostHandleInteract(profile.code, inter.type, inter.target.id);
    } else if (inter.type === 'door_toggle') {
      net.send({ type: 'DOOR_TOGGLE', doorId: inter.target.id });
    } else {
      net.send({ type: 'INTERACT', kind: inter.type, id: inter.target.id });
    }
    return;
  }
  if (inter.type === 'prop_pickup' || inter.type === 'prop_drop') {
    if (isSimHost && hostState) {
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
    d.open = true;
    // Key doors (R, B, G) become closable & breakable (2 breaches) ONLY AFTER unlocking with their key!
    if (d.id !== 'E') {
      d.closable = true;
      d.breachCount = 0;
      d.maxBreaches = 2;
      d.breachHp = 1;
      d.breachDuration = 0;
      d.breachingBy = null;
      d.breachingByName = null;
    }
    playDoorSlide(false);
    hostEmitEvent(
      d.id !== 'E'
        ? `🚪 ${p.name} ha sbloccato ${d.label}! Ora è richiudibile (resiste a 2 sfondamenti).`
        : `🚪 ${p.name} ha sbloccato ${d.label}!`,
      '#4ade80'
    );
    hostSyncWorld();
    return;
  }
  if (kind === 'door_toggle' && hostState.doors[id]) {
    const d = hostState.doors[id];
    if (!d.unlocked || !d.closable || d.broken) return;
    d.open = !d.open;
    if (d.open) {
      d.breachHp = 1;
      d.breachDuration = 0;
      d.breachingBy = null;
      d.breachingByName = null;
    } else {
      nudgeLocalOutOfClosedDoor(d);
    }
    const maxB = d.maxBreaches || 2;
    const rem = Math.max(0, maxB - (d.breachCount || 0));
    playDoorSlide(!d.open);
    hostEmitEvent(
      d.open
        ? `🚪 ${p.name} ha riaperto ${d.label || 'la porta'}.`
        : `🔒 ${p.name} ha chiuso ${d.label || 'la porta'} (Resistenza ${rem}/${maxB})!`,
      d.open ? '#94a3b8' : '#38bdf8'
    );
    hostSyncWorld();
    return;
  }
  if (kind === 'coffee') {
    const c = (hostState.coffees || []).find((x) => x.id === id && !x.taken);
    if (!c) return;
    c.taken = true;
    const now = performance.now();
    c.takenAt = now;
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
    b.takenAt = performance.now();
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
    a.takenAt = performance.now();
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
    m.takenAt = performance.now();
    p.hp = Math.min(100, (p.hp ?? 100) + 60);
    if (isSameCode(p.code, profile.code)) {
      localPlayer.hp = p.hp;
      playMedkitUse();
      addFeed('🩹 Medikit usato! (+60 HP)', '#4ade80');
    } else {
      net.send({ type: 'GIVE_MEDKIT', targetCode: p.code, hp: p.hp, selfRevives: p.selfRevives ?? 0 });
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

function hostHandleSelfRevive(playerCode, useInventoryAdrenaline = false) {
  if (!hostState) return;
  const p =
    hostState.players[playerCode] ||
    Object.values(hostState.players).find((x) => isSameCode(x.code, playerCode));
  if (!p || !p.alive || !p.downed) return;
  if ((p.selfRevives || 0) > 0) {
    p.selfRevives--;
  } else if (useInventoryAdrenaline && (p.adrenalineStock || 0) > 0) {
    p.adrenalineStock = Math.max(0, (p.adrenalineStock || 0) - 1);
  } else {
    return;
  }
  p.downed = false;
  p.hp = 55;
  p.bleedout = 28;
  if (isInsideVentBounds(p.x, p.z)) {
    p.crouching = true;
    if (isSameCode(p.code, profile.code)) localPlayer.crouching = true;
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

  // Calvanico Royale messages
  if (msg.type.startsWith('ROY_')) {
    if (screen === 'royale' && royaleWaiting) royaleWaiting.push(msg);
    else if (screen === 'royale' && royaleMode) royaleMode.handleNetworkMessage(msg);
    return;
  }
  // Calvanico GP Racing messages
  if (msg.type.startsWith('RACE_') && raceWaiting) {
    raceWaiting.push(msg);
    return;
  }
  if (msg.type.startsWith('RACE_') && racingMode && racingMode.handleNetworkMessage(msg)) {
    return;
  }

  if (msg.type === 'REGISTERED') {
    if (msg.code) profile.code = msg.code;
    if (msg.name) profile.name = msg.name;
    authSession.isAdmin = Boolean(msg.isAdmin);
    if ($('open-admin-btn')) $('open-admin-btn').style.display = authSession.isAdmin ? 'inline-flex' : 'none';
    if (msg.profileData && typeof msg.profileData === 'object') {
      hydrateProfileFromAccount(profile.code, { name: profile.name, ...msg.profileData });
    }
    saveProfile();
    updateAccountMetaUI();
    if ($('login-error')) $('login-error').style.display = 'none';
    if ($('login-status')) $('login-status').style.display = 'none';
    if ($('login-screen')) $('login-screen').style.display = 'none';
    if (screen === 'login') {
      screen = 'lobby';
      setLobbyNavTab('lobby');
    }
    syncCloudFriendsToServer();
    renderLobbyState();
    net?.send({ type: 'LIST_ONLINE' });
    net?.send({ type: 'LIST_ROOMS' });
    if (authSession.isAdmin) {
      showToast('👑 Accesso Admin Verificato attivo!', '#fde047');
    }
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

  if (msg.type === 'ADMIN_BROADCAST') {
    showAdminBroadcastBanner(msg.text, msg.fromName || 'Admin');
    return;
  }

  if (msg.type === 'ADMIN_BROADCAST_SENT') {
    showToast(`📢 Annuncio inviato a ${msg.deliveredCount || 1} giocatori online!`, '#4ade80');
    return;
  }

  if (msg.type === 'ADMIN_ACCOUNTS_LIST') {
    adminAccountsCache = Array.isArray(msg.accounts) ? msg.accounts : [];
    renderAdminAccountsList();
    return;
  }

  if (msg.type === 'ADMIN_ACCOUNT_UPDATED') {
    if ($('admin-edit-box')) $('admin-edit-box').style.display = 'none';
    adminEditingCode = '';
    showToast(`✓ Profilo di ${msg.name || msg.code} aggiornato!`, '#4ade80');
    return;
  }

  if (msg.type === 'ADMIN_ACCOUNT_DELETED') {
    showToast(`🗑️ Account "${msg.name || msg.code}" eliminato dal server!`, '#f59e0b');
    return;
  }

  if (msg.type === 'ADMIN_ERROR') {
    showToast(`⚠️ ${msg.reason || 'Operazione Admin non consentita.'}`, '#ef4444');
    return;
  }

  if (msg.type === 'ADMIN_PROFILE_MODIFIED') {
    if (msg.name) profile.name = msg.name;
    if (msg.profileData) {
      hydrateProfileFromAccount(profile.code, { name: profile.name, ...msg.profileData });
    }
    saveProfile();
    renderLobbyState();
    showToast('👑 Il tuo profilo è stato aggiornato dall\'Amministratore.', '#fde047');
    return;
  }

  if (msg.type === 'ACCOUNT_DELETED_BY_ADMIN') {
    showToast(msg.reason || 'Account rimosso dall\'Amministratore.', '#ef4444');
    logoutAccount(true);
    return;
  }

  if (msg.type === 'AUTH_REQUIRED') {
    showToast(msg.reason || 'Sessione scaduta: accedi nuovamente al tuo account.', '#ef4444');
    logoutAccount(false);
    return;
  }

  if (msg.type === 'NICK_TAKEN') {
    const reason = msg.reason || 'Questo nickname è già in uso! Scegline un altro.';
    const modalOpen = $('nick-modal') && $('nick-modal').style.display === 'flex';
    if (modalOpen && $('rename-error')) {
      $('rename-error').textContent = reason;
      $('rename-error').style.display = 'block';
    } else if (screen === 'login' && $('login-error')) {
      $('login-error').textContent = reason;
      $('login-error').style.display = 'block';
    }
    showToast(reason, '#ef4444');
    return;
  }

  if (msg.type === 'NICK_RENAMED') {
    if (msg.code) profile.code = msg.code;
    if (msg.name) profile.name = msg.name;
    saveProfile();
    if ($('rename-error')) $('rename-error').style.display = 'none';
    if ($('nick-modal')) $('nick-modal').style.display = 'none';
    showToast(`✓ Nome aggiornato: ${profile.name} (amici e inviti mantenuti!)`, '#4ade80');
    renderLobbyState();
    if (optionDrawerOpen) renderIngameMenuContent();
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
    if (!isHost) lobbyPrefsPending = true; // back to the own choices after leaving a friend's room
    else restoreLobbyPrefs();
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
    else if (optionDrawerOpen) renderIngameMenuContent();
    return;
  }

  if (msg.type === 'HOST_TRANSFERRED') {
    if (msg.newHostCode) isHost = isSameCode(msg.newHostCode, profile.code);
    const text = msg.dueToLeave || msg.leftName
      ? `👑 ${msg.oldHostName || msg.leftName} ha abbandonato la squadra — il nuovo Host è ${msg.newHostName}!`
      : `👑 ${msg.oldHostName} ha ceduto il ruolo di Host a ${msg.newHostName}!`;
    showToast(text, '#f5c518');
    addChatLine('Sistema', text, true);
    if (screen === 'game') {
      addFeed(text, '#f5c518');
      showHorrorEventBanner(text, 'warn', 3500);
    } else if (screen === 'race') {
      if (isHost && racingMode && typeof racingMode.promoteToSimHost === 'function') {
        racingMode.promoteToSimHost();
      }
    } else if (screen === 'lobby') {
      renderLobbyState();
    }
    return;
  }

  if ((msg.type === 'PLAYER_LEFT' || msg.type === 'PLAYER_LEFT_MATCH') && screen === 'royale' && msg.code) {
    royaleMode?.dropPlayer(msg.code, msg.name);
  }
  if (msg.type === 'PLAYER_LEFT') {
    const leaveName = msg.name || msg.code || 'Un giocatore';
    const text =
      msg.wasHost && msg.newHostName
        ? `🚪 ${leaveName} ha abbandonato la squadra — il nuovo Host è ${msg.newHostName} 👑`
        : `🚪 ${leaveName} ha abbandonato la squadra.`;
    if (!msg.wasHost) {
      showToast(text, '#f59e0b');
      addChatLine('Sistema', text, true);
      if (screen === 'game') addFeed(text, '#f59e0b');
    }
    if (msg.code) {
      const targetKey = Object.keys(clientPlayers).find((k) => isSameCode(k, msg.code));
      if (targetKey && clientPlayers[targetKey]) {
        clientPlayers[targetKey].alive = false;
        clientPlayers[targetKey].downed = false;
        clientPlayers[targetKey].hiding = false;
      }
      if (isSimHost && hostState) {
        const hk = Object.keys(hostState.players).find((k) => isSameCode(k, msg.code));
        if (hk && hostState.players[hk]) {
          hostState.players[hk].alive = false;
          hostState.players[hk].downed = false;
          hostState.players[hk].hiding = false;
        }
      }
      if (engine) {
        const rk = Object.keys(engine.remoteMeshes).find((k) => isSameCode(k, msg.code));
        if (rk && engine.remoteMeshes[rk]) {
          engine.gameGroup.remove(engine.remoteMeshes[rk]);
          delete engine.remoteMeshes[rk];
        }
      }
    }
    if (screen === 'game') {
      lastTeamHudSig = '';
      renderTeamHUD($('team-status'), clientPlayers, profile.code);
    }
    return;
  }

  if (msg.type === 'PLAYER_LEFT_MATCH') {
    const leaverName = msg.name || clientPlayers[msg.code]?.name || msg.code || 'Un compagno';
    const text = `🏠 ${leaverName} è tornato in Lobby.`;
    showToast(text, '#38bdf8');
    addChatLine('Sistema', text, true);
    if (screen === 'game') addFeed(text, '#94a3b8');
    if (msg.code && clientPlayers[msg.code]) {
      clientPlayers[msg.code].alive = false;
      clientPlayers[msg.code].downed = false;
      clientPlayers[msg.code].hiding = false;
    }
    if (isSimHost && hostState && msg.code && hostState.players[msg.code]) {
      hostState.players[msg.code].alive = false;
      hostState.players[msg.code].downed = false;
      hostState.players[msg.code].hiding = false;
    }
    if (engine && msg.code && engine.remoteMeshes[msg.code]) {
      engine.gameGroup.remove(engine.remoteMeshes[msg.code]);
      delete engine.remoteMeshes[msg.code];
    }
    if (screen === 'game') {
      lastTeamHudSig = '';
      renderTeamHUD($('team-status'), clientPlayers, profile.code);
    }
    return;
  }

  if (msg.type === 'SIM_HANDOFF') {
    if (screen === 'royale' || screen === 'race') {
      // these modes take over through SIM_HOST_CHANGED with their own state
      isSimHost = true;
      if (screen === 'royale') royaleMode?.promoteToSimHost(true);
      else racingMode?.promoteToSimHost?.();
      return;
    }
    hydrateHostStateFromHandoff(msg);
    addFeed('🔄 Continuità partita attiva: simulazione sincronizzata.', '#38bdf8');
    return;
  }

  if (msg.type === 'SIM_HOST_CHANGED') {
    isSimHost = msg.simHostCode === profile.code;
    if (screen === 'royale' && royaleMode) royaleMode.promoteToSimHost(isSimHost);
    if (screen === 'race' && racingMode && typeof racingMode.promoteToSimHost === 'function') {
      racingMode.promoteToSimHost(isSimHost);
    }
    return;
  }

  if (msg.type === 'LOBBY_EMOTE') {
    const actorCode = msg.fromCode || msg.code;
    if (actorCode && msg.emoteId) {
      engine?.triggerLobbyEmote(actorCode, msg.emoteId);
      // If our lobby music is ON (or Record Wall open), show teammate's dance animation only (no overlapping music).
      // If we have NO lobby music ON, play teammate's dance music softly (quieter than normal), unless we are dancing.
      const em = LOBBY_EMOTES.find((x) => x.id === msg.emoteId);
      const hasMyLobbyMusic = !!(recordWall?.hasLobbyMusicEnabled() || recordWall?.isOpen);
      if (
        em &&
        em.music &&
        screen === 'lobby' &&
        !hasMyLobbyMusic &&
        !isSameCode(actorCode, profile.code) &&
        performance.now() > lastOwnDanceUntil
      ) {
        playDanceMusic(em.music, em.duration || 4, 0.32);
      }
    }
    return;
  }

  if (msg.type === 'START_BLOCKED') {
    showToast(`⏳ ${msg.reason || 'Tutti i giocatori devono mettere Pronto prima di avviare!'}`, '#f59e0b');
    return;
  }

  if (msg.type === 'READY_BLOCKED') {
    showToast(msg.reason || 'Non puoi mettere Pronto mentre la squadra è in partita!', '#f59e0b');
    return;
  }

  if (msg.type === 'SOCIAL_SYNC') {
    wsSocialState = {
      friends: Array.isArray(msg.friends) ? msg.friends : [],
      incomingRequests: Array.isArray(msg.incomingRequests) ? msg.incomingRequests : [],
      outgoingRequests: Array.isArray(msg.outgoingRequests) ? msg.outgoingRequests : [],
      pendingInvites: Array.isArray(msg.pendingInvites) ? msg.pendingInvites : [],
    };
    applyMergedSocialState();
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
        const target = onlinePlayers.find((p) => p.name === name);
        sendFriendRequestAction(name, target?.code || '');
      },
      onAcceptFriend: (fromCode) => {
        acceptFriendRequestAction(fromCode);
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
    if (authSession.firebaseUser?.uid) {
      invalidateCloudSocialCache();
      refreshCloudSocial({ forceGraph: true, forceProfiles: false });
    }
    return;
  }
  if (msg.type === 'FRIEND_SENT') {
    showToast(`Richiesta di amicizia inviata a ${msg.toName}! Attendi che accetti.`, '#38bdf8');
    return;
  }
  if (msg.type === 'FRIEND_ACCEPTED') {
    playFriendNotify();
    showToast(`🤝 Tu e ${msg.fromName} ora siete amici!`, '#4ade80');
    if (authSession.firebaseUser?.uid) {
      invalidateCloudSocialCache();
      refreshCloudSocial({ forceGraph: true, forceProfiles: false });
    }
    return;
  }
  if (msg.type === 'FRIEND_DECLINED') {
    showToast(`${msg.fromName} ha rifiutato la richiesta di amicizia.`, '#f59e0b');
    if (authSession.firebaseUser?.uid) {
      invalidateCloudSocialCache();
      refreshCloudSocial({ forceGraph: true, forceProfiles: false });
    }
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
    if (msg.type === 'HOST_LEFT' && screen === 'royale') {
      isHost = true;
      isSimHost = true;
      royaleMode?.promoteToSimHost(true);
      showToast(`👑 L'Host ha lasciato la partita — ora gestisci tu i bot. La partita continua!`, '#f5c518');
      return;
    }
    if (msg.type === 'HOST_LEFT' && (screen === 'game' || screen === 'race')) {
      // NEVER kick remaining teammates back to lobby! Take over as Host and keep the match alive!
      isHost = true;
      showToast(`👑 L'Host ha abbandonato la squadra — ora sei il nuovo Host (${profile.name})! La partita continua!`, '#f5c518');
      if (screen === 'game') {
        addFeed(`👑 L'Host ha abbandonato la squadra — ora sei il nuovo Host!`, '#f5c518');
        if (!isSimHost) hydrateHostStateFromHandoff({});
      } else if (screen === 'race' && racingMode && typeof racingMode.promoteToSimHost === 'function') {
        racingMode.promoteToSimHost();
      }
      return;
    }
    showToast(msg.reason || 'Connessione interrotta.', '#ef4444');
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
    isSimHost = msg.simHostCode ? msg.simHostCode === profile.code : false;
    runSmoothLoadingAndStart(msg.initState, false);
    return;
  }
  if (msg.type === 'SPECTATE_SYNC') {
    if (msg.settings) roomSettings = { ...roomSettings, ...msg.settings };
    isSimHost = false;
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
  if (msg.type === 'VENT_DROP_EVENT') {
    handleVentDropEventLocal(msg);
    return;
  }
  if (msg.type === 'CCTV_CAM_EVENT') {
    handleCctvCamEventLocal(msg);
    return;
  }
  if (msg.type === 'DOOR_BANG_EVENT') {
    handleDoorBangEventLocal(msg);
    return;
  }
  if (msg.type === 'DOOR_BREACH_EVENT') {
    handleDoorBreachEventLocal(msg);
    return;
  }
  if (msg.type === 'LOCKER_AMBUSH_EVENT') {
    handleLockerAmbushEventLocal(msg);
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
    const nextHp = typeof msg.hp === 'number' ? Math.max(0, Math.min(100, msg.hp)) : Math.min(100, (localPlayer.hp || 0) + 60);
    localPlayer.hp = nextHp;
    playMedkitUse();
    addFeed(`🩹 Medikit usato! (${Math.round(localPlayer.hp)}% HP)`, '#4ade80');
    return;
  }
  if (msg.type === 'PING_BROADCAST') {
    const col = msg.color || '#38bdf8';
    activePings.push({
      x: msg.x,
      z: msg.z,
      color: col,
      label: msg.name || 'Compagno',
      createdAt: performance.now(),
    });
    if (activePings.length > 12) activePings.shift();
    if (msg.code !== profile.code) {
      engine?.spawnPingBeacon(msg.x, msg.z, msg.name || 'Compagno');
      playTone(880, 0.07, 'sine', 0.11);
    }
    return;
  }
  if (msg.type === 'MATCH_END') {
    if (screen === 'game') showEndScreen(msg);
    else showToast('La partita della squadra è terminata! Ora puoi mettere Pronto.', '#4ade80');
    return;
  }

  // Authoritative SimHost-only client commands
  if (!isSimHost || !hostState || hostState.status !== 'playing') return;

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

  const sender =
    hostState.players[msg.code] ||
    Object.values(hostState.players).find((x) => isSameCode(x.code, msg.code));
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
    if (typeof msg.ad === 'number') sender.adrenalineStock = Math.max(0, msg.ad);
  } else if (msg.type === 'INTERACT') {
    hostHandleInteract(sender.code, msg.kind, msg.id);
  } else if (msg.type === 'FUSE_PROGRESS') {
    hostHandleFuseProgress(sender.code, msg.fuseId, msg.amount || 0.08);
  } else if (msg.type === 'REVIVE_PLAYER') {
    hostHandleRevive(sender.code, msg.targetCode);
  } else if (msg.type === 'SELF_REVIVE') {
    hostHandleSelfRevive(sender.code, !!msg.useInventoryAdrenaline);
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
      chargeFrac: msg.chargeFrac || 0,
    });
    if (res.koName && hostState.stats) hostState.stats.entityKOs++;
    else if (res.damageStunned) playDamageStun();
  } else if (msg.type === 'PLACE_TRAP') {
    const tid = `trap_${Date.now()}_${msg.code}`;
    hostState.traps[tid] = { id: tid, x: msg.x, z: msg.z, owner: msg.code, triggered: false };
    hostEmitEvent(`⚙️ ${sender.name} ha piazzato una Trappola Shock!`, '#facc15');
    hostSyncWorld();
  } else if (msg.type === 'DOOR_TOGGLE') {
    hostHandleInteract(msg.code, 'door_toggle', msg.doorId);
  } else if (msg.type === 'CCTV_LURE') {
    hostHandleCctvLure(msg.code, msg.camIdx ?? 0);
  } else if (msg.type === 'DECOY_NOISE') {
    const luredRes = applySoundLure(hostState.entities, msg.x, msg.z, 54, 9.5, hostState.doors);
    const luredCount = luredRes?.luredIds?.length || 0;
    hostState.decoys.push({ x: msg.x, z: msg.z, born: performance.now() });
    hostEmitEvent(`🔊 ${sender.name} ha attivato un richiamo sonoro! (${luredCount} prof attirati)`, '#38bdf8');
    hostSyncWorld();
  } else if (msg.type === 'TAUNT_SHOUT') {
    const luredRes = applySoundLure(hostState.entities, sender.x, sender.z, 56, 8.5, hostState.doors);
    const luredCount = luredRes?.luredIds?.length || 0;
    hostEmitEvent(`📢 ${sender.name}: "${msg.line}" (${luredCount} prof ti hanno sentito!)`, '#f97316');
  } else if (msg.type === 'PING_MARKER') {
    const sqCol = getSquadColorHex(sender);
    activePings.push({ x: msg.x, z: msg.z, color: sqCol, label: sender.name, createdAt: performance.now() });
    if (activePings.length > 12) activePings.shift();
    engine?.spawnPingBeacon(msg.x, msg.z, sender.name);
    net.send({ type: 'PING_BROADCAST', code: sender.code, name: sender.name, x: msg.x, z: msg.z, color: sqCol });
    hostEmitEvent(`📍 ${sender.name} ha segnalato una posizione sulla minimappa!`, sqCol);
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
// AUTOMATIC QUALITY — starts from a hardware guess, then follows the real frame rate:
// sustained low FPS steps quality down; long stretches of headroom step it back up
// (never above the starting level, and at most twice, so it cannot oscillate).
// =========================================================
function setQualityAuto(on) {
  qualityAuto = !!on;
  try {
    localStorage.setItem(QUALITY_AUTO_KEY, on ? '1' : '0');
  } catch {}
  saveProfile();
}

function pickInitialAutoQuality() {
  const isMob = mobileControls
    ? mobileControls.isMobileActive()
    : !!window.matchMedia?.('(pointer: coarse)')?.matches;
  const rec = computeMobileQualityRecommendation({
    isMobile: isMob,
    isSoftwareGl: !!engine?.isSoftwareGl,
    deviceMemory: navigator.deviceMemory || 4,
    hardwareConcurrency: navigator.hardwareConcurrency || 4,
    dpr: window.devicePixelRatio || 1,
  });
  return rec.quality;
}

function applyAutoQuality(level, announce = true) {
  if (!engine || !QUALITY_LADDER.includes(level)) return;
  if (autoQ.level === null) autoQ.ceiling = level;
  autoQ.level = level;
  autoQ.lastChange = performance.now();
  autoQ.frames = 0;
  autoQ.time = 0;
  autoQ.goodWindows = 0;
  engine.setQuality(level);
  if (screen === 'royale') royaleMode?.onQuality?.(level);
  if (profile.quality !== level) {
    profile.quality = level;
    saveProfile();
  }
  if (announce) {
    const names = { potato: 'PC Scrauso', low: 'Prestazioni', medium: 'Media', high: 'Alta' };
    showToast(`⚙️ Qualità automatica: ${names[level]}`, '#38bdf8');
  }
}

// Two knobs keep the frame rate up: first the internal resolution (instant, nearly invisible),
// then the quality level. If a change does not help (the CPU or a 30 Hz screen is the limit) it is undone.
const dynRes = { frames: 0, time: 0, since: 0, triedFrom: 0, blocked: false, good: 0, ceil: 1, noGain: 0 };
function stepAutoQuality(rawDtMs, now) {
  if (!engine) return;
  if (qualityAuto && autoQ.level === null) {
    applyAutoQuality(pickInitialAutoQuality(), false);
    dynRes.since = now;
    return;
  }
  if (rawDtMs > 250 || document.hidden) return; // tab switch / loading hitch: not a real frame rate
  if (now - Math.max(autoQ.lastChange + 3000, dynRes.since) < 0) return; // let shaders compile and the new level settle
  const D = dynRes;
  D.frames++;
  D.time += rawDtMs;
  if (D.time < 1500) return;
  const fps = (D.frames * 1000) / D.time;
  D.frames = 0;
  D.time = 0;
  const scale = engine.resScale || 1;
  const minScale = qualityAuto ? (mobileControls?.isMobileActive() ? 0.6 : 0.65) : 0.8;

  if (D.triedFrom) {
    // did the last resolution cut help?
    const gain = fps / D.triedFrom;
    D.triedFrom = 0;
    if (gain < 1.05 && fps < 50) {
      D.blocked = true;
      engine.setResolutionScale(1);
      D.since = now + 700;
      if (!qualityAuto) return;
    }
  }
  if (fps < 50 && !D.blocked && scale > minScale + 0.01) {
    D.good = 0;
    D.triedFrom = fps;
    D.ceil = Math.min(D.ceil, scale);
    engine.setResolutionScale(Math.max(minScale, scale - (fps < 36 ? 0.2 : 0.1)));
    D.since = now + 500;
    return;
  }
  if (fps > 57) {
    D.good++;
    D.noGain = 0;
    if (D.good >= 5 && scale < D.ceil - 0.01) {
      D.good = 0;
      engine.setResolutionScale(Math.min(D.ceil, scale + 0.1));
      D.since = now + 500;
    }
  } else D.good = 0;
  if (!qualityAuto) return;

  const idx = QUALITY_LADDER.indexOf(autoQ.level);
  if (fps < (D.blocked ? 40 : 44) && idx > 0 && D.noGain < 2) {
    if (autoQ.dropFps && fps / autoQ.dropFps < 1.05) D.noGain++;
    autoQ.dropFps = fps;
    if (D.noGain < 2) {
      D.blocked = false;
      applyAutoQuality(QUALITY_LADDER[idx - 1]);
    }
  } else if (fps > 57 && scale > 0.98) {
    autoQ.goodWindows++;
    const ceilIdx = QUALITY_LADDER.indexOf(autoQ.ceiling);
    if (autoQ.goodWindows >= 10 && idx < ceilIdx && autoQ.ups < 2) {
      autoQ.ups++;
      applyAutoQuality(QUALITY_LADDER[idx + 1]);
    }
  } else {
    autoQ.goodWindows = 0;
  }
}

// =========================================================
// MAIN 60 FPS RENDER & GAMEPLAY LOOP
// =========================================================
let prevFrameTime = performance.now();
let footstepDist = 0;
const entityStepState = {};

function animate(now) {
  requestAnimationFrame(animate);
  const rawDtMs = now - prevFrameTime;
  const dt = Math.min(0.05, Math.max(0.001, rawDtMs / 1000));
  prevFrameTime = now;
  if (rawDtMs > 1 && rawDtMs < 250) {
    smoothedFps = smoothedFps * 0.9 + (1000 / rawDtMs) * 0.1;
  }
  if (!engine) return;
  if (recordWall && (lastRwScreen !== screen || lastRwTab !== lobbyNavTab)) {
    lastRwScreen = screen;
    lastRwTab = lobbyNavTab;
    recordWall.setScreen(screen, lobbyNavTab);
  }
  if (screen === 'game' || screen === 'race' || screen === 'lobby') stepAutoQuality(rawDtMs, now);

  // --- CALVANICO ROYALE LOOP ---
  if (screen === 'royale') {
    stepAutoQuality(rawDtMs, now);
    const mob = mobileControls?.isMobileActive() && !optionDrawerOpen;
    if (mob) {
      const look = mobileControls.consumeLookDelta();
      if (look && (look.dx || look.dy)) royaleMode?.onLookDelta(look.dx, look.dy);
    }
    const moveIn = mob ? mobileControls.getSurvivalMoveInput() : null;
    royaleMode?.update(now, dt, optionDrawerOpen ? {} : keysPressed, moveIn);
    if (mob && royaleMode?.touchCtx) mobileControls.updateContextVisuals(royaleMode.touchCtx);
    engine.render();
    return;
  }

  // --- CALVANICO GP RACING LOOP ---
  if (screen === 'race') {
    const mobRaceIn =
      mobileControls?.isMobileActive() && !optionDrawerOpen && !hudEditor?.isOpen
        ? mobileControls.getRacingInput()
        : null;
    racingMode?.update(now, dt, optionDrawerOpen ? {} : keysPressed, mobRaceIn);
    updateHorrorMusic(now, 'racing', 'playing', 0);
    const lr = racingMode?._getLocalRacer?.();
    if (mobRaceIn) {
      const look = mobileControls.consumeLookDelta();
      if (look.dx || look.dy) racingMode?.onLook(look.dx, look.dy, true);
    }
    if (mobileControls?.isMobileActive() && lr) {
      mobileControls.updateContextVisuals({
        nitro: lr.nitro || 0,
        nitroActive: !!lr.nitroActive,
        itemName: $('race-item-name')?.textContent || '',
      });
    }
    if (hudEditor) {
      const spdKmh = Math.abs(lr?.speed || 0) * 3.6;
      const maxSpd = (lr?.stats?.maxSpeed || 52) * 3.6;
      const rpmPct = Math.min(1, spdKmh / Math.max(120, maxSpd));
      const gForce = Math.min(3.5, Math.abs(lr?.steerAngle || 0) * (spdKmh / 95));
      const raceSec = racingMode?.raceStartMs ? Math.max(0, (now - racingMode.raceStartMs) / 1000) : 0;
      hudEditor.updateLiveTools({
        mode: 'racing',
        fps: smoothedFps,
        pingMs: lastMeasuredRttMs,
        matchSec: raceSec,
        speedKmh: spdKmh,
        rpmPct,
        gForce,
        radioInfo: recordWall?.getCurrentRadioTrackInfo?.(),
      });
    }
    engine.render();
    return;
  }

  // --- LOBBY & DRAFT 3D VIEW ---
  if (screen === 'lobby' || screen === 'draft' || screen === 'login' || screen === 'splash') {
    updateHorrorMusic(now, 'lobby', 'lobby', 0);
    // Pause 3D WebGL scene completely when fullscreen Garage, Record Wall, HUD Editor or Splash video covers viewport
    if (
      (carConfigurator && carConfigurator.isOpen) ||
      (recordWall && recordWall.isOpen) ||
      (hudEditor && hudEditor.isOpen) ||
      screen === 'splash'
    ) {
      return;
    }
    const t = now * 0.001;
    engine.updateLobbyVisuals(now, dt);
    if (lobbyNavTab === 'liveries' && screen === 'lobby') {
      _camTargetPos.set(0.55, 1.62, 4.05);
      engine.camera.position.lerp(_camTargetPos, Math.min(1, dt * 6.5));
      engine.camera.lookAt(0.42, 1.48, 2.25);
    } else if (lockerOpen && engine.localLobbyAvatar) {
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
        const emoting = engine.stepLobbyEmote(av, now);
        if (!emoting) {
          av.rotation.y = (av.userData.baseRotY || 0) + Math.sin(t * 1.1 + idx) * 0.14;
        } else {
          av.rotation.y = av.userData.baseRotY || 0;
        }
      });
    }
    // The lobby is nearly still: weak devices draw it ~30 times a second, and
    // hardly at all while the record wall covers it. Less heat, smoother menus.
    if (carConfigurator?.isOpen) return; // the garage has its own picture
    const gap = recordWall?.isOpen ? 400 : engine.qualityLevel === 'low' || engine.qualityLevel === 'potato' ? 27 : 0;
    if (gap && now - _lastLobbyDraw < gap) return;
    _lastLobbyDraw = now;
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

  // Match clock (dirty-checked so DOM updates 1Hz instead of 60Hz)
  const clockEl = $('match-clock');
  const elapsedMatchSec = now && matchStartedAt ? (Date.now() - matchStartedAt) / 1000 : 0;
  if (clockEl) {
    const nextClock = formatClock(elapsedMatchSec);
    if (clockEl.textContent !== nextClock) clockEl.textContent = nextClock;
  }
  if (hudEditor) {
    const curWId = activeLoadout[activeSlot];
    const curWDef = WEAPONS[curWId];
    const curMag = curWDef?.magSize ? localMag[curWId] || 0 : localAmmo[curWId] || 0;
    const curRes = curWDef?.melee ? 0 : localAmmo[curWId] || 0;
    hudEditor.updateLiveTools({
      mode: 'game',
      fps: smoothedFps,
      pingMs: lastMeasuredRttMs,
      yawRad: localPlayer.yaw || 0,
      matchSec: elapsedMatchSec,
      hpPct: localPlayer.hp ?? 100,
      ammoMag: curMag,
      ammoRes: curRes,
      radioInfo: recordWall?.getCurrentRadioTrackInfo?.(),
    });
  }

  // Smooth local bleedout countdown (keeps ticking even with Adrenaline!)
  if (localPlayer.alive && localPlayer.downed && !isSimHost) {
    localPlayer.bleedout = Math.max(0, (localPlayer.bleedout ?? 28) - dt);
  }

  // Hitmarker hide
  if (hitmarkerUntil > 0 && now > hitmarkerUntil) {
    hitmarkerUntil = 0;
    const hm = $('hitmarker');
    if (hm) hm.style.display = 'none';
  }

  // Complete any weapon reload in progress (swapping weapon cancels it, like a real shooter)
  for (const wId of Object.keys(reloadState)) {
    if (wId !== activeLoadout[activeSlot]) {
      delete reloadState[wId];
      refreshHotbar(now);
    } else if (now >= reloadState[wId].until) {
      completeReload(wId);
    } else {
      refreshHotbar(now);
    }
  }
  // Auto-reload: empty magazine + rounds in reserve -> reload once the shot cooldown is over
  {
    const aw = activeLoadout[activeSlot];
    const ad = WEAPONS[aw];
    if (
      ad && ad.magSize && !reloadState[aw] && (localMag[aw] || 0) <= 0 && (localAmmo[aw] || 0) > 0 &&
      (weaponCooldowns[aw] || 0) <= now && localPlayer.alive && !localPlayer.downed && !inLocker && !mouseDown
    ) {
      triggerReload(aw);
    }
  }
  updateAmmoHUD(now);

  // Mobile touch camera look delta (multi-touch right pad + fire-and-drag aim)
  if (mobileControls?.isMobileActive() && !tabletOpen && !ingameMenuOpen && localPlayer.alive) {
    const look = mobileControls.consumeLookDelta();
    if (look.dx !== 0 || look.dy !== 0) {
      const kL = getLookSens('survival', true) * touchBoost(look.dx, look.dy, dt);
      const mx = Math.max(-400, Math.min(400, look.dx)) * kL;
      const my = Math.max(-300, Math.min(300, look.dy)) * kL * 0.85 * (lookSettings().invert ? -1 : 1);
      if (inLocker && lockerRef) {
        const centerYaw = lockerRef.ry + Math.PI;
        const nextYaw = localPlayer.yaw - mx;
        localPlayer.yaw = Math.max(centerYaw - 0.55, Math.min(centerYaw + 0.55, nextYaw));
        localPlayer.pitch = Math.max(-0.45, Math.min(0.45, localPlayer.pitch - my));
      } else {
        localPlayer.yaw -= mx;
        localPlayer.pitch = Math.max(-1.15, Math.min(1.15, localPlayer.pitch - my));
      }
    }
  }

  // Rapid fire (SMG & Auto Shotgun) while holding mouse button or mobile Fire button
  const mobileFiring = !!(mobileControls?.isMobileActive() && mobileControls.state.fireHeld);
  if (((mouseDown && pointerLocked) || mobileFiring) && !ingameMenuOpen && !localPlayer.heldPropId) {
    const curW = WEAPONS[activeLoadout[activeSlot]];
    if (curW && curW.rapid) fireCurrentWeaponOrThrow();
  }

  // Force crouching while physically inside any vent duct ('V') so player never clips standing up
  if (localPlayer.alive && !localPlayer.downed && !inLocker && isInsideVentBounds(localPlayer.x, localPlayer.z)) {
    localPlayer.crouching = true;
  }

  // Movement & Physics (Standing, Crouching, Crawling Downed, Spectator)
  const inAmbushCinematic = engine.isAmbushCinematicActive();
  let moving = false;
  if (localPlayer.alive && !inLocker && !tabletOpen && !ingameMenuOpen && !inAmbushCinematic && now > jumpscareEndAt) {
    let f = 0;
    let s = 0;
    if (keysPressed['KeyW'] || keysPressed['ArrowUp']) f += 1;
    if (keysPressed['KeyS'] || keysPressed['ArrowDown']) f -= 1;
    if (keysPressed['KeyA'] || keysPressed['ArrowLeft']) s -= 1;
    if (keysPressed['KeyD'] || keysPressed['ArrowRight']) s += 1;
    const mobMove = mobileControls?.isMobileActive() ? mobileControls.getSurvivalMoveInput() : null;
    if (mobMove && mobMove.mag > 0.01) {
      f += mobMove.forward;
      s += mobMove.strafe;
    }
    const mag = Math.hypot(f, s);
    const boosted = now < localPlayer.speedBoostUntil;
    const wantsSprint = !!(keysPressed['ShiftLeft'] || keysPressed['ShiftRight'] || mobMove?.sprint);

    let speed = 4.55;
    if (localPlayer.downed) {
      speed = 1.45; // Slow crawl when downed!
    } else if (localPlayer.crouching) {
      speed = 2.65;
    } else if (wantsSprint && mag > 0 && (localPlayer.stamina > 3 || boosted)) {
      speed = boosted ? 9.1 : 6.95;
      if (!boosted) localPlayer.stamina = Math.max(0, localPlayer.stamina - 22 * dt);
    } else {
      localPlayer.stamina = Math.min(100, localPlayer.stamina + (boosted ? 45 : 17) * dt);
    }
    if (boosted && !localPlayer.downed && !localPlayer.crouching) speed *= 1.15;

    // Smooth accel/decel toward the target velocity instead of snapping to full
    // speed instantly — gives movement real weight without feeling sluggish.
    let targetVelX = 0;
    let targetVelZ = 0;
    if (mag > 0) {
      moving = true;
      f /= mag;
      s /= mag;
      const fx = -Math.sin(localPlayer.yaw);
      const fz = -Math.cos(localPlayer.yaw);
      const rx = Math.cos(localPlayer.yaw);
      const rz = -Math.sin(localPlayer.yaw);
      targetVelX = (fx * f + rx * s) * speed;
      targetVelZ = (fz * f + rz * s) * speed;
    }
    const smoothRate = mag > 0 ? 14 : 9; // faster to spin up than to coast down
    const smoothT = 1 - Math.exp(-smoothRate * dt);
    moveVelX += (targetVelX - moveVelX) * smoothT;
    moveVelZ += (targetVelZ - moveVelZ) * smoothT;
    if (Math.hypot(moveVelX, moveVelZ) < 0.03) {
      moveVelX = 0;
      moveVelZ = 0;
    }

    const stepFromX = localPlayer.x;
    const stepFromZ = localPlayer.z;
    if (moveVelX !== 0 || moveVelZ !== 0) {
      const nx = localPlayer.x + moveVelX * dt;
      const nz = localPlayer.z + moveVelZ * dt;
      const canCrouch = localPlayer.crouching || localPlayer.downed;
      // furniture stops you too (from inside it you can always walk out)
      const inTheWay = (x, z) => isSolidAt(x, z, canCrouch) || furnitureBlocks(localPlayer.x, localPlayer.z, x, z);
      if (!inTheWay(nx, localPlayer.z)) localPlayer.x = nx;
      else moveVelX = 0;
      if (!inTheWay(localPlayer.x, nz)) localPlayer.z = nz;
      else moveVelZ = 0;
    }
    // Footsteps: one step per stride actually walked, sound + loudness depend on the floor
    const surface = getFloorSurfaceAt(localPlayer.x, localPlayer.z);
    const sprinting = speed > 6;
    footstepDist += Math.hypot(localPlayer.x - stepFromX, localPlayer.z - stepFromZ);
    const stride = localPlayer.crouching ? 0.95 : sprinting ? 1.75 : 1.3;
    if (footstepDist >= stride) {
      footstepDist = 0;
      if (!localPlayer.downed) {
        playFootstep(surface, localPlayer.crouching ? 0.14 : sprinting ? 0.62 : 0.36);
      }
    }
    if (mag > 0) {
      const surfMult = FOOTSTEP_NOISE_MULT[surface] || 1;
      const baseNoise = localPlayer.downed ? 12 : localPlayer.crouching ? 18 : sprinting ? 88 : 42;
      localPlayer.noise = Math.min(100, Math.round(baseNoise * surfMult));
      updateZoneLabel();
    } else {
      localPlayer.noise = Math.max(0, localPlayer.noise - 60 * dt);
    }
  } else {
    moveVelX = 0;
    moveVelZ = 0;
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
        setTabletOpen(false);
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
    localAmmo,
  });
  const promptEl = $('prompt');
  if (promptEl) {
    if (inter && localPlayer.alive && !tabletOpen) {
      if (promptEl.style.display !== 'block') promptEl.style.display = 'block';
      if (promptEl.textContent !== inter.label) promptEl.textContent = inter.label;
    } else if (promptEl.style.display !== 'none') {
      promptEl.style.display = 'none';
    }
  }
  if (mobileControls?.isMobileActive()) {
    const curWId = activeLoadout[activeSlot];
    const curWDef = WEAPONS[curWId];
    const lowAmmo = !!(curWDef?.magSize && (localMag[curWId] || 0) <= Math.ceil(curWDef.magSize * 0.25) && (localAmmo[curWId] || 0) > 0);
    mobileControls.updateContextVisuals({
      interactLabel: inter && localPlayer.alive && !tabletOpen ? inter.label : '',
      flashOn: !!localPlayer.flashOn,
      crouching: !!localPlayer.crouching,
      throwLabel: localPlayer.heldPropId ? 'LANCIA' : '',
      holding: isHoldingE,
      lowAmmo,
    });
  }

  const holdWrap = $('hold-bar-wrap');
  if (isHoldingE && inter && (inter.type === 'fuse' || inter.type === 'revive' || inter.type === 'self_revive')) {
    holdWrap.style.display = 'block';
    const rate = inter.type === 'self_revive' ? 0.34 : inter.type === 'revive' ? 0.42 : 0.28;
    holdProgress = Math.min(1, holdProgress + rate * dt);
    $('hold-bar-label').textContent =
      inter.type === 'self_revive'
        ? '💉 Auto-Rianimazione con Adrenalina...'
        : inter.type === 'revive'
          ? `💉 Rianimando ${inter.target.name}...`
          : `⚡ Riparando ${inter.target.name}...`;
    $('hold-bar-fill').style.width = `${Math.round(holdProgress * 100)}%`;

    if (inter.type === 'fuse') {
      if (isSimHost) hostHandleFuseProgress(profile.code, inter.target.id, rate * dt);
      else net.send({ type: 'FUSE_PROGRESS', fuseId: inter.target.id, amount: rate * dt });
    } else if (holdProgress >= 1) {
      holdProgress = 0;
      isHoldingE = false;
      if (inter.type === 'self_revive') {
        const useInvAdr = (localPlayer.selfRevives || 0) <= 0 && (localAmmo.adrenaline || 0) > 0;
        if (useInvAdr) {
          localAmmo.adrenaline = Math.max(0, (localAmmo.adrenaline || 0) - 1);
          refreshHotbar(now);
        }
        if (isSimHost) hostHandleSelfRevive(profile.code, useInvAdr);
        else net.send({ type: 'SELF_REVIVE', useInventoryAdrenaline: useInvAdr });
      } else if (inter.type === 'revive') {
        if (isSimHost) hostHandleRevive(profile.code, inter.target.code);
        else net.send({ type: 'REVIVE_PLAYER', targetCode: inter.target.code });
      }
    }
  } else {
    holdProgress = 0;
    if (holdWrap) holdWrap.style.display = 'none';
  }

  // Smooth remote players & animatronics interpolation (velocity-assisted + shortest-angle yaw slerp!)
  const lerpK = 1 - Math.exp(-16 * dt);
  const rotLerpK = 1 - Math.exp(-18 * dt);
  for (const rm of Object.values(engine.remoteMeshes)) {
    const u = rm.userData;
    const oldX = rm.position.x;
    const oldZ = rm.position.z;
    const extrap = u.lastTickAt ? Math.min(0.11, Math.max(0, (now - u.lastTickAt) / 1000)) : 0;
    const goalX = (u.targetX ?? rm.position.x) + (u.vx || 0) * extrap;
    const goalZ = (u.targetZ ?? rm.position.z) + (u.vz || 0) * extrap;
    rm.position.x += (goalX - rm.position.x) * lerpK;
    rm.position.z += (goalZ - rm.position.z) * lerpK;
    // buildBlenderGuard faces +Z while FPS camera yaw faces -Z, so add Math.PI to align body & flashlight
    const goalYaw = Math.PI + (u.targetYaw ?? 0);
    rm.rotation.y += wrapAngleRad(goalYaw - rm.rotation.y) * rotLerpK;
    const goalY = u.downed ? -0.95 : u.crouching ? -0.45 : 0;
    const goalRotX = u.downed ? -1.15 : 0;
    rm.position.y += (goalY - rm.position.y) * rotLerpK;
    rm.rotation.x += (goalRotX - rm.rotation.x) * rotLerpK;

    // Animated limb stride when teammate moves!
    const moveSpd = Math.hypot(rm.position.x - oldX, rm.position.z - oldZ) / Math.max(0.001, dt);
    if (u && u.legL?.hipPivot && u.legR?.hipPivot) {
      if (!u.downed && moveSpd > 0.25) {
        u.walkPhase = (u.walkPhase || 0) + dt * Math.min(14, 4 + moveSpd * 1.4);
        const s = Math.sin(u.walkPhase) * Math.min(0.68, moveSpd * 0.12);
        u.legL.hipPivot.rotation.x = s;
        u.legR.hipPivot.rotation.x = -s;
        const lift = Math.cos(u.walkPhase) * Math.min(0.65, moveSpd * 0.12);
        u.legL.shinPivot.rotation.x = Math.max(0, -lift);
        u.legR.shinPivot.rotation.x = Math.max(0, lift);
        u.torsoGroup.rotation.y = -s * 0.16;
        if (u.armL?.shoulderPivot) u.armL.shoulderPivot.rotation.x = -s * 0.65;
      } else {
        u.legL.shinPivot.rotation.x *= Math.exp(-16 * dt);
        u.legR.shinPivot.rotation.x *= Math.exp(-16 * dt);
        u.torsoGroup.rotation.y *= Math.exp(-16 * dt);
        u.legL.hipPivot.rotation.x *= 0.82;
        u.legR.hipPivot.rotation.x *= 0.82;
        if (u.armL?.shoulderPivot) u.armL.shoulderPivot.rotation.x *= 0.82;
      }
    }
  }

  let closestDist = 999;
  let maxChase = 0;
  for (const ent of clientEntities) {
    const m = engine.entityMeshes[ent.id] || engine.ensureEntityMesh?.(ent.id, ent.x, ent.z);
    if (!m) continue;
    const extrap = ent.lastTickAt ? Math.min(0.11, Math.max(0, (now - ent.lastTickAt) / 1000)) : 0;
    const previousX = m.position.x;
    const previousZ = m.position.z;
    const goalX = ent.x + (ent.vx || 0) * extrap;
    const goalZ = ent.z + (ent.vz || 0) * extrap;
    if (Math.hypot(goalX - m.position.x, goalZ - m.position.z) > 6.5) {
      m.position.x = ent.x;
      m.position.z = ent.z;
    } else {
      m.position.x += (goalX - m.position.x) * lerpK;
      m.position.z += (goalZ - m.position.z) * lerpK;
    }
    m.rotation.y += wrapAngleRad((ent.yaw || 0) - m.rotation.y) * rotLerpK;
    const goalY = ent.ko ? 0.24 : (ent.dropY || 0);
    const goalRotX = ent.ko ? -1.48 : 0;
    m.position.y += (goalY - m.position.y) * rotLerpK;
    m.rotation.x += (goalRotX - m.rotation.x) * rotLerpK;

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
          frozen: !!ent.frozen || ent.mode === 'FROZEN',
        });
      }
      const immobilized = ent.ko || ent.stunned || ent.frozen || ent.mode === 'FROZEN';
      const distance = Math.hypot(m.position.x - previousX, m.position.z - previousZ);
      const walking = !immobilized && distance < 1;
      const speed = walking ? distance / Math.max(dt, 0.001) : 0;
      const blend = 1 - Math.exp(-13 * dt);
      u.gait = (u.gait || 0) * (1 - blend) + Math.min(1, speed / 2.8) * blend;
      u.step = (u.step || 0) + (walking ? distance * 3.25 / Math.max(1, u.bodyScale) : 0);
      const stride = Math.sin(u.step) * u.gait;
      const lift = Math.cos(u.step) * u.gait;
      const chase = ent.mode === 'CHASE' && !immobilized;
      u.legL.hip.rotation.x = stride * 0.59;
      u.legR.hip.rotation.x = -stride * 0.59;
      u.legL.knee.rotation.x = Math.max(0, -lift) * 0.58;
      u.legR.knee.rotation.x = Math.max(0, lift) * 0.58;
      u.pelvis.position.y = 1.02 + Math.abs(stride) * 0.036;
      u.torso.rotation.y = -stride * 0.13;
      u.torso.rotation.x += ((chase ? 0.14 : 0.025) - u.torso.rotation.x) * blend;
      u.headGroup.rotation.y = stride * 0.075;
      u.headGroup.rotation.z = immobilized ? 0 : Math.sin(now * 0.0019 + ent.x) * 0.032;
      for (const [arm, sign] of [[u.armL, -1], [u.armR, 1]]) {
        const reach = chase ? -1.12 - sign * stride * 0.2 : sign * stride * 0.46;
        arm.shoulder.rotation.x += (reach - arm.shoulder.rotation.x) * blend;
        arm.elbow.rotation.x = -0.17 - Math.max(0, -sign * stride) * 0.32;
      }
    }

    const d = Math.hypot(ent.x - localPlayer.x, ent.z - localPlayer.z);
    if (!ent.ko && d < closestDist) closestDist = d;
    if (ent.mode === 'CHASE' && d < 22) maxChase = Math.max(maxChase, 1 - d / 22);

    // Animatronic footsteps you can hear (and locate) before you see them: only while it actually moves
    if (ent.id !== 'ziobenni' && !ent.ko && !ent.stunned && !ent.frozen && d < 17 && localPlayer.alive) {
      const st = entityStepState[ent.id] || (entityStepState[ent.id] = { x: ent.x, z: ent.z, acc: 0 });
      st.acc += Math.hypot(ent.x - st.x, ent.z - st.z);
      st.x = ent.x;
      st.z = ent.z;
      const stride = ent.mode === 'CHASE' ? 1.45 : 1.15;
      if (st.acc >= stride) {
        st.acc = 0;
        const dx = ent.x - localPlayer.x;
        const dz = ent.z - localPlayer.z;
        const len = Math.hypot(dx, dz) || 1;
        // camera right vector = (cos yaw, -sin yaw)
        const pan = (dx / len) * Math.cos(localPlayer.yaw) - (dz / len) * Math.sin(localPlayer.yaw);
        const fall = 1 - d / 17;
        playEntityFootstep(getFloorSurfaceAt(ent.x, ent.z), 0.08 + fall * fall * 0.55, pan * 0.85, ent.mode === 'CHASE');
      }
    } else if (entityStepState[ent.id]) {
      entityStepState[ent.id].x = ent.x;
      entityStepState[ent.id].z = ent.z;
    }

    // Giant Zio Benni heavy stomps & screen shake!
    if (ent.id === 'ziobenni' && !ent.ko && !ent.stunned && !ent.frozen && d < 18 && now - lastStompAt > 680) {
      lastStompAt = now;
      const intensity = Math.max(0.15, 1 - d / 18);
      playGiantStomp(intensity);
      screenShake = Math.max(screenShake, intensity * 0.28);
    }
  }

  // Camera Positioning (Jumpscare / Spectator / Locker / First-Person)
  const specHud = $('spectator-hud');
  const downedBanner = $('downed-banner');
  let spectatorFlashOn = false;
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
      // True First-Person Spectator POV (shows exactly what the spectated teammate sees!)
      if (specHud) specHud.style.display = 'block';
      if (downedBanner) downedBanner.style.display = 'none';
      const aliveMates = Object.values(clientPlayers).filter((p) => p.alive && !isSameCode(p.code, profile.code));
      if (aliveMates.length > 0) {
        let tgt = aliveMates.find((m) => isSameCode(m.code, spectatorTargetCode)) || aliveMates[0];
        spectatorTargetCode = tgt.code;
        if ($('spectator-target-name').textContent !== tgt.name) {
          $('spectator-target-name').textContent = tgt.name;
        }
        // Hide spectated teammate's own 3D mesh so camera never clips inside their head!
        for (const [rmCode, rmObj] of Object.entries(engine.remoteMeshes)) {
          const isTgt = isSameCode(rmCode, tgt.code);
          if (isTgt) {
            rmObj.visible = false;
            if (rmObj.userData.cone) rmObj.userData.cone.visible = false;
          }
        }
        const rmTgt = engine.remoteMeshes[tgt.code];
        const tx = rmTgt ? rmTgt.position.x : tgt.x;
        const tz = rmTgt ? rmTgt.position.z : tgt.z;
        const eyeY = tgt.downed ? 0.58 : tgt.crouching ? 1.02 : 1.66;
        const camSmooth = 1 - Math.exp(-16 * dt);
        if (!animate._specInit || !isSameCode(animate._specLastCode, tgt.code)) {
          animate._specInit = true;
          animate._specLastCode = tgt.code;
          animate._specYaw = tgt.yaw || 0;
          animate._specPitch = tgt.pitch || 0;
          engine.camera.position.set(tx, eyeY, tz);
        } else {
          engine.camera.position.x += (tx - engine.camera.position.x) * camSmooth;
          engine.camera.position.y += (eyeY - engine.camera.position.y) * camSmooth;
          engine.camera.position.z += (tz - engine.camera.position.z) * camSmooth;
          let dyaw = (tgt.yaw || 0) - animate._specYaw;
          while (dyaw > Math.PI) dyaw -= Math.PI * 2;
          while (dyaw < -Math.PI) dyaw += Math.PI * 2;
          animate._specYaw += dyaw * camSmooth;
          animate._specPitch += ((tgt.pitch || 0) - animate._specPitch) * camSmooth;
        }
        engine.camera.rotation.order = 'YXZ';
        engine.camera.rotation.set(animate._specPitch, animate._specYaw, tgt.downed ? 0.22 : 0);
        spectatorFlashOn = !!tgt.flashOn;
      }
    } else {
      animate._specInit = false;
      if (specHud) specHud.style.display = 'none';
      const totalAdrCount = (localPlayer.selfRevives || 0) + (localAmmo.adrenaline || 0);
      if (downedBanner) {
        downedBanner.style.display = localPlayer.downed ? 'block' : 'none';
        if (localPlayer.downed) {
          $('bleedout-sec').textContent = String(Math.ceil(localPlayer.bleedout || 0));
          $('self-revive-prompt').textContent =
            totalAdrCount > 0
              ? `💉 TIENI PREMUTO [E] PER AUTO-RIANIMARTI (Adrenalina x${totalAdrCount})`
              : '⚠️ Nessuna Adrenalina — striscia verso un compagno!';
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

  // Local Flashlight & Viewmodels (also mirror spectated teammate's flashlight!)
  const flOn = localPlayer.alive
    ? localPlayer.flashOn && localPlayer.battery > 0 && !inLocker
    : spectatorFlashOn;
  if (engine.flashlight) {
    engine.flashlight.intensity = flOn
      ? localPlayer.alive && localPlayer.battery < 15 && Math.sin(now * 0.06) > 0.3
        ? 16
        : 95
      : 0;
  }
  const activeWId = activeLoadout[activeSlot];
  const activeWDef = WEAPONS[activeWId];
  engine.setActiveWeapon(activeWId);
  const activeReload = reloadState[activeWId];
  const activeReloadPct = activeReload
    ? Math.max(0, Math.min(1, 1 - (activeReload.until - now) / (activeReload.dur * 1000)))
    : 0;
  const activeChargePct =
    meleeChargeStart > 0 && activeWDef?.chargeable
      ? Math.min(1, (now - meleeChargeStart) / ((activeWDef.chargeTime || 1.0) * 1000))
      : 0;
  engine.updateWeaponViewmodels(now, dt, {
    weaponId: activeWId,
    flashOn: flOn,
    battery: localPlayer.battery,
    hasAmmo: activeWDef?.melee || (activeWDef?.magSize ? (localMag[activeWId] || 0) > 0 : (localAmmo[activeWId] || 0) > 0),
    reloadPct: activeReloadPct,
    chargePct: activeChargePct,
    bobX: moving ? Math.cos(now * 0.008) * 0.012 : 0,
    bobY: moving ? Math.sin(now * 0.016) * 0.012 : 0,
    visible: localPlayer.alive && !localPlayer.downed && !inLocker && !tabletOpen && now > jumpscareEndAt,
  });

  // Door Integrity / Breach HP Bar HUD (shown when near a closed closable door or a door under animatronic attack)
  const doorHud = $('door-hp-hud');
  if (doorHud && gameDoors) {
    let focusDoor = null;
    let focusDist = Infinity;
    for (const d of Object.values(gameDoors)) {
      if (!d || d.broken || !d.closable || !d.unlocked || d.open !== false) continue;
      const distD = Math.hypot(d.x - localPlayer.x, d.z - localPlayer.z);
      const isUnder = !!(d.breachingBy || (typeof d.breachHp === 'number' && d.breachHp < 0.99));
      const rangeLimit = isUnder ? 15.0 : 5.2;
      if (distD < rangeLimit && distD < focusDist) {
        focusDist = distD;
        focusDoor = d;
      }
    }
    if (focusDoor && !tabletOpen) {
      const hpPct = Math.max(0, Math.min(100, Math.round((typeof focusDoor.breachHp === 'number' ? focusDoor.breachHp : 1) * 100)));
      const maxB = focusDoor.maxBreaches || 2;
      const rem = Math.max(0, maxB - (focusDoor.breachCount || 0));
      const isUnder = !!(focusDoor.breachingBy || hpPct < 100);
      if (doorHud.style.display !== 'block') doorHud.style.display = 'block';
      doorHud.classList.toggle('under-attack', isUnder);
      const titleText = isUnder
        ? `⚠️ ${focusDoor.breachingByName || 'ANIMATRONIC'} STA SFONDANDO ${focusDoor.label.toUpperCase()}!`
        : `🔒 ${focusDoor.label.toUpperCase()} — CHIUSA`;
      const metaText = `${hpPct}% · Resistenza ${rem}/${maxB}`;
      const dTitle = $('door-hp-title');
      const dMeta = $('door-hp-meta');
      const dFill = $('door-hp-fill');
      if (dTitle && dTitle.textContent !== titleText) dTitle.textContent = titleText;
      if (dMeta && dMeta.textContent !== metaText) dMeta.textContent = metaText;
      if (dFill) {
        const wStr = `${hpPct}%`;
        if (dFill.style.width !== wStr) dFill.style.width = wStr;
      }
    } else if (doorHud.style.display !== 'none') {
      doorHud.style.display = 'none';
    }
  }

  // Update HUD bars (with dirty-checking cache to eliminate unnecessary 60fps DOM writes!)
  const danger = closestDist < 15 ? Math.max(0, Math.min(1, 1 - closestDist / 15)) : 0;
  bloodFlash = Math.max(0, bloodFlash - dt * 1.4);
  const lowHpBlood = localPlayer.alive ? Math.max(0, (45 - localPlayer.hp) / 45) * 0.55 : 0;
  const hc = (animate._hudCache = animate._hudCache || {});
  const bloodOp = String(Math.min(0.88, Math.max(bloodFlash * 0.72, lowHpBlood)).toFixed(2));
  if (hc.bloodOp !== bloodOp) {
    hc.bloodOp = bloodOp;
    $('blood-overlay').style.opacity = bloodOp;
  }
  const dangerOp = String((danger * 0.75).toFixed(2));
  if (hc.dangerOp !== dangerOp) {
    hc.dangerOp = dangerOp;
    $('danger-vignette').style.opacity = dangerOp;
  }
  const hpRound = Math.max(0, Math.min(100, Math.round(localPlayer.hp)));
  if (hc.hp !== hpRound) {
    hc.hp = hpRound;
    $('hp-fill').style.width = `${hpRound}%`;
    $('hp-fill').classList.toggle('low-hp', hpRound > 0 && hpRound <= 30);
    $('hp-txt').textContent = `${hpRound} HP`;
  }
  const totalAdrHud = (localPlayer.selfRevives || 0) + (localAmmo.adrenaline || 0);
  if (hc.adr !== totalAdrHud) {
    hc.adr = totalAdrHud;
    $('self-revive-badge').textContent = `💉x${totalAdrHud}`;
  }
  const noiseRound = Math.min(100, Math.round(localPlayer.noise));
  if (hc.noise !== noiseRound) {
    hc.noise = noiseRound;
    $('noise-fill').style.width = `${noiseRound}%`;
    $('noise-txt').textContent = noiseRound > 65 ? 'FORTE!' : noiseRound > 25 ? 'Passi' : 'Silenzio';
  }
  const stamRound = Math.round(localPlayer.stamina);
  if (hc.stam !== stamRound) {
    hc.stam = stamRound;
    $('stamina-fill').style.width = `${stamRound}%`;
  }
  const boostOn = now < localPlayer.speedBoostUntil;
  if (hc.boost !== boostOn) {
    hc.boost = boostOn;
    $('boost-txt').textContent = boostOn ? '⚡ TURBO!' : '';
  }
  const batRound = Math.round(localPlayer.battery);
  if (hc.bat !== batRound) {
    hc.bat = batRound;
    $('battery-fill').style.width = `${batRound}%`;
  }
  if (hc.flOn !== flOn) {
    hc.flOn = flOn;
    const flBadge = $('flash-stealth-badge');
    if (flBadge) {
      flBadge.textContent = flOn ? 'ACCESA · VISIBILE' : 'SPENTA · NASCOSTO';
      flBadge.style.color = flOn ? '#f59e0b' : '#4ade80';
    }
  }
  if (hc.crouch !== localPlayer.crouching) {
    hc.crouch = localPlayer.crouching;
    $('crouch-status').textContent = localPlayer.crouching ? 'Accovacciato' : 'In piedi';
  }

  // Heartbeat & Dynamic Cinematic Horror Soundtrack
  const allFusesFixed = Object.values(gameFuses).length > 0 && Object.values(gameFuses).every((f) => f.fixed);
  if (danger > 0.25 && localPlayer.alive) playHeartbeat(now, danger);
  updateHorrorMusic(now, screen, gameStatus, Math.max(danger, maxChase), { blackout: !allFusesFixed });

  // World VFX (Vibrating Fuse Lights, Explosions, Debris, Blood, Doors, Lockers, Cameras)
  engine.updateAnimatedEffects(now, dt, {
    danger,
    sanity: localPlayer.downed ? 0.65 : 0,
    jumpscare: now < jumpscareEndAt ? 1 : 0,
    blood: Math.max(bloodFlash, lowHpBlood),
    doors: gameDoors,
    fuses: gameFuses,
    allFusesFixed,
  });

  // Minimap (Pure Fog-of-War + Color-Coded Teammates + Tactical Pings, ZERO Animatronics!)
  const mmInterval = engine.qualityLevel === 'low' ? 140 : 75;
  if (!animate._lastMm || now - animate._lastMm >= mmInterval) {
    animate._lastMm = now;
    if (activePings.length > 0) {
      activePings = activePings.filter((pg) => now - pg.createdAt < 8600);
    }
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
      pings: activePings,
    });
  }

  // Through-Wall Teammate Nameplates (color dot + name + HP + distance)
  updateTeammateMarkers();

  // Live CCTV feed (with punch-down animation & permanent TV No-Signal static when broken!)
  if (tabletOpen && cctv) {
    const activeCamState = gameCctv[cctv.activeCamIndex] || null;
    const det = cctv.renderLiveFeed(
      engine.renderer,
      engine.scene,
      now,
      danger > 0.65,
      engine.cctvNvLight,
      clientEntities,
      engine,
      activeCamState
    );
    const mb = $('cctv-motion-badge');
    if (mb && det) {
      if (det.broken) {
        mb.textContent = '✖ SEGNALE ASSENTE — TELECAMERA DISTRUTTA';
        mb.classList.add('alert');
      } else if (det.motionDetected) {
        mb.textContent = `⚠ MOVIMENTO: ${det.detectedNames.join(', ')}`;
        mb.classList.add('alert');
      } else {
        mb.textContent = '● NESSUN MOVIMENTO';
        mb.classList.remove('alert');
      }
    }
  } else {
    engine.render();
  }
}

// =========================================================
// INPUT & DOM EVENT WIRING
// =========================================================
function initInputsAndUI() {
  const setAuthFeedback = (errMsg = '', statusMsg = '') => {
    const errEl = $('login-error');
    const stEl = $('login-status');
    if (errEl) {
      errEl.textContent = errMsg;
      errEl.style.display = errMsg ? 'block' : 'none';
    }
    if (stEl) {
      stEl.textContent = statusMsg;
      stEl.style.display = statusMsg ? 'block' : 'none';
    }
  };

  const updatePasswordStrength = (value, fillEl, lblEl) => {
    if (!fillEl || !lblEl) return;
    const v = String(value || '');
    if (!v) {
      fillEl.style.width = '0%';
      lblEl.textContent = '';
      return;
    }
    let score = 0;
    if (v.length >= 6) score++;
    if (v.length >= 10) score++;
    if (/[A-Z]/.test(v) && /[a-z]/.test(v)) score++;
    if (/[0-9]/.test(v)) score++;
    if (/[^a-zA-Z0-9]/.test(v)) score++;
    if (v.length < 6 || score <= 1) {
      fillEl.style.width = '30%';
      fillEl.style.backgroundColor = '#ef4444';
      lblEl.textContent = 'Debole';
      lblEl.style.color = '#f87171';
    } else if (score <= 3) {
      fillEl.style.width = '66%';
      fillEl.style.backgroundColor = '#f59e0b';
      lblEl.textContent = 'Media';
      lblEl.style.color = '#fbbf24';
    } else {
      fillEl.style.width = '100%';
      fillEl.style.backgroundColor = '#22c55e';
      lblEl.textContent = 'Forte';
      lblEl.style.color = '#4ade80';
    }
  };

  const showGooglePassSetupView = (setupData) => {
    authSession.pendingGoogleSetup = setupData;
    if ($('auth-main-panel')) $('auth-main-panel').style.display = 'none';
    if ($('forgot-pass-panel')) $('forgot-pass-panel').style.display = 'none';
    if ($('google-pass-setup-panel')) $('google-pass-setup-panel').style.display = 'flex';
    if ($('google-setup-email')) $('google-setup-email').textContent = setupData.email || 'Account Google verificato';
    if ($('google-setup-nick')) $('google-setup-nick').value = setupData.suggestedName || '';
    if ($('google-setup-pass')) $('google-setup-pass').value = '';
    if ($('google-setup-pass2')) $('google-setup-pass2').value = '';
    updatePasswordStrength('', $('gsetup-pass-strength-fill'), $('gsetup-pass-strength-lbl'));
    setAuthFeedback('', '');
    $('google-setup-pass')?.focus();
  };

  const showForgotPassView = (prefillEmail = '') => {
    if ($('auth-main-panel')) $('auth-main-panel').style.display = 'none';
    if ($('google-pass-setup-panel')) $('google-pass-setup-panel').style.display = 'none';
    if ($('forgot-pass-panel')) $('forgot-pass-panel').style.display = 'flex';
    const raw = String(prefillEmail || $('auth-username')?.value || '').trim();
    if ($('forgot-pass-email')) {
      $('forgot-pass-email').value = raw.includes('@') ? raw : '';
    }
    setAuthFeedback('', '');
    $('forgot-pass-email')?.focus();
  };

  const showMainAuthView = () => {
    authSession.pendingGoogleSetup = null;
    if ($('google-pass-setup-panel')) $('google-pass-setup-panel').style.display = 'none';
    if ($('forgot-pass-panel')) $('forgot-pass-panel').style.display = 'none';
    if ($('auth-main-panel')) $('auth-main-panel').style.display = 'block';
    setAuthFeedback('', '');
  };

  const setAuthTabMode = (mode) => {
    authFormMode = mode === 'register' ? 'register' : 'login';
    showMainAuthView();
    $('auth-tab-login')?.classList.toggle('active', authFormMode === 'login');
    $('auth-tab-register')?.classList.toggle('active', authFormMode === 'register');
    $('auth-tab-login')?.setAttribute('aria-selected', String(authFormMode === 'login'));
    $('auth-tab-register')?.setAttribute('aria-selected', String(authFormMode === 'register'));
    if ($('login-google-label')) {
      $('login-google-label').textContent = authFormMode === 'register' ? 'Iscriviti con Google' : 'Continua con Google';
    }
    if ($('login-google-tag')) {
      $('login-google-tag').textContent = authFormMode === 'register' ? '+ Password' : 'Un clic';
    }
    if ($('google-link-tip')) {
      $('google-link-tip').textContent =
        authFormMode === 'register'
          ? 'Dopo Google imposterai una password obbligatoria: dalla prossima volta con Google entrerai in un clic, oppure con Email e Password.'
          : 'Se hai già impostato una password entri subito in un clic con Google; al primo accesso Google te la faremo impostare una volta sola.';
    }
    if ($('auth-username-lbl')) {
      $('auth-username-lbl').textContent = authFormMode === 'register' ? 'Email (o Nome Utente)' : 'Email o Nome Utente';
    }
    if ($('auth-username')) {
      $('auth-username').placeholder =
        authFormMode === 'register' ? 'es. emanuele.orlandi@gmail.com' : 'es. nome@gmail.com oppure marco_99';
    }
    if ($('auth-display-wrap')) $('auth-display-wrap').style.display = authFormMode === 'register' ? 'flex' : 'none';
    if ($('auth-pass-strength')) {
      $('auth-pass-strength').style.display = authFormMode === 'register' ? 'flex' : 'none';
    }
    if ($('auth-forgot-pass-row')) {
      $('auth-forgot-pass-row').style.display = authFormMode === 'login' ? 'flex' : 'none';
    }
    if ($('auth-password')) {
      $('auth-password').setAttribute('autocomplete', authFormMode === 'register' ? 'new-password' : 'current-password');
    }
    if ($('auth-submit-btn')) {
      $('auth-submit-btn').textContent = authFormMode === 'register' ? 'ISCRIVITI E GIOCA' : "ACCEDI ALL'ACCOUNT";
    }
    setAuthFeedback('', '');
  };

  // Password show/hide eye toggles across all auth & account modals
  document.querySelectorAll('[data-toggle-pass]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-toggle-pass');
      const inp = targetId ? $(targetId) : null;
      if (!inp) return;
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      btn.textContent = show ? '🙈' : '👁️';
    });
  });

  if ($('auth-password')) {
    $('auth-password').addEventListener('input', (e) => {
      if (authFormMode === 'register') {
        updatePasswordStrength(e.target.value, $('auth-pass-strength-fill'), $('auth-pass-strength-lbl'));
      }
    });
  }
  if ($('google-setup-pass')) {
    $('google-setup-pass').addEventListener('input', (e) => {
      updatePasswordStrength(e.target.value, $('gsetup-pass-strength-fill'), $('gsetup-pass-strength-lbl'));
    });
  }

  // Splash Screen
  $('enter-game-btn').onclick = async () => {
    ensureAudio();
    const enterBtn = $('enter-game-btn');
    if (enterBtn) enterBtn.disabled = true;
    try {
      // Wait briefly for saved cookie / Firebase browserLocalPersistence session to finish restoring
      await Promise.race([authBootPromise, new Promise((r) => setTimeout(r, 1700))]);
    } catch {}
    if (enterBtn) enterBtn.disabled = false;
    const sv = $('splash-video');
    if (sv) sv.pause();
    $('splash-screen').style.display = 'none';
    if (authSession.pendingGoogleSetup) {
      screen = 'login';
      $('login-screen').style.display = 'flex';
      showGooglePassSetupView(authSession.pendingGoogleSetup);
    } else if (authSession.accountId && profile.name) {
      enterLobby();
    } else {
      screen = 'login';
      $('login-screen').style.display = 'flex';
      setAuthTabMode('login');
      $('auth-username')?.focus();
    }
  };
  if ($('splash-switch-account-btn')) {
    $('splash-switch-account-btn').onclick = async () => {
      ensureAudio();
      const sv = $('splash-video');
      if (sv) sv.pause();
      $('splash-screen').style.display = 'none';
      await logoutAccount(true);
    };
  }
  $('splash-mute-btn').onclick = () => {
    const sv = $('splash-video');
    if (!sv) return;
    sv.muted = !sv.muted;
    $('splash-mute-btn').setAttribute('aria-pressed', String(!sv.muted));
    $('splash-mute-btn').querySelector('span').textContent = sv.muted ? 'Attiva audio' : 'Disattiva audio';
  };
  $('skip-load-btn').onclick = () => {
    skipLoadingNow = true;
  };

  // Auth Tabs & Unified Google + Email/Password Auth
  if ($('auth-tab-login')) $('auth-tab-login').onclick = () => setAuthTabMode('login');
  if ($('auth-tab-register')) $('auth-tab-register').onclick = () => setAuthTabMode('register');
  if ($('google-setup-back-btn')) $('google-setup-back-btn').onclick = () => showMainAuthView();
  if ($('auth-forgot-pass-btn')) $('auth-forgot-pass-btn').onclick = () => showForgotPassView();
  if ($('forgot-pass-back-btn')) $('forgot-pass-back-btn').onclick = () => showMainAuthView();

  // Automated Firebase Password Reset Email form
  const forgotPassForm = $('forgot-pass-panel');
  if (forgotPassForm) {
    forgotPassForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (authBusy) return;
      const email = String($('forgot-pass-email')?.value || '').trim();
      if (!email || !email.includes('@')) {
        setAuthFeedback('Inserisci un indirizzo email valido (es. nome@gmail.com).', '');
        return;
      }
      authBusy = true;
      const btn = $('forgot-pass-submit-btn');
      if (btn) btn.disabled = true;
      setAuthFeedback('', 'Invio email di ripristino tramite Firebase...');
      try {
        const res = await sendFirebasePasswordReset(email);
        setAuthFeedback(
          '',
          `✓ Email inviata a ${res.email}! Apri il link nell'email (controlla anche Spam) per impostare la nuova password, poi torna su Accedi.`
        );
        showToast('✉️ Email di ripristino password inviata!', '#38bdf8');
      } catch (err) {
        setAuthFeedback(err?.message || 'Impossibile inviare l\'email di ripristino.', '');
      } finally {
        authBusy = false;
        if (btn) btn.disabled = false;
      }
    });
  }

  // Optional Online Server URL configurator (useful when hosting frontend on GitHub Pages)
  const serverToggleBtn = $('auth-server-toggle-btn');
  const serverPanel = $('auth-server-panel');
  const serverInput = $('auth-server-url-input');
  const serverSaveBtn = $('auth-server-save-btn');
  const serverMsg = $('auth-server-msg');
  if (serverInput) {
    serverInput.value = getOnlineServerBaseUrl();
  }
  if (serverToggleBtn && serverPanel) {
    serverToggleBtn.onclick = () => {
      const open = serverPanel.style.display === 'none';
      serverPanel.style.display = open ? 'flex' : 'none';
      if (open && serverMsg) {
        const cur = getOnlineServerBaseUrl();
        serverMsg.textContent = cur
          ? `Server configurato: ${cur}`
          : isStaticGithubHostWithoutBackend()
          ? 'Modalità attuale: Cloud Firebase + P2P Online (GitHub Pages).'
          : 'Modalità attuale: Server Online automatico.';
        serverMsg.style.color = '#94a3b8';
      }
    };
  }
  if (serverSaveBtn && serverInput && serverMsg) {
    serverSaveBtn.onclick = async () => {
      const raw = serverInput.value.trim();
      const saved = setOnlineServerBaseUrl(raw);
      serverInput.value = saved;
      if (!saved) {
        serverMsg.textContent = '✓ Ripristinata modalità Auto / Cloud Firebase + P2P.';
        serverMsg.style.color = '#4ade80';
        return;
      }
      serverMsg.textContent = 'Verifica connessione al server online...';
      serverMsg.style.color = '#38bdf8';
      const check = await fetchAuthApi('/api/status', { method: 'GET' });
      if (check.available && check.ok && check.data?.ok) {
        serverMsg.textContent = `✓ Connesso al server online (${check.data.onlineCount || 0} giocatori online)!`;
        serverMsg.style.color = '#4ade80';
        await restorePersistentServerSession();
      } else {
        serverMsg.textContent = '⚠ Server non raggiungibile: controlla l\'URL oppure svuota il campo per usare Cloud P2P.';
        serverMsg.style.color = '#f59e0b';
      }
    };
  }

  const googleBtn = $('login-google-btn');
  if (googleBtn) {
    googleBtn.onclick = async () => {
      if (authBusy) return;
      authBusy = true;
      googleBtn.disabled = true;
      setAuthFeedback(
        '',
        authFormMode === 'register' ? 'Verifica Google per iscrizione...' : 'Accesso con Google in corso...'
      );
      try {
        const signedUser = await signInWithGoogleAccount();
        const user = (await reloadCurrentFirebaseUser()) || signedUser;
        const fbToken = await user.getIdToken(true);
        const hasFbPassword = currentFirebaseUserHasPasswordProvider();
        const cloudCheck = await checkCloudUserProfileExists(user.uid);

        const apiRes = await fetchAuthApi('/api/auth/google', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            firebaseIdToken: fbToken,
            mode: authFormMode,
            displayName: user.displayName || '',
            hasFirebasePassword: hasFbPassword,
            hasCloudProfile: Boolean(cloudCheck.exists),
            cloudDisplayName: cloudCheck.displayName || '',
          }),
        });

        if (apiRes.available) {
          const data = apiRes.data || {};
          if (!apiRes.ok || !data.ok) {
            setAuthFeedback(data.error || 'Accesso con Google non riuscito.', '');
          } else if (data.needsPasswordSetup) {
            showGooglePassSetupView({
              user,
              firebaseIdToken: fbToken,
              email: data.email || user.email || '',
              suggestedName: data.suggestedName || cloudCheck.displayName || user.displayName?.split(' ')[0] || '',
              isNewAccount: Boolean(data.isNewAccount),
              staticMode: false,
            });
          } else if (data.account?.accountId) {
            await applyUnifiedServerAccount(data.account, data.sessionToken, user, false);
            showToast(
              data.linkedExisting
                ? `✓ Account esistente collegato a Google! Bentornato ${profile.name}!`
                : `✓ Accesso Google attivo: bentornato ${profile.name}!`,
              '#4ade80'
            );
          }
        } else {
          // Static hosting (GitHub Pages): ask password ONLY on first-ever setup.
          // Returning Google users who already have a Firestore profile or linked password enter in 1 click!
          const verifiedEmail = user.emailVerified ? normEmailClient(user.email) : '';
          const existingStatic = findStaticAccountByGoogleOrEmail(user.uid, verifiedEmail);
          const hasSetupDone = Boolean(existingStatic?.passHash || hasFbPassword || cloudCheck.exists);

          if (!hasSetupDone) {
            showGooglePassSetupView({
              user,
              firebaseIdToken: fbToken,
              email: verifiedEmail || user.email || '',
              suggestedName:
                existingStatic?.name ||
                cloudCheck.displayName ||
                user.displayName?.split(' ')[0] ||
                (verifiedEmail ? verifiedEmail.split('@')[0] : 'Operatore'),
              isNewAccount: !existingStatic && !cloudCheck.exists,
              staticMode: true,
              existingStaticId: existingStatic?.accountId || '',
            });
          } else {
            if (existingStatic) {
              existingStatic.googleUid = user.uid;
              if (verifiedEmail) existingStatic.email = verifiedEmail;
              upsertStaticVaultAccount(existingStatic);
              setStaticActiveAccountId(existingStatic.accountId);
            }
            await completeGoogleLogin(user, false, existingStatic);
          }
        }
      } catch (err) {
        setAuthFeedback(formatGoogleAuthError(err), '');
      } finally {
        authBusy = false;
        googleBtn.disabled = false;
      }
    };
  }

  // Step 2: Complete "Iscriviti con Google" by saving account password
  const googleSetupForm = $('google-pass-setup-panel');
  if (googleSetupForm) {
    googleSetupForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (authBusy || !authSession.pendingGoogleSetup) return;
      const pending = authSession.pendingGoogleSetup;
      const nick = String($('google-setup-nick')?.value || '').trim();
      const pass = String($('google-setup-pass')?.value || '');
      const pass2 = String($('google-setup-pass2')?.value || '');

      if (nick.length < 2) {
        setAuthFeedback('Inserisci un nickname di almeno 2 caratteri.', '');
        return;
      }
      if (pass.length < 6) {
        setAuthFeedback('La password deve avere almeno 6 caratteri.', '');
        return;
      }
      if (pass !== pass2) {
        setAuthFeedback('Le due password non coincidono.', '');
        return;
      }

      authBusy = true;
      const btn = $('google-setup-submit-btn');
      if (btn) btn.disabled = true;
      setAuthFeedback('', 'Verifica nickname e salvataggio account...');
      try {
        // Strict uniqueness check against Firestore before completing account setup
        const nickCheck = await checkCloudNicknameAvailable(nick, pending.user?.uid || '');
        if (!nickCheck.available) {
          setAuthFeedback(nickCheck.reason || `Il nickname "${nick}" è già in uso da un altro account!`, '');
          return;
        }
        const freshToken = pending.user ? await pending.user.getIdToken(true) : pending.firebaseIdToken;
        const apiRes = pending.staticMode
          ? { available: false }
          : await fetchAuthApi('/api/auth/google/complete', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                firebaseIdToken: freshToken,
                password: pass,
                displayName: nick,
              }),
            });

        // Link Email+Password credential onto Firebase Google user so BOTH Google AND Email+Password login open the exact same UID!
        const targetEmail = pending.email || pending.user?.email || '';
        let fbLinkRes = { ok: false, skipped: true };
        if (targetEmail) {
          fbLinkRes = await linkFirebasePasswordToCurrentUser(targetEmail, pass).catch(() => ({ ok: false }));
        }

        if (apiRes.available) {
          const data = apiRes.data || {};
          if (!apiRes.ok || !data.ok || !data.account?.accountId) {
            setAuthFeedback(data.error || 'Impossibile completare la registrazione.', '');
            return;
          }
          if ($('google-setup-pass')) $('google-setup-pass').value = '';
          if ($('google-setup-pass2')) $('google-setup-pass2').value = '';
          authSession.pendingGoogleSetup = null;
          await applyUnifiedServerAccount(data.account, data.sessionToken, pending.user, false);
          if (fbLinkRes.code === 'auth/operation-not-allowed') {
            showToast('✓ Account Google salvato! Sugli altri dispositivi entra sempre con Google.', '#4ade80');
          } else {
            showToast('✓ Password salvata! Dalla prossima volta con Google entri subito in un clic.', '#4ade80');
          }
        } else {
          // Static hosting (GitHub Pages): store PBKDF2-SHA256 hash linked to Firebase UID & verified email
          const verifiedEmail = pending.user?.emailVerified
            ? normEmailClient(pending.user.email)
            : normEmailClient(pending.email);
          const accId = pending.existingStaticId || pending.user?.uid || `ACC_${createClientToken().replace(/[^a-zA-Z0-9]/g, '').slice(0, 16).toUpperCase()}`;
          const passHash = await staticVaultHashPassword(pass);
          const rec = upsertStaticVaultAccount({
            accountId: accId,
            email: verifiedEmail || pending.email || '',
            username: '',
            name: nick.slice(0, 16),
            googleUid: pending.user?.uid || '',
            passHash,
            createdAt: Date.now(),
          });
          setStaticActiveAccountId(rec.accountId);
          if ($('google-setup-pass')) $('google-setup-pass').value = '';
          if ($('google-setup-pass2')) $('google-setup-pass2').value = '';
          authSession.pendingGoogleSetup = null;
          if (pending.user) {
            await completeGoogleLogin(pending.user, false, rec);
          } else {
            await applyUnifiedServerAccount(
              {
                accountId: rec.accountId,
                email: rec.email,
                name: rec.name,
                hasPassword: true,
                hasGoogle: Boolean(rec.googleUid),
                googleUid: rec.googleUid,
              },
              '',
              null,
              false
            );
          }
          showToast('✓ Password salvata! Dalla prossima volta con Google entri subito in un clic.', '#4ade80');
        }
      } catch {
        setAuthFeedback('Errore nel salvataggio dell\'account. Riprova tra un attimo.', '');
      } finally {
        authBusy = false;
        if (btn) btn.disabled = false;
      }
    });
  }

  const authForm = $('auth-form');
  if (authForm) {
    authForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (authBusy) return;
      const ident = String($('auth-username')?.value || '').trim();
      const password = String($('auth-password')?.value || '');
      const displayName = String($('auth-display-name')?.value || '').trim();

      if (ident.length < 3) {
        setAuthFeedback('Inserisci una email valida oppure un nome utente di almeno 3 caratteri.', '');
        return;
      }
      if (password.length < 6) {
        setAuthFeedback('La password deve avere almeno 6 caratteri.', '');
        return;
      }

      authBusy = true;
      const submitBtn = $('auth-submit-btn');
      if (submitBtn) submitBtn.disabled = true;
      setAuthFeedback('', authFormMode === 'register' ? 'Creazione account permanente...' : 'Verifica credenziali...');

      try {
        const endpoint = authFormMode === 'register' ? '/api/auth/register' : '/api/auth/login';
        const isEmail = ident.includes('@');

        // For Email registrations/logins, also authenticate with Firebase Auth so the unified Firebase UID
        // is shared between server.js and Firestore (and all layouts/skins/progress save to Firebase!).
        let preFbUser = null;
        let preFbToken = '';
        if (isEmail) {
          if (authFormMode === 'register') {
            const fbRegPre = await ensureFirebaseEmailPasswordAccount(ident, password).catch(() => ({ ok: false }));
            if (fbRegPre.ok && fbRegPre.user) {
              preFbUser = fbRegPre.user;
              preFbToken = await preFbUser.getIdToken(true).catch(() => '');
            } else if (fbRegPre.code === 'auth/email-already-in-use') {
              const fbSignPre = await signInFirebaseEmailPassword(ident, password).catch(() => ({ ok: false }));
              if (fbSignPre.ok && fbSignPre.user) {
                preFbUser = fbSignPre.user;
                preFbToken = fbSignPre.idToken || '';
              }
            }
          } else {
            const fbSignPre = await signInFirebaseEmailPassword(ident, password).catch(() => ({ ok: false }));
            if (fbSignPre.ok && fbSignPre.user) {
              preFbUser = fbSignPre.user;
              preFbToken = fbSignPre.idToken || '';
            }
          }
        }

        const body =
          authFormMode === 'register'
            ? {
                email: isEmail ? ident : undefined,
                username: isEmail ? undefined : ident,
                password,
                displayName: displayName || (isEmail ? ident.split('@')[0] : ident),
                firebaseIdToken: preFbToken || undefined,
              }
            : { identifier: ident, username: ident, password };

        const apiRes = await fetchAuthApi(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });

        if (apiRes.available) {
          const data = apiRes.data || {};
          if (!apiRes.ok || !data.ok || !data.account?.accountId) {
            // If login failed on server with an email, but Firebase accepted the email+password
            // (e.g. account was created via Google+password or on another device / after server restart), sync seamlessly!
            if (authFormMode === 'login' && isEmail) {
              const fbSign = preFbUser && preFbToken
                ? { ok: true, user: preFbUser, idToken: preFbToken }
                : await signInFirebaseEmailPassword(ident, password);
              if (fbSign.ok && fbSign.idToken) {
                const syncRes = await fetchAuthApi('/api/auth/sync-firebase-password', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    firebaseIdToken: fbSign.idToken,
                    password,
                    displayName: fbSign.user?.displayName || '',
                  }),
                });
                if (syncRes.available && syncRes.ok && syncRes.data?.ok && syncRes.data?.account?.accountId) {
                  if ($('auth-password')) $('auth-password').value = '';
                  await applyUnifiedServerAccount(syncRes.data.account, syncRes.data.sessionToken, fbSign.user, false);
                  showToast(`✓ Account sincronizzato con Firebase! Bentornato ${profile.name}!`, '#4ade80');
                  return;
                }
              }
            }
            setAuthFeedback(data.error || data.reason || 'Credenziali non valide o account già registrato.', '');
            return;
          }
          // If server login succeeded with an email that wasn't signed into Firebase yet, mirror it into Firebase Auth so Firestore saves work!
          let finalFbUser = preFbUser;
          if (!finalFbUser && isEmail) {
            const fbMirrored = await ensureFirebaseEmailPasswordAccount(ident, password).catch(() => ({ ok: false }));
            if (fbMirrored.ok && fbMirrored.user) finalFbUser = fbMirrored.user;
          }
          if ($('auth-password')) $('auth-password').value = '';
          await applyUnifiedServerAccount(data.account, data.sessionToken, finalFbUser || null, false);
          showToast(
            authFormMode === 'register'
              ? `✓ Account creato e salvato su Firebase! Benvenuto ${profile.name}!`
              : `✓ Bentornato ${profile.name}!`,
            '#4ade80'
          );
        } else {
          // Static hosting (GitHub Pages): MANDATORY Firebase Auth + Firestore registration!
          // Never create local-only ACC_ ghost accounts that don't exist in Firebase.
          if (!isEmail) {
            setAuthFeedback(
              'Per registrarti o accedere online inserisci la tua Email (es. nome@gmail.com) oppure usa "Continua con Google".',
              ''
            );
            return;
          }
          const emailVal = normEmailClient(ident);
          if (!emailVal) {
            setAuthFeedback('Inserisci un indirizzo email valido (es. nome@gmail.com).', '');
            return;
          }

          if (authFormMode === 'register') {
            const fbReg = await ensureFirebaseEmailPasswordAccount(emailVal, password);
            if (!fbReg.ok || !fbReg.user?.uid) {
              const code = String(fbReg.code || '');
              if (code === 'auth/email-already-in-use') {
                setAuthFeedback(
                  `Esiste già un account Firebase con "${emailVal}". Vai su Accedi oppure usa "Continua con Google"!`,
                  ''
                );
              } else if (code === 'auth/operation-not-allowed') {
                console.warn('[Firebase] Email/Password is off: Console > Authentication > Sign-in method');
                setAuthFeedback(EMAIL_LOGIN_OFF, '');
              } else if (code === 'auth/network-request-failed') {
                setAuthFeedback('Connessione assente o instabile. Controlla la rete e riprova.', '');
              } else if (code === 'auth/weak-password') {
                setAuthFeedback('Password troppo debole: usa almeno 6 caratteri.', '');
              } else if (code === 'auth/invalid-email') {
                setAuthFeedback('Indirizzo email non valido.', '');
              } else {
                setAuthFeedback(
                  `Registrazione non riuscita${code ? ` (${code.replace('auth/', '')})` : ''}. Riprova o usa Google.`,
                  ''
                );
              }
              return;
            }
            const fbUser = fbReg.user;
            const passHash = await staticVaultHashPassword(password);
            const nick = (displayName || emailVal.split('@')[0] || 'Operatore').trim().slice(0, 16) || 'Operatore';
            const rec = upsertStaticVaultAccount({
              accountId: fbUser.uid,
              email: emailVal,
              username: '',
              name: nick,
              googleUid: fbUser.uid,
              passHash,
              createdAt: Date.now(),
            });
            setStaticActiveAccountId(fbUser.uid);
            if ($('auth-password')) $('auth-password').value = '';
            await applyUnifiedServerAccount(
              {
                accountId: fbUser.uid,
                email: emailVal,
                username: '',
                name: nick,
                hasPassword: true,
                hasGoogle: false,
                googleUid: fbUser.uid,
              },
              '',
              fbUser,
              false
            );
            showToast(`✓ Account registrato su Firebase Cloud! Benvenuto ${profile.name}!`, '#4ade80');
          } else {
            // Mandatory Firebase Auth sign-in (if not registered in Firebase, user MUST register!)
            const fbSign = await signInFirebaseEmailPassword(emailVal, password);
            if (!fbSign.ok || !fbSign.user?.uid) {
              const code = String(fbSign.code || '');
              if (code === 'auth/user-not-found' || code === 'auth/invalid-credential') {
                setAuthFeedback(
                  'Account non registrato su Firebase o password errata. Se avevi un vecchio account locale, clicca "Iscriviti" per registrarti su Firebase Cloud (oppure usa Google)!',
                  ''
                );
              } else if (code === 'auth/wrong-password') {
                setAuthFeedback('Password errata. Riprova oppure clicca "Password dimenticata?" per reimpostarla.', '');
              } else if (code === 'auth/operation-not-allowed') {
                setAuthFeedback(EMAIL_LOGIN_OFF, '');
              } else if (code === 'auth/too-many-requests') {
                setAuthFeedback('Troppi tentativi. Attendi qualche minuto prima di riprovare.', '');
              } else {
                setAuthFeedback(
                  `Accesso non riuscito${code ? ` (${code.replace('auth/', '')})` : ''}. Clicca "Iscriviti" o usa Google.`,
                  ''
                );
              }
              return;
            }
            const fbUser = fbSign.user;
            const prevLocal = findStaticAccountByIdentifier(emailVal);
            const newHash = await staticVaultHashPassword(password);
            const existing = upsertStaticVaultAccount({
              accountId: fbUser.uid,
              email: emailVal,
              username: prevLocal?.username || '',
              name: prevLocal?.name || fbUser.displayName?.split(' ')[0] || emailVal.split('@')[0] || 'Operatore',
              googleUid: fbUser.uid,
              passHash: newHash,
              createdAt: prevLocal?.createdAt || Date.now(),
            });
            setStaticActiveAccountId(fbUser.uid);
            if ($('auth-password')) $('auth-password').value = '';
            await applyUnifiedServerAccount(
              {
                accountId: fbUser.uid,
                email: emailVal,
                username: existing.username || '',
                name: existing.name || 'Operatore',
                hasPassword: true,
                hasGoogle: Boolean(fbUser.providerData?.some((p) => p?.providerId === 'google.com')),
                googleUid: fbUser.uid,
              },
              '',
              fbUser,
              false
            );
            showToast(`✓ Bentornato ${profile.name}!`, '#4ade80');
          }
        }
      } catch {
        setAuthFeedback('Errore durante l\'autenticazione. Riprova tra un attimo.', '');
      } finally {
        authBusy = false;
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }

  // Option Drawer -> Set / Change Password Modal
  const openPasswordModal = () => {
    if ($('pw-modal-title')) {
      $('pw-modal-title').textContent = authSession.hasPassword ? 'CAMBIA PASSWORD ACCOUNT' : 'IMPOSTA PASSWORD ACCOUNT';
    }
    if ($('pw-current-wrap')) $('pw-current-wrap').style.display = authSession.hasPassword ? 'flex' : 'none';
    if ($('pw-modal-forgot-wrap')) {
      $('pw-modal-forgot-wrap').style.display = authSession.hasPassword && authSession.email ? 'block' : 'none';
    }
    if ($('pw-current-input')) $('pw-current-input').value = '';
    if ($('pw-new-input')) $('pw-new-input').value = '';
    if ($('pw-confirm-input')) $('pw-confirm-input').value = '';
    if ($('pw-modal-error')) $('pw-modal-error').style.display = 'none';
    if ($('password-modal')) $('password-modal').style.display = 'flex';
    (authSession.hasPassword ? $('pw-current-input') : $('pw-new-input'))?.focus();
  };

  if ($('account-set-pass-btn')) $('account-set-pass-btn').onclick = openPasswordModal;
  if ($('pw-modal-forgot-btn')) {
    $('pw-modal-forgot-btn').onclick = async () => {
      if (!authSession.email) return;
      const btn = $('pw-modal-forgot-btn');
      const errEl = $('pw-modal-error');
      if (btn) btn.disabled = true;
      try {
        const res = await sendFirebasePasswordReset(authSession.email);
        if (errEl) errEl.style.display = 'none';
        showToast(`✉️ Email di ripristino inviata a ${res.email}!`, '#38bdf8');
      } catch (err) {
        if (errEl) {
          errEl.textContent = err?.message || 'Impossibile inviare l\'email di ripristino.';
          errEl.style.display = 'block';
        }
      } finally {
        if (btn) btn.disabled = false;
      }
    };
  }
  if ($('pw-cancel-btn')) {
    $('pw-cancel-btn').onclick = () => {
      if ($('password-modal')) $('password-modal').style.display = 'none';
    };
  }
  if ($('pw-save-btn')) {
    $('pw-save-btn').onclick = async () => {
      const currentPassword = String($('pw-current-input')?.value || '');
      const newPassword = String($('pw-new-input')?.value || '');
      const confirmPassword = String($('pw-confirm-input')?.value || '');
      const errEl = $('pw-modal-error');
      const setErr = (m) => {
        if (!errEl) return;
        errEl.textContent = m;
        errEl.style.display = m ? 'block' : 'none';
      };
      if (newPassword.length < 6) {
        setErr('La nuova password deve avere almeno 6 caratteri.');
        return;
      }
      if (newPassword !== confirmPassword) {
        setErr('Le due password non coincidono.');
        return;
      }
      if (authSession.hasPassword && !currentPassword && !authSession.firebaseUser) {
        setErr('Inserisci la password attuale.');
        return;
      }
      setErr('');
      const saveBtn = $('pw-save-btn');
      if (saveBtn) saveBtn.disabled = true;
      try {
        const fbToken = authSession.firebaseUser ? await getCurrentFirebaseIdToken(false) : '';
        const apiRes = await fetchAuthApi('/api/auth/password', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(authSession.sessionToken ? { Authorization: `Bearer ${authSession.sessionToken}` } : {}),
          },
          body: JSON.stringify({ currentPassword, newPassword, firebaseIdToken: fbToken || undefined }),
        });

        if (apiRes.available) {
          const data = apiRes.data || {};
          if (!apiRes.ok || !data.ok) {
            setErr(data.error || 'Impossibile salvare la password.');
            return;
          }
          if (data.account?.email) authSession.email = data.account.email;
        } else {
          // Static hosting (GitHub Pages): update/create PBKDF2 hash in local vault
          const vault = readStaticVault();
          const existing =
            vault[authSession.accountId] ||
            findStaticAccountByGoogleOrEmail(authSession.googleUid, authSession.email) || {
              accountId: authSession.accountId,
              email: normEmailClient(authSession.email),
              username: authSession.username || '',
              name: profile.name || 'Operatore',
              googleUid: authSession.googleUid || authSession.firebaseUser?.uid || '',
              createdAt: Date.now(),
            };
          if (existing.passHash && !authSession.firebaseUser) {
            const validCur = await staticVaultVerifyPassword(currentPassword, existing.passHash);
            if (!validCur) {
              setErr('La password attuale non è corretta.');
              return;
            }
          }
          existing.passHash = await staticVaultHashPassword(newPassword);
          existing.name = profile.name || existing.name;
          upsertStaticVaultAccount(existing);
        }

        if (authSession.email) {
          linkFirebasePasswordToCurrentUser(authSession.email, newPassword).catch(() => {});
        }
        authSession.hasPassword = true;
        updateAccountMetaUI();
        if ($('pw-current-input')) $('pw-current-input').value = '';
        if ($('pw-new-input')) $('pw-new-input').value = '';
        if ($('pw-confirm-input')) $('pw-confirm-input').value = '';
        if ($('password-modal')) $('password-modal').style.display = 'none';
        showToast('✓ Password salvata! Ora puoi entrare sia con Email e Password sia con Google.', '#4ade80');
      } catch {
        setErr('Errore nel salvataggio della password. Riprova tra un attimo.');
      } finally {
        if (saveBtn) saveBtn.disabled = false;
      }
    };
  }

  // Option Drawer -> Explicit Link Google Account button
  if ($('account-link-google-btn')) {
    $('account-link-google-btn').onclick = async () => {
      const btn = $('account-link-google-btn');
      if (btn) btn.disabled = true;
      try {
        const user = await signInWithGoogleAccount();
        const fbToken = await user.getIdToken(true);
        const apiRes = await fetchAuthApi('/api/auth/link-google', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(authSession.sessionToken ? { Authorization: `Bearer ${authSession.sessionToken}` } : {}),
          },
          body: JSON.stringify({ firebaseIdToken: fbToken }),
        });

        if (apiRes.available) {
          const data = apiRes.data || {};
          if (!apiRes.ok || !data.ok) {
            showToast(data.error || 'Impossibile collegare Google.', '#ef4444');
            return;
          }
          if (data.account?.email) authSession.email = data.account.email;
        } else {
          const vault = readStaticVault();
          const cur = vault[authSession.accountId];
          if (cur) {
            cur.googleUid = user.uid;
            if (user.emailVerified && user.email) cur.email = normEmailClient(user.email);
            upsertStaticVaultAccount(cur);
          }
          if (user.email) authSession.email = normEmailClient(user.email) || user.email;
          try {
            await ensureCloudProfile(user, profile);
          } catch {}
        }

        authSession.hasGoogle = true;
        authSession.googleUid = user.uid;
        authSession.firebaseUser = user;
        updateAccountMetaUI();
        showToast('✓ Account Google collegato! Ora puoi accedere in entrambi i modi.', '#4ade80');
      } catch (err) {
        if (err?.code !== 'auth/popup-closed-by-user') {
          showToast(formatGoogleAuthError(err), '#f59e0b');
        }
      } finally {
        if (btn) btn.disabled = false;
      }
    };
  }

  // Logout / Switch Account
  if ($('logout-account-btn')) {
    $('logout-account-btn').onclick = () => logoutAccount(true);
  }

  // Rename Modal (Immutable Account ID -> friends stay permanently linked!)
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
  $('rename-save-btn').onclick = async () => {
    const n = $('rename-nick-input').value.trim().replace(/\s+/g, ' ').slice(0, 16);
    if (n.length < 2) {
      if ($('rename-error')) {
        $('rename-error').textContent = 'Il nickname deve avere almeno 2 caratteri.';
        $('rename-error').style.display = 'block';
      }
      return;
    }
    if ($('rename-error')) $('rename-error').style.display = 'none';
    const saveBtn = $('rename-save-btn');
    if (saveBtn) saveBtn.disabled = true;
    try {
      const fbUid = authSession.firebaseUser?.uid;
      if (fbUid) {
        const res = await renameCloudDisplayName(fbUid, authSession.nickSlug, n);
        authSession.nickSlug = res.nickSlug;
        profile.name = res.displayName;
        const vault = readStaticVault();
        if (vault[authSession.accountId]) {
          vault[authSession.accountId].name = res.displayName;
          writeStaticVault(vault);
        }
        saveProfile();
        net?.send({ type: 'RENAME_NICK', name: res.displayName });
      } else {
        const vault = readStaticVault();
        if (vault[authSession.accountId]) {
          vault[authSession.accountId].name = n;
          writeStaticVault(vault);
        }
        net?.send({ type: 'RENAME_NICK', name: n });
      }
    } catch (err) {
      if ($('rename-error')) {
        $('rename-error').textContent = err?.message || 'Impossibile aggiornare il nome.';
        $('rename-error').style.display = 'block';
      }
    } finally {
      if (saveBtn) saveBtn.disabled = false;
    }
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
    $('mute-btn').textContent = getMuted() ? '🔇 Audio OFF' : '🔊 Audio ON';
    recordWall?.setMuted(getMuted());
    saveProfile();
  };

  if ($('open-record-wall-btn')) {
    $('open-record-wall-btn').onclick = () => {
      if (screen !== 'lobby') return;
      ensureAudio();
      playTone(580, 0.05, 'sine', 0.08);
      if (emoteWheelOpen) setEmoteWheelOpen(false);
      if (recordWall?.isOpen) {
        recordWall.close();
      } else {
        stopDanceMusic(0.15);
        lastOwnDanceUntil = 0;
        recordWall?.open();
      }
    };
  }

  // Fortnite-Style Top Navigation Slider (LOBBY | ARMADIETTO | ARSENALE | LIVREE | VANTA R GARAGE)
  ['lobby', 'locker', 'arsenal', 'liveries', 'garage'].forEach((tab) => {
    const btn = $(`nav-tab-${tab}`);
    if (btn) {
      btn.onclick = () => {
        if (screen !== 'lobby') return;
        playTone(580, 0.05, 'sine', 0.08);
        setLobbyNavTab(tab);
      };
    }
  });
  if ($('quick-edit-arsenal-btn')) {
    $('quick-edit-arsenal-btn').onclick = () => setLobbyNavTab('arsenal');
  }
  if ($('quick-open-garage-btn')) {
    $('quick-open-garage-btn').onclick = () => setLobbyNavTab('garage');
  }
  if ($('bottom-open-garage-btn')) {
    $('bottom-open-garage-btn').onclick = () => setLobbyNavTab('garage');
  }

  // Mode Switcher (Survival vs Calvanico GP Racing)
  if ($('mode-btn-survival')) {
    $('mode-btn-survival').onclick = () => {
      if (!isHost || roomSettings.mode === 'survival') return;
      roomSettings.mode = 'survival';
      playTone(520, 0.06, 'sine', 0.09);
      sendRoomSettings();
      renderLobbyState();
    };
  }
  if ($('mode-btn-racing')) {
    $('mode-btn-racing').onclick = () => {
      if (!isHost || roomSettings.mode === 'racing') return;
      roomSettings.mode = 'racing';
      playTone(720, 0.07, 'triangle', 0.11);
      sendRoomSettings();
      renderLobbyState();
    };
  }
  if ($('mode-btn-royale')) {
    $('mode-btn-royale').onclick = () => {
      if (!isHost || roomSettings.mode === 'royale') return;
      roomSettings.mode = 'royale';
      if (!roomSettings.royaleTeam) roomSettings.royaleTeam = 'solo';
      if (!roomSettings.royalePlayers) roomSettings.royalePlayers = 50;
      if (typeof roomSettings.royaleRanked !== 'boolean') roomSettings.royaleRanked = true;
      if (!roomSettings.royaleDifficulty) roomSettings.royaleDifficulty = 'normal';
      playTone(660, 0.07, 'square', 0.09);
      sendRoomSettings();
      renderLobbyState();
    };
  }
  const sendRoyaleSettings = () => {
    sendRoomSettings();
    renderRoyaleLobbyBar();
  };
  document.querySelectorAll('#royale-team-seg button').forEach((b) => {
    b.onclick = () => {
      if (!isHost) return;
      roomSettings.royaleTeam = b.dataset.team;
      sendRoyaleSettings();
    };
  });
  document.querySelectorAll('#royale-ranked-seg button').forEach((b) => {
    b.onclick = () => {
      if (!isHost) return;
      roomSettings.royaleRanked = b.dataset.ranked === '1';
      sendRoyaleSettings();
    };
  });
  if ($('royale-players-select')) {
    $('royale-players-select').onchange = (e) => {
      if (!isHost) return;
      roomSettings.royalePlayers = Math.max(8, Math.min(100, parseInt(e.target.value, 10) || 50));
      sendRoyaleSettings();
    };
  }
  if ($('royale-diff-select')) {
    $('royale-diff-select').onchange = (e) => {
      if (!isHost) return;
      roomSettings.royaleDifficulty = e.target.value || 'normal';
      sendRoyaleSettings();
    };
  }
  if ($('royale-locker-btn')) $('royale-locker-btn').onclick = () => openPickaxeLocker();
  if ($('race-track-select')) {
    $('race-track-select').onchange = (e) => {
      if (!isHost) return;
      roomSettings.raceTrack = e.target.value || 'calvanico_school';
      sendRoomSettings();
    };
  }
  if ($('race-laps-select')) {
    $('race-laps-select').onchange = (e) => {
      if (!isHost) return;
      roomSettings.raceLaps = Math.max(1, Math.min(5, parseInt(e.target.value, 10) || 3));
      sendRoomSettings();
    };
  }
  if ($('race-diff-select')) {
    $('race-diff-select').onchange = (e) => {
      if (!isHost) return;
      roomSettings.raceDifficulty = e.target.value || 'normal';
      sendRoomSettings();
    };
  }
  if ($('race-ff-chk')) {
    $('race-ff-chk').onchange = (e) => {
      if (!isHost) return;
      roomSettings.friendlyFire = !!e.target.checked;
      sendRoomSettings();
      renderLobbyState();
    };
  }
  if ($('race-bots-all-on')) {
    $('race-bots-all-on').onclick = () => {
      if (!isHost) return;
      roomSettings.raceActiveEntities = [...ENTITY_ORDER];
      sendRoomSettings();
      renderLobbyState();
      showToast('🤖 Tutti i 5 Animatronic GP attivati!', '#4ade80');
    };
  }
  if ($('race-bots-all-off')) {
    $('race-bots-all-off').onclick = () => {
      if (!isHost) return;
      roomSettings.raceActiveEntities = [];
      sendRoomSettings();
      renderLobbyState();
      showToast('🏎️ Tutti i Bot spenti! Gara pura solo tra giocatori.', '#38bdf8');
    };
  }

  // Verified Admin Panel controls
  if ($('open-admin-btn')) $('open-admin-btn').onclick = () => setAdminModalOpen(true);
  if ($('admin-close-btn')) $('admin-close-btn').onclick = () => setAdminModalOpen(false);
  if ($('admin-refresh-btn')) {
    $('admin-refresh-btn').onclick = () => refreshAdminAccountsList(true);
  }
  if ($('admin-panel-modal')) {
    $('admin-panel-modal').onclick = (e) => {
      if (e.target === $('admin-panel-modal')) setAdminModalOpen(false);
    };
  }
  if ($('admin-search-input')) {
    $('admin-search-input').oninput = () => renderAdminAccountsList();
  }
  const sendAdminBroadcastNow = () => {
    const inp = $('admin-broadcast-input');
    const txt = String(inp?.value || '').trim();
    if (!txt) {
      showToast('Scrivi prima il testo dell\'annuncio!', '#f59e0b');
      return;
    }
    net?.send({ type: 'ADMIN_BROADCAST', text: txt });
    if (inp) inp.value = '';
  };
  if ($('admin-broadcast-send-btn')) $('admin-broadcast-send-btn').onclick = sendAdminBroadcastNow;
  if ($('admin-broadcast-input')) {
    $('admin-broadcast-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') sendAdminBroadcastNow();
    });
  }
  if ($('admin-edit-cancel-btn')) {
    $('admin-edit-cancel-btn').onclick = () => {
      adminEditingCode = '';
      if ($('admin-edit-box')) $('admin-edit-box').style.display = 'none';
    };
  }
  if ($('admin-edit-save-btn')) {
    $('admin-edit-save-btn').onclick = async () => {
      if (!adminEditingCode) return;
      const clearedNights = [];
      document.querySelectorAll('.admin-night-chk:checked').forEach((chk) => {
        const n = parseInt(chk.value, 10);
        if (n >= 1 && n <= 6) clearedNights.push(n);
      });
      const existingAcc = adminAccountsCache.find((a) => a.code === adminEditingCode);
      const nextCar = { ...(existingAcc?.carConfig || DEFAULT_CAR_CONFIG), paint: $('admin-edit-paint')?.value || 'crimson' };
      const nextName = $('admin-edit-name')?.value?.trim() || undefined;
      const nextSkin = $('admin-edit-skin')?.value || undefined;
      net?.send({
        type: 'ADMIN_UPDATE_ACCOUNT',
        targetCode: adminEditingCode,
        name: nextName,
        skin: nextSkin,
        clearedNights,
        carConfig: nextCar,
      });
      if (existingAcc && (existingAcc.source === 'firestore' || existingAcc.uid)) {
        const res = await adminUpdateCloudUser(existingAcc.uid || existingAcc.code, {
          displayName: nextName,
          skin: nextSkin,
          clearedNights,
        });
        if (res.ok) {
          showToast('✅ Profilo aggiornato su Cloud!', '#4ade80');
          if ($('admin-edit-box')) $('admin-edit-box').style.display = 'none';
          adminEditingCode = '';
          refreshAdminAccountsList();
        }
      }
    };
  }

  // Racing HUD & Podium controls
  if ($('race-cam-btn')) $('race-cam-btn').onclick = () => racingMode?.toggleCamera();
  if ($('race-reset-btn')) $('race-reset-btn').onclick = () => racingMode?.resetLocalToTrack();
  if ($('race-spec-prev')) $('race-spec-prev').onclick = () => racingMode?.cycleSpectator(-1);
  if ($('race-spec-next')) $('race-spec-next').onclick = () => racingMode?.cycleSpectator(1);
  if ($('race-skip-bots-btn')) $('race-skip-bots-btn').onclick = () => racingMode?.forceFinishWait();
  if ($('race-menu-btn')) {
    $('race-menu-btn').onclick = () => {
      setOptionDrawerOpen(!optionDrawerOpen, 'menu');
    };
  }
  if ($('race-exit-btn')) {
    $('race-exit-btn').onclick = () => {
      net?.send({ type: isHost ? 'RETURN_LOBBY' : 'LEAVE_MATCH_TO_LOBBY' });
      returnToLobbyUI();
    };
  }
  if ($('race-rematch-btn')) {
    $('race-rematch-btn').onclick = () => {
      if (isHost) beginHostDraft();
    };
  }
  if ($('race-replay-btn')) {
    $('race-replay-btn').onclick = () => {
      if (isHost) beginHostDraft();
    };
  }
  if ($('race-garage-btn')) {
    $('race-garage-btn').onclick = () => {
      net?.send({ type: isHost ? 'RETURN_LOBBY' : 'LEAVE_MATCH_TO_LOBBY' });
      returnToLobbyUI();
      setLobbyNavTab('garage');
    };
  }
  if ($('race-lobby-btn')) {
    $('race-lobby-btn').onclick = () => {
      net?.send({ type: isHost ? 'RETURN_LOBBY' : 'LEAVE_MATCH_TO_LOBBY' });
      returnToLobbyUI();
    };
  }
  if ($('race-back-lobby-btn')) {
    $('race-back-lobby-btn').onclick = () => {
      net?.send({ type: isHost ? 'RETURN_LOBBY' : 'LEAVE_MATCH_TO_LOBBY' });
      returnToLobbyUI();
    };
  }

  // 3D Locker Panel ("Armadietto")
  if ($('open-locker-btn')) $('open-locker-btn').onclick = () => setLobbyNavTab(lockerOpen ? 'lobby' : 'locker');
  if ($('close-locker-btn')) $('close-locker-btn').onclick = () => setLobbyNavTab('lobby');
  const doneLocker = $('locker-done-btn');
  if (doneLocker) {
    doneLocker.onclick = () => {
      setLobbyNavTab('lobby');
      showToast('🎨 Skin e accessori salvati!', '#4ade80');
    };
  }
  if ($('locker-rot-slider')) {
    $('locker-rot-slider').oninput = (e) => {
      lockerAngle = (parseFloat(e.target.value) || 0) / 100;
      if (engine) engine.setLobbyViewMode('locker', lockerAngle);
    };
  }

  // Arsenal 3-Preset Editor ("Arsenale")
  if ($('arsenal-preset-name')) {
    $('arsenal-preset-name').addEventListener('input', (e) => {
      const p = getActivePreset();
      p.name = String(e.target.value || '').slice(0, 16) || `Preset ${profile.activePresetIdx + 1}`;
      saveProfile();
      // Update active preset tab label live without losing input focus
      const tabs = $('arsenal-preset-tabs')?.querySelectorAll('.preset-slot-btn');
      if (tabs && tabs[profile.activePresetIdx]) {
        tabs[profile.activePresetIdx].textContent = `${profile.activePresetIdx + 1}. ${p.name}`;
      }
    });
  }
  if ($('close-arsenal-btn')) {
    $('close-arsenal-btn').onclick = () => {
      saveProfile();
      setLobbyNavTab('lobby');
      showToast(`⚔️ Preset "${getActivePreset().name}" salvato e pronto per la partita!`, '#4ade80');
    };
  }

  // Weapon Liveries 3D Studio ("Livree")
  if ($('close-liveries-btn')) $('close-liveries-btn').onclick = () => setLobbyNavTab('lobby');
  if ($('liveries-done-btn')) {
    $('liveries-done-btn').onclick = () => {
      saveProfile();
      setLobbyNavTab('lobby');
      showToast('✨ Livree salvate e applicate al tuo Arsenale!', '#4ade80');
    };
  }
  if ($('livery-apply-all-btn')) {
    $('livery-apply-all-btn').onclick = () => {
      const chosen = profile.liveries[activeLiverySlot] || 'default';
      profile.liveries = { weapon1: chosen, weapon2: chosen, utility: chosen, item: chosen };
      saveProfile();
      playTone(760, 0.08, 'triangle', 0.12);
      refreshLiveriesUI();
      refreshLobbyPresetSummary();
      const spec = WEAPON_LIVERIES.find((l) => l.id === chosen);
      showToast(`✨ Livrea "${spec ? spec.name : chosen}" applicata a tutti e 4 gli slot!`, '#f5c518');
    };
  }

  // Fortnite-Style Radial Emote Wheel ([E] in Lobby!)
  buildEmoteWheel();
  if ($('emote-wheel-hint')) {
    $('emote-wheel-hint').onclick = () => setEmoteWheelOpen(!emoteWheelOpen);
  }
  if ($('ew-close-btn')) {
    $('ew-close-btn').onclick = () => setEmoteWheelOpen(false);
  }
  if ($('emote-wheel-overlay')) {
    $('emote-wheel-overlay').onclick = (e) => {
      if (e.target === $('emote-wheel-overlay')) setEmoteWheelOpen(false);
    };
  }

  // Unified Fortnite-Style Option Drawer ([P] in BOTH Lobby & In-Game!)
  if ($('open-option-drawer-btn')) {
    $('open-option-drawer-btn').onclick = () => setOptionDrawerOpen(!optionDrawerOpen);
  }
  if ($('close-option-drawer-btn')) {
    $('close-option-drawer-btn').onclick = () => setOptionDrawerOpen(false);
  }
  if ($('option-drawer-backdrop')) {
    $('option-drawer-backdrop').onclick = () => {
      if (performance.now() - drawerOpenedAt > 400) setOptionDrawerOpen(false);
    };
  }
  if ($('open-ui-studio-btn')) {
    $('open-ui-studio-btn').onclick = () => {
      uiCustomizer?.setActiveStudioSubtab('layout');
      setOptionDrawerOpen(true, 'customize');
    };
  }
  if ($('drawer-tab-social')) {
    $('drawer-tab-social').onclick = () => setOptionDrawerMode('social');
  }
  if ($('drawer-tab-customize')) {
    $('drawer-tab-customize').onclick = () => setOptionDrawerMode('customize');
  }
  if ($('drawer-tab-radio')) {
    $('drawer-tab-radio').onclick = () => setOptionDrawerMode('radio');
  }
  if ($('drawer-tab-menu')) {
    $('drawer-tab-menu').onclick = () => setOptionDrawerMode('menu');
  }
  // In-Game Radio & Spotify Quick Controls inside Option Drawer
  if ($('radio-survival-toggle')) {
    $('radio-survival-toggle').onchange = (e) => {
      recordWall?.setRadioPrefs({ enabledSurvival: !!e.target.checked });
      syncRadioDrawerUI();
    };
  }
  if ($('radio-racing-toggle')) {
    $('radio-racing-toggle').onchange = (e) => {
      recordWall?.setRadioPrefs({ enabledRacing: !!e.target.checked });
      syncRadioDrawerUI();
    };
  }
  if ($('radio-source-select')) {
    $('radio-source-select').onchange = (e) => {
      recordWall?.setRadioPrefs({ source: e.target.value === 'spotify' ? 'spotify' : 'discs' });
      syncRadioDrawerUI();
    };
  }
  if ($('radio-vol-slider')) {
    $('radio-vol-slider').oninput = (e) => {
      const vol = Math.max(0.08, Math.min(1, Number(e.target.value) / 100));
      if ($('radio-vol-val')) $('radio-vol-val').textContent = `${Math.round(vol * 100)}%`;
      recordWall?.setRadioPrefs({ volume: vol });
    };
  }
  if ($('radio-shuffle-toggle')) {
    $('radio-shuffle-toggle').onchange = (e) => {
      recordWall?.setRadioPrefs({ shuffle: !!e.target.checked });
      syncRadioDrawerUI();
    };
  }
  if ($('radio-prev-btn')) {
    $('radio-prev-btn').onclick = () => {
      recordWall?.radioNextTrack(-1);
      setTimeout(syncRadioDrawerUI, 80);
    };
  }
  if ($('radio-pp-btn')) {
    $('radio-pp-btn').onclick = () => {
      recordWall?.radioTogglePlay();
      setTimeout(syncRadioDrawerUI, 80);
    };
  }
  if ($('radio-next-btn')) {
    $('radio-next-btn').onclick = () => {
      recordWall?.radioNextTrack(1);
      setTimeout(syncRadioDrawerUI, 80);
    };
  }
  if ($('radio-spotify-form')) {
    $('radio-spotify-form').onsubmit = (e) => {
      e.preventDefault();
      const v = $('radio-spotify-link').value.trim();
      recordWall?.toggleRadioSpotifyEmbed(recordWall.radioEmbedOn ? '' : v);
    };
  }
  if ($('radio-open-spotify-wall-btn')) {
    $('radio-open-spotify-wall-btn').onclick = () => {
      setOptionDrawerOpen(false);
      recordWall?.openSpotifyAlbum();
    };
  }
  if ($('drawer-leave-squad-btn')) {
    $('drawer-leave-squad-btn').onclick = () => {
      setOptionDrawerOpen(false);
      let simSnapshot = null;
      if (screen === 'game') {
        if (isSimHost && hostState) simSnapshot = buildSimSnapshotFromHostState();
        stopHostSimulationLoops();
        isSimHost = false;
        hostState = null;
        returnToLobbyUI();
      } else if (screen === 'race') {
        racingMode?.stopRace();
        returnToLobbyUI();
      } else if (screen === 'royale') {
        returnToLobbyUI();
      }
      net?.send({ type: 'LEAVE_ROOM', simSnapshot });
    };
  }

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
      if (authSession.firebaseUser?.uid) refreshCloudSocial({ fresh: true });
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
    if (nick.toLowerCase() === String(profile.name || '').toLowerCase()) {
      showToast('Non puoi mandare la richiesta di amicizia a te stesso!', '#ef4444');
      return;
    }
    sendFriendRequestAction(nick);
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
      acceptFriendRequestAction(pendingFriendReq.fromCode);
    }
    $('friend-req-popup').style.display = 'none';
  };
  $('decline-friend-btn').onclick = () => {
    if (pendingFriendReq) {
      declineFriendRequestAction(pendingFriendReq.fromCode);
    }
    $('friend-req-popup').style.display = 'none';
  };
  $('accept-invite-btn').onclick = () => {
    if (pendingInvite) {
      cloudPendingInvites = cloudPendingInvites.filter((x) => x.roomId !== pendingInvite.roomId);
      net?.send({ type: 'JOIN_ROOM', roomId: pendingInvite.roomId || pendingInvite.hostCode });
      pendingInvite = null;
      applyMergedSocialState();
    }
    $('invite-popup').style.display = 'none';
  };
  $('decline-invite-btn').onclick = () => {
    if (pendingInvite) {
      cloudPendingInvites = cloudPendingInvites.filter((x) => x.roomId !== pendingInvite.roomId);
      net?.send({ type: 'INVITE_DECLINED', roomId: pendingInvite.roomId, toCode: pendingInvite.fromCode });
      pendingInvite = null;
      applyMergedSocialState();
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

  // Fortnite-Style In-Game Option Drawer & CCTV HUD buttons
  const openIgBtn = $('open-ingame-menu-btn');
  if (openIgBtn) openIgBtn.onclick = () => setOptionDrawerOpen(!optionDrawerOpen);
  const openCctvHudBtn = $('open-cctv-hud-btn');
  if (openCctvHudBtn) {
    openCctvHudBtn.onclick = () => {
      if (screen !== 'game' || !localPlayer.alive || localPlayer.downed || inLocker) return;
      setTabletOpen(!tabletOpen);
    };
  }
  const igResumeBtn = $('ig-resume-btn');
  if (igResumeBtn) igResumeBtn.onclick = () => setOptionDrawerOpen(false);
  const igLeaveBtn = $('ig-leave-lobby-btn');
  if (igLeaveBtn) {
    igLeaveBtn.onclick = () => {
      if (screen === 'royale') {
        setOptionDrawerOpen(false);
        exitRoyaleToLobby();
        return;
      }
      leaveMatchIndividually();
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
    sendRoomSettings();
    renderLobbyState();
  };
  $('difficulty-select').onchange = (e) => {
    if (!isHost) return;
    roomSettings.difficulty = e.target.value;
    sendRoomSettings();
  };
  $('ff-chk').onchange = (e) => {
    if (!isHost) return;
    roomSettings.friendlyFire = !!e.target.checked;
    sendRoomSettings();
  };
  if ($('endless-chk')) {
    $('endless-chk').onchange = (e) => {
      if (!isHost) return;
      roomSettings.endless = !!e.target.checked;
      sendRoomSettings();
      if (roomSettings.endless) {
        const rec = loadEndlessRecords()[`${roomSettings.night}_${roomSettings.difficulty}`];
        showToast(
          rec
            ? `♾️ Notte Infinita attiva · Record: ${formatClock(rec.sec)} (Ondata ${rec.wave})`
            : '♾️ Notte Infinita attiva: nessuna uscita, sopravvivi alle ondate!',
          '#a78bfa'
        );
      }
    };
  }
  $('public-room-chk').onchange = (e) => {
    if (!isHost) return;
    roomSettings.publicRoom = !!e.target.checked;
    sendRoomSettings();
  };
  buildLookSettings();
  // the slots are redrawn all the time: listen on the bar, not on the single slot
  $('weapon-hotbar')?.addEventListener('pointerdown', (e) => {
    const cube = e.target.closest('.hotbar-cube');
    const idx = cube ? [...cube.parentElement.children].indexOf(cube) : -1;
    if (idx < 0 || idx >= activeLoadout.length) return;
    e.preventDefault();
    e.stopPropagation();
    activeSlot = idx;
    meleeChargeStart = 0;
    refreshHotbar(performance.now());
  });
  $('quality-select').value = qualityAuto ? 'auto' : profile.quality;
  $('quality-select').onchange = (e) => {
    if (e.target.value === 'auto') {
      setQualityAuto(true);
      applyAutoQuality(pickInitialAutoQuality(), false);
      return;
    }
    setQualityAuto(false);
    profile.quality = e.target.value;
    saveProfile();
    engine?.setQuality(profile.quality);
  };
  if ($('device-mode-select')) {
    $('device-mode-select').onchange = (e) => {
      const val = e.target.value;
      hudEditor?.setMobileDevicePreference(val, true);
      uiCustomizer?.renderCustomizerPane();
      const label = val === 'mobile' ? '📱 Telefono (Touch)' : val === 'desktop' ? '🖥 PC (Mouse/Tastiera)' : '⚙️ Automatico';
      showToast(`Controlli dispositivo: ${label}`, '#38bdf8');
    };
  }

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

  // CCTV Controls (Lure + Manual Pan)
  $('tablet-close-btn').onclick = () => {
    setTabletOpen(false);
  };
  $('cctv-lure-btn').onclick = () => triggerCCTVLure();
  if ($('cctv-pan-left')) {
    $('cctv-pan-left').onclick = () => {
      cctv?.panBy(0.24);
      playTone(440, 0.03, 'sine', 0.06);
    };
  }
  if ($('cctv-pan-center')) {
    $('cctv-pan-center').onclick = () => {
      cctv?.resetPan();
      playTone(580, 0.04, 'sine', 0.07);
    };
  }
  if ($('cctv-pan-right')) {
    $('cctv-pan-right').onclick = () => {
      cctv?.panBy(-0.24);
      playTone(440, 0.03, 'sine', 0.06);
    };
  }

  // Spectator Switch
  $('spectator-next-btn').onclick = () => cycleSpectatorTarget();

  // Pointer Lock & Mouse Look + Touch/Mouse 3D Drag-to-Rotate (Liveries & Locker!)
  let previewDragActive = null; // 'liveries' | 'locker' | null
  let previewDragPointerId = null;
  let previewDragLastX = 0;

  document.addEventListener('pointerlockchange', () => {
    pointerLocked = document.pointerLockElement === engine?.renderer.domElement;
    const pb = $('pause-banner');
    if (pb) {
      pb.style.display =
        screen === 'game' &&
        !pointerLocked &&
        !tabletOpen &&
        !ingameMenuOpen &&
        localPlayer.alive &&
        !mobileControls?.isMobileActive()
          ? 'block'
          : 'none';
    }
  });

  window.addEventListener('pointerdown', (e) => {
    if (screen !== 'lobby' || optionDrawerOpen || hudEditor?.isOpen || recordWall?.isOpen) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (
      lobbyNavTab === 'liveries' &&
      !e.target.closest('#liveries-panel') &&
      !e.target.closest('#lobby-top-nav') &&
      !e.target.closest('#option-drawer')
    ) {
      previewDragActive = 'liveries';
      previewDragPointerId = e.pointerId;
      previewDragLastX = e.clientX;
      if (engine) engine.liveryUserDragging = true;
    } else if (
      lockerOpen &&
      !e.target.closest('#locker-panel') &&
      !e.target.closest('#lobby-top-nav') &&
      !e.target.closest('#option-drawer')
    ) {
      previewDragActive = 'locker';
      previewDragPointerId = e.pointerId;
      previewDragLastX = e.clientX;
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (!previewDragActive || e.pointerId !== previewDragPointerId) return;
    const dx = e.clientX - previewDragLastX;
    previewDragLastX = e.clientX;
    if (previewDragActive === 'liveries' && screen === 'lobby' && lobbyNavTab === 'liveries') {
      engine?.rotateLiveryPreview(dx * 0.012);
    } else if (previewDragActive === 'locker' && screen === 'lobby' && lockerOpen) {
      lockerAngle += dx * 0.012;
      if (engine) engine.setLobbyViewMode('locker', lockerAngle);
      const sl = $('locker-rot-slider');
      if (sl) sl.value = String(Math.round(((lockerAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) * 100 - 314));
    }
  });

  const endPreviewDrag = (e) => {
    if (!previewDragActive || (e.pointerId !== undefined && e.pointerId !== previewDragPointerId)) return;
    if (previewDragActive === 'liveries' && engine) engine.liveryUserDragging = false;
    previewDragActive = null;
    previewDragPointerId = null;
  };
  window.addEventListener('pointerup', endPreviewDrag);
  window.addEventListener('pointercancel', endPreviewDrag);

  window.addEventListener('mousemove', (e) => {
    if (screen === 'royale') {
      if (!pointerLocked || optionDrawerOpen) return;
      const rx = e.movementX || 0;
      const ry = e.movementY || 0;
      if (Math.abs(rx) > 220 || Math.abs(ry) > 220) return;
      royaleMode?.onMouseMove(Math.max(-150, Math.min(150, rx)), Math.max(-150, Math.min(150, ry)));
      return;
    }
    if (screen === 'race' && e.buttons && !optionDrawerOpen && !mobileControls?.isMobileActive() && !e.target.closest?.('button, aside')) {
      racingMode?.onLook(e.movementX || 0, e.movementY || 0);
      return;
    }
    if (screen !== 'game' || !pointerLocked || tabletOpen || ingameMenuOpen || !localPlayer.alive) return;
    // Filter out Chrome/OS PointerLock single-frame delta spikes that cause sudden random camera snaps
    const rawMx = e.movementX || 0;
    const rawMy = e.movementY || 0;
    if (Math.abs(rawMx) > 220 || Math.abs(rawMy) > 220) return;
    const kM = getLookSens('survival', false);
    const mx = Math.max(-150, Math.min(150, rawMx)) * kM;
    const my = Math.max(-150, Math.min(150, rawMy)) * kM * (lookSettings().invert ? -1 : 1);
    if (inLocker && lockerRef) {
      const centerYaw = lockerRef.ry + Math.PI;
      const nextYaw = localPlayer.yaw - mx;
      localPlayer.yaw = Math.max(centerYaw - 0.55, Math.min(centerYaw + 0.55, nextYaw));
      localPlayer.pitch = Math.max(-0.45, Math.min(0.45, localPlayer.pitch - my));
      return;
    }
    localPlayer.yaw -= mx;
    localPlayer.pitch = Math.max(-1.15, Math.min(1.15, localPlayer.pitch - my));
  });

  window.addEventListener('mousedown', (e) => {
    if (mobileControls?.isMobileActive()) return;
    if (screen === 'royale') {
      if (optionDrawerOpen || e.target.closest('button') || e.target.closest('#option-drawer') || e.target.closest('.ry-hotbar') || e.target.closest('#ry-map')) return;
      if (!pointerLocked) {
        safeRequestPointerLock();
        return;
      }
      ensureAudio();
      royaleMode?.onMouseDown(e.button);
      return;
    }
    if (screen === 'race' && e.button === 0 && !optionDrawerOpen) {
      if (!e.target.closest('button') && !e.target.closest('#option-drawer') && !e.target.closest('#race-podium-screen')) {
        racingMode?.triggerUseItem();
      }
      return;
    }
    if (screen !== 'game' || tabletOpen || ingameMenuOpen) return;
    if (
      e.target.closest('button') ||
      e.target.closest('.hotbar-cube') ||
      e.target.closest('#open-ingame-menu-btn') ||
      e.target.closest('#open-cctv-hud-btn') ||
      e.target.closest('#option-drawer')
    )
      return;
    if (!pointerLocked) {
      safeRequestPointerLock();
      return;
    }
    if (e.button === 0) {
      mouseDown = true;
      const curDef = WEAPONS[activeLoadout[activeSlot]];
      if (curDef && curDef.chargeable && !localPlayer.heldPropId && (weaponCooldowns[curDef.id] || 0) <= performance.now()) {
        meleeChargeStart = performance.now();
        playTone(160, 0.1, 'sine', 0.06);
      } else {
        fireCurrentWeaponOrThrow();
      }
    }
  });

  window.addEventListener('mouseup', (e) => {
    if (mobileControls?.isMobileActive()) return;
    if (screen === 'royale') {
      royaleMode?.onMouseUp(e.button);
      return;
    }
    if (e.button === 0) {
      mouseDown = false;
      if (meleeChargeStart > 0) {
        const def = WEAPONS[activeLoadout[activeSlot]];
        const heldSec = (performance.now() - meleeChargeStart) / 1000;
        meleeChargeStart = 0;
        if (def && def.chargeable) {
          fireCurrentWeaponOrThrow(Math.min(1, heldSec / (def.chargeTime || 1.0)));
        }
      }
    }
  });

  window.addEventListener('wheel', (e) => {
    if (screen === 'royale') {
      if (pointerLocked && !optionDrawerOpen) royaleMode?.onWheel(e.deltaY > 0 ? 1 : -1);
      return;
    }
    if (screen !== 'game' || !pointerLocked || tabletOpen || ingameMenuOpen) return;
    activeSlot = (activeSlot + (e.deltaY > 0 ? 1 : -1) + activeLoadout.length) % activeLoadout.length;
    meleeChargeStart = 0;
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

    // [P] opens / closes unified Fortnite-style Option Drawer in Lobby, Survival AND Racing GP!
    if (e.code === 'Escape' && hudEditor?.handleEscape()) {
      e.preventDefault();
      return;
    }
    if (e.code === 'KeyP' && (screen === 'lobby' || screen === 'game' || screen === 'race' || screen === 'royale')) {
      e.preventDefault();
      if (emoteWheelOpen) setEmoteWheelOpen(false);
      setOptionDrawerOpen(!optionDrawerOpen, screen === 'race' || screen === 'royale' ? 'menu' : null);
      return;
    }

    // Calvanico Royale: WASD, SPAZIO salto/paracadute, E raccogli, R ricarica, 1-5 slot, F piccone, M mappa
    if (screen === 'royale') {
      if (e.code === 'Escape') {
        if (royaleMode?.mapOpen) {
          royaleMode.mapOpen = false;
          e.preventDefault();
          return;
        }
        if (optionDrawerOpen) {
          e.preventDefault();
          setOptionDrawerOpen(false);
        }
        return;
      }
      if (optionDrawerOpen) return;
      ensureAudio();
      if (royaleMode?.onKey(e.code, true)) e.preventDefault();
      return;
    }

    // Calvanico GP Racing hotkeys: [SHIFT] Drift, [F/Q] Nitro, [SPAZIO/E/Click] Usa Oggetto
    if (screen === 'race') {
      if (e.code === 'Escape' && optionDrawerOpen) {
        e.preventDefault();
        setOptionDrawerOpen(false);
        return;
      }
      if (optionDrawerOpen) return;
      if (e.code === 'Space' || e.code === 'KeyE') {
        e.preventDefault();
        racingMode?.triggerUseItem();
      } else if (e.code === 'ArrowLeft') {
        if (racingMode?._getLocalRacer?.()?.finished) {
          e.preventDefault();
          racingMode.cycleSpectator(-1);
        }
      } else if (e.code === 'ArrowRight') {
        if (racingMode?._getLocalRacer?.()?.finished) {
          e.preventDefault();
          racingMode.cycleSpectator(1);
        }
      } else if (e.code === 'KeyF' || e.code === 'KeyQ') {
        e.preventDefault();
        racingMode?.triggerNitro();
      } else if (e.code === 'KeyC') {
        racingMode?.toggleCamera();
      } else if (e.code === 'KeyR') {
        racingMode?.resetLocalToTrack();
      }
      return;
    }

    // Lobby Fortnite-Style Radial Emote Wheel ([E] to open/close, [1-9 / 0] quick select)
    if (screen === 'lobby') {
      if (e.code === 'Escape') {
        if (recordWall?.handleEscape()) {
          e.preventDefault();
          return;
        }
        if (adminModalOpen) {
          setAdminModalOpen(false);
          return;
        }
        if (emoteWheelOpen) {
          setEmoteWheelOpen(false);
          return;
        }
        if (optionDrawerOpen) {
          setOptionDrawerOpen(false);
          return;
        }
      }
      const modalOpen = ($('nick-modal') && $('nick-modal').style.display === 'flex') || adminModalOpen || !!recordWall?.isOpen || !!hudEditor?.isOpen;
      if (e.code === 'KeyE' && lobbyNavTab === 'lobby' && !optionDrawerOpen && !modalOpen) {
        e.preventDefault();
        setEmoteWheelOpen(!emoteWheelOpen);
        return;
      }
      if (emoteWheelOpen && /^Digit[0-9]$/.test(e.code)) {
        const d = parseInt(e.code.slice(-1), 10);
        const idx = d === 0 ? 9 : d - 1;
        if (LOBBY_EMOTES[idx]) {
          e.preventDefault();
          triggerLobbyEmoteChoice(LOBBY_EMOTES[idx].id);
        }
        return;
      }
      return;
    }

    if (screen !== 'game') return;
    if (ingameMenuOpen) return;

    if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3' || e.code === 'Digit4') {
      const idx = parseInt(e.code.slice(-1), 10) - 1;
      if (idx < activeLoadout.length) {
        activeSlot = idx;
        meleeChargeStart = 0;
        refreshHotbar(performance.now());
      }
    } else if (e.code === 'KeyI') {
      if (localPlayer.alive && !localPlayer.downed && !inLocker && !tabletOpen) {
        engine?.triggerWeaponInspect();
        playTone(690, 0.05, 'triangle', 0.07);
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
      else if (localPlayer.alive && !localPlayer.downed && !inLocker) triggerReload(activeLoadout[activeSlot]);
    } else if (e.code === 'Tab' || e.code === 'KeyM') {
      e.preventDefault();
      if (!localPlayer.alive || localPlayer.downed || inLocker) return;
      setTabletOpen(!tabletOpen);
    } else if (tabletOpen && (e.code === 'KeyA' || e.code === 'ArrowLeft')) {
      cctv?.panBy(0.2);
    } else if (tabletOpen && (e.code === 'KeyD' || e.code === 'ArrowRight')) {
      cctv?.panBy(-0.2);
    } else if (tabletOpen && (e.code === 'KeyW' || e.code === 'Space')) {
      e.preventDefault();
      cctv?.resetPan();
    } else if (e.code === 'KeyV') {
      triggerPing();
    } else if (e.code === 'Space' && !localPlayer.alive) {
      cycleSpectatorTarget();
    }
  });

  window.addEventListener('keyup', (e) => {
    keysPressed[e.code] = false;
    if (screen === 'royale') royaleMode?.onKey(e.code, false);
    if (e.code === 'KeyE') isHoldingE = false;
  });
}

function triggerCCTVLure() {
  const cam = cctv?.getActiveCamera();
  if (!cam) return;
  const camIdx = cctv.activeCamIndex;
  const camState = gameCctv[camIdx];
  if (camState && camState.broken) {
    playTone(130, 0.14, 'sawtooth', 0.14);
    showToast('💥 Questa telecamera è DISTRUTTA! Impossibile emettere suoni.', '#ef4444');
    return;
  }
  if (localPlayer.battery <= 0) {
    playTone(160, 0.12, 'square', 0.12);
    showToast('🔋 Batteria scarica! Ricarica la batteria per usare la sirena CCTV.', '#ef4444');
    return;
  }

  // Drain 100% of remaining battery!
  localPlayer.battery = 0;
  localPlayer.flashOn = false;
  showToast('🔋 Sirena CCTV attivata — tutta la batteria è stata consumata (0%)!', '#f59e0b');

  if (isSimHost && hostState) {
    hostHandleCctvLure(profile.code, camIdx);
  } else {
    net.send({ type: 'CCTV_LURE', camIdx, x: cam.x, z: cam.z });
  }
  playDecoyAlarm();
}

function triggerPing() {
  const now = performance.now();
  if (now < pingCooldownUntil || !localPlayer.alive) return;
  pingCooldownUntil = now + 4000;
  playTone(980, 0.08, 'sine', 0.14);
  const meRec = clientPlayers[profile.code] || lobbyMembers.find((m) => m.code === profile.code);
  const sqCol = getSquadColorHex(meRec || { code: profile.code });
  activePings.push({
    x: localPlayer.x,
    z: localPlayer.z,
    color: sqCol,
    label: profile.name,
    createdAt: now,
  });
  if (activePings.length > 12) activePings.shift();
  engine?.spawnPingBeacon(localPlayer.x, localPlayer.z, profile.name);
  if (!isSimHost) {
    net.send({ type: 'PING_MARKER', x: localPlayer.x, z: localPlayer.z });
  } else {
    net.send({
      type: 'PING_BROADCAST',
      code: profile.code,
      name: profile.name,
      x: localPlayer.x,
      z: localPlayer.z,
      color: sqCol,
    });
    hostEmitEvent(`📍 ${profile.name} ha segnalato un punto sulla minimappa!`, sqCol);
  }
}

function cycleSpectatorTarget() {
  const aliveMates = Object.values(clientPlayers).filter((p) => p.alive);
  if (aliveMates.length === 0) return;
  const idx = aliveMates.findIndex((m) => m.code === spectatorTargetCode);
  spectatorTargetCode = aliveMates[(idx + 1) % aliveMates.length].code;
}

// =========================================================
// ACCOUNT LIFECYCLE, BOOTSTRAP & NETWORK START
// =========================================================
async function applyUnifiedServerAccount(acc, sessionToken, fbUser = null, autoRestored = false) {
  if (!acc?.accountId) return;
  authSession.mode = fbUser || acc.hasGoogle ? 'google' : 'local';
  authSession.accountId = acc.accountId;
  authSession.username = acc.username || '';
  authSession.email = acc.email || fbUser?.email || '';
  authSession.hasPassword = Boolean(acc.hasPassword);
  authSession.hasGoogle = Boolean(acc.hasGoogle || fbUser);
  authSession.googleUid = acc.googleUid || fbUser?.uid || '';
  authSession.sessionToken = sessionToken || '';
  authSession.firebaseUser = fbUser || authSession.firebaseUser || null;
  authSession.pendingGoogleSetup = null;

  let cloudMerged = null;
  if (fbUser && isFirebaseReady()) {
    try {
      const fallback = loadProfile(acc.accountId);
      cloudMerged = await ensureCloudProfile(fbUser, { ...fallback, name: acc.name });
      if (cloudMerged) {
        authSession.nickSlug = cloudMerged.nickSlug || '';
        if (cloudMerged.adminAliases && typeof cloudMerged.adminAliases === 'object') {
          adminAliases = { ...loadLocalAdminAliases(), ...cloudMerged.adminAliases };
        }
      }
      seedCloudSocialFromLocalCache(fbUser.uid);
      cloudSocialState = await loadCloudSocialGraph(fbUser.uid, true);
    } catch {
      // Keep existing cloudSocialState if transient error occurs instead of wiping friends!
      if (!Array.isArray(cloudSocialState?.friends)) {
        cloudSocialState = { friends: [], incomingRequests: [], outgoingRequests: [] };
      }
    }
  }
  if (isCloudAdminEmail(authSession.email || fbUser?.email)) {
    authSession.isAdmin = true;
  }

  const serverProf = acc.profileData && typeof acc.profileData === 'object' ? acc.profileData : {};
  const mergedAccountData = {
    ...serverProf,
    ...(cloudMerged || {}),
    clearedNights: sanitizeClearedNights([...(serverProf.clearedNights || []), ...(cloudMerged?.clearedNights || [])]),
    groupCleared: {
      ...(serverProf.groupCleared && typeof serverProf.groupCleared === 'object' ? serverProf.groupCleared : {}),
      ...(cloudMerged?.groupCleared && typeof cloudMerged.groupCleared === 'object' ? cloudMerged.groupCleared : {}),
    },
    endlessRecords: {
      ...(serverProf.endlessRecords && typeof serverProf.endlessRecords === 'object' ? serverProf.endlessRecords : {}),
      ...(cloudMerged?.endlessRecords && typeof cloudMerged.endlessRecords === 'object' ? cloudMerged.endlessRecords : {}),
    },
    name: cloudMerged?.displayName || acc.name || 'Operatore',
  };
  hydrateProfileFromAccount(acc.accountId, mergedAccountData);
  updateAccountMetaUI();

  if (autoRestored && screen === 'splash') {
    return;
  }
  if ($('login-status')) $('login-status').style.display = 'none';
  if ($('login-error')) $('login-error').style.display = 'none';
  if ($('google-pass-setup-panel')) $('google-pass-setup-panel').style.display = 'none';
  if ($('auth-main-panel')) $('auth-main-panel').style.display = 'block';
  if ($('login-screen')) $('login-screen').style.display = 'none';
  enterLobby();
}

async function restorePersistentServerSession() {
  try {
    const apiRes = await fetchAuthApi('/api/auth/me', {
      method: 'GET',
      cache: 'no-store',
    });
    if (apiRes.available) {
      if (!apiRes.ok || !apiRes.data?.ok || !apiRes.data?.account?.accountId) return false;
      await applyUnifiedServerAccount(apiRes.data.account, apiRes.data.sessionToken || '', authSession.firebaseUser, true);
      return true;
    }

    // Static hosting (GitHub Pages): ONLY restore accounts backed by a real Firebase UID (never legacy local-only ACC_ ghosts!)
    const staticId = getStaticActiveAccountId();
    if (staticId) {
      const vault = readStaticVault();
      const rec = vault[staticId];
      const isLegacyLocalGhost = !rec?.googleUid || String(rec.accountId || '').startsWith('ACC_');
      if (isLegacyLocalGhost) {
        // Force legacy unregistered local account to re-register properly on Firebase!
        setStaticActiveAccountId('');
        return false;
      }
      if (rec?.accountId && authSession.firebaseUser?.uid === rec.googleUid) {
        await applyUnifiedServerAccount(
          {
            accountId: rec.googleUid,
            email: rec.email || authSession.firebaseUser?.email || '',
            username: rec.username || '',
            name: rec.name || 'Operatore',
            hasPassword: Boolean(rec.passHash),
            hasGoogle: Boolean(authSession.firebaseUser?.providerData?.some((p) => p?.providerId === 'google.com')),
            googleUid: rec.googleUid,
          },
          '',
          authSession.firebaseUser,
          true
        );
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

async function completeGoogleLogin(user, autoRestored = false, linkedStaticRec = null) {
  if (!user?.uid) return;

  // Try unified backend first so linked Email+Password accounts stay merged on auto-restore too!
  try {
    const fbToken = await user.getIdToken(false);
    if (fbToken) {
      const apiRes = await fetchAuthApi('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firebaseIdToken: fbToken,
          mode: 'login',
          displayName: user.displayName || '',
        }),
      });
      if (apiRes.available && apiRes.ok && apiRes.data?.ok) {
        if (apiRes.data.needsPasswordSetup) {
          // Mandatory Password Policy: even on auto-restore, Google account without password MUST set one first!
          authSession.pendingGoogleSetup = {
            user,
            firebaseIdToken: fbToken,
            email: apiRes.data.email || user.email || '',
            suggestedName: apiRes.data.suggestedName || user.displayName?.split(' ')[0] || '',
            isNewAccount: Boolean(apiRes.data.isNewAccount),
            staticMode: false,
          };
          if (!autoRestored || screen === 'login') {
            if ($('splash-screen')) $('splash-screen').style.display = 'none';
            if ($('login-screen')) $('login-screen').style.display = 'flex';
            screen = 'login';
            if ($('auth-main-panel')) $('auth-main-panel').style.display = 'none';
            if ($('forgot-pass-panel')) $('forgot-pass-panel').style.display = 'none';
            if ($('google-pass-setup-panel')) $('google-pass-setup-panel').style.display = 'flex';
            if ($('google-setup-email')) $('google-setup-email').textContent = authSession.pendingGoogleSetup.email;
            if ($('google-setup-nick')) $('google-setup-nick').value = authSession.pendingGoogleSetup.suggestedName;
          }
          return;
        }
        if (apiRes.data?.account?.accountId) {
          await applyUnifiedServerAccount(apiRes.data.account, apiRes.data.sessionToken || '', user, autoRestored);
          if (!autoRestored) {
            showToast(`✓ Accesso Google attivo: benvenuto ${profile.name}!`, '#4ade80');
          }
          return;
        }
      }
    }
  } catch {}

  const verifiedEmail = user.emailVerified ? normEmailClient(user.email) : '';
  const staticMatch = linkedStaticRec || findStaticAccountByGoogleOrEmail(user.uid, verifiedEmail);
  const hasStaticPass = Boolean(staticMatch?.passHash || currentFirebaseUserHasPasswordProvider());
  if (!hasStaticPass) {
    authSession.pendingGoogleSetup = {
      user,
      firebaseIdToken: '',
      email: verifiedEmail || user.email || '',
      suggestedName: staticMatch?.name || user.displayName?.split(' ')[0] || (verifiedEmail ? verifiedEmail.split('@')[0] : 'Operatore'),
      isNewAccount: !staticMatch,
      staticMode: true,
      existingStaticId: staticMatch?.accountId || '',
    };
    if (!autoRestored || screen === 'login') {
      if ($('splash-screen')) $('splash-screen').style.display = 'none';
      if ($('login-screen')) $('login-screen').style.display = 'flex';
      screen = 'login';
      if ($('auth-main-panel')) $('auth-main-panel').style.display = 'none';
      if ($('forgot-pass-panel')) $('forgot-pass-panel').style.display = 'none';
      if ($('google-pass-setup-panel')) $('google-pass-setup-panel').style.display = 'flex';
      if ($('google-setup-email')) $('google-setup-email').textContent = authSession.pendingGoogleSetup.email;
      if ($('google-setup-nick')) $('google-setup-nick').value = authSession.pendingGoogleSetup.suggestedName;
    }
    return;
  }
  const effectiveAccountId = staticMatch?.accountId || user.uid;
  if (staticMatch) {
    staticMatch.googleUid = user.uid;
    if (verifiedEmail) staticMatch.email = verifiedEmail;
    upsertStaticVaultAccount(staticMatch);
    setStaticActiveAccountId(staticMatch.accountId);
  }

  authSession.mode = 'google';
  authSession.accountId = effectiveAccountId;
  authSession.username = staticMatch?.username || '';
  authSession.email = verifiedEmail || user.email || staticMatch?.email || '';
  authSession.hasGoogle = true;
  authSession.hasPassword = Boolean(staticMatch?.passHash);
  authSession.googleUid = user.uid;
  authSession.sessionToken = '';
  authSession.firebaseUser = user;

  const fallback = loadProfile(effectiveAccountId);
  let cloudProf = null;
  let cloudProblem = '';
  try {
    cloudProf = await ensureCloudProfile(user, {
      ...fallback,
      name: staticMatch?.name || fallback.name || user.displayName?.split(' ')[0],
    });
  } catch (err) {
    // The account is valid: let the player in, progress stays on this device and goes up later
    cloudProblem = err?.message || 'Il cloud non risponde.';
  }
  if (cloudProf) {
    authSession.nickSlug = cloudProf.nickSlug || '';
    hydrateProfileFromAccount(effectiveAccountId, {
      ...cloudProf,
      displayName: staticMatch?.name || cloudProf.displayName,
    });
  } else {
    hydrateProfileFromAccount(effectiveAccountId, {
      displayName: staticMatch?.name || user.displayName || 'Operatore',
    });
  }
  seedCloudSocialFromLocalCache(user.uid);
  try {
    cloudSocialState = await loadCloudSocialGraph(user.uid, true);
  } catch (err) {
    console.warn('[CloudSocial] initial load failed, keeping saved friends:', err?.message || err);
  }
  updateAccountMetaUI();

  if (autoRestored && screen === 'splash') {
    // Stay on splash until user clicks ENTRA NEL TURNO, ready to jump straight into lobby!
    return;
  }
  if ($('login-status')) $('login-status').style.display = 'none';
  if ($('login-error')) $('login-error').style.display = 'none';
  if ($('google-pass-setup-panel')) $('google-pass-setup-panel').style.display = 'none';
  if ($('auth-main-panel')) $('auth-main-panel').style.display = 'block';
  if ($('login-screen')) $('login-screen').style.display = 'none';
  enterLobby();
  showToast(
    staticMatch
      ? `✓ Account collegato a Google! Bentornato ${profile.name}!`
      : `✓ Accesso Google attivo: benvenuto ${profile.name}!`,
    '#4ade80'
  );
  if (cloudProblem) showToast(`${cloudProblem} Puoi giocare: i progressi restano su questo dispositivo e vengono caricati appena possibile.`, '#f59e0b');
}

async function logoutAccount(signOutFirebase = true) {
  clearTimeout(extrasSaveTimer);
  if (authSession.accountId) saveProfile(); // a change made a second ago is saved too
  setOptionDrawerOpen(false);
  setEmoteWheelOpen(false);
  if (carConfigurator && carConfigurator.isOpen) carConfigurator.close();
  if (racingMode && racingMode.active) racingMode.stop();
  stopRaceEngineAudio();
  if (screen === 'game') {
    stopHostSimulationLoops();
    isSimHost = false;
    hostState = null;
    document.exitPointerLock?.();
    engine?.hideFirstPersonRig();
    clearTeammateMarkers();
  }
  if (net) {
    try {
      net.disconnect();
    } catch {}
  }
  setStaticActiveAccountId('');
  // Explicitly revoke permanent server session cookie & hash on logout
  try {
    await fetchAuthApi('/api/auth/logout', {
      method: 'POST',
      headers: {
        ...(authSession.sessionToken ? { Authorization: `Bearer ${authSession.sessionToken}` } : {}),
      },
    });
  } catch {}
  if (signOutFirebase && (authSession.mode === 'google' || authSession.firebaseUser)) {
    try {
      await signOutGoogleAccount();
    } catch {}
  }
  if (localProfileSaveTimer) {
    clearTimeout(localProfileSaveTimer);
    localProfileSaveTimer = null;
  }
  if (serverProfileSaveTimer) {
    clearTimeout(serverProfileSaveTimer);
    serverProfileSaveTimer = null;
  }
  lastServerProfileFingerprint = '';
  authSession.mode = null;
  authSession.accountId = '';
  authSession.username = '';
  authSession.email = '';
  authSession.nickSlug = '';
  authSession.hasPassword = false;
  authSession.hasGoogle = false;
  authSession.googleUid = '';
  authSession.sessionToken = '';
  authSession.firebaseUser = null;
  authSession.pendingGoogleSetup = null;
  authSession.isAdmin = false;
  adminModalOpen = false;
  adminAccountsCache = [];
  if ($('open-admin-btn')) $('open-admin-btn').style.display = 'none';
  if ($('admin-panel-modal')) $('admin-panel-modal').style.display = 'none';
  if ($('password-modal')) $('password-modal').style.display = 'none';
  if ($('splash-session-badge')) $('splash-session-badge').style.display = 'none';
  cloudSocialState = { friends: [], incomingRequests: [], outgoingRequests: [] };
  cloudPendingInvites = [];
  seenCloudInviteIds.clear();
  wsSocialState = { friends: [], incomingRequests: [], outgoingRequests: [], pendingInvites: [] };
  socialState = { friends: [], incomingRequests: [], outgoingRequests: [], pendingInvites: [] };
  lobbyMembers = [];
  myRoomId = '';
  pendingInvite = null;
  pendingFriendReq = null;
  if ($('invite-popup')) $('invite-popup').style.display = 'none';
  if ($('friend-req-popup')) $('friend-req-popup').style.display = 'none';
  if ($('hud')) $('hud').style.display = 'none';
  if ($('race-hud')) $('race-hud').style.display = 'none';
  hideRacePodium();
  if ($('horror-event-banner')) $('horror-event-banner').style.display = 'none';
  if ($('tablet-overlay')) $('tablet-overlay').style.display = 'none';
  if ($('draft-screen')) $('draft-screen').style.display = 'none';
  if ($('end-screen')) $('end-screen').style.display = 'none';
  if ($('lobby-top-nav')) $('lobby-top-nav').style.display = 'none';
  if ($('lobby-ui')) $('lobby-ui').style.display = 'none';
  if ($('bottom-center-lobby')) $('bottom-center-lobby').style.display = 'none';
  if ($('locker-panel')) $('locker-panel').style.display = 'none';
  if ($('arsenal-panel')) $('arsenal-panel').style.display = 'none';
  if ($('liveries-panel')) $('liveries-panel').style.display = 'none';
  if ($('nick-modal')) $('nick-modal').style.display = 'none';
  if ($('google-pass-setup-panel')) $('google-pass-setup-panel').style.display = 'none';
  if ($('auth-main-panel')) $('auth-main-panel').style.display = 'block';
  screen = 'login';
  if ($('login-screen')) $('login-screen').style.display = 'flex';
  if ($('auth-password')) $('auth-password').value = '';
  $('auth-username')?.focus();
}

function enterLobby() {
  screen = 'lobby';
  lobbyPrefsPending = true;
  setLobbyNavTab('lobby');
  updateAccountMetaUI();
  refreshSkinAndLockerUI();
  applyMergedSocialState();

  const connectPayload = {
    code: profile.code,
    accountId: authSession.accountId || undefined,
    sessionToken: authSession.sessionToken || undefined,
    getFirebaseIdToken: authSession.firebaseUser ? getCurrentFirebaseIdToken : null,
    name: profile.name,
    token: profile.token,
    skin: profile.skin,
    custom: profile.custom,
    carConfig: sanitizeCarConfig(profile.carConfig),
    vehicleType: sanitizeVehicleType(profile.vehicleType),
    bikeConfig: sanitizeBikeConfig(profile.bikeConfig),
    clearedNights: profile.clearedNights,
    cloudFriends:
      authSession.firebaseUser
        ? (cloudSocialState.friends || []).map((f) => ({ code: f.code, name: f.name }))
        : undefined,
  };

  if (!net) {
    net = new CalvanicoNetwork({
      onMessage: handleNetworkMessage,
      onConnectionChange: (connected, rtt, label) => {
        lastMeasuredRttMs = connected && rtt != null ? Number(rtt) || 0 : 0;
        const st = $('net-status');
        const pb = $('ping-badge');
        const np = $('nav-ping-chip');
        if (st) {
          st.textContent = connected ? `● ${label || 'Online'}` : '● Riconnessione...';
          st.style.color = connected ? '#4ade80' : '#f59e0b';
        }
        const pingTxt = connected && rtt != null ? `${rtt} ms` : '-- ms';
        if (pb) pb.textContent = pingTxt;
        if (np) np.textContent = pingTxt;
      },
    });
    net.connect(connectPayload);

    // Periodic social + active directory sync via WebSocket (0 Firestore reads!)
    if (!periodicSyncInterval) {
      periodicSyncInterval = setInterval(() => {
        if ((screen === 'lobby' || optionDrawerOpen) && net && net.connected) {
          net.send({ type: 'REQUEST_SOCIAL_SYNC' });
          if (activeSocialTab === 'online') net.send({ type: 'LIST_ONLINE' });
          if (activeSocialTab === 'rooms') net.send({ type: 'LIST_ROOMS' });
        }
      }, 6500);
    }

    // Client position sender (delta-checked 20 Hz + 250ms idle heartbeat to keep bandwidth crisp)
    let lastMoveSig = '';
    let lastMoveSentAt = 0;
    clientMoveTimer = createUnthrottledTicker(() => {
      if (screen !== 'game' || isSimHost || !net) return;
      const nowMs = performance.now();
      const px = Math.round(localPlayer.x * 100) / 100;
      const pz = Math.round(localPlayer.z * 100) / 100;
      const pyaw = Math.round(localPlayer.yaw * 100) / 100;
      const ppitch = Math.round(localPlayer.pitch * 100) / 100;
      const pnoise = Math.round(localPlayer.noise);
      const pad = Math.max(0, localAmmo.adrenaline || 0);
      const sig = `${px},${pz},${pyaw},${ppitch},${localPlayer.crouching ? 1 : 0},${localPlayer.hiding ? 1 : 0},${localPlayer.flashOn ? 1 : 0},${pnoise},${pad}`;
      if (sig === lastMoveSig && nowMs - lastMoveSentAt < 250) return;
      lastMoveSig = sig;
      lastMoveSentAt = nowMs;
      net.send({
        type: 'PLAYER_MOVE',
        x: px,
        z: pz,
        yaw: pyaw,
        pitch: ppitch,
        crouching: localPlayer.crouching,
        hiding: localPlayer.hiding,
        flashOn: localPlayer.flashOn,
        noise: pnoise,
        ad: pad,
      });
    }, 50);
  } else {
    net.connect(connectPayload);
  }
  renderLobbyState();
}

// Invites that arrive before the lobby or during a match wait here and are shown back in the lobby
let waitingCloudInvites = [];
function showCloudInvites(list) {
  if (screen !== 'lobby') {
    for (const inv of list) if (!waitingCloudInvites.some((x) => x.id === inv.id)) waitingCloudInvites.push(inv);
    return;
  }
  for (const inv of list) {
    if (seenCloudInviteIds.has(inv.id)) continue;
    seenCloudInviteIds.add(inv.id);
    deleteCloudInvite(inv.id);
    const normalizedInv = {
      fromCode: inv.fromCode,
      fromName: inv.isAdminInvite ? `👑 ${inv.fromName} (Admin)` : inv.fromName,
      hostName: inv.hostName || inv.fromName || 'Host',
      roomId: inv.roomId,
      mode: inv.mode || 'survival',
      night: inv.night || 1,
      ts: inv.createdAt || Date.now(),
      isCloudInvite: true,
    };
    if (!cloudPendingInvites.some((x) => x.roomId === normalizedInv.roomId)) {
      cloudPendingInvites.push(normalizedInv);
    }
    if (screen === 'lobby' && (!pendingInvite || $('invite-popup')?.style.display !== 'flex')) {
      pendingInvite = normalizedInv;
      if ($('invite-text')) {
        $('invite-text').textContent =
          normalizedInv.mode === 'racing'
            ? `${normalizedInv.fromName} ti invita in gara (Calvanico GP)!`
            : `${normalizedInv.fromName} ti invita nella squadra (Notte ${normalizedInv.night || 1})!`;
      }
      if ($('invite-popup')) $('invite-popup').style.display = 'flex';
    }
    applyMergedSocialState();
    playFriendNotify();
    showToast(`📨 ${inv.isAdminInvite ? '👑 ADMIN ' : ''}${inv.fromName} ti ha invitato in lobby!`, '#4ade80');
  }
}
function showWaitingCloudInvites() {
  const list = waitingCloudInvites.filter((inv) => Date.now() - (inv.createdAt || 0) < 15 * 60 * 1000);
  waitingCloudInvites = [];
  if (list.length) showCloudInvites(list);
}
const cloudSocialHandlers = {
  onGraph: () => refreshCloudSocial({ forceGraph: true }),
  onInvites: showCloudInvites,
};
let slowCloudTold = false;
onSlowCloud(() => {
  if (slowCloudTold) return;
  slowCloudTold = true;
  showToast('☁️ Il cloud non risponde: i progressi restano salvati qui e partono appena torna.', '#f59e0b');
});

async function boot() {
  initInputsAndUI();

  // Flush pending Firebase profile changes immediately if user switches tab or closes page
  document.addEventListener('visibilitychange', () => {
    const uid = authSession.firebaseUser?.uid;
    if (!uid) return;
    if (document.visibilityState === 'hidden') flushCloudProfileSave(uid, profile).catch(() => {});
    else {
      updateCloudPresence(uid, true);
      if (screen === 'lobby') refreshCloudSocial({ forceGraph: true });
    }
  });

  // 1. Immediately auto-restore permanent HttpOnly cookie session (NEVER expires until Logout!)
  const serverRestoredPromise = restorePersistentServerSession();
  let resolveFirebaseHydration = null;
  const firebaseHydrationPromise = new Promise((r) => {
    resolveFirebaseHydration = r;
  });
  authBootPromise = Promise.all([
    serverRestoredPromise.catch(() => {}),
    Promise.race([
      firebaseHydrationPromise,
      waitForInitialFirebaseAuth(1600).then((u) => (!u ? null : firebaseHydrationPromise)),
    ]).catch(() => {}),
  ]);

  // 2. Initialize Firebase Cloud Auth in background (auto-restores Google/Email session & refreshes Admin token)
  initFirebaseCloud(async (fbUser) => {
    if (!fbUser) {
      resolveFirebaseHydration?.();
      return;
    }
    authSession.firebaseUser = fbUser;
    if (isCloudAdminEmail(fbUser.email)) {
      authSession.isAdmin = true;
    }
    await serverRestoredPromise;
    // Skip auto-login if user is actively in Step 2 of Google signup password setup!
    if (authSession.pendingGoogleSetup) {
      resolveFirebaseHydration?.();
      return;
    }
    if (!authSession.accountId) {
      try {
        await completeGoogleLogin(fbUser, true);
      } catch (err) {
        console.warn('[FirebaseCloud] Auto-restore failed:', err?.message || err);
      }
    } else {
      if (net && authSession.hasGoogle) {
        net.getFirebaseIdToken = getCurrentFirebaseIdToken;
      }
      // Fix reload race condition: always hydrate FULL cloud profile, admin aliases & friends once fbUser is ready!
      try {
        const cloudMerged = await ensureCloudProfile(fbUser, profile);
        if (cloudMerged) {
          authSession.nickSlug = cloudMerged.nickSlug || authSession.nickSlug || '';
          if (cloudMerged.adminAliases) {
            adminAliases = { ...loadLocalAdminAliases(), ...cloudMerged.adminAliases };
          }
          hydrateProfileFromAccount(authSession.accountId || fbUser.uid, {
            ...cloudMerged,
            name: cloudMerged.displayName || profile.name,
          });
          refreshSkinAndLockerUI();
        }
        await refreshCloudSocial({ forceGraph: true, forceProfiles: false });
      } catch {}
      updateAccountMetaUI();
    }
    resolveFirebaseHydration?.();

    // Presence: one small write every few minutes, also during a match. Friends and invites are
    // followed live, so nothing is read again while nothing changes.
    updateCloudPresence(fbUser.uid, true);
    if (!cloudPresenceInterval) {
      cloudPresenceInterval = setInterval(() => {
        const uid = authSession.firebaseUser?.uid;
        if (!uid || document.hidden) return;
        updateCloudPresence(uid, true);
        if (screen === 'lobby' || optionDrawerOpen) refreshCloudSocial({ forceGraph: true });
        watchCloudSocial(uid, cloudSocialHandlers);
      }, PRESENCE_BEAT_MS);
      window.addEventListener('pagehide', () => {
        const uid = authSession.firebaseUser?.uid;
        if (!uid) return;
        flushCloudProfileSave(uid, profile).catch(() => {});
        updateCloudPresence(uid, false);
      });
    }
    watchCloudSocial(fbUser.uid, cloudSocialHandlers);
  }).then(() => {
    // Never hide #login-google-btn so Google login is always accessible and can retry on click!
    updateAccountMetaUI();
  });

  TEX = await createAllTextures();
  engine = new CalvanicoEngine(TEX);
  if (qualityAuto) applyAutoQuality(pickInitialAutoQuality(), false);
  else engine.setQuality(profile.quality);

  // one 3D garage for the car and the bike
  const garageRoot = $('garage');
  if (garageRoot) {
    carConfigurator = new VehicleGarage(garageRoot, {
      quality: () => engine?.qualityLevel || 'high',
      initialConfig: profile.carConfig,
      initialBikeConfig: profile.bikeConfig,
      initialVehicleType: profile.vehicleType,
      onChange: (cfg, vehicleState) => {
        profile.carConfig = sanitizeCarConfig(vehicleState?.carConfig || cfg);
        profile.vehicleType = sanitizeVehicleType(vehicleState?.vehicleType || profile.vehicleType);
        profile.bikeConfig = sanitizeBikeConfig(vehicleState?.bikeConfig || profile.bikeConfig);
        saveProfile();
        renderVantaLobbySummary();
        if (engine) {
          engine.setLobbyCarShowcase(
            screen === 'lobby' && lobbyNavTab === 'lobby' && roomSettings.mode === 'racing',
            profile.carConfig,
            profile.vehicleType,
            profile.bikeConfig
          );
        }
        net?.send({
          type: 'UPDATE_CAR_CONFIG',
          carConfig: profile.carConfig,
          vehicleType: profile.vehicleType,
          bikeConfig: profile.bikeConfig,
        });
      },
      onSaveAndClose: (cfg, vehicleState) => {
        profile.carConfig = sanitizeCarConfig(vehicleState?.carConfig || cfg);
        profile.vehicleType = sanitizeVehicleType(vehicleState?.vehicleType || profile.vehicleType);
        profile.bikeConfig = sanitizeBikeConfig(vehicleState?.bikeConfig || profile.bikeConfig);
        saveProfile();
        if (authSession.firebaseUser?.uid) {
          flushCloudProfileSave(authSession.firebaseUser.uid, profile).catch(() => {});
        }
        renderVantaLobbySummary();
        net?.send({
          type: 'UPDATE_CAR_CONFIG',
          carConfig: profile.carConfig,
          vehicleType: profile.vehicleType,
          bikeConfig: profile.bikeConfig,
        });
        setLobbyNavTab('lobby');
        showToast(
          'Garage salvato',
          '#4ade80'
        );
      },
      onCancel: () => {
        setLobbyNavTab('lobby');
      },
    });
  }

  // Calvanico GP Mario Kart Racing Mode
  racingMode = new CalvanicoRacingMode({
    engine,
    TEX,
    net: {
      send: (payload) => net?.send(payload),
    },
    onFeed: (msg, color) => addRaceFeed(msg, color),
    onFinish: (standings) => showRacePodium(standings),
    isMobile: () => !!mobileControls?.isMobileActive(),
  });

  royaleMode = new CalvanicoRoyaleMode({
    engine,
    TEX,
    net: {
      send: (payload) => net?.send(payload),
    },
    onFeed: (msg) => console.log('[Royale]', msg),
    onFinish: (res) => handleRoyaleFinish(res),
    getPickaxeId: () => getRoyaleProfile().pick,
    getLivery: royaleLivery,
    isMobile: () => !!mobileControls?.isMobileActive(),
  });

  // Right-click on any 3D lobby avatar opens the friend/host context menu!
  engine.renderer.domElement.addEventListener('contextmenu', (e) => {
    if (screen !== 'lobby' || lobbyNavTab !== 'lobby') return;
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

  mobileControls = new MobileTouchController({
    onFireStart: () => {
      if (screen === 'royale') {
        if (!optionDrawerOpen) {
          ensureAudio();
          royaleMode?.touchAction('fire', true);
        }
        return;
      }
      if (screen !== 'game' || tabletOpen || ingameMenuOpen || !localPlayer.alive) return;
      ensureAudio();
      const curDef = WEAPONS[activeLoadout[activeSlot]];
      if (curDef && curDef.chargeable && !localPlayer.heldPropId && (weaponCooldowns[curDef.id] || 0) <= performance.now()) {
        meleeChargeStart = performance.now();
        playTone(160, 0.1, 'sine', 0.06);
      } else {
        fireCurrentWeaponOrThrow();
      }
    },
    onFireEnd: () => {
      if (screen === 'royale') {
        royaleMode?.touchAction('fire', false);
        return;
      }
      if (meleeChargeStart > 0) {
        const def = WEAPONS[activeLoadout[activeSlot]];
        const heldSec = (performance.now() - meleeChargeStart) / 1000;
        meleeChargeStart = 0;
        if (def && def.chargeable) {
          fireCurrentWeaponOrThrow(Math.min(1, heldSec / (def.chargeTime || 1.0)));
        }
      }
    },
    onUseStart: () => {
      if (screen === 'royale') {
        if (!optionDrawerOpen) royaleMode?.touchAction('use', true);
        return;
      }
      if (screen !== 'game' || tabletOpen || ingameMenuOpen) return;
      if (!isHoldingE) {
        isHoldingE = true;
        handleInstantInteract();
      }
    },
    onUseEnd: () => {
      if (screen === 'royale') royaleMode?.touchAction('use', false);
      isHoldingE = false;
    },
    onReload: () => {
      if (screen === 'royale') {
        if (!optionDrawerOpen) royaleMode?.touchAction('reload', true);
        return;
      }
      if (screen !== 'game' || ingameMenuOpen) return;
      if (tabletOpen) triggerCCTVLure();
      else if (localPlayer.heldPropId) triggerThrowHeldProp();
      else if (localPlayer.alive && !localPlayer.downed && !inLocker) triggerReload(activeLoadout[activeSlot]);
    },
    onCrouch: () => {
      if (screen === 'royale') {
        if (!optionDrawerOpen) royaleMode?.touchAction('crouch', true);
        return;
      }
      if (screen !== 'game' || ingameMenuOpen || inLocker || localPlayer.downed) return;
      if (localPlayer.crouching && isInsideVentBounds(localPlayer.x, localPlayer.z)) {
        showToast('Sei dentro un condotto! Esci prima di alzarti.', '#f59e0b');
      } else {
        localPlayer.crouching = !localPlayer.crouching;
      }
    },
    onFlashlight: () => {
      if (screen !== 'game' || ingameMenuOpen || inLocker) return;
      if (localPlayer.battery > 0) {
        localPlayer.flashOn = !localPlayer.flashOn;
        playTone(localPlayer.flashOn ? 620 : 320, 0.04, 'square', 0.08);
      }
    },
    onCctv: () => {
      if (screen !== 'game' || ingameMenuOpen || !localPlayer.alive || localPlayer.downed || inLocker) return;
      setTabletOpen(!tabletOpen);
    },
    onInspect: () => {
      if (screen !== 'game' || ingameMenuOpen || !localPlayer.alive || localPlayer.downed || inLocker || tabletOpen) return;
      engine?.triggerWeaponInspect();
      playTone(690, 0.05, 'triangle', 0.07);
    },
    onPing: () => {
      if (screen !== 'game' || ingameMenuOpen) return;
      triggerPing();
    },
    onMenu: () => {
      setOptionDrawerOpen(!optionDrawerOpen, screen === 'race' || screen === 'royale' ? 'menu' : null);
    },
    onRaceNitro: () => {
      if (screen === 'race' && !optionDrawerOpen) racingMode?.triggerNitro();
    },
    onRaceItem: () => {
      if (screen === 'race' && !optionDrawerOpen) racingMode?.triggerUseItem();
    },
    onRaceCam: () => {
      if (screen === 'race' && !optionDrawerOpen) racingMode?.toggleCamera();
    },
    onRaceReset: () => {
      if (screen === 'race' && !optionDrawerOpen) racingMode?.resetLocalToTrack();
    },
    onDeviceChange: (isMob) => {
      engine?.setMobileMode(isMob);
      buildLookSettings();
      hudEditor?.applyToLiveDOM();
      uiCustomizer?.renderCustomizerPane();
      const pb = $('pause-banner');
      if (pb && isMob) pb.style.display = 'none';
      if (qualityAuto && engine) {
        applyAutoQuality(pickInitialAutoQuality(), false);
      }
    },
  });

  hudEditor = new HudEditorManager({
    getIsMobileActive: () => !!mobileControls?.isMobileActive(),
    onMobileConfigChange: (mCfg) => {
      mobileControls?.applyConfig(mCfg);
      const sel = $('device-mode-select');
      if (sel && mCfg?.dm && sel.value !== mCfg.dm) sel.value = mCfg.dm;
    },
    onChange: () => {
      saveProfile();
    },
  });
  uiCustomizer = new UiCustomizerManager({
    onOpenHudEditor: () => {
      setOptionDrawerOpen(false);
      hudEditor?.open(
        roomSettings.mode === 'racing' ? 'racing' : 'survival',
        mobileControls?.isMobileActive() ? 'mobile' : 'desktop'
      );
    },
    getDeviceStatus: () => ({
      active: mobileControls?.getActiveDeviceMode() || 'desktop',
      detectedMobile: !!mobileControls?.getDetectedIsMobile(),
      pref: hudEditor?.getMobileConfig()?.dm || 'auto',
    }),
    onDevicePreferenceChange: (val) => {
      hudEditor?.setMobileDevicePreference(val, true);
      const sel = $('device-mode-select');
      if (sel) sel.value = val;
    },
  });
  uiCustomizer.subscribe(() => {
    saveProfile();
  });
  recordWall = new RecordWallManager({
    isMutedFn: () => getMuted(),
    onExternalAudioChange: (active) => setExternalLobbyMusicActive(active),
    onPrefsChange: (prefs) => {
      profile.lobbyMusic = prefs;
      saveProfile();
    },
    onRadioPrefsChange: () => {
      saveProfile();
      syncRadioDrawerUI();
    },
    onSpotifyPrefsChange: () => {
      saveProfile();
      syncRadioDrawerUI();
    },
    uiCustomizer,
    onOpenStudio: (subtab = 'lyrics') => {
      uiCustomizer?.setActiveStudioSubtab(subtab);
      setOptionDrawerOpen(true, 'customize');
    },
  });
  if (profile.uiStudioJson) {
    try {
      uiCustomizer.applyExternalState(JSON.parse(profile.uiStudioJson));
    } catch {}
  }
  if (profile.hudConfigJson) {
    try {
      hudEditor.applyState(JSON.parse(profile.hudConfigJson), false);
    } catch {}
  }
  mobileControls.applyConfig(hudEditor.getMobileConfig());
  engine.setMobileMode(mobileControls.isMobileActive());
  if ($('device-mode-select')) {
    $('device-mode-select').value = hudEditor.getMobileConfig()?.dm || 'auto';
  }
  uiCustomizer.applyAllToDom();
  uiCustomizer.renderCustomizerPane();
  if (profile.lobbyMusic) {
    recordWall.applyCloudPrefs(profile.lobbyMusic);
  }
  if (profile.radioPrefsJson) {
    try {
      recordWall.applyRadioPrefs(JSON.parse(profile.radioPrefsJson));
    } catch {}
  }
  if (profile.spotifyPrefsJson) {
    try {
      recordWall.applySpotifyPrefs(JSON.parse(profile.spotifyPrefsJson));
    } catch {}
  }
  if (screen === 'lobby') {
    engine.rebuildLobbyAvatars(lobbyMembers, profile.code);
  }
  requestAnimationFrame(animate);
}

boot();
