// ============================================================================
// INSTALL THE GAME — one tap where the browser allows it (Android, Chrome, Edge),
// illustrated steps for the exact device everywhere else.
// The early "beforeinstallprompt" event is caught by a tiny script in index.html.
// ============================================================================

const ua = navigator.userAgent;

export function detectDevice() {
  const touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  let os = 'linux';
  if (/iPhone|iPad|iPod/.test(ua) || touchMac) os = 'ios';
  else if (/Android/.test(ua)) os = 'android';
  else if (/Windows/.test(ua)) os = 'windows';
  else if (/Macintosh/.test(ua)) os = 'mac';
  let browser = 'chrome';
  if (/FBAN|FBAV|Instagram|Line\/|TikTok|musical_ly|Snapchat|GSA\//.test(ua)) browser = 'inapp';
  else if (/SamsungBrowser/.test(ua)) browser = 'samsung';
  else if (/Edg(e|A|iOS)?\//.test(ua)) browser = 'edge';
  else if (/OPR\/|Opera/.test(ua)) browser = 'opera';
  else if (/Firefox|FxiOS/.test(ua)) browser = 'firefox';
  else if (/CriOS/.test(ua)) browser = 'chrome';
  else if (/Safari/.test(ua) && !/Chrome|Chromium/.test(ua)) browser = 'safari';
  return { os, browser, ipad: /iPad/.test(ua) || touchMac };
}

export const isInstalled = () =>
  !!navigator.standalone || ['standalone', 'fullscreen', 'minimal-ui'].some((m) => window.matchMedia(`(display-mode: ${m})`).matches && (m !== 'fullscreen' || !document.fullscreenElement));

const SHARE = '<svg class="ia-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4M6 11H5v10h14V11h-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const DOTS = '<svg class="ia-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>';
const HDOTS = '<svg class="ia-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
const DOWN = '<svg class="ia-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H4zM9 20h6M12 8v5M9.5 11l2.5 2.5 2.5-2.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export const OS_NAMES = { ios: 'iPhone e iPad', android: 'Android', windows: 'Windows', mac: 'Mac', linux: 'Linux e Chromebook' };

export function installSteps(os, browser) {
  if (browser === 'inapp' && (os === 'ios' || os === 'android')) {
    return [`Sei dentro il browser di un'altra app: da qui non si può installare.`, `Tocca ${HDOTS} e scegli <b>Apri nel browser</b> (oppure copia il link).`, `Nel ${os === 'ios' ? 'browser Safari' : 'browser Chrome'} premi di nuovo <b>Installa app</b>.`];
  }
  if (os === 'ios') {
    return [
      `Tocca <b>Condividi</b> ${SHARE}${browser === 'safari' ? ', nella barra di Safari. Se non la vedi, tocca prima ' + HDOTS : ' nella barra del browser'}.`,
      'Scorri l\'elenco e tocca <b>Aggiungi alla schermata Home</b>.',
      'Lascia acceso <b>Apri come app web</b>, se compare, e tocca <b>Aggiungi</b>.',
      'Apri <b>Calvanico</b> dalla schermata Home: parte a tutto schermo.',
    ];
  }
  if (os === 'android') {
    if (browser === 'firefox') return [`Tocca ${DOTS} in basso o in alto a destra.`, 'Tocca <b>Installa</b> o <b>Aggiungi a schermata Home</b>.', 'Conferma e apri <b>Calvanico</b> dalla Home.'];
    if (browser === 'samsung') return ['Tocca il menu con le <b>tre linee</b> in basso a destra.', 'Tocca <b>Aggiungi pagina a</b>, poi <b>Schermata Home</b>.', 'Conferma con <b>Aggiungi</b>.'];
    return [`Tocca ${DOTS} in alto a destra.`, 'Tocca <b>Installa app</b> o <b>Aggiungi a schermata Home</b>.', 'Tocca <b>Installa</b>: trovi l\'icona tra le tue app.'];
  }
  if (os === 'windows') {
    if (browser === 'firefox' || browser === 'opera') return ['Apri questa pagina con <b>Microsoft Edge</b>, che c\'è già su Windows, o con <b>Chrome</b>.', 'Premi di nuovo <b>Installa app</b>.', 'Troverai il gioco nel menu Start.'];
    if (browser === 'edge') return [`Premi ${HDOTS} in alto a destra.`, 'Vai su <b>Altri strumenti</b> (o <b>App</b>) e scegli <b>Installa questo sito come app</b>.', 'Premi <b>Installa</b> e spunta <b>Aggiungi alla barra delle applicazioni</b>.'];
    return [`Premi l'icona ${DOWN} a destra nella barra dell'indirizzo.`, `Se non c'è: ${DOTS}, poi <b>Trasmetti, salva e condividi</b>, poi <b>Installa pagina come app</b>.`, 'Premi <b>Installa</b>: il gioco appare sul desktop e nel menu Start.'];
  }
  if (os === 'mac') {
    if (browser === 'safari') return ['Nella barra dei menu apri <b>File</b>.', 'Scegli <b>Aggiungi al Dock</b> (serve macOS Sonoma o più recente).', 'Premi <b>Aggiungi</b> e apri il gioco dal Dock.'];
    if (browser === 'firefox') return ['Apri questa pagina con <b>Safari</b> o <b>Chrome</b>.', 'Premi di nuovo <b>Installa app</b>.'];
    return [`Premi l'icona ${DOWN} a destra nella barra dell'indirizzo.`, `Se non c'è: ${DOTS}, poi <b>Trasmetti, salva e condividi</b>, poi <b>Installa pagina come app</b>.`, 'Premi <b>Installa</b>: il gioco appare nel Launchpad.'];
  }
  return [`In Chrome, Chromium o Edge premi l'icona ${DOWN} nella barra dell'indirizzo.`, `Se non c'è: ${DOTS}, poi <b>Installa pagina come app</b>.`, 'Premi <b>Installa</b>: il gioco appare tra le applicazioni.'];
}

let sheet = null;
let lastFocus = null;

function closeSheet() {
  sheet?.classList.remove('is-on');
  lastFocus?.focus?.();
}

function openSheet(os) {
  const dev = detectDevice();
  const cur = os || dev.os;
  if (!sheet) {
    sheet = document.createElement('div');
    sheet.className = 'ia-overlay';
    document.body.appendChild(sheet);
    sheet.addEventListener('click', (e) => {
      if (e.target === sheet || e.target.closest('[data-ia-close]')) return closeSheet();
      const t = e.target.closest('[data-ia-os]');
      if (t) return openSheet(t.dataset.iaOs);
      if (e.target.closest('[data-ia-go]')) {
        closeSheet();
        startInstall();
      }
      return undefined;
    });
    sheet.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') closeSheet();
    });
  }
  if (!sheet.classList.contains('is-on')) lastFocus = document.activeElement;
  const mine = cur === dev.os;
  const steps = installSteps(cur, mine ? dev.browser : cur === 'ios' || cur === 'mac' ? 'safari' : 'chrome');
  sheet.innerHTML = `
    <div class="ia-sheet" role="dialog" aria-modal="true" aria-labelledby="ia-title">
      <div class="ia-top"><img src="./assets/icons/icon-192.png" alt="" width="56" height="56" /><div><h2 id="ia-title">Installa il gioco</h2><p>${mine ? `Hai aperto il gioco da ${dev.os === 'ios' ? (dev.ipad ? 'un iPad' : 'un iPhone') : OS_NAMES[dev.os]}. Fai così:` : `Passaggi per ${OS_NAMES[cur]}:`}</p></div>
        <button type="button" class="ia-x" data-ia-close aria-label="Chiudi">✕</button></div>
      ${mine && window.__installPrompt ? '<button type="button" class="ia-main" data-ia-go>Installa ora</button><p class="ia-or">oppure a mano:</p>' : ''}
      <ol>${steps.map((s) => `<li><span>${s}</span></li>`).join('')}</ol>
      <div class="ia-tabs" role="group" aria-label="Altri dispositivi">${Object.entries(OS_NAMES).map(([k, n]) => `<button type="button" data-ia-os="${k}" aria-pressed="${k === cur}">${n}</button>`).join('')}</div>
    </div>`;
  sheet.classList.add('is-on');
  sheet.querySelector('.ia-main, .ia-x').focus();
}

export async function startInstall() {
  const p = window.__installPrompt;
  if (p) {
    window.__installPrompt = null; // the browser accepts it only once
    try {
      p.prompt();
      const r = await p.userChoice;
      if (r?.outcome === 'accepted') refresh(true);
    } catch {
      openSheet();
    }
    return;
  }
  openSheet();
}

function refresh(done = false) {
  const hide = done || isInstalled();
  document.querySelectorAll('.js-install-app').forEach((b) => (b.style.display = hide ? 'none' : ''));
}

export function initInstall() {
  document.querySelectorAll('.js-install-app').forEach((b) => b.addEventListener('click', () => startInstall()));
  window.addEventListener('appinstalled', () => refresh(true));
  refresh();
  if ('serviceWorker' in navigator && window.isSecureContext) {
    const reg = () => navigator.serviceWorker.register('./sw.js').catch(() => {});
    if (document.readyState === 'complete') reg();
    else window.addEventListener('load', reg);
  }
}

initInstall();
