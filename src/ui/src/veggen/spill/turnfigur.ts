/**
 * Turnmatta: how the figure moves. Pure, no page: a clip gives, for each moment, where every joint is.
 *
 * Lengths are shares of a child's body: thigh and shin .3 each, back .36, arm .43. x goes along the mat, y up from it.
 * She faces us and goes to our right, so her left hand comes first; the page can turn the picture round.
 * A is the back foot, which kicks first and lands first, B the front foot; h1 is the first hand, h2 the second.
 *
 * The cartwheel is worked out from what must be true: a hand or a foot on the mat stands still, an arm that carries is
 * straight, and the hips and the lean take the calmest way there is through all that (rolig). Then the legs and the arms
 * swing between, and leave the mat and come down to it at the speed they have there anyway (sving).
 * When each hand and foot lands, how the trunk leans, how far apart they are and how much she turns start from the middle of
 * 24 recorded cartwheels by grown-ups, put on a child's body (docs/research/39 §3.2). Nineteen of them: the data used in this
 * project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. None of the
 * recordings is in this repo.
 * The low wheel, the bear walk, the hare jump and the jump from side to side are our own drawing, made from words. No coach has
 * looked at any of it (2026-12-26); /admin says so (store/newGames.ts).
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
}
/** One landing: when, which one, what she calls it, and where. */
export interface Slag { t: number; hvem: Lem; ord: string; x: number; /** Both hands or both feet at once. */ to?: true }
export interface Klipp {
  id: KlippId;
  /** Seconds, once through; the last `borte` of them she fades, since the next one starts where this did. */
  tid: number; borte: number;
  slag: readonly Slag[];
  /** From where to where on the mat it needs room. */
  fra: number; til: number;
  /** How high up it needs room. */
  høy: number;
  stilling(t: number): Stilling;
}
export type KlippId = "bjørn" | "hare" | "side" | "lavt" | "mellom" | "hjul";

export const L = { lår: 0.3, legg: 0.3, rygg: 0.36, arm: 0.43, skulder: 0.13, hofte: 0.08, hals: 0.175 } as const;
const BEIN = L.lår + L.legg;
const rad = (d: number) => (d * Math.PI) / 180, klem = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x)), bland = (a: number, b: number, u: number) => a + (b - a) * u;
/** From 0 to 1 and still at both ends. */
const myk = (u: number) => { const x = klem(u); return x * x * (3 - 2 * x); };
const midt = (a: Punkt, b: Punkt, u: number): Punkt => [bland(a[0], b[0], u), bland(a[1], b[1], u)];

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
function glatt(y: readonly number[]): (t: number) => number {
  const n = y.length - 1;
  return (t) => { const u = klem(t) * n, i = Math.min(n - 1, Math.floor(u)), s = u - i, a = y[i], b = y[i + 1], ma = i ? (b - y[i - 1]) / 2 : 0, mb = i < n - 1 ? (y[i + 2] - a) / 2 : 0, s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * a + (s3 - 2 * s2 + s) * ma + (3 * s2 - 2 * s3) * b + (s3 - s2) * mb; };
}
/** Along the back towards the head, and across it towards our right when she stands. */
const opp = (v: number): Punkt => [Math.sin(v), Math.cos(v)], tvers = (v: number): Punkt => [Math.cos(v), -Math.sin(v)];

/** Two bones from `r` to `e`. `s`: which way the joint bends, 1 or -1; between them it points more or less at us. An end that is too far off is drawn in. */
function ledd(r: Punkt, e: Punkt, a: number, b: number, s: number): Ledd {
  let dx = e[0] - r[0], dy = e[1] - r[1], d = Math.hypot(dx, dy) || 1e-6;
  const mest = a + b - 0.0005;
  if (d > mest) { dx *= mest / d; dy *= mest / d; d = mest; }
  const c = klem((a * a + d * d - b * b) / (2 * a * d), -1, 1), h = Math.sqrt(1 - c * c);
  return { r, k: [r[0] + (a * (dx * c - s * dy * h)) / d, r[1] + (a * (dy * c + s * dx * h)) / d], e: [r[0] + dx, r[1] + dy] };
}
/** The whole body, from the hips, the lean and the four ends. `kort`: how much of the back's length we see, when she bends towards us. */
function kropp(P: Punkt, v: number, bred: number, kort: number, ende: Readonly<Record<Lem, Punkt>>, blikk: Punkt, bøy: Readonly<Record<Lem, number>>, skulder = 0.35 + 0.65 * bred, egen: { skulder: number; hofte: number; hode: number } = { skulder: v, hofte: v, hode: v }, mot: 1 | -1 = 1): Stilling {
  const o = opp(v), langs = (p: Punkt, d: Punkt, l: number): Punkt => [p[0] + d[0] * l, p[1] + d[1] * l], N = langs(P, o, L.rygg * kort), sk = L.skulder * skulder, hf = L.hofte * bred;
  const bein = (n: Lem, s: number) => ledd(langs(P, tvers(egen.hofte), s * hf), ende[n], L.lår, L.legg, bøy[n]), arm = (n: Lem, s: number) => ledd(langs(N, tvers(egen.skulder), s * sk), ende[n], L.arm / 2, L.arm / 2, bøy[n]);
  return { P, N, hode: langs(N, opp(egen.hode), L.hals * (0.55 + 0.45 * kort)), v, hv: egen.hode, bred, nær: mot === 1 ? -1 : 1, mot, blikk, A: bein("A", -1), B: bein("B", 1), h1: arm("h1", 1), h2: arm("h2", -1) };
}

// ── the wheel ───────────────────────────────────────────────────────
/** Of the wheel itself: when each one lands, first hand to last foot, and when it lets go of the mat again. */
export const LANDER: readonly number[] = [0.3, 0.43, 0.66, 0.85];
const SLIPPER = { A: 0.17, B: 0.335, h1: 0.56, h2: 0.7 } as const;
/** Seconds: she rises first, wheels, gives a little in the knees, stands, and fades. */
const REIS = 0.32, STÅ = 0.4, HVIL = 1.1, BORTE = 0.4;
const ORD = ["hånd", "hånd", "fot", "fot"] as const, HVEM = ["h1", "h2", "A", "B"] as const;
const N_PUNKT = 121;

/** Something on the mat that the hips must be able to reach: how far out from the hips it is fastened, along the back and across it, and how long it may be. */
interface Hold { langs: number; tvers: number; x: number; minst: number; mest: number; /** How far the line across gives way towards lying level, upside down: shoulders lift towards the hands they stand on. */ gir?: number; /** Not how long, but right over the place, and only as a wish: how strong. */ over?: number }
const gitt = (v: number, gir = 0) => v + (Math.PI - v) * gir;
/**
 * The calmest way for the hips and the lean together: as little push and pull as can be, near the lean that was measured, while an arm that
 * carries is straight and a foot on the mat can be reached. Least squares, a few steps of Gauss and Newton; each moment only knows the two
 * beside it, so the sums stay small. First and last it stands still where `gjett` says.
 */
function rolig(gjett: readonly (readonly [number, number, number])[], hold: readonly (readonly Hold[])[], dt: number): [number, number, number][] {
  const n = gjett.length, m = n * 3, B = 9, TRYKK = 1 / (dt * dt), VEKT = [1, 1, 0.3] as const, LEAN = 14, RUNDER = 60;
  const q = gjett.flat(), fast = (i: number) => i < 2 || i > n - 3;
  for (let runde = 0; runde < RUNDER; runde++) {
    // Loose at first and then firm, so that it does not lock itself in a poor way round.
    const FAST = 9000 * Math.min(1, 0.02 * 1.18 ** runde);
    // The lower half of the matrix, one band: a[r * B + (r - c)].
    const a = new Float64Array(m * B), g = new Float64Array(m);
    const legg = (ledd: readonly (readonly [number, number])[], rest: number) => { for (const [r, u] of ledd) { g[r] -= u * rest; for (const [c, w] of ledd) if (c <= r) a[r * B + r - c] += u * w; } };
    for (let i = 1; i < n - 1; i++) for (const k of [0, 1, 2] as const) { const w = VEKT[k] * TRYKK, r = i * 3 + k; legg([[r - 3, w], [r, -2 * w], [r + 3, w]], w * (q[r - 3] - 2 * q[r] + q[r + 3])); }
    for (let i = 0; i < n; i++) {
      const r = i * 3, v = q[r + 2], o = opp(v), f = tvers(v);
      legg([[r + 2, LEAN]], LEAN * (v - gjett[i][2]));
      for (const h of hold[i]) {
        if (h.over) { legg([[r, h.over], [r + 2, h.over * h.langs * o[1]]], h.over * (q[r] + h.langs * o[0] - h.x)); continue; }
        const gir = h.gir ?? 0, w = gitt(v, gir), fw = tvers(w), ow = opp(w), tv = h.tvers * (1 - gir);
        const x = q[r] + h.langs * o[0] + h.tvers * fw[0] - h.x, y = q[r + 1] + h.langs * o[1] + h.tvers * fw[1], d = Math.hypot(x, y) || 1e-6, feil = d - klem(d, h.minst, h.mest);
        if (feil) legg([[r, (FAST * x) / d], [r + 1, (FAST * y) / d], [r + 2, (FAST * (x * (h.langs * f[0] - tv * ow[0]) + y * (h.langs * f[1] - tv * ow[1]))) / d]], FAST * feil);
      }
    }
    for (let r = 0; r < m; r++) a[r * B] = fast(Math.floor(r / 3)) ? 1e15 : a[r * B] + 1;
    // Cholesky, down and up again.
    for (let r = 0; r < m; r++) for (let c = Math.max(0, r - B + 1); c <= r; c++) {
      let u = a[r * B + r - c];
      for (let k = Math.max(0, r - B + 1); k < c; k++) u -= a[r * B + r - k] * a[c * B + c - k];
      a[r * B + r - c] = c === r ? Math.sqrt(u) : u / a[c * B];
    }
    for (let r = 0; r < m; r++) { let u = g[r]; for (let k = Math.max(0, r - B + 1); k < r; k++) u -= a[r * B + r - k] * g[k]; g[r] = u / a[r * B]; }
    for (let r = m - 1; r >= 0; r--) { let u = g[r]; for (let k = r + 1; k < Math.min(m, r + B); k++) u -= a[k * B + k - r] * g[k]; g[r] = u / a[r * B]; }
    let mest = 0; for (let r = 0; r < m; r++) mest = Math.max(mest, Math.abs(g[r]));
    const steg = Math.min(1, 0.12 / mest); for (let r = 0; r < m; r++) q[r] += steg * g[r];
    if (mest < 1e-5 && FAST === 9000) break;
  }
  return Array.from({ length: n }, (_, i) => [q[i * 3], q[i * 3 + 1], q[i * 3 + 2]]);
}

/** `h`: 1 is the finished wheel with the legs up, 0 the low one round a ring, where she bends at the hips and the feet pass close to the mat. */
function hjul(id: KlippId, h: number): Klipp {
  const m = (lavt: number, høyt: number) => bland(lavt, høyt, h), hele = m(2, 2.2);
  const A0 = 0, B0 = 0.5, MB = m(0.56, 0.6), F1 = MB + m(0.34, 0.39), F2 = F1 + m(0.36, 0.45), MA = F2 + m(0.34, 0.41), SB = MA + m(0.34, 0.39);
  const lean = kurve([[0, 0], [0.12, m(34, 40)], [0.3, m(98, 114)], [0.43, m(156, 160)], [0.52, 184], [0.66, 232], [0.85, 308], [1, 360]]);
  // She turns towards the line as she reaches down, and out of it again.
  const bred = kurve([[0, 1], [0.13, 0.66], [0.3, 0.42], [0.44, 0.94], [0.53, 1], [0.66, 0.9], [0.85, 0.6], [1, 1]]);
  const kort = kurve([[0, 1], [0.12, 1], [0.3, m(0.94, 1)], [0.44, m(0.8, 1)], [0.53, m(0.74, 1)], [0.66, m(0.8, 1)], [0.85, m(0.95, 1)], [1, 1]]);
  const start: Punkt = [0.25, 0.565], slutt: Punkt = [(MA + SB) / 2, 0.565];
  const sk = (t: number) => L.skulder * (0.35 + 0.65 * bred(t)), hf = (t: number) => L.hofte * bred(t), r = (t: number) => L.rygg * kort(t), gir = kurve([[0, 0], [0.18, 0], [0.42, 0.6], [0.57, 0.6], [0.8, 0], [1, 0]]);

  const tider = Array.from({ length: N_PUNKT }, (_, i) => i / (N_PUNKT - 1));
  const vei = rolig(
    tider.map((t) => { const u = myk(t); return [bland(start[0], slutt[0], u), 0.565 + m(0.05, 0.2) * Math.sin(Math.PI * u), rad(lean(t))]; }),
    tider.map((t) => {
      const k: Hold[] = [], arm = (s: number, x: number) => k.push({ langs: r(t), tvers: s * sk(t), gir: gir(t), x, minst: L.arm * 0.985, mest: L.arm * 0.997 }), bein = (s: number, x: number, minst: number) => k.push({ langs: 0, tvers: s * hf(t), x, minst, mest: BEIN * 0.985 });
      if (t <= SLIPPER.A) bein(-1, A0, 0.5);
      if (t >= 0.1 && t <= SLIPPER.B) bein(1, MB, m(0.4, 0.5));
      if (t >= LANDER[2]) bein(-1, MA, m(0.4, 0.5));
      if (t >= LANDER[3]) bein(1, SB, 0.5);
      if (t >= LANDER[0] && t <= SLIPPER.h1) arm(1, F1);
      if (t >= LANDER[1] && t <= SLIPPER.h2) arm(-1, F2);
      if (t >= LANDER[1] && t <= SLIPPER.h1) k.push({ langs: r(t), tvers: 0, x: (F1 + F2) / 2, minst: 0, mest: 0, over: 16 });
      return k;
    }),
    hele / (N_PUNKT - 1),
  );
  const kropp3 = [0, 1, 2].map((k) => glatt(vei.map((p) => p[k]))), hofter = (t: number): Punkt => [kropp3[0](t), kropp3[1](t)], v = (t: number) => kropp3[2](t);

  /** Where a leg or an arm is fastened. */
  const feste = (n: Lem) => (t: number): Punkt => { const p = hofter(t), o = opp(v(t)), bein = n === "A" || n === "B", f = tvers(bein ? v(t) : gitt(v(t), gir(t))), l = bein ? 0 : r(t), s = (n === "B" || n === "h1" ? 1 : -1) * (bein ? hf(t) : sk(t)); return [p[0] + l * o[0] + s * f[0], p[1] + l * o[1] + s * f[1]]; };
  /**
   * A swing through the air, seen from where the limb is fastened: which way it points (0 is to our right, 90 is up) and how long it is.
   * It leaves the mat and comes down to it at the speed it has there anyway, so nothing jerks. `fra`, `til`: the mat, or the way it points when it starts or ends in the air.
   */
  const sving = (n: Lem, t0: number, t1: number, fra: number | { x: number }, til: number | { x: number }, mellom: readonly (readonly [number, number, number])[], lengde = 0.427) => {
    const f = feste(n), se = (t: number, x: number): [number, number] => { const p = f(t); return [(Math.atan2(-p[1], x - p[0]) * 180) / Math.PI, Math.hypot(x - p[0], p[1])]; }, D = 0.004;
    const ende = (t: number, hva: number | { x: number }, nær: number, d: number): { g: number; l: number; gf: number; lf: number } => {
      if (typeof hva === "number") return { g: hva, l: lengde, gf: 0, lf: 0 };
      const a = se(t, hva.x), b = se(t + d, hva.x), hel = 360 * Math.round((nær - a[0]) / 360);
      return { g: a[0] + hel, l: a[1], gf: (((b[0] - a[0] + 540) % 360) - 180) / d, lf: (b[1] - a[1]) / d };
    };
    const a = ende(t0, fra, mellom[0][1], -D), b = ende(t1, til, mellom[mellom.length - 1][1], D);
    const g = kurve([[t0, a.g], ...mellom.map((k) => [k[0], k[1]] as const), [t1, b.g]], a.gf, b.gf), l = kurve([[t0, a.l], ...mellom.map((k) => [k[0], k[2]] as const), [t1, b.l]], a.lf, b.lf);
    // It comes down from above: until it lands it is kept a little over the mat, and the elbow or the knee gives way for it.
    return (t: number): Punkt => { const p = f(t), w = rad(g(t)), over = 0.4 * Math.min(typeof fra === "number" ? 1 : t - t0, typeof til === "number" ? 1 : t1 - t), q = Math.sin(w) < -0.05 ? Math.min(l(t), Math.max(0.1, (over - p[1]) / Math.sin(w))) : l(t); return [p[0] + q * Math.cos(w), Math.max(0, p[1] + q * Math.sin(w))]; };
  };
  const høyt = m(0.44, 0.592), midt_ = m(0.5, 0.592), ARM = 0.427;
  const luft = {
    A: sving("A", SLIPPER.A, LANDER[2], { x: A0 }, { x: MA }, [[0.3, 164, midt_], [0.5, 64, høyt]]),
    B: sving("B", SLIPPER.B, LANDER[3], { x: MB }, { x: SB }, [[0.5, -218, høyt], [0.68, -304, midt_]]),
    h1ned: sving("h1", 0, LANDER[0], 52, { x: F1 }, [[0.14, 14, ARM]]), h1opp: sving("h1", SLIPPER.h1, 1, { x: F1 }, 52 - 360, [[0.76, -166, ARM]]),
    h2ned: sving("h2", 0, LANDER[1], 128, { x: F2 }, [[0.14, 66, ARM], [0.3, -30, ARM]]), h2opp: sving("h2", SLIPPER.h2, 1, { x: F2 }, 128 - 360, [[0.86, -196, ARM]]),
  };
  const ende: Record<Lem, (t: number) => Punkt> = {
    A: (t) => (t <= SLIPPER.A ? [A0, 0] : t < LANDER[2] ? luft.A(t) : [MA, 0]),
    // The front foot steps out a little first.
    B: (t) => (t < 0.1 ? [bland(B0, MB, myk(t / 0.1)), 0.03 * Math.sin(Math.PI * myk(t / 0.1))] : t <= SLIPPER.B ? [MB, 0] : t < LANDER[3] ? luft.B(t) : [SB, 0]),
    h1: (t) => (t < LANDER[0] ? luft.h1ned(t) : t <= SLIPPER.h1 ? [F1, 0] : luft.h1opp(t)),
    h2: (t) => (t < LANDER[1] ? luft.h2ned(t) : t <= SLIPPER.h2 ? [F2, 0] : luft.h2opp(t)),
  };
  /** She looks at the mat where her hands go, from the moment she reaches for it, and at us again when she stands. */
  const ser = kurve([[0, 0], [0.13, 1], [0.7, 1], [0.92, 0], [1, 0]]);
  // A knee bends the way she is turned: to our right as she steps out, to our left as she comes down again, and at us while she stands. Upside down they go out to the sides.
  const kneA = kurve([[0, 0], [0.12, 0.85], [0.3, 1], [0.46, m(-0.75, -1)], [0.86, -0.9], [1, 0]]), kneB = kurve([[0, 0], [0.12, 0.85], [0.3, 1], [0.58, m(0.75, 1)], [0.76, -1], [0.86, -0.9], [1, 0]]);
  /** `løft`: up on the toes, or a give in the knees; `reist`: how far the arms are lifted from the star to the ears. */
  const iHjulet = (t: number, løft = 0, reist = 0): Stilling => {
    const p = hofter(t), P: Punkt = [p[0], p[1] + løft], v_ = v(t), hode: Punkt = [p[0] + opp(v_)[0] * (r(t) + L.hals), p[1] + opp(v_)[1] * (r(t) + L.hals)], dx = (F1 + F2) / 2 - hode[0], dy = -hode[1], d = Math.hypot(dx, dy) || 1, s = ser(t);
    const hånd = (n: "h1" | "h2"): Punkt => { const q = ende[n](t); if (!reist && !løft) return q; const a = feste(n)(t), side = n === "h1" ? 1 : -1, g = rad(90 - side * bland(38, 14, reist)); return [a[0] + ARM * Math.cos(g), a[1] + løft + ARM * Math.sin(g)]; };
    return kropp(P, v_, bred(t), kort(t), { A: ende.A(t), B: ende.B(t), h1: hånd("h1"), h2: hånd("h2") }, [(dx / d) * s, (dy / d) * s], { A: kneA(t), B: kneB(t), h1: -1, h2: 1 }, undefined, { skulder: gitt(v_, gir(t)), hofte: v_, hode: v_ }, t < 0.5 ? 1 : -1);
  };
  const ferdig = REIS + hele;
  return {
    id, tid: ferdig + STÅ + HVIL + BORTE, borte: BORTE, fra: -0.32, til: SB + 0.32, høy: 1.5,
    slag: LANDER.map((t, i) => ({ t: REIS + t * hele, hvem: HVEM[i], ord: ORD[i], x: [F1, F2, MA, SB][i] })),
    stilling(t) {
      // A star; up on the toes, arms a little up; the wheel; a give in the knees; and a star again.
      if (t < REIS) { const u = Math.sin((Math.PI * t) / REIS) ** 2; return iHjulet(0, 0.02 * u, u * 0.6); }
      if (t <= ferdig) return iHjulet((t - REIS) / hele);
      return iHjulet(1, -0.036 * Math.sin(Math.PI * klem((t - ferdig) / STÅ)) ** 2);
    },
  };
}

// ── hands that carry ────────────────────────────────────────────────
/** On all fours, towards our right: knees forwards, elbows back. */
const FIRE = { A: 1, B: 1, h1: -1, h2: -1 } as const;
/** Seen from the side: how much of the shoulders' width shows, and it lies along the mat; then both arms can be straight. */
const SMAL = 0.12, FRA_SIDEN = (v: number, hode: number) => ({ skulder: 0, hofte: v, hode });
/** Bear walk: the hips high, the legs nearly straight, one hand and the other foot at a time. */
function bjørn(): Klipp {
  const runde = 1.5, steg = 0.4, runder = 3, tid = runde * runder + BORTE;
  /** `fase`: when in the round it moves; `x0`: where it stands under her. */
  const lem = (fase: number, x0: number, løft: number) => (t: number): Punkt => {
    const u = t / runde - fase, k = Math.floor(u), d = u - k, s = d < 0.42 ? myk(d / 0.42) : 1;
    return [x0 + steg * (k + s - 0.71 + fase), d < 0.42 ? løft * Math.sin((Math.PI * d) / 0.42) : 0];
  };
  const H1 = lem(0, 0.62, 0.07), H2 = lem(0.5, 0.62, 0.07), A = lem(0.06, 0.17, 0.06), B = lem(0.56, 0.17, 0.06);
  return {
    id: "bjørn", tid, borte: BORTE, slag: [], fra: -0.35, til: steg * runder + 0.95, høy: 0.95,
    stilling(t) {
      // The shoulders go over the hand that stands, as on a stilt: highest right above it.
      const v = rad(113 + 1.5 * Math.sin((2 * Math.PI * t) / runde)), o = opp(v), x = 0.454 + (steg * t) / runde, y = 0.4155 + 0.0075 * Math.cos(4 * Math.PI * (t / runde - 0.71));
      return kropp([x - L.rygg * o[0], y - L.rygg * o[1]], v, 0.16, 1, { A: A(t), B: B(t), h1: H1(t), h2: H2(t) }, [0.75, -0.65], FIRE, SMAL, FRA_SIDEN(v, rad(74)));
    },
  };
}
/** Hare jump: both hands first, then both feet after them, not as far. */
function hare(): Klipp {
  const hopp = 1.7, langt = 0.5, antall = 3, NED = 0.3, SLIPP = 0.72, AV = 0.4, PÅ = 0.68, hender = 0.62;
  // One jump: squat, reach, hands down, the hips up over them, feet down behind the hands, and up from the hands again.
  const px = kurve([[0, 0], [0.18, 0.05], [0.36, 0.26], [0.56, 0.44], [0.72, 0.47], [1, langt]]), py = kurve([[0, 0.3], [0.14, 0.3], [0.36, 0.44], [0.54, 0.6], [0.72, 0.36], [0.86, 0.29], [1, 0.3]]), lean = kurve([[0, 32], [0.18, 54], [0.34, 108], [0.54, 150], [0.72, 92], [1, 32]]);
  const t = Array.from({ length: 86 }, (_, i) => i / 85), vei = rolig(t.map((u) => [px(u), py(u), rad(lean(u))]), t.map((u) => {
    const k: Hold[] = [];
    if (u >= NED && u <= SLIPP) k.push({ langs: L.rygg, tvers: 0, x: hender, minst: L.arm * 0.984, mest: L.arm * 0.994 });
    if (u >= 0.42 && u <= 0.6) k.push({ langs: L.rygg, tvers: 0, x: hender - 0.02, minst: 0, mest: 0, over: 40 });
    if (u <= AV || u >= PÅ) k.push({ langs: 0, tvers: 0, x: u <= AV ? 0.02 : 0.02 + langt, minst: 0.27, mest: BEIN * 0.93 });
    return k;
  }), hopp / 85);
  const x = glatt(vei.map((p) => p[0])), y = glatt(vei.map((p) => p[1])), v = glatt(vei.map((p) => p[2]));
  const fram = (u: number) => (u < NED ? bland(hender - 0.2, hender, myk(u / NED)) : u <= SLIPP ? hender : bland(hender, hender - 0.2 + langt, myk((u - SLIPP) / (1 - SLIPP)))), høyt = kurve([[0, 0.3], [0.1, 0.32], [NED, 0]]), opp_ = kurve([[SLIPP, 0], [0.92, 0.27], [1, 0.3]]);
  const hånd = (u: number, d: number): Punkt => [fram(u) + d, u < NED ? høyt(u) : u <= SLIPP ? 0 : opp_(u)];
  const fot = (u: number, d: number): Punkt => { const w = klem((u - AV) / (PÅ - AV)); return [bland(0.02, 0.02 + langt, myk(w)) + d, 0.2 * Math.sin(Math.PI * myk(w))]; };
  return {
    id: "hare", tid: hopp * antall + 0.3 + BORTE, borte: BORTE, fra: -0.4, til: langt * antall + 0.75, høy: 1.05,
    slag: Array.from({ length: antall }, (_, k): Slag[] => [{ t: hopp * (k + NED), hvem: "h1", to: true, ord: "hender", x: langt * k + hender + 0.03 }, { t: hopp * (k + PÅ), hvem: "B", to: true, ord: "føtter", x: langt * (k + 1) + 0.05 }]).flat(),
    stilling(t) {
      const k = Math.min(antall - 1, Math.floor(t / hopp)), u = klem(t / hopp - k), dx = langt * k, fl = (p: Punkt): Punkt => [p[0] + dx, p[1]];
      return kropp([x(u) + dx, y(u)], v(u), 0.16, 1, { A: fl(fot(u, -0.03)), B: fl(fot(u, 0.03)), h1: fl(hånd(u, 0.016)), h2: fl(hånd(u, -0.016)) }, [0.8, -0.45], FIRE, SMAL, FRA_SIDEN(v(u), v(u) * 0.66));
    },
  };
}
/** From side to side: the hands stand, one on each side of the line, and both feet jump over it with bent legs. Seen from the front. */
function side(): Klipp {
  const vei = 0.95, par = 3, X = 1.1, ut = 0.36, bredt = 0.15, arm = L.arm * 0.985;
  /** -1 is on our left of the line, 1 on our right; she stands a while on each side. */
  const hvor = (t: number) => { const k = Math.floor(t / vei), u = myk((t / vei - k - 0.3) / 0.6); return (k % 2 ? 1 : -1) * (1 - 2 * u); };
  return {
    id: "side", tid: vei * 2 * par, borte: 0, fra: X - 0.95, til: X + 0.95, høy: 0.95,
    slag: Array.from({ length: par * 2 }, (_, k): Slag => ({ t: vei * (k + 0.9), hvem: "B", to: true, ord: "hopp", x: X + (k % 2 ? -ut : ut) })),
    stilling(t) {
      // The shoulders stay level over the hands, so that the arms are straight all the way; the hips swing over from them. She leans towards us, and we see her back short.
      const s = hvor(((t % (vei * 2)) + vei * 2) % (vei * 2)), høyt = 1 - s * s, v = rad(180 + 62 * s), kort = 0.6 + 0.12 * høyt, f = (d: number): Punkt => [X + ut * s + d, 0.27 * høyt ** 1.3], o = opp(v);
      const N: Punkt = [X + 0.02 * s, Math.sqrt(arm * arm - (L.skulder - bredt + 0.02) ** 2)];
      return kropp([N[0] - L.rygg * kort * o[0], N[1] - L.rygg * kort * o[1]], v, 1, kort, { A: f(0.055), B: f(-0.055), h1: [X - bredt, 0], h2: [X + bredt, 0] }, [0, -0.8], { A: s, B: s, h1: -1, h2: 1 }, 1, { skulder: Math.PI, hofte: rad(180 + 24 * s), hode: rad(180 + 8 * s) });
    },
  };
}

const LAG: Record<KlippId, () => Klipp> = { bjørn, hare, side, lavt: () => hjul("lavt", 0), mellom: () => hjul("mellom", 0.5), hjul: () => hjul("hjul", 1) };
const laget = new Map<KlippId, Klipp>();
/** A clip is worked out the first time it is asked for. */
export function klipp(id: KlippId): Klipp { let k = laget.get(id); if (!k) laget.set(id, (k = LAG[id]())); return k; }
