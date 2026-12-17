/**
 * A client that was given up on stops, and a server it cannot talk to is refused, not fatal.
 *
 * Two faults found in review (2026-12-17). A client whose first connect failed was dropped by
 * its owner but kept retrying by itself, so every request while MA was down left one more
 * behind, and MA coming back met all of them. And a schema the client rejects was thrown from
 * inside the socket's listener: an uncaught exception, which ends the process.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { MassClient } from "./client.ts";

/** A fake MA socket. `schema` 0 means it never says anything and closes at once (MA is down). */
class FakeWs extends EventTarget {
  static made = 0;
  static schema = 0;
  static last: FakeWs;
  readyState = 1;
  closed = false;
  constructor() {
    super();
    FakeWs.made++;
    FakeWs.last = this;
    if (FakeWs.schema === 0) queueMicrotask(() => this.close());
    else queueMicrotask(() => this.dispatchEvent(Object.assign(new Event("message"), {
      data: JSON.stringify({ server_id: "s", schema_version: FakeWs.schema, server_version: "x", min_supported_schema_version: 1 }),
    })));
  }
  send(): void {}
  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.readyState = 3;
    this.dispatchEvent(new Event("close"));
  }
}

function fresh(schema: number): MassClient {
  FakeWs.made = 0;
  FakeWs.schema = schema;
  (globalThis as any).WebSocket = Object.assign(FakeWs, { OPEN: 1 });
  return new MassClient({ baseUrl: "http://ma.invalid:8095", token: "t" });
}

test("a client closed after its first connect failed makes no further connection", async () => {
  const c = fresh(0);
  await assert.rejects(c.connect());
  c.close();
  // The first retry is due after one second.
  await new Promise((r) => setTimeout(r, 1200));
  assert.equal(FakeWs.made, 1);
});

test("left alone, the same client does retry by itself", async () => {
  const c = fresh(0);
  await assert.rejects(c.connect());
  await new Promise((r) => setTimeout(r, 1200));
  assert.ok(FakeWs.made >= 2);
  c.close();
});

test("a schema this client cannot speak rejects the connect and closes the socket", async () => {
  const c = fresh(1);
  await assert.rejects(c.connect(), /schema/);
  assert.equal(FakeWs.last.closed, true);
  c.close();
});
