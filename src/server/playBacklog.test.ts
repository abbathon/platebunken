/**
 * A stuck Music Assistant must never hold more than one of our play commands at a time
 * (2026-12-03). Replays the child's 79 real taps from 16:37–18:02 CET that day against a fake
 * MA that behaves as its log showed: every play_media waits 30 s for a stuck playback lock
 * before it proceeds, while our client gives up after 15 s.
 */
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MassClient, MaTimeout } from "../ma/client.ts";
import { latestWins } from "./latestWins.ts";

/** Milliseconds after his first tap: the 79 taps of 16:37–18:02 CET, 2026-12-03, and nothing else. */
const TAPS: number[] = JSON.parse(readFileSync(new URL("./playBacklog.taps.json", import.meta.url), "utf8"));
const OUR_TIMEOUT = 15_000, MA_LOCK_WAIT = 30_000, MA_THEN_WORKS = 4_000;

/** MA as logged: a play command is busy inside MA for lock wait + work, whatever we do. */
class StuckMa extends MassClient {
  inMa = 0; maxInMa = 0; sent = 0;
  constructor() { super({ baseUrl: "http://ma.invalid:8095", token: "t" }); }
  override command<T>(cmd: string): Promise<T> {
    if (cmd !== "player_queues/play_media") return Promise.resolve(undefined as T);
    this.sent++; this.inMa++; this.maxInMa = Math.max(this.maxInMa, this.inMa);
    let answered = false;
    const done = new Promise<T>((resolve) => setTimeout(() => { this.inMa--; answered = true; resolve(undefined as T); }, MA_LOCK_WAIT + MA_THEN_WORKS));
    // Our client's own timer, as MassClient.command sets it; MaTimeout.answered is MA's late reply.
    const timeout = new Promise<T>((_, reject) => setTimeout(() => { if (!answered) reject(new MaTimeout(`Timed out: ${cmd}`, done.then(() => {}))); }, OUR_TIMEOUT));
    return Promise.race([done, timeout]);
  }
}

test("his taps on 2026-12-03 never put two play commands into a stuck MA at once", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const ma = new StuckMa();
    const lane = latestWins();
    const due = TAPS;
    const end = due.at(-1)! + 120_000;
    const settle = () => new Promise((r) => setImmediate(r));
    let k = 0;
    for (let now = 0; now <= end; now += 250) {
      while (k < due.length && due[k] <= now) {
        void lane("kiosk", () => ma.playAlbum("kiosk", "qobuz://album/history")).catch(() => {});
        k++;
      }
      mock.timers.tick(250);
      for (let i = 0; i < 5; i++) await settle();
    }
    assert.equal(ma.maxInMa, 1, `MA held ${ma.maxInMa} of our play commands at once`);
    // 79 taps, 16 commands: the rest were replaced by a newer tap while one was in MA.
    assert.equal(ma.sent, 16);
  } finally {
    mock.timers.reset();
  }
});
