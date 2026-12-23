// ============================================================================
// Look sensitivity: one value per game, touch and mouse apart, saved on device.
// ============================================================================
const KEY = 'calvanico_look_v1';
export const LOOK_GAMES = [
  { id: 'survival', name: 'Five Nights' },
  { id: 'royale', name: 'Royale' },
  { id: 'gp', name: 'GP' },
];
const DEF = { touch: { survival: 1, royale: 1, gp: 1 }, mouse: { survival: 1, royale: 1, gp: 1 }, ads: 0.65, scope: 0.4, boost: true, invert: false };
let S = null;
function load() {
  let r = {};
  try {
    r = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch {}
  S = { ...DEF, ...r, touch: { ...DEF.touch, ...(r.touch || {}) }, mouse: { ...DEF.mouse, ...(r.mouse || {}) } };
}
load();
export const lookSettings = () => S;
export function setLook(path, v) {
  const [a, b] = path.split('.');
  if (b) S[a][b] = v;
  else S[a] = v;
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
  } catch {}
}
export const resetLook = () => {
  try {
    localStorage.removeItem(KEY);
  } catch {}
  load();
};
const BASE = { touch: 0.0072, mouse: 0.0022 }; // radians per pixel at sensitivity 1
/** radians per pixel */
export function getLookSens(game, touch) {
  const k = touch ? 'touch' : 'mouse';
  return BASE[k] * (S[k][game] || 1);
}
/** a fast swipe turns further than a slow one, so small corrections stay precise */
export function touchBoost(dx, dy, dt = 1 / 60) {
  if (!S.boost) return 1;
  const v = Math.hypot(dx, dy) / Math.max(dt, 0.004); // px per second
  return 0.8 + Math.min(1.15, Math.max(0, (v - 120) / 1500));
}
