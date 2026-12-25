/** Her wall on a tablet: who gets the page, and what it may reach (home.ts, app.ts). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";

const pub = mkdtempSync(join(tmpdir(), "platebunken-tablet-"));
for (const [file, title] of [["index", "crate"], ["her", "veggen"], ["tablet", "tablet"]]) writeFileSync(join(pub, `${file}.html`), `<!doctype html><title>${title}</title>`);
writeFileSync(join(pub, "nettbrett.webmanifest"), "{}");
process.env.PUBLIC_DIR = pub;
delete process.env.MA_HOST;
delete process.env.MA_TOKEN;

const { openStore } = await import("../store/db.ts");
const { ensureProfile } = await import("../store/crate.ts");
const { createProfile } = await import("../store/profiles.ts");
const { createApp } = await import("./app.ts");
const { config } = await import("./config.ts");
const { newDeviceSecret } = await import("./device.ts");

const db = openStore(":memory:");
ensureProfile(db, config.profile.id, "child A");
createProfile(db, { id: "child_b", label: "child B", gate: "open-with-review", text: true, search: true });
const secret = newDeviceSecret(db, "child_b");
const server = createServer(createApp(db, {}));
await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
test.after(() => { server.close(); rmSync(pub, { recursive: true, force: true }); });

const title = async (path: string, cookie = "") => {
  const r = await fetch(base + path, { headers: cookie ? { cookie } : {} });
  return { status: r.status, is: /<title>(.*)<\/title>/.exec(await r.text())?.[1], csp: r.headers.get("content-security-policy"), cookies: r.headers.getSetCookie() };
};

test("the tablet page is hers: with her profile in the address, and by the cookie afterwards", async () => {
  const first = await title("/nettbrett?profile=child_b");
  assert.equal(first.is, "tablet");
  assert.equal(first.cookies.length, 1);
  const cookie = first.cookies[0]!.split(";")[0]!;
  assert.equal((await title("/nettbrett", cookie)).is, "tablet");
  assert.equal((await title("/", cookie)).is, "veggen", "her laptop's page is the same as before");
});

test("without her profile it says that the tablet is not set up, and never shows the crate", async () => {
  for (const path of ["/nettbrett", `/nettbrett?profile=${config.profile.id}`, "/nettbrett?profile=nobody"]) {
    const got = await title(path);
    assert.deepEqual([got.status, got.is], [404, "Platebunken"], path);
  }
  assert.equal((await title("/")).is, "crate", "his kiosk's own address is as it was");
});

test("the tablet's cookie comes along when the page is opened from the home screen; the kiosks' is as it was", async () => {
  assert.match((await title("/nettbrett?profile=child_b")).cookies[0]!, /^pb_profile=child_b; .*SameSite=Lax/);
  assert.match((await title("/?profile=child_b")).cookies[0]!, /^pb_profile=child_b; .*SameSite=Strict/);
});

test("the page may reach this server and nothing else", async () => {
  const { csp } = await title("/nettbrett?profile=child_b");
  assert.ok(csp);
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /connect-src 'self'/);
  assert.doesNotMatch(csp, /https?:|\*|unsafe-eval/);
  assert.equal((await title("/?profile=child_b")).csp, null, "her laptop's page has no new rule");
});

test("a device secret in the address is not taken by a tablet: the chat stays on her laptop", async () => {
  const names = (cs: string[]) => cs.map((c) => c.split("=")[0]);
  const { DEVICE_PARAM } = await import("./device.ts") as { DEVICE_PARAM?: string };
  const q = `profile=child_b&${DEVICE_PARAM ?? "device"}=${secret}`;
  assert.equal(names((await title(`/?${q}`)).cookies).length, 2, "the same address on her laptop gives it");
  assert.equal(names((await title(`/nettbrett?${q}`)).cookies).length, 1);
});
