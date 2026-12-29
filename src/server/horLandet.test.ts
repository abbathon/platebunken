/** «Hør landet» (horLandet.ts): the songs go through her gate, a missing record is left out, and MA is asked for each only once. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../store/db.ts";
import { ensureProfile } from "../store/crate.ts";
import { createProfile } from "../store/profiles.ts";
import { block } from "../store/blocks.ts";
import { setNewGame } from "../store/newGames.ts";
import { createAlbumLookup } from "./albumLookup.ts";
import { policyFor } from "./gate.ts";
import { SONGS, albumUri, horLandetOn, lookUp, songsFor } from "./horLandet.ts";
import { forgetSearches, shownAlbum } from "./openSearch.ts";
import { setVerdenEnabled } from "./world.ts";

const SIS = "child_b";
const id = (uri: string) => uri.split("/").pop()!;
function serve(gone: readonly string[] = [], explicit: readonly string[] = []) {
  forgetSearches();
  const db = openStore(":memory:"), asked: string[] = [];
  ensureProfile(db, "child_a", "child A"); createProfile(db, { id: SIS, label: "child B", gate: "open-with-review", text: true, search: true });
  const client = { command: async (_: string, a: { uri: string }) => {
    asked.push(a.uri);
    const n = id(a.uri), x = SONGS.find((s) => s.album === n)!;
    return gone.includes(n) ? null : { item_id: n, provider: "qobuz--x", uri: `qobuz--x://album/${n}`, name: `Record ${n}`, version: "", artists: [{ item_id: "a", name: x.artist, uri: "qobuz--x://artist/a" }],
      metadata: { images: [{ type: "thumb", path: "x", provider: "qobuz", remotely_accessible: true, proxy_id: "p" }], explicit: explicit.includes(n), genres: [] } };
  } } as never;
  return { db, asked, client, albums: createAlbumLookup() };
}
const policy = policyFor("open-with-review", "marked");

test("off until the globe, its countries and the game are all ticked", () => {
  const { db } = serve();
  assert.equal(horLandetOn(db, SIS), false);
  setNewGame(db, SIS, "horlandet", true); assert.equal(horLandetOn(db, SIS), false);
  setVerdenEnabled(db, SIS, true); assert.equal(horLandetOn(db, SIS), false);
  setNewGame(db, SIS, "kloden", true); assert.equal(horLandetOn(db, SIS), true);
});

test("all songs whose record is known, and she may play exactly those", async () => {
  const { db, asked, client, albums } = serve();
  assert.deepEqual(await songsFor(db, SIS, policy, albums, new Set()), [], "nothing is known yet");
  await Promise.all([lookUp(client, albums), lookUp(client, albums)]);
  const got = await songsFor(db, SIS, policy, albums, new Set());
  assert.equal(got.length, SONGS.length);
  assert.equal(asked.length, new Set(SONGS.map(albumUri)).size, "each record once, though two asked");
  await lookUp(client, albums); assert.equal(asked.length, new Set(SONGS.map(albumUri)).size, "and not again");
  for (const x of got) { assert.ok(x.album.uri.startsWith("qobuz--x://album/")); assert.ok(shownAlbum(SIS, x.album.uri), x.title); assert.ok(x.spor && x.om && x.slekt); }
  assert.deepEqual(await songsFor(db, "child_a", policyFor("approval", "marked"), albums, new Set()), [], "never on his crate");
});

test("gone from Qobuz, marked explicit or blocked: not in the game, and not hers to play", async () => {
  const [a, b, c] = [SONGS[0]!, SONGS[4]!, SONGS.find((x) => x.artist === "ABBA")!];
  const { db, client, albums } = serve([a.album], [b.album]);
  block(db, { kind: "artist", artist: "ABBA" } as never);
  await lookUp(client, albums);
  const got = await songsFor(db, SIS, policy, albums, new Set());
  for (const x of [a, b, c]) { assert.ok(!got.some((g) => g.title === x.title && g.artist === x.artist), x.title); assert.equal(shownAlbum(SIS, `qobuz--x://album/${x.album}`), undefined); }
  assert.equal(got.length, SONGS.length - 3);
});

test("Music Assistant away: no error, and what is known stands", async () => {
  const { db, albums } = serve();
  await lookUp({ command: async () => { throw new Error("not connected"); } } as never, albums);
  assert.deepEqual(await songsFor(db, SIS, policy, albums, new Set()), []);
});
