/**
 * A spoken word, made by Home Assistant's Piper. Nothing on the older child's wall is read aloud
 * (the owner, 2026-12-24: she reads well), and the alarm clock plays a chime of its own
 * (chime.ts), never a voice. What is left is his kiosk's:
 *
 *   - his learning games' numbers and letters (`audio`, app.ts /api/studio/word)
 *   - his "Premiere" (app.ts /api/studio/premiere)
 *
 *   1. HA makes the audio with its Piper engine (`tts.piper`, a Wyoming server on the LAN):
 *      `POST /api/tts_get_url` with the voice in `options`, answered with a link to the audio.
 *   2. The link is fetched here before anything is played. HA answers 200 to tts_get_url even
 *      for a voice Piper does not have; the failure only shows on the audio (seen 2026-11-30).
 *   3. The page plays the audio itself, or MA plays the link as an announcement on the player
 *      (`players/cmd/play_announcement`): its chime first, the music ducked and back afterwards.
 *
 * The voice is HA_TTS_VOICE, and HA_TTS_SPEAKER picks a speaker in a multi-speaker voice. A profile
 * that chose another in /admin while that could be done keeps it (settings `ttsVoice`, `ttsSpeaker`).
 * The token is the same non-admin HA token as the weather's (PLATEBUNKEN_HA_TOKEN). Never logged;
 * never sent to the audio link. Nothing here throws: a failure is null or false and a log line.
 */
import { MaTimeout, type MassClient } from "../ma/client.ts";

export interface HaSpeechConfig { url: string; token: string; voice: string; speaker: number | null }

/** A voice to read with: a Piper voice name, and a speaker in it for a multi-speaker voice. */
export interface SpeechVoice { voice: string; speaker: number | null }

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
export function createSpeech(
  cfg: HaSpeechConfig | null,
  opts: { fetch?: typeof globalThis.fetch; log?: (m: string) => void } = {},
) {
  const fetch = opts.fetch ?? globalThis.fetch;
  const log = opts.log ?? ((m: string) => console.error(`[speech] ${m}`));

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
  /** MA's own chime before it. On for a spoken word; off for the alarm's chime, which starts softly. */
  chime = true,
): Promise<boolean> {
  try {
    await ma.command("players/cmd/play_announcement", { player_id: playerId, url, pre_announce: chime, volume_level: level });
    return true;
  } catch (e) {
    // MA answers when the sound is over, and the alarm's is longer than we wait: slow, not refused.
    if (e instanceof MaTimeout) return true;
    log(`announcement: ${(e as Error).message}`);
    return false;
  }
}
