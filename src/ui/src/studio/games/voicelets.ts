/**
 * The ghost, the singing robot and the water: what they do to a voice, as audio worklets. The
 * source is text, loaded with the pitch shifter (voice.ts loadShifter), so voicelets.test.ts runs
 * the very same code under node.
 *
 * GHOST AND SINGING ROBOT are one machine, a vocoder: 187 times a second it takes the last 21 ms of
 * the voice, sees how strong it is at every pitch (its shape, without its tones), and gives that
 * shape to something else. The words are in the shape, not in the tone, so they come through on
 * something with no voice in it: noise (the ghost whispers), or a chord (the robot sings).
 *   The something else is evened out first, so what comes out is as loud as what went in, quiet or
 *   loud. In the review's sketch it was 6 and 12 dB louder on a quiet voice.
 *   Over 3.2 kHz the robot is noise too: an s has no tone, and a chord has none to lend it.
 *   A bank of 14 to 28 filters, as in the sketch, was tried first: a speech recogniser then got at
 *   most 6 words in 10 of the ghost, and with this nearly all of them. It is 21 ms late.
 *
 * WATER is the voice through a filter that opens and closes slowly, on a delay that swings (the
 * pitch sways with it), with bubbles that rise while he speaks and a moment after. A little of the
 * bright sound is let past the filter: with none of it nobody hears which word it was.
 *
 * None of them feeds back into itself. Each stops for good at any message (voice.ts `off`), and
 * does nothing while nothing comes in, so a voice that waits costs next to nothing.
 */

/** What a vocoder sounds of. No `chords`: noise. */
export interface Vocoder {
  /** The notes of each chord in Hz, all of the same length. A pause in the voice moves on to the next. */
  chords?: readonly (readonly number[])[];
  /** Seconds a sound takes to die away: a breath after every word. None: as fast as the voice. */
  breath?: number;
  /** 0..1: a wind that wanders through it. */
  wind?: number;
}
export interface Water {
  /** How far the pitch sways, 1 as live. */
  sway?: number;
  /** Bubbles a second while there is a voice. */
  bubbles?: number;
}

/** C, F and G, with a top note that climbs: what is said in one breath is one held chord. */
export const CHORDS: readonly (readonly number[])[] = [
  [130.81, 196.0, 261.63, 329.63], [174.61, 220.0, 261.63, 349.23], [146.83, 196.0, 246.94, 392.0],
];

export const VOICELETS = `
/* Under this (-100 dB) nothing comes in; after this long of it the machine rests. */
const PB_NOTHING = 1e-5, PB_REST_S = 0.6;
const pbLoud = (a) => { let m = 0; if (a) for (let i = 0; i < a.length; i++) { const v = a[i] < 0 ? -a[i] : a[i]; if (v > m) m = v; } return m; };

class PbVocoder extends AudioWorkletProcessor {
  constructor(o) {
    super();
    const p = (o && o.processorOptions) || {}, N = (this.N = 1024), sr = sampleRate;
    this.on = true; this.port.onmessage = () => { this.on = false; };
    this.chords = p.chords || null; this.chord = 0; this.wind = p.wind || 0;
    this.hop = N / 4; this.keep = Math.exp(-this.hop / sr / (p.breath || 0.001));
    this.win = new Float64Array(N); this.cos = new Float64Array(N / 2); this.sin = new Float64Array(N / 2); this.rev = new Uint16Array(N);
    for (let i = 0; i < N; i++) { this.win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N); this.rev[i] = (this.rev[i >> 1] >> 1) | (i & 1 ? N / 2 : 0); }
    for (let i = 0; i < N / 2; i++) { this.cos[i] = Math.cos((2 * Math.PI * i) / N); this.sin[i] = -Math.sin((2 * Math.PI * i) / N); }
    this.a = new Float32Array(N); this.b = new Float32Array(N); this.y = new Float32Array(N); this.at = 0;     // the voice, the chord, what comes out
    this.re = new Float64Array(N); this.im = new Float64Array(N);
    const H = (this.H = N / 2 + 1); this.v = new Float64Array(H); this.c = new Float64Array(H); this.sum = new Float64Array(H + 1); this.was = new Float64Array(H);
    this.cr = new Float64Array(H); this.ci = new Float64Array(H);
    this.tones = this.chords ? Math.round((3200 * N) / sr) : 0;
    this.ph = new Float64Array(8); this.hz = this.chords ? Float64Array.from(this.chords[0]) : new Float64Array(0);
    this.t = 0; this.quiet = 1e9; this.asleep = true;
  }
  fft() {
    const re = this.re, im = this.im, N = this.N, rev = this.rev;
    for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let half = 1, step = N / 2; half < N; half *= 2, step /= 2) for (let i = 0; i < N; i += 2 * half) for (let j = 0, k = 0; j < half; j++, k += step) {
      const c = this.cos[k], s = this.sin[k], p = i + j, q = p + half, x = re[q] * c - im[q] * s, y = re[q] * s + im[q] * c;
      re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y;
    }
  }
  /* The shape of a spectrum without its tones: each step the mean of its neighbours, 170 Hz to each side. */
  shape(p) {
    const H = this.H, s = this.sum, w = 3;
    for (let k = 0; k < H; k++) s[k + 1] = s[k] + p[k];
    for (let k = 0; k < H; k++) { const a = k > w ? k - w : 0, b = k + w < H ? k + w + 1 : H; p[k] = (s[b] - s[a]) / (b - a); }
  }
  /* One sample of the chord: a saw a note, with a singer's slow shake. */
  sing() {
    const to = this.chords[this.chord], sr = sampleRate, v = (1 + 0.006 * Math.sin(2 * Math.PI * 5.2 * this.t)) / sr; let c = 0;
    for (let j = 0; j < to.length; j++) {
      this.hz[j] += (to[j] - this.hz[j]) * 0.0005;      // slides to the next chord, about 40 ms
      const d = this.hz[j] * v; let q = this.ph[j] + d; if (q >= 1) q -= 1; this.ph[j] = q;
      let s = 2 * q - 1;                                // its corner rounded (polyBLEP)
      if (q < d) { const x = q / d; s -= x + x - x * x - 1; } else if (q > 1 - d) { const x = (q - 1) / d; s -= x * x + x + x + 1; }
      c += s;
    }
    return c;
  }
  frame() {
    const N = this.N, H = this.H, re = this.re, im = this.im, v = this.v, c = this.c, at = this.at, win = this.win;
    // Voice and chord in one transform: the one is the real part, the other the imaginary.
    for (let i = 0; i < N; i++) { const j = (at + i) & (N - 1); re[i] = this.a[j] * win[i]; im[i] = this.b[j] * win[i]; }
    this.fft();
    for (let k = 0; k < H; k++) {
      const m = (N - k) & (N - 1), vr = (re[k] + re[m]) / 2, vi = (im[k] - im[m]) / 2, cr = (im[k] + im[m]) / 2, ci = (re[m] - re[k]) / 2;
      v[k] = vr * vr + vi * vi; c[k] = cr * cr + ci * ci; this.cr[k] = cr; this.ci[k] = ci;
    }
    this.shape(v);
    if (this.tones) this.shape(c);
    const blow = 20 + 14 * Math.sin(2 * Math.PI * 0.31 * this.t) + 5 * Math.sin(2 * Math.PI * 0.83 * this.t);
    for (let k = 0; k < H; k++) {
      const e = (v[k] = this.was[k] = Math.max(v[k], this.was[k] * this.keep));
      let g = Math.sqrt(e), x, y;
      if (k < this.tones) { g /= Math.sqrt(c[k] + 1e-9); x = this.cr[k]; y = this.ci[k]; }
      // Any phase at all is noise. Its pieces do not fall in step with one another as a tone's do: twice as strong, for as loud.
      else { const r = Math.floor(Math.random() * N), t = r & (N / 2 - 1), s = r === t ? 2 : -2; x = s * this.cos[t]; y = s * this.sin[t]; }
      if (this.wind) { const d = (k - blow) / 8; g *= 1 + this.wind * ((d > -3 && d < 3 ? 1.6 * Math.exp(-d * d) : 0) - 0.2); }
      if (k === 0 || k === H - 1) g = 0;
      // Turned round (re and im change places), the same transform goes back.
      re[k] = y * g; im[k] = x * g;
      if (k > 0 && k < H - 1) { re[N - k] = -y * g; im[N - k] = x * g; }
    }
    this.fft();
    // Four pieces overlap: windowed twice they add up to 1.5.
    for (let i = 0; i < N; i++) this.y[(at + i) & (N - 1)] += (im[i] * win[i]) / (1.5 * N);
  }
  process(inputs, outputs) {
    if (!this.on) return false;
    const x = inputs[0] && inputs[0][0], y = outputs[0] && outputs[0][0];
    if (!y) return true;
    const len = y.length, dt = 1 / sampleRate;
    if (pbLoud(x) > PB_NOTHING) {
      if (this.chords && !this.asleep && this.quiet > 0.3) this.chord = (this.chord + 1) % this.chords.length;
      this.quiet = 0; this.asleep = false;
    } else {
      if (this.asleep) return true;
      this.quiet += len * dt;
      if (this.quiet > PB_REST_S) { this.asleep = true; this.a.fill(0); this.y.fill(0); this.was.fill(0); if (this.chords) this.chord = (this.chord + 1) % this.chords.length; return true; }
    }
    for (let i = 0; i < len; i++) {
      this.t += dt;
      y[i] = this.y[this.at]; this.y[this.at] = 0;
      this.a[this.at] = x ? x[i] : 0; if (this.chords) this.b[this.at] = this.sing();
      this.at = (this.at + 1) & (this.N - 1);
      if (this.at % this.hop === 0) this.frame();
    }
    return true;
  }
}
registerProcessor("pb-vocoder", PbVocoder);

class PbWater extends AudioWorkletProcessor {
  constructor(o) {
    super();
    const p = (o && o.processorOptions) || {};
    this.on = true; this.port.onmessage = () => { this.on = false; };
    this.sway = p.sway || 1; this.every = 1 / (p.bubbles || 6);
    this.n = 1 << 12; this.buf = new Float32Array(this.n); this.i = 0; this.t = 0;
    this.a = 0; this.b = 0; this.env = 0; this.next = 0; this.quiet = 1e9;
    this.up = []; for (let j = 0; j < 6; j++) this.up.push({ left: 0, of: 1, hz: 0, ph: 0, amp: 0 });
  }
  process(inputs, outputs) {
    if (!this.on) return false;
    const x = inputs[0] && inputs[0][0], y = outputs[0] && outputs[0][0], sr = sampleRate;
    if (!y) return true;
    const len = y.length, W = 2 * Math.PI;
    if (pbLoud(x) > PB_NOTHING) this.quiet = 0; else { this.quiet += len / sr; if (this.quiet > PB_REST_S + 0.6) { if (this.env) { this.env = this.a = this.b = 0; this.buf.fill(0); } return true; } }
    for (let i = 0; i < len; i++) {
      this.buf[this.i] = x ? x[i] : 0;
      const t = (this.t += 1 / sr);
      // The sway: two slow swings that never fall together. 3 to 11 ms late, 7 in the middle.
      const d = sr * (0.007 + this.sway * (0.0024 * Math.sin(W * 2.3 * t) + 0.0013 * Math.sin(W * 3.7 * t + 1)));
      let q = this.i - d; if (q < 0) q += this.n;
      const f = Math.floor(q), v = this.buf[f] + (this.buf[(f + 1) % this.n] - this.buf[f]) * (q - f);
      this.i = (this.i + 1) % this.n;
      // The water: a low-pass that opens and closes, 500 to 1270 Hz, and a little of what it stops.
      if ((i & 15) === 0) { const fc = 800 * 2 ** (0.45 * Math.sin(W * 1.7 * t) + 0.22 * Math.sin(W * 5.3 * t)); this.g = Math.tan((Math.PI * fc) / sr); this.k = 1 / 1.7; this.h = 1 / (1 + this.g * (this.g + this.k)); }
      const hi = (v - (this.g + this.k) * this.a - this.b) * this.h, bp = this.g * hi + this.a, lo = this.g * bp + this.b;
      this.a = this.g * hi + bp; this.b = this.g * bp + lo;
      let s = lo + 0.16 * hi;
      // Bubbles: each a small tone that runs upwards, as strong as the voice is.
      const e = v < 0 ? -v : v; this.env += (e > this.env ? 0.0012 : 0.00009) * (e - this.env);
      this.next -= 1 / sr;
      if (this.next <= 0 && this.env > PB_NOTHING * 10) {
        this.next = this.every * (0.35 + 1.3 * Math.random());
        let u = null;
        for (let j = 0; j < 6; j++) if (this.up[j].left <= 0) u = this.up[j];
        if (u) { u.of = u.left = Math.floor(sr * (0.05 + 0.08 * Math.random())); u.hz = 380 + 620 * Math.random() ** 1.5; u.ph = 0; u.amp = this.env * (0.7 + 0.8 * Math.random()); }
      }
      for (let j = 0; j < 6; j++) {
        const u = this.up[j];
        if (u.left <= 0) continue;
        const at = 1 - u.left / u.of; u.left--;
        u.ph += (W * u.hz * (1 + 1.5 * at * at)) / sr;
        s += u.amp * Math.sin(u.ph) * Math.min(1, at * 12) * (1 - at) ** 1.5;
      }
      y[i] = s;
    }
    return true;
  }
}
registerProcessor("pb-water", PbWater);`;
