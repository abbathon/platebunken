/**
 * The drawings in Mål og les av (maal.ts): a ruler with a thing on it, a kitchen scale, a measuring
 * jug, a thermometer and a plank. The things have their own colours in both lights, as things have;
 * the room behind them takes its colours from her wall (maal.css).
 *
 * A drawing is exact: every tip, needle and surface is put where its number is, by the one function
 * for that scale (`at` below), and the marks by the same one. maal.test.ts reads the numbers back.
 * What has the class `mb-svar` is the explanation, and shows when she has answered (maal.css).
 */

const n = (x: number) => String(Math.round(x * 100) / 100);
/** A number as she writes it: a comma, and a real minus sign. */
export const tall = (x: number) => String(Math.round(x * 1000) / 1000).replace(".", ",").replace("-", "−");
const each = (from: number, to: number, f: (i: number) => string) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => f(from + i)).join("");
const line = (x1: number, y1: number, x2: number, y2: number, cls: string) => `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" class="${cls}"/>`;
const text = (x: number, y: number, s: string, cls: string) => `<text x="${n(x)}" y="${n(y)}" class="${cls}">${s}</text>`;
/** A green tag with white words, as wide as its words. */
const lapp = (x: number, y: number, s: string) => { const w = 26 + s.length * 12.5; return `<rect x="${n(x - w / 2)}" y="${n(y - 16)}" width="${n(w)}" height="32" rx="16" class="mb-lapp"/>${text(x, y + 1, s, "mb-lapp__t")}`; };
const grad = (id: string, stops: [number, string][], across = false) =>
  `<linearGradient id="${id}" ${across ? `x1="0" y1="0" x2="1" y2="0"` : `x1="0" y1="0" x2="0" y2="1"`}>${stops.map(([at, c]) => `<stop offset="${at}" stop-color="${c}"/>`).join("")}</linearGradient>`;
const svg = (cls: string, w: number, h: number, label: string, inner: string) =>
  `<svg class="mb ${cls}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${inner}</svg>`;

// ── The things on the ruler ─────────────────────────────────────────
// Each goes from x0 to x1 and not a hair further; y is its middle.

type Ting = (x0: number, x1: number, y: number) => string;
/** What would sink into her wall by lamplight (a pencil's point, a thin stalk) has one colour for each light (maal.css). */
const lys = (name: "spiss" | "stilk" | "blaa") => `style="fill:var(--mb-${name})"`;
const poly = (fill: string, ...p: number[]) => `<path d="M${n(p[0])} ${n(p[1])}${each(1, p.length / 2 - 1, (i) => `L${n(p[2 * i])} ${n(p[2 * i + 1])}`)}Z" ${fill.startsWith("#") ? `fill="${fill}"` : fill}/>`;
const box = (x: number, y: number, w: number, h: number, fill: string, rx = 0) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"${rx ? ` rx="${rx}"` : ""} fill="${fill}"/>`;

const blyant: Ting = (a, b, y) => `${box(a, y - 14, 22, 28, "#e58a94", 7)}${box(a + 14, y - 15, 22, 30, "#b9c2c9")}${box(a + 19, y - 15, 3, 30, "#8b979f")}${box(a + 28, y - 15, 3, 30, "#8b979f")}
  ${box(a + 36, y - 15, b - a - 84, 10, "#ffd766")}${box(a + 36, y - 5, b - a - 84, 10, "#f4b62c")}${box(a + 36, y + 5, b - a - 84, 10, "#d18f17")}
  ${poly("#f1d6a8", b - 48, y - 15, b, y, b - 48, y + 15, b - 53, y + 10, b - 48, y + 5, b - 53, y, b - 48, y - 5, b - 53, y - 10)}${poly(lys("spiss"), b - 15, y - 4.7, b, y, b - 15, y + 4.7)}`;

const spiker: Ting = (a, b, y) => `${box(a + 4, y - 6, b - a - 30, 4, "#dfe5e9")}${box(a + 4, y - 2, b - a - 30, 4, "#a9b4bc")}${box(a + 4, y + 2, b - a - 30, 4, "#75828c")}
  ${poly("#dfe5e9", b - 26, y - 6, b, y, b - 26, y - 2)}${poly("#8b979f", b - 26, y - 2, b, y, b - 26, y + 6)}${each(0, 2, (i) => box(a + 14 + i * 6, y - 6, 2, 12, "#67737d"))}${box(a, y - 17, 8, 34, "#8b979f", 2.5)}${box(a + 1, y - 15, 2.5, 30, "#dfe5e9", 1)}`;

const nøkkel: Ting = (a, b, y) => `<path d="M${n(a)} ${n(y)}C${n(a)} ${n(y - 40)} ${n(a + 58)} ${n(y - 44)} ${n(a + 68)} ${n(y - 7)}L${n(b - 5)} ${n(y - 7)}L${n(b)} ${n(y - 2)}L${n(b)} ${n(y + 2)}L${n(b - 5)} ${n(y + 7)}L${n(b - 8)} ${n(y + 7)}L${n(b - 8)} ${n(y + 27)}L${n(b - 22)} ${n(y + 27)}L${n(b - 22)} ${n(y + 18)}L${n(b - 32)} ${n(y + 18)}L${n(b - 32)} ${n(y + 27)}L${n(b - 46)} ${n(y + 27)}L${n(b - 46)} ${n(y + 7)}L${n(a + 68)} ${n(y + 7)}C${n(a + 58)} ${n(y + 44)} ${n(a)} ${n(y + 40)} ${n(a)} ${n(y)}ZM${n(a + 15)} ${n(y)}C${n(a + 15)} ${n(y + 21)} ${n(a + 47)} ${n(y + 21)} ${n(a + 47)} ${n(y)}C${n(a + 47)} ${n(y - 21)} ${n(a + 15)} ${n(y - 21)} ${n(a + 15)} ${n(y)}Z" fill="#cf9a2e" fill-rule="evenodd"/>
  ${box(a + 68, y - 7, b - a - 73, 4, "#f0c765")}${box(a + 68, y + 3, b - a - 78, 4, "#a9761d")}${box(a + 72, y - 11, 7, 22, "#a9761d", 2)}`;

const blad: Ting = (a, b, y) => {
  const s = a + (b - a) * 0.16, w = b - s, v = (f: number, up: number) => `M${n(s + w * f)} ${n(y)}L${n(s + w * (f + 0.13))} ${n(y + up)}`;
  return `<path d="M${n(a)} ${n(y - 1)}L${n(s + 6)} ${n(y - 2.5)}L${n(s + 6)} ${n(y + 2.5)}L${n(a)} ${n(y + 1)}Z" ${lys("stilk")}/><path d="M${n(s)} ${n(y)}C${n(s + w * 0.12)} ${n(y - 50)} ${n(s + w * 0.62)} ${n(y - 42)} ${n(b)} ${n(y)}Z" fill="#77b255"/>
    <path d="M${n(s)} ${n(y)}C${n(s + w * 0.12)} ${n(y + 50)} ${n(s + w * 0.62)} ${n(y + 42)} ${n(b)} ${n(y)}Z" fill="#57933c"/><path d="${[0.1, 0.27, 0.44, 0.6].map((f) => v(f, -21 + f * 14) + v(f, 21 - f * 14)).join("")}" stroke="#3f7329" stroke-width="2" fill="none"/>${poly("#3f7329", s, y - 1.8, b, y, s, y + 1.8)}`;
};

const pensel: Ting = (a, b, y) => {
  const f = b - 96;
  return `<path d="M${n(a)} ${n(y)}C${n(a)} ${n(y - 6)} ${n(a + 20)} ${n(y - 6)} ${n(a + 60)} ${n(y - 8)}C${n(f - 90)} ${n(y - 17)} ${n(f - 40)} ${n(y - 14)} ${n(f)} ${n(y - 10)}L${n(f)} ${n(y + 10)}C${n(f - 40)} ${n(y + 14)} ${n(f - 90)} ${n(y + 17)} ${n(a + 60)} ${n(y + 8)}C${n(a + 20)} ${n(y + 6)} ${n(a)} ${n(y + 6)} ${n(a)} ${n(y)}Z" ${lys("blaa")}/>
    <path d="M${n(a + 24)} ${n(y - 3)}C${n(f - 90)} ${n(y - 11)} ${n(f - 40)} ${n(y - 9)} ${n(f)} ${n(y - 6)}" stroke="#7ea6ea" stroke-width="3" fill="none"/>
    ${box(f, y - 11, 36, 22, "#c4ccd2")}${box(f + 6, y - 11, 3, 22, "#8b979f")}${box(f + 27, y - 11, 3, 22, "#8b979f")}<path d="M${n(f + 36)} ${n(y - 11)}C${n(f + 54)} ${n(y - 20)} ${n(b - 22)} ${n(y - 14)} ${n(b)} ${n(y)}C${n(b - 22)} ${n(y + 14)} ${n(f + 54)} ${n(y + 20)} ${n(f + 36)} ${n(y + 11)}Z" fill="#8a5a33"/>
    <path d="M${n(b - 36)} ${n(y - 13)}C${n(b - 24)} ${n(y - 11)} ${n(b - 10)} ${n(y - 6)} ${n(b)} ${n(y)}C${n(b - 10)} ${n(y + 6)} ${n(b - 24)} ${n(y + 11)} ${n(b - 36)} ${n(y + 13)}C${n(b - 30)} ${n(y + 4)} ${n(b - 42)} ${n(y - 2)} ${n(b - 36)} ${n(y - 13)}Z" fill="#c8372d"/>`;
};

const larve: Ting = (a, b, y) => {
  const r = 21, k = Math.max(2, Math.round((b - a - 2 * r) / 27)), step = (b - a - 2 * r) / k, cx = (i: number) => a + r + i * step, hy = (i: number) => y + (i % 2 ? 0 : 5);
  return `${each(0, k - 1, (i) => `<path d="M${n(cx(i) - 6)} ${n(y + 20)}L${n(cx(i) - 6)} ${n(y + 34)}M${n(cx(i) + 6)} ${n(y + 20)}L${n(cx(i) + 6)} ${n(y + 34)}" stroke="#7a4f24" stroke-width="4" stroke-linecap="round" fill="none"/>`)}
    ${each(0, k - 1, (i) => `<circle cx="${n(cx(i))}" cy="${n(hy(i))}" r="${r}" fill="${i % 2 ? "#6aa84f" : "#93c572"}"/><circle cx="${n(cx(i) - 4)}" cy="${n(hy(i) - 8)}" r="4" fill="#f4d35e"/>`)}
    <path d="M${n(b - r - 6)} ${n(y - 22)}L${n(b - r - 12)} ${n(y - 38)}M${n(b - r + 6)} ${n(y - 22)}L${n(b - r + 10)} ${n(y - 38)}" stroke="#7a4f24" stroke-width="3" stroke-linecap="round" fill="none"/><circle cx="${n(b - r - 12)}" cy="${n(y - 39)}" r="4" fill="#c8372d"/><circle cx="${n(b - r + 10)}" cy="${n(y - 39)}" r="4" fill="#c8372d"/>
    <circle cx="${n(b - r)}" cy="${n(y - 4)}" r="${r}" fill="#7dbb5b"/><circle cx="${n(b - r - 6)}" cy="${n(y - 9)}" r="3.4" fill="#22180f"/><circle cx="${n(b - r + 9)}" cy="${n(y - 9)}" r="3.4" fill="#22180f"/><path d="M${n(b - r - 6)} ${n(y + 2)}Q${n(b - r + 1)} ${n(y + 9)} ${n(b - r + 8)} ${n(y + 2)}" stroke="#22180f" stroke-width="2.4" stroke-linecap="round" fill="none"/>`;
};

const binders: Ting = (a, b, y) => {
  const x = a + 3, z = b - 3;
  return `<path d="M${n(x + 40)} ${n(y + 7)}L${n(z - 22)} ${n(y + 7)}C${n(z - 8)} ${n(y + 7)} ${n(z - 8)} ${n(y - 9)} ${n(z - 22)} ${n(y - 9)}L${n(x + 17)} ${n(y - 9)}C${n(x - 5.7)} ${n(y - 9)} ${n(x - 5.7)} ${n(y + 19)} ${n(x + 17)} ${n(y + 19)}L${n(z - 18)} ${n(y + 19)}C${n(z + 6)} ${n(y + 19)} ${n(z + 6)} ${n(y - 21)} ${n(z - 18)} ${n(y - 21)}L${n(x + 26)} ${n(y - 21)}" stroke="#2f62b8" style="stroke:var(--mb-blaa)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
};

const fyrstikk: Ting = (a, b, y) => `${box(a, y - 7, b - a - 14, 9, "#f1d6a8")}${box(a, y + 2, b - a - 14, 5, "#cfa76c")}<path d="M${n(b - 30)} ${n(y - 8)}C${n(b - 22)} ${n(y - 13)} ${n(b)} ${n(y - 13)} ${n(b)} ${n(y)}C${n(b)} ${n(y + 13)} ${n(b - 22)} ${n(y + 13)} ${n(b - 30)} ${n(y + 8)}Z" fill="#c8372d"/><path d="M${n(b - 20)} ${n(y - 7)}Q${n(b - 8)} ${n(y - 9)} ${n(b - 6)} ${n(y - 1)}" stroke="#ef8a80" stroke-width="3" stroke-linecap="round" fill="none"/>`;

export const TING = { blyant, spiker, nøkkel, blad, pensel, larve, binders, fyrstikk };
export type TingId = keyof typeof TING;

// ── The ruler ───────────────────────────────────────────────────────

const CM = 60;
/** Where a number of centimetres is, on a ruler that shows `lo` first. */
const cmAt = (lo: number) => (v: number) => 44 + (v - lo) * CM;

/** A thing from `fra` to `til` on a ruler of 15 cm. `lo` above 0: the first part has broken off. `mm`: small marks too. */
export function linjal(ting: TingId, fra: number, til: number, o: { lo?: number; mm?: boolean } = {}): string {
  const lo = o.lo ?? 0, hi = lo + 15, at = cmAt(lo), a = at(fra), b = at(til), y = 66, top = 114, whole = Math.floor(til - fra + 1e-9), rest = Math.round((til - fra - whole) * 10);
  const end = lo ? `M20 ${top}L972 ${top}Q978 ${top} 978 ${top + 6}V${top + 98}Q978 ${top + 104} 972 ${top + 104}H12L24 ${top + 84}L10 ${top + 66}L26 ${top + 44}L14 ${top + 24}Z` : `M22 ${top}H972Q978 ${top} 978 ${top + 6}V${top + 98}Q978 ${top + 104} 972 ${top + 104}H22Q16 ${top + 104} 16 ${top + 98}V${top + 6}Q16 ${top} 22 ${top}Z`;
  const grain = [[62, 74, 66], [84, 92, 80], [96, 88, 97]].map(([p, q, r]) => `<path d="M30 ${top + p}C300 ${top + q} 600 ${top + p - 8} 966 ${top + r}" class="mb-aare"/>`).join("");
  const marks = each(0, 150, (i) => { const v = lo + i / 10; return i % 10 === 0 ? line(at(v), top, at(v), top + 30, "mb-m mb-m--stor") : !o.mm ? "" : i % 5 === 0 ? line(at(v), top, at(v), top + 21, "mb-m mb-m--mid") : line(at(v), top, at(v), top + 13, "mb-m mb-m--liten"); });
  // Afterwards: the spaces it covers, counted one by one, and what is left over in millimetres.
  const spaces = each(1, whole, (k) => `<rect x="${n(at(fra + k - 1) + 1.5)}" y="${top + 66}" width="${CM - 3}" height="28" rx="8" class="mb-lapp"/>${text(at(fra + k - 0.5), top + 81, String(k), "mb-lapp__t mb-lapp__t--liten")}`)
    + (rest ? `<rect x="${n(at(fra + whole) + 1.5)}" y="${top + 66}" width="${n(rest * 6 - 3)}" height="28" rx="${Math.min(8, rest * 3 - 1.5)}" class="mb-lapp mb-lapp--rest"/>${text(b + 8, top + 81, `${rest} tidel${rest === 1 ? "" : "er"}`, "mb-paa mb-paa--start")}` : "");
  return svg("mb--linjal", 1000, 232, lo ? "En linjal der den første biten er brukket av, med en ting på" : "En linjal med en ting på", `<defs>${grad("mb-tre", [[0, "#f6deb0"], [1, "#e4ba7a"]])}</defs>
    ${[a, b].map((x) => line(x, y, x, top, "mb-sikte")).join("")}
    <g class="mb-ting">${TING[ting](a, b, y)}</g>
    <path d="${end}" transform="translate(3 7)" class="mb-skygge"/><path d="${end}" fill="url(#mb-tre)"/>${grain}
    <g class="mb-strek">${marks}</g>${each(lo, hi, (v) => text(at(v), top + 48, String(v), "mb-tall"))}${text(955, top + 88, "cm", "mb-enhet")}
    <g class="mb-svar">${spaces}</g>`);
}

// ── The room behind the scale and the jug ───────────────────────────

const W = 460, H = 480;
const kjøkken = `<rect width="${W}" height="${H}" rx="24" class="mb-vegg"/>${each(1, 3, (i) => line(0, i * 106, W, i * 106, "mb-flis"))}${[92, 184, 276, 368].map((x) => line(x, 0, x, 424, "mb-flis")).join("")}<path d="M0 424H${W}V456A24 24 0 0 1 ${W - 24} ${H}H24A24 24 0 0 1 0 456Z" class="mb-benk"/><rect y="424" width="${W}" height="5" class="mb-benk__kant"/>`;

// ── The kitchen scale ───────────────────────────────────────────────

const VX = 230, VY = 312, SWEEP = 320;
/** The needle's turn, in degrees from straight up: from 20 past straight down on the left, round to the same on the right. */
const degAt = (max: number) => (v: number) => -SWEEP / 2 + (v / max) * SWEEP;
const on = (deg: number, r: number): [number, number] => [VX + Math.sin((deg * Math.PI) / 180) * r, VY - Math.cos((deg * Math.PI) / 180) * r];

const eple = (x: number, y: number, r: number, c: string, d: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><path d="M${x - r * 0.55} ${y - r * 0.35}Q${x - r * 0.4} ${y - r * 0.7} ${x - r * 0.05} ${y - r * 0.7}" stroke="#fff" stroke-opacity=".55" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M${x} ${y - r + 5}Q${x + 1} ${y - r - 6} ${x + 7} ${y - r - 9}" stroke="#6b4a2a" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M${x + 5} ${y - r - 3}Q${x + 14} ${y - r - 16} ${x + 25} ${y - r - 7}Q${x + 17} ${y - r + 3} ${x + 5} ${y - r - 3}Z" fill="${d}"/>`;
const jordbær = (x: number, y: number, t: number) => `<g transform="rotate(${t} ${x} ${y})"><path d="M${x} ${y + 24}C${x - 26} ${y + 8} ${x - 24} ${y - 17} ${x} ${y - 15}C${x + 24} ${y - 17} ${x + 26} ${y + 8} ${x} ${y + 24}Z" fill="#d1353c"/><path d="M${x - 9} ${y - 3}v3M${x + 1} ${y + 3}v3M${x + 10} ${y - 4}v3M${x - 5} ${y + 11}v3" stroke="#ffd98a" stroke-width="2.6" stroke-linecap="round"/><path d="M${x} ${y - 11}L${x - 15} ${y - 15}L${x - 5} ${y - 19}L${x} ${y - 27}L${x + 5} ${y - 19}L${x + 15} ${y - 15}Z" fill="#4c8f3c"/></g>`;
const potet = (x: number, y: number, t: number, c: string) => `<g transform="rotate(${t} ${x} ${y})"><ellipse cx="${x}" cy="${y}" rx="33" ry="23" fill="${c}"/><circle cx="${x - 12}" cy="${y - 5}" r="2.4" fill="#8a6433"/><circle cx="${x + 9}" cy="${y + 2}" r="2.4" fill="#8a6433"/><circle cx="${x + 2}" cy="${y - 12}" r="2" fill="#8a6433"/></g>`;
/** What is in the bowl. It stands behind the bowl's rim, at y = 100. */
const INNHOLD = {
  mel: `<path d="M104 104C136 62 176 60 206 38C232 18 262 30 278 50C300 66 334 70 356 104Z" fill="#fffaf0" stroke="#d6c9ac" stroke-width="2.5"/><path d="M196 62C212 48 232 42 250 48M150 86C166 74 182 74 194 78M276 80C290 74 304 78 316 90" stroke="#e3d8bf" stroke-width="4" stroke-linecap="round" fill="none"/>`,
  epler: `${eple(200, 62, 29, "#b9302a", "#4c8f3c")}${eple(262, 58, 30, "#86b04a", "#4c8f3c")}${eple(152, 86, 30, "#d1433a", "#4c8f3c")}${eple(310, 86, 29, "#c8372d", "#4c8f3c")}${eple(232, 88, 31, "#dd5146", "#4c8f3c")}`,
  poteter: `${potet(206, 58, -14, "#c99b5a")}${potet(266, 60, 16, "#d9b06f")}${potet(148, 86, 10, "#d9b06f")}${potet(316, 88, -12, "#c99b5a")}${potet(232, 88, 4, "#e2bd80")}`,
  jordbær: `${jordbær(196, 58, -16)}${jordbær(236, 50, 8)}${jordbær(274, 60, 20)}${jordbær(148, 82, -26)}${jordbær(184, 86, 10)}${jordbær(222, 84, -8)}${jordbær(262, 88, 14)}${jordbær(304, 82, 24)}${jordbær(330, 92, -10)}`,
  gresskar: `<path d="M226 22Q222 6 238 2L246 6Q236 12 240 24Z" fill="#5f7d33"/><ellipse cx="172" cy="74" rx="46" ry="50" fill="#d3701c"/><ellipse cx="288" cy="74" rx="46" ry="50" fill="#d3701c"/><ellipse cx="200" cy="72" rx="44" ry="53" fill="#e6832a"/><ellipse cx="260" cy="72" rx="44" ry="53" fill="#e6832a"/><ellipse cx="230" cy="72" rx="34" ry="54" fill="#f29a43"/><path d="M212 34Q200 60 206 96" stroke="#ffc88a" stroke-width="5" stroke-linecap="round" fill="none"/>`,
  melon: `<ellipse cx="230" cy="66" rx="98" ry="58" fill="#4f9a4a"/><path d="M150 34Q136 66 150 100M184 16Q172 66 184 116M222 9Q218 66 222 120M262 11Q270 66 262 118M298 25Q312 66 298 108" stroke="#2c6a35" stroke-width="10" stroke-linecap="round" fill="none"/><path d="M168 30Q182 20 198 17" stroke="#bfe3a8" stroke-width="6" stroke-linecap="round" fill="none"/>`,
  katt: `<path d="M178 52L170 4L206 26H254L290 4L282 52Z" fill="#7d858f"/><path d="M180 16L183 38L198 28ZM280 16L277 38L262 28Z" fill="#e79aa0"/><ellipse cx="230" cy="62" rx="58" ry="50" fill="#7d858f"/><path d="M222 14L230 32L238 14M206 18L212 30M254 18L248 30" stroke="#5b626b" stroke-width="6" stroke-linecap="round" fill="none"/><ellipse cx="208" cy="56" rx="8" ry="10" fill="#f4d35e"/><ellipse cx="252" cy="56" rx="8" ry="10" fill="#f4d35e"/><ellipse cx="208" cy="57" rx="3.2" ry="8" fill="#1d2329"/><ellipse cx="252" cy="57" rx="3.2" ry="8" fill="#1d2329"/><ellipse cx="230" cy="78" rx="18" ry="12" fill="#eef1f3"/><path d="M223 70H237L230 78Z" fill="#e79aa0"/><path d="M212 78L176 72M212 83L178 88M248 78L284 72M248 83L282 88" stroke="#eef1f3" stroke-width="2.4" stroke-linecap="round"/>`,
};
export type InnholdId = keyof typeof INNHOLD;
/** The cat's paws lie over the rim. */
const FORAN: Partial<Record<InnholdId, string>> = { katt: `<ellipse cx="186" cy="103" rx="18" ry="13" fill="#eef1f3" stroke="#aeb6bd" stroke-width="2"/><ellipse cx="274" cy="103" rx="18" ry="13" fill="#eef1f3" stroke="#aeb6bd" stroke-width="2"/><path d="M180 104V112M192 104V112M268 104V112M280 104V112" stroke="#aeb6bd" stroke-width="2.4" stroke-linecap="round"/>` };

export interface Skive { /** The dial's highest number. */ max: number; /** A mark for each of these. */ merke: number; /** A number for each of these. */ tall: number; enhet: "gram" | "kg" }

/** A scale with something in the bowl and the needle at `v`. */
export function vekt(inn: InnholdId, v: number, s: Skive): string {
  const at = degAt(s.max), count = Math.round(s.max / s.merke), per = Math.round(s.tall / s.merke);
  const marks = each(0, count, (i) => {
    const d = at((i * s.max) / count), big = i % per === 0, mid = !big && per % 2 === 0 && i % (per / 2) === 0;
    const [x1, y1] = on(d, 118), [x2, y2] = on(d, big ? 97 : mid ? 101 : 107);
    return line(x1, y1, x2, y2, `mb-m mb-m--${big ? "stor" : mid ? "mid" : "liten"}`);
  });
  const nums = each(0, Math.round(s.max / s.tall), (i) => { const [x, y] = on(at(i * s.tall), s.max > 99 ? 70 : 78); return text(x, y, String(i * s.tall), "mb-tall mb-tall--skive"); });
  // Afterwards: the way the needle has come, and the number in the half of the dial it is not in.
  const from = on(at(0), 124), to = on(at(v), 124), far = at(v) + SWEEP / 2 > 180 ? 1 : 0, up = Math.abs(at(v)) > 90;
  return svg("mb--side", W, H, `En kjøkkenvekt. Tallene går fra 0 til ${s.max} ${s.enhet === "kg" ? "kilo" : "gram"}`, `<defs>${grad("mb-emalje", [[0, "#5fa79d"], [1, "#3f827a"]])}${grad("mb-staal", [[0, "#9aa7b0"], [0.18, "#eef2f4"], [0.6, "#c9d2d8"], [1, "#8d9aa4"]], true)}</defs>
    ${kjøkken}<ellipse cx="230" cy="452" rx="186" ry="14" class="mb-skygge"/>
    <path d="M108 446V456Q108 464 116 464H138Q146 464 146 456V446ZM314 446V456Q314 464 322 464H344Q352 464 352 456V446Z" fill="#2d5f59"/>
    <path d="M120 174H340Q358 174 361 192L384 424Q386 450 360 450H100Q74 450 76 424L99 192Q102 174 120 174Z" fill="url(#mb-emalje)"/><path d="M120 182H340" stroke="#a9d6ce" stroke-width="4" stroke-linecap="round" opacity=".7"/>
    <rect x="206" y="152" width="48" height="24" fill="url(#mb-staal)"/>${INNHOLD[inn]}
    <path d="M84 100H376C374 138 316 160 230 160S86 138 84 100Z" fill="url(#mb-staal)"/><rect x="78" y="95" width="304" height="11" rx="5.5" fill="#eef2f4" stroke="#8d9aa4" stroke-width="1.5"/>${FORAN[inn] ?? ""}
    <circle cx="${VX}" cy="${VY}" r="134" fill="#e8edf0" stroke="#7f8c95" stroke-width="2"/><circle cx="${VX}" cy="${VY}" r="127" fill="#fdf9ef"/>
    <path d="M${n(from[0])} ${n(from[1])}A124 124 0 ${far} 1 ${n(to[0])} ${n(to[1])}" class="mb-bue mb-svar"/>
    <g class="mb-strek">${marks}</g>${text(VX, VY + 104, s.enhet, "mb-enhet")}
    <g class="mb-naal" transform="rotate(${n(at(v))} ${VX} ${VY})"><path d="M${VX - 6} ${VY + 26}L${VX - 4.5} ${VY}L${VX} ${VY - 112}L${VX + 4.5} ${VY}L${VX + 6} ${VY + 26}Z" fill="#c8372d"/></g>${nums}<circle cx="${VX}" cy="${VY}" r="12" fill="#33302e"/><circle cx="${VX - 3}" cy="${VY - 3}" r="3.5" fill="#8d8a86"/>
    <g class="mb-svar">${lapp(VX, up ? VY - 31 : VY + 36, `${tall(v)} ${s.enhet === "kg" ? "kg" : "g"}`)}</g>`);
}

// ── The measuring jug ───────────────────────────────────────────────

const VÆSKE = { melk: ["#fdfaf0", "#e6dec8"], saft: ["#ef8f98", "#d4646f"], vann: ["#a9d6f0", "#77b4d9"], juice: ["#fbbd55", "#e59a22"] } as const;
export type VæskeId = keyof typeof VÆSKE;
const BUNN = 420, TOPP = 100;
const dlAt = (max: number) => (v: number) => BUNN - (v / max) * (BUNN - TOPP);

/** A jug of `max` decilitres, 10 or 5, with `v` in it. `halv`: a mark for each half too. `mangler`: afterwards it shows what is not there. */
export function målebeger(væske: VæskeId, v: number, o: { max?: 10 | 5; halv?: boolean; mangler?: boolean } = {}): string {
  const max = o.max ?? 10, at = dlAt(max), y = at(v), [fill, kant] = VÆSKE[væske], per = max === 10 ? 2 : 1;
  const inside = (top: number) => `M106 ${n(top)}H306V404Q306 ${BUNN} 290 ${BUNN}H122Q106 ${BUNN} 106 404Z`;
  const marks = each(0, max * 2, (i) => (i % 2 ? (o.halv ? line(112, at(i / 2), 134, at(i / 2), "mb-m mb-m--liten") : "") : i ? line(112, at(i / 2), i / 2 % per ? 146 : 158, at(i / 2), "mb-m mb-m--stor") : ""));
  const nums = each(1, max, (k) => (k % per ? "" : k === 10 ? text(168, at(k), "1 liter", "mb-tall mb-tall--start") : text(168, at(k), `${k} dl`, "mb-tall mb-tall--start")));
  // A tag stands between two of the numbers and never on one: in the space where `x` decilitres are.
  const mellom = (x: number) => at(per * Math.ceil(x / per - 1) + per / 2);
  return svg("mb--side", W, H, `Et litermål med ${væske} i. Det har et merke for hver ${o.halv ? "halve " : ""}desiliter`, `<defs>${grad("mb-glass", [[0, "#ffffff"], [0.12, "#eef4f7"], [0.85, "#e4edf2"], [1, "#cfdde5"]], true)}<pattern id="mb-mangler" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="12" height="12" fill="#dff0e2"/><rect width="5" height="12" fill="#8cc79b"/></pattern></defs>
    ${kjøkken}<ellipse cx="216" cy="444" rx="150" ry="13" class="mb-skygge"/>
    <path d="M312 128H344Q384 128 384 172V292Q384 336 344 336H312" fill="none" stroke="#b9cad4" stroke-width="26" stroke-linejoin="round"/><path d="M312 128H344Q384 128 384 172V292Q384 336 344 336H312" fill="none" stroke="#edf4f7" stroke-width="16"/>
    <path d="M98 62Q98 52 82 44Q78 40 86 38H304Q314 38 314 48V414Q314 438 290 438H122Q98 438 98 414Z" fill="url(#mb-glass)" stroke="#9db2be" stroke-width="3"/>
    <path d="${inside(y)}" fill="${fill}" class="mb-vaeske"/><path d="M106 ${n(y + 2)}H306" stroke="${kant}" stroke-width="4"/>
    ${o.mangler ? `<rect x="106" y="${n(at(10))}" width="200" height="${n(y - at(10))}" fill="url(#mb-mangler)" class="mb-svar"/>` : ""}
    <path d="M292 70V398" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".55"/>
    <g class="mb-strek">${marks}</g>${nums}
    <g class="mb-svar">${o.mangler ? `${lapp(264, mellom((v + 10) / 2), `${tall(10 - v)} dl`)}${lapp(264, mellom(v / 2), `${tall(v)} dl`)}` : lapp(256, mellom(v), `${tall(v)} dl`)}</g>`);
}

// ── The thermometer ─────────────────────────────────────────────────

const VARM = 84, KALD = 372;
const gradAt = (lo: number, hi: number) => (v: number) => KALD - ((v - lo) / (hi - lo)) * (KALD - VARM);
export interface Måler { v: number; /** What stands over it: I morges, Nå. */ over?: string; /** Afterwards: the way from one temperature to another. */ vei?: readonly [number, number] }

function måler(x: number, m: Måler, lo: number, hi: number): string {
  const at = gradAt(lo, hi), y = at(m.v), tube = x + 104;
  const marks = each(lo, hi, (v) => line(v % 10 === 0 ? x + 62 : v % 5 === 0 ? x + 68 : x + 77, at(v), x + 92, at(v), `mb-m mb-m--${v === 0 ? "null" : v % 5 === 0 ? "stor" : "liten"}`));
  // The way between two temperatures, cut at 0, since that is how one counts it; two short ones keep their numbers apart (`push`).
  const step = (p: number, q: number, push = 0) => { const hiY = Math.min(at(p), at(q)), h = Math.abs(at(p) - at(q)); return h ? `<rect x="${x + 120}" y="${n(hiY + 1)}" width="9" height="${n(h - 2)}" rx="${n(Math.min(4.5, h / 2 - 1))}" class="mb-lapp"/>${text(x + 146, push < 0 ? Math.min(hiY + h / 2, at(0) - 13) : push > 0 ? Math.max(hiY + h / 2, at(0) + 13) : hiY + h / 2, tall(Math.abs(p - q)), "mb-paa mb-paa--plate")}` : ""; };
  const [p, q] = m.vei ?? [0, 0], way = p * q < 0 ? step(0, Math.max(p, q), -1) + step(Math.min(p, q), 0, 1) : step(p, q);
  return `<g class="mb-maaler"><rect x="${x + 4}" y="28" width="164" height="426" rx="26" class="mb-skygge"/><rect x="${x}" y="22" width="164" height="426" rx="26" fill="#fdf9ef" stroke="#cbbf9f" stroke-width="2"/><circle cx="${x + 82}" cy="36" r="4" fill="#b7a983"/>
    ${text(x + 40, 58, "°C", "mb-enhet")}<rect x="${tube - 10}" y="66" width="20" height="340" rx="10" fill="#e9eff2" stroke="#a9b8c1" stroke-width="2"/><circle cx="${tube}" cy="412" r="21" fill="#e9eff2" stroke="#a9b8c1" stroke-width="2"/>
    <circle cx="${tube}" cy="412" r="15" fill="#c8372d"/><rect x="${tube - 5}" y="${n(y)}" width="10" height="${n(408 - y)}" fill="#c8372d" class="mb-soyle"/><circle cx="${tube - 5}" cy="407" r="4" fill="#ef9a90"/>
    <g class="mb-strek">${marks}</g>${each(Math.ceil(lo / 5), Math.floor(hi / 5), (k) => text(x + 54, at(k * 5), tall(k * 5), `mb-tall mb-tall--grad${k === 0 ? " mb-tall--null" : ""}`))}
    <g class="mb-svar">${way || lapp(x + 134, y, tall(m.v))}</g></g>`;
}

const gran = (x: number, y: number, s: number, snow: boolean) => `<path d="M${x} ${y - 86 * s}L${x + 30 * s} ${y - 34 * s}H${x + 16 * s}L${x + 38 * s} ${y}H${x - 38 * s}L${x - 16 * s} ${y - 34 * s}H${x - 30 * s}Z" class="mb-gran"/>${snow ? `<path d="M${x} ${y - 86 * s}L${x + 15 * s} ${y - 60 * s}Q${x + 5 * s} ${y - 66 * s} ${x} ${y - 58 * s}Q${x - 6 * s} ${y - 66 * s} ${x - 15 * s} ${y - 60 * s}Z" class="mb-snoe"/>` : ""}`;
/** Outside the window: snow when it is freezing, green hills when not. */
function ute(cold: boolean): string {
  const flakes = [[40, 60, 4], [96, 128, 3], [30, 196, 3.5], [416, 52, 3.5], [380, 140, 4], [436, 220, 3], [64, 286, 3], [402, 300, 3.5], [226, 40, 3], [236, 150, 3.5], [222, 262, 3]];
  return `<g class="mb-ute${cold ? " mb-ute--kald" : ""}"><rect width="${W}" height="${H}" rx="24" class="mb-himmel"/>${cold ? "" : `<circle cx="396" cy="66" r="34" class="mb-sol"/>`}
    <path d="M0 316Q110 256 232 300T${W} 270V456A24 24 0 0 1 ${W - 24} ${H}H24A24 24 0 0 1 0 456Z" class="mb-aas mb-aas--bak"/>${gran(38, 392, 1, cold)}${gran(424, 380, 1.1, cold)}${gran(230, 366, 0.7, cold)}
    <path d="M0 392Q140 340 280 382T${W} 372V456A24 24 0 0 1 ${W - 24} ${H}H24A24 24 0 0 1 0 456Z" class="mb-aas"/>${cold ? flakes.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" class="mb-snoe"/>`).join("") : ""}</g>`;
}

/** One thermometer, or two side by side with a word over each. */
export function termometer(ms: readonly Måler[], lo: number, hi: number): string {
  const cold = ms.some((m) => m.v < 1), two = ms.length === 2;
  return svg("mb--side", W, H, two ? `To termometre: ${ms.map((m) => m.over).join(" og ")}` : "Et termometer", `${ute(cold)}${ms.map((m, i) => måler(two ? 40 + i * 214 : 148, m, lo, hi)
    + (m.over ? `<rect x="${two ? 40 + i * 214 : 148}" y="6" width="164" height="40" rx="20" class="mb-skilt"/>${text(two ? 122 + i * 214 : 230, 27, m.over, "mb-skilt__t")}` : "")).join("")}`);
}

// ── The plank ───────────────────────────────────────────────────────

/** A plank of `hel` centimetres that loses `av` at its right end: the saw stands in the cut. */
export function planke(hel: number, av: number, sier: { hel: string; av: string; rest: string }): string {
  const x0 = 36, x1 = 964, at = (cm: number) => x0 + (cm / hel) * (x1 - x0), cut = at(hel - av), y = 108, h = 62;
  const mål = (a: number, b: number, ly: number, s: string, cls = "") => `${line(a + 2, ly, b - 2, ly, "mb-maal")}${line(a + 1, ly - 9, a + 1, ly + 9, "mb-maal")}${line(b - 1, ly - 9, b - 1, ly + 9, "mb-maal")}<rect x="${n((a + b) / 2 - s.length * 8 - 10)}" y="${ly - 18}" width="${n(s.length * 16 + 20)}" height="36" class="mb-bak"/>${text((a + b) / 2, ly + 1, s, `mb-maal__t${cls}`)}`;
  const wood = (a: number, b: number) => `<rect x="${n(a)}" y="${y}" width="${n(b - a)}" height="${h}" rx="3" fill="url(#mb-plank)"/>`;
  return svg("mb--linjal", 1000, 232, `En planke på ${sier.hel}. En bit på ${sier.av} sages av`, `<defs>${grad("mb-plank", [[0, "#efcb93"], [0.5, "#e3b577"], [1, "#cf9c5b"]])}</defs>
    ${mål(x0, x1, 30, sier.hel)}<rect x="${x0 + 3}" y="${y + 7}" width="${n(cut - x0 - 4)}" height="${h}" rx="3" class="mb-skygge"/>
    <g class="mb-planke">${wood(x0, cut - 2)}</g><g class="mb-kapp">${wood(cut + 2, x1)}</g>
    <path d="M44 ${y + 16}C300 ${y + 8} 620 ${y + 24} 956 ${y + 14}M44 ${y + 34}C200 ${y + 42} 480 ${y + 28} 956 ${y + 38}M44 ${y + 52}C360 ${y + 46} 700 ${y + 56} 956 ${y + 50}" class="mb-aare"/><ellipse cx="${n(at((hel - av) * 0.3))}" cy="${y + 30}" rx="15" ry="8" fill="none" class="mb-aare"/>
    <g transform="rotate(-28 ${n(cut)} ${y + 20})"><path d="M${n(cut - 4)} ${y + 20}L${n(cut + 10)} ${y + 2}H${n(cut + 150)}V${y + 20}Z" fill="#d5dce1" stroke="#7f8c95" stroke-width="1.5"/><path d="M${n(cut - 4)} ${y + 20}${each(0, 21, (i) => `L${n(cut + i * 7)} ${y + 24.5}L${n(cut + 3.5 + i * 7)} ${y + 20}`)}" fill="#a9b4bc"/><path d="M${n(cut + 146)} ${y - 8}Q${n(cut + 196)} ${y - 14} ${n(cut + 194)} ${y + 12}Q${n(cut + 192)} ${y + 32} ${n(cut + 150)} ${y + 24}Z" fill="#c8372d"/><ellipse cx="${n(cut + 171)}" cy="${y + 7}" rx="10" ry="7" class="mb-hull"/></g>
    ${mål(x0, cut, 206, "?", " mb-spm")}<g class="mb-svar">${lapp((x0 + cut) / 2, 206, sier.rest)}</g>${mål(cut, x1, 206, sier.av)}`);
}
