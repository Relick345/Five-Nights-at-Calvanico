// Rich shaded tactical vector artwork for the Armory Presets, Draft & Boxed HUD Hotbar
export const WEAPON_SVGS = {
  shotgun: `<svg viewBox="0 0 96 44" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="sg_st" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#94a3b8"/><stop offset="50%" stop-color="#475569"/><stop offset="100%" stop-color="#1e293b"/></linearGradient>
      <linearGradient id="sg_wd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#b45309"/><stop offset="100%" stop-color="#78350f"/></linearGradient>
    </defs>
    <path d="M6 31l14-4 7-6h6v6l-9 4-15 6-3-6z" fill="url(#sg_wd)" stroke="#f8fafc" stroke-opacity="0.25" stroke-width="1.2"/>
    <rect x="26" y="16" width="22" height="10" rx="2" fill="url(#sg_st)" stroke="#cbd5e1" stroke-opacity="0.35"/>
    <rect x="48" y="16" width="40" height="4.5" rx="1" fill="url(#sg_st)"/>
    <rect x="48" y="21.5" width="33" height="3.2" rx="1" fill="#334155"/>
    <rect x="52" y="20.5" width="18" height="6" rx="1.5" fill="url(#sg_wd)" stroke="#fde68a" stroke-opacity="0.25"/>
    <path d="M55 21v5M59 21v5M63 21v5M67 21v5" stroke="#451a03" stroke-width="1.2"/>
    <circle cx="86" cy="15" r="1.8" fill="#4ade80"/>
    <path d="M35 26l-2 5h4l2-5" stroke="#94a3b8" stroke-width="1.6"/>
  </svg>`,
  double_barrel: `<svg viewBox="0 0 96 44" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="db_st" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#cbd5e1"/><stop offset="100%" stop-color="#334155"/></linearGradient>
      <linearGradient id="db_wd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#c2410c"/><stop offset="100%" stop-color="#7c2d12"/></linearGradient>
    </defs>
    <path d="M5 33l16-6 9-7h8v7l-9 5-20 7-4-6z" fill="url(#db_wd)" stroke="#fed7aa" stroke-opacity="0.28"/>
    <rect x="33" y="16" width="12" height="9" rx="1.5" fill="#d97706" stroke="#fde047" stroke-opacity="0.45"/>
    <rect x="44" y="15" width="46" height="4.2" rx="1" fill="url(#db_st)"/>
    <rect x="44" y="20" width="46" height="4.2" rx="1" fill="#475569"/>
    <rect x="45" y="22" width="16" height="5" rx="1.5" fill="url(#db_wd)"/>
    <circle cx="89" cy="14" r="1.5" fill="#facc15"/>
  </svg>`,
  pistol: `<svg viewBox="0 0 96 44" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="pt_sl" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#9aa3b2"/><stop offset="100%" stop-color="#2b303c"/></linearGradient>
      <linearGradient id="pt_fr" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#3a4150"/><stop offset="100%" stop-color="#14161c"/></linearGradient>
    </defs>
    <rect x="30" y="14" width="46" height="9" rx="2" fill="url(#pt_sl)" stroke="#f8fafc" stroke-opacity="0.2" stroke-width="1"/>
    <rect x="28" y="23" width="30" height="8" rx="1.5" fill="url(#pt_fr)"/>
    <path d="M34 31l-4 11h9l3-11z" fill="#14161c" stroke="#333" stroke-width="1"/>
    <rect x="22" y="17" width="4" height="4" fill="url(#pt_sl)"/>
    <circle cx="76" cy="18.5" r="2.4" fill="#1b1d24"/>
    <path d="M44 27l-2 4h6l-1-4" fill="none" stroke="#475569" stroke-width="1.4"/>
  </svg>`,
  auto_shotgun: `<svg viewBox="0 0 96 44" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="as_b" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#475569"/><stop offset="100%" stop-color="#0f172a"/></linearGradient>
    </defs>
    <rect x="6" y="16" width="16" height="11" rx="2" fill="#1e293b" stroke="#64748b"/>
    <rect x="20" y="14" width="46" height="12" rx="2" fill="url(#as_b)" stroke="#94a3b8" stroke-opacity="0.4"/>
    <rect x="24" y="18" width="38" height="2.6" fill="#f97316"/>
    <rect x="66" y="15.5" width="22" height="6" rx="1" fill="#334155"/>
    <circle cx="52" cy="31" r="8.5" fill="#1e293b" stroke="#f97316" stroke-width="1.8"/>
    <circle cx="52" cy="31" r="3.2" fill="#475569"/>
    <path d="M29 26l-4 11h6l4-11" fill="#0f172a" stroke="#475569"/>
    <rect x="33" y="9" width="14" height="5" rx="1" fill="#334155" stroke="#38bdf8" stroke-width="1"/>
  </svg>`,
  rpg: `<svg viewBox="0 0 96 44" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="rpg_t" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#64748b"/><stop offset="100%" stop-color="#1e293b"/></linearGradient>
      <linearGradient id="rpg_w" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#991b1b"/><stop offset="60%" stop-color="#dc2626"/><stop offset="100%" stop-color="#fb923c"/></linearGradient>
    </defs>
    <path d="M4 17l7 2v6l-7 2z" fill="#334155"/>
    <rect x="11" y="18.5" width="54" height="7" rx="1.5" fill="url(#rpg_t)"/>
    <rect x="26" y="17.5" width="24" height="9" rx="1.5" fill="#3f6212" stroke="#84cc16" stroke-opacity="0.35"/>
    <path d="M65 15l24 7-24 7v-4h-3v-6h3z" fill="url(#rpg_w)" stroke="#fde047" stroke-opacity="0.4"/>
    <path d="M32 26l-3 10h6l3-10M48 26l2 9h5l-2-9" fill="#1e293b" stroke="#64748b"/>
    <rect x="44" y="13" width="5" height="5" fill="#facc15"/>
  </svg>`,
  smg: `<svg viewBox="0 0 96 44" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="smg_m" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#64748b"/><stop offset="100%" stop-color="#0f172a"/></linearGradient>
    </defs>
    <rect x="8" y="16" width="16" height="8" rx="1.5" fill="#1e293b" stroke="#475569"/>
    <rect x="22" y="13" width="42" height="12" rx="2" fill="url(#smg_m)" stroke="#94a3b8" stroke-opacity="0.4"/>
    <rect x="26" y="17" width="32" height="2" fill="#38bdf8"/>
    <rect x="64" y="15.5" width="21" height="5" rx="1" fill="#334155"/>
    <path d="M47 25l4 14h6l-4-14z" fill="#1e293b" stroke="#38bdf8" stroke-opacity="0.5"/>
    <path d="M29 25l-4 12h6l4-12z" fill="#0f172a" stroke="#475569"/>
    <rect x="35" y="8" width="13" height="5" rx="1" fill="#0f172a" stroke="#94a3b8"/>
    <circle cx="41.5" cy="10.5" r="1.4" fill="#ef4444"/>
  </svg>`,
  bow: `<svg viewBox="0 0 96 44" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M36 5c20 5 20 29 0 34" stroke="#b45309" stroke-width="4.2" stroke-linecap="round"/>
    <path d="M36 5c18 5 18 29 0 34" stroke="#f59e0b" stroke-width="1.5" stroke-linecap="round"/>
    <line x1="36" y1="6" x2="36" y2="38" stroke="#e2e8f0" stroke-width="1.4" stroke-dasharray="3 2"/>
    <line x1="14" y1="22" x2="78" y2="22" stroke="#facc15" stroke-width="2.6"/>
    <path d="M14 22l7-4v8z" fill="#ef4444"/>
    <path d="M74 16l12 6-12 6 3-6z" fill="#e2e8f0" stroke="#38bdf8" stroke-width="1"/>
  </svg>`,
  dagger: `<svg viewBox="0 0 96 44" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="dg_bl" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#94a3b8"/><stop offset="50%" stop-color="#f8fafc"/><stop offset="100%" stop-color="#cbd5e1"/></linearGradient>
    </defs>
    <path d="M36 17h36l16 5-16 5H36z" fill="url(#dg_bl)" stroke="#38bdf8" stroke-opacity="0.45"/>
    <line x1="38" y1="22" x2="78" y2="22" stroke="#475569" stroke-width="1.4"/>
    <rect x="31" y="11" width="5" height="22" rx="1.5" fill="#1e293b" stroke="#94a3b8"/>
    <rect x="12" y="18" width="19" height="8" rx="3" fill="#991b1b" stroke="#f87171" stroke-opacity="0.4"/>
    <path d="M16 18v8M21 18v8M26 18v8" stroke="#450a0a" stroke-width="1.4"/>
  </svg>`,
  knuckles: `<svg viewBox="0 0 96 44" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="kn_g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fde047"/><stop offset="55%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#92400e"/></linearGradient>
    </defs>
    <circle cx="24" cy="18" r="7.5" stroke="url(#kn_g)" stroke-width="4"/>
    <circle cx="40" cy="15" r="7.5" stroke="url(#kn_g)" stroke-width="4"/>
    <circle cx="56" cy="15" r="7.5" stroke="url(#kn_g)" stroke-width="4"/>
    <circle cx="72" cy="18" r="7.5" stroke="url(#kn_g)" stroke-width="4"/>
    <path d="M18 25c6 12 54 12 60 0" stroke="url(#kn_g)" stroke-width="5.5" stroke-linecap="round"/>
  </svg>`,
  bat: `<svg viewBox="0 0 96 44" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bt_w" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#78350f"/><stop offset="100%" stop-color="#d97706"/></linearGradient>
    </defs>
    <path d="M12 29l18-5 44-14c5-1.5 9 1.5 7 6L36 30l-21 5-3-6z" fill="url(#bt_w)" stroke="#fde68a" stroke-opacity="0.35"/>
    <path d="M14 29l14-4 3 5-14 4z" fill="#18181b"/>
    <path d="M54 14l-3-7M64 11l-2-7M74 14l5 5M60 22l4 6M48 25l3 6" stroke="#e2e8f0" stroke-width="2.4" stroke-linecap="round"/>
  </svg>`,
  crowbar: `<svg viewBox="0 0 96 44" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M16 30h52c9 0 15-6 15-13 0-6-4-10-10-10-5 0-8 3-8 6" stroke="#dc2626" stroke-width="5.5" stroke-linecap="round"/>
    <path d="M16 30h52c9 0 15-6 15-13" stroke="#f87171" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M16 30l-8 4M16 30l-8-4" stroke="#cbd5e1" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M64 13l-3 5" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"/>
  </svg>`,
  taser: `<svg viewBox="0 0 96 44" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M20 13h36v13H35l-6 13h-9l5-13h-5z" fill="#1e293b" stroke="#94a3b8" stroke-width="1.5"/>
    <rect x="23" y="16" width="30" height="5" rx="1" fill="#facc15"/>
    <rect x="56" y="15" width="7" height="2.6" fill="#d97706"/>
    <rect x="56" y="21" width="7" height="2.6" fill="#d97706"/>
    <path d="M64 13l12 5-8 4 14 6" stroke="#38bdf8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="30" cy="11" r="2" fill="#38bdf8"/>
  </svg>`,
  flashbang: `<svg viewBox="0 0 96 44" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="36" y="11" width="24" height="28" rx="6" fill="#334155" stroke="#94a3b8" stroke-width="1.5"/>
    <rect x="36" y="20" width="24" height="7" fill="#38bdf8"/>
    <rect x="43" y="5" width="10" height="6" rx="1.5" fill="#475569"/>
    <circle cx="36" cy="8" r="4" stroke="#facc15" stroke-width="2"/>
    <path d="M53 7h8l4 13" stroke="#cbd5e1" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="48" cy="23.5" r="2.2" fill="#e0f2fe"/>
  </svg>`,
  trap: `<svg viewBox="0 0 96 44" fill="none" xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="48" cy="27" rx="30" ry="10" fill="#1e293b" stroke="#facc15" stroke-width="2.4"/>
    <path d="M24 22l6-9 6 9 6-9 6 9 6-9 6 9 6-9 6 9" stroke="#38bdf8" stroke-width="2.4" stroke-linejoin="round"/>
    <circle cx="48" cy="27" r="5" fill="#ef4444" stroke="#fca5a5" stroke-width="1.5"/>
  </svg>`,
  emp: `<svg viewBox="0 0 96 44" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="48" cy="22" r="18" stroke="#06b6d4" stroke-opacity="0.4" stroke-width="2" stroke-dasharray="5 3"/>
    <circle cx="48" cy="22" r="12" stroke="#38bdf8" stroke-width="2.2"/>
    <circle cx="48" cy="22" r="7" fill="#0f172a" stroke="#67e8f9" stroke-width="2"/>
    <circle cx="48" cy="22" r="3" fill="#e0f2fe"/>
  </svg>`,
  decoy: `<svg viewBox="0 0 96 44" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="24" y="14" width="48" height="24" rx="4" fill="#1e293b" stroke="#64748b" stroke-width="1.8"/>
    <circle cx="38" cy="26" r="7" fill="#0f172a" stroke="#facc15" stroke-width="2"/>
    <circle cx="38" cy="26" r="2.5" fill="#facc15"/>
    <rect x="50" y="19" width="16" height="3" rx="1" fill="#94a3b8"/>
    <rect x="50" y="25" width="16" height="3" rx="1" fill="#94a3b8"/>
    <line x1="34" y1="14" x2="54" y2="4" stroke="#e2e8f0" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="63" cy="32" r="2.2" fill="#ef4444"/>
  </svg>`,
  energy_drink: `<svg viewBox="0 0 96 44" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="34" y="6" width="28" height="33" rx="5" fill="#15803d" stroke="#86efac" stroke-width="1.6"/>
    <rect x="34" y="15" width="28" height="14" fill="#052e16"/>
    <path d="M50 11l-9 12h7l-2 10 10-13h-7z" fill="#facc15"/>
    <rect x="38" y="4" width="20" height="3" rx="1" fill="#cbd5e1"/>
  </svg>`,
  adrenaline: `<svg viewBox="0 0 96 44" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="26" y="15" width="38" height="14" rx="2.5" fill="#14532d" stroke="#4ade80" stroke-width="1.8"/>
    <rect x="34" y="17" width="22" height="10" fill="#22c55e" fill-opacity="0.75"/>
    <line x1="64" y1="22" x2="86" y2="22" stroke="#e2e8f0" stroke-width="2.6" stroke-linecap="round"/>
    <line x1="12" y1="22" x2="26" y2="22" stroke="#94a3b8" stroke-width="3"/>
    <line x1="12" y1="14" x2="12" y2="30" stroke="#cbd5e1" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M36 15v6M44 15v6M52 15v6" stroke="#dcfce7" stroke-width="1.5"/>
  </svg>`,
  medkit_bag: `<svg viewBox="0 0 96 44" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="22" y="12" width="52" height="27" rx="5" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.6"/>
    <path d="M38 12V7h20v5" stroke="#94a3b8" stroke-width="3"/>
    <rect x="44" y="17" width="8" height="17" rx="1.5" fill="#dc2626"/>
    <rect x="39.5" y="21.5" width="17" height="8" rx="1.5" fill="#dc2626"/>
  </svg>`,
  battery_pack: `<svg viewBox="0 0 96 44" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="18" y="11" width="54" height="22" rx="4" fill="#1e293b" stroke="#facc15" stroke-width="2"/>
    <rect x="72" y="16" width="6" height="12" rx="1.5" fill="#facc15"/>
    <rect x="24" y="15" width="10" height="14" rx="1.5" fill="#facc15"/>
    <rect x="38" y="15" width="10" height="14" rx="1.5" fill="#facc15"/>
    <rect x="52" y="15" width="10" height="14" rx="1.5" fill="#4ade80"/>
  </svg>`,
  ammo_pouch: `<svg viewBox="0 0 96 44" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="20" y="14" width="56" height="24" rx="4" fill="#365314" stroke="#84cc16" stroke-width="1.6"/>
    <rect x="20" y="22" width="56" height="5" fill="#1a2e05"/>
    <path d="M31 14V8l3-3 3 3v6M45 14V8l3-3 3 3v6M59 14V8l3-3 3 3v6" fill="#facc15" stroke="#fef08a" stroke-width="1"/>
  </svg>`,
};

// the 3D module registers itself here, so this file stays free of three.js
let pictures = null;
export function setPictureSource(ids, tag) {
  pictures = { ids: new Set(ids), tag };
}
/** picture of the real 3D model; the drawing is only for things without a model */
export function getWeaponSvg(id, livery = null) {
  if (pictures?.ids.has(id)) return pictures.tag(id, { livery, w: 288, h: 144 });
  return WEAPON_SVGS[id] || WEAPON_SVGS.shotgun;
}
