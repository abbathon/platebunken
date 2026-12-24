/**
 * What the pads and the keyboard mean.
 *
 * The JP-1 has not arrived, so its note numbers are a guess kept in one constant (`PAD_MAP`).
 * These tests pin down the decoding of the kiosk helper's frames and the mapping itself, so
 * that when the hardware does arrive the only thing that changes is that constant — and these
 * tests say exactly what each field of it does.
 *
 *   node --test src/ui/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ECHO_MS, PAD_MAP, MidiRouter, decodeDeviceList, decodeFrames, isSynth, knobEvent, padOf, roleOf, withKnobModes, type PadMap, type RawMidi,
} from "./midi.ts";

const frame = (...b: number[]) => new Uint8Array(b);
const map = (patch: Partial<PadMap> = {}): PadMap => ({ ...PAD_MAP, ...patch });

test("a 4-byte helper frame decodes to one message", () => {
  assert.deepEqual(decodeFrames(frame(2, 0x90, 60, 100)), [{ device: 2, status: 0x90, data1: 60, data2: 100 }]);
});

test("several messages in one frame are all decoded, and a ragged frame is refused whole", () => {
  assert.equal(decodeFrames(frame(0, 0x90, 60, 100, 0, 0x80, 60, 0)).length, 2);
  // A frame that is not a multiple of four is not something the helper sends: refuse it
  // rather than guess where the messages start.
  assert.deepEqual(decodeFrames(frame(0, 0x90, 60)), []);
  assert.deepEqual(decodeFrames(new Uint8Array(0)), []);
});

test("a frame whose status byte is not a status byte is skipped", () => {
  assert.deepEqual(decodeFrames(frame(0, 0x40, 60, 100)), []);
});

test("the device list is read, and anything malformed is an empty list, not an exception", () => {
  assert.deepEqual(
    decodeDeviceList('{"devices":[{"index":0,"id":"JP1","name":"JAMJUM JP-1"},{"index":1,"id":"A50","name":"PSS-A50"}]}'),
    [{ index: 0, id: "JP1", name: "JAMJUM JP-1", card: "JP1", port: "" }, { index: 1, id: "A50", name: "PSS-A50", card: "A50", port: "" }],
  );
  for (const bad of ["", "not json", "{}", '{"devices":7}', "null", '{"devices":[{"index":"x"}]}']) {
    assert.deepEqual(decodeDeviceList(bad), [], bad);
  }
});

test("the pads are found by name; everything else is a keyboard", () => {
  for (const name of ["JAMJUM JP-1", "JP1 MIDI 1", "jp-1", "Jamjum Pad"]) assert.equal(roleOf(name), "pads", name);
  for (const name of ["PSS-A50", "Scarlett 2i2 USB", "", "MPK mini"]) assert.equal(roleOf(name), "keys", name);
});

test("the default map: notes 36-51 are the sixteen pads of bank 1, bottom-left first", () => {
  assert.deepEqual(padOf(0, 36, PAD_MAP), { bank: 0, index: 0 });
  assert.deepEqual(padOf(0, 51, PAD_MAP), { bank: 0, index: 15 });
  assert.equal(padOf(0, 35, PAD_MAP), null);
});

test("by default the next banks follow at a note offset of sixteen", () => {
  assert.deepEqual(padOf(0, 52, PAD_MAP), { bank: 1, index: 0 });
  assert.deepEqual(padOf(0, 83, PAD_MAP), { bank: 2, index: 15 });
  assert.equal(padOf(0, 84, PAD_MAP), null);
});

test("the bank can come from the MIDI channel instead", () => {
  const m = map({ bank: { by: "channel", channels: [9, 10, 11] } });
  assert.deepEqual(padOf(9, 36, m), { bank: 0, index: 0 });
  assert.deepEqual(padOf(11, 40, m), { bank: 2, index: 4 });
  assert.equal(padOf(0, 36, m), null, "a channel that is no bank is not a pad");
  assert.equal(padOf(10, 52, m), null, "and only the sixteen base notes are pads");
});

test("or there is one bank, whatever the pads send", () => {
  const m = map({ bank: { by: "none" } });
  assert.deepEqual(padOf(5, 40, m), { bank: 0, index: 4 });
});

test("absolute knobs report a value 0..1; relative ones a signed step", () => {
  assert.deepEqual(knobEvent(30, 127, PAD_MAP), { kind: "knob", index: 0, value: 1 });
  assert.deepEqual(knobEvent(37, 0, PAD_MAP), { kind: "knob", index: 7, value: 0 });
  // KNOB BANK 2 and 3 (measured: CC 38–45, 46–53): the same eight knobs, saying which bank.
  assert.deepEqual(knobEvent(38, 127, PAD_MAP), { kind: "knob", index: 0, value: 1, bank: 1 });
  assert.deepEqual(knobEvent(53, 0, PAD_MAP), { kind: "knob", index: 7, value: 0, bank: 2 });
  assert.equal(knobEvent(54, 10, PAD_MAP), null);
  assert.equal(knobEvent(29, 10, PAD_MAP), null);
  assert.equal(knobEvent(69, 10, PAD_MAP), null);
  const twos = map({ knobs: { firstCC: 70, count: 8, mode: "twos" } });
  assert.deepEqual(knobEvent(70, 1, twos), { kind: "knob", index: 0, delta: 1 });
  assert.deepEqual(knobEvent(70, 127, twos), { kind: "knob", index: 0, delta: -1 });
  assert.deepEqual(knobEvent(70, 120, twos), { kind: "knob", index: 0, delta: -8 });
  const offset = map({ knobs: { firstCC: 70, count: 8, mode: "offset" } });
  assert.deepEqual(knobEvent(71, 65, offset), { kind: "knob", index: 1, delta: 1 });
  assert.deepEqual(knobEvent(71, 62, offset), { kind: "knob", index: 1, delta: -2 });
  const sign = map({ knobs: { firstCC: 70, count: 8, mode: "sign" } });
  assert.deepEqual(knobEvent(72, 3, sign), { kind: "knob", index: 2, delta: 3 });
  assert.deepEqual(knobEvent(72, 67, sign), { kind: "knob", index: 2, delta: -3 });
});

function router() {
  const r = new MidiRouter();
  r.devices([{ index: 0, id: "JP1", name: "JAMJUM JP-1" }, { index: 1, id: "A50", name: "PSS-A50" }]);
  return r;
}

test("a pad hit is a pad event with velocity 0..1; letting go of it says which, once", () => {
  const r = router();
  assert.deepEqual(r.message({ device: 0, status: 0x90, data1: 36, data2: 127 }), [{ kind: "pad", bank: 0, index: 0, velocity: 1 }]);
  assert.deepEqual(r.message({ device: 0, status: 0x80, data1: 36, data2: 0 }), [{ kind: "release", bank: 0, index: 0 }]);
  assert.deepEqual(r.message({ device: 0, status: 0x80, data1: 36, data2: 0 }), [], "the other cable says it again: once is enough");
});

test("a note outside the pad map, from the pads, is ignored rather than played as a key", () => {
  assert.deepEqual(router().message({ device: 0, status: 0x90, data1: 20, data2: 90 }), []);
});

test("the keyboard plays keys, on and off, whatever the note", () => {
  const r = router();
  assert.deepEqual(r.message({ device: 1, status: 0x90, data1: 36, data2: 64 }), [{ kind: "key", note: 36, velocity: 64 / 127, on: true }]);
  assert.deepEqual(r.message({ device: 1, status: 0x80, data1: 36, data2: 0 }), [{ kind: "key", note: 36, velocity: 0, on: false }]);
  // The helper turns note-on velocity 0 into note-off, but nothing should depend on that.
  r.message({ device: 1, status: 0x91, data1: 40, data2: 64 });
  assert.deepEqual(r.message({ device: 1, status: 0x91, data1: 40, data2: 0 }), [{ kind: "key", note: 40, velocity: 0, on: false }]);
});

test("a key let go that was never pressed is not reported", () => {
  assert.deepEqual(router().message({ device: 1, status: 0x80, data1: 50, data2: 0 }), []);
});

test("knobs come from the pads only; the keyboard's controllers are ignored", () => {
  const r = router();
  assert.deepEqual(r.message({ device: 0, status: 0xb0, data1: 30, data2: 0 }), [{ kind: "knob", index: 0, value: 0 }]);
  assert.deepEqual(r.message({ device: 1, status: 0xb0, data1: 30, data2: 0 }), []);
});

test("a device that is not in the list yet is treated as a keyboard", () => {
  // The helper sends the list first, so this is a race at worst. A sound is the better miss.
  const r = new MidiRouter();
  assert.deepEqual(r.message({ device: 4, status: 0x90, data1: 60, data2: 127 }), [{ kind: "key", note: 60, velocity: 1, on: true }]);
});

test("a keyboard that disappears lets go of every key it was holding", () => {
  // A held note whose note-off never arrives would drone until the page reloads.
  const r = router();
  r.message({ device: 1, status: 0x90, data1: 60, data2: 100 });
  r.message({ device: 1, status: 0x90, data1: 64, data2: 100 });
  r.message({ device: 0, status: 0x90, data1: 36, data2: 100 });
  const out = r.devices([{ index: 0, id: "JP1", name: "JAMJUM JP-1" }]);
  assert.deepEqual(out.map((e) => e.kind === "key" && e.note).sort(), [60, 64]);
  assert.ok(out.every((e) => e.kind === "key" && !e.on));
  assert.deepEqual(r.releaseAll(), [{ kind: "release", bank: 0, index: 0 }], "the keys are not released twice; the pad was still down");
});

test("losing the connection releases everything held, on every device", () => {
  const r = router();
  r.message({ device: 1, status: 0x90, data1: 60, data2: 100 });
  assert.deepEqual(r.releaseAll(), [{ kind: "key", note: 60, velocity: 0, on: false }]);
});

test("the same key pressed twice and let go once is let go", () => {
  const r = router();
  r.message({ device: 1, status: 0x90, data1: 60, data2: 100 });
  r.message({ device: 1, status: 0x90, data1: 60, data2: 100 });
  r.message({ device: 1, status: 0x80, data1: 60, data2: 0 });
  assert.deepEqual(r.releaseAll(), []);
});

test("a custom map reaches the router", () => {
  const r = new MidiRouter(map({ baseNote: 48, bank: { by: "none" } }));
  r.devices([{ index: 0, id: "JP1", name: "JP-1" }]);
  assert.deepEqual(r.message({ device: 0, status: 0x99, data1: 49, data2: 127 }), [{ kind: "pad", bank: 0, index: 1, velocity: 1 }]);
});

test("the JP-1 may report its maker's name, KUWEE", () => {
  assert.equal(roleOf("KUWEE JP-Mini"), "pads");
  assert.equal(roleOf("KUWEE"), "pads");
});

/** The helper's list for a pad controller with two USB MIDI cables, and a keyboard. */
const TWO_CABLES = '{"devices":[' +
  '{"index":0,"id":"JP1-0-0","card":"JP1","device":0,"subdevice":0,"name":"JP-1","port":"JP-1 MIDI 1"},' +
  '{"index":1,"id":"JP1-0-1","card":"JP1","device":0,"subdevice":1,"name":"JP-1","port":"JP-1 MIDI 2"},' +
  '{"index":2,"id":"A50-0-0","card":"A50","device":0,"subdevice":0,"name":"PSS-A50","port":""}]}';

test("the device list says which card each cable belongs to", () => {
  const list = decodeDeviceList(TWO_CABLES);
  assert.deepEqual(list.map((d) => d.card), ["JP1", "JP1", "A50"]);
  assert.equal(list[1].port, "JP-1 MIDI 2");
  // An older helper sent no card: the id's "-device-subdevice" tail is taken off, and no more.
  assert.equal(decodeDeviceList('{"devices":[{"index":0,"id":"JP1-0-2","name":"x"}]}')[0].card, "JP1");
  assert.equal(decodeDeviceList('{"devices":[{"index":0,"id":"JP-1","name":"x"}]}')[0].card, "JP-1");
});

test("a hit echoed on a second cable of the same pads is played once", () => {
  const r = new MidiRouter();
  r.devices(decodeDeviceList(TWO_CABLES));
  const hit = (device: number, at: number) => r.message({ device, status: 0x99, data1: 36, data2: 100 }, at);
  assert.equal(hit(0, 1000).length, 1);
  assert.equal(hit(1, 1009).length, 0, "the same hit, 9 ms later on cable 2");
  assert.equal(hit(1, 1200).length, 1, "a real second hit, played from either cable");
  assert.equal(hit(0, 1201).length, 0);
});

test("the same pad hit fast on one cable is two hits, and other pads are never echoes", () => {
  const r = new MidiRouter();
  r.devices(decodeDeviceList(TWO_CABLES));
  assert.equal(r.message({ device: 0, status: 0x99, data1: 36, data2: 100 }, 0).length, 1);
  assert.equal(r.message({ device: 0, status: 0x99, data1: 36, data2: 100 }, 10).length, 1);
  assert.equal(r.message({ device: 1, status: 0x99, data1: 37, data2: 100 }, 12).length, 1);
});

test("two pad controllers are two cards: the same pad on both is two hits", () => {
  const r = new MidiRouter();
  // The second card's id ends in a number, as ALSA names a second card of the same kind.
  r.devices(decodeDeviceList('{"devices":[' +
    '{"index":0,"id":"JP1-0-0","card":"JP1","device":0,"subdevice":0,"name":"JP-1"},' +
    '{"index":1,"id":"JP1_1-0-0","card":"JP1_1","device":0,"subdevice":0,"name":"JP-1"}]}'));
  assert.equal(r.message({ device: 0, status: 0x99, data1: 36, data2: 100 }, 0).length, 1);
  assert.equal(r.message({ device: 1, status: 0x99, data1: 36, data2: 100 }, 5).length, 1);
});

test("a knob or a key echoed on a second cable counts once", () => {
  const twos = map({ knobs: { firstCC: 70, count: 8, mode: "twos" } });
  const r = new MidiRouter(twos);
  r.devices(decodeDeviceList(TWO_CABLES));
  const turn = (device: number, at: number) => r.message({ device, status: 0xb0, data1: 70, data2: 1 }, at);
  // A fast turn: the same step again and again on cable 1, each echoed on cable 2.
  assert.deepEqual([turn(0, 0), turn(1, 9), turn(0, 12), turn(1, 21)].map((e) => e.length), [1, 0, 1, 0]);
  const press = (device: number, at: number) => r.message({ device, status: 0xb0, data1: 22, data2: 127 }, at);
  assert.deepEqual([press(0, 100), press(1, 109)].map((e) => e.length), [1, 0]);
});

test("each knob has its own encoding, and absolute is the default", () => {
  const m = withKnobModes(PAD_MAP, ["absolute", "twos", "offset", "sign", "nonsense", undefined]);
  assert.deepEqual(knobEvent(30, 64, m), { kind: "knob", index: 0, value: 64 / 127 });
  assert.deepEqual(knobEvent(31, 127, m), { kind: "knob", index: 1, delta: -1 });   // two's complement
  assert.deepEqual(knobEvent(31, 2, m), { kind: "knob", index: 1, delta: 2 });
  assert.deepEqual(knobEvent(32, 63, m), { kind: "knob", index: 2, delta: -1 });    // binary offset
  assert.deepEqual(knobEvent(32, 66, m), { kind: "knob", index: 2, delta: 2 });
  assert.deepEqual(knobEvent(33, 65, m), { kind: "knob", index: 3, delta: -1 });    // sign bit
  // Anything that is not an encoding, and every knob not named, is absolute: never a guess.
  for (const cc of [34, 35, 36, 37]) assert.ok("value" in knobEvent(cc, 10, m)!, String(cc));
  assert.deepEqual(PAD_MAP.knobs.modes, undefined, "the shared map is not changed");
});

test("a relative knob that reports no movement is nothing", () => {
  const m = withKnobModes(PAD_MAP, ["offset", "twos"]);
  assert.equal(knobEvent(30, 64, m), null);
  assert.equal(knobEvent(31, 0, m), null);
});

test("the keys are buttons, as measured: ‹ › ▶ ■ ●, BT left out, a release is no press", () => {
  const r = router();
  const cc = (n: number, v: number, at: number, device = 0) => r.message({ device, status: 0xb0, data1: n, data2: v }, at);
  assert.deepEqual([19, 21, 22, 23, 24].map((n, i) => cc(n, 127, 100 * i)), [0, 1, 2, 3, 4].map((index) => [{ kind: "button", index, long: false }]));
  // BT (CC 20) is the pad's Bluetooth key: nothing.
  assert.deepEqual(cc(20, 127, 600), []);
  // ‹ and › send 0 when let go: not a second press.
  assert.deepEqual(cc(19, 0, 700), []);
  // The keyboard's controllers are still nothing.
  assert.deepEqual(cc(22, 127, 800, 1), []);
});

test("a controller that is neither a knob nor a button is nothing", () => {
  assert.deepEqual(router().message({ device: 0, status: 0xb0, data1: 1, data2: 64 }, 0), []);
});

test("a hit at the JP-1's measured firm strength is full; a soft one about half", () => {
  const r = router();
  const hit = (v: number, at: number) => r.message({ device: 0, status: 0x99, data1: 36, data2: v }, at);
  assert.deepEqual(hit(105, 0), [{ kind: "pad", bank: 0, index: 0, velocity: 1 }]);
  assert.deepEqual(hit(127, 100), [{ kind: "pad", bank: 0, index: 0, velocity: 1 }]);
  const soft = hit(52, 200)[0] as { velocity: number };
  assert.ok(Math.abs(soft.velocity - 52 / 105) < 1e-9);
});

test("a firm press held on a pad is pressure, once, from the pads only", () => {
  const r = router();
  assert.deepEqual(r.message({ device: 0, status: 0xa9, data1: 36, data2: 127 }, 0), [{ kind: "pressure", value: 1, bank: 0, index: 0 }]);
  // Its echo on the sibling cable is nothing.
  r.devices([{ index: 0, id: "1-0-0", name: "JP-1 Pad MIDI 1", card: "1", port: "" }, { index: 2, id: "1-0-1", name: "JP-1 Pad MIDI 2", card: "1", port: "" }, { index: 1, id: "2-0-0", name: "PSS-A50", card: "2", port: "" }]);
  assert.deepEqual(r.message({ device: 0, status: 0xa9, data1: 36, data2: 90 }, 100), [{ kind: "pressure", value: 90 / 127, bank: 0, index: 0 }]);
  assert.deepEqual(r.message({ device: 2, status: 0xa9, data1: 36, data2: 90 }, 109), []);
  // A keyboard's aftertouch is nothing.
  assert.deepEqual(r.message({ device: 1, status: 0xa0, data1: 60, data2: 90 }, 200), []);
});

test("a pad that is down when the cable goes is let go", () => {
  const r = router();
  r.message({ device: 0, status: 0x90, data1: 40, data2: 90 });
  assert.deepEqual(r.releaseAll(), [{ kind: "release", bank: 0, index: 4 }]);
  assert.deepEqual(r.releaseAll(), []);
});

// ── the FM-1 synth (docs/research/26-fm1-synth.md) ───────────────────

/** The helper's list with the synth beside the pad controller of today. */
const SYNTH_LIST = '{"devices":[' +
  '{"index":0,"id":"Pad-0-0","card":"Pad","device":0,"subdevice":0,"name":"JP-1 Pad","port":"JP-1 Pad MIDI 1","usb":"574b:4450"},' +
  '{"index":1,"id":"Pad-0-1","card":"Pad","device":0,"subdevice":1,"name":"JP-1 Pad","port":"JP-1 Pad MIDI 2","usb":"574b:4450"},' +
  '{"index":2,"id":"FM1-0-0","card":"FM1","device":0,"subdevice":0,"name":"USB Composite Device","port":"FM-1 MIDI 1","usb":"4C4A:C755"}]}';

test("the synth is known by its USB number whatever its name, and by its name without a number", () => {
  assert.ok(isSynth(decodeDeviceList(SYNTH_LIST)[2]));
  assert.ok(isSynth({ name: "FM-1" }));
  assert.ok(isSynth({ name: "FM1" }));
  for (const d of [{ name: "JP-1 Pad", usb: "574b:4450" }, { name: "FM-1", usb: "1234:5678" }, { name: "PSS-A50" }, { name: "USB Composite Device" }, { name: "Scarlett 2i2 USB" }, { name: "FM-10" }, { name: "" }]) {
    assert.equal(isSynth(d), false, JSON.stringify(d));
  }
});

test("the synth is a keyboard under both its names, and the pads are still the pads", () => {
  assert.deepEqual(decodeDeviceList(SYNTH_LIST).map((d) => roleOf(d.name)), ["pads", "pads", "keys"]);
  assert.equal(roleOf("FM-1"), "keys");
  const r = new MidiRouter();
  r.devices(decodeDeviceList(SYNTH_LIST));
  assert.deepEqual(r.message({ device: 2, status: 0x90, data1: 53, data2: 100 }, 0), [{ kind: "key", note: 53, velocity: 100 / 127, on: true }]);
});

test("one press sent on two channels, or on two cables, of a keyboard is one note, and one letting go", () => {
  const r = new MidiRouter();
  r.devices(decodeDeviceList('{"devices":[{"index":0,"id":"FM1-0-0","card":"FM1","name":"FM-1"},{"index":1,"id":"FM1-0-1","card":"FM1","name":"FM-1"}]}'));
  const say = (device: number, status: number, at: number, note = 60) => r.message({ device, status, data1: note, data2: status >= 0x90 ? 100 : 0 }, at).map((e) => e.kind === "key" && (e.on ? "on" : "off"));
  assert.deepEqual([say(0, 0x90, 0), say(0, 0x91, 2), say(0, 0x92, 4)], [["on"], [], []], "three channels");
  assert.deepEqual([say(0, 0x80, 200), say(0, 0x81, 201), say(0, 0x82, 202)], [["off"], [], []]);
  assert.deepEqual([say(0, 0x90, 400), say(1, 0x90, 409)], [["on"], []], "two cables");
  assert.deepEqual([say(1, 0x80, 600), say(0, 0x80, 609)], [[], ["off"]], "it ends when the cable that counted says so");
  assert.deepEqual([say(0, 0x90, 800), say(0, 0x91, 803, 64)], [["on"], ["on"]], "another note is another note");
  assert.equal(r.releaseAll().length, 2);
});

test("a key let go and pressed again at once is always a new press: never a key that is down and silent", () => {
  const r = router();
  const say = (status: number, at: number) => r.message({ device: 1, status, data1: 60, data2: status >= 0x90 ? 100 : 0 }, at).length;
  assert.deepEqual([say(0x90, 0), say(0x80, 10), say(0x90, 20), say(0x80, 25)], [1, 1, 1, 1]);
  assert.deepEqual([say(0x90, 100), say(0x90, 100 + ECHO_MS)], [1, 1], "and after the window the same key counts anew");
});

/** What the router did before keyboards had an echo rule, for the devices of today: every hit and note, as it came. */
test("the pads and an ordinary keyboard give exactly what they gave before, however fast they are played", () => {
  const r = new MidiRouter();
  r.devices(decodeDeviceList(TWO_CABLES));
  // A run up the keys, a chord, and the same key as fast as a finger can (every 70 ms), all on one channel.
  let t = 0;
  const keys: [RawMidi, number][] = [];
  const press = (note: number, at: number, len: number) => keys.push([{ device: 2, status: 0x90, data1: note, data2: 90 }, at], [{ device: 2, status: 0x80, data1: note, data2: 0 }, at + len]);
  for (let n = 48; n <= 84; n++) press(n, (t += 12), 10);
  for (const n of [60, 64, 67]) press(n, t + 100, 400);
  for (let i = 0; i < 20; i++) press(72, t + 600 + i * 70, 35);
  keys.sort((a, b) => a[1] - b[1]);
  const got = keys.flatMap(([m, at]) => r.message(m, at));
  assert.equal(got.length, keys.length, "every press and every letting go, none swallowed");
  assert.deepEqual(got.map((e) => e.kind === "key" && [e.note, e.on]), keys.map(([m]) => [m.data1, m.status === 0x90]));
  // The pads: a roll, each hit on two cables 9 ms apart, as measured. One hit, one release each.
  const pads: string[] = [];
  for (let i = 0; i < 20; i++) {
    const at = 10_000 + i * 60;
    for (const [device, status, d] of [[0, 0x99, 0], [1, 0x99, 9], [0, 0x89, 30], [1, 0x89, 39]] as const) {
      pads.push(...r.message({ device, status, data1: 36 + (i % 16), data2: status === 0x99 ? 110 : 0 }, at + d).map((e) => e.kind));
    }
  }
  assert.deepEqual(pads, Array.from({ length: 20 }, () => ["pad", "release"]).flat());
});
