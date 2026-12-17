export const GAME_TITLE = 'FIVE NIGHTS AT CALVANICO';
export const TILE_SIZE = 4;

// =========================================================
// SKIN BASE & ARMADIETTO PERSONALIZZABILE (LOCKER)
// =========================================================
export const SKINS = [
  { id: 'guard', name: 'Guardia', shirt: 0x264b82, pants: 0x161822, hat: 'cap', hatCol: 0x264b82, visor: null },
  { id: 'tech', name: 'Tecnico', shirt: 0xd97706, pants: 0x27272a, hat: 'helmet', hatCol: 0xfacc15, visor: null },
  { id: 'swat', name: 'Tattico', shirt: 0x18181b, pants: 0x09090b, hat: 'cap', hatCol: 0x111114, visor: 0x22c55e },
  { id: 'chef', name: 'Zio Benni Crew', shirt: 0x9b1c2c, pants: 0x3b4d36, hat: 'chef', hatCol: 0xf8fafc, visor: null },
  { id: 'detective', name: 'Detective', shirt: 0x6b4423, pants: 0x291d14, hat: 'fedora', hatCol: 0x4a2e16, visor: null },
  { id: 'cyborg', name: 'Cyborg', shirt: 0x64748b, pants: 0x334155, hat: 'none', hatCol: 0x475569, visor: 0x38bdf8 },
  { id: 'medic', name: 'Param. Emergenza', shirt: 0xe2e8f0, pants: 0x1e293b, hat: 'cap', hatCol: 0xdc2626, visor: null },
  { id: 'phantom', name: 'Spettro Notturno', shirt: 0x312e81, pants: 0x0f172a, hat: 'none', hatCol: 0x4338ca, visor: 0xc084fc },
  { id: 'hazmat', name: 'Tuta Biohazard', shirt: 0xeab308, pants: 0xca8a04, hat: 'helmet', hatCol: 0xfacc15, visor: 0x111827 },
  { id: 'royal', name: 'Guardia Reale', shirt: 0x7f1d1d, pants: 0x1c1917, hat: 'crown', hatCol: 0xfacc15, visor: null },
];

export const COSMETIC_HATS = [
  { id: 'default', name: 'Divisa Base', icon: '🧢' },
  { id: 'unicorn', name: 'Unicorno Magico', icon: '🦄' },
  { id: 'crown', name: 'Corona Reale', icon: '👑' },
  { id: 'party', name: 'Cappello Festa', icon: '🎉' },
  { id: 'viking', name: 'Elmo Vichingo', icon: '⚔️' },
  { id: 'cat', name: 'Orecchie Gatto', icon: '🐱' },
  { id: 'astro', name: 'Casco Spaziale', icon: '🧑‍🚀' },
  { id: 'cowboy', name: 'Cappello Cowboy', icon: '🤠' },
  { id: 'halo', name: 'Aureola Angelo', icon: '😇' },
  { id: 'devil', name: 'Corna Diavolo', icon: '😈' },
  { id: 'wizard', name: 'Cappello Mago', icon: '🧙' },
  { id: 'headphones', name: 'Cuffie Gaming', icon: '🎧' },
  { id: 'samurai', name: 'Elmo Samurai', icon: '⛩️' },
  { id: 'beret', name: 'Basco Tattico', icon: '🎖️' },
  { id: 'tophat', name: 'Cilindro Elegante', icon: '🎩' },
  { id: 'ushanka', name: 'Colbacco Artico', icon: '❄️' },
  { id: 'knight', name: 'Elmo Cavaliere', icon: '🛡️' },
  { id: 'none', name: 'Senza Cappello', icon: '🚫' },
];

export const COSMETIC_GLASSES = [
  { id: 'none', name: 'Nessuno', icon: '🚫' },
  { id: 'pixel', name: 'Pixel 8-Bit', icon: '🕶️' },
  { id: 'star', name: 'Occhiali Stella', icon: '⭐' },
  { id: 'spiral', name: 'Spirale Pazzi', icon: '🌀' },
  { id: 'laser', name: 'Visore Laser', icon: '⚡' },
  { id: 'heart', name: 'Cuori Rosa', icon: '💖' },
  { id: 'googly', name: 'Occhi Giganti', icon: '👀' },
  { id: '3d', name: 'Occhiali 3D', icon: '🎬' },
  { id: 'pirate', name: 'Benda Pirata', icon: '🏴‍☠️' },
  { id: 'cybermask', name: 'Maschera Neon', icon: '🤖' },
  { id: 'nvg', name: 'Visore Notturno', icon: '🟢' },
  { id: 'aviator', name: 'Aviator Oro', icon: '✈️' },
  { id: 'monocle', name: 'Monocolo Nobile', icon: '🧐' },
  { id: 'welder', name: 'Occhiali Saldatore', icon: '🥽' },
  { id: 'oni_mask', name: 'Maschera Oni', icon: '👹' },
];

export const COSMETIC_BACKS = [
  { id: 'none', name: 'Nessuno', icon: '🚫' },
  { id: 'angel_wings', name: "Ali d'Angelo", icon: '🪽' },
  { id: 'dragon_wings', name: 'Ali di Drago', icon: '🐉' },
  { id: 'jetpack', name: 'Jetpack Turbo', icon: '🚀' },
  { id: 'cape', name: 'Mantello Eroe', icon: '🦸' },
  { id: 'backpack', name: 'Zaino Scuola', icon: '🎒' },
  { id: 'katana', name: 'Doppie Katane', icon: '⚔️' },
  { id: 'shield', name: 'Scudo Antisommossa', icon: '🛡️' },
  { id: 'oxygen_tank', name: 'Bombole Ossigeno', icon: '🫧' },
  { id: 'guitar', name: 'Chitarra Rock', icon: '🎸' },
  { id: 'bat_wings', name: 'Ali Pipistrello', icon: '🦇' },
];

export const COSMETIC_COLORS = [
  { id: 'default', name: 'Originale', hex: null, css: 'linear-gradient(135deg,#334155,#64748b)' },
  { id: 'crimson', name: 'Rosso Fuoco', hex: 0xdc2626, css: '#dc2626' },
  { id: 'royal', name: 'Blu Elettrico', hex: 0x2563eb, css: '#2563eb' },
  { id: 'emerald', name: 'Verde Neon', hex: 0x16a34a, css: '#16a34a' },
  { id: 'gold', name: 'Oro Calvanico', hex: 0xeab308, css: '#eab308' },
  { id: 'violet', name: 'Viola Cyber', hex: 0x9333ea, css: '#9333ea' },
  { id: 'pink', name: 'Rosa Unicorno', hex: 0xec4899, css: '#ec4899' },
  { id: 'cyan', name: 'Ciano Ghiaccio', hex: 0x06b6d4, css: '#06b6d4' },
  { id: 'obsidian', name: 'Nero Stealth', hex: 0x0f172a, css: '#0f172a' },
  { id: 'snow', name: 'Bianco Artico', hex: 0xe2e8f0, css: '#e2e8f0' },
  { id: 'orange', name: 'Arancio Tattico', hex: 0xf97316, css: '#f97316' },
  { id: 'lime', name: 'Lime Radioattivo', hex: 0x84cc16, css: '#84cc16' },
  { id: 'bordeaux', name: 'Bordeaux Scuro', hex: 0x7f1d1d, css: '#7f1d1d' },
  { id: 'cobalt', name: 'Blu Notte', hex: 0x1d4ed8, css: '#1d4ed8' },
  { id: 'teal', name: 'Verde Petrolio', hex: 0x0f766e, css: '#0f766e' },
  { id: 'silver', name: 'Argento Cromo', hex: 0x94a3b8, css: '#94a3b8' },
];

export const COSMETIC_AURAS = [
  { id: 'none', name: 'Nessuna', icon: '🚫', color: null },
  { id: 'sparks', name: 'Scintille', icon: '⚡', color: 0x38bdf8 },
  { id: 'ember', name: 'Braci Fuoco', icon: '🔥', color: 0xf97316 },
  { id: 'frost', name: 'Cristalli Gelo', icon: '❄️', color: 0x7dd3fc },
  { id: 'cyber_ring', name: 'Anello Cyber', icon: '💠', color: 0x22d3ee },
  { id: 'shadow_mist', name: 'Ombra Oscura', icon: '🌑', color: 0xa855f7 },
  { id: 'golden_halo', name: 'Polvere Oro', icon: '✨', color: 0xfacc15 },
];

export const DEFAULT_CUSTOM = {
  hat: 'default',
  glasses: 'none',
  back: 'none',
  color: 'default',
  aura: 'none',
};

// =========================================================
// ARSENALE COMPLETO: 10 ARMI (scegli 2) + 5 UTILITY (1) + 5 OGGETTI (1)
// =========================================================
export const WEAPONS = {
  // --- ARMI (category: 'weapon') ---
  shotgun: {
    id: 'shotgun',
    category: 'weapon',
    name: 'Pompa M870',
    shortName: 'POMPA M870',
    icon: '💥',
    role: 'Rosa Pesante',
    desc: 'Fucile a pompa potente a 8 pallettoni: alto danno ravvicinato e forte spinta.',
    damage: 122,
    pointBlankBonus: 24,
    stunSec: 0,
    range: 16.5,
    cooldown: 0.96,
    knockback: 7.8,
    startAmmo: 7,
    maxAmmo: 16,
    ammoPerCrate: 4,
    noiseRange: 38,
    ffMult: 0.36,
  },
  double_barrel: {
    id: 'double_barrel',
    category: 'weapon',
    name: 'Doppietta Calvanico',
    shortName: 'DOPPIETTA',
    icon: '🔥',
    role: 'Danno Estremo',
    desc: 'Doppia canna devastante: spazza via i prof a bruciapelo, ma raggio corto.',
    damage: 168,
    pointBlankBonus: 36,
    stunSec: 0,
    range: 13.5,
    cooldown: 1.18,
    knockback: 10.5,
    startAmmo: 6,
    maxAmmo: 14,
    ammoPerCrate: 3,
    noiseRange: 44,
    ffMult: 0.35,
  },
  auto_shotgun: {
    id: 'auto_shotgun',
    category: 'weapon',
    name: 'Pompa Auto SPAS-12',
    shortName: 'SPAS-12',
    icon: '💢',
    role: 'Pompa Rapido',
    desc: 'Pompa semi-automatico a fuoco rapido: perfetto per respingere più prof insieme.',
    damage: 74,
    pointBlankBonus: 14,
    stunSec: 0,
    range: 15.0,
    cooldown: 0.38,
    knockback: 5.2,
    startAmmo: 12,
    maxAmmo: 28,
    ammoPerCrate: 6,
    rapid: true,
    noiseRange: 36,
    ffMult: 0.32,
  },
  rpg: {
    id: 'rpg',
    category: 'weapon',
    name: 'Lanciarazzi RPG-7',
    shortName: 'LANCIARAZZI',
    icon: '🚀',
    role: 'Esplosione Area',
    desc: 'Spara razzi esplosivi ad area (7.5m)! Devasta i prof e gli arredi... occhio al fuoco amico!',
    damage: 215,
    aoeRadius: 7.6,
    stunSec: 0,
    range: 32.0,
    cooldown: 1.95,
    knockback: 12.5,
    startAmmo: 3,
    maxAmmo: 7,
    ammoPerCrate: 2,
    isRocket: true,
    noiseRange: 54,
    ffMult: 0.34,
  },
  smg: {
    id: 'smg',
    category: 'weapon',
    name: 'Mitraglietta MP5',
    shortName: 'MITRA MP5',
    icon: '🔫',
    role: 'Fuoco Automatico',
    desc: 'Raffica velocissima a media distanza: scioglie gli HP dei prof durante gli inseguimenti.',
    damage: 26,
    stunSec: 0,
    range: 23.0,
    cooldown: 0.13,
    knockback: 1.4,
    startAmmo: 34,
    maxAmmo: 80,
    ammoPerCrate: 20,
    rapid: true,
    noiseRange: 32,
    ffMult: 0.38,
  },
  bow: {
    id: 'bow',
    category: 'weapon',
    name: 'Arco Tattico',
    shortName: 'ARCO',
    icon: '🏹',
    role: 'Silenzioso & Letale',
    desc: 'Frecce perforanti ad alto danno con ZERO rumore: colpisci senza attirare gli altri prof!',
    damage: 112,
    stunSec: 0,
    range: 30.0,
    cooldown: 0.84,
    knockback: 4.5,
    startAmmo: 10,
    maxAmmo: 24,
    ammoPerCrate: 6,
    isArrow: true,
    noiseRange: 4,
    ffMult: 0.38,
  },
  dagger: {
    id: 'dagger',
    category: 'weapon',
    name: 'Pugnale Tattico',
    shortName: 'PUGNALE',
    icon: '🗡️',
    role: 'Taglio Rapido ∞',
    desc: 'Colpi lampo silenziosi con sanguinamento critico! Munizioni infinite.',
    damage: 52,
    stunSec: 0,
    range: 3.3,
    cooldown: 0.32,
    knockback: 2.2,
    melee: true,
    noiseRange: 4,
    ffMult: 0.42,
  },
  knuckles: {
    id: 'knuckles',
    category: 'weapon',
    name: "Tirapugni d'Acciaio",
    shortName: 'TIRAPUGNI',
    icon: '🥊',
    role: 'Pugno Ravvicinato ∞',
    desc: 'Raffica di pugni pesanti: respinge subito i prof a bruciapelo! Infinito.',
    damage: 44,
    stunSec: 0,
    range: 3.0,
    cooldown: 0.38,
    knockback: 5.0,
    melee: true,
    noiseRange: 7,
    ffMult: 0.38,
  },
  bat: {
    id: 'bat',
    category: 'weapon',
    name: 'Mazza da Baseball',
    shortName: 'MAZZA',
    icon: '⚾',
    role: 'Mega Spinta ∞',
    desc: 'Mazza chiodata ad ampio arco: fa volare indietro i prof con un colpo! Infinita.',
    damage: 80,
    stunSec: 0,
    range: 4.1,
    cooldown: 0.72,
    knockback: 11.5,
    melee: true,
    noiseRange: 10,
    ffMult: 0.4,
  },
  crowbar: {
    id: 'crowbar',
    category: 'weapon',
    name: 'Piede di Porco',
    shortName: 'PIEDE PORCO',
    icon: '🪓',
    role: 'Corpo a Corpo ∞',
    desc: 'Munizioni infinite! Colpo pesante anti-endoscheletro che respinge i nemici.',
    damage: 68,
    stunSec: 0,
    range: 3.8,
    cooldown: 0.62,
    knockback: 5.4,
    melee: true,
    noiseRange: 11,
    ffMult: 0.4,
  },

  // --- UTILITY (category: 'utility') ---
  taser: {
    id: 'taser',
    category: 'utility',
    name: 'Taser Calvanico',
    shortName: 'TASER',
    icon: '⚡',
    role: 'Paralisi 2s',
    desc: 'Scarica elettrica rapida: blocca un animatronic per 2 secondi per darti tempo di mirare o fuggire.',
    damage: 28,
    stunSec: 2.0,
    range: 20.0,
    cooldown: 0.95,
    knockback: 2.2,
    startAmmo: 6,
    maxAmmo: 14,
    ammoPerCrate: 3,
    noiseRange: 18,
    ffMult: 0.25,
  },
  flashbang: {
    id: 'flashbang',
    category: 'utility',
    name: 'Granata Flash',
    shortName: 'FLASHBANG',
    icon: '💣',
    role: 'Stun Area 2.1s',
    desc: 'Lampo accecante ad area: disorienta brevemente (2.1s) gli animatronic entro 9.5m!',
    damage: 32,
    stunSec: 2.1,
    range: 12.0,
    aoeRadius: 9.5,
    cooldown: 1.35,
    knockback: 3.4,
    startAmmo: 3,
    maxAmmo: 7,
    ammoPerCrate: 2,
    throwable: true,
    noiseRange: 42,
    ffMult: 0.22,
  },
  trap: {
    id: 'trap',
    category: 'utility',
    name: 'Trappola Shock',
    shortName: 'TRAPPOLA',
    icon: '⚙️',
    role: 'Blocco 2.8s',
    desc: 'Piazzala nei corridoi: intrappola e fulmina chi la calpesta per 2.8 secondi.',
    damage: 45,
    stunSec: 2.8,
    range: 3.5,
    cooldown: 0.85,
    startAmmo: 3,
    maxAmmo: 6,
    ammoPerCrate: 2,
    isTrap: true,
    noiseRange: 8,
  },
  emp: {
    id: 'emp',
    category: 'utility',
    name: 'Dispositivo EMP',
    shortName: 'IMPULSO EMP',
    icon: '📡',
    role: 'Onda Elettrica 1.9s',
    desc: 'Impulso elettromagnetico attorno a te: rallenta e manda in tilt per 1.9s ogni prof entro 13m!',
    damage: 26,
    aoeRadius: 13.0,
    stunSec: 1.9,
    range: 13.0,
    cooldown: 1.7,
    knockback: 3.0,
    startAmmo: 2,
    maxAmmo: 5,
    ammoPerCrate: 1,
    isEmp: true,
    noiseRange: 30,
  },
  decoy: {
    id: 'decoy',
    category: 'utility',
    name: 'Radiolina Esca',
    shortName: 'RADIO ESCA',
    icon: '📻',
    role: 'Attira Nemici 10s',
    desc: 'Lancia una radio a tutto volume che attira via i prof dalla squadra per 10.5 secondi!',
    damage: 0,
    lureRange: 58,
    lureDuration: 10.5,
    range: 12.0,
    cooldown: 1.2,
    startAmmo: 3,
    maxAmmo: 6,
    ammoPerCrate: 2,
    isDecoy: true,
    noiseRange: 58,
  },

  // --- OGGETTI / CONSUMABILI (category: 'item') ---
  energy_drink: {
    id: 'energy_drink',
    category: 'item',
    name: 'Energy Drink Turbo',
    shortName: 'ENERGY DRINK',
    icon: '🥫',
    role: 'Scatto +50% (10s)',
    desc: 'Velocità turbo +50% e stamina infinita per 10 secondi! Ideale per seminare i prof.',
    cooldown: 1.2,
    startAmmo: 3,
    maxAmmo: 5,
    ammoPerCrate: 1,
    isItem: true,
    noiseRange: 5,
  },
  adrenaline: {
    id: 'adrenaline',
    category: 'item',
    name: 'Kit Adrenalina',
    shortName: 'ADRENALINA',
    icon: '💉',
    role: '+Auto-Rianima & Cura',
    desc: 'Aggiunge +1 carica di Auto-Rianimazione (max 3) e cura subito +40 HP!',
    cooldown: 1.4,
    startAmmo: 2,
    maxAmmo: 4,
    ammoPerCrate: 1,
    isItem: true,
    noiseRange: 4,
  },
  medkit_bag: {
    id: 'medkit_bag',
    category: 'item',
    name: 'Borsa Medica',
    shortName: 'BORSA MEDICA',
    icon: '🩹',
    role: 'Cura +75 HP',
    desc: 'Cura subito +75 HP a te e +40 HP ai compagni entro 4 metri!',
    cooldown: 1.5,
    startAmmo: 2,
    maxAmmo: 4,
    ammoPerCrate: 1,
    isItem: true,
    noiseRange: 4,
  },
  battery_pack: {
    id: 'battery_pack',
    category: 'item',
    name: 'Pacco Batterie',
    shortName: 'BATTERIE',
    icon: '🔋',
    role: '+85% Torcia',
    desc: 'Ricarica istantaneamente +85% la batteria della torcia e del tablet CCTV!',
    cooldown: 1.0,
    startAmmo: 3,
    maxAmmo: 5,
    ammoPerCrate: 1,
    isItem: true,
    noiseRange: 3,
  },
  ammo_pouch: {
    id: 'ammo_pouch',
    category: 'item',
    name: 'Cintura Munizioni',
    shortName: 'MUNIZIONI',
    icon: '🎒',
    role: 'Ricarica Tutto',
    desc: 'Ricarica sul campo i colpi delle tue 2 armi principali e della tua utility!',
    cooldown: 1.4,
    startAmmo: 2,
    maxAmmo: 4,
    ammoPerCrate: 1,
    isItem: true,
    noiseRange: 6,
  },
};

export const WEAPON_IDS_BY_CAT = {
  weapon: ['shotgun', 'double_barrel', 'auto_shotgun', 'rpg', 'smg', 'bow', 'dagger', 'knuckles', 'bat', 'crowbar'],
  utility: ['taser', 'flashbang', 'trap', 'emp', 'decoy'],
  item: ['energy_drink', 'adrenaline', 'medkit_bag', 'battery_pack', 'ammo_pouch'],
};

export const ALL_WEAPON_IDS = [
  ...WEAPON_IDS_BY_CAT.weapon,
  ...WEAPON_IDS_BY_CAT.utility,
  ...WEAPON_IDS_BY_CAT.item,
];
export const WEAPON_ORDER = ALL_WEAPON_IDS;
export const DEFAULT_LOADOUT_CONFIG = {
  weapons: ['shotgun', 'bat'],
  utility: 'taser',
  item: 'energy_drink',
};
export const DEFAULT_LOADOUT = ['shotgun', 'bat', 'taser', 'energy_drink'];
export const MAX_LOADOUT_SLOTS = 4;
export const DRAFT_DURATION_SEC = 30;

// =========================================================
// OGGETTI LANCIABILI CON FISICA REALE — ZERO DANNO HP, SPINTA PROPORZIONALE AL PESO!
// =========================================================
export const THROWABLE_PROP_TYPES = {
  chair: {
    id: 'chair',
    name: 'Sedia',
    icon: '🪑',
    weightLabel: 'Pesante',
    damage: 0,
    stunSec: 0,
    knockback: 5.8,
    speed: 14.5,
    upBoost: 3.8,
    shatterColor: 0x3b82f6,
    sound: 'wood',
    noiseRange: 28,
  },
  bottle: {
    id: 'bottle',
    name: 'Bottiglia di Vetro',
    icon: '🍾',
    weightLabel: 'Leggero',
    damage: 0,
    stunSec: 0,
    knockback: 1.4,
    speed: 19.0,
    upBoost: 4.5,
    shatterColor: 0x4ade80,
    sound: 'glass',
    noiseRange: 44,
  },
  extinguisher: {
    id: 'extinguisher',
    name: 'Estintore CO2',
    icon: '🧯',
    weightLabel: 'Massiccio · Cryo',
    damage: 0,
    aoeRadius: 5.8,
    stunSec: 1.65,
    freeze: true,
    knockback: 9.8,
    speed: 13.0,
    upBoost: 3.5,
    shatterColor: 0xe0f2fe,
    sound: 'boom',
    explosive: true,
    noiseRange: 48,
  },
  monitor: {
    id: 'monitor',
    name: 'Monitor CRT',
    icon: '🖥️',
    weightLabel: 'Massiccio',
    damage: 0,
    stunSec: 0,
    knockback: 7.8,
    speed: 12.8,
    upBoost: 3.4,
    shatterColor: 0x38bdf8,
    sound: 'glass',
    noiseRange: 38,
  },
  toolbox: {
    id: 'toolbox',
    name: 'Cassetta Attrezzi',
    icon: '🧰',
    weightLabel: 'Pesante',
    damage: 0,
    stunSec: 0,
    knockback: 4.9,
    speed: 14.0,
    upBoost: 3.6,
    shatterColor: 0xdc2626,
    sound: 'metal',
    noiseRange: 34,
  },
  pizza_stack: {
    id: 'pizza_stack',
    name: 'Scatola Pizza',
    icon: '🍕',
    weightLabel: 'Leggero',
    damage: 0,
    stunSec: 0,
    knockback: 1.1,
    speed: 18.0,
    upBoost: 4.2,
    shatterColor: 0xf59e0b,
    sound: 'wood',
    noiseRange: 22,
  },
  cake: {
    id: 'cake',
    name: 'Torta di Festa',
    icon: '🎂',
    weightLabel: 'Leggero',
    damage: 0,
    stunSec: 0,
    knockback: 1.5,
    speed: 16.5,
    upBoost: 4.1,
    shatterColor: 0xf472b6,
    sound: 'wood',
    noiseRange: 20,
  },
  lamp: {
    id: 'lamp',
    name: 'Lampada da Tavolo',
    icon: '🛋️',
    weightLabel: 'Medio',
    damage: 0,
    stunSec: 0,
    knockback: 2.6,
    speed: 16.0,
    upBoost: 3.9,
    shatterColor: 0xfef08a,
    sound: 'glass',
    noiseRange: 34,
  },
  books: {
    id: 'books',
    name: 'Pila di Libri',
    icon: '📚',
    weightLabel: 'Medio',
    damage: 0,
    stunSec: 0,
    knockback: 2.9,
    speed: 15.8,
    upBoost: 3.8,
    shatterColor: 0x60a5fa,
    sound: 'wood',
    noiseRange: 26,
  },
  trashbin: {
    id: 'trashbin',
    name: 'Cestino Metallico',
    icon: '🗑️',
    weightLabel: 'Pesante',
    damage: 0,
    stunSec: 0,
    knockback: 4.4,
    speed: 14.2,
    upBoost: 3.7,
    shatterColor: 0x94a3b8,
    sound: 'metal',
    noiseRange: 38,
  },
  speaker: {
    id: 'speaker',
    name: 'Cassa Audio',
    icon: '🔊',
    weightLabel: 'Pesante',
    damage: 0,
    stunSec: 0,
    knockback: 6.4,
    speed: 13.4,
    upBoost: 3.5,
    shatterColor: 0x334155,
    sound: 'metal',
    noiseRange: 46,
  },
  stool: {
    id: 'stool',
    name: 'Sgabello',
    icon: '🪑',
    weightLabel: 'Medio',
    damage: 0,
    stunSec: 0,
    knockback: 3.8,
    speed: 15.6,
    upBoost: 4.0,
    shatterColor: 0xd97706,
    sound: 'wood',
    noiseRange: 28,
  },
  vase: {
    id: 'vase',
    name: 'Vaso Ceramica',
    icon: '🏺',
    weightLabel: 'Medio',
    damage: 0,
    stunSec: 0,
    knockback: 2.2,
    speed: 17.8,
    upBoost: 4.3,
    shatterColor: 0xc084fc,
    sound: 'glass',
    noiseRange: 42,
  },
  crate: {
    id: 'crate',
    name: 'Cassa di Legno',
    icon: '📦',
    weightLabel: 'Massiccio',
    damage: 0,
    stunSec: 0,
    knockback: 8.6,
    speed: 12.2,
    upBoost: 3.2,
    shatterColor: 0xb45309,
    sound: 'wood',
    noiseRange: 36,
  },
};

export const TAUNT_LINES = [
  'PROF, NON MI PUÒ INTERROGARE!',
  'HO GIUSTIFICATO SUL REGISTRO!',
  'VIENI QUI SE HAI CORAGGIO!',
  'ZIO BENNI, NON PASSI NEL VICOLETTO!',
  'NON METTERMI VOTO ZERO!',
  'CALVANICO NON MI FERMERÀ!',
];

// =========================================================
// DIFFICOLTÀ REGOLABILE (BATTERIA + SPAWN OGGETTI + NEMICI)
// =========================================================
export const GAME_DIFFICULTIES = {
  easy: {
    id: 'easy',
    label: 'Facile',
    desc: 'Batteria lunga · Molti oggetti',
    batteryDrainMult: 0.55,
    itemSpawnMult: 1.45,
    ammoStartMult: 1.35,
    enemySpeedMult: 0.88,
    damageMult: 0.78,
  },
  normal: {
    id: 'normal',
    label: 'Normale',
    desc: 'Batteria standard · Oggetti bilanciati',
    batteryDrainMult: 1.0,
    itemSpawnMult: 1.0,
    ammoStartMult: 1.0,
    enemySpeedMult: 1.0,
    damageMult: 1.0,
  },
  hard: {
    id: 'hard',
    label: 'Difficile',
    desc: 'Batteria rapida · Pochi oggetti',
    batteryDrainMult: 1.5,
    itemSpawnMult: 0.7,
    ammoStartMult: 0.85,
    enemySpeedMult: 1.1,
    damageMult: 1.2,
  },
  nightmare: {
    id: 'nightmare',
    label: 'Incubo',
    desc: 'Batteria lampo · Risorse scarse',
    batteryDrainMult: 2.15,
    itemSpawnMult: 0.5,
    ammoStartMult: 0.72,
    enemySpeedMult: 1.2,
    damageMult: 1.4,
  },
};

// =========================================================
// ANIMATRONIC DI CALVANICO (ZIO BENNI GIGANTE!)
// =========================================================
export const ENTITIES = {
  gaudieri: {
    id: 'gaudieri',
    name: 'Prof. Gaudieri',
    role: 'Il Preside',
    archetype: 'Stalker implacabile',
    desc: 'Vista acuta e inseguimento costante. Ricorda la tua ultima posizione.',
    catchphrase: 'INTERROGAZIONE A SORPRESA!',
    faceTex: './assets/faces/gaudieri_face.png',
    cardImg: './assets/faces/gaudieri_card.jpg',
    accentColor: 0xff2b2b,
    cssColor: '#ff4242',
    scale: 1.04,
    isGiant: false,
    patrolSpeed: 3.1,
    chaseSpeed: 4.5,
    sightRange: 25,
    hearingMult: 1.05,
    stunMult: 1.0,
    maxHp: 130,
    koDuration: 14,
    attackDamage: 50,
    spawnTile: { col: 8, row: 14 },
  },
  votozero: {
    id: 'votozero',
    name: 'Prof. Voto=0',
    role: 'Il Giudice',
    archetype: 'Udito assoluto',
    desc: 'Sente ogni passo e corre subito verso esche sonore, vetri rotti e allarmi CCTV.',
    catchphrase: 'VOTO = 0! RIMANDATO!',
    faceTex: './assets/faces/votozero_face.png',
    cardImg: './assets/faces/votozero_card.jpg',
    accentColor: 0xf59e0b,
    cssColor: '#f59e0b',
    scale: 1.08,
    isGiant: false,
    patrolSpeed: 2.75,
    chaseSpeed: 4.05,
    sightRange: 18,
    hearingMult: 1.55,
    stunMult: 0.95,
    maxHp: 145,
    koDuration: 15,
    attackDamage: 55,
    spawnTile: { col: 3, row: 14 },
  },
  ziobenni: {
    id: 'ziobenni',
    name: 'Zio Benni GIGANTE',
    role: 'Il Colosso della Sedia',
    archetype: 'Gigante Inarrestabile',
    desc: 'ENORME! I suoi passi fanno tremare i corridoi, ma NON riesce a passare nei vicoletti stretti!',
    catchphrase: 'TAPPA FISSA DA ZIO BENNI!',
    faceTex: './assets/faces/ziobenni_face.png',
    cardImg: './assets/faces/ziobenni_card.jpg',
    accentColor: 0xdc2626,
    cssColor: '#ef4444',
    scale: 1.54,
    isGiant: true,
    patrolSpeed: 2.75,
    chaseSpeed: 4.45,
    sightRange: 21,
    hearingMult: 1.3,
    stunMult: 0.85,
    maxHp: 215,
    koDuration: 15,
    attackDamage: 68,
    spawnTile: { col: 15, row: 14 },
  },
  neko: {
    id: 'neko',
    name: 'Neko Gaudieri',
    role: "L'Ombra",
    archetype: 'Imboscata silenziosa',
    desc: 'Quasi silenziosa, attacca al buio. Debole a Flash Stun [Q], Flashbang e Taser.',
    catchphrase: 'MIAO... TI HO TROVATO!',
    faceTex: './assets/faces/neko_face.png',
    cardImg: './assets/faces/neko_card.jpg',
    accentColor: 0xf97316,
    cssColor: '#fb923c',
    scale: 0.96,
    isGiant: false,
    patrolSpeed: 3.4,
    chaseSpeed: 4.75,
    sightRange: 22,
    hearingMult: 1.15,
    stunMult: 1.55,
    maxHp: 100,
    koDuration: 13,
    attackDamage: 48,
    spawnTile: { col: 9, row: 18 },
  },
  diva: {
    id: 'diva',
    name: 'Diva Gaudieri',
    role: 'La Sirena',
    archetype: 'Effetto Sguardo',
    desc: 'Pattuglia ad occhi chiusi; fissarla la rallenta ma distorce la tua visuale.',
    catchphrase: 'GUARDAMI NEGLI OCCHI!',
    faceTex: './assets/faces/diva_closed_face.png',
    faceTexOpen: './assets/faces/diva_open_face.png',
    cardImg: './assets/faces/diva_card.jpg',
    accentColor: 0x38bdf8,
    cssColor: '#38bdf8',
    scale: 1.0,
    isGiant: false,
    patrolSpeed: 2.95,
    chaseSpeed: 4.85,
    sightRange: 23,
    hearingMult: 1.0,
    stunMult: 1.15,
    maxHp: 115,
    koDuration: 14,
    attackDamage: 52,
    spawnTile: { col: 16, row: 10 },
  },
};

export const ENTITY_ORDER = ['gaudieri', 'votozero', 'ziobenni', 'neko', 'diva'];

// =========================================================
// 5 NOTTI PROGRESSIVE (MAPPA PIÙ GRANDE + PIÙ OBIETTIVI + PIÙ COLPI)
// Legenda tile:
// # = Muro, . = Pavimento, P = Spawn Giocatori, V = Condotto Aria (accovacciato)
// a = Vicoletto Stretto (passano giocatori & normali, NON passa Zio Benni Gigante!)
// F = Quadro Elettrico, 1/2/3/4 = Chiavi, R/B/G/E = Porte (Rossa, Blu, Verde, Uscita)
// =========================================================
export const DIFFICULTIES = [
  {
    night: 1,
    label: 'Notte 1 — Ala Nord (16x16)',
    mapSizeLabel: '16x16 · 2 Chiavi · 1 Quadro',
    speedMult: 0.9,
    batteryDrainMult: 0.85,
    ammoScale: 1.0,
    defaultEntities: ['gaudieri', 'ziobenni'],
  },
  {
    night: 2,
    label: 'Notte 2 — Sala Feste (18x18)',
    mapSizeLabel: '18x18 · 3 Chiavi · 2 Quadri',
    speedMult: 0.98,
    batteryDrainMult: 0.95,
    ammoScale: 1.2,
    defaultEntities: ['gaudieri', 'votozero', 'ziobenni'],
  },
  {
    night: 3,
    label: 'Notte 3 — Campus Centrale (20x20)',
    mapSizeLabel: '20x20 · 3 Chiavi · 2 Quadri',
    speedMult: 1.05,
    batteryDrainMult: 1.05,
    ammoScale: 1.35,
    defaultEntities: ['gaudieri', 'votozero', 'ziobenni', 'neko'],
  },
  {
    night: 4,
    label: 'Notte 4 — Blackout Totale (22x22)',
    mapSizeLabel: '22x22 · 4 Chiavi · 3 Quadri',
    speedMult: 1.12,
    batteryDrainMult: 1.15,
    ammoScale: 1.55,
    defaultEntities: ['gaudieri', 'votozero', 'ziobenni', 'neko', 'diva'],
  },
  {
    night: 5,
    label: 'Notte 5 — Incubo Calvanico (26x26)',
    mapSizeLabel: '26x26 · 4 Chiavi · 4 Quadri',
    speedMult: 1.2,
    batteryDrainMult: 1.25,
    ammoScale: 1.85,
    defaultEntities: ['gaudieri', 'votozero', 'ziobenni', 'neko', 'diva'],
  },
];

export const NIGHT_MAPS = {
  1: [
    '################',
    '#P..#..F.......#',
    '#...#.....#..1.#',
    '#...V.....a....#',
    '#...#.....#....#',
    '#######..#######',
    '#.....#..#.....#',
    '#.2...R..#.....#',
    '#.....#..a.....#',
    '#######..#######',
    '#..............#',
    '#.##.##..##.##.#',
    '#....a....a....#',
    '#..............#',
    '#..............#',
    '#######E########',
  ],
  2: [
    '##################',
    '#P..#..F.........#',
    '#...#......#...1.#',
    '#...V......V.....#',
    '#...#......#.....#',
    '#######...########',
    '#.....#...#......#',
    '#.2...R...#...3..#',
    '#.....#...B......#',
    '#######...########',
    '#................#',
    '#.##.##.##.##.##.#',
    '#....a......a....#',
    '#.##.##.##.##.##.#',
    '#..F.............#',
    '#...##......##...#',
    '#................#',
    '########E#########',
  ],
  3: [
    '####################',
    '#P..#..F...........#',
    '#...#......#....1..#',
    '#...V......V.......#',
    '#...#......#.......#',
    '########...#########',
    '#......#...#.......#',
    '#.2....R...#....3..#',
    '#......#...B.......#',
    '########...#########',
    '#..................#',
    '#.##.##.####.##.##.#',
    '#....V...aa...V....#',
    '#.##.##.####.##.##.#',
    '#..................#',
    '#...##........##...#',
    '#F...#...aa...#....#',
    '#....#........#....#',
    '#..................#',
    '#########E##########',
  ],
  4: [
    '######################',
    '#P..#..F.............#',
    '#...#.......#.....1..#',
    '#...V.......V........#',
    '#...#.......#........#',
    '########....##########',
    '#......#....#........#',
    '#.2....R....#....3...#',
    '#......#....B........#',
    '########....##########',
    '#....................#',
    '#.##.##.####.##.##...#',
    '#....a...V....a......#',
    '#.##.##.####.##.##...#',
    '#........F...........#',
    '########....##########',
    '#......#....#...F....#',
    '#..4...G....#........#',
    '#......#....a........#',
    '########....##########',
    '#....................#',
    '##########E###########',
  ],
  5: [
    '##########################',
    '#P..#..F.................#',
    '#...#........#.......1...#',
    '#...V........V...........#',
    '#...#........#...........#',
    '#########....#############',
    '#.......#....#...........#',
    '#..2....R....#......3....#',
    '#.......#....B...........#',
    '#########....#############',
    '#........................#',
    '#.##.##.######.##.##.##..#',
    '#....a....V.......a......#',
    '#.##.##.######.##.##.##..#',
    '#.........F..............#',
    '#########....#############',
    '#.......#....#.....F.....#',
    '#..4....G....#...........#',
    '#.......#....a...........#',
    '#########....#############',
    '#........................#',
    '#...###..aaaa..###.......#',
    '#F....#........#.........#',
    '#.....#........#.........#',
    '#........................#',
    '############E#############',
  ],
};

// Active map live bindings (default Night 3 20x20 for full backward test compatibility)
export let ACTIVE_NIGHT = 3;
export let RAW_MAP = NIGHT_MAPS[3];
export let MAP_ROWS = RAW_MAP.length;
export let MAP_COLS = RAW_MAP[0].length;
export let ZONES = [];
export let LOCKERS = [];
export let BATTERY_SPOTS = [];
export let COFFEE_SPOTS = [];
export let AMMO_SPOTS = [];
export let MEDKIT_SPOTS = [];
export let THROWABLE_SPOTS = [];
export let FURNITURE_SPOTS = [];
export let SURFACE_SUPPLY_POOL = [];
export let CCTV_CAMERAS = [];
export let CEILING_VENT_SPOTS = [];
export let CHARGE_STATION = { x: 6.0, z: 4.42 };

function localToWorld(cx, cz, ry, lx, lz) {
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  return {
    x: cx + lx * c + lz * s,
    z: cz - lx * s + lz * c,
  };
}

function buildDynamicLayoutForMap(rawMap, night) {
  const rows = rawMap.length;
  const cols = rawMap[0].length;
  const openTiles = [];
  const wallFaces = []; // Every clean wall face of every open tile (supports corners properly!)

  const isChokeChar = (ch) => ch === 'R' || ch === 'B' || ch === 'G' || ch === 'E' || ch === 'V' || ch === 'a' || ch === 'F';
  const isNearChoke = (col, row) => {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const rr = row + dr;
        const cc = col + dc;
        if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) continue;
        if (isChokeChar(rawMap[rr][cc])) return true;
      }
    }
    return false;
  };

  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      const ch = rawMap[r][c];
      if (ch !== '.') continue;
      openTiles.push({ col: c, row: r });
      if (rawMap[r - 1][c] === '#') wallFaces.push({ col: c, row: r, dir: 'N', ry: 0, nx: 0, nz: -1 });
      if (rawMap[r + 1][c] === '#') wallFaces.push({ col: c, row: r, dir: 'S', ry: Math.PI, nx: 0, nz: 1 });
      if (rawMap[r][c - 1] === '#') wallFaces.push({ col: c, row: r, dir: 'W', ry: Math.PI / 2, nx: -1, nz: 0 });
      if (rawMap[r][c + 1] === '#') wallFaces.push({ col: c, row: r, dir: 'E', ry: -Math.PI / 2, nx: 1, nz: 0 });
    }
  }

  // Deterministic spread picker for evenly spacing lockers, wall brackets, etc.
  const pickSpread = (pool, count, seedOffset, minDistTiles = 3) => {
    const out = [];
    if (pool.length === 0) return out;
    const idx = seedOffset % pool.length;
    const step = Math.max(1, Math.floor(pool.length / Math.max(1, count + 2)));
    for (let tries = 0; tries < pool.length * 3 && out.length < count; tries++) {
      const cand = pool[(idx + tries * step) % pool.length];
      if (!out.some((o) => Math.hypot(o.col - cand.col, o.row - cand.row) < minDistTiles)) {
        out.push(cand);
      }
    }
    return out;
  };

  // Zones with both center (col,row) and bounding box (c1,c2,r1,r2)
  const zones = [
    { name: 'UFFICIO', col: 2, row: 2.2, c1: 1, c2: 3, r1: 1, r2: 4 },
    { name: 'ATRIO NORD', col: Math.floor(cols * 0.4), row: 2.4, c1: 5, c2: Math.floor(cols * 0.62), r1: 1, r2: 4 },
    { name: 'LAB SCIENZE', col: cols - 4, row: 2.4, c1: Math.floor(cols * 0.63), c2: cols - 2, r1: 1, r2: 4 },
    { name: 'AULA VOTO=0', col: 3.2, row: 7, c1: 1, c2: Math.floor(cols * 0.42), r1: 6, r2: 8 },
    { name: 'SALA FESTE ZIO BENNI', col: cols - 4.5, row: 7, c1: Math.floor(cols * 0.56), c2: cols - 2, r1: 6, r2: 8 },
    { name: 'CORRIDOIO', col: Math.floor(cols * 0.5), row: 10.5, c1: 1, c2: cols - 2, r1: 9, r2: Math.floor(rows * 0.68) },
    { name: 'ALA SUD', col: Math.floor(cols * 0.5), row: rows - 4, c1: 1, c2: cols - 2, r1: Math.floor(rows * 0.69), r2: rows - 2 },
    { name: 'USCITA', col: Math.floor(cols * 0.5), row: rows - 1.4, c1: Math.floor(cols * 0.4), c2: Math.floor(cols * 0.6), r1: rows - 1, r2: rows - 1 },
  ];

  const getZoneForTile = (col, row) => {
    for (const z of zones) {
      if (col >= z.c1 && col <= z.c2 && row >= z.r1 && row <= z.r2) return z.name;
    }
    return 'CORRIDOIO';
  };

  // Separate tile/wall-face claim trackers so wall brackets & floor furniture stay cleanly organized
  const usedFloorTiles = new Set();
  const usedWallFaces = new Set();
  const usedWallTiles = new Set();
  const claimFloor = (c, r) => usedFloorTiles.add(`${c},${r}`);
  const isFreeFloor = (c, r) => !usedFloorTiles.has(`${c},${r}`);
  const claimWallFace = (c, r, dir) => {
    usedWallFaces.add(`${c},${r},${dir}`);
    usedWallTiles.add(`${c},${r}`);
  };
  const isFreeWallFace = (c, r, dir) => !usedWallFaces.has(`${c},${r},${dir}`);

  // Keep immediate player spawn tiles (col 1-2, row 1-2) and security desk tile (col 2, row 1) clear of floor furniture
  claimFloor(1, 1);
  claimFloor(2, 1);
  claimFloor(1, 2);
  claimFloor(2, 2);
  // Keep North wall of col 1-2 row 1 reserved for Charge Station & Security Desk
  claimWallFace(1, 1, 'N');
  claimWallFace(2, 1, 'N');
  claimWallFace(3, 1, 'N');

  const safeOpenTiles = openTiles.filter((t) => !(t.row <= 3 && t.col <= 3) && !isNearChoke(t.col, t.row));
  const safeWallFaces = wallFaces.filter((w) => !(w.row <= 3 && w.col <= 3) && !isNearChoke(w.col, w.row));

  // 1) LOCKERS along clean corridor/room walls
  const lockerCount = Math.min(12, 6 + night);
  const lockerPicks = pickSpread(safeWallFaces, lockerCount, night * 5 + 1, 3.2);
  const lockers = lockerPicks.map((w, i) => {
    claimWallFace(w.col, w.row, w.dir);
    claimFloor(w.col, w.row);
    return {
      id: i,
      x: (w.col + 0.5) * TILE_SIZE + w.nx * 1.56,
      z: (w.row + 0.5) * TILE_SIZE + w.nz * 1.56,
      ry: w.ry,
    };
  });

  // Interior furniture, tabletop surface slots, floor companion spots, and throwables
  const furniture = [];
  const throwables = [];
  const surfaceSlots = []; // { x, y, z, ry, kind, zone, used }
  const medkitWallSlots = []; // { x, y, z, ry, zone, used }
  const floorAccentSlots = []; // realistic floor spots beside desks/tables/shelves for fallen bottles/trashbins/crates
  let propIdx = 0;

  const pushProp = (type, x, z, ry = 0, zone = 'CORRIDOIO', y = 0, surface = 'floor') => {
    throwables.push({ id: `prop_${propIdx++}`, type, x, y, z, ry, zone, surface });
  };

  const addSurface = (cx, cz, ry, lx, lz, y, kind, zone) => {
    const pt = localToWorld(cx, cz, ry, lx, lz);
    surfaceSlots.push({ x: pt.x, y, z: pt.z, ry, kind, zone, used: false });
  };

  const addFloorAccent = (cx, cz, ry, lx, lz, accentKind, zone, faceDelta = 0) => {
    const pt = localToWorld(cx, cz, ry, lx, lz);
    floorAccentSlots.push({ x: pt.x, z: pt.z, ry: ry + faceDelta, accentKind, zone, used: false });
  };

  // Pre-register real surfaces on the Security Office Desk (always at x=10.6, z=5.2, top y=0.895)
  surfaceSlots.push({ x: 10.48, y: 0.895, z: 5.5, ry: 0, kind: 'desk', zone: 'UFFICIO', used: false });
  surfaceSlots.push({ x: 9.88, y: 0.895, z: 5.45, ry: 0.2, kind: 'desk', zone: 'UFFICIO', used: false });
  floorAccentSlots.push({ x: 9.25, z: 5.25, ry: 0, accentKind: 'trashbin', zone: 'UFFICIO', used: false });

  // Place a furniture piece AND automatically register its tabletop/shelf/counter surfaces & floor companions!
  const addFurniture = (kind, x, z, ry, zone) => {
    furniture.push({ kind, x, z, ry, zone });

    if (kind === 'party_table' || kind === 'rug_table') {
      // Tabletop y = 0.845 (3 clean slots on table + tucked chairs around it)
      addSurface(x, z, ry, -0.52, 0.04, 0.845, 'tabletop', zone);
      addSurface(x, z, ry, 0.04, -0.08, 0.845, 'tabletop', zone);
      addSurface(x, z, ry, 0.42, 0.14, 0.845, 'tabletop', zone);
      // Two neat chairs tucked facing the table
      const c1 = localToWorld(x, z, ry, -0.45, 0.84);
      const c2 = localToWorld(x, z, ry, 0.45, -0.84);
      pushProp('chair', c1.x, c1.z, ry + Math.PI, zone, 0, 'floor');
      pushProp('chair', c2.x, c2.z, ry, zone, 0, 'floor');
      addFloorAccent(x, z, ry, -1.12, 0.55, 'floor_bottle', zone, 0);
    } else if (kind === 'dining_booth') {
      // Diner booth tabletop y = 0.82
      addSurface(x, z, ry, -0.36, 0.0, 0.82, 'tabletop', zone);
      addSurface(x, z, ry, 0.36, 0.0, 0.82, 'tabletop', zone);
      addFloorAccent(x, z, ry, 1.02, 0.3, 'floor_bottle', zone, 0);
    } else if (kind === 'restaurant_counter') {
      // Service counter top y = 0.96
      addSurface(x, z, ry, -0.78, 0.04, 0.96, 'counter', zone);
      addSurface(x, z, ry, 0.0, 0.04, 0.96, 'counter', zone);
      addSurface(x, z, ry, 0.78, 0.04, 0.96, 'counter', zone);
      addFloorAccent(x, z, ry, 1.38, 0.12, 'trashbin', zone, 0);
    } else if (kind === 'teacher_desk') {
      // Teacher / reception desk top y = 0.80
      addSurface(x, z, ry, -0.46, -0.05, 0.8, 'desk', zone);
      addSurface(x, z, ry, 0.44, 0.06, 0.8, 'desk', zone);
      const ch = localToWorld(x, z, ry, 0, 0.78);
      pushProp('chair', ch.x, ch.z, ry + Math.PI, zone, 0, 'floor');
      addFloorAccent(x, z, ry, 1.12, 0.1, 'trashbin', zone, 0);
    } else if (kind === 'desk_chair') {
      // Student school desk top y = 0.775
      addSurface(x, z, ry, -0.18, -0.02, 0.775, 'desk', zone);
      addSurface(x, z, ry, 0.24, 0.04, 0.775, 'desk', zone);
      const ch = localToWorld(x, z, ry, 0, 0.64);
      pushProp('chair', ch.x, ch.z, ry + Math.PI, zone, 0, 'floor');
    } else if (kind === 'lab_bench') {
      // Science lab bench top y = 0.93 (flasks sit along z=-0.26, leaving z=+0.15 clean!)
      addSurface(x, z, ry, -0.45, 0.16, 0.93, 'lab', zone);
      addSurface(x, z, ry, 0.42, 0.14, 0.93, 'lab', zone);
      const s1 = localToWorld(x, z, ry, -0.46, 0.76);
      const s2 = localToWorld(x, z, ry, 0.46, 0.76);
      pushProp('stool', s1.x, s1.z, ry, zone, 0, 'floor');
      if (night >= 2) pushProp('stool', s2.x, s2.z, ry, zone, 0, 'floor');
      addFloorAccent(x, z, ry, 1.15, 0.1, 'floor_monitor', zone, 0);
    } else if (kind === 'storage_shelf') {
      // Industrial rack middle shelf y = 0.98
      addSurface(x, z, ry, -0.38, 0.02, 0.98, 'shelf', zone);
      addSurface(x, z, ry, 0.38, 0.02, 0.98, 'shelf', zone);
      addFloorAccent(x, z, ry, 1.05, 0.18, 'crate', zone, 0);
      addFloorAccent(x, z, ry, -1.05, 0.18, 'toolbox_floor', zone, 0);
    } else if (kind === 'hall_bench') {
      // Waiting bench seat y = 0.48
      addSurface(x, z, ry, -0.45, 0.02, 0.48, 'bench', zone);
      addFloorAccent(x, z, ry, 1.15, 0.04, 'trashbin', zone, 0);
    } else if (kind === 'cabinet') {
      // Filing cabinet top y = 1.48
      addSurface(x, z, ry, 0, 0.02, 1.48, 'cabinet', zone);
    } else if (kind === 'vending') {
      addFloorAccent(x, z, ry, 0.85, 0.15, 'trashbin', zone, 0);
    } else if (kind === 'arcade') {
      addFloorAccent(x, z, ry, 0.72, 0.25, 'speaker', zone, 0);
    }
  };

  // Helper to place a wall-aligned fixture cleanly against a wall face
  const placeWallFixture = (w, kind, zone, depthOffset = 1.56) => {
    claimWallFace(w.col, w.row, w.dir);
    const x = (w.col + 0.5) * TILE_SIZE + w.nx * depthOffset;
    const z = (w.row + 0.5) * TILE_SIZE + w.nz * depthOffset;
    addFurniture(kind, x, z, w.ry, zone);
    return { x, z, ry: w.ry };
  };

  // Helper to mount a real Wall Fire Extinguisher Slot (and place the grab-able extinguisher INSIDE its cradle at y=0.86!)
  const placeExtinguisherWallSlot = (w, zone) => {
    claimWallFace(w.col, w.row, w.dir);
    const wx = (w.col + 0.5) * TILE_SIZE + w.nx * 1.86;
    const wz = (w.row + 0.5) * TILE_SIZE + w.nz * 1.86;
    furniture.push({ kind: 'extinguisher_slot', x: wx, z: wz, ry: w.ry, zone });
    // Extinguisher sits physically on the slot cradle shelf (local z=+0.01, y=0.86)
    const pt = localToWorld(wx, wz, w.ry, 0, 0.02);
    pushProp('extinguisher', pt.x, pt.z, w.ry, zone, 0.86, 'wall_slot');
  };

  // Helper to mount a real Wall First-Aid Cabinet Slot (medkit rests on its shelf at y=1.15!)
  const placeMedkitWallSlot = (w, zone) => {
    claimWallFace(w.col, w.row, w.dir);
    const wx = (w.col + 0.5) * TILE_SIZE + w.nx * 1.86;
    const wz = (w.row + 0.5) * TILE_SIZE + w.nz * 1.86;
    furniture.push({ kind: 'medkit_slot', x: wx, z: wz, ry: w.ry, zone });
    const pt = localToWorld(wx, wz, w.ry, 0, 0.04);
    medkitWallSlots.push({ x: pt.x, y: 1.15, z: pt.z, ry: w.ry, zone, used: false });
  };

  // =========================================================================
  // STRUCTURED ROOM-BY-ROOM INTERIOR DESIGN
  // =========================================================================

  // 0) UFFICIO (Security Office — makes the very first room feel rich & lived-in!)
  // NOTE: Placed first so FURNITURE_SPOTS[0] is always a solid floor-height cabinet/desk.
  const officeWalls = wallFaces.filter(
    (w) => getZoneForTile(w.col, w.row) === 'UFFICIO' && isFreeWallFace(w.col, w.row, w.dir) && !isNearChoke(w.col, w.row)
  );
  const officeWest = officeWalls.find((w) => w.dir === 'W' && w.row >= 2) || officeWalls[0];
  if (officeWest) placeWallFixture(officeWest, 'cabinet', 'UFFICIO', 1.56);
  const officeSouth = officeWalls.find((w) => w.dir === 'S' && isFreeWallFace(w.col, w.row, w.dir));
  if (officeSouth) placeWallFixture(officeSouth, 'bookshelf', 'UFFICIO', 1.66);
  const officeCorner = officeWalls.find((w) => isFreeWallFace(w.col, w.row, w.dir) && w.row >= 3);
  if (officeCorner) placeWallFixture(officeCorner, 'plant', 'UFFICIO', 1.5);

  // 1) AULA VOTO=0 — Real School Classroom (chalkboard at front, teacher desk, ordered rows of student desks!)
  {
    const zName = 'AULA VOTO=0';
    const zWalls = safeWallFaces.filter((w) => getZoneForTile(w.col, w.row) === zName && isFreeWallFace(w.col, w.row, w.dir));
    const northWalls = zWalls.filter((w) => w.dir === 'N').sort((a, b) => a.col - b.col);
    const sideWalls = zWalls.filter((w) => w.dir !== 'N');

    // Center chalkboard on north wall
    if (northWalls.length > 0) {
      const mid = northWalls[Math.floor(northWalls.length / 2)];
      placeWallFixture(mid, 'chalkboard', zName, 1.88);
      // Teacher desk right in front of the chalkboard!
      if (isFreeFloor(mid.col, mid.row)) {
        claimFloor(mid.col, mid.row);
        addFurniture('teacher_desk', (mid.col + 0.5) * TILE_SIZE, (mid.row + 0.5) * TILE_SIZE - 0.1, 0, zName);
      }
    }
    // Side walls: bookshelves & filing cabinets
    let wallAdded = 0;
    for (const w of sideWalls) {
      if (wallAdded >= 4) break;
      if (!isFreeWallFace(w.col, w.row, w.dir)) continue;
      placeWallFixture(w, wallAdded % 2 === 0 ? 'bookshelf' : 'cabinet', zName, wallAdded % 2 === 0 ? 1.66 : 1.56);
      wallAdded++;
    }
    // Structured rows of student desks facing the chalkboard (ry = 0)
    const classFloor = safeOpenTiles
      .filter((t) => getZoneForTile(t.col, t.row) === zName && isFreeFloor(t.col, t.row))
      .sort((a, b) => a.row - b.row || a.col - b.col);
    const maxDesks = Math.min(classFloor.length, 5 + night);
    for (let i = 0; i < maxDesks; i++) {
      const t = classFloor[i];
      claimFloor(t.col, t.row);
      // Place 2 neat student desks side-by-side on spacious center classroom tiles or 1 centered desk
      const cx = (t.col + 0.5) * TILE_SIZE;
      const cz = (t.row + 0.5) * TILE_SIZE;
      addFurniture('desk_chair', cx - 0.72, cz, 0, zName);
      if (i < 3) {
        addFurniture('desk_chair', cx + 0.78, cz, 0, zName);
      }
    }
  }

  // 2) LAB SCIENZE — Real Science Laboratory (parallel lab benches, chalkboard, storage racks, wall extinguisher!)
  {
    const zName = 'LAB SCIENZE';
    const zWalls = safeWallFaces.filter((w) => getZoneForTile(w.col, w.row) === zName && isFreeWallFace(w.col, w.row, w.dir));
    const northWalls = zWalls.filter((w) => w.dir === 'N').sort((a, b) => a.col - b.col);
    if (northWalls.length > 0) {
      placeWallFixture(northWalls[Math.floor(northWalls.length / 2)], 'chalkboard', zName, 1.88);
    }
    // Wall storage shelves & cabinets
    const remWalls = zWalls.filter((w) => isFreeWallFace(w.col, w.row, w.dir));
    const extWall = remWalls.find((w) => w.dir === 'E' || w.dir === 'S') || remWalls[0];
    if (extWall) placeExtinguisherWallSlot(extWall, zName);

    let shelfCount = 0;
    for (const w of remWalls) {
      if (shelfCount >= 4) break;
      if (!isFreeWallFace(w.col, w.row, w.dir)) continue;
      placeWallFixture(w, shelfCount % 2 === 0 ? 'storage_shelf' : 'cabinet', zName, 1.56);
      shelfCount++;
    }
    // Structured rows of parallel lab benches
    const labFloor = safeOpenTiles
      .filter((t) => getZoneForTile(t.col, t.row) === zName && isFreeFloor(t.col, t.row))
      .sort((a, b) => a.row - b.row || a.col - b.col);
    const benchPicks = pickSpread(labFloor, 4 + night, night * 13 + 3, 1.45);
    benchPicks.forEach((t) => {
      claimFloor(t.col, t.row);
      addFurniture('lab_bench', (t.col + 0.5) * TILE_SIZE, (t.row + 0.5) * TILE_SIZE, 0, zName);
    });
  }

  // 3) SALA FESTE ZIO BENNI — Real Restaurant & Pizzeria Party Hall!
  {
    const zName = 'SALA FESTE ZIO BENNI';
    const zWalls = safeWallFaces.filter((w) => getZoneForTile(w.col, w.row) === zName && isFreeWallFace(w.col, w.row, w.dir));
    const northWalls = zWalls.filter((w) => w.dir === 'N').sort((a, b) => a.col - b.col);
    const eastWalls = zWalls.filter((w) => w.dir === 'E').sort((a, b) => a.row - b.row);
    const southWalls = zWalls.filter((w) => w.dir === 'S').sort((a, b) => a.col - b.col);

    // Pizzeria service counter along north wall (like a real restaurant!)
    if (northWalls.length > 0) {
      placeWallFixture(northWalls[Math.floor(northWalls.length / 2)], 'restaurant_counter', zName, 1.44);
    }
    // Arcade cabinet row + vending machine along east/south wall
    let arcIdx = 0;
    for (const w of [...eastWalls, ...southWalls, ...northWalls]) {
      if (arcIdx >= 4) break;
      if (!isFreeWallFace(w.col, w.row, w.dir)) continue;
      const kind = arcIdx < 2 ? 'arcade' : arcIdx === 2 ? 'vending' : 'plant';
      placeWallFixture(w, kind, zName, kind === 'plant' ? 1.5 : 1.54);
      arcIdx++;
    }
    // Restaurant wall fire extinguisher slot!
    const restExt = zWalls.find((w) => isFreeWallFace(w.col, w.row, w.dir));
    if (restExt) placeExtinguisherWallSlot(restExt, zName);

    // Structured restaurant dining rows (aligned tables + cozy booths along west/south sides, ZERO floating clutter!)
    const partyFloor = safeOpenTiles
      .filter((t) => getZoneForTile(t.col, t.row) === zName && isFreeFloor(t.col, t.row))
      .sort((a, b) => a.row - b.row || a.col - b.col);
    const minPartyCol = partyFloor.length ? Math.min(...partyFloor.map((t) => t.col)) : 0;
    const minPartyRow = partyFloor.length ? Math.min(...partyFloor.map((t) => t.row)) : 0;
    // Place structured restaurant tables on neat checkerboard / aligned dining lanes with generous walkways
    const diningPicked = [];
    for (const t of partyFloor) {
      const dc = t.col - minPartyCol;
      const dr = t.row - minPartyRow;
      if (diningPicked.length >= 6 + night) break;
      const aligned = (dc % 2 === 0 && dr % 2 === 0) || (partyFloor.length <= 8 && (dc + dr) % 2 === 0);
      if (aligned && !diningPicked.some((p) => Math.abs(p.col - t.col) + Math.abs(p.row - t.row) <= 1)) {
        diningPicked.push(t);
      }
    }
    if (diningPicked.length < 4) {
      for (const t of partyFloor) {
        if (diningPicked.length >= 5) break;
        if (!diningPicked.includes(t) && !diningPicked.some((p) => Math.hypot(p.col - t.col, p.row - t.row) < 1.35)) {
          diningPicked.push(t);
        }
      }
    }
    diningPicked.forEach((t, i) => {
      claimFloor(t.col, t.row);
      const isEdge = t.col === minPartyCol || t.row === minPartyRow;
      const kind = i === 0 ? 'rug_table' : isEdge ? 'dining_booth' : 'party_table';
      addFurniture(kind, (t.col + 0.5) * TILE_SIZE, (t.row + 0.5) * TILE_SIZE, 0, zName);
    });
  }

  // 4) ATRIO NORD — Real Hall / Reception (reception counter near entrance wall, waiting benches against walls, plants!)
  {
    const zName = 'ATRIO NORD';
    const zWalls = safeWallFaces.filter((w) => getZoneForTile(w.col, w.row) === zName && isFreeWallFace(w.col, w.row, w.dir));
    const northWalls = zWalls.filter((w) => w.dir === 'N').sort((a, b) => a.col - b.col);
    // Dedicated Reception Counter flush near the Hall wall (NOT a random desk floating in the middle!)
    if (northWalls.length > 0) {
      const recW = northWalls[Math.floor(northWalls.length / 2)];
      placeWallFixture(recW, 'restaurant_counter', zName, 1.44);
    } else if (zWalls.length > 0) {
      placeWallFixture(zWalls[0], 'restaurant_counter', zName, 1.44);
    }
    const wallKinds = ['hall_bench', 'plant', 'vending', 'bookshelf', 'hall_bench', 'cabinet'];
    const remAtrioWalls = zWalls.filter((w) => isFreeWallFace(w.col, w.row, w.dir));
    const wallPicks = pickSpread(remAtrioWalls, 4 + Math.floor(night / 2), night * 23 + 2, 1.8);
    wallPicks.forEach((w, i) => {
      if (!isFreeWallFace(w.col, w.row, w.dir)) return;
      const k = wallKinds[i % wallKinds.length];
      placeWallFixture(w, k, zName, k === 'hall_bench' ? 1.62 : 1.56);
    });
    const lobbyExt = zWalls.find((w) => isFreeWallFace(w.col, w.row, w.dir));
    if (lobbyExt) placeExtinguisherWallSlot(lobbyExt, zName);
  }

  // 5) CORRIDOIO — Clean Navigable Hallways (STRICTLY wall-lined: benches, extinguishers, medkits, vending, plants, shelves)
  {
    const zName = 'CORRIDOIO';
    const zWalls = safeWallFaces.filter((w) => getZoneForTile(w.col, w.row) === zName && isFreeWallFace(w.col, w.row, w.dir));

    // Mount Wall Fire Extinguisher Slots evenly along corridor walls
    const corrExtCount = Math.min(4, 2 + Math.floor(night / 2));
    const extPicks = pickSpread(zWalls, corrExtCount, night * 31 + 4, 3.6);
    extPicks.forEach((w) => {
      if (isFreeWallFace(w.col, w.row, w.dir)) placeExtinguisherWallSlot(w, zName);
    });

    // Mount Wall First-Aid Cabinets along corridor walls
    const freeAfterExt = zWalls.filter((w) => isFreeWallFace(w.col, w.row, w.dir));
    const medWallPicks = pickSpread(freeAfterExt, 2 + Math.floor(night / 2), night * 37 + 9, 4.2);
    medWallPicks.forEach((w) => {
      if (isFreeWallFace(w.col, w.row, w.dir)) placeMedkitWallSlot(w, zName);
    });

    // Line remaining hallway walls with benches, vending machines, bookshelves, cabinets, plants (ZERO clutter in walkway!)
    const remCorrWalls = zWalls.filter((w) => isFreeWallFace(w.col, w.row, w.dir));
    const corrKinds = ['hall_bench', 'vending', 'bookshelf', 'plant', 'cabinet', 'hall_bench', 'storage_shelf'];
    const corrPicks = pickSpread(remCorrWalls, 6 + night * 2, night * 41 + 7, 2.0);
    corrPicks.forEach((w, i) => {
      if (!isFreeWallFace(w.col, w.row, w.dir)) return;
      const k = corrKinds[i % corrKinds.length];
      placeWallFixture(w, k, zName, k === 'hall_bench' ? 1.62 : 1.56);
    });
  }

  // 6) ALA SUD — South Cafeteria / Arcade & Storage Wing (structured booths, party tables, storage racks, wall slots!)
  {
    const zName = 'ALA SUD';
    const zWalls = safeWallFaces.filter((w) => getZoneForTile(w.col, w.row) === zName && isFreeWallFace(w.col, w.row, w.dir));

    // Wall extinguisher & first-aid cabinet in South Wing
    const southExtPicks = pickSpread(zWalls, 2 + Math.floor(night / 3), night * 47 + 3, 4.0);
    southExtPicks.forEach((w) => {
      if (isFreeWallFace(w.col, w.row, w.dir)) placeExtinguisherWallSlot(w, zName);
    });
    const southMedWall = zWalls.find((w) => isFreeWallFace(w.col, w.row, w.dir));
    if (southMedWall) placeMedkitWallSlot(southMedWall, zName);

    // Perimeter walls: storage shelves on west side, arcades & vending & restaurant counter on east/south side
    const remSouthWalls = zWalls.filter((w) => isFreeWallFace(w.col, w.row, w.dir));
    const southWallPicks = pickSpread(remSouthWalls, 6 + night * 2, night * 53 + 11, 2.0);
    southWallPicks.forEach((w, i) => {
      if (!isFreeWallFace(w.col, w.row, w.dir)) return;
      let k;
      if (w.col < cols * 0.45) {
        k = i % 3 === 0 ? 'storage_shelf' : i % 3 === 1 ? 'cabinet' : 'hall_bench';
      } else {
        k = i === 0 ? 'restaurant_counter' : i % 3 === 1 ? 'arcade' : i % 3 === 2 ? 'vending' : 'plant';
      }
      placeWallFixture(w, k, zName, k === 'restaurant_counter' ? 1.44 : k === 'hall_bench' ? 1.62 : 1.56);
    });

    // Structured Restaurant Dining & Storage Bay in South Wing (NO random school desks!)
    const southFloor = safeOpenTiles
      .filter((t) => getZoneForTile(t.col, t.row) === zName && isFreeFloor(t.col, t.row) && !usedWallTiles.has(`${t.col},${t.row}`))
      .sort((a, b) => a.row - b.row || a.col - b.col);
    const southCenterPicks = pickSpread(southFloor, 4 + night * 2, night * 59 + 1, 2.2);
    southCenterPicks.forEach((t, i) => {
      claimFloor(t.col, t.row);
      // West side = restaurant prep / dining booths, East side = dining hall tables
      const kind = t.col < cols * 0.42 ? (i % 2 === 0 ? 'dining_booth' : 'party_table') : i % 3 === 0 ? 'rug_table' : 'party_table';
      addFurniture(kind, (t.col + 0.5) * TILE_SIZE, (t.row + 0.5) * TILE_SIZE, 0, zName);
    });
  }

  // Guarantee at least 1 wall medkit slot even on compact Night 1
  if (medkitWallSlots.length === 0) {
    const anyWall = safeWallFaces.find((w) => isFreeWallFace(w.col, w.row, w.dir));
    if (anyWall) placeMedkitWallSlot(anyWall, getZoneForTile(anyWall.col, anyWall.row));
  }

  // =========================================================================
  // REALISTIC PICKUP PLACEMENT (ON TABLES, COUNTERS, DESKS, SHELVES & WALL CABINETS!)
  // =========================================================================
  const claimSurfaceSlots = (preferredKinds, count, seedOffset = 0, preferredZones = null) => {
    const picked = [];
    const tryList = (pool) => {
      if (!pool.length || picked.length >= count) return;
      const stride = Math.max(1, Math.floor(pool.length / Math.max(1, count - picked.length + 1)));
      let idx = seedOffset % pool.length;
      for (let step = 0; step < pool.length && picked.length < count; step++) {
        const s = pool[(idx + step * stride) % pool.length];
        if (!s.used && !picked.some((p) => Math.hypot(p.x - s.x, p.z - s.z) < 2.2)) {
          s.used = true;
          picked.push(s);
        }
      }
    };
    if (preferredZones) {
      tryList(surfaceSlots.filter((s) => !s.used && preferredKinds.includes(s.kind) && preferredZones.includes(s.zone)));
    }
    tryList(surfaceSlots.filter((s) => !s.used && preferredKinds.includes(s.kind)));
    tryList(surfaceSlots.filter((s) => !s.used));
    return picked;
  };

  const batCount = 4 + night;
  const coffeeCount = 4 + Math.floor(night / 2);
  const ammoCount = 4 + night * 2;
  const medkitCount = 3 + night;

  // COFFEES -> on party tables, restaurant counters, school/security desks, and benches!
  const coffeeSurfaces = claimSurfaceSlots(
    ['counter', 'tabletop', 'desk', 'bench'],
    coffeeCount,
    night * 17 + 1,
    ['UFFICIO', 'SALA FESTE ZIO BENNI', 'ATRIO NORD', 'AULA VOTO=0']
  );
  const coffees = coffeeSurfaces.map((s, i) => ({
    id: i,
    x: s.x,
    y: s.y,
    z: s.z,
    ry: s.ry,
    surface: s.kind,
  }));

  // BATTERIES -> on desks, lab benches, storage shelves, filing cabinets, hall benches!
  const batSurfaces = claimSurfaceSlots(
    ['desk', 'lab', 'shelf', 'cabinet', 'bench', 'counter'],
    batCount,
    night * 11 + 3
  );
  const bats = batSurfaces.map((s, i) => ({
    id: i,
    x: s.x,
    y: s.y,
    z: s.z,
    ry: s.ry,
    surface: s.kind,
  }));

  // MEDKITS -> inside real Wall First-Aid Cabinets FIRST, then on lab benches, desks & shelves!
  const medkits = [];
  for (const mw of medkitWallSlots) {
    if (medkits.length >= medkitCount) break;
    mw.used = true;
    medkits.push({
      id: medkits.length,
      x: mw.x,
      y: mw.y,
      z: mw.z,
      ry: mw.ry,
      surface: 'wall_slot',
    });
  }
  if (medkits.length < medkitCount) {
    const extraMeds = claimSurfaceSlots(['lab', 'shelf', 'desk', 'bench', 'tabletop'], medkitCount - medkits.length, night * 29 + 5);
    extraMeds.forEach((s) => {
      medkits.push({
        id: medkits.length,
        x: s.x,
        y: s.y,
        z: s.z,
        ry: s.ry,
        surface: s.kind,
      });
    });
  }

  // AMMO CRATES -> on storage shelves, lab benches, counters, desks, and neatly by walls!
  const ammoSurfaces = claimSurfaceSlots(['shelf', 'lab', 'counter', 'bench', 'desk', 'tabletop'], ammoCount, night * 23 + 2);
  const ammos = ammoSurfaces.map((s, i) => ({
    id: i,
    x: s.x,
    y: s.y,
    z: s.z,
    ry: s.ry,
    surface: s.kind,
  }));

  // =========================================================================
  // REALISTIC THROWABLE PROPS (ON TABLES, DESKS, COUNTERS, SHELVES + REAL FLOOR ACCENTS!)
  // =========================================================================
  const tabletopPoolsBySurface = {
    tabletop: ['bottle', 'pizza_stack', 'cake', 'bottle', 'lamp'],
    counter: ['pizza_stack', 'bottle', 'monitor', 'cake'],
    desk: ['monitor', 'books', 'lamp', 'bottle'],
    lab: ['bottle', 'monitor', 'toolbox', 'books'],
    shelf: ['toolbox', 'books', 'bottle', 'vase'],
    cabinet: ['vase', 'lamp', 'books'],
    bench: ['books', 'bottle', 'toolbox'],
  };

  // Populate ~72% of remaining free tabletops/desks/counters/shelves with matching elevated throwable props!
  // (Leave ~28% unused for SURFACE_SUPPLY_POOL so 5-8 player lobbies also get realistic tabletop extra spawns!)
  const freeSurfacesForProps = surfaceSlots.filter((s) => !s.used);
  const targetPropSurfaces = Math.max(8, Math.floor(freeSurfacesForProps.length * 0.72));
  for (let i = 0; i < targetPropSurfaces && i < freeSurfacesForProps.length; i++) {
    const s = freeSurfacesForProps[i];
    s.used = true;
    const pool = tabletopPoolsBySurface[s.kind] || ['bottle', 'books', 'lamp'];
    const pType = pool[(i + night) % pool.length];
    pushProp(pType, s.x, s.z, s.ry, s.zone, s.y, s.kind);
  }

  // Populate realistic floor companion props (trashbins beside desks/benches/vending, crates by storage shelves,
  // speakers by arcades, occasional fallen bottle or spare CRT monitor on the floor!)
  floorAccentSlots.forEach((fa, i) => {
    if (fa.used) return;
    if (fa.accentKind === 'trashbin' && i % 2 === 0) {
      fa.used = true;
      pushProp('trashbin', fa.x, fa.z, fa.ry, fa.zone, 0, 'floor');
    } else if (fa.accentKind === 'crate') {
      fa.used = true;
      pushProp('crate', fa.x, fa.z, fa.ry, fa.zone, 0, 'floor');
    } else if (fa.accentKind === 'speaker') {
      fa.used = true;
      pushProp('speaker', fa.x, fa.z, fa.ry, fa.zone, 0, 'floor');
    } else if (fa.accentKind === 'toolbox_floor' && i % 2 === 0) {
      fa.used = true;
      pushProp('toolbox', fa.x, fa.z, fa.ry, fa.zone, 0, 'floor');
    } else if (fa.accentKind === 'floor_bottle' && i % 3 === 0) {
      fa.used = true;
      pushProp('bottle', fa.x, fa.z, fa.ry, fa.zone, 0, 'floor');
    } else if (fa.accentKind === 'floor_monitor' && i % 2 === 0) {
      fa.used = true;
      pushProp('monitor', fa.x, fa.z, fa.ry, fa.zone, 0, 'floor');
    }
  });

  // Remaining unused tabletops/shelves + safe wall-side ledges for dynamic 2–8 player extra supply scaling
  const supplyPool = [
    ...surfaceSlots.filter((s) => !s.used).map((s) => ({ x: s.x, y: s.y, z: s.z, ry: s.ry, surface: s.kind })),
    ...medkitWallSlots.filter((s) => !s.used).map((s) => ({ x: s.x, y: s.y, z: s.z, ry: s.ry, surface: 'wall_slot' })),
    ...safeWallFaces
      .filter((w) => isFreeWallFace(w.col, w.row, w.dir))
      .map((w) => ({
        x: (w.col + 0.5) * TILE_SIZE + w.nx * 1.48,
        y: 0,
        z: (w.row + 0.5) * TILE_SIZE + w.nz * 1.48,
        ry: w.ry,
        surface: 'wall_floor',
      })),
  ];

  // =========================================================================
  // WALL-SAFE DYNAMIC CCTV CAMERAS (guaranteed open ceiling tile + clear sightline!)
  // =========================================================================
  const raySightScore = (col, row, dirX, dirZ) => {
    let steps = 0;
    for (let s = 1; s <= 10; s++) {
      const nc = col + Math.round(dirX * s);
      const nr = row + Math.round(dirZ * s);
      if (nr <= 0 || nr >= rows - 1 || nc <= 0 || nc >= cols - 1) break;
      const ch = rawMap[nr][nc];
      if (ch === '#') break;
      steps += ch === '.' || ch === 'a' ? 1 : 0.6;
    }
    return steps;
  };
  const pickBestYawForTile = (col, row) => {
    // Three.js camera looks down -Z when yaw=0 -> forward = (-sin(yaw), -cos(yaw))
    const dirs = [
      { yaw: 0, dx: 0, dz: -1 },
      { yaw: Math.PI, dx: 0, dz: 1 },
      { yaw: Math.PI / 2, dx: -1, dz: 0 },
      { yaw: -Math.PI / 2, dx: 1, dz: 0 },
      { yaw: Math.PI / 4, dx: -0.71, dz: -0.71 },
      { yaw: -Math.PI / 4, dx: 0.71, dz: -0.71 },
      { yaw: (3 * Math.PI) / 4, dx: -0.71, dz: 0.71 },
      { yaw: (-3 * Math.PI) / 4, dx: 0.71, dz: 0.71 },
    ];
    let best = dirs[0];
    let bestScore = -1;
    for (const d of dirs) {
      const sc = raySightScore(col, row, d.dx, d.dz);
      if (sc > bestScore) {
        bestScore = sc;
        best = d;
      }
    }
    return best;
  };
  const makeCamAt = (id, name, targetCol, targetRow) => {
    // Snap to closest open '.' tile with best visibility
    let bestTile = null;
    let bestMetric = -999;
    for (const t of openTiles) {
      const dist = Math.hypot(t.col - targetCol, t.row - targetRow);
      if (dist > 6) continue;
      const sight = pickBestYawForTile(t.col, t.row);
      const sightLen = raySightScore(t.col, t.row, sight.dx, sight.dz);
      const metric = sightLen * 1.4 - dist * 1.65;
      if (metric > bestMetric) {
        bestMetric = metric;
        bestTile = { col: t.col, row: t.row, yaw: sight.yaw, dx: sight.dx, dz: sight.dz };
      }
    }
    if (!bestTile) {
      const fb = openTiles[Math.min(openTiles.length - 1, Math.floor(openTiles.length * 0.5))] || { col: 5, row: 2 };
      const sight = pickBestYawForTile(fb.col, fb.row);
      bestTile = { col: fb.col, row: fb.row, yaw: sight.yaw, dx: sight.dx, dz: sight.dz };
    }
    // Mount slightly offset toward the back of the tile (away from look direction) for wide framing without wall clipping
    const cx = (bestTile.col + 0.5) * TILE_SIZE - bestTile.dx * 0.75;
    const cz = (bestTile.row + 0.5) * TILE_SIZE - bestTile.dz * 0.75;
    return {
      id,
      name,
      x: cx,
      y: 3.18,
      z: cz,
      yaw: bestTile.yaw,
      pitch: -0.24,
      zone: getZoneForTile(bestTile.col, bestTile.row),
    };
  };

  const cctvs = [
    makeCamAt(0, 'CAM-01 ATRIO NORD', Math.floor(cols * 0.36), 1),
    makeCamAt(1, 'CAM-02 LAB SCIENZE', cols - 2, 2),
    makeCamAt(2, 'CAM-03 SALA FESTE', Math.floor(cols * 0.78), 7),
    makeCamAt(3, 'CAM-04 CORRIDOIO CENTRALE', Math.floor(cols * 0.5), 10),
    makeCamAt(4, 'CAM-05 ALA SUD', Math.floor(cols * 0.22), Math.max(11, rows - 5)),
    makeCamAt(5, 'CAM-06 USCITA CALVANICO', Math.floor(cols * 0.5), rows - 2),
  ];

  // =========================================================================
  // CEILING VENT AMBUSH SPOTS (for smart Animatronic drop-down jumpscares!)
  // =========================================================================
  const ventCandidates = openTiles.filter((t) => {
    // Never right inside spawn office (col<=4, row<=4) or blocked choke
    if (t.col <= 4 && t.row <= 4) return false;
    if (isNearChoke(t.col, t.row)) return false;
    return true;
  });
  const ceilingVents = pickSpread(ventCandidates, 6 + night * 2, night * 61 + 7, 3.2).map((t, idx) => ({
    id: `cvent_${idx}`,
    col: t.col,
    row: t.row,
    x: (t.col + 0.5) * TILE_SIZE,
    z: (t.row + 0.5) * TILE_SIZE,
    zone: getZoneForTile(t.col, t.row),
  }));

  return { zones, lockers, bats, coffees, ammos, medkits, throwables, furniture, supplyPool, cctvs, ceilingVents };
}

export function setActiveNightMap(night = 3) {
  const n = Math.max(1, Math.min(5, parseInt(night, 10) || 1));
  ACTIVE_NIGHT = n;
  RAW_MAP = NIGHT_MAPS[n] || NIGHT_MAPS[3];
  MAP_ROWS = RAW_MAP.length;
  MAP_COLS = RAW_MAP[0].length;

  const built = buildDynamicLayoutForMap(RAW_MAP, n);
  ZONES = built.zones;
  LOCKERS = built.lockers;
  BATTERY_SPOTS = built.bats;
  COFFEE_SPOTS = built.coffees;
  AMMO_SPOTS = built.ammos;
  MEDKIT_SPOTS = built.medkits;
  THROWABLE_SPOTS = built.throwables;
  FURNITURE_SPOTS = built.furniture;
  SURFACE_SUPPLY_POOL = built.supplyPool;
  CCTV_CAMERAS = built.cctvs;
  CEILING_VENT_SPOTS = built.ceilingVents || [];
  CHARGE_STATION = { x: 6.0, z: 4.42 };

  // Update entity spawn tiles cleanly to valid bottom-half open tiles on any map size
  const spawnCandidates = [];
  for (let r = Math.floor(MAP_ROWS * 0.55); r < MAP_ROWS - 1; r++) {
    for (let c = 1; c < MAP_COLS - 1; c++) {
      if (RAW_MAP[r][c] === '.') spawnCandidates.push({ col: c, row: r });
    }
  }
  const fallbackTile = spawnCandidates[Math.floor(spawnCandidates.length / 2)] || { col: 8, row: MAP_ROWS - 3 };
  ENTITY_ORDER.forEach((id, idx) => {
    const pick =
      spawnCandidates[Math.floor(((idx + 0.5) / ENTITY_ORDER.length) * spawnCandidates.length)] || fallbackTile;
    ENTITIES[id].spawnTile = { col: pick.col, row: pick.row };
  });
  return { night: n, rows: MAP_ROWS, cols: MAP_COLS };
}

// Initialize default layout (Night 3 20x20)
setActiveNightMap(3);

// =========================================================
// PROGRESSIONE NOTTI (GRUPPO O TUTTI I SINGOLI)
// =========================================================
export function getGroupKeyFromMembers(members = []) {
  const codes = members
    .map((m) => String(m.code || '').trim().toUpperCase())
    .filter(Boolean)
    .sort();
  return codes.join('|') || 'SOLO';
}

export function isNightUnlockedForSquad(night, members = [], groupClearedMap = {}) {
  const n = parseInt(night, 10) || 1;
  if (n <= 1) return { unlocked: true, reason: '' };
  const requiredPrev = [];
  for (let k = 1; k < n; k++) requiredPrev.push(k);

  const gKey = getGroupKeyFromMembers(members);
  const groupCleared = Array.isArray(groupClearedMap[gKey]) ? groupClearedMap[gKey] : [];
  const groupHasAll = requiredPrev.every((k) => groupCleared.includes(k));
  if (groupHasAll) return { unlocked: true, reason: 'Sbloccata da questo gruppo!' };

  // Or ALL individual members in the squad have individually cleared 1..(n-1)
  if (members.length > 0) {
    const missingNames = [];
    for (const m of members) {
      const mCleared = Array.isArray(m.clearedNights) ? m.clearedNights : [];
      const hasAll = requiredPrev.every((k) => mCleared.includes(k));
      if (!hasAll) missingNames.push(m.name || m.code);
    }
    if (missingNames.length === 0) {
      return { unlocked: true, reason: 'Sbloccata da tutti i membri!' };
    }
    return {
      unlocked: false,
      reason: `Completa prima Notte ${n - 1} in gruppo (manca a: ${missingNames.slice(0, 2).join(', ')})`,
    };
  }

  return { unlocked: false, reason: `Completa prima Notte ${n - 1}!` };
}

// =========================================================
// FINALI BASATI SUL TEMPO DI FUGA
// =========================================================
export function getTimeBasedEnding(elapsedSec, night = 1, difficultyId = 'normal') {
  const diffLabel = (GAME_DIFFICULTIES[difficultyId] || GAME_DIFFICULTIES.normal).label;
  // Slightly more generous time brackets for larger nights (4-5)
  const bonus = Math.max(0, (night - 1) * 35);
  if (elapsedSec <= 150 + bonus) {
    return {
      rank: 'S+',
      badgeColor: '#facc15',
      title: 'FINALE LEGGENDARIO — FUGA FULMINEA!',
      msg: `Tempo record su Notte ${night} (${diffLabel})! Avete spazzato via l'Istituto Calvanico prima ancora che suonasse la campanella delle 06:00. Gaudieri e Zio Benni sono rimasti pietrificati!`,
    };
  }
  if (elapsedSec <= 270 + bonus) {
    return {
      rank: 'A',
      badgeColor: '#4ade80',
      title: 'FINALE EROICO — SOPRAVVISSUTI ALL’ALBA',
      msg: `Ottima coordinazione su Notte ${night} (${diffLabel})! Avete riattivato i quadri elettrici, aperto il cancello e lasciato l'incubo alle spalle.`,
    };
  }
  if (elapsedSec <= 420 + bonus) {
    return {
      rank: 'B',
      badgeColor: '#38bdf8',
      title: 'FINALE ALL’ULTIMO RESPIRO',
      msg: `Siete scampati per un soffio su Notte ${night} (${diffLabel})! Le batterie erano quasi a terra e i corridoi pieni di sangue, ma ce l'avete fatta.`,
    };
  }
  return {
    rank: 'C',
    badgeColor: '#fb923c',
    title: 'FINALE TRAUMATICO — NELLA NEBBIA',
    msg: `Fuga estenuante su Notte ${night} (${diffLabel})... siete usciti zoppicando alle prime luci del mattino mentre l'eco di "VOTO = 0" risuonava ancora nel cortile.`,
  };
}

export const SURVIVAL_TIPS = [
  'All’avvio hai 30 SECONDI per scegliere 2 Armi, 1 Utility e 1 Oggetto prima che arrivino i prof!',
  'Zio Benni ora è un GIGANTE ENORME: sfuggigli entrando nei vicoletti stretti gialli dove non riesce a passare!',
  'Afferra sedie, bottiglie, monitor ed estintori con [E] e LANCIALI con [R] o Click per spaccarli addosso ai prof!',
  'Attenzione al FUOCO AMICO: lanciarazzi, fucili a pompa e oggetti lanciati possono colpire anche i tuoi compagni!',
  'La Minimappa scopre solo le zone dove passate tu o i compagni, e NON mostra gli animatronic: fidati di torcia e orecchie!',
  'Riparando i Quadri Elettrici (F) si accendono davvero le luci dei corridoi vibrando e sfarfallando!',
  'Tieni premuto [E] da terra per usare il Kit Adrenalina e auto-rianimarti, oppure apri l’Armadietto in Lobby per mettere il corno da Unicorno!',
];

export function tileCenter(col, row) {
  return { x: (col + 0.5) * TILE_SIZE, z: (row + 0.5) * TILE_SIZE };
}

export function worldToGrid(x, z) {
  return { col: Math.floor(x / TILE_SIZE), row: Math.floor(z / TILE_SIZE) };
}

export function getTileAt(x, z) {
  const col = Math.floor(x / TILE_SIZE);
  const row = Math.floor(z / TILE_SIZE);
  if (row < 0 || row >= MAP_ROWS || col < 0 || col >= MAP_COLS) return '#';
  return RAW_MAP[row][col];
}

export function isWalkableTile(col, row, doors = null, isGiant = false) {
  if (row < 0 || row >= MAP_ROWS || col < 0 || col >= MAP_COLS) return false;
  const ch = RAW_MAP[row][col];
  if (ch === '#' || ch === 'V') return false;
  if (isGiant && ch === 'a') return false;
  if (ch === 'R' && doors && !doors.red) return false;
  if (ch === 'B' && doors && !doors.blue) return false;
  if (ch === 'G' && doors && !doors.green) return false;
  if (ch === 'E' && doors && !doors.exit) return false;
  return true;
}

export function findNearestWalkableTile(x, z, doors = null, isGiant = false) {
  const base = worldToGrid(x, z);
  const clampedCol = Math.max(1, Math.min(MAP_COLS - 2, base.col));
  const clampedRow = Math.max(1, Math.min(MAP_ROWS - 2, base.row));
  if (isWalkableTile(clampedCol, clampedRow, doors, isGiant)) {
    const ctr = tileCenter(clampedCol, clampedRow);
    return { col: clampedCol, row: clampedRow, x: ctr.x, z: ctr.z };
  }
  for (let rad = 1; rad <= 6; rad++) {
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        if (Math.abs(dr) !== rad && Math.abs(dc) !== rad) continue;
        const c = clampedCol + dc;
        const r = clampedRow + dr;
        if (isWalkableTile(c, r, doors, isGiant)) {
          const ctr = tileCenter(c, r);
          return { col: c, row: r, x: ctr.x, z: ctr.z };
        }
      }
    }
  }
  const fb = tileCenter(Math.floor(MAP_COLS / 2), Math.floor(MAP_ROWS / 2));
  return { col: Math.floor(MAP_COLS / 2), row: Math.floor(MAP_ROWS / 2), x: fb.x, z: fb.z };
}

export function findAllTiles(ch) {
  const res = [];
  for (let r = 0; r < MAP_ROWS; r++) {
    for (let c = 0; c < MAP_COLS; c++) {
      if (RAW_MAP[r][c] === ch) res.push({ col: c, row: r });
    }
  }
  return res;
}

export function findTileOrNull(ch) {
  const list = findAllTiles(ch);
  return list[0] || null;
}

export function findTile(ch) {
  const list = findAllTiles(ch);
  return list[0] || { col: 1, row: 1 };
}

export function isVentNorthSouth(col, row) {
  return row > 0 && RAW_MAP[row - 1][col] !== '#' && row < MAP_ROWS - 1 && RAW_MAP[row + 1][col] !== '#';
}

// =========================================================
// COLORI SQUADRA UNICI (HUD + MINIMAPPA + MARKER MURI)
// =========================================================
export const SQUAD_COLORS = [
  { id: 'cyan', hex: '#22d3ee', name: 'Ciano' },
  { id: 'emerald', hex: '#34d399', name: 'Smeraldo' },
  { id: 'amber', hex: '#fbbf24', name: 'Ambra' },
  { id: 'fuchsia', hex: '#e879f9', name: 'Magenta' },
  { id: 'coral', hex: '#fb7185', name: 'Corallo' },
  { id: 'violet', hex: '#a78bfa', name: 'Viola' },
  { id: 'lime', hex: '#a3e635', name: 'Lime' },
  { id: 'sky', hex: '#60a5fa', name: 'Azzurro' },
];

export function getSquadColorHex(playerOrIdx, fallbackIndex = 0) {
  if (typeof playerOrIdx === 'number') {
    return SQUAD_COLORS[Math.abs(playerOrIdx) % SQUAD_COLORS.length].hex;
  }
  if (playerOrIdx && typeof playerOrIdx.colorIdx === 'number') {
    return SQUAD_COLORS[Math.abs(playerOrIdx.colorIdx) % SQUAD_COLORS.length].hex;
  }
  const code = String(playerOrIdx?.code || playerOrIdx || '');
  if (code) {
    let hash = 0;
    for (let i = 0; i < code.length; i++) hash = (hash * 31 + code.charCodeAt(i)) >>> 0;
    return SQUAD_COLORS[hash % SQUAD_COLORS.length].hex;
  }
  return SQUAD_COLORS[Math.abs(fallbackIndex) % SQUAD_COLORS.length].hex;
}

// =========================================================
// LIVREE ARMI, UTILITY & OGGETTI (Tattiche, Oro, Carbonio, Neon, Animate)
// =========================================================
export const LIVERY_CATEGORIES = [
  { id: 'all', label: 'Tutte' },
  { id: 'tactical', label: 'Tattiche' },
  { id: 'gold', label: 'Oro & Metalli' },
  { id: 'carbon', label: 'Carbonio' },
  { id: 'neon', label: 'Neon' },
  { id: 'animated', label: 'Animate' },
];

export const WEAPON_LIVERIES = [
  {
    id: 'default',
    name: 'Originale Calvanico',
    category: 'tactical',
    swatch: 'linear-gradient(135deg, #272c38, #141720)',
    color: null,
  },
  // TATTICHE
  {
    id: 'tac_urban',
    name: 'Mimetica Urbana',
    category: 'tactical',
    swatch: 'linear-gradient(135deg, #475569 0%, #1e293b 50%, #94a3b8 100%)',
    pattern: 'camo_urban',
    color: 0x64748b,
    roughness: 0.62,
    metalness: 0.25,
  },
  {
    id: 'tac_desert',
    name: 'Tempesta Sabbia',
    category: 'tactical',
    swatch: 'linear-gradient(135deg, #d6b685 0%, #926c44 55%, #5c4028 100%)',
    pattern: 'camo_desert',
    color: 0xc8a472,
    roughness: 0.68,
    metalness: 0.18,
  },
  {
    id: 'tac_night',
    name: 'Operazioni Notturne',
    category: 'tactical',
    swatch: 'linear-gradient(135deg, #0f172a 0%, #1e3a5f 60%, #090d16 100%)',
    pattern: 'camo_night',
    color: 0x1e293b,
    roughness: 0.52,
    metalness: 0.38,
  },
  {
    id: 'tac_woodland',
    name: 'Foresta Tattica',
    category: 'tactical',
    swatch: 'linear-gradient(135deg, #14532d 0%, #3f6212 52%, #362516 100%)',
    pattern: 'camo_woodland',
    color: 0x365314,
    roughness: 0.64,
    metalness: 0.2,
  },
  {
    id: 'tac_arctic',
    name: 'Ghiaccio Artico',
    category: 'tactical',
    swatch: 'linear-gradient(135deg, #f8fafc 0%, #bae6fd 50%, #64748b 100%)',
    pattern: 'camo_arctic',
    color: 0xe2e8f0,
    roughness: 0.45,
    metalness: 0.28,
  },
  // ORO & METALLI
  {
    id: 'gold_24k',
    name: 'Oro 24 Karati',
    category: 'gold',
    swatch: 'linear-gradient(135deg, #fef08a 0%, #eab308 45%, #a16207 100%)',
    pattern: 'gold_engraved',
    color: 0xfacc15,
    emissive: 0x5c3700,
    emissiveIntensity: 0.28,
    roughness: 0.16,
    metalness: 0.96,
  },
  {
    id: 'gold_royal',
    name: 'Oro & Ossidiana',
    category: 'gold',
    swatch: 'linear-gradient(135deg, #18181b 0%, #f59e0b 48%, #09090b 100%)',
    pattern: 'gold_obsidian',
    color: 0xf59e0b,
    emissive: 0x3f2400,
    emissiveIntensity: 0.2,
    roughness: 0.2,
    metalness: 0.94,
  },
  {
    id: 'platinum_chrome',
    name: 'Platino Cromato',
    category: 'gold',
    swatch: 'linear-gradient(135deg, #f8fafc 0%, #94a3b8 50%, #e2e8f0 100%)',
    pattern: 'brushed_chrome',
    color: 0xe2e8f0,
    roughness: 0.12,
    metalness: 0.98,
  },
  {
    id: 'gold_damascus',
    name: 'Acciaio Damasco',
    category: 'gold',
    swatch: 'linear-gradient(135deg, #1e3a8a 0%, #c026d3 48%, #0f172a 100%)',
    pattern: 'gold_damascus',
    color: 0x6366f1,
    emissive: 0x312e81,
    emissiveIntensity: 0.32,
    roughness: 0.18,
    metalness: 0.92,
  },
  {
    id: 'gold_rose',
    name: 'Oro Rosa Reale',
    category: 'gold',
    swatch: 'linear-gradient(135deg, #fecdd3 0%, #e11d48 48%, #881337 100%)',
    pattern: 'gold_rose',
    color: 0xfda4af,
    emissive: 0x4c0519,
    emissiveIntensity: 0.24,
    roughness: 0.16,
    metalness: 0.95,
  },
  // CARBONIO
  {
    id: 'carbon_stealth',
    name: 'Fibra di Carbonio',
    category: 'carbon',
    swatch: 'repeating-linear-gradient(45deg, #181a22 0 6px, #2b303e 6px 12px)',
    pattern: 'carbon_weave',
    color: 0x262a34,
    roughness: 0.28,
    metalness: 0.68,
  },
  {
    id: 'carbon_crimson',
    name: 'Carbonio Cremisi',
    category: 'carbon',
    swatch: 'linear-gradient(135deg, #14161f 0%, #991b1b 60%, #1c1917 100%)',
    pattern: 'carbon_crimson',
    color: 0x991b1b,
    emissive: 0x5c0d0d,
    emissiveIntensity: 0.4,
    roughness: 0.24,
    metalness: 0.72,
  },
  {
    id: 'carbon_forged',
    name: 'Carbonio Forgiato',
    category: 'carbon',
    swatch: 'linear-gradient(135deg, #0f172a 0%, #334155 42%, #020617 100%)',
    pattern: 'carbon_forged',
    color: 0x1e293b,
    roughness: 0.22,
    metalness: 0.82,
  },
  {
    id: 'carbon_emerald',
    name: 'Carbonio Smeraldo',
    category: 'carbon',
    swatch: 'linear-gradient(135deg, #052e16 0%, #10b981 52%, #090d14 100%)',
    pattern: 'carbon_emerald',
    color: 0x10b981,
    emissive: 0x064e3b,
    emissiveIntensity: 0.42,
    roughness: 0.24,
    metalness: 0.74,
  },
  {
    id: 'carbon_gold',
    name: 'Carbonio & Oro',
    category: 'carbon',
    swatch: 'linear-gradient(135deg, #111827 0%, #f59e0b 52%, #1f2937 100%)',
    pattern: 'carbon_gold',
    color: 0xd97706,
    emissive: 0x451a03,
    emissiveIntensity: 0.3,
    roughness: 0.22,
    metalness: 0.84,
  },
  // NEON
  {
    id: 'neon_cyber',
    name: 'Cyber Ciano',
    category: 'neon',
    swatch: 'linear-gradient(135deg, #06b6d4 0%, #0f172a 55%, #22d3ee 100%)',
    pattern: 'neon_grid_cyan',
    color: 0x06b6d4,
    emissive: 0x00e5ff,
    emissiveIntensity: 0.82,
    roughness: 0.22,
    metalness: 0.56,
  },
  {
    id: 'neon_plasma',
    name: 'Plasma Magenta',
    category: 'neon',
    swatch: 'linear-gradient(135deg, #ec4899 0%, #3b0764 55%, #f43f5e 100%)',
    pattern: 'neon_grid_pink',
    color: 0xec4899,
    emissive: 0xe11d48,
    emissiveIntensity: 0.85,
    roughness: 0.22,
    metalness: 0.52,
  },
  {
    id: 'neon_toxic',
    name: 'Venom Tossico',
    category: 'neon',
    swatch: 'linear-gradient(135deg, #4ade80 0%, #052e16 55%, #a3e635 100%)',
    pattern: 'neon_grid_lime',
    color: 0x22c55e,
    emissive: 0x84cc16,
    emissiveIntensity: 0.82,
    roughness: 0.24,
    metalness: 0.48,
  },
  {
    id: 'neon_ultraviolet',
    name: 'Ultravioletto',
    category: 'neon',
    swatch: 'linear-gradient(135deg, #7c3aed 0%, #1e1b4b 50%, #e879f9 100%)',
    pattern: 'neon_ultraviolet',
    color: 0xa855f7,
    emissive: 0x9333ea,
    emissiveIntensity: 0.88,
    roughness: 0.2,
    metalness: 0.55,
  },
  {
    id: 'neon_inferno',
    name: 'Neon Inferno',
    category: 'neon',
    swatch: 'linear-gradient(135deg, #ef4444 0%, #1c1917 50%, #fb923c 100%)',
    pattern: 'neon_inferno',
    color: 0xf97316,
    emissive: 0xdc2626,
    emissiveIntensity: 0.88,
    roughness: 0.22,
    metalness: 0.54,
  },
  // ANIMATE
  {
    id: 'anim_magma',
    name: 'Magma Vulcanico',
    category: 'animated',
    swatch: 'linear-gradient(135deg, #f97316 0%, #dc2626 48%, #facc15 100%)',
    pattern: 'anim_magma',
    animated: 'magma',
    color: 0xff5500,
    emissive: 0xff3b00,
    emissiveIntensity: 1.0,
    roughness: 0.3,
    metalness: 0.38,
  },
  {
    id: 'anim_circuit',
    name: 'Circuito Hyper',
    category: 'animated',
    swatch: 'linear-gradient(135deg, #0284c7 0%, #0f172a 45%, #38bdf8 100%)',
    pattern: 'anim_circuit',
    animated: 'circuit',
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.95,
    roughness: 0.18,
    metalness: 0.68,
  },
  {
    id: 'anim_holo',
    name: 'Prisma Olografico',
    category: 'animated',
    swatch: 'linear-gradient(135deg, #38bdf8 0%, #c084fc 35%, #f472b6 70%, #facc15 100%)',
    pattern: 'anim_holo',
    animated: 'holo',
    color: 0xd8b4fe,
    emissive: 0xa855f7,
    emissiveIntensity: 0.85,
    roughness: 0.12,
    metalness: 0.9,
  },
  {
    id: 'anim_storm',
    name: 'Tempesta Elettrica',
    category: 'animated',
    swatch: 'linear-gradient(135deg, #1d4ed8 0%, #090d1f 50%, #93c5fd 100%)',
    pattern: 'anim_storm',
    animated: 'storm',
    color: 0x60a5fa,
    emissive: 0x3b82f6,
    emissiveIntensity: 0.95,
    roughness: 0.2,
    metalness: 0.66,
  },
  {
    id: 'anim_galaxy',
    name: 'Nebulosa Galattica',
    category: 'animated',
    swatch: 'linear-gradient(135deg, #0f172a 0%, #6d28d9 42%, #ec4899 72%, #38bdf8 100%)',
    pattern: 'anim_galaxy',
    animated: 'galaxy',
    color: 0x8b5cf6,
    emissive: 0x6d28d9,
    emissiveIntensity: 0.92,
    roughness: 0.16,
    metalness: 0.78,
  },
  {
    id: 'anim_matrix',
    name: 'Codice Matrix',
    category: 'animated',
    swatch: 'linear-gradient(135deg, #020617 0%, #16a34a 52%, #4ade80 100%)',
    pattern: 'anim_matrix',
    animated: 'matrix',
    color: 0x22c55e,
    emissive: 0x16a34a,
    emissiveIntensity: 0.96,
    roughness: 0.22,
    metalness: 0.6,
  },
  {
    id: 'anim_lava_gold',
    name: 'Oro Fuso Calvanico',
    category: 'animated',
    swatch: 'linear-gradient(135deg, #18181b 0%, #f59e0b 45%, #fef08a 100%)',
    pattern: 'anim_lava_gold',
    animated: 'lava_gold',
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.94,
    roughness: 0.16,
    metalness: 0.92,
  },
];

export const DEFAULT_LIVERIES = {
  weapon1: 'default',
  weapon2: 'default',
  utility: 'default',
  item: 'default',
};

export const DEFAULT_ARSENAL_PRESETS = [
  {
    name: 'Assalto',
    weapons: ['shotgun', 'bat'],
    utility: 'taser',
    item: 'energy_drink',
  },
  {
    name: 'Stealth',
    weapons: ['bow', 'dagger'],
    utility: 'decoy',
    item: 'battery_pack',
  },
  {
    name: 'Supporto',
    weapons: ['auto_shotgun', 'crowbar'],
    utility: 'flashbang',
    item: 'medkit_bag',
  },
];

export const LOBBY_EMOTES = [
  { id: 'wave', name: 'Saluto', icon: '👋', duration: 2.6 },
  { id: 'salute', name: 'Attenti', icon: '🫡', duration: 2.8 },
  { id: 'victory', name: 'Vittoria', icon: '🙌', duration: 3.0 },
  { id: 'dance', name: 'Ballo', icon: '🕺', duration: 3.6 },
  { id: 'tactical', name: 'Guardia', icon: '🎯', duration: 2.8 },
];

