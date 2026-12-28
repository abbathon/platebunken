// The kiosk's worker (public/sw.js): which page stands on the wall when the server is away.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const SOURCE = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const ORIGIN = "https://kiosk.example";

/** The worker with a cache in memory, and a server that answers what `net` says. */
function worker(net: (path: string) => Response) {
  const stores = new Map<string, Map<string, Response>>();
  const key = (r: Request | string) => new URL(typeof r === "string" ? r : r.url, ORIGIN).href;
  const caches = {
    // Opening the cache takes a moment in a browser, and the page has begun to read the answer by then.
    open: async (name: string) => {
      await new Promise((r) => setTimeout(r, 2));
      const m = stores.get(name) ?? stores.set(name, new Map()).get(name)!;
      return {
        match: async (r: Request | string) => m.get(key(r))?.clone(),
        put: async (r: Request | string, res: Response) => { if (res.bodyUsed) throw new TypeError("body used"); m.set(key(r), res); },
        keys: async () => [...m.keys()].map((url) => ({ url })),
      };
    },
  };
  const on: Record<string, (e: unknown) => void> = {};
  const self = { addEventListener: (t: string, f: (e: unknown) => void) => { on[t] = f; }, location: { origin: ORIGIN }, clients: {}, skipWaiting() {} };
  const fetch = async (r: { url: string }) => net(new URL(r.url).pathname);
  runInNewContext(SOURCE, { self, caches, fetch, URL, Request, Response, Promise, Set });
  /** Go to a page as the browser does: what comes is read at once. */
  return async (path: string): Promise<string> => {
    let answer: Promise<Response> | null = null;
    const more: Promise<unknown>[] = [];
    on.fetch!({ request: { method: "GET", mode: "navigate", url: ORIGIN + path }, respondWith: (p: Promise<Response>) => { answer = p; }, waitUntil: (p: Promise<unknown>) => more.push(p) });
    const text = await (await answer!).text();
    await Promise.all(more);
    await new Promise((r) => setTimeout(r, 6));
    return text;
  };
}
const away = (): never => { throw new TypeError("Failed to fetch"); };

test("the server is away: the page is the last one it gave, not the first one ever stored", async () => {
  let release = "0.9.76", up = true;
  const go = worker(() => up ? new Response(release) : away());
  assert.equal(await go("/?profile=x"), "0.9.76");
  release = "0.9.77";
  assert.equal(await go("/?profile=x"), "0.9.77");
  up = false;
  assert.equal(await go("/?profile=x"), "0.9.77");
});

test("only his own page is kept for that: never /admin, a retro game or an error", async () => {
  let answer = () => new Response("home");
  const go = worker(() => answer());
  await go("/");
  answer = () => new Response("admin");
  await go("/admin");
  answer = () => new Response("game");
  await go("/games/play?id=1");
  answer = () => new Response("broken", { status: 500 });
  assert.equal(await go("/"), "broken", "the server's own error is not hidden");
  answer = away;
  assert.equal(await go("/"), "home");
});

test("a proxy that answers for a server that is away is the same as no answer", async () => {
  let answer = () => new Response("home");
  const go = worker(() => answer());
  await go("/");
  for (const status of [502, 503, 504]) {
    answer = () => new Response("Bad Gateway", { status });
    assert.equal(await go("/"), "home", String(status));
  }
});

test("nothing stored yet, and a proxy's error: the error, not an empty page", async () => {
  const go = worker(() => new Response("Bad Gateway", { status: 502 }));
  assert.equal(await go("/"), "Bad Gateway");
});
