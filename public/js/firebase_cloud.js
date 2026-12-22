// =========================================================
// FIVE NIGHTS AT CALVANICO — FIREBASE AUTH & ULTRA-LEAN CLOUD SOCIAL
// Zero-build CDN ESM modular SDK with strict quota optimization:
// - ZERO onSnapshot listeners (real-time presence/invites run over WebSocket!)
// - Debounced & dirty-checked profile saves (no-op writes skipped!)
// - Hard-deletes on declined requests, removed friends, and old nicknames
//   so Firestore storage NEVER grows unboundedly.
// =========================================================

import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAuth,
  GoogleAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';

export const ADMIN_EMAIL = 'riccardonicchi27@gmail.com';
export function isCloudAdminEmail(email) {
  return String(email || '').trim().toLowerCase() === ADMIN_EMAIL;
}

// ---------------------------------------------------------------------------
// Firestore budget. The free plan counts every document read and written per day, shared by all
// players, so: friends and invites are followed live (a document is paid only when it changes),
// presence is one small write every few minutes, and profile changes are grouped into one write.
// ---------------------------------------------------------------------------
export const PRESENCE_BEAT_MS = 5 * 60 * 1000;
const PRESENCE_STALE_MS = 2 * PRESENCE_BEAT_MS + 60 * 1000; // one missed beat is tolerated
const SAVE_QUIET_MS = 15 * 1000; // a save starts when nothing has changed for this long...
const SAVE_MAX_WAIT_MS = 60 * 1000; // ...or at the latest after this long
const USER_SEEN_MS = 6 * 60 * 60 * 1000; // "last seen" on the private profile (admin list only)
const NICK_CHECK_MS = 7 * 24 * 60 * 60 * 1000;
function isPresenceOnline(isOnlineFlag, lastOnlineMs) {
  if (!isOnlineFlag) return false;
  const ts = typeof lastOnlineMs === 'number' ? lastOnlineMs : (lastOnlineMs?.toMillis ? lastOnlineMs.toMillis() : 0);
  if (!ts) return false;
  return Date.now() - ts < PRESENCE_STALE_MS;
}

export const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
});

let app = null;
let auth = null;
let db = null;
let googleProvider = null;
let initialized = false;
let initPromise = null;
let configAvailable = false;

// In-memory quota caches (prevents redundant Firestore reads on UI re-opens!)
const publicProfileCache = new Map(); // uid -> { data, fetchedAt }
// How long a friend's card stays valid: short for who is around, long for who has not played in days
function publicCardTtl(card, fresh) {
  const away = Date.now() - (card?.lastOnline || 0);
  if (away < 60 * 60 * 1000) return fresh ? 60 * 1000 : PRESENCE_BEAT_MS;
  if (away < 24 * 60 * 60 * 1000) return fresh ? 2 * 60 * 1000 : 10 * 60 * 1000;
  return fresh ? 5 * 60 * 1000 : 30 * 60 * 1000;
}
let socialGraphCache = { uid: null, data: null, fetchedAt: 0 };
const SOCIAL_CACHE_TTL_MS = 20 * 1000; // 20 seconds

let saveDebounceTimer = null;
let dirtySince = 0;
let pendingSaveUid = null;
let pendingSaveProfile = null;
let lastSavedFingerprint = '';
// The account whose cloud copy has really been read in this session. Until then nothing is
// written: a login on a bad connection must not replace saved progress with an empty profile.
let cloudLoadedUid = '';
let lateCloudHandler = null;
export function onLateCloudProfile(fn) {
  lateCloudHandler = fn;
}

// =========================================================
// VALIDATION SYNCHRONICITY (Matches firebase-blueprint.json & firestore.rules)
// =========================================================
export function sanitizeDisplayName(raw, fallback = 'Operatore') {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9 _\-.]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 16);
  if (cleaned.length >= 2) return cleaned;
  return String(fallback || 'Operatore').slice(0, 16);
}

export function tryNickSlug(displayName) {
  const slug = String(displayName || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  return slug.length >= 2 ? slug : '';
}

export function toNickSlug(displayName) {
  const slug = tryNickSlug(displayName);
  if (slug.length >= 2) return slug;
  return `op_${Math.floor(1000 + Math.random() * 9000)}`;
}

function isValidStoredSlug(slug) {
  return typeof slug === 'string' && slug.length >= 2 && slug.length <= 24 && /^[a-z0-9_\-]+$/.test(slug);
}

function sanitizeShortId(val, fallback, maxLen = 24) {
  const cleaned = String(val || fallback || 'default')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, maxLen);
  return cleaned.length >= 1 ? cleaned : fallback;
}

function sanitizeCarVal(val, fallback) {
  const cleaned = String(val || fallback || 'default')
    .replace(/[^a-zA-Z0-9_\-]/g, '')
    .slice(0, 32);
  return cleaned.length >= 1 ? cleaned : fallback;
}

function sanitizeNights(arr) {
  if (!Array.isArray(arr)) return [];
  const set = new Set();
  for (const n of arr) {
    const v = parseInt(n, 10);
    if (v >= 1 && v <= 6) set.add(v);
  }
  return Array.from(set).sort((a, b) => a - b).slice(0, 6);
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
    out.preferredRaceTrack = sanitizeShortId(raw.preferredRaceTrack, 'calvanico_gp', 32);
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

function sanitizeVehicleType(v) {
  return v === 'bike' ? 'bike' : 'car';
}

function sanitizeBikeConfig(raw) {
  if (!raw || typeof raw !== 'object') return undefined;
  return {
    paint: sanitizeCarVal(raw.paint, 'halven_teal'),
    engine: sanitizeCarVal(raw.engine, 'twin_998'),
    tires: sanitizeCarVal(raw.tires, 'sport_street'),
    suspension: sanitizeCarVal(raw.suspension, 'street_ohlins'),
    exhaust: sanitizeCarVal(raw.exhaust, 'titanium_twin'),
  };
}

// Whole JSON or nothing: a text cut at the limit would come back unreadable and lose everything in it
function sanitizeBoundedJsonString(val, maxLen) {
  try {
    const str = typeof val === 'string' ? val.trim() : val && typeof val === 'object' ? JSON.stringify(val) : '';
    if (!str) return undefined;
    if (str.length > maxLen) {
      console.warn(`[FirebaseCloud] setting too long, not saved online (${str.length}/${maxLen})`);
      return undefined;
    }
    JSON.parse(str);
    return str;
  } catch {
    return undefined;
  }
}

// Wardrobe & extended cloud settings fields.
// If an older ruleset ever rejects extended fields, retry once with legacy-compatible payload.
const EXTENDED_PROFILE_FIELDS = [
  'pants',
  'shoes',
  'jacket',
  'endlessRecordsJson',
  'lobbyMusic',
  'userSettings',
  'vehicleType',
  'bikeConfig',
  'uiStudioJson',
  'hudConfigJson',
  'radioPrefsJson',
  'spotifyPrefsJson',
  'royaleJson',
  'extrasJson',
];
// The refusal is remembered for one minute only: as soon as new rules are published, everything is
// sent again without waiting for a reload.
const LEGACY_RETRY_MS = 60000;
let cloudRulesLegacyUntil = 0;
let partialSaveTimer = null;
const isRulesLegacy = () => Date.now() < cloudRulesLegacyUntil;
function isPermissionDenied(err) {
  const code = String(err?.code || '');
  return code === 'permission-denied' || code === 'firestore/permission-denied' || /permission/i.test(String(err?.message || ''));
}
function toLegacyProfilePayload(payload) {
  const out = { ...payload };
  for (const k of EXTENDED_PROFILE_FIELDS) delete out[k];
  if (Array.isArray(out.clearedNights)) out.clearedNights = out.clearedNights.filter((n) => n >= 1 && n <= 5);
  return out;
}
// Last resort: only what the rules require, so that an account can always be created
const CORE_PROFILE_FIELDS = [
  'uid', 'displayName', 'nickSlug', 'skin', 'hat', 'glasses', 'back', 'aura', 'color',
  'liveryW1', 'liveryW2', 'liveryUtil', 'liveryItem', 'activePresetIdx', 'clearedNights',
  'createdAt', 'updatedAt', 'lastOnline', 'isOnline',
];
function toCoreProfilePayload(payload) {
  const legacy = toLegacyProfilePayload(payload);
  return Object.fromEntries(CORE_PROFILE_FIELDS.filter((k) => k in legacy).map((k) => [k, legacy[k]]));
}

export function makePairId(uidA, uidB) {
  const a = String(uidA || '').trim();
  const b = String(uidB || '').trim();
  return a < b ? `${a}__${b}` : `${b}__${a}`;
}

// Technical details go to the console only: never the account's email or id on screen
export function handleFirestoreError(error, operationType, path) {
  const code = String(error?.code || '').replace(/^firestore\//, '');
  console.error('Firestore Error:', operationType, String(path || '').split('/')[0], code, error?.message || error);
  const friendly = isPermissionDenied(error)
    ? 'Il cloud ha rifiutato il salvataggio: le regole di Firebase vanno aggiornate.'
    : code === 'unavailable'
      ? 'Il cloud non risponde. Controlla la connessione e riprova.'
      : 'Il cloud ha avuto un problema. Riprova tra un attimo.';
  const out = new Error(friendly);
  out.code = code;
  throw out;
}

export function isFirebaseReady() {
  return initialized && configAvailable && Boolean(auth && db);
}

export function getFirebaseAuth() {
  return auth;
}

export async function getCurrentFirebaseIdToken(forceRefresh = false) {
  if (!auth?.currentUser) return '';
  try {
    return await auth.currentUser.getIdToken(!!forceRefresh);
  } catch {
    return '';
  }
}

async function fetchFirebaseConfigJson() {
  const candidates = ['./firebase-applet-config.json', '/firebase-applet-config.json'];
  for (const url of candidates) {
    try {
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) continue;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct && !ct.includes('json') && !ct.includes('text/plain')) continue;
      const cfg = await res.json();
      if (cfg && cfg.apiKey && cfg.projectId && cfg.firestoreDatabaseId) {
        return cfg;
      }
    } catch {}
  }
  return null;
}

let initialAuthSettled = false;
let initialAuthPromise = null;
let resolveInitialAuth = null;

function ensureInitialAuthPromise() {
  if (!initialAuthPromise) {
    initialAuthPromise = new Promise((resolve) => {
      resolveInitialAuth = (u) => {
        if (!initialAuthSettled) {
          initialAuthSettled = true;
          resolve(u || null);
        }
      };
    });
  }
  return initialAuthPromise;
}

export async function waitForInitialFirebaseAuth(timeoutMs = 2200) {
  if (initialAuthSettled) return auth?.currentUser || null;
  const p = ensureInitialAuthPromise();
  if (!timeoutMs || timeoutMs <= 0) return p;
  return Promise.race([
    p,
    new Promise((resolve) => setTimeout(() => resolve(auth?.currentUser || null), timeoutMs)),
  ]);
}

export async function reloadCurrentFirebaseUser() {
  const u = auth?.currentUser;
  if (!u) return null;
  try {
    await u.reload();
  } catch {}
  return auth?.currentUser || u;
}

// The steps of one login ask for the same document two or three times: one read is enough
let recentUserSnap = null; // { uid, at, snap: Promise }
function readUserDoc(uid) {
  if (recentUserSnap?.uid === uid && Date.now() - recentUserSnap.at < 8000) return recentUserSnap.snap;
  const mine = { uid, at: Date.now(), snap: getDoc(doc(db, 'users', uid)) };
  recentUserSnap = mine;
  mine.snap.then(
    (s) => !s.exists() && recentUserSnap === mine && (recentUserSnap = null),
    () => recentUserSnap === mine && (recentUserSnap = null)
  );
  return mine.snap;
}

export async function checkCloudUserProfileExists(uid) {
  try {
    if (!uid) return { exists: false, displayName: '' };
    if (!isFirebaseReady()) await initFirebaseCloud();
    if (!db) return { exists: false, displayName: '' };
    const snap = await readUserDoc(String(uid));
    if (!snap.exists()) return { exists: false, displayName: '' };
    const data = snap.data() || {};
    return {
      exists: true,
      displayName: typeof data.displayName === 'string' ? data.displayName : '',
    };
  } catch {
    return { exists: false, displayName: '' };
  }
}

export async function initFirebaseCloud(onAuthChange) {
  ensureInitialAuthPromise();
  if (initPromise) {
    const ready = await initPromise;
    if (ready && auth && typeof onAuthChange === 'function') {
      onAuthStateChanged(auth, (u) => {
        resolveInitialAuth?.(u);
        onAuthChange(u);
      });
    }
    return ready;
  }

  initPromise = (async () => {
    try {
      const cfg = await fetchFirebaseConfigJson();
      if (!cfg) {
        initPromise = null;
        resolveInitialAuth?.(null);
        return false;
      }

      app = getApps().length ? getApp() : initializeApp(cfg);
      auth = getAuth(app);
      try {
        await setPersistence(auth, browserLocalPersistence);
      } catch {}
      // CRITICAL: Always pass cfg.firestoreDatabaseId (never rely on '(default)')
      db = getFirestore(app, cfg.firestoreDatabaseId);
      googleProvider = new GoogleAuthProvider();
      googleProvider.setCustomParameters({ prompt: 'select_account' });
      initialized = true;
      configAvailable = true;

      if (typeof window !== 'undefined') {
      }
      onAuthStateChanged(auth, (u) => {
        resolveInitialAuth?.(u);
        if (typeof onAuthChange === 'function') {
          onAuthChange(u);
        }
      });
      return true;
    } catch (err) {
      initPromise = null;
      resolveInitialAuth?.(null);
      console.warn('[FirebaseCloud] Config unavailable, continuing with server auth:', err?.message || err);
      return false;
    }
  })();

  return initPromise;
}

export async function signInWithGoogleAccount() {
  if (!isFirebaseReady()) {
    await initFirebaseCloud();
  }
  if (!auth || !googleProvider) {
    throw new Error('Configurazione Firebase Google non trovata su questo host.');
  }
  const cred = await signInWithPopup(auth, googleProvider);
  try {
    await cred.user.reload();
  } catch {}
  return auth.currentUser || cred.user;
}

export async function signOutGoogleAccount() {
  // Last change and "offline" together. Without an answer the change stays in the local copy and
  // is sent at the next login: leaving the account never hangs on a dead connection.
  const uid = auth?.currentUser?.uid;
  if (uid) {
    const last = [updateCloudPresence(uid, false)];
    if (pendingSaveProfile && pendingSaveUid === uid) last.push(flushCloudProfileSave(uid, pendingSaveProfile));
    else if (saveRunning) last.push(saveRunning);
    await Promise.race([Promise.allSettled(last), new Promise((r) => setTimeout(r, 3000))]);
  }
  if (saveDebounceTimer) {
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
  }
  pendingSaveUid = null;
  pendingSaveProfile = null;
  stopLiveSocial();
  recentUserSnap = null;
  saveAgain = null;
  saveRunning = null; // a write that never got its answer must not hold back the next account
  presenceBusy = false;
  lastPresence = { uid: '', online: null, at: 0 };
  markSaved(null);
  clearTimeout(partialSaveTimer);
  cloudRulesLegacyUntil = 0;
  cloudLoadedUid = '';
  socialGraphCache = { uid: null, data: null, fetchedAt: 0 };
  publicProfileCache.clear();
  if (auth) {
    await signOut(auth);
  }
}

export function currentFirebaseUserHasPasswordProvider() {
  const u = auth?.currentUser;
  if (!u || !Array.isArray(u.providerData)) return false;
  return u.providerData.some((p) => p && p.providerId === 'password');
}

/**
 * Links an Email+Password credential onto the currently signed-in Firebase Google user
 * (or updates their Firebase password if already linked) so Firebase Password Reset emails
 * and direct Email+Password logins share the exact same Firebase UID!
 */
export async function linkFirebasePasswordToCurrentUser(email, password) {
  try {
    if (!isFirebaseReady()) await initFirebaseCloud();
    const user = auth?.currentUser;
    const cleanEmail = String(email || user?.email || '').trim().toLowerCase();
    if (!auth || !user || !cleanEmail || !password || password.length < 6) {
      return { ok: false, skipped: true };
    }
    try {
      await user.reload();
    } catch {}
    const alreadyLinked = Array.isArray(user.providerData) && user.providerData.some((p) => p?.providerId === 'password');
    if (alreadyLinked) {
      await updatePassword(user, password);
      return { ok: true, updated: true };
    }
    const cred = EmailAuthProvider.credential(cleanEmail, password);
    await linkWithCredential(user, cred);
    try {
      await user.reload();
    } catch {}
    return { ok: true, linked: true };
  } catch (err) {
    const code = String(err?.code || '');
    if (code === 'auth/provider-already-linked' || code === 'auth/email-already-in-use') {
      try {
        if (auth?.currentUser) {
          await updatePassword(auth.currentUser, password);
          return { ok: true, updated: true };
        }
      } catch {}
    }
    return { ok: false, code, reason: err?.message || '' };
  }
}

/**
 * Mirrors an Email+Password registration into Firebase Auth (non-blocking) so
 * Firebase's automated "Password dimenticata?" email works for email accounts too.
 */
export async function ensureFirebaseEmailPasswordAccount(email, password) {
  try {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@') || !password || password.length < 6) {
      return { ok: false, skipped: true };
    }
    if (!isFirebaseReady()) await initFirebaseCloud();
    if (!auth) return { ok: false, skipped: true };
    if (auth.currentUser && String(auth.currentUser.email || '').toLowerCase() === cleanEmail) {
      // same account, just created a moment ago by the first step: hand its user back too
      const linked = await linkFirebasePasswordToCurrentUser(cleanEmail, password);
      return linked.ok ? { ...linked, user: auth.currentUser } : linked;
    }
    const res = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    return { ok: true, user: res.user };
  } catch (err) {
    const code = String(err?.code || '');
    return { ok: false, code, reason: err?.message || '' };
  }
}

/**
 * Signs in with Email+Password via Firebase Auth (used after a Firebase password reset email
 * to verify the user's new password and sync it cleanly with the server).
 */
export async function signInFirebaseEmailPassword(email, password) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@') || !password) {
    return { ok: false, code: 'invalid-args' };
  }
  if (!isFirebaseReady()) await initFirebaseCloud();
  if (!auth) return { ok: false, code: 'firebase-unavailable' };
  try {
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    const idToken = await cred.user.getIdToken(true);
    return { ok: true, user: cred.user, idToken };
  } catch (err) {
    return { ok: false, code: String(err?.code || ''), reason: err?.message || '' };
  }
}

/**
 * Sends Firebase Auth's built-in automated Password Reset Email directly to the user's inbox!
 */
export async function sendFirebasePasswordReset(rawEmail) {
  const cleanEmail = String(rawEmail || '').trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
    throw new Error('Inserisci un indirizzo email valido (es. nome@gmail.com).');
  }
  if (!isFirebaseReady()) {
    await initFirebaseCloud();
  }
  if (!auth) {
    throw new Error('Servizio Firebase non disponibile su questo host.');
  }
  try {
    auth.languageCode = 'it';
    await sendPasswordResetEmail(auth, cleanEmail);
    return { ok: true, email: cleanEmail };
  } catch (err) {
    const code = String(err?.code || '');
    if (code === 'auth/invalid-email') {
      throw new Error('Indirizzo email non valido. Controlla di averla scritta bene.');
    }
    if (code === 'auth/too-many-requests') {
      throw new Error('Troppe richieste ravvicinate. Attendi qualche minuto prima di riprovare.');
    }
    if (code === 'auth/operation-not-allowed') {
      throw new Error('Il ripristino via email non è attivo in questo momento. Entra con «Continua con Google».');
    }
    if (code === 'auth/user-not-found') {
      throw new Error('Nessun account Firebase trovato con questa email. Controlla l\'indirizzo o accedi con Google.');
    }
    throw new Error(err?.message || 'Impossibile inviare l\'email di ripristino password.');
  }
}

// Newest groups win when somebody has played with hundreds of different teams
function groupClearedToJson(map) {
  let entries = Object.entries(map || {});
  let out = JSON.stringify(Object.fromEntries(entries));
  while (out.length > 8000 && entries.length) {
    entries = entries.slice(Math.ceil(entries.length / 10));
    out = JSON.stringify(Object.fromEntries(entries));
  }
  return out;
}

function buildCompactUserDocPayload(uid, displayName, nickSlug, localProf, includeCreatedAt = false) {
  const c = localProf?.custom || {};
  const l = localProf?.liveries || {};
  const payload = {
    uid,
    displayName: sanitizeDisplayName(displayName),
    nickSlug: toNickSlug(nickSlug || displayName),
    skin: sanitizeShortId(localProf?.skin, 'guard', 24),
    hat: sanitizeShortId(c.hat, 'default', 24),
    glasses: sanitizeShortId(c.glasses, 'none', 24),
    back: sanitizeShortId(c.back, 'none', 24),
    aura: sanitizeShortId(c.aura, 'none', 24),
    color: sanitizeShortId(c.color, 'default', 24),
    pants: sanitizeShortId(c.pants, 'default', 24),
    shoes: sanitizeShortId(c.shoes, 'default', 24),
    jacket: sanitizeShortId(c.jacket, 'none', 24),
    liveryW1: sanitizeShortId(l.weapon1, 'default', 32),
    liveryW2: sanitizeShortId(l.weapon2, 'default', 32),
    liveryUtil: sanitizeShortId(l.utility, 'default', 32),
    liveryItem: sanitizeShortId(l.item, 'default', 32),
    activePresetIdx: Math.max(0, Math.min(2, parseInt(localProf?.activePresetIdx, 10) || 0)),
    clearedNights: sanitizeNights(localProf?.clearedNights),
    quality: ['potato', 'low', 'medium', 'high'].includes(localProf?.quality) ? localProf.quality : 'high',
    lastOnline: Date.now(),
    isOnline: true,
    updatedAt: serverTimestamp(),
  };
  if (localProf?.email) {
    payload.email = String(localProf.email).trim().toLowerCase().slice(0, 160);
  }
  if (Array.isArray(localProf?.arsenalPresets) && localProf.arsenalPresets.length > 0) {
    const presetsJson = sanitizeBoundedJsonString(localProf.arsenalPresets, 8000);
    if (presetsJson) payload.arsenalPresetsJson = presetsJson;
  }
  if (localProf?.carConfig && typeof localProf.carConfig === 'object') {
    const cc = localProf.carConfig;
    payload.carConfig = {
      paint: sanitizeCarVal(cc.paint, 'crimson'),
      wheel: sanitizeCarVal(cc.wheel, 'forged'),
      interior: sanitizeCarVal(cc.interior, 'carbon'),
      power: sanitizeCarVal(cc.power, 'gt'),
      aero: sanitizeCarVal(cc.aero, 'street'),
    };
  }
  if (localProf?.groupCleared && typeof localProf.groupCleared === 'object') {
    const groupJson = groupClearedToJson(localProf.groupCleared);
    if (groupJson) payload.groupClearedJson = groupJson;
  }
  const cleanEndless = sanitizeEndlessRecords(localProf?.endlessRecords);
  if (cleanEndless) {
    try {
      const erStr = JSON.stringify(cleanEndless).slice(0, 1020);
      payload.endlessRecordsJson = erStr;
    } catch {}
  }
  const cleanMusic = sanitizeLobbyMusic(localProf?.lobbyMusic);
  if (cleanMusic) {
    payload.lobbyMusic = cleanMusic;
  }
  const cleanSettings = sanitizeUserSettings(localProf?.userSettings);
  if (cleanSettings) {
    payload.userSettings = cleanSettings;
  }
  payload.vehicleType = sanitizeVehicleType(localProf?.vehicleType);
  const cleanBike = sanitizeBikeConfig(localProf?.bikeConfig);
  if (cleanBike) {
    payload.bikeConfig = cleanBike;
  }
  const cleanUiStudio = sanitizeBoundedJsonString(localProf?.uiStudioJson, 8000);
  if (cleanUiStudio) payload.uiStudioJson = cleanUiStudio;
  const cleanHudCfg = sanitizeBoundedJsonString(localProf?.hudConfigJson, 8000);
  if (cleanHudCfg) payload.hudConfigJson = cleanHudCfg;
  const cleanRadioPrefs = sanitizeBoundedJsonString(localProf?.radioPrefsJson, 1000);
  if (cleanRadioPrefs) payload.radioPrefsJson = cleanRadioPrefs;
  const cleanRoyale = sanitizeBoundedJsonString(localProf?.royaleJson, 2000);
  if (cleanRoyale) payload.royaleJson = cleanRoyale;
  const cleanExtras = sanitizeBoundedJsonString(localProf?.extrasJson, 32000);
  if (cleanExtras) payload.extrasJson = cleanExtras;
  const cleanSpotifyPrefs = sanitizeBoundedJsonString(localProf?.spotifyPrefsJson, 1000);
  if (cleanSpotifyPrefs) payload.spotifyPrefsJson = cleanSpotifyPrefs;
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function hydrateCloudUserDoc(uid, d) {
  const updatedAtMs = d?.updatedAt?.toMillis ? d.updatedAt.toMillis() : (typeof d?.lastOnline === 'number' ? d.lastOnline : Date.now());
  return {
    uid,
    displayName: d.displayName,
    nickSlug: d.nickSlug,
    skin: d.skin || 'guard',
    custom: {
      hat: d.hat || 'default',
      glasses: d.glasses || 'none',
      back: d.back || 'none',
      aura: d.aura || 'none',
      color: d.color || 'default',
      ...(d.pants ? { pants: d.pants } : {}),
      ...(d.shoes ? { shoes: d.shoes } : {}),
      ...(d.jacket ? { jacket: d.jacket } : {}),
    },
    liveries: {
      weapon1: d.liveryW1 || 'default',
      weapon2: d.liveryW2 || 'default',
      utility: d.liveryUtil || 'default',
      item: d.liveryItem || 'default',
    },
    activePresetIdx: typeof d.activePresetIdx === 'number' ? d.activePresetIdx : 0,
    clearedNights: sanitizeNights(d.clearedNights),
    quality: ['potato', 'low', 'medium', 'high'].includes(d.quality) ? d.quality : undefined,
    carConfig: d.carConfig && typeof d.carConfig === 'object' ? { ...d.carConfig } : undefined,
    arsenalPresets: (() => {
      if (typeof d.arsenalPresetsJson === 'string' && d.arsenalPresetsJson) {
        try {
          const parsed = JSON.parse(d.arsenalPresetsJson);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        } catch {}
      }
      return undefined;
    })(),
    groupCleared: (() => {
      if (typeof d.groupClearedJson === 'string' && d.groupClearedJson) {
        try {
          const parsed = JSON.parse(d.groupClearedJson);
          if (parsed && typeof parsed === 'object') return parsed;
        } catch {}
      }
      return undefined;
    })(),
    endlessRecords: (() => {
      if (typeof d.endlessRecordsJson === 'string' && d.endlessRecordsJson) {
        try {
          const parsed = JSON.parse(d.endlessRecordsJson);
          return sanitizeEndlessRecords(parsed);
        } catch {}
      }
      return undefined;
    })(),
    lobbyMusic: sanitizeLobbyMusic(d.lobbyMusic),
    userSettings: sanitizeUserSettings(d.userSettings),
    vehicleType: d.vehicleType === 'bike' ? 'bike' : 'car',
    bikeConfig: d.bikeConfig && typeof d.bikeConfig === 'object' ? { ...d.bikeConfig } : undefined,
    uiStudioJson: typeof d.uiStudioJson === 'string' && d.uiStudioJson ? d.uiStudioJson : undefined,
    hudConfigJson: typeof d.hudConfigJson === 'string' && d.hudConfigJson ? d.hudConfigJson : undefined,
    radioPrefsJson: typeof d.radioPrefsJson === 'string' && d.radioPrefsJson ? d.radioPrefsJson : undefined,
    royaleJson: typeof d.royaleJson === 'string' && d.royaleJson ? d.royaleJson : undefined,
    spotifyPrefsJson: typeof d.spotifyPrefsJson === 'string' && d.spotifyPrefsJson ? d.spotifyPrefsJson : undefined,
    extrasJson: typeof d.extrasJson === 'string' && d.extrasJson ? d.extrasJson : undefined,
    adminAliases: (d.adminAliases && typeof d.adminAliases === 'object') ? { ...d.adminAliases } : {},
    updatedAtMs,
  };
}

// Things that move by themselves (current song while shuffling, playlist position, date of the last
// change) are not worth a write of their own: they travel with the next real change or on exit.
function softenLobbyMusic(m) {
  return m?.mode === 'shuffle' ? { ...m, trackId: '' } : m;
}
function softenExtras(json) {
  try {
    const { t, ...x } = JSON.parse(json || '{}');
    if (x.vp) {
      const { idx, ...vp } = JSON.parse(x.vp);
      x.vp = vp;
    }
    return JSON.stringify(x);
  } catch {
    return json;
  }
}
const softFingerprint = (p) =>
  profileFingerprint({ ...p, lobbyMusic: softenLobbyMusic(p?.lobbyMusic), extrasJson: softenExtras(p?.extrasJson) });
let lastSavedSoft = '';
let lastCommitAt = 0;
function markSaved(p) {
  lastSavedFingerprint = p ? profileFingerprint(p) : '';
  lastSavedSoft = p ? softFingerprint(p) : '';
}

function profileFingerprint(p) {
  const c = p?.custom || {};
  const l = p?.liveries || {};
  const cc = p?.carConfig || {};
  const bc = p?.bikeConfig || {};
  return JSON.stringify([
    sanitizeShortId(p?.skin, 'guard', 24),
    sanitizeShortId(c.hat, 'default', 24),
    sanitizeShortId(c.glasses, 'none', 24),
    sanitizeShortId(c.back, 'none', 24),
    sanitizeShortId(c.aura, 'none', 24),
    sanitizeShortId(c.color, 'default', 24),
    sanitizeShortId(c.pants, 'default', 24),
    sanitizeShortId(c.shoes, 'default', 24),
    sanitizeShortId(c.jacket, 'none', 24),
    sanitizeShortId(l.weapon1, 'default', 32),
    sanitizeShortId(l.weapon2, 'default', 32),
    sanitizeShortId(l.utility, 'default', 32),
    sanitizeShortId(l.item, 'default', 32),
    Math.max(0, Math.min(2, parseInt(p?.activePresetIdx, 10) || 0)),
    sanitizeNights(p?.clearedNights),
    Array.isArray(p?.arsenalPresets) ? p.arsenalPresets : null,
    cc.paint || '',
    cc.wheel || '',
    cc.interior || '',
    cc.power || '',
    cc.aero || '',
    sanitizeVehicleType(p?.vehicleType),
    bc.paint || '',
    bc.engine || '',
    bc.tires || '',
    bc.suspension || '',
    bc.exhaust || '',
    p?.quality || 'high',
    p?.groupCleared || null,
    sanitizeEndlessRecords(p?.endlessRecords) || null,
    sanitizeLobbyMusic(p?.lobbyMusic) || null,
    sanitizeUserSettings(p?.userSettings) || null,
    sanitizeBoundedJsonString(p?.uiStudioJson, 8000) || '',
    sanitizeBoundedJsonString(p?.hudConfigJson, 8000) || '',
    sanitizeBoundedJsonString(p?.radioPrefsJson, 1000) || '',
    sanitizeBoundedJsonString(p?.spotifyPrefsJson, 1000) || '',
    sanitizeBoundedJsonString(p?.royaleJson, 2000) || '',
    sanitizeBoundedJsonString(p?.extrasJson, 32000) || '',
  ]);
}

function buildNicknameCandidates(uid, preferredName) {
  const base = sanitizeDisplayName(preferredName, 'Operatore');
  const candidates = [];
  const seen = new Set();
  const pushCand = (name) => {
    const clean = sanitizeDisplayName(name, '');
    const slug = tryNickSlug(clean);
    if (!clean || !slug || seen.has(slug)) return;
    seen.add(slug);
    candidates.push({ displayName: clean, nickSlug: slug });
  };
  pushCand(base);
  const baseTrim = base.slice(0, 11).trim() || 'Op';
  for (let i = 0; i < 4; i++) {
    const suffix = Math.floor(100 + Math.random() * 899);
    pushCand(`${baseTrim}_${suffix}`);
  }
  pushCand(`Op_${String(uid || '').slice(0, 6)}`);
  pushCand(`Op_${String(uid || '').slice(0, 8)}`);
  return candidates;
}

/**
 * Checks whether a display name / canonical slug is available in Firestore (/nicknames/{slug}).
 */
export async function checkCloudNicknameAvailable(rawName, currentUid = '') {
  const cleanName = sanitizeDisplayName(rawName, '');
  const slug = tryNickSlug(cleanName);
  if (!cleanName || cleanName.length < 2 || !slug) {
    return {
      available: false,
      cleanName,
      slug,
      reason: 'Inserisci un nickname valido (2-16 caratteri: lettere, numeri, spazi, _, -, .).',
    };
  }
  if (!db || !auth?.currentUser) {
    return { available: true, skipped: true, cleanName, slug };
  }
  try {
    const snap = await getDoc(doc(db, 'nicknames', slug));
    if (snap.exists() && snap.data()?.uid !== (currentUid || auth.currentUser.uid)) {
      return {
        available: false,
        cleanName,
        slug,
        ownerUid: snap.data()?.uid || null,
        reason: `Il nickname "${cleanName}" è già in uso da un altro account!`,
      };
    }
    return { available: true, cleanName, slug };
  } catch (err) {
    console.warn('[FirebaseCloud] checkCloudNicknameAvailable warning:', err?.message || err);
    return { available: true, skipped: true, cleanName, slug };
  }
}

/**
 * Loads existing /users/{uid} (1 read) or initializes /users, /publicProfiles, /nicknames in 1 atomic transaction.
 */
const NICK_CHECK_KEY = 'fnac_nick_checked_v1';
function nickCheckedRecently(uid, slug) {
  try {
    const [u, n, t] = JSON.parse(localStorage.getItem(NICK_CHECK_KEY) || '[]');
    return u === uid && n === slug && Date.now() - t < NICK_CHECK_MS;
  } catch {
    return false;
  }
}

export async function ensureCloudProfile(user, localFallback = {}) {
  if (!db || !user?.uid) return null;
  const uid = user.uid;
  const userPath = `users/${uid}`;
  let snap;
  try {
    snap = await readUserDoc(uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  if (snap.exists()) {
    cloudLoadedUid = uid;
    const d = snap.data();
    const hydrated = hydrateCloudUserDoc(uid, d);
    markSaved(hydrated);
    const nowMs = Date.now();
    publicProfileCache.set(uid, {
      data: {
        uid,
        displayName: hydrated.displayName,
        nickSlug: hydrated.nickSlug,
        skin: hydrated.skin,
        lastOnline: nowMs,
        isOnline: true,
        online: true,
      },
      fetchedAt: nowMs,
    });
    // Backfill email, repair missing /nicknames claim if needed, and update presence non-blockingly
    updateCloudPresence(uid, true);
    const seenMs = typeof d.lastOnline === 'number' ? d.lastOnline : (d.lastOnline?.toMillis ? d.lastOnline.toMillis() : 0);
    const needsEmail = !!user.email && !d.email;
    if (needsEmail || nowMs - seenMs > USER_SEEN_MS) {
      const patch = { lastOnline: nowMs, isOnline: true, updatedAt: serverTimestamp() };
      if (needsEmail) patch.email = String(user.email).trim().toLowerCase().slice(0, 160);
      updateDoc(doc(db, 'users', uid), patch).catch(() => {});
    }
    // Ensure /nicknames/{nickSlug} exists so friends can always find this user & duplicates stay blocked
    if (isValidStoredSlug(hydrated.nickSlug) && !nickCheckedRecently(uid, hydrated.nickSlug)) {
      try {
        const nickRef = doc(db, 'nicknames', hydrated.nickSlug);
        const nickSnap = await getDoc(nickRef);
        if (!nickSnap.exists()) {
          await setDoc(nickRef, {
            uid,
            displayName: sanitizeDisplayName(hydrated.displayName),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        localStorage.setItem(NICK_CHECK_KEY, JSON.stringify([uid, hydrated.nickSlug, Date.now()]));
      } catch {}
    }
    return hydrated;
  }

  // First-time sign-in: claim unique nickname + create compact profile in 1 atomic transaction (zero race condition!)
  const suggested =
    localFallback?.name ||
    (user.displayName ? user.displayName.split(' ')[0] : '') ||
    (user.email ? user.email.split('@')[0] : 'Operatore');
  const candidates = buildNicknameCandidates(uid, suggested);
  const fallbackWithEmail = { ...localFallback, email: user.email || localFallback?.email || '' };

  const runAtomicCreate = async (shape) => {
    return runTransaction(db, async (tx) => {
      const existingUserSnap = await tx.get(doc(db, 'users', uid));
      if (existingUserSnap.exists()) {
        return { existed: true, data: existingUserSnap.data() };
      }
      let chosen = null;
      for (const cand of candidates) {
        const nickSnap = await tx.get(doc(db, 'nicknames', cand.nickSlug));
        if (!nickSnap.exists() || nickSnap.data()?.uid === uid) {
          chosen = { ...cand, claimExisted: nickSnap.exists() };
          break;
        }
      }
      // a public card can be left over from a deleted account: it must be updated, not created again
      const oldCard = await tx.get(doc(db, 'publicProfiles', uid));
      if (!chosen) {
        const fallbackName = sanitizeDisplayName(`Op_${uid.slice(0, 8)}`);
        chosen = { displayName: fallbackName, nickSlug: toNickSlug(fallbackName), claimExisted: false };
      }

      const rawUserPayload = buildCompactUserDocPayload(uid, chosen.displayName, chosen.nickSlug, fallbackWithEmail, true);
      const userPayload = shape(rawUserPayload);
      const nowMs = Date.now();
      const publicPayload = {
        uid,
        displayName: chosen.displayName,
        nickSlug: chosen.nickSlug,
        skin: userPayload.skin,
        lastOnline: nowMs,
        isOnline: true,
        createdAt: oldCard.exists() ? oldCard.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      tx.set(doc(db, 'users', uid), userPayload);
      tx.set(doc(db, 'publicProfiles', uid), publicPayload);
      if (chosen.claimExisted) {
        tx.update(doc(db, 'nicknames', chosen.nickSlug), {
          displayName: chosen.displayName,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(doc(db, 'nicknames', chosen.nickSlug), {
          uid,
          displayName: chosen.displayName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return { existed: false, data: rawUserPayload };
    });
  };

  let txResult;
  const shapes = isRulesLegacy() ? [toLegacyProfilePayload, toCoreProfilePayload] : [(p) => p, toLegacyProfilePayload, toCoreProfilePayload];
  for (let i = 0; i < shapes.length && !txResult; i++) {
    try {
      txResult = await runAtomicCreate(shapes[i]);
    } catch (err) {
      if (!isPermissionDenied(err) || i === shapes.length - 1) handleFirestoreError(err, OperationType.CREATE, userPath);
      cloudRulesLegacyUntil = Date.now() + LEGACY_RETRY_MS;
    }
  }
  cloudLoadedUid = uid;

  const hydrated = hydrateCloudUserDoc(uid, txResult.data);
  markSaved(hydrated);
  const nowMs = Date.now();
  publicProfileCache.set(uid, {
    data: {
      uid,
      displayName: hydrated.displayName,
      nickSlug: hydrated.nickSlug,
      skin: hydrated.skin,
      lastOnline: nowMs,
      isOnline: true,
      online: true,
    },
    fetchedAt: nowMs,
  });
  return hydrated;
}

function buildProfileUpdatePayload(profileObj) {
  const c = profileObj?.custom || {};
  const l = profileObj?.liveries || {};
  const skin = sanitizeShortId(profileObj?.skin, 'guard', 24);
  const updatePayload = {
    skin,
    hat: sanitizeShortId(c.hat, 'default', 24),
    glasses: sanitizeShortId(c.glasses, 'none', 24),
    back: sanitizeShortId(c.back, 'none', 24),
    aura: sanitizeShortId(c.aura, 'none', 24),
    color: sanitizeShortId(c.color, 'default', 24),
    pants: sanitizeShortId(c.pants, 'default', 24),
    shoes: sanitizeShortId(c.shoes, 'default', 24),
    jacket: sanitizeShortId(c.jacket, 'none', 24),
    liveryW1: sanitizeShortId(l.weapon1, 'default', 32),
    liveryW2: sanitizeShortId(l.weapon2, 'default', 32),
    liveryUtil: sanitizeShortId(l.utility, 'default', 32),
    liveryItem: sanitizeShortId(l.item, 'default', 32),
    activePresetIdx: Math.max(0, Math.min(2, parseInt(profileObj?.activePresetIdx, 10) || 0)),
    clearedNights: sanitizeNights(profileObj?.clearedNights),
    quality: ['potato', 'low', 'medium', 'high'].includes(profileObj?.quality) ? profileObj.quality : 'high',
    updatedAt: serverTimestamp(),
  };
  if (Array.isArray(profileObj?.arsenalPresets) && profileObj.arsenalPresets.length > 0) {
    const presetsJson = sanitizeBoundedJsonString(profileObj.arsenalPresets, 8000);
    if (presetsJson) updatePayload.arsenalPresetsJson = presetsJson;
  }
  if (profileObj?.carConfig && typeof profileObj.carConfig === 'object') {
    const cc = profileObj.carConfig;
    updatePayload.carConfig = {
      paint: sanitizeCarVal(cc.paint, 'crimson'),
      wheel: sanitizeCarVal(cc.wheel, 'forged'),
      interior: sanitizeCarVal(cc.interior, 'carbon'),
      power: sanitizeCarVal(cc.power, 'gt'),
      aero: sanitizeCarVal(cc.aero, 'street'),
    };
  }
  if (profileObj?.groupCleared && typeof profileObj.groupCleared === 'object') {
    const groupJson = groupClearedToJson(profileObj.groupCleared);
    if (groupJson) updatePayload.groupClearedJson = groupJson;
  }
  const cleanEndless = sanitizeEndlessRecords(profileObj?.endlessRecords);
  if (cleanEndless) {
    try {
      updatePayload.endlessRecordsJson = JSON.stringify(cleanEndless).slice(0, 1020);
    } catch {}
  }
  const cleanMusic = sanitizeLobbyMusic(profileObj?.lobbyMusic);
  if (cleanMusic) {
    updatePayload.lobbyMusic = cleanMusic;
  }
  const cleanSettings = sanitizeUserSettings(profileObj?.userSettings);
  if (cleanSettings) {
    updatePayload.userSettings = cleanSettings;
  }
  updatePayload.vehicleType = sanitizeVehicleType(profileObj?.vehicleType);
  const cleanBike = sanitizeBikeConfig(profileObj?.bikeConfig);
  if (cleanBike) {
    updatePayload.bikeConfig = cleanBike;
  }
  const cleanUiStudio = sanitizeBoundedJsonString(profileObj?.uiStudioJson, 8000);
  if (cleanUiStudio) updatePayload.uiStudioJson = cleanUiStudio;
  const cleanHudCfg = sanitizeBoundedJsonString(profileObj?.hudConfigJson, 8000);
  if (cleanHudCfg) updatePayload.hudConfigJson = cleanHudCfg;
  const cleanRadioPrefs = sanitizeBoundedJsonString(profileObj?.radioPrefsJson, 1000);
  if (cleanRadioPrefs) updatePayload.radioPrefsJson = cleanRadioPrefs;
  const cleanRoyale = sanitizeBoundedJsonString(profileObj?.royaleJson, 2000);
  if (cleanRoyale) updatePayload.royaleJson = cleanRoyale;
  const cleanExtras = sanitizeBoundedJsonString(profileObj?.extrasJson, 32000);
  if (cleanExtras) updatePayload.extrasJson = cleanExtras;
  const cleanSpotifyPrefs = sanitizeBoundedJsonString(profileObj?.spotifyPrefsJson, 1000);
  if (cleanSpotifyPrefs) updatePayload.spotifyPrefsJson = cleanSpotifyPrefs;
  return { skin, updatePayload };
}

// One save at a time: with no connection or no quota left the SDK keeps a write waiting, and more
// writes would only queue behind it. Changes made meanwhile are sent once, when it ends.
let saveRunning = null;
let saveAgain = null;
let slowCloudHandler = null;
export function onSlowCloud(fn) {
  slowCloudHandler = fn;
}
function commitCloudProfileSave(uid, profileObj) {
  if (saveRunning) {
    saveAgain = { uid, profileObj };
    return saveRunning;
  }
  const slow = setTimeout(() => slowCloudHandler?.(), 25000);
  const mine = commitProfileNow(uid, profileObj)
    .then(async (ok) => {
      if (saveRunning !== mine) return ok; // left the account meanwhile
      const next = saveAgain;
      saveAgain = null;
      return next ? commitProfileNow(next.uid, next.profileObj) : ok;
    })
    .catch(() => false)
    .finally(() => {
      clearTimeout(slow);
      if (saveRunning === mine) saveRunning = null;
    });
  saveRunning = mine;
  return mine;
}

async function commitProfileNow(uid, profileObj) {
  if (!db || !uid || !auth?.currentUser || auth.currentUser.uid !== uid) return false;
  if (cloudLoadedUid !== uid) {
    try {
      const late = await ensureCloudProfile(auth.currentUser, { ...profileObj, name: profileObj?.name });
      if (late) lateCloudHandler?.(late); // merges with what is on this device, then saves
      return !!late;
    } catch {
      return false;
    }
  }
  const latestFp = profileFingerprint(profileObj);
  const latestSoft = softFingerprint(profileObj);
  if (latestFp === lastSavedFingerprint) return true;
  if (latestSoft === lastSavedSoft && Date.now() - lastCommitAt < 10 * 60 * 1000) return true;

  const { skin, updatePayload } = buildProfileUpdatePayload(profileObj);
  const prevSkin = publicProfileCache.get(uid)?.data?.skin;

  const commitUpdate = async (payload) => {
    if (prevSkin && prevSkin !== skin) {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid), payload);
      batch.update(doc(db, 'publicProfiles', uid), { skin, updatedAt: serverTimestamp() });
      await batch.commit();
      const cached = publicProfileCache.get(uid);
      if (cached) cached.data.skin = skin;
    } else {
      await updateDoc(doc(db, 'users', uid), payload);
    }
  };
  recentUserSnap = null;
  const triedFull = !isRulesLegacy();
  let complete = triedFull;
  try {
    try {
      await commitUpdate(triedFull ? updatePayload : toLegacyProfilePayload(updatePayload));
    } catch (err) {
      if (!isPermissionDenied(err)) throw err;
      complete = false;
      try {
        if (!triedFull) throw err;
        cloudRulesLegacyUntil = Date.now() + LEGACY_RETRY_MS;
        await commitUpdate(toLegacyProfilePayload(updatePayload));
      } catch (err2) {
        if (!isPermissionDenied(err2)) throw err2;
        await commitUpdate(toCoreProfilePayload(updatePayload));
      }
    }
    lastSavedFingerprint = latestFp;
    lastSavedSoft = latestSoft;
    lastCommitAt = Date.now();
    clearTimeout(partialSaveTimer);
    if (!complete) {
      // Only a part was accepted: try the whole profile again later
      partialSaveTimer = setTimeout(() => {
        if (auth?.currentUser?.uid !== uid) return;
        markSaved(null);
        scheduleCloudProfileSave(uid, profileObj);
      }, LEGACY_RETRY_MS + 1000);
    }
    return true;
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    } catch {}
    return false;
  }
}

/**
 * Grouped, dirty-checked full profile save: 15 s after the last change, 60 s at most.
 */
export function scheduleCloudProfileSave(uid, profileObj) {
  if (!db || !uid || !auth?.currentUser || auth.currentUser.uid !== uid) return;
  if (profileFingerprint(profileObj) === lastSavedFingerprint) return;
  pendingSaveUid = uid;
  pendingSaveProfile = profileObj;
  if (softFingerprint(profileObj) === lastSavedSoft) return;

  const now = Date.now();
  if (!saveDebounceTimer) dirtySince = now;
  else clearTimeout(saveDebounceTimer);
  const wait = Math.max(0, Math.min(SAVE_QUIET_MS, dirtySince + SAVE_MAX_WAIT_MS - now));
  saveDebounceTimer = setTimeout(() => {
    saveDebounceTimer = null;
    const targetUid = pendingSaveUid;
    const targetProfile = pendingSaveProfile;
    pendingSaveUid = null;
    pendingSaveProfile = null;
    if (targetUid && targetProfile) commitCloudProfileSave(targetUid, targetProfile);
  }, wait);
}

/**
 * Immediately flushes any pending or dirty profile changes to Firestore (used on night clear,
 * car save, logout, or tab hide so nothing is ever lost).
 */
export async function flushCloudProfileSave(uid, profileObj) {
  const targetUid = uid || pendingSaveUid;
  const targetProfile = profileObj || pendingSaveProfile;
  if (saveDebounceTimer) {
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
  }
  pendingSaveUid = null;
  pendingSaveProfile = null;
  if (!targetUid || !targetProfile) return false;
  return await commitCloudProfileSave(targetUid, targetProfile);
}

/**
 * Atomic transactional rename: verifies strict uniqueness of new nickname, hard-deletes exact old
 * /nicknames/{prevSlug}, claims /nicknames/{newSlug}, and updates displayName on /users & /publicProfiles.
 * Immutable UID stays unchanged -> ALL friends stay permanently linked!
 */
export async function renameCloudDisplayName(uid, oldSlug, rawNewName) {
  if (!db || !auth?.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Devi accedere con il tuo account per cambiare nome.');
  }
  const cleanName = sanitizeDisplayName(rawNewName, '');
  const newSlug = tryNickSlug(cleanName);
  if (!cleanName || cleanName.length < 2 || !newSlug) {
    throw new Error('Inserisci un nickname valido (2-16 caratteri: lettere, numeri, spazi, _, -, .).');
  }

  try {
    await runTransaction(db, async (tx) => {
      const userRef = doc(db, 'users', uid);
      const userSnap = await tx.get(userRef);
      const storedPrevSlug = userSnap.exists() ? String(userSnap.data()?.nickSlug || '') : '';
      const fallbackPrevSlug = isValidStoredSlug(oldSlug) ? oldSlug : '';
      const prevSlug = isValidStoredSlug(storedPrevSlug) ? storedPrevSlug : fallbackPrevSlug;

      const newNickRef = doc(db, 'nicknames', newSlug);
      const existingClaim = await tx.get(newNickRef);
      if (existingClaim.exists() && existingClaim.data()?.uid !== uid) {
        const conflictErr = new Error(`Il nickname "${cleanName}" è già in uso da un altro account!`);
        conflictErr.isNickConflict = true;
        throw conflictErr;
      }

      let oldNickOwned = false;
      if (prevSlug && prevSlug !== newSlug) {
        const oldNickSnap = await tx.get(doc(db, 'nicknames', prevSlug));
        oldNickOwned = oldNickSnap.exists() && oldNickSnap.data()?.uid === uid;
      }

      if (oldNickOwned) {
        tx.delete(doc(db, 'nicknames', prevSlug));
      }
      if (existingClaim.exists() && existingClaim.data()?.uid === uid) {
        tx.update(newNickRef, {
          displayName: cleanName,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(newNickRef, {
          uid,
          displayName: cleanName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      tx.update(userRef, {
        displayName: cleanName,
        nickSlug: newSlug,
        updatedAt: serverTimestamp(),
      });
      tx.update(doc(db, 'publicProfiles', uid), {
        displayName: cleanName,
        nickSlug: newSlug,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err?.isNickConflict) throw err;
    handleFirestoreError(err, OperationType.WRITE, `nicknames/${newSlug}`);
  }

  const cached = publicProfileCache.get(uid);
  if (cached) {
    cached.data.displayName = cleanName;
    cached.data.nickSlug = newSlug;
    cached.fetchedAt = Date.now();
  }
  return { displayName: cleanName, nickSlug: newSlug };
}

// Friends' cards survive a page reload, so reopening the game does not read them all again
const CARDS_LOCAL_PREFIX = 'fnac_cloud_cards_v1_';
function restoreLocalCards(uid) {
  try {
    for (const [id, card] of JSON.parse(localStorage.getItem(CARDS_LOCAL_PREFIX + uid) || '[]')) {
      if (card?.data && card.fetchedAt <= Date.now() && !publicProfileCache.has(id)) publicProfileCache.set(id, card);
    }
  } catch {}
}
function storeLocalCards(uid, ids) {
  try {
    const rows = [...ids].filter((id) => publicProfileCache.has(id)).slice(0, 100).map((id) => [id, publicProfileCache.get(id)]);
    localStorage.setItem(CARDS_LOCAL_PREFIX + uid, JSON.stringify(rows));
  } catch {}
}

async function fetchPublicProfileCached(uid, force = false, fresh = false) {
  const now = Date.now();
  const cached = publicProfileCache.get(uid);
  if (!force && cached && now - cached.fetchedAt < publicCardTtl(cached.data, fresh)) {
    return { ...cached.data, online: isPresenceOnline(cached.data.isOnline, cached.data.lastOnline) };
  }
  // Two refreshes at the same moment share one read
  if (!cardsInFlight.has(uid)) {
    cardsInFlight.set(uid, readPublicCard(uid, now).finally(() => cardsInFlight.delete(uid)));
  }
  return cardsInFlight.get(uid);
}

const cardsInFlight = new Map();
async function readPublicCard(uid, now) {
  try {
    const snap = await getDoc(doc(db, 'publicProfiles', uid));
    if (snap.exists()) {
      const d = snap.data();
      const lastOnline = typeof d.lastOnline === 'number' ? d.lastOnline : (d.lastOnline?.toMillis ? d.lastOnline.toMillis() : (d.updatedAt?.toMillis ? d.updatedAt.toMillis() : 0));
      const online = isPresenceOnline(d.isOnline, lastOnline);
      const out = {
        uid,
        displayName: d.displayName || uid.slice(0, 8),
        nickSlug: d.nickSlug || '',
        skin: d.skin || 'guard',
        lastOnline,
        isOnline: !!d.isOnline,
        online,
      };
      publicProfileCache.set(uid, { data: out, fetchedAt: now });
      return out;
    }
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.GET, `publicProfiles/${uid}`);
    } catch {}
  }
  return { uid, displayName: uid.slice(0, 10), nickSlug: '', skin: 'guard', lastOnline: 0, isOnline: false, online: false };
}

// Last good friend graph per account, kept in localStorage: friends appear instantly on
// boot and survive a flaky connection (shown offline until Firestore answers again).
const SOCIAL_LOCAL_CACHE_PREFIX = 'fnac_cloud_social_v1_';
function writeLocalSocialCache(uid, data) {
  try {
    localStorage.setItem(SOCIAL_LOCAL_CACHE_PREFIX + uid, JSON.stringify({ savedAt: Date.now(), data }));
  } catch {}
}
export function loadCachedCloudSocialGraph(uid) {
  try {
    const raw = uid ? localStorage.getItem(SOCIAL_LOCAL_CACHE_PREFIX + uid) : null;
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const d = parsed?.data;
    if (!d || !Array.isArray(d.friends)) return null;
    return {
      friends: d.friends.map((f) => ({ ...f, online: false, inGame: false, roomId: null })),
      incomingRequests: Array.isArray(d.incomingRequests) ? d.incomingRequests : [],
      outgoingRequests: Array.isArray(d.outgoingRequests) ? d.outgoingRequests : [],
      fromLocalCache: true,
    };
  } catch {
    return null;
  }
}

// ---- Live friends & invites: one listener each. The first answer costs one read per friendship,
// afterwards only what really changes is paid (nothing while nothing happens).
let live = null; // { uid, rows, ready, failed, stops, onChange, onInvites }
function startLiveSocial(uid) {
  if (live?.uid === uid && !live.failed) return live;
  stopLiveSocial();
  const me = { uid, rows: null, failed: false, stops: [], ready: null };
  live = me;
  restoreLocalCards(uid);
  me.ready = new Promise((resolve) => {
    me.stops.push(
      onSnapshot(
        query(collection(db, 'friendships'), where('users', 'array-contains', uid), limit(100)),
        (snap) => {
          if (snap.metadata.fromCache && !me.rows) return; // not the server's answer yet
          const first = !me.rows;
          me.rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          resolve(true);
          if (!first && live === me) liveHandlers.onGraph?.();
        },
        () => {
          me.failed = true;
          resolve(false);
        }
      )
    );
  });
  return me;
}
export function stopLiveSocial() {
  for (const stop of live?.stops || []) {
    try {
      stop();
    } catch {}
  }
  live = null;
}
const liveHandlers = { onGraph: null, onInvites: null };
/** Calls back when a friendship or an invite changes. Safe to call again for the same account. */
export function watchCloudSocial(uid, { onGraph, onInvites } = {}) {
  if (!db || !uid || auth?.currentUser?.uid !== uid) return;
  liveHandlers.onGraph = onGraph || null;
  liveHandlers.onInvites = onInvites || null;
  const me = startLiveSocial(uid);
  if (me.invites) return;
  me.invites = true;
  me.stops.push(
    onSnapshot(
      query(collection(db, 'invites'), where('toUid', '==', uid), limit(20)),
      (snap) => {
        const list = readInvites(snap);
        if (list.length && live === me) liveHandlers.onInvites?.(list);
      },
      () => {
        me.invites = false; // asked again at the next slow refresh
      }
    )
  );
}

/**
 * Loads user's UID-anchored friendships & pending requests (from the live listener).
 * Automatically resolves every friend's LATEST displayName from /publicProfiles/{uid}!
 * Accepts either boolean (forceGraph only) or { forceGraph, forceProfiles }.
 */
export async function loadCloudSocialGraph(uid, opts = false) {
  if (!db || !uid || !auth?.currentUser || auth.currentUser.uid !== uid) {
    return { friends: [], incomingRequests: [], outgoingRequests: [] };
  }
  const forceGraph = typeof opts === 'object' ? !!opts.forceGraph : !!opts;
  const forceProfiles = typeof opts === 'object' ? !!opts.forceProfiles : false;
  const fresh = typeof opts === 'object' ? !!opts.fresh : false;
  const now = Date.now();
  if (!forceGraph && !fresh && socialGraphCache.uid === uid && socialGraphCache.data && now - socialGraphCache.fetchedAt < SOCIAL_CACHE_TTL_MS) {
    return socialGraphCache.data;
  }

  let docs;
  try {
    const me = startLiveSocial(uid);
    const answered = await Promise.race([me.ready, new Promise((r) => setTimeout(r, 6000, false))]);
    if (answered) docs = me.rows;
    else if (me.failed) {
      const snap = await getDocs(query(collection(db, 'friendships'), where('users', 'array-contains', uid), limit(100)));
      docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } else throw new Error('Firestore non risponde');
  } catch (err) {
    const cachedLocal = loadCachedCloudSocialGraph(uid);
    if (cachedLocal) {
      console.warn('[CloudSocial] friendships query failed, using saved local copy:', err?.message || err);
      return cachedLocal;
    }
    handleFirestoreError(err, OperationType.LIST, 'friendships');
  }

  const otherUids = new Set();
  const rows = [];
  docs.forEach((d) => {
    if (!Array.isArray(d.users) || d.users.length !== 2) return;
    const otherUid = d.users[0] === uid ? d.users[1] : d.users[0];
    if (!otherUid || otherUid === uid) return;
    otherUids.add(otherUid);
    rows.push({ otherUid, ...d });
  });

  // Resolve current display names & presence for each friend (cached, see publicCardTtl)
  const profilesMap = new Map();
  await Promise.all(
    Array.from(otherUids).map(async (otherUid) => {
      const prof = await fetchPublicProfileCached(otherUid, forceProfiles, fresh);
      profilesMap.set(otherUid, prof);
    })
  );

  const friends = [];
  const incomingRequests = [];
  const outgoingRequests = [];

  for (const r of rows) {
    const prof = profilesMap.get(r.otherUid) || { uid: r.otherUid, displayName: r.otherUid.slice(0, 10), skin: 'guard' };
    const ts = r.updatedAt?.toMillis ? r.updatedAt.toMillis() : r.createdAt?.toMillis ? r.createdAt.toMillis() : Date.now();
    if (r.status === 'accepted') {
      friends.push({
        code: r.otherUid,
        uid: r.otherUid,
        name: prof.displayName,
        skin: prof.skin,
        online: !!prof.online,
        lastOnline: prof.lastOnline || 0,
        inGame: false,
        roomId: null,
      });
    } else if (r.status === 'pending') {
      if (r.receiverUid === uid) {
        incomingRequests.push({
          fromCode: r.otherUid,
          fromName: prof.displayName,
          ts,
        });
      } else {
        outgoingRequests.push({
          toCode: r.otherUid,
          toName: prof.displayName,
          ts,
        });
      }
    }
  }

  const result = { friends, incomingRequests, outgoingRequests };
  socialGraphCache = { uid, data: result, fetchedAt: Date.now() };
  writeLocalSocialCache(uid, result);
  storeLocalCards(uid, otherUids);
  return result;
}

/**
 * Sends a friend request by exact nickname (O(1) lookup on /nicknames/{slug}) or by direct UID.
 */
export async function sendCloudFriendRequest(myUid, rawQuery) {
  if (!db || !auth?.currentUser || auth.currentUser.uid !== myUid) {
    return { ok: false, notCloud: true };
  }
  const trimmed = String(rawQuery || '').trim();
  if (!trimmed) return { ok: false, reason: 'Inserisci un nickname valido.' };

  let targetUid = null;
  let targetName = trimmed;
  const looksLikeFirebaseUid = trimmed.length >= 20 && /^[a-zA-Z0-9_\-]{20,128}$/.test(trimmed);

  // If caller passed a Firebase UID directly, check /publicProfiles/{uid} FIRST (1 read, no truncated slug waste)
  if (looksLikeFirebaseUid) {
    try {
      const profSnap = await getDoc(doc(db, 'publicProfiles', trimmed));
      if (profSnap.exists()) {
        targetUid = trimmed;
        targetName = profSnap.data().displayName || trimmed;
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `publicProfiles/${trimmed}`);
    }
  }

  // Direct lookup on /nicknames/{slug} (1 read)
  if (!targetUid) {
    const slug = tryNickSlug(trimmed);
    if (slug) {
      try {
        const nickSnap = await getDoc(doc(db, 'nicknames', slug));
        if (nickSnap.exists()) {
          targetUid = nickSnap.data().uid;
          targetName = nickSnap.data().displayName || trimmed;
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `nicknames/${slug}`);
      }
    }
  }

  // Fallback for shorter direct IDs
  if (!targetUid && !looksLikeFirebaseUid && /^[a-zA-Z0-9_\-]{10,128}$/.test(trimmed)) {
    try {
      const profSnap = await getDoc(doc(db, 'publicProfiles', trimmed));
      if (profSnap.exists()) {
        targetUid = trimmed;
        targetName = profSnap.data().displayName || trimmed;
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `publicProfiles/${trimmed}`);
    }
  }

  if (!targetUid) {
    return { ok: false, notFoundInCloud: true, reason: `Nessun account cloud trovato con nickname "${trimmed}".` };
  }
  if (targetUid === myUid) {
    return { ok: false, reason: 'Non puoi mandare la richiesta di amicizia a te stesso!' };
  }

  const pairId = makePairId(myUid, targetUid);
  const fRef = doc(db, 'friendships', pairId);
  let existing;
  try {
    existing = await getDoc(fRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `friendships/${pairId}`);
  }

  if (existing.exists()) {
    const d = existing.data();
    if (d.status === 'accepted') {
      return { ok: false, reason: `Tu e ${targetName} siete già amici!` };
    }
    if (d.receiverUid === myUid) {
      // Mutual request -> accept right away!
      try {
        await updateDoc(fRef, { status: 'accepted', updatedAt: serverTimestamp() });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `friendships/${pairId}`);
      }
      socialGraphCache.fetchedAt = 0;
      return { ok: true, autoAccepted: true, targetUid, targetName };
    }
    return { ok: false, reason: `Richiesta di amicizia già inviata a ${targetName}!` };
  }

  const sortedUsers = myUid < targetUid ? [myUid, targetUid] : [targetUid, myUid];
  try {
    await setDoc(fRef, {
      pairId,
      users: sortedUsers,
      requesterUid: myUid,
      receiverUid: targetUid,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `friendships/${pairId}`);
  }
  socialGraphCache.fetchedAt = 0;
  return { ok: true, targetUid, targetName };
}

export async function acceptCloudFriendRequest(myUid, otherUid) {
  if (!db || !auth?.currentUser || auth.currentUser.uid !== myUid || !otherUid) return false;
  const pairId = makePairId(myUid, otherUid);
  const fRef = doc(db, 'friendships', pairId);
  try {
    const snap = await getDoc(fRef);
    if (!snap.exists()) return false;
    if (snap.data()?.status === 'accepted') return true;
    await updateDoc(fRef, { status: 'accepted', updatedAt: serverTimestamp() });
    socialGraphCache.fetchedAt = 0;
    return true;
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.UPDATE, `friendships/${pairId}`);
    } catch {}
    return false;
  }
}

export async function deleteCloudFriendship(myUid, otherUid) {
  if (!db || !auth?.currentUser || auth.currentUser.uid !== myUid || !otherUid) return false;
  const pairId = makePairId(myUid, otherUid);
  try {
    await deleteDoc(doc(db, 'friendships', pairId));
    socialGraphCache.fetchedAt = 0;
    return true;
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.DELETE, `friendships/${pairId}`);
    } catch {}
    return false;
  }
}

export function invalidateCloudSocialCache() {
  socialGraphCache.fetchedAt = 0;
}

/**
 * Online/offline heartbeat: one write on /publicProfiles/{uid}, never more often than needed.
 */
let lastPresence = { uid: '', online: null, at: 0 };
let presenceBusy = false;
export async function updateCloudPresence(uid, online = true) {
  if (!db || !uid || !auth?.currentUser || auth.currentUser.uid !== uid || presenceBusy) return;
  const nowMs = Date.now();
  const same = lastPresence.uid === uid && lastPresence.online === !!online;
  if (same && nowMs - lastPresence.at < PRESENCE_BEAT_MS * 0.8) return;
  lastPresence = { uid, online: !!online, at: nowMs };
  presenceBusy = true; // a write that never gets its answer must not pile up others behind it
  try {
    await updateDoc(doc(db, 'publicProfiles', uid), { lastOnline: nowMs, isOnline: !!online, updatedAt: serverTimestamp() });
  } catch {
  } finally {
    presenceBusy = false;
  }
}

/**
 * Admin-only: lists all registered Firestore user accounts (up to 200) with email, nickname, lastOnline & online status.
 */
let adminListCache = { at: 0, rows: [] };
export async function loadCloudAdminUsers(force = false) {
  if (!db || !auth?.currentUser || !isCloudAdminEmail(auth.currentUser.email)) {
    return [];
  }
  try {
    if (!force && adminListCache.rows.length && Date.now() - adminListCache.at < 3 * 60 * 1000) return adminListCache.rows;
    const q = query(collection(db, 'users'), limit(200));
    const around = query(collection(db, 'publicProfiles'), where('lastOnline', '>=', Date.now() - PRESENCE_STALE_MS), limit(100));
    const [snap, aroundSnap] = await Promise.all([getDocs(q), getDocs(around).catch(() => null)]);
    const seen = new Map();
    aroundSnap?.forEach((d) => seen.set(d.id, d.data() || {}));
    const out = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data() || {};
      const card = seen.get(docSnap.id);
      const lastOnline = Math.max(
        card?.lastOnline || 0,
        typeof d.lastOnline === 'number' ? d.lastOnline : (d.lastOnline?.toMillis ? d.lastOnline.toMillis() : 0),
        d.updatedAt?.toMillis ? d.updatedAt.toMillis() : 0
      );
      const createdAt = d.createdAt?.toMillis ? d.createdAt.toMillis() : 0;
      const online = !!card && isPresenceOnline(card.isOnline, card.lastOnline);
      out.push({
        accountId: docSnap.id,
        uid: docSnap.id,
        code: docSnap.id,
        name: d.displayName || docSnap.id.slice(0, 10),
        displayName: d.displayName || docSnap.id.slice(0, 10),
        nickSlug: d.nickSlug || '',
        email: d.email || '',
        skin: d.skin || 'guard',
        color: d.color || 'default',
        clearedNights: Array.isArray(d.clearedNights) ? d.clearedNights : [],
        online,
        lastSeenAt: lastOnline,
        lastOnline,
        createdAt,
        inGame: false,
        roomId: null,
        source: 'firestore',
      });
    });
    out.sort((a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0) || (b.lastOnline || 0) - (a.lastOnline || 0));
    return out;
  } catch (err) {
    console.warn('[FirebaseCloud] loadCloudAdminUsers failed:', err?.message || err);
    return [];
  }
}

const ADMIN_ALIASES_STORAGE_KEY = 'fnac_admin_aliases_v1';

export function loadLocalAdminAliases() {
  try {
    const raw = localStorage.getItem(ADMIN_ALIASES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export async function saveAdminAliases(adminUid, aliasesMap) {
  const clean = {};
  if (aliasesMap && typeof aliasesMap === 'object') {
    for (const [k, v] of Object.entries(aliasesMap)) {
      const key = String(k || '').trim();
      const val = String(v || '').trim().slice(0, 32);
      if (key && val) clean[key] = val;
    }
  }
  try {
    localStorage.setItem(ADMIN_ALIASES_STORAGE_KEY, JSON.stringify(clean));
  } catch {}
  if (!db || !adminUid || !auth?.currentUser || auth.currentUser.uid !== adminUid || !isCloudAdminEmail(auth.currentUser.email)) {
    return clean;
  }
  try {
    await updateDoc(doc(db, 'users', adminUid), {
      adminAliases: clean,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('[FirebaseCloud] saveAdminAliases failed:', err?.message || err);
  }
  return clean;
}

export async function adminUpdateCloudUser(targetUid, patch = {}) {
  if (!db || !targetUid || !auth?.currentUser || !isCloudAdminEmail(auth.currentUser.email)) {
    return { ok: false, reason: 'Permesso negato' };
  }
  try {
    const wantRename = typeof patch.displayName === 'string' && patch.displayName.trim().length >= 2;
    const cleanName = wantRename ? sanitizeDisplayName(patch.displayName, '') : '';
    const newSlug = wantRename ? tryNickSlug(cleanName) : '';
    if (wantRename && (!cleanName || !newSlug)) {
      return { ok: false, reason: 'Nickname non valido (2-16 caratteri).' };
    }

    await runTransaction(db, async (tx) => {
      const userRef = doc(db, 'users', targetUid);
      const pubRef = doc(db, 'publicProfiles', targetUid);
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('Utente non trovato su Firestore.');

      const prevSlug = String(userSnap.data()?.nickSlug || '');
      const userPatch = { updatedAt: serverTimestamp() };
      const pubPatch = { updatedAt: serverTimestamp() };

      let claimExistedForSameUser = false;
      let shouldDeleteOldSlug = false;

      if (wantRename) {
        const newNickRef = doc(db, 'nicknames', newSlug);
        const claimSnap = await tx.get(newNickRef);
        if (claimSnap.exists() && claimSnap.data()?.uid !== targetUid) {
          throw new Error(`Il nickname "${cleanName}" è già usato da un altro utente.`);
        }
        claimExistedForSameUser = claimSnap.exists() && claimSnap.data()?.uid === targetUid;
        if (isValidStoredSlug(prevSlug) && prevSlug !== newSlug) {
          const oldSnap = await tx.get(doc(db, 'nicknames', prevSlug));
          shouldDeleteOldSlug = oldSnap.exists() && oldSnap.data()?.uid === targetUid;
        }
        userPatch.displayName = cleanName;
        userPatch.nickSlug = newSlug;
        pubPatch.displayName = cleanName;
        pubPatch.nickSlug = newSlug;
      }

      if (typeof patch.skin === 'string' && patch.skin) {
        userPatch.skin = sanitizeShortId(patch.skin, 'guard', 24);
        pubPatch.skin = userPatch.skin;
      }
      if (typeof patch.color === 'string' && patch.color) {
        userPatch.color = sanitizeShortId(patch.color, 'default', 24);
      }
      if (Array.isArray(patch.clearedNights)) {
        userPatch.clearedNights = sanitizeNights(patch.clearedNights);
      }

      if (wantRename) {
        if (shouldDeleteOldSlug) tx.delete(doc(db, 'nicknames', prevSlug));
        if (claimExistedForSameUser) {
          tx.update(doc(db, 'nicknames', newSlug), { displayName: cleanName, updatedAt: serverTimestamp() });
        } else {
          tx.set(doc(db, 'nicknames', newSlug), {
            uid: targetUid,
            displayName: cleanName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      tx.update(userRef, userPatch);
      tx.update(pubRef, pubPatch);
    });

    publicProfileCache.delete(targetUid);
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err?.message || 'Errore aggiornamento Firestore' };
  }
}

export async function adminDeleteCloudUser(targetUid) {
  if (!db || !targetUid || !auth?.currentUser || !isCloudAdminEmail(auth.currentUser.email)) {
    return { ok: false, reason: 'Permesso negato' };
  }
  try {
    let oldSlug = '';
    try {
      const snap = await getDoc(doc(db, 'users', targetUid));
      if (snap.exists()) oldSlug = String(snap.data()?.nickSlug || '');
    } catch {}
    await deleteDoc(doc(db, 'users', targetUid));
    try { await deleteDoc(doc(db, 'publicProfiles', targetUid)); } catch {}
    if (isValidStoredSlug(oldSlug)) {
      try {
        const nickSnap = await getDoc(doc(db, 'nicknames', oldSlug));
        if (nickSnap.exists() && nickSnap.data()?.uid === targetUid) {
          await deleteDoc(doc(db, 'nicknames', oldSlug));
        }
      } catch {}
    }
    publicProfileCache.delete(targetUid);
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err?.message || 'Errore eliminazione Firestore' };
  }
}

/**
 * Persistent Cloud Invites (/invites/{id}) so Admin or friends can invite anyone even across relays/P2P!
 */
export async function sendCloudInvite({ fromUid, fromName, toUid, roomId, isAdminInvite = false, mode = '', night = 0, hostName = '' }) {
  if (!db || !auth?.currentUser || auth.currentUser.uid !== fromUid || !toUid || !roomId) {
    return { ok: false, reason: 'Firebase non pronto' };
  }
  const cleanToUid = String(toUid).trim();
  const cleanRoomId = String(roomId).trim().replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 64);
  if (!cleanToUid || cleanToUid === fromUid || !cleanRoomId) {
    return { ok: false, reason: 'Destinatario o stanza non validi.' };
  }
  const inviteId = `${fromUid.slice(0, 12)}_${cleanToUid.slice(0, 12)}_${Date.now()}`;
  const payload = {
    fromUid,
    fromName: sanitizeDisplayName(fromName, 'Operatore'),
    toUid: cleanToUid,
    roomId: cleanRoomId,
    isAdminInvite: !!isAdminInvite,
    createdAt: Date.now(),
  };
  if (mode) payload.mode = String(mode).slice(0, 32);
  const nightNum = parseInt(night, 10);
  if (nightNum >= 1 && nightNum <= 6) payload.night = nightNum;
  if (hostName) payload.hostName = sanitizeDisplayName(hostName, payload.fromName);
  try {
    await setDoc(doc(db, 'invites', inviteId), payload);
    return { ok: true, inviteId };
  } catch (err) {
    return { ok: false, reason: err?.message || 'Errore invio invito cloud' };
  }
}

function readInvites(snap) {
  const now = Date.now();
  const out = [];
  snap.forEach((docSnap) => {
    const d = docSnap.data() || {};
    const createdAt = typeof d.createdAt === 'number'
      ? d.createdAt
      : (d.createdAt?.toMillis ? d.createdAt.toMillis() : 0);
    // Ignore & clean up invites older than 15 minutes
    if (createdAt && now - createdAt > 15 * 60 * 1000) {
      deleteDoc(doc(db, 'invites', docSnap.id)).catch(() => {});
      return;
    }
    out.push({
      id: docSnap.id,
      fromCode: d.fromUid,
      fromName: d.fromName || 'Operatore',
      hostName: d.hostName || d.fromName || 'Operatore',
      roomId: d.roomId,
      isAdminInvite: !!d.isAdminInvite,
      mode: d.mode || '',
      night: d.night || 1,
      createdAt,
      ts: createdAt || now,
      isCloudInvite: true,
    });
  });
  return out;
}

export async function deleteCloudInvite(inviteId) {
  if (!db || !inviteId || !auth?.currentUser) return;
  try {
    await deleteDoc(doc(db, 'invites', inviteId));
  } catch {}
}
