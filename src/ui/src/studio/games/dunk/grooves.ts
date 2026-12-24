/**
 * Dunk's eight grooves, as data (research 27 §9.2), and what each of his pads does. Pure, so
 * grooves.test.ts drives it under node.
 *
 * Sixteen steps to a bar, four to a beat, `x` is a hit. The parts stand in the order he is offered
 * them. Written by us, and so plain that nobody owns them.
 */

/** Every drum there is in Dunk. A drum mat's pieces will be these too (research 27 §8.1). */
export type Drum = "kick" | "snare" | "hat" | "open" | "clap" | "tom" | "tomHi" | "floor";
/** The band's three, left to right on the stage: Foten, Klappen, Tikken. */
export type Member = 0 | 1 | 2;
export type Part = readonly [drum: Drum, steps: string];
export type GrooveId = "kjempen" | "klapp" | "stampe" | "regn" | "rock" | "disko" | "hopp" | "toget";

export interface Groove {
  id: GrooveId;
  /** For the parent and /admin: he never sees a word. */
  name: string;
  /** Its own speed; with his record, the record decides (`tempoFor`). */
  bpm: number;
  parts: readonly Part[];
  /** For two players, where the parts alone leave one of them with nothing to do. */
  two?: readonly Part[];
}

export const GROOVES: readonly Groove[] = [
  // Two children are the giant's two feet.
  { id: "kjempen", name: "Kjempen går", bpm: 100, parts: [["kick", "x...x...x...x..."]], two: [["kick", "x.......x......."], ["floor", "....x.......x..."]] },
  { id: "klapp", name: "Dunk og klapp", bpm: 100, parts: [["kick", "x.......x......."], ["snare", "....x.......x..."]] },
  { id: "stampe", name: "Stampe, stampe, klapp", bpm: 92, parts: [["kick", "x.x.....x.x....."], ["snare", "....x.......x..."]] },
  { id: "regn", name: "Regnet drypper", bpm: 100, parts: [["hat", "x...x...x...x..."], ["kick", "x.......x......."]] },
  { id: "rock", name: "Rockefoten", bpm: 104, parts: [["kick", "x.......x......."], ["snare", "....x.......x..."], ["hat", "x...x...x...x..."]] },
  { id: "disko", name: "Diskokula", bpm: 112, parts: [["kick", "x...x...x...x..."], ["open", "..x...x...x...x."], ["snare", "....x.......x..."]] },
  { id: "hopp", name: "Hopp i sølepytten", bpm: 96, parts: [["kick", "x.....x.x......."], ["snare", "....x.......x..."], ["hat", "x...x...x...x..."]] },
  { id: "toget", name: "Toget", bpm: 100, parts: [["hat", "x.x.x.x.x.x.x.x."], ["kick", "x.......x......."], ["snare", "....x.......x..."]] },
];

export const STEPS = 16;
export const hitsAt = (p: Part, step: number): boolean => p[1][((step % STEPS) + STEPS) % STEPS] === "x";
/** Strong on the beats, softer between them, for whoever plays it: an instrument that cannot say how hard still swings. */
export const accent = (step: number): number => (step % 4 === 0 ? 0.75 : 0.55);

/** Who in the band plays a drum. */
export const memberOf = (d: Drum): Member => (d === "hat" || d === "open" ? 2 : d === "snare" || d === "clap" || d === "floor" ? 1 : 0);

/** Two players: 0 has the foot, 1 the hands. The same split on a mat: one the pedal, one the sticks. */
export type Side = 0 | 1;
export const sideOf = (d: Drum): Side => (memberOf(d) === 0 ? 0 : 1);

export const partsOf = (g: Groove, players: 1 | 2): readonly Part[] => (players === 2 ? g.two ?? g.parts : g.parts);

// ── his pads ─────────────────────────────────────────────────────────

export type Does =
  | { does: "drum"; drum: Drum; side: Side }
  | { does: "groove"; k: number }
  /** One player or two. */
  | { does: "players" };

/** The row nearest him as on bank 1: kick, snare, hi-hat, open hi-hat. Then three drums of his own to play with. */
const ONE: readonly Drum[] = ["kick", "snare", "hat", "open", "clap", "tom", "tomHi"];
/** The pad for one player or two, the last of the second row; the eight grooves lie on the two rows above. */
export const PLAYERS_PAD = 7;

/**
 * What pad `i` does. One player: the drums nearest him. Two: the left half of those two rows is one
 * child's, the foot, whichever of its pads they hit; the right half the other's, the hands, a column
 * a drum where the groove has two for them. The grooves never move.
 */
export function padDoes(i: number, g: Groove, players: 1 | 2): Does {
  if (i >= 8) return { does: "groove", k: i - 8 };
  if (i === PLAYERS_PAD) return { does: "players" };
  if (players === 1) return { does: "drum", drum: ONE[i], side: 0 };
  if (i % 4 < 2) return { does: "drum", drum: "kick", side: 0 };
  return { does: "drum", drum: handAt(i % 4 === 2 ? 0 : 1, g), side: 1 };
}
/** The second player's drum in their left column (0) or right (1): Klappen's to the left of Tikken's, as they stand. */
export function handAt(col: 0 | 1, g: Groove): Drum {
  const hands = partsOf(g, 2).map(([d]) => d).filter((d) => sideOf(d) === 1).sort((a, b) => memberOf(a) - memberOf(b));
  return hands[Math.min(col, hands.length - 1)];
}

/**
 * The pad for one or two lies beside the second player's drums. While those are being drummed it is one
 * more of them, so nobody is thrown out of the game by a hand that lands wide.
 */
export const HANDS_REST_S = 1.2;
export const isDrumNow = (players: 1 | 2, sinceHands: number): boolean => players === 2 && sinceHands < HANDS_REST_S;

// ── the speed ────────────────────────────────────────────────────────

export const SLOWEST = 84, FASTEST = 126;
/**
 * The record decides, halved or doubled until a beat lies between 84 and 126 a minute, or as near
 * that as it gets (a record at 140 fits neither way). Returns how many of the groove's beats go to one
 * of the record's: 1/2, 1 or 2.
 */
export function beatsPerBeat(recordBpm: number): 0.5 | 1 | 2 {
  const off = (bpm: number) => (bpm < SLOWEST ? Math.log(SLOWEST / bpm) : bpm > FASTEST ? Math.log(bpm / FASTEST) : 0);
  let best: 0.5 | 1 | 2 = 1;
  for (const m of [0.5, 2] as const) if (off(recordBpm * m) < off(recordBpm * best)) best = m;
  return best;
}
