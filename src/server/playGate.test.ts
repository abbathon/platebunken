/**
 * The play gate for the approval profile (playGate.ts).
 *
 *   node --test src/server/playGate.test.ts
 *
 * It used to answer yes to anything for him: "his page only holds uris from his crate". But a
 * page holds what it loaded, and a record withdrawn or blocked since stayed playable from an
 * open sleeve, while `/api/played` (the same press, one request later) refused it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

delete process.env.MA_HOST;
delete process.env.MA_TOKEN;

const { openStore } = await import("../store/db.ts");
const crate = await import("../store/crate.ts");
const { block } = await import("../store/blocks.ts");
const { getProfile } = await import("../store/profiles.ts");
const { createPlayGate } = await import("./playGate.ts");

const KID = "kid";
const album = (n: number) => ({
  uri: `qobuz://album/${n}`, provider: "qobuz", itemId: String(n),
  artist: `Artist ${n}`, title: `Album ${n}`, year: 2000, coverProxyId: null, explicit: true as boolean | null,
});

function fixture() {
  const db = openStore(":memory:");
  crate.ensureProfile(db, KID, "child A");
  for (const n of [1, 2, 3]) {
    crate.upsertAlbum(db, album(n));
    crate.setTracks(db, album(n).uri, [{ n: 1, title: "One" }]);
    crate.suggest(db, album(n).uri, "seed");
  }
  // 1 and 2 are in his crate; 3 was only ever suggested.
  crate.approve(db, KID, album(1).uri);
  crate.approve(db, KID, album(2).uri);
  crate.release(db, KID, 5);
  const gate = createPlayGate(db, async () => null);
  return { db, gate, kid: getProfile(db, KID)! };
}

test("a record in his crate may start, explicit or not: a person approved it", async () => {
  const { gate, kid } = fixture();
  assert.equal(kid.gate, "approval");
  assert.equal(await gate.mayStart(kid, album(1).uri), true);
});

test("a record that is not in his crate may not start, whatever the page sends", async () => {
  const { gate, kid } = fixture();
  assert.equal(await gate.mayStart(kid, album(3).uri), false, "suggested, never approved");
  assert.equal(await gate.mayStart(kid, "qobuz://album/999"), false, "nothing the store has seen");
  assert.equal(await gate.mayStart(kid, "library://radio/2"), false, "not a record at all");
});

test("a withdrawn record may not start, and may again once it is put back", async () => {
  const { db, gate, kid } = fixture();
  crate.withdraw(db, KID, album(2).uri);
  assert.equal(await gate.mayStart(kid, album(2).uri), false);
  assert.equal(await gate.mayStart(kid, album(1).uri), true);
  crate.restore(db, KID, album(2).uri);
  assert.equal(await gate.mayStart(kid, album(2).uri), true);
});

test("a blocked record may not start, by its artist or by itself", async () => {
  const { db, gate, kid } = fixture();
  block(db, { kind: "artist", artist: "Artist 1" });
  block(db, { kind: "album", artist: "Artist 2", title: "Album 2" });
  assert.equal(await gate.mayStart(kid, album(1).uri), false);
  assert.equal(await gate.mayStart(kid, album(2).uri), false);
});

test("the gate asks what the play log asks: inCrate is one question", () => {
  const { db } = fixture();
  assert.equal(crate.inCrate(db, KID, album(1).uri), true);
  assert.equal(crate.inCrate(db, KID, album(3).uri), false);
  crate.withdraw(db, KID, album(1).uri);
  assert.equal(crate.inCrate(db, KID, album(1).uri), false);
  assert.equal(crate.recordPlay(db, KID, album(1).uri, 1), false);
});
