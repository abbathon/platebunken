/**
 * How loud a video is, and what is done about it (videoLoudness.ts): ffmpeg's log read as it is
 * written, the gain that makes a video as loud as a record, and nothing kept from a bad reading.
 * With a real ffmpeg at hand (FFMPEG_BIN, or on the PATH) two made files are measured as well.
 *
 *   node --test src/server/videoLoudness.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { constants, tmpdir } from "node:os";
import { join } from "node:path";
import { runProc, type ProcOptions, type ProcResult } from "./proc.ts";
import {
  ASSUMED_LUFS, MAX_RAISE_DB, TARGET_LUFS, gainFor, loudnessArgs, measureLoudness, parseLoudness, readLoudness,
} from "./videoLoudness.ts";

const db = (gain: number) => 20 * Math.log10(gain);
const near = (a: number, b: number, by = 0.01) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

/** The end of a real log (ffmpeg 6.0), with the lines before it that also hold numbers and LUFS. */
const LOG = (i: string) => `Input #0, mov,mp4,m4a,3gp,3g2,mj2, from 'x.mp4':
  Metadata:
    title           : Integrated loudness: I: -1.0 LUFS
  Duration: 00:04:00.00, start: 0.000000, bitrate: 2165 kb/s
size=       0kB time=00:03:59.97 bitrate=N/A speed= 242x
[Parsed_ebur128_0 @ 0x6000031942c0] Summary:

  Integrated loudness:
    I:         ${i} LUFS
    Threshold: -20.0 LUFS

  Loudness range:
    LRA:         0.2 LU
    Threshold: -30.0 LUFS
    LRA low:   -10.1 LUFS
    LRA high:   -9.9 LUFS
`;

test("ffmpeg's log: the integrated loudness of the last summary, and nothing else in it", () => {
  assert.equal(parseLoudness(LOG("-10.0")), -10);
  assert.equal(parseLoudness(LOG(" -7.3")), -7.3);
  assert.equal(parseLoudness(LOG("  0.4")), 0.4, "louder than full scale is possible");
  assert.equal(parseLoudness(LOG("-70.0")), -70);
  assert.equal(parseLoudness(LOG(" -inf")), -70, "silence");
  assert.equal(parseLoudness(LOG("  nan")), -70);
  assert.equal(parseLoudness(""), null);
  assert.equal(parseLoudness("Stream map '0:a:0' matches no streams.\n"), null);
  assert.equal(parseLoudness(LOG("-10.0").split("    I:")[0]), null, "cut off");
});

test("the gain: loud down by all of it, quiet up by a little, unmeasured and silent as if loud", () => {
  assert.equal(gainFor(TARGET_LUFS), 1);
  near(db(gainFor(TARGET_LUFS + 6)), -6);
  near(db(gainFor(-3)), TARGET_LUFS + 3);
  near(db(gainFor(TARGET_LUFS - 3)), 3);
  near(db(gainFor(TARGET_LUFS - 20)), MAX_RAISE_DB);
  const assumed = gainFor(ASSUMED_LUFS);
  assert.ok(assumed < 1);
  for (const v of [null, NaN, -70, -Infinity]) assert.equal(gainFor(v), assumed, `${v}`);
});

test("the call: the sound only, nothing written, the token in a header and not in the address", () => {
  const a = loudnessArgs("http://jf.example/x", 'MediaBrowser Token="tok"');
  assert.equal(a[a.indexOf("-map") + 1], "0:a:0");
  assert.deepEqual(a.slice(-3), ["-f", "null", "-"]);
  assert.ok(a.indexOf("-headers") < a.indexOf("-i") && !a[a.indexOf("-i") + 1].includes("tok"));
  assert.ok(!loudnessArgs("/x.mp4").includes("-headers"));
});

test("measured at low priority and kept; a bad reading is an error and is not kept", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "pb-loud-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, "assets", "jf_a");
  let options: ProcOptions | null = null;
  const measure = (r: Partial<ProcResult>) => measureLoudness({
    run: async (_bin, _args, o) => { options = o; return { code: 0, stdout: "", stderr: "", timedOut: false, spawnError: null, ...r }; },
    ffmpegBin: "ffmpeg", input: "/x.mp4", dir,
  });
  await assert.rejects(measure({ code: 1, stderr: "Stream map '0:a:0' matches no streams.\n" }), /matches no streams/);
  await assert.rejects(measure({ code: null, timedOut: true }), /for lang tid/);
  await assert.rejects(measure({ stderr: "" }), /ingen lydmåling/);
  await assert.rejects(measure({ stderr: LOG("-70.0") }), /ingen lyd å måle/);
  // Seen on a stream that broke off (ffmpeg 6.0 on macOS, 9.1 on Alpine): exit 0, and a summary of what it had read.
  await assert.rejects(measure({ stderr: `Error demuxing input file 0: Input/output error\n${LOG("-12.0")}` }), /avbrutt/);
  await assert.rejects(measure({ stderr: `[in#0/mov,mp4,m4a,3gp,3g2,mj2 @ 0xffff9b0789c0] Error during demuxing: I/O error\n${LOG("-10.1")}` }), /avbrutt/);
  assert.equal(existsSync(dir), false);
  assert.equal(readLoudness(dir), null);
  assert.equal(await measure({ stderr: LOG("-8.2") }), -8.2);
  assert.equal(readLoudness(dir), -8.2);
  assert.equal(options!.lowPriority, true);
});

test("low priority is what the program gets", async () => {
  const r = await runProc(process.execPath, ["-e", "setTimeout(() => console.log(require('os').getPriority()), 150)"], { timeoutMs: 10_000, lowPriority: true });
  assert.equal(Number(r.stdout), constants.priority.PRIORITY_LOW, r.stderr);
});

const FFMPEG = process.env.FFMPEG_BIN || "ffmpeg";
const real = (await runProc(FFMPEG, ["-version"], { timeoutMs: 10_000 })).code === 0;

test("a real ffmpeg: a loud and a quiet file both end up within 1 LU of a record", { skip: !real && "no ffmpeg here" }, async (t) => {
  const root = mkdtempSync(join(tmpdir(), "pb-loud-real-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const ff = async (args: string[]) => {
    const r = await runProc(FFMPEG, ["-hide_banner", "-nostdin", "-loglevel", "error", "-y", ...args], { timeoutMs: 60_000 });
    assert.equal(r.code, 0, r.stderr);
  };
  // EBU R128's own reference: a 997 Hz sine at x dBFS in both channels reads x LUFS (BS.1770).
  for (const level of [-8, -18]) {
    const made = join(root, `${-level}.mp4`), played = join(root, `${-level}-played.mp4`);
    const amp = Math.pow(10, level / 20);
    await ff(["-f", "lavfi", "-i", `aevalsrc=${amp}*sin(2*PI*997*t)|${amp}*sin(2*PI*997*t):s=48000:d=12`, "-c:a", "aac", "-b:a", "160k", made]);
    const lufs = await measureLoudness({ run: runProc, ffmpegBin: FFMPEG, input: made, dir: join(root, `${level}`) });
    near(lufs, level, 0.5);
    await ff(["-i", made, "-af", `volume=${gainFor(lufs)}`, "-c:a", "aac", "-b:a", "160k", played]);
    near(await measureLoudness({ run: runProc, ffmpegBin: FFMPEG, input: played, dir: join(root, `${level}p`) }), TARGET_LUFS, 1);
  }
});
