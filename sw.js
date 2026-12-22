const CACHE_NAME = "ndaje-pwa-v26";
const CORE_ASSETS = [
  "./", "./index.html", "./manifest.json", "./icon.svg", "./icon-192.png", "./icon-512.png",
  "./tailwind.css", "./workspace.css", "./workspace.css?v=orbit-motion-10",
  "./workspace-art.svg", "./workspace-tools.js", "./orbit.js", "./orbit.js?v=orbit-motion-10",
  "./deliverables.js", "./vendor/supabase.js",
  "./vendor/inter-latin-400-normal.woff2", "./vendor/inter-latin-500-normal.woff2",
  "./vendor/inter-latin-600-normal.woff2", "./vendor/inter-latin-700-normal.woff2",
  "./vendor/inter-latin-800-normal.woff2"
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;       // Supabase API etc. : jamais interceptés
  if (url.pathname.startsWith("/api/")) return;     // l'IA n'est jamais mise en cache

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(async () => {
        const hit = await caches.match(req, { ignoreSearch: req.mode === "navigate" });
        if (hit) return hit;
        if (req.mode === "navigate") return caches.match("./index.html", { ignoreSearch: true });
        return Response.error();
      })
  );
});
