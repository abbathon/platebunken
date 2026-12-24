/**
 * What the studio keeps on the server between visits (store/studio.ts, schema v13): his songs
 * with their audio (Syng med 'syng', Bandet's voice takes 'voice', his own sounds on the pads 'pad',
 * one for each pad: `meta.slot`) and small named state (his
 * band 'band', the kit on each bank 'kits').
 *
 * Fail-soft, like every studio call: nothing here throws, and nothing he does waits on it. A save
 * that fails is a thing not kept; a load that fails is an empty shelf, the band as it starts.
 *
 * Audio goes as mono s16 at about KEEP_RATE (24 kHz): plenty for a voice and a record heard on a
 * kiosk, and a quarter of 48 kHz stereo float. A full 30 s Syng med song is ~1.44 MB, a two-bar
 * voice take at most ~576 KB (40 bpm), under the server's SONG_MAX_BYTES (1.6 MB).
 */

import { drop } from "../drop.ts";

export const KEEP_RATE = 24_000;

/**
 * Channels mixed to mono and brought down to about KEEP_RATE: every `k` samples averaged into one
 * (k = rate / KEEP_RATE, rounded: 48 kHz → 24 kHz, 44.1 kHz → 22.05 kHz, 96 kHz → 24 kHz). Averaging is a
 * gentle low-pass, enough against aliasing for a voice. A rate already at or under it is kept.
 */
export function shrink(chans: readonly Float32Array[], rate: number): { samples: Float32Array<ArrayBuffer>; rate: number } {
  const k = Math.max(1, Math.round(rate / KEEP_RATE));
  const len = chans[0]?.length ?? 0;
  const n = Math.floor(len / k);
  const out = new Float32Array(n);
  const w = 1 / (k * Math.max(1, chans.length));
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (const c of chans) for (let j = i * k; j < i * k + k; j++) s += c[j];
    out[i] = s * w;
  }
  return { samples: out, rate: Math.round(rate / k) };
}

export const toS16 = (x: Float32Array): Uint8Array<ArrayBuffer> => {
  const out = new Int16Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767)));
  return new Uint8Array(out.buffer);
};
export const fromS16 = (b: ArrayBuffer): Float32Array<ArrayBuffer> => Float32Array.from(new Int16Array(b), (v) => v / 32768);

export type SongKind = "syng" | "voice" | "pad";
/** One of his songs as the server lists it (store/studio.ts SongMeta). */
export interface SongMeta { id: string; kind: SongKind; madeAt: string; rate: number; meta: Record<string, unknown> }

/** Never long: a server that does not answer is a server that is not there. */
const soon = (ms = 6000): AbortSignal | undefined => (typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(ms) : undefined);

/** Keep a song: its audio shrunk to mono at about 24 kHz. The server's answer, or null. */
export async function keepSong(kind: SongKind, chans: readonly Float32Array[], rate: number, meta: Record<string, unknown>): Promise<SongMeta | null> {
  try {
    const s = shrink(chans, rate);
    const q = new URLSearchParams({ kind, rate: String(s.rate), meta: JSON.stringify(meta) });
    const r = await fetch(`/api/studio/songs?${q}`, {
      method: "POST", headers: { "content-type": "application/octet-stream" }, body: toS16(s.samples) as BodyInit, signal: soon(20_000),
    });
    return r.ok ? ((await r.json()) as { song: SongMeta }).song : null;
  } catch { return null; }
}

/** His songs of one kind, newest first; null if the server could not say. */
export async function listSongs(kind: SongKind): Promise<SongMeta[] | null> {
  try {
    const r = await fetch(`/api/studio/songs?kind=${kind}`, { signal: soon() });
    return r.ok ? ((await r.json()) as { songs: SongMeta[] }).songs : null;
  } catch { return null; }
}

/** A song's audio, mono, as a buffer on `ctx`; null if it is gone or the server is not there. */
export async function songBuffer(ctx: BaseAudioContext, id: string): Promise<AudioBuffer | null> {
  try {
    const r = await fetch(`/api/studio/songs/${encodeURIComponent(id)}.pcm`, { signal: soon(15_000) });
    if (!r.ok) return null;
    const rate = Number(r.headers.get("x-rate"));
    const samples = fromS16(await r.arrayBuffer());
    if (!(rate >= 8000) || samples.length === 0) return null;
    const b = ctx.createBuffer(1, samples.length, rate);
    b.copyToChannel(samples, 0);
    return b;
  } catch { return null; }
}

export type StateKey = "band" | "kits";

/** A named state as last saved; null when there is none, or the server could not say. */
export async function loadState(key: StateKey): Promise<unknown> {
  try {
    const r = await fetch(`/api/studio/state?key=${key}`, { signal: soon(4000) });
    return r.ok ? ((await r.json()) as { value: unknown }).value ?? null : null;
  } catch { return null; }
}

/**
 * A named state, saved `delayMs` after the last change (he turns a knob: one save, not fifty).
 * `flush` sends what waits at once, as the page or the mode goes (keepalive: it outlives the page).
 */
export function stateSaver(key: StateKey, delayMs: number): { save(value: object): void; flush(): void } {
  let pending: object | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const send = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    if (!pending) return;
    const body = JSON.stringify(pending);
    pending = null;
    void fetch(`/api/studio/state?key=${key}`, { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).then(drop, () => {});
  };
  return {
    save(value) {
      pending = value;
      if (timer) clearTimeout(timer);
      timer = setTimeout(send, delayMs);
    },
    flush: send,
  };
}
