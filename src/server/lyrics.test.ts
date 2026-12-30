/**
 * Lyrics for her now-playing view (lyrics.ts), from Music Assistant's LRCLIB provider.
 *
 *   node --test src/server/lyrics.test.ts
 *
 * Every line here is made up. Real lyrics never go in the repo.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createLyrics, parseLyrics } from "./lyrics.ts";
import type { Track } from "../ma/types.ts";

test("synced LRC: one line per timestamp, in time order, tags and empty lines left out", () => {
  const lrc = "[ar:Someone]\n[ti:Something]\n[00:12.50]Første linje her\n[00:09.00]Før den\n\n[01:02.3]Mye senere\n[00:20.00]\n";
  assert.deepEqual(parseLyrics(lrc), {
    synced: true,
    lines: [{ t: 9, text: "Før den" }, { t: 12.5, text: "Første linje her" }, { t: 62.3, text: "Mye senere" }],
  });
});

test("a line sung twice has two timestamps, and is two lines", () => {
  assert.deepEqual(parseLyrics("[00:01.00][00:30.00]Refreng")?.lines, [{ t: 1, text: "Refreng" }, { t: 30, text: "Refreng" }]);
});

test("plain lyrics: the lines as written, no times, blank lines kept as verse breaks once", () => {
  assert.deepEqual(parseLyrics("En\nTo\n\n\nTre\n"), {
    synced: false,
    lines: [{ t: null, text: "En" }, { t: null, text: "To" }, { t: null, text: "" }, { t: null, text: "Tre" }],
  });
});

test("nothing is nothing", () => {
  assert.equal(parseLyrics(""), null);
  assert.equal(parseLyrics("  \n "), null);
  assert.equal(parseLyrics(null), null);
});

/* ── where they come from ──────────────────────────────────────────── */

const track = (meta: Record<string, unknown> = {}): Track => ({
  item_id: "1", uri: "qobuz://track/1", name: "Sang", metadata: meta as never,
});

function fakeMa(answer: unknown | Error) {
  const calls: { cmd: string; args: Record<string, unknown> }[] = [];
  return {
    calls,
    async command<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
      calls.push({ cmd, args });
      if (answer instanceof Error) throw answer;
      return answer as T;
    },
  };
}

test("lyrics MA already has on the track are used without asking it anything", async () => {
  const ma = fakeMa(null);
  const l = createLyrics({ now: () => 0 });
  const out = await l.forTrack(ma, track({ lrc_lyrics: "[00:01.00]Hei" }));
  assert.deepEqual(out, { uri: "qobuz://track/1", synced: true, lines: [{ t: 1, text: "Hei" }] });
  assert.equal(ma.calls.length, 0);
  assert.equal((await l.forTrack(ma, track({ lyrics: "Bare tekst" })))!.synced, false);
});

test("no lyrics on the track: MA is asked once, and the answer is kept, empty or not", async () => {
  let t = 0;
  const ma = fakeMa([null, "[00:02.00]Hentet"]);
  const l = createLyrics({ now: () => t });
  const tr = track();
  assert.deepEqual((await l.forTrack(ma, tr))!.lines, [{ t: 2, text: "Hentet" }]);
  await l.forTrack(ma, tr);
  assert.equal(ma.calls.length, 1);
  assert.equal(ma.calls[0].cmd, "metadata/get_track_lyrics");
  assert.equal((ma.calls[0].args.track as Track).uri, "qobuz://track/1", "MA wants the whole track");

  const none = fakeMa([null, null]);
  const other = { ...track(), uri: "qobuz://track/2" };
  assert.equal(await l.forTrack(none, other), null);
  assert.equal(await l.forTrack(none, other), null);
  assert.equal(none.calls.length, 1, "LRCLIB allows one request in thirty seconds: no hammering");
  t = 31 * 60_000;
  await l.forTrack(none, other);
  assert.equal(none.calls.length, 2, "a song with none is asked about again after half an hour");
});

test("MA failing is no lyrics, quietly, and is asked again after a minute, not half an hour", async () => {
  let t = 0;
  const ma = fakeMa(new Error("no such command"));
  const l = createLyrics({ now: () => t, log: () => {} });
  assert.equal(await l.forTrack(ma, track()), null);
  t = 30_000;
  await l.forTrack(ma, track());
  assert.equal(ma.calls.length, 1, "not on every poll: LRCLIB allows one request in thirty seconds");
  // A restart or a hiccup is not "this song has no words": she replays it to sing.
  t = 61_000;
  await l.forTrack(ma, track());
  assert.equal(ma.calls.length, 2);
});

test("an answer after a failure is kept for the full half hour", async () => {
  let t = 0;
  let fail = true;
  const ma = {
    calls: 0,
    async command<T>(): Promise<T> {
      ma.calls++;
      if (fail) throw new Error("MA restarting");
      return [null, null] as T;
    },
  };
  const l = createLyrics({ now: () => t, log: () => {} });
  await l.forTrack(ma, track());
  fail = false;
  t = 61_000;
  await l.forTrack(ma, track());
  t = 20 * 60_000;
  await l.forTrack(ma, track());
  assert.equal(ma.calls, 2, "a real 'none found' keeps the long time");
});

test("two walls asking at once share one question", async () => {
  const ma = fakeMa([null, "[00:01.00]En gang"]);
  const l = createLyrics({ now: () => 0 });
  await Promise.all([l.forTrack(ma, track()), l.forTrack(ma, track())]);
  assert.equal(ma.calls.length, 1);
});

test("an answer that comes after we stopped waiting is kept, and is never \"no words\" (2026-12-30)", async () => {
  let answer!: (v: unknown) => void, asked = 0, patience = 0;
  const ma = { command<T>(_c: string, _a?: unknown, ms = 0): Promise<T> { asked++; patience = ms; return new Promise<T>((r) => { answer = r as never; }); } };
  const l = createLyrics({ waitMs: 5 });
  assert.deepEqual(await l.find(ma, track()), { state: "waiting" });
  assert.equal(await l.forTrack(ma, track()), null, "her page shows nothing yet");
  assert.ok(patience > 60_000, "longer than LRCLIB's thirty seconds, with one more song before it");
  answer([null, "[00:01.00]Sent"]);
  const f = await l.find(ma, track());
  assert.equal(f.state === "found" && f.lyrics.lines[0].text, "Sent");
  assert.equal(asked, 1, "one question, however often it is asked for");
});

test("a parent's question is not answered with a failure from a moment ago, and none is none", async () => {
  const l = createLyrics({ now: () => 0, log: () => {} });
  assert.equal((await l.find(fakeMa(new Error("away")), track())).state, "failed");
  assert.equal(await l.forTrack(fakeMa([null, "[00:01.00]Hei"]), track()), null, "the page's own poll waits its minute");
  assert.equal((await l.find(fakeMa([null, "[00:01.00]Hei"]), track())).state, "found");
  assert.equal((await createLyrics().find(fakeMa([null, null]), track())).state, "none");
});
