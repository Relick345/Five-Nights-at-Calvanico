// ============================================================================
// CALVANICO ROYALE — shared data & pure rules (no three.js: unit-tested in Node)
// Weapons by rarity, consumables, ammo, storm phases, ranked tiers, pickaxes, POIs.
// ============================================================================

export const ROYALE_MAP_SIZE = 1200; // metres, square island area centred on 0,0
export const ROYALE_ISLAND_RADIUS = 540;
export const ROYALE_MAX_HP = 100;
export const ROYALE_MAX_SHIELD = 100;
export const ROYALE_INV_SLOTS = 5;

export const RARITIES = [
  { id: 0, key: 'common', name: 'Comune', color: '#9ca3af', glow: '#d1d5db' },
  { id: 1, key: 'uncommon', name: 'Non Comune', color: '#3fae2a', glow: '#86efac' },
  { id: 2, key: 'rare', name: 'Raro', color: '#2f80ed', glow: '#93c5fd' },
  { id: 3, key: 'epic', name: 'Epico', color: '#a24bd8', glow: '#d8b4fe' },
  { id: 4, key: 'legendary', name: 'Leggendario', color: '#f0a020', glow: '#fde68a' },
];

export const AMMO_TYPES = {
  light: { name: 'Munizioni Leggere', short: 'LEGG.', color: '#93c5fd', stack: 999, pickup: 36 },
  medium: { name: 'Munizioni Medie', short: 'MEDIE', color: '#86efac', stack: 999, pickup: 30 },
  heavy: { name: 'Munizioni Pesanti', short: 'PES.', color: '#fca5a5', stack: 999, pickup: 6 },
  shells: { name: 'Cartucce', short: 'CART.', color: '#fde68a', stack: 999, pickup: 10 },
  rockets: { name: 'Razzi', short: 'RAZZI', color: '#fdba74', stack: 99, pickup: 4 },
};

// dmg/reload arrays are indexed by rarity (0..4). Spread in radians.
export const ROYALE_WEAPONS = {
  ar: {
    name: "Fucile d'Assalto", cls: 'ar', ammo: 'medium', auto: true,
    dmg: [30, 31, 33, 35, 36], rate: 5.5, mag: 30, reload: [2.7, 2.6, 2.5, 2.4, 2.2],
    spread: 0.008, bloom: 0.006, maxBloom: 0.05, headMult: 1.5, falloffStart: 50, falloffEnd: 160, minFalloff: 0.65,
    rarities: [0, 1, 2, 3, 4], weight: 26, zoom: 1.45, icon: 'ar',
  },
  smg: {
    name: 'Mitraglietta', cls: 'smg', ammo: 'light', auto: true,
    dmg: [16, 17, 18, 19, 20], rate: 12, mag: 30, reload: [2.3, 2.2, 2.1, 2.0, 1.8],
    spread: 0.014, bloom: 0.005, maxBloom: 0.06, headMult: 1.75, falloffStart: 20, falloffEnd: 60, minFalloff: 0.55,
    rarities: [0, 1, 2, 3, 4], weight: 20, zoom: 1.25, icon: 'smg',
  },
  pump: {
    name: 'Pompa Calvanico', cls: 'shotgun', ammo: 'shells', auto: false, pellets: 10,
    dmg: [92, 97, 102, 107, 112], rate: 0.75, mag: 5, reload: [4.8, 4.6, 4.4, 4.2, 4.0],
    spread: 0.075, bloom: 0, maxBloom: 0, headMult: 2.0, falloffStart: 8, falloffEnd: 28, minFalloff: 0.25,
    rarities: [0, 1, 2, 3, 4], weight: 20, zoom: 1.2, icon: 'pump',
  },
  tactical: {
    name: 'Fucile Tattico', cls: 'shotgun', ammo: 'shells', auto: false, pellets: 9,
    dmg: [72, 76, 80, 84, 88], rate: 1.5, mag: 8, reload: [5.4, 5.2, 5.0, 4.8, 4.6],
    spread: 0.085, bloom: 0, maxBloom: 0, headMult: 2.0, falloffStart: 7, falloffEnd: 24, minFalloff: 0.25,
    rarities: [0, 1, 2, 3], weight: 12, zoom: 1.2, icon: 'tactical',
  },
  pistol: {
    name: 'Pistola', cls: 'pistol', ammo: 'light', auto: false,
    dmg: [24, 25, 26, 28, 29], rate: 6.75, mag: 16, reload: [1.5, 1.45, 1.4, 1.3, 1.2],
    spread: 0.012, bloom: 0.01, maxBloom: 0.05, headMult: 2.0, falloffStart: 25, falloffEnd: 70, minFalloff: 0.6,
    rarities: [0, 1, 2], weight: 14, zoom: 1.3, icon: 'pistol',
  },
  sniper: {
    name: 'Cecchino Bolt', cls: 'sniper', ammo: 'heavy', auto: false,
    dmg: [100, 105, 110, 116, 121], rate: 0.33, mag: 1, reload: [3.0, 2.85, 2.7, 2.55, 2.4],
    spread: 0.0, bloom: 0.09, maxBloom: 0.09, hipSpread: 0.09, headMult: 2.5, falloffStart: 400, falloffEnd: 800, minFalloff: 1,
    rarities: [2, 3, 4], weight: 6, zoom: 4, scope: true, icon: 'sniper',
  },
  rocket: {
    name: 'Lanciarazzi', cls: 'rocket', ammo: 'rockets', auto: false, projectile: true,
    dmg: [0, 0, 0, 110, 121], rate: 0.75, mag: 1, reload: [3.2, 3.2, 3.2, 3.0, 2.8], splash: 4.8,
    spread: 0.004, bloom: 0, maxBloom: 0, headMult: 1, falloffStart: 999, falloffEnd: 999, minFalloff: 1,
    rarities: [3, 4], weight: 3, zoom: 1.2, icon: 'rocket', speed: 70,
  },
};

export const ROYALE_CONSUMABLES = {
  bandage: { name: 'Bende', icon: '🩹', rarity: 0, stack: 15, pickup: 5, use: 3.5, hp: 15, hpCap: 75 },
  medkit: { name: 'Kit Medico', icon: '🧰', rarity: 1, stack: 3, pickup: 1, use: 10, hp: 100, hpCap: 100 },
  minishield: { name: 'Mini Scudo', icon: '🔹', rarity: 1, stack: 6, pickup: 3, use: 2, sh: 25, shCap: 50 },
  shield: { name: 'Pozione Scudo', icon: '🧪', rarity: 2, stack: 3, pickup: 1, use: 5, sh: 50, shCap: 100 },
  espresso: { name: 'Espresso Calvanico', icon: '☕', rarity: 3, stack: 4, pickup: 2, use: 1, hp: 25, sh: 25, hpCap: 100, shCap: 100, split: true },
  grenade: { name: 'Granata', icon: '💣', rarity: 1, stack: 6, pickup: 3, use: 0, throwable: true, dmg: 100, splash: 5.5 },
};

export const ROYALE_MOVE = {
  walk: 5.0,
  sprint: 7.2,
  crouch: 2.9,
  adsMult: 0.62,
  jumpVel: 7.6,
  gravity: 24,
  fallSpeed: 38, // free-fall vertical speed (m/s)
  diveSpeed: 58,
  fallSteer: 20,
  gliderSpeed: 15,
  gliderSink: 7.5,
  autoGliderAt: 70, // metres above ground
  busHeight: 230,
  busSpeed: 42,
};

// Storm ("Blackout") phases: wait before closing, closing time, next radius, damage per second
export const STORM_PHASES = [
  { wait: 70, shrink: 55, radius: 350, dps: 1 },
  { wait: 50, shrink: 45, radius: 205, dps: 1 },
  { wait: 45, shrink: 38, radius: 122, dps: 2 },
  { wait: 35, shrink: 32, radius: 68, dps: 5 },
  { wait: 28, shrink: 28, radius: 34, dps: 8 },
  { wait: 22, shrink: 25, radius: 14, dps: 10 },
  { wait: 16, shrink: 22, radius: 0, dps: 12 },
];
export const STORM_START_RADIUS = 760;

export const ROYALE_TEAM_MODES = {
  solo: { name: 'Solo', size: 1 },
  duo: { name: 'Duo', size: 2 },
  trio: { name: 'Trio', size: 3 },
  squad: { name: 'Squadre', size: 4 },
};

// Points of interest: x/z in metres, r radius, kind drives the building style
export const ROYALE_POIS = [
  { id: 'scuola', name: 'Scuola Calvanico', x: -40, z: -30, r: 70, kind: 'school', houses: 4, big: 2 },
  { id: 'piazza', name: 'Calvanico Centro', x: 140, z: 60, r: 96, kind: 'city', houses: 0, big: 2 },
  { id: 'castello', name: 'Castello Diruto', x: -260, z: -250, r: 55, kind: 'castle', houses: 3, big: 1 },
  { id: 'pizzeria', name: 'Pizzeria Zio Benni', x: 270, z: -160, r: 58, kind: 'city', houses: 0, big: 1 },
  { id: 'cava', name: 'Cava dei Fossi', x: -330, z: 140, r: 60, kind: 'quarry', houses: 4, big: 0 },
  { id: 'porto', name: 'Porto Vecchio', x: 300, z: 300, r: 66, kind: 'harbor', houses: 6, big: 1 },
  { id: 'fattoria', name: 'Fattoria Gaudieri', x: -130, z: 300, r: 55, kind: 'farm', houses: 3, big: 1 },
  { id: 'chiesa', name: 'San Michele', x: 60, z: -300, r: 58, kind: 'city', houses: 0, big: 1 },
  { id: 'benzina', name: 'Stazione di Servizio', x: 380, z: 20, r: 35, kind: 'gas', houses: 2, big: 1 },
  { id: 'villette', name: 'Villette Fiorite', x: -250, z: -40, r: 60, kind: 'suburb', houses: 9, big: 0 },
  { id: 'officina', name: 'Officina GP', x: 120, z: 230, r: 45, kind: 'garage', houses: 2, big: 2 },
  { id: 'faro', name: 'Faro di Punta Nera', x: -60, z: -460, r: 35, kind: 'lighthouse', houses: 2, big: 0 },
];

export const ROYALE_PICKAXES = [
  { id: 'pick', name: 'Piccone del Custode', rarity: 0, head: '#9ca3af', handle: '#7c4a21', accent: '#e5e7eb', shape: 'pick' },
  { id: 'ladle', name: 'Mestolo dello Chef', rarity: 1, head: '#d1d5db', handle: '#1f2937', accent: '#f59e0b', shape: 'ladle' },
  { id: 'wrench', name: 'Chiave di Zio Benni', rarity: 2, head: '#60a5fa', handle: '#ef4444', accent: '#1e3a8a', shape: 'wrench' },
  { id: 'ruler', name: 'Righello del Prof', rarity: 2, head: '#facc15', handle: '#facc15', accent: '#111827', shape: 'ruler' },
  { id: 'guitar', name: 'Chitarra Rock', rarity: 3, head: '#b91c1c', handle: '#1f2937', accent: '#fde68a', shape: 'guitar' },
  { id: 'neon', name: 'Ascia al Neon', rarity: 3, head: '#22d3ee', handle: '#0f172a', accent: '#f0abfc', shape: 'axe', glow: true },
  { id: 'broom', name: 'Scopa del Bidello', rarity: 1, head: '#a16207', handle: '#78350f', accent: '#fde047', shape: 'broom' },
  { id: 'crown', name: 'Scettro Leggendario', rarity: 4, head: '#fbbf24', handle: '#7c2d12', accent: '#a855f7', shape: 'scepter', glow: true },
];

export function getPickaxe(id) {
  return ROYALE_PICKAXES.find((p) => p.id === id) || ROYALE_PICKAXES[0];
}

// How each pickaxe is earned (progression instead of a shop)
const PICKAXE_UNLOCKS = {
  pick: null,
  ladle: null,
  broom: { played: 1, label: 'Gioca 1 partita Royale' },
  wrench: { elims: 10, label: '10 eliminazioni totali' },
  ruler: { played: 10, label: 'Gioca 10 partite Royale' },
  guitar: { wins: 1, label: 'Vinci 1 partita (#1)' },
  neon: { best: 6, label: 'Raggiungi Oro I in Ranked' },
  crown: { best: 12, label: 'Raggiungi Diamante I in Ranked' },
};

export function pickaxeUnlock(id, rank) {
  const req = PICKAXE_UNLOCKS[id];
  if (!req) return { unlocked: true, label: 'Sbloccato' };
  const r = sanitizeRank(rank);
  const ok =
    (req.played === undefined || r.played >= req.played) &&
    (req.elims === undefined || r.elims >= req.elims) &&
    (req.wins === undefined || r.wins >= req.wins) &&
    (req.best === undefined || r.best >= req.best);
  return { unlocked: ok, label: req.label };
}

// ----------------------------------------------------------------------------
// RANKED
// ----------------------------------------------------------------------------
const RANK_FAMILIES = [
  { key: 'bronzo', name: 'Bronzo', color: '#c2794a', divs: 3 },
  { key: 'argento', name: 'Argento', color: '#cbd5e1', divs: 3 },
  { key: 'oro', name: 'Oro', color: '#fbbf24', divs: 3 },
  { key: 'platino', name: 'Platino', color: '#5eead4', divs: 3 },
  { key: 'diamante', name: 'Diamante', color: '#60a5fa', divs: 3 },
  { key: 'elite', name: 'Élite', color: '#e5e7eb', divs: 1 },
  { key: 'campione', name: 'Campione', color: '#f97316', divs: 1 },
  { key: 'leggenda', name: 'Leggenda Calvanico', color: '#c084fc', divs: 1 },
];

export const RANKED_TIERS = (() => {
  const out = [];
  RANK_FAMILIES.forEach((f, fi) => {
    for (let d = 0; d < f.divs; d++) {
      out.push({
        idx: out.length,
        family: f.key,
        familyIdx: fi,
        name: f.divs > 1 ? `${f.name} ${['I', 'II', 'III'][d]}` : f.name,
        color: f.color,
      });
    }
  });
  return out;
})();

export const RANK_TOP_IDX = RANKED_TIERS.length - 1;

export function sanitizeRank(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const idx = Math.max(0, Math.min(RANK_TOP_IDX, Math.floor(Number(r.idx) || 0)));
  const pct = Math.max(0, Math.min(idx === RANK_TOP_IDX ? 100000 : 99.9, Number(r.pct) || 0));
  return {
    idx,
    pct: Math.round(pct * 10) / 10,
    best: Math.max(idx, Math.min(RANK_TOP_IDX, Math.floor(Number(r.best) || 0))),
    played: Math.max(0, Math.floor(Number(r.played) || 0)),
    wins: Math.max(0, Math.floor(Number(r.wins) || 0)),
    elims: Math.max(0, Math.floor(Number(r.elims) || 0)),
  };
}

// Progress change (in % of a division) for one ranked match.
// Placement is worth more as the lobby shrinks; eliminations are worth less as you climb;
// entering a match costs more the higher you are.
export function computeRankedDelta({ rankIdx = 0, place = 50, total = 50, elims = 0, teamSize = 1 } = {}) {
  const n = Math.max(2, total);
  const p = Math.max(1, Math.min(n, place));
  const pctile = 1 - (p - 1) / (n - 1); // 1 = won
  const tierHard = rankIdx / RANK_TOP_IDX; // 0..1
  let placement = 0;
  if (p === 1) placement = 62;
  else if (pctile >= 0.9) placement = 34 + (pctile - 0.9) * 200;
  else if (pctile >= 0.75) placement = 20 + (pctile - 0.75) * 93;
  else if (pctile >= 0.5) placement = 8 + (pctile - 0.5) * 48;
  else placement = pctile * 14;
  const elimValue = Math.max(2.2, 9 - tierHard * 6) * (teamSize > 1 ? 0.85 : 1);
  const elimPts = Math.min(12, elims) * elimValue * (0.55 + pctile * 0.45);
  const entry = 6 + tierHard * 22;
  const raw = placement + elimPts - entry;
  return Math.round(raw * 10) / 10;
}

export function applyRankedDelta(rank, delta) {
  const r = sanitizeRank(rank);
  let idx = r.idx;
  let pct = r.pct + delta;
  let promoted = 0;
  if (idx === RANK_TOP_IDX) {
    pct = Math.max(0, pct);
  } else {
    while (pct >= 100 && idx < RANK_TOP_IDX) {
      pct -= 100;
      idx++;
      promoted++;
    }
    if (idx === RANK_TOP_IDX) pct = Math.max(0, pct);
    // no demotion between divisions: progress just bottoms out at 0
    pct = Math.max(0, pct);
  }
  return { ...r, idx, pct: Math.round(pct * 10) / 10, best: Math.max(r.best, idx), promoted };
}

// ----------------------------------------------------------------------------
// SEEDED RNG + HELPERS
// ----------------------------------------------------------------------------
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rollRarity(rnd, bias = 0) {
  // bias 0 = floor loot, 1 = chest, 2 = supply drop
  const w = bias >= 2 ? [0, 0, 30, 45, 25] : bias >= 1 ? [18, 34, 30, 13, 5] : [38, 32, 20, 8, 2];
  const tot = w.reduce((a, b) => a + b, 0);
  let x = rnd() * tot;
  for (let i = 0; i < w.length; i++) {
    x -= w[i];
    if (x <= 0) return i;
  }
  return 0;
}

export function rollWeapon(rnd, bias = 0) {
  const ids = Object.keys(ROYALE_WEAPONS);
  const rarity = rollRarity(rnd, bias);
  const pool = ids.filter((id) => ROYALE_WEAPONS[id].rarities.includes(rarity));
  const tot = pool.reduce((a, id) => a + ROYALE_WEAPONS[id].weight, 0);
  let x = rnd() * tot;
  for (const id of pool) {
    x -= ROYALE_WEAPONS[id].weight;
    if (x <= 0) return { kind: 'weapon', id, rarity };
  }
  return { kind: 'weapon', id: pool[0] || 'ar', rarity };
}

export function rollConsumable(rnd, bias = 0) {
  const table = bias >= 1
    ? [['shield', 18], ['minishield', 26], ['medkit', 14], ['bandage', 16], ['espresso', 10], ['grenade', 16]]
    : [['bandage', 30], ['minishield', 28], ['shield', 10], ['medkit', 8], ['espresso', 5], ['grenade', 19]];
  const tot = table.reduce((a, b) => a + b[1], 0);
  let x = rnd() * tot;
  for (const [id, w] of table) {
    x -= w;
    if (x <= 0) return { kind: 'item', id, count: ROYALE_CONSUMABLES[id].pickup };
  }
  return { kind: 'item', id: 'bandage', count: 5 };
}

export function weaponDamage(weaponId, rarity, dist, headshot) {
  const w = ROYALE_WEAPONS[weaponId];
  if (!w) return 0;
  const base = w.dmg[Math.max(0, Math.min(4, rarity))] || w.dmg[0];
  let fall = 1;
  if (dist > w.falloffStart) {
    const t = Math.min(1, (dist - w.falloffStart) / Math.max(1, w.falloffEnd - w.falloffStart));
    fall = 1 - t * (1 - w.minFalloff);
  }
  return base * fall * (headshot ? w.headMult : 1);
}

// Apply damage to shield first, then health. Returns the new values and what was dealt.
export function applyDamage(hp, sh, dmg) {
  const d = Math.max(0, dmg);
  const toShield = Math.min(sh, d);
  const toHp = Math.min(hp, d - toShield);
  return { hp: hp - toHp, sh: sh - toShield, dealtShield: toShield, dealtHp: toHp };
}

// Apply a consumable; returns null when it would do nothing (full HP etc.)
export function applyConsumable(itemId, hp, sh) {
  const c = ROYALE_CONSUMABLES[itemId];
  if (!c || c.throwable) return null;
  let nhp = hp;
  let nsh = sh;
  if (c.split) {
    let pool = (c.hp || 0) + (c.sh || 0);
    const hpRoom = Math.max(0, (c.hpCap || 100) - nhp);
    const toHp = Math.min(hpRoom, pool);
    nhp += toHp;
    pool -= toHp;
    nsh = Math.min(c.shCap || 100, nsh + pool);
  } else {
    if (c.hp) nhp = Math.max(nhp, Math.min(c.hpCap || 100, nhp + c.hp));
    if (c.sh) nsh = Math.max(nsh, Math.min(c.shCap || 100, nsh + c.sh));
  }
  if (nhp === hp && nsh === sh) return null;
  return { hp: nhp, sh: nsh };
}

// Pick the next safe circle fully inside the current one
export function nextStormCircle(cur, nextRadius, rnd, isLand = null) {
  const room = Math.max(0, cur.r - nextRadius);
  for (let tries = 0; tries < 30; tries++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd()) * room;
    const x = cur.x + Math.cos(a) * d;
    const z = cur.z + Math.sin(a) * d;
    if (!isLand || isLand(x, z) || tries === 29) return { x, z, r: nextRadius };
  }
  return { x: cur.x, z: cur.z, r: nextRadius };
}

export const ROYALE_BOT_SKILL = {
  easy: { aim: 0.32, react: 0.9, label: 'Facile' },
  normal: { aim: 0.46, react: 0.62, label: 'Normale' },
  hard: { aim: 0.6, react: 0.45, label: 'Difficile' },
  nightmare: { aim: 0.72, react: 0.32, label: 'Incubo' },
};

export const ROYALE_BOT_NAMES = {
  gaudieri: ['Gaudieri', 'Prof.Gaudieri', 'GaudiBot', 'Gaudieri_EXE'],
  votozero: ['Voto=0', 'VotoZero', 'Prof.Zero', 'Insufficiente'],
  ziobenni: ['ZioBenni', 'Benni_Party', 'ZioB', 'FestaBenni'],
  neko: ['Neko', 'NekoChan', 'Neko_Glitch', 'Miao'],
  diva: ['Diva', 'DivaStar', 'Diva_Neon', 'LaDiva'],
};

export function makeBotName(entityId, n) {
  const list = ROYALE_BOT_NAMES[entityId] || ROYALE_BOT_NAMES.gaudieri;
  return `${list[n % list.length]}${10 + ((n * 37) % 89)}`;
}

export function placementLabel(place) {
  return `#${place}`;
}
