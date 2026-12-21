// Calvanico Royale: pure game-rule tests (no browser, no three.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDamage,
  applyConsumable,
  weaponDamage,
  computeRankedDelta,
  applyRankedDelta,
  sanitizeRank,
  RANK_TOP_IDX,
  pickaxeUnlock,
  nextStormCircle,
  mulberry32,
  rollWeapon,
  ROYALE_WEAPONS,
} from '../public/js/royale_data.js';

test('damage hits shield first, then health', () => {
  assert.deepEqual(applyDamage(100, 50, 30).hp, 100);
  assert.equal(applyDamage(100, 50, 30).sh, 20);
  const r = applyDamage(100, 20, 50);
  assert.equal(r.sh, 0);
  assert.equal(r.hp, 70);
});

test('heals respect their caps and refuse useless use', () => {
  assert.equal(applyConsumable('bandage', 70, 0).hp, 75);
  assert.equal(applyConsumable('bandage', 75, 0), null);
  assert.equal(applyConsumable('minishield', 100, 40).sh, 50);
  assert.equal(applyConsumable('minishield', 100, 50), null);
  assert.equal(applyConsumable('shield', 100, 80).sh, 100);
  assert.equal(applyConsumable('medkit', 100, 0), null);
  assert.equal(applyConsumable('grenade', 50, 0), null);
});

test('weapon damage: headshots hit harder, falloff at range', () => {
  const body = weaponDamage('ar', 0, 10, false);
  const head = weaponDamage('ar', 0, 10, true);
  const far = weaponDamage('ar', 0, 200, false);
  assert.ok(head > body);
  assert.ok(far < body);
  assert.ok(weaponDamage('ar', 4, 10, false) > body, 'higher rarity deals more damage');
});

test('ranked: a win always climbs, an early exit at high rank costs progress', () => {
  assert.ok(computeRankedDelta({ rankIdx: 0, place: 1, total: 50, elims: 3 }) > 50);
  assert.ok(computeRankedDelta({ rankIdx: RANK_TOP_IDX - 1, place: 50, total: 50, elims: 0 }) < 0);
  const r = applyRankedDelta({ idx: 0, pct: 90 }, 25);
  assert.equal(r.idx, 1);
  assert.equal(r.promoted, 1);
  assert.equal(applyRankedDelta({ idx: 3, pct: 5 }, -40).idx, 3, 'no demotion between divisions');
  assert.equal(sanitizeRank({ idx: 999 }).idx, RANK_TOP_IDX);
});

test('pickaxe unlocks follow stats', () => {
  assert.equal(pickaxeUnlock('pick', {}).unlocked, true);
  assert.equal(pickaxeUnlock('guitar', { wins: 0 }).unlocked, false);
  assert.equal(pickaxeUnlock('guitar', { wins: 1 }).unlocked, true);
  assert.equal(pickaxeUnlock('crown', { idx: 12, best: 12 }).unlocked, true);
});

test('storm circles shrink inside the previous one', () => {
  const rnd = mulberry32(42);
  let cur = { x: 0, z: 0, r: 350 };
  for (const r of [205, 122, 68, 34, 14]) {
    const n = nextStormCircle(cur, r, rnd);
    assert.equal(n.r, r);
    assert.ok(Math.hypot(n.x - cur.x, n.z - cur.z) + n.r <= cur.r + 1e-6);
    cur = n;
  }
});

test('loot rolls only give weapons in their allowed rarities', () => {
  const rnd = mulberry32(7);
  for (let i = 0; i < 400; i++) {
    const w = rollWeapon(rnd, i % 2);
    assert.ok(ROYALE_WEAPONS[w.id].rarities.includes(w.rarity), `${w.id} rarity ${w.rarity}`);
  }
});
