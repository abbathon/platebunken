/**
 * The places on the map of Norway as sums and words: what may stand where at each step, what a tap or an arrow
 * finds, and what the card says. No canvas and no page (norgeSteder.test.ts).
 *
 * Which names stand is worked out once for a step, for all of Norway, and not for what is in view: so a name
 * never comes and goes while she moves the map. A place whose name has no room is not there at all: a mark
 * without its name would be a thing to press that says nothing.
 */
import { kmBetween, sunAt, sunOver, type LonLat } from "../klodeGeo.ts";
import { digits, kmText } from "../klodeOrd.ts";
import { navn } from "./norgeData.ts";
import { BREDDE, HØYDE, iKm, retning, type XY } from "./norgeGeo.ts";

export type Slag = "by" | "tettsted" | "fjord" | "fjell" | "dal" | "øy" | "vidde" | "innsjø";
export interface Sted {
  n: string; k: Slag; p: LonLat;
  /** The step it appears at: 2, a part of the country; 3, near. */
  s: number;
  /** Its counties, by number. */
  f: readonly string[];
  /** Its other official names: [language, name]. */
  o?: readonly (readonly [string, string])[];
  h?: number;
  g?: 1;
}
/** One of the family's own, chosen by a parent in /admin (store/places.ts). `som`: the same place among the map's, whose names it takes. */
export interface Vårt { n: string; p: LonLat; land?: string; folk?: string; navn?: string; eget?: string; som?: Sted }

/** What stands on the key: a village is drawn as a town. */
export const TEGNFORKLARING = ["by", "fjord", "fjell", "dal", "øy", "vidde", "innsjø"] as const;
export type Tegn = (typeof TEGNFORKLARING)[number];
export const tegnet = (k: Slag): Tegn => (k === "tettsted" ? "by" : k);

/** The same place twice, once in gold and once not, would be two: the map's own gives way. */
const SAMME_KM = 12;
export const medSom = (v: Vårt, steder: readonly Sted[]): Vårt => {
  const som = steder.find((s) => s.n.toLocaleLowerCase("nb") === v.n.trim().toLocaleLowerCase("nb") && kmBetween(s.p, v.p) < SAMME_KM);
  return som ? { ...v, som } : v;
};

// ── where the names stand ──
export type Boks = readonly [x: number, y: number, w: number, h: number];
export const møtes = (a: Boks, b: Boks): boolean => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
/** What a finger needs, across: no two marks are nearer each other than this. */
export const MÅL_PX = 76;
/** And farther apart still while no sign on the key is lit: about a dozen names are what she can read at once. */
const LUFT_PX = { 2: 134, 3: 98 } as const;
/** A name in gold is a button: as high as a finger needs, though it is drawn lower. */
export const GULL_H = 76;
export const NAVN_H = 26, TEGN_R = 15;

export interface Plass {
  key: string; n: string; at: LonLat; sted: Sted | null; vårt: Vårt | null;
  /** The mark, and the name's box, in pixels at this step from 65° N 16.5° Ø (iKm times k). */
  xy: XY; boks: Boks;
}
const boksPå = (x: number, y: number, dx: number, dy: number, w: number, h: number): Boks => [x + (dx > 0 ? 0 : dx < 0 ? -w : -w / 2) + dx, y - h / 2 + dy, w, h];

/**
 * The names at one scale. `w`: how wide a name is, in gold or not. `trinn`: 1 shows only the family's own. `lys`: a
 * sign she has pressed on the key: all of that kind come, and first. `opptatt`: what else stands there. `helst`: points a
 * name in gold leaves free when it can, for a finger has to reach what is under them.
 */
export function plassér(steder: readonly Sted[], våre: readonly Vårt[], o: { k: number; trinn: 1 | 2 | 3; w: (n: string, gull: boolean) => number; lys?: Tegn | null; opptatt?: readonly Boks[]; helst?: readonly XY[] }): Plass[] {
  const ut: Plass[] = [], tatt: Boks[] = [...(o.opptatt ?? [])], px = (p: LonLat): XY => { const [x, y] = iKm(p); return [x * o.k, y * o.k]; };
  const prikker = våre.map((v): Boks => { const [x, y] = px(v.p); return [x - 13, y - 13, 26, 26]; });
  våre.forEach((v, i) => {
    const [x, y] = px(v.p), w = Math.max(MÅL_PX, o.w(v.n, true));
    const valg: Boks[] = [];
    // Beside the star where there is room, else farther out, with a line in to it.
    for (const r of [20, 48, 84, 124, 168, 216]) for (const [ax, ay] of [[1, 0], [-1, 0], [0, -1], [0, 1], [1, -1], [-1, -1], [1, 1], [-1, 1]] as const) valg.push(boksPå(x, y, ax * r, ay * (ax ? r : r + GULL_H / 2 - 12), w, GULL_H));
    const ledig = valg.filter((b) => !tatt.some((t) => møtes(b, t)) && !prikker.some((p, j) => j !== i && møtes(b, p)));
    const boks = ledig.find((b) => !o.helst?.some(([hx, hy]) => møtes(b, [hx - 20, hy - 20, 40, 40]))) ?? ledig[0] ?? valg[0]!;
    tatt.push(boks);
    ut.push({ key: `v${i}`, n: v.n, at: v.p, sted: v.som ?? null, vårt: v, xy: [x, y], boks });
  });
  tatt.push(...prikker);
  if (o.trinn === 1) return ut;
  const luft = o.lys ? MÅL_PX : LUFT_PX[o.trinn], borte = new Set(våre.map((v) => v.som)), lyst = (s: Sted) => !!o.lys && tegnet(s.k) === o.lys;
  const kø = steder.filter((s) => !borte.has(s) && (s.s <= o.trinn || lyst(s))).sort((a, b) => Number(lyst(b)) - Number(lyst(a)) || a.s - b.s);
  // The side of the mark where the name hides the fewest of the others' marks.
  const merker = kø.map((s) => px(s.p)), dekker = (b: Boks) => merker.filter(([x, y]) => møtes(b, [x - TEGN_R, y - TEGN_R, 2 * TEGN_R, 2 * TEGN_R])).length;
  for (const s of kø) {
    const [x, y] = px(s.p), w = o.w(s.n, false), merke: Boks = [x - TEGN_R, y - TEGN_R, 2 * TEGN_R, 2 * TEGN_R];
    if (ut.some((p) => Math.hypot(p.xy[0] - x, p.xy[1] - y) < luft) || tatt.some((t) => møtes(merke, t))) continue;
    const d = TEGN_R + 4, boks = ([[d, 0], [-d, 0], [0, d + 11], [0, -d - 11]] as const).map(([dx, dy]) => boksPå(x, y, dx, dy, w, NAVN_H)).filter((b) => !tatt.some((t) => møtes(b, t))).sort((a, b) => dekker(a) - dekker(b))[0];
    if (!boks) continue;
    tatt.push(merke, boks);
    ut.push({ key: s.n + s.f[0], n: s.n, at: s.p, sted: s, vårt: null, xy: [x, y], boks });
  }
  return ut;
}

/** The small map of all Norway, and the row with the key and the buttons, while the map can be moved: [x, y, w, h] on it (kloden.css). */
export const LITE: Boks = [18, 44, 132, 184];
export const RAD: Boks = [0, HØYDE - 128, BREDDE, 128];
/** Whole on the map, and under nothing. `o`: where the map's own corner is, in the places' pixels. A star is there also when its name is cut. */
export function synlig(p: Plass, o: XY): boolean {
  const b: Boks = [p.boks[0] - o[0], p.boks[1] - o[1], p.boks[2], p.boks[3]], x = p.xy[0] - o[0], y = p.xy[1] - o[1], m: Boks = [x - TEGN_R, y - TEGN_R, 2 * TEGN_R, 2 * TEGN_R];
  if (p.vårt) return x > -20 && x < BREDDE + 20 && y > -20 && y < HØYDE + 20;
  return [b, m].every((q) => q[0] > 4 && q[0] + q[2] < BREDDE - 4 && q[1] > 4 && q[1] + q[3] < RAD[1] && !møtes(q, LITE));
}

/** The place under a finger, in the same pixels: a name in gold, then the nearest mark within reach, then a name. `rekke`: on the whole map a star reaches no farther than itself, for the counties are close about it, and its name is the button. */
export const STJERNE_PX = 15;
export function plassUnder(plasser: readonly Plass[], [x, y]: XY, rekke: number = MÅL_PX / 2): Plass | null {
  const i = (b: Boks) => x >= b[0] && x <= b[0] + b[2] && y >= b[1] && y <= b[1] + b[3];
  const gull = plasser.find((p) => p.vårt && i(p.boks)); if (gull) return gull;
  let best: Plass | null = null, minst = rekke;
  for (const p of plasser) { const d = Math.hypot(p.xy[0] - x, p.xy[1] - y); if (d <= minst) { minst = d; best = p; } }
  return best ?? plasser.find((p) => i(p.boks)) ?? null;
}

// ── what the card says ──
const HVA: Record<Slag, string> = { by: "By", tettsted: "Tettsted", fjord: "Fjord", fjell: "Fjell", dal: "Dal", øy: "Øy", vidde: "Vidde", innsjø: "Innsjø" };
/** All of them: "a, b og c". The globe's list() stops at four. */
export const alle = (xs: readonly string[]): string => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} og ${xs.at(-1)}`);
export const hvaOgHvor = (s: Sted): string => (s.n === "Oslo" ? "Norges hovedstad. Oslo er både en by og et fylke" : `${s.g ? "Øyer" : s.n === "Preikestolen" ? "Fjellplatå" : HVA[s.k]} i ${s.f.includes("15") && s.f.length > 1 ? alle(s.f.map((f, i) => (i ? `i ${navn(f)}` : navn(f)))) : alle(s.f.map(navn))}`);
/** Those that are long or wide: a distance is to the middle of them. */
export const langt = (s: Sted): boolean => ["fjord", "dal", "vidde", "innsjø"].includes(s.k);
/** Its other official names, and in what language each is. */
export const andreNavn = (s: Sted): string | null => (s.o?.length ? `På ${alle(s.o.map(([språk, n], i) => `${i ? "på " : ""}${språk}${i ? "" : " heter det"} ${n}`))}.` : null);

/** As the crow flies, from a place she knows. */
export function langtFra(fra: { n: string; p: LonLat }, til: LonLat): string {
  const km = kmBetween(fra.p, til);
  if (km < 8) return `Rett ved ${fra.n}`;
  return `Omtrent ${km < 195 ? `${digits(Math.max(10, Math.round(km / 10) * 10))}\u00a0km` : kmText(km)} ${retning(fra.p, til)} for ${fra.n}`;
}
export const OSLO = { n: "Oslo", p: [10.746, 59.913] as LonLat };
/** Where to measure from: the nearest of the family's others, or Oslo. Null in Oslo itself. */
export function kjentFra(til: LonLat, våre: readonly Vårt[]): { n: string; p: LonLat } | null {
  const andre = våre.filter((v) => kmBetween(v.p, til) >= 8).sort((a, b) => kmBetween(a.p, til) - kmBetween(b.p, til));
  return andre[0] ?? (kmBetween(OSLO.p, til) >= 8 ? OSLO : null);
}

/** Minutes the sun is up on the day of `at`, by the clock there. Up: its upper edge over the horizon, with the bend of the light. */
export function soltid(p: LonLat, at: Date): number {
  const start = new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime(); let n = 0;
  for (let m = 0; m < 1440; m += 2) if (sunOver(p, sunAt(new Date(start + m * 60_000))).height > -0.833) n += 2;
  return n;
}
export function solOrd(p: LonLat, at: Date): string {
  const n = soltid(p, at);
  if (n === 0) return "I dag kommer ikke sola opp her.";
  if (n >= 1440) return "I dag går ikke sola ned her.";
  const m5 = Math.min(1435, Math.max(5, Math.round(n / 5) * 5)), t = Math.floor(m5 / 60), m = m5 % 60, timer = t === 1 ? "1 time" : `${t} timer`;
  return `I dag er sola oppe i omtrent ${t && m ? `${timer} og ${m} minutter` : t ? timer : `${m} minutter`}.`;
}
