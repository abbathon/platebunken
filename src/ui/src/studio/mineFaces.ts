/**
 * His own sounds, seen: a creature on each of his pads while the kit "Mine" is up (mineKit.ts).
 *
 *   asleep      under its blanket with its eyes shut: the pad is empty
 *   peeking     a tap on an empty pad: one eye, a "mm?", and it sleeps on
 *   listening   out of bed, ears up, eyes on him, the ears growing with his voice, while a red line runs
 *               round the pad: when it is all the way round, three seconds are in
 *   awake       standing in its colour: the pad has a sound of his
 *   singing     up out of the pad, its mouth moving with the sound
 *
 * They are the games' creatures (scenes.ts), four bodies in the machine's three colours, with ears,
 * and each row has a mark of its own, so no two of the sixteen are the same and each stays on its
 * pad: he finds "mjau" by who says it. Asleep and awake differ by height, eyes, blanket and colour.
 *
 * Only what moves is drawn again: a frame loop runs while a pad listens or sounds, and sets one
 * number on that pad. The breathing is a CSS transform, and the rest stands still.
 */
import { creature } from "./games/scenes.ts";
import type { MineView } from "./mineKit.ts";

/** The games' crew on their steps (scenes.ts `remiks`): the same body and colour on the same pad. */
const kindOf = (i: number) => (i * 7 + (i >> 2)) % 4, toneOf = (i: number) => ((i + (i >> 2)) % 3) + 1;

/**
 * For each body: where its eyes are, how far it sinks into bed (of the pad's height: every sleeping
 * pair of eyes lies just over the blanket), and its left ear (drawn upright from its root; the
 * right one is its mirror).
 */
const BODY = [
  { eyes: 72, sink: 6, ear: { x: 22, y: 50, tilt: -28, d: "M-13 6C-16-14-9-27 0-27S16-14 13 6Z", inner: "M-7 3C-8-10-5-18 0-18S8-10 7 3Z" } },
  { eyes: 70, sink: 7, ear: { x: 24, y: 46, tilt: -14, d: "M-12 0V-18A12 12 0 0 1 12-18V0A12 12 0 0 1-12 0Z", inner: "M-6 0V-16A6 6 0 0 1 6-16V0Z" } },
  { eyes: 46, sink: 24, ear: { x: 36, y: 20, tilt: -10, d: "M-9 6C-14-20-8-40 0-40S14-20 9 6Z", inner: "M-4 3C-7-16-4-30 0-30S7-16 4 3Z" } },
  { eyes: 76, sink: 3, ear: { x: 34, y: 50, tilt: -52, d: "M-11 5C-14-12-6-28 0-31C6-28 14-12 11 5Z", inner: "M-5 3C-7-8-3-18 0-20C3-18 7-8 5 3Z" } },
] as const;

/** One mark for each row, the nearest first: nothing, freckles, a tuft of hair, a striped tummy. */
const MARKS: ((eyes: number, kind: number) => string)[] = [
  () => "",
  (y, k) => `<g class="mc-mark">${[[k === 2 ? 28 : 22, 17], [k === 2 ? 33 : 29, 23]].map(([x, d]) => `<circle cx="${x}" cy="${y + d}" r="2.7"/><circle cx="${100 - x}" cy="${y + d}" r="2.7"/>`).join("")}</g>`,
  (_y, k) => { const t = [38, 40, 10, 17][k]; return `<path class="mc-hair" d="M40 ${t + 6}c-4-9 0-15 3-17 0 6 3 8 5 9 0-8 4-13 8-15-1 8 3 10 3 14 2-2 5-3 7-3-2 6-5 9-8 12Z"/>`; },
  (_y, k) => `<g class="mc-stripes"><path d="${k === 2 ? "M32 92q18 8 36 0M32 103q18 8 36 0" : "M31 112q19 8 38 0M35 121q15 6 30 0"}"/></g>`,
];

export function drawCreature(i: number): string {
  const kind = kindOf(i), b = BODY[kind], y = b.eyes, e = b.ear;
  const ear = (side: "l" | "r") => `<g transform="translate(${side === "l" ? e.x : 100 - e.x} ${e.y}) scale(${side === "l" ? 1 : -1} 1) rotate(${e.tilt})"><g class="mc-ear"><path class="mc-fur" d="${e.d}"/><path class="mc-in" d="${e.inner}"/></g></g>`;
  const body = creature(kind).replace(/<\/?svg[^>]*>/g, "").replace(/<rect class="lid"[^>]*>|<ellipse class="mo"[^>]*>/g, "")
    .replace(/class="(ey|pu)" cx="6/g, 'class="$1 mc-r" cx="6');
  // Its right eye has a name of its own: the one it opens when it peeks.
  return `<svg viewBox="0 0 100 130" aria-hidden="true">${ear("l")}${ear("r")}${body}${MARKS[i >> 2](y, kind)}
    <g class="mc-shut"><path d="M25 ${y}q11 9 22 0"/><path d="M53 ${y}q11 9 22 0"/></g>
    <g class="mc-mouth" style="transform-origin:50px ${y + 20}px"><path class="mc-lips" d="M36 ${y + 19}h28c0 9-6 13-14 13s-14-4-14-13Z"/><path class="mc-tongue" d="M42 ${y + 29}c2-5 14-5 16 0-2 3-14 3-16 0Z"/></g>
    <path class="mc-smile" d="M40 ${y + 20}q10 9 20 0"/><circle class="mc-oh" cx="50" cy="${y + 23}" r="4.5"/></svg>`;
}

/** The blanket, its fold to the left or to the right. */
const bed = (right: boolean) => `<svg class="mc-bed" viewBox="0 0 200 84" preserveAspectRatio="none" aria-hidden="true"><g${right ? ` transform="matrix(-1 0 0 1 200 0)"` : ""}><path class="mc-quilt" d="M0 26C34 8 66 8 100 20s66 12 100-4V84H0Z"/><path class="mc-hem" d="M0 26C34 8 66 8 100 20s66 12 100-4v15c-34 16-66 16-100 4S34 23 0 41Z"/></g></svg>`;
const LINE = `<svg class="mc-line" viewBox="0 0 100 100" aria-hidden="true"><path pathLength="100" d="M50 2H82A16 16 0 0 1 98 18V82A16 16 0 0 1 82 98H18A16 16 0 0 1 2 82V18A16 16 0 0 1 18 2Z"/></svg>`;

export interface MineFaces {
  /** The kit is on the bank that is up, or not. */
  show(on: boolean): void;
  paint(v: MineView | null): void;
}

export function mineFaces(root: HTMLElement, pads: readonly HTMLElement[]): MineFaces {
  let up = false, view: MineView | null = null, raf = 0;
  let cells: { el: HTMLElement; full: boolean | null; ear: false | true | "all"; sings: boolean }[] = [];
  /** The pad they all look at while it listens or sounds. */
  let star = -1;

  function build(): void {
    cells = pads.map((p, i) => {
      const el = document.createElement("span");
      el.className = "mc";
      el.dataset.c = String(toneOf(i));
      el.style.setProperty("--sink", `${BODY[kindOf(i)].sink}%`);
      el.style.setProperty("--lean", `${i % 2 ? 5 : -5}deg`);
      el.style.setProperty("--nap", `${-((i * 1.7) % 4.6).toFixed(2)}s`);
      el.innerHTML = `<span class="mc-hole"><span class="mc-bunk"><span class="mc-who">${drawCreature(i)}</span></span>${bed(i % 2 === 1)}</span>${LINE}`;
      // Once is enough: the screen is taken down and put up again, and must not wake them all each time.
      el.addEventListener("animationend", (e) => { if (e.animationName === "mc-woke") el.removeAttribute("data-woke"); });
      p.append(el);
      return { el, full: null, ear: false, sings: false };
    });
  }

  /** Everyone awake turns their eyes to pad k; -1: back to him. */
  function look(k: number): void {
    if (k === star) return;
    star = k;
    cells.forEach((c, i) => {
      const dx = k < 0 || k === i ? 0 : Math.sign((k % 4) - (i % 4)), dy = k < 0 || k === i ? 0 : Math.sign((i >> 2) - (k >> 2));
      c.el.style.setProperty("--ex", `${dx * 4}px`);
      c.el.style.setProperty("--ey", `${dy * 4}px`);
    });
  }

  /** What changes when something happens, and what changes in every frame. */
  function step(): void {
    const v = view;
    if (!v || !up) return;
    let busy = -1, hears = false;
    cells.forEach((c, i) => {
      const full = v.full(i), ear = v.listening(i), open = v.open(i), sings = open !== null;
      if (full !== c.full) {
        // The first time a creature is drawn it is as it is; after that it wakes, or falls asleep.
        c.el.toggleAttribute("data-woke", full && c.full === false);
        c.el.toggleAttribute("data-awake", full);
        c.full = full;
      }
      if (ear !== c.ear) {
        c.el.toggleAttribute("data-ear", ear !== false);
        c.el.toggleAttribute("data-brim", ear === "all");
        if (!ear) c.el.style.removeProperty("--lv");
        c.ear = ear;
      }
      if (sings !== c.sings) {
        c.el.toggleAttribute("data-sings", sings);
        if (!sings) c.el.style.removeProperty("--open");
        c.sings = sings;
      }
      if (ear) { c.el.style.setProperty("--lv", v.level().toFixed(2)); hears = true; busy = i; }
      if (sings) { c.el.style.setProperty("--open", open.toFixed(2)); if (!hears) busy = i; }
    });
    root.toggleAttribute("data-hush", hears);
    look(busy);
  }
  function frame(): void {
    step();
    raf = up && view?.moving && root.isConnected ? requestAnimationFrame(frame) : 0;
    if (!raf) step();   // the last mouth shut
  }
  const run = () => { if (!raf && up && view) raf = requestAnimationFrame(frame); };

  return {
    show(on) {
      if (on === up) return;
      up = on;
      root.toggleAttribute("data-mine", on);
      if (on && cells.length === 0) build();
      if (on) { step(); run(); }
    },
    paint(v) { view = v; run(); },
  };
}
