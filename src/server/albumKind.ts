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
 *
 * No Music Assistant command is ever sent for a label: the type comes from what the album
 * lookup already keeps (`useKeptTypes`), or from the answer in hand.
 */

export type AlbumKind = "single" | "ep" | "lp" | "samling";

const BY_TYPE: Record<string, AlbumKind> = {
  album: "lp", single: "single", ep: "ep", compilation: "samling", live: "lp", soundtrack: "lp",
};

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
export function albumKind(type: unknown, trackCount?: number | null): AlbumKind | null {
  return kindFromType(type) ?? kindFromTracks(trackCount);
}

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
export function kindOf(uri: string, typeInHand?: unknown, trackCount?: number | null): AlbumKind | null {
  return kindFromType(typeInHand) ?? kindFromType(kept(uri)) ?? kindFromTracks(trackCount);
}
