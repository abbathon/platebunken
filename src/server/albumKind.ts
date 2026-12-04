/**
 * Singel, EP, LP or Samling: what kind of record an album is, for the label on her sleeves,
 * the shop, the record page, Samlekort and the HA dashboard (0.9.24).
 *
 * ## The rule
 *
 * 1. Music Assistant's `album_type` from a FULL `music/item_by_uri` answer, when it says
 *    something: album → lp, single → single, ep → ep, compilation → samling, and live or
 *    soundtrack → lp (a whole record, as she would see it). MA 2.10 with Qobuz answers
 *    "unknown" for every album in `music/artists/artist_albums` and in a playlist's songs, so
 *    those lists say nothing; the full lookup (albumLookup.ts) does classify.
 * 2. Otherwise the track count, when it is known (her wall's records carry their number line,
 *    a record's page fetches it): 1–3 → single, 4–6 → ep, 7 or more → lp.
 * 3. Otherwise null: no label. A label can appear after a refresh, never a wrong guess.
 * 4. On top (0.9.25): a record the rule calls an LP whose TITLE says compilation is Samling
 *    (`isCompilationTitle`). Qobuz through MA's full lookup calls "The Essential Michael
 *    Jackson" and "Number Ones" an album. Only an LP is overruled: a single called "Best of
 *    You" stays a single, and a record with no label gets none from its title alone.
 *
 * No Music Assistant command is ever sent for a label: the type comes from what the album
 * lookup already keeps (`useKeptTypes`), or from the answer in hand.
 */

export type AlbumKind = "single" | "ep" | "lp" | "samling";

const BY_TYPE: Record<string, AlbumKind> = {
  album: "lp", single: "single", ep: "ep", compilation: "samling", live: "lp", soundtrack: "lp",
};

/**
 * Titles that name a compilation. Careful with the short words: "Hits" only at the very end
 * of the title or after greatest/biggest/all the ("Hits Different" is not one); "Singles"
 * only as the whole title or "The Singles…"; "Gold" not at all on its own (a title like
 * "Gold" is as often a studio album, and "Gold: Greatest Hits" is caught by its hits).
 */
const COMPILATION: readonly RegExp[] = [
  /\b(greatest|biggest|all the)\s+hits\b/i,
  /\bhits\s*$/i,
  /(^|\bthe\s+)(very\s+)?best\s+of\b/i,
  /\bthe\s+very\s+best\b/i,
  /\bthe\s+essential\b|\bessentials\b/i,
  /\bnumber\s+ones\b/i,
  /(^|\s)#\s?1'?s\b/i,
  /\bno\.?\s?1'?s\b/i,
  /\bcollection\b/i,
  /\banthology\b/i,
  /^(the\s+)?singles\b/i,
];

/** Does this title name a compilation? Judged with and without what is in brackets. */
export function isCompilationTitle(title: unknown): boolean {
  if (typeof title !== "string" || !title.trim()) return false;
  const bare = title.replace(/\s*[([{].*?[)\]}]\s*/g, " ").trim();
  return COMPILATION.some((re) => re.test(title) || (bare && re.test(bare)));
}

/** MA's type, when it is one that says something. */
export function kindFromType(type: unknown): AlbumKind | null {
  return typeof type === "string" ? BY_TYPE[type.toLowerCase()] ?? null : null;
}

/** By the number of songs: 1–3 single, 4–6 EP, 7+ LP. Unknown (or none): null. */
export function kindFromTracks(n: number | null | undefined): AlbumKind | null {
  if (typeof n !== "number" || !Number.isFinite(n) || n < 1) return null;
  return n <= 3 ? "single" : n <= 6 ? "ep" : "lp";
}

/** The rule: MA's type when it says something, else the track count, else null. */
export function albumKind(type: unknown, trackCount?: number | null, title?: unknown): AlbumKind | null {
  return byTitle(kindFromType(type) ?? kindFromTracks(trackCount), title);
}

/** Rule 4: an LP whose title says compilation is Samling. */
const byTitle = (k: AlbumKind | null, title: unknown): AlbumKind | null => (k === "lp" && isCompilationTitle(title) ? "samling" : k);

let kept: (uri: string) => string | undefined = () => undefined;

/**
 * Where a type MA already gave is read from: the album lookup's kept full answers (app.ts
 * hands it `albums.peek`). Reading never asks Music Assistant.
 */
export function useKeptTypes(peek: (uri: string) => string | undefined): void {
  kept = peek;
}

/**
 * The kind of the album at `uri`: the type in hand if it says something, else the kept full
 * lookup's, else the track count, else null.
 */
export function kindOf(uri: string, typeInHand?: unknown, trackCount?: number | null, title?: unknown): AlbumKind | null {
  return byTitle(kindFromType(typeInHand) ?? kindFromType(kept(uri)) ?? kindFromTracks(trackCount), title);
}
