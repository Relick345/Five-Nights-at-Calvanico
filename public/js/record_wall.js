// ============================================================================
// Five Nights at Calvanico — Record Wall & Fortnite-Style Lobby Music Manager
// ============================================================================
// Uses direct external streaming (zero heavy audio bundled in repo).
// In the Lobby: plays punchy chorus/highlight snippets with smooth fades.
// In the Record Wall: plays the full track from 0:00 with full seek controls.

import { extractCoverColorsAsync, computeLyricsPalette } from './ui_customizer.js';
import { VideoPlaylist, VIDEO_TRACKS, PLAYLIST_NAME, videoSleeve, watchUrl, fetchSongLyrics } from './video_playlist.js';
import { SpotifyPlayer } from './spotify_embed.js';

const STORAGE_KEY = 'fnac_lobby_music_v1';
const CUSTOM_LRC_KEY = 'fnac_custom_lrc_v1';
const RADIO_PREFS_KEY = 'fnac_radio_prefs_v1';
const SPOTIFY_PREFS_KEY = 'fnac_spotify_prefs_v1';
const SPOTIFY_PKCE_SESSION_KEY = 'fnac_spotify_pkce_session_v1';
const SPOTIFY_PKCE_PENDING_KEY = 'fnac_spotify_pkce_pending_v1';
const SPOTIFY_PKCE_CALLBACK_KEY = 'fnac_spotify_pkce_callback_v1';
const SPOTIFY_CLIENT_KEY = 'fnac_spotify_client_id_v1';
const SPOTIFY_LINK_KEY = 'fnac_spotify_link_v1';
const SPOTIFY_SCOPES = 'user-read-private user-read-email playlist-read-private playlist-read-collaborative user-library-read';

function spBase64Url(bytes) {
  let str = '';
  for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function spRandomToken(byteLen = 32) {
  const arr = new Uint8Array(byteLen);
  crypto.getRandomValues(arr);
  return spBase64Url(arr);
}

async function spSha256Challenge(verifier) {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return spBase64Url(new Uint8Array(digest));
}

function getSpotifyPkceRedirectUri() {
  return new URL('./spotify-callback.html', window.location.href).href;
}

// "https://open.spotify.com/intl-it/playlist/xyz?si=…" or "spotify:playlist:xyz" -> { type, id }
export function parseSpotifyLink(text) {
  const m = String(text || '').trim().match(/(?:open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?|spotify:)(track|album|playlist|artist|episode|show)[/:]([A-Za-z0-9]{10,40})/i);
  return m ? { type: m[1].toLowerCase(), id: m[2] } : null;
}

function loadSpotifyLink() {
  try {
    return parseSpotifyLink(localStorage.getItem(SPOTIFY_LINK_KEY));
  } catch {
    return null;
  }
}

function makeSpotifySleeveDataUrl() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
    <defs>
      <radialGradient id="sg" cx="35%" cy="30%" r="80%">
        <stop offset="0%" stop-color="#1ed760"/>
        <stop offset="55%" stop-color="#15803d"/>
        <stop offset="100%" stop-color="#052e16"/>
      </radialGradient>
    </defs>
    <rect width="400" height="400" fill="url(#sg)"/>
    <circle cx="200" cy="176" r="88" fill="#090b10" opacity="0.92"/>
    <path d="M148 152c36-11 77-8 108 11" fill="none" stroke="#1ed760" stroke-width="11" stroke-linecap="round"/>
    <path d="M156 179c29-9 63-6 89 9" fill="none" stroke="#1ed760" stroke-width="9" stroke-linecap="round"/>
    <path d="M165 204c23-7 50-5 70 7" fill="none" stroke="#1ed760" stroke-width="7.5" stroke-linecap="round"/>
    <text x="200" y="316" text-anchor="middle" font-family="Plus Jakarta Sans,sans-serif" font-weight="900" font-size="34" letter-spacing="4" fill="#ffffff">SPOTIFY</text>
    <text x="200" y="346" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="13" letter-spacing="2" fill="#bbf7d0">LIBRERIA &amp; PLAYLIST</text>
  </svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}

const DEFAULT_RADIO_PREFS = Object.freeze({
  enabledSurvival: false,
  enabledRacing: false,
  source: 'discs',
  volume: 0.42,
  shuffle: true,
});

function loadRadioPrefs() {
  try {
    const raw = localStorage.getItem(RADIO_PREFS_KEY);
    if (!raw) return { ...DEFAULT_RADIO_PREFS };
    const p = JSON.parse(raw);
    return {
      enabledSurvival: Boolean(p?.enabledSurvival),
      enabledRacing: Boolean(p?.enabledRacing),
      source: p?.source === 'spotify' ? 'spotify' : 'discs',
      volume: typeof p?.volume === 'number' && Number.isFinite(p.volume) ? Math.max(0.08, Math.min(1, p.volume)) : 0.42,
      shuffle: p?.shuffle !== false,
    };
  } catch {
    return { ...DEFAULT_RADIO_PREFS };
  }
}

function saveRadioPrefs(p) {
  try {
    localStorage.setItem(RADIO_PREFS_KEY, JSON.stringify(p));
  } catch {}
}

function loadSpotifyPrefs() {
  try {
    const raw = localStorage.getItem(SPOTIFY_PREFS_KEY);
    if (!raw) return { lastPlaylistId: '__liked__', lastPlaylistName: 'Brani che ti piacciono', shuffle: false };
    const p = JSON.parse(raw);
    return {
      lastPlaylistId: typeof p?.lastPlaylistId === 'string' && p.lastPlaylistId ? p.lastPlaylistId.slice(0, 80) : '__liked__',
      lastPlaylistName: typeof p?.lastPlaylistName === 'string' && p.lastPlaylistName ? p.lastPlaylistName.slice(0, 80) : 'Brani che ti piacciono',
      shuffle: Boolean(p?.shuffle),
    };
  } catch {
    return { lastPlaylistId: '__liked__', lastPlaylistName: 'Brani che ti piacciono', shuffle: false };
  }
}

function saveSpotifyPrefs(p) {
  try {
    localStorage.setItem(SPOTIFY_PREFS_KEY, JSON.stringify(p));
  } catch {}
}

// Word-by-word synchronized LRC for fnac_original (Five Nights at Calvanico — Club Groove)
const FNAC_ORIGINAL_LRC = `[ti:Five Nights at Calvanico (Club Groove)]
[ar:The Living Tombstone - Five Nights at Calvanico]
[by:Qoder]

[00:00.76]Cinque [00:01.36]notti [00:01.96]dentro [00:02.36]a [00:02.56]Calvanico
[00:03.50]Vado [00:03.80]da [00:04.04]Freddy [00:04.30]per [00:04.56]la [00:04.80]pizza
[00:05.00]Ma [00:05.20]qui [00:05.54]c'è [00:05.68]il [00:05.88]panico
[00:06.24]Perché [00:06.58]in [00:06.88]questi [00:07.12]corridoi
[00:08.20]Stretti [00:08.50]e [00:08.74]bui
[00:09.26]C'è [00:09.36]Gaudieri [00:09.80]come [00:10.14]Bonnie
[00:10.42]E [00:10.62]sembra [00:10.90]proprio [00:11.24]lui
[00:11.44]Cinque [00:12.26]notti [00:13.20]con [00:13.44]le [00:13.66]scienze [00:13.98]intorno
[00:14.65]Gli [00:15.32]orchi [00:15.60]ti [00:15.88]fissano [00:16.22]a [00:16.46]mezzogiorno
[00:17.80]Gaudieri [00:18.36]promette [00:18.78]un [00:18.92]bel [00:19.06]più [00:19.26]sul [00:19.58]registro
[00:20.24]Ma [00:20.42]non [00:20.64]lo [00:20.86]mette [00:21.08]mai [00:21.42]questo [00:21.76]brutto [00:22.46]mostro
[00:23.12]Guarda [00:23.90]a [00:23.98]Russo [00:24.32]di [00:24.50]scienze [00:25.00]che [00:25.28]passa
[00:25.72]Sembra [00:26.18]stralunato [00:26.86]con [00:27.12]la [00:27.34]vista [00:27.74]bassa
[00:28.04]Perché [00:29.00]da [00:29.26]zio [00:29.56]Ben [00:29.78]ne [00:29.96]ha [00:30.04]appena [00:30.44]mangiato
[00:31.46]Eppure [00:31.98]Chiodo [00:32.42]non [00:32.54]ha [00:32.68]ancora [00:33.10]spiegato
[00:33.98]Mano [00:34.48]sulla [00:34.66]faccia [00:35.06]e [00:35.14]dorme [00:35.40]Chiodo [00:35.68]in [00:35.82]cattedra
[00:36.54]Chiedi [00:36.90]a [00:37.04]Lorenzo [00:37.48]Brancux [00:37.94]se [00:38.10]sta [00:38.24]in [00:38.62]quest'algebra
[00:39.48]Ma [00:39.84]tu [00:40.06]sei [00:40.18]sempre [00:40.52]stato [00:40.72]in [00:41.00]questa [00:41.18]classe [00:41.46]qua
[00:41.92]Se [00:42.24]non [00:42.42]capisci [00:42.88]niente, [00:43.40]se [00:43.52]ciao, [00:44.10]ti [00:44.34]fa!
[00:47.32]Five [00:47.90]Nights [00:48.48]at [00:48.74]Calvanico
[00:52.74]Five [00:53.32]Nights [00:53.90]at [00:54.16]Calvanico
[00:57.70]Five [00:58.54]Nights [00:59.38]at [00:59.64]Calvanico
[01:02.64]Five [01:03.96]Nights [01:04.84]at [01:05.06]Calvanico
[01:07.02]Gaudieri, [01:08.74]Bonnie [01:09.44]Blue, [01:10.52]Sweetie [01:11.04]Fox [01:11.24]e [01:11.52]tante [01:12.10]più
[01:12.42]Girano [01:12.86]intorno [01:13.32]a [01:13.56]Russo [01:13.88]e [01:14.00]Chiodo [01:14.38]come [01:15.14]pianeti [01:15.90]attorno [01:16.22]al [01:16.44]sole
[01:18.20]Gaudieri, [01:19.70]Bonnie [01:20.38]Blue, [01:21.26]Sweetie [01:21.86]Fox [01:22.16]e [01:22.38]tante [01:22.94]più
[01:23.30]Promette [01:24.12]un'annotazione [01:24.82]positiva [01:25.82]ma [01:26.22]resta [01:26.56]solo [01:26.78]un [01:26.98]sogno [01:27.24]che [01:27.48]non [01:27.72]arriva
[01:30.46]Five [01:31.34]Nights [01:32.14]at [01:32.42]Calvanico
[01:35.28]Five [01:36.68]Nights [01:37.54]at [01:37.80]Calvanico
[01:41.30]Five [01:42.18]Nights [01:43.02]at [01:43.26]Calvanico
[01:46.28]Five [01:47.68]Nights [01:48.44]at [01:48.72]Calvanico
[01:49.42]Questo [01:50.46]è [01:50.60]un [01:50.74]avvertimento [01:51.40]per [01:51.62]gli [01:51.82]studenti [01:52.28]futuri
[01:53.48]Con [01:53.86]Chiodo [01:54.18]che [01:54.34]si [01:54.56]addormenta [01:55.24]contro [01:55.62]i [01:55.86]muri
[01:56.34]A [01:56.60]quelli [01:56.88]di [01:57.12]quarta [01:57.46]invece [01:57.84]dico [01:58.42]piano
[01:58.90]Che [01:59.28]anche [01:59.54]i [01:59.66]prof [01:59.76]non [01:59.98]sanno [02:00.26]dove [02:00.52]andiamo
[02:01.16]Gaudieri [02:01.62]da [02:01.82]Calvanico
[02:02.58]Ride [02:03.00]sul [02:03.22]divano, [02:04.04]ride [02:04.34]sul [02:04.62]divano
[02:14.40]Five [02:15.06]Nights [02:15.72]at [02:16.00]Calvanico
[02:19.42]Five [02:20.38]Nights [02:21.20]at [02:21.50]Calvanico
[02:24.42]Five [02:25.78]Nights [02:26.68]at [02:26.86]Calvanico
[02:30.42]Five [02:31.28]Nights [02:32.08]at [02:32.34]Calvanico
[02:57.42]Five [02:58.82]Nights [02:58.83]at [02:58.84]Calvanico`;

// Word-by-word synchronized LRC for fnac_talkbox (Five Nights — Clean Base + Talk Box Vocal)
const FNAC_TALKBOX_LRC = `[ti:Five Nights (Clean Base + Talk Box Vocal)]
[ar:The Living Tombstone - Five Nights at Calvanico]
[by:Qoder]

[00:11.20]Cinque [00:12.04]notti [00:12.42]a [00:12.56]Calvanico
[00:14.02]Da [00:14.18]Freddy [00:14.66]prendo [00:15.20]la [00:15.48]pizza
[00:16.26]Corridoi [00:17.70]stretti [00:18.12]e [00:18.34]bui
[00:18.98]Gaudieri [00:19.40]come [00:19.89]Bonnie, [00:20.38]sembra [00:21.04]lui
[00:22.50]Cinque [00:23.34]notti [00:23.80]qua [00:24.06]dentro
[00:25.34]E [00:25.46]qui [00:25.98]c'è [00:26.16]sempre [00:26.62]il [00:26.98]panico
[00:27.62]Perché [00:28.14]in [00:28.40]questi [00:28.92]stretti [00:29.74]corridoi
[00:30.88]E [00:31.22]sembra [00:31.78]proprio [00:32.32]lui, [00:32.80]sì
[00:33.28]Gaudieri, [00:34.00]Ga, [00:34.72]Bonnie [00:35.44]Blue, [00:35.98]Fox, [00:36.46]Sweetie [00:36.84]Fox [00:37.08]e [00:37.54]tante [00:38.14]più
[00:38.50]Un [00:38.88]più [00:39.04]sul [00:39.40]registro
[00:40.46]Ma [00:40.60]non [00:40.88]arriva [00:41.44]mai
[00:42.12]Solo [00:42.24]un [00:42.52]sogno [00:43.24]che [00:43.74]non [00:44.30]arriva
[00:46.34]Avvertimento, [00:47.10]che [00:47.48]anche [00:47.80]i [00:48.12]prof [00:48.32]non [00:48.76]sanno [00:49.38]dove [00:49.92]andiamo
[00:51.22]Unisciti [00:52.14]a [00:52.36]noi
[00:52.66]O [00:53.00]resta [00:53.29]e [00:53.58]difendi
[00:54.14]D'altronde [00:54.80]hai [00:55.08]solo [00:55.68]questo
[00:56.20]Five [00:56.88]Nights [00:57.32]at [00:57.54]Calvanico
[00:59.20]È [00:59.34]qui [00:59.72]dove [01:00.12]vuoi [01:00.64]star
[01:01.74]Non [01:02.78]ti [01:03.20]capisco
[01:05.02]Perché [01:05.20]ci [01:05.58]vuoi [01:06.02]restar
[01:07.72]Five [01:08.12]Nights [01:08.62]at [01:08.80]Calvanico
[01:10.50]È [01:10.64]qui [01:11.02]dove [01:11.38]vuoi [01:11.92]star
[01:13.18]Non [01:14.10]ti [01:14.54]capisco
[01:16.22]Perché [01:16.52]ci [01:16.90]vuoi [01:17.20]restar
[01:18.90]Five [01:19.44]Nights [01:19.90]at [01:20.10]Calvanico
[01:23.04]Ride [01:23.96]sul [01:24.34]divano
[01:30.20]Notti, [01:31.12]scienze [01:31.62]intorno
[01:32.88]Gli [01:32.96]orchi [01:33.22]fissan [01:34.04]mezzogiorno
[01:35.80]Gaudieri [01:36.50]promette [01:37.20]un [01:37.80]più
[01:38.40]Ma [01:38.50]non [01:38.74]lo [01:38.96]mette [01:39.82]quel [01:40.12]mostro
[01:41.24]Gaudieri [01:42.00]gira [01:42.28]intorno [01:42.82]a [01:43.18]Russo [01:43.50]e [01:43.70]Chiodo
[01:44.26]Come [01:44.60]pianeti [01:45.12]attorno [01:45.64]al [01:45.94]sole
[01:46.44]Non [01:46.90]ha [01:47.12]mangiato [01:48.00]da [01:48.36]zio [01:48.80]Ben
[01:49.24]Chiodo [01:50.00]non [01:50.18]ha [01:50.50]ancora [01:51.08]spiegato
[01:53.58]Mano [01:54.00]sulla [01:54.28]faccia
[01:54.54]E [01:54.80]Chiodo [01:55.25]dorme [01:55.69]in [01:56.14]cattedra
[01:56.82]Chiedi [01:57.26]a [01:57.70]Brancux [01:58.14]se [01:58.48]sta [01:58.78]in [01:59.28]quest'algebra
[02:00.46]Tu [02:00.90]sei [02:01.20]qua [02:01.48]dentro
[02:02.36]Sei [02:02.48]sempre [02:02.86]stato [02:03.24]in [02:03.58]questa [02:03.86]classe
[02:04.38]Se [02:04.90]non [02:05.30]capisci [02:05.72]niente
[02:06.14]Niente: [02:06.94]sei [02:07.06]ciao, [02:07.36]ti [02:07.66]fa, [02:08.20]non [02:08.26]ti [02:08.58]salverà
[02:10.22]Unisciti [02:11.20]a [02:11.46]noi
[02:11.72]O [02:12.04]resta [02:12.33]e [02:12.62]difendi
[02:13.30]Dove [02:13.92]andiamo? [02:14.70]Non [02:15.22]lo [02:15.52]sa
[02:15.54]Five [02:16.00]Nights [02:16.38]at [02:16.64]Calvanico
[02:18.26]È [02:18.40]qui [02:18.76]dove [02:19.16]vuoi [02:19.68]star
[02:21.38]Non [02:21.84]ti [02:22.32]capisco
[02:24.08]Perché [02:24.28]ci [02:24.68]vuoi [02:25.10]restar
[02:26.74]Five [02:27.20]Nights [02:27.66]at [02:27.88]Calvanico
[02:29.56]È [02:29.72]qui [02:30.06]dove [02:30.46]vuoi [02:30.98]star
[02:32.40]Non [02:33.16]ti [02:33.62]capisco
[02:35.26]Perché [02:35.58]ci [02:35.92]vuoi [02:36.30]restar
[02:37.96]Five [02:38.52]Nights [02:38.94]at [02:39.16]Calvanico
[02:41.24]Gaudieri [02:41.98]da [02:42.18]Calvanico
[02:45.92]Ride [02:47.32]sul [02:47.92]divano`;

function distributeWords(text, start, end) {
  const rawWords = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!rawWords.length) return [];
  const dur = Math.max(0.25, end - start);
  const weights = rawWords.map((w) => {
    const cleanLen = w.replace(/[^a-zA-Z0-9À-ÿ]/g, '').length;
    return Math.max(1.2, cleanLen + (/[,.!?]$/.test(w) ? 1.4 : 0));
  });
  const totalW = weights.reduce((a, b) => a + b, 0) || 1;
  let cursor = start;
  return rawWords.map((w, i) => {
    const span = dur * (weights[i] / totalW);
    const t = cursor;
    cursor += span;
    return { w, t, end: cursor };
  });
}

function parseTimestamp(minStr, secStr, fracStr = '') {
  const m = Number(minStr) || 0;
  const s = Number(secStr) || 0;
  let frac = 0;
  if (fracStr) {
    const norm = fracStr.length === 1 ? fracStr + '00' : fracStr.length === 2 ? fracStr + '0' : fracStr.slice(0, 3);
    frac = (Number(norm) || 0) / 1000;
  }
  return Math.max(0, m * 60 + s + frac);
}

function parseLrc(rawText, extraOffsetSec = 0) {
  const text = String(rawText || '').replace(/\r/g, '');
  let offsetSec = Number.isFinite(extraOffsetSec) ? extraOffsetSec : 0;
  const offsetMatch = text.match(/\[offset:\s*([+-]?\d+)\s*\]/i);
  if (offsetMatch) offsetSec += (Number(offsetMatch[1]) || 0) / 1000;

  const entries = [];
  let hasExactWords = false;

  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;

    // Match leading consecutive [mm:ss.xx] tags to distinguish repeated-line LRC from inline word-by-word [mm:ss.xx] LRC
    const leadMatch = line.match(/^(?:\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\])+/);
    if (!leadMatch) continue;

    const leadBlock = leadMatch[0];
    const rest = line.slice(leadBlock.length);
    const inlineBracketRe = /\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/;

    if (inlineBracketRe.test(rest)) {
      // Inline bracket word-by-word Enhanced LRC: [00:11.20]Cinque [00:12.04]notti ...
      const segRe = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]\s*([^\[]*)/g;
      const wordMatches = [];
      let sm;
      while ((sm = segRe.exec(line)) !== null) {
        const wt = Math.max(0, parseTimestamp(sm[1], sm[2], sm[3]) + offsetSec);
        const chunk = (sm[4] || '').trim();
        if (chunk) {
          chunk.split(/\s+/).filter(Boolean).forEach((w) => {
            wordMatches.push({ w, t: wt, end: wt + 0.35 });
          });
        }
      }
      if (wordMatches.length) {
        hasExactWords = true;
        const cleanText = wordMatches.map((x) => x.w).join(' ');
        for (let i = 0; i < wordMatches.length - 1; i++) {
          wordMatches[i].end = Math.max(wordMatches[i].t + 0.01, wordMatches[i + 1].t);
        }
        entries.push({
          start: wordMatches[0].t,
          text: cleanText,
          words: wordMatches,
          exactWords: true,
        });
      }
      continue;
    }

    const tagRe = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
    const times = [];
    let m;
    while ((m = tagRe.exec(leadBlock)) !== null) {
      times.push(Math.max(0, parseTimestamp(m[1], m[2], m[3]) + offsetSec));
    }
    if (!times.length) continue;

    const content = rest.trim();
    if (!content) continue;

    // Enhanced LRC angle-bracket word tags: <mm:ss.xx> word
    const wordTagRe = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>\s*([^<]*)/g;
    const wordMatches = [];
    let wm;
    while ((wm = wordTagRe.exec(content)) !== null) {
      const wt = Math.max(0, parseTimestamp(wm[1], wm[2], wm[3]) + offsetSec);
      const chunk = (wm[4] || '').trim();
      if (chunk) {
        chunk.split(/\s+/).filter(Boolean).forEach((w) => {
          wordMatches.push({ w, t: wt, end: wt + 0.35 });
        });
      }
    }

    if (wordMatches.length) {
      hasExactWords = true;
      const cleanText = wordMatches.map((x) => x.w).join(' ');
      for (let i = 0; i < wordMatches.length - 1; i++) {
        wordMatches[i].end = Math.max(wordMatches[i].t + 0.01, wordMatches[i + 1].t);
      }
      entries.push({
        start: Math.min(times[0], wordMatches[0].t),
        text: cleanText,
        words: wordMatches,
        exactWords: true,
      });
    } else {
      times.forEach((t) => {
        entries.push({
          start: t,
          text: content,
          words: null,
          exactWords: false,
        });
      });
    }
  }

  entries.sort((a, b) => a.start - b.start);
  const lines = entries.map((e, i) => {
    const nextStart = entries[i + 1]?.start;
    const end = nextStart != null && nextStart > e.start
      ? Math.min(e.start + 12, nextStart)
      : e.start + Math.max(2.2, Math.min(6, e.text.length * 0.085));
    const words = e.words
      ? e.words.map((w, wi) => ({
          w: w.w,
          t: w.t,
          end: wi === e.words.length - 1 ? Math.max(w.t + 0.2, end) : w.end,
        }))
      : distributeWords(e.text, e.start, end);
    return { text: e.text, start: e.start, end, words };
  });

  return { lines, isExactWords: hasExactWords };
}

const FNAC_ORIGINAL_PARSED = parseLrc(FNAC_ORIGINAL_LRC);
const FNAC_TALKBOX_PARSED = parseLrc(FNAC_TALKBOX_LRC);

function loadCustomLrcMap() {
  try {
    const raw = localStorage.getItem(CUSTOM_LRC_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveCustomLrcMap(map) {
  try {
    localStorage.setItem(CUSTOM_LRC_KEY, JSON.stringify(map));
    window.dispatchEvent(new Event('fnac-prefs-changed'));
  } catch {}
}

// The songs of the playlist seen as normal tracks (title, colours, words)
const VIDEO_SONGS = VIDEO_TRACKS.map((t, i) => ({
  id: `video_${t.id}`,
  empty: false,
  isVideo: true,
  isSong: true,
  videoIdx: i,
  title: t.title,
  subtitle: `${t.game} · ${PLAYLIST_NAME}`,
  artist: t.artist,
  tag: `CANZONE ${i + 1} DI ${VIDEO_TRACKS.length}`,
  cover: videoSleeve(t, i + 1),
  audioUrl: null,
  pageUrl: watchUrl(t.id),
  color: t.color,
  labelColor: t.accent,
  lyrics: [],
  lyricsSource: 'none',
  lyricsExactWords: false,
}));

// The cover of the playlist record: the five colours of its songs
function playlistSleeve() {
  const bars = VIDEO_TRACKS.map((t, i) => `<rect x="${i * 80}" width="80" height="400" fill="${t.color}"/><rect x="${i * 80}" y="${250 - i * 34}" width="80" height="9" fill="${t.accent}"/><text x="${i * 80 + 40}" y="${238 - i * 34}" text-anchor="middle" font-family="Plus Jakarta Sans,sans-serif" font-weight="900" font-size="30" fill="${t.accent}">${i + 1}</text>`).join('');
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">${bars}<rect y="270" width="400" height="130" fill="#0b0b10"/><text x="24" y="318" font-family="Plus Jakarta Sans,sans-serif" font-weight="900" font-size="34" fill="#fff">Final Taad Freddie</text><text x="24" y="354" font-family="Plus Jakarta Sans,sans-serif" font-weight="900" font-size="28" fill="#f5c518">Song Playlist</text><text x="24" y="382" font-family="JetBrains Mono,monospace" font-size="14" fill="#fff" fill-opacity=".7">5 canzoni con video</text></svg>`)}`;
}

export const RECORD_TRACKS = [
  {
    id: 'fnac_original',
    empty: false,
    title: 'Five Nights at Calvanico',
    shortTitle: 'FNC · Sigla',
    subtitle: 'Sigla Originale · Club Groove',
    artist: 'instantShare77',
    year: 2026,
    tag: 'SIGLA ORIGINALE',
    genre: 'Synth-Rock · Club Groove',
    cover: './assets/logo.png',
    audioUrl: 'https://media.flowmusic.app/clips/66165e34-6583-48ea-b57d-3764e756575c.m4a',
    pageUrl: 'https://www.flowmusic.app/song/66165e34-6583-48ea-b57d-3764e756575c',
    color: '#b91c1c',
    labelColor: '#dc2626',
    spineLabel: 'Sigla',
    dark: true,
    // Relative chorus/highlight windows cycled while chilling in the Lobby
    highlights: [
      { startPct: 0.24, durationSec: 26 },
      { startPct: 0.50, durationSec: 28 },
      { startPct: 0.72, durationSec: 24 },
    ],
    lyrics: FNAC_ORIGINAL_PARSED.lines,
    lyricsSource: 'lrc',
    lyricsExactWords: FNAC_ORIGINAL_PARSED.isExactWords,
  },
  // Final Taad Freddie Song Playlist: one record, five songs inside
  {
    id: 'video_playlist',
    empty: false,
    isVideo: true,
    title: PLAYLIST_NAME,
    shortTitle: 'Taad Freddie',
    subtitle: `${VIDEO_TRACKS.length} canzoni con video ufficiale`,
    artist: 'The Living Tombstone',
    year: 2026,
    tag: 'PLAYLIST · 5 CANZONI',
    genre: 'FNAF',
    cover: playlistSleeve(),
    audioUrl: null,
    pageUrl: null,
    color: '#5b1a12',
    labelColor: '#f5c518',
    spineLabel: '5 canzoni',
    dark: true,
    highlights: [],
    lyrics: [],
    lyricsSource: 'none',
    lyricsExactWords: false,
  },
  {
    id: 'fnac_talkbox',
    empty: false,
    title: 'Five Nights (Clean Base + Talk Box Vocal)',
    shortTitle: 'Talk Box',
    subtitle: 'Clean Base + Talk Box Vocal',
    artist: 'instantShare77',
    year: 2026,
    tag: 'TALK BOX VOCAL',
    genre: 'Clean Base · Talk Box Vocal',
    cover: './assets/logo.png',
    audioUrl: 'https://media.flowmusic.app/clips/943ac597-e290-4112-b2d6-17ee9c62450f.m4a',
    pageUrl: 'https://www.flowmusic.app/song/943ac597-e290-4112-b2d6-17ee9c62450f',
    color: '#b45309',
    labelColor: '#f59e0b',
    spineLabel: 'Talk Box',
    dark: true,
    highlights: [
      { startPct: 0.25, durationSec: 26 },
      { startPct: 0.52, durationSec: 26 },
      { startPct: 0.74, durationSec: 24 },
    ],
    lyrics: FNAC_TALKBOX_PARSED.lines,
    lyricsSource: 'lrc',
    lyricsExactWords: FNAC_TALKBOX_PARSED.isExactWords,
  },
  {
    id: 'spotify_hub',
    empty: false,
    isSpotifyHub: true,
    title: 'Spotify',
    shortTitle: 'Spotify',
    subtitle: 'Collega il tuo account · Playlist & Brani Preferiti',
    artist: 'Spotify Web API',
    year: 2026,
    tag: 'SPOTIFY INTEGRATO',
    genre: 'Le tue Playlist & Libreria',
    cover: makeSpotifySleeveDataUrl(),
    audioUrl: null,
    pageUrl: 'https://open.spotify.com/',
    color: '#1db954',
    labelColor: '#1ed760',
    spineLabel: 'Spotify',
    dark: true,
    highlights: [],
    lyrics: [],
    lyricsSource: 'none',
    lyricsExactWords: false,
  },
  // Empty chunky placeholder slots waiting for future tracks
  ...Array.from({ length: 2 }, (_, idx) => {
    const palette = [
      '#242731',
      '#1e2430',
      '#2a2226',
      '#1f2624',
      '#252231',
      '#272522',
    ];
    return {
      id: `empty_${idx + 1}`,
      empty: true,
      slotNumber: idx + 5,
      title: `Slot ${String(idx + 5).padStart(2, '0')}`,
      shortTitle: 'VUOTO',
      spineLabel: 'Vuoto',
      subtitle: 'In arrivo prossimamente',
      artist: '—',
      year: '—',
      tag: 'VUOTO',
      genre: 'Nessuna traccia assegnata',
      cover: null,
      audioUrl: null,
      pageUrl: null,
      color: palette[idx % palette.length],
      labelColor: '#3f3f46',
      dark: true,
      highlights: [],
    };
  }),
];

const PLAYABLE_TRACKS = RECORD_TRACKS.filter((t) => !t.empty && !t.isSpotifyHub && t.audioUrl);

function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { mode: 'track', trackId: 'fnac_original', volume: 0.62 };
    const parsed = JSON.parse(raw);
    const mode = ['track', 'shuffle', 'classic', 'off'].includes(parsed?.mode)
      ? parsed.mode
      : 'track';
    const trackExists = PLAYABLE_TRACKS.some((t) => t.id === parsed?.trackId);
    const trackId = trackExists ? parsed.trackId : PLAYABLE_TRACKS[0].id;
    const volume =
      typeof parsed?.volume === 'number' && Number.isFinite(parsed.volume)
        ? Math.max(0.05, Math.min(1, parsed.volume))
        : 0.62;
    return { mode, trackId, volume };
  } catch {
    return { mode: 'track', trackId: 'fnac_original', volume: 0.62 };
  }
}

function savePrefs(prefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {}
}

function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function makeEmptySleeveDataUrl(slotNumber) {
  const label = String(slotNumber).padStart(2, '0');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
    <rect width="400" height="400" fill="#181b24"/>
    <rect x="20" y="20" width="360" height="360" rx="14" fill="none" stroke="#475569" stroke-width="3" stroke-dasharray="12 10"/>
    <circle cx="200" cy="182" r="76" fill="none" stroke="#334155" stroke-width="2" stroke-dasharray="6 6"/>
    <circle cx="200" cy="182" r="22" fill="#0f172a" stroke="#475569" stroke-width="2"/>
    <text x="200" y="305" text-anchor="middle" font-family="Plus Jakarta Sans,sans-serif" font-weight="800" font-size="24" letter-spacing="4" fill="#94a3b8">SLOT ${label}</text>
    <text x="200" y="336" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="13" letter-spacing="2" fill="#64748b">IN ARRIVO</text>
  </svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}

export class RecordWallManager {
  constructor({ onExternalAudioChange, isMutedFn, onPrefsChange, onRadioPrefsChange, onSpotifyPrefsChange, uiCustomizer, onOpenStudio } = {}) {
    this.onExternalAudioChange = typeof onExternalAudioChange === 'function' ? onExternalAudioChange : () => {};
    this.isMutedFn = typeof isMutedFn === 'function' ? isMutedFn : () => false;
    this.onPrefsChange = typeof onPrefsChange === 'function' ? onPrefsChange : () => {};
    this.onRadioPrefsChange = typeof onRadioPrefsChange === 'function' ? onRadioPrefsChange : () => {};
    this.onSpotifyPrefsChange = typeof onSpotifyPrefsChange === 'function' ? onSpotifyPrefsChange : () => {};
    this.uiCustomizer = uiCustomizer || null;
    this.onOpenStudio = typeof onOpenStudio === 'function' ? onOpenStudio : () => {};

    this.prefs = loadPrefs();
    this.radioPrefs = loadRadioPrefs();
    this.spotifyPrefs = loadSpotifyPrefs();
    this.spotifyState = {
      checked: false,
      configured: true,
      connected: false,
      user: null,
      callbackUrl: '',
      playlists: [],
      tracks: [],
      activePlaylistId: this.spotifyPrefs.lastPlaylistId || '__liked__',
      activeTrack: null,
      loading: false,
      error: '',
    };
    this._radioTrackIdx = 0;
    this._radioActive = false;
    this._spotifyMsgListener = null;

    this.isOpen = false;
    this.screen = 'splash';
    this.lobbyVisible = false;
    this.muted = !!this.isMutedFn();

    // Wall UI state
    this.focusIdx = 0;
    this.openIdx = -1;
    this.wallPlaying = false;
    this.wallFreshStart = true;
    this.wallMode = 'full';
    this.lyricsOpen = false;
    this.activeLyricIdx = -1;
    this.activeWordIdx = -1;
    this.customLrcMap = loadCustomLrcMap();
    this._resolvedLyrics = { lines: [], source: 'none', isExactWords: false };
    this._liveRafId = 0;
    this._userScrolledUntil = 0;
    this._lyricLineEls = [];
    this._lyricWordEls = [];
    this._wallBounceEl = null;
    this._wallUnderlineEl = null;
    this.drag = null;

    // Lobby Lyrics Quadrant + Floating Mini-Bar state
    this._lobbyCard = null;
    this._lobbyFloat = null;
    this._lobbyTrackIdRendered = null;
    this._lobbyResolvedLyrics = { lines: [], source: 'none', isExactWords: false };
    this._lobbyLineEls = [];
    this._lobbyWordEls = [];
    this._lobbyActiveLineIdx = -1;
    this._lobbyActiveWordIdx = -1;
    this._lobbyUserScrolledUntil = 0;
    this._lobbyBounceEl = null;
    this._lobbyUnderlineEl = null;
    this.lobbyFreePlay = false;
    this.lobbyUserPaused = false;

    // Real Web Audio API Analyser state
    this._audioCtx = null;
    this._analyser = null;
    this._mediaSrc = null;
    this._freqBuf = null;
    this._corsBlockedUrls = new Set();
    this._smoothedBands = [0.12, 0.12, 0.12, 0.12, 0.12];
    this._smoothedBass = 0;

    // Lobby highlight playback state
    this.currentLobbyTrackId = this.prefs.trackId;
    this.highlightIdx = 0;
    this.highlightEndAt = 0;
    this.fadeTimer = 0;
    this.highlightCheckTimer = 0;
    this.audioError = false;
    this.needsUnlock = false;
    this.isFadingOutForLobbyJump = false;
    this.pausedForDance = false;
    this._danceResumeTimer = 0;

    // Single HTML5 audio element with CORS enabled for real FFT analysis
    this.audio = new Audio();
    this.audio.crossOrigin = 'anonymous';
    this.audio.preload = 'metadata';
    this.audio.volume = 0;
    this.activeUrl = '';
    this.pendingSeekSec = null;

    // DOM refs
    this.overlay = null;
    this.room = null;
    this.shelf = null;
    this.trackEl = null;
    this.row = null;
    this.sleeve = null;
    this.disc = null;
    this.tip = null;
    this.spines = [];
    this.covers = [];

    this.videoActive = false;
    this.video = new VideoPlaylist({
      isMutedFn: () => this.muted,
      getVolume: () => this.prefs.volume,
      onActiveChange: (on) => this._onVideoActive(on),
      onState: (on) => this._onVideoState(on),
      onSong: (i, shiftOnly) => this._onVideoSong(i, shiftOnly),
      onLayout: () => this._placeVideo(),
    });
    this._songWords = new Map(); // words found on line, by song
    this.spotify = new SpotifyPlayer({ onChange: () => this._onSpotifyChange() });

    this._bindAudioEvents();
    this._bindUnlockGesture();
    this._mountUI();
    this._mountLobbyLyricsWidget();
    this._syncNavButton();

    if (this.uiCustomizer) {
      this.uiCustomizer.subscribe(() => {
        this._applyStudioPreferences();
      });
      this._applyStudioPreferences();
    }
  }

  _getLyricsStudioConfig() {
    if (this.uiCustomizer) {
      const st = this.uiCustomizer.getState();
      return {
        ...st.lyrics,
        side: st.blocks?.lyrics?.side || 'right',
      };
    }
    return {
      enabledInLobby: true,
      collapsed: false,
      animation: 'karaoke',
      background: 'obsidian',
      textColorMode: 'auto',
      customColor: '#f5c518',
      fontSize: 'md',
      align: 'left',
      side: 'right',
    };
  }

  _ensureAudioAnalyser() {
    if (this._analyser) {
      if (this._audioCtx?.state === 'suspended') {
        this._audioCtx.resume().catch(() => {});
      }
      return;
    }
    if (this._corsBlockedUrls.has(this.activeUrl)) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this._audioCtx = new AC();
      this._analyser = this._audioCtx.createAnalyser();
      this._analyser.fftSize = 64;
      this._analyser.smoothingTimeConstant = 0.74;
      this._mediaSrc = this._audioCtx.createMediaElementSource(this.audio);
      this._mediaSrc.connect(this._analyser);
      this._analyser.connect(this._audioCtx.destination);
      this._freqBuf = new Uint8Array(this._analyser.frequencyBinCount);
      if (this._audioCtx.state === 'suspended') {
        this._audioCtx.resume().catch(() => {});
      }
    } catch {
      this._analyser = null;
    }
  }

  _sampleAudioBands() {
    const isPlaying = !this.audio.paused && !this.muted && this.audio.volume > 0.005;
    let raw = [0.06, 0.06, 0.06, 0.06, 0.06];
    let hasRealFft = false;

    if (isPlaying && this._analyser && this._freqBuf && !this._corsBlockedUrls.has(this.activeUrl)) {
      try {
        this._analyser.getByteFrequencyData(this._freqBuf);
        let sumAll = 0;
        for (let i = 0; i < this._freqBuf.length; i++) sumAll += this._freqBuf[i];
        if (sumAll > 8) {
          hasRealFft = true;
          const b = this._freqBuf;
          // 5 perceptually balanced frequency bands across 32 FFT bins
          const avg = (s, e) => {
            let acc = 0;
            let n = 0;
            for (let i = s; i <= Math.min(e, b.length - 1); i++) {
              acc += b[i];
              n++;
            }
            return n ? acc / (n * 255) : 0;
          };
          raw = [
            Math.min(1, avg(0, 2) * 1.05),
            Math.min(1, avg(3, 6) * 1.15),
            Math.min(1, avg(7, 12) * 1.28),
            Math.min(1, avg(13, 20) * 1.45),
            Math.min(1, avg(21, 31) * 1.65),
          ];
        }
      } catch {}
    }

    if (isPlaying && !hasRealFft) {
      // Independent multi-band rhythmic envelope fallback (never uniform)
      const t = this.audio.currentTime || performance.now() * 0.001;
      const beat = Math.pow(0.5 + 0.5 * Math.sin(t * Math.PI * 4.1), 2.2);
      const snare = Math.pow(0.5 + 0.5 * Math.sin(t * Math.PI * 2.05 + 1.55), 3.0);
      const melody = 0.5 + 0.5 * Math.sin(t * 7.3 + Math.sin(t * 2.1));
      const hat = 0.5 + 0.5 * Math.sin(t * 16.4 + 0.8);
      const air = 0.5 + 0.5 * Math.cos(t * 11.7 + 2.1);
      raw = [
        0.18 + beat * 0.78,
        0.2 + snare * 0.64 + beat * 0.16,
        0.22 + melody * 0.68,
        0.16 + hat * 0.56 + melody * 0.24,
        0.14 + air * 0.58 + snare * 0.22,
      ];
    }

    const lerp = isPlaying ? 0.34 : 0.16;
    for (let i = 0; i < 5; i++) {
      this._smoothedBands[i] += (raw[i] - this._smoothedBands[i]) * lerp;
    }
    const targetBass = isPlaying ? Math.min(1, this._smoothedBands[0] * 0.65 + this._smoothedBands[1] * 0.35) : 0;
    this._smoothedBass += (targetBass - this._smoothedBass) * 0.26;
    return { bands: this._smoothedBands, bass: this._smoothedBass };
  }

  _applyEqAndBassVisuals() {
    const { bands, bass } = this._sampleAudioBands();
    const wallEq = this._q('#rw-eq');
    if (wallEq && this.isOpen) {
      const bars = wallEq.children;
      for (let i = 0; i < Math.min(bars.length, 5); i++) {
        bars[i].style.transform = `scaleY(${(0.18 + bands[i] * 0.88).toFixed(3)})`;
      }
    }
    const lobbyEq = this._lobbyCard?.querySelector('.llw-eq');
    if (lobbyEq && this.lobbyVisible && !this.isOpen) {
      const bars = lobbyEq.children;
      for (let i = 0; i < Math.min(bars.length, 5); i++) {
        bars[i].style.transform = `scaleY(${(0.18 + bands[i] * 0.88).toFixed(3)})`;
      }
    }
    const bassStr = bass.toFixed(3);
    const wallPanel = this._q('#rw-lyrics-panel');
    if (wallPanel && this.isOpen) wallPanel.style.setProperty('--rw-bass', bassStr);
    if (this._lobbyCard && this.lobbyVisible && !this.isOpen) {
      this._lobbyCard.style.setProperty('--rw-bass', bassStr);
    }
  }

  // -------------------------------------------------------
  // AUDIO ENGINE
  // -------------------------------------------------------
  _bindAudioEvents() {
    this.audio.addEventListener('loadedmetadata', () => {
      this.audioError = false;
      this._updatePlayerUI();
      this._updateLobbyProgressUI();
      if (this.pendingSeekSec != null) {
        const target = this._clampSeek(this.pendingSeekSec);
        this.pendingSeekSec = null;
        try {
          this.audio.currentTime = target;
        } catch {}
      }
      if (!this.isOpen && !this.lobbyFreePlay && this._shouldPlayLobbyTrack() && !this.audio.paused) {
        this._scheduleNextHighlightWindow();
      }
    });

    this.audio.addEventListener('timeupdate', () => {
      this._updateProgressUI();
      this._updateLobbyProgressUI();
      // Lobby highlight mode: fade out and jump to the next chorus snippet (skipped when user manually seeked in Lobby)
      if (!this.isOpen && !this.lobbyFreePlay && this._shouldPlayLobbyTrack() && !this.isFadingOutForLobbyJump) {
        const now = this.audio.currentTime;
        if (this.highlightEndAt > 0 && now >= this.highlightEndAt - 2.0) {
          this._transitionToNextHighlight();
        }
      }
    });

    this.audio.addEventListener('ended', () => {
      if (this.isOpen) {
        this.wallPlaying = false;
        this.room?.classList.remove('is-play');
        this._updatePlayerUI();
        this._syncNavButton();
      } else if (this._shouldPlayLobbyTrack()) {
        this.lobbyFreePlay = false;
        this._transitionToNextHighlight(true);
      }
    });

    this.audio.addEventListener('error', () => {
      // If CORS prevented loading an external stream, gracefully retry once without crossOrigin
      if (this.audio.crossOrigin && this.activeUrl && !this._corsBlockedUrls.has(this.activeUrl)) {
        this._corsBlockedUrls.add(this.activeUrl);
        const url = this.activeUrl;
        const seek = this.pendingSeekSec;
        this.audio.removeAttribute('crossorigin');
        this.audio.crossOrigin = null;
        this.audio.src = url;
        this.audio.load();
        if (seek != null) this.pendingSeekSec = seek;
        if (this.wallPlaying || (!this.isOpen && this._shouldPlayLobbyTrack())) {
          this.audio.play().catch(() => {});
        }
        return;
      }
      this.audioError = true;
      this._updateErrorBanner();
      this.onExternalAudioChange(false);
    });

    this.audio.addEventListener('play', () => {
      // a slow record that starts late must not play over a video or Spotify
      if (this.videoActive || this.spotify.playing) {
        clearInterval(this.fadeTimer);
        this.audio.pause();
        return;
      }
      this.needsUnlock = false;
      this._ensureAudioAnalyser();
      this._startLiveLoop();
      this._updateUnlockHint();
      this._notifyExternalActive();
      this._syncLobbyPlayButtons();
    });

    this.audio.addEventListener('pause', () => {
      this._notifyExternalActive();
      this._syncLobbyPlayButtons();
      this._applyEqAndBassVisuals();
    });
  }

  _bindUnlockGesture() {
    const unlock = () => {
      if (this.needsUnlock && this._shouldPlayLobbyTrack() && !this.isOpen) {
        this._startLobbyHighlight(false);
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  _getTrimStart(track) {
    return Math.max(0, Number(track?.trimStartSec) || 0);
  }

  _clampSeek(sec, track = null) {
    const minStart = this._getTrimStart(track || RECORD_TRACKS[this.openIdx] || this._getCurrentLobbyTrack());
    const d = this.audio.duration;
    if (!Number.isFinite(d) || d <= 0) return Math.max(minStart, sec);
    return Math.max(minStart, Math.min(Math.max(minStart, d - 1), sec));
  }

  _setVolumeSmooth(target, ms = 600, onDone = null) {
    clearInterval(this.fadeTimer);
    if (target > 0 && (this.videoActive || this.spotify.playing)) return;
    const clampedTarget = Math.max(0, Math.min(1, this.muted ? 0 : target));
    const start = this.audio.volume;
    const delta = clampedTarget - start;
    if (ms <= 20 || Math.abs(delta) < 0.005) {
      this.audio.volume = clampedTarget;
      if (onDone) onDone();
      return;
    }
    const startTs = performance.now();
    this.fadeTimer = setInterval(() => {
      const p = Math.min(1, (performance.now() - startTs) / ms);
      // Smooth ease curve
      const eased = p * (2 - p);
      this.audio.volume = Math.max(0, Math.min(1, start + delta * eased));
      if (p >= 1) {
        clearInterval(this.fadeTimer);
        if (onDone) onDone();
      }
    }, 30);
  }

  _loadTrack(track, startSec = null) {
    if (!track || track.empty || !track.audioUrl) return false;
    this.audioError = false;
    this._updateErrorBanner();
    const needsSrc = this.activeUrl !== track.audioUrl;
    if (needsSrc) {
      this.activeUrl = track.audioUrl;
      if (this._corsBlockedUrls.has(track.audioUrl)) {
        this.audio.removeAttribute('crossorigin');
        this.audio.crossOrigin = null;
      } else if (!this._mediaSrc) {
        this.audio.crossOrigin = 'anonymous';
      }
      this.audio.src = track.audioUrl;
      this.audio.load();
    }
    if (startSec != null) {
      if (this.audio.readyState >= 1 && Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
        try {
          this.audio.currentTime = this._clampSeek(startSec, track);
          this.pendingSeekSec = null;
        } catch {
          this.pendingSeekSec = startSec;
        }
      } else {
        this.pendingSeekSec = startSec;
      }
    }
    return true;
  }

  _getHighlightSegment(track, index) {
    const minStart = this._getTrimStart(track);
    const dur = this.audio.duration;
    if (!Number.isFinite(dur) || dur <= 0) {
      // Fallback before metadata arrives (assume ~2:30 track)
      const list = track.highlights || [];
      if (!list.length) return { start: minStart, end: minStart };
      const seg = list[index % list.length];
      const est = Math.max(minStart, Math.round(150 * seg.startPct));
      return { start: est, end: est + seg.durationSec };
    }
    if (dur - minStart <= 52) {
      return { start: minStart, end: dur };
    }
    const list = track.highlights || [];
    if (!list.length) {
      const s = Math.max(minStart, Math.min(20, dur * 0.2));
      return { start: s, end: Math.min(dur, s + 26) };
    }
    const seg = list[index % list.length];
    const start = Math.max(minStart, Math.min(dur - 14, dur * seg.startPct));
    const end = Math.min(dur - 1, start + seg.durationSec);
    return { start, end };
  }

  _scheduleNextHighlightWindow() {
    const track = this._getCurrentLobbyTrack();
    if (!track) return;
    const seg = this._getHighlightSegment(track, this.highlightIdx);
    this.highlightEndAt = seg.end;
  }

  // what is playing now: the video when it is open, otherwise the record
  _media() {
    return this.videoActive ? this.video : this.audio;
  }

  // the record open on the wall; for the playlist, the song chosen inside it
  _wallTrack() {
    const rec = RECORD_TRACKS[this.openIdx];
    return rec?.isVideo ? VIDEO_SONGS[this.video.idx] : rec;
  }

  _getCurrentLobbyTrack() {
    if (this.videoActive) return VIDEO_SONGS[this.video.idx];
    if (this.prefs.mode === 'classic' || this.prefs.mode === 'off') return null;
    if (this.prefs.mode === 'shuffle') {
      return PLAYABLE_TRACKS.find((t) => t.id === this.currentLobbyTrackId) || PLAYABLE_TRACKS[0] || null;
    }
    return PLAYABLE_TRACKS.find((t) => t.id === this.prefs.trackId) || PLAYABLE_TRACKS[0] || null;
  }

  _pickRandomTrack(avoidId = null) {
    if (PLAYABLE_TRACKS.length === 0) return null;
    if (PLAYABLE_TRACKS.length === 1) return PLAYABLE_TRACKS[0];
    const pool = PLAYABLE_TRACKS.filter((t) => t.id !== avoidId);
    return pool[Math.floor(Math.random() * pool.length)];
  }

  _shouldPlayLobbyTrack() {
    return (
      !this.muted &&
      !this.pausedForDance &&
      !this.lobbyUserPaused &&
      !this.videoActive &&
      !this.spotify.isOpen &&
      this.lobbyVisible &&
      (this.prefs.mode === 'track' || this.prefs.mode === 'shuffle') &&
      PLAYABLE_TRACKS.length > 0 &&
      !this.audioError
    );
  }

  hasLobbyMusicEnabled() {
    if (this.muted || this.prefs.mode === 'off') return false;
    if (this.prefs.mode === 'classic') return true;
    return PLAYABLE_TRACKS.length > 0 && !this.audioError;
  }

  pauseForDance(durationSec = 4) {
    clearTimeout(this._danceResumeTimer);
    this.pausedForDance = true;
    if (!this.isOpen) {
      this._fadeOutAndPause(180);
      this._afterDance = this.video.playing ? this.video : this.spotify.playing ? this.spotify : this._afterDance;
      this.video.pause();
      this.spotify.pause();
    }
    this._notifyExternalActive();
    this._syncNavButton();
    const ms = Math.max(400, Math.round((Number(durationSec) || 4) * 1000));
    this._danceResumeTimer = setTimeout(() => {
      this.resumeFromDance();
    }, ms);
  }

  resumeFromDance() {
    clearTimeout(this._danceResumeTimer);
    this._danceResumeTimer = 0;
    if (!this.pausedForDance) return;
    this.pausedForDance = false;
    const back = this._afterDance;
    this._afterDance = null;
    if (back?.isOpen && !back.playing) back.toggle();
    if (!this.isOpen && this._shouldPlayLobbyTrack()) {
      const canResumeInPlace =
        this.activeUrl &&
        this.audio.paused &&
        (!this.highlightEndAt || this.audio.currentTime < this.highlightEndAt - 3);
      if (canResumeInPlace) {
        this.audio.volume = 0;
        const p = this.audio.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            this._setVolumeSmooth(this.prefs.volume, 800);
            this._syncNavButton();
            this._notifyExternalActive();
          }).catch(() => {});
        } else {
          this._setVolumeSmooth(this.prefs.volume, 800);
        }
      } else {
        this._startLobbyHighlight(false);
      }
    }
    this._notifyExternalActive();
    this._syncNavButton();
  }

  // the video has its own sound: records and lobby synth stay quiet meanwhile
  _onVideoActive(on) {
    const was = this.videoActive;
    this.videoActive = on;
    const strip = this._lobbyCard?.querySelector('#llw-video-btn');
    strip?.classList.toggle('is-on', on);
    if (on) {
      this.spotify.close();
      this._stopRecordNow();
    } else if (was && this.lobbyVisible && !this.isOpen && this._shouldPlayLobbyTrack()) this._startLobbyHighlight(true);
    this._notifyExternalActive();
    this._syncNavButton();
    if (was !== on) {
      this._syncSongList();
      this._syncLobbyLyricsWidget();
      if (this.isOpen) this._placeVideo();
    }
  }

  // stops the record at once: no fade, nothing left to start later
  _stopRecordNow() {
    clearInterval(this.fadeTimer);
    clearTimeout(this.highlightCheckTimer);
    this.isFadingOutForLobbyJump = false;
    this._radioActive = false;
    try {
      this.audio.pause();
      this.audio.volume = 0;
    } catch {}
  }

  _onVideoState(playing) {
    if (this.isOpen && RECORD_TRACKS[this.openIdx]?.isVideo) {
      this.wallPlaying = playing;
      this.room?.classList.toggle('is-play', playing);
      this._updatePlayerUI();
    }
    if (playing) {
      this._startLiveLoop();
      const i = this.video.idx;
      if (!this._songWords.has(i)) this._findWords(i);
    }
    this._syncLobbyPlayButtons();
    this._syncNavButton();
    this._syncSongList();
  }

  async _findWords(i) {
    this._songWords.set(i, null); // asked
    let raw = '';
    try {
      raw = await fetchSongLyrics(i, this.video.idx === i ? this.video.duration || 0 : 0);
    } catch {
      this._songWords.delete(i);
      setTimeout(() => this._onVideoSong(this.video.idx, true), 0);
      return;
    }
    this._songWords.set(i, raw);
    if (this.video.idx === i) this._onVideoSong(i, true);
  }

  // new song, or the same one with new words / timing
  _onVideoSong(i, sameSong = false) {
    const song = VIDEO_SONGS[i];
    const raw = this._songWords.get(i);
    const shift = this.video.shift?.[VIDEO_TRACKS[i].id] || 0;
    const parsed = raw ? parseLrc(raw, -shift) : null;
    song.lyrics = parsed?.lines || [];
    song.lyricsSource = parsed ? 'lrc' : 'none';
    song.lyricsExactWords = !!parsed?.isExactWords;
    song.lyricsEmptyTitle = raw === '' ? 'Testo non trovato' : 'Cerco il testo…';
    song.lyricsEmptySub = raw === '' ? 'Puoi accendere i sottotitoli sul video, o caricare un file .lrc.' : 'Appare appena parte la canzone.';
    this._lobbyTrackIdRendered = null;
    if (this.isOpen && RECORD_TRACKS[this.openIdx]?.isVideo) {
      if (!sameSong) this._fillDeck(song);
      this._renderLyricsForTrack(song);
      this._applyLyricsVisualStyle(this._q('#rw-lyrics-panel'), song);
      this._updatePlayerUI();
    }
    this._syncSongList();
    if (this.videoActive) this._syncLobbyLyricsWidget();
  }

  _fillDeck(track) {
    this._q('#rw-player-img').src = track.cover;
    this._q('#rw-player-title').textContent = track.title;
    this._q('#rw-player-sub').textContent = track.artist;
    this.disc.style.setProperty('--rw-lab', track.labelColor);
    this.room.style.setProperty('--rw-lyrics-bg', track.color);
    const a = this._q('#rw-ext-link');
    if (a) {
      a.href = track.pageUrl;
      a.style.display = 'inline-flex';
    }
  }

  _syncSongList() {
    this._q('#rw-songs')?.querySelectorAll('button').forEach((b, i) => {
      const on = i === this.video.idx;
      b.classList.toggle('is-active', on);
      b.classList.toggle('is-play', on && this.video.playing);
      if (on) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
  }

  // Where the video sits: wall panel, lobby card, next to it, or a free window
  _placeVideo() {
    if (!this.videoActive) {
      this._lobbyCard?.classList.remove('has-video', 'mv-top', 'mv-bottom', 'mv-side');
      this._q('#rw-lyrics-panel')?.classList.remove('has-video', 'mv-top', 'mv-bottom', 'mv-side');
      document.getElementById('mv-side-host')?.classList.remove('is-on');
      return;
    }
    const lay = this.video.layout;
    const cfg = this._getLyricsStudioConfig();
    const wall = this.isOpen;
    const box = wall ? this._q('#rw-lyrics-panel') : this._lobbyCard;
    const inWall = wall && RECORD_TRACKS[this.openIdx]?.isVideo;
    const inCard = !wall && this.lobbyVisible && cfg.enabledInLobby && !cfg.collapsed;
    const docked = lay !== 'free' && (inWall || inCard) && box;
    for (const el of [this._q('#rw-lyrics-panel'), this._lobbyCard]) {
      if (!el) continue;
      el.classList.toggle('has-video', el === box && !!docked);
      for (const k of ['top', 'bottom', 'side']) el.classList.toggle(`mv-${k}`, el === box && !!docked && lay === k);
    }
    // beside the lobby card there is a small shelf of its own
    let side = document.getElementById('mv-side-host');
    const roomy = innerWidth > 1120 && innerHeight > 560;
    const useSide = docked && !wall && lay === 'side' && roomy;
    if (useSide && !side) {
      side = document.createElement('div');
      side.id = 'mv-side-host';
      document.body.appendChild(side);
    }
    if (side) {
      side.classList.toggle('is-on', !!useSide);
      side.classList.toggle('is-left', cfg.side === 'left');
    }
    const host = !docked ? null : useSide ? side : box.querySelector('.mv-host');
    if (docked && !useSide && !wall && lay === 'side') {
      box.classList.remove('mv-side');
      box.classList.add('mv-top');
    }
    this.video.setHost(host);
    this.video.win?.classList.toggle('is-wall', wall);
  }

  // ---- Spotify: one frame, shown where the player is looking ----
  _placeSpotify() {
    if (!this.spotify.isOpen) {
      this._lobbyCard?.classList.remove('has-spotify');
      return;
    }
    const cfg = this._getLyricsStudioConfig();
    const inWall = this.isOpen && RECORD_TRACKS[this.openIdx]?.isSpotifyHub;
    const inCard = !this.isOpen && this.lobbyVisible && cfg.enabledInLobby && !cfg.collapsed;
    this._lobbyCard?.classList.toggle('has-spotify', inCard);
    const host = inWall ? this._q('#rw-sp-embed') : inCard ? this._lobbyCard?.querySelector('.mv-host') : document.getElementById('radio-spotify-embed');
    const wallBox = this._q('#rw-sp-embed');
    if (wallBox) wallBox.style.display = inWall ? 'block' : 'none';
    this.spotify.setHost(host || this._q('#rw-sp-embed'));
  }

  _onSpotifyChange() {
    if (this.spotify.playing) {
      if (this.videoActive) this.video.close();
      if (this.wallPlaying) {
        this.wallPlaying = false;
        this.room?.classList.remove('is-play');
      }
      this._stopRecordNow();
    }
    this._syncLobbyLyricsWidget();
    this._notifyExternalActive();
    this._syncNavButton();
    this._syncRadioDrawerUI();
  }

  get radioEmbedOn() {
    return this.spotify.isOpen;
  }

  // the account's saved preferences have just been written to localStorage: read them again
  reloadSavedExtras() {
    this.customLrcMap = loadCustomLrcMap();
    this._spotifyClientId = '';
    this.video.loadPrefs();
    this._syncLobbyLyricsWidget?.();
  }

  toggleVideoPlaylist() {
    if (this.video.isOpen) this.video.close();
    else this.video.open();
  }

  _notifyExternalActive() {
    if (this.videoActive || this.spotify.isOpen) {
      this.onExternalAudioChange(true);
      return;
    }
    const active =
      !this.muted &&
      !this.audioError &&
      ((this.isOpen && this.wallPlaying) ||
        (this.lobbyVisible && (this.prefs.mode === 'track' || this.prefs.mode === 'shuffle' || this.prefs.mode === 'off')));
    this.onExternalAudioChange(active);
  }

  _startLobbyHighlight(pickRandomStart = true) {
    if (this.isOpen) return;
    if (!this._shouldPlayLobbyTrack()) {
      this._fadeOutAndPause(350);
      this._notifyExternalActive();
      this._syncLobbyLyricsWidget();
      return;
    }

    let track = this._getCurrentLobbyTrack();
    if (this.prefs.mode === 'shuffle' && pickRandomStart) {
      track = this._pickRandomTrack(this.currentLobbyTrackId);
      if (track) this.currentLobbyTrackId = track.id;
    }
    if (!track) return;

    this.lobbyFreePlay = false;
    this.lobbyUserPaused = false;

    if (pickRandomStart && track.highlights?.length) {
      this.highlightIdx = Math.floor(Math.random() * track.highlights.length);
    }

    const seg = this._getHighlightSegment(track, this.highlightIdx);
    this.highlightEndAt = seg.end;
    this.isFadingOutForLobbyJump = false;

    this._loadTrack(track, seg.start);
    this.audio.volume = 0;
    this._syncLobbyLyricsWidget();

    const p = this.audio.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        this.needsUnlock = false;
        this._setVolumeSmooth(this.prefs.volume, 1100);
        this._syncNavButton();
        this._notifyExternalActive();
        this._syncLobbyPlayButtons();
      }).catch(() => {
        this.needsUnlock = true;
        this._updateUnlockHint();
        this._syncNavButton();
        this._notifyExternalActive();
        this._syncLobbyPlayButtons();
      });
    } else {
      this._setVolumeSmooth(this.prefs.volume, 1100);
      this._syncNavButton();
      this._notifyExternalActive();
      this._syncLobbyPlayButtons();
    }
  }

  _transitionToNextHighlight(immediate = false) {
    if (this.isOpen || !this._shouldPlayLobbyTrack()) return;
    this.isFadingOutForLobbyJump = true;

    const jump = () => {
      if (this.isOpen || !this._shouldPlayLobbyTrack()) {
        this.isFadingOutForLobbyJump = false;
        return;
      }
      let track = this._getCurrentLobbyTrack();
      if (this.prefs.mode === 'shuffle' && PLAYABLE_TRACKS.length > 1) {
        track = this._pickRandomTrack(this.currentLobbyTrackId);
        if (track) this.currentLobbyTrackId = track.id;
      }
      if (!track) {
        this.isFadingOutForLobbyJump = false;
        return;
      }
      this.highlightIdx = (this.highlightIdx + 1) % Math.max(1, track.highlights?.length || 1);
      const seg = this._getHighlightSegment(track, this.highlightIdx);
      this.highlightEndAt = seg.end;
      this._loadTrack(track, seg.start);
      this.audio.play().catch(() => {});
      this._setVolumeSmooth(this.prefs.volume, 1100);
      this.isFadingOutForLobbyJump = false;
      this._syncLobbyLyricsWidget();
    };

    if (immediate) jump();
    else this._setVolumeSmooth(0, 1400, jump);
  }

  _fadeOutAndPause(ms = 420) {
    clearTimeout(this.highlightCheckTimer);
    if (this.audio.paused) return;
    this._setVolumeSmooth(0, ms, () => {
      if (this.isOpen && this.wallPlaying) return;
      if (!this.isOpen && this._shouldPlayLobbyTrack()) return;
      try {
        this.audio.pause();
      } catch {}
    });
  }

  // -------------------------------------------------------
  // EXTERNAL LIFECYCLE HOOKS (called by main.js)
  // -------------------------------------------------------
  setScreen(screenName, lobbyTab = 'lobby') {
    const prevLobby = this.lobbyVisible;
    const prevScreen = this.screen;
    this.screen = screenName;
    this.lobbyVisible = screenName === 'lobby' && lobbyTab !== 'garage';

    if (screenName !== 'lobby' && this.isOpen) {
      this.close();
    }
    if (screenName !== 'lobby') this.video.close();
    else if (prevScreen !== 'lobby') setTimeout(() => this.video.warm(), 2500); // the first video then starts quickly

    if (!this.lobbyVisible) {
      clearTimeout(this._danceResumeTimer);
      this._danceResumeTimer = 0;
      this.pausedForDance = false;
    }

    const radioShouldPlay =
      !this.radioEmbedOn && this._radioWanted(screenName);
    if (!this.lobbyVisible) this._placeSpotify();

    if (this.lobbyVisible && !prevLobby) {
      this._radioActive = false;
      if (this._shouldPlayLobbyTrack()) {
        this._startLobbyHighlight(true);
      } else {
        this._fadeOutAndPause(300);
      }
    } else if (!this.lobbyVisible && radioShouldPlay) {
      if (!this._radioActive || prevScreen !== screenName) {
        this._startInGameRadio();
      }
    } else if (!this.lobbyVisible && (prevLobby || this._radioActive)) {
      this._radioActive = false;
      this._fadeOutAndPause(450);
    }

    this._notifyExternalActive();
    this._syncNavButton();
    this._syncLobbyLyricsWidget();
    this._syncRadioDrawerUI();
  }

  setMuted(muted) {
    this.muted = !!muted;
    this.video.setMuted(this.muted);
    if (this.muted) {
      this._setVolumeSmooth(0, 180, () => {
        if (this.muted) {
          try {
            this.audio.pause();
          } catch {}
        }
      });
    } else {
      if (this.isOpen && this.wallPlaying) {
        this.audio.play().catch(() => {});
        this._setVolumeSmooth(this.prefs.volume, 300);
      } else if (this.lobbyVisible && this._shouldPlayLobbyTrack()) {
        this._startLobbyHighlight(false);
      }
    }
    this._notifyExternalActive();
    this._syncNavButton();
  }

  handleEscape() {
    if (!this.isOpen) return false;
    if (this.openIdx >= 0) {
      this.closeRecord();
    } else {
      this.close();
    }
    return true;
  }

  _saveAndNotifyPrefs() {
    savePrefs(this.prefs);
    try {
      this.onPrefsChange({ ...this.prefs });
    } catch {}
  }

  getPrefs() {
    return { ...this.prefs };
  }

  applyCloudPrefs(cloudPrefs) {
    if (!cloudPrefs || typeof cloudPrefs !== 'object') return;
    const mode = ['track', 'shuffle', 'classic', 'off'].includes(cloudPrefs.mode) ? cloudPrefs.mode : this.prefs.mode;
    const trackExists = PLAYABLE_TRACKS.some((t) => t.id === cloudPrefs.trackId);
    const trackId = trackExists ? cloudPrefs.trackId : this.prefs.trackId;
    const volume =
      typeof cloudPrefs.volume === 'number' && Number.isFinite(cloudPrefs.volume)
        ? Math.max(0.05, Math.min(1, cloudPrefs.volume))
        : this.prefs.volume;

    const changed =
      mode !== this.prefs.mode ||
      trackId !== this.prefs.trackId ||
      Math.abs(volume - this.prefs.volume) > 0.005;

    this.prefs = { mode, trackId, volume };
    savePrefs(this.prefs);
    if (mode === 'track') this.currentLobbyTrackId = trackId;

    const volSlider = this._q('#rw-vol');
    if (volSlider) volSlider.value = String(Math.round(volume * 100));

    this._updateSelectionUI();
    this._syncNavButton();
    if (!this.muted && !this.audio.paused) {
      this.audio.volume = this.prefs.volume;
    }
    if (changed && !this.isOpen && this.lobbyVisible) {
      if (this._shouldPlayLobbyTrack()) {
        this._startLobbyHighlight(false);
      } else {
        this._fadeOutAndPause(280);
      }
    }
    this._notifyExternalActive();
    this._syncLobbyLyricsWidget();
  }

  // -------------------------------------------------------
  // FORTNITE-STYLE SELECTION MODES
  // -------------------------------------------------------
  selectTrackForLobby(trackId) {
    const track = PLAYABLE_TRACKS.find((t) => t.id === trackId);
    if (!track) return;
    this.prefs.mode = 'track';
    this.prefs.trackId = track.id;
    this.currentLobbyTrackId = track.id;
    this._saveAndNotifyPrefs();
    this._updateSelectionUI();
    this._syncNavButton();
    this._notifyExternalActive();
    this._syncLobbyLyricsWidget();
    this._showWallToast(`♫ Selezionata per la Lobby: ${track.title}`);
  }

  toggleShuffleMode() {
    if (this.prefs.mode === 'shuffle') {
      this.prefs.mode = 'track';
    } else {
      this.prefs.mode = 'shuffle';
      const picked = this._pickRandomTrack(null);
      if (picked) this.currentLobbyTrackId = picked.id;
    }
    this._saveAndNotifyPrefs();
    this._updateSelectionUI();
    this._syncNavButton();
    this._notifyExternalActive();
    this._syncLobbyLyricsWidget();
    this._showWallToast(
      this.prefs.mode === 'shuffle'
        ? '⇄ Riproduzione casuale ATTIVA in Lobby'
        : '♫ Riproduzione casuale disattivata'
    );
  }

  setClassicLobbyMode() {
    this.prefs.mode = this.prefs.mode === 'classic' ? 'track' : 'classic';
    this._saveAndNotifyPrefs();
    this._updateSelectionUI();
    this._syncNavButton();
    this._notifyExternalActive();
    this._syncLobbyLyricsWidget();
    this._showWallToast(
      this.prefs.mode === 'classic'
        ? '♪ Musica Lobby: Synth Classico'
        : '♫ Musica Lobby: Brano selezionato'
    );
  }

  setLobbyMusicOff() {
    this.prefs.mode = this.prefs.mode === 'off' ? 'track' : 'off';
    this._saveAndNotifyPrefs();
    this._updateSelectionUI();
    this._syncNavButton();
    this._notifyExternalActive();
    this._syncLobbyLyricsWidget();
    this._showWallToast(
      this.prefs.mode === 'off' ? '✕ Musica Lobby disattivata' : '♫ Musica Lobby riattivata'
    );
  }

  setVolume(val) {
    this.prefs.volume = Math.max(0.05, Math.min(1, Number(val) || 0.62));
    this._saveAndNotifyPrefs();
    this.video.setVolume(this.prefs.volume);
    if (!this.muted && !this.audio.paused) {
      this.audio.volume = this.prefs.volume;
    }
  }

  // -------------------------------------------------------
  // WALL OPEN / CLOSE
  // -------------------------------------------------------
  open() {
    if (this.isOpen) return;
    clearTimeout(this._danceResumeTimer);
    this._danceResumeTimer = 0;
    this.pausedForDance = false;
    this.isOpen = true;
    this.overlay.style.display = 'flex';
    // Re-trigger entrance animation
    requestAnimationFrame(() => {
      this.overlay.classList.add('is-visible');
      this._centerCarousel(false);
    });
    this._updateSelectionUI();
    this._updatePlayerUI();
    this._updateUnlockHint();
    this._syncNavButton();
    this._notifyExternalActive();
    this._syncLobbyLyricsWidget();
    if (this.videoActive) this.pullRecord(RECORD_TRACKS.findIndex((t) => t.isVideo), false);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.overlay.classList.remove('is-visible');
    if (this.wallPlaying) {
      this.wallPlaying = false;
      this.room?.classList.remove('is-play');
    }
    this.openIdx = -1;
    const spp = this._q('#rw-spotify-panel');
    if (spp) spp.style.display = 'none';
    this._setLyricsOpen(false);
    this.room?.classList.remove('is-open', 'is-out', 'is-spotify-hub', 'is-video-disc');
    this.spines.forEach((s) => s.classList.remove('out'));
    setTimeout(() => {
      if (!this.isOpen) this.overlay.style.display = 'none';
    }, 240);

    // Return to lobby highlight playback (ritornelli) when leaving the Record Wall
    if (this.lobbyVisible && this._shouldPlayLobbyTrack()) {
      this._startLobbyHighlight(true);
    } else {
      this._fadeOutAndPause(360);
    }
    this._syncNavButton();
    this._notifyExternalActive();
    this._syncLobbyLyricsWidget();
  }

  // -------------------------------------------------------
  // FULL-SONG PREVIEW INSIDE RECORD WALL
  // -------------------------------------------------------
  pullRecord(idx, autoPlay = true) {
    const track = RECORD_TRACKS[idx];
    if (!track) return;
    if (idx === this.openIdx) {
      this.closeRecord();
      return;
    }

    if (this.openIdx >= 0 && this.spines[this.openIdx]) {
      this.spines[this.openIdx].classList.remove('out');
    }

    if (!track.isVideo) this.stopWallPlayback();
    if (!track.isVideo) this.video.close();
    this.isFadingOutForLobbyJump = false;
    this.highlightEndAt = 0;
    try {
      clearInterval(this.fadeTimer);
      this.audio.pause();
    } catch {}
    this.wallFreshStart = true;
    this.openIdx = idx;
    this.spines[idx]?.classList.add('out');
    this.tip.classList.remove('on');

    // Fill deck metadata
    const imgSrc = track.empty ? makeEmptySleeveDataUrl(track.slotNumber) : track.cover;
    this._q('#rw-sleeve-img').src = imgSrc;
    this._q('#rw-player-img').src = imgSrc;
    this._q('#rw-info-tag').textContent = track.empty ? 'SLOT VUOTO · PROSSIMAMENTE' : track.tag;
    this._q('#rw-info-title').textContent = track.title;
    this._q('#rw-info-sub').textContent = track.empty
      ? 'Questo disco è pronto per una futura canzone di Five Nights at Calvanico.'
      : `${track.subtitle} · ${track.artist}`;
    this._q('#rw-player-title').textContent = track.title;
    const resolvedLyrics = this._getResolvedLyrics(track);
    this._q('#rw-player-sub').textContent = track.empty
      ? 'Nessun audio caricato'
      : resolvedLyrics.source === 'lrc'
        ? 'Ascolto completo · Sincronizzato LRC'
        : resolvedLyrics.source === 'estimated'
          ? 'Ascolto completo · Testo sincronizzato'
          : track.lyricsEmptyTitle === 'Traccia strumentale'
            ? 'Ascolto completo · Strumentale'
            : 'Ascolto completo';

    const noteLine = this._q('#rw-note-line');
    if (noteLine) {
      noteLine.textContent = track.empty
        ? 'Aggiungeremo qui nuove canzoni nei prossimi aggiornamenti.'
        : resolvedLyrics.lines.length
          ? 'In lobby parte il ritornello · Tocca qualsiasi parola nel testo per saltare al punto.'
          : 'In lobby parte il ritornello a rotazione · Qui puoi ascoltarla tutta dall\'inizio alla fine.';
    }

    this.disc.style.setProperty('--rw-lab', track.labelColor);
    this.room.style.setProperty('--rw-lyrics-bg', track.color || '#1f2937');
    this.room.classList.toggle('is-empty-track', !!track.empty);
    this.room.classList.add('is-open');
    this.room.classList.remove('is-out');
    this._q('#rw-mode-wall').setAttribute('aria-pressed', 'false');
    this._q('#rw-mode-shelf').setAttribute('aria-pressed', 'true');

    const linkBtn = this._q('#rw-ext-link');
    if (linkBtn) {
      if (track.pageUrl) {
        linkBtn.href = track.pageUrl;
        linkBtn.style.display = 'inline-flex';
      } else {
        linkBtn.style.display = 'none';
      }
    }

    const shown = this._wallTrack();
    if (track.isVideo) this._fillDeck(shown);
    this._renderLyricsForTrack(shown);
    this._applyLyricsVisualStyle(this._q('#rw-lyrics-panel'), shown);
    const isSpot = !!track.isSpotifyHub;
    this.room.classList.toggle('is-spotify-hub', isSpot);
    this.room.classList.toggle('is-video-disc', !!track.isVideo);
    const songs = this._q('#rw-songs');
    if (songs) songs.hidden = !track.isVideo;
    if (track.isVideo && noteLine) noteLine.textContent = 'Tocca una canzone. Con i tasti sotto al video lo sposti sopra, sotto o accanto al testo.';
    if (isSpot && noteLine) noteLine.textContent = 'Incolla un link di Spotify qui accanto e ascolta senza uscire dal gioco.';
    const spPanel = this._q('#rw-spotify-panel');
    if (spPanel) spPanel.style.display = isSpot ? 'flex' : 'none';
    const actionsRow = this._q('#rw-track-actions');
    if (actionsRow) actionsRow.style.display = isSpot || track.isVideo ? 'none' : '';
    if (isSpot) {
      this._setLyricsOpen(false);
      this.refreshSpotifyStatus(true);
    } else {
      this._setLyricsOpen(track.isVideo || (!track.empty && resolvedLyrics.lines.length > 0 && window.innerWidth > 1080));
    }
    this._placeSpotify();
    if (track.isVideo) {
      this.video.warm();
      this._placeVideo();
      this._onVideoState(this.video.playing);
    }

    this.focusIdx = idx;
    this._centerCarousel(false);
    this._updateSelectionUI();
    this._updatePlayerUI();

    // Animate sleeve rising from its chunky spine slot (adapted from reference record-wall)
    const spineEl = this.spines[idx];
    const hasRM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (spineEl && !hasRM) {
      const sRect = spineEl.getBoundingClientRect();
      const dRect = this.sleeve.getBoundingClientRect();
      if (dRect.width > 0 && dRect.height > 0) {
        const tx = sRect.left - dRect.left;
        const ty = sRect.top - dRect.top;
        const sx = Math.max(0.18, sRect.width / dRect.width);
        const sy = Math.max(0.28, sRect.height / dRect.height);
        this.sleeve.getAnimations().forEach((a) => a.cancel());
        const anim = this.sleeve.animate(
          [
            { transform: `translate(${tx}px, ${ty}px) scale(${sx}, ${sy})`, filter: 'brightness(0.7)' },
            {
              transform: `translate(${tx * 0.45}px, ${ty * 0.3}px) scale(${Math.max(sx, 0.45)}, ${sy + (1 - sy) * 0.65})`,
              filter: 'brightness(0.92)',
              offset: 0.48,
            },
            { transform: 'none', filter: 'none' },
          ],
          { duration: 640, easing: 'cubic-bezier(.22,.82,.24,1)' }
        );
        anim.finished
          .then(() => {
            if (this.openIdx === idx) {
              this.room.classList.add('is-out');
              if (autoPlay && !track.empty) this.startWallPlayback();
            }
          })
          .catch(() => {});
        return;
      }
    }

    this.room.classList.add('is-out');
    if (autoPlay && !track.empty) this.startWallPlayback();
  }

  closeRecord() {
    if (this.openIdx < 0) return;
    const prevIdx = this.openIdx;
    this.stopWallPlayback();
    this.openIdx = -1;
    this.video.close();
    this._setLyricsOpen(false);
    this.room.classList.remove('is-out', 'is-spotify-hub', 'is-video-disc');
    const spPanel = this._q('#rw-spotify-panel');
    if (spPanel) spPanel.style.display = 'none';
    const actionsRow = this._q('#rw-track-actions');
    if (actionsRow) actionsRow.style.display = '';

    const spineEl = this.spines[prevIdx];
    const hasRM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (spineEl && !hasRM) {
      const sRect = spineEl.getBoundingClientRect();
      const dRect = this.sleeve.getBoundingClientRect();
      if (dRect.width > 0 && dRect.height > 0) {
        const tx = sRect.left - dRect.left;
        const ty = sRect.top - dRect.top;
        const sx = Math.max(0.18, sRect.width / dRect.width);
        const sy = Math.max(0.28, sRect.height / dRect.height);
        this.sleeve.getAnimations().forEach((a) => a.cancel());
        const anim = this.sleeve.animate(
          [
            { transform: 'none', opacity: 1 },
            { transform: `translate(${tx}px, ${ty}px) scale(${sx}, ${sy})`, opacity: 0.85 },
          ],
          { duration: 380, delay: 90, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'both' }
        );
        anim.finished
          .then(() => {
            anim.cancel();
            if (this.openIdx < 0) {
              this.room.classList.remove('is-open');
              spineEl.classList.remove('out');
            }
          })
          .catch(() => {});
        this._q('#rw-mode-wall').setAttribute('aria-pressed', 'true');
        this._q('#rw-mode-shelf').setAttribute('aria-pressed', 'false');
        return;
      }
    }

    this.room.classList.remove('is-open');
    spineEl?.classList.remove('out');
    this._q('#rw-mode-wall').setAttribute('aria-pressed', 'true');
    this._q('#rw-mode-shelf').setAttribute('aria-pressed', 'false');
  }

  startWallPlayback() {
    const track = RECORD_TRACKS[this.openIdx];
    if (track?.isVideo) {
      if (this.muted) this._showWallToast('Audio di gioco spento: il video parte muto');
      this.video.open(this.video.idx);
      return;
    }
    this.spotify.close();
    if (!track || track.empty || !track.audioUrl) return;
    if (this.muted) {
      this._showWallToast('🔇 Audio di gioco disattivato: riattivalo dal menu Option');
      return;
    }

    // Start full song from trimStartSec (e.g. 0:05) or 0:00 the first time a record is opened in the Wall;
    // subsequent pause/resume keeps the user's current playback position.
    const minStart = this._getTrimStart(track);
    const isAtEnd =
      Number.isFinite(this.audio.duration) &&
      this.audio.duration > 0 &&
      this.audio.currentTime >= this.audio.duration - 1.5;
    const beforeTrim = (this.audio.currentTime || 0) < minStart - 0.1;
    const seekStart =
      this.wallFreshStart || this.activeUrl !== track.audioUrl || isAtEnd || beforeTrim
        ? minStart
        : null;
    this.wallFreshStart = false;
    this.isFadingOutForLobbyJump = false;
    this.highlightEndAt = 0;
    this._loadTrack(track, seekStart);

    this.wallPlaying = true;
    this.room.classList.add('is-play');
    this._updatePlayerUI();
    this._startLiveLoop();

    this.audio.play()
      .then(() => {
        this._setVolumeSmooth(this.prefs.volume, 450);
        this._notifyExternalActive();
        this._syncNavButton();
      })
      .catch(() => {
        this.wallPlaying = false;
        this._stopLiveLoop();
        this.room.classList.remove('is-play');
        this._showWallToast(
          track.pageUrl
            ? '⚠️ Impossibile avviare la traccia: prova ad aprire FlowMusic'
            : '⚠️ Impossibile avviare il file audio'
        );
        this._updatePlayerUI();
      });
  }

  stopWallPlayback() {
    if (!this.wallPlaying) return;
    if (this.videoActive) {
      this.video.pause();
      return;
    }
    this.wallPlaying = false;
    this._stopLiveLoop();
    this.room?.classList.remove('is-play');
    this._fadeOutAndPause(260);
    this._updatePlayerUI();
    this._syncNavButton();
    this._notifyExternalActive();
  }

  toggleWallPlayback() {
    if (this.videoActive) return void this.video.toggle();
    const track = RECORD_TRACKS[this.openIdx];
    if (!track || track.empty) return;
    if (this.wallPlaying) this.stopWallPlayback();
    else this.startWallPlayback();
  }

  stepRecord(dir) {
    if (this.openIdx < 0) return;
    if (this.videoActive) return void this.video.step(dir);
    const next = (this.openIdx + dir + RECORD_TRACKS.length) % RECORD_TRACKS.length;
    this.pullRecord(next, false);
  }

  // -------------------------------------------------------
  // DOM BUILD & EVENTS
  // -------------------------------------------------------
  _q(sel) {
    return this.overlay?.querySelector(sel) || null;
  }

  _mountUI() {
    if (document.getElementById('record-wall-overlay')) {
      this.overlay = document.getElementById('record-wall-overlay');
      return;
    }

    const overlay = document.createElement('div');
    overlay.id = 'record-wall-overlay';
    overlay.className = 'rw-overlay';
    overlay.style.display = 'none';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Muro dei Dischi - Musica Lobby');

    overlay.innerHTML = `
      <div class="rw-room" id="rw-room">
        <div class="rw-bg-glow"></div>

        <!-- Top Bar -->
        <div class="rw-head">
          <div class="rw-brand">
            <img src="./assets/logo.png" alt="FNC" class="rw-brand-logo" />
            <div>
              <strong>MURO DEI DISCHI</strong>
              <small>Musica Lobby · Five Nights at Calvanico</small>
            </div>
          </div>

          <div class="rw-mode-toggle" role="group" aria-label="Vista">
            <button type="button" id="rw-mode-wall" aria-pressed="true">Parete</button>
            <button type="button" id="rw-mode-shelf" aria-pressed="false">Disco</button>
          </div>

          <div class="rw-head-right">
            <button type="button" id="rw-shuffle-top-btn" class="rw-pill-btn" title="Riproduzione casuale in Lobby (come Fortnite)">
              ⇄ Casuale
            </button>
            <button type="button" id="rw-close-btn" class="rw-close-btn">✕ Lobby</button>
          </div>
        </div>

        <!-- Mode Selector Strip (Fortnite-style Lobby Music bar) -->
        <div class="rw-lobby-bar">
          <span class="rw-lobby-bar-label">ATTIVO IN LOBBY:</span>
          <span id="rw-active-label" class="rw-active-label">Five Nights at Calvanico</span>
          <div class="rw-lobby-bar-actions">
            <button type="button" id="rw-classic-btn" class="rw-mini-toggle" title="Usa il synth dark-noir originale">Synth Classico</button>
            <button type="button" id="rw-off-btn" class="rw-mini-toggle" title="Silenzia solo la musica lobby">Off</button>
          </div>
        </div>

        <!-- Cover Row Carousel (Idle Wall) -->
        <div class="rw-row" id="rw-row">
          <div class="rw-track" id="rw-track"></div>
        </div>

        <!-- Pulled Record Deck -->
        <div class="rw-deck" id="rw-deck">
          <div class="rw-stage-center">
            <div class="rw-vinyl-wrap">
              <div class="rw-disc" id="rw-disc" role="button" tabindex="0" aria-label="Riproduci o ferma disco">
                <span></span>
              </div>
              <div class="rw-arm" aria-hidden="true">
                <i class="rw-arm-pv"></i>
                <i class="rw-arm-rd"></i>
                <i class="rw-arm-hd"></i>
              </div>
              <div class="rw-sleeve" id="rw-sleeve" role="button" tabindex="0" aria-label="Rimetti il disco sullo scaffale">
                <img id="rw-sleeve-img" alt="" />
              </div>
            </div>

            <div class="rw-info">
              <small id="rw-info-tag">SIGLA ORIGINALE</small>
              <h1 id="rw-info-title">Five Nights at Calvanico</h1>
              <p id="rw-info-sub">Sigla Originale · Club Groove</p>
              <ol class="rw-songs" id="rw-songs" hidden>${VIDEO_SONGS.map((t, i) => `
                <li><button type="button" data-song="${i}" style="--vp-a:${t.labelColor}"><i>${i + 1}</i><span><b>${t.title}</b><small>${t.artist}</small></span></button></li>`).join('')}</ol>

              <div class="rw-action-row" id="rw-track-actions">
                <button type="button" id="rw-equip-btn" class="rw-btn-equip">
                  ♫ Seleziona questa canzone
                </button>
                <button type="button" id="rw-shuffle-deck-btn" class="rw-btn-shuffle">
                  ⇄ Riproduzione casuale
                </button>
                <button type="button" id="rw-lyrics-btn" class="rw-btn-shuffle rw-btn-lyrics" style="display:none;">
                  <svg class="rw-ico-mic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a1 1 0 1 0-2 0 3 3 0 0 1-6 0 1 1 0 1 0-2 0 5 5 0 0 0 4 4.9V19H8a1 1 0 1 0 0 2h8a1 1 0 1 0 0-2h-3v-3.1A5 5 0 0 0 17 11z"/></svg>
                  Testo
                </button>
              </div>
              <div id="rw-note-line" class="rw-note-line">
                In lobby parte il ritornello a rotazione · Qui puoi ascoltarla tutta dall'inizio alla fine.
              </div>
              <div id="rw-error-banner" class="rw-error-banner" style="display:none;">
                <span id="rw-error-text">Impossibile caricare la traccia audio.</span>
                <a id="rw-ext-fallback" href="https://www.flowmusic.app/song/66165e34-6583-48ea-b57d-3764e756575c" target="_blank" rel="noopener noreferrer">Apri su FlowMusic ↗</a>
              </div>
            </div>

            <aside class="rw-lyrics-panel sp-lyrics-surface" id="rw-lyrics-panel" aria-label="Testo della canzone" style="display:none;">
              <div class="sp-lyr-bg" aria-hidden="true">
                <div class="sp-bg-orb sp-bg-orb-1"></div>
                <div class="sp-bg-orb sp-bg-orb-2"></div>
                <div class="sp-bg-orb sp-bg-orb-3"></div>
                <div class="sp-bg-aurora"></div>
                <div class="sp-bg-vinyl"></div>
                <div class="sp-bg-nebula"></div>
                <div class="sp-bg-scrim"></div>
              </div>
              <div class="rw-lyrics-head">
                <div class="rw-lyrics-head-left">
                  <span class="rw-lyrics-badge" id="rw-lyrics-badge">Sincronizzazione stimata</span>
                </div>
                <div class="rw-lyrics-head-actions">
                  <button type="button" id="rw-lyrics-studio-btn" class="rw-lrc-btn is-studio" title="Personalizza animazioni, sfondo e colori dei testi">✦ Stile</button>
                  <button type="button" id="rw-lrc-import-btn" class="rw-lrc-btn" title="Importa file .lrc con timing esatto">Importa .lrc</button>
                  <button type="button" id="rw-lrc-reset-btn" class="rw-lrc-btn is-reset" title="Rimuovi LRC personalizzato" style="display:none;">Reset</button>
                  <button type="button" id="rw-lyrics-close" class="rw-lyrics-close" aria-label="Chiudi testo">✕</button>
                </div>
              </div>
              <input type="file" id="rw-lrc-input" accept=".lrc,.txt" hidden />
              <div class="mv-split"><div class="mv-host"></div><div class="rw-lyrics-body" id="rw-lyrics-body"></div></div>
            </aside>

            <!-- Spotify Connected Library Studio (shown when opening the Spotify disc) -->
            <aside class="rw-spotify-panel" id="rw-spotify-panel" aria-label="Libreria Spotify" style="display:none;">
              <div class="rw-sp-head">
                <div class="rw-sp-user" id="rw-sp-user">
                  <span class="rw-sp-dot"></span>
                  <strong id="rw-sp-status-lbl">Spotify</strong>
                </div>
                <div class="rw-sp-head-btns">
                  <button type="button" id="rw-sp-shuffle-btn" class="rw-lrc-btn" title="Attiva/Disattiva Shuffle Spotify">⇄ Shuffle</button>
                  <button type="button" id="rw-sp-connect-btn" class="rw-sp-connect-btn">Connetti Spotify</button>
                  <button type="button" id="rw-sp-logout-btn" class="rw-lrc-btn is-reset" style="display:none;">Disconnetti</button>
                </div>
              </div>
              <div class="rw-sp-embed" id="rw-sp-embed" style="display:none;"></div>
              <div class="rw-sp-body" id="rw-sp-body">
                <div class="rw-sp-empty" id="rw-sp-empty">
                  <h3>Collega il tuo account Spotify</h3>
                  <p>Accedi per sfogliare le tue playlist e i brani che ti piacciono direttamente dal Muro dei Dischi e dalla Radio In-Game.</p>
                </div>
                <div class="rw-sp-browser" id="rw-sp-browser" style="display:none;">
                  <div class="rw-sp-playlists" id="rw-sp-playlists"></div>
                  <div class="rw-sp-tracks" id="rw-sp-tracks"></div>
                </div>
              </div>
            </aside>
          </div>

          <!-- Spotify-style Bottom Player -->
          <div class="rw-player">
            <div class="rw-player-left">
              <img id="rw-player-img" alt="" />
              <div class="rw-player-track">
                <b id="rw-player-title">Five Nights at Calvanico</b>
                <span id="rw-player-sub">Ascolto completo</span>
              </div>
            </div>
            <div class="rw-player-center">
              <div class="rw-player-btns">
                <button type="button" id="rw-prev-btn" aria-label="Disco precedente" title="Precedente">
                  <svg viewBox="0 0 24 24"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg>
                </button>
                <button type="button" class="rw-pp" id="rw-pp-btn" aria-label="Play o Pausa" title="Play / Pausa">
                  <svg class="rw-ico-play" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                  <svg class="rw-ico-pause" viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>
                </button>
                <button type="button" id="rw-next-btn" aria-label="Disco successivo" title="Successivo">
                  <svg viewBox="0 0 24 24"><path d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg>
                </button>
              </div>
              <div class="rw-progress-row">
                <span id="rw-time-cur" class="rw-time">0:00</span>
                <input type="range" id="rw-seek" min="0" max="100" value="0" step="0.1" aria-label="Posizione brano" />
                <span id="rw-time-dur" class="rw-time">--:--</span>
              </div>
            </div>
            <div class="rw-player-right">
              <span class="rw-eq" id="rw-eq" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
              <button type="button" id="rw-player-lyrics-btn" class="rw-mic-btn" aria-label="Mostra o nascondi testo" title="Testo">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a1 1 0 1 0-2 0 3 3 0 0 1-6 0 1 1 0 1 0-2 0 5 5 0 0 0 4 4.9V19H8a1 1 0 1 0 0 2h8a1 1 0 1 0 0-2h-3v-3.1A5 5 0 0 0 17 11z"/></svg>
              </button>
              <label class="rw-vol-wrap" title="Volume musica lobby">
                <svg class="rw-ico-vol" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10v4h4l5 5V5L7 10H3zm13.5 2c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>
                <input type="range" id="rw-vol" min="5" max="100" value="${Math.round(this.prefs.volume * 100)}" />
              </label>
              <a id="rw-ext-link" class="rw-ext-link" href="#" target="_blank" rel="noopener noreferrer" title="Apri su FlowMusic">↗</a>
            </div>
          </div>
        </div>

        <div class="rw-hint" id="rw-hint">Scegli un disco dallo scaffale per ascoltarlo tutto</div>
        <div class="rw-unlock-hint" id="rw-unlock-hint" style="display:none;">Tocca un punto qualsiasi per avviare la musica lobby</div>

        <!-- Chunky Vertical Spines Shelf -->
        <div class="rw-shelf-wrap">
          <div class="rw-shelf" id="rw-shelf"></div>
        </div>

        <div class="rw-tip" id="rw-tip"></div>
        <div class="rw-toast" id="rw-toast"></div>
      </div>
    `;

    document.body.appendChild(overlay);
    this.overlay = overlay;
    this.room = this._q('#rw-room');
    this.shelf = this._q('#rw-shelf');
    this.trackEl = this._q('#rw-track');
    this.row = this._q('#rw-row');
    this.sleeve = this._q('#rw-sleeve');
    this.disc = this._q('#rw-disc');
    this.tip = this._q('#rw-tip');

    this._buildShelfAndCarousel();
    this._bindUIEvents();
    this._updateSelectionUI();
  }

  _buildShelfAndCarousel() {
    this.shelf.innerHTML = '';
    this.trackEl.innerHTML = '';
    this.spines = [];
    this.covers = [];

    RECORD_TRACKS.forEach((rec, i) => {
      // Chunky vertical spine
      const sp = document.createElement('button');
      sp.type = 'button';
      sp.className = 'rw-sp' + (rec.empty ? ' is-empty' : ' is-featured');
      sp.style.setProperty('--rw-c', rec.color);
      sp.style.setProperty('--rw-t', rec.dark ? '#f8f1e5' : '#18181b');
      const h = rec.empty ? 122 + ((i * 19) % 14) : 148;
      const tilt = rec.empty ? ((i % 3) - 1) * 0.4 : 0;
      sp.style.setProperty('--rw-h', `${h}px`);
      sp.style.setProperty('--rw-r', `${tilt}deg`);
      sp.setAttribute('aria-label', rec.empty ? `${rec.title} - Vuoto` : `${rec.title} - ${rec.subtitle}`);
      sp.innerHTML = `
        <span class="rw-sp-text">
          <strong>${escapeHtml(rec.empty ? rec.title : rec.shortTitle)}</strong>
          <em>${escapeHtml(rec.spineLabel || (rec.empty ? 'Vuoto' : 'Sigla'))}</em>
        </span>
        <i class="rw-sp-dot" aria-hidden="true"></i>
      `;
      sp.addEventListener('click', () => this.pullRecord(i, true));
      sp.addEventListener('pointerenter', () => {
        const r = sp.getBoundingClientRect();
        const rr = this.room.getBoundingClientRect();
        this.tip.innerHTML = rec.empty
          ? `<b>${escapeHtml(rec.title)}</b><i>Vuoto · In arrivo</i>`
          : `<b>${escapeHtml(rec.title)}</b><i>${escapeHtml(rec.subtitle)}</i>`;
        this.tip.style.left = `${r.left + r.width / 2 - rr.left}px`;
        this.tip.style.top = `${r.top - rr.top - 36}px`;
        this.tip.classList.add('on');
      });
      sp.addEventListener('pointerleave', () => this.tip.classList.remove('on'));
      this.shelf.appendChild(sp);
      this.spines.push(sp);

      // Wall cover card
      const cv = document.createElement('div');
      cv.className = 'rw-cv' + (rec.empty ? ' is-empty' : ' is-featured');
      const imgSrc = rec.empty ? makeEmptySleeveDataUrl(rec.slotNumber) : rec.cover;
      cv.innerHTML = `
        <img alt="${escapeHtml(rec.title)}" src="${imgSrc}" draggable="false" />
        ${rec.empty ? '' : '<span class="rw-cv-badge" data-track-badge="' + escapeHtml(rec.id) + '">IN LOBBY</span>'}
        <div class="rw-cap">
          <b>${escapeHtml(rec.empty ? 'Vuoto' : rec.artist)}</b>
          ${escapeHtml(rec.title)}
          <i>${escapeHtml(rec.empty ? 'Prossimamente' : rec.tag)}</i>
        </div>
      `;
      this.trackEl.appendChild(cv);
      this.covers.push(cv);
    });
  }

  _centerCarousel(anim = true) {
    if (!this.row || !this.trackEl) return;
    this.covers.forEach((c, k) => c.classList.toggle('on', k === this.focusIdx));
    this.trackEl.classList.toggle('anim', anim);
    const cardStep = 148; // width + gap
    const w = this.row.clientWidth || window.innerWidth;
    let x = 0;
    for (let k = 0; k < this.focusIdx; k++) x += cardStep;
    x += 26 + 66; // focused margin + half width
    this.trackEl.style.transform = `translate3d(${w / 2 - x}px, 0, 0)`;
  }

  _bindUIEvents() {
    this._q('#rw-close-btn').addEventListener('click', () => this.close());
    this._q('#rw-mode-wall').addEventListener('click', () => this.closeRecord());
    this._q('#rw-mode-shelf').addEventListener('click', () => {
      if (this.openIdx < 0) this.pullRecord(this.focusIdx, false);
    });
    this._q('#rw-shuffle-top-btn').addEventListener('click', () => this.toggleShuffleMode());
    this._q('#rw-classic-btn').addEventListener('click', () => this.setClassicLobbyMode());
    this._q('#rw-off-btn').addEventListener('click', () => this.setLobbyMusicOff());

    this._q('#rw-equip-btn').addEventListener('click', () => {
      const rec = RECORD_TRACKS[this.openIdx];
      if (rec && !rec.empty) this.selectTrackForLobby(rec.id);
    });
    this._q('#rw-shuffle-deck-btn').addEventListener('click', () => this.toggleShuffleMode());
    this._q('#rw-lyrics-btn').addEventListener('click', () => this._setLyricsOpen(!this.lyricsOpen));
    this._q('#rw-player-lyrics-btn')?.addEventListener('click', () => this._setLyricsOpen(!this.lyricsOpen));
    this._q('#rw-lyrics-close').addEventListener('click', () => this._setLyricsOpen(false));
    this._q('#rw-lyrics-studio-btn')?.addEventListener('click', () => this.onOpenStudio('lyrics'));

    const lrcInput = this._q('#rw-lrc-input');
    this._q('#rw-lrc-import-btn')?.addEventListener('click', () => lrcInput?.click());
    lrcInput?.addEventListener('change', () => this._handleLrcFileChange(lrcInput));
    this._q('#rw-lrc-reset-btn')?.addEventListener('click', () => this._resetCustomLrc());

    const lyricsBody = this._q('#rw-lyrics-body');
    if (lyricsBody) {
      const pauseAutoScroll = () => {
        this._userScrolledUntil = performance.now() + 4000;
      };
      lyricsBody.addEventListener('wheel', pauseAutoScroll, { passive: true });
      lyricsBody.addEventListener('touchstart', pauseAutoScroll, { passive: true });
      lyricsBody.addEventListener('pointerdown', pauseAutoScroll, { passive: true });
    }

    this.disc.addEventListener('click', () => this.toggleWallPlayback());
    this.sleeve.addEventListener('click', () => this.closeRecord());
    this._q('#rw-pp-btn').addEventListener('click', () => this.toggleWallPlayback());
    this._q('#rw-songs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-song]');
      if (b) this.video.open(+b.dataset.song);
    });
    this._q('#rw-prev-btn').addEventListener('click', () => this.stepRecord(-1));
    this._q('#rw-next-btn').addEventListener('click', () => this.stepRecord(1));

    const seek = this._q('#rw-seek');
    seek.addEventListener('input', () => {
      const track = this._wallTrack();
      if (!track || track.empty || !Number.isFinite(this._media().duration)) return;
      if (track.isVideo) {
        this.video.currentTime = Number(seek.value);
        this._userScrolledUntil = 0;
        this._syncLyricsAtTime(Number(seek.value), true);
        this._updateProgressFill(seek);
        return;
      }
      const minStart = this._getTrimStart(track);
      const target = this._clampSeek(minStart + Number(seek.value), track);
      try {
        this.audio.currentTime = target;
      } catch {}
      this._userScrolledUntil = 0;
      this._syncLyricsAtTime(target, true);
      this._updateProgressFill(seek);
    });

    const vol = this._q('#rw-vol');
    vol.addEventListener('input', () => {
      this.setVolume(Number(vol.value) / 100);
      this._updateProgressFill(vol);
    });
    this._updateProgressFill(vol);

    // Carousel drag & click
    this.row.addEventListener('pointerdown', (e) => {
      this.drag = { x: e.clientX, f: this.focusIdx, moved: false };
      try {
        this.row.setPointerCapture(e.pointerId);
      } catch {}
    });
    this.row.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      const dx = e.clientX - this.drag.x;
      if (Math.abs(dx) > 6) {
        this.drag.moved = true;
        this.row.classList.add('is-drag');
      }
      const next = Math.max(0, Math.min(RECORD_TRACKS.length - 1, this.drag.f - Math.round(dx / 148)));
      if (next !== this.focusIdx) {
        this.focusIdx = next;
        this._centerCarousel(true);
      }
    });
    this.row.addEventListener('pointerup', (e) => {
      this.row.classList.remove('is-drag');
      if (this.drag && !this.drag.moved) {
        const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('.rw-cv');
        if (el) {
          const k = this.covers.indexOf(el);
          if (k >= 0) {
            if (k === this.focusIdx) this.pullRecord(k, true);
            else {
              this.focusIdx = k;
              this._centerCarousel(true);
            }
          }
        }
      }
      this.drag = null;
    });
    this.row.addEventListener(
      'wheel',
      (e) => {
        const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (Math.abs(d) < 10) return;
        e.preventDefault();
        if (this.row._wl) return;
        this.row._wl = setTimeout(() => (this.row._wl = 0), 200);
        this.focusIdx = Math.max(0, Math.min(RECORD_TRACKS.length - 1, this.focusIdx + (d > 0 ? 1 : -1)));
        this._centerCarousel(true);
      },
      { passive: false }
    );

    window.addEventListener('resize', () => {
      if (this.isOpen) this._centerCarousel(false);
    });
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (e.code === 'Space' && this.openIdx >= 0) {
        e.preventDefault();
        this.toggleWallPlayback();
      } else if (e.code === 'ArrowRight') {
        if (this.openIdx >= 0) this.stepRecord(1);
        else {
          this.focusIdx = Math.min(RECORD_TRACKS.length - 1, this.focusIdx + 1);
          this._centerCarousel(true);
        }
      } else if (e.code === 'ArrowLeft') {
        if (this.openIdx >= 0) this.stepRecord(-1);
        else {
          this.focusIdx = Math.max(0, this.focusIdx - 1);
          this._centerCarousel(true);
        }
      }
    });
  }

  _updateSelectionUI() {
    if (!this.overlay) return;
    const isShuffle = this.prefs.mode === 'shuffle';
    const isClassic = this.prefs.mode === 'classic';
    const isOff = this.prefs.mode === 'off';

    const topShuffle = this._q('#rw-shuffle-top-btn');
    if (topShuffle) topShuffle.classList.toggle('is-active', isShuffle);

    const classicBtn = this._q('#rw-classic-btn');
    if (classicBtn) classicBtn.classList.toggle('is-active', isClassic);

    const offBtn = this._q('#rw-off-btn');
    if (offBtn) offBtn.classList.toggle('is-active', isOff);

    const activeLabel = this._q('#rw-active-label');
    if (activeLabel) {
      if (isOff) activeLabel.textContent = 'Disattivata';
      else if (isClassic) activeLabel.textContent = 'Synth Classico (Originale)';
      else if (isShuffle) activeLabel.textContent = '⇄ Riproduzione casuale';
      else {
        const eq = PLAYABLE_TRACKS.find((t) => t.id === this.prefs.trackId);
        activeLabel.textContent = eq ? eq.title : '—';
      }
    }

    // Highlight equipped badge on carousel covers & spines
    RECORD_TRACKS.forEach((rec, i) => {
      const equipped =
        !rec.empty &&
        ((this.prefs.mode === 'track' && this.prefs.trackId === rec.id) ||
          (this.prefs.mode === 'shuffle' && this.currentLobbyTrackId === rec.id));
      this.spines[i]?.classList.toggle('is-equipped', equipped);
      this.covers[i]?.classList.toggle('is-equipped', equipped);
    });

    // Deck buttons
    const cur = RECORD_TRACKS[this.openIdx];
    const equipBtn = this._q('#rw-equip-btn');
    const deckShuffleBtn = this._q('#rw-shuffle-deck-btn');
    const actionsRow = this._q('#rw-track-actions');
    if (actionsRow) actionsRow.style.display = cur && (cur.empty || cur.isVideo || cur.isSpotifyHub) ? 'none' : 'flex';
    if (equipBtn && cur && !cur.empty) {
      const isThisEquipped = this.prefs.mode === 'track' && this.prefs.trackId === cur.id;
      equipBtn.classList.toggle('is-active', isThisEquipped);
      equipBtn.textContent = isThisEquipped
        ? '✓ In uso in Lobby'
        : '♫ Seleziona questa canzone';
    }
    if (deckShuffleBtn) {
      deckShuffleBtn.classList.toggle('is-active', isShuffle);
      deckShuffleBtn.textContent = isShuffle
        ? '✓ Casuale attivo'
        : '⇄ Riproduzione casuale';
    }
  }

  _updatePlayerUI() {
    if (!this.overlay) return;
    const cur = this._wallTrack();
    const pp = this._q('#rw-pp-btn');
    if (pp) pp.disabled = !cur || cur.empty;
    const seek = this._q('#rw-seek');
    if (seek) seek.disabled = !cur || cur.empty;
    this._updateProgressUI();
    this._updateErrorBanner();
  }

  _updateProgressFill(inputEl) {
    if (!inputEl) return;
    const min = Number(inputEl.min) || 0;
    const max = Number(inputEl.max) || 100;
    const val = Number(inputEl.value) || 0;
    const pct = max > min ? Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100)) : 0;
    inputEl.style.setProperty('--rw-prog', `${pct}%`);
  }

  _updateProgressUI() {
    if (!this.overlay) return;
    const seek = this._q('#rw-seek');
    const curEl = this._q('#rw-time-cur');
    const durEl = this._q('#rw-time-dur');
    const rec = this._wallTrack();
    if (!rec || rec.empty) {
      if (seek) {
        seek.max = '100';
        seek.value = '0';
        this._updateProgressFill(seek);
      }
      if (curEl) curEl.textContent = '0:00';
      if (durEl) durEl.textContent = '--:--';
      return;
    }
    const minStart = this._getTrimStart(rec);
    const dur = this._media().duration;
    const rawCur = this._media().currentTime || 0;
    const dispCur = Math.max(0, rawCur - minStart);
    if (Number.isFinite(dur) && dur > 0) {
      const dispDur = Math.max(0, dur - minStart);
      if (seek) {
        seek.max = String(dispDur.toFixed(1));
        seek.value = String(Math.min(dispDur, dispCur).toFixed(1));
        this._updateProgressFill(seek);
      }
      if (durEl) durEl.textContent = fmtTime(dispDur);
    } else if (durEl) {
      durEl.textContent = '--:--';
    }
    if (curEl) curEl.textContent = fmtTime(dispCur);
    this._syncLyricsAtTime(rawCur, false);
  }

  _getResolvedLyrics(track) {
    if (!track || track.empty) return { lines: [], source: 'none', isExactWords: false };
    const customRaw = this.customLrcMap?.[track.id];
    if (customRaw) {
      const parsed = parseLrc(customRaw);
      if (parsed.lines.length) {
        return { lines: parsed.lines, source: 'lrc', isExactWords: parsed.isExactWords };
      }
    }
    if (Array.isArray(track.lyrics) && track.lyrics.length) {
      return {
        lines: track.lyrics,
        source: track.lyricsSource || 'estimated',
        isExactWords: Boolean(track.lyricsExactWords),
      };
    }
    return { lines: [], source: 'none', isExactWords: false };
  }

  _handleLrcFileChange(input) {
    const file = input?.files?.[0];
    input.value = '';
    const rec = this._wallTrack();
    if (!file || !rec || rec.empty) return;
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const parsed = parseLrc(raw);
      if (!parsed.lines.length) {
        this._showWallToast('⚠️ Nessun timestamp [mm:ss.xx] valido trovato nel file');
        return;
      }
      this.customLrcMap[rec.id] = raw;
      saveCustomLrcMap(this.customLrcMap);
      this._lobbyTrackIdRendered = null;
      this._renderLyricsForTrack(rec);
      this._setLyricsOpen(true);
      this._syncLyricsAtTime(this._media().currentTime || 0, true);
      this._syncLobbyLyricsWidget();
      this._showWallToast(
        parsed.isExactWords
          ? `✓ Testo LRC parola-per-parola caricato (${parsed.lines.length} righe)`
          : `✓ Testo LRC sincronizzato caricato (${parsed.lines.length} righe)`
      );
    };
    reader.onerror = () => this._showWallToast('⚠️ Impossibile leggere il file .lrc');
    reader.readAsText(file, 'utf-8');
  }

  _resetCustomLrc() {
    const rec = this._wallTrack();
    if (!rec || !this.customLrcMap?.[rec.id]) return;
    delete this.customLrcMap[rec.id];
    saveCustomLrcMap(this.customLrcMap);
    this._lobbyTrackIdRendered = null;
    this._renderLyricsForTrack(rec);
    this._syncLobbyLyricsWidget();
    this._showWallToast('Testo personalizzato rimosso');
  }

  _seekAndPlay(rawTargetSec) {
    const rec = this._wallTrack();
    if (!rec || rec.empty) return;
    const minStart = this._getTrimStart(rec);
    const target = Math.max(minStart, rawTargetSec);
    this.wallFreshStart = false;
    this._userScrolledUntil = 0;
    if (rec.isVideo) {
      this.video.currentTime = target;
      if (!this.video.playing) this.video.toggle();
      this._syncLyricsAtTime(target, true);
      return;
    }
    this._loadTrack(rec, target);
    if (!this.wallPlaying) {
      this.startWallPlayback();
    } else {
      try {
        this.audio.currentTime = this._clampSeek(target, rec);
      } catch {}
    }
    this._syncLyricsAtTime(target, true);
  }

  // -------------------------------------------------------
  // LOBBY LYRICS QUADRANT + SIDE-AWARE FLOATING MINI-BAR
  // -------------------------------------------------------
  _mountLobbyLyricsWidget() {
    const card = document.getElementById('lobby-lyrics-card');
    if (card && !card.dataset.llwMounted) {
      card.dataset.llwMounted = '1';
      card.innerHTML = `
        <div class="sp-lyr-bg" aria-hidden="true">
          <div class="sp-bg-orb sp-bg-orb-1"></div>
          <div class="sp-bg-orb sp-bg-orb-2"></div>
          <div class="sp-bg-orb sp-bg-orb-3"></div>
          <div class="sp-bg-aurora"></div>
          <div class="sp-bg-vinyl"></div>
          <div class="sp-bg-nebula"></div>
          <div class="sp-bg-scrim"></div>
        </div>
        <div class="llw-inner">
          <div class="llw-head">
            <img id="llw-cover" class="llw-cover" src="./assets/logo.png" alt="" />
            <div class="llw-meta">
              <strong id="llw-title">Five Nights at Calvanico</strong>
              <span id="llw-sub">Sigla Originale · Lobby</span>
            </div>
            <span class="llw-eq" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
            <div class="llw-head-actions">
              <button type="button" id="llw-style-btn" class="llw-icon-btn is-accent" title="Personalizza testi, animazione e sfondo Spicetify">✦</button>
              <button type="button" id="llw-collapse-btn" class="llw-icon-btn" title="Riduci a barra fluttuante">−</button>
              <button type="button" id="llw-hide-btn" class="llw-icon-btn" title="Rimuovi dalla Lobby (riattivabile in Stile)">✕</button>
            </div>
          </div>

          <div class="mv-split"><div class="mv-host"></div><div class="llw-lyrics-body" id="llw-lyrics-body"></div></div>
          <button type="button" class="vp-strip" id="llw-video-btn">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm7 4v6l5-3z"/></svg>
            <span><b>${PLAYLIST_NAME}</b><small>${VIDEO_TRACKS.length} canzoni con video</small></span><em>Guarda</em>
          </button>

          <div class="llw-controls">
            <div class="llw-btns">
              <button type="button" id="llw-prev-btn" class="llw-ctrl-btn" aria-label="Brano precedente" title="Brano precedente">
                <svg viewBox="0 0 24 24"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg>
              </button>
              <button type="button" id="llw-pp-btn" class="llw-ctrl-btn is-pp" aria-label="Play o Pausa" title="Play / Pausa">
                <svg class="rw-ico-play" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                <svg class="rw-ico-pause" viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>
              </button>
              <button type="button" id="llw-next-btn" class="llw-ctrl-btn" aria-label="Brano successivo" title="Brano successivo">
                <svg viewBox="0 0 24 24"><path d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg>
              </button>
            </div>
            <div class="llw-seek-wrap">
              <span id="llw-cur" class="llw-time mono-num">0:00</span>
              <input type="range" id="llw-seek" min="0" max="100" value="0" step="0.1" aria-label="Posizione brano in Lobby" />
              <span id="llw-dur" class="llw-time mono-num">--:--</span>
            </div>
          </div>
        </div>
      `;

      const lBody = card.querySelector('#llw-lyrics-body');
      if (lBody) {
        const pauseScroll = () => {
          this._lobbyUserScrolledUntil = performance.now() + 4000;
        };
        lBody.addEventListener('wheel', pauseScroll, { passive: true });
        lBody.addEventListener('touchstart', pauseScroll, { passive: true });
        lBody.addEventListener('pointerdown', pauseScroll, { passive: true });
      }

      const vbtn = card.querySelector('#llw-video-btn');
      vbtn?.addEventListener('click', () => this.toggleVideoPlaylist());
      vbtn?.addEventListener('pointerenter', () => this.video.warm());
      card.querySelector('#llw-style-btn')?.addEventListener('click', () => this.onOpenStudio('lyrics'));
      card.querySelector('#llw-collapse-btn')?.addEventListener('click', () => {
        this.uiCustomizer?.setLyricsCollapsed(true);
      });
      card.querySelector('#llw-hide-btn')?.addEventListener('click', () => {
        this.uiCustomizer?.setLyricsEnabledInLobby(false);
      });
      card.querySelector('#llw-prev-btn')?.addEventListener('click', () => this.stepLobbyTrack(-1));
      card.querySelector('#llw-next-btn')?.addEventListener('click', () => this.stepLobbyTrack(1));
      card.querySelector('#llw-pp-btn')?.addEventListener('click', () => this.toggleLobbyPlayback());

      const lSeek = card.querySelector('#llw-seek');
      lSeek?.addEventListener('input', () => {
        const track = this._getCurrentLobbyTrack();
        if (!track || track.empty || !Number.isFinite(this._media().duration)) return;
        if (track.isVideo) {
          this.video.currentTime = Number(lSeek.value);
          this._updateProgressFill(lSeek);
          this._syncLobbyLyricsAtTime(Number(lSeek.value), true);
          return;
        }
        const minStart = this._getTrimStart(track);
        const target = this._clampSeek(minStart + Number(lSeek.value), track);
        this.lobbyFreePlay = true;
        this.highlightEndAt = 0;
        this._lobbyUserScrolledUntil = 0;
        try {
          this.audio.currentTime = target;
        } catch {}
        this._updateProgressFill(lSeek);
        this._syncLobbyLyricsAtTime(target, true);
      });
    }
    this._lobbyCard = card;

    // Floating collapsed mini-bar anchored to the same side as the lyrics block
    let fl = document.getElementById('lobby-lyrics-floating');
    if (!fl) {
      fl = document.createElement('div');
      fl.id = 'lobby-lyrics-floating';
      fl.className = 'lobby-lyrics-floating sp-lyrics-surface is-right';
      fl.style.display = 'none';
      fl.innerHTML = `
        <div class="sp-lyr-bg" aria-hidden="true">
          <div class="sp-bg-orb sp-bg-orb-1"></div>
          <div class="sp-bg-orb sp-bg-orb-2"></div>
          <div class="sp-bg-orb sp-bg-orb-3"></div>
          <div class="sp-bg-aurora"></div>
          <div class="sp-bg-vinyl"></div>
          <div class="sp-bg-nebula"></div>
          <div class="sp-bg-scrim"></div>
        </div>
        <div class="llf-inner">
          <img id="llf-cover" class="llf-cover" src="./assets/logo.png" alt="" />
          <div class="llf-info">
            <div id="llf-lyric" class="llf-lyric">Five Nights at Calvanico</div>
            <div id="llf-track" class="llf-track">Musica Lobby</div>
          </div>
          <div class="llf-actions">
            <button type="button" id="llf-pp-btn" class="llw-ctrl-btn is-pp is-mini" aria-label="Play o Pausa" title="Play / Pausa">
              <svg class="rw-ico-play" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
              <svg class="rw-ico-pause" viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>
            </button>
            <button type="button" id="llf-video-btn" class="llw-icon-btn" title="${PLAYLIST_NAME}: 5 canzoni con video">🎬</button>
            <button type="button" id="llf-style-btn" class="llw-icon-btn is-accent" title="Personalizza testi">✦</button>
            <button type="button" id="llf-expand-btn" class="llw-icon-btn" title="Espandi quadrante testi">+</button>
          </div>
        </div>
        <div class="llf-prog-track"><i id="llf-prog-fill"></i></div>
      `;
      document.body.appendChild(fl);

      fl.querySelector('#llf-pp-btn')?.addEventListener('click', () => this.toggleLobbyPlayback());
      fl.querySelector('#llf-video-btn')?.addEventListener('click', () => this.toggleVideoPlaylist());
      fl.querySelector('#llf-style-btn')?.addEventListener('click', () => this.onOpenStudio('lyrics'));
      fl.querySelector('#llf-expand-btn')?.addEventListener('click', () => {
        this.uiCustomizer?.setLyricsCollapsed(false);
      });
    }
    this._lobbyFloat = fl;
    this._syncLobbyLyricsWidget();
  }

  _applyLyricsVisualStyle(surfaceEl, track) {
    if (!surfaceEl) return;
    const cfg = this._getLyricsStudioConfig();
    surfaceEl.setAttribute('data-lyrics-bg', cfg.background);
    surfaceEl.setAttribute('data-lyrics-anim', cfg.animation);
    surfaceEl.setAttribute('data-lyrics-size', cfg.fontSize);
    surfaceEl.setAttribute('data-lyrics-align', cfg.align);

    const coverUrl = track && !track.empty ? track.cover : './assets/logo.png';
    const trackColor = track?.color || '#dc2626';
    const orbs = surfaceEl.querySelectorAll('.sp-bg-orb');
    orbs.forEach((orb) => {
      orb.style.backgroundImage = `url("${coverUrl}")`;
    });

    const applyPal = (coverInfo) => {
      const pal = computeLyricsPalette({
        textColorMode: cfg.textColorMode,
        customColor: cfg.customColor,
        bgMode: cfg.background,
        trackColor,
        coverInfo,
      });
      surfaceEl.style.setProperty('--sp-active', pal.activeHex);
      surfaceEl.style.setProperty('--sp-accent', pal.accentHex);
      surfaceEl.style.setProperty('--sp-glow', pal.glowRgba);
      surfaceEl.style.setProperty('--sp-dim', pal.dimColor);
      surfaceEl.style.setProperty('--sp-past', pal.pastColor);
      surfaceEl.style.setProperty('--sp-orb1', pal.orb1Hex);
      surfaceEl.style.setProperty('--sp-orb2', pal.orb2Hex);
      surfaceEl.style.setProperty('--sp-orb3', pal.orb3Hex);
    };

    // Immediate sync paint with track fallback color, then refine once image swatch resolves
    applyPal(null);
    extractCoverColorsAsync(coverUrl, trackColor).then((info) => {
      applyPal(info);
    });
  }

  _applyStudioPreferences() {
    const wallTrack = this._wallTrack() || this._getCurrentLobbyTrack();
    this._applyLyricsVisualStyle(this._q('#rw-lyrics-panel'), wallTrack);
    const lobbyTrack = this._getCurrentLobbyTrack() || PLAYABLE_TRACKS[0];
    this._applyLyricsVisualStyle(this._lobbyCard, lobbyTrack);
    this._applyLyricsVisualStyle(this._lobbyFloat, lobbyTrack);
    this._syncLobbyLyricsWidget();
    // Re-sync indicators immediately when animation style switches
    if (this.isOpen && this.lyricsOpen) {
      this._syncLyricsAtTime(this._media().currentTime || 0, false);
    }
    if (this.lobbyVisible && !this.isOpen) {
      this._syncLobbyLyricsAtTime(this._media().currentTime || 0, false);
    }
  }

  _syncLobbyLyricsWidget() {
    const cfg = this._getLyricsStudioConfig();
    const showAny = this.lobbyVisible && !this.isOpen && cfg.enabledInLobby;
    const isCollapsed = !!cfg.collapsed;

    this._placeVideo();
    this._placeSpotify();
    if (this._lobbyCard) {
      this._lobbyCard.classList.toggle('ui-block-hidden', !cfg.enabledInLobby || isCollapsed);
    }
    if (this._lobbyFloat) {
      this._lobbyFloat.classList.toggle('is-left', cfg.side === 'left');
      this._lobbyFloat.classList.toggle('is-right', cfg.side !== 'left');
      this._lobbyFloat.style.display = showAny && isCollapsed ? 'flex' : 'none';
    }

    const track = this._getCurrentLobbyTrack();
    const displayTrack = track || PLAYABLE_TRACKS[0] || null;
    const modeIsOff = !this.videoActive && this.prefs.mode === 'off';
    const modeIsClassic = !this.videoActive && this.prefs.mode === 'classic';

    if (this._lobbyCard) {
      const spot = this.spotify.isOpen;
      const cov = this._lobbyCard.querySelector('#llw-cover');
      const ttl = this._lobbyCard.querySelector('#llw-title');
      const sub = this._lobbyCard.querySelector('#llw-sub');
      if (cov && displayTrack) cov.src = displayTrack.cover || './assets/logo.png';
      if (ttl) {
        ttl.textContent = spot
          ? 'Spotify'
          : modeIsOff
          ? 'Musica Lobby OFF'
          : modeIsClassic
            ? 'Synth Classico Calvanico'
            : displayTrack?.title || 'Musica Lobby';
      }
      if (sub) {
        sub.textContent = spot
          ? 'Player ufficiale'
          : modeIsOff
          ? 'Premi Play o apri il Muro dei Dischi'
          : modeIsClassic
            ? 'Atmosfera Dark Noir · Strumentale'
            : `${displayTrack?.artist || 'Calvanico'} · Tocca il testo per saltare`;
      }
    }
    if (this._lobbyFloat) {
      const fCov = this._lobbyFloat.querySelector('#llf-cover');
      const fTrk = this._lobbyFloat.querySelector('#llf-track');
      if (fCov && displayTrack) fCov.src = displayTrack.cover || './assets/logo.png';
      if (fTrk) {
        fTrk.textContent = modeIsOff
          ? 'Musica disattivata'
          : modeIsClassic
            ? 'Synth Classico'
            : displayTrack?.title || 'Musica Lobby';
      }
    }

    const renderKey = modeIsOff ? '__off__' : modeIsClassic ? '__classic__' : displayTrack?.id || '__none__';
    if (renderKey !== this._lobbyTrackIdRendered) {
      this._lobbyTrackIdRendered = renderKey;
      this._renderLobbyLyricsForTrack(modeIsOff || modeIsClassic ? null : displayTrack, modeIsOff ? 'off' : modeIsClassic ? 'classic' : 'track');
      this._applyLyricsVisualStyle(this._lobbyCard, displayTrack);
      this._applyLyricsVisualStyle(this._lobbyFloat, displayTrack);
    }
    this._syncLobbyPlayButtons();
    this._updateLobbyProgressUI();
  }

  _renderLobbyLyricsForTrack(track, mode = 'track') {
    const body = this._lobbyCard?.querySelector('#llw-lyrics-body');
    const fLyr = this._lobbyFloat?.querySelector('#llf-lyric');
    this._lobbyActiveLineIdx = -1;
    this._lobbyActiveWordIdx = -1;
    this._lobbyLineEls = [];
    this._lobbyWordEls = [];
    this._lobbyBounceEl = null;
    this._lobbyUnderlineEl = null;
    if (!body) return;
    body.scrollTop = 0;

    if (mode === 'off' || mode === 'classic' || !track) {
      this._lobbyResolvedLyrics = { lines: [], source: 'none', isExactWords: false };
      const msg =
        mode === 'off'
          ? 'La musica lobby è spenta. Premi Play per ascoltare subito una sigla.'
          : 'Synth Classico attivo · Scegli una canzone dal Muro dei Dischi per vedere il testo sincronizzato.';
      body.innerHTML = `
        <div class="llw-empty">
          <p>${escapeHtml(msg)}</p>
          <button type="button" class="llw-empty-cta" id="llw-open-wall-cta">Apri Muro dei Dischi</button>
        </div>
      `;
      body.querySelector('#llw-open-wall-cta')?.addEventListener('click', () => this.open());
      if (fLyr) fLyr.textContent = mode === 'off' ? 'Musica Lobby disattivata' : 'Synth Classico attivo';
      return;
    }

    const resolved = this._getResolvedLyrics(track);
    this._lobbyResolvedLyrics = resolved;

    if (!resolved.lines.length) {
      body.innerHTML = `
        <div class="llw-empty">
          <p>${escapeHtml(track.lyricsEmptyTitle || 'Testo non disponibile per questa traccia.')}</p>
          <button type="button" class="llw-empty-cta" id="llw-open-wall-cta">Apri Muro dei Dischi</button>
        </div>
      `;
      body.querySelector('#llw-open-wall-cta')?.addEventListener('click', () => this.open());
      if (fLyr) fLyr.textContent = track.title;
      return;
    }

    const minStart = this._getTrimStart(track);
    body.innerHTML =
      `<span class="sp-bounce-ball" aria-hidden="true"></span><span class="sp-word-underline" aria-hidden="true"></span>` +
      resolved.lines
        .map((line, lIdx) => {
          const wordsHtml = (line.words || [])
            .map(
              (wd, wIdx) =>
                `<span class="rw-word" data-li="${lIdx}" data-wi="${wIdx}" data-time="${wd.t.toFixed(3)}" title="Salta a ${fmtTime(Math.max(0, wd.t - minStart))}">${escapeHtml(wd.w)}</span>`
            )
            .join(' ');
          return `<div class="rw-sp-line is-future" data-line-idx="${lIdx}" data-dist="3" data-time="${line.start.toFixed(3)}">${wordsHtml}</div>`;
        })
        .join('');

    this._lobbyBounceEl = body.querySelector('.sp-bounce-ball');
    this._lobbyUnderlineEl = body.querySelector('.sp-word-underline');
    this._lobbyLineEls = Array.from(body.querySelectorAll('.rw-sp-line'));
    this._lobbyWordEls = this._lobbyLineEls.map((el) => Array.from(el.querySelectorAll('.rw-word')));

    body.onclick = (e) => {
      const wordEl = e.target.closest('.rw-word');
      if (wordEl) {
        const t = Number(wordEl.getAttribute('data-time'));
        if (Number.isFinite(t)) this._seekLobbyAndPlay(t);
        return;
      }
      const lineEl = e.target.closest('.rw-sp-line');
      if (lineEl) {
        const t = Number(lineEl.getAttribute('data-time'));
        if (Number.isFinite(t)) this._seekLobbyAndPlay(t);
      }
    };

    if (fLyr) fLyr.textContent = resolved.lines[0]?.text || track.title;
    this._syncLobbyLyricsAtTime(this._media().currentTime || 0, true);
  }

  _seekLobbyAndPlay(rawTargetSec) {
    if (this.videoActive) {
      this.video.currentTime = rawTargetSec;
      if (!this.video.playing) this.video.toggle();
      this._syncLobbyLyricsAtTime(rawTargetSec, true);
      return;
    }
    let track = this._getCurrentLobbyTrack();
    if (!track) {
      const first = PLAYABLE_TRACKS[0];
      if (!first) return;
      this.selectTrackForLobby(first.id);
      track = first;
    }
    const minStart = this._getTrimStart(track);
    const target = Math.max(minStart, rawTargetSec);
    this.lobbyFreePlay = true;
    this.lobbyUserPaused = false;
    this.highlightEndAt = 0;
    this._lobbyUserScrolledUntil = 0;

    this._loadTrack(track, target);
    if (this.audio.paused) {
      this.audio.volume = this.muted ? 0 : this.prefs.volume;
      this.audio.play()
        .then(() => {
          this._setVolumeSmooth(this.prefs.volume, 220);
          this._syncLobbyPlayButtons();
          this._syncNavButton();
          this._notifyExternalActive();
        })
        .catch(() => {});
    } else {
      try {
        this.audio.currentTime = this._clampSeek(target, track);
      } catch {}
    }
    this._syncLobbyLyricsAtTime(target, true);
    this._updateLobbyProgressUI();
  }

  toggleLobbyPlayback() {
    if (this.muted) return;
    if (this.videoActive) return void this.video.toggle();
    if (this.spotify.isOpen) return void this.spotify.toggle();
    if (this.prefs.mode === 'off' || this.prefs.mode === 'classic') {
      const track = PLAYABLE_TRACKS.find((t) => t.id === this.prefs.trackId) || PLAYABLE_TRACKS[0];
      if (!track) return;
      this.selectTrackForLobby(track.id);
      this._startLobbyHighlight(false);
      return;
    }
    if (!this.audio.paused) {
      this.lobbyUserPaused = true;
      this._fadeOutAndPause(180);
      this._syncLobbyPlayButtons();
    } else {
      this.lobbyUserPaused = false;
      const track = this._getCurrentLobbyTrack();
      if (!track) return;
      if (this.activeUrl !== track.audioUrl) {
        this._startLobbyHighlight(false);
        return;
      }
      this.audio.play()
        .then(() => {
          this._setVolumeSmooth(this.prefs.volume, 280);
          this._syncLobbyPlayButtons();
          this._syncNavButton();
        })
        .catch(() => {});
    }
  }

  stepLobbyTrack(dir) {
    if (this.videoActive) return void this.video.step(dir);
    if (!PLAYABLE_TRACKS.length) return;
    const cur = this._getCurrentLobbyTrack();
    const curIdx = Math.max(0, PLAYABLE_TRACKS.findIndex((t) => t.id === cur?.id));
    const nextTrack = PLAYABLE_TRACKS[(curIdx + dir + PLAYABLE_TRACKS.length) % PLAYABLE_TRACKS.length];
    if (!nextTrack) return;
    this.prefs.mode = 'track';
    this.prefs.trackId = nextTrack.id;
    this.currentLobbyTrackId = nextTrack.id;
    this.lobbyFreePlay = false;
    this._saveAndNotifyPrefs();
    this._updateSelectionUI();
    this._syncNavButton();
    this._startLobbyHighlight(true);
    this._syncLobbyLyricsWidget();
  }

  _syncLobbyPlayButtons() {
    const isPlaying = this.spotify.isOpen && !this.videoActive
      ? this.spotify.playing
      : !this._media().paused && !this.muted && (this.videoActive || this.prefs.mode === 'track' || this.prefs.mode === 'shuffle');
    this._lobbyCard?.classList.toggle('is-play', isPlaying);
    this._lobbyFloat?.classList.toggle('is-play', isPlaying);
  }

  _updateLobbyProgressUI() {
    if (!this.lobbyVisible || this.isOpen) return;
    const track = this._getCurrentLobbyTrack();
    const lSeek = this._lobbyCard?.querySelector('#llw-seek');
    const lCur = this._lobbyCard?.querySelector('#llw-cur');
    const lDur = this._lobbyCard?.querySelector('#llw-dur');
    const fFill = this._lobbyFloat?.querySelector('#llf-prog-fill');

    if (!track || track.empty || (!this.videoActive && (this.prefs.mode === 'off' || this.prefs.mode === 'classic'))) {
      if (lSeek) {
        lSeek.max = '100';
        lSeek.value = '0';
        this._updateProgressFill(lSeek);
      }
      if (lCur) lCur.textContent = '0:00';
      if (lDur) lDur.textContent = '--:--';
      if (fFill) fFill.style.transform = 'scaleX(0)';
      return;
    }

    const minStart = this._getTrimStart(track);
    const dur = this._media().duration;
    const rawCur = this._media().currentTime || 0;
    const dispCur = Math.max(0, rawCur - minStart);
    if (Number.isFinite(dur) && dur > 0) {
      const dispDur = Math.max(0.1, dur - minStart);
      if (lSeek) {
        lSeek.max = String(dispDur.toFixed(1));
        lSeek.value = String(Math.min(dispDur, dispCur).toFixed(1));
        this._updateProgressFill(lSeek);
      }
      if (lDur) lDur.textContent = fmtTime(dispDur);
      if (fFill) fFill.style.transform = `scaleX(${Math.max(0, Math.min(1, dispCur / dispDur)).toFixed(4)})`;
    } else if (lDur) {
      lDur.textContent = '--:--';
    }
    if (lCur) lCur.textContent = fmtTime(dispCur);
  }

  // -------------------------------------------------------
  // RECORD WALL LYRICS RENDERING
  // -------------------------------------------------------
  _renderLyricsForTrack(track) {
    const btn = this._q('#rw-lyrics-btn');
    const playerMic = this._q('#rw-player-lyrics-btn');
    const body = this._q('#rw-lyrics-body');
    const badge = this._q('#rw-lyrics-badge');
    const resetBtn = this._q('#rw-lrc-reset-btn');
    const playerSub = this._q('#rw-player-sub');
    const isPlayable = Boolean(track && !track.empty);
    const resolved = this._getResolvedLyrics(track);
    this._resolvedLyrics = resolved;
    this.activeLyricIdx = -1;
    this.activeWordIdx = -1;
    this._lyricLineEls = [];
    this._lyricWordEls = [];
    this._wallBounceEl = null;
    this._wallUnderlineEl = null;

    if (btn) btn.style.display = isPlayable ? 'inline-flex' : 'none';
    if (playerMic) playerMic.disabled = !isPlayable;
    if (resetBtn) resetBtn.style.display = this.customLrcMap?.[track?.id] ? 'inline-flex' : 'none';

    if (badge) {
      if (resolved.source === 'lrc') {
        badge.textContent = resolved.isExactWords ? 'Sincronizzato LRC · Parola' : 'Sincronizzato LRC';
        badge.classList.add('is-exact');
      } else if (resolved.source === 'estimated') {
        badge.textContent = 'Sincronizzazione stimata';
        badge.classList.remove('is-exact');
      } else {
        badge.textContent = track?.lyricsEmptyTitle === 'Traccia strumentale' ? 'Strumentale' : 'Nessun testo';
        badge.classList.remove('is-exact');
      }
    }

    if (playerSub && isPlayable) {
      playerSub.textContent =
        resolved.source === 'lrc'
          ? 'Ascolto completo · Sincronizzato LRC'
          : resolved.source === 'estimated'
            ? 'Ascolto completo · Sincronizzazione stimata'
            : track.lyricsEmptyTitle === 'Traccia strumentale'
              ? 'Ascolto completo · Strumentale'
              : 'Ascolto completo';
    }

    if (!body) return;
    body.scrollTop = 0;

    if (!isPlayable || !resolved.lines.length) {
      const title = track?.lyricsEmptyTitle || 'Testo non disponibile';
      const sub = track?.lyricsEmptySub || 'Carica un file .lrc per sincronizzare il testo parola per parola.';
      const isInst = title === 'Traccia strumentale';
      body.innerHTML = `
        <div class="rw-lyrics-empty">
          <div class="rw-lyrics-empty-ico" aria-hidden="true">${isInst ? '♫' : '♪'}</div>
          <h3>${escapeHtml(title)}</h3>
          <p>${escapeHtml(sub)}</p>
          ${isPlayable && !isInst ? '<button type="button" class="rw-empty-lrc-cta" id="rw-empty-lrc-cta">Carica file .lrc</button>' : ''}
        </div>
      `;
      this._q('#rw-empty-lrc-cta')?.addEventListener('click', () => this._q('#rw-lrc-input')?.click());
      return;
    }

    const minStart = this._getTrimStart(track);
    body.innerHTML =
      `<span class="sp-bounce-ball" aria-hidden="true"></span><span class="sp-word-underline" aria-hidden="true"></span>` +
      resolved.lines
        .map((line, lIdx) => {
          const wordsHtml = (line.words || [])
            .map(
              (wd, wIdx) =>
                `<span class="rw-word" data-li="${lIdx}" data-wi="${wIdx}" data-time="${wd.t.toFixed(3)}" title="Salta a ${fmtTime(Math.max(0, wd.t - minStart))}">${escapeHtml(wd.w)}</span>`
            )
            .join(' ');
          return `<div class="rw-sp-line is-future" data-line-idx="${lIdx}" data-dist="3" data-time="${line.start.toFixed(3)}">${wordsHtml}</div>`;
        })
        .join('');

    this._wallBounceEl = body.querySelector('.sp-bounce-ball');
    this._wallUnderlineEl = body.querySelector('.sp-word-underline');
    this._lyricLineEls = Array.from(body.querySelectorAll('.rw-sp-line'));
    this._lyricWordEls = this._lyricLineEls.map((el) => Array.from(el.querySelectorAll('.rw-word')));

    body.onclick = (e) => {
      const wordEl = e.target.closest('.rw-word');
      if (wordEl) {
        const t = Number(wordEl.getAttribute('data-time'));
        if (Number.isFinite(t)) this._seekAndPlay(t);
        return;
      }
      const lineEl = e.target.closest('.rw-sp-line');
      if (lineEl) {
        const t = Number(lineEl.getAttribute('data-time'));
        if (Number.isFinite(t)) this._seekAndPlay(t);
      }
    };

    this._syncLyricsAtTime(this._media().currentTime || 0, true);
  }

  _setLyricsOpen(open) {
    const rec = this._wallTrack();
    const isPlayable = Boolean(rec && !rec.empty);
    this.lyricsOpen = Boolean(open && isPlayable);
    const panel = this._q('#rw-lyrics-panel');
    const btn = this._q('#rw-lyrics-btn');
    const playerMic = this._q('#rw-player-lyrics-btn');
    if (panel) panel.style.display = this.lyricsOpen ? 'flex' : 'none';
    if (btn) btn.classList.toggle('is-active', this.lyricsOpen);
    if (playerMic) playerMic.classList.toggle('is-active', this.lyricsOpen);
    this.room?.classList.toggle('has-lyrics', this.lyricsOpen);
    if (this.lyricsOpen) {
      this._userScrolledUntil = 0;
      this._applyLyricsVisualStyle(panel, rec);
      this._syncLyricsAtTime(this._media().currentTime || 0, true);
      if (this.wallPlaying) this._startLiveLoop();
    }
  }

  // -------------------------------------------------------
  // UNIFIED 60FPS LIVE LOOP (EQ + --rw-bass + Wall & Lobby Lyrics)
  // -------------------------------------------------------
  _startLiveLoop() {
    if (this._liveRafId) return;
    const tick = () => {
      const wallActive = this.isOpen && this.wallPlaying;
      const lobbyActive = this.lobbyVisible && !this.isOpen && !this._media().paused;
      if (!wallActive && !lobbyActive) {
        this._liveRafId = 0;
        this._applyEqAndBassVisuals();
        return;
      }

      this._applyEqAndBassVisuals();
      const rawCur = this._media().currentTime || 0;

      if (wallActive) {
        const rec = this._wallTrack();
        if (rec && !rec.empty) {
          const seek = this._q('#rw-seek');
          const dur = this._media().duration;
          if (seek && Number.isFinite(dur) && dur > 0) {
            const minStart = this._getTrimStart(rec);
            const dispCur = Math.max(0, rawCur - minStart);
            const dispDur = Math.max(0, dur - minStart);
            seek.value = String(Math.min(dispDur, dispCur).toFixed(1));
            this._updateProgressFill(seek);
          }
          if (this.lyricsOpen) {
            this._syncLyricsAtTime(rawCur, false);
          }
        }
      } else if (lobbyActive) {
        const cfg = this._getLyricsStudioConfig();
        if (cfg.enabledInLobby || this.videoActive) {
          this._updateLobbyProgressUI();
          this._syncLobbyLyricsAtTime(rawCur, false);
        }
      }

      this._liveRafId = requestAnimationFrame(tick);
    };
    this._liveRafId = requestAnimationFrame(tick);
  }

  _stopLiveLoop() {
    if (this._liveRafId) {
      cancelAnimationFrame(this._liveRafId);
      this._liveRafId = 0;
    }
    this._applyEqAndBassVisuals();
  }

  _positionWordMarkers(body, activeWordEl, bounceEl, underlineEl, wordChanged) {
    if (!body || !activeWordEl) {
      if (bounceEl) bounceEl.classList.remove('is-visible');
      if (underlineEl) underlineEl.classList.remove('is-visible');
      return;
    }
    const left = activeWordEl.offsetLeft;
    const top = activeWordEl.offsetTop;
    const w = activeWordEl.offsetWidth;
    const h = activeWordEl.offsetHeight;

    if (bounceEl) {
      bounceEl.style.left = `${(left + w * 0.5).toFixed(1)}px`;
      bounceEl.style.top = `${Math.max(2, top - 9).toFixed(1)}px`;
      bounceEl.classList.add('is-visible');
      if (wordChanged) {
        bounceEl.classList.remove('is-hopping');
        // Force reflow so parabolic hop replays cleanly on every new word
        void bounceEl.offsetWidth;
        bounceEl.classList.add('is-hopping');
      }
    }
    if (underlineEl) {
      underlineEl.style.left = `${left.toFixed(1)}px`;
      underlineEl.style.top = `${(top + h + 1).toFixed(1)}px`;
      underlineEl.style.width = `${Math.max(10, w).toFixed(1)}px`;
      underlineEl.classList.add('is-visible');
    }
  }

  _syncLyricsEngine({
    lines,
    lineEls,
    wordEls,
    body,
    bounceEl,
    underlineEl,
    prevLineIdx,
    prevWordIdx,
    userScrolledUntil,
    curSec,
    forceScroll,
    scrollRatio = 0.38,
  }) {
    let lineIdx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (curSec >= lines[i].start) lineIdx = i;
      else break;
    }

    const lineChanged = lineIdx !== prevLineIdx;
    let nextWordIdx = prevWordIdx;

    if (lineChanged || forceScroll) {
      nextWordIdx = -1;
      lineEls.forEach((el, i) => {
        const dist = lineIdx >= 0 ? Math.min(3, Math.abs(i - lineIdx)) : 3;
        el.setAttribute('data-dist', String(dist));
        el.classList.toggle('is-past', lineIdx >= 0 && i < lineIdx);
        el.classList.toggle('is-current', i === lineIdx);
        el.classList.toggle('is-future', i > lineIdx);
        if (i !== lineIdx && (i === prevLineIdx || forceScroll)) {
          const wEls = wordEls[i] || [];
          const pastLine = lineIdx >= 0 && i < lineIdx;
          for (let k = 0; k < wEls.length; k++) {
            wEls[k].classList.toggle('is-sung', pastLine);
            wEls[k].classList.remove('is-active-word');
            wEls[k].style.setProperty('--w-prog', pastLine ? '100%' : '0%');
          }
        }
      });

      if (lineIdx >= 0 && (forceScroll || performance.now() > userScrolledUntil) && body) {
        const activeEl = lineEls[lineIdx];
        if (activeEl) {
          const targetTop = Math.max(0, activeEl.offsetTop - body.clientHeight * scrollRatio + activeEl.offsetHeight * 0.5);
          body.scrollTo({ top: targetTop, behavior: forceScroll ? 'auto' : 'smooth' });
        }
      }
    }

    let activeWordEl = null;
    if (lineIdx >= 0) {
      const lineObj = lines[lineIdx];
      const lineWords = lineObj.words || [];
      const wEls = wordEls[lineIdx] || [];
      let activeWi = -1;
      for (let w = 0; w < lineWords.length; w++) {
        if (curSec >= lineWords[w].t) activeWi = w;
        else break;
      }
      const wordChanged = lineChanged || activeWi !== nextWordIdx;
      if (wordChanged) {
        nextWordIdx = activeWi;
        for (let w = 0; w < wEls.length; w++) {
          wEls[w].classList.toggle('is-sung', w < activeWi);
          wEls[w].classList.toggle('is-active-word', w === activeWi);
          if (w < activeWi) wEls[w].style.setProperty('--w-prog', '100%');
          else if (w > activeWi) wEls[w].style.setProperty('--w-prog', '0%');
        }
      }
      if (activeWi >= 0 && wEls[activeWi]) {
        activeWordEl = wEls[activeWi];
        const wStart = lineWords[activeWi].t;
        const wEnd =
          activeWi + 1 < lineWords.length
            ? lineWords[activeWi + 1].t
            : Math.max(wStart + 0.32, lineObj.end || wStart + 0.55);
        const span = Math.max(0.12, wEnd - wStart);
        const pct = Math.max(0, Math.min(100, ((curSec - wStart) / span) * 100));
        activeWordEl.style.setProperty('--w-prog', `${pct.toFixed(1)}%`);
        this._positionWordMarkers(body, activeWordEl, bounceEl, underlineEl, wordChanged);
      } else {
        this._positionWordMarkers(body, null, bounceEl, underlineEl, false);
      }
    } else {
      this._positionWordMarkers(body, null, bounceEl, underlineEl, false);
    }

    return { lineIdx, wordIdx: nextWordIdx, activeText: lineIdx >= 0 ? lines[lineIdx].text : '' };
  }

  _syncLyricsAtTime(curSec, forceScroll = false) {
    if (!this.lyricsOpen || !this._lyricLineEls.length) return;
    const lines = this._resolvedLyrics?.lines || [];
    if (!lines.length) return;
    const res = this._syncLyricsEngine({
      lines,
      lineEls: this._lyricLineEls,
      wordEls: this._lyricWordEls,
      body: this._q('#rw-lyrics-body'),
      bounceEl: this._wallBounceEl,
      underlineEl: this._wallUnderlineEl,
      prevLineIdx: this.activeLyricIdx,
      prevWordIdx: this.activeWordIdx,
      userScrolledUntil: this._userScrolledUntil,
      curSec,
      forceScroll,
      scrollRatio: 0.38,
    });
    this.activeLyricIdx = res.lineIdx;
    this.activeWordIdx = res.wordIdx;
  }

  _syncLobbyLyricsAtTime(curSec, forceScroll = false) {
    const lines = this._lobbyResolvedLyrics?.lines || [];
    if (!lines.length || !this._lobbyLineEls.length) return;
    const cfg = this._getLyricsStudioConfig();
    if (!cfg.enabledInLobby && !this.videoActive) return;

    const body = this._lobbyCard?.querySelector('#llw-lyrics-body');
    const res = this._syncLyricsEngine({
      lines,
      lineEls: this._lobbyLineEls,
      wordEls: this._lobbyWordEls,
      body: cfg.collapsed ? null : body,
      bounceEl: cfg.collapsed ? null : this._lobbyBounceEl,
      underlineEl: cfg.collapsed ? null : this._lobbyUnderlineEl,
      prevLineIdx: this._lobbyActiveLineIdx,
      prevWordIdx: this._lobbyActiveWordIdx,
      userScrolledUntil: this._lobbyUserScrolledUntil,
      curSec,
      forceScroll,
      scrollRatio: 0.36,
    });
    this._lobbyActiveLineIdx = res.lineIdx;
    this._lobbyActiveWordIdx = res.wordIdx;

    if (this.videoActive) this.video.setLine(res.activeText || '');
    if (res.activeText) {
      const fLyr = this._lobbyFloat?.querySelector('#llf-lyric');
      if (fLyr && fLyr.textContent !== res.activeText) {
        fLyr.textContent = res.activeText;
      }
    }
  }

  _updateErrorBanner() {
    const el = this._q('#rw-error-banner');
    if (!el) return;
    const cur = RECORD_TRACKS[this.openIdx] || this._getCurrentLobbyTrack();
    // a failed record must not leave its error on the Spotify or video discs
    const show = this.audioError && !cur?.isSpotifyHub && !cur?.isVideo;
    el.style.display = show ? 'block' : 'none';
    if (!show) return;
    const txt = this._q('#rw-error-text');
    const fb = this._q('#rw-ext-fallback');
    if (cur?.pageUrl) {
      if (txt) txt.textContent = 'Impossibile caricare lo stream audio esterno.';
      if (fb) {
        fb.href = cur.pageUrl;
        fb.style.display = 'inline';
      }
    } else {
      if (txt) txt.textContent = 'Impossibile riprodurre questo file audio.';
      if (fb) fb.style.display = 'none';
    }
  }

  _updateUnlockHint() {
    const el = this._q('#rw-unlock-hint');
    if (!el) return;
    el.style.display = this.needsUnlock && !this.isOpen ? 'block' : 'none';
  }

  _showWallToast(text) {
    const el = this._q('#rw-toast');
    if (!el) return;
    el.textContent = text;
    el.classList.add('on');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove('on'), 2600);
  }

  _syncNavButton() {
    const btn = document.getElementById('open-record-wall-btn');
    if (!btn) return;
    const playingNow =
      !this.muted &&
      !this.audioError &&
      ((this.prefs.mode === 'track' || this.prefs.mode === 'shuffle') &&
        this.lobbyVisible &&
        !this.audio.paused) || this.video.playing || this.spotify.playing;
    btn.classList.toggle('is-playing', playingNow);
    const label = btn.querySelector('.nav-music-lbl');
    if (label) {
      if (this.prefs.mode === 'off' || this.muted) label.textContent = 'Musica OFF';
      else if (this.prefs.mode === 'shuffle') label.textContent = 'Casuale';
      else if (this.prefs.mode === 'classic') label.textContent = 'Synth';
      else label.textContent = 'Musica';
    }
  }

  // =======================================================
  // SPOTIFY OAUTH & LIBRARY STUDIO
  // =======================================================
  openSpotifyAlbum() {
    const idx = RECORD_TRACKS.findIndex((t) => t.isSpotifyHub);
    if (idx < 0) return;
    if (!this.isOpen) this.open();
    if (this.openIdx !== idx) this.pullRecord(idx, false);
    else this.refreshSpotifyStatus(true);
  }

  getSpotifyPrefs() {
    return { ...this.spotifyPrefs };
  }

  applySpotifyPrefs(p) {
    if (!p || typeof p !== 'object') return;
    this.spotifyPrefs = {
      lastPlaylistId: typeof p.lastPlaylistId === 'string' && p.lastPlaylistId ? p.lastPlaylistId.slice(0, 80) : '__liked__',
      lastPlaylistName: typeof p.lastPlaylistName === 'string' && p.lastPlaylistName ? p.lastPlaylistName.slice(0, 80) : 'Brani che ti piacciono',
      shuffle: Boolean(p.shuffle),
    };
    this.spotifyState.activePlaylistId = this.spotifyPrefs.lastPlaylistId;
    saveSpotifyPrefs(this.spotifyPrefs);
    this._renderSpotifyPanel();
  }

  _saveSpotifyPrefs() {
    saveSpotifyPrefs(this.spotifyPrefs);
    try {
      this.onSpotifyPrefsChange({ ...this.spotifyPrefs });
    } catch {}
  }

  _loadPkceSession() {
    try {
      const raw = sessionStorage.getItem(SPOTIFY_PKCE_SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.accessToken === 'string' && parsed.accessToken) return parsed;
    } catch {}
    return null;
  }

  _savePkceSession(sess) {
    try {
      if (sess) sessionStorage.setItem(SPOTIFY_PKCE_SESSION_KEY, JSON.stringify(sess));
      else sessionStorage.removeItem(SPOTIFY_PKCE_SESSION_KEY);
    } catch {}
  }

  async _resolveSpotifyClientId() {
    if (this._spotifyClientId) return this._spotifyClientId;
    try {
      const own = localStorage.getItem(SPOTIFY_CLIENT_KEY);
      if (own) return (this._spotifyClientId = own);
    } catch {}
    try {
      const res = await fetch('./spotify-config.json', { cache: 'no-store' });
      if (res.ok) {
        const cfg = await res.json();
        const cid = String(cfg?.clientId || '').trim();
        if (cid) {
          this._spotifyClientId = cid;
          return cid;
        }
      }
    } catch {}
    return '';
  }

  async _exchangeSpotifyPkceCode(code, state) {
    let pending = this._pkcePending;
    if (!pending) {
      try {
        const raw = sessionStorage.getItem(SPOTIFY_PKCE_PENDING_KEY);
        if (raw) pending = JSON.parse(raw);
      } catch {}
    }
    this._pkcePending = null;
    try {
      sessionStorage.removeItem(SPOTIFY_PKCE_PENDING_KEY);
    } catch {}
    if (!pending || !pending.state || pending.state !== state || !pending.codeVerifier) {
      throw new Error('Stato OAuth Spotify non valido o scaduto. Riprova.');
    }
    if (Date.now() - (pending.ts || 0) > 10 * 60 * 1000) {
      throw new Error('Sessione autorizzazione Spotify scaduta. Riprova.');
    }
    const clientId = pending.clientId || (await this._resolveSpotifyClientId());
    if (!clientId) throw new Error('Spotify Client ID mancante.');

    const body = new URLSearchParams({
      client_id: clientId,
      grant_type: 'authorization_code',
      code,
      redirect_uri: pending.redirectUri || getSpotifyPkceRedirectUri(),
      code_verifier: pending.codeVerifier,
    });
    const res = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.access_token) {
      throw new Error(data?.error_description || data?.error || 'Scambio token Spotify fallito.');
    }
    const expiresAt = Date.now() + (Number(data.expires_in) || 3600) * 1000;
    let user = null;
    try {
      const meRes = await fetch('https://api.spotify.com/v1/me', {
        headers: { Authorization: `Bearer ${data.access_token}` },
      });
      if (meRes.ok) {
        const me = await meRes.json();
        user = {
          id: me?.id || '',
          displayName: me?.display_name || me?.id || 'Utente Spotify',
          product: me?.product || 'free',
        };
      }
    } catch {}
    const sess = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || '',
      expiresAt,
      user,
    };
    this._savePkceSession(sess);
    return sess;
  }

  async _getValidSpotifyToken() {
    let sess = this._loadPkceSession();
    if (!sess) return null;
    if (Date.now() < (sess.expiresAt || 0) - 60000) {
      return sess.accessToken;
    }
    const clientId = await this._resolveSpotifyClientId();
    if (!sess.refreshToken || !clientId) {
      this._savePkceSession(null);
      return null;
    }
    try {
      const res = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: sess.refreshToken,
          client_id: clientId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.access_token) {
        this._savePkceSession(null);
        return null;
      }
      sess = {
        ...sess,
        accessToken: data.access_token,
        refreshToken: data.refresh_token || sess.refreshToken,
        expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
      };
      this._savePkceSession(sess);
      return sess.accessToken;
    } catch {
      return null;
    }
  }

  async _consumePendingRedirectCallbackIfAny() {
    try {
      const raw = localStorage.getItem(SPOTIFY_PKCE_CALLBACK_KEY) || sessionStorage.getItem(SPOTIFY_PKCE_CALLBACK_KEY);
      if (!raw) return false;
      localStorage.removeItem(SPOTIFY_PKCE_CALLBACK_KEY);
      sessionStorage.removeItem(SPOTIFY_PKCE_CALLBACK_KEY);
      const cb = JSON.parse(raw);
      if (!cb || Date.now() - (cb.ts || 0) > 5 * 60 * 1000) return false;
      if (cb.type === 'SPOTIFY_PKCE_CODE' && cb.code && cb.state) {
        await this._exchangeSpotifyPkceCode(cb.code, cb.state);
        return true;
      }
      if (cb.type === 'SPOTIFY_AUTH_ERROR' && cb.error) {
        this.spotifyState.error = `Spotify: ${cb.error}`;
      }
    } catch (err) {
      this.spotifyState.error = err?.message || 'Errore completamento login Spotify.';
    }
    return false;
  }

  async refreshSpotifyStatus(loadPlaylistsIfConnected = false) {
    this._bindSpotifyPanelButtons();
    await this._consumePendingRedirectCallbackIfAny();
    const clientId = await this._resolveSpotifyClientId();
    const callbackUrl = getSpotifyPkceRedirectUri();
    this.spotifyState.checked = true;
    this.spotifyState.configured = Boolean(clientId);
    this.spotifyState.callbackUrl = callbackUrl;

    const token = await this._getValidSpotifyToken();
    const sess = this._loadPkceSession();
    if (token && sess) {
      this.spotifyState.connected = true;
      this.spotifyState.user = sess.user || { displayName: 'Utente Spotify' };
      this.spotifyState.error = '';
      this._renderSpotifyPanel();
      this._syncRadioDrawerUI();
      if (loadPlaylistsIfConnected && this.spotifyState.playlists.length === 0) {
        await this.loadSpotifyPlaylists();
      }
    } else {
      this.spotifyState.connected = false;
      this.spotifyState.user = null;
      if (!clientId && !this.spotifyState.error) {
        this.spotifyState.error = '';
      }
      this._renderSpotifyPanel();
      this._syncRadioDrawerUI();
    }
  }

  _bindSpotifyPanelButtons() {
    if (this._spPanelBound) return;
    const connectBtn = this._q('#rw-sp-connect-btn');
    const logoutBtn = this._q('#rw-sp-logout-btn');
    const shufBtn = this._q('#rw-sp-shuffle-btn');
    if (!connectBtn) return;
    this._spPanelBound = true;
    connectBtn.addEventListener('click', () => this.connectSpotify());
    logoutBtn?.addEventListener('click', () => this.disconnectSpotify());
    shufBtn?.addEventListener('click', () => {
      this.spotifyPrefs.shuffle = !this.spotifyPrefs.shuffle;
      this._saveSpotifyPrefs();
      this._renderSpotifyPanel();
    });
  }

  async connectSpotify() {
    this.spotifyState.error = '';
    // the window must open inside the click, before any await, or Safari and Chrome block it
    let popup = this._spotifyClientId ? window.open('', 'fnc_spotify_oauth', 'width=520,height=700') : null;
    try {
      const clientId = await this._resolveSpotifyClientId();
      const redirectUri = getSpotifyPkceRedirectUri();
      this.spotifyState.callbackUrl = redirectUri;
      if (!clientId) {
        this.spotifyState.configured = false;
        this._spAccOpen = true;
        this._renderSpotifyPanel();
        this._showWallToast('Per il login serve un Client ID: segui i passaggi qui sotto.');
        return;
      }

      const state = spRandomToken(24);
      const codeVerifier = spRandomToken(48);
      const codeChallenge = await spSha256Challenge(codeVerifier);
      const pending = { state, codeVerifier, redirectUri, clientId, ts: Date.now() };
      this._pkcePending = pending;
      try {
        sessionStorage.setItem(SPOTIFY_PKCE_PENDING_KEY, JSON.stringify(pending));
      } catch {}

      const params = new URLSearchParams({
        response_type: 'code',
        client_id: clientId,
        scope: SPOTIFY_SCOPES,
        redirect_uri: redirectUri,
        state,
        code_challenge_method: 'S256',
        code_challenge: codeChallenge,
        show_dialog: 'true',
      });
      const authUrl = `https://accounts.spotify.com/authorize?${params.toString()}`;
      if (popup && !popup.closed) popup.location.href = authUrl;
      else popup = window.open(authUrl, 'fnc_spotify_oauth', 'width=520,height=700');
      if (!popup) {
        // no popups here (installed app, iPhone): log in inside this page and come back
        window.location.href = authUrl;
        return;
      }
      if (this._spotifyMsgListener) {
        window.removeEventListener('message', this._spotifyMsgListener);
      }
      let settled = false;
      let exchanging = false; // the popup closes while the token is still being exchanged
      const handle = async (data) => {
        if (settled || exchanging) return;
        if (data?.type === 'SPOTIFY_PKCE_CODE' && data.code && data.state) {
          exchanging = true;
          try {
            await this._exchangeSpotifyPkceCode(data.code, data.state);
            await finish(true);
          } catch (err) {
            await finish(false, err?.message || 'Accesso a Spotify non riuscito. Riprova.');
          }
        } else if (data?.type === 'SPOTIFY_AUTH_ERROR') {
          await finish(false, data.error === 'access_denied' ? 'Accesso a Spotify annullato.' : `Spotify: ${data.error || 'errore'}`);
        }
      };
      const readStored = () => {
        try {
          const raw = localStorage.getItem(SPOTIFY_PKCE_CALLBACK_KEY);
          if (!raw) return null;
          localStorage.removeItem(SPOTIFY_PKCE_CALLBACK_KEY);
          return JSON.parse(raw);
        } catch {
          return null;
        }
      };
      const finish = async (ok, errText = '') => {
        if (settled) return;
        settled = true;
        if (this._spotifyMsgListener) {
          window.removeEventListener('message', this._spotifyMsgListener);
          this._spotifyMsgListener = null;
        }
        clearInterval(pollTimer);
        if (ok) {
          await this.refreshSpotifyStatus(true);
          this._showWallToast('Spotify connesso! Caricamento playlist...');
        } else if (errText) {
          this.spotifyState.error = errText;
          this._renderSpotifyPanel();
          this._showWallToast(errText);
        }
      };

      this._spotifyMsgListener = (ev) => {
        if (ev.origin !== window.location.origin) return;
        if (ev.source !== popup) return;
        try {
          localStorage.removeItem(SPOTIFY_PKCE_CALLBACK_KEY);
        } catch {}
        handle(ev.data);
      };
      window.addEventListener('message', this._spotifyMsgListener);
      let closedFor = 0;
      const pollTimer = setInterval(() => {
        const stored = readStored();
        if (stored) {
          handle(stored);
          return;
        }
        if (exchanging || !popup.closed) return;
        // give the last message time to arrive before deciding the window was just closed
        if (++closedFor > 4) finish(false, 'Finestra di Spotify chiusa prima di finire.');
      }, 500);
      setTimeout(() => finish(false, 'Accesso a Spotify scaduto. Riprova.'), 5 * 60 * 1000);
    } catch {
      popup?.close?.();
      this._showWallToast('Errore avvio connessione Spotify.');
    }
  }

  async disconnectSpotify() {
    this._savePkceSession(null);
    this._pkcePending = null;
    try {
      sessionStorage.removeItem(SPOTIFY_PKCE_PENDING_KEY);
      sessionStorage.removeItem(SPOTIFY_PKCE_CALLBACK_KEY);
      localStorage.removeItem(SPOTIFY_PKCE_CALLBACK_KEY);
    } catch {}
    this.spotifyState.connected = false;
    this.spotifyState.user = null;
    this.spotifyState.playlists = [];
    this.spotifyState.tracks = [];
    this.spotifyState.activeTrack = null;
    this._renderSpotifyPanel();
    this._syncRadioDrawerUI();
    this._showWallToast('Account Spotify disconnesso.');
  }

  async loadSpotifyPlaylists() {
    const token = await this._getValidSpotifyToken();
    if (!token) {
      this.spotifyState.connected = false;
      this._renderSpotifyPanel();
      return;
    }
    this.spotifyState.loading = true;
    this.spotifyState.error = '';
    this._renderSpotifyPanel();
    try {
      const res = await fetch('https://api.spotify.com/v1/me/playlists?limit=30', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        await this.disconnectSpotify();
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const items = Array.isArray(data?.items) ? data.items : [];
      const playlists = [
        { id: '__liked__', name: 'Brani che ti piacciono', trackCount: null, cover: null, isLiked: true },
        ...items
          .filter((p) => p && p.id)
          .map((p) => ({
            id: String(p.id),
            name: String(p.name || 'Playlist').slice(0, 80),
            trackCount: Number(p.tracks?.total ?? p.items?.total) || 0,
            cover: p.images?.[0]?.url || null,
            isLiked: false,
          })),
      ];
      this.spotifyState.playlists = playlists;
      const preferred =
        playlists.find((p) => p.id === this.spotifyPrefs.lastPlaylistId) || playlists[0];
      if (preferred) {
        await this.loadSpotifyPlaylistTracks(preferred.id, preferred.name);
      }
    } catch {
      this.spotifyState.error = 'Impossibile leggere le playlist Spotify.';
    }
    this.spotifyState.loading = false;
    this._renderSpotifyPanel();
  }

  async loadSpotifyPlaylistTracks(playlistId, playlistName = '') {
    const token = await this._getValidSpotifyToken();
    if (!token) {
      this.spotifyState.connected = false;
      this._renderSpotifyPanel();
      return;
    }
    this.spotifyState.activePlaylistId = playlistId;
    this.spotifyPrefs.lastPlaylistId = playlistId;
    if (playlistName) this.spotifyPrefs.lastPlaylistName = playlistName;
    this._saveSpotifyPrefs();
    this.spotifyState.loading = true;
    this.spotifyState.error = '';
    this._renderSpotifyPanel();
    try {
      const apiUrl =
        playlistId === '__liked__'
          ? 'https://api.spotify.com/v1/me/tracks?limit=40'
          : `https://api.spotify.com/v1/playlists/${encodeURIComponent(playlistId)}/tracks?limit=40`;
      const opt = { headers: { Authorization: `Bearer ${token}` } };
      let res = await fetch(apiUrl, opt);
      // newer Spotify apps expose the same list as /items
      if (!res.ok && res.status !== 401 && playlistId !== '__liked__') res = await fetch(apiUrl.replace('/tracks?', '/items?'), opt);
      if (res.status === 401) {
        await this.disconnectSpotify();
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const rawItems = Array.isArray(data?.items) ? data.items : [];
      this.spotifyState.tracks = rawItems
        .map((it) => it?.track || it?.item)
        .filter((t) => t && t.id && t.name)
        .map((t) => ({
          id: String(t.id),
          title: String(t.name).slice(0, 90),
          artist: Array.isArray(t.artists)
            ? t.artists.map((a) => a?.name).filter(Boolean).join(', ').slice(0, 90)
            : 'Spotify',
          cover: t.album?.images?.[1]?.url || t.album?.images?.[0]?.url || null,
          durationMs: Number(t.duration_ms) || 0,
          previewUrl: typeof t.preview_url === 'string' && t.preview_url.startsWith('https://') ? t.preview_url : null,
          externalUrl: typeof t.external_urls?.spotify === 'string' ? t.external_urls.spotify : null,
          uri: typeof t.uri === 'string' ? t.uri : null,
        }));
    } catch {
      this.spotifyState.error = 'Impossibile caricare i brani della playlist.';
    }
    this.spotifyState.loading = false;
    this._renderSpotifyPanel();
  }

  // Everything plays in Spotify's own embedded player: whole songs when the browser is
  // logged in to Spotify, 30-second previews otherwise. No key and no login needed here.
  playSpotifyTrack(track) {
    if (!track) return;
    this.spotifyState.activeTrack = track;
    this._renderSpotifyPanel();
    this._openSpotifyEmbed({ type: 'track', id: track.id });
  }

  playSpotifyLink(text) {
    const link = parseSpotifyLink(text);
    if (!link) {
      this._showWallToast('Link non valido: copia il link di una canzone, playlist o album da Spotify.');
      return false;
    }
    try {
      localStorage.setItem(SPOTIFY_LINK_KEY, `spotify:${link.type}:${link.id}`);
      window.dispatchEvent(new Event('fnac-prefs-changed'));
    } catch {}
    this._openSpotifyEmbed(link);
    this._syncRadioDrawerUI();
    return true;
  }

  _openSpotifyEmbed(link) {
    this.video.close();
    this.stopWallPlayback();
    this._stopRecordNow();
    this.spotify.open(link);
    this._placeSpotify();
  }

  // Same player inside the radio drawer: it keeps playing while you play
  toggleRadioSpotifyEmbed(text = '') {
    this.radioEmbedError = false;
    if (this.spotify.isOpen && !text) {
      this.spotify.close();
      if (this.lobbyVisible && this._shouldPlayLobbyTrack()) this._startLobbyHighlight(true);
      else this._applyRadioStateForCurrentScreen();
      return;
    }
    const link = text ? parseSpotifyLink(text) : loadSpotifyLink();
    if (!link) {
      this.radioEmbedError = true;
      this._syncRadioDrawerUI();
      return;
    }
    try {
      localStorage.setItem(SPOTIFY_LINK_KEY, `spotify:${link.type}:${link.id}`);
      window.dispatchEvent(new Event('fnac-prefs-changed'));
    } catch {}
    this._openSpotifyEmbed(link);
  }

  _renderSpotifyPanel() {
    const lbl = this._q('#rw-sp-status-lbl');
    const connectBtn = this._q('#rw-sp-connect-btn');
    const logoutBtn = this._q('#rw-sp-logout-btn');
    const shufBtn = this._q('#rw-sp-shuffle-btn');
    const emptyEl = this._q('#rw-sp-empty');
    const browserEl = this._q('#rw-sp-browser');
    const plEl = this._q('#rw-sp-playlists');
    const trEl = this._q('#rw-sp-tracks');
    if (!lbl || !emptyEl || !browserEl) return;

    shufBtn?.classList.toggle('is-active', !!this.spotifyPrefs.shuffle);
    if (this.spotifyState.connected) {
      lbl.textContent = `Spotify · ${this.spotifyState.user?.displayName || 'Connesso'}`;
      if (connectBtn) connectBtn.style.display = 'none';
      if (logoutBtn) logoutBtn.style.display = 'inline-flex';
      if (shufBtn) shufBtn.style.display = 'none';
      emptyEl.style.display = 'none';
      browserEl.style.display = 'grid';

      if (plEl) {
        plEl.innerHTML = this.spotifyState.playlists
          .map((p) => {
            const act = p.id === this.spotifyState.activePlaylistId ? 'is-active' : '';
            const cnt = typeof p.trackCount === 'number' ? ` (${p.trackCount})` : '';
            return `<button type="button" class="rw-sp-pl-item ${act}" data-pl-id="${escapeHtml(p.id)}" data-pl-name="${escapeHtml(p.name)}">${p.isLiked ? '♥ ' : '♫ '}${escapeHtml(p.name)}${cnt}</button>`;
          })
          .join('');
        plEl.querySelectorAll('.rw-sp-pl-item').forEach((btn) => {
          btn.addEventListener('click', () => {
            this.loadSpotifyPlaylistTracks(btn.dataset.plId, btn.dataset.plName || '');
          });
        });
      }

      if (trEl) {
        if (this.spotifyState.loading) {
          trEl.innerHTML = '<div class="rw-sp-loading">Caricamento brani Spotify...</div>';
        } else if (!this.spotifyState.tracks.length) {
          trEl.innerHTML = '<div class="rw-sp-loading">Nessun brano trovato in questa playlist.</div>';
        } else {
          trEl.innerHTML = this.spotifyState.tracks
            .map((t, idx) => {
              const isAct = this.spotifyState.activeTrack?.id === t.id;
              const badge = '▶ Ascolta';
              return `<div class="rw-sp-tr-item ${isAct ? 'is-active' : ''}" data-tr-idx="${idx}">
                <div class="rw-sp-tr-meta">
                  <strong>${escapeHtml(t.title)}</strong>
                  <small>${escapeHtml(t.artist)}</small>
                </div>
                <div class="rw-sp-tr-actions">
                  <button type="button" class="rw-sp-tr-play" data-tr-idx="${idx}">${badge}</button>
                  ${t.externalUrl ? `<a class="rw-sp-tr-ext" href="${escapeHtml(t.externalUrl)}" target="_blank" rel="noopener noreferrer" title="Apri su Spotify">↗</a>` : ''}
                </div>
              </div>`;
            })
            .join('');
          trEl.querySelectorAll('.rw-sp-tr-play').forEach((btn) => {
            btn.addEventListener('click', (e) => {
              e.stopPropagation();
              const t = this.spotifyState.tracks[Number(btn.dataset.trIdx)];
              if (t) this.playSpotifyTrack(t);
            });
          });
        }
      }
    } else {
      lbl.textContent = 'Spotify';
      if (connectBtn) connectBtn.style.display = this.spotifyState.configured ? 'inline-flex' : 'none';
      if (logoutBtn) logoutBtn.style.display = 'none';
      if (shufBtn) shufBtn.style.display = 'none';
      emptyEl.style.display = 'flex';
      browserEl.style.display = 'none';
      if (emptyEl.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return; // do not wipe what is being typed
      const err = this.spotifyState.error ? `<div class="rw-sp-err">${escapeHtml(this.spotifyState.error)}</div>` : '';
      const acc = this.spotifyState.configured
        ? '<p>Vuoi vedere le tue playlist? Premi «Connetti Spotify» qui sopra.</p>'
        : `<details class="rw-sp-acc" ${this._spAccOpen ? 'open' : ''}><summary>Collega il tuo account per vedere le tue playlist</summary>
            <ol><li>Apri <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener noreferrer" style="color:#86efac">developer.spotify.com/dashboard</a> e crea un'app.</li>
            <li>Come Redirect URI incolla <code>${escapeHtml(this.spotifyState.callbackUrl || getSpotifyPkceRedirectUri())}</code></li>
            <li>Copia il Client ID e incollalo qui (il Client Secret non serve).</li></ol>
            <form class="rw-sp-linkform" id="rw-sp-cid-form"><input id="rw-sp-cid" placeholder="Client ID" autocomplete="off" spellcheck="false" aria-label="Client ID Spotify" /><button type="submit">Salva</button></form></details>`;
      const last = loadSpotifyLink();
      emptyEl.innerHTML = `<h3>Ascolta Spotify qui dentro</h3>
        <p>Su Spotify premi Condividi, poi Copia link, e incollalo qui. Vale per canzoni, playlist e album.</p>
        <form class="rw-sp-linkform" id="rw-sp-link-form"><input id="rw-sp-link" placeholder="https://open.spotify.com/playlist/…" value="${last ? `https://open.spotify.com/${last.type}/${last.id}` : ''}" autocomplete="off" spellcheck="false" aria-label="Link di Spotify" /><button type="submit">Ascolta</button></form>
        ${err}${acc}`;
      emptyEl.querySelector('#rw-sp-link-form').addEventListener('submit', (e) => {
        e.preventDefault();
        this.playSpotifyLink(emptyEl.querySelector('#rw-sp-link').value);
      });
      emptyEl.querySelector('details')?.addEventListener('toggle', (e) => (this._spAccOpen = e.target.open));
      emptyEl.querySelector('#rw-sp-cid-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const v = emptyEl.querySelector('#rw-sp-cid').value.trim();
        if (!/^[0-9a-f]{32}$/i.test(v)) {
          this._showWallToast('Il Client ID è lungo 32 caratteri, numeri e lettere da a a f.');
          return;
        }
        try {
          localStorage.setItem(SPOTIFY_CLIENT_KEY, v);
          window.dispatchEvent(new Event('fnac-prefs-changed'));
        } catch {}
        document.activeElement?.blur?.();
        this._spotifyClientId = v;
        this.spotifyState.error = '';
        this.refreshSpotifyStatus(true);
      });
    }
  }

  // =======================================================
  // OPT-IN IN-GAME RADIO CONTROLLER (OFF BY DEFAULT!)
  // =======================================================
  getRadioPrefs() {
    return { ...this.radioPrefs };
  }

  applyRadioPrefs(nextPrefs) {
    if (!nextPrefs || typeof nextPrefs !== 'object') return;
    this.radioPrefs = {
      enabledSurvival: Boolean(nextPrefs.enabledSurvival),
      enabledRacing: Boolean(nextPrefs.enabledRacing),
      source: nextPrefs.source === 'spotify' ? 'spotify' : 'discs',
      volume:
        typeof nextPrefs.volume === 'number' && Number.isFinite(nextPrefs.volume)
          ? Math.max(0.08, Math.min(1, nextPrefs.volume))
          : 0.42,
      shuffle: nextPrefs.shuffle !== false,
    };
    saveRadioPrefs(this.radioPrefs);
    this._syncRadioDrawerUI();
    this._applyRadioStateForCurrentScreen();
  }

  setRadioPrefs(patch) {
    this.applyRadioPrefs({ ...this.radioPrefs, ...(patch || {}) });
    try {
      this.onRadioPrefsChange({ ...this.radioPrefs });
    } catch {}
  }

  _radioWanted(scr) {
    return (
      ((scr === 'game' || scr === 'royale') && this.radioPrefs.enabledSurvival) ||
      ((scr === 'race' || scr === 'racing') && this.radioPrefs.enabledRacing)
    );
  }

  _applyRadioStateForCurrentScreen() {
    if (this.lobbyVisible) return;
    const shouldPlay = !this.radioEmbedOn && this._radioWanted(this.screen);
    if (shouldPlay) {
      if (!this._radioActive) {
        this._startInGameRadio();
      } else if (!this.muted) {
        this.audio.volume = this.radioPrefs.volume;
      }
    } else if (this._radioActive) {
      this._radioActive = false;
      this._fadeOutAndPause(300);
    }
    this._syncRadioDrawerUI();
  }

  _getRadioQueue() {
    if (this.radioPrefs.source === 'spotify' && this.spotifyState.connected) {
      const spPlayable = this.spotifyState.tracks.filter((t) => t.previewUrl);
      if (spPlayable.length > 0) {
        return spPlayable.map((t) => ({
          id: `sp_${t.id}`,
          title: t.title,
          artist: `${t.artist} · Spotify`,
          audioUrl: t.previewUrl,
          trimStartSec: 0,
        }));
      }
    }
    return PLAYABLE_TRACKS.map((t) => ({
      id: t.id,
      title: t.title,
      artist: t.artist,
      audioUrl: t.audioUrl,
      trimStartSec: t.trimStartSec || 0,
    }));
  }

  _startInGameRadio() {
    const queue = this._getRadioQueue();
    if (!queue.length) return;
    this._radioActive = true;
    if (this.radioPrefs.shuffle) {
      this._radioTrackIdx = Math.floor(Math.random() * queue.length);
    } else {
      this._radioTrackIdx = this._radioTrackIdx % queue.length;
    }
    this._playRadioQueueIndex(this._radioTrackIdx);
  }

  _playRadioQueueIndex(idx) {
    const queue = this._getRadioQueue();
    if (!queue.length) return;
    this._radioTrackIdx = ((idx % queue.length) + queue.length) % queue.length;
    const item = queue[this._radioTrackIdx];
    this._radioCurrentTrack = item;
    try {
      clearInterval(this.fadeTimer);
      this.audio.crossOrigin = 'anonymous';
      this.activeUrl = item.audioUrl;
      this.audio.src = item.audioUrl;
      this.pendingSeekSec = item.trimStartSec || 0;
      this.audio.volume = this.muted ? 0 : this.radioPrefs.volume;
      this.audio.onended = () => {
        if (this._radioActive) this.radioNextTrack(1);
      };
      this.audio.play().catch(() => {});
    } catch {}
    this._syncRadioDrawerUI();
  }

  radioNextTrack(dir = 1) {
    const queue = this._getRadioQueue();
    if (!queue.length) return;
    if (this.radioPrefs.shuffle && queue.length > 1) {
      let next = this._radioTrackIdx;
      for (let k = 0; k < 4 && next === this._radioTrackIdx; k++) {
        next = Math.floor(Math.random() * queue.length);
      }
      this._playRadioQueueIndex(next);
    } else {
      this._playRadioQueueIndex(this._radioTrackIdx + dir);
    }
  }

  radioTogglePlay() {
    if (!this._radioActive && !this.lobbyVisible) {
      this._startInGameRadio();
      return;
    }
    if (this.audio.paused) {
      this.audio.play().catch(() => {});
    } else {
      this.audio.pause();
    }
    this._syncRadioDrawerUI();
  }

  getCurrentRadioTrackInfo() {
    if (this._radioActive && this._radioCurrentTrack) {
      return {
        active: !this.audio.paused,
        title: this._radioCurrentTrack.title,
        artist: this._radioCurrentTrack.artist,
      };
    }
    const cur = this._getCurrentLobbyTrack?.();
    return {
      active: !this.audio.paused && this.lobbyVisible,
      title: cur?.title || 'Radio spenta',
      artist: cur?.artist || 'Disattivata',
    };
  }

  _syncRadioDrawerUI() {
    const tSurv = document.getElementById('radio-survival-toggle');
    const tRace = document.getElementById('radio-racing-toggle');
    const srcSel = document.getElementById('radio-source-select');
    const volSl = document.getElementById('radio-vol-slider');
    const volVal = document.getElementById('radio-vol-val');
    const shuf = document.getElementById('radio-shuffle-toggle');
    const nowTitle = document.getElementById('radio-now-title');
    const nowSub = document.getElementById('radio-now-sub');
    const spStat = document.getElementById('radio-spotify-status');
    if (tSurv) tSurv.checked = !!this.radioPrefs.enabledSurvival;
    if (tRace) tRace.checked = !!this.radioPrefs.enabledRacing;
    if (srcSel) srcSel.value = this.radioPrefs.source;
    if (volSl) volSl.value = String(Math.round(this.radioPrefs.volume * 100));
    if (volVal) volVal.textContent = `${Math.round(this.radioPrefs.volume * 100)}%`;
    if (shuf) shuf.checked = !!this.radioPrefs.shuffle;
    if (nowTitle && nowSub) {
      const info = this.getCurrentRadioTrackInfo();
      nowTitle.textContent = this._radioActive ? info.title : 'Radio In-Game spenta';
      nowSub.textContent = this._radioActive
        ? `${info.artist} · ${this.audio.paused ? 'In pausa' : 'In riproduzione'}`
        : 'Attiva Survival o Calvanico GP per ascoltare in partita';
    }
    if (spStat) {
      spStat.textContent = this.spotifyState.connected
        ? `● Connesso come ${this.spotifyState.user?.displayName || 'Utente Spotify'}`
        : this.radioEmbedError
          ? 'Incolla un link valido di Spotify (canzone, playlist o album).'
          : 'Incolla un link di Spotify: resta acceso anche mentre giochi.';
      spStat.style.color = this.radioEmbedError ? '#fca5a5' : this.spotifyState.connected ? '#4ade80' : '#94a3b8';
    }
    const spBtn = document.getElementById('radio-spotify-embed-btn');
    if (spBtn) spBtn.textContent = this.radioEmbedOn ? 'Spegni Spotify' : 'Ascolta';
  }
}
