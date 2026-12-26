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

/** One of the three stars as she reads about it: its name, what it takes, how it stands now, and whether she has it. */
export interface Rung { name: string; takes: string; now: string; got: boolean }

/**
 * All three stars at one level, so she can see why she has the ones she has and what is missing for the next. The same rule
 * as `after`, in her own language. `of`: how many a round has. `board`: they are puzzles to solve and not questions to
 * answer, and this is what one is called («en historie»); what counts is that she did it without being given the answer. `round`: the one she just finished.
 */
export function ladder(s: Standing, of: number, o: { board?: string; /** Its own words for so many of them: "alle 3" → «Kom fram på alle 3 reiser». */ task?: (n: string) => string; today: string; round?: { right: number; asked: number } }): Rung[] {
  const { board, round: r } = o, need = (tenths: number) => Math.ceil((of * tenths) / 10), one = of === 1;
  const all = (n: number) => (n === of ? `alle ${of}` : `minst ${n} av ${of}`), cap = (t: string) => t[0].toUpperCase() + t.slice(1);
  const task = (n: number) => (o.task ? o.task(all(n)) : board ? `Løs ${one ? board : all(n)} på egen hånd` : `${cap(all(n))} riktige på første forsøk`);
  /** What this round was, against what it takes. */
  const short = (n: number) => (!r || r.right >= n ? "" : one ? "Denne gangen fikk du hjelp med svaret." : `Denne gangen klarte du ${r.right}. Du mangler ${n - r.right}.`);
  const did = !!r && r.right * 10 >= r.asked * 8;
  const [eight, nine] = [need(8), need(9)], days = s.nine
    ? `1 av 2 dager er klar${s.nine === o.today ? ", og det var i dag. Den andre kan du ta i morgen, eller en annen dag." : `. ${short(nine) || "Du mangler én dag."}`}`
    : s.stars > 0 ? `0 av 2 dager er klare.${s.stars > 1 && short(nine) ? ` ${short(nine)}` : ""}` : "";
  return [
    { name: STAR_NAME[1], takes: board && one ? `Gjør ferdig ${board}, med eller uten hjelp` : "Spill en hel runde", now: s.stars > 0 ? "Det har du gjort." : "", got: s.stars > 0 },
    { name: STAR_NAME[2], takes: task(eight), now: s.stars > 1 ? (did ? (one ? "Det klarte du nå." : `Det klarte du nå, med ${r!.right} av ${r!.asked}.`) : r ? "Det har du klart før." : "Det har du klart.") : short(eight), got: s.stars > 1 },
    { name: STAR_NAME[3], takes: `${task(nine)}, på to forskjellige dager`, now: s.stars > 2 ? "Det har du klart." : days, got: s.stars > 2 },
  ];
}
/** What counts, in a line under them. `help`: for a puzzle, what a game says about its own help. */
export const counts = (board: boolean, help = "Hjelp underveis er lov. Bare «Vis svaret» gjør at det ikke teller."): string =>
  `${board ? help : "Bare det første svaret ditt på hvert spørsmål teller."} Stjerner du har fått, mister du aldri.`;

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
