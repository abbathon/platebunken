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
 * How it is now. A night belongs to the evening it began: with `starts` on a Monday, the hours after
 * midnight that Monday are Sunday's, and free.
 */
export function nightOf(b: Bedtime | null, at = new Date()): Night {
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
