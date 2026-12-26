/**
 * Kryssord: how the words are laid (note 41 §2). Pure: the same words and the same seed give the same crossword.
 *
 * One word is put down, then again and again the word and the place that cross the most and grow the least, with a little
 * noise from the seed. That is done some `tries` times and the best is kept; then a word or two is taken out and laid
 * anew, `mend` times, and kept when it is better. Written from scratch.
 *
 * Words come from a deck (stokken): none comes twice before the deck is used up. A seed says which deck, and which place in it.
 */
import { rng, shuffle, type Rng } from "./engine.ts";

/** A word and its clue. */
export interface Ord { ord: string; hint: string }
/** A word on the board: where it starts, which way, its number, and the letters in its squares. */
export interface Lagt extends Ord { x: number; y: number; ned: boolean; nr: number; bok: string[] }
export interface Kryss { w: number; h: number; ord: Lagt[] }
export interface Valg {
  /** So many words, ours counted, on a board no bigger than w x h. */
  n: number; w: number; h: number; tries: number; mend: number;
  /** All of the words are wanted (the week's): the long ones first, and two that are alike may meet. */
  alle?: boolean;
  /** Words of ours that may join what does not meet, at most `maksBro` of them, and that fill a small board up to `minst`. */
  bro?: readonly Ord[]; maksBro?: number; minst?: number;
}

/** The letters that go in the squares: big, without space, hyphen or accent. Æ, Ø and Å are letters of their own, also when å comes as a and a ring. */
export function bokstaver(s: string): string[] {
  const stor = s.normalize("NFC").toLocaleUpperCase("nb").replace(/[ÉÈÊ]/g, "E").replace(/[ÓÒÔ]/g, "O").replace(/À/g, "A");
  return [...stor].filter((c) => /[A-ZÆØÅ]/.test(c));
}

/** Two words that keep apart: the one stands in the other, or in its clue. */
export function krangler(a: Ord, b: Ord): boolean {
  const A = a.ord.toLocaleLowerCase("nb"), B = b.ord.toLocaleLowerCase("nb");
  const i = (w: string, hint: string) => { const t = hint.toLocaleLowerCase("nb"), start = w.slice(0, Math.max(3, w.length - 1)); return t.split(/[^\p{L}]+/u).some((x) => x.startsWith(start)) || (/\P{L}/u.test(w) && t.includes(w)); };
  return A === B || (A.length > 2 && B.includes(A)) || (B.length > 2 && A.includes(B)) || i(A, b.hint) || i(B, a.hint);
}

/** A field big enough for anything that fits the board, with the first word in the middle of it. */
const S = 48, MID = 24, BORT = 1, NED = 2;
/** How many of the words left are looked at each time. */
const BLIKK = 40;
interface Plass { x: number; y: number; ned: boolean; k: number; s: number }
interface Ligger { o: Ord; x: number; y: number; ned: boolean; bok: string[] }

class Felt {
  c: string[] = new Array<string>(S * S).fill("");
  /** Which ways a square is used: BORT, NED or both. */
  d = new Uint8Array(S * S);
  x0 = S; y0 = S; x1 = -1; y1 = -1; ord: Ligger[] = []; kryss = 0;
  readonly w: number; readonly h: number;
  constructor(w: number, h: number) { this.w = w; this.h = h; }

  /** How many it crosses, if it may lie there; else -1. */
  passer(b: readonly string[], x: number, y: number, ned: boolean): number {
    const n = b.length, dx = ned ? 0 : 1, dy = ned ? 1 : 0, X = x + dx * (n - 1), Y = y + dy * (n - 1), side = ned ? 1 : S, mine = ned ? NED : BORT;
    if (x < 1 || y < 1 || X > S - 2 || Y > S - 2) return -1;
    if (Math.max(this.x1, X) - Math.min(this.x0, x) + 1 > this.w || Math.max(this.y1, Y) - Math.min(this.y0, y) + 1 > this.h) return -1;
    if (this.c[(y - dy) * S + x - dx] || this.c[(Y + dy) * S + X + dx]) return -1;
    let k = 0;
    for (let i = 0; i < n; i++) {
      const p = (y + dy * i) * S + x + dx * i, had = this.c[p];
      if (had) { if (had !== b[i] || this.d[p] & mine) return -1; k++; }
      // An empty square may not touch a letter beside the word: that would make a word nobody asked for.
      else if (this.c[p + side] || this.c[p - side]) return -1;
    }
    return k;
  }
  legg(o: Ord, b: string[], x: number, y: number, ned: boolean, k: number): void {
    b.forEach((c, i) => { const p = (y + (ned ? i : 0)) * S + x + (ned ? 0 : i); this.c[p] = c; this.d[p] |= ned ? NED : BORT; });
    this.x0 = Math.min(this.x0, x); this.y0 = Math.min(this.y0, y);
    this.x1 = Math.max(this.x1, ned ? x : x + b.length - 1); this.y1 = Math.max(this.y1, ned ? y + b.length - 1 : y);
    this.ord.push({ o, x, y, ned, bok: b });
    this.kryss += k;
  }
  /** The best place for a word: crossings first, then little growth, then not too long and thin. */
  beste(b: readonly string[], r: Rng): Plass | null {
    let best: Plass | null = null;
    const w0 = this.x1 - this.x0 + 1, h0 = this.y1 - this.y0 + 1;
    for (let y = this.y0; y <= this.y1; y++) for (let x = this.x0; x <= this.x1; x++) {
      const c = this.c[y * S + x], d = this.d[y * S + x];
      if (!c || d === (BORT | NED)) continue;
      for (let i = 0; i < b.length; i++) {
        if (b[i] !== c) continue;
        const ned = d === BORT, px = ned ? x : x - i, py = ned ? y - i : y, k = this.passer(b, px, py, ned);
        if (k < 1) continue;
        const w = Math.max(this.x1, ned ? px : px + b.length - 1) - Math.min(this.x0, px) + 1, h = Math.max(this.y1, ned ? py + b.length - 1 : py) - Math.min(this.y0, py) + 1;
        const s = k * 12 - (w * h - w0 * h0) * 0.55 - Math.abs(w - h) * 0.8 + r.next() * 4;
        if (!best || s > best.s) best = { x: px, y: py, ned, k, s };
      }
    }
    return best;
  }
  kopi(): Felt {
    const f = new Felt(this.w, this.h);
    f.c = [...this.c]; f.d = this.d.slice(); [f.x0, f.y0, f.x1, f.y1] = [this.x0, this.y0, this.x1, this.y1];
    return f;
  }
}

/** Lays the words. Null when none of them fits the board. */
export function legg(ord: readonly Ord[], seed: number, v: Valg): Kryss | null {
  const r = rng(seed), most = Math.max(v.w, v.h), minst = v.minst ?? 0, hennes = new Set(ord), BOK = new Map<Ord, string[]>(), UENIGE = new Map<Ord, Map<Ord, boolean>>();
  const bok = (o: Ord) => { let b = BOK.get(o); if (!b) BOK.set(o, (b = bokstaver(o.ord))); return b; };
  const uenige = (a: Ord, b: Ord) => { let m = UENIGE.get(a); if (!m) UENIGE.set(a, (m = new Map())); let u = m.get(b); if (u === undefined) m.set(b, (u = krangler(a, b))); return u; };
  const passer = (minst: number) => (o: Ord) => bok(o).length >= minst && bok(o).length <= most;
  const pool = ord.filter(passer(2)), bro = (v.bro ?? []).filter(passer(3));
  if (!pool.length) return null;
  // The week's words were chosen by a parent: «hvor» and «hvorfor» may stand together. Ours keep apart.
  const ledige = (f: Felt, xs: readonly Ord[]) => xs.filter((o) => !f.ord.some((p) => (v.alle && hennes.has(o) && hennes.has(p.o) ? bok(p.o).join("") === bok(o).join("") : uenige(p.o, o))));

  /** A word of ours that crosses the board: the one that opens it for most of hers, or, when hers are all laid, the one that lies best. */
  const broen = (f: Felt, igjen: readonly Ord[]): { o: Ord; p: Plass; s: number } | null => {
    let best: { o: Ord; p: Plass; s: number } | null = null;
    for (const o of shuffle(ledige(f, bro), r).slice(0, BLIKK)) {
      const p = f.beste(bok(o), r);
      if (!p) continue;
      let s = p.s;
      if (igjen.length) {
        const g = f.kopi();
        g.legg(o, bok(o), p.x, p.y, p.ned, p.k);
        const åpner = igjen.filter((w) => !uenige(w, o) && g.beste(bok(w), r)).length;
        if (!åpner) continue;
        s += åpner * 20;
      }
      if (!best || s > best.s) best = { o, p, s };
    }
    return best;
  };
  const fyll = (f: Felt): Felt => {
    let igjen = (v.maksBro ?? 0) - f.ord.filter((l) => !hennes.has(l.o)).length;
    while (f.ord.length < v.n) {
      let best: { o: Ord; p: Plass; s: number } | null = null;
      const se = v.alle ? ledige(f, pool) : shuffle(ledige(f, pool), r).slice(0, BLIKK);
      for (const o of se) {
        const p = f.beste(bok(o), r);
        if (!p) continue;
        // With a list that all must in, the long ones first: they are the hardest to place late.
        const s = p.s + (v.alle ? bok(o).length * 1.5 : 0);
        if (!best || s > best.s) best = { o, p, s };
      }
      if (!best && igjen > 0 && (se.length || f.ord.length < minst)) { best = broen(f, se); igjen--; }
      if (!best) return f;
      f.legg(best.o, bok(best.o), best.p.x, best.p.y, best.p.ned, best.p.k);
    }
    return f;
  };
  const nytt = (): Felt => {
    const f = new Felt(v.w, v.h), a = shuffle(pool, r);
    const first = v.alle ? [...a].sort((p, q) => bok(q).length - bok(p).length)[r.int(0, Math.min(2, a.length - 1))] : a.find((o) => bok(o).length >= 4) ?? a[0];
    const n = bok(first).length, ned = n > v.w ? true : n > v.h ? false : r.next() < 0.35;
    f.legg(first, bok(first), MID - (ned ? 0 : n >> 1), MID - (ned ? n >> 1 : 0), ned, 0);
    return f;
  };
  /** Some of the words, laid as they lay; null when they no longer hang together. */
  const uten = (keep: readonly Ligger[]): Felt | null => {
    if (!keep.length) return null;
    const f = new Felt(v.w, v.h), left = [...keep], first = left.shift()!;
    f.legg(first.o, first.bok, first.x, first.y, first.ned, 0);
    while (left.length) {
      const i = left.findIndex((o) => f.passer(o.bok, o.x, o.y, o.ned) > 0);
      if (i < 0) return null;
      const [o] = left.splice(i, 1);
      f.legg(o.o, o.bok, o.x, o.y, o.ned, f.passer(o.bok, o.x, o.y, o.ned));
    }
    return f;
  };
  /** Many words, many crossings, a small board that is not long and thin. One of ours is worth less than none, until the board has the fewest it should have. */
  const verdi = (f: Felt) => {
    const w = f.x1 - f.x0 + 1, h = f.y1 - f.y0 + 1, våre = f.ord.filter((l) => !hennes.has(l.o)).length;
    return f.ord.length * 100 + f.kryss * 12 - w * h * 0.6 - Math.abs(w - h) * 1.5 - våre * 130 - Math.max(0, minst - f.ord.length) * 200;
  };
  let best = fyll(nytt());
  const bedre = (f: Felt) => { if (verdi(f) > verdi(best)) best = f; };
  for (let t = 1; t < v.tries; t++) bedre(fyll(nytt()));
  for (let t = 0; t < v.mend; t++) {
    const f = uten(shuffle(best.ord, r).slice(r.int(1, 2)));
    if (f) bedre(fyll(f));
  }
  return ferdig(best);
}

/** Numbered from the top and from the left, as in a newspaper; across before down. */
function ferdig(f: Felt): Kryss {
  const rute = (o: Ligger) => (o.y - f.y0) * S + o.x - f.x0, starts = [...new Set(f.ord.map(rute))].sort((a, b) => a - b);
  const ord = f.ord.map((o): Lagt => ({ ord: o.o.ord, hint: o.o.hint, x: o.x - f.x0, y: o.y - f.y0, ned: o.ned, nr: starts.indexOf(rute(o)) + 1, bok: o.bok }));
  return { w: f.x1 - f.x0 + 1, h: f.y1 - f.y0 + 1, ord: ord.sort((a, b) => Number(a.ned) - Number(b.ned) || a.nr - b.nr) };
}

/** The board row by row: the letter in each square, "" for a hole. */
export function rutenett(k: Kryss): string[] {
  const g = new Array<string>(k.w * k.h).fill("");
  for (const o of k.ord) for (const [i, c] of rutene(k, o).entries()) g[c] = o.bok[i];
  return g;
}
/** The squares of a word, first letter first. */
export const rutene = (k: Pick<Kryss, "w">, o: Lagt): number[] => o.bok.map((_, i) => (o.y + (o.ned ? i : 0)) * k.w + o.x + (o.ned ? 0 : i));

// ── the deck ────────────────────────────────────────────────────────
/** A seed is the deck times this, and the place in it. */
export const PLASSER = 32;
/** The crosswords of a deck, one after the other: each is laid from the words the ones before it left. When too few are left, the words are shuffled anew. */
export function* stokken(pool: readonly Ord[], deck: number, v: Valg): Generator<Kryss, never> {
  let left = shuffle(pool, rng(deck));
  for (let i = 0; ; i++) {
    let k = legg(left, deck * PLASSER + i, v);
    if (!k || k.ord.length < v.n) { left = shuffle(pool, rng(deck + 0x10000 + i)); k = legg(left, deck * PLASSER + i, v)!; }
    const brukt = new Set(k.ord.map((o) => o.ord));
    left = left.filter((o) => !brukt.has(o.ord));
    yield k;
  }
}

// ── the week's words ────────────────────────────────────────────────
/** The most words of hers on one board: more is a long sitting. */
export const UKE_MEST = 9;
/** One crossword of the week's words, or two when they are many. Ours join them where they do not meet, and fill up a second board that would be small. */
export function ukeord(ord: readonly Ord[], seed: number, våre: readonly Ord[]): Kryss[] {
  const out: Kryss[] = [], bro = våre.filter((b) => !ord.some((o) => bokstaver(o.ord).join("") === bokstaver(b.ord).join("")));
  // Which ones wait for another day, in a week with more than two boards can hold, is the seed's to say.
  let left = shuffle(ord, rng(seed));
  while (left.length && out.length < 2) {
    // Ten words are five and five, and not nine and one.
    const her = !out.length && left.length > UKE_MEST ? Math.min(UKE_MEST, Math.ceil(left.length / 2) + 1) : Math.min(UKE_MEST, left.length);
    const k = legg(left, seed + out.length, { n: Math.max(5, her + (left.length > UKE_MEST ? 0 : 2)), w: 10, h: 9, tries: 30, mend: 80, alle: true, bro, maksBro: left.length < 4 ? 5 : 2, minst: 5 });
    if (!k) break;
    const brukt = new Set(k.ord.map((o) => o.ord)), før = left.length;
    left = left.filter((o) => !brukt.has(o.ord));
    if (left.length === før) break;
    out.push(k);
  }
  return out;
}
