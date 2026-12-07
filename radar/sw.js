/* Stock Radar V7.0 — static app-shell cache only. */
'use strict';
const CACHE_PREFIX = 'stock-radar-v7-static-';
const CACHE_NAME = CACHE_PREFIX + '1';
const APP_SHELL = ['./index.html', './manifest.json'];
const SCOPE_URL = self.registration.scope;
const INDEX_URL = new URL('./index.html', SCOPE_URL).href;
const STATIC_PATHS = new Set(APP_SHELL.map((path) => new URL(path, SCOPE_URL).pathname));

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL.map((path) => new URL(path, SCOPE_URL).href));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // MIS 與遠端 SSE 永不進入此快取。

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response && response.ok) await cache.put(INDEX_URL, response.clone());
        return response;
      } catch (error) {
        const fallback = await cache.match(INDEX_URL) || await cache.match(request, { ignoreSearch: true });
        if (fallback) return fallback;
        return new Response('離線且尚未快取台股雷達頁面。請先在線上開啟一次。', {
          status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      }
    })());
    return;
  }

  if (!STATIC_PATHS.has(url.pathname)) return; // 僅 index.html／manifest.json，其他 API 一律走網路。
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request, { ignoreSearch: true });
    try {
      const response = await fetch(request);
      if (response && response.ok && response.type !== 'opaque') {
        await cache.put(new URL(url.pathname, self.location.origin).href, response.clone());
      }
      return response;
    } catch (error) {
      if (cached) return cached;
      return new Response('離線資源尚未快取。', {
        status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
