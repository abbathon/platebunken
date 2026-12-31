/**
 * Veggen's side of the server. Its own small module rather than the crate's store.ts and
 * speaker.ts, so the two pages share no chunk and the crate's bundle is exactly what it was.
 *
 * Nothing here throws. A failed call is an empty answer or a quiet `false`: the device never
 * shows her an error (PRODUCT.md principle 4 holds on her wall too), and the parent reads the
 * server's log.
 *
 * No request waits for ever either (as speaker.ts and store.ts on his page). A server that takes
 * the request and says nothing would otherwise hold one of Chromium's six connections to it per
 * request, until every tap of hers waits behind them. A timeout is a failed call like any other.
 */

import type { Sang } from "./horLandet.ts";
import type { Vårt } from "./norge/norgeSteder.ts";
import type { RoomNow } from "../room.ts";

/** A read, or a write the server does at once. */
const ASK_MS = 8_000;
/** A read that asks Music Assistant, which gives a command up to 15 s (ma/client.ts). */
const LOOKUP_MS = 20_000;
/**
 * A speaker command, which the server may hold behind a hung Music Assistant for up to 60 s (as
 * speaker.ts's COMMAND_MS), and a recorded song's sound.
 */
const COMMAND_MS = 75_000;
const giveUp = (ms = ASK_MS) => AbortSignal.timeout(ms);

export interface Cover { sm: string; lg: string }

export interface WallTrack {
  n: number; title: string; uri: string | null;
  /** Her heart on this song (the crate's manual favourite, store/crate.ts). */
  favouriteManual?: boolean;
}

export interface WallAlbum {
  uri: string;
  artist: string;
  title: string;
  year: number | null;
  cover: Cover | null;
  /** The number line, for the album's own page. Search results have none yet (albumTracks). */
  tracks?: WallTrack[];
  /** Singel, EP, LP or Samling (server/albumKind.ts); null or absent: no label. */
  kind?: RecordKind | null;
}

export type RecordKind = "single" | "ep" | "lp" | "samling";

/**
 * A record's songs for its page, when it is not on her wall (server/albumTracks.ts). null:
 * not one she was shown, or MA could not say: the page shows no list, and no error.
 */
export async function albumTracks(uri: string): Promise<{ tracks: WallTrack[] | null; kind: RecordKind | null } | null> {
  return get<{ tracks: WallTrack[] | null; kind: RecordKind | null } | null>(`/api/album-tracks?uri=${encodeURIComponent(uri)}`, null, LOOKUP_MS);
}

export interface SearchAlbum extends WallAlbum { pinned: boolean }

export type ShelfKind = "radio" | "podcast" | "audiobook";

export interface ListenItem {
  uri: string;
  kind: ShelfKind;
  title: string;
  sub: string;
  episode: string | null;
  position: number;
  duration: number | null;
  cover: Cover | null;
  /** NRK's own picture and the station's short name, for an NRK station (server/nrkArt.ts). */
  brand?: Brand;
}

/** A station's brand picture, served from our own origin, and the name the tile says over it. */
export interface Brand {
  art: string;
  name: string;
  region?: string;
  /** Where the picture's shapes sit, as CSS object-position, when not its middle. */
  focus?: string;
}

export interface Shelves { radio: ListenItem[]; podcast: ListenItem[]; audiobook: ListenItem[] }

export interface NowPlaying {
  /** The speaker's own level and her room's ceiling (MA's 0-100). null or absent: not known. */
  volume?: number | null;
  ceiling?: number;
  state: "playing" | "paused" | "idle";
  uri: string | null;
  title: string;
  sub: string;
  track: number | null;
  elapsed: number;
  duration: number | null;
  cover: Cover | null;
  /** A podcast episode or an audiobook: she may step ten seconds in it (server/nowPlaying.ts). */
  seek?: boolean;
  /** An NRK station's own picture (server/nrkArt.ts), in place of MA's favicon. */
  brand?: Brand;
  /** The song's own uri, when `uri` is its record's. */
  song?: string;
  /** The record the song is from, for hanging it on her wall. */
  album?: { title: string; artist: string };
  /** The record is one she may hang up herself (the server's own rule for /api/pin). */
  mayHang?: true;
}

/** Her school plan: what a parent uploaded and what Home Assistant sent, laid together (store/skoleplan.ts); null when there is neither. */
export interface PlanLesson { start: string; end: string; title: string; parts: string[]; pause: boolean }
export interface PlanDay {
  date: string; week: number; lessons: PlanLesson[]; ends: string | null;
  /** "timetable": the school's app, less exact than its week plan. Absent: from the uploaded PDF. */
  source?: "plan" | "timetable";
  /** Only when the week plan says so; absent is "not known". */
  gym?: boolean; trip?: boolean;
  /** No school that day, in the plan's word: "Plandag". */
  off?: string;
}
export interface PlanHomework { week: number; due: string | null; weekly: boolean; text: string; optional: string | null }
export interface PlanEvent { date: string; time: string | null; title: string }
export interface Ukeplan {
  weeks: number[]; days: PlanDay[]; homework: PlanHomework[]; reading: string[];
  topics: { subject: string; text: string }[]; goals: { subject: string; text: string }[];
  messages: string[]; events: PlanEvent[]; updatedAt: string;
}
export const ukeplan = () => get<Ukeplan | null>("/api/ukeplan", null);

/** What her games are drawn and made from (store/practice.ts, practiceState), and the week a parent has confirmed (store/ukas.ts). */
export interface Practice {
  /** "game:level" → 1..3. */
  stars: Record<string, number>;
  /** At two stars: the day she had nine of ten there. */
  nine: Record<string, string>;
  /** The level that fits her, per game her rounds say something about. */
  fits: Record<string, number>;
  /** What she missed another day, per "game:level", the longest ago first. */
  again: Record<string, { seed: number; i: number; key: string }[]>;
  /** With what a parent has put beside it (store/hylle.ts): articles to read, games that go with the week, and what the words mean. */
  ukas: { week: number; tables: number[]; words: string[]; articles?: { id: string; tittel: string; tekst: string[]; av: string[] }[]; games?: string[]; meanings?: Record<string, string> } | null;
  /** The new games a parent has turned on (store/newGames.ts). */
  on: string[];
}
export const NO_PRACTICE: Practice = { stars: {}, nine: {}, fits: {}, again: {}, ukas: null, on: [] };
/** A finished round, as the server takes it (store/practice.ts, Round). */
export interface SpillRound {
  game: string; subject: string; level: number; right: number; asked: number; seconds: number; top: boolean;
  missed: { seed: number; i: number; key: string; text: string }[]; known: string[];
}

/** Her games. null = unreachable. */
export const spill = () => get<Partial<Practice> | null>("/api/spill", null);

/**
 * A round is kept here until the server has it: a star she earned while the server was away is
 * still a star. Each has its own number, so one sent twice is kept once, and says how long ago it
 * was, so a late one counts on its own day. One the server will not take is let go.
 */
const UNSENT = "veggen.spill.unsent";
/** A holiday's rounds. */
const UNSENT_MAX = 500;
type Unsent = SpillRound & { id: string; ended: number };
const unsent = (): Unsent[] => { try { const v = JSON.parse(localStorage.getItem(UNSENT) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
const keepUnsent = (xs: Unsent[]) => { try { localStorage.setItem(UNSENT, JSON.stringify(xs.slice(-UNSENT_MAX))); } catch { /* storage blocked: sent at once or not at all */ } };

let sending: Promise<Partial<Practice> | null> = Promise.resolve(null);
/** Sends what waits, one after the other. Her practice after the last of them; null when nothing was sent. */
export function sendRounds(now?: Unsent): Promise<Partial<Practice> | null> {
  if (now) keepUnsent([...unsent(), now]);
  return (sending = sending.then(async () => {
    let last: Partial<Practice> | null = null;
    const waiting = unsent();
    // With the storage blocked the round of this moment is still sent, once.
    for (const r of now && !waiting.some((x) => x.id === now.id) && !sentIds.has(now.id) ? [...waiting, now] : waiting) {
      try {
        const { ended, ...round } = r;
        const res = await fetch("/api/spill/round", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...round, ago: Math.max(0, Math.round((Date.now() - ended) / 1000)) }), signal: giveUp() });
        const said = await res.json().catch(() => null);
        if (res.ok) last = said;
        else if (res.status !== 400 && res.status !== 409) return last;
        sentIds.add(r.id);
        keepUnsent(unsent().filter((x) => x.id !== r.id));
      } catch { return last; }
    }
    return last;
  }));
}
const sentIds = new Set<string>();
export const roundsWait = (): boolean => unsent().length > 0;
export const roundsWaiting = (): number => unsent().length;
export const spillRound = (r: SpillRound): Promise<Partial<Practice> | null> =>
  sendRounds({ ...r, id: `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`, ended: Date.now() });

/** The minutes of a round she left, for the parent. Lost if the server is away. */
export async function spillLeft(r: { game: string; subject: string; level: number; seconds: number }): Promise<void> {
  try { await (await fetch("/api/spill/left", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(r), signal: giveUp() })).text(); } catch { /* minutes only */ }
}

/** Her weather from Home Assistant's met.no entity (server/weather.ts); null when there is none. */
export type WeatherKind = "sol" | "natt" | "delvis" | "sky" | "tåke" | "regn" | "sludd" | "snø" | "torden" | "vind";
export interface Weather {
  kind: WeatherKind; word: string; temp: number | null; high: number | null; low: number | null;
  precip: number | null; wind: number | null; later: { kind: WeatherKind; word: string } | null;
}
export const weather = () => get<Weather | null>("/api/weather", null);

/** "Hva spilte jeg?" (store/history.ts): her listening, newest first. */
export interface HistoryItem {
  album: string; artist: string; albumTitle: string; cover: Cover | null;
  n: number | null; title: string; uri: string | null; at: string;
}
/** A record she keeps coming back to that is not on her wall (server store/history.ts, 0.9.43). */
export interface OftenItem { uri: string; title: string; artist: string; cover: Cover | null; days: number }
/** null = unreachable: the caller keeps what it had. */
export const playedOften = async () => (await get<{ items: OftenItem[] } | null>("/api/played-often", null))?.items ?? null;
/** Where a record hung from "Spilt ofte" was found, for its story. */
export const FROM_OFTEN = "Spilt ofte";

/** null = unreachable, which is not "nothing played": the caller keeps what it had. */
export const history = async () => (await get<{ items: HistoryItem[] } | null>("/api/history", null))?.items ?? null;

/** The words to what plays now (server/lyrics.ts); t is seconds into the song, null for plain lyrics. */
export interface Lyrics { uri: string; synced: boolean; lines: { t: number | null; text: string }[] }
export const lyrics = () => get<Lyrics | null>("/api/lyrics", null);

/* ── Synge, her karaoke (server/synge.ts). ── */
/** Whether a parent has it on, and its three games: off is the server's own no, null is no answer (keep what she has). */
export async function synge(): Promise<{ on: boolean; lamps: boolean; tones: boolean; refreng: boolean } | null> {
  try {
    const r = await fetch("/api/synge", { signal: giveUp() });
    if (r.ok) { const o = (await r.json()) as { lamps?: boolean; tones?: boolean; refreng?: boolean }; return { on: true, lamps: o.lamps === true, tones: o.tones === true, refreng: o.refreng === true }; }
    return r.status === 404 || r.status === 403 ? { on: false, lamps: false, tones: false, refreng: false } : null;
  } catch { return null; }
}
/** Synthen, her instrument room (server/synthen.ts): the same question, the same three answers. */
export async function synthen(): Promise<boolean | null> {
  try {
    const r = await fetch("/api/synthen", { signal: giveUp() });
    return r.ok ? true : r.status === 404 || r.status === 403 ? false : null;
  } catch { return null; }
}
export const syngeNow = async () => (await get<{ now: { playing: boolean; elapsed: number } | null } | null>("/api/synge/now", null))?.now ?? null;
export async function syngeRestart(): Promise<boolean> {
  try { const r = await fetch("/api/synge/restart", { method: "POST", signal: giveUp(COMMAND_MS) }); return r.ok && ((await r.json()) as { ok: boolean }).ok; } catch { return false; }
}
export interface SyngeSong { id: string; meta: Record<string, unknown> }
export const syngeSongs = async () => (await get<{ songs: SyngeSong[] } | null>("/api/synge/songs", null))?.songs ?? null;
export async function syngeKeep(pcm: Uint8Array<ArrayBuffer>, rate: number, meta: Record<string, unknown>): Promise<SyngeSong | null> {
  try {
    const r = await fetch(`/api/synge/songs?${new URLSearchParams({ rate: String(rate), meta: JSON.stringify(meta) })}`, { method: "POST", headers: { "content-type": "application/octet-stream" }, body: pcm, signal: giveUp(COMMAND_MS) });
    return r.ok ? ((await r.json()) as { song: SyngeSong }).song : null;
  } catch { return null; }
}
export async function syngeSong(id: string): Promise<{ pcm: ArrayBuffer; rate: number } | null> {
  try {
    const r = await fetch(`/api/synge/songs/${encodeURIComponent(id)}.pcm`, { signal: giveUp(COMMAND_MS) });
    return r.ok ? { pcm: await r.arrayBuffer(), rate: Number(r.headers.get("x-rate")) || 24_000 } : null;
  } catch { return null; }
}

/* ── her chat (server chatRoutes.ts). In note mode (chat off) only Pappa's messages come. ── */
export interface ChatContact { id: string; label: string; colour: string }
export interface ChatPreset { id: number; contactId: string | null; group: "be" | "praktisk" | "musikk"; text: string; request: boolean; music: boolean }
export interface ChatRecent { text: string; starred: boolean }
/** No delivery, no "seen": she is never shown whether an adult read it. */
export interface ChatMessage { id: number; contactId: string; mine: boolean; text: string; at: string; heard: boolean }
export interface Chat { chat: boolean; contacts: ChatContact[]; presets: ChatPreset[]; recents: ChatRecent[]; latest: number; newest: ChatMessage | null }
export const chat = () => get<Chat | null>("/api/chat", null);
export const chatSince = (after: number) => get<{ chat: boolean; latest: number; messages: ChatMessage[] } | null>(`/api/chat/since?after=${after}`, null);
export const chatThread = async (contact: string) =>
  (await get<{ messages: ChatMessage[] } | null>(`/api/chat/thread?contact=${encodeURIComponent(contact)}`, null))?.messages ?? null;
export const chatHeard = (contactId: string, upTo: number) => post("/api/chat/heard", { contactId, upTo });
export const chatStar = (text: string, on: boolean) => post("/api/chat/star", { text, on });
/** Her message, or null when it did not go (the page keeps her words in the field). */
export async function chatSend(b: { contactId: string; presetId?: number; text?: string; playing?: { artist: string; title: string } | null }): Promise<{ message: ChatMessage; request: boolean } | null> {
  try {
    const r = await fetch("/api/chat/send", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b), signal: giveUp() });
    if (!r.ok) return null;
    const out = await r.json() as { ok?: boolean; message?: ChatMessage; request?: boolean };
    return out.ok && out.message ? { message: out.message, request: !!out.request } : null;
  } catch { return null; }
}


/** Her alarm (server/alarmRunner.ts). The time, on/off and days are the parent's; `choice` is hers. */
export type AlarmWake = "lyd" | "lys" | "begge";
export type AlarmPhase = "av" | "venter" | "lyser" | "ringer" | "slumrer";
export interface Alarm {
  enabled: boolean; time: string; days: string;
  phase: AlarmPhase; nextRing: number | null; lightFullAt: number | null; chimedAt: number | null;
  choice: { wake: AlarmWake; source: string | null };
}
export const alarm = () => get<Alarm | null>("/api/alarm", null);
export async function alarmChoice(patch: { wake?: AlarmWake; source?: string | null }): Promise<boolean> {
  try {
    const r = await fetch("/api/alarm/choice", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(patch), signal: giveUp() });
    return r.ok;
  } catch { return false; }
}
export const alarmPress = (button: "snooze" | "stop") => post(`/api/alarm/${button}`);

export interface Profile { id: string; gate: string; text: boolean; search: boolean; label?: string }

async function get<T>(path: string, fallback: T, ms = ASK_MS): Promise<T> {
  try {
    const r = await fetch(path, { cache: "no-store", signal: giveUp(ms) });
    return r.ok ? ((await r.json()) as T) : fallback;
  } catch {
    return fallback;
  }
}

async function post(path: string, body: Record<string, unknown> = {}, ms = ASK_MS): Promise<boolean> {
  try {
    const r = await fetch(path, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: giveUp(ms),
    });
    if (!r.ok) console.warn(`[veggen] ${path}: ${r.status}`);
    return r.ok;
  } catch (e) {
    console.warn(`[veggen] ${path}: ${(e as Error).message}`);
    return false;
  }
}

export const profile = () => get<Profile | null>("/api/profile", null);

/** The theme the parent set for her wall in /admin, or null. Her own pick still wins (temaFor). */
export const parentTema = async (): Promise<string | null> =>
  (await get<{ theme?: unknown } | null>("/api/settings", null))?.theme as string ?? null;

/** Her wall: the store's crate for her profile, which is what she pinned. null = unreachable. */
export async function wall(): Promise<WallAlbum[] | null> {
  const c = await get<{ slots?: { album: WallAlbum }[] } | null>("/api/crate", null);
  return c ? (c.slots ?? []).map((s) => s.album) : null;
}

/** Her stations and stories. null = unreachable, which is not the same as none: the caller keeps what it had. */
export const shelves = () => get<Shelves | null>("/api/listen-shelves", null);

/** A song in her search: Enter plays its album from this song. */
export interface SearchTrack { uri: string; title: string; artist: string; n: number | null; album: SearchAlbum }
export interface SearchArtist { uri: string; name: string; cover: Cover | null }
export interface SearchAnswer { albums: SearchAlbum[]; tracks: SearchTrack[]; artists: SearchArtist[] }

/** Her search: albums, songs and artists, already through the gate (server/openSearch.ts). */
export async function search(q: string, signal?: AbortSignal): Promise<SearchAnswer> {
  try {
    const r = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { cache: "no-store", signal: signal ? AbortSignal.any([signal, giveUp(LOOKUP_MS)]) : giveUp(LOOKUP_MS) });
    const j = r.ok ? await r.json() : null;
    return { albums: j?.results ?? [], tracks: j?.tracks ?? [], artists: j?.artists ?? [] };
  } catch {
    return { albums: [], tracks: [], artists: [] };
  }
}

/** The albums of an artist her search showed. Empty for anything else. */
export async function artistAlbums(uri: string): Promise<SearchAlbum[]> {
  try {
    const r = await fetch(`/api/search/artist?uri=${encodeURIComponent(uri)}`, { cache: "no-store", signal: giveUp(LOOKUP_MS) });
    return r.ok ? ((await r.json()).results ?? []) : [];
  } catch {
    return [];
  }
}

/**
 * "Topplista · Pop" (server/chart.ts): a ranked list, already through the gate. An entry is an
 * album, or a song (`track`) whose album Enter plays from that song.
 */
export interface ChartItem {
  place: number;
  album: SearchAlbum;
  track: { uri: string; title: string; artist: string; n: number | null } | null;
}
/** null = unreachable, which is not "no list": the caller keeps what it had. */
export const chart = async () => (await get<{ items?: ChartItem[] } | null>("/api/chart", null, LOOKUP_MS))?.items ?? null;

/**
 * "Spillelister" (server/playlists.ts): a row per playlist a parent chose, named by Music
 * Assistant, its albums already through the gate. A row with no albums is not drawn.
 */
export interface PlaylistRow { uri: string; name: string; items: SearchAlbum[]; group?: string | null }
/** null = unreachable, which is not "no playlists": the caller keeps what it had. */
export const playlists = async () => (await get<{ rows?: PlaylistRow[] } | null>("/api/playlists", null, LOOKUP_MS))?.rows ?? null;

/**
 * Verden rundt (server/world.ts): per country, its records this week through her gate, the
 * first ten in chart order. Only countries with ten or more come. [] when a parent has not
 * turned it on (404); null = unreachable: the caller keeps what it had.
 */
/** «Hør landet» (server/horLandet.ts): the songs she may hear. Off is an empty list; null is no answer. */
export async function heardSongs(): Promise<Sang[] | null> {
  try {
    const r = await fetch("/api/horlandet", { cache: "no-store", signal: giveUp(LOOKUP_MS) });
    const j = (await r.json().catch(() => null)) as { songs?: unknown } | null;
    if (r.status === 404) return [];
    return r.ok && Array.isArray(j?.songs) ? (j.songs as Sang[]) : null;
  } catch { return null; }
}
export async function world(): Promise<{ cc: string; records: number; albums: SearchAlbum[] }[] | null> {
  try {
    const r = await fetch("/api/world", { cache: "no-store", signal: giveUp(LOOKUP_MS) });
    if (r.status === 404) return [];
    if (!r.ok) return null;
    const j = (await r.json()) as { countries?: unknown };
    return Array.isArray(j.countries) ? j.countries : null;
  } catch {
    return null;
  }
}

/** Her passport on the globe (store/pass.ts): the day she first looked at a country, and first found it in «Finn landet». */
export type Stamps = Record<string, { seen: string; found?: string }>;
type NewStamp = { id: string; found?: boolean; at: number };
/** Stamps the server has not got yet, as her rounds are kept (sendRounds above). Sending one twice changes nothing. */
const UNSENT_STAMPS = "veggen.kloden.unsent";
const unsentStamps = (): NewStamp[] => { try { const v = JSON.parse(localStorage.getItem(UNSENT_STAMPS) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
const keepStamps = (xs: NewStamp[]) => { try { localStorage.setItem(UNSENT_STAMPS, JSON.stringify(xs.slice(-300))); } catch { /* storage blocked: sent at once or not at all */ } };
/** Her stamps, with what waited and what is new handed in first. "off": a parent has not turned the countries on. null = unreachable. */
export async function stamps(more: readonly NewStamp[] = []): Promise<Stamps | "off" | null> {
  const mine = [...unsentStamps(), ...more];
  if (more.length) keepStamps(mine);
  try {
    const r = await fetch("/api/kloden", mine.length
      ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ stamps: mine.map((m) => ({ id: m.id, found: m.found, ago: Math.max(0, Math.round((Date.now() - m.at) / 1000)) })) }), signal: giveUp() }
      : { cache: "no-store", signal: giveUp() });
    const j = (await r.json().catch(() => null)) as { stamps?: Stamps } | null;
    if (r.status === 404) return "off";
    if (!r.ok || !j?.stamps) return null;
    if (mine.length) keepStamps(unsentStamps().filter((u) => !mine.some((m) => m.id === u.id && m.found === u.found && m.at === u.at)));
    return j.stamps;
  } catch { return null; }
}

/**
 * "Mer fra <artist>" on a record's page: that record's artist, and their albums through the
 * gate. artist null: there is nobody to show (not a record she may see, or a blocked artist).
 */
export async function albumArtist(albumUri: string): Promise<{ artist: { uri: string; name: string } | null; albums: SearchAlbum[] }> {
  try {
    const r = await fetch(`/api/search/artist?album=${encodeURIComponent(albumUri)}`, { cache: "no-store", signal: giveUp(LOOKUP_MS) });
    const j = r.ok ? await r.json() : null;
    return { artist: j?.artist?.uri && j.artist.name ? j.artist : null, albums: Array.isArray(j?.results) ? j.results : [] };
  } catch {
    return { artist: null, albums: [] };
  }
}

export const IDLE: NowPlaying = { state: "idle", uri: null, title: "", sub: "", track: null, elapsed: 0, duration: null, cover: null };
/** What plays. null = no answer, which is not "idle": the caller keeps the last one (logic.ts, nowAfterPoll). */
export const nowPlaying = () => get<NowPlaying | null>("/api/speaker/now", null);

export const speakerConfig = () =>
  get<{ configured: boolean; ceiling: number; start: number } | null>("/api/speaker/config", null);

/** The sleep timer (server/sleepRunner.ts): where the moon is, and whether the wall sleeps. */
export interface Sleep { on: boolean; mode: "record" | "time" | null; progress: number; fading: boolean; asleep: boolean }
/** null = no answer: the caller keeps what it had. */
export const sleep = () => get<Sleep | null>("/api/speaker/sleep", null);
export async function sleepSet(on: boolean): Promise<Sleep | null> {
  try {
    const r = await fetch("/api/speaker/sleep", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ on }), signal: giveUp(COMMAND_MS) });
    return r.ok ? ((await r.json()) as Sleep) : null;
  } catch { return null; }
}

export const VOLUME_STEPS = 7;
export const play = (uri: string, step: number, from?: WallTrack) => post("/api/speaker/play", {
  uri, step, steps: VOLUME_STEPS,
  ...(from ? (from.uri ? { startUri: from.uri } : { startIndex: from.n - 1 }) : {}),
}, COMMAND_MS);
export const previous = () => post("/api/speaker/previous", {}, COMMAND_MS);
export const playPause = () => post("/api/speaker/playpause", {}, COMMAND_MS);
export const next = () => post("/api/speaker/next", {}, COMMAND_MS);
/** Ten seconds back (-10) or forward (10) in a story. The server refuses anything else. */
export const seek = (by: -10 | 10) => post("/api/speaker/seek", { by }, COMMAND_MS);
export const volume = (step: number) => post("/api/speaker/volume", { step, steps: VOLUME_STEPS }, COMMAND_MS);
/**
 * Hang a record on her wall. `from` is where she found it (a crate's name, or FROM_SEARCH), at
 * most 40 characters; the server keeps it as the record's story (server store/found.ts).
 */
export const pin = (uri: string, from?: string) => post("/api/pin", from ? { uri, from: from.slice(0, 40) } : { uri });
export const FROM_SEARCH = "søk";

/** Where and when each record on her wall was found. `known` false: from before there were stories. */
export interface Found { at: string; from: string | null; known: boolean }
/** null = unreachable: the caller keeps what it had. */
/** The family's own places on the map of Norway (server/places.ts). null: not reached, or the map is off. */
export const places = async () => (await get<{ places?: Vårt[] } | null>("/api/steder", null))?.places ?? null;
export const found = async () => (await get<{ items?: Record<string, Found> } | null>("/api/found", null))?.items ?? null;

/** Samlekort (server/cards.ts): an artist on her wall, and the set to collect. */
export interface CardAlbum extends SearchAlbum { owned: boolean }
export interface Card { nr: number; artist: string; at: string; owned: string[]; set: CardAlbum[]; extras?: CardAlbum[]; total: number | null; have: number; full: boolean }
/** null = unreachable. `pending`: sets the server is still finding; ask again in a while. */
export const cards = () => get<{ cards: Card[]; pending: number } | null>("/api/cards", null, LOOKUP_MS);

/** "Min topp 10": her own chart, place 1 first. null = unreachable. */
export const top10 = async () => (await get<{ uris?: string[] } | null>("/api/top10", null))?.uris ?? null;
export async function setTop10(uris: string[]): Promise<string[] | null> {
  try {
    const r = await fetch("/api/top10", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ uris }), signal: giveUp() });
    const j = (await r.json().catch(() => null)) as { uris?: string[] } | null;
    return Array.isArray(j?.uris) ? j!.uris! : null;
  } catch { return null; }
}
/** Take a record down from her wall. Pinning it again hangs it back where it was, hearts and all. */
export const unpin = (uri: string) => post("/api/unpin", { uri });
/**
 * Send a record to her brother's review queue, where a parent decides. "cap": she has sent
 * three today. "has": it is on his crate already. "no": refused or unreachable, said to nobody.
 */
export async function sendToBrother(uri: string): Promise<"ok" | "cap" | "has" | "no"> {
  try {
    const r = await fetch("/api/send-to-brother", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ uri }), signal: giveUp() });
    const j = (await r.json().catch(() => null)) as { ok?: boolean; reason?: string } | null;
    return j?.ok ? "ok" : j?.reason === "cap" ? "cap" : j?.reason === "has" ? "has" : "no";
  } catch { return "no"; }
}
/** Her own shelves under the wall (server store/wallShelves.ts). Every answer is all of them. */
export interface OwnShelf { id: number; name: string; albums: string[] }
export interface OwnShelves { shelves: OwnShelf[]; max: number; ok?: boolean; reason?: string; id?: number }
export const ownShelves = () => get<OwnShelves | null>("/api/wall-shelves", null);
/** null = unreachable. A refusal still carries the shelves, with ok false and maybe a reason ("name", "full"). */
async function shelfPost(path: string, body: Record<string, unknown>): Promise<OwnShelves | null> {
  try {
    const r = await fetch(`/api/wall-shelves${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: giveUp() });
    const j = (await r.json().catch(() => null)) as OwnShelves | null;
    return j && Array.isArray(j.shelves) ? j : null;
  } catch { return null; }
}
export const shelfCreate = (name: string) => shelfPost("", { name });
export const shelfRename = (id: number, name: string) => shelfPost("/rename", { id, name });
export const shelfRemove = (id: number) => shelfPost("/remove", { id });
export const shelfPlace = (uri: string, shelf: number | null) => shelfPost("/place", { uri, shelf });

/** Her own lists of songs (server store/songLists.ts). Every answer is all of them. */
export interface SongRef { album: string; n: number }
export interface SongList { id: number; name: string; songs: (SongRef & { title: string; artist: string })[] }
export interface SongLists { lists: SongList[]; max: number; maxSongs: number; ok?: boolean; reason?: string; id?: number }
export const songLists = () => get<SongLists | null>("/api/lists", null);
/** null = unreachable. A refusal still carries the lists, with ok false and maybe a reason ("name", "full"). */
async function listPost(path: string, body: Record<string, unknown>): Promise<SongLists | null> {
  try {
    const r = await fetch(`/api/lists${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: giveUp() });
    const j = (await r.json().catch(() => null)) as SongLists | null;
    return j && Array.isArray(j.lists) ? j : null;
  } catch { return null; }
}
const ref = ({ album, n }: SongRef): SongRef => ({ album, n });
export const listCreate = (name: string, song?: SongRef) => listPost("", { name, ...(song ? { song: ref(song) } : {}) });
export const listRename = (id: number, name: string) => listPost("/rename", { id, name });
export const listRemove = (id: number) => listPost("/remove", { id });
export const listSong = (id: number, song: SongRef, on: boolean) => listPost("/song", { id, song: ref(song), on });
export const listUp = (id: number, song: SongRef) => listPost("/up", { id, song: ref(song) });
/** The whole list, or from one of its songs on. */
export const playList = (id: number, step: number, from?: SongRef) =>
  post("/api/speaker/play", { list: id, step, steps: VOLUME_STEPS, ...(from ? { from: ref(from) } : {}) }, COMMAND_MS);

export const favourite = (uri: string, track: number, on: boolean) => post("/api/favourite", { uri, track, on });
/** An album she played, for the parent's weekly digest. Not sent for radio, podcasts or books. */
export const played = (uri: string) => post("/api/played", { uri, track: 1 });

/**
 * Her first visit to Platebutikken (0.9.25, server store/onboarding.ts): whether the shop's
 * round is still to be shown, and whether the starter pack is on offer. null = unreachable:
 * then nothing is offered (a round shown twice is worse than one not shown today).
 */
export interface Onboarding { shopSeen: boolean; starter: boolean; /** The wrapped present waits (gave.ts). */ gift?: boolean }
export const onboarding = () => get<Onboarding | null>("/api/onboarding", null);
export const shopSeen = () => post("/api/onboarding", { shop: "seen" });
export const starterLater = () => post("/api/onboarding", { starter: "later" });
export const giftOpened = () => post("/api/onboarding", { gift: "opened" });

/** The starter pack: what it shows her and how many she picks. null = unreachable. */
export interface Starter { offer: boolean; pick: number; items: SearchAlbum[] }
export const starter = () => get<Starter | null>("/api/starter", null, LOOKUP_MS);
/** Take the chosen records home: the uris the server pinned (each through /api/pin's gate), or null. */
export async function starterTake(uris: string[]): Promise<string[] | null> {
  try {
    const r = await fetch("/api/starter", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ uris }), signal: giveUp(LOOKUP_MS) });
    if (!r.ok) { console.warn(`[veggen] /api/starter: ${r.status}`); return null; }
    const b = (await r.json()) as { pinned?: unknown };
    return Array.isArray(b.pinned) ? b.pinned.filter((u): u is string => typeof u === "string") : null;
  } catch (e) {
    console.warn(`[veggen] /api/starter: ${(e as Error).message}`);
    return null;
  }
}
export const FROM_STARTER = "Startpakken";

// ── her room light (server: roomLight.ts, plan §10) ─────────────────
export interface LightView {
  /** How many lights are hers; 0 = no light on this wall. */
  lights: number;
  reachable: boolean;
  on: boolean;
  /** 0–100; 0 when off. */
  level: number;
  /** The colour they show now ("rgb(r g b)"), for the chip. */
  colour: string | null;
  colourable: boolean;
  mode: "plate" | "fest" | null;
  moods: { label: string; swatch: string }[];
  /** Lysstyring: may she change them now? */
  control: boolean;
  /** Fest tillatt. */
  fest: boolean;
  levels: number[];
  /** The drawing of her room and its lamps, when the parent has turned it on. */
  room: RoomNow | null;
}

export type LightPress =
  | { do: "lamp"; k: string; on: boolean }
  | { do: "on" | "off" | "brighter" | "darker" | "fest" }
  | { do: "mood"; i: number }
  | { do: "colour"; rgb: [number, number, number] }
  | { do: "white"; kelvin: number }
  | { do: "plate"; rgb: [number, number, number] | null; follow?: boolean };

/** Her lights as they are now, or null when the server will not say. */
export async function light(): Promise<LightView | null> {
  try {
    const r = await fetch("/api/light", { signal: giveUp() });
    return r.ok ? ((await r.json()) as LightView) : null;
  } catch { return null; }
}

/** One press. The answer is the lights afterwards (a refusal too: they are just shown as they are). */
export async function lightPress(p: LightPress): Promise<LightView | null> {
  try {
    const r = await fetch("/api/light", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(p), signal: giveUp() });
    return r.ok ? ((await r.json()) as LightView) : null;
  } catch { return null; }
}
