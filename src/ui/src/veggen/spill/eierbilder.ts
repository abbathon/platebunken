/**
 * The drawings in Hvem eier hva? (eier.ts): the twelve friends and the places they stand; what they have is in eierting.ts.
 *
 * A friend stands with the feet in (0, 0) and is 176 high. A scene (`scene`) puts them together with their things: it is what
 * she builds while she works, and what is left when she is done.
 */
import { ansikt, C, DRAKT, E, each, FARGE, kant, MALT, P, R, S, ting } from "./eierting.ts";

/** The seat in the cinema, for the picture of a place. */
const setet = P("M18 40C18 18 30 12 50 12S82 18 82 40V72H18Z", "#a3303a") + R(12, 60, 76, 22, "#c0434c", 8) + R(6, 50, 12, 40, "#7c222b", 5) + R(82, 50, 12, 40, "#7c222b", 5) + S("M30 22C36 18 44 17 50 17", "#d97780", 3);

// ── the friends ─────────────────────────────────────────────────────
interface Venn { hud: string; hår: string; klær: string; bukse: string; /** Behind the head, and over it. Both leave the face free. */ bak: string; foran: string; ekstra?: string; /** What still shows when there is a hat on. */ lue: string }
const krøller = (c: string, ps: number[][]) => each(ps, ([x, y, r]) => C(x, y, r, c));
const VENNER: Record<string, Venn> = {
  Ada: { hud: "#f6cfae", hår: "#a4532a", klær: "#8c6bb1", bukse: "#4b4f63",
    bak: P("M-30 -146C-32 -180 32 -180 30 -146C32 -122 34 -108 28 -100C10 -94 -10 -94 -28 -100C-34 -108 -32 -122 -30 -146Z", "#a4532a"), foran: P("M-29 -140C-30 -178 30 -178 29 -140C24 -150 22 -156 20 -160C8 -152 -12 -152 -20 -158C-24 -152 -26 -148 -29 -140Z", "#a4532a"), lue: "" },
  Bo: { hud: "#fadcc0", hår: "#e8c266", klær: "#e58a3c", bukse: "#3f5a6b",
    bak: "", foran: P("M-29 -142C-32 -176 -8 -178 -2 -174C16 -182 34 -168 29 -142C26 -150 24 -154 22 -156C16 -154 6 -156 0 -160C-6 -154 -18 -152 -23 -154C-26 -150 -27 -147 -29 -142Z", "#e8c266"), lue: S("M-26 -146V-138M26 -146V-138", "#e8c266", 5) },
  Cleo: { hud: "#9a6440", hår: "#2b211f", klær: "#e58aa6", bukse: "#6b5a8a",
    bak: krøller("#2b211f", [[-27, -166, 15], [27, -166, 15], [-34, -152, 9], [34, -152, 9], [0, -158, 25]]), foran: krøller("#2b211f", [[-18, -163, 9], [-6, -167, 9], [7, -167, 9], [19, -163, 9]]), ekstra: S("M-20 -157L-14 -161M20 -157L14 -161", "#f3c433", 4), lue: krøller("#2b211f", [[-31, -136, 9], [31, -136, 9], [-30, -122, 8], [30, -122, 8]]) },
  Didrik: { hud: "#f3c9a5", hår: "#5d4130", klær: "#3fa39b", bukse: "#6a5442",
    bak: "", foran: P("M-29 -144C-31 -178 -10 -180 2 -178C22 -180 32 -166 29 -144C27 -150 26 -154 24 -158C10 -156 -2 -164 -8 -168C-10 -160 -20 -156 -25 -156C-27 -152 -28 -148 -29 -144Z", "#5d4130"), ekstra: C(-11, -140, 8.5, "none", kant("#33363f", 2.4)) + C(11, -140, 8.5, "none", kant("#33363f", 2.4)) + S("M-2.5 -140H2.500M-19.5 -141L-27 -143M19.5 -141L27 -143", "#33363f", 2.4), lue: S("M-27 -146V-140M27 -146V-140", "#5d4130", 5) },
  Mira: { hud: "#e0ab7d", hår: "#33241f", klær: "#c96a8b", bukse: "#51607a",
    bak: S("M-25 -132C-34 -118 -30 -104 -34 -90M25 -132C34 -118 30 -104 34 -90", "#33241f", 11) + C(-34, -88, 5, "#f3c433") + C(34, -88, 5, "#f3c433"), foran: P("M-29 -138C-32 -178 32 -178 29 -138C24 -150 12 -160 0 -168C-12 -160 -24 -150 -29 -138Z", "#33241f"), lue: "" },
  Noor: { hud: "#cf9468", hår: "#1f2430", klær: "#cfae76", bukse: "#5b7a5e",
    bak: P("M-31 -146C-34 -184 34 -184 31 -146L33 -116C26 -110 -26 -110 -33 -116Z", "#1f2430"), foran: P("M-29 -146C-30 -178 30 -178 29 -146L27 -154H-27Z", "#1f2430"), ekstra: S("M-28 -157C-14 -168 14 -168 28 -157", "#4fa7b8", 5), lue: "" },
  Ola: { hud: "#fbd9bd", hår: "#cf5f26", klær: "#8b97a3", bukse: "#3c4356",
    bak: "", foran: krøller("#cf5f26", [[-25, -156, 9], [-17, -166, 10], [-4, -170, 10], [9, -169, 10], [20, -163, 10], [27, -153, 8]]), ekstra: each([[-17, -132], [-13, -129], [-20, -128], [17, -132], [13, -129], [20, -128]], ([x, y]) => C(x, y, 1.2, "#d98f63")), lue: krøller("#cf5f26", [[-27, -146, 6], [27, -146, 6]]) },
  Eskil: { hud: "#fbdcc2", hår: "#b98f52", klær: "#7d9a6b", bukse: "#4a4452",
    bak: "", foran: P("M-29 -144C-32 -164 -28 -174 -23 -172L-19 -184L-9 -174L-2 -188L7 -174L17 -183L21 -171C29 -170 32 -160 29 -144C28 -152 25 -156 21 -157L13 -152L5 -158L-3 -152L-11 -158L-20 -153C-25 -154 -28 -150 -29 -144Z", "#b98f52"), lue: S("M-26 -147V-140M26 -147V-140", "#b98f52", 5) },
  Hedda: { hud: "#f7d3b6", hår: "#efd58f", klær: "#d98c5f", bukse: "#5b6b7d",
    bak: P("M-33 -146C-36 -186 36 -186 33 -146L36 -112C30 -104 20 -106 16 -112H-16C-20 -106 -30 -104 -36 -112Z", "#e3c474"), foran: P("M-30 -140C-33 -180 33 -180 30 -140C29 -148 27 -152 25 -154C9 -150 -9 -150 -25 -154C-27 -152 -29 -148 -30 -140Z", "#efd58f"), lue: "" },
  Ivar: { hud: "#7d4e31", hår: "#1c1715", klær: "#d9c79c", bukse: "#4c5a78",
    bak: "", foran: P("M-29 -146C-31 -166 -29 -184 -23 -186C-10 -189 10 -189 23 -186C29 -184 31 -166 29 -146C27 -152 25 -156 23 -157H-23C-25 -156 -27 -152 -29 -146Z", "#1c1715"), lue: S("M-27 -148V-141M27 -148V-141", "#1c1715", 4) },
  Samir: { hud: "#d6a273", hår: "#2a201c", klær: "#7079ab", bukse: "#5e5348",
    bak: "", foran: P("M-29 -142C-35 -168 -24 -180 -12 -176C-4 -190 30 -188 32 -164C34 -156 31 -148 29 -142C27 -150 25 -154 20 -158C12 -150 -2 -151 -9 -160C-13 -153 -20 -151 -25 -153C-27 -150 -28 -146 -29 -142Z", "#2a201c"), ekstra: S("M-16 -148.500C-13 -150.500 -10 -150.500 -7 -149M7 -149C10 -150.500 13 -150.500 16 -148.500", "#2a201c", 2.6), lue: S("M-26 -147V-139M26 -147V-139", "#2a201c", 5) },
  Tuva: { hud: "#eec3a0", hår: "#5a3a2e", klær: "#9b5d80", bukse: "#3f5a5c",
    bak: C(0, -177, 13, "#5a3a2e") + S("M-9 -168C-4 -165 4 -165 9 -168", "#f3c433", 4), foran: P("M-29 -140C-31 -178 31 -178 29 -140C25 -150 18 -157 6 -161C-2 -154 -18 -154 -25 -152C-27 -149 -28 -145 -29 -140Z", "#5a3a2e"), ekstra: C(-11, -140, 9, "none", kant("#c23f6f", 2.6)) + C(11, -140, 9, "none", kant("#c23f6f", 2.6)) + S("M-2 -141H2M-20 -142L-27 -144M20 -142L27 -144", "#c23f6f", 2.6), lue: S("M-26 -147V-137M26 -147V-137", "#5a3a2e", 5) },
};
/** Head and hair. The face is the same calm one for all; what tells them apart is hair, skin, glasses and freckles. */
function hode(v: Venn, p: Plagg = {}): string {
  // Under something on the head: the hair at the sides, and glasses and freckles, but nothing that sits in the hair.
  const på = p.lue || p.kostyme, dekker = p.kostyme ? DRAKT[p.kostyme].dekker : false, pynt = på ? (v.ekstra?.includes("circle") ? v.ekstra : "") : (v.ekstra ?? "");
  return ansikt(v.hud) + (på ? (dekker ? "" : v.lue) : v.foran) + (p.lue ? `<g transform="translate(-37 -200) scale(.74 .62)">${MALT.lue(...FARGE[p.lue])}</g>` : "") + pynt + (p.kostyme ? DRAKT[p.kostyme].tegn : "");
}
const lys = (hex: string, k: number) => `color-mix(in oklab, ${hex}, ${k > 0 ? "#fff" : "#000"} ${Math.abs(k)}%)`;
export interface Plagg { genser?: string; lue?: string; kostyme?: string; /** Which arm is lifted to hold something. */ høyre?: "opp" | "frem"; venstre?: "opp" | "frem" }
/** One friend, standing in (0, 0). */
export function venn(navn: string, p: Plagg = {}): string {
  const v = VENNER[navn], [klær, mørk] = p.genser ? FARGE[p.genser] : [v.klær, ""], kantfarge = mørk || lys(v.klær, -28), arm = (k: 1 | -1, how?: "opp" | "frem") => {
    const [x, y] = how === "opp" ? [38, -118] : how === "frem" ? [42, -80] : [35, -62], [bx, by] = how === "opp" ? [42, -92] : how === "frem" ? [32, -78] : [34, -84];
    return S(`M${k * 21} -102Q${k * bx} ${by} ${k * x} ${y}`, kantfarge, 15) + S(`M${k * 21} -102Q${k * bx} ${by} ${k * x} ${y}`, klær, 12) + C(k * x, y, 7, v.hud);
  };
  return (p.kostyme && DRAKT[p.kostyme].dekker ? "" : v.bak) + S("M-11 -50V-8M11 -50V-8", v.bukse, 16) + P("M-24 0C-24 -10 -4 -12 -3 -2V0ZM24 0C24 -10 4 -12 3 -2V0Z", "#3a3d45") + arm(-1, p.venstre) + arm(1, p.høyre)
    + P("M-22 -112C-12 -118 12 -118 22 -112C26 -92 28 -66 27 -48C12 -42 -12 -42 -27 -48C-28 -66 -26 -92 -22 -112Z", klær, kant(kantfarge, 1.8) + (p.genser === "ukjent" ? ` stroke-dasharray="5 4"` : "")) + S("M-26 -54C-12 -48 12 -48 26 -54", kantfarge, 2, ' opacity=".5"') + P("M-9 -115C-6 -108 6 -108 9 -115Z", v.hud) + hode(v, p);
}
/** The head alone, for the table. */
export const portrett = (navn: string): string => `<svg viewBox="-40 -187 80 80" aria-hidden="true">${P("M-27 -100C-26 -112 -12 -118 0 -118S26 -112 27 -100Z", VENNER[navn].klær)}${VENNER[navn].bak}${hode(VENNER[navn])}</svg>`;

// ── the scene ───────────────────────────────────────────────────────
/** What is known of one row of the table: who it is, and the things by their kind. */
export interface Rute { venn: string | null; har: Record<string, string | undefined> }
/** A scene is 400 high and 200 wide for each of them. `slutt` lies hidden over the back until the end, when it comes slowly. */
export interface Scene { w: number; h: number; bak: string; slutt: string; plasser: string[] }

/** Painted with the wall's own light: a colour that has one value by day and one by lamp (eier.css). */
const V = (name: string) => `var(--he-${name})`;
const FLATE = 372;
/** A thing from its 100-box to a place in the scene: the middle of its foot in (x, y). */
const sett = (slag: string, id: string, x: number, y: number, s: number, deg = 0) => `<g class="he-ting" data-he-har="${slag}:${id}"><g transform="translate(${x} ${y}) rotate(${deg}) scale(${s}) translate(-50 -96)">${ting(slag, id)}</g></g>`;
const TRE: [string, string, string] = ["#c79a63", "#8a6135", "#e3c190"];

const sky = (x: number, y: number, s: number, fill = V("sky")) => `<g transform="translate(${x} ${y}) scale(${s})">${P("M-46 14C-58 14 -60 -2 -46 -4C-46 -22 -22 -26 -14 -14C-6 -26 18 -22 18 -8C34 -14 44 14 26 14Z", fill)}</g>`;
const gran = (x: number, y: number, s: number, fill: string, snø = "") => `<g transform="translate(${x} ${y}) scale(${s})">${R(-4, -8, 8, 12, "#6b4b30")}${P("M0 -92L22 -56H12L30 -30H16L36 -6H-36L-16 -30H-30L-12 -56H-22Z", fill)}${snø ? P("M0 -92L22 -56C12 -62 6 -56 0 -60C-8 -56 -14 -62 -22 -56ZM-30 -30L-19 -46C-8 -38 8 -40 19 -46L30 -30C18 -36 8 -28 0 -33C-10 -28 -18 -36 -30 -30Z", snø) : ""}</g>`;
/** `n` points spread evenly and without a pattern: the plane's golden ratio. */
const strø = (n: number, w: number, top: number, high: number, f: (x: number, y: number, i: number) => string) => each(Array.from({ length: n }, (_, i) => i), (i) => f(Math.round(((i * 0.7549 + 0.07) % 1) * w), Math.round(top + ((i * 0.5698) % 1) * high), i));
const stjerner = (w: number, n: number, top = 40, high = 130) => strø(n, w, top, high, (x, y, i) => C(x, y, 1.2 + (i % 3) * 0.7, "#fff6d8"));
const grad = (id: string, ...stops: [number, string][]) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${each(stops, ([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`)}</linearGradient>`;
const ås = (w: number, y: number, lift: number, fill: string) => P(`M0 ${y}C${w * 0.12} ${y - lift} ${w * 0.26} ${y - lift} ${w * 0.4} ${y - lift * 0.2}S${w * 0.72} ${y - lift * 1.3} ${w} ${y - lift * 0.3}V400H0Z`, fill);
const blomst = (x: number, y: number, c: string) => S(`M${x} ${y}V${y - 9}`, "#4f8a45", 1.8) + C(x, y - 11, 3.4, c) + C(x, y - 11, 1.3, "#fff3c4");
const måne = (x: number, y: number) => C(x, y, 20, "#fff3cf") + C(x - 6, y - 4, 3.4, "#ecdcae") + C(x + 6, y + 6, 2.4, "#ecdcae") + C(x + 5, y - 8, 1.8, "#ecdcae");

type Bak = (w: number) => { bak: string; slutt: string };
const BAK: Record<string, Bak> = {
  // A field in summer. At the end the sun goes down over it, between the second and the third of them.
  eng: (w) => ({
    bak: R(0, 0, w, 400, V("himmel")) + C(w - 200, 172, 25, V("sol")) + sky(196, 168, 0.9) + sky(w * 0.5, 150, 0.7) + ås(w, 300, 56, V("aas-bak")) + ås(w, 336, 26, V("aas")) + each([30, 170, 228, 390, 420, 574, 616, 770], (x, i) => (x < w ? blomst(x, 386 + (i % 3) * 5, ["#f0a9b8", "#f3c433", "#fcfbf7"][i % 3]) : "")),
    slutt: `<defs>${grad("he-eng", [0, "#5d6fb0"], [0.42, "#e79a8e"], [0.72, "#ffd58a"])}</defs>` + R(0, 0, w, 400, "url(#he-eng)") + C(400, 262, 34, "#fff0b8") + sky(196, 168, 0.9, "#f6c3b4") + sky(w * 0.5, 150, 0.7, "#f6c3b4") + ås(w, 300, 56, "#a58a5c") + ås(w, 336, 26, "#7f9550") + each([30, 170, 228, 390, 420, 574, 616, 770], (x, i) => (x < w ? blomst(x, 386 + (i % 3) * 5, ["#f0a9b8", "#f3c433", "#fcfbf7"][i % 3]) : "")),
  }),
  // Snow. At the end it is night, with northern lights.
  snø: (w) => {
    const bakke = (a: string, b: string, g: string, s: string) => ås(w, 296, 60, a) + each([[60, 300, 0.75], [w * 0.36, 296, 0.6], [w * 0.52, 292, 0.7], [w - 60, 296, 0.85]], ([x, y, k]) => gran(x, y, k, g, s)) + ås(w, 336, 22, b);
    return {
      bak: R(0, 0, w, 400, V("vinter")) + bakke(V("snoe-bak"), V("snoe"), V("gran"), V("snoe")) + strø(Math.round(w / 28), w, 70, 250, (x, y, i) => C(x, y, 2.4 + (i % 3) * 0.6, "#fff")),
      slutt: `<defs>${grad("he-lys", [0, "#7df0c0"], [1, "#7df0c000"])}${grad("he-lys2", [0, "#b48cf0"], [1, "#b48cf000"])}</defs>` + R(0, 0, w, 400, "#18264a") + stjerner(w, 34, 30, 220) + P(`M0 150C${w * 0.2} 80 ${w * 0.34} 190 ${w * 0.55} 110S${w * 0.86} 70 ${w} 130V230C${w * 0.8} 170 ${w * 0.7} 240 ${w * 0.52} 210S${w * 0.2} 200 0 250Z`, "url(#he-lys)", ' opacity=".75"') + P(`M0 110C${w * 0.24} 60 ${w * 0.4} 130 ${w * 0.62} 80S${w * 0.9} 60 ${w} 90V150C${w * 0.7} 130 ${w * 0.4} 190 0 170Z`, "url(#he-lys2)", ' opacity=".55"') + bakke("#8fa6c9", "#c3d2e8", "#1f3d47", "#c3d2e8"),
    };
  },
  // Rain. At the end it stops, and there is a rainbow.
  regn: (w) => {
    const mark = ås(w, 300, 50, V("aas-bak")) + ås(w, 336, 22, V("aas")), pytt = each([0.13, 0.46, 0.82], (k) => E(Math.round(w * k), 390, 46, 6, "#8fb8d4"));
    return {
      bak: R(0, 0, w, 400, V("regn")) + each([[120, 128, 1.5], [w * 0.4, 116, 1.7], [w * 0.68, 130, 1.4], [w - 60, 120, 1.6]], ([x, y, s]) => sky(x, y, s, V("regnsky"))) + mark + pytt + S(strø(Math.round(w / 12), w, 120, 230, (x, y) => `M${x} ${y}l-4 15`), V("draape"), 2.2),
      slutt: R(0, 0, w, 400, "#bfe0f2") + C(w - 90, 138, 26, "#ffd45e") + each(["#d9564c", "#ee9a3c", "#f5d44f", "#5fae62", "#4f86cf", "#8a66bd"], (c, i) => S(`M${w * 0.16 + i * 9} 330A${w * 0.34 - i * 9} ${230 - i * 9} 0 0 1 ${w * 0.84 - i * 9} 330`, c, 9.6, ' opacity=".8"')) + sky(130, 112, 1.1, "#ffffff") + ås(w, 300, 50, "#a9d39a") + ås(w, 336, 22, "#85bb72") + pytt,
    };
  },
  // A beach. At the end the sun goes down in the sea.
  strand: (w) => {
    const sand = (c: string, d: string) => P(`M0 330C${w * 0.2} 318 ${w * 0.4} 338 ${w * 0.6} 326S${w * 0.86} 322 ${w} 330V400H0Z`, c) + each([0.08, 0.3, 0.55, 0.78, 0.94], (k, i) => E(Math.round(w * k), 388 + (i % 2) * 5, 5, 2.4, d));
    return {
      bak: R(0, 0, w, 400, V("himmel")) + C(200, 170, 25, V("sol")) + sky(w * 0.5, 160, 0.9) + sky(w - 196, 176, 0.7) + R(0, 262, w, 80, V("hav")) + S(each([0.05, 0.28, 0.5, 0.74, 0.9], (k, i) => `M${Math.round(w * k)} ${284 + (i % 3) * 14}q9 -6 18 0t18 0`), "#fff", 2.4, ' opacity=".7"') + sand(V("sand"), V("sand-m")),
      slutt: `<defs>${grad("he-kveld", [0, "#4f5fa3"], [0.4, "#e2817f"], [0.66, "#ffce7a"])}</defs>` + R(0, 0, w, 400, "url(#he-kveld)") + C(400, 256, 38, "#fff0b8") + sky(200, 150, 0.9, "#f2b0a6") + sky(w - 196, 176, 0.7, "#f2b0a6") + R(0, 262, w, 80, "#5d6fa8") + S(each([270, 280, 291, 303, 316], (y, i) => `M${366 + i * 5} ${y}H${434 - i * 5}`), "#ffe3a0", 4, ' opacity=".8"') + sand("#d3a97a", "#a77f54"),
    };
  },
  gate: (w) => {
    const vei = (g: string, v: string, s: string) => R(0, 326, w, 26, g) + R(0, 350, w, 50, v) + S(`M20 393H${w}`, s, 3, ' stroke-dasharray="26 22"');
    return {
      bak: R(0, 0, w, 400, V("himmel")) + sky(200, 164, 0.9) + sky(w * 0.62, 150, 0.8) + ås(w, 286, 70, V("aas-bak")) + ås(w, 322, 30, V("aas")) + vei(V("aas"), V("vei"), V("stripe")),
      slutt: `<defs>${grad("he-gate", [0, "#25325f"], [0.8, "#8a6f9e"])}</defs>` + R(0, 0, w, 400, "url(#he-gate)") + stjerner(w, 30, 20, 160) + måne(w - 104, 124) + ås(w, 286, 70, "#33456a") + ås(w, 322, 30, "#2c4a4c") + vei("#2c4a4c", "#4a5068", "#8f95ad"),
    };
  },
  leir: (w) => {
    const skog = (a: string, g: string, b: string) => ås(w, 280, 80, a) + each([0.02, 0.09, 0.2, 0.3, 0.41, 0.5, 0.61, 0.71, 0.8, 0.9, 0.98], (k, i) => gran(Math.round(w * k), 312 + (i % 2) * 6, 0.9 + (i % 3) * 0.16, g)) + R(0, 312, w, 90, b);
    return {
      bak: R(0, 0, w, 400, V("himmel")) + C(200, 168, 24, V("sol")) + sky(w * 0.44, 160, 0.8) + sky(w * 0.78, 172, 0.7) + skog(V("aas-bak"), V("gran"), V("aas")),
      slutt: `<defs>${grad("he-leir", [0, "#17224a"], [0.75, "#5b5f93"])}</defs>` + R(0, 0, w, 400, "url(#he-leir)") + stjerner(w, 44, 20, 190) + måne(w * 0.52, 112) + skog("#2b3a63", "#1b3340", "#2f4a48"),
    };
  },
  brygge: (w) => {
    const sjø = (h: string, b: string) => R(0, 226, w, 126, h) + S(strø(Math.round(w / 56), w, 238, 90, (x, y) => `M${x} ${y}q9 -6 18 0t18 0`), b, 2.6, ' opacity=".65"');
    const brygga = (c: string, m: string) => R(0, 352, w, 48, c) + S(each(Array.from({ length: Math.ceil(w / 40) }, (_, i) => i), (i) => `M${i * 40} 352V400`) + `M0 353H${w}`, m, 2.4);
    const øy = (c: string) => P(`M${w * 0.06} 228C${w * 0.12} 196 ${w * 0.2} 204 ${w * 0.26} 228ZM${w * 0.62} 228C${w * 0.7} 190 ${w * 0.84} 184 ${w * 0.94} 228Z`, c);
    const fyr = (x: number, on: boolean) => (on ? P(`M${x} 142L${x - 900} -20V120ZM${x} 142L${x + 900} 30V170Z`, "#ffe9a3", ' opacity=".3"') : "") + P(`M${x - 9} 206L${x - 6} 150H${x + 6}L${x + 9} 206Z`, "#fcfbf7") + P(`M${x - 8} 190H${x + 8}L${x + 7.5} 176H${x - 7.5}Z`, "#d0342c") + R(x - 7, 136, 14, 14, on ? "#fff0a8" : "#cfe0ea", 2) + P(`M${x - 10} 137L${x} 126L${x + 10} 137Z`, "#d0342c");
    return {
      bak: R(0, 0, w, 400, V("himmel")) + C(204, 168, 22, V("sol")) + sky(w * 0.56, 160, 0.7) + øy(V("aas-bak")) + fyr(Math.round(w * 0.8), false) + sjø(V("hav"), "#fff") + brygga(V("planke"), V("planke-m")),
      slutt: `<defs>${grad("he-sjo", [0, "#2c3766"], [0.35, "#a86f8f"], [0.6, "#f5b07f"])}</defs>` + R(0, 0, w, 400, "url(#he-sjo)") + stjerner(w, 22, 20, 90) + øy("#4c4a70") + fyr(Math.round(w * 0.8), true) + sjø("#4a5586", "#ffd9a8") + brygga("#7d6152", "#54403a"),
    };
  },
  // A railway line, and the platform in front of it. At the end it is a late evening, and the signal is green.
  tog: (w) => {
    const spor = (g: string, s: string, p: string, k: string) => R(0, 338, w, 30, g) + S(each(Array.from({ length: Math.ceil(w / 26) }, (_, i) => i), (i) => `M${i * 26 + 8} 350V360`), k, 9) + S(`M0 353H${w}`, s, 4.5) + R(0, 366, w, 34, p) + S(`M0 368H${w}`, "#fdfaf2", 3);
    const stolper = (c: string) => S(each(Array.from({ length: Math.ceil(w / 260) }, (_, i) => i), (i) => `M${130 + i * 260} 340V112M${108 + i * 260} 124H${152 + i * 260}`), c, 5) + S(each(Array.from({ length: Math.ceil(w / 260) + 1 }, (_, i) => i), (i) => `M${-130 + i * 260} 122Q${i * 260} 142 ${130 + i * 260} 122`), c, 1.8);
    return {
      bak: R(0, 0, w, 400, V("himmel")) + C(204, 166, 23, V("sol")) + sky(w * 0.42, 164, 0.8) + sky(w * 0.86, 172, 0.7) + ås(w, 288, 74, V("aas-bak")) + ås(w, 324, 34, V("aas")) + stolper("#8a7a66") + spor(V("vei"), "#6f737c", V("planke"), "#7a5a3c"),
      slutt: `<defs>${grad("he-tog", [0, "#1f2a57"], [0.5, "#7a5c94"], [0.8, "#e59a83"])}</defs>` + R(0, 0, w, 400, "url(#he-tog)") + stjerner(w, 30, 20, 130) + måne(w * 0.44, 140) + ås(w, 288, 74, "#4b4a78") + ås(w, 324, 34, "#34415f") + stolper("#2b2f4a") + spor("#4a4a5e", "#a9adbb", "#6b5348", "#3b3140"),
    };
  },
  // Where the rockets stand. At the end it is night, and the engines are lit.
  rom: (w) => {
    const mark = (a: string, b: string, c: string) => ås(w, 316, 26, a) + R(0, 344, w, 56, b) + S(`M0 346H${w}`, c, 3) + S(each(Array.from({ length: Math.ceil(w / 200) }, (_, i) => i), (i) => `M${i * 200 + 24} 366H${i * 200 + 132}`), c, 3, ' stroke-dasharray="14 10"');
    const tårn = (c: string, on: boolean) => each([0.27, 0.76], (k) => { const x = Math.round((w * k) / 200) * 200; return S(`M${x - 9} 344V128M${x + 9} 344V128M${x - 9} 344L${x + 9} 300L${x - 9} 256L${x + 9} 212L${x - 9} 168L${x + 9} 128`, c, 3) + C(x, 122, on ? 6 : 4.5, on ? "#ff7a5c" : c); });
    return {
      bak: R(0, 0, w, 400, V("himmel")) + sky(w * 0.13, 150, 0.9) + sky(w * 0.52, 136, 0.7) + sky(w * 0.9, 156, 0.8) + tårn("#8f98a3", false) + mark(V("sand-m"), V("vei"), V("stripe")),
      slutt: `<defs>${grad("he-rom", [0, "#0d1433"], [0.8, "#3b3f7d"])}</defs>` + R(0, 0, w, 400, "url(#he-rom)") + stjerner(w, 70, 16, 270) + C(w * 0.46, 118, 30, "#fff3cf") + C(w * 0.46 - 9, 110, 5.5, "#ecdcae") + C(w * 0.46 + 10, 126, 4, "#ecdcae") + tårn("#5a6187", true) + mark("#2d2f5c", "#474b70", "#8f95ad"),
    };
  },
  // A café: the wall, two windows and the lamps. At the end it is dark outside, and the lamps are lit.
  kafe: (w) => {
    const rom = (v: string, p: string, g: string, ute: string, ramme: string) => R(0, 0, w, 400, v) + each([0.3, 0.7], (k) => R(w * k - 62, 104, 124, 96, ramme, 8) + R(w * k - 54, 112, 108, 80, ute, 4) + S(`M${w * k} 112V192M${w * k - 54} 152H${w * k + 54}`, ramme, 6)) + R(0, 268, w, 76, p) + S(each(Array.from({ length: Math.ceil(w / 34) }, (_, i) => i), (i) => `M${i * 34 + 10} 274V340`) + `M0 268H${w}`, "#00000022", 3) + R(0, 340, w, 60, g);
    const lamper = (on: boolean) => each([0.1, 0.5, 0.9], (k) => S(`M${w * k} 0V92`, "#4c4a55", 3) + (on ? P(`M${w * k - 22} 112L${w * k - 86} 300H${w * k + 86}L${w * k + 22} 112Z`, "#ffe9a3", ' opacity=".22"') : "") + P(`M${w * k - 26} 114C${w * k - 24} 90 ${w * k + 24} 90 ${w * k + 26} 114Z`, "#c0434c") + E(w * k, 115, 11, 7, on ? "#fff0a8" : "#efe3c2"));
    return {
      bak: rom(V("vegg"), V("panel"), V("gulv"), V("himmel"), "#fdfaf2") + lamper(false),
      slutt: rom("#7a5648", "#5b3b32", "#46302b", "#1f2a57", "#c9a98a") + each([0.3, 0.7], (k) => C(w * k - 28, 132, 2, "#fff6d8") + C(w * k + 22, 128, 1.6, "#fff6d8") + C(w * k + 36, 172, 1.8, "#fff6d8") + C(w * k - 14, 176, 1.5, "#fff6d8")) + lamper(true),
    };
  },
  // A kitchen garden with a fence and a greenhouse. At the end the sun is down, and there are fireflies.
  hage: (w) => {
    const gjerde = (c: string, m: string) => S(`M0 286H${w}M0 310H${w}`, m, 6) + each(Array.from({ length: Math.ceil(w / 30) }, (_, i) => i), (i) => P(`M${i * 30 + 4} 326V270L${i * 30 + 13} 258L${i * 30 + 22} 270V326Z`, c, kant(m, 1.4)));
    const hus = (g: string, k: string) => P(`M${w * 0.62 - 70} 270V190L${w * 0.62} 142L${w * 0.62 + 70} 190V270Z`, g, kant(k, 5)) + S(`M${w * 0.62 - 35} 270V166M${w * 0.62} 270V142M${w * 0.62 + 35} 270V166M${w * 0.62 - 70} 230H${w * 0.62 + 70}M${w * 0.62 - 70} 190H${w * 0.62 + 70}`, k, 3);
    const tre = (x: number, a: string, b: string) => R(x - 8, 210, 16, 80, "#7a5230", 3) + C(x, 176, 44, a) + C(x - 32, 198, 28, a) + C(x + 32, 198, 28, a) + each([[-20, 170], [14, 160], [28, 194], [-34, 202], [2, 190]], ([dx, y]) => C(x + dx, y, 5, b));
    return {
      bak: R(0, 0, w, 400, V("himmel")) + C(w * 0.36, 160, 24, V("sol")) + sky(w * 0.5, 156, 0.7) + sky(w * 0.94, 150, 0.8) + ås(w, 290, 50, V("aas-bak")) + tre(w * 0.2, V("gran"), "#d0342c") + hus("#d9eef2", "#fdfaf2") + gjerde("#fdfaf2", "#b9b1a0") + R(0, 322, w, 78, V("aas")),
      slutt: `<defs>${grad("he-hage", [0, "#3b3f7d"], [0.45, "#b0709a"], [0.72, "#ffc07a"])}</defs>` + R(0, 0, w, 400, "url(#he-hage)") + stjerner(w, 18, 16, 90) + ås(w, 290, 50, "#6f6a78") + tre(w * 0.2, "#3f5a4c", "#a8362e") + hus("#ffe3a0", "#c9b7a6") + gjerde("#c9b7a6", "#7d6b66") + R(0, 322, w, 78, "#5f7a4c") + strø(Math.round(w / 34), w, 150, 160, (x, y, i) => C(x, y, 2.2 + (i % 2), "#fff3a8") + C(x, y, 7, "#fff3a8", ' opacity=".22"')),
    };
  },
  // The fair. At the end it is night, and every lamp on the big wheel is lit.
  kø: (w) => {
    const hjul = (c: string, m: string, on: boolean) => { const x = w * 0.5, y = 176, pt = (a: number, r: number) => `${Math.round(x + Math.cos((a * Math.PI) / 180) * r)} ${Math.round(y + Math.sin((a * Math.PI) / 180) * r)}`, a12 = Array.from({ length: 12 }, (_, i) => i * 30 + 15);
      return S(`M${x} ${y}L${x - 74} 340M${x} ${y}L${x + 74} 340`, m, 9) + C(x, y, 116, "none", kant(c, 6)) + C(x, y, 92, "none", kant(c, 2.5)) + S(each(a12, (a) => `M${x} ${y}L${pt(a, 116)}`), c, 2.5) + C(x, y, 12, m)
        + each(a12, (a, i) => { const [gx, gy] = pt(a, 116).split(" ").map(Number); return S(`M${gx} ${gy}V${gy + 10}`, m, 2.4) + P(`M${gx - 12} ${gy + 10}H${gx + 12}C${gx + 12} ${gy + 26} ${gx - 12} ${gy + 26} ${gx - 12} ${gy + 10}Z`, ["#d9564c", "#ee9a3c", "#5fae62", "#4f86cf"][i % 4], kant("#fdfaf2", 1.4)) + (on ? C(gx, gy, 5, "#fff0a8") + C(gx, gy, 12, "#ffe9a3", ' opacity=".35"') : ""); }); };
    const telt = (x: number, a: string, b: string) => P(`M${x - 66} 340V262H${x + 66}V340Z`, b) + each([0, 2], (i) => R(x - 66 + i * 44 + 22, 262, 22, 78, a)) + P(`M${x - 80} 266C${x - 40} 250 ${x - 14} 226 ${x} 196C${x + 14} 226 ${x + 40} 250 ${x + 80} 266Z`, a) + P(`M${x - 28} 266C${x - 14} 246 ${x - 4} 226 ${x} 196C${x + 4} 226 ${x + 14} 246 ${x + 28} 266Z`, b) + S(`M${x} 196V178`, "#7a5230", 3) + P(`M${x} 178L${x + 20} 184L${x} 191Z`, a);
    const vimpler = (on: boolean) => S(each(Array.from({ length: Math.ceil(w / 200) }, (_, i) => i), (i) => `M${i * 200} 78Q${i * 200 + 100} 122 ${i * 200 + 200} 78`), on ? "#c9b7d9" : "#8b8478", 2) + each(Array.from({ length: Math.ceil(w / 200) * 5 }, (_, i) => i), (i) => { const x = i * 40 + 20, u = ((x % 200) / 200), y = Math.round(78 + 88 * u * (1 - u)); return P(`M${x - 9} ${y}H${x + 9}L${x} ${y + 17}Z`, ["#d9564c", "#f3c433", "#5fae62", "#4f86cf", "#8a66bd"][i % 5]) + (on ? C(x + 20, Math.round(78 + 88 * (((x + 20) % 200) / 200) * (1 - ((x + 20) % 200) / 200)), 4.5, "#fff0a8") : ""); });
    return {
      bak: R(0, 0, w, 400, V("himmel")) + sky(w * 0.14, 162, 0.8) + sky(w * 0.84, 158, 0.9) + ås(w, 322, 40, V("aas-bak")) + telt(w * 0.17, "#c0434c", "#fdf3e4") + telt(w * 0.85, "#2f8fa3", "#fdf3e4") + hjul("#8f98a3", "#6b737e", false) + vimpler(false) + R(0, 336, w, 64, V("sand")),
      slutt: `<defs>${grad("he-tivoli", [0, "#1a1f4d"], [0.75, "#6b4a86"])}</defs>` + R(0, 0, w, 400, "url(#he-tivoli)") + stjerner(w, 40, 16, 200) + ås(w, 322, 40, "#3a3563") + telt(w * 0.17, "#a83a50", "#e8cfc0") + telt(w * 0.85, "#2b7590", "#e8cfc0") + hjul("#c9b7d9", "#8b7bab", true) + vimpler(true) + R(0, 336, w, 64, "#7d6a72"),
    };
  },
  // Shelves of books. At the end the reading lamps are lit, and it is dark in the window.
  bibliotek: (w) => {
    const F = ["#a2503d", "#2f7598", "#d8a14e", "#4f6a34", "#6c5a8f", "#c9b48a", "#8f3f36", "#3a7562"];
    const hyller = (tre: string, m: string, dim: string) => R(0, 60, w, 270, tre) + each([72, 160, 248], (y, rad) => R(0, y, w, 74, m) + each(Array.from({ length: Math.ceil(w / 17) }, (_, i) => i), (i) => { const k = (i * 7 + rad * 5) % 8, h = 44 + ((i * 11 + rad * 3) % 5) * 5; return (i + rad * 4) % 13 === 12 ? "" : R(i * 17 + 2, y + 74 - h, 14, h, F[k], 1.5) + R(i * 17 + 4, y + 82 - h, 10, 3, "#f3e2b4"); })) + (dim ? R(0, 60, w, 270, dim) : "") + each(Array.from({ length: Math.ceil(w / 200) + 1 }, (_, i) => i), (i) => R(i * 200 - 7, 60, 14, 270, tre));
    return {
      bak: R(0, 0, w, 400, V("vegg")) + hyller("#b98a5a", "#7d5a38", "") + R(0, 330, w, 70, V("gulv")) + E(w * 0.5, 376, w * 0.36, 17, "#a3505a"),
      slutt: R(0, 0, w, 400, "#4b3a44") + hyller("#8a6243", "#4f3726", "#2a1b3a66") + R(0, 330, w, 70, "#53382e") + E(w * 0.5, 376, w * 0.36, 17, "#7c3a4a") + each([0.25, 0.75], (k) => P(`M${w * k - 20} 88L${w * k - 150} 400H${w * k + 150}L${w * k + 20} 88Z`, "#ffe3a0", ' opacity=".26"') + S(`M${w * k} 0V68`, "#2b2230", 3) + P(`M${w * k - 26} 90C${w * k - 22} 64 ${w * k + 22} 64 ${w * k + 26} 90Z`, "#3f8a6b") + E(w * k, 90, 12, 6, "#fff0a8")),
    };
  },
  kino: (w) => ({
    bak: R(0, 0, w, 400, "#4a2230") + each(Array.from({ length: Math.ceil(w / 50) }, (_, i) => i), (i) => R(i * 50, 0, 25, 400, "#56293a")) + R(0, 330, w, 70, "#35182a") + each([0.12, 0.38, 0.62, 0.88], (k) => P(`M${w * k - 13} 104H${w * k + 13}L${w * k + 8} 126H${w * k - 8}Z`, "#e6bb4c") + E(w * k, 98, 26, 20, "#ffe9b0", ' opacity=".28"')),
    slutt: R(0, 0, w, 400, "#2b1626") + P(`M${w * 0.5 - 12} 0H${w * 0.5 + 12}L${w} 400H0Z`, "#fff2c9", ' opacity=".2"') + P(`M${w * 0.5 - 6} 0H${w * 0.5 + 6}L${w * 0.8} 400H${w * 0.2}Z`, "#fff2c9", ' opacity=".18"') + stjerner(w, 40, 40, 240),
  }),
};
/** Where the friends are when the story has no place of its own: the first thing here that is in it decides. */
const STED: [slag: string, bak: string][] = [["paraply", "regn"], ["lue", "snø"], ["is", "strand"], ["kostyme", "kø"], ["planet", "rom"], ["middag", "kafe"], ["grønnsak", "hage"], ["lykt", "leir"], ["bok", "bibliotek"]];
const bakFor = (rad: string | null, slag: readonly string[]) => rad ?? STED.find(([s]) => slag.includes(s))?.[1] ?? "eng";

/** How a thing is held or stands beside a friend whose feet are in (100, 372). */
function vedVenn(slag: string, id: string): string {
  if (slag === "dyr" || slag === "samling" || slag === "idrett" || id === "trommer" || id === "piano") return sett(slag, id, 164, FLATE, id === "piano" ? 0.78 : slag === "dyr" ? 0.7 : 0.58);
  if (slag === "instrument") return sett(slag, id, 150, FLATE - 48, 0.66, id === "gitar" || id === "fiolin" ? -14 : 0);
  if (slag === "middag") return sett(slag, id, 150, FLATE - 74, 0.6);
  return sett(slag, id, slag === "planet" ? 152 : 147, FLATE - (slag === "bok" || slag === "planet" ? 60 : 66), slag === "bok" ? 0.54 : 0.5);
}

/** One place: what stands behind, the friend, and what stands in front. */
function plass(rad: string | null, r: Rute, slag: readonly string[], nr: number): string {
  const { venn: hvem, har } = r, klær: Plagg = { genser: slag.includes("genser") ? har.genser ?? "ukjent" : undefined, lue: har.lue, kostyme: har.kostyme }, folk = (x: number, y: number, s: number, p: Plagg = {}) => (hvem ? `<g class="he-ting he-venn" data-he-har="venn:${hvem}"><g transform="translate(${x} ${y}) scale(${s})">${venn(hvem, { ...klær, ...p })}</g></g>` : "");
  if (!rad) {
    const andre = slag.filter((s) => har[s] && !["genser", "lue", "kostyme", "sykkel", "ballong", "drage", "paraply", "sekk", "koffert", "lykt"].includes(s)), hånd = !!har.lykt || andre.some((s) => ["is", "skive", "frukt", "godbit", "bok", "middag", "planet", "grønnsak"].includes(s) || (s === "instrument" && !["trommer", "piano"].includes(har[s]!)));
    return (har.sykkel ? sett("sykkel", har.sykkel, 66, FLATE, 1.24) : "") + (har.paraply ? sett("paraply", har.paraply, 73, FLATE - 104, 1.24, 12) : "") + (har.ballong ? sett("ballong", har.ballong, 62, FLATE - 116, 0.86, -5) : "") + (har.drage ? sett("drage", har.drage, 40, FLATE - 128, 0.95, 14) + S(`M51 ${FLATE - 126}Q48 ${FLATE - 112} 62 ${FLATE - 116}`, "#8b8478", 2) : "")
      + folk(100, FLATE, 1, { høyre: hånd ? "frem" : undefined, venstre: har.paraply || har.ballong || har.drage ? "opp" : undefined }) + (har.sekk ? sett("sekk", har.sekk, 36, FLATE + 4, 0.62) : "") + (har.koffert ? sett("koffert", har.koffert, 34, FLATE + 4, 0.6) : "")
      + (har.lykt ? (har.bok ? `<g class="he-lys">${C(32, FLATE - 20, 40, "#ffd75e", ' opacity=".35"')}</g>` + sett("lykt", har.lykt, 32, FLATE + 4, 0.6) : `<g class="he-lys">${C(147, FLATE - 60, 40, "#ffd75e", ' opacity=".35"')}</g>` + sett("lykt", har.lykt, 147, FLATE - 34, 0.6)) : "") + andre.map((s) => vedVenn(s, har[s]!)).join("");
  }
  const ting1 = slag.find((s) => !["hus", "telt", "båt", "vogn", "rakett", "bord", "genser", "kostyme", "koffert", "ballong"].includes(s)), id = ting1 && har[ting1];
  const skilt = (y: number) => `<g class="he-nr">${R(82, y - 17, 36, 25, "#fdfaf2", 7, kant("#5b4a36", 2))}<text x="100" y="${y + 2}">${nr}</text></g>`;
  /** The house, the tent or the boat: its own colour, plain when the colour is no part of the story, and paper until she knows. */
  const farge = (s: string, plain: [string, string, string]): [string, string, string, string] => (!slag.includes(s) ? [...plain, ""] : har[s] ? [...FARGE[har[s]!], ` data-he-har="${s}:${har[s]}"`] : [...FARGE.ukjent, ""]);
  const uviss = (s: string) => (slag.includes(s) && !har[s] ? " he-ukjent" : "");
  if (rad === "gate" || rad === "leir") {
    const s = rad === "gate" ? "hus" : "telt", [c, m, l, mark] = farge(s, rad === "gate" ? ["#d9c4a0", "#97805a", "#efe2c8"] : ["#c9b78f", "#8c7a52", "#e6dabb"]);
    const lys = rad === "gate" ? R(20, 60, 15, 16, "#ffd75e", 1) + R(66, 60, 15, 16, "#ffd75e", 1) : P("M50 34L70 94H30Z", "#ffd27a");
    return `<g class="he-sted${mark ? " he-ting" : ""}${uviss(s)}"${mark}><g transform="translate(18 ${rad === "gate" ? 182 : 190}) scale(1.64 ${rad === "gate" ? 1.6 : 1.55})">${MALT[s](c, m, l)}<g class="he-lys">${lys}</g></g></g>` + folk(140, 366, 0.76) + (id ? sett(ting1, id, 44, 368, 0.62) : "") + skilt(388);
  }
  if (rad === "brygge") {
    const [c, m, l, mark] = farge("båt", TRE);
    return S("M52 262V146", "#7a5230", 6) + P("M58 150C88 160 104 184 108 226H58Z", "#fdfaf2", kant("#b9b1a0", 2)) + `<g class="he-lys">${C(52, 142, 24, "#ffd75e", ' opacity=".35"')}${C(52, 142, 8, "#ffe9a3")}</g>` + folk(132, 322, 0.86)
      + `<g class="he-sted${mark ? " he-ting" : ""}${uviss("båt")}"${mark}>${P("M10 252H190C186 300 164 330 134 330H60C32 330 14 300 10 252Z", c, kant(m, 4))}${S("M17 268H183", l, 5)}</g>${S("M4 334C18 326 30 326 44 334S72 342 88 334S116 326 132 334S160 342 176 334L196 330", "#ffffff", 4, ' opacity=".75"')}${id ? P("M70 352H146L140 390H76Z", "#a97845", kant("#6f4a24", 2.5)) + sett("fangst", id, 108, 380, 0.7) + P("M71 366H145L143 378H73Z", "#c08d55", kant("#6f4a24", 2)) : ""}<g transform="translate(-58 0)">${skilt(382)}</g>`;
  }
  if (rad === "tog") {
    // An open wagon, so that she sees who sits in it.
    const [c, m, l, mark] = farge("vogn", TRE);
    return S("M-8 330H16M184 330H208", "#3a3d45", 7) + folk(slag.length > 1 || har.koffert || id ? 134 : 100, 330, 0.92) + (har.koffert ? sett("koffert", har.koffert, slag.length > 2 ? 33 : 48, 256, slag.length > 2 ? 0.48 : 0.66) : "") + (id ? sett(ting1, id, slag.includes("koffert") ? 81 : 50, ting1 === "dyr" ? 270 : 256, slag.includes("koffert") ? 0.48 : 0.7) : "")
      + `<g class="he-sted${mark ? " he-ting" : ""}${uviss("vogn")}"${mark}>${P("M8 256H192V330C192 334 189 337 185 337H15C11 337 8 334 8 330Z", c, kant(m, 4))}${S("M14 272H186M14 322H186", l, 5)}</g>${R(2, 252, 196, 9, "#4c4a55", 4)}${each([46, 154], (x) => C(x, 338, 17, "#3a3d45") + C(x, 338, 7, "#a9adb5"))}<g class="he-lys">${each([22, 178], (x) => C(x, 288, 17, "#ffd75e", ' opacity=".4"') + C(x, 288, 6, "#fff0a8"))}</g>${skilt(306)}`;
  }
  if (rad === "rom") {
    const [c, m, l, mark] = farge("rakett", ["#dfe4e9", "#8b959d", "#f4f6f8"]);
    return `<g class="he-lys" transform="translate(-46 116) scale(2.4)">${E(50, 100, 34, 5, "#ffd75e", ' opacity=".4"')}${P("M36 84H64L58 107H42Z", "#f59a34")}${P("M43 84H57L50 102Z", "#ffe27a")}</g><g class="he-sted${mark ? " he-ting" : ""}${uviss("rakett")}"${mark}><g transform="translate(-46 122) scale(2.4)">${MALT.rakett(c, m, l).replace(/^<path[^>]*><\/path>|^(<path[^>]*\/>){2}/, "")}</g></g>`
      + (har.planet ? sett("planet", har.planet, 154, 206, 0.62) : "") + folk(142, FLATE, 0.8) + (har.koffert ? sett("koffert", har.koffert, 100, FLATE + 6, 0.46) : "") + `<g transform="translate(${slag.includes("koffert") ? -44 : 0} 0)">${skilt(390)}</g>`;
  }
  if (rad === "kafe") {
    const [c, m, l, mark] = farge("bord", ["#e6d3ae", "#97805a", "#f4e8cc"]);
    return R(82, 232, 66, 90, "#7a5230", 10) + R(91, 242, 48, 70, "#96683f", 6) + (hvem ? folk(115, 380, 1.02) : har.genser ? sett("genser", har.genser, 115, 312, 0.72) : "")
      + `<g class="he-sted${mark ? " he-ting" : ""}${uviss("bord")}"${mark}>${P("M10 316C10 340 16 362 20 392C34 380 46 380 58 394C72 382 86 382 100 396C114 382 128 382 142 394C154 380 166 380 180 392C184 362 190 340 190 316Z", c, kant(m, 3))}${E(100, 316, 90, 21, l, kant(m, 3))}</g>` + (id ? sett(ting1, id, 58, 324, 0.72) : "")
      + `<g class="he-lys">${C(162, 292, 22, "#ffd75e", ' opacity=".4"')}</g>${R(157.500, 298, 9, 18, "#fdfaf2", 2, kant("#b9b1a0", 1.4))}<g class="he-lys">${P("M162 284C167 290 167 297 162 298C157 297 157 290 162 284Z", "#f59a34")}</g>${skilt(364)}`;
  }
  if (rad === "hage") {
    const jord = E(100, 326, 92, 15, "#5d3f2a") + each([30, 66, 100, 136, 170], (x, i) => E(x, 325 + (i % 2) * 4, 12, 4, "#7a563c")), kasse = P("M6 326C40 344 160 344 194 326V384H6Z", "#b07f4c", kant("#6f4a24", 3)) + S("M7 348H193M7 366H193M24 340V383M176 340V383", "#8a5f36", 2.4);
    return folk(100, 352, 0.94) + (!hvem && har.genser ? sett("genser", har.genser, 100, 300, 0.78) : "") + jord + (id ? sett(ting1, id, 40, 340, 0.62) + sett(ting1, id, 160, 340, 0.62) : "") + kasse + skilt(374);
  }
  if (rad === "kø") {
    const holder = har.ballong && hvem, i = ting1 && id;
    return S("M10 372V318M-2 322Q100 356 202 322", "#a3303a", 5) + C(10, 316, 6, "#e6bb4c") + (har.ballong ? sett("ballong", har.ballong, 62, 256, 0.86, -5) : "")
      + (hvem ? folk(100, 370, 0.98, { høyre: i ? "frem" : undefined, venstre: holder ? "opp" : undefined }) : har.kostyme ? sett("kostyme", har.kostyme, 104, 282, 0.72) : har.genser ? sett("genser", har.genser, 100, 322, 0.86) : "") + (i ? sett(ting1, i, 147, 308, 0.52) : "") + skilt(392);
  }
  // The cinema: a seat behind, the friend in it, and the back of the seat in front with the number on it.
  return `<g transform="translate(14 170) scale(1.72 1.86)">${setet}</g>` + (hvem ? folk(100, 404, 1, { høyre: id ? "frem" : undefined }) : har.genser ? sett("genser", har.genser, 100, 346, 0.86) : "") + (id ? sett(ting1, id, 150, 344, 0.56) : "")
    + P("M26 400V378C26 364 36 358 50 358H150C164 358 174 364 174 378V400Z", "#6e2230", kant("#4a1420", 2.5)) + `${skilt(388)}`;
}

export function scene(rad: string | null, slag: readonly string[], ruter: readonly Rute[]): Scene {
  const w = ruter.length * 200, b = BAK[bakFor(rad, slag)](w);
  return { w, h: 400, bak: b.bak, slutt: b.slutt, plasser: ruter.map((r, i) => plass(rad, r, slag, i + 1)) };
}
