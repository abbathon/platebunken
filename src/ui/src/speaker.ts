/**
 * The page's side of the speaker endpoint.
 *
 * Every call is fire-and-forget and none of them can throw. §10 and principle 4: the child
 * never sees an error, and a failure here must not take the interface down with it — he is
 * standing in front of a screen that has to keep working whatever Music Assistant is doing.
 * The failure is logged for whoever is running the dev server, which is the only person who
 * can act on it.
 *
 * This holds no token and knows no host. It posts a uri to its own origin; the dev server
 * (vite.config.ts) is what talks to Music Assistant, and `src/server/` will replace it
 * without this file changing.
 */
import type { PosLike } from "./playback.ts";

/**
 * When the page last told the speaker to do something, or last heard back about it. A poll of
 * `/api/speaker/position` taken in the next few seconds may still describe the world before
 * that command, so the page does not let one overrule what it just did.
 */
export let lastCommandAt = 0;
/** Commands sent and not answered yet. A play can wait a minute on a hung Music Assistant. */
let inFlight = 0;

/**
 * Has the speaker had time to catch up with everything this page asked of it? False while a
 * command is still on its way and for `graceMs` after the last one was sent or answered.
 */
export const commandsSettled = (graceMs: number): boolean => inFlight === 0 && Date.now() - lastCommandAt > graceMs;
/** Is a command still on its way (sent, not answered)? */
export const commandInFlight = (): boolean => inFlight > 0;

/**
 * No request waits for ever. A server that accepts the connection and then says nothing used
 * to leave the page waiting on it: blank at boot, and deaf to everything after. A read gives
 * up after `ASK_MS` and is asked again by whoever asked. A command gets as long as the server
 * may hold one behind a hung Music Assistant (speaker.ts on the server: up to 60 s).
 */
export const ASK_MS = 8_000;
const COMMAND_MS = 75_000;

const post = async (route: string, payload: Record<string, unknown> = {}): Promise<Record<string, unknown> | null> => {
  lastCommandAt = Date.now();
  inFlight++;
  try {
    const res = await fetch(`/api/speaker/${route}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(COMMAND_MS),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) { console.warn(`[speaker] ${route}: ${res.status} ${data.error ?? ""}`); return null; }
    return data;
  } catch (e) {
    console.warn(`[speaker] ${route}: ${(e as Error).message}`);
    return null;
  } finally {
    inFlight--;
    lastCommandAt = Date.now();
  }
};

export interface SpeakerConfig {
  /** False when .env has no player, host or token — the page then runs silent, as before. */
  configured: boolean;
  /** MA's 0-100 units. Full blocks map to exactly this and nothing above it exists. */
  ceiling: number;
  start: number;
  /** What the speaker is at now, or null when Music Assistant has not said. Absent from an older server. */
  level?: number | null;
}

export async function speakerConfig(): Promise<SpeakerConfig | null> {
  try {
    const res = await fetch("/api/speaker/config", { signal: AbortSignal.timeout(ASK_MS) });
    return res.ok ? ((await res.json()) as SpeakerConfig) : null;
  } catch {
    return null;
  }
}

export interface PlayerOption {
  id: string; name: string; provider: string; model: string | null; current: boolean;
  /** Another profile's speaker (P5): shown, not pickable. Absent from an older server. */
  takenBy?: string | null;
}
export interface DeviceInfo {
  hostname: string;
  /** The machine looking at this page. On the kiosk, that IS the kiosk. */
  client: string | null;
  /** The server's own addresses — a bridge address in a container, and not the comparison. */
  serverAddresses: string[];
  expected: string | null;
  matches: boolean | null;
  maHost: string;
  /** The kiosk laptop as it last reported itself. Absent from an older server. */
  machine?: MachineInfo | null;
}
export interface BatteryInfo {
  level: number;
  status: string;
  health: number | null;
  cycles: number | null;
  limitStart: number | null;
  limitEnd: number | null;
}
export interface SystemInfo {
  lastUpgrade: string | null;
  pending: number | null;
  pendingSecurity: number | null;
  rebootNeeded: boolean;
  kernel: string | null;
  chromium: string | null;
  uptimeSec: number | null;
  recoveries7d: number | null;
  lastRecovery: string | null;
}
export interface MachineInfo {
  battery: BatteryInfo | null;
  system: SystemInfo | null;
  at: string;
  ageMin: number;
}

/** Parent surface only, behind the keypad. The child's crate never asks MA what it has got. */
export async function speakerPlayers(): Promise<PlayerOption[]> {
  try {
    const res = await fetch("/api/speaker/players", { signal: AbortSignal.timeout(ASK_MS) });
    return res.ok ? ((await res.json()).players as PlayerOption[]) : [];
  } catch { return []; }
}

export async function deviceInfo(): Promise<DeviceInfo | null> {
  try {
    const res = await fetch("/api/speaker/device", { signal: AbortSignal.timeout(ASK_MS) });
    return res.ok ? ((await res.json()) as DeviceInfo) : null;
  } catch { return null; }
}

/** Mirrors `Position` in src/ma/position.ts. */
export type SpeakerPosition = PosLike;

/** What the page asks every two seconds: the position, and two things that ride along. */
export interface SpeakerNow {
  /** null: nothing is playing. */
  position: SpeakerPosition | null;
  /** The speaker's level (MA's 0-100), or null when unknown. */
  volume: number | null;
  /** The kiosk's volume limit now; the blocks are a share of it. Absent from an older server. */
  ceiling?: number;
  /** His alarm is ringing: any press on his screen stops it. */
  alarm: boolean;
}

/** Where the speaker is. `undefined` means the ask failed, and nothing is to be concluded. */
export async function speakerNow(): Promise<SpeakerNow | undefined> {
  try {
    const res = await fetch("/api/speaker/position", { signal: AbortSignal.timeout(ASK_MS) });
    if (!res.ok) return undefined;
    const d = (await res.json()) as Partial<SpeakerNow>;
    return {
      position: d.position ?? null, volume: typeof d.volume === "number" ? d.volume : null, alarm: d.alarm === true,
      // Kept, or a limit changed in /admin reached his page only when it was loaded again.
      ...(typeof d.ceiling === "number" && d.ceiling > 0 ? { ceiling: d.ceiling } : {}),
    };
  } catch { return undefined; }
}

/** Stop his alarm, the way the wall's Stop does (`POST /api/alarm/stop`). Never throws. */
export async function stopAlarm(): Promise<void> {
  try {
    await fetch("/api/alarm/stop", { method: "POST", signal: AbortSignal.timeout(ASK_MS) });
  } catch (e) {
    console.warn(`[alarm] stop: ${(e as Error).message}`);
  }
}

export const speaker = {
  /**
   * Start a record. `step`/`steps` travel with it because the server sets the volume before
   * it starts any audio — what the blocks show is what the room gets, and a record never
   * arrives at whatever level the speaker was left at.
   *
   * `startIndex` is 0-based, as MA counts the queue. `startUri` is the better path and is
   * used when the snapshot carries track uris.
   *
   * `resume`: his Play on a record he paused. The server carries it on only if the speaker is
   * still parked on this record, and starts it at this track otherwise; `resumed` says which.
   * `ok` false: the server refused it or could not be reached, and nothing started.
   */
  play: async (uri: string, step: number, steps: number, startIndex = 0, startUri?: string, resume = false) => {
    const r = await post("play", { uri, step, steps, startIndex, startUri, resume });
    return { ok: r !== null, resumed: r?.resumed === true };
  },
  /** Pause, and only pause: never the toggle, which a stale belief turns into a play. */
  pause: () => post("pause"),
  /** `ended`: that was the last track of MA's queue, and the speaker was stopped. */
  next: async () => ({ ended: (await post("next", { atEnd: "stop" }))?.ended === true }),
  previous: () => post("previous"),
  volume: (step: number, steps: number) => post("volume", { step, steps }),
  /** Switch output. The server owns the target; the page only names one. */
  setTarget: (playerId: string) => post("target", { playerId }),
};
