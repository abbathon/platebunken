/**
 * The studio's real sounds (plan §9): CC0 samples in /studio/samples/, fetched once by
 * scripts/studio-samples.ts (CREDITS.md there says where each comes from).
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

const NOTE_NAMES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** "C4" → 60. */
export const noteNumber = (name: string): number => 12 * (Number(name.slice(1)) + 1) + NOTE_NAMES[name[0]];

export const MARIMBA_ROOTS = ["G2", "B2", "F3", "C4", "G4", "B4", "F5", "C6"];
export const PIANO_ROOTS = ["C2", "G2", "C3", "G3", "C4", "G4", "C5", "G5", "C6"];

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

async function decode(ctx: BaseAudioContext, file: string): Promise<AudioBuffer> {
  const res = await fetch(BASE + file);
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  return ctx.decodeAudioData(await res.arrayBuffer());
}

/** A set of pitched recordings, one per root, played at any note by rate. */
class Pitched {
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

function marimbaKit(m: Pitched): PadKit {
  return {
    name: "marimba",
    pads: PENTATONIC.map((note) => (k, dest, t, gain) => {
      const s = m.source(k.ctx, note, k.detune);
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

export interface LoadedSounds {
  drums?: PadKit;
  fun?: PadKit;
  marimba?: PadKit;
  piano?: KeyInstrument;
}

/**
 * Load every bank, handing each to `ready` as it arrives. A bank that fails is logged and left
 * synthesised; the others still arrive.
 */
export function loadSamples(ctx: BaseAudioContext, ready: (s: LoadedSounds) => void): Promise<void> {
  const bank = async (what: string, load: () => Promise<LoadedSounds>) => {
    try {
      ready(await load());
    } catch (e) {
      console.warn(`[studio] ${what} stays synthesised: ${(e as Error).message}`);
    }
  };
  return Promise.all([
    bank("drums", async () => ({ drums: samplePads("drums", await Promise.all(DRUM_FILES.map((f) => decode(ctx, f)))) })),
    bank("fun", async () => ({ fun: samplePads("fun", await Promise.all(FUN_FILES.map((f) => decode(ctx, f)))) })),
    bank("marimba", async () => ({ marimba: marimbaKit(await Pitched.load(ctx, "marimba", MARIMBA_ROOTS)) })),
    bank("piano", async () => ({ piano: pianoKeys(await Pitched.load(ctx, "piano", PIANO_ROOTS)) })),
  ]).then(() => {});
}
