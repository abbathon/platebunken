/**
 * What the tablet remembers of her for when there is no server to ask: her name, her records, her stars, which
 * games are on, the theme and the bedtime. Written as the answers come, read when the page starts (tablet.ts).
 * The pictures of the records and the page itself are the worker's (tabletTrip.ts).
 */
import type { Practice, WallAlbum } from "./api.ts";
import { type Bedtime, type Exception, bedtimeOf, exceptionOf } from "../../../store/bedtime.ts";

export interface Kept { id: string; title: string; tema: string | null; wall: WallAlbum[]; practice: Practice; hours: Bedtime | null; tonight: Exception | null }
const KEY = "nettbrett.kept", HEARD = "nettbrett.heard";

let last = "";
export function readKept(): Partial<Kept> {
  try {
    const v = JSON.parse((last = localStorage.getItem(KEY) ?? "{}")) as Partial<Kept> | null;
    if (!v || typeof v !== "object") return {};
    // Not what we wrote, or from a version that wrote something else: as if it was not there.
    const out: Partial<Kept> = { ...v, hours: bedtimeOf(v.hours), tonight: exceptionOf(v.tonight) };
    if (!Array.isArray(v.wall)) delete out.wall;
    if (!v.practice?.stars || !Array.isArray(v.practice.on)) delete out.practice;
    return out;
  } catch { return {}; }
}
export function keep(change: Partial<Kept>): void {
  const now = JSON.stringify({ ...readKept(), ...change });
  if (now === last) return;
  try { localStorage.setItem(KEY, now); last = now; } catch { /* storage blocked: it is known as long as the page is open */ }
}
export function forget(): void { try { localStorage.removeItem(KEY); localStorage.removeItem(HEARD); } catch { /* nothing there then */ } }

/** When the server last answered. Written once a minute at most. */
let wrote = 0;
export function heardNow(now = Date.now()): void {
  if (now - wrote < 60_000) return;
  wrote = now;
  try { localStorage.setItem(HEARD, String(now)); } catch { /* the line says less */ }
}
export function lastHeard(): number | null { try { return Number(localStorage.getItem(HEARD)) || null; } catch { return null; } }
