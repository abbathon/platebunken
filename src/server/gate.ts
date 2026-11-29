/**
 * The gate policies, as one small strategy each (docs/plans/2026-11-29-studio-and-sibling.md §5.5).
 *
 * `approval` is the product as it has always been: nothing reaches the child's crate unless a
 * parent approved it, and the boundary is upstream of everything here — in `approve()` and in
 * the `approved_needs_review` trigger. This policy therefore adds no checks of its own. What
 * the younger child can press today plays exactly as it did, because the page only ever holds
 * uris from his crate.
 *
 * `open-with-review` is the older child's: anything Qobuz marks clean, minus the block list,
 * and the parent reviews afterwards. "Clean" means Qobuz's `parental_warning` came through as
 * `metadata.explicit === false`. Unknown is NOT clean — absent is never clean
 * (docs/research/03 §4) — so a record the catalogue said nothing about is treated as explicit.
 * For the approval child the same flag stays advisory, as ARCHITECTURE.md §5 says: a person
 * looked at the cover.
 */
import type { Gate } from "../store/profiles.ts";
import type { BlockList } from "../store/blocks.ts";

/** Only a record explicitly marked clean is clean. */
export const isClean = (explicit: boolean | null | undefined): boolean => explicit === false;

export interface GateAlbum {
  artist: string;
  title: string;
  explicit: boolean | null;
}

export interface GatePolicy {
  readonly gate: Gate;
  /**
   * May this profile play this album? `null` is an album the store has never written down,
   * which has no marking at all.
   */
  mayPlay(album: GateAlbum | null, blocks: BlockList): boolean;
  /** May the child put this album on her own wall herself? */
  maySelfPin(album: GateAlbum | null, blocks: BlockList): boolean;
  /** What a search may show this child. Order is kept; nothing is added. */
  filterSearch<T extends GateAlbum>(results: readonly T[], blocks: BlockList): T[];
}

const approval: GatePolicy = {
  gate: "approval",
  mayPlay: () => true,
  maySelfPin: () => false,
  // Search is off for him, and not as a switch: a result list is a way to reach music that no
  // one approved, which is the one thing this gate exists to make impossible.
  filterSearch: () => [],
};

const passes = (a: GateAlbum | null, blocks: BlockList): boolean =>
  !!a && isClean(a.explicit) && !blocks.isBlocked(a);

const openWithReview: GatePolicy = {
  gate: "open-with-review",
  mayPlay: passes,
  maySelfPin: passes,
  filterSearch: (results, blocks) => results.filter((r) => passes(r, blocks)),
};

const POLICIES: Readonly<Record<Gate, GatePolicy>> = {
  approval,
  "open-with-review": openWithReview,
};

/**
 * The policy for a gate. Throws on anything else rather than defaulting: a typo that quietly
 * became the open gate would be the worst bug this product could have, and one that quietly
 * became the closed gate would hide the typo.
 */
export function policyFor(gate: Gate): GatePolicy {
  const p = POLICIES[gate];
  if (!p) throw new Error(`No gate policy called "${gate}".`);
  return p;
}
