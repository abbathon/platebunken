/**
 * Makes the studio's three sound banks (vehicles, the house, the forest) from their sources:
 *
 *   node scripts/studio-banks.ts                    # src/ui/public/studio/samples/{vehicles,house,forest}/
 *   node scripts/studio-banks.ts --spares <folder>  # the two spare sounds a bank, for listening
 *
 * Run by hand, like studio-samples.ts; the files are committed, so a build needs neither the
 * network nor ffmpeg. It needs ffmpeg here (on the PATH, or FFMPEG=/path/to/it).
 *
 * scripts/studio-banks.json is the ledger, one entry a sound: where it is from, who made it, the
 * licence as the source states it, the day that was read, the hash of the file as it was
 * downloaded (a source that has changed since is refused) and which part of it is used. After
 * making a file this script writes back what came out: its hash, length and levels.
 * banks.test.ts holds the shipped files to that.
 *
 * What is done to a sound, and why:
 *   - mono, cut so that it comes at once, 0.3 to 3 s, with soft ends;
 *   - one loudness. Levelled by the loudest 0.4 s (BS.1770 weighting) and not by the peak: a
 *     siren at the same peak as a click is far louder. The target is what the kits already there
 *     have in the middle (LOUDNESS);
 *   - peaks held down (PEAK), so no sound is a jab;
 *   - Ogg/Opus like the VCSL samples, which starts where it should: an MP3 gets silence in front.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export interface Sound {
  /** The file's name in the bank's folder, without .ogg. */
  file: string;
  /** What it is, for the parent (the listening page). The child never sees it. */
  name: string;
  /** The page that states the licence, the author as credited there, the licence, and where and how it is stated. */
  page: string;
  author: string;
  licence: string;
  stated: string;
  /** The sound's own title and number at the source. */
  title: string;
  /** Where the file was downloaded, and its sha256 as downloaded. */
  url: string;
  sourceSha256: string;
  /** The part used: start and length in seconds. */
  from: number;
  length: number;
  /** Fades in seconds, when the usual ones do not suit it. */
  fadeIn?: number;
  fadeOut?: number;
  /** An ffmpeg filter before the cut: a high-pass against wind and hum, a little noise removal. */
  filter?: string;
  /** What came out. */
  made?: { sha256: string; bytes: number; seconds: number; loudness: number; peak: number; onsetMs: number; endDb: number };
}
export interface Ledger { looked: string; banks: Record<string, { sounds: Sound[]; spares: Sound[] }> }

export const RATE = 48000;
/** The loudest 0.4 s, in LUFS: the middle of the kits that were there (drums to robots, measured 2026-12-24). */
export const LOUDNESS = -17;
/** No sample above this before encoding; Opus may add a little, and PACK_PEAK (0.89) is the bound after. */
export const PEAK = 0.75;
/** The most the limiter may take off a sound's peaks (dB). A knock stays a knock, a little softer. */
const MAX_SQUASH_DB = 12;

const db = (x: number) => 20 * Math.log10(Math.max(x, 1e-9));
const lin = (d: number) => 10 ** (d / 20);

function biquad(x: Float32Array, b: number[], a: number[]): Float32Array {
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}

/** The loudest 0.4 s of a mono sound at 48 kHz, in LUFS (BS.1770). A shorter one counts as 0.4 s. */
export function loudness(x: Float32Array): number {
  const k = biquad(biquad(x, [1.53512485958697, -2.69169618940638, 1.19839281085285], [-1.69065929318241, 0.73248077421585]),
    [1, -2, 1], [-1.99004745483398, 0.99007225036621]);
  const w = Math.round(0.4 * RATE);
  let sum = 0, most = 0;
  for (let i = 0; i < k.length; i++) {
    sum += k[i] * k[i];
    if (i >= w) sum -= k[i - w] * k[i - w];
    most = Math.max(most, sum);
  }
  return -0.691 + 10 * Math.log10(most / w + 1e-12);
}

/** Hold peaks at `ceiling`: the gain drops in the 2 ms before a peak and comes back over 60 ms. */
function limit(x: Float32Array, ceiling: number): Float32Array {
  const ahead = Math.round(0.002 * RATE), back = Math.exp(-1 / (0.06 * RATE));
  const want = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) want[i] = Math.min(1, ceiling / Math.max(1e-9, Math.abs(x[i])));
  // The least gain needed in the next 2 ms, then its slow way back up, then averaged over the 2 ms.
  const g = new Float32Array(x.length);
  let hold = 1;
  for (let i = 0; i < x.length; i++) {
    let m = 1;
    for (let j = i; j <= Math.min(x.length - 1, i + ahead); j++) m = Math.min(m, want[j]);
    hold = m < hold ? m : 1 - (1 - hold) * back;
    g[i] = Math.min(m, hold);
  }
  const out = new Float32Array(x.length);
  let sum = 0;
  for (let i = 0; i < x.length; i++) {
    sum += g[i];
    if (i > ahead) sum -= g[i - ahead - 1];
    out[i] = Math.max(-ceiling, Math.min(ceiling, x[i] * (sum / Math.min(i + 1, ahead + 1))));
  }
  return out;
}

/** Cut, fade and level one sound. */
export function shape(src: Float32Array, s: Pick<Sound, "from" | "length" | "fadeIn" | "fadeOut">): Float32Array {
  const a = Math.round(s.from * RATE);
  const x = src.slice(a, Math.min(src.length, a + Math.round(s.length * RATE)));
  const fi = Math.min(x.length, Math.round((s.fadeIn ?? 0.004) * RATE)), fo = Math.min(x.length, Math.round((s.fadeOut ?? 0.12) * RATE));
  for (let i = 0; i < fi; i++) x[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fi);
  for (let i = 0; i < fo; i++) x[x.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fo);
  let top = 0;
  for (const v of x) top = Math.max(top, Math.abs(v));
  if (top === 0) throw new Error("silence");
  let gain = lin(LOUDNESS - loudness(x)), y: Float32Array = x;
  const most = (PEAK * lin(MAX_SQUASH_DB)) / top;
  for (let n = 0; n < 6; n++) {
    gain = Math.min(gain, most);
    y = limit(x.map((v) => v * gain), PEAK);
    const off = LOUDNESS - loudness(y);
    if (Math.abs(off) < 0.1 || gain === most) break;
    gain *= lin(off);
  }
  return y;
}

/** What the unit tests hold a shipped file to, measured on the file decoded again. */
export function measure(x: Float32Array): { seconds: number; loudness: number; peak: number; onsetMs: number; endDb: number } {
  let top = 0;
  for (const v of x) top = Math.max(top, Math.abs(v));
  let on = 0;
  while (on < x.length && Math.abs(x[on]) < top * 0.1) on++;
  let end = 0;
  for (let i = Math.max(0, x.length - Math.round(0.005 * RATE)); i < x.length; i++) end = Math.max(end, Math.abs(x[i]));
  const r = (v: number, n: number) => Math.round(v * 10 ** n) / 10 ** n;
  return { seconds: r(x.length / RATE, 3), loudness: r(loudness(x), 1), peak: r(top, 3), onsetMs: r((on / RATE) * 1000, 1), endDb: r(db(end), 1) };
}

/** CREDITS.md's lines for the banks; studio-samples.ts puts them after its own. */
export function bankCredits(l: Ledger): string[] {
  return [
    "## Vehicles, the house, the forest",
    "",
    `Made by \`scripts/studio-banks.ts\` from the ledger \`scripts/studio-banks.json\` (address, hash and part used of every`,
    `source). Licences read ${l.looked}. Cut, made mono and levelled; nothing else is changed.`,
    "",
    "- **FSD50K** is a set of sounds from Freesound where each clip keeps its own licence; every clip used here is CC0 1.0. The set",
    "  as a whole is CC BY 4.0: Eduardo Fonseca, Xavier Favory, Jordi Pons, Frederic Font, Xavier Serra, \"FSD50K: an Open Dataset of",
    "  Human-Labeled Sound Events\", https://zenodo.org/records/4060432 (https://creativecommons.org/licenses/by/4.0/).",
    "- **iNaturalist**: observers' own recordings, each marked CC0.",
    "- **US National Park Service**: \"in the public domain\"; they ask to be credited.",
    "",
    ...Object.entries(l.banks).flatMap(([bank, b]) => b.sounds.map((s) =>
      `- \`${bank}/${s.file}.ogg\` — ${s.title}, by ${s.author} (${s.licence}) — ${s.page}`)),
  ];
}

const HERE = dirname(fileURLToPath(import.meta.url));
const LEDGER = join(HERE, "studio-banks.json");
export const readLedger = (): Ledger => JSON.parse(readFileSync(LEDGER, "utf8")) as Ledger;

const FFMPEG = process.env.FFMPEG ?? "ffmpeg";
/** ffmpeg with the sound on its stdin and stdout only ("cache:", because an m4a is read from its end first). */
function ffmpeg(input: Uint8Array, args: string[], before: string[] = [], from = "cache:pipe:0"): Buffer {
  const r = spawnSync(FFMPEG, ["-hide_banner", "-nostdin", "-loglevel", "error", "-protocol_whitelist", "pipe,file,cache", ...before, "-i", from, ...args, "-"], { input, maxBuffer: 1 << 28 });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`ffmpeg: ${r.stderr.toString().slice(0, 400)}`);
  return r.stdout;
}
const decode = (b: Uint8Array, filter?: string): Float32Array => {
  const raw = ffmpeg(b, ["-vn", "-ac", "1", ...(filter ? ["-af", filter] : []), "-ar", String(RATE), "-f", "f32le"]);
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + (raw.length & ~3)));
};
const encode = (x: Float32Array): Buffer => ffmpeg(new Uint8Array(x.buffer, x.byteOffset, x.byteLength),
  ["-c:a", "libopus", "-b:a", "64k", "-application", "audio", "-map_metadata", "-1", "-flags:a", "+bitexact", "-fflags", "+bitexact", "-f", "ogg"],
  ["-f", "f32le", "-ar", String(RATE), "-ac", "1"], "pipe:0");

const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

/** The source, from a local copy (STUDIO_BANKS_CACHE: files named by their sha256) or the network. */
async function source(s: Sound): Promise<Buffer> {
  const cache = process.env.STUDIO_BANKS_CACHE;
  let b: Buffer | null = null;
  if (cache) try { b = readFileSync(join(cache, s.sourceSha256)); } catch { /* not there: fetch it */ }
  if (!b) {
    const res = await fetch(s.url, { headers: { "user-agent": "studio-banks/1.0" }, signal: AbortSignal.timeout(120_000) });
    if (!res.ok) throw new Error(`${s.url}: HTTP ${res.status}`);
    b = Buffer.from(await res.arrayBuffer());
  }
  if (sha(b) !== s.sourceSha256) throw new Error(`${s.file}: the source is not the file that was chosen (${s.url})`);
  return b;
}

async function main(): Promise<void> {
  const at = process.argv.indexOf("--spares");
  const spares = at > 0 ? process.argv[at + 1] : null;
  if (at > 0 && !spares) throw new Error("--spares <folder>");
  const l = readLedger();
  let bytes = 0, n = 0;
  for (const [bank, b] of Object.entries(l.banks)) {
    const out = join(spares ?? join(HERE, "../src/ui/public/studio/samples"), bank);
    mkdirSync(out, { recursive: true });
    for (const s of spares ? b.spares : b.sounds) {
      const file = encode(shape(decode(await source(s), s.filter), s));
      writeFileSync(join(out, `${s.file}.ogg`), file);
      s.made = { sha256: sha(file), bytes: file.length, ...measure(decode(file)) };
      bytes += file.length; n++;
      const m = s.made;
      console.log(`${`${bank}/${s.file}`.padEnd(26)} ${m.seconds.toFixed(2)} s  ${m.loudness.toFixed(1)} LUFS  peak ${m.peak.toFixed(2)}  onset ${m.onsetMs} ms  end ${m.endDb} dB  ${file.length} B`);
    }
  }
  writeFileSync(LEDGER, `${JSON.stringify(l, null, 1)}\n`);
  if (!spares) {
    const credits = join(HERE, "../src/ui/public/studio/samples/CREDITS.md");
    const old = readFileSync(credits, "utf8").split("\n## Vehicles, the house, the forest")[0].trimEnd();
    writeFileSync(credits, `${old}\n\n${bankCredits(l).join("\n")}\n`);
  }
  console.log(`${n} files, ${(bytes / 1024).toFixed(0)} KiB`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
