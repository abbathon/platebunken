import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { AWAY_MS, clientOf, forgetSeen, noteLaptop, notePage, seenNow } from "./pageSeen.ts";

beforeEach(forgetSeen);
const T = 1_800_000_000_000;

test("a kiosk's page is the one that asks from the laptop's own address", () => {
  noteLaptop("kiosk-1", "192.0.2.1", T);
  notePage("192.0.2.9", "1.2.3", T);
  assert.equal(seenNow("kiosk-1", T, "1.2.3").page, null, "a phone's page is not the kiosk's");
  notePage("192.0.2.1", "1.2.3", T + 1000);
  assert.deepEqual(seenNow("kiosk-1", T + 11_000, "1.2.3"), { heardSec: 11, page: { version: "1.2.3", old: false, ageSec: 10, answers: true, away: null } });
});

test("a page from another release is old, and so is one that does not say", () => {
  noteLaptop("kiosk-1", "192.0.2.1", T);
  notePage("192.0.2.1", "1.2.2", T);
  assert.equal(seenNow("kiosk-1", T, "1.2.3").page!.old, true);
  notePage("192.0.2.1", undefined, T);
  assert.deepEqual(seenNow("kiosk-1", T, "1.2.3").page, { version: null, old: true, ageSec: 0, answers: true, away: null });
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
  assert.deepEqual(seenNow("kiosk-1", T + 240_000).page, { version: null, old: false, ageSec: null, answers: false, away: null });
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

test("a page that said it left for a site is there, by name, for three hours; only a site we know, and until it is back", () => {
  forgetSeen();
  const T = 1_000_000_000;
  noteLaptop("kiosk-2", "192.0.2.1", T);
  notePage("192.0.2.1", "1.2.3", T, "korarti");
  const at = (ms: number) => seenNow("kiosk-2", T + ms, "1.2.3").page!;
  assert.deepEqual([at(30 * 60_000).answers, at(30 * 60_000).away], [true, "Kor Arti'"]);
  assert.deepEqual([at(AWAY_MS + 1).answers, at(AWAY_MS + 1).away], [false, null], "after that it is worth a look");
  notePage("192.0.2.1", "1.2.3", T + 5000);
  assert.equal(at(6000).away, null, "back");
  assert.equal(at(5000 + 4 * 60_000).answers, false, "and a real hang is told as before");
  for (const odd of ["constructor", "<b>", 4]) { notePage("192.0.2.1", "1.2.3", T, odd); assert.equal(at(0).away, null); }
});
