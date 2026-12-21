export const GAME_TITLE = 'FIVE NIGHTS AT CALVANICO';
export const TILE_SIZE = 4;

// =========================================================
// SKIN BASE & ARMADIETTO PERSONALIZZABILE (LOCKER)
// =========================================================
// Highest playable night number (Night 6 = Istituto Devastato). Used by every progress sanitizer.
export const MAX_NIGHT_NUMBER = 6;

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

export const COSMETIC_PANTS = [
  { id: 'default', name: 'Classici Divisa', icon: '👖', hex: null, accent: null, style: 'classic' },
  { id: 'tuta_calvanico', name: 'Tuta Calvanico', icon: '🏃', hex: 0x111827, accent: 0xf5c518, style: 'tracksuit' },
  { id: 'jeans_strappati', name: 'Jeans Strappati', icon: '🧵', hex: 0x2563eb, accent: 0x93c5fd, style: 'jeans' },
  { id: 'cargo_tattici', name: 'Cargo Tattici', icon: '🪖', hex: 0x3f4f2f, accent: 0x1c2216, style: 'cargo' },
  { id: 'votozero_slacks', name: 'Pantaloni Voto Zero', icon: '📉', hex: 0x3b0a0a, accent: 0xef4444, style: 'stripe' },
  { id: 'pigiama_benni', name: 'Pigiama Zio Benni', icon: '🌙', hex: 0x1e3a5f, accent: 0x38bdf8, style: 'pajama' },
  { id: 'diva_sparkle', name: 'Leggings Diva', icon: '💃', hex: 0x9d174d, accent: 0xf472b6, style: 'neon' },
  { id: 'cyber_neon', name: 'Cyber Neon', icon: '⚡', hex: 0x0f172a, accent: 0x22d3ee, style: 'neon' },
  { id: 'oro_preside', name: 'Oro del Preside', icon: '👑', hex: 0xca8a04, accent: 0xfef08a, style: 'gold' },
  { id: 'mimetica', name: 'Mimetica Scuola', icon: '🌿', hex: 0x365314, accent: 0x65a30d, style: 'cargo' },
];

export const COSMETIC_SHOES = [
  { id: 'default', name: 'Anfibi Base', icon: '🥾', main: 0x101218, sole: 0x090b10, accent: 0x334155, style: 'boot' },
  { id: 'air_gaudieri_4', name: 'Air Gaudieri 4', icon: '👟', main: 0xf8fafc, sole: 0xdc2626, accent: 0xf5c518, style: 'air4' },
  { id: 'air_gaudieri_2', name: 'Air Gaudieri 2', icon: '🏀', main: 0x111827, sole: 0xf8fafc, accent: 0x38bdf8, style: 'air2' },
  { id: 'votozero_jordan', name: 'Voto Zero Jordan', icon: '🔥', main: 0x991b1b, sole: 0xf8fafc, accent: 0x111827, style: 'air4' },
  { id: 'benni_crocs', name: 'Zio Benni Crocs', icon: '🐊', main: 0x84cc16, sole: 0xecfccb, accent: 0x15803d, style: 'crocs' },
  { id: 'neko_slide', name: 'Neko Slide + Calze', icon: '🐱', main: 0xf472b6, sole: 0xfef2f2, accent: 0xffffff, style: 'slide' },
  { id: 'diva_heels', name: 'Diva Tacchi Neon', icon: '👠', main: 0xec4899, sole: 0x18181b, accent: 0xfde047, style: 'heels' },
  { id: 'stivali_bidello', name: 'Stivali Bidello', icon: '🧹', main: 0x78350f, sole: 0x1c1917, accent: 0xd97706, style: 'heavy_boot' },
  { id: 'ciabatte_corridoio', name: 'Ciabatte Corridoio', icon: '🩴', main: 0x2563eb, sole: 0xe2e8f0, accent: 0xfacc15, style: 'slide' },
  { id: 'mocassini_preside', name: 'Mocassini Preside', icon: '👞', main: 0x451a03, sole: 0x1c1917, accent: 0xf5c518, style: 'loafer' },
  { id: 'calvanico_runner', name: 'Calvanico Runner', icon: '⚡', main: 0x0ea5e9, sole: 0x22d3ee, accent: 0xfacc15, style: 'runner' },
];

export const COSMETIC_JACKETS = [
  { id: 'none', name: 'Nessuna (Gilet Base)', icon: '🚫', main: null, accent: null, style: 'none' },
  { id: 'bomber_calvanico', name: 'Bomber Calvanico', icon: '🧥', main: 0x1c2b1f, accent: 0xf5c518, style: 'bomber' },
  { id: 'hi_vis', name: 'Gilet Alta Visibilità', icon: '🦺', main: 0xf97316, accent: 0xfde047, style: 'hi_vis' },
  { id: 'felpa_cappuccio', name: 'Felpa con Cappuccio', icon: '🧣', main: 0x1e293b, accent: 0x38bdf8, style: 'hoodie' },
  { id: 'blazer_preside', name: 'Blazer del Preside', icon: '🎩', main: 0x111827, accent: 0xca8a04, style: 'blazer' },
  { id: 'pilota_vanta', name: 'Giacca da Pilota VANTA', icon: '🏍️', main: 0x450a0a, accent: 0xf8fafc, style: 'racer' },
];

export const DEFAULT_CUSTOM = {
  hat: 'default',
  glasses: 'none',
  back: 'none',
  color: 'default',
  aura: 'none',
  pants: 'default',
  shoes: 'default',
  jacket: 'none',
};

// =========================================================
// ARSENALE COMPLETO: 11 ARMI (scegli 2) + 5 UTILITY (1) + 5 OGGETTI (1)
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
    magSize: 7,
    reloadTime: 2.4,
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
    magSize: 2,
    reloadTime: 2.1,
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
    magSize: 8,
    reloadTime: 2.7,
  },
  pistol: {
    id: 'pistol',
    category: 'weapon',
    name: 'Pistola Calvanico 92FS',
    shortName: 'PISTOLA 92FS',
    icon: '🔫',
    role: 'Sidearm Affidabile',
    desc: 'Semi-automatica leggera e precisa: caricatore capiente, ricarica rapida, sempre affidabile.',
    damage: 38,
    pointBlankBonus: 0,
    stunSec: 0,
    range: 22.0,
    cooldown: 0.22,
    knockback: 2.4,
    startAmmo: 12,
    maxAmmo: 60,
    ammoPerCrate: 12,
    noiseRange: 30,
    ffMult: 0.5,
    magSize: 12,
    reloadTime: 1.4,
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
    magSize: 1,
    reloadTime: 3.1,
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
    magSize: 34,
    reloadTime: 1.7,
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
    desc: 'Colpi silenziosi d’emergenza ravvicinati! Munizioni infinite, danno contenuto.',
    damage: 24,
    stunSec: 0,
    range: 3.1,
    cooldown: 0.48,
    knockback: 1.4,
    melee: true,
    noiseRange: 4,
    ffMult: 0.36,
  },
  knuckles: {
    id: 'knuckles',
    category: 'weapon',
    name: "Tirapugni d'Acciaio",
    shortName: 'TIRAPUGNI',
    icon: '🥊',
    role: 'Pugno Difensivo ∞',
    desc: 'Colpi rapidi corpo a corpo per spingere indietro i prof. Munizioni infinite.',
    damage: 22,
    stunSec: 0,
    range: 2.9,
    cooldown: 0.56,
    knockback: 3.0,
    melee: true,
    noiseRange: 7,
    ffMult: 0.34,
  },
  bat: {
    id: 'bat',
    category: 'weapon',
    name: 'Mazza da Baseball',
    shortName: 'MAZZA',
    icon: '⚾',
    role: 'Spinta Difensiva ∞',
    desc: 'Mazza pesante ad ampio arco: respinge i prof a corto raggio senza consumare colpi.',
    damage: 36,
    stunSec: 0,
    range: 3.8,
    cooldown: 1.02,
    knockback: 5.2,
    melee: true,
    noiseRange: 11,
    ffMult: 0.36,
    chargeable: true,
    chargeTime: 1.1,
    chargeDamageMult: 2.2,
    chargeKnockbackMult: 1.9,
  },
  crowbar: {
    id: 'crowbar',
    category: 'weapon',
    name: 'Piede di Porco',
    shortName: 'PIEDE PORCO',
    icon: '🪓',
    role: 'Corpo a Corpo ∞',
    desc: 'Munizioni infinite! Colpo medio anti-endoscheletro per difendersi quando finisci i colpi.',
    damage: 32,
    stunSec: 0,
    range: 3.6,
    cooldown: 0.9,
    knockback: 3.8,
    melee: true,
    noiseRange: 11,
    ffMult: 0.36,
    chargeable: true,
    chargeTime: 0.95,
    chargeDamageMult: 2.0,
    chargeKnockbackMult: 1.7,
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
    magSize: 1,
    reloadTime: 1.3,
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
  weapon: ['shotgun', 'double_barrel', 'auto_shotgun', 'pistol', 'rpg', 'smg', 'bow', 'dagger', 'knuckles', 'bat', 'crowbar'],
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
// 6 NOTTI PROGRESSIVE (MAPPA PIÙ GRANDE + PIÙ OBIETTIVI + PIÙ COLPI)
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
  {
    night: 6,
    label: 'Notte 6 — Istituto Alberghiero (30x30)',
    mapSizeLabel: '30x30 · 4 Chiavi · 3 Quadri',
    speedMult: 1.3,
    batteryDrainMult: 1.35,
    ammoScale: 2.1,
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
  // Night 6 — Istituto Alberghiero Calvanico (hotel & cooking school):
  // classroom → red key → professional kitchen → blue key → pastry lab → green key →
  // exit hall + banquet room → gold key. All 3 fuses are reachable before the exit.
  6: [
    '##############################',
    '#....#........#.......#......#',
    '#.P..V....1...#.......V......#',
    '#F...#........#.......#......#',
    '#....#........#.......#......#',
    '###.#####.#######...#####.####',
    '#............................#',
    '######..#############R########',
    '#............#...............#',
    '#............#...............#',
    '#............#...............#',
    '#............#.......2.......#',
    '#............#...............#',
    '#............#...............#',
    '####.####a####################',
    '#............................#',
    '####.#########B#########.#####',
    '#........#.........#.........#',
    '#F.......#.........#.........#',
    '#........#....3....#........F#',
    '#........#.........#.........#',
    '#........#.........#.........#',
    '########################G#####',
    '#.............#..............#',
    '#.............#..............#',
    '#.............a..............#',
    '#.....4.......#..............#',
    '#.............#..............#',
    '#............................#',
    '####################E#########',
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
export let DECOR_SPOTS = []; // static (non-interactive) copies of throwable models
export let FLOOR_SURFACES = []; // [{ col, row, surface, overlay }] themed floor finish per tile
let FLOOR_SURFACE_MAP = new Map();

// Floor finish under a world position: themed rooms, 'metal' in vents, else the checker 'tile'
export function getFloorSurfaceAt(x, z) {
  const col = Math.floor(x / TILE_SIZE);
  const row = Math.floor(z / TILE_SIZE);
  return FLOOR_SURFACE_MAP.get(col + ',' + row) || 'tile';
}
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

// Explicit room plans: every room gets a purpose and is furnished for it.
// (Nights without a plan use the classic zone boxes below, mapped to themes.)
const NIGHT_ROOM_PLANS = {
  6: [
    { name: 'UFFICIO', theme: 'office', c1: 1, c2: 4, r1: 1, r2: 4 },
    { name: 'AULA TEORIA', theme: 'classroom', c1: 6, c2: 13, r1: 1, r2: 4, cam: true },
    { name: 'RECEPTION', theme: 'atrium', c1: 15, c2: 21, r1: 1, r2: 4, cam: true },
    { name: 'SPOGLIATOI', theme: 'lockers', c1: 23, c2: 28, r1: 1, r2: 4 },
    { name: 'RISTORANTE DIDATTICO', theme: 'restaurant', c1: 1, c2: 12, r1: 8, r2: 13, cam: true },
    { name: 'CUCINA PROFESSIONALE', theme: 'kitchen', c1: 14, c2: 28, r1: 8, r2: 13, cam: true },
    { name: 'DISPENSA', theme: 'pantry', c1: 1, c2: 8, r1: 17, r2: 21 },
    { name: 'PASTICCERIA', theme: 'pastry', c1: 10, c2: 18, r1: 17, r2: 21, cam: true },
    { name: 'SALA DEGUSTAZIONE', theme: 'restaurant', c1: 20, c2: 28, r1: 17, r2: 21 },
    { name: 'SALA BANCHETTI', theme: 'banquet', c1: 1, c2: 13, r1: 23, r2: 28 },
    { name: 'HALL USCITA', theme: 'exit_hall', c1: 15, c2: 28, r1: 23, r2: 28, cam: true },
  ],
};
// Classic zone names (Nights 1-5) → furnishing theme for the interior pass
const ZONE_THEMES = {
  UFFICIO: 'office',
  'ATRIO NORD': 'atrium',
  'LAB SCIENZE': 'lab',
  'AULA VOTO=0': 'classroom',
  'SALA FESTE ZIO BENNI': 'restaurant',
  'ALA SUD': 'cafeteria',
  CORRIDOIO: 'corridor',
};

// Room theme -> floor finish (drives the floor texture and the footstep sound)
const THEME_FLOOR_SURFACE = {
  restaurant: 'parquet',
  banquet: 'parquet',
  kitchen: 'kitchen_tile',
  pastry: 'pastry_tile',
  classroom: 'linoleum',
  office: 'linoleum',
  cafeteria: 'linoleum',
  atrium: 'marble',
  exit_hall: 'marble',
  pantry: 'epoxy',
  lockers: 'epoxy',
  lab: 'epoxy',
};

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
  const roomPlan = NIGHT_ROOM_PLANS[night] || null;
  if (roomPlan) {
    zones.length = 0;
    for (const z of roomPlan) zones.push({ ...z, col: (z.c1 + z.c2) / 2, row: (z.r1 + z.r2) / 2 });
  }
  const themeOfZone = (name) => {
    const z = zones.find((zz) => zz.name === name);
    return (z && z.theme) || ZONE_THEMES[name] || 'corridor';
  };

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

  // 1-tile-wide doorways/passages (walls on both opposite sides) must stay completely clear
  // (also openings up to 3 tiles wide cut through a wall line, e.g. double doors or an arch)
  const openRun = (c, r, dc, dr) => {
    let n = 0;
    for (let k = 1; k <= 3; k++) {
      const ch = rawMap[r + dr * k]?.[c + dc * k];
      if (!ch || ch === '#') break;
      n++;
    }
    return n;
  };
  const isPassageTile = (c, r) => {
    const isWall = (cc, rr) => (rawMap[rr]?.[cc] ?? '#') === '#';
    if ((isWall(c, r - 1) && isWall(c, r + 1)) || (isWall(c - 1, r) && isWall(c + 1, r))) return true;
    // Opening cut through a wall line: the open run across is ≤ 3 tiles, walls cap both ends,
    // and the space continues past those caps on either side (a wall line, not a small room).
    const gapAcross = (ax, ay, bx, by) => {
      const neg = openRun(c, r, -ax, -ay);
      const pos = openRun(c, r, ax, ay);
      if (1 + neg + pos > 3) return false;
      const e1 = [c - ax * (neg + 1), r - ay * (neg + 1)];
      const e2 = [c + ax * (pos + 1), r + ay * (pos + 1)];
      if (!isWall(...e1) || !isWall(...e2)) return false;
      return [e1, e2].some(([ex, ey]) => !isWall(ex + bx, ey + by) || !isWall(ex - bx, ey - by));
    };
    if (!isWall(c, r - 1) && !isWall(c, r + 1) && gapAcross(1, 0, 0, 1)) return true;
    if (!isWall(c - 1, r) && !isWall(c + 1, r) && gapAcross(0, 1, 1, 0)) return true;
    return false;
  };

  const safeOpenTiles = openTiles.filter(
    (t) => !(t.row <= 3 && t.col <= 3) && !isNearChoke(t.col, t.row) && !isPassageTile(t.col, t.row)
  );
  const safeWallFaces = wallFaces.filter(
    (w) => !(w.row <= 3 && w.col <= 3) && !isNearChoke(w.col, w.row) && !isPassageTile(w.col, w.row)
  );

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
    } else if (kind === 'kitchen_island') {
      // Stainless work top y = 0.95 (cutting board sits at the -x end)
      addSurface(x, z, ry, -0.1, 0.18, 0.95, 'counter', zone);
      addSurface(x, z, ry, 0.72, 0.1, 0.95, 'counter', zone);
      addFloorAccent(x, z, ry, 1.5, 0.2, 'trashbin', zone, 0);
    } else if (kind === 'stove_range') {
      addSurface(x, z, ry, -0.45, 0.2, 0.95, 'counter', zone);
    } else if (kind === 'fridge') {
      addSurface(x, z, ry, 0, 0.0, 2.06, 'cabinet', zone);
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

  // =========================================================================
  // THEMED ROOM PASS — fill every room with furniture that makes sense for it,
  // on a 2-tile grid so there is always a 4m aisle between pieces.
  // =========================================================================
  const WALL_SETS = {
    classroom: ['bookshelf', 'cabinet', 'bookshelf', 'plant'],
    lab: ['storage_shelf', 'cabinet', 'storage_shelf'],
    restaurant: ['dining_booth', 'plant', 'dining_booth', 'vending', 'dining_booth'],
    cafeteria: ['dining_booth', 'vending', 'dining_booth', 'plant'],
    banquet: ['dining_booth', 'plant', 'dining_booth', 'restaurant_counter'],
    kitchen: ['stove_range', 'fridge', 'stove_range', 'storage_shelf', 'stove_range', 'fridge'],
    pastry: ['fridge', 'storage_shelf', 'stove_range', 'storage_shelf'],
    pantry: ['storage_shelf', 'storage_shelf', 'fridge', 'storage_shelf'],
    lockers: ['cabinet', 'hall_bench', 'cabinet', 'plant'],
    atrium: ['hall_bench', 'plant', 'vending', 'hall_bench', 'bookshelf'],
    exit_hall: ['hall_bench', 'plant', 'vending', 'hall_bench'],
  };
  const WALL_DEPTH = { hall_bench: 1.62, plant: 1.5, restaurant_counter: 1.44, bookshelf: 1.66, chalkboard: 1.88, stove_range: 1.55, fridge: 1.58, dining_booth: 1.4 };
  const CENTER_PIECE = {
    classroom: () => 'desk_chair',
    lab: () => 'lab_bench',
    restaurant: (i) => (i % 3 === 0 ? 'rug_table' : 'party_table'),
    cafeteria: () => 'party_table',
    banquet: (i) => (i % 4 === 0 ? 'rug_table' : 'party_table'),
    kitchen: () => 'kitchen_island',
    pastry: () => 'kitchen_island',
    pantry: () => 'storage_shelf',
    lockers: () => 'hall_bench',
    atrium: (i) => (i % 2 === 0 ? 'hall_bench' : 'plant'),
    exit_hall: (i) => (i % 3 === 0 ? 'plant' : 'hall_bench'),
    corridor: (i) => (i % 2 === 0 ? 'plant' : 'hall_bench'),
  };
  const furnitureNear = (x, z, d) => furniture.some((f) => Math.hypot(f.x - x, f.z - z) < d);
  const isOpenAt = (c, r) => r > 0 && r < rows - 1 && c > 0 && c < cols - 1 && rawMap[r][c] !== '#';

  for (const zone of zones) {
    const theme = themeOfZone(zone.name);
    if (theme === 'office' || zone.name === 'USCITA') continue;
    const inZone = (t) => getZoneForTile(t.col, t.row) === zone.name;

    // a) Wall fixtures (only for planned rooms: classic rooms already got theirs above)
    if (roomPlan && WALL_SETS[theme]) {
      const zWalls = safeWallFaces.filter((w) => inZone(w) && isFreeWallFace(w.col, w.row, w.dir));
      if (theme === 'classroom') {
        const north = zWalls.filter((w) => w.dir === 'N').sort((a, b) => a.col - b.col);
        if (north.length) {
          const mid = north[Math.floor(north.length / 2)];
          placeWallFixture(mid, 'chalkboard', zone.name, 1.88);
          if (isFreeFloor(mid.col, mid.row)) {
            claimFloor(mid.col, mid.row);
            addFurniture('teacher_desk', (mid.col + 0.5) * TILE_SIZE, (mid.row + 0.5) * TILE_SIZE - 0.1, 0, zone.name);
          }
        }
      }
      if (theme === 'restaurant' || theme === 'banquet') {
        const north = zWalls.filter((w) => w.dir === 'N' && isFreeWallFace(w.col, w.row, w.dir));
        if (north.length) placeWallFixture(north[Math.floor(north.length / 2)], 'restaurant_counter', zone.name, 1.44);
      }
      const set = WALL_SETS[theme];
      const picks = pickSpread(zWalls.filter((w) => isFreeWallFace(w.col, w.row, w.dir)), Math.ceil(zWalls.length * 0.55), night * 7 + zone.c1, 1.9);
      picks.forEach((w, i) => {
        if (!isFreeWallFace(w.col, w.row, w.dir)) return;
        const k = set[i % set.length];
        placeWallFixture(w, k, zone.name, WALL_DEPTH[k] || 1.56);
      });
      const ext = zWalls.find((w) => isFreeWallFace(w.col, w.row, w.dir));
      if (ext && (theme === 'kitchen' || theme === 'pastry' || theme === 'banquet')) placeExtinguisherWallSlot(ext, zone.name);
    }

    // b) Room interior on a 2-tile grid (aisles stay free); corridors only in wide halls
    const pieceFn = CENTER_PIECE[theme];
    if (!pieceFn) continue;
    const floor = safeOpenTiles.filter((t) => {
      if (!inZone(t) || !isFreeFloor(t.col, t.row)) return false;
      let openN = 0;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (isOpenAt(t.col + dc, t.row + dr)) openN++;
      if (openN < 3) return false; // never in a 1-tile-wide passage
      if (theme === 'corridor') {
        // wide hall only: full 3x3 open block around the tile
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (!isOpenAt(t.col + dc, t.row + dr)) return false;
        for (const [dc, dr] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) if (!isOpenAt(t.col + dc, t.row + dr)) return false;
      }
      return true;
    });
    if (!floor.length) continue;
    const minC = Math.min(...floor.map((t) => t.col));
    const minR = Math.min(...floor.map((t) => t.row));
    const maxC = Math.max(...floor.map((t) => t.col));
    const maxR = Math.max(...floor.map((t) => t.row));
    const wide = maxC - minC >= maxR - minR;
    // Dense themes: every tile except a 4m aisle every 3rd row/column (real restaurant/kitchen
    // spacing). Sparse themes (halls, lockers, corridors): one piece every 2nd/3rd tile.
    const dense = ['restaurant', 'banquet', 'cafeteria', 'kitchen', 'pastry', 'classroom', 'pantry', 'lab'].includes(theme);
    const step = theme === 'corridor' ? 3 : dense ? 3 : 2;
    let best = [];
    for (let oc = 0; oc < step; oc++) {
      for (let orr = 0; orr < step; orr++) {
        const sel = dense
          ? floor.filter((t) => (t.col - minC) % 3 !== oc && (t.row - minR) % 3 !== orr)
          : floor.filter((t) => (t.col - minC) % step === oc && (t.row - minR) % step === orr);
        if (sel.length > best.length) best = sel;
      }
    }
    const cap = theme === 'corridor' ? 2 + Math.floor(night / 2) : 64;
    let placed = 0;
    best.forEach((t, i) => {
      if (placed >= cap) return;
      const cx = (t.col + 0.5) * TILE_SIZE;
      const cz = (t.row + 0.5) * TILE_SIZE;
      if (furnitureNear(cx, cz, dense ? 2.3 : 2.6)) return;
      claimFloor(t.col, t.row);
      const kind = pieceFn(i);
      if (kind === 'desk_chair') {
        // two student desks per tile, all facing the board (north)
        addFurniture('desk_chair', cx - 0.8, cz, 0, zone.name);
        addFurniture('desk_chair', cx + 0.8, cz, 0, zone.name);
      } else if (kind === 'storage_shelf' && theme === 'pantry') {
        // back-to-back shelving aisle
        const ry = wide ? 0 : Math.PI / 2;
        const off = localToWorld(cx, cz, ry, 0, 0.42);
        const off2 = localToWorld(cx, cz, ry, 0, -0.42);
        addFurniture('storage_shelf', off.x, off.z, ry, zone.name);
        addFurniture('storage_shelf', off2.x, off2.z, ry + Math.PI, zone.name);
      } else {
        addFurniture(kind, cx, cz, wide ? 0 : Math.PI / 2, zone.name);
      }
      placed++;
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

  // Interactive-prop budget: every throwable is a synced, physics-driven object with its own
  // meshes, so dense furnished rooms would flood low-end PCs and the network. Keep an evenly
  // spread subset interactive and turn the rest into static decor (rendered, merged, never synced).
  const decor = [];
  const propBudget = Math.min(throwables.length, 150 + night * 15);
  if (throwables.length > propBudget) {
    const kept = [];
    let acc = 0;
    throwables.forEach((t) => {
      acc += propBudget / throwables.length;
      if (acc >= 1 - 1e-9) {
        acc -= 1;
        kept.push(t);
      } else {
        decor.push({ type: t.type, x: t.x, y: t.y, z: t.z, ry: t.ry, zone: t.zone });
      }
    });
    throwables.length = 0;
    kept.forEach((t, i) => throwables.push({ ...t, id: `prop_${i}` }));
  }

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

  const plannedCams = roomPlan ? roomPlan.filter((z) => z.cam).slice(0, 6) : null;
  const cctvs = plannedCams
    ? plannedCams.map((z, i) =>
        makeCamAt(i, `CAM-0${i + 1} ${z.name}`, Math.round((z.c1 + z.c2) / 2), Math.round((z.r1 + z.r2) / 2))
      )
    : [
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

  // Floor finish per tile, from the room theme (corridors keep the classic checkerboard)
  const floorSurfaces = [];
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      const ch = rawMap[r][c];
      if (ch === '#' || ch === 'R' || ch === 'B' || ch === 'G' || ch === 'E') continue;
      if (ch === 'V') {
        floorSurfaces.push({ col: c, row: r, surface: 'metal', overlay: false });
        continue;
      }
      const zn = getZoneForTile(c, r);
      const surface = THEME_FLOOR_SURFACE[themeOfZone(zn)];
      if (surface) floorSurfaces.push({ col: c, row: r, surface, overlay: true });
    }
  }

  return { zones, lockers, bats, coffees, ammos, medkits, throwables, decor, furniture, supplyPool, cctvs, ceilingVents, floorSurfaces };
}

export function setActiveNightMap(night = 3) {
  const n = Math.max(1, Math.min(6, parseInt(night, 10) || 1));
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
  DECOR_SPOTS = built.decor || [];
  FLOOR_SURFACES = built.floorSurfaces || [];
  FLOOR_SURFACE_MAP = new Map(FLOOR_SURFACES.map((f) => [f.col + ',' + f.row, f.surface]));
  FURNITURE_SPOTS = built.furniture;
  SURFACE_SUPPLY_POOL = built.supplyPool;
  CCTV_CAMERAS = built.cctvs;
  CEILING_VENT_SPOTS = built.ceilingVents || [];
  CHARGE_STATION = { x: 6.0, z: 4.42 };

  // Entity spawn tiles: open tiles the Professors can actually roam from (reachable from the
  // player spawn with every key door still shut — never trapped inside a locked room), and in
  // the far half of the map by walking distance.
  const pTile = (() => {
    for (let r = 0; r < MAP_ROWS; r++) {
      const c = RAW_MAP[r].indexOf('P');
      if (c >= 0) return { col: c, row: r };
    }
    return { col: 1, row: 1 };
  })();
  const dist = new Map([[`${pTile.col},${pTile.row}`, 0]]);
  const bfs = [pTile];
  while (bfs.length) {
    const cur = bfs.shift();
    const d0 = dist.get(`${cur.col},${cur.row}`);
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = cur.col + dc;
      const nr = cur.row + dr;
      const ch = RAW_MAP[nr]?.[nc];
      if (!ch || ch === '#' || ch === 'V' || 'RBGE'.includes(ch)) continue;
      const k = `${nc},${nr}`;
      if (dist.has(k)) continue;
      dist.set(k, d0 + 1);
      bfs.push({ col: nc, row: nr });
    }
  }
  const maxDist = Math.max(1, ...dist.values());
  const spawnCandidates = [];
  for (const [k, d] of dist) {
    const [c, r] = k.split(',').map(Number);
    if (RAW_MAP[r][c] === '.' && d >= maxDist * 0.45 && !(c <= 4 && r <= 4)) spawnCandidates.push({ col: c, row: r, d });
  }
  spawnCandidates.sort((a, b) => a.row - b.row || a.col - b.col);
  if (spawnCandidates.length === 0) {
    for (let r = Math.floor(MAP_ROWS * 0.55); r < MAP_ROWS - 1; r++) {
      for (let c = 1; c < MAP_COLS - 1; c++) {
        if (RAW_MAP[r][c] === '.') spawnCandidates.push({ col: c, row: r });
      }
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
  if (doors && doors.closedTiles && doors.closedTiles[`${col},${row}`]) return false;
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
  { id: 'gaudieri_panic', name: 'Appena Vedo Gaudieri', short: 'GAUDIERI!', icon: '😱', color: '#ef4444', duration: 3.8, music: 'horror', bpm: 92, desc: 'Salto di puro terrore e tremolio quando spunta il Preside!' },
  { id: 'victory', name: 'Danza della Vittoria', short: 'VITTORIA', icon: '🙌', color: '#facc15', duration: 4.4, music: 'fanfare', bpm: 112, desc: 'Esultanza da campione dopo la fuga da Calvanico' },
  { id: 'floss', name: 'Floss Notturno', short: 'FLOSS', icon: '🕺', color: '#22d3ee', duration: 6.2, music: 'arcade', bpm: 136, desc: 'Passi rapidi e ritmo da sala giochi notturna' },
  { id: 'tarantella', name: 'Tarantella di Calvanico', short: 'TARANTELLA', icon: '🪇', color: '#f43f5e', duration: 7.2, music: 'tarantella', bpm: 150, desc: 'Danza popolare campana: saltelli, giri e tamburello!' },
  { id: 'moonwalk', name: 'Moonwalk Calvanico', short: 'MOONWALK', icon: '🪩', color: '#a855f7', duration: 6.0, music: 'funk', bpm: 106, desc: 'Scivolata leggendaria all’indietro sul palco' },
  { id: 'robot', name: 'Robot Animatronico', short: 'ROBOT', icon: '🤖', color: '#94a3b8', duration: 6.2, music: 'electro', bpm: 126, desc: 'Movimenti a scatti come un animatronico difettoso' },
  { id: 'shuffle', name: 'Shuffle del Corridoio', short: 'SHUFFLE', icon: '👟', color: '#34d399', duration: 6.4, music: 'house', bpm: 124, desc: 'Running man e passi incrociati a tempo house' },
  { id: 'disco', name: 'Febbre del Sabato Notte', short: 'DISCO', icon: '✨', color: '#f472b6', duration: 6.6, music: 'disco', bpm: 118, desc: 'Dito al cielo, fianchi a tempo: anni ’70 puri' },
  { id: 'dab', name: 'Dab del Preside', short: 'DAB VIP', icon: '🔥', color: '#f97316', duration: 4.0, music: 'trap', bpm: 140, desc: 'Posa leggendaria anti-interrogazione' },
  { id: 'guitar_solo', name: 'Assolo Rockstar', short: 'ROCKSTAR', icon: '🎸', color: '#fb7185', duration: 6.0, music: 'rock', bpm: 132, desc: 'Assolo di chitarra invisibile a tutto volume!' },
  { id: 'electro_shock', name: 'Scossa Elettrica', short: 'SCOSSA', icon: '⚡', color: '#38bdf8', duration: 4.6, music: 'electro', bpm: 126, desc: 'Ballo folgorante stile Taser Calvanico' },
  { id: 'vip_spin', name: 'Riflettore VIP', short: 'VIP SPIN', icon: '🌟', color: '#e879f9', duration: 4.6, music: 'disco', bpm: 118, desc: 'Piroetta stellare al centro dei riflettori' },
  { id: 'backflip', name: 'Acrobazia Backflip', short: 'BACKFLIP', icon: '🤸', color: '#10b981', duration: 3.0, music: 'arcade', bpm: 136, desc: 'Salto mortale all’indietro con atterraggio perfetto!' },
  { id: 'salute', name: 'Saluto Militare', short: 'ATTENTI', icon: '🫡', color: '#4ade80', duration: 2.8, music: 'fanfare', bpm: 112, desc: 'Sull’attenti davanti alla squadra operativa' },
];

// =========================================================
// VANTA R CAR CONFIGURATOR & CALVANICO GP RACING SPECS
// =========================================================
export const VANTA_BASE_PRICE = 189000;

export const VANTA_WHEEL_SHEET_URL =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062442_a369c22f-07bd-424c-9224-afc99d191f94.png';

export const VANTA_PAINTS = [
  {
    id: 'crimson',
    num: '01',
    name: 'Crimson',
    dot: '#b3171d',
    stage: '#1a0809',
    hex: 0x9e1118,
    sheen: 0xff3b42,
    metalness: 0.78,
    roughness: 0.16,
    price: 0,
    sideUrl:
      'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062437_2a8444f8-f6f6-4207-8a98-89a8abfe8f20.png',
    topUrl:
      'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062439_5628c6a1-be6d-4042-9ca3-4f1740da7b18.png',
  },
  {
    id: 'ember',
    num: '02',
    name: 'Ember',
    dot: '#5a2a1e',
    stage: '#1c0e08',
    hex: 0xb5441c,
    sheen: 0xff7a33,
    metalness: 0.8,
    roughness: 0.17,
    price: 3800,
    sideUrl:
      'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062536_f2ef62ae-678c-4bbe-8709-72a2b92d65c3.png',
    topUrl:
      'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062540_a7c18593-44fc-4826-bdd9-86bdebb7ad04.png',
  },
  {
    id: 'carbon',
    num: '03',
    name: 'Carbon',
    dot: '#3a3838',
    stage: '#111214',
    hex: 0x24262b,
    sheen: 0x6b7280,
    metalness: 0.85,
    roughness: 0.2,
    price: 4500,
    sideUrl:
      'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062537_5960ed82-0103-42e9-b21f-70447b19c036.png',
    topUrl:
      'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062541_875bfe39-024f-403d-82c6-c86fe4100f11.png',
  },
  {
    id: 'bone',
    num: '04',
    name: 'Bone',
    dot: '#b2aba3',
    stage: '#27231f',
    hex: 0xd9d3ca,
    sheen: 0xffffff,
    metalness: 0.42,
    roughness: 0.14,
    price: 3200,
    sideUrl:
      'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062538_dc38f3f7-adb0-4614-844f-1db89777eb04.png',
    topUrl:
      'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062543_baee512f-6629-4405-a392-60c2748f8b08.png',
  },
];

export const VANTA_WHEELS = [
  {
    id: 'split_y',
    num: '01',
    name: 'Y-Spoke Corsa GT',
    subtitle: '+Grip & Drift · −Vel. Max',
    proCon: '+8% Grip · +3% Acc · −3% Vel',
    rimColor: 0x6b7280,
    centerColor: 0x111318,
    spokes: 10,
    spokeStyle: 'y_split',
    gripBonus: 0.08,
    accelBonus: 0.03,
    speedBonus: -0.03,
    driftBonus: 0.06,
    price: 0,
  },
  {
    id: 'aero',
    num: '02',
    name: 'Aero Spoke',
    subtitle: 'Bilanciate · Tutti i tracciati',
    proCon: '+2% Grip · +2% Acc · +1% Vel',
    hub: [477, 545],
    rimColor: 0x717882,
    centerColor: 0x18181b,
    spokes: 5,
    spokeStyle: 'split5',
    gripBonus: 0.02,
    accelBonus: 0.02,
    speedBonus: 0.01,
    driftBonus: 0.01,
    price: 0,
  },
  {
    id: 'mesh',
    num: '03',
    name: 'Track Mesh Slick',
    subtitle: '++Grip Curva · −Accelerazione',
    proCon: '+13% Grip · −6% Acc · −2% Vel',
    hub: [1343, 535],
    rimColor: 0x2a2e36,
    centerColor: 0xd4af37,
    spokes: 10,
    spokeStyle: 'mesh',
    gripBonus: 0.13,
    accelBonus: -0.06,
    speedBonus: -0.02,
    driftBonus: 0.04,
    price: 0,
  },
  {
    id: 'turbine',
    num: '04',
    name: 'Turbine Ultralight',
    subtitle: '++Accelerazione · −Grip Laterale',
    proCon: '+11% Acc · +2% Vel · −5% Grip',
    hub: [2200, 525],
    rimColor: 0x1f232b,
    centerColor: 0xc42a2a,
    spokes: 7,
    spokeStyle: 'turbine',
    gripBonus: -0.05,
    accelBonus: 0.11,
    speedBonus: 0.02,
    driftBonus: 0.03,
    price: 0,
  },
  {
    id: 'carbon_blade',
    num: '05',
    name: 'Carbon Aero-Disc',
    subtitle: '++Velocità Max · −Grip & Scatto',
    proCon: '+7% Vel · −4% Grip · −3% Acc',
    rimColor: 0x1a1c22,
    centerColor: 0xef4444,
    spokes: 6,
    spokeStyle: 'aero_disc',
    gripBonus: -0.04,
    accelBonus: -0.03,
    speedBonus: 0.07,
    driftBonus: -0.02,
    price: 0,
  },
  {
    id: 'rally_deep',
    num: '06',
    name: 'Deep-Dish Drift',
    subtitle: '++Drift & Tornanti · −Vel. Max',
    proCon: '+12% Drift · +6% Grip · −5% Vel',
    rimColor: 0xb48a4e,
    centerColor: 0x14151a,
    spokes: 6,
    spokeStyle: 'deep_dish',
    gripBonus: 0.06,
    accelBonus: 0.05,
    speedBonus: -0.05,
    driftBonus: 0.12,
    price: 0,
  },
];

export const VANTA_INTERIORS = [
  {
    id: 'carbon',
    num: '01',
    line1: 'Carbon Fibre',
    line2: 'Racing Buckets',
    fullName: 'Carbon Fibre Racing Buckets',
    cabinHex: 0x18181c,
    stitchHex: 0xc42a2a,
    weightDelta: -20,
    speedBonus: 0.016,
    accelBonus: 0.032,
    gripBonus: -0.012,
    driftBonus: 0.015,
    boostBonus: 0.02,
    pro: '+3.2% Accel · +1.6% Vel. · -20kg',
    con: 'Assetto rigido (-1.2% Grip)',
    price: 0,
    url: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062440_a0501d36-5f4e-4989-a442-0e135e3a190c.png',
  },
  {
    id: 'leather',
    num: '02',
    line1: 'Leather',
    line2: 'Sport Seats',
    fullName: 'Leather Sport Seats',
    cabinHex: 0x1f1b19,
    stitchHex: 0x94a3b8,
    weightDelta: 0,
    speedBonus: 0.02,
    accelBonus: 0.008,
    gripBonus: 0.014,
    driftBonus: 0.01,
    boostBonus: 0.025,
    pro: '+2.0% Vel. · +2.5% Nitro · Stabile',
    con: 'Peso standard (0kg)',
    price: 0,
    url: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062544_3b1ec3d5-5f77-4a44-b066-60c164b2b966.png',
  },
  {
    id: 'alcantara',
    num: '03',
    line1: 'Alcantara',
    line2: 'Track Package',
    fullName: 'Alcantara Track Package',
    cabinHex: 0x262426,
    stitchHex: 0xdc2626,
    weightDelta: -12,
    speedBonus: 0.006,
    accelBonus: 0.016,
    gripBonus: 0.032,
    driftBonus: 0.026,
    boostBonus: 0.012,
    pro: '+3.2% Grip · +2.6% Drift · -12kg',
    con: 'Meno vel. max del Carbonio',
    price: 0,
    url: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062546_1bcd073a-21dc-4136-8987-3b376b5aa645.png',
  },
  {
    id: 'nappa',
    num: '04',
    line1: 'Nappa Leather',
    line2: 'Luxury Seats',
    fullName: 'Nappa Leather Luxury Seats',
    cabinHex: 0x241e1b,
    stitchHex: 0xd6d3d1,
    weightDelta: 8,
    speedBonus: 0.024,
    accelBonus: -0.008,
    gripBonus: 0.024,
    driftBonus: 0.012,
    boostBonus: 0.045,
    pro: '+4.5% Nitro · +2.4% Vel. & Grip',
    con: '+8kg (-0.8% Scatto)',
    price: 0,
    url: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062625_5d775aee-fd95-44ed-9bb3-0bcf480e6b33.png',
  },
  {
    id: 'mix',
    num: '05',
    line1: 'Leather + Alcantara',
    line2: 'Performance Trim',
    fullName: 'Leather + Alcantara Performance Trim',
    cabinHex: 0x201d1e,
    stitchHex: 0xef4444,
    weightDelta: -8,
    speedBonus: 0.014,
    accelBonus: 0.018,
    gripBonus: 0.018,
    driftBonus: 0.018,
    boostBonus: 0.018,
    pro: 'Bilanciato (+1.8% su tutte le stat)',
    con: 'Nessun picco estremo',
    price: 0,
    url: 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261205_062627_143b26f2-346a-4e17-8b67-9cfb8f01bcd0.png',
  },
];

export const VANTA_POWER_TIERS = [
  {
    id: 'v8_track',
    num: '01',
    name: 'V8 Equilibrato GT',
    badge: 'BILANCIATO',
    subtitle: 'Equilibrio totale su ogni circuito · Facile da guidare',
    proCon: '+ Tutto bilanciato · Nessun estremo',
    hp: 680,
    topSpeedKmh: 324,
    speedMult: 1.0,
    accelMult: 1.0,
    boostMult: 1.02,
    handlingBonus: 0.03,
    driftBonus: 0.02,
    flameHex: 0x38bdf8,
    rangeKm: 620,
    upgradeLabel: 'Assetto GT Equilibrato',
    upgradeSub: 'Velocità e scatto bilanciati',
    price: 0,
  },
  {
    id: 'twin_turbo',
    num: '02',
    name: 'Twin-Turbo Scatto',
    badge: 'ACCELERAZIONE',
    subtitle: 'Ripresa bruciante in uscita curva · Meno velocità max',
    proCon: '++ Scatto uscita curva · − Rettilineo lungo',
    hp: 740,
    topSpeedKmh: 304,
    speedMult: 0.94,
    accelMult: 1.18,
    boostMult: 1.05,
    handlingBonus: 0.02,
    driftBonus: 0.04,
    flameHex: 0xf97316,
    rangeKm: 540,
    upgradeLabel: 'Biturbo Risposta Rapida',
    upgradeSub: '++Accelerazione · −Velocità Max',
    price: 0,
  },
  {
    id: 'v12_topspeed',
    num: '03',
    name: 'V12 Rettilineo',
    badge: 'VELOCITÀ MAX',
    subtitle: 'Mostro da velocità pura · Partenza lenta e più pesante',
    proCon: '++ Velocità massima · − Partenza & Agilità',
    hp: 860,
    topSpeedKmh: 364,
    speedMult: 1.13,
    accelMult: 0.89,
    boostMult: 0.96,
    handlingBonus: -0.05,
    driftBonus: -0.04,
    flameHex: 0xfacc15,
    rangeKm: 490,
    upgradeLabel: 'Aspirato V12 Lunga Corsa',
    upgradeSub: '++Velocità Max · −Scatto & Curva',
    price: 0,
  },
  {
    id: 'electric_torque',
    num: '04',
    name: 'Elettrico Coppia EV',
    badge: 'SCATTO + AGILITÀ',
    subtitle: '0–100 istantaneo e agilità estrema · Punta bassa',
    proCon: '++ Coppia immediata & Curva · − Vel. Max & Nitro',
    hp: 710,
    topSpeedKmh: 296,
    speedMult: 0.92,
    accelMult: 1.22,
    boostMult: 0.92,
    handlingBonus: 0.07,
    driftBonus: 0.05,
    flameHex: 0x22d3ee,
    rangeKm: 710,
    upgradeLabel: 'Tri-Motore Coppia Istantanea',
    upgradeSub: '++Scatto & Agilità · −Punta & Boost',
    price: 0,
  },
  {
    id: 'hyper_hybrid',
    num: '05',
    name: 'Nitro-Ibrido KERS',
    badge: 'TURBO & NITRO',
    subtitle: 'Boost e Turbo-Drift devastanti · Più nervosa senza nitro',
    proCon: '++ Turbo & Nitro estremi · − Scatto base & Grip',
    hp: 820,
    topSpeedKmh: 336,
    speedMult: 1.04,
    accelMult: 0.95,
    boostMult: 1.24,
    handlingBonus: -0.04,
    driftBonus: 0.08,
    flameHex: 0xc42a2a,
    rangeKm: 585,
    upgradeLabel: 'Overboost KERS da Gara',
    upgradeSub: '++Nitro & Drift Boost · −Grip Base',
    price: 0,
  },
  {
    id: 'rotary_drift',
    num: '06',
    name: 'Wankel Drift Leggero',
    badge: 'CURVE & DRIFT',
    subtitle: 'Motore ultraleggero da tornanti · Meno allungo sul dritto',
    proCon: '++ Controllo curve & Drift · − Rettilinei',
    hp: 650,
    topSpeedKmh: 312,
    speedMult: 0.97,
    accelMult: 1.06,
    boostMult: 1.08,
    handlingBonus: 0.09,
    driftBonus: 0.12,
    flameHex: 0xa855f7,
    rangeKm: 560,
    upgradeLabel: 'Rotativo Ultraleggero 9500 RPM',
    upgradeSub: '++Drift & Curva · −Velocità Max',
    price: 0,
  },
];

export const VANTA_AERO_KITS = [
  {
    id: 'street',
    num: '01',
    name: 'Street Clean',
    subtitle: '++Velocità Max · −Carico in Curva',
    wingStyle: 'ducktail',
    driftGrip: 0.95,
    speedBonus: 0.05,
    downforceKg: 170,
    price: 0,
  },
  {
    id: 'gt_wing',
    num: '02',
    name: 'GT Carbon Wing',
    subtitle: 'Alettone Swan-Neck · Equilibrio Corsa',
    wingStyle: 'gt',
    driftGrip: 1.07,
    speedBonus: 0.0,
    downforceKg: 340,
    price: 0,
  },
  {
    id: 'time_attack',
    num: '03',
    name: 'Time Attack Aero',
    subtitle: '++Grip Estremo · −Velocità Max',
    wingStyle: 'time_attack',
    driftGrip: 1.18,
    speedBonus: -0.05,
    downforceKg: 495,
    price: 0,
  },
];

export const DEFAULT_CAR_CONFIG = {
  paint: 'crimson',
  wheel: 'split_y',
  interior: 'carbon',
  power: 'v8_track',
  aero: 'gt_wing',
};

export function sanitizeCarConfig(cfg) {
  const src = cfg && typeof cfg === 'object' ? cfg : {};
  const paint = VANTA_PAINTS.some((p) => p.id === src.paint) ? src.paint : DEFAULT_CAR_CONFIG.paint;
  const wheel = VANTA_WHEELS.some((w) => w.id === src.wheel) ? src.wheel : DEFAULT_CAR_CONFIG.wheel;
  const interior = VANTA_INTERIORS.some((m) => m.id === src.interior) ? src.interior : DEFAULT_CAR_CONFIG.interior;
  const power = VANTA_POWER_TIERS.some((t) => t.id === src.power) ? src.power : DEFAULT_CAR_CONFIG.power;
  const aero = VANTA_AERO_KITS.some((a) => a.id === src.aero) ? src.aero : DEFAULT_CAR_CONFIG.aero;
  return { paint, wheel, interior, power, aero };
}

export function computeCarStats(cfg) {
  const safe = sanitizeCarConfig(cfg);
  const paintObj = VANTA_PAINTS.find((p) => p.id === safe.paint) || VANTA_PAINTS[0];
  const wheelObj = VANTA_WHEELS.find((w) => w.id === safe.wheel) || VANTA_WHEELS[0];
  const intObj = VANTA_INTERIORS.find((m) => m.id === safe.interior) || VANTA_INTERIORS[0];
  const powerObj = VANTA_POWER_TIERS.find((p) => p.id === safe.power) || VANTA_POWER_TIERS[0];
  const aeroObj = VANTA_AERO_KITS.find((a) => a.id === safe.aero) || VANTA_AERO_KITS[1];

  const speedMult = Math.max(
    0.84,
    Math.min(1.24, powerObj.speedMult + (aeroObj.speedBonus || 0) + (wheelObj.speedBonus || 0) + (intObj.speedBonus || 0))
  );
  const accelMult = Math.max(
    0.82,
    Math.min(1.3, powerObj.accelMult + (wheelObj.accelBonus || 0) + (intObj.accelBonus || 0))
  );
  const gripMult = Math.max(
    0.84,
    Math.min(1.36, aeroObj.driftGrip + (wheelObj.gripBonus || 0) + (powerObj.handlingBonus || 0) + (intObj.gripBonus || 0))
  );
  const driftMult = Math.max(
    0.85,
    Math.min(1.34, 1.0 + (wheelObj.driftBonus || 0) + (powerObj.driftBonus || 0) + (intObj.driftBonus || 0))
  );
  const boostMult = Math.max(0.88, Math.min(1.32, powerObj.boostMult + (intObj.boostBonus || 0)));

  const topSpeedKmh = Math.round(324 * speedMult);

  return {
    config: safe,
    vehicleType: 'car',
    paintObj,
    wheelObj,
    intObj,
    powerObj,
    aeroObj,
    totalPrice: 0,
    hp: powerObj.hp,
    topSpeedKmh,
    maxSpeedKmh: topSpeedKmh,
    accel: accelMult * 9.0,
    grip: gripMult / 1.32,
    drift: driftMult / 1.3,
    rangeKm: powerObj.rangeKm,
    downforceKg: aeroObj.downforceKg,
    speedMult,
    accelMult,
    gripMult,
    driftMult,
    boostMult,
  };
}

// =========================================================
// CALVANICO GP SUPERBIKE (MOTO) SHOWROOM & PERFORMANCE SPECS
// =========================================================
export const BIKE_PAINTS = [
  {
    id: 'magenta',
    num: '01',
    name: 'Magenta Satin',
    modelName: 'CALVANICO R1',
    dot: '#782956',
    bgHex: '#782956',
    stage: '#381028',
    hex: 0x8a245e,
    sheen: 0xe879b9,
    accent: 0xfde047,
    metalness: 0.72,
    roughness: 0.22,
  },
  {
    id: 'sapphire',
    num: '02',
    name: 'Deep Sapphire',
    modelName: 'VANTA S-1000',
    dot: '#033878',
    bgHex: '#033878',
    stage: '#051a3b',
    hex: 0x0a499c,
    sheen: 0x38bdf8,
    accent: 0x38bdf8,
    metalness: 0.78,
    roughness: 0.18,
  },
  {
    id: 'copper',
    num: '03',
    name: 'Cocoa Copper',
    modelName: 'BRONZO CORSA',
    dot: '#593429',
    bgHex: '#593429',
    stage: '#2b1610',
    hex: 0x7c4534,
    sheen: 0xf59e0b,
    accent: 0xfbbf24,
    metalness: 0.82,
    roughness: 0.2,
  },
  {
    id: 'violet',
    num: '04',
    name: 'Violet Pearl',
    modelName: 'NEBULA GP',
    dot: '#5b44a7',
    bgHex: '#5b44a7',
    stage: '#24184a',
    hex: 0x6c4ed1,
    sheen: 0xc084fc,
    accent: 0xe879f9,
    metalness: 0.76,
    roughness: 0.17,
  },
  {
    id: 'rosso',
    num: '05',
    name: 'Rosso Calvanico',
    modelName: 'DESMO GP',
    dot: '#c42a2a',
    bgHex: '#8a1419',
    stage: '#300709',
    hex: 0xb91c1c,
    sheen: 0xf87171,
    accent: 0xfacc15,
    metalness: 0.78,
    roughness: 0.15,
  },
  {
    id: 'carbon',
    num: '06',
    name: 'Carbon Stealth',
    modelName: 'PHANTOM RR',
    dot: '#232833',
    bgHex: '#181c24',
    stage: '#0b0d12',
    hex: 0x202530,
    sheen: 0x94a3b8,
    accent: 0x22d3ee,
    metalness: 0.88,
    roughness: 0.24,
  },
];

export const BIKE_ENGINES = [
  {
    id: 'v4_factory',
    num: '01',
    name: 'V4 999cc Factory',
    badge: 'BILANCIATO',
    subtitle: 'Erogazione fluida e piega precisa su ogni pista',
    proCon: '+ Equilibrio totale · +4% Agilità',
    hp: 218,
    speedMult: 1.01,
    accelMult: 1.04,
    boostMult: 1.03,
    handlingBonus: 0.04,
    driftBonus: 0.03,
    flameHex: 0x38bdf8,
  },
  {
    id: 'inline4_sprint',
    num: '02',
    name: '4-In-Linea 16.500 RPM',
    badge: 'ACCELERAZIONE',
    subtitle: 'Scatto fulmineo in uscita curva · Meno punta sul dritto',
    proCon: '++ Scatto & Ripresa · − Vel. Max',
    hp: 224,
    speedMult: 0.95,
    accelMult: 1.22,
    boostMult: 1.06,
    handlingBonus: 0.05,
    driftBonus: 0.05,
    flameHex: 0xf97316,
  },
  {
    id: 'v4_gp_topspeed',
    num: '03',
    name: 'V4 Desmo MotoGP',
    badge: 'VELOCITÀ MAX',
    subtitle: 'Mostro da rettilineo 365+ km/h · Richiede precisione',
    proCon: '++ Velocità Massima · − Agilità Stretti',
    hp: 268,
    speedMult: 1.14,
    accelMult: 0.94,
    boostMult: 1.0,
    handlingBonus: -0.04,
    driftBonus: -0.02,
    flameHex: 0xfacc15,
  },
  {
    id: 'electric_hyper',
    num: '04',
    name: 'Hyper-EV Direct Drive',
    badge: 'COPPIA ISTANTANEA',
    subtitle: '0-100 bruciante senza cambio · Silenziosa e reattiva',
    proCon: '++ Accelerazione & Grip · − Punta & Nitro',
    hp: 235,
    speedMult: 0.93,
    accelMult: 1.26,
    boostMult: 0.94,
    handlingBonus: 0.08,
    driftBonus: 0.06,
    flameHex: 0x22d3ee,
  },
  {
    id: 'turbo_nitros',
    num: '05',
    name: 'Supercharged H2R Nitro',
    badge: 'OVERBOOST',
    subtitle: 'Compressore volumetrico + Nitro esplosivo da gara',
    proCon: '++ Nitro & Vel. Max · − Grip Base',
    hp: 310,
    speedMult: 1.07,
    accelMult: 1.0,
    boostMult: 1.26,
    handlingBonus: -0.03,
    driftBonus: 0.07,
    flameHex: 0xe11d48,
  },
];

export const BIKE_TIRES = [
  {
    id: 'slick_gp',
    num: '01',
    name: 'Slick Mescola Morbida',
    subtitle: '++Grip in Piega · Massima tenuta nei tornanti',
    proCon: '+11% Grip · +4% Drift · −2% Vel',
    rimColor: 0x1e2430,
    caliperColor: 0xef4444,
    gripBonus: 0.11,
    accelBonus: 0.02,
    speedBonus: -0.02,
    driftBonus: 0.04,
  },
  {
    id: 'forged_carbon',
    num: '02',
    name: 'Cerchi Carbonio Forgiato',
    subtitle: '++Velocità & Cambio Direzione · Leggerezza estrema',
    proCon: '+6% Vel · +5% Acc · −3% Grip',
    rimColor: 0x14171f,
    caliperColor: 0xfacc15,
    gripBonus: -0.03,
    accelBonus: 0.05,
    speedBonus: 0.06,
    driftBonus: 0.02,
  },
  {
    id: 'magnesium_sprint',
    num: '03',
    name: 'Magnesio Oro GP',
    subtitle: '++Accelerazione & Stabilità · Equilibrio da gara',
    proCon: '+8% Acc · +4% Grip · +1% Vel',
    rimColor: 0xd4af37,
    caliperColor: 0xc42a2a,
    gripBonus: 0.04,
    accelBonus: 0.08,
    speedBonus: 0.01,
    driftBonus: 0.03,
  },
  {
    id: 'supermoto_drift',
    num: '04',
    name: 'Gomme Supermoto Slide',
    subtitle: '++Derapata & Carica Nitro · Perfette sui circuiti tecnici',
    proCon: '+14% Drift · +6% Grip · −4% Vel',
    rimColor: 0x38bdf8,
    caliperColor: 0xf97316,
    gripBonus: 0.06,
    accelBonus: 0.04,
    speedBonus: -0.04,
    driftBonus: 0.14,
  },
];

export const BIKE_SUSPENSIONS = [
  {
    id: 'ohlins_balanced',
    num: '01',
    name: 'Forcella Öhlins GP',
    subtitle: 'Assetto bilanciato · Piega fluida fino a 56°',
    proCon: '+5% Grip · +2% Vel · Stabilità',
    forkColor: 0xeab308,
    gripBonus: 0.05,
    driftBonus: 0.03,
    speedBonus: 0.02,
    leanMaxRad: 0.48,
  },
  {
    id: 'track_stiff',
    num: '02',
    name: 'Kit Pista Carbon-Race',
    subtitle: '++Grip Curva Estremo · Piega fino a 62°',
    proCon: '+12% Grip · +5% Drift · −2% Vel',
    forkColor: 0xc42a2a,
    gripBonus: 0.12,
    driftBonus: 0.05,
    speedBonus: -0.02,
    leanMaxRad: 0.56,
  },
  {
    id: 'aero_low',
    num: '03',
    name: 'Assetto Ribassato Aero',
    subtitle: '++Velocità sul Dritto · Minima resistenza aria',
    proCon: '+6% Vel · +3% Acc · −4% Grip',
    forkColor: 0x38bdf8,
    gripBonus: -0.04,
    driftBonus: 0.0,
    speedBonus: 0.06,
    leanMaxRad: 0.42,
  },
];

export const BIKE_EXHAUSTS = [
  {
    id: 'akrapovic_ti',
    num: '01',
    name: 'Titanio Racing Laterale',
    subtitle: 'Bilanciato · Risposta pronta e suono pieno',
    proCon: '+3% Acc · +3% Nitro · +2% Vel',
    exhaustStyle: 'side',
    accelBonus: 0.03,
    boostBonus: 0.03,
    speedBonus: 0.02,
  },
  {
    id: 'underbelly_gp',
    num: '02',
    name: 'Scarico Sotto-Coda MotoGP',
    subtitle: '++Velocità & Aerodinamica · Centro di massa basso',
    proCon: '+5% Vel · +4% Grip · −1% Nitro',
    exhaustStyle: 'undertail',
    accelBonus: 0.02,
    boostBonus: -0.01,
    speedBonus: 0.05,
  },
  {
    id: 'twin_nitro',
    num: '03',
    name: 'Doppio Scarico Nitro-Flow',
    subtitle: '++Boost & Fiammate · Spinta Nitro potenziata',
    proCon: '+14% Nitro · +6% Acc · −2% Vel',
    exhaustStyle: 'twin',
    accelBonus: 0.06,
    boostBonus: 0.14,
    speedBonus: -0.02,
  },
];

export const DEFAULT_BIKE_CONFIG = {
  paint: 'magenta',
  engine: 'v4_factory',
  tires: 'slick_gp',
  suspension: 'ohlins_balanced',
  exhaust: 'akrapovic_ti',
};

export function sanitizeVehicleType(t) {
  return t === 'bike' ? 'bike' : 'car';
}

export function sanitizeBikeConfig(cfg) {
  const src = cfg && typeof cfg === 'object' ? cfg : {};
  const paint = BIKE_PAINTS.some((p) => p.id === src.paint) ? src.paint : DEFAULT_BIKE_CONFIG.paint;
  const engine = BIKE_ENGINES.some((e) => e.id === src.engine) ? src.engine : DEFAULT_BIKE_CONFIG.engine;
  const tires = BIKE_TIRES.some((w) => w.id === src.tires) ? src.tires : DEFAULT_BIKE_CONFIG.tires;
  const suspension = BIKE_SUSPENSIONS.some((s) => s.id === src.suspension) ? src.suspension : DEFAULT_BIKE_CONFIG.suspension;
  const exhaust = BIKE_EXHAUSTS.some((x) => x.id === src.exhaust) ? src.exhaust : DEFAULT_BIKE_CONFIG.exhaust;
  return { paint, engine, tires, suspension, exhaust };
}

export function computeBikeStats(cfg) {
  const safe = sanitizeBikeConfig(cfg);
  const paintObj = BIKE_PAINTS.find((p) => p.id === safe.paint) || BIKE_PAINTS[0];
  const engineObj = BIKE_ENGINES.find((e) => e.id === safe.engine) || BIKE_ENGINES[0];
  const tiresObj = BIKE_TIRES.find((w) => w.id === safe.tires) || BIKE_TIRES[0];
  const suspObj = BIKE_SUSPENSIONS.find((s) => s.id === safe.suspension) || BIKE_SUSPENSIONS[0];
  const exhaustObj = BIKE_EXHAUSTS.find((x) => x.id === safe.exhaust) || BIKE_EXHAUSTS[0];

  const speedMult = Math.max(
    0.86,
    Math.min(1.26, engineObj.speedMult + (tiresObj.speedBonus || 0) + (suspObj.speedBonus || 0) + (exhaustObj.speedBonus || 0))
  );
  const accelMult = Math.max(
    0.88,
    Math.min(1.36, engineObj.accelMult + (tiresObj.accelBonus || 0) + (exhaustObj.accelBonus || 0) + 0.04)
  );
  const gripMult = Math.max(
    0.88,
    Math.min(1.40, 1.04 + (tiresObj.gripBonus || 0) + (suspObj.gripBonus || 0) + (engineObj.handlingBonus || 0))
  );
  const driftMult = Math.max(
    0.88,
    Math.min(1.36, 1.02 + (tiresObj.driftBonus || 0) + (suspObj.driftBonus || 0) + (engineObj.driftBonus || 0))
  );
  const boostMult = Math.max(
    0.9,
    Math.min(1.36, engineObj.boostMult + (exhaustObj.boostBonus || 0))
  );
  const topSpeedKmh = Math.round(326 * speedMult);
  const exhaustHpBonus = Math.round(((exhaustObj.speedBonus || 0) * 260) + ((exhaustObj.accelBonus || 0) * 180) + ((exhaustObj.boostBonus || 0) * 90));
  const totalHp = Math.max(150, Math.round((engineObj.hp || 210) + exhaustHpBonus));

  return {
    config: safe,
    vehicleType: 'bike',
    paintObj,
    engineObj,
    tiresObj,
    suspObj,
    exhaustObj,
    hp: totalHp,
    baseHp: engineObj.hp,
    topSpeedKmh,
    maxSpeedKmh: topSpeedKmh,
    accel: accelMult * 9.0,
    grip: gripMult / 1.32,
    drift: driftMult / 1.3,
    leanMaxRad: suspObj.leanMaxRad || 0.48,
    speedMult,
    accelMult,
    gripMult,
    driftMult,
    boostMult,
  };
}

export function computeVehicleStats(vehicleType, carConfig, bikeConfig) {
  return sanitizeVehicleType(vehicleType) === 'bike'
    ? computeBikeStats(bikeConfig)
    : computeCarStats(carConfig);
}

// =========================================================
// DIFFICOLTÀ GARA CALVANICO GP (AI, ITEM & TOMBINI BILANCIATI!)
// =========================================================
export const RACE_DIFFICULTIES = {
  easy: {
    id: 'easy',
    label: 'Facile',
    aiSpeedMult: 0.78,
    aiTurnSkill: 0.82,
    aiErrorRate: 0.16,
    aiActionCooldownMs: 14000,
    ambushCooldownMs: 16000,
    maxHazards: 2,
    rubberBandMax: 1.02,
  },
  normal: {
    id: 'normal',
    label: 'Normale',
    aiSpeedMult: 0.94,
    aiTurnSkill: 0.95,
    aiErrorRate: 0.08,
    aiActionCooldownMs: 9200,
    ambushCooldownMs: 11000,
    maxHazards: 4,
    rubberBandMax: 1.07,
  },
  hard: {
    id: 'hard',
    label: 'Difficile',
    aiSpeedMult: 1.08,
    aiTurnSkill: 1.08,
    aiErrorRate: 0.03,
    aiActionCooldownMs: 5800,
    ambushCooldownMs: 7200,
    maxHazards: 6,
    rubberBandMax: 1.13,
  },
  nightmare: {
    id: 'nightmare',
    label: 'Incubo GP',
    aiSpeedMult: 1.19,
    aiTurnSkill: 1.18,
    aiErrorRate: 0.0,
    aiActionCooldownMs: 3800,
    ambushCooldownMs: 4800,
    maxHazards: 8,
    rubberBandMax: 1.20,
  },
};

// =========================================================
// 5 LIVELLI PROGRESSIVI CALVANICO GP — TRACCIATI UNICI, SALTI & DIFFICOLTÀ CRESCENTE!
// =========================================================
export const RACE_TRACKS = [
  {
    id: 'calvanico_school',
    level: 1,
    difficultyTag: 'easy',
    name: 'Lv.1 · Circuito Scuola Calvanico (Facile)',
    subtitle: 'Ovale Rapido & Largo · Cortile & Pineta · 2 Rampe Salto',
    theme: 'school',
    laps: 3,
    roadWidth: 28.5,
    skyColor: 0x162442,
    fogColor: 0x1a2a4a,
    groundColor: 0x18301e,
    accentHex: 0x22c55e,
    waypoints: [
      [0, 0],
      [0, -170],
      [75, -290],
      [230, -310],
      [350, -210],
      [360, -40],
      [300, 120],
      [230, 250],
      [90, 290],
      [-20, 210],
      [0, 115],
    ],
    branches: [
      {
        name: 'Variante Cortile',
        width: 15.0,
        points: [
          [230, -310],
          [270, -175],
          [285, -35],
          [300, 120],
        ],
        boostFracs: [0.5],
      },
    ],
    boostT: [0.08, 0.34, 0.62, 0.85],
    jumpT: [0.22, 0.72],
    chasmJumps: [
      { t: 0.22, chasmLen: 18, launchVy: 15.5, kind: 'pit', hasRing: true },
      { t: 0.72, chasmLen: 18, launchVy: 15.5, kind: 'pit', hasRing: true },
    ],
    movingBarriers: [
      { t: 0.44, speed: 1.3, width: 5.2 },
    ],
    staticBarriers: [
      { t: 0.56, lat: -5.5 },
      { t: 0.84, lat: 5.5 },
    ],
    surfaceZones: [
      { t: 0.36, lat: 6.5, radius: 7.5, kind: 'mud' },
    ],
    itemBoxT: [0.15, 0.48, 0.78],
    ambushT: [0.50],
  },
  {
    id: 'calvanico_night',
    level: 2,
    difficultyTag: 'normal',
    name: 'Lv.2 · Borgo di Calvanico Notturno (Media)',
    subtitle: 'Circuito Cittadino a Ovest · Piazza & Vicoli · 3 Rampe Salto',
    theme: 'village',
    laps: 3,
    roadWidth: 26.5,
    skyColor: 0x0b0918,
    fogColor: 0x141028,
    groundColor: 0x141722,
    accentHex: 0xe11d48,
    waypoints: [
      [0, 0],
      [0, -210],
      [-70, -360],
      [-240, -420],
      [-430, -340],
      [-490, -170],
      [-370, -40],
      [-480, 120],
      [-420, 310],
      [-220, 390],
      [-40, 330],
      [45, 225],
      [15, 120],
    ],
    branches: [
      {
        name: 'Vicolo Zio Benni',
        width: 14.0,
        points: [
          [-240, -420],
          [-310, -230],
          [-370, -40],
        ],
        boostFracs: [0.5],
      },
    ],
    boostT: [0.06, 0.27, 0.48, 0.70, 0.88],
    jumpT: [0.17, 0.52, 0.81],
    chasmJumps: [
      { t: 0.17, chasmLen: 21, launchVy: 16.5, kind: 'abyss', hasRing: true },
      { t: 0.52, chasmLen: 22, launchVy: 16.8, kind: 'abyss', hasRing: true },
      { t: 0.81, chasmLen: 20, launchVy: 16.2, kind: 'abyss', hasRing: true },
    ],
    movingBarriers: [
      { t: 0.33, speed: 1.75, width: 5.8 },
      { t: 0.67, speed: 1.95, width: 5.8 },
    ],
    staticBarriers: [
      { t: 0.26, lat: 5.0 },
      { t: 0.60, lat: -5.5 },
      { t: 0.89, lat: 4.5 },
    ],
    surfaceZones: [
      { t: 0.41, lat: -5.5, radius: 8.0, kind: 'ice' },
      { t: 0.74, lat: 5.5, radius: 8.0, kind: 'mud' },
    ],
    itemBoxT: [0.12, 0.37, 0.61, 0.86],
    ambushT: [0.28, 0.65],
  },
  {
    id: 'vanta_autodromo',
    level: 3,
    difficultyTag: 'normal',
    name: 'Lv.3 · Autodromo GP Neon (Media-Alta)',
    subtitle: 'Rettilineo DRS 600m · Parabolica & Chicane · 4 Rampe Salto',
    theme: 'autodromo',
    laps: 3,
    roadWidth: 25.5,
    skyColor: 0x050b18,
    fogColor: 0x091326,
    groundColor: 0x0c131d,
    accentHex: 0x38bdf8,
    waypoints: [
      [0, 0],
      [0, -280],
      [10, -520],
      [180, -610],
      [440, -590],
      [620, -440],
      [560, -230],
      [340, -190],
      [270, -40],
      [460, 80],
      [590, 260],
      [440, 440],
      [180, 470],
      [-60, 380],
      [-155, 250],
      [-75, 145],
      [0, 110],
    ],
    branches: [
      {
        name: 'Corsia Pit-Lane Veloce',
        width: 14.5,
        points: [
          [180, -610],
          [380, -480],
          [560, -230],
        ],
        boostFracs: [0.5],
      },
      {
        name: 'Taglio Stadio Sud',
        width: 14.0,
        points: [
          [440, 440],
          [210, 310],
          [-60, 380],
        ],
        boostFracs: [0.52],
      },
    ],
    boostT: [0.07, 0.21, 0.42, 0.62, 0.79, 0.92],
    jumpT: [0.13, 0.36, 0.65, 0.87],
    chasmJumps: [
      { t: 0.13, chasmLen: 24, launchVy: 17.5, kind: 'neon_void', hasRing: true },
      { t: 0.36, chasmLen: 22, launchVy: 17.0, kind: 'neon_void', hasRing: true },
      { t: 0.65, chasmLen: 24, launchVy: 17.5, kind: 'neon_void', hasRing: true },
      { t: 0.87, chasmLen: 21, launchVy: 16.8, kind: 'neon_void', hasRing: true },
    ],
    movingBarriers: [
      { t: 0.24, speed: 2.1, width: 6.2 },
      { t: 0.51, speed: 2.3, width: 6.2 },
      { t: 0.77, speed: 2.2, width: 6.2 },
    ],
    staticBarriers: [
      { t: 0.19, lat: -5.5 },
      { t: 0.44, lat: 5.5 },
      { t: 0.71, lat: -5.0 },
      { t: 0.93, lat: 5.0 },
    ],
    surfaceZones: [
      { t: 0.30, lat: 5.5, radius: 8.5, kind: 'ice' },
      { t: 0.57, lat: -5.5, radius: 8.5, kind: 'ice' },
    ],
    itemBoxT: [0.10, 0.29, 0.48, 0.72, 0.90],
    ambushT: [0.24, 0.56, 0.82],
  },
  {
    id: 'amalfi_coast',
    level: 4,
    difficultyTag: 'hard',
    name: 'Lv.4 · Costiera & Tornanti (Difficile)',
    subtitle: 'Serpentina Costiera sul Mare · Tornanti Tecnici · 5 Rampe Salto',
    theme: 'coastal',
    laps: 3,
    roadWidth: 24.8,
    skyColor: 0x24142d,
    fogColor: 0x2e1934,
    groundColor: 0x1d2319,
    accentHex: 0xf97316,
    waypoints: [
      [0, 0],
      [0, -220],
      [160, -340],
      [380, -280],
      [540, -410],
      [740, -340],
      [810, -140],
      [660, 20],
      [480, -40],
      [350, 110],
      [520, 250],
      [675, 360],
      [585, 515],
      [340, 560],
      [140, 440],
      [-40, 520],
      [-260, 460],
      [-340, 270],
      [-190, 150],
      [-20, 130],
    ],
    branches: [
      {
        name: 'Passo Scogliera',
        width: 13.8,
        points: [
          [380, -280],
          [560, -240],
          [660, 20],
        ],
        boostFracs: [0.5],
      },
      {
        name: 'Tornante Belvedere',
        width: 13.8,
        points: [
          [340, 560],
          [160, 360],
          [-40, 520],
        ],
        boostFracs: [0.5],
      },
    ],
    boostT: [0.06, 0.19, 0.35, 0.51, 0.67, 0.83, 0.94],
    jumpT: [0.11, 0.28, 0.48, 0.69, 0.87],
    chasmJumps: [
      { t: 0.11, chasmLen: 25, launchVy: 18.0, kind: 'sea', hasRing: true },
      { t: 0.28, chasmLen: 26, launchVy: 18.2, kind: 'sea', hasRing: true },
      { t: 0.48, chasmLen: 25, launchVy: 18.0, kind: 'sea', hasRing: true },
      { t: 0.69, chasmLen: 26, launchVy: 18.2, kind: 'sea', hasRing: true },
      { t: 0.87, chasmLen: 24, launchVy: 17.6, kind: 'sea', hasRing: true },
    ],
    movingBarriers: [
      { t: 0.20, speed: 2.35, width: 6.4 },
      { t: 0.40, speed: 2.5, width: 6.4 },
      { t: 0.60, speed: 2.4, width: 6.4 },
      { t: 0.79, speed: 2.6, width: 6.4 },
    ],
    staticBarriers: [
      { t: 0.16, lat: 5.0 },
      { t: 0.35, lat: -5.2 },
      { t: 0.55, lat: 5.0 },
      { t: 0.75, lat: -5.0 },
      { t: 0.92, lat: 4.8 },
    ],
    surfaceZones: [
      { t: 0.23, lat: -5.0, radius: 8.5, kind: 'mud' },
      { t: 0.52, lat: 5.2, radius: 8.5, kind: 'ice' },
      { t: 0.81, lat: -5.0, radius: 8.5, kind: 'mud' },
    ],
    itemBoxT: [0.08, 0.24, 0.42, 0.58, 0.76, 0.91],
    ambushT: [0.17, 0.43, 0.64, 0.85],
  },
  {
    id: 'calvanico_nightmare_gp',
    level: 5,
    difficultyTag: 'nightmare',
    name: 'Lv.5 · Gran Premio Incubo Finale (Estremo)',
    subtitle: 'Mega-Circuito 4 Quadranti · Chicane & Super Salti · 6 Rampe Salto',
    theme: 'neon_nightmare',
    laps: 3,
    roadWidth: 24.2,
    skyColor: 0x0e040c,
    fogColor: 0x190614,
    groundColor: 0x120a16,
    accentHex: 0xec4899,
    waypoints: [
      [0, 0],
      [0, -260],
      [-140, -450],
      [-400, -540],
      [-640, -400],
      [-580, -160],
      [-320, -110],
      [-190, -290],
      [90, -490],
      [420, -560],
      [720, -420],
      [840, -150],
      [690, 80],
      [460, 60],
      [410, 250],
      [640, 390],
      [540, 600],
      [250, 650],
      [40, 500],
      [-180, 610],
      [-450, 540],
      [-560, 320],
      [-360, 180],
      [-140, 230],
      [0, 145],
    ],
    branches: [
      {
        name: 'Variante Nord Neon',
        width: 13.6,
        points: [
          [90, -490],
          [370, -390],
          [690, 80],
        ],
        boostFracs: [0.5],
      },
      {
        name: 'Taglio dell’Incubo',
        width: 13.6,
        points: [
          [540, 600],
          [260, 440],
          [40, 500],
        ],
        boostFracs: [0.52],
      },
    ],
    boostT: [0.05, 0.15, 0.27, 0.40, 0.53, 0.67, 0.80, 0.93],
    jumpT: [0.09, 0.23, 0.38, 0.54, 0.71, 0.88],
    chasmJumps: [
      { t: 0.09, chasmLen: 27, launchVy: 18.8, kind: 'lava', hasRing: true },
      { t: 0.23, chasmLen: 28, launchVy: 19.2, kind: 'lava', hasRing: true },
      { t: 0.38, chasmLen: 27, launchVy: 18.8, kind: 'lava', hasRing: true },
      { t: 0.54, chasmLen: 28, launchVy: 19.2, kind: 'lava', hasRing: true },
      { t: 0.71, chasmLen: 29, launchVy: 19.5, kind: 'lava', hasRing: true },
      { t: 0.88, chasmLen: 26, launchVy: 18.6, kind: 'lava', hasRing: true },
    ],
    movingBarriers: [
      { t: 0.16, speed: 2.6, width: 6.6 },
      { t: 0.31, speed: 2.8, width: 6.6 },
      { t: 0.46, speed: 2.7, width: 6.6 },
      { t: 0.62, speed: 2.9, width: 6.6 },
      { t: 0.79, speed: 2.8, width: 6.6 },
    ],
    staticBarriers: [
      { t: 0.13, lat: -5.2 },
      { t: 0.28, lat: 5.2 },
      { t: 0.43, lat: -5.0 },
      { t: 0.59, lat: 5.2 },
      { t: 0.75, lat: -5.2 },
      { t: 0.93, lat: 4.8 },
    ],
    surfaceZones: [
      { t: 0.19, lat: 5.0, radius: 8.5, kind: 'ice' },
      { t: 0.49, lat: -5.2, radius: 8.5, kind: 'mud' },
      { t: 0.66, lat: 5.2, radius: 8.5, kind: 'ice' },
      { t: 0.84, lat: -5.0, radius: 8.5, kind: 'mud' },
    ],
    itemBoxT: [0.06, 0.20, 0.34, 0.50, 0.64, 0.78, 0.91],
    ambushT: [0.14, 0.34, 0.56, 0.76, 0.90],
  },
];

export const RACE_ITEMS = {
  manhole: {
    id: 'manhole',
    name: 'Tombino di Ghisa',
    short: 'TOMBINO',
    icon: '🕳️',
    color: '#94a3b8',
    desc: 'Lancia un tombino pesante che rimbalza sui muri!',
  },
  turbo_coffee: {
    id: 'turbo_coffee',
    name: 'Turbo Caffè GP',
    short: 'TURBO CAFFÈ',
    icon: '⚡',
    color: '#38bdf8',
    desc: 'Overdrive istantaneo per 2.2s + fiamme allo scarico!',
  },
  rpg_shell: {
    id: 'rpg_shell',
    name: 'Razzo RPG-7 Guidato',
    short: 'RPG GUIDATO',
    icon: '🚀',
    color: '#ef4444',
    desc: 'Aggancia il rivale davanti a te e lo fa sbandare!',
  },
  emp_shield: {
    id: 'emp_shield',
    name: 'Scudo EMP Calvanico',
    short: 'SCUDO EMP',
    icon: '🛡️',
    color: '#a855f7',
    desc: 'Immunità a colpi, trappole e olio per 6 secondi!',
  },
  extinguisher_trap: {
    id: 'extinguisher_trap',
    name: 'Trappola Estintore',
    short: 'TRAPPOLA',
    icon: '🧯',
    color: '#f97316',
    desc: 'Sgancia un estintore esplosivo dietro la tua auto!',
  },
  oil_slick: {
    id: 'oil_slick',
    name: "Chiazza d'Olio",
    short: 'OLIO PISTA',
    icon: '🛢️',
    color: '#14b8a6',
    desc: 'Lascia una scia d’olio scivolosa che manda in testacoda chi ti insegue!',
  },
  shock_wave: {
    id: 'shock_wave',
    name: "Onda d'Urto Sonic",
    short: "ONDA D'URTO",
    icon: '💥',
    color: '#facc15',
    desc: 'Impulso a 360° (15m): spazza via e stordisce tutti i rivali vicini!',
  },
  nitro_refill: {
    id: 'nitro_refill',
    name: 'Bombola Nitro 100%',
    short: 'NITRO +100%',
    icon: '🔥',
    color: '#fb7185',
    desc: 'Riempie al 100% la barra Nitro [F] + scatto immediato!',
  },
  blue_shell: {
    id: 'blue_shell',
    name: 'Guscio Blu Calvanico',
    short: 'GUSCIO BLU',
    icon: '🔵',
    color: '#2563eb',
    desc: 'Vola in alto e piomba SEMPRE su chi è 1°, scudo o no! Solo per chi è ultimo.',
  },
};

export const RACE_AI_DRIVERS = [
  {
    id: 'ai_gaudieri',
    entityId: 'gaudieri',
    name: 'Prof. Gaudieri',
    vehicleType: 'car',
    carConfig: { paint: 'crimson', wheel: 'turbine', interior: 'carbon', power: 'twin_turbo', aero: 'gt_wing' },
    bikeConfig: { paint: 'rosso', engine: 'v4_gp_topspeed', tires: 'slick_gp', suspension: 'track_stiff', exhaust: 'twin_nitro' },
    scale: 1.0,
    skill: 0.96,
    throwItem: 'manhole',
    accent: '#ef4444',
  },
  {
    id: 'ai_votozero',
    entityId: 'votozero',
    name: 'Prof. Voto=0',
    vehicleType: 'bike',
    carConfig: { paint: 'carbon', wheel: 'mesh', interior: 'alcantara', power: 'hyper_hybrid', aero: 'time_attack' },
    bikeConfig: { paint: 'sapphire', engine: 'v4_gp_topspeed', tires: 'forged_carbon', suspension: 'track_stiff', exhaust: 'underbelly_gp' },
    scale: 1.0,
    skill: 1.0,
    throwItem: 'manhole',
    accent: '#f59e0b',
  },
  {
    id: 'ai_ziobenni',
    entityId: 'ziobenni',
    name: 'Zio Benni GIGANTE',
    vehicleType: 'car',
    carConfig: { paint: 'ember', wheel: 'turbine', interior: 'leather', power: 'twin_turbo', aero: 'street' },
    bikeConfig: { paint: 'copper', engine: 'turbo_nitros', tires: 'supermoto_drift', suspension: 'ohlins_balanced', exhaust: 'twin_nitro' },
    scale: 1.38,
    skill: 0.93,
    throwItem: 'manhole',
    accent: '#f97316',
  },
  {
    id: 'ai_neko',
    entityId: 'neko',
    name: 'Neko Gaudieri',
    vehicleType: 'bike',
    carConfig: { paint: 'bone', wheel: 'aero', interior: 'mix', power: 'v8_track', aero: 'gt_wing' },
    bikeConfig: { paint: 'magenta', engine: 'inline4_sprint', tires: 'slick_gp', suspension: 'track_stiff', exhaust: 'akrapovic_ti' },
    scale: 0.96,
    skill: 0.97,
    throwItem: 'extinguisher_trap',
    accent: '#ec4899',
  },
  {
    id: 'ai_diva',
    entityId: 'diva',
    name: 'Diva Gaudieri',
    vehicleType: 'car',
    carConfig: { paint: 'crimson', wheel: 'mesh', interior: 'nappa', power: 'hyper_hybrid', aero: 'time_attack' },
    bikeConfig: { paint: 'violet', engine: 'electric_hyper', tires: 'magnesium_sprint', suspension: 'ohlins_balanced', exhaust: 'underbelly_gp' },
    scale: 1.0,
    skill: 0.98,
    throwItem: 'rpg_shell',
    accent: '#a855f7',
  },
];

export function buildRaceInitState({ members, settings }) {
  const trackId = settings?.raceTrack || 'calvanico_school';
  const laps = Math.max(1, Math.min(5, settings?.raceLaps || 3));
  const difficulty = RACE_DIFFICULTIES[settings?.raceDifficulty] ? settings.raceDifficulty : 'normal';
  const friendlyFire = settings?.friendlyFire !== undefined ? !!settings.friendlyFire : true;

  // Individual selectable animatronic bot roster — supports 0 bots (empty array []) up to all 5!
  const activeRaceEntities = Array.isArray(settings?.raceActiveEntities)
    ? settings.raceActiveEntities.filter((id) => RACE_AI_DRIVERS.some((d) => d.entityId === id))
    : ['gaudieri', 'ziobenni'];

  const racers = [];

  (members || []).forEach((m, idx) => {
    racers.push({
      id: m.code,
      name: m.name,
      isAI: false,
      vehicleType: sanitizeVehicleType(m.vehicleType),
      carConfig: sanitizeCarConfig(m.carConfig),
      bikeConfig: sanitizeBikeConfig(m.bikeConfig),
      scale: 1,
      accent: SQUAD_COLORS[(m.colorIdx ?? idx) % SQUAD_COLORS.length].hex,
    });
  });

  // Add ONLY the animatronic AI drivers enabled by the Host!
  for (const ai of RACE_AI_DRIVERS) {
    if (!activeRaceEntities.includes(ai.entityId)) continue;
    racers.push({
      id: ai.id,
      entityId: ai.entityId,
      name: ai.name,
      isAI: true,
      vehicleType: sanitizeVehicleType(ai.vehicleType),
      carConfig: sanitizeCarConfig(ai.carConfig),
      bikeConfig: sanitizeBikeConfig(ai.bikeConfig),
      scale: ai.scale,
      skill: ai.skill,
      throwItem: ai.throwItem,
      accent: ai.accent,
    });
  }

  return {
    mode: 'racing',
    trackId,
    laps,
    difficulty,
    friendlyFire,
    activeRaceEntities,
    racers,
  };
}
