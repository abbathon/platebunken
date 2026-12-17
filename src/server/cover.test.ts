/**
 * A cover whose bytes stop halfway must cost one image, never the server.
 *
 * `/imageproxy` streams Music Assistant's answer through. With a bare `.pipe` and no listener,
 * an upstream that died after the headers (MA restarting, the page scrolling past) raised an
 * 'error' on a stream nobody held, which ends the process, for both kiosks. This file is its
 * own process (node --test), so if that came back the whole file would fail, not one test.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, get, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** A Music Assistant that sends a cover's headers and some bytes, then drops the connection. */
const upstream: Server = createServer((_req, res) => {
  res.writeHead(200, { "content-type": "image/jpeg", "content-length": "100000" });
  res.write(Buffer.alloc(1000));
  setTimeout(() => res.destroy(), 20);
});
await new Promise<void>((r) => upstream.listen(0, "127.0.0.1", r));

const pub = mkdtempSync(join(tmpdir(), "platebunken-cover-"));
writeFileSync(join(pub, "index.html"), "<!doctype html>");
// config.ts reads the environment once, at import.
process.env.PUBLIC_DIR = pub;
process.env.MA_HOST = "127.0.0.1";
process.env.MA_PORT = String((upstream.address() as AddressInfo).port);
delete process.env.MA_TOKEN;

const { openStore } = await import("../store/db.ts");
const { createApp } = await import("./app.ts");

test.after(() => { upstream.closeAllConnections(); upstream.close(); rmSync(pub, { recursive: true, force: true }); });

test("a cover cut off by Music Assistant ends that response and leaves the server answering", async (t) => {
  const server: Server = createServer(createApp(openStore(":memory:")));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const cut = await new Promise<string>((resolve) => {
    get(`${base}/imageproxy/cover-1?size=512`, (res) => {
      res.on("data", () => {});
      res.on("end", () => resolve("ended"));
      res.on("error", () => resolve("cut"));
      res.on("close", () => resolve("closed"));
    }).on("error", () => resolve("cut"));
  });
  assert.notEqual(cut, "ended", "the cover never arrived whole");
  // Let a stray 'error' surface, were there one, before asking again.
  await new Promise((r) => setTimeout(r, 50));
  assert.equal((await fetch(`${base}/healthz`)).status, 200);
});
