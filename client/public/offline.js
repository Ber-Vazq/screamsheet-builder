// Opt-in only. IndexedDB, never the shared Cache API, holds the GM's private files.
// API responses, player links, query strings and cross-origin data bypass this worker.
self.addEventListener("install", (event) =>
  event.waitUntil(self.skipWaiting()),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || url.search)
    return;
  if (
    !["/", "/index.html"].includes(url.pathname) &&
    !/^\/(?:assets|fonts)\//.test(url.pathname)
  )
    return;
  event.respondWith(
    fetch(req).catch(async (err) => {
      const cache = await caches.open("screamsheet-static-v1");
      const hit = await cache.match(
        url.pathname === "/index.html" ? "/" : url.pathname,
      );
      if (hit) return hit;
      throw err;
    }),
  );
});
