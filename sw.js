const CACHE_NAME = "islamic-app-v2.1.2";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./app.js?v=2.1.2",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png"
];

// 1. INSTALL & CACHE ASET INTI
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        CORE_ASSETS.map((asset) => cache.add(asset))
      )
    )
  );
  self.skipWaiting();
});

// 2. ACTIVATE & HAPUS CACHE VERSI LAMA
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      )
    )
  );
  self.clients.claim();
});

// 3. FETCH HANDLER (HYBRID OFFLINE-READY & SAFE STREAMING)
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);

  // Jangan intersepsi skema non-http(s) atau audio streaming (.mp3) agar Qari/Adzan lancar
  if (!url.protocol.startsWith("http")) return;
  if (url.pathname.endsWith(".mp3") || event.request.headers.get("range")) return;

  // Strategi Cache-First + Background Revalidate untuk aset lokal (HTML, JS, Icon, Manifest)
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(event.request, { ignoreSearch: false }).then((cachedResponse) => {
        const networkFetch = fetch(event.request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              const responseClone = networkResponse.clone();
              caches.open(CACHE_NAME).then((cache) => {
                cache.put(event.request, responseClone);
              });
            }
            return networkResponse;
          })
          .catch(async () => {
            if (cachedResponse) return cachedResponse;
            if (event.request.mode === "navigate") {
              return (await caches.match("./index.html")) || new Response("Offline", { status: 503 });
            }
            return new Response("", { status: 503, statusText: "Offline / Unavailable" });
          });

        return cachedResponse || networkFetch;
      })
    );
    return;
  }

  // Strategi Network-First untuk API eksternal & CDN font/CSS (eQuran, MyQuran, Aladhan, Tailwind, Google Fonts)
  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (networkResponse && (networkResponse.status === 200 || networkResponse.type === "opaque")) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }
        return networkResponse;
      })
      .catch(async () => {
        const cached = await caches.match(event.request);
        if (cached) return cached;
        return new Response("", { status: 503, statusText: "Offline / Unavailable" });
      })
  );
});
