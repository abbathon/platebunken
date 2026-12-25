/**
 * A finger on her page. Kiosk 2 is a laptop with a touch screen (2026-12-25), and the page was made
 * for its keys and its trackpad. What a finger needs that they do not stands here as plain rules;
 * main.ts listens, and style.css says that the page never zooms and never goes back by a swipe.
 *
 * A double tap is the one that did harm: the first tap on a sleeve opened the record's page, and the
 * second landed on a song in it and played it. Nobody has read a new page in under half a second, so
 * a second tap on the same spot, after the page changed under it, is part of the first.
 */
export const DOUBLE_MS = 500;
/** How far apart two taps of one double tap can land. */
export const NEAR_PX = 40;

export interface Tap { at: number; x: number; y: number; kind: string }

/**
 * What something she tapped is, by the names of its data attributes: the same button drawn again is
 * the same (− pressed twice), and so is the next sleeve in the rack, but a song where a sleeve was is not.
 */
export function kindOf(el: { dataset: Record<string, string | undefined>; className: unknown } | null): string {
  if (!el) return "";
  return Object.keys(el.dataset).sort().join(" ") || String(el.className);
}

/** The second tap of a double tap on something that has gone. `there`: what lies now where the first tap was. */
export function strayTap(last: Tap | null, now: Pick<Tap, "at" | "x" | "y">, there: string): boolean {
  return !!last && now.at - last.at < DOUBLE_MS && Math.hypot(now.x - last.x, now.y - last.y) < NEAR_PX && there !== last.kind;
}

/** A swipe sideways over a page that turns: −1 back, 1 on, 0 when it was no swipe (or went more down than sideways). */
export const SWIPE_PX = 60;
export function swipeTurn(dx: number, dy: number): -1 | 0 | 1 {
  return Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(dy) * 1.5 ? 0 : dx > 0 ? -1 : 1;
}

/**
 * Fingers on the piano's keys (synthen.ts): each holds a key of its own, so a chord is three of
 * them. A key ends when the last finger on it leaves. Both answers are the notes that change.
 */
export class Fingers {
  readonly #on = new Map<number, number>();
  /** This finger is on this key now, new or from another one. */
  press(id: number, note: number): { down: number | null; up: number | null } {
    const was = this.#on.get(id) ?? null;
    if (was === note) return { down: null, up: null };
    const held = this.#held(note);
    this.#on.set(id, note);
    return { down: held ? null : note, up: was !== null && !this.#held(was) ? was : null };
  }
  /** This finger is gone: the note that ends, if no other finger is on it. */
  lift(id: number): number | null {
    const was = this.#on.get(id);
    if (was === undefined) return null;
    this.#on.delete(id);
    return this.#held(was) ? null : was;
  }
  clear(): void { this.#on.clear(); }
  #held(note: number): boolean { return [...this.#on.values()].includes(note); }
}
