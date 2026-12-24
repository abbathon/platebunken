/**
 * The three banks of recordings made by scripts/studio-banks.ts (vehicles, the house, the
 * forest): every shipped file is the one in the ledger, may lie in a public repository, comes at
 * once, ends softly and is as loud as the kits beside it.
 *
 * Node cannot decode Opus. So the script measures each file after encoding, decoded again, and
 * writes the numbers beside the file's hash; here the hash says that the numbers are this file's.
 *
 *   node --test src/ui/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ASKED_FOR, FOREST_FILES, HOUSE_FILES, KITS, VEHICLE_FILES, loadSamples } from "./samples.ts";
import { STUDIO_SETS } from "../../../server/settings.ts";
import { PACK_PEAK } from "./packs.ts";
import { LOUDNESS, PEAK, RATE, loudness, measure, readLedger, shape } from "../../../../scripts/studio-banks.ts";

const DIR = fileURLToPath(new URL("../../public/studio/samples/", import.meta.url));
const PADS: Record<string, string[]> = { vehicles: VEHICLE_FILES, house: HOUSE_FILES, forest: FOREST_FILES };
const ledger = readLedger();
const shipped = Object.entries(ledger.banks).flatMap(([bank, b]) => b.sounds.map((s) => ({ ...s, path: `${bank}/${s.file}.ogg` })));

/** An Ogg/Opus file's channels and length, from its own header and its last page. */
function opus(b: Buffer): { channels: number; seconds: number } {
  const head = b.indexOf("OpusHead");
  assert.ok(head > 0, "not Ogg/Opus");
  const last = b.lastIndexOf("OggS");
  return { channels: b[head + 9], seconds: (Number(b.readBigInt64LE(last + 6)) - b.readUInt16LE(head + 10)) / 48000 };
}

test("the three banks stand last on bank 2: no kit that was there has moved", () => {
  assert.deepEqual(KITS[1], ["fun", "robots", "fx", "voices", "orchestra", "mine", "vehicles", "house", "forest"]);
});

test("none of the three is even fetched before the parent has said yes, and then only the one that was", async () => {
  assert.deepEqual([...ASKED_FOR], [...STUDIO_SETS], "/admin and the studio know the same sets");
  const real = globalThis.fetch, warn = console.warn;
  try {
    console.warn = () => {};
    for (const sets of [[], ["house"], ["vehicles", "house", "forest"], ["nonsense"]]) {
      const asked = new Set<string>(), got: string[] = [];
      globalThis.fetch = (async (url: string) => { asked.add(String(url).split("/").at(-2)!); return new Response(new Uint8Array(4)); }) as typeof fetch;
      const ctx = { decodeAudioData: async () => ({}) } as unknown as BaseAudioContext;
      await loadSamples(ctx, (x) => { if ("kit" in x) got.push(x.kit.name); }, sets).catch(() => {});
      const want = ASKED_FOR.filter((x) => sets.includes(x));
      assert.deepEqual(ASKED_FOR.filter((x) => asked.has(x)), want, "fetched");
      assert.deepEqual(ASKED_FOR.filter((x) => got.includes(x)), want, "in his box");
      assert.ok(got.includes("fun") && got.includes("robots"), "the kits he has are there whatever is chosen");
    }
  } finally { globalThis.fetch = real; console.warn = warn; }
});

test("each bank's sixteen pads are the ledger's sounds in its order, and the folder has no others", () => {
  assert.deepEqual(Object.keys(ledger.banks), Object.keys(PADS));
  for (const [bank, files] of Object.entries(PADS)) {
    assert.deepEqual(files, ledger.banks[bank].sounds.map((s) => `${bank}/${s.file}.ogg`));
    assert.equal(new Set(files).size, 16, bank);
    assert.deepEqual(readdirSync(DIR + bank).sort(), files.map((f) => f.split("/")[1]).sort(), bank);
  }
});

test("every file is the one that was measured: mono, 0.3 to 3 s, and small", () => {
  let bytes = 0;
  for (const s of shipped) {
    const b = readFileSync(DIR + s.path), o = opus(b);
    assert.equal(createHash("sha256").update(b).digest("hex"), s.made?.sha256, `${s.path}: make the banks again (scripts/studio-banks.ts)`);
    assert.equal(o.channels, 1, s.path);
    assert.ok(o.seconds >= 0.3 && o.seconds <= 3.01, `${s.path}: ${o.seconds} s`);
    assert.ok(Math.abs(o.seconds - s.made!.seconds) < 0.03, `${s.path}: ${o.seconds} s, measured ${s.made!.seconds} s`);
    bytes += b.length;
  }
  assert.ok(bytes < 1024 * 1024, `${bytes} bytes for the three banks`);
});

test("levels: one loudness, no sound louder than the others, no peak above the packs'", () => {
  for (const s of shipped) {
    const m = s.made!;
    assert.ok(m.loudness <= LOUDNESS + 0.5, `${s.path} is too loud: ${m.loudness} LUFS`);
    // A twig that snaps is over before 0.4 s has passed: it may measure lower, and is held by its peak.
    const least = s.file === "twigs" ? LOUDNESS - 8 : LOUDNESS - 0.5;
    assert.ok(m.loudness >= least, `${s.path} is too quiet: ${m.loudness} LUFS`);
    assert.ok(m.peak <= PACK_PEAK, `${s.path}: peak ${m.peak}`);
  }
});

test("starts and tails: each comes at once and has died away at its end", () => {
  for (const s of shipped) {
    const m = s.made!;
    assert.ok(m.onsetMs <= 60, `${s.path} is late: ${m.onsetMs} ms`);
    assert.ok(m.endDb <= -50, `${s.path} is cut off at ${m.endDb} dB`);
  }
});

test("each may lie in a public repository, and says where that is stated, by whom, and which file it was", () => {
  const credits = readFileSync(`${DIR}CREDITS.md`, "utf8");
  for (const [bank, b] of Object.entries(ledger.banks)) {
    for (const s of [...b.sounds, ...b.spares]) {
      const what = `${bank}/${s.file}`;
      assert.match(s.licence, /^(CC0( 1\.0)?|public domain)$/, what);
      assert.match(s.stated, /publicdomain\/zero\/1\.0|cc0|in the public domain/, what);
      assert.match(s.page, /^https:\/\//, what);
      assert.match(s.url, /^https:\/\//, what);
      assert.match(s.sourceSha256, /^[0-9a-f]{64}$/, what);
      assert.ok(s.author.length > 1 && s.title.length > 1 && s.name.length > 1, what);
    }
    for (const s of b.sounds) assert.ok(credits.includes(`- \`${bank}/${s.file}.ogg\` — ${s.title}, by ${s.author} (${s.licence}) — ${s.page}`), `${bank}/${s.file} has no line in CREDITS.md`);
  }
  assert.match(ledger.looked, /^\d{4}-\d\d-\d\d$/);
});

const tone = (hz: number, seconds: number, amp: number) => Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / RATE));

test("loudness is BS.1770's: a full-scale 997 Hz tone in one channel is -3 LUFS, and half of it 6 dB less", () => {
  assert.ok(Math.abs(loudness(tone(997, 1, 1)) + 3.01) < 0.1);
  assert.ok(Math.abs(loudness(tone(997, 1, 0.5)) + 9.03) < 0.1);
});

test("shape cuts, levels, holds the peaks and fades both ends to nothing", () => {
  const src = tone(440, 3, 0.01);
  for (let i = 0; i < src.length; i += 24000) src[i] = 0.9;          // clicks far above a quiet tone
  const y = shape(src, { from: 1, length: 1.5 });
  assert.equal(y.length, Math.round(1.5 * RATE));
  assert.ok(y.every((v) => Math.abs(v) <= PEAK + 1e-6), "no sample above the ceiling");
  assert.ok(Math.abs(y[0]) < 1e-3 && Math.abs(y[y.length - 1]) < 1e-3);
  const plain = shape(tone(440, 2, 0.01), { from: 0, length: 1 });
  assert.ok(Math.abs(loudness(plain) - LOUDNESS) < 0.3, "a quiet sound comes up to the target");
  assert.equal(measure(plain).seconds, 1);
});
