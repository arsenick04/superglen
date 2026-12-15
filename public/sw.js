// Superglen Smart PWA Service Worker (Paket 4):
// - Never caches version.json (VersionGuard must always see fresh builds).
// - Never caches MP4 cinematics (preserves iOS Safari range requests).
// - Two-tier cache:
//     1) SHELL_CACHE (versioned per deploy): HTML, manifest, icons, JSON indexes.
//     2) ASSET_CACHE (persists across deploys): content-hashed assets/*.js & *.css, 3D models, audio, portraits.
//        Unchanged vendor chunks (Rapier 4.2 MB, Three.js 768 KB) survive deploys with zero re-download;
//        obsolete hashed JS/CSS chunks are pruned automatically on activate.
// - Supports idle background warming of lazy code-split level chunks (`WARM_LEVELS` message) for full offline play.
const SHELL_CACHE = 'superglen-pwa-__BUILD_ID__';
const ASSET_CACHE = 'superglen-assets-v1';
const CORE_ASSETS = /*__CORE_ASSETS__*/[];
const LEVEL_CHUNKS = /*__LEVEL_CHUNKS__*/[];
const CACHEABLE = /\.(?:js|css|webp|png|jpg|svg|mp3|glb|hdr|woff2?|json|webmanifest)$/i;
const HASHED_BUNDLE = /\/assets\/[^/]+\.(?:js|css)$/i;
const BASE_SHELL = ['./', './manifest.webmanifest', './img/logo.webp', './icons/icon-192.png'];

let warming = false;

async function cacheIfMissing(cache, url) {
  try {
    const req = new Request(url, { credentials: 'same-origin' });
    const hit = await cache.match(req);
    if (hit) return;
    const res = await fetch(req);
    if (res.ok && res.type === 'basic') await cache.put(req, res);
  } catch {
    // Ignore transient network hiccups; retry next visit
  }
}

async function warmLevelChunks() {
  if (warming || !LEVEL_CHUNKS.length) return;
  warming = true;
  try {
    const cache = await caches.open(ASSET_CACHE);
    const batchSize = 3;
    for (let i = 0; i < LEVEL_CHUNKS.length; i += batchSize) {
      const slice = LEVEL_CHUNKS.slice(i, i + batchSize);
      await Promise.all(slice.map((u) => cacheIfMissing(cache, u)));
    }
  } finally {
    warming = false;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const shell = await caches.open(SHELL_CACHE);
        await shell.addAll(BASE_SHELL);
      } catch {
        // tolerate partial precache
      }
      if (CORE_ASSETS.length) {
        try {
          const assets = await caches.open(ASSET_CACHE);
          await Promise.all(CORE_ASSETS.map((u) => cacheIfMissing(assets, u)));
        } catch {
          // tolerate partial precache
        }
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k !== SHELL_CACHE && k !== ASSET_CACHE)
          .map((k) => caches.delete(k)),
      );
      // Prune stale hashed JS/CSS chunks from previous deploys while preserving unchanged vendor chunks & media.
      const keep = new Set([...CORE_ASSETS, ...LEVEL_CHUNKS].map((u) => new URL(u, self.location.href).pathname));
      if (keep.size > 0) {
        try {
          const assets = await caches.open(ASSET_CACHE);
          const reqs = await assets.keys();
          await Promise.all(
            reqs
              .filter((r) => {
                const p = new URL(r.url).pathname;
                return HASHED_BUNDLE.test(p) && !keep.has(p);
              })
              .map((r) => assets.delete(r)),
          );
        } catch {
          // ignore
        }
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'WARM_LEVELS') {
    event.waitUntil(warmLevelChunks());
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/version.json') || url.pathname.endsWith('/sw.js')) return;
  if (url.pathname.endsWith('.mp4')) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put(req, copy)).catch(() => undefined);
          }
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('./'))),
    );
    return;
  }

  if (url.pathname.endsWith('/audio/index.json') || url.pathname.endsWith('/audio/music/tracks.json')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put(req, copy)).catch(() => undefined);
          }
          return res;
        })
        .catch(() => caches.match(req)),
    );
    return;
  }

  if (!CACHEABLE.test(url.pathname)) return;
  const targetCache = HASHED_BUNDLE.test(url.pathname) || /\.(?:glb|webp|png|jpg|mp3|hdr|woff2?)$/i.test(url.pathname)
    ? ASSET_CACHE
    : SHELL_CACHE;

  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(targetCache).then((c) => c.put(req, copy)).catch(() => undefined);
        }
        return res;
      });
    }),
  );
});
