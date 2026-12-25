/**
 * Beads on pins, drawn: a short plastic tube seen from above, lit from the top left. One bead is
 * drawn once for each colour and size and then copied, so a full board costs her laptop almost
 * nothing. The board itself (its colour, its rim) is the style's; here are its pins and its beads.
 */
import { SIZE } from "../../../../store/perleprogram.ts";
import type { Cells } from "./perlespraak.ts";

const HEX: Record<string, string> = {
  rosa: "#f08fb4", hvit: "#f7f4ec", rod: "#d3202f", oransje: "#f07f1f", gul: "#f6c92b", lysegronn: "#94cf57", gronn: "#259150", turkis: "#17a5a8",
  lysebla: "#84c6ee", bla: "#2468c4", lilla: "#7f4bab", beige: "#ead0a6", lysebrun: "#b9824e", brun: "#7b4a2a", gra: "#969ca6", svart: "#2b2b31",
};

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** The colour a part of the way to white (by > 0) or to black. */
function shade(hex: string, by: number, alpha = 1): string {
  const to = by > 0 ? 255 : 0, k = Math.abs(by);
  return `rgb(${rgb(hex).map((v) => Math.round(v + (to - v) * k)).join(" ")} / ${alpha})`;
}

function canvas(px: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = c.height = px;
  return [c, c.getContext("2d")!];
}
const disc = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); };

const made = new Map<string, HTMLCanvasElement>();
/** One bead and its shadow in a square a quarter larger than its place on the board. */
const ROOM = 1.25;
function sprite(c: string, cell: number, loose = false): HTMLCanvasElement {
  const key = `${c}|${cell}|${loose}`, had = made.get(key);
  if (had) return had;
  const px = Math.ceil(cell * ROOM), [el, g] = canvas(px), m = px / 2, hex = HEX[c], R = cell * 0.487, r = cell * 0.205;
  // Its shadow on the board, down to the right.
  g.save();
  g.filter = `blur(${(cell * 0.045).toFixed(2)}px)`;
  g.fillStyle = "rgb(30 34 44 / .42)";
  disc(g, m + cell * 0.028, m + cell * 0.055, R); g.fill();
  g.restore();
  // The tube's end: a flat ring that is rounded towards both its edges.
  const body = g.createLinearGradient(m - R, m - R, m + R, m + R);
  body.addColorStop(0, shade(hex, c === "svart" ? 0.2 : 0.2)); body.addColorStop(0.45, hex); body.addColorStop(1, shade(hex, c === "hvit" ? -0.14 : -0.2));
  g.fillStyle = body; disc(g, m, m, R); g.fill();
  const round = g.createRadialGradient(m, m, r, m, m, R);
  round.addColorStop(0, shade(hex, -0.42, 0.55)); round.addColorStop(0.22, shade(hex, -0.1, 0)); round.addColorStop(0.5, shade(hex, 0.45, 0.42));
  round.addColorStop(0.78, shade(hex, 0, 0)); round.addColorStop(1, shade(hex, -0.45, c === "hvit" ? 0.38 : 0.6));
  g.fillStyle = round; disc(g, m, m, R); g.fill();
  // The hole, and the pin in it when it lies on a board.
  const hole = g.createLinearGradient(m - r, m - r, m + r, m + r);
  hole.addColorStop(0, shade(hex, c === "hvit" ? -0.55 : -0.72)); hole.addColorStop(1, shade(hex, c === "hvit" ? -0.22 : -0.3));
  g.fillStyle = hole; disc(g, m, m, r); g.fill();
  if (!loose) pin(g, m, m, cell * 0.125);
  // Light on the plastic.
  if (cell >= 14) {
    g.save();
    g.lineCap = "round"; g.filter = `blur(${Math.max(0.3, cell * 0.012).toFixed(2)}px)`;
    g.strokeStyle = `rgb(255 255 255 / ${c === "hvit" ? 0.95 : c === "svart" ? 0.5 : 0.78})`; g.lineWidth = cell * 0.055;
    g.beginPath(); g.arc(m, m, R * 0.77, Math.PI * 1.08, Math.PI * 1.44); g.stroke();
    g.strokeStyle = "rgb(255 255 255 / .22)"; g.lineWidth = cell * 0.035;
    g.beginPath(); g.arc(m, m, R * 0.8, Math.PI * 0.14, Math.PI * 0.4); g.stroke();
    g.restore();
  }
  made.set(key, el);
  return el;
}

/** The top of a pin: pale plastic, a little higher than the board. */
function pin(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.fillStyle = "rgb(28 34 48 / .26)"; disc(g, x + r * 0.22, y + r * 0.34, r * 1.12); g.fill();
  const top = g.createLinearGradient(x - r, y - r, x + r, y + r);
  top.addColorStop(0, "#ffffff"); top.addColorStop(1, "#ccd3dc");
  g.fillStyle = top; disc(g, x, y, r); g.fill();
}

/** A bead as an image for the style (a chip, a word on the shelf, the row she lays). */
const urls = new Map<string, string>();
export function beadUrl(c: string): string {
  let u = urls.get(c);
  if (!u) { u = `url(${sprite(c, 176).toDataURL()})`; urls.set(c, u); }
  return u;
}

/**
 * A room in her box of beads, filling `el`: full of loose beads when she has the colour, and else one
 * faint bead that says which colour the room is for. They lie alike each time, and unlike in each room.
 */
export function paintHeap(el: HTMLCanvasElement, c: string, zoom: number, full: boolean): void {
  const w = el.width = Math.round(el.clientWidth * zoom), h = el.height = Math.round(el.clientHeight * zoom), g = el.getContext("2d")!, cell = Math.round(46 * zoom);
  if (!w || !h) return;
  const lay = (x: number, y: number) => { const s = sprite(c, cell, true), side = cell * ROOM; g.drawImage(s, x - side / 2, y - side / 2, side, side); };
  if (!full) { g.globalAlpha = 0.5; lay(w / 2, h / 2); return; }
  let seed = [...c].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) % 233280;
  const off = () => { seed = (seed * 9301 + 49297) % 233280; return (seed / 233280 - 0.5) * cell * 0.5; };
  // The bottom is covered first, and then some lie on top.
  for (const step of [0.68, 1.25]) for (let y = cell * 0.2, k = 0; y < h + cell * 0.4; y += cell * step * 0.88, k++) for (let x = (k % 2) * cell * step * 0.5; x < w + cell * 0.5; x += cell * step) lay(x + off(), y + off());
}

/** The whole board in `el`, `px` wide in the screen's own pixels, of which `rim` on each side is free. `clear`: how clear a row is (Perle den). */
export function paintBoard(el: HTMLCanvasElement, cells: Cells, px: number, rim: number, clear?: (row: number) => number): void {
  const size = Math.sqrt(cells.length) || SIZE, cell = (px - 2 * rim) / size, side = Math.round(px);
  if (el.width !== side) el.width = el.height = side; else el.getContext("2d")!.clearRect(0, 0, side, side);
  const g = el.getContext("2d")!;
  cells.forEach((c, i) => {
    const x = rim + (i % size) * cell + cell / 2, y = rim + Math.floor(i / size) * cell + cell / 2;
    if (c === null) { pin(g, x, y, cell * 0.135); return; }
    g.globalAlpha = clear ? clear(Math.floor(i / size)) : 1;
    bead(g, c, x, y, cell);
    g.globalAlpha = 1;
  });
}
function bead(g: CanvasRenderingContext2D, c: string, x: number, y: number, cell: number, k = 1): void {
  const s = sprite(c, Math.round(cell)), w = cell * ROOM * k;
  g.drawImage(s, x - w / 2, y - w / 2, w, w);
}

const FALL_MS = 170;
/**
 * The board she works at: beads that lie, and over them on a canvas of its own the few that are on
 * their way down. Only those are drawn for each frame.
 */
export class Plate {
  readonly #still: HTMLCanvasElement;
  readonly #air: HTMLCanvasElement;
  #px = 0;
  #rim = 0;
  #cells: Cells;
  #falling: { at: number; c: string; t: number }[] = [];
  constructor(still: HTMLCanvasElement, air: HTMLCanvasElement, cells: Cells) { this.#still = still; this.#air = air; this.#cells = [...cells]; }
  /** How wide it is, and its rim, in the screen's own pixels. */
  fit(px: number, rim: number): void { this.#px = Math.round(px); this.#rim = rim; this.#air.width = this.#air.height = this.#px; this.show(this.#cells); }
  show(cells: Cells): void { this.#cells = [...cells]; this.#falling = []; this.#sweep(); paintBoard(this.#still, this.#cells, this.#px, this.#rim); }
  drop(at: number, c: string, t: number): void { this.#falling.push({ at, c, t }); }
  #sweep(): void { this.#air.getContext("2d")!.clearRect(0, 0, this.#px, this.#px); }
  /** One frame. True while something is still in the air. */
  frame(now: number): boolean {
    if (!this.#falling.length) return false;
    this.#sweep();
    const size = Math.sqrt(this.#cells.length), rim = this.#rim, cell = (this.#px - 2 * rim) / size, air = this.#air.getContext("2d")!, still = this.#still.getContext("2d")!;
    this.#falling = this.#falling.filter(({ at, c, t }) => {
      const x = rim + (at % size) * cell + cell / 2, y = rim + Math.floor(at / size) * cell + cell / 2, p = Math.min(1, Math.max(0, (now - t) / FALL_MS)), up = (1 - p) ** 2;
      if (p < 1) { air.globalAlpha = Math.min(1, p * 3); bead(air, c, x - up * cell * 0.25, y - up * cell * 0.7, cell, 1 + up * 0.35); air.globalAlpha = 1; return true; }
      // One that lies there already goes away first (the mirror lays the right half anew).
      if (this.#cells[at] !== null) still.clearRect(x - cell / 2, y - cell / 2, cell, cell);
      this.#cells[at] = c;
      bead(still, c, x, y, cell);
      return false;
    });
    return this.#falling.length > 0;
  }
}
