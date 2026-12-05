// Writes out/sw.js. The app itself is cached on first visit; large engines are cached when first used.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

const root = "out";
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const files = walk(root).filter((f) => !f.endsWith("sw.js") && !f.endsWith(".map") && !f.endsWith(".DS_Store"));
const path = (f) => relative(root, f).split(sep).join("/");
// Route data (.txt) is skipped too: offline, the router falls back to loading the cached page.
const lazy = (f) => path(f).startsWith("vendor/") || (path(f).endsWith(".txt") && path(f) !== "robots.txt") || statSync(f).size > 4 * 1024 * 1024;
const hash = createHash("sha256");
for (const f of files.sort()) hash.update(f).update(readFileSync(f));
const urls = files.filter((f) => !lazy(f)).map((f) => encodeURI(`${base}/${path(f).replace(/(^|\/)index\.html$/, "$1")}`));

writeFileSync(
  join(root, "sw.js"),
  `const CACHE = "pocket-${hash.digest("hex").slice(0, 12)}";
const HEAVY = "pocket-engines-v1";
const BASE = ${JSON.stringify(base)};
const FILES = ${JSON.stringify(urls)};
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then(async (cache) => {
    for (let i = 0; i < FILES.length; i += 20) await cache.addAll(FILES.slice(i, i + 20).map((u) => new Request(u, { cache: "reload" })));
    await self.skipWaiting();
  }));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("pocket-") && k !== CACHE && k !== HEAVY).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || !url.pathname.startsWith(BASE + "/")) return;
  // A worker takes its address from the response. A copy without one keeps the "#params" the bundler passes in.
  const keep = (response) => (e.request.destination === "worker" ? new Response(response.body, response) : response);
  // Pages come from the network first, so an update shows on the next visit.
  // The saved copy answers when offline, when the server fails or after four slow seconds.
  if (e.request.mode === "navigate") {
    e.respondWith(caches.open(CACHE).then(async (cache) => {
      const saved = await cache.match(url.pathname.replace(/\\/?$/, "/"), { ignoreVary: true });
      const network = fetch(e.request);
      if (!saved) return network.catch(async (error) => {
        const missing = await cache.match(BASE + "/404.html");
        if (missing) return missing;
        throw error;
      });
      const slow = new Promise((resolve) => setTimeout(resolve, 4000, saved));
      return Promise.race([network.then((response) => (response.status >= 500 ? saved : response), () => saved), slow]);
    }));
    return;
  }
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const hit = await caches.match(e.request, { ignoreSearch: true, ignoreVary: true });
    if (hit) return keep(hit);
    const response = await fetch(e.request);
    if (response.status === 200 && /\\/(vendor|_next)\\//.test(url.pathname)) (await caches.open(HEAVY)).put(e.request, response.clone());
    return keep(response);
  }));
});
`,
);
console.log(`service worker precaches ${urls.length} files; ${files.length - urls.length} others are fetched when needed`);
