/**
 * Every word the learning games (Telletromma, Bokstavbandet) say, and nothing else. Pure, so the
 * server can hold its clip route to exactly this list (app.ts, `/api/studio/word`): a page can
 * ask Piper for these words and no others.
 *
 * Research 21 §3.2: the number words and the letter names come from Piper, the house's own voice.
 * Letter SOUNDS ("sss", "mmm") cannot: a speech voice given "s" says the name. They are
 * recorded by the parent in /admin (store/studio.ts, `studio_letter`) and are not words: they
 * are not here, and Piper is never asked for them. A letter with no recording is said by its
 * name. For the nine vowels the name is the sound.
 */

/** én … ti, by number (0 is never said). */
export const NUMBER_WORDS = ["null", "én", "to", "tre", "fire", "fem", "seks", "sju", "åtte", "ni", "ti"] as const;

/** Letter names spelled so a Norwegian voice says the name (research 21: check H, K, W, Y, Æ by ear). */
export const LETTER_NAMES: Readonly<Record<string, string>> = {
  A: "a", B: "be", C: "se", D: "de", E: "e", F: "eff", G: "ge", H: "hå", I: "i", J: "je", K: "kå", L: "ell", M: "emm",
  N: "enn", O: "o", P: "pe", Q: "ku", R: "ærr", S: "ess", T: "te", U: "u", V: "ve", W: "dobbeltve", X: "eks", Y: "y",
  Z: "sett", Æ: "æ", Ø: "ø", Å: "å",
};

/** "Tre slag": how many it was, as the voice says it after the count ("ett", not "én", before slag). */
const slag = (n: number): string => `${n === 1 ? "Ett" : NUMBER_WORDS[n][0].toUpperCase() + NUMBER_WORDS[n].slice(1)} slag`;

/**
 * Praise names what happened (research 17): the count again, as how many it was. He got there
 * himself: "Tre slag!". The giant helped: "Sammen ble det tre slag."
 */
export function praise(n: number, himself: boolean): string {
  return himself ? `${slag(n)}!` : `Sammen ble det ${slag(n).toLowerCase()}.`;
}

/** Telletromma's words: the numbers first (needed at once), then the praise. */
export const TELLE_WORDS: readonly string[] = [
  ...NUMBER_WORDS.slice(1),
  ...NUMBER_WORDS.slice(1).flatMap((_, k) => [praise(k + 1, true), praise(k + 1, false)]),
];

/** Bokstavbandet's words: the 29 letter names. */
export const BOKSTAV_WORDS: readonly string[] = Object.values(LETTER_NAMES);

/** All of it: what the server's clip route will say. */
export const LEARN_WORDS: ReadonlySet<string> = new Set([...TELLE_WORDS, ...BOKSTAV_WORDS]);
