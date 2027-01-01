// Keeps the whole app on the device, so it opens with no signal.
// With every change raise V and VER here, TC_VERSION in config.js and the number in version.json.
const V = 'talks-13', VER = '2.0';
const FILES = ['./', 'index.html', 'styles.css', 'config.js', 'parse.js', 'sample.js', 'files.js', 'app.js', 'lib/pdf.min.js', 'lib/pdf.worker.min.js', 'font.woff2', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
// GitHub may hand out an older copy of a file for some minutes after a change. The number in the address asks for the new one,
// and the check on config.js stops a mix of old and new files from being kept.
const get = (f) => fetch(new Request(f + (f.includes('?') ? '&' : '?') + 'v=' + V, { cache: 'reload' })).then((r) => { if (!r.ok) throw new Error(f + ' ' + r.status); return r; });
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const got = await Promise.all(FILES.map(async (f) => [f, await get(f)]));
    const cfg = await got.find((x) => x[0] === 'config.js')[1].clone().text();
    if (!cfg.includes(`'${VER}'`)) throw new Error('The new files are not all there yet.');
    const c = await caches.open(V); await Promise.all(got.map(([f, r]) => c.put(f, r)));
    await self.skipWaiting();
  })());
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
  for (const f of FILES) if (!(await c.match(f))) await get(f).then((r) => c.put(f, r)).catch(() => { });
}
