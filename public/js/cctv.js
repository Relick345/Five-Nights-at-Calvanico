import * as THREE from 'three';
import { CCTV_CAMERAS } from './config.js';

export class LiveCCTVSystem {
  constructor(displayCanvas) {
    this.displayCanvas = displayCanvas;
    this.ctx = displayCanvas.getContext('2d');
    this.activeCamIndex = 0;
    this.cam = new THREE.PerspectiveCamera(68, displayCanvas.width / displayCanvas.height, 0.2, 55);
    this.cam.rotation.order = 'YXZ';
    this.rt = new THREE.WebGLRenderTarget(320, 200);
    this.pixelBuf = new Uint8Array(320 * 200 * 4);
    this.imgData = this.ctx.createImageData(320, 200);
    this.lastRenderTime = 0;
  }

  setCamera(index) {
    this.activeCamIndex = ((index % CCTV_CAMERAS.length) + CCTV_CAMERAS.length) % CCTV_CAMERAS.length;
    return CCTV_CAMERAS[this.activeCamIndex];
  }

  getActiveCamera() {
    return CCTV_CAMERAS[this.activeCamIndex];
  }

  renderLiveFeed(renderer, scene, now, hasSignalInterference = false) {
    // Throttle offscreen readback to ~14 FPS for crisp zero-lag performance
    if (now - this.lastRenderTime < 70) return;
    this.lastRenderTime = now;

    const cfg = CCTV_CAMERAS[this.activeCamIndex];
    const sweep = Math.sin(now * 0.0007 + cfg.id * 1.4) * 0.35;
    this.cam.position.set(cfg.x, cfg.y, cfg.z);
    this.cam.rotation.y = cfg.yaw + sweep;
    this.cam.rotation.x = cfg.pitch;

    const prevTarget = renderer.getRenderTarget();
    const prevFog = scene.fog;
    // Slightly boost visibility on night-vision CCTV
    if (scene.fog) scene.fog = new THREE.FogExp2(0x031108, 0.036);

    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(scene, this.cam);
    renderer.readRenderTargetPixels(this.rt, 0, 0, 320, 200, this.pixelBuf);

    scene.fog = prevFog;
    renderer.setRenderTarget(prevTarget);

    // Flip Y & apply green night-vision CRT + scanlines
    const dst = this.imgData.data;
    const src = this.pixelBuf;
    for (let y = 0; y < 200; y++) {
      const srcY = 199 - y;
      const scan = y % 2 === 0 ? 0.82 : 1.05;
      const tearShift = hasSignalInterference && Math.random() < 0.08 ? Math.floor((Math.random() - 0.5) * 18) : 0;
      for (let x = 0; x < 320; x++) {
        const sx = Math.max(0, Math.min(319, x + tearShift));
        const si = (srcY * 320 + sx) * 4;
        const di = (y * 320 + x) * 4;
        const lum = (src[si] * 0.299 + src[si + 1] * 0.587 + src[si + 2] * 0.114) * 2.15 * scan;
        const noise = (Math.random() - 0.5) * (hasSignalInterference ? 55 : 16);
        dst[di] = Math.min(255, Math.max(0, lum * 0.25 + 6 + noise));
        dst[di + 1] = Math.min(255, Math.max(0, lum * 1.15 + 14 + noise));
        dst[di + 2] = Math.min(255, Math.max(0, lum * 0.35 + 8 + noise));
        dst[di + 3] = 255;
      }
    }
    this.ctx.putImageData(this.imgData, 0, 0);

    // Overlay REC HUD
    this.ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    this.ctx.fillRect(0, 0, 320, 22);
    this.ctx.fillStyle = '#4eff8f';
    this.ctx.font = 'bold 11px monospace';
    this.ctx.fillText(cfg.name, 8, 15);
    if (Math.floor(now / 500) % 2 === 0) {
      this.ctx.fillStyle = '#ff3b3b';
      this.ctx.beginPath();
      this.ctx.arc(276, 11, 4, 0, Math.PI * 2);
      this.ctx.fill();
    }
    this.ctx.fillStyle = '#e2e8f0';
    this.ctx.fillText('REC', 284, 15);
  }
}
