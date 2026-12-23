// ============================================================================
// SPOTIFY PLAYER — one official Spotify frame for the whole game. It moves
// between the record wall, the lobby card and the radio drawer, and tells when
// it really plays, so records and videos can stop in time.
// ============================================================================
import { moveKeepingState } from './video_playlist.js';

let apiPromise = null;
function loadApi() {
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), 8000);
    window.onSpotifyIframeApiReady = (api) => {
      clearTimeout(timer);
      resolve(api);
    };
    const s = document.createElement('script');
    s.src = 'https://open.spotify.com/embed/iframe-api/v1';
    s.async = true;
    s.onerror = () => {
      clearTimeout(timer);
      s.remove();
      reject(new Error('blocked'));
    };
    document.head.appendChild(s);
  });
  apiPromise.catch(() => (apiPromise = null));
  return apiPromise;
}

export class SpotifyPlayer {
  constructor({ onChange } = {}) {
    this.onChange = onChange || (() => {});
    this.isOpen = false;
    this.playing = false;
    this.link = null;
    this.ctl = null;
    this._gen = 0;
    this.el = document.createElement('div');
    this.el.className = 'sp-dock';
  }

  warm() {
    loadApi().catch(() => {});
  }

  setHost(host) {
    if (!host || this.el.parentNode === host) return;
    const live = !!this.el.querySelector('iframe');
    const kept = moveKeepingState(host, this.el);
    if (live && !kept && this.isOpen && this.link) this.open(this.link, this.playing);
  }

  async open(link, play = true) {
    const same = this.ctl && this.isOpen;
    this.link = link;
    this.isOpen = true;
    const gen = ++this._gen;
    const uri = `spotify:${link.type}:${link.id}`;
    this.onChange();
    if (same && this.el.querySelector('iframe')?.isConnected) {
      this.ctl.loadUri(uri);
      if (play) this.ctl.play();
      return;
    }
    this._drop();
    const node = document.createElement('div');
    this.el.replaceChildren(node);
    try {
      const api = await loadApi();
      if (gen !== this._gen || !this.isOpen) return;
      api.createController(node, { uri, width: '100%', height: 152, theme: 'dark' }, (ctl) => {
        if (gen !== this._gen || !this.isOpen) return void ctl.destroy?.();
        this.ctl = ctl;
        ctl.addListener('ready', () => play && ctl.play());
        ctl.addListener('playback_update', (e) => this._set(!e?.data?.isPaused));
      });
    } catch {
      if (gen !== this._gen || !this.isOpen) return;
      // without the script the plain frame still works, but it cannot tell when it plays
      const f = document.createElement('iframe');
      f.src = `https://open.spotify.com/embed/${link.type}/${link.id}?utm_source=generator&theme=0`;
      f.title = 'Player Spotify';
      f.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
      f.height = '152';
      this.el.replaceChildren(f);
      this._set(true);
    }
  }

  _set(on) {
    if (on === this.playing) return;
    this.playing = on;
    this.onChange();
  }

  pause() {
    if (!this.isOpen) return;
    if (this.ctl) this.ctl.pause();
    else if (this.playing) this.close(); // the plain frame can only be removed
    this._set(false);
  }

  toggle() {
    this.ctl?.togglePlay?.();
  }

  _drop() {
    try {
      this.ctl?.destroy?.();
    } catch {}
    this.ctl = null;
    this.el.replaceChildren();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.playing = false;
    this._gen++;
    this._drop();
    this.onChange();
  }
}
