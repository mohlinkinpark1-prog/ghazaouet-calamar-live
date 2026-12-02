/* Calamar Live — service worker : l'appli s'ouvre sans réseau.
   Coquille de l'appli en cache ; les données météo restent dans le navigateur
   (dernières données réelles, avec leur heure). Les API ne sont jamais mises en cache ici. */
const CACHE = 'gcl-shell-v5.0.0';
const SHELL = ['./', './index.html', './assets/css/style.css?v=5.0.0', './assets/js/engine.js?v=5.0.0',
  './assets/js/astro.js?v=5.0.0', './assets/js/app.js?v=5.0.0', './assets/icon.svg', './assets/icon-512.png', './manifest.webmanifest'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // API : réseau direct
  // Réseau d'abord (version fraîche), cache en secours hors connexion.
  e.respondWith(fetch(e.request).then(r => {
    const copy = r.clone();
    caches.open(CACHE).then(c => c.put(e.request, copy));
    return r;
  }).catch(() => caches.match(e.request).then(m => m || caches.match('./index.html'))));
});
