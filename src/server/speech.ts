/**
 * Reading the parent's note aloud on her player (docs/plans/2026-11-29-studio-and-sibling.md §7b).
 *
 *   1. HA makes the audio with its Piper engine (`tts.piper`, a Wyoming server on the LAN):
 *      `POST /api/tts_get_url` with the voice in `options`, answered with a link to the audio.
 *   2. The link is fetched here before anything is played. HA answers 200 to tts_get_url even
 *      for a voice Piper does not have; the failure only shows on the audio (seen 2026-11-30).
 *   3. MA plays it as an announcement on her player (`players/cmd/play_announcement`): its
 *      chime first, the music ducked and back afterwards.
 *
 * The voice is HA_TTS_VOICE, and HA_TTS_SPEAKER picks a speaker in a multi-speaker voice: that is
 * the standard voice. A profile can choose another (settings `ttsVoice`, `ttsSpeaker`, from
 * /admin), out of the voices HA lists for its Piper (`voices()` below). The token is the same non-admin
 * HA token as the weather's (PLATEBUNKEN_HA_TOKEN). Never logged; never sent to the audio link.
 *
 * Nothing here throws: a failure is null or false and a log line, and her wall still shows
 * the note. The parent sees "ikke lest opp" in /admin (store/note.ts, `spoken`).
 */
import type { MassClient } from "../ma/client.ts";

export interface HaSpeechConfig { url: string; token: string; voice: string; speaker: number | null }

/** A voice to read with: a Piper voice name, and a speaker in it for a multi-speaker voice. */
export interface SpeechVoice { voice: string; speaker: number | null }

/** One of the voices HA's Piper has installed. */
export interface ListedVoice { id: string; name: string; languages: string[] }

/** Piper's voice names, `no_NO-talesyntese-medium`: language_REGION-name-quality. */
export const isVoiceName = (v: unknown): v is string =>
  typeof v === "string" && /^[a-zA-Z]{2,3}_[a-zA-Z]{2}-[a-z0-9_]+-[a-z_]+$/.test(v);

/** A speaker number in a multi-speaker voice, or null for the voice's own default. */
export const speakerNumber = (v: unknown): number | null =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 999 ? v : null;

export function haSpeechConfig(env: Readonly<Record<string, string | undefined>>): HaSpeechConfig | null {
  const url = (env.HA_URL ?? "").trim().replace(/\/+$/, "");
  const token = (env.PLATEBUNKEN_HA_TOKEN ?? "").trim();
  const voice = (env.HA_TTS_VOICE ?? "").trim();
  const sp = (env.HA_TTS_SPEAKER ?? "").trim();
  if (!/^https?:\/\/[^/\s]+$/.test(url) || !token || !isVoiceName(voice)) return null;
  return { url, token, voice, speaker: /^\d{1,3}$/.test(sp) ? Number(sp) : null };
}

const TIMEOUT_MS = 15_000;
/** The voice list changes only when someone installs a voice on the Piper server. */
const VOICES_FRESH_MS = 10 * 60_000;

/** The part of the WHATWG WebSocket this needs; Node's global one, or a fake in the tests. */
export interface SocketLike {
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  onclose: ((ev: unknown) => void) | null;
  send(data: string): void;
  close(): void;
}

/**
 * Piper's installed voices, from HA's websocket API: the REST API has no way to list them.
 * `tts/engine/get` gives the engine's languages, then `tts/engine/voices` the voices for each
 * (homeassistant/components/tts/__init__.py; neither needs an admin user). A voice in several
 * languages is listed once. HA lists no speakers inside a voice (wyoming/tts.py never reads
 * them), which is why /admin asks for a speaker as a number.
 */
export function listVoices(cfg: HaSpeechConfig, open: (url: string) => SocketLike, timeoutMs = TIMEOUT_MS): Promise<ListedVoice[]> {
  return new Promise((resolve, reject) => {
    const ws = open(cfg.url.replace(/^http/, "ws") + "/api/websocket");
    const byId = new Map<string, ListedVoice>();
    const langOf = new Map<number, string>();
    let id = 0, pending = 0, done = false;
    const finish = (err: Error | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { ws.close(); } catch { /* already closed */ }
      if (err) reject(err);
      else resolve([...byId.values()].sort((a, b) => a.languages[0].localeCompare(b.languages[0]) || a.name.localeCompare(b.name)));
    };
    const timer = setTimeout(() => finish(new Error("HA did not list the voices in time")), timeoutMs);
    const send = (m: Record<string, unknown>) => { id += 1; ws.send(JSON.stringify({ id, ...m })); return id; };
    let engineMsg = -1;
    ws.onerror = () => finish(new Error("HA's websocket failed"));
    ws.onclose = () => finish(new Error("HA closed the websocket"));
    ws.onmessage = (ev) => {
      let m: { type?: string; id?: number; success?: boolean; result?: Record<string, unknown>; error?: { message?: string } };
      try { m = JSON.parse(String(ev.data)); } catch { return; }
      if (m.type === "auth_required") { ws.send(JSON.stringify({ type: "auth", access_token: cfg.token })); return; }
      if (m.type === "auth_invalid") return finish(new Error("HA refused the token"));
      if (m.type === "auth_ok") { engineMsg = send({ type: "tts/engine/get", engine_id: "tts.piper" }); return; }
      if (m.type !== "result") return;
      if (!m.success) return finish(new Error(`HA: ${m.error?.message ?? "no answer"}`));
      if (m.id === engineMsg) {
        const provider = (m.result?.provider ?? {}) as { supported_languages?: unknown };
        const langs = Array.isArray(provider.supported_languages) ? provider.supported_languages.filter((l): l is string => typeof l === "string") : [];
        if (!langs.length) return finish(null);
        for (const language of langs) {
          pending += 1;
          const mine = send({ type: "tts/engine/voices", engine_id: "tts.piper", language });
          langOf.set(mine, language);
        }
        return;
      }
      const language = langOf.get(m.id ?? -1);
      if (language === undefined) return;
      const list = Array.isArray(m.result?.voices) ? m.result.voices as { voice_id?: unknown; name?: unknown }[] : [];
      for (const v of list) {
        if (!isVoiceName(v.voice_id)) continue;
        const known = byId.get(v.voice_id);
        if (known) { if (!known.languages.includes(language)) known.languages.push(language); continue; }
        byId.set(v.voice_id, { id: v.voice_id, name: typeof v.name === "string" && v.name ? v.name : v.voice_id, languages: [language] });
      }
      pending -= 1;
      if (pending === 0) finish(null);
    };
  });
}

export function createSpeech(
  cfg: HaSpeechConfig | null,
  opts: { fetch?: typeof globalThis.fetch; log?: (m: string) => void; socket?: (url: string) => SocketLike; now?: () => number } = {},
) {
  const fetch = opts.fetch ?? globalThis.fetch;
  const log = opts.log ?? ((m: string) => console.error(`[speech] ${m}`));
  const socket = opts.socket ?? ((url: string) => new WebSocket(url) as unknown as SocketLike);
  const now = opts.now ?? Date.now;
  let voicesCache: { at: number; list: ListedVoice[] } | null = null;

  /** Piper's audio for a message: HA's link to it, and the audio fetched from there and checked. */
  async function make(message: string, voice?: SpeechVoice | null): Promise<{ url: string; type: string; bytes: Uint8Array } | null> {
    if (!cfg || !message.trim()) return null;
    const v = voice ?? { voice: cfg.voice, speaker: cfg.speaker };
    try {
      const r = await fetch(`${cfg.url}/api/tts_get_url`, {
        method: "POST",
        headers: { authorization: `Bearer ${cfg.token}`, "content-type": "application/json" },
        body: JSON.stringify({
          engine_id: "tts.piper", message, cache: true,
          options: v.speaker === null ? { voice: v.voice } : { voice: v.voice, speaker: String(v.speaker) },
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!r.ok) { log(`HA answered ${r.status} for tts_get_url`); return null; }
      const url = String(((await r.json()) as { url?: unknown }).url ?? "");
      if (!/^https?:\/\//.test(url)) { log("HA gave no audio link"); return null; }
      const a = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      const type = a.headers.get("content-type") ?? "";
      const bytes = await a.arrayBuffer().catch(() => null);
      if (!a.ok || !type.startsWith("audio/") || !bytes) { log(`the audio is not there (${a.status} ${type || "no type"}); is the voice on the Piper server?`); return null; }
      return { url, type, bytes: new Uint8Array(bytes) };
    } catch (e) {
      log((e as Error).message);
      return null;
    }
  }

  return {
    configured: cfg !== null,
    /** The standard voice, from `.env`; null when speech is off. */
    standard: cfg ? { voice: cfg.voice, speaker: cfg.speaker } as SpeechVoice : null,
    /** Piper's voices as HA lists them, kept 10 minutes; null when HA cannot say. */
    async voices(): Promise<ListedVoice[] | null> {
      if (!cfg) return null;
      if (voicesCache && now() - voicesCache.at < VOICES_FRESH_MS) return voicesCache.list;
      try {
        const list = await listVoices(cfg, socket);
        voicesCache = { at: now(), list };
        return list;
      } catch (e) {
        log(`voices: ${(e as Error).message}`);
        return null;
      }
    },
    /**
     * A link MA can play, with the audio checked to be there; null on any doubt. `voice` is a
     * profile's own choice; without one it is the standard voice.
     */
    async audioUrl(message: string, voice?: SpeechVoice | null): Promise<string | null> {
      return (await make(message, voice))?.url ?? null;
    },
    /**
     * The audio itself, for a page to play through its own sound (the learning games' words,
     * app.ts `/api/studio/word`); null on any doubt.
     */
    async audio(message: string, voice?: SpeechVoice | null): Promise<{ type: string; bytes: Uint8Array } | null> {
      const a = await make(message, voice);
      return a ? { type: a.type, bytes: a.bytes } : null;
    },
  };
}

/** Her step, never below two of seven, as an MA level under the ceiling. */
export function noteLevel(step: unknown, steps: unknown, ceiling: number): number {
  const n = Number(steps) > 0 ? Number(steps) : 7;
  const floor = Math.ceil((2 / 7) * n);
  const s = Number.isFinite(Number(step)) ? Math.min(n, Math.max(floor, Number(step))) : floor;
  return Math.round((s / n) * ceiling);
}

export async function announce(
  ma: Pick<MassClient, "command">, playerId: string, url: string, level: number,
  log: (m: string) => void = (m) => console.error(`[speech] ${m}`),
  /** MA's chime before it. On for a message or a greeting; off for a title she asked to hear. */
  chime = true,
): Promise<boolean> {
  try {
    await ma.command("players/cmd/play_announcement", { player_id: playerId, url, pre_announce: chime, volume_level: level });
    return true;
  } catch (e) {
    log(`announcement: ${(e as Error).message}`);
    return false;
  }
}
