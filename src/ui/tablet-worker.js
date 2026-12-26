/**
 * The older child's tablet with no network: this keeps the page on the tablet and opens it from there
 * (docs/plans/2026-12-25-tablet.md, "In flight mode"). Its scope is /nettbrett, so it never touches a kiosk's page.
 *
 *  - The page itself comes from the server when that answers, so a release is seen at once. When it does not
 *    answer in three seconds, or a proxy says that it is down, the stored page opens.
 *  - A newer page is shown only when its own files came with it. Else the stored one, which is whole.
 *  - What the server says no to is not hidden: a tablet that is not set up is told so.
 *  - `/api/` is never touched. The page itself remembers what it needs (tabletKept.ts).
 *
 * The build fills in the two names below (vite.tablet.config.ts). Any change in a file gives another version, and
 * a version is taken into use when all of it is stored.
 */
const VERSION = "__VERSION__";
const FILES = __FILES__;
const PAGE = "/nettbrett";
const STORE = `nettbrett-${VERSION}`;
/** Filled by the page, which knows her records (tabletTrip.ts). */
const COVERS = "nettbrett-covers";
const WAIT_MS = 3000;

const all = [...FILES, PAGE];
const assetsIn = (html) => [...new Set([...html.matchAll(/(?:src|href)="\.?(\/assets\/[^"]+)"/g)].map((m) => m[1]))];

async function missing(cache) {
  const there = await Promise.all(all.map((f) => cache.match(f, { ignoreVary: true })));
  return all.filter((_, i) => !there[i]);
}

/** Stores what is not there yet. Throws when something cannot be had: then nothing is taken into use. */
async function fill() {
  const cache = await caches.open(STORE);
  await Promise.all((await missing(cache)).map(async (path) => {
    const r = await fetch(new Request(path, { cache: "reload" }));
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    // A release between the worker and the page: this page belongs to the next worker.
    if (path === PAGE && !assetsIn(await r.clone().text()).every((a) => FILES.includes(a))) throw new Error("another version's page");
    await cache.put(path, r);
  }));
}

self.addEventListener("install", (e) => { e.waitUntil(fill().then(() => self.skipWaiting())); });

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((n) => n.startsWith("nettbrett-") && n !== STORE && n !== COVERS).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

/** The page asks whether all of it is here. What has gone is fetched again first, if it can be. */
self.addEventListener("message", (e) => {
  if (e.data !== "ready?" || !e.ports[0]) return;
  e.waitUntil(fill().catch(() => {}).then(async () => {
    const lacks = await missing(await caches.open(STORE));
    e.ports[0].postMessage({ version: VERSION, of: all.length, lacks: lacks.length });
  }));
});

/** The server's page, or null when it cannot be used: the server is down, or the page is newer and came without its files. */
async function fromServer(req, cache) {
  const r = await fetch(req);
  if (r.status >= 500) return null;
  if (!r.ok) return r;
  for (const a of assetsIn(await r.clone().text())) {
    if (await cache.match(a, { ignoreVary: true })) continue;
    const file = await fetch(a);
    if (!file.ok) return null;
    await cache.put(a, file);
  }
  return r;
}

async function openPage(req) {
  const cache = await caches.open(STORE), stored = await cache.match(PAGE, { ignoreVary: true });
  if (!stored) return fetch(req);
  const answers = [fromServer(req, cache).catch(() => null)];
  // An address with something after it is for the server (her profile, or the page asking to be told anew): no hurry.
  if (!new URL(req.url).search) answers.push(new Promise((r) => setTimeout(r, WAIT_MS, null)));
  return (await Promise.race(answers)) ?? stored;
}

async function openFile(req) {
  for (const name of [STORE, COVERS]) {
    const hit = await (await caches.open(name)).match(req, { ignoreVary: true });
    if (hit) return hit;
  }
  return fetch(req);
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  e.respondWith(e.request.mode === "navigate" ? openPage(e.request) : openFile(e.request));
});
