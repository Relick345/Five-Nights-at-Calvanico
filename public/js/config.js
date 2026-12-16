export const GAME_TITLE = 'FIVE NIGHTS AT CALVANICO';
export const TILE_SIZE = 4;

export const SKINS = [
  { id: 'guard', name: 'Guardia', shirt: 0x264b82, pants: 0x161822, hat: 'cap', hatCol: 0x264b82, visor: null },
  { id: 'tech', name: 'Tecnico', shirt: 0xd97706, pants: 0x27272a, hat: 'helmet', hatCol: 0xfacc15, visor: null },
  { id: 'swat', name: 'Tattico', shirt: 0x18181b, pants: 0x09090b, hat: 'cap', hatCol: 0x111114, visor: 0x22c55e },
  { id: 'chef', name: 'Zio Benni Crew', shirt: 0x9b1c2c, pants: 0x3b4d36, hat: 'chef', hatCol: 0xf8fafc, visor: null },
  { id: 'detective', name: 'Detective', shirt: 0x6b4423, pants: 0x291d14, hat: 'fedora', hatCol: 0x4a2e16, visor: null },
  { id: 'cyborg', name: 'Cyborg', shirt: 0x64748b, pants: 0x334155, hat: 'none', hatCol: 0x475569, visor: 0x38bdf8 },
];

export const WEAPONS = {
  flashlight: {
    id: 'flashlight',
    key: '1',
    name: 'Torcia & Colpo',
    shortName: 'TORCIA',
    damage: 22,
    stunSec: 1.25,
    range: 3.3,
    cooldown: 0.72,
    knockback: 2.8,
    melee: true,
    noiseRange: 10,
  },
  taser: {
    id: 'taser',
    key: '2',
    name: 'Taser Calvanico',
    shortName: 'TASER',
    damage: 38,
    stunSec: 3.6,
    range: 18.0,
    cooldown: 1.05,
    knockback: 2.6,
    startAmmo: 6,
    maxAmmo: 12,
    noiseRange: 20,
  },
  shotgun: {
    id: 'shotgun',
    key: '3',
    name: 'Pompa Scaccia-Prof',
    shortName: 'POMPA',
    damage: 72,
    stunSec: 2.3,
    range: 14.5,
    cooldown: 1.15,
    knockback: 6.4,
    startAmmo: 4,
    maxAmmo: 10,
    noiseRange: 34,
  },
  trap: {
    id: 'trap',
    key: '4',
    name: 'Trappola Shock',
    shortName: 'TRAPPOLA',
    damage: 45,
    stunSec: 6.0,
    range: 3.5,
    cooldown: 0.9,
    startAmmo: 2,
    maxAmmo: 4,
    noiseRange: 8,
  },
};

export const WEAPON_ORDER = ['flashlight', 'taser', 'shotgun', 'trap'];

export const TAUNT_LINES = [
  'PROF, NON MI PUÒ INTERROGARE!',
  'HO GIUSTIFICATO SUL REGISTRO!',
  'VIENI QUI SE HAI CORAGGIO!',
  'ZIO BENNI, UN CAFFÈ AL VOLO!',
  'NON METTERMI VOTO ZERO!',
  'CALVANICO NON MI FERMERÀ!',
];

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
    patrolSpeed: 3.1,
    chaseSpeed: 4.5,
    sightRange: 25,
    hearingMult: 1.05,
    stunMult: 1.0,
    maxHp: 125,
    koDuration: 14,
    attackDamage: 50,
    spawnTile: { col: 8, row: 14 },
  },
  votozero: {
    id: 'votozero',
    name: 'Prof. Voto=0',
    role: 'Il Giudice',
    archetype: 'Udito assoluto',
    desc: 'Sente ogni passo e corre subito verso esche sonore e allarmi CCTV.',
    catchphrase: 'VOTO = 0! RIMANDATO!',
    faceTex: './assets/faces/votozero_face.png',
    cardImg: './assets/faces/votozero_card.jpg',
    accentColor: 0xf59e0b,
    cssColor: '#f59e0b',
    patrolSpeed: 2.75,
    chaseSpeed: 4.05,
    sightRange: 18,
    hearingMult: 1.55,
    stunMult: 0.95,
    maxHp: 135,
    koDuration: 15,
    attackDamage: 55,
    spawnTile: { col: 3, row: 14 },
  },
  ziobenni: {
    id: 'ziobenni',
    name: 'Zio Benni',
    role: 'Il Custode',
    archetype: 'Velocista',
    desc: 'Scatta nei corridoi a velocità folle, ma cade facilmente nelle esche e trappole.',
    catchphrase: 'TAPPA FISSA DA ZIO BENNI!',
    faceTex: './assets/faces/ziobenni_face.png',
    cardImg: './assets/faces/ziobenni_card.jpg',
    accentColor: 0xdc2626,
    cssColor: '#ef4444',
    patrolSpeed: 3.25,
    chaseSpeed: 5.05,
    sightRange: 20,
    hearingMult: 1.35,
    stunMult: 1.05,
    maxHp: 115,
    koDuration: 13,
    attackDamage: 50,
    spawnTile: { col: 15, row: 14 },
  },
  neko: {
    id: 'neko',
    name: 'Neko Gaudieri',
    role: "L'Ombra",
    archetype: 'Imboscata silenziosa',
    desc: 'Quasi silenziosa, attacca al buio. Debole a Flash Stun [Q] e Taser [2].',
    catchphrase: 'MIAO... TI HO TROVATO!',
    faceTex: './assets/faces/neko_face.png',
    cardImg: './assets/faces/neko_card.jpg',
    accentColor: 0xf97316,
    cssColor: '#fb923c',
    patrolSpeed: 3.4,
    chaseSpeed: 4.7,
    sightRange: 22,
    hearingMult: 1.15,
    stunMult: 1.55,
    maxHp: 95,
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
    patrolSpeed: 2.95,
    chaseSpeed: 4.85,
    sightRange: 23,
    hearingMult: 1.0,
    stunMult: 1.15,
    maxHp: 110,
    koDuration: 14,
    attackDamage: 52,
    spawnTile: { col: 16, row: 10 },
  },
};

export const ENTITY_ORDER = ['gaudieri', 'votozero', 'ziobenni', 'neko', 'diva'];

export const DIFFICULTIES = [
  { night: 1, label: 'Notte 1 — Primo Turno', speedMult: 0.92, batteryDrainMult: 0.85, defaultEntities: ['gaudieri', 'ziobenni'] },
  { night: 2, label: 'Notte 2 — Interrogazione', speedMult: 1.0, batteryDrainMult: 1.0, defaultEntities: ['gaudieri', 'votozero', 'ziobenni'] },
  { night: 3, label: 'Notte 3 — Tensione', speedMult: 1.06, batteryDrainMult: 1.05, defaultEntities: ['gaudieri', 'votozero', 'neko', 'diva'] },
  { night: 4, label: 'Notte 4 — Blackout', speedMult: 1.12, batteryDrainMult: 1.15, defaultEntities: ['gaudieri', 'votozero', 'ziobenni', 'neko', 'diva'] },
  { night: 5, label: 'Notte 5 — Incubo Calvanico', speedMult: 1.2, batteryDrainMult: 1.25, defaultEntities: ['gaudieri', 'votozero', 'ziobenni', 'neko', 'diva'] },
];

export const RAW_MAP = [
  '####################',
  '#P..#..............#',
  '#...#..F...#....1..#',
  '#...V......V.......#',
  '#...#......#.......#',
  '########...#########',
  '#......#...#.......#',
  '#.2....R...#....3..#',
  '#......#...B.......#',
  '########...#########',
  '#..................#',
  '#.##.##.####.##.##.#',
  '#....V........V....#',
  '#.##.##.####.##.##.#',
  '#..................#',
  '#...##........##...#',
  '#..F.#........#....#',
  '#....#........#....#',
  '#..................#',
  '#########E##########',
];

export const MAP_ROWS = RAW_MAP.length;
export const MAP_COLS = RAW_MAP[0].length;

export const ZONES = [
  { name: 'UFFICIO', col: 2, row: 2.5 },
  { name: 'ATRIO NORD', col: 7.8, row: 2.5 },
  { name: 'LAB SCIENZE', col: 15.5, row: 2.5 },
  { name: 'AULA VOTO=0', col: 3.5, row: 7 },
  { name: 'ZIO BENNI', col: 15.5, row: 7 },
  { name: 'CORRIDOIO', col: 9.5, row: 10.5 },
  { name: 'ALA SUD', col: 9.5, row: 16.5 },
  { name: 'USCITA', col: 9.5, row: 18.6 },
];

export const LOCKERS = [
  { id: 0, x: 4.45, z: 6.0, ry: Math.PI / 2 },
  { id: 1, x: 24.0, z: 4.45, ry: 0 },
  { id: 2, x: 48.45, z: 18.0, ry: Math.PI / 2 },
  { id: 3, x: 4.45, z: 30.0, ry: Math.PI / 2 },
  { id: 4, x: 52.0, z: 24.45, ry: 0 },
  { id: 5, x: 4.45, z: 42.0, ry: Math.PI / 2 },
  { id: 6, x: 75.55, z: 42.0, ry: -Math.PI / 2 },
  { id: 7, x: 44.0, z: 75.55, ry: Math.PI },
];

export const BATTERY_SPOTS = [
  { id: 0, x: 38.0, z: 6.0 },
  { id: 1, x: 66.0, z: 14.0 },
  { id: 2, x: 38.0, z: 38.0 },
  { id: 3, x: 14.0, z: 58.0 },
  { id: 4, x: 66.0, z: 66.0 },
];

export const COFFEE_SPOTS = [
  { id: 0, x: 26.0, z: 42.0 },
  { id: 1, x: 62.0, z: 30.0 },
  { id: 2, x: 38.0, z: 70.0 },
];

export const AMMO_SPOTS = [
  { id: 0, x: 26.0, z: 6.0 },
  { id: 1, x: 58.0, z: 10.0 },
  { id: 2, x: 18.0, z: 30.0 },
  { id: 3, x: 58.0, z: 58.0 },
];

export const MEDKIT_SPOTS = [
  { id: 0, x: 10.0, z: 10.0 },
  { id: 1, x: 58.0, z: 26.0 },
  { id: 2, x: 30.0, z: 66.0 },
];

export const CHARGE_STATION = { x: 6.0, z: 4.42 };

export const CCTV_CAMERAS = [
  { id: 0, name: 'CAM-01 ATRIO NORD', x: 21.0, y: 3.35, z: 5.0, yaw: -2.35, pitch: -0.30 },
  { id: 1, name: 'CAM-02 LAB SCIENZE', x: 74.5, y: 3.35, z: 5.0, yaw: 2.35, pitch: -0.30 },
  { id: 2, name: 'CAM-03 HALL CENTRALE', x: 38.0, y: 3.35, z: 22.0, yaw: Math.PI, pitch: -0.28 },
  { id: 3, name: 'CAM-04 CORRIDOIO SUD', x: 6.0, y: 3.35, z: 58.0, yaw: -2.2, pitch: -0.30 },
  { id: 4, name: 'CAM-05 USCITA CALVANICO', x: 38.0, y: 3.35, z: 74.5, yaw: 0.0, pitch: -0.28 },
];

export const SURVIVAL_TIPS = [
  'Usa [1] Torcia, [2] Taser, [3] Fucile a Pompa e [4] Trappola Shock con Click Sinistro per respingere o mandare KO gli animatronic!',
  'Premi [G] per lanciare una sirena esca lungo la mira: attirerà gli animatronic anche durante un inseguimento!',
  'Premi [H] per urlare una provocazione e attirare i nemici lontano dai compagni feriti!',
  'Raccogli Casse Munizioni e Medikit nei corridoi per ricaricare Taser, Pompa e curare le ferite sanguinanti.',
  'Usa il Tablet CCTV [TAB / M] e premi [R] per far suonare l’allarme di una telecamera e svuotare una zona.',
  'Ripara entrambi i Quadri Elettrici (F) tenendo premuto [E] e raccogli le 3 Chiavi per sbloccare il Cancello Sud.',
  'Diva Gaudieri pattuglia ad occhi chiusi: fissarla la rallenta ma distorce la visuale!',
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

export function isWalkableTile(col, row, doors = null) {
  if (row < 0 || row >= MAP_ROWS || col < 0 || col >= MAP_COLS) return false;
  const ch = RAW_MAP[row][col];
  if (ch === '#' || ch === 'V') return false;
  if (ch === 'R' && doors && !doors.red) return false;
  if (ch === 'B' && doors && !doors.blue) return false;
  if (ch === 'E' && doors && !doors.exit) return false;
  return true;
}

export function findNearestWalkableTile(x, z, doors = null) {
  const base = worldToGrid(x, z);
  const clampedCol = Math.max(1, Math.min(MAP_COLS - 2, base.col));
  const clampedRow = Math.max(1, Math.min(MAP_ROWS - 2, base.row));
  if (isWalkableTile(clampedCol, clampedRow, doors)) {
    const ctr = tileCenter(clampedCol, clampedRow);
    return { col: clampedCol, row: clampedRow, x: ctr.x, z: ctr.z };
  }
  for (let rad = 1; rad <= 5; rad++) {
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        if (Math.abs(dr) !== rad && Math.abs(dc) !== rad) continue;
        const c = clampedCol + dc;
        const r = clampedRow + dr;
        if (isWalkableTile(c, r, doors)) {
          const ctr = tileCenter(c, r);
          return { col: c, row: r, x: ctr.x, z: ctr.z };
        }
      }
    }
  }
  const fb = tileCenter(9, 10);
  return { col: 9, row: 10, x: fb.x, z: fb.z };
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

export function findTile(ch) {
  const list = findAllTiles(ch);
  return list[0] || { col: 1, row: 1 };
}

export function isVentNorthSouth(col, row) {
  return row > 0 && RAW_MAP[row - 1][col] !== '#' && row < MAP_ROWS - 1 && RAW_MAP[row + 1][col] !== '#';
}
