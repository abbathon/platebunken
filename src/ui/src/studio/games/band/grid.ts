/**
 * The band's grid as state (band.ts draws it, engine.ts plays it): which clip each track plays,
 * what waits for the next bar, who is muted or alone, and the undo history. Pure: no DOM and no
 * audio, so the rules are tested on their own (grid.test.ts).
 *
 * The rules, from research 19 §4:
 *   - Nothing changes mid-bar. A press only queues; the bar line lands it (`land`).
 *   - Press a clip: it starts at the next bar. Press the one playing: it stops at the next bar.
 *     Press the one waiting: it stops waiting.
 *   - A row's arrow (a scene) starts that row on every track; a track with nothing there stops.
 *   - Tap a character: it is muted (its eyes close). Hold it: only it is heard. Hold it again:
 *     everyone is back.
 *   - The big back arrow undoes the last thing he did, up to twenty times. Nothing he does
 *     loses anything: undo restores what played, who was muted, and the style.
 */

/** The band's tracks, in their fixed order on screen and on the JP-1 (pads.ts). */
export type TrackKind = "drums" | "bass" | "chords" | "melody" | "voice" | "record";
export const KINDS: readonly TrackKind[] = ["drums", "bass", "chords", "melody", "voice", "record"];

/** The band he gets: his voice only with the studio's microphone, so no column waits on nothing. */
export const kindsFor = (mic: boolean): TrackKind[] => KINDS.filter((k) => mic || k !== "voice");

export const ROWS = 4;

/** One track's state. `slots` holds whatever the engine plays (a clip, a take, a stretch of the record). */
export interface Lane<S = unknown> {
  kind: TrackKind;
  slots: (S | null)[];
  /** The slot playing now (-1: none). */
  playing: number;
  /** What happens at the next bar: a slot to start, -1 to stop, undefined nothing. */
  queued: number | undefined;
  muted: boolean;
  /** 0..1, knobs 1–6. */
  vol: number;
}

export const lane = <S>(kind: TrackKind, vol = 0.85): Lane<S> =>
  ({ kind, slots: Array<S | null>(ROWS).fill(null), playing: -1, queued: undefined, muted: false, vol });

/** A clip: start it at the next bar, or stop it if it is the one playing. A press on an empty slot does nothing. */
export function press(t: Lane, slot: number): void {
  if (!t.slots[slot]) return;
  if (t.queued === slot) t.queued = undefined;
  else if (t.playing === slot && t.queued === undefined) t.queued = -1;
  else t.queued = slot;
}

/** A scene: every track starts its clip in this row; a track with nothing there stops. */
export function scene(lanes: readonly Lane[], row: number): void {
  for (const t of lanes) t.queued = t.slots[row] ? row : -1;
}

/** Everything stops at the next bar. */
export function stopAll(lanes: readonly Lane[]): void {
  for (const t of lanes) t.queued = -1;
}

/** The bar line: what waited lands. A slot that emptied meanwhile stops its track. */
export function land(lanes: readonly Lane[]): void {
  for (const t of lanes) {
    if (t.queued === undefined) continue;
    t.playing = t.queued >= 0 && t.slots[t.queued] ? t.queued : -1;
    t.queued = undefined;
  }
}

/** Nothing plays and nothing waits: a press should sound at once, not after a silent bar. */
export const idle = (lanes: readonly Lane[]): boolean => lanes.every((t) => t.playing < 0);

/** Who is heard: not muted, and the solo one if there is a solo. */
export const audible = (lanes: readonly Lane[], solo: number | null, i: number): boolean =>
  !!lanes[i] && !lanes[i].muted && (solo === null || solo === i);

/** Hold a character: it alone; hold it again (or another): that. */
export const toggleSolo = (solo: number | null, i: number): number | null => (solo === i ? null : i);

/** What undo brings back. A few bytes per step. */
export interface Snap {
  playing: number[]; muted: boolean[]; solo: number | null; style: number;
  /** The voice track's slots as they were (band.ts adds them), so an emptied take comes back. */
  voice?: readonly unknown[];
}

export const snap = (lanes: readonly Lane[], solo: number | null, style: number): Snap => ({
  // What will be playing once the bar lands: a press he made a moment ago counts as done.
  playing: lanes.map((t) => (t.queued !== undefined ? t.queued : t.playing)),
  muted: lanes.map((t) => t.muted),
  solo, style,
});

/**
 * Put a snapshot back: what played is queued for the next bar (the band never jumps mid-bar),
 * mutes are at once. Returns the solo and style to restore.
 */
export function restore(lanes: readonly Lane[], s: Snap): { solo: number | null; style: number } {
  lanes.forEach((t, i) => {
    const want = s.playing[i] ?? -1;
    t.queued = want !== t.playing ? want : undefined;
    t.muted = s.muted[i] ?? false;
  });
  return { solo: s.solo !== null && s.solo < lanes.length ? s.solo : null, style: s.style };
}

/** The last twenty things he did. */
export class History {
  #steps: Snap[] = [];
  readonly size: number;
  constructor(size = 20) { this.size = size; }
  push(s: Snap): void {
    this.#steps.push(s);
    if (this.#steps.length > this.size) this.#steps.shift();
  }
  pop(): Snap | undefined { return this.#steps.pop(); }
  get length(): number { return this.#steps.length; }
  clear(): void { this.#steps = []; }
}

/**
 * Change which tracks there are (his microphone came or went), keeping each kept track as it
 * was. Returns the new lanes, in KINDS order.
 */
export function relane<L extends Lane>(old: readonly L[], kinds: readonly TrackKind[], make: (kind: TrackKind) => L): L[] {
  return kinds.map((k) => old.find((t) => t.kind === k) ?? make(k));
}
