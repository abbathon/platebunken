/**
 * What stands between a live voice and a howl, for every room that has one (openMic.ts,
 * games/syng.ts): one steady tone (Synge's guard, veggen/syngeLogic.ts), and anything else that
 * never breathes (howl.ts). It holds the gain the voice goes through, turns it down at a howl, and
 * lets it creep back.
 */
import { HOWL_FLOOR, HOWL_MS, HOWL_STEP, howlBin, howlForgive } from "../veggen/syngeLogic.ts";
import type { Voice } from "./games/voice.ts";
import { DIP_GAIN, HowlTest } from "./howl.ts";

/** A howl takes this much of the voice; it creeps back (howlForgive), and never falls under the least. */
const TAKES = 0.4, LEAST = 0.12;
/** For one who sings a whole song it is Synge's own (HOWL_STEP, HOWL_FLOOR): a mistake costs a little of the voice, never the voice. */
const SUNG_TAKES = HOWL_STEP, SUNG_LEAST = HOWL_FLOOR;

export class HowlGuard {
  /** 1, or less while a howl has turned the voice down. */
  held = 1;
  /** The voice goes in here and out of here. */
  readonly node: GainNode;
  readonly #ctx: AudioContext;
  readonly #an: AnalyserNode;
  readonly #db: Float32Array<ArrayBuffer>;
  #test = new HowlTest();
  #tone = { bin: -1, since: 0 };
  #trippedAt = 0;

  readonly #song: boolean;
  /** `song`: somebody sings all through a song. */
  constructor(ctx: AudioContext, song = false) {
    this.#song = song;
    this.#ctx = ctx;
    this.node = ctx.createGain();
    this.#an = ctx.createAnalyser();
    this.#an.fftSize = 2048; this.#an.smoothingTimeConstant = 0.3;
    this.#db = new Float32Array(this.#an.frequencyBinCount);
    this.node.connect(this.#an);
  }

  /** Every `dt` seconds. "howl" when it turned the voice down, "off" when it will not work where he stands. */
  tick(v: Voice, dt: number): "howl" | "off" | null {
    if (v.saying) return null;   // the microphone is shut while a creature speaks
    const now = performance.now();
    this.#an.getFloatFrequencyData(this.#db);
    const bin = howlBin(this.#db);
    if (bin < 0 || Math.abs(bin - this.#tone.bin) > 1) this.#tone = { bin, since: now };
    else if (now - this.#tone.since >= HOWL_MS) { this.#tone = { bin: -1, since: now }; return this.#howled(this.#test.howled()); }

    const said = this.#test.hear(v.rms, v.open, dt);
    if (said === "dip") this.#hold(this.held * DIP_GAIN, 0.01);
    else if (said === "his") this.#hold(this.held, 0.03);
    else if (said) return this.#howled(said);

    if (this.held < 1 && !this.#test.dipping) {
      const was = this.held;
      this.held = howlForgive(this.held, (now - this.#trippedAt) / 1000, dt);
      if (Math.floor(this.held * 25) !== Math.floor(was * 25)) this.#hold(this.held, 0.3);
    }
    return null;
  }

  close(): void { this.node.disconnect(); this.#an.disconnect(); }

  #hold(to: number, s: number): void { this.node.gain.setTargetAtTime(to, this.#ctx.currentTime, s); }
  #howled(what: "howl" | "off"): "howl" | "off" {
    this.held = this.#song ? Math.max(SUNG_LEAST, this.held * SUNG_TAKES) : Math.max(LEAST, this.held * TAKES);
    this.#trippedAt = performance.now();
    this.#hold(this.held, 0.02);
    return what;
  }
}
