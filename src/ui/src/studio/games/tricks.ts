/**
 * What each of his pads is in the voice room (syng.ts), pure, so tricks.test.ts drives it: ten
 * creatures, the funniest and most different nearest him, and six things to do with what he said.
 * Pads 1-10 are the digits 1-9 and 0 too.
 */
import type { EffectId } from "./voicefx.ts";

export const CREATURES: readonly Exclude<EffectId, "plain">[] = ["mus", "kjempe", "robot", "romvesen", "kor", "ekko", "hule", "hall", "telefon", "wah"];
export type Trick = "back" | "slow" | "fast" | "hick" | "own" | "all";
const TRICKS: readonly Trick[] = ["back", "slow", "fast", "hick", "own", "all"];

export type Press = { voice: EffectId } | { trick: Trick };
/** What pad i (0 = bottom left) does. */
export function onPad(i: number): Press | null {
  if (i >= 0 && i < CREATURES.length) return { voice: CREATURES[i] };
  const t = TRICKS[i - CREATURES.length];
  return t === "own" ? { voice: "plain" } : t ? { trick: t } : null;
}
export const padOfVoice = (v: EffectId): number => (v === "plain" ? CREATURES.length + TRICKS.indexOf("own") : CREATURES.indexOf(v));
/** The pad of a key on the keyboard: 1-9 and 0, or -1. */
export const padOfDigit = (k: string): number => (/^[0-9]$/.test(k) ? (Number(k) + 9) % 10 : -1);
/** The next creature round (N). His own voice is left behind. */
export const nextCreature = (v: EffectId): EffectId => CREATURES[(CREATURES.indexOf(v as (typeof CREATURES)[number]) + 1) % CREATURES.length];
/** Who speaks when everyone does, one after the other: the ones that differ most. */
export const EVERYONE: readonly EffectId[] = ["mus", "kjempe", "robot", "romvesen", "kor"];
/** Knob 1, 0..1: from huge (an octave down) to tiny (an octave up); the middle is as it was said. */
export const sizeRate = (knob: number): number => { const off = Math.abs(knob - 0.5) < 0.06 ? 0 : knob - 0.5; return 2 ** (off * 2); };

const line = `fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"`;
/** The tricks' pictures (viewBox 0 0 64 64). */
export const TRICK_FACE: Record<Trick, string> = {
  // Two arrows the wrong way.
  back: `<path d="M32 14 14 32l18 18zM52 14 34 32l18 18z" fill="currentColor"/>`,
  // A snail.
  slow: `<circle cx="28" cy="30" r="17" fill="currentColor"/><path class="hole-line" d="M28 30a5 5 0 1 1 5 5 10 10 0 1 1 5-13" fill="none" stroke-width="4" stroke-linecap="round"/><path d="M8 52h40c7 0 10-6 9-14l-1-9" ${line}/><path d="m56 28 4-9M53 28l-3-9" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/>`,
  // A hare, ears back, running.
  fast: `<ellipse cx="28" cy="40" rx="19" ry="11" fill="currentColor"/><circle cx="47" cy="31" r="9" fill="currentColor"/><path d="M43 25 26 11M48 23 37 7" ${line}/><path d="m13 47-7 8M38 49l9 7" ${line}/><circle class="hole" cx="50" cy="29" r="2.4"/>`,
  // The same bit, again and again.
  hick: `<rect x="6" y="22" width="13" height="20" rx="5" fill="currentColor"/><rect x="25" y="22" width="13" height="20" rx="5" fill="currentColor"/><rect x="44" y="22" width="13" height="20" rx="5" fill="currentColor"/><path d="M10 13h42" ${line} stroke-dasharray="1 10"/>`,
  // A child, himself.
  own: `<circle cx="32" cy="36" r="21" fill="currentColor"/><path d="M13 29c1-15 11-21 20-21 10 0 18 7 18 19-9 1-17-2-21-8-3 6-9 10-17 10z" fill="var(--c1)"/><circle class="hole" cx="25" cy="38" r="3.2"/><circle class="hole" cx="40" cy="38" r="3.2"/><path class="hole-line" d="M25 46c4 5 11 5 15 0" fill="none" stroke-width="3.5" stroke-linecap="round"/>`,
  // Everyone at once.
  all: `<circle cx="16" cy="28" r="11" fill="var(--c2)"/><circle cx="48" cy="28" r="11" fill="var(--c3)"/><circle cx="32" cy="40" r="15" fill="var(--c1)"/><ellipse class="hole" cx="32" cy="45" rx="6" ry="5"/><circle class="hole" cx="26" cy="35" r="2.4"/><circle class="hole" cx="38" cy="35" r="2.4"/>`,
};
