// ============================================================================
// CALVANICO ROYALE — pooled effects (tracers, sparks, smoke, debris: four draw
// calls in total, nothing is allocated while shooting) and the visual sound
// detector: a ring around the crosshair with the direction of shots, footsteps,
// engines and chests.
// ============================================================================
import * as THREE from 'three';

const MAX_TR = 96;
const MAX_PT = 420;
const MAX_DB = 260;

export class RoyaleFx {
  constructor(group, { low = false } = {}) {
    this.low = low;
    this.group = group;
    // --- tracers (line segments)
    const g = new THREE.BufferGeometry();
    this.trPos = new Float32Array(MAX_TR * 6);
    this.trCol = new Float32Array(MAX_TR * 6);
    g.setAttribute('position', new THREE.BufferAttribute(this.trPos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.trCol, 3).setUsage(THREE.DynamicDrawUsage));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.lines.frustumCulled = false;
    this.tr = Array.from({ length: MAX_TR }, () => ({ t: 0, life: 0, r: 0, g: 0, b: 0 }));
    this.trI = 0;
    // --- soft points: glow (additive) and smoke (normal)
    this.glow = this._points(true);
    this.smoke = this._points(false);
    // --- debris cubes
    this.db = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), MAX_DB);
    this.db.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.db.frustumCulled = false;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX_DB; i++) {
      this.db.setMatrixAt(i, zero);
      this.db.setColorAt(i, _c.set(0xffffff));
    }
    this.dbs = Array.from({ length: MAX_DB }, () => ({ life: 0 }));
    this.dbI = 0;
    this.dbLive = 0;
    this.falling = [];
    group.add(this.lines, this.glow.obj, this.smoke.obj, this.db);
  }

  _points(additive) {
    const n = MAX_PT;
    const pos = new Float32Array(n * 3);
    const dat = new Float32Array(n * 4); // r g b a
    const siz = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aCol', new THREE.BufferAttribute(dat, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(siz, 1).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uH: { value: 700 } },
      vertexShader: 'attribute vec4 aCol; attribute float aSize; varying vec4 vC; uniform float uH; void main(){ vC = aCol; vec4 p = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*p; gl_PointSize = min(420.0, aSize*uH/max(0.3,-p.z)); if (aCol.a <= 0.0) gl_Position = vec4(2.0,2.0,2.0,1.0); }',
      fragmentShader: `varying vec4 vC; void main(){ float d = length(gl_PointCoord-0.5)*2.0; float a = vC.a * smoothstep(1.0, ${additive ? '0.0' : '0.35'}, d); if (a < 0.01) discard; gl_FragColor = vec4(vC.rgb, a);\n#include <colorspace_fragment>\n}`,
    });
    const obj = new THREE.Points(g, m);
    obj.frustumCulled = false;
    obj.renderOrder = additive ? 7 : 6;
    return { obj, pos, dat, siz, p: Array.from({ length: n }, () => ({ life: 0 })), i: 0, live: 0 };
  }

  _pt(sys, x, y, z, vx, vy, vz, life, size, grow, r, g, b, a, grav = 0) {
    const i = sys.i;
    sys.i = (i + 1) % MAX_PT;
    const q = sys.p[i];
    q.vx = vx; q.vy = vy; q.vz = vz; q.life = q.max = life; q.size = size; q.grow = grow; q.a = a; q.grav = grav;
    sys.pos[i * 3] = x; sys.pos[i * 3 + 1] = y; sys.pos[i * 3 + 2] = z;
    sys.dat[i * 4] = r; sys.dat[i * 4 + 1] = g; sys.dat[i * 4 + 2] = b; sys.dat[i * 4 + 3] = a;
    sys.siz[i] = size;
    sys.live = 1;
  }

  tracer(sx, sy, sz, ex, ey, ez, cls) {
    const i = this.trI;
    this.trI = (i + 1) % MAX_TR;
    const q = this.tr[i];
    q.life = q.max = cls === 'sniper' ? 0.3 : 0.1;
    [q.r, q.g, q.b] = cls === 'sniper' ? [0.75, 0.95, 1.2] : [1.3, 1.0, 0.5];
    this.trPos.set([sx, sy, sz, ex, ey, ez], i * 6);
    this.trLive = true;
    this.trDirty = true;
    this._pt(this.glow, sx, sy, sz, 0, 0, 0, 0.06, cls === 'shotgun' ? 0.9 : 0.55, 2, 1.0, 0.75, 0.3, 0.9);
  }

  impact(x, y, z, hex = 0xd6d3d1) {
    _c.set(hex);
    this._pt(this.smoke, x, y, z, 0, 0.5, 0, 0.45, 0.22, 1.3, _c.r, _c.g, _c.b, 0.6);
    this._pt(this.glow, x, y, z, 0, 0, 0, 0.09, 0.3, 0, 1, 0.8, 0.45, 0.9);
    for (let k = 0; k < 3; k++) this._pt(this.glow, x, y, z, rn(3), 1 + Math.random() * 2.5, rn(3), 0.3, 0.06, 0, 1, 0.8, 0.4, 1, 9);
  }

  sparkle(x, y, z, hex) {
    _c.set(hex);
    for (let k = 0; k < 16; k++) this._pt(this.glow, x, y, z, rn(2.6), 1.5 + Math.random() * 3, rn(2.6), 0.9, 0.16, 0, _c.r, _c.g, _c.b, 1, 5);
  }

  dust(x, y, z, size = 1, hex = 0xb8ab96, n = 5) {
    _c.set(hex);
    const k = this.low ? Math.ceil(n / 2) : n;
    for (let i = 0; i < k; i++) this._pt(this.smoke, x + rn(size), y + rn(size * 0.6), z + rn(size), rn(1.6), 0.5 + Math.random(), rn(1.6), 0.8 + Math.random() * 0.6, size * 0.8, 1.2, _c.r, _c.g, _c.b, 0.42);
  }

  debris(x, y, z, size, hex, n, floorY) {
    const k = Math.min(this.low ? 5 : 14, n);
    for (let i = 0; i < k; i++) {
      const j = this.dbI;
      this.dbI = (j + 1) % MAX_DB;
      const q = this.dbs[j];
      q.x = x + rn(size * 0.8);
      q.y = y + rn(size * 0.6);
      q.z = z + rn(size * 0.8);
      q.vx = rn(4.5);
      q.vy = 1.5 + Math.random() * 4;
      q.vz = rn(4.5);
      q.rx = Math.random() * 6;
      q.ry = Math.random() * 6;
      q.wx = rn(9);
      q.wy = rn(9);
      const s = 0.1 + Math.random() * Math.min(0.42, size * 0.16);
      q.sx = s * (0.7 + Math.random());
      q.sy = s * (0.5 + Math.random() * 0.6);
      q.sz = s * (0.7 + Math.random());
      q.floor = floorY;
      q.life = 1.3 + Math.random() * 0.9;
      this.db.setColorAt(j, _c.set(hex).multiplyScalar(0.75 + Math.random() * 0.45));
    }
    this.db.instanceColor.needsUpdate = true;
    this.dbLive = 1;
  }

  explosion(x, y, z, s) {
    for (let i = 0; i < 12; i++) this._pt(this.glow, x + rn(s * 0.35), y + rn(s * 0.3), z + rn(s * 0.35), rn(5), 1 + Math.random() * 4, rn(5), 0.28 + Math.random() * 0.3, s * 0.55, 3, 1, 0.45 + Math.random() * 0.3, 0.12, 0.85);
    this._pt(this.glow, x, y, z, 0, 0, 0, 0.14, s * 1.7, 5, 1, 0.9, 0.7, 1);
    const n = this.low ? 6 : 14;
    for (let i = 0; i < n; i++) {
      const g = 0.05 + Math.random() * 0.1;
      this._pt(this.smoke, x + rn(s * 0.5), y + Math.random() * s * 0.4, z + rn(s * 0.5), rn(2.4), 1 + Math.random() * 2, rn(2.4), 1.1 + Math.random() * 1.1, s * 0.45, 1.6, g, g, g, 0.6);
    }
    for (let i = 0; i < 14; i++) this._pt(this.glow, x, y, z, rn(12), 3 + Math.random() * 8, rn(12), 0.7, 0.12, 0, 1, 0.7, 0.25, 1, 14);
  }

  // exhaust / burning car
  smokeAt(x, y, z, dark = true) {
    const g = dark ? 0.06 : 0.5;
    this._pt(this.smoke, x + rn(0.2), y, z + rn(0.2), rn(0.4), 1.4 + Math.random(), rn(0.4), 1.2, 0.5, 1.1, g, g, g, 0.45);
  }

  // a cut tree tips over before disappearing
  fallTree(t, dirX, dirZ) {
    if (!t.mesh || this.falling.length > 6) return;
    const m = new THREE.Mesh(t.mesh.geometry, t.mesh.material);
    m.position.set(t.x, t.y, t.z);
    m.scale.setScalar(t.sc);
    m.userData.shared = true;
    this.group.add(m);
    this.falling.push({ m, t: 0, ax: new THREE.Vector3(dirZ, 0, -dirX).normalize(), sc: t.sc });
  }

  step(dt, viewH) {
    this.glow.obj.material.uniforms.uH.value = this.smoke.obj.material.uniforms.uH.value = viewH;
    if (this.trLive) {
      let any = false;
      for (let i = 0; i < MAX_TR; i++) {
        const q = this.tr[i];
        if (q.life <= 0) continue;
        q.life -= dt;
        const k = Math.max(0, q.life / q.max);
        any = any || q.life > 0;
        const o = i * 6;
        this.trCol[o] = q.r * k * 0.25; this.trCol[o + 1] = q.g * k * 0.25; this.trCol[o + 2] = q.b * k * 0.25;
        this.trCol[o + 3] = q.r * k; this.trCol[o + 4] = q.g * k; this.trCol[o + 5] = q.b * k;
      }
      this.trLive = any;
      this.lines.geometry.attributes.color.needsUpdate = true;
      if (this.trDirty) this.lines.geometry.attributes.position.needsUpdate = true;
      this.trDirty = false;
    }
    this.lines.visible = !!this.trLive;
    for (const s of [this.glow, this.smoke]) {
      s.obj.visible = !!s.live;
      if (!s.live) continue;
      let live = 0;
      for (let i = 0; i < MAX_PT; i++) {
        const q = s.p[i];
        if (q.life <= 0) continue;
        q.life -= dt;
        if (q.life <= 0) {
          s.dat[i * 4 + 3] = 0;
          live = 1; // upload once more so it disappears
          continue;
        }
        live = 1;
        q.vy -= q.grav * dt;
        s.pos[i * 3] += q.vx * dt;
        s.pos[i * 3 + 1] += q.vy * dt;
        s.pos[i * 3 + 2] += q.vz * dt;
        if (!q.grav) {
          q.vx *= 1 - dt * 1.8;
          q.vz *= 1 - dt * 1.8;
        }
        s.siz[i] = q.size * (1 + q.grow * (1 - q.life / q.max));
        s.dat[i * 4 + 3] = q.a * (q.life / q.max);
      }
      s.live = live;
      const a = s.obj.geometry.attributes;
      a.position.needsUpdate = a.aCol.needsUpdate = a.aSize.needsUpdate = true;
    }
    this.db.visible = !!this.dbLive;
    if (this.dbLive) {
      let live = 0;
      for (let i = 0; i < MAX_DB; i++) {
        const q = this.dbs[i];
        if (q.life <= 0) continue;
        q.life -= dt;
        live = 1;
        q.vy -= 18 * dt;
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        q.z += q.vz * dt;
        if (q.y < q.floor + 0.05) {
          q.y = q.floor + 0.05;
          q.vy *= -0.28;
          q.vx *= 0.6;
          q.vz *= 0.6;
          q.wx *= 0.5;
          q.wy *= 0.5;
        }
        q.rx += q.wx * dt;
        q.ry += q.wy * dt;
        const k = q.life <= 0 ? 0 : Math.min(1, q.life * 3);
        _q.setFromEuler(_e.set(q.rx, q.ry, 0));
        this.db.setMatrixAt(i, _m.compose(_p.set(q.x, q.y, q.z), _q, _s.set(q.sx * k, q.sy * k, q.sz * k)));
      }
      this.dbLive = live;
      this.db.instanceMatrix.needsUpdate = true;
    }
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i];
      f.t += dt;
      f.m.setRotationFromAxisAngle(f.ax, Math.min(1.5, f.t * f.t * 1.5));
      if (f.t > 1.25) f.m.scale.setScalar(f.sc * Math.max(0.001, 1 - (f.t - 1.25) * 4));
      if (f.t > 1.5) {
        this.group.remove(f.m);
        this.falling.splice(i, 1);
      }
    }
  }
}

const rn = (r) => (Math.random() - 0.5) * 2 * r;
const _c = new THREE.Color();
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();

// ---------------------------------------------------------------------------
// Visual sound detector
// ---------------------------------------------------------------------------
export const VISUAL_SOUND_KEY = 'fnac_royale_visual_sound';
export function visualSoundOn() {
  try {
    return localStorage.getItem(VISUAL_SOUND_KEY) !== '0';
  } catch {
    return true;
  }
}
export function setVisualSound(on) {
  try {
    localStorage.setItem(VISUAL_SOUND_KEY, on ? '1' : '0');
    window.dispatchEvent(new Event('fnac-prefs-changed'));
  } catch {}
}

const KINDS = {
  shot: { col: '255,74,58', range: 260, life: 900 },
  boom: { col: '255,138,31', range: 260, life: 1200 },
  step: { col: '255,255,255', range: 42, life: 560 },
  car: { col: '250,190,60', range: 90, life: 420 },
  chest: { col: '253,214,74', range: 18, life: 700 },
};

export class SoundRadar {
  constructor(canvas) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.list = new Map();
    this.on = visualSoundOn();
    this.at = 0;
    this.clear = true;
  }

  save() {
    setVisualSound(this.on);
  }

  // key = who makes the noise: a new noise from the same source moves its marker
  push(kind, key, x, y, z, listener, now, gain = 1) {
    if (!this.on || !listener) return;
    const K = KINDS[kind];
    const d = Math.hypot(x - listener.x, z - listener.z);
    if (d > K.range * gain) return;
    const k = `${kind}|${key}`;
    const e = this.list.get(k) || {};
    e.kind = kind;
    e.x = x;
    e.y = y;
    e.z = z;
    e.until = now + K.life;
    e.life = K.life;
    e.near = Math.max(0.28, 1 - d / (K.range * gain));
    this.list.set(k, e);
  }

  draw(now, me, camYaw, size) {
    if (now - this.at < 33) return;
    this.at = now;
    const { c, ctx } = this;
    if (!this.on || !this.list.size) {
      if (!this.clear) {
        ctx.clearRect(0, 0, c.width, c.height);
        this.clear = true;
      }
      return;
    }
    this.clear = false;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const N = Math.round(size * dpr);
    if (c.width !== N) {
      c.width = c.height = N;
      c.style.width = c.style.height = `${size}px`;
    }
    ctx.clearRect(0, 0, N, N);
    const R = N * 0.4;
    const u = N / 380;
    for (const [k, e] of this.list) {
      const left = e.until - now;
      if (left <= 0) {
        this.list.delete(k);
        continue;
      }
      // screen angle: 0 = straight ahead (top of the ring), clockwise
      const dx = e.x - me.x;
      const dz = e.z - me.z;
      const fwd = -Math.sin(camYaw) * dx - Math.cos(camYaw) * dz;
      const right = Math.cos(camYaw) * dx - Math.sin(camYaw) * dz;
      const a = Math.atan2(right, fwd) - Math.PI / 2;
      const al = Math.min(1, (left / e.life) * 1.6) * (0.35 + e.near * 0.65);
      const col = KINDS[e.kind].col;
      const half = 0.1 + e.near * 0.16;
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(0,0,0,${al * 0.45})`;
      ctx.lineWidth = (7 + e.near * 7) * u;
      ctx.beginPath();
      ctx.arc(N / 2, N / 2, R, a - half, a + half);
      ctx.stroke();
      ctx.strokeStyle = `rgba(${col},${al})`;
      ctx.lineWidth = (4 + e.near * 6) * u;
      ctx.beginPath();
      ctx.arc(N / 2, N / 2, R, a - half, a + half);
      ctx.stroke();
      const ir = R + 17 * u;
      this._icon(e.kind, N / 2 + Math.cos(a) * ir, N / 2 + Math.sin(a) * ir, u * (0.85 + e.near * 0.5), col, al);
      const dy = e.y - me.y;
      if (Math.abs(dy) > 2.4) {
        // noise from another floor
        const ar = R - 15 * u;
        const x = N / 2 + Math.cos(a) * ar;
        const y = N / 2 + Math.sin(a) * ar;
        const s = (dy > 0 ? -1 : 1) * 5 * u;
        ctx.fillStyle = `rgba(${col},${al})`;
        ctx.beginPath();
        ctx.moveTo(x, y + s);
        ctx.lineTo(x - 5 * u, y - s * 0.6);
        ctx.lineTo(x + 5 * u, y - s * 0.6);
        ctx.fill();
      }
    }
  }

  _icon(kind, x, y, s, col, al) {
    const g = this.ctx;
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    g.fillStyle = `rgba(${col},${al})`;
    g.strokeStyle = `rgba(0,0,0,${al * 0.7})`;
    g.lineWidth = 1.6;
    g.beginPath();
    if (kind === 'step') {
      for (const [ox, oy] of [[-3.4, 1.8], [3.4, -1.8]]) {
        g.moveTo(ox + 2.6, oy - 1.5);
        g.ellipse(ox, oy - 1.5, 2.6, 4, 0, 0, Math.PI * 2);
        g.moveTo(ox + 1.9, oy + 5);
        g.ellipse(ox, oy + 5, 1.9, 1.8, 0, 0, Math.PI * 2);
      }
    } else if (kind === 'shot') {
      g.rect(-8, -3.4, 15, 4);
      g.rect(-7, 0, 4, 6);
      g.rect(0, 0.6, 2.4, 3);
    } else if (kind === 'car') {
      g.rect(-8, -1, 16, 5);
      g.rect(-4.5, -5, 9, 4);
      g.moveTo(-2.6, 5);
      g.arc(-4.8, 5, 2.2, 0, Math.PI * 2);
      g.moveTo(7, 5);
      g.arc(4.8, 5, 2.2, 0, Math.PI * 2);
    } else if (kind === 'chest') {
      g.rect(-7, -1, 14, 7);
      g.rect(-7, -5.5, 14, 3.6);
    } else {
      for (let i = 0; i < 16; i++) {
        const r = i % 2 ? 3.4 : 8;
        const a = (i / 16) * Math.PI * 2;
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath();
    }
    g.stroke();
    g.fill();
    g.restore();
  }
}
