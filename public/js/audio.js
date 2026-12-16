let audioCtx = null;
let masterGain = null;
let droneGain = null;
let isMuted = false;
let musicStep = 0;
let lastMusicTick = 0;

const LOBBY_MELODY = [659.25, 493.88, 523.25, 440.0, 659.25, 587.33, 493.88, 392.0];
const EERIE_NOTES = [293.66, 0, 311.13, 0, 261.63, 0, 0, 246.94];

export function ensureAudio() {
  if (!audioCtx) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    audioCtx = new AudioCtor();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = isMuted ? 0 : 0.72;
    masterGain.connect(audioCtx.destination);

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
  if (masterGain) masterGain.gain.value = isMuted ? 0 : 0.72;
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

export function playJumpscareSound(entityId = 'gaudieri') {
  ensureAudio();
  const baseFreq = entityId === 'diva' ? 280 : entityId === 'neko' ? 230 : 105;
  playTone(baseFreq, 1.5, 'sawtooth', 0.45);
  playTone(490, 1.4, 'square', 0.35, 18);
  playTone(790, 1.15, 'sawtooth', 0.3, -24);
  setTimeout(() => playTone(215, 0.9, 'sawtooth', 0.4), 100);
  setTimeout(() => playTone(660, 0.75, 'square', 0.32), 220);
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
