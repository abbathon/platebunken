/**
 * Writes the alarm's wake-up chime (src/alarm/chime.ts) to src/ui/public/alarm/chime.wav, and
 * prints how loud it is second by second. The file is committed; run this after changing the chime.
 *
 *   node scripts/alarm-chime.ts
 */
import { mkdir, writeFile } from "node:fs/promises";
import { SECONDS, chimeSamples, chimeWav, levelOf } from "../src/alarm/chime.ts";

const samples = chimeSamples();
const wav = chimeWav(samples);
const dir = new URL("../src/ui/public/alarm/", import.meta.url);
await mkdir(dir, { recursive: true });
await writeFile(new URL("chime.wav", dir), wav);
for (let s = 0; s < SECONDS; s++) {
  const l = levelOf(samples, s, s + 1);
  console.log(`${String(s).padStart(2)} s   peak ${l.peak.toFixed(1)}   average ${l.rms.toFixed(1)} dBFS`);
}
console.log(`chime.wav: ${SECONDS} s, ${wav.length} bytes`);
