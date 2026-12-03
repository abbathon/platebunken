/**
 * MIDI in, studio events out. Pure: no DOM, no audio, no sockets, so it runs under node:test.
 *
 * The bytes come from `platebunken-studio.py` on the kiosk (ansible/roles/kiosk), not from Web
 * MIDI: Chromium's Web MIDI asks for permission and no policy has suppressed that prompt since
 * Chrome 124. The helper has already done the hard parsing — running status, SysEx, real-time
 * bytes — so each binary frame here is one complete channel message:
 *
 *   [cableIndex, status, data1, data2]       data2 is 0 for program change / channel pressure,
 *                                            and a note-on at velocity 0 arrives as a note-off
 *
 * and a text frame, on connect and whenever something is plugged in or pulled out, says which
 * index is which. There is one entry per USB MIDI **cable**, and a device may have several (they
 * are subdevices of one ALSA raw MIDI device; the helper opens them all):
 *   {"devices":[{"index":0,"id":"<card>-<device>-<subdevice>","card":"<ALSA card id>",
 *                "device":0,"subdevice":0,"name":"<card name>","port":"<cable name>"}]}
 *
 * What a device IS decides what its notes mean. The pads are found by name (`PAD_MAP.namePattern`)
 * and everything else is a keyboard: an unknown USB keyboard that plays notes is the right
 * guess for a child, and a pad controller that cannot be recognised is the one case to fix by
 * hand in the constant below.
 */

/** One complete MIDI channel message, as the helper sends it. */
export interface RawMidi { device: number; status: number; data1: number; data2: number }

/** One cable of a device. `card` is what its sibling cables share; `port` is the cable's own name. */
export interface MidiDevice { index: number; id: string; name: string; card?: string; port?: string }

export type Role = "pads" | "keys";

/** The three pad banks, counted from 0: drums, fun sounds, notes (plan §1, "Pads"). */
export type Bank = 0 | 1 | 2;

/**
 * Everything the studio reacts to. Velocities are 0..1 (raw / 127); the loudness curve is the
 * engine's business, so that a sample kit can bring its own.
 */
export type StudioEvent =
  | { kind: "pad"; bank: Bank; index: number; velocity: number }
  | { kind: "key"; note: number; velocity: number; on: boolean }
  /** `value` 0..1 from an absolute knob, or `delta` in detents from an endless (relative) one. */
  | { kind: "knob"; index: number; value: number }
  | { kind: "knob"; index: number; delta: number }
  /** One of the pad controller's six keys, pressed. They send no release (research/12 §4). */
  | { kind: "button"; index: number; long: boolean };

/**
 * How a relative knob encodes a step. Controllers disagree, and the JP-1's manual does not say:
 *   twos    1..63 up, 127..65 down (127 = -1)            — two's complement, the most common
 *   offset  64 is still, 65 = +1, 63 = -1                — "binary offset"
 *   sign    1..63 up, 65..127 down (65 = -1)             — sign bit
 * `absolute` is an ordinary 0..127 knob.
 */
export const KNOB_MODES = ["absolute", "twos", "offset", "sign"] as const;
export type KnobMode = (typeof KNOB_MODES)[number];

export interface PadMap {
  /** A device whose name matches is the pad controller; every other device is a keyboard. */
  namePattern: RegExp;
  /** The note of pad 0 in bank 0. Pads count from there in the order the hardware numbers them. */
  baseNote: number;
  /** Pads per bank. */
  pads: number;
  /**
   * How a hit says which bank it belongs to:
   *   offset   bank n plays notes baseNote + n·size … (the MPC habit: 36, 52, 68)
   *   channel  every bank plays the same notes, on its own MIDI channel (0-based, as in the byte)
   *   none     the controller changes banks without telling anyone; everything is bank 0
   */
  bank: { by: "offset"; size: number } | { by: "channel"; channels: readonly [number, number, number] } | { by: "none" };
  /**
   * The endless knobs: CC firstCC … firstCC + count - 1. `mode` is how they all encode a turn
   * unless `modes` names one for a knob. It is CONFIGURED (the parent's setting, measured once
   * with /admin's MIDI monitor), never guessed from the values as they arrive: a guess made
   * mid-turn would jump the sound.
   */
  knobs: { firstCC: number; count: number; mode: KnobMode; modes?: readonly KnobMode[] };
  /**
   * The six keys. They send a CC with a value above zero, one number for a short press and
   * another for a long one, and no release (measured on the JP-MINI, research/12 §4).
   */
  buttons: { short: readonly number[]; long: readonly number[] };
}

/**
 * THE JP-1's MAP — A GUESS until the hardware arrives. Change it here and only here; the tests
 * in midi.test.ts say what each field does. docs/research/12-jp1-midi.md has what is known (the
 * pads match the sister JP-MINI's measured map) and the checklist to run on arrival.
 *
 * - The name: the JP-MINI reports its maker as KUWEE, so that is matched too.
 *
 * - Pads on notes 36–51 is the General MIDI drum convention almost every pad controller ships
 *   with (36 is the kick), and pad 0 is the bottom-left, where a drummer's hand expects it.
 * - Banks at a note offset of 16 (36, 52, 68) is the MPC convention. If the JP-1 changes banks
 *   by channel instead, switch `bank` to `{ by: "channel", channels: [...] }`; if it sends the
 *   same notes whatever bank its LEDs show, `{ by: "none" }`, and the bank has to be chosen on
 *   screen instead.
 * - Knobs on CC 70–77 as plain 0..127 values. Endless knobs often send relative steps instead;
 *   turn one slowly and watch /admin's MIDI monitor: values clustered at 1 and 127 mean `twos`,
 *   at 63 and 65 mean `offset`, at 1 and 65 mean `sign`. The parent sets it per knob in /admin
 *   (`studioKnobs`), which reaches here through `withKnobModes`.
 * - The six keys: the JP-MINI's three send CC 22–24 short and 27–29 long. Six keys cannot use
 *   both ranges as they are, so 22–27 and 28–33 is a guess of the same shape. Nothing listens
 *   to them yet; they are logged, and the monitor shows what they really send.
 */
export const PAD_MAP: PadMap = {
  namePattern: /jp-?1|jamjum|kuwee/i,
  baseNote: 36,
  pads: 16,
  bank: { by: "offset", size: 16 },
  knobs: { firstCC: 70, count: 8, mode: "absolute" },
  buttons: { short: [22, 23, 24, 25, 26, 27], long: [28, 29, 30, 31, 32, 33] },
};

export const isKnobMode = (x: unknown): x is KnobMode => (KNOB_MODES as readonly unknown[]).includes(x);

/** The map with each knob's configured encoding. Anything that is not an encoding is absolute. */
export function withKnobModes(map: PadMap, modes: readonly unknown[] | null | undefined): PadMap {
  const each = Array.from({ length: map.knobs.count }, (_, i) => (isKnobMode(modes?.[i]) ? modes![i] as KnobMode : "absolute"));
  return { ...map, knobs: { ...map.knobs, modes: each } };
}

const BANKS = 3;

/** Binary helper frames → messages. A frame that is not whole 4-byte messages is refused whole. */
export function decodeFrames(bytes: Uint8Array): RawMidi[] {
  if (bytes.length === 0 || bytes.length % 4 !== 0) return [];
  const out: RawMidi[] = [];
  for (let i = 0; i < bytes.length; i += 4) {
    const status = bytes[i + 1];
    if (status < 0x80 || status >= 0xf0) continue;   // the helper sends channel messages only
    out.push({ device: bytes[i], status, data1: bytes[i + 2] & 0x7f, data2: bytes[i + 3] & 0x7f });
  }
  return out;
}

/** The helper's device list. Anything malformed is an empty list: no devices, not an error. */
export function decodeDeviceList(text: string): MidiDevice[] {
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return []; }
  const list = (parsed as { devices?: unknown } | null)?.devices;
  if (!Array.isArray(list)) return [];
  const out: MidiDevice[] = [];
  for (const d of list) {
    if (!d || typeof d !== "object") continue;
    const { index, id, name, card, port } = d as Record<string, unknown>;
    if (!Number.isInteger(index)) continue;
    const sid = String(id ?? "");
    out.push({
      index: index as number, id: sid, name: String(name ?? ""),
      // A helper from before it reported cables sent no card: the id without its
      // "-device-subdevice" tail is the card.
      card: typeof card === "string" && card ? card : sid.replace(/-\d+-\d+$/, ""),
      port: typeof port === "string" ? port : "",
    });
  }
  return out;
}

export const roleOf = (name: string, map: PadMap = PAD_MAP): Role => (map.namePattern.test(name) ? "pads" : "keys");

/** Which pad a note-on from the pad controller is, or null if it is none of them. */
export function padOf(channel: number, note: number, map: PadMap = PAD_MAP): { bank: Bank; index: number } | null {
  const rel = note - map.baseNote;
  if (rel < 0) return null;
  const b = map.bank;
  if (b.by === "offset") {
    const bank = Math.floor(rel / b.size), index = rel % b.size;
    return bank < BANKS && index < map.pads ? { bank: bank as Bank, index } : null;
  }
  if (rel >= map.pads) return null;
  if (b.by === "none") return { bank: 0, index: rel };
  const bank = b.channels.indexOf(channel);
  return bank < 0 ? null : { bank: bank as Bank, index: rel };
}

/** A control change from the pad controller, as a knob event, or null if it is no knob. */
export function knobEvent(cc: number, raw: number, map: PadMap = PAD_MAP): StudioEvent | null {
  const index = cc - map.knobs.firstCC;
  if (index < 0 || index >= map.knobs.count) return null;
  const mode = map.knobs.modes?.[index] ?? map.knobs.mode;
  if (mode === "absolute") return { kind: "knob", index, value: raw / 127 };
  const delta = mode === "twos" ? (raw < 64 ? raw : raw - 128)
    : mode === "offset" ? raw - 64
    : raw < 64 ? raw : -(raw - 64);
  return delta === 0 ? null : { kind: "knob", index, delta };
}

/** A control change from the pad controller, as a press of one of its six keys, or null. */
export function buttonEvent(cc: number, raw: number, map: PadMap = PAD_MAP): StudioEvent | null {
  if (raw === 0) return null;   // a release, if one is ever sent, is not a second press
  const short = map.buttons.short.indexOf(cc);
  if (short >= 0) return { kind: "button", index: short, long: false };
  const long = map.buttons.long.indexOf(cc);
  return long >= 0 ? { kind: "button", index: long, long: true } : null;
}

/**
 * The stateful part: which device is which, and which keys are held down.
 *
 * It remembers held keys so that a keyboard pulled out mid-chord, or a dropped connection, can
 * let go of them. A note-off that never arrives would otherwise drone until the page reloads,
 * and a four-year-old will pull a USB cable out mid-chord.
 */
/**
 * The JP-MINI sends every pad hit on two of its three USB MIDI cables, ~9 ms apart (research/12),
 * and the helper reads every cable, so the same hit arrives twice. The same message from another
 * cable of the same card within this window is that echo, not a second hit — a child cannot hit
 * one pad twice in 30 ms. "The same card" is what the helper's list says (`card`), so two pad
 * controllers are never each other's echo.
 */
export const ECHO_MS = 30;

export class MidiRouter {
  readonly #map: PadMap;
  #roles = new Map<number, Role>();
  #cards = new Map<number, string>();
  /** `card:what` → when that message last counted, and from which cable. */
  #lastHit = new Map<string, { at: number; device: number }>();
  /** device index → held notes */
  #held = new Map<number, Set<number>>();

  constructor(map: PadMap = PAD_MAP) {
    this.#map = map;
  }

  /** A new device list. Returns the key releases for any keyboard that has gone. */
  devices(list: MidiDevice[]): StudioEvent[] {
    const present = new Set(list.map((d) => d.index));
    const out: StudioEvent[] = [];
    for (const index of [...this.#held.keys()]) {
      if (!present.has(index)) out.push(...this.#release(index));
    }
    this.#roles = new Map(list.map((d) => [d.index, roleOf(d.name, this.#map)]));
    this.#cards = new Map(list.map((d) => [d.index, d.card ?? d.id]));
    return out;
  }

  /** Releases for every held key on every device. For a lost connection. */
  releaseAll(): StudioEvent[] {
    return [...this.#held.keys()].flatMap((i) => this.#release(i));
  }

  message(m: RawMidi, now: number = performance.now()): StudioEvent[] {
    const role = this.#roles.get(m.device) ?? "keys";
    const type = m.status & 0xf0, channel = m.status & 0x0f;
    const on = type === 0x90 && m.data2 > 0;
    const off = type === 0x80 || (type === 0x90 && m.data2 === 0);

    if (role === "pads") {
      if (on) {
        const pad = padOf(channel, m.data1, this.#map);
        if (!pad) return [];
        if (this.#echo(m.device, `p:${pad.bank}:${pad.index}`, now)) return [];
        return [{ kind: "pad", ...pad, velocity: m.data2 / 127 }];
      }
      if (type === 0xb0) {
        const e = knobEvent(m.data1, m.data2, this.#map) ?? buttonEvent(m.data1, m.data2, this.#map);
        // A relative knob's step and a key's press are doubled by an echo just as a hit is.
        if (!e || this.#echo(m.device, `c:${channel}:${m.data1}:${m.data2}`, now)) return [];
        return [e];
      }
      return [];   // pads are one-shots: letting go means nothing
    }

    if (on) {
      let held = this.#held.get(m.device);
      if (!held) this.#held.set(m.device, (held = new Set()));
      held.add(m.data1);
      return [{ kind: "key", note: m.data1, velocity: m.data2 / 127, on: true }];
    }
    if (off) {
      const held = this.#held.get(m.device);
      if (!held?.delete(m.data1)) return [];
      return [{ kind: "key", note: m.data1, velocity: 0, on: false }];
    }
    return [];
  }

  /** Whether this is the echo, on a sibling cable, of a message that already counted. */
  #echo(device: number, what: string, now: number): boolean {
    const key = `${this.#cards.get(device) ?? device}:${what}`;
    const last = this.#lastHit.get(key);
    if (last && last.device !== device && now - last.at < ECHO_MS) return true;
    this.#lastHit.set(key, { at: now, device });
    return false;
  }

  #release(index: number): StudioEvent[] {
    const held = this.#held.get(index);
    this.#held.delete(index);
    return [...(held ?? [])].map((note) => ({ kind: "key", note, velocity: 0, on: false }) as const);
  }
}
