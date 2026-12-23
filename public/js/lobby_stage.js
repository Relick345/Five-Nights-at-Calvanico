// ============================================================================
// THE LOBBY — the little theatre of the pizzeria: a wooden stage with a painted
// night of Calvanico behind it, curtains, footlights, amplifiers, and the dining
// room in the dark around it. Same models and same batching as the nights.
// ============================================================================
import * as THREE from 'three';
import { ChunkBatcher, DET, F_NY, F_NZ, F_PX, F_PY, F_PZ, F_NX } from './royale_batch.js';
import { kitNow, loadKit } from './kit.js';
import { loadSurfaces } from './surfaces.js';

const BACK = -4.7;
const FRONT = 3.3;
const W = 6.6;
const HALL = -0.75;

function tex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** the scenery at the back: the village at night, painted on cloth */
function paintBackdrop(g, w, h) {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0b1a30');
  sky.addColorStop(0.55, '#1d3d58');
  sky.addColorStop(0.8, '#4a6a72');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  let s = 11;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#d8dcc8';
  for (let i = 0; i < 130; i++) {
    g.globalAlpha = 0.25 + r() * 0.6;
    const q = 1 + r() * 1.8;
    g.fillRect(r() * w, r() * h * 0.55, q, q);
  }
  g.globalAlpha = 1;
  const mx = w * 0.24;
  const my = h * 0.27;
  const halo = g.createRadialGradient(mx, my, 20, mx, my, 170);
  halo.addColorStop(0, 'rgba(230,225,190,.5)');
  halo.addColorStop(1, 'rgba(230,225,190,0)');
  g.fillStyle = halo;
  g.fillRect(mx - 180, my - 180, 360, 360);
  g.fillStyle = '#e4dfc2';
  g.beginPath();
  g.arc(mx, my, 44, 0, 7);
  g.fill();
  g.fillStyle = 'rgba(150,150,130,.35)';
  for (const [a, b, q] of [[-12, -8, 10], [14, 6, 8], [-4, 18, 6]]) {
    g.beginPath();
    g.arc(mx + a, my + b, q, 0, 7);
    g.fill();
  }
  const hill = (base, amp, col, k) => {
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) g.lineTo(x, h * base - Math.abs(Math.sin(x * k + base * 9)) * amp - Math.sin(x * k * 2.7) * amp * 0.25);
    g.lineTo(w, h);
    g.fill();
  };
  hill(0.56, 110, '#23475a', 0.0042);
  hill(0.63, 70, '#1b3a48', 0.0068);
  // houses on the slope, with a bell tower
  for (let i = 0; i < 26; i++) {
    const x = w * 0.1 + ((i * 0.8 * w) / 26) + r() * 14;
    const y = h * (0.67 - 0.09 * Math.sin((i / 26) * Math.PI)) + r() * 14;
    const a = 26 + r() * 24;
    const b = 26 + r() * 34;
    g.fillStyle = ['#2b4350', '#33414a', '#3a4648'][i % 3];
    g.fillRect(x, y - b, a, b + 60);
    g.fillStyle = '#4a302c';
    g.beginPath();
    g.moveTo(x - 4, y - b);
    g.lineTo(x + a / 2, y - b - 12);
    g.lineTo(x + a + 4, y - b);
    g.fill();
    g.fillStyle = '#e6b45e';
    for (let k = 0; k < 3; k++) if (r() > 0.45) g.fillRect(x + 5 + (k % 2) * (a / 2), y - b + 8 + k * 11, 5, 7);
  }
  const tx = w * 0.64;
  g.fillStyle = '#314650';
  g.fillRect(tx, h * 0.36, 30, h * 0.36);
  g.fillStyle = '#4a302c';
  g.beginPath();
  g.moveTo(tx - 5, h * 0.36);
  g.lineTo(tx + 15, h * 0.28);
  g.lineTo(tx + 35, h * 0.36);
  g.fill();
  g.fillStyle = '#e6b45e';
  g.fillRect(tx + 10, h * 0.39, 10, 15);
  hill(0.8, 26, '#0f242c', 0.012);
}

export class LobbyStage {
  constructor({ TEX, shadows = true }) {
    this.group = new THREE.Group();
    this.shadows = shadows;
    this.low = false;
    this.bulbs = [];
    loadSurfaces().catch?.(() => {});
    this._lights();
    this._cloth(TEX);
    this._build();
    if (!kitNow('props')) loadKit('props').then(() => this._build(), () => {});
  }

  _lights() {
    // warm key from the front, cool rim from behind, soft fill: the player is always the brightest thing
    const spot = (hex, power, x, y, z, tx, ty, tz, angle, soft) => {
      const l = new THREE.SpotLight(hex, power, 30, angle, soft, 1.5);
      l.position.set(x, y, z);
      l.target.position.set(tx, ty, tz);
      this.group.add(l, l.target);
      return l;
    };
    this.key = spot(0xffe0b8, 220, -3.4, 6.4, 7.6, 0, 0.9, 0.7, 0.5, 0.75);
    this.key.castShadow = this.shadows;
    this.key.shadow.mapSize.set(1024, 1024);
    this.key.shadow.bias = -0.0006;
    this.key.shadow.normalBias = 0.03;
    this.back = spot(0xffb06a, 130, 3.6, 6.2, 4.5, 0.6, 1, -3.2, 0.62, 0.9);
    this.rim = spot(0x6fb4d8, 210, 3.8, 5.6, -4.2, 0, 1.1, 0.8, 0.6, 0.8);
    this.rim2 = spot(0x6fb4d8, 130, -4.4, 5.2, -4.0, 0, 1.1, 0.8, 0.6, 0.8);
    const p = (hex, power, x, y, z, d) => {
      const l = new THREE.PointLight(hex, power, d, 1.6);
      l.position.set(x, y, z);
      this.group.add(l);
      return l;
    };
    p(0xffb870, 14, -7.8, 2.4, 1.6, 9);
    p(0xffb870, 14, 7.8, 2.4, 1.6, 9);
    p(0x4f9fc0, 10, 0, 3, BACK + 1.3, 9);
  }

  _cloth(TEX) {
    const add = (geo, mat, x, y, z) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      this.group.add(m);
      return m;
    };
    this.backTex = tex(1024, 640, paintBackdrop);
    add(new THREE.PlaneGeometry(9.2, 5.75), new THREE.MeshBasicMaterial({ map: this.backTex, color: 0xc8c8c8, fog: false }), 0, 2.9, BACK + 0.12);
    // sign with a row of bulbs around
    if (TEX.neonSign) add(new THREE.PlaneGeometry(4.9, 1.05), new THREE.MeshBasicMaterial({ map: TEX.neonSign, color: 0xd8d8d8 }), 0, 4.72, -2.83);
    // curtains: folds that fall, wider at the bottom, tied to the side
    const cloth = (x0, x1, y0, y1, z, folds, depth, tie) => {
      const nx = folds * 8;
      const ny = 14;
      const g = new THREE.PlaneGeometry(1, 1, nx, ny);
      const P = g.attributes.position;
      const side = x0 < 0 ? -1 : 1;
      for (let i = 0; i < P.count; i++) {
        const u = P.getX(i) + 0.5;
        const v = P.getY(i) + 0.5; // 0 bottom, 1 top
        let x = x0 + (x1 - x0) * u;
        if (tie) {
          const pinch = Math.exp(-(((v - 0.3) / 0.2) ** 2)) * 0.5;
          const e = side < 0 ? x0 : x1;
          x = e + (x - e) * (1 - pinch) * (0.86 + 0.14 * v);
        }
        const fold = Math.sin(u * folds * Math.PI * 2) * depth * (0.7 + 0.5 * (1 - v)) + Math.sin(u * folds * 5.1 + v * 3) * depth * 0.25;
        P.setXYZ(i, x, y0 + (y1 - y0) * v, z + fold);
      }
      g.computeVertexNormals();
      return g;
    };
    this.velvet = new THREE.MeshStandardMaterial({ color: 0x5a141c, roughness: 0.95, side: THREE.DoubleSide });
    for (const [a, b] of [[-W - 0.2, -2.9], [2.9, W + 0.2]]) {
      const m = add(cloth(a, b, 0.02, 6.2, -2.95, 9, 0.13, true), this.velvet, 0, 0, 0);
      m.receiveShadow = true;
    }
    // valance with scallops
    const g = cloth(-W - 0.2, W + 0.2, 0, 1, -2.7, 30, 0.07, false);
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const v = P.getY(i);
      const drop = 0.62 + 0.4 * Math.abs(Math.cos((P.getX(i) / (W * 2)) * Math.PI * 5));
      P.setY(i, 6.3 - (1 - v) * drop);
    }
    g.computeVertexNormals();
    add(g, this.velvet, 0, 0, 0);
    // light bulbs: one mesh, they breathe a little
    this.bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd090 });
    const list = [];
    for (let i = 0; i < 21; i++) list.push([-2.6 + i * 0.26, 5.32, -2.78], [-2.6 + i * 0.26, 4.12, -2.78]);
    for (let i = 1; i < 4; i++) for (const s of [-1, 1]) list.push([s * 2.6, 4.12 + i * 0.3, -2.78]);
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) for (let i = 0; i <= 14; i++) {
      const u = i / 14;
      list.push([s * (6.4 + k * 2.2) , 4.5 - Math.sin(u * Math.PI) * 0.8, -3 + u * 9]);
    }
    const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.036, 8, 6), this.bulbMat, list.length);
    const M = new THREE.Matrix4();
    list.forEach((p, i) => inst.setMatrixAt(i, M.makeTranslation(p[0], p[1], p[2])));
    inst.frustumCulled = false;
    this.group.add(inst);
    this.strings = list.slice(-60);
  }

  _build() {
    if (this.stuff) for (const m of this.stuff.meshes) {
      this.group.remove(m);
      m.geometry.dispose();
    }
    const b = new ChunkBatcher();
    const box = (l, x0, y0, z0, x1, y1, z1, hex, det = 'flat', o = {}) => b.box(l, x0, y0, z0, x1, y1, z1, hex, DET[det] || 0, o);
    const M = 'main';
    // stage
    box(M, -W, -0.1, BACK, W, 0, FRONT, 0x5a3e28, 'planks', { faces: F_PY | F_PZ });
    box(M, -W, HALL, FRONT - 0.12, W, -0.1, FRONT - 0.02, 0x3a2418, 'wood', { faces: F_PZ });
    box(M, -W - 0.05, -0.08, FRONT - 0.06, W + 0.05, 0.04, FRONT + 0.06, 0x9a7434, 'wood', { met: 90 });
    for (let x = -6; x <= 6; x += 1.5) box(M, x - 0.05, HALL, FRONT - 0.03, x + 0.05, -0.08, FRONT + 0.02, 0x2a180e, 'wood');
    for (let x = -5.6; x <= 5.7; x += 0.8) {
      box('inner', x - 0.13, 0.03, FRONT - 0.32, x + 0.13, 0.15, FRONT - 0.16, 0x2a2a2c, 'flat', { met: 140 });
      box('inner', x - 0.09, 0.06, FRONT - 0.36, x + 0.09, 0.13, FRONT - 0.32, 0xffc070, 'flat', { emi: 60, faces: F_NZ });
    }
    // round rug under the players
    const disc = (r0, r1, y, hex) => b.geo(M, new THREE.CylinderGeometry(r0, r1, 0.012, 56).translate(0, y, 0.75), hex, DET.fabric);
    disc(2.45, 2.45, 0.006, 0x8a6a34);
    disc(2.34, 2.34, 0.009, 0x1f3a40);
    disc(1.76, 1.76, 0.012, 0x8a6a34);
    disc(1.7, 1.7, 0.015, 0x28474d);
    // walls of the theatre and of the dining room
    box(M, -W - 0.2, 0, BACK - 0.2, W + 0.2, 7.4, BACK, 0x3a2c28, 'brick', { faces: F_PZ });
    for (const s of [-1, 1]) {
      const x = s * (W + 0.6);
      box(M, Math.min(x, x - s * 0.8), HALL, -3.2, Math.max(x, x - s * 0.8), 7.4, -2.5, 0x4a2a1c, 'wood');
      box(M, x - 0.5, HALL, -2.52, x + 0.5, HALL + 0.6, -2.4, 0x8a6a34, 'wood', { met: 80 });
      box(M, x - 0.32, 0.3, -2.52, x + 0.32, 5.6, -2.46, 0x5e3624, 'wood');
      box(M, x - 0.26, 0.4, -2.47, x + 0.26, 5.5, -2.43, 0x3c2016, 'wood');
      box(M, Math.min(s * 7.2, s * 13), HALL, -3.0, Math.max(s * 7.2, s * 13), HALL + 1.3, -2.9, 0x6a3024, 'wood', { faces: F_PZ });
      box(M, Math.min(s * 7.2, s * 13), HALL + 1.3, -3.0, Math.max(s * 7.2, s * 13), 6, -2.9, 0x8a6c3e, 'paint', { faces: F_PZ });
      box(M, Math.min(s * 7.2, s * 13), HALL + 1.28, -2.95, Math.max(s * 7.2, s * 13), HALL + 1.36, -2.84, 0x3a1a12, 'wood');
      box(M, Math.min(s * 11.8, s * 12), HALL, -3, Math.max(s * 11.8, s * 12), 6, 9, 0x8a6c3e, 'paint', { faces: s < 0 ? F_PX : F_NX });
    }
    box(M, -W - 1, 6.1, -3.1, W + 1, 7.4, -2.6, 0x4a2a1c, 'wood');
    box(M, -W - 1, 6.05, -2.62, W + 1, 6.2, -2.5, 0x9a7434, 'wood', { met: 90 });
    // sign box
    box(M, -2.75, 4.02, -3.02, 2.75, 5.42, -2.86, 0x1a1416, 'paint', { met: 90 });
    // checkered floor of the room
    for (let x = -12; x < 12; x++) for (let z = -3; z < 9; z++) {
      if (Math.abs(x + 0.5) < W && z < FRONT - 0.5) continue;
      box(M, x, HALL - 0.05, z, x + 1, HALL, z + 1, (x + z) & 1 ? 0x9a8e7c : 0x5a201e, 'ceramic', { faces: F_PY });
    }
    box(M, -12, 6, -3, 12, 6.1, 9, 0x2a1c1e, 'paint', { faces: F_NY });
    // wires of the string lights
    for (let i = 1; i < this.strings.length; i++) {
      const [p, q] = [this.strings[i - 1], this.strings[i]];
      if (q[2] < p[2]) continue;
      box(M, p[0] - 0.006, Math.min(p[1], q[1]) + 0.035, p[2], p[0] + 0.006, Math.min(p[1], q[1]) + 0.05, q[2], 0x1a1614);
    }
    // things on the stage
    const put = (part, x, y, z, rot, s = 1, colors) => b.model('inner', part, x, y, z, rot, s, colors);
    put('arcade', -5.6, 0, -2.0, 0.55, 1, { main: 0x5a2030 });
    put('arcade', -5.75, 0, -0.9, 0.9, 1, { main: 0x1f4a5a });
    put('speaker', -4.55, 0, -2.35, 0.3, 1.1);
    put('speaker', 4.55, 0, -2.35, -0.3, 1.1);
    put('jukebox', 5.6, 0, -1.9, -0.6);
    put('claw', 5.75, 0, -0.55, -0.95, 1);
    put('drums', 0, 0, -4.05, 0, 0.9, { main: 0x7a2a2a });
    put('mic', -2.45, 0, -1.7, 0.3);
    put('mic', 2.45, 0, -1.7, -0.3);
    put('crate', -4.95, 0, 1.9, 0.4, 0.62);
    put('plant_tall', 5.6, 0, 1.6, 0, 1);
    // the dining room
    for (const [x, z, r] of [[-9.1, 0.2, 0], [9.1, 0.2, 0], [-9.3, 3.4, 0], [9.3, 3.4, 0]]) {
      put('party_table', x, HALL, z, r);
      for (const q of [-0.7, 0, 0.7]) {
        put('chair', x + q, HALL, z - 0.85, 0);
        put('chair', x + q, HALL, z + 0.85, Math.PI);
      }
    }
    put('booth', -11, HALL, -1.6, Math.PI / 2, 1, { main: 0x7a2a26 });
    put('booth', 11, HALL, -1.6, -Math.PI / 2, 1, { main: 0x7a2a26 });
    // balloons
    for (const [x, z] of [[-6.1, 2.2], [6.1, 2.4]]) [0x9a2f2a, 0xc09a3a, 0x2f6a80].forEach((hex, i) => {
      const y = 1.9 + i * 0.22;
      const px = x + (i - 1) * 0.24;
      b.geo('inner', new THREE.SphereGeometry(0.17, 14, 10).scale(1, 1.18, 1).translate(px, y, z + (i % 2) * 0.16), hex, 0, 0, 90);
      b.geo('inner', new THREE.CylinderGeometry(0.004, 0.004, y - 0.2, 4).translate(px, (y - 0.2) / 2, z + (i % 2) * 0.16), 0xb0a890);
    });
    b.finish(this.group, { detail: true, pbr: true });
    for (const m of b.meshes) {
      m.receiveShadow = this.shadows && m.userData.layer !== 'glass';
      m.castShadow = this.shadows && m.userData.layer === 'inner';
    }
    this.stuff = b;
  }

  update(now) {
    const k = 0.86 + 0.14 * Math.sin(now * 0.0021) * Math.sin(now * 0.0007);
    this.bulbMat.color.setRGB(1 * k, 0.72 * k, 0.4 * k);
  }
}
