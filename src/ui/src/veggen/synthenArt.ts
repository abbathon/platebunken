/**
 * Synthen's eight little worlds (synthen.ts), drawn here: no picture files. Each sound has a scene behind
 * the keyboard, something of its own that comes up from every key she presses, and a small picture for
 * the row at the top.
 *
 * All flat shapes in a few colours a world, on the stage's 1707×960 with the keys' upper edge at GROUND.
 * A scene never moves by itself. What a key brings up is one small svg, moved by the compositor alone
 * (synthen.css: transform and opacity), so the kiosk's 4K screen is drawn anew only where something is.
 */
import { KEYS, isBlack, keyMiddle, type SoundId } from "./synthenLogic.ts";

export const W = 1707, H = 960, GROUND = 690;
/** The middle of a drawn key on the stage. */
export const keyX = (note: number): number => keyMiddle(note) * W;

const r1 = (n: number): string => String(Math.round(n * 10) / 10);
/** The same scatter every time: a scene is a picture, not a dice game. */
const scatter = (i: number, by: number): number => { const v = Math.sin(i * 127.1 + by * 311.7) * 43758.5453; return v - Math.floor(v); };

export interface World {
  /** Behind everything, also over and beside the stage on a screen of another shape. */
  sky: string;
  /** The pressed key, the felt along the keys, the chord's shadow. */
  accent: string;
  /** The bright worlds have an evening of their own, for a dark bedroom: its sky, and `scene(true)`. */
  dusk?: string;
  scene: (dusk?: boolean) => string;
  /** What a key brings up. `n` counts the notes she has played, `x` is the key's middle. */
  piece: (o: { note: number; n: number; x: number }) => { w: number; h: number; svg: string };
}

// ── piano: inside the grand piano ─────────────────────────────────────
/** The bridge: long strings at the left, short ones at the right. */
const bridge = (x: number): number => { const t = Math.max(0, Math.min(1, x / W)); return 176 + 290 * t * t * (3 - 2 * t); };
const bridgeLine = (dy = 0): string => Array.from({ length: 25 }, (_, i) => { const x = -40 + i * (W + 80) / 24; return `${i ? "L" : "M"}${r1(x)} ${r1(bridge(x) + dy)}`; }).join("");
const piano: World = {
  sky: "#17100d", accent: "#f0b445",
  scene: () => `
    <defs><radialGradient id="sn-pl" cx=".5" cy="1.02" r=".85"><stop offset="0" stop-color="#8a4c22"/><stop offset=".55" stop-color="#4d2814"/><stop offset="1" stop-color="#2a160d"/></radialGradient>
    <linearGradient id="sn-pg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6cf74"/><stop offset=".5" stop-color="#c98a2e"/><stop offset="1" stop-color="#8f5a1c"/></linearGradient></defs>
    <path d="M-40 -400H1747V${r1(bridge(W))}L1747 470${bridgeLine().replace("M", "L").split("L").reverse().filter(Boolean).map((p) => `L${p}`).join("")}Z" fill="#17100d"/>
    <path d="${bridgeLine()}L1747 700H-40Z" fill="url(#sn-pl)"/>
    ${Array.from({ length: 9 }, (_, i) => `<path d="M${-40 + i * 220} 700C${20 + i * 220} 560 ${-10 + i * 220} 430 ${60 + i * 220} 200" fill="none" stroke="#2a160d" stroke-opacity=".28" stroke-width="3"/>`).join("")}
    <path d="${bridgeLine(-34)}" fill="none" stroke="#0d0806" stroke-width="86"/>
    <path d="${bridgeLine(-28)}" fill="none" stroke="url(#sn-pg)" stroke-width="62"/>
    <path d="${bridgeLine(-52)}" fill="none" stroke="#ffe5a6" stroke-opacity=".55" stroke-width="4"/>
    ${Array.from({ length: 12 }, (_, i) => { const x = 74 + i * 142; return `<circle cx="${x}" cy="${r1(bridge(x) - 29)}" r="15" fill="#2a160d"/><circle cx="${x}" cy="${r1(bridge(x) - 26)}" r="15" fill="none" stroke="#8f5a1c" stroke-width="3"/>`; }).join("")}
    ${KEYS.map((n) => { const x = keyX(n), y = bridge(x); return `<path d="M${r1(x)} ${r1(y)}V${GROUND}" stroke="#e7bf72" stroke-opacity=".34" stroke-width="${r1(4.4 - 2.4 * x / W)}"/><circle cx="${r1(x)}" cy="${r1(y + 3)}" r="5" fill="#ffe5a6"/>`; }).join("")}`,
  piece: ({ x }) => {
    const h = GROUND - bridge(x), w = 120, m = w / 2, a = 13 + 15 * (h / 520);
    return { w, h, svg: `<g class="sn-bow"><path d="M${m} 0Q${r1(m + a * 2)} ${r1(h / 2)} ${m} ${r1(h)}Q${r1(m - a * 2)} ${r1(h / 2)} ${m} 0Z" fill="#ffcf6b" fill-opacity=".3"/><path d="M${m} 0Q${r1(m + a * 2)} ${r1(h / 2)} ${m} ${r1(h)}Q${r1(m - a * 2)} ${r1(h / 2)} ${m} 0Z" fill="none" stroke="#ffe9b8" stroke-width="3.5"/></g>
      <path d="M${m} 0V${r1(h)}" stroke="#fff6df" stroke-width="3"/><circle cx="${m}" cy="4" r="11" fill="#fff6df"/>
      <g class="sn-hammer"><rect x="${m - 6}" y="${r1(h - 46)}" width="12" height="60" fill="#7a4a24"/><path d="M${m - 22} ${r1(h - 40)}q-4 -34 22 -38q26 4 22 38z" fill="#f4ead8"/><path d="M${m - 22} ${r1(h - 40)}h44v9h-44z" fill="#b3282d"/></g>` };
  },
};

// ── elpiano: 1975 ─────────────────────────────────────────────────────
const SEVENTIES = [["#8c2f22", "#e4572e", "#f6a03c", "#fbe3b0"], ["#0f5e63", "#2a9d96", "#f6b94e", "#fbe3b0"], ["#6b2a4a", "#d9527a", "#f7a98c", "#fbe3b0"], ["#7a4a12", "#e08a1e", "#f8cf5b", "#fff1cf"]] as const;
const arcs = (cx: number, cy: number, r: number, c: readonly string[]): string => c.map((f, i) => { const q = r * (1 - i * 0.24); return `<path d="M${r1(cx - q)} ${r1(cy)}A${r1(q)} ${r1(q)} 0 0 1 ${r1(cx + q)} ${r1(cy)}Z" fill="${f}"/>`; }).join("");
const elpiano: World = {
  sky: "#f3d9a4", accent: "#e4572e", dusk: "#35141d",
  scene: (dusk) => `<rect x="-600" y="-600" width="2907" height="1600" fill="${dusk ? "#35141d" : "#f3d9a4"}"/>
    <circle cx="300" cy="560" r="112" fill="#ee8034"/><circle cx="300" cy="560" r="84" fill="#f6b94e"/>
    ${[dusk ? "#7c2f22" : "#6e2a1d", "#c9432a", "#ee8034", "#f6b94e", "#2a8a86"].map((c, i) => { const r = 520 - i * 50; return `<path d="M-60 ${GROUND - r}H1010A${r} ${r} 0 0 1 ${1010 + r} ${GROUND}V710" fill="none" stroke="${c}" stroke-width="50.5"/>`; }).join("")}
    <path d="M-60 ${GROUND + 10}V640H1767V${GROUND + 10}Z" fill="${dusk ? "#230b13" : "#6e2a1d"}"/>`,
  piece: ({ n }) => ({ w: 230, h: 130, svg: `<g class="sn-arcs">${arcs(115, 125, 112, SEVENTIES[n % 4])}</g>` }),
};

// ── orgel: the church ─────────────────────────────────────────────────
const pipeH = (note: number): number => { const t = Math.abs((keyMiddle(note) - 0.5) * 2); return 214 + 236 * t ** 1.15; };
/** A pipe with its foot at (x, GROUND). */
function pipe(x: number, h: number, w: number, fill: string, edge: string, mouth: string): string {
  const a = w / 2, top = GROUND - h, belt = GROUND - 78;
  return `<path d="M${r1(x - a)} ${r1(top + a * 0.5)}Q${r1(x)} ${r1(top - a * 0.5)} ${r1(x + a)} ${r1(top + a * 0.5)}V${belt}L${r1(x + 9)} ${GROUND + 6}H${r1(x - 9)}L${r1(x - a)} ${belt}Z" fill="${fill}" stroke="${edge}" stroke-width="2"/>
    <path d="M${r1(x - a * 0.62)} ${belt - 4}Q${r1(x)} ${belt - 40} ${r1(x + a * 0.62)} ${belt - 4}Z" fill="${mouth}"/>`;
}
const GLASS = ["#ff5a4e", "#ff8a3c", "#ffb930", "#ffe14a", "#a8dc4c", "#46c46a", "#2fc3b2", "#38a7f0", "#4a74f0", "#8b5cf0", "#cf55d8", "#ff5c9a"];
const ROSE = { x: W / 2, y: 330, r: 138 };
const petal = (i: number): string => `<path transform="rotate(${i * 30} ${ROSE.x} ${ROSE.y})" d="M${ROSE.x - 9} ${ROSE.y - 48}C${ROSE.x - 38} ${ROSE.y - 84} ${ROSE.x - 32} ${ROSE.y - 124} ${ROSE.x} ${ROSE.y - 126}C${ROSE.x + 32} ${ROSE.y - 124} ${ROSE.x + 38} ${ROSE.y - 84} ${ROSE.x + 9} ${ROSE.y - 48}Z"`;
const orgel: World = {
  sky: "#0f2833", accent: "#ffcf5c",
  scene: () => `<defs><linearGradient id="sn-os" x1="0" x2="1"><stop offset="0" stop-color="#5f7178"/><stop offset=".34" stop-color="#dfe7e3"/><stop offset=".55" stop-color="#a9b8ba"/><stop offset="1" stop-color="#47585f"/></linearGradient>
    <linearGradient id="sn-ob" x1="0" x2="1"><stop offset="0" stop-color="#7a5220"/><stop offset=".34" stop-color="#f0cf82"/><stop offset=".55" stop-color="#c0893a"/><stop offset="1" stop-color="#5c3c16"/></linearGradient>
    <linearGradient id="sn-of" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff0b8" stop-opacity=".85"/><stop offset="1" stop-color="#ffd35c" stop-opacity="0"/></linearGradient></defs>
    <rect x="-600" y="-600" width="2907" height="1600" fill="#0f2833"/>
    ${[190, 520, 1187, 1517].map((x) => `<path d="M${x - 120} 720V330C${x - 120} 220 ${x - 40} 150 ${x} 110C${x + 40} 150 ${x + 120} 220 ${x + 120} 330V720Z" fill="#17404e"/><path d="M${x - 96} 720V336C${x - 96} 240 ${x - 30} 180 ${x} 148C${x + 30} 180 ${x + 96} 240 ${x + 96} 336V720Z" fill="#1d5060"/>`).join("")}
    <circle cx="${ROSE.x}" cy="${ROSE.y}" r="${ROSE.r + 22}" fill="#0a1c25"/><circle cx="${ROSE.x}" cy="${ROSE.y}" r="${ROSE.r + 10}" fill="none" stroke="#3f6f7e" stroke-width="10"/>
    ${GLASS.map((c, i) => `${petal(i)} fill="${c}" opacity=".3" data-pc="${i}"/>`).join("")}
    <circle cx="${ROSE.x}" cy="${ROSE.y}" r="34" fill="#ffe9b0" opacity=".85"/><circle cx="${ROSE.x}" cy="${ROSE.y}" r="42" fill="none" stroke="#3f6f7e" stroke-width="7"/>
    <path d="M-60 ${GROUND - 40}H1767V720H-60Z" fill="#3a2413"/><path d="M-60 ${GROUND - 40}H1767v9H-60Z" fill="#6b4524"/>
    ${KEYS.map((n) => pipe(keyX(n), pipeH(n), 46, isBlack(n) ? "url(#sn-ob)" : "url(#sn-os)", "#0a1c25", "#0a1c25")).join("")}`,
  piece: ({ note }) => {
    const h = pipeH(note), w = 150, m = w / 2, up = 190;
    return { w, h: h + up, svg: `<path class="sn-shaft" d="M${m - 20} ${up}L${m - 62} 0H${m + 62}L${m + 20} ${up}Z" fill="url(#sn-of)"/>
      <g transform="translate(${r1(m)} ${r1(h + up - GROUND)})">${pipe(0, h, 46, "#ffe9a8", "#fffbe8", "#e8862a")}<path d="M-9 ${r1(GROUND - h + 22)}V${GROUND - 92}" stroke="#fff" stroke-width="8" stroke-linecap="round"/></g>` };
  },
};

// ── spilledåse: the dancer ────────────────────────────────────────────
const star = (cx: number, cy: number, r: number, points = 5, deep = 0.46): string => Array.from({ length: points * 2 }, (_, i) => { const a = Math.PI * i / points - Math.PI / 2, q = i % 2 ? r * deep : r; return `${i ? "L" : "M"}${r1(cx + q * Math.cos(a))} ${r1(cy + q * Math.sin(a))}`; }).join("") + "Z";
/** The dancer, standing on (0, 0). */
const DANCER = `<g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M0 -150V-14" stroke="#f3b9a0" stroke-width="15"/><path d="M0 -44V-4" stroke="#ff7fa6" stroke-width="15"/>
    <path d="M6 -150L58 -98L10 -62" stroke="#f3b9a0" stroke-width="15"/><path d="M34 -80L10 -62" stroke="#ff7fa6" stroke-width="14"/>
    <path d="M-17 -232C-74 -262 -66 -322 -12 -342" stroke="#f3b9a0" stroke-width="12"/><path d="M17 -232C74 -262 66 -322 12 -342" stroke="#f3b9a0" stroke-width="12"/></g>
  <path d="M-20 -238Q0 -226 20 -238L15 -160H-15Z" fill="#fff4ea"/><path d="M-20 -238Q0 -226 20 -238L18 -214H-18Z" fill="#ffd9de"/>
  <path d="M-7 -262h14v26q-7 7 -14 0z" fill="#f3b9a0"/><circle cx="0" cy="-280" r="25" fill="#f3b9a0"/>
  <path d="M-26 -278C-30 -314 30 -314 26 -278C12 -296 -12 -296 -26 -278Z" fill="#5a2a1c"/><circle cx="0" cy="-311" r="12" fill="#5a2a1c"/>
  <path d="M-12 -276q4 5 8 0M4 -276q4 5 8 0" stroke="#5a2a1c" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M-5 -266q5 5 10 0" stroke="#c23a55" stroke-width="2.6" fill="none" stroke-linecap="round"/>
  <path d="M-112 -146C-70 -186 70 -186 112 -146Q98 -128 84 -140Q70 -122 54 -136Q38 -118 20 -132Q0 -116 -20 -132Q-38 -118 -54 -136Q-70 -122 -84 -140Q-98 -128 -112 -146Z" fill="#fff4ea"/>
  <path d="M-84 -156C-50 -182 50 -182 84 -156Q42 -146 0 -146Q-42 -146 -84 -156Z" fill="#ffd9de"/>`;
const spilledase: World = {
  sky: "#8b1c42", accent: "#ffc94d",
  scene: () => `<defs><pattern id="sn-sq" width="122" height="122" patternUnits="userSpaceOnUse"><path d="M0 61L61 0L122 61L61 122Z" fill="#97214a" stroke="#6f1334" stroke-width="4"/><circle cx="61" cy="0" r="6" fill="#ffc94d"/><circle cx="61" cy="122" r="6" fill="#ffc94d"/><circle cx="0" cy="61" r="6" fill="#ffc94d"/><circle cx="122" cy="61" r="6" fill="#ffc94d"/></pattern>
    <linearGradient id="sn-sm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe3dc"/><stop offset=".5" stop-color="#f3aebb"/><stop offset="1" stop-color="#dd8098"/></linearGradient></defs>
    <rect x="-610" y="-610" width="2928" height="1610" fill="#841b40"/><rect x="-610" y="-610" width="2928" height="1610" fill="url(#sn-sq)"/>
    <ellipse cx="${W / 2 + 10}" cy="426" rx="238" ry="284" fill="#5d0f2b" opacity=".6"/>
    <ellipse cx="${W / 2}" cy="414" rx="232" ry="278" fill="#ffc94d"/><ellipse cx="${W / 2}" cy="414" rx="212" ry="258" fill="#b87a17"/><ellipse cx="${W / 2}" cy="416" rx="204" ry="250" fill="url(#sn-sm)"/>
    <path d="M700 330L820 190M700 400L880 190" stroke="#fff" stroke-opacity=".35" stroke-width="16" stroke-linecap="round"/>
    <path d="M-60 ${GROUND - 34}H1767V720H-60Z" fill="#5d0f2b"/><path d="M-60 ${GROUND - 34}H1767v10H-60Z" fill="#ffc94d"/>
    <path d="M${W / 2 - 128} ${GROUND + 8}V${GROUND - 46}a128 26 0 0 1 256 0V${GROUND + 8}Z" fill="#c98a1e"/><ellipse cx="${W / 2}" cy="${GROUND - 46}" rx="128" ry="26" fill="#ffdc7d"/>
    <g transform="translate(${W / 2} ${GROUND - 44})"><g class="sn-dancer" data-turn="">${DANCER}</g></g>`,
  piece: ({ n }) => {
    const c = ["#ffd75e", "#ffffff", "#ffb3c6", "#ffe9b0"][n % 4], big = 26 + 16 * scatter(n, 1);
    return { w: 130, h: 130, svg: `<g class="sn-twirl"><path d="${star(65, 65, big + 8, n % 3 ? 5 : 8, n % 3 ? 0.46 : 0.36)}" fill="${c}" stroke="#6f1334" stroke-width="4" stroke-linejoin="round" paint-order="stroke"/></g>
      <circle cx="${r1(24 + 20 * scatter(n, 2))}" cy="${r1(20 + 20 * scatter(n, 3))}" r="6" fill="#fff"/><circle cx="${r1(92 + 16 * scatter(n, 4))}" cy="${r1(88 + 20 * scatter(n, 5))}" r="5" fill="#ffd75e"/>` };
  },
};

// ── marimba: the meadow ───────────────────────────────────────────────
const around = (k: number, one: (deg: number) => string): string => Array.from({ length: k }, (_, i) => one(i * 360 / k)).join("");
/** Six flowers, each with its middle at (0, 0). */
const FLOWERS: readonly string[] = [
  `${around(12, (d) => `<ellipse transform="rotate(${d})" cy="-31" rx="8.5" ry="21" fill="#fffdf6"/>`)}<circle r="15" fill="#ffb52e"/>`,
  `<path d="M-34 -40Q-18 -26 -14 -46Q0 -20 14 -46Q18 -26 34 -40Q42 24 0 30Q-42 24 -34 -40Z" fill="#e63950"/><path d="M-14 -46Q0 -20 14 -46Q22 10 0 30Q-22 10 -14 -46Z" fill="#ff6b72"/>`,
  `${around(5, (d) => `<circle transform="rotate(${d})" cy="-24" r="19" fill="#ff8ab0"/>`)}<circle r="13" fill="#fff0b3"/><circle r="6" fill="#e2558a"/>`,
  `${around(16, (d) => `<path transform="rotate(${d})" d="M-9 -20Q0 -58 9 -20Z" fill="#ffc21f"/>`)}<circle r="23" fill="#7a3f17"/><circle r="15" fill="#9c5722"/>`,
  `${around(4, (d) => `<path transform="rotate(${d})" d="M0 0C-34 -14 -30 -46 0 -42C30 -46 34 -14 0 0Z" fill="#ff6a3d"/>`)}<circle r="11" fill="#4a1626"/>`,
  `${around(6, (d) => `<path transform="rotate(${d})" d="M0 0C-18 -16 -14 -40 0 -46C14 -40 18 -16 0 0Z" fill="#5b8def"/>`)}<circle r="10" fill="#ffe27a"/>`,
];
const cloud = (x: number, y: number, z: number, fill = "#fff8e2"): string => `<path transform="translate(${x} ${y}) scale(${z})" d="M-90 0a30 30 0 0 1 22 -50a46 46 0 0 1 84 -14a36 36 0 0 1 60 26a22 22 0 0 1 6 38z" fill="${fill}"/>`;
const marimba: World = {
  sky: "#ffd98a", accent: "#ff5f6d", dusk: "#2c2362",
  scene: (dusk) => { const [top, mid, low, sun, inner, puff, h1, h2, h3, tree, trunk, grass] = dusk
    ? ["#2c2362", "#8a3f7c", "#f58a5c", "#ff9d4a", "#ffc46a", "#a9508a", "#5d7a55", "#3b6547", "#254d3c", "#1c4038", "#3a2430", "#183a2f"]
    : ["#ffd98a", "#ffe5a7", "#fff0c4", "#ffb648", "#ffc96b", "#fff8e2", "#bcd66f", "#8cc152", "#5aa845", "#4f9a45", "#8a5a2c", "#3f8a35"]; return `<defs><linearGradient id="sn-ms" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset=".45" stop-color="${mid}"/><stop offset=".78" stop-color="${low}"/></linearGradient></defs>
    <rect x="-600" y="-600" width="2907" height="1300" fill="${top}"/><rect x="-600" y="0" width="2907" height="700" fill="url(#sn-ms)"/>
    <circle cx="1270" cy="${dusk ? 460 : 330}" r="128" fill="${sun}"/><circle cx="1270" cy="${dusk ? 460 : 330}" r="98" fill="${inner}"/>
    ${cloud(330, 280, 1.25, puff)}${cloud(760, 226, 0.8, puff)}
    <path d="M-60 520C200 400 420 440 640 500S1180 420 1767 500V720H-60Z" fill="${h1}"/>
    <path d="M-60 600C260 500 560 560 860 590S1420 480 1767 560V720H-60Z" fill="${h2}"/>
    ${[[190, 545, 1], [252, 552, 0.75], [1490, 520, 1.1], [1562, 530, 0.8], [1420, 540, 0.7]].map(([x, y, z]) => `<g transform="translate(${x} ${y}) scale(${z})"><rect x="-6" y="-20" width="12" height="40" fill="${trunk}"/><path d="M0 -118C34 -76 40 -50 34 -20H-34C-40 -50 -34 -76 0 -118Z" fill="${tree}"/></g>`).join("")}
    <path d="M-60 660C300 590 700 640 1000 634S1500 600 1767 640V720H-60Z" fill="${h3}"/>
    ${Array.from({ length: 70 }, (_, i) => `<path d="M${r1(scatter(i, 1) * W)} ${r1(668 + scatter(i, 2) * 26)}q${r1(-6 + scatter(i, 3) * 12)} -20 ${r1(-3 + scatter(i, 4) * 6)} -30" stroke="${grass}" stroke-width="4" fill="none" stroke-linecap="round"/>`).join("")}`; },
  piece: ({ note, n }) => {
    // A little to one side or the other, so the same key again is another flower beside the first.
    const tall = 110 + 250 * scatter(n, 6), w = 150, m = w / 2 + 52 * (scatter(n, 11) - 0.5), lean = (scatter(n, 7) - 0.5) * 46, h = tall + 70, z = 0.95 + 0.5 * scatter(n, 8);
    return { w, h, svg: `<g class="sn-stem"><path d="M${m} ${r1(h)}Q${r1(m - lean)} ${r1(h - tall * 0.5)} ${r1(m + lean * 0.4)} 70" fill="none" stroke="#2f7a35" stroke-width="8" stroke-linecap="round"/>
      <path d="M${r1(m - lean * 0.45)} ${r1(h - tall * 0.34)}q${lean > 0 ? -44 : 44} -10 ${lean > 0 ? -50 : 50} -44q${lean > 0 ? 40 : -40} 0 ${lean > 0 ? 50 : -50} 44z" fill="#3f9a43"/></g>
      <g transform="translate(${r1(m + lean * 0.4)} 68)"><g class="sn-bloom"><g transform="scale(${r1(z)})">${FLOWERS[(note * 5 + n) % 6]}</g></g></g>` };
  },
};

// ── nordlys: the night ────────────────────────────────────────────────
const LIGHTS = [["#3dffa2", "#1fd1b2", "#b04de0"], ["#7dffb0", "#22c7d6", "#5a6bff"], ["#52ffc8", "#39e07a", "#ff5fb8"]] as const;
const nordlys: World = {
  sky: "#050c1f", accent: "#48f2a5",
  scene: () => `<defs><linearGradient id="sn-ns" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050c1f"/><stop offset=".7" stop-color="#0d2b49"/><stop offset="1" stop-color="#1c5167"/></linearGradient></defs>
    <rect x="-600" y="-600" width="2907" height="601" fill="#050c1f"/><rect x="-600" y="0" width="2907" height="700" fill="url(#sn-ns)"/>
    ${Array.from({ length: 90 }, (_, i) => `<circle cx="${r1(scatter(i, 1) * W)}" cy="${r1(scatter(i, 2) * 480)}" r="${r1(1 + 2.2 * scatter(i, 3) ** 3)}" fill="#fff" opacity="${r1(0.35 + 0.6 * scatter(i, 4))}"/>`).join("")}
    <path d="M-60 620L90 470L170 540L330 372L470 520L560 460L720 600L860 520L1010 610L1130 480L1220 540L1390 350L1560 520L1640 460L1767 570V720H-60Z" fill="#132c44"/>
    <path d="M330 372L264 442L290 436L306 462L330 440L350 466L368 436L394 440ZM1390 350L1318 430L1344 424L1360 452L1386 428L1408 458L1428 426L1460 428ZM90 470L48 512L70 510L84 530L104 512L132 512ZM1130 480L1092 524L1112 522L1128 540L1146 520L1174 512Z" fill="#dcebf5"/>
    <path d="M-60 640C300 600 560 632 860 622S1400 590 1767 628V720H-60Z" fill="#0a1a2b"/>
    <path d="M-60 652C300 622 700 648 1000 640S1500 618 1767 646V720H-60Z" fill="#e6f0f6"/>
    <g transform="translate(1180 646)"><path d="M-46 8V-38H46V8Z" fill="#b5302f"/><path d="M-60 -34L0 -78L60 -34Z" fill="#f7fbff"/><rect x="-28" y="-28" width="24" height="22" fill="#ffd66b"/><rect x="12" y="-28" width="20" height="36" fill="#5e1618"/><path d="M26 -70v-22h14v34z" fill="#5e1618"/></g>
    ${[[250, 660, 1.1], [330, 664, 0.8], [1330, 650, 1], [560, 668, 0.7], [1500, 654, 1.25]].map(([x, y, z]) => `<path transform="translate(${x} ${y}) scale(${z})" d="M0 -92L22 -52H12L30 -20H-30L-12 -52H-22Z M-4 -20h8v18h-8z" fill="#0f3038"/>`).join("")}`,
  piece: ({ n, note }) => {
    const [a, b, c] = LIGHTS[n % 3], w = 340, h = 530, id = `sn-n${n % 24}`, s = scatter(note, 9) * 34;
    const fold = (x: number, wide: number, dip: number, dim: number): string => `<path d="M${x} ${r1(478 - dip)}C${r1(x + wide * 0.3)} ${r1(452 - dip)} ${r1(x + wide * 0.6)} ${r1(500 + dip)} ${x + wide} ${r1(474 - dip)}L${x + wide + 14} 0H${x - 14}Z" fill="url(#${id})" opacity="${dim}"/>`;
    return { w, h, svg: `<defs><linearGradient id="${id}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${a}" stop-opacity="0"/><stop offset=".1" stop-color="${a}"/><stop offset=".4" stop-color="${b}" stop-opacity=".6"/><stop offset=".78" stop-color="${c}" stop-opacity=".34"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient>
      <linearGradient id="${id}e" x1="0" x2="1"><stop offset="0" stop-color="#000"/><stop offset=".34" stop-color="#fff"/><stop offset=".66" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient><mask id="${id}m"><rect width="${w}" height="${h}" fill="url(#${id}e)"/></mask></defs>
      <g class="sn-veil"><g mask="url(#${id}m)">${fold(16, 308, s, 0.62)}${fold(66, 120, 26 - s, 0.5)}${fold(150, 70, s * 0.5, 0.7)}${fold(214, 88, 20, 0.45)}</g></g>` };
  },
};

// ── romskip: take off ─────────────────────────────────────────────────
const SHIPS = [["#ffffff", "#ff5a5f", "#ffd23f"], ["#ffd23f", "#17207e", "#ff7a5c"], ["#ff7a5c", "#ffffff", "#17207e"], ["#aef3e4", "#17207e", "#ff5a5f"]] as const;
const romskip: World = {
  sky: "#1c2ccb", accent: "#ffd23f",
  scene: () => `<rect x="-600" y="-600" width="2907" height="1600" fill="#1c2ccb"/>
    ${Array.from({ length: 54 }, (_, i) => { const x = r1(scatter(i, 1) * W), y = r1(scatter(i, 2) * 560); return i % 6 ? `<circle cx="${x}" cy="${y}" r="${r1(1.6 + 2.6 * scatter(i, 3))}" fill="#fff"/>` : `<path d="${star(Number(x), Number(y), 13, 4, 0.28)}" fill="#ffd23f"/>`; }).join("")}
    <path d="M1060 420C1120 330 1560 200 1600 270S1230 520 1090 480" fill="none" stroke="#ffe9c9" stroke-width="20"/>
    <circle cx="1340" cy="372" r="150" fill="#ff7a5c"/><path d="M1200 320Q1330 370 1482 320M1192 392Q1330 440 1489 388M1222 464Q1340 500 1458 462" stroke="#e8553d" stroke-width="20" fill="none"/>
    <path d="M1060 420C1050 452 1064 474 1090 480C1230 520 1590 340 1600 270" fill="none" stroke="#ffe9c9" stroke-width="20" stroke-linecap="round"/>
    <circle cx="300" cy="300" r="66" fill="#ffd23f"/><circle cx="280" cy="282" r="12" fill="#e8ae1c"/><circle cx="322" cy="318" r="17" fill="#e8ae1c"/><circle cx="318" cy="268" r="7" fill="#e8ae1c"/>
    <path d="M-60 650C200 588 520 640 853 622S1500 586 1767 640V720H-60Z" fill="#dfe2ff"/>
    ${[[180, 668, 70], [470, 660, 44], [760, 672, 60], [1090, 662, 50], [1400, 668, 76], [1610, 664, 40]].map(([x, y, q]) => `<ellipse cx="${x}" cy="${y}" rx="${q}" ry="${r1(q * 0.2)}" fill="#b3b9f5"/><ellipse cx="${x}" cy="${y + 4}" rx="${q - 8}" ry="${r1(q * 0.15)}" fill="#8f97ea"/>`).join("")}`,
  piece: ({ n }) => {
    const [body, fin, win] = SHIPS[n % 4];
    return { w: 120, h: 210, svg: `<g class="sn-fire"><path d="M36 138Q38 196 60 208Q82 196 84 138Z" fill="#ffb02e"/><path d="M46 138Q48 172 60 184Q72 172 74 138Z" fill="#fff3c4"/></g>
      <path d="M32 100L8 146L36 138ZM88 100L112 146L84 138Z" fill="${fin}" stroke="#0e1768" stroke-width="4" stroke-linejoin="round"/>
      <path d="M60 6C92 40 94 96 82 142H38C26 96 28 40 60 6Z" fill="${body}" stroke="#0e1768" stroke-width="4" stroke-linejoin="round"/><path d="M60 6C74 21 82 38 86 56H34C38 38 46 21 60 6Z" fill="${fin}" stroke="#0e1768" stroke-width="4" stroke-linejoin="round"/>
      <circle cx="60" cy="84" r="15" fill="${win}" stroke="#0e1768" stroke-width="4"/><path d="M52 80q5 -7 12 -5" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>` };
  },
};

// ── katt: the roofs ───────────────────────────────────────────────────
const CATS = [["#f08a34", "#c9611a", "#fff1dc"], ["#2b2632", "#4c4457", "#f6eede"], ["#f1e6d6", "#d9c3a6", "#ffffff"], ["#8d97a8", "#6b7485", "#eef1f6"], ["#e9d3b0", "#5b4032", "#fff6e6"], ["#d9a15c", "#4a2f22", "#fff1dc"]] as const;
/** A singing cat, its paws at the lower edge. Its mouth is open while the key is down (synthen.css). */
function catSvg([fur, mark, light]: readonly string[], dark: boolean): string {
  const ink = dark ? "#f6eede" : "#2b1d1a";
  return `<path d="M28 190C18 138 40 118 85 118S152 138 142 190Z" fill="${fur}"/><path d="M62 190C56 154 70 140 85 140S114 154 108 190Z" fill="${light}"/>
    <path d="M30 66L22 8Q46 14 62 34ZM140 66L148 8Q124 14 108 34Z" fill="${fur}"/><path d="M36 50L33 23Q46 28 54 39ZM134 50L137 23Q124 28 116 39Z" fill="#f49a9a"/>
    <path d="M22 80C22 40 52 28 85 28S148 40 148 80S118 130 85 130S22 120 22 80Z" fill="${fur}"/>
    <path d="M78 29L85 56L92 29ZM60 32L70 52L73 30ZM110 32L100 52L97 30Z" fill="${mark}"/>
    <ellipse cx="85" cy="100" rx="35" ry="26" fill="${light}"/>
    <g fill="none" stroke="${ink}" stroke-width="5" stroke-linecap="round"><path d="M44 76Q54 62 64 76"/><path d="M106 76Q116 62 126 76"/></g>
    <path d="M77 84h16l-8 9z" fill="#e2606a"/>
    <g fill="none" stroke="${dark ? "#cfc6d8" : "#2b1d1a"}" stroke-opacity=".6" stroke-width="3" stroke-linecap="round"><path d="M46 96L10 90M46 104L12 110M124 96L160 90M124 104L158 110"/></g>
    <g class="sn-mouth"><path d="M66 97Q85 91 104 97Q106 128 85 130Q64 128 66 97Z" fill="#5a1420"/><path d="M72 118Q85 106 98 118Q94 129 85 129.500Q76 129 72 118Z" fill="#ff8a94"/></g>
    <path class="sn-shut" d="M85 94v6M70 100q8 9 15 0q7 9 15 0" fill="none" stroke="#2b1d1a" stroke-width="4" stroke-linecap="round"/>
    <path d="M34 192v-14a17 17 0 0 1 34 0v14zM102 192v-14a17 17 0 0 1 34 0v14z" fill="${light}" stroke="${mark}" stroke-width="3"/>`;
}
const house = (x: number, w: number, top: number, wall: string, roof: string, lit: readonly number[], dark = "#7a2c2a"): string => `<path d="M${x} 720V${top}H${x + w}V720Z" fill="${wall}"/><path d="M${x - 18} ${top + 6}L${x + w / 2} ${top - w * 0.42}L${x + w + 18} ${top + 6}Z" fill="${roof}"/>
  ${lit.map((on, i) => `<rect x="${r1(x + w * (0.16 + 0.42 * (i % 2)))}" y="${top + 28 + 74 * Math.floor(i / 2)}" width="${r1(w * 0.26)}" height="46" rx="4" fill="${on ? "#ffe08a" : dark}"/>`).join("")}`;
const katt: World = {
  sky: "#8ed3cf", accent: "#ff6f4e", dusk: "#1b2558",
  scene: (dusk) => { const [sky, puff, w1, w2, w3, w4, roof1, roof2, roof3, tile1, tile2, dark] = dusk
    ? ["#1b2558", "#33407e", "#7d4a5c", "#8d5f66", "#96705f", "#74485c", "#4d2140", "#5b2844", "#3f1b38", "#532442", "#431c37", "#2c1430"]
    : ["#8ed3cf", "#fff8e2", "#e88b6a", "#f2b98a", "#f4d3a2", "#e9a07a", "#a63c33", "#c94f3d", "#8a2f2e", "#c9543f", "#b5463a", "#7a2c2a"]; return `<rect x="-600" y="-600" width="2907" height="1600" fill="${sky}"/>
    ${dusk ? Array.from({ length: 40 }, (_, i) => `<circle cx="${r1(scatter(i, 12) * W)}" cy="${r1(scatter(i, 13) * 430)}" r="${r1(1.4 + 1.8 * scatter(i, 14))}" fill="#fff" opacity=".8"/>`).join("") : ""}
    <circle cx="460" cy="336" r="138" fill="#fff3cf"/><circle cx="420" cy="300" r="20" fill="#f3dfa9"/><circle cx="500" cy="376" r="28" fill="#f3dfa9"/><circle cx="498" cy="290" r="11" fill="#f3dfa9"/>
    ${cloud(980, 262, 1.05, puff)}${cloud(1500, 320, 0.8, puff)}
    ${house(-30, 210, 520, w1, roof1, [1, 0, 0, 1], dark)}${house(610, 190, 500, w2, roof1, [0, 1, 1, 0], dark)}${house(1180, 220, 480, w1, roof3, [1, 1, 0, 1], dark)}
    ${house(170, 240, 570, w3, roof2, [0, 1], dark)}${house(800, 250, 556, w3, roof2, [1, 0], dark)}${house(1420, 260, 560, w2, roof2, [0, 1], dark)}
    ${house(420, 200, 600, w4, roof3, [1, 1], dark)}${house(1040, 170, 604, w4, roof3, [0, 1], dark)}
    <path d="M1296 392v-46h34v72z" fill="${roof1}"/><path d="M1290 338h46v14h-46z" fill="${dark}"/>
    <path d="M-60 650H1767V720H-60Z" fill="${dark}"/>${Array.from({ length: 36 }, (_, i) => `<path d="M${-60 + i * 52} 650h52v14a26 22 0 0 1 -52 0z" fill="${i % 2 ? tile2 : tile1}"/>`).join("")}`; },
  piece: ({ note, n }) => {
    const k = Math.floor(scatter(n + note, 10) * 6);
    return { w: 170, h: 192, svg: catSvg(CATS[k], k === 1) };
  },
};

export const WORLDS: Readonly<Record<SoundId, World>> = { piano, elpiano, orgel, spilledase, marimba, nordlys, romskip, katt };

// ── the row at the top ────────────────────────────────────────────────
/** Each sound's picture, 128×84: a corner of its world. */
export const PICTURES: Readonly<Record<SoundId, string>> = {
  piano: `<rect width="128" height="84" fill="#3a1f12"/><path d="M22 70V34C22 14 46 12 60 20C74 28 78 36 96 36C108 36 112 44 112 52V70Z" fill="#17100d"/><path d="M29 60V36C29 22 46 20 57 27C71 36 77 43 94 43C102 43 105 47 105 53V60Z" fill="#c98a2e"/><path d="M42 26V60M54 26V60M66 33V60M78 41V60M90 43V60" stroke="#ffe5a6" stroke-width="2"/><path d="M22 60H112V72H22Z" fill="#fff6e6"/><path d="M36 60v7M50 60v7M64 60v7M78 60v7M92 60v7" stroke="#17100d" stroke-width="6"/>`,
  elpiano: `<rect width="128" height="84" fill="#f3d9a4"/>${arcs(64, 84, 62, ["#6e2a1d", "#e4572e", "#f6a03c", "#2a8a86"])}<path d="M0 74H128V84H0Z" fill="#6e2a1d"/>`,
  orgel: `<rect width="128" height="84" fill="#17404e"/>${[[20, 62], [42, 48], [64, 38], [86, 48], [108, 62]].map(([x, h], i) => `<g transform="translate(${x} ${r1(82 - GROUND * (h / 214))}) scale(${r1(h / 214 * 100) }e-2)">${pipe(0, 214, 62, i % 2 ? "#f0cf82" : "#dfe7e3", "#0a1c25", "#0a1c25")}</g>`).join("")}`,
  spilledase: `<rect width="128" height="84" fill="#8b1c42"/><ellipse cx="64" cy="46" rx="38" ry="44" fill="#ffc94d"/><ellipse cx="64" cy="47" rx="33" ry="39" fill="#f3aebb"/><g transform="translate(64 82) scale(.215)">${DANCER}</g><path d="${star(16, 22, 10)}${star(112, 30, 12)}${star(108, 66, 7)}${star(20, 62, 7)}" fill="#ffd75e"/>`,
  marimba: `<rect width="128" height="84" fill="#ffe3a0"/><path d="M0 62Q40 48 128 60V84H0Z" fill="#8cc152"/>${[["#c2571f", 8, 46], ["#d9702a", 27, 40], ["#e68a36", 46, 34], ["#efa347", 65, 28], ["#f6bb5c", 84, 22], ["#fbd27a", 103, 17]].map(([c, x, h]) => `<rect x="${x}" y="${50 - Number(h) / 2}" width="16" height="${h}" rx="4" fill="${c}"/>`).join("")}<path d="M30 14L62 52" stroke="#7a4a24" stroke-width="4" stroke-linecap="round"/><circle cx="63" cy="53" r="9" fill="#e63950"/>`,
  nordlys: `<rect width="128" height="84" fill="#071533"/><circle cx="18" cy="14" r="1.500" fill="#fff"/><circle cx="104" cy="10" r="2" fill="#fff"/><circle cx="116" cy="28" r="1.500" fill="#fff"/><path d="M8 52C24 34 30 60 46 44S72 54 88 38S112 44 122 34L118 6C100 14 92 4 78 12S50 4 40 14S20 10 10 18Z" fill="#2fe39a" opacity=".9"/><path d="M8 52C24 34 30 60 46 44S72 54 88 38S112 44 122 34L121 26C108 34 100 28 88 28S66 42 46 34S22 26 9 42Z" fill="#b8ffd9"/><path d="M0 84V66L22 50L38 64L62 46L84 66L102 54L128 72V84Z" fill="#dcebf5"/><path d="M0 84V76L40 70L84 74L128 78V84Z" fill="#9fbdd1"/>`,
  romskip: `<rect width="128" height="84" fill="#1c2ccb"/><circle cx="104" cy="22" r="15" fill="#ff7a5c"/><path d="M84 28Q104 24 124 12" stroke="#ffe9c9" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="20" cy="20" r="2.500" fill="#fff"/><circle cx="34" cy="56" r="2" fill="#fff"/><path d="${star(22, 44, 8, 4, 0.28)}" fill="#ffd23f"/><g transform="translate(40 80) rotate(24) scale(.42)"><g transform="translate(0 -190)"><path d="M36 138Q38 196 60 208Q82 196 84 138Z" fill="#ffb02e"/><path d="M32 100L8 146L36 138ZM88 100L112 146L84 138Z" fill="#ff5a5f"/><path d="M60 6C92 40 94 96 82 142H38C26 96 28 40 60 6Z" fill="#fff"/><path d="M60 6C74 21 82 38 86 56H34C38 38 46 21 60 6Z" fill="#ff5a5f"/><circle cx="60" cy="84" r="15" fill="#ffd23f" stroke="#0e1768" stroke-width="5"/></g></g>`,
  katt: `<rect width="128" height="84" fill="#8ed3cf"/><circle cx="102" cy="24" r="15" fill="#fff3cf"/><path d="M0 74H128V84H0Z" fill="#c9543f"/><g transform="translate(18 1) scale(.545)">${catSvg(CATS[0], false).replace(/<path class="sn-shut".*?\/>/, "")}</g>`,
};

/** For the door on her wall: a few keys and what comes out of them. */
export const SYNTHEN_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.500 13h19v7.500h-19z" fill="#fff"/><path d="M7.200 13v7.500M12 13v7.500M16.800 13v7.500" stroke="#2a1330" stroke-width="1.100"/><path d="M5.900 13h2.600v4H5.900zM10.700 13h2.600v4h-2.600zM15.500 13h2.600v4h-2.600z" fill="#2a1330"/><circle cx="6" cy="8.500" r="1.900" fill="#fff"/><circle cx="12" cy="4.600" r="2.300" fill="#fff"/><circle cx="18" cy="8" r="1.600" fill="#fff"/></svg>`;
