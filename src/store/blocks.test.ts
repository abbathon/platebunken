/**
 * `pb block album` and `pb unblock album` (blocks.ts, blockCommand): one record hidden from
 * both children by uri, without /admin. The gate itself is tested where it is read
 * (server/herPlaylists.test.ts, herChart.test.ts, playGate.test.ts).
 *
 *   node --test src/store/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "./db.ts";
import { albumKey, blockCommand, blockList, blocks } from "./blocks.ts";

const names: Record<string, { artist: string; title: string }> = {
  "qobuz://album/1": { artist: "Artist One", title: "Cover Unsuitable" },
};

function setup() {
  const db = openStore(":memory:");
  const asked: string[] = [];
  const name = async (uri: string) => { asked.push(uri); return names[uri] ?? null; };
  const run = (verb: "block" | "unblock", ...a: string[]) => blockCommand(db, verb, a, name);
  return { db, asked, run };
}

test("pb block album <uri>: the record, looked up by uri, is blocked for both children by artist and title", async () => {
  const { db, asked, run } = setup();
  const r = await run("block", "album", "qobuz://album/1");
  assert.equal(r.ok, true);
  assert.match(r.message, /Artist One — Cover Unsuitable/);
  assert.match(r.message, /pb unblock album qobuz:\/\/album\/1/);
  assert.deepEqual(asked, ["qobuz://album/1"]);
  assert.deepEqual(blocks(db).map((b) => [b.kind, b.key, b.uri]), [["album", albumKey("Artist One", "Cover Unsuitable"), "qobuz://album/1"]]);
  const list = blockList(db);
  assert.equal(list.isBlocked({ artist: "artist one", title: "Cover Unsuitable" }), true, "any copy of the release");
  assert.equal(list.isBlocked({ artist: "Artist One", title: "Another Record" }), false, "not the artist's other records");
  assert.match((await run("block", "list")).message, /album {3}Artist One — Cover Unsuitable {2}\(qobuz:\/\/album\/1\)/);
  assert.equal((await run("block", "album", "qobuz://album/1")).ok, true, "a repeat is a no-op");
  assert.equal(blocks(db).length, 1);
});

test("pb unblock album <uri> is the undo, by the uri it was blocked with, without asking anyone", async () => {
  const { db, asked, run } = setup();
  await run("block", "album", "qobuz://album/1");
  asked.length = 0;
  const r = await run("unblock", "album", "qobuz://album/1");
  assert.equal(r.ok, true);
  assert.deepEqual(asked, []);
  assert.equal(blocks(db).length, 0);
  assert.equal((await run("unblock", "album", "qobuz://album/1")).ok, false, "not blocked any more");
});

test("pb block album \"<artist>\" \"<title>\" for when Music Assistant is away", async () => {
  const { db, asked, run } = setup();
  assert.equal((await run("block", "album", "Artist Two", "Some Record")).ok, true);
  assert.deepEqual(asked, []);
  assert.equal(blockList(db).isBlocked({ artist: "Artist Two", title: "Some Record" }), true);
  assert.equal((await run("unblock", "album", "artist two", "Some Record")).ok, true, "undone the same way");
  assert.equal(blocks(db).length, 0);
});

test("pb block: refused with a reason", async () => {
  const { db, run } = setup();
  for (const bad of [["album"], ["album", "qobuz://album/9"], ["album", "qobuz://playlist/1"], ["album", "https://open.qobuz.com/album/1"], ["artist", "X"], ["frob"],
    ["album", "Artist", ""]]) {
    assert.equal((await run("block", ...bad)).ok, false, bad.join(" "));
  }
  assert.equal((await run("unblock", "album", "Artist", "Title")).ok, false, "not blocked");
  assert.equal(blocks(db).length, 0);
  assert.match((await run("block")).message, /nothing is blocked/);
});
