/**
 * Synthen's rules (synthen.ts), pure, so synthenLogic.test.ts drives them under node: which drawn key
 * a note is, what the notes and the chords are called, which sound is chosen, the computer's keyboard
 * as a piano, and which notes are down when two hands press the same one.
 *
 * SONGS THAT WAIT FOR HER (docs/research/26-fm1-synth.md §7.3) come in here and in synthen.ts `down`:
 * a song's steps are notes in KEY_LO..KEY_HI, `drawnKey` already lets the right note count in any
 * octave, and `keyBox` says where a falling note lands.
 */

// ── the drawn keys ────────────────────────────────────────────────────
/** The synth's 27 keys, F3 to G5. Its OCT button moves the notes, never the drawing. */
export const KEY_LO = 53, KEY_HI = 79;
const BLACK = new Set([1, 3, 6, 8, 10]);
export const isBlack = (note: number): boolean => BLACK.has(((note % 12) + 12) % 12);
export const KEYS: readonly number[] = Array.from({ length: KEY_HI - KEY_LO + 1 }, (_, i) => KEY_LO + i);
export const WHITES = KEYS.filter((n) => !isBlack(n)).length;

/** The drawn key for any note: itself, or the same note an octave or more away. */
export function drawnKey(note: number): number {
  let n = note;
  while (n < KEY_LO) n += 12;
  while (n > KEY_HI) n -= 12;
  return n;
}

/** Where a drawn key stands along the keyboard, in white keys from the left: its left edge and its width. */
export const BLACK_W = 0.6;
export function keyBox(note: number): { x: number; w: number; black: boolean } {
  const before = KEYS.filter((n) => n < note && !isBlack(n)).length;
  if (!isBlack(note)) return { x: before, w: 1, black: false };
  // As on a real piano the black keys lean outwards in their groups of two and three.
  const lean = ({ 1: -0.08, 3: 0.08, 6: -0.1, 8: 0, 10: 0.1 } as Record<number, number>)[note % 12]!;
  return { x: before - BLACK_W / 2 + lean, w: BLACK_W, black: true };
}
/** The middle of a drawn key, 0..1 of the keyboard. */
export const keyMiddle = (note: number): number => { const b = keyBox(note); return (b.x + b.w / 2) / WHITES; };

// ── what they are called ──────────────────────────────────────────────
/** As a Norwegian songbook has them: H for the seventh white key, B for the black one under it. */
const NAMES = ["C", "Ciss", "D", "Diss", "E", "F", "Fiss", "G", "Giss", "A", "B", "H"] as const;
/** The black keys' other name, read from the key above. */
const OTHER: Readonly<Record<number, string>> = { 1: "Dess", 3: "Ess", 6: "Gess", 8: "Ass", 10: "Aiss" };
const pc = (note: number): number => ((note % 12) + 12) % 12;
export const noteName = (note: number): string => NAMES[pc(note)];
/** What is printed on a key: one name, or both of a black key's. */
export const keyNames = (note: number): string[] => (OTHER[pc(note)] ? [NAMES[pc(note)], OTHER[pc(note)]] : [NAMES[pc(note)]]);

const DUR = ["C", "Dess", "D", "Ess", "E", "F", "Fiss", "G", "Ass", "A", "B", "H"] as const;
const MOLL = ["C", "Ciss", "D", "Ess", "E", "F", "Fiss", "G", "Giss", "A", "B", "H"] as const;
const LETTER = ["C", "D", "E", "F", "G", "A", "H"], NATURAL = [0, 2, 4, 5, 7, 9, 11];
/** A chord's note by the letter it stands on: the third of Ass-dur is a C, and the fifth of it an Ess, never a Diss. */
function spell(root: string, letters: number, tone: number): string {
  const at = (LETTER.indexOf(root === "B" ? "H" : root === "Ass" ? "A" : root === "Ess" ? "E" : root[0]) + letters) % 7;
  const off = pc(tone - NATURAL[at]);
  if (off === 0) return LETTER[at];
  if (off === 1) return `${LETTER[at]}iss`;
  if (off === 11) return LETTER[at] === "H" ? "B" : LETTER[at] === "A" || LETTER[at] === "E" ? `${LETTER[at]}ss` : `${LETTER[at]}ess`;
  return NAMES[tone];
}

/** `steps` in half tones over the root, and `letters` in white keys: what each of them is called. */
interface Shape { steps: readonly number[]; letters: readonly number[]; roots: readonly string[]; say: string }
const CHORDS: readonly Shape[] = [
  { steps: [0, 4, 7], letters: [0, 2, 4], roots: DUR, say: "-dur" },
  { steps: [0, 3, 7], letters: [0, 2, 4], roots: MOLL, say: "-moll" },
  { steps: [0, 4, 7, 10], letters: [0, 2, 4, 6], roots: DUR, say: "7" },
  { steps: [0, 3, 7, 10], letters: [0, 2, 4, 6], roots: MOLL, say: "m7" },
  { steps: [0, 4, 7, 11], letters: [0, 2, 4, 6], roots: DUR, say: "maj7" },
  { steps: [0, 5, 7], letters: [0, 3, 4], roots: DUR, say: "sus4" },
  { steps: [0, 2, 7], letters: [0, 1, 4], roots: DUR, say: "sus2" },
  { steps: [0, 3, 6], letters: [0, 2, 4], roots: MOLL, say: "dim" },
  { steps: [0, 4, 8], letters: [0, 2, 4], roots: DUR, say: "aug" },
];

export interface Chord { name: string; notes: string[] }
/**
 * The chord she holds, by name, and its notes from the bottom up; null when what she holds has no name
 * here, and then the room says nothing. Where two names fit, the lowest note is the root.
 */
export function chordOf(held: Iterable<number>): Chord | null {
  const pcs = [...new Set([...held].sort((a, b) => a - b).map(pc))];
  if (pcs.length < 3) return null;
  for (const root of pcs) {
    for (const c of CHORDS) {
      if (c.steps.length !== pcs.length || !c.steps.every((s) => pcs.includes((root + s) % 12))) continue;
      const on = c.roots[root];
      return { name: `${on}${c.say}`, notes: pcs.map((p) => spell(on, c.letters[c.steps.indexOf(pc(p - root))], p)) };
    }
  }
  return null;
}

// ── the sounds ────────────────────────────────────────────────────────
export const SOUNDS = [
  { id: "piano", name: "Piano" },
  { id: "elpiano", name: "Elpiano" },
  { id: "orgel", name: "Orgel" },
  { id: "spilledase", name: "Spilledåse" },
  { id: "marimba", name: "Marimba" },
  { id: "nordlys", name: "Nordlys" },
  { id: "romskip", name: "Romskip" },
  { id: "katt", name: "Katt" },
] as const;
export type SoundId = (typeof SOUNDS)[number]["id"];
export const soundFor = (saved: string | null | undefined): SoundId => SOUNDS.find((s) => s.id === saved)?.id ?? "piano";
/** ← and → go round; 1 to 8 pick one; any other key chooses nothing. */
export function soundKey(key: string, now: SoundId): SoundId | null {
  const at = SOUNDS.findIndex((s) => s.id === now), n = SOUNDS.length;
  if (key === "ArrowRight") return SOUNDS[(at + 1) % n].id;
  if (key === "ArrowLeft") return SOUNDS[(at + n - 1) % n].id;
  return /^[1-9]$/.test(key) ? SOUNDS[Number(key) - 1]?.id ?? null : null;
}

// ── the computer's keyboard as a piano ────────────────────────────────
/**
 * By where the key is (`KeyboardEvent.code`), not what it says, so Ø Æ Å work on her keyboard and the
 * same places on any other. The middle row is the white keys from C, the row over it the black ones.
 */
const CODES: Readonly<Record<string, number>> = {
  KeyA: 60, KeyW: 61, KeyS: 62, KeyE: 63, KeyD: 64, KeyF: 65, KeyT: 66, KeyG: 67, KeyY: 68, KeyH: 69, KeyU: 70, KeyJ: 71,
  KeyK: 72, KeyO: 73, KeyL: 74, KeyP: 75, Semicolon: 76, Quote: 77, BracketLeft: 78,
};
export const codeNote = (code: string): number | null => CODES[code] ?? null;
const LETTERS: Readonly<Record<string, string>> = { Semicolon: "Ø", Quote: "Æ", BracketLeft: "Å" };
/** What is printed on the computer key that plays this note, or null. */
export function letterFor(note: number): string | null {
  const code = Object.keys(CODES).find((c) => CODES[c] === note);
  return code ? LETTERS[code] ?? code.slice(3) : null;
}

// ── which notes are down ──────────────────────────────────────────────
/**
 * The synth, the computer's keyboard and the mouse can hold the same note. It sounds from the first
 * and ends with the last. `down` and `up` say whether something changed.
 */
export type Hand = "synth" | "tastatur" | "mus";
export class Hands {
  readonly #by = new Map<number, Set<Hand>>();
  get notes(): number[] { return [...this.#by.keys()]; }
  has(note: number): boolean { return this.#by.has(note); }
  down(hand: Hand, note: number): boolean {
    const on = this.#by.get(note);
    if (on) { on.add(hand); return false; }
    this.#by.set(note, new Set([hand]));
    return true;
  }
  up(hand: Hand, note: number): boolean {
    const on = this.#by.get(note);
    if (!on?.delete(hand) || on.size) return false;
    this.#by.delete(note);
    return true;
  }
  /** One hand gone (the cable, the page's focus), or all of them: the notes that end. */
  clear(hand?: Hand): number[] {
    const ended: number[] = [];
    for (const [note, on] of [...this.#by]) {
      if (hand) on.delete(hand); else on.clear();
      if (!on.size) { this.#by.delete(note); ended.push(note); }
    }
    return ended;
  }
}

// ── whether it is still her ───────────────────────────────────────────
/** A pause as long as this is a hand that rests; the synth's arpeggiator never makes one. */
export const REST_MS = 2000;
/** After this long without one, the notes are the synth's own and no longer say that she is here. */
export const MACHINE_MS = 10 * 60_000;
/**
 * When she last played. The room and the screen stay awake for that (main.ts, checkRest), and an
 * arpeggio left going by itself must not keep them so all night: the room closes, and it stops.
 */
export class Playing {
  /** ms, or 0 before the first note. */
  last = 0;
  #heard = -Infinity;
  #since = 0;
  note(now: number): void {
    if (now - this.#heard > REST_MS) this.#since = now;
    this.#heard = now;
    if (now - this.#since < MACHINE_MS) this.last = now;
  }
}

// ── what the room says ────────────────────────────────────────────────
/**
 * The one line on the stage, until she plays. `was`: the synth was here on this visit, so it has been
 * pulled out (or switched off), and the line says what to do rather than what could be.
 */
export function roomLine(s: { synth: boolean; was: boolean; played: boolean }): { head: string; sub: string } | null {
  if (s.played) return null;
  if (s.synth) return { head: "Spill på synthen", sub: "Hvert bilde her oppe er en lyd. Prøv alle!" };
  if (s.was) return { head: "Synthen er ikke koblet til", sub: "Sett kabelen i igjen, og sjekk at synthen er på." };
  return { head: "Spill på tastaturet", sub: "Bokstavene står på tangentene. Start med A S D F G." };
}
