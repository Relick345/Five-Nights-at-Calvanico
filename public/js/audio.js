let audioCtx = null;
let masterGain = null;
let masterCompressor = null;
let reverbSend = null;
let droneGain = null;
let droneFilter = null;
let droneOsc1 = null;
let droneOsc2 = null;
let windGain = null;
let windFilter = null;
let noiseBuf = null;
let longNoiseBuf = null;
let isMuted = false;
let musicStep = 0;
let lastMusicTick = 0;
let lastSwellTick = 0;
let lastPulseTick = 0;
let lastRaceBeatTick = 0;
let lastDroneUpdate = 0;
let lastMusicScreen = '';
let lastHeartbeat = 0;
let activePadVoices = 0;
const MAX_PAD_VOICES = 8;
let unlockListenerBound = false;
let externalLobbyMusicActive = false;

// Dark cinematic 3-note chord voicings (Hz) for Lobby noir soundtrack (rich sound, low CPU)
const LOBBY_CHORDS = [
  [73.42, 174.61, 220.0],
  [58.27, 174.61, 293.66],
  [49.00, 146.83, 233.08],
  [55.00, 164.81, 277.18],
];

// Eerie horror bowed intervals (tritones, minor 2nds, hollow 5ths)
const HORROR_SWELL_CHORDS = [
  [110.0, 116.54, 155.56],
  [98.0, 138.59, 207.65],
  [82.41, 123.47, 130.81],
  [73.42, 103.83, 155.56],
];

// Energetic dark-synthwave bassline & lead for Calvanico GP Racing (lightweight, driving!)
const RACE_BASS_PATTERN = [73.42, 73.42, 110.0, 73.42, 87.31, 87.31, 98.0, 82.41];
const RACE_LEAD_PATTERN = [293.66, 0, 349.23, 440.0, 392.0, 0, 329.63, 293.66];

function smoothParam(param, value, now, tau = 0.25) {
  if (!param) return;
  try {
    if (typeof param.cancelAndHoldAtTime === 'function') {
      param.cancelAndHoldAtTime(now);
    } else {
      param.cancelScheduledValues(now);
    }
    param.setTargetAtTime(value, now, tau);
  } catch {
    try {
      param.value = value;
    } catch {}
  }
}

function bindGlobalAudioUnlock() {
  if (unlockListenerBound || typeof window === 'undefined') return;
  unlockListenerBound = true;
  const resumeIfNeeded = () => {
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  };
  window.addEventListener('pointerdown', resumeIfNeeded, { passive: true });
  window.addEventListener('keydown', resumeIfNeeded, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) resumeIfNeeded();
  });
}

export function ensureAudio() {
  bindGlobalAudioUnlock();
  if (!audioCtx) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    audioCtx = new AudioCtor({ latencyHint: 'playback' });

    // Master limiter/compressor prevents clipping & browser audio-thread protection dropouts
    masterCompressor = audioCtx.createDynamicsCompressor();
    masterCompressor.threshold.value = -14;
    masterCompressor.knee.value = 18;
    masterCompressor.ratio.value = 8;
    masterCompressor.attack.value = 0.005;
    masterCompressor.release.value = 0.16;
    masterCompressor.connect(audioCtx.destination);

    masterGain = audioCtx.createGain();
    masterGain.gain.value = isMuted ? 0 : 0.78;
    masterGain.connect(masterCompressor);

    // Noise buffers (short SFX + seamless wind loop)
    noiseBuf = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * 0.7), audioCtx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    longNoiseBuf = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * 2.2), audioCtx.sampleRate);
    const lData = longNoiseBuf.getChannelData(0);
    let prev = 0;
    for (let i = 0; i < lData.length; i++) {
      prev = prev * 0.96 + (Math.random() * 2 - 1) * 0.04;
      lData[i] = prev * 4.0;
    }

    // Ultra-lightweight filtered feedback delay bus (<0.5% CPU vs ConvolverNode FFT!)
    reverbSend = audioCtx.createGain();
    reverbSend.gain.value = 0.55;
    const delayA = audioCtx.createDelay(0.6);
    delayA.delayTime.value = 0.21;
    const delayLP = audioCtx.createBiquadFilter();
    delayLP.type = 'lowpass';
    delayLP.frequency.value = 1250;
    const delayFb = audioCtx.createGain();
    delayFb.gain.value = 0.28;
    const delayWet = audioCtx.createGain();
    delayWet.gain.value = 0.34;

    reverbSend.connect(delayA);
    delayA.connect(delayLP);
    delayLP.connect(delayWet);
    delayLP.connect(delayFb);
    delayFb.connect(delayA);
    delayWet.connect(masterGain);

    // Continuous deep cinematic sub-cello drone (2 lightweight oscillators)
    droneGain = audioCtx.createGain();
    droneGain.gain.value = 0.028;
    droneFilter = audioCtx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 120;
    droneFilter.Q.value = 1.4;
    droneGain.connect(droneFilter);
    droneFilter.connect(masterGain);

    droneOsc1 = audioCtx.createOscillator();
    droneOsc1.type = 'sawtooth';
    droneOsc1.frequency.value = 36.71; // D1
    droneOsc2 = audioCtx.createOscillator();
    droneOsc2.type = 'triangle';
    droneOsc2.frequency.value = 55.0; // A1
    droneOsc1.connect(droneGain);
    droneOsc2.connect(droneGain);
    droneOsc1.start();
    droneOsc2.start();

    // Cold corridor wind / ambient room tone bed
    const windSrc = audioCtx.createBufferSource();
    windSrc.buffer = longNoiseBuf;
    windSrc.loop = true;
    windFilter = audioCtx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 250;
    windFilter.Q.value = 2.0;
    windGain = audioCtx.createGain();
    windGain.gain.value = 0.011;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(masterGain);
    windSrc.start();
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
  if (masterGain && audioCtx) {
    smoothParam(masterGain.gain, isMuted ? 0 : 0.78, audioCtx.currentTime, 0.04);
  }
  return isMuted;
}

export function setExternalLobbyMusicActive(active) {
  externalLobbyMusicActive = !!active;
  if (audioCtx && lastMusicScreen === 'lobby') {
    const t = audioCtx.currentTime;
    if (droneGain) smoothParam(droneGain.gain, externalLobbyMusicActive ? 0.002 : 0.024, t, 0.28);
    if (windGain) smoothParam(windGain.gain, externalLobbyMusicActive ? 0.002 : 0.008, t, 0.28);
  }
}

export function playTone(freq, duration, type = 'sine', vol = 0.2, detune = 0) {
  if (!audioCtx || isMuted || audioCtx.state !== 'running') return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (detune) osc.detune.setValueAtTime(detune, now);
  gain.gain.setValueAtTime(Math.max(0.0001, vol), now);
  gain.gain.exponentialRampToValueAtTime(0.0005, now + Math.max(0.02, duration));
  osc.connect(gain);
  gain.connect(masterGain);
  osc.onended = () => {
    try {
      osc.disconnect();
      gain.disconnect();
    } catch {}
  };
  osc.start(now);
  osc.stop(now + Math.max(0.02, duration) + 0.01);
}

function playNoiseBurst(duration, cutoffHz, vol = 0.35, filterType = 'lowpass') {
  if (!audioCtx || !noiseBuf || isMuted || audioCtx.state !== 'running') return;
  const now = audioCtx.currentTime;
  const dur = Math.max(0.02, duration);
  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuf;
  const filter = audioCtx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(cutoffHz, now);
  filter.frequency.exponentialRampToValueAtTime(Math.max(80, cutoffHz * 0.2), now + dur);
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(Math.max(0.0001, vol), now);
  gain.gain.exponentialRampToValueAtTime(0.0005, now + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);
  src.onended = () => {
    try {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    } catch {}
  };
  src.start(now);
  src.stop(now + dur + 0.01);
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

export function playThunder(v = 0.5) {
  ensureAudio();
  playNoiseBurst(1.9, 320, 0.5 * v, 'lowpass');
  playNoiseBurst(0.5, 900, 0.32 * v, 'lowpass');
  setTimeout(() => playNoiseBurst(2.2, 180, 0.55 * v, 'lowpass'), 260);
  setTimeout(() => playNoiseBurst(1.4, 260, 0.3 * v, 'lowpass'), 900);
}

/** the lamps go out: relays, a dying hum, something breathing */
export function playBlackout() {
  ensureAudio();
  for (const t of [0, 90, 190, 330]) setTimeout(() => playNoiseBurst(0.05, 2600, 0.3, 'bandpass'), t);
  playTone(110, 0.9, 'sawtooth', 0.12);
  setTimeout(() => playTone(52, 1.8, 'sine', 0.3), 420);
  setTimeout(() => playNoiseBurst(1.5, 420, 0.16, 'bandpass'), 1300);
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

export function playPistolShot() {
  ensureAudio();
  playNoiseBurst(0.065, 4200, 0.34, 'bandpass');
  playTone(210 + Math.random() * 18, 0.05, 'sawtooth', 0.26);
  playTone(78, 0.045, 'triangle', 0.14);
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

function playCinematicPadNote(freq, attack, hold, release, vol, cutoff = 560, detune = 0, delaySec = 0) {
  if (!audioCtx || isMuted || audioCtx.state !== 'running') return;
  if (activePadVoices >= MAX_PAD_VOICES) return;
  activePadVoices++;
  const startAt = audioCtx.currentTime + Math.max(0, delaySec);
  const osc = audioCtx.createOscillator();
  const filter = audioCtx.createBiquadFilter();
  const env = audioCtx.createGain();

  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(freq, startAt);
  if (detune) osc.detune.setValueAtTime(detune, startAt);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.max(110, cutoff * 0.45), startAt);
  filter.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff), startAt + attack + hold * 0.5);
  filter.frequency.exponentialRampToValueAtTime(Math.max(95, cutoff * 0.35), startAt + attack + hold + release);
  filter.Q.value = 1.2;

  env.gain.setValueAtTime(0.0001, startAt);
  env.gain.linearRampToValueAtTime(Math.max(0.001, vol), startAt + attack);
  env.gain.setValueAtTime(Math.max(0.001, vol * 0.85), startAt + attack + hold);
  env.gain.exponentialRampToValueAtTime(0.0001, startAt + attack + hold + release);

  osc.connect(filter);
  filter.connect(env);
  env.connect(masterGain);
  if (reverbSend) env.connect(reverbSend);

  const stopAt = startAt + attack + hold + release + 0.05;
  osc.onended = () => {
    activePadVoices = Math.max(0, activePadVoices - 1);
    try {
      osc.disconnect();
      filter.disconnect();
      env.disconnect();
    } catch {}
  };
  osc.start(startAt);
  osc.stop(stopAt);
}

function playWaterphoneSwell(baseFreq, vol = 0.024, delaySec = 0) {
  if (!audioCtx || isMuted || audioCtx.state !== 'running') return;
  if (activePadVoices >= MAX_PAD_VOICES) return;
  activePadVoices++;
  const startAt = audioCtx.currentTime + Math.max(0, delaySec);
  const osc = audioCtx.createOscillator();
  const filter = audioCtx.createBiquadFilter();
  const env = audioCtx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(baseFreq, startAt);
  osc.frequency.exponentialRampToValueAtTime(baseFreq * (1.07 + Math.random() * 0.1), startAt + 2.0);

  filter.type = 'bandpass';
  filter.frequency.value = baseFreq * 1.1;
  filter.Q.value = 3.2;

  env.gain.setValueAtTime(0.0001, startAt);
  env.gain.linearRampToValueAtTime(Math.max(0.001, vol), startAt + 0.75);
  env.gain.exponentialRampToValueAtTime(0.0001, startAt + 2.3);

  osc.connect(filter);
  filter.connect(env);
  if (reverbSend) env.connect(reverbSend);
  env.connect(masterGain);

  osc.onended = () => {
    activePadVoices = Math.max(0, activePadVoices - 1);
    try {
      osc.disconnect();
      filter.disconnect();
      env.disconnect();
    } catch {}
  };
  osc.start(startAt);
  osc.stop(startAt + 2.35);
}

function playChasePulseBass(freq, vol, intensity) {
  if (!audioCtx || isMuted || audioCtx.state !== 'running') return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const filter = audioCtx.createBiquadFilter();
  const env = audioCtx.createGain();

  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(freq, now);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(160 + intensity * 480, now);
  filter.frequency.exponentialRampToValueAtTime(95, now + 0.22);
  filter.Q.value = 2.2;

  env.gain.setValueAtTime(0.001, now);
  env.gain.linearRampToValueAtTime(Math.max(0.001, vol), now + 0.016);
  env.gain.exponentialRampToValueAtTime(0.0008, now + 0.23);

  osc.connect(filter);
  filter.connect(env);
  env.connect(masterGain);

  osc.onended = () => {
    try {
      osc.disconnect();
      filter.disconnect();
      env.disconnect();
    } catch {}
  };
  osc.start(now);
  osc.stop(now + 0.25);
}

function playRaceSynthNote(freq, dur, vol, type = 'sawtooth', cutoff = 900) {
  if (!audioCtx || isMuted || audioCtx.state !== 'running') return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const filter = audioCtx.createBiquadFilter();
  const env = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoff, now);
  filter.frequency.exponentialRampToValueAtTime(Math.max(140, cutoff * 0.28), now + dur);
  env.gain.setValueAtTime(0.001, now);
  env.gain.linearRampToValueAtTime(Math.max(0.001, vol), now + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0008, now + dur);
  osc.connect(filter);
  filter.connect(env);
  env.connect(masterGain);
  osc.onended = () => {
    try {
      osc.disconnect();
      filter.disconnect();
      env.disconnect();
    } catch {}
  };
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

export function updateHorrorMusic(now, screen, gameStatus, chaseIntensity = 0, extra = {}) {
  if (!audioCtx || isMuted || audioCtx.state !== 'running') return;
  const t = audioCtx.currentTime;
  const clampedChase = Math.max(0, Math.min(1, chaseIntensity || 0));
  const blackout = !!extra.blackout;
  const isRacing = screen === 'racing';

  // Reset timers cleanly on screen change so music transitions immediately without silences
  if (lastMusicScreen !== screen) {
    lastMusicScreen = screen;
    lastMusicTick = 0;
    lastSwellTick = 0;
    lastPulseTick = 0;
    lastRaceBeatTick = 0;
    lastDroneUpdate = 0;
  }

  // Throttle continuous drone/wind AudioParam scheduling to ~5.5 Hz (prevents 60Hz param queue glitches!)
  if (now - lastDroneUpdate >= 180) {
    lastDroneUpdate = now;
    if (droneGain && droneFilter) {
      if (isRacing) {
        smoothParam(droneGain.gain, 0.008, t, 0.22);
        smoothParam(droneFilter.frequency, 150, t, 0.22);
      } else {
        const breath = 0.5 + 0.5 * Math.sin(now * 0.00055);
        const lobbySilenced = externalLobbyMusicActive || isDanceMusicPlaying();
        const targetDroneVol =
          screen === 'lobby'
            ? (lobbySilenced ? 0.001 : 0.024 + breath * 0.008)
            : 0.028 + clampedChase * 0.062 + (blackout ? 0.02 : 0);
        const targetCutoff =
          screen === 'lobby'
            ? 110 + breath * 50
            : 95 + clampedChase * 320 + (blackout ? 45 : 0) + breath * 30;
        smoothParam(droneGain.gain, targetDroneVol, t, 0.28);
        smoothParam(droneFilter.frequency, targetCutoff, t, 0.28);
        if (droneOsc2) {
          const targetFifth = clampedChase > 0.45 || blackout ? 51.91 : 55.0;
          smoothParam(droneOsc2.frequency, targetFifth, t, 0.6);
        }
      }
    }

    if (windGain && windFilter) {
      if (isRacing) {
        smoothParam(windGain.gain, 0.002, t, 0.22);
      } else {
        const sweep = 210 + Math.sin(now * 0.00042) * 95 + clampedChase * 210;
        const lobbySilenced = externalLobbyMusicActive || isDanceMusicPlaying();
        const wVol =
          screen === 'lobby'
            ? (lobbySilenced ? 0.001 : 0.008)
            : 0.013 + (blackout ? 0.012 : 0) + clampedChase * 0.012;
        smoothParam(windFilter.frequency, sweep, t, 0.32);
        smoothParam(windGain.gain, wVol, t, 0.32);
      }
    }
  }

  // 0) RACING (CALVANICO GP): Driving lightweight dark-synthwave pulse so music never disappears!
  if (isRacing) {
    if (now - lastRaceBeatTick < 235) return;
    lastRaceBeatTick = now;
    const step = musicStep % RACE_BASS_PATTERN.length;
    const bassHz = RACE_BASS_PATTERN[step];
    const leadHz = RACE_LEAD_PATTERN[step];
    playRaceSynthNote(bassHz, 0.19, step % 4 === 0 ? 0.048 : 0.034, 'sawtooth', 520);
    if (leadHz > 0) {
      playRaceSynthNote(leadHz, 0.21, 0.022, 'triangle', 1450);
    }
    musicStep++;
    return;
  }

  // 1) LOBBY: Smooth dark-noir cinematic synth chord progression (sample-accurate scheduling, no setTimeout!)
  if (screen === 'lobby') {
    if (externalLobbyMusicActive || isDanceMusicPlaying()) return;
    if (lastMusicTick !== 0 && now - lastMusicTick < 4200) return;
    lastMusicTick = now;
    const chord = LOBBY_CHORDS[musicStep % LOBBY_CHORDS.length];
    chord.forEach((hz, idx) => {
      const vol = idx === 0 ? 0.024 : 0.016;
      playCinematicPadNote(hz, 1.15 + idx * 0.12, 1.65, 1.85, vol, 440 + idx * 75, (idx - 1) * 4, 0);
    });
    if (musicStep % 2 === 1) {
      playCinematicPadNote(chord[chord.length - 1] * 1.5, 0.4, 0.45, 2.0, 0.01, 920, 3, 1.45);
    }
    musicStep++;
    return;
  }

  // 2) IN-GAME HORROR: Dynamic highs & lows
  if (screen === 'game' && gameStatus === 'playing') {
    if (clampedChase > 0.26) {
      const pulseMs = Math.max(210, 360 - clampedChase * 145);
      if (now - lastPulseTick >= pulseMs) {
        lastPulseTick = now;
        const pattern = [73.42, 73.42, 77.78, 73.42, 69.3, 73.42, 82.41, 65.41];
        const freq = pattern[musicStep % pattern.length];
        const accent = musicStep % 4 === 0 ? 1.22 : 0.82;
        playChasePulseBass(freq, 0.064 * clampedChase * accent, clampedChase);

        if (musicStep % 8 === 0 && clampedChase > 0.5) {
          playCinematicPadNote(233.08, 0.45, 0.4, 1.0, 0.02 * clampedChase, 1350, 12, 0);
        }
        musicStep++;
      }
      return;
    }

    const swellInterval = blackout ? 3900 : 5400;
    if (lastSwellTick === 0 || now - lastSwellTick >= swellInterval) {
      lastSwellTick = now;
      const chord = HORROR_SWELL_CHORDS[musicStep % HORROR_SWELL_CHORDS.length];
      const baseVol = blackout ? 0.018 : 0.013;
      chord.forEach((hz, idx) => {
        playCinematicPadNote(
          hz,
          1.45 + idx * 0.2,
          1.25,
          2.2,
          baseVol * (idx === 0 ? 1.1 : 0.78),
          blackout ? 650 : 480,
          (Math.random() - 0.5) * 14,
          0
        );
      });
      if (Math.random() < (blackout ? 0.6 : 0.35)) {
        playWaterphoneSwell(390 + Math.random() * 420, blackout ? 0.018 : 0.012, 1.15 + Math.random() * 1.1);
      }
      musicStep++;
    }
  }
}

export function playVentRattle() {
  ensureAudio();
  for (let i = 0; i < 4; i++) {
    setTimeout(() => {
      playNoiseBurst(0.11, 2400 + i * 350, 0.32, 'bandpass');
      playTone(170 + (i % 2) * 55, 0.1, 'square', 0.2, 22);
    }, i * 165);
  }
}

export function playVentDropScream(entityId = 'neko') {
  ensureAudio();
  playNoiseBurst(0.32, 1600, 0.72, 'lowpass');
  playTone(58, 0.36, 'triangle', 0.65);
  const f1 = entityId === 'diva' ? 520 : entityId === 'neko' ? 420 : entityId === 'votozero' ? 680 : 210;
  setTimeout(() => {
    playNoiseBurst(0.45, 4200, 0.56, 'bandpass');
    playTone(f1, 0.68, 'sawtooth', 0.54, 48);
    playTone(f1 * 1.42, 0.58, 'square', 0.38, -32);
    playTone(f1 * 2.1, 0.42, 'sawtooth', 0.26, 18);
  }, 55);
}

export function playDamageStun() {
  ensureAudio();
  playNoiseBurst(0.2, 3800, 0.34, 'bandpass');
  playTone(760, 0.14, 'sawtooth', 0.28, -40);
  setTimeout(() => playTone(510, 0.18, 'square', 0.24, 25), 85);
  setTimeout(() => playTone(320, 0.24, 'triangle', 0.22), 180);
}

export function playCameraSmash() {
  ensureAudio();
  // Heavy metallic punch + glass lens shatter + TV static hiss
  playTone(54, 0.36, 'sawtooth', 0.66);
  playNoiseBurst(0.28, 1800, 0.72, 'lowpass');
  playNoiseBurst(0.44, 5800, 0.58, 'highpass');
  setTimeout(() => {
    playNoiseBurst(0.52, 4200, 0.4, 'bandpass');
    playTone(1680, 0.11, 'sine', 0.16, 40);
    playTone(2340, 0.1, 'sine', 0.14, -30);
  }, 75);
  setTimeout(() => {
    playTone(92, 0.26, 'triangle', 0.38);
    playNoiseBurst(0.32, 2600, 0.26, 'bandpass');
  }, 210);
}

export function playDoorSlide(closing = true) {
  ensureAudio();
  playNoiseBurst(0.22, closing ? 1200 : 1700, 0.24, 'bandpass');
  playTone(closing ? 135 : 185, 0.16, 'triangle', 0.22);
  setTimeout(() => playTone(closing ? 88 : 225, 0.12, 'sawtooth', 0.16), 90);
}

export function playDoorBreach(broken = false) {
  ensureAudio();
  playTone(broken ? 42 : 58, broken ? 0.55 : 0.32, 'sawtooth', broken ? 0.76 : 0.58);
  playNoiseBurst(broken ? 0.52 : 0.28, 1600, broken ? 0.78 : 0.6, 'lowpass');
  playTone(340, 0.24, 'square', 0.32, -50);
  if (broken) {
    setTimeout(() => {
      playNoiseBurst(0.42, 3400, 0.58, 'bandpass');
      playTone(195, 0.42, 'sawtooth', 0.42, -90);
      playTone(76, 0.45, 'triangle', 0.54);
    }, 110);
  }
}

export function playLockerBust() {
  ensureAudio();
  // Violent steel locker bang + door flying off hinges + eerie metallic screech
  playTone(62, 0.44, 'sawtooth', 0.68);
  playNoiseBurst(0.38, 2800, 0.72, 'bandpass');
  playTone(540, 0.26, 'square', 0.34, 45);
  setTimeout(() => {
    playNoiseBurst(0.32, 4600, 0.48, 'highpass');
    playTone(290, 0.36, 'sawtooth', 0.38, -36);
  }, 85);
}

export function playCinematicSting() {
  ensureAudio();
  // Dramatic horror movie braam + dissonant string whip into dark reverb
  playTone(46.25, 0.95, 'sawtooth', 0.52);
  playCinematicPadNote(146.83, 0.04, 0.45, 1.35, 0.12, 1850, 12);
  playCinematicPadNote(155.56, 0.05, 0.45, 1.35, 0.11, 2100, -14);
  playCinematicPadNote(466.16, 0.08, 0.3, 1.1, 0.055, 2800, 22);
}

export function playEmoteWhoosh() {
  ensureAudio();
  playNoiseBurst(0.12, 2600, 0.16, 'bandpass');
  playTone(440, 0.11, 'sine', 0.14);
  setTimeout(() => playTone(660, 0.14, 'triangle', 0.14), 60);
}

// =========================================================
// CALVANICO GP — VANTA R RACING PROCEDURAL AUDIO
// =========================================================
let raceEngineOsc = null;
let raceEngineSub = null;
let raceEngineGain = null;
let lastRaceEngineUpdate = 0;

export function updateRaceEngineAudio(speedRatio = 0, isDrifting = false, isBoosting = false) {
  if (!audioCtx || isMuted || audioCtx.state !== 'running') {
    stopRaceEngineAudio();
    return;
  }
  const nowMs = performance.now();
  if (raceEngineOsc && nowMs - lastRaceEngineUpdate < 75) return;
  lastRaceEngineUpdate = nowMs;
  try {
    if (!raceEngineOsc) {
      raceEngineOsc = audioCtx.createOscillator();
      raceEngineSub = audioCtx.createOscillator();
      const filter = audioCtx.createBiquadFilter();
      raceEngineGain = audioCtx.createGain();
      raceEngineOsc.type = 'sawtooth';
      raceEngineSub.type = 'triangle';
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      raceEngineGain.gain.value = 0.032;
      raceEngineOsc.connect(filter);
      raceEngineSub.connect(filter);
      filter.connect(raceEngineGain);
      raceEngineGain.connect(masterGain || audioCtx.destination);
      raceEngineOsc.start();
      raceEngineSub.start();
      raceEngineOsc._filter = filter;
    }
    const clamped = Math.max(0, Math.min(1.35, speedRatio));
    const baseHz = 56 + clamped * 162 + (isBoosting ? 40 : 0);
    const now = audioCtx.currentTime;
    smoothParam(raceEngineOsc.frequency, baseHz, now, 0.06);
    smoothParam(raceEngineSub.frequency, baseHz * 0.5, now, 0.06);
    if (raceEngineOsc._filter) {
      smoothParam(raceEngineOsc._filter.frequency, 220 + clamped * 640 + (isDrifting ? 300 : 0), now, 0.07);
    }
    smoothParam(raceEngineGain.gain, 0.026 + clamped * 0.04 + (isBoosting ? 0.02 : 0), now, 0.07);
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

export function playAdminBroadcastChime() {
  ensureAudio();
  if (!audioCtx || isMuted) return;
  const notes = [587.33, 880, 1174.66];
  notes.forEach((freq, idx) => {
    setTimeout(() => {
      playTone(freq, 0.28, 'triangle', 0.2);
      playTone(freq * 0.5, 0.26, 'sine', 0.12);
    }, idx * 110);
  });
}




// =========================================================
// LOBBY DANCE MUSIC — procedural loops (drums, bass, lead) synced to each dance's BPM.
// Everything is scheduled ahead on the AudioContext clock into one bus, so stopping is a
// single gain fade and the cost is a few hundred short-lived nodes per dance.
// =========================================================
const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const P = (str) => str.split('').map((c) => c === 'x' || c === 'X');

export const DANCE_MUSIC_STYLES = {
  disco: {
    bpm: 118, steps: 16, root: 45, prog: [0, 5, 7, 3],
    kick: P('x...x...x...x...'), snare: P('....x.......x...'), hat: P('..x...x...x...x.'), openHat: true, clap: P('....x.......x...'),
    bass: [0, null, 12, null, 0, null, 12, null, 0, null, 12, null, 0, null, 12, 10],
    lead: [12, null, null, 15, null, 19, null, null, 17, null, 15, null, 12, null, null, null], leadWave: 'triangle', leadOct: 24, chord: true,
  },
  funk: {
    bpm: 106, steps: 16, root: 40, prog: [0, 0, 5, 7],
    kick: P('x..x..x...x..x..'), snare: P('....x.......x..x'), hat: P('xxxxxxxxxxxxxxxx'),
    bass: [0, null, null, 12, null, 10, 0, null, 3, null, 0, null, 7, 10, null, 12],
    lead: [null, null, 7, null, 10, null, null, 12, null, null, 10, 7, null, null, 5, null], leadWave: 'square', leadOct: 24,
  },
  electro: {
    bpm: 126, steps: 16, root: 38, prog: [0, 0, 3, 5],
    kick: P('x...x...x...x...'), snare: P(''), hat: P('..x...x...x...x.'), clap: P('....x.......x...'),
    bass: [0, 0, 12, 0, 0, 12, 0, 0, 0, 0, 12, 0, 0, 12, 3, 5],
    lead: [0, 7, 12, 7, 3, 7, 15, 7, 0, 7, 12, 7, 5, 10, 17, 10], leadWave: 'square', leadOct: 24, leadVol: 0.05,
  },
  house: {
    bpm: 124, steps: 16, root: 41, prog: [0, 3, 8, 7],
    kick: P('x...x...x...x...'), snare: P(''), hat: P('..x...x...x...x.'), openHat: true, clap: P('....x.......x...'),
    bass: [null, null, 0, null, null, null, 0, null, null, null, 0, null, null, null, 0, 12],
    lead: [0, null, null, 0, null, null, 0, null, null, 0, null, null, 0, null, null, null], leadWave: 'triangle', leadOct: 24, chord: true,
  },
  trap: {
    bpm: 140, steps: 16, root: 36, prog: [0, 0, 3, -2],
    kick: P('x.....x...x.....'), snare: P('........x.......'), hat: P('x.x.x.xxx.x.x.xx'),
    bass: [0, null, null, null, null, null, 0, null, null, null, 7, null, null, null, null, null], bassWave: 'sine', bassLen: 3,
    lead: [12, null, null, 15, null, null, 19, null, 18, null, null, 15, null, 12, null, null], leadWave: 'triangle', leadOct: 24, leadVol: 0.045,
  },
  rock: {
    bpm: 132, steps: 16, root: 40, prog: [0, 0, 5, 7],
    kick: P('x.x.....x.x.....'), snare: P('....x.......x...'), hat: P('x.x.x.x.x.x.x.x.'),
    bass: [0, null, 0, null, 0, null, 0, null, 0, null, 0, null, 0, null, 3, 5], bassWave: 'sawtooth', power: true,
    lead: [12, 15, 17, 19, 17, 15, 12, 10, 12, null, 15, null, 17, 19, 22, 24], leadWave: 'sawtooth', leadOct: 24, leadVol: 0.04,
  },
  tarantella: {
    bpm: 150, steps: 12, root: 45, prog: [0, 7, 7, 0],
    kick: P('x.....x.....'), snare: P(''), hat: P('xxxxxxxxxxxx'), tambourine: true,
    bass: [0, null, null, 7, null, null, 0, null, null, 7, null, null],
    lead: [12, 14, 15, 14, 12, 11, 12, null, 7, 8, 11, null], leadWave: 'triangle', leadOct: 24, leadVol: 0.06,
  },
  arcade: {
    bpm: 136, steps: 16, root: 43, prog: [0, 5, 3, 7],
    kick: P('x...x...x...x...'), snare: P('....x.......x...'), hat: P('x.x.x.x.x.x.x.x.'),
    bass: [0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 0, 12, 0, 12], bassWave: 'triangle',
    lead: [24, null, 19, null, 22, 24, null, 27, null, 24, 22, null, 19, null, 17, null], leadWave: 'square', leadOct: 12, leadVol: 0.045,
  },
  fanfare: {
    bpm: 112, steps: 16, root: 46, prog: [0, 5, 7, 0],
    kick: P('x.......x.......'), snare: P('....x.x.....xxxx'), hat: P(''),
    bass: [0, null, null, null, 7, null, null, null, 0, null, null, null, 7, null, 5, null], bassWave: 'sawtooth',
    lead: [7, null, null, 7, 12, null, null, null, 11, null, 12, null, 14, null, null, null], leadWave: 'sawtooth', leadOct: 24, chord: true, leadVol: 0.04,
  },
  horror: {
    bpm: 92, steps: 16, root: 38, prog: [0, 1, 0, 6],
    kick: P('x..x............'), snare: P(''), hat: P(''),
    bass: [0, null, null, null, null, null, null, null, 1, null, null, null, null, null, null, null], bassWave: 'sawtooth', bassLen: 6,
    lead: [null, null, 13, null, null, 12, null, null, null, null, 18, null, 17, null, null, null], leadWave: 'triangle', leadOct: 36, leadVol: 0.05,
  },
};

let danceSession = null;

function danceVoice(bus, t, freq, dur, wave, vol, cutoff = 2400, attack = 0.005) {
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  const f = audioCtx.createBiquadFilter();
  osc.type = wave;
  osc.frequency.setValueAtTime(freq, t);
  f.type = 'lowpass';
  f.frequency.setValueAtTime(cutoff, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0004, t + Math.max(0.04, dur));
  osc.connect(f);
  f.connect(g);
  g.connect(bus);
  osc.start(t);
  osc.stop(t + dur + 0.03);
  osc.onended = () => {
    try { osc.disconnect(); f.disconnect(); g.disconnect(); } catch {}
  };
}

function danceNoise(bus, t, dur, type, freq, vol, q = 0.8) {
  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuf;
  const f = audioCtx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  f.Q.value = q;
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0004, t + dur);
  src.connect(f);
  f.connect(g);
  g.connect(bus);
  src.start(t);
  src.stop(t + dur + 0.02);
  src.onended = () => {
    try { src.disconnect(); f.disconnect(); g.disconnect(); } catch {}
  };
}

function danceKick(bus, t, vol = 0.55) {
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(155, t);
  osc.frequency.exponentialRampToValueAtTime(44, t + 0.12);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0005, t + 0.32);
  osc.connect(g);
  g.connect(bus);
  osc.start(t);
  osc.stop(t + 0.34);
  osc.onended = () => {
    try { osc.disconnect(); g.disconnect(); } catch {}
  };
}

export function stopDanceMusic(fade = 0.35) {
  if (!danceSession || !audioCtx) return;
  const s = danceSession;
  danceSession = null;
  const t = audioCtx.currentTime;
  try {
    s.bus.gain.cancelScheduledValues(t);
    s.bus.gain.setValueAtTime(s.bus.gain.value, t);
    s.bus.gain.linearRampToValueAtTime(0.0001, t + fade);
  } catch {}
  setTimeout(() => {
    try { s.bus.disconnect(); } catch {}
  }, (fade + 0.1) * 1000);
}

export function isDanceMusicPlaying() {
  return !!danceSession && audioCtx && audioCtx.currentTime < danceSession.endAt;
}

// Plays `durationSec` of the given style. volume 1 = own dance, lower for other players' dances.
export function playDanceMusic(styleId, durationSec = 6, volume = 1) {
  ensureAudio();
  if (!audioCtx || isMuted || audioCtx.state !== 'running' || !noiseBuf) return;
  const st = DANCE_MUSIC_STYLES[styleId] || DANCE_MUSIC_STYLES.disco;
  stopDanceMusic(0.12);
  if (lastMusicScreen === 'lobby') {
    const now = audioCtx.currentTime;
    if (droneGain) smoothParam(droneGain.gain, 0.001, now, 0.06);
    if (windGain) smoothParam(windGain.gain, 0.001, now, 0.06);
  }
  const bus = audioCtx.createGain();
  bus.gain.value = 0.0001;
  bus.connect(masterGain);
  if (reverbSend) {
    const send = audioCtx.createGain();
    send.gain.value = 0.18;
    bus.connect(send);
    send.connect(reverbSend);
  }
  const t0 = audioCtx.currentTime + 0.05;
  const dur = Math.max(1.5, Math.min(12, durationSec));
  const vol = Math.max(0.05, Math.min(1, volume)) * 0.9;
  bus.gain.setValueAtTime(0.0001, t0);
  bus.gain.linearRampToValueAtTime(vol, t0 + 0.08);
  bus.gain.setValueAtTime(vol, t0 + dur - 0.5);
  bus.gain.linearRampToValueAtTime(0.0001, t0 + dur);
  danceSession = { bus, endAt: t0 + dur };

  const stepDur = 60 / st.bpm / (st.steps === 12 ? 3 : 4);
  const totalSteps = Math.floor(dur / stepDur);
  const leadVol = st.leadVol || 0.055;
  for (let i = 0; i < totalSteps; i++) {
    const t = t0 + i * stepDur;
    const k = i % st.steps;
    const bar = Math.floor(i / st.steps);
    const chordRoot = st.root + st.prog[bar % st.prog.length];
    const accent = k === 0 ? 1.15 : 1;
    if (st.kick[k]) danceKick(bus, t, 0.5 * accent);
    if (st.snare[k]) {
      danceNoise(bus, t, 0.16, 'highpass', 1400, 0.24);
      danceVoice(bus, t, 190, 0.08, 'triangle', 0.1);
    }
    if (st.clap && st.clap[k]) {
      for (let c = 0; c < 3; c++) danceNoise(bus, t + c * 0.011, 0.09, 'bandpass', 1250, 0.2, 1.4);
    }
    if (st.hat[k]) {
      const open = st.openHat && k % 4 === 2;
      danceNoise(bus, t, open ? 0.16 : 0.035, 'highpass', st.tambourine ? 5200 : 7600, st.tambourine ? (k % 3 === 0 ? 0.13 : 0.07) : open ? 0.075 : 0.05);
      if (st.tambourine && k % 3 === 0) danceVoice(bus, t, 2900, 0.05, 'triangle', 0.02, 6000);
    }
    const b = st.bass[k];
    if (b != null) {
      const bLen = stepDur * (st.bassLen || 1.6);
      danceVoice(bus, t, midiHz(chordRoot + b - 12), bLen, st.bassWave || 'sawtooth', 0.15, st.bassWave === 'sine' ? 900 : 520);
      if (st.power) danceVoice(bus, t, midiHz(chordRoot + b + 7 - 12), bLen, 'sawtooth', 0.07, 900);
    }
    const l = st.lead[k];
    if (l != null) {
      const base = chordRoot + st.leadOct + l;
      danceVoice(bus, t, midiHz(base), stepDur * 1.8, st.leadWave || 'square', leadVol, 3200);
      if (st.chord) {
        danceVoice(bus, t, midiHz(base + 4), stepDur * 1.6, st.leadWave || 'square', leadVol * 0.6, 2800);
        danceVoice(bus, t, midiHz(base + 7), stepDur * 1.6, st.leadWave || 'square', leadVol * 0.6, 2800);
      }
    }
  }
}

// =========================================================
// FOOTSTEPS — procedural, per floor surface (hard tiles click, parquet knocks and creaks,
// linoleum squeaks, vents clang). `vol` already includes crouch/sprint scaling.
// =========================================================
let footAlt = 0;
export function playFootstep(surface = 'tile', vol = 0.5) {
  if (!audioCtx || isMuted || audioCtx.state !== 'running' || !noiseBuf) return;
  footAlt ^= 1;
  const pitch = (footAlt ? 1 : 0.93) * (0.94 + Math.random() * 0.12);
  const v = Math.max(0.02, Math.min(1, vol));
  const t = audioCtx.currentTime;
  const noise = (dur, type, freq, gain, q = 0.9) => {
    const src = audioCtx.createBufferSource();
    src.buffer = noiseBuf;
    src.playbackRate.value = pitch;
    const f = audioCtx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq * pitch;
    f.Q.value = q;
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(gain * v, t);
    g.gain.exponentialRampToValueAtTime(0.0003, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(masterGain);
    if (reverbSend && (surface === 'marble' || surface === 'tile' || surface === 'kitchen_tile' || surface === 'metal')) {
      const s = audioCtx.createGain();
      s.gain.value = 0.25 * v;
      g.connect(s);
      s.connect(reverbSend);
    }
    src.start(t, Math.random() * 0.4);
    src.stop(t + dur + 0.02);
    src.onended = () => {
      try { src.disconnect(); f.disconnect(); g.disconnect(); } catch {}
    };
  };
  const tone = (freq, dur, type, gain, endFreq = null) => {
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq * pitch, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq * pitch, t + dur);
    g.gain.setValueAtTime(gain * v, t);
    g.gain.exponentialRampToValueAtTime(0.0003, t + dur);
    o.connect(g);
    g.connect(masterGain);
    o.start(t);
    o.stop(t + dur + 0.02);
    o.onended = () => {
      try { o.disconnect(); g.disconnect(); } catch {}
    };
  };
  switch (surface) {
    case 'parquet':
      tone(150, 0.09, 'triangle', 0.22, 90);
      noise(0.06, 'bandpass', 650, 0.2);
      if (Math.random() < 0.18) tone(310, 0.22, 'sawtooth', 0.018, 250); // old boards creak
      break;
    case 'linoleum':
      noise(0.06, 'lowpass', 750, 0.26);
      if (Math.random() < 0.1) tone(1900, 0.06, 'sine', 0.025, 2300); // rubber sole squeak
      break;
    case 'epoxy':
      noise(0.07, 'bandpass', 1300, 0.22, 0.7);
      tone(110, 0.07, 'sine', 0.14, 70);
      break;
    case 'metal':
      tone(420, 0.14, 'square', 0.035, 380);
      tone(655, 0.11, 'square', 0.025, 600);
      noise(0.08, 'bandpass', 3000, 0.16, 2);
      break;
    case 'marble':
    case 'kitchen_tile':
    case 'pastry_tile':
    case 'tile':
    default:
      noise(0.035, 'highpass', 2600, 0.24);
      noise(0.07, 'bandpass', 950, 0.18);
      tone(140, 0.05, 'sine', 0.1, 90);
      break;
  }
}

// How loud each surface is for the animatronics (1 = normal floor)
export const FOOTSTEP_NOISE_MULT = {
  tile: 1, marble: 1.15, kitchen_tile: 1.12, pastry_tile: 1.1, parquet: 1.08, linoleum: 0.85, epoxy: 1, metal: 1.3,
};

// Animatronic footstep, panned left/right toward where it comes from (pan -1..1).
// Heavier and lower than the player's own steps so they are easy to tell apart.
export function playEntityFootstep(surface = 'tile', vol = 0.4, pan = 0, chasing = false) {
  if (!audioCtx || isMuted || audioCtx.state !== 'running' || !noiseBuf) return;
  const t = audioCtx.currentTime;
  const v = Math.max(0.02, Math.min(0.9, vol));
  const out = audioCtx.createStereoPanner ? audioCtx.createStereoPanner() : audioCtx.createGain();
  if (out.pan) out.pan.value = Math.max(-1, Math.min(1, pan));
  out.connect(masterGain);
  const hard = surface === 'marble' || surface === 'tile' || surface === 'kitchen_tile' || surface === 'pastry_tile' || surface === 'metal';
  // heavy thud
  const o = audioCtx.createOscillator();
  const og = audioCtx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(chasing ? 95 : 80, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
  og.gain.setValueAtTime(0.5 * v, t);
  og.gain.exponentialRampToValueAtTime(0.0003, t + 0.18);
  o.connect(og);
  og.connect(out);
  o.start(t);
  o.stop(t + 0.2);
  // servo/metal clink of the animatronic foot on hard floors, muffled knock on soft ones
  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuf;
  const f = audioCtx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = hard ? 2200 : 520;
  f.Q.value = hard ? 3 : 0.8;
  const ng = audioCtx.createGain();
  ng.gain.setValueAtTime((hard ? 0.22 : 0.3) * v, t);
  ng.gain.exponentialRampToValueAtTime(0.0003, t + (hard ? 0.09 : 0.07));
  src.connect(f);
  f.connect(ng);
  ng.connect(out);
  src.start(t, Math.random() * 0.4);
  src.stop(t + 0.12);
  setTimeout(() => {
    try { o.disconnect(); og.disconnect(); src.disconnect(); f.disconnect(); ng.disconnect(); out.disconnect(); } catch {}
  }, 400);
}

// =========================================================
// CALVANICO ROYALE — gunshots by weapon class (distance/pan aware), hit markers, UI blips
// =========================================================
export function playRoyaleShot(cls = 'ar', vol = 1, pan = 0) {
  if (!audioCtx || isMuted || audioCtx.state !== 'running' || !noiseBuf) return;
  const t = audioCtx.currentTime;
  const v = Math.max(0.01, Math.min(1, vol));
  const out = audioCtx.createStereoPanner ? audioCtx.createStereoPanner() : audioCtx.createGain();
  if (out.pan) out.pan.value = Math.max(-1, Math.min(1, pan));
  out.connect(masterGain);
  const spec = {
    ar: { f: 1800, d: 0.11, body: 140, g: 0.34 },
    smg: { f: 2400, d: 0.07, body: 180, g: 0.26 },
    pistol: { f: 2200, d: 0.09, body: 200, g: 0.28 },
    shotgun: { f: 900, d: 0.26, body: 80, g: 0.46 },
    sniper: { f: 1400, d: 0.42, body: 70, g: 0.5 },
    rocket: { f: 500, d: 0.5, body: 60, g: 0.36 },
  }[cls] || { f: 1800, d: 0.1, body: 140, g: 0.3 };
  // far shots lose their high end
  const far = 1 - v;
  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuf;
  const f = audioCtx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(spec.f * (1 - far * 0.7), t);
  f.frequency.exponentialRampToValueAtTime(Math.max(120, spec.f * 0.15), t + spec.d);
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(spec.g * v, t);
  g.gain.exponentialRampToValueAtTime(0.0004, t + spec.d * (1 + far));
  src.connect(f);
  f.connect(g);
  g.connect(out);
  if (reverbSend && v < 0.7) {
    const s = audioCtx.createGain();
    s.gain.value = 0.35 * v;
    g.connect(s);
    s.connect(reverbSend);
  }
  src.start(t, Math.random() * 0.5);
  src.stop(t + spec.d * 2 + 0.05);
  const o = audioCtx.createOscillator();
  const og = audioCtx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(spec.body, t);
  o.frequency.exponentialRampToValueAtTime(spec.body * 0.4, t + spec.d);
  og.gain.setValueAtTime(spec.g * 0.8 * v, t);
  og.gain.exponentialRampToValueAtTime(0.0004, t + spec.d);
  o.connect(og);
  og.connect(out);
  o.start(t);
  o.stop(t + spec.d + 0.05);
  setTimeout(() => {
    try { src.disconnect(); f.disconnect(); g.disconnect(); o.disconnect(); og.disconnect(); out.disconnect(); } catch {}
  }, (spec.d * 2 + 0.6) * 1000);
}

export function playRoyaleHitMarker(headshot = false, shield = false) {
  if (!audioCtx || isMuted || audioCtx.state !== 'running') return;
  if (headshot) {
    playTone(1760, 0.07, 'triangle', 0.09);
    playTone(2640, 0.12, 'sine', 0.06);
  } else if (shield) {
    playTone(1320, 0.05, 'triangle', 0.07);
    playTone(980, 0.06, 'sine', 0.04);
  } else {
    playTone(880, 0.05, 'square', 0.05);
  }
}

export function playRoyaleUiBlip(kind = 0) {
  playTone(kind ? 1046 : 740, 0.05, 'triangle', 0.04);
}
