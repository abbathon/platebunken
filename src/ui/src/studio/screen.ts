/**
 * The studio screen — variant A, "Maskin" (plan §2c). The whole screen is one music machine,
 * after Teenage Engineering and Chrome Music Lab: a body in the theme's own hue, printed modules
 * with fixed places, and colour only where something can light.
 *
 *   ┌ ‹ back ┬────────────────────────────┐
 *   │ cover  │ bank │  his 4 × 4 pads │ kit │
 *   │ games  │      │                 │     │
 *   │ make   │      │                 │     │
 *   └────────┴────────────────────────────┘
 *
 * What he can use now, and nothing else (Christmas Eve, 2026, after watching him: about forty
 * controls, and the games behind the sixth of six small ones). The pads take the screen. Two large
 * keys lead on: the games and his tracks. The red key records his own track. The keys that work on
 * a record (scissors, loop, "again", the grid) come when a record is on or one of them is running,
 * and their places stay kept. A knob is drawn while it is turned, or while it changes the sound. The piano is drawn only
 * with a keyboard plugged in. The mix is the parent's, in /admin, and on the JP-1's own knob.
 *
 * The games are his pad again: the same sixteen pads in the same place, the games on the two rows
 * nearest him, and hitting a game's pad starts it (screen-state.ts GAME_PADS).
 *
 * Every hit answers twice: the pad or key lights and falls back, and a flat shape of its bank
 * leaves it and drops into the record behind the cover, which pulses as it lands (at most three
 * times a second). Nothing accumulates and nothing counts. Under prefers-reduced-motion the
 * shapes and the pulse are gone, and the pads light in place.
 *
 * This module draws from ScreenState (screen-state.ts) and owns no sound: a pad tapped here goes
 * to `onPad`, which main.ts sends through the studio core like a hit from the JP-1.
 *
 * Making music (plan §9, maker.ts) adds four keys under the cover — chop the record, loop, record
 * his own track, his tracks — and a fourth key under the banks, the grid. In the grid the
 * sixteen pads are the loop's sixteen steps, read like a page (top-left first), for the sound he
 * last hit; a tap sets or clears a step and the step sounding now is ringed. His tracks open as a
 * shelf of discs over the pads; a tap plays one, a second tap stops it.
 *
 * The box (the key on the pads' right, wearing the sleeve of the kit on the bank that is up)
 * opens in the pads' place with every kit's sleeve, a row for each bank's own: a tap puts that
 * kit on the bank that is up, any kit on any bank, and the pads answer with a taste of it. The
 * bank keys stay where they are while it is open, so choosing the bank first still works.
 */
import type { Bank } from "./midi.ts";
import type { MakerView } from "./maker.ts";
import { KNOBS } from "./voices.ts";
import { sleeveOf } from "./sleeves.ts";
import { mineFaces } from "./mineFaces.ts";
import type { MineView } from "./mineKit.ts";
import { BACK, TO_GAMES } from "./games/layer.ts";
import { padLights } from "./lights.ts";
import {
  BANK_SHAPES, KEY_COUNT, KEY_LO, MAX_BURSTS, PulseGate, ScreenState, isBlack, knobTone, padAt, padOfGame,
  type Hit, type Panel, type RecordDisplay, type RecordMode,
} from "./screen-state.ts";

export interface StudioScreenOptions {
  state: ScreenState;
  /** A pad tapped on screen, already in the engine's numbering. */
  onPad: (bank: Bank, index: number) => void;
  /** And let go of again: a pad of his own records as long as it is held. */
  onPadUp?: (bank: Bank, index: number) => void;
  /** The cover was pressed: open that record's number line. */
  onCover: () => void;
  /** A key on the screen's keyboard pressed or let go. */
  onKey?: (note: number, on: boolean) => void;
  /** ‹ on screen, as on the JP-1: one step back. */
  onBack: () => void;
  /** What lies over the pads changed: the light and the JP-1's keys follow (main.ts). */
  onPanel?: (p: Panel) => void;
  /** The making-music keys (maker.ts). Missing until the maker has loaded. */
  onMake?: {
    chop(): Promise<boolean>;
    loop(): void;
    grid(): void;
    record(): void;
    track(id: string): void;
    /** A step tapped in the grid, 0 = top-left. */
    step(i: number): void;
    /** A game's pad in the chooser: start it. */
    game(id: string): void;
    /** "Again!": the bit he just heard loops and is kept; again stops it. */
    again(): Promise<boolean>;
    /** One of his clips on the shelf: loop it, or stop it. */
    clip(id: string): void;
  };
  /** A kit's sleeve tapped in the box: put that kit on this bank. */
  onKit?: (bank: Bank, name: string) => void;
  /** A clip's record, as a sleeve (the cover), or null when it is not in his crate now. */
  clipSleeve?: (albumUri: string | null) => HTMLElement | null;
}

/** A game as the chooser draws it (games/games.ts). */
export interface ShelfGame { id: string; label: string; icon: string }

export interface StudioModel {
  /** The record that is on, as a sleeve element main.ts built (its art, its fallback). */
  record: { id: string; sleeve: () => HTMLElement } | null;
  display: RecordDisplay;
  mode: RecordMode;
}

export interface StudioScreen {
  readonly el: HTMLElement;
  /** Bring what is drawn up to date with the page: the record, the disc, the mode, the bank. */
  sync(model: StudioModel): void;
  /** Answer one hit. Called after `state.apply` returned it. */
  hit(h: Hit): void;
  /** Something changed in the state without a hit (a knob, a key let go): draw it. */
  wake(): void;
  /** Draw the loop, grid, take and shelf; null hides the making-music keys. */
  maker(v: MakerView | null): void;
  /** The games in the chooser, and the one running (plan §9b). */
  games(list: readonly ShelfGame[], active: string | null): void;
  /** Where a game's tile is on screen: the game opens out of it, and closes back into it. */
  tileRect(id: string): DOMRect | null;
  /** The game on a pad of the chooser, while the chooser is up; null anywhere else. */
  gameAt(pad: number): string | null;
  /** What lies over the pads now, and putting something there. */
  readonly panel: Panel;
  show(p: Panel): void;
  /** Draw the mix, -2 … +2, for a moment: the JP-1's knob moved it. */
  mix(step: number): void;
  /** A keyboard is plugged in, or not: only then is one drawn. */
  keyboard(on: boolean): void;
  /** A bank's kit changed: which of how many, drawn as dots on its bank key. */
  kit(bank: Bank, at: number, of: number): void;
  /** The kits loaded (in the box, by the bank they belong to) and the kit on each bank now, by name. */
  kits(loaded: readonly { name: string; home: Bank }[], on: readonly string[]): void;
  /** His own sounds changed (mineKit.ts): the creatures on the pads, while that kit is up. */
  mine(v: MineView | null): void;
}

// ── drawings ──────────────────────────────────────────────────────
// One line weight, flat fills, no glow. Pictograms are drawn, never glyphs.

const svg = (vb: string, body: string, extra = "") =>
  `<svg viewBox="${vb}" aria-hidden="true" focusable="false"${extra}>${body}</svg>`;

const SHAPE_SVG: Record<(typeof BANK_SHAPES)[number], string> = {
  circle: `<circle cx="50" cy="50" r="44"/>`,
  triangle: `<path d="M50 10 92 84H8Z" stroke="currentColor" stroke-width="12" stroke-linejoin="round"/>`,
  square: `<rect x="10" y="10" width="80" height="80" rx="12"/>`,
};

const DISC = svg("0 0 100 100",
  `<circle class="disc__vinyl" cx="50" cy="50" r="49"/>
   <g class="disc__grooves" fill="none" stroke-width=".7">${[44, 39, 34, 29, 24].map((r) => `<circle cx="50" cy="50" r="${r}"/>`).join("")}</g>
   <path class="disc__shine" d="M50 3a47 47 0 0 1 33 14L50 50Z"/>
   <circle class="disc__label" cx="50" cy="50" r="16"/><circle class="disc__hole" cx="50" cy="50" r="2.2"/>`);

const KNOB = svg("0 0 100 100",
  `<circle class="knob__track" cx="50" cy="50" r="45" pathLength="100"/>
   <circle class="knob__arc" cx="50" cy="50" r="45" pathLength="100"/>
   <circle class="knob__body" cx="50" cy="50" r="34"/>
   <rect class="knob__ptr" x="46.5" y="20" width="7" height="22" rx="3.5"/>`);

/** The mark, printed on the machine the way a maker's name is. Geometry from brand/mark.svg. */
const MARK = svg("0 0 64 64", `<g fill="currentColor"><rect x="3" y="50" width="58" height="4.5" rx="1.5"/><rect x="5" y="17" width="3.5" height="33" rx="1"/><rect x="10.5" y="17" width="3.5" height="33" rx="1"/><rect x="16" y="17" width="3.5" height="33" rx="1"/><rect x="21.5" y="17" width="3.5" height="33" rx="1"/><rect x="27" y="17" width="3.5" height="33" rx="1"/><path fill-rule="evenodd" transform="rotate(-6 34 50)" d="M34 23h27v27H34z M47.5 29.9a6.6 6.6 0 1 0 0 13.2 6.6 6.6 0 0 0 0-13.2z"/></g>`);

/** The making-music keys, drawn: scissors, a loop, the record dot, a stack of his discs, a grid. */
const MAKE_SVG = {
  chop: `<g fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"><circle cx="18" cy="46" r="9"/><circle cx="46" cy="46" r="9"/><path d="M24 39 48 8M40 39 16 8"/></g>`,
  loop: `<g fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 36a20 20 0 0 1 34-17l4 4"/><path d="M52 28a20 20 0 0 1-34 17l-4-4"/><path d="M50 10v13H37M14 54V41h13"/></g>`,
  rec: `<circle cx="32" cy="32" r="17"/>`,
  // One of the games' own creatures, awake: a dice looked like the grid beside it.
  games: `<rect x="9" y="6" width="46" height="52" rx="21"/><circle class="ft" cx="23" cy="27" r="6.5"/><circle class="ft" cx="41" cy="27" r="6.5"/><path class="ft" d="M19 40h26a13 11 0 0 1-26 0Z"/>`,
  again: `<g fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M48 40A18 18 0 1 1 44 19"/><path d="M47 7v13H34"/></g><circle cx="31" cy="34" r="6"/>`,
  mine: `<circle cx="23" cy="35" r="19" opacity=".45"/><circle cx="38" cy="29" r="22"/><circle class="ft" cx="38" cy="29" r="6"/>`,
  grid: [0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3].map((c) => `<rect x="${8 + c * 13}" y="${8 + r * 13}" width="9" height="9" rx="2.5"/>`)).join(""),
} as const;

/** › as the JP-1 has it: on the key that does the same. */
const CHEVRON = `<svg class="chev" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m8.5 4 8 8-8 8" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
/** Where ‹ leads from the pads: home, to his records. */
const TO_HOME = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 9.5 12 3l8 6.5V20a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" fill="currentColor"/></svg>`;
/** Where ‹ leads from the games, his tracks and the kits: his sixteen pads. */
const TO_PADS = TO_GAMES.replaceAll(` opacity=".35"`, "");

/** A track's disc colour, from its id: the same track is always the same disc. */
const discHue = (id: string): number => {
  let x = 0;
  for (const ch of id) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
  return x % 360;
};

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, html = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}

/** A four-year-old's tap is a press, not a click: act on the way down. */
function onPress(e: HTMLElement, fn: () => void): void {
  e.addEventListener("pointerdown", (ev) => { ev.preventDefault(); fn(); });
  // Enter or Space on a focused button (a parent with a keyboard) still works.
  e.addEventListener("click", (ev) => { if (ev.detail === 0) fn(); });
}

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// ── the screen ────────────────────────────────────────────────────

interface Burst {
  x0: number; y0: number; cx: number; cy: number; x1: number; y1: number;
  r: number; shape: number; color: string; age: number; life: number; spin: number;
  /** The first of a burst's three shapes: its landing is the one that pulses the record. */
  lead: boolean;
}

export function createStudioScreen(o: StudioScreenOptions): StudioScreen {
  const S = o.state;
  const root = h("section", "studio");
  root.setAttribute("aria-label", "Studio");
  const dev = h("div", "studio__dev");
  root.append(dev);

  // The record: the real cover, untouched, with the vinyl behind it saying what it is doing.
  const rec = h("section", "sm sm-rec");
  const sleeve = h("button", "sleeve");
  sleeve.type = "button";
  sleeve.setAttribute("aria-label", "Vis platen som spilles");
  const disc = h("span", "disc", DISC);
  const window_ = h("span", "sleeve__window");
  const empty = h("span", "sleeve__empty", MARK);
  sleeve.append(disc, window_);
  sleeve.addEventListener("click", () => o.onCover());
  const back = h("button", "studio__back");
  back.type = "button";
  onPress(back, () => o.onBack());
  const ways = h("div", "ways");
  const makebar = h("div", "makebar");
  const makeBtn = (id: keyof typeof MAKE_SVG, label: string, fn: () => void) => {
    const b = h("button", `make make--${id}`, svg("0 0 64 64", MAKE_SVG[id]));
    b.type = "button";
    b.setAttribute("aria-label", label);
    onPress(b, fn);
    return b;
  };
  const chopBtn = makeBtn("chop", "Klipp platen", () => {
    // A press while the cut is being made is the same cut (QC on kiosk-1, 2026-12-04): the
    // key is already pulsing, and a shake would say "nothing to cut" when there is.
    if (!o.onMake || mv?.chopping) return;
    void o.onMake.chop().then((ok) => {
      if (ok) { S.setBank(1); paintBank(); return; }
      // Nothing to cut (no record on this kiosk): the key shakes once. No message, no blame.
      chopBtn.removeAttribute("data-no");
      void chopBtn.offsetWidth;
      chopBtn.setAttribute("data-no", "");
    });
  });
  const loopBtn = makeBtn("loop", "Løkke", () => o.onMake?.loop());
  const recBtn = makeBtn("rec", "Ta opp", () => o.onMake?.record());
  // What lies over the pads: the games, his tracks or the kits. One key each, and a second press
  // puts the pads back.
  let panel: Panel = "pads";
  const show = (p: Panel) => {
    if (p === "games" && gameList.length === 0) p = "pads";
    if (p === panel) return;
    panel = p;
    paintPanel();
    o.onPanel?.(panel);
  };
  const flip = (p: Panel) => show(panel === p ? "pads" : p);
  const shake = (b: HTMLElement) => { b.removeAttribute("data-no"); void b.offsetWidth; b.setAttribute("data-no", ""); };
  const againBtn = makeBtn("again", "Igjen!", () => {
    if (!o.onMake) return;
    void o.onMake.again().then((ok) => { if (!ok) shake(againBtn); });
  });
  const mineBtn = makeBtn("mine", "Mine låter", () => flip("tracks"));
  const gamesBtn = makeBtn("games", "Spill", () => flip("games"));
  gamesBtn.insertAdjacentHTML("beforeend", CHEVRON);
  ways.append(gamesBtn, mineBtn);
  makebar.append(chopBtn, loopBtn, recBtn, againBtn);
  rec.append(back, sleeve, ways, makebar);

  // The knobs that do something, turned on the JP-1 and mirrored here while it matters: while one
  // is being turned, and as long as it holds the sound away from where it starts. Three pictures
  // of knobs that a pointer cannot turn were three things too many.
  const turned = h("div", "turned");
  turned.setAttribute("aria-hidden", "true");
  const knobs = KNOBS.filter((k) => !k.name.startsWith("spare")).map((_, i) => {
    const k = h("span", "knob", KNOB);
    k.dataset.tone = knobTone(i);
    turned.append(k);
    return k;
  });
  // The mix, as the JP-1's knob moves it: the record at one end, a pad at the other.
  const mixEl = h("div", "mix", `<span class="mix__end mix__end--rec">${DISC}</span>${"<i></i>".repeat(5)}<span class="mix__end mix__end--pad">${svg("0 0 64 64", `<rect x="8" y="8" width="48" height="48" rx="12"/>`)}</span>`);
  turned.prepend(mixEl);
  let mixStep: number | null = null, mixTimer = 0;
  const paintMix = (step: number) => {
    const moved = mixStep !== null && mixStep !== step;
    mixStep = step;
    mixEl.querySelectorAll("i").forEach((b, i) => b.toggleAttribute("data-on", i - 2 <= step));
    if (!moved) return;
    mixEl.setAttribute("data-show", "");
    clearTimeout(mixTimer);
    mixTimer = window.setTimeout(() => mixEl.removeAttribute("data-show"), 2200);
  };

  // Pads and the bank buttons. The bank's shape and colour are both on every pad.
  const padsM = h("section", "sm sm-pads");
  const banks = h("div", "banks");
  const bankBtns = ([0, 1, 2] as Bank[]).map((b) => {
    const x = h("button", "bank", svg("0 0 100 100", SHAPE_SVG[BANK_SHAPES[b]]));
    x.type = "button";
    x.dataset.b = String(b);
    x.setAttribute("aria-label", ["Trommer", "Lyder", "Toner"][b]);
    onPress(x, () => { S.setBank(b); paintBank(); });
    banks.append(x);
    return x;
  });
  const gridBtn = h("button", "bank bank--grid", svg("0 0 64 64", MAKE_SVG.grid));
  gridBtn.type = "button";
  gridBtn.setAttribute("aria-label", "Rutenett");
  onPress(gridBtn, () => o.onMake?.grid());
  banks.append(gridBtn);
  const gridEl = h("div", "pads");
  const pads: HTMLElement[] = new Array(16);
  const padOfStep: HTMLElement[] = new Array(16);
  let grid = false;
  const faces = mineFaces(root, pads);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    const i = padAt(r, c);
    const p = h("button", "pad", `<i class="pad__glyph"></i>`);
    p.type = "button";
    p.setAttribute("aria-label", `Pad ${i + 1}`);
    const step = r * 4 + c;   // the grid reads like a page: top-left is the first step
    onPress(p, () => (grid && o.onMake ? o.onMake.step(step) : o.onPad(S.bank, i)));
    p.addEventListener("pointerdown", () => {
      // Lifted anywhere: a finger that slides off the pad while he speaks is still holding it.
      const bank = S.bank, lift = new AbortController();
      for (const up of ["pointerup", "pointercancel"]) addEventListener(up, () => { lift.abort(); o.onPadUp?.(bank, i); }, { signal: lift.signal });
    });
    pads[i] = p;
    padOfStep[step] = p;
    gridEl.append(p);
  }
  // His tracks: a shelf of discs laid over the pads while it is open.
  const shelf = h("div", "shelf");
  const discsEl = h("div", "shelf__discs");
  shelf.append(discsEl);
  let shelfIds = "";
  // The games, on his own pads: each on the pad that starts it, with that pad's number. A pad with
  // no game keeps its place, dark, and still sounds when he hits it.
  const chooser = h("div", "chooser");
  const tiles: HTMLElement[] = new Array(16);
  let gameList: readonly ShelfGame[] = [];
  let activeGame: string | null = null;
  // The box: every kit's sleeve, in the pads' place while it is open (see the top of the file).
  const box = h("div", "box");
  const boxRows = ([0, 1, 2] as Bank[]).map((b) => {
    const row = h("div", "box__row");
    row.dataset.b = String(b);
    box.append(row);
    return row;
  });
  const kitKey = h("button", "kitkey");
  kitKey.type = "button";
  kitKey.setAttribute("aria-label", "Lydkassen");
  kitKey.hidden = true;
  onPress(kitKey, () => flip("box"));
  let kitsLoaded: readonly { name: string; home: Bank }[] = [];
  let kitsOn: readonly string[] = [];
  let boxIds = "";
  // In a column as tall as the banks', so the key sits level with the first bank's.
  const kitCol = h("div", "kitcol");
  kitCol.append(kitKey, turned);
  // The pads and the box share one well as wide as the box, so opening the box, or the key
  // turning up when a second kit loads, moves nothing else on the screen.
  const padWell = h("div", "padwell");
  padWell.append(gridEl, box, chooser);
  padsM.append(banks, padWell, kitCol, shelf);

  // The keyboard, once he has one: it mirrors the Yamaha, and it plays by touch too (the parent's
  // rule: nothing on the face may look playable and not be). A key held down sounds until the finger lifts or
  // slides off.
  const keysM = h("section", "sm sm-keys");
  const kbd = h("div", "kbd");
  kbd.setAttribute("aria-label", "Tangenter");
  const keys: HTMLElement[] = [];
  const whites = Array.from({ length: KEY_COUNT }, (_, i) => i).filter((i) => !isBlack(KEY_LO + i)).length;
  {
    let wi = 0;
    const blacks: HTMLElement[] = [];
    for (let i = 0; i < KEY_COUNT; i++) {
      const black = isBlack(KEY_LO + i);
      const k = h("span", black ? "key key--b" : "key key--w");
      if (black) {
        k.style.left = `calc(${((wi / whites) * 100).toFixed(4)}% - var(--bw) / 2)`;
        blacks.push(k);
      } else {
        k.style.left = `${((wi / whites) * 100).toFixed(4)}%`;
        k.style.width = `calc(${(100 / whites).toFixed(4)}% - var(--kgap))`;
        if ((KEY_LO + i) === 60) k.dataset.c = "1";   // middle C, as the Yamaha marks it
        kbd.append(k);
        wi++;
      }
      const note = KEY_LO + i;
      let down = false;
      const up = () => { if (down) { down = false; o.onKey?.(note, false); } };
      k.addEventListener("pointerdown", (ev) => { ev.preventDefault(); ev.stopPropagation(); down = true; o.onKey?.(note, true); });
      k.addEventListener("pointerup", up);
      k.addEventListener("pointerleave", up);
      k.addEventListener("pointercancel", up);
      keys.push(k);
    }
    kbd.append(...blacks);   // black keys last, so they paint over the whites
  }
  keysM.append(kbd);
  keysM.hidden = true;

  const canvas = h("canvas", "studio__bursts");
  canvas.setAttribute("aria-hidden", "true");
  for (const s of ["tr", "br", "bl"]) dev.append(h("i", `screw screw--${s}`));
  dev.append(rec, padsM, keysM, canvas);

  // ── drawing ─────────────────────────────────────────────────────

  // Not yet drawn: `null` is "no record", which has a drawing of its own (the empty sleeve).
  let recordId: string | null | undefined;
  let display: RecordDisplay = "off";
  const last = { pad: new Float32Array(16).fill(-1), key: new Float32Array(KEY_COUNT).fill(-1), knob: new Float32Array(8).fill(-1), v: new Float32Array(8).fill(-1), tile: new Float32Array(16).fill(-1) };

  let mv: MakerView | null = null;

  /**
   * The same on his real pads (lights.ts): the games on their pads and the rest dark, or all of them
   * in the bank's colour, for they play under his tracks and the kits as well. In the grid too they
   * play, and the sound whose steps are up is the lit one.
   */
  function sayPads(): void {
    const b = padLights.padBank ?? S.bank;
    padLights.studio(pads.map((_, i) => {
      const game = tiles[i]?.dataset.c;
      if (panel === "games") return { colour: `var(--k${game ?? 1})`, look: game ? "here" : "dark" };
      return { colour: `var(--k${b + 1})`, look: grid && mv?.sound.bank === b && mv.sound.index === i ? "on" : "here" };
    }));
  }

  /** The one thing that lies over the pads, its key lit, and ‹ showing where it leads. */
  function paintPanel(): void {
    root.dataset.panel = panel;
    gridEl.hidden = panel !== "pads";
    chooser.hidden = panel !== "games";
    shelf.hidden = panel !== "tracks";
    box.hidden = panel !== "box";
    gamesBtn.toggleAttribute("data-on", panel === "games");
    mineBtn.toggleAttribute("data-on", panel === "tracks");
    kitKey.toggleAttribute("data-on", panel === "box");
    back.innerHTML = BACK + (panel === "pads" ? TO_HOME : TO_PADS);
    back.setAttribute("aria-label", panel === "pads" ? "Tilbake til bunken" : "Tilbake til padene");
    if (panel === "tracks") paintShelf();
    if (panel === "box") paintBox();
    sayPads();
  }

  function paintShelf(): void {
    const tracks = mv?.tracks ?? [];
    const clips = mv?.clips ?? [];
    const ids = [...clips.map((c) => c.id), ...tracks.map((t) => t.id)].join(",");
    if (ids !== shelfIds || discsEl.childElementCount === 0) {
      shelfIds = ids;
      // His clips first (the bits he asked to hear again), as their record's cover, then his tracks.
      const clipEls = clips.map((c) => {
        const d = h("button", "mine-clip");
        d.type = "button";
        d.dataset.id = c.id;
        d.setAttribute("aria-label", "Biten min");
        const sleeve = o.clipSleeve?.(c.albumUri);
        if (sleeve) d.append(sleeve);
        else d.innerHTML = svg("0 0 100 100", `<circle cx="50" cy="50" r="48"/><circle class="ft" cx="50" cy="50" r="15"/>`);
        d.append(h("span", "mine-clip__again", svg("0 0 64 64", MAKE_SVG.again)));
        onPress(d, () => o.onMake?.clip(c.id));
        return d;
      });
      if (tracks.length === 0 && clips.length === 0) {
        const e = h("span", "mine-empty", svg("0 0 100 100", `<circle class="rim" cx="50" cy="50" r="46"/><circle class="dot" cx="50" cy="50" r="14"/>`));
        e.setAttribute("aria-hidden", "true");
        discsEl.replaceChildren(e);
      } else discsEl.replaceChildren(...clipEls, ...tracks.map((t) => {
        const d = h("button", "mine-disc", svg("0 0 100 100",
          `<circle cx="50" cy="50" r="48"/><path class="shine" d="M50 2a48 48 0 0 1 34 14L50 50Z"/><circle class="ft" cx="50" cy="50" r="15"/><circle cx="50" cy="50" r="3"/>`));
        d.type = "button";
        d.dataset.id = t.id;
        d.style.setProperty("--hue", String(discHue(t.id)));
        d.setAttribute("aria-label", "Låten min");
        onPress(d, () => o.onMake?.track(t.id));
        return d;
      }));
    }
    for (const d of Array.from(discsEl.children) as HTMLElement[]) {
      d.toggleAttribute("data-on", d.dataset.id === mv?.playing || (d.dataset.id !== undefined && d.dataset.id === mv?.clipping));
    }
  }

  /** The box and the key that opens it: the sleeves loaded, and which bank each is on now. */
  function paintBox(): void {
    // Nothing to choose between until two kits have loaded: until then there is no key.
    // Its place stays kept (visibility, not display: see .kitcol), so nothing moves when it comes.
    kitKey.hidden = kitsLoaded.length < 2;
    if (kitKey.hidden && panel === "box") show("pads");
    const on = kitsOn[S.bank];
    faces.show(on === "mine");
    if (kitKey.dataset.kit !== on) {
      kitKey.dataset.kit = on ?? "";
      kitKey.innerHTML = svg("0 0 100 100", sleeveOf(on ?? "").art);
    }
    const ids = kitsLoaded.map((k) => k.name).join(",");
    if (ids !== boxIds) {
      boxIds = ids;
      boxRows.forEach((row, b) => {
        const n = kitsLoaded.filter((k) => k.home === b).length;
        row.style.setProperty("--n", String(n));
        row.toggleAttribute("data-many", n > 7);
      });
      boxRows.forEach((row, b) => row.replaceChildren(...kitsLoaded.filter((k) => k.home === b).map((k) => {
        const sl = sleeveOf(k.name);
        const x = h("button", "kit", `${svg("0 0 100 100", sl.art)}<span class="kit__on" aria-hidden="true"></span>`);
        x.type = "button";
        x.dataset.kit = k.name;
        x.setAttribute("aria-label", sl.label);
        onPress(x, () => {
          o.onKit?.(S.bank, k.name);
          show("pads");
        });
        return x;
      })));
    }
    if (panel !== "box") return;
    // The one on the bank that is up is lifted and ringed in its colour; one on another bank
    // wears that bank's shape, small, in the corner: where it is, without a word.
    for (const x of Array.from(box.querySelectorAll<HTMLElement>(".kit"))) {
      const name = x.dataset.kit!;
      x.toggleAttribute("data-up", kitsOn[S.bank] === name);
      const elsewhere = ([0, 1, 2] as Bank[]).find((b) => b !== S.bank && kitsOn[b] === name);
      const mark = x.querySelector<HTMLElement>(".kit__on")!;
      if (elsewhere === undefined) { mark.hidden = true; continue; }
      mark.hidden = false;
      mark.dataset.b = String(elsewhere);
      mark.innerHTML = svg("0 0 100 100", SHAPE_SVG[BANK_SHAPES[elsewhere]]);
    }
  }

  let gameIds: string | null = null;
  function paintGames(): void {
    const ids = gameList.map((g) => g.id).join(",");
    if (ids !== gameIds) {
      gameIds = ids;
      const on = new Map(gameList.map((g) => [padOfGame(g.id), g]));
      const cells: HTMLElement[] = [];
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
        const i = padAt(r, c), g = on.get(i);
        const e = g ? h("button", "game", `${svg("0 0 64 64", g.icon)}<kbd class="keycap" aria-hidden="true">${i + 1}</kbd>`) : h("span", "nogame", `<i></i>`);
        if (g) {
          (e as HTMLButtonElement).type = "button";
          e.dataset.id = g.id;
          e.dataset.n = String(i + 1);
          e.dataset.c = String(((i + (i >> 2)) % 3) + 1);
          e.setAttribute("aria-label", g.label);
          onPress(e, () => o.onMake?.game(g.id));
        }
        tiles[i] = e;
        cells.push(e);
      }
      last.tile.fill(-1);
      chooser.replaceChildren(...cells);
    }
    // The games key is there only when the parent switched a game on and its hardware is here.
    gamesBtn.hidden = gameList.length === 0;
    if (gameList.length === 0 && panel === "games") show("pads");
    for (const t of tiles) t?.toggleAttribute("data-run", activeGame !== null && t.dataset.id === activeGame);
    sayPads();
  }

  function paintMaker(): void {
    const v = mv;
    grid = Boolean(v?.grid);
    root.toggleAttribute("data-grid", grid);
    sayPads();
    paintMaking();
    if (panel === "tracks") paintShelf();
    if (!v) return;
    chopBtn.toggleAttribute("data-busy", v.chopping);
    loopBtn.toggleAttribute("data-on", v.looping);
    recBtn.toggleAttribute("data-on", v.recording);
    againBtn.toggleAttribute("data-on", v.clipping !== null);
    againBtn.toggleAttribute("data-busy", v.againBusy);
    gridBtn.toggleAttribute("data-on", v.grid);
    if (grid) {
      // The grid's sound decides the colour: its bank is the one up.
      if (S.bank !== v.sound.bank) { S.setBank(v.sound.bank); paintBank(); }
      for (let st = 0; st < 16; st++) {
        padOfStep[st].toggleAttribute("data-step", v.row[st]);
        padOfStep[st].toggleAttribute("data-now", st === v.step);
      }
    } else {
      for (const p of padOfStep) { p.removeAttribute("data-step"); p.removeAttribute("data-now"); }
    }
  }

  /**
   * The keys that work on a record are there while there is one, or while one of them is running:
   * a loop he started must keep the key that stops it. Hidden, their places stay kept.
   */
  function paintMaking(): void {
    const v = mv;
    root.toggleAttribute("data-making", Boolean(v && (recordId || v.looping || v.recording || v.clipping || v.chopping || v.grid)));
  }

  function paintBank(): void {
    root.dataset.bank = String(S.bank);
    bankBtns.forEach((b, i) => b.toggleAttribute("data-on", i === S.bank));
    paintBox();
    sayPads();
  }

  function paintLevels(els: HTMLElement[], levels: Float32Array, prev: Float32Array): void {
    for (let i = 0; i < els.length; i++) {
      const v = Math.round(levels[i] * 50) / 50;
      if (v !== prev[i]) { prev[i] = v; els[i].style.setProperty("--l", String(v)); }
    }
  }

  function paintKnobs(): void {
    for (let i = 0; i < knobs.length; i++) {
      knobs[i].toggleAttribute("data-show", S.knob[i] > 0 || Math.abs(S.knobs[i] - KNOBS[i].initial) > 0.02);
      const v = Math.round(S.knobs[i] * 200) / 200;
      if (v === last.v[i]) continue;
      last.v[i] = v;
      knobs[i].style.setProperty("--v", String(v));
      knobs[i].querySelector<SVGElement>(".knob__arc")!.style.strokeDasharray = `${(v * 75).toFixed(2)} 100`;
    }
  }

  // Bursts, on a canvas laid between the machine's face and the record, so a shape flying to
  // the record passes behind the sleeve and can never cover the artwork.
  const g = canvas.getContext("2d");
  const bursts: Burst[] = [];
  const gate = new PulseGate();
  let pulse = 0;
  let colours = { k1: "", k2: "", k3: "", kk: "", edge: "" };
  let dpr = 1;

  function fit(): void {
    dpr = Math.min(2, devicePixelRatio || 1);
    const r = dev.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
  }
  new ResizeObserver(fit).observe(dev);

  /** The theme's colours, resolved for a canvas (the tokens are relative colours). */
  function readColours(): void {
    const probe = (name: string) => {
      const i = document.createElement("i");
      i.style.cssText = `position:absolute;visibility:hidden;color:var(${name})`;
      root.append(i);
      const c = getComputedStyle(i).color;
      i.remove();
      return c;
    };
    colours = { k1: probe("--k1"), k2: probe("--k2"), k3: probe("--k3"), kk: probe("--kk"), edge: probe("--well") };
  }

  /** Where a burst lands: the part of the disc that shows above the cover, or the empty sleeve. */
  function target(base: DOMRect): { x: number; y: number } {
    const s = window_.getBoundingClientRect();
    if (display === "off") return { x: s.left + s.width / 2 - base.left, y: s.top + s.height * 0.4 - base.top };
    const d = disc.getBoundingClientRect();
    const visible = Math.max(0, s.top - d.top);
    return { x: d.left + d.width / 2 - base.left, y: s.top - base.top - visible * 0.45 };
  }

  function launch(from: DOMRect, shape: number, color: string, size: number): void {
    const base = dev.getBoundingClientRect();
    const x0 = from.left + from.width / 2 - base.left, y0 = from.top + from.height / 2 - base.top;
    const { x: x1, y: y1 } = target(base);
    // Up and over, then down into the record: the control point sits above both ends, so the
    // path stays clear of the cover's face on its way to the top edge.
    const cx = (x0 + x1) / 2, cy = Math.max(8, Math.min(y0, y1) - Math.abs(x0 - x1) * 0.35 - 40);
    const spin = (Math.random() - 0.5) * 5;
    // A burst is three of the shape, one after another and each smaller: it reads as something
    // thrown, not as a dot that moved. A negative age is the wait before it leaves.
    for (let k = 0; k < 3; k++) {
      if (bursts.length >= MAX_BURSTS) bursts.shift();
      bursts.push({ x0, y0, cx, cy, x1, y1, r: size * (1 - k * 0.28), shape, color, age: -k * 0.07, life: 0.7, spin, lead: k === 0 });
    }
  }

  function drawShape(kind: number, x: number, y: number, r: number, rot: number): void {
    if (!g) return;
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.beginPath();
    if (kind === 0) g.arc(0, 0, r, 0, Math.PI * 2);
    else if (kind === 1) { g.moveTo(0, -r); g.lineTo(r * 0.92, r * 0.72); g.lineTo(-r * 0.92, r * 0.72); g.closePath(); }
    else if (kind === 2) g.roundRect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7, r * 0.25);
    // A key: a key cap, tall and narrow, so a key's burst is never mistaken for a drum's circle.
    else g.roundRect(-r * 0.5, -r, r, r * 2, r * 0.3);
    g.fill();
    // One line weight, in the machine's own well colour: the shape stays legible over a pad
    // lit in the same colour, and over the white keys.
    g.stroke();
    g.restore();
  }

  function land(color: string, now: number): void {
    sleeve.style.setProperty("--pulse-c", color);
    if (gate.take(now)) pulse = 1;
  }

  let raf = 0, lastT = 0;

  function frame(t: number): void {
    // A frame's timestamp is when the frame began, which can be a little before the
    // performance.now() that kicked the loop: never let time run backwards.
    const dt = Math.max(0, Math.min(0.05, (t - lastT) / 1000));
    lastT = t;
    const lit = S.decay(dt);
    paintLevels(pads, S.pad, last.pad);
    if (panel === "games") paintLevels(tiles, S.pad, last.tile);
    paintLevels(keys, S.key, last.key);
    paintLevels(knobs, S.knob, last.knob);
    paintKnobs();

    if (g) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.lineWidth = 2;   // the machine's one line weight (--line)
      g.lineJoin = "round";
      g.strokeStyle = colours.edge;
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.age += dt;
        if (b.age < 0) continue;
        const p = Math.min(1, b.age / b.life);
        if (p >= 1) { bursts.splice(i, 1); if (b.lead) land(b.color, t); continue; }
        // Thrown: off the pad in the first frames (cubic ease-out), then settling into the record.
        const e = 1 - (1 - p) ** 3, u = 1 - e;
        const x = u * u * b.x0 + 2 * u * e * b.cx + e * e * b.x1;
        const y = u * u * b.y0 + 2 * u * e * b.cy + e * e * b.y1;
        g.fillStyle = b.color;
        drawShape(b.shape, x, y, b.r * (1 - 0.65 * e), b.age * b.spin);
      }
      g.globalAlpha = 1;
    }

    if (pulse > 0) {
      pulse = pulse < 0.02 ? 0 : pulse * Math.exp(-dt * 7);
      sleeve.style.setProperty("--pulse", pulse.toFixed(3));
    }

    if (lit || bursts.length > 0 || pulse > 0) raf = requestAnimationFrame(frame);
    else raf = 0;
  }

  function kick(): void {
    if (raf || !root.isConnected) return;
    lastT = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function hit(x: Hit): void {
    kick();
    if (x.kind === "pad") { paintBank(); padLights.hit(x.index); }   // a JP-1 hit says which bank it came from
    if (reducedMotion() || !g) return;
    // The hit that brings the studio up lands before `sync` has read the theme's colours (it
    // waits a microtask), and a canvas with no colour paints black: read them now.
    if (!colours.k1) { readColours(); fit(); }
    if (x.kind === "pad") {
      const r = (panel === "games" ? tiles : pads)[x.index].getBoundingClientRect();
      if (!r.width) return;   // the pads lie under his tracks or the kits
      const colour = colours[(["k1", "k2", "k3"] as const)[x.bank]];
      launch(r, x.bank, colour, r.width * (0.2 + 0.1 * x.velocity));
    } else {
      const k = keys[x.key].getBoundingClientRect();
      if (!k.width) return;   // no keyboard drawn
      // From the top of the key, where his finger is not.
      const from = new DOMRect(k.left, k.top, k.width, Math.min(k.height, 24));
      launch(from, 3, colours.kk, 9 + 5 * x.velocity);
    }
  }

  paintPanel();
  return {
    el: root,
    sync(m) {
      paintBank();
      if ((m.record?.id ?? null) !== recordId) {
        recordId = m.record?.id ?? null;
        window_.replaceChildren(m.record ? m.record.sleeve() : empty);
        sleeve.disabled = !m.record;
        // With no record there is nothing to cut and nothing to hear again, whatever else runs.
        chopBtn.toggleAttribute("data-off", !m.record);
        againBtn.toggleAttribute("data-off", !m.record);
        paintMaking();
      }
      display = m.display;
      root.dataset.rec = m.display;
      root.dataset.mode = m.mode;
      // Colours come from the theme, which can change under the screen (his discs, rotation).
      queueMicrotask(() => { if (root.isConnected) { readColours(); fit(); } });
      paintKnobs();
      kick();
    },
    hit,
    wake: kick,
    maker(v) {
      mv = v;
      paintMaker();
    },
    games(list, active) {
      gameList = list;
      activeGame = active;
      // The chooser stays up under a game: that is what he comes back to.
      paintGames();
    },
    tileRect(id) {
      const r = tiles[padOfGame(id)]?.getBoundingClientRect();
      return panel === "games" && r?.width ? r : null;
    },
    gameAt: (pad) => (panel === "games" ? tiles[pad]?.dataset.id ?? null : null),
    get panel() { return panel; },
    show,
    mix: paintMix,
    keyboard(on) {
      if (keysM.hidden !== on) return;
      keysM.hidden = !on;
      root.toggleAttribute("data-keys", on);
    },
    kit(bank, at, of) {
      const b = bankBtns[bank];
      let dots = b.querySelector<HTMLElement>(".bank__kits");
      if (!dots) { dots = h("span", "bank__kits"); b.append(dots); }
      dots.innerHTML = Array.from({ length: of }, (_, i) => `<i${i === at ? " data-on" : ""}></i>`).join("");
      S.setBank(bank);
      paintBank();
      // The key answers the press, as a hit does.
      b.removeAttribute("data-kit");
      void b.offsetWidth;
      b.setAttribute("data-kit", "");
    },
    kits(loaded, on) {
      kitsLoaded = loaded;
      kitsOn = on;
      paintBox();
    },
    mine: faces.paint,
  };
}
