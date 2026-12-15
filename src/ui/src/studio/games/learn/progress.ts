/**
 * Which numbers and letters come next in the learning games, and how hard it is (research 21
 * §3.3). Pure, tested in progress.test.ts. Nothing here is ever shown to him: no score, no level,
 * no progress bar. The difficulty moves by itself toward about four easy rounds in five.
 *
 * Where it is kept: the kiosk page's localStorage (`store` below), not the server. It is one
 * child's history on one kiosk, it is fine to lose (a lost history starts again at 1–3 and I S O
 * L, which he knows anyway), and it needs no migration. If the parent ever wants to see it in
 * /admin, it moves to the server then.
 */

/** Språkløyper's example order (research 21 §2.1), in fours; C Q W X Z last. */
export const ORDER = "ISOLEVATBØMÅJRDUGNPYHFKÆCQWXZ".split("");

// ── numbers ────────────────────────────────────────────────────────

/** 1–3 (seen at once), 1–5, then into 6–10. A round draws from one window. */
export const WINDOWS: readonly (readonly number[])[] = [[1, 2, 3], [1, 2, 3, 4, 5], [4, 5, 6, 7], [6, 7, 8, 9, 10]];

export interface TelleState { level: number; hist: boolean[] }
export const TELLE0: TelleState = { level: 0, hist: [] };

/** How many of the last rounds decide; The Number Race looks at 20, a sitting here is shorter. */
const SPAN = 8;

/**
 * After a round: hold the share of rounds where he stopped on the number near 75–80%. Above
 * 85% over the last rounds the window moves up, below 60% it moves down; the history restarts.
 */
export function afterRound(s: TelleState, stopped: boolean): TelleState {
  const hist = [...s.hist, stopped].slice(-SPAN);
  const rate = hist.filter(Boolean).length / hist.length;
  if (hist.length >= 5 && rate > 0.85 && s.level < WINDOWS.length - 1) return { ...s, level: s.level + 1, hist: [] };
  if (hist.length >= 5 && rate < 0.6 && s.level > 0) return { ...s, level: s.level - 1, hist: [] };
  return { ...s, hist };
}

/** A number from the window, never the one just played. */
export function pickNumber(window: readonly number[], last: number, rnd = Math.random): number {
  const pool = window.filter((n) => n !== last);
  return pool[Math.floor(rnd() * pool.length)] ?? window[0];
}

/** What localStorage held, made safe: anything odd is a fresh start. */
export function telleFrom(raw: unknown): TelleState {
  const r = raw as Partial<TelleState> | null;
  if (!r || typeof r !== "object" || !Number.isInteger(r.level) || !Array.isArray(r.hist)) return TELLE0;
  return {
    level: Math.min(WINDOWS.length - 1, Math.max(0, r.level as number)),
    hist: r.hist.filter((x): x is boolean => typeof x === "boolean").slice(-SPAN),
  };
}

// ── letters ────────────────────────────────────────────────────────

/**
 * The order letters come in. Research 21 lets his own name's letters jump the queue: the parent
 * types his name in /admin (never in the repo), the server keeps only its distinct letters, and
 * the game asks for them (`/api/studio/name-letters`) as it starts. With none, the queue is
 * Språkløyper's order.
 */
export function letterQueue(name = ""): string[] {
  const own: string[] = [];
  for (const ch of name.toUpperCase()) if (ORDER.includes(ch) && !own.includes(ch)) own.push(ch);
  return [...own, ...ORDER.filter((l) => !own.includes(l))];
}

export interface LetterState {
  /** The four on stage, by creature. */
  set: string[];
  /** Where in the queue the next letter comes from, once every letter has been on stage. */
  next: number;
  /**
   * Every letter that has been on stage. A new letter is the first in the queue not seen yet, so
   * a queue that changes (his name typed in /admin after he has played) brings his name's
   * letters next, and nothing he has had comes round again before the rest.
   */
  seen: string[];
  swaps: number;
  /** Times he answered a letter's first call. Three makes it "known". */
  hits: Record<string, number>;
  /** The last calls: answered on the first call or not. */
  calls: boolean[];
}

export function letters0(queue: readonly string[] = ORDER): LetterState {
  return { set: queue.slice(0, 4), next: 4, swaps: 0, hits: {}, calls: [], seen: queue.slice(0, 4) };
}

/**
 * A round is done: the creature that has had its letter longest gets the next one: the first
 * in the queue he has not had yet, and when he has had them all, round the queue again.
 */
export function swapOne(s: LetterState, queue: readonly string[] = ORDER): LetterState {
  const set = s.set.slice(), fresh = queue.find((l) => !s.seen.includes(l) && !s.set.includes(l));
  if (fresh) {
    set[s.swaps % 4] = fresh;
    return { ...s, set, next: s.next + 1, swaps: s.swaps + 1, seen: [...s.seen, fresh] };
  }
  let next = s.next, l = queue[next % queue.length];
  while (s.set.includes(l)) l = queue[++next % queue.length];
  set[s.swaps % 4] = l;
  return { ...s, set, next: next + 1, swaps: s.swaps + 1 };
}

export const KNOWN_AT = 3;
export const isKnown = (s: LetterState, l: string): boolean => (s.hits[l] ?? 0) >= KNOWN_AT;

/** Fewer than three first-call answers in five lately: every call shows where (the easy end of 75–80%). */
export function easyCalls(s: LetterState): boolean {
  return s.calls.length >= 4 && s.calls.filter(Boolean).length / s.calls.length < 0.6;
}

/** Does this call show which creature (it waves, its key wears a ring)? New letters always; known ones from the second call. */
export function showsWhere(s: LetterState, l: string, callNo: number): boolean {
  return !isKnown(s, l) || easyCalls(s) || callNo >= 2;
}

export function afterCall(s: LetterState, l: string, first: boolean): LetterState {
  const hits = first ? { ...s.hits, [l]: (s.hits[l] ?? 0) + 1 } : s.hits;
  return { ...s, hits, calls: [...s.calls, first].slice(-8) };
}

/** What localStorage held, made safe: four different letters of the queue, or a fresh start. */
export function lettersFrom(raw: unknown, queue: readonly string[] = ORDER): LetterState {
  const r = raw as Partial<LetterState> | null;
  const set = Array.isArray(r?.set) ? r.set : [];
  if (!r || set.length !== 4 || new Set(set).size !== 4 || !set.every((l) => queue.includes(l))) return letters0(queue);
  const hits: Record<string, number> = {};
  for (const [l, n] of Object.entries(r.hits ?? {})) if (queue.includes(l) && Number.isInteger(n) && n > 0) hits[l] = n;
  const next = Number.isInteger(r.next) && (r.next as number) >= 0 ? (r.next as number) : 4;
  // Kept before `seen` existed: the queue was Språkløyper's then, so what he had is its first `next`.
  const had = Array.isArray(r.seen) ? r.seen.filter((l): l is string => typeof l === "string") : ORDER.slice(0, next);
  const seen = [...new Set([...had, ...set, ...Object.keys(hits)])].filter((l) => queue.includes(l));
  return {
    set: set.slice(),
    seen,
    next,
    swaps: Number.isInteger(r.swaps) && (r.swaps as number) >= 0 ? (r.swaps as number) : 0,
    hits,
    calls: Array.isArray(r.calls) ? r.calls.filter((x): x is boolean => typeof x === "boolean").slice(-8) : [],
  };
}

// ── the kiosk page's memory ────────────────────────────────────────

/** Read and write one game's progress in localStorage; a private window or a full disk only forgets. */
export function store<T>(key: string, from: (raw: unknown) => T, ls: Pick<Storage, "getItem" | "setItem"> | null = globalThis.localStorage ?? null): { load(): T; save(v: T): void } {
  const k = `studio-learn:${key}`;
  return {
    load() {
      try { return from(JSON.parse(ls?.getItem(k) ?? "null")); } catch { return from(null); }
    },
    save(v) {
      try { ls?.setItem(k, JSON.stringify(v)); } catch { /* not kept: the next game starts from here anyway */ }
    },
  };
}
