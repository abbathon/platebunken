/**
 * Which record in his crate a music video belongs to (owner, 2026-12-14).
 *
 * In his video room a video with a record wears that record's sleeve, the crate puts a small TV
 * on the record, and the end of the video offers the record. The parent can pick the record in
 * /admin, or "none"; until then the server matches:
 *
 *   1. the artist: the same name, ignoring case, accents, punctuation, spaces and a leading "The";
 *   2. of that artist's records, the one with a track of the video's title;
 *   3. else that artist's first record in the crate.
 *
 * No artist match is no record: a video is never put on a stranger's sleeve.
 */
export interface CrateRecord {
  uri: string;
  artist: string;
  title: string;
  tracks: readonly { title: string }[];
}

/** For comparing names: lower case, no accents or punctuation, no leading "the", single spaces. */
export function norm(s: string): string {
  return s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[øØ]/g, "o").replace(/[æÆ]/g, "ae").replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ").trim().replace(/^the /, "");
}

/** A song title without what YouTube and the shops add: "(Remastered 2011)", "- Live", "[Official]". */
export function songTitle(s: string): string {
  return norm(s.replace(/\s*[([].*?[)\]]\s*/g, " ").replace(/\s+[-–—]\s+.*$/, ""));
}

/** An artist's name for comparing: `norm` without spaces too, so "AC/DC" is "ACDC". */
const artistKey = (s: string) => norm(s).replace(/ /g, "");

export function matchRecord<R extends CrateRecord>(video: { artist: string; title: string }, crate: readonly R[]): R | null {
  const a = artistKey(video.artist);
  if (!a) return null;
  const theirs = crate.filter((r) => artistKey(r.artist) === a);
  if (!theirs.length) return null;
  const t = songTitle(video.title);
  if (t) {
    const withSong = theirs.find((r) => r.tracks.some((tr) => songTitle(tr.title) === t));
    if (withSong) return withSong;
  }
  return theirs[0]!;
}

/**
 * The record a video shows: the parent's choice when it is still in his crate ('' is "none"),
 * else the match.
 */
export function recordFor<R extends CrateRecord>(
  video: { artist: string; title: string }, chosen: string | null, crate: readonly R[],
): { record: R | null; auto: boolean } {
  if (chosen === "") return { record: null, auto: false };
  if (chosen) {
    const r = crate.find((x) => x.uri === chosen);
    if (r) return { record: r, auto: false };
  }
  return { record: matchRecord(video, crate), auto: true };
}
