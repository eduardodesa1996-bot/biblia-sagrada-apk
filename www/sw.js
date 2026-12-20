// Service worker: guarda o esqueleto do app (HTML/CSS/JS) para abrir sem internet.
// O texto bíblico em si é guardado pelo app em localStorage quando você baixa um livro.
const CACHE = "biblia-sagrada-v1";
const SHELL = ["index.html", "styles.css", "app.js", "books-fallback.js", "manifest.webmanifest", "assets/icon.svg"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  // API da Bíblia: sempre rede (o app faz o cache offline em localStorage).
  if (url.hostname.includes("bolls.life")) return;
  if (e.request.method !== "GET") return;
  e.respondWith(
    caches.match(e.request).then(
      (cached) =>
        cached ||
        fetch(e.request).then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
          return res;
        })
    ).catch(() => caches.match("index.html"))
  );
});
