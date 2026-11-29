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
