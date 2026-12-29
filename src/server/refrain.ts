/**
 * The refrain of a song, from its timed words: the short line that comes back most, and when he
 * shouts it (refreng.ts, "Rop refrenget"). Pure, so refrain.test.ts drives it with invented songs.
 *
 * LRC says when a line starts, never when it ends, so an end here is a guess from the number of
 * words, cut off by the next line. Only times leave this file for his page: he does not read, and
 * the words of a record stay on the server.
 */
import type { LyricLine } from "./lyrics.ts";

/** One time he shouts: from `t` to `end`, in seconds of the song; `at` is each line in it. */
export interface Call { t: number; end: number; at: number[] }
export interface Refrain { phrase: string; calls: Call[] }

/** Longer than this is no shout. */
const WORDS_MAX = 5;
/** Fewer times than this, and it is not a refrain. */
const TIMES_MIN = 3;
/** A piece of longer lines counts for less than a line that stands alone. */
const PIECE = 0.6;
/** Lines closer than this are one call; a call is cut after this long, so that the show keeps growing. */
const BREATH_S = 3, CALL_MAX_S = 10;
/** The refrain's second line: the same one after it this often, and this soon. */
const PARTNER_SHARE = 0.6, PARTNER_S = 8;
const CALLS_MAX = 24;

/** The words, small, with "hey hey hey" and "la la, la la" said once. */
export function wordsOf(text: string): string[] {
  const bare = text.replace(/\([^)]*\)/g, " ");
  const w = ((/[\p{L}\p{N}]/u.test(bare) ? bare : text).toLowerCase().replace(/[’`]/g, "'").match(/[\p{L}\p{N}][\p{L}\p{N}']*/gu) ?? []);
  const out: string[] = [];
  for (const x of w) {
    out.push(x);
    for (let n = 1; n <= 3; n++) {
      const k = out.length - n;
      if (k >= n && out.slice(k).every((y, i) => y === out[k - n + i])) { out.length = k; break; }
    }
  }
  return out;
}
const has = (line: readonly string[], p: readonly string[]) =>
  line.some((_, i) => i + p.length <= line.length && p.every((x, k) => x === line[i + k]));

const sungFor = (text: string) => Math.max(1.6, Math.min(6, text.split(/\s+/).length * 0.45 + 0.8));

/** The refrain and its calls, or null: no timing, or no line that comes back often enough. */
export function refrainOf(lines: readonly LyricLine[]): Refrain | null {
  const all = lines.filter((l) => l.t !== null && l.text.trim()).map((l) => ({ t: l.t!, text: l.text.trim(), w: wordsOf(l.text) }))
    .filter((l) => l.w.length).sort((a, b) => a.t - b.t);
  const phrases = new Map<string, { p: string[]; whole: boolean }>();
  for (const l of all) {
    if (l.w.length <= WORDS_MAX) phrases.set(l.w.join(" "), { p: l.w, whole: true });
    for (let n = 2; n <= Math.min(4, l.w.length - 1); n++) for (let i = 0; i + n <= l.w.length; i++) {
      const p = l.w.slice(i, i + n), k = p.join(" ");
      if (!phrases.has(k)) phrases.set(k, { p, whole: false });
    }
  }
  let best: { p: string[]; score: number } | null = null;
  for (const [k, { p, whole }] of phrases) {
    if (k.replace(/[^\p{L}\p{N}]/gu, "").length < 4) continue;
    const times = all.filter((l) => has(l.w, p)).length;
    if (times < TIMES_MIN) continue;
    const score = times * Math.min(3, p.length) * (whole ? 1 : PIECE);
    if (!best || score > best.score) best = { p, score };
  }
  if (!best) return null;

  const mine = all.map((l) => has(l.w, best.p)), next = new Map<string, number>();
  let times = 0;
  all.forEach((l, i) => {
    if (!mine[i]) return;
    times++;
    const n = all[i + 1];
    if (n && !mine[i + 1] && n.t - l.t <= PARTNER_S) next.set(n.w.join(" "), (next.get(n.w.join(" ")) ?? 0) + 1);
  });
  const partner = [...next].find(([, n]) => n >= 2 && n >= times * PARTNER_SHARE)?.[0] ?? null;

  const calls: Call[] = [];
  all.forEach((l, i) => {
    const second = !mine[i] && i > 0 && mine[i - 1] && partner !== null && l.w.join(" ") === partner && l.t - all[i - 1].t <= PARTNER_S;
    if (!mine[i] && !second) return;
    const end = Math.round(Math.min(l.t + sungFor(l.text), all[i + 1]?.t ?? Infinity) * 100) / 100, was = calls.at(-1);
    if (was && l.t === was.at.at(-1)) return;
    if (was && l.t - was.end < BREATH_S && (second || end - was.t <= CALL_MAX_S)) { was.end = end; was.at.push(l.t); }
    else calls.push({ t: l.t, end, at: [l.t] });
  });
  return { phrase: best.p.join(" "), calls: calls.slice(0, CALLS_MAX) };
}
