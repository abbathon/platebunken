/**
 * What Glasset remembers (glasset.ts), in the page's own memory, so that it works in flight mode and nobody else
 * is told: the last glasses she made, which stand on the windowsill, and the kitchen card she is in the middle of.
 */
import { GLASS, helt, lagnavn, ting, TING, usikker, type Lag, type TingId } from "./glasslogikk.ts";

/** A glass put away: the liquids, bottom first, and what lies in it: where from the middle, and how high. */
export interface Glass { lag: Lag[]; inni: { id: TingId; x: number; y: number }[] }
/** Which ice melted first, as she guessed and as it went: in the glass without salt, with salt, or both at once. */
export type Is = "uten" | "med" | "likt";
export interface Kort { gjett: Is | null; skjedde: Is | null }
export interface Minne { glass: Glass[]; kort: Kort }

export const PLASSER = 6;
const KEY = "veggen.glasset", IS: readonly string[] = ["uten", "med", "likt"];
const tall = (v: unknown, fra: number, til: number): number | null => (typeof v === "number" && v >= fra && v <= til ? v : null);

/** Worth a place on the sill: something lies in the liquid, or there are two layers. A glass of water is poured out. */
export const verdt = (g: Glass): boolean => g.lag.length > 1 || (g.lag.length > 0 && g.inni.length > 0);
/** The same glass once more, whatever the places its things lie in. */
const sum = (g: Glass): string => JSON.stringify([g.lag.map((l) => [l.olje, Math.round(l.salt * 1000), Math.round(l.cm)]), g.inni.map((i) => i.id).sort()]);
/** Put on the sill, first; one like it is not kept twice, and the seventh goes. */
export const settBort = (glass: readonly Glass[], g: Glass): Glass[] => (verdt(g) ? [g, ...glass.filter((x) => sum(x) !== sum(g))].slice(0, PLASSER) : [...glass]);

/** A glass as the page could have made it, or null: the memory may be from another version, or half written. */
export function rens(v: unknown): Glass | null {
  const g = v as { lag?: unknown; inni?: unknown } | null;
  if (!Array.isArray(g?.lag) || !Array.isArray(g.inni) || g.lag.length > 3 || g.inni.length > 2) return null;
  const lag = (g.lag as Partial<Lag>[]).map((l) => ({ olje: l?.olje === true, salt: tall(l?.salt, 0, 1) ?? -1, cm: tall(l?.cm, 0.5, GLASS.hell * GLASS.maks) ?? -1 }));
  const inni = (g.inni as { id?: unknown; x?: unknown; y?: unknown }[]).map((i) => ({ id: i?.id as TingId, x: tall(i?.x, -5, 5) ?? 99, y: tall(i?.y, 0, GLASS.høyde + 5) ?? 99 }));
  if (lag.some((l) => l.salt < 0 || l.cm < 0) || helt(lag) > GLASS.maks || inni.some((i) => i.x === 99 || i.y === 99 || !TING.some((t) => t.id === i.id))) return null;
  // What the page does not know about cannot have been left lying there.
  return inni.some((i) => usikker(ting(i.id), lag)) || !verdt({ lag, inni }) ? null : { lag, inni };
}
export function les(): Minne {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}") as { glass?: unknown; kort?: Partial<Kort> }, er = (x: unknown) => (IS.includes(String(x)) ? (x as Is) : null), gjett = er(v.kort?.gjett);
    return { glass: (Array.isArray(v.glass) ? v.glass : []).flatMap((g) => rens(g) ?? []).slice(0, PLASSER), kort: { gjett, skjedde: gjett && er(v.kort?.skjedde) } };
  } catch { return { glass: [], kort: { gjett: null, skjedde: null } }; }
}
export function skriv(m: Minne): void { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* it lasts as long as the page */ } }

const og = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} og ${xs.at(-1)}`);
/** For a reader: "Glass 1: saltvann og vann, med potet". */
export const glassnavn = (g: Glass, n: number): string => `Glass ${n}: ${og(g.lag.map(lagnavn))}${g.inni.length ? `, med ${og(g.inni.map((i) => ting(i.id).navn.toLowerCase()))}` : ""}`;
