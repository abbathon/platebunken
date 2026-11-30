import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeConnect, encodeLength, encodePublish, encodeSubscribe, parsePublish, readPackets, topicMatches } from "./mqtt.ts";

const hex = (b: Buffer) => b.toString("hex");

test("the remaining length is the MQTT spec's variable-length encoding", () => {
  // The spec's own boundaries: 0, 127 | 128, 16 383 | 16 384.
  assert.equal(hex(encodeLength(0)), "00");
  assert.equal(hex(encodeLength(127)), "7f");
  assert.equal(hex(encodeLength(128)), "8001");
  assert.equal(hex(encodeLength(16_383)), "ff7f");
  assert.equal(hex(encodeLength(16_384)), "808001");
});

test("CONNECT carries MQTT 3.1.1, a clean session, a retained last will and the login", () => {
  const b = encodeConnect({ clientId: "c", username: "u", password: "p", keepaliveS: 60, will: { topic: "s", payload: "off", retain: true } });
  assert.equal(hex(b),
    "10" + "1b" +                 // CONNECT, 27 bytes follow
    "00044d515454" + "04" +       // "MQTT", level 4
    "e6" +                        // user, password, will retain, will, clean session
    "003c" +                      // keep alive 60
    "000163" +                    // client id "c"
    "000173" + "00036f6666" +     // will "s" → "off"
    "000175" + "000170");         // "u", "p"
});

test("a retained QoS 0 PUBLISH has no packet id, and reads back as it was sent", () => {
  const b = encodePublish("a/b", "hi", true);
  assert.equal(hex(b), "31" + "07" + "0003612f62" + "6869");
  const { packets, rest } = readPackets(b);
  assert.equal(rest.length, 0);
  assert.deepEqual(parsePublish(packets[0]), { topic: "a/b", payload: "hi", packetId: null });
});

test("SUBSCRIBE asks for QoS 0 on every filter", () => {
  assert.equal(hex(encodeSubscribe(1, ["x/+"])), "82" + "08" + "0001" + "0003782f2b" + "00");
});

test("packets split across reads are kept until they are whole", () => {
  const two = Buffer.concat([encodePublish("t", "one", false), Buffer.from([0xd0, 0x00])]); // + PINGRESP
  const first = readPackets(two.subarray(0, 4));
  assert.equal(first.packets.length, 0);
  const second = readPackets(Buffer.concat([first.rest, two.subarray(4)]));
  assert.deepEqual(second.packets.map((p) => p.type), [3, 13]);
  assert.equal(second.rest.length, 0);
});

test("a QoS 1 PUBLISH from the broker gives up its packet id, to be acknowledged", () => {
  const body = Buffer.from("0001740007" + "6f6b", "hex"); // topic "t", id 7, "ok"
  assert.deepEqual(parsePublish({ type: 3, flags: 0b0010, body }), { topic: "t", payload: "ok", packetId: 7 });
});

test("topic filters: + is one level, # is the rest", () => {
  assert.ok(topicMatches("platebunken/+/alarm/set/+", "platebunken/kid/alarm/set/time"));
  assert.ok(!topicMatches("platebunken/+/alarm/set/+", "platebunken/kid/alarm/set/time/x"));
  assert.ok(!topicMatches("platebunken/+/alarm/set/+", "platebunken/kid/alarm/state"));
  assert.ok(topicMatches("platebunken/#", "platebunken/kid/alarm/state"));
});
