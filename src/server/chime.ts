/**
 * The wake-up chime's address. The sound is our own file (src/alarm/chime.ts, served by static.ts
 * at CHIME_PATH), and Music Assistant fetches it from here, so the server must be told its own
 * address as MA reaches it: SERVER_URL.
 *
 * Two questions, because MA answers neither. An announcement whose file it could not fetch is
 * played as silence and reported as done (its source, 2.10.15):
 *
 *   url()    before a ring: is the file there, at that address? Null on any doubt.
 *   asked()  after it: did somebody come and fetch it?
 */
export const CHIME_PATH = "/alarm/chime.wav";
/** On our own look at the file, so that it does not count as MA having fetched it. */
export const CHECK_HEADER = "x-platebunken-check";
const TIMEOUT_MS = 5_000;

export interface Chime {
  url(): Promise<string | null>;
  /** True as soon as the file is fetched from now on, false when nobody has within `ms`. */
  asked(ms: number): Promise<boolean>;
  /** The file is being fetched (app.ts tells). */
  served(): void;
}

/** `http(s)://host[:port]`, or null: anything else could not be fetched from. */
export const serverUrl = (raw: string): string | null => {
  const url = raw.trim().replace(/\/+$/, "");
  return /^https?:\/\/[^/\s]+$/.test(url) ? url : null;
};

export function createChime(base: string | null, opts: { fetch?: typeof globalThis.fetch; log?: (m: string) => void } = {}): Chime {
  const get = opts.fetch ?? globalThis.fetch;
  const log = opts.log ?? ((m: string) => console.error(`[alarm] chime: ${m}`));
  const waiting = new Set<() => void>();
  return {
    async url() {
      if (!base) { log("SERVER_URL is not set, so Music Assistant cannot fetch it"); return null; }
      try {
        const r = await get(base + CHIME_PATH, { headers: { [CHECK_HEADER]: "1" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
        const bytes = await r.arrayBuffer();
        if (r.ok && (r.headers.get("content-type") ?? "").startsWith("audio/") && bytes.byteLength > 0) return base + CHIME_PATH;
        log(`not at SERVER_URL (HTTP ${r.status})`);
      } catch (e) {
        log(`SERVER_URL does not answer: ${(e as Error).message}`);
      }
      return null;
    },
    asked: (ms) => new Promise((resolve) => {
      const yes = () => { clearTimeout(timer); waiting.delete(yes); resolve(true); };
      const timer = setTimeout(() => { waiting.delete(yes); resolve(false); }, ms);
      waiting.add(yes);
    }),
    served() { for (const yes of [...waiting]) yes(); },
  };
}
