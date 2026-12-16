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
    ammos,
    medkits,
    traps,
    decoys,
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

    ctx.font = this.expanded ? 'bold 9px monospace' : 'bold 7px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
    for (const z of ZONES) {
      if (this.expanded || this.explored.has(`${Math.floor(z.col)},${Math.floor(z.row)}`)) {
        ctx.fillText(z.name, (z.col + 0.5) * cell, (z.row + 0.5) * cell);
      }
    }

    // Battery Recharger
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

    // Ammo crates & Medikits (when explored)
    if (ammos) {
      ctx.fillStyle = '#facc15';
      for (const a of ammos) {
        if (!a.available) continue;
        const ag = worldToGrid(a.x, a.z);
        if (!this.explored.has(`${ag.col},${ag.row}`)) continue;
        ctx.fillRect((a.x / TILE_SIZE) * cell - 2.2, (a.z / TILE_SIZE) * cell - 2.2, 4.4, 4.4);
      }
    }
    if (medkits) {
      ctx.fillStyle = '#ef4444';
      for (const m of medkits) {
        if (!m.available) continue;
        const mg = worldToGrid(m.x, m.z);
        if (!this.explored.has(`${mg.col},${mg.row}`)) continue;
        const mx = (m.x / TILE_SIZE) * cell;
        const mz = (m.z / TILE_SIZE) * cell;
        ctx.fillRect(mx - 3, mz - 1, 6, 2);
        ctx.fillRect(mx - 1, mz - 3, 2, 6);
      }
    }

    // Placed Shock Traps
    if (traps) {
      for (const t of Object.values(traps)) {
        const tx = (t.x / TILE_SIZE) * cell;
        const tz = (t.z / TILE_SIZE) * cell;
        ctx.strokeStyle = t.triggered ? '#38bdf8' : '#facc15';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(tx, tz - 3.5);
        ctx.lineTo(tx + 3.5, tz);
        ctx.lineTo(tx, tz + 3.5);
        ctx.lineTo(tx - 3.5, tz);
        ctx.closePath();
        ctx.stroke();
      }
    }

    // Active Acoustic Decoys / Lures (pulsing golden rings!)
    if (decoys) {
      for (const dec of decoys) {
        const age = (now - dec.createdAt) / 1000;
        if (age > 8.5) continue;
        const dx = (dec.x / TILE_SIZE) * cell;
        const dz = (dec.z / TILE_SIZE) * cell;
        const pulse = (age * 2.2) % 1;
        ctx.strokeStyle = `rgba(250, 204, 21, ${1 - pulse})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(dx, dz, 3 + pulse * 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(dx, dz, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Keys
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

    // Motion sensor pings for Calvanico entities within 28m
    let closestEnemyDist = Infinity;
    if (entities) {
      for (const ent of entities) {
        const d = Math.hypot(ent.x - localPlayer.x, ent.z - localPlayer.z);
        if (ent.mode !== 'KO' && d < closestEnemyDist) closestEnemyDist = d;
        const pingData = radarPingMap.get(ent.id);
        if (!pingData || d > 28) continue;
        const age = (now - pingData.time) / 1000;
        if (age < 1.35) {
          const ax = (pingData.x / TILE_SIZE) * cell;
          const az = (pingData.z / TILE_SIZE) * cell;
          const alpha = Math.max(0, 1 - age / 1.35);
          const spec = ENTITIES[ent.id] || ENTITIES.gaudieri;
          const col =
            ent.mode === 'KO'
              ? '#94a3b8'
              : ent.mode === 'LURED'
                ? '#facc15'
                : ent.mode === 'TRAPPED'
                  ? '#38bdf8'
                  : spec.cssColor;
          ctx.strokeStyle = col;
          ctx.globalAlpha = alpha;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(ax, az, 3 + age * 8.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = col;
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
    if (localPlayer.alive) {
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
    }

    if (closestEnemyDist < 7.5) {
      const staticCount = Math.floor(((7.5 - closestEnemyDist) / 7.5) * 45);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      for (let i = 0; i < staticCount; i++) {
        ctx.fillRect(Math.random() * w, Math.random() * h, 6 + Math.random() * 14, 1.5);
      }
    }
  }
}
