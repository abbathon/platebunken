/**
 * The bars of "Sangstjerner": one line of the song fills the screen and stands still, and the voice
 * walks through it from left to right. High on the screen is high in the voice. What hits is painted
 * in light, what does not hangs beside the bar as a thin thread, where it was.
 *
 * The line stands still because the kiosks' graphics are old and the songs are fast: bars that run
 * towards a child are over before they are seen. Only the canvas is redrawn, and only while a song runs.
 */
import { BALL, INK, PAPER, creature, pill, type Figure } from "../../../veggen/tonerFigur.ts";
import type { Line, Take } from "./rules.ts";

const W = 1600, H = 600;
/** Where a line begins and ends. The creature waits to the left of it. */
const X0 = 230, X1 = 1530, WAITS = 120;
const TOP = 70, FOOT = 60;
const GOLD = "oklch(.87 .17 88)";
/** Never fewer rows than this: a line on two tones is not a cliff. */
const ROWS = 13;

export interface Look {
  /** The line, its number, and the time in the song. */
  line: Line | null; i: number; e: number;
  take: Take;
  /** The voice, and how far beside the tone it is, in semitones. */
  voice: Figure; off: number;
  /** 3, 2, 1. */
  count: number;
  here: boolean;
  /** A few words on the picture, for one who reads. */
  words: boolean;
}
interface Spark { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; gold: boolean }

export class Bars {
  readonly #cv: HTMLCanvasElement;
  readonly #g: CanvasRenderingContext2D;
  readonly #calm: boolean;
  #colour = "#ffc46b"; #dark = "#3a2a20";
  #y = H / 2;
  #sparks: Spark[] = [];
  #mid = 62; #row = 30;
  constructor(cv: HTMLCanvasElement, calm: boolean) { this.#cv = cv; this.#g = cv.getContext("2d")!; this.#calm = calm; }
  /** The cover's own colour, and the same at dusk for a bar that waits. */
  dress(colour: string, dark: string): void { this.#colour = colour; this.#dark = dark; }
  /** As sharp as the screen is, up to one and a half: more is work for nothing. */
  fit(): void {
    const s = Math.min(1.5, Math.max(0.6, (this.#cv.clientWidth / W) * devicePixelRatio));
    this.#cv.width = Math.round(W * s); this.#cv.height = Math.round(H * s);
  }
  clear(): void { this.#sparks = []; this.#g.setTransform(1, 0, 0, 1, 0, 0); this.#g.clearRect(0, 0, this.#cv.width, this.#cv.height); }

  #yOf(midi: number): number { return TOP + (H - TOP - FOOT) / 2 - (midi - this.#mid) * this.#row; }
  /** A tone was lit: a small shower where the voice is. */
  burst(gold: boolean, x: number): void {
    if (this.#calm) return;
    for (let k = 0, many = gold ? 16 : 8; k < many && this.#sparks.length < 70; k++) {
      const a = (k / many) * 2 * Math.PI + x, v = 120 + ((k * 73) % 170);
      this.#sparks.push({ x, y: this.#y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, age: 0, life: 0.5 + ((k * 37) % 30) / 100, size: gold ? 9 : 6, gold });
    }
  }
  /** Where a time in this line is on the picture. */
  static x(l: Line, t: number): number {
    const n = l.notes[l.notes.length - 1], to = n.t + n.d;
    return X0 + ((t - l.t) / Math.max(0.5, to - l.t)) * (X1 - X0);
  }

  draw(o: Look, dt: number): void {
    const g = this.#g, { line, take, voice: v } = o, s = this.#cv.width / W;
    g.setTransform(s, 0, 0, s, 0, 0);
    g.clearRect(0, 0, W, H);
    if (!line) return;
    const midis = line.notes.map((n) => n.midi), low = Math.min(...midis), high = Math.max(...midis);
    this.#mid = (low + high) / 2; this.#row = (H - TOP - FOOT) / Math.max(ROWS, high - low + 3);
    const bar = Math.max(26, Math.min(44, this.#row * 1.5)), head = Math.max(WAITS, Math.min(X1 + 40, Bars.x(line, o.e)));

    // Still lines to see high and low against.
    g.lineWidth = 2; g.strokeStyle = "rgb(255 247 234 / .09)";
    for (let k = 0; k < 6; k++) { const y = TOP + (k + 0.5) * ((H - TOP - FOOT) / 6); g.beginPath(); g.moveTo(X0 - 40, y); g.lineTo(X1 + 40, y); g.stroke(); }

    // Now: a column of light.
    if (head > WAITS) {
      const c = g.createLinearGradient(head - 60, 0, head + 60, 0);
      c.addColorStop(0, "transparent"); c.addColorStop(0.5, this.#colour); c.addColorStop(1, "transparent");
      g.globalAlpha = 0.24; g.fillStyle = c; g.fillRect(head - 60, 20, 120, H - 40); g.globalAlpha = 1;
    }

    const xs = line.notes.map((n) => { const x = Bars.x(line, n.t); return { x, w: Math.max(12, Bars.x(line, n.t + n.d) - x - 4) }; });
    line.notes.forEach((n, k) => {
      const { x, w } = xs[k], y = this.#yOf(n.midi), colour = n.gold ? GOLD : this.#colour, lit = take.lit(o.i, k), now = o.e >= n.t && o.e < n.t + n.d;
      if (lit) { g.globalAlpha = 0.22; g.fillStyle = colour; pill(g, x - 8, y - bar / 2 - 8, w + 16, bar + 16); g.fill(); g.globalAlpha = 1; }
      pill(g, x, y - bar / 2, w, bar);
      g.fillStyle = n.gold ? "oklch(.4 .08 88)" : this.#dark; g.fill();
      // A spoken word has no height to hit: its bar is only an outline.
      if (!n.tone) g.setLineDash([9, 8]);
      g.lineWidth = now ? 5 : 3; g.strokeStyle = now ? PAPER : colour; g.stroke(); g.setLineDash([]);
    });
    for (const p of take.stripes[o.i]) {
      const n = line.notes[p.note], { x, w } = xs[p.note], a = Math.max(x, Bars.x(line, p.from)), b = Math.min(x + w, Bars.x(line, p.to)), colour = n.gold ? GOLD : this.#colour;
      if (b - a < 1) continue;
      if (p.on) {
        const y = this.#yOf(n.midi);
        g.save(); pill(g, x, y - bar / 2, w, bar); g.clip();
        g.fillStyle = colour; g.fillRect(a - 1, y - bar / 2, b - a + 2, bar);
        g.fillStyle = "rgb(255 255 255 / .28)"; g.fillRect(a - 1, y - bar / 2, b - a + 2, bar * 0.36);
        g.restore();
      } else {
        const y = Math.max(24, Math.min(H - 24, this.#yOf(n.midi + p.off)));
        g.globalAlpha = 0.5; g.fillStyle = PAPER; pill(g, a, y - 5, Math.max(6, b - a), 10); g.fill(); g.globalAlpha = 1;
      }
    }
    line.notes.forEach((n, k) => { if (n.gold) star(g, xs[k].x + Math.min(xs[k].w / 2, 24), this.#yOf(n.midi), bar * 0.36, take.lit(o.i, k) ? INK : GOLD); });

    // The voice: at the height of the tone when it hits, beside it as far as it is off.
    let at = line.notes.findIndex((n) => n.t + n.d > o.e);
    if (at < 0) at = line.notes.length - 1;
    const want = Math.max(BALL + 4, Math.min(H - BALL - 4, this.#yOf(line.notes[at].midi + (v.sings ? o.off : 0))));
    this.#y += (want - this.#y) * (1 - Math.exp(-dt * (v.sings ? 22 : 7)));
    for (const p of this.#sparks) {
      p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt;
      g.globalAlpha = Math.max(0, 1 - p.age / p.life); g.fillStyle = p.gold ? GOLD : this.#colour;
      g.beginPath(); g.arc(p.x, p.y, p.size * (1 - 0.6 * p.age / p.life), 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    this.#sparks = this.#sparks.filter((p) => p.age < p.life);
    creature(g, head, this.#y, this.#colour, v, o.here, 0, o.words);

    if (o.count) {
      g.font = "700 190px Andika, Lexend, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.lineWidth = 18; g.lineJoin = "round"; g.strokeStyle = INK; g.fillStyle = PAPER;
      g.strokeText(String(o.count), (X0 + X1) / 2, H / 2); g.fillText(String(o.count), (X0 + X1) / 2, H / 2);
    }
  }
}
function star(g: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string): void {
  g.beginPath();
  for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, q = k % 2 ? r * 0.46 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  g.closePath(); g.fillStyle = colour; g.fill();
}
