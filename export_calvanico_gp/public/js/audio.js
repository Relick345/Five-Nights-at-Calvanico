let audioCtx = null;
let masterGain = null;
let droneGain = null;
let noiseBuf = null;
let isMuted = false;
let musicStep = 0;
let lastMusicTick = 0;
let lastHeartbeat = 0;

const LOBBY_MELODY = [659.25, 493.88, 523.25, 440.0, 659.25, 587.33, 493.88, 392.0];
const EERIE_NOTES = [293.66, 0, 311.13, 0, 261.63, 0, 0, 246.94];

export function ensureAudio() {
  if (!audioCtx) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    audioCtx = new AudioCtor();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = isMuted ? 0 : 0.78;
    masterGain.connect(audioCtx.destination);

    noiseBuf = audioCtx.createBuffer(1, audioCtx.sampleRate * 0.75, audioCtx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    droneGain = audioCtx.createGain();
    droneGain.gain.value = 0.04;
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 135;
    droneGain.connect(filter);
    filter.connect(masterGain);

    const osc1 = audioCtx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 41.2;
    const osc2 = audioCtx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 61.8;
    osc1.connect(droneGain);
    osc2.connect(droneGain);
    osc1.start();
    osc2.start();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
}

export function getMuted() {
  return isMuted;
}

export function toggleMute() {
  isMuted = !isMuted;
  if (masterGain) masterGain.gain.value = isMuted ? 0 : 0.78;
  return isMuted;
}

export function playTone(freq, duration, type = 'sine', vol = 0.2, detune = 0) {
  if (!audioCtx || isMuted) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (detune) osc.detune.setValueAtTime(detune, now);
  gain.gain.setValueAtTime(vol, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + duration);
}

function playNoiseBurst(duration, cutoffHz, vol = 0.35, filterType = 'lowpass') {
  if (!audioCtx || !noiseBuf || isMuted) return;
  const now = audioCtx.currentTime;
  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuf;
  const filter = audioCtx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(cutoffHz, now);
  filter.frequency.exponentialRampToValueAtTime(Math.max(80, cutoffHz * 0.2), now + duration);
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(vol, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);
  src.start(now);
  src.stop(now + duration);
}

export function playShotgunBlast() {
  ensureAudio();
  playNoiseBurst(0.46, 2800, 0.74, 'lowpass');
  playNoiseBurst(0.16, 4800, 0.34, 'highpass');
  playTone(82, 0.28, 'sawtooth', 0.56);
  playTone(46, 0.36, 'triangle', 0.54);
  setTimeout(() => {
    playNoiseBurst(0.08, 3400, 0.19, 'bandpass');
    playTone(350, 0.06, 'square', 0.12);
  }, 340);
  setTimeout(() => {
    playNoiseBurst(0.08, 2900, 0.21, 'bandpass');
    playTone(480, 0.06, 'square', 0.12);
  }, 460);
}

export function playDoubleBarrelBlast() {
  ensureAudio();
  playNoiseBurst(0.55, 2200, 0.85, 'lowpass');
  playNoiseBurst(0.22, 5400, 0.4, 'highpass');
  playTone(64, 0.38, 'sawtooth', 0.65);
  playTone(38, 0.45, 'triangle', 0.62);
  setTimeout(() => playNoiseBurst(0.12, 2400, 0.3, 'bandpass'), 55);
}

export function playRPGLaunch() {
  ensureAudio();
  playNoiseBurst(0.55, 1600, 0.55, 'bandpass');
  playTone(140, 0.35, 'sawtooth', 0.36);
  setTimeout(() => playNoiseBurst(0.32, 900, 0.35, 'lowpass'), 120);
}

export function playRPGExplosion() {
  ensureAudio();
  playNoiseBurst(0.72, 1200, 0.88, 'lowpass');
  playNoiseBurst(0.28, 3800, 0.44, 'bandpass');
  playTone(54, 0.62, 'sawtooth', 0.7);
  playTone(34, 0.7, 'triangle', 0.68);
  setTimeout(() => playNoiseBurst(0.38, 700, 0.46, 'lowpass'), 110);
}

export function playBowRelease() {
  ensureAudio();
  playTone(280, 0.18, 'triangle', 0.26);
  setTimeout(() => playTone(190, 0.16, 'sine', 0.2), 45);
  playNoiseBurst(0.12, 3200, 0.14, 'highpass');
}

export function playDaggerSlash() {
  ensureAudio();
  playNoiseBurst(0.11, 4400, 0.22, 'highpass');
  playTone(680, 0.08, 'triangle', 0.14);
}

export function playBatCrack() {
  ensureAudio();
  playNoiseBurst(0.16, 1800, 0.48, 'bandpass');
  playTone(130, 0.18, 'sawtooth', 0.42);
  playTone(420, 0.09, 'square', 0.25);
}

export function playKnucklesPunch() {
  ensureAudio();
  playNoiseBurst(0.12, 950, 0.42, 'lowpass');
  playTone(95, 0.14, 'triangle', 0.44);
}

export function playEMPPulse() {
  ensureAudio();
  playTone(980, 0.35, 'sawtooth', 0.32, -180);
  playTone(220, 0.52, 'sine', 0.46);
  playNoiseBurst(0.36, 4800, 0.36, 'bandpass');
  setTimeout(() => playTone(95, 0.42, 'triangle', 0.44), 120);
}

export function playEnergyDrinkPop() {
  ensureAudio();
  playNoiseBurst(0.08, 5200, 0.24, 'highpass');
  setTimeout(() => playNoiseBurst(0.28, 3600, 0.16, 'bandpass'), 70);
  setTimeout(() => playTone(520, 0.14, 'sine', 0.2), 140);
  setTimeout(() => playTone(780, 0.2, 'sine', 0.24), 240);
}

export function playPropGrab() {
  ensureAudio();
  playTone(260, 0.07, 'triangle', 0.16);
  setTimeout(() => playTone(380, 0.08, 'triangle', 0.15), 55);
}

export function playPropThrow() {
  ensureAudio();
  playNoiseBurst(0.16, 1500, 0.24, 'bandpass');
  playTone(240, 0.13, 'sine', 0.16);
}

export function playPropShatter(kind = 'wood') {
  ensureAudio();
  if (kind === 'glass') {
    playNoiseBurst(0.32, 6200, 0.48, 'highpass');
    for (let i = 0; i < 4; i++) {
      setTimeout(() => playTone(1650 + Math.random() * 1400, 0.08, 'sine', 0.15), i * 35);
    }
  } else if (kind === 'boom') {
    playRPGExplosion();
  } else if (kind === 'metal') {
    playNoiseBurst(0.22, 3200, 0.38, 'bandpass');
    playTone(460, 0.28, 'square', 0.24, 30);
    setTimeout(() => playTone(310, 0.24, 'sawtooth', 0.2), 55);
  } else {
    playNoiseBurst(0.24, 1400, 0.44, 'lowpass');
    playTone(145, 0.16, 'sawtooth', 0.34);
    setTimeout(() => playTone(92, 0.14, 'triangle', 0.28), 45);
  }
}

export function playGiantStomp(intensity = 0.6) {
  if (!audioCtx || isMuted) return;
  const v = Math.min(0.6, Math.max(0.08, intensity * 0.52));
  playTone(46, 0.24, 'sine', v);
  playNoiseBurst(0.16, 380, v * 0.72, 'lowpass');
}

export function playFusePowerOn() {
  ensureAudio();
  playTone(110, 0.22, 'square', 0.28);
  playNoiseBurst(0.18, 2800, 0.22, 'bandpass');
  setTimeout(() => playTone(220, 0.3, 'sawtooth', 0.22), 120);
  setTimeout(() => playTone(440, 0.45, 'triangle', 0.26), 240);
  setTimeout(() => playTone(660, 0.38, 'sine', 0.2), 360);
}

export function playFriendlyFireAlert() {
  ensureAudio();
  playTone(320, 0.12, 'sawtooth', 0.26);
  setTimeout(() => playTone(220, 0.18, 'sawtooth', 0.28), 95);
}

export function playFriendNotify() {
  ensureAudio();
  playTone(587.33, 0.12, 'sine', 0.22);
  setTimeout(() => playTone(880, 0.22, 'sine', 0.24), 100);
}

export function playDraftTick(urgent = false) {
  if (!audioCtx || isMuted) return;
  playTone(urgent ? 880 : 520, urgent ? 0.1 : 0.06, 'square', urgent ? 0.2 : 0.1);
}

export function playSMGShot() {
  ensureAudio();
  playNoiseBurst(0.09, 3600, 0.3, 'bandpass');
  playTone(175 + Math.random() * 25, 0.07, 'sawtooth', 0.24);
  playTone(95, 0.06, 'triangle', 0.18);
}

export function playCrowbarSwing() {
  ensureAudio();
  playNoiseBurst(0.18, 950, 0.26, 'bandpass');
  playTone(150, 0.14, 'sawtooth', 0.22);
  setTimeout(() => playTone(92, 0.1, 'triangle', 0.16), 55);
}

export function playFlashbangBoom() {
  ensureAudio();
  playNoiseBurst(0.42, 4200, 0.62, 'lowpass');
  playTone(110, 0.32, 'sawtooth', 0.45);
  playTone(2650, 0.75, 'sine', 0.12);
  setTimeout(() => playTone(2200, 0.5, 'sine', 0.08), 110);
}

export function playSelfReviveComplete() {
  ensureAudio();
  playNoiseBurst(0.14, 4200, 0.18, 'highpass');
  playTone(330, 0.22, 'triangle', 0.24);
  setTimeout(() => playTone(440, 0.22, 'triangle', 0.26), 90);
  setTimeout(() => playTone(659.25, 0.34, 'sine', 0.28), 180);
  setTimeout(() => playTone(880, 0.45, 'sine', 0.24), 270);
}

export function playTaserZap() {
  ensureAudio();
  playNoiseBurst(0.24, 5200, 0.28, 'highpass');
  playTone(1250, 0.14, 'sawtooth', 0.26, 65);
  setTimeout(() => playTone(980, 0.16, 'square', 0.22, -45), 65);
  setTimeout(() => playTone(1480, 0.12, 'sawtooth', 0.18, 30), 130);
}

export function playMeleeWhoosh() {
  ensureAudio();
  playNoiseBurst(0.16, 1100, 0.22, 'bandpass');
  playTone(185, 0.12, 'triangle', 0.18);
}

export function playBloodHit() {
  ensureAudio();
  playNoiseBurst(0.2, 900, 0.42, 'lowpass');
  playTone(72, 0.22, 'sawtooth', 0.38);
  setTimeout(() => playNoiseBurst(0.14, 1800, 0.24, 'bandpass'), 40);
}

export function playTrapSnap() {
  ensureAudio();
  playTone(620, 0.09, 'square', 0.3);
  playNoiseBurst(0.12, 3400, 0.3, 'highpass');
  setTimeout(() => playTaserZap(), 90);
}

export function playDecoyAlarm() {
  ensureAudio();
  for (let i = 0; i < 4; i++) {
    setTimeout(() => {
      playTone(1180, 0.16, 'square', 0.24);
      setTimeout(() => playTone(880, 0.16, 'square', 0.22), 140);
    }, i * 380);
  }
}

export function playEntityKO() {
  ensureAudio();
  playTone(210, 0.45, 'sawtooth', 0.34);
  setTimeout(() => playTone(125, 0.55, 'sawtooth', 0.3), 120);
  setTimeout(() => playNoiseBurst(0.24, 650, 0.28, 'lowpass'), 180);
}

export function playTauntHorn() {
  ensureAudio();
  playTone(440, 0.16, 'sawtooth', 0.2);
  setTimeout(() => playTone(554, 0.24, 'sawtooth', 0.22), 110);
}

export function playMedkitUse() {
  ensureAudio();
  playTone(523.25, 0.16, 'sine', 0.22);
  setTimeout(() => playTone(659.25, 0.16, 'sine', 0.22), 110);
  setTimeout(() => playTone(783.99, 0.26, 'sine', 0.24), 220);
}

export function playAmmoPickup() {
  ensureAudio();
  playTone(320, 0.08, 'square', 0.18);
  setTimeout(() => playTone(480, 0.09, 'square', 0.18), 70);
  setTimeout(() => playTone(720, 0.12, 'triangle', 0.2), 140);
}

export function playHeartbeat(now, intensity) {
  if (!audioCtx || isMuted || intensity <= 0.12) return;
  const interval = Math.max(300, 950 - intensity * 620);
  if (now - lastHeartbeat < interval) return;
  lastHeartbeat = now;
  const vol = Math.min(0.45, 0.12 + intensity * 0.3);
  playTone(56, 0.13, 'sine', vol);
  setTimeout(() => playTone(48, 0.11, 'sine', vol * 0.75), 140);
}

// Upgraded multi-phase terrifying FNAF-style Jumpscare sound with entity signature!
export function playJumpscareSound(entityId = 'gaudieri') {
  ensureAudio();
  const isGiant = entityId === 'ziobenni';
  const baseFreq = entityId === 'diva' ? 355 : entityId === 'neko' ? 275 : isGiant ? 58 : 96;
  // Phase 1: Massive sub-bass whip slam + metallic hydraulic screech
  playTone(isGiant ? 36 : 48, 0.85, 'triangle', 0.72);
  playNoiseBurst(0.68, 3600, 0.76, 'bandpass');
  playNoiseBurst(0.42, 6200, 0.5, 'highpass');
  playTone(baseFreq, 1.8, 'sawtooth', 0.62);
  playTone(560, 1.6, 'square', 0.46, 32);
  playTone(940, 1.4, 'sawtooth', 0.42, -38);
  playTone(1480, 1.1, 'sawtooth', 0.32, 54);
  // Phase 2: Rhythmic terror screech pulses
  setTimeout(() => {
    playNoiseBurst(0.48, 2900, 0.6, 'bandpass');
    playTone(isGiant ? 75 : 210, 1.05, 'sawtooth', 0.54, -22);
    playTone(790, 0.9, 'square', 0.42, 28);
  }, 145);
  setTimeout(() => {
    playNoiseBurst(0.4, 4200, 0.5, 'highpass');
    playTone(1120, 0.72, 'sawtooth', 0.34, -34);
    playTone(55, 0.62, 'sawtooth', 0.54);
  }, 340);
  // Phase 3: Final metallic crunch slam
  setTimeout(() => {
    playNoiseBurst(0.32, 1400, 0.52, 'lowpass');
    playTone(68, 0.45, 'sawtooth', 0.5);
  }, 720);
}

export function playCharacterCue(entityId) {
  if (!audioCtx || isMuted) return;
  if (entityId === 'votozero') {
    playTone(1350, 0.22, 'sawtooth', 0.12, 40);
  } else if (entityId === 'diva') {
    playTone(523.25, 0.45, 'sine', 0.09, -15);
    setTimeout(() => playTone(622.25, 0.5, 'sine', 0.08, 12), 140);
  } else if (entityId === 'neko') {
    playTone(410, 0.28, 'triangle', 0.08, 25);
  } else if (entityId === 'ziobenni') {
    playGiantStomp(0.45);
  } else {
    playTone(110, 0.3, 'sawtooth', 0.1);
  }
}

export function updateHorrorMusic(now, screen, gameStatus, chaseIntensity) {
  if (!audioCtx || isMuted) return;
  if (droneGain) {
    droneGain.gain.value = screen === 'lobby' ? 0.032 : 0.042 + chaseIntensity * 0.085;
  }
  const interval = screen === 'lobby' ? 520 : chaseIntensity > 0.3 ? 215 : 740;
  if (now - lastMusicTick < interval) return;
  lastMusicTick = now;

  if (screen === 'lobby') {
    const note = LOBBY_MELODY[musicStep % LOBBY_MELODY.length];
    playTone(note, 0.9, 'sine', 0.055, Math.sin(musicStep) * 14);
    playTone(note * 0.5, 1.1, 'triangle', 0.025, -8);
  } else if (screen === 'game' && gameStatus === 'playing') {
    if (chaseIntensity > 0.3) {
      playTone(musicStep % 2 === 0 ? 73.4 : 65.4, 0.18, 'sawtooth', 0.14 * chaseIntensity);
      if (musicStep % 4 === 0) playTone(587.3, 0.2, 'square', 0.042 * chaseIntensity, 28);
    } else {
      const n = EERIE_NOTES[musicStep % EERIE_NOTES.length];
      if (n > 0 && Math.random() < 0.55) {
        playTone(n * 2, 1.35, 'sine', 0.028, (Math.random() - 0.5) * 28);
      }
      if (Math.random() < 0.14) {
        playTone(85 + Math.random() * 45, 0.5, 'sawtooth', 0.022);
      }
    }
  }
  musicStep++;
}

// =========================================================
// CALVANICO GP — VANTA R RACING PROCEDURAL AUDIO
// =========================================================
let raceEngineOsc = null;
let raceEngineSub = null;
let raceEngineGain = null;

export function updateRaceEngineAudio(speedRatio = 0, isDrifting = false, isBoosting = false) {
  if (!audioCtx || isMuted) {
    stopRaceEngineAudio();
    return;
  }
  try {
    if (!raceEngineOsc) {
      raceEngineOsc = audioCtx.createOscillator();
      raceEngineSub = audioCtx.createOscillator();
      const filter = audioCtx.createBiquadFilter();
      raceEngineGain = audioCtx.createGain();
      raceEngineOsc.type = 'sawtooth';
      raceEngineSub.type = 'triangle';
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      raceEngineGain.gain.value = 0.04;
      raceEngineOsc.connect(filter);
      raceEngineSub.connect(filter);
      filter.connect(raceEngineGain);
      raceEngineGain.connect(audioCtx.destination);
      raceEngineOsc.start();
      raceEngineSub.start();
      raceEngineOsc._filter = filter;
    }
    const clamped = Math.max(0, Math.min(1.35, speedRatio));
    const baseHz = 56 + clamped * 165 + (isBoosting ? 42 : 0);
    const now = audioCtx.currentTime;
    raceEngineOsc.frequency.setTargetAtTime(baseHz, now, 0.05);
    raceEngineSub.frequency.setTargetAtTime(baseHz * 0.5, now, 0.05);
    if (raceEngineOsc._filter) {
      raceEngineOsc._filter.frequency.setTargetAtTime(240 + clamped * 680 + (isDrifting ? 340 : 0), now, 0.06);
    }
    raceEngineGain.gain.setTargetAtTime(0.032 + clamped * 0.048 + (isBoosting ? 0.025 : 0), now, 0.06);
  } catch {}
}

export function stopRaceEngineAudio() {
  try {
    if (raceEngineOsc) {
      raceEngineOsc.stop();
      raceEngineOsc.disconnect();
      raceEngineOsc = null;
    }
    if (raceEngineSub) {
      raceEngineSub.stop();
      raceEngineSub.disconnect();
      raceEngineSub = null;
    }
    if (raceEngineGain) {
      raceEngineGain.disconnect();
      raceEngineGain = null;
    }
  } catch {}
}

export function playRaceCountdown(isGo = false) {
  if (!audioCtx || isMuted) return;
  if (isGo) {
    playTone(880, 0.45, 'sawtooth', 0.22);
    playTone(1318.5, 0.45, 'triangle', 0.18);
  } else {
    playTone(440, 0.16, 'square', 0.16);
  }
}

export function playRaceBoost() {
  if (!audioCtx || isMuted) return;
  playNoiseBurst(0.32, 1600, 0.26, 'bandpass');
  playTone(220, 0.28, 'sawtooth', 0.16, 420);
  playTone(440, 0.34, 'triangle', 0.12, 340);
}

export function playManholeClang() {
  if (!audioCtx || isMuted) return;
  playNoiseBurst(0.18, 2200, 0.34, 'bandpass');
  playTone(290, 0.32, 'square', 0.22, -90);
  playTone(620, 0.26, 'triangle', 0.16, -120);
}

export function playItemPickup() {
  if (!audioCtx || isMuted) return;
  playTone(660, 0.09, 'sine', 0.16);
  setTimeout(() => playTone(880, 0.09, 'sine', 0.16), 70);
  setTimeout(() => playTone(1174, 0.15, 'triangle', 0.18), 140);
}

export function playLapFanfare(isFinal = false) {
  if (!audioCtx || isMuted) return;
  const notes = isFinal ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25];
  notes.forEach((n, idx) => {
    setTimeout(() => playTone(n, 0.24, 'triangle', 0.16), idx * 95);
  });
}

