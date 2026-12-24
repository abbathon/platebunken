/**
 * The studio's real sounds (plan §9): CC0 and public-domain samples in /studio/samples/, fetched
 * once by scripts/studio-samples.ts and scripts/studio-banks.ts (CREDITS.md there says where each
 * comes from).
 *
 * They load after the studio starts. Until they are decoded — or if they never are, say on a
 * page served without them — the synthesised banks in synth.ts keep playing, so the first hit
 * always makes a sound. Each bank is swapped in as soon as all its files are in.
 *
 * The pitched instruments (bank 3's marimba, the keyboard's piano) are recorded every few notes
 * and played between them by speeding up or slowing down the nearest recording: `nearestRoot`,
 * the only arithmetic here, is tested in samples.test.ts.
 */
import { PENTATONIC } from "./voices.ts";
import { samplePads, type HeldVoice, type KeyInstrument, type PadKit } from "./synth.ts";
import type { PackId } from "./packs.ts";

/** The packs packs.ts makes (its PACK_IDS), named here so this module never loads it up front. */
const PACKS_MADE: readonly string[] = ["808", "lofi", "perc", "bass", "stabs", "piano", "voices", "orchestra", "fx"] satisfies PackId[];
const isPack = (name: string): name is PackId => PACKS_MADE.includes(name);

const BASE = "studio/samples/";

/** Pad order as midi.ts numbers them: 0 is the bottom-left, rows of four going up. */
export const DRUM_FILES = [
  "kick.flac", "snare.flac", "hat-closed.flac", "hat-open.flac",
  "clap.ogg", "tom-lo.flac", "tom-mid.flac", "tom-hi.flac",
  "wood.flac", "cowbell.flac", "crash.flac", "shaker.ogg",
  "ride.flac", "tambourine.ogg", "snap.flac", "triangle.flac",
].map((f) => `drums/${f}`);

export const FUN_FILES = [
  "cow", "dog", "cat", "duck", "pig", "sheep", "horse", "frog",
  "rooster", "elephant", "boing", "horn", "whistle", "bell", "splash", "laugh",
].map((f) => `fun/${f}.mp3`);

/** More kits for › on the JP-1 (owner, 2026-12-11), Sonic Pi's CC0 samples, in pad order. */
const piFiles = (dir: string, names: string[]) => names.map((n) => `${dir}/${n}.flac`);
export const ELEKTRO_FILES = piFiles("elektro", [
  "bd_808", "elec_snare", "hat_tap", "hat_zap", "elec_hi_snare", "elec_fuzz_tom", "elec_hollow_kick", "elec_lo_snare",
  "bd_boom", "elec_cymbal", "elec_blip", "elec_ping", "elec_tick", "elec_pop", "elec_twip", "elec_bell",
]);
export const TABLA_FILES = piFiles("tabla", [
  "tabla_ghe1", "tabla_na", "tabla_tas1", "tabla_ke1", "tabla_ghe4", "tabla_te1", "tabla_tun1", "tabla_re",
  "tabla_ghe6", "tabla_na_o", "tabla_tas2", "tabla_ke2", "tabla_dhec", "tabla_te_ne", "tabla_tun3", "tabla_na_s",
]);
export const ROBOT_FILES = piFiles("robots", [
  "mehackit_robot1", "mehackit_robot2", "mehackit_robot3", "mehackit_robot4", "mehackit_robot5", "mehackit_robot6",
  "mehackit_robot7", "mehackit_phone1", "mehackit_phone2", "mehackit_phone3", "mehackit_phone4", "vinyl_scratch",
  "vinyl_rewind", "vinyl_backspin", "misc_burp", "glitch_robot1",
]);

/**
 * Three banks of things he knows (2026-12-24): vehicles, the house, the forest. Recordings under
 * CC0 or in the public domain, made by scripts/studio-banks.ts (Ogg/Opus, one loudness). Kinds
 * lie side by side, and the bottom row, nearest him, has the four best.
 */
const bankFiles = (dir: string, names: string[]) => names.map((n) => `${dir}/${n}.ogg`);
export const VEHICLE_FILES = bankFiles("vehicles", [
  "fire-engine", "police", "ambulance", "train",
  "car-horn", "car-start", "race-car", "motorcycle",
  "bicycle-bell", "dustcart", "brakes", "tractor",
  "ferry", "helicopter", "plane", "rocket",
]);
export const HOUSE_FILES = bankFiles("house", [
  "fart", "burp", "sneeze", "snore",
  "toilet", "gargle", "toothbrush", "vacuum",
  "doorbell", "knock", "creak", "telephone",
  "giggle", "bath-duck", "crisps", "zip",
]);
export const FOREST_FILES = bankFiles("forest", [
  "wolf", "owl", "cuckoo", "bear",
  "raven", "crane", "woodpecker", "bee",
  "fox", "deer", "mouse", "cricket",
  "thunder", "rain", "snow", "twigs",
]);

const NOTE_NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** "C4" → 60; a sharp as "#" or "s" ("Cs3", as a file name has it) → 49. */
export const noteNumber = (name: string): number => {
  const sharp = name[1] === "#" || name[1] === "s" ? 1 : 0;
  return 12 * (Number(name.slice(1 + sharp)) + 1) + NOTE_NAMES[name[0]] + sharp;
};

export const MARIMBA_ROOTS = ["G2", "B2", "F3", "C4", "G4", "B4", "F5", "C6"];
export const PIANO_ROOTS = ["C2", "G2", "C3", "G3", "C4", "G4", "C5", "G5", "C6"];
export const KALIMBA_ROOTS = ["B2", "Cs3", "Ds3", "Fs3", "Gs3", "B3", "Cs4", "Ds4", "Fs4", "A4", "B4"];
export const GLOCK_ROOTS = ["G4", "C5", "G5", "C6", "G6", "C7"];

/**
 * The recording to play `note` from, and the playback rate that tunes it there. The nearest
 * root, so no note is stretched more than a few semitones (a big stretch sounds like a toy
 * being sped up). Ties go to the root below: slowing down sounds warmer than speeding up.
 */
export function nearestRoot(note: number, roots: readonly number[]): { root: number; rate: number } {
  let best = roots[0];
  for (const r of roots) {
    const d = Math.abs(note - r), bd = Math.abs(note - best);
    if (d < bd || (d === bd && r < best)) best = r;
  }
  return { root: best, rate: 2 ** ((note - best) / 12) };
}

export async function decode(ctx: BaseAudioContext, file: string): Promise<AudioBuffer> {
  const res = await fetch(BASE + file);
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  return ctx.decodeAudioData(await res.arrayBuffer());
}

/** A set of pitched recordings, one per root, played at any note by rate. */
export class Pitched {
  readonly roots: number[];
  readonly buffers: Map<number, AudioBuffer>;

  constructor(roots: number[], buffers: Map<number, AudioBuffer>) {
    this.roots = roots;
    this.buffers = buffers;
  }

  static async load(ctx: BaseAudioContext, dir: string, names: string[]): Promise<Pitched> {
    const bufs = await Promise.all(names.map((n) => decode(ctx, `${dir}/${n}.ogg`)));
    const roots = names.map(noteNumber);
    return new Pitched(roots, new Map(roots.map((r, i) => [r, bufs[i]])));
  }

  source(ctx: BaseAudioContext, note: number, detune: number): AudioBufferSourceNode {
    const { root, rate } = nearestRoot(note, this.roots);
    const s = ctx.createBufferSource();
    s.buffer = this.buffers.get(root)!;
    s.playbackRate.value = rate;
    s.detune.value = detune;
    return s;
  }
}

/** Bank 3's notes on a pitched instrument; `transpose` moves them into its range (the glockenspiel sits an octave up). */
function pitchedKit(name: string, m: Pitched, transpose = 0): PadKit {
  return {
    name,
    pads: PENTATONIC.map((note) => (k, dest, t, gain) => {
      const s = m.source(k.ctx, note + transpose, k.detune);
      const g = k.ctx.createGain();
      g.gain.value = gain;
      s.connect(g).connect(dest);
      k.started(s);
      s.start(t);
    }),
  };
}

/** How long a let-go piano note takes to die away. Short enough for fists, long enough to ring. */
const RELEASE_S = 0.35;

function pianoKeys(p: Pitched): KeyInstrument {
  return {
    name: "piano",
    start(k, dest, note, gain, t): HeldVoice {
      const s = p.source(k.ctx, note, k.detune);
      const g = k.ctx.createGain();
      g.gain.value = gain;
      s.connect(g).connect(dest);
      k.started(s);
      s.start(t);
      return {
        stop(when) {
          g.gain.setTargetAtTime(0, when, RELEASE_S / 4);
          s.stop(when + RELEASE_S * 2);
        },
      };
    },
  };
}

/**
 * The kits on each bank, in the order › steps through them. Slot 0 is the one a bank starts with.
 * The recorded kits come first; after them the packs made in the browser (packs.ts), each on the
 * bank whose job it shares: drum machines with the drums, effects and voices with the fun
 * sounds, anything with notes on bank 3, where its notes are bank 3's. After them on bank 2, "mine":
 * the sounds he makes himself (mineKit.ts), which nothing here loads. The three newest sets are
 * recordings too, but stand last, so no kit he knows moves when the parent switches one on.
 */
export const KITS = [
  ["drums", "elektro", "tabla", "808", "lofi", "perc"],
  ["fun", "robots", "fx", "voices", "orchestra", "mine", "vehicles", "house", "forest"],
  ["marimba", "kalimba", "glockenspiel", "piano", "bass", "stabs"],
] as const;

/** The kits that are his only when the parent has listened to them and said yes (/admin, `studioSets`). */
export const ASKED_FOR: readonly string[] = ["vehicles", "house", "forest"];

export type LoadedSounds =
  | { bank: 0 | 1 | 2; slot: number; kit: PadKit }
  | { piano: KeyInstrument };

/**
 * Load every kit, handing each to `ready` as it arrives. A kit that fails is logged and left out
 * (a bank's first kit failing leaves it synthesised); the others still arrive. Of ASKED_FOR only
 * those in `sets` are fetched: the rest are nowhere in his studio.
 */
export function loadSamples(ctx: BaseAudioContext, ready: (s: LoadedSounds) => void, sets: readonly string[] = []): Promise<void> {
  const kit = async (what: string, load: () => Promise<LoadedSounds>) => {
    try {
      ready(await load());
    } catch (e) {
      console.warn(`[studio] ${what} is not loaded: ${(e as Error).message}`);
    }
  };
  const pads = async (bank: 0 | 1 | 2, slot: number, files: string[]) => {
    const name = KITS[bank][slot];
    if (ASKED_FOR.includes(name) && !sets.includes(name)) return;
    await kit(name, async () =>
      ({ bank, slot, kit: samplePads(name, await Promise.all(files.map((f) => decode(ctx, f)))) }));
  };
  const notes = (slot: number, dir: string, roots: string[], transpose = 0) => kit(KITS[2][slot], async () =>
    ({ bank: 2 as const, slot, kit: pitchedKit(KITS[2][slot], await Pitched.load(ctx, dir, roots), transpose) }));
  const first = Promise.all([
    pads(0, 0, DRUM_FILES), pads(1, 0, FUN_FILES), notes(0, "marimba", MARIMBA_ROOTS),
    kit("piano", async () => ({ piano: pianoKeys(await Pitched.load(ctx, "piano", PIANO_ROOTS)) })),
  ]);
  // The rest once the first ones are in, so the first hit's sounds never wait behind them.
  return first.then(() => Promise.all([
    pads(0, 1, ELEKTRO_FILES), pads(0, 2, TABLA_FILES), pads(1, 1, ROBOT_FILES),
    notes(1, "kalimba", KALIMBA_ROOTS), notes(2, "glockenspiel", GLOCK_ROOTS, 12),
  ])).then(() => Promise.all([
    pads(1, 6, VEHICLE_FILES), pads(1, 7, HOUSE_FILES), pads(1, 8, FOREST_FILES),
  ])).then(() => renderPacks(ctx, kit));
}

/**
 * Then the packs made in the browser, one at a time and last of all: rendering is the only work
 * here that is not waiting on the network, and he may already be playing. Loaded only now, so
 * the record player without the studio never downloads their recipes.
 */
async function renderPacks(ctx: BaseAudioContext, kit: (what: string, load: () => Promise<LoadedSounds>) => Promise<void>): Promise<void> {
  const { renderPack } = await import("./packs.ts");
  for (const [bank, names] of KITS.entries()) {
    for (const [slot, name] of names.entries()) {
      if (!isPack(name)) continue;
      await kit(name, async () => ({ bank: bank as 0 | 1 | 2, slot, kit: samplePads(name, await renderPack(name, ctx)) }));
    }
  }
}
