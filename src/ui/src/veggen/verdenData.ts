// Verden rundt's countries (plan docs/plans/2026-12-12-verden-rundt.md §2): where each sits on
// the globe, its colour there, its Norwegian name, and the small rules of the room that need no
// screen (tested in verdenData.test.ts). The records come from the server (/api/world).
import type { SearchAlbum } from "./api.ts";

export interface WorldCountry { cc: string; records: number; albums: SearchAlbum[] }

export interface Place {
  /** ISO 3166 numeric, world-atlas's feature id. */
  id: string;
  /** Where the globe looks: roughly the middle of the land, [lon, lat]. */
  at: [number, number];
  /** The country's own colour on the globe. */
  color: string;
  /** Its Norwegian name, when the browser has none (Intl.DisplayNames). */
  nb: string;
}

/** Every country CHART_LISTS (server chartLists.ts) has. A country missing here is not drawn. */
export const PLACES: Readonly<Record<string, Place>> = {
  mx: { id: "484", at: [-102, 23.5], color: "#ffb04a", nb: "Mexico" },
  us: { id: "840", at: [-98, 39], color: "#ff7a9c", nb: "USA" },
  ca: { id: "124", at: [-100, 56], color: "#ff8f6b", nb: "Canada" },
  co: { id: "170", at: [-73.5, 4], color: "#ffd86b", nb: "Colombia" },
  br: { id: "076", at: [-52, -10], color: "#7ddc6c", nb: "Brasil" },
  is: { id: "352", at: [-19, 65], color: "#8fd3ff", nb: "Island" },
  pt: { id: "620", at: [-8.2, 39.6], color: "#62d49a", nb: "Portugal" },
  ie: { id: "372", at: [-8, 53.2], color: "#7fe08a", nb: "Irland" },
  ma: { id: "504", at: [-6.5, 31.8], color: "#ff9d6e", nb: "Marokko" },
  es: { id: "724", at: [-3.7, 40.2], color: "#ffd24a", nb: "Spania" },
  gb: { id: "826", at: [-2, 53.5], color: "#c79bff", nb: "Storbritannia" },
  fr: { id: "250", at: [2.5, 46.5], color: "#6fe0d0", nb: "Frankrike" },
  be: { id: "056", at: [4.6, 50.6], color: "#ffcf5c", nb: "Belgia" },
  nl: { id: "528", at: [5.6, 52.2], color: "#ffa24d", nb: "Nederland" },
  ng: { id: "566", at: [8, 9.5], color: "#a5e05a", nb: "Nigeria" },
  ch: { id: "756", at: [8.2, 46.8], color: "#ff7d7d", nb: "Sveits" },
  dk: { id: "208", at: [9.5, 56], color: "#ff6f7f", nb: "Danmark" },
  de: { id: "276", at: [10.4, 51], color: "#ff9f6b", nb: "Tyskland" },
  no: { id: "578", at: [10.5, 62], color: "#ff5a6e", nb: "Norge" },
  it: { id: "380", at: [12.5, 42.8], color: "#8be07a", nb: "Italia" },
  at: { id: "040", at: [14.5, 47.6], color: "#ff8fa8", nb: "Østerrike" },
  cz: { id: "203", at: [15.5, 49.8], color: "#9db8ff", nb: "Tsjekkia" },
  se: { id: "752", at: [16, 62.5], color: "#5fb6ff", nb: "Sverige" },
  hu: { id: "348", at: [19.4, 47.2], color: "#b6e86a", nb: "Ungarn" },
  pl: { id: "616", at: [19.4, 52], color: "#ffb3c4", nb: "Polen" },
  za: { id: "710", at: [24, -29], color: "#ffc25a", nb: "Sør-Afrika" },
  fi: { id: "246", at: [26, 63], color: "#9ec5ff", nb: "Finland" },
  eg: { id: "818", at: [30, 26.5], color: "#ffd98a", nb: "Egypt" },
  ua: { id: "804", at: [31.5, 49], color: "#ffe066", nb: "Ukraina" },
  tr: { id: "792", at: [35, 39], color: "#ff8a8a", nb: "Tyrkia" },
  ke: { id: "404", at: [37.9, 0.2], color: "#7fd67a", nb: "Kenya" },
  in: { id: "356", at: [79, 22], color: "#ffab5e", nb: "India" },
  th: { id: "764", at: [101, 15], color: "#c3a6ff", nb: "Thailand" },
  cn: { id: "156", at: [104, 35], color: "#ff7070", nb: "Kina" },
  vn: { id: "704", at: [106, 16], color: "#ffcf4a", nb: "Vietnam" },
  ph: { id: "608", at: [122, 12], color: "#7fe3a6", nb: "Filippinene" },
  kr: { id: "410", at: [128, 36.3], color: "#b8a6ff", nb: "Sør-Korea" },
  jp: { id: "392", at: [138, 36.5], color: "#ff9ac1", nb: "Japan" },
  au: { id: "036", at: [134, -25], color: "#ffcf6e", nb: "Australia" },
  nz: { id: "554", at: [172, -41], color: "#8fe0c8", nb: "New Zealand" },
};

/** Where she starts the first time: home. */
export const HOME_CC = "no";

let nbNames: Intl.DisplayNames | null | undefined;
/** The country's Norwegian name ("Sør-Korea"), from the browser where it can say, else the table. */
export function countryName(cc: string): string {
  if (nbNames === undefined) {
    try { nbNames = new Intl.DisplayNames("nb", { type: "region" }); } catch { nbNames = null; }
  }
  const n = nbNames?.of(cc.toUpperCase());
  return n && n !== cc.toUpperCase() ? n : PLACES[cc]?.nb ?? cc.toUpperCase();
}

export interface RoomCountry extends WorldCountry { name: string; place: Place }

/**
 * The room's countries: those the server sent that the globe knows, west to east, so → always
 * turns the globe the same way round.
 */
export function roomCountries(answer: readonly WorldCountry[]): RoomCountry[] {
  return answer
    .filter((c) => PLACES[c.cc] && c.albums.length)
    .map((c) => ({ ...c, name: countryName(c.cc), place: PLACES[c.cc] }))
    .sort((a, b) => a.place.at[0] - b.place.at[0]);
}

/** Where the room opens: the last country she visited if it is still there, else Norway, else the first. */
export function startIndex(countries: readonly { cc: string }[], last: string | null): number {
  for (const cc of [last, HOME_CC]) {
    const i = cc ? countries.findIndex((c) => c.cc === cc) : -1;
    if (i >= 0) return i;
  }
  return 0;
}

/** One step round the world: past the last country is the first again. */
export const stepCountry = (i: number, d: number, n: number): number => (n ? (((i + d) % n) + n) % n : 0);

/** One step through the records: it stops at the first and the last. */
export const stepRecord = (r: number, d: number, n: number): number => Math.max(0, Math.min(n - 1, r + d));

/** The story a record taken home keeps (store/found.ts): "Verden rundt · Japan", at most 40 characters. */
export const worldFrom = (name: string): string => `Verden rundt · ${name}`.slice(0, 40);

/** The last country she visited, as kept on her kiosk. Anything odd reads as none. */
export const parseLast = (raw: string | null): string | null => (raw && /^[a-z]{2}$/.test(raw) && PLACES[raw] ? raw : null);

/** Gentle turn either side of the chosen country after it arrives, in degrees. 0: no sway at all. */
export const SWAY_DEG = 7;
/** How long the sway lasts after the globe arrives, in seconds; after that it rests still and is not redrawn. */
export const SWAY_S = 8;

/**
 * The sway in degrees at `t` seconds after arriving: it swells over two seconds, fades over the
 * last two, and is exactly 0 from SWAY_S on (verdenGlobe.ts).
 */
export function swayAt(t: number, deg = SWAY_DEG, until = SWAY_S): number {
  if (t <= 0 || t >= until || !deg) return 0;
  return Math.sin(t * 0.5) * deg * Math.min(1, t / 2, (until - t) / 2);
}
