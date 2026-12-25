/**
 * What her stars mean (2026-12-24): one rule, used by the server (practice.ts) and by the page's
 * end screen (ui/src/veggen/spill/ui.ts). Pure, and it imports nothing: the page bundles it.
 *
 *   ★    Øvd           a finished round, whatever the result
 *   ★★   Kan det       8 of 10 right at the first try, in one round
 *   ★★★  Kan det godt  9 of 10 right at the first try, in two rounds on two different days
 *
 * They never go down, and how fast she was or how many days in a row has no part in them.
 */

/** A finished round, as the rule sees it. `day` is the calendar day she played it, "2026-12-24". */
export interface Result {
  right: number;
  asked: number;
  day: string;
  /** Played before 2026-12-24, when six right gave ★, eight ★★ and a perfect round ★★★: what that gave her stands. */
  old?: boolean;
}

/** Where she stands in one game at one level: her stars, and the first day she had nine of ten there. */
export interface Standing { stars: number; nine: string | null }
export const NONE: Standing = { stars: 0, nine: null };

const nineOfTen = (r: Result) => r.asked > 0 && r.right * 10 >= r.asked * 9;
const eightOfTen = (r: Result) => r.asked > 0 && r.right * 10 >= r.asked * 8;
const threeOfTen = (r: Result) => r.asked > 0 && r.right * 10 <= r.asked * 3;

/** The rule until 2026-12-24. Only for rounds played under it. */
function oldStars(r: Result): number {
  return r.right >= r.asked ? 3 : r.right * 10 >= r.asked * 8 ? 2 : r.right * 10 >= r.asked * 6 ? 1 : 0;
}

/** Her standing after one more round. Never lower than before it. */
export function after(before: Standing, r: Result): Standing {
  if (r.asked <= 0) return before;
  const nine = nineOfTen(r);
  return {
    stars: Math.max(before.stars, eightOfTen(r) ? 2 : 1, nine && before.nine !== null && before.nine !== r.day ? 3 : 0, r.old ? oldStars(r) : 0),
    nine: before.nine ?? (nine ? r.day : null),
  };
}

/** The rule over all the rounds of one game at one level, whatever order they come in. */
export const standing = (rounds: readonly Result[]): Standing => rounds.reduce(after, NONE);

/** What her stars are called, by their number. */
export const STAR_NAME = ["", "Øvd", "Kan det", "Kan det godt"] as const;

/** What the next star takes, in one line she reads herself. `of`: how many a round has. */
export function nextStar(s: Standing, of = 10): string {
  if (of < 10 && s.stars < 3 && s.stars > 0) {
    // A short round (one board, four codes): the same rule, in its own number.
    const need = (tenths: number) => Math.ceil((of * tenths) / 10), all = (n: number) => (of === 1 ? "løs den på egen hånd" : n === of ? `alle ${of} riktige` : `${n} av ${of} riktige`);
    if (s.stars === 1) return `Neste stjerne: ${all(need(8))}${of === 1 ? "" : " på første forsøk"}.`;
    return s.nine ? `Neste stjerne: ${all(need(9))}, en annen dag også.` : `Neste stjerne: ${all(need(9))}, på to forskjellige dager.`;
  }
  if (s.stars >= 3) return "Du har alle tre stjernene.";
  if (s.stars === 2) return s.nine ? "Neste stjerne: 9 av 10 riktige en annen dag også." : "Neste stjerne: 9 av 10 riktige, på to forskjellige dager.";
  return s.stars === 1 ? "Neste stjerne: 8 av 10 riktige på første forsøk." : "Første stjerne: spill en hel runde.";
}

// ── which level fits her: advice, never a lock ──────────────────────
/** Before her rounds say anything: she reads well, so Norwegian starts a trinn up. */
export const startLevel = (subject: string): number => (subject === "norsk" ? 3 : 2);

/**
 * The level that fits, from one game's rounds, oldest first. Two in a row at a level decide: both
 * 9–10 right, the next one up; both 3 or fewer, the one below; six of ten or more together, that
 * level; less, no higher than that. The page keeps it to the levels the game has.
 */
export function fitting(subject: string, rounds: readonly (Result & { level: number })[] = []): number {
  let fits = startLevel(subject);
  const last = new Map<number, Result>();
  for (const r of rounds) {
    const p = last.get(r.level);
    last.set(r.level, r);
    if (!p) continue;
    if (nineOfTen(p) && nineOfTen(r)) fits = Math.max(fits, r.level + 1);
    else if (threeOfTen(p) && threeOfTen(r)) fits = Math.min(fits, r.level - 1);
    else if ((p.right + r.right) * 10 >= (p.asked + r.asked) * 6) fits = r.level;
    else fits = Math.min(fits, r.level);
  }
  return fits;
}

/** For the parent: the rounds in a row, up to the last one at a level, that were too easy or too hard; null when it fits. */
export function advice(rounds: readonly Result[]): { way: "up" | "down"; rounds: number } | null {
  for (const [way, is] of [["up", nineOfTen], ["down", threeOfTen]] as const) {
    let n = 0;
    while (n < rounds.length && is(rounds[rounds.length - 1 - n])) n++;
    if (n >= 2) return { way, rounds: n };
  }
  return null;
}
