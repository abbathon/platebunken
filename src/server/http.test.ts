/**
 * Request bodies over real sockets: too large a request gets an answer, not a closed connection.
 * A closed one is "no network" to a browser, and /admin then blamed the parent's Wi-Fi.
 *
 *   node --test src/server/http.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { TooLarge, body, json, rawBody } from "./http.ts";

async function serve(t: import("node:test").TestContext, handle: (req: IncomingMessage, res: ServerResponse) => Promise<void>) {
  const server = createServer((req, res) => void handle(req, res));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
}

test("a JSON body over the limit is refused with an answer, and no route goes on without it", async (t) => {
  let went = 0;
  const url = await serve(t, async (req, res) => {
    try { const p = await body(req, 100); went++; json(res, 200, p); } catch (e) { json(res, e instanceof TooLarge ? 413 : 500, { error: (e as Error).message }); }
  });
  assert.deepEqual(await (await fetch(url, { method: "PUT", body: JSON.stringify({ a: "æøå" }) })).json(), { a: "æøå" });
  // Far more than one packet, so the answer is only read if the server took the rest first.
  const big = await fetch(url, { method: "PUT", body: JSON.stringify({ a: "x".repeat(3_000_000) }) });
  assert.equal(big.status, 413);
  assert.match((await big.json() as { error: string }).error, /for stort/);
  assert.equal(went, 1);
  assert.deepEqual(await (await fetch(url, { method: "PUT", body: "{not json" })).json(), {}, "a malformed one is still an empty one");
});

test("a letter in two halves, one packet each, is one letter", async (t) => {
  const url = await serve(t, async (req, res) => json(res, 200, await body(req)));
  const bytes = new TextEncoder().encode(JSON.stringify({ a: "ø" })), cut = bytes.indexOf(0xc3) + 1;
  const parts = new ReadableStream<Uint8Array>({
    async start(c) { c.enqueue(bytes.slice(0, cut)); await new Promise((r) => setTimeout(r, 60)); c.enqueue(bytes.slice(cut)); c.close(); },
  });
  const r = await fetch(url, { method: "PUT", body: parts, duplex: "half" } as RequestInit);
  assert.deepEqual(await r.json(), { a: "ø" });
});

test("a file over the limit is refused with an answer too", async (t) => {
  const url = await serve(t, async (req, res) => { const b = await rawBody(req, 100); json(res, b ? 200 : 413, { n: b?.length ?? null }); });
  assert.deepEqual(await (await fetch(url, { method: "POST", body: new Uint8Array(100) })).json(), { n: 100 });
  assert.equal((await fetch(url, { method: "POST", body: new Uint8Array(3_000_000) })).status, 413);
});
