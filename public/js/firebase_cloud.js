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
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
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

const PRESENCE_STALE_MS = 120000;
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
const PUBLIC_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
let socialGraphCache = { uid: null, data: null, fetchedAt: 0 };
const SOCIAL_CACHE_TTL_MS = 20 * 1000; // 20 seconds

let saveDebounceTimer = null;
let lastSavedFingerprint = '';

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

export function toNickSlug(displayName) {
  let slug = String(displayName || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  if (slug.length < 2) slug = `op_${Math.floor(1000 + Math.random() * 9000)}`;
  return slug;
}

function sanitizeShortId(val, fallback, maxLen = 24) {
  const cleaned = String(val || fallback || 'default')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, maxLen);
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

// Wardrobe slots added after the first rules release (pants/shoes/jacket) + Night 6.
// If the deployed Firestore rules are still the legacy ones, writes carrying them are
// rejected: we then retry once with a legacy-compatible payload and remember it, so
// saves never break while the new firestore.rules are waiting to be deployed.
const EXTENDED_PROFILE_FIELDS = ['pants', 'shoes', 'jacket'];
let cloudRulesLegacy = false;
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
function withProfileCompat(payload) {
  return cloudRulesLegacy ? toLegacyProfilePayload(payload) : payload;
}

export function makePairId(uidA, uidB) {
  const a = String(uidA || '').trim();
  const b = String(uidB || '').trim();
  return a < b ? `${a}__${b}` : `${b}__${a}`;
}

export function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid || null,
      email: auth?.currentUser?.email || null,
      emailVerified: auth?.currentUser?.emailVerified ?? null,
      isAnonymous: auth?.currentUser?.isAnonymous ?? null,
      tenantId: auth?.currentUser?.tenantId || null,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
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

export async function initFirebaseCloud(onAuthChange) {
  if (initPromise) {
    const ready = await initPromise;
    if (ready && auth && typeof onAuthChange === 'function') {
      onAuthStateChanged(auth, onAuthChange);
    }
    return ready;
  }

  initPromise = (async () => {
    try {
      const cfg = await fetchFirebaseConfigJson();
      if (!cfg) {
        initPromise = null;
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
        testConnection();
      }
      if (typeof onAuthChange === 'function') {
        onAuthStateChanged(auth, onAuthChange);
      }
      return true;
    } catch (err) {
      initPromise = null;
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
  return cred.user;
}

export async function signOutGoogleAccount() {
  if (saveDebounceTimer) {
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
  }
  lastSavedFingerprint = '';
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
 * (or updates their Firebase password if already linked) so Firebase Password Reset emails work seamlessly!
 */
export async function linkFirebasePasswordToCurrentUser(email, password) {
  try {
    if (!isFirebaseReady()) await initFirebaseCloud();
    const user = auth?.currentUser;
    const cleanEmail = String(email || user?.email || '').trim().toLowerCase();
    if (!auth || !user || !cleanEmail || !password || password.length < 6) {
      return { ok: false, skipped: true };
    }
    const alreadyLinked = Array.isArray(user.providerData) && user.providerData.some((p) => p?.providerId === 'password');
    if (alreadyLinked) {
      await updatePassword(user, password);
      return { ok: true, updated: true };
    }
    const cred = EmailAuthProvider.credential(cleanEmail, password);
    await linkWithCredential(user, cred);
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
      return await linkFirebasePasswordToCurrentUser(cleanEmail, password);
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
      throw new Error('Il provider Email/Password va abilitato in Firebase Console → Authentication → Sign-in method per inviare le email di ripristino.');
    }
    if (code === 'auth/user-not-found') {
      throw new Error('Nessun account Firebase trovato con questa email. Controlla l\'indirizzo o accedi con Google.');
    }
    throw new Error(err?.message || 'Impossibile inviare l\'email di ripristino password.');
  }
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
    try {
      const jsonStr = JSON.stringify(localProf.arsenalPresets).slice(0, 2040);
      payload.arsenalPresetsJson = jsonStr;
    } catch {}
  }
  if (localProf?.carConfig && typeof localProf.carConfig === 'object') {
    const cc = localProf.carConfig;
    payload.carConfig = {
      paint: sanitizeShortId(cc.paint, 'crimson', 32),
      wheel: sanitizeShortId(cc.wheel, 'forged', 32),
      interior: sanitizeShortId(cc.interior, 'carbon', 32),
      power: sanitizeShortId(cc.power, 'gt', 32),
      aero: sanitizeShortId(cc.aero, 'street', 32),
    };
  }
  if (localProf?.groupCleared && typeof localProf.groupCleared === 'object') {
    try {
      const gcStr = JSON.stringify(localProf.groupCleared).slice(0, 2040);
      payload.groupClearedJson = gcStr;
    } catch {}
  }
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function profileFingerprint(p) {
  const c = p?.custom || {};
  const l = p?.liveries || {};
  const cc = p?.carConfig || {};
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
    p?.quality || 'high',
    p?.groupCleared || null,
  ]);
}

async function pickFreeCloudNickname(uid, preferredName) {
  const base = sanitizeDisplayName(preferredName, 'Operatore');
  const candidates = [base];
  const baseTrim = base.slice(0, 11).trim() || 'Op';
  for (let i = 0; i < 4; i++) {
    const suffix = Math.floor(100 + Math.random() * 899);
    candidates.push(sanitizeDisplayName(`${baseTrim}_${suffix}`));
  }
  candidates.push(sanitizeDisplayName(`Op_${uid.slice(0, 6)}`));

  for (const cand of candidates) {
    const slug = toNickSlug(cand);
    try {
      const snap = await getDoc(doc(db, 'nicknames', slug));
      if (!snap.exists() || snap.data()?.uid === uid) {
        return { displayName: cand, nickSlug: slug };
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `nicknames/${slug}`);
    }
  }
  const fallbackName = sanitizeDisplayName(`Op_${uid.slice(0, 8)}`);
  return { displayName: fallbackName, nickSlug: toNickSlug(fallbackName) };
}

/**
 * Loads existing /users/{uid} (1 read) or initializes /users, /publicProfiles, /nicknames in 1 atomic batch.
 */
export async function ensureCloudProfile(user, localFallback = {}) {
  if (!db || !user?.uid) return null;
  const uid = user.uid;
  const userPath = `users/${uid}`;
  let snap;
  try {
    snap = await getDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  if (snap.exists()) {
    const d = snap.data();
    const hydrated = {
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
        // Only present once the extended rules are deployed: undefined keeps the local value.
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
    };
    lastSavedFingerprint = profileFingerprint(hydrated);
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
    // Backfill email & update presence non-blockingly
    const presencePatch = { lastOnline: nowMs, isOnline: true, updatedAt: serverTimestamp() };
    if (user.email && !d.email) {
      presencePatch.email = String(user.email).trim().toLowerCase().slice(0, 160);
    }
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid), presencePatch);
      batch.update(doc(db, 'publicProfiles', uid), { lastOnline: nowMs, isOnline: true, updatedAt: serverTimestamp() });
      await batch.commit();
    } catch {}
    hydrated.adminAliases = (d.adminAliases && typeof d.adminAliases === 'object') ? { ...d.adminAliases } : {};
    return hydrated;
  }

  // First-time sign-in: claim unique nickname + create compact profile in 1 atomic batch
  const suggested =
    localFallback?.name ||
    (user.displayName ? user.displayName.split(' ')[0] : '') ||
    (user.email ? user.email.split('@')[0] : 'Operatore');
  const { displayName, nickSlug } = await pickFreeCloudNickname(uid, suggested);

  const fallbackWithEmail = { ...localFallback, email: user.email || localFallback?.email || '' };
  const userPayload = buildCompactUserDocPayload(uid, displayName, nickSlug, fallbackWithEmail, true);
  const nowMs = Date.now();
  const publicPayload = {
    uid,
    displayName,
    nickSlug,
    skin: userPayload.skin,
    lastOnline: nowMs,
    isOnline: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const nickPayload = {
    uid,
    displayName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const commitCreate = async (payload) => {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid), payload);
    batch.set(doc(db, 'publicProfiles', uid), publicPayload);
    batch.set(doc(db, 'nicknames', nickSlug), nickPayload);
    await batch.commit();
  };
  try {
    await commitCreate(withProfileCompat(userPayload));
  } catch (err) {
    if (!cloudRulesLegacy && isPermissionDenied(err)) {
      cloudRulesLegacy = true;
      try {
        await commitCreate(toLegacyProfilePayload(userPayload));
      } catch (err2) {
        handleFirestoreError(err2, OperationType.CREATE, userPath);
      }
    } else {
      handleFirestoreError(err, OperationType.CREATE, userPath);
    }
  }

  const hydrated = {
    uid,
    displayName,
    nickSlug,
    skin: userPayload.skin,
    custom: {
      hat: userPayload.hat,
      glasses: userPayload.glasses,
      back: userPayload.back,
      aura: userPayload.aura,
      color: userPayload.color,
    },
    liveries: {
      weapon1: userPayload.liveryW1,
      weapon2: userPayload.liveryW2,
      utility: userPayload.liveryUtil,
      item: userPayload.liveryItem,
    },
    activePresetIdx: userPayload.activePresetIdx,
    clearedNights: userPayload.clearedNights,
  };
  lastSavedFingerprint = profileFingerprint(hydrated);
  publicProfileCache.set(uid, {
    data: { uid, displayName, nickSlug, skin: hydrated.skin },
    fetchedAt: Date.now(),
  });
  return hydrated;
}

/**
 * Debounced (2.5s) & dirty-checked cosmetic/progress save — skips no-op writes!
 */
export function scheduleCloudProfileSave(uid, profileObj) {
  if (!db || !uid || !auth?.currentUser || auth.currentUser.uid !== uid) return;
  const fp = profileFingerprint(profileObj);
  if (fp === lastSavedFingerprint) return;

  if (saveDebounceTimer) clearTimeout(saveDebounceTimer);
  saveDebounceTimer = setTimeout(async () => {
    saveDebounceTimer = null;
    if (!db || !auth?.currentUser || auth.currentUser.uid !== uid) return;
    const latestFp = profileFingerprint(profileObj);
    if (latestFp === lastSavedFingerprint) return;

    const c = profileObj?.custom || {};
    const l = profileObj?.liveries || {};
    const skin = sanitizeShortId(profileObj?.skin, 'guard', 24);
    const prevSkin = publicProfileCache.get(uid)?.data?.skin;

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
      try {
        updatePayload.arsenalPresetsJson = JSON.stringify(profileObj.arsenalPresets).slice(0, 2040);
      } catch {}
    }
    if (profileObj?.carConfig && typeof profileObj.carConfig === 'object') {
      const cc = profileObj.carConfig;
      updatePayload.carConfig = {
        paint: sanitizeShortId(cc.paint, 'crimson', 32),
        wheel: sanitizeShortId(cc.wheel, 'forged', 32),
        interior: sanitizeShortId(cc.interior, 'carbon', 32),
        power: sanitizeShortId(cc.power, 'gt', 32),
        aero: sanitizeShortId(cc.aero, 'street', 32),
      };
    }
    if (profileObj?.groupCleared && typeof profileObj.groupCleared === 'object') {
      try {
        updatePayload.groupClearedJson = JSON.stringify(profileObj.groupCleared).slice(0, 2040);
      } catch {}
    }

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
    try {
      try {
        await commitUpdate(withProfileCompat(updatePayload));
      } catch (err) {
        if (cloudRulesLegacy || !isPermissionDenied(err)) throw err;
        cloudRulesLegacy = true;
        await commitUpdate(toLegacyProfilePayload(updatePayload));
      }
      lastSavedFingerprint = latestFp;
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      } catch {}
    }
  }, 2500);
}

/**
 * Atomic rename: checks availability of new nickname, hard-deletes old /nicknames/{oldSlug},
 * claims /nicknames/{newSlug}, and updates displayName on /users & /publicProfiles.
 * Immutable UID stays unchanged -> ALL friends stay permanently linked!
 */
export async function renameCloudDisplayName(uid, oldSlug, rawNewName) {
  if (!db || !auth?.currentUser || auth.currentUser.uid !== uid) {
    throw new Error('Devi accedere con il tuo account per cambiare nome.');
  }
  const cleanName = sanitizeDisplayName(rawNewName, '');
  if (!cleanName || cleanName.length < 2) {
    throw new Error('Inserisci un nickname valido (2-16 caratteri: lettere, numeri, spazi, _, -, .).');
  }
  const newSlug = toNickSlug(cleanName);
  const prevSlug = oldSlug ? toNickSlug(oldSlug) : '';

  // 1 read to verify uniqueness
  let existingClaim;
  try {
    existingClaim = await getDoc(doc(db, 'nicknames', newSlug));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `nicknames/${newSlug}`);
  }
  if (existingClaim.exists() && existingClaim.data()?.uid !== uid) {
    throw new Error(`Il nickname "${cleanName}" è già in uso da un altro account!`);
  }

  try {
    const batch = writeBatch(db);
    if (prevSlug && prevSlug !== newSlug) {
      batch.delete(doc(db, 'nicknames', prevSlug));
    }
    if (existingClaim.exists() && existingClaim.data()?.uid === uid) {
      batch.update(doc(db, 'nicknames', newSlug), {
        displayName: cleanName,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(doc(db, 'nicknames', newSlug), {
        uid,
        displayName: cleanName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.update(doc(db, 'users', uid), {
      displayName: cleanName,
      nickSlug: newSlug,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'publicProfiles', uid), {
      displayName: cleanName,
      nickSlug: newSlug,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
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

async function fetchPublicProfileCached(uid, force = false) {
  const now = Date.now();
  const cached = publicProfileCache.get(uid);
  if (!force && cached && now - cached.fetchedAt < PUBLIC_CACHE_TTL_MS) {
    return cached.data;
  }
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

/**
 * Loads user's UID-anchored friendships & pending requests (1 bounded query, cached 20s).
 * Automatically resolves every friend's LATEST displayName from /publicProfiles/{uid}!
 */
export async function loadCloudSocialGraph(uid, force = false) {
  if (!db || !uid || !auth?.currentUser || auth.currentUser.uid !== uid) {
    return { friends: [], incomingRequests: [], outgoingRequests: [] };
  }
  const now = Date.now();
  if (!force && socialGraphCache.uid === uid && socialGraphCache.data && now - socialGraphCache.fetchedAt < SOCIAL_CACHE_TTL_MS) {
    return socialGraphCache.data;
  }

  let snap;
  try {
    const q = query(collection(db, 'friendships'), where('users', 'array-contains', uid), limit(100));
    snap = await getDocs(q);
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
  snap.forEach((docSnap) => {
    const d = docSnap.data();
    if (!d || !Array.isArray(d.users) || d.users.length !== 2) return;
    const otherUid = d.users[0] === uid ? d.users[1] : d.users[0];
    if (!otherUid || otherUid === uid) return;
    otherUids.add(otherUid);
    rows.push({ id: docSnap.id, otherUid, ...d });
  });

  // Resolve current display names for each friend (cached 5 min -> near-zero reads!)
  const profilesMap = new Map();
  await Promise.all(
    Array.from(otherUids).map(async (otherUid) => {
      const prof = await fetchPublicProfileCached(otherUid, force);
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

  // 1. Direct lookup on /nicknames/{slug} (1 read)
  const slug = toNickSlug(trimmed);
  try {
    const nickSnap = await getDoc(doc(db, 'nicknames', slug));
    if (nickSnap.exists()) {
      targetUid = nickSnap.data().uid;
      targetName = nickSnap.data().displayName || trimmed;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `nicknames/${slug}`);
  }

  // 2. Fallback: maybe caller passed a direct UID (e.g., from lobby context menu)
  if (!targetUid && /^[a-zA-Z0-9_\-]{10,128}$/.test(trimmed)) {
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
  publicProfileCache.clear();
}

/**
 * Updates online/offline presence heartbeat on /users/{uid} and /publicProfiles/{uid}.
 */
export async function updateCloudPresence(uid, online = true) {
  if (!db || !uid || !auth?.currentUser || auth.currentUser.uid !== uid) return;
  const nowMs = Date.now();
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), { lastOnline: nowMs, isOnline: !!online, updatedAt: serverTimestamp() });
    batch.update(doc(db, 'publicProfiles', uid), { lastOnline: nowMs, isOnline: !!online, updatedAt: serverTimestamp() });
    await batch.commit();
  } catch {}
}

/**
 * Admin-only: lists all registered Firestore user accounts (up to 200) with email, nickname, lastOnline & online status.
 */
export async function loadCloudAdminUsers() {
  if (!db || !auth?.currentUser || !isCloudAdminEmail(auth.currentUser.email)) {
    return [];
  }
  try {
    const q = query(collection(db, 'users'), limit(200));
    const snap = await getDocs(q);
    const out = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data() || {};
      const lastOnline = typeof d.lastOnline === 'number'
        ? d.lastOnline
        : (d.lastOnline?.toMillis ? d.lastOnline.toMillis() : (d.updatedAt?.toMillis ? d.updatedAt.toMillis() : 0));
      const createdAt = d.createdAt?.toMillis ? d.createdAt.toMillis() : 0;
      const online = isPresenceOnline(d.isOnline, lastOnline);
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
    const userPatch = { updatedAt: serverTimestamp() };
    const pubPatch = { updatedAt: serverTimestamp() };
    if (typeof patch.displayName === 'string' && patch.displayName.trim().length >= 2) {
      const cleanName = sanitizeDisplayName(patch.displayName);
      userPatch.displayName = cleanName;
      userPatch.nickSlug = toNickSlug(cleanName);
      pubPatch.displayName = cleanName;
      pubPatch.nickSlug = toNickSlug(cleanName);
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
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', targetUid), userPatch);
    batch.update(doc(db, 'publicProfiles', targetUid), pubPatch);
    await batch.commit();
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
    await deleteDoc(doc(db, 'users', targetUid));
    try { await deleteDoc(doc(db, 'publicProfiles', targetUid)); } catch {}
    publicProfileCache.delete(targetUid);
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err?.message || 'Errore eliminazione Firestore' };
  }
}

/**
 * Persistent Cloud Invites (/invites/{id}) so Admin (or friends) can invite anyone even on P2P/offline!
 */
export async function sendCloudInvite({ fromUid, fromName, toUid, roomId, isAdminInvite = false, mode = '' }) {
  if (!db || !auth?.currentUser || auth.currentUser.uid !== fromUid || !toUid || !roomId) {
    return { ok: false, reason: 'Firebase non pronto' };
  }
  const inviteId = `${fromUid.slice(0, 12)}_${toUid.slice(0, 12)}_${Date.now()}`;
  try {
    await setDoc(doc(db, 'invites', inviteId), {
      fromUid,
      fromName: sanitizeDisplayName(fromName, 'Operatore'),
      toUid: String(toUid).trim(),
      roomId: String(roomId).trim().slice(0, 40),
      isAdminInvite: !!isAdminInvite,
      mode: String(mode || '').slice(0, 24),
      createdAt: Date.now(),
    });
    return { ok: true, inviteId };
  } catch (err) {
    return { ok: false, reason: err?.message || 'Errore invio invito cloud' };
  }
}

export async function pollCloudInvites(myUid) {
  if (!db || !myUid || !auth?.currentUser || auth.currentUser.uid !== myUid) return [];
  try {
    const q = query(collection(db, 'invites'), where('toUid', '==', myUid), limit(20));
    const snap = await getDocs(q);
    const now = Date.now();
    const out = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data() || {};
      const createdAt = typeof d.createdAt === 'number' ? d.createdAt : 0;
      // Ignore & clean up invites older than 15 minutes
      if (createdAt && now - createdAt > 15 * 60 * 1000) {
        deleteDoc(doc(db, 'invites', docSnap.id)).catch(() => {});
        return;
      }
      out.push({
        id: docSnap.id,
        fromCode: d.fromUid,
        fromName: d.fromName || 'Operatore',
        roomId: d.roomId,
        isAdminInvite: !!d.isAdminInvite,
        mode: d.mode || '',
        createdAt,
      });
    });
    return out;
  } catch {
    return [];
  }
}

export async function deleteCloudInvite(inviteId) {
  if (!db || !inviteId || !auth?.currentUser) return;
  try {
    await deleteDoc(doc(db, 'invites', inviteId));
  } catch {}
}
