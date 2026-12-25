/**
 * Hvem eier hva?, the reasoning: what a clue means in the table, what follows from it, and how a board is made.
 * No words here (eierspraak.ts) and no page (eier.ts).
 *
 * The table has n rows. The columns come in groups of n (all the animals, all the bicycles), and every column belongs to
 * exactly one row. On the two first levels a row is a friend. On the two last a row is a place in a line, and the friends
 * are the first group of columns: then "to the left of" can be marked in the table, which it cannot with friends down the side.
 *
 * What is known about a column is a set of rows it can still be in, as bits. A clue is made of two kinds of small facts:
 * a column kept to some rows (`en`), and a pair of columns that hold on to each other (`to`).
 */
import { shuffle, type Rng } from "./engine.ts";

export interface Form { n: number; /** How many groups of columns. */ g: number; /** The rows are places in a line, and the first group is the friends. */ rad: boolean }

/** same row · not the same row · the first right to the left of the second · side by side · not side by side · somewhere to the left · one place between them */
export type Rel = "samme" | "ulik" | "venstre" | "ved" | "skilt" | "foran" | "to";
export interface Sier { en: [c: number, rows: number][]; to: [a: number, b: number, rel: Rel][] }

/**
 * A statement before it has words. Who and what it is about (`e`): 0 and up is a column, below 0 is a row (−1 the first).
 * er, ikke: the first has, or has not, the second. verken, enten: the first has neither, or one, of the two others.
 * verkenS, entenS: the first belongs to neither, or to one, of the two others. egen: the first has something with a
 * property (`egen`), so none of the columns in `ut`. The rest is about places.
 */
export type Slags = "er" | "ikke" | "verken" | "enten" | "verkenS" | "entenS" | "egen" | "venstre" | "ved" | "skilt" | "foran" | "mellom" | "ytterst" | "innerst" | "ende" | "ikkeEnde";
export interface Utsagn { k: Slags; e: number[]; egen?: number; ut?: number[] }

const bit = (r: number) => 1 << r;
export const groupOf = (f: Form, c: number) => Math.floor(c / f.n);
export const colsOf = (f: Form, g: number) => Array.from({ length: f.n }, (_, k) => g * f.n + k);

/** What a statement means in the table. */
export function sier(f: Form, u: Utsagn): Sier {
  const full = bit(f.n) - 1, s: Sier = { en: [], to: [] }, [a, b, c] = u.e;
  const har = (x: number, y: number) => { if (x < 0) s.en.push([y, bit(-1 - x)]); else if (y < 0) har(y, x); else s.to.push([x, y, "samme"]); };
  const harIkke = (x: number, y: number) => { if (x < 0) s.en.push([y, full & ~bit(-1 - x)]); else if (y < 0) harIkke(y, x); else s.to.push([x, y, "ulik"]); };
  /** All of the same kind as x: the columns of its group, or all the rows. */
  const kind = (x: number) => (x < 0 ? Array.from({ length: f.n }, (_, r) => -1 - r) : colsOf(f, groupOf(f, x)));
  const ends = bit(0) | bit(f.n - 1);
  if (u.k === "er") har(a, b);
  else if (u.k === "ikke") harIkke(a, b);
  else if (u.k === "verken" || u.k === "verkenS") { harIkke(a, b); harIkke(a, c); }
  else if (u.k === "enten" || u.k === "entenS") for (const x of kind(b)) { if (x !== b && x !== c) harIkke(a, x); }
  else if (u.k === "egen") for (const x of u.ut!) harIkke(a, x);
  else if (u.k === "ytterst") s.en.push([a, ends]);
  else if (u.k === "innerst") s.en.push([a, full & ~ends]);
  // The second is the row at the end it speaks of.
  else if (u.k === "ende") har(b, a);
  else if (u.k === "ikkeEnde") harIkke(b, a);
  else if (u.k === "mellom") { s.en.push([a, full & ~ends]); s.to.push([a, b, "ved"], [a, c, "ved"], [b, c, "to"]); }
  else s.to.push([a, b, u.k]);
  return s;
}

/** The rows a can be in, when b can be in these. `back`: the other way about. */
export function goesWith(rel: Rel, b: number, n: number, back = false): number {
  const full = bit(n) - 1, high = 31 - Math.clz32(b), low = b & -b;
  switch (rel) {
    case "samme": return b;
    case "ulik": return (b & (b - 1)) === 0 ? full & ~b : full;
    case "venstre": return back ? (b << 1) & full : b >> 1;
    case "ved": return ((b << 1) | (b >> 1)) & full;
    case "to": return ((b << 2) | (b >> 2)) & full;
    // The two are of the same kind, so never in one row.
    case "skilt": { let m = 0; for (let i = 0; i < n; i++) if (b & full & ~((bit(i) | bit(i + 1) | (bit(i) >> 1)))) m |= bit(i); return m; }
    case "foran": return back ? full & ~(low | (low - 1)) : bit(high) - 1;
  }
}

/** Everything that follows, one small step at a time: the clues, the last one left in a row or a column, and a square taken. False: it does not add up. */
export function follow(f: Form, can: number[], clues: readonly Sier[]): boolean {
  for (let moved = true; moved;) {
    moved = false;
    const keep = (c: number, rows: number) => { const m = can[c] & rows; if (m !== can[c]) { can[c] = m; moved = true; } };
    for (const s of clues) {
      for (const [c, rows] of s.en) keep(c, rows);
      for (const [a, b, rel] of s.to) { if (!can[a] || !can[b]) return false; keep(a, goesWith(rel, can[b], f.n)); keep(b, goesWith(rel, can[a], f.n, true)); }
    }
    for (let c = 0; c < can.length; c++) {
      if (!can[c]) return false;
      if ((can[c] & (can[c] - 1)) === 0) for (const o of colsOf(f, groupOf(f, c))) if (o !== c) keep(o, ~can[c]);
    }
    for (let g = 0; g < f.g; g++) for (let r = 0; r < f.n; r++) {
      const at = colsOf(f, g).filter((c) => can[c] & bit(r));
      if (!at.length) return false;
      if (at.length === 1) keep(at[0], bit(r));
    }
  }
  return true;
}
export const nothing = (f: Form): number[] => Array<number>(f.n * f.g).fill(bit(f.n) - 1);
const settled = (can: readonly number[]) => can.every((m) => (m & (m - 1)) === 0);
/** Can it be worked out, a small step at a time and with no guess? Then there is one answer, too. */
export function solvable(f: Form, clues: readonly Sier[]): boolean { const can = nothing(f); return follow(f, can, clues) && settled(can); }
/** How many answers there are, by trying; stops at `most`. */
export function answers(f: Form, clues: readonly Sier[], most = 2, can: number[] = nothing(f)): number {
  const mine = [...can];
  if (!follow(f, mine, clues)) return 0;
  // The one with the fewest rows left is tried first.
  let at = -1, few = 99;
  mine.forEach((m, c) => { let k = 0; for (let x = m; x; x &= x - 1) k++; if (k > 1 && k < few) { few = k; at = c; } });
  if (at < 0) return 1;
  let found = 0;
  for (let r = 0; r < f.n && found < most; r++) if (mine[at] & bit(r)) { const next = [...mine]; next[at] = bit(r); found += answers(f, clues, most - found, next); }
  return found;
}

/** How deep it is: how many times she goes through all the sentences, when each time knows only what the last one gave. */
export function dybde(f: Form, clues: readonly Sier[]): number {
  let can = nothing(f), times = 0;
  for (; !settled(can) && times < 40; times++) {
    const was = can;
    can = [...was];
    for (const s of clues) {
      for (const [c, rows] of s.en) can[c] &= rows;
      for (const [a, b, rel] of s.to) { can[a] &= goesWith(rel, was[b], f.n); can[b] &= goesWith(rel, was[a], f.n, true); }
    }
    for (let c = 0; c < was.length; c++) if ((was[c] & (was[c] - 1)) === 0) for (const o of colsOf(f, groupOf(f, c))) if (o !== c) can[o] &= ~was[c];
    for (let g = 0; g < f.g; g++) for (let r = 0; r < f.n; r++) { const at = colsOf(f, g).filter((c) => was[c] & bit(r)); if (at.length === 1) can[at[0]] &= bit(r); }
  }
  return times;
}

// ── making a board ──────────────────────────────────────────────────
export interface Oppsett {
  form: Form; least: number; most: number; /** At least so deep (dybde). */ dypt: number;
  /** How often each kind is tried, and how many a board may have of it. */
  vekt: Partial<Record<Slags, number>>; tak: Partial<Record<Slags, number>>;
  /** At least so many of these kinds. */
  krav: [kinds: Slags[], least: number][];
}
/** For each group with things: the properties, as the columns that have it and those that have not. Only those every thing drawn is sure about. */
export interface Egenskap { g: number; i: number; ut: number[] }

/** A true statement of this kind about the answer, or null when the draw gave none. `row[c]`: the row of a column. */
function sann(f: Form, row: readonly number[], k: Slags, egen: readonly Egenskap[], r: Rng): Utsagn | null {
  const { n } = f, cols = n * f.g, any = () => r.int(0, cols - 1), other = (x: number, ...not: number[]) => { const xs = colsOf(f, groupOf(f, x)).filter((c) => c !== x && !not.includes(c)); return r.pick(xs); };
  /** Someone, or the one with something: never from the group g itself. A place says little about who, so it is asked less often. */
  const someone = (g: number): number => {
    if (!f.rad) return f.g === 1 || r.next() < 0.5 ? -1 - r.int(0, n - 1) : r.pick(colsOf(f, 1 - g));
    if (r.next() < 0.12) return -1 - r.int(0, n - 1);
    const gs = Array.from({ length: f.g }, (_, i) => i).filter((i) => i !== g);
    return r.pick(colsOf(f, r.pick(gs)));
  };
  const at = (x: number) => (x < 0 ? -1 - x : row[x]), has = (s: number, x: number) => at(s) === at(x);
  /** The friends are never what someone has: they are the ones who have it. */
  const thing = () => (f.rad ? r.int(n, cols - 1) : any());
  if (k === "er" || k === "ikke" || k === "verken" || k === "enten") {
    const x = thing(), s = someone(groupOf(f, x));
    if (k === "er") return has(s, x) ? { k, e: [s, x] } : null;
    if (k === "ikke") return has(s, x) ? null : { k, e: [s, x] };
    const y = other(x);
    if (k === "verken") return has(s, x) || has(s, y) ? null : { k, e: [s, x, y] };
    return has(s, x) || has(s, y) ? { k, e: [s, x, y] } : null;
  }
  if (k === "verkenS" || k === "entenS") {
    const x = thing(), s = f.rad ? r.int(0, n - 1) : -1 - r.int(0, n - 1), t = f.rad ? other(s) : -1 - ((-1 - s + r.int(1, n - 1)) % n), mine = has(s, x) || has(t, x);
    return mine === (k === "entenS") ? { k, e: [x, s, t] } : null;
  }
  if (k === "egen") {
    if (!egen.length) return null;
    const p = r.pick(egen), s = someone(p.g);
    return p.ut.some((x) => has(s, x)) ? null : { k, e: [s], egen: p.i, ut: p.ut };
  }
  // The rest is about places in a line.
  const a = any();
  if (k === "ytterst" || k === "innerst") return (at(a) === 0 || at(a) === n - 1) === (k === "ytterst") ? { k, e: [a] } : null;
  if (k === "ende" || k === "ikkeEnde") { const end = r.next() < 0.5 ? 0 : n - 1; return (at(a) === end) === (k === "ende") ? { k, e: [a, -1 - end] } : null; }
  if (k === "skilt") { const b = other(a); return Math.abs(at(a) - at(b)) === 1 ? null : { k, e: [a, b] }; }
  const b = any();
  if (k === "mellom") { const c = any(); return Math.abs(at(a) - at(b)) === 1 && Math.abs(at(a) - at(c)) === 1 && at(b) !== at(c) ? { k, e: [a, b, c] } : null; }
  const far = at(b) - at(a);
  if (k === "venstre" ? far !== 1 : k === "ved" ? Math.abs(far) !== 1 : far < 1) return null;
  return { k, e: [a, b] };
}

/** Whom and what a statement speaks of, whichever way round: two about the same are one too many. */
const about = (u: Utsagn) => [...u.e].sort((a, b) => a - b).join(",");

/** The rows of an answer, column by column. */
export function tilfeldig(f: Form, r: Rng): number[] {
  return Array.from({ length: f.g }, () => shuffle(Array.from({ length: f.n }, (_, i) => i), r)).flat();
}

/**
 * Clues for this answer: with them all it can be worked out with no guess, and without any one of them there are two answers
 * or more. `ok` may refuse a statement that has no good words.
 */
export function ledetråder(o: Oppsett, row: readonly number[], egen: readonly Egenskap[], r: Rng, ok: (u: Utsagn) => boolean = () => true): Utsagn[] | null {
  const { form: f } = o, kinds = Object.entries(o.vekt) as [Slags, number][], sum = kinds.reduce((s, [, w]) => s + w, 0);
  for (let turn = 0; turn < 400; turn++) {
    let have: { u: Utsagn; s: Sier }[] = [], can = nothing(f);
    const many = (k: Slags) => have.filter((h) => h.u.k === k).length;
    for (let t = 0; t < 260 && !settled(can); t++) {
      let w = r.next() * sum, i = 0;
      while (i < kinds.length - 1 && (w -= kinds[i][1]) >= 0) i++;
      const k = kinds[i][0];
      if (many(k) >= (o.tak[k] ?? 2)) continue;
      const u = sann(f, row, k, egen, r);
      if (!u || !ok(u) || have.some((h) => about(h.u) === about(u))) continue;
      const s = sier(f, u), then = [...can];
      follow(f, then, [...have.map((h) => h.s), s]);
      // It has to say something the others did not.
      if (then.every((m, c) => m === can[c])) continue;
      have.push({ u, s });
      can = then;
    }
    if (!settled(can)) continue;
    // One at a time is taken away, and stays away when the rest is enough.
    for (const h of shuffle(have, r)) { const rest = have.filter((x) => x !== h); if (solvable(f, rest.map((x) => x.s))) have = rest; }
    if (have.length < o.least || have.length > o.most) continue;
    if (o.krav.some(([ks, least]) => have.filter((h) => ks.includes(h.u.k)).length < least)) continue;
    if (dybde(f, have.map((h) => h.s)) < o.dypt) continue;
    if (have.some((h) => answers(f, have.filter((x) => x !== h).map((x) => x.s)) < 2)) continue;
    return shuffle(have.map((h) => h.u), r);
  }
  return null;
}

// ── what she can find out now ───────────────────────────────────────
/**
 * One thing that follows from what she has marked. `clue` is the sentence that says it, or −1 when the table itself does.
 * `cells` are the squares it is about, all of them ja or all of them nei, and `fordi` the squares that say so.
 * rad, kolonne: the last one left. rett: the sentence says it straight out. med: the two belong together. ikkeMed: they do not.
 * nabo: the one beside it is known. ingen: there is no place for the other one.
 */
export interface Steg { clue: number; how: "rad" | "kolonne" | "rett" | "med" | "ikkeMed" | "nabo" | "ingen"; cells: number[]; ja: boolean; fordi: number[]; /** The one it is about, the one that tells, what they are to each other, and whether the clue names them the other way about. */ par?: [x: number, y: number, rel: Rel, back: boolean] }

/** Her marks as sets of rows: a nei takes the row away, a ja leaves only its own. */
export function known(f: Form, marks: readonly number[]): number[] {
  const w = f.n * f.g;
  return Array.from({ length: w }, (_, c) => {
    let m = 0;
    for (let r = 0; r < f.n; r++) { const v = marks[r * w + c]; if (v === 2) return bit(r); if (v !== 1) m |= bit(r); }
    return m;
  });
}

/** The simplest thing she can find out now. `marks` has 0 for empty, 1 for nei (also those that came by themselves), 2 for ja, and none of them is wrong. */
export function nextStep(f: Form, marks: readonly number[], clues: readonly Sier[]): Steg | null {
  const w = f.n * f.g, can = known(f, marks), rows = (m: number) => Array.from({ length: f.n }, (_, r) => r).filter((r) => m & bit(r));
  const ja = (c: number) => rows(can[c]).some((r) => marks[r * w + c] === 2);
  // The last one left, in a column or in a row.
  for (let c = 0; c < w; c++) { const rs = rows(can[c]); if (rs.length === 1 && !ja(c)) return { clue: -1, how: "kolonne", cells: [rs[0] * w + c], ja: true, fordi: Array.from({ length: f.n }, (_, r) => r * w + c).filter((x) => x !== rs[0] * w + c) }; }
  for (let r = 0; r < f.n; r++) for (let g = 0; g < f.g; g++) {
    const cs = colsOf(f, g), at = cs.filter((c) => can[c] & bit(r));
    if (at.length === 1 && !ja(at[0])) return { clue: -1, how: "rad", cells: [r * w + at[0]], ja: true, fordi: cs.filter((c) => c !== at[0]).map((c) => r * w + c) };
  }
  // What a sentence says straight out.
  for (const [clue, s] of clues.entries()) {
    const cells: number[] = [];
    for (const [c, m] of s.en) {
      if ((m & (m - 1)) === 0 && !ja(c)) return { clue, how: "rett", cells: rows(m).map((r) => r * w + c), ja: true, fordi: [] };
      cells.push(...rows(can[c] & ~m).map((r) => r * w + c));
    }
    if (cells.length) return { clue, how: "rett", cells, ja: false, fordi: [] };
  }
  // Two that hold on to each other: first where one of them is known, then where one of them cannot be.
  for (const sure of [true, false]) for (const [clue, s] of clues.entries()) for (const [a, b, rel] of s.to) for (const back of [false, true]) {
    const [x, y] = back ? [b, a] : [a, b]; // y tells about x
    const from = can[y], to = goesWith(rel, from, f.n, back), gone = rows(can[x] & ~to);
    if (!gone.length || ja(y) !== sure) continue;
    /** Where the other one would have to be, for x to be in row r. */
    const near = (r: number) => rows(bit(f.n) - 1).filter((q) => goesWith(rel, bit(q), f.n, back) & bit(r));
    const par: Steg["par"] = [x, y, rel, back];
    if (sure) {
      const home = rows(from)[0] * w + y, there = rows(to & can[x]);
      if (there.length === 1 && (rel === "samme" || rel === "venstre" || rel === "to" || rel === "ved")) return { clue, how: rel === "samme" ? "med" : "nabo", cells: [there[0] * w + x], ja: true, fordi: [home], par };
      return { clue, how: rel === "ulik" ? "ikkeMed" : rel === "samme" ? "med" : "nabo", cells: gone.map((r) => r * w + x), ja: false, fordi: [home], par };
    }
    return { clue, how: rel === "samme" ? "med" : "ingen", cells: [gone[0] * w + x], ja: false, fordi: near(gone[0]).map((q) => q * w + y), par };
  }
  return null;
}

/** Does this sentence still have a way to be true, with what she has marked? */
export function holds(f: Form, can: readonly number[], s: Sier): boolean {
  if (s.en.some(([c, m]) => !(can[c] & m)) || s.to.some(([a, b, rel]) => !(can[a] & goesWith(rel, can[b], f.n)) || !(can[b] & goesWith(rel, can[a], f.n, true)))) return false;
  // "One of the two" when both are nei: nobody is left for that row.
  const mine = [...can];
  for (const [c, m] of s.en) mine[c] &= m;
  for (const [a, b, rel] of s.to) { mine[a] &= goesWith(rel, can[b], f.n); mine[b] &= goesWith(rel, can[a], f.n, true); }
  for (let g = 0; g < f.g; g++) for (let r = 0; r < f.n; r++) {
    const cs = colsOf(f, g);
    if (cs.some((c) => can[c] & bit(r)) && !cs.some((c) => mine[c] & bit(r))) return false;
  }
  return mine.every((m, c) => m || !can[c]);
}
