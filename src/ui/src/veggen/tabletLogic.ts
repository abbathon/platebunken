/** The tablet's own small rules (tablet.ts), pure. */

/** Where she is: on the covers, or in one of the games' screens (spill/ui.ts, spillAt). */
export type At = "wall" | "hub" | "levels" | "play" | "week" | "step" | "done" | "room";

/** In a round. It is not cut off by bedtime at once, nor by the page being loaded anew. */
export const inRound = (at: At): boolean => at === "play" || at === "week" || at === "step";

/** What the way back says, or null where the two tabs stand instead. */
export function backWord(at: At): string | null {
  if (at === "wall" || at === "hub") return null;
  return inRound(at) ? "Slutt" : "Alle spillene";
}

/**
 * A tablet sleeps for hours with the page open, where the kiosks are told to load a new version.
 * Coming back after this long, it loads the page anew, unless she is in the middle of something.
 */
export const STALE_MS = 60 * 60_000;
export const stale = (hiddenMs: number, at: At): boolean => hiddenMs >= STALE_MS && !inRound(at) && at !== "room";

/** A round may end after bedtime; this many minutes, then it closes too (as on her wall, main.ts). */
export const ROUND_MIN = 15;
export const closesAt = (at: At, slept: number | null): boolean => at !== "wall" && !(inRound(at) && (slept ?? 0) < ROUND_MIN);

/** No answer this many times running, and she is taken to be away from home. */
export const AWAY_AFTER = 2;

const pad = (n: number) => String(n).padStart(2, "0");
const dayOf = (d: Date) => d.toDateString();
/** "i dag kl. 12.40", "i går kl. 8.05", "26. desember kl. 12.40". */
export function whenWord(at: Date, now: Date): string {
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  const day = dayOf(at) === dayOf(now) ? "i dag" : dayOf(at) === dayOf(y) ? "i går" : at.toLocaleDateString("nb", { day: "numeric", month: "long" });
  return `${day} kl. ${at.getHours()}.${pad(at.getMinutes())}`;
}

/** The line under her records, for the parent who packs. `stored`: null while it is not known. */
export function tripLine(s: { away: boolean; heard: number | null; waiting: number; stored: { lacks: number; coversLack: number; safe: boolean; at: number } | null }, now: Date): string {
  if (s.away) {
    const home = s.heard ? `Sist hjemme ${whenWord(new Date(s.heard), now)}.` : "";
    const wait = s.waiting ? `${s.waiting === 1 ? "Én runde" : `${s.waiting} runder`} sendes når du er hjemme igjen.` : "";
    return ["Uten nett.", home, wait].filter(Boolean).join(" ");
  }
  if (!s.stored) return "";
  if (s.stored.lacks || s.stored.coversLack) return "Ikke klar for tur ennå. La siden stå åpen hjemme litt til.";
  return `Klar for tur: spillene virker uten nett. Sjekket ${whenWord(new Date(s.stored.at), now)}.${s.stored.safe ? "" : " Blir nettbrettet fullt, kan de forsvinne."}`;
}

/** The record in Qobuz's own app, which opens such addresses on Android. null for a record from elsewhere. */
export function qobuzLink(uri: string): string | null {
  const id = /^qobuz[^:]*:\/\/album\/([A-Za-z0-9]+)$/.exec(uri)?.[1];
  return id ? `https://open.qobuz.com/album/${id}` : null;
}
