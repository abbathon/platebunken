/** What the drawing of a child's room knows without a page (room.ts), so that it can be tested. */

/** As the server says it (roomLight.ts, LampView). */
export interface RoomLamp { k: string; on: boolean; level: number; colour: string | null; ok: boolean }
export interface RoomNow { v: string; lamps: RoomLamp[] }

export const FOLLOW_MS = 5000;

/** Christmas in the room: from 1 December to the twentieth day of Christmas, 13 January. */
export const christmasIn = (d: Date): boolean => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 13);

/**
 * What each lamp shows: what is true, or what was just pressed until the lamp has followed.
 */
export class LampsShown {
  #now = new Map<string, RoomLamp>();
  #asked = new Map<string, { on: boolean; until: number }>();

  /** What the server says now. */
  tell(lamps: readonly RoomLamp[], at: number): void {
    this.#now = new Map(lamps.map((l) => [l.k, l]));
    for (const [k, a] of this.#asked) {
      const l = this.#now.get(k);
      if (!l || !l.ok || l.on === a.on || at >= a.until) this.#asked.delete(k);
    }
  }

  /** A press on one: what to ask for, or null when it cannot be switched now. */
  press(k: string, at: number, on = !this.show(k, at)?.on): boolean | null {
    if (!this.#now.get(k)?.ok) return null;
    this.#asked.set(k, { on, until: at + FOLLOW_MS });
    return on;
  }

  show(k: string, at: number): RoomLamp | null {
    const l = this.#now.get(k), a = this.#asked.get(k);
    if (!l) return null;
    // One that comes on has no level yet: as bright as the drawing goes.
    return a && at < a.until && a.on !== l.on ? { ...l, on: a.on, level: a.on ? l.level || 100 : 0 } : l;
  }

  /** Give up the presses no lamp has followed. */
  tire(at: number): void { for (const [k, a] of this.#asked) if (at >= a.until) this.#asked.delete(k); }

  /** When the first press that still waits for its lamp is given up, or null when none does. */
  get until(): number | null { return this.#asked.size ? Math.min(...Array.from(this.#asked.values(), (a) => a.until)) : null; }

  all(at: number): RoomLamp[] { return [...this.#now.keys()].map((k) => this.show(k, at)!); }
}

export type Dir = "left" | "right" | "up" | "down";
export interface Spot { x: number; y: number }
export interface Rect { left: number; right: number; top: number; bottom: number }

/** How far a point is from the nearest of a lamp's drawn parts. The places to press overlap; what is drawn hardly does. */
export const farFrom = (p: Spot, parts: readonly Rect[]): number =>
  Math.min(Infinity, ...parts.map((r) => Math.hypot(Math.max(r.left - p.x, 0, p.x - r.right), Math.max(r.top - p.y, 0, p.y - r.bottom))));

/** The lamp an arrow goes to, by the middle of each: the one furthest along for the least aside. -1: none lies that way. */
export function lampThatWay(from: Spot, to: readonly Spot[], dir: Dir): number {
  let best = -1, least = Infinity;
  to.forEach((t, i) => {
    const dx = t.x - from.x, dy = t.y - from.y;
    const along = dir === "right" ? dx : dir === "left" ? -dx : dir === "down" ? dy : -dy, aside = Math.abs(dir === "left" || dir === "right" ? dy : dx);
    if (along <= 4 || aside > along * 3) return;
    const cost = along + aside * 1.5;
    if (cost < least) { least = cost; best = i; }
  });
  return best;
}
