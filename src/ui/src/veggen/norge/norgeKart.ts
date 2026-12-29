/**
 * The map of Norway (norgeGeo.ts has the sums, norgeRom.ts the page beside it). One canvas in two fixed views, all
 * of Norway and the south, and nothing to drag: the shapes are drawn once as paths in kilometres, and a view only
 * moves and scales them. At rest nothing is drawn at all.
 *
 * The neighbouring countries are faint, or Norway would look like an island. Names stand only on what is chosen or
 * found: all fifteen at once would lie on top of each other around Oslofjorden.
 */
import { geoOrthographic, geoPath } from "d3-geo";
import { feature, mesh, neighbors } from "topojson-client";
import fylkerTopo from "./fylker.topo.json";
import vannTopo from "./vann.topo.json";
import { EARTH_KM, type LonLat, type Shape } from "../klodeGeo.ts";
import { BREDDE, HØYDE, INNFELT, MERKER, MERKE_B, fylkeFormer, iKm, merkePlass, påKartet, ramme, treff, utsnittene, type Ramme, type Syn, type Treff, type Utsnitt, type XY } from "./norgeGeo.ts";
import { navn } from "./norgeData.ts";

/** Four of the globe's greens: enough that no county has its neighbour's (gold is for what is hers). */
const TONER = ["#4e9a7c", "#a3c78b", "#559f9f", "#76b787"] as const;
const VANN = "#2a6fc2", HAV = ["#2f7fd6", "#123f8c"] as const, UTLAND = "#5d86b4", GRENSE = "rgba(9,28,52,.65)", VALGT = "#ffe066";

export interface Merke { nr: string; color: string; navn?: true }
export interface Bilde {
  /** The one that is chosen, with its name. */
  valgt: string | null;
  /** Where the arrow keys stand in the game: its outline, without its name. */
  peker: string | null;
  merker: readonly Merke[];
  glow: ReadonlySet<string>;
  /** From one county towards another: which way, not how far. */
  pil: { fra: string; til: string } | null;
  grenser: boolean;
  /** The signs for Oslo and Vestfold: with their names, as empty buttons (in the game their names are the answer), or not there. */
  skilt: "navn" | "knapp" | null;
}
const TOMT: Bilde = { valgt: null, peker: null, merker: [], glow: new Set(), pil: null, grenser: true, skilt: "navn" };

export const FORMER: readonly Shape[] = fylkeFormer(fylkerTopo);
export const UTSNITT = utsnittene(FORMER);
export const stedet = (nr: string): LonLat => FORMER.find((s) => s.key === nr)!.at;
/** A tone for each, never its neighbour's. */
const TONE = (() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gs = (fylkerTopo as any).objects.N2000_fylker.geometries as { properties: { nr: string } }[], ns = neighbors(gs as never), out = new Map<string, number>();
  const sett = (i: number): boolean => { if (i === gs.length) return true; const nr = gs[i]!.properties.nr; for (let t = 0; t < TONER.length; t++) { const v = (t + i) % TONER.length; if (ns[i]!.some((j) => out.get(gs[j]!.properties.nr) === v)) continue; out.set(nr, v); if (sett(i + 1)) return true; out.delete(nr); } return false; };
  sett(0);
  return out;
})();

const km = geoPath(geoOrthographic().rotate([-16.5, -65]).scale(EARTH_KM).translate([0, 0]).clipAngle(90).precision(0));
const sti = (g: unknown): Path2D => new Path2D(km(g as never) ?? "");
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export class Kart {
  readonly canvas = document.createElement("canvas");
  readonly #ctx: CanvasRenderingContext2D;
  readonly #dpr: number;
  readonly #fylke = new Map(FORMER.map((s) => [s.key, sti(s.geo)]));
  readonly #ramme = new Map<string, Ramme>(FORMER.map((s) => [s.key, ramme([s])]));
  readonly #alle: Path2D;
  readonly #indre: Path2D;
  readonly #kyst: Path2D;
  readonly #vann: Path2D;
  #utland: { name: string; at: XY; path: Path2D }[] = [];
  #svalbard: Path2D | null = null;
  #sRamme: Ramme | null = null;
  #bilde: Bilde = TOMT;
  #syn: Syn = "hele";
  #u: Utsnitt = UTSNITT.hele;
  #reise: { fra: Utsnitt; t0: number } | null = null;
  #raf = 0;
  /** A tap, and how it was made. */
  onTap?: (t: Treff) => void;
  /** The county she is looking for, while the map has no borders. */
  mål: string | undefined;

  constructor() {
    const c = this.canvas;
    this.#dpr = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
    c.className = "no-kart__flate"; c.tabIndex = -1; c.setAttribute("role", "img"); c.setAttribute("aria-label", "Kart over Norge");
    c.width = Math.round(BREDDE * this.#dpr); c.height = Math.round(HØYDE * this.#dpr);
    this.#ctx = c.getContext("2d")!;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const f = fylkerTopo as any, v = vannTopo as any, lag = f.objects.N2000_fylker;
    this.#alle = sti(feature(f, lag));
    this.#indre = sti(mesh(f, lag, ((a: unknown, b: unknown) => a !== b) as never));
    this.#kyst = sti(mesh(f, lag, ((a: unknown, b: unknown) => a === b) as never));
    this.#vann = sti(feature(v, Object.values(v.objects)[0] as never));
    c.addEventListener("click", (e) => {
      if (this.#reise) return; // a moving map is not where she aimed
      const r = c.getBoundingClientRect(), by = (e as PointerEvent).pointerType;
      this.onTap?.(treff(FORMER, this.#syn, this.#u, [((e.clientX - r.left) * BREDDE) / r.width, ((e.clientY - r.top) * HØYDE) / r.height], by === "touch" || by === "pen" ? by : "mouse", { merker: !!this.#bilde.skilt, mål: this.mål }));
    });
    void document.fonts?.ready.then(() => this.#snart());
  }

  /** The land around, and Svalbard, from the world map the globe has fetched. Asked again when the detailed one comes. */
  rundt(of: (id: string) => Shape | null): void {
    this.#utland = ([["752", "Sverige", [15.4, 62.6]], ["246", "Finland", [26.3, 66.3]], ["643", "Russland", [32.2, 68.3]], ["208", "Danmark", [9.3, 56.6]]] as const).flatMap(([id, name, at]) => { const s = of(id); return s ? [{ name, at: iKm(at as unknown as LonLat), path: sti(s.geo) }] : []; });
    const no = of("578")?.geo, nord = no?.type === "MultiPolygon" ? no.coordinates.filter((p) => p[0]!.every((q) => q[1]! > 76)) : [];
    if (nord.length) { const geo = { type: "MultiPolygon" as const, coordinates: nord }; this.#svalbard = sti(geo); this.#sRamme = ramme([{ geo } as Shape]); }
    this.#snart();
  }

  get syn(): Syn { return this.#syn; }
  vis(b: Partial<Bilde>): void { this.#bilde = { ...this.#bilde, ...b }; this.#snart(); }
  gåTil(syn: Syn, straks = false): void {
    if (syn === this.#syn) return;
    this.#syn = syn;
    if (straks || still()) { this.#u = UTSNITT[syn]; this.#reise = null; } else this.#reise = { fra: this.#u, t0: performance.now() };
    this.#snart();
  }
  /** One picture, at the next frame; and on, while the view is on its way. */
  #snart(): void { if (!this.#raf) this.#raf = requestAnimationFrame((now) => { this.#raf = 0; this.#steg(now); this.#tegn(); if (this.#reise) this.#snart(); }); }
  #steg(now: number): void {
    const r = this.#reise; if (!r) return;
    const t = Math.min(1, Math.max(0, (now - r.t0) / 520)), e = ease(t), til = UTSNITT[this.#syn];
    // The place in the middle follows the scale, so that the ground does not slide sideways under the zoom.
    const k = r.fra.k * (til.k / r.fra.k) ** e, d = til.k === r.fra.k ? e : (1 / r.fra.k - 1 / k) / (1 / r.fra.k - 1 / til.k);
    this.#u = t >= 1 ? til : { k, x: r.fra.x + (til.x - r.fra.x) * d, y: r.fra.y + (til.y - r.fra.y) * d };
    if (t >= 1) this.#reise = null;
  }

  // ── drawing ──
  #tegn(): void {
    const ctx = this.#ctx, d = this.#dpr, { k, x, y } = this.#u, B = this.#bilde, px = 1 / k;
    const skjerm = () => ctx.setTransform(d, 0, 0, d, 0, 0), kart = () => ctx.setTransform(d * k, 0, 0, d * k, d * (BREDDE / 2 - x * k), d * (HØYDE / 2 - y * k));
    skjerm();
    const hav = ctx.createLinearGradient(0, 0, BREDDE * 0.4, HØYDE); hav.addColorStop(0, HAV[0]); hav.addColorStop(1, HAV[1]);
    ctx.fillStyle = hav; ctx.fillRect(0, 0, BREDDE, HØYDE);
    kart(); ctx.lineJoin = "round"; ctx.lineCap = "round";
    // Its stroke fills what is between the two maps at the border: they differ by a kilometre or two.
    ctx.fillStyle = ctx.strokeStyle = UTLAND; ctx.lineWidth = 7 * px;
    for (const u of this.#utland) { ctx.fill(u.path); ctx.stroke(u.path); }
    ctx.strokeStyle = "rgba(9,28,52,.28)"; ctx.lineWidth = px;
    for (const u of this.#utland) ctx.stroke(u.path);

    if (B.grenser) for (const [nr, p] of this.#fylke) { ctx.fillStyle = TONER[TONE.get(nr)!]!; ctx.fill(p); }
    else { ctx.fillStyle = TONER[3]; ctx.fill(this.#alle); }
    for (const nr of B.glow) this.#lys(nr, "rgba(255,203,97,.78)");
    for (const m of B.merker) this.#lys(m.nr, m.color);
    if (B.valgt) this.#lys(B.valgt, VALGT);
    ctx.fillStyle = VANN; ctx.fill(this.#vann);
    ctx.strokeStyle = GRENSE;
    if (B.grenser) { ctx.lineWidth = 1.3 * px; ctx.stroke(this.#indre); }
    ctx.lineWidth = 0.9 * px; ctx.stroke(this.#kyst);
    ctx.strokeStyle = "#fff";
    for (const nr of [...B.merker.map((m) => m.nr), ...(B.valgt ? [B.valgt] : [])]) { ctx.lineWidth = 1.4 * px; ctx.stroke(this.#fylke.get(nr)!); }
    if (B.peker && B.grenser) { ctx.lineWidth = 5 * px; ctx.stroke(this.#fylke.get(B.peker)!); }

    skjerm();
    ctx.font = "600 17px Lexend, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "rgba(9,28,52,.62)";
    for (const u of this.#utland) { const p: XY = [BREDDE / 2 + (u.at[0] - x) * k, HØYDE / 2 + (u.at[1] - y) * k]; if (p[0] > 50 && p[0] < BREDDE - 40 && p[1] > 20 && p[1] < HØYDE - 110) ctx.fillText(u.name, ...p); }
    // Without borders the outline would show where the county ends: there it is a ring.
    if (B.peker && !B.grenser) { const p = påKartet(this.#u, stedet(B.peker)); ctx.beginPath(); ctx.arc(...p, 15, 0, 7); ctx.strokeStyle = "#07102c"; ctx.lineWidth = 8; ctx.stroke(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 4; ctx.stroke(); }
    if (B.skilt && !this.#reise) this.#skilt(B);
    if (this.#syn === "hele" && !this.#reise) this.#nordpå();
    this.#mål();
    for (const m of B.merker) if (m.navn) this.#navn(m.nr);
    if (B.valgt) this.#navn(B.valgt);
    if (B.pil) this.#pil(B.pil.fra, B.pil.til);
  }
  #lys(nr: string, farge: string): void { const p = this.#fylke.get(nr); if (p) { this.#ctx.fillStyle = farge; this.#ctx.fill(p); } }

  /** Oslo and Vestfold out at sea, with a line in to the county. */
  #skilt(B: Bilde): void {
    const ctx = this.#ctx, plass = merkePlass(this.#u, stedet), h = 46;
    for (const nr of MERKER) {
      const p = påKartet(this.#u, stedet(nr)), [sx, sy] = plass[nr], lyst = B.valgt === nr || B.peker === nr || B.merker.some((m) => m.nr === nr);
      const linje = () => { ctx.beginPath(); ctx.moveTo(sx, sy - h / 2); ctx.lineTo(...p); ctx.stroke(); };
      ctx.strokeStyle = "rgba(7,16,44,.7)"; ctx.lineWidth = 5; linje(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; linje();
      ctx.beginPath(); ctx.arc(...p, 4.5, 0, 7); ctx.fillStyle = "#fff"; ctx.fill(); ctx.strokeStyle = "#07102c"; ctx.lineWidth = 1.5; ctx.stroke();
      const w = B.skilt === "navn" ? MERKE_B - 8 : h;
      ctx.beginPath(); ctx.roundRect(sx - w / 2, sy - h / 2, w, h, h / 2); ctx.fillStyle = lyst ? VALGT : "#20306a"; ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.5; ctx.stroke();
      if (B.skilt === "navn") { ctx.font = "700 20px Lexend, sans-serif"; ctx.fillStyle = lyst ? "#1a1440" : "#fff"; ctx.fillText(navn(nr), sx, sy + 1); }
      else { ctx.beginPath(); ctx.arc(sx, sy, 8, 0, 7); ctx.fillStyle = lyst ? "#1a1440" : "#fff"; ctx.fill(); }
    }
  }
  /** Svalbard in a frame of its own, with its own measure: it lies far north of the map, and is not a county. */
  #nordpå(): void {
    const r = this.#sRamme; if (!this.#svalbard || !r) return;
    const ctx = this.#ctx, d = this.#dpr, [x, y, w, h] = INNFELT, k = Math.min((w - 44) / (r.x1 - r.x0), (h - 100) / (r.y1 - r.y0));
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fillStyle = "rgba(7,16,44,.32)"; ctx.fill(); ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.setTransform(d * k, 0, 0, d * k, d * (x + w / 2 - ((r.x0 + r.x1) / 2) * k), d * (y + 56 + (h - 100) / 2 - ((r.y0 + r.y1) / 2) * k));
    ctx.fillStyle = "#cfdceb"; ctx.fill(this.#svalbard); ctx.strokeStyle = GRENSE; ctx.lineWidth = 1 / k; ctx.stroke(this.#svalbard);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.fillStyle = "#fff"; ctx.font = "700 18px Lexend, sans-serif"; ctx.fillText("Svalbard", x + w / 2, y + 22);
    ctx.font = "500 14px Lexend, sans-serif"; ctx.fillText("ligger lenger nord", x + w / 2, y + 42);
    this.#strek(x + 18, y + h - 16, 100 * k, "100 km");
  }
  #strek(x: number, y: number, w: number, tekst: string): void {
    const ctx = this.#ctx;
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y - 6); ctx.stroke();
    ctx.font = "600 14px Lexend, sans-serif"; ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.fillText(tekst, x + w + 9, y - 3); ctx.textAlign = "center";
  }
  #mål(): void { this.#strek(24, HØYDE - 44, 100 * this.#u.k, "100 km"); }

  /** Its name on a sign: on the county where there is room, else over it. */
  #navn(nr: string): void {
    const ctx = this.#ctx, u = this.#u, r = this.#ramme.get(nr)!, tekst = navn(nr), [x, y] = påKartet(u, stedet(nr)), topp = HØYDE / 2 + (r.y0 - u.y) * u.k;
    ctx.font = "700 20px Lexend, sans-serif";
    const w = ctx.measureText(tekst).width + 26, h = 36, rom = (r.x1 - r.x0) * u.k > w * 1.15 && (r.y1 - r.y0) * u.k > h * 2.4;
    const cx = Math.max(w / 2 + 8, Math.min(BREDDE - w / 2 - 8, x)), cy = Math.max(h / 2 + 8, rom ? y : topp - h / 2 - 7);
    ctx.beginPath(); ctx.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2); ctx.fillStyle = "rgba(7,11,34,.9)"; ctx.fill();
    ctx.fillStyle = "#fff"; ctx.fillText(tekst, cx, cy + 1);
  }
  #pil(fra: string, til: string): void {
    const ctx = this.#ctx, a = påKartet(this.#u, stedet(fra)), b = påKartet(this.#u, stedet(til)), v = Math.atan2(b[1] - a[1], b[0] - a[0]);
    ctx.save(); ctx.translate(...a); ctx.rotate(v); ctx.translate(24 + 34 * Math.abs(Math.cos(v)), 0); // clear of the name on the county it starts from
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(58, -8); ctx.lineTo(58, -24); ctx.lineTo(96, 0); ctx.lineTo(58, 24); ctx.lineTo(58, 8); ctx.lineTo(0, 8); ctx.closePath();
    ctx.strokeStyle = "#07102c"; ctx.lineWidth = 8; ctx.stroke(); ctx.fillStyle = VALGT; ctx.fill(); ctx.restore();
  }
}
