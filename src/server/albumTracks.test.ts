/**
 * A record's page songs (albumTracks.ts): MA's numerals, two discs as one line, an explicit
 * song left out under her filter, and nothing kept when MA could not say.
 *
 *   node --test src/server/albumTracks.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createAlbumTracks, pageTracks } from "./albumTracks.ts";
import type { Track } from "../ma/types.ts";

const tr = (n: number, o: { disc?: number; explicit?: boolean; num?: boolean } = {}): Track => ({
  item_id: `t${n}`, uri: `q://track/${n}`, name: `Song ${n}`, metadata: { explicit: o.explicit ?? false },
  ...(o.num === false ? {} : { track_number: n }), ...(o.disc ? { disc_number: o.disc } : {}),
});

test("MA's numerals; two discs become one line in disc order; an explicit song only with the filter off", () => {
  assert.deepEqual(pageTracks([tr(1), tr(2, { num: false }), tr(3)], false).map((t) => t.n), [1, 2, 3]);
  const discs = pageTracks([tr(1, { disc: 2 }), tr(1, { disc: 1 }), tr(2, { disc: 1 })], false);
  assert.deepEqual(discs.map((t) => t.n), [1, 2, 3]);
  assert.deepEqual(pageTracks([tr(1), tr(2, { explicit: true })], false).map((t) => t.title), ["Song 1"]);
  assert.equal(pageTracks([tr(1), tr(2, { explicit: true })], true).length, 2);
});

test("asked through the lane once and kept; MA's trouble is null and not kept", async () => {
  let asked = 0, fail = true;
  const lane = { ask: async <T>() => { asked++; if (fail) throw new Error("timed out"); return [tr(1), tr(2)] as T; } };
  const t = createAlbumTracks(lane);
  const a = { uri: "q://album/1", itemId: "1", provider: "q" };
  assert.equal(await t.get({ command: async () => null as never }, a, false), null);
  fail = false;
  assert.equal((await t.get({ command: async () => null as never }, a, false))?.length, 2);
  assert.equal((await t.get({ command: async () => null as never }, a, false))?.length, 2);
  assert.equal(asked, 2);
});
