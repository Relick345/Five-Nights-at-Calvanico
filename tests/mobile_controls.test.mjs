import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MOBILE_LAYOUT_VERSION,
  detectIsMobileDevice,
  resolveActiveDeviceMode,
  shouldRequireLandscapeLock,
  computeMobileHudScale,
  computeMobileUiScale,
  computeMobileEmoteWheelScale,
  computeJoystickVector,
  computeMobileQualityRecommendation,
  createDefaultMobileConfig,
  sanitizeMobileConfig,
} from '../public/js/mobile_controls.js';
import { createDefaultHudConfig, sanitizeHudConfig } from '../public/js/hud_editor.js';

test('detectIsMobileDevice accurately separates PC desktop from smartphones and tablets', () => {
  assert.equal(
    detectIsMobileDevice({
      maxTouchPoints: 0,
      coarsePointer: false,
      finePointer: true,
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0',
      innerWidth: 1440,
      innerHeight: 900,
    }),
    false
  );

  assert.equal(
    detectIsMobileDevice({
      maxTouchPoints: 5,
      coarsePointer: true,
      finePointer: false,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) Mobile/15E148',
      innerWidth: 390,
      innerHeight: 844,
    }),
    true
  );

  assert.equal(
    detectIsMobileDevice({
      maxTouchPoints: 5,
      coarsePointer: true,
      finePointer: false,
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0 Mobile',
      innerWidth: 844,
      innerHeight: 390,
    }),
    true
  );
});

test('resolveActiveDeviceMode honors auto detection and explicit user overrides', () => {
  const desktopEnv = {
    maxTouchPoints: 0,
    coarsePointer: false,
    finePointer: true,
    userAgent: 'Desktop',
    innerWidth: 1440,
    innerHeight: 900,
  };
  const phoneEnv = {
    maxTouchPoints: 5,
    coarsePointer: true,
    finePointer: false,
    userAgent: 'Android Mobile',
    innerWidth: 412,
    innerHeight: 915,
  };

  assert.equal(resolveActiveDeviceMode('auto', desktopEnv), 'desktop');
  assert.equal(resolveActiveDeviceMode('auto', phoneEnv), 'mobile');
  assert.equal(resolveActiveDeviceMode('mobile', desktopEnv), 'mobile');
  assert.equal(resolveActiveDeviceMode('desktop', phoneEnv), 'desktop');
});

test('shouldRequireLandscapeLock and mobile proportional scales fit compact landscape smartphones', () => {
  assert.equal(shouldRequireLandscapeLock({ isMobile: true, innerWidth: 390, innerHeight: 844 }), true);
  assert.equal(shouldRequireLandscapeLock({ isMobile: true, innerWidth: 844, innerHeight: 390 }), false);
  assert.equal(shouldRequireLandscapeLock({ isMobile: true, innerWidth: 740, innerHeight: 360 }), false);
  assert.equal(shouldRequireLandscapeLock({ isMobile: false, innerWidth: 500, innerHeight: 900 }), false);

  const compactScale = computeMobileHudScale({ innerWidth: 667, innerHeight: 340 });
  const stdScale = computeMobileHudScale({ innerWidth: 844, innerHeight: 390 });
  const largeScale = computeMobileHudScale({ innerWidth: 932, innerHeight: 430 });
  assert.ok(compactScale >= 0.72 && compactScale < stdScale);
  assert.equal(stdScale, 1);
  assert.ok(largeScale <= 1.06);

  const ui740 = computeMobileUiScale({ innerWidth: 740, innerHeight: 360 });
  const ui915 = computeMobileUiScale({ innerWidth: 915, innerHeight: 412 });
  assert.ok(ui740 >= 0.5 && ui740 <= 0.62);
  assert.ok(ui915 > ui740 && ui915 <= 0.9);

  const ew740 = computeMobileEmoteWheelScale({ innerWidth: 740, innerHeight: 360 });
  assert.ok(ew740 >= 0.5 && ew740 <= 0.65);
});

test('computeJoystickVector applies deadzone, clamps diagonals, and triggers Fortnite auto-sprint forward', () => {
  const inside = computeJoystickVector(3, -4, 56, 0.14);
  assert.equal(inside.nx, 0);
  assert.equal(inside.ny, 0);
  assert.equal(inside.mag, 0);
  assert.equal(inside.autoSprint, false);

  const fwd = computeJoystickVector(0, -80, 56, 0.14);
  assert.equal(fwd.ny, -1);
  assert.equal(fwd.nx, 0);
  assert.equal(fwd.mag, 1);
  assert.equal(fwd.autoSprint, true);

  const back = computeJoystickVector(0, 80, 56, 0.14);
  assert.equal(back.ny, 1);
  assert.equal(back.autoSprint, false);

  const diag = computeJoystickVector(60, -60, 56, 0.14);
  assert.ok(Math.hypot(diag.nx, diag.ny) <= 1.005);
  assert.ok(diag.nx > 0.65 && diag.ny < -0.65);
});

test('computeMobileQualityRecommendation optimizes phone DPR and quality', () => {
  const lowPhone = computeMobileQualityRecommendation({
    isMobile: true,
    deviceMemory: 3,
    hardwareConcurrency: 4,
    dpr: 3,
  });
  assert.equal(lowPhone.quality, 'low');
  assert.ok(lowPhone.maxDpr <= 1.0);

  const highPhone = computeMobileQualityRecommendation({
    isMobile: true,
    deviceMemory: 8,
    hardwareConcurrency: 8,
    dpr: 3,
  });
  assert.equal(highPhone.quality, 'medium');
  assert.ok(highPhone.maxDpr <= 1.15);

  const desktopHigh = computeMobileQualityRecommendation({
    isMobile: false,
    deviceMemory: 16,
    hardwareConcurrency: 12,
    dpr: 2,
  });
  assert.equal(desktopHigh.quality, 'high');
});

test('sanitizeHudConfig preserves v2 minimal touch layouts, migrates cluttered v1 defaults, and stays under 4096 B', () => {
  const def = createDefaultHudConfig();
  assert.equal(def.m.mv, MOBILE_LAYOUT_VERSION);
  // v3 defaults: one button for use + reload, redundant sprint/inspect/reload hidden by default
  assert.equal(def.m.s.flash[3], 1);
  assert.equal(def.m.s.use[3], 1);
  assert.equal(def.m.s.rel[3], 0);
  assert.equal(def.m.s.sprint[3], 0);
  assert.equal(def.m.s.insp[3], 0);

  def.m.dm = 'mobile';
  def.m.op = 0.72;
  def.m.sens = 1.35;
  def.m.ag = 1;
  def.m.s.fire = [72.5, 51.25, 1.3, 1];
  def.m.r.gas = [80, 62, 1.25, 1];

  const sanitized = sanitizeHudConfig(def);
  assert.equal(sanitized.m.dm, 'mobile');
  assert.equal(sanitized.m.op, 0.72);
  assert.equal(sanitized.m.sens, 1.35);
  assert.equal(sanitized.m.ag, 1);
  assert.deepEqual(sanitized.m.s.fire, [72.5, 51.25, 1.3, 1]);
  assert.deepEqual(sanitized.m.r.gas, [80, 62, 1.25, 1]);

  const json = JSON.stringify(sanitized);
  assert.ok(
    json.length < 3600,
    `Serialized hudConfigJson (${json.length} bytes) must fit comfortably inside Firestore 4096-byte cap`
  );

  // Legacy v1 layout (missing mv) auto-migrates to clean v2 defaults while keeping device/opacity/sens prefs
  const migrated = sanitizeMobileConfig({ dm: 'mobile', op: 0.65, sens: 1.2, s: { fire: [10, 10, 1, 1] } });
  assert.equal(migrated.mv, MOBILE_LAYOUT_VERSION);
  assert.equal(migrated.dm, 'mobile');
  assert.equal(migrated.op, 0.65);
  assert.equal(migrated.s.sprint[3], 0);

  const clamped = sanitizeMobileConfig({
    mv: MOBILE_LAYOUT_VERSION,
    dm: 'bogus',
    op: 99,
    sens: -5,
    s: { fire: [999, -20, 5, 0] },
  });
  assert.equal(clamped.dm, 'auto');
  assert.equal(clamped.op, 1);
  assert.equal(clamped.sens, 0.45);
  assert.deepEqual(clamped.s.fire, [88, 0, 1.5, 0]);
  assert.ok(createDefaultMobileConfig().s.joy.length === 4);
});

test('default touch layouts: every visible button is on screen, big enough and overlaps nothing', () => {
  const SIZE = { fire: 72, gas: 72, steerL: 64, steerR: 64, joy: 112 };
  const UTIL = new Set(['cctv', 'insp', 'ping', 'menu', 'cam', 'reset']);
  const cfg = createDefaultMobileConfig();
  for (const [w, h] of [[667, 375], [750, 342], [844, 390], [932, 430]]) {
    const k = computeMobileHudScale({ innerWidth: w, innerHeight: h });
    for (const map of [cfg.s, cfg.r]) {
      const boxes = Object.entries(map)
        .filter(([, t]) => t[3])
        .map(([id, [x, y, s]]) => {
          const d = (SIZE[id] || (UTIL.has(id) ? 44 : 56)) * s * k;
          return { id, l: (x / 100) * w, t: (y / 100) * h, d };
        });
      for (const b of boxes) {
        assert.ok(b.l + b.d <= w + 1 && b.t + b.d <= h + 1, `${b.id} leaves a ${w}x${h} screen`);
        assert.ok(b.d >= 33, `${b.id} is only ${b.d.toFixed(0)} px`);
      }
      for (const a of boxes)
        for (const b of boxes)
          if (a.id < b.id) assert.ok(a.l + a.d <= b.l + 1 || b.l + b.d <= a.l + 1 || a.t + a.d <= b.t + 1 || b.t + b.d <= a.t + 1, `${a.id} overlaps ${b.id} at ${w}x${h}`);
    }
  }
});
