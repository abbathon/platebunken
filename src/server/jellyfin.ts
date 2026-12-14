/**
 * Jellyfin, for his music videos (docs/plans/2026-12-13-music-videos.md §3, research 22).
 *
 * The server logs in as a **dedicated non-admin user** that sees only the kiosk-1 video library
 * and has the owner's playlist shared with it, with edit rights. Never an API key: a key is a
 * full administrator (research 22 §1). Written against Jellyfin 10.11.7, the household's version.
 *
 *   POST   /Users/AuthenticateByName                       { Username, Pw } → { AccessToken, User.Id }
 *   GET    /Playlists/{pl}/Items?userId=&fields=…          the list, in order; PlaylistItemId per entry
 *   POST   /Playlists/{pl}/Items?ids=a,b&userId=           add (204); the user needs CanEdit on the share
 *   DELETE /Playlists/{pl}/Items?entryIds=e1               remove entries (PlaylistItemId, not item id)
 *   GET    /Items?userId=&recursive=true&includeItemTypes=MusicVideo&fields=Path
 *   GET    /Items/{id}/Images/Primary?maxWidth=&tag=
 *   GET    /Videos/{id}/stream?static=true                 the file as it is, with Range (206)
 *
 * (Checked against jellyfin v10.11.7's PlaylistsController.cs and DtoService.cs.)
 *
 * The token goes in `Authorization: MediaBrowser Token="…"` and never in a URL, so it cannot end up
 * in a log line or a proxy's access log. A 401 means log in again, once. Errors never carry the
 * password or the token. Nothing here touches the kiosk: the server proxies (videoLibrary.ts).
 */

/** The slice of `fetch` this needs. The tests stand in for Jellyfin with real Response objects. */
export type JfFetch = (url: string, init: { method: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<Response>;

export interface JellyfinConfig {
  url: string;
  user: string;
  password: string;
  playlistId: string;
}

export interface JfItem {
  /** The item id: what /video/<id> names. */
  id: string;
  /** The playlist entry id: what removing takes. */
  entryId: string | null;
  title: string;
  artist: string;
  durationSec: number | null;
  /** Changes when the file or its metadata changes: part of a converted copy's key. */
  etag: string | null;
  imageTag: string | null;
  path: string | null;
  container: string | null;
  video: { codec: string; profile: string | null; width: number; height: number; bitDepth: number | null } | null;
  audio: { codec: string } | null;
}

export interface Jellyfin {
  playlistItems(): Promise<JfItem[]>;
  addToPlaylist(ids: readonly string[]): Promise<void>;
  removeFromPlaylist(entryIds: readonly string[]): Promise<void>;
  /** A music video whose file has this name (the folder's mount point differs between hosts). */
  findByFileName(name: string): Promise<string | null>;
  /**
   * Every music video the user sees, by file name: one read, for checking many files at once.
   * A read only: nothing here ever asks Jellyfin to scan (a library scan can freeze it, owner 2026-12-14).
   */
  filesByName?(): Promise<Map<string, string>>;
  image(id: string, tag: string | null, maxWidth?: number): Promise<Response>;
  /** The original file, Range passed on. The caller reads (or cancels) the body. */
  stream(id: string, range: string | null, signal?: AbortSignal): Promise<Response>;
  /** The static stream's URL and the header that opens it, for ffmpeg reading over HTTP. */
  streamSource(id: string): Promise<{ url: string; authorization: string }>;
}

const FIELDS = "MediaSources,Etag,Path,DateCreated";

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** One BaseItemDto as this project needs it. */
export function toItem(d: Record<string, unknown>): JfItem {
  const sources = Array.isArray(d.MediaSources) ? d.MediaSources as Record<string, unknown>[] : [];
  const src = sources[0] ?? {};
  const streams = Array.isArray(src.MediaStreams) ? src.MediaStreams as Record<string, unknown>[] : [];
  const v = streams.find((s) => s.Type === "Video");
  const a = streams.find((s) => s.Type === "Audio");
  const ticks = num(d.RunTimeTicks);
  const artists = Array.isArray(d.Artists) ? (d.Artists as unknown[]).map(str).filter(Boolean) : [];
  const tags = (d.ImageTags ?? {}) as Record<string, unknown>;
  return {
    id: str(d.Id),
    entryId: str(d.PlaylistItemId) || null,
    title: str(d.Name),
    artist: artists.join(", "),
    durationSec: ticks === null ? null : Math.round(ticks / 10_000_000),
    etag: str(d.Etag) || null,
    imageTag: str(tags.Primary) || null,
    path: str(d.Path) || str(src.Path) || null,
    container: str(src.Container) || null,
    video: v ? { codec: str(v.Codec).toLowerCase(), profile: str(v.Profile) || null, width: num(v.Width) ?? 0, height: num(v.Height) ?? 0, bitDepth: num(v.BitDepth) } : null,
    audio: a ? { codec: str(a.Codec).toLowerCase() } : null,
  };
}

export function createJellyfin(o: JellyfinConfig & { version: string; fetch?: JfFetch; timeoutMs?: number }): Jellyfin {
  const base = o.url.replace(/\/+$/, "");
  const f: JfFetch = o.fetch ?? ((url, init) => fetch(url, init));
  const timeoutMs = o.timeoutMs ?? 15_000;
  const q = (s: string) => s.replace(/["\\]/g, "");
  const clientHeader = `MediaBrowser Client="Platebunken", Device="server", DeviceId="platebunken-server", Version="${q(o.version)}"`;
  let session: { token: string; userId: string } | null = null;
  let loggingIn: Promise<{ token: string; userId: string }> | null = null;

  async function login(): Promise<{ token: string; userId: string }> {
    if (loggingIn) return loggingIn;
    loggingIn = (async () => {
      let r: Response;
      try {
        r = await f(`${base}/Users/AuthenticateByName`, {
          method: "POST",
          headers: { authorization: clientHeader, "content-type": "application/json" },
          body: JSON.stringify({ Username: o.user, Pw: o.password }),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (e) {
        throw new Error(`Jellyfin login: ${(e as Error).message}`);
      }
      if (!r.ok) throw new Error(`Jellyfin login refused: HTTP ${r.status}`);
      const out = await r.json().catch(() => ({})) as { AccessToken?: string; User?: { Id?: string } };
      if (!out.AccessToken || !out.User?.Id) throw new Error("Jellyfin login: no token in the answer");
      session = { token: out.AccessToken, userId: out.User.Id };
      return session;
    })().finally(() => { loggingIn = null; });
    return loggingIn;
  }

  /** One call with the token; on a 401, log in again and make it once more. */
  async function call(method: string, path: (userId: string) => string, extra: { headers?: Record<string, string>; signal?: AbortSignal; timeout?: boolean } = {}): Promise<Response> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const s = session ?? await login();
      const signal = extra.signal ?? (extra.timeout === false ? undefined : AbortSignal.timeout(timeoutMs));
      let r: Response;
      try {
        r = await f(base + path(s.userId), { method, headers: { authorization: `MediaBrowser Token="${s.token}"`, ...extra.headers }, signal });
      } catch (e) {
        throw new Error(`Jellyfin ${method} ${path("<me>").split("?")[0]}: ${(e as Error).message}`);
      }
      if (r.status !== 401 || attempt === 1) return r;
      await r.body?.cancel().catch(() => {});
      if (session?.token === s.token) session = null;
    }
    throw new Error("unreachable");
  }

  const ok = async (r: Response, what: string) => {
    if (!r.ok) { await r.body?.cancel().catch(() => {}); throw new Error(`Jellyfin ${what}: HTTP ${r.status}`); }
    return r;
  };
  const pl = encodeURIComponent(o.playlistId);

  return {
    async playlistItems() {
      const r = await ok(await call("GET", (me) => `/Playlists/${pl}/Items?userId=${me}&fields=${FIELDS}&enableImageTypes=Primary&imageTypeLimit=1`), "playlist");
      const out = await r.json() as { Items?: Record<string, unknown>[] };
      return (out.Items ?? []).map(toItem).filter((i) => i.id);
    },
    async addToPlaylist(ids) {
      if (!ids.length) return;
      await ok(await call("POST", (me) => `/Playlists/${pl}/Items?ids=${ids.map(encodeURIComponent).join(",")}&userId=${me}`), "add to playlist");
    },
    async removeFromPlaylist(entryIds) {
      if (!entryIds.length) return;
      await ok(await call("DELETE", () => `/Playlists/${pl}/Items?entryIds=${entryIds.map(encodeURIComponent).join(",")}`), "remove from playlist");
    },
    async findByFileName(name) {
      return (await this.filesByName!()).get(name) ?? null;
    },
    async filesByName() {
      const r = await ok(await call("GET", (me) => `/Items?userId=${me}&recursive=true&includeItemTypes=MusicVideo&fields=Path`), "items");
      const out = await r.json() as { Items?: Record<string, unknown>[] };
      const m = new Map<string, string>();
      for (const d of out.Items ?? []) {
        const name = str(d.Path).split(/[\\/]/).pop(), id = str(d.Id);
        if (name && id && !m.has(name)) m.set(name, id);
      }
      return m;
    },
    async image(id, tag, maxWidth = 480) {
      const t = tag ? `&tag=${encodeURIComponent(tag)}` : "";
      return call("GET", () => `/Items/${encodeURIComponent(id)}/Images/Primary?maxWidth=${maxWidth}&quality=85${t}`);
    },
    async stream(id, range, signal) {
      return call("GET", () => `/Videos/${encodeURIComponent(id)}/stream?static=true`, { headers: range ? { range } : {}, signal, timeout: false });
    },
    async streamSource(id) {
      const s = session ?? await login();
      return { url: `${base}/Videos/${encodeURIComponent(id)}/stream?static=true`, authorization: `MediaBrowser Token="${s.token}"` };
    },
  };
}
