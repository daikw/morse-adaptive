// Bump the revision whenever any shell file changes. Activate after old tabs close.
const prefix = 'morse-adaptive-shell-';
const revision = prefix + '20261214-3';
const root = new URL('./', self.location.href);
const files = ['./','style.css','app.mjs','core.mjs','words.mjs','deck.mjs','audio.mjs'];
const urls = files.map(file => new URL(file, root).href);
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(revision);
  await cache.addAll(urls.map(url => new Request(url, {cache:'reload',redirect:'error'})));
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith(prefix) && key !== revision) await caches.delete(key);
  }
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== root.origin) return;
  if (request.mode === 'navigate' && url.pathname === root.pathname + 'index.html') url.pathname = root.pathname;
  url.search = '';
  if (!urls.includes(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(revision);
    return (await cache.match(url.href)) || fetch(request);
  })());
});
