// Verden rundt's globe (from the approved prototype, prototype/verden-rundt, look A).
//
// Canvas 2D, d3-geo's orthographic projection, world-atlas's 110m map. No WebGL and no filters:
// kiosk 2's GPU is weak (0.9.27). One canvas, redrawn at most 30 times a second and only while
// something moves: a turn, and a gentle sway for a few seconds after it, then the globe is still
// and nothing is drawn until she moves again. The shine and the rim are static CSS layers over
// it (verden.css), so a frame is some 180 country paths and a few pins. Each flag is painted
// once into a small bitmap (an SVG flag can be 80 kB of paths). The map and the flags are
// bundled: her kiosk's page has no internet.
import { geoDistance, geoGraticule10, geoContains, geoOrthographic, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import world from "world-atlas/countries-110m.json";
import { SWAY_S, swayAt, type Place } from "./verdenData.ts";
import { Spin, dragged, type Turn } from "./globeSpin.ts";

export interface GlobeCountry { cc: string; place: Place }

const PAL = {
  ocean: ["#2f7fd6", "#0b2a66"] as const,
  land: "#3d6b5a", border: "rgba(10,25,50,.55)", grid: "rgba(255,255,255,.07)",
  selected: "#ffe066", selectedLine: "#fff",
};

type Feature = GeoJSON.Feature<GeoJSON.Geometry, { name: string }>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const TOPO = world as any;
const ALL = (feature(TOPO, TOPO.objects.countries) as unknown as GeoJSON.FeatureCollection).features as Feature[];
const GRID = geoGraticule10();
/** The flags' bitmaps: the largest pin (34 × 25.5 CSS px × 1.5 for the chosen one) at the canvas's pixel ratio. */
const FLAG_W = 80, FLAG_H = 60;

const FRAME_MS = 32; // ≈30 fps

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class Globe {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private proj = geoOrthographic().clipAngle(90).precision(0.6);
  private path;
  private size = 0;
  private dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  private byId = new Map<string, Feature>();
  private ours = new Set<string>();
  private flags = new Map<string, HTMLCanvasElement | null>();
  private countries: GlobeCountry[] = [];
  private rot: [number, number] = [0, 0];
  private from: [number, number] = [0, 0];
  private to: [number, number] = [0, 0];
  private t0 = 0;
  private dur = 1;
  private arrived = true;
  private raf = 0;
  private last = 0;
  private selected = "";
  private dirty = true;
  /** The still frame after the sway has been drawn. */
  private still = false;
  /** By hand: held, or turning on by itself after a flick (globeSpin.ts). Null: it flies where it was told, or rests. */
  private hand: "held" | "free" | null = null;
  private spin = new Spin();
  private stepped = 0;
  /** It has slowed after a spin: the country nearest the middle, for the room to pick. */
  onSettle?: (cc: string) => void;
  /** Called once each time the globe comes to rest on a country. */
  onArrive?: (cc: string) => void;

  constructor(size: number, private flagUrl: (cc: string) => string) {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "vd-globe__canvas";
    this.ctx = this.canvas.getContext("2d")!;
    this.path = geoPath(this.proj, this.ctx);
    for (const f of ALL) this.byId.set(String(f.id), f);
    this.resize(size);
  }

  setCountries(list: readonly GlobeCountry[]): void {
    this.countries = [...list];
    this.ours = new Set(list.map((c) => c.place.id));
    for (const c of list) {
      if (this.flags.has(c.cc)) continue;
      this.flags.set(c.cc, null);
      const img = new Image();
      img.onload = () => {
        // Painted once from its vector, drawn from then on as a bitmap.
        const bmp = document.createElement("canvas");
        bmp.width = FLAG_W; bmp.height = FLAG_H;
        bmp.getContext("2d")!.drawImage(img, 0, 0, FLAG_W, FLAG_H);
        this.flags.set(c.cc, bmp);
        this.dirty = true;
      };
      img.src = this.flagUrl(c.cc);
    }
    this.dirty = true;
  }

  resize(size: number): void {
    this.size = size;
    this.canvas.width = Math.round(size * this.dpr);
    this.canvas.height = Math.round(size * this.dpr);
    this.canvas.style.width = this.canvas.style.height = `${size}px`;
    this.proj.translate([size / 2, size / 2]).scale(size / 2 - 2);
    this.dirty = true;
  }

  /** Turn to a country, the short way round. The tilt follows latitude, damped so a pole never fills the view. */
  flyTo(cc: string, ms = 1300): void {
    const c = this.countries.find((x) => x.cc === cc);
    if (!c) return;
    this.hand = null;
    this.selected = cc;
    this.from = [...this.rot] as [number, number];
    this.to = [-c.place.at[0], -c.place.at[1] * 0.85];
    const d = ((this.to[0] - this.from[0] + 540) % 360) - 180;
    this.to[0] = this.from[0] + d;
    const dist = geoDistance([-this.from[0], -this.from[1]], [-this.to[0], -this.to[1]]);
    this.dur = Math.max(1, ms * Math.max(0.45, Math.min(1, dist / 1.6)));
    this.t0 = performance.now();
    this.arrived = false;
    this.still = false;
    this.dirty = true;
  }

  /** At a country at once (the room opening). */
  jumpTo(cc: string): void { this.flyTo(cc, 1); this.t0 = -1e9; }

  /** Draw again (or keep drawing). Stopped while a record's page is over the room, and when the room closes. */
  start(): void {
    cancelAnimationFrame(this.raf);
    this.dirty = true;
    const tick = (now: number) => {
      this.raf = requestAnimationFrame(tick);
      // Under her finger every frame counts; on its own thirty a second are plenty.
      if (!this.hand && now - this.last < FRAME_MS) return;
      this.last = now;
      if (this.hand) { this.byHand(now); return; }
      const k = Math.min(1, (now - this.t0) / this.dur);
      const restS = (now - this.t0 - this.dur) / 1000;
      const sway = k < 1 ? 0 : swayAt(restS);
      const still = k >= 1 && this.arrived && restS >= SWAY_S;
      if (still && this.still && !this.dirty) return; // at rest and drawn: nothing to do
      this.still = still;
      const e = ease(k);
      this.rot = [this.from[0] + (this.to[0] - this.from[0]) * e + sway, this.from[1] + (this.to[1] - this.from[1]) * e];
      this.draw();
      this.dirty = false;
      if (k >= 1 && !this.arrived) { this.arrived = true; this.onArrive?.(this.selected); }
    };
    this.raf = requestAnimationFrame(tick);
  }

  /** She has hold of it: where it is now, it stops. */
  grab(now: number): void {
    this.hand = "held"; this.spin.hold(); this.spin.note(now, this.rot); this.still = false; this.dirty = true;
  }
  /** Moved by so many of the canvas's own pixels. */
  drag(dx: number, dy: number, now: number): void {
    if (this.hand !== "held") this.grab(now);
    this.selected = "";
    this.rot = dragged(this.rot, dx, dy, this.size / 2 - 2);
    this.spin.note(now, this.rot); this.dirty = true;
  }
  /** Let go: it turns on by itself, and settles. */
  letGo(now: number): void { if (this.hand === "held") { this.spin.release(now); this.hand = "free"; this.stepped = now; } }
  /** Is it in her hand, or still turning after it? A touch then stops it, and is not a choice of country. */
  get spinning(): boolean { return this.hand !== null; }

  private byHand(now: number): void {
    if (this.hand === "free") {
      this.rot = this.spin.step(this.rot, Math.min(0.05, Math.max(0, (now - this.stepped) / 1000)));
      this.stepped = now; this.dirty = true;
      if (!this.spin.turning) { const cc = this.nearest(); if (cc) { this.hand = null; this.onSettle?.(cc); } return; }
    }
    if (this.dirty) { this.draw(); this.dirty = false; }
  }
  /** The country of the room's nearest the middle of the view, as flyTo would show it. */
  private nearest(): string | null {
    const at: Turn = [-this.rot[0], -this.rot[1]]; let best: string | null = null, d = Infinity;
    for (const c of this.countries) { const x = geoDistance([c.place.at[0], c.place.at[1] * 0.85], at); if (x < d) { d = x; best = c.cc; } }
    return best;
  }

  stop(): void { cancelAnimationFrame(this.raf); this.raf = 0; }

  /** The country under a point on the canvas (CSS pixels), if it is one of the room's: its pin first, then its land. */
  hit(x: number, y: number): string | null {
    for (const p of this.placed) if (x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h + p.stick) return p.cc;
    const at = this.proj.invert?.([x, y]);
    if (!at) return null;
    for (const c of this.countries) {
      const f = this.byId.get(c.place.id);
      if (f && geoContains(f, at)) return c.cc;
    }
    return null;
  }

  /** The pins drawn last frame, for hit(). */
  private placed: { cc: string; x: number; y: number; w: number; h: number; stick: number }[] = [];

  private draw(): void {
    const { ctx, size } = this;
    this.proj.rotate([this.rot[0], this.rot[1], 0]);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const r = size / 2 - 2;
    const g = ctx.createRadialGradient(size * 0.38, size * 0.34, r * 0.1, size / 2, size / 2, r);
    g.addColorStop(0, PAL.ocean[0]); g.addColorStop(1, PAL.ocean[1]);
    ctx.beginPath(); this.path({ type: "Sphere" }); ctx.fillStyle = g; ctx.fill();
    ctx.beginPath(); this.path(GRID); ctx.strokeStyle = PAL.grid; ctx.lineWidth = 1; ctx.stroke();

    // Every other country: one fill, one stroke.
    ctx.beginPath();
    for (const f of ALL) if (!this.ours.has(String(f.id))) this.path(f);
    ctx.fillStyle = PAL.land; ctx.fill();
    ctx.strokeStyle = PAL.border; ctx.lineWidth = 0.6; ctx.stroke();

    // The room's: each its own colour, the chosen one lit.
    for (const c of this.countries) {
      const f = this.byId.get(c.place.id);
      if (!f) continue;
      const sel = c.cc === this.selected;
      ctx.beginPath(); this.path(f);
      ctx.fillStyle = sel ? PAL.selected : c.place.color; ctx.fill();
      ctx.strokeStyle = sel ? PAL.selectedLine : PAL.border; ctx.lineWidth = sel ? 2.5 : 0.8; ctx.stroke();
    }
    this.drawPins();
  }

  /**
   * Flag pins. The chosen country's always, big; then the others nearest the middle first, each
   * only where it has room: Europe holds some twenty of the countries, and pins on top of pins
   * would be a heap of flags rather than a map. A country with no room for its pin is still
   * coloured, and its flag is in the strip below.
   */
  private drawPins(): void {
    const { ctx } = this;
    const center: [number, number] = [-this.rot[0], -this.rot[1]];
    const cands = this.countries.map((c) => {
      const d = geoDistance(c.place.at, center);
      const pt = d < Math.PI / 2 - 0.12 ? this.proj(c.place.at) : null;
      return { c, d, pt };
    }).filter((x) => x.pt);
    cands.sort((a, b) => (a.c.cc === this.selected ? -1 : b.c.cc === this.selected ? 1 : a.d - b.d));
    const boxes: { x: number; y: number; w: number; h: number }[] = [];
    const draw: { cc: string; x: number; y: number; w: number; h: number; base: [number, number]; s: number; sel: boolean }[] = [];
    for (const { c, d, pt } of cands) {
      const sel = c.cc === this.selected;
      const s = Math.max(0.45, Math.cos(d)) * (sel ? 1.5 : 0.9);
      const w = 34 * s, h = 25.5 * s;
      const [bx, by] = pt!;
      const box = { x: bx - w / 2 - 4 * s, y: by - (sel ? 44 : 28) * s - h - 4 * s, w: w + 8 * s, h: h + 8 * s };
      if (!sel && boxes.some((b) => box.x < b.x + b.w && box.x + box.w > b.x && box.y < b.y + b.h && box.y + box.h > b.y)) continue;
      boxes.push(box);
      draw.push({ cc: c.cc, x: box.x, y: box.y, w: box.w, h: box.h, base: [bx, by], s, sel });
    }
    this.placed = draw.map((p) => ({ cc: p.cc, x: p.x, y: p.y, w: p.w, h: p.h, stick: p.base[1] - (p.y + p.h) }));
    // Back to front, so the chosen one is on top.
    for (const p of draw.reverse()) {
      const { s } = p;
      const w = p.w - 8 * s, h = p.h - 8 * s, x = p.x + 4 * s, y = p.y + 4 * s;
      ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 2 * s;
      ctx.beginPath(); ctx.moveTo(p.base[0], p.base[1]); ctx.lineTo(p.base[0], y + h); ctx.stroke();
      ctx.fillStyle = "rgba(0,0,0,.35)";
      ctx.beginPath(); ctx.ellipse(p.base[0], p.base[1], 5 * s, 2.2 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.roundRect(x - 3 * s, y - 3 * s, w + 6 * s, h + 6 * s, 5 * s); ctx.fill();
      const img = this.flags.get(p.cc);
      if (img) {
        ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, 3 * s); ctx.clip(); ctx.drawImage(img, x, y, w, h); ctx.restore();
      }
      if (p.sel) { ctx.strokeStyle = PAL.selectedLine; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(x - 6 * s, y - 6 * s, w + 12 * s, h + 12 * s, 8 * s); ctx.stroke(); }
    }
  }
}
