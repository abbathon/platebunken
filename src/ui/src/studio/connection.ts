/**
 * The page's WebSocket to `platebunken-studio.py`, the kiosk's MIDI helper, on
 * ws://127.0.0.1:8787 (ansible/roles/kiosk, plan §1).
 *
 * The same shape as visualiser.ts's link to platebunken-vis: loopback only, so on any machine
 * that is not the kiosk — or a kiosk with `kiosk_studio: false` — there is nothing there, and
 * this backs off to one quiet attempt every 30 s. It never shows an error: no helper is just
 * no instruments. Chromium still logs each failed attempt to the console; a page cannot stop that.
 *
 * It exists only while the studio setting is on: `start()` and `stop()` are called by
 * studio/index.ts when the setting changes, and a stopped connection never reconnects itself.
 *
 * The socket and the timers are injectable so connection.test.ts can drive it under node.
 */
import { MidiRouter, decodeDeviceList, decodeFrames, roleOf, type PadMap, type StudioEvent } from "./midi.ts";

export const HELPER_URL = "ws://127.0.0.1:8787";

/** The part of WebSocket this uses. */
export interface SocketLike {
  binaryType: string;
  onopen: (() => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
  close(): void;
}

export interface ConnectionOptions {
  onEvent: (e: StudioEvent) => void;
  /** What is plugged in, each time the helper's list changes, and [] when the helper goes. */
  onDevices?: (d: { pads: boolean; keys: boolean }) => void;
  url?: string;
  map?: PadMap;
  socket?: (url: string) => SocketLike;
  setTimeout?: (fn: () => void, ms: number) => number;
  clearTimeout?: (id: number) => void;
}

export interface StudioConnection {
  start(): void;
  stop(): void;
  readonly open: boolean;
}

/** Retry n (1-based) waits 2^n seconds, capped at 30 s — the visualiser's backoff. */
export const backoffMs = (attempt: number): number => Math.min(30_000, 1000 * 2 ** Math.min(attempt, 10));

export function studioConnection(opts: ConnectionOptions): StudioConnection {
  const url = opts.url ?? HELPER_URL;
  const socket = opts.socket ?? ((u: string) => new WebSocket(u) as unknown as SocketLike);
  const later = opts.setTimeout ?? ((fn, ms) => window.setTimeout(fn, ms));
  const cancel = opts.clearTimeout ?? ((id) => window.clearTimeout(id));
  const router = new MidiRouter(opts.map);

  let active = false, isOpen = false;
  let ws: SocketLike | null = null;
  let retry = 0, timer = 0;

  const emit = (events: StudioEvent[]) => { for (const e of events) opts.onEvent(e); };

  function connect(): void {
    if (ws || !active) return;
    try {
      ws = socket(url);
    } catch {
      ws = null;
      return schedule();
    }
    ws.binaryType = "arraybuffer";
    ws.onopen = () => { retry = 0; isOpen = true; };
    ws.onmessage = (e) => {
      if (typeof e.data === "string") {
        const list = decodeDeviceList(e.data);
        emit(router.devices(list));
        const roles = list.map((d) => roleOf(d.name, opts.map));
        opts.onDevices?.({ pads: roles.includes("pads"), keys: roles.includes("keys") });
      }
      else if (e.data instanceof ArrayBuffer) {
        for (const m of decodeFrames(new Uint8Array(e.data))) emit(router.message(m));
      }
    };
    ws.onclose = () => {
      ws = null;
      isOpen = false;
      emit(router.releaseAll());
      opts.onDevices?.({ pads: false, keys: false });
      schedule();
    };
  }

  function schedule(): void {
    cancel(timer);
    if (!active) return;
    retry++;
    timer = later(connect, backoffMs(retry));
  }

  return {
    start() {
      if (active) return;
      active = true;
      retry = 0;
      connect();
    },
    stop() {
      if (!active) return;
      active = false;
      cancel(timer);
      if (ws) {
        ws.onclose = null;
        ws.close();
        ws = null;
      }
      isOpen = false;
      emit(router.releaseAll());
    },
    get open() { return isOpen; },
  };
}
