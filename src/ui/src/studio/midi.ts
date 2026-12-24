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
 *                "device":0,"subdevice":0,"name":"<card name>","port":"<cable name>",
 *                "usb":"<vendor>:<product>"}]}
 *
 * What a device IS decides what its notes mean. The pads are found by name (`PAD_MAP.namePattern`)
 * and everything else is a keyboard: an unknown USB keyboard that plays notes is the right
 * guess for a child, and a pad controller that cannot be recognised is the one case to fix by
 * hand in the constant below.
 */

/** One complete MIDI channel message, as the helper sends it. */
export interface RawMidi { device: number; status: number; data1: number; data2: number }

/** One cable of a device. `card` is what its sibling cables share; `port` is the cable's own name; `usb` its "vendor:product", when the helper says. */
export interface MidiDevice { index: number; id: string; name: string; card?: string; port?: string; usb?: string }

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
  | { kind: "knob"; index: number; value: number; bank?: 1 | 2 }
  | { kind: "knob"; index: number; delta: number; bank?: 1 | 2 }
  /** He let go of a pad. Kits are one-shots and do not care; what is held does (holds.ts). */
  | { kind: "release"; bank: Bank; index: number }
  /** A firm press held on a pad (the JP-1's polyphonic aftertouch), 0..1, and which pad it is. */
  | { kind: "pressure"; value: number; bank: Bank; index: number }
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
   * mid-turn would jump the sound. `banks`: the controller's KNOB BANK moves the same eight
   * knobs to the next `count` CCs (up to `banks` of them); every bank turns the same eight.
   */
  knobs: { firstCC: number; count: number; mode: KnobMode; modes?: readonly KnobMode[]; banks?: number };
  /**
   * The keys. They send a CC with a value above zero; some send 0 on release, which is not a
   * press. `short[i]` is key i; `long` is for a controller with a separate long-press CC.
   */
  buttons: { short: readonly number[]; long: readonly number[] };
  /** The raw velocity that already counts as a full hit: a child rarely reaches 127. */
  velocityFull: number;
}

/**
 * THE JP-1's MAP, MEASURED on the real pad (kiosk-1, aseqdump, 2026-12-11; research/12 §7).
 * Change it here and only here; the tests in midi.test.ts say what each field does.
 *
 * - The name: USB reports "KUWEE Technology" / "JP-1 Pad".
 * - Pads: notes 36–51 on channel 10, pad 0 bottom-left, rows of four going up; PAD BANK moves
 *   them to 52–67 and 68–83 and sends nothing itself, so the bank is read from the note.
 * - Knobs: CC 30–37 on channel 1, plain 0..127 (absolute, clamped at both ends). KNOB BANK moves
 *   them to 38–45 and 46–53; each bank keeps its own value, so a knob may jump when he changes
 *   knob bank. All three banks turn the same eight knobs here.
 * - The keys (two columns of three): ‹ CC 19, BT CC 20, › CC 21 send 127 and then 0 on release;
 *   ▶ CC 22, ■ CC 23, ● CC 24 send 127 only. BT is the pad's Bluetooth key and is left out, so
 *   key i is: 0 ‹, 1 ›, 2 ▶, 3 ■, 4 ●.
 * - KNOB BANK, PAD BANK, FULL LEVEL, 16 LEVEL, SHIFT and NOTE REPEAT send no MIDI.
 * - Every message arrives on two of its three USB cables; the echo filter plays it once.
 */
export const PAD_MAP: PadMap = {
  namePattern: /jp-?1|jamjum|kuwee/i,
  baseNote: 36,
  pads: 16,
  bank: { by: "offset", size: 16 },
  knobs: { firstCC: 30, count: 8, mode: "absolute", banks: 3 },
  buttons: { short: [19, 21, 22, 23, 24], long: [] },
  // Measured: his firm hits were 100–119, a soft one 34–56 (2026-12-11).
  velocityFull: 105,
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
    const { index, id, name, card, port, usb } = d as Record<string, unknown>;
    if (!Number.isInteger(index)) continue;
    const sid = String(id ?? "");
    out.push({
      index: index as number, id: sid, name: String(name ?? ""),
      // A helper from before it reported cables sent no card: the id without its
      // "-device-subdevice" tail is the card.
      card: typeof card === "string" && card ? card : sid.replace(/-\d+-\d+$/, ""),
      port: typeof port === "string" ? port : "",
      ...(typeof usb === "string" && usb ? { usb: usb.toLowerCase() } : {}),
    });
  }
  return out;
}

export const roleOf = (name: string, map: PadMap = PAD_MAP): Role => (map.namePattern.test(name) ? "pads" : "keys");

/**
 * The FM-1 synth (docs/research/26-fm1-synth.md): by its USB number, whatever it calls itself, or by
 * its name from a helper that sends no number. To `roleOf` it is a keyboard like any other.
 */
export const SYNTH_USB = "4c4a:c755";
export const isSynth = (d: Pick<MidiDevice, "name" | "usb">): boolean => (d.usb ? d.usb === SYNTH_USB : /^fm-?1\b/i.test(d.name.trim()));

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
  const rel = cc - map.knobs.firstCC;
  if (rel < 0 || rel >= map.knobs.count * (map.knobs.banks ?? 1)) return null;
  const index = rel % map.knobs.count;
  // KNOB BANK 2 and 3 say which they are; bank 1 (the effects) says nothing, as before.
  const bank = Math.floor(rel / map.knobs.count) as 0 | 1 | 2;
  const tag = bank ? { bank } : {};
  const mode = map.knobs.modes?.[index] ?? map.knobs.mode;
  if (mode === "absolute") return { kind: "knob", index, value: raw / 127, ...tag };
  const delta = mode === "twos" ? (raw < 64 ? raw : raw - 128)
    : mode === "offset" ? raw - 64
    : raw < 64 ? raw : -(raw - 64);
  return delta === 0 ? null : { kind: "knob", index, delta, ...tag };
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
 *
 * A keyboard has the same rule for its notes (`#twice`): the synth can lay several sounds on one
 * key and may then send one press as several notes, on several channels.
 */
export const ECHO_MS = 30;

export class MidiRouter {
  readonly #map: PadMap;
  #roles = new Map<number, Role>();
  #cards = new Map<number, string>();
  /** `card:what` → when that message last counted, and from which cable. */
  #lastHit = new Map<string, { at: number; device: number }>();
  /** `card:note` → when that key last counted, and from which cable and channel. */
  #lastKey = new Map<string, { at: number; from: number }>();
  /** device index → held notes */
  #held = new Map<number, Set<number>>();
  /** The pads that are down, by the cable that counted the hit. */
  #pads = new Map<number, Map<string, { bank: Bank; index: number }>>();

  constructor(map: PadMap = PAD_MAP) {
    this.#map = map;
  }

  /** A new device list. Returns the key releases for any keyboard that has gone. */
  devices(list: MidiDevice[]): StudioEvent[] {
    const present = new Set(list.map((d) => d.index));
    const out: StudioEvent[] = [];
    for (const index of new Set([...this.#held.keys(), ...this.#pads.keys()])) {
      if (!present.has(index)) out.push(...this.#release(index));
    }
    this.#roles = new Map(list.map((d) => [d.index, roleOf(d.name, this.#map)]));
    this.#cards = new Map(list.map((d) => [d.index, d.card ?? d.id]));
    return out;
  }

  /** Releases for every held key on every device. For a lost connection. */
  releaseAll(): StudioEvent[] {
    return [...new Set([...this.#held.keys(), ...this.#pads.keys()])].flatMap((i) => this.#release(i));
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
        let down = this.#pads.get(m.device);
        if (!down) this.#pads.set(m.device, (down = new Map()));
        down.set(`${pad.bank}:${pad.index}`, pad);
        return [{ kind: "pad", ...pad, velocity: Math.min(1, m.data2 / (this.#map.velocityFull || 127)) }];
      }
      if (type === 0xa0) {
        if (this.#echo(m.device, `a:${m.data1}:${m.data2}`, now)) return [];
        const pad = padOf(channel, m.data1, this.#map);
        return pad ? [{ kind: "pressure", value: m.data2 / 127, ...pad }] : [];
      }
      if (type === 0xb0) {
        const e = knobEvent(m.data1, m.data2, this.#map) ?? buttonEvent(m.data1, m.data2, this.#map);
        // A relative knob's step and a key's press are doubled by an echo just as a hit is.
        if (!e || this.#echo(m.device, `c:${channel}:${m.data1}:${m.data2}`, now)) return [];
        return [e];
      }
      if (off) {
        // Every message comes on two cables, and the hit was counted on one of them: the pad is let
        // go once, whichever says so first.
        const pad = padOf(channel, m.data1, this.#map), key = pad && `${pad.bank}:${pad.index}`;
        if (!pad || !key) return [];
        let was = false;
        for (const down of this.#pads.values()) was = down.delete(key) || was;
        return was ? [{ kind: "release", ...pad }] : [];
      }
      return [];
    }

    if (on) {
      if (this.#twice(m.device, channel, m.data1, now)) return [];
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

  /**
   * Whether this note of a keyboard is a press that already counted: the same note, from the same
   * card, within ECHO_MS, and either from another channel or cable, or while the key is still down.
   * A key let go and pressed anew is always a new press, however fast: dropping that one would
   * leave a key that is down and silent.
   */
  #twice(device: number, channel: number, note: number, now: number): boolean {
    const key = `${this.#cards.get(device) ?? device}:${note}`, from = device * 16 + channel;
    const last = this.#lastKey.get(key);
    if (last && now - last.at < ECHO_MS && (last.from !== from || this.#held.get(device)?.has(note))) return true;
    this.#lastKey.set(key, { at: now, from });
    return false;
  }

  #release(index: number): StudioEvent[] {
    const held = this.#held.get(index);
    this.#held.delete(index);
    const down = this.#pads.get(index);
    this.#pads.delete(index);
    return [
      ...[...(held ?? [])].map((note) => ({ kind: "key", note, velocity: 0, on: false }) as const),
      ...[...(down?.values() ?? [])].map((pad) => ({ kind: "release", ...pad }) as const),
    ];
  }
}
