// ============================================================================
// FINAL TAAD FREDDIE SONG PLAYLIST — five songs with their official videos.
// The videos are streamed by the official YouTube player (full quality, chosen
// by YouTube for the connection), so nothing heavy ships with the game and
// nothing is loaded until the player asks for it.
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

let apiPromise = null;
function loadApi() {
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    const prev = window.onYouTubeIframeAPIReady;
    const fail = (why) => {
      apiPromise = null; // a later attempt may work (connection back)
      reject(new Error(why));
    };
    const timer = setTimeout(() => fail('timeout'), 9000);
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
};

export class VideoPlaylist {
  constructor({ onActiveChange, isMutedFn, getVolume } = {}) {
    this.onActiveChange = onActiveChange || (() => {});
    this.isMuted = isMutedFn || (() => false);
    this.getVolume = getVolume || (() => 0.7);
    this.loadPrefs();
    this.isOpen = false;
    this.playing = false;
    this.player = null;
    this.el = null;
    this._gen = 0;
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
    this.big = !!p.big;
  }

  _save() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ idx: this.idx, shuffle: this.shuffle, text: this.text, big: this.big }));
      window.dispatchEvent(new Event('fnac-prefs-changed'));
    } catch {}
  }

  _build() {
    const el = document.createElement('section');
    el.className = 'vp-panel';
    el.setAttribute('aria-label', PLAYLIST_NAME);
    el.innerHTML = `
      <header class="vp-head">
        <span class="vp-grip" aria-hidden="true"></span>
        <div class="vp-name"><b>${PLAYLIST_NAME}</b><small class="vp-count"></small></div>
        <button type="button" class="vp-ib" data-vp="size" title="Ingrandisci o rimpicciolisci il video"></button>
        <button type="button" class="vp-ib" data-vp="close" title="Chiudi il video" aria-label="Chiudi il video">✕</button>
      </header>
      <div class="vp-frame"><div class="vp-slot"></div><div class="vp-msg" hidden></div></div>
      <div class="vp-now">
        <div class="vp-meta"><b class="vp-title"></b><span class="vp-artist"></span></div>
        <div class="vp-ctl">
          <button type="button" data-vp="prev" title="Canzone precedente" aria-label="Canzone precedente">${ico.prev}</button>
          <button type="button" data-vp="pp" class="is-pp" title="Play o pausa" aria-label="Play o pausa">${ico.play}</button>
          <button type="button" data-vp="next" title="Canzone successiva" aria-label="Canzone successiva">${ico.next}</button>
        </div>
      </div>
      <div class="vp-opts">
        <button type="button" data-vp="text" class="vp-chip" title="Mostra il testo sopra il video, con i sottotitoli di YouTube">Testo</button>
        <button type="button" data-vp="shuffle" class="vp-chip">Casuale</button>
        <button type="button" data-vp="own" class="vp-chip" title="Usa per questa canzone un video che hai sul dispositivo. Resta solo qui, non viene caricato."></button>
        <input type="file" class="vp-file" accept="video/*" hidden />
        <a class="vp-chip vp-yt" target="_blank" rel="noopener noreferrer">YouTube ↗</a>
      </div>
      <ol class="vp-list">${VIDEO_TRACKS.map((t, i) => `
        <li><button type="button" data-i="${i}" style="--vp-a:${t.accent}"><i>${i + 1}</i><span><b>${t.title}</b><small>${t.artist} · ${t.game}, ${t.year}</small></span></button></li>`).join('')}</ol>`;
    document.body.appendChild(el);
    this.el = el;
    el.querySelector('.vp-file').addEventListener('change', (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (f) this._setOwn(f);
    });
    this.$ = (s) => el.querySelector(s);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-vp],[data-i]');
      if (!b) return;
      if (b.dataset.i) return this.play(+b.dataset.i);
      const a = b.dataset.vp;
      if (a === 'close') this.close();
      else if (a === 'prev') this.step(-1);
      else if (a === 'next') this.step(1);
      else if (a === 'pp') this.toggle();
      else if (a === 'size') {
        this.big = !this.big;
        el.style.left = el.style.top = '';
        this._save();
        this._sync();
      } else if (a === 'shuffle') {
        this.shuffle = !this.shuffle;
        this._save();
        this._sync();
      } else if (a === 'own') {
        if (this.player?.isFile) this._setOwn(null);
        else this.$('.vp-file').click();
      } else if (a === 'text') {
        this.text = !this.text;
        this._save();
        this._sync();
        this._mountPlayer(this._time()); // the captions option is read when the player starts
      }
    });
    // keys typed here must not move the lobby / game
    el.addEventListener('keydown', (e) => e.stopPropagation());
    this._drag();
  }

  _drag() {
    const h = this.$('.vp-head');
    let d = null;
    h.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      const r = this.el.getBoundingClientRect();
      d = { x: e.clientX - r.left, y: e.clientY - r.top };
      h.setPointerCapture(e.pointerId);
      this.el.classList.add('is-drag');
    });
    h.addEventListener('pointermove', (e) => {
      if (!d) return;
      const r = this.el.getBoundingClientRect();
      this.el.style.left = `${Math.max(4, Math.min(innerWidth - r.width - 4, e.clientX - d.x))}px`;
      this.el.style.top = `${Math.max(4, Math.min(innerHeight - r.height - 4, e.clientY - d.y))}px`;
      this.el.style.right = this.el.style.bottom = 'auto';
    });
    const up = () => {
      d = null;
      this.el.classList.remove('is-drag');
    };
    h.addEventListener('pointerup', up);
    h.addEventListener('pointercancel', up);
  }

  open(i = this.idx, { wall = false } = {}) {
    if (!this.el) this._build();
    this.el.classList.toggle('is-wall', !!wall);
    this.el.style.left = this.el.style.top = this.el.style.right = this.el.style.bottom = '';
    this.el.classList.add('is-on');
    const same = this.isOpen && i === this.idx && this.player;
    this.isOpen = true;
    this.onActiveChange(true);
    if (!same) this.play(i);
    else this._sync();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.playing = false;
    this._gen++;
    this._destroy();
    this.el?.classList.remove('is-on');
    this.onActiveChange(false);
  }

  _destroy() {
    try {
      this.player?.destroy?.();
    } catch {}
    this.player = null;
    if (this.el) this.$('.vp-slot').innerHTML = '';
  }

  _time() {
    try {
      return Math.floor(this.player?.getCurrentTime?.() || 0);
    } catch {
      return 0;
    }
  }

  play(i) {
    this.idx = ((i % VIDEO_TRACKS.length) + VIDEO_TRACKS.length) % VIDEO_TRACKS.length;
    this._save();
    this._sync();
    this._mountPlayer(0);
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
    if (!this.player || !this._ready) return this._mountPlayer(0);
    if (this.playing) this.player.pauseVideo();
    else this.player.playVideo();
    return undefined;
  }

  setMuted(m) {
    try {
      if (this._ready) this.player?.[m ? 'mute' : 'unMute']?.();
    } catch {}
  }

  async _mountPlayer(start) {
    const gen = ++this._gen;
    this._ready = false;
    this._destroy();
    this._message('Carico il video…');
    const own = await ownGet(VIDEO_TRACKS[this.idx].id);
    if (gen !== this._gen || !this.isOpen) return;
    if (own) {
      this.player = filePlayer(this.$('.vp-slot'), own, {
        onState: (st) => gen === this._gen && this._onState(st),
        onError: () => gen === this._gen && this._message('Questo file non si può leggere. Premi «Torna a YouTube».'),
      });
      this._ready = true;
      this._message('');
      this.player.setVolume(Math.round(this.getVolume() * 100));
      if (this.isMuted()) this.player.mute();
      this.player.playVideo();
      this._sync();
      return;
    }
    this._sync();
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
    this.player = new YT.Player(node, {
      host: HOST,
      width: '100%',
      height: '100%',
      videoId: VIDEO_TRACKS[this.idx].id,
      playerVars: {
        autoplay: 1,
        playsinline: 1,
        rel: 0,
        start: start || undefined,
        hl: 'it',
        cc_lang_pref: 'en',
        ...(this.text ? { cc_load_policy: 1 } : {}),
        origin: location.origin,
      },
      events: {
        onReady: (e) => {
          if (gen !== this._gen) return;
          this._ready = true;
          this._message('');
          try {
            e.target.setVolume(Math.round(this.getVolume() * 100));
            if (this.isMuted()) e.target.mute();
            e.target.playVideo();
          } catch {}
        },
        onStateChange: (e) => gen === this._gen && this._onState(e.data),
        onError: () => {
          if (gen !== this._gen) return;
          this.playing = false;
          this._sync();
          this._message('Questo video non si può vedere qui dentro.', true);
        },
      },
    });
  }

  _onState(st) {
    if (st === 1) this._message('');
    this.playing = st === 1 || st === 3;
    this._sync();
    if (st === 0) this.step(1);
  }

  _message(text, link = false) {
    const m = this.$('.vp-msg');
    m.hidden = !text;
    m.innerHTML = text ? `<p>${text}</p>${link ? `<a class="vp-chip is-main" target="_blank" rel="noopener noreferrer" href="${watchUrl(VIDEO_TRACKS[this.idx].id)}">Guardalo su YouTube ↗</a>` : ''}` : '';
  }

  _sync() {
    if (!this.el) return;
    const t = VIDEO_TRACKS[this.idx];
    this.el.style.setProperty('--vp-a', t.accent);
    this.el.classList.toggle('is-big', this.big);
    this.$('.vp-count').textContent = `Canzone ${this.idx + 1} di ${VIDEO_TRACKS.length}`;
    this.$('.vp-title').textContent = t.title;
    this.$('.vp-artist').textContent = `${t.artist} · ${t.game}`;
    const pp = this.$('[data-vp="pp"]');
    if (pp.dataset.on !== String(this.playing)) {
      pp.dataset.on = String(this.playing);
      pp.innerHTML = this.playing ? ico.pause : ico.play;
    }
    const sz = this.$('[data-vp="size"]');
    sz.textContent = this.big ? '−' : '+';
    sz.setAttribute('aria-label', this.big ? 'Rimpicciolisci il video' : 'Ingrandisci il video');
    for (const [k, v] of [['text', this.text], ['shuffle', this.shuffle]]) {
      const b = this.$(`[data-vp="${k}"]`);
      b.classList.toggle('is-active', v);
      b.setAttribute('aria-pressed', String(v));
    }
    this.$('[data-vp="own"]').textContent = this.player?.isFile ? 'Torna a YouTube' : 'Usa il mio video';
    this.$('[data-vp="text"]').style.display = this.player?.isFile ? 'none' : ''; // subtitles exist only on YouTube
    this.$('.vp-yt').href = watchUrl(t.id);
    this.el.querySelectorAll('.vp-list button').forEach((b, i) => {
      b.classList.toggle('is-active', i === this.idx);
      if (i === this.idx) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
  }
}
