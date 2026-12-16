import * as THREE from 'three';

function makeCanvasTex(width, height, drawFn, { repeat = null, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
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

export async function createAllTextures(onProgress) {
  const TEX = {};

  TEX.floor = makeCanvasTex(512, 512, (ctx) => {
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const even = (x + y) % 2 === 0;
        ctx.fillStyle = even ? '#13131b' : '#b7b0bc';
        ctx.fillRect(x * 64, y * 64, 64, 64);
        ctx.fillStyle = even ? 'rgba(0,0,0,0.34)' : 'rgba(55,45,38,0.20)';
        ctx.fillRect(x * 64 + ((x * 13) % 18), y * 64 + ((y * 17) % 18), 40, 36);
        ctx.strokeStyle = '#060609';
        ctx.lineWidth = 3;
        ctx.strokeRect(x * 64, y * 64, 64, 64);
      }
    }
  }, { repeat: [20, 20], srgb: true });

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

  // Calvanico institutional brick + dark wainscoting + "VIETATO FUMARE" accent
  TEX.wall = makeCanvasTex(512, 512, (ctx) => {
    // Upper red-brown weathered brick (inspired by the uploaded classroom brick photo!)
    ctx.fillStyle = '#3c2520';
    ctx.fillRect(0, 0, 512, 260);
    for (let row = 0; row < 10; row++) {
      const offset = (row % 2) * 32;
      for (let col = -1; col < 9; col++) {
        const shade = 52 + ((row * 17 + col * 31) % 22);
        ctx.fillStyle = `rgb(${shade + 22}, ${shade - 4}, ${shade - 10})`;
        ctx.fillRect(col * 64 + offset + 3, row * 26 + 3, 58, 20);
      }
    }
    // Checkered FNAF trim band
    for (let x = 0; x < 16; x++) {
      for (let y = 0; y < 2; y++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#111116' : '#d8d4dc';
        ctx.fillRect(x * 32, 268 + y * 22, 32, 22);
      }
    }
    ctx.fillStyle = '#8b1616';
    ctx.fillRect(0, 260, 512, 8);
    ctx.fillRect(0, 312, 512, 8);
    // Lower dark dado paneling
    ctx.fillStyle = '#18161f';
    ctx.fillRect(0, 320, 512, 192);
    ctx.strokeStyle = '#09080c';
    ctx.lineWidth = 4;
    for (let x = 0; x < 512; x += 64) ctx.strokeRect(x, 320, 64, 192);
    // Grime overlay
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.02)';
      ctx.fillRect((i * 73) % 512, (i * 41) % 512, 5, 5);
    }
  }, { repeat: [1, 1], srgb: true });

  TEX.grimeBump = makeCanvasTex(128, 128, (ctx) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 800; i++) {
      const v = 95 + ((i * 37) % 70);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect((i * 53) % 128, (i * 29) % 128, 3, 3);
    }
  }, { repeat: [2, 2], srgb: false });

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

  // Lavagna "VOTO = 0 -" tratta dalla foto di Prof. Voto=0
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
    ctx.fillStyle = 'rgba(255, 110, 110, 0.8)';
    ctx.fillText('NESSUNA PIETÀ', 290, 226);
  }, { srgb: true });

  // Cartello "VIETATO FUMARE" (presente dietro Zio Benni!)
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

  // Diva Gaudieri blue sequin dress texture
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
    ctx.fillStyle = '#12131c';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#181a24' : '#141620';
        ctx.fillRect(x * 64 + 2, y * 64 + 2, 60, 60);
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
    ['face_gaudieri', './assets/faces/gaudieri_face.png'],
    ['face_votozero', './assets/faces/votozero_face.png'],
    ['face_ziobenni', './assets/faces/ziobenni_face.png'],
    ['face_neko', './assets/faces/neko_face.png'],
    ['face_diva_open', './assets/faces/diva_open_face.png'],
    ['face_diva_closed', './assets/faces/diva_closed_face.png'],
    ['poster_gtg_cover', './assets/posters/poster_gtg_cover.jpg'],
    ['poster_fng_dark', './assets/posters/poster_fng_dark.jpg'],
    ['poster_fng_smile', './assets/posters/poster_fng_smile.jpg'],
    ['poster_ziobenni_stage', './assets/posters/poster_ziobenni_stage.jpg'],
    ['poster_votozero', './assets/posters/poster_votozero.jpg'],
  ];

  let done = 0;
  await Promise.all(
    assetList.map(
      ([key, url]) =>
        new Promise((resolve) => {
          loader.load(
            url,
            (tex) => {
              tex.colorSpace = THREE.SRGBColorSpace;
              tex.anisotropy = 4;
              TEX[key] = tex;
              done++;
              if (onProgress) onProgress(done / assetList.length);
              resolve();
            },
            undefined,
            () => {
              done++;
              if (onProgress) onProgress(done / assetList.length);
              resolve();
            }
          );
        })
    )
  );

  return TEX;
}
