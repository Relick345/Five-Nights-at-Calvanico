// ============================================================================
// FINAL TAAD FREDDIE SONG PLAYLIST — five songs with their official videos.
// The videos are streamed by the official YouTube player. One player is kept
// for the whole visit: changing song only asks it for another video, and the
// frame moves between the lobby card, the record wall and a free window.
// ============================================================================

export const PLAYLIST_NAME = 'Final Taad Freddie Song Playlist';

export const VIDEO_TRACKS = [
  { id: 'l18A5BOTlzE', title: "Five Nights at Freddy's", artist: 'The Living Tombstone', game: 'FNAF 1', year: 2014, color: '#7c2d12', accent: '#fb923c' },
  { id: 'gk-aCL6eyGc', title: "It's Been So Long", artist: 'The Living Tombstone', game: 'FNAF 2', year: 2014, color: '#4c1d95', accent: '#c084fc' },
  { id: 'YREhVveHq9k', title: 'I Got No Time', artist: 'The Living Tombstone', game: 'FNAF 4', year: 2015, color: '#7f1d1d', accent: '#f87171' },
  { id: '39wU3WY51mY', title: "I Can't Fix You", artist: 'The Living Tombstone & Crusher-P', game: 'Sister Location', year: 2016, color: '#831843', accent: '#f472b6' },
  { id: 'X6ELpluyZyg', title: 'This Comes From Inside', artist: 'The Living Tombstone', game: 'Security Breach', year: 2022, color: '#134e4a', accent: '#2dd4bf' },
];

const PREFS_KEY = 'fnac_video_playlist_v1';
const HOST = 'https://www.youtube-nocookie.com';

export const watchUrl = (id) => `https://www.youtube.com/watch?v=${id}`;

// Sleeve drawn by us (no thumbnails are fetched before the player is opened)
export function videoSleeve(t, n) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const words = t.title.split(' ');
  const lines = [''];
  for (const w of words) {
    if ((lines[lines.length - 1] + ' ' + w).trim().length > 13 && lines[lines.length - 1]) lines.push(w);
    else lines[lines.length - 1] = `${lines[lines.length - 1]} ${w}`.trim();
  }
  const rows = lines.map((l, i) => `<text x="34" y="${262 + (i - lines.length + 1) * 42}" font-family="Plus Jakarta Sans,sans-serif" font-weight="900" font-size="38" fill="#fff">${esc(l)}</text>`).join('');
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.color}"/><stop offset="1" stop-color="#0a0a10"/></linearGradient></defs><rect width="400" height="400" fill="url(#g)"/><circle cx="304" cy="100" r="128" fill="none" stroke="${t.accent}" stroke-opacity=".22" stroke-width="26"/><circle cx="304" cy="100" r="54" fill="${t.accent}"/><path d="M288 74v52l44-26z" fill="#0a0a10"/><text x="34" y="66" font-family="JetBrains Mono,monospace" font-weight="700" font-size="17" letter-spacing="2" fill="${t.accent}">${esc(t.game.toUpperCase())}</text>${rows}<text x="34" y="306" font-family="Plus Jakarta Sans,sans-serif" font-weight="600" font-size="17" fill="#fff" fill-opacity=".82">${esc(t.artist)}</text><text x="34" y="366" font-family="JetBrains Mono,monospace" font-size="15" fill="#fff" fill-opacity=".6">${n} / ${VIDEO_TRACKS.length} · VIDEO</text></svg>`)}`;
}

// ---- The player's own video files: they stay in this browser and are never uploaded ----
function ownDb(mode, fn) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('fnac_own_videos', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('v');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('v', mode);
      const req = fn(tx.objectStore('v'));
      tx.oncomplete = () => {
        db.close();
        resolve(req.result);
      };
      tx.onerror = tx.onabort = () => {
        db.close();
        reject(tx.error || new Error('storage'));
      };
    };
  });
}
const ownGet = (id) => ownDb('readonly', (s) => s.get(id)).catch(() => null);

// Same few methods as the YouTube player, on top of a normal <video>
function filePlayer(slot, blob, { onState, onError }) {
  const url = URL.createObjectURL(blob);
  const el = document.createElement('video');
  el.controls = true;
  el.playsInline = true;
  el.src = url;
  el.onplay = () => onState(1);
  el.onpause = () => !el.ended && onState(2);
  el.onended = () => onState(0);
  el.onerror = onError;
  slot.appendChild(el);
  return {
    isFile: true,
    playVideo: () => el.play().catch(() => onState(2)),
    pauseVideo: () => el.pause(),
    getCurrentTime: () => el.currentTime,
    getDuration: () => el.duration || 0,
    seekTo: (t) => (el.currentTime = t),
    mute: () => (el.muted = true),
    unMute: () => (el.muted = false),
    setVolume: (x) => (el.volume = Math.max(0, Math.min(1, x / 100))),
    destroy: () => {
      el.onerror = el.onpause = null;
      el.pause();
      el.remove();
      URL.revokeObjectURL(url);
    },
  };
}


// Moves a node without reloading the iframe inside it, where the browser can
export function moveKeepingState(host, node) {
  if (node.parentNode === host) return true;
  if (host.moveBefore && node.isConnected && host.isConnected) {
    try {
      host.moveBefore(node, null);
      return true;
    } catch {}
  }
  host.appendChild(node);
  return false;
}

// ---- Words of the songs: asked to the public LRCLIB archive when a song plays ----
const lyricsCache = new Map();
export async function fetchSongLyrics(i, videoSec = 0) {
  const t = VIDEO_TRACKS[i];
  if (!lyricsCache.has(t.id)) {
    const q = new URLSearchParams({ track_name: t.title, artist_name: t.artist.split(' & ')[0] });
    const job = fetch(`https://lrclib.net/api/search?${q}`, { signal: AbortSignal.timeout?.(9000) })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((list) => (Array.isArray(list) ? list.filter((x) => typeof x?.syncedLyrics === 'string' && x.syncedLyrics.length > 40) : []));
    lyricsCache.set(t.id, job);
    job.catch(() => lyricsCache.delete(t.id)); // the net may be back later
  }
  const found = await lyricsCache.get(t.id);
  if (!found.length) return '';
  // the version whose length is closest to the video keeps the words in time
  const gap = (x) => (videoSec > 0 && x.duration ? Math.abs(x.duration - videoSec) : 0);
  return found.reduce((b, x) => (gap(x) < gap(b) ? x : b)).syncedLyrics;
}

let apiPromise = null;
function preconnect() {
  for (const href of [HOST, 'https://www.youtube.com', 'https://i.ytimg.com', 'https://www.google.com', 'https://jnn-pa.googleapis.com']) {
    const l = document.createElement('link');
    l.rel = 'preconnect';
    l.href = href;
    document.head.appendChild(l);
  }
}
function loadApi() {
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    const prev = window.onYouTubeIframeAPIReady;
    const fail = (why) => {
      apiPromise = null; // a later attempt may work (connection back)
      reject(new Error(why));
    };
    const timer = setTimeout(() => fail('timeout'), 12000);
    window.onYouTubeIframeAPIReady = () => {
      try {
        prev?.();
      } catch {}
      clearTimeout(timer);
      resolve(window.YT);
    };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.async = true;
    s.onerror = () => {
      clearTimeout(timer);
      s.remove();
      fail('blocked');
    };
    document.head.appendChild(s);
  });
  return apiPromise;
}

const ico = {
  prev: '<svg viewBox="0 0 24 24"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>',
  top: '<svg viewBox="0 0 24 24"><path d="M3 4h18v9H3zM3 16h18v2H3zM3 20h12v1.8H3z"/></svg>',
  bottom: '<svg viewBox="0 0 24 24"><path d="M3 3h18v2H3zM3 7h12v2H3zM3 11h18v9H3z"/></svg>',
  side: '<svg viewBox="0 0 24 24"><path d="M2 6h12v12H2zM16 7h6v2h-6zM16 11h6v2h-6zM16 15h4v2h-4z"/></svg>',
  free: '<svg viewBox="0 0 24 24"><path d="M3 4h18v16H3V4zm2 2v12h14V6H5zm6 5h7v6h-7z"/></svg>',
  cc: '<svg viewBox="0 0 24 24"><path d="M3 5h18v14H3V5zm2 2v10h14V7H5zm2 3h4v1.6H8.6v.8H11V14H7v-4zm6 0h4v1.6h-2.4v.8H17V14h-4v-4z"/></svg>',
  own: '<svg viewBox="0 0 24 24"><path d="M3 5h7l2 2h9v12H3V5zm9 5v3H9v2h3v3h2v-3h3v-2h-3v-3h-2z"/></svg>',
  yt: '<svg viewBox="0 0 24 24"><path d="M14 4h6v6h-2V7.4l-7.3 7.3-1.4-1.4L16.6 6H14V4zM5 6h6v2H7v9h9v-4h2v6H5V6z"/></svg>',
};
export const LAYOUTS = [
  ['top', 'Video sopra il testo'],
  ['bottom', 'Video sotto il testo'],
  ['side', 'Video accanto al testo'],
  ['free', 'Finestra da spostare'],
];

export class VideoPlaylist {
  // onState(playing) every play or pause, onSong(i) when the song changes, onLayout() when the frame must move
  constructor({ onActiveChange, onState, onSong, onLayout, isMutedFn, getVolume } = {}) {
    this.onActiveChange = onActiveChange || (() => {});
    this.onState = onState || (() => {});
    this.onSong = onSong || (() => {});
    this.onLayout = onLayout || (() => {});
    this.isMuted = isMutedFn || (() => false);
    this.getVolume = getVolume || (() => 0.7);
    this.loadPrefs();
    this.isOpen = false;
    this.playing = false;
    this.player = null;
    this.el = null;
    this._gen = 0;
    this._ready = false;
    this._pos = { t: 0, at: 0 };
  }

  loadPrefs() {
    if (this.isOpen) return;
    let p = {};
    try {
      p = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') || {};
    } catch {}
    this.idx = Number.isInteger(p.idx) && VIDEO_TRACKS[p.idx] ? p.idx : 0;
    this.shuffle = !!p.shuffle;
    this.text = !!p.text;
    this.layout = LAYOUTS.some(([k]) => k === p.layout) ? p.layout : 'top';
    this.width = Math.max(260, Math.min(900, Number(p.width) || 340));
    this.shift = p.shift && typeof p.shift === 'object' ? p.shift : {};
  }

  _save() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ idx: this.idx, shuffle: this.shuffle, text: this.text, layout: this.layout, width: this.width, shift: this.shift }));
      window.dispatchEvent(new Event('fnac-prefs-changed'));
    } catch {}
  }

  // Opens the connections and gets the small YouTube script: no video is asked yet
  warm() {
    if (this._warm) return;
    this._warm = true;
    preconnect();
    loadApi().catch(() => (this._warm = false));
  }

  // ---- same names as an <audio> element, so lyrics and bars work with both ----
  get currentTime() {
    // YouTube gives its time a few times a second: fill the gaps for smooth words
    let t = 0;
    try {
      t = this._ready ? this.player?.getCurrentTime?.() || 0 : 0;
    } catch {}
    const now = performance.now();
    if (t !== this._pos.t) this._pos = { t, at: now };
    return this.playing && !this.player?.isFile ? t + Math.min(0.6, (now - this._pos.at) / 1000) : t;
  }
  set currentTime(t) {
    try {
      this.player?.seekTo?.(Math.max(0, t), true);
      this._pos = { t, at: performance.now() };
    } catch {}
  }
  get duration() {
    try {
      return (this._ready && this.player?.getDuration?.()) || NaN;
    } catch {
      return NaN;
    }
  }
  get paused() {
    return !this.playing;
  }

  _build() {
    const el = document.createElement('section');
    el.className = 'mv';
    el.setAttribute('aria-label', PLAYLIST_NAME);
    el.innerHTML = `
      <div class="mv-frame"><img class="mv-poster" alt="" /><div class="vp-slot"></div><div class="vp-msg" hidden></div></div>
      <div class="mv-bar">
        <span class="mv-lay" role="group" aria-label="Dove mettere il video">${LAYOUTS.map(([k, n]) => `<button type="button" data-lay="${k}" title="${n}" aria-label="${n}">${ico[k]}</button>`).join('')}</span>
        <span class="mv-sync" title="Se il testo va prima o dopo la voce"><button type="button" data-vp="early" aria-label="Testo più tardi">−</button><b>Testo</b><button type="button" data-vp="late" aria-label="Testo più presto">+</button></span>
        <button type="button" data-vp="text" title="Sottotitoli di YouTube sul video" aria-label="Sottotitoli di YouTube">${ico.cc}</button>
        <button type="button" data-vp="own" title="Usa un video che hai sul dispositivo" aria-label="Usa un video che hai sul dispositivo">${ico.own}</button>
        <a class="vp-yt" target="_blank" rel="noopener noreferrer" title="Apri su YouTube" aria-label="Apri su YouTube">${ico.yt}</a>
        <button type="button" data-vp="close" title="Chiudi il video" aria-label="Chiudi il video">✕</button>
        <input type="file" class="vp-file" accept="video/*" hidden />
      </div>`;
    this.el = el;
    this.$ = (s) => el.querySelector(s);
    el.querySelector('.vp-file').addEventListener('change', (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (f) this._setOwn(f);
    });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-vp],[data-lay]');
      if (!b) return;
      if (b.dataset.lay) {
        this.layout = b.dataset.lay;
        this._save();
        this._sync();
        this.onLayout();
        return;
      }
      const a = b.dataset.vp;
      if (a === 'close') this.close();
      else if (a === 'early' || a === 'late') {
        const id = VIDEO_TRACKS[this.idx].id;
        this.shift[id] = Math.round(((this.shift[id] || 0) + (a === 'late' ? 0.25 : -0.25)) * 100) / 100;
        this._save();
        this.onSong(this.idx, true);
      } else if (a === 'own') {
        if (this.player?.isFile) this._setOwn(null);
        else this.$('.vp-file').click();
      } else if (a === 'text') {
        this.text = !this.text;
        this._save();
        this._sync();
        try {
          if (this.text) this.player?.loadModule?.('captions');
          else this.player?.unloadModule?.('captions');
        } catch {}
      }
    });
    el.addEventListener('keydown', (e) => e.stopPropagation());

    // free window: drag it by its bar, pull the corner to resize it
    const win = document.createElement('div');
    win.className = 'mv-float';
    win.innerHTML = `<header class="mv-drag"><span class="vp-grip" aria-hidden="true"></span><b class="mv-title"></b>
        <button type="button" data-f="-1" aria-label="Canzone precedente">${ico.prev}</button><button type="button" data-f="pp" aria-label="Play o pausa">${ico.play}</button><button type="button" data-f="1" aria-label="Canzone successiva">${ico.next}</button></header>
      <div class="mv-host"></div><p class="mv-line" aria-live="off"></p><i class="mv-size" title="Trascina per cambiare misura"></i>`;
    document.body.appendChild(win);
    this.win = win;
    win.querySelector('.mv-drag').addEventListener('click', (e) => {
      const f = e.target.closest('[data-f]')?.dataset.f;
      if (f === 'pp') this.toggle();
      else if (f) this.step(+f);
    });
    this._drag(win.querySelector('.mv-drag'), (e, d) => {
      const r = win.getBoundingClientRect();
      win.style.left = `${Math.max(4, Math.min(innerWidth - r.width - 4, e.clientX - d.x))}px`;
      win.style.top = `${Math.max(4, Math.min(innerHeight - r.height - 4, e.clientY - d.y))}px`;
      win.style.right = win.style.bottom = 'auto';
    });
    this._drag(win.querySelector('.mv-size'), (e) => {
      this.width = Math.max(260, Math.min(900, innerWidth - 16, e.clientX - win.getBoundingClientRect().left));
      win.style.width = `${this.width}px`;
    }, () => this._save());
    win.style.width = `min(${this.width}px, calc(100vw - 16px))`;
  }

  _drag(h, move, end) {
    let d = null;
    h.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      const r = this.win.getBoundingClientRect();
      // keep the corner that is being held still
      Object.assign(this.win.style, { left: `${r.left}px`, top: `${r.top}px`, right: 'auto', bottom: 'auto' });
      d = { x: e.clientX - r.left, y: e.clientY - r.top };
      h.setPointerCapture(e.pointerId);
      this.win.classList.add('is-drag');
      e.preventDefault();
    });
    h.addEventListener('pointermove', (e) => d && move(e, d));
    const up = () => {
      if (!d) return;
      d = null;
      this.win.classList.remove('is-drag');
      end?.();
    };
    h.addEventListener('pointerup', up);
    h.addEventListener('pointercancel', up);
  }

  // host = an element of the page, or null for the free window
  setHost(host) {
    if (!this.el) this._build();
    const target = host || this.win.querySelector('.mv-host');
    this.win.classList.toggle('is-on', !host && this.isOpen);
    if (this.el.parentNode === target) return;
    const kept = moveKeepingState(target, this.el);
    if (!kept && this.player && !this.player.isFile && this.isOpen) {
      // older browsers reload a moved frame: start again from the same second
      const t = this._ready ? this._pos.t : 0;
      const was = this.playing || !this._ready;
      this._mountPlayer(t, was);
    }
  }

  setLine(text) {
    const p = this.win?.querySelector('.mv-line');
    if (p && p.textContent !== text) p.textContent = text;
  }

  open(i = this.idx, { play = true } = {}) {
    if (!this.el) this._build();
    const same = this.isOpen && i === this.idx && this.player;
    this.isOpen = true;
    this.onActiveChange(true);
    this.onLayout();
    if (!same) this.play(i, play);
    else {
      if (play && !this.playing) this.toggle();
      this._sync();
    }
  }

  pause() {
    if (!this.isOpen) return;
    this._wanted = false;
    try {
      this.player?.pauseVideo?.();
    } catch {}
  }

  // The player stays ready behind the scenes, so the next opening is quick
  close() {
    if (!this.isOpen) return;
    this.pause();
    this.isOpen = false;
    this.playing = false;
    this._gen++;
    if (this.player?.isFile || !this._ready) this._destroy();
    this.win?.classList.remove('is-on');
    this.onState(false);
    this.onActiveChange(false);
  }

  _destroy() {
    try {
      this.player?.destroy?.();
    } catch {}
    this.player = null;
    this._ready = false;
    if (this.el) this.$('.vp-slot').innerHTML = '';
  }

  play(i, start = true) {
    this.idx = ((i % VIDEO_TRACKS.length) + VIDEO_TRACKS.length) % VIDEO_TRACKS.length;
    this.playing = false;
    this._pos = { t: 0, at: 0 };
    this._save();
    this._sync();
    this.onSong(this.idx);
    this._mountPlayer(0, start);
  }

  async _setOwn(file) {
    const id = VIDEO_TRACKS[this.idx].id;
    try {
      await ownDb('readwrite', (s) => (file ? s.put(file, id) : s.delete(id)));
    } catch {
      this._message('Non c\'è abbastanza spazio in questo browser per salvare il video.', true);
      return;
    }
    navigator.storage?.persist?.().catch(() => {});
    if (this.isOpen && VIDEO_TRACKS[this.idx].id === id) this._mountPlayer(0);
  }

  step(dir) {
    if (this.shuffle && dir > 0) {
      let n = this.idx;
      while (n === this.idx) n = Math.floor(Math.random() * VIDEO_TRACKS.length);
      return this.play(n);
    }
    return this.play(this.idx + dir);
  }

  toggle() {
    if (!this.player) return this._mountPlayer(0);
    if (!this._ready) return undefined; // still loading: it starts by itself
    if (this.playing) this.pause();
    else {
      this._wanted = true;
      this.onActiveChange(true);
      this.player.playVideo();
    }
    return undefined;
  }

  setMuted(m) {
    try {
      if (this._ready) this.player?.[m ? 'mute' : 'unMute']?.();
    } catch {}
  }

  setVolume(v) {
    try {
      if (this._ready) this.player?.setVolume?.(Math.round(v * 100));
    } catch {}
  }

  _applySound() {
    this.setVolume(this.getVolume());
    this.setMuted(this.isMuted());
  }

  async _mountPlayer(start, play = true) {
    const gen = ++this._gen;
    this._wanted = play;
    const vid = VIDEO_TRACKS[this.idx].id;
    const poster = this.$('.mv-poster');
    poster.src = `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`;
    poster.hidden = false;
    this._message('');
    this.el.classList.add('is-load');
    const own = await ownGet(vid);
    if (gen !== this._gen || !this.isOpen) return;
    if (own) {
      this._destroy();
      this.player = filePlayer(this.$('.vp-slot'), own, {
        onState: (st) => gen === this._gen && this._onState(st),
        onError: () => gen === this._gen && this._message('Questo file non si può leggere. Tocca la cartella per tornare a YouTube.'),
      });
      this._ready = true;
      poster.hidden = true;
      this.el.classList.remove('is-load');
      this._applySound();
      if (play) this.player.playVideo();
      this._sync();
      return;
    }
    if (this.player?.isFile) this._destroy();
    this._sync();
    // the frame is already there: just ask for another song
    if (this.player && this._ready && this.$('.vp-slot iframe')?.isConnected && !start) {
      this._applySound();
      try {
        this.el.classList.toggle('is-load', play);
        if (!play) poster.hidden = true;
        if (play) this.player.loadVideoById(vid);
        else this.player.cueVideoById(vid);
        this._watchdog(gen);
        return;
      } catch {}
    }
    this._destroy();
    let YT;
    try {
      YT = await loadApi();
    } catch {
      if (gen !== this._gen) return;
      this._message('YouTube non risponde su questa rete.', true);
      return;
    }
    if (gen !== this._gen || !this.isOpen) return;
    const node = document.createElement('div');
    this.$('.vp-slot').appendChild(node);
    const mine = (e) => e?.target === undefined || !this.player || e.target === this.player;
    this.player = new YT.Player(node, {
      host: HOST,
      width: '100%',
      height: '100%',
      videoId: vid,
      playerVars: {
        autoplay: play ? 1 : 0,
        playsinline: 1,
        rel: 0,
        start: start ? Math.floor(start) : undefined,
        hl: 'it',
        cc_lang_pref: 'en',
        iv_load_policy: 3,
        ...(this.text ? { cc_load_policy: 1 } : {}),
        origin: location.origin,
      },
      events: {
        onReady: (e) => {
          if (!mine(e)) return;
          this._ready = true;
          this._applySound();
          // the song may have changed while the frame was loading
          const want = VIDEO_TRACKS[this.idx].id;
          if (!this.isOpen) return;
          if (want !== vid) e.target.loadVideoById(want);
          else if (this._wanted) e.target.playVideo();
          else {
            poster.hidden = true;
            this.el.classList.remove('is-load');
          }
        },
        onStateChange: (e) => mine(e) && this._onState(e.data),
        onError: (e) => {
          if (!mine(e) || !this.isOpen) return;
          this.playing = false;
          this._sync();
          this._message('Questo video non si può vedere qui dentro.', true);
        },
      },
    });
    this._watchdog(gen);
  }

  // after 15 seconds without a picture say so, instead of loading for ever
  _watchdog(gen) {
    clearTimeout(this._dog);
    this._dog = setTimeout(() => {
      if (gen !== this._gen || !this.isOpen || !this.el.classList.contains('is-load')) return;
      this._message('Il video non parte: la rete è lenta.', true, true);
    }, 15000);
  }

  _onState(st) {
    if (!this.isOpen) {
      // closed while it was still loading: never play behind the scenes
      if (st === 1 || st === 3) this.player?.pauseVideo?.();
      return;
    }
    if (st === 1 || st === 2) {
      this._message('');
      this.$('.mv-poster').hidden = true;
      this.el.classList.remove('is-load');
    }
    if (st === 1 && !this._wanted) return void this.player?.pauseVideo?.();
    const was = this.playing;
    this.playing = st === 1;
    if (was !== this.playing) {
      this._sync();
      this.onState(this.playing);
    }
    if (st === 0) this.step(1);
  }

  _message(text, link = false, retry = false) {
    const m = this.$('.vp-msg');
    m.hidden = !text;
    m.innerHTML = text ? `<p>${text}</p><div>${retry ? '<button type="button" class="vp-chip is-main vp-retry">Riprova</button> ' : ''}${link ? `<a class="vp-chip${retry ? '' : ' is-main'}" target="_blank" rel="noopener noreferrer" href="${watchUrl(VIDEO_TRACKS[this.idx].id)}">Apri su YouTube</a>` : ''}</div>` : '';
    m.querySelector('.vp-retry')?.addEventListener('click', () => {
      this._destroy();
      this._mountPlayer(0);
    });
    if (text) this.el.classList.remove('is-load');
  }

  _sync() {
    if (!this.el) return;
    const t = VIDEO_TRACKS[this.idx];
    this.el.style.setProperty('--vp-a', t.accent);
    this.win.style.setProperty('--vp-a', t.accent);
    this.win.querySelector('.mv-title').textContent = t.title;
    this.win.querySelector('[data-f="pp"]').innerHTML = this.playing ? ico.pause : ico.play;
    this.el.querySelectorAll('[data-lay]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lay === this.layout)));
    this.$('[data-vp="text"]').setAttribute('aria-pressed', String(this.text));
    const file = !!this.player?.isFile;
    const own = this.$('[data-vp="own"]');
    own.setAttribute('aria-pressed', String(file));
    own.title = file ? 'Torna al video di YouTube' : 'Usa un video che hai sul dispositivo. Resta solo qui.';
    this.$('[data-vp="text"]').style.display = file ? 'none' : ''; // subtitles exist only on YouTube
    this.$('.vp-yt').href = watchUrl(t.id);
  }
}
