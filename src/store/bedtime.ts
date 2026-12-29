/**
 * The rule of bedtime, pure: when a child's things sleep. The server decides by it (server/bedtime.ts), and the
 * tablet does when it is away from home and has no server to ask (veggen/tablet.ts).
 */

/** `starts`: the first evening it holds, or null for already. */
export interface Bedtime { from: string; until: string; starts: string | null }

/** The pages say it this long before. */
export const NOTICE_MIN = 5;

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/, DAY = /^\d{4}-\d{2}-\d{2}$/;
const pad = (n: number) => String(n).padStart(2, "0");
const dayOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const mins = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));

/** A real day, and not one the calendar rolls over (31 February). */
const isDay = (x: unknown): x is string => typeof x === "string" && DAY.test(x) && dayOf(new Date(`${x}T12:00:00`)) === x;

/** Two valid, different times and a real day or none; anything else is no bedtime. */
export function bedtimeOf(v: unknown): Bedtime | null {
  if (!v || typeof v !== "object") return null;
  const { from, until, starts = null } = v as Record<string, unknown>;
  if (typeof from !== "string" || typeof until !== "string" || !HHMM.test(from) || !HHMM.test(until) || from === until) return null;
  if (starts !== null && !isDay(starts)) return null;
  return { from, until, starts };
}

export interface Night {
  asleep: boolean;
  /** When it wakes, "07:00"; null when there is no bedtime. */
  until: string | null;
  /** Minutes it has slept, while it does. */
  slept: number | null;
  /** Minutes left, in the last few before it sleeps. */
  soon: number | null;
}

/**
 * Tonight's exception, set from Home Assistant (server/haBridge.ts): the children's things sleep from `from`
 * to `until`, both in ms, and not by the hours. It never touches the hours, and it is over by itself at `until`:
 * nobody has to put anything back.
 */
export interface Exception { kind: "longer" | "now"; from: number; until: number }
export type ExceptionPress = "longer" | "now" | "normal";
export const LONGER_MIN = 30;
/** Pressed again and again, "longer" ends here: this long past bedtime, or past now when bedtime has been. */
export const LONGER_MAX_MIN = 120;
/** When it wakes after "sleep now" for a child with no bedtime. */
const WAKES = "07:00";

/** With room for the day in October that has 25 hours. */
const DAY_MS = 26 * 3_600_000;

/** A stored exception, or null: nonsense, or over. */
export function exceptionOf(v: unknown, at = new Date()): Exception | null {
  if (!v || typeof v !== "object") return null;
  const { kind, from, until } = v as Record<string, unknown>;
  if ((kind !== "longer" && kind !== "now") || !Number.isFinite(from) || !Number.isFinite(until)) return null;
  const t = { kind, from: from as number, until: until as number } as Exception;
  // No night is longer than a day: a clock that was wrong once must not close a child's things for a year.
  return t.from <= t.until && t.until - t.from <= DAY_MS && at.getTime() < t.until && t.from - at.getTime() <= DAY_MS ? t : null;
}

const onDay = (d: Date, add: number, hhmm: string) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + add, Number(hhmm.slice(0, 2)), Number(hhmm.slice(3))).getTime();
/** The night that is on, or the next one; null when there is none within a day. */
function nextNight(b: Bedtime, at: Date): { from: number; until: number } | null {
  const over = mins(b.from) > mins(b.until);
  for (const add of [-1, 0, 1]) {
    const from = onDay(at, add, b.from), until = onDay(at, add + (over ? 1 : 0), b.until);
    if (at.getTime() >= until) continue;
    return b.starts && dayOf(new Date(from)) < b.starts ? null : { from, until };
  }
  return null;
}

/** What a press gives. `undefined`: nothing to do (no bedtime this evening to move). */
export function press(action: ExceptionPress, b: Bedtime | null, had: Exception | null, at = new Date()): Exception | null | undefined {
  const now = at.getTime(), min = 60_000;
  if (action === "normal") return had ? null : undefined;
  if (action === "now") {
    if (nightOf(b, at, had).asleep) return undefined; // as it is: a round must not get its last minutes twice
    const wakes = b?.until ?? WAKES, today = onDay(at, 0, wakes);
    return { kind: "now", from: now, until: today > now ? today : onDay(at, 1, wakes) };
  }
  const night = b && nextNight(b, at);
  if (!night) return had?.kind === "now" ? null : undefined; // it slept by a press alone: "longer" wakes it
  const first = Math.max(now, night.from), base = had?.kind === "longer" ? Math.max(first, had.from) : first;
  // Whole minutes: the pages and the parent read a clock.
  const from = Math.ceil(Math.min(base + LONGER_MIN * min, first + LONGER_MAX_MIN * min, night.until) / min) * min;
  return { kind: "longer", from, until: night.until };
}

export const clockOf = (ms: number): string => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

/**
 * How it is now. `t` is tonight's exception, which goes before the hours while it lasts.
 * A night belongs to the evening it began: with `starts` on a Monday, the hours after
 * midnight that Monday are Sunday's, and free.
 */
export function nightOf(b: Bedtime | null, at = new Date(), t: Exception | null = null): Night {
  if ((t = exceptionOf(t, at))) {
    const ms = t.from - at.getTime(), left = Math.ceil(ms / 60_000);
    return { asleep: ms <= 0, until: clockOf(t.until), slept: ms <= 0 ? Math.floor(-ms / 60_000) : null, soon: ms > 0 && left <= NOTICE_MIN && t.from < t.until ? left : null };
  }
  if (!b) return { asleep: false, until: null, slept: null, soon: null };
  const now = at.getHours() * 60 + at.getMinutes(), from = mins(b.from), until = mins(b.until);
  const evening = now >= from, over = from > until;                      // over: past midnight, as a bedtime is
  const inside = over ? evening || now < until : evening && now < until;
  const day = new Date(at);
  if (over && !evening) day.setDate(day.getDate() - 1);
  const holds = !b.starts || dayOf(day) >= b.starts;
  const asleep = inside && holds;
  const left = from - now, soon = !inside && left > 0 && left <= NOTICE_MIN && (!b.starts || dayOf(at) >= b.starts) ? left : null;
  return { asleep, until: b.until, slept: asleep ? (now - from + 1440) % 1440 : null, soon };
}
