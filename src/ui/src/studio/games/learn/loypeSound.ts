/**
 * What Lysløypa sounds like (loype.ts): his marimba, the creature's hum, and a small band of piano,
 * a low string and brushes from the samples we ship. All of it goes through the games' own way out
 * (../sound.ts), so it is held to the studio's limiter and follows the speaker's volume.
 *
 * What the band has planned can be taken back (`takeBack`): the band follows him, and when he comes
 * sooner than it thought, what it had not played yet is not to be heard.
 */
import { ROOTS, ctx, master, sample } from "../sound.ts";
import { VOICED, type BandBeat } from "./trail.ts";
import type { ChordStep } from "../../../songs.ts";

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const DRUMS = { brush: "drums/shaker.ogg", tick: "drums/hat-closed.flac" } as const;

/** As many sounds as an old laptop carries at once. */
const MOST = 56;

/** One note he struck; turned down when the finger beside it was the one he meant. */
export interface Struck { soften(to: number): void }

export class LoypeSound {
  readonly #bus: GainNode;
  readonly #buffers = new Map<string, AudioBuffer>();
  /** Everything on its way: what is not heard yet can be taken back. */
  #planned: { at: number; src: AudioScheduledSourceNode; out: GainNode }[] = [];
  #held: { out: GainNode; stop(t: number): void } | null = null;
  #chord: ChordStep | null = null;

  constructor() {
    this.#bus = ctx.createGain();
    this.#bus.gain.value = 1.6;   // as loud as the other games' record, measured before the limiter
    this.#bus.connect(master);
    const paths = [...Object.entries(ROOTS).flatMap(([inst, roots]) => roots.map((r) => `${inst}/${r[0]}.ogg`)), ...Object.values(DRUMS)];
    // One that does not come is not missed: its notes are played by the plain tone instead.
    for (const p of paths) void sample(p).then((b) => this.#buffers.set(p, b), () => {});
  }

  #source(src: AudioScheduledSourceNode, out: AudioNode, gain: number, at: number, end?: number): GainNode {
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(out);
    src.start(at);
    if (end !== undefined) {
      // Let go of, not cut off: a cut is a click.
      g.gain.setValueAtTime(gain, Math.max(at, end - 0.12)); g.gain.linearRampToValueAtTime(0, end);
      src.stop(end + 0.01);
    }
    const p = { at, src, out: g };
    this.#planned.push(p);
    // Both fists for a minute: the oldest makes room, faded and not cut.
    if (this.#planned.length > MOST) {
      const old = this.#planned.shift()!, t = ctx.currentTime;
      old.out.gain.cancelScheduledValues(t); old.out.gain.setTargetAtTime(0, t, 0.015);
      old.src.stop(Math.max(t, old.at) + 0.08);
    }
    src.onended = () => { g.disconnect(); this.#planned = this.#planned.filter((x) => x !== p); };
    return g;
  }

  #note(inst: "piano" | "marimba", midi: number, gain: number, at: number, seconds?: number): GainNode {
    const root = ROOTS[inst].reduce((a, b) => (Math.abs(b[1] - midi) < Math.abs(a[1] - midi) ? b : a));
    const buf = this.#buffers.get(`${inst}/${root[0]}.ogg`);
    if (!buf) {
      const o = ctx.createOscillator();
      o.type = "triangle"; o.frequency.value = hz(midi);
      return this.#source(o, this.#bus, gain * 0.4, at, at + (seconds ?? 0.9));
    }
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.playbackRate.value = 2 ** ((midi - root[1]) / 12);
    return this.#source(s, this.#bus, gain, at, seconds === undefined ? undefined : at + seconds);
  }

  /** A pad: its own true note, on the marimba, with a little of the plain tone under it so a long note is long. */
  struck(midi: number, loud: number, when = ctx.currentTime): Struck {
    const at = Math.max(when, ctx.currentTime), g = this.#note("marimba", midi, loud * 0.92, at);
    const o = ctx.createOscillator(), body = ctx.createGain();
    o.frequency.value = hz(midi);
    body.gain.setValueAtTime(0, at); body.gain.linearRampToValueAtTime(loud * 0.17, at + 0.012); body.gain.exponentialRampToValueAtTime(0.0008, at + 1.1);
    const tail = this.#source(o, this.#bus, 1, at, at + 1.15);
    o.disconnect(); o.connect(body).connect(tail);
    return { soften: (to) => { for (const x of [g, tail]) x.gain.setTargetAtTime(x.gain.value * to, ctx.currentTime, 0.015); } };
  }

  /** The creature hums the next note: soft, with a slow start, and nothing like a hit. */
  hum(midi: number): void {
    const t = ctx.currentTime + 0.01, o = ctx.createOscillator(), wob = ctx.createOscillator(), depth = ctx.createGain();
    const lp = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = "triangle"; o.frequency.value = hz(midi);
    wob.frequency.value = 5.2; depth.gain.value = hz(midi) * 0.006;
    lp.type = "lowpass"; lp.frequency.value = 720;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.24, t + 0.12); g.gain.setValueAtTime(0.24, t + 0.42); g.gain.linearRampToValueAtTime(0, t + 0.75);
    wob.connect(depth).connect(o.frequency);
    o.connect(lp).connect(g).connect(this.#bus);
    o.start(t); wob.start(t); o.stop(t + 0.8); wob.stop(t + 0.8);
    o.onended = () => { g.disconnect(); wob.disconnect(); };
  }

  /** One place in the band's bar. `level` is how much of the band there is. */
  band(b: BandBeat, at: number, level: number): void {
    if (b.bass !== undefined) this.#note("piano", b.bass, 0.52 * level, at, 1.5);
    for (const n of b.chord ?? []) this.#note("piano", n, 0.2 * level, at, 0.7);
    const buf = this.#buffers.get(b.brush >= 0.6 ? DRUMS.brush : DRUMS.tick);
    if (buf && b.brush) {
      const s = ctx.createBufferSource();
      s.buffer = buf;
      this.#source(s, this.#bus, (b.brush >= 0.6 ? 0.2 : 0.09) * b.brush * level, at);
    }
  }

  /** The chord that stands until he comes: softer and softer, and never a stop. Null: nobody holds anything. */
  hold(chord: ChordStep | null, level = 1): void {
    if (chord === this.#chord && this.#held) { this.#swell(this.#held.out, level); return; }
    this.#held?.stop(ctx.currentTime);
    this.#held = null;
    this.#chord = chord;
    if (chord === null) return;
    const t = ctx.currentTime, out = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = 900;
    const voices = VOICED[chord].map((n, k) => {
      const o = ctx.createOscillator();
      o.type = "triangle"; o.frequency.value = hz(n + 12); o.detune.value = (k - 1) * 4;
      o.connect(lp); o.start(t);
      return o;
    });
    out.gain.value = 0;
    lp.connect(out).connect(this.#bus);
    this.#swell(out, level);
    this.#held = {
      out,
      stop: (at) => {
        out.gain.cancelScheduledValues(at); out.gain.setTargetAtTime(0, at, 0.09);
        for (const o of voices) o.stop(at + 0.6);
        voices[0].onended = () => { lp.disconnect(); out.disconnect(); };
      },
    };
  }
  #swell(out: GainNode, level: number): void {
    const t = ctx.currentTime;
    out.gain.cancelScheduledValues(t);
    out.gain.setTargetAtTime(0.05 * level, t, 0.08);
    out.gain.setTargetAtTime(0.012 * level, t + 0.8, 3.2);
  }

  /** What was planned and has not been heard is not to be. */
  takeBack(): void {
    const t = ctx.currentTime;
    for (const p of this.#planned) if (p.at > t) { try { p.src.stop(0); } catch { /* it never began */ } }
    this.#planned = this.#planned.filter((p) => p.at <= t);
  }

  /** He has left: what rings dies away under the way out. */
  close(): void {
    this.takeBack();
    this.hold(null);
    this.#bus.gain.setTargetAtTime(0, ctx.currentTime + 0.25, 0.12);
    setTimeout(() => this.#bus.disconnect(), 1500);
  }
}
