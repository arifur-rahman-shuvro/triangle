// ত্রিভুজ service worker. Caches ONLY the public offline page and static build assets.
// Signed-in pages are never cached, so one student's data cannot be shown to another on a shared device.
const CACHE = "trivuz-v1";
const OFFLINE = "/offline-practice";

async function precache() {
  const cache = await caches.open(CACHE);
  const res = await fetch(OFFLINE, { cache: "reload" });
  if (!res.ok) throw new Error("offline page unavailable");
  const html = await res.clone().text();
  await cache.put(OFFLINE, res);
  const assets = [...new Set(html.match(/\/_next\/static\/[^"'\\\s)]+/g) || [])];
  await Promise.all(assets.map((a) => cache.add(a).catch(() => {})));
  // fonts referenced from the stylesheets (Bangla text must render offline)
  for (const css of assets.filter((a) => a.endsWith(".css"))) {
    const text = await (await fetch(css)).text();
    const fonts = [...text.matchAll(/url\(["']?([^"')]+\.woff2)["']?\)/g)].map((m) => new URL(m[1], new URL(css, self.location.origin)).pathname);
    await Promise.all(fonts.filter((f) => /bengali|latin-wght|inter-latin|KaTeX_(Main|Math)/i.test(f)).map((f) => cache.add(f).catch(() => {})));
  }
}

self.addEventListener("install", (e) => { e.waitUntil(precache().then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).catch(async () => (await caches.match(OFFLINE)) || Response.error()));
    return;
  }
  if (url.pathname.startsWith("/_next/static/") || /^\/icon[\w-]*\.(png|svg)$/.test(url.pathname)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    })));
  }
});
