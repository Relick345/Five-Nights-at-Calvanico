import * as THREE from 'three';
import { CCTV_CAMERAS } from './config.js';

// Zero-Freeze High-FPS Live CCTV System:
// - Uses engine's pre-added cctvNvLight (NEVER calls scene.add at runtime -> ZERO shader recompile freeze!)
// - Pre-bakes CRT scanlines, green wash & targeting brackets once onto an offscreen canvas (1 drawImage per frame!)
export class LiveCCTVSystem {
  constructor(canvasEl) {
    this.canvas = canvasEl;
    this.ctx = canvasEl.getContext('2d');
    this.activeIdx = 0;
    this.cam = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.15, 72);
    this.cam.rotation.order = 'YXZ';
    this._lastHudDraw = 0;
    this._crtCache = null;
    this._crtW = 0;
    this._crtH = 0;
  }

  get activeCamIndex() {
    return this.activeIdx;
  }

  setCamera(idx) {
    if (!CCTV_CAMERAS.length) return;
    this.activeIdx = ((idx % CCTV_CAMERAS.length) + CCTV_CAMERAS.length) % CCTV_CAMERAS.length;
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

    // Subtle green night-vision tint wash
    ctx.fillStyle = 'rgba(10, 46, 22, 0.22)';
    ctx.fillRect(0, 0, cw, ch);

    // Pre-baked CRT scanlines (zero per-frame loop!)
    ctx.fillStyle = 'rgba(0, 12, 4, 0.22)';
    for (let y = 0; y < ch; y += 4) {
      ctx.fillRect(0, y, cw, 1.5);
    }

    // Subtle edge vignette
    const vig = ctx.createRadialGradient(cw * 0.5, ch * 0.5, Math.min(cw, ch) * 0.28, cw * 0.5, ch * 0.5, Math.max(cw, ch) * 0.65);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,10,4,0.46)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, cw, ch);

    // Corner targeting brackets
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.78)';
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

  renderLiveFeed(renderer, scene, now, hasGlitch = false, nvLight = null) {
    const cfg = this.getActiveCamera();
    if (!cfg || !renderer || !scene) return;

    const w = renderer.domElement.clientWidth || window.innerWidth;
    const h = renderer.domElement.clientHeight || window.innerHeight;
    const aspect = w / Math.max(1, h);
    if (Math.abs(this.cam.aspect - aspect) > 0.01) {
      this.cam.aspect = aspect;
      this.cam.updateProjectionMatrix();
    }

    // Smooth security camera pan
    const pan = Math.sin(now * 0.00052 + cfg.id * 1.7) * 0.28;
    this.cam.position.set(cfg.x, cfg.y, cfg.z);
    this.cam.rotation.set(cfg.pitch ?? -0.28, (cfg.yaw ?? 0) + pan, 0);

    // Use permanent pre-added scene NV light (ZERO scene.add / shader recompile freeze!)
    if (nvLight) {
      nvLight.position.set(cfg.x, cfg.y - 0.15, cfg.z);
      nvLight.intensity = 18;
    }

    renderer.render(scene, this.cam);

    if (nvLight) {
      nvLight.intensity = 0;
    }

    // Throttle lightweight 2D HUD overlay to ~18 Hz
    if (now - this._lastHudDraw < 55) return;
    this._lastHudDraw = now;

    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    this._ensureCrtCache(cw, ch);

    ctx.clearRect(0, 0, cw, ch);
    ctx.drawImage(this._crtCache, 0, 0);

    // Rolling refresh bar
    const sweepY = ((now * 0.065) % (ch + 36)) - 18;
    ctx.fillStyle = 'rgba(134, 239, 172, 0.09)';
    ctx.fillRect(0, sweepY, cw, 16);

    // Interference glitch bars when animatronics are close
    if (hasGlitch) {
      ctx.fillStyle = 'rgba(220, 255, 225, 0.34)';
      for (let i = 0; i < 6; i++) {
        const gy = Math.random() * ch;
        ctx.fillRect(0, gy, cw, 2 + Math.random() * 6);
      }
    }

    const m = 16;
    // Camera title & live REC indicator
    ctx.fillStyle = 'rgba(5, 14, 8, 0.72)';
    ctx.fillRect(m + 8, m + 8, 272, 28);
    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(`● LIVE  CAM ${this.activeIdx + 1} · ${cfg.name}`, m + 16, m + 26);

    const d = new Date();
    const ts = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(
      d.getSeconds()
    ).padStart(2, '0')}`;
    ctx.fillStyle = 'rgba(5, 14, 8, 0.72)';
    ctx.fillRect(cw - m - 122, m + 8, 114, 28);
    if (Math.floor(now / 520) % 2 === 0) {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(cw - m - 106, m + 22, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#dcfce7';
    ctx.fillText(`REC ${ts}`, cw - m - 94, m + 26);
  }
}
