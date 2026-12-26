/** The tablet's worker (src/ui/tablet-worker.js), run with stores and a server that are made up here. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import vm from "node:vm";
import { FIXED } from "../../tabletFiles.ts";

const source = readFileSync(new URL("../../tablet-worker.js", import.meta.url), "utf8");
const ORIGIN = "https://home.example";
const html = (js: string) => `<!doctype html><script src="./assets/${js}"></script>`;
const pathOf = (r: string | Request) => new URL(typeof r === "string" ? r : r.url, ORIGIN).pathname;

class Store {
  kept = new Map<string, Response>();
  async match(r: string | Request) { return this.kept.get(pathOf(r))?.clone(); }
  async put(r: string | Request, res: Response) { this.kept.set(pathOf(r), res); }
}

/** One browser: its stores live on when a new version of the worker comes. */
function browser() {
  const stores = new Map<string, Store>();
  let answer: (path: string) => Response | Promise<Response> = () => { throw new TypeError("no network"); };
  const asked: string[] = [];
  const caches = {
    open: async (n: string) => { if (!stores.has(n)) stores.set(n, new Store()); return stores.get(n)!; },
    keys: async () => [...stores.keys()],
    delete: async (n: string) => stores.delete(n),
  };
  const install = async (version: string, files: string[]) => {
    const on: Record<string, (e: unknown) => void> = {};
    const self = { location: { origin: ORIGIN }, addEventListener: (t: string, f: (e: unknown) => void) => { on[t] = f; }, skipWaiting: async () => {}, clients: { claim: async () => {} } };
    class Req { url: string; constructor(u: string) { this.url = new URL(u, ORIGIN).href; } }
    // The three seconds are three milliseconds here.
    vm.runInNewContext(source.replace("__VERSION__", version).replace("__FILES__", JSON.stringify(files)), {
      self, caches, URL, Request: Req, Promise, setTimeout: (f: () => void, ms: number, ...a: unknown[]) => setTimeout(f, ms / 1000, ...a),
      fetch: async (r: string | Request) => { asked.push(pathOf(r)); return answer(pathOf(r)); },
    });
    const run = async (type: string, more = {}) => { let p: Promise<unknown> | undefined; on[type]!({ waitUntil: (x: Promise<unknown>) => { p = x; }, ...more }); await p; };
    await run("install");
    await run("activate");
    return {
      ready: async () => { let said: unknown; await run("message", { data: "ready?", ports: [{ postMessage: (x: unknown) => { said = x; } }] }); return said as { of: number; lacks: number }; },
      get: async (path: string, o: { mode?: string; method?: string } = {}) => {
        let p: Promise<Response> | undefined;
        on.fetch!({ request: { url: new URL(path, ORIGIN).href, method: "GET", mode: "cors", ...o }, respondWith: (x: Promise<Response>) => { p = x; } });
        return p ? { text: await (await p).text() } : null;
      },
    };
  };
  return { stores, asked, install, serve: (f: typeof answer) => { answer = f; } };
}
const server = (js: string, more: Record<string, () => Response | Promise<Response>> = {}) => (path: string) =>
  more[path]?.() ?? (path === "/nettbrett" ? new Response(html(js)) : new Response(`the file ${path}`));
const page = { mode: "navigate" };
const away = () => { throw new TypeError("no network"); };

test("with no network the page and its files open from the tablet, and /api/ is left alone", async () => {
  const b = browser();
  b.serve(server("a.js"));
  const w = await b.install("1", ["/assets/a.js", "/fonts/x.woff2"]);
  b.serve(away);
  assert.equal((await w.get("/nettbrett", page))!.text, html("a.js"));
  assert.equal((await w.get("/assets/a.js"))!.text, "the file /assets/a.js");
  assert.equal(await w.get("/api/spill"), null);
  assert.equal(await w.get("/api/spill/round", { method: "POST" }), null);
  assert.deepEqual({ ...(await w.ready()) }, { version: "1", of: 3, lacks: 0 });
});

test("a server that is slow or down gives the stored page; one that says no is heard", async () => {
  const b = browser();
  b.serve(server("a.js"));
  const w = await b.install("1", ["/assets/a.js"]);
  b.serve(() => new Promise(() => {}));
  assert.equal((await w.get("/nettbrett", page))!.text, html("a.js"));
  b.serve(() => new Response("bad gateway", { status: 502 }));
  assert.equal((await w.get("/nettbrett", page))!.text, html("a.js"));
  b.serve(() => new Response("not set up", { status: 404 }));
  assert.equal((await w.get("/nettbrett", page))!.text, "not set up");
});

test("a newer page is shown when its files came with it, and not before", async () => {
  const b = browser();
  b.serve(server("a.js"));
  const w = await b.install("1", ["/assets/a.js"]);
  b.serve(server("b.js", { "/assets/b.js": away }));
  assert.equal((await w.get("/nettbrett", page))!.text, html("a.js"));
  b.serve(server("b.js"));
  assert.equal((await w.get("/nettbrett", page))!.text, html("b.js"));
  b.serve(away);
  assert.equal((await w.get("/assets/b.js"))!.text, "the file /assets/b.js");
});

test("a version is taken into use only when all of it is stored, and then the one before goes", async () => {
  const b = browser();
  b.serve(server("a.js"));
  await b.install("1", ["/assets/a.js"]);
  await b.stores.get("nettbrett-covers")?.put("/imageproxy/1", new Response("a cover"));
  b.serve(server("a.js", { "/fonts/x.woff2": () => new Response("", { status: 404 }) }));
  await assert.rejects(b.install("2", ["/assets/a.js", "/fonts/x.woff2"]), /x\.woff2: 404/);
  assert.ok(b.stores.has("nettbrett-1"));
  await assert.rejects(b.install("3", ["/assets/c.js"]), /another version's page/);
  b.serve(server("d.js"));
  await b.install("4", ["/assets/d.js"]);
  assert.deepEqual([...b.stores.keys()].filter((n) => /-[1]$/.test(n)), []);
});

test("what has gone from the store is fetched again when the page asks, and else it is said", async () => {
  const b = browser();
  b.serve(server("a.js"));
  const w = await b.install("1", ["/assets/a.js"]);
  b.stores.get("nettbrett-1")!.kept.delete("/assets/a.js");
  b.serve(away);
  assert.equal((await w.ready()).lacks, 1);
  b.serve(server("a.js"));
  assert.equal((await w.ready()).lacks, 0);
});

test("every file named for the tablet is in the build's folder", () => {
  assert.deepEqual(FIXED.filter((f) => !existsSync(new URL(`../../public${f}`, import.meta.url))), []);
});
