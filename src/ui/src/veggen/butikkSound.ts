/**
 * Platebutikken's small sounds, synthesised (from the approved prototype, proto-butikk): a flick
 * of cardboard, a knock on a crate, the charge while she holds "Ta med hjem", a whoosh, the
 * landing, the sparkle of a card filling. UI sounds only, a fraction of a second each, through
 * the page's own WebAudio context; never music, never the speaker in her room.
 *
 * The context is made on her first key or tap (`wake`), never before: the browser would refuse
 * it anyway, and the house rule is that nothing makes a sound she did not ask for.
 */
let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;

export function wake(): void {
  if (ctx) { if (ctx.state === "suspended") void ctx.resume(); return; }
  ctx = new AudioContext({ latencyHint: "interactive" });
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 6;
  out = ctx.createGain(); out.gain.value = 0.55;
  out.connect(comp).connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
const ready = () => (ctx && out && ctx.state === "running" ? ctx : null);

function env(g: GainNode, t: number, peak: number, attack: number, decay: number): void {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}
function tone(type: OscillatorType, f: number, t: number, peak: number, attack: number, decay: number, f2?: number): void {
  const c = ctx!; const o = c.createOscillator(); const g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + attack + decay);
  env(g, t, peak, attack, decay);
  o.connect(g).connect(out!); o.start(t); o.stop(t + attack + decay + 0.05);
}
function noise(t: number, dur: number, peak: number, type: BiquadFilterType, f: number, f2?: number, q = 1.2): void {
  const c = ctx!; const s = c.createBufferSource(); s.buffer = noiseBuf;
  const bp = c.createBiquadFilter(); bp.type = type; bp.Q.value = q; bp.frequency.setValueAtTime(f, t);
  if (f2) bp.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = c.createGain(); env(g, t, peak, Math.min(0.01, dur / 4), dur);
  s.connect(bp).connect(g).connect(out!); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
}

/** A sleeve flicked past in the rack. */
export function flick(): void {
  const c = ready(); if (!c) return; const t = c.currentTime;
  noise(t, 0.045, 0.5, "bandpass", 2600 + Math.random() * 900, 1400, 1.6);
  tone("sine", 1800 + Math.random() * 300, t, 0.04, 0.002, 0.03);
}
/** Moving to another crate: a knock on wood. */
export function knock(): void {
  const c = ready(); if (!c) return; const t = c.currentTime;
  tone("sine", 210, t, 0.5, 0.003, 0.12, 140);
  noise(t, 0.05, 0.25, "bandpass", 900, 600, 2);
}
/** A soft pop for opening and closing. */
export function pop(up = true): void {
  const c = ready(); if (!c) return; const t = c.currentTime;
  tone("sine", up ? 520 : 700, t, 0.22, 0.004, 0.09, up ? 780 : 420);
}
/** "Not that one": two soft notes going down. */
export function nope(): void {
  const c = ready(); if (!c) return; const t = c.currentTime;
  tone("triangle", 392, t, 0.2, 0.005, 0.12); tone("triangle", 311, t + 0.11, 0.2, 0.005, 0.16);
}

/** While she holds: a rising shimmer. Returns a stop function (cancel or complete). */
export function charge(ms: number): () => void {
  const c = ready(); if (!c) return () => {};
  const t = c.currentTime; const o = c.createOscillator(); const o2 = c.createOscillator(); const g = c.createGain();
  o.type = "triangle"; o2.type = "sine";
  o.frequency.setValueAtTime(330, t); o.frequency.exponentialRampToValueAtTime(880, t + ms / 1000);
  o2.frequency.setValueAtTime(495, t); o2.frequency.exponentialRampToValueAtTime(1320, t + ms / 1000);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + ms / 1000);
  o.connect(g); o2.connect(g); g.connect(out!); o.start(t); o2.start(t);
  return () => {
    const n = c.currentTime;
    g.gain.cancelScheduledValues(n); g.gain.setValueAtTime(Math.max(g.gain.value, 0.0001), n);
    g.gain.exponentialRampToValueAtTime(0.0001, n + 0.08);
    o.stop(n + 0.1); o2.stop(n + 0.1);
  };
}
/** Off the rack and through the air. */
export function whoosh(): void {
  const c = ready(); if (!c) return; const t = c.currentTime;
  noise(t, 0.7, 0.55, "bandpass", 380, 3200, 0.9);
}
/** On the wall: a thump, then a bright little chord that climbs. */
export function land(): void {
  const c = ready(); if (!c) return; const t = c.currentTime;
  tone("sine", 120, t, 0.8, 0.004, 0.22, 55);
  noise(t, 0.06, 0.3, "lowpass", 1400);
  [1046.5, 1318.5, 1568, 2093].forEach((f, i) => {
    tone("triangle", f, t + 0.09 + i * 0.07, 0.16, 0.004, 0.5);
    tone("sine", f * 2, t + 0.09 + i * 0.07, 0.03, 0.004, 0.3);
  });
}
/** The card fills: glittering blips. */
export function sparkle(n = 9): void {
  const c = ready(); if (!c) return; const t = c.currentTime;
  for (let i = 0; i < n; i++) tone("sine", 2000 + Math.random() * 2600, t + i * 0.045 + Math.random() * 0.02, 0.05, 0.002, 0.14);
}
/** A present unwrapped (gave.ts): paper torn, then bells climbing as the lid flies. */
export function unwrap(): void {
  const c = ready(); if (!c) return; const t = c.currentTime;
  noise(t, 0.42, 0.22, "bandpass", 1800, 5200, 0.8);
  noise(t + 0.46, 0.5, 0.2, "highpass", 900, 6000, 0.7);
  [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568].forEach((f, i) => {
    tone("triangle", f, t + 0.5 + i * 0.09, 0.16, 0.004, 0.5);
    tone("sine", f * 2, t + 0.5 + i * 0.09, 0.05, 0.004, 0.7);
  });
  for (let i = 0; i < 16; i++) tone("sine", 2000 + Math.random() * 2600, t + 1.05 + i * 0.06 + Math.random() * 0.03, 0.045, 0.002, 0.16);
}
/** A card turned over / a page turned. */
export function turn(): void {
  const c = ready(); if (!c) return; const t = c.currentTime;
  noise(t, 0.16, 0.35, "highpass", 1800, 5000, 0.7);
}
/** "Ny nummer 1!": three notes up. */
export function crown(): void {
  const c = ready(); if (!c) return; const t = c.currentTime;
  [784, 988, 1318.5].forEach((f, i) => tone("triangle", f, t + i * 0.08, 0.18, 0.004, 0.32));
}
