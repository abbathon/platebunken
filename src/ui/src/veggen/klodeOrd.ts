/**
 * The words on the globe: numbers a child can picture, and never a bare figure. How many live
 * there and how big it is, measured against Norway; the time there, by Intl; how far from Oslo.
 * Pure (klodeOrd.test.ts); kloden.ts draws, verdenLand.ts has the figures.
 */
const NB = "\u00a0";

/** 8400, and 57 000: a gap from five digits up, as she learns to write them. */
export const digits = (n: number): string => (n < 10_000 ? String(n) : String(n).replace(/\B(?=(\d{3})+$)/g, NB));

const comma = (x: number) => (Math.round(x * 10) / 10).toString().replace(".", ",");

/** "5,6 millioner", "57 000", "1 milliard": two or three figures, never more. */
export function round(n: number): string {
  if (n >= 999_500_000) { const x = Math.round(n / 1e8) / 10; return `${comma(x)}${NB}${x === 1 ? "milliard" : "milliarder"}`; }
  if (n >= 9_950_000) return `${Math.round(n / 1e6)}${NB}millioner`;
  if (n >= 995_000) { const x = Math.round(n / 1e5) / 10; return `${comma(x)}${NB}${x === 1 ? "million" : "millioner"}`; }
  const to = n >= 100_000 ? 10_000 : n >= 10_000 ? 1000 : n >= 1000 ? 100 : n >= 100 ? 10 : 1;
  return digits(Math.round(n / to) * to);
}

/** How many times, as one says it: 7, 22 → 20, 340 → 350, 4300 → 4000. */
function times(r: number): string {
  if (r < 1.75) return "";
  if (r < 2.5) return "dobbelt";
  const to = r < 15 ? 1 : r < 30 ? 5 : r < 100 ? 10 : r < 1000 ? 50 : 10 ** Math.floor(Math.log10(r));
  return digits(Math.round(r / to) * to);
}

/** Against Norway, in words. `more`: "flere", "like mange", ...; the two scales differ only in these. */
function against(n: number, home: number, w: { same: string; more: string; less: string; much: string; than: string; as: string }): string {
  const r = n / home, t = times(r), u = times(1 / r);
  if (r > 0.87 && r < 1.15) return `omtrent like ${w.much} som ${w.as}`;
  if (r >= 1) return r < 1.4 ? `litt ${w.more} enn ${w.than}` : !t ? `${w.more} enn ${w.than}` : `omtrent ${t}${t === "dobbelt" ? "" : " ganger"} så ${w.much} som ${w.as}`;
  if (r > 0.7) return `litt ${w.less} enn ${w.than}`;
  if (r > 0.58) return `${w.less} enn ${w.than}`;
  if (r > 0.4) return `omtrent halvparten så ${w.much} som ${w.as}`;
  // A fraction is hard to picture at her age: turned round, it is Norway that is so many times more.
  return `Norge ${w.same} omtrent ${u} ganger så ${w.much}`;
}

/** "omtrent 20 ganger så mange som i Norge" */
export const peopleWords = (n: number, home: number): string =>
  against(n, home, { same: "har", more: "flere", less: "færre", much: "mange", than: "i Norge", as: "i Norge" });

/** "omtrent like stort som Norge" */
export const sizeWords = (km2: number, home: number): string =>
  against(km2, home, { same: "er", more: "større", less: "mindre", much: "stort", than: "Norge", as: "Norge" });

/** "a", "a og b", "a, b og c"; five or more: the first three and "flere". */
export function list(xs: readonly string[]): string {
  const ys = xs.length > 4 ? [...xs.slice(0, 3), "flere"] : [...xs];
  return ys.length < 2 ? (ys[0] ?? "") : `${ys.slice(0, -1).join(", ")} og ${ys.at(-1)}`;
}

export const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
export const capital = (s: string): string => s.charAt(0).toLocaleUpperCase("nb") + s.slice(1);

// ── how far ──────────────────────────────────────────────────────────
/** Norway from its south to its north, in a straight line: the longest thing in kilometres she knows. The map says the same (klodeGeo.test.ts). */
export const NORWAY_KM = 1750;

/** To the nearest hundred above a thousand, to fifty below; and never 0 for a place that is not next door. */
export const roundKm = (km: number): number => (km <= 0 ? 0 : km >= 975 ? Math.round(km / 100) * 100 : Math.max(50, Math.round(km / 50) * 50));
export const kmText = (km: number): string => `${digits(roundKm(km))}${NB}km`;

const halves = (h: number, half: string): string => {
  const whole = Math.floor(h);
  return h % 1 ? (whole ? `${whole} og ${half} time` : `${half} time`) : `${whole} ${whole === 1 ? "time" : "timer"}`;
};

/** The kilometres as something that takes time and as something she has seen: a plane, and the length of Norway. The two stand in one sentence, after one "omtrent". */
export function kmWords(km: number): { plane: string; norways: string } {
  // 850 km an hour in the air, and half an hour up and down.
  const h = km / 850 + 0.5, x = km / NORWAY_KM;
  const near = x < 0.38 || (x > 0.65 && x < 0.8) || (x > 1.25 && x < 1.75) ? "" : x < 1 && x <= 0.65 ? "like langt som halve Norge" : x < 1.75 ? "like langt som hele Norge" : `${Math.round(x)} ganger så langt som hele Norge`;
  return { plane: `omtrent ${halves(h < 5 ? Math.max(1, Math.round(h * 2) / 2) : Math.round(h), "en halv")} med fly`, norways: near };
}

// ── what the clock is there ──────────────────────────────────────────
export const HOME_ZONE = "Europe/Oslo";
const DAYS = ["søndag", "mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag"] as const;

/** The wall clock in a zone, as if it were UTC: the difference between two of these is the difference between two clocks. Null: the browser does not know the zone. */
function wall(zone: string, at: Date): number | null {
  try {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(at).map((x) => [x.type, Number(x.value)]));
    return Date.UTC(p.year!, p.month! - 1, p.day, p.hour, p.minute);
  } catch { return null; }
}

/** "8 timer foran oss", "4 og en halv time bak oss", "Samme tid som hos oss". */
export function offsetWords(min: number): string {
  if (!min) return "Samme tid som hos oss";
  const m = Math.abs(min), way = min > 0 ? "foran oss" : "bak oss";
  if (m % 30) return `${m >= 60 ? `${Math.floor(m / 60)} ${m < 120 ? "time" : "timer"} og ` : ""}${m % 60} minutter ${way}`;
  return `${halves(m / 60, "en halv")} ${way}`;
}

export interface There {
  /** "21:34" */
  time: string;
  words: string;
  /** Another day there than here: "Der er det allerede lørdag". */
  day: string | null;
}
/** The time in a zone now, and against ours. Worked out each time: Tokyo is eight hours ahead in winter and seven in summer. */
export function timeThere(zone: string, at: Date, home = HOME_ZONE): There | null {
  const there = wall(zone, at), here = wall(home, at);
  if (there === null || here === null) return null;
  const d = new Date(there), day = (t: number) => Math.floor(t / 86_400_000), later = day(there) - day(here);
  return {
    time: `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`,
    words: offsetWords((there - here) / 60_000),
    day: later ? `Der er det ${later > 0 ? "allerede" : "fortsatt"} ${DAYS[d.getUTCDay()]}` : null,
  };
}

/** Is it day there? By the height of the sun, in degrees over the edge of the earth, and whether it is on its way up. */
export function lightWords(height: number, rising: boolean): { kind: "dag" | "natt" | "gry" | "kveld"; words: string } {
  if (height > -0.8) return { kind: "dag", words: "Sola er oppe der" };
  if (height > -7) return rising ? { kind: "gry", words: "Sola står snart opp der" } : { kind: "kveld", words: "Sola har nettopp gått ned der" };
  return { kind: "natt", words: "Det er mørkt der" };
}

const MONTHS = ["jan", "feb", "mars", "april", "mai", "juni", "juli", "aug", "sep", "okt", "nov", "des"] as const;
/** "25. des", as it stands on a stamp. */
export const stampDay = (iso: string): string => { const d = new Date(iso); return `${d.getDate()}. ${MONTHS[d.getMonth()]}`; };

// ── Finn landet: warmer and colder ───────────────────────────────────
export type Heat = 0 | 1 | 2 | 3 | 4;
/** From border to border (note 30, §4.3). 4 is next door. */
export const heatOf = (km: number): Heat => (km <= 0 ? 4 : km < 1000 ? 3 : km < 3000 ? 2 : km < 6000 ? 1 : 0);
export const HEAT_WORDS = ["Iskaldt.", "Kjølig.", "Lunkent.", "Varmt.", "Naboland. Kjempevarmt."] as const;

/**
 * What she reads after a miss. The first says how warm it is; from the second on she steers by whether
 * it got warmer. `target`: null where the name would give it away (she sees only the flag).
 */
export function missWords(tapped: string, target: string | null, km: number, last: number | null): { is: string; far: string; feel: string } {
  const it = target ?? "Landet du leter etter,", r = roundKm(km), was = last === null ? null : roundKm(last);
  const far = r === 0 ? `${it} ligger rett ved siden av.` : `${it} er ${km < 25 ? "mindre enn " : ""}${kmText(km)} unna.`;
  const feel = was === null || r === 0 ? HEAT_WORDS[heatOf(km)] : r < was ? "Varmere." : r > was ? "Kaldere." : "Like langt unna.";
  return { is: `Det er ${tapped}.`, far, feel };
}
