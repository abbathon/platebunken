/**
 * Turnmatta: the drawing. A child in red and blue on a mat, seen a little from above, and nothing of anybody we know.
 * What moves is turnfigur.ts; here is only how it looks at one moment, so a still picture and a film are the same.
 */
import { klipp, type Klipp, type KlippId, type Lem, type Punkt, type Stilling } from "./turnfigur.ts";

type C = CanvasRenderingContext2D;
/** One colour for each of the four that land, the same on the mat, on her, and on the keys. */
export const FARGE = ["#d9443a", "#e0a100", "#3a72d8", "#2c9560"] as const;
const HUD = "#f2bb94", HUD_F = "#d99d76", TRØYE = "#e4574c", TRØYE_F = "#bf4038", BUKSE = "#3c68c4", BUKSE_F = "#2c4f9c", HÅR = "#6b3f22", HÅR_F = "#54301a";
/** A thing that is near and one that is far: the farther, the darker, but only when we see her from the side. */
const tone = (a: string, b: string, u: number): string => { const n = (s: string, i: number) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16), w = Math.max(0, Math.min(1, u)); return `rgb(${[0, 1, 2].map((i) => Math.round(n(a, i) + (n(b, i) - n(a, i)) * w)).join(" ")})`; };
/** The line round a colour: the same, darker. */
const kant = (f: string): string => { const n = f[0] === "#" ? [1, 3, 5].map((i) => parseInt(f.slice(i, i + 2), 16)) : f.match(/\d+/g)!.map(Number); return `rgb(${n.map((x, i) => Math.round(x * 0.62 + [44, 18, 10][i] * 0.38)).join(" ")})`; };
const mellom = (a: Punkt, b: Punkt, u: number): Punkt => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], vei = (a: Punkt, b: Punkt): Punkt => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
const myk = (u: number) => { const x = Math.max(0, Math.min(1, u)); return x * x * (3 - 2 * x); };

/** Round at both ends, thicker at one than at the other. */
function kapsel(c: C, a: Punkt, ra: number, b: Punkt, rb: number): void {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]), g = Math.atan2(b[1] - a[1], b[0] - a[0]);
  c.beginPath();
  if (d <= Math.abs(ra - rb)) { const [p, r] = ra > rb ? [a, ra] : [b, rb]; c.arc(p[0], p[1], r, 0, 7); return; }
  const v = Math.acos((ra - rb) / d);
  c.arc(a[0], a[1], ra, g + v, g - v + 2 * Math.PI); c.arc(b[0], b[1], rb, g - v, g + v); c.closePath();
}
type Del = readonly [a: Punkt, ra: number, b: Punkt, rb: number];
/** Several rounds as one thing of one colour: the line goes round all of it, and not across the knee. */
function form(c: C, f: string, ...deler: readonly Del[]): void {
  c.lineWidth = 0.016; c.strokeStyle = kant(f); for (const d of deler) { kapsel(c, ...d); c.stroke(); }
  c.fillStyle = f; for (const d of deler) { kapsel(c, ...d); c.fill(); }
}
function fyll(c: C, f: string): void { c.lineWidth = 0.016; c.strokeStyle = kant(f); c.stroke(); c.fillStyle = f; c.fill(); }
/** The light round a hand, a foot or an arm. */
function lysrand(c: C, f: string, b: number): void { c.save(); c.lineWidth = b; c.strokeStyle = f; c.lineJoin = "round"; c.stroke(); c.restore(); }

export interface FigurValg {
  /** A hand or a foot that has just landed, and its colour. */
  lys?: { hvem: readonly Lem[]; farge: string; styrke: number };
  /** The arms that carry are lit, for the cue "strake armer". */
  armer?: string;
  alfa?: number;
}
/** She herself. `c` is set so that one is one length of hers, and up is up. `før` is where she was a moment ago: the hair is still there. */
export function tegnFigur(c: C, s: Stilling, før: Stilling, valg: FigurValg = {}): void {
  c.save(); c.globalAlpha *= valg.alfa ?? 1; c.lineJoin = c.lineCap = "round";
  const smal = 1 - s.bred, side = (n: Lem) => (n === "B" || n === "h1" ? 1 : -1), langt = (n: Lem) => (side(n) === s.nær ? 0 : smal), på = (n: Lem) => s[n].e[1] < 0.004;

  // What has landed is drawn over the rest of the limb, in its colour and with a light round it.
  const landet = (n: Lem, d: Del): void => { const l = valg.lys?.hvem.includes(n) ? valg.lys : null; if (!l) return; kapsel(c, ...d); c.save(); c.globalAlpha *= 0.45 * l.styrke; lysrand(c, l.farge, 0.085); c.restore(); form(c, tone(HUD, l.farge, l.styrke), d); };
  const lår = (n: "A" | "B"): Del => [s[n].r, 0.074, mellom(s[n].r, s[n].k, 0.62), 0.064];
  const bein = (n: "A" | "B"): void => {
    const b = s[n];
    // Flat on the mat, or stretched out from the shin in the air.
    const egen = s.tå?.[n], ned = egen ? 0 : 1 - myk(b.e[1] / 0.1), skinn = egen ?? vei(b.k, b.e), ut: Punkt = [Math.max(-1, Math.min(1, side(n) * s.bred * 0.9 + s.mot * smal * 1.3)), 0], tå: Punkt = [ut[0] * ned + skinn[0] * (1 - ned), ut[1] * ned + skinn[1] * (1 - ned)], lengde = 0.03 + 0.062 * Math.max(Math.hypot(...tå), 0.3), t = vei([0, 0], tå);
    const fot: Del = [[b.e[0] - t[0] * 0.018, b.e[1] + 0.026 * ned], 0.03, [b.e[0] + t[0] * lengde, b.e[1] + t[1] * lengde + 0.02 * ned], 0.021];
    form(c, tone(HUD, HUD_F, langt(n)), fot, [b.k, 0.046, b.e, 0.029], [b.r, 0.066, b.k, 0.047]); landet(n, fot);
  };
  const arm = (n: "h1" | "h2"): void => {
    const a = s[n], u = langt(n), d = vei(a.k, a.e);
    // The palm lies flat on the mat; in the air it goes on from the arm.
    const ned = 1 - myk(a.e[1] / 0.08), hånd: Del = [[a.e[0] - 0.022 * ned, a.e[1] + 0.022 * ned], 0.029, [a.e[0] + 0.032 * ned + d[0] * 0.03 * (1 - ned), a.e[1] + 0.017 * ned + d[1] * 0.03 * (1 - ned)], 0.024];
    const under: Del = [a.k, 0.034, mellom(a.k, a.e, 0.94), 0.024], over: Del = [a.r, 0.043, a.k, 0.034];
    if (valg.armer && på(n)) for (const x of [under, over]) { kapsel(c, ...x); lysrand(c, valg.armer, 0.062); }
    form(c, tone(HUD, HUD_F, u), hånd, under, over); landet(n, hånd);
    form(c, tone(TRØYE, TRØYE_F, 0.25 + 0.75 * u), [a.r, 0.053, mellom(a.r, a.k, 0.56), 0.046]);
  };
  const kropp = (): void => {
    const ho = [s.A.r, s.B.r] as const, sk = [s.h2.r, s.h1.r] as const, midje = [mellom(ho[0], sk[0], 0.42), mellom(ho[1], sk[1], 0.42)] as const, inn = mellom(midje[0], midje[1], 0.5);
    // The shirt: over the shoulders, in at the waist, out over the hips.
    c.beginPath(); c.moveTo(...sk[0]); c.lineTo(...sk[1]); c.quadraticCurveTo(...mellom(midje[1], inn, 0.12), ...mellom(ho[1], sk[1], 0.12)); c.lineTo(...mellom(ho[0], sk[0], 0.12)); c.quadraticCurveTo(...mellom(midje[0], inn, 0.12), ...sk[0]); c.closePath();
    c.lineWidth = 0.12; c.strokeStyle = kant(TRØYE); c.stroke(); c.lineWidth = 0.104; c.strokeStyle = c.fillStyle = TRØYE; c.stroke(); c.fill();
  };
  const hode = (): void => {
    const h = s.hode, o: Punkt = [Math.sin(s.hv), Math.cos(s.hv)], t: Punkt = [Math.cos(s.hv), -Math.sin(s.hv)], R = 0.106;
    form(c, tone(HUD, HUD_F, 0.55), [s.N, 0.036, mellom(s.N, h, 0.6), 0.034]);
    // The tail hangs from the back of the head, and stays a little behind.
    const bort: Punkt = [-s.blikk[0], -s.blikk[1] * 0.4], fest: Punkt = [h[0] + o[0] * R * 0.62 + (bort[0] * 0.75 + t[0] * 0.5 * s.bred) * R, h[1] + o[1] * R * 0.62 + (bort[1] * 0.75 + t[1] * 0.5 * s.bred) * R];
    const drag: Punkt = [(før.hode[0] - h[0]) * 1.5, (før.hode[1] - h[1]) * 1.5 - 0.11], len = Math.hypot(...drag) || 1, ende: Punkt = [fest[0] + (drag[0] / len) * 0.17, Math.max(0.03, fest[1] + (drag[1] / len) * 0.17)], bue: Punkt = [fest[0] + o[0] * 0.04 + bort[0] * 0.06 + (drag[0] / len) * 0.06, fest[1] + o[1] * 0.04 + bort[1] * 0.05 + (drag[1] / len) * 0.06];
    c.beginPath(); c.moveTo(...fest); c.quadraticCurveTo(...bue, ...ende); c.lineWidth = 0.066; c.strokeStyle = HÅR_F; c.stroke(); c.beginPath(); c.moveTo(...fest); c.quadraticCurveTo(...bue, ...mellom(bue, ende, 0.8)); c.lineWidth = 0.05; c.strokeStyle = HÅR; c.stroke();
    c.beginPath(); c.arc(...fest, 0.024, 0, 7); fyll(c, TRØYE);
    c.translate(...h); c.rotate(-s.hv);
    // Her own up is up from here on. Where she looks, turned the same way.
    const ca = Math.cos(s.hv), sa = Math.sin(s.hv), bx = s.blikk[0] * ca - s.blikk[1] * sa, by = s.blikk[0] * sa + s.blikk[1] * ca;
    c.beginPath(); c.arc(0, 0.004, R, 0, 7); fyll(c, HÅR);
    const fx = bx * 0.042, fy = by * 0.026 - 0.012;
    c.save(); c.beginPath(); c.arc(0, 0.004, R - 0.004, 0, 7); c.clip();
    c.beginPath(); c.ellipse(fx, fy, 0.083, 0.088, 0, 0, 7); c.fillStyle = HUD; c.fill();
    // The fringe.
    c.beginPath(); c.ellipse(fx * 0.8, fy + 0.074, 0.1, 0.045, 0, 0, 7); c.fillStyle = HÅR; c.fill();
    const ex = fx + bx * 0.03, ey = fy + by * 0.02 + 0.004;
    for (const n of [-1, 1]) { const b = 1 - Math.max(0, n * bx) * 0.35; c.beginPath(); c.ellipse(ex + n * 0.03 * (1 - Math.abs(bx) * 0.25), ey, 0.0095 * b, 0.0125, 0, 0, 7); c.fillStyle = "#33231c"; c.fill(); c.beginPath(); c.ellipse(ex + n * 0.049 * (1 - Math.abs(bx) * 0.3), ey - 0.026, 0.0125, 0.008, 0, 0, 7); c.fillStyle = "rgb(228 87 76 / .28)"; c.fill(); }
    c.beginPath(); c.arc(ex, ey - 0.02, 0.022, Math.PI + 0.45, -0.45); c.lineWidth = 0.0075; c.strokeStyle = "#a3453a"; c.stroke(); c.restore();
    c.rotate(s.hv); c.translate(-h[0], -h[1]);
  };
  // The shirt hangs over the shorts; only on all fours, seen right from the side, is the near leg in front of it.
  const nærB = s.nær === 1, fire = s.bred < 0.3, nær = nærB ? "B" : "A", fjern = nærB ? "A" : "B", hofter: Del = [s.A.r, 0.075, s.B.r, 0.075];
  bein(fjern); if (!fire) bein(nær); form(c, tone(BUKSE, BUKSE_F, smal), lår(fjern)); form(c, BUKSE, ...(fire ? [] : [lår(nær)]), hofter);
  arm(nærB ? "h2" : "h1"); kropp(); hode(); if (fire) { bein(nær); form(c, BUKSE, lår(nær)); } arm(nærB ? "h1" : "h2");
  c.restore();
}

/** What is taped on the mat: a ring, a bow or a line. `null`: nothing but the mat. */
export type Teip = "ring" | "bue" | "strek" | "kort" | null;
export interface Utsnitt { b: number; h: number; /** Pixels to one length of hers. */ m: number; /** Where 0 on the mat is, and how high up the line she goes along. */ x0: number; y0: number; /** The first hand is the right one: everything goes the other way. */ snudd: boolean }
/** How much a length into the mat is seen, against one along it. */
const DYBDE = 0.3;
/** What lies in front of her line: the rest of the mat, and the word at a place. */
const UNDER = 0.26;
/** So that the whole movement is in the picture, with the mat in front of it. */
export function utsnitt(k: Klipp, b: number, h: number, snudd: boolean, luft = 0.1): Utsnitt {
  const m = Math.min(b / (k.til - k.fra + luft * 2), h / (k.høy + UNDER + 0.04)), midt = (k.fra + k.til) / 2;
  return { b, h, m, x0: b / 2 - midt * m, y0: h - Math.max(0.17 * h, UNDER * m), snudd };
}
const speil = (c: C, u: Utsnitt): void => { if (u.snudd) { c.translate(u.b, 0); c.scale(-1, 1); } };

/** Where the tape goes: how far in on the mat it is at x, for the ring and the bow. */
const tapeY = (teip: Teip, x: number, midt: number): number => { const r = teip === "ring" ? 1.35 : teip === "bue" ? 3.1 : 0; if (!r) return 0; const d = Math.min(r, Math.abs(x - midt)); return r - Math.sqrt(r * r - d * d); };
/** The mat, what is taped on it, and the four places. It stands still, so it is drawn once. */
export function tegnMatte(c: C, u: Utsnitt, k: Klipp, teip: Teip): void {
  c.save(); speil(c, u);
  const X = (x: number) => u.x0 + x * u.m, Y = (z: number) => u.y0 - z * DYBDE * u.m, midt = (k.fra + k.til) / 2, bak = 0.52, fram = -0.42, v = (k.fra - 0.02), h = (k.til + 0.02);
  const kant = (z: number, x: number) => X(midt + (x - midt) * (1 - z * 0.1));
  c.lineJoin = "round";
  // Its thickness, and a shadow on the floor.
  const tykk = 0.075 * u.m;
  c.fillStyle = "rgb(30 16 6 / .22)"; c.beginPath(); c.ellipse(X(midt), Y(fram) + tykk + 0.01 * u.m, ((h - v) / 2) * u.m * 1.05, 0.05 * u.m, 0, 0, 7); c.fill();
  c.beginPath(); c.moveTo(kant(fram, v), Y(fram)); c.lineTo(kant(fram, h), Y(fram)); c.lineTo(kant(fram, h), Y(fram) + tykk); c.lineTo(kant(fram, v), Y(fram) + tykk); c.closePath(); c.fillStyle = "#24705f"; c.strokeStyle = "#24705f"; c.lineWidth = 0.02 * u.m; c.fill(); c.stroke();
  c.beginPath(); c.moveTo(kant(bak, v), Y(bak)); c.lineTo(kant(bak, h), Y(bak)); c.lineTo(kant(fram, h), Y(fram)); c.lineTo(kant(fram, v), Y(fram)); c.closePath();
  const g = c.createLinearGradient(0, Y(bak), 0, Y(fram)); g.addColorStop(0, "#358f7b"); g.addColorStop(1, "#45a892"); c.fillStyle = g; c.strokeStyle = g; c.fill(); c.stroke();
  c.save(); c.clip();
  // The seams, and the tape.
  c.strokeStyle = "rgb(10 60 50 / .22)"; c.lineWidth = Math.max(1, 0.008 * u.m); for (const w of [1 / 3, 2 / 3]) { const x = v + (h - v) * w; c.beginPath(); c.moveTo(kant(bak, x), Y(bak)); c.lineTo(kant(fram, x), Y(fram)); c.stroke(); }
  if (teip) {
    c.strokeStyle = "rgb(255 250 225 / .92)"; c.lineWidth = 0.034 * u.m; c.lineCap = "butt"; c.beginPath();
    if (teip === "kort") { c.moveTo(kant(bak - 0.1, midt), Y(bak - 0.1)); c.lineTo(kant(fram + 0.06, midt), Y(fram + 0.06)); }
    else if (teip === "strek") { c.moveTo(X(k.fra + 0.05), Y(0)); c.lineTo(X(k.til - 0.05), Y(0)); }
    else for (let i = 0; i <= 60; i++) { const x = k.fra - 0.2 + ((k.til - k.fra + 0.4) * i) / 60, y = Y(tapeY(teip, x, midt)); if (i) c.lineTo(X(x), y); else c.moveTo(X(x), y); }
    c.stroke();
  }
  c.restore(); c.restore();
}

/** A hand or a foot, drawn on the mat, seen flat. */
function avtrykk(c: C, hånd: boolean, r: number): void {
  c.beginPath();
  if (hånd) {
    c.ellipse(0, 0, r * 0.52, r * 0.55, 0, 0, 7); c.fill(); c.lineCap = "round"; c.lineWidth = r * 0.24;
    for (const [g, l] of [[-0.62, 1.05], [-0.22, 1.25], [0.16, 1.22], [0.55, 1.02], [1.45, 0.92]]) { c.beginPath(); c.moveTo(Math.sin(g) * r * 0.4, -Math.cos(g) * r * 0.4); c.lineTo(Math.sin(g) * r * l, -Math.cos(g) * r * l); c.stroke(); }
  } else {
    c.ellipse(0, r * 0.62, r * 0.36, r * 0.42, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(-r * 0.04, -r * 0.25, r * 0.46, r * 0.62, 0, 0, 7); c.fill();
    for (const [x, y, q] of [[-0.42, -0.98, 0.17], [-0.12, -1.1, 0.14], [0.13, -1.06, 0.13], [0.34, -0.93, 0.12], [0.5, -0.74, 0.11]]) { c.beginPath(); c.arc(x * r, y * r, q * r, 0, 7); c.fill(); }
  }
}

export interface BildeValg {
  teip: Teip;
  /** What the cue is about, shown on her: arms that carry, a line from the heel to the neck, the belly going up, a place to look at. */
  vis: "armer" | "slag" | "langt" | "spark" | "linje" | "mage" | "blikk" | null;
  /** 0 to 1: how much of her is there, as she fades out and in. */
  alfa?: number;
  /** Words at the places. */
  ord?: boolean;
}
/** The marks, the shadow, she, and what the cue is about. Everything but the mat. */
export function tegnBilde(c: C, u: Utsnitt, k: Klipp, t: number, valg: BildeValg): void {
  const s = k.stilling(t), før = k.stilling(Math.max(0, t - 0.08)), alfa = valg.alfa ?? 1, midt = (k.fra + k.til) / 2, X = (x: number) => u.x0 + x * u.m, Y = (z: number) => u.y0 - z * DYBDE * u.m, fire = k.slag.length === 4;
  // The last one that landed, and how freshly.
  let siste = -1; for (let i = 0; i < k.slag.length; i++) if (t >= k.slag[i].t - 1e-6) siste = i;
  const nå = siste >= 0 ? k.slag[siste] : null, friskt = nå ? 1 - myk((t - nå.t - 0.22) / 0.3) : 0, farge = (i: number) => (fire ? FARGE[i] : FARGE[k.slag[i].hvem[0] === "h" ? 0 : 2]);
  const der = (i: number) => ({ x: X(k.slag[i].x), y: Y(fire ? tapeY(valg.teip, k.slag[i].x, midt) - 0.13 : -0.13) });
  c.save(); speil(c, u);
  if (fire) k.slag.forEach((sl, i) => {
    const p = der(i), r = 0.076 * u.m, har = i <= siste && alfa > 0.5;
    c.save(); c.translate(p.x, p.y); c.scale(1, 0.6); if (sl.hvem[0] !== "h") c.rotate(i === 2 ? -0.5 : 0.5);
    c.globalAlpha = har ? 1 : 0.42; c.fillStyle = c.strokeStyle = har ? farge(i) : "#0f3f36"; avtrykk(c, sl.hvem[0] === "h", r * (har && i === siste ? 1 + 0.25 * friskt : 1)); c.restore();
  });
  // Her shadow: right under her, and paler the higher she is.
  const lavest = Math.min(s.P[1], s.N[1]), luft = Math.min(...(["A", "B", "h1", "h2"] as const).map((n) => s[n].e[1])), krymp = 1 - 0.55 * myk(luft / 0.28); c.save(); c.globalAlpha = alfa * (0.3 - 0.12 * Math.min(1, lavest)) * (0.55 + 0.45 * krymp); c.fillStyle = "#06251e"; c.beginPath(); c.ellipse(X((s.P[0] + s.N[0]) / 2), Y(0.02), 0.34 * krymp * u.m, 0.06 * krymp * u.m, 0, 0, 7); c.fill(); c.restore();

  c.save(); c.translate(u.x0, u.y0); c.scale(u.m, -u.m); c.globalAlpha = alfa;
  if (valg.vis === "langt" && fire) langt(c, k, t); if (valg.vis === "spark") spark(c, k, t); if (valg.vis === "linje") linje(c, s); if (valg.vis === "blikk") blikk(c, k, s);
  tegnFigur(c, s, før, { lys: nå && friskt > 0 ? { hvem: nå.to ? (nå.hvem[0] === "h" ? ["h1", "h2"] : ["A", "B"]) : [nå.hvem], farge: farge(siste), styrke: friskt } : undefined, armer: valg.vis === "armer" ? "#ffd34d" : undefined });
  if (valg.vis === "mage") mage(c, s);
  c.restore(); c.restore();
  if (valg.ord !== false) tall(c, u, k, t, alfa);
  // The word, right by the place, the right way round whichever way she goes.
  if (valg.ord !== false && nå && friskt > 0 && alfa > 0.5) {
    const p = der(siste), x = u.snudd ? u.b - p.x : p.x, størr = 0.115 * u.m; c.save(); c.globalAlpha = Math.min(1, friskt * 1.6); c.font = `800 ${størr}px Lexend, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
    const br = c.measureText(nå.ord).width + størr * 0.9, y = p.y + 0.115 * u.m; c.fillStyle = farge(siste); c.beginPath(); c.roundRect(x - br / 2, y - størr * 0.72, br, størr * 1.44, størr * 0.72); c.fill(); c.fillStyle = siste === 1 && fire ? "#2b1d00" : "#fff"; c.fillText(nå.ord, x, y + størr * 0.05); c.restore();
  }
}
/** One, two, three, on the mat in front of her while she holds still. */
function tall(c: C, u: Utsnitt, k: Klipp, t: number, alfa: number): void {
  const n = k.tell?.t.findLastIndex((x) => t >= x) ?? -1; if (n < 0 || alfa < 0.5) return;
  const siden = t - k.tell!.t[n], a = Math.min(1, siden / 0.08) * (1 - myk((siden - 0.72) / 0.15)); if (a <= 0) return;
  const x = u.x0 + k.tell!.x * u.m, r = 0.1 * u.m * (1 + 0.2 * (1 - myk(siden / 0.18))); c.save(); c.globalAlpha = a; c.fillStyle = "#14223b"; c.beginPath(); c.arc(u.snudd ? u.b - x : x, u.y0 + 0.07 * u.m, r, 0, 7); c.fill();
  c.fillStyle = "#fff"; c.font = `800 ${r * 1.3}px Lexend, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(String((n % 3) + 1), u.snudd ? u.b - x : x, u.y0 + 0.07 * u.m + r * 0.07); c.restore();
}
/** "Stiv som en planke": a light along her, as long as heel, hip and neck are in one line. */
function linje(c: C, s: Stilling): void {
  const a = s.A.e, b = s.N, av = Math.abs((b[0] - a[0]) * (s.P[1] - a[1]) - (b[1] - a[1]) * (s.P[0] - a[0])) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1), u = 1 - myk((av - 0.006) / 0.018);
  if (u <= 0 || s.v < 0.9 || s.v > 1.5) return;
  const d = vei(a, b); c.save(); c.globalAlpha *= 0.85 * u; c.lineCap = "round"; c.lineWidth = 0.235; c.strokeStyle = "#ffd34d"; c.beginPath(); c.moveTo(a[0] + d[0] * 0.03, a[1] + d[1] * 0.03 + 0.03); c.lineTo(...b); c.stroke(); c.restore();
}
/** "Magen mot taket": an arrow up from the belly, the clearer the flatter she lies. */
function mage(c: C, s: Stilling): void {
  const u = myk((Math.abs(Math.sin(s.v)) - 0.55) / 0.35); if (u <= 0) return;
  const p = mellom(s.P, s.N, 0.36), y = p[1] + 0.13, o = 0.2 * u; c.save(); c.globalAlpha *= u; c.strokeStyle = c.fillStyle = "#ffd34d"; c.lineWidth = 0.042; c.lineCap = "round"; c.beginPath(); c.moveTo(p[0], y); c.lineTo(p[0], y + o); c.stroke(); c.beginPath(); c.moveTo(p[0], y + o + 0.075); c.lineTo(p[0] - 0.065, y + o - 0.01); c.lineTo(p[0] + 0.065, y + o - 0.01); c.closePath(); c.fill(); c.restore();
}
/** "Se på én ting": a spot in front of her, and the way there from her eyes. From the front it is we she looks at, and then there is nothing to draw. */
function blikk(c: C, k: Klipp, s: Stilling): void {
  if (s.bred > 0.5) return;
  const til: Punkt = [k.til - 0.14, 0.5], fra: Punkt = [s.hode[0] + 0.15, s.hode[1]], d = vei(fra, til); c.save(); c.strokeStyle = c.fillStyle = "#ffd34d"; c.lineWidth = 0.016; c.lineCap = "round"; c.setLineDash([0.001, 0.045]); c.lineWidth = 0.02; c.beginPath(); c.moveTo(...fra); c.lineTo(til[0] - d[0] * 0.08, til[1] - d[1] * 0.08); c.stroke(); c.setLineDash([]); c.beginPath(); c.arc(...til, 0.045, 0, 7); c.fill(); c.lineWidth = 0.014; c.beginPath(); c.arc(...til, 0.075, 0, 7); c.stroke(); c.restore();
}
/** "Nå langt fram": from the front foot to the first hand, while she reaches. */
function langt(c: C, k: Klipp, t: number): void {
  const t1 = k.slag[0].t, fra = k.stilling(t1).B.e[0] + 0.12, til = k.slag[0].x - 0.09, u = myk((t - t1 + 0.55) / 0.5), bort = 1 - myk((t - t1 - 0.15) / 0.3);
  if (u <= 0 || bort <= 0 || til <= fra) return;
  const her = fra + (til - fra) * u, y = 0.05; c.save(); c.globalAlpha *= bort; c.lineWidth = 0.016; c.strokeStyle = "#ffd34d"; c.beginPath(); c.ellipse(k.slag[0].x, -0.04, 0.13 - 0.03 * u, (0.13 - 0.03 * u) * 0.42, 0, 0, 7); c.stroke(); c.strokeStyle = c.fillStyle = "#ffd34d"; c.lineWidth = 0.03; c.lineCap = "round"; c.beginPath(); c.moveTo(fra, y); c.lineTo(her - 0.03, y); c.stroke(); c.beginPath(); c.moveTo(her + 0.035, y); c.lineTo(her - 0.045, y + 0.055); c.lineTo(her - 0.045, y - 0.055); c.closePath(); c.fill(); c.restore();
}
/** "Spark mot taket": the way the first leg goes, from the mat and up. */
function spark(c: C, k: Klipp, t: number): void {
  const t0 = k.slag[0].t - 0.3, t1 = k.slag[1].t + 0.12, til = Math.min(t, t1), bort = 1 - myk((t - t1 - 0.2) / 0.35);
  if (til <= t0 || bort <= 0) return;
  // One shape, thin where the foot left the mat and thick where it is now.
  const n = Math.max(3, Math.ceil((til - t0) / 0.02)), p = Array.from({ length: n + 1 }, (_, i) => k.stilling(t0 + ((til - t0) * i) / n).A.e), kant_ = (s: 1 | -1) => p.map((q, i): Punkt => { const d = vei(p[Math.max(0, i - 1)], p[Math.min(n, i + 1)]), b = 0.004 + (0.02 * i) / n; return [q[0] - s * d[1] * b, q[1] + s * d[0] * b]; });
  c.save(); c.globalAlpha *= bort * 0.9; c.fillStyle = "#ffcf3f"; c.beginPath(); [...kant_(1), ...kant_(-1).reverse()].forEach((q, i) => (i ? c.lineTo(...q) : c.moveTo(...q))); c.closePath(); c.fill(); c.restore();
}

/** A small still of a movement, for its card. */
export function tegnKort(c: C, b: number, h: number, id: KlippId, t: number, snudd: boolean): void {
  const s = klipp(id).stilling(t), alle: Punkt[] = [s.hode, s.P, ...(["A", "B", "h1", "h2"] as const).flatMap((n) => [s[n].k, s[n].e])], x = alle.map((p) => p[0]), y = alle.map((p) => p[1]), v = Math.min(...x) - 0.13, o = Math.max(...y) + 0.13, br = Math.max(...x) + 0.13 - v, m = Math.min(b / br, h / (o + 0.05));
  c.save(); if (snudd) { c.translate(b, 0); c.scale(-1, 1); } c.translate((b - br * m) / 2 - v * m, h - 0.05 * m); c.scale(m, -m);
  c.beginPath(); c.moveTo(v, -0.012); c.lineTo(v + br, -0.012); c.lineWidth = 0.03; c.lineCap = "round"; c.strokeStyle = "#45a892"; c.stroke(); tegnFigur(c, s, s); c.restore();
}
