/**
 * The block list: artists and records a parent never wants either child to see again.
 *
 * It exists for the older child's open gate (docs/plans/2026-11-29-studio-and-sibling.md §5.6).
 * She plays anything clean and the parent reviews afterwards, so the parent needs a way to say
 * "never this again" that outlasts the next search. It applies to BOTH children, because a
 * parent who blocks an artist for one is not asking for it to keep turning up for the other.
 *
 * Matching is on folded names, not uris. Qobuz gives one record several ids (a remaster, a
 * territory variant), and a block that only caught the uri the parent happened to see would
 * let the same cover back in a week later. The folding is the curation worker's (`foldName`),
 * so "The Beatles" and "beatles" are one artist here exactly as they are there.
 *
 * A block is a filter on the way OUT, never a withdrawal. Nothing in `approved` changes, so the
 * append-only crate keeps every position, and an unblock — the undo for a mis-tap on a phone —
 * puts everything back exactly where it was.
 */
import type { DatabaseSync } from "node:sqlite";
import { foldName } from "../curate/sources.ts";

export type BlockKind = "artist" | "album";

export interface BlockInput {
  kind: BlockKind;
  artist: string;
  /** Required for an album block. */
  title?: string | null;
  /** The uri the parent was looking at. Kept for the list only; matching ignores it. */
  uri?: string | null;
}

export interface Block {
  kind: BlockKind;
  key: string;
  artist: string;
  title: string | null;
  uri: string | null;
  blockedAt: string;
}

/**
 * A name folded for matching, or its lower-cased self when folding leaves nothing.
 *
 * `foldName` keeps only a-z and 0-9, so a name written entirely in another script folds to "".
 * Without this fallback, blocking one such artist would block every other one too.
 */
const fold = (s: string): string => foldName(s) || s.trim().toLowerCase();

export const artistKey = (artist: string): string => fold(artist);

/** The same shape as `releaseKey` in curate/worker.ts, with the fallback above. */
export const albumKey = (artist: string, title: string): string => `${fold(artist)}|${fold(title)}`;

export function block(db: DatabaseSync, b: BlockInput): Block {
  const artist = b.artist.trim();
  const title = (b.title ?? "").trim();
  if (!artist) throw new Error("A block needs an artist.");
  if (b.kind === "album" && !title) throw new Error("An album block needs a title.");
  const key = b.kind === "artist" ? artistKey(artist) : albumKey(artist, title);
  const at = new Date().toISOString();
  // DO NOTHING on a repeat: the first block is the one the parent made, and a second tap from a
  // digest that is a week old must not rewrite when it happened.
  db.prepare(
    `INSERT INTO block (kind, key, artist, title, uri, blocked_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(kind, key) DO NOTHING`,
  ).run(b.kind, key, artist, b.kind === "album" ? title : null, b.uri ?? null, at);
  return blocks(db).find((x) => x.kind === b.kind && x.key === key)!;
}

export function unblock(db: DatabaseSync, kind: BlockKind, key: string): boolean {
  return Number(db.prepare(`DELETE FROM block WHERE kind = ? AND key = ?`).run(kind, key).changes) > 0;
}

export function blocks(db: DatabaseSync): Block[] {
  return (db.prepare(`SELECT * FROM block ORDER BY blocked_at DESC, key`).all() as Record<string, unknown>[])
    .map((r) => ({
      kind: r.kind as BlockKind,
      key: r.key as string,
      artist: r.artist as string,
      title: (r.title as string | null) ?? null,
      uri: (r.uri as string | null) ?? null,
      blockedAt: r.blocked_at as string,
    }));
}

/** Which block row hides a record: enough to undo it with `unblock(kind, key)`. */
export interface BlockMatch {
  kind: BlockKind;
  key: string;
}

export interface BlockList {
  readonly size: number;
  isBlocked(a: { artist: string; title: string }): boolean;
  /**
   * Every block that hides this record, the artist's first: an album block under an artist
   * block changes nothing until the artist block is gone. Empty when it is not blocked.
   * For /admin's search (P6), which shows a blocked record with its unblock button.
   */
  matching(a: { artist: string; title: string }): BlockMatch[];
}

/**
 * The list, loaded once, as a matcher. Read per request rather than cached in the process: a
 * block pressed on the parent's phone must take effect on the next thing either child sees,
 * and the table is a handful of rows.
 */
export function blockList(db: DatabaseSync): BlockList {
  const artists = new Set<string>();
  const albums = new Set<string>();
  for (const b of blocks(db)) (b.kind === "artist" ? artists : albums).add(b.key);
  return {
    size: artists.size + albums.size,
    isBlocked: (a) => artists.has(artistKey(a.artist)) || albums.has(albumKey(a.artist, a.title)),
    matching: (a) => {
      const out: BlockMatch[] = [];
      const ak = artistKey(a.artist), rk = albumKey(a.artist, a.title);
      if (artists.has(ak)) out.push({ kind: "artist", key: ak });
      if (albums.has(rk)) out.push({ kind: "album", key: rk });
      return out;
    },
  };
}

/** `<provider>://album/<id>`: `qobuz://album/0060254728`, `library://album/7`. */
const ALBUM_URI = /^[a-z0-9_-]+:\/\/album\/[^\s/]+$/;

/** An album's name as the block list matches it, looked up by uri: the store first, then Music Assistant. */
export type AlbumNamer = (uri: string) => Promise<{ artist: string; title: string } | null>;

const describe = (b: Block) => b.kind === "artist" ? `artist  ${b.artist}` : `album   ${b.artist} — ${b.title}${b.uri ? `  (${b.uri})` : ""}`;

/**
 * `pb block [list | album <uri> | album "<artist>" "<title>"]` and `pb unblock album …`, as a
 * function the tests can call. The same `block()` /admin's Uke page uses, so the record is
 * hidden for both children everywhere the block list is read: search, Topplista, Spillelister,
 * Mer fra, the wall and the play gate. Matching is by folded artist and title, so every copy of
 * the record goes with the one the parent saw. `name` is asked only for a uri; a parent whose
 * Music Assistant is away can give the artist and title instead.
 */
export async function blockCommand(
  db: DatabaseSync, verb: "block" | "unblock", args: readonly string[], name: AlbumNamer,
): Promise<{ ok: boolean; message: string }> {
  const [what = "list", ...rest] = args;
  if (verb === "block" && (what === "list" || what === "show")) {
    const all = blocks(db);
    return { ok: true, message: all.length ? `blocked for both children:\n${all.map((b) => `  ${describe(b)}`).join("\n")}` : "nothing is blocked" };
  }
  if (what !== "album") return { ok: false, message: verb === "block" ? `Use pb block list, pb block album <uri> or pb block album "<artist>" "<title>".` : `Use pb unblock album <uri> or pb unblock album "<artist>" "<title>".` };
  const [first, second] = rest;
  if (!first) return { ok: false, message: `${verb} album needs an album uri (qobuz://album/<id>).` };
  let uri: string | null = null;
  let named: { artist: string; title: string } | null = null;
  if (ALBUM_URI.test(first) && rest.length === 1) {
    uri = first;
    if (verb === "unblock") {
      // The block made from this uri, whatever the record is called today.
      const b = blocks(db).find((x) => x.kind === "album" && x.uri === uri);
      if (b) return { ok: unblock(db, "album", b.key), message: `no longer blocked: ${b.artist} — ${b.title}` };
    }
    named = await name(uri);
    if (!named) return { ok: false, message: `Found no album ${uri}, in the store or in Music Assistant.` };
  } else if (rest.length === 2) {
    named = { artist: first, title: second! };
  } else {
    return { ok: false, message: `"${first}" is not an album uri (provider://album/id).` };
  }
  if (verb === "unblock") {
    const key = albumKey(named.artist, named.title);
    return unblock(db, "album", key)
      ? { ok: true, message: `no longer blocked: ${named.artist} — ${named.title}` }
      : { ok: false, message: `${named.artist} — ${named.title} is not blocked.` };
  }
  try {
    const b = block(db, { kind: "album", artist: named.artist, title: named.title, uri });
    return { ok: true, message: `blocked for both children: ${b.artist} — ${b.title}\nundo: pb unblock album ${b.uri ?? `"${b.artist}" "${b.title}"`}` };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}
