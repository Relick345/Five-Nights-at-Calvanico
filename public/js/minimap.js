import {
  CHARGE_STATION,
  MAP_COLS,
  MAP_ROWS,
  RAW_MAP,
  TILE_SIZE,
  ZONES,
  getSquadColorHex,
  worldToGrid,
} from './config.js';

export class TacticalMinimap {
  constructor(canvasEl) {
    this.canvas = canvasEl;
    this.ctx = canvasEl.getContext('2d');
    this.explored = new Set();
    this.expanded = false;
    this._terrainCanvas = document.createElement('canvas');
    this._terrainDirty = true;
    this._lastDoorsSig = '';
    this._lastCols = 0;
    this._lastRows = 0;
  }

  reset() {
    this.explored.clear();
    this._terrainDirty = true;
    this._lastDoorsSig = '';
  }

  toggleExpand() {
    this.expanded = !this.expanded;
    const size = this.expanded ? 280 : 196;
    this.canvas.width = size;
    this.canvas.height = size;
    this.canvas.style.width = `${size}px`;
    this.canvas.style.height = `${size}px`;
    this._terrainDirty = true;
  }

  revealAround(x, z, radiusTiles = 2) {
    const g = worldToGrid(x, z);
    const prevSize = this.explored.size;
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
    if (this.explored.size !== prevSize) {
      this._terrainDirty = true;
    }
  }

  _rebuildTerrainCache(w, h, doors) {
    if (this._terrainCanvas.width !== w || this._terrainCanvas.height !== h) {
      this._terrainCanvas.width = w;
      this._terrainCanvas.height = h;
    }
    const ctx = this._terrainCanvas.getContext('2d');
    const cellX = w / MAP_COLS;
    const cellY = h / MAP_ROWS;

    // Pitch-black Fog of War background
    ctx.fillStyle = '#04070d';
    ctx.fillRect(0, 0, w, h);

    // Subtle radar grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.05)';
    ctx.lineWidth = 0.7;
    for (let i = 1; i < 6; i++) {
      const gx = (w * i) / 6;
      const gy = (h * i) / 6;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    // Render ONLY discovered tiles
    for (let r = 0; r < MAP_ROWS; r++) {
      for (let c = 0; c < MAP_COLS; c++) {
        if (!this.explored.has(`${c},${r}`)) continue;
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
          ctx.fillStyle = 'rgba(22, 36, 58, 0.82)';
          ctx.fillRect(x, y, cellX + 0.3, cellY + 0.3);
        }
      }
    }

    // Discovered zone labels
    ctx.font = this.expanded ? 'bold 9px monospace' : 'bold 7px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.82)';
    for (const z of ZONES) {
      const zc = Math.floor(z.col);
      const zr = Math.floor(z.row);
      if (this.explored.has(`${zc},${zr}`)) {
        ctx.fillText(z.name, (z.col + 0.5) * cellX, (z.row + 0.5) * cellY);
      }
    }

    // Discovered Doors outline
    if (doors) {
      for (const dObj of Object.values(doors)) {
        if (!this.explored.has(`${dObj.col},${dObj.row}`)) continue;
        const dx = (dObj.col + 0.5) * cellX;
        const dz = (dObj.row + 0.5) * cellY;
        ctx.strokeStyle = dObj.unlocked ? '#4ade80' : '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(dx - cellX * 0.45, dz - cellY * 0.45, cellX * 0.9, cellY * 0.9);
      }
    }

    // Battery Recharger
    const cg = worldToGrid(CHARGE_STATION.x, CHARGE_STATION.z);
    if (this.explored.has(`${cg.col},${cg.row}`)) {
      const cx = (CHARGE_STATION.x / TILE_SIZE) * cellX;
      const cz = (CHARGE_STATION.z / TILE_SIZE) * cellY;
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(cx - 2.5, cz - 2.5, 5, 5);
    }

    this._terrainDirty = false;
  }

  // Note: Animatronics are INTENTIONALLY NEVER drawn on the minimap!
  // Draws fog-of-war terrain (cached!), objectives, tactical pings, and color-coded squad dots!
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

    if (this._lastCols !== MAP_COLS || this._lastRows !== MAP_ROWS) {
      this._lastCols = MAP_COLS;
      this._lastRows = MAP_ROWS;
      this._terrainDirty = true;
    }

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

    const doorsSig = doors
      ? Object.values(doors)
          .map((d) => `${d.id}:${d.unlocked ? 1 : 0}`)
          .join('|')
      : '';
    if (doorsSig !== this._lastDoorsSig) {
      this._lastDoorsSig = doorsSig;
      this._terrainDirty = true;
    }

    if (this._terrainDirty) {
      this._rebuildTerrainCache(w, h, doors);
    }
    ctx.drawImage(this._terrainCanvas, 0, 0);

    // Circuit Breakers / Fuses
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

    // Medkits
    if (medkits) {
      for (const m of medkits) {
        if (m.taken || m.available === false) continue;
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

    // Ammo crates
    if (ammos) {
      ctx.fillStyle = '#facc15';
      for (const a of ammos) {
        if (a.taken || a.available === false) continue;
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

    // Keys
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

    // Co-op Tactical Pings (clearly visible even through fog so squadmates can spot callouts immediately!)
    if (pings && pings.length) {
      for (const ping of pings) {
        const age = (now - ping.createdAt) / 1000;
        if (age > 8.5) continue;
        const px = (ping.x / TILE_SIZE) * cellX;
        const pz = (ping.z / TILE_SIZE) * cellY;
        const pulse = (age * 1.9) % 1;
        const col = ping.color || '#38bdf8';

        // Expanding pulse wave
        ctx.strokeStyle = col;
        ctx.globalAlpha = Math.max(0.15, 1 - pulse);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, pz, 4 + pulse * 13, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;

        // Bright center diamond marker
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(px, pz - 4.5);
        ctx.lineTo(px + 4.5, pz);
        ctx.lineTo(px, pz + 4.5);
        ctx.lineTo(px - 4.5, pz);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#020617';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // Color-Coded Teammates (each player's exact squad dot matches HUD name & 3D shoulder light!)
    if (players) {
      for (const p of Object.values(players)) {
        if (!p.alive || p.code === localCode) continue;
        const px = (p.x / TILE_SIZE) * cellX;
        const pz = (p.z / TILE_SIZE) * cellY;
        const sqCol = getSquadColorHex(p);

        if (p.downed) {
          const pulse = 0.5 + 0.5 * Math.sin(now * 0.012);
          ctx.strokeStyle = `rgba(239, 68, 68, ${0.4 + pulse * 0.6})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(px, pz, 6.8, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = '#020617';
        ctx.beginPath();
        ctx.arc(px, pz, 5.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = sqCol;
        ctx.beginPath();
        ctx.arc(px, pz, 3.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Local Player Arrow + Vision Cone (with local squad color dot!)
    if (localPlayer.alive) {
      const lx = (localPlayer.x / TILE_SIZE) * cellX;
      const lz = (localPlayer.z / TILE_SIZE) * cellY;
      const dirAngle = Math.atan2(-Math.cos(localPlayer.yaw), -Math.sin(localPlayer.yaw));
      const localRec = players && localCode ? players[localCode] : null;
      const localCol = localRec ? getSquadColorHex(localRec) : '#ffffff';

      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.beginPath();
      ctx.moveTo(lx, lz);
      ctx.arc(lx, lz, 17, dirAngle - 0.44, dirAngle + 0.44);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#020617';
      ctx.beginPath();
      ctx.arc(lx, lz, 5.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = localCol;
      ctx.beginPath();
      ctx.arc(lx, lz, 4.0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(lx, lz, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
