import {
  COSMETIC_AURAS,
  COSMETIC_BACKS,
  COSMETIC_COLORS,
  COSMETIC_GLASSES,
  COSMETIC_HATS,
  COSMETIC_JACKETS,
  COSMETIC_PANTS,
  COSMETIC_SHOES,
  DEFAULT_ARSENAL_PRESETS,
  DEFAULT_CUSTOM,
  DEFAULT_LIVERIES,
  DEFAULT_LOADOUT_CONFIG,
  DIFFICULTIES,
  ENTITIES,
  ENTITY_ORDER,
  GAME_DIFFICULTIES,
  LIVERY_CATEGORIES,
  LOBBY_EMOTES,
  MAX_NIGHT_NUMBER,
  SKINS,
  WEAPONS,
  WEAPON_IDS_BY_CAT,
  WEAPON_LIVERIES,
  getSquadColorHex,
  isNightUnlockedForSquad,
} from './config.js';
import { getWeaponSvg } from './weapon_icons.js';

export function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function sanitizeCustom(c) {
  if (!c || typeof c !== 'object') return { ...DEFAULT_CUSTOM };
  const hat = COSMETIC_HATS.some((h) => h.id === c.hat) ? c.hat : 'default';
  const glasses = COSMETIC_GLASSES.some((g) => g.id === c.glasses) ? c.glasses : 'none';
  const back = COSMETIC_BACKS.some((b) => b.id === c.back) ? c.back : 'none';
  const color = COSMETIC_COLORS.some((k) => k.id === c.color) ? c.color : 'default';
  const aura = COSMETIC_AURAS.some((a) => a.id === c.aura) ? c.aura : 'none';
  const pants = COSMETIC_PANTS.some((p) => p.id === c.pants) ? c.pants : 'default';
  const shoes = COSMETIC_SHOES.some((s) => s.id === c.shoes) ? c.shoes : 'default';
  const jacket = COSMETIC_JACKETS.some((j) => j.id === c.jacket) ? c.jacket : 'none';
  return { hat, glasses, back, color, aura, pants, shoes, jacket };
}

export function sanitizeLoadoutConfig(cfg) {
  const validW = WEAPON_IDS_BY_CAT.weapon;
  const validU = WEAPON_IDS_BY_CAT.utility;
  const validI = WEAPON_IDS_BY_CAT.item;
  const srcW = Array.isArray(cfg?.weapons) ? cfg.weapons : DEFAULT_LOADOUT_CONFIG.weapons;
  const weapons = [];
  for (const id of srcW) {
    if (validW.includes(id) && !weapons.includes(id)) weapons.push(id);
    if (weapons.length >= 2) break;
  }
  for (const fb of DEFAULT_LOADOUT_CONFIG.weapons) {
    if (weapons.length >= 2) break;
    if (!weapons.includes(fb)) weapons.push(fb);
  }
  const utility = validU.includes(cfg?.utility) ? cfg.utility : DEFAULT_LOADOUT_CONFIG.utility;
  const item = validI.includes(cfg?.item) ? cfg.item : DEFAULT_LOADOUT_CONFIG.item;
  return { weapons, utility, item };
}

export function getLoadoutArray(cfg) {
  const clean = sanitizeLoadoutConfig(cfg);
  return [clean.weapons[0], clean.weapons[1], clean.utility, clean.item];
}

export function sanitizeClearedNights(arr) {
  if (!Array.isArray(arr)) return [];
  const set = new Set();
  for (const n of arr) {
    const v = parseInt(n, 10);
    if (v >= 1 && v <= MAX_NIGHT_NUMBER) set.add(v);
  }
  return Array.from(set).sort((a, b) => a - b);
}

export function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function renderSkinGrid(containerEl, activeSkinId, onSelect) {
  if (!containerEl) return;
  containerEl.innerHTML = '';
  SKINS.forEach((sk) => {
    const btn = document.createElement('button');
    btn.className = 'skin-btn' + (activeSkinId === sk.id ? ' active' : '');
    btn.textContent = sk.name;
    btn.onclick = () => onSelect(sk.id);
    containerEl.appendChild(btn);
  });
}

function syncLockerGrid(containerEl, items, activeId, renderBtn, onPick) {
  if (!containerEl) return;
  containerEl._onPick = onPick;
  if (containerEl.dataset.lockerInit !== '1' || containerEl.children.length !== items.length) {
    containerEl.innerHTML = '';
    const frag = document.createDocumentFragment();
    items.forEach((item) => {
      const b = renderBtn(item);
      b.dataset.lockerVal = String(item.id);
      b.onclick = () => containerEl._onPick?.(item.id);
      frag.appendChild(b);
    });
    containerEl.appendChild(frag);
    containerEl.dataset.lockerInit = '1';
  }
  const activeStr = String(activeId);
  for (let i = 0; i < containerEl.children.length; i++) {
    const ch = containerEl.children[i];
    ch.classList.toggle('active', ch.dataset.lockerVal === activeStr);
  }
}

export function renderLockerUI({
  skinsEl,
  hatsEl,
  glassesEl,
  backsEl,
  pantsEl,
  shoesEl,
  jacketsEl,
  colorsEl,
  aurasEl,
  profile,
  onSelectSkin,
  onSelectCustom,
}) {
  const custom = profile.custom || {};
  syncLockerGrid(
    skinsEl,
    SKINS,
    profile.skin || 'guard',
    (sk) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cosmetic-btn';
      b.innerHTML = `<span>${escapeHtml(sk.name)}</span>`;
      return b;
    },
    (id) => onSelectSkin(id)
  );
  syncLockerGrid(
    hatsEl,
    COSMETIC_HATS,
    custom.hat || 'default',
    (h) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cosmetic-btn';
      b.innerHTML = `<span class="cos-ic">${h.icon}</span><span>${escapeHtml(h.name)}</span>`;
      return b;
    },
    (id) => onSelectCustom({ ...profile.custom, hat: id })
  );
  syncLockerGrid(
    glassesEl,
    COSMETIC_GLASSES,
    custom.glasses || 'none',
    (g) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cosmetic-btn';
      b.innerHTML = `<span class="cos-ic">${g.icon}</span><span>${escapeHtml(g.name)}</span>`;
      return b;
    },
    (id) => onSelectCustom({ ...profile.custom, glasses: id })
  );
  syncLockerGrid(
    backsEl,
    COSMETIC_BACKS,
    custom.back || 'none',
    (bk) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cosmetic-btn';
      b.innerHTML = `<span class="cos-ic">${bk.icon}</span><span>${escapeHtml(bk.name)}</span>`;
      return b;
    },
    (id) => onSelectCustom({ ...profile.custom, back: id })
  );
  syncLockerGrid(
    colorsEl,
    COSMETIC_COLORS,
    custom.color || 'default',
    (c) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'color-swatch';
      b.style.background = c.css;
      b.title = c.name;
      return b;
    },
    (id) => onSelectCustom({ ...profile.custom, color: id })
  );
  syncLockerGrid(
    pantsEl,
    COSMETIC_PANTS,
    custom.pants || 'default',
    (pt) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cosmetic-btn';
      b.innerHTML = `<span class="cos-ic">${pt.icon}</span><span>${escapeHtml(pt.name)}</span>`;
      return b;
    },
    (id) => onSelectCustom({ ...profile.custom, pants: id })
  );
  syncLockerGrid(
    shoesEl,
    COSMETIC_SHOES,
    custom.shoes || 'default',
    (sh) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cosmetic-btn';
      b.innerHTML = `<span class="cos-ic">${sh.icon}</span><span>${escapeHtml(sh.name)}</span>`;
      return b;
    },
    (id) => onSelectCustom({ ...profile.custom, shoes: id })
  );
  syncLockerGrid(
    jacketsEl,
    COSMETIC_JACKETS,
    custom.jacket || 'none',
    (j) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cosmetic-btn';
      b.innerHTML = `<span class="cos-ic">${j.icon}</span><span>${escapeHtml(j.name)}</span>`;
      return b;
    },
    (id) => onSelectCustom({ ...profile.custom, jacket: id })
  );
  syncLockerGrid(
    aurasEl,
    COSMETIC_AURAS,
    custom.aura || 'none',
    (au) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cosmetic-btn';
      b.innerHTML = `<span class="cos-ic">${au.icon}</span><span>${escapeHtml(au.name)}</span>`;
      return b;
    },
    (id) => onSelectCustom({ ...profile.custom, aura: id })
  );
}

export function renderRosterCards(containerEl, activeEntities, isHost, onToggle) {
  if (!containerEl) return;
  containerEl.innerHTML = '';
  ENTITY_ORDER.forEach((id) => {
    const ent = ENTITIES[id];
    const active = activeEntities.includes(id);
    const card = document.createElement('div');
    card.className = 'roster-card ' + (active ? 'active' : 'inactive');
    const shortName = ent.id === 'ziobenni' ? 'Zio Benni' : ent.name.replace('Prof. ', '');
    card.innerHTML = `
      <img src="${ent.cardImg || ent.faceTex}" alt="${escapeHtml(ent.name)}" loading="eager" />
      ${ent.isGiant ? '<span class="roster-giant-tag">GRANDE</span>' : ''}
      <div class="roster-name">${escapeHtml(shortName)}</div>
      <div class="roster-pill ${active ? 'on' : 'off'}">${active ? 'ATTIVO' : 'OFF'}</div>
    `;
    card.title = `${ent.name} (${ent.role}) — ${ent.desc}`;
    card.onclick = () => {
      if (!isHost) return;
      onToggle(id);
    };
    containerEl.appendChild(card);
  });
}

export function populateNightSelect({
  selectEl,
  hintEl,
  roomSettings,
  members,
  groupClearedMap,
  isHost,
}) {
  if (!selectEl) return;
  selectEl.innerHTML = '';
  DIFFICULTIES.forEach((d) => {
    const status = isNightUnlockedForSquad(d.night, members, groupClearedMap);
    const opt = document.createElement('option');
    opt.value = String(d.night);
    opt.disabled = !status.unlocked;
    opt.textContent = `${status.unlocked ? '' : '(chiusa) '}${d.label} (${d.mapSizeLabel})`;
    selectEl.appendChild(opt);
  });

  const curCheck = isNightUnlockedForSquad(roomSettings.night, members, groupClearedMap);
  if (!curCheck.unlocked) {
    let best = 1;
    for (let n = 1; n <= MAX_NIGHT_NUMBER; n++) {
      if (isNightUnlockedForSquad(n, members, groupClearedMap).unlocked) best = n;
    }
    selectEl.value = String(best);
  } else {
    selectEl.value = String(roomSettings.night);
  }
  selectEl.disabled = !isHost;

  if (hintEl) {
    const nextLocked = Array.from({ length: MAX_NIGHT_NUMBER - 1 }, (_, i) => i + 2).find(
      (n) => !isNightUnlockedForSquad(n, members, groupClearedMap).unlocked
    );
    if (nextLocked) {
      const info = isNightUnlockedForSquad(nextLocked, members, groupClearedMap);
      hintEl.style.display = 'block';
      hintEl.textContent = `Notte ${nextLocked}: ${info.reason}`;
    } else {
      hintEl.style.display = 'block';
      hintEl.textContent = `🏆 Tutte le ${MAX_NIGHT_NUMBER} Notti sbloccate per questa squadra!`;
    }
  }
}

// =========================================================
// RAINBOW SIX SIEGE TACTICAL OPERATOR LOADOUT DRAFT UI
// =========================================================
export function renderDraftUI({
  equippedBarEl,
  weaponsGridEl,
  utilityGridEl,
  itemGridEl,
  weaponsCountEl,
  utilityCountEl,
  itemCountEl,
  metaEl,
  loadoutCfg,
  roomSettings,
  locked,
  onToggleWeapon,
  onSelectUtility,
  onSelectItem,
}) {
  const clean = sanitizeLoadoutConfig(loadoutCfg);
  const diffDef = GAME_DIFFICULTIES[roomSettings.difficulty] || GAME_DIFFICULTIES.normal;
  const nightDef = DIFFICULTIES.find((d) => d.night === roomSettings.night) || DIFFICULTIES[0];

  if (metaEl) {
    metaEl.textContent = `${nightDef.label} · ${nightDef.mapSizeLabel} · Difficoltà ${diffDef.label} · Fuoco Amico ${roomSettings.friendlyFire ? 'ON' : 'OFF'}${roomSettings.endless ? ' · ♾️ Notte Infinita' : ''}`;
  }
  if (weaponsCountEl) weaponsCountEl.textContent = `${clean.weapons.length} / 2`;
  if (utilityCountEl) utilityCountEl.textContent = clean.utility ? '1 / 1' : '0 / 1';
  if (itemCountEl) itemCountEl.textContent = clean.item ? '1 / 1' : '0 / 1';

  // Top R6 4-Slot Equipped Operator Preview Bar
  if (equippedBarEl) {
    const slots = [
      { key: '1', label: 'PRIMARIA', id: clean.weapons[0] },
      { key: '2', label: 'SECONDARIA', id: clean.weapons[1] },
      { key: '3', label: 'UTILITY', id: clean.utility },
      { key: '4', label: 'OGGETTO', id: clean.item },
    ];
    equippedBarEl.innerHTML = slots
      .map((s) => {
        const w = WEAPONS[s.id];
        if (!w) return '';
        return `
          <div class="r6-eq-slot">
            <div class="r6-eq-top">
              <span class="r6-eq-key">${s.key}</span>
              <span class="r6-eq-cat">${s.label}</span>
            </div>
            <div class="r6-eq-svg">${getWeaponSvg(w.id)}</div>
            <div class="r6-eq-name">${escapeHtml(w.shortName)}</div>
          </div>
        `;
      })
      .join('');
  }

  const makeR6Card = (w, selected, slotTag, onClick) => {
    const div = document.createElement('div');
    div.className = 'r6-card' + (selected ? ' selected' : '') + (locked ? ' locked' : '');
    const ammoStr = w.melee
      ? '∞'
      : w.startAmmo != null
        ? `x${Math.max(1, Math.round(w.startAmmo * (nightDef.ammoScale || 1) * (diffDef.ammoStartMult || 1)))}`
        : '';
    const dmgPct = Math.min(100, Math.round(((w.damage || 0) / 215) * 100));
    const stunPct = Math.min(100, Math.round(((w.stunSec || 0) / 6.8) * 100));
    const statsHtml =
      w.damage || w.stunSec
        ? `<div class="r6-stats">
            <div class="r6-stat"><span>DMG</span><div class="r6-bar"><div style="width:${dmgPct}%"></div></div></div>
            <div class="r6-stat"><span>STUN</span><div class="r6-bar stun"><div style="width:${stunPct}%"></div></div></div>
          </div>`
        : `<div class="r6-desc-mini">${escapeHtml(w.role)}</div>`;

    div.innerHTML = `
      <div class="r6-card-head">
        <span class="r6-card-name">${escapeHtml(w.name)}</span>
        ${selected && slotTag ? `<span class="r6-tag">${slotTag}</span>` : `<span class="r6-ammo">${ammoStr}</span>`}
      </div>
      <div class="r6-card-mid">
        <div class="r6-svg-box">${getWeaponSvg(w.id)}</div>
        <div class="r6-card-meta">
          <div class="r6-role">${escapeHtml(w.role)}</div>
          ${statsHtml}
        </div>
      </div>
    `;
    div.title = w.desc;
    div.onclick = () => {
      if (!locked) onClick(w.id);
    };
    return div;
  };

  if (weaponsGridEl) {
    weaponsGridEl.innerHTML = '';
    WEAPON_IDS_BY_CAT.weapon.forEach((id) => {
      const w = WEAPONS[id];
      const idx = clean.weapons.indexOf(id);
      weaponsGridEl.appendChild(
        makeR6Card(w, idx !== -1, idx === 0 ? 'SLOT 1' : idx === 1 ? 'SLOT 2' : '', onToggleWeapon)
      );
    });
  }
  if (utilityGridEl) {
    utilityGridEl.innerHTML = '';
    WEAPON_IDS_BY_CAT.utility.forEach((id) => {
      const w = WEAPONS[id];
      const sel = clean.utility === id;
      utilityGridEl.appendChild(makeR6Card(w, sel, 'SLOT 3', onSelectUtility));
    });
  }
  if (itemGridEl) {
    itemGridEl.innerHTML = '';
    WEAPON_IDS_BY_CAT.item.forEach((id) => {
      const w = WEAPONS[id];
      const sel = clean.item === id;
      itemGridEl.appendChild(makeR6Card(w, sel, 'SLOT 4', onSelectItem));
    });
  }
}

export function renderDraftSquadStatus(containerEl, members, readySet) {
  if (!containerEl) return;
  containerEl.innerHTML = '';
  members.forEach((m) => {
    const ok = readySet.has(m.code);
    const pill = document.createElement('div');
    pill.className = 'draft-member-chip' + (ok ? ' ready' : '');
    pill.textContent = `${ok ? '✓' : '⏳'} ${m.name}`;
    containerEl.appendChild(pill);
  });
}

export function renderOnlinePlayersList({
  containerEl,
  players,
  friends,
  outgoingRequests = [],
  incomingRequests = [],
  localCode,
  onAddFriend,
  onAcceptFriend,
}) {
  if (!containerEl) return;
  containerEl.innerHTML = '';
  const list = (players || []).filter((p) => p.code !== localCode);
  if (list.length === 0) {
    containerEl.innerHTML =
      '<div class="social-empty">Nessun altro giocatore online in questo momento. Condividi il link stanza!</div>';
    return;
  }
  list.forEach((p) => {
    const isFriend = (friends || []).some((f) => f.code === p.code);
    const isPendingOut = (outgoingRequests || []).some((r) => r.toCode === p.code);
    const isPendingIn = (incomingRequests || []).some((r) => r.fromCode === p.code);
    const row = document.createElement('div');
    row.className = 'friend-row';
    let actionHtml = '';
    if (isFriend) {
      actionHtml = '<span class="pill-friend">✓ Amico</span>';
    } else if (isPendingOut) {
      actionHtml = '<span class="pill-pending">In attesa…</span>';
    } else if (isPendingIn) {
      actionHtml = onAcceptFriend
        ? '<button class="btn-green act-accept">✓ Accetta</button>'
        : '<span class="pill-pending">Ti ha richiesto</span>';
    } else {
      actionHtml = '<button class="btn-green act-add">+ Amicizia</button>';
    }
    row.innerHTML = `
      <div class="friend-info">
        <span class="friend-name"><span class="${p.inGame ? 'dot-ingame' : 'dot-online'}"></span> ${escapeHtml(p.name)}</span>
        <span class="friend-sub">${p.inGame ? 'In Partita' : 'Online · In Lobby'}</span>
      </div>
      <div class="friend-actions">
        ${actionHtml}
      </div>
    `;
    const addBtn = row.querySelector('.act-add');
    if (addBtn) addBtn.onclick = () => onAddFriend(p.name);
    const accBtn = row.querySelector('.act-accept');
    if (accBtn && onAcceptFriend) accBtn.onclick = () => onAcceptFriend(p.code);
    containerEl.appendChild(row);
  });
}

export function renderPublicRoomsList(containerEl, rooms, myRoomId, onJoin) {
  if (!containerEl) return;
  containerEl.innerHTML = '';
  const list = (rooms || []).filter((r) => r.roomId !== myRoomId);
  if (list.length === 0) {
    containerEl.innerHTML =
      '<div class="social-empty">Nessuna stanza pubblica aperta in questo momento.</div>';
    return;
  }
  list.forEach((r) => {
    const row = document.createElement('div');
    row.className = 'friend-row';
    row.innerHTML = `
      <div class="friend-info">
        <span class="friend-name">Squadra di ${escapeHtml(r.hostName)}</span>
        <span class="friend-sub">Notte ${r.night} · <span class="mono-num">${r.count}/${r.max || 8}</span> giocatori</span>
      </div>
      <div class="friend-actions">
        <button class="btn-blue">Entra</button>
      </div>
    `;
    row.querySelector('button').onclick = () => onJoin(r.roomId);
    containerEl.appendChild(row);
  });
}

// =========================================================
// 3-SLOT ARSENAL PRESETS, WEAPON LIVERIES & LOBBY EMOTES
// =========================================================
export function sanitizeArsenalPresets(presets) {
  const out = [];
  for (let i = 0; i < 3; i++) {
    const fallback = DEFAULT_ARSENAL_PRESETS[i] || DEFAULT_ARSENAL_PRESETS[0];
    const src = Array.isArray(presets) && presets[i] ? presets[i] : fallback;
    const cleanName = String(src.name || fallback.name).trim().slice(0, 16) || fallback.name;
    out.push({
      id: `preset_${i + 1}`,
      name: cleanName,
      loadout: sanitizeLoadoutConfig(src.loadout || src || fallback.loadout || fallback),
    });
  }
  return out;
}

export function sanitizeLiveries(liv) {
  const validIds = new Set(WEAPON_LIVERIES.map((l) => l.id));
  const src = liv && typeof liv === 'object' ? liv : {};
  return {
    weapon1: validIds.has(src.weapon1) ? src.weapon1 : DEFAULT_LIVERIES.weapon1,
    weapon2: validIds.has(src.weapon2) ? src.weapon2 : DEFAULT_LIVERIES.weapon2,
    utility: validIds.has(src.utility) ? src.utility : DEFAULT_LIVERIES.utility,
    item: validIds.has(src.item) ? src.item : DEFAULT_LIVERIES.item,
  };
}

export function renderPresetMiniSummary(containerEl, preset, liveries) {
  if (!containerEl || !preset) return;
  const ids = getLoadoutArray(preset.loadout);
  const slotKeys = ['weapon1', 'weapon2', 'utility', 'item'];
  containerEl.innerHTML = ids
    .map((id, idx) => {
      const w = WEAPONS[id];
      if (!w) return '';
      const livId = liveries ? liveries[slotKeys[idx]] || 'default' : 'default';
      const liv = WEAPON_LIVERIES.find((l) => l.id === livId);
      const sw = liv ? liv.swatch || liv.preview || '' : '';
      const swatch = liv && liv.id !== 'default' && sw ? `<span class="mini-liv-dot" style="background:${sw};" title="Livrea: ${escapeHtml(liv.name)}"></span>` : '';
      return `<div class="preset-mini-item" title="${escapeHtml(w.name)}">
        <div class="preset-mini-svg">${getWeaponSvg(id)}</div>
        <div class="preset-mini-lbl">${swatch}${escapeHtml(w.shortName)}</div>
      </div>`;
    })
    .join('');
}

export function renderArsenalPresetUI({
  presetTabsEl,
  presetNameInputEl,
  equippedBarEl,
  weaponsGridEl,
  utilityGridEl,
  itemGridEl,
  weaponsCountEl,
  utilityCountEl,
  itemCountEl,
  presets,
  activePresetIdx,
  roomSettings,
  onSelectPreset,
  onToggleWeapon,
  onSelectUtility,
  onSelectItem,
}) {
  const cleanPresets = sanitizeArsenalPresets(presets);
  const idx = Math.max(0, Math.min(2, activePresetIdx || 0));
  const active = cleanPresets[idx];

  if (presetTabsEl) {
    presetTabsEl.innerHTML = '';
    cleanPresets.forEach((p, i) => {
      const b = document.createElement('button');
      b.className = 'preset-slot-btn' + (i === idx ? ' active' : '');
      b.textContent = `${i + 1}. ${p.name}`;
      b.onclick = () => onSelectPreset(i);
      presetTabsEl.appendChild(b);
    });
  }
  if (presetNameInputEl && document.activeElement !== presetNameInputEl) {
    presetNameInputEl.value = active.name;
  }

  renderDraftUI({
    equippedBarEl,
    weaponsGridEl,
    utilityGridEl,
    itemGridEl,
    weaponsCountEl,
    utilityCountEl,
    itemCountEl,
    metaEl: null,
    loadoutCfg: active.loadout,
    roomSettings,
    locked: false,
    onToggleWeapon,
    onSelectUtility,
    onSelectItem,
  });
}

export function renderLiveryUI({
  slotTabsEl,
  catTabsEl,
  gridEl,
  weaponBannerEl,
  activeSlot,
  activeCategory,
  loadoutCfg,
  liveries,
  onSelectSlot,
  onSelectCategory,
  onSelectLivery,
}) {
  const cleanLoadout = sanitizeLoadoutConfig(loadoutCfg);
  const slotToWeaponId = {
    weapon1: cleanLoadout.weapons[0],
    weapon2: cleanLoadout.weapons[1],
    utility: cleanLoadout.utility,
    item: cleanLoadout.item,
  };
  const slotLabels = {
    weapon1: 'SLOT 1 · ARMA PRIMARIA',
    weapon2: 'SLOT 2 · ARMA SECONDARIA',
    utility: 'SLOT 3 · UTILITY',
    item: 'SLOT 4 · OGGETTO',
  };
  const activeWeaponId = slotToWeaponId[activeSlot] || cleanLoadout.weapons[0];
  const wDef = WEAPONS[activeWeaponId];
  const equippedLivId = (liveries && liveries[activeSlot]) || 'default';

  if (slotTabsEl) {
    slotTabsEl.querySelectorAll('.liv-slot-btn').forEach((btn) => {
      const s = btn.getAttribute('data-slot');
      btn.classList.toggle('active', s === activeSlot);
      btn.onclick = () => onSelectSlot(s);
    });
  }

  if (weaponBannerEl && wDef) {
    const livSpec = WEAPON_LIVERIES.find((l) => l.id === equippedLivId) || WEAPON_LIVERIES[0];
    weaponBannerEl.innerHTML = `
      <div class="lwb-svg">${getWeaponSvg(wDef.id)}</div>
      <div class="lwb-info">
        <div class="lwb-slot">${slotLabels[activeSlot] || ''}</div>
        <div class="lwb-name">${escapeHtml(wDef.name)}</div>
        <div class="lwb-liv">Livrea: <strong>${escapeHtml(livSpec.name)}</strong></div>
      </div>
    `;
  }

  if (catTabsEl) {
    catTabsEl.innerHTML = '';
    LIVERY_CATEGORIES.forEach((c) => {
      const b = document.createElement('button');
      b.className = 'liv-cat-btn' + (activeCategory === c.id ? ' active' : '');
      b.textContent = c.label || c.name || c.id;
      b.onclick = () => onSelectCategory(c.id);
      catTabsEl.appendChild(b);
    });
  }

  if (gridEl) {
    gridEl.innerHTML = '';
    const list =
      activeCategory === 'all'
        ? WEAPON_LIVERIES
        : WEAPON_LIVERIES.filter((l) => l.id === 'default' || l.category === activeCategory);

    list.forEach((liv) => {
      const card = document.createElement('button');
      const catCls = liv.category ? ` liv-cat-${liv.category}` : '';
      card.className = 'livery-card' + catCls + (equippedLivId === liv.id ? ' active' : '') + (liv.animated ? ' is-anim' : '');
      const swBg = liv.swatch || liv.preview || 'linear-gradient(135deg,#334155,#0f172a)';
      const catObj = LIVERY_CATEGORIES.find((c) => c.id === liv.category);
      const catLabel = liv.id === 'default' ? 'Base' : (catObj ? catObj.label : liv.category);
      card.innerHTML = `
        <div class="livery-swatch${catCls}" style="--sw-bg:${swBg}; background:${swBg};">
          <span class="livery-swatch-overlay"></span>
          ${liv.animated ? '<span class="livery-anim-tag">✦ ANIM</span>' : ''}
        </div>
        <div class="livery-name">${escapeHtml(liv.name)}</div>
        <div class="livery-cat-sub">${escapeHtml(catLabel)}</div>
      `;
      card.onclick = () => onSelectLivery(liv.id);
      gridEl.appendChild(card);
    });
  }
}

export function renderEmoteBar(containerEl, onEmote) {
  if (!containerEl) return;
  containerEl.innerHTML = '';
  LOBBY_EMOTES.forEach((em) => {
    const b = document.createElement('button');
    b.className = 'emote-btn';
    b.title = `Esegui emote: ${em.name}`;
    b.innerHTML = `<span class="em-ic">${em.icon}</span><span>${escapeHtml(em.name)}</span>`;
    b.onclick = () => onEmote(em.id);
    containerEl.appendChild(b);
  });
}

export { getSquadColorHex };


