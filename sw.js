// Minimal service worker for notifications + static caching
const CACHE = 'wl-v4.8';
const ASSETS = ['./icons/apple-touch-icon.png', './icons/icon-512.png', './icons/icon-192.png', './manifest.webmanifest', './','./index.html','./style.css','./print.css','./app.js','./data/plans.json','./data/devices.json'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)));
  self.skipWaiting();
});
self.addEventListener('activate', e => { self.clients.claim(); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then(r => r || fetch(e.request).then(resp => {
      const copy = resp.clone();
      caches.open(CACHE).then(c=>c.put(e.request, copy)).catch(()=>{});
      return resp;
    }).catch(()=>caches.match('./index.html')))
  );
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({type:'window'}).then(clients => {
    if (clients.length) return clients[0].focus();
    return self.clients.openWindow('./');
  }));
});
