/**
 * The games room's source: one public collection in RomM (PROTOTYPE).
 *
 * RomM (https://github.com/rommapp/romm, read at tag 5.5.2) keeps the retro games. This module lists
 * one collection's games and hands three things through to the child's page: a game's cover, the game
 * itself, and the emulator it runs in. The playing is our own page (src/ui/src/games/play.ts); RomM's
 * pages are never shown.
 *
 * **The emulator is not ours and not in this repository.** Its cores are GPL, some of them not for
 * commercial use. RomM's own image carries them (EmulatorJS 4.2.3, under /assets/emulatorjs/), and
 * `serveEmulator` passes on the few files a game needs, by name, and nothing else.
 *
 * Settings, all optional; without ROMM_URL and ROMM_TOKEN the feature is simply absent:
 *   ROMM_URL            where this server reaches RomM (http or https)
 *   ROMM_TOKEN          a RomM client token (`rmm_…`, POST /api/client-tokens) of the kids' viewer
 *                       account, scopes roms.read + collections.read. Server-side only: it is never
 *                       sent to a page, logged, or put in a URL.
 *   ROMM_COLLECTION_ID  the collection to show. Default 1.
 *
 * What RomM 5.5.2 answers (read from its source and asked, 2026-12-25):
 *   GET /api/roms?collection_id=N   CustomLimitOffsetPage[SimpleRomSchema]: { items, total, limit, offset }.
 *                                   limit 1–1000, default 50. Each item has id, name, fs_name, fs_extension,
 *                                   platform_slug, platform_display_name, path_cover_small,
 *                                   path_cover_large ("" when there is no cover), url_cover.
 *   path_cover_*                    "/assets/romm/resources/roms/{platform}/{rom}/cover/…?ts=…",
 *                                   served by RomM's nginx from disk without auth.
 *   GET /api/roms/{id}/content/{fs_name}   the game's file; `purpose=play` writes it down as played, not
 *                                   downloaded. 404 when the file is not where RomM last saw it, while
 *                                   the list still says `has_file_on_disk`: so it is asked (`check`).
 */
import type { ServerResponse } from "node:http";
import { Readable, pipeline } from "node:stream";
import { json } from "./http.ts";

export interface RommConfig {
  url: string;
  token: string;
  collectionId: number;
}

const trimUrl = (s: string) => s.trim().replace(/\/+$/, "");

export function rommConfig(env: Readonly<Record<string, string | undefined>>): RommConfig | null {
  const url = trimUrl(env.ROMM_URL ?? ""), token = (env.ROMM_TOKEN ?? "").trim();
  if (!url || !token || !/^https?:\/\//i.test(url)) return null;
  const id = Number((env.ROMM_COLLECTION_ID ?? "").trim() || 1);
  return {
    url,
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

/**
 * The consoles we can play, by RomM's slug: the core, and the files it takes. What is not here is not
 * on the shelf. Nintendo 64 (parallel_n64) runs too, but waits until it is measured on her laptop;
 * a PlayStation game is 300 to 600 MB.
 */
export const PLAYS: Readonly<Record<string, { core: string; exts: readonly string[] }>> = {
  nes: { core: "fceumm", exts: ["nes", "unf", "unif"] },
  sms: { core: "smsplus", exts: ["sms"] },
  genesis: { core: "genesis_plus_gx", exts: ["bin", "md", "gen", "smd"] },
  snes: { core: "snes9x", exts: ["smc", "sfc"] },
  gb: { core: "gambatte", exts: ["gb"] },
  gbc: { core: "gambatte", exts: ["gbc", "gb"] },
  gba: { core: "mgba", exts: ["gba"] },
};

/** The emulator's files, by the names our page asks for: where RomM has them, and what they are. */
const EMULATOR: ReadonlyMap<string, { path: string; type: string }> = new Map([
  ["unpack.js", { path: "/assets/emulatorjs/data/compression/extract7z.js", type: "text/javascript; charset=utf-8" }],
  ...[...new Set(Object.values(PLAYS).map((p) => p.core))].map((core) =>
    [`${core}.data`, { path: `/assets/emulatorjs/data/cores/${core}-wasm.data`, type: "application/octet-stream" }] as const),
]);

/** The unpacker is old and builds its own calls with eval. It may, alone in its worker, where it reaches nothing. */
const UNPACK_POLICY = "default-src 'none'; script-src 'unsafe-eval'";

interface RomItem {
  id?: unknown; name?: unknown; fs_name?: unknown; fs_extension?: unknown;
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
/** How often every game's file is asked for again, and how many at a time. */
const CHECK_MS = 30 * 60_000, CHECK_AT_ONCE = 4;
const PAGE = 200;

/** What the page needs to start a game, besides the game. */
export interface Playing { game: Game; core: string; ext: string }
interface Kept { at: number; games: Game[]; covers: Map<number, string>; files: Map<number, { name: string; ext: string }>; other: number }

export function createRomm(cfg: RommConfig, fetcher: typeof fetch = fetch) {
  let kept: Kept | null = null;
  let lastError: string | null = null;
  let asking: Promise<void> | null = null;
  /** Games RomM lists but cannot hand out, and when they were asked for. */
  let missing = new Set<number>(), checked = { at: -Infinity, ids: "" };

  const auth = { authorization: `Bearer ${cfg.token}`, accept: "application/json" };
  const fileUrl = (id: number, name: string) => `${cfg.url}/api/roms/${id}/content/${encodeURIComponent(name)}?purpose=play`;

  async function read(): Promise<void> {
    const games: Game[] = [];
    const covers: Kept["covers"] = new Map(), files: Kept["files"] = new Map();
    let other = 0;
    for (let offset = 0; offset < 5000; offset += PAGE) {
      const q = `collection_id=${cfg.collectionId}&limit=${PAGE}&offset=${offset}&order_by=name&order_dir=asc`
        + "&with_char_index=false&with_rom_id_index=false&with_provider_metadata=false";
      const r = await fetcher(`${cfg.url}/api/roms?${q}`, { headers: auth, signal: AbortSignal.timeout(10_000) });
      if (!r.ok) { void r.body?.cancel().catch(() => {}); throw new Error(`RomM answered ${r.status}`); }
      const page = await r.json() as { items?: RomItem[]; total?: number };
      const items = Array.isArray(page.items) ? page.items : [];
      for (const it of items) {
        if (!Number.isInteger(it.id)) continue;
        const id = it.id as number;
        const platform = typeof it.platform_slug === "string" ? it.platform_slug.slice(0, 40) : "";
        const file = typeof it.fs_name === "string" ? it.fs_name : "";
        const ext = (typeof it.fs_extension === "string" && it.fs_extension ? it.fs_extension : file.split(".").pop() ?? "").toLowerCase();
        if (!file || !Object.hasOwn(PLAYS, platform) || !PLAYS[platform]!.exts.includes(ext)) { other++; continue; }
        files.set(id, { name: file, ext });
        const path = coverPathOf(it.path_cover_small) ?? coverPathOf(it.path_cover_large);
        if (path) covers.set(id, path);
        const v = path ? encodeURIComponent((/[?&]ts=([^&]+)/.exec(path)?.[1] ?? "").slice(0, 40)) : "";
        games.push({
          id, name: (typeof it.name === "string" && it.name ? it.name : file).slice(0, 120),
          platform,
          platformName: typeof it.platform_display_name === "string" ? it.platform_display_name.slice(0, 60) : "",
          cover: path ? `/games/cover/${id}${v ? `?v=${v}` : ""}` : null,
        });
      }
      if (items.length < PAGE || (typeof page.total === "number" && offset + PAGE >= page.total)) break;
    }
    await check(files);
    kept = { at: Date.now(), games, covers, files, other };
    lastError = null;
  }

  /**
   * Does RomM really have each file? A box that cannot start must not stand on a child's shelf, and
   * RomM's own word is not enough (2026-12-25: a third of the collection answered 404). Only a clear
   * 404 takes a game away; a slow or failed answer changes nothing.
   */
  async function check(files: Kept["files"]): Promise<void> {
    const ids = [...files.keys()].join();
    if (ids === checked.ids && Date.now() - checked.at < CHECK_MS) return;
    const gone = new Set<number>(), left = [...files];
    await Promise.all(Array.from({ length: CHECK_AT_ONCE }, async () => {
      for (let f = left.shift(); f; f = left.shift()) {
        const [id, { name }] = f;
        try {
          const r = await fetcher(fileUrl(id, name), { method: "HEAD", headers: auth, signal: AbortSignal.timeout(10_000) });
          void r.body?.cancel().catch(() => {});
          if (r.status === 404) gone.add(id);
        } catch { if (missing.has(id)) gone.add(id); }
      }
    }));
    missing = gone; checked = { at: Date.now(), ids };
    if (gone.size) console.warn(`[romm] ${gone.size} of ${files.size} games have no file RomM can hand out`);
  }

  /**
   * The games that will start, kept a minute. An old list is handed out while a new one is read, so a
   * press on a game never waits for RomM; `fresh` waits. A failed read keeps the last good list. Never throws.
   */
  async function list(fresh = false): Promise<Game[] | null> {
    if (!kept || fresh || Date.now() - kept.at > CACHE_MS) {
      asking ??= read().catch((e) => {
        lastError = (e as Error).message;
        console.warn(`[romm] ${lastError}`);
      }).finally(() => { asking = null; });
      if (!kept || fresh) await asking;
    }
    return kept?.games.filter((g) => !missing.has(g.id)) ?? null;
  }

  async function playing(id: number): Promise<Playing | null> {
    const game = (await list())?.find((g) => g.id === id), file = kept?.files.get(id);
    return game && file ? { game, core: PLAYS[game.platform]!.core, ext: file.ext } : null;
  }

  /** One of RomM's files, piped (`pipeline`, like proxyCover in app.ts). `type` null: a picture, whatever kind. */
  async function pass(res: ServerResponse, url: string, o: { what: string; type: string | null; cache: string; ms: number }): Promise<number> {
    let r: Response;
    try {
      r = await fetcher(url, { headers: { authorization: auth.authorization }, signal: AbortSignal.timeout(o.ms) });
    } catch (e) {
      console.warn(`[romm] ${o.what}: ${(e as Error).message}`);
      return json(res, 502, { error: "unavailable" }), 502;
    }
    const type = o.type ?? r.headers.get("content-type") ?? "image/jpeg";
    if (!r.ok || !r.body || (o.type === null && !/^image\//.test(type))) {
      void r.body?.cancel().catch(() => {});
      if (!r.ok) console.warn(`[romm] ${o.what}: RomM answered ${r.status}`);
      return json(res, r.status === 404 ? 404 : 502, { error: "unavailable" }), r.status;
    }
    res.statusCode = 200;
    res.setHeader("content-type", type);
    res.setHeader("x-content-type-options", "nosniff");
    res.setHeader("cache-control", o.cache);
    const length = r.headers.get("content-length");
    if (length && !r.headers.get("content-encoding")) res.setHeader("content-length", length);
    pipeline(Readable.fromWeb(r.body as Parameters<typeof Readable.fromWeb>[0]), res, () => {});
    return 200;
  }

  async function serveCover(res: ServerResponse, id: number): Promise<void> {
    await list();
    const path = kept?.covers.get(id);
    if (!path) return json(res, 404, { error: "no cover" });
    // The path carries RomM's ts, so a new cover is a new URL.
    await pass(res, `${cfg.url}${path}`, { what: `cover ${id}`, type: null, cache: "public, max-age=604800", ms: 10_000 });
  }

  /** The game itself. Only one of the collection's, and never kept by the browser: it is on the same network. */
  async function serveGame(res: ServerResponse, id: number): Promise<void> {
    const p = await playing(id);
    if (!p) return json(res, 404, { error: "not in the collection" });
    const at = await pass(res, fileUrl(id, kept!.files.get(id)!.name), { what: `game ${id}`, type: "application/octet-stream", cache: "no-store", ms: 30_000 });
    if (at === 404) missing.add(id);
  }

  /** A file of the emulator, by one of the names above. A day: a new RomM brings new ones. */
  async function serveEmulator(res: ServerResponse, name: string): Promise<void> {
    const f = EMULATOR.get(name);
    if (!f) return json(res, 404, { error: "not found" });
    // It is somebody else's code: see UNPACK_POLICY.
    if (name.endsWith(".js")) res.setHeader("content-security-policy", UNPACK_POLICY);
    await pass(res, `${cfg.url}${f.path}`, { what: `emulator ${name}`, type: f.type, cache: "public, max-age=86400", ms: 30_000 });
  }

  return {
    list, playing, serveCover, serveGame, serveEmulator,
    /** For the parent: how many are on the shelf, how many have no file, and how many are for consoles we do not play. */
    status: () => ({
      count: kept ? kept.games.length - kept.games.filter((g) => missing.has(g.id)).length : null,
      missing: kept?.games.filter((g) => missing.has(g.id)).map((g) => g.name) ?? [],
      other: kept?.other ?? 0,
      at: kept ? new Date(kept.at).toISOString() : null, error: lastError,
    }),
  };
}
export type Romm = ReturnType<typeof createRomm>;
