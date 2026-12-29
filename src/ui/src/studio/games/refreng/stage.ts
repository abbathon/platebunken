/**
 * The concert of "Rop refrenget", on one canvas. The verses are the singer's, in one white light.
 * Before a refrain he holds the microphone out, over the heads of the crowd, right at the one who
 * looks: that is how a singer says "you". Three lamps on it count. What the shout lights stays lit,
 * and every refrain puts one more thing on the stage (`step`, rules.ts STEPS):
 *
 *   1 coloured lights   2 the drummer   3 the guitar   4 the wall of light   5 two dancers
 *   6 the mirror ball   7 fire          and a bigger crowd each time
 *
 * It draws only when asked (index.ts), so a song that stands still costs nothing. What never moves
 * is drawn once, on a canvas of its own; no blur, no filter.
 */
import { BODIES, EYES_Y } from "../scenes.ts";

/** The world; the canvas shows all of its height, and cuts or fills the sides. */
export const W = 1600, H = 900;

export interface Look {
  /** Seconds, for what sways by itself. Stands still when the song does. */
  t: number;
  /** The singer sings: a verse, or a refrain. */
  sings: boolean;
  /** 3, 2, 1, or 0. */
  count: number;
  /** The microphone is his. */
  mine: boolean;
  /** How full this refrain is, and how loud he is now, 0..1. */
  fill: number; voice: number;
  /** How loud the record is now, 0..1. */
  level: number;
  step: number;
  /** One lamp on the truss for each refrain. */
  lit: readonly boolean[];
  over: boolean;
  /** The covers hang in front: no singer, and no microphone. */
  shelf: boolean;
}

const TAU = Math.PI * 2;
const ease = (x: number) => 1 - (1 - x) ** 3;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const MIC = { x: 800, y: 610, r: 118 }, HAND = { x: 652, y: 566 };
interface Bit { x: number; y: number; vx: number; vy: number; a: number; va: number; c: string; s: number }

export class Stage {
  #cv: HTMLCanvasElement; #g: CanvasRenderingContext2D;
  #back = document.createElement("canvas");
  #bodies = BODIES.map((b) => new Path2D(pathOf(b)));
  #c: string[] = ["#f5a", "#5cf", "#fd6"]; #img: HTMLImageElement | null = null;
  #calm: boolean;
  /** Where things are on their way to: each goes there by itself. */
  #out = 0; #hype = 0; #bang = 1; #bangs = 0; #beat = 0; #grown = new Array<number>(8).fill(0); #lamps = [0, 0, 0]; #bulbs: number[] = [];
  #bits: Bit[] = [];

  constructor(cv: HTMLCanvasElement, calm: boolean) { this.#cv = cv; this.#g = cv.getContext("2d")!; this.#calm = calm; this.fit(); }

  /** Another song: its colours and its cover on the wall, and an empty stage. */
  dress(colours: readonly string[], img: HTMLImageElement | null): void {
    this.#c = [...colours]; this.#img = img;
    this.#out = this.#hype = this.#beat = 0; this.#bang = 1; this.#grown.fill(0); this.#lamps = [0, 0, 0]; this.#bulbs = []; this.#bits = [];
    this.#paintBack();
  }
  fit(): void {
    // Never more than the world is wide: the kiosk's own graphics have enough to do.
    const w = this.#cv.clientWidth || W, h = this.#cv.clientHeight || H, k = Math.min(1, W / w);
    this.#cv.width = Math.round(w * k); this.#cv.height = Math.round(h * k);
    this.#paintBack();
  }
  /** He lit a refrain, or the song is over. */
  bang(size = 1): void {
    this.#bang = 0; this.#bangs = size;
    if (this.#calm) return;
    for (let i = 0; i < 90 * size; i++) {
      const a = -Math.PI * (0.12 + 0.76 * Math.random()), v = 500 + Math.random() * 900;
      this.#bits.push({ x: MIC.x + (Math.random() - 0.5) * 900, y: 640, vx: Math.cos(a) * v * 0.7, vy: Math.sin(a) * v, a: Math.random() * TAU, va: (Math.random() - 0.5) * 14, c: this.#c[i % 3], s: 9 + Math.random() * 10 });
    }
    if (this.#bits.length > 260) this.#bits.splice(0, this.#bits.length - 260);
  }
  /** Something is still on its way, though the song stands. */
  get moving(): boolean { return this.#bits.length > 0 || this.#bang < 1; }

  #view(g: CanvasRenderingContext2D): void {
    const k = Math.max(this.#cv.height / H, this.#cv.width / W);
    g.setTransform(k, 0, 0, k, (this.#cv.width - W * k) / 2, this.#cv.height - H * k);
  }

  draw(s: Look, dt: number): void {
    const g = this.#g, go = (from: number, to: number, speed: number) => from + (to - from) * Math.min(1, dt * speed);
    const bob = this.#calm ? 0 : 1;
    this.#out = go(this.#out, s.shelf || s.over ? 0 : s.mine || s.count ? 1 : 0, 7);
    this.#hype = go(this.#hype, s.over ? 1 : s.voice, s.voice > this.#hype ? 14 : 3);
    this.#beat = Math.max(s.level, go(this.#beat, s.level, 6));
    this.#bang = Math.min(1, this.#bang + dt / 1.1);
    for (let i = 1; i < 8; i++) this.#grown[i] = go(this.#grown[i], s.step >= i ? 1 : 0, 4);
    this.#lamps.forEach((v, i) => { this.#lamps[i] = go(v, s.mine || (s.count && 3 - s.count >= i) ? 1 : 0, 18); });
    s.lit.forEach((on, i) => { this.#bulbs[i] = go(this.#bulbs[i] ?? 0, on ? 1 : 0, 6); });

    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
    g.drawImage(this.#back, 0, 0);
    this.#view(g);
    this.#wall(s);
    if (s.shelf) { g.globalAlpha = 0.5; g.fillStyle = "#0b060d"; g.fillRect(-400, 0, W + 800, H); g.globalAlpha = 1; }
    this.#lights(s, bob);
    this.#truss(s);
    this.#band(s, bob);
    if (!s.shelf) this.#singer(s, bob);
    this.#fire(s);
    this.#crowd(s, bob);
    if (!s.shelf && this.#out > 0.01) this.#microphone(s);
    this.#flash();
    this.#paper(dt);
  }

  // ── what never moves ──
  #paintBack(): void {
    const b = this.#back, g = b.getContext("2d")!;
    b.width = this.#cv.width; b.height = this.#cv.height;
    const dark = (l: number, c = 0.045) => `oklch(from ${this.#c[0]} ${l} ${c} h)`;
    g.fillStyle = dark(0.17); g.fillRect(0, 0, b.width, b.height);
    this.#view(g);
    const sky = g.createRadialGradient(800, 420, 60, 800, 420, 1000);
    sky.addColorStop(0, dark(0.38, 0.09)); sky.addColorStop(0.55, dark(0.24, 0.06)); sky.addColorStop(1, dark(0.14, 0.04));
    g.fillStyle = sky; g.fillRect(-400, 0, W + 800, H);
    // The curtains at the sides, in folds.
    for (const side of [0, 1]) for (let i = 0; i < 7; i++) {
      const x = side ? W - 190 + i * 40 + 70 : i * 40 - 160;
      const f = g.createLinearGradient(x, 0, x + 44, 0);
      f.addColorStop(0, dark(0.16, 0.06)); f.addColorStop(0.5, dark(0.31, 0.1)); f.addColorStop(1, dark(0.16, 0.06));
      g.fillStyle = f; g.fillRect(x, 0, 44, 640);
    }
    // His cover on the wall.
    g.fillStyle = dark(0.1, 0.02); g.beginPath(); g.roundRect(594, 104, 412, 412, 14); g.fill();
    if (this.#img) { g.save(); g.beginPath(); g.roundRect(606, 116, 388, 388, 6); g.clip(); g.globalAlpha = 0.92; g.drawImage(this.#img, 606, 116, 388, 388); g.restore(); }
    // The floor and its edge.
    const fl = g.createLinearGradient(0, 560, 0, 740);
    fl.addColorStop(0, dark(0.3, 0.05)); fl.addColorStop(1, dark(0.46, 0.07));
    g.fillStyle = fl; g.beginPath(); g.moveTo(130, 575); g.lineTo(1470, 575); g.lineTo(1640, 730); g.lineTo(-40, 730); g.fill();
    g.fillStyle = dark(0.62, 0.12); g.fillRect(-400, 726, W + 800, 8);
    g.fillStyle = dark(0.12, 0.03); g.fillRect(-400, 734, W + 800, 200);
    for (const x of [250, 1350]) { g.fillStyle = dark(0.1, 0.02); g.beginPath(); g.moveTo(x - 78, 726); g.lineTo(x + 78, 726); g.lineTo(x + 58, 664); g.lineTo(x - 58, 664); g.fill(); }
    // The truss the lamps hang in.
    g.strokeStyle = dark(0.5, 0.03); g.lineWidth = 5; g.beginPath(); g.moveTo(-400, 34); g.lineTo(W + 400, 34); g.moveTo(-400, 76); g.lineTo(W + 400, 76);
    for (let x = -400; x < W + 400; x += 42) { g.moveTo(x, 34); g.lineTo(x + 21, 76); g.lineTo(x + 42, 34); }
    g.stroke();
  }

  // ── what the refrains put there ──
  #wall(s: Look): void {
    const k = this.#grown[4], g = this.#g;
    if (k < 0.02) return;
    // Two fields of light beside the cover that dance with the record.
    for (const side of [-1, 1]) for (let i = 0; i < 9; i++) {
      const h = (60 + 330 * Math.min(1, this.#beat * 1.5) * (0.35 + 0.65 * Math.abs(Math.sin(s.t * (2.1 + i * 0.37) + i * 1.7)))) * k;
      g.fillStyle = this.#c[(i + (side > 0 ? 1 : 0)) % 3]; g.globalAlpha = 0.62 * k;
      const x = 800 + side * (232 + i * 40) - (side < 0 ? 30 : 0);
      g.fillRect(x, 516 - h, 30, h);
    }
    g.globalAlpha = 1;
  }
  #beam(x: number, a: number, wide: number, long: number, c: string, alpha: number): void {
    const g = this.#g;
    g.save(); g.translate(x, 76); g.rotate(a);
    const f = g.createLinearGradient(0, 0, 0, long);
    f.addColorStop(0, c); f.addColorStop(1, "transparent");
    g.globalAlpha = alpha; g.fillStyle = f;
    g.beginPath(); g.moveTo(-10, 0); g.lineTo(10, 0); g.lineTo(wide, long); g.lineTo(-wide, long); g.fill();
    g.restore();
  }
  #lights(s: Look, bob: number): void {
    const g = this.#g, n = this.#grown, sway = (i: number) => Math.sin(s.t * 0.9 + i * 1.9) * 0.2 * bob;
    g.globalCompositeOperation = "lighter";
    // The white one is always there: on the singer, and on the microphone when it is held out.
    if (!s.shelf) this.#beam(560, mix(-0.03, -0.17, this.#out), 120, 660, "#fff4da", 0.4);
    if (this.#out > 0.02) this.#beam(1040, 0.33, 150, 760, "#fff4da", 0.42 * this.#out);
    const up = 0.32 + 0.3 * this.#hype + 0.2 * Math.min(1, this.#beat * 1.5);
    if (n[1] > 0.02) [170, 460, 1140, 1430].forEach((x, i) => this.#beam(x, (i < 2 ? -0.3 : 0.3) + sway(i), 120, 780, this.#c[i % 3], up * n[1]));
    if (n[4] > 0.02) [320, 1280].forEach((x, i) => this.#beam(x, (i ? 0.1 : -0.1) - sway(i + 5), 95, 800, this.#c[(i + 1) % 3], up * n[4]));
    if (n[6] > 0.02) {
      // The ball's spots wander over everything behind the crowd.
      for (let i = 0; i < 34; i++) {
        const a = i * 2.4 + s.t * 0.35 * bob, r = 130 + (i * 97) % 620;
        g.globalAlpha = (0.2 + 0.2 * Math.sin(i * 3 + s.t * 2)) * n[6]; g.fillStyle = i % 4 ? "#fff" : this.#c[i % 3];
        g.beginPath(); g.ellipse(800 + Math.cos(a) * r * 1.25, 330 + Math.sin(a) * r * 0.55, 13, 9, a, 0, TAU); g.fill();
      }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
  }
  #truss(s: Look): void {
    const g = this.#g, n = s.lit.length, gap = Math.min(92, 1240 / Math.max(1, n)), r = Math.min(21, gap * 0.36);
    if (!s.shelf) for (let i = 0; i < n; i++) {
      const x = 800 + (i - (n - 1) / 2) * gap, on = this.#bulbs[i] ?? 0;
      if (on > 0.02) { g.globalAlpha = 0.34 * on; g.fillStyle = "#ffd667"; g.beginPath(); g.arc(x, 57, r * 2.1, 0, TAU); g.fill(); g.globalAlpha = 1; }
      g.fillStyle = "#171019"; g.beginPath(); g.arc(x, 57, r + 5, 0, TAU); g.fill();
      g.fillStyle = on > 0.5 ? "#ffd667" : "#5a4f5c"; g.beginPath(); g.arc(x, 57, r, 0, TAU); g.fill();
      g.fillStyle = "#fff"; g.globalAlpha = 0.25 + 0.6 * on; g.beginPath(); g.arc(x - r * 0.3, 57 - r * 0.3, r * 0.28, 0, TAU); g.fill(); g.globalAlpha = 1;
    }
    const k = this.#grown[6];
    if (k > 0.02) {
      const y = mix(-60, 168, ease(k)), x = 440;
      g.strokeStyle = "#cfc7d2"; g.lineWidth = 4; g.beginPath(); g.moveTo(x, 76); g.lineTo(x, y - 54); g.stroke();
      g.save(); g.beginPath(); g.arc(x, y, 56, 0, TAU); g.clip();
      g.fillStyle = "#8d879a"; g.fillRect(x - 60, y - 60, 120, 120);
      for (let r = 0; r < 7; r++) for (let c = 0; c < 8; c++) {
        g.globalAlpha = 0.25 + 0.75 * Math.abs(Math.sin(r * 2.3 + c * 1.7 + s.t * 1.4)); g.fillStyle = (r + c) % 5 ? "#fff" : this.#c[c % 3];
        g.fillRect(x - 58 + c * 15 + ((r % 2) * 6), y - 56 + r * 16.5, 12, 14);
      }
      g.restore(); g.globalAlpha = 1;
    }
  }

  // ── those who play ──
  /** One of the crew (scenes.ts creature), standing on (x, y), `h` high. */
  #who(kind: number, x: number, y: number, h: number, c: string, o: { mouth?: number; tilt?: number; look?: number; dy?: number } = {}): void {
    const g = this.#g, k = h / 130, ey = EYES_Y[kind];
    g.save(); g.translate(x, y - (o.dy ?? 0)); g.rotate(o.tilt ?? 0); g.scale(k, k); g.translate(-50, -128);
    g.fillStyle = c; g.fill(this.#bodies[kind]);
    g.fillStyle = "#fffaf0"; for (const ex of [36, 64]) { g.beginPath(); g.arc(ex, ey, 11, 0, TAU); g.fill(); }
    g.fillStyle = "#1c1220"; for (const ex of [36, 64]) { g.beginPath(); g.arc(ex + (o.look ?? 0) * 4, ey + 2, 5.4, 0, TAU); g.fill(); }
    g.beginPath(); g.ellipse(50 + (o.look ?? 0) * 3, ey + 27, 11, 3.5 + 11 * (o.mouth ?? 0), 0, 0, TAU); g.fill();
    if ((o.mouth ?? 0) > 0.35) { g.fillStyle = "#ff7a8a"; g.beginPath(); g.ellipse(50 + (o.look ?? 0) * 3, ey + 32 + 5 * o.mouth!, 7, 4 * o.mouth!, 0, 0, TAU); g.fill(); }
    g.restore();
  }
  #band(s: Look, bob: number): void {
    const g = this.#g, n = this.#grown, c = this.#c, jump = (i: number) => (12 + 34 * this.#hype) * Math.min(1, this.#beat * 1.8) * Math.abs(Math.sin(s.t * 4.2 + i)) * bob;
    if (n[2] > 0.02) {
      // He comes up through the floor, with his drums.
      const y = mix(900, 640, ease(n[2]));
      g.save(); g.beginPath(); g.rect(900, 0, 500, 660); g.clip();
      this.#who(1, 1130, y - 40, 200, c[1], { mouth: 0.2 + this.#beat * 0.5, dy: jump(0) * 0.5 });
      const hit = Math.sin(s.t * 8.4) * bob;
      g.strokeStyle = "#ffe9c4"; g.lineWidth = 9; g.lineCap = "round";
      g.beginPath(); g.moveTo(1050, y - 130); g.lineTo(1015, y - 158 - 34 * Math.max(0, hit)); g.moveTo(1210, y - 130); g.lineTo(1245, y - 158 - 34 * Math.max(0, -hit)); g.stroke();
      g.fillStyle = "#ffd667"; for (const x of [985, 1275]) { g.beginPath(); g.ellipse(x, y - 142, 48, 9, x < 1100 ? 0.12 : -0.12, 0, TAU); g.fill(); }
      for (const [x, r] of [[1040, 40], [1220, 40], [1130, 66]] as const) {
        g.fillStyle = c[2]; g.beginPath(); g.arc(x, y - 58, r + 9, 0, TAU); g.fill();
        g.fillStyle = "#fffaf0"; g.beginPath(); g.arc(x, y - 58, r * (r > 50 ? 1 + 0.05 * this.#beat : 1), 0, TAU); g.fill();
      }
      g.restore();
    }
    if (n[3] > 0.02) {
      const x = mix(1800, 1400, ease(n[3])), y = 690 - jump(1), t = -0.08 + Math.sin(s.t * 2.1) * 0.06 * bob;
      this.#who(3, x, y, 260, c[2], { mouth: 0.15 + this.#beat * 0.4, tilt: t, look: -0.6 });
      g.save(); g.translate(x - 6, y - 78); g.rotate(-0.42 + t);
      g.fillStyle = "#3a2430"; g.fillRect(-196, -11, 170, 22); g.fillRect(-222, -18, 34, 36);
      g.fillStyle = c[0]; g.beginPath(); g.ellipse(18, 0, 62, 47, 0, 0, TAU); g.ellipse(-28, 0, 38, 35, 0, 0, TAU); g.fill();
      g.fillStyle = "#fffaf0"; g.beginPath(); g.arc(4, 0, 15, 0, TAU); g.fill();
      g.strokeStyle = "#fffaf0"; g.lineWidth = 2; g.beginPath(); g.moveTo(-190, -4); g.lineTo(44, -4); g.moveTo(-190, 4); g.lineTo(44, 4); g.stroke();
      g.restore();
    }
    if (n[5] > 0.02) [[150, 0], [336, 2]].forEach(([x, k], i) =>
      this.#who(k, mix(-200, x, ease(n[5])), 690 - i * 34 - jump(i + 2), 210, c[(i + 1) % 3], { mouth: 0.3 + this.#beat * 0.5, tilt: Math.sin(s.t * 4.2 + i * 3) * 0.16 * bob, look: 0.5 }));
  }
  #singer(s: Look, bob: number): void {
    const g = this.#g, out = this.#out, c = this.#c[0];
    const open = s.over ? 0.5 : s.mine ? 0.75 : s.sings ? 0.18 + 0.75 * Math.min(1, this.#beat * 1.9) : 0.05;
    const x = 560, y = 690 - (s.over ? 40 * Math.abs(Math.sin(s.t * 5)) : 10 * this.#beat * Math.abs(Math.sin(s.t * 3))) * bob;
    g.fillStyle = "#000"; g.globalAlpha = 0.28; g.beginPath(); g.ellipse(x, 694, 120, 17, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
    // The far arm: up in the air while the crowd has it.
    g.strokeStyle = c; g.lineWidth = 34; g.lineCap = "round";
    const lift = Math.max(out, s.over ? 1 : 0);
    g.beginPath(); g.moveTo(x - 92, y - 130); g.quadraticCurveTo(x - 168, y - 150 - 50 * lift, x - 158 - 10 * lift, mix(y - 78, y - 322, lift)); g.stroke();
    this.#who(0, x, y, 330, c, { mouth: open, tilt: 0.07 * out + (s.sings ? Math.sin(s.t * 1.9) * 0.04 * bob : 0), look: 0.35 + 0.45 * out });
    if (out < 0.02) {
      // His own microphone, at his mouth.
      g.strokeStyle = c; g.lineWidth = 36; g.beginPath(); g.moveTo(x + 96, y - 92); g.quadraticCurveTo(x + 214, y - 40, HAND.x + 62, HAND.y + 44); g.stroke();
      g.save(); g.translate(HAND.x, HAND.y + 22); g.rotate(-1.05); g.fillStyle = "#2a2230"; g.beginPath(); g.roundRect(-11, -12, 22, 92, 9); g.fill(); g.fillStyle = "#d9d3de"; g.beginPath(); g.arc(0, -24, 25, 0, TAU); g.fill(); g.restore();
      g.fillStyle = c; g.beginPath(); g.arc(HAND.x + 46, HAND.y + 48, 25, 0, TAU); g.fill();
    }
  }
  #fire(s: Look): void {
    const k = this.#grown[7], g = this.#g;
    if (k < 0.02) return;
    g.globalCompositeOperation = "lighter";
    for (const x of [90, 430, 1200, 1530]) for (let i = 0; i < 3; i++) {
      const h = (150 + 150 * Math.max(this.#beat * 1.4, this.#hype)) * k * (1 - i * 0.24) * (this.#calm ? 1 : 0.86 + 0.14 * Math.sin(s.t * 17 + x + i * 2)), w = 34 - i * 9;
      g.fillStyle = ["#ff5a1f", "#ffa51f", "#fff0a8"][i]; g.globalAlpha = 0.66;
      g.beginPath(); g.moveTo(x - w, 726); g.quadraticCurveTo(x - w * 1.25, 726 - h * 0.45, x + Math.sin(s.t * 9 + x) * 9, 726 - h); g.quadraticCurveTo(x + w * 1.25, 726 - h * 0.45, x + w, 726); g.fill();
    }
    g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
  }

  // ── those who hear it ──
  #crowd(s: Look, bob: number): void {
    const g = this.#g, grown = this.#grown.reduce((a, b) => a + b, 0) / 7, up = Math.max(this.#hype, s.over ? 1 : 0, (1 - this.#bang) * 1.3);
    for (let row = 0; row < 3; row++) {
      const n = Math.round(15 + row + grown * 7), r = 26 + row * 9;
      g.fillStyle = `oklch(from ${this.#c[row % 2 ? 1 : 0]} ${0.29 - row * 0.065} 0.05 h)`; g.strokeStyle = g.fillStyle; g.lineWidth = r * 0.52; g.lineCap = "round";
      g.beginPath();
      const arms: [number, number, number][] = [];
      for (let i = 0; i < n; i++) {
        const seed = (i * 7919 + row * 104729) % 97 / 97, x = -60 + (i + 0.5 + (row % 2) * 0.4 + (seed - 0.5) * 0.4) * (W + 120) / n;
        // He stands in the middle, in front: nobody's head is between him and the microphone.
        const free = Math.abs(x - 800) < 210 ? 74 * this.#out + (row === 2 ? 26 : 0) : 0;
        const hop = (up * (46 + seed * 26) * Math.abs(Math.sin(s.t * 6.2 + seed * 5)) + 12 * this.#beat * Math.abs(Math.sin(s.t * 3.1 + seed * 2))) * bob + up * 14;
        const y = 800 + row * 42 + seed * 14 + free - hop;
        g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU);
        g.roundRect(x - r * 1.25, y + r * 0.75, r * 2.5, 200, r);
        if (seed < 0.25 + up) arms.push([x, y, r]);
      }
      g.fill();
      const high = 0.35 + 0.65 * up;
      g.beginPath();
      for (const [x, y, q] of arms) for (const d of [-1, 1]) { g.moveTo(x + d * q * 1.1, y + q * 1.1); g.lineTo(x + d * q * (1.75 - 0.3 * up), y + q * 1.1 - q * 2.5 * high); }
      if (up > 0.06 || s.over) g.stroke();
    }
  }

  // ── his ──
  #microphone(s: Look): void {
    const g = this.#g, k = ease(this.#out), x = mix(HAND.x, MIC.x, k), y = mix(HAND.y, MIC.y, k) - (s.mine && !this.#calm ? 6 * Math.sin(s.t * 6) : 0), r = mix(25, MIC.r, k);
    // The arm that holds it out: thin at his shoulder, thick here.
    g.fillStyle = this.#c[0]; g.beginPath(); g.moveTo(618, 556); g.lineTo(x - r * 0.1, y + r * 1.2); g.lineTo(x - r * 0.75, y + r * 1.75); g.lineTo(612, 606); g.fill();
    if (s.mine) for (let i = 0; i < 3; i++) {
      // Rings run in towards the microphone while it waits for him: here. They stand still in calm.
      const p = this.#calm ? i / 3 : 1 - ((s.t * 0.9 + i / 3) % 1);
      g.globalAlpha = 0.7 * (1 - p) * (1 - s.fill); g.strokeStyle = "#fff"; g.lineWidth = 9; g.beginPath(); g.arc(x, y, r + 26 + p * 120, 0, TAU); g.stroke();
    }
    g.globalAlpha = 1;
    if (this.#hype > 0.03) { g.globalAlpha = 0.5 * Math.min(1, this.#hype); g.fillStyle = "#ffd667"; g.beginPath(); g.arc(x, y, r * (1.3 + 0.5 * this.#hype), 0, TAU); g.fill(); g.globalAlpha = 1; }
    // Handle, hand, head.
    g.save(); g.translate(x, y); g.rotate(0.32);
    g.fillStyle = "#241b2b"; g.beginPath(); g.roundRect(-r * 0.36, r * 0.7, r * 0.72, r * 1.9, r * 0.22); g.fill();
    g.fillStyle = this.#c[0]; g.beginPath(); g.roundRect(-r * 0.62, r * 1.25, r * 1.24, r * 0.92, r * 0.42); g.fill();
    g.strokeStyle = "rgb(0 0 0 / .22)"; g.lineWidth = r * 0.05; g.beginPath(); for (const v of [1.5, 1.72, 1.94]) { g.moveTo(-r * 0.2, r * v); g.lineTo(r * 0.55, r * v); } g.stroke();
    g.restore();
    // The ring round it is how much of the refrain he has shouted.
    g.lineWidth = r * 0.16; g.strokeStyle = "#241b2b"; g.beginPath(); g.arc(x, y, r * 1.06, 0, TAU); g.stroke();
    if (s.fill > 0.01) { g.strokeStyle = "#ffd667"; g.lineCap = "butt"; g.beginPath(); g.arc(x, y, r * 1.06, Math.PI / 2 - Math.PI * s.fill, Math.PI / 2 + Math.PI * s.fill); g.stroke(); }
    const f = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    f.addColorStop(0, "#fff"); f.addColorStop(0.55, s.fill >= 1 ? "#ffe59a" : "#c9c1d1"); f.addColorStop(1, s.fill >= 1 ? "#e0a92c" : "#75697f");
    g.fillStyle = f; g.beginPath(); g.arc(x, y, r * 0.98, 0, TAU); g.fill();
    g.save(); g.beginPath(); g.arc(x, y, r * 0.98, 0, TAU); g.clip(); g.strokeStyle = "rgb(40 25 50 / .42)"; g.lineWidth = r * 0.045; g.beginPath();
    for (let i = -7; i <= 7; i++) { const o = i * r * 0.2; g.moveTo(x + o - r, y - r); g.lineTo(x + o + r, y + r); g.moveTo(x + o + r, y - r); g.lineTo(x + o - r, y + r); }
    g.stroke(); g.restore();
    // Three lamps over it: 3, 2, 1, and all of them while it is his.
    const ly = y - r * 2.05, w = r * 3.5;
    g.globalAlpha = Math.min(1, k * 1.4);
    g.fillStyle = "#171019"; g.beginPath(); g.roundRect(x - w / 2, ly - r * 0.55, w, r * 1.1, r * 0.55); g.fill();
    g.strokeStyle = "#fffaf0"; g.lineWidth = r * 0.035; g.stroke();
    this.#lamps.forEach((on, i) => {
      const lx = x + (i - 1) * r * 1.08, col = s.mine ? "#ffe27a" : "#ff6a3d";
      if (on > 0.03) { g.globalAlpha = 0.4 * on * k; g.fillStyle = col; g.beginPath(); g.arc(lx, ly, r * 0.6, 0, TAU); g.fill(); g.globalAlpha = k; }
      g.fillStyle = on > 0.5 ? col : "#4a3f4f"; g.beginPath(); g.arc(lx, ly, r * 0.38, 0, TAU); g.fill();
      if (on > 0.5) { g.fillStyle = "#fff"; g.globalAlpha = 0.75 * k; g.beginPath(); g.arc(lx - r * 0.12, ly - r * 0.13, r * 0.1, 0, TAU); g.fill(); g.globalAlpha = k; }
    });
    g.globalAlpha = 1;
  }
  #flash(): void {
    const b = this.#bang, g = this.#g;
    if (b >= 1) return;
    g.save(); g.translate(MIC.x, MIC.y); g.globalCompositeOperation = "lighter";
    // One soft swell of light, never a strobe.
    const r = 260 + 900 * ease(b) * this.#bangs, f = g.createRadialGradient(0, 0, 40, 0, 0, r);
    f.addColorStop(0, "#ffe9a8"); f.addColorStop(1, "transparent");
    g.globalAlpha = 0.42 * (1 - b); g.fillStyle = f; g.fillRect(-W, -H, W * 2, H * 2);
    if (!this.#calm) {
      g.globalAlpha = 0.34 * (1 - b); g.fillStyle = "#ffe9a8"; g.beginPath();
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + b * 0.4, q = 150 + 1000 * ease(b); g.moveTo(Math.cos(a) * 150, Math.sin(a) * 150); g.lineTo(Math.cos(a - 0.07) * q, Math.sin(a - 0.07) * q); g.lineTo(Math.cos(a + 0.07) * q, Math.sin(a + 0.07) * q); }
      g.fill();
    }
    g.restore();
  }
  #paper(dt: number): void {
    const g = this.#g;
    this.#bits = this.#bits.filter((p) => p.y < H + 30);
    for (const p of this.#bits) {
      p.vy += 900 * dt; p.vx *= 1 - 1.4 * dt; if (p.vy > 210) p.vy = 210;
      p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt;
      g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 2 * Math.cos(p.a * 1.7), p.s, p.s * Math.cos(p.a * 1.7)); g.restore();
    }
  }
}

/** The crew's bodies are written as SVG shapes: the same shapes as one path. */
function pathOf(svg: string): string {
  const n = (k: string) => Number(new RegExp(`\\b${k}="([\\d.]+)"`).exec(svg)?.[1] ?? 0);
  if (svg.startsWith("<path")) return /\bd="([^"]+)"/.exec(svg)![1];
  if (svg.startsWith("<circle")) { const r = n("r"); return `M${n("cx") - r} ${n("cy")}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`; }
  const x = n("x"), y = n("y"), w = n("width"), h = n("height"), r = n("rx");
  return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
}
