/* MeetLog service worker: makes the app open and work with no network.
 * - Pages: network-first, fall back to the cached copy (expo halls have bad wifi).
 * - Build assets (/_next/static, icons): cache-first; they are content-hashed.
 * Data never goes through here: it lives in IndexedDB on the phone.
 */
const VERSION = "v3";
const PAGE_CACHE = `meetlog-pages-${VERSION}`;
const ASSET_CACHE = `meetlog-assets-${VERSION}`;
const ROUTES = ["/", "/capture", "/contacts", "/contact", "/events", "/account"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGE_CACHE)
      .then((cache) => Promise.allSettled(ROUTES.map((r) => cache.add(r))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("meetlog-") && !k.endsWith(VERSION))
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(cacheFirst(req));
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(networkFirstPage(req, url));
    return;
  }

  // RSC payloads and other same-origin GETs: try network, fall back to cache.
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(PAGE_CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((r) => r || Response.error())),
  );
});

async function cacheFirst(req) {
  const cached = await caches.match(req);
  if (cached) return cached;
  const res = await fetch(req);
  if (res.ok) (await caches.open(ASSET_CACHE)).put(req, res.clone());
  return res;
}

async function networkFirstPage(req, url) {
  const cache = await caches.open(PAGE_CACHE);
  // Cache pages by path only; ?id=... is read on the client.
  const key = url.pathname;
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(key, res.clone());
    return res;
  } catch {
    return (await cache.match(key)) || (await cache.match("/")) || Response.error();
  }
}
