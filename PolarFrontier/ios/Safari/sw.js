'use strict';
const root = self.registration.scope;
const prefix = 'polar-frontier:' + root + ':';
const version = prefix + '__REVISION__';
const paths = /* ASSET_LIST */[];
const assets = new Set(paths.map(path => new URL(path, root).href));

self.addEventListener('install', event => {
  // A failed fetch leaves the preceding complete game active. Allow the
  // browser to activate the new worker after the open match has closed.
  event.waitUntil((async () => {
    const cache = await caches.open(version);
    await cache.addAll([...assets].map(url => new Request(url, {cache: 'reload'})));
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== version);
    await Promise.all(old.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  url.hash = '';
  const key = url.href === root ? new URL('index.html', root).href : url.href;
  if (!assets.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(version);
    return await cache.match(key, {ignoreVary: true}) || fetch(event.request);
  })());
});
