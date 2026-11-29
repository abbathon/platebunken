/**
 * The parent's weekly look at an open-gate profile, as data (docs/plans/2026-11-29-studio-and-sibling.md §2).
 *
 * The older child plays and pins without asking, and this is the "with review" half of
 * `open-with-review`: what she put on her wall and what she played, with enough of each record
 * (artist, title) to block it from the same screen. /admin draws it as the "Uke" tab, with
 * block buttons (plan §5.8). Delivery by email or notification is for later.
 *
 * Plays are counted through CHOICES, like every other number in this product, so a held key is
 * one choice and not thirty.
 */
import type { DatabaseSync } from "node:sqlite";
import { CHOICES } from "../store/crate.ts";
import { blockList, type BlockMatch } from "../store/blocks.ts";
import { coverPath } from "../ma/images.ts";

export interface DigestAlbum {
  uri: string;
  artist: string;
  title: string;
  explicit: boolean | null;
  cover: { sm: string; lg: string } | null;
  /** Already blocked since. Shown, not hidden: the parent should see that it worked. */
  blocked: boolean;
  /** The blocks that hide it, artist first, so /admin's digest can undo one (store/blocks.ts). */
  blocks: BlockMatch[];
}

const cover = (proxyId: string | null) =>
  proxyId ? { sm: coverPath(proxyId, 256, 2), lg: coverPath(proxyId, 512, 2) } : null;

export function wireDigest(db: DatabaseSync, profileId: string, days: number, at: Date = new Date()) {
  const window = Number.isFinite(days) && days > 0 ? Math.min(days, 366) : 7;
  const since = new Date(at.getTime() - window * 86_400_000).toISOString();
  const blocks = blockList(db);
  const album = (r: Record<string, unknown>): DigestAlbum => {
    const a = {
      uri: r.uri as string,
      artist: (r.artist as string) || "—",
      title: r.title as string,
      explicit: r.explicit === null || r.explicit === undefined ? null : r.explicit === 1,
      cover: cover((r.cover_proxy_id as string | null) ?? null),
    };
    const matched = blocks.matching({ artist: r.artist as string, title: a.title });
    return { ...a, blocked: matched.length > 0, blocks: matched };
  };

  const pinned = (db.prepare(
    `SELECT a.*, p.approved_at FROM approved p JOIN album a ON a.uri = p.uri
      WHERE p.profile_id = ? AND p.approved_at >= ?
      ORDER BY p.approved_at DESC, p.rowid DESC`,
  ).all(profileId, since) as Record<string, unknown>[]).map((r) => ({ ...album(r), pinnedAt: r.approved_at as string }));

  const played = (db.prepare(
    `SELECT a.*, x.plays, x.last FROM (
        SELECT uri, COUNT(*) AS plays, MAX(played_at) AS last FROM ${CHOICES}
         WHERE profile_id = ? AND played_at >= ? GROUP BY uri) x
       JOIN album a ON a.uri = x.uri
      ORDER BY x.plays DESC, x.last DESC`,
  ).all(profileId, since) as Record<string, unknown>[])
    .map((r) => ({ ...album(r), plays: Number(r.plays), lastPlayed: r.last as string }));

  return { profileId, days: window, since, pinned, played };
}
