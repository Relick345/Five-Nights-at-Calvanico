// Service worker of the installed app: always tries the network first, so updates arrive at once;
// the saved copy is used only when the connection is slow or missing.
const CACHE = 'fnc-v1';
const FIXED_HOSTS = ['cdn.jsdelivr.net', 'www.gstatic.com', 'fonts.gstatic.com']; // versioned files: never change

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('fnc-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

async function save(req, res) {
  if (!res || !res.ok || res.status === 206 || res.type === 'opaque') return;
  const c = await caches.open(CACHE);
  await c.put(req, res);
  if (Math.random() < 0.03) {
    const keys = await c.keys(); // old ?v= versions pile up: keep the newest entries only
    for (const k of keys.slice(0, Math.max(0, keys.length - 260))) await c.delete(k);
  }
}

function keep(e, req, res) {
  const job = save(req, res.clone()).catch(() => {});
  try {
    e.waitUntil(job);
  } catch {} // the page was already answered from the saved copy
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return;

  if (url.origin !== self.location.origin) {
    if (!FIXED_HOSTS.includes(url.hostname)) return;
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            keep(e, req, res);
            return res;
          })
      )
    );
    return;
  }
  if (/\/api\/|\/health|spotify-|\.(mp3|m4a|mp4|webm|ogg|wav)$/i.test(url.pathname)) return;

  const network = fetch(req).then((res) => {
    keep(e, req, res);
    return res;
  });
  e.respondWith(
    (async () => {
      const slow = new Promise((r) => setTimeout(r, 6000, null));
      const first = await Promise.race([network.catch(() => null), slow]);
      if (first) return first;
      const hit = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
      return hit || network;
    })()
  );
});
