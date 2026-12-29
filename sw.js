// Keeps the whole app on the device, so it opens with no signal.
// Raise V with every change; the new files are used the next time the app opens.
const V = 'talks-10';
const FILES = ['./', 'index.html', 'styles.css', 'config.js', 'parse.js', 'sample.js', 'files.js', 'app.js', 'lib/pdf.min.js', 'lib/pdf.worker.min.js', 'font.woff2', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('talks-') && k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const page = e.request.mode === 'navigate';
  if (page) e.waitUntil(repair());
  e.respondWith(caches.open(V).then((c) => c.match(page ? 'index.html' : e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
// Another app on the same address can clear this copy, so put back anything missing each time the app opens.
async function repair() {
  const c = await caches.open(V);
  for (const f of FILES) if (!(await c.match(f))) await c.add(new Request(f, { cache: 'reload' })).catch(() => { });
}
