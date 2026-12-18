/**
 * The games room's source: one public collection in RomM (PROTOTYPE, branch prototype/games-room).
 *
 * RomM (https://github.com/rommapp/romm, read at tag 5.5.2) keeps the retro games and plays them in
 * the browser with EmulatorJS at `/rom/{id}/ejs`. This module only *lists* one collection's games
 * and passes their covers through; the playing is RomM's own page, framed by /games/play.
 *
 * Settings, all optional; without ROMM_URL and ROMM_TOKEN the feature is simply absent:
 *   ROMM_URL            where this server reaches RomM (http or https)
 *   ROMM_TOKEN          a RomM client token (`rmm_…`, POST /api/client-tokens) of the kids' viewer
 *                       account, scopes roms.read + collections.read. Server-side only: it is never
 *                       sent to a page, logged, or put in a URL.
 *   ROMM_PUBLIC_URL     where the kiosk's browser reaches RomM, if not ROMM_URL. Must be the same
 *                       site as Platebunken (RomM's session cookie is SameSite=Strict).
 *   ROMM_COLLECTION_ID  the collection to show. Default 1.
 *
 * What RomM 5.5.2 answers (read from its source, not guessed):
 *   GET /api/roms?collection_id=N   CustomLimitOffsetPage[SimpleRomSchema]: { items, total, limit, offset }.
 *                                   limit 1–1000, default 50. Each item has id, name, fs_name,
 *                                   platform_slug, platform_display_name, path_cover_small,
 *                                   path_cover_large ("" when there is no cover), url_cover.
 *   path_cover_*                    "/assets/romm/resources/roms/{platform}/{rom}/cover/…?ts=…",
 *                                   served by RomM's nginx from disk without auth.
 *
 * What RomM's side needs (prototype findings, 2026-12-18, headless Chromium 147 against a fake):
 *   - Its reverse proxy must add `Cross-Origin-Resource-Policy: same-site` to `/rom/*\/ejs` (the
 *     nginx location that already sets COEP/COOP). Without it Chromium refuses the framed player
 *     under the play page's COEP (the frame becomes chrome-error://). `credentialless` on the
 *     top page or on the iframe does not get round it.
 *   - The kiosk's browser needs a RomM session as the kids' account: the player route redirects
 *     to /login without one. A client token cannot become a browser session in 5.5.2. Either log
 *     each kiosk in once (romm_session: 14 days, sliding: SESSION_MAX_AGE_SECONDS), or run RomM
 *     with KIOSK_MODE=true (anonymous read-only guest; it sees public collections only).
 */
import type { ServerResponse } from "node:http";
import { Readable, pipeline } from "node:stream";
import { json } from "./http.ts";

export interface RommConfig {
  url: string;
  publicUrl: string;
  token: string;
  collectionId: number;
}

const trimUrl = (s: string) => s.trim().replace(/\/+$/, "");

export function rommConfig(env: Readonly<Record<string, string | undefined>>): RommConfig | null {
  const url = trimUrl(env.ROMM_URL ?? ""), token = (env.ROMM_TOKEN ?? "").trim();
  if (!url || !token || !/^https?:\/\//i.test(url)) return null;
  const pub = trimUrl(env.ROMM_PUBLIC_URL ?? "");
  const id = Number((env.ROMM_COLLECTION_ID ?? "").trim() || 1);
  return {
    url,
    publicUrl: /^https?:\/\//i.test(pub) ? pub : url,
    token,
    collectionId: Number.isInteger(id) && id > 0 ? id : 1,
  };
}

/** The boot log's line: never the address or the token. */
export const rommConfigSummary = (c: RommConfig | null): string =>
  c ? `the games room from RomM collection ${c.collectionId}` : "off (ROMM_URL, ROMM_TOKEN)";

/** One game, as the kiosk sees it. `cover` is our own path, never RomM's. */
export interface Game {
  id: number;
  name: string;
  /** RomM's platform slug (nes, genesis, sms, n64, psx …): the page draws its console by it. */
  platform: string;
  platformName: string;
  cover: string | null;
}

interface RomItem {
  id?: unknown; name?: unknown; fs_name?: unknown;
  platform_slug?: unknown; platform_display_name?: unknown;
  path_cover_small?: unknown; path_cover_large?: unknown;
}

/** RomM's own cover path, or null. Only its resources folder, never a path that walks out of it. */
export function coverPathOf(p: unknown): string | null {
  if (typeof p !== "string" || !p) return null;
  const path = p.split("?")[0]!;
  if (!path.startsWith("/assets/romm/resources/") || path.includes("..") || /[^A-Za-z0-9/_.%-]/.test(path)) return null;
  return p.length <= 400 ? p : null;
}

const CACHE_MS = 60_000;
const PAGE = 200;

export function createRomm(cfg: RommConfig, fetcher: typeof fetch = fetch) {
  let kept: { at: number; games: Game[]; covers: Map<number, string> } | null = null;
  let lastError: string | null = null;
  let asking: Promise<void> | null = null;

  const auth = { authorization: `Bearer ${cfg.token}`, accept: "application/json" };

  async function read(): Promise<void> {
    const games: Game[] = [];
    const covers = new Map<number, string>();
    for (let offset = 0; offset < 5000; offset += PAGE) {
      const q = `collection_id=${cfg.collectionId}&limit=${PAGE}&offset=${offset}&order_by=name&order_dir=asc`
        + "&with_char_index=false&with_rom_id_index=false&with_provider_metadata=false";
      const r = await fetcher(`${cfg.url}/api/roms?${q}`, { headers: auth, signal: AbortSignal.timeout(10_000) });
      if (!r.ok) throw new Error(`RomM answered ${r.status}`);
      const page = await r.json() as { items?: RomItem[]; total?: number };
      const items = Array.isArray(page.items) ? page.items : [];
      for (const it of items) {
        if (!Number.isInteger(it.id)) continue;
        const id = it.id as number;
        const name = typeof it.name === "string" && it.name ? it.name : typeof it.fs_name === "string" ? it.fs_name : `#${id}`;
        const path = coverPathOf(it.path_cover_small) ?? coverPathOf(it.path_cover_large);
        if (path) covers.set(id, path);
        const v = path ? encodeURIComponent((/[?&]ts=([^&]+)/.exec(path)?.[1] ?? "").slice(0, 40)) : "";
        games.push({
          id, name: name.slice(0, 120),
          platform: typeof it.platform_slug === "string" ? it.platform_slug.slice(0, 40) : "",
          platformName: typeof it.platform_display_name === "string" ? it.platform_display_name.slice(0, 60) : "",
          cover: path ? `/games/cover/${id}${v ? `?v=${v}` : ""}` : null,
        });
      }
      if (items.length < PAGE || (typeof page.total === "number" && offset + PAGE >= page.total)) break;
    }
    kept = { at: Date.now(), games, covers };
    lastError = null;
  }

  /** The collection's games, kept a minute. A failed read keeps the last good list. Never throws. */
  async function list(now = Date.now()): Promise<Game[] | null> {
    if (!kept || now - kept.at > CACHE_MS) {
      asking ??= read().catch((e) => {
        lastError = (e as Error).message;
        console.warn(`[romm] ${lastError}`);
      }).finally(() => { asking = null; });
      await asking;
    }
    return kept?.games ?? null;
  }

  const has = (id: number) => !!kept?.games.some((g) => g.id === id);

  /** A game's cover, piped from RomM (`pipeline`, like proxyCover in app.ts). */
  async function serveCover(res: ServerResponse, id: number): Promise<void> {
    await list();
    const path = kept?.covers.get(id);
    if (!path) return json(res, 404, { error: "no cover" });
    let r: Response;
    try {
      r = await fetcher(`${cfg.url}${path}`, { headers: { authorization: auth.authorization }, signal: AbortSignal.timeout(10_000) });
    } catch (e) {
      console.warn(`[romm] cover ${id}: ${(e as Error).message}`);
      return json(res, 502, { error: "cover unavailable" });
    }
    if (!r.ok || !r.body) return json(res, r.status === 404 ? 404 : 502, { error: "cover unavailable" });
    const type = r.headers.get("content-type") ?? "image/jpeg";
    if (!/^image\//.test(type)) return json(res, 502, { error: "cover unavailable" });
    res.statusCode = 200;
    res.setHeader("content-type", type);
    res.setHeader("x-content-type-options", "nosniff");
    // The path carries RomM's ts, so a new cover is a new URL.
    res.setHeader("cache-control", "public, max-age=604800");
    pipeline(Readable.fromWeb(r.body as Parameters<typeof Readable.fromWeb>[0]), res, () => {});
  }

  return {
    list, has, serveCover,
    /** RomM's player page for a game, as the kiosk's browser reaches it. */
    playerUrl: (id: number) => `${cfg.publicUrl}/rom/${id}/ejs`,
    /** RomM's origin as the browser sees it, for the play page's iframe and nothing else. */
    publicOrigin: () => new URL(cfg.publicUrl).origin,
    status: () => ({ count: kept?.games.length ?? null, at: kept ? new Date(kept.at).toISOString() : null, error: lastError }),
  };
}
export type Romm = ReturnType<typeof createRomm>;
