/**
 * "Ukas øving": what a week's school plan names that the games can practise, as a proposal for
 * the parent (2026-12-24). Pure: the plan in, a proposal out. It is read generously, because it is
 * never shown to her: the parent sees it in /admin → Uke, corrects it and confirms it
 * (store/ukas.ts), and only what was confirmed reaches her screen.
 */

/** The parts of a plan it reads (store/ukeplan.ts, StoredUkeplan). */
export interface PlanParts {
  days: { date: string; week: number }[];
  homework: { week: number; text: string; optional?: string | null }[];
  reading: string[];
  topics: { subject: string; text: string }[];
  goals: { subject: string; text: string }[];
}
export interface Proposal {
  /** The times tables named, 1 to 10. */
  tables: number[];
  /** The words listed to practise. */
  words: string[];
  /** The plan's own lines that speak of either, for the parent to read beside the proposal. */
  lines: string[];
}

export const TABLE_MAX = 10;
export const WORDS_MAX = 20;
/** A word, or a short phrase: letters, and the signs that are written inside a word. */
export const WORD = /^\p{L}[\p{L}'’-]*(?: [\p{L}'’-]+){0,2}$/u;
export const WORD_MAX = 24;

const NUMBER: Record<string, number> = { en: 1, to: 2, tre: 3, fire: 4, fem: 5, seks: 6, sju: 7, syv: 7, åtte: 8, ni: 9, ti: 10 };
const N = `(?:\\d{1,2}|${Object.keys(NUMBER).join("|")})`;
/** "7-gangen", "2- og 5-gangen", "2-, 5- og 10-gangen", "femgangen", "3 gangen", "2–5-gangen", "gangetabellen for 4". */
const TABLES = new RegExp(`(?<![\\p{L}\\d])(${N}(?:\\s*[-–]?\\s*(?:,|og|/|–|-)\\s*${N})*)\\s*[-–]?\\s*gange(?:n|tabellen|tabell)(?!\\p{L})`, "giu");
const TABLES_FOR = new RegExp(`gangetabell(?:en|ene|er)?\\s+(?:for|til|med)\\s+(${N}(?:\\s*(?:,|og)\\s*${N})*)(?![\\p{L}\\d])`, "giu");

function numbers(s: string): number[] {
  const n = (x: string) => NUMBER[x.toLocaleLowerCase("nb")] ?? Number(x);
  // Two numbers with a bare dash between them are a range; "2-, 5-" is not.
  const range = new RegExp(`^(${N})\\s*[-–]\\s*(${N})$`, "iu").exec(s.trim());
  if (range && n(range[1]) < n(range[2])) return Array.from({ length: n(range[2]) - n(range[1]) + 1 }, (_, i) => n(range[1]) + i);
  return (s.match(new RegExp(N, "giu")) ?? []).map(n);
}

export function tablesIn(text: string): number[] {
  const found = [...text.matchAll(TABLES), ...text.matchAll(TABLES_FOR)].flatMap((m) => numbers(m[1]));
  return [...new Set(found)].filter((n) => n >= 1 && n <= TABLE_MAX).sort((a, b) => a - b);
}

/** "Øveord: katt, hatt og natt." — the words after a heading that names them, to the end of the sentence. */
const LISTED = /(?:øve-?ord(?:ene)?|øvings-?ord(?:ene)?|(?:ukas|ukens|ukes|denne ukas) (?:øve)?ord|ukeord(?:ene)?|lese-?ord|gloser?|glosene)(?:\s+(?:er|denne uka|til [\p{L}]+dag))?\s*[:–-]\s*([^.!?:\n]+)/giu;

export function wordsIn(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(LISTED)) {
    // Pairs ("red – rød") are the parent's to sort out: which side she should write is not said.
    if (/\s[–=-]\s/.test(m[1])) continue;
    for (const w of m[1].split(/[,;·/]|\s+og\s+/u).map((x) => x.replace(/[«»"“”()]/g, "").trim())) if (isWord(w)) out.push(w);
  }
  return unique(out).slice(0, WORDS_MAX);
}

export const isWord = (w: string): boolean => w.length <= WORD_MAX && WORD.test(w);
/** Each once, the first way it was written. */
export const unique = (words: readonly string[]): string[] => {
  const had = new Set<string>();
  return words.filter((w) => { const k = w.toLocaleLowerCase("nb"); return !had.has(k) && had.add(k); });
};

const SPEAKS = /gange(?:n|tabell)|øve-?ord|øvings-?ord|(?:ukas|ukens|ukes) (?:øve)?ord|ukeord|lese-?ord|glose/iu;

/** What the plan says for one week: that week's homework, and the topics, goals and reading, which it gives for all its weeks. */
export function proposeWeek(plan: PlanParts, week: number): Proposal {
  const lines = [
    ...plan.homework.filter((h) => h.week === week).flatMap((h) => [h.text, h.optional ?? ""]),
    ...plan.reading, ...plan.topics.map((t) => t.text), ...plan.goals.map((g) => g.text),
  ].map((t) => t.replace(/\s+/g, " ").trim()).filter(Boolean);
  return {
    tables: [...new Set(lines.flatMap(tablesIn))].sort((a, b) => a - b),
    words: unique(lines.flatMap(wordsIn)).slice(0, WORDS_MAX),
    lines: [...new Set(lines.filter((l) => SPEAKS.test(l)))].map((l) => (l.length > 160 ? `${l.slice(0, 159)}…` : l)),
  };
}
