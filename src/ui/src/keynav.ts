/**
 * The light that moves with the arrow keys over everything that is not a cover or a track.
 *
 * The keyboard is the primary input (main.ts), but only the covers and the number line had one:
 * the shelves, his videos, the volume, the studio's keys and its games could only be clicked, and
 * the kiosk has no touch screen (Christmas Eve, 2026: he could not find his videos). Now an arrow
 * that has nowhere left to go among the covers goes on to the nearest control in that direction.
 *
 * Where a control is on screen decides where an arrow goes, never the order it was written in: a
 * pre-reader steers by what he sees. The geometry is here, without a page, so it can be tested;
 * `KeyLight` keeps which control is lit across `render()`, which rebuilds every button.
 */

export type Dir = "left" | "right" | "up" | "down";
export interface Box { x: number; y: number; w: number; h: number }

export const DIR_OF: Readonly<Record<string, Dir>> = {
  ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down",
};

/** How much a step sideways costs against a step the way he pressed. */
const ASIDE = 3;

/**
 * The box an arrow goes to from `from`, or -1 when nothing lies that way.
 *
 * A box counts as "that way" when its middle is past the middle of `from`, and its near edge is
 * past the middle too (so a wide neighbour on the row above is not "to the right"). Among those,
 * the nearest wins, and being out of line costs more than being far: an arrow follows its row or
 * column while there is one.
 */
export function nearest(from: Box, boxes: readonly Box[], dir: Dir): number {
  const flat = dir === "left" || dir === "right";
  const sign = dir === "right" || dir === "down" ? 1 : -1;
  const span = (b: Box) => (flat ? { a: b.x, z: b.x + b.w, c: b.y, d: b.y + b.h } : { a: b.y, z: b.y + b.h, c: b.x, d: b.x + b.w });
  const f = span(from), mid = (f.a + f.z) / 2, cross = (f.c + f.d) / 2;
  let best = -1, bestCost = Infinity;
  boxes.forEach((b, i) => {
    const s = span(b);
    const near = sign > 0 ? s.a : s.z, middle = (s.a + s.z) / 2;
    if ((middle - mid) * sign <= 0.5 || (near - mid) * sign < 0) return;
    const ahead = Math.max(0, (near - (sign > 0 ? f.z : f.a)) * sign);
    const aside = Math.max(0, s.c - f.d, f.c - s.d);
    // Two in the same row and as far away: the one more in line.
    const lean = Math.abs((s.c + s.d) / 2 - cross) * 0.1;
    const cost = ahead + aside * ASIDE + lean;
    if (cost < bestCost) { bestCost = cost; best = i; }
  });
  return best;
}

const boxOf = (e: Element): Box => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };

/** On screen and pressable: not hidden, not off, not under something that is `inert`. */
export function pressable(e: HTMLElement): boolean {
  if ((e as HTMLButtonElement).disabled || e.closest("[inert],[hidden]")) return false;
  const r = e.getBoundingClientRect();
  if (r.width < 2 || r.height < 2 || r.right <= 0 || r.bottom <= 0 || r.left >= innerWidth || r.top >= innerHeight) return false;
  const s = getComputedStyle(e);
  return s.visibility !== "hidden" && s.pointerEvents !== "none";
}

/** Where an arrow may go now, asked at every press: the screen may have changed since the last. */
export interface Ground {
  /** Every control the light may stand on. */
  controls(): HTMLElement[];
  /** The covers or the track list, which have a light of their own; null on a screen without. */
  main(): Element | null;
  /** The cover or track that is lit there: where an arrow out of it starts. */
  mainFocus(): Element | null;
}

export type Went = "light" | "main" | "nowhere";

const MARK = "data-lit";

export class KeyLight {
  readonly #ground: Ground;
  /** The lit control's name, and which of that name it is: `render()` makes a new button of it. */
  #at: { name: string; nth: number; box: Box } | null = null;

  constructor(ground: Ground) { this.#ground = ground; }

  get on(): boolean { return this.#at !== null; }

  static name(e: HTMLElement): string { return e.dataset.nav ?? `${e.className.split(" ")[0]}|${e.getAttribute("aria-label") ?? e.textContent ?? ""}`; }

  /** The lit control as it is on the page now, or null. */
  element(): HTMLElement | null {
    const at = this.#at;
    if (!at) return null;
    return this.#ground.controls().filter((e) => KeyLight.name(e) === at.name)[at.nth] ?? null;
  }

  light(e: HTMLElement | null): boolean {
    if (!e) return false;
    const name = KeyLight.name(e);
    const nth = this.#ground.controls().filter((x) => KeyLight.name(x) === name).indexOf(e);
    if (nth < 0) return false;
    this.#at = { name, nth, box: boxOf(e) };
    this.paint();
    return true;
  }

  off(): void { this.#at = null; this.paint(); }

  /**
   * After a redraw: light the same control again. One that is gone or went dead under the light
   * (Pause, once pressed) hands it to its nearest neighbour, so the light never vanishes.
   */
  paint(): void {
    for (const e of Array.from(document.querySelectorAll(`[${MARK}]`))) e.removeAttribute(MARK);
    document.documentElement.toggleAttribute("data-keylight", this.#at !== null);
    if (!this.#at) return;
    let e = this.element();
    if (!e) {
      const all = this.#ground.controls(), b = this.#at.box;
      const far = (x: HTMLElement) => { const r = boxOf(x); return Math.hypot(r.x + r.w / 2 - b.x - b.w / 2, r.y + r.h / 2 - b.y - b.h / 2); };
      e = all.sort((p, q) => far(p) - far(q))[0] ?? null;
      if (!e) { this.#at = null; document.documentElement.removeAttribute("data-keylight"); return; }
      const name = KeyLight.name(e);
      this.#at = { name, nth: this.#ground.controls().filter((x) => KeyLight.name(x) === name).indexOf(e), box: boxOf(e) };
    }
    e.setAttribute(MARK, "");
  }

  /** One arrow. From the lit control, or out of the covers when none is lit. */
  move(dir: Dir): Went {
    const from = this.element() ?? this.#ground.mainFocus();
    const controls = this.#ground.controls();
    if (!from) return this.light(controls[0] ?? null) ? "light" : "nowhere";
    const main = this.on ? this.#ground.main() : null;
    const targets: Element[] = controls.filter((e) => e !== from);
    if (main) targets.push(main);
    const hit = targets[nearest(boxOf(from), targets.map(boxOf), dir)];
    if (!hit) return "nowhere";
    if (hit === main) { this.off(); return "main"; }
    return this.light(hit as HTMLElement) ? "light" : "nowhere";
  }
}
