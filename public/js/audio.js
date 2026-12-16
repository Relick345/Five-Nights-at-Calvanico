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
    masterGain.gain.value = isMuted ? 0 : 0.75;
    masterGain.connect(audioCtx.destination);

    // Pre-generate white noise buffer for shotgun, blood splatter & electric arcs
    noiseBuf = audioCtx.createBuffer(1, audioCtx.sampleRate * 0.6, audioCtx.sampleRate);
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
  if (masterGain) masterGain.gain.value = isMuted ? 0 : 0.75;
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
  playNoiseBurst(0.36, 2200, 0.55, 'lowpass');
  playTone(95, 0.22, 'sawtooth', 0.45);
  playTone(54, 0.28, 'triangle', 0.42);
  // Crisp pump-action rack sound after shot
  setTimeout(() => {
    playNoiseBurst(0.08, 3200, 0.16, 'bandpass');
    playTone(340, 0.06, 'square', 0.1);
  }, 360);
  setTimeout(() => {
    playNoiseBurst(0.08, 2800, 0.18, 'bandpass');
    playTone(460, 0.06, 'square', 0.1);
  }, 480);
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
  // Distinct, unmistakable 4-ring acoustic lure alarm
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
  const interval = Math.max(320, 950 - intensity * 600);
  if (now - lastHeartbeat < interval) return;
  lastHeartbeat = now;
  const vol = Math.min(0.42, 0.12 + intensity * 0.28);
  playTone(56, 0.13, 'sine', vol);
  setTimeout(() => playTone(48, 0.11, 'sine', vol * 0.72), 140);
}

export function playJumpscareSound(entityId = 'gaudieri') {
  ensureAudio();
  const baseFreq = entityId === 'diva' ? 280 : entityId === 'neko' ? 230 : 105;
  playNoiseBurst(0.45, 2600, 0.5, 'bandpass');
  playTone(baseFreq, 1.5, 'sawtooth', 0.48);
  playTone(490, 1.4, 'square', 0.36, 18);
  playTone(790, 1.15, 'sawtooth', 0.32, -24);
  setTimeout(() => playTone(215, 0.9, 'sawtooth', 0.42), 100);
  setTimeout(() => playTone(660, 0.75, 'square', 0.34), 220);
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
    playTone(88, 0.14, 'square', 0.12);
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
