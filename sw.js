const CACHE = "dictation-pad-v3";
const CDN = "dictation-cdn-v1"; // library + wasm runtime, kept across app updates
const ASSETS = ["./", "./index.html", "./worker.js", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== CDN && k !== "transformers-cache").map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);

  // Speech library and its wasm engine: cache-first, so the app runs offline.
  if (url.hostname === "cdn.jsdelivr.net") {
    e.respondWith(caches.open(CDN).then(async (c) => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.status === 200) c.put(e.request, res.clone());
      return res;
    }));
    return;
  }

  // Everything else cross-origin (model files) is handled by transformers.js's own cache.
  if (url.origin !== location.origin) return;

  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => {
      const net = fetch(e.request)
        .then((res) => {
          if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
          return res;
        })
        .catch(() => hit || caches.match("./index.html"));
      return hit || net;
    })
  );
});
