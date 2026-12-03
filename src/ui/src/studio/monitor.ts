/**
 * The kiosk's side of the parent's studio monitor (src/server/studioMonitor.ts). While the
 * studio is on, the page tells the server every FACTS_MS what is plugged in: the MIDI cables,
 * the microphones the browser lists and the one the studio took, and the audio latency the
 * browser reports. The answer says whether a parent has /admin's monitor open. Only then are
 * raw MIDI messages sent, once a WATCH_MS, starting with the last RING of them — so the pad
 * that was hit just before the monitor was opened is already there.
 *
 * Nothing here is shown to the child, and a server that does not answer changes nothing for
 * him. Pure apart from what is injected, so monitor.test.ts drives it under node.
 */
import type { MidiDevice, RawMidi } from "./midi.ts";

export const FACTS_MS = 10_000;
export const WATCH_MS = 1000;
export const RING = 64;

export interface MonitorFacts {
  devices: { id: string; name: string; port: string; role: "pads" | "keys" }[];
  mics: string[];
  mic: string | null;
  audio: { baseLatency: number | null; outputLatency: number | null; sampleRate: number | null } | null;
}

export interface MonitorDeps {
  /** POST /api/studio/monitor. Null when the server did not answer. */
  post(body: MonitorFacts & { messages: { at: number; port: string; bytes: number[] }[] }): Promise<{ monitor?: boolean } | null>;
  facts(): MonitorFacts;
  /** Wall clock, ms: the parent reads these times on a phone. */
  now?: () => number;
  setTimeout?: (fn: () => void, ms: number) => unknown;
  clearTimeout?: (id: unknown) => void;
}

export interface MonitorClient {
  /** A message as the helper sent it, and the cable it came from. */
  raw(m: RawMidi, from: MidiDevice | undefined): void;
  /** Something was plugged in or pulled out: report soon. */
  soon(): void;
  start(): void;
  stop(): void;
}

export function createMonitorClient(deps: MonitorDeps): MonitorClient {
  const now = deps.now ?? (() => Date.now());
  const later = deps.setTimeout ?? ((fn, ms) => setTimeout(fn, ms));
  const cancel = deps.clearTimeout ?? ((id) => clearTimeout(id as ReturnType<typeof setTimeout>));
  let ring: { n: number; at: number; port: string; bytes: number[] }[] = [];
  let seq = 0, sent = 0;
  let watched = false, running = false, timer: unknown = null;

  const arm = (ms: number) => { cancel(timer); timer = later(() => void report(), ms); };

  async function report(): Promise<void> {
    if (!running) return;
    const messages = watched ? ring.filter((m) => m.n > sent).map(({ at, port, bytes }) => ({ at, port, bytes })) : [];
    const upTo = seq;
    let answer: { monitor?: boolean } | null;
    try { answer = await deps.post({ ...deps.facts(), messages }); } catch { answer = null; }
    if (!running) return;
    if (answer && watched) sent = upTo;
    watched = answer?.monitor === true;
    arm(watched ? WATCH_MS : FACTS_MS);
  }

  return {
    raw(m, from) {
      ring.push({ n: ++seq, at: now(), port: from?.id ?? `?${m.device}`, bytes: [m.status, m.data1, m.data2] });
      if (ring.length > RING) ring = ring.slice(-RING);
    },
    soon() { if (running && !watched) arm(WATCH_MS); },
    start() {
      if (running) return;
      running = true;
      void report();
    },
    stop() {
      running = false;
      watched = false;
      cancel(timer);
      timer = null;
    },
  };
}
