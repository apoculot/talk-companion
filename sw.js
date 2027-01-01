// Keeps the whole app on the device, so it opens with no signal.
// V and SUMS are written by build.py; run it before every publish.
const V = 'talks-2.1';
const SUMS = {"./": "bbdc0db3533c67cf", "index.html": "bbdc0db3533c67cf", "styles.css": "214b857a46b560c4", "config.js": "e53818057f88d8de", "parse.js": "fba667297b63d0f8", "sample.js": "a81b9be4842c5b51", "files.js": "5c2c874a2edc6eab", "app.js": "f51975f853479aac", "lib/pdf.min.js": "978fd1b2d134a98e", "lib/pdf.worker.min.js": "38cde5311957b86b", "font.woff2": "0a86f2809c02d36f", "manifest.webmanifest": "0056b7fb21736049", "icon-192.png": "6536495ff07dd4da", "icon-512.png": "e3617ce95f2510b7", "icon-maskable-512.png": "3ae71e5a349a6ef6", "apple-touch-icon.png": "230e9d9198b62789"};
const FILES = ['./', 'index.html', 'styles.css', 'config.js', 'parse.js', 'sample.js', 'files.js', 'app.js', 'lib/pdf.min.js', 'lib/pdf.worker.min.js', 'font.woff2', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
// GitHub may hand out an older copy of a file for some minutes after a change, whatever address is used. So every file is
// compared with its fingerprint. If one is still old, nothing is kept, the version in use stays, and the app tries again later.
async function get(f) {
  const r = await fetch(new Request(f + (f.includes('?') ? '&' : '?') + 'v=' + V, { cache: 'reload' })); if (!r.ok) throw new Error(f + ' ' + r.status);
  const sum = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await r.clone().arrayBuffer()))].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 16);
  if (sum !== SUMS[f]) throw new Error(f + ' is still the old one');
  return r;
}
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const got = await Promise.all(FILES.map(async (f) => [f, await get(f)])), c = await caches.open(V);
    await Promise.all(got.map(([f, r]) => c.put(f, r)));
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
