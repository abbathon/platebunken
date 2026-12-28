/**
 * The drawings of the children's rooms: `<data>/rooms/<profile>.svg`, beside the store.
 *
 * Never in the repo. A drawing shows a child's real room, and the repo is public. The parent puts the
 * file there (docs/ROOM-LIGHT.md); without one, nothing of the room is drawn anywhere.
 *
 * What the app takes from the file is which lamps are in it: every `data-lamp="<key>"`, with its
 * `aria-label` as the word the parent reads in /admin. Which of the household's lights a lamp is, the
 * parent says there (store/light.ts, `lamps`), so neither the file nor the page ever has an entity id.
 *
 * The page puts the drawing into itself, so one that carries a script, a handler or a link out is not
 * served at all: a drawing has no use for them.
 */
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { PROFILE_ID } from "../store/profiles.ts";

export interface DrawnLamp { k: string; label: string }
export interface Drawing {
  svg: string;
  /** Changes with the file, so a page fetches a new drawing and keeps the old one otherwise. */
  v: string;
  lamps: DrawnLamp[];
}

export interface Rooms {
  /** This profile's room, or null when there is no drawing that can be shown. */
  of(profileId: string): Drawing | null;
}

export const NO_ROOMS: Rooms = { of: () => null };
export const MAX_DRAWING = 1_000_000;

const plain = (s: string) => s.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").slice(0, 60);

/** Why a drawing cannot be shown, or null. */
export function drawingFault(svg: string): string | null {
  if (svg.length > MAX_DRAWING) return "too large";
  if (!/^\s*(?:<\?xml[^>]*>\s*)?<svg[\s>]/.test(svg)) return "not an SVG";
  if (/<\s*(?:script|foreignObject|iframe|image|use|a)[\s/>]/i.test(svg)) return "a script, a picture or a link";
  if (/<[^>]*\son[a-z]+\s*=/i.test(svg)) return "a handler";
  if (/(?:href\s*=|@import|javascript:|url\(\s*["']?(?!#))/i.test(svg)) return "something from elsewhere";
  return null;
}

/** The lamps in a drawing, each key once, in the order they are drawn. */
export function lampsIn(svg: string): DrawnLamp[] {
  const out = new Map<string, DrawnLamp>();
  for (const [tag] of svg.matchAll(/<[^>]*\sdata-lamp="[^"]*"[^>]*>/g)) {
    const k = /\sdata-lamp="([a-z][a-z0-9-]{0,19})"/.exec(tag)?.[1];
    if (k && !out.has(k)) out.set(k, { k, label: plain(/\saria-label="([^"]*)"/.exec(tag)?.[1] ?? k) });
  }
  return [...out.values()];
}

export function createRooms(dir: string, log: (line: string) => void = (l) => console.warn(`[room] ${l}`)): Rooms {
  const kept = new Map<string, { stamp: string; drawing: Drawing | null }>();
  return {
    of(profileId) {
      if (!PROFILE_ID.test(profileId)) return null;
      const file = join(dir, `${profileId}.svg`);
      let stamp: string;
      try { const s = statSync(file); stamp = `${s.mtimeMs}:${s.size}`; } catch { kept.delete(profileId); return null; }
      const was = kept.get(profileId);
      if (was?.stamp === stamp) return was.drawing;
      let drawing: Drawing | null = null;
      try {
        const svg = readFileSync(file, "utf8"), fault = drawingFault(svg);
        if (fault) log(`${profileId}.svg is not shown: ${fault}`);
        else drawing = { svg, v: createHash("sha256").update(svg).digest("hex").slice(0, 12), lamps: lampsIn(svg) };
      } catch (e) { log(`${profileId}.svg: ${(e as Error).message}`); }
      kept.set(profileId, { stamp, drawing });
      return drawing;
    },
  };
}
