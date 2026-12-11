// Platebutikken's rack (0.9.27): where each sleeve stands, and which ones are drawn at all.
//
// The shop was slow on kiosk 2 (owner, 2026-12-05): every record in a crate was a 470 px
// sleeve in 3D, each with its own filter, and the GPU redrew them all on every step even
// though only the one in front and two or three on each side are ever on screen. A sleeve
// further out than RACK_DRAWN is not drawn (display: none); it comes back as she flips toward it.

/** Sleeves drawn on each side of the one in front. Four is one beyond the screen's edge, so a sleeve slides in rather than appears. */
export const RACK_DRAWN = 4;

export interface SleevePlace { transform: string; z: number; drawn: boolean; focus: boolean }

/** The sleeve `d` places from the one in front (negative: to the left). */
export function sleevePlace(d: number): SleevePlace {
  const ad = Math.abs(d), sg = Math.sign(d);
  const x = d === 0 ? 0 : sg * (330 + (ad - 1) * 112);
  return {
    transform: d === 0 ? "translate3d(-50%, 0, 60px)" : `translate3d(calc(-50% + ${x}px), 0, ${-180 - ad * 8}px) rotateY(${-sg * 62}deg) scale(.86)`,
    z: 100 - ad,
    drawn: ad <= RACK_DRAWN,
    focus: d === 0,
  };
}
