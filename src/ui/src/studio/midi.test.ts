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
  PAD_MAP, MidiRouter, decodeDeviceList, decodeFrames, knobEvent, padOf, roleOf, type PadMap,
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
    [{ index: 0, id: "JP1", name: "JAMJUM JP-1" }, { index: 1, id: "A50", name: "PSS-A50" }],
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
  assert.deepEqual(knobEvent(70, 127, PAD_MAP), { kind: "knob", index: 0, value: 1 });
  assert.deepEqual(knobEvent(77, 0, PAD_MAP), { kind: "knob", index: 7, value: 0 });
  assert.equal(knobEvent(78, 10, PAD_MAP), null);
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

test("a pad hit is a pad event with velocity 0..1; letting go of a pad is nothing", () => {
  const r = router();
  assert.deepEqual(r.message({ device: 0, status: 0x90, data1: 36, data2: 127 }), [{ kind: "pad", bank: 0, index: 0, velocity: 1 }]);
  assert.deepEqual(r.message({ device: 0, status: 0x80, data1: 36, data2: 0 }), []);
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
  assert.deepEqual(r.message({ device: 0, status: 0xb0, data1: 70, data2: 0 }), [{ kind: "knob", index: 0, value: 0 }]);
  assert.deepEqual(r.message({ device: 1, status: 0xb0, data1: 70, data2: 0 }), []);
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
  assert.deepEqual(r.releaseAll(), [], "and they are not released twice");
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

test("a hit echoed on a second port of the same pads is played once", () => {
  const r = new MidiRouter();
  r.devices([{ index: 0, id: "JP1", name: "JP-1" }, { index: 1, id: "JP1-1", name: "JP-1 (1)" }]);
  const hit = (device: number, at: number) => r.message({ device, status: 0x99, data1: 36, data2: 100 }, at);
  assert.equal(hit(0, 1000).length, 1);
  assert.equal(hit(1, 1009).length, 0, "the same hit, 9 ms later on port 1");
  assert.equal(hit(1, 1200).length, 1, "a real second hit, played from either port");
  assert.equal(hit(0, 1201).length, 0);
});

test("the same pad hit fast on one port is two hits, and other pads are never echoes", () => {
  const r = new MidiRouter();
  r.devices([{ index: 0, id: "JP1", name: "JP-1" }, { index: 1, id: "JP1-1", name: "JP-1 (1)" }]);
  assert.equal(r.message({ device: 0, status: 0x99, data1: 36, data2: 100 }, 0).length, 1);
  assert.equal(r.message({ device: 0, status: 0x99, data1: 36, data2: 100 }, 10).length, 1);
  assert.equal(r.message({ device: 1, status: 0x99, data1: 37, data2: 100 }, 12).length, 1);
});
