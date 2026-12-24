/**
 * A game's three colours out of a record's cover, pure, so colours.test.ts drives it under node.
 *
 * The games tell their characters apart by colour (the giant and the mouse, and which of his pads
 * is whose), so three shades of one red will not do, however true they are to the cover. The first
 * is the cover's own; the others are the cover's when they are clearly another colour, and else the
 * theme's. None is ever darker or greyer than a character has to be: a dark red cover gave a giant
 * at 1.6 to 1 against a ground of its own colour, in a room next to black (measured, 2026-12-24).
 */

/** "rgb(r g b)", "rgb(r, g, b)" or "#rrggbb" as hue in degrees, or null for a grey or anything else. */
export function hueOf(c: string): number | null {
  const m = /^#([0-9a-f]{6})$/i.exec(c), v = m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : (c.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number);
  if (v.length < 3) return null;
  const [r, g, b] = v, top = Math.max(r, g, b), d = top - Math.min(r, g, b);
  if (d < 12) return null;
  const h = top === r ? ((g - b) / d) % 6 : top === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}
const apart = (a: number, b: number): number => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
/** Closer than this on the colour wheel, two characters look alike. */
export const APART = 50;

/** The three, for --c1 … --c3; null where the theme's own is to be used. */
export function gameColours(pal: readonly string[]): (string | null)[] {
  const used: number[] = [];
  return [0, 1, 2].map((i) => {
    const h = pal[i] ? hueOf(pal[i]) : null;
    if (h === null || used.some((u) => apart(u, h) < APART)) return null;
    used.push(h);
    return `oklch(from ${pal[i]} clamp(0.72, l, 0.86) max(c, 0.11) h)`;
  });
}
