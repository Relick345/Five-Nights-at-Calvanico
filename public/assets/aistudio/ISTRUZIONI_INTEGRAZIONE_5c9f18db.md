# Modulo Spotify / Muro dei Dischi — Guida di Integrazione

Questa cartella contiene **solo** la parte Spotify / Musica Lobby (*Muro dei Dischi*, player stile Spotify in basso, testi sincronizzati stile Lyrics Canvas, importazione `.lrc`, e brani inclusi) estratta dal gioco.

## Contenuto della cartella
- **`record_wall_bundle.js`** *(Consigliato — File Unico)*: contiene **sia il codice JS sia tutto il CSS** (auto-iniettato al caricamento). Ti basta copiare questo singolo file in `public/js/record_wall.js`!
- **`record_wall.js`** + **`record_wall.css`**: versione separata, se preferisci aggiungere gli stili a mano nel tuo `public/css/style.css`.
- **`assets/aistudio/test_69ce63a5.mp3`**: traccia audio locale usata dal brano FNAF 1.
- **`assets/logo.png`**: copertina e logo del Muro dei Dischi.

---

## Come integrarlo in un'altra versione del gioco (4 passaggi)

### 1. Copia i file
- Copia `record_wall_bundle.js` dentro `public/js/record_wall.js` (oppure `record_wall.js` in `public/js/` + incolla `record_wall.css` in fondo a `public/css/style.css`).
- Assicurati che `public/assets/aistudio/test_69ce63a5.mp3` e `public/assets/logo.png` esistano.

### 2. Aggiungi il pulsante in `public/index.html`
Nell'`importmap` (se presente), aggiungi:
```json
"./js/record_wall.js": "./js/record_wall.js?v=20261220h"
```
Nella barra in alto della lobby (`<div class="nav-right">`), aggiungi il pulsante:
```html
<button type="button" id="open-record-wall-btn" class="nav-music-btn" title="Apri Muro dei Dischi · Musica Lobby">
  <span class="nav-music-disc" aria-hidden="true"></span>
  <span class="nav-music-lbl">Musica</span>
</button>
```

### 3. Aggiungi il toggle musica esterna in `public/js/audio.js`
Aggiungi la variabile e la funzione esportata:
```js
let externalLobbyMusicActive = false;

export function setExternalLobbyMusicActive(active) {
  externalLobbyMusicActive = !!active;
  if (audioCtx && lastMusicScreen === 'lobby') {
    const t = audioCtx.currentTime;
    if (droneGain) smoothParam(droneGain.gain, externalLobbyMusicActive ? 0.002 : 0.024, t, 0.28);
    if (windGain) smoothParam(windGain.gain, externalLobbyMusicActive ? 0.002 : 0.008, t, 0.28);
  }
}
```
E dentro `updateHorrorMusic(...)`, all'inizio del blocco `if (screen === 'lobby')`, aggiungi:
```js
if (externalLobbyMusicActive) return;
```

### 4. Collega `RecordWallManager` in `public/js/main.js`
1. In cima al file:
```js
import { RecordWallManager } from './record_wall.js';
import { setExternalLobbyMusicActive } from './audio.js'; // aggiungi all'import esistente da ./audio.js
```
2. Variabili di stato:
```js
let recordWall = null;
let lastRwScreen = '';
let lastRwTab = '';
```
3. Inizializzazione (in `init()`):
```js
recordWall = new RecordWallManager({
  isMutedFn: () => getMuted(),
  onExternalAudioChange: (active) => setExternalLobbyMusicActive(active),
});
```
4. Bottone + Mute + ESC + Loop `animate`:
```js
// Bottone Musica nella navbar
if ($('open-record-wall-btn')) {
  $('open-record-wall-btn').onclick = () => {
    if (screen !== 'lobby') return;
    ensureAudio();
    playTone(580, 0.05, 'sine', 0.08);
    if (recordWall?.isOpen) recordWall.close();
    else recordWall?.open();
  };
}

// Nel click di mute-btn:
recordWall?.setMuted(getMuted());

// Nel gestore Escape in lobby:
if (recordWall?.handleEscape()) { e.preventDefault(); return; }

// Nel loop animate():
if (recordWall && (lastRwScreen !== screen || lastRwTab !== lobbyNavTab)) {
  lastRwScreen = screen;
  lastRwTab = lobbyNavTab;
  recordWall.setScreen(screen, lobbyNavTab);
}
```
