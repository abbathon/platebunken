/**
 * The map of Norway (norgeGeo.ts and norgeSteder.ts have the sums, norgeRom.ts the page beside it). One canvas: the
 * shapes are drawn once as paths in kilometres, and a view only moves and scales them. The game has two views that
 * stand still. The atlas has three steps, all of Norway, a part of it and near, and at the last two a finger moves
 * the map. At rest nothing is drawn at all.
 *
 * The neighbouring countries are faint, or Norway would look like an island. At the first step names stand only on
 * what is chosen or found, and on the family's own places; the nearer ones have the names norgeSteder.ts has room for.
 */
import { geoOrthographic, geoPath } from "d3-geo";
import { feature, mesh, neighbors } from "topojson-client";
import fylkerTopo from "./fylker.topo.json";
import vannTopo from "./vann.topo.json";
import { EARTH_KM, type LonLat, type Shape } from "../klodeGeo.ts";
import { BREDDE, HØYDE, INNFELT, KNAPP, MERKER, MERKE_B, MERKE_H, fylkeFormer, iKm, kystpunkter, merkePlass, påKartet, ramme, rundtPunkt, treff, underPunkt, utsnittene, type Ramme, type Syn, type Treff, type Utsnitt, type XY } from "./norgeGeo.ts";
import { navn } from "./norgeData.ts";
import { STEDER } from "./stederData.ts";
import { LITE, NAVN_H, RAD, STJERNE_PX, TEGN_R, møtes, plassUnder, plassér, synlig, tegnet, type Boks, type Plass, type Tegn, type Vårt } from "./norgeSteder.ts";
import { TEGN } from "./norgeTegn.ts";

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
  /** The places are there, and the map can be moved: the atlas, and not the game. */
  steder: boolean;
  /** The chosen place, by its key. */
  sted: string | null;
  /** The sign she has pressed on the key. */
  lys: Tegn | null;
}
const TOMT: Bilde = { valgt: null, peker: null, merker: [], glow: new Set(), pil: null, grenser: true, skilt: "navn", steder: false, sted: null, lys: null };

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
/** So far a finger goes before it is a pull and no tap. */
const DRA_PX = 12;
const KYST = kystpunkter(FORMER), GULL = "#ffcb3d", SKRIFT = "600 16px Lexend, sans-serif", GULLSKRIFT = "700 18px Lexend, sans-serif";
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const TEGNSTI = new Map(Object.values(TEGN).flatMap((t) => t.deler.map(([d]) => [d, new Path2D(d)] as const)));

export class Kart {
  readonly canvas = document.createElement("canvas");
  readonly #ctx: CanvasRenderingContext2D;
  readonly #dpr: number;
  readonly #fylke = new Map(FORMER.map((s) => [s.key, sti(s.geo)]));
  readonly #ramme = new Map<string, Ramme>(FORMER.map((s) => [s.key, ramme([s])]));
  readonly #helRamme = ramme(FORMER);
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
  #til: Utsnitt = UTSNITT.hele;
  #reise: { fra: Utsnitt; t0: number } | null = null;
  #raf = 0;
  /** The family's own places, and where every name stands: worked out once for a step. */
  #våre: readonly Vårt[] = [];
  readonly #plasser = new Map<string, Plass[]>();
  #lite: HTMLCanvasElement | null = null;
  #dra: { id: number; x: number; y: number; fra: Utsnitt; i: boolean } | null = null;
  /** A tap: what it hit, and where on the ground. */
  onTap?: (t: Treff, der: LonLat) => void;
  /** A tap on a place, and one on the small map. */
  onSted?: (p: Plass) => void;
  onLite?: () => void;
  /** The county she is looking for, while the map has no borders. */
  mål: string | undefined;
  #dratt = false;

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
    const her = (e: MouseEvent): XY => { const r = c.getBoundingClientRect(); return [((e.clientX - r.left) * BREDDE) / r.width, ((e.clientY - r.top) * HØYDE) / r.height]; };
    c.addEventListener("pointerdown", (e) => {
      if (!e.isPrimary) return;
      this.#dra = this.kanDras && !this.#reise ? { id: e.pointerId, x: her(e)[0], y: her(e)[1], fra: this.#u, i: false } : null;
    });
    c.addEventListener("pointermove", (e) => {
      const d = this.#dra; if (!d || e.pointerId !== d.id) return;
      const [x, y] = her(e), dx = x - d.x, dy = y - d.y;
      if (!d.i) { if (Math.hypot(dx, dy) < DRA_PX) return; d.i = true; c.setPointerCapture(e.pointerId); }
      if (this.#syn !== "del" && this.#syn !== "nær") return;
      this.#u = this.#til = rundtPunkt(this.#syn, [d.fra.x - dx / d.fra.k, d.fra.y - dy / d.fra.k], KYST, false);
      this.#snart();
    });
    // The click comes after the hand is gone, and a pull is not one.
    const slipp = (e: PointerEvent) => { const d = this.#dra; if (d && e.pointerId === d.id) { this.#dra = null; this.#dratt = d.i; } };
    c.addEventListener("pointerup", slipp); c.addEventListener("pointercancel", slipp);
    c.addEventListener("click", (e) => {
      const dratt = this.#dratt; this.#dratt = false;
      if (this.#reise || dratt) return; // a moving map is not where she aimed
      const by = (e as PointerEvent).pointerType, xy = her(e), i = ([x, y, w, h]: Boks) => xy[0] >= x && xy[0] <= x + w && xy[1] >= y && xy[1] <= y + h;
      if (this.#bilde.steder) {
        if (this.#syn !== "hele" && i(LITE)) return this.onLite?.();
        const [ox, oy] = this.#hjørne(), p = plassUnder(this.plasser.filter((q) => synlig(q, [ox, oy])), [xy[0] + ox, xy[1] + oy], this.#syn === "hele" ? STJERNE_PX : undefined);
        if (p) return this.onSted?.(p);
      }
      this.onTap?.(treff(FORMER, this.#syn, this.#u, xy, by === "touch" || by === "pen" ? by : "mouse", { merker: !!this.#bilde.skilt, mål: this.mål }), underPunkt(this.#u, xy));
    });
    void document.fonts?.ready.then(() => { this.#plasser.clear(); this.#snart(); });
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
  /** To another view. `p`: what is to be in the middle; without it the middle stays. */
  gåTil(syn: Syn, straks = false, p?: LonLat): void {
    const til = syn === "del" || syn === "nær" ? rundtPunkt(syn, p ? iKm(p) : [this.#til.x, this.#til.y], KYST, !!p) : UTSNITT[syn];
    if (syn === this.#syn && til.x === this.#til.x && til.y === this.#til.y) return;
    this.#syn = syn; this.#til = til; this.#dra = null;
    if (straks || still()) { this.#u = til; this.#reise = null; } else this.#reise = { fra: this.#u, t0: performance.now() };
    this.#snart();
  }
  get kanDras(): boolean { return this.#bilde.steder && this.#syn !== "hele" && this.#syn !== "sør"; }
  /** What is in the middle, or will be. */
  get midten(): LonLat { return underPunkt(this.#til, [BREDDE / 2, HØYDE / 2]); }
  /** Well inside the view: not at the edge, and not under the row below. */
  ser(p: LonLat): boolean { const [x, y] = påKartet(this.#til, p); return x > 90 && x < BREDDE - 90 && y > 70 && y < RAD[1] - 40 && !(x < LITE[0] + LITE[2] + 20 && y < LITE[1] + LITE[3] + 20); }

  set våre(v: readonly Vårt[]) { this.#våre = v; this.#plasser.clear(); this.#snart(); }
  /** The names at this step. */
  get plasser(): readonly Plass[] {
    const { lys } = this.#bilde, syn = this.#syn === "sør" ? "hele" : this.#syn, nøkkel = `${syn} ${syn === "hele" ? "" : lys}`;
    let ut = this.#plasser.get(nøkkel);
    if (!ut) {
      const ctx = this.#ctx, w = (n: string, gull: boolean) => { ctx.font = gull ? GULLSKRIFT : SKRIFT; return Math.ceil(ctx.measureText(n).width) + (gull ? 30 : 8); };
      const { k } = syn === "hele" ? UTSNITT.hele : { k: { del: 1.4, nær: 4.5 }[syn] };
      ut = plassér(STEDER, this.#våre, { k, trinn: syn === "hele" ? 1 : syn === "del" ? 2 : 3, w, lys, opptatt: syn === "hele" ? this.#opptattHele() : [], helst: syn === "hele" ? FORMER.filter((f) => !(MERKER as readonly string[]).includes(f.key)).map((f): XY => { const [x, y] = iKm(f.at); return [x * k, y * k]; }) : [] });
      this.#plasser.set(nøkkel, ut);
    }
    return ut;
  }
  /** What stands on the whole map already: Svalbard, the two signs, the button, the measure, and all that is outside it. */
  #opptattHele(): Boks[] {
    const u = UTSNITT.hele, [ox, oy] = [u.x * u.k - BREDDE / 2, u.y * u.k - HØYDE / 2], p = merkePlass(u, stedet), L = 4000;
    const faste: Boks[] = [INNFELT, ...MERKER.map((nr): Boks => [p[nr][0] - MERKE_B / 2, p[nr][1] - MERKE_H / 2, MERKE_B, MERKE_H]), [KNAPP[0], KNAPP[1], BREDDE - KNAPP[0], HØYDE - KNAPP[1]], [14, HØYDE - 62, 120, 40], [-L, -L, L + 6, 2 * L], [BREDDE - 6, -L, L, 2 * L], [-L, -L, 2 * L, L + 2], [-L, HØYDE - 2, 2 * L, L]];
    return faste.map(([x, y, w, h]) => [x + ox, y + oy, w, h]);
  }
  /** The map's corner in the places' pixels. */
  #hjørne(): XY { return [this.#u.x * this.#u.k - BREDDE / 2, this.#u.y * this.#u.k - HØYDE / 2]; }

  /** One picture, at the next frame; and on, while the view is on its way. */
  #snart(): void { if (!this.#raf) this.#raf = requestAnimationFrame((now) => { this.#raf = 0; this.#steg(now); this.#tegn(); if (this.#reise) this.#snart(); }); }
  #steg(now: number): void {
    const r = this.#reise; if (!r) return;
    const t = Math.min(1, Math.max(0, (now - r.t0) / 520)), e = ease(t), til = this.#til;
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
    for (const u of this.#utland) { const p: XY = [BREDDE / 2 + (u.at[0] - x) * k, HØYDE / 2 + (u.at[1] - y) * k]; if (p[0] > 50 && p[0] < BREDDE - 40 && p[1] > 20 && p[1] < HØYDE - 110 && !(B.steder && this.#dekket([p[0] - 45, p[1] - 14, 90, 28]))) ctx.fillText(u.name, ...p); }
    // Without borders the outline would show where the county ends: there it is a ring.
    if (B.peker && !B.grenser) { const p = påKartet(this.#u, stedet(B.peker)); ctx.beginPath(); ctx.arc(...p, 15, 0, 7); ctx.strokeStyle = "#07102c"; ctx.lineWidth = 8; ctx.stroke(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 4; ctx.stroke(); }
    if (B.skilt && !this.#reise) this.#skilt(B);
    if (this.#syn === "hele" && !this.#reise) this.#nordpå();
    if (B.steder && !this.#reise) { if (this.#syn !== "hele") this.#liteKart(); this.#steder(B); }
    this.#mål();
    for (const m of B.merker) if (m.navn) this.#navn(m.nr);
    // In the atlas the two signs say their own names, and nearer the places have the room.
    if (B.valgt && !(B.steder && (this.#syn !== "hele" || (MERKER as readonly string[]).includes(B.valgt)))) this.#navn(B.valgt);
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
  #mål(): void {
    if (!this.#bilde.steder || this.#syn === "hele") return this.#strek(24, HØYDE - 44, 100 * this.#u.k, "100 km");
    const km = this.#syn === "nær" ? 20 : 100;
    if (!this.#reise) this.#strek(24, RAD[1] - 8, km * this.#u.k, `${km} km`);
  }

  // ── the places ──
  /** Does a name or a mark stand here, in the map's own pixels? */
  #dekket([x, y, w, h]: Boks): boolean {
    const o = this.#hjørne(), b: Boks = [x + o[0], y + o[1], w, h];
    return this.plasser.some((p) => synlig(p, o) && (møtes(b, p.boks) || møtes(b, [p.xy[0] - TEGN_R, p.xy[1] - TEGN_R, 2 * TEGN_R, 2 * TEGN_R])));
  }
  #steder(B: Bilde): void {
    const ctx = this.#ctx, o = this.#hjørne(), alle = this.plasser.filter((p) => synlig(p, o)), strek = (farge: string, w: number, a: XY, b: XY) => { ctx.strokeStyle = farge; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); };
    ctx.textBaseline = "middle";
    for (const p of alle) {
      if (p.vårt) continue;
      const x = p.xy[0] - o[0], y = p.xy[1] - o[1], k = tegnet(p.sted!.k), valgt = B.sted === p.key, lyst = B.lys === k;
      ctx.globalAlpha = B.lys && !lyst && !valgt ? 0.5 : 1;
      ctx.beginPath(); ctx.arc(x, y, TEGN_R + (valgt || lyst ? 5 : 0), 0, 7);
      if (valgt || lyst) { ctx.fillStyle = VALGT; ctx.fill(); }
      this.#tegnet(k, x, y);
      const bx = p.boks[0] - o[0], by = p.boks[1] - o[1];
      if (valgt) { ctx.beginPath(); ctx.roundRect(bx, by, p.boks[2], NAVN_H, 8); ctx.fillStyle = VALGT; ctx.fill(); }
      ctx.font = SKRIFT; ctx.textAlign = "center";
      // Dark on light: the letters are read against the greens and the sea alike.
      if (!valgt) { ctx.strokeStyle = "rgba(7,16,44,.85)"; ctx.lineWidth = 4.5; ctx.strokeText(p.n, bx + p.boks[2] / 2, by + NAVN_H / 2 + 1); }
      ctx.fillStyle = valgt ? "#1a1440" : "#fff"; ctx.fillText(p.n, bx + p.boks[2] / 2, by + NAVN_H / 2 + 1);
    }
    ctx.globalAlpha = 1;
    const gull = alle.filter((p) => p.vårt);
    for (const p of gull) {
      const x = p.xy[0] - o[0], y = p.xy[1] - o[1], cx = p.boks[0] - o[0] + p.boks[2] / 2, cy = p.boks[1] - o[1] + p.boks[3] / 2;
      if (Math.hypot(cx - x, cy - y) > p.boks[2] / 2 + 24) { strek("#07102c", 6, [x, y], [cx, cy]); strek(GULL, 3, [x, y], [cx, cy]); }
    }
    for (const p of gull) {
      const x = p.xy[0] - o[0], y = p.xy[1] - o[1], w = p.boks[2], cx = p.boks[0] - o[0] + w / 2, cy = p.boks[1] - o[1] + p.boks[3] / 2, h = 40, valgt = B.sted === p.key;
      ctx.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 6 : 13, v = (i * Math.PI) / 5 - Math.PI / 2; ctx.lineTo(x + r * Math.cos(v), y + r * Math.sin(v)); } ctx.closePath();
      ctx.lineWidth = 5; ctx.strokeStyle = "#07102c"; ctx.stroke(); ctx.fillStyle = GULL; ctx.fill();
      ctx.beginPath(); ctx.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2); ctx.fillStyle = GULL; ctx.fill(); ctx.lineWidth = valgt ? 4 : 2; ctx.strokeStyle = valgt ? "#fff" : "#07102c"; ctx.stroke();
      ctx.font = GULLSKRIFT; ctx.fillStyle = "#1a1440"; ctx.fillText(p.n, cx, cy + 1);
    }
  }
  #tegnet(k: Tegn, x: number, y: number): void {
    const ctx = this.#ctx, d = this.#dpr, f = (2 * TEGN_R) / 24;
    ctx.save(); ctx.setTransform(d * f, 0, 0, d * f, d * (x - TEGN_R), d * (y - TEGN_R));
    for (const [sti, farge] of TEGN[k].deler) { ctx.fillStyle = farge; ctx.fill(TEGNSTI.get(sti)!); }
    ctx.restore();
  }
  /** All of Norway, small, with a frame round what the map shows now. */
  #liteKart(): void {
    const ctx = this.#ctx, d = this.#dpr, [x, y, w, h] = LITE, r = this.#helRamme, k = Math.min((w - 16) / (r.x1 - r.x0), (h - 16) / (r.y1 - r.y0)), ox = x + w / 2 - ((r.x0 + r.x1) / 2) * k, oy = y + h / 2 - ((r.y0 + r.y1) / 2) * k;
    if (!this.#lite) {
      const c = (this.#lite = document.createElement("canvas")), g = c.getContext("2d")!; c.width = Math.round(w * d); c.height = Math.round(h * d); g.scale(d, d);
      g.beginPath(); g.roundRect(1, 1, w - 2, h - 2, 16); g.fillStyle = "#123a7c"; g.fill(); g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 2; g.stroke();
      g.setTransform(d * k, 0, 0, d * k, d * (ox - x), d * (oy - y)); g.fillStyle = TONER[3]; g.fill(this.#alle);
    }
    ctx.drawImage(this.#lite, x, y, w, h);
    const u = this.#u, bw = Math.max(16, (BREDDE / u.k) * k), bh = Math.max(16, (HØYDE / u.k) * k), cx = ox + u.x * k, cy = oy + u.y * k;
    ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.clip();
    ctx.beginPath(); ctx.roundRect(cx - bw / 2, cy - bh / 2, bw, bh, 4); ctx.strokeStyle = "#07102c"; ctx.lineWidth = 6; ctx.stroke(); ctx.strokeStyle = VALGT; ctx.lineWidth = 3; ctx.stroke(); ctx.restore();
  }

  /** Its name on a sign: on the county where there is room, else over it. */
  #navn(nr: string): void {
    const ctx = this.#ctx, u = this.#u, r = this.#ramme.get(nr)!, tekst = navn(nr), [x, y] = påKartet(u, stedet(nr)), topp = HØYDE / 2 + (r.y0 - u.y) * u.k;
    ctx.font = "700 20px Lexend, sans-serif";
    const w = ctx.measureText(tekst).width + 26, h = 36, rom = (r.x1 - r.x0) * u.k > w * 1.15 && (r.y1 - r.y0) * u.k > h * 2.4;
    const cx = Math.max(w / 2 + 8, Math.min(BREDDE - w / 2 - 8, x)), best = Math.max(h / 2 + 8, rom ? y : topp - h / 2 - 7);
    // Up, or down, from what is hers: no name on another.
    const cy = this.#bilde.steder ? [0, -44, 44, -88, 88, -132, 132, -176, 176].map((d) => best + d).find((v) => v > h / 2 + 4 && !this.#dekket([cx - w / 2 - 3, v - h / 2 - 3, w + 6, h + 6])) ?? best : best;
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
