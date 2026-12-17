/* Keeps the app's own files on the phone so it opens at once, even offline.
 * Sheet data is never handled here: it goes straight to your Apps Script. */
const VERSION = 'mb-v13';
const SHELL = ['./', 'index.html', 'base.css', 'app.css', 'vendor/d3.min.js', 'shim.js', 'data.js', 'ui.js', 'log.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, {cache: 'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  /* Cache first, then update the copy in the background for next time */
  e.respondWith(caches.open(VERSION).then((c) => c.match(e.request, {ignoreSearch: true}).then((hit) => {
    const net = fetch(e.request).then((res) => { if (res && res.ok) c.put(e.request, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  })));
});
