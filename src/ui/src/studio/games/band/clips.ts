/**
 * The band's clips (band.ts), generated, not collected (research 19 §"Generate the backing
 * tracks instead"). Every clip is a list of events on a 16th-note grid, played through the CC0
 * kit and the VCSL piano and marimba the studio already ships (public/studio/samples/,
 * CREDITS.md) and small Web Audio synths (engine.ts): no new audio files. Notes are written as
 * scale steps and resolved at play time, so the whole band changes key with one number and
 * follows any tempo with no artefacts.
 *
 * Clips are phase-locked to the song's bar count: bass, chords and melody all follow the style's
 * four-bar progression, so any combination of any slots is in harmony. Pure: no DOM, no audio
 * (clips.test.ts).
 */

export interface Key { root: number; minor: boolean }

const MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10];
const PENT_MAJ = [0, 2, 4, 7, 9], PENT_MIN = [0, 3, 5, 7, 10];

/** A scale step (0 = the key's root, 7 = an octave up) as a MIDI note. */
export function step(k: Key, deg: number): number {
  const sc = k.minor ? MIN : MAJ;
  const o = Math.floor(deg / 7), d = ((deg % 7) + 7) % 7;
  return k.root + sc[d] + 12 * o;
}
/** A pentatonic index (1 = root, 6 = the root an octave up) as a MIDI note. */
export function pent(k: Key, i: number): number {
  const sc = k.minor ? PENT_MIN : PENT_MAJ;
  const j = i - 1, o = Math.floor(j / 5);
  return k.root + sc[((j % 5) + 5) % 5] + 12 * o;
}

export type Ev =
  | { s: number; kind: "drum"; name: string; v: number }
  /** rel: scale steps above the bar's chord root (0 root, 2 third, 4 fifth, 7 octave). */
  | { s: number; kind: "bass"; rel: number; d: number; v: number }
  /** tone: undefined = the whole chord; 0..3 = one chord tone (arpeggio). */
  | { s: number; kind: "chord"; tone?: number; d: number; v: number }
  | { s: number; kind: "mel"; p: number; d: number; v: number };

export interface Clip { len: number; ev: Ev[] }

export type BassVoice = "saw" | "sine" | "tri" | "oct" | "808" | "dist";
/** "power": root, fifth and octave through a distorted amp; "chug": the same, palm-muted. */
export type ChordVoice = "piano" | "pad" | "stab" | "marimba" | "power" | "chug";
export type MelVoice = "marimba" | "piano" | "lead" | "bell" | "guitar";

export interface Style {
  id: "pop" | "lofi" | "disco" | "folk" | "hiphop" | "punk" | "metal";
  /** Chord roots (scale steps) for the four bars. */
  prog: number[];
  seventh: boolean;
  swing: number;
  bass: BassVoice; chord: ChordVoice; mel: MelVoice;
  drums: Clip[]; bassClips: Clip[]; chords: Clip[]; melody: Clip[];
}

// ── tiny notations ─────────────────────────────────────────────────

const DRUM: Record<string, string> = {
  k: "kick.flac", s: "snare.flac", h: "hat-closed.flac", o: "hat-open.flac", c: "clap.ogg", sh: "shaker.ogg",
  t: "tambourine.ogg", r: "ride.flac", cb: "cowbell.flac", w: "wood.flac", tl: "tom-lo.flac", tm: "tom-mid.flac",
  th: "tom-hi.flac", sn: "snap.flac", cr: "crash.flac", tri: "triangle.flac",
};
export const DRUM_FILES = Object.values(DRUM);

/** Drum rows: "x" a hit, "o" a ghost (soft) hit, "." rest. The names are files in samples/drums/. */
function drums(rows: Record<string, string>): Clip {
  const len = Math.max(...Object.values(rows).map((r) => r.length));
  const ev: Ev[] = [];
  for (const [k, row] of Object.entries(rows)) {
    [...row].forEach((ch, s) => {
      if (ch === "x" || ch === "o") ev.push({ s, kind: "drum", name: DRUM[k], v: ch === "x" ? 0.9 : 0.4 });
    });
  }
  return { len, ev };
}

/** Holds ("-") lengthen the note before them. */
function held(str: string, make: (ch: string, s: number, d: number) => Ev | null): Clip {
  const ev: Ev[] = [];
  const cs = [...str];
  cs.forEach((ch, s) => {
    if (ch === "." || ch === "-") return;
    let d = 1; while (cs[s + d] === "-") d++;
    const e = make(ch, s, d);
    if (e) ev.push(e);
  });
  return { len: cs.length, ev };
}
const BASS_REL: Record<string, number> = { "1": 0, "3": 2, "5": 4, "8": 7 };
/** Bass: 1 root, 3 third, 5 fifth, 8 octave. */
const bass = (str: string, v = 0.85) => held(str, (ch, s, d) => ({ s, kind: "bass", rel: BASS_REL[ch] ?? 0, d, v }));
/** Chords: "x" the whole chord, 1–4 one chord tone. */
const chords = (str: string, v = 0.6) => held(str, (ch, s, d) => (ch === "x" ? { s, kind: "chord", d, v } : { s, kind: "chord", tone: Number(ch) - 1, d, v }));
/** Melody: pentatonic index 1–9. */
const mel = (str: string, v = 0.7) => held(str, (ch, s, d) => ({ s, kind: "mel", p: Number(ch), d, v }));

// ── the styles ─────────────────────────────────────────────────────

export const STYLES: Style[] = [
  {
    id: "pop", prog: [0, 4, 5, 3], seventh: false, swing: 0, bass: "saw", chord: "piano", mel: "marimba",
    drums: [
      drums({ k: "x.......x.......", s: "....x.......x...", h: "x.x.x.x.x.x.x.x." }),
      drums({ k: "x.....x.x.......", s: "....x.......x...", h: "x.x.x.x.x.x.x.x.", sh: "..o...o...o...o." }),
      drums({ k: "x...x...x...x...", c: "....x.......x...", o: "..x...x...x...x.", t: "oooooooooooooooo" }),
      drums({ k: "x.........x.....", s: "........x.......", h: "x.x.x.x.x.x.x.x.", tm: "..............x.", th: ".............x.." }),
    ],
    bassClips: [bass("1---1---1---1---"), bass("1.1.1.1.1.1.1.1."), bass("1---5---8---5---"), bass("1..1..1.5..5..8.")],
    chords: [chords("x---------------"), chords("x...x...x...x..."), chords("..x-..x-..x-..x-"), chords("1.2.3.4.3.2.1.2.")],
    melody: [
      mel("1-3-5---6-5-3---2-3-1-------...."), mel("5.5.6.5.3---....5.5.6.8.6-5-----"),
      mel("8-6-5-3-5---3-2-1---2-3-5-3-2---"), mel("3.3.3.5.6---5.3.2.2.2.3.1-------"),
    ],
  },
  {
    id: "lofi", prog: [1, 4, 0, 5], seventh: true, swing: 0.32, bass: "sine", chord: "pad", mel: "piano",
    drums: [
      drums({ k: "x.......x.x.....", sn: "....x.......x...", h: "x.o.x.o.x.o.x.o." }),
      drums({ k: "x..x......x.....", sn: "....x.......x...", sh: "x.o.x.o.x.o.x.o." }),
      drums({ k: "x.......x.......", s: "....o.......x...", h: "xoxoxoxoxoxoxoxo" }),
      drums({ k: "x.....x...x.....", sn: "....x.......x..o", r: "x...x...x...x..." }),
    ],
    bassClips: [bass("1---------------"), bass("1-------5-------"), bass("1-----1-5---3---"), bass("1...1...8...5...")],
    chords: [chords("x---------------"), chords("x-----x---------"), chords("..x-....x-......"), chords("1-2-3-4-3-2-....")],
    melody: [
      mel("5-----3-2---1---....6-5-3-------", 0.6), mel("....3-5-6-----5-3-------2-1-----", 0.6),
      mel("8---6---5---3---5-------........", 0.6), mel("1-2-3-5-....3-2-1-------........", 0.6),
    ],
  },
  {
    id: "disco", prog: [0, 5, 3, 4], seventh: false, swing: 0, bass: "oct", chord: "stab", mel: "lead",
    drums: [
      drums({ k: "x...x...x...x...", c: "....x.......x...", o: "..x...x...x...x.", h: "x...x...x...x..." }),
      drums({ k: "x...x...x...x...", c: "....x.......x...", o: "..x...x...x...x.", t: "oxoxoxoxoxoxoxox" }),
      drums({ k: "x...x...x...x...", s: "....x.......x...", cb: "..x.....x.x.....", h: "xxxxxxxxxxxxxxxx" }),
      drums({ k: "x...x...x...x...", c: "....x.......x...", cr: "x...............", tl: "............x.x.", tm: "..........x.x..." }),
    ],
    bassClips: [bass("1.8.1.8.1.8.1.8."), bass("18.818.818.818.8"), bass("1.8.5.8.1.8.5.8."), bass("1..8..1.8..1..8.")],
    chords: [chords("..x...x...x...x.", 0.5), chords("x..x..x...x..x..", 0.5), chords("x-..x-..x-..x-..", 0.5), chords("1.3.4.3.1.3.4.3.", 0.5)],
    melody: [
      mel("8.8.6.8.....5.6.8.8.6.8.....9.8.", 0.5), mel("5-6-8-6-5-3-5---5-6-8-6-9---8---", 0.5),
      mel("..8...8...6...5...8...8...9-8---", 0.5), mel("1.3.5.8.5.3.1...1.3.5.8.9.8.5...", 0.5),
    ],
  },
  {
    id: "folk", prog: [0, 3, 0, 4], seventh: false, swing: 0.18, bass: "tri", chord: "marimba", mel: "bell",
    drums: [
      drums({ k: "x.......x.......", t: "....x.......x...", sh: "..o...o...o...o." }),
      drums({ k: "x.....x.x.......", w: "....x.......x...", tri: "x..............." }),
      drums({ k: "x...x...x...x...", t: "..o...o...o...o." }),
      drums({ tri: "x.......x.......", sh: "x.o.x.o.x.o.x.o." }),
    ],
    bassClips: [bass("1-------5-------"), bass("1---5---1---5---"), bass("1-5-8-5-1-5-8-5-"), bass("1-----5-8-----5-")],
    chords: [chords("1.2.3.2.1.2.3.2."), chords("1.3.4.3.2.3.4.3."), chords("x-------x-------"), chords("1-2-3-4-3-2-1-2-")],
    melody: [
      mel("1---2-3-5---3---2---1---2-------"), mel("5-5-6-5-3---1---2-2-3-2-1-------"),
      mel("3-5-6---6-5-3---2-3-5---3-2-1---"), mel("8-------6---5---6-------3---2---"),
    ],
  },
];

STYLES.push(
  {
    // Boom-bap: a lazy swung beat, an 808 that slides, dusty seventh chords on keys.
    id: "hiphop", prog: [0, 0, 5, 4], seventh: true, swing: 0.28, bass: "808", chord: "piano", mel: "piano",
    drums: [
      drums({ k: "x.........x.....", s: "....x.......x...", h: "x.x.x.x.x.x.x.x." }),
      drums({ k: "x......x..x.....", sn: "....x.......x...", h: "x.xox.x.x.xox.x." }),
      drums({ k: "x.x.......x..x..", c: "....x.......x...", h: "xxxxxxxxxxxxxxxx", o: ".............x.." }),
      drums({ k: "x.........x.....", s: "....x.......x..o", r: "x...x...x...x...", sh: "..o...o...o...o." }),
    ],
    bassClips: [bass("1---------1-----"), bass("1-------5---1---"), bass("1-----8-----5---"), bass("1.....1...1..5..")],
    chords: [chords("x-------x-------", 0.5), chords("x-----x---x-----", 0.5), chords("..x-......x-....", 0.5), chords("1-3-2-4-....3-1-", 0.5)],
    melody: [
      mel("5---3---5-6-5---................", 0.55), mel("8-6-5-3-....5-3-2---1-----......", 0.55),
      mel("1.1.3.1.5---3---1.1.3.5.6---5---", 0.55), mel("........6-5-3-5-........3-2-1---", 0.55),
    ],
  },
  {
    // Punk: fast and straight, the snare on every off-beat, power chords down-strummed in eighths.
    id: "punk", prog: [0, 3, 4, 3], seventh: false, swing: 0, bass: "dist", chord: "power", mel: "guitar",
    drums: [
      drums({ k: "x...x...x...x...", s: "..x...x...x...x.", h: "x.x.x.x.x.x.x.x." }),
      drums({ k: "x.x.x.x.x.x.x.x.", s: "....x.......x...", cr: "x...............", h: "x.x.x.x.x.x.x.x." }),
      drums({ k: "x...x...x...x...", s: "..x...x...x...x.", r: "x.x.x.x.x.x.x.x.", cr: "x..............." }),
      drums({ k: "x.......x.......", s: "....x.......x...", tm: "........x.x.....", tl: "..........x.x.x.", cr: "x..............." }),
    ],
    bassClips: [bass("1.1.1.1.1.1.1.1."), bass("1111111111111111", 0.7), bass("1.1.1.1.5.5.8.8."), bass("1.1.1.1.1.1.5.5.")],
    chords: [chords("x.x.x.x.x.x.x.x.", 0.7), chords("x---x---x---x---", 0.7), chords("x-x-x-x-x.x.x.x.", 0.7), chords("x-------x.x.x.x.", 0.7)],
    melody: [
      mel("5-5-6-5-3---1---5-5-6-5-8-------", 0.5), mel("1-3-5-3-1-3-5---6-5-3-5-1-------", 0.5),
      mel("8---8---6-5-3---5---5---3-2-1---", 0.5), mel("1.1.1.3.5.5.5.6.8---6---5-------", 0.5),
    ],
  },
  {
    // Metal: double kick, palm-muted chugs on the low root, big open chords on the crash.
    id: "metal", prog: [0, 0, 5, 6], seventh: false, swing: 0, bass: "dist", chord: "chug", mel: "guitar",
    drums: [
      drums({ k: "xxxxxxxxxxxxxxxx", s: "....x.......x...", cr: "x.......x......." }),
      drums({ k: "x.x.x.x.x.x.x.x.", s: "....x.......x...", r: "x.x.x.x.x.x.x.x." }),
      drums({ k: "x..x..x.x..x..x.", s: "....x.......x...", cr: "x..............." }),
      drums({ k: "xxxxxxxx....xxxx", s: "........x.x.x.x.", tl: "....x.x.........", cr: "x..............." }),
    ],
    bassClips: [bass("1.1.1.1.1.1.1.1."), bass("1..1..1.1..1..1."), bass("1111111111111111", 0.65), bass("1---1---1-1-1-1-")],
    chords: [chords("x.x.x.x.x.x.x.x.", 0.8), chords("x..x..x.x..x..x.", 0.8), chords("xxxxxxxxxxxxxxxx", 0.7), chords("x---------x.x.x.", 0.8)],
    melody: [
      mel("1-2-3-1-2-3-5---3-2-1-----------", 0.5), mel("8-------6-------5---3---1-------", 0.5),
      mel("1.3.5.8.5.3.1.3.5.8.9.8.5.3.1...", 0.45), mel("5---6---5-3-1---3---2---1-------", 0.5),
    ],
  },
);

/** The chord on a bar: scale steps of its tones (a triad, or a seventh chord). */
export function chordSteps(st: Style, bar: number): number[] {
  const r = st.prog[((bar % 4) + 4) % 4];
  return st.seventh ? [r, r + 2, r + 4, r + 6] : [r, r + 2, r + 4, r + 7];
}
