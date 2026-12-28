/**
 * Starting a record at a track (MassClient.playAlbum), against a fake Music Assistant that
 * behaves as 2.10 does: `start_item` must equal a track's item_id or its uri exactly, and the
 * album's tracks carry the provider INSTANCE in their uri (`qobuz--abc://track/1`), not the
 * domain the crate stored (`qobuz://track/1`). No match is "There is nothing to play here",
 * and the queue is left as it was: the bug where a tap resumed an old audiobook (2026-12-02).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { MassClient, MaTimeout } from "./client.ts";

interface Call { cmd: string; args: Record<string, unknown> }

class FakeMa extends MassClient {
  calls: Call[] = [];
  /** Track ids on the album, as MA 2.10 knows them (instance uri `qobuz--abc://track/<id>`). */
  trackIds: string[];
  refuseAll: boolean;
  constructor(trackIds: string[], refuseAll = false) {
    super({ baseUrl: "http://ma.invalid:8095", token: "t" });
    this.trackIds = trackIds;
    this.refuseAll = refuseAll;
  }
  override async command<T = unknown>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
    this.calls.push({ cmd, args });
    if (cmd === "player_queues/play_media" && args.start_item !== undefined) {
      const s = String(args.start_item);
      const hit = !this.refuseAll && this.trackIds.some((id) => s === id || s === `qobuz--abc://track/${id}`);
      if (!hit) throw new Error("There is nothing to play here.");
    }
    return undefined as T;
  }
}

const plays = (ma: FakeMa) => ma.calls.filter((c) => c.cmd === "player_queues/play_media");

test("a track stored as qobuz://track/<id> starts the album at that track", async () => {
  const ma = new FakeMa(["101", "102", "103"]);
  await ma.playAlbum("p1", "qobuz://album/a1", "qobuz://track/103", 2);
  const last = plays(ma).at(-1)!;
  assert.equal(last.args.media, "qobuz://album/a1");
  assert.equal(last.args.start_item, "103");
  assert.equal(ma.calls.some((c) => c.cmd === "player_queues/play_index"), false);
});

test("a library track starts the album at that track too", async () => {
  const ma = new FakeMa(["603", "632"]);
  await ma.playAlbum("p1", "library://album/175", "library://track/632", 1);
  assert.equal(plays(ma).at(-1)!.args.start_item, "632");
});

test("when MA still refuses the start track, the album plays from the top and jumps to it", async () => {
  const ma = new FakeMa(["101", "102", "103"], true);
  await ma.playAlbum("p1", "qobuz://album/a1", "qobuz://track/103", 2);
  const last = plays(ma).at(-1)!;
  assert.equal(last.args.media, "qobuz://album/a1");
  assert.equal(last.args.option, "replace");
  assert.equal("start_item" in last.args, false);
  const jump = ma.calls.find((c) => c.cmd === "player_queues/play_index");
  assert.deepEqual(jump?.args, { queue_id: "p1", index: 2 });
});

test("no start track: the album from the top, one command", async () => {
  const ma = new FakeMa(["101"]);
  await ma.playAlbum("p1", "qobuz://album/a1");
  assert.equal(plays(ma).length, 1);
  assert.equal("start_item" in plays(ma)[0].args, false);
});

/** MA that never answers play_media in time (2026-12-03). */
class SlowMa extends FakeMa {
  override async command<T = unknown>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
    this.calls.push({ cmd, args });
    if (cmd === "player_queues/play_media") throw new MaTimeout(`Timed out: ${cmd}`);
    return undefined as T;
  }
}

test("a timeout is not a refusal: one play command, no ungroup retry, no fallback", async () => {
  const ma = new SlowMa(["101", "102"]);
  await assert.rejects(ma.playAlbum("p1", "qobuz://album/a1", "qobuz://track/102", 1), MaTimeout);
  assert.equal(plays(ma).length, 1, "a hung MA gets one command per tap, not four");
  assert.equal(ma.calls.some((c) => c.cmd === "players/cmd/ungroup"), false);
  assert.equal(ma.calls.some((c) => c.cmd === "player_queues/play_index"), false);
});

test("after an ungroup, a play that hangs still holds until MA answers (2026-12-03 review)", async () => {
  let release!: () => void;
  const answered = new Promise<void>((r) => { release = r; });
  class GroupedThenStuck extends FakeMa {
    n = 0;
    override async command<T = unknown>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
      this.calls.push({ cmd, args });
      if (cmd !== "player_queues/play_media") return undefined as T;
      if (this.n++ === 0) throw new Error("player_synced_cannot_play");
      throw new MaTimeout(`Timed out: ${cmd}`, answered);
    }
  }
  const ma = new GroupedThenStuck([]);
  let done = false;
  const p = ma.playAlbum("p1", "qobuz://album/a1").catch((e) => { done = true; return e; });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(done, false, "the lane must stay busy while MA still holds the second play");
  release();
  assert.ok((await p) instanceof MaTimeout);
  assert.equal(plays(ma).length, 2);
});

const inTurn = async (job: () => Promise<void>) => job();
const playSongs = async (ma: FakeMa, uris: string[], over = () => false) => { await ma.startSongs("p1", uris); await ma.addSongs("p1", uris, over, inTurn); };

test("a list of songs: three start the music, the rest come behind in order, and a newer choice ends it", async () => {
  const uris = Array.from({ length: 30 }, (_, i) => `qobuz://track/${i}`), ma = new FakeMa([]);
  await playSongs(ma, uris);
  assert.deepEqual(plays(ma).map((c) => [c.args.option, (c.args.media as string[]).length]), [["replace", 3], ["add", 12], ["add", 12], ["add", 3]]);
  assert.deepEqual(plays(ma).flatMap((c) => c.args.media), uris);
  const other = new FakeMa([]);
  await playSongs(other, uris, () => plays(other).length >= 2);
  assert.equal(plays(other).length, 2);
});

test("a list whose later songs cannot be added plays on with those it has", async () => {
  const ma = new (class extends FakeMa {
    override async command<T = unknown>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
      if (args.option === "add") throw new Error("not found");
      return super.command<T>(cmd, args);
    }
  })([]);
  await playSongs(ma, ["qobuz://track/1", "qobuz://track/2", "qobuz://track/3", "qobuz://track/4"]);
  assert.equal(plays(ma).length, 1);
});
