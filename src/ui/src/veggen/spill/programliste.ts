/**
 * The editor of the coding games, without the page: a program as a list of lines, the line that is
 * lit, and what she can do with it (note 29 §2). Pure. It takes the list of words it offers, and
 * knows nothing of beads.
 *
 * A move that cannot be made gives back the same state, so `up(ed) === ed` says that it cannot,
 * and the page then shows no button for it. Everything that changes the program can be undone.
 */
import { MAX_DEPTH, MAX_LINES, type Line, type Word } from "../../../../store/perleprogram.ts";

export interface Ed {
  lines: readonly Line[];
  /** The lit line. `lines.length` is the free line at the end, where the next one goes. */
  at: number;
  past: readonly { lines: readonly Line[]; at: number; /** Changes that belong together (the two digits of 14) are one. */ tag?: string }[];
}
const PAST_MAX = 200;

export const start = (lines: readonly Line[], at = lines.length): Ed => ({ lines, at, past: [] });

/** The first line after this one that is not inside it. */
export function endOf(lines: readonly Line[], i: number): number {
  let j = i + 1;
  while (j < lines.length && lines[j].d > lines[i].d) j++;
  return j;
}
/** The line before it on the same level, or -1 when it is the first there. */
function before(lines: readonly Line[], i: number): number {
  let j = i - 1;
  while (j >= 0 && lines[j].d > lines[i].d) j--;
  return j >= 0 && lines[j].d === lines[i].d ? j : -1;
}
export const parentOf = (lines: readonly Line[], i: number): number => {
  for (let j = i - 1; j >= 0; j--) if (lines[j].d < lines[i].d) return j;
  return -1;
};
const shift = (ls: readonly Line[], by: number): Line[] => ls.map((l) => ({ ...l, d: l.d + by }));
export const same = (a: readonly Line[], b: readonly Line[]): boolean => JSON.stringify(a) === JSON.stringify(b);

export function editor(words: readonly Word[]) {
  const wordOf = (l: Line): Word => words.find((w) => w.id === l.w)!;
  const holds = (l: Line) => !!wordOf(l).holds;
  /** Nothing is deeper than the editor and the server allow, and no repeat stands where nothing fits inside it. */
  const fits = (ls: readonly Line[]) => ls.every((l) => l.d <= MAX_DEPTH - (holds(l) ? 1 : 0));

  const to = (ed: Ed, lines: readonly Line[], at: number, tag?: string): Ed => {
    if (!fits(lines) || lines.length > MAX_LINES) return ed;
    const joined = tag !== undefined && ed.past.at(-1)?.tag === tag;
    return { lines, at, past: joined ? ed.past : [...ed.past, { lines: ed.lines, at: ed.at, tag }].slice(-PAST_MAX) };
  };
  const on = (ed: Ed) => ed.at < ed.lines.length;

  /**
   * What a new line starts with: the lowest number (a repeat of one is none, so 2), and the colour before
   * the last, so two in turn make stripes. Only a colour the word offers: an older line may have another.
   */
  function fresh(ed: Ed, w: Word, d: number, at: number): Line {
    const had = ed.lines.slice(0, at).filter((l) => l.w === w.id && l.c && w.c?.includes(l.c)).map((l) => l.c!);
    const c = w.c && (had.findLast((x) => x !== had.at(-1)) ?? w.c.find((x) => x !== had.at(-1))!);
    return { w: w.id, d, ...(w.n ? { n: w.holds ? Math.max(2, w.n[0]) : w.n[0] } : {}), ...(c ? { c } : {}) };
  }

  return {
    /** A new line under the lit one: inside it when it is a repeat, else on its level. */
    add(ed: Ed, id: string): Ed {
      const w = words.find((x) => x.id === id);
      if (!w) return ed;
      const l = on(ed) ? ed.lines[ed.at] : null, at = l ? ed.at + 1 : ed.at, d = l ? l.d + (holds(l) ? 1 : 0) : 0;
      return to(ed, [...ed.lines.slice(0, at), fresh(ed, w, d, at), ...ed.lines.slice(at)], at);
    },
    set(ed: Ed, slot: "n" | "c", value: number | string, tag?: string): Ed {
      const l = ed.lines[ed.at], w = l && wordOf(l);
      const ok = w && (slot === "n" ? w.n && (value as number) >= w.n[0] && (value as number) <= w.n[1] : w.c?.includes(value as string));
      if (!ok || l[slot] === value) return ed;
      return to(ed, ed.lines.map((x, i) => (i === ed.at ? { ...x, [slot]: value } : x)), ed.at, tag);
    },
    /** Over the line before it on its level, with all that is inside it; the first one inside a repeat goes out over it. */
    up(ed: Ed): Ed {
      if (!on(ed)) return ed;
      const { lines, at } = ed, e = endOf(lines, at), p = before(lines, at), q = p >= 0 ? p : parentOf(lines, at);
      if (q < 0) return ed;
      return to(ed, [...lines.slice(0, q), ...shift(lines.slice(at, e), p >= 0 ? 0 : -1), ...lines.slice(q, at), ...lines.slice(e)], q);
    },
    /** Under the one after it, or out under the repeat when it is the last one inside. */
    down(ed: Ed): Ed {
      if (!on(ed)) return ed;
      const { lines, at } = ed, e = endOf(lines, at), mine = lines.slice(at, e);
      if (e < lines.length && lines[e].d === lines[at].d) {
        const e2 = endOf(lines, e);
        return to(ed, [...lines.slice(0, at), ...lines.slice(e, e2), ...mine, ...lines.slice(e2)], at + e2 - e);
      }
      return lines[at].d ? to(ed, [...lines.slice(0, at), ...shift(mine, -1), ...lines.slice(e)], at) : ed;
    },
    /** Into the repeat right above it, as the last line there. */
    into(ed: Ed): Ed {
      if (!on(ed)) return ed;
      const { lines, at } = ed, e = endOf(lines, at), p = before(lines, at);
      return p >= 0 && holds(lines[p]) ? to(ed, [...lines.slice(0, at), ...shift(lines.slice(at, e), 1), ...lines.slice(e)], at) : ed;
    },
    /** Out of the repeat it is in, to right under it. */
    out(ed: Ed): Ed {
      if (!on(ed) || !ed.lines[ed.at].d) return ed;
      const { lines, at } = ed, e = endOf(lines, at), pe = endOf(lines, parentOf(lines, at));
      return to(ed, [...lines.slice(0, at), ...lines.slice(e, pe), ...shift(lines.slice(at, e), -1), ...lines.slice(pe)], pe - (e - at));
    },
    /** A repeat takes the line above it in, as its first: so she can put one round what she has already made. */
    take(ed: Ed): Ed {
      if (!on(ed) || !holds(ed.lines[ed.at])) return ed;
      const { lines, at } = ed, p = before(lines, at);
      return p < 0 ? ed : to(ed, [...lines.slice(0, p), lines[at], ...shift(lines.slice(p, at), 1), ...lines.slice(at + 1)], p);
    },
    /** The line goes. What was inside a repeat stays, one level out. */
    remove(ed: Ed): Ed {
      if (!on(ed)) return ed;
      const { lines, at } = ed, e = endOf(lines, at), rest = [...lines.slice(0, at), ...shift(lines.slice(at + 1, e), -1), ...lines.slice(e)];
      return to(ed, rest, Math.max(0, Math.min(at, rest.length - 1)));
    },
    /** Another program altogether (begin again): one step to undo. */
    replace: (ed: Ed, lines: readonly Line[]): Ed => (same(ed.lines, lines) ? ed : to(ed, lines, Math.min(ed.at, lines.length))),
    undo(ed: Ed): Ed {
      const last = ed.past.at(-1);
      return last ? { lines: last.lines, at: last.at, past: ed.past.slice(0, -1) } : ed;
    },
  };
}

/** Two digits typed after each other are one number when they can be: 1 and 4 are 14. */
export const TYPE_MS = 1500;
export function typed(digit: number, last: { digit: number; at: number } | null, now: number, [lo, hi]: readonly [number, number]): number | null {
  const both = last && now - last.at < TYPE_MS ? last.digit * 10 + digit : 0;
  if (both >= lo && both <= hi && both > 9) return both;
  return digit >= lo && digit <= hi ? digit : null;
}
