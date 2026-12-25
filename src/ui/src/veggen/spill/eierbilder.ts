/**
 * The drawings in Hvem eier hva? (eier.ts): the seven friends, everything they can have, and the places they stand.
 * Plain shapes with their own colours, the same in both lights, so a black bicycle is black by lamplight too.
 *
 * A thing is drawn in a box of 100 x 100 and stands on y = 96. A friend stands with the feet in (0, 0) and is 176 high.
 * A scene (`scene`) puts them together: it is what she builds while she works, and what is left when she is done.
 */

const P = (d: string, fill: string, more = "") => `<path d="${d}" fill="${fill}"${more}/>`;
const S = (d: string, stroke: string, w: number, more = "") => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${more}/>`;
const C = (x: number, y: number, r: number, fill: string, more = "") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${more}/>`;
const E = (x: number, y: number, rx: number, ry: number, fill: string, more = "") => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"${more}/>`;
const R = (x: number, y: number, w: number, h: number, fill: string, rx = 0, more = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${rx ? ` rx="${rx}"` : ""}${more}/>`;
const rot = (deg: number, x: number, y: number, inner: string) => `<g transform="rotate(${deg} ${x} ${y})">${inner}</g>`;
const kant = (c: string, w = 2) => ` stroke="${c}" stroke-width="${w}" stroke-linejoin="round"`;
const each = <T>(xs: readonly T[], f: (x: T, i: number) => string) => xs.map(f).join("");
const DARK = "#22180f";
const eye = (x: number, y: number, r = 2.8) => C(x, y, r, DARK) + C(x + r * 0.35, y - r * 0.4, r * 0.32, "#fff");

/** What a colour is painted with: itself, its shade, and its light. */
const FARGE: Record<string, [c: string, mørk: string, lys: string]> = {
  /** Not known yet: unpainted paper. */
  ukjent: ["#e4decf", "#8f8874", "#f1ecdf"],
  rød: ["#d0342c", "#97211b", "#e8665c"], blå: ["#2f62b8", "#1e4482", "#6a95dd"], grønn: ["#3f9150", "#28663a", "#74bb80"],
  gul: ["#f3c433", "#bd8e14", "#fbe08a"], svart: ["#343843", "#15181f", "#5d6372"], hvit: ["#fcfbf7", "#aaa595", "#ffffff"],
};

// ── what they can have ──────────────────────────────────────────────
const drue = (x: number, y: number) => C(x, y, 8.6, "#6f3f94") + C(x - 2.6, y - 3, 2.2, "#b48ad2");
const druer = S("M50 26V10", "#7a5a32", 4) + P("M52 16C62 4 78 8 82 16C72 24 60 24 52 16Z", "#5f9a45") + each([[35, 32], [50, 30], [65, 32], [28, 46], [43, 46], [58, 46], [72, 46], [36, 61], [51, 61], [65, 61], [43, 75], [58, 75], [50, 88]], ([x, y]) => drue(x, y));

const kule = (c: string, m: string, l: string, pynt: string) => P("M33 50L50 97L67 50Z", "#dfa95c") + S("M40 55L56 82M49 54L60 71M60 55L44 82M51 54L40 71", "#b97f35", 2)
  + P("M26 44C22 20 36 12 50 12S78 20 74 44C74 52 66 52 64 48C62 56 54 56 52 50C49 57 41 56 39 49C36 53 26 52 26 44Z", c, kant(m, 1.5)) + P("M34 34C34 25 40 20 47 19C40 24 38 29 38 35Z", l) + pynt;
const jordbær = (x: number, y: number, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">${P("M0 12C-10 4 -10 -7 0 -6C10 -7 10 4 0 12Z", "#d1353c")}${P("M-6 -6L0 -3L6 -6L3 -9L0 -6L-3 -9Z", "#4c8f3c")}${C(-3, 1, 0.9, "#ffe08a")}${C(3, 0, 0.9, "#ffe08a")}${C(0, 5, 0.9, "#ffe08a")}</g>`;
const blåbær = (x: number, y: number) => C(x, y, 5.4, "#34406f") + C(x - 1, y - 1, 1.8, "#7d8ab8");

const skive = (topp: string) => P("M14 40C8 22 28 16 50 16S92 22 86 40C84 46 82 48 82 54V84C82 90 78 92 74 92H26C22 92 18 90 18 84V54C18 48 16 46 14 40Z", "#b8773a") + P("M20 38C16 26 32 22 50 22S84 26 80 38C78 44 76 46 76 53V81C76 85 74 86 71 86H29C26 86 24 85 24 81V53C24 46 22 44 20 38Z", "#f0dcb4") + topp;
const mynt = (x: number, y: number, c: string, m: string) => C(x, y, 17, c, kant(m, 2.5)) + C(x, y, 11.5, "none", kant(m, 1.4)) + C(x, y, 4, "#f3f0e8", kant(m, 1.6));
const knapp = (x: number, y: number, r: number, c: string, m: string) => C(x, y, r, c, kant(m, 2.5)) + C(x, y, r * 0.68, "none", kant(m, 1.4)) + each([[-1, -1], [1, -1], [-1, 1], [1, 1]], ([a, b]) => C(x + a * r * 0.24, y + b * r * 0.24, r * 0.12, DARK));
const merke = (x: number, y: number, deg: number, inner: string) => rot(deg, x + 19, y + 23, R(x, y, 38, 46, "#fffdf6", 0, ` stroke="#b9b1a0" stroke-width="3" stroke-dasharray="3 2.4"`) + R(x + 5, y + 5, 28, 36, "#bfe0ee") + inner);
const reke = (x: number, y: number, deg: number) => rot(deg, x, y, S(`M${x - 15} ${y + 7}C${x - 19} ${y - 15} ${x + 15} ${y - 19} ${x + 17} ${y + 4}`, "#ee8f77", 11) + S(`M${x - 6} ${y - 11}L${x - 3} ${y - 3}M${x + 3} ${y - 13}L${x + 3} ${y - 4}M${x + 12} ${y - 8}L${x + 8} ${y - 2}`, "#c9614c", 2) + S(`M${x + 17} ${y + 6}L${x + 22} ${y + 15}M${x + 15} ${y + 7}L${x + 13} ${y + 15}`, "#ee8f77", 4) + S(`M${x - 16} ${y + 6}C${x - 28} ${y + 4} ${x - 26} ${y - 10} ${x - 30} ${y - 14}`, "#d9745d", 1.6) + eye(x - 15, y + 3, 2));
const klo = (x: number, y: number, k: 1 | -1, c: string, m: string) => `<g transform="translate(${x} ${y}) scale(${k} 1)">${P("M-2 8C-14 2 -12 -16 -2 -18C-6 -10 -3 -7 1 -5C2 -10 6 -14 10 -13C14 -4 8 8 -2 8Z", c, kant(m, 1.8))}</g>`;

/** Everything by the kind it is of, and its id (eierspraak.ts). */
const TING: Record<string, Record<string, string>> = {
  dyr: {
    katt: S("M70 86C94 88 94 60 83 50", "#8a8f99", 8) + P("M25 96C21 68 33 50 50 50S79 68 75 96Z", "#8a8f99") + P("M29 10L31 36L52 24ZM71 10L69 36L48 24Z", "#8a8f99") + P("M32 17L34 30L42 25ZM68 17L66 30L58 25Z", "#e7a3a8") + E(50, 37, 24, 20, "#8a8f99")
      + S("M44 19L45 25M50 18V25M56 19L55 25", "#666c77", 2.5) + eye(41, 35, 3.4) + eye(59, 35, 3.4) + P("M46.5 42H53.500L50 46Z", "#e08c94") + S("M50 46C49 50 45 50 44 48M50 46C51 50 55 50 56 48", DARK, 1.6) + S("M33 42L18 39M33 46L19 49M67 42L82 39M67 46L81 49", "#666c77", 1.4) + E(50, 66, 11, 9, "#c9cdd4") + E(39, 93, 9, 5, "#f3f4f6") + E(61, 93, 9, 5, "#f3f4f6"),
    hund: S("M72 84C88 82 93 70 90 60", "#bd864c", 8) + P("M26 96C22 68 34 52 50 52S78 68 74 96Z", "#bd864c") + E(50, 80, 13, 16, "#efd9b8") + E(50, 35, 22, 21, "#bd864c") + rot(12, 27, 38, E(27, 40, 8.5, 17, "#7d5128")) + rot(-12, 73, 38, E(73, 40, 8.5, 17, "#7d5128"))
      + E(50, 45, 12.5, 9.5, "#efd9b8") + E(50, 40, 5, 3.6, DARK) + eye(42, 30, 3) + eye(58, 30, 3) + S("M50 43V48C48 51 44 50 43 48M50 48C52 51 56 50 57 48", DARK, 1.6) + P("M47 51H53V56C53 60 47 60 47 56Z", "#e07f86") + S("M36 57C44 62 56 62 64 57", "#2c8c8a", 5) + C(50, 63, 3.6, "#f3c433") + E(39, 93, 9, 5, "#efd9b8") + E(61, 93, 9, 5, "#efd9b8"),
    kanin: E(39, 20, 7, 20, "#d8bf9e") + E(61, 20, 7, 20, "#d8bf9e") + E(39, 22, 3.4, 14, "#eeb0b0") + E(61, 22, 3.4, 14, "#eeb0b0") + C(76, 84, 8, "#fff", kant("#d8bf9e", 1.5)) + E(50, 78, 26, 18, "#d8bf9e") + E(50, 48, 20, 17, "#d8bf9e") + E(50, 80, 14, 13, "#f7ecdb")
      + eye(42, 44, 3) + eye(58, 44, 3) + P("M47 50H53L50 53.500Z", "#d9828a") + S("M50 53.500V57", DARK, 1.5) + R(47, 57, 6, 6, "#fff", 1, kant("#c7b08f", 1)) + S("M38 52L26 50M38 55L27 58M62 52L74 50M62 55L73 58", "#a88f6c", 1.3) + E(37, 93, 10, 4.5, "#f7ecdb") + E(63, 93, 10, 4.5, "#f7ecdb"),
    hamster: C(27, 40, 9, "#d9964c") + C(73, 40, 9, "#d9964c") + C(27, 41, 4.5, "#f0b9ab") + C(73, 41, 4.5, "#f0b9ab") + E(50, 66, 33, 29, "#e2a65f") + E(50, 77, 22, 18, "#fdf2df") + E(33, 62, 10, 8, "#fdf2df") + E(67, 62, 10, 8, "#fdf2df") + eye(40, 53, 3.6) + eye(60, 53, 3.6)
      + E(50, 60, 3.6, 2.6, "#d9727a") + S("M50 63C49 66 46 66 45 65M50 63C51 66 54 66 55 65", DARK, 1.5) + E(41, 76, 5, 4, "#f0b9ab") + E(59, 76, 5, 4, "#f0b9ab") + E(50, 74, 4, 5, "#c9a25c") + E(38, 94, 8, 3.5, "#f0b9ab") + E(62, 94, 8, 3.5, "#f0b9ab"),
    gullfisk: E(50, 93, 22, 4, "#9fc0cf") + C(50, 56, 37, "#e4f3fa", kant("#8fb6c9", 2.5)) + P("M15 46C27 42 38 50 50 46S73 42 85 46A37 37 0 1 1 15 46Z", "#a9d8ee") + R(29, 16, 42, 7, "#cfe5ef", 3.5, kant("#8fb6c9", 2)) + P("M40 62L20 50C22 58 22 66 20 74Z", "#ef8a26") + E(53, 62, 19, 12, "#f59a34") + P("M48 51C52 42 62 44 63 51Z", "#ef8a26") + S("M58 55C55 59 55 65 58 69", "#d5701a", 2)
      + eye(65, 59, 3) + C(76, 48, 2.6, "#fff") + C(80, 40, 1.8, "#fff") + S("M34 88C30 80 36 76 32 68", "#4f9a5a", 3),
    undulat: S("M18 82H82", "#8a6135", 6) + S("M50 82V94M36 96H64", "#8a6135", 5) + P("M47 70L38 98L50 96L56 72Z", "#2f6fb0") + P("M50 12C68 12 71 32 67 52C64 68 57 78 50 79C39 77 33 62 34 42C35 24 38 12 50 12Z", "#72bb4a") + P("M50 12C64 12 69 24 67 35C58 42 42 42 34 36C35 22 39 12 50 12Z", "#f7df55") + S("M40 14C38 18 37 21 37 25M46 13C44 17 43 20 43 24", "#7a6a1e", 1.8)
      + P("M50 42C66 44 68 62 60 74C50 72 44 56 50 42Z", "#4c8f34") + S("M54 50L63 52M53 57L64 59M55 64L63 66", "#2c5a1d", 2) + eye(57, 24, 3) + P("M63 27C70 28 70 35 65 38C63 34 62 31 63 27Z", "#e0872c") + C(60, 33, 2.6, "#5d7fd0") + S("M46 78V84M55 78V84", "#c98f7d", 3.5),
    papegøye: S("M14 80H86", "#8a6135", 6) + S("M50 80V94M34 96H66", "#8a6135", 5) + P("M42 66L30 98L42 97L48 98L56 70Z", "#2f62b8") + P("M46 8C68 6 74 26 70 46C67 66 58 78 48 78C36 76 28 58 30 38C31 20 34 9 46 8Z", "#d0342c") + P("M42 34C60 38 66 58 56 74C42 74 34 54 42 34Z", "#f3c433") + P("M42 48C56 52 60 64 55 75C43 74 38 62 42 48Z", "#2f62b8")
      + E(58, 24, 11, 9.5, "#fbf4ea") + eye(57, 22, 3.2) + P("M66 14C82 14 86 30 74 42C73 34 70 31 65 31C62 26 62 18 66 14Z", "#3a3a42") + S("M44 76V83M54 77V83", "#6b6b72", 3.5),
    skilpadde: E(28, 85, 10, 10, "#98b75c") + E(62, 85, 10, 10, "#98b75c") + P("M8 78L18 70V82Z", "#98b75c") + S("M74 74C82 74 82 66 84 62", "#98b75c", 13) + E(85, 56, 12, 10.5, "#a9c76b") + eye(89, 53, 2.8) + S("M86 61C90 62 93 60 95 58", DARK, 1.6)
      + P("M12 80C10 46 30 32 46 32S82 46 80 80Z", "#6f8a3a", kant("#4d6424", 2)) + P("M46 40L60 49L56 64H36L32 49Z", "#94ad55") + S("M46 40V33M60 49L70 45M56 64L62 79M36 64L30 79M32 49L21 47", "#4d6424", 2.5) + R(9, 77, 74, 7, "#d9cf96", 3.5),
  },
  instrument: {
    gitar: rot(24, 50, 56, R(46, 8, 8, 48, "#5d3a1d") + R(42.5, -2, 15, 15, "#7b4f29", 3) + P("M50 98C28 98 23 80 33 69C38 63 37 59 35 55C30 44 38 38 50 38S70 44 65 55C63 59 62 63 67 69C77 80 72 98 50 98Z", "#dd9743", kant("#a5641f", 2.5)) + C(50, 60, 8, "#4a2c12", kant("#f0c98a", 2)) + R(40, 80, 20, 5, "#4a2c12", 2) + S("M47.5 4V81M50 4V81M52.5 4V81", "#f7ead2", 0.9)),
    fløyte: rot(38, 50, 50, P("M43 2H57L58 22H42Z", "#c99a55") + R(43, 20, 14, 62, "#e6c68c", 2) + R(41, 18, 18, 5, "#f7ecd6", 2) + R(41, 72, 18, 5, "#f7ecd6", 2) + P("M43 80H57L60 98H40Z", "#c99a55") + R(46.5, 9, 7, 5, DARK, 1) + each([30, 39, 48, 57, 66], (y) => C(50, y, 2.8, "#5d3a1d"))),
    trommer: P("M14 48V78C14 100 86 100 86 78V48Z", "#2f8fa3", kant("#1f6472", 2)) + S("M20 56L31 90L42 60L52 94L62 60L72 90L81 56", "#f3e9d2", 2.5) + E(50, 48, 36, 13, "#f8f3e6", kant("#c9a24a", 5)) + S("M22 10L50 46M80 6L58 47", "#c98f4a", 5) + C(50, 46, 4.5, "#e6b97c") + C(58, 47, 4.5, "#e6b97c"),
    fiolin: S("M84 8L66 94", "#7a4a24", 3) + S("M88 10L71 93", "#f7f1e2", 1.6) + rot(-10, 42, 56, P("M42 97C24 97 21 82 29 73C34 67 33 63 29 59C22 50 28 40 42 40S62 50 55 59C51 63 50 67 55 73C63 82 60 97 42 97Z", "#b45f2a", kant("#7c3c16", 2.5)) + P("M38.5 14H45.500L47 74H37Z", "#2b2320") + S("M42 14C34 10 38 2 44 4", "#7c3c16", 5) + S("M32 64C30 68 34 71 32 75M52 64C54 68 50 71 52 75", "#3b1d0c", 1.8) + R(35, 76, 14, 4, "#e6c68c", 1) + S("M40 12V80M44 12V80", "#f7ead2", 0.8)),
    trompet: S("M8 50H66", "#dfa827", 6) + P("M62 45C74 45 82 38 90 26V74C82 62 74 55 62 55Z", "#eec04a", kant("#b07f12", 2)) + E(90, 50, 5, 24, "#b07f12") + S("M24 50C14 50 14 72 26 72H54C66 72 66 50 56 50", "#dfa827", 5.5) + each([32, 42, 52], (x) => R(x - 3.5, 40, 7, 36, "#eec04a", 2, kant("#b07f12", 1.6)) + R(x - 1.5, 31, 3, 10, "#b9c2c9") + E(x, 31, 4, 2.4, "#e8edf0")) + P("M3 45L10 48V52L3 55Z", "#b9c2c9"),
    piano: R(10, 14, 80, 78, "#6d4427", 4) + R(6, 10, 88, 8, "#83542f", 3) + R(20, 26, 60, 20, "#56341c", 2) + R(4, 54, 92, 16, "#83542f", 3) + R(9, 56, 82, 11, "#fdfaf2") + each([0, 1, 2, 3, 4, 5, 6], (i) => R(18.7 + i * 10.250, 56, 1.4, 11, "#a99f8d")) + each([0, 1, 3, 4, 5], (i) => R(16.5 + i * 10.250, 56, 5.5, 6.5, DARK)) + R(10, 88, 10, 9, "#56341c") + R(80, 88, 10, 9, "#56341c") + R(44, 86, 4, 6, "#d9ab3f") + R(52, 86, 4, 6, "#d9ab3f"),
  },
  is: {
    jordbær: kule("#f3a0ae", "#cf6f80", "#fbd3da", C(43, 38, 1.6, "#d1353c") + C(58, 34, 1.6, "#d1353c") + C(64, 42, 1.6, "#d1353c") + C(50, 42, 1.6, "#d1353c") + jordbær(54, 10, 1.05)),
    sjokolade: kule("#7a4a2b", "#52301a", "#a87a56", rot(24, 62, 8, R(58, -4, 8, 24, "#52301a", 2) + R(60, -2, 2, 20, "#8d5f3d")) + each([[40, 30], [50, 40], [60, 32], [66, 42]], ([x, y]) => rot(x * 7, x, y, R(x - 3, y - 1, 6, 2, "#f3dcb8", 1)))),
    vanilje: kule("#fbefc6", "#d2b777", "#ffffff", each([[42, 34], [54, 30], [61, 40], [48, 43], [66, 33]], ([x, y]) => C(x, y, 1, "#6b4a22")) + each([0, 72, 144, 216, 288], (a) => rot(a, 56, 11, E(56, 5, 3.4, 5.5, "#fffdf2", kant("#d2b777", 1.2)))) + C(56, 11, 2.8, "#f3c433")),
    pistasj: kule("#b5cf8a", "#7f9d51", "#dbe9c1", each([[40, 32, 20], [54, 28, 80], [62, 38, 140], [48, 42, 50]], ([x, y, a]) => rot(a, x, y, E(x, y, 4, 2.3, "#6c8b3a"))) + E(56, 11, 8, 5.5, "#d9bf8f", kant("#a5854c", 1.5)) + E(58, 10, 5, 3, "#7f9d51")),
    sitron: kule("#f9ea7c", "#cdb42d", "#fffbd3", C(58, 10, 11, "#f3d42c") + C(58, 10, 8.5, "#fdf6bf") + S("M58 2V18M50 10H66M52.5 4.500L63.5 15.500M63.5 4.500L52.5 15.5", "#f3d42c", 1.6)),
    blåbær: kule("#8f7cc0", "#5f4c93", "#c3b6e2", each([[42, 32], [55, 30], [63, 40], [49, 42]], ([x, y]) => C(x, y, 1.8, "#3b2f6b")) + blåbær(48, 10) + blåbær(58, 7) + blåbær(66, 13)),
  },
  idrett: {
    fotball: C(50, 57, 38, "#fcfbf7", kant("#8f8a7e", 2.5)) + P("M50 42L64 52L59 69H41L36 52Z", "#2b2f38") + S("M50 42V26M64 52L80 46M59 69L69 84M41 69L31 84M36 52L20 46", "#2b2f38", 3) + P("M50 19L60 25L57 30H43L40 25ZM87 50L80 46L76 35L82 38ZM13 50L20 46L24 35L18 38ZM74 87L69 84L62 92ZM26 87L31 84L38 92Z", "#2b2f38"),
    svømming: S("M4 40C22 24 30 26 34 36M96 40C78 24 70 26 66 36", "#2b2f38", 6) + P("M18 42C18 32 44 30 46 40C48 54 42 60 32 60S17 54 18 42Z", "#5cc2d8", kant("#1f7f98", 4)) + P("M82 42C82 32 56 30 54 40C52 54 58 60 68 60S83 54 82 42Z", "#5cc2d8", kant("#1f7f98", 4)) + S("M46 42C48 39 52 39 54 42", "#1f7f98", 4) + S("M25 42L33 37M61 42L69 37", "#fff", 3.5) + S("M8 78C18 70 26 70 36 78S54 86 64 78S82 70 92 78", "#3f8fd0", 6) + S("M8 92C18 84 26 84 36 92S54 100 64 92S82 84 92 92", "#7db9e6", 5),
    turn: S("M6 8H94", "#8a6135", 7) + S("M28 10V48M72 10V48", "#e7dcc6", 7) + S("M28 10V48M72 10V48", "#b9a98a", 2) + C(28, 68, 18, "none", kant("#d3924a", 8)) + C(72, 68, 18, "none", kant("#d3924a", 8)) + S("M17 62C19 57 23 54 28 54M61 62C63 57 67 54 72 54", "#f0c78d", 2.5),
    klatring: R(12, 6, 76, 90, "#cdb898", 8, kant("#a08a66", 2)) + S("M12 38L88 26M34 6L40 96", "#b7a07c", 2) + P("M24 20C30 14 38 18 36 25S24 32 22 27Z", "#d0342c") + P("M58 16C68 12 74 20 68 26S54 26 58 16Z", "#2f62b8") + P("M20 52C24 44 36 48 32 57S18 60 20 52Z", "#f3c433") + P("M60 44C68 38 78 46 72 53S56 54 60 44Z", "#3f9150") + P("M44 66C50 60 60 64 56 72S40 74 44 66Z", "#8a5bb0") + P("M22 80C28 74 36 78 33 86S18 88 22 80Z", "#e07f2c") + P("M66 74C74 70 80 76 76 83S62 84 66 74Z", "#d0342c") + each([[30, 22], [65, 20], [26, 53], [67, 48], [50, 68], [28, 82], [71, 78]], ([x, y]) => C(x, y, 1.8, "#f7f1e4")),
    dans: S("M34 62C20 44 40 34 30 10M42 62C52 44 34 30 44 8", "#f0a9b8", 4) + S("M60 56C48 40 66 28 56 6M70 56C80 40 62 26 72 6", "#e78fa3", 4) + P("M24 62C34 58 44 60 47 66C49 80 42 97 33 97S20 80 24 62Z", "#f4b6c3", kant("#cf7489", 2)) + P("M28 66C34 63 41 64 43 68C44 76 38 80 34 80S27 74 28 66Z", "#cf7489") + P("M54 58C62 54 73 55 77 62C80 78 74 95 66 95S51 78 54 58Z", "#f4b6c3", kant("#cf7489", 2)) + P("M58 62C63 59 70 60 73 64C74 72 69 77 65 77S57 70 58 62Z", "#cf7489"),
    tennis: rot(-32, 44, 48, E(44, 34, 24, 30, "#f7f3e6", kant("#c94f3d", 6)) + S("M32 12V56M40 6V62M48 6V62M56 12V56M22 24H66M21 34H67M23 44H65", "#b9b1a0", 1.3) + P("M36 62L42 74H46L52 62Z", "#c94f3d") + R(40, 72, 8, 32, "#33363f", 3)) + C(78, 80, 14, "#d3e04a", kant("#9aa626", 2)) + S("M67 73C74 76 76 84 73 92M89 72C83 76 82 82 86 90", "#fbfdea", 2.4),
  },
  skive: {
    brunost: skive(P("M26 40L62 30L70 58L34 68Z", "#a9682e", kant("#7f4a1a", 1.6)) + P("M38 54L72 46L78 72L44 82Z", "#b97a3c", kant("#7f4a1a", 1.6)) + S("M44 59L70 53", "#d9a468", 2)),
    gulost: skive(P("M24 38L60 28L69 58L33 68Z", "#f4cf55", kant("#c99a1f", 1.6)) + P("M38 54L73 45L78 73L43 82Z", "#fadf7d", kant("#c99a1f", 1.6)) + C(36, 46, 4, "#dcae2c") + C(52, 38, 3, "#dcae2c") + C(52, 62, 4.5, "#dcae2c") + C(66, 58, 3, "#dcae2c") + C(64, 71, 3.5, "#dcae2c")),
    syltetøy: skive(P("M30 38C38 26 66 26 72 38C78 48 70 54 72 62C76 78 62 82 50 80S24 80 27 64C29 54 24 48 30 38Z", "#b3202f") + C(42, 46, 5, "#7e101d") + C(60, 42, 4, "#7e101d") + C(56, 64, 5.5, "#7e101d") + C(38, 66, 4, "#7e101d") + S("M36 38C42 33 50 32 56 33", "#e8707b", 3)),
    kaviar: skive(P("M29 36H71V78H29Z", "#fbf6e6") + S("M34 42L66 40L34 52L66 51L34 62L66 62L36 73H64", "#ee8558", 6) + S("M34 41L66 39M36 51L64 50M36 61L64 61", "#f9b797", 1.8)),
    egg: skive(each([[39, 42], [62, 48], [44, 68]], ([x, y]) => C(x, y, 13.5, "#fffef9", kant("#d9cfb4", 1.6)) + C(x, y, 7, "#f5b72e") + C(x - 2, y - 2, 2, "#fbd77d")) + C(64, 70, 1.4, "#3f7f3a") + C(68, 66, 1.4, "#3f7f3a") + C(60, 74, 1.4, "#3f7f3a")),
    leverpostei: skive(P("M29 38C40 28 64 28 72 38C76 50 70 60 73 72C64 84 38 84 28 74C31 60 24 50 29 38Z", "#b88a6c") + S("M34 44C44 38 56 40 64 38M34 72C44 76 56 74 64 76", "#d5ae92", 2.5) + each([[42, 54], [60, 62]], ([x, y]) => C(x, y, 11, "#dcefc0", kant("#4f8f3f", 3)) + each([0, 72, 144, 216, 288], (a) => rot(a, x, y, E(x, y - 5, 1.2, 2.2, "#a7c77e"))))),
  },
  frukt: {
    eple: P("M50 34C40 22 14 28 16 56C18 82 36 98 50 92C64 98 82 82 84 56C86 28 60 22 50 34Z", "#c8372d") + P("M26 50C26 40 32 36 38 36C32 42 31 48 31 56Z", "#e8837a") + S("M50 34C49 24 52 16 57 10", "#6b4322", 4) + P("M55 20C62 8 76 8 82 14C76 24 64 26 55 20Z", "#5f9a45"),
    banan: P("M22 12C28 8 32 12 30 18C32 46 52 68 84 70C92 72 92 80 84 82C48 92 12 60 20 18Z", "#f6cf3c", kant("#c1951a", 2)) + S("M26 22C28 52 52 76 82 76", "#c1951a", 2) + P("M21 13C27 8 32 12 30 18L21 20Z", "#7a5a22") + P("M84 70C91 72 91 80 84 82Z", "#7a5a22"),
    pære: P("M50 20C62 20 62 34 64 44C68 54 80 60 78 76C76 92 62 97 50 97S24 92 22 76C20 60 32 54 36 44C38 34 38 20 50 20Z", "#b9c94c") + P("M32 74C31 66 36 60 40 56C38 64 37 70 38 78Z", "#e2eaa0") + S("M50 21C50 14 52 9 55 5", "#6b4322", 4) + P("M52 15C60 4 72 6 77 12C70 20 60 21 52 15Z", "#5f9a45") + C(58, 80, 1.4, "#8a9a2c") + C(64, 72, 1.4, "#8a9a2c") + C(52, 88, 1.4, "#8a9a2c"),
    druer,
    kiwi: E(36, 48, 27, 23, "#84613a") + S("M20 40C24 34 30 31 36 30", "#ab8659", 3) + E(60, 68, 31, 28, "#6f5030") + E(60, 67, 27.5, 24.5, "#8dbf45") + E(60, 67, 9, 7.5, "#eef4cf") + each([0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330], (a) => { const t = (a * Math.PI) / 180, x = 60 + Math.cos(t) * 14, y = 67 + Math.sin(t) * 12; return rot(a, Math.round(x), Math.round(y), E(Math.round(x), Math.round(y), 2.8, 1.5, DARK)); }),
    appelsin: C(44, 52, 32, "#ee8a22") + P("M22 46C23 34 32 28 40 28C32 34 29 40 28 50Z", "#f9b766") + C(46, 23, 2.6, "#6b8f35") + P("M47 22C54 10 68 12 72 18C66 26 54 28 47 22Z", "#5f9a45") + P("M52 72A24 24 0 0 0 98 72Z", "#ee8a22") + P("M56 74A19.5 19.5 0 0 0 94 74Z", "#fbc777") + S("M75 74V92M75 74L62 86M75 74L88 86", "#fdf0d8", 2.2),
  },
  samling: {
    steiner: P("M8 92C4 76 18 62 34 64S54 82 50 92C40 98 18 98 8 92Z", "#8d949c") + P("M18 76C22 70 30 68 36 70C30 73 24 77 21 83Z", "#b9bfc5") + P("M44 92C40 74 56 60 74 64S96 84 92 92C80 98 56 98 44 92Z", "#a98f78") + S("M52 86C62 76 76 74 88 80", "#cdb8a2", 3) + P("M30 64C28 46 44 34 58 40S74 58 68 66C56 70 40 70 30 64Z", "#6f7780") + C(44, 52, 2.5, "#d5dade") + C(56, 56, 2, "#d5dade") + C(52, 46, 1.6, "#d5dade"),
    skjell: P("M36 90C10 74 4 40 20 28C32 20 52 24 58 40C64 58 52 80 44 90Z", "#f2b9a4", kant("#cf866d", 2)) + S("M40 86C24 66 18 48 20 32M41 86C34 64 32 44 34 26M42 86C44 66 48 48 48 32M43 86C52 70 58 56 57 42", "#cf866d", 2) + P("M30 88H54L50 96H34Z", "#e09a82") + P("M62 92C56 76 66 60 80 62S98 80 90 92C82 98 68 98 62 92Z", "#f0dfbf", kant("#b99b6a", 2)) + S("M88 84C86 72 72 70 71 80S82 90 82 81S76 78 77 82", "#b99b6a", 2.5),
    kongler: rot(-14, 34, 56, E(34, 58, 21, 34, "#7b5230") + each([[34, 30], [25, 40], [43, 40], [34, 48], [21, 54], [47, 54], [34, 64], [23, 72], [45, 72], [34, 82]], ([x, y]) => P(`M${x - 9} ${y - 5}C${x - 8} ${y + 7} ${x + 8} ${y + 7} ${x + 9} ${y - 5}Z`, "#a87647", kant("#5d3a1d", 1.6)))) + rot(16, 72, 74, E(72, 76, 15, 21, "#7b5230") + each([[72, 60], [65, 68], [79, 68], [72, 75], [64, 82], [80, 82], [72, 90]], ([x, y]) => P(`M${x - 7} ${y - 4}C${x - 6} ${y + 5} ${x + 6} ${y + 5} ${x + 7} ${y - 4}Z`, "#a87647", kant("#5d3a1d", 1.4)))),
    frimerker: merke(8, 14, -12, P("M13 51L22 32L30 44L35 38L41 51V55H13Z", "#5d8a6a") + C(34, 27, 4.5, "#f3c433")) + merke(48, 42, 9, P("M56 72H78L74 80H60Z", "#c8372d") + S("M67 72V54", "#6b4322", 2) + P("M69 55L78 68H69Z", "#fffdf6") + S("M54 83C60 80 66 86 72 83S78 82 80 83", "#3f7fb8", 2)),
    mynter: mynt(34, 34, "#e6bb4c", "#a87d18") + mynt(66, 48, "#cfd5da", "#8b959d") + mynt(38, 74, "#cfd5da", "#8b959d") + mynt(74, 80, "#e6bb4c", "#a87d18"),
    knapper: knapp(32, 34, 21, "#d8574b", "#9a332a") + knapp(70, 46, 17, "#f0c247", "#b0851a") + knapp(36, 76, 17, "#4f8fc0", "#2d5f88") + knapp(72, 80, 14, "#67a86b", "#3e7743"),
  },
  godbit: {
    popkorn: each([[30, 32], [44, 24], [58, 26], [70, 34], [36, 40], [52, 38], [64, 42]], ([x, y]) => C(x, y, 9.5, "#fdf3d2", kant("#d9c284", 1.4)) + C(x + 4, y - 4, 5, "#fffaf0") + C(x - 3, y + 2, 2, "#e8b84a")) + P("M20 42H80L73 96H27Z", "#fcfbf7", kant("#a53028", 2)) + P("M20 42H32L36 96H27ZM44 42H56L54 96H46ZM68 42H80L73 96H64Z", "#d0342c"),
    lakris: S("M18 92L30 30M34 95L44 26", "#2b2a30", 9) + S("M16 84L22 80M19 72L25 68M21 60L27 56M23 48L29 44M33 86L39 82M35 74L41 70M37 62L43 58M39 50L45 46M41 38L47 34", "#63606c", 2.4) + C(70, 62, 24, "#2b2a30") + S("M70 62C70 56 78 56 78 63S66 72 62 63S70 46 82 54S88 78 72 80", "#63606c", 3) + C(70, 62, 3.5, "#e0609a"),
    nøtter: P("M10 60H90C90 84 74 96 50 96S10 84 10 60Z", "#3f827a") + E(50, 60, 40, 10, "#2c5f59") + each([[28, 52], [46, 46], [66, 50], [38, 58], [58, 58], [74, 58]], ([x, y]) => E(x, y, 10, 9, "#b87a40") + P(`M${x - 8} ${y - 3}C${x - 5} ${y - 12} ${x + 5} ${y - 12} ${x + 8} ${y - 3}Z`, "#e4c391")) + S("M18 72C24 84 36 90 48 90", "#6fb0a6", 3),
    druer,
    kjeks: C(50, 54, 40, "#d79a52", kant("#a96f2c", 3)) + each([[34, 40], [56, 34], [70, 52], [48, 56], [32, 66], [60, 74]], ([x, y]) => E(x, y, 6, 5, "#5b3318") + C(x - 1.5, y - 1.5, 1.4, "#8d5a36")) + each([[44, 26], [22, 52], [48, 84], [76, 68], [64, 44]], ([x, y]) => C(x, y, 1.6, "#a96f2c")),
    boller: E(66, 62, 28, 20, "#b06f2c") + P("M38 62C38 44 52 38 66 38S94 44 94 62Z", "#cd8b3f") + E(36, 78, 32, 18, "#b97633") + P("M4 78C4 54 18 46 36 46S68 54 68 78Z", "#dd9f52") + P("M14 66C17 56 25 52 33 51C26 56 21 62 20 70Z", "#f4c98d") + each([[32, 62], [46, 58], [54, 70], [24, 76], [42, 74], [76, 50], [84, 58]], ([x, y]) => E(x, y, 3, 2.4, "#4b2a1b")),
  },
  fangst: {
    torsk: P("M70 54L95 34C91 48 91 62 95 76Z", "#7f8a4d") + P("M6 58C14 34 52 28 76 50C80 54 80 58 76 62C54 82 16 80 6 58Z", "#9aa45c") + P("M8 62C22 78 54 80 74 62C54 68 26 68 8 62Z", "#eef0da") + P("M28 38L38 22L44 35ZM46 35L56 24L60 39ZM62 41L70 32L73 47Z", "#7f8a4d") + each([[30, 46], [40, 44], [48, 50], [58, 48], [36, 54], [64, 54]], ([x, y]) => C(x, y, 2.4, "#6a743a")) + eye(18, 52, 3.4) + S("M10 64C14 66 18 66 20 64M14 67L12 77", "#6a743a", 2.4),
    makrell: P("M74 52L96 32L88 54L96 76Z", "#2d5f73") + P("M4 56C20 34 56 34 80 54C56 76 20 76 4 56Z", "#3f8f9c") + P("M4 56C24 60 56 60 80 54C56 76 20 76 4 56Z", "#eef3ef") + S("M26 41C24 46 29 50 26 56M35 38C33 44 38 50 35 57M44 38C42 44 47 50 44 57M53 40C51 45 56 50 53 57M62 44C60 48 65 52 62 56", "#173a47", 3.4) + P("M38 37L46 26L52 38ZM44 72L50 80L56 70Z", "#2d5f73") + eye(14, 54, 3),
    sild: each([[0, -16], [6, 16]], ([dx, dy]) => `<g transform="translate(${dx} ${dy})">${P("M72 56L92 44L86 57L92 70Z", "#6d8296") + P("M6 58C22 44 54 44 76 57C54 70 22 70 6 58Z", "#c9d5de") + P("M6 58C22 44 54 44 76 57C54 52 24 52 6 58Z", "#7c94aa") + P("M38 48L45 40L50 48Z", "#6d8296") + S("M24 58H66", "#e9eff3", 2) + eye(15, 56, 2.4)}</g>`),
    krabbe: S("M26 66L8 62L4 74M28 74L12 76L9 88M34 80L22 86L20 95M74 66L92 62L96 74M72 74L88 76L91 88M66 80L78 86L80 95", "#a8501f", 5) + S("M30 56L20 42M70 56L80 42", "#c8662a", 7) + klo(19, 34, 1, "#d9752f", "#a8501f") + klo(81, 34, -1, "#d9752f", "#a8501f") + E(50, 66, 30, 22, "#d9752f", kant("#a8501f", 2)) + S("M42 48V40M58 48V40", "#a8501f", 3) + eye(42, 38, 4) + eye(58, 38, 4) + S("M42 70C46 74 54 74 58 70", "#7c3512", 2.4) + C(34, 60, 2, "#f3b98d") + C(66, 60, 2, "#f3b98d") + C(50, 56, 2, "#f3b98d"),
    reker: reke(38, 30, 0) + reke(66, 56, 14) + reke(36, 80, -8),
    hummer: S("M34 48L16 44M34 56L14 60M35 64L18 74M66 48L84 44M66 56L86 60M65 64L82 74", "#7c1f1a", 4) + S("M40 34L30 24M60 34L70 24", "#b3342a", 7) + klo(27, 18, 1, "#c43f33", "#7c1f1a") + klo(73, 18, -1, "#c43f33", "#7c1f1a") + S("M46 28C42 14 46 6 40 0M54 28C58 14 54 6 60 0", "#b3342a", 1.8) + P("M38 32C40 24 60 24 62 32L64 58H36Z", "#c43f33", kant("#7c1f1a", 2)) + each([60, 68, 76], (y, i) => R(37 + i * 1.5, y, 26 - i * 3, 9, "#c43f33", 3, kant("#7c1f1a", 1.8))) + P("M42 84L30 97H70L58 84Z", "#b3342a", kant("#7c1f1a", 1.8)) + eye(45, 33, 2.6) + eye(55, 33, 2.6),
  },
};

// ── what comes in six colours ───────────────────────────────────────
type Malt = (c: string, m: string, l: string) => string;
const MALT: Record<string, Malt> = {
  sykkel: (c, m) => each([24, 76], (x) => C(x, 74, 20, "none", kant("#3a3d45", 4)) + C(x, 74, 16.5, "none", kant("#a9adb5", 1)) + each([0, 45, 90, 135], (a) => rot(a, x, 74, S(`M${x} 58V90`, "#a9adb5", 0.9)))) + S("M24 74L38 42H66L48 74ZM38 42L48 74M66 42L76 74", m, 8) + S("M24 74L38 42H66L48 74ZM38 42L48 74M66 42L76 74", c, 5) + S("M38 42L35 32M66 42L63 24H74C80 24 80 32 75 32", "#3a3d45", 4) + R(25, 27, 20, 6, "#3a3d45", 3) + C(48, 74, 5, "#3a3d45"),
  lue: (c, m, l) => C(50, 14, 11, l, kant(m, 1.6)) + P("M16 70C14 36 30 20 50 20S86 36 84 70Z", c, kant(m, 2)) + S("M34 30C28 40 26 52 26 62M50 24V62M66 30C72 40 74 52 74 62", m, 2, ' opacity=".55"') + R(10, 64, 80, 22, l, 9, kant(m, 2)) + S("M24 68V82M37 68V82M50 68V82M63 68V82M76 68V82", m, 2, ' opacity=".55"'),
  ballong: (c, m, l) => S("M50 74C44 82 56 88 50 98", "#8b8478", 2) + P("M50 6C72 6 80 24 78 40C76 58 60 70 50 70S24 58 22 40C20 24 28 6 50 6Z", c, kant(m, 2)) + P("M44 76L50 69L56 76Z", m) + P("M32 34C32 22 38 15 46 14C38 20 36 27 37 36Z", l),
  paraply: (c, m, l) => S("M50 46V86C50 98 34 98 34 87", "#7a5230", 5) + S("M50 14V6", "#7a5230", 4) + P("M6 52C8 26 28 12 50 12S92 26 94 52C88 44 78 44 72 52C66 44 56 44 50 52C44 44 34 44 28 52C22 44 12 44 6 52Z", c, kant(m, 2)) + P("M50 12C38 20 30 34 28 52C34 44 44 44 50 52C56 44 66 44 72 52C70 34 62 20 50 12Z", l, ' opacity=".55"') + S("M50 12C38 20 30 34 28 51M50 12C62 20 70 34 72 51M50 12V51", m, 1.6, ' opacity=".6"'),
  sekk: (c, m, l) => S("M38 20C38 6 62 6 62 20", m, 5) + P("M20 90V42C20 24 34 16 50 16S80 24 80 42V90C80 94 77 96 73 96H27C23 96 20 94 20 90Z", c, kant(m, 2)) + P("M24 46C24 30 36 22 50 22S76 30 76 46V52H24Z", l, ' opacity=".6"') + S("M24 52H76", m, 2.5) + R(28, 62, 44, 28, c, 5, kant(m, 2)) + S("M28 72H72", m, 2.5) + R(46, 68, 8, 9, "#e9d8ad", 2, kant(m, 1.2)) + R(45, 46, 10, 12, "#e9d8ad", 2, kant(m, 1.2)) + S("M14 88V56M86 88V56", m, 7),
  genser: (c, m, l) => P("M34 16C27 17 19 21 16 28L4 78L18 83L27 52V95H73V52L82 83L96 78L84 28C81 21 73 17 66 16C60 23 40 23 34 16Z", c, kant(m, 2.5)) + S("M34 16C40 23 60 23 66 16", l, 5) + S("M29 90H71M7 73L20 77M93 73L80 77", l, 5, ' opacity=".8"') + S("M27 53V38M73 53V38", m, 2),
  hus: (c, m, l) => P("M12 46H88V96H12Z", c, kant(m, 2)) + S("M14 58H86M14 70H86M14 82H86", m, 1.4, ' opacity=".35"') + R(66, 14, 11, 22, "#8a5a44") + P("M4 48L50 8L96 48L90 54L50 20L10 54Z", "#4c4a55") + R(42, 64, 17, 32, "#f4ead4", 2, kant(m, 2)) + C(55, 81, 1.8, "#7a5230") + R(20, 60, 15, 16, "#fff3c4", 1, kant(l === "#ffffff" ? m : "#fdfaf2", 3)) + R(66, 60, 15, 16, "#fff3c4", 1, kant(l === "#ffffff" ? m : "#fdfaf2", 3)),
  telt: (c, m, l) => S("M44 10L54 2M56 10L46 2", "#7a5230", 3) + P("M50 8L96 94H4Z", c, kant(m, 2.5)) + P("M50 8L96 94H74Z", m, ' opacity=".35"') + P("M50 34L70 94H30Z", "#3b2f2a") + P("M50 34L30 94H22C36 78 46 58 50 34Z", l) + P("M50 34L70 94H78C64 78 54 58 50 34Z", l) + S("M4 94L0 97M96 94L100 97", "#7a5230", 3),
  båt: (c, m, l) => S("M48 66V8", "#7a5230", 4) + P("M52 12C70 24 78 42 80 58H52Z", "#fdfaf2", kant("#b9b1a0", 2)) + P("M44 20C34 32 26 46 22 58H44Z", "#fdfaf2", kant("#b9b1a0", 2)) + P("M50 8L64 12L50 17Z", c, kant(m, 1.2)) + P("M6 64H94C92 82 82 92 70 92H28C16 92 8 82 6 64Z", c, kant(m, 2.5)) + S("M9 71H91", l, 3) + S("M2 94C12 88 20 88 30 94S48 100 58 94S78 88 88 94", "#5fa3d6", 4),
};
/** The seat in the cinema, for the picture of a place. */
const setet = P("M18 40C18 18 30 12 50 12S82 18 82 40V72H18Z", "#a3303a") + R(12, 60, 76, 22, "#c0434c", 8) + R(6, 50, 12, 40, "#7c222b", 5) + R(82, 50, 12, 40, "#7c222b", 5) + S("M30 22C36 18 44 17 50 17", "#d97780", 3);

/** The inside of a thing's drawing, in its box of 100 x 100. */
export const ting = (slag: string, id: string): string => (MALT[slag] ? MALT[slag](...FARGE[id]) : TING[slag][id]);
/** A thing as a picture of its own. */
export const bilde = (slag: string, id: string): string => `<svg viewBox="-2 -2 104 104" aria-hidden="true">${ting(slag, id)}</svg>`;

// ── the friends ─────────────────────────────────────────────────────
interface Venn { hud: string; hår: string; klær: string; bukse: string; /** Behind the head, and over it. Both leave the face free. */ bak: string; foran: string; ekstra?: string; /** What still shows when there is a hat on. */ lue: string }
const HODE = -142;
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
};
/** Head and hair. The face is the same calm one for all; what tells them apart is hair, skin, glasses and freckles. */
function hode(v: Venn, lue?: string): string {
  const pynt = lue ? (v.ekstra?.includes("cx") || v.ekstra?.includes("circle") ? v.ekstra : "") : (v.ekstra ?? "");
  return C(-28, -139, 5.5, v.hud) + C(28, -139, 5.5, v.hud) + C(0, HODE, 28, v.hud) + eye(-11, -140, 3.2) + eye(11, -140, 3.2) + S("M-8 -127C-4 -122 4 -122 8 -127", "#7c3b2e", 2.4) + C(-18, -130, 4.5, "#e8857a", ' opacity=".35"') + C(18, -130, 4.5, "#e8857a", ' opacity=".35"')
    + (lue ? v.lue + `<g transform="translate(-37 -200) scale(.74 .62)">${MALT.lue(...FARGE[lue])}</g>` : v.foran) + pynt;
}
const lys = (hex: string, k: number) => `color-mix(in oklab, ${hex}, ${k > 0 ? "#fff" : "#000"} ${Math.abs(k)}%)`;
export interface Plagg { genser?: string; lue?: string; /** Which arm is lifted to hold something. */ høyre?: "opp" | "frem"; venstre?: "opp" | "frem" }
/** One friend, standing in (0, 0). */
export function venn(navn: string, p: Plagg = {}): string {
  const v = VENNER[navn], [klær, mørk] = p.genser ? FARGE[p.genser] : [v.klær, ""], kantfarge = mørk || lys(v.klær, -28), arm = (k: 1 | -1, how?: "opp" | "frem") => {
    const [x, y] = how === "opp" ? [38, -118] : how === "frem" ? [42, -80] : [35, -62], [bx, by] = how === "opp" ? [42, -92] : how === "frem" ? [32, -78] : [34, -84];
    return S(`M${k * 21} -102Q${k * bx} ${by} ${k * x} ${y}`, kantfarge, 15) + S(`M${k * 21} -102Q${k * bx} ${by} ${k * x} ${y}`, klær, 12) + C(k * x, y, 7, v.hud);
  };
  return v.bak + S("M-11 -50V-8M11 -50V-8", v.bukse, 16) + P("M-24 0C-24 -10 -4 -12 -3 -2V0ZM24 0C24 -10 4 -12 3 -2V0Z", "#3a3d45") + arm(-1, p.venstre) + arm(1, p.høyre)
    + P("M-22 -112C-12 -118 12 -118 22 -112C26 -92 28 -66 27 -48C12 -42 -12 -42 -27 -48C-28 -66 -26 -92 -22 -112Z", klær, kant(kantfarge, 1.8) + (p.genser === "ukjent" ? ` stroke-dasharray="5 4"` : "")) + S("M-26 -54C-12 -48 12 -48 26 -54", kantfarge, 2, ' opacity=".5"') + P("M-9 -115C-6 -108 6 -108 9 -115Z", v.hud) + hode(v, p.lue);
}
/** The head alone, for the table. */
export const portrett = (navn: string): string => `<svg viewBox="-40 -184 80 80" aria-hidden="true">${P("M-27 -100C-26 -112 -12 -118 0 -118S26 -112 27 -100Z", VENNER[navn].klær)}${VENNER[navn].bak}${hode(VENNER[navn])}</svg>`;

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
  kino: (w) => ({
    bak: R(0, 0, w, 400, "#4a2230") + each(Array.from({ length: Math.ceil(w / 50) }, (_, i) => i), (i) => R(i * 50, 0, 25, 400, "#56293a")) + R(0, 330, w, 70, "#35182a") + each([0.12, 0.38, 0.62, 0.88], (k) => P(`M${w * k - 13} 104H${w * k + 13}L${w * k + 8} 126H${w * k - 8}Z`, "#e6bb4c") + E(w * k, 98, 26, 20, "#ffe9b0", ' opacity=".28"')),
    slutt: R(0, 0, w, 400, "#2b1626") + P(`M${w * 0.5 - 12} 0H${w * 0.5 + 12}L${w} 400H0Z`, "#fff2c9", ' opacity=".2"') + P(`M${w * 0.5 - 6} 0H${w * 0.5 + 6}L${w * 0.8} 400H${w * 0.2}Z`, "#fff2c9", ' opacity=".18"') + stjerner(w, 40, 40, 240),
  }),
};
const bakFor = (rad: string | null, slag: readonly string[]) => rad ?? (slag.includes("paraply") ? "regn" : slag.includes("lue") ? "snø" : slag.includes("is") ? "strand" : "eng");

/** How a thing is held or stands beside a friend whose feet are in (100, 372). */
function vedVenn(slag: string, id: string): string {
  if (slag === "dyr" || slag === "samling" || slag === "idrett" || id === "trommer" || id === "piano") return sett(slag, id, 164, FLATE, id === "piano" ? 0.78 : slag === "dyr" ? 0.7 : 0.58);
  if (slag === "instrument") return sett(slag, id, 150, FLATE - 48, 0.66, id === "gitar" || id === "fiolin" ? -14 : 0);
  return sett(slag, id, 147, FLATE - 66, 0.5);
}

/** One place: what stands behind, the friend, and what stands in front. */
function plass(rad: string | null, r: Rute, slag: readonly string[], nr: number): string {
  const { venn: hvem, har } = r, klær: Plagg = { genser: slag.includes("genser") ? har.genser ?? "ukjent" : undefined, lue: har.lue }, folk = (x: number, y: number, s: number, p: Plagg = {}) => (hvem ? `<g class="he-ting he-venn" data-he-har="venn:${hvem}"><g transform="translate(${x} ${y}) scale(${s})">${venn(hvem, { ...klær, ...p })}</g></g>` : "");
  if (!rad) {
    const andre = slag.filter((s) => har[s] && !["genser", "lue", "sykkel", "ballong", "paraply", "sekk"].includes(s)), hånd = andre.some((s) => ["is", "skive", "frukt", "godbit"].includes(s) || (s === "instrument" && !["trommer", "piano"].includes(har[s]!)));
    return (har.sykkel ? sett("sykkel", har.sykkel, 66, FLATE, 1.24) : "") + (har.paraply ? sett("paraply", har.paraply, 73, FLATE - 104, 1.24, 12) : "") + (har.ballong ? sett("ballong", har.ballong, 62, FLATE - 116, 0.86, -5) : "")
      + folk(100, FLATE, 1, { høyre: hånd ? "frem" : undefined, venstre: har.paraply || har.ballong ? "opp" : undefined }) + (har.sekk ? sett("sekk", har.sekk, 36, FLATE + 4, 0.62) : "") + andre.map((s) => vedVenn(s, har[s]!)).join("");
  }
  const ting1 = slag.find((s) => !["hus", "telt", "båt", "genser"].includes(s)), id = ting1 && har[ting1];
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
  // The cinema: a seat behind, the friend in it, and the back of the seat in front with the number on it.
  return `<g transform="translate(14 170) scale(1.72 1.86)">${setet}</g>` + (hvem ? folk(100, 404, 1, { høyre: id ? "frem" : undefined }) : har.genser ? sett("genser", har.genser, 100, 346, 0.86) : "") + (id ? sett(ting1, id, 150, 344, 0.56) : "")
    + P("M26 400V378C26 364 36 358 50 358H150C164 358 174 364 174 378V400Z", "#6e2230", kant("#4a1420", 2.5)) + `${skilt(388)}`;
}

export function scene(rad: string | null, slag: readonly string[], ruter: readonly Rute[]): Scene {
  const w = ruter.length * 200, b = BAK[bakFor(rad, slag)](w);
  return { w, h: 400, bak: b.bak, slutt: b.slutt, plasser: ruter.map((r, i) => plass(rad, r, slag, i + 1)) };
}
