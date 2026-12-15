/**
 * Timing helpers the learning scenes share: a visual that belongs to a scheduled sound, the next
 * beat of the record, and the chord sounding at a moment (scale.ts has the pure part).
 */
import { ctx, type Clock } from "../sound.ts";
import type { World } from "../scenes.ts";
import { chordsOf } from "./scale.ts";

export const html = (s: string): HTMLElement => { const t = document.createElement("template"); t.innerHTML = s.trim(); return t.content.firstElementChild as HTMLElement; };

/** Run `fn` when the context clock reaches `when` (visuals that belong to a scheduled sound). */
export const at = (when: number, fn: () => void): number => window.setTimeout(fn, Math.max(0, (when - ctx.currentTime) * 1000));

/** The context time of the next beat (div 1), eighth (2) or sixteenth (4) of the record. */
export const nextBeat = (c: Clock, div = 1): number => c.t0 + (Math.ceil(c.at(ctx.currentTime + 0.03) * div) / div) * c.beat;

/** The chord sounding at a context time, from the record playing now (it changes when his own sound arrives). */
export function chordAt(w: World, when: number): number[] {
  const chords = chordsOf(w.record);
  const bar = Math.max(0, Math.floor(w.clock.at(when + 0.01) / 4));
  return chords[bar % chords.length];
}

export const still = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Glow strip keys for a moment, pointing at where to play. */
export function glow(w: World, keys: readonly number[], ms = 2000): void {
  keys.forEach((k) => w.call(k, true));
  setTimeout(() => keys.forEach((k) => w.call(k, false)), ms);
}
