/**
 * Veggen's pure parts: the evening light, the words under a title, and the shelf filter in the
 * search palette. No DOM here, so node:test can hold them still (logic.test.ts).
 */
import type { Card, CardAlbum, Found, ChartItem, PlaylistRow, SearchAlbum, Cover, ListenItem, NowPlaying, PlanDay, PlanEvent, PlanHomework, ShelfKind, Ukeplan, Weather, WallAlbum, WallTrack, HistoryItem, RecordKind } from "./api.ts";
import { IDLE } from "./api.ts";
import { blocksFor } from "../playback.ts";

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

/** Sent as it happens, with no end to count towards. A record or a song that was just started has no length yet either, and is not live. */
export const isLive = (np: { uri: string | null; duration: number | null }): boolean => !np.duration && !/:\/\/(album|track)\//.test(np.uri ?? "");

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

/**
 * What she chose, else the parent's theme from /admin (her profile's `theme` setting), else
 * the kiosk URL's `?tema=`, else Puss. Hers always wins: the phone sets the default only.
 */
export function temaFor(saved: string | null, search: string, parent: string | null = null): TemaId {
  if (isTema(saved)) return saved;
  if (isTema(parent)) return parent;
  const p = new URLSearchParams(search).get("tema");
  return isTema(p) ? p : "puss";
}

/**
 * Rest. After a quiet minute with a record on, the wall turns to the listening scene. With
 * nothing on it waits five minutes, then drifts: the screen saver, a window on today's weather
 * with the time and her day (sky.ts, saver.ts). The kiosk turns its screen off at ten, so the
 * window shows for the five minutes before that. Never while a palette or picker is open —
 * that is her in the middle of something, not away.
 */
export const IDLE_MS = 60_000;
export const SAVER_MS = 5 * 60_000;
export type Rest = "awake" | "drift" | "lytt";

export function restFor(idleMs: number, playing: boolean, busy: boolean): Rest {
  if (busy) return "awake";
  if (playing) return idleMs < IDLE_MS ? "awake" : "lytt";
  return idleMs < SAVER_MS ? "awake" : "drift";
}

/**
 * What counts as her being in the middle of something. The palette, the theme picker, a game
 * and the alarm always do. A sheet does only when it is one she works in: a record's page, her
 * day. The now sheet, the clock, her history and her light are things she looks at and walks away from,
 * and an open one must not keep the screen lit all night: they close when the wall rests,
 * like any other time.
 *
 * One exception: a song's words without timing can only be read on the now sheet (the
 * listening scene shows timed lines only), so that sheet stays while they are up. It ends with
 * the record.
 */
export type SheetKind = "detail" | "now" | "clock" | "day" | "history" | "shelf" | "light" | "song" | "list";
const RESTING_SHEETS: ReadonlySet<SheetKind> = new Set(["now", "clock", "history", "light"]);

export function restBusy(s: { palette: boolean; tema: boolean; games: boolean; alarm: boolean; sheet: SheetKind | null; readingLyrics: boolean }): boolean {
  if (s.palette || s.tema || s.games || s.alarm) return true;
  if (!s.sheet) return false;
  if (s.sheet === "now" && s.readingLyrics) return true;
  return !RESTING_SHEETS.has(s.sheet);
}

/* ── Space ─────────────────────────────────────────────────────────── */

/**
 * What Space does, everywhere on her page (the owner's rule, 2026-12-24): it pauses what plays,
 * and pressed again it plays on. One rule for every view (main.ts, spaceKey), so none can have
 * its own, and a button is pressed with Enter.
 *
 *   type     in a text field it is a space
 *   own      the morning scene (Space snoozes) and the present: each lists its own keys on screen
 *   toggle   pause or play
 *   quiet    the same from a resting or sleeping wall, which goes on resting
 *   wake     nothing is on: a resting wall wakes, as for any key
 *   nothing  nothing is on
 */
export function spaceDoes(s: { typing: boolean; own: boolean; resting: boolean; on: boolean }): "type" | "own" | "toggle" | "quiet" | "wake" | "nothing" {
  if (s.own) return "own";
  if (s.typing) return "type";
  if (s.resting) return s.on ? "quiet" : "wake";
  return s.on ? "toggle" : "nothing";
}

/* ── the way back ──────────────────────────────────────────────────── */

/** What is up over her wall, the topmost first being the one Esc closes (main.ts, wayState). */
export interface WayState {
  /** Something with its own keys and no Esc, or a dark screen: the morning scene, the present, a sleeping wall. */
  none: boolean;
  chat: boolean;
  /** `week`: a round of Ukas øving, which has no levels to go back to. */
  spill: "hub" | "levels" | "play" | "step" | "week" | "room" | "done" | null;
  /** Where Esc leads inside a making room (spill/engine.ts, Board.way). */
  within?: string | null;
  arcade: boolean;
  /** The round of the shop on her first visit, and the starter pack: both lie over what is under them. */
  first: boolean;
  /** A page over the wall, the shop or Verden rundt. `named`: a shelf's name, asked from a record's page. */
  sheet: "page" | "named" | "now" | "song" | null;
  shop: "shop" | "cards" | "card" | null;
  /** `list`: records come to from the strip of flags; `part`: the game, the passport or the music, beside the globe; `round`: in the game (kloden.ts); `kart`: the levels beside the map of Norway. */
  verden: "globe" | "records" | "list" | "part" | "round" | "kart" | null;
  /** A name: where Esc leads from the tunes in it (toner.ts). */
  synge: boolean | string;
  synthen?: boolean;
  /** The search, or an artist opened from it. */
  search: "search" | "artist" | null;
  tema: boolean;
  resting: boolean;
}

/**
 * Where Esc leads from here, for the one button at the top left (main.ts, paintWay); null on the
 * wall itself, where there is nothing to go back to. `faint`: a resting view keeps it, but quietly.
 * The order is the keydown handler's: what has the keys is what Esc closes.
 */
export function wayBack(s: WayState): { to: string; faint: boolean } | null {
  if (s.none) return null;
  const to = (name: string) => ({ to: name, faint: false });
  const room = s.shop === "cards" || s.shop === "card" ? "Kortene" : s.shop ? "Butikken" : s.verden ? "Verden" : "Veggen";
  if (s.first || s.chat) return to(room);
  if (s.spill) return to(s.within ?? (s.spill === "hub" ? "Veggen" : s.spill === "play" ? "Trinnene" : s.spill === "step" ? "Nivåene" : "Spillene"));
  if (s.arcade) return to("Veggen");
  if (s.sheet) return to(s.sheet === "named" ? "Plata" : s.sheet === "now" ? "Spilles nå" : s.sheet === "song" ? "Sangen" : room);
  if (s.shop) return to(s.shop === "card" ? "Kortene" : "Veggen");
  if (s.verden) return to(s.verden === "globe" ? "Veggen" : s.verden === "list" ? "Platene" : s.verden === "round" ? "Nivåene" : s.verden === "kart" ? "Kartet" : "Kloden");
  if (s.synge || s.synthen) return to(typeof s.synge === "string" ? s.synge : "Veggen");
  if (s.search) return to(s.search === "artist" ? "Søket" : "Veggen");
  if (s.tema) return to("Veggen");
  return s.resting ? { to: "Veggen", faint: true } : null;
}

/**
 * Tab and Shift+Tab walk the wall's sections (her records, Øv og lek, Mine sanger, Nylig spilt,
 * Radio, the stories), round and round. `sections` is what is drawn, in order; `current` is the
 * one focus is in, or null from the top bar and the dock: then Tab lands on the first and
 * Shift+Tab on the last. The arrows go on moving to the nearest thing, as before.
 */
export function sectionJump(sections: readonly string[], current: string | null, back: boolean): string | null {
  if (!sections.length) return null;
  const i = current === null ? -1 : sections.indexOf(current);
  if (i < 0) return back ? sections[sections.length - 1] : sections[0];
  return sections[(i + (back ? -1 : 1) + sections.length) % sections.length];
}

/**
 * The wall's title is her name: "Karis vegg". The name is the profile's label, which comes from
 * the server's environment or the parent's page and never from this repository. A label that
 * is plainly a placeholder ("child B", "profile_2") is not a name, and the wall stays "Veggen min".
 * Norwegian genitive: an s, or an apostrophe after a name that already ends in s, x or z.
 */
/** Her name from the profile's label, or null when the label is a placeholder, not a name. */
export function childName(label: string | null | undefined): string | null {
  const n = (label ?? "").trim();
  return !n || /[_\d]/.test(n) || /^(child|profile|barn|profil)\b/i.test(n) ? null : n;
}

export function wallTitle(label: string | null | undefined): string {
  const n = childName(label);
  if (!n) return "Veggen min";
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
 * Her volume bar after a poll: what the speaker is at now, whoever set it (a parent's phone, the
 * alarm). With only her own last press to go by, "−" could be louder than what she heard.
 * `settled` false: a press of hers is still landing, and the answer may be from before it.
 */
export function stepFromSpeaker(step: number, np: NowPlaying, steps: number, settled: boolean): number {
  if (!settled || typeof np.volume !== "number" || !np.ceiling) return step;
  return blocksFor(np.volume, np.ceiling, steps);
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

// ── her day and week, from the school's plan (plan §7) ───────────────

const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dateOf = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };
const hmOf = (d: Date) => digital(d);
const plusMinutes = (hm: string, n: number) => { const [h, m] = hm.split(":").map(Number); const t = h * 60 + m + n; return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`; };

/**
 * The school day worth showing: today, until an hour after the bell; after that the next day
 * the plan has, called "I morgen" when it is tomorrow and by its weekday when it is not.
 */
export function focusDay(plan: Ukeplan | null, now: Date): { date: string; label: string } | null {
  if (!plan) return null;
  const today = isoOf(now), hm = hmOf(now);
  const d = plan.days.find((x) => x.date === today);
  if (d && hm <= plusMinutes(d.ends ?? d.lessons.at(-1)?.end ?? "15:00", 60)) return { date: today, label: "I dag" };
  const next = plan.days.find((x) => x.date > today);
  if (!next) return null;
  const tomorrow = isoOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  // "Mandag" is the coming one; further off it needs its date.
  const near = isoOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 6));
  return { date: next.date, label: next.date === tomorrow ? "I morgen" : next.date <= near ? dayName(dateOf(next.date)) : dateLine(dateOf(next.date)) };
}

/** What to have in the bag, only when the school's own plan says so. Today's is said until school starts. */
export function remember(day: PlanDay, now: Date): string[] {
  if (day.date === isoOf(now) && hmOf(now) >= (day.lessons[0]?.start ?? "00:00")) return [];
  return [...(day.gym ? ["Husk gymtøy"] : []), ...(day.trip ? ["Husk tursekk"] : [])];
}

/** "Plandag: ingen skole". */
export const offLine = (day: PlanDay): string => `${day.off}: ingen skole`;

/** The lesson on now (a break counts), and the next real one after it. */
export function lessonNow(day: PlanDay, hm: string): { now: number | null; next: number | null } {
  const now = day.lessons.findIndex((l) => l.start <= hm && hm < l.end);
  const next = day.lessons.findIndex((l) => l.start > hm && !l.pause);
  return { now: now < 0 ? null : now, next: next < 0 ? null : next };
}

/** Homework due on `date`, and the week's own homework for the week that day is in. */
export function homeworkFor(plan: Ukeplan, date: string): PlanHomework[] {
  const week = plan.days.find((d) => d.date === date)?.week;
  return plan.homework.filter((h) => h.due === date || (h.weekly && h.week === week));
}

/** Homework to hand in on `date` only, for that day's column in the week view. */
export const homeworkDue = (plan: Ukeplan, date: string): PlanHomework[] => plan.homework.filter((h) => h.due === date);

/** The week's own homework, printed once under the week rather than in all five columns. */
export const weeklyHomework = (plan: Ukeplan, week: number): PlanHomework[] => plan.homework.filter((h) => h.weekly && h.week === week);

/** What is coming within `days`: the plan's events, and julaften, soonest first. */
export function upcoming(plan: Ukeplan | null, now: Date, days = 21): PlanEvent[] {
  const today = isoOf(now), last = isoOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days));
  const jul = `${now.getFullYear()}-12-24`;
  const all: PlanEvent[] = [...(plan?.events ?? []), { date: jul, time: null, title: "Julaften" }];
  return all.filter((e) => e.date >= today && e.date <= last).sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? ""));
}

/** "i dag", "i morgen", "om 15 dager". */
export function countdown(date: string, now: Date): string {
  const n = Math.round((dateOf(date).getTime() - dateOf(isoOf(now)).getTime()) / 86_400_000);
  return n <= 0 ? "i dag" : n === 1 ? "i morgen" : `om ${n} dager`;
}

/** The one line on the wall that says what matters now. null when there is no plan. */
export function dayHeadline(plan: Ukeplan | null, now: Date, withBag = true): string | null {
  const f = focusDay(plan, now);
  if (!plan || !f) return null;
  const day = plan.days.find((d) => d.date === f.date)!;
  const event = plan.events.find((e) => e.date === f.date);
  if (day.off) return `${f.label}: ${day.off}, ingen skole`;
  const bag = !withBag ? "" : remember(day, now).map((r) => ` · ${r.toLocaleLowerCase("nb")}`).join("");
  if (f.label === "I dag") {
    const { now: i, next } = lessonNow(day, hmOf(now));
    if (i !== null) return `Nå: ${day.lessons[i].title}${next !== null ? ` · så ${day.lessons[next].title}` : ""}`;
    if (next !== null) return `I dag: ${event ? event.title : `${day.lessons[next].title} først`}${bag}`;
    return "Skolen er ferdig for i dag";
  }
  const first = day.lessons.find((l) => !l.pause);
  return `${f.label}: ${event ? event.title : first ? `${first.title} først` : "skole"}${bag}`;
}

/**
 * The same in the dozen letters a full top bar has room for, or null when nothing shorter says it. What to
 * pack comes before the first lesson: that is what somebody can still do something about.
 */
export function dayShort(plan: Ukeplan | null, now: Date): string | null {
  const f = focusDay(plan, now), day = plan?.days.find((d) => d.date === f?.date);
  if (!f || !day) return null;
  const soon = f.label === "I dag" || f.label === "I morgen";
  if (day.off) return soon ? `Fri ${f.label.toLocaleLowerCase("nb")}` : null;
  const bag = soon ? remember(day, now) : [];
  if (bag.length) return bag.length > 1 ? "Gym og tur" : bag[0];
  const { now: i } = f.label === "I dag" ? lessonNow(day, hmOf(now)) : { now: null };
  return i !== null ? `Nå: ${day.lessons[i].title}` : null;
}

/**
 * "Hva skjer i dag?" in the drift (saver.ts): a heading and a few calm lines. A school day shows
 * its events (a trip, a reminder from the plan), its subjects, homework due and when school is
 * over; after school the next school day takes over, as on the wall (focusDay). A weekend says
 * so with joy ("Det er lørdag!"), with tomorrow's school day on a Sunday evening (dayHeadline). A
 * weekday the plan does not cover says only that.
 */
export interface DayCard { head: string; lines: string[] }
const DAY_LINES = 4;
/** From this hour on a Sunday, the drift's day also says what tomorrow brings. */
const SUNDAY_AHEAD = 15;

function schoolLines(plan: Ukeplan, date: string, now: Date): string[] {
  const day = plan.days.find((d) => d.date === date);
  const events = upcoming(plan, now, 30).filter((e) => e.date === date).map((e) => `${e.title}${e.time ? ` kl. ${e.time}` : ""}`);
  const subjects = [...new Set(day?.lessons.filter((l) => !l.pause).map((l) => l.title) ?? [])];
  const lekse = plan.homework.find((h) => h.due === date);
  if (day?.off) return [offLine(day), ...events].slice(0, DAY_LINES);
  return [
    ...(day ? remember(day, now) : []),
    ...events,
    ...(subjects.length ? [subjects.slice(0, 5).join(" · ") + (subjects.length > 5 ? " …" : "")] : []),
    ...(lekse ? [`Lekse: ${lekse.text}`] : []),
    ...(day?.ends ? [`Ferdig kl. ${day.ends}`] : []),
  ].slice(0, DAY_LINES);
}

export function saverDay(plan: Ukeplan | null, now: Date): DayCard {
  const today = isoOf(now);
  const f = focusDay(plan, now);
  if (plan && f?.label === "I dag") return { head: "Hva skjer i dag?", lines: schoolLines(plan, today, now) };
  const todays = upcoming(plan, now, 0).filter((e) => e.date === today).map((e) => e.title);
  const wd = now.getDay();
  if (wd === 0 || wd === 6) {
    // Sunday afternoon and evening only: the morning is the weekend's own.
    const next = f?.label === "I morgen" && now.getHours() >= SUNDAY_AHEAD ? [dayHeadline(plan, now, false)!, ...remember(plan!.days.find((d) => d.date === f.date)!, now)] : [];
    return { head: `Det er ${dayName(now).toLocaleLowerCase("nb")}!`, lines: [...todays, ...next].slice(0, DAY_LINES) };
  }
  // A weekday after school: the next school day, by the wall's own name for it.
  if (plan && f && plan.days.some((d) => d.date === today)) return { head: f.label, lines: schoolLines(plan, f.date, now) };
  return { head: "Ingen plan i dag", lines: todays.slice(0, DAY_LINES) };
}

/* ── her weather, in words (plan §7a) ─────────────────────────────── */

/**
 * Whole degrees Celsius with a real minus sign, "−2°C": every temperature on her wall is
 * written by this one, so the chip, her day, the drift and the listening corner all agree.
 */
export const degrees = (n: number) => `${n < 0 ? "\u2212" : ""}${Math.abs(n)}°C`;

/** The day's span, "Fra −4°C til 1°C i dag" or "Opptil 4°C i dag", or null when the forecast has none. */
export function dayRange(w: Pick<Weather, "high" | "low">): string | null {
  if (w.high !== null && w.low !== null) return `Fra ${degrees(w.low)} til ${degrees(w.high)} i dag`;
  if (w.high !== null) return `Opptil ${degrees(w.high)} i dag`;
  return null;
}

/** Wind under this is not worth a line: "lett bris" on the Beaufort scale ends at 3.3 m/s. */
const WINDY_MS = 4;

/**
 * What "Hva skjer i dag?" says about the weather: the temperature now, the condition in words,
 * and up to three short lines (the day's span, what is coming, wind), each only when known.
 */
export function weatherWords(w: Weather): { now: string; word: string; lines: string[] } {
  const lines: string[] = [];
  const range = dayRange(w);
  if (range) lines.push(range);
  const mm = w.precip !== null ? Math.round(w.precip) : 0;
  if (w.later) lines.push(`${w.later.word} senere i dag${mm > 0 ? `, ${mm} mm` : ""}`);
  else if (mm > 0) lines.push(`${mm} mm nedbør i dag`);
  if (w.wind !== null && w.wind >= WINDY_MS) lines.push(`Vind ${w.wind} m/s`);
  return { now: w.temp !== null ? degrees(w.temp) : "", word: w.word, lines };
}

/* ── her wall's grid ──────────────────────────────────────────────── */

/** How many columns a grid draws, from its computed `grid-template-columns` ("227px 227px …"). 0 when it cannot say. */
export function gridColumns(template: string): number {
  const t = template.trim();
  if (!t || t === "none") return 0;
  return t.split(/\s+/).filter((x) => /^[\d.]+px$/.test(x)).length;
}

/**
 * "Finn mer å feste" as a whole tile only where the last row has room for it. On a full last
 * row it would be a row of its own, a sleeve-high empty band under her wall, so it is drawn as
 * a small button at the end of the wall instead. With nothing on the wall it is always the tile.
 */
export function ghostAsTile(records: number, columns: number): boolean {
  return records === 0 || columns < 1 || records % columns !== 0;
}

/* ── her songs and her history (plan §7a) ─────────────────────────── */

/** "Mine sanger": every song she hearted on her wall, in the wall's order. */
export function favouriteSongs(wall: readonly WallAlbum[]): { album: WallAlbum; track: WallTrack }[] {
  return wall.flatMap((album) => (album.tracks ?? []).filter((t) => t.favouriteManual).map((track) => ({ album, track })));
}

/**
 * Whether the playing song has her heart: true or false, or null when there is no heart to
 * show (a record not on her wall, which the server would refuse, or no track number).
 */
export function isHearted(wall: readonly WallAlbum[], albumUri: string | null, track: number | null): boolean | null {
  if (!albumUri || track === null) return null;
  const t = wall.find((a) => a.uri === albumUri)?.tracks?.find((x) => x.n === track);
  return t ? !!t.favouriteManual : null;
}

const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Her history in days, newest first: "I dag", "I går", then "Torsdag 26. november". */
export function historyDays(items: readonly HistoryItem[], now: Date): { label: string; items: (HistoryItem & { time: string })[] }[] {
  const today = isoDay(now);
  const yesterday = isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const out: { key: string; label: string; items: (HistoryItem & { time: string })[] }[] = [];
  for (const it of items) {
    const d = new Date(it.at);
    const key = isoDay(d);
    let day = out[out.length - 1];
    if (!day || day.key !== key) {
      day = { key, label: key === today ? "I dag" : key === yesterday ? "I går" : dateLine(d), items: [] };
      out.push(day);
    }
    day.items.push({ ...it, time: digital(d) });
  }
  return out.map(({ label, items }) => ({ label, items }));
}

/** "Nylig spilt": her last `n` records, each once, newest first, from her history. */
export function recentRecords(items: readonly HistoryItem[], n = 6): WallAlbum[] {
  const out: WallAlbum[] = [];
  for (const it of items) {
    if (out.length >= n) break;
    if (out.some((a) => a.uri === it.album)) continue;
    out.push({ uri: it.album, artist: it.artist, title: it.albumTitle, year: null, cover: it.cover });
  }
  return out;
}

/**
 * What "Våkne til" offers. Not every record on her wall (forty sleeves in a row to arrow past),
 * but what she would wake to: her stations, the records her hearted songs are on, and the last
 * six she played. Each once. What she already chose is always there, so the ring shows on it.
 */
export interface WakeSource { uri: string; title: string; cover: Cover | null; round: boolean }
export function wakeSources(radio: readonly ListenItem[], wall: readonly WallAlbum[], history: readonly HistoryItem[], chosen: string | null): WakeSource[] {
  const out: WakeSource[] = [];
  const add = (uri: string, title: string, cover: Cover | null, round = false) => {
    if (!out.some((s) => s.uri === uri)) out.push({ uri, title, cover, round });
  };
  for (const r of radio) add(r.uri, r.title, r.cover, true);
  for (const a of wall) if (a.tracks?.some((t) => t.favouriteManual)) add(a.uri, a.title, a.cover);
  for (const a of recentRecords(history)) add(a.uri, a.title, a.cover);
  const mine = chosen ? wall.find((a) => a.uri === chosen) : undefined;
  if (mine) add(mine.uri, mine.title, mine.cover);
  return out;
}

/* ── the search palette's help for a weak speller ─────────────────── */

/** How many of her own searches the palette keeps, and how many artists it offers. */
export const SEARCHES_KEPT = 8;
const ARTISTS_OFFERED = 8;

/**
 * Her searches, newest first, each once however she spelled the capitals. Kept on the kiosk
 * only (main.ts, localStorage): a word she managed to spell once is a row to arrow to next time.
 */
export function rememberSearch(list: readonly string[], q: string, max = SEARCHES_KEPT): string[] {
  const t = q.trim().replace(/\s+/g, " ");
  if ([...t].length < 2) return [...list];
  return [t, ...list.filter((x) => fold(x) !== fold(t))].slice(0, max);
}

/** What the kiosk kept, read back: a list of words, or nothing. Never a throw. */
export function parseSearches(raw: string | null): string[] {
  try {
    const v: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(v)) return [];
    return v.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean).slice(0, SEARCHES_KEPT);
  } catch {
    return [];
  }
}

/** A compilation's "artist" is not a name to search for. */
const NOT_AN_ARTIST = new Set(["diverse artister", "diverse", "various artists", "various", "blandede artister", "ukjent artist"]);

/** The artists on her wall, once each in the wall's order, with a sleeve of theirs to know them by. */
export function wallArtists(wall: readonly WallAlbum[], max = ARTISTS_OFFERED): { name: string; cover: Cover | null }[] {
  const out: { name: string; cover: Cover | null }[] = [];
  for (const a of wall) {
    const name = a.artist.trim();
    if (!name || NOT_AN_ARTIST.has(fold(name))) continue;
    const have = out.find((x) => fold(x.name) === fold(name));
    if (have) have.cover ??= a.cover;
    else out.push({ name, cover: a.cover });
  }
  return out.slice(0, max);
}

/** The playing record is not on her wall, and the server says she may hang it there (now-playing's `mayHang`). */
export function hangable(wall: readonly WallAlbum[], np: NowPlaying): boolean {
  return np.state !== "idle" && !!np.mayHang && !!np.album && !!np.uri && !wall.some((a) => a.uri === np.uri);
}

/**
 * Why J did nothing, said as a thing and never as a question: the playing record is not on her
 * wall and cannot hang there (`hangable`), or it is a station or a story. null when
 * the heart can be given, when nothing plays, and in the moment before the speaker has named
 * the song on a record of hers.
 */
export function heartHint(wall: readonly WallAlbum[], np: NowPlaying, shelfItem: boolean): string | null {
  if (np.state === "idle" || !np.uri) return null;
  if (shelfItem) return "Hjerter er for sanger fra platene dine";
  if (!wall.some((a) => a.uri === np.uri)) return "Hjerter er for platene som kan henge på veggen din";
  return null;
}

/** Which synced lyric line is being sung at `elapsed` seconds: -1 before the first, or for plain lyrics. */
export function lyricAt(lines: readonly { t: number | null; text?: string }[], elapsed: number): number {
  let at = -1;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].t;
    if (t === null || t > elapsed) break;
    at = i;
  }
  return at;
}

/**
 * The two lines she reads while singing (research 17 §6–7): the one being sung, large, and the
 * next one with words in it, dimmed. By line timing only. A word is never lit on a guess: a
 * wipe that runs ahead of the voice teaches the wrong word. Before the singing starts and in a
 * break, `now` is empty and the coming line waits.
 */
export function lyricPair(lines: readonly { t: number | null; text: string }[], elapsed: number): { now: string; next: string } {
  const at = lyricAt(lines, elapsed);
  const next = lines.slice(at + 1).find((l) => l.text.trim())?.text ?? "";
  return { now: at < 0 ? "" : lines[at].text.trim(), next: next.trim() };
}

/* ── what the wall keeps when the server is slow or away ───────────── */

/**
 * The record to show for a search result: her wall's own copy when it is there, because only
 * that one carries the track list (a search result has none), and its page must not lose it.
 */
export function albumOnWall<T extends WallAlbum>(wall: readonly WallAlbum[], album: T): WallAlbum | T {
  const mine = wall.find((a) => a.uri === album.uri);
  return mine?.tracks?.length ? mine : album;
}

/** What the wall draws from: each record, how many tracks it has, and which carry her heart. */
export function wallShape(wall: readonly WallAlbum[]): string {
  return wall.map((a) => `${a.uri}#${a.tracks?.length ?? "-"}#${(a.tracks ?? []).filter((t) => t.favouriteManual).map((t) => t.n).join(",")}`).join("|");
}

/**
 * A pin she just made stays on her wall until the store has it. The store hangs a record only
 * once its number line is fetched, and when the first fetch fails that is the half-hourly
 * sweep's job: the sleeve must not come down in between. After several sweeps it is not coming
 * (a parent blocked it, or the record is gone), and it is quietly let go.
 */
export const PENDING_MS = 2 * 3600_000;
export function stillPending<P extends { album: WallAlbum; at: number }>(pending: readonly P[], wall: readonly WallAlbum[], now: number): P[] {
  return pending.filter((p) => !wall.some((a) => a.uri === p.album.uri) && now - p.at < PENDING_MS);
}

/**
 * What is playing after a poll. An answer is believed at once. No answer (a dropped request, the
 * server restarting) keeps the last one, so the dock, the now sheet and Space carry on; only
 * when the server has been silent for NOW_HOLD_MS does the wall stop saying something plays.
 */
export const NOW_HOLD_MS = 30_000;
export function nowAfterPoll(last: NowPlaying, got: NowPlaying | null, lastAnswerAt: number, now: number): NowPlaying {
  if (got) return got;
  return now - lastAnswerAt < NOW_HOLD_MS ? last : IDLE;
}

/* ── keys ──────────────────────────────────────────────────────────── */

const HOLDABLE = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "+", "=", "-", "_", "AudioVolumeUp", "AudioVolumeDown"]);

/**
 * Whether a key that is being held down may act again. Walking the wall and turning the volume
 * are things one holds a key for, and so is typing. Everything else acts once per press: a held
 * Space must not flood play/pause, a held J must not flip her heart, and a held Enter must not
 * answer the next question or skip the screen that shows the right answer.
 */
export function repeatAllowed(key: string, typing: boolean): boolean {
  if (typing) return key !== "Enter" && key !== "Escape";
  return HOLDABLE.has(key);
}

/**
 * Ctrl (or ⌘) with plus or minus zooms the page in Chromium, and the kiosk remembers the zoom
 * for the site: one stray combination and her wall is the wrong size until a parent finds out
 * why. Ctrl+0 is not stopped, since it only ever puts the size back.
 */
export function zoomCombo(e: { key: string; ctrlKey: boolean; metaKey: boolean }): boolean {
  return (e.ctrlKey || e.metaKey) && (e.key === "+" || e.key === "=" || e.key === "-" || e.key === "_");
}

/**
 * How long a toast stays. She is learning to read: about a word a second, after two seconds to
 * find the line, never under six seconds and never over fifteen.
 */
export function toastMs(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(6000, Math.min(15_000, 2000 + words * 1000));
}

/* ── the alarm (server/alarmRunner.ts) ─────────────────────────────── */

const pad2 = (n: number) => String(n).padStart(2, "0");

/** The alarm chip's words: "06:45" when it rings within a day, "lør 08:00" further off. */
export function alarmWhen(ringAt: number, now: Date): string {
  const d = new Date(ringAt);
  const hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  return ringAt - now.getTime() < 24 * 3600_000 ? hm : `${dayName(d).slice(0, 3).toLowerCase()} ${hm}`;
}

export const ALARM_DAYS_WORDS: Readonly<Record<string, string>> = { hverdager: "hverdager", alle: "alle dager", helg: "i helgene" };

/* ── taking a record down, and hanging it up again ─────────────────── */

/** How long "Trykk Z for å henge den opp igjen" stands, and Z means that. */
export const UNDO_MS = 8000;

/**
 * Her wall without one record, the record itself (to hang back), and where focus goes: the
 * sleeve that slides into its place, else the one before it, else nothing (an empty wall).
 */
export function takeDown(wall: readonly WallAlbum[], uri: string): { wall: readonly WallAlbum[]; taken: WallAlbum | null; focus: string | null } {
  const i = wall.findIndex((a) => a.uri === uri);
  if (i < 0) return { wall, taken: null, focus: null };
  const rest = wall.filter((_, k) => k !== i);
  return { wall: rest, taken: wall[i], focus: (rest[i] ?? rest[i - 1])?.uri ?? null };
}

/** The wall with a record back where the server will put it: by artist, then title, case ignored. */
export function hangBack(wall: readonly WallAlbum[], album: WallAlbum): WallAlbum[] {
  if (wall.some((a) => a.uri === album.uri)) return [...wall];
  const key = (a: WallAlbum) => [a.artist.toLowerCase(), a.title.toLowerCase()] as const;
  const [ar, ti] = key(album);
  const at = wall.findIndex((a) => { const [x, y] = key(a); return x > ar || (x === ar && y > ti); });
  return at < 0 ? [...wall, album] : [...wall.slice(0, at), album, ...wall.slice(at)];
}

/* ── ten seconds back in a story ───────────────────────────────────── */

/**
 * Where the clock stands after a step of `by` seconds in a story, so the page can show it
 * before the speaker answers; null for anything that cannot be stepped in. The same limits as
 * the server (nowPlaying.ts, seekPosition): never before the start, never past the end.
 */
export function stepIn(np: NowPlaying, elapsed: number, by: number): number | null {
  if (np.state === "idle" || !np.seek || !np.duration) return null;
  return Math.round(Math.max(0, Math.min(Math.max(0, np.duration - 2), elapsed + by)));
}

/* ── the sleep timer (server/sleepRunner.ts) ───────────────────────── */

export interface SleepState { on: boolean; mode: "record" | "time" | null; progress: number; fading: boolean; asleep: boolean }
export const SLEEP_OFF: SleepState = { on: false, mode: null, progress: 0, fading: false, asleep: false };

/**
 * Where the moon is: across the top edge from left to right in a shallow arc, sinking under
 * the edge over the last tenth. x in percent of the width, y in pixels down from its highest
 * point, sunk from 0 (whole) to 1 (gone). A picture of time passing; never a number.
 */
export function moonAt(s: SleepState): { x: number; y: number; sunk: number } | null {
  if (!s.on) return null;
  const p = Math.max(0, Math.min(1, s.progress));
  return { x: 6 + p * 88, y: Math.round(18 * (2 * p - 1) ** 2), sunk: p <= 0.9 ? 0 : Math.min(1, (p - 0.9) / 0.1) };
}

/** How much of the dusk veil lies over the wall: a little as the moon goes, dark once asleep. */
export function duskVeil(s: SleepState): number {
  if (s.asleep) return 1;
  if (!s.on) return 0;
  const p = Math.max(0, Math.min(1, s.progress));
  return Number((p * 0.3 + (s.fading ? 0.3 : 0)).toFixed(3));
}

/** The moon button, and the lines when it is set and taken back. Statements; no minutes left. */
export function sleepWords(mode: "record" | "time"): { button: string; on: string; set: string; off: string } {
  return mode === "record"
    ? { button: "Stopp etter denne plata", on: "Siste plate", set: "Siste plate. Musikken stopper når plata er ferdig", off: "Musikken spiller videre" }
    : { button: "Stopp om en halv time", on: "Stopper av seg selv", set: "Musikken stopper om en halv time", off: "Musikken spiller videre" };
}

/* ── her own shelves (store/wallShelves.ts) ────────────────────────── */

export interface OwnShelf { id: number; name: string; albums: string[] }

/** Each shelf with the wall's own copy of its records; one the wall does not have is left out. */
export function ownRows(shelves: readonly OwnShelf[], wall: readonly WallAlbum[]): { id: number; name: string; albums: WallAlbum[] }[] {
  const byUri = new Map(wall.map((a) => [a.uri, a] as const));
  return shelves.map((s) => ({ id: s.id, name: s.name, albums: s.albums.map((u) => byUri.get(u)).filter((a): a is WallAlbum => !!a) }));
}

/** The shelf a record is on, or null. */
export function shelfOf(shelves: readonly OwnShelf[], uri: string): number | null {
  return shelves.find((s) => s.albums.includes(uri))?.id ?? null;
}

/* ── Topplista · Pop ──────────────────────────────────────────────── */

/**
 * The chart row on her wall: the server's list (server/chart.ts), place by place, and nothing
 * about it but the place. No "new", no up or down, no weeks: it is a list to pick from.
 *
 * An album is shown by its title and plays from the top. A song is shown by its own name and
 * plays its album from that song (`from`), as a song in her search does. An entry that is not whole is left out, and no list draws no row.
 */
export const CHART_SHOWN = 10;
export interface ChartTile {
  key: string;
  place: number;
  title: string;
  sub: string;
  album: SearchAlbum;
  from: WallTrack | undefined;
  /** On her wall: by the server's word, or pinned a moment ago. */
  pinned: boolean;
}
export function chartTiles(items: readonly ChartItem[] | null, wall: readonly WallAlbum[], max = CHART_SHOWN): ChartTile[] {
  if (!Array.isArray(items)) return [];
  const out: ChartTile[] = [];
  for (const it of items) {
    if (out.length >= max) break;
    if (!it?.album?.uri || !Number.isInteger(it.place) || it.place < 1) continue;
    const t = it.track?.uri ? it.track : null;
    out.push({
      key: `top:${t?.uri ?? it.album.uri}`,
      place: it.place,
      title: t?.title ?? it.album.title,
      sub: t?.artist ?? it.album.artist,
      album: it.album,
      from: t ? { n: t.n ?? 0, title: t.title, uri: t.uri } : undefined,
      pinned: it.album.pinned || wall.some((a) => a.uri === it.album.uri),
    });
  }
  return out;
}

/** What the row looks like, for "did the list change?": it is never reordered under her. */
export const chartShape = (tiles: readonly ChartTile[]): string => tiles.map((t) => `${t.place}:${t.key}`).join("|");

/* ── Spillelister ─────────────────────────────────────────────────── */

/**
 * The playlist rows under Topplista (server/playlists.ts): a row per playlist, headed with its
 * name, a sleeve per album and nothing else (no places: a playlist is not a ranking). A row
 * with no name or no albums is not drawn; an album is on a row once. Enter plays it from the
 * top, F hangs it on her wall.
 */
export const PLAYLIST_SHOWN = 24;
export interface PlaylistTile {
  key: string;
  album: SearchAlbum;
  /** On her wall: by the server's word, or pinned a moment ago. */
  pinned: boolean;
}
export interface PlaylistShelf { uri: string; name: string; tiles: PlaylistTile[]; group?: string | null }

export function playlistShelves(rows: readonly PlaylistRow[] | null, wall: readonly WallAlbum[], max = PLAYLIST_SHOWN): PlaylistShelf[] {
  if (!Array.isArray(rows)) return [];
  const out: PlaylistShelf[] = [];
  for (const r of rows) {
    if (!r?.uri || typeof r.name !== "string" || !r.name.trim() || !Array.isArray(r.items)) continue;
    if (out.some((x) => x.uri === r.uri)) continue;
    const seen = new Set<string>();
    const tiles: PlaylistTile[] = [];
    for (const a of r.items) {
      if (tiles.length >= max) break;
      if (!a?.uri || !a.title || seen.has(a.uri)) continue;
      seen.add(a.uri);
      tiles.push({ key: `pl:${r.uri}:${a.uri}`, album: a, pinned: a.pinned || wall.some((w) => w.uri === a.uri) });
    }
    const group = typeof r.group === "string" && r.group.trim() ? r.group.trim() : null;
    if (tiles.length) out.push({ uri: r.uri, name: r.name.trim(), tiles, group });
  }
  return out;
}

/** What the rows look like, for "did a list change?": a row is never reordered under her. */
export const playlistShape = (shelves: readonly PlaylistShelf[]): string =>
  shelves.map((s) => `${s.uri}=${s.name}:${s.tiles.map((t) => t.album.uri).join(",")}`).join("|");

/** "Mer fra <artist>": offered for a record with a real artist name only. */
export const moreFromName = (artist: string | null | undefined): string | null => {
  const a = (artist ?? "").trim();
  return a && a !== "—" && !/^\[unknown\]$/i.test(a) ? a : null;
};

/* ── Platebutikken, Ta med hjem, Samlekort, Min topp 10 (0.9.22) ─────── */

/** A sleeve in a crate in the shop: the record, its place on Topplista, the song a chart entry is. */
export interface CrateItem { album: SearchAlbum; place?: number; from?: WallTrack; song?: string }
export type CrateKind = "topp" | "liste" | "artist";
/** `group`: the heading a parent shelved a playlist's crate under (0.9.43), shown above the first of its kind. */
export interface Crate { id: string; name: string; kind: CrateKind; items: CrateItem[]; group?: string | null }

export const TOPP_NAME = "Topplista";
export const moreOfName = (artist: string) => `Mer av ${artist}`;

/**
 * The shop's crates, top down: "Mer av <artist>" when one is open, Topplista, then each
 * playlist row a parent chose, under the row's own name. A crate with nothing in it is not
 * drawn. A record is in a crate once (a chart can name two songs of one album: the first wins).
 *
 * Since 0.9.43 the playlists come under their headings, each heading where the parent first
 * used it and the crates without one last; inside a heading, the crate she has used most comes
 * first (`use`: plays and records taken home from it, kept on her kiosk), the parent's order
 * breaking a tie.
 */
export function shopCrates(
  chart: readonly ChartTile[], shelves: readonly PlaylistShelf[], artist?: { name: string; albums: readonly SearchAlbum[] } | null,
  use: Readonly<Record<string, number>> = {},
): Crate[] {
  const once = (items: CrateItem[]) => { const seen = new Set<string>(); return items.filter((i) => !seen.has(i.album.uri) && !!seen.add(i.album.uri)); };
  const out: Crate[] = [];
  if (artist && artist.albums.length) out.push({ id: `artist:${artist.name}`, name: moreOfName(artist.name), kind: "artist", items: once(artist.albums.map((album) => ({ album }))) });
  const top = once(chart.map((t) => ({ album: t.album, place: t.place, from: t.from, song: t.from ? t.title : undefined })));
  if (top.length) out.push({ id: "topp", name: TOPP_NAME, kind: "topp", items: top });
  const lists: Crate[] = [];
  for (const s of shelves) {
    const items = once(s.tiles.map((t) => ({ album: t.album })));
    if (items.length) lists.push({ id: `pl:${s.uri}`, name: s.name, kind: "liste", items, group: s.group ?? null });
  }
  const heads: (string | null)[] = [];
  for (const c of lists) if (c.group && !heads.includes(c.group)) heads.push(c.group);
  heads.push(null);
  const used = (c: Crate) => use[c.id] ?? 0;
  for (const h of heads) {
    const under = lists.map((c, i) => ({ c, i })).filter((x) => (x.c.group ?? null) === h);
    under.sort((a, b) => used(b.c) - used(a.c) || a.i - b.i);
    out.push(...under.map((x) => x.c));
  }
  return out;
}

/**
 * Whether a crate has records she has not seen in it (the "Nytt!" sticker, 0.9.43). `seen` is
 * what was in it when she last opened it; never seen means nothing is new yet (the first visit
 * would mark every crate), and an emptied crate that fills again is new.
 */
export function crateHasNew(items: readonly CrateItem[], seen: readonly string[] | undefined): boolean {
  if (!seen) return false;
  const had = new Set(seen);
  return items.some((i) => !had.has(i.album.uri));
}

/** Where she was in the shop, kept across visits: the crate, and her place in each crate. */
export interface ShopPlace { crate: string | null; at: Record<string, string> }
export function parseShopPlace(raw: string | null): ShopPlace {
  try {
    const j = JSON.parse(raw ?? "null") as { crate?: unknown; at?: unknown } | null;
    const at: Record<string, string> = {};
    if (j?.at && typeof j.at === "object") for (const [k, v] of Object.entries(j.at)) if (typeof v === "string") at[k] = v;
    return { crate: typeof j?.crate === "string" ? j.crate : null, at };
  } catch { return { crate: null, at: {} }; }
}
/** The crate to open and the sleeve in it: the one she left, else the first; the record she left, else the first. */
export function shopResume(crates: readonly Crate[], place: ShopPlace): { crate: number; index: number } {
  const c = Math.max(0, crates.findIndex((x) => x.id === place.crate));
  const items = crates[c]?.items ?? [];
  return { crate: c, index: Math.max(0, items.findIndex((i) => i.album.uri === place.at[crates[c]?.id ?? ""])) };
}

/** Same record for "do I own it?": the same uri, or the same artist and title in another edition. */
const recFold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s*[([{].*?[)\]}]\s*/g, " ").replace(/\s+[-–—]\s+.*$/, "").replace(/[^a-z0-9]+/g, " ").trim().replace(/^the /, "");
export const artistFold = (s: string) => recFold(s);
export function ownedOn(wall: readonly WallAlbum[], a: { uri: string; artist: string; title: string }): WallAlbum | null {
  return wall.find((w) => w.uri === a.uri) ?? wall.find((w) => recFold(w.artist) === recFold(a.artist) && recFold(w.title) === recFold(a.title)) ?? null;
}

/** The label a pin carries from a crate: its name, as the story will say it. At most 40 characters. */
export const crateFrom = (c: Pick<Crate, "name">): string => c.name.trim().slice(0, 40);

/** "Ny!": pinned within the last week. */
export const NY_DAYS = 7;
export function isNy(f: Pick<Found, "at"> | null | undefined, now: Date): boolean {
  if (!f) return false;
  const t = Date.parse(f.at);
  return Number.isFinite(t) && t <= now.getTime() + 60_000 && now.getTime() - t < NY_DAYS * 24 * 3600_000;
}

const longDay = (iso: string) => { const d = new Date(iso); return `${d.getDate()}. ${MONTHS[d.getMonth()]}`; };
/**
 * A record's story on its page: where and when she found it. "Funnet 4. desember på Topplista",
 * "… i Bubblegum Pop", "… i kassa med Sigrid", "Funnet i søk", "På veggen din siden 2. desember"
 * (a pin with no place, or from before there were stories), "På veggen din fra før" (no day known).
 */
export function storyLine(f: Found | null | undefined): { text: string; found: boolean } {
  if (!f || !Number.isFinite(Date.parse(f.at))) return { text: "På veggen din fra før", found: false };
  // No story kept (pinned before there were stories): the pin's own day, which "Ny!" also reads.
  if (!f.known) return { text: `På veggen din siden ${longDay(f.at)}`, found: false };
  const from = f.from?.trim() ?? "";
  if (from === "søk") return { text: "Funnet i søk", found: true };
  if (!from) return { text: `På veggen din siden ${longDay(f.at)}`, found: false };
  if (from === TOPP_NAME) return { text: `Funnet ${longDay(f.at)} på Topplista`, found: true };
  const more = /^Mer av (.+)$/.exec(from);
  return { text: `Funnet ${longDay(f.at)} ${more ? `i kassa med ${more[1]}` : `i ${from}`}`, found: true };
}

export const plater = (n: number) => `${n} ${n === 1 ? "plate" : "plater"}`;

/* ── Samlekort ─────────────────────────────────────────────────────── */

/** A card as the binder draws it: the server's card, made true to her wall this second (a pin a moment old counts). */
/** `extras`: hers by the artist that are not LPs (Singel, EP, Samling), shown apart and never counted. */
export interface CardView { nr: number; artist: string; set: CardAlbum[]; extras: CardAlbum[]; total: number | null; have: number; full: boolean; mine: WallAlbum[] }
export const CARD_SET_MAX = 12;

export function cardViews(cards: readonly Card[] | null, wall: readonly WallAlbum[]): CardView[] {
  const out: CardView[] = [];
  const byArtist = new Map<string, WallAlbum[]>();
  for (const a of wall) {
    if (!a.artist || a.artist === "—") continue;
    const k = recFold(a.artist);
    byArtist.set(k, [...(byArtist.get(k) ?? []), a]);
  }
  const seen = new Set<string>();
  for (const c of cards ?? []) {
    const k = recFold(c.artist);
    const mine = byArtist.get(k) ?? [];
    if (!mine.length || seen.has(k)) continue; // taken down since: no card
    seen.add(k);
    out.push(viewOf(c.nr, c.artist, c.set, c.total !== null, mine));
  }
  // Artists the server has not made a card for yet (pinned a moment ago): a new card at the end.
  let nr = out.reduce((m, c) => Math.max(m, c.nr), 0);
  for (const [k, mine] of byArtist) if (!seen.has(k)) out.push(viewOf(++nr, mine[0].artist, [], false, mine));
  return out;
}

function viewOf(nr: number, artist: string, set: readonly CardAlbum[], known: boolean, mine: readonly WallAlbum[]): CardView {
  const lps = mine.filter((m) => !NOT_LP.has(recordKind(m)!));
  const extras: CardAlbum[] = mine.filter((m) => NOT_LP.has(recordKind(m)!))
    .map((m) => ({ uri: m.uri, artist: m.artist, title: m.title, year: m.year, cover: m.cover, pinned: true, owned: true, kind: recordKind(m) }));
  const owns = (a: { uri: string; artist: string; title: string }) => !!ownedOn(lps, a);
  let s: CardAlbum[] = set.filter((a) => !extras.some((x) => x.uri === a.uri)).map((a) => ({ ...a, owned: owns(a) }));
  for (const m of lps) {
    if (s.some((x) => x.owned && (x.uri === m.uri || recFold(x.title) === recFold(m.title)))) continue;
    if (s.length >= CARD_SET_MAX) { const i = s.map((x) => x.owned).lastIndexOf(false); if (i < 0) continue; s.splice(i, 1); }
    s.push({ uri: m.uri, artist: m.artist, title: m.title, year: m.year, cover: m.cover, pinned: true, owned: true, kind: recordKind(m) });
  }
  s = [...s.filter((x) => x.owned), ...s.filter((x) => !x.owned)];
  const have = s.filter((x) => x.owned).length;
  const total = known ? s.length : null;
  return { nr, artist, set: s, extras, total, have, full: total !== null && total > 0 && have === total, mine: [...mine] };
}

/** "2 av 12 LP", "Full samling!", or while the set is unknown, "2 LP". Her singles and EPs do not count. */
export function cardCount(c: Pick<CardView, "have" | "total" | "full">): string {
  if (c.full) return "Full samling!";
  return c.total === null ? `${c.have} LP` : `${c.have} av ${c.total} LP`;
}

/* ── record labels (0.9.24) ────────────────────────────────────────── */

/** The chip's word: the same everywhere (sleeve, shop, record page, Samlekort, Min topp 10). */
export const KIND_LABEL: Record<RecordKind, string> = { single: "Singel", ep: "EP", lp: "LP", samling: "Samling" };
const NOT_LP: ReadonlySet<string> = new Set(["single", "ep", "samling"]);

/**
 * A record's kind: the server's (MA's type, or its number line), else by the songs the page
 * has (1–3 single, 4–6 EP, 7+ LP, server/albumKind.ts), else null: no chip.
 */
export function recordKind(a: { kind?: RecordKind | null; tracks?: readonly unknown[] }): RecordKind | null {
  if (a.kind) return a.kind;
  const n = a.tracks?.length ?? 0;
  return n < 1 ? null : n <= 3 ? "single" : n <= 6 ? "ep" : "lp";
}

/** The chip's word for a record, or null. */
export const kindLabel = (a: { kind?: RecordKind | null; tracks?: readonly unknown[] }): string | null => {
  const k = recordKind(a);
  return k ? KIND_LABEL[k] : null;
};

/** The record page's first line: "LP · 2016 · 19 sanger". What is not known is left out. */
export function recordLine(a: { kind?: RecordKind | null; tracks?: readonly unknown[]; year: number | null }): string {
  const n = a.tracks?.length ?? 0;
  return [kindLabel(a) ?? "Album", a.year ? String(a.year) : "", n ? `${n} ${n === 1 ? "sang" : "sanger"}` : ""].filter(Boolean).join(" · ");
}

/**
 * Where focus lands when a record's page opens: on the playing song when it is this record's
 * (the footer, N), else on "Spill hele platen" (null). `tracks` are the page's numerals.
 */
export function trackToFocus(pageUri: string, np: { state: string; uri: string | null; track: number | null }, tracks: readonly number[]): number | null {
  if (np.state === "idle" || np.uri !== pageUri || np.track === null) return null;
  return tracks.includes(np.track) ? np.track : null;
}

/** The binder: 6 cards a page, two pages open at once. */
export const CARDS_PER_PAGE = 6;
export const CARDS_PER_SPREAD = CARDS_PER_PAGE * 2;
export function binderSpread(cards: number, spread: number): { spread: number; spreads: number; left: [number, number]; right: [number, number] } {
  const spreads = Math.max(1, Math.ceil(cards / CARDS_PER_SPREAD));
  const s = Math.max(0, Math.min(spreads - 1, Math.floor(spread)));
  const from = s * CARDS_PER_SPREAD;
  const cut = (a: number) => Math.min(cards, a);
  return { spread: s, spreads, left: [cut(from), cut(from + CARDS_PER_PAGE)], right: [cut(from + CARDS_PER_PAGE), cut(from + CARDS_PER_SPREAD)] };
}
/** The spread a card is on. */
export const spreadOf = (index: number) => Math.max(0, Math.floor(index / CARDS_PER_SPREAD));
/**
 * The arrows at the binder's edge turn the page: → from the right page's last column (or with
 * nothing further right) goes to the next spread, ← from the left page's first column back.
 * `col` is the card's column on its spread, 0..5 (3 a page). null: stay on this spread.
 */
export function binderTurn(col: number, dir: "left" | "right", spread: number, spreads: number): number | null {
  if (dir === "right" && col >= 5 && spread < spreads - 1) return spread + 1;
  if (dir === "left" && col <= 0 && spread > 0) return spread - 1;
  return null;
}

/**
 * A card's colour from its cover's pixels (RGBA, a small canvas): the hue that speaks loudest,
 * weighted by saturation, with brown, olive and grey turned down so a warm-muddy cover does not
 * make a muddy card. Always a saturated, mid-light colour; a cover with no colour at all gets
 * one from `fallbackHue` (its title, say).
 */
export function cardColour(px: ArrayLike<number>, fallbackHue: number): { h: number; s: number; l: number } {
  const bins = new Array(36).fill(0), hx = new Array(36).fill(0), hy = new Array(36).fill(0);
  let total = 0;
  for (let i = 0; i + 3 < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    const [h, s, l] = rgbHsl(px[i], px[i + 1], px[i + 2]);
    if (s < 0.18 || l < 0.12 || l > 0.92) continue; // grey, black, white: no say
    let w = s * s * (1 - Math.abs(l - 0.5) * 1.4);
    // Brown and olive: a warm hue that is dark or dull. Kept quiet, not silent.
    if (h >= 18 && h <= 75 && (l < 0.42 || s < 0.5)) w *= 0.12;
    if (w <= 0) continue;
    const b = Math.floor(h / 10) % 36;
    bins[b] += w; hx[b] += Math.cos((h * Math.PI) / 180) * w; hy[b] += Math.sin((h * Math.PI) / 180) * w;
    total += w;
  }
  if (total < 0.5) return { h: Math.round(fallbackHue) % 360, s: 62, l: 46 };
  // The loudest bin with its neighbours, so a hue on a bin's edge is not split in two.
  let best = 0, bestW = -1;
  for (let b = 0; b < 36; b++) { const w = bins[(b + 35) % 36] * 0.5 + bins[b] + bins[(b + 1) % 36] * 0.5; if (w > bestW) { bestW = w; best = b; } }
  let x = 0, y = 0;
  for (const b of [(best + 35) % 36, best, (best + 1) % 36]) { x += hx[b]; y += hy[b]; }
  let h = Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);
  // A card that would still read as brown is pushed to amber, which is warm and clean.
  if (h >= 20 && h <= 45) h = 36;
  if (h > 45 && h <= 70) h = 48;
  return { h, s: 72, l: h >= 40 && h <= 70 ? 50 : 46 };
}
function rgbHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

/* ── Min topp 10 ───────────────────────────────────────────────────── */

export const TOP_MAX = 10;
/**
 * R on a record: not on her list yet → in at the bottom (refused when ten are there already);
 * on it → one place up, so pressing R again and again climbs it to number 1.
 */
export function rankUp(list: readonly string[], uri: string): { list: string[]; full: boolean } {
  const i = list.indexOf(uri);
  if (i < 0) return list.length >= TOP_MAX ? { list: [...list], full: true } : { list: [...list, uri], full: false };
  return { list: rankMove(list, uri, -1), full: false };
}
/** Shift+← / Shift+→ (or a drag): `by` places, -1 is towards number 1. */
export function rankMove(list: readonly string[], uri: string, by: number): string[] {
  const i = list.indexOf(uri);
  if (i < 0) return [...list];
  const to = Math.max(0, Math.min(list.length - 1, i + by));
  const out = list.filter((u) => u !== uri);
  out.splice(to, 0, uri);
  return out;
}
/** Out of the list, and back where it was (Z). */
export const rankOut = (list: readonly string[], uri: string): string[] => list.filter((u) => u !== uri);
export function rankBack(list: readonly string[], uri: string, place: number): string[] {
  const out = rankOut(list, uri);
  out.splice(Math.max(0, Math.min(out.length, place)), 0, uri);
  return out.slice(0, TOP_MAX);
}
/** Only what hangs on her wall, in her order. */
export const rankOnWall = (list: readonly string[], wall: readonly WallAlbum[]): string[] => list.filter((u) => wall.some((a) => a.uri === u));

/**
 * A key in the shop that is both a tap and a hold. Enter: a tap plays (as everywhere on her
 * wall), a hold takes the record home. The ring shows only once a press is clearly a hold.
 */
export const HOLD_MS = 800;
export const TAP_MS = 220;
export const holdProgress = (ms: number): number => Math.max(0, Math.min(1, (ms - TAP_MS) / (HOLD_MS - TAP_MS)));

// ── the starter pack (forste.ts, 0.9.25) ─────────────────────────────
/**
 * Enter (or a tap) on a record in the pack: chosen if it was not and there is room, unchosen if
 * it was. null: all `max` are chosen already, and this one is not one of them (a gentle no).
 */
export function pickToggle(chosen: readonly string[], uri: string, max: number): string[] | null {
  if (chosen.includes(uri)) return chosen.filter((u) => u !== uri);
  if (chosen.length >= max) return null;
  return [...chosen, uri];
}

/**
 * An arrow in the pack's grid of `n` sleeves, `cols` wide: the sleeve it lands on, the same
 * one at an edge, or null for down from the last row (to the buttons under the grid).
 */
export function starterGridMove(at: number, n: number, cols: number, dir: "left" | "right" | "up" | "down"): number | null {
  const c = Math.max(1, cols);
  if (dir === "left") return at % c === 0 ? at : at - 1;
  if (dir === "right") return at % c === c - 1 || at + 1 >= n ? at : at + 1;
  if (dir === "up") return at - c >= 0 ? at - c : at;
  if (at + c < n) return at + c;
  // A short last row: down from above it lands on its last sleeve.
  return Math.floor(at / c) < Math.floor((n - 1) / c) ? n - 1 : null;
}

/**
 * A poller's tick that is skipped while the last one is still waiting. Without it a server that
 * takes the request and says nothing gets a new one every tick, and her taps queue behind them.
 */
export function oneAtATime(run: () => Promise<unknown>): () => Promise<void> {
  let waiting = false;
  return async () => {
    if (waiting) return;
    waiting = true;
    try { await run(); } finally { waiting = false; }
  };
}
