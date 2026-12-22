// ============================================================================
// CALVANICO ROYALE — lobby side: saved progress, rank card, pickaxe locker
// ============================================================================
import * as THREE from 'three';
import {
  RANKED_TIERS,
  RANK_TOP_IDX,
  ROYALE_PICKAXES,
  RARITIES,
  sanitizeRank,
  computeRankedDelta,
  applyRankedDelta,
  pickaxeUnlock,
  getPickaxe,
} from './royale_data.js';
import { buildPickaxeMesh } from './royale_models.js';

// ---------------------------------------------------------------------------
// saved state: { rank, pick } <-> compact JSON (fits the 512-char cloud field)
// ---------------------------------------------------------------------------
export function parseRoyaleProfile(json) {
  let raw = null;
  try {
    raw = typeof json === 'string' && json ? JSON.parse(json) : null;
  } catch {
    raw = null;
  }
  const r = Array.isArray(raw?.r) ? raw.r : [];
  const rank = sanitizeRank({ idx: r[0], pct: r[1], best: r[2], played: r[3], wins: r[4], elims: r[5] });
  let pick = typeof raw?.p === 'string' ? raw.p : 'pick';
  if (!ROYALE_PICKAXES.some((p) => p.id === pick) || !pickaxeUnlock(pick, rank).unlocked) pick = 'pick';
  return { rank, pick };
}

export function serializeRoyaleProfile(st) {
  const r = sanitizeRank(st?.rank);
  return JSON.stringify({ r: [r.idx, r.pct, r.best, r.played, r.wins, r.elims], p: String(st?.pick || 'pick').slice(0, 16) });
}

function progressScore(r) {
  return r.idx * 1000 + r.pct + r.played * 0.0001;
}

// Local cache vs cloud copy: keep whichever has more progress, never lose stats
export function mergeRoyaleJson(localJson, remoteJson, localIsNewer = false) {
  if (!remoteJson) return localJson || undefined;
  if (!localJson) return remoteJson;
  const a = parseRoyaleProfile(localJson);
  const b = parseRoyaleProfile(remoteJson);
  const best = progressScore(b.rank) >= progressScore(a.rank) ? b.rank : a.rank;
  const rank = {
    ...best,
    best: Math.max(a.rank.best, b.rank.best),
    played: Math.max(a.rank.played, b.rank.played),
    wins: Math.max(a.rank.wins, b.rank.wins),
    elims: Math.max(a.rank.elims, b.rank.elims),
  };
  return serializeRoyaleProfile({ rank, pick: localIsNewer ? a.pick : b.pick });
}

// Apply one finished match. Ranked changes progress; every match counts for stats/unlocks.
export function applyRoyaleResult(st, res) {
  const before = sanitizeRank(st.rank);
  let rank = {
    ...before,
    played: before.played + 1,
    wins: before.wins + (res.place === 1 ? 1 : 0),
    elims: before.elims + Math.max(0, res.kills | 0),
  };
  let delta = 0;
  let promoted = 0;
  if (res.ranked) {
    delta = computeRankedDelta({ rankIdx: before.idx, place: res.place, total: res.total, elims: res.kills, teamSize: res.teamSize });
    const next = applyRankedDelta(rank, delta);
    promoted = next.promoted;
    delete next.promoted;
    rank = next;
  }
  const unlockedNow = ROYALE_PICKAXES.filter((p) => !pickaxeUnlock(p.id, before).unlocked && pickaxeUnlock(p.id, rank).unlocked).map((p) => p.name);
  const tier = RANKED_TIERS[rank.idx];
  return {
    state: { ...st, rank },
    info: res.ranked
      ? { name: tier.name, color: tier.color, pct: rank.idx === RANK_TOP_IDX ? 100 : rank.pct, delta, promoted: promoted > 0 }
      : null,
    unlockedNow,
  };
}

// ---------------------------------------------------------------------------
// rank card (lobby)
// ---------------------------------------------------------------------------
export function rankEmblemText(idx) {
  const t = RANKED_TIERS[idx];
  if (!t) return '?';
  const m = t.name.match(/\b(I{1,3})$/);
  return (t.name[0] + (m ? m[1] : '')).slice(0, 4);
}

export function renderRankCard(el, rank) {
  if (!el) return;
  const r = sanitizeRank(rank);
  const t = RANKED_TIERS[r.idx];
  const pct = r.idx === RANK_TOP_IDX ? 100 : r.pct;
  el.innerHTML = `
    <div class="ry-rank-emblem" style="background:${t.color}; color:${t.color}"><span style="color:#0b1020">${rankEmblemText(r.idx)}</span></div>
    <div class="ry-rank-info">
      <b style="color:${t.color}">${t.name}</b>
      <div class="ry-rank-bar"><i style="width:${Math.min(100, pct)}%"></i></div>
      <small>${r.idx === RANK_TOP_IDX ? `${Math.round(r.pct)} pt` : `${Math.round(pct)}%`} · ${r.wins} vittorie · ${r.elims} elim.</small>
    </div>`;
}

// ---------------------------------------------------------------------------
// pickaxe locker (modal with 3D thumbnails + spinning preview)
// ---------------------------------------------------------------------------
let thumbRenderer = null;
let thumbScene = null;
let thumbCam = null;
const thumbCache = new Map();

function ensureThumbRig() {
  if (thumbRenderer) return true;
  try {
    const canvas = document.createElement('canvas');
    thumbRenderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    thumbRenderer.setSize(220, 220, false);
    thumbRenderer.outputColorSpace = THREE.SRGBColorSpace;
    thumbRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    thumbScene = new THREE.Scene();
    thumbScene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(2, 3, 4);
    thumbScene.add(key);
    const rim = new THREE.DirectionalLight(0xa78bfa, 1.4);
    rim.position.set(-3, 1, -2);
    thumbScene.add(rim);
    thumbCam = new THREE.PerspectiveCamera(30, 1, 0.05, 20);
    thumbCam.position.set(0, 0.55, 3.3);
    thumbCam.lookAt(0, 0.55, 0);
    return true;
  } catch {
    thumbRenderer = null;
    return false;
  }
}

function renderPickaxeTo(ctx, id, angle) {
  if (!ensureThumbRig()) return;
  const mesh = buildPickaxeMesh(id);
  mesh.rotation.set(0, angle, -0.5);
  mesh.position.set(0.25, 0.05, 0);
  thumbScene.add(mesh);
  thumbRenderer.render(thumbScene, thumbCam);
  thumbScene.remove(mesh);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.drawImage(thumbRenderer.domElement, 0, 0, ctx.canvas.width, ctx.canvas.height);
}

export class PickaxeLocker {
  constructor({ getState, onEquip, onClose }) {
    this.getState = getState;
    this.onEquip = onEquip;
    this.onClose = onClose || (() => {});
    this.el = null;
    this.raf = 0;
  }

  get isOpen() {
    return !!this.el;
  }

  open() {
    if (this.el) return;
    const st = this.getState();
    const root = document.createElement('div');
    root.id = 'royale-locker';
    root.innerHTML = `
      <div class="ry-locker-card">
        <div class="ry-locker-head">
          <div>
            <div class="ry-locker-kicker">CALVANICO ROYALE · ARMADIETTO</div>
            <h2>Piccone</h2>
          </div>
          <button class="ry-locker-close" type="button" aria-label="Chiudi">✕</button>
        </div>
        <div class="ry-locker-body">
          <div class="ry-locker-preview">
            <canvas width="320" height="320" id="ry-locker-spin"></canvas>
            <div class="ry-locker-name" id="ry-locker-name"></div>
            <div class="ry-locker-rarity" id="ry-locker-rarity"></div>
            <div class="ry-locker-req" id="ry-locker-req"></div>
            <button class="ry-btn" type="button" id="ry-locker-equip">Equipaggia</button>
          </div>
          <div class="ry-pick-grid" id="ry-locker-grid"></div>
        </div>
      </div>`;
    document.body.appendChild(root);
    this.el = root;
    this.selected = st.pick;
    root.querySelector('.ry-locker-close').onclick = () => this.close();
    root.addEventListener('pointerdown', (e) => {
      if (e.target === root) this.close();
    });
    root.querySelector('#ry-locker-equip').onclick = () => {
      const s = this.getState();
      if (!pickaxeUnlock(this.selected, s.rank).unlocked) return;
      this.onEquip(this.selected);
      this._renderGrid();
      this._renderDetail();
    };
    this._renderGrid();
    this._renderDetail();
    const spin = root.querySelector('#ry-locker-spin').getContext('2d');
    const loop = (t) => {
      if (!this.el) return;
      renderPickaxeTo(spin, this.selected, t * 0.0009);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  close() {
    if (!this.el) return;
    cancelAnimationFrame(this.raf);
    this.el.remove();
    this.el = null;
    this.onClose();
  }

  _renderGrid() {
    const st = this.getState();
    const grid = this.el.querySelector('#ry-locker-grid');
    grid.innerHTML = '';
    for (const p of ROYALE_PICKAXES) {
      const un = pickaxeUnlock(p.id, st.rank);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `ry-pick${p.id === this.selected ? ' sel' : ''}${un.unlocked ? '' : ' locked'}`;
      card.style.setProperty('--rc', RARITIES[p.rarity].color);
      card.innerHTML = `${un.unlocked ? '' : '<span class="lock">🔒</span>'}${p.id === st.pick ? '<span class="lock">✔</span>' : ''}<canvas width="160" height="160"></canvas><b>${p.name}</b><small>${RARITIES[p.rarity].name}</small>`;
      card.onclick = () => {
        this.selected = p.id;
        this._renderGrid();
        this._renderDetail();
      };
      grid.appendChild(card);
      const cv = card.querySelector('canvas');
      const key = p.id;
      if (thumbCache.has(key)) {
        cv.getContext('2d').drawImage(thumbCache.get(key), 0, 0, 160, 160);
      } else {
        renderPickaxeTo(cv.getContext('2d'), p.id, 0.6);
        const copy = document.createElement('canvas');
        copy.width = 160;
        copy.height = 160;
        copy.getContext('2d').drawImage(cv, 0, 0);
        thumbCache.set(key, copy);
      }
    }
  }

  _renderDetail() {
    const st = this.getState();
    const p = getPickaxe(this.selected);
    const un = pickaxeUnlock(p.id, st.rank);
    this.el.querySelector('#ry-locker-name').textContent = p.name;
    const rar = this.el.querySelector('#ry-locker-rarity');
    rar.textContent = RARITIES[p.rarity].name;
    rar.style.color = RARITIES[p.rarity].color;
    this.el.querySelector('#ry-locker-req').textContent = un.unlocked ? (p.id === st.pick ? 'Equipaggiato' : 'Sbloccato') : `🔒 ${un.label}`;
    const btn = this.el.querySelector('#ry-locker-equip');
    btn.disabled = !un.unlocked || p.id === st.pick;
    btn.textContent = p.id === st.pick ? 'Equipaggiato' : un.unlocked ? 'Equipaggia' : 'Bloccato';
  }
}
