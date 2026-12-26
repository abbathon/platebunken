/**
 * The globe she explores: every country, near and far, by day and by night (kloden.ts has the room,
 * klodeGeo.ts the sums). The music room keeps its own (verdenGlobe.ts), which draws forty pins.
 *
 * Canvas 2D, as there: no WebGL, no filters, no shadows. One canvas, at most 30 frames a second on its
 * own and every frame under her finger, and at rest nothing is drawn at all. A frame is each country in
 * view once, in one path for each of five tones; what lies behind the globe, or outside the lens when it
 * is near, is left out before it costs anything. The night is one small picture drawn large. The
 * detailed map (756 kB) is fetched the first time she comes near, and read a few countries at a time.
 */
import { geoDistance, geoGraticule, geoInterpolate, geoOrthographic, geoPath } from "d3-geo";
import { neighbors } from "topojson-client";
import world from "world-atlas/countries-110m.json";
import nearMapUrl from "world-atlas/countries-50m.json?url";
import { MAX_ZOOM, bearing, landAt, nearTo, partOf, readTap, REACH_PX, shapeOf, shapesOf, sunOver, SURE_PX, turned, withoutParts, type LonLat, type Shape } from "./klodeGeo.ts";
import { MAX_TILT, STOP_SPEED, Spin, TAP_PX, dragged } from "./globeSpin.ts";
import { AREAS, LAND, landKey } from "./verdenLand.ts";

const RAD = Math.PI / 180, FRAME_MS = 32;
/** From here on the detailed map is drawn, once it has come. */
const NEAR = 1.9;
const OCEAN = ["#3b8ce0", "#0b2a66"] as const;
/** Five greens, so that no two neighbours are one country to her eye, and nothing gold: gold is for what is hers. A place whose colour is another country's than the map says is so for Norway (AREAS). */
const TONES = ["#4e9a7c", "#76b787", "#a3c78b", "#559f9f", "#8cbcab"] as const;
/** Dots across the picture of the dusk. */
const SHADE = 72;
const LINE = "rgba(9,28,52,.6)", CHOSEN = "#ffe066";
/** Oslo, in the line and on the globe. */
export const OSLO: LonLat = [10.74, 59.91];

export interface Mark { key: string; color: string; /** Its name, on a small sign over it. */ name?: string }
/** What is drawn on top of the globe itself. Set by the room, as a whole or in part; each change draws once. */
export interface Scene {
  /** The one that is chosen: lit, with its flag on a pin where it has one. */
  chosen: { key: string; at?: LonLat; flag?: string; quiet?: true } | null;
  /** Countries that glow softly, whatever the reason is (the room says it in words). */
  glow: ReadonlySet<string>;
  marks: readonly Mark[];
  /** From Oslo to a capital, along the ground. */
  line: LonLat | null;
  /** The way she has gone, from place to place (naboveien.ts). */
  route: readonly LonLat[];
  /** On the rim, towards a place. */
  arrow: LonLat | null;
  /** Where the sun stands overhead; null: day everywhere (the game, where a dark country is not a clue). */
  sun: LonLat | null;
}
const EMPTY: Scene = { chosen: null, glow: new Set(), marks: [], line: null, route: [], arrow: null, sun: null };

/** An area with a name of its own inside another country's shape (AREAS): its own piece of either map, or only its ring. */
interface Part { key: string; inside: string; of: string; ring: LonLat[]; far: Shape | null; near: Shape | null; round: Shape; /** In another part of the world than the country it belongs to: Fransk Guyana. */ away: boolean }

interface Look { lon: number; lat: number; zoom: number }
interface Flight { from: Look; to: Look; t0: number; ms: number; dip: number; done?: () => void }
interface Trip { way: (k: number) => [number, number]; t0: number; ms: number; zoom: number; done?: () => void }

const FAR = [...shapesOf(world)];
/** A tone for each, never its neighbour's. */
const TONE = (() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gs = (world as any).objects.countries.geometries as { id?: string; properties: { name: string } }[], ns = neighbors(gs as never), out = new Map<string, number>();
  gs.forEach((g, i) => { const taken = new Set(ns[i]!.map((j) => out.get(landKey(gs[j]!)))); let t = i % TONES.length; for (let k = 0; k < TONES.length && taken.has(t); k++) t = (t + 1) % TONES.length; out.set(landKey(g), t); });
  return out;
})();
/** Two shapes the map draws by themselves and Norway counts with their country: one colour with it. */
const WITH: Readonly<Record<string, string>> = { Somaliland: "706", "N. Cyprus": "196" };
const toneOf = (key: string) => TONE.get(WITH[key] ?? key) ?? [...key].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length;

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** How far north the middle can be: from afar as in the music room, near the ground all the way to Svalbard. */
const tilt = (zoom: number) => MAX_TILT + 22 * Math.min(1, Math.max(0, zoom - 1));
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The detailed map, once for the page's life. */
let nearShapes: Shape[] | null = null, asked = false;
const waiting = new Set<() => void>();
async function loadNear(): Promise<void> {
  if (asked) return;
  asked = true;
  try {
    const r = await fetch(nearMapUrl);
    const topo: unknown = await r.json();
    const all: Shape[] = [], more = shapesOf(topo);
    // Six milliseconds at a time: a globe she is turning does not stop for it.
    for (;;) {
      const until = performance.now() + 6; let one = more.next();
      while (!one.done) { all.push(one.value); if (performance.now() > until) break; one = more.next(); }
      if (one.done) break;
      await new Promise((ok) => setTimeout(ok, 8));
    }
    nearShapes = all;
    for (const f of waiting) f();
  } catch { asked = false; /* the coarse map goes on; she can come near again */ }
}

export class Klode {
  readonly canvas = document.createElement("canvas");
  readonly #ctx: CanvasRenderingContext2D;
  readonly #size: number;
  readonly #dpr: number;
  readonly #proj = geoOrthographic().precision(0);
  readonly #path = geoPath(this.#proj);
  readonly #flags = new Map<string, HTMLCanvasElement | null>();
  readonly #parts: Part[];
  #grid = geoGraticule().step([30, 30]).precision(6)();
  #look: Look = { lon: -OSLO[0], lat: -50, zoom: 1 };
  #scene: Scene = EMPTY;
  #flight: Flight | null = null;
  #trip: Trip | null = null;
  #hand: "held" | "free" | null = null;
  #spin = new Spin();
  #stepped = 0;
  #raf = 0;
  #last = 0;
  #dirty = true;
  /** How much of the line is drawn, 0..1: it grows once, after the globe has arrived. */
  #grown = 1;
  #growFrom = 0;
  /** The dusk, dot by dot: one colour, and only how much of it changes. */
  readonly #dusk: CanvasRenderingContext2D;
  readonly #shade: ImageData;
  /** Capitals, for the lights at night. */
  lights: readonly LonLat[] = [];
  /** Those where it is night now. */
  #lit: readonly LonLat[] = [];

  /** A tap: what it means, and how it was made. "zoom": unclear, and the globe can still come nearer. */
  onTap?: (hit: { hit: string } | "zoom" | null, at: LonLat | null) => void;
  /** It has slowed after a spin by hand. */
  onSettle?: () => void;
  /** How far the plane has come, 0..1. */
  onTrip?: (k: number) => void;
  /** The detailed map has come. */
  onNear?: () => void;
  /** She took hold of it, or came nearer by hand. */
  onHand?: () => void;

  constructor(size: number) {
    this.#size = size;
    this.#dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    const c = this.canvas;
    c.className = "kl-globe__canvas"; c.tabIndex = -1; c.setAttribute("role", "img");
    c.width = c.height = Math.round(size * this.#dpr);
    c.style.width = c.style.height = `${size}px`;
    this.#ctx = c.getContext("2d")!;
    this.#proj.translate([size / 2, size / 2]);
    const dusk = document.createElement("canvas");
    dusk.width = dusk.height = SHADE;
    this.#dusk = dusk.getContext("2d")!;
    this.#shade = this.#dusk.createImageData(SHADE, SHADE);
    for (let i = 0; i < this.#shade.data.length; i += 4) this.#shade.data.set([5, 8, 38, 0], i);
    const piece = (from: readonly Shape[], a: { key: string; inside: string; ring: LonLat[] }): Shape | null => { const p = from.find((s) => s.key === a.inside), g = p && partOf(p, a.ring); return g ? shapeOf(a.key, g) : null; };
    this.#parts = AREAS.map((x) => { const a = { key: x.land.id, inside: x.inside, of: x.of, ring: turned(x.ring) }; return { ...a, far: piece(FAR, a), near: null, round: shapeOf(a.key, { type: "Polygon", coordinates: [a.ring] }), away: LAND.find((l) => l.id === x.of)?.continent !== x.land.continent }; });
    const nearer = () => { for (const p of this.#parts) p.near = piece(nearShapes!, p); this.#dirty = true; this.onNear?.(); };
    if (nearShapes) nearer(); else waiting.add(nearer);
    this.#listen();
  }

  // ── what is where ──
  get zoom(): number { return this.#look.zoom; }
  /** Where the zoom is going. */
  get zoomTo(): number { return this.#flight?.to.zoom ?? this.#look.zoom; }
  /** The country at a place on the ground. */
  under(at: LonLat): string | null { return landAt(this.shapes, at, this.#parts); }
  /** Is it in view, and not at the very edge? Of where the globe is going, if it is on its way. */
  sees(at: LonLat): boolean { const l = this.#flight?.to ?? this.#look; return geoDistance(at, [-l.lon, -l.lat]) < Math.asin(Math.min(1, 1 / l.zoom)) * 0.92; }
  /** What lies in the middle. */
  get middle(): LonLat { return [((-this.#look.lon + 540) % 360 + 360) % 360 - 180, -this.#look.lat]; }
  /** The shapes as they are drawn now: the detailed map when she is near and it has come. */
  get shapes(): readonly Shape[] { return this.#look.zoom >= NEAR && nearShapes ? nearShapes : FAR; }
  /** A country's shape on either map; the small islands are only on the detailed one. */
  shape(key: string): Shape | null {
    const own = FAR.find((s) => s.key === key) ?? nearShapes?.find((s) => s.key === key);
    if (own) return own;
    const p = this.#parts.find((x) => x.key === key);
    return p ? p.near ?? p.far ?? p.round : null;
  }
  /** Its best outline, for a drawing beside the globe: the detailed one when it is here. */
  outline(key: string): Shape | null { return nearShapes?.find((s) => s.key === key) ?? this.shape(key); }
  /** Where the arrow keys can go: what is drawn now, and the areas that have a name of their own. */
  get places(): Shape[] { const now = this.shapes, near = now !== FAR; return [...now, ...this.#parts.flatMap((p) => { const s = near ? p.near ?? p.far : p.far; return s && !now.some((x) => x.key === p.key) ? [s] : []; })]; }
  /** The shape distances are measured to: without the pieces that are something else to her. */
  mainland(key: string): Shape["geo"] | null { const s = this.shape(key); return s ? withoutParts(s, this.#parts.filter((p) => p.inside === key && p.key !== key).map((p) => p.ring)) : null; }
  get radius(): number { return this.#size / 2 - 2; }
  /** Moving by itself: a tap now lands on something else than she aimed at. */
  get flying(): boolean { return !!this.#flight || !!this.#trip; }
  get spinning(): boolean { return this.#hand !== null; }

  // ── what the room says ──
  show(s: Partial<Scene>): void {
    const was = this.#scene.line;
    this.#scene = { ...this.#scene, ...s };
    const sun = s.sun;
    if (sun) this.#lit = this.lights.filter((c) => sunOver(c, sun).height < -7);
    if (s.line !== undefined && s.line?.join() !== was?.join()) { this.#grown = s.line && !still() ? 0 : 1; this.#growFrom = 0; }
    this.#dirty = true;
  }
  /** Turn to a place, and as near as `zoom`. */
  flyTo(at: LonLat, zoom: number, ms = 1200, done?: () => void): void {
    if (zoom >= NEAR) void loadNear();
    const from = { ...this.#look };
    // From afar the pole never fills the view, as in the music room; near, the place itself is in the middle.
    const lift = 0.85 + 0.15 * Math.min(1, Math.max(0, zoom - 1)), to: Look = { lon: -at[0], lat: Math.max(-tilt(zoom), Math.min(tilt(zoom), -at[1] * lift)), zoom };
    to.lon = from.lon + ((((to.lon - from.lon + 540) % 360) + 360) % 360) - 180;
    const way = geoDistance([-from.lon, -from.lat], [-to.lon, -to.lat]), near = Math.min(from.zoom, to.zoom);
    this.#hand = null; this.#land();
    const full = still() ? 1 : ms * Math.max(0.4, Math.min(1, way / 1.6 + Math.abs(Math.log(to.zoom / from.zoom)) / 2.4));
    // Near and far away: up a little on the way there, or the ground is a blur.
    this.#flight = { from, to, t0: performance.now(), ms: full, dip: Math.max(1, Math.min(near, near * way * 1.1)), done };
    this.#dirty = true;
  }
  /** A journey that is broken off has still been made: the line is there, and the kilometres. */
  #land(): void { if (!this.#trip) return; this.#trip = null; this.#grown = 1; this.onTrip?.(1); }
  /** The plane from Oslo: the globe follows it all the way. */
  travel(to: LonLat, ms: number, done?: () => void): void {
    this.#flight = null; this.#hand = null; this.#growFrom = 0; this.#grown = 1;
    this.#trip = { way: geoInterpolate(OSLO, to), t0: performance.now(), ms: still() ? 1 : ms, zoom: 1.25, done };
    this.#dirty = true;
  }
  /** Whatever was on its way is over: she has gone to another part of the room. */
  rest(): void { this.#land(); this.#flight = null; this.#hand = null; }
  setLook(at: LonLat, zoom = 1): void { this.flyTo(at, zoom, 1); if (this.#flight) this.#flight.ms = 1; }
  /** Nearer or farther, about a point on the ground, or the middle. */
  zoomBy(k: number, at: LonLat = this.middle): void {
    const to = Math.min(MAX_ZOOM, Math.max(1, (this.#flight?.to.zoom ?? this.#look.zoom) * k));
    if (Math.abs(to - this.#look.zoom) > 0.01) this.flyTo(at, to, 700);
  }
  /** The flag, drawn once into a small picture. */
  #flag(url: string): HTMLCanvasElement | null {
    const have = this.#flags.get(url);
    if (have !== undefined) return have;
    this.#flags.set(url, null);
    const img = new Image();
    img.onload = () => { const b = document.createElement("canvas"); b.width = 96; b.height = 72; b.getContext("2d")!.drawImage(img, 0, 0, 96, 72); this.#flags.set(url, b); this.#dirty = true; };
    img.src = url;
    return null;
  }

  // ── time ──
  start(): void {
    cancelAnimationFrame(this.#raf);
    this.#dirty = true;
    const tick = (now: number) => {
      this.#raf = requestAnimationFrame(tick);
      if (!this.#hand && now - this.#last < FRAME_MS) return;
      this.#last = now;
      this.#step(now);
      if (!this.#dirty) return;
      this.#dirty = false;
      this.#draw();
    };
    this.#raf = requestAnimationFrame(tick);
  }
  stop(): void { cancelAnimationFrame(this.#raf); this.#raf = 0; }

  #step(now: number): void {
    const L = this.#look;
    if (this.#trip) {
      const t = this.#trip, k = Math.min(1, (now - t.t0) / t.ms), e = ease(k), p = t.way(e);
      L.lon += ((((-p[0] - L.lon + 540) % 360) + 360) % 360) - 180; L.lat = -p[1] * 0.9; L.zoom = t.zoom; this.#grown = e; this.#dirty = true; this.onTrip?.(e);
      if (k >= 1) { this.#trip = null; t.done?.(); }
      return;
    }
    if (this.#flight) {
      const f = this.#flight, k = Math.min(1, (now - f.t0) / f.ms), e = ease(k);
      L.lon = f.from.lon + (f.to.lon - f.from.lon) * e; L.lat = f.from.lat + (f.to.lat - f.from.lat) * e;
      L.zoom = Math.max(1, Math.exp(Math.log(f.from.zoom) + Math.log(f.to.zoom / f.from.zoom) * e) / (1 + (f.dip - 1) * Math.sin(Math.PI * e)));
      this.#dirty = true;
      if (k >= 1) { this.#flight = null; L.zoom = f.to.zoom; f.done?.(); }
      return;
    }
    if (this.#hand === "free") {
      [L.lon, L.lat] = this.#spin.step([L.lon, L.lat], Math.min(0.05, Math.max(0, (now - this.#stepped) / 1000)), tilt(L.zoom));
      this.#stepped = now; this.#dirty = true;
      if (!this.#spin.turning) { this.#hand = null; this.onSettle?.(); }
      return;
    }
    if (this.#grown < 1 && this.#scene.line && !this.#hand) {
      this.#growFrom ||= now;
      this.#grown = Math.min(1, (now - this.#growFrom) / 1100); this.#dirty = true;
    }
  }

  // ── her hand ──
  #turnBy(dx: number, dy: number): void {
    const L = this.#look;
    [L.lon, L.lat] = dragged([L.lon, L.lat], dx, dy, this.radius * L.zoom, tilt(L.zoom));
    this.#dirty = true;
  }
  #grab(t: number): void { this.#hand = "held"; this.#flight = null; this.#land(); this.#spin.hold(); this.#spin.note(t, [this.#look.lon, this.#look.lat]); this.onHand?.(); }
  #letGo(t: number): void { if (this.#hand === "held") { this.#spin.slow = STOP_SPEED / this.#look.zoom; this.#spin.release(t); this.#hand = "free"; this.#stepped = t; } }
  /** Between two fingers: the ground under them stays under them. */
  #nearerBy(k: number): void {
    const L = this.#look, z = Math.min(MAX_ZOOM, Math.max(1, L.zoom * k));
    if (z >= NEAR) void loadNear();
    L.zoom = z; L.lat = Math.max(-tilt(z), Math.min(tilt(z), L.lat)); this.#dirty = true;
  }

  /** One finger or the button held turns it, two come nearer; the trackpad's two turn it, and spread it is nearer too. As in verden.ts, a touch on a turning globe only stops it. */
  #listen(): void {
    const el = this.canvas, on = new Map<number, { x: number; y: number }>();
    let far = 0, spun = false, idle = 0, apart = 0;
    const scale = () => this.#size / el.getBoundingClientRect().width;
    const gap = () => { const [a, b] = [...on.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
    el.addEventListener("pointerdown", (e) => {
      if ((e.pointerType === "mouse" && e.button !== 0) || on.size >= 2) return;
      on.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { el.setPointerCapture(e.pointerId); } catch { /* the finger has left already */ }
      if (on.size === 2) { apart = gap(); spun = true; this.#grab(e.timeStamp); return; }
      far = 0; spun = this.spinning;
      if (spun) this.#grab(e.timeStamp);
    });
    el.addEventListener("pointermove", (e) => {
      const p = on.get(e.pointerId);
      if (!p) return;
      const k = scale(), dx = (e.clientX - p.x) * k, dy = (e.clientY - p.y) * k;
      far += Math.hypot(dx, dy); p.x = e.clientX; p.y = e.clientY;
      if (!spun && far < TAP_PX) return;
      if (!spun) { spun = true; el.classList.add("is-held"); this.#grab(e.timeStamp); }
      // Two fingers: each moves it half, and what is between them is how near.
      this.#turnBy(dx / on.size, dy / on.size);
      if (on.size === 2) { const now = gap(); if (apart > 20 && now > 20) this.#nearerBy(now / apart); apart = now; }
      else this.#spin.note(e.timeStamp, [this.#look.lon, this.#look.lat]);
    });
    const up = (e: PointerEvent) => {
      if (!on.delete(e.pointerId)) return;
      if (on.size) { apart = 0; this.#spin.hold(); this.#spin.note(e.timeStamp, [this.#look.lon, this.#look.lat]); return; }
      el.classList.remove("is-held");
      if (spun) this.#letGo(e.timeStamp);
    };
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", (e) => {
      e.preventDefault();
      if (on.size) return;
      if (e.ctrlKey) { this.#flight = null; this.onHand?.(); this.#nearerBy(Math.exp(-e.deltaY * 0.012)); return; } // spread on the trackpad
      const k = scale();
      if (this.#hand !== "held") this.#grab(e.timeStamp);
      this.#turnBy(-e.deltaX * k, -e.deltaY * k); this.#spin.note(e.timeStamp, [this.#look.lon, this.#look.lat]);
      clearTimeout(idle); idle = window.setTimeout(() => this.#letGo(performance.now()), 90);
    }, { passive: false });
    el.addEventListener("click", (e) => {
      if (spun) { spun = false; return; } // the click that ends a spin is not a choice
      const r = el.getBoundingClientRect(), k = this.#size / r.width;
      this.#tap([(e.clientX - r.left) * k, (e.clientY - r.top) * k], (e as PointerEvent).pointerType);
    });
  }
  #tap(xy: [number, number], by: string): void {
    this.#aim();
    const c = this.#scene.chosen, pin = this.#pin;
    if (c && pin && xy[0] >= pin.x && xy[0] <= pin.x + pin.w && xy[1] >= pin.y && xy[1] <= pin.y + pin.h) { this.onTap?.({ hit: c.key }, c.at ?? null); return; }
    const inside = Math.hypot(xy[0] - this.#size / 2, xy[1] - this.#size / 2) <= this.radius;
    const at = inside ? (this.#proj.invert!(xy) as LonLat | null) : null;
    if (!at) return;
    const mid = this.middle, shapes = this.shapes, key = landAt(shapes, at, this.#parts);
    const project = (p: LonLat) => (geoDistance(p, mid) < Math.PI / 2 - 0.01 ? (this.#proj(p) as [number, number]) : null);
    const near = nearTo(shapes, at, xy, REACH_PX, project, 1 / (this.radius * this.#look.zoom));
    // An area is part of the shape it is drawn in: that shape's border is not another country's.
    const own = this.#parts.find((p) => p.key === key)?.inside;
    this.onTap?.(readTap(key, near.filter((n) => n.key !== own), SURE_PX[by === "touch" || by === "pen" ? by : "mouse"], this.#look.zoom < MAX_ZOOM - 0.1), at);
  }

  // ── drawing ──
  #aim(): number {
    const L = this.#look, clip = L.zoom <= 1.001 ? 90 : Math.min(90, Math.asin(Math.min(1, 1.012 / L.zoom)) / RAD + 0.4);
    this.#proj.scale(this.radius * L.zoom).rotate([L.lon, L.lat, 0]).clipAngle(clip);
    return clip * RAD;
  }
  #trace(g: GeoJSON.GeometryObject | readonly GeoJSON.GeometryObject[]): Path2D {
    const p = new Path2D();
    this.#path.context(p as unknown as CanvasRenderingContext2D);
    for (const x of Array.isArray(g) ? g : [g as GeoJSON.GeometryObject]) this.#path(x);
    return p;
  }
  #pin: { x: number; y: number; w: number; h: number } | null = null;

  #draw(): void {
    const ctx = this.#ctx, size = this.#size, r = this.radius, z = this.#look.zoom, S = this.#scene, reach = this.#aim(), mid = this.middle;
    const seen = (p: LonLat) => geoDistance(p, mid) < reach - 0.004;
    ctx.setTransform(this.#dpr, 0, 0, this.#dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    const sea = ctx.createRadialGradient(size * 0.38, size * 0.34, r * 0.1, size / 2, size / 2, r);
    sea.addColorStop(0, OCEAN[0]); sea.addColorStop(1, OCEAN[1]);
    ctx.beginPath(); ctx.arc(size / 2, size / 2, r, 0, 7); ctx.fillStyle = sea; ctx.fill();
    if (z < 3) { ctx.strokeStyle = "rgba(255,255,255,.08)"; ctx.lineWidth = 1; ctx.stroke(this.#trace(this.#grid)); }

    const near = this.shapes !== FAR, shapes = this.shapes.filter((s) => geoDistance(s.mid, mid) < s.r + reach), by = new Map(shapes.map((s) => [s.key, s]));
    const tones: Shape[][] = TONES.map(() => []);
    for (const s of shapes) (TONE.has(s.key) || near ? tones[toneOf(s.key)]! : tones[0]!).push(s);
    ctx.lineJoin = "round"; ctx.strokeStyle = LINE; ctx.lineWidth = z > 3 ? 1.1 : 0.8;
    tones.forEach((list, t) => { if (!list.length) return; const p = this.#trace(list.map((s) => s.geo)); ctx.fillStyle = TONES[t]!; ctx.fill(p); ctx.stroke(p); });
    // The map draws who is in control. Norway says whose it is, and that is its colour here (AREAS, `of`).
    const parts = this.#parts.filter((a) => by.has(a.inside)), others = parts.filter((a) => a.of !== a.inside);
    for (const a of others) this.#area(a, by.get(a.inside)!, near, TONES[toneOf(a.of)]!, LINE, 0.8);

    for (const k of S.glow) {
      const s = by.get(k), geo = [...(s ? [this.#ground(s, near)] : []), ...parts.filter((a) => a.key === k || (a.of === k && a.of !== a.inside)).flatMap((a) => (near ? a.near : a.far)?.geo ?? [])];
      if (!geo.length) continue;
      const p = this.#trace(geo);
      ctx.strokeStyle = "rgba(255,206,110,.3)"; ctx.lineWidth = 7; ctx.stroke(p);
      ctx.fillStyle = "rgba(255,203,97,.72)"; ctx.fill(p); ctx.strokeStyle = "rgba(255,238,190,.9)"; ctx.lineWidth = 1; ctx.stroke(p);
    }
    for (const a of others) if (S.glow.has(a.inside) && !S.glow.has(a.of) && !(near ? a.near : a.far)) this.#area(a, by.get(a.inside)!, near, TONES[toneOf(a.of)]!, LINE, 0.8);
    if (S.sun) this.#night(S.sun, seen);
    for (const m of S.marks) { this.#light(m.key, by, parts, near, m.color, 1.6); }

    const c = S.chosen;
    if (c) this.#light(c.key, by, parts, near, c.quiet ? "rgba(255,255,255,.55)" : CHOSEN, c.quiet ? 3.4 : 2.4);
    // A country smaller than a dot has a ring around it: it can be seen, and it can be tapped.
    ctx.lineWidth = 2;
    for (const s of shapes) {
      const lit = c?.key === s.key;
      if ((z < 2.4 && !lit) || Math.sin(s.span) * r * z > 6 || !seen(s.at)) continue;
      const [x, y] = this.#proj(s.at)!;
      ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.strokeStyle = lit ? "#fff" : S.route.length ? "rgba(255,255,255,.3)" : "rgba(255,255,255,.65)"; ctx.stroke(); // faint beside the stops of a journey
      if (lit) { ctx.fillStyle = "rgba(255,224,102,.85)"; ctx.fill(); }
    }
    if (S.line) this.#way(S.line, seen);
    if (S.route.length) this.#route(S.route, seen);
    this.#pin = null;
    if (c && c.at && c.flag && seen(c.at)) this.#drawPin(this.#proj(c.at)!, this.#flag(c.flag));
    this.#signs.length = 0;
    for (const m of [...S.marks].reverse()) if (m.name) { const at = this.shape(m.key)?.at; if (at && seen(at)) this.#sign(this.#proj(at)!, m.name, Math.sin(Math.min(1.5, this.shape(m.key)!.span)) * r * z); }
    if (S.arrow && geoDistance(S.arrow, mid) > reach * 0.45) this.#pointTo(S.arrow, mid);
  }

  /** What glows of a country: not the pieces the map gives it and Norway does not, nor those in another part of the world. */
  #ground(s: Shape, near: boolean): Shape["geo"] {
    const kept = near ? this.#grounds.near : this.#grounds.far; let g = kept.get(s.key);
    if (!g) kept.set(s.key, (g = withoutParts(s, this.#parts.filter((a) => a.inside === s.key && a.key !== s.key && (a.of !== a.inside || a.away)).map((a) => a.ring))));
    return g;
  }
  readonly #grounds = { far: new Map<string, Shape["geo"]>(), near: new Map<string, Shape["geo"]>() };
  /** One country lit, with what is its own though the map has it elsewhere, and without what the map gives it. */
  #light(key: string, by: Map<string, Shape>, parts: readonly Part[], near: boolean, fill: string, width: number): void {
    const ctx = this.#ctx, s = by.get(key);
    if (s) { const p = this.#trace(s.geo); ctx.fillStyle = fill; ctx.fill(p); ctx.strokeStyle = "#fff"; ctx.lineWidth = width; ctx.stroke(p); }
    for (const a of parts) {
      if (a.of === a.inside && a.key !== key) continue;
      if (a.key === key || a.of === key) this.#area(a, by.get(a.inside)!, near, fill, "#fff", width);
      else if (a.inside === key) this.#area(a, by.get(a.inside)!, near, TONES[toneOf(a.of)]!, LINE, 0.8);
    }
  }
  /** An area: its own piece of the map, or the part of the country's shape that is inside its ring. */
  #area(a: Part, parent: Shape, near: boolean, fill: string, line: string, width: number): void {
    const ctx = this.#ctx, own = near ? a.near : a.far;
    ctx.fillStyle = fill; ctx.strokeStyle = line; ctx.lineWidth = width;
    if (own) { const p = this.#trace(own.geo); ctx.fill(p); ctx.stroke(p); return; }
    ctx.save(); ctx.clip(this.#trace(parent.geo));
    const p = this.#trace(a.round.geo);
    ctx.fill(p); ctx.stroke(p); ctx.restore();
  }

  /**
   * The side the sun does not see, and a small light at each capital there. The dusk is a picture of
   * 72 × 72 dots, each the height of the sun over that place, drawn once over the globe as large as it
   * is: soft as dusk is, and a hundredth of what shading each pixel would cost.
   */
  #night(sun: LonLat, seen: (p: LonLat) => boolean): void {
    const ctx = this.#ctx, n = SHADE, z = this.#look.zoom, [lon, lat] = this.middle, d = (sun[0] - lon) * RAD, p = lat * RAD, q = sun[1] * RAD;
    // The sun as seen from here: to the right, up, and towards us.
    const sx = Math.cos(q) * Math.sin(d), sy = Math.cos(p) * Math.sin(q) - Math.sin(p) * Math.cos(q) * Math.cos(d), sz = Math.sin(p) * Math.sin(q) + Math.cos(p) * Math.cos(q) * Math.cos(d);
    const px = this.#shade.data, wide = this.#size / this.radius / z; let most = 0;
    for (let j = 0, i = 3; j < n; j++) for (let k = 0; k < n; k++, i += 4) {
      let x = ((k + 0.5) / n - 0.5) * wide, y = (0.5 - (j + 0.5) / n) * wide;
      const r = Math.hypot(x, y); if (r > 1) { x /= r; y /= r; }
      const t = Math.min(1, Math.max(0, (0.01 - (x * sx + y * sy + Math.sqrt(Math.max(0, 1 - x * x - y * y)) * sz)) / 0.27));
      px[i] = 150 * t * t * (3 - 2 * t); if (t > most) most = t;
    }
    if (!most) return; // day in all she sees
    this.#dusk.putImageData(this.#shade, 0, 0);
    ctx.drawImage(this.#dusk.canvas, 0, 0, this.#size, this.#size);
    ctx.fillStyle = "#ffdf9a";
    for (const c of this.#lit) {
      if (!seen(c)) continue;
      const [x, y] = this.#proj(c)!;
      ctx.fillRect(x - 1.1, y - 1.1, 2.2, 2.2);
    }
  }

  /** From Oslo along the ground, as far as it has grown, and the plane at its end while it grows. */
  #way(to: LonLat, seen: (p: LonLat) => boolean): void {
    const ctx = this.#ctx, way = geoInterpolate(OSLO, to), n = 60, end = this.#grown;
    const trace = () => { ctx.beginPath(); let pen = false; for (let i = 0; i <= n * end + 0.999; i++) { const p = way(Math.min(end, i / n)); if (!seen(p)) { pen = false; continue; } const [x, y] = this.#proj(p)!; if (pen) ctx.lineTo(x, y); else ctx.moveTo(x, y); pen = true; } };
    ctx.lineCap = "round";
    trace(); ctx.strokeStyle = "rgba(7,11,34,.55)"; ctx.lineWidth = 7; ctx.stroke();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.setLineDash([2, 8]); ctx.stroke(); ctx.setLineDash([]);
    const dot = (p: LonLat, fill: string) => { if (!seen(p)) return; const [x, y] = this.#proj(p)!; ctx.beginPath(); ctx.arc(x, y, 5.5, 0, 7); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = "#07102c"; ctx.lineWidth = 2; ctx.stroke(); };
    dot(OSLO, "#ff5a6e");
    if (end >= 1) { dot(to, "#fff"); return; }
    const p = way(end), q = way(Math.min(1, end + 0.01));
    if (!seen(p) || !seen(q)) return;
    const [x, y] = this.#proj(p)!, [u, v] = this.#proj(q)!;
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(v - y, u - x)); ctx.fillStyle = "#fff"; ctx.strokeStyle = "#07102c"; ctx.lineWidth = 2; ctx.stroke(PLANE); ctx.fill(PLANE); ctx.restore();
  }

  /** From one place to the next, along the ground, with a dot at each and a larger one where she is. */
  #route(places: readonly LonLat[], seen: (p: LonLat) => boolean): void {
    const ctx = this.#ctx; ctx.beginPath();
    places.slice(1).forEach((to, k) => { const way = geoInterpolate(places[k]!, to); let pen = false; for (let i = 0; i <= 16; i++) { const p = way(i / 16); if (!seen(p)) { pen = false; continue; } const [x, y] = this.#proj(p)!; if (pen) ctx.lineTo(x, y); else ctx.moveTo(x, y); pen = true; } });
    ctx.lineCap = ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(7,11,34,.7)"; ctx.lineWidth = 9; ctx.stroke(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 4; ctx.stroke();
    places.forEach((p, k) => { if (!seen(p)) return; const [x, y] = this.#proj(p)!, her = k === places.length - 1; ctx.beginPath(); ctx.arc(x, y, her ? 10 : 6, 0, 7); ctx.fillStyle = her ? "#ff5a6e" : "#fff"; ctx.fill(); ctx.strokeStyle = "#07102c"; ctx.lineWidth = 2.5; ctx.stroke(); });
  }

  #drawPin([x, y]: [number, number], flag: HTMLCanvasElement | null): void {
    const ctx = this.#ctx, w = 52, h = 39, top = y - 58 - h;
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, top + h); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 4.5, 0, 7); ctx.fillStyle = "#fff"; ctx.fill();
    ctx.beginPath(); ctx.roundRect(x - w / 2 - 5, top - 5, w + 10, h + 10, 8); ctx.fill();
    if (flag) { ctx.save(); ctx.beginPath(); ctx.roundRect(x - w / 2, top, w, h, 4); ctx.clip(); ctx.drawImage(flag, x - w / 2, top, w, h); ctx.restore(); }
    this.#pin = { x: x - w / 2 - 5, y: top - 5, w: w + 10, h: h + 10 };
  }

  /** The signs drawn already: two neighbours have theirs on different sides, and none covers another. The last mark is the first to get its sign. */
  readonly #signs: { x: number; y: number; w: number }[] = [];
  #sign([x, at]: [number, number], name: string, wide: number): void {
    const ctx = this.#ctx;
    ctx.font = "700 17px Lexend, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    // Whole inside the round glass, also for a country at its edge.
    const w = ctx.measureText(name).width + 22, c = this.#size / 2, edge = (this.radius - 6) ** 2;
    const place = (x: number, y: number) => { const room = Math.max(0, Math.sqrt(Math.max(0, edge - (Math.abs(y + 15 - c) + 15) ** 2)) - w / 2); return { x: Math.max(c - room, Math.min(c + room, x)), y, w }; };
    // Clear of a small country, so that it can be seen; on a large one it stands inside.
    const gap = wide < 34 ? Math.max(12, wide + 3) : 12;
    // Over the place, or under it, or beside it. Never farther off, for there it would stand on another country: then rather none.
    const s = [place(x, at - 30 - gap), place(x, at + gap + 2), place(x + w / 2 + gap + 4, at - 15), place(x - w / 2 - gap - 4, at - 15)].find((p) => this.#signs.every((o) => Math.abs(o.x - p.x) >= (o.w + p.w) / 2 + 4 || Math.abs(o.y - p.y) >= 33));
    if (!s) return;
    this.#signs.push(s);
    ctx.fillStyle = "rgba(7,11,34,.88)"; ctx.beginPath(); ctx.roundRect(s.x - w / 2, s.y, w, 30, 15); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.fillText(name, s.x, s.y + 15.5);
  }

  #pointTo(at: LonLat, mid: LonLat): void {
    const ctx = this.#ctx, c = this.#size / 2;
    ctx.save(); ctx.translate(c, c); ctx.rotate(bearing(mid, at) * RAD); ctx.translate(0, -this.radius + 44);
    ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(27, 8); ctx.lineTo(10, 8); ctx.lineTo(10, 32); ctx.lineTo(-10, 32); ctx.lineTo(-10, 8); ctx.lineTo(-27, 8); ctx.closePath();
    ctx.lineJoin = "round"; ctx.strokeStyle = "#07102c"; ctx.lineWidth = 9; ctx.stroke(); ctx.fillStyle = CHOSEN; ctx.fill(); ctx.restore();
  }
}
/** A small plane seen from above, its nose to the right. */
const PLANE = new Path2D("M15 0C15-2 12-2.6 9-2.6H4L-3-13H-6.500L-3.500-2.600H-9L-12-6.500H-14.500L-12.800 0L-14.500 6.500H-12L-9 2.600H-3.500L-6.500 13H-3L4 2.600H9C12 2.600 15 2 15 0Z");
