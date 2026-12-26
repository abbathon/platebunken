/**
 * Ready for a trip: the page and the pictures of her records, stored on the tablet. The worker
 * (src/ui/tablet-worker.js) keeps the page's own files and opens the page from them; the pictures are put in its
 * second store from here, since only the page knows her records. Whether it is ready is looked up, never assumed.
 */
const WORKER = "/nettbrett-sw.js", SCOPE = "/nettbrett", COVERS = "nettbrett-covers";

export interface Stored { files: number; lacks: number; covers: number; coversLack: number; safe: boolean; version: string; at: number }

let started: Promise<boolean> | null = null;
async function start(): Promise<boolean> {
  if (!("serviceWorker" in navigator) || !("caches" in globalThis)) return false;
  try {
    // The younger child's page leaves a worker for the whole address (public/sw.js). A tablet that has shown it
    // once, as with the icon before 0.9.70, would open his page when there is no network.
    for (const r of await navigator.serviceWorker.getRegistrations()) if (new URL(r.scope).pathname !== SCOPE) await r.unregister();
    for (const name of await caches.keys()) if (name.startsWith("platebunken-")) await caches.delete(name);
    await navigator.serviceWorker.register(WORKER, { scope: SCOPE, updateViaCache: "none" });
    return true;
  } catch { return false; }
}

const later = <T>(ms: number, value: T) => new Promise<T>((r) => setTimeout(r, ms, value));
function ask(worker: ServiceWorker): Promise<{ version: string; of: number; lacks: number } | null> {
  const c = new MessageChannel();
  const answer = new Promise<{ version: string; of: number; lacks: number }>((r) => { c.port1.onmessage = (e) => r(e.data); });
  worker.postMessage("ready?", [c.port2]);
  return Promise.race([answer, later(60_000, null)]);
}

/** Fetches the pictures that are not here, one at a time, and lets go of those of records taken down. How many are lacking. */
async function storeCovers(want: readonly string[]): Promise<number> {
  const cache = await caches.open(COVERS), urls = new Set(want.map((u) => new URL(u, location.origin).href));
  const have = new Set((await cache.keys()).map((r) => r.url));
  let lacks = 0;
  for (const u of urls) {
    if (have.has(u)) continue;
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(20_000) });
      if (r.ok && r.headers.get("content-type")?.startsWith("image/")) await cache.put(u, r);
      else { lacks++; await r.body?.cancel(); }
    } catch { lacks++; }
  }
  for (const u of have) if (!urls.has(u)) await cache.delete(u);
  return lacks;
}

/** Stores what is missing, and says how it stands. null: this browser cannot, or the worker is not in place yet. */
export async function store(covers: readonly string[]): Promise<Stored | null> {
  if (!await (started ??= start())) return null;
  try {
    const reg = await Promise.race([navigator.serviceWorker.ready, later(60_000, null)]);
    const got = reg?.active && await ask(reg.active);
    if (!got) return null;
    const coversLack = await storeCovers(covers);
    // Granted without a question to a page that is installed as an app. Without it, a full tablet may throw it out.
    const safe = await navigator.storage?.persist?.() ?? false;
    return { files: got.of, lacks: got.lacks, version: got.version, covers: covers.length, coversLack, safe, at: Date.now() };
  } catch { return null; }
}
