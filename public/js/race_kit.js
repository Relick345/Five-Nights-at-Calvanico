// Small shared parts of the race world: noise, sign boards, plain obstacles.
import * as THREE from 'three';
import { DET } from './royale_batch.js';
import { SIGNS } from './royale_world.js';

const sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const lerp = (a, b, k) => a + (b - a) * k;
export const hash2 = (i, j) => {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function noise(x, z) {
  const i = Math.floor(x);
  const j = Math.floor(z);
  const u = sm(x - i);
  const v = sm(z - j);
  return lerp(lerp(hash2(i, j), hash2(i + 1, j), u), lerp(hash2(i, j + 1), hash2(i + 1, j + 1), u), v);
}
export const fbm = (x, z) => noise(x, z) * 0.55 + noise(x * 2.1 + 5.2, z * 2.1 + 1.3) * 0.3 + noise(x * 4.3, z * 4.3 + 9) * 0.15;

/** extra pictures after the shop signs of the island */
export const BOARDS = [
  ['>>>>>', '#111111', '#f5c518'], ['<<<<<', '#111111', '#f5c518'], ['CALVANICO GP', '#0a0b0e', '#f5c518'], ['GAUDIERI MOTORI', '#7f1d1d', '#ffffff'],
  ['IRNO OLIO', '#14532d', '#fef9c3'], ['VANTA', '#0a0b0e', '#38bdf8'], ['ZIO BENNI PIZZA', '#f5c518', '#111111'], ['NON GUARDARLI', '#1a0505', '#ef4444'],
  ['STRADA CHIUSA', '#c42a2a', '#ffffff'], ['PERICOLO', '#f5c518', '#111111'], ['FREDDIE SHOW', '#2b0a3a', '#fde047'], ['OSPEDALE', '#ffffff', '#c42a2a'],
  ['TORNA INDIETRO', '#0a0b0e', '#c42a2a'], ['CALVANICO 2 KM', '#1d3f8a', '#ffffff'], ['BENVENUTI', '#1d3f8a', '#ffffff'], ['ARRIVO', '#0a0b0e', '#ffffff'],
];
export const BOARD = Object.fromEntries(['right', 'left', 'gp', 'motori', 'olio', 'vanta', 'pizza', 'dont', 'closed', 'danger', 'show', 'hospital', 'back', 'km', 'welcome', 'finish'].map((k, i) => [k, SIGNS.length + i]));
export const ROWS = Math.ceil((SIGNS.length + BOARDS.length) / 2);

export function boardAtlas() {
  const all = [...SIGNS, ...BOARDS];
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = ROWS * 64;
  const g = c.getContext('2d');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  all.forEach(([t, bg, fg], i) => {
    const x = (i % 2) * 512;
    const y = Math.floor(i / 2) * 64;
    g.fillStyle = bg;
    g.fillRect(x, y, 512, 64);
    if (t[0] === '>' || t[0] === '<') {
      g.fillStyle = fg;
      const d = t[0] === '>' ? 1 : -1;
      for (let k = 0; k < 6; k++) {
        const a = x + 45 + k * 84;
        g.beginPath();
        for (const [p, q] of [[-16, 6], [8, 6], [30, 32], [8, 58], [-16, 58], [6, 32]]) g.lineTo(a + p * d, y + q);
        g.fill();
      }
      return;
    }
    g.fillStyle = fg;
    let s = 46;
    do g.font = `900 ${s--}px "Barlow Condensed", "Arial Black", Arial, sans-serif`;
    while (g.measureText(t).width > 470);
    g.fillText(t, x + 256, y + 34);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ---------------------------------------------------------------------------
// default obstacles
// ---------------------------------------------------------------------------
export function moverTrolley(B, w) {
  B.box('main', -w / 2, 0.35, -0.8, w / 2, 1.5, 0.8, 0xc98a1a, DET.metal);
  for (let i = 0; i < 6; i++) B.quad('detail', [-w / 2 + (i * w) / 6, 0.4, 0.82], [-w / 2 + (i * w) / 6 + w / 12, 0.4, 0.82], [-w / 2 + (i * w) / 6 + w / 6, 1.45, 0.82], [-w / 2 + (i * w) / 6 + w / 12, 1.45, 0.82], 0x17181a, DET.paint);
  for (const x of [-w * 0.38, w * 0.38]) for (const z of [-0.5, 0.5]) B.box('detail', x - 0.3, 0.02, z - 0.12, x + 0.3, 0.5, z + 0.12, 0x26282b, 0);
  B.box('detail', -0.2, 1.5, -0.2, 0.2, 1.85, 0.2, 0xff7a1a, 0, { emi: 50 });
}

export function blockWreck(W, i) {
  W.car(0, 0, 1.1 + i * 0.4, ['sedan', 'hatch', 'van', 'suv'][i % 4], [0x6a3a2a, 0x3a4048, 0x7a7466][i % 3], 0);
  for (const [x, z] of [[-2.4, 2.4], [2.2, 2.6], [0, 3.1]]) W.batch.model('detail', 'cone', x, 0, z, i, 1.2);
}

export function blockBarriers(W) {
  for (const x of [-1.15, 1.15]) W.batch.model('detail', 'barrier', x, 0, 0, 0, [1.05, 1.25, 1.3]);
  W.batch.model('detail', 'tires', -1.1, 0, -1.1, 0.4, 1.3);
  W.batch.model('detail', 'tires', 1.2, 0, -1.2, 1.4, 1.3);
  for (const x of [-2, 2]) W.batch.model('detail', 'cone', x, 0, 1.6, 0, 1.2);
}

