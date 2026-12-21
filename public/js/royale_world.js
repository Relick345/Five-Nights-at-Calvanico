// ============================================================================
// CALVANICO ROYALE — the island: terrain, sea, roads, POIs, enterable buildings,
// trees, rocks, collision boxes (spatial hash), ray casts, loot spots, minimap.
// All axis-aligned so collision stays exact and cheap.
// ============================================================================
import * as THREE from 'three';
import { bakeStaticBatches } from './engine.js';
import { ROYALE_POIS, ROYALE_MAP_SIZE, mulberry32 } from './royale_data.js';

const CELL = 16;

function smooth01(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

export function coastRadius(theta) {
  return 520 + 26 * Math.sin(3 * theta + 0.7) + 18 * Math.sin(5 * theta + 2.1) + 10 * Math.sin(11 * theta + 0.3);
}

function rawHeight(x, z) {
  const d = Math.hypot(x, z);
  const edge = coastRadius(Math.atan2(z, x)) - d;
  const land = smooth01(edge / 70);
  const hills =
    6 +
    7 * Math.sin(x * 0.0061 + 1.3) * Math.cos(z * 0.0053 + 0.4) +
    4 * Math.sin(x * 0.013 + z * 0.009) +
    2.2 * Math.sin(x * 0.031 - z * 0.027) +
    0.9 * Math.sin(x * 0.071 + z * 0.063);
  const mountain = 46 * Math.exp(-((x + 260) ** 2 + (z + 250) ** 2) / (2 * 95 * 95));
  const ridge = 16 * Math.exp(-((x + 60) ** 2 + (z + 455) ** 2) / (2 * 55 * 55));
  const hillN = 18 * Math.exp(-((x - 20) ** 2 + (z - 420) ** 2) / (2 * 80 * 80));
  const pit = -15 * Math.exp(-((x + 330) ** 2 + (z - 140) ** 2) / (2 * 34 * 34));
  return -9 + land * (9.5 + hills + mountain + ridge + hillN + pit);
}

const POI_TARGET = ROYALE_POIS.map((p) => ({ ...p, h: Math.max(1.6, rawHeight(p.x, p.z)) }));

export function terrainHeight(x, z) {
  let h = rawHeight(x, z);
  for (const p of POI_TARGET) {
    const dx = x - p.x;
    const dz = z - p.z;
    const r2 = (p.r + 34) * (p.r + 34);
    const d2 = dx * dx + dz * dz;
    if (d2 > r2) continue;
    const w = smooth01((p.r + 34 - Math.sqrt(d2)) / 40);
    h = h + (p.h - h) * w;
  }
  return h;
}

export function isLand(x, z) {
  return terrainHeight(x, z) > 0.8;
}

// ---------------------------------------------------------------------------
// procedural textures
// ---------------------------------------------------------------------------
function canvasTex(w, h, draw, repeat = null, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  t.anisotropy = 8;
  return t;
}

function makeTextures() {
  const rnd = mulberry32(99);
  const T = {};
  T.grass = canvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4200; i++) {
      const v = 200 + Math.floor(rnd() * 55);
      ctx.fillStyle = `rgba(${v - 30},${v},${v - 40},${0.25 + rnd() * 0.35})`;
      const x = rnd() * 256;
      const y = rnd() * 256;
      ctx.fillRect(x, y, 1 + rnd() * 2, 2 + rnd() * 4);
    }
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(120,110,90,${0.08 + rnd() * 0.1})`;
      ctx.beginPath();
      ctx.arc(rnd() * 256, rnd() * 256, 4 + rnd() * 14, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [160, 160]);
  T.plaster = canvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#f2f2f2';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const v = 205 + Math.floor(rnd() * 50);
      ctx.fillStyle = `rgba(${v},${v},${v},0.45)`;
      ctx.fillRect(rnd() * 256, rnd() * 256, 2 + rnd() * 3, 2 + rnd() * 3);
    }
    const g = ctx.createLinearGradient(0, 200, 0, 256);
    g.addColorStop(0, 'rgba(90,80,70,0)');
    g.addColorStop(1, 'rgba(90,80,70,0.28)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }, [1, 1]);
  T.asphalt = canvasTex(128, 512, (ctx) => {
    ctx.fillStyle = '#3b3d42';
    ctx.fillRect(0, 0, 128, 512);
    for (let i = 0; i < 3000; i++) {
      const v = 40 + Math.floor(rnd() * 50);
      ctx.fillStyle = `rgba(${v},${v},${v + 4},0.6)`;
      ctx.fillRect(rnd() * 128, rnd() * 512, 1.5, 1.5);
    }
    ctx.fillStyle = 'rgba(235,235,225,0.85)';
    for (let y = 0; y < 512; y += 128) ctx.fillRect(61, y + 20, 6, 70);
    ctx.fillStyle = 'rgba(230,230,220,0.7)';
    ctx.fillRect(6, 0, 4, 512);
    ctx.fillRect(118, 0, 4, 512);
  }, [1, 1]);
  T.tiles = canvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#b9583a';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const v = Math.floor(rnd() * 30) - 15;
        ctx.fillStyle = `rgb(${185 + v},${88 + v},${58 + v})`;
        ctx.fillRect(x * 32 + 1, y * 32 + 1, 30, 30);
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect(x * 32 + 1, y * 32 + 24, 30, 7);
      }
    }
  }, [1, 1]);
  T.wood = canvasTex(256, 256, (ctx) => {
    for (let y = 0; y < 8; y++) {
      const v = Math.floor(rnd() * 26) - 13;
      ctx.fillStyle = `rgb(${120 + v},${84 + v},${52 + v})`;
      ctx.fillRect(0, y * 32, 256, 32);
      ctx.fillStyle = 'rgba(40,25,10,0.6)';
      ctx.fillRect(0, y * 32 + 30, 256, 2);
      for (let i = 0; i < 14; i++) {
        ctx.strokeStyle = 'rgba(60,40,20,0.25)';
        ctx.beginPath();
        const yy = y * 32 + rnd() * 30;
        ctx.moveTo(0, yy);
        ctx.lineTo(256, yy + (rnd() - 0.5) * 6);
        ctx.stroke();
      }
    }
  }, [1, 1]);
  T.water = canvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 260; i++) {
      ctx.strokeStyle = `rgba(200,230,255,${0.15 + rnd() * 0.3})`;
      ctx.lineWidth = 1 + rnd() * 2;
      const x = rnd() * 256;
      const y = rnd() * 256;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 8, y - 3, x + 16 + rnd() * 10, y);
      ctx.stroke();
    }
  }, [90, 90]);
  T.stone = canvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#8b8a85';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 10; y++) {
      for (let x = 0; x < 6; x++) {
        const v = Math.floor(rnd() * 40) - 20;
        ctx.fillStyle = `rgb(${135 + v},${132 + v},${124 + v})`;
        const off = y % 2 ? 21 : 0;
        ctx.fillRect(x * 43 + off + 2, y * 25.6 + 2, 39, 22);
      }
    }
  }, [1, 1]);
  return T;
}

// ---------------------------------------------------------------------------
// world
// ---------------------------------------------------------------------------
export class RoyaleIsland {
  constructor({ seed = 1, quality = 'medium', TEX = null } = {}) {
    this.seed = seed >>> 0;
    this.quality = quality;
    this.group = new THREE.Group();
    this.group.name = 'royale_island';
    this.boxes = [];
    this.grid = new Map();
    this.lootSpots = []; // {x,y,z, indoor}
    this.chestSpots = []; // {x,y,z, ry}
    this.ammoBoxSpots = [];
    this.buildingRects = []; // for minimap
    this.roads = [];
    this.TEX = TEX;
    this.T = makeTextures();
    this.rnd = mulberry32(this.seed ^ 0x9e3779b9);
    this._mats = new Map();
    this._build();
  }

  // ---------------- collision -----------------
  addBox(minX, minY, minZ, maxX, maxY, maxZ, tag = 'solid') {
    const b = { minX, minY, minZ, maxX, maxY, maxZ, tag, id: this.boxes.length };
    this.boxes.push(b);
    const c0 = Math.floor(minX / CELL);
    const c1 = Math.floor(maxX / CELL);
    const r0 = Math.floor(minZ / CELL);
    const r1 = Math.floor(maxZ / CELL);
    for (let c = c0; c <= c1; c++) {
      for (let r = r0; r <= r1; r++) {
        const k = c * 4096 + r;
        let arr = this.grid.get(k);
        if (!arr) this.grid.set(k, (arr = []));
        arr.push(b);
      }
    }
    return b;
  }

  boxesNear(x, z, rad = 2) {
    const out = [];
    const c0 = Math.floor((x - rad) / CELL);
    const c1 = Math.floor((x + rad) / CELL);
    const r0 = Math.floor((z - rad) / CELL);
    const r1 = Math.floor((z + rad) / CELL);
    const seen = this._seen || (this._seen = new Set());
    seen.clear();
    for (let c = c0; c <= c1; c++) {
      for (let r = r0; r <= r1; r++) {
        const arr = this.grid.get(c * 4096 + r);
        if (!arr) continue;
        for (const b of arr) {
          if (seen.has(b.id)) continue;
          seen.add(b.id);
          out.push(b);
        }
      }
    }
    return out;
  }

  // Highest walkable surface under (x,z) that is at most `stepUp` above feetY
  groundAt(x, z, feetY = 9999, stepUp = 0.55, rad = 0.3) {
    let g = terrainHeight(x, z);
    for (const b of this.boxesNear(x, z, rad + 0.1)) {
      if (x + rad < b.minX || x - rad > b.maxX || z + rad < b.minZ || z - rad > b.maxZ) continue;
      if (b.maxY <= feetY + stepUp && b.maxY > g) g = b.maxY;
    }
    return g;
  }

  // Push a vertical cylinder (feet at y, height hgt) out of boxes. Returns {x,z,hit}
  collide(x, z, y, rad = 0.4, hgt = 1.8, stepUp = 0.55) {
    let hit = false;
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (const b of this.boxesNear(x, z, rad + 0.2)) {
        if (b.maxY <= y + stepUp || b.minY >= y + hgt) continue;
        const cx = Math.max(b.minX, Math.min(x, b.maxX));
        const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
        const dx = x - cx;
        const dz = z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= rad * rad) continue;
        hit = true;
        moved = true;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          x = cx + (dx / d) * rad;
          z = cz + (dz / d) * rad;
        } else {
          // centre inside the box: push out along the shallowest axis
          const pens = [x - b.minX + rad, b.maxX - x + rad, z - b.minZ + rad, b.maxZ - z + rad];
          const m = Math.min(...pens);
          if (m === pens[0]) x = b.minX - rad;
          else if (m === pens[1]) x = b.maxX + rad;
          else if (m === pens[2]) z = b.minZ - rad;
          else z = b.maxZ + rad;
        }
      }
      if (!moved) break;
    }
    const lim = ROYALE_MAP_SIZE / 2 + 300;
    x = Math.max(-lim, Math.min(lim, x));
    z = Math.max(-lim, Math.min(lim, z));
    return { x, z, hit };
  }

  // Ceiling above the head (for jumps inside buildings)
  ceilingAt(x, z, y, rad = 0.3) {
    let c = Infinity;
    for (const b of this.boxesNear(x, z, rad)) {
      if (x + rad < b.minX || x - rad > b.maxX || z + rad < b.minZ || z - rad > b.maxZ) continue;
      if (b.minY >= y && b.minY < c) c = b.minY;
    }
    return c;
  }

  // Ray against boxes + terrain. Returns distance to first hit (or maxDist) and the normal-ish info
  raycast(ox, oy, oz, dx, dy, dz, maxDist = 400) {
    let best = maxDist;
    let hitBox = null;
    // walk the grid cells along the ray (2D DDA)
    const seen = new Set();
    const stepLen = CELL * 0.5;
    const steps = Math.ceil(maxDist / stepLen) + 1;
    for (let i = 0; i <= steps; i++) {
      const t = i * stepLen;
      if (t > best + CELL) break;
      const px = ox + dx * t;
      const pz = oz + dz * t;
      const k = Math.floor(px / CELL) * 4096 + Math.floor(pz / CELL);
      const arr = this.grid.get(k);
      if (!arr) continue;
      for (const b of arr) {
        if (seen.has(b.id)) continue;
        seen.add(b.id);
        const th = rayBox(ox, oy, oz, dx, dy, dz, b);
        if (th >= 0 && th < best) {
          best = th;
          hitBox = b;
        }
      }
    }
    // terrain: march coarse then refine
    const tStep = 2.5;
    let prevT = 0;
    for (let t = tStep; t <= best; t += tStep) {
      const px = ox + dx * t;
      const py = oy + dy * t;
      const pz = oz + dz * t;
      if (py < terrainHeight(px, pz)) {
        let lo = prevT;
        let hi = t;
        for (let k = 0; k < 6; k++) {
          const mid = (lo + hi) * 0.5;
          if (oy + dy * mid < terrainHeight(ox + dx * mid, oz + dz * mid)) hi = mid;
          else lo = mid;
        }
        return { dist: hi, box: null, terrain: true };
      }
      prevT = t;
    }
    return { dist: best, box: hitBox, terrain: false };
  }

  lineOfSight(ax, ay, az, bx, by, bz) {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const L = Math.hypot(dx, dy, dz);
    if (L < 0.01) return true;
    const r = this.raycast(ax, ay, az, dx / L, dy / L, dz / L, L);
    return r.dist >= L - 0.3;
  }

  // ---------------- materials -----------------
  mat(key, make) {
    let m = this._mats.get(key);
    if (!m) {
      m = make();
      this._mats.set(key, m);
    }
    return m;
  }

  colorMat(hex, opts = {}) {
    return this.mat(`c${hex}|${opts.rough ?? 0.85}|${opts.metal ?? 0}|${opts.map || ''}|${opts.emissive || ''}`, () =>
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness: opts.rough ?? 0.85,
        metalness: opts.metal ?? 0,
        map: opts.map ? this.T[opts.map] : null,
        emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0),
        emissiveIntensity: opts.emissive ? 0.9 : 0,
      })
    );
  }

  // solid visible box + collision
  solid(parent, minX, minY, minZ, maxX, maxY, maxZ, material, collide = true) {
    const w = maxX - minX;
    const h = maxY - minY;
    const d = maxZ - minZ;
    if (w <= 0 || h <= 0 || d <= 0) return null;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    m.position.set((minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2);
    m.castShadow = h > 0.6;
    m.receiveShadow = true;
    parent.add(m);
    if (collide) this.addBox(minX, minY, minZ, maxX, maxY, maxZ);
    return m;
  }

  // ---------------- build -----------------
  _build() {
    const q = this.quality;
    this._buildSky();
    this._buildTerrain(q === 'potato' ? 110 : q === 'low' ? 150 : 200);
    this._buildWater();
    this._buildRoads();
    const statics = new THREE.Group();
    statics.name = 'royale_statics';
    this.group.add(statics);
    for (const poi of POI_TARGET) this._buildPoi(statics, poi);
    this._buildScatterHouses(statics);
    try {
      this.batchStats = bakeStaticBatches(statics, 96);
    } catch (e) {
      this.batchStats = null;
    }
    this._buildVegetation(q);
    this._buildMinimapImage();
  }

  _buildSky() {
    const geo = new THREE.SphereGeometry(1800, 32, 16);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color(0x2f6fc4) },
        mid: { value: new THREE.Color(0x9cc8ec) },
        horizon: { value: new THREE.Color(0xffd9a8) },
      },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader:
        'uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.18 ? mix(mid, top, smoothstep(0.18, 0.8, h)) : mix(horizon, mid, smoothstep(-0.05, 0.18, h)); gl_FragColor = vec4(c,1.0); }',
    });
    this.sky = new THREE.Mesh(geo, mat);
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    this.group.add(this.sky);

    // soft clouds: a few flattened billboard blobs high up
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.82, fog: false, depthWrite: false });
    const cloudGeo = new THREE.SphereGeometry(1, 10, 6);
    const clouds = new THREE.Group();
    for (let i = 0; i < 26; i++) {
      const c = new THREE.Group();
      const n = 3 + Math.floor(this.rnd() * 4);
      for (let k = 0; k < n; k++) {
        const s = new THREE.Mesh(cloudGeo, cloudMat);
        s.scale.set(28 + this.rnd() * 30, 8 + this.rnd() * 7, 20 + this.rnd() * 22);
        s.position.set(k * 26 - n * 12, this.rnd() * 6, (this.rnd() - 0.5) * 20);
        c.add(s);
      }
      const a = this.rnd() * Math.PI * 2;
      const d = 200 + this.rnd() * 900;
      c.position.set(Math.cos(a) * d, 260 + this.rnd() * 120, Math.sin(a) * d);
      c.rotation.y = this.rnd() * Math.PI;
      clouds.add(c);
    }
    this.clouds = clouds;
    this.group.add(clouds);
  }

  _buildTerrain(seg) {
    const size = ROYALE_MAP_SIZE + 200;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const sand = new THREE.Color(0xe2cf98);
    const grass = new THREE.Color(0x6fae45);
    const grass2 = new THREE.Color(0x4f8f36);
    const dirt = new THREE.Color(0x9a7b52);
    const rock = new THREE.Color(0x8d8a84);
    const seabed = new THREE.Color(0xc8b57e);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = terrainHeight(x, z);
      pos.setY(i, h);
      // slope from finite differences
      const e = 2;
      const sx = terrainHeight(x + e, z) - terrainHeight(x - e, z);
      const sz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
      const slope = Math.hypot(sx, sz) / (2 * e);
      if (h < 0.4) c.copy(seabed).lerp(sand, smooth01((h + 6) / 6));
      else if (h < 2.2) c.copy(sand).lerp(grass, smooth01((h - 1.2) / 1));
      else {
        const n = 0.5 + 0.5 * Math.sin(x * 0.021 + Math.cos(z * 0.017) * 2.0) * Math.cos(z * 0.019);
        c.copy(grass).lerp(grass2, n * 0.8);
        if (h > 38) c.lerp(rock, smooth01((h - 38) / 12) * 0.7);
      }
      if (slope > 0.55) c.lerp(rock, smooth01((slope - 0.55) / 0.4));
      // packed earth inside towns
      for (const p of POI_TARGET) {
        const d = Math.hypot(x - p.x, z - p.z);
        if (d < p.r * 0.9) {
          const w = smooth01((p.r * 0.9 - d) / 18) * (p.kind === 'quarry' ? 0.85 : p.kind === 'farm' ? 0.4 : 0.55);
          c.lerp(p.kind === 'quarry' ? rock : dirt, w);
        }
      }
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: this.T.grass, roughness: 0.95, metalness: 0 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    this.terrain = mesh;
    this.group.add(mesh);
  }

  _buildWater() {
    const geo = new THREE.PlaneGeometry(5000, 5000, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x1f7fb8,
      map: this.T.water,
      roughness: 0.18,
      metalness: 0.15,
      transparent: true,
      opacity: 0.88,
    });
    this.water = new THREE.Mesh(geo, mat);
    this.water.position.y = 0;
    this.water.renderOrder = 1;
    this.group.add(this.water);
  }

  _buildRoads() {
    const order = ['scuola', 'piazza', 'benzina', 'pizzeria', 'chiesa', 'faro', 'chiesa', 'scuola', 'villette', 'castello', 'villette', 'cava', 'fattoria', 'officina', 'porto', 'officina', 'piazza'];
    const byId = Object.fromEntries(POI_TARGET.map((p) => [p.id, p]));
    const segs = [];
    for (let i = 0; i < order.length - 1; i++) {
      const a = byId[order[i]];
      const b = byId[order[i + 1]];
      const key = [a.id, b.id].sort().join('-');
      if (segs.some((s) => s.key === key)) continue;
      segs.push({ key, a, b });
    }
    const width = 7;
    const positions = [];
    const uvs = [];
    const indices = [];
    for (const s of segs) {
      const dx = s.b.x - s.a.x;
      const dz = s.b.z - s.a.z;
      const L = Math.hypot(dx, dz);
      const ux = dx / L;
      const uz = dz / L;
      const nx = -uz;
      const nz = ux;
      const n = Math.ceil(L / 4);
      const base = positions.length / 3;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        // gentle S curve so roads don't look ruler-straight
        const bend = Math.sin(t * Math.PI) * Math.sin(L * 0.013) * 22;
        const cx = s.a.x + dx * t + nx * bend;
        const cz = s.a.z + dz * t + nz * bend;
        for (const side of [-1, 1]) {
          const px = cx + nx * side * width * 0.5;
          const pz = cz + nz * side * width * 0.5;
          positions.push(px, Math.max(0.35, terrainHeight(px, pz)) + 0.09, pz);
          uvs.push(side < 0 ? 0 : 1, (t * L) / 28);
        }
        this.roads.push({ x: cx, z: cz });
      }
      for (let i = 0; i < n; i++) {
        const a = base + i * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const tex = this.T.asphalt;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    );
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  _palette() {
    const list = [0xf1d9a7, 0xf4c79a, 0xe8a87c, 0xf6e7c8, 0xf3b6a5, 0xe9d38b, 0xd9e2c5, 0xffffff, 0xd6c3a5];
    return list[Math.floor(this.rnd() * list.length)];
  }

  // An enterable building. w along x, d along z, doors on given sides ('n','s','e','w')
  building(parent, cx, cz, w, d, opts = {}) {
    const h = opts.h || 3.6;
    const t = 0.3;
    const gy = opts.y ?? terrainHeight(cx, cz);
    const y0 = gy;
    const wallMat = this.colorMat(opts.color || this._palette(), { map: 'plaster', rough: 0.92 });
    const trimMat = this.colorMat(opts.trim || 0xe7e5e4, { rough: 0.7 });
    const floorMat = this.colorMat(opts.floorColor || 0xd8d2c4, { rough: 0.6 });
    const roofMat = this.colorMat(opts.roofColor || 0x9ca3af, { rough: 0.9 });
    const glass = this.colorMat(0x5b8db8, { rough: 0.1, metal: 0.3 });
    const x0 = cx - w / 2;
    const x1 = cx + w / 2;
    const z0 = cz - d / 2;
    const z1 = cz + d / 2;
    const doors = opts.doors || ['s'];
    const doorW = opts.doorW || 1.6;
    const doorH = 2.5;
    // foundation / floor (walkable) — fills any slope under the building
    const minG = Math.min(terrainHeight(x0, z0), terrainHeight(x1, z0), terrainHeight(x0, z1), terrainHeight(x1, z1), gy);
    this.solid(parent, x0, minG - 1.2, z0, x1, y0 + 0.12, z1, floorMat);
    const fy = y0 + 0.12;
    const wall = (ax0, az0, ax1, az1, side) => {
      const along = side === 'n' || side === 's' ? 'x' : 'z';
      const hasDoor = doors.includes(side);
      const len = along === 'x' ? ax1 - ax0 : az1 - az0;
      const mid = along === 'x' ? (ax0 + ax1) / 2 : (az0 + az1) / 2;
      const off = opts.doorOffset ? opts.doorOffset * len * 0.3 : 0;
      const segs = hasDoor
        ? [[0, len / 2 + off - doorW / 2], [len / 2 + off + doorW / 2, len]]
        : [[0, len]];
      for (const [s0, s1] of segs) {
        if (s1 - s0 < 0.05) continue;
        if (along === 'x') this.solid(parent, ax0 + s0, fy, az0, ax0 + s1, fy + h, az1, wallMat);
        else this.solid(parent, ax0, fy, az0 + s0, ax1, fy + h, az0 + s1, wallMat);
      }
      if (hasDoor) {
        // lintel above the door
        const d0 = len / 2 + off - doorW / 2;
        const d1 = len / 2 + off + doorW / 2;
        if (along === 'x') this.solid(parent, ax0 + d0, fy + doorH, az0, ax0 + d1, fy + h, az1, wallMat);
        else this.solid(parent, ax0, fy + doorH, az0 + d0, ax1, fy + h, az0 + d1, wallMat);
      }
      // windows (visual glass panes slightly proud of the wall, with sills)
      const nWin = Math.max(0, Math.floor(len / 3.4) - (hasDoor ? 1 : 0));
      for (let i = 0; i < nWin; i++) {
        let p = ((i + 0.5) / nWin) * len;
        if (hasDoor && Math.abs(p - (len / 2 + off)) < doorW) p += doorW * 1.2;
        if (p < 0.8 || p > len - 0.8) continue;
        const ww = 1.1;
        const wh = 1.2;
        const wy = fy + 1.15;
        const outN = side === 'n' ? -1 : side === 's' ? 1 : side === 'w' ? -1 : 1;
        if (along === 'x') {
          const zf = outN < 0 ? az0 - 0.02 : az1 + 0.02;
          this.solid(parent, ax0 + p - ww / 2, wy, zf - 0.03, ax0 + p + ww / 2, wy + wh, zf + 0.03, glass, false);
          this.solid(parent, ax0 + p - ww / 2 - 0.08, wy - 0.12, zf - 0.09, ax0 + p + ww / 2 + 0.08, wy, zf + 0.09, trimMat, false);
        } else {
          const xf = outN < 0 ? ax0 - 0.02 : ax1 + 0.02;
          this.solid(parent, xf - 0.03, wy, az0 + p - ww / 2, xf + 0.03, wy + wh, az0 + p + ww / 2, glass, false);
          this.solid(parent, xf - 0.09, wy - 0.12, az0 + p - ww / 2 - 0.08, xf + 0.09, wy, az0 + p + ww / 2 + 0.08, trimMat, false);
        }
      }
    };
    wall(x0, z0, x1, z0 + t, 'n');
    wall(x0, z1 - t, x1, z1, 's');
    wall(x0, z0 + t, x0 + t, z1 - t, 'w');
    wall(x1 - t, z0 + t, x1, z1 - t, 'e');
    // flat terrace roof with parapet (walkable when you glide onto it)
    const ry = fy + h;
    this.solid(parent, x0 - 0.15, ry, z0 - 0.15, x1 + 0.15, ry + 0.25, z1 + 0.15, roofMat);
    if (opts.pitched) {
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.hypot(w, d) * 0.56, 2.1, 4, 1), this.colorMat(0xb5563a, { map: 'tiles', rough: 0.85 }));
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(w / Math.hypot(w, d) * 1.42, 1, d / Math.hypot(w, d) * 1.42);
      roof.position.set(cx, ry + 1.3, cz);
      roof.castShadow = true;
      parent.add(roof);
    } else {
      this.solid(parent, x0 - 0.15, ry + 0.25, z0 - 0.15, x1 + 0.15, ry + 0.75, z0 + 0.1, trimMat);
      this.solid(parent, x0 - 0.15, ry + 0.25, z1 - 0.1, x1 + 0.15, ry + 0.75, z1 + 0.15, trimMat);
      this.solid(parent, x0 - 0.15, ry + 0.25, z0 + 0.1, x0 + 0.1, ry + 0.75, z1 - 0.1, trimMat);
      this.solid(parent, x1 - 0.1, ry + 0.25, z0 + 0.1, x1 + 0.15, ry + 0.75, z1 - 0.1, trimMat);
    }
    // interior partition (big buildings get rooms)
    if (opts.rooms && w > 12) {
      const px = cx + (this.rnd() - 0.5) * w * 0.2;
      this.solid(parent, px - 0.12, fy, z0 + t, px + 0.12, fy + h, cz - 1.0, wallMat);
      this.solid(parent, px - 0.12, fy, cz + 1.0, px + 0.12, fy + h, z1 - t, wallMat);
    }
    // furniture: tables / shelves / counters (cover + loot spots)
    const inner = { x0: x0 + 0.9, x1: x1 - 0.9, z0: z0 + 0.9, z1: z1 - 0.9 };
    const furnMat = this.colorMat(0x8b5a2b, { map: 'wood', rough: 0.7 });
    const shelfMat = this.colorMat(0x6b7280, { rough: 0.6, metal: 0.3 });
    const nF = Math.max(1, Math.floor((w * d) / 40));
    for (let i = 0; i < nF; i++) {
      const fx = inner.x0 + this.rnd() * (inner.x1 - inner.x0);
      const fz = inner.z0 + this.rnd() * (inner.z1 - inner.z0);
      if (Math.abs(fx - cx) < doorW && (fz > z1 - 2.5 || fz < z0 + 2.5)) continue;
      if (this.rnd() < 0.55) {
        this.solid(parent, fx - 0.8, fy, fz - 0.5, fx + 0.8, fy + 0.78, fz + 0.5, furnMat);
        this.lootSpots.push({ x: fx, y: fy + 0.8, z: fz, indoor: true });
      } else {
        // shelf against nearest wall
        const nearX = fx - x0 < x1 - fx ? x0 + t : x1 - t - 0.5;
        this.solid(parent, nearX, fy, fz - 1, nearX + 0.5, fy + 1.9, fz + 1, shelfMat);
        this.lootSpots.push({ x: nearX < cx ? nearX + 1.1 : nearX - 0.6, y: fy, z: fz, indoor: true });
      }
    }
    // floor loot + chest
    const nLoot = Math.max(1, Math.floor((w * d) / 55));
    for (let i = 0; i < nLoot; i++) {
      this.lootSpots.push({
        x: inner.x0 + this.rnd() * (inner.x1 - inner.x0),
        y: fy,
        z: inner.z0 + this.rnd() * (inner.z1 - inner.z0),
        indoor: true,
      });
    }
    if (this.rnd() < (opts.chestChance ?? 0.75)) {
      const corner = Math.floor(this.rnd() * 4);
      const chx = corner % 2 ? x1 - 1.0 : x0 + 1.0;
      const chz = corner < 2 ? z0 + 1.0 : z1 - 1.0;
      this.chestSpots.push({ x: chx, y: fy, z: chz, ry: corner % 2 ? -Math.PI / 2 : Math.PI / 2 });
    }
    if (this.rnd() < 0.3) this.ammoBoxSpots.push({ x: cx + (this.rnd() - 0.5) * (w - 2), y: fy, z: cz + (this.rnd() - 0.5) * (d - 2) });
    // roof loot sometimes (reward for gliding on top)
    if (this.rnd() < 0.25) this.lootSpots.push({ x: cx, y: ry + 0.25, z: cz, indoor: false });
    this.buildingRects.push({ x0, z0, x1, z1, color: opts.color || 0xe8d5b0 });
    return { x0, x1, z0, z1, fy, ry };
  }

  _buildPoi(parent, p) {
    const rnd = this.rnd;
    const ring = (n, rad, cb) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rnd() * 0.4;
        cb(p.x + Math.cos(a) * rad, p.z + Math.sin(a) * rad, a, i);
      }
    };
    const gy = p.h;
    switch (p.kind) {
      case 'school': {
        this.building(parent, p.x, p.z - 12, 34, 16, { h: 4.6, color: 0xf3e3c3, doors: ['s', 'n', 'e'], rooms: true, chestChance: 1, roofColor: 0x7c8592 });
        this.building(parent, p.x - 26, p.z + 18, 14, 22, { h: 4.2, color: 0xe9c79a, doors: ['e', 'w'], rooms: true, chestChance: 1 });
        // sports court with goals
        const court = this.colorMat(0xc4553b, { rough: 0.8 });
        this.solid(parent, p.x - 6, gy, p.z + 6, p.x + 22, gy + 0.06, p.z + 30, court, false);
        const pole = this.colorMat(0xf8fafc, { rough: 0.4, metal: 0.4 });
        for (const zz of [p.z + 7, p.z + 29]) {
          this.solid(parent, p.x + 6, gy, zz - 0.1, p.x + 6.15, gy + 2.2, zz + 0.1, pole);
          this.solid(parent, p.x + 10, gy, zz - 0.1, p.x + 10.15, gy + 2.2, zz + 0.1, pole);
          this.solid(parent, p.x + 6, gy + 2.1, zz - 0.1, p.x + 10.15, gy + 2.25, zz + 0.1, pole, false);
        }
        ring(p.houses, p.r * 0.85, (x, z) => this.building(parent, x, z, 9 + rnd() * 3, 8 + rnd() * 3, { doors: [rnd() < 0.5 ? 's' : 'n', 'e'], pitched: rnd() < 0.5 }));
        this.lootSpots.push({ x: p.x + 8, y: gy, z: p.z + 18, indoor: false });
        break;
      }
      case 'castle': {
        const stone = this.colorMat(0xe8e2d4, { map: 'stone', rough: 0.95 });
        const R = 22;
        // curtain walls with a gate on the south side
        this.solid(parent, p.x - R, gy - 2, p.z - R, p.x + R, gy + 7, p.z - R + 1.6, stone);
        this.solid(parent, p.x - R, gy - 2, p.z - R, p.x - R + 1.6, gy + 7, p.z + R, stone);
        this.solid(parent, p.x + R - 1.6, gy - 2, p.z - R, p.x + R, gy + 7, p.z + R, stone);
        this.solid(parent, p.x - R, gy - 2, p.z + R - 1.6, p.x - 3, gy + 7, p.z + R, stone);
        this.solid(parent, p.x + 3, gy - 2, p.z + R - 1.6, p.x + R, gy + 7, p.z + R, stone);
        this.solid(parent, p.x - 3, gy + 4, p.z + R - 1.6, p.x + 3, gy + 7, p.z + R, stone);
        // walkway on the walls (reachable from towers' stairs = boxes stepping up)
        for (const [tx, tz] of [[-R, -R], [R, -R], [-R, R], [R, R]]) {
          this.solid(parent, p.x + tx - 3, gy - 2, p.z + tz - 3, p.x + tx + 3, gy + 11, p.z + tz + 3, stone);
        }
        // keep
        this.building(parent, p.x, p.z - 4, 14, 12, { h: 7, color: 0xa8a396, doors: ['s'], rooms: false, chestChance: 1, roofColor: 0x8d8a84, trim: 0x8d8a84 });
        // crenellations
        for (let i = -R; i < R; i += 3) {
          this.solid(parent, p.x + i, gy + 7, p.z - R, p.x + i + 1.4, gy + 8.2, p.z - R + 1.6, stone, false);
        }
        ring(p.houses, p.r * 0.95, (x, z) => this.building(parent, x, z, 8, 8, { pitched: true, doors: ['s', 'w'], color: 0xd6c3a5 }));
        for (let i = 0; i < 4; i++) this.lootSpots.push({ x: p.x + (rnd() - 0.5) * 30, y: gy, z: p.z + (rnd() - 0.5) * 30, indoor: false });
        break;
      }
      case 'quarry': {
        const rock = this.colorMat(0xd8d2c6, { map: 'stone', rough: 0.95 });
        const metal = this.colorMat(0xd97706, { rough: 0.6, metal: 0.4 });
        for (let i = 0; i < 18; i++) {
          const a = rnd() * Math.PI * 2;
          const d = 10 + rnd() * (p.r - 12);
          const x = p.x + Math.cos(a) * d;
          const z = p.z + Math.sin(a) * d;
          const s = 1.5 + rnd() * 3.5;
          const y = terrainHeight(x, z);
          this.solid(parent, x - s, y - 1, z - s * 0.8, x + s, y + s * 1.2, z + s * 0.8, rock);
        }
        // conveyor + crane frame
        this.solid(parent, p.x - 16, gy + 2.4, p.z - 1, p.x + 16, gy + 2.9, p.z + 1, metal);
        for (let i = -16; i <= 16; i += 8) this.solid(parent, p.x + i - 0.2, gy, p.z - 0.2, p.x + i + 0.2, gy + 2.4, p.z + 0.2, metal);
        ring(p.houses, p.r * 0.9, (x, z) => this.building(parent, x, z, 10, 7, { doors: ['s', 'e'], color: 0xcbd5e1, roofColor: 0x64748b }));
        for (let i = 0; i < 6; i++) this.lootSpots.push({ x: p.x + (rnd() - 0.5) * 40, y: gy, z: p.z + (rnd() - 0.5) * 40, indoor: false });
        break;
      }
      case 'harbor': {
        const wood = this.colorMat(0x8a6a44, { map: 'wood', rough: 0.85 });
        const cont = [0xb91c1c, 0x1d4ed8, 0x15803d, 0xea580c, 0x0f766e];
        ring(p.houses, p.r * 0.55, (x, z) => this.building(parent, x, z, 10, 8, { doors: ['s', 'n'], pitched: rnd() < 0.4 }));
        // pier towards the sea (direction away from island centre)
        const a = Math.atan2(p.z, p.x);
        const dx = Math.cos(a);
        const dz = Math.sin(a);
        for (let i = 0; i < 3; i++) {
          const off = (i - 1) * 16;
          const sx = p.x + dx * (p.r * 0.7) - dz * off;
          const sz = p.z + dz * (p.r * 0.7) + dx * off;
          for (let k = 0; k < 12; k++) {
            const px = sx + dx * k * 4;
            const pz = sz + dz * k * 4;
            this.solid(parent, px - 2.2, 1.0, pz - 2.2, px + 2.2, 1.35, pz + 2.2, wood);
            this.solid(parent, px - 0.2, -3, pz - 0.2, px + 0.2, 1.0, pz + 0.2, wood, false);
          }
        }
        // shipping containers (cover; some open as loot rooms)
        for (let i = 0; i < 8; i++) {
          const cx = p.x + (rnd() - 0.5) * p.r * 1.0;
          const cz = p.z + (rnd() - 0.5) * p.r * 1.0;
          const y = terrainHeight(cx, cz);
          const along = rnd() < 0.5;
          const m = this.colorMat(cont[i % cont.length], { rough: 0.6, metal: 0.4 });
          if (along) this.solid(parent, cx - 3, y, cz - 1.25, cx + 3, y + 2.6, cz + 1.25, m);
          else this.solid(parent, cx - 1.25, y, cz - 3, cx + 1.25, y + 2.6, cz + 3, m);
          this.lootSpots.push({ x: cx, y: y + 2.6, z: cz, indoor: false });
        }
        break;
      }
      case 'farm': {
        // big red barn
        this.building(parent, p.x, p.z, 18, 12, { h: 6, color: 0xa63a2c, trim: 0xf5f5f4, doors: ['s', 'n'], chestChance: 1, roofColor: 0x5b2a20 });
        this.building(parent, p.x + 22, p.z - 14, 10, 9, { color: 0xf6e7c8, doors: ['w'], pitched: true });
        const silo = this.colorMat(0xd1d5db, { rough: 0.5, metal: 0.5 });
        for (const k of [0, 1]) {
          const sx = p.x - 15 - k * 6;
          const sz = p.z - 12;
          const m = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 11, 18), silo);
          m.position.set(sx, gy + 5.5, sz);
          m.castShadow = true;
          parent.add(m);
          this.addBox(sx - 2.2, gy, sz - 2.2, sx + 2.2, gy + 11, sz + 2.2);
        }
        // hay bales + fences
        const hay = this.colorMat(0xe2c56b, { rough: 1 });
        for (let i = 0; i < 10; i++) {
          const hx = p.x + (rnd() - 0.5) * 60;
          const hz = p.z + 14 + rnd() * 20;
          const y = terrainHeight(hx, hz);
          this.solid(parent, hx - 0.9, y, hz - 0.6, hx + 0.9, y + 1.1, hz + 0.6, hay);
        }
        const fence = this.colorMat(0x7c5a3a, { map: 'wood', rough: 0.9 });
        for (let i = -5; i < 5; i++) {
          const fx = p.x + i * 6;
          const fz = p.z + 38;
          const y = terrainHeight(fx, fz);
          this.solid(parent, fx, y + 0.5, fz - 0.08, fx + 6, y + 0.65, fz + 0.08, fence);
          this.solid(parent, fx - 0.1, y, fz - 0.1, fx + 0.1, y + 1.1, fz + 0.1, fence, false);
        }
        ring(p.houses - 2, p.r * 0.9, (x, z) => this.building(parent, x, z, 8, 8, { pitched: true, doors: ['s'] }));
        break;
      }
      case 'gas': {
        this.building(parent, p.x - 10, p.z, 12, 9, { doors: ['e'], color: 0xf8fafc, trim: 0xdc2626, chestChance: 1 });
        const red = this.colorMat(0xdc2626, { rough: 0.5 });
        const white = this.colorMat(0xf8fafc, { rough: 0.5 });
        // canopy on pillars (walkable roof)
        for (const [ox, oz] of [[0, -6], [12, -6], [0, 6], [12, 6]]) this.solid(parent, p.x + ox - 0.25, gy, p.z + oz - 0.25, p.x + ox + 0.25, gy + 5, p.z + oz + 0.25, white);
        this.solid(parent, p.x - 2, gy + 5, p.z - 8, p.x + 14, gy + 5.6, p.z + 8, red);
        for (const oz of [-3, 3]) this.solid(parent, p.x + 5, gy, p.z + oz - 0.5, p.x + 7, gy + 1.7, p.z + oz + 0.5, white);
        ring(p.houses, p.r * 0.95, (x, z) => this.building(parent, x, z, 8, 7, { doors: ['n'] }));
        this.lootSpots.push({ x: p.x + 6, y: gy + 5.6, z: p.z, indoor: false });
        break;
      }
      case 'lighthouse': {
        const white = this.colorMat(0xf8fafc, { rough: 0.5 });
        const red = this.colorMat(0xdc2626, { rough: 0.5 });
        for (let i = 0; i < 6; i++) {
          const m = new THREE.Mesh(new THREE.CylinderGeometry(3.1 - i * 0.18, 3.3 - i * 0.18, 4, 18), i % 2 ? red : white);
          m.position.set(p.x, gy + 2 + i * 4, p.z);
          m.castShadow = true;
          parent.add(m);
        }
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 2.2, 12), this.colorMat(0xfde68a, { emissive: 0xfbbf24 }));
        lamp.position.set(p.x, gy + 25.2, p.z);
        parent.add(lamp);
        this.addBox(p.x - 3, gy, p.z - 3, p.x + 3, gy + 26, p.z + 3);
        ring(p.houses, 14, (x, z) => this.building(parent, x, z, 8, 7, { doors: ['s', 'e'], color: 0xf6e7c8, pitched: true }));
        break;
      }
      case 'garage': {
        this.building(parent, p.x, p.z, 24, 14, { h: 6.2, color: 0x334155, trim: 0xf5c518, doors: ['s', 'n', 'e'], doorW: 4, chestChance: 1, roofColor: 0x1e293b, rooms: true });
        this.building(parent, p.x + 4, p.z + 22, 16, 10, { h: 4.5, color: 0x475569, trim: 0xf5c518, doors: ['w', 'n'], doorW: 3 });
        // race cars parked outside (cover)
        const carCols = [0xe11d48, 0xf5c518, 0x2563eb];
        for (let i = 0; i < 3; i++) {
          const cx = p.x - 18 + i * 6;
          const cz = p.z + 14;
          const y = terrainHeight(cx, cz);
          const m = this.colorMat(carCols[i], { rough: 0.3, metal: 0.6 });
          this.solid(parent, cx - 1, y + 0.3, cz - 2.2, cx + 1, y + 1.0, cz + 2.2, m);
          this.solid(parent, cx - 0.8, y + 1.0, cz - 0.9, cx + 0.8, y + 1.45, cz + 0.6, this.colorMat(0x111827, { rough: 0.2 }), false);
        }
        break;
      }
      default: {
        // town / suburb: houses on a loose grid around a central square + fountain
        if (p.kind === 'town' && p.big) {
          const stone = this.colorMat(0xe7e5e4, { rough: 0.7 });
          const water = this.colorMat(0x38bdf8, { rough: 0.1, metal: 0.2 });
          this.solid(parent, p.x - 3, gy, p.z - 3, p.x + 3, gy + 0.8, p.z + 3, stone);
          this.solid(parent, p.x - 2.6, gy + 0.6, p.z - 2.6, p.x + 2.6, gy + 0.75, p.z + 2.6, water, false);
          this.solid(parent, p.x - 0.4, gy, p.z - 0.4, p.x + 0.4, gy + 2.6, p.z + 0.4, stone);
          this.lootSpots.push({ x: p.x + 5, y: gy, z: p.z, indoor: false });
          if (p.id === 'chiesa') {
            this.building(parent, p.x, p.z - 18, 12, 20, { h: 7.5, color: 0xf5f5f4, doors: ['s'], chestChance: 1, pitched: true });
            this.solid(parent, p.x + 6, gy, p.z - 28, p.x + 10, gy + 18, p.z - 24, this.colorMat(0xf5f5f4, { map: 'plaster' }));
          } else {
            this.building(parent, p.x + 16, p.z - 16, 16, 12, { h: 5.5, doors: ['s', 'w'], chestChance: 1, rooms: true });
          }
        }
        const n = p.houses;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + 0.3;
          const rad = p.r * (0.45 + (i % 2) * 0.35);
          const x = p.x + Math.cos(a) * rad;
          const z = p.z + Math.sin(a) * rad;
          // door faces the centre of the town
          const side = Math.abs(Math.cos(a)) > Math.abs(Math.sin(a)) ? (Math.cos(a) > 0 ? 'w' : 'e') : Math.sin(a) > 0 ? 'n' : 's';
          this.building(parent, x, z, 8 + rnd() * 4, 7 + rnd() * 4, {
            doors: [side, rnd() < 0.5 ? (side === 'n' || side === 's' ? 'e' : 's') : side],
            pitched: p.kind === 'suburb' ? rnd() < 0.8 : rnd() < 0.3,
            h: 3.4 + rnd() * 0.8,
          });
          if (p.kind === 'suburb') {
            // garden hedge
            const hedge = this.colorMat(0x3f7d2c, { rough: 1 });
            const y = terrainHeight(x, z + 7);
            this.solid(parent, x - 5, y, z + 6.5, x + 5, y + 1.1, z + 7.3, hedge);
          }
        }
      }
    }
  }

  _buildScatterHouses(parent) {
    // isolated farmhouses / sheds between towns
    let placed = 0;
    for (let tries = 0; tries < 200 && placed < 22; tries++) {
      const x = (this.rnd() - 0.5) * 900;
      const z = (this.rnd() - 0.5) * 900;
      if (!isLand(x, z) || terrainHeight(x, z) < 2.5) continue;
      if (POI_TARGET.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 40)) continue;
      const slope = Math.abs(terrainHeight(x + 5, z) - terrainHeight(x - 5, z)) + Math.abs(terrainHeight(x, z + 5) - terrainHeight(x, z - 5));
      if (slope > 4) continue;
      this.building(parent, x, z, 7 + this.rnd() * 3, 6 + this.rnd() * 3, { doors: ['s'], pitched: this.rnd() < 0.6, chestChance: 0.6 });
      placed++;
    }
  }

  _buildVegetation(q) {
    // same trees/rocks/loot for every quality level: collision and loot ids must match between players
    this.rnd = mulberry32(this.seed ^ 0x7e57a11);
    const nTrees = 820;
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 3.2, 7);
    trunkGeo.translate(0, 1.6, 0);
    const crownGeo = new THREE.IcosahedronGeometry(2.3, 1);
    crownGeo.translate(0, 4.4, 0);
    const pineGeo = new THREE.ConeGeometry(2.2, 6.5, 9);
    pineGeo.translate(0, 5.2, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.95 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, nTrees);
    const crowns = new THREE.InstancedMesh(crownGeo, leafMat, nTrees);
    const pines = new THREE.InstancedMesh(pineGeo, leafMat, nTrees);
    const m = new THREE.Matrix4();
    const qn = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const col = new THREE.Color();
    let nc = 0;
    let np = 0;
    let nt = 0;
    this.treeSpots = [];
    for (let tries = 0; tries < nTrees * 4 && nt < nTrees; tries++) {
      // clustered forests via a low-frequency density field
      const x = (this.rnd() - 0.5) * 1060;
      const z = (this.rnd() - 0.5) * 1060;
      const h = terrainHeight(x, z);
      if (h < 2.6 || h > 52) continue;
      const dens = 0.5 + 0.5 * Math.sin(x * 0.011 + 1) * Math.cos(z * 0.012 - 0.5);
      if (this.rnd() > dens * 0.9 + 0.08) continue;
      if (POI_TARGET.some((pp) => Math.hypot(x - pp.x, z - pp.z) < pp.r * 0.95)) continue;
      if (this.boxesNear(x, z, 3).some((b) => x > b.minX - 3 && x < b.maxX + 3 && z > b.minZ - 3 && z < b.maxZ + 3)) continue;
      const sc = 0.8 + this.rnd() * 0.6;
      p.set(x, h - 0.2, z);
      qn.setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.rnd() * Math.PI * 2);
      s.set(sc, sc, sc);
      m.compose(p, qn, s);
      trunks.setMatrixAt(nt++, m);
      const pine = h > 22 || this.rnd() < 0.3;
      if (pine) {
        col.setHSL(0.33 + this.rnd() * 0.04, 0.45, 0.26 + this.rnd() * 0.08);
        pines.setMatrixAt(np, m);
        pines.setColorAt(np++, col);
      } else {
        col.setHSL(0.24 + this.rnd() * 0.08, 0.5, 0.33 + this.rnd() * 0.1);
        crowns.setMatrixAt(nc, m);
        crowns.setColorAt(nc++, col);
      }
      this.addBox(x - 0.35 * sc, h - 1, z - 0.35 * sc, x + 0.35 * sc, h + 3.6 * sc, z + 0.35 * sc, 'tree');
      this.treeSpots.push({ x, z });
    }
    trunks.count = nt;
    crowns.count = nc;
    pines.count = np;
    for (const im of [trunks, crowns, pines]) {
      im.castShadow = q !== 'potato';
      im.receiveShadow = true;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      this.group.add(im);
    }
    // rocks + bushes
    const nRocks = 200;
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x8b8a85, roughness: 0.95, flatShading: true });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, nRocks);
    let nr = 0;
    for (let tries = 0; tries < nRocks * 4 && nr < nRocks; tries++) {
      const x = (this.rnd() - 0.5) * 1080;
      const z = (this.rnd() - 0.5) * 1080;
      const h = terrainHeight(x, z);
      if (h < 1.2) continue;
      if (POI_TARGET.some((pp) => Math.hypot(x - pp.x, z - pp.z) < pp.r * 0.8)) continue;
      const sc = 0.7 + this.rnd() * 2.2;
      p.set(x, h + sc * 0.25, z);
      qn.setFromEuler(new THREE.Euler(this.rnd(), this.rnd() * 6, this.rnd()));
      s.set(sc * 1.3, sc * 0.8, sc);
      m.compose(p, qn, s);
      rocks.setMatrixAt(nr++, m);
      this.addBox(x - sc * 0.9, h - 1, z - sc * 0.8, x + sc * 0.9, h + sc * 0.95, z + sc * 0.8, 'rock');
    }
    rocks.count = nr;
    rocks.castShadow = q !== 'potato';
    rocks.receiveShadow = true;
    rocks.instanceMatrix.needsUpdate = true;
    rocks.computeBoundingSphere();
    this.group.add(rocks);

    const nBush = 320;
    const bushGeo = new THREE.IcosahedronGeometry(1, 0);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x4d8b31, roughness: 1, flatShading: true });
    const bushes = new THREE.InstancedMesh(bushGeo, bushMat, nBush);
    let nb = 0;
    for (let tries = 0; tries < nBush * 3 && nb < nBush; tries++) {
      const x = (this.rnd() - 0.5) * 1060;
      const z = (this.rnd() - 0.5) * 1060;
      const h = terrainHeight(x, z);
      if (h < 2) continue;
      const sc = 0.7 + this.rnd() * 0.7;
      p.set(x, h + sc * 0.4, z);
      qn.identity();
      s.set(sc * 1.4, sc, sc * 1.4);
      m.compose(p, qn, s);
      bushes.setMatrixAt(nb++, m);
    }
    bushes.count = nb;
    bushes.receiveShadow = true;
    bushes.instanceMatrix.needsUpdate = true;
    bushes.computeBoundingSphere();
    this.group.add(bushes);

    // ground loot around the island (outdoors)
    for (let i = 0; i < 70; i++) {
      const x = (this.rnd() - 0.5) * 900;
      const z = (this.rnd() - 0.5) * 900;
      if (terrainHeight(x, z) < 2) continue;
      this.lootSpots.push({ x, y: terrainHeight(x, z), z, indoor: false });
    }
  }

  // top-down coloured map (also used by the minimap)
  _buildMinimapImage() {
    const N = 320;
    const c = document.createElement('canvas');
    c.width = N;
    c.height = N;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(N, N);
    const half = ROYALE_MAP_SIZE / 2;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x = -half + (i + 0.5) * (ROYALE_MAP_SIZE / N);
        const z = -half + (j + 0.5) * (ROYALE_MAP_SIZE / N);
        const h = terrainHeight(x, z);
        let r;
        let g;
        let b;
        if (h < 0.3) {
          const deep = smooth01(-h / 8);
          r = 70 - deep * 40;
          g = 160 - deep * 70;
          b = 210 - deep * 40;
        } else if (h < 2.2) {
          r = 226; g = 207; b = 152;
        } else {
          const shade = Math.max(0, Math.min(1, (h - 2) / 50));
          r = 100 + shade * 60;
          g = 165 - shade * 20;
          b = 80 + shade * 40;
          if (h > 40) { r = 150; g = 148; b = 140; }
        }
        // hill shading
        const sx = terrainHeight(x + 3, z) - h;
        const lit = Math.max(-0.25, Math.min(0.25, -sx * 0.12));
        const k = (j * N + i) * 4;
        img.data[k] = Math.max(0, Math.min(255, r * (1 + lit)));
        img.data[k + 1] = Math.max(0, Math.min(255, g * (1 + lit)));
        img.data[k + 2] = Math.max(0, Math.min(255, b * (1 + lit)));
        img.data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const toPx = (v) => ((v + half) / ROYALE_MAP_SIZE) * N;
    ctx.fillStyle = 'rgba(70,70,75,0.9)';
    for (const r of this.roads) ctx.fillRect(toPx(r.x) - 1, toPx(r.z) - 1, 2.2, 2.2);
    for (const b of this.buildingRects) {
      ctx.fillStyle = 'rgba(245,235,220,0.95)';
      ctx.fillRect(toPx(b.x0), toPx(b.z0), Math.max(1.5, toPx(b.x1) - toPx(b.x0)), Math.max(1.5, toPx(b.z1) - toPx(b.z0)));
      ctx.strokeStyle = 'rgba(60,50,40,0.6)';
      ctx.lineWidth = 0.6;
      ctx.strokeRect(toPx(b.x0), toPx(b.z0), Math.max(1.5, toPx(b.x1) - toPx(b.x0)), Math.max(1.5, toPx(b.z1) - toPx(b.z0)));
    }
    this.mapImage = c;
  }

  update(now, dt) {
    if (this.T.water) {
      this.T.water.offset.x = (now * 0.000012) % 1;
      this.T.water.offset.y = (now * 0.000007) % 1;
    }
    if (this.clouds) this.clouds.rotation.y += dt * 0.004;
  }

  dispose() {
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) m.dispose();
      }
    });
    for (const t of Object.values(this.T)) t.dispose();
  }
}

function rayBox(ox, oy, oz, dx, dy, dz, b) {
  let tmin = -Infinity;
  let tmax = Infinity;
  const axes = [
    [ox, dx, b.minX, b.maxX],
    [oy, dy, b.minY, b.maxY],
    [oz, dz, b.minZ, b.maxZ],
  ];
  for (const [o, d, mn, mx] of axes) {
    if (Math.abs(d) < 1e-9) {
      if (o < mn || o > mx) return -1;
    } else {
      let t1 = (mn - o) / d;
      let t2 = (mx - o) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return -1;
    }
  }
  if (tmax < 0) return -1;
  return tmin >= 0 ? tmin : 0;
}

export { POI_TARGET as ROYALE_POI_LIST };
