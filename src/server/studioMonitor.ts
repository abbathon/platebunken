/**
 * What the kiosk's studio hears, for the parent (/admin → Oppsett → Studio): which MIDI cables
 * are plugged in, which microphones the browser lists and which one it took, the audio
 * latency the browser reports, and the last raw MIDI messages with the cable each came from.
 * It is there for the day the pad arrives (docs/research/12-jp1-midi.md, "what we still must
 * measure"): which notes the pads send, how the knobs encode a turn, what the six keys send —
 * read off a phone, standing at the kiosk, without a terminal.
 *
 * The kiosk page posts its facts every few seconds while the studio is on, and the answer
 * tells it whether a parent is looking. Only then does it send raw messages (once a second).
 * "Looking" lasts MONITOR_ARM_MS past the last time /admin asked, so a phone that is put down
 * stops it by itself.
 *
 * In memory only. Device names are hardware names, never stored and never logged; a restart
 * forgets them. What a page posts is cut to the expected shape before it is kept, because the
 * page's route is as open as the rest of the kiosk's (the home LAN).
 */
export const MONITOR_ARM_MS = 20_000;
export const MONITOR_KEEP = 200;

export interface MonitorDevice { id: string; name: string; port: string; role: "pads" | "keys" }
export interface MonitorMessage { at: number; port: string; bytes: [number, number, number] }
export interface KioskStudio {
  /** When the kiosk said this (server clock, ms). */
  at: number;
  devices: MonitorDevice[];
  /** Every microphone the kiosk's browser lists, by name. */
  mics: string[];
  /** The one the studio uses, or null if it found none. */
  mic: string | null;
  audio: { baseLatency: number | null; outputLatency: number | null; sampleRate: number | null } | null;
}

export interface StudioMonitor {
  /** /admin asks: the kiosk's last word and the kept messages. Asking is what arms it. */
  watch(): { now: number; kiosk: KioskStudio | null; messages: MonitorMessage[] };
  /** The kiosk reports. The answer says whether to send raw messages. */
  report(body: unknown): { monitor: boolean };
}

const text = (v: unknown, max: number): string =>
  typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, max) : "";
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const byte = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 255;
const list = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);

export function createStudioMonitor(now: () => number = Date.now): StudioMonitor {
  let armedUntil = 0;
  let kiosk: KioskStudio | null = null;
  let messages: MonitorMessage[] = [];
  const armed = () => now() < armedUntil;

  return {
    watch() {
      armedUntil = now() + MONITOR_ARM_MS;
      return { now: now(), kiosk, messages };
    },
    report(body) {
      const b = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
      const audio = b.audio && typeof b.audio === "object" ? b.audio as Record<string, unknown> : null;
      kiosk = {
        at: now(),
        devices: list(b.devices, 256).filter((d) => d && typeof d === "object").slice(0, 32).map((d) => {
          const x = d as Record<string, unknown>;
          return { id: text(x.id, 80), name: text(x.name, 80), port: text(x.port, 80), role: x.role === "pads" ? "pads" : "keys" };
        }),
        mics: list(b.mics, 256).filter((m) => typeof m === "string").slice(0, 16).map((m) => text(m, 100)),
        mic: typeof b.mic === "string" ? text(b.mic, 100) : null,
        audio: audio && { baseLatency: num(audio.baseLatency), outputLatency: num(audio.outputLatency), sampleRate: num(audio.sampleRate) },
      };
      if (armed()) {
        for (const m of (Array.isArray(b.messages) ? b.messages.slice(-MONITOR_KEEP) : [])) {
          const x = (m && typeof m === "object" ? m : {}) as Record<string, unknown>;
          const bytes = x.bytes;
          if (num(x.at) === null || !Array.isArray(bytes) || bytes.length !== 3 || !bytes.every(byte)) continue;
          messages.push({ at: x.at as number, port: text(x.port, 80), bytes: [bytes[0], bytes[1], bytes[2]] });
        }
        if (messages.length > MONITOR_KEEP) messages = messages.slice(-MONITOR_KEEP);
      }
      return { monitor: armed() };
    },
  };
}
