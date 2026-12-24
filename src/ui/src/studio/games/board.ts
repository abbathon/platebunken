/**
 * His pads, drawn as he holds them: four by four, in the corner of every game, the same way up as
 * the JP-1 in front of him. A glow on "key 11 of 16" told a pre-reader nothing about which of his
 * pads that was; a glow here is on the pad in the same place under his hand.
 *
 * It mirrors his hits, it glows where a game asks him to play, and it is the game's keyboard too:
 * the arrows move the light over it and Enter or Space hits the lit pad (main.ts). Each pad wears
 * the colour, and where it helps the picture, of what it does. His real pads get the same light
 * (lights.ts): what is lit, called, chosen or marked as his here is so under his fingers too.
 */
import { padAt } from "../screen-state.ts";
import { onTap } from "./layer.ts";
import { padLights, type Face } from "../lights.ts";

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
  /** Two children on the two lower rows: a gap between the left half and the right (Dunk). */
  split?: boolean;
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
  /** The pads that are his to play now, lit and still, and those that are on (Dunk's drums, its groove). */
  mark(here: readonly number[], on: readonly number[]): void;
  /** Other pictures and colours on the same pads (Dunk: another groove, one player or two). */
  faces(plan: BoardPlan): void;
  /** Pad i means something else from now on, and so does the light under his real one (tell). */
  show(i: number, s: PadShow): void;
}

const html = (s: string): HTMLElement => { const t = document.createElement("template"); t.innerHTML = s.trim(); return t.content.firstElementChild as HTMLElement; };

const picture = (f: PadFace) => (f.face ? (f.face.startsWith("<svg") ? f.face : `<svg viewBox="0 0 64 64" aria-hidden="true">${f.face}</svg>`) : `<i class="dot"></i>`);

export function padBoard(plan: BoardPlan, hit: (i: number, v: number) => void, letGo: (i: number) => void = () => {}): Board {
  const el = html(`<div class="board" role="group" aria-label="Padene"${plan.columns ? " data-columns" : ""}${plan.split ? " data-split" : ""}></div>`);
  const pads: HTMLElement[] = new Array(16);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    const i = padAt(r, c), f = plan.pad(i);
    const pic = picture(f);
    const p = html(`<button type="button" class="p" data-i="${i}" data-c="${f.tone}" aria-label="Pad ${i + 1}">${plan.columns && !f.face ? `<span class="g"></span>` : pic}</button>`);
    // A key has no strength of its own: a firm hit.
    onTap(p, () => hit(i, 0.92));
    // Held with the pointer, it is let go wherever the pointer is by then. Enter's own end is main.ts's.
    p.addEventListener("pointerdown", () => {
      const up = () => { removeEventListener("pointerup", up); removeEventListener("pointercancel", up); letGo(i); };
      addEventListener("pointerup", up); addEventListener("pointercancel", up);
    });
    if (i === (plan.first ?? 5)) p.setAttribute("data-first", "");
    pads[i] = p;
    el.append(p);
  }
  const faces: string[] = [];
  /** What each pad says now, read off the pads themselves, so that the two can never disagree. */
  const says = (p: HTMLElement): Face => {
    const look = p.dataset.look as PadShow["look"] | undefined, call = p.hasAttribute("data-call");
    // A game whose pads change (`show`) has two colours of its own: this one, now, and the rest (loype.css).
    if (look) return { colour: `var(--${look === "now" || look === "play" ? "warm" : "cool"})`, look: look === "now" ? "now" : call ? "try" : look === "play" ? "on" : look };
    return { colour: `var(--c${p.dataset.c})`, look: call ? "try" : p.hasAttribute("data-on") || p.hasAttribute("data-here") ? "on" : "here" };
  };
  const tell = () => padLights.game(el, pads.map(says));
  tell();
  const group = (k: number) => (plan.columns ? pads.filter((_, i) => i % 4 === k) : pads[k] ? [pads[k]] : []);
  return {
    el,
    light(i, v) { pads[i]?.style.setProperty("--l", String(v)); padLights.light(el, i, v > 0); },
    call(k, on) { for (const p of group(k)) p.toggleAttribute("data-call", on); tell(); },
    choose(k) { pads.forEach((p, i) => p.toggleAttribute("data-on", i % 4 === k)); tell(); },
    pick(i) { pads.forEach((p, k) => p.toggleAttribute("data-on", k === i)); tell(); },
    mark(here, on) { pads.forEach((p, i) => { p.toggleAttribute("data-here", here.includes(i)); p.toggleAttribute("data-on", on.includes(i)); }); tell(); },
    faces(next) {
      el.toggleAttribute("data-split", Boolean(next.split));
      pads.forEach((p, i) => { const f = next.pad(i); p.dataset.c = String(f.tone); p.innerHTML = picture(f); });
      tell();
    },
    labels(glyphs) { pads.forEach((p, i) => { const g = p.querySelector(".g"); if (g) g.textContent = glyphs[i % 4] ?? ""; }); },
    show(i, s) {
      const p = pads[i];
      if (p.dataset.look !== s.look) { p.dataset.look = s.look; tell(); }
      if (faces[i] !== s.face) p.innerHTML = faces[i] = s.face;
    },
  };
}
