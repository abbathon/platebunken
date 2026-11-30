/**
 * Veggen's side of the server. Its own small module rather than the crate's store.ts and
 * speaker.ts, so the two pages share no chunk and the crate's bundle is exactly what it was.
 *
 * Nothing here throws. A failed call is an empty answer or a quiet `false`: the device never
 * shows her an error (PRODUCT.md principle 4 holds on her wall too), and the parent reads the
 * server's log.
 */

export interface Cover { sm: string; lg: string }

export interface WallTrack { n: number; title: string; uri: string | null }

export interface WallAlbum {
  uri: string;
  artist: string;
  title: string;
  year: number | null;
  cover: Cover | null;
  /** The number line, for the album's own page. Search results have none yet. */
  tracks?: WallTrack[];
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
}

export interface Shelves { radio: ListenItem[]; podcast: ListenItem[]; audiobook: ListenItem[] }

export interface NowPlaying {
  state: "playing" | "paused" | "idle";
  uri: string | null;
  title: string;
  sub: string;
  track: number | null;
  elapsed: number;
  duration: number | null;
  cover: Cover | null;
}

export interface Profile { id: string; gate: string; text: boolean; search: boolean; label?: string }

async function get<T>(path: string, fallback: T): Promise<T> {
  try {
    const r = await fetch(path, { cache: "no-store" });
    return r.ok ? ((await r.json()) as T) : fallback;
  } catch {
    return fallback;
  }
}

async function post(path: string, body: Record<string, unknown> = {}): Promise<boolean> {
  try {
    const r = await fetch(path, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    });
    if (!r.ok) console.warn(`[veggen] ${path}: ${r.status}`);
    return r.ok;
  } catch (e) {
    console.warn(`[veggen] ${path}: ${(e as Error).message}`);
    return false;
  }
}

export const profile = () => get<Profile | null>("/api/profile", null);

/** Her wall: the store's crate for her profile, which is what she pinned. null = unreachable. */
export async function wall(): Promise<WallAlbum[] | null> {
  const c = await get<{ slots?: { album: WallAlbum }[] } | null>("/api/crate", null);
  return c ? (c.slots ?? []).map((s) => s.album) : null;
}

export const shelves = () =>
  get<Shelves>("/api/listen-shelves", { radio: [], podcast: [], audiobook: [] });

export async function search(q: string, signal?: AbortSignal): Promise<SearchAlbum[]> {
  try {
    const r = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { cache: "no-store", signal });
    return r.ok ? ((await r.json()).results ?? []) : [];
  } catch {
    return [];
  }
}

export const IDLE: NowPlaying = { state: "idle", uri: null, title: "", sub: "", track: null, elapsed: 0, duration: null, cover: null };
export const nowPlaying = () => get<NowPlaying>("/api/speaker/now", IDLE);

export const speakerConfig = () =>
  get<{ configured: boolean; ceiling: number; start: number } | null>("/api/speaker/config", null);

export const VOLUME_STEPS = 7;
export const play = (uri: string, step: number, from?: WallTrack) => post("/api/speaker/play", {
  uri, step, steps: VOLUME_STEPS,
  ...(from ? (from.uri ? { startUri: from.uri } : { startIndex: from.n - 1 }) : {}),
});
export const previous = () => post("/api/speaker/previous");
export const playPause = () => post("/api/speaker/playpause");
export const next = () => post("/api/speaker/next");
export const volume = (step: number) => post("/api/speaker/volume", { step, steps: VOLUME_STEPS });
export const pin = (uri: string) => post("/api/pin", { uri });
/** An album she played, for the parent's weekly digest. Not sent for radio, podcasts or books. */
export const played = (uri: string) => post("/api/played", { uri, track: 1 });
