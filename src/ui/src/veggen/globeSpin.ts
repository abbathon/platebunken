/**
 * Spinning Verden rundt's globe by hand: a finger, the mouse button held, or two fingers on the
 * trackpad. Her first instinct in front of it was to spin it (2026-12-25), and it only took taps.
 *
 * As a real one: the land under the finger stays under it, a flick keeps it turning, a touch stops
 * it, and when it has slowed it settles on the country nearest the middle. Only the numbers are
 * here; verdenGlobe.ts draws, verden.ts picks.
 */
export type Turn = [lon: number, lat: number];

/** Degrees a second: above this a flick is no faster (a full turn in half a second is a blur). */
export const MAX_SPEED = 620;
/** Below this it has stopped, and settles. */
export const STOP_SPEED = 14;
/** How fast it slows: after this many seconds a third of the speed is left. */
const GLIDE_S = 1.05;
/** The poles stay near the edge: past this the map stands on its head. */
export const MAX_TILT = 62;
/** Only the last moments before she lets go say how fast: a finger that stopped first is no flick. */
const RECENT_MS = 90;
/** Shorter than this, in the globe's own pixels, is a tap. */
export const TAP_PX = 9;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** The turn after a move of `dx`, `dy` pixels on a globe of radius `r`: the ground follows the finger. `tilt`: near the ground the far north can be in the middle. */
export function dragged(rot: Turn, dx: number, dy: number, r: number, tilt = MAX_TILT): Turn {
  const perPx = 180 / Math.PI / r;
  // Nearer a pole the ground is slower: the same pixels are more degrees, up to a point.
  const lon = perPx / Math.max(0.45, Math.cos((rot[1] * Math.PI) / 180));
  return [rot[0] + dx * lon, clamp(rot[1] - dy * perPx, -tilt, tilt)];
}

export class Spin {
  #seen: { t: number; rot: Turn }[] = [];
  v: Turn = [0, 0];
  /** Slower than this it has stopped: less where the globe is near, for there a degree is a long way. */
  slow = STOP_SPEED;

  /** Where the globe was turned to, and when: while she holds it. */
  note(t: number, rot: Turn): void {
    this.#seen.push({ t, rot });
    while (this.#seen.length > 2 && t - this.#seen[0]!.t > RECENT_MS) this.#seen.shift();
  }

  /** She holds it again, or for the first time: nothing of the last flick is left. */
  hold(): void { this.#seen = []; this.v = [0, 0]; }

  /** She let go: how fast it turns by itself. */
  release(t: number): Turn {
    const last = this.#seen.at(-1), first = this.#seen.find((s) => t - s.t <= RECENT_MS);
    this.v = [0, 0];
    if (last && first && last.t > first.t) {
      const s = (last.t - first.t) / 1000, vx = (last.rot[0] - first.rot[0]) / s, vy = (last.rot[1] - first.rot[1]) / s;
      const speed = Math.hypot(vx, vy), k = speed > MAX_SPEED ? MAX_SPEED / speed : 1;
      this.v = [vx * k, vy * k];
    }
    this.#seen = [];
    return this.v;
  }

  /** `dt` seconds on. The tilt dies sooner than the turn, so it ends upright rather than on a pole. */
  step(rot: Turn, dt: number, tilt = MAX_TILT): Turn {
    const next: Turn = [rot[0] + this.v[0] * dt, clamp(rot[1] + this.v[1] * dt, -tilt, tilt)];
    this.v = [this.v[0] * Math.exp(-dt / GLIDE_S), this.v[1] * Math.exp((-dt * 2.2) / GLIDE_S)];
    return next;
  }

  get turning(): boolean { return Math.hypot(this.v[0], this.v[1]) > this.slow; }
}
