/**
 * A tap while one of her own lists is being put in the speaker's queue (speaker.ts, review N9).
 * Music Assistant looks up every song, so a long list takes a while to add, and next, previous or
 * pause in that time left her with 3 songs, or 15.
 *
 *   node --test src/server/listTaps.test.ts
 *
 * The real speaker.ts and MassClient, against a fake Music Assistant on the far side of the socket.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.MA_HOST = "ma.invalid";
process.env.MA_TOKEN = "t";
const SPEAKER = "her-speaker";
const PART_MS = 30;

const sent: { cmd: string; args: Record<string, unknown> }[] = [];
let queue: string[] = [];
let open = 0, most = 0;
/** MA says no to every play_media. */
let refuse = false;

class FakeWs extends EventTarget {
  static OPEN = 1;
  readyState = 1;
  constructor() {
    super();
    queueMicrotask(() => this.#say({ server_id: "s", schema_version: 31, server_version: "2.10.0", min_supported_schema_version: 1 }));
  }
  send(raw: string): void {
    const m = JSON.parse(raw) as { command: string; message_id: string; args: Record<string, unknown> };
    if (m.command === "auth") return this.#say({ message_id: "auth", result: { authenticated: true } });
    if (m.command === "players/all" || m.command === "player_queues/all") return this.#say({ message_id: m.message_id, result: [] });
    sent.push({ cmd: m.command, args: m.args });
    most = Math.max(most, ++open);
    setTimeout(() => {
      open--;
      if (refuse && m.command === "player_queues/play_media") return this.#say({ message_id: m.message_id, error_code: 3, details: "no such record" });
      if (m.command === "player_queues/play_media") {
        const media = [m.args.media].flat() as string[];
        queue = m.args.option === "replace" ? media : [...queue, ...media];
      }
      this.#say({ message_id: m.message_id, result: null });
    }, m.command === "player_queues/play_media" ? PART_MS : 1);
  }
  close(): void { this.readyState = 3; }
  #say(o: unknown): void { queueMicrotask(() => this.dispatchEvent(Object.assign(new Event("message"), { data: JSON.stringify(o) }))); }
}
(globalThis as { WebSocket: unknown }).WebSocket = FakeWs;

const speaker = await import("./speaker.ts");
const songs = Array.from({ length: 40 }, (_, i) => `qobuz://track/${i}`);
const started = async () => { while (!queue.length) await new Promise((r) => setTimeout(r, 2)); };
const reset = () => { sent.length = 0; queue = []; most = 0; };
const cmds = () => sent.map((s) => s.cmd.split("/").pop());

for (const tap of ["next", "previous", "pause"] as const) {
  for (const early of [true, false]) {
    test(`${tap} ${early ? "before the first song is heard" : "just after the music starts"}: she still gets the whole list`, async () => {
      reset();
      const playing = speaker.play({ uri: "", step: 3, steps: 7, songs }, SPEAKER, 50);
      if (early) await new Promise((r) => setTimeout(r, 5)); else await started();
      await speaker[tap](SPEAKER);
      assert.ok(queue.length < songs.length, "the tap does not wait for the whole list");
      await playing;
      assert.deepEqual(queue, songs);
      assert.equal(cmds().filter((c) => c === tap).length, 1);
      assert.equal(most, 1, "never two commands in Music Assistant at once");
    });
  }
}

test("another record while the list goes in: the rest of the list is not added to it", async () => {
  reset();
  const playing = speaker.play({ uri: "", step: 3, steps: 7, songs }, SPEAKER, 50);
  await started();
  const other = speaker.play({ uri: "qobuz://album/1", step: 3, steps: 7 }, SPEAKER, 50);
  await Promise.all([playing, other]);
  assert.deepEqual(queue, ["qobuz://album/1"]);
});

test("each time something is put on, on this speaker, is counted at the press", async () => {
  reset();
  const before = speaker.playsOn(SPEAKER), his = speaker.playsOn("his-speaker");
  const playing = speaker.play({ uri: "qobuz://album/1", step: 3, steps: 7 }, SPEAKER, 50);
  assert.equal(speaker.playsOn(SPEAKER), before + 1);
  await playing;
  await speaker.pause(SPEAKER);
  assert.equal(speaker.playsOn(SPEAKER), before + 1, "a pause puts nothing on");
  assert.equal(speaker.playsOn("his-speaker"), his);
});

test("what became of a press: asked for, then hers, and nothing at all when Music Assistant refuses", async () => {
  reset();
  const a = speaker.playsOn(SPEAKER);
  assert.equal(speaker.putOnSince(SPEAKER, a), null);
  const good = speaker.play({ uri: "qobuz://album/1", step: 3, steps: 7 }, SPEAKER, 50);
  assert.equal(speaker.putOnSince(SPEAKER, a), "asking");
  await good;
  assert.equal(speaker.putOnSince(SPEAKER, a), "hers");
  const b = speaker.playsOn(SPEAKER);
  refuse = true;
  try { await assert.rejects(speaker.play({ uri: "qobuz://album/2", step: 3, steps: 7 }, SPEAKER, 50)); } finally { refuse = false; }
  assert.equal(speaker.putOnSince(SPEAKER, b), null, "refused: what plays is what played before");
  assert.equal(speaker.putOnSince(SPEAKER, a), "hers", "the good one before it still counts");
  await speaker.play({ uri: "qobuz://album/3", step: 3, steps: 7 }, SPEAKER, 50);
  assert.equal(speaker.putOnSince(SPEAKER, b), "hers");
});
