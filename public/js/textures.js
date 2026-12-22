import * as THREE from 'three';

// Small deterministic PRNG so procedural grime/noise detail is stable frame-to-frame
// (same texture every reload) instead of relying on Math.random().
function seededRand(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvasTex(width, height, drawFn, { repeat = null, srgb = true, density = 1 } = {}) {
  const c = document.createElement('canvas');
  c.width = width * density;
  c.height = height * density;
  const ctx = c.getContext('2d');
  ctx.scale(density, density);
  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(c);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.anisotropy = 4;
  return tex;
}

// Enhance uploaded character face textures on HTML5 Canvas:
// - Seamlessly blends the center mirror line on gaudieri_face.png
// - Adds subtle horror rim shading + crisp contrast so faces pop in 3D darkness
function enhanceFaceTexture(img, key) {
  const w = img.naturalWidth || img.width || 512;
  const h = img.naturalHeight || img.height || 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);

  if (key === 'face_gaudieri') {
    // Smooth the vertical mirror seam down the midline (nose/forehead)
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const cx = Math.floor(w * 0.5);
    const band = Math.max(8, Math.floor(w * 0.032));
    for (let y = 0; y < h; y++) {
      for (let dx = -band; dx <= band; dx++) {
        const x = cx + dx;
        if (x < 4 || x >= w - 4) continue;
        const idx = (y * w + x) * 4;
        if (data[idx + 3] < 20) continue;
        const t = 1 - Math.abs(dx) / (band + 1);
        const weight = t * t * 0.65;
        let r = 0, g = 0, b = 0, cnt = 0;
        for (let ox = -6; ox <= 6; ox += 2) {
          const sx = Math.max(0, Math.min(w - 1, x + ox));
          const sIdx = (y * w + sx) * 4;
          if (data[sIdx + 3] > 20) {
            r += data[sIdx];
            g += data[sIdx + 1];
            b += data[sIdx + 2];
            cnt++;
          }
        }
        if (cnt > 0) {
          data[idx] = Math.round(data[idx] * (1 - weight) + (r / cnt) * weight);
          data[idx + 1] = Math.round(data[idx + 1] * (1 - weight) + (g / cnt) * weight);
          data[idx + 2] = Math.round(data[idx + 2] * (1 - weight) + (b / cnt) * weight);
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  // Crisp contrast + slight brightness lift so real photo faces stay unmistakably clear even in dark hallways
  const px = ctx.getImageData(0, 0, w, h);
  const d = px.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 16) continue;
    d[i] = Math.min(255, Math.max(0, Math.round((d[i] - 128) * 1.14 + 136)));
    d[i + 1] = Math.min(255, Math.max(0, Math.round((d[i + 1] - 128) * 1.14 + 135)));
    d[i + 2] = Math.min(255, Math.max(0, Math.round((d[i + 2] - 128) * 1.12 + 134)));
  }
  ctx.putImageData(px, 0, 0);

  // Blend the portrait boundary into the temples and scalp, keeping a fully
  // opaque surface even when the Royale renderer removes translucent auras.
  const skin = { face_gaudieri: '#bc886d', face_ziobenni: '#ac775f',
    face_votozero: '#ca9076', face_neko: '#ae6854' }[key] || '#ab797c';
  const cx = key === 'face_votozero' ? 0.57 : key.startsWith('face_diva') ? 0.535 : 0.5;
  ctx.save();
  ctx.scale(w, h);
  ctx.translate(cx, key.startsWith('face_diva') ? 0.38 : 0.5);
  ctx.scale(key.startsWith('face_diva') ? 0.34 : 0.415, key.startsWith('face_diva') ? 0.45 : 0.56);
  const edge = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  edge.addColorStop(0.72, skin + '00');
  edge.addColorStop(1, skin);
  ctx.fillStyle = edge;
  ctx.fillRect(-3, -3, 6, 6);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export async function createAllTextures(onProgress) {
  const TEX = {};

  TEX.floor = makeCanvasTex(512, 512, (ctx) => {
    const rnd = seededRand(1337);
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const even = (x + y) % 2 === 0;
        const jitter = Math.floor(rnd() * 10) - 5;
        const baseCol = even
          ? [18 + jitter, 18 + jitter, 27 + jitter]
          : [183 + jitter, 176 + jitter, 188 + jitter];
        ctx.fillStyle = `rgb(${baseCol[0]},${baseCol[1]},${baseCol[2]})`;
        ctx.fillRect(x * 64, y * 64, 64, 64);

        // Subtle directional gradient per tile for a worn, polished look
        const grad = ctx.createLinearGradient(x * 64, y * 64, x * 64, y * 64 + 64);
        grad.addColorStop(0, even ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.10)');
        grad.addColorStop(1, 'rgba(0,0,0,0.10)');
        ctx.fillStyle = grad;
        ctx.fillRect(x * 64, y * 64, 64, 64);

        ctx.fillStyle = even ? 'rgba(0,0,0,0.26)' : 'rgba(55,45,38,0.16)';
        // Uneven wear fades into the tile instead of forming a square stain.
        const px = x * 64 + 14 + rnd() * 36;
        const py = y * 64 + 14 + rnd() * 36;
        const stain = ctx.createRadialGradient(px, py, 1, px, py, 26);
        stain.addColorStop(0, even ? 'rgba(0,0,0,0.22)' : 'rgba(55,45,38,0.18)');
        stain.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = stain;
        ctx.fillRect(x * 64, y * 64, 64, 64);

        // Scattered micro scuffs/scratches per tile
        for (let i = 0; i < 5; i++) {
          const sx = x * 64 + rnd() * 54 + 5;
          const sy = y * 64 + rnd() * 54 + 5;
          const len = 3 + rnd() * 8;
          const ang = rnd() * Math.PI;
          ctx.strokeStyle = even ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
          ctx.stroke();
        }

        // Inset AO near the grout for a real depth cue
        const ao = ctx.createLinearGradient(x * 64, y * 64, x * 64 + 6, y * 64);
        ao.addColorStop(0, 'rgba(0,0,0,0.30)');
        ao.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = ao;
        ctx.fillRect(x * 64, y * 64, 6, 64);
        ctx.fillRect(x * 64, y * 64, 64, 6);

        ctx.strokeStyle = '#06060a';
        ctx.lineWidth = 3;
        ctx.strokeRect(x * 64, y * 64, 64, 64);
      }
    }
    // Fine overall speckle noise so the base colors never read as flat fills
    for (let i = 0; i < 2200; i++) {
      const v = rnd();
      ctx.fillStyle = v > 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.035)';
      ctx.fillRect(rnd() * 512, rnd() * 512, 2, 2);
    }
  }, { density: 2, repeat: [20, 20], srgb: true });

  TEX.floorBump = makeCanvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#909090';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        ctx.strokeStyle = '#383838';
        ctx.lineWidth = 3;
        ctx.strokeRect(x * 32, y * 32, 32, 32);
      }
    }
    for (let i = 0; i < 900; i++) {
      const v = 110 + ((i * 37) % 50);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect((i * 53) % 256, (i * 29) % 256, 3, 3);
    }
  }, { repeat: [20, 20], srgb: false });

  // =========================================================
  // THEMED ROOM FLOORS — one texture spans one 4 m tile
  // =========================================================
  TEX.floorThemes = {};
  TEX.floorThemes.parquet = makeCanvasTex(512, 512, (ctx) => {
    const rnd = seededRand(4242);
    const rowH = 64;
    for (let r = 0; r < 8; r++) {
      let x = -Math.floor(rnd() * 200);
      while (x < 512) {
        const len = 150 + Math.floor(rnd() * 170);
        const tone = 0.82 + rnd() * 0.3;
        ctx.fillStyle = `rgb(${Math.round(132 * tone)},${Math.round(84 * tone)},${Math.round(46 * tone)})`;
        ctx.fillRect(x, r * rowH, len, rowH);
        // wood grain
        for (let g = 0; g < 9; g++) {
          const gy = r * rowH + 4 + rnd() * (rowH - 8);
          ctx.strokeStyle = `rgba(${rnd() > 0.5 ? '60,34,16' : '196,140,88'},${0.12 + rnd() * 0.14})`;
          ctx.lineWidth = 1 + rnd() * 1.4;
          ctx.beginPath();
          ctx.moveTo(x, gy);
          ctx.bezierCurveTo(x + len * 0.33, gy + (rnd() - 0.5) * 8, x + len * 0.66, gy + (rnd() - 0.5) * 8, x + len, gy + (rnd() - 0.5) * 6);
          ctx.stroke();
        }
        if (rnd() > 0.7) {
          ctx.fillStyle = 'rgba(70,40,18,0.35)';
          ctx.beginPath();
          ctx.ellipse(x + len * rnd(), r * rowH + rowH * (0.3 + rnd() * 0.4), 5 + rnd() * 5, 3, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(20,10,4,0.75)';
        ctx.fillRect(x + len - 2, r * rowH, 2, rowH);
        x += len;
      }
      ctx.fillStyle = 'rgba(20,10,4,0.8)';
      ctx.fillRect(0, r * rowH + rowH - 2, 512, 2);
    }
    const sheen = ctx.createLinearGradient(0, 0, 512, 512);
    sheen.addColorStop(0, 'rgba(255,230,200,0.06)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.08)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, 512, 512);
  }, { srgb: true });

  const drawTileGrid = (ctx, n, colors, grout, rnd, dots = false) => {
    const sz = 512 / n;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const base = colors[(x + y) % colors.length];
        const j = Math.floor(rnd() * 10) - 5;
        ctx.fillStyle = `rgb(${base[0] + j},${base[1] + j},${base[2] + j})`;
        ctx.fillRect(x * sz, y * sz, sz, sz);
        const gl = ctx.createLinearGradient(x * sz, y * sz, x * sz + sz, y * sz + sz);
        gl.addColorStop(0, 'rgba(255,255,255,0.10)');
        gl.addColorStop(1, 'rgba(0,0,0,0.07)');
        ctx.fillStyle = gl;
        ctx.fillRect(x * sz, y * sz, sz, sz);
        if (dots) {
          ctx.fillStyle = 'rgba(0,0,0,0.10)';
          for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) ctx.fillRect(x * sz + sz * (0.2 + dx * 0.3), y * sz + sz * (0.2 + dy * 0.3), 2, 2);
        }
      }
    }
    ctx.strokeStyle = grout;
    ctx.lineWidth = Math.max(2, sz * 0.07);
    for (let i = 0; i <= n; i++) {
      ctx.beginPath(); ctx.moveTo(i * sz, 0); ctx.lineTo(i * sz, 512); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * sz); ctx.lineTo(512, i * sz); ctx.stroke();
    }
    // grime collects in the grout
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = `rgba(40,36,30,${0.04 + rnd() * 0.06})`;
      ctx.fillRect(rnd() * 512, rnd() * 512, 0.7 + rnd() * 1.4, 0.5 + rnd());
    }
  };
  TEX.floorThemes.kitchen_tile = makeCanvasTex(512, 512, (ctx) => {
    drawTileGrid(ctx, 16, [[188, 190, 186], [178, 181, 178]], '#5d5a54', seededRand(77), true);
  }, { srgb: true });
  TEX.floorThemes.pastry_tile = makeCanvasTex(512, 512, (ctx) => {
    drawTileGrid(ctx, 8, [[236, 196, 204], [244, 236, 222]], '#8d7a76', seededRand(91));
  }, { srgb: true });
  TEX.floorThemes.linoleum = makeCanvasTex(512, 512, (ctx) => {
    const rnd = seededRand(555);
    ctx.fillStyle = '#4f5d6e';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5200; i++) {
      const v = rnd();
      ctx.fillStyle = v > 0.66 ? 'rgba(210,220,232,0.22)' : v > 0.33 ? 'rgba(20,28,40,0.25)' : 'rgba(120,140,160,0.2)';
      ctx.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 3, 1 + rnd() * 2);
    }
    ctx.fillStyle = 'rgba(18,24,34,0.55)';
    ctx.fillRect(0, 254, 512, 2); // sheet seam
    const g = ctx.createRadialGradient(256, 256, 40, 256, 256, 360);
    g.addColorStop(0, 'rgba(255,255,255,0.05)');
    g.addColorStop(1, 'rgba(0,0,0,0.12)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
  }, { srgb: true });
  TEX.floorThemes.marble = makeCanvasTex(512, 512, (ctx) => {
    const rnd = seededRand(2024);
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 2; x++) {
        const t = 212 + Math.floor(rnd() * 14);
        ctx.fillStyle = `rgb(${t},${t - 4},${t - 10})`;
        ctx.fillRect(x * 256, y * 256, 256, 256);
        for (let v = 0; v < 7; v++) {
          ctx.strokeStyle = `rgba(${90 + rnd() * 40},${92 + rnd() * 40},${100 + rnd() * 40},${0.18 + rnd() * 0.3})`;
          ctx.lineWidth = 0.8 + rnd() * 2.4;
          ctx.beginPath();
          let px = x * 256 + rnd() * 256;
          let py = y * 256;
          ctx.moveTo(px, py);
          for (let k = 0; k < 6; k++) {
            px += (rnd() - 0.35) * 70;
            py += 256 / 6;
            ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
      }
    }
    ctx.strokeStyle = 'rgba(120,112,100,0.7)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 254, 254);
    ctx.strokeRect(257, 1, 254, 254);
    ctx.strokeRect(1, 257, 254, 254);
    ctx.strokeRect(257, 257, 254, 254);
  }, { srgb: true });
  TEX.floorThemes.epoxy = makeCanvasTex(512, 512, (ctx) => {
    const rnd = seededRand(808);
    ctx.fillStyle = '#6b7075';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = `rgba(${rnd() > 0.5 ? '40,44,48' : '150,154,158'},${0.05 + rnd() * 0.07})`;
      ctx.beginPath();
      ctx.arc(rnd() * 512, rnd() * 512, 8 + rnd() * 40, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 2600; i++) {
      const v = rnd();
      ctx.fillStyle = v > 0.5 ? 'rgba(230,230,225,0.35)' : 'rgba(25,25,28,0.35)';
      ctx.fillRect(rnd() * 512, rnd() * 512, 1.5, 1.5);
    }
  }, { srgb: true });
  for (const t of Object.values(TEX.floorThemes)) t.anisotropy = 8;

  // Calvanico institutional brick + dark wainscoting
  TEX.wall = makeCanvasTex(512, 512, (ctx) => {
    const rnd = seededRand(4242);
    ctx.fillStyle = '#3c2520';
    ctx.fillRect(0, 0, 512, 260);
    for (let row = 0; row < 10; row++) {
      const offset = (row % 2) * 32;
      for (let col = -1; col < 9; col++) {
        const shade = 52 + ((row * 17 + col * 31) % 22) + Math.floor(rnd() * 10) - 5;
        const bx = col * 64 + offset + 3;
        const by = row * 26 + 3;
        // Per-brick vertical gradient for a real bevel instead of a flat color chip
        const grad = ctx.createLinearGradient(bx, by, bx, by + 20);
        grad.addColorStop(0, `rgb(${shade + 32}, ${shade + 6}, ${shade})`);
        grad.addColorStop(0.5, `rgb(${shade + 22}, ${shade - 4}, ${shade - 10})`);
        grad.addColorStop(1, `rgb(${shade + 8}, ${shade - 14}, ${shade - 18})`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(bx - 1.8, by - 1.6, 61.6, 23.2, 1 + rnd() * 1.7);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,215,173,.14)';
        ctx.fillRect(bx, by - 1.4, 57, 0.65);
        // Occasional brick-face speckle for mortar grime / chipped paint
        for (let i = 0; i < 4; i++) {
          if (rnd() < 0.5) continue;
          ctx.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.18)' : 'rgba(255,230,210,0.05)';
          ctx.fillRect(bx + rnd() * 50, by + rnd() * 16, 2 + rnd() * 3, 2 + rnd() * 3);
        }
      }
    }
    // Vertical dirt/damp streaks running down from the brick band
    for (let i = 0; i < 6; i++) {
      const sx = 20 + rnd() * 472;
      const streak = ctx.createLinearGradient(sx, 0, sx, 260);
      streak.addColorStop(0, 'rgba(10,8,8,0)');
      streak.addColorStop(0.6, 'rgba(10,8,8,0.10)');
      streak.addColorStop(1, 'rgba(10,8,8,0.22)');
      ctx.fillStyle = streak;
      ctx.fillRect(sx, 0, 4 + rnd() * 10, 260);
    }
    // Enamel dado rail, brass edging and worn indented timber panels.
    const trim = ctx.createLinearGradient(0, 260, 0, 320);
    for (const [t, c] of [[0,'#1b1110'],[.04,'#b4845a'],[.07,'#533327'],[.1,'#241616'],
        [.16,'#783329'],[.25,'#4e211e'],[.72,'#381616'],[.78,'#160d0d'],
        [.83,'#b18860'],[.87,'#533a2e'],[1,'#110e0d']]) trim.addColorStop(t,c);
    ctx.fillStyle = trim;
    ctx.fillRect(0,260,512,60);
    ctx.fillStyle = '#211c20';
    ctx.fillRect(0,320,512,192);
    for (let x=0;x<512;x+=64) {
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#46362f';
      ctx.strokeRect(x+6,334,52,157);
      ctx.strokeStyle = '#100d0e';
      ctx.strokeRect(x+5,333,52,157);
      for (let i=0;i<38;i++) {
        const a=x+rnd()*64;
        ctx.strokeStyle = i%2 ? 'rgba(255,191,134,.06)' : 'rgba(0,0,0,.12)';
        ctx.lineWidth=.25+rnd();
        ctx.beginPath();
        ctx.moveTo(a,320);
        ctx.bezierCurveTo(a+3,382,a-4,442,a,512);
        ctx.stroke();
      }
    }
    // Wainscoting panel shading (subtle per-panel gradient instead of a flat fill)
    for (let x = 0; x < 512; x += 64) {
      const pgrad = ctx.createLinearGradient(x, 320, x + 64, 320);
      pgrad.addColorStop(0, 'rgba(255,255,255,0.03)');
      pgrad.addColorStop(0.5, 'rgba(0,0,0,0)');
      pgrad.addColorStop(1, 'rgba(0,0,0,0.10)');
      ctx.fillStyle = pgrad;
      ctx.fillRect(x, 320, 64, 192);
    }
    ctx.strokeStyle = '#09080c';
    ctx.lineWidth = 4;
    for (let x = 0; x < 512; x += 64) ctx.strokeRect(x, 320, 64, 192);
    for (let i = 0; i < 32000; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.02)';
      ctx.fillRect(rnd() * 512, rnd() * 512, .5 + rnd(), .5);
    }
    // Worn coating, tiny chips and mineral streaks on the masonry.
    for (let i = 0; i < 540; i++) {
      const x = rnd() * 512;
      const y = rnd() * 255;
      const length = 1 + rnd() * 4;
      ctx.fillStyle = rnd() > 0.48 ? 'rgba(210,169,138,0.1)' : 'rgba(12,9,7,0.17)';
      ctx.fillRect(x, y, length, 1 + rnd());
    }
    for (let i = 0; i < 16; i++) {
      const x = rnd() * 512;
      const y = 320 + rnd() * 120;
      const stain = ctx.createRadialGradient(x, y, 0, x, y, 38);
      stain.addColorStop(0, 'rgba(5,4,5,0.32)');
      stain.addColorStop(1, 'rgba(5,4,5,0)');
      ctx.fillStyle = stain;
      ctx.fillRect(x - 38, y - 38, 76, 76);
    }
    // Gentle top-of-wall AO so the brick band doesn't float against the ceiling
    const topAo = ctx.createLinearGradient(0, 0, 0, 24);
    topAo.addColorStop(0, 'rgba(0,0,0,0.38)');
    topAo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = topAo;
    ctx.fillRect(0, 0, 512, 24);
  }, { density: 2, repeat: [1, 1], srgb: true });

  TEX.grimeBump = makeCanvasTex(128, 128, (ctx) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 800; i++) {
      const v = 95 + ((i * 37) % 70);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect((i * 53) % 128, (i * 29) % 128, 3, 3);
    }
  }, { repeat: [2, 2], srgb: false });

  // Endoskeleton brushed steel texture with panel seams & bolts
  TEX.brushedSteel = makeCanvasTex(256, 256, (ctx) => {
    const rnd = seededRand(9001);
    ctx.fillStyle = '#363c48';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 2) {
      const v = 46 + ((y * 19) % 24);
      ctx.fillStyle = `rgba(${v},${v + 5},${v + 12},0.35)`;
      ctx.fillRect(0, y, 256, 1);
    }
    // Diagonal brushed-metal highlight sweep (reads as a real specular pass)
    const sweep = ctx.createLinearGradient(0, 0, 256, 256);
    sweep.addColorStop(0, 'rgba(255,255,255,0.10)');
    sweep.addColorStop(0.35, 'rgba(255,255,255,0.02)');
    sweep.addColorStop(0.55, 'rgba(0,0,0,0.05)');
    sweep.addColorStop(1, 'rgba(0,0,0,0.12)');
    ctx.fillStyle = sweep;
    ctx.fillRect(0, 0, 256, 256);
    // Fine scratches, random angle, like real brushed steel catching light
    for (let i = 0; i < 70; i++) {
      const sx = rnd() * 256;
      const sy = rnd() * 256;
      const len = 10 + rnd() * 50;
      ctx.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + len, sy + len * 0.08);
      ctx.stroke();
    }
    ctx.strokeStyle = '#181c24';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, 240, 112);
    ctx.strokeRect(8, 136, 240, 112);
    // Rust/grime speckle hugging the panel seams
    for (const seamY of [8, 120, 136, 248]) {
      for (let i = 0; i < 18; i++) {
        const sx = 8 + rnd() * 240;
        ctx.fillStyle = rnd() < 0.6 ? 'rgba(90,55,30,0.18)' : 'rgba(0,0,0,0.15)';
        ctx.beginPath();
        ctx.arc(sx, seamY + (rnd() * 4 - 2), 1 + rnd() * 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#14171f';
    for (const bx of [22, 234]) {
      for (const by of [22, 106, 150, 234]) {
        ctx.beginPath();
        ctx.arc(bx, by, 5, 0, Math.PI * 2);
        ctx.fill();
        // Bolt specular highlight so bolts read as domed metal, not flat dots
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath();
        ctx.arc(bx - 1.4, by - 1.4, 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#14171f';
      }
    }
  }, { repeat: [1, 1], srgb: true });

  // Ribbed knit wool bump for Prof. Voto=0 sweater
  TEX.sweaterBump = makeCanvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#787878';
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 8) {
      ctx.fillStyle = '#a4a4a4';
      ctx.fillRect(x, 0, 4, 256);
      for (let y = 0; y < 256; y += 8) {
        ctx.fillStyle = '#5a5a5a';
        ctx.fillRect(x + 1, y, 2, 4);
      }
    }
  }, { repeat: [3, 3], srgb: false });

  // Organic arterial blood pool decal (floor)
  TEX.bloodPool = makeCanvasTex(256, 256, (ctx) => {
    ctx.clearRect(0, 0, 256, 256);
    const blobs = [
      [128, 128, 68],
      [96, 112, 42],
      [162, 140, 38],
      [120, 168, 34],
      [148, 92, 30],
      [76, 150, 22],
      [182, 108, 18],
    ];
    for (const [bx, by, br] of blobs) {
      const g = ctx.createRadialGradient(bx, by, br * 0.15, bx, by, br);
      g.addColorStop(0, 'rgba(88, 4, 8, 0.96)');
      g.addColorStop(0.65, 'rgba(138, 10, 14, 0.88)');
      g.addColorStop(1, 'rgba(120, 6, 10, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
    // Splatter droplets
    for (let i = 0; i < 36; i++) {
      const ang = (i * 1.73) % (Math.PI * 2);
      const dist = 54 + ((i * 29) % 62);
      const r = 2 + (i % 6);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(165, 14, 18, 0.85)' : 'rgba(95, 5, 10, 0.82)';
      ctx.beginPath();
      ctx.arc(128 + Math.cos(ang) * dist, 128 + Math.sin(ang) * dist, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Glossy specular highlight on wet blood
    ctx.fillStyle = 'rgba(255, 160, 160, 0.16)';
    ctx.beginPath();
    ctx.ellipse(112, 114, 24, 12, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }, { srgb: true });

  // Dripping wall blood smear / slash decal
  TEX.bloodWall = makeCanvasTex(256, 256, (ctx) => {
    ctx.clearRect(0, 0, 256, 256);
    const g = ctx.createRadialGradient(128, 92, 12, 128, 92, 76);
    g.addColorStop(0, 'rgba(122, 6, 10, 0.94)');
    g.addColorStop(0.6, 'rgba(155, 14, 18, 0.72)');
    g.addColorStop(1, 'rgba(120, 6, 10, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(128, 92, 76, 0, Math.PI * 2);
    ctx.fill();

    // Vertical drips
    const drips = [
      [88, 100, 118, 8],
      [110, 96, 144, 10],
      [130, 92, 152, 7],
      [148, 104, 124, 9],
      [168, 98, 94, 6],
    ];
    for (const [dx, sy, len, w] of drips) {
      ctx.fillStyle = 'rgba(112, 6, 10, 0.88)';
      ctx.fillRect(dx - w / 2, sy, w, len);
      ctx.beginPath();
      ctx.arc(dx, sy + len, w * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
    // Splatter specks
    for (let i = 0; i < 28; i++) {
      const sx = 35 + ((i * 67) % 186);
      const sy = 25 + ((i * 43) % 150);
      ctx.fillStyle = 'rgba(145, 10, 14, 0.82)';
      ctx.beginPath();
      ctx.arc(sx, sy, 2 + (i % 5), 0, Math.PI * 2);
      ctx.fill();
    }
  }, { srgb: true });

  // Animatronic dark oil + crimson residue splatter
  TEX.oilSplat = makeCanvasTex(256, 256, (ctx) => {
    ctx.clearRect(0, 0, 256, 256);
    const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 72);
    g.addColorStop(0, 'rgba(12, 10, 18, 0.95)');
    g.addColorStop(0.55, 'rgba(38, 14, 22, 0.82)');
    g.addColorStop(1, 'rgba(16, 12, 18, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(128, 128, 72, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 24; i++) {
      const ang = (i * 2.1) % (Math.PI * 2);
      const dist = 42 + ((i * 23) % 58);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(135, 12, 18, 0.78)' : 'rgba(18, 18, 28, 0.86)';
      ctx.beginPath();
      ctx.arc(128 + Math.cos(ang) * dist, 128 + Math.sin(ang) * dist, 3 + (i % 5), 0, Math.PI * 2);
      ctx.fill();
    }
  }, { srgb: true });

  // Medkit top texture
  TEX.medkit = makeCanvasTex(128, 128, (ctx) => {
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 116, 116);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(50, 26, 28, 76);
    ctx.fillRect(26, 50, 76, 28);
  }, { srgb: true });

  // Ammo crate stencil texture
  TEX.ammoCrate = makeCanvasTex(128, 128, (ctx) => {
    ctx.fillStyle = '#2d3a24';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#182114';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 120, 120);
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('AMMO', 64, 58);
    ctx.font = 'bold 14px monospace';
    ctx.fillText('12G / SHOCK', 64, 86);
  }, { srgb: true });

  TEX.ventMetal = makeCanvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#474f5e';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 32) {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(0, y, 256, 4);
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.fillRect(0, y + 28, 256, 4);
      for (let x = 16; x < 256; x += 64) {
        ctx.fillStyle = '#242933';
        ctx.beginPath();
        ctx.arc(x, y + 16, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, { repeat: [1, 1], srgb: true });

  TEX.wood = makeCanvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#361f12';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 32) {
      ctx.fillStyle = y % 64 === 0 ? '#422616' : '#2e190d';
      ctx.fillRect(0, y, 256, 30);
      ctx.fillStyle = '#170b05';
      ctx.fillRect(0, y + 30, 256, 2);
    }
  }, { repeat: [1, 1], srgb: true });

  TEX.hazard = makeCanvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#141418';
    for (let i = -256; i < 512; i += 48) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 24, 0);
      ctx.lineTo(i + 280, 256);
      ctx.lineTo(i + 256, 256);
      ctx.closePath();
      ctx.fill();
    }
  }, { repeat: [1, 1], srgb: true });

  TEX.chalkboard = makeCanvasTex(512, 256, (ctx) => {
    ctx.fillStyle = '#161b19';
    ctx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      ctx.fillRect((i * 71) % 512, (i * 37) % 256, 12, 3);
    }
    ctx.strokeStyle = 'rgba(235, 240, 235, 0.85)';
    ctx.fillStyle = 'rgba(235, 240, 235, 0.88)';
    ctx.font = 'bold 58px Georgia, serif';
    ctx.fillText('VOTO = 0 -', 150, 74);
    ctx.font = 'bold 34px Georgia, serif';
    ctx.fillText('>=', 34, 132);
    ctx.fillText('<', 26, 185);
    ctx.fillText('<=', 28, 228);
    ctx.font = '22px monospace';
    ctx.fillStyle = 'rgba(255, 110, 110, 0.85)';
    ctx.fillText('NESSUNA PIETÀ', 290, 226);
  }, { srgb: true });

  TEX.noSmoking = makeCanvasTex(128, 160, (ctx) => {
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(0, 0, 128, 160);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(64, 64, 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(35, 35);
    ctx.lineTo(93, 93);
    ctx.stroke();
    ctx.fillStyle = '#111827';
    ctx.fillRect(34, 60, 56, 8);
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VIETATO', 64, 130);
    ctx.fillText('FUMARE', 64, 148);
  }, { srgb: true });

  TEX.sequin = makeCanvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#082c6e';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 10) {
      const off = (y / 10) % 2 === 0 ? 0 : 5;
      for (let x = 0; x < 256; x += 10) {
        const spark = ((x * 19 + y * 37) % 100) / 100;
        ctx.fillStyle = spark > 0.78 ? '#7dd3fc' : spark > 0.45 ? '#1d4ed8' : '#0b3582';
        ctx.beginPath();
        ctx.arc(x + off, y + 5, 4.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, { repeat: [2, 2], srgb: true });

  TEX.sequinBump = makeCanvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#555';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 10) {
      const off = (y / 10) % 2 === 0 ? 0 : 5;
      for (let x = 0; x < 256; x += 10) {
        ctx.fillStyle = '#eee';
        ctx.beginPath();
        ctx.arc(x + off, y + 5, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, { repeat: [2, 2], srgb: false });

  TEX.pizzaBox = makeCanvasTex(128, 128, (ctx) => {
    ctx.fillStyle = '#e5dccb';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#c1121f';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 112, 112);
    ctx.fillStyle = '#c1121f';
    ctx.beginPath();
    ctx.arc(64, 64, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ZIO BENNI', 64, 69);
  }, { srgb: true });

  // Festive red-and-white checkered party tablecloth texture
  TEX.partyCloth = makeCanvasTex(256, 256, (ctx) => {
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#dc2626' : '#f8fafc';
        ctx.fillRect(x * 32, y * 32, 32, 32);
      }
    }
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let i = 0; i < 400; i++) ctx.fillRect((i * 53) % 256, (i * 37) % 256, 3, 3);
  }, { repeat: [2, 1], srgb: true });

  // Narrow alley warning sign ("PASSAGGIO STRETTO · NO GIGANTE")
  TEX.alleySign = makeCanvasTex(256, 96, (ctx) => {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 248, 88);
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VICOLETTO STRETTO', 128, 40);
    ctx.font = 'bold 16px monospace';
    ctx.fillStyle = '#b91c1c';
    ctx.fillText('NO ZIO BENNI GIGANTE', 128, 70);
  }, { srgb: true });

  TEX.arcadeScreen = makeCanvasTex(128, 128, (ctx) => {
    ctx.fillStyle = '#061526';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#00f5d4';
    for (let y = 12; y < 116; y += 14) ctx.fillRect(14, y, 30 + ((y * 7) % 65), 6);
    ctx.fillStyle = '#ff006e';
    ctx.fillRect(82, 48, 22, 22);
  }, { srgb: true });

  TEX.neonSign = makeCanvasTex(640, 140, (ctx) => {
    ctx.fillStyle = '#090610';
    ctx.fillRect(0, 0, 640, 140);
    ctx.strokeStyle = '#ff2a44';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 624, 124);
    ctx.font = 'bold 36px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#ffaa00';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#ffd166';
    ctx.fillText('FIVE NIGHTS AT CALVANICO', 320, 70, 580);
  }, { srgb: true });

  TEX.glow = makeCanvasTex(128, 128, (ctx) => {
    const grd = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,0.92)');
    grd.addColorStop(0.35, 'rgba(255,255,255,0.32)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 128, 128);
  }, { srgb: true });

  TEX.contactShadow = makeCanvasTex(128, 128, (ctx) => {
    const grd = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    grd.addColorStop(0, 'rgba(0,0,0,0.68)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 128, 128);
  }, { srgb: true });

  TEX.ceiling = makeCanvasTex(256, 256, (ctx) => {
    const rnd = seededRand(5577);
    ctx.fillStyle = '#12131c';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const jitter = Math.floor(rnd() * 8) - 4;
        const base = (x + y) % 2 === 0 ? [24 + jitter, 26 + jitter, 36 + jitter] : [20 + jitter, 22 + jitter, 32 + jitter];
        const px = x * 64 + 2;
        const py = y * 64 + 2;
        // Recessed panel look: dark inset border, lighter raised center
        ctx.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
        ctx.fillRect(px, py, 60, 60);
        const bevel = ctx.createRadialGradient(px + 30, py + 24, 6, px + 30, py + 30, 42);
        bevel.addColorStop(0, 'rgba(255,255,255,0.05)');
        bevel.addColorStop(0.75, 'rgba(0,0,0,0)');
        bevel.addColorStop(1, 'rgba(0,0,0,0.30)');
        ctx.fillStyle = bevel;
        ctx.fillRect(px, py, 60, 60);
        // Light grime speckle per panel
        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = 'rgba(0,0,0,0.18)';
          ctx.fillRect(px + rnd() * 54, py + rnd() * 54, 2, 2);
        }
        ctx.strokeStyle = '#090a10';
        ctx.lineWidth = 3;
        ctx.strokeRect(x * 64, y * 64, 64, 64);
      }
    }
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect((i * 43) % 256, (i * 67) % 256, 2, 2);
    }
  }, { repeat: [20, 20], srgb: true });

  // Load real face & poster textures
  const loader = new THREE.TextureLoader();
  const assetList = [
    ['face_gaudieri', './assets/faces/gaudieri_face.png', true],
    ['face_votozero', './assets/faces/votozero_face.png', true],
    ['face_ziobenni', './assets/faces/ziobenni_face.png', true],
    ['face_neko', './assets/faces/neko_face.png', true],
    ['face_diva_open', './assets/faces/diva_open_face.png', true],
    ['face_diva_closed', './assets/faces/diva_closed_face.png', true],
    ['poster_gtg_cover', './assets/posters/poster_gtg_cover.jpg', false],
    ['poster_fng_dark', './assets/posters/poster_fng_dark.jpg', false],
    ['poster_fng_smile', './assets/posters/poster_fng_smile.jpg', false],
    ['poster_ziobenni_stage', './assets/posters/poster_ziobenni_stage.jpg', false],
    ['poster_votozero', './assets/posters/poster_votozero.jpg', false],
  ];

  let done = 0;
  await Promise.all(
    assetList.map(
      ([key, url, isFace]) =>
        new Promise((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            done++;
            if (onProgress) onProgress(done / assetList.length);
            resolve();
          };
          const timer = setTimeout(finish, 6000);
          loader.load(
            url,
            (tex) => {
              if (!settled) {
                try {
                  if (isFace && tex.image) {
                    TEX[key] = enhanceFaceTexture(tex.image, key);
                    tex.dispose();
                  } else {
                    tex.colorSpace = THREE.SRGBColorSpace;
                    tex.anisotropy = 4;
                    TEX[key] = tex;
                  }
                } catch {
                  TEX[key] = tex;
                }
              }
              finish();
            },
            undefined,
            finish
          );
        })
    )
  );

  // Glowing emergency corridor signage texture (zero extra lights needed!)
  TEX.corridorSign = makeCanvasTex(256, 96, (ctx) => {
    ctx.fillStyle = '#091118';
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, 246, 86);
    ctx.fillStyle = '#f87171';
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SETTORE CALVANICO', 128, 36);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('ATTENZIONE · COPRIFUOCO', 128, 68);
  }, { srgb: true });

  // Cached Procedural PBR Weapon Livery Textures (Tattiche, Oro/Metalli, Carbonio, Neon, Animate)
  TEX.liveries = {};
  const makeLivTex = (key, drawFn, repeat = [2, 2]) => {
    TEX.liveries[key] = makeCanvasTex(256, 256, drawFn, { repeat, srgb: true });
  };

  // TACTICAL CAMOS (layered organic splinter + micro weave)
  const drawCamo = (ctx, w, h, palette) => {
    ctx.fillStyle = palette[0];
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 56; i++) {
      ctx.fillStyle = palette[1 + (i % (palette.length - 1))];
      const bx = (i * 67) % w;
      const by = (i * 103) % h;
      const bw = 28 + ((i * 29) % 58);
      const bh = 18 + ((i * 19) % 44);
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + bw * 0.65, by - bh * 0.25);
      ctx.lineTo(bx + bw, by + bh * 0.45);
      ctx.lineTo(bx + bw * 0.4, by + bh);
      ctx.lineTo(bx - bw * 0.2, by + bh * 0.65);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.14)';
    ctx.lineWidth = 1.5;
    for (let y = 0; y < h; y += 12) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  };
  makeLivTex('camo_urban', (ctx, w, h) => drawCamo(ctx, w, h, ['#1f2937', '#475569', '#94a3b8', '#0f172a']));
  makeLivTex('camo_desert', (ctx, w, h) => drawCamo(ctx, w, h, ['#926c47', '#c29b6c', '#5c4028', '#d6b98c']));
  makeLivTex('camo_night', (ctx, w, h) => drawCamo(ctx, w, h, ['#0b1120', '#1e293b', '#0f172a', '#312e81']));
  makeLivTex('camo_woodland', (ctx, w, h) => drawCamo(ctx, w, h, ['#1a2e05', '#365314', '#4d7c0f', '#422006', '#14532d']));
  makeLivTex('camo_arctic', (ctx, w, h) => drawCamo(ctx, w, h, ['#e2e8f0', '#f8fafc', '#94a3b8', '#bae6fd', '#64748b']));

  // GOLD & METALS
  makeLivTex('gold_engraved', (ctx, w, h) => {
    const grd = ctx.createLinearGradient(0, 0, w, h);
    grd.addColorStop(0, '#fef08a');
    grd.addColorStop(0.35, '#eab308');
    grd.addColorStop(0.65, '#ca8a04');
    grd.addColorStop(1, '#fef9c3');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(113, 63, 18, 0.55)';
    ctx.lineWidth = 2.5;
    for (let y = 16; y < h; y += 32) {
      for (let x = 16; x < w; x += 32) {
        ctx.beginPath();
        ctx.arc(x, y, 11, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x - 14, y);
        ctx.lineTo(x + 14, y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x, y - 14);
        ctx.lineTo(x, y + 14);
        ctx.stroke();
      }
    }
  });
  makeLivTex('gold_obsidian', (ctx, w, h) => {
    ctx.fillStyle = '#09090d';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 6;
    for (let i = -w; i < w * 2; i += 44) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + w * 0.4, h);
      ctx.stroke();
    }
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2;
    for (let i = -w + 9; i < w * 2; i += 44) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + w * 0.4, h);
      ctx.stroke();
    }
  });
  makeLivTex('brushed_chrome', (ctx, w, h) => {
    const grd = ctx.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#f1f5f9');
    grd.addColorStop(0.42, '#94a3b8');
    grd.addColorStop(0.55, '#ffffff');
    grd.addColorStop(1, '#64748b');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.12)';
      ctx.fillRect(0, y, w, 1);
    }
  });
  makeLivTex('gold_damascus', (ctx, w, h) => {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 24; i++) {
      const y0 = (i / 24) * h;
      ctx.strokeStyle = i % 3 === 0 ? '#e879f9' : i % 3 === 1 ? '#38bdf8' : '#4338ca';
      ctx.lineWidth = i % 2 === 0 ? 5 : 3;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 16) {
        const yy = y0 + Math.sin(x * 0.05 + i * 0.7) * 14 + Math.cos(x * 0.09 - i) * 7;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
  });
  makeLivTex('gold_rose', (ctx, w, h) => {
    const grd = ctx.createLinearGradient(0, 0, w, h);
    grd.addColorStop(0, '#ffe4e6');
    grd.addColorStop(0.4, '#fb7185');
    grd.addColorStop(0.75, '#be123c');
    grd.addColorStop(1, '#fecdd3');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255, 241, 242, 0.35)';
    ctx.lineWidth = 2;
    for (let i = -w; i < w * 2; i += 28) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h * 0.5, h);
      ctx.stroke();
    }
  });

  // CARBON FIBERS
  const drawCarbon = (ctx, w, h, base, hi, accent = null) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      for (let x = 0; x < w; x += 16) {
        const odd = ((x + y) / 16) % 2 === 0;
        ctx.fillStyle = odd ? hi : '#0a0d14';
        ctx.fillRect(x + 1, y + 1, 14, 7);
        ctx.fillStyle = odd ? '#0d111a' : hi;
        ctx.fillRect(x + 1, y + 8, 14, 7);
      }
    }
    if (accent) {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 4.5;
      for (let i = -w; i < w * 2; i += 56) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + h, h);
        ctx.stroke();
      }
    }
  };
  makeLivTex('carbon_weave', (ctx, w, h) => drawCarbon(ctx, w, h, '#0b0e14', '#2e384f'));
  makeLivTex('carbon_crimson', (ctx, w, h) => drawCarbon(ctx, w, h, '#0d090c', '#2c1820', '#ef4444'));
  makeLivTex('carbon_emerald', (ctx, w, h) => drawCarbon(ctx, w, h, '#06140d', '#163827', '#10b981'));
  makeLivTex('carbon_gold', (ctx, w, h) => drawCarbon(ctx, w, h, '#0f0e0a', '#2f291c', '#f59e0b'));
  makeLivTex('carbon_forged', (ctx, w, h) => {
    ctx.fillStyle = '#090b10';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 95; i++) {
      const shade = 24 + ((i * 23) % 52);
      ctx.fillStyle = `rgb(${shade},${shade + 5},${shade + 14})`;
      ctx.save();
      ctx.translate((i * 47) % w, (i * 83) % h);
      ctx.rotate((i * 0.7) % Math.PI);
      ctx.fillRect(-14, -7, 28, 14);
      ctx.restore();
    }
  });

  // NEON GRIDS
  const drawNeonGrid = (ctx, w, h, bg, glow, accent) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = glow;
    ctx.lineWidth = 3;
    for (let p = 0; p < w; p += 32) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(w, p);
      ctx.stroke();
    }
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 0);
    ctx.lineTo(w * 0.5, h);
    ctx.stroke();
  };
  makeLivTex('neon_grid_cyan', (ctx, w, h) => drawNeonGrid(ctx, w, h, '#04121f', '#06b6d4', '#67e8f9'));
  makeLivTex('neon_grid_pink', (ctx, w, h) => drawNeonGrid(ctx, w, h, '#19061a', '#ec4899', '#f472b6'));
  makeLivTex('neon_grid_lime', (ctx, w, h) => drawNeonGrid(ctx, w, h, '#061a10', '#22c55e', '#86efac'));
  makeLivTex('neon_ultraviolet', (ctx, w, h) => drawNeonGrid(ctx, w, h, '#15082b', '#8b5cf6', '#f0abfc'));
  makeLivTex('neon_inferno', (ctx, w, h) => drawNeonGrid(ctx, w, h, '#1c0606', '#ef4444', '#fb923c'));

  // ANIMATED LIVERY TEXTURES (UV-scrolled smoothly in engine.js with zero per-frame redraws!)
  makeLivTex('anim_magma', (ctx, w, h) => {
    ctx.fillStyle = '#180503';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) {
      const y = (i / 14) * h;
      const grd = ctx.createLinearGradient(0, y, w, y + 26);
      grd.addColorStop(0, '#7f1d1d');
      grd.addColorStop(0.35, '#f97316');
      grd.addColorStop(0.55, '#fde047');
      grd.addColorStop(0.75, '#dc2626');
      grd.addColorStop(1, '#450a0a');
      ctx.strokeStyle = grd;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.33, y + 26, w * 0.66, y - 26, w, y);
      ctx.stroke();
    }
  });
  makeLivTex('anim_circuit', (ctx, w, h) => {
    ctx.fillStyle = '#03121e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#0ea5e9';
    ctx.lineWidth = 4;
    for (let i = 16; i < h; i += 32) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(w * 0.35, i);
      ctx.lineTo(w * 0.45, i + 12);
      ctx.lineTo(w * 0.78, i + 12);
      ctx.lineTo(w, i);
      ctx.stroke();
      ctx.fillStyle = '#7dd3fc';
      ctx.beginPath();
      ctx.arc(w * 0.45, i + 12, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  makeLivTex('anim_holo', (ctx, w, h) => {
    const grd = ctx.createLinearGradient(0, 0, w, h);
    grd.addColorStop(0, '#38bdf8');
    grd.addColorStop(0.25, '#a855f7');
    grd.addColorStop(0.5, '#f472b6');
    grd.addColorStop(0.75, '#22d3ee');
    grd.addColorStop(1, '#38bdf8');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.34)';
    ctx.lineWidth = 3;
    for (let i = -w; i < w * 2; i += 24) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h, h);
      ctx.stroke();
    }
  });
  makeLivTex('anim_storm', (ctx, w, h) => {
    ctx.fillStyle = '#0b081f';
    ctx.fillRect(0, 0, w, h);
    for (let b = 0; b < 8; b++) {
      ctx.strokeStyle = b % 2 === 0 ? '#c084fc' : '#38bdf8';
      ctx.lineWidth = b % 2 === 0 ? 5 : 2.5;
      ctx.beginPath();
      let lx = (b * 37) % w;
      ctx.moveTo(lx, 0);
      for (let y = 32; y <= h; y += 32) {
        lx = (lx + ((y + b * 17) % 2 === 0 ? 22 : -18) + w) % w;
        ctx.lineTo(lx, y);
      }
      ctx.stroke();
    }
  });
  makeLivTex('anim_galaxy', (ctx, w, h) => {
    const grd = ctx.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, w * 0.72);
    grd.addColorStop(0, '#ec4899');
    grd.addColorStop(0.38, '#6d28d9');
    grd.addColorStop(0.72, '#1e1b4b');
    grd.addColorStop(1, '#020617');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, w, h);
    for (let s = 0; s < 140; s++) {
      const sx = (s * 73) % w;
      const sy = (s * 131) % h;
      const sr = s % 5 === 0 ? 2.4 : 1.1;
      ctx.fillStyle = s % 4 === 0 ? '#38bdf8' : s % 3 === 0 ? '#f472b6' : '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  makeLivTex('anim_matrix', (ctx, w, h) => {
    ctx.fillStyle = '#020b05';
    ctx.fillRect(0, 0, w, h);
    ctx.font = 'bold 14px monospace';
    for (let x = 6; x < w; x += 18) {
      for (let y = 14; y < h; y += 18) {
        const bright = ((x + y * 3) % 7 === 0);
        ctx.fillStyle = bright ? '#bbf7d0' : '#22c55e';
        ctx.fillText(String.fromCharCode(48 + ((x * 7 + y * 13) % 42)), x, y);
      }
    }
  });
  makeLivTex('anim_lava_gold', (ctx, w, h) => {
    ctx.fillStyle = '#141210';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 12; i++) {
      const y = (i / 12) * h;
      const grd = ctx.createLinearGradient(0, y, w, y + 20);
      grd.addColorStop(0, '#78350f');
      grd.addColorStop(0.45, '#f59e0b');
      grd.addColorStop(0.6, '#fef9c3');
      grd.addColorStop(1, '#92400e');
      ctx.strokeStyle = grd;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.3, y - 22, w * 0.7, y + 22, w, y);
      ctx.stroke();
    }
  });

  return TEX;
}

