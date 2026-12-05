/**
 * NRK's own pictures for NRK's radio stations on her wall.
 *
 * Music Assistant's artwork for NRK comes from Radio Browser and is mostly a favicon: 48 px for
 * P1, 16 px for P3, another station's picture for mP3. NRK publishes a brand graphic per
 * channel in its public playback metadata, in the station's colours and shapes and without the
 * station's name on it; the page draws the name over it (veggen/main.ts, `brandArt`).
 *
 *   GET https://psapi.nrk.no/playback/metadata/channel/<id>
 *     → preplay.poster.images[] = { url (on gfx.nrk.no), pixelWidth: 300 | 600 | 960 | 1920 }
 *
 * The channel ids below were each asked of psapi on 2026-12-05 and answered 200 with a poster;
 * a station not in the table is not NRK's as far as this file knows, and keeps MA's picture.
 * (`super` and `p13` answer 404, so they are not here.)
 *
 * The page never talks to NRK. The bytes are fetched here, kept in memory and in the data
 * directory (`<data>/nrk/`), and served from our own origin at `/nrkart/<id>`. Each channel is
 * asked again at most once a day, in the background while the kept copy is served. NRK away
 * keeps the last good picture for as long as it stays away; with no picture at all the item
 * has no `brand`, and the page shows MA's picture as before.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export interface NrkStation {
  /** psapi's channel id. */
  id: string;
  /** What the round tile says, big: "P1", "mP3", "Klassisk". */
  name: string;
  /** A regional P1's region, as MA's title spells it ("Stor-Oslo"); null for the rest. */
  region: string | null;
}

/** What /api/listen-shelves and /api/speaker/now carry for an NRK station. */
export interface Brand {
  /** Same-origin path to the picture, versioned by its bytes. */
  art: string;
  name: string;
  region?: string;
  /** Where the picture's shapes sit, as CSS object-position, when the middle is not it. */
  focus?: string;
}

/**
 * MA's title, with "NRK" and a trailing "radio" taken off and lower-cased, to the channel.
 * Only ids psapi answered are here.
 */
const CHANNELS: Record<string, [id: string, name: string]> = {
  p1: ["p1", "P1"],
  "p1+": ["p1pluss", "P1+"],
  "p1 pluss": ["p1pluss", "P1+"],
  p2: ["p2", "P2"],
  p3: ["p3", "P3"],
  "p3 musikk": ["p3musikk", "P3 Musikk"],
  mp3: ["mp3", "mP3"],
  klassisk: ["klassisk", "Klassisk"],
  super: ["nrksuper", "Super"],
  "radio super": ["nrksuper", "Super"],
  nyheter: ["alltid_nyheter", "Nyheter"],
  "alltid nyheter": ["alltid_nyheter", "Nyheter"],
  jazz: ["jazz", "Jazz"],
  folkemusikk: ["folkemusikk", "Folkemusikk"],
  sport: ["sport", "Sport"],
  sápmi: ["sapmi", "Sápmi"],
  sapmi: ["sapmi", "Sápmi"],
  sámi: ["sapmi", "Sápmi"],
};

/** P1's regions with a channel of their own at psapi. Every other region uses national P1's picture. */
const P1_REGIONS: Record<string, string> = {
  "stor-oslo": "p1_oslo_akershus",
  "oslo og akershus": "p1_oslo_akershus",
};

/**
 * A round tile shows the middle 56 % of a 16:9 picture. Super's picture is its logo, and the
 * middle cuts the face in half; this puts the face in the circle.
 */
const FOCUS: Record<string, string> = { nrksuper: "93% 50%" };

/** Every channel id this file may ask psapi about, and the only ones `/nrkart/` serves. */
export const CHANNEL_IDS: ReadonlySet<string> = new Set([
  ...Object.values(CHANNELS).map(([id]) => id),
  ...Object.values(P1_REGIONS),
]);

/**
 * An NRK station from MA's title, case and spacing aside: "Nrk P1 Stor-Oslo", "NRK MP3",
 * "NRK Klassisk Radio". null for anything that is not one of the stations above.
 */
export function nrkStation(title: string): NrkStation | null {
  const words = title.trim().replace(/\s+/g, " ");
  const m = /^nrk\s+(.+)$/i.exec(words);
  if (!m) return null;
  const rest = m[1].replace(/\s+radio$/i, "");
  const key = rest.toLocaleLowerCase("nb");
  const hit = CHANNELS[key];
  if (hit) return { id: hit[0], name: hit[1], region: null };
  const p1 = /^p1\s+(.+)$/i.exec(rest);
  if (p1 && !/^(\+|pluss)$/i.test(p1[1])) {
    const region = p1[1];
    return { id: P1_REGIONS[region.toLocaleLowerCase("nb")] ?? "p1", name: "P1", region };
  }
  return null;
}

/**
 * The poster to fetch from psapi's answer: the 960 px one, else the smallest wider one, else
 * the widest there is. Only an https URL on gfx.nrk.no: this server fetches nothing else.
 */
export function posterUrl(meta: unknown, want = 960): string | null {
  const images = (meta as { preplay?: { poster?: { images?: unknown } } } | null)?.preplay?.poster?.images;
  if (!Array.isArray(images)) return null;
  const ok = images
    .filter((i): i is { url: string; pixelWidth: number } =>
      !!i && typeof i.url === "string" && typeof i.pixelWidth === "number" && isNrkGfx(i.url))
    .sort((a, b) => a.pixelWidth - b.pixelWidth);
  if (!ok.length) return null;
  return (ok.find((i) => i.pixelWidth === want) ?? ok.find((i) => i.pixelWidth > want) ?? ok.at(-1)!).url;
}

function isNrkGfx(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname === "gfx.nrk.no";
  } catch {
    return false;
  }
}

export const psapiUrl = (id: string) => `https://psapi.nrk.no/playback/metadata/channel/${encodeURIComponent(id)}`;

/** The network, injectable: the tests never reach NRK. */
export interface NrkFetch {
  json(url: string): Promise<unknown>;
  image(url: string): Promise<{ bytes: Uint8Array; type: string }>;
}

const MAX_BYTES = 4 * 1024 * 1024;

export const httpFetch: NrkFetch = {
  async json(url) {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { accept: "application/json" } });
    if (!r.ok) throw new Error(`${r.status} from ${url}`);
    return r.json();
  },
  async image(url) {
    const r = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw new Error(`${r.status} from ${url}`);
    const type = r.headers.get("content-type") ?? "";
    const bytes = new Uint8Array(await r.arrayBuffer());
    return { bytes, type };
  },
};

interface Kept {
  /** The poster's URL at gfx.nrk.no, so an unchanged poster is not fetched again. */
  url: string;
  type: string;
  bytes: Uint8Array;
  /** Short hash of the bytes, for the art path's `?v=`. */
  v: string;
}

interface Entry {
  kept: Kept | null;
  /** When psapi was last asked (ms), success or not. */
  checked: number;
}

export interface NrkArtOptions {
  fetch?: NrkFetch;
  /** Where the pictures are kept between restarts; null keeps them in memory only. */
  dir?: string | null;
  clock?: () => number;
  /** How long a picture is kept before NRK is asked again. A day. */
  ttlMs?: number;
  /** After a failed ask, how long before the next. */
  retryMs?: number;
  log?: (m: string) => void;
}

export interface NrkArt {
  /**
   * The brand for MA's title, fetching the picture if none was ever kept (a fresh install).
   * A kept one is answered at once and refreshed in the background once it is a day old.
   * null when the title is not NRK's or there is no picture: the page then shows MA's.
   */
  brandFor(title: string): Promise<Brand | null>;
  /** The same, from what is already kept, never asking NRK. For the now-playing poll. */
  peek(title: string): Brand | null;
  /** The bytes `/nrkart/<id>` serves, or null. */
  image(id: string): { bytes: Uint8Array; type: string; v: string } | null;
}

export function createNrkArt(opts: NrkArtOptions = {}): NrkArt {
  const net = opts.fetch ?? httpFetch;
  const dir = opts.dir ?? null;
  const clock = opts.clock ?? Date.now;
  const ttl = opts.ttlMs ?? 24 * 60 * 60_000;
  const retry = opts.retryMs ?? 30 * 60_000;
  const log = opts.log ?? ((m: string) => console.warn(m));
  const entries = new Map<string, Entry>();
  const asking = new Map<string, Promise<void>>();

  /** From disk, once per channel per process; a missing or broken file is no picture. */
  function entry(id: string): Entry {
    let e = entries.get(id);
    if (e) return e;
    e = { kept: null, checked: -Infinity };
    if (dir) {
      try {
        const meta = JSON.parse(readFileSync(join(dir, `${id}.json`), "utf8")) as { url: string; type: string; at: number };
        const bytes = new Uint8Array(readFileSync(join(dir, `${id}.img`)));
        if (bytes.length && typeof meta.url === "string") {
          e = { kept: { url: meta.url, type: meta.type, bytes, v: hash(bytes) }, checked: Number.isFinite(Number(meta.at)) ? Number(meta.at) : -Infinity };
        }
      } catch { /* nothing kept yet */ }
    }
    entries.set(id, e);
    return e;
  }

  function save(id: string, e: Entry): void {
    if (!dir || !e.kept) return;
    try {
      mkdirSync(dir, { recursive: true });
      const img = join(dir, `${id}.img`);
      writeFileSync(`${img}.tmp`, e.kept.bytes);
      renameSync(`${img}.tmp`, img);
      const meta = join(dir, `${id}.json`);
      writeFileSync(`${meta}.tmp`, JSON.stringify({ url: e.kept.url, type: e.kept.type, at: e.checked }));
      renameSync(`${meta}.tmp`, meta);
    } catch (err) {
      log(`[nrk] could not keep ${id}: ${(err as Error).message}`);
    }
  }

  async function ask(id: string, e: Entry): Promise<void> {
    try {
      const url = posterUrl(await net.json(psapiUrl(id)));
      if (!url) throw new Error("no poster in NRK's answer");
      if (e.kept?.url !== url) {
        const got = await net.image(url);
        if (!/^image\//.test(got.type) || !got.bytes.length || got.bytes.length > MAX_BYTES) {
          throw new Error(`not a picture (${got.type || "no type"}, ${got.bytes.length} bytes)`);
        }
        e.kept = { url, type: got.type, bytes: got.bytes, v: hash(got.bytes) };
      }
      e.checked = clock();
      save(id, e);
    } catch (err) {
      // The last good picture stays. Ask again after `retry`, not on every request.
      e.checked = clock() - ttl + retry;
      log(`[nrk] ${id}: ${(err as Error).message}${e.kept ? " (keeping the last picture)" : ""}`);
    }
  }

  function refresh(id: string, e: Entry): Promise<void> {
    let p = asking.get(id);
    if (!p) {
      p = ask(id, e).finally(() => asking.delete(id));
      asking.set(id, p);
    }
    return p;
  }

  const brand = (s: NrkStation, k: Kept): Brand => ({
    art: `/nrkart/${s.id}?v=${k.v}`, name: s.name, ...(s.region ? { region: s.region } : {}),
    ...(FOCUS[s.id] ? { focus: FOCUS[s.id] } : {}),
  });

  return {
    async brandFor(title) {
      const s = nrkStation(title);
      if (!s) return null;
      const e = entry(s.id);
      if (clock() - e.checked >= ttl) {
        const p = refresh(s.id, e);
        if (!e.kept) await p;
      }
      return e.kept ? brand(s, e.kept) : null;
    },
    peek(title) {
      const s = nrkStation(title);
      const k = s ? entry(s.id).kept : null;
      return s && k ? brand(s, k) : null;
    },
    image(id) {
      if (!CHANNEL_IDS.has(id)) return null;
      const k = entry(id).kept;
      return k ? { bytes: k.bytes, type: k.type, v: k.v } : null;
    },
  };
}

const hash = (b: Uint8Array) => createHash("sha1").update(b).digest("hex").slice(0, 10);

/** For a server with no NRK at all (the tests' default): every station keeps MA's picture. */
export const NO_NRK_ART: NrkArt = {
  brandFor: async () => null,
  peek: () => null,
  image: () => null,
};

/** A station's uri in MA (`<provider instance>://radio/<id>`). */
export const isRadioUri = (uri: string) => /^[^:/]+:\/\/radio\//.test(uri);
