// ============================================================================
// CALVANICO GP — small things of a race: name tags, projectiles, traps, prizes.
// Cars and bikes are in vehicles.js, the circuits in race_world.js.
// ============================================================================
import * as THREE from 'three';

let cachedManholeTex = null;
let sharedGeos = null;
function getSharedGeos() {
  return (sharedGeos ||= {
    manholeDisc: new THREE.CylinderGeometry(0.92, 0.96, 0.2, 16),
    manholeRing: new THREE.TorusGeometry(1.04, 0.065, 6, 16),
    rpgBody: new THREE.CylinderGeometry(0.16, 0.2, 1.65, 8),
    rpgWarhead: new THREE.ConeGeometry(0.28, 0.65, 8),
    rpgPlume: new THREE.ConeGeometry(0.22, 1.35, 6),
    trapTank: new THREE.CylinderGeometry(0.32, 0.32, 1.15, 10),
    trapChair: new THREE.BoxGeometry(0.9, 0.12, 0.9),
    trapRing: new THREE.RingGeometry(1.15, 1.38, 18),
  });
}

function createManholeTexture() {
  if (cachedManholeTex) return cachedManholeTex;
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d3138';
  ctx.fillRect(0, 0, 192, 192);

  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(96, 96, 84, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#181a1f';
  ctx.lineWidth = 4;
  for (let r = 26; r <= 72; r += 20) {
    ctx.beginPath();
    ctx.arc(96, 96, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('CALVANICO', 96, 93);
  ctx.fillStyle = '#ef4444';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('GHISA', 96, 110);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedManholeTex = tex;
  return tex;
}

export function createNameplateSprite(text, colorHex = '#f8fafc') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 64);
  ctx.fillStyle = 'rgba(10, 8, 12, 0.84)';
  ctx.beginPath();
  ctx.roundRect(10, 10, 236, 44, 8);
  ctx.fill();
  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = "700 21px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(text || '').slice(0, 18), 128, 33);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(4.1, 0.96, 1);
  sp.renderOrder = 15;
  return sp;
}

// =========================================================
// 3D RACING HAZARD & ITEM MESHES (SHARED GEOS)
// =========================================================
export function createManholeProjectileMesh() {
  const g = getSharedGeos();
  const grp = new THREE.Group();
  const disc = new THREE.Mesh(
    g.manholeDisc,
    new THREE.MeshLambertMaterial({ map: createManholeTexture(), color: 0xb0b8c4 })
  );
  grp.add(disc);
  const ring = new THREE.Mesh(
    g.manholeRing,
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.9 })
  );
  ring.rotation.x = Math.PI / 2;
  grp.add(ring);
  return grp;
}

export function createRpgProjectileMesh() {
  const g = getSharedGeos();
  const grp = new THREE.Group();
  const body = new THREE.Mesh(g.rpgBody, new THREE.MeshLambertMaterial({ color: 0x4b5563 }));
  body.rotation.x = Math.PI / 2;
  grp.add(body);

  const warhead = new THREE.Mesh(g.rpgWarhead, new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  warhead.rotation.x = -Math.PI / 2;
  warhead.position.z = -1.05;
  grp.add(warhead);

  const plume = new THREE.Mesh(
    g.rpgPlume,
    new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending })
  );
  plume.rotation.x = Math.PI / 2;
  plume.position.z = 1.35;
  grp.add(plume);
  return grp;
}

export function createBlueShellProjectileMesh() {
  const grp = new THREE.Group();
  const shellMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.32, metalness: 0.2 });
  const spotMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4, metalness: 0.05 });

  // Solid flattened sphere for the shell body — robust from every viewing angle (no open hemisphere rim to catch the camera)
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 12), shellMat);
  dome.scale.set(1, 0.72, 1);
  grp.add(dome);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 8, 16), new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.4 }));
  rim.rotation.x = Math.PI / 2;
  grp.add(rim);

  const belly = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.36, 0.1, 16),
    new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.5 })
  );
  belly.position.y = -0.16;
  grp.add(belly);

  // Pale spots as small flattened bumps embedded in the dome surface — reads correctly from any angle,
  // unlike a flat decal that needs exact tangent orientation.
  for (const [sx, sz, scale] of [
    [0, 0, 0.13],
    [0.22, 0.2, 0.1],
    [-0.22, 0.2, 0.1],
    [0.22, -0.2, 0.1],
    [-0.22, -0.2, 0.1],
  ]) {
    const spot = new THREE.Mesh(new THREE.SphereGeometry(scale, 10, 8), spotMat);
    spot.scale.set(1, 0.4, 1);
    spot.position.set(sx, 0.16, sz);
    grp.add(spot);
  }

  // Small flat flight fins on either side so it visibly reads as "flying" toward its target
  const finMat = new THREE.MeshBasicMaterial({
    color: 0xbfdbfe,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });
  const finGeo = new THREE.ConeGeometry(0.2, 0.42, 3);
  const finL = new THREE.Mesh(finGeo, finMat);
  finL.rotation.z = Math.PI / 2;
  finL.position.set(-0.46, 0, 0);
  const finR = finL.clone();
  finR.position.set(0.46, 0, 0);
  finR.rotation.z = -Math.PI / 2;
  grp.add(finL, finR);

  return grp;
}

export function createTrapHazardMesh() {
  const g = getSharedGeos();
  const grp = new THREE.Group();
  const tank = new THREE.Mesh(g.trapTank, new THREE.MeshLambertMaterial({ color: 0xdc2626 }));
  tank.position.set(-0.35, 0.58, 0);
  grp.add(tank);

  const chair = new THREE.Mesh(g.trapChair, new THREE.MeshLambertMaterial({ color: 0x2563eb }));
  chair.position.set(0.35, 0.55, 0.1);
  chair.rotation.set(0.45, 0.3, -0.5);
  grp.add(chair);

  const warnRing = new THREE.Mesh(
    g.trapRing,
    new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide, transparent: true, opacity: 0.82 })
  );
  warnRing.rotation.x = -Math.PI / 2;
  warnRing.position.y = 0.06;
  grp.add(warnRing);
  return grp;
}

let _oilGeo = null;
let _oilRimGeo = null;
let _shockRingGeo = null;

export function createOilSlickMesh() {
  if (!_oilGeo) {
    _oilGeo = new THREE.CircleGeometry(2.35, 16);
    _oilRimGeo = new THREE.RingGeometry(2.15, 2.55, 16);
  }
  const grp = new THREE.Group();
  const puddle = new THREE.Mesh(
    _oilGeo,
    new THREE.MeshBasicMaterial({ color: 0x0b1218, transparent: true, opacity: 0.92, depthWrite: false })
  );
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.y = 0.05;
  grp.add(puddle);

  const sheen = new THREE.Mesh(
    _oilRimGeo,
    new THREE.MeshBasicMaterial({ color: 0x14b8a6, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false })
  );
  sheen.rotation.x = -Math.PI / 2;
  sheen.position.y = 0.06;
  grp.add(sheen);
  return grp;
}

export function createShockwaveRingMesh() {
  if (!_shockRingGeo) _shockRingGeo = new THREE.RingGeometry(0.85, 1.18, 24);
  const mesh = new THREE.Mesh(
    _shockRingGeo,
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

let boxMat = null;
let boxGeo = null;
/** prize crate: gold frame, dark glass, a "?" on every side; one draw call */
export function createItemBoxMesh() {
  if (!boxMat) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    const glass = x.createLinearGradient(0, 0, 256, 256);
    glass.addColorStop(0, 'rgba(46,120,160,0.62)');
    glass.addColorStop(0.5, 'rgba(18,44,66,0.55)');
    glass.addColorStop(1, 'rgba(40,104,140,0.62)');
    x.fillStyle = glass;
    x.fillRect(0, 0, 256, 256);
    x.fillStyle = 'rgba(200,235,255,0.16)';
    x.beginPath();
    x.moveTo(30, 256);
    x.lineTo(150, 0);
    x.lineTo(205, 0);
    x.lineTo(85, 256);
    x.fill();
    x.strokeStyle = '#6d4d0c';
    x.lineWidth = 50;
    x.strokeRect(0, 0, 256, 256);
    x.strokeStyle = '#f0b91f';
    x.lineWidth = 36;
    x.strokeRect(0, 0, 256, 256);
    x.strokeStyle = '#ffe38a';
    x.lineWidth = 8;
    x.strokeRect(0, 0, 256, 256);
    x.fillStyle = '#f0b91f';
    for (const [a, b] of [[0, 0], [212, 0], [0, 212], [212, 212]]) x.fillRect(a, b, 44, 44);
    x.fillStyle = '#6d4d0c';
    for (const [a, b] of [[25, 25], [231, 25], [25, 231], [231, 231]]) {
      x.beginPath();
      x.arc(a, b, 7, 0, 7);
      x.fill();
    }
    x.font = '900 168px "Barlow Condensed", "Arial Black", Arial, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.lineJoin = 'round';
    x.lineWidth = 18;
    x.strokeStyle = '#2a1c03';
    x.strokeText('?', 128, 138);
    x.fillStyle = '#ffd84d';
    x.fillText('?', 128, 138);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    boxMat = new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, forceSinglePass: true });
    boxGeo = new THREE.BoxGeometry(1.55, 1.55, 1.55);
  }
  return new THREE.Mesh(boxGeo, boxMat);
}
