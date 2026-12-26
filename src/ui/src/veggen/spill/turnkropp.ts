/**
 * Turnmatta's body: its bones, and how it stands at one moment. Pure, no page. turnfigur.ts has the wheel and what leads to it,
 * turnmer.ts the other exercises, turnbilder.ts draws them.
 *
 * Lengths are shares of a child's body: thigh and shin .3 each, back .36, arm .43. x goes along the mat, y up from it.
 */
export type Punkt = readonly [x: number, y: number];
export type Lem = "h1" | "h2" | "A" | "B";
/** Where it is fastened, its knee or elbow, and its end. */
export interface Ledd { r: Punkt; k: Punkt; e: Punkt }
export interface Stilling extends Record<Lem, Ledd> {
  /** The middle of the hips, the root of the neck, the middle of the head. */
  P: Punkt; N: Punkt; hode: Punkt;
  /** How the trunk leans, radians: 0 is upright, and a quarter turn is lying towards our right. The head's own is `hv`. */
  v: number; hv: number;
  /** How much of her width we see, 0 to 1. */
  bred: number;
  /** Which side of her is nearest to us when we see her from the side: 1 is B and the first hand, -1 is A and the second. */
  nær: 1 | -1;
  /** Which way she is turned when we see her from the side: 1 is to our right. */
  mot: 1 | -1;
  /** Where she looks, seen from the middle of her face: [0, 0] is at us. */
  blikk: Punkt;
  /** Which way a foot points, where it is neither flat on the mat nor stretched out: on the toes, with the heel up. */
  tå?: Partial<Record<"A" | "B", Punkt>>;
}
/** One landing: when, which one, what she calls it, and where. */
export interface Slag { t: number; hvem: Lem; ord: string; x: number; /** Both hands or both feet at once. */ to?: true }
export interface Klipp {
  id: KlippId;
  /** Seconds, once through; the last `borte` of them she fades, since the next one starts where this did. */
  tid: number; borte: number;
  slag: readonly Slag[];
  /** She holds still, and counts: when each number comes, and where on the mat it stands. */
  tell?: { x: number; t: readonly number[] };
  /** From where to where on the mat it needs room. */
  fra: number; til: number;
  /** How high up it needs room. */
  høy: number;
  stilling(t: number): Stilling;
}
export type KlippId = "bjørn" | "hare" | "side" | "lavt" | "mellom" | "hjul"
  | "bord" | "krabbe" | "planke" | "larve" | "stork" | "pil" | "motor" | "hopp" | "vending" | "hund" | "esel";

export const L = { lår: 0.3, legg: 0.3, rygg: 0.36, arm: 0.43, skulder: 0.13, hofte: 0.08, hals: 0.175 } as const;
export const BEIN = L.lår + L.legg;
export const rad = (d: number) => (d * Math.PI) / 180, klem = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x)), bland = (a: number, b: number, u: number) => a + (b - a) * u;
/** From 0 to 1 and still at both ends. */
export const myk = (u: number) => { const x = klem(u); return x * x * (3 - 2 * x); };
export const midt = (a: Punkt, b: Punkt, u: number): Punkt => [bland(a[0], b[0], u), bland(a[1], b[1], u)];

/** A curve through the keys that never goes past them (Fritsch and Carlson). It stands still at both ends, or goes at the speeds it is given there. */
export function kurve(k: readonly (readonly [number, number])[], inn = 0, ut = 0): (t: number) => number {
  const n = k.length, d = k.slice(1).map((p, i) => (p[1] - k[i][1]) / (p[0] - k[i][0]));
  const m = k.map((_, i) => (i === 0 ? inn : i === n - 1 ? ut : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return (t) => {
    let i = 0;
    while (i < n - 2 && t > k[i + 1][0]) i++;
    const h = k[i + 1][0] - k[i][0], s = klem((t - k[i][0]) / h), a = s * s, b = a * s;
    return (2 * b - 3 * a + 1) * k[i][1] + (b - 2 * a + s) * h * m[i] + (-2 * b + 3 * a) * k[i + 1][1] + (b - a) * h * m[i + 1];
  };
}
/** A smooth reading between points that stand evenly from 0 to 1. */
export function glatt(y: readonly number[]): (t: number) => number {
  const n = y.length - 1;
  return (t) => { const u = klem(t) * n, i = Math.min(n - 1, Math.floor(u)), s = u - i, a = y[i], b = y[i + 1], ma = i ? (b - y[i - 1]) / 2 : 0, mb = i < n - 1 ? (y[i + 2] - a) / 2 : 0, s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * a + (s3 - 2 * s2 + s) * ma + (3 * s2 - 2 * s3) * b + (s3 - s2) * mb; };
}
/** Along the back towards the head, and across it towards our right when she stands. */
export const opp = (v: number): Punkt => [Math.sin(v), Math.cos(v)], tvers = (v: number): Punkt => [Math.cos(v), -Math.sin(v)];

/** Two bones from `r` to `e`. `s`: which way the joint bends, 1 or -1; between them it points more or less at us. An end that is too far off is drawn in. */
export function ledd(r: Punkt, e: Punkt, a: number, b: number, s: number): Ledd {
  let dx = e[0] - r[0], dy = e[1] - r[1], d = Math.hypot(dx, dy) || 1e-6;
  const mest = a + b - 0.0005;
  if (d > mest) { dx *= mest / d; dy *= mest / d; d = mest; }
  const c = klem((a * a + d * d - b * b) / (2 * a * d), -1, 1), h = Math.sqrt(1 - c * c);
  return { r, k: [r[0] + (a * (dx * c - s * dy * h)) / d, r[1] + (a * (dy * c + s * dx * h)) / d], e: [r[0] + dx, r[1] + dy] };
}
/** The whole body, from the hips, the lean and the four ends. `kort`: how much of the back's length we see, when she bends towards us. */
export function kropp(P: Punkt, v: number, bred: number, kort: number, ende: Readonly<Record<Lem, Punkt>>, blikk: Punkt, bøy: Readonly<Record<Lem, number>>, skulder = 0.35 + 0.65 * bred, egen: { skulder: number; hofte: number; hode: number } = { skulder: v, hofte: v, hode: v }, mot: 1 | -1 = 1): Stilling {
  const o = opp(v), langs = (p: Punkt, d: Punkt, l: number): Punkt => [p[0] + d[0] * l, p[1] + d[1] * l], N = langs(P, o, L.rygg * kort), sk = L.skulder * skulder, hf = L.hofte * bred;
  const bein = (n: Lem, s: number) => ledd(langs(P, tvers(egen.hofte), s * hf), ende[n], L.lår, L.legg, bøy[n]), arm = (n: Lem, s: number) => ledd(langs(N, tvers(egen.skulder), s * sk), ende[n], L.arm / 2, L.arm / 2, bøy[n]);
  return { P, N, hode: langs(N, opp(egen.hode), L.hals * (0.55 + 0.45 * kort)), v, hv: egen.hode, bred, nær: mot === 1 ? -1 : 1, mot, blikk, A: bein("A", -1), B: bein("B", 1), h1: arm("h1", 1), h2: arm("h2", -1) };
}

/** On all fours, towards our right: knees forwards, elbows back. */
export const FIRE = { A: 1, B: 1, h1: -1, h2: -1 } as const;
/** Seen from the side: how much of the shoulders' width shows, and it lies along the mat; then both arms can be straight. */
export const SMAL = 0.12, FRA_SIDEN = (v: number, hode: number) => ({ skulder: 0, hofte: v, hode });
/**
 * A walk on hands and feet: where one of them is at a moment. It is in the air for `LUFT` of a round and stands for the rest.
 * `fase`: when in the round it moves; `x0`: where it stands. What it carries is right over it in the middle of that when it goes `steg` a round and starts `BAK * steg` behind `x0`.
 */
const LUFT = 0.42, MIDT = (1 + LUFT) / 2;
export const BAK = MIDT - (1 - MIDT);
export const gang = (runde: number, steg: number) => (fase: number, x0: number, løft: number) => (t: number): Punkt => {
  const u = t / runde - fase, k = Math.floor(u), d = u - k, s = d < LUFT ? myk(d / LUFT) : 1;
  return [x0 + steg * (k + s - MIDT + fase), d < LUFT ? løft * Math.sin((Math.PI * d) / LUFT) : 0];
};
