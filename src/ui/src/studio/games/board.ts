/**
 * His pads, drawn as he holds them: four by four, in the corner of every game, the same way up as
 * the JP-1 in front of him. A glow on "key 11 of 16" told a pre-reader nothing about which of his
 * pads that was; a glow here is on the pad in the same place under his hand.
 *
 * It mirrors his hits, it glows where a game asks him to play, and it is the game's keyboard too:
 * the arrows move the light over it and Enter or Space hits the lit pad (main.ts). Each pad wears
 * the colour, and where it helps the picture, of what it does.
 */
import { padAt } from "../screen-state.ts";
import { onTap } from "./layer.ts";

export interface PadFace {
  /** Which of the scene's colours (--c1 … --c4). */
  tone: 1 | 2 | 3 | 4;
  /** A picture on the pad: an SVG body for viewBox 0 0 64 64, or a whole `<svg>`. */
  face?: string;
}

export interface BoardPlan {
  pad(i: number): PadFace;
  /** The four pads above each other are one and the same: a voice, a letter. */
  columns?: boolean;
  /** Where the light starts when he comes with the keys (5: in the middle). */
  first?: number;
}

/** What a pad says in a game whose pads change while it runs (learn/loype.ts), and what it wears. */
export interface PadShow {
  /** Nothing here; one of the song's; this one, now; and being played by somebody else. */
  look: "dark" | "here" | "now" | "play";
  /** An SVG, or nothing. */
  face: string;
}

export interface Board {
  readonly el: HTMLElement;
  /** Light pad i, 0..1. */
  light(i: number, v: number): void;
  /** Ask for pad k (or column k, where the columns are the choice), or stop asking. */
  call(k: number, on: boolean): void;
  /** The column that is chosen now, or -1. */
  choose(k: number): void;
  /** The one pad that is chosen now, or -1. */
  pick(i: number): void;
  /** One glyph a column (Bokstavbandet's letters). */
  labels(glyphs: readonly string[]): void;
  /**
   * Pad i means something else from now on.
   *
   * HERE the lights under his real pads connect, and nowhere else (feat/pad-lights, not merged when
   * this was written). There, `tell()` reads each pad off its element: let it read `data-look` first,
   * and call it at the end of `show`:
   *     look: p.dataset.look === "play" ? "on" : p.dataset.look ?? (…as today), colour: "var(--kc)" of that pad
   * (in loype.css: --warm for `now` and `play`, --cool for the rest), and give padLights.ts the look
   * `now`: bright from the first moment, breathing DOWN to about 0.7 and up again. Its `try` begins
   * dim, which would be a second lost on every note (research note 25 §8.4). While the creature plays,
   * the picture may go out 120 ms early.
   */
  show(i: number, s: PadShow): void;
}

const html = (s: string): HTMLElement => { const t = document.createElement("template"); t.innerHTML = s.trim(); return t.content.firstElementChild as HTMLElement; };

export function padBoard(plan: BoardPlan, hit: (i: number, v: number) => void): Board {
  const el = html(`<div class="board" role="group" aria-label="Padene"${plan.columns ? " data-columns" : ""}></div>`);
  const pads: HTMLElement[] = new Array(16);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    const i = padAt(r, c), f = plan.pad(i);
    const pic = f.face ? (f.face.startsWith("<svg") ? f.face : `<svg viewBox="0 0 64 64" aria-hidden="true">${f.face}</svg>`) : `<i class="dot"></i>`;
    const p = html(`<button type="button" class="p" data-i="${i}" data-c="${f.tone}" aria-label="Pad ${i + 1}">${plan.columns && !f.face ? `<span class="g"></span>` : pic}</button>`);
    // A key has no strength of its own: a firm hit.
    onTap(p, () => hit(i, 0.92));
    if (i === (plan.first ?? 5)) p.setAttribute("data-first", "");
    pads[i] = p;
    el.append(p);
  }
  const faces: string[] = [];
  const group = (k: number) => (plan.columns ? pads.filter((_, i) => i % 4 === k) : pads[k] ? [pads[k]] : []);
  return {
    el,
    light(i, v) { pads[i]?.style.setProperty("--l", String(v)); },
    call(k, on) { for (const p of group(k)) p.toggleAttribute("data-call", on); },
    choose(k) { pads.forEach((p, i) => p.toggleAttribute("data-on", i % 4 === k)); },
    pick(i) { pads.forEach((p, k) => p.toggleAttribute("data-on", k === i)); },
    labels(glyphs) { pads.forEach((p, i) => { const g = p.querySelector(".g"); if (g) g.textContent = glyphs[i % 4] ?? ""; }); },
    show(i, s) {
      const p = pads[i];
      if (p.dataset.look !== s.look) p.dataset.look = s.look;
      if (faces[i] !== s.face) p.innerHTML = faces[i] = s.face;
    },
  };
}
