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
 * The voice is Piper's `no_NO-talesyntese-medium` unless HA_TTS_VOICE says otherwise;
 * HA_TTS_SPEAKER picks a speaker in a multi-speaker voice. The token is the same non-admin
 * HA token as the weather's (PLATEBUNKEN_HA_TOKEN). Never logged; never sent to the audio link.
 *
 * Nothing here throws: a failure is null or false and a log line, and her wall still shows
 * the note. The parent sees "ikke lest opp" in /admin (store/note.ts, `spoken`).
 */
import type { MassClient } from "../ma/client.ts";

export interface HaSpeechConfig { url: string; token: string; voice: string; speaker: number | null }

export function haSpeechConfig(env: Readonly<Record<string, string | undefined>>): HaSpeechConfig | null {
  const url = (env.HA_URL ?? "").trim().replace(/\/+$/, "");
  const token = (env.PLATEBUNKEN_HA_TOKEN ?? "").trim();
  const voice = (env.HA_TTS_VOICE ?? "").trim();
  const sp = (env.HA_TTS_SPEAKER ?? "").trim();
  if (!/^https?:\/\/[^/\s]+$/.test(url) || !token || !/^[a-zA-Z]{2}_[a-zA-Z]{2}-[a-z0-9_]+-[a-z_]+$/.test(voice)) return null;
  return { url, token, voice, speaker: /^\d{1,3}$/.test(sp) ? Number(sp) : null };
}

const TIMEOUT_MS = 15_000;

export function createSpeech(
  cfg: HaSpeechConfig | null,
  opts: { fetch?: typeof globalThis.fetch; log?: (m: string) => void } = {},
) {
  const fetch = opts.fetch ?? globalThis.fetch;
  const log = opts.log ?? ((m: string) => console.error(`[speech] ${m}`));
  return {
    configured: cfg !== null,
    /** A link MA can play, with the audio checked to be there; null on any doubt. */
    async audioUrl(message: string): Promise<string | null> {
      if (!cfg || !message.trim()) return null;
      try {
        const r = await fetch(`${cfg.url}/api/tts_get_url`, {
          method: "POST",
          headers: { authorization: `Bearer ${cfg.token}`, "content-type": "application/json" },
          body: JSON.stringify({
            engine_id: "tts.piper", message, cache: true,
            options: cfg.speaker === null ? { voice: cfg.voice } : { voice: cfg.voice, speaker: String(cfg.speaker) },
          }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!r.ok) { log(`HA answered ${r.status} for tts_get_url`); return null; }
        const url = String(((await r.json()) as { url?: unknown }).url ?? "");
        if (!/^https?:\/\//.test(url)) { log("HA gave no audio link"); return null; }
        const a = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
        const type = a.headers.get("content-type") ?? "";
        await a.arrayBuffer().catch(() => null);
        if (!a.ok || !type.startsWith("audio/")) { log(`the audio is not there (${a.status} ${type || "no type"}); is the voice on the Piper server?`); return null; }
        return url;
      } catch (e) {
        log((e as Error).message);
        return null;
      }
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
): Promise<boolean> {
  try {
    await ma.command("players/cmd/play_announcement", { player_id: playerId, url, pre_announce: true, volume_level: level });
    return true;
  } catch (e) {
    log(`announcement: ${(e as Error).message}`);
    return false;
  }
}
