/**
 * Glasset's drawings (glasset.ts): the nine things as small pictures, used on the shelf and in the glass alike,
 * and the glass itself on a canvas. Light falls from the upper left everywhere. Only the drawing: what lies
 * where comes from glasslogikk.ts.
 */
import { GLASS, ting, type Kant, type TingId } from "./glasslogikk.ts";

/** Drawn 200 for each thing's own height, so that all of them are equally sharp. Wider than high: the log. */
const VID: Partial<Record<TingId, number>> = { kubbe: 270, stein: 236, potet: 262 };
const vid = (id: TingId) => VID[id] ?? 200;
const kule = (id: string, a: string, b: string, c: string) => `<radialGradient id="${id}" cx=".34" cy=".26" r=".86"><stop offset="0" stop-color="${a}"/><stop offset=".52" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient>`;
const glans = `<ellipse cx="68" cy="50" rx="30" ry="17" fill="#fff" opacity=".34" transform="rotate(-28 68 50)"/>`;
function klosseside(topp: string, side: string, mørk: string, gram: number, skrift: string): string {
  return `<path d="M22 6h156a16 16 0 0 1 16 16v156a16 16 0 0 1-16 16H22a16 16 0 0 1-16-16V22A16 16 0 0 1 22 6Z" fill="${side}"/><path d="M22 6h156a16 16 0 0 1 16 16v14H6V22A16 16 0 0 1 22 6Z" fill="${topp}"/><path d="M178 36h16v142a16 16 0 0 1-16 16H22a16 16 0 0 1-15-10h156a15 15 0 0 0 15-15Z" fill="${mørk}" opacity=".55"/><text x="97" y="${gram > 0 ? 126 : 0}" text-anchor="middle" font-family="Lexend,sans-serif" font-weight="700" font-size="50" fill="${skrift}">${gram} g</text>`;
}
const TEGNING: Record<TingId, () => string> = {
  kubbe: () => `<defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b98757"/><stop offset=".45" stop-color="#8a5c37"/><stop offset="1" stop-color="#4f311d"/></linearGradient>${kule("e", "#f6dcae", "#e6bf86", "#c4935a")}</defs>
    <path d="M46 4h176c26 0 44 43 44 96s-18 96-44 96H46Z" fill="url(#b)"/><path d="M92 26c40 8 84-6 128 4M100 62c52-9 92 10 146 0M96 104c44 10 96-8 152 2M100 146c40-10 92 8 142-2M88 178c42 6 82-6 126 0" fill="none" stroke="#3d2415" stroke-width="5" stroke-linecap="round" opacity=".5"/>
    <ellipse cx="50" cy="100" rx="46" ry="96" fill="url(#e)" stroke="#6d4526" stroke-width="7"/><g fill="none" stroke="#a9773f" stroke-width="4" opacity=".75"><ellipse cx="50" cy="102" rx="33" ry="70"/><ellipse cx="50" cy="104" rx="21" ry="45"/><ellipse cx="51" cy="106" rx="9" ry="20"/></g>`,
  stein: () => `<defs>${kule("a", "#c9ced6", "#8b929e", "#4a505c")}</defs><path d="M22 128C8 84 44 30 96 16c50-14 110 6 128 54 16 44-4 96-54 114-52 18-132 4-148-56Z" fill="url(#a)"/><path d="M70 44c30-16 66-16 92-4M44 118c10 28 30 44 56 52" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".22"/><g fill="#3f4550" opacity=".4"><circle cx="150" cy="82" r="6"/><circle cx="176" cy="116" r="4"/><circle cx="112" cy="134" r="5"/><circle cx="92" cy="86" r="4"/><circle cx="142" cy="158" r="4"/></g>`,
  potet: () => `<defs>${kule("a", "#f0d6a0", "#cfa364", "#86592c")}</defs><path d="M10 112C4 60 48 14 108 6c64-8 134 22 146 78 10 52-32 102-98 110C84 202 18 176 10 112Z" fill="url(#a)"/><g fill="none" stroke="#7a4f27" stroke-width="5" stroke-linecap="round" opacity=".65"><path d="M74 66q9 8 18 0M164 50q8 7 17 1M198 112q9 7 17-1M112 142q9 8 18 0M52 118q7 6 14 0"/></g><g fill="#9a6a38" opacity=".4"><circle cx="130" cy="88" r="4"/><circle cx="96" cy="104" r="3"/><circle cx="178" cy="84" r="3"/><circle cx="154" cy="162" r="3"/></g>`,
  appelsin: () => `<defs>${kule("a", "#ffd07a", "#f9962b", "#c65a0b")}</defs><circle cx="100" cy="100" r="96" fill="url(#a)"/><g fill="#b9540c" opacity=".3">${Array.from({ length: 34 }, (_, i) => { const v = i * 2.4, r = 14 + i * 2.3; return `<circle cx="${(100 + r * Math.cos(v)).toFixed(1)}" cy="${(100 + r * Math.sin(v)).toFixed(1)}" r="2.4"/>`; }).join("")}</g>${glans}<path d="M88 16q12-9 25 0l-5 9q-8-4-15 0Z" fill="#5f7d2c"/>`,
  skrelt: () => `<defs>${kule("a", "#ffe3b0", "#fbb860", "#dd8328")}</defs><circle cx="100" cy="100" r="95" fill="url(#a)"/><g fill="none" stroke="#fff3dc" stroke-width="7" stroke-linecap="round" opacity=".85"><path d="M100 8C62 50 60 150 98 192M100 8c40 42 42 142 0 184M100 8C28 40 14 122 58 180M100 8c72 32 86 114 44 172"/></g><g stroke="#fff" stroke-width="3" opacity=".5" fill="none"><path d="M34 70q14 6 22 20M150 60q-2 16 10 26M80 120q10 8 8 22"/></g>${glans}`,
  is: () => `<defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".5" stop-color="#dcf1fb" stop-opacity=".86"/><stop offset="1" stop-color="#8fc6e2" stop-opacity=".94"/></linearGradient></defs><rect x="6" y="6" width="188" height="188" rx="34" fill="url(#a)" stroke="#3f7ea6" stroke-width="9"/><rect x="15" y="15" width="170" height="170" rx="27" fill="none" stroke="#fff" stroke-width="8"/><path d="M40 44h88M38 44v70" stroke="#fff" stroke-width="13" stroke-linecap="round" fill="none"/><path d="M82 158l30-46 22 20 30-52M112 112l-20-28" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".8"/>`,
  liten: () => klosseside("#ff9a8e", "#e8574d", "#a52d2c", 100, "#fff"),
  stor: () => klosseside("#ffe08a", "#f4bb34", "#b87d0f", 110, "#4a3200"),
  tung: () => klosseside("#8fb0f2", "#456fd0", "#223f8c", 330, "#fff"),
};
export const bilde = (id: TingId): string => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${vid(id)}" height="200" viewBox="0 0 ${vid(id)} 200">${TEGNING[id]()}</svg>`)}`;
const laget = new Map<TingId, HTMLImageElement>();
function hent(id: TingId): HTMLImageElement { let b = laget.get(id); if (!b) { b = new Image(); b.src = bilde(id); laget.set(id, b); } return b; }
export const klare = (ids: readonly TingId[]): Promise<unknown> => Promise.all(ids.map((id) => hent(id).decode().catch(() => {})));

export interface I { id: TingId; /** Its middle: from the glass's middle, and over the bottom. */ x: number; y: number; vri: number }
export interface Dråpe { x: number; y: number; vx: number; vy: number; r: number }
export interface Bilde { kanter: readonly Kant[]; inni: readonly I[]; /** What hangs over the glass. */ over: I | null; /** Her guess: how high its middle comes. */ merke: { x: number; y: number; id: TingId } | null;
  /** How much the surface tips, and where in the wave it is. */ bølge: number; fase: number; dråper: readonly Dråpe[]; /** A stream being poured, `b` of its full width. */ stråle: { farge: string; b: number } | null }

/** The liquids' colours: seen through, and at the surface. Real salt water is as clear as fresh; here it has a green tinge, and its name beside it. */
const FARGE = (k: Kant) => (k.lag.olje ? { a: "rgba(247,201,72,.5)", b: "rgba(222,160,28,.6)", topp: "rgba(255,226,130,.9)" }
  : { a: `rgba(${Math.round(150 - 58 * k.lag.salt)},${Math.round(208 - 6 * k.lag.salt)},${Math.round(238 - 46 * k.lag.salt)},.36)`, b: `rgba(${Math.round(84 - 44 * k.lag.salt)},${Math.round(164 - 10 * k.lag.salt)},${Math.round(212 - 52 * k.lag.salt)},.5)`, topp: `rgba(${Math.round(214 - 40 * k.lag.salt)},240,${Math.round(250 - 18 * k.lag.salt)},.85)` });
export const STRÅLE = { vann: "rgba(150,208,238,.85)", salt: "rgba(98,202,192,.85)", olje: "rgba(247,201,72,.95)" } as const;

/** The glass on `c`, which is w by h drawn at `px` for each centimetre; the bottom of the inside is `bunn` over the lower edge. */
export function tegn(c: CanvasRenderingContext2D, w: number, h: number, px: number, bunn: number, s: Bilde): void {
  const R = (GLASS.bredde / 2) * px, X = w / 2, Y0 = h - bunn, Y = (cm: number) => Y0 - cm * px, E = R * 0.13, topp = Y(GLASS.høyde), g = R + 0.32 * px;
  c.clearRect(0, 0, w, h);
  const ell = (y: number, r: number, e: number) => { c.beginPath(); c.ellipse(X, y, r, e, 0, 0, Math.PI * 2); };
  // Its shadow on the table, and the light it lets through.
  const sk = c.createRadialGradient(X + R * 0.25, Y0 + 20, 8, X + R * 0.25, Y0 + 20, R * 1.45); sk.addColorStop(0, "rgba(40,22,8,.42)"); sk.addColorStop(1, "rgba(40,22,8,0)");
  c.save(); c.translate(0, (Y0 + 20) * 0.8); c.scale(1, 0.2); c.fillStyle = sk; c.fillRect(0, 0, w, h * 5); c.restore();
  // The back of the glass.
  c.beginPath(); c.moveTo(X - g, topp); c.lineTo(X - g, Y0); c.ellipse(X, Y0, g, E + 9, 0, Math.PI, 0, true); c.lineTo(X + g, topp); c.ellipse(X, topp, g, E, 0, 0, Math.PI, true);
  c.fillStyle = "rgba(255,255,255,.13)"; c.fill();
  const flate = s.kanter.at(-1)?.til ?? 0, vipp = s.bølge * Math.sin(s.fase) * px, kryss = s.bølge * 0.4 * Math.sin(s.fase * 1.7 + 1) * px;
  const strek = (y: number, tipp: number, bak: boolean) => { const d = bak ? -E : E; c.bezierCurveTo(X + R * 0.55, y + d * 1.33 - tipp, X - R * 0.55, y + d * 1.33 + tipp, X - R, y + tipp); };
  // A thing, whole; what is under the surface is drawn again behind the liquid's colour, a little larger, as water does.
  const ting1 = (i: I) => { const t = ting(i.id), b = hent(i.id), hø = 2 * t.r * px, br = (hø * b.width) / (b.height || 1); c.save(); c.translate(X + i.x * px, Y(i.y)); c.rotate(i.vri); c.drawImage(b, -br / 2, -hø / 2, br, hø); c.restore(); };
  for (const i of s.inni) ting1(i);
  // The liquids in front of it, bottom first.
  s.kanter.forEach((k, n) => {
    const f = FARGE(k), y1 = Y(k.til), y0 = Y(k.fra), sist = n === s.kanter.length - 1, tipp = sist ? vipp : vipp * 0.35;
    const fyll = c.createLinearGradient(0, y1, 0, y0); fyll.addColorStop(0, f.a); fyll.addColorStop(1, f.b);
    c.beginPath(); c.moveTo(X + R, y1 - tipp); strek(y1, tipp, false); c.lineTo(X - R, y0 + (n ? vipp * 0.35 : 0));
    if (n) c.bezierCurveTo(X - R * 0.55, y0 + E * 1.33 + vipp * 0.35, X + R * 0.55, y0 + E * 1.33 - vipp * 0.35, X + R, y0 - vipp * 0.35); else c.bezierCurveTo(X - R * 0.55, y0 + E * 1.33, X + R * 0.55, y0 + E * 1.33, X + R, y0);
    c.closePath(); c.fillStyle = fyll; c.fill();
    // The surface, seen a little from above.
    c.beginPath(); c.moveTo(X + R, y1 - tipp); strek(y1, tipp, false); c.bezierCurveTo(X - R * 0.55, y1 - E * 1.33 + tipp + kryss, X + R * 0.55, y1 - E * 1.33 - tipp - kryss, X + R, y1 - tipp); c.closePath();
    c.save(); c.globalAlpha = sist ? 0.8 : 0.34; c.fillStyle = f.topp; c.fill(); c.globalAlpha = sist ? 0.9 : 0.4; c.lineWidth = 2; c.strokeStyle = "#fff"; c.stroke(); c.restore();
  });
  // Under the surface the liquid's colour lies over it; a little of its own comes through, so a potato is still brown and the ice still white.
  if (s.kanter.length) for (const i of s.inni) { c.save(); c.globalAlpha = 0.42; ting1(i); c.restore(); }
  // What stands over the surface is in front of it.
  if (s.kanter.length) for (const i of s.inni) { const t = ting(i.id); if (i.y + t.r <= flate) continue; c.save(); c.beginPath(); c.rect(0, 0, w, Y(flate) + E * 0.55); c.clip(); ting1(i); c.restore(); }
  for (const d of s.dråper) { c.beginPath(); c.arc(X + d.x * px, Y(d.y), d.r * px, 0, 7); c.fillStyle = "rgba(226,245,253,.92)"; c.fill(); }
  // From just over the glass, never up over the words at the top.
  if (s.stråle) { const y = Y(flate), y0 = topp - 92, h1 = y - y0, b = s.stråle.b; c.beginPath(); c.moveTo(X - 11 * b, y0); c.bezierCurveTo(X - 9 * b, y0 + h1 * 0.4, X - 6 * b, y0 + h1 * 0.7, X - 7 * b, y); c.lineTo(X + 7 * b, y); c.bezierCurveTo(X + 6 * b, y0 + h1 * 0.7, X + 9 * b, y0 + h1 * 0.4, X + 11 * b, y0); c.quadraticCurveTo(X, y0 - 14 * b, X - 11 * b, y0); c.fillStyle = s.stråle.farge; c.fill(); }
  // Her guess: its outline, where she thinks it stops.
  if (s.merke) { const t = ting(s.merke.id), y = Y(s.merke.y); c.save(); c.setLineDash([13, 10]); c.lineWidth = 5; c.strokeStyle = "rgba(255,255,255,.95)"; c.shadowColor = "rgba(20,30,60,.75)"; c.shadowBlur = 7;
    c.beginPath(); const r = t.r * px, x = X + s.merke.x * px, b = hent(s.merke.id), br = (r * b.width) / (b.height || 1); if (t.form === "kloss") c.roundRect(x - r, y - r, 2 * r, 2 * r, r * 0.17); else c.ellipse(x, y, br, r, 0, 0, 7); c.stroke(); c.restore(); }
  // The front of the glass: the thick bottom, the light down its sides, the rim.
  const kant = c.createLinearGradient(X - g, 0, X + g, 0); for (const [o, a] of [[0, 0.75], [0.045, 0.16], [0.1, 0.46], [0.17, 0.07], [0.5, 0], [0.84, 0.05], [0.93, 0.3], [0.965, 0.1], [1, 0.62]] as const) kant.addColorStop(o, `rgba(255,255,255,${a})`);
  c.beginPath(); c.moveTo(X - g, topp); c.lineTo(X - g, Y0 + 13); c.bezierCurveTo(X - g, Y0 + 13 + (E + 9) * 1.33, X + g, Y0 + 13 + (E + 9) * 1.33, X + g, Y0 + 13); c.lineTo(X + g, topp); c.ellipse(X, topp, g, E, 0, 0, Math.PI, false); c.closePath(); c.fillStyle = kant; c.fill();
  c.strokeStyle = "rgba(70,95,120,.35)"; c.lineWidth = 2; c.stroke();
  c.beginPath(); c.ellipse(X, Y0 + 5, g - 3, E + 6, 0, 0.12, Math.PI - 0.12); c.lineWidth = 9; c.strokeStyle = "rgba(255,255,255,.5)"; c.stroke();
  ell(topp, g, E); c.lineWidth = 6; c.strokeStyle = "rgba(255,255,255,.8)"; c.stroke(); ell(topp, g + 3, E + 2.500); c.lineWidth = 1.5; c.strokeStyle = "rgba(70,95,120,.4)"; c.stroke();
  if (s.over) ting1(s.over);
}
