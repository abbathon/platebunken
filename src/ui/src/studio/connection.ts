/**
 * The page's WebSocket to `platebunken-studio.py`, the kiosk's MIDI helper, on
 * ws://127.0.0.1:8787 (ansible/roles/kiosk, plan §1).
 *
 * The same shape as visualiser.ts's link to platebunken-vis: loopback only, so on any machine
 * that is not the kiosk — or a kiosk with `kiosk_studio: false` — there is nothing there, and
 * this backs off to one quiet attempt every 5 s. It never shows an error: no helper is just
 * no instruments. Chromium still logs each failed attempt to the console; a page cannot stop that.
 *
 * It exists only while the studio setting is on: `start()` and `stop()` are called by
 * studio/index.ts when the setting changes, and a stopped connection never reconnects itself.
 *
 * The socket and the timers are injectable so connection.test.ts can drive it under node.
 */
import {
  MidiRouter, decodeDeviceList, decodeFrames, roleOf, type MidiDevice, type PadMap, type RawMidi, type StudioEvent,
} from "./midi.ts";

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
  /** The helper's own list, cable by cable, and [] when it goes. For the parent's monitor. */
  onDeviceList?: (list: MidiDevice[]) => void;
  /** Every message as it arrived, before it means anything, with the cable it came from. */
  onRaw?: (m: RawMidi, from: MidiDevice | undefined) => void;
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

/**
 * Retry n (1-based) waits 1, 2, 4 and then 5 seconds. The helper is on loopback, so asking is
 * free, and its unit restarts it after 3 s: a cap of 30 s (the visualiser's) could leave the
 * pads dead for half a minute after a restart that took three.
 */
export const backoffMs = (attempt: number): number => Math.min(5000, 500 * 2 ** Math.min(attempt, 10));

export function studioConnection(opts: ConnectionOptions): StudioConnection {
  const url = opts.url ?? HELPER_URL;
  const socket = opts.socket ?? ((u: string) => new WebSocket(u) as unknown as SocketLike);
  const later = opts.setTimeout ?? ((fn, ms) => window.setTimeout(fn, ms));
  const cancel = opts.clearTimeout ?? ((id) => window.clearTimeout(id));
  const router = new MidiRouter(opts.map);

  let active = false, isOpen = false;
  let ws: SocketLike | null = null;
  let retry = 0, timer = 0;
  let byIndex = new Map<number, MidiDevice>();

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
        byIndex = new Map(list.map((d) => [d.index, d]));
        opts.onDeviceList?.(list);
        emit(router.devices(list));
        const roles = list.map((d) => roleOf(d.name, opts.map));
        opts.onDevices?.({ pads: roles.includes("pads"), keys: roles.includes("keys") });
      }
      else if (e.data instanceof ArrayBuffer) {
        for (const m of decodeFrames(new Uint8Array(e.data))) {
          opts.onRaw?.(m, byIndex.get(m.device));
          emit(router.message(m));
        }
      }
    };
    ws.onclose = () => {
      ws = null;
      isOpen = false;
      emit(router.releaseAll());
      byIndex = new Map();
      opts.onDeviceList?.([]);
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
