import * as THREE from 'three';
import { CCTV_CAMERAS } from './config.js';

// Zero-Freeze High-FPS Live CCTV System:
// - Uses engine's pre-added cctvNvLight (NEVER calls scene.add at runtime -> ZERO shader recompile freeze!)
// - Pre-bakes CRT scanlines, green wash & targeting brackets once onto an offscreen canvas (1 drawImage per frame!)
// - Supports dramatic punch-down camera smash & permanent TV no-signal static snow!
export class LiveCCTVSystem {
  constructor(canvasEl) {
    this.canvas = canvasEl;
    this.ctx = canvasEl.getContext('2d');
    this.activeIdx = 0;
    this.manualPan = 0;
    this.manualMode = false;
    this.cam = new THREE.PerspectiveCamera(80, window.innerWidth / window.innerHeight, 0.15, 76);
    this.cam.rotation.order = 'YXZ';
    this._lastHudDraw = 0;
    this._crtCache = null;
    this._crtW = 0;
    this._crtH = 0;
    this._staticCanvas = null;
    this._staticCtx = null;
    this._staticImg = null;
    this._lastDetection = { motionDetected: false, detectedNames: [], broken: false };
  }

  get activeCamIndex() {
    return this.activeIdx;
  }

  setCamera(idx) {
    if (!CCTV_CAMERAS.length) return;
    this.activeIdx = ((idx % CCTV_CAMERAS.length) + CCTV_CAMERAS.length) % CCTV_CAMERAS.length;
    this.manualPan = 0;
    this.manualMode = false;
    this._lastHudDraw = 0;
  }

  panBy(deltaRad) {
    this.manualMode = true;
    this.manualPan = Math.max(-0.95, Math.min(0.95, this.manualPan + deltaRad));
    this._lastHudDraw = 0;
  }

  resetPan() {
    this.manualPan = 0;
    this.manualMode = false;
    this._lastHudDraw = 0;
  }

  getActiveCamera() {
    return CCTV_CAMERAS[this.activeIdx] || CCTV_CAMERAS[0];
  }

  _ensureCrtCache(cw, ch) {
    if (this._crtCache && this._crtW === cw && this._crtH === ch) return;
    this._crtW = cw;
    this._crtH = ch;
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext('2d');

    // Clean crisp green night-vision tint wash (never muddy!)
    ctx.fillStyle = 'rgba(10, 48, 24, 0.14)';
    ctx.fillRect(0, 0, cw, ch);

    // Subtle pre-baked CRT scanlines
    ctx.fillStyle = 'rgba(0, 12, 4, 0.14)';
    for (let y = 0; y < ch; y += 4) {
      ctx.fillRect(0, y, cw, 1.2);
    }

    // Soft edge vignette
    const vig = ctx.createRadialGradient(cw * 0.5, ch * 0.5, Math.min(cw, ch) * 0.34, cw * 0.5, ch * 0.5, Math.max(cw, ch) * 0.68);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,10,4,0.36)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, cw, ch);

    // Corner targeting brackets
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.8)';
    ctx.lineWidth = 2;
    const m = 16;
    const bl = 22;
    ctx.beginPath();
    ctx.moveTo(m, m + bl);
    ctx.lineTo(m, m);
    ctx.lineTo(m + bl, m);
    ctx.moveTo(cw - m - bl, m);
    ctx.lineTo(cw - m, m);
    ctx.lineTo(cw - m, m + bl);
    ctx.moveTo(m, ch - m - bl);
    ctx.lineTo(m, ch - m);
    ctx.lineTo(m + bl, ch - m);
    ctx.moveTo(cw - m - bl, ch - m);
    ctx.lineTo(cw - m, ch - m);
    ctx.lineTo(cw - m, ch - m - bl);
    ctx.stroke();

    this._crtCache = c;
  }

  _drawNoSignalStatic(cfg, now, punchedBy = '') {
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    if (!this._staticCanvas) {
      this._staticCanvas = document.createElement('canvas');
      this._staticCanvas.width = 160;
      this._staticCanvas.height = 96;
      this._staticCtx = this._staticCanvas.getContext('2d');
      this._staticImg = this._staticCtx.createImageData(160, 96);
    }

    // Fast TV snow static noise generation
    const data = this._staticImg.data;
    for (let i = 0; i < data.length; i += 4) {
      const v = (Math.random() * 235) | 0;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = Math.min(255, v + 8);
      data[i + 3] = 255;
    }
    this._staticCtx.putImageData(this._staticImg, 0, 0);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this._staticCanvas, 0, 0, cw, ch);

    // Horizontal analog TV tear bands
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    for (let b = 0; b < 5; b++) {
      const by = ((now * (0.14 + b * 0.04) + b * 97) % (ch + 20)) - 10;
      ctx.fillRect(0, by, cw, 3 + (b % 3) * 3);
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    for (let y = 0; y < ch; y += 4) {
      ctx.fillRect(0, y, cw, 1.5);
    }

    // Center "NO SIGNAL" card
    const bw = Math.min(cw - 40, 440);
    const bh = 128;
    const bx = (cw - bw) * 0.5;
    const by = (ch - bh) * 0.5;
    ctx.fillStyle = 'rgba(6, 8, 14, 0.88)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = Math.floor(now / 360) % 2 === 0 ? '#ef4444' : '#991b1b';
    ctx.lineWidth = 3;
    ctx.strokeRect(bx, by, bw, bh);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ef4444';
    ctx.font = 'bold 28px monospace';
    ctx.fillText('✖  NO SIGNAL  ✖', cw * 0.5, by + 44);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(`CAM ${this.activeIdx + 1} · ${cfg.name} — DISTRUTTA`, cw * 0.5, by + 76);

    ctx.fillStyle = '#fca5a5';
    ctx.font = '12px monospace';
    const sub = punchedBy
      ? `ABBATTUTA DA ${punchedBy.toUpperCase()} · AUDIO NON DISPONIBILE`
      : 'SEGNALE ASSENTE · IMPOSSIBILE EMETTERE SUONI';
    ctx.fillText(sub, cw * 0.5, by + 104);
    ctx.restore();
  }

  renderLiveFeed(renderer, scene, now, hasGlitch = false, nvLight = null, entities = null, engine = null, camState = null) {
    const cfg = this.getActiveCamera();
    if (!cfg || !renderer || !scene) return this._lastDetection;

    const isPunching = Boolean(camState && camState.punchUntil && now < camState.punchUntil);
    const isBroken = Boolean(camState && camState.broken && !isPunching);

    // If camera is permanently destroyed, render pure TV no-signal static (no 3D feed!)
    if (isBroken) {
      if (now - this._lastHudDraw >= 45) {
        this._lastHudDraw = now;
        this._drawNoSignalStatic(cfg, now, camState.punchedBy || '');
      }
      this._lastDetection = { motionDetected: false, detectedNames: [], broken: true };
      return this._lastDetection;
    }

    const w = renderer.domElement.clientWidth || window.innerWidth;
    const h = renderer.domElement.clientHeight || window.innerHeight;
    const aspect = w / Math.max(1, h);
    if (Math.abs(this.cam.aspect - aspect) > 0.01) {
      this.cam.aspect = aspect;
      this.cam.updateProjectionMatrix();
    }

    // Smooth auto-pan OR manual player pan — or violent punch-down impact fall!
    const autoPan = Math.sin(now * 0.00052 + cfg.id * 1.7) * 0.32;
    let yaw = (cfg.yaw ?? 0) + (this.manualMode ? this.manualPan : autoPan);
    let pitch = cfg.pitch ?? -0.26;
    let roll = 0;
    let camY = cfg.y;
    if (isPunching) {
      const rem = Math.max(0, (camState.punchUntil - now) / 1350);
      const prog = 1 - rem;
      const shake = (1 - prog * 0.4) * 0.24;
      yaw += (Math.random() - 0.5) * shake;
      pitch = pitch - prog * 1.05 + (Math.random() - 0.5) * shake;
      roll = prog * 0.72 + (Math.random() - 0.5) * shake;
      camY = cfg.y - prog * 0.85;
    }
    this.cam.position.set(cfg.x, camY, cfg.z);
    this.cam.rotation.set(pitch, yaw, roll);

    // Temporary Night-Vision illumination boost so CCTV is always crystal-clear even in blackout darkness!
    const prevAmbient = engine && engine.ambientHemi ? engine.ambientHemi.intensity : null;
    const prevEnv = typeof scene.environmentIntensity === 'number' ? scene.environmentIntensity : null;
    const prevFog = scene.fog && typeof scene.fog.density === 'number' ? scene.fog.density : null;
    if (engine && engine.ambientHemi) {
      engine.ambientHemi.intensity = Math.max(prevAmbient, 0.62);
    }
    if (prevEnv !== null) {
      scene.environmentIntensity = Math.max(prevEnv, 0.38);
    }
    if (prevFog !== null) {
      scene.fog.density = Math.min(prevFog, 0.02);
    }
    if (nvLight) {
      nvLight.position.set(cfg.x, cfg.y - 0.12, cfg.z);
      nvLight.intensity = isPunching ? 55 : 34;
    }

    renderer.render(scene, this.cam);

    // Restore exact gameplay darkness immediately after CCTV render
    if (nvLight) nvLight.intensity = 0;
    if (engine && engine.ambientHemi && prevAmbient !== null) engine.ambientHemi.intensity = prevAmbient;
    if (prevEnv !== null) scene.environmentIntensity = prevEnv;
    if (prevFog !== null) scene.fog.density = prevFog;

    // Live animatronic motion detection inside active camera cone
    const detectedNames = [];
    if (Array.isArray(entities) && entities.length > 0) {
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      for (const ent of entities) {
        if (!ent || ent.ko || ent.koTimer > 0) continue;
        const dx = ent.x - cfg.x;
        const dz = ent.z - cfg.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.2 && dist <= 23) {
          const dot = (dx / dist) * fx + (dz / dist) * fz;
          if (dot > 0.36) {
            detectedNames.push(ent.name || ent.id);
          }
        }
      }
    }
    const motionDetected = detectedNames.length > 0;
    this._lastDetection = { motionDetected, detectedNames, broken: false };

    // Throttle lightweight 2D HUD overlay to ~18 Hz (faster during punch)
    if (!isPunching && now - this._lastHudDraw < 55) return this._lastDetection;
    this._lastHudDraw = now;

    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    this._ensureCrtCache(cw, ch);

    ctx.clearRect(0, 0, cw, ch);
    ctx.drawImage(this._crtCache, 0, 0);

    // Rolling refresh bar
    const sweepY = ((now * 0.065) % (ch + 36)) - 18;
    ctx.fillStyle = 'rgba(134, 239, 172, 0.08)';
    ctx.fillRect(0, sweepY, cw, 16);

    // Subtle interference glitch bars when animatronics are close, spotted, or punching the camera!
    if (hasGlitch || motionDetected || isPunching) {
      ctx.fillStyle = isPunching
        ? 'rgba(255, 80, 40, 0.45)'
        : motionDetected
          ? 'rgba(248, 113, 113, 0.24)'
          : 'rgba(220, 255, 225, 0.28)';
      const count = isPunching ? 14 : motionDetected ? 4 : 5;
      for (let i = 0; i < count; i++) {
        const gy = Math.random() * ch;
        ctx.fillRect(0, gy, cw, isPunching ? 4 + Math.random() * 14 : 2 + Math.random() * 5);
      }
    }

    const m = 16;
    // Camera title & live REC indicator
    ctx.fillStyle = 'rgba(5, 14, 8, 0.78)';
    ctx.fillRect(m + 8, m + 8, 336, 28);
    ctx.fillStyle = isPunching ? '#ef4444' : '#4ade80';
    ctx.font = 'bold 13px monospace';
    const panTag = this.manualMode ? ' [MAN]' : ' [AUTO]';
    const suspTag = camState && camState.lureUses === 1 ? ' · ⚠ SOSPETTA' : '';
    ctx.fillText(`● LIVE  CAM ${this.activeIdx + 1} · ${cfg.name}${panTag}${suspTag}`, m + 16, m + 26);

    if (isPunching) {
      ctx.save();
      ctx.fillStyle = 'rgba(185, 28, 28, 0.9)';
      ctx.fillRect(cw * 0.5 - 220, ch * 0.5 - 32, 440, 64);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.strokeRect(cw * 0.5 - 220, ch * 0.5 - 32, 440, 64);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = 'bold 20px monospace';
      ctx.fillText(`💥 ${(camState.punchedBy || 'ANIMATRONIC').toUpperCase()} HA COLPITO LA CAM!`, cw * 0.5, ch * 0.5 + 7);
      ctx.restore();
    } else if (motionDetected) {
      const pulse = Math.floor(now / 320) % 2 === 0;
      ctx.fillStyle = pulse ? 'rgba(185, 28, 28, 0.88)' : 'rgba(127, 29, 29, 0.72)';
      ctx.fillRect(m + 8, m + 42, 330, 26);
      ctx.fillStyle = '#fef2f2';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(`⚠ MOVIMENTO: ${detectedNames.slice(0, 2).join(', ')}`, m + 16, m + 59);
    }

    const d = new Date();
    const ts = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(
      d.getSeconds()
    ).padStart(2, '0')}`;
    ctx.fillStyle = 'rgba(5, 14, 8, 0.78)';
    ctx.fillRect(cw - m - 122, m + 8, 114, 28);
    if (Math.floor(now / 520) % 2 === 0) {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(cw - m - 106, m + 22, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#dcfce7';
    ctx.fillText(`REC ${ts}`, cw - m - 94, m + 26);
    return this._lastDetection;
  }
}
