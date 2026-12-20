import * as THREE from 'three';
import {
  VANTA_PAINTS,
  VANTA_WHEELS,
  VANTA_INTERIORS,
  VANTA_POWER_TIERS,
  VANTA_AERO_KITS,
  BIKE_PAINTS,
  BIKE_ENGINES,
  BIKE_TIRES,
  BIKE_SUSPENSIONS,
  BIKE_EXHAUSTS,
  sanitizeCarConfig,
  sanitizeBikeConfig,
  sanitizeVehicleType,
  computeCarStats,
  computeBikeStats,
} from './config.js';
import { createSuperbikeMesh } from './racing_engine.js';

const STEP_KEYS = ['power', 'aero', 'colours', 'wheels', 'interior', 'finish'];
const STEP_LABELS = ['Motori', 'Aero', 'Colori', 'Ruote', 'Interni', 'Riepilogo'];

// Eases
const outCubic = (t) => 1 - Math.pow(1 - t, 3);
const inOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const inOutQuart = (t) => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2);

function cubicBezierEase(x1, y1, x2, y2) {
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const inv = 1 - t;
      const bx = 3 * inv * inv * t * x1 + 3 * inv * t * t * x2 + t * t * t;
      const dx = 3 * inv * inv * x1 + 6 * inv * t * (x2 - x1) + 3 * t * t * (1 - x2);
      if (Math.abs(dx) < 1e-5) break;
      t = Math.max(0, Math.min(1, t - (bx - x) / dx));
    }
    const inv = 1 - t;
    return 3 * inv * inv * t * y1 + 3 * inv * t * t * y2 + t * t * t;
  };
}

const tickerEase = cubicBezierEase(0.6, 0, 0.2, 1);

const WIPE_TABLE = [
  [0, 0],
  [0.08, 0.24],
  [0.2, 0.62],
  [0.36, 0.84],
  [0.6, 0.95],
  [1, 1],
];

function wipeEase(t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  for (let i = 0; i < WIPE_TABLE.length - 1; i++) {
    const [t0, v0] = WIPE_TABLE[i];
    const [t1, v1] = WIPE_TABLE[i + 1];
    if (t >= t0 && t <= t1) {
      const f = (t - t0) / (t1 - t0);
      return v0 + (v1 - v0) * f;
    }
  }
  return 1;
}

const MAT_FRAMINGS = [
  { scale: 1, ox: 50, oy: 50 },
  { scale: 1.38, ox: 30, oy: 40 },
  { scale: 1.32, ox: 70, oy: 60 },
];

// Lightweight WebP URLs — zero 4K downloads, zero CPU pixel loops!
function higgsUrl(rawUrl, w) {
  return `https://images.higgs.ai/?default=1&output=webp&url=${encodeURIComponent(rawUrl)}&w=${w}&q=80`;
}

function loadImageWithTimeout(src, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('Image load timeout'));
    }, timeoutMs);
    img.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error('Image load failed'));
    };
    img.src = src;
  });
}

function hexStr(num) {
  return '#' + (num & 0xffffff).toString(16).padStart(6, '0');
}

function makeFallbackSideDataUrl(paint) {
  const c = document.createElement('canvas');
  c.width = 1280;
  c.height = 720;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 1280, 720);

  const glow = ctx.createRadialGradient(630, 350, 30, 630, 370, 520);
  glow.addColorStop(0, paint.dot + '55');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1280, 720);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(95, 486);
  ctx.quadraticCurveTo(125, 390, 345, 360);
  ctx.quadraticCurveTo(525, 264, 755, 264);
  ctx.quadraticCurveTo(960, 280, 1136, 356);
  ctx.lineTo(1165, 460);
  ctx.lineTo(1093, 516);
  ctx.lineTo(160, 516);
  ctx.closePath();

  const bodyGrad = ctx.createLinearGradient(0, 260, 0, 526);
  bodyGrad.addColorStop(0, '#ffffff');
  bodyGrad.addColorStop(0.18, paint.dot);
  bodyGrad.addColorStop(0.66, '#191416');
  bodyGrad.addColorStop(1, '#050405');
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // Rear GT Wing
  ctx.fillStyle = '#18181b';
  ctx.fillRect(1070, 290, 96, 13);
  ctx.fillRect(1096, 303, 15, 56);

  // Fastback Side Glass
  ctx.beginPath();
  ctx.moveTo(430, 350);
  ctx.quadraticCurveTo(574, 280, 776, 288);
  ctx.lineTo(873, 346);
  ctx.closePath();
  const winGrad = ctx.createLinearGradient(0, 280, 0, 354);
  winGrad.addColorStop(0, '#3a3d45');
  winGrad.addColorStop(1, '#090a0d');
  ctx.fillStyle = winGrad;
  ctx.fill();

  // LED Headlight & crimson tail
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(116, 414, 58, 8);
  ctx.fillStyle = '#c42a2a';
  ctx.fillRect(1103, 396, 52, 9);
  ctx.restore();

  // Wheel arches aligned with normalized 3840x2160 hubs (/3)
  for (const hx of [301, 973.3]) {
    ctx.beginPath();
    ctx.arc(hx, 444.3, 82, 0, Math.PI * 2);
    ctx.fillStyle = '#050404';
    ctx.fill();
  }
  return c.toDataURL('image/jpeg', 0.86);
}

// Studio-grade 512x512 photorealistic wheel generator matching the hyper-real GT coupe body!
function shadeHex(hex, factor) {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.max(0, Math.min(255, Math.round(((num >> 16) & 0xff) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(((num >> 8) & 0xff) * factor)));
  const b = Math.max(0, Math.min(255, Math.round((num & 0xff) * factor)));
  return `rgb(${r},${g},${b})`;
}

function buildProceduralWheelLayers(wheel) {
  const size = 512;
  const cx = size / 2;
  const cy = size / 2;
  const rimHex = hexStr(wheel.rimColor ?? 0x565c66);
  const rimLight = shadeHex(rimHex, 1.55);
  const rimMid = rimHex;
  const rimDark = shadeHex(rimHex, 0.45);
  const centerHex = hexStr(wheel.centerColor ?? 0x18181b);
  const style = wheel.spokeStyle || 'y_split';

  // 1. Rotating studio tyre + machined barrel + drilled/slotted ceramic rotor + 3D beveled spokes
  const rimC = document.createElement('canvas');
  rimC.width = size;
  rimC.height = size;
  const ctx = rimC.getContext('2d');

  // Outer rubber contact edge & satin-matte low-profile Michelin/Pirelli sidewall
  const tyreG = ctx.createRadialGradient(cx, cy, 184, cx, cy, 250);
  tyreG.addColorStop(0.0, '#070709');
  tyreG.addColorStop(0.28, '#16171c');
  tyreG.addColorStop(0.55, '#22242c');
  tyreG.addColorStop(0.78, '#15161b');
  tyreG.addColorStop(0.93, '#0b0c0f');
  tyreG.addColorStop(1.0, '#040406');
  ctx.beginPath();
  ctx.arc(cx, cy, 249, 0, Math.PI * 2);
  ctx.fillStyle = tyreG;
  ctx.fill();

  // Studio overhead sheen along upper tyre shoulder
  const shoulderG = ctx.createLinearGradient(0, 8, 0, 220);
  shoulderG.addColorStop(0, 'rgba(255,255,255,0.13)');
  shoulderG.addColorStop(0.45, 'rgba(255,255,255,0.02)');
  shoulderG.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 246, 0, Math.PI * 2);
  ctx.arc(cx, cy, 194, 0, Math.PI * 2, true);
  ctx.fillStyle = shoulderG;
  ctx.fill();
  ctx.restore();

  // Subtle molded tyre sidewall ribs & tread ticks
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, 229, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 212, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(255,255,255,0.045)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 234, Math.sin(a) * 234);
    ctx.lineTo(Math.cos(a) * 245, Math.sin(a) * 245);
    ctx.stroke();
  }
  ctx.restore();

  // Deep recessed wheel-well inner barrel cavity (dark shadow at top, subtle reflected metallic glow below)
  const barrelG = ctx.createLinearGradient(0, 62, 0, 450);
  barrelG.addColorStop(0, '#050608');
  barrelG.addColorStop(0.55, '#0e1015');
  barrelG.addColorStop(1, '#1c1f28');
  ctx.beginPath();
  ctx.arc(cx, cy, 196, 0, Math.PI * 2);
  ctx.fillStyle = barrelG;
  ctx.fill();

  // Photoreal brushed & cross-drilled + slotted carbon-ceramic brake rotor
  const discG = ctx.createRadialGradient(cx, cy, 38, cx, cy, 158);
  discG.addColorStop(0.0, '#1e2027');
  discG.addColorStop(0.32, '#2d313b');
  discG.addColorStop(0.35, '#59606e');
  discG.addColorStop(0.62, '#8b93a3');
  discG.addColorStop(0.84, '#6b7280');
  discG.addColorStop(0.96, '#404552');
  discG.addColorStop(1.0, '#181a20');
  ctx.beginPath();
  ctx.arc(cx, cy, 157, 0, Math.PI * 2);
  ctx.fillStyle = discG;
  ctx.fill();

  // Anisotropic studio specular wedges across the metal rotor face
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 156, 0, Math.PI * 2);
  ctx.arc(cx, cy, 56, 0, Math.PI * 2, true);
  ctx.clip();
  for (const ang of [-0.65, 2.48]) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    const cone = ctx.createLinearGradient(-50, -155, 50, -155);
    cone.addColorStop(0, 'rgba(255,255,255,0)');
    cone.addColorStop(0.5, 'rgba(255,255,255,0.22)');
    cone.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-55, -162);
    ctx.lineTo(55, -162);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Fine concentric brake wear grooves
  ctx.strokeStyle = 'rgba(0,0,0,0.16)';
  ctx.lineWidth = 1;
  for (let r = 64; r <= 150; r += 8) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Cross-drilled curved hole spirals + J-hook cooling slots
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    // Ventilation hole spiral
    for (let j = 0; j < 4; j++) {
      const r = 74 + j * 21;
      const ang = a + j * 0.095;
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * r, Math.sin(ang) * r, 3.1, 0, Math.PI * 2);
      ctx.fillStyle = '#0e1015';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }
    // Swept cooling slot between hole rows
    if (i % 2 === 0) {
      const sa = a + 0.19;
      ctx.beginPath();
      ctx.moveTo(Math.cos(sa) * 76, Math.sin(sa) * 76);
      ctx.quadraticCurveTo(Math.cos(sa + 0.12) * 116, Math.sin(sa + 0.12) * 116, Math.cos(sa + 0.22) * 146, Math.sin(sa + 0.22) * 146);
      ctx.strokeStyle = 'rgba(12,14,18,0.85)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
  }
  // Anodized dark center rotor bell + 8 mounting pins
  ctx.beginPath();
  ctx.arc(0, 0, 58, 0, Math.PI * 2);
  ctx.fillStyle = '#1b1d24';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#9aa3b2';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 51, Math.sin(a) * 51, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Outer machined rim barrel lip with dual metallic bevel highlight
  const lipWidth = style === 'deep_dish' ? 22 : 13;
  const lipG = ctx.createLinearGradient(cx - 190, cy - 190, cx + 190, cy + 190);
  lipG.addColorStop(0, rimLight);
  lipG.addColorStop(0.32, rimMid);
  lipG.addColorStop(0.65, rimDark);
  lipG.addColorStop(0.88, rimLight);
  lipG.addColorStop(1, rimMid);
  ctx.beginPath();
  ctx.arc(cx, cy, 192, 0, Math.PI * 2);
  ctx.strokeStyle = lipG;
  ctx.lineWidth = lipWidth;
  ctx.stroke();

  // Crisp inner & outer CNC-machined chrome specular rings
  ctx.beginPath();
  ctx.arc(cx, cy, 198.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.52)';
  ctx.lineWidth = 2.0;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 192 - lipWidth * 0.52, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(0,0,0,0.68)';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Draw sculpted 3D-beveled forged spokes with cast shadow on rotor
  ctx.save();
  ctx.translate(cx, cy);
  ctx.shadowColor = 'rgba(0,0,0,0.72)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;

  const drawMetallicSpoke = (drawPathFn) => {
    ctx.save();
    drawPathFn();
    const sg = ctx.createLinearGradient(-28, -190, 28, -36);
    sg.addColorStop(0.0, rimLight);
    sg.addColorStop(0.35, rimMid);
    sg.addColorStop(0.75, rimDark);
    sg.addColorStop(1.0, rimMid);
    ctx.fillStyle = sg;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  };

  if (style === 'y_split') {
    // 5-pair Y-Split Forged GT (exact sculpted silhouette of the studio reference photo!)
    for (let i = 0; i < 5; i++) {
      const base = (i / 5) * Math.PI * 2;
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.rotate(base);
        drawMetallicSpoke(() => {
          ctx.beginPath();
          ctx.moveTo(s * 9, -36);
          ctx.lineTo(s * 20, -90);
          ctx.lineTo(s * 41, -187);
          ctx.lineTo(s * 26, -188);
          ctx.lineTo(s * 8, -92);
          ctx.lineTo(s * 2, -36);
          ctx.closePath();
        });
        // Inner machined rib highlight
        ctx.beginPath();
        ctx.moveTo(s * 5.5, -42);
        ctx.lineTo(s * 14, -92);
        ctx.lineTo(s * 33, -185);
        ctx.strokeStyle = 'rgba(255,255,255,0.48)';
        ctx.lineWidth = 2.0;
        ctx.stroke();
        ctx.restore();
      }
    }
  } else if (style === 'split5') {
    // 5-Spoke Split Twin Forged Aero
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.rotate((i / 5) * Math.PI * 2);
      for (const s of [-1, 1]) {
        drawMetallicSpoke(() => {
          ctx.beginPath();
          ctx.moveTo(s * 5, -36);
          ctx.lineTo(s * 8, -188);
          ctx.lineTo(s * 24, -188);
          ctx.lineTo(s * 20, -36);
          ctx.closePath();
        });
      }
      ctx.restore();
    }
  } else if (style === 'mesh') {
    // 10-Spoke Motorsport Centerlock Track Mesh
    for (let i = 0; i < 10; i++) {
      ctx.save();
      ctx.rotate((i / 10) * Math.PI * 2);
      drawMetallicSpoke(() => {
        ctx.beginPath();
        ctx.moveTo(-7, -36);
        ctx.lineTo(-14, -187);
        ctx.lineTo(-2, -187);
        ctx.lineTo(6, -36);
        ctx.closePath();
      });
      ctx.restore();
    }
  } else if (style === 'turbine') {
    // 7-Blade Swept Directional Ultralight Turbine
    for (let i = 0; i < 7; i++) {
      ctx.save();
      ctx.rotate((i / 7) * Math.PI * 2);
      drawMetallicSpoke(() => {
        ctx.beginPath();
        ctx.moveTo(-10, -35);
        ctx.quadraticCurveTo(28, -106, 44, -188);
        ctx.lineTo(18, -188);
        ctx.quadraticCurveTo(4, -110, -22, -38);
        ctx.closePath();
      });
      ctx.restore();
    }
  } else if (style === 'aero_disc') {
    // Carbon Aero-Disc Turbofan Cover with CNC Cooling Louvers
    ctx.shadowColor = 'transparent';
    ctx.beginPath();
    ctx.arc(0, 0, 182, 0, Math.PI * 2);
    const ag = ctx.createRadialGradient(-30, -30, 26, 0, 0, 182);
    ag.addColorStop(0, '#3a3f4d');
    ag.addColorStop(0.55, '#191c24');
    ag.addColorStop(0.88, '#282d38');
    ag.addColorStop(1, '#12141a');
    ctx.fillStyle = ag;
    ctx.fill();
    for (let i = 0; i < 14; i++) {
      ctx.save();
      ctx.rotate((i / 14) * Math.PI * 2);
      ctx.fillStyle = '#07080b';
      ctx.fillRect(-6, -166, 12, 44);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-6, -166, 12, 44);
      ctx.fillStyle = 'rgba(239,68,68,0.78)';
      ctx.fillRect(-2.5, -112, 5, 40);
      ctx.restore();
    }
  } else {
    // Deep-Dish Bronze/Gold 6-Spoke Drift
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i / 6) * Math.PI * 2);
      drawMetallicSpoke(() => {
        ctx.beginPath();
        ctx.moveTo(-16, -38);
        ctx.lineTo(-22, -176);
        ctx.lineTo(22, -176);
        ctx.lineTo(16, -38);
        ctx.closePath();
      });
      ctx.restore();
    }
  }

  // Concave Forged Center Hub + 5 Recessed Chrome Lug Nuts + Branded Center Cap
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 8;
  const hubG = ctx.createRadialGradient(-10, -10, 6, 0, 0, 46);
  hubG.addColorStop(0, '#3b404c');
  hubG.addColorStop(0.65, '#1a1d24');
  hubG.addColorStop(1, '#0d0f13');
  ctx.beginPath();
  ctx.arc(0, 0, 46, 0, Math.PI * 2);
  ctx.fillStyle = hubG;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(255,255,255,0.34)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 5 Recessed Hex Lug Nuts
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    const lx = Math.cos(a) * 31;
    const ly = Math.sin(a) * 31;
    ctx.beginPath();
    ctx.arc(lx, ly, 6.2, 0, Math.PI * 2);
    ctx.fillStyle = '#090a0d';
    ctx.fill();
    const lg = ctx.createRadialGradient(lx - 1.5, ly - 1.5, 0.8, lx, ly, 4.6);
    lg.addColorStop(0, '#f1f5f9');
    lg.addColorStop(0.6, '#94a3b8');
    lg.addColorStop(1, '#334155');
    ctx.beginPath();
    ctx.arc(lx, ly, 4.4, 0, Math.PI * 2);
    ctx.fillStyle = lg;
    ctx.fill();
  }

  // Center Cap with metallic bevel & crimson performance ring
  ctx.beginPath();
  ctx.arc(0, 0, 19, 0, Math.PI * 2);
  ctx.fillStyle = centerHex;
  ctx.fill();
  ctx.strokeStyle = '#c42a2a';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  // 2. Sculpted 6-Piston Crimson Brembo Caliper (stays fixed behind spinning spokes!)
  const calC = document.createElement('canvas');
  calC.width = size;
  calC.height = size;
  const cctx = calC.getContext('2d');
  cctx.save();
  cctx.translate(cx, cy);
  cctx.shadowColor = 'rgba(0,0,0,0.8)';
  cctx.shadowBlur = 12;
  cctx.beginPath();
  cctx.arc(0, 0, 152, -0.58, 0.58);
  cctx.arc(0, 0, 96, 0.58, -0.58, true);
  cctx.closePath();
  const cg = cctx.createLinearGradient(88, -86, 152, 86);
  cg.addColorStop(0.0, '#ff4d4d');
  cg.addColorStop(0.32, '#dc2626');
  cg.addColorStop(0.68, '#991b1b');
  cg.addColorStop(1.0, '#450a0a');
  cctx.fillStyle = cg;
  cctx.fill();
  cctx.shadowColor = 'transparent';
  cctx.strokeStyle = 'rgba(255,220,220,0.38)';
  cctx.lineWidth = 2.2;
  cctx.stroke();

  // Caliper bridge ribs & mounting bolts
  cctx.strokeStyle = 'rgba(255,255,255,0.45)';
  cctx.lineWidth = 2.5;
  cctx.beginPath();
  cctx.arc(0, 0, 128, -0.34, 0.34);
  cctx.stroke();
  cctx.fillStyle = '#e2e8f0';
  for (const ang of [-0.4, 0, 0.4]) {
    cctx.beginPath();
    cctx.arc(Math.cos(ang) * 116, Math.sin(ang) * 116, 3.6, 0, Math.PI * 2);
    cctx.fill();
  }
  cctx.restore();

  // 3. Crisp 192x192 thumbnail combining caliper behind rim
  const thC = document.createElement('canvas');
  thC.width = 192;
  thC.height = 192;
  const tctx = thC.getContext('2d');
  tctx.drawImage(rimC, 0, 0, 192, 192);
  tctx.globalAlpha = 0.84;
  tctx.drawImage(calC, 0, 0, 192, 192);

  return {
    rim: rimC.toDataURL('image/webp', 0.9),
    cal: calC.toDataURL('image/webp', 0.9),
    thumb: thC.toDataURL('image/webp', 0.9),
  };
}

function makeFallbackSwatchDataUrl(mat) {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = hexStr(mat.cabinHex);
  ctx.fillRect(0, 0, 160, 160);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1.5;
  for (let i = -160; i < 320; i += 18) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 160, 160);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 160, 0);
    ctx.lineTo(i, 160);
    ctx.stroke();
  }
  ctx.strokeStyle = hexStr(mat.stitchHex);
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, 80);
  ctx.lineTo(160, 80);
  ctx.stroke();
  return c.toDataURL('image/webp', 0.85);
}

function makeFallbackTopDataUrl(paint) {
  const c = document.createElement('canvas');
  c.width = 900;
  c.height = 510;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f0ece9';
  ctx.fillRect(0, 0, 900, 510);
  ctx.save();
  ctx.shadowColor = 'rgba(20,14,14,0.26)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 14;
  ctx.beginPath();
  ctx.roundRect(105, 116, 690, 278, 112);
  ctx.fillStyle = paint.dot;
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(308, 160, 315, 188, 72);
  ctx.fillStyle = '#141518';
  ctx.fill();
  return c.toDataURL('image/jpeg', 0.85);
}

export class VantaCarConfigurator {
  constructor(rootEl, { initialConfig, initialBikeConfig, initialVehicleType, onChange, onSaveAndClose, onCancel } = {}) {
    this.root = rootEl;
    this.onChange = onChange || (() => {});
    this.onSaveAndClose = onSaveAndClose || (() => {});
    this.onCancel = onCancel || (() => {});

    this.vehicleType = sanitizeVehicleType(initialVehicleType);
    this.cfg = sanitizeCarConfig(initialConfig);
    this.bikeCfg = sanitizeBikeConfig(initialBikeConfig);
    this.paintIdx = Math.max(0, VANTA_PAINTS.findIndex((p) => p.id === this.cfg.paint));
    this.wheelIdx = Math.max(0, VANTA_WHEELS.findIndex((w) => w.id === this.cfg.wheel));
    this.matIdx = Math.max(0, VANTA_INTERIORS.findIndex((m) => m.id === this.cfg.interior));
    this.powerIdx = Math.max(0, VANTA_POWER_TIERS.findIndex((p) => p.id === this.cfg.power));
    this.aeroIdx = Math.max(0, VANTA_AERO_KITS.findIndex((a) => a.id === this.cfg.aero));

    this.bikeStep = 'paint';
    this._bikeStage = null;
    this._bikeRafId = null;
    this._bikeDrag = { active: false, lastX: 0, yaw: -0.68, vel: 0 };

    this.step = 'colours';
    this.isOpen = false;
    this.assetsReady = false;
    this.assetsLoading = false;
    this.assets = {
      sides: [],
      tops: [],
      rims: [],
      calipers: [],
      wheelThumbs: [],
      interiors: [],
      swatches: [],
    };

    // Camera / layout state
    this.zoom = 0;
    this.push = 0;
    this.tickerPos = this.paintIdx;
    this.matFramingIdx = 0;
    this.layout = {};
    this.wheelAngles = new Array(VANTA_WHEELS.length).fill(0);

    // Tween runner & 1-deep request queue
    this.tweens = [];
    this.busy = false;
    this.queuedReq = null;
    this.lastScrollStepAt = 0;
    this.wheelGesture = { lastTime: 0, lastDir: 0, lastDelta: 0, startedAt: 0 };
    this.touchStart = null;

    // Arrow cursor physics (Colours step, on-demand)
    this.arrow = { x: 0, y: 0, tx: 0, ty: 0, rot: 0, vis: 0, ghost: 1, inside: false };

    this._rafId = null;
    this._boundResize = () => this.recomputeLayout();
    this._boundKeyDown = (e) => this._onKeyDown(e);
    this._boundWheel = (e) => this._onWheel(e);

    this._buildDOM();
    this._bindEvents();
  }

  setConfig(cfg) {
    this.cfg = sanitizeCarConfig(cfg);
    this.paintIdx = Math.max(0, VANTA_PAINTS.findIndex((p) => p.id === this.cfg.paint));
    this.wheelIdx = Math.max(0, VANTA_WHEELS.findIndex((w) => w.id === this.cfg.wheel));
    this.matIdx = Math.max(0, VANTA_INTERIORS.findIndex((m) => m.id === this.cfg.interior));
    this.powerIdx = Math.max(0, VANTA_POWER_TIERS.findIndex((p) => p.id === this.cfg.power));
    this.aeroIdx = Math.max(0, VANTA_AERO_KITS.findIndex((a) => a.id === this.cfg.aero));
    this.tickerPos = this.paintIdx;
    this._syncAllSelectionsImmediate();
  }

  setVehicleState({ vehicleType, carConfig, bikeConfig } = {}) {
    if (vehicleType) this.vehicleType = sanitizeVehicleType(vehicleType);
    if (carConfig) this.setConfig(carConfig);
    if (bikeConfig) this.bikeCfg = sanitizeBikeConfig(bikeConfig);
    this._syncVehicleSwitchUI();
    if (this.vehicleType === 'bike') this._renderBikeShowroomUI();
  }

  getVehicleState() {
    return {
      vehicleType: this.vehicleType,
      carConfig: this.getConfig(),
      bikeConfig: sanitizeBikeConfig(this.bikeCfg),
    };
  }

  getConfig() {
    return sanitizeCarConfig({
      paint: VANTA_PAINTS[this.paintIdx]?.id || 'crimson',
      wheel: VANTA_WHEELS[this.wheelIdx]?.id || 'split_y',
      interior: VANTA_INTERIORS[this.matIdx]?.id || 'carbon',
      power: VANTA_POWER_TIERS[this.powerIdx]?.id || 'v8_track',
      aero: VANTA_AERO_KITS[this.aeroIdx]?.id || 'gt_wing',
    });
  }

  _emitChange() {
    this.cfg = this.getConfig();
    this._updateLiveStatsAndSummary();
    this.onChange(this.cfg, this.getVehicleState());
  }

  _triggerSaveAndClose() {
    this.cfg = this.getConfig();
    this.onSaveAndClose(this.cfg, this.getVehicleState());
  }

  async open(initialStep = 'colours') {
    if (this.isOpen) return;
    this.isOpen = true;
    this.root.style.display = 'block';
    this.root.classList.remove('ready');
    this.step = STEP_KEYS.includes(initialStep) ? initialStep : 'colours';
    this.busy = false;
    this.queuedReq = null;
    this.tweens = [];
    this.zoom = this.step === 'wheels' || this.step === 'interior' ? 1 : 0;
    this.push = this.step === 'interior' ? 0.2 : 0;
    this.tickerPos = this.paintIdx;
    this.matFramingIdx = 0;

    window.addEventListener('resize', this._boundResize);
    window.addEventListener('keydown', this._boundKeyDown);
    this.root.addEventListener('wheel', this._boundWheel, { passive: false });

    await this._ensureAssetsLoaded();
    if (!this.isOpen) return;

    this._applyImagesToDOM();
    this._syncAllSelectionsImmediate();
    this.recomputeLayout();
    this._applyStepInstant(this.step);
    this._syncVehicleSwitchUI();
    if (this.vehicleType === 'bike') {
      this._initBike3DStage();
      this._renderBikeShowroomUI();
      this._startBikeLoop();
    }
    requestAnimationFrame(() => {
      if (this.isOpen) this.root.classList.add('ready');
    });
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.classList.remove('ready');
    this.root.style.display = 'none';
    this.tweens = [];
    this.busy = false;
    this.queuedReq = null;
    window.removeEventListener('resize', this._boundResize);
    window.removeEventListener('keydown', this._boundKeyDown);
    this.root.removeEventListener('wheel', this._boundWheel);
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    this._stopBikeLoop();
  }

  async _ensureAssetsLoaded() {
    if (this.assetsReady) return;
    if (this.assetsLoading) {
      while (this.assetsLoading) {
        await new Promise((r) => setTimeout(r, 40));
      }
      return;
    }
    this.assetsLoading = true;
    const loaderEl = this.root.querySelector('#vc-loader');
    const loaderText = this.root.querySelector('#vc-loader-txt');
    if (loaderEl) loaderEl.style.display = 'flex';

    try {
      if (loaderText) loaderText.textContent = 'Caricamento Garage veloce...';

      // 1. Instant (<12ms) procedural wheels for all 6 designs (zero 4K sheet download or 7x7 CPU filter!)
      const wheels = VANTA_WHEELS.map((w) => buildProceduralWheelLayers(w));

      // 2. Lightweight side images (w=1280 WebP, NO CPU pixel-loop processing!)
      const sidePromises = VANTA_PAINTS.map(async (paint) => {
        const url = higgsUrl(paint.sideUrl, 1280);
        try {
          await loadImageWithTimeout(url, 6500);
          return url;
        } catch {
          return makeFallbackSideDataUrl(paint);
        }
      });

      // 3. Lightweight interiors (w=1280) + instant procedural material swatches
      const intPromises = VANTA_INTERIORS.map(async (mat) => {
        const swatch = makeFallbackSwatchDataUrl(mat);
        const url = higgsUrl(mat.url, 1280);
        try {
          await loadImageWithTimeout(url, 6500);
          return { shot: url, swatch };
        } catch {
          return { shot: swatch, swatch };
        }
      });

      // 4. Lightweight top views (w=960)
      const topPromises = VANTA_PAINTS.map(async (paint) => {
        const url = higgsUrl(paint.topUrl, 960);
        try {
          await loadImageWithTimeout(url, 6500);
          return url;
        } catch {
          return makeFallbackTopDataUrl(paint);
        }
      });

      const [sides, interiors, tops] = await Promise.all([
        Promise.all(sidePromises),
        Promise.all(intPromises),
        Promise.all(topPromises),
      ]);

      this.assets.sides = sides;
      this.assets.tops = tops;
      this.assets.rims = wheels.map((w) => w.rim);
      this.assets.calipers = wheels.map((w) => w.cal);
      this.assets.wheelThumbs = wheels.map((w) => w.thumb);
      this.assets.interiors = interiors.map((i) => i.shot);
      this.assets.swatches = interiors.map((i) => i.swatch);
      this.assetsReady = true;
    } finally {
      this.assetsLoading = false;
      if (loaderEl) loaderEl.style.display = 'none';
    }
  }

  _buildHeaderMarkup(theme) {
    const isLight = theme === 'light';
    const nextLabel = isLight ? 'Salva & Corri' : 'Avanti';
    const tabsHtml = STEP_KEYS.map(
      (k, i) => `<button type="button" class="vc-tab" data-step="${k}">${STEP_LABELS[i]}</button>`
    ).join('');
    return `
      <header class="vc-header ${theme}">
        <div class="vc-brand-wrap">
          <button type="button" class="vc-back-lobby" title="Torna alla Lobby">← Lobby</button>
          <span class="vc-brand">GARAGE</span>
          <div class="vc-vehicle-switch" role="tablist" aria-label="Scegli veicolo">
            <button type="button" class="vc-vs-btn" data-vtype="car">🏎️ Auto GT</button>
            <button type="button" class="vc-vs-btn" data-vtype="bike">🏍️ Moto GP</button>
          </div>
        </div>
        <div class="vc-tabbar">
          <div class="vc-pill"></div>
          ${tabsHtml}
        </div>
        <div class="vc-live-stats" aria-label="Statistiche live auto">
          <div class="vc-ls-item"><span class="vc-ls-v" data-stat="speed">324</span><span class="vc-ls-l">KM/H</span></div>
          <div class="vc-ls-item"><span class="vc-ls-v" data-stat="accel">90</span><span class="vc-ls-l">ACC</span></div>
          <div class="vc-ls-item"><span class="vc-ls-v" data-stat="grip">82</span><span class="vc-ls-l">GRIP</span></div>
          <div class="vc-ls-item"><span class="vc-ls-v" data-stat="drift">80</span><span class="vc-ls-l">DRIFT</span></div>
        </div>
        <button type="button" class="vc-next-btn ${isLight ? 'is-checkout' : ''}">
          <span class="vc-next-label">${nextLabel}</span>
          <svg class="vc-btn-arrow" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M2.5 8h10M9 3.5L13.5 8 9 12.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
      </header>
    `;
  }

  _buildDOM() {
    const paintLayersHtml = VANTA_PAINTS.map(
      (p, idx) => `
      <div class="vc-paint-layer" data-paint="${idx}" style="background:${p.stage};">
        <div class="vc-carbox"><img class="vc-side-img" alt="Auto ${p.name}" decoding="async" /></div>
      </div>`
    ).join('');

    const wheelStacksHtml = VANTA_WHEELS.map(
      (_, wi) => `
      <div class="vc-rs" data-wheel="${wi}">
        <img class="vc-rim" alt="" decoding="async" />
        <img class="vc-cal" alt="" decoding="async" />
      </div>`
    ).join('');

    const tickerItemsHtml = VANTA_PAINTS.map(
      (p, idx) => `
      <button type="button" class="vc-tk" data-paint="${idx}">
        <span class="vc-tk-num">${p.num}</span>
        <span class="vc-tk-name">${p.name}</span>
        <span class="vc-tk-dot" style="background:${p.dot};"></span>
        ${idx < VANTA_PAINTS.length - 1 ? '<span class="vc-tk-sep"></span>' : ''}
      </button>`
    ).join('');

    const wheelCardsHtml = VANTA_WHEELS.map(
      (w, idx) => `
      <button type="button" class="vc-wc" data-wheel="${idx}">
        <div class="vc-wc-text">
          <div class="vc-wc-title"><span class="vc-wc-num">${w.num}</span><span>${w.name}</span></div>
          <div class="vc-wc-sub">${w.subtitle}</div>
          <div class="vc-wc-procon">${w.proCon || ''}</div>
        </div>
        <img class="vc-wc-thumb" alt="${w.name}" />
      </button>`
    ).join('');

    const powerCardsHtml = VANTA_POWER_TIERS.map((pw, idx) => {
      const velPct = Math.max(18, Math.min(100, Math.round(((pw.speedMult - 0.85) / 0.31) * 100)));
      const accPct = Math.max(18, Math.min(100, Math.round(((pw.accelMult - 0.82) / 0.42) * 100)));
      const boostPct = Math.max(18, Math.min(100, Math.round(((pw.boostMult - 0.86) / 0.40) * 100)));
      return `
      <button type="button" class="vc-spec-card-btn" data-power="${idx}">
        <div class="vc-sc-head">
          <span class="vc-sc-num">${pw.num}</span>
          <span class="vc-sc-name">${pw.name}</span>
          <span class="vc-sc-badge">${pw.badge || 'GT'}</span>
        </div>
        <div class="vc-sc-sub">${pw.subtitle}</div>
        <div class="vc-sc-procon">${pw.proCon || ''}</div>
        <div class="vc-sc-bars">
          <div class="vc-sc-bar-row"><span>VELOCITÀ</span><div class="vc-sc-track"><i style="width:${velPct}%"></i></div></div>
          <div class="vc-sc-bar-row"><span>SCATTO</span><div class="vc-sc-track"><i style="width:${accPct}%"></i></div></div>
          <div class="vc-sc-bar-row"><span>NITRO</span><div class="vc-sc-track"><i style="width:${boostPct}%"></i></div></div>
        </div>
      </button>`;
    }).join('');

    const aeroCardsHtml = VANTA_AERO_KITS.map((ae, idx) => {
      const speedPct = Math.max(20, Math.min(100, Math.round(((0.08 + (ae.speedBonus || 0)) / 0.14) * 100)));
      const gripPct = Math.max(20, Math.min(100, Math.round(((ae.driftGrip - 0.88) / 0.34) * 100)));
      return `
      <button type="button" class="vc-spec-card-btn" data-aero="${idx}">
        <div class="vc-sc-head">
          <span class="vc-sc-num">${ae.num}</span>
          <span class="vc-sc-name">${ae.name}</span>
          <span class="vc-sc-badge">${ae.downforceKg} kg</span>
        </div>
        <div class="vc-sc-sub">${ae.subtitle}</div>
        <div class="vc-sc-bars">
          <div class="vc-sc-bar-row"><span>VELOCITÀ</span><div class="vc-sc-track"><i style="width:${speedPct}%"></i></div></div>
          <div class="vc-sc-bar-row"><span>GRIP CURVA</span><div class="vc-sc-track"><i style="width:${gripPct}%"></i></div></div>
        </div>
      </button>`;
    }).join('');

    const interiorShotsHtml = VANTA_INTERIORS.map(
      (m, idx) => `<div class="vc-shot" data-mat="${idx}"><img alt="${m.fullName}" decoding="async" /></div>`
    ).join('');

    const matCardsHtml = VANTA_INTERIORS.map(
      (m, idx) => `
      <button type="button" class="vc-mc" data-mat="${idx}">
        <div class="vc-mc-title">
          <span class="vc-mc-num">${m.num}</span> ${m.line1}<br />${m.line2}
          ${m.pro ? `<div class="vc-mc-stats"><span class="vc-mc-pro">▲ ${m.pro}</span><span class="vc-mc-con">▼ ${m.con || ''}</span></div>` : ''}
        </div>
        <div class="vc-mc-swatch">
          <span class="vc-sw-l"></span>
          <span class="vc-sw-r"></span>
        </div>
      </button>`
    ).join('');

    const topImgsHtml = VANTA_PAINTS.map(
      (p, idx) => `<img class="vc-top-img" data-paint="${idx}" alt="Auto ${p.name} Top View" />`
    ).join('');

    this.root.innerHTML = `
      <div id="vc-loader" class="vc-loader">
        <div class="vc-loader-brand">GARAGE</div>
        <div id="vc-loader-txt" class="vc-loader-txt">Caricamento Garage...</div>
      </div>

      <section id="vc-dark" class="vc-dark">
        ${this._buildHeaderMarkup('dark')}

        <div id="vc-world" class="vc-world">
          <div id="vc-layers" class="vc-layers">${paintLayersHtml}</div>
          <div id="vc-rimbox" class="vc-carbox vc-rimbox">
            <div class="vc-slot vc-slot-rear">
              <div class="vc-dip"></div>
              ${wheelStacksHtml}
            </div>
            <div class="vc-slot vc-slot-front">
              <div class="vc-dip"></div>
              ${wheelStacksHtml}
            </div>
          </div>
        </div>

        <div id="vc-ticker" class="vc-ticker">
          <div id="vc-track" class="vc-track">${tickerItemsHtml}</div>
        </div>

        <div id="vc-arrow" class="vc-arrow" aria-hidden="true">
          <svg viewBox="0 0 28 28" fill="none">
            <path d="M4 14h19M16 7l7 7-7 7" stroke="#c42a2a" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>

        <div id="vc-powerCards" class="vc-side-cards">${powerCardsHtml}</div>
        <div id="vc-aeroCards" class="vc-side-cards">${aeroCardsHtml}</div>
        <div id="vc-wheelCards" class="vc-wheel-cards">${wheelCardsHtml}</div>

        <!-- Always-visible Total Performance Telemetry Dock (below header, never overlaps cards) -->
        <aside id="vc-stats-panel" class="vc-stats-panel" aria-label="Prestazioni totali auto">
          <div class="vc-sp-head">
            <span class="vc-sp-kicker">PRESTAZIONI TOTALI</span>
            <span id="vc-sp-setup" class="vc-sp-setup">V8 Equilibrato · Corsa Y-Spoke</span>
          </div>
          <div class="vc-sp-grid">
            <div class="vc-sp-row">
              <div class="vc-sp-lbl"><span>Velocità</span><span class="vc-sp-num"><strong id="vc-sp-v-speed">324 km/h</strong><em id="vc-sp-d-speed" class="vc-sp-delta"></em></span></div>
              <div class="vc-sp-bar"><i id="vc-sp-b-speed" style="width:72%"></i></div>
            </div>
            <div class="vc-sp-row">
              <div class="vc-sp-lbl"><span>Acceleraz.</span><span class="vc-sp-num"><strong id="vc-sp-v-accel">90</strong><em id="vc-sp-d-accel" class="vc-sp-delta"></em></span></div>
              <div class="vc-sp-bar"><i id="vc-sp-b-accel" style="width:75%"></i></div>
            </div>
            <div class="vc-sp-row">
              <div class="vc-sp-lbl"><span>Grip</span><span class="vc-sp-num"><strong id="vc-sp-v-grip">82</strong><em id="vc-sp-d-grip" class="vc-sp-delta"></em></span></div>
              <div class="vc-sp-bar"><i id="vc-sp-b-grip" style="width:78%"></i></div>
            </div>
            <div class="vc-sp-row">
              <div class="vc-sp-lbl"><span>Drift</span><span class="vc-sp-num"><strong id="vc-sp-v-drift">80</strong><em id="vc-sp-d-drift" class="vc-sp-delta"></em></span></div>
              <div class="vc-sp-bar"><i id="vc-sp-b-drift" style="width:74%"></i></div>
            </div>
            <div class="vc-sp-row">
              <div class="vc-sp-lbl"><span>Nitro</span><span class="vc-sp-num"><strong id="vc-sp-v-boost">102%</strong><em id="vc-sp-d-boost" class="vc-sp-delta"></em></span></div>
              <div class="vc-sp-bar"><i id="vc-sp-b-boost" style="width:70%"></i></div>
            </div>
          </div>
        </aside>

        <div id="vc-interior" class="vc-interior">
          <div id="vc-frame" class="vc-frame">${interiorShotsHtml}</div>
        </div>
        <div id="vc-matCards" class="vc-mat-cards">${matCardsHtml}</div>
      </section>

      <section id="vc-light" class="vc-light">
        ${this._buildHeaderMarkup('light')}
        <div class="vc-summary-scroll">
          <div id="vc-topbox" class="vc-topbox">${topImgsHtml}</div>
          <div id="vc-specs" class="vc-specs">
            <div class="vc-spec-box">
              <div class="vc-spec-label">PRESTAZIONI IN PISTA</div>
              <div class="vc-spec-val vc-spec-stack">
                <span id="vc-sum-perf">324 km/h · Scatto 90</span>
                <span id="vc-sum-perf-sub" class="vc-spec-est">Grip 82 · Drift 80</span>
              </div>
            </div>
            <div class="vc-spec-box">
              <div class="vc-spec-label">MOTORE &amp; AERO</div>
              <div class="vc-spec-val vc-spec-stack">
                <span id="vc-sum-upgrade">V8 Equilibrato GT · GT Carbon Wing</span>
                <span id="vc-sum-upgrade-sub" class="vc-spec-est">680 hp · 340 kg aero</span>
              </div>
            </div>
            <div class="vc-spec-box vc-spec-row">
              <div>
                <div class="vc-spec-label">COLORE</div>
                <div id="vc-sum-colour" class="vc-spec-val">Crimson</div>
              </div>
              <span id="vc-sum-dot" class="vc-sum-dot"></span>
            </div>
            <div class="vc-spec-box vc-spec-row">
              <div>
                <div class="vc-spec-label">RUOTE</div>
                <div id="vc-sum-wheel" class="vc-spec-val">Corsa Y-Spoke</div>
              </div>
              <img id="vc-sum-wthumb" class="vc-sum-wthumb" alt="" />
            </div>
            <div class="vc-spec-box vc-spec-row vc-spec-span2">
              <div>
                <div class="vc-spec-label">INTERNI</div>
                <div id="vc-sum-interior" class="vc-spec-val">Carbon Fibre Racing Buckets</div>
              </div>
              <div id="vc-sum-swatch" class="vc-sum-swatch">
                <span class="vc-sw-l"></span>
                <span class="vc-sw-r"></span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- SUPERBIKE SHOWROOM (HalvenMotos-inspired full-bleed color stage + live 3D turntable) -->
      <section id="vc-bike-stage" class="vc-bike-stage" style="display:none;">
        <div class="vc-bike-radial" id="vc-bike-radial"></div>
        <div class="vc-bike-wordmark" id="vc-bike-wordmark">CALVANICO R1</div>

        <header class="vc-bike-topbar">
          <div class="vc-brand-wrap">
            <button type="button" class="vc-back-lobby" title="Torna alla Lobby">← Lobby</button>
            <span class="vc-brand">CALVANICO MOTOS</span>
            <div class="vc-vehicle-switch" role="tablist" aria-label="Scegli veicolo">
              <button type="button" class="vc-vs-btn" data-vtype="car">🏎️ Auto GT</button>
              <button type="button" class="vc-vs-btn" data-vtype="bike">🏍️ Moto GP</button>
            </div>
          </div>
          <div class="vc-bike-subtabs" id="vc-bike-subtabs">
            <button type="button" class="vc-bs-tab active" data-bstep="paint">Colori</button>
            <button type="button" class="vc-bs-tab" data-bstep="engine">Motore</button>
            <button type="button" class="vc-bs-tab" data-bstep="tires">Ruote</button>
            <button type="button" class="vc-bs-tab" data-bstep="suspension">Grip & Piega</button>
            <button type="button" class="vc-bs-tab" data-bstep="exhaust">Scarico & Nitro</button>
          </div>
          <button type="button" class="vc-bike-save-btn" id="vc-bike-save-btn">
            <span>Salva & Corri in Moto</span> →
          </button>
        </header>

        <div class="vc-bike-center">
          <!-- Always-visible Total Performance Telemetry Dock for Moto GP (matches Auto GT) -->
          <aside id="vc-bike-stats-panel" class="vc-stats-panel vc-bike-stats-panel" aria-label="Prestazioni totali moto">
            <div class="vc-sp-head">
              <span class="vc-sp-kicker">PRESTAZIONI TOTALI MOTO</span>
              <span id="vc-bsp-setup" class="vc-sp-setup">V4 Factory · Slick GP</span>
            </div>
            <div class="vc-sp-grid">
              <div class="vc-sp-row">
                <div class="vc-sp-lbl"><span>Potenza Tot.</span><span class="vc-sp-num"><strong id="vc-bsp-v-hp">218 CV</strong><em id="vc-bsp-d-hp" class="vc-sp-delta"></em></span></div>
                <div class="vc-sp-bar"><i id="vc-bsp-b-hp" style="width:72%"></i></div>
              </div>
              <div class="vc-sp-row">
                <div class="vc-sp-lbl"><span>Velocità Max</span><span class="vc-sp-num"><strong id="vc-bsp-v-speed">329 km/h</strong><em id="vc-bsp-d-speed" class="vc-sp-delta"></em></span></div>
                <div class="vc-sp-bar"><i id="vc-bsp-b-speed" style="width:74%"></i></div>
              </div>
              <div class="vc-sp-row">
                <div class="vc-sp-lbl"><span>Acceleraz.</span><span class="vc-sp-num"><strong id="vc-bsp-v-accel">99</strong><em id="vc-bsp-d-accel" class="vc-sp-delta"></em></span></div>
                <div class="vc-sp-bar"><i id="vc-bsp-b-accel" style="width:76%"></i></div>
              </div>
              <div class="vc-sp-row">
                <div class="vc-sp-lbl"><span>Grip Curva</span><span class="vc-sp-num"><strong id="vc-bsp-v-grip">94%</strong><em id="vc-bsp-d-grip" class="vc-sp-delta"></em></span></div>
                <div class="vc-sp-bar"><i id="vc-bsp-b-grip" style="width:78%"></i></div>
              </div>
              <div class="vc-sp-row">
                <div class="vc-sp-lbl"><span>Piega Max</span><span class="vc-sp-num"><strong id="vc-bsp-v-lean">56°</strong><em id="vc-bsp-d-lean" class="vc-sp-delta"></em></span></div>
                <div class="vc-sp-bar"><i id="vc-bsp-b-lean" style="width:72%"></i></div>
              </div>
              <div class="vc-sp-row">
                <div class="vc-sp-lbl"><span>Nitro</span><span class="vc-sp-num"><strong id="vc-bsp-v-boost">106%</strong><em id="vc-bsp-d-boost" class="vc-sp-delta"></em></span></div>
                <div class="vc-sp-bar"><i id="vc-bsp-b-boost" style="width:70%"></i></div>
              </div>
            </div>
          </aside>

          <button type="button" class="vc-bike-arrow left is-prev" id="vc-bike-prev" title="Colore precedente">‹</button>
          <div class="vc-bike-canvas-wrap" id="vc-bike-canvas-wrap" title="Trascina per ruotare la Superbike 3D"></div>
          <button type="button" class="vc-bike-arrow right is-next" id="vc-bike-next" title="Colore successivo">›</button>

          <aside class="vc-bike-drawer" id="vc-bike-drawer">
            <div class="vc-bd-head">
              <span class="vc-bd-kicker" id="vc-bd-kicker">VERNICIATURA SATINATA</span>
              <strong class="vc-bd-title" id="vc-bd-title">Magenta Satin</strong>
            </div>
            <div class="vc-bd-list" id="vc-bd-list"></div>
          </aside>
        </div>

        <footer class="vc-bike-specbar" id="vc-bike-specbar">
          <div class="vc-bspec-cell vc-bsp-item"><span class="vc-bspec-label vc-bsp-l">POTENZA TOTALE</span><strong class="vc-bspec-val vc-bsp-v" id="vc-bm-hp">218 CV</strong><div class="vc-bspec-bar"><i id="vc-bm-bar-hp" style="width:72%"></i></div></div>
          <div class="vc-bspec-cell vc-bsp-item"><span class="vc-bspec-label vc-bsp-l">VELOCITÀ MAX</span><strong class="vc-bspec-val vc-bsp-v" id="vc-bm-speed">329 km/h</strong><div class="vc-bspec-bar"><i id="vc-bm-bar-speed" style="width:74%"></i></div></div>
          <div class="vc-bspec-cell vc-bsp-item"><span class="vc-bspec-label vc-bsp-l">ACCELERAZIONE</span><strong class="vc-bspec-val vc-bsp-v" id="vc-bm-accel">99 / 120</strong><div class="vc-bspec-bar"><i id="vc-bm-bar-accel" style="width:76%"></i></div></div>
          <div class="vc-bspec-cell vc-bsp-item"><span class="vc-bspec-label vc-bsp-l">GRIP CURVA</span><strong class="vc-bspec-val vc-bsp-v" id="vc-bm-grip">94%</strong><div class="vc-bspec-bar"><i id="vc-bm-bar-grip" style="width:78%"></i></div></div>
          <div class="vc-bspec-cell vc-bsp-item"><span class="vc-bspec-label vc-bsp-l">PIEGA MAX</span><strong class="vc-bspec-val vc-bsp-v" id="vc-bm-lean">56°</strong><div class="vc-bspec-bar"><i id="vc-bm-bar-lean" style="width:72%"></i></div></div>
          <div class="vc-bspec-cell vc-bsp-item"><span class="vc-bspec-label vc-bsp-l">BOOST NITRO</span><strong class="vc-bspec-val vc-bsp-v" id="vc-bm-boost">106%</strong><div class="vc-bspec-bar"><i id="vc-bm-bar-boost" style="width:70%"></i></div></div>
        </footer>
      </section>
    `;

    // Cache DOM refs
    this.elDark = this.root.querySelector('#vc-dark');
    this.elLight = this.root.querySelector('#vc-light');
    this.elBikeStage = this.root.querySelector('#vc-bike-stage');
    this.elWorld = this.root.querySelector('#vc-world');
    this.elLayers = Array.from(this.root.querySelectorAll('.vc-paint-layer'));
    this.elRimbox = this.root.querySelector('#vc-rimbox');
    this.elSlots = Array.from(this.root.querySelectorAll('.vc-slot'));
    this.elTicker = this.root.querySelector('#vc-ticker');
    this.elTrack = this.root.querySelector('#vc-track');
    this.elTkItems = Array.from(this.root.querySelectorAll('.vc-tk'));
    this.elArrow = this.root.querySelector('#vc-arrow');
    this.elWheelCardsWrap = this.root.querySelector('#vc-wheelCards');
    this.elWheelCards = Array.from(this.root.querySelectorAll('.vc-wc'));
    this.elPowerCardsWrap = this.root.querySelector('#vc-powerCards');
    this.elPowerCards = Array.from(this.root.querySelectorAll('[data-power]'));
    this.elAeroCardsWrap = this.root.querySelector('#vc-aeroCards');
    this.elAeroCards = Array.from(this.root.querySelectorAll('[data-aero]'));
    this.elInterior = this.root.querySelector('#vc-interior');
    this.elFrame = this.root.querySelector('#vc-frame');
    this.elShots = Array.from(this.root.querySelectorAll('.vc-shot'));
    this.elMatCardsWrap = this.root.querySelector('#vc-matCards');
    this.elMatCards = Array.from(this.root.querySelectorAll('.vc-mc'));
    this.elTopbox = this.root.querySelector('#vc-topbox');
    this.elTopImgs = Array.from(this.root.querySelectorAll('.vc-top-img'));
    this.elSpecs = this.root.querySelector('#vc-specs');
    this.elStatsPanel = this.root.querySelector('#vc-stats-panel');
    this.elDarkHeader = this.elDark.querySelector('.vc-header.dark');
    this.elLightHeader = this.elLight.querySelector('.vc-header.light');
    this.elDarkPill = this.elDarkHeader.querySelector('.vc-pill');
    this.elLightPill = this.elLightHeader.querySelector('.vc-pill');
  }

  _applyImagesToDOM() {
    this.elLayers.forEach((layer, idx) => {
      const img = layer.querySelector('.vc-side-img');
      if (img && this.assets.sides[idx]) img.src = this.assets.sides[idx];
    });
    this.elSlots.forEach((slot) => {
      slot.querySelectorAll('.vc-rs').forEach((rs, wi) => {
        const rim = rs.querySelector('.vc-rim');
        const cal = rs.querySelector('.vc-cal');
        if (rim && this.assets.rims[wi]) rim.src = this.assets.rims[wi];
        if (cal && this.assets.calipers[wi]) cal.src = this.assets.calipers[wi];
      });
    });
    this.elWheelCards.forEach((card, wi) => {
      const img = card.querySelector('.vc-wc-thumb');
      if (img && this.assets.wheelThumbs[wi]) img.src = this.assets.wheelThumbs[wi];
    });
    this.elShots.forEach((shot, mi) => {
      const img = shot.querySelector('img');
      if (img && this.assets.interiors[mi]) img.src = this.assets.interiors[mi];
    });
    this.elMatCards.forEach((card, mi) => {
      const sw = this.assets.swatches[mi];
      if (sw) {
        card.querySelector('.vc-sw-l').style.backgroundImage = `url("${sw}")`;
        card.querySelector('.vc-sw-r').style.backgroundImage = `url("${sw}")`;
      }
    });
    this.elTopImgs.forEach((img, idx) => {
      if (this.assets.tops[idx]) img.src = this.assets.tops[idx];
    });
  }

  _bindEvents() {
    this.root.querySelectorAll('.vc-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.step;
        if (target && target !== this.step) this._enqueue({ kind: 'step', target });
      });
    });

    this.root.querySelectorAll('.vc-next-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.step === 'finish') {
          this._triggerSaveAndClose();
          return;
        }
        const curIdx = STEP_KEYS.indexOf(this.step);
        const nextStep = STEP_KEYS[Math.min(STEP_KEYS.length - 1, curIdx + 1)];
        this._enqueue({ kind: 'step', target: nextStep });
      });
    });

    this.root.querySelectorAll('.vc-back-lobby').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._triggerSaveAndClose();
      });
    });

    this.root.querySelectorAll('.vc-vs-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const vt = sanitizeVehicleType(btn.dataset.vtype);
        if (vt === this.vehicleType) return;
        this.vehicleType = vt;
        this._syncVehicleSwitchUI();
        if (vt === 'bike') {
          this._initBike3DStage();
          this._renderBikeShowroomUI();
          this._startBikeLoop();
        } else {
          this._stopBikeLoop();
          this.recomputeLayout();
        }
        this._emitChange();
      });
    });

    this.root.querySelectorAll('.vc-bs-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.bikeStep = btn.dataset.bstep || 'paint';
        this.root.querySelectorAll('.vc-bs-tab').forEach((b) => b.classList.toggle('active', b === btn));
        this._renderBikeShowroomUI();
      });
    });

    this.root.querySelector('#vc-bike-prev')?.addEventListener('click', () => this._stepBikePaint(-1));
    this.root.querySelector('#vc-bike-next')?.addEventListener('click', () => this._stepBikePaint(1));
    this.root.querySelector('#vc-bike-save-btn')?.addEventListener('click', () => this._triggerSaveAndClose());

    const bWrap = this.root.querySelector('#vc-bike-canvas-wrap');
    if (bWrap) {
      bWrap.addEventListener('pointerdown', (e) => {
        this._bikeDrag.active = true;
        this._bikeDrag.lastX = e.clientX;
        bWrap.setPointerCapture?.(e.pointerId);
      });
      bWrap.addEventListener('pointermove', (e) => {
        if (!this._bikeDrag.active) return;
        const dx = e.clientX - this._bikeDrag.lastX;
        this._bikeDrag.lastX = e.clientX;
        this._bikeDrag.yaw += dx * 0.009;
        this._bikeDrag.vel = dx * 0.0025;
      });
      const endDrag = () => {
        this._bikeDrag.active = false;
      };
      bWrap.addEventListener('pointerup', endDrag);
      bWrap.addEventListener('pointercancel', endDrag);
    }

    this.elTkItems.forEach((item) => {
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = parseInt(item.dataset.paint, 10);
        if (this.step === 'colours' && idx !== this.paintIdx) {
          this._enqueue({ kind: 'colour', index: idx });
        }
      });
    });

    this.elDark.addEventListener('click', (e) => {
      if (this.step !== 'colours') return;
      if (e.target.closest('header') || e.target.closest('#vc-ticker') || e.target.closest('button')) return;
      const dir = e.clientX < window.innerWidth / 2 ? -1 : 1;
      const next = Math.max(0, Math.min(VANTA_PAINTS.length - 1, this.paintIdx + dir));
      if (next !== this.paintIdx) this._enqueue({ kind: 'colour', index: next });
    });

    this.elDark.addEventListener('pointermove', (e) => {
      if (this.step !== 'colours') return;
      this.arrow.tx = e.clientX + 16;
      this.arrow.ty = e.clientY + 14;
      this.arrow.inside = true;
      this._wakeLoop();
    });
    this.elDark.addEventListener('pointerleave', () => {
      if (this.arrow.inside) {
        this.arrow.inside = false;
        this._wakeLoop();
      }
    });

    this.elWheelCards.forEach((card) => {
      const idx = parseInt(card.dataset.wheel, 10);
      card.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.step === 'wheels' && idx !== this.wheelIdx) {
          this._enqueue({ kind: 'wheel', index: idx });
        }
      });
      card.addEventListener('pointerenter', () => {
        if (this.step === 'wheels') this._renderTotalStatsPanel({ wheel: VANTA_WHEELS[idx]?.id });
      });
      card.addEventListener('pointerleave', () => this._renderTotalStatsPanel(null));
    });

    this.elMatCards.forEach((card) => {
      const idx = parseInt(card.dataset.mat, 10);
      card.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.step === 'interior' && idx !== this.matIdx) {
          this._enqueue({ kind: 'mat', index: idx });
        }
      });
      card.addEventListener('pointerenter', () => {
        if (this.step === 'interior') this._renderTotalStatsPanel({ interior: VANTA_INTERIORS[idx]?.id });
      });
      card.addEventListener('pointerleave', () => this._renderTotalStatsPanel(null));
    });

    this.elPowerCards.forEach((card) => {
      const idx = parseInt(card.dataset.power, 10);
      card.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.step === 'power' && idx !== this.powerIdx) {
          this._enqueue({ kind: 'power', index: idx });
        }
      });
      card.addEventListener('pointerenter', () => {
        if (this.step === 'power') this._renderTotalStatsPanel({ power: VANTA_POWER_TIERS[idx]?.id });
      });
      card.addEventListener('pointerleave', () => this._renderTotalStatsPanel(null));
    });

    this.elAeroCards.forEach((card) => {
      const idx = parseInt(card.dataset.aero, 10);
      card.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.step === 'aero' && idx !== this.aeroIdx) {
          this._enqueue({ kind: 'aero', index: idx });
        }
      });
      card.addEventListener('pointerenter', () => {
        if (this.step === 'aero') this._renderTotalStatsPanel({ aero: VANTA_AERO_KITS[idx]?.id });
      });
      card.addEventListener('pointerleave', () => this._renderTotalStatsPanel(null));
    });

    this.root.addEventListener(
      'touchstart',
      (e) => {
        if (!e.touches.length) return;
        this.touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      },
      { passive: true }
    );
    this.root.addEventListener(
      'touchend',
      (e) => {
        if (!this.touchStart || !e.changedTouches.length) return;
        const dx = e.changedTouches[0].clientX - this.touchStart.x;
        const dy = e.changedTouches[0].clientY - this.touchStart.y;
        this.touchStart = null;
        if (this.step === 'finish' && window.innerWidth <= 1100) return;
        if (Math.abs(dy) >= 50 && Math.abs(dy) > Math.abs(dx) * 1.2) {
          this._enqueue({ kind: 'scroll', dir: dy < 0 ? 1 : -1 });
        }
      },
      { passive: true }
    );
  }

  _onWheel(e) {
    if (!this.isOpen) return;
    // Let scrollable engine/wheel card lists scroll naturally with the mouse wheel!
    const scrollable = e.target?.closest?.('.vc-wheel-cards, .vc-side-cards, .vc-summary-scroll');
    if (scrollable && scrollable.scrollHeight > scrollable.clientHeight + 4) {
      return;
    }
    if (this.step === 'finish' && window.innerWidth <= 1100) return;
    e.preventDefault();
    const now = performance.now();
    const dy = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (Math.abs(dy) < 2) return;
    const dir = dy > 0 ? 1 : -1;
    const absD = Math.abs(dy);
    const g = this.wheelGesture;

    const isNewGesture =
      now - g.lastTime > 160 ||
      dir !== g.lastDir ||
      (absD >= 12 && absD > g.lastDelta * 1.6 && now - g.startedAt >= 200);

    g.lastTime = now;
    g.lastDelta = absD;
    g.lastDir = dir;

    if (isNewGesture) {
      g.startedAt = now;
      this._enqueue({ kind: 'scroll', dir });
    }
  }

  _onKeyDown(e) {
    if (!this.isOpen) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      this._triggerSaveAndClose();
      return;
    }
    if (this.vehicleType === 'bike') {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this._stepBikePaint(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        this._stepBikePaint(1);
      }
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') {
      e.preventDefault();
      this._enqueue({ kind: 'scroll', dir: 1 });
    } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
      e.preventDefault();
      this._enqueue({ kind: 'scroll', dir: -1 });
    } else if (this.step === 'colours' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      const dir = e.key === 'ArrowRight' ? 1 : -1;
      const next = Math.max(0, Math.min(VANTA_PAINTS.length - 1, this.paintIdx + dir));
      if (next !== this.paintIdx) this._enqueue({ kind: 'colour', index: next });
    }
  }

  _enqueue(req) {
    if (this.busy) {
      this.queuedReq = req;
      return;
    }
    this._runRequest(req);
  }

  _finishRequest() {
    this.busy = false;
    if (this.queuedReq) {
      const next = this.queuedReq;
      this.queuedReq = null;
      this._runRequest(next);
    }
  }

  _runRequest(req) {
    if (req.kind === 'scroll') {
      const now = performance.now();
      if (now - this.lastScrollStepAt < 380) return;
      this.lastScrollStepAt = now;
      const d = req.dir;
      if (this.step === 'colours') {
        const next = Math.max(0, Math.min(VANTA_PAINTS.length - 1, this.paintIdx + d));
        if (next !== this.paintIdx) return this._runRequest({ kind: 'colour', index: next });
      } else if (this.step === 'wheels') {
        const next = Math.max(0, Math.min(VANTA_WHEELS.length - 1, this.wheelIdx + d));
        if (next !== this.wheelIdx) return this._runRequest({ kind: 'wheel', index: next });
      } else if (this.step === 'interior') {
        const next = Math.max(0, Math.min(VANTA_INTERIORS.length - 1, this.matIdx + d));
        if (next !== this.matIdx) return this._runRequest({ kind: 'mat', index: next });
      } else if (this.step === 'power') {
        const next = Math.max(0, Math.min(VANTA_POWER_TIERS.length - 1, this.powerIdx + d));
        if (next !== this.powerIdx) return this._runRequest({ kind: 'power', index: next });
      } else if (this.step === 'aero') {
        const next = Math.max(0, Math.min(VANTA_AERO_KITS.length - 1, this.aeroIdx + d));
        if (next !== this.aeroIdx) return this._runRequest({ kind: 'aero', index: next });
      }
      return;
    }

    if (req.kind === 'colour') {
      this._transitionColour(req.index);
    } else if (req.kind === 'wheel') {
      this._transitionWheel(req.index);
    } else if (req.kind === 'mat') {
      this._transitionMaterial(req.index);
    } else if (req.kind === 'power') {
      this.powerIdx = req.index;
      this._syncPowerAeroCards();
      this._emitChange();
    } else if (req.kind === 'aero') {
      this.aeroIdx = req.index;
      this._syncPowerAeroCards();
      this._emitChange();
    } else if (req.kind === 'step') {
      this._transitionStep(req.target);
    }
  }

  _addTween(delaySec, durationSec, easeFn, onUpdate, onComplete) {
    const start = performance.now() + delaySec * 1000;
    const tw = {
      start,
      dur: Math.max(1, durationSec * 1000),
      ease: easeFn || ((t) => t),
      onUpdate,
      onComplete,
      done: false,
    };
    this.tweens.push(tw);
    this._wakeLoop();
    return tw;
  }

  // On-demand rAF loop: uses 0% CPU when no tween or cursor animation is active!
  _wakeLoop() {
    if (!this.isOpen || this._rafId) return;
    const tick = (now) => {
      this._rafId = null;
      if (!this.isOpen) return;

      for (let i = this.tweens.length - 1; i >= 0; i--) {
        const tw = this.tweens[i];
        if (now < tw.start) continue;
        const raw = Math.min(1, (now - tw.start) / tw.dur);
        const eased = tw.ease(raw);
        if (tw.onUpdate) tw.onUpdate(eased, raw);
        if (raw >= 1) {
          tw.done = true;
          this.tweens.splice(i, 1);
          if (tw.onComplete) tw.onComplete();
        }
      }

      // Arrow cursor follow (Colours step only, desktop only)
      let arrowMoving = false;
      const isMob = window.innerWidth <= 600;
      const showArrow = this.step === 'colours' && !isMob && this.arrow.inside;
      const targetVis = showArrow ? 1 : 0;
      const targetRot = this.arrow.tx - 16 < window.innerWidth / 2 ? 180 : 0;

      const dx = this.arrow.tx - this.arrow.x;
      const dy = this.arrow.ty - this.arrow.y;
      const dr = targetRot - this.arrow.rot;
      const dv = targetVis - this.arrow.vis;

      if (Math.abs(dx) > 0.4 || Math.abs(dy) > 0.4 || Math.abs(dr) > 0.5 || Math.abs(dv) > 0.01) {
        this.arrow.x += dx * 0.28;
        this.arrow.y += dy * 0.28;
        this.arrow.rot += dr * 0.24;
        this.arrow.vis += dv * 0.2;
        arrowMoving = true;
      } else {
        this.arrow.x = this.arrow.tx;
        this.arrow.y = this.arrow.ty;
        this.arrow.rot = targetRot;
        this.arrow.vis = targetVis;
      }

      if (this.elArrow) {
        const op = this.arrow.vis * this.arrow.ghost;
        this.elArrow.style.opacity = op > 0.01 ? op.toFixed(3) : '0';
        if (op > 0.01) {
          this.elArrow.style.transform = `translate3d(${this.arrow.x.toFixed(1)}px, ${this.arrow.y.toFixed(1)}px, 0) translate(-50%,-50%) rotate(${this.arrow.rot.toFixed(1)}deg)`;
        }
      }

      if (this.tweens.length > 0 || arrowMoving) {
        this._rafId = requestAnimationFrame(tick);
      }
    };
    this._rafId = requestAnimationFrame(tick);
  }

  recomputeLayout() {
    const vw = window.innerWidth || 1440;
    const vh = window.innerHeight || 900;
    const mob = vw <= 600;
    const tab = vw <= 1100;
    const hdrRect = this.elDarkHeader.getBoundingClientRect();
    const hdr = Math.max(76, hdrRect.bottom || 100);

    const avail = mob ? 0.36 * vh : tab ? 0.34 * vh : 0.42 * vh;
    const rawCarW = mob ? 0.94 * vw : tab ? 0.8 * vw : 0.54 * vw;
    const carW = Math.min(rawCarW, (avail * 3296) / 961);
    const k = carW / 3296;
    const boxW = 3840 * k;
    const boxH = 2160 * k;
    const cy = mob ? hdr + 0.38 * (vh - hdr) : tab ? hdr + 0.42 * (vh - hdr) : 0.46 * vh;
    const boxLeft = vw / 2 - 1878 * k;
    const boxTop = cy - 1104 * k;

    const oy = boxTop + 1601 * k;
    const hubX = boxLeft + 2920 * k;
    const hubY = boxTop + 1333 * k;
    const targetHubX = tab ? 0.5 * vw : 0.34 * vw;
    const ox = (2.23 * hubX - targetHubX) / 1.23;

    this.layout = { vw, vh, mob, tab, hdr, carW, k, boxW, boxH, cy, boxLeft, boxTop, oy, ox, hubX, hubY };

    this.root.querySelectorAll('.vc-carbox').forEach((box) => {
      box.style.width = `${boxW}px`;
      box.style.height = `${boxH}px`;
      box.style.left = `${boxLeft}px`;
      box.style.top = `${boxTop}px`;
    });

    const discR = (220 * 340) / 322;
    const slotW = ((2 * discR) / 3840) * 100;
    const slotH = ((2 * discR) / 2160) * 100;
    const rearSlot = this.elSlots[0];
    const frontSlot = this.elSlots[1];
    if (rearSlot && frontSlot) {
      rearSlot.style.width = `${slotW}%`;
      rearSlot.style.height = `${slotH}%`;
      rearSlot.style.left = `${((903 - discR) / 3840) * 100}%`;
      rearSlot.style.top = `${((1333 - discR) / 2160) * 100}%`;

      frontSlot.style.width = `${slotW}%`;
      frontSlot.style.height = `${slotH}%`;
      frontSlot.style.left = `${((2920 - discR) / 3840) * 100}%`;
      frontSlot.style.top = `${((1333 - discR) / 2160) * 100}%`;
    }

    let tkTop = mob
      ? oy + 54
      : tab
        ? oy + 62
        : vh * 0.57 + Math.max(0, oy - 0.57 * vh) + 36;
    tkTop = Math.min(tkTop, mob ? vh - 108 : vh - 126);
    this.elTicker.style.top = `${tkTop}px`;
    this._renderTickerPos();

    if (!tab) {
      const wTop = Math.max(hdr + 10, 108);
      this.elWheelCardsWrap.style.top = `${wTop}px`;
      this.elPowerCardsWrap.style.top = `${wTop}px`;
      this.elAeroCardsWrap.style.top = `${Math.max(hdr + 30, 0.5 * vh - 190)}px`;
    } else {
      this.elWheelCardsWrap.style.top = '';
      this.elPowerCardsWrap.style.top = '';
      this.elAeroCardsWrap.style.top = '';
    }

    if (this.elStatsPanel) {
      this.elStatsPanel.style.top = `${Math.round(hdr + 6)}px`;
    }

    this._layoutSummary(0);
    this._applyCamera();
    this._positionPills(STEP_KEYS.indexOf(this.step), true);
  }

  _layoutSummary(slidePx = 0) {
    const { vw, vh, mob, tab, hdr } = this.layout;
    if (!vw) return;
    const sumCarW = mob ? 0.86 * vw : tab ? Math.min(0.7 * vw, vh - hdr) : 0.41 * vw;
    const topImgW = sumCarW / ((2476 - 208) / 2688);
    const topImgH = (topImgW * 1131) / 2000;

    if (!tab) {
      const cx = 0.305 * vw;
      const cy = 0.56 * vh;
      this.elTopbox.style.position = 'absolute';
      this.elTopbox.style.width = `${topImgW}px`;
      this.elTopbox.style.height = `${topImgH}px`;
      this.elTopbox.style.left = `${cx - topImgW / 2 - slidePx}px`;
      this.elTopbox.style.top = `${cy - topImgH / 2}px`;

      this.elSpecs.style.position = 'absolute';
      this.elSpecs.style.width = `${0.37 * vw}px`;
      this.elSpecs.style.right = `${0.038 * vw}px`;
      this.elSpecs.style.top = `${0.56 * vh}px`;
      this.elSpecs.style.transform = 'translateY(-50%)';
    } else {
      const cy = hdr + (mob ? 0.2 : 0.24) * (vh - hdr) + 10;
      this.elTopbox.style.position = 'relative';
      this.elTopbox.style.width = `${topImgW}px`;
      this.elTopbox.style.height = `${topImgH}px`;
      this.elTopbox.style.left = `${-slidePx}px`;
      this.elTopbox.style.top = '0px';
      this.elTopbox.style.margin = `${Math.max(12, cy - hdr - topImgH / 2)}px auto 22px`;

      this.elSpecs.style.position = 'relative';
      this.elSpecs.style.width = mob ? 'calc(100% - 32px)' : 'min(640px, calc(100% - 56px))';
      this.elSpecs.style.right = 'auto';
      this.elSpecs.style.top = 'auto';
      this.elSpecs.style.transform = 'none';
      this.elSpecs.style.margin = '0 auto 36px';
    }
  }

  _applyCamera() {
    const { ox, oy } = this.layout;
    if (ox == null) return;
    const s = 1 + 1.23 * this.zoom + this.push;
    this.elWorld.style.transform = `translate3d(${ox}px, ${oy}px, 0) scale(${s}) translate3d(${-ox}px, ${-oy}px, 0)`;
  }

  _renderTickerPos() {
    const { vw, mob } = this.layout;
    const spacing = mob ? 130 : 242;
    this.elTkItems.forEach((item, i) => {
      item.style.left = `${i * spacing}px`;
      const d = Math.min(1, Math.abs(i - this.tickerPos));
      const op = 1 - d * 0.62;
      const sc = 1 - d * 0.14;
      item.style.opacity = op.toFixed(3);
      item.style.transform = `scale(${sc.toFixed(3)})`;
      const nameEl = item.querySelector('.vc-tk-name');
      if (nameEl) nameEl.style.color = d < 0.35 ? '#ffffff' : '#a89c9c';
    });
    const tx = (vw || 1440) / 2 - this.tickerPos * spacing;
    this.elTrack.style.transform = `translate3d(${tx.toFixed(1)}px, 0, 0)`;
  }

  _positionPills(tabIdx, instant = false) {
    const idx = Math.max(0, Math.min(STEP_KEYS.length - 1, tabIdx));
    const apply = (header, pill) => {
      const tabs = Array.from(header.querySelectorAll('.vc-tab'));
      tabs.forEach((t, i) => t.classList.toggle('active', i === idx));
      const targetTab = tabs[idx];
      if (!targetTab || !pill) return;
      const left = targetTab.offsetLeft;
      const width = targetTab.offsetWidth;
      if (instant) {
        pill.style.left = `${left}px`;
        pill.style.width = `${width}px`;
        pill._left = left;
        pill._width = width;
      } else {
        const startL = pill._left ?? left;
        const startW = pill._width ?? width;
        this._addTween(0, 0.34, outCubic, (e) => {
          const curL = startL + (left - startL) * e;
          const curW = startW + (width - startW) * e;
          pill.style.left = `${curL}px`;
          pill.style.width = `${curW}px`;
          pill._left = curL;
          pill._width = curW;
        });
      }
    };
    apply(this.elDarkHeader, this.elDarkPill);
    apply(this.elLightHeader, this.elLightPill);
  }

  _updateLiveStatsAndSummary() {
    const stats = computeCarStats(this.getConfig());
    const accVal = Math.round(stats.accel * 10);
    const gripVal = Math.round(stats.grip * 100);
    const driftVal = Math.round(stats.drift * 100);

    // Update header live stats strip (no prices!)
    this.root.querySelectorAll('[data-stat="speed"]').forEach((el) => {
      el.textContent = `${stats.topSpeedKmh}`;
    });
    this.root.querySelectorAll('[data-stat="accel"]').forEach((el) => {
      el.textContent = `${accVal}`;
    });
    this.root.querySelectorAll('[data-stat="grip"]').forEach((el) => {
      el.textContent = `${gripVal}`;
    });
    this.root.querySelectorAll('[data-stat="drift"]').forEach((el) => {
      el.textContent = `${driftVal}`;
    });

    // Update summary specs
    const sumPerf = this.root.querySelector('#vc-sum-perf');
    const sumPerfSub = this.root.querySelector('#vc-sum-perf-sub');
    const sumUp = this.root.querySelector('#vc-sum-upgrade');
    const sumUpSub = this.root.querySelector('#vc-sum-upgrade-sub');
    const sumCol = this.root.querySelector('#vc-sum-colour');
    const sumDot = this.root.querySelector('#vc-sum-dot');
    const sumWh = this.root.querySelector('#vc-sum-wheel');
    const sumWt = this.root.querySelector('#vc-sum-wthumb');
    const sumInt = this.root.querySelector('#vc-sum-interior');
    const sumSw = this.root.querySelector('#vc-sum-swatch');

    if (sumPerf) sumPerf.textContent = `${stats.topSpeedKmh} km/h · Scatto ${accVal}`;
    if (sumPerfSub) sumPerfSub.textContent = `Grip ${gripVal} · Drift ${driftVal} · Boost ${Math.round(stats.boostMult * 100)}%`;
    if (sumUp) sumUp.textContent = `${stats.powerObj.name} · ${stats.aeroObj.name}`;
    if (sumUpSub) sumUpSub.textContent = `${stats.powerObj.proCon} · ${stats.downforceKg} kg aero`;
    if (sumCol) sumCol.textContent = stats.paintObj.name;
    if (sumDot) sumDot.style.background = stats.paintObj.dot;
    if (sumWh) sumWh.textContent = `${stats.wheelObj.name} (${stats.wheelObj.proCon})`;
    if (sumWt && this.assets.wheelThumbs[this.wheelIdx]) sumWt.src = this.assets.wheelThumbs[this.wheelIdx];
    if (sumInt) sumInt.textContent = stats.intObj.fullName;
    if (sumSw && this.assets.swatches[this.matIdx]) {
      sumSw.querySelector('.vc-sw-l').style.backgroundImage = `url("${this.assets.swatches[this.matIdx]}")`;
      sumSw.querySelector('.vc-sw-r').style.backgroundImage = `url("${this.assets.swatches[this.matIdx]}")`;
    }
    this.elTopImgs.forEach((img, idx) => {
      img.style.opacity = idx === this.paintIdx ? '1' : '0';
    });
    this._renderTotalStatsPanel(null);
  }

  _renderTotalStatsPanel(previewOverride) {
    const baseCfg = this.getConfig();
    const base = computeCarStats(baseCfg);
    const preview = previewOverride ? computeCarStats({ ...baseCfg, ...previewOverride }) : base;

    const setupEl = this.root.querySelector('#vc-sp-setup');
    if (setupEl) {
      setupEl.textContent = `${preview.powerObj.name} · ${preview.wheelObj.name}`;
    }

    const rows = [
      {
        key: 'speed',
        cur: base.topSpeedKmh,
        nxt: preview.topSpeedKmh,
        txt: `${preview.topSpeedKmh} km/h`,
        pct: Math.max(12, Math.min(100, Math.round(((preview.topSpeedKmh - 260) / 135) * 100))),
      },
      {
        key: 'accel',
        cur: Math.round(base.accel * 10),
        nxt: Math.round(preview.accel * 10),
        txt: String(Math.round(preview.accel * 10)),
        pct: Math.max(12, Math.min(100, Math.round(((preview.accelMult - 0.78) / 0.52) * 100))),
      },
      {
        key: 'grip',
        cur: Math.round(base.grip * 100),
        nxt: Math.round(preview.grip * 100),
        txt: String(Math.round(preview.grip * 100)),
        pct: Math.max(12, Math.min(100, Math.round(((preview.gripMult - 0.8) / 0.55) * 100))),
      },
      {
        key: 'drift',
        cur: Math.round(base.drift * 100),
        nxt: Math.round(preview.drift * 100),
        txt: String(Math.round(preview.drift * 100)),
        pct: Math.max(12, Math.min(100, Math.round(((preview.driftMult - 0.82) / 0.52) * 100))),
      },
      {
        key: 'boost',
        cur: Math.round(base.boostMult * 100),
        nxt: Math.round(preview.boostMult * 100),
        txt: `${Math.round(preview.boostMult * 100)}%`,
        pct: Math.max(12, Math.min(100, Math.round(((preview.boostMult - 0.84) / 0.46) * 100))),
      },
    ];

    for (const r of rows) {
      const vEl = this.root.querySelector(`#vc-sp-v-${r.key}`);
      const dEl = this.root.querySelector(`#vc-sp-d-${r.key}`);
      const bEl = this.root.querySelector(`#vc-sp-b-${r.key}`);
      if (vEl) vEl.textContent = r.txt;
      if (bEl) bEl.style.width = `${r.pct}%`;
      if (dEl) {
        const diff = r.nxt - r.cur;
        if (diff > 0) {
          dEl.textContent = `+${diff}`;
          dEl.className = 'vc-sp-delta pos';
        } else if (diff < 0) {
          dEl.textContent = `${diff}`;
          dEl.className = 'vc-sp-delta neg';
        } else {
          dEl.textContent = '';
          dEl.className = 'vc-sp-delta';
        }
      }
    }
  }

  _syncPowerAeroCards() {
    this.elPowerCards.forEach((c, idx) => c.classList.toggle('selected', idx === this.powerIdx));
    this.elAeroCards.forEach((c, idx) => c.classList.toggle('selected', idx === this.aeroIdx));
  }

  _syncAllSelectionsImmediate() {
    this.elLayers.forEach((layer, idx) => {
      layer.style.display = idx === this.paintIdx ? 'block' : 'none';
      layer.style.zIndex = idx === this.paintIdx ? '2' : '1';
      layer.style.opacity = idx === this.paintIdx ? '1' : '0';
    });
    this.elSlots.forEach((slot) => {
      slot.querySelectorAll('.vc-rs').forEach((rs, wi) => {
        rs.style.opacity = wi === this.wheelIdx ? '1' : '0';
        const rim = rs.querySelector('.vc-rim');
        if (rim) rim.style.transform = 'rotate(0deg)';
      });
    });
    this.elWheelCards.forEach((c, wi) => c.classList.toggle('selected', wi === this.wheelIdx));
    this.elMatCards.forEach((c, mi) => c.classList.toggle('selected', mi === this.matIdx));
    this._syncPowerAeroCards();

    this.elShots.forEach((s, mi) => {
      s.style.display = mi === this.matIdx ? 'block' : 'none';
      s.style.zIndex = mi === this.matIdx ? '2' : '1';
      s.style.opacity = mi === this.matIdx ? '1' : '0';
      s.style.transform = 'scale(1)';
      s.style.transformOrigin = '50% 50%';
    });
    this._updateLiveStatsAndSummary();
  }

  _applyStepInstant(stepName) {
    this.step = stepName;
    this.zoom = stepName === 'wheels' || stepName === 'interior' ? 1 : 0;
    this.push = stepName === 'interior' ? 0.2 : 0;
    this._applyCamera();

    this.elTicker.style.opacity = stepName === 'colours' ? '1' : '0';
    this.elTicker.style.pointerEvents = stepName === 'colours' ? 'auto' : 'none';

    this.elWheelCardsWrap.style.pointerEvents = stepName === 'wheels' ? 'auto' : 'none';
    this.elWheelCards.forEach((c) => {
      c.style.opacity = stepName === 'wheels' ? '1' : '0';
      c.style.pointerEvents = stepName === 'wheels' ? 'auto' : 'none';
    });
    this.elPowerCardsWrap.style.opacity = stepName === 'power' ? '1' : '0';
    this.elPowerCardsWrap.style.pointerEvents = stepName === 'power' ? 'auto' : 'none';
    this.elAeroCardsWrap.style.opacity = stepName === 'aero' ? '1' : '0';
    this.elAeroCardsWrap.style.pointerEvents = stepName === 'aero' ? 'auto' : 'none';

    if (stepName === 'interior') {
      this.elInterior.style.clipPath = 'none';
      this.elInterior.style.opacity = '1';
      this.elFrame.style.transform = 'scale(1)';
    } else {
      this.elInterior.style.clipPath = 'none';
      this.elInterior.style.opacity = '0';
    }

    this.elMatCardsWrap.style.pointerEvents = stepName === 'interior' ? 'auto' : 'none';
    this.elMatCards.forEach((c) => {
      c.style.opacity = stepName === 'interior' ? '1' : '0';
      c.style.pointerEvents = stepName === 'interior' ? 'auto' : 'none';
    });

    if (stepName === 'finish') {
      this._updateLiveStatsAndSummary();
      this.elLight.style.clipPath = 'inset(0 0 0 0%)';
      this.elLight.style.pointerEvents = 'auto';
    } else {
      this.elLight.style.clipPath = 'inset(0 0 0 100%)';
      this.elLight.style.pointerEvents = 'none';
    }

    if (stepName !== 'colours' && this.elArrow) {
      this.arrow.inside = false;
      this.arrow.vis = 0;
      this.elArrow.style.opacity = '0';
    }

    this._positionPills(STEP_KEYS.indexOf(stepName), true);
  }

  // =========================================================
  // SNAPPY, GPU-CHEAP TRANSITIONS (ZERO BLUR / ZERO LAG!)
  // =========================================================
  _transitionColour(nextIdx) {
    this.busy = true;
    const prevIdx = this.paintIdx;
    this.paintIdx = nextIdx;
    this._emitChange();

    const prevLayer = this.elLayers[prevIdx];
    const nextLayer = this.elLayers[nextIdx];
    const startPos = this.tickerPos;

    nextLayer.style.display = 'block';
    nextLayer.style.zIndex = '3';
    nextLayer.style.opacity = '0';
    prevLayer.style.zIndex = '2';

    this._addTween(0, 0.36, tickerEase, (e) => {
      this.tickerPos = startPos + (nextIdx - startPos) * e;
      this._renderTickerPos();
      nextLayer.style.opacity = e.toFixed(3);
    }, () => {
      nextLayer.style.opacity = '1';
      nextLayer.style.zIndex = '2';
      prevLayer.style.display = 'none';
      prevLayer.style.opacity = '0';
      prevLayer.style.zIndex = '1';
      this._finishRequest();
    });
  }

  _startWheelLandingSpin(wi) {
    const rims = this.elSlots.map((s) => s.querySelector(`.vc-rs[data-wheel="${wi}"] .vc-rim`));
    this._addTween(0, 1.15, outCubic, (e) => {
      const deg = -165 * e;
      this.wheelAngles[wi] = deg;
      rims.forEach((r) => {
        if (r) r.style.transform = `rotate(${deg.toFixed(1)}deg)`;
      });
    });
  }

  _transitionWheel(nextIdx) {
    this.busy = true;
    const prevIdx = this.wheelIdx;
    this.wheelIdx = nextIdx;
    this.elWheelCards.forEach((c, i) => c.classList.toggle('selected', i === nextIdx));
    this._emitChange();

    const oldStacks = this.elSlots.map((s) => s.querySelector(`.vc-rs[data-wheel="${prevIdx}"]`));
    const newStacks = this.elSlots.map((s) => s.querySelector(`.vc-rs[data-wheel="${nextIdx}"]`));
    const startAngle = this.wheelAngles[prevIdx] || 0;

    // Fast pure-GPU transform + opacity swap (no filter:blur!)
    this._addTween(0, 0.26, outCubic, (e) => {
      const oldAng = startAngle - 110 * e;
      const newAng = 140 * (1 - e);
      const oldOp = Math.max(0, 1 - e * 1.4);
      const newOp = Math.min(1, e * 1.35);
      oldStacks.forEach((st) => {
        if (!st) return;
        st.style.opacity = oldOp.toFixed(3);
        const rim = st.querySelector('.vc-rim');
        if (rim) rim.style.transform = `rotate(${oldAng.toFixed(1)}deg)`;
      });
      newStacks.forEach((st) => {
        if (!st) return;
        st.style.opacity = newOp.toFixed(3);
        const rim = st.querySelector('.vc-rim');
        if (rim) rim.style.transform = `rotate(${newAng.toFixed(1)}deg)`;
      });
    }, () => {
      this.wheelAngles[nextIdx] = 0;
      oldStacks.forEach((st) => {
        if (!st) return;
        st.style.opacity = '0';
        const rim = st.querySelector('.vc-rim');
        if (rim) rim.style.transform = 'rotate(0deg)';
      });
      newStacks.forEach((st) => {
        if (!st) return;
        st.style.opacity = '1';
        const rim = st.querySelector('.vc-rim');
        if (rim) rim.style.transform = 'rotate(0deg)';
      });
      this._finishRequest();
    });
  }

  _transitionMaterial(nextIdx) {
    this.busy = true;
    const prevIdx = this.matIdx;
    this.matIdx = nextIdx;
    this.elMatCards.forEach((c, i) => c.classList.toggle('selected', i === nextIdx));
    this._emitChange();

    const prevShot = this.elShots[prevIdx];
    const nextShot = this.elShots[nextIdx];
    this.matFramingIdx = this.matFramingIdx === 1 ? 2 : 1;
    const framing = MAT_FRAMINGS[this.matFramingIdx];

    nextShot.style.transformOrigin = `${framing.ox}% ${framing.oy}%`;
    nextShot.style.transform = `scale(${framing.scale})`;
    nextShot.style.display = 'block';
    nextShot.style.zIndex = '3';
    nextShot.style.opacity = '0';
    prevShot.style.zIndex = '2';

    this._addTween(0, 0.36, outCubic, (e) => {
      nextShot.style.opacity = e.toFixed(3);
    }, () => {
      nextShot.style.opacity = '1';
      nextShot.style.zIndex = '2';
      prevShot.style.display = 'none';
      prevShot.style.opacity = '0';
      prevShot.style.zIndex = '1';
      this._finishRequest();
    });
  }

  _transitionStep(target) {
    const from = this.step;
    if (from === target) return;
    this.busy = true;

    const { vw, tab } = this.layout;
    const slide = tab ? 0.1 * vw : 0.16 * vw;

    if (target !== 'colours' && this.elArrow) {
      this.arrow.inside = false;
      this.arrow.vis = 0;
      this.elArrow.style.opacity = '0';
    }

    // 1. TO FINISH
    if (target === 'finish') {
      this._updateLiveStatsAndSummary();
      this._positionPills(STEP_KEYS.indexOf('finish'), false);
      this.elLight.style.pointerEvents = 'auto';

      this._addTween(0, 0.52, wipeEase, (e) => {
        const leftPct = (1 - e) * 100;
        this.elLight.style.clipPath = `inset(0 0 0 ${leftPct.toFixed(1)}%)`;
        this._layoutSummary((1 - e) * slide);
      }, () => {
        this.step = 'finish';
        this.elLight.style.clipPath = 'inset(0 0 0 0%)';
        this._layoutSummary(0);
        this._finishRequest();
      });
      return;
    }

    // 2. BACK FROM FINISH
    if (from === 'finish') {
      this._applyStepInstant(target);
      this.elLight.style.clipPath = 'inset(0 0% 0 0)';
      this.elLight.style.pointerEvents = 'none';
      this._positionPills(STEP_KEYS.indexOf(target), false);

      this._addTween(0, 0.48, wipeEase, (e) => {
        this.elLight.style.clipPath = `inset(0 ${(e * 100).toFixed(1)}% 0 0)`;
      }, () => {
        this.elLight.style.clipPath = 'inset(0 0 0 100%)';
        this.step = target;
        this._finishRequest();
      });
      return;
    }

    // 3. UNIFIED FAST DARK-TO-DARK TRANSITION (handles all 6 tabs smoothly!)
    this._positionPills(STEP_KEYS.indexOf(target), false);
    const startZoom = this.zoom;
    const endZoom = target === 'wheels' || target === 'interior' ? 1 : 0;
    const startPush = this.push;
    const endPush = target === 'interior' ? 0.2 : 0;

    this.elTicker.style.pointerEvents = 'none';
    this.elPowerCardsWrap.style.pointerEvents = 'none';
    this.elAeroCardsWrap.style.pointerEvents = 'none';
    this.elWheelCardsWrap.style.pointerEvents = 'none';
    this.elWheelCards.forEach((c) => {
      c.style.pointerEvents = 'none';
    });
    this.elMatCardsWrap.style.pointerEvents = 'none';

    if (from === 'interior') {
      this._addTween(0, 0.24, outCubic, (e) => {
        const inv = (1 - e).toFixed(3);
        this.elInterior.style.opacity = inv;
        this.elMatCards.forEach((c) => {
          c.style.opacity = inv;
        });
      });
    } else if (from === 'colours') {
      this._addTween(0, 0.22, outCubic, (e) => {
        this.elTicker.style.opacity = (1 - e).toFixed(3);
      });
    } else if (from === 'wheels') {
      this._addTween(0, 0.22, outCubic, (e) => {
        const inv = (1 - e).toFixed(3);
        this.elWheelCards.forEach((c) => {
          c.style.opacity = inv;
        });
      });
    } else if (from === 'power') {
      this._addTween(0, 0.2, outCubic, (e) => {
        this.elPowerCardsWrap.style.opacity = (1 - e).toFixed(3);
      });
    } else if (from === 'aero') {
      this._addTween(0, 0.2, outCubic, (e) => {
        this.elAeroCardsWrap.style.opacity = (1 - e).toFixed(3);
      });
    }

    if (Math.abs(endZoom - startZoom) > 0.001 || Math.abs(endPush - startPush) > 0.001) {
      this._addTween(0.05, 0.45, inOutQuart, (e) => {
        this.zoom = startZoom + (endZoom - startZoom) * e;
        this.push = startPush + (endPush - startPush) * e;
        this._applyCamera();
      });
    }

    if (target === 'colours') {
      this._addTween(0.22, 0.26, outCubic, (e) => {
        this.elTicker.style.opacity = e.toFixed(3);
      }, () => {
        this.elTicker.style.pointerEvents = 'auto';
        this.step = 'colours';
        this._finishRequest();
      });
    } else if (target === 'power') {
      this._addTween(0.18, 0.26, outCubic, (e) => {
        this.elPowerCardsWrap.style.opacity = e.toFixed(3);
      }, () => {
        this.elPowerCardsWrap.style.pointerEvents = 'auto';
        this.step = 'power';
        this._finishRequest();
      });
    } else if (target === 'aero') {
      this._addTween(0.18, 0.26, outCubic, (e) => {
        this.elAeroCardsWrap.style.opacity = e.toFixed(3);
      }, () => {
        this.elAeroCardsWrap.style.pointerEvents = 'auto';
        this.step = 'aero';
        this._finishRequest();
      });
    } else if (target === 'wheels') {
      this.elWheelCardsWrap.style.pointerEvents = 'auto';
      this.elWheelCards.forEach((c, i) => {
        c.style.pointerEvents = 'auto';
        this._addTween(0.18 + i * 0.032, 0.26, outCubic, (e) => {
          c.style.opacity = e.toFixed(3);
        });
      });
      this._addTween(0.46, 0.01, (t) => t, null, () => {
        this._startWheelLandingSpin(this.wheelIdx);
        this.step = 'wheels';
        this._finishRequest();
      });
    } else if (target === 'interior') {
      this.elShots.forEach((s, mi) => {
        s.style.display = mi === this.matIdx ? 'block' : 'none';
        s.style.opacity = mi === this.matIdx ? '1' : '0';
        s.style.transformOrigin = '50% 50%';
        s.style.transform = 'scale(1)';
      });
      this.elInterior.style.clipPath = 'none';
      this.elFrame.style.transform = 'scale(1)';
      this._addTween(0.2, 0.3, outCubic, (e) => {
        const op = e.toFixed(3);
        this.elInterior.style.opacity = op;
        this.elMatCards.forEach((c) => {
          c.style.opacity = op;
        });
      }, () => {
        this.elMatCardsWrap.style.pointerEvents = 'auto';
        this.elMatCards.forEach((c) => {
          c.style.pointerEvents = 'auto';
        });
        this.step = 'interior';
        this._finishRequest();
      });
    }
  }

  // =========================================================
  // HALVENMOTOS-INSPIRED 3D SUPERBIKE SHOWROOM METHODS
  // =========================================================
  _syncVehicleSwitchUI() {
    const isBike = this.vehicleType === 'bike';
    this.root.querySelectorAll('.vc-vs-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.vtype === this.vehicleType);
    });
    if (this.elDark) this.elDark.style.display = isBike ? 'none' : 'block';
    if (this.elLight) this.elLight.style.display = isBike ? 'none' : 'block';
    if (this.elBikeStage) this.elBikeStage.style.display = isBike ? 'flex' : 'none';
  }

  _stepBikePaint(dir) {
    const idx = Math.max(0, BIKE_PAINTS.findIndex((p) => p.id === this.bikeCfg.paint));
    const nextIdx = (idx + dir + BIKE_PAINTS.length) % BIKE_PAINTS.length;
    this.bikeCfg = sanitizeBikeConfig({ ...this.bikeCfg, paint: BIKE_PAINTS[nextIdx].id });
    this._rebuildBikeMesh();
    this._renderBikeShowroomUI();
    this._emitChange();
  }

  _initBike3DStage() {
    const wrap = this.root.querySelector('#vc-bike-canvas-wrap');
    if (!wrap) return;
    if (this._bikeStage) {
      this._resizeBikeStage();
      this._rebuildBikeMesh();
      return;
    }
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1.6, 0.1, 40);
    camera.position.set(0, 1.32, 4.15);
    camera.lookAt(0, 0.72, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    wrap.innerHTML = '';
    wrap.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x1e1828, 1.35);
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(3.5, 5.2, 4.2);
    const rim = new THREE.DirectionalLight(0xfde047, 1.15);
    rim.position.set(-4.2, 2.8, -3.5);
    const floorLight = new THREE.PointLight(0xffffff, 0.9, 9);
    floorLight.position.set(0, 0.4, 2.2);
    scene.add(hemi, key, rim, floorLight);

    // Subtle reflective studio turntable disc
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.88, 0.08, 36),
      new THREE.MeshStandardMaterial({ color: 0x0b0d14, metalness: 0.78, roughness: 0.22, transparent: true, opacity: 0.58 })
    );
    plinth.position.y = -0.04;
    const plinthRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.76, 0.018, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.65 })
    );
    plinthRing.rotation.x = Math.PI / 2;
    plinthRing.position.y = 0.01;
    scene.add(plinth, plinthRing);

    const pivot = new THREE.Group();
    scene.add(pivot);

    this._bikeStage = { scene, camera, renderer, pivot, rim, plinthRing, bikeMesh: null };
    this._resizeBikeStage();
    this._rebuildBikeMesh();
  }

  _resizeBikeStage() {
    if (!this._bikeStage) return;
    const wrap = this.root.querySelector('#vc-bike-canvas-wrap');
    if (!wrap) return;
    const w = Math.max(320, wrap.clientWidth || window.innerWidth * 0.62);
    const h = Math.max(260, wrap.clientHeight || window.innerHeight * 0.62);
    this._bikeStage.camera.aspect = w / h;
    this._bikeStage.camera.updateProjectionMatrix();
    this._bikeStage.renderer.setSize(w, h, false);
  }

  _rebuildBikeMesh() {
    if (!this._bikeStage) return;
    const { pivot, rim, plinthRing } = this._bikeStage;
    if (this._bikeStage.bikeMesh) {
      pivot.remove(this._bikeStage.bikeMesh);
      this._bikeStage.bikeMesh = null;
    }
    const mesh = createSuperbikeMesh(this.bikeCfg, { showroomClean: true, quality: 'high' });
    mesh.scale.setScalar(1.16);
    pivot.add(mesh);
    this._bikeStage.bikeMesh = mesh;

    const paint = BIKE_PAINTS.find((p) => p.id === this.bikeCfg.paint) || BIKE_PAINTS[0];
    if (rim) rim.color.setHex(paint.accent || 0xfde047);
    if (plinthRing) plinthRing.material.color.setHex(paint.accent || 0xfde047);
  }

  _startBikeLoop() {
    if (this._bikeRafId) return;
    const step = (now) => {
      if (!this.isOpen || this.vehicleType !== 'bike' || !this._bikeStage) {
        this._bikeRafId = null;
        return;
      }
      this._bikeRafId = requestAnimationFrame(step);
      const { scene, camera, renderer, pivot, bikeMesh } = this._bikeStage;
      if (!this._bikeDrag.active) {
        this._bikeDrag.vel *= 0.92;
        this._bikeDrag.yaw += 0.0045 + this._bikeDrag.vel;
      }
      pivot.rotation.y = this._bikeDrag.yaw;
      if (bikeMesh?.userData?.wheels) {
        for (const w of bikeMesh.userData.wheels) {
          w.userData.spinGroup.rotation.x -= 0.032;
        }
      }
      if (bikeMesh?.userData?.leanGroup) {
        bikeMesh.userData.leanGroup.rotation.z = Math.sin(now * 0.0012) * 0.08;
      }
      renderer.render(scene, camera);
    };
    this._bikeRafId = requestAnimationFrame(step);
  }

  _stopBikeLoop() {
    if (this._bikeRafId) {
      cancelAnimationFrame(this._bikeRafId);
      this._bikeRafId = null;
    }
  }

  _renderBikeStatsPanel(previewOverride = null) {
    const stage = this.elBikeStage;
    if (!stage) return;
    const base = computeBikeStats(this.bikeCfg);
    const preview = previewOverride
      ? computeBikeStats({ ...this.bikeCfg, ...previewOverride })
      : base;

    const setupEl = stage.querySelector('#vc-bsp-setup');
    if (setupEl) {
      setupEl.textContent = `${preview.engineObj.name} · ${preview.tiresObj.name}`;
    }

    const baseAccel = Math.round(base.accel * 10);
    const prevAccel = Math.round(preview.accel * 10);
    const baseGrip = Math.round(base.grip * 100);
    const prevGrip = Math.round(preview.grip * 100);
    const baseLean = Math.round((base.leanMaxRad || 0.48) * 114);
    const prevLean = Math.round((preview.leanMaxRad || 0.48) * 114);
    const baseBoost = Math.round(base.boostMult * 100);
    const prevBoost = Math.round(preview.boostMult * 100);

    const rows = [
      {
        key: 'hp',
        cur: base.hp,
        nxt: preview.hp,
        txt: `${preview.hp} CV`,
        pct: Math.max(14, Math.min(100, Math.round(((preview.hp - 165) / 145) * 100))),
        unit: ' CV',
      },
      {
        key: 'speed',
        cur: base.topSpeedKmh,
        nxt: preview.topSpeedKmh,
        txt: `${preview.topSpeedKmh} km/h`,
        pct: Math.max(14, Math.min(100, Math.round(((preview.topSpeedKmh - 275) / 135) * 100))),
        unit: '',
      },
      {
        key: 'accel',
        cur: baseAccel,
        nxt: prevAccel,
        txt: String(prevAccel),
        pct: Math.max(14, Math.min(100, Math.round(((preview.accelMult - 0.85) / 0.52) * 100))),
        unit: '',
      },
      {
        key: 'grip',
        cur: baseGrip,
        nxt: prevGrip,
        txt: `${prevGrip}%`,
        pct: Math.max(14, Math.min(100, Math.round(((preview.gripMult - 0.86) / 0.55) * 100))),
        unit: '%',
      },
      {
        key: 'lean',
        cur: baseLean,
        nxt: prevLean,
        txt: `${prevLean}°`,
        pct: Math.max(14, Math.min(100, Math.round(((prevLean - 38) / 30) * 100))),
        unit: '°',
      },
      {
        key: 'boost',
        cur: baseBoost,
        nxt: prevBoost,
        txt: `${prevBoost}%`,
        pct: Math.max(14, Math.min(100, Math.round(((preview.boostMult - 0.88) / 0.48) * 100))),
        unit: '%',
      },
    ];

    for (const r of rows) {
      const vEl = stage.querySelector(`#vc-bsp-v-${r.key}`);
      const dEl = stage.querySelector(`#vc-bsp-d-${r.key}`);
      const bEl = stage.querySelector(`#vc-bsp-b-${r.key}`);
      if (vEl) vEl.textContent = r.txt;
      if (bEl) bEl.style.width = `${r.pct}%`;
      if (dEl) {
        const diff = r.nxt - r.cur;
        if (diff > 0) {
          dEl.textContent = `+${diff}${r.unit}`;
          dEl.className = 'vc-sp-delta pos';
        } else if (diff < 0) {
          dEl.textContent = `${diff}${r.unit}`;
          dEl.className = 'vc-sp-delta neg';
        } else {
          dEl.textContent = '';
          dEl.className = 'vc-sp-delta';
        }
      }
      const footBar = stage.querySelector(`#vc-bm-bar-${r.key}`);
      if (footBar) footBar.style.width = `${r.pct}%`;
    }

    const setT = (id, v) => {
      const el = stage.querySelector(id);
      if (el) el.textContent = v;
    };
    setT('#vc-bm-hp', `${preview.hp} CV`);
    setT('#vc-bm-speed', `${preview.topSpeedKmh} km/h`);
    setT('#vc-bm-accel', `${prevAccel} / 120`);
    setT('#vc-bm-grip', `${prevGrip}%`);
    setT('#vc-bm-lean', `${prevLean}°`);
    setT('#vc-bm-boost', `${prevBoost}%`);
  }

  _renderBikeShowroomUI() {
    const stats = computeBikeStats(this.bikeCfg);
    const paint = stats.paintObj;
    const stage = this.elBikeStage;
    if (!stage) return;

    stage.style.background = `radial-gradient(circle at 46% 48%, ${paint.bgHex} 0%, ${paint.stage} 68%, #07080d 100%)`;
    const wm = stage.querySelector('#vc-bike-wordmark');
    if (wm) wm.textContent = paint.modelName || 'CALVANICO GP';

    this._renderBikeStatsPanel(null);

    const setT = (id, v) => {
      const el = stage.querySelector(id);
      if (el) el.textContent = v;
    };

    const catalogMap = {
      paint: { kicker: 'VERNICIATURA SATINATA', title: paint.name, list: BIKE_PAINTS, field: 'paint' },
      engine: { kicker: 'MOTORE · VELOCITÀ & POTENZA', title: stats.engineObj.name, list: BIKE_ENGINES, field: 'engine' },
      tires: { kicker: 'RUOTE & GOMME DA GARA', title: stats.tiresObj.name, list: BIKE_TIRES, field: 'tires' },
      suspension: { kicker: 'CICLISTICA · GRIP & PIEGA', title: stats.suspObj.name, list: BIKE_SUSPENSIONS, field: 'suspension' },
      exhaust: { kicker: 'SCARICO · POTENZA & NITRO', title: stats.exhaustObj.name, list: BIKE_EXHAUSTS, field: 'exhaust' },
    };
    const active = catalogMap[this.bikeStep] || catalogMap.paint;
    setT('#vc-bd-kicker', active.kicker);
    setT('#vc-bd-title', active.title);

    const listEl = stage.querySelector('#vc-bd-list');
    if (!listEl) return;
    listEl.innerHTML = active.list
      .map((item) => {
        const isSel = this.bikeCfg[active.field] === item.id;
        const swatch = item.dot
          ? `<span class="vc-bd-swatch" style="background:${item.dot};"></span>`
          : `<span class="vc-bd-num">${item.num || ''}</span>`;
        return `
          <button type="button" class="vc-bd-card${isSel ? ' selected is-selected' : ''}" data-field="${active.field}" data-val="${item.id}">
            <div class="vc-bd-card-top">
              ${swatch}
              <strong>${item.name}</strong>
              ${item.badge ? `<span class="vc-bd-badge">${item.badge}</span>` : ''}
            </div>
            ${item.subtitle ? `<div class="vc-bd-sub">${item.subtitle}</div>` : ''}
            ${item.proCon ? `<div class="vc-bd-procon">${item.proCon}</div>` : ''}
          </button>`;
      })
      .join('');

    listEl.querySelectorAll('.vc-bd-card').forEach((btn) => {
      const field = btn.dataset.field;
      const val = btn.dataset.val;
      btn.addEventListener('pointerenter', () => {
        if (field && val) this._renderBikeStatsPanel({ [field]: val });
      });
      btn.addEventListener('pointerleave', () => {
        this._renderBikeStatsPanel(null);
      });
      btn.addEventListener('click', () => {
        if (!field || !val || this.bikeCfg[field] === val) return;
        this.bikeCfg = sanitizeBikeConfig({ ...this.bikeCfg, [field]: val });
        this._rebuildBikeMesh();
        this._renderBikeShowroomUI();
        this._emitChange();
      });
    });
  }
}
