const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { WebSocketServer, WebSocket } = require('ws');

const PUBLIC_DIR = path.join(__dirname, 'public');
const FIREBASE_CONFIG_PATH = path.join(__dirname, 'firebase-applet-config.json');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_COOKIE_NAME = 'fnc_session';
const SESSION_COOKIE_MAX_AGE = 315360000; // 10 years — persistent until explicit logout
const MAX_SESSIONS_PER_ACCOUNT = 12;
const ADMIN_EMAIL = 'riccardonicchi27@gmail.com';
const VALID_RACE_TRACKS = new Set([
  'calvanico_school',
  'calvanico_night',
  'vanta_autodromo',
  'amalfi_coast',
  'calvanico_nightmare_gp',
]);
const VALID_ENTITY_IDS = new Set(['gaudieri', 'votozero', 'ziobenni', 'neko', 'diva']);

const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let cachedFirebaseProjectId = null;
let cachedGoogleCerts = null;
let cachedGoogleCertsExpiresAt = 0;

function getFirebaseProjectId() {
  if (cachedFirebaseProjectId) return cachedFirebaseProjectId;
  try {
    if (fs.existsSync(FIREBASE_CONFIG_PATH)) {
      const cfg = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf8'));
      if (cfg && typeof cfg.projectId === 'string' && cfg.projectId.trim()) {
        cachedFirebaseProjectId = cfg.projectId.trim();
        return cachedFirebaseProjectId;
      }
    }
  } catch {}
  return process.env.FIREBASE_PROJECT_ID || '';
}

function fetchGoogleFirebaseCerts(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedGoogleCerts && now < cachedGoogleCertsExpiresAt) {
    return Promise.resolve(cachedGoogleCerts);
  }
  return new Promise((resolve, reject) => {
    const req = https.get(FIREBASE_CERTS_URL, { timeout: 4500 }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`Cert fetch status ${res.statusCode}`));
        return;
      }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        try {
          const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          const cc = String(res.headers['cache-control'] || '');
          const maxAgeMatch = /max-age=(\d+)/i.exec(cc);
          const ttlSec = maxAgeMatch ? Math.max(60, Math.min(21600, parseInt(maxAgeMatch[1], 10))) : 3600;
          cachedGoogleCerts = parsed;
          cachedGoogleCertsExpiresAt = Date.now() + ttlSec * 1000;
          resolve(parsed);
        } catch (err) {
          reject(err);
        }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error('Cert fetch timeout'));
    });
  });
}

async function defaultVerifyFirebaseIdToken(idToken) {
  if (!idToken || typeof idToken !== 'string') return null;
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  let header;
  let payload;
  try {
    header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!header || header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) return null;
  const projectId = getFirebaseProjectId();
  if (!projectId) return null;
  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== projectId) return null;
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
  if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) return null;
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;

  let certs;
  try {
    certs = await fetchGoogleFirebaseCerts(false);
    if (!certs[header.kid]) {
      certs = await fetchGoogleFirebaseCerts(true);
    }
  } catch {
    return null;
  }
  const certPem = certs && certs[header.kid];
  if (!certPem) return null;

  try {
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const sigBuf = Buffer.from(sigB64, 'base64url');
    if (!verifier.verify(certPem, sigBuf)) return null;
  } catch {
    return null;
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '',
    email_verified: payload.email_verified === true,
    sign_in_provider: typeof payload?.firebase?.sign_in_provider === 'string' ? payload.firebase.sign_in_provider : '',
  };
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  if (!stored || typeof stored !== 'string' || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  try {
    const derived = crypto.scryptSync(String(password), salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch {
    return false;
  }
}

function hashSessionToken(token) {
  return crypto.createHash('sha256').update(String(token || '')).digest('hex');
}

function generateOpaqueSessionToken() {
  return `sess_${crypto.randomBytes(32).toString('hex')}`;
}

function signSessionToken(uid, username) {
  // Non-expiring HMAC fallback token (sessions stay active until explicit logout)
  const payload = Buffer.from(
    JSON.stringify({ uid, username, iat: Date.now() }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  try {
    const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data || !data.uid) return null;
    return data;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const out = {};
  const raw = String(req?.headers?.cookie || '');
  if (!raw) return out;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

function isSecureRequest(req) {
  const xfProto = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  if (xfProto === 'https') return true;
  if (req?.socket?.encrypted) return true;
  const host = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '').toLowerCase();
  if (host && !host.startsWith('localhost') && !host.startsWith('127.0.0.1') && !host.startsWith('[::1]')) {
    return true;
  }
  return false;
}

function buildSessionCookieHeader(req, token, clear = false) {
  const secure = isSecureRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${clear ? '' : encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    clear ? 'Max-Age=0' : `Max-Age=${SESSION_COOKIE_MAX_AGE}`,
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

function verifyCookieCsrf(req) {
  const xrw = String(req?.headers?.['x-requested-with'] || '').trim();
  if (xrw === 'FNC-Auth' || xrw === 'XMLHttpRequest') return true;
  const origin = String(req?.headers?.origin || '').trim();
  const host = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (origin && host) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (originHost === host) return true;
    } catch {}
  }
  return false;
}

function readJsonBody(req, maxBytes = 8192) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Payload troppo grande'));
        try { req.destroy(); } catch {}
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('JSON non valido'));
      }
    });
    req.on('error', reject);
  });
}

function isAllowedCorsOrigin(req, origin) {
  if (!origin || typeof origin !== 'string') return false;
  try {
    const parsed = new URL(origin);
    const reqHost = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    if (reqHost && parsed.host.toLowerCase() === reqHost) return true;
    const customAllow = String(process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (customAllow.length > 0) {
      return customAllow.includes(parsed.origin.toLowerCase());
    }
    const h = parsed.hostname.toLowerCase();
    if (parsed.protocol === 'https:' && (h.endsWith('.github.io') || h.endsWith('.run.app') || h.endsWith('.web.app') || h.endsWith('.firebaseapp.com'))) {
      return true;
    }
    if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && (h === 'localhost' || h === '127.0.0.1')) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function applyApiCors(req, res) {
  const origin = String(req?.headers?.origin || '').trim();
  if (!origin || !isAllowedCorsOrigin(req, origin)) return false;
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  return true;
}

function sendHttpJson(res, status, obj, extraHeaders = null) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...(extraHeaders || {}),
  };
  res.writeHead(status, headers);
  res.end(JSON.stringify(obj));
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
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
  'DOOR_TOGGLE',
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
  'ROY_STATE',
  'ROY_ACTION',
]);

// ROY_TICK carries host events (eliminations, loot) so it is never dropped; only positions are droppable
const DROPPABLE_HIGH_FREQ = new Set(['FAST_TICK', 'PLAYER_MOVE', 'RACE_TICK', 'RACE_STATE', 'ROY_STATE']);

function sanitizeCustom(c) {
  if (!c || typeof c !== 'object') {
    return { hat: 'default', glasses: 'none', back: 'none', aura: 'none', color: 'default', pants: 'default', shoes: 'default', jacket: 'none' };
  }
  return {
    hat: String(c.hat || 'default').slice(0, 20),
    glasses: String(c.glasses || 'none').slice(0, 20),
    back: String(c.back || 'none').slice(0, 20),
    aura: String(c.aura || 'none').slice(0, 24),
    color: String(c.color || 'default').slice(0, 20),
    pants: String(c.pants || 'default').slice(0, 24),
    shoes: String(c.shoes || 'default').slice(0, 28),
    jacket: String(c.jacket || 'none').slice(0, 24),
  };
}

function sanitizeCarConfig(cfg) {
  const src = cfg && typeof cfg === 'object' ? cfg : {};
  const paints = new Set(['crimson', 'ember', 'carbon', 'bone']);
  const wheels = new Set(['split_y', 'aero', 'mesh', 'turbine', 'carbon_blade', 'rally_deep']);
  const interiors = new Set(['carbon', 'leather', 'alcantara', 'nappa', 'mix']);
  const powers = new Set(['v8_track', 'twin_turbo', 'v12_topspeed', 'electric_torque', 'hyper_hybrid', 'rotary_drift']);
  const aeros = new Set(['street', 'gt_wing', 'time_attack']);
  return {
    paint: paints.has(src.paint) ? src.paint : 'crimson',
    wheel: wheels.has(src.wheel) ? src.wheel : 'split_y',
    interior: interiors.has(src.interior) ? src.interior : 'carbon',
    power: powers.has(src.power) ? src.power : 'v8_track',
    aero: aeros.has(src.aero) ? src.aero : 'gt_wing',
  };
}

function sanitizeVehicleType(v) {
  return v === 'bike' ? 'bike' : 'car';
}

function sanitizeBikeConfig(cfg) {
  const src = cfg && typeof cfg === 'object' ? cfg : {};
  const clean = (val, fb) => String(val || fb).replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 32) || fb;
  return {
    paint: clean(src.paint, 'halven_teal'),
    engine: clean(src.engine, 'twin_998'),
    tires: clean(src.tires, 'sport_street'),
    suspension: clean(src.suspension, 'street_ohlins'),
    exhaust: clean(src.exhaust, 'titanium_twin'),
  };
}

function sanitizeBoundedJsonField(val, fallback, maxLen) {
  if (typeof val === 'string' && val.trim() && val.trim().length <= maxLen) return val.trim();
  if (typeof fallback === 'string' && fallback.trim() && fallback.trim().length <= maxLen) return fallback.trim();
  return undefined;
}

function sanitizeClearedNights(arr) {
  if (!Array.isArray(arr)) return [];
  const set = new Set();
  for (const n of arr) {
    const v = parseInt(n, 10);
    if (v >= 1 && v <= 6) set.add(v);
  }
  return Array.from(set).sort((a, b) => a - b);
}

function sanitizeLiveries(liv) {
  const src = liv && typeof liv === 'object' ? liv : {};
  const clean = (v) => String(v || 'default').replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 32) || 'default';
  return {
    weapon1: clean(src.weapon1),
    weapon2: clean(src.weapon2),
    utility: clean(src.utility),
    item: clean(src.item),
  };
}

function sanitizePresets(arr) {
  if (!Array.isArray(arr)) return undefined;
  const cleanId = (v, fb) => String(v || fb).replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 28) || fb;
  return arr.slice(0, 3).map((p, idx) => {
    const src = p && typeof p === 'object' ? p : {};
    const weapons = Array.isArray(src.weapons) ? src.weapons.slice(0, 2) : ['shotgun', 'bat'];
    return {
      name: String(src.name || `Preset ${idx + 1}`).trim().slice(0, 18) || `Preset ${idx + 1}`,
      weapons: [cleanId(weapons[0], 'shotgun'), cleanId(weapons[1], 'bat')],
      utility: cleanId(src.utility, 'taser'),
      item: cleanId(src.item, 'energy_drink'),
    };
  });
}

function sanitizeGroupCleared(gc) {
  if (!gc || typeof gc !== 'object') return undefined;
  const out = {};
  let count = 0;
  for (const [k, v] of Object.entries(gc)) {
    if (count >= 30) break;
    const cleanKey = String(k || '').replace(/[^a-zA-Z0-9_\-|]/g, '').slice(0, 120);
    if (!cleanKey) continue;
    out[cleanKey] = sanitizeClearedNights(v);
    count++;
  }
  return out;
}

function sanitizeLobbyMusic(raw) {
  if (!raw || typeof raw !== 'object') return undefined;
  const mode = ['track', 'shuffle', 'classic', 'off'].includes(raw.mode) ? raw.mode : 'track';
  const trackId = String(raw.trackId || '').replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 64);
  const rawVol = Number(raw.volume);
  const volume = Number.isFinite(rawVol) ? Math.max(0, Math.min(1, Math.round(rawVol * 100) / 100)) : 0.7;
  return { mode, trackId, volume };
}

function sanitizeUserSettings(raw) {
  if (!raw || typeof raw !== 'object') return undefined;
  const out = {};
  if (typeof raw.qualityAuto === 'boolean') out.qualityAuto = raw.qualityAuto;
  if (typeof raw.muted === 'boolean') out.muted = raw.muted;
  if (['survival', 'racing', 'royale'].includes(raw.preferredMode)) out.preferredMode = raw.preferredMode;
  if (['easy', 'normal', 'hard', 'nightmare'].includes(raw.preferredDifficulty)) {
    out.preferredDifficulty = raw.preferredDifficulty;
  }
  if (typeof raw.preferredRaceTrack === 'string' && raw.preferredRaceTrack) {
    out.preferredRaceTrack = raw.preferredRaceTrack.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 32) || 'calvanico_gp';
  }
  if (raw.preferredRaceLaps !== undefined) {
    const laps = parseInt(raw.preferredRaceLaps, 10);
    if (Number.isFinite(laps)) out.preferredRaceLaps = Math.max(1, Math.min(10, laps));
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeEndlessRecords(raw) {
  if (!raw || typeof raw !== 'object') return undefined;
  const out = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (count >= 24) break;
    const key = String(k || '').replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 32);
    const num = Number(v);
    if (key && Number.isFinite(num) && num > 0) {
      out[key] = Math.round(num * 10) / 10;
      count++;
    }
  }
  return count > 0 ? out : undefined;
}

function sanitizeFullProfileData(body = {}, prev = {}) {
  const base = prev && typeof prev === 'object' ? prev : {};
  const src = body && typeof body === 'object' ? body : {};
  const merged = {
    skin: typeof src.skin === 'string' ? src.skin.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 24) || 'guard' : base.skin || 'guard',
    custom: src.custom ? sanitizeCustom(src.custom) : base.custom ? sanitizeCustom(base.custom) : sanitizeCustom(null),
    liveries: src.liveries ? sanitizeLiveries(src.liveries) : base.liveries ? sanitizeLiveries(base.liveries) : sanitizeLiveries(null),
    arsenalPresets: Array.isArray(src.arsenalPresets)
      ? sanitizePresets(src.arsenalPresets)
      : Array.isArray(base.arsenalPresets)
      ? sanitizePresets(base.arsenalPresets)
      : undefined,
    activePresetIdx:
      typeof src.activePresetIdx === 'number'
        ? Math.max(0, Math.min(2, Math.floor(src.activePresetIdx)))
        : typeof base.activePresetIdx === 'number'
        ? Math.max(0, Math.min(2, Math.floor(base.activePresetIdx)))
        : 0,
    clearedNights: Array.isArray(src.clearedNights)
      ? sanitizeClearedNights(src.clearedNights)
      : sanitizeClearedNights(base.clearedNights),
    groupCleared: src.groupCleared ? sanitizeGroupCleared(src.groupCleared) : base.groupCleared || undefined,
    carConfig: src.carConfig ? sanitizeCarConfig(src.carConfig) : sanitizeCarConfig(base.carConfig),
    vehicleType: src.vehicleType ? sanitizeVehicleType(src.vehicleType) : sanitizeVehicleType(base.vehicleType),
    bikeConfig: src.bikeConfig ? sanitizeBikeConfig(src.bikeConfig) : sanitizeBikeConfig(base.bikeConfig),
    quality: ['potato', 'low', 'medium', 'high'].includes(src.quality)
      ? src.quality
      : ['potato', 'low', 'medium', 'high'].includes(base.quality)
      ? base.quality
      : undefined,
    lobbyMusic: src.lobbyMusic ? sanitizeLobbyMusic(src.lobbyMusic) : sanitizeLobbyMusic(base.lobbyMusic),
    userSettings: src.userSettings ? sanitizeUserSettings(src.userSettings) : sanitizeUserSettings(base.userSettings),
    endlessRecords: src.endlessRecords ? sanitizeEndlessRecords(src.endlessRecords) : sanitizeEndlessRecords(base.endlessRecords),
    uiStudioJson: sanitizeBoundedJsonField(src.uiStudioJson, base.uiStudioJson, 8192),
    hudConfigJson: sanitizeBoundedJsonField(src.hudConfigJson, base.hudConfigJson, 8192),
    radioPrefsJson: sanitizeBoundedJsonField(src.radioPrefsJson, base.radioPrefsJson, 1024),
    spotifyPrefsJson: sanitizeBoundedJsonField(src.spotifyPrefsJson, base.spotifyPrefsJson, 1024),
    extrasJson: sanitizeBoundedJsonField(src.extrasJson, base.extrasJson, 32768),
    royaleJson: sanitizeBoundedJsonField(src.royaleJson, base.royaleJson, 2048),
    updatedAt: Date.now(),
  };
  return merged;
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

function nickSlug(str) {
  const s = String(str || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  return s.length >= 2 ? s : '';
}

function normAccountId(str) {
  const s = String(str || '').trim().slice(0, 128);
  return /^[a-zA-Z0-9_\-]+$/.test(s) ? s : '';
}

function normUsername(str) {
  const s = String(str || '').trim().slice(0, 20);
  return /^[a-zA-Z0-9_.\-]{3,20}$/.test(s) ? s : '';
}

function normEmail(str) {
  const s = String(str || '').trim().toLowerCase().slice(0, 120);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) ? s : '';
}

function createCalvanicoServer(options = {}) {
  const clientsByCode = new Map();
  const rooms = new Map();
  // Accounts keyed by immutable accountId (Firebase UID or ACC_...) OR legacy uppercase nickKey
  const accounts = new Map();
  const displayNameIndex = new Map(); // nickKey(displayName) -> account.key
  const nickSlugIndex = new Map(); // nickSlug(displayName) -> account.key (strict cross-separator uniqueness)
  const usernameIndex = new Map(); // usernameLower -> account.key
  const emailIndex = new Map(); // emailLower -> account.key
  const googleUidIndex = new Map(); // firebaseUid -> account.key
  const sessionHashIndex = new Map(); // sha256(sessionToken) -> account.key
  const persistPath = options.persistPath || null;
  const accountsDir = persistPath ? path.resolve(path.dirname(persistPath), 'accounts') : null;
  const verifyFirebaseTokenFn =
    typeof options.verifyFirebaseIdToken === 'function'
      ? options.verifyFirebaseIdToken
      : defaultVerifyFirebaseIdToken;
  let saveTimer = null;

  function getSafeAccountPaths(accountKey) {
    if (!accountsDir) return null;
    const safeFolder = String(accountKey || '').replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 96);
    if (!safeFolder || safeFolder === '.' || safeFolder === '..') return null;
    const dirPath = path.resolve(accountsDir, safeFolder);
    // Strict path confinement: MUST remain strictly inside accountsDir
    if (!dirPath.startsWith(accountsDir + path.sep)) return null;
    return { dirPath, profilePath: path.join(dirPath, 'profile.json') };
  }

  function writeAccountFolder(acc) {
    if (!accountsDir || !acc || !acc.key) return;
    const paths = getSafeAccountPaths(acc.key);
    if (!paths) return;
    try {
      if (!fs.existsSync(paths.dirPath)) fs.mkdirSync(paths.dirPath, { recursive: true });
      const payload = {
        accountId: acc.key,
        username: acc.username || undefined,
        name: acc.name,
        authType: acc.authType || 'legacy',
        profileData: sanitizeFullProfileData(acc.profileData || {}),
        updatedAt: Date.now(),
      };
      const tmp = `${paths.profilePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
      fs.renameSync(tmp, paths.profilePath);
    } catch {}
  }

  function readAccountFolderProfile(accountKey) {
    if (!accountsDir || !accountKey) return null;
    const paths = getSafeAccountPaths(accountKey);
    if (!paths) return null;
    try {
      if (!fs.existsSync(paths.profilePath)) return null;
      const parsed = JSON.parse(fs.readFileSync(paths.profilePath, 'utf8'));
      if (parsed && parsed.profileData && typeof parsed.profileData === 'object') {
        return sanitizeFullProfileData(parsed.profileData);
      }
    } catch {}
    return null;
  }

  function indexAccount(acc) {
    if (!acc || !acc.key) return;
    const nk = nickKey(acc.name || acc.key);
    if (nk) displayNameIndex.set(nk, acc.key);
    const ns = nickSlug(acc.name || acc.key);
    if (ns) nickSlugIndex.set(ns, acc.key);
    if (acc.usernameLower) usernameIndex.set(acc.usernameLower, acc.key);
    if (acc.emailLower) emailIndex.set(acc.emailLower, acc.key);
    if (acc.googleUid) googleUidIndex.set(acc.googleUid, acc.key);
    if (Array.isArray(acc.sessionHashes)) {
      for (const h of acc.sessionHashes) {
        if (typeof h === 'string' && h.length === 64) sessionHashIndex.set(h, acc.key);
      }
    }
  }

  function releaseAccountNickIndexes(acc) {
    if (!acc || !acc.key) return;
    const oldNk = nickKey(acc.name);
    if (oldNk && displayNameIndex.get(oldNk) === acc.key) displayNameIndex.delete(oldNk);
    const oldNs = nickSlug(acc.name);
    if (oldNs && nickSlugIndex.get(oldNs) === acc.key) nickSlugIndex.delete(oldNs);
  }

  function findNickOwner(rawName) {
    const nk = nickKey(rawName);
    if (nk) {
      const byNk = displayNameIndex.get(nk);
      if (byNk && accounts.has(byNk)) return byNk;
      if (accounts.has(nk)) return nk;
    }
    const ns = nickSlug(rawName);
    if (ns) {
      const byNs = nickSlugIndex.get(ns);
      if (byNs && accounts.has(byNs)) return byNs;
    }
    return null;
  }

  function issuePersistentSession(acc) {
    const rawToken = generateOpaqueSessionToken();
    const h = hashSessionToken(rawToken);
    if (!Array.isArray(acc.sessionHashes)) acc.sessionHashes = [];
    acc.sessionHashes.push(h);
    while (acc.sessionHashes.length > MAX_SESSIONS_PER_ACCOUNT) {
      const evicted = acc.sessionHashes.shift();
      if (evicted && sessionHashIndex.get(evicted) === acc.key) {
        sessionHashIndex.delete(evicted);
      }
    }
    sessionHashIndex.set(h, acc.key);
    schedulePersist();
    return rawToken;
  }

  function verifyAnySessionToken(rawToken) {
    if (!rawToken || typeof rawToken !== 'string') return null;
    const h = hashSessionToken(rawToken);
    const accKey = sessionHashIndex.get(h);
    if (accKey && accounts.has(accKey)) {
      const acc = accounts.get(accKey);
      return { uid: acc.key, username: acc.username || acc.email || acc.name };
    }
    const hmacClaims = verifySessionToken(rawToken);
    if (hmacClaims && hmacClaims.uid && accounts.has(hmacClaims.uid)) {
      return hmacClaims;
    }
    return null;
  }

  function revokeSessionToken(rawToken) {
    if (!rawToken || typeof rawToken !== 'string') return;
    const h = hashSessionToken(rawToken);
    const accKey = sessionHashIndex.get(h);
    sessionHashIndex.delete(h);
    if (accKey && accounts.has(accKey)) {
      const acc = accounts.get(accKey);
      if (Array.isArray(acc.sessionHashes)) {
        acc.sessionHashes = acc.sessionHashes.filter((x) => x !== h);
        schedulePersist();
      }
    }
  }

  function resolveRequestSession(req, requireCsrfIfCookie = false) {
    const authHeader = String(req?.headers?.authorization || '');
    if (authHeader.startsWith('Bearer ')) {
      const bearer = authHeader.slice(7).trim();
      const claims = verifyAnySessionToken(bearer);
      if (claims && accounts.has(claims.uid)) {
        return { acc: accounts.get(claims.uid), token: bearer, viaCookie: false };
      }
    }
    const cookies = parseCookies(req);
    const cookieTok = cookies[SESSION_COOKIE_NAME];
    if (cookieTok) {
      if (requireCsrfIfCookie && !verifyCookieCsrf(req)) {
        return { csrfRejected: true };
      }
      const claims = verifyAnySessionToken(cookieTok);
      if (claims && accounts.has(claims.uid)) {
        return { acc: accounts.get(claims.uid), token: cookieTok, viaCookie: true };
      }
    }
    return null;
  }

  function serializeAccountForClient(acc) {
    return {
      accountId: acc.key,
      username: acc.username || '',
      email: acc.email || '',
      name: acc.name,
      hasPassword: Boolean(acc.passHash),
      hasGoogle: Boolean(acc.googleUid || acc.authType === 'firebase'),
      googleUid: acc.googleUid || '',
      isAdmin: Boolean(acc.emailLower === ADMIN_EMAIL && acc.googleUid),
      profileData: acc.profileData || {},
    };
  }

  function pickUniqueDisplayName(preferred, excludeKey = '') {
    const base = normNick(preferred || '') || 'Operatore';
    const candidates = [base];
    const stem = base.slice(0, 11).trim() || 'Op';
    for (let i = 0; i < 12; i++) {
      const suffix = Math.floor(100 + Math.random() * 899);
      candidates.push(normNick(`${stem}_${suffix}`));
    }
    for (const cand of candidates) {
      if (!cand || cand.length < 2) continue;
      const owner = findNickOwner(cand);
      if (!owner || owner === excludeKey) return cand;
    }
    return normNick(`Op_${crypto.randomBytes(3).toString('hex')}`);
  }

  function resolveAccountKey(rawInput) {
    if (rawInput == null) return '';
    const trimmed = String(rawInput).trim();
    if (!trimmed) return '';
    if (accounts.has(trimmed)) return trimmed;
    if (googleUidIndex.has(trimmed)) return googleUidIndex.get(trimmed);
    if (clientsByCode.has(trimmed)) return trimmed;
    const nk = nickKey(trimmed);
    if (accounts.has(nk)) return nk;
    if (clientsByCode.has(nk)) return nk;
    if (displayNameIndex.has(nk)) return displayNameIndex.get(nk);
    const ns = nickSlug(trimmed);
    if (ns && nickSlugIndex.has(ns)) return nickSlugIndex.get(ns);
    const ul = trimmed.toLowerCase();
    if (emailIndex.has(ul)) return emailIndex.get(ul);
    if (usernameIndex.has(ul)) return usernameIndex.get(ul);
    return nk;
  }

  function isImmutableAccount(accOrKey) {
    const acc = typeof accOrKey === 'string' ? accounts.get(accOrKey) : accOrKey;
    return Boolean(acc && acc.immutableId);
  }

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
            if (r && r.fromCode) incoming.set(String(r.fromCode), r);
          }
        }
        const outgoing = new Map();
        if (Array.isArray(item.outgoingRequests)) {
          for (const r of item.outgoingRequests) {
            if (r && r.toCode) outgoing.set(String(r.toCode), r);
          }
        }
        const folderProf = readAccountFolderProfile(key);
        const mergedProf = folderProf || (item.profileData && typeof item.profileData === 'object' ? sanitizeFullProfileData(item.profileData) : null);
        const emailNorm = item.email ? normEmail(item.email) : '';
        const sessionHashes = Array.isArray(item.sessionHashes)
          ? item.sessionHashes.filter((h) => typeof h === 'string' && h.length === 64).slice(-MAX_SESSIONS_PER_ACCOUNT)
          : [];
        const acc = {
          key,
          immutableId: Boolean(item.immutableId),
          authType: item.authType || (item.passHash ? 'local' : item.immutableId ? 'firebase' : 'legacy'),
          username: item.username || null,
          usernameLower: item.username ? String(item.username).toLowerCase() : null,
          email: emailNorm || null,
          emailLower: emailNorm || null,
          googleUid: item.googleUid ? String(item.googleUid).trim() : null,
          passHash: item.passHash || null,
          sessionHashes,
          name: normNick(item.name || key) || key,
          token: String(item.token || key),
          profileData: mergedProf,
          friends: new Set(Array.isArray(item.friends) ? item.friends.map((f) => String(f).trim()).filter(Boolean) : []),
          incomingRequests: incoming,
          outgoingRequests: outgoing,
          invites: new Map(),
        };
        accounts.set(key, acc);
        indexAccount(acc);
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
        if (acc.profileData) writeAccountFolder(acc);
        dump[key] = {
          immutableId: Boolean(acc.immutableId),
          authType: acc.authType || 'legacy',
          username: acc.username || undefined,
          email: acc.email || undefined,
          googleUid: acc.googleUid || undefined,
          passHash: acc.passHash || undefined,
          sessionHashes: Array.isArray(acc.sessionHashes) && acc.sessionHashes.length ? acc.sessionHashes : undefined,
          name: acc.name,
          token: acc.token,
          profileData: acc.profileData || undefined,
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

  function getOrCreateAccount(key, name, token, opts = {}) {
    let acc = accounts.get(key);
    if (!acc) {
      const emailNorm = opts.email ? normEmail(opts.email) : '';
      acc = {
        key,
        immutableId: Boolean(opts.immutableId),
        authType: opts.authType || (opts.immutableId ? 'firebase' : 'legacy'),
        username: opts.username || null,
        usernameLower: opts.username ? String(opts.username).toLowerCase() : null,
        email: emailNorm || null,
        emailLower: emailNorm || null,
        googleUid: opts.googleUid ? String(opts.googleUid).trim() : null,
        passHash: opts.passHash || null,
        sessionHashes: [],
        name: name || key,
        token: token || key,
        profileData: opts.profileData || null,
        friends: new Set(),
        incomingRequests: new Map(), // fromKey -> { fromCode, fromName, ts }
        outgoingRequests: new Map(), // toKey -> { toCode, toName, ts }
        invites: new Map(), // roomId -> { roomId, fromCode, fromName, hostName, night, count, max, ts }
      };
      accounts.set(key, acc);
      indexAccount(acc);
      schedulePersist();
    } else {
      let dirty = false;
      if (opts.immutableId && !acc.immutableId) {
        acc.immutableId = true;
        dirty = true;
      }
      if (opts.email) {
        const emailNorm = normEmail(opts.email);
        if (emailNorm && acc.emailLower !== emailNorm) {
          acc.email = emailNorm;
          acc.emailLower = emailNorm;
          indexAccount(acc);
          dirty = true;
        }
      }
      if (opts.googleUid && acc.googleUid !== opts.googleUid) {
        acc.googleUid = String(opts.googleUid).trim();
        indexAccount(acc);
        dirty = true;
      }
      if (opts.authType && acc.authType !== opts.authType && !acc.passHash) {
        acc.authType = opts.authType;
        dirty = true;
      }
      if (name && acc.name !== name) {
        releaseAccountNickIndexes(acc);
        acc.name = name;
        indexAccount(acc);
        dirty = true;
      }
      if (dirty) schedulePersist();
    }
    return acc;
  }

  function buildSocialSyncPayload(key) {
    const acc = accounts.get(key);
    if (!acc) {
      return { type: 'SOCIAL_SYNC', friends: [], incomingRequests: [], outgoingRequests: [], pendingInvites: [] };
    }
    const selfWs = clientsByCode.get(key);
    const isAdminViewer = Boolean(selfWs && selfWs._meta && selfWs._meta.isAdmin);
    const friendKeys = new Set(acc.friends);
    if (isAdminViewer) {
      // Verified Admin automatically sees & is friends with EVERY registered & online player
      for (const aKey of accounts.keys()) {
        if (aKey !== key) friendKeys.add(aKey);
      }
      for (const cKey of clientsByCode.keys()) {
        if (cKey !== key) friendKeys.add(cKey);
      }
    }
    const friends = [];
    for (const fKey of friendKeys) {
      if (fKey === key) continue;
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
      const senderAcc = accounts.get(inv.fromCode);
      pendingInvites.push({
        ...inv,
        fromName: senderAcc?.name || inv.fromName,
        hostName: hostM ? hostM.name : r.hostCode,
        night: r.settings.night,
        count: r.members.length,
        max: MAX_ROOM_PLAYERS,
      });
    }

    // Dynamically refresh request display names in case a player renamed!
    const incomingRequests = Array.from(acc.incomingRequests.values())
      .map((r) => {
        const other = accounts.get(r.fromCode);
        return { ...r, fromName: other?.name || r.fromName };
      })
      .sort((a, b) => b.ts - a.ts);

    const outgoingRequests = Array.from(acc.outgoingRequests.values())
      .map((r) => {
        const other = accounts.get(r.toCode);
        return { ...r, toName: other?.name || r.toName };
      })
      .sort((a, b) => b.ts - a.ts);

    return {
      type: 'SOCIAL_SYNC',
      friends,
      incomingRequests,
      outgoingRequests,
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

  function mergeCloudFriends(myKey, cloudFriendsList) {
    if (!Array.isArray(cloudFriendsList) || cloudFriendsList.length === 0) return;
    const myAcc = accounts.get(myKey);
    if (!myAcc) return;
    let changed = false;
    for (const item of cloudFriendsList.slice(0, 100)) {
      const fCode = normAccountId(item?.code || item?.uid);
      if (!fCode || fCode === myKey) continue;
      const fName = normNick(item?.name || fCode.slice(0, 12)) || fCode.slice(0, 12);
      if (!myAcc.friends.has(fCode)) {
        myAcc.friends.add(fCode);
        changed = true;
      }
      let fAcc = accounts.get(fCode);
      if (!fAcc) {
        fAcc = getOrCreateAccount(fCode, fName, fCode, { immutableId: true, authType: 'firebase' });
      }
      if (!fAcc.friends.has(myKey)) {
        fAcc.friends.add(myKey);
        changed = true;
      }
    }
    if (changed) {
      schedulePersist();
      pushSocialSync(myKey);
      notifyFriendsPresence(myKey);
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
    return out.slice(0, 120);
  }

  function buildAdminAccountsPayload() {
    const list = [];
    const seen = new Set();
    for (const [key, acc] of accounts.entries()) {
      seen.add(key);
      const cws = clientsByCode.get(key);
      const online = !!(cws && cws.readyState === WebSocket.OPEN);
      const tr = online ? rooms.get(cws._meta.roomId) : null;
      list.push({
        code: key,
        name: online ? cws._meta.name : acc.name || key,
        username: acc.username || '',
        authType: acc.authType || 'legacy',
        online,
        inGame: tr ? tr.state === 'playing' : false,
        roomId: online ? cws._meta.roomId : null,
        skin: online ? cws._meta.skin : acc.profileData?.skin || 'guard',
        clearedNights: sanitizeClearedNights(
          online ? cws._meta.clearedNights : acc.profileData?.clearedNights || []
        ),
        carConfig: sanitizeCarConfig(online ? cws._meta.carConfig : acc.profileData?.carConfig),
        friendsCount: acc.friends ? acc.friends.size : 0,
        isAdmin: Boolean(online && cws._meta.isAdmin),
      });
    }
    for (const [code, cws] of clientsByCode.entries()) {
      if (seen.has(code) || cws.readyState !== WebSocket.OPEN) continue;
      const tr = rooms.get(cws._meta.roomId);
      list.push({
        code,
        name: cws._meta.name,
        username: '',
        authType: 'online',
        online: true,
        inGame: tr ? tr.state === 'playing' : false,
        roomId: cws._meta.roomId,
        skin: cws._meta.skin || 'guard',
        clearedNights: sanitizeClearedNights(cws._meta.clearedNights || []),
        carConfig: sanitizeCarConfig(cws._meta.carConfig),
        friendsCount: 0,
        isAdmin: Boolean(cws._meta.isAdmin),
      });
    }
    list.sort((a, b) => Number(b.online) - Number(a.online) || String(a.name).localeCompare(String(b.name)));
    return {
      type: 'ADMIN_ACCOUNTS_LIST',
      onlineCount: clientsByCode.size,
      totalCount: list.length,
      accounts: list,
    };
  }

  function deleteAccountFolderSafe(accountKey) {
    if (!accountsDir || !accountKey) return false;
    const paths = getSafeAccountPaths(accountKey);
    if (!paths) return false;
    try {
      if (fs.existsSync(paths.dirPath)) {
        fs.rmSync(paths.dirPath, { recursive: true, force: true });
      }
      return true;
    } catch {
      return false;
    }
  }

  const httpServer = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

    if (reqUrl.pathname.startsWith('/api/') || reqUrl.pathname === '/firebase-applet-config.json') {
      applyApiCors(req, res);
      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }
    }

    if (reqUrl.pathname === '/api/status' || reqUrl.pathname === '/api/health') {
      const address = httpServer.address();
      const port = typeof address === 'object' && address ? address.port : 3000;
      sendHttpJson(res, 200, {
        ok: true,
        serverName: 'Five Nights at Calvanico',
        onlineCount: clientsByCode.size,
        publicRooms: getPublicRoomsSummary(),
        lanUrls: getLanUrls(port),
      });
      return;
    }

    // Serve public Firebase web config JSON cleanly (whitelisted fixed path only)
    if (reqUrl.pathname === '/firebase-applet-config.json' && req.method === 'GET') {
      fs.readFile(FIREBASE_CONFIG_PATH, 'utf8', (err, raw) => {
        if (err || !raw) {
          sendHttpJson(res, 404, { configured: false });
          return;
        }
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-cache',
        });
        res.end(raw);
      });
      return;
    }

    // Secure Email or Username + Password Account Registration (scrypt + immutable accountId + permanent session)
    if (reqUrl.pathname === '/api/auth/register' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const rawIdent = String(body.email || body.username || '').trim();
        const email = normEmail(body.email || (rawIdent.includes('@') ? rawIdent : ''));
        const username = email ? normUsername(body.username) : normUsername(body.username || rawIdent);
        const password = String(body.password || '');
        const defaultName = body.displayName || username || (email ? email.split('@')[0] : '');
        const displayName = normNick(defaultName);

        if (!email && !username) {
          sendHttpJson(res, 400, {
            ok: false,
            error: 'Inserisci un indirizzo email valido oppure un nome utente (3-20 caratteri: lettere, numeri, _, -, .).',
          });
          return;
        }
        if (password.length < 6 || password.length > 64) {
          sendHttpJson(res, 400, { ok: false, error: 'La password deve avere tra 6 e 64 caratteri.' });
          return;
        }
        if (!displayName || displayName.length < 2) {
          sendHttpJson(res, 400, { ok: false, error: 'Inserisci un nome visualizzato di almeno 2 caratteri.' });
          return;
        }
        if (email && emailIndex.has(email)) {
          sendHttpJson(res, 409, {
            ok: false,
            error: `L'email "${email}" è già registrata. Vai su Accedi o usa Continua con Google!`,
          });
          return;
        }
        const uLower = username ? username.toLowerCase() : '';
        if (uLower && usernameIndex.has(uLower)) {
          sendHttpJson(res, 409, { ok: false, error: `Il nome utente "${username}" è già registrato.` });
          return;
        }
        if (findNickOwner(displayName)) {
          sendHttpJson(res, 409, { ok: false, error: `Il nickname "${displayName}" è già in uso da un altro account.` });
          return;
        }

        let verifiedFbUid = '';
        if (typeof body.firebaseIdToken === 'string' && body.firebaseIdToken.trim().length > 20) {
          const fbClaims = await verifyFirebaseTokenFn(body.firebaseIdToken.trim()).catch(() => null);
          if (fbClaims?.uid) {
            const candidateUid = normAccountId(fbClaims.uid);
            const fbClaimEmail = normEmail(fbClaims.email);
            if (candidateUid && (!email || !fbClaimEmail || fbClaimEmail === email)) {
              verifiedFbUid = candidateUid;
            }
          }
        }

        const accountId = verifiedFbUid || `ACC_${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
        const acc = getOrCreateAccount(accountId, displayName, accountId, {
          immutableId: true,
          authType: verifiedFbUid ? 'firebase' : 'local',
          username: username || null,
          email: email || null,
          googleUid: verifiedFbUid || null,
          passHash: hashPassword(password),
          profileData: sanitizeFullProfileData(body),
        });
        writeAccountFolder(acc);
        const sessionToken = issuePersistentSession(acc);
        sendHttpJson(
          res,
          201,
          {
            ok: true,
            sessionToken,
            account: serializeAccountForClient(acc),
          },
          { 'Set-Cookie': buildSessionCookieHeader(req, sessionToken, false) }
        );
      } catch (err) {
        sendHttpJson(res, 400, { ok: false, error: err?.message || 'Errore nella registrazione.' });
      }
      return;
    }

    // Secure Email or Username + Password Login (permanent session until logout)
    if (reqUrl.pathname === '/api/auth/login' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const rawIdent = String(body.identifier || body.email || body.username || '').trim();
        const password = String(body.password || '');
        const lower = rawIdent.toLowerCase();
        const accKey = emailIndex.get(lower) || usernameIndex.get(lower);
        const acc = accKey ? accounts.get(accKey) : null;
        if (!acc) {
          sendHttpJson(res, 401, { ok: false, error: 'Email/nome utente o password non validi.' });
          return;
        }
        if (!acc.passHash) {
          sendHttpJson(res, 401, {
            ok: false,
            code: 'GOOGLE_ONLY_NO_PASSWORD',
            error: 'Questo account è stato creato con Google senza password: accedi con "Continua con Google" e poi imposta una password dal menu Account.',
          });
          return;
        }
        if (!verifyPassword(password, acc.passHash)) {
          sendHttpJson(res, 401, { ok: false, error: 'Email/nome utente o password non validi.' });
          return;
        }
        const sessionToken = issuePersistentSession(acc);
        sendHttpJson(
          res,
          200,
          {
            ok: true,
            sessionToken,
            account: serializeAccountForClient(acc),
          },
          { 'Set-Cookie': buildSessionCookieHeader(req, sessionToken, false) }
        );
      } catch (err) {
        sendHttpJson(res, 400, { ok: false, error: err?.message || 'Errore nel login.' });
      }
      return;
    }

    // Unified Google Sign-In / Sign-Up with Automatic Email-to-Account Linking!
    if (reqUrl.pathname === '/api/auth/google' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const firebaseIdToken = String(body.firebaseIdToken || '').trim();
        const mode = body.mode === 'register' ? 'register' : 'login';
        const fbClaims = await verifyFirebaseTokenFn(firebaseIdToken);
        if (!fbClaims || !fbClaims.uid) {
          sendHttpJson(res, 401, { ok: false, error: 'Token Google non valido. Riprova l\'accesso con Google.' });
          return;
        }

        const fbUid = normAccountId(fbClaims.uid);
        const fbEmail = fbClaims.email_verified ? normEmail(fbClaims.email) : '';
        if (!fbUid) {
          sendHttpJson(res, 401, { ok: false, error: 'ID account Google non valido.' });
          return;
        }

        // 1. Lookup by Google UID first, then by VERIFIED email (auto-links existing Email+Password account!)
        let acc = null;
        let linkedExisting = false;
        const byGoogleKey = googleUidIndex.get(fbUid) || (accounts.has(fbUid) ? fbUid : '');
        if (byGoogleKey && accounts.has(byGoogleKey)) {
          acc = accounts.get(byGoogleKey);
        } else if (fbEmail) {
          const byEmailKey = emailIndex.get(fbEmail) || usernameIndex.get(fbEmail);
          if (byEmailKey && accounts.has(byEmailKey)) {
            acc = accounts.get(byEmailKey);
            linkedExisting = true;
          }
        }

        const hasCloudSetupDone = Boolean(body.hasFirebasePassword || body.hasCloudProfile);

        if (acc) {
          // Permanently link Google UID & verified email to this unified account
          let dirty = false;
          if (acc.googleUid !== fbUid) {
            acc.googleUid = fbUid;
            dirty = true;
          }
          if (fbEmail && acc.emailLower !== fbEmail) {
            acc.email = fbEmail;
            acc.emailLower = fbEmail;
            dirty = true;
          }
          if (!acc.immutableId) {
            acc.immutableId = true;
            dirty = true;
          }
          if (dirty) {
            indexAccount(acc);
            writeAccountFolder(acc);
            schedulePersist();
          }

          // Ask for password ONLY on first-ever setup (neither local passHash nor Firebase password/cloud profile yet)
          if (!acc.passHash && !hasCloudSetupDone) {
            sendHttpJson(res, 200, {
              ok: true,
              needsPasswordSetup: true,
              isNewAccount: false,
              linkedExisting,
              email: fbEmail || acc.email || '',
              suggestedName: acc.name || (fbEmail ? fbEmail.split('@')[0] : 'Operatore'),
              accountId: acc.key,
            });
            return;
          }

          const sessionToken = issuePersistentSession(acc);
          sendHttpJson(
            res,
            200,
            {
              ok: true,
              linkedExisting,
              isNewAccount: false,
              sessionToken,
              account: serializeAccountForClient(acc),
            },
            { 'Set-Cookie': buildSessionCookieHeader(req, sessionToken, false) }
          );
          return;
        }

        // Returning Google user whose Firestore profile/password already exists (e.g. new device or server restart):
        // Rehydrate unified account immediately without re-prompting for password!
        if (hasCloudSetupDone) {
          const preferredName = normNick(
            body.cloudDisplayName || body.displayName || (fbEmail ? fbEmail.split('@')[0] : '') || 'Operatore'
          );
          const safeName = pickUniqueDisplayName(preferredName);
          acc = getOrCreateAccount(fbUid, safeName, fbUid, {
            immutableId: true,
            authType: 'firebase',
            email: fbEmail || null,
            googleUid: fbUid,
            profileData: sanitizeFullProfileData(body),
          });
          writeAccountFolder(acc);
          const sessionToken = issuePersistentSession(acc);
          sendHttpJson(
            res,
            200,
            {
              ok: true,
              linkedExisting: false,
              isNewAccount: false,
              sessionToken,
              account: serializeAccountForClient(acc),
            },
            { 'Set-Cookie': buildSessionCookieHeader(req, sessionToken, false) }
          );
          return;
        }

        // Brand-new Google user: require setting a password ONLY on first-ever Google sign-in
        // so both Google (1-click next time) and Email+Password login work seamlessly!
        const preferredName = normNick(
          body.displayName || (fbEmail ? fbEmail.split('@')[0] : '') || 'Operatore'
        );
        const suggestedName = pickUniqueDisplayName(preferredName);

        sendHttpJson(res, 200, {
          ok: true,
          needsPasswordSetup: true,
          isNewAccount: true,
          email: fbEmail,
          suggestedName,
        });
      } catch (err) {
        sendHttpJson(res, 400, { ok: false, error: err?.message || 'Errore accesso con Google.' });
      }
      return;
    }

    // Complete Google Sign-Up by Setting Account Password (enables both Google AND Email+Password login!)
    if (reqUrl.pathname === '/api/auth/google/complete' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const firebaseIdToken = String(body.firebaseIdToken || '').trim();
        const password = String(body.password || '');
        const fbClaims = await verifyFirebaseTokenFn(firebaseIdToken);
        if (!fbClaims || !fbClaims.uid) {
          sendHttpJson(res, 401, { ok: false, error: 'Sessione Google non valida. Riprova con Google.' });
          return;
        }
        if (password.length < 6 || password.length > 64) {
          sendHttpJson(res, 400, { ok: false, error: 'La password deve avere tra 6 e 64 caratteri.' });
          return;
        }

        const fbUid = normAccountId(fbClaims.uid);
        const fbEmail = fbClaims.email_verified ? normEmail(fbClaims.email) : '';
        if (!fbUid) {
          sendHttpJson(res, 401, { ok: false, error: 'ID account Google non valido.' });
          return;
        }

        let acc = null;
        const byGoogleKey = googleUidIndex.get(fbUid) || (accounts.has(fbUid) ? fbUid : '');
        if (byGoogleKey && accounts.has(byGoogleKey)) {
          acc = accounts.get(byGoogleKey);
        } else if (fbEmail) {
          const byEmailKey = emailIndex.get(fbEmail) || usernameIndex.get(fbEmail);
          if (byEmailKey && accounts.has(byEmailKey)) acc = accounts.get(byEmailKey);
        }

        const desiredName = normNick(body.displayName || (acc ? acc.name : '') || (fbEmail ? fbEmail.split('@')[0] : 'Operatore'));
        if (!desiredName || desiredName.length < 2) {
          sendHttpJson(res, 400, { ok: false, error: 'Inserisci un nickname di almeno 2 caratteri.' });
          return;
        }

        const excludeKey = acc ? acc.key : fbUid;
        const ownerOfNick = findNickOwner(desiredName);
        if (ownerOfNick && ownerOfNick !== excludeKey) {
          sendHttpJson(res, 409, { ok: false, error: `Il nickname "${desiredName}" è già in uso da un altro account.` });
          return;
        }

        if (acc) {
          if (acc.name !== desiredName) {
            releaseAccountNickIndexes(acc);
            acc.name = desiredName;
          }
          acc.googleUid = fbUid;
          if (fbEmail) {
            acc.email = fbEmail;
            acc.emailLower = fbEmail;
          }
          acc.passHash = hashPassword(password);
          acc.immutableId = true;
          indexAccount(acc);
          writeAccountFolder(acc);
          schedulePersist();
        } else {
          acc = getOrCreateAccount(fbUid, desiredName, fbUid, {
            immutableId: true,
            authType: 'firebase',
            email: fbEmail || null,
            googleUid: fbUid,
            passHash: hashPassword(password),
            profileData: sanitizeFullProfileData(body),
          });
          writeAccountFolder(acc);
        }

        const sessionToken = issuePersistentSession(acc);
        sendHttpJson(
          res,
          201,
          {
            ok: true,
            sessionToken,
            account: serializeAccountForClient(acc),
          },
          { 'Set-Cookie': buildSessionCookieHeader(req, sessionToken, false) }
        );
      } catch (err) {
        sendHttpJson(res, 400, { ok: false, error: err?.message || 'Errore completamento iscrizione.' });
      }
      return;
    }

    // Authenticated Set / Change Password (for Google users adding password or any user updating password)
    if (reqUrl.pathname === '/api/auth/password' && req.method === 'POST') {
      const resolved = resolveRequestSession(req, true);
      if (resolved?.csrfRejected) {
        sendHttpJson(res, 403, { ok: false, error: 'Richiesta non autorizzata.' });
        return;
      }
      if (!resolved?.acc) {
        sendHttpJson(res, 401, { ok: false, error: 'Accesso richiesto.' });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const newPassword = String(body.newPassword || body.password || '');
        const currentPassword = String(body.currentPassword || '');
        const emailInput = body.email ? normEmail(body.email) : '';

        if (newPassword.length < 6 || newPassword.length > 64) {
          sendHttpJson(res, 400, { ok: false, error: 'La nuova password deve avere tra 6 e 64 caratteri.' });
          return;
        }
        const acc = resolved.acc;
        if (acc.passHash) {
          let authorized = currentPassword && verifyPassword(currentPassword, acc.passHash);
          if (!authorized && typeof body.firebaseIdToken === 'string' && body.firebaseIdToken.length > 20) {
            const fbClaims = await verifyFirebaseTokenFn(body.firebaseIdToken);
            if (fbClaims && (fbClaims.uid === acc.googleUid || fbClaims.uid === acc.key)) {
              authorized = true;
            }
          }
          if (!authorized) {
            sendHttpJson(res, 401, { ok: false, error: 'La password attuale non è corretta.' });
            return;
          }
        }
        if (emailInput && emailInput !== acc.emailLower) {
          const existingEmailOwner = emailIndex.get(emailInput);
          if (existingEmailOwner && existingEmailOwner !== acc.key && accounts.has(existingEmailOwner)) {
            sendHttpJson(res, 409, { ok: false, error: 'Questa email è già collegata a un altro account.' });
            return;
          }
          if (acc.emailLower && emailIndex.get(acc.emailLower) === acc.key) emailIndex.delete(acc.emailLower);
          acc.email = emailInput;
          acc.emailLower = emailInput;
        }
        acc.passHash = hashPassword(newPassword);
        indexAccount(acc);
        schedulePersist();
        sendHttpJson(res, 200, { ok: true, account: serializeAccountForClient(acc) });
      } catch (err) {
        sendHttpJson(res, 400, { ok: false, error: err?.message || 'Errore aggiornamento password.' });
      }
      return;
    }

    // Sync password after Firebase Auth automated Password Reset Email (cryptographically verifies live Firebase ID token)
    if (reqUrl.pathname === '/api/auth/sync-firebase-password' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const firebaseIdToken = String(body.firebaseIdToken || '').trim();
        const password = String(body.password || '');
        if (password.length < 6 || password.length > 64) {
          sendHttpJson(res, 400, { ok: false, error: 'La password deve avere tra 6 e 64 caratteri.' });
          return;
        }
        const fbClaims = await verifyFirebaseTokenFn(firebaseIdToken);
        if (!fbClaims || !fbClaims.uid) {
          sendHttpJson(res, 401, { ok: false, error: 'Token Firebase non valido.' });
          return;
        }
        const fbUid = normAccountId(fbClaims.uid);
        const fbEmail = normEmail(fbClaims.email);
        const signInProv = fbClaims.sign_in_provider || fbClaims.firebase?.sign_in_provider || '';
        const canMatchByEmail = Boolean(fbEmail && (fbClaims.email_verified || signInProv === 'password'));

        let acc = null;
        const byGoogleKey = googleUidIndex.get(fbUid) || (accounts.has(fbUid) ? fbUid : '');
        if (byGoogleKey && accounts.has(byGoogleKey)) {
          acc = accounts.get(byGoogleKey);
        } else if (canMatchByEmail) {
          const byEmailKey = emailIndex.get(fbEmail) || usernameIndex.get(fbEmail);
          if (byEmailKey && accounts.has(byEmailKey)) {
            acc = accounts.get(byEmailKey);
          }
        }

        if (!acc) {
          // If Firebase accepted the email+password login (e.g., user reset password on another device), create unified account seamlessly!
          if (!canMatchByEmail) {
            sendHttpJson(res, 401, { ok: false, error: 'Account non trovato o email non verificata.' });
            return;
          }
          const preferredName = normNick(body.displayName || (fbEmail ? fbEmail.split('@')[0] : '') || 'Operatore');
          const suggestedName = pickUniqueDisplayName(preferredName);
          acc = getOrCreateAccount(fbUid, suggestedName, fbUid, {
            immutableId: true,
            authType: 'firebase',
            email: fbEmail,
            googleUid: fbUid,
            passHash: hashPassword(password),
            profileData: sanitizeFullProfileData(body),
          });
          writeAccountFolder(acc);
        } else {
          if (!acc.googleUid) acc.googleUid = fbUid;
          if (fbEmail && !acc.emailLower && canMatchByEmail) {
            acc.email = fbEmail;
            acc.emailLower = fbEmail;
          }
          acc.passHash = hashPassword(password);
          acc.immutableId = true;
          indexAccount(acc);
          writeAccountFolder(acc);
          schedulePersist();
        }

        const sessionToken = issuePersistentSession(acc);
        sendHttpJson(
          res,
          200,
          {
            ok: true,
            passwordSynced: true,
            sessionToken,
            account: serializeAccountForClient(acc),
          },
          { 'Set-Cookie': buildSessionCookieHeader(req, sessionToken, false) }
        );
      } catch (err) {
        sendHttpJson(res, 400, { ok: false, error: err?.message || 'Errore sincronizzazione password.' });
      }
      return;
    }

    // Authenticated Explicit Link Google Account (for Email+Password users inside Account Menu)
    if (reqUrl.pathname === '/api/auth/link-google' && req.method === 'POST') {
      const resolved = resolveRequestSession(req, true);
      if (resolved?.csrfRejected) {
        sendHttpJson(res, 403, { ok: false, error: 'Richiesta non autorizzata.' });
        return;
      }
      if (!resolved?.acc) {
        sendHttpJson(res, 401, { ok: false, error: 'Accesso richiesto.' });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const fbClaims = await verifyFirebaseTokenFn(String(body.firebaseIdToken || '').trim());
        if (!fbClaims || !fbClaims.uid || !fbClaims.email_verified) {
          sendHttpJson(res, 401, { ok: false, error: 'Verifica Google non riuscita.' });
          return;
        }
        const fbUid = normAccountId(fbClaims.uid);
        const fbEmail = normEmail(fbClaims.email);
        const acc = resolved.acc;
        const otherGoogleOwner = googleUidIndex.get(fbUid) || (accounts.has(fbUid) ? fbUid : '');
        if (otherGoogleOwner && otherGoogleOwner !== acc.key && accounts.has(otherGoogleOwner)) {
          sendHttpJson(res, 409, { ok: false, error: 'Questo account Google è già collegato a un altro profilo.' });
          return;
        }
        if (fbEmail) {
          const otherEmailOwner = emailIndex.get(fbEmail);
          if (otherEmailOwner && otherEmailOwner !== acc.key && accounts.has(otherEmailOwner)) {
            sendHttpJson(res, 409, { ok: false, error: `L'email "${fbEmail}" appartiene già a un altro profilo.` });
            return;
          }
          if (acc.emailLower && emailIndex.get(acc.emailLower) === acc.key) emailIndex.delete(acc.emailLower);
          acc.email = fbEmail;
          acc.emailLower = fbEmail;
        }
        acc.googleUid = fbUid;
        indexAccount(acc);
        writeAccountFolder(acc);
        schedulePersist();
        sendHttpJson(res, 200, { ok: true, account: serializeAccountForClient(acc) });
      } catch (err) {
        sendHttpJson(res, 400, { ok: false, error: err?.message || 'Errore collegamento Google.' });
      }
      return;
    }

    // Explicit Logout (revokes persistent session token & clears HttpOnly cookie)
    if (reqUrl.pathname === '/api/auth/logout' && req.method === 'POST') {
      const resolved = resolveRequestSession(req, true);
      if (resolved?.csrfRejected) {
        sendHttpJson(res, 403, { ok: false, error: 'Richiesta non autorizzata.' });
        return;
      }
      if (resolved?.token) {
        revokeSessionToken(resolved.token);
      }
      sendHttpJson(
        res,
        200,
        { ok: true },
        { 'Set-Cookie': buildSessionCookieHeader(req, '', true) }
      );
      return;
    }

    // Authenticated Profile Fetch / Save (Authorization: Bearer <token> OR persistent HttpOnly Cookie)
    if ((reqUrl.pathname === '/api/auth/me' || reqUrl.pathname === '/api/auth/profile') && (req.method === 'GET' || req.method === 'POST')) {
      const resolved = resolveRequestSession(req, req.method === 'POST');
      if (resolved?.csrfRejected) {
        sendHttpJson(res, 403, { ok: false, error: 'Richiesta non autorizzata.' });
        return;
      }
      if (!resolved?.acc) {
        sendHttpJson(res, 401, { ok: false, error: 'Nessuna sessione attiva.' });
        return;
      }
      const acc = resolved.acc;
      if (req.method === 'GET') {
        sendHttpJson(res, 200, {
          ok: true,
          sessionToken: resolved.token,
          account: serializeAccountForClient(acc),
        });
        return;
      }
      try {
        const body = await readJsonBody(req, 131072);
        acc.profileData = sanitizeFullProfileData(body, acc.profileData);
        writeAccountFolder(acc);
        schedulePersist();
        sendHttpJson(res, 200, { ok: true, profileData: acc.profileData });
      } catch (err) {
        sendHttpJson(res, 400, { ok: false, error: err?.message || 'Errore salvataggio profilo.' });
      }
      return;
    }

    // Public Spotify PKCE Client ID (public OAuth identifier only — NEVER exposes Client Secret)
    if (
      (reqUrl.pathname === '/spotify-config.json' || reqUrl.pathname === '/public/spotify-config.json') &&
      req.method === 'GET'
    ) {
      let clientId = String(process.env.SPOTIFY_CLIENT_ID || '').trim();
      if (!clientId) {
        try {
          const cfgPath = path.join(PUBLIC_DIR, 'spotify-config.json');
          if (fs.existsSync(cfgPath)) {
            const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
            clientId = String(parsed?.clientId || '').trim();
          }
        } catch {}
      }
      sendHttpJson(res, 200, { clientId });
      return;
    }

    // =========================================================
    // SPOTIFY 3P OAUTH 2.0 + PKCE (S256) & WEB API PROXY ROUTES
    // Tokens are strictly kept server-side in bounded memory (never sent to client or Firestore).
    // =========================================================
    if (
      reqUrl.pathname === '/api/spotify/auth-url' ||
      reqUrl.pathname === '/api/spotify/status' ||
      reqUrl.pathname === '/api/spotify/playlists' ||
      reqUrl.pathname === '/api/spotify/logout' ||
      reqUrl.pathname.startsWith('/api/spotify/playlists/') ||
      reqUrl.pathname === '/auth/spotify/callback' ||
      reqUrl.pathname === '/auth/spotify/callback/'
    ) {
      if (!globalThis.__spotifyOauthStates) globalThis.__spotifyOauthStates = new Map();
      if (!globalThis.__spotifySessions) globalThis.__spotifySessions = new Map();

      const spotifyClientId = String(process.env.SPOTIFY_CLIENT_ID || '').trim();
      const spotifyClientSecret = String(process.env.SPOTIFY_CLIENT_SECRET || '').trim();
      const spotifyConfigured = Boolean(spotifyClientId && spotifyClientSecret);

      const getPublicOrigin = () => {
        const envUrl = String(process.env.APP_URL || '').trim().replace(/\/+$/, '');
        if (envUrl && envUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(envUrl)) return envUrl;
        const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
        const xfHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
        const host = xfHost || String(req.headers.host || 'localhost:3000').trim();
        const proto = xfProto || (req.socket?.encrypted ? 'https' : host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https');
        return `${proto}://${host}`;
      };

      const expectedOrigin = getPublicOrigin();
      const callbackUrl = `${expectedOrigin}/auth/spotify/callback`;

      const parseCookiesLocal = () => {
        const out = {};
        const raw = String(req.headers.cookie || '');
        for (const part of raw.split(';')) {
          const idx = part.indexOf('=');
          if (idx <= 0) continue;
          const k = part.slice(0, idx).trim();
          const v = part.slice(idx + 1).trim();
          try {
            out[k] = decodeURIComponent(v);
          } catch {
            out[k] = v;
          }
        }
        return out;
      };

      const makeSpotifyCookie = (name, value, cookiePath, maxAgeSec) => {
        const isHttps = expectedOrigin.startsWith('https://');
        const sameSite = isHttps ? 'SameSite=None; Secure' : 'SameSite=Lax';
        return `${name}=${encodeURIComponent(value)}; HttpOnly; ${sameSite}; Path=${cookiePath}; Max-Age=${maxAgeSec}`;
      };

      const spotifyFetchJson = (targetUrl, { method = 'GET', headers = {}, body = null } = {}) =>
        new Promise((resolve, reject) => {
          const parsed = new URL(targetUrl);
          const reqOpts = {
            hostname: parsed.hostname,
            port: parsed.port || 443,
            path: parsed.pathname + parsed.search,
            method,
            headers,
            timeout: 8000,
          };
          const hReq = https.request(reqOpts, (hRes) => {
            const chunks = [];
            hRes.on('data', (c) => chunks.push(c));
            hRes.on('end', () => {
              const txt = Buffer.concat(chunks).toString('utf8');
              let data = null;
              try {
                data = txt ? JSON.parse(txt) : null;
              } catch {
                data = { raw: txt };
              }
              resolve({ status: hRes.statusCode || 500, data });
            });
          });
          hReq.on('timeout', () => {
            hReq.destroy(new Error('Spotify request timeout'));
          });
          hReq.on('error', reject);
          if (body) hReq.write(body);
          hReq.end();
        });

      const pruneSpotifyMaps = () => {
        const now = Date.now();
        for (const [k, v] of globalThis.__spotifyOauthStates.entries()) {
          if (!v || v.expiresAt < now) globalThis.__spotifyOauthStates.delete(k);
        }
        while (globalThis.__spotifyOauthStates.size > 500) {
          const firstKey = globalThis.__spotifyOauthStates.keys().next().value;
          globalThis.__spotifyOauthStates.delete(firstKey);
        }
        for (const [k, v] of globalThis.__spotifySessions.entries()) {
          if (!v || v.sessionExpiresAt < now) globalThis.__spotifySessions.delete(k);
        }
        while (globalThis.__spotifySessions.size > 2000) {
          const firstKey = globalThis.__spotifySessions.keys().next().value;
          globalThis.__spotifySessions.delete(firstKey);
        }
      };

      const resolveSpotifySession = async () => {
        pruneSpotifyMaps();
        const cookies = parseCookiesLocal();
        const sid = cookies.spotify_session;
        if (!sid) return null;
        const sess = globalThis.__spotifySessions.get(sid);
        if (!sess) return null;
        if (sess.expiresAt - Date.now() < 60000 && sess.refreshToken && spotifyConfigured) {
          try {
            const basic = Buffer.from(`${spotifyClientId}:${spotifyClientSecret}`).toString('base64');
            const form = new URLSearchParams({
              grant_type: 'refresh_token',
              refresh_token: sess.refreshToken,
            }).toString();
            const refreshed = await spotifyFetchJson('https://accounts.spotify.com/api/token', {
              method: 'POST',
              headers: {
                Authorization: `Basic ${basic}`,
                'Content-Type': 'application/x-www-form-urlencoded',
                'Content-Length': Buffer.byteLength(form),
              },
              body: form,
            });
            if (refreshed.status === 200 && refreshed.data?.access_token) {
              sess.accessToken = refreshed.data.access_token;
              if (refreshed.data.refresh_token) sess.refreshToken = refreshed.data.refresh_token;
              sess.expiresAt = Date.now() + (Number(refreshed.data.expires_in) || 3600) * 1000;
            }
          } catch {}
        }
        return { sid, sess };
      };

      const renderCallbackHtml = (payloadObj) => {
        const safeJson = JSON.stringify(payloadObj).replace(/</g, '\\u003c');
        return `<!doctype html><html lang="it"><head><meta charset="utf-8"><title>Spotify Auth</title></head><body style="background:#0b0e16;color:#f8fafc;font-family:system-ui,sans-serif;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center"><p>Connessione Spotify completata. Puoi chiudere questa finestra.</p></div><script>
try {
  if (window.opener && !window.opener.closed) {
    window.opener.postMessage(${safeJson}, window.location.origin);
  }
} catch (e) {}
try { window.close(); } catch (e) {}
</script></body></html>`;
      };

      // 1. GET /api/spotify/auth-url
      if (reqUrl.pathname === '/api/spotify/auth-url' && req.method === 'GET') {
        if (!spotifyConfigured) {
          sendHttpJson(res, 200, { ok: true, configured: false, callbackUrl });
          return;
        }
        pruneSpotifyMaps();
        const state = crypto.randomBytes(24).toString('base64url');
        const nonce = crypto.randomBytes(24).toString('base64url');
        const codeVerifier = crypto.randomBytes(48).toString('base64url');
        const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
        globalThis.__spotifyOauthStates.set(state, {
          nonce,
          codeVerifier,
          expiresAt: Date.now() + 10 * 60 * 1000,
        });
        const params = new URLSearchParams({
          response_type: 'code',
          client_id: spotifyClientId,
          scope: 'user-read-private user-read-email playlist-read-private playlist-read-collaborative user-library-read',
          redirect_uri: callbackUrl,
          state,
          code_challenge_method: 'S256',
          code_challenge: codeChallenge,
          show_dialog: 'true',
        });
        const authUrl = `https://accounts.spotify.com/authorize?${params.toString()}`;
        sendHttpJson(
          res,
          200,
          { ok: true, configured: true, url: authUrl, callbackUrl },
          { 'Set-Cookie': makeSpotifyCookie('spotify_oauth_state_nonce', nonce, '/auth/spotify/callback', 600) }
        );
        return;
      }

      // 2. GET /auth/spotify/callback (both with and without trailing slash)
      if ((reqUrl.pathname === '/auth/spotify/callback' || reqUrl.pathname === '/auth/spotify/callback/') && req.method === 'GET') {
        const clearStateCookie = makeSpotifyCookie('spotify_oauth_state_nonce', '', '/auth/spotify/callback', 0);
        const errParam = reqUrl.searchParams.get('error');
        const code = reqUrl.searchParams.get('code');
        const state = reqUrl.searchParams.get('state');
        if (errParam || !code || !state || !spotifyConfigured) {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': clearStateCookie });
          res.end(renderCallbackHtml({ type: 'SPOTIFY_AUTH_ERROR', error: errParam || 'Autorizzazione annullata.' }));
          return;
        }
        const entry = globalThis.__spotifyOauthStates.get(state);
        globalThis.__spotifyOauthStates.delete(state);
        const cookies = parseCookiesLocal();
        const cookieNonce = String(cookies.spotify_oauth_state_nonce || '');
        const validState =
          entry &&
          entry.expiresAt >= Date.now() &&
          cookieNonce.length === entry.nonce.length &&
          crypto.timingSafeEqual(Buffer.from(cookieNonce), Buffer.from(entry.nonce));

        if (!validState) {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': clearStateCookie });
          res.end(renderCallbackHtml({ type: 'SPOTIFY_AUTH_ERROR', error: 'Stato OAuth non valido o scaduto.' }));
          return;
        }
        try {
          const basic = Buffer.from(`${spotifyClientId}:${spotifyClientSecret}`).toString('base64');
          const form = new URLSearchParams({
            grant_type: 'authorization_code',
            code,
            redirect_uri: callbackUrl,
            code_verifier: entry.codeVerifier,
          }).toString();
          const tokenRes = await spotifyFetchJson('https://accounts.spotify.com/api/token', {
            method: 'POST',
            headers: {
              Authorization: `Basic ${basic}`,
              'Content-Type': 'application/x-www-form-urlencoded',
              'Content-Length': Buffer.byteLength(form),
            },
            body: form,
          });
          if (tokenRes.status !== 200 || !tokenRes.data?.access_token) {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': clearStateCookie });
            res.end(renderCallbackHtml({ type: 'SPOTIFY_AUTH_ERROR', error: 'Scambio token Spotify fallito.' }));
            return;
          }
          const accessToken = tokenRes.data.access_token;
          const refreshToken = tokenRes.data.refresh_token || '';
          const expiresAt = Date.now() + (Number(tokenRes.data.expires_in) || 3600) * 1000;

          let userProfile = { id: 'spotify', displayName: 'Utente Spotify', image: null };
          try {
            const meRes = await spotifyFetchJson('https://api.spotify.com/v1/me', {
              headers: { Authorization: `Bearer ${accessToken}` },
            });
            if (meRes.status === 200 && meRes.data) {
              userProfile = {
                id: String(meRes.data.id || 'spotify'),
                displayName: String(meRes.data.display_name || meRes.data.id || 'Utente Spotify').slice(0, 64),
                image: Array.isArray(meRes.data.images) && meRes.data.images[0]?.url ? meRes.data.images[0].url : null,
                product: String(meRes.data.product || 'free'),
              };
            }
          } catch {}

          const sid = crypto.randomBytes(28).toString('base64url');
          globalThis.__spotifySessions.set(sid, {
            accessToken,
            refreshToken,
            expiresAt,
            sessionExpiresAt: Date.now() + 7 * 24 * 3600 * 1000,
            user: userProfile,
          });
          res.writeHead(200, {
            'Content-Type': 'text/html; charset=utf-8',
            'Set-Cookie': [
              clearStateCookie,
              makeSpotifyCookie('spotify_session', sid, '/', 7 * 24 * 3600),
            ],
          });
          res.end(renderCallbackHtml({ type: 'SPOTIFY_AUTH_SUCCESS', user: userProfile }));
        } catch {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': clearStateCookie });
          res.end(renderCallbackHtml({ type: 'SPOTIFY_AUTH_ERROR', error: 'Errore di rete durante la connessione Spotify.' }));
        }
        return;
      }

      // 3. GET /api/spotify/status
      if (reqUrl.pathname === '/api/spotify/status' && req.method === 'GET') {
        const resolved = await resolveSpotifySession();
        sendHttpJson(res, 200, {
          ok: true,
          configured: spotifyConfigured,
          connected: Boolean(resolved?.sess),
          user: resolved?.sess?.user || null,
          callbackUrl,
        });
        return;
      }

      // 4. GET /api/spotify/playlists
      if (reqUrl.pathname === '/api/spotify/playlists' && req.method === 'GET') {
        const resolved = await resolveSpotifySession();
        if (!resolved?.sess) {
          sendHttpJson(res, 401, { ok: false, error: 'Spotify non connesso.' });
          return;
        }
        try {
          const plRes = await spotifyFetchJson('https://api.spotify.com/v1/me/playlists?limit=30', {
            headers: { Authorization: `Bearer ${resolved.sess.accessToken}` },
          });
          const items = Array.isArray(plRes.data?.items) ? plRes.data.items : [];
          const playlists = [
            {
              id: '__liked__',
              name: 'Brani che ti piacciono',
              trackCount: null,
              cover: null,
              isLiked: true,
            },
            ...items
              .filter((p) => p && p.id)
              .map((p) => ({
                id: String(p.id),
                name: String(p.name || 'Playlist').slice(0, 80),
                trackCount: typeof p.tracks?.total === 'number' ? p.tracks.total : null,
                cover: Array.isArray(p.images) && p.images[0]?.url ? p.images[0].url : null,
                isLiked: false,
              })),
          ];
          sendHttpJson(res, 200, { ok: true, playlists });
        } catch {
          sendHttpJson(res, 502, { ok: false, error: 'Impossibile leggere le playlist Spotify.' });
        }
        return;
      }

      // 5. GET /api/spotify/playlists/:id/tracks
      if (reqUrl.pathname.startsWith('/api/spotify/playlists/') && reqUrl.pathname.endsWith('/tracks') && req.method === 'GET') {
        const resolved = await resolveSpotifySession();
        if (!resolved?.sess) {
          sendHttpJson(res, 401, { ok: false, error: 'Spotify non connesso.' });
          return;
        }
        const rawId = decodeURIComponent(reqUrl.pathname.slice('/api/spotify/playlists/'.length, -'/tracks'.length));
        if (!rawId || !/^[a-zA-Z0-9_-]{1,80}$/.test(rawId)) {
          sendHttpJson(res, 400, { ok: false, error: 'ID playlist non valido.' });
          return;
        }
        const endpoint =
          rawId === '__liked__'
            ? 'https://api.spotify.com/v1/me/tracks?limit=50'
            : `https://api.spotify.com/v1/playlists/${encodeURIComponent(rawId)}/tracks?limit=50`;
        try {
          const trRes = await spotifyFetchJson(endpoint, {
            headers: { Authorization: `Bearer ${resolved.sess.accessToken}` },
          });
          const rawItems = Array.isArray(trRes.data?.items) ? trRes.data.items : [];
          const tracks = rawItems
            .map((entry) => entry?.track || entry)
            .filter((t) => t && t.id && t.name)
            .map((t) => ({
              id: String(t.id),
              title: String(t.name).slice(0, 100),
              artist: Array.isArray(t.artists) ? t.artists.map((a) => a.name).filter(Boolean).join(', ').slice(0, 100) : 'Spotify',
              album: String(t.album?.name || '').slice(0, 90),
              cover: Array.isArray(t.album?.images) && t.album.images[0]?.url ? t.album.images[0].url : null,
              durationMs: Number(t.duration_ms) || 0,
              previewUrl: typeof t.preview_url === 'string' && t.preview_url.startsWith('https://') ? t.preview_url : null,
              externalUrl: typeof t.external_urls?.spotify === 'string' ? t.external_urls.spotify : null,
              uri: typeof t.uri === 'string' ? t.uri : null,
            }));
          sendHttpJson(res, 200, { ok: true, tracks });
        } catch {
          sendHttpJson(res, 502, { ok: false, error: 'Impossibile caricare i brani Spotify.' });
        }
        return;
      }

      // 6. POST /api/spotify/logout (strict CSRF Origin validation)
      if (reqUrl.pathname === '/api/spotify/logout' && req.method === 'POST') {
        const reqOrigin = String(req.headers.origin || '').trim().replace(/\/+$/, '');
        if (!reqOrigin || reqOrigin !== expectedOrigin) {
          sendHttpJson(res, 403, { ok: false, error: 'Origine non autorizzata.' });
          return;
        }
        const cookies = parseCookiesLocal();
        if (cookies.spotify_session) {
          globalThis.__spotifySessions.delete(cookies.spotify_session);
        }
        sendHttpJson(
          res,
          200,
          { ok: true },
          { 'Set-Cookie': makeSpotifyCookie('spotify_session', '', '/', 0) }
        );
        return;
      }
    }

    let relPath = decodeURIComponent(reqUrl.pathname);
    if (relPath === '/public' || relPath === '/public/') relPath = '/index.html';
    else if (relPath.startsWith('/public/')) relPath = relPath.slice('/public'.length);
    if (relPath === '/') relPath = '/index.html';
    const filePath = path.resolve(PUBLIC_DIR, `.${relPath}`);

    if (!filePath.startsWith(PUBLIC_DIR + path.sep) && filePath !== PUBLIC_DIR) {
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
    perMessageDeflate: false,
  });

  function sendJson(ws, payload, droppable = false) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (droppable && ws.bufferedAmount > 16384) return;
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
        if (droppable && client.bufferedAmount > 16384) continue;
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
          vehicleType: sanitizeVehicleType(meta.vehicleType),
          bikeConfig: sanitizeBikeConfig(meta.bikeConfig),
          clearedNights: sanitizeClearedNights(meta.clearedNights),
          ready: true,
          isHost: true,
          inMatch: false,
          colorIdx: 0,
        },
      ],
      settings: {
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
      },
    };
    rooms.set(roomId, room);
    meta.roomId = roomId;
    return room;
  }

  function removeClientFromCurrentRoom(meta, reason = 'left', simSnapshot = null) {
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
            snapshot: simSnapshot || null,
            fromClientState: !simSnapshot,
            reason: `${oldHostName} ha abbandonato la squadra`,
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

  wss.on('connection', (ws, req) => {
    ws.isAlive = true;
    const wsCookies = parseCookies(req);
    if (ws._socket && typeof ws._socket.setNoDelay === 'function') {
      try { ws._socket.setNoDelay(true); } catch {}
    }
    ws._cookieSessionToken = wsCookies[SESSION_COOKIE_NAME] || '';
    ws._meta = {
      code: null,
      name: 'Giocatore',
      skin: 'guard',
      custom: { hat: 'default', glasses: 'none', back: 'none', aura: 'none', color: 'default', pants: 'default', shoes: 'default', jacket: 'none' },
      carConfig: sanitizeCarConfig(null),
      clearedNights: [],
      roomId: null,
      isAdmin: false,
      verifiedEmail: '',
      lastSeen: Date.now(),
    };

    ws.on('error', () => {});
    ws.on('pong', () => {
      ws.isAlive = true;
      ws._meta.lastSeen = Date.now();
    });

    ws.on('message', async (rawBuf) => {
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
        let requestedAccountId = normAccountId(msg.accountId);
        const nameKey = nickKey(rawName || msg.code);
        if (!nameKey || nameKey.length < 2) {
          sendJson(ws, { type: 'NICK_TAKEN', reason: 'Inserisci un nickname di almeno 2 caratteri.' });
          return;
        }

        const name = rawName || nameKey;
        const skin = String(msg.skin || 'guard');
        const custom = sanitizeCustom(msg.custom);
        const clearedNights = sanitizeClearedNights(msg.clearedNights);

        let key;
        let clientToken;
        let immutable = false;
        let authType = 'legacy';
        let verifiedAdmin = false;
        let verifiedEmail = '';

        // If client passes a linked Google UID, resolve to the unified account key transparently
        if (requestedAccountId && !accounts.has(requestedAccountId) && googleUidIndex.has(requestedAccountId)) {
          requestedAccountId = googleUidIndex.get(requestedAccountId);
        }

        if (requestedAccountId) {
          const suppliedToken = String(msg.sessionToken || ws._cookieSessionToken || '');
          const sessionClaims = suppliedToken ? verifyAnySessionToken(suppliedToken) : null;
          const existingAccRef = accounts.get(requestedAccountId);

          // Cryptographically verify Firebase ID token whenever provided (grants Admin + validates Google identity)
          let fbClaims = null;
          if (typeof msg.firebaseIdToken === 'string' && msg.firebaseIdToken.length > 20) {
            try {
              fbClaims = await verifyFirebaseTokenFn(msg.firebaseIdToken);
              if (ws.readyState !== WebSocket.OPEN) return;
            } catch {
              fbClaims = null;
            }
          }

          if (requestedAccountId.startsWith('ACC_')) {
            const validViaSession = Boolean(sessionClaims && sessionClaims.uid === requestedAccountId);
            const validViaLinkedGoogle = Boolean(
              fbClaims &&
                existingAccRef &&
                ((existingAccRef.googleUid && fbClaims.uid === existingAccRef.googleUid) ||
                  (fbClaims.email_verified &&
                    existingAccRef.emailLower &&
                    fbClaims.email === existingAccRef.emailLower))
            );
            if (!validViaSession && !validViaLinkedGoogle) {
              sendJson(ws, { type: 'AUTH_REQUIRED', reason: 'Accesso richiesto per questo account.' });
              return;
            }
            authType = 'local';
          } else {
            authType = 'firebase';
          }

          if (
            fbClaims &&
            fbClaims.email_verified === true &&
            typeof fbClaims.email === 'string' &&
            fbClaims.email.toLowerCase() === ADMIN_EMAIL &&
            (fbClaims.uid === requestedAccountId || (existingAccRef && existingAccRef.googleUid === fbClaims.uid))
          ) {
            verifiedAdmin = true;
            verifiedEmail = fbClaims.email.toLowerCase();
          }

          key = requestedAccountId;
          clientToken = String(msg.token || requestedAccountId).slice(0, 128);
          immutable = true;

          // Ensure display name (and canonical slug) isn't actively claimed by another distinct account
          const ownerOfNick = findNickOwner(name);
          if (ownerOfNick && ownerOfNick !== key) {
            const ownerAcc = accounts.get(ownerOfNick);
            // If legacy account has same token, migrate cleanly; otherwise reject duplicate display name
            if (!ownerAcc || ownerAcc.token !== clientToken) {
              sendJson(ws, {
                type: 'NICK_TAKEN',
                name,
                reason: `Il nickname "${name}" è già in uso da un altro account! Scegline un altro.`,
              });
              return;
            }
          }
        } else {
          // Legacy Nickname-Keyed Mode (backward-compatible with existing tests & P2P fallback)
          key = nameKey;
          clientToken = String(msg.token || msg.code || key).slice(0, 64);
          const existingAcc = accounts.get(key);
          const ownerOfNick = findNickOwner(name);
          if (existingAcc && existingAcc.token !== clientToken) {
            sendJson(ws, {
              type: 'NICK_TAKEN',
              name,
              reason: `Il nickname "${name}" è già in uso da un altro giocatore! Scegline un altro.`,
            });
            return;
          }
          if (ownerOfNick && ownerOfNick !== key) {
            const ownerAcc = accounts.get(ownerOfNick);
            if (!ownerAcc || ownerAcc.token !== clientToken) {
              sendJson(ws, {
                type: 'NICK_TAKEN',
                name,
                reason: `Il nickname "${name}" è già in uso da un altro giocatore! Scegline un altro.`,
              });
              return;
            }
          }
        }

        const prevWs = clientsByCode.get(key);
        if (prevWs && prevWs !== ws) {
          removeClientFromCurrentRoom(prevWs._meta, 'replaced');
          try {
            prevWs.close(4000, 'Session replaced');
          } catch {}
        }

        const acc = getOrCreateAccount(key, name, clientToken, { immutableId: immutable, authType });
        const folderProf = readAccountFolderProfile(key);
        if (folderProf && !acc.profileData) acc.profileData = folderProf;
        const carConfig = sanitizeCarConfig(msg.carConfig || acc.profileData?.carConfig);
        const vehicleType = sanitizeVehicleType(msg.vehicleType || acc.profileData?.vehicleType);
        const bikeConfig = sanitizeBikeConfig(msg.bikeConfig || acc.profileData?.bikeConfig);
        meta.code = key;
        meta.name = acc.name || name;
        meta.token = clientToken;
        meta.immutableId = immutable;
        meta.isAdmin = verifiedAdmin;
        meta.verifiedEmail = verifiedEmail;
        meta.skin = acc.profileData?.skin || skin;
        meta.custom = acc.profileData?.custom ? sanitizeCustom(acc.profileData.custom) : custom;
        meta.carConfig = carConfig;
        meta.vehicleType = vehicleType;
        meta.bikeConfig = bikeConfig;
        meta.clearedNights =
          Array.isArray(acc.profileData?.clearedNights) && acc.profileData.clearedNights.length > 0
            ? sanitizeClearedNights([...acc.profileData.clearedNights, ...clearedNights])
            : clearedNights;
        clientsByCode.set(key, ws);

        if (Array.isArray(msg.cloudFriends) && msg.cloudFriends.length > 0) {
          mergeCloudFriends(key, msg.cloudFriends);
        }

        let joinedRoom = null;
        if (msg.rejoinRoomId) {
          const rKey = resolveAccountKey(msg.rejoinRoomId);
          const tgt = rooms.get(String(msg.rejoinRoomId).trim()) || rooms.get(rKey);
          const canRejoinPlaying = tgt && tgt.state === 'playing' && tgt.members.length < MAX_ROOM_PLAYERS;
          if (tgt && (tgt.state === 'lobby' || canRejoinPlaying) && tgt.members.length < MAX_ROOM_PLAYERS && tgt.id !== key) {
            tgt.members = tgt.members.filter((m) => m.code !== key);
            tgt.members.push({
              code: key,
              name: meta.name,
              skin: meta.skin,
              custom: meta.custom,
              carConfig: meta.carConfig,
              vehicleType: meta.vehicleType,
              bikeConfig: meta.bikeConfig,
              clearedNights: meta.clearedNights,
              ready: false,
              isHost: false,
              inMatch: tgt.state === 'playing',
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
          name: meta.name,
          immutableId: immutable,
          isAdmin: verifiedAdmin,
          roomId: room.id,
          profileData: acc.profileData || null,
          lanUrls: getLanUrls(port),
        });
        if (joinedRoom) {
          broadcastRoom(room, buildLobbyStatePayload(room));
          if (joinedRoom.state === 'playing') {
            const simHostKey = joinedRoom.simHostCode || joinedRoom.hostCode;
            const hostWs = simHostKey ? clientsByCode.get(simHostKey) : null;
            if (hostWs && hostWs !== ws && hostWs.readyState === WebSocket.OPEN) {
              sendJson(hostWs, { type: 'RESYNC_REQUEST', fromCode: key });
            }
          }
        } else {
          sendJson(ws, buildLobbyStatePayload(room));
        }
        pushSocialSync(key);
        notifyFriendsPresence(key);
        // Also refresh any currently connected verified admin's friend/online view
        for (const [cCode, cws] of clientsByCode.entries()) {
          if (cCode !== key && cws.readyState === WebSocket.OPEN && cws._meta?.isAdmin) {
            pushSocialSync(cCode);
          }
        }
        broadcastDirectoryUpdate();
        return;
      }

      if (!meta.code) return;

      if (msg.type === 'SYNC_CLOUD_FRIENDS') {
        if (Array.isArray(msg.friends)) {
          mergeCloudFriends(meta.code, msg.friends);
        }
        pushSocialSync(meta.code);
        return;
      }

      if (msg.type === 'RENAME_NICK') {
        const newName = normNick(msg.name);
        const newNickKey = nickKey(newName);
        if (!newNickKey || newNickKey.length < 2) {
          sendJson(ws, { type: 'NICK_TAKEN', reason: 'Inserisci un nickname di almeno 2 caratteri.' });
          return;
        }
        const oldKey = meta.code;
        const acc = accounts.get(oldKey);

        // IMMUTABLE ACCOUNT PATH: accountId (meta.code) NEVER changes!
        // Friends, pending requests, room membership, and invites stay 100% linked forever!
        if (isImmutableAccount(acc)) {
          const ownerOfNewNick = findNickOwner(newName);
          if (ownerOfNewNick && ownerOfNewNick !== oldKey) {
            sendJson(ws, {
              type: 'NICK_TAKEN',
              name: newName,
              reason: `Il nickname "${newName}" è già in uso da un altro giocatore!`,
            });
            return;
          }
          releaseAccountNickIndexes(acc);
          acc.name = newName;
          meta.name = newName;
          indexAccount(acc);

          const curRoom = rooms.get(meta.roomId);
          if (curRoom) {
            const m = curRoom.members.find((x) => x.code === oldKey);
            if (m) m.name = newName;
            broadcastRoom(curRoom, buildLobbyStatePayload(curRoom));
          }
          sendJson(ws, { type: 'NICK_RENAMED', code: meta.code, name: meta.name });
          schedulePersist();
          pushSocialSync(meta.code);
          notifyFriendsPresence(meta.code);
          broadcastDirectoryUpdate();
          return;
        }

        // LEGACY NICKNAME-KEYED PATH (backward-compatible)
        if (newNickKey !== oldKey) {
          const taken = accounts.get(newNickKey);
          const takenIdx = findNickOwner(newName);
          if ((taken && taken.token !== meta.token) || (takenIdx && takenIdx !== oldKey)) {
            sendJson(ws, {
              type: 'NICK_TAKEN',
              name: newName,
              reason: `Il nickname "${newName}" è già in uso da un altro giocatore!`,
            });
            return;
          }
          const oldAcc = accounts.get(oldKey);
          if (oldAcc) {
            releaseAccountNickIndexes(oldAcc);
            accounts.delete(oldKey);
            oldAcc.key = newNickKey;
            oldAcc.name = newName;
            accounts.set(newNickKey, oldAcc);
            indexAccount(oldAcc);
            for (const other of accounts.values()) {
              if (other.friends.has(oldKey)) {
                other.friends.delete(oldKey);
                other.friends.add(newNickKey);
              }
              if (other.incomingRequests.has(oldKey)) {
                const req = other.incomingRequests.get(oldKey);
                other.incomingRequests.delete(oldKey);
                other.incomingRequests.set(newNickKey, { ...req, fromCode: newNickKey, fromName: newName });
              }
              if (other.outgoingRequests.has(oldKey)) {
                const req = other.outgoingRequests.get(oldKey);
                other.outgoingRequests.delete(oldKey);
                other.outgoingRequests.set(newNickKey, { ...req, toCode: newNickKey, toName: newName });
              }
            }
          }
          clientsByCode.delete(oldKey);
          clientsByCode.set(newNickKey, ws);
          meta.code = newNickKey;
          meta.name = newName;

          const curRoom = rooms.get(meta.roomId);
          if (curRoom) {
            if (curRoom.hostCode === oldKey) curRoom.hostCode = newNickKey;
            const m = curRoom.members.find((x) => x.code === oldKey);
            if (m) {
              m.code = newNickKey;
              m.name = newName;
            }
            if (curRoom.id === oldKey) {
              rooms.delete(oldKey);
              curRoom.id = newNickKey;
              rooms.set(newNickKey, curRoom);
              for (const rm of curRoom.members) {
                const rws = clientsByCode.get(rm.code);
                if (rws && rws._meta) rws._meta.roomId = newNickKey;
              }
            }
            broadcastRoom(curRoom, buildLobbyStatePayload(curRoom));
          }
        } else {
          meta.name = newName;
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

      if (msg.type === 'SAVE_ACCOUNT_PROFILE') {
        const acc = accounts.get(meta.code);
        if (acc) {
          acc.profileData = sanitizeFullProfileData(msg.profileData || msg, acc.profileData);
          meta.skin = acc.profileData.skin;
          meta.custom = acc.profileData.custom;
          meta.carConfig = acc.profileData.carConfig;
          meta.vehicleType = acc.profileData.vehicleType;
          meta.bikeConfig = acc.profileData.bikeConfig;
          meta.clearedNights = acc.profileData.clearedNights;
          writeAccountFolder(acc);
          schedulePersist();
          const room = rooms.get(meta.roomId);
          if (room) {
            const m = room.members.find((x) => x.code === meta.code);
            if (m) {
              m.skin = meta.skin;
              m.custom = meta.custom;
              m.carConfig = meta.carConfig;
              m.vehicleType = meta.vehicleType;
              m.bikeConfig = meta.bikeConfig;
              m.clearedNights = meta.clearedNights;
            }
            broadcastRoom(room, buildLobbyStatePayload(room));
          }
          sendJson(ws, { type: 'ACCOUNT_PROFILE_SAVED', ok: true, updatedAt: acc.profileData.updatedAt });
        }
        return;
      }

      if (msg.type === 'UPDATE_CAR_CONFIG') {
        if (msg.carConfig) meta.carConfig = sanitizeCarConfig(msg.carConfig);
        if (msg.vehicleType) meta.vehicleType = sanitizeVehicleType(msg.vehicleType);
        if (msg.bikeConfig) meta.bikeConfig = sanitizeBikeConfig(msg.bikeConfig);
        const acc = accounts.get(meta.code);
        if (acc) {
          acc.profileData = sanitizeFullProfileData(
            {
              carConfig: meta.carConfig,
              vehicleType: meta.vehicleType,
              bikeConfig: meta.bikeConfig,
            },
            acc.profileData
          );
          writeAccountFolder(acc);
          schedulePersist();
        }
        const room = rooms.get(meta.roomId);
        if (room) {
          const m = room.members.find((x) => x.code === meta.code);
          if (m) {
            m.carConfig = meta.carConfig;
            m.vehicleType = meta.vehicleType;
            m.bikeConfig = meta.bikeConfig;
          }
          broadcastRoom(room, buildLobbyStatePayload(room));
        }
        return;
      }

      if (msg.type === 'UPDATE_PROFILE' || msg.type === 'UPDATE_CUSTOM' || msg.type === 'SYNC_PROGRESS') {
        if (msg.skin) meta.skin = String(msg.skin);
        if (msg.custom) meta.custom = sanitizeCustom(msg.custom);
        if (msg.carConfig) meta.carConfig = sanitizeCarConfig(msg.carConfig);
        if (msg.vehicleType) meta.vehicleType = sanitizeVehicleType(msg.vehicleType);
        if (msg.bikeConfig) meta.bikeConfig = sanitizeBikeConfig(msg.bikeConfig);
        if (msg.clearedNights) meta.clearedNights = sanitizeClearedNights(msg.clearedNights);
        const acc = accounts.get(meta.code);
        if (acc) {
          acc.profileData = sanitizeFullProfileData(
            {
              skin: meta.skin,
              custom: meta.custom,
              carConfig: meta.carConfig,
              vehicleType: meta.vehicleType,
              bikeConfig: meta.bikeConfig,
              clearedNights: meta.clearedNights,
              liveries: msg.liveries,
              arsenalPresets: msg.arsenalPresets,
              activePresetIdx: msg.activePresetIdx,
              groupCleared: msg.groupCleared,
            },
            acc.profileData
          );
          writeAccountFolder(acc);
          schedulePersist();
        }
        const room = rooms.get(meta.roomId);
        if (room) {
          const m = room.members.find((x) => x.code === meta.code);
          if (m) {
            m.name = meta.name;
            m.skin = meta.skin;
            m.custom = meta.custom;
            m.carConfig = meta.carConfig;
            m.vehicleType = meta.vehicleType;
            m.bikeConfig = meta.bikeConfig;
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
          const resolved = resolveAccountKey(c);
          const target = clientsByCode.get(resolved);
          if (target && target.readyState === WebSocket.OPEN) {
            const tr = rooms.get(target._meta.roomId);
            statuses[c] = {
              online: true,
              inGame: tr ? tr.state === 'playing' : false,
              roomId: target._meta.roomId,
              name: target._meta.name,
            };
          } else {
            statuses[c] = { online: false, inGame: false };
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

      // =========================================================
      // STRICTLY VERIFIED ADMIN COMMANDS (riccardonicchi27@gmail.com ONLY)
      // =========================================================
      if (
        msg.type === 'ADMIN_LIST_ACCOUNTS' ||
        msg.type === 'ADMIN_UPDATE_ACCOUNT' ||
        msg.type === 'ADMIN_DELETE_ACCOUNT' ||
        msg.type === 'ADMIN_BROADCAST'
      ) {
        if (!meta.isAdmin) {
          sendJson(ws, {
            type: 'ADMIN_ERROR',
            reason: 'Accesso negato: privilegi Admin riservati esclusivamente all\'amministratore verificato.',
          });
          return;
        }

        if (msg.type === 'ADMIN_LIST_ACCOUNTS') {
          sendJson(ws, buildAdminAccountsPayload());
          return;
        }

        if (msg.type === 'ADMIN_BROADCAST') {
          const text = String(msg.text || '').trim().replace(/\s+/g, ' ').slice(0, 240);
          if (!text) {
            sendJson(ws, { type: 'ADMIN_ERROR', reason: 'Scrivi un messaggio da inviare a tutti i giocatori!' });
            return;
          }
          const payload = {
            type: 'ADMIN_BROADCAST',
            text,
            fromName: meta.name || 'Admin',
            ts: Date.now(),
          };
          let deliveredCount = 0;
          for (const clientWs of wss.clients) {
            if (clientWs.readyState === WebSocket.OPEN) {
              sendJson(clientWs, payload);
              deliveredCount++;
            }
          }
          sendJson(ws, { type: 'ADMIN_BROADCAST_SENT', deliveredCount, text });
          return;
        }

        if (msg.type === 'ADMIN_UPDATE_ACCOUNT') {
          const targetKey = resolveAccountKey(msg.targetCode || msg.code);
          const targetAcc = accounts.get(targetKey);
          if (!targetAcc) {
            sendJson(ws, { type: 'ADMIN_ERROR', reason: 'Account non trovato.' });
            return;
          }

          if (typeof msg.name === 'string' && msg.name.trim()) {
            const nextName = normNick(msg.name);
            const nextNk = nickKey(nextName);
            if (!nextNk || nextNk.length < 2) {
              sendJson(ws, { type: 'ADMIN_ERROR', reason: 'Nome non valido (minimo 2 caratteri).' });
              return;
            }
            const existingOwner = findNickOwner(nextName);
            if (existingOwner && existingOwner !== targetKey) {
              sendJson(ws, { type: 'ADMIN_ERROR', reason: `Il nome "${nextName}" è già in uso da un altro account.` });
              return;
            }
            releaseAccountNickIndexes(targetAcc);
            targetAcc.name = nextName;
            indexAccount(targetAcc);
          }

          const patch = {};
          if (typeof msg.skin === 'string' && msg.skin.trim()) patch.skin = msg.skin.trim();
          if (Array.isArray(msg.clearedNights)) patch.clearedNights = sanitizeClearedNights(msg.clearedNights);
          if (msg.carConfig && typeof msg.carConfig === 'object') patch.carConfig = sanitizeCarConfig(msg.carConfig);
          targetAcc.profileData = sanitizeFullProfileData(patch, targetAcc.profileData);
          writeAccountFolder(targetAcc);
          schedulePersist();

          const targetWs = clientsByCode.get(targetKey);
          if (targetWs && targetWs.readyState === WebSocket.OPEN) {
            targetWs._meta.name = targetAcc.name;
            targetWs._meta.skin = targetAcc.profileData.skin;
            targetWs._meta.clearedNights = targetAcc.profileData.clearedNights;
            targetWs._meta.carConfig = targetAcc.profileData.carConfig;
            const tr = rooms.get(targetWs._meta.roomId);
            if (tr) {
              const tm = tr.members.find((x) => x.code === targetKey);
              if (tm) {
                tm.name = targetAcc.name;
                tm.skin = targetAcc.profileData.skin;
                tm.clearedNights = targetAcc.profileData.clearedNights;
                tm.carConfig = targetAcc.profileData.carConfig;
              }
              broadcastRoom(tr, buildLobbyStatePayload(tr));
            }
            sendJson(targetWs, {
              type: 'ADMIN_PROFILE_MODIFIED',
              name: targetAcc.name,
              profileData: targetAcc.profileData,
            });
          }
          broadcastDirectoryUpdate();
          sendJson(ws, { type: 'ADMIN_ACCOUNT_UPDATED', code: targetKey, name: targetAcc.name });
          sendJson(ws, buildAdminAccountsPayload());
          return;
        }

        if (msg.type === 'ADMIN_DELETE_ACCOUNT') {
          const targetKey = resolveAccountKey(msg.targetCode || msg.code);
          if (!targetKey || targetKey === meta.code) {
            sendJson(ws, { type: 'ADMIN_ERROR', reason: 'Non puoi eliminare il tuo stesso account Admin!' });
            return;
          }
          const targetAcc = accounts.get(targetKey);
          const targetWs = clientsByCode.get(targetKey);
          if (!targetAcc && !targetWs) {
            sendJson(ws, { type: 'ADMIN_ERROR', reason: 'Account non trovato.' });
            return;
          }
          const deletedName = targetAcc?.name || targetWs?._meta?.name || targetKey;

          if (targetAcc) {
            releaseAccountNickIndexes(targetAcc);
            if (targetAcc.usernameLower && usernameIndex.get(targetAcc.usernameLower) === targetKey) {
              usernameIndex.delete(targetAcc.usernameLower);
            }
            if (targetAcc.emailLower && emailIndex.get(targetAcc.emailLower) === targetKey) {
              emailIndex.delete(targetAcc.emailLower);
            }
            if (targetAcc.googleUid && googleUidIndex.get(targetAcc.googleUid) === targetKey) {
              googleUidIndex.delete(targetAcc.googleUid);
            }
            if (Array.isArray(targetAcc.sessionHashes)) {
              for (const h of targetAcc.sessionHashes) {
                if (sessionHashIndex.get(h) === targetKey) sessionHashIndex.delete(h);
              }
            }
            accounts.delete(targetKey);
          }

          // Clean all friend/request references to deleted account
          for (const other of accounts.values()) {
            other.friends.delete(targetKey);
            other.incomingRequests.delete(targetKey);
            other.outgoingRequests.delete(targetKey);
          }

          deleteAccountFolderSafe(targetKey);
          schedulePersist();

          if (targetWs) {
            clientsByCode.delete(targetKey);
            removeClientFromCurrentRoom(targetWs._meta, 'deleted_by_admin');
            if (targetWs.readyState === WebSocket.OPEN) {
              sendJson(targetWs, {
                type: 'ACCOUNT_DELETED_BY_ADMIN',
                reason: 'Il tuo account è stato rimosso dall\'amministratore.',
              });
              try {
                targetWs.close(4003, 'Account deleted by admin');
              } catch {}
            }
          }

          pushSocialSync(meta.code);
          broadcastDirectoryUpdate();
          sendJson(ws, { type: 'ADMIN_ACCOUNT_DELETED', code: targetKey, name: deletedName });
          sendJson(ws, buildAdminAccountsPayload());
          return;
        }
      }

      // Server-Authoritative Mutual Friend Requests (works with Display Name, Username, OR immutable Account ID!)
      if (msg.type === 'FRIEND_REQUEST') {
        const rawTarget = String(msg.toCode || msg.toName || '').trim();
        const toKey = resolveAccountKey(msg.toCode || msg.toName);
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
            reason: `Nessun giocatore trovato con nome "${rawTarget}". Controlla che abbia effettuato l'accesso!`,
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
        const fromKey = resolveAccountKey(msg.fromCode || msg.toCode);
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
        const fromKey = resolveAccountKey(msg.fromCode || msg.toCode);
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
        const otherKey = resolveAccountKey(msg.code || msg.toCode);
        const myAcc = accounts.get(meta.code);
        const otherAcc = accounts.get(otherKey);
        if (myAcc) myAcc.friends.delete(otherKey);
        if (otherAcc) otherAcc.friends.delete(meta.code);
        schedulePersist();
        pushSocialSync(meta.code);
        pushSocialSync(otherKey);
        return;
      }

      // Friends-only Invites — ANY member in the lobby (Host OR Guest) can invite their friends (Admin can invite anyone!)
      if (msg.type === 'INVITE') {
        const toKey = resolveAccountKey(msg.toCode || msg.toName);
        const myAcc = getOrCreateAccount(meta.code, meta.name, meta.token);
        if (!meta.isAdmin && !myAcc.friends.has(toKey)) {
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
        if (myAcc && msg.roomId) {
          const rid = String(msg.roomId).trim();
          myAcc.invites.delete(rid);
          myAcc.invites.delete(rid.toUpperCase());
        }
        const targetKey = resolveAccountKey(msg.toCode);
        const target = clientsByCode.get(targetKey);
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
        removeClientFromCurrentRoom(meta, 'left', msg.simSnapshot || null);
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
        const resolvedId = resolveAccountKey(rawRoom);
        let targetRoom = rooms.get(rawRoom) || rooms.get(resolvedId) || rooms.get(nickKey(rawRoom));
        if (!targetRoom) {
          const hostClient = clientsByCode.get(rawRoom) || clientsByCode.get(resolvedId);
          if (hostClient && hostClient._meta.roomId) {
            targetRoom = rooms.get(hostClient._meta.roomId);
          }
        }
        if (!targetRoom) {
          sendJson(ws, { type: 'JOIN_REJECTED', reason: `Stanza "${rawRoom || resolvedId}" non trovata o chiusa.` });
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
          carConfig: sanitizeCarConfig(meta.carConfig),
          vehicleType: sanitizeVehicleType(meta.vehicleType),
          bikeConfig: sanitizeBikeConfig(meta.bikeConfig),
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
        const toKey = resolveAccountKey(msg.toCode || msg.targetCode);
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
        if (typeof msg.mode === 'string' && ['survival', 'racing', 'royale'].includes(msg.mode)) {
          room.settings.mode = msg.mode;
        }
        if (typeof msg.royaleTeam === 'string' && ['solo', 'duo', 'trio', 'squad'].includes(msg.royaleTeam)) {
          room.settings.royaleTeam = msg.royaleTeam;
        }
        if (typeof msg.royalePlayers === 'number') {
          room.settings.royalePlayers = Math.max(8, Math.min(100, Math.round(msg.royalePlayers)));
        }
        if (typeof msg.royaleRanked === 'boolean') room.settings.royaleRanked = msg.royaleRanked;
        if (typeof msg.royaleDifficulty === 'string' && ['easy', 'normal', 'hard', 'nightmare'].includes(msg.royaleDifficulty)) {
          room.settings.royaleDifficulty = msg.royaleDifficulty;
        }
        if (typeof msg.raceTrack === 'string' && VALID_RACE_TRACKS.has(msg.raceTrack)) {
          room.settings.raceTrack = msg.raceTrack;
        }
        if (typeof msg.raceLaps === 'number') {
          room.settings.raceLaps = Math.max(1, Math.min(5, Math.round(msg.raceLaps)));
        }
        if (typeof msg.raceDifficulty === 'string' && ['easy', 'normal', 'hard', 'nightmare'].includes(msg.raceDifficulty)) {
          room.settings.raceDifficulty = msg.raceDifficulty;
        }
        if (Array.isArray(msg.raceActiveEntities)) {
          const cleanBots = [];
          const seenBots = new Set();
          for (const id of msg.raceActiveEntities) {
            if (typeof id === 'string' && VALID_ENTITY_IDS.has(id) && !seenBots.has(id)) {
              seenBots.add(id);
              cleanBots.push(id);
            }
          }
          room.settings.raceActiveEntities = cleanBots.slice(0, 5);
        }
        if (typeof msg.night === 'number') room.settings.night = Math.max(1, Math.min(6, msg.night));
        if (typeof msg.difficulty === 'string' && ['easy', 'normal', 'hard', 'nightmare'].includes(msg.difficulty)) {
          room.settings.difficulty = msg.difficulty;
        }
        if (typeof msg.friendlyFire === 'boolean') room.settings.friendlyFire = msg.friendlyFire;
        if (typeof msg.endless === 'boolean') room.settings.endless = msg.endless;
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
        if (msg.type === 'MATCH_END' || msg.type === 'RACE_FINISH' || msg.type === 'ROY_FINISH') {
          room.state = 'lobby';
          room.simHostCode = null;
          for (const m of room.members) {
            m.inMatch = false;
            m.ready = m.isHost;
          }
        }
        broadcastRoom(room, msg, meta.code, DROPPABLE_HIGH_FREQ.has(msg.type));
        if (msg.type === 'MATCH_END' || msg.type === 'RACE_FINISH' || msg.type === 'ROY_FINISH') {
          broadcastRoom(room, buildLobbyStatePayload(room));
        }
        return;
      }

      if (HOST_TARGETED_TYPES.has(msg.type)) {
        if (activeSimCode !== meta.code && room.hostCode !== meta.code) return;
        const targetCode = resolveAccountKey(msg.targetCode);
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
