/**
 * The signs on the map of Norway, as simple as she would draw them: the same on the map (norgeKart.ts) and on the
 * key under it (norgeRom.ts). Each is some filled paths in 24 × 24, the round one first.
 */
import type { Tegn } from "./norgeSteder.ts";

const RUND = "M12 0a12 12 0 1 0 0 24a12 12 0 1 0 0-24z", INNI = "M12 1.6a10.4 10.4 0 1 0 0 20.8a10.4 10.4 0 1 0 0-20.8z", MØRK = "#07102c";
export const TEGN: Record<Tegn, { navn: string; flere: string; deler: readonly (readonly [string, string])[] }> = {
  by: { navn: "by", flere: "Byer og tettsteder", deler: [[RUND, MØRK], [INNI, "#fff"], ["M5 18V11l3.5-3 3.5 3V8l3.5-3L19 8v10z", "#c0392b"], ["M7.3 12.5h2.2v2.5H7.3zM14.3 9h2.4v2.5h-2.4zM14.3 13.2h2.4v2.5h-2.4z", "#fff"]] },
  fjord: { navn: "fjord", flere: "Fjorder", deler: [[RUND, MØRK], [INNI, "#dff1ff"], ["M3 9.5L8 5l3 13.5H5.2A10.4 10.4 0 0 1 3 9.5zM21 9.5L16 5l-3 13.5h5.8A10.4 10.4 0 0 0 21 9.5z", "#4b7f56"], ["M10.3 9h3.4l3.3 11.2a10.4 10.4 0 0 1-10 0z", "#1f6fd0"]] },
  fjell: { navn: "fjell", flere: "Fjell", deler: [[RUND, MØRK], [INNI, "#dff1ff"], ["M2.9 17L9.5 5.5 13 11l2-2.7L21.1 17a10.4 10.4 0 0 1-18.2 0z", "#6b7183"], ["M9.5 5.5l2.6 4.1-1.5 1.2-1.3-1-1.7.9-.6-.8z", "#fff"]] },
  dal: { navn: "dal", flere: "Daler", deler: [[RUND, MØRK], [INNI, "#dff1ff"], ["M2 9.5C6 9.5 8 17 12 17s6-7.5 10-7.5A10.4 10.4 0 0 1 12 22.4 10.4 10.4 0 0 1 2 9.5z", "#4b9a55"], ["M11 17h2l1 5.2a10.4 10.4 0 0 1-4 0z", "#1f6fd0"]] },
  øy: { navn: "øy", flere: "Øyer", deler: [[RUND, MØRK], [INNI, "#1f6fd0"], ["M4 14.5C6 9.5 9 7 12.5 7S19 10 20 14.5c-3 2.2-13 2.2-16 0z", "#8fc56f"], ["M4.5 18c2-1.3 3.5-1.3 5 0s3.5 1.3 5 0 3.5-1.3 5 0v1.4c-2-1.3-3.5-1.3-5 0s-3.5 1.3-5 0-3.5-1.3-5 0z", "#dff1ff"]] },
  vidde: { navn: "vidde", flere: "Vidder", deler: [[RUND, MØRK], [INNI, "#dff1ff"], ["M1.8 13.5L6 10.5h12l4.2 3A10.4 10.4 0 0 1 1.8 13.5z", "#c08a4e"], ["M7 14.5h4v1.3H7zM13 17h4v1.3h-4z", "#7d5427"]] },
  innsjø: { navn: "innsjø", flere: "Innsjøer", deler: [[RUND, MØRK], [INNI, "#8fc56f"], ["M5 13c0-3 3-3.5 5-5s6-1.5 8 1 1.5 6-1 8-5 0-7 .5S5 16 5 13z", "#1f6fd0"]] },
};
export const svg = (t: Tegn): string => `<svg viewBox="0 0 24 24" aria-hidden="true">${TEGN[t].deler.map(([d, f]) => `<path d="${d}" fill="${f}"/>`).join("")}</svg>`;
