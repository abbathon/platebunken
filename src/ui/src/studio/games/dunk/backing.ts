/**
 * What the band plays under the drums in Dunk while his own record is not there yet: a bass line and
 * chords, made as they are needed, so they follow any speed. No drums in it: those are what the game is
 * about, and with the demo beat's own underneath, the empty place could not be heard.
 *
 * Sixteen steps to a bar as the grooves: `r` the root, `5` the fifth, `o` the octave; `x` the whole
 * chord, `1` `2` `3` a note of it.
 */
import type { GrooveId } from "./grooves.ts";
import { STYLES, ctx, master, note, type Style } from "../sound.ts";

interface Tune { bass: string; chords: string; on: "piano" | "marimba" }
export const TUNES: Record<GrooveId, Tune> = {
  kjempen: { bass: "r.......5.......", chords: "....x.......x...", on: "piano" },
  klapp: { bass: "r.....r.5.......", chords: "..x...x...x...x.", on: "marimba" },
  stampe: { bass: "r.r.....r.5.....", chords: "....x.....x.x...", on: "piano" },
  regn: { bass: "r.......5.......", chords: "1.2.3.2.1.3.2.3.", on: "marimba" },
  rock: { bass: "r.r.r.r.r.r.r.o.", chords: "x.....x.....x...", on: "piano" },
  disko: { bass: "r.o.r.o.r.o.r.o.", chords: "..x...x...x..x..", on: "piano" },
  hopp: { bass: "r.....r.r.....5.", chords: "..1.x...3.2.x...", on: "marimba" },
  toget: { bass: "r.5.r.5.r.5.r.5.", chords: "x..x..x.x..x..x.", on: "piano" },
};

/** The chords of a demo record, a bar each; another name gets the middle one's. */
export const styleOf = (name: string): Style => STYLES[(name in STYLES ? name : "hav") as keyof typeof STYLES];

function bass(n: number, at: number, seconds: number): void {
  const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = "sawtooth"; o.frequency.value = 440 * 2 ** ((n - 69) / 12);
  f.type = "lowpass"; f.frequency.value = 520;
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.3, at + 0.01); g.gain.exponentialRampToValueAtTime(0.001, at + seconds);
  o.connect(f).connect(g).connect(master);
  o.start(at); o.stop(at + seconds + 0.02);
  o.onended = () => g.disconnect();
}

/** One step of the tune at a context time. */
export function playTune(id: GrooveId, st: Style, bar: number, step: number, at: number, stepSeconds: number): void {
  const t = TUNES[id], k = ((bar % 4) + 4) % 4, root = st.bass[k], ch = st.chords[k];
  const b = t.bass[step], c = t.chords[step];
  if (b !== ".") bass(b === "o" ? root + 12 : b === "5" ? root + 7 : root, at, stepSeconds * 2.6);
  const up = t.on === "marimba" ? 12 : 0;
  if (c === "x") for (const n of ch) void note(t.on, n + up, { when: at, gain: t.on === "piano" ? 0.24 : 0.3 });
  else if (c !== ".") void note(t.on, ch[Number(c) - 1] + up, { when: at, gain: 0.45 });
}
