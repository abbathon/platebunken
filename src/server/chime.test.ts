/** The chime's address (chime.ts): the file over real HTTP from our own server, and who came for it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

process.env.PUBLIC_DIR = new URL("../ui/public", import.meta.url).pathname;
delete process.env.MA_HOST;
delete process.env.MA_TOKEN;

const { openStore } = await import("../store/db.ts");
const { ensureProfile } = await import("../store/crate.ts");
const { config } = await import("./config.ts");
const { createApp } = await import("./app.ts");
const { CHIME_PATH, createChime, serverUrl } = await import("./chime.ts");

test("our server serves it as audio; its own look is not Music Assistant coming for it", async (t) => {
  const db = openStore(":memory:");
  ensureProfile(db, config.profile.id, "child A");
  // The port is known only once it listens, and the app is made before that.
  let base = "";
  const chime = createChime("http://chime.invalid", { fetch: (url, init) => fetch(String(url).replace("http://chime.invalid", base), init) });
  const server = createServer(createApp(db, { chime }));
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  t.after(() => server.close());
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const none = chime.asked(150);
  assert.equal(await chime.url(), `http://chime.invalid${CHIME_PATH}`);
  assert.equal(await none, false, "only we looked");

  const come = chime.asked(5_000);
  const r = await fetch(base + CHIME_PATH);
  assert.equal(r.headers.get("content-type"), "audio/wav");
  assert.equal((await r.arrayBuffer()).byteLength, Number(r.headers.get("content-length")));
  assert.equal(await come, true);
});

test("no address, a wrong one, or a page instead of audio: null, and it says why without the address", async () => {
  const said: string[] = [];
  const log = (m: string) => { said.push(m); };
  assert.equal(await createChime(null, { log }).url(), null);
  assert.equal(await createChime("http://x.example", { log, fetch: async () => new Response("no", { status: 404 }) }).url(), null);
  assert.equal(await createChime("http://x.example", { log, fetch: async () => new Response("<html>", { headers: { "content-type": "text/html" } }) }).url(), null);
  assert.equal(await createChime("http://x.example", { log, fetch: async () => { throw new Error("refused"); } }).url(), null);
  assert.equal(said.length, 4);
  assert.ok(said.every((m) => !m.includes("x.example")), "the log may be shared");
});

test("SERVER_URL is a bare http address, or nothing", () => {
  assert.equal(serverUrl(" http://platebunken.example:8080/ "), "http://platebunken.example:8080");
  for (const bad of ["", "platebunken.example:8080", "ftp://x", "http://x/kids"]) assert.equal(serverUrl(bad), null, bad);
});
