/**
 * The one place that decides what his real pads wear. The screens only say what they draw: the
 * studio's pads or the chooser (screen.ts), a game's board (games/board.ts), the band's clips
 * (games/band/band.ts). padLights.ts turns the meaning into sixteen colours, safely; connection.ts
 * hands them to the kiosk's helper, which paints them.
 *
 * In order: a game's own pads; the studio's; and anywhere else, where a hit still sounds and brings
 * the studio up, all sixteen dim in their bank's colour, until nobody has touched anything for a
 * while, and then dark. A paused game breathes on every pad: any of them plays on. The microphone
 * covers nothing a game says: outside the games the dim pads rise with his voice, and in one it
 * changes nothing.
 *
 * Off (the parent's switch, and the default) nothing is ever sent, so the pad is as it always was.
 */
import { PadLights, STEP_MS, brightness, type Look, type PadSign, type Rgb } from "./padLights.ts";

/** A pad as a screen draws it: its CSS colour there, and what it means. */
export interface Face { colour: string; look: Look }

/** Nothing touched for this long outside the studio: the pads go dark. */
export const REST_MS = 5 * 60_000;

export interface LightsOptions {
  /** A drawn colour as numbers, as it is inside `el`; null is the studio's own. */
  resolve(colour: string, el: Element | null): Rgb;
  now?: () => number;
  hour?: () => number;
  setTimeout?: (fn: () => void, ms: number) => number;
  clearTimeout?: (id: number) => void;
  /** After what is happening now, and before anything else: many changes at once are one picture. */
  soon?: (fn: () => void) => void;
}

export class Lights {
  /** The bank the pad itself is on, when the helper knows: what a hit will play, whatever the screen shows. */
  padBank: number | null = null;
  readonly #o: Required<LightsOptions>;
  readonly #pads = new PadLights();
  #out: ((colours: string[] | null) => void) | null = null;
  #on = false;
  #level = 2;
  #studio: readonly Face[] = [];
  #inStudio = false;
  #game: { el: Element; faces: readonly Face[] } | null = null;
  /** Games that are over: their scenes' last timers still speak for a moment. */
  #over = new WeakSet<Element>();
  #paused = false;
  #voice = 0;
  #bank = 0;
  #touched = 0;
  #sent = "";
  #timer = 0;
  #due = false;

  constructor(o: LightsOptions) {
    this.#o = {
      now: () => performance.now(), hour: () => new Date().getHours(),
      setTimeout: (fn, ms) => window.setTimeout(fn, ms), clearTimeout: (id) => window.clearTimeout(id),
      soon: (fn) => queueMicrotask(fn), ...o,
    };
  }

  /** The way to the helper, while the studio is on. */
  connect(out: ((colours: string[] | null) => void) | null): void {
    if (!out && this.#sent) this.#out?.(null);
    this.#out = out;
    this.#sent = "";
    this.padBank = null;
    this.#touch();
  }

  /** The parent's two switches (settings `studioPadLights`, `studioPadLightLevel`). */
  set(on: boolean, level: number): void {
    if (on === this.#on && level === this.#level) return;
    this.#on = on; this.#level = level;
    if (!on && this.#sent) { this.#sent = ""; this.#out?.(null); }
    this.#soon();
  }

  /** Where the page is: in the studio or not, and the bank that is up. */
  place(inStudio: boolean, bank: number): void {
    if (inStudio === this.#inStudio && bank === this.#bank) return;
    this.#inStudio = inStudio; this.#bank = bank;
    this.#touch();
  }

  /** What the studio's sixteen pads show, or the chooser's. */
  studio(faces: readonly Face[]): void { this.#studio = faces; this.#soon(); }

  /** What a game's sixteen pads show, on the board `el`; without one, the game is over. */
  game(el: Element | null, faces: readonly Face[] = []): void {
    if (el) {
      if (this.#over.has(el)) return;
      if (this.#game?.el !== el) this.#pads.letGo(this.#o.now());
      this.#game = { el, faces };
    } else if (this.#game) {
      this.#over.add(this.#game.el);
      this.#game = null;
      this.#pads.letGo(this.#o.now());
    }
    this.#touch();
  }

  pause(on: boolean): void { this.#paused = on; this.#soon(); }

  /** How loud he is in the microphone, 0..1; 0 when it is off. */
  voice(level: number): void {
    const v = Math.round(level * 3) / 3;
    if (v === this.#voice) return;
    this.#voice = v;
    this.#soon();
  }

  /**
   * He hit it, on the pad or on the screen, or his loop did. Drawn here and now, not after what the
   * hit sets going: the first one builds the whole studio screen, and his finger must not wait for that.
   */
  hit(i: number): void {
    this.#pads.hit(i, this.#o.now());
    this.#touched = this.#o.now();
    this.#draw();
  }

  /** A game lights pad i of its board, or lets it go. */
  light(el: Element, i: number, on: boolean): void {
    if (this.#game?.el !== el) return;
    this.#pads.light(i, on, this.#o.now());
    this.#soon();
  }

  /** Somebody is here. */
  touch(): void { if (this.#resting()) this.#touch(); else this.#touched = this.#o.now(); }

  #touch(): void { this.#touched = this.#o.now(); this.#soon(); }

  #resting(): boolean { return !this.#game && !this.#inStudio && this.#o.now() - this.#touched >= REST_MS; }

  #meaning(): PadSign[] {
    const g = this.#game, el = g?.el ?? null;
    const rest: Face = { colour: `var(--k${(this.padBank ?? this.#bank) + 1})`, look: this.#resting() ? "dark" : "here" };
    const faces = g ? g.faces : this.#inStudio && this.#studio.length ? this.#studio : Array<Face>(16).fill(rest);
    return faces.map((f) => ({ colour: this.#o.resolve(f.colour, el), look: g && this.#paused ? "try" : f.look }));
  }

  #soon(): void {
    if (this.#due || !this.#on || !this.#out) return;
    this.#due = true;
    this.#o.soon(() => { this.#due = false; this.#draw(); });
  }

  #draw(): void {
    this.#o.clearTimeout(this.#timer);
    if (!this.#on || !this.#out) return;
    const now = this.#o.now();
    this.#pads.voice(this.#game ? 0 : this.#voice);
    this.#pads.show(this.#meaning(), now);
    const colours = this.#pads.picture(now, brightness(this.#level, this.#o.hour())), key = colours.join();
    if (key !== this.#sent) { this.#sent = key; this.#out(colours); }
    // While something moves by itself; else once more when it is time to rest.
    const next = this.#pads.moving(now) ? STEP_MS : !this.#game && !this.#inStudio && !this.#resting() ? REST_MS - (now - this.#touched) : 0;
    if (next) this.#timer = this.#o.setTimeout(() => this.#draw(), next);
  }
}

/** Drawn colours as numbers, asked of the browser: the tokens are relative colours. Remembered per place and theme. */
function pageColours(): LightsOptions["resolve"] {
  let paint: CanvasRenderingContext2D | null = null, theme = "";
  let known = new WeakMap<Element, Map<string, Rgb>>(), ours = new Map<string, Rgb>();
  return (colour, el) => {
    const t = document.documentElement.dataset.theme ?? "";
    if (t !== theme) { theme = t; ours = new Map(); known = new WeakMap(); }
    let at = ours;
    if (el) { at = known.get(el) ?? new Map(); known.set(el, at); }
    const had = at.get(colour);
    if (had) return had;
    // The studio's colours are its own section's: one that is never shown, so that they are there from the crate too.
    const probe = document.createElement("i");
    probe.style.cssText = `display:none;color:${colour}`;
    const home = el ?? Object.assign(document.createElement("div"), { className: "studio" });
    if (!el) { (home as HTMLElement).style.display = "none"; document.body.append(home); }
    home.append(probe);
    const said = getComputedStyle(probe).color;
    probe.remove();
    if (!el) home.remove();
    paint ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
    if (!paint) return [255, 255, 255];
    paint.clearRect(0, 0, 1, 1);
    paint.fillStyle = "#fff"; paint.fillStyle = said;
    paint.fillRect(0, 0, 1, 1);
    const [r, g, b] = paint.getImageData(0, 0, 1, 1).data;
    const rgb: Rgb = [r, g, b];
    if (!el || el.isConnected) at.set(colour, rgb);
    return rgb;
  };
}

export const padLights = new Lights({ resolve: pageColours() });
