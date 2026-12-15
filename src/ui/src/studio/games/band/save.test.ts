// His band as it is kept between visits (save.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { lane, type Lane } from "./grid.ts";
import { bandToSave, readBand } from "./save.ts";

type S = { type: string; id?: string; srcBpm?: number } | null;
const STYLES = ["pop", "punk"];

function lanes(): Lane<S>[] {
  const ls = (["drums", "bass", "voice", "record"] as const).map((k) => lane<S>(k));
  for (const t of ls) if (t.kind !== "voice") t.slots = [0, 1, 2, 3].map(() => ({ type: "events" }));
  return ls;
}

test("what plays, mutes and volumes are kept by track; a press waiting for the bar counts as done", () => {
  const ls = lanes();
  ls[0].playing = 2;
  ls[1].playing = 1; ls[1].queued = -1; ls[1].muted = true; ls[1].vol = 0.3333333;
  ls[3].playing = 3;
  const s = bandToSave(ls, "punk", []);
  assert.equal(s.style, "punk");
  assert.deepEqual(s.tracks.drums, { playing: 2, muted: false, vol: 0.85 });
  assert.deepEqual(s.tracks.bass, { playing: -1, muted: true, vol: 0.333 });
  assert.equal(s.tracks.record!.playing, 0, "the record's clips are cut again from the record playing then");
});

test("voice slots keep their take's id; an empty slot keeps what was saved before", () => {
  const ls = lanes();
  ls[2].slots[0] = { type: "audio", id: "take-1", srcBpm: 96 };
  ls[2].slots[1] = { type: "audio" };   // not kept on the server (yet)
  const prev = [null, { id: "old", bpm: 90 }, { id: "gone-for-now", bpm: 100 }, null];
  assert.deepEqual(bandToSave(ls, "pop", prev).voice, [{ id: "take-1", bpm: 96 }, null, { id: "gone-for-now", bpm: 100 }, null]);
  // No voice track this visit (no microphone): his takes wait for the next one.
  assert.deepEqual(bandToSave(ls.filter((t) => t.kind !== "voice"), "pop", prev).voice, prev);
});

test("a saved band read back is the band saved; anything odd is dropped, not trusted", () => {
  const ls = lanes();
  ls[0].playing = 1;
  ls[2].slots[3] = { type: "audio", id: "t", srcBpm: 120 };
  const s = bandToSave(ls, "pop", []);
  assert.deepEqual(readBand(JSON.parse(JSON.stringify(s)), STYLES), s);
  assert.equal(readBand({ ...s, style: "jazz" }, STYLES), null, "a style that is not there");
  assert.equal(readBand(null, STYLES), null);
  assert.equal(readBand({ ...s, v: 2 }, STYLES), null);
  const odd = readBand({ ...s, tracks: { drums: { playing: 9, muted: false, vol: 1 }, bass: { playing: 0, muted: "no", vol: 1 } }, voice: [{ id: "../x", bpm: 100 }] }, STYLES)!;
  assert.deepEqual(odd.tracks, {});
  assert.deepEqual(odd.voice, [null, null, null, null]);
});
