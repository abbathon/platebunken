/**
 * A command we stopped waiting for is still listened for (MaTimeout.answered, 2026-12-03):
 * MA carries on after our timeout, and the play lane must know when it has really finished.
 * Driven through MassClient's real WebSocket path against a fake MA server.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { MaLost, MassClient, MaTimeout } from "./client.ts";

/** A fake MA: info, auth, empty hydration, and play_media answered when the test says so. */
class FakeWs extends EventTarget {
  static last: FakeWs;
  readyState = 1;
  held: string[] = [];
  constructor() {
    super();
    FakeWs.last = this;
    queueMicrotask(() => this.#emit({ server_id: "s", schema_version: 31, server_version: "2.10.0", min_supported_schema_version: 1 }));
  }
  send(raw: string): void {
    const m = JSON.parse(raw);
    if (m.command === "auth") return this.#emit({ message_id: "auth", result: { authenticated: true } });
    if (m.command === "player_queues/play_media") { this.held.push(m.message_id); return; }
    this.#emit({ message_id: m.message_id, result: [] });
  }
  answer(id: string): void { this.#emit({ message_id: id, result: null }); }
  fail(id: string): void { this.#emit({ message_id: id, error_code: 999, details: "late failure" }); }
  close(): void { this.readyState = 3; this.dispatchEvent(new Event("close")); }
  #emit(o: unknown): void { queueMicrotask(() => this.dispatchEvent(Object.assign(new Event("message"), { data: JSON.stringify(o) }))); }
}

async function client(lateReplyCapMs = 1000): Promise<MassClient> {
  (globalThis as any).WebSocket = Object.assign(FakeWs, { OPEN: 1 });
  const c = new MassClient({ baseUrl: "http://ma.invalid:8095", token: "t", commandTimeoutMs: 20, lateReplyCapMs });
  await c.connect();
  return c;
}

test("a play MA answers after our timeout settles `answered` when MA answers", async () => {
  const c = await client();
  const err = await c.command("player_queues/play_media", {}).catch((e: unknown) => e) as MaTimeout;
  assert.ok(err instanceof MaTimeout);
  let settled = false;
  void err.answered.then(() => { settled = true; });
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(settled, false, "MA has not answered yet");
  FakeWs.last.answer(FakeWs.last.held[0]);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(settled, true);
});

test("an MA that never answers releases `answered` at the cap", async () => {
  const c = await client(60);
  const err = await c.command("player_queues/play_media", {}).catch((e: unknown) => e) as MaTimeout;
  const t0 = Date.now();
  await err.answered;
  assert.ok(Date.now() - t0 >= 50, "held until the cap");
});

test("a dropped connection releases `answered`", async () => {
  const c = await client(10_000);
  const err = await c.command("player_queues/play_media", {}).catch((e: unknown) => e) as MaTimeout;
  const t0 = Date.now();
  FakeWs.last.close();
  await err.answered;
  assert.ok(Date.now() - t0 < 1000, "released by the close, not the cap");
});

test("a late error reply releases `answered` too", async () => {
  const c = await client(10_000);
  const err = await c.command("player_queues/play_media", {}).catch((e: unknown) => e) as MaTimeout;
  FakeWs.last.fail(FakeWs.last.held[0]);
  const t0 = Date.now();
  await err.answered;
  assert.ok(Date.now() - t0 < 1000);
});

test("`finished` is not the cap: it settles only when MA answers, or the connection goes", async () => {
  for (const how of ["answer", "close"] as const) {
    const c = await client(30);
    const err = await c.command("player_queues/play_media", {}).catch((e: unknown) => e) as MaTimeout;
    let over = false;
    void err.finished.then(() => { over = true; });
    await err.answered;
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(over, false, "past the cap, and MA still has it");
    if (how === "answer") FakeWs.last.answer(FakeWs.last.held[0]); else FakeWs.last.close();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(over, true, how);
  }
});

test("a command the connection took with it says so: it may have been carried out", async () => {
  const c = await client();
  const lost = c.command("player_queues/play_media", {}).catch((e: unknown) => e);
  FakeWs.last.close();
  assert.ok((await lost) instanceof MaLost);
});
