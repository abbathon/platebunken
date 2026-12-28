import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { clientOf, forgetSeen, noteLaptop, notePage, seenNow } from "./pageSeen.ts";

beforeEach(forgetSeen);
const T = 1_800_000_000_000;

test("a kiosk's page is the one that asks from the laptop's own address", () => {
  noteLaptop("kiosk-1", "192.0.2.1", T);
  notePage("192.0.2.9", "1.2.3", T);
  assert.equal(seenNow("kiosk-1", T, "1.2.3").page, null, "a phone's page is not the kiosk's");
  notePage("192.0.2.1", "1.2.3", T + 1000);
  assert.deepEqual(seenNow("kiosk-1", T + 11_000, "1.2.3"), { heardSec: 11, page: { version: "1.2.3", old: false, ageSec: 10, answers: true } });
});

test("a page from another release is old, and so is one that does not say", () => {
  noteLaptop("kiosk-1", "192.0.2.1", T);
  notePage("192.0.2.1", "1.2.2", T);
  assert.equal(seenNow("kiosk-1", T, "1.2.3").page!.old, true);
  notePage("192.0.2.1", undefined, T);
  assert.deepEqual(seenNow("kiosk-1", T, "1.2.3").page, { version: null, old: true, ageSec: 0, answers: true });
  notePage("192.0.2.1", "<b>1.2.3</b>", T);
  assert.equal(seenNow("kiosk-1", T, "1.2.3").page!.version, null, "only a release number is kept");
});

test("a page that stopped asking does not answer, while the laptop does", () => {
  noteLaptop("kiosk-1", "192.0.2.1", T);
  notePage("192.0.2.1", "1.2.3", T);
  noteLaptop("kiosk-1", "192.0.2.1", T + 240_000);
  const s = seenNow("kiosk-1", T + 240_000, "1.2.3");
  assert.equal(s.heardSec, 0);
  assert.equal(s.page!.answers, false);
});

test("a page that was dead before the server started is told, once it has had time to ask", () => {
  noteLaptop("kiosk-1", "192.0.2.1", T);
  assert.equal(seenNow("kiosk-1", T + 60_000).page, null, "not known yet");
  noteLaptop("kiosk-1", "192.0.2.1", T + 240_000);
  assert.deepEqual(seenNow("kiosk-1", T + 240_000).page, { version: null, old: false, ageSec: null, answers: false });
});

test("a kiosk that has not asked since the start is not known, and junk names nothing", () => {
  noteLaptop("../x", "192.0.2.1", T);
  assert.deepEqual(seenNow("../x", T), { heardSec: null, page: null });
  assert.deepEqual(seenNow("kiosk-2", T), { heardSec: null, page: null });
});

test("what is kept does not grow with every visitor", () => {
  noteLaptop("kiosk-1", "192.0.2.1", T);
  for (let i = 0; i < 500; i++) notePage(`visitor-${i}`, "1.2.3", T);
  notePage("192.0.2.1", "1.2.3", T);
  assert.equal(seenNow("kiosk-1", T, "1.2.3").page!.answers, true);
});

test("the address is the proxy's word for the client, else the socket's", () => {
  const req = (xff: string | undefined, remoteAddress: string) => ({ headers: xff ? { "x-forwarded-for": xff } : {}, socket: { remoteAddress } }) as never;
  assert.equal(clientOf(req("1.1.1.1, 192.0.2.1", "192.0.2.2")), "192.0.2.1", "the last one is the proxy's own; the rest a client can write itself");
  assert.equal(clientOf(req(undefined, "::ffff:192.0.2.3")), "192.0.2.3");
});
