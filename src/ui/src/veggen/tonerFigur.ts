// The voice as a creature, and what the bars are drawn with: shared by "Treff tonen" (toner.ts) and
// "Sangstjerner" (studio/games/sang/bars.ts), so that a voice looks the same in both.
export const BALL = 38, INK = "#14121c", PAPER = "#fff7ea";
export const light = (hue: number, l = 0.82, c = 0.14) => `oklch(${l} ${c} ${hue})`;
export function pill(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void { g.beginPath(); g.roundRect(x, y, Math.max(1, w), h, Math.min(h, Math.max(1, w)) / 2); }

export interface Figure {
  /** 0..1. */
  loud: number; mouth: number;
  sings: boolean;
  /** Seconds it has been beside the tone, and which way the tone is: 1 up, -1 down. */
  offS: number; dir: number;
}
/** A voice's own face: the mouth is as open as the voice is loud, and an arrow says which way when it is beside the tone, in words too for one who reads. */
export function creature(g: CanvasRenderingContext2D, x: number, y: number, colour: string, v: Figure, here: boolean, beat: number, words = true): void {
  g.save(); g.translate(x, y);
  const s = v.sings ? 1 + v.loud * 0.12 : 0.94 + beat * 0.03;
  g.save(); g.scale(s, s);
  g.globalAlpha = v.sings ? 0.28 : 0; g.fillStyle = colour; g.beginPath(); g.arc(0, 0, BALL + 13, 0, 7); g.fill();
  g.globalAlpha = here ? 1 : 0.4;
  g.beginPath(); g.arc(0, 0, BALL, 0, 7); g.fill(); g.lineWidth = 5; g.strokeStyle = INK; g.stroke();
  g.fillStyle = PAPER; for (const e of [-13, 13]) { g.beginPath(); g.arc(e, -9, 9.5, 0, 7); g.fill(); }
  // It looks ahead, where the tones come from.
  g.fillStyle = INK; for (const e of [-13, 13]) { g.beginPath(); g.arc(e + 4, -8, 4.8, 0, 7); g.fill(); }
  g.beginPath();
  if (v.mouth > 0.06) { g.ellipse(2, 15, 11 + v.mouth * 3, 3 + v.mouth * 11, 0, 0, 7); g.fill(); }
  else { g.lineWidth = 4.5; g.lineCap = "round"; g.arc(2, 8, 10, 0.25 * Math.PI, 0.75 * Math.PI); g.stroke(); }
  g.restore();
  if (v.offS > 0.4) {
    // Up or down, in shape and in word: never "wrong".
    const d = v.dir, top = -d * (BALL + 30);
    g.strokeStyle = PAPER; g.lineWidth = 8; g.lineCap = g.lineJoin = "round";
    g.beginPath(); g.moveTo(-17, top + d * 8); g.lineTo(0, top - d * 8); g.lineTo(17, top + d * 8); g.stroke();
    if (words) { g.fillStyle = PAPER; g.font = "700 24px Lexend, sans-serif"; g.textAlign = "center"; g.fillText(d > 0 ? "høyere" : "lavere", 0, top - d * 32); }
  }
  g.restore();
}
