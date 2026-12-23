// The six buildings of Five Nights: everything needed to win can be reached on foot, furniture included
import test from 'node:test';
import assert from 'node:assert/strict';
import * as cfg from '../public/js/config.js';
import { createInitialGameState } from '../public/js/game_state.js';

const G = 0.2;
for (let night = 1; night <= 6; night++) {
  test(`night ${night}: keys, fuses, lockers and pickups can be reached`, () => {
    cfg.setActiveNightMap(night);
    const st = createInitialGameState([{ code: 'a', name: 'a', skin: 'guard' }], { night, difficulty: 'normal', activeEntities: ['gaudieri'] });
    const m = cfg.RAW_MAP;
    const W = Math.floor((m[0].length * 4) / G);
    const H = Math.floor((m.length * 4) / G);
    const solid = (x, z) => {
      for (const [a, b] of [[-0.34, -0.34], [0.34, -0.34], [-0.34, 0.34], [0.34, 0.34]]) {
        const c = Math.floor((x + a) / 4);
        const r = Math.floor((z + b) / 4);
        const ch = m[r]?.[c] ?? '#';
        if (ch === '#') return true;
        if (ch === 'V' || ch === 'a') {
          const ns = m[r][c - 1] === '#' && m[r][c + 1] === '#';
          if (Math.abs(ns ? x + a - (c + 0.5) * 4 : z + b - (r + 0.5) * 4) > (ch === 'V' ? 1.18 : 0.72)) return true;
        }
      }
      return cfg.furnitureDepth(x, z) > 0;
    };
    const s = cfg.findTile('P');
    const q = [[Math.round(((s.col + 0.5) * 4) / G), Math.round(((s.row + 0.5) * 4) / G)]];
    const seen = new Uint8Array(W * H);
    assert.ok(!solid(q[0][0] * G, q[0][1] * G), 'the start is free');
    seen[q[0][0] + q[0][1] * W] = 1;
    for (let i = 0; i < q.length; i++) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const X = q[i][0] + a;
      const Y = q[i][1] + b;
      if (!seen[X + Y * W] && !solid(X * G, Y * G)) {
        seen[X + Y * W] = 1;
        q.push([X, Y]);
      }
    }
    const near = (o, d) => {
      for (let y = Math.floor((o.z - d) / G); y <= (o.z + d) / G; y++) for (let x = Math.floor((o.x - d) / G); x <= (o.x + d) / G; x++) if (seen[x + y * W] && Math.hypot(x * G - o.x, y * G - o.z) <= d) return true;
      return false;
    };
    const check = (list, name, d) => list.forEach((o, i) => assert.ok(near(o, d), `${name} ${i} at ${o.x.toFixed(1)},${o.z.toFixed(1)}`));
    check(Object.values(st.keys), 'key', 1.2);
    check(Object.values(st.fuses), 'fuse', 1.6);
    check(cfg.LOCKERS, 'locker', 1.3);
    check(st.batteries, 'battery', 1.4);
    check(st.medkits, 'medkit', 1.4);
    check(st.ammos, 'ammo', 1.4);
    check(st.coffees, 'coffee', 1.4);
    check(Object.values(st.props), 'prop', 1.5);
    check([cfg.CHARGE_STATION], 'charger', 1.4);
    for (const f of cfg.findAllTiles('F')) assert.ok([[0, 1], [0, -1], [1, 0], [-1, 0]].some(([a, b]) => m[f.row + a][f.col + b] === '#'), `fuse ${f.col},${f.row} hangs on a wall`);
  });
}
