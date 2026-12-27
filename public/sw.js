const CACHE_NAME = "mykart-shell-v2";
const SHELL_URLS = ["/", "/manifest.json", "/icon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_URLS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = req.url;
  // Never intercept API calls, Next.js dev/HMR/chunks, or RSC page transitions
  if (
    req.method !== "GET" ||
    url.includes("/api/") ||
    url.includes("/_next/") ||
    url.includes("_rsc=") ||
    req.headers.get("RSC") === "1"
  ) {
    return;
  }
  event.respondWith(
    fetch(req).catch(() =>
      caches.match(req).then((cached) => cached || caches.match("/"))
    )
  );
});
