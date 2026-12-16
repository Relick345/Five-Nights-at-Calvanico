import {
  CHARGE_STATION,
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
    const size = this.expanded ? 330 : 196;
    this.canvas.width = size;
    this.canvas.height = size;
    this.canvas.style.width = `${size}px`;
    this.canvas.style.height = `${size}px`;
  }

  revealAround(x, z, radiusTiles = 2) {
    const g = worldToGrid(x, z);
    for (let dr = -radiusTiles; dr <= radiusTiles; dr++) {
      for (let dc = -radiusTiles; dc <= radiusTiles; dc++) {
        if (dr * dr + dc * dc > radiusTiles * radiusTiles + 1) continue;
        const r = g.row + dr;
        const c = g.col + dc;
        if (r >= 0 && r < MAP_ROWS && c >= 0 && c < MAP_COLS) {
          this.explored.add(`${c},${r}`);
        }
      }
    }
  }

  // Note: Animatronics are INTENTIONALLY NEVER drawn on the minimap!
  // Only discovered fog-of-war tiles (revealed by you OR teammates), doors, medkits, fuses, keys & squad!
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
    pings,
  }) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cellX = w / MAP_COLS;
    const cellY = h / MAP_ROWS;

    // Reveal around local player AND all living teammates (shared squad exploration!)
    if (localPlayer.alive) {
      this.revealAround(localPlayer.x, localPlayer.z, 2);
    }
    if (players) {
      for (const p of Object.values(players)) {
        if (p.alive) {
          this.revealAround(p.x, p.z, 2);
        }
      }
    }

    // Pitch-black Fog of War background
    ctx.fillStyle = '#03060a';
    ctx.fillRect(0, 0, w, h);

    // Render ONLY discovered tiles (undiscovered tiles stay hidden in Fog of War!)
    for (let r = 0; r < MAP_ROWS; r++) {
      for (let c = 0; c < MAP_COLS; c++) {
        const vis = this.explored.has(`${c},${r}`);
        if (!vis) continue;
        const ch = RAW_MAP[r][c];
        const x = c * cellX;
        const y = r * cellY;

        if (ch === '#') {
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(x, y, cellX + 0.4, cellY + 0.4);
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 0.7;
          ctx.strokeRect(x, y, cellX, cellY);
        } else if (ch === 'V') {
          ctx.fillStyle = '#0c4a6e';
          ctx.fillRect(x + 1, y + 1, cellX - 2, cellY - 2);
        } else if (ch === 'a') {
          // Narrow alley (giant-proof shortcut!)
          ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
          ctx.fillRect(x, y, cellX, cellY);
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 0.8;
          ctx.strokeRect(x + 1, y + 1, cellX - 2, cellY - 2);
        } else if (ch === 'R' || ch === 'B' || ch === 'G' || ch === 'E') {
          const d = doors && doors[ch];
          const unlocked = d && d.unlocked;
          ctx.fillStyle = unlocked
            ? '#22c55e'
            : ch === 'R'
              ? '#ef4444'
              : ch === 'B'
                ? '#3b82f6'
                : ch === 'G'
                  ? '#a855f7'
                  : '#f59e0b';
          ctx.fillRect(x + 0.5, y + 0.5, cellX - 1, cellY - 1);
        } else {
          ctx.fillStyle = 'rgba(20, 32, 52, 0.78)';
          ctx.fillRect(x, y, cellX + 0.3, cellY + 0.3);
        }
      }
    }

    // Subtle discovered zone labels
    ctx.font = this.expanded ? 'bold 9px monospace' : 'bold 7px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.76)';
    for (const z of ZONES) {
      const zc = Math.floor(z.col);
      const zr = Math.floor(z.row);
      if (this.explored.has(`${zc},${zr}`)) {
        ctx.fillText(z.name, (z.col + 0.5) * cellX, (z.row + 0.5) * cellY);
      }
    }

    // Doors are always marked clearly once discovered (and Exit/Doors show pulsing outline when discovered)
    if (doors) {
      for (const [dKey, dObj] of Object.entries(doors)) {
        if (!this.explored.has(`${dObj.col},${dObj.row}`)) continue;
        const dx = (dObj.col + 0.5) * cellX;
        const dz = (dObj.row + 0.5) * cellY;
        ctx.strokeStyle = dObj.unlocked ? '#4ade80' : '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(dx - cellX * 0.45, dz - cellY * 0.45, cellX * 0.9, cellY * 0.9);
      }
    }

    // Battery Recharger (if discovered)
    const cg = worldToGrid(CHARGE_STATION.x, CHARGE_STATION.z);
    if (this.explored.has(`${cg.col},${cg.row}`)) {
      const cx = (CHARGE_STATION.x / TILE_SIZE) * cellX;
      const cz = (CHARGE_STATION.z / TILE_SIZE) * cellY;
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(cx - 2.5, cz - 2.5, 5, 5);
    }

    // Circuit Breakers / Fuses (only in discovered areas)
    if (fuses) {
      for (const f of Object.values(fuses)) {
        const fg = worldToGrid(f.x, f.z);
        if (!this.explored.has(`${fg.col},${fg.row}`)) continue;
        const fx = (f.x / TILE_SIZE) * cellX;
        const fz = (f.z / TILE_SIZE) * cellY;
        ctx.fillStyle = f.fixed ? '#4ade80' : '#f97316';
        ctx.beginPath();
        ctx.arc(fx, fz, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Medkits (clearly shown with red cross in discovered areas)
    if (medkits) {
      for (const m of medkits) {
        if (!m.available) continue;
        const mg = worldToGrid(m.x, m.z);
        if (!this.explored.has(`${mg.col},${mg.row}`)) continue;
        const mx = (m.x / TILE_SIZE) * cellX;
        const mz = (m.z / TILE_SIZE) * cellY;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(mx - 3.6, mz - 3.6, 7.2, 7.2);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(mx - 2.8, mz - 1, 5.6, 2);
        ctx.fillRect(mx - 1, mz - 2.8, 2, 5.6);
      }
    }

    // Ammo crates (when discovered)
    if (ammos) {
      ctx.fillStyle = '#facc15';
      for (const a of ammos) {
        if (!a.available) continue;
        const ag = worldToGrid(a.x, a.z);
        if (!this.explored.has(`${ag.col},${ag.row}`)) continue;
        ctx.fillRect((a.x / TILE_SIZE) * cellX - 2.1, (a.z / TILE_SIZE) * cellY - 2.1, 4.2, 4.2);
      }
    }

    // Placed Shock Traps
    if (traps) {
      for (const t of Object.values(traps)) {
        const tg = worldToGrid(t.x, t.z);
        if (!this.explored.has(`${tg.col},${tg.row}`)) continue;
        const tx = (t.x / TILE_SIZE) * cellX;
        const tz = (t.z / TILE_SIZE) * cellY;
        ctx.strokeStyle = t.triggered ? '#38bdf8' : '#facc15';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(tx, tz - 3.2);
        ctx.lineTo(tx + 3.2, tz);
        ctx.lineTo(tx, tz + 3.2);
        ctx.lineTo(tx - 3.2, tz);
        ctx.closePath();
        ctx.stroke();
      }
    }

    // Active Acoustic Decoys
    if (decoys) {
      for (const dec of decoys) {
        const age = (now - dec.createdAt) / 1000;
        if (age > 10.5) continue;
        const dx = (dec.x / TILE_SIZE) * cellX;
        const dz = (dec.z / TILE_SIZE) * cellY;
        const pulse = (age * 2.2) % 1;
        ctx.strokeStyle = `rgba(250, 204, 21, ${1 - pulse})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(dx, dz, 3 + pulse * 12, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Keys (only in discovered areas)
    if (keys) {
      for (const k of Object.values(keys)) {
        if (k.collected) continue;
        const kg = worldToGrid(k.x, k.z);
        if (!this.explored.has(`${kg.col},${kg.row}`)) continue;
        const kx = (k.x / TILE_SIZE) * cellX;
        const kz = (k.z / TILE_SIZE) * cellY;
        ctx.fillStyle =
          k.id === 'red' ? '#ff4444' : k.id === 'blue' ? '#60a5fa' : k.id === 'green' ? '#c084fc' : '#facc15';
        ctx.beginPath();
        ctx.arc(kx, kz, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Co-op Tactical Pings
    if (pings) {
      for (const ping of pings) {
        const age = (now - ping.createdAt) / 1000;
        if (age > 8) continue;
        const px = (ping.x / TILE_SIZE) * cellX;
        const pz = (ping.z / TILE_SIZE) * cellY;
        const pulse = (age * 2) % 1;
        ctx.strokeStyle = `rgba(56, 189, 248, ${1 - pulse})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(px, pz, 3 + pulse * 10, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Teammates
    if (players) {
      for (const p of Object.values(players)) {
        if (!p.alive || p.code === localCode) continue;
        const px = (p.x / TILE_SIZE) * cellX;
        const pz = (p.z / TILE_SIZE) * cellY;
        ctx.fillStyle = p.downed ? '#fb923c' : p.hiding ? '#38bdf8' : '#4ade80';
        ctx.beginPath();
        ctx.arc(px, pz, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Local Player Arrow + Vision Cone
    if (localPlayer.alive) {
      const lx = (localPlayer.x / TILE_SIZE) * cellX;
      const lz = (localPlayer.z / TILE_SIZE) * cellY;
      const dirAngle = Math.atan2(-Math.cos(localPlayer.yaw), -Math.sin(localPlayer.yaw));
      ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.beginPath();
      ctx.moveTo(lx, lz);
      ctx.arc(lx, lz, 16, dirAngle - 0.42, dirAngle + 0.42);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(lx, lz, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
