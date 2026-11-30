/**
 * Veggen's pure parts: the evening light, the words under a title, and the shelf filter in the
 * search palette. No DOM here, so node:test can hold them still (logic.test.ts).
 */
import type { ListenItem, NowPlaying, ShelfKind } from "./api.ts";

/**
 * The wall dims from 19:00 to 07:00.
 *
 * The comp was light only, and it was right to be: in daylight her room is bright and a pale
 * wall is calm where a dark grid is a cinema. But the crate's own rule holds here too — pick
 * light or dark from the use scene — and after bedtime the scene is a lamp, or no lamp. A pale
 * plaster wall is then the brightest thing in the room. The kiosk themes have no night
 * behaviour to follow (they are dark always), so Veggen keeps its own: the same wall in dusk,
 * by the clock, because a seven-year-old should not have to find a setting for it.
 */
export const EVENING_FROM = 19;
export const EVENING_UNTIL = 7;
export type Light = "dag" | "kveld";

export function lightAt(d: Date): Light {
  const h = d.getHours();
  return h >= EVENING_FROM || h < EVENING_UNTIL ? "kveld" : "dag";
}

/** `?lys=dag` or `?lys=kveld` pins the light, for screenshots and for the parent to look. */
export function lightFor(search: string, d: Date): Light {
  const pinned = new URLSearchParams(search).get("lys");
  return pinned === "dag" || pinned === "kveld" ? pinned : lightAt(d);
}

/** 3:07, or 1:02:09. */
export function clock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}` : `${m}:${String(ss).padStart(2, "0")}`;
}

/** "1 t 20 min", "35 min". Rounded, because it is read, not measured. */
export function duration(sec: number): string {
  const total = Math.max(1, Math.round(sec / 60));
  const h = Math.floor(total / 60), m = total % 60;
  return h ? (m ? `${h} t ${m} min` : `${h} t`) : `${m} min`;
}

export const KIND_NAME: Readonly<Record<ShelfKind | "album", string>> = {
  album: "Album", radio: "Radio", podcast: "Hørespill og podkast", audiobook: "Lydbok",
};

/** The one line under a station, a podcast or a book, in its own terms. */
export function lineFor(it: ListenItem): string {
  if (it.kind === "radio") return it.sub ? `Direkte · ${it.sub}` : "Direkte";
  if (it.kind === "podcast") {
    const ep = it.episode ?? it.sub;
    if (!ep) return it.position ? "Fortsett" : "Ny episode";
    return it.position ? `Fortsett · ${ep}` : ep;
  }
  if (it.position && it.duration) return `Fortsett · ${duration(it.duration - it.position)} igjen`;
  return [it.sub, it.duration ? duration(it.duration) : ""].filter(Boolean).join(" · ");
}

/** How far through, 0..1, for a resume bar. null draws no bar. */
export function progressOf(it: ListenItem): number | null {
  if (!it.position || !it.duration) return null;
  return Math.min(1, it.position / it.duration);
}

/** Begun first, then the rest in the parent's order: what she was in the middle of leads. */
export function listeningOrder(podcasts: readonly ListenItem[], books: readonly ListenItem[]): ListenItem[] {
  const all = [...books, ...podcasts];
  return [...all.filter((i) => i.position > 0), ...all.filter((i) => !(i.position > 0))];
}

const fold = (s: string) => s.toLocaleLowerCase("nb").normalize("NFKD").replace(/\p{M}/gu, "");

/** The palette's local half: her own shelves, matched on any word she typed. */
export function matchesShelf(q: string, it: ListenItem): boolean {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return false;
  const hay = fold(`${it.title} ${it.sub} ${it.episode ?? ""}`);
  return words.every((w) => hay.includes(w));
}

/** The position to draw now, between two polls: the server's, plus the time since, while playing. */
export function elapsedNow(np: NowPlaying, polledAt: number, now: number): number {
  const e = np.state === "playing" ? np.elapsed + (now - polledAt) / 1000 : np.elapsed;
  return np.duration ? Math.min(np.duration, e) : e;
}

/**
 * Her themes: wall materials, not costumes. Each is a paint a grown-up would put on a real
 * bedroom wall, with its own dusk for after 19:00 (style.css holds both). She picks one herself
 * (T, or the swatch in the top bar); a parent's default rides in the kiosk URL as `?tema=`.
 * A theme is chrome only: it never touches a cover, and it moves nothing.
 */
export const TEMA = [
  { id: "puss", name: "Puss" },
  { id: "leire", name: "Leire" },
  { id: "salvie", name: "Salvie" },
  { id: "rose", name: "Rosé" },
  { id: "papir", name: "Papir" },
  { id: "indigo", name: "Indigo" },
  // The seasons (seasonAt below): offered in the picker in their own row, the one in season
  // marked; hers to choose like any other, and kept when the season ends until she changes it.
  { id: "jul", name: "Jul", season: true },
  { id: "vinter", name: "Vinter", season: true },
  { id: "var", name: "Vår", season: true },
  { id: "sommer", name: "Sommer", season: true },
  { id: "host", name: "Høst", season: true },
] as const;
export type TemaId = (typeof TEMA)[number]["id"];

const isTema = (s: string | null | undefined): s is TemaId => TEMA.some((t) => t.id === s);

/** What she chose, else the parent's `?tema=`, else Puss. */
export function temaFor(saved: string | null, search: string): TemaId {
  if (isTema(saved)) return saved;
  const p = new URLSearchParams(search).get("tema");
  return isTema(p) ? p : "puss";
}

/**
 * Rest. After a quiet minute the wall stops waiting for her: with nothing on it drifts, like
 * a screensaver that is still her wall; with a record on it turns to the listening scene. Never
 * while a palette or picker is open — that is her in the middle of something, not away.
 */
export const IDLE_MS = 60_000;
export type Rest = "awake" | "drift" | "lytt";

export function restFor(idleMs: number, playing: boolean, busy: boolean): Rest {
  if (busy || idleMs < IDLE_MS) return "awake";
  return playing ? "lytt" : "drift";
}

/**
 * The wall's title is her name: "Adas vegg". The name is the profile's label, which comes from
 * the server's environment or the parent's page and never from this repository. A label that
 * is plainly a placeholder ("child B", "profile_2") is not a name, and the wall stays "Veggen min".
 * Norwegian genitive: an s, or an apostrophe after a name that already ends in s, x or z.
 */
export function wallTitle(label: string | null | undefined): string {
  const n = (label ?? "").trim();
  if (!n || /[_\d]/.test(n) || /^(child|profile|barn|profil)\b/i.test(n)) return "Veggen min";
  return /[sxz]$/i.test(n) ? `${n}' vegg` : `${n}s vegg`;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** 07:05. The 24-hour clock, as every clock in Norway reads. */
export const digital = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

const DAYS = ["Søndag", "Mandag", "Tirsdag", "Onsdag", "Torsdag", "Fredag", "Lørdag"] as const;
const MONTHS = ["januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember"] as const;
export const dayName = (d: Date) => DAYS[d.getDay()];
export const monthName = (d: Date) => MONTHS[d.getMonth()];

/**
 * "Mandag 30. november". Written out here rather than asked of Intl: the kiosk's Chromium may
 * not carry the nb locale's data, and a seven-year-old's wall must not read "Monday".
 */
export const dateLine = (d: Date) => `${dayName(d)} ${d.getDate()}. ${monthName(d)}`;

/** The hands, in degrees clockwise from twelve. The hour hand creeps, as a real one does. */
export function clockHands(d: Date): { h: number; m: number; s: number } {
  const s = d.getSeconds(), m = d.getMinutes() + s / 60, h = (d.getHours() % 12) + m / 60;
  return { h: h * 30, m: m * 6, s: s * 6 };
}

/** Monday to Sunday of the week `d` is in, each at midnight. */
export function weekOf(d: Date): Date[] {
  const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i));
}

/** The ISO week number, which is what Norwegian schools and calendars call "uke 49". */
export function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 3 - ((t.getUTCDay() + 6) % 7));
  const jan4 = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((t.getTime() - jan4.getTime()) / 86_400_000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
}

/** The Norwegian year: jul from 1 December to Epiphany, then winter, spring, summer, autumn. */
export const SEASONS = ["jul", "vinter", "var", "sommer", "host"] as const;
export type Season = (typeof SEASONS)[number];
export function seasonAt(d: Date): Season {
  const m = d.getMonth(), day = d.getDate();
  if (m === 11 || (m === 0 && day <= 6)) return "jul";
  if (m <= 1) return "vinter";
  if (m <= 4) return "var";
  if (m <= 7) return "sommer";
  return "host";
}
export const seasonTema = (s: Season): TemaId => s;

/** A press or drag along the volume bar, 0..1 across it, to the nearest of `steps` steps. */
export function stepAt(fraction: number, steps: number): number {
  return Math.max(0, Math.min(steps, Math.round(Math.max(0, Math.min(1, fraction)) * steps)));
}

/**
 * Her clock face, chosen in the theme picker like the paint. Læreklokke is the classroom clock:
 * all twelve hours, the minutes round the rim, a short blue hour hand and a long red minute hand.
 * The parent's default rides in the kiosk URL as `?klokke=`.
 */
export const KLOKKE = [
  { id: "klassisk", name: "Klassisk" },
  { id: "tall", name: "Alle tall" },
  { id: "laer", name: "Læreklokke" },
  { id: "romersk", name: "Romertall" },
  { id: "enkel", name: "Enkel" },
] as const;
export type KlokkeId = (typeof KLOKKE)[number]["id"];

const isKlokke = (s: string | null | undefined): s is KlokkeId => KLOKKE.some((k) => k.id === s);
export function klokkeFor(saved: string | null, search: string): KlokkeId {
  if (isKlokke(saved)) return saved;
  const p = new URLSearchParams(search).get("klokke");
  return isKlokke(p) ? p : "klassisk";
}

const HOURS = ["tolv", "ett", "to", "tre", "fire", "fem", "seks", "sju", "åtte", "ni", "ti", "elleve"] as const;
const hourWord = (h: number) => HOURS[((h % 12) + 12) % 12];

/** A whole five minutes in words: "ti på halv åtte", "kvart over sju". */
function fiveInWords(h: number, m: number): string {
  const next = hourWord(h + 1);
  switch (m) {
    case 0: return hourWord(h);
    case 5: return `fem over ${hourWord(h)}`;
    case 10: return `ti over ${hourWord(h)}`;
    case 15: return `kvart over ${hourWord(h)}`;
    case 20: return `ti på halv ${next}`;
    case 25: return `fem på halv ${next}`;
    case 30: return `halv ${next}`;
    case 35: return `fem over halv ${next}`;
    case 40: return `ti over halv ${next}`;
    case 45: return `kvart på ${next}`;
    case 50: return `ti på ${next}`;
    case 55: return `fem på ${next}`;
    default: return next; // 60
  }
}

/**
 * "Klokka er ti på halv åtte." The way the clock is read aloud in a Norwegian classroom: in
 * fives, with "litt over" just after one and "snart" just before the next.
 */
export function timeInWords(d: Date): string {
  const h = d.getHours(), m = d.getMinutes(), r = m % 5;
  if (r === 0) return `Klokka er ${fiveInWords(h, m)}`;
  return r <= 2 ? `Klokka er litt over ${fiveInWords(h, m - r)}` : `Klokka er snart ${fiveInWords(h, m - r + 5)}`;
}
