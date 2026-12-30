// Offline copies contain static pages only. Never cache live answers.
const NAME = "bag-10";
const FILES = ["privacy.html", "terms.html", "sources.html", "desks.html", "delete.js", "saved.html", "card.css", "logo.svg", "icon.svg", "styles.css", "font/overpass.woff2", ...["saved", "issuer", "airport", "keep", "result", "answers", "dom", "trip", "items", "desks", "when", "words", "liquids", "packing", "bag-questions", "airport-rules"].map((name) => `js/${name}.js`)];
const here = new URL("./", self.location).href;
const addresses = new Set(FILES.map((file) => here + file));

self.addEventListener("install", (event) => event.waitUntil(caches.open(NAME).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (event) => event.waitUntil(caches.keys().then((names) => Promise.all(names.filter((name) => name !== NAME).map((name) => caches.delete(name)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const opening = request.mode === "navigate" && request.url.startsWith(here);
  if (request.method !== "GET" || (!opening && !addresses.has(request.url))) return;
  event.respondWith(fetch(request).catch(async () => (await caches.match(opening && !addresses.has(request.url) ? `${here}saved.html` : request)) || Response.error()));
});
