/**
 * Turnmatta: how the figure moves in the exercises beside the wheel (docs/research/42). Pure, no page. The body is turnkropp.ts.
 *
 * A hand or a foot that carries stands still, and the arms that carry are straight: so the hips are led along a way, and
 * the shoulders are where a straight arm from the hand that stands and the back from the hips meet (skuldre).
 * All of it is our own drawing, worked out from what the sources say in words (note 42, §5). No coach has looked at it.
 */
import { BAK, FIRE, FRA_SIDEN, L, SMAL, bland, gang, klem, kropp, kurve, myk, opp, rad, type Klipp, type KlippId, type Lem, type Punkt, type Slag, type Stilling } from "./turnkropp.ts";

/** An arm that carries, and a leg that does: as good as straight. */
const ARM = L.arm * 0.998, BEIN = 0.5985;
const BORTE = 0.4, SIDE = 0.16;
type Ender = Readonly<Record<Lem, Punkt>>;

/** Where a round `a` about `p` and a round `b` about `q` meet: to the left of the way from `p` to `q`, that is above it when it goes to our right. */
function kryss(p: Punkt, a: number, q: Punkt, b: number): Punkt {
  const dx = q[0] - p[0], dy = q[1] - p[1], ekte = Math.hypot(dx, dy) || 1e-6, d = klem(ekte, Math.abs(a - b) + 1e-6, a + b - 1e-6), c = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - c * c));
  return [p[0] + (dx * c - dy * h) / ekte, p[1] + (dy * c + dx * h) / ekte];
}
/** How the back leans when it goes from `P` to `N`. */
const lent = (P: Punkt, N: Punkt) => Math.atan2(N[0] - P[0], N[1] - P[1]);
const lengde = (a: Punkt, b: Punkt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const hopp = (t: number, t0: number, t1: number) => klem((t - t0) / (t1 - t0));
/** From 0 to 1 and back again: up from `a` to `b`, down from `c` to `d`. */
const oppNed = (t: number, a: number, b: number, c: number, d: number) => myk(hopp(t, a, b)) * (1 - myk(hopp(t, c, d)));
/** One, two, three, from a moment on. */
const TRE = (fra: number, s = 0.9) => [fra, fra + s, fra + 2 * s];

/** A movement, and the room it needs: found by going through it. */
function klippAv(id: KlippId, tid: number, borte: number, stilling: (t: number) => Stilling, mer: { slag?: readonly Slag[]; tell?: readonly number[]; bak?: number; foran?: number; over?: number } = {}): Klipp {
  let v = Infinity, h = -Infinity, o = 0;
  for (let t = 0; t <= tid - borte; t += 1 / 20) { const s = stilling(t); for (const p of [s.P, s.N, s.hode, ...(["A", "B", "h1", "h2"] as const).flatMap((n) => [s[n].k, s[n].e])]) { v = Math.min(v, p[0]); h = Math.max(h, p[0]); o = Math.max(o, p[1]); } }
  const fra = v - 0.22 - (mer.bak ?? 0), til = h + 0.22 + (mer.foran ?? 0);
  return { id, tid, borte, slag: mer.slag ?? [], fra, til, høy: o + 0.16 + (mer.over ?? 0), stilling, ...(mer.tell ? { tell: { x: til - 0.17, t: mer.tell } } : {}) };
}
/** Seen from the side, turned to our right. `hode`: how the head leans, radians. */
const fraSiden = (P: Punkt, v: number, e: Ender, hode: number, blikk: Punkt, bøy: Readonly<Record<Lem, number>> = FIRE, skulder: number = SMAL): Stilling => kropp(P, v, SIDE, 1, e, blikk, bøy, skulder, { ...FRA_SIDEN(v, hode), hofte: 0 });
/** Two that stand beside each other, seen from the side: a little apart. */
const par = (x: number, y = 0, d = 0.02): [Punkt, Punkt] => [[x - d, y], [x + d, y]];

// ── krabbegang: the belly up ────────────────────────────────────────
/** The table: sit with the hands behind, and lift the seat until the belly is flat. */
function bord(): Klipp {
  const H: Punkt = [0, 0], F = 0.66, ned: Punkt = [0.237, 0.088], oppe: Punkt = [0.356, 0.338], tid = 5.6;
  return klippAv("bord", tid, 0, (t) => {
    const u = oppNed(t, 0.4, 1.3, 4.3, 5.2), P: Punkt = [bland(ned[0], oppe[0], u), bland(ned[1], oppe[1], u)], N = kryss(H, ARM, P, L.rygg), v = lent(P, N), [a, b] = par(F), [h2, h1] = par(0, 0, SMAL * L.skulder);
    return fraSiden(P, v, { A: a, B: b, h1, h2 }, rad(bland(-8, -42, u)), [bland(0.85, 0.6, u), bland(0.05, 0.4, u)]);
  }, { tell: TRE(1.5), over: 0.12, foran: 0.24 });
}
/** The walk: feet first, one hand and the other foot at a time, and the seat off the mat all the way. */
function krabbe(): Klipp {
  const runde = 1.5, steg = 0.28, runder = 3, lem = gang(runde, steg), x0 = 0.2, N0 = x0 - BAK * steg, v = rad(-62), fot = N0 + L.rygg * Math.sin(rad(62)) + 0.33 + BAK * steg;
  const H1 = lem(0, x0, 0.05), H2 = lem(0.5, x0, 0.05), A = lem(0.06, fot, 0.07), B = lem(0.56, fot, 0.07);
  return klippAv("krabbe", runde * runder + BORTE, BORTE, (t) => {
    // The shoulders go over the hand that stands, as on a stilt: highest right above it.
    const N: Punkt = [N0 + (steg * t) / runde, 0.4243 + 0.0036 * Math.cos(4 * Math.PI * (t / runde - 0.71))], v_ = v + rad(1.5) * Math.sin((4 * Math.PI * t) / runde), o = opp(v_);
    return fraSiden([N[0] - L.rygg * o[0], N[1] - L.rygg * o[1]], v_, { A: A(t), B: B(t), h1: H1(t), h2: H2(t) }, rad(-26), [0.75, 0.25]);
  });
}

// ── larve: stiff as a plank ─────────────────────────────────────────
/** From the ankle to the toes; how high the ankle is on the toes in a plank; and which way the foot points when the ankle is so high and the toes are on the mat. */
const FOT = 0.092, HÆL = 0.085, påTå = (hæl: number): Punkt => { const n = klem(hæl / FOT); return [Math.sqrt(1 - n * n), -n]; };
/** The plank: from the heel to the neck in one line, and the hands under the shoulders. */
const PLANKE_H = 0.888, plankeN = kryss([0, HÆL], BEIN + L.rygg, [PLANKE_H, 0], ARM), plankeP: Punkt = [(plankeN[0] * BEIN) / (BEIN + L.rygg), HÆL + ((plankeN[1] - HÆL) * BEIN) / (BEIN + L.rygg)];
/**
 * The shoulders, when the hips are at `P` and the hands stand at `x1` and `x2`: a straight arm from the hand that is farthest off. The shoulder on the side that reaches goes a little with it.
 */
function skuldre(P: Punkt, x1: number, x2: number): { N: Punkt; skulder: number } {
  const sk = klem(((x1 - x2) / 2) * 0.8, -0.05, 0.05), N1 = kryss(P, L.rygg, [x1 - sk, 0], ARM), N2 = kryss(P, L.rygg, [x2 + sk, 0], ARM);
  return { N: lengde([N1[0] - sk, N1[1]], [x2, 0]) <= ARM + 1e-6 ? N1 : N2, skulder: sk / L.skulder };
}
/** Up from the knees into a plank, hold it, and down again. */
function planke(): Klipp {
  const knær: Punkt = [0.5, 0.272], tid = 5.4;
  return klippAv("planke", tid, 0, (t) => {
    const u = oppNed(t, 0.5, 1.2, 4.2, 4.9), P: Punkt = [bland(knær[0], plankeP[0], u), bland(knær[1], plankeP[1], u)], { N } = skuldre(P, PLANKE_H, PLANKE_H), v = lent(P, N), [a, b] = par(0, HÆL, 0.012), [h2, h1] = par(PLANKE_H, 0, SMAL * L.skulder);
    return { ...fraSiden(P, v, { A: a, B: b, h1, h2 }, v + rad(6), [0.65, -0.6]), tå: { A: påTå(HÆL), B: påTå(HÆL) } };
  }, { tell: TRE(1.4), over: 0.1 });
}
/** Bend down, walk out with the hands to a plank, and walk after with the feet. */
function larve(): Klipp {
  const STÅ = 0.35, BØY = 1, UT = 1.9, HOLD = 0.8, INN = 2.4, NÆR = 0.5, langt = PLANKE_H - NÆR, runde = UT + HOLD + INN, runder = 2, start = STÅ + BØY;
  /** Steps in turn, each at its time: two that walk, never both in the air. */
  const skritt = (n: number, tid: number) => (hvem: 0 | 1) => (t: number): Punkt => {
    const s = tid / n, til = (k: number) => Math.min(1, Math.max(0, k + 1) / (n - 1)) * langt;
    let x = 0, y = 0;
    for (let k = hvem; k < n; k += 2) { const u = hopp(t, k * s, (k + 1) * s), fra = k < 2 ? 0 : til(k - 2); if (u <= 0) break; x = bland(fra, til(k), myk(u)); y = u < 1 ? 0.045 * Math.sin(Math.PI * u) : 0; }
    return [x, y];
  };
  const hånd = skritt(7, UT), fot = skritt(12, INN), h1 = hånd(0), h2 = hånd(1), fA = fot(0), fB = fot(1), HOFT = 0.735, PLANK_Q = lengde(plankeP, [PLANKE_H, 0]);
  /** The hips follow the hands out, and lag a little behind the foot that is farthest back when they come in again. */
  const ut = kurve([[0, 0], [0.12, 0.02], [0.9, 0.97], [1, 1]]), inn = kurve([[0, 0], [0.08, 0], [0.14, 0.03], [0.95, 0.95], [1, 1]]);
  const bukk = (hender: number, føtter: number): { P: Punkt; s: number } => { const s = klem((hender - føtter - NÆR) / langt), hæl = HÆL * myk(s * 1.3 - 0.3); return { P: kryss([føtter, hæl], bland(0.586, BEIN, s), [hender, 0], bland(HOFT, PLANK_Q, s ** 1.15)), s }; };
  const iRunden = (t: number, dx: number): Stilling => {
    const u = hopp(t, 0, UT), w = hopp(t, UT + HOLD, runde), a = fA(t - UT - HOLD), b = fB(t - UT - HOLD), H1 = h1(t), H2 = h2(t), { P, s } = bukk(NÆR + langt * ut(u), langt * inn(w));
    const hæl = HÆL * myk(s * 1.3 - 0.3), { N, skulder } = skuldre(P, NÆR + H1[0], NÆR + H2[0]), v = lent(P, N), f = (p: Punkt, d: number): Punkt => [p[0] + dx + d, p[1] + hæl], flytt = (p: Punkt): Punkt => [NÆR + p[0] + dx, p[1]];
    const tå = påTå(hæl);
    return { ...fraSiden([P[0] + dx, P[1]], v, { A: f(a, -0.012), B: f(b, 0.012), h1: flytt(H1), h2: flytt(H2) }, v + rad(bland(-18, 6, s)), [bland(0.45, 0.65, s), bland(-0.75, -0.6, s)], FIRE, skulder), ...(hæl > 0.002 ? { tå: { A: tå, B: tå } } : {}) };
  };
  const stå: Punkt = [-0.01, 0.59], nede = iRunden(0, 0), vNede = lent(nede.P, nede.N), gNede = Math.atan2(-nede.N[1], NÆR - nede.N[0]);
  return klippAv("larve", start + runde * runder + 0.3 + BORTE, BORTE, (t) => {
    if (t >= start) { const k = Math.min(runder - 1, Math.floor((t - start) / runde)); return iRunden(Math.min(runde, t - start - k * runde), langt * k); }
    // Down from standing: the back bends over, and the arms hang until the hands reach the mat.
    const u = myk(hopp(t, STÅ, start)), P: Punkt = [bland(stå[0], nede.P[0], u), bland(stå[1], nede.P[1], u)], v = bland(rad(3), vNede, u), o = opp(v), N: Punkt = [P[0] + L.rygg * o[0], P[1] + L.rygg * o[1]], g = bland(rad(-86), gNede, u), h: Punkt = [N[0] + ARM * Math.cos(g), Math.max(0, N[1] + ARM * Math.sin(g))];
    return fraSiden(P, v, { A: [-0.012, 0], B: [0.012, 0], h1: h, h2: h }, v + rad(bland(0, -18, u)), [bland(0.85, 0.45, u), bland(0, -0.75, u)], FIRE, 0);
  });
}

// ── stork: on one leg ───────────────────────────────────────────────
/** One foot to the other knee, arms out. Seen from the front. */
function stork(): Klipp {
  const tid = 5.6, FOT = -0.07;
  return klippAv("stork", tid, 0, (t) => {
    const u = oppNed(t, 0.5, 1.4, 4.4, 5.1), w = myk(u * 1.7), vugg = u * Math.sin(t * 2.6) * rad(0.5), v = rad(-2.5) * w + vugg, P: Punkt = [bland(0, FOT + 0.052, w), 0.592];
    // The arms come up and out; the foot goes in and up along the other leg.
    const sk = (s: 1 | -1): Punkt => [P[0] + L.rygg * Math.sin(v) + s * L.skulder * Math.cos(v), P[1] + L.rygg * Math.cos(v) - s * L.skulder * Math.sin(v)], arm = (s: 1 | -1): Punkt => { const a = sk(s), g = rad(bland(-78, 6, myk(u * 1.25))) - s * vugg * 3; return [a[0] + s * ARM * Math.cos(g), a[1] + ARM * Math.sin(g)]; };
    const løft = myk(hopp(u, 0.12, 1)), B: Punkt = [bland(-FOT, FOT + 0.075, løft), 0.315 * løft];
    // The foot that is lifted is in front of the other knee, where she can see it.
    return { ...kropp(P, v, 1, 1, { A: [FOT, 0], B, h1: arm(1), h2: arm(-1) }, [0, 0.05], { A: 0, B: myk(løft * 3), h1: -0.3, h2: 0.3 }), nær: 1 };
  }, { tell: TRE(1.6) });
}
/** The arrow: lean forwards with the arms ahead, and the free leg goes up behind in line with the back. Seen from the side. */
function pil(): Klipp {
  const tid = 5.8, LEN = rad(64);
  return klippAv("pil", tid, 0, (t) => {
    const u = oppNed(t, 0.5, 1.6, 4.4, 5.3), v = LEN * u, P: Punkt = [-0.05 * u, 0.592], fri = bland(0.592, BEIN, myk(u * 1.5 - 0.3)), o = opp(v), N: Punkt = [P[0] + L.rygg * o[0], P[1] + L.rygg * o[1]], g = bland(rad(-86), Math.PI / 2 - LEN - rad(17), myk(u * 1.15)), h = (d: number): Punkt => [N[0] + d + ARM * Math.cos(g), N[1] + ARM * Math.sin(g)];
    return fraSiden(P, v, { A: [0, 0], B: [P[0] - fri * o[0] + 0.02 * (1 - u), P[1] - fri * o[1]], h1: h(0.014), h2: h(-0.014) }, v * 0.36, [0.9, -0.05 * u], { A: 1, B: 0.4, h1: -0.3, h2: -0.3 });
  }, { tell: TRE(1.8), foran: 0.3 });
}

// ── strekkhopp: and land softly ─────────────────────────────────────
/** One moment of standing, bending or jumping, as seen from her own side: forwards and up. `dreid`: half turns, 0 towards our right, 1 towards our left, by way of us. */
interface Stå { hofte: Punkt; lent: number; hånd: Punkt; /** How far the heel is lifted from the toes, 0 to 1, and how high the toes are off the mat. */ hæl?: number; luft?: number; dreid?: number }
function stå(o: Stå): Stilling {
  const g = Math.PI * (o.dreid ?? 0), c = Math.cos(g), s = Math.sin(g), v = o.lent * c, r = opp(o.lent), z = o.hæl ?? 0, heis = rad(68) * z, y = (o.luft ?? 0) + FOT * Math.sin(heis), fram = FOT * (1 - Math.cos(heis)), mot = c >= 0 ? 1 : -1, bred = SIDE + (1 - SIDE) * s, smal = SMAL + (1 - SMAL) * s;
  const x = (fram: number, ut: number) => fram * c + ut * s + Math.sign(ut) * 0.014 * (1 - s), N: Punkt = [o.hofte[0] + L.rygg * r[0], o.hofte[1] + L.rygg * r[1]], h = (ut: number): Punkt => [x(N[0] + o.hånd[0], ut), N[1] + o.hånd[1]], f = (ut: number): Punkt => [x(fram, ut), y];
  const st = kropp([o.hofte[0] * c, o.hofte[1]], v, bred, 1, { A: f(-0.07), B: f(0.07), h1: h(0.16), h2: h(-0.16) }, [0.88 * c, 0], { A: c, B: c, h1: -c, h2: -c }, smal, { skulder: v * s, hofte: v, hode: v * 0.4 }, mot);
  // The toes stay where they are while the heel comes up; off the mat the foot points down.
  if (!z) return st;
  const g_ = heis + (Math.PI / 2 - heis) * myk((o.luft ?? 0) / 0.06), tå: Punkt = [Math.cos(g_) * c, -Math.sin(g_)]; return { ...st, tå: { A: tå, B: tå } };
}
/** Standing at ease; a bent knee, hands on the handlebars; crouched to jump; stretched. Hands are seen from the neck. */
const RETT: Stå = { hofte: [0, 0.592], lent: rad(2), hånd: [0.04, -0.42] }, MOTOR: Stå = { hofte: [-0.105, 0.53], lent: rad(16), hånd: [0.385, -0.1] }, KLAR: Stå = { hofte: [-0.135, 0.475], lent: rad(27), hånd: [-0.24, -0.33] };
const mellom = (a: Stå, b: Stå, u: number): Stå => { const m = (p: Punkt, q: Punkt): Punkt => [bland(p[0], q[0], u), bland(p[1], q[1], u)]; const ga = Math.atan2(a.hånd[1], a.hånd[0]), gb = Math.atan2(b.hånd[1], b.hånd[0]), g = bland(ga, gb, u), l = bland(Math.hypot(...a.hånd), Math.hypot(...b.hånd), u); return { hofte: m(a.hofte, b.hofte), lent: bland(a.lent, b.lent, u), hånd: [l * Math.cos(g), l * Math.sin(g)] }; };
/** The motorcycle: how to land, tried without a jump. */
const motor = (): Klipp => klippAv("motor", 5, 0, (t) => stå(mellom(RETT, MOTOR, oppNed(t, 0.5, 1.1, 4, 4.6))), { tell: TRE(1.3), foran: 0.15, bak: 0.15 });
/** When, in one jump: arms up, down to crouch, off the mat, back on it, landed, and up again. */
const H = { arm: 0.5, klar: 1.02, av: 1.34, ned: 1.74, land: 2.04, still: 3.8, opp: 4.3, slutt: 4.6 } as const, HØYT = 0.2, PÅ_TÆRNE: Stå = { hofte: [0.048, 0.592 + FOT * Math.sin(rad(68))], lent: 0, hånd: [0, 0.424] };
/** The arms have a clock of their own: up in front, down and back, and up again with the jump, so that they are at the ears on top of it. */
const armen = kurve([[0, -85], [0.08, -85], [H.arm, 72], [H.klar - 0.02, -112], [H.av + 0.16, 86], [H.ned, 60], [H.land, -14], [H.still, -14], [H.opp, -85], [H.slutt, -85]]), armlengde = kurve([[0, 0.424], [H.ned, 0.424], [H.land, 0.4], [H.still, 0.4], [H.opp, 0.424], [H.slutt, 0.424]]);
/** `dreid`: how she is turned before the jump and after it. */
function ettHopp(t: number, fra = 0, til = 0): Stilling {
  const g = rad(armen(t)), l = armlengde(t), armer = { hånd: [l * Math.cos(g), l * Math.sin(g)] as Punkt };
  if (t < H.klar) return stå({ ...mellom(RETT, KLAR, myk(hopp(t, H.arm - 0.05, H.klar))), ...armer, dreid: fra });
  if (t < H.av) { const u = hopp(t, H.klar, H.av); return stå({ ...mellom(KLAR, PÅ_TÆRNE, u * u * (2.2 - 1.2 * u)), ...armer, hæl: myk((u - 0.45) / 0.55), dreid: fra }); }
  // In the air she is long, and falls as anything does.
  if (t < H.ned) { const u = hopp(t, H.av, H.ned), høyt = 4 * HØYT * u * (1 - u); return stå({ ...PÅ_TÆRNE, hofte: [PÅ_TÆRNE.hofte[0], PÅ_TÆRNE.hofte[1] + høyt], ...armer, hæl: 1, luft: høyt, dreid: bland(fra, til, myk(u)) }); }
  // The balls of the feet first, then the heels, and the knees give way.
  return stå({ ...(t > H.still ? mellom(MOTOR, RETT, myk(hopp(t, H.still, H.opp))) : mellom(PÅ_TÆRNE, MOTOR, 1 - (1 - hopp(t, H.ned, H.land)) ** 2.2)), ...armer, hæl: 1 - myk(hopp(t, H.ned, H.ned + 0.16)), dreid: til });
}
const LAND = (t: number): Slag => ({ t, hvem: "B", to: true, ord: "mykt", x: 0 });
/** Straight up, and still when she lands. */
const strekk = (): Klipp => klippAv("hopp", H.slutt, 0, (t) => ettHopp(t), { slag: [LAND(H.ned)], foran: 0.15, bak: 0.15 });
/** The same with half a turn in the air, and then back again. */
const vending = (): Klipp => klippAv("vending", 2 * H.slutt, 0, (t) => (t < H.slutt ? ettHopp(t, 0, 1) : ettHopp(t - H.slutt, 1, 0)), { slag: [LAND(H.ned), LAND(H.slutt + H.ned)] });

// ── eselspark: the hips over the hands ──────────────────────────────
/** On hands and feet with the hips high; one leg goes up behind in line with the back, and then the other. */
function hund(): Klipp {
  const h = 0.7, P = kryss([0, 0], 0.588, [h, 0], 0.777), { N } = skuldre(P, h, h), v = lent(P, N), runde = 5.2, bak = Math.atan2(-Math.cos(v), -Math.sin(v)) - 2 * Math.PI;
  const bein = (u: number, x: number): Punkt => { const g0 = Math.atan2(-P[1], x - P[0]), g = bland(g0, bak, u), l = bland(Math.hypot(P[1], x - P[0]), BEIN, u); return u <= 0 ? [x, 0] : [P[0] + l * Math.cos(g), P[1] + l * Math.sin(g)]; };
  return klippAv("hund", 2 * runde, 0, (t) => {
    const k = Math.floor(t / runde) % 2, u = oppNed(t % runde, 0.5, 1.4, 4.1, 4.9), [a, b] = par(0), [h2, h1] = par(h, 0, SMAL * L.skulder);
    return fraSiden(P, v, { A: k ? a : bein(u, a[0]), B: k ? bein(u, b[0]) : b, h1, h2 }, v - rad(22), [0.4, -0.75], { ...FIRE, A: k ? 1 : 1 - u, B: k ? 1 - u : 1 });
  }, { tell: [...TRE(1.6, 0.8), ...TRE(runde + 1.6, 0.8)], foran: 0.22 });
}
/** Small jumps with both feet while the hands carry: low, then a little higher, and down without a sound. */
function esel(): Klipp {
  const h = 0.55, runde = 1.7, NED = 0.62, AV = 0.86, PÅ = 1.44, høyder = [0.13, 0.19, 0.25], ro = kryss([0, 0], 0.535, [h, 0], 0.772);
  return klippAv("esel", runde * høyder.length + 0.4 + BORTE, BORTE, (t) => {
    const k = Math.min(høyder.length - 1, Math.floor(t / runde)), u = t - k * runde, høyt = høyder[k], m = høyt / 0.25, luft = hopp(u, AV, PÅ), sving = Math.sin(Math.PI * luft);
    // Down in the knees, up over the hands, and down again with bent knees.
    const x = kurve([[0, ro[0]], [0.3, ro[0]], [NED, ro[0] - 0.025], [1.14, bland(ro[0], 0.28, 0.45 + 0.55 * m)], [1.56, ro[0] + 0.01], [runde, ro[0]]])(u), y = kurve([[0, ro[1]], [0.3, ro[1]], [NED, ro[1] - 0.075], [1.12, ro[1] + 0.055 + 0.09 * m], [1.54, ro[1] - 0.045], [runde, ro[1]]])(u);
    const P: Punkt = [x, y], { N } = skuldre(P, h, h), v = lent(P, N), fot = (d: number): Punkt => [d - 0.06 * m * sving, høyt * sving ** 1.15], [h2, h1] = par(h, 0, SMAL * L.skulder), s = fraSiden(P, v, { A: fot(-0.02), B: fot(0.02), h1, h2 }, v - rad(22), [0.4, -0.75]);
    return s;
  }, { slag: høyder.map((_, k): Slag => ({ t: runde * k + PÅ, hvem: "B", to: true, ord: "mykt", x: 0.03 })), foran: 0.25 });
}

export const MER: Record<Exclude<KlippId, "bjørn" | "hare" | "side" | "lavt" | "mellom" | "hjul">, () => Klipp> = { bord, krabbe, planke, larve, stork, pil, motor, hopp: strekk, vending, hund, esel };
