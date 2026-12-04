/**
 * The studio's microphone: which one it is, how it is opened and let go, and the record held
 * quiet while a game listens.
 *
 * The opening is the part that leaked: `getUserMedia` takes its time, and a game stopped
 * before it answered left the microphone open and its listener running over the next game.
 *
 *   node --test src/ui/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { MIC_HOLD_MS, gameClaim, inputLister, micConstraints, openMic, pickMic, type InputDevice, type MicDeps } from "./mic.ts";

const input = (label: string, deviceId = label.toLowerCase().replace(/\W+/g, "-")): InputDevice => ({ kind: "audioinput", label, deviceId });

// What Chromium lists on the kiosk under pipewire-pulse: an alias, the laptop's own card, the USB mic.
const DEFAULT = input("Default", "default");
const INTERNAL = input("Built-in Audio Analog Stereo");
const USB = input("MIC VOX Mono");

test("the laptop's own microphone is not the studio's microphone", () => {
  // It is switched off at the mixer on the kiosk (the base role), so a game shown for it
  // would be a bird that never hears him.
  assert.equal(pickMic([DEFAULT, INTERNAL], ""), null);
  assert.equal(pickMic([DEFAULT, input("HDA Intel PCH: ALC3268 Analog (hw:0,0)")], ""), null);
  assert.equal(pickMic([DEFAULT, input("Internal Microphone")], ""), null);
  assert.equal(pickMic([], ""), null);
});

test("left to itself it takes the plugged-in microphone, never the default alias", () => {
  assert.equal(pickMic([DEFAULT, INTERNAL, USB], "")?.deviceId, USB.deviceId);
  assert.equal(pickMic([USB, INTERNAL], "")?.deviceId, USB.deviceId);
});

test("a device that says USB is taken before one that does not", () => {
  const other = input("Some Capture Card"), usb = input("USB Audio Device Mono");
  assert.equal(pickMic([DEFAULT, other, usb], "")?.deviceId, usb.deviceId);
});

test("a device with no label cannot be told apart, so it is not taken", () => {
  // Labels are empty until the page may use the microphone (the kiosk's policy allows it).
  assert.equal(pickMic([input("", "abc")], ""), null);
});

test("the parent's choice is found by part of its name, whatever the case, or by its id", () => {
  assert.equal(pickMic([DEFAULT, INTERNAL, USB], "mic vox")?.deviceId, USB.deviceId);
  assert.equal(pickMic([DEFAULT, INTERNAL, USB], USB.deviceId)?.deviceId, USB.deviceId);
  // The parent may choose the built-in one on purpose.
  assert.equal(pickMic([DEFAULT, INTERNAL, USB], "Built-in")?.deviceId, INTERNAL.deviceId);
});

test("a chosen microphone that is not plugged in is no microphone, not some other one", () => {
  assert.equal(pickMic([DEFAULT, INTERNAL, USB], "Scarlett"), null);
});

test("only inputs are microphones", () => {
  assert.equal(pickMic([{ kind: "audiooutput", label: "MIC VOX Mono", deviceId: "x" }], ""), null);
});

test("the microphone is asked for by id, with no automatic gain and no noise suppression", () => {
  const c = micConstraints("abc").audio;
  assert.deepEqual(c.deviceId, { exact: "abc" });
  assert.equal(c.autoGainControl, false);
  assert.equal(c.noiseSuppression, false);
});

// ── opening and letting go ──────────────────────────────────────

function rig(opts: { sourceThrows?: boolean } = {}) {
  const log: string[] = [];
  let resolve!: (s: unknown) => void, reject!: (e: Error) => void;
  const frames = new Map<number, () => void>();
  let seq = 0;
  const track = { stop: () => log.push("track.stop") };
  const stream = { getTracks: () => [track, track] };
  const asked: unknown[] = [];
  const deps: MicDeps = {
    getUserMedia: (c) => { asked.push(c); return new Promise((res, rej) => { resolve = res as never; reject = rej; }) as never; },
    context: () => ({
      createMediaStreamSource: () => {
        if (opts.sourceThrows) throw new Error("the context is closed");
        log.push("source");
        return { connect: () => log.push("connect"), disconnect: () => log.push("disconnect") };
      },
      createAnalyser: () => ({
        fftSize: 0,
        getFloatTimeDomainData: (buf: Float32Array) => buf.fill(0.5),
      }),
    }) as never,
    requestFrame: (fn) => { frames.set(++seq, fn); return seq; },
    cancelFrame: (id) => { frames.delete(id); },
  };
  const frame = () => { for (const [id, fn] of [...frames]) { frames.delete(id); fn(); } };
  return { deps, log, asked, frames, frame, answer: () => resolve(stream), refuse: () => reject(new Error("no")) };
}
const settle = () => new Promise<void>((r) => setImmediate(r));

test("an opened microphone reports its level, frame by frame, and is never played out", async () => {
  const r = rig();
  const levels: number[] = [];
  const stop = openMic(r.deps, "abc", (v) => levels.push(v));
  assert.deepEqual(r.asked, [micConstraints("abc")]);
  r.answer();
  await settle();
  r.frame(); r.frame();
  assert.equal(levels.length, 2);
  assert.ok(Math.abs(levels[0] - 0.5) < 1e-6);
  assert.deepEqual(r.log, ["source", "connect"], "connected to the analyser and to nothing else");
  stop();
  assert.deepEqual(r.log.slice(2), ["disconnect", "track.stop", "track.stop"]);
  assert.equal(r.frames.size, 0);
});

test("stopped before the microphone answered: it is let go at once, and nothing ever listens", async () => {
  const r = rig();
  const levels: number[] = [];
  const stop = openMic(r.deps, "abc", (v) => levels.push(v));
  stop();
  r.answer();
  await settle();
  assert.deepEqual(r.log, ["track.stop", "track.stop"], "the stream is stopped, and no node is made");
  assert.equal(r.frames.size, 0);
  r.frame();
  assert.deepEqual(levels, []);
});

test("a context that closed meanwhile does not leak the microphone", async () => {
  const r = rig({ sourceThrows: true });
  const stop = openMic(r.deps, "abc", () => assert.fail("nothing to hear"));
  r.answer();
  await settle();
  assert.deepEqual(r.log, ["track.stop", "track.stop"]);
  assert.equal(r.frames.size, 0);
  stop();   // and stopping afterwards is harmless
  assert.equal(r.log.length, 2);
});

test("a frame already on its way when the game stops reports nothing", async () => {
  const r = rig();
  const levels: number[] = [];
  const stop = openMic(r.deps, "abc", (v) => levels.push(v));
  r.answer();
  await settle();
  const pending = [...r.frames.values()];
  stop();
  for (const fn of pending) fn();   // the browser may still run it
  assert.deepEqual(levels, []);
  assert.equal(r.frames.size, 0, "and it does not ask for another");
});

test("a microphone that is refused, or a studio that is gone, is just no microphone", async () => {
  const r = rig();
  const stop = openMic(r.deps, "abc", () => assert.fail("nothing to hear"));
  r.refuse();
  await settle();
  stop();
  assert.deepEqual(r.log, []);
  const gone = rig();
  gone.deps.context = () => null;
  openMic(gone.deps, "abc", () => {})();
  assert.deepEqual(gone.asked, []);
});

test("stopping twice lets go once", async () => {
  const r = rig();
  const stop = openMic(r.deps, "abc", () => {});
  r.answer();
  await settle();
  stop(); stop();
  assert.equal(r.log.filter((x) => x === "track.stop").length, 2);
});

// ── the record, held while a game listens ───────────────────────

test("while a game listens the server is told so, at once and again and again, and then that it is over", () => {
  const sent: unknown[] = [];
  let tick: (() => void) | null = null, every = 0;
  let n = 0;
  const hold = gameClaim("mic", {
    send: (b) => sent.push(b),
    newRun: () => `run-${++n}`,
    setInterval: (fn, ms) => { tick = fn; every = ms; return 7; },
    clearInterval: (id) => { assert.equal(id, 7); tick = null; },
  });
  hold.stop();
  assert.deepEqual(sent, [], "nothing to end");
  hold.start();
  hold.start();
  assert.deepEqual(sent, [{ playing: true, game: "mic", run: "run-1" }]);
  assert.equal(hold.on, true);
  assert.equal(hold.run, "run-1");
  assert.equal(every, MIC_HOLD_MS);
  tick!();
  assert.deepEqual(sent[1], { playing: true, game: "mic", run: "run-1" }, "a microphone game counts as him playing");
  hold.stop();
  assert.deepEqual(sent[2], { playing: false, game: "none", run: "run-1" }, "the end names the run it ends");
  assert.equal(tick, null);
  assert.equal(hold.on, false);
  assert.equal(hold.run, null);
});

test("every game run has its own id, so the server can drop a late claim from one that is over", () => {
  const sent: { run?: string }[] = [];
  let n = 0;
  const hold = gameClaim("mic", { send: (b) => sent.push(b), newRun: () => `run-${++n}`, setInterval: () => 1, clearInterval: () => {} });
  hold.start(); hold.stop(); hold.start(); hold.stop();
  assert.deepEqual(sent.map((b) => b.run), ["run-1", "run-1", "run-2", "run-2"]);
});

test("Plata venter's claim says whether he is playing at the start, and its heartbeat says nothing about him", () => {
  const sent: unknown[] = [];
  let tick: (() => void) | null = null;
  const hold = gameClaim("venter", { send: (b) => sent.push(b), newRun: () => "r", setInterval: (fn) => { tick = fn; return 1; }, clearInterval: () => { tick = null; } });
  hold.start(false);
  assert.deepEqual(sent[0], { playing: false, game: "venter", run: "r" });
  tick!();
  assert.deepEqual(sent[1], { game: "venter", run: "r" }, "a heartbeat, not a report");
  hold.stop();
  assert.deepEqual(sent[2], { playing: false, game: "none", run: "r" });
});

test("a run id is short and unguessable enough by default", () => {
  const hold = gameClaim("mic", { send: () => {}, setInterval: () => 1, clearInterval: () => {} });
  hold.start();
  assert.match(hold.run ?? "", /^[\w-]{8,64}$/);
  hold.stop();
});

// ── the list of inputs, with names ──────────────────────────────

function fakeMedia(opts: { grant: boolean }) {
  const log: string[] = [];
  let granted = false;
  const unnamed = [{ kind: "audioinput", label: "", deviceId: "" }];
  const named = [DEFAULT, INTERNAL, USB];
  return {
    log,
    media: {
      async enumerateDevices() { log.push("enumerate"); return granted ? named : unnamed; },
      async getUserMedia(c: { audio: true }) {
        log.push(`getUserMedia ${JSON.stringify(c)}`);
        if (!opts.grant) throw new Error("NotAllowedError");
        granted = true;
        return { getTracks: () => [{ stop: () => log.push("track.stop") }] };
      },
    },
  };
}

test("before any permission the inputs have no names, so the microphone is opened once, let go, and listed again", async () => {
  const f = fakeMedia({ grant: true });
  const list = inputLister(f.media);
  const got = await list();
  assert.deepEqual(f.log, ["enumerate", 'getUserMedia {"audio":true}', "track.stop", "enumerate"]);
  assert.equal(pickMic(got, "")?.deviceId, USB.deviceId);
  f.log.length = 0;
  await list();
  assert.deepEqual(f.log, ["enumerate"], "names are there now: nothing is opened again");
});

test("a refused microphone is asked for once, and the nameless list is what there is", async () => {
  const f = fakeMedia({ grant: false });
  const list = inputLister(f.media);
  assert.equal(pickMic(await list(), ""), null);
  f.log.length = 0;
  await list();
  assert.deepEqual(f.log, ["enumerate"], "not asked again on every plug");
});
