import * as THREE from 'three';
import { VISUAL_MESHES } from './visual_mesh_data.js';

// Each call owns its GPU buffers, so map/rig disposal cannot affect other modes.
export function visualGeometry(name) {
  const [values, indices] = VISUAL_MESHES[name];
  const count = values.length / 6;
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    for (let axis = 0; axis < 3; axis++) {
      position[i * 3 + axis] = values[i * 6 + axis];
      normal[i * 3 + axis] = values[i * 6 + 3 + axis];
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

// Face the bore towards the game barrel (-Z). The mesh has a real opening.
export function barrelCollar(x, y, z, radius, material) {
  const mesh = new THREE.Mesh(visualGeometry('muzzle'), material);
  mesh.rotation.x = Math.PI / 2;
  mesh.scale.setScalar(radius / 0.023);
  mesh.position.set(x, y, z);
  mesh.userData.liveryZone = 'hardware';
  return mesh;
}

// Grilles are mounted above eye height and only on exposed solid wall faces.
// Instancing keeps this decoration to one extra draw per map.
export function buildWallDetails(map, tileSize) {
  const vents = [];
  const panels = [];
  const faces = [[0, 1, 0], [1, 0, Math.PI / 2], [0, -1, Math.PI], [-1, 0, -Math.PI / 2]];
  for (let row = 1; row < map.length - 1; row++) {
    for (let col = 1; col < map[row].length - 1; col++) {
      if (map[row][col] !== '#') continue;
      for (const [dx, dz, yaw] of faces) {
        if (map[row + dz]?.[col + dx] !== '.') continue;
        if ((row * 3 + col * 7 + dx + dz + 11) % 4 !== 0) continue;
        const x = (col + 0.5 + dx * 0.5) * tileSize;
        const z = (row + 0.5 + dz * 0.5) * tileSize;
        vents.push([x, 2.92, z, yaw]);
        if ((row + col) % 3 === 0) {
          panels.push([x + dz * 1.25, 2.42, z - dx * 1.25, yaw]);
        }
      }
    }
  }
  const group = new THREE.Group();
  group.add(instancedWallMesh('vent', vents, 0x505963), instancedWallMesh('breaker', panels, 0x6f7169));
  return group;
}

function instancedWallMesh(name, placements, color) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.58, metalness: 0.36 });
  const mesh = new THREE.InstancedMesh(visualGeometry(name), material, placements.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < placements.length; i++) {
    const [x, y, z, yaw] = placements[i];
    dummy.position.set(x, y, z);
    dummy.rotation.y = yaw;
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.receiveShadow = true;
  mesh.name = `Wall ${name}`;
  return mesh;
}
