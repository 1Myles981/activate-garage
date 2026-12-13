// Change the cache version when updating the offline bundle.
const cacheName = 'garage-offline-v37';
const models = ['car', 'renault', 'armor', 'ultimate', 'supreme'];
const files = [
  './', './engine.js?v=3', './wind.js?v=1', './dashboard.js?v=4', './activate.js?v=6', './settings.js?v=6', './garage.js?v=23', './studio.js?v=3.1', './studio-outline.js?v=1', './intake.js?v=12', './intake.css?v=17', './manifest.webmanifest', './icon.png',
  ...models.map(model => './' + model + '.webp')
];
const home = new URL('./', self.registration.scope);
const intake = new URL('./intake-styles.html', home);
const cleanIntakePath = new URL('./intake-styles', home).pathname;
const urls = new Set([...files.map(file => new URL(file, home).href), intake.href]);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(files.map(file => new Request(new URL(file, home), {cache:'reload'})));
    const response = await fetch(intake, {cache:'reload'});
    if (!response.ok) throw new Error('Could not cache the intake page');
    // The host redirects .html to a clean URL. Store a reusable navigation response.
    const page = response.redirected
      ? new Response(await response.text(), {headers:{'Content-Type':'text/html; charset=utf-8'}})
      : response;
    await cache.put(intake.href, page);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const old = keys.filter(key => key.startsWith('garage-offline-') && key !== cacheName);
    await Promise.all(old.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== home.origin) return;
  const isHome = url.pathname === home.pathname || url.pathname === home.pathname + 'index.html';
  const isIntake = url.pathname === intake.pathname || url.pathname === cleanIntakePath;
  const key = isHome ? home.href : isIntake ? intake.href : url.href;
  if (!urls.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    if ((isHome || isIntake) && request.mode === 'navigate') {
      try {
        const response = await fetch(request, {cache:'no-cache'});
        if (response.status < 500) return response;
      } catch {
        // Use the installed copy when the network is unavailable.
      }
      return await cache.match(key) || Response.error();
    }
    const match = await cache.match(key);
    if (match) return match;
    const response = await fetch(request);
    if (response.ok) await cache.put(key, response.clone()).catch(() => {});
    return response;
  })());
});
