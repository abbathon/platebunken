/**
 * What light is under each of his real pads now, from what the pads mean now. Pure: no DOM, no
 * socket, every time an argument, so padLights.test.ts drives it under node. lights.ts decides what
 * the pads mean and sends the picture on.
 *
 * Light means the same everywhere (docs/research/24-pad-uses.md §9.3):
 *   dark             nothing here
 *   dim              there is something here ("here")
 *   half             this one is chosen, or playing ("on")
 *   slow breathing   try here ("try"); from bright and down, the one a song waits for ("now")
 *   bright           he hit it
 * The colour is the one of the pad drawn on screen, and it is never the only sign.
 *
 * Safe light, by construction and not by what a game happens to ask for (note 09, WCAG 2.3.1):
 *   - a pad that has become brighter keeps it for HOLD_MS, so no pad goes from dark to bright more
 *     than three times in a second, however fast he drums or a scene blinks;
 *   - no colour that leaves here is a saturated red, so nothing red can flash or pulse.
 */

/** A colour as the screen has it, 0..255 each. */
export type Rgb = readonly [number, number, number];
export type Look = "dark" | "here" | "on" | "try" | "now";
export interface PadSign { colour: Rgb; look: Look }

/** How bright each look is to the eye, 0..1. */
export const HERE = 0.42, ON = 0.72, BREATH_TOP = 0.88, HIT = 1;
/** The one a song waits for: at its brightest from the first moment, and breathing down from there. */
export const NOW_TOP = 0.95, NOW_LOW = 0.7;
/** With the microphone on and no game, the dim pads rise with his voice, and no further than this. */
const VOICE_TOP = 0.6;
/** One breath, in and out. */
export const BREATH_MS = 2400;
/** The shortest time between two rises. Three rises a second is the limit; the way to the pad can bring two closer by a quarter of a second (the helper). */
export const HOLD_MS = 420;
/** How long a hit's light takes to fall back. */
const FALL_MS = 300;
/** A tap that nothing ends. */
const TAP_MS = 200;
/** How often a picture that moves by itself is drawn again. The pad takes eight a second; the rest are for his hits. */
export const STEP_MS = 200;

/** The parent's three steps ("Lys i padene"), as shares of the most the pad can give. */
export const LEVELS = [0.22, 0.5, 1] as const;
export type Level = 1 | 2 | 3;
/** In the evening and at night the room is dark, and a bedroom: much less. */
export const NIGHT = 0.2;
export const isNight = (hour: number): boolean => hour >= 19 || hour < 7;
/** The share of full light for the parent's step at this hour. */
export const brightness = (level: number, hour: number): number =>
  (LEVELS[Math.round(level) - 1] ?? LEVELS[1]) * (isNight(hour) ? NIGHT : 1);

const linear = (v: number): number => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
/** Green and blue diodes look stronger than red for the same number (FastLED's TypicalSMD5050, FF B0 F0). */
const WHITE: Rgb = [1, 0xb0 / 255, 0xf0 / 255];
/** Red's largest share of any colour. WCAG calls 0.8 saturated red. */
const MOST_RED = 0.72;
/** The least the strongest diode gets when a pad is lit at all: below this a colour is not a colour. */
const FLOOR = 4;

/**
 * A screen colour as light: `rrggbb` for the pad, `shine` 0..1 of the most it can give.
 *
 * A screen's numbers are not light: its 128 is a fifth of the light of 255, while a diode's is half.
 * Sent as they are, every colour is pale. So: to light, the pure hue at full strength (how bright
 * the pad is, is the look's business, not the drawing's), the diodes evened out, and red tamed.
 */
export function ledColour(c: Rgb, shine: number): string {
  if (shine <= 0) return "000000";
  let [r, g, b] = c.map(linear);
  const top = Math.max(r, g, b);
  if (top < 0.002) [r, g, b] = [1, 1, 1]; else { r /= top; g /= top; b /= top; }
  g *= WHITE[1]; b *= WHITE[2];
  // Red gets company from whichever it leans to: orange from the green, pink from the blue.
  const lack = r / MOST_RED - (r + g + b);
  if (lack > 0) { const s = (g + 0.02) / (g + b + 0.04); g += lack * s; b += lack * (1 - s); }
  const scale = Math.max(FLOOR, 255 * Math.min(1, shine)) / Math.max(r, g, b);
  const out = [r, g, b].map((v) => Math.round(v * scale));
  // Few steps are left when it is this dim: rounding must not make it red again.
  while (out[0] >= 0.78 * (out[0] + out[1] + out[2])) out[out[1] >= out[2] ? 1 : 2]++;
  return out.map((v) => Math.min(255, v).toString(16).padStart(2, "0")).join("");
}

/** The eye's brightness as the diode's. */
const duty = (level: number): number => level ** 2.2;

const DARK: PadSign = { colour: [0, 0, 0], look: "dark" };

export class PadLights {
  #signs: readonly PadSign[] = Array<PadSign>(16).fill(DARK);
  /** Until when each pad is lit by a hit: Infinity while something holds it, 0 when it is long over. */
  readonly #until = new Array<number>(16).fill(-Infinity);
  /** Each pad's light as it was last drawn, and when it last rose. */
  readonly #level = new Array<number>(16).fill(0);
  readonly #rose = new Array<number>(16).fill(-Infinity);
  #breath = 0;
  /** When a pad last became the one a song waits for. */
  #due = 0;
  #voice = 0;

  /** What the sixteen pads mean from now on, pad 1 (bottom left) first. */
  show(signs: readonly PadSign[], now: number): void {
    const breathing = (s: readonly PadSign[]) => s.some((p) => p.look === "try");
    // They breathe together, and begin by rising.
    if (breathing(signs) && !breathing(this.#signs)) this.#breath = now;
    if (signs.some((p, i) => p.look === "now" && this.#signs[i].look !== "now")) this.#due = now;
    this.#signs = signs;
  }

  /** He hit it. */
  hit(i: number, now: number): void { this.#until[i] = Math.max(this.#until[i], now + TAP_MS); }

  /** Lit for as long as the drawn pad is. */
  light(i: number, on: boolean, now: number): void {
    if (on) this.#until[i] = Infinity;
    else if (this.#until[i] === Infinity) this.#until[i] = now;
  }

  /** The screen that lit them is gone. */
  letGo(now: number): void { for (let i = 0; i < 16; i++) this.light(i, false, now); }

  /** How loud he is, 0..1: the dim pads rise with it. 0 in a game: there the pads are the game's. */
  voice(level: number): void { this.#voice = Math.round(Math.min(1, Math.max(0, level)) * 3) / 3; }

  /** Whether time alone will change the picture. */
  moving(now: number): boolean {
    return this.#signs.some((s, i) => s.look === "try" || s.look === "now" || this.#wants(i, now) !== this.#level[i]
      || (this.#until[i] !== Infinity && now < this.#until[i] + FALL_MS));
  }

  /** The sixteen colours now. `shine` is `brightness()`. */
  picture(now: number, shine: number): string[] {
    return this.#signs.map((s, i) => {
      const want = this.#wants(i, now), had = this.#level[i];
      // Brighter is at once. Darker only when the last rise has been seen for a while.
      if (want > had) this.#rose[i] = now;
      if (want >= had || now - this.#rose[i] >= HOLD_MS) this.#level[i] = want;
      return ledColour(s.colour, this.#level[i] ? duty(this.#level[i]) * shine : 0);
    });
  }

  #wants(i: number, now: number): number {
    const rest = this.#rest(i, now), over = now - this.#until[i];
    if (over <= 0) return HIT;
    return over >= FALL_MS ? rest : Math.max(rest, HIT * (1 - over / FALL_MS));
  }

  #rest(i: number, now: number): number {
    switch (this.#signs[i].look) {
      case "dark": return 0;
      case "here": return HERE + (VOICE_TOP - HERE) * this.#voice;
      case "on": return ON;
      case "now": return NOW_LOW + (NOW_TOP - NOW_LOW) * (0.5 + 0.5 * Math.cos(((now - this.#due) / BREATH_MS) * 2 * Math.PI));
      case "try": return HERE + (BREATH_TOP - HERE) * (0.5 - 0.5 * Math.cos(((now - this.#breath) / BREATH_MS) * 2 * Math.PI));
    }
  }
}
