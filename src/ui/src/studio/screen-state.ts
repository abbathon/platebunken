/**
 * What the studio screen shows, as numbers. Pure: no DOM, no audio, so it runs under node:test.
 *
 * screen.ts draws from this and from nothing else. Every instrument event — from the JP-1 and
 * the keyboard through the MIDI helper, or from a pad tapped on screen — goes through
 * `ScreenState.apply`, and the screen reads back which bank is up, which keys are held, where
 * the knobs sit and how lit each thing still is.
 *
 * Nothing here counts anything he does. Levels light on a hit and fall back to zero; nothing
 * accumulates, so there is nothing that could become a score (PRODUCT.md).
 */
import type { Bank, StudioEvent } from "./midi.ts";
import { KNOBS, knobStep } from "./voices.ts";

/** The Yamaha PSS-A50's 37 keys, C3 to C6, as its own octave buttons leave them. */
export const KEY_LO = 48;
export const KEY_HI = 84;
export const KEY_COUNT = KEY_HI - KEY_LO + 1;

export const isBlack = (note: number): boolean => [1, 3, 6, 8, 10].includes(((note % 12) + 12) % 12);

/**
 * Which of the 37 drawn keys a note lights, or -1 for none.
 *
 * The keyboard has octave buttons, and a four-year-old will press them. A note shifted out of
 * the drawn range is folded back in by whole octaves, so the key that lights is still the one
 * under his finger in name if not in pitch: a C lights a C. The last key is the top C only —
 * folding the C above it onto it is the same rule.
 */
export function keyIndex(note: number): number {
  if (!Number.isFinite(note)) return -1;
  let n = Math.round(note);
  if (n < 0 || n > 127) return -1;
  while (n < KEY_LO) n += 12;
  while (n > KEY_HI) n -= 12;
  return n - KEY_LO;
}

/**
 * Pads in screen order: row 0 is the top row, as he sees them. The engine and the JP-1 number
 * them from the bottom-left, where a drummer's hand expects pad 0 (midi.ts, PAD_MAP).
 */
export const padAt = (row: number, col: number): number => (3 - row) * 4 + col;

/**
 * Which pad starts which game in the chooser, pad 0 first: the row nearest him, then the ones
 * above. A game's pad never changes; one the parent switched off leaves its pad dark, so the
 * others stay where he learned them. The number on the tile is the pad's, and the key's (1-9).
 */
export const GAME_PADS = ["kjempe", "bokstav", "telle", "konsert", "papegoye", "syng", "remiks", "band", "snurr", "loype", "dunk", "refreng", "synge"] as const;
export const padOfGame = (id: string): number => (GAME_PADS as readonly string[]).indexOf(id);

/** What lies over the pads in the studio: nothing, the games, his tracks, or the kits. */
export type Panel = "pads" | "games" | "tracks" | "box";

/** ‹ and Esc, everywhere the same: one step back. Game, chooser, studio, crate. */
export function stepBackTo(at: { game: boolean; panel: Panel }): "games" | "pads" | "crate" {
  if (at.game) return "games";
  return at.panel === "pads" ? "crate" : "pads";
}

/** The bank's shape, so colour is never the only thing that says which bank is up. */
export const BANK_SHAPES = ["circle", "triangle", "square"] as const;

/**
 * What each knob is for, as the colour role it is drawn in. The three that change the sound
 * now (echo, filter, pitch: voices.ts KNOBS) wear the three instrument colours. The next two,
 * the amp's gain and tone when the guitar arrives (plan §1), are the keys' white, as in the
 * comp; the last three are printed in the machine's own colour. All of them still turn: a knob
 * that ignores the hand would look broken.
 */
export type KnobTone = "k1" | "k2" | "k3" | "w" | "print";
export const knobTone = (i: number): KnobTone => {
  switch (KNOBS[i]?.name) {
    case "echo": return "k2";
    case "filter": return "k3";
    case "pitch": return "k1";
    case "spare3": case "spare4": return "w";
    default: return "print";
  }
};

/** What the record is doing, as the disc behind the cover shows it. */
export type RecordDisplay = "off" | "playing" | "ducked" | "paused";
export type RecordMode = "mix" | "duck" | "pause";

/**
 * The disc's state, from what the page knows.
 *
 * The server does the ducking and pausing (src/server/studio.ts) and the page never waits to
 * hear what it did, so this mirrors the server's rules from the same inputs: the parent's mode,
 * whether he is playing (the activity the page itself reports), and whether a record is on.
 *   - no record:                             off — the disc is not out
 *   - record not playing (he paused it):     paused
 *   - duck, and he is playing:               ducked
 *   - pause, and he is playing:              paused (the server has stopped it for him)
 *   - otherwise, mix included:               playing
 * The server skips its part when it cannot reach the player; the disc then says what was asked
 * for rather than what happened, which is the honest limit of a page that never blocks on it.
 */
export function recordDisplay(o: { hasRecord: boolean; playing: boolean; mode: RecordMode; active: boolean }): RecordDisplay {
  if (!o.hasRecord) return "off";
  if (!o.playing) return "paused";
  if (o.active && o.mode === "duck") return "ducked";
  if (o.active && o.mode === "pause") return "paused";
  return "playing";
}

/**
 * Whether an instrument event should bring the studio up. The instrument is the way in: a pad
 * hit or a key pressed on the crate or a record's page opens the studio. Letting go of a key
 * and turning a knob are not playing, and the parent's settings are never interrupted.
 */
export function entersStudio(e: StudioEvent, view: string): boolean {
  if (view !== "crate" && view !== "album") return false;
  return e.kind === "pad" || (e.kind === "key" && e.on);
}

/** What one event lit, for the screen to answer with: a burst from that pad or key. */
export type Hit =
  | { kind: "pad"; bank: Bank; index: number; velocity: number }
  | { kind: "key"; key: number; velocity: number };

/** How quickly a hit's light falls back, per second (e^-rate·t). */
const PAD_FALL = 3;
const KNOB_FALL = 2;

/**
 * Safe flashing for the pads themselves. A pad hit again within this gap is being drummed, and
 * dark-to-full on every hit would be a flash per hit at whatever rate he drums. So while hits
 * keep coming that fast the pad does not fall below PAD_FLOOR: a run of hits reads as a pad
 * that stays lit and brightens, not as dark/light pairs.
 */
export const PAD_REPEAT_S = 1 / 3;
export const PAD_FLOOR = 0.5;

export class ScreenState {
  bank: Bank = 0;
  readonly knobs: number[] = KNOBS.map((k) => k.initial);
  readonly pad = new Float32Array(16);
  readonly key = new Float32Array(KEY_COUNT);
  readonly knob = new Float32Array(KNOBS.length);
  /** Seconds since each pad's last hit, and how long its floor still holds. */
  readonly #since = new Float32Array(16).fill(Infinity);
  readonly #hold = new Float32Array(16);
  /** Held notes, as played (unfolded), so a release finds the note it is releasing. */
  readonly #held = new Set<number>();

  /** Keys lit because a note on them is held. A held key stays lit until it is let go. */
  heldKeys(): Set<number> {
    const out = new Set<number>();
    for (const n of this.#held) {
      const i = keyIndex(n);
      if (i >= 0) out.add(i);
    }
    return out;
  }

  get holding(): boolean { return this.#held.size > 0; }

  /** Take one event in. Returns what to celebrate, or null when nothing was played. */
  apply(e: StudioEvent): Hit | null {
    if (e.kind === "pad") {
      if (e.index < 0 || e.index >= 16) return null;
      this.bank = e.bank;
      this.pad[e.index] = 1;
      if (this.#since[e.index] < PAD_REPEAT_S) this.#hold[e.index] = PAD_REPEAT_S;
      this.#since[e.index] = 0;
      return { kind: "pad", bank: e.bank, index: e.index, velocity: e.velocity };
    }
    if (e.kind === "key") {
      const i = keyIndex(e.note);
      if (!e.on) {
        this.#held.delete(e.note);
        return null;
      }
      this.#held.add(e.note);
      if (i < 0) return null;
      this.key[i] = 1;
      return { kind: "key", key: i, velocity: e.velocity };
    }
    if (e.kind !== "knob" || e.index < 0 || e.index >= this.knobs.length) return null;
    if (e.bank === 1 && e.index === 0) return null;   // the mix knob (mixFromKnob), not an effect
    this.knobs[e.index] = knobStep(this.knobs[e.index], e);
    this.knob[e.index] = 1;
    return null;
  }

  /** A knob back where it starts (the engine's pitch, centred: engine.ts `centrePitch`). */
  resetKnob(name: (typeof KNOBS)[number]["name"]): void {
    const i = KNOBS.findIndex((k) => k.name === name);
    this.knobs[i] = KNOBS[i].initial;
  }

  /** The bank chosen on screen, for the pads tapped on screen. */
  setBank(b: Bank): void { this.bank = b; }

  /** Everything let go: the studio is going away, or the helper dropped. */
  releaseAll(): void { this.#held.clear(); }

  /**
   * Let the light fall back over `dt` seconds. A held key stays at full. Returns whether
   * anything is still lit, so the screen can stop drawing when nothing moves.
   */
  decay(dt: number): boolean {
    const pf = Math.exp(-dt * PAD_FALL), kf = Math.exp(-dt * KNOB_FALL);
    const held = this.heldKeys();
    let any = held.size > 0;
    const fall = (a: Float32Array, f: number, keep?: Set<number>) => {
      for (let i = 0; i < a.length; i++) {
        if (keep?.has(i)) { a[i] = 1; continue; }
        a[i] = a[i] < 0.01 ? 0 : a[i] * f;
        if (a[i] > 0) any = true;
      }
    };
    fall(this.pad, pf);
    for (let i = 0; i < 16; i++) {
      this.#since[i] += dt;
      if (this.#hold[i] > 0) {
        this.#hold[i] = Math.max(0, this.#hold[i] - dt);
        this.pad[i] = Math.max(this.pad[i], PAD_FLOOR);
        any = true;
      }
    }
    fall(this.key, pf, held);
    fall(this.knob, kf);
    return any;
  }
}

/**
 * Safe flashing (WCAG 2.3.1, and a child's bedroom at night): the disc behind the cover may
 * pulse at most three times a second, however fast he plays. Hits that land inside the gap
 * still recolour the disc; they do not bump it again.
 */
export const PULSE_GAP_MS = 1000 / 3;

export class PulseGate {
  #last = -Infinity;
  readonly #gap: number;
  constructor(gapMs = PULSE_GAP_MS) { this.#gap = gapMs; }
  /** True if a pulse may start at `now` (ms). Taking one starts the gap. */
  take(now: number): boolean {
    if (now - this.#last < this.#gap) return false;
    this.#last = now;
    return true;
  }
}

/**
 * The bursts' budget. The kiosk is an old i915 laptop and a child with both hands on sixteen
 * pads makes a lot of hits; past this many in the air, the oldest goes first.
 */
export const MAX_BURSTS = 30;

/**
 * The JP-1's transport keys (studio/midi.ts: 0 ‹, 1 ›, 2 ▶, 3 ■, 4 ●) work the studio's own
 * machine, only while it is on screen and no game runs: ▶ starts the loop (or plays his beat on
 * from where ■ left it), ■ ends a recording, then stops the loop and keeps his beat, and only a
 * second ■ while it is stopped clears it. A key pressed by mistake never takes his beat. ● is the
 * microphone everywhere (index.ts), so the red key on screen starts a recording. ‹ is one step back and › is the games, on every screen (main.ts).
 */
export function studioKey(index: number, m: {
  view(): { looping: boolean; recording: boolean };
  toggleLoop(): void; haltLoop(): void; clearLoop(): void; toggleRecord(): void;
}): void {
  const v = m.view();
  if (index === 2 && !v.looping) m.toggleLoop();
  else if (index === 3) { if (v.recording) m.toggleRecord(); else if (v.looping) m.haltLoop(); else m.clearLoop(); }
}

/** KNOB BANK 2's first knob as the mix, -2 … +2 (settings `studioMix`), from its 0..1 position. */
export function mixFromKnob(value: number): number {
  return Math.max(-2, Math.min(2, Math.round(value * 4) - 2));
}
