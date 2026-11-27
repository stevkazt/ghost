/* Offline copy of the game (build 29). Network first: while the Mac's server answers, every reload gets the newest files
   (and refreshes the copy); without it, the copy is used. Needs a secure page (HTTPS or localhost).
   A new file the game loads must be added to FILES, or it is only kept after one online load. */
const CACHE = 'ghost-v1';
const FILES = ['game.html', 'index.html', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'src/game.js', 'src/game.css', 'src/world.js', 'src/ghost.js', 'src/expressions.js', 'src/audio.js', 'src/sheet.js', 'src/sheet.css',
  'levels/index.js'];
const WAIT = 2500;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const net = fetch(req, { cache: 'no-store' }).then((res) => { if (res.ok) c.put(req, res.clone()); return res; });
    net.catch(() => {});
    const timeout = new Promise((r) => setTimeout(r, WAIT));
    try {
      const res = await Promise.race([net, timeout]);
      if (res) return res;
    } catch (_) { /* offline: use the copy */ }
    const hit = await c.match(req, { ignoreSearch: true });
    if (hit) return hit;
    return net;
  })());
});
