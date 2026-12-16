import {
  CHARGE_STATION,
  ENTITIES,
  MAP_COLS,
  MAP_ROWS,
  RAW_MAP,
  TILE_SIZE,
  ZONES,
  worldToGrid,
} from './config.js';

export class TacticalMinimap {
  constructor(canvasEl) {
    this.canvas = canvasEl;
    this.ctx = canvasEl.getContext('2d');
    this.explored = new Set();
    this.expanded = false;
  }

  reset() {
    this.explored.clear();
  }

  toggleExpand() {
    this.expanded = !this.expanded;
    const size = this.expanded ? 310 : 188;
    this.canvas.width = size;
    this.canvas.height = size;
    this.canvas.style.width = `${size}px`;
    this.canvas.style.height = `${size}px`;
  }

  revealAround(x, z, radiusTiles = 2) {
    const g = worldToGrid(x, z);
    for (let dr = -radiusTiles; dr <= radiusTiles; dr++) {
      for (let dc = -radiusTiles; dc <= radiusTiles; dc++) {
        const r = g.row + dr;
        const c = g.col + dc;
        if (r >= 0 && r < MAP_ROWS && c >= 0 && c < MAP_COLS) {
          this.explored.add(`${c},${r}`);
        }
      }
    }
  }

  render({
    now,
    localPlayer,
    localCode,
    players,
    keys,
    doors,
    fuses,
    entities,
    pings,
    radarPingMap,
  }) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cell = w / MAP_COLS;

    this.revealAround(localPlayer.x, localPlayer.z, 2);

    ctx.fillStyle = '#040a0e';
    ctx.fillRect(0, 0, w, h);

    // Subtle CAD grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= MAP_COLS; i++) {
      const p = i * cell;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(w, p);
      ctx.stroke();
    }

    // Draw map architecture (dim blueprint if unexplored, bright if explored)
    for (let r = 0; r < MAP_ROWS; r++) {
      for (let c = 0; c < MAP_COLS; c++) {
        const ch = RAW_MAP[r][c];
        const vis = this.explored.has(`${c},${r}`);
        const x = c * cell;
        const y = r * cell;

        if (ch === '#') {
          ctx.fillStyle = vis ? '#1e293b' : '#0b121b';
          ctx.fillRect(x, y, cell, cell);
          if (vis) {
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 0.8;
            ctx.strokeRect(x, y, cell, cell);
          }
        } else if (ch === 'V') {
          ctx.fillStyle = vis ? '#0c4a6e' : '#082032';
          ctx.fillRect(x + 1.5, y + 1.5, cell - 3, cell - 3);
        } else if (ch === 'R' || ch === 'B' || ch === 'E') {
          const d = doors[ch];
          const unlocked = d && d.unlocked;
          ctx.fillStyle = unlocked
            ? '#22c55e'
            : ch === 'R'
              ? '#ef4444'
              : ch === 'B'
                ? '#3b82f6'
                : '#f59e0b';
          ctx.fillRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
        } else if (vis) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
          ctx.fillRect(x, y, cell, cell);
        }
      }
    }

    // Zone labels (shown on explored areas or when expanded)
    ctx.font = this.expanded ? 'bold 9px monospace' : 'bold 7px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
    for (const z of ZONES) {
      if (this.expanded || this.explored.has(`${Math.floor(z.col)},${Math.floor(z.row)}`)) {
        ctx.fillText(z.name, (z.col + 0.5) * cell, (z.row + 0.5) * cell);
      }
    }

    // Battery Recharger icon
    const cx = (CHARGE_STATION.x / TILE_SIZE) * cell;
    const cz = (CHARGE_STATION.z / TILE_SIZE) * cell;
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(cx - 2.5, cz - 2.5, 5, 5);

    // Circuit Breakers / Fuses
    if (fuses) {
      for (const f of Object.values(fuses)) {
        const fx = (f.x / TILE_SIZE) * cell;
        const fz = (f.z / TILE_SIZE) * cell;
        ctx.fillStyle = f.fixed ? '#4ade80' : '#f97316';
        ctx.beginPath();
        ctx.arc(fx, fz, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Uncollected Keys (revealed once tile explored or close)
    if (keys) {
      for (const k of Object.values(keys)) {
        if (k.collected) continue;
        const kg = worldToGrid(k.x, k.z);
        if (!this.explored.has(`${kg.col},${kg.row}`)) continue;
        const kx = (k.x / TILE_SIZE) * cell;
        const kz = (k.z / TILE_SIZE) * cell;
        ctx.fillStyle = k.id === 'red' ? '#ff4444' : k.id === 'blue' ? '#60a5fa' : '#facc15';
        ctx.beginPath();
        ctx.arc(kx, kz, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Co-op Tactical Pings
    if (pings) {
      for (const ping of pings) {
        const age = (now - ping.createdAt) / 1000;
        if (age > 8) continue;
        const px = (ping.x / TILE_SIZE) * cell;
        const pz = (ping.z / TILE_SIZE) * cell;
        const pulse = (age * 2) % 1;
        ctx.strokeStyle = `rgba(56, 189, 248, ${1 - pulse})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(px, pz, 3 + pulse * 10, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Motion sensor pings for Calvanico entities within 26m
    let closestEnemyDist = Infinity;
    if (entities) {
      for (const ent of entities) {
        const d = Math.hypot(ent.x - localPlayer.x, ent.z - localPlayer.z);
        if (d < closestEnemyDist) closestEnemyDist = d;
        const pingData = radarPingMap.get(ent.id);
        if (!pingData || d > 26) continue;
        const age = (now - pingData.time) / 1000;
        if (age < 1.25) {
          const ax = (pingData.x / TILE_SIZE) * cell;
          const az = (pingData.z / TILE_SIZE) * cell;
          const alpha = Math.max(0, 1 - age / 1.25);
          const spec = ENTITIES[ent.id] || ENTITIES.gaudieri;
          ctx.strokeStyle = spec.cssColor;
          ctx.globalAlpha = alpha;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(ax, az, 3 + age * 9, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = spec.cssColor;
          ctx.beginPath();
          ctx.arc(ax, az, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
    }

    // Teammates
    if (players) {
      for (const p of Object.values(players)) {
        if (!p.alive || p.code === localCode) continue;
        const px = (p.x / TILE_SIZE) * cell;
        const pz = (p.z / TILE_SIZE) * cell;
        ctx.fillStyle = p.downed ? '#fb923c' : p.hiding ? '#38bdf8' : '#4ade80';
        ctx.beginPath();
        ctx.arc(px, pz, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Local Player Arrow + Vision Cone
    const lx = (localPlayer.x / TILE_SIZE) * cell;
    const lz = (localPlayer.z / TILE_SIZE) * cell;
    const dirAngle = Math.atan2(-Math.cos(localPlayer.yaw), -Math.sin(localPlayer.yaw));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.moveTo(lx, lz);
    ctx.arc(lx, lz, 18, dirAngle - 0.42, dirAngle + 0.42);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(lx, lz, 3.8, 0, Math.PI * 2);
    ctx.fill();

    // VHS static interference when an enemy is very close (< 7m)
    if (closestEnemyDist < 7.5) {
      const staticCount = Math.floor(((7.5 - closestEnemyDist) / 7.5) * 45);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      for (let i = 0; i < staticCount; i++) {
        ctx.fillRect(Math.random() * w, Math.random() * h, 6 + Math.random() * 14, 1.5);
      }
    }
  }
}
