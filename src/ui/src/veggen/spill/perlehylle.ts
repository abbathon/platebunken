/**
 * Perlekoden's two places to keep things. Her shelf on the home server (server/perler.ts) has what she
 * chose to keep. The page's own memory has what she is working on, so that nothing is lost when she
 * goes out of the room, or when the server does not answer.
 */
import { cleanColours, cleanProgram, type Line } from "../../../../store/perleprogram.ts";

export interface Pattern { id: number; name: string; lines: Line[] }
/** `colours`: the beads she has, or null from a server that does not know. */
export interface Shelf { items: Pattern[]; max: number; colours: string[] | null }
/** `reason`: the server's word for a no; "away" when it did not answer. */
export type Answer = { shelf: Shelf | null; ok: boolean; id: number | null; reason: string };

const ASK_MS = 8_000;
function shelfOf(v: unknown): Shelf | null {
  const s = v as { items?: { id: number; name: string; lines: unknown }[]; max?: number; colours?: unknown } | null;
  if (!Array.isArray(s?.items)) return null;
  return { max: Number(s.max) || 40, colours: cleanColours(s.colours), items: s.items.flatMap((p) => { const lines = cleanProgram(p.lines); return lines ? [{ id: Number(p.id), name: String(p.name), lines }] : []; }) };
}
/** Every answer is read to its end: one left unread holds its connection open. */
async function ask(path: string, body?: object): Promise<Answer> {
  try {
    const r = await fetch(`/api/perler${path}`, { method: body ? "POST" : "GET", cache: "no-store", signal: AbortSignal.timeout(ASK_MS), ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}) });
    const v = JSON.parse(await r.text()) as { ok?: boolean; id?: number; reason?: string };
    return { shelf: shelfOf(v), ok: r.ok && v.ok !== false, id: Number.isInteger(v.id) ? v.id! : null, reason: v.reason ?? (r.ok ? "" : "away") };
  } catch { return { shelf: null, ok: false, id: null, reason: "away" }; }
}
export const readShelf = (): Promise<Answer> => ask("");
export const keep = (p: { id?: number; name?: string; lines?: readonly Line[] }): Promise<Answer> => ask("", p);
export const takeAway = (id: number): Promise<Answer> => ask("/remove", { id });
export const bringBack = (): Promise<Answer> => ask("/back", {});
export const keepColours = (colours: readonly string[]): Promise<Answer> => ask("/colours", { colours });

// ── what she is working on ──────────────────────────────────────────
const KEY = "veggen.perlekoden";
const PLACE = /^([a-z]+|p\d+)$/;
/** By where the work belongs: a card's id, or "p3" for a pattern on the shelf. `rows`: how far she has come in Perle den.
 * `colours`: the beads she has, as last known here; `owed` while the server has not been told of them. */
export interface Desk { last: string; drafts: Record<string, Line[]>; rows: Record<string, number>; colours: string[] | null; owed: boolean }
export function readDesk(): Desk {
  const out: Desk = { last: "", drafts: {}, rows: {}, colours: null, owed: false };
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Desk>;
    if (PLACE.test(String(v.last))) out.last = v.last!;
    out.colours = cleanColours(v.colours);
    out.owed = !!out.colours && v.owed === true;
    for (const [k, raw] of Object.entries(v.drafts ?? {})) { const lines = cleanProgram(raw); if (lines && PLACE.test(k)) out.drafts[k] = lines; }
    for (const [k, n] of Object.entries(v.rows ?? {})) if (Number.isInteger(n) && n > 0) out.rows[k] = n;
  } catch { /* a private window, or not what we wrote: an empty desk */ }
  return out;
}
export function saveDesk(d: Desk): void { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* it lasts as long as the page */ } }
