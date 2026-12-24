/** A finished round reaches the server (api.ts, sendRounds): at once, or when the server is back. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { roundsWait, sendRounds, spillRound, type SpillRound } from "./api.ts";

const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };

const round = (right: number): SpillRound => ({ game: "regn", subject: "matte", level: 2, right, asked: 10, seconds: 60, top: false, missed: [], known: [] });
/** Answers with `status` (0: no server) and notes what was sent. */
async function serverSays(status: number, run: () => Promise<unknown>): Promise<{ right: number; id: string; ago: number }[]> {
  const was = globalThis.fetch, got: { right: number; id: string; ago: number }[] = [];
  globalThis.fetch = (async (_: string, o: { body: string }) => {
    if (!status) throw new TypeError("away");
    got.push(JSON.parse(o.body));
    return Response.json(status === 200 ? { ok: true, stars: { "regn:2": got.length } } : { ok: false }, { status });
  }) as unknown as typeof fetch;
  try { await run(); } finally { globalThis.fetch = was; }
  return got;
}

test("a round is sent once and does not wait", async () => {
  const got = await serverSays(200, async () => assert.deepEqual((await spillRound(round(9)))?.stars, { "regn:2": 1 }));
  assert.deepEqual(got.map((r) => [r.right, r.ago]), [[9, 0]]);
  assert.equal(roundsWait(), false);
  assert.deepEqual(await serverSays(200, () => sendRounds()), [], "nothing left to send");
});

test("with the server away or in trouble the rounds wait, and go in order with their own numbers", async () => {
  await serverSays(0, async () => assert.equal(await spillRound(round(1)), null));
  await serverSays(503, () => spillRound(round(2)));
  assert.equal(roundsWait(), true);
  const got = await serverSays(200, () => sendRounds());
  assert.deepEqual(got.map((r) => r.right), [1, 2]);
  assert.notEqual(got[0].id, got[1].id);
  assert.match(got[0].id, /^[a-z0-9-]{1,32}$/, "as the server takes it (store/practice.ts)");
  assert.equal(roundsWait(), false);
});

test("a round the server will not have is let go, and does not stand in the way", async () => {
  await serverSays(0, () => spillRound(round(3)));
  await serverSays(400, () => sendRounds());
  assert.equal(roundsWait(), false);
});

test("with the page's storage blocked a round is still sent, once", async () => {
  const kept = globalThis.localStorage;
  (globalThis as { localStorage?: unknown }).localStorage = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
  try { assert.deepEqual((await serverSays(200, () => spillRound(round(4)))).map((r) => r.right), [4]); } finally { (globalThis as { localStorage?: unknown }).localStorage = kept; }
});
