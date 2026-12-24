/**
 * Snurr's sound: what he holds on his record, between the record's bus and the games' master
 * (sound.ts `bendRecord`). Plain Web Audio on any context, so the same chain is measured offline.
 *
 *   the record ─► main ─┐
 *   a needle elsewhere ─┴► Dykk (dry, or one of four) ─► Rom (dry, and echoes) ─► guard ─► out
 *
 * - **The record is never stopped, only silenced** (`main`): letting go opens it again, so he is
 *   back where the song has come to, to the sample.
 * - A needle elsewhere (punch.ts `Head`: Hakk, Snu, or both) is one buffer source of its own, and
 *   there is never more than one, beside those fading out.
 * - Nothing is switched, everything fades: 5 ms for the needle, 10 ms for the filters and rooms.
 * - The echoes feed back 0.55 at most, as the studio's echo knob, so they always die away.
 * - The guard passes the record itself untouched and nothing above its own highest peak, and what
 *   he bends is a little lower than the record (`TRIM`): whatever he holds, no more comes out of the
 *   studio's limiter than from the record alone. A repeated bit is turned down to the record's
 *   loudest beat, for the ear hears the average and not the peak.
 */
import {
  SLOW, SLOW_S, STOP_S, backwards, cutPhase, headAt, loopOf, mod, rms, scratchOf, stopRate, strokes, wrap, type Deck, type DykkKind, type Head, type RomKind,
} from "./punch.ts";

/** Seconds: the needle lifting off and landing, landing on an attack, and the rest. */
const OFF = 0.005, ON = 0.003, SOFT = 0.01;
/**
 * While anything is held, 4.4 dB less goes to the studio's limiter. A modern record lies in it all
 * the time, so he hears about 1 dB of that; without it, what a filter or an echo does to the peaks
 * let 0.4 dB more through than the record alone (measured, 2026-12-25). Back in 0.15 s.
 */
const TRIM = 0.6, BACK = 0.15;
/** How long an echo rings on over the song when he lets go. */
const RING: Record<RomKind, number> = { one: 0.35, half: 0.6, hall: 0.8, on: 1 };

/** A gain that can be sent somewhere else at any moment without a step. Times must not go back. */
class Fader {
  readonly #p: AudioParam;
  #pts: { t: number; v: number }[];
  constructor(p: AudioParam, v: number) { this.#p = p; p.value = v; this.#pts = [{ t: 0, v }]; }
  at(t: number): number {
    const k = this.#pts.findIndex((q) => q.t > t), b = this.#pts[k], a = this.#pts[k < 0 ? this.#pts.length - 1 : k - 1];
    return !a ? b.v : !b ? a.v : a.v + ((b.v - a.v) * (t - a.t)) / (b.t - a.t);
  }
  /** To each value in turn, taking so many seconds. */
  go(t: number, ...steps: readonly (readonly [v: number, s: number])[]): void {
    const v = this.at(t), moving = this.#pts.some((q) => q.t > t);
    this.#p.cancelScheduledValues(t);
    // Half-way through a ramp: its end was just taken away, so it is drawn as far as it came.
    if (moving) this.#p.linearRampToValueAtTime(v, t); else this.#p.setValueAtTime(v, t);
    this.#pts = [...this.#pts.filter((q) => q.t < t).slice(-1), { t, v }];
    for (const [to, s] of steps) { t += s; this.#p.linearRampToValueAtTime(to, t); this.#pts.push({ t, v: to }); }
  }
}

/** The record's samples, and what has to be known of them before he hits. */
interface Side { buffer: AudioBuffer; back: AudioBuffer; ch: Float32Array[]; rate: number; peak: number; loudest: number; sums: Float64Array }
const HOP = 64;

export class Bend {
  readonly #ctx: BaseAudioContext;
  readonly #sides = new Map<Deck, Side>();
  readonly #main: Fader;
  readonly #mix: GainNode;
  readonly #trim: Fader;
  readonly #out: Fader;
  /** The room he was last in: its ring is over by then. */
  #rung = 0;
  readonly #nodes: AudioNode[] = [];
  readonly #pre: AudioParam;
  readonly #post: AudioParam;
  #voice: { src: AudioBufferSourceNode; f: Fader } | null = null;

  readonly #dry: Fader;
  readonly #dykk = {} as Record<DykkKind, Fader>;
  readonly #water: AudioParam[];
  readonly #gate: AudioParam;
  readonly #wah: AudioParam;
  /** What turns the gate or the wah, by the beat. */
  #turner: { s: AudioBufferSourceNode; f: Fader } | null = null;

  readonly #room: Fader;
  readonly #rom = {} as Record<RomKind, Fader>;
  readonly #send: Fader;
  readonly #delays: { d: DelayNode; beats: number }[] = [];
  readonly #always: AudioScheduledSourceNode[] = [];

  constructor(ctx: BaseAudioContext, record: AudioNode, out: AudioNode) {
    this.#ctx = ctx;
    const gain = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; this.#nodes.push(g); return g; };
    // -3 dB is a filter without a peak: nothing is ever fed back louder than it went out.
    const filter = (type: BiquadFilterType, hz: number, q = -3) => {
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; this.#nodes.push(f); return f;
    };
    const chain = (...n: AudioNode[]) => { n.reduce((a, b) => { a.connect(b); return b; }); return n[n.length - 1]; };

    const main = gain();
    this.#main = new Fader(main.gain, 1);
    this.#mix = gain();
    record.connect(main).connect(this.#mix);

    // ── Dykk: what it is played through ──
    const wet = gain(), dry = gain();
    this.#dry = new Fader(dry.gain, 1);
    this.#mix.connect(dry).connect(wet);
    const way = (k: DykkKind, level: number, ...n: AudioNode[]) => {
      const g = gain(0);
      this.#dykk[k] = new Fader(g.gain, 0);
      this.#level[k] = level;
      chain(this.#mix, ...n, g, wet);
    };
    const w1 = filter("lowpass", WATER[0]), w2 = filter("lowpass", WATER[0], 3);
    this.#water = [w1.frequency, w2.frequency];
    // The water moves: a slow swell in how much comes through it.
    const swell = ctx.createOscillator(), much = gain(260);
    swell.frequency.value = 0.8;
    swell.connect(much); much.connect(w1.detune); much.connect(w2.detune);
    swell.start();
    this.#always.push(swell);
    way("water", 1, w1, w2);
    const gate = gain(0);
    this.#gate = gate.gain;
    way("gate", 1, gate);
    const wah = filter("lowpass", 330, 11);
    this.#wah = wah.detune;
    way("wah", 0.92, filter("highpass", 90), wah);
    const crush = ctx.createWaveShaper();
    crush.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(((i - 512) / 512) * 3) * 0.5);
    this.#nodes.push(crush);
    way("phone", 3, filter("highpass", 520), filter("highpass", 520), gain(1.1), crush, filter("lowpass", 2600), filter("lowpass", 2600));

    // ── Rom: where it is played ──
    const sum = gain(), room = gain();
    this.#room = new Fader(room.gain, 1);
    wet.connect(room).connect(sum);
    const echo = (k: RomKind, lines: readonly (readonly [beats: number, back: number])[]) => {
      const g = gain(0);
      this.#rom[k] = new Fader(g.gain, 0);
      for (const [beats, back] of lines) {
        const d = ctx.createDelay(2), tone = filter("lowpass", 3400), low = filter("highpass", 140);
        this.#nodes.push(d);
        chain(wet, d, low, tone, g);
        if (back) chain(tone, gain(back), d);
        this.#delays.push({ d, beats });
      }
      g.connect(sum);
    };
    echo("one", [[0.75, 0]]);
    echo("half", [[0.5, 0.45]]);
    echo("on", [[0.75, 0.55], [1 / 3, 0.5]]);
    const send = gain(0), hall = ctx.createConvolver(), g = gain(0);
    this.#send = new Fader(send.gain, 0);
    this.#rom.hall = new Fader(g.gain, 0);
    hall.buffer = hallOf(ctx);
    this.#nodes.push(hall);
    chain(wet, send, hall, g, sum);

    // ── the guard ──
    const trim = gain(), pre = gain(0.5), top = ctx.createWaveShaper(), post = gain(2), last = gain();
    top.curve = Float32Array.from({ length: 4097 }, (_, i) => Math.max(-0.5, Math.min(0.5, (i - 2048) / 2048)));
    this.#nodes.push(top);
    this.#pre = pre.gain; this.#post = post.gain;
    this.#trim = new Fader(trim.gain, 1);
    this.#out = new Fader(last.gain, 1);
    chain(sum, pre, top, post, trim, last, out);
  }

  readonly #level: Partial<Record<DykkKind, number>> = {};

  /** A record he hears from `at`: read once now, so that a hit costs nothing. */
  song(deck: Deck, buffer: AudioBuffer, at: number): void {
    const ch = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c)), n = buffer.length, rate = buffer.sampleRate;
    let peak = 0;
    const sums = new Float64Array(Math.ceil(n / HOP) + 1);
    for (let i = 0; i < n; i++) {
      let e = 0;
      for (const d of ch) { const v = d[i]; e += v * v; if (v > peak) peak = v; else if (-v > peak) peak = -v; }
      sums[Math.floor(i / HOP) + 1] += e / ch.length;
    }
    for (let i = 1; i < sums.length; i++) sums[i] += sums[i - 1];
    const side: Side = { buffer, back: this.#buffer(ch.map(backwards), rate), ch, rate, peak: Math.max(peak, 0.05), loudest: 0, sums };
    for (let b = 0; b < deck.len - deck.beat / 2; b += deck.beat) side.loudest = Math.max(side.loudest, loud(side, b, deck.beat));
    // The one before it may still be held.
    for (const d of [...this.#sides.keys()].slice(0, -1)) this.#sides.delete(d);
    this.#sides.set(deck, side);
    this.#pre.setValueAtTime(0.5 / side.peak, at);
    this.#post.setValueAtTime(2 * side.peak, at);
    for (const { d, beats } of this.#delays) d.delayTime.setValueAtTime(beats * deck.beat, at);
  }

  /** How loud a bit of the record is, for punch.ts to choose by. */
  loud(deck: Deck, from: number, len: number): number { const s = this.#sides.get(deck); return s ? loud(s, wrap(deck, from), len) : 0; }

  /** Whether anything at all is held from `at`: the record alone is never touched. */
  bent(on: boolean, at: number): void { this.#trim.go(at, on ? [TRIM, SOFT] : [1, Math.max(BACK, this.#rung - at)]); }

  /** The needle goes where `h` says, from `at`; with neither Hakk nor Snu it is the song again. */
  head(h: Head, at: number): void {
    if (this.#voice) {
      this.#voice.f.go(at, [0, OFF]);
      this.#voice.src.stop(at + OFF + 0.005);
      this.#voice = null;
    }
    const { cut, turn } = h, deck = cut?.deck ?? turn?.deck, side = deck && this.#sides.get(deck);
    if (!deck || !side) { this.#main.go(at, [1, OFF]); return; }
    this.#main.go(at, [0, OFF]);

    // Pressed now, or come back to: `u` seconds into it either way.
    const u = Math.max(0, at - Math.max(cut?.at ?? 0, turn?.at ?? 0)), pos = headAt(h, at);
    if (turn?.kind === "stop" && u >= STOP_S) return;   // the record stands still
    const { ch, rate } = side, seam = Math.round(rate * 0.0045), src = this.#ctx.createBufferSource();
    const from = cut ? Math.round(wrap(deck, cut.start) * rate) : 0, n = cut ? Math.round(cut.len * rate) : 0;
    let offset = 0, level = 1;
    src.loop = true;
    if (turn?.kind === "scratch") {
      const bit = ch.map((d) => scratchOf(d, rate, cut ? cut.start : wrap(deck, turn.from), strokes(deck.beat, cut)));
      src.buffer = this.#buffer(bit, rate);
      level = side.loudest / Math.max(1e-4, rms(bit[0]));
      offset = mod(u, src.buffer.duration);
    } else if (cut) {
      const round = ch.map((d) => loopOf(d, from, n, seam)), back = turn?.kind === "back";
      level = side.loudest / Math.max(1e-4, rms(round[0]));
      if (turn) {
        src.buffer = this.#buffer(back ? round.map(backwards) : round, rate);
        offset = mod(back ? cut.start - pos : pos - cut.start, cut.len);
      } else {
        // The first time round is short, up to the record's beat; then the bit goes round in time.
        const n1 = cut.first < cut.len ? Math.round(cut.first * rate) : 0;
        src.buffer = this.#buffer(ch.map((d, c) => { const all = new Float32Array(n1 + n); if (n1) all.set(loopOf(d, from, n1, seam)); all.set(round[c], n1); return all; }), rate);
        src.loopStart = n1 / rate; src.loopEnd = (n1 + n) / rate;
        offset = n1 && u < cut.first ? u : n1 / rate + cutPhase(cut, at);
      }
    } else {
      src.buffer = turn!.kind === "back" ? side.back : side.buffer;
      offset = turn!.kind === "back" ? mod(-wrap(deck, pos), deck.len) : wrap(deck, pos);
    }
    level = Math.min(1, level * 0.9);
    // Half as fast, a beat is as loud for twice as long; and the shortest bits are nothing but attack.
    if (turn?.kind === "slow") level *= 0.86;
    if (cut && cut.len < deck.beat * 0.2) level *= 0.65;

    const g = this.#ctx.createGain(), f = new Fader(g.gain, 0);
    src.connect(g).connect(this.#mix);
    src.onended = () => g.disconnect();
    src.start(at, offset);
    if (turn?.kind === "stop") {
      src.playbackRate.setValueAtTime(stopRate(u), at); src.playbackRate.linearRampToValueAtTime(0, at + STOP_S - u);
      // Gone before it stands still: a sample held is not silence.
      const hold = Math.max(0, STOP_S * 0.65 - u - OFF);
      f.go(at, [level, OFF], [level, hold], [0, Math.max(OFF, STOP_S * 0.98 - u - hold - OFF)]);
      src.stop(at + STOP_S - u + OFF);
    } else {
      if (turn?.kind === "slow") {
        src.playbackRate.setValueAtTime(1 - (1 - SLOW) * Math.min(1, u / SLOW_S), at);
        if (u < SLOW_S) src.playbackRate.linearRampToValueAtTime(SLOW, at + SLOW_S - u);
      }
      f.go(at, [level, cut && !turn ? ON : OFF]);
    }
    this.#voice = { src, f };
  }

  /** Dykk, or out of it. `deck` gives the beat the gate and the wah go by. */
  dykk(k: DykkKind | null, deck: Deck, at: number): void {
    this.#dry.go(at, [k ? 0 : 1, SOFT]);
    for (const id of Object.keys(this.#dykk) as DykkKind[]) if (id === k || this.#dykk[id].at(at) > 0) this.#dykk[id].go(at, [id === k ? this.#level[id]! : 0, SOFT]);
    if (this.#turner) { this.#turner.f.go(at, [0, SOFT]); this.#turner.s.stop(at + SOFT + 0.005); this.#turner = null; }
    this.press(0, at);
    if (k !== "gate" && k !== "wah") return;
    // A curve one beat (or half) long that turns the gain or the filter, from where the beat is now.
    const round = k === "gate" ? deck.beat / 2 : deck.beat, s = this.#ctx.createBufferSource(), rate = this.#ctx.sampleRate, n = Math.round(round * rate);
    s.buffer = this.#buffer([Float32Array.from({ length: n }, (_, i) => (k === "gate" ? gateAt(i / rate, round) : wahAt(i / n) * WAH_CENTS))], rate);
    s.loop = true;
    const g = this.#ctx.createGain(), f = new Fader(g.gain, 0);
    s.connect(g).connect(k === "gate" ? this.#gate : this.#wah);
    f.go(at, [1, SOFT]);
    const into = mod(at - deck.t0, round);
    // Shut at once under his hand, and then with the beat.
    if (k === "gate" && into < round / 2) s.start(at + round - into, 0); else s.start(at, into);
    s.onended = () => g.disconnect();
    this.#turner = { s, f };
  }
  /** How hard he bears down, 0..1: deeper under water. */
  press(v: number, at: number): void {
    for (const f of this.#water) f.setTargetAtTime(WATER[0] * (WATER[1] / WATER[0]) ** Math.max(0, Math.min(1, v)), at, 0.05);
  }

  rom(k: RomKind | null, at: number): void {
    this.#room.go(at, [k ? DRY[k] : 1, SOFT]);
    const last = (Object.keys(this.#rom) as RomKind[]).find((id) => this.#rom[id].at(at) > 0);
    this.#rung = k ? 0 : at + (last ? RING[last] : 0);
    this.#send.go(at, [k === "hall" ? 1 : 0, SOFT]);
    for (const id of Object.keys(this.#rom) as RomKind[]) {
      if (id === k) this.#rom[id].go(at, [WET[id], SOFT]);
      // It rings on a little over the song; into another room it makes way.
      else if (this.#rom[id].at(at) > 0) this.#rom[id].go(at, ...(k ? [[0, 0.06] as const] : [[WET[id] * 0.5, 0.03] as const, [0, RING[id]] as const]));
    }
  }

  /** The game is over: silent in 20 ms, and off the bus a moment later. */
  close(at: number): void {
    this.#out.go(at, [0, 0.02]);
    for (const s of [this.#voice?.src, this.#turner?.s, ...this.#always]) s?.stop(at + 0.05);
  }
  /** Every node off, once it is silent: the echoes would otherwise keep themselves alive. */
  free(): void { for (const n of this.#nodes) n.disconnect(); }

  #buffer(ch: Float32Array<ArrayBuffer>[], rate: number): AudioBuffer {
    const b = this.#ctx.createBuffer(ch.length, ch[0].length, rate);
    ch.forEach((d, c) => b.copyToChannel(d, c));
    return b;
  }
}

/** How muffled, in Hz: at the lightest touch, and as hard as he can. */
const WATER = [620, 210] as const;
const WAH_CENTS = 2900;
/** The song itself under each room, and the room. */
const DRY: Record<RomKind, number> = { one: 0.72, half: 0.66, hall: 0.4, on: 0.5 };
const WET: Record<RomKind, number> = { one: 0.72, half: 0.66, hall: 0.9, on: 0.62 };

/** Open for the first half, shut for the second, with edges of 5 ms. */
export function gateAt(s: number, round: number): number {
  const open = round / 2, e = 0.005;
  return s < e ? s / e : s < open ? 1 : s < open + e ? 1 - (s - open) / e : 0;
}
/** Open like a mouth and shut again: "waah", once round, 0..1. */
export const wahAt = (x: number): number => (x < 0.3 ? Math.sin((x / 0.3) * (Math.PI / 2)) ** 2 : Math.cos(((x - 0.3) / 0.7) * (Math.PI / 2)) ** 2);

function loud(s: Side, from: number, len: number): number {
  const N = s.sums.length - 1, a = Math.floor((from * s.rate) / HOP), n = Math.max(1, Math.round((len * s.rate) / HOP));
  const to = (i: number) => Math.floor(i / N) * s.sums[N] + s.sums[mod(i, N)];
  return Math.sqrt((to(a + n) - to(a)) / (n * HOP));
}

/** A large hall, made here: noise that dies away over two seconds, darker as it goes. The same one every time. */
function hallOf(ctx: BaseAudioContext): AudioBuffer {
  const rate = ctx.sampleRate, n = Math.round(rate * 2.2), b = ctx.createBuffer(2, n, rate);
  let seed = 11;
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let y = 0;
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
      const x = (seed / 0x3fffffff - 1) * Math.exp(-3.1 * t) * Math.min(1, t / 0.012);
      y += (x - y) * (0.55 * Math.exp(-1.1 * t) + 0.06);
      d[i] = y;
    }
  }
  return b;
}
