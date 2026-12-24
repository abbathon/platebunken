/**
 * Every kit's sleeve: a small record cover of its own, so a kit can be picked out of the box by
 * a child who cannot read (from the pads prototype's library, 2026-12-04). Flat shapes on a
 * ground, in the kit's own three colours, like a real record's: they do not follow the theme,
 * because a cover never does.
 *
 * The box (screen.ts) shows the sleeves of the kits that have loaded, one row per bank they
 * belong to; any of them can go on any bank. The key beside the pads wears the sleeve of the kit
 * on the bank that is up, so a kit changed with the JP-1's › is seen changing there too.
 *
 * Pure strings, so sleeves.test.ts checks that every kit has one and that none has words.
 */
import { KITS } from "./samples.ts";

export interface Sleeve {
  /** The parent's name for it (an aria-label): the child never sees it. */
  label: string;
  /** The ground and two inks. */
  colours: readonly [string, string, string];
  /** The cover, an SVG body for viewBox 0 0 100 100. */
  art: string;
}

const cover = (bg: string, a: string, b: string, body: string): Pick<Sleeve, "colours" | "art"> => ({
  colours: [bg, a, b],
  art: `<rect width="100" height="100" fill="${bg}"/>${body.replaceAll("{A}", a).replaceAll("{B}", b).replaceAll("{G}", bg)}`,
});

const star = (n: number, r0: number, r1: number) => Array.from({ length: n * 2 }, (_, k) => {
  const r = k % 2 ? r0 : r1, a = (k / (n * 2)) * Math.PI * 2;
  return `${k ? "L" : "M"}${(50 + r * Math.cos(a)).toFixed(1)} ${(50 + r * Math.sin(a)).toFixed(1)}`;
}).join("") + "z";

const SLEEVES: Record<string, Sleeve> = {
  // ── bank 1: drums ──
  drums: { label: "Trommer", ...cover("#2a1d12", "#f5a54a", "#f0e6d8",
    `<circle cx="44" cy="62" r="26" fill="{A}"/><circle cx="44" cy="62" r="11" fill="{G}" opacity=".35"/><ellipse cx="74" cy="26" rx="20" ry="5" fill="{B}" transform="rotate(-14 74 26)"/><rect x="73" y="28" width="3" height="50" fill="{B}"/><rect x="62" y="70" width="28" height="14" rx="4" fill="{A}" opacity=".75"/>`) },
  elektro: { label: "Elektro", ...cover("#0e1a2b", "#5ee0ff", "#ff6bd6",
    `<path d="M8 66h14V34h14v32h14V34h14v32h14V34h14" stroke="{A}" stroke-width="7" fill="none" stroke-linejoin="round"/><circle cx="22" cy="20" r="6" fill="{B}"/><circle cx="78" cy="82" r="6" fill="{B}"/>`) },
  tabla: { label: "Tabla", ...cover("#2b1616", "#e7b77a", "#c2513a",
    `<circle cx="38" cy="60" r="28" fill="{A}"/><circle cx="38" cy="60" r="11" fill="{G}"/><circle cx="74" cy="32" r="19" fill="{B}"/><circle cx="74" cy="32" r="7" fill="{G}"/>`) },
  "808": { label: "Trommemaskin", ...cover("#191a2e", "#ff5c7a", "#ffd166",
    Array.from({ length: 16 }, (_, k) => `<rect x="${14 + (k % 4) * 19}" y="${14 + Math.floor(k / 4) * 19}" width="15" height="15" rx="3" fill="${[0, 5, 6, 10, 12, 15].includes(k) ? "{A}" : k % 3 ? "#2f3150" : "{B}"}"/>`).join("")) },
  lofi: { label: "Lo-fi-trommer", ...cover("#2b2420", "#c9a27e", "#7fb7a4",
    `<rect x="12" y="26" width="76" height="48" rx="6" fill="{A}"/><rect x="22" y="36" width="56" height="20" rx="10" fill="{G}"/><circle cx="36" cy="46" r="7" fill="{B}"/><circle cx="64" cy="46" r="7" fill="{B}"/><path d="M30 74l6-10h28l6 10z" fill="{G}" opacity=".5"/>`) },
  perc: { label: "Perkusjon", ...cover("#2d1a10", "#e8763a", "#f2c14e",
    `<rect x="18" y="30" width="26" height="56" rx="11" fill="{A}"/><rect x="50" y="22" width="30" height="64" rx="12" fill="{B}"/><ellipse cx="31" cy="30" rx="13" ry="5" fill="#f0e6d8"/><ellipse cx="65" cy="22" rx="15" ry="5" fill="#f0e6d8"/>`) },
  // ── bank 2: fun sounds ──
  fun: { label: "Dyr og leker", ...cover("#13241c", "#57cc99", "#ffd23f",
    `<circle cx="50" cy="56" r="28" fill="{A}"/><path d="M26 40l2-24 16 14zM74 40l-2-24-16 14z" fill="{A}"/><circle cx="40" cy="52" r="5" fill="{G}"/><circle cx="60" cy="52" r="5" fill="{G}"/><ellipse cx="50" cy="66" rx="6" ry="4" fill="{B}"/>`) },
  robots: { label: "Roboter", ...cover("#1b1f24", "#b8c4cf", "#ff8c42",
    `<rect x="24" y="30" width="52" height="46" rx="8" fill="{A}"/><rect x="47" y="14" width="6" height="16" fill="{A}"/><circle cx="50" cy="12" r="6" fill="{B}"/><circle cx="38" cy="48" r="7" fill="{B}"/><circle cx="62" cy="48" r="7" fill="{B}"/><rect x="34" y="62" width="32" height="6" rx="3" fill="{G}"/><rect x="14" y="44" width="10" height="16" rx="3" fill="{A}" opacity=".7"/><rect x="76" y="44" width="10" height="16" rx="3" fill="{A}" opacity=".7"/>`) },
  fx: { label: "Effekter", ...cover("#0f1d24", "#2ec4b6", "#ff9f1c",
    `<path d="M54 8L28 54h18l-6 38 34-52H52z" fill="{B}"/><circle cx="24" cy="26" r="7" fill="{A}"/><circle cx="80" cy="74" r="5" fill="{A}"/><circle cx="18" cy="78" r="4" fill="{A}"/>`) },
  voices: { label: "Stemmer", ...cover("#2b1020", "#ff70a6", "#ffd670",
    `<ellipse cx="50" cy="56" rx="30" ry="20" fill="{A}"/><ellipse cx="50" cy="58" rx="18" ry="9" fill="{G}"/><path d="M26 30c6-10 14-12 24-6 10-6 18-4 24 6" stroke="{B}" stroke-width="6" fill="none" stroke-linecap="round"/>`) },
  orchestra: { label: "Orkester", ...cover("#201a10", "#ffbe0b", "#fb5607",
    `<path d="${star(10, 18, 40)}" fill="{A}"/><circle cx="50" cy="50" r="13" fill="{B}"/>`) },
  // His own: the microphone, on the only light ground in the box, so he finds it from across the room.
  mine: { label: "Lydene mine", ...cover("#ffc83d", "#241a2e", "#ff5d5d",
    `<circle cx="50" cy="42" r="37" fill="#fff" opacity=".32"/><path d="M24 44a26 26 0 0 0 52 0M50 70v15M33 87h34" fill="none" stroke="{A}" stroke-width="7" stroke-linecap="round"/><rect x="32" y="8" width="36" height="54" rx="18" fill="{A}"/><circle cx="43" cy="30" r="6.5" fill="#fff"/><circle cx="57" cy="30" r="6.5" fill="#fff"/><circle cx="44" cy="31" r="3" fill="{A}"/><circle cx="58" cy="31" r="3" fill="{A}"/><path d="M41 43h18a9 9 0 0 1-18 0z" fill="{B}"/>`) },
  vehicles: { label: "Kjøretøy", ...cover("#122236", "#ef4b3f", "#ffd23f",
    `<rect x="12" y="24" width="50" height="5" rx="2.5" fill="{B}" transform="rotate(-8 37 27)"/><rect x="16" y="32" width="50" height="5" rx="2.5" fill="{B}" transform="rotate(-8 41 35)"/>${[0, 1, 2, 3].map((k) => `<rect x="${20 + k * 11}" y="${29 - k * 1.6}" width="4" height="8" fill="{B}"/>`).join("")}<path d="M8 42h54V34h18l12 18v20H8z" fill="{A}"/><path d="M68 40h9l8 13H68z" fill="{G}"/><rect x="66" y="26" width="9" height="8" rx="3" fill="{B}"/><rect x="8" y="58" width="54" height="5" fill="{B}"/><circle cx="26" cy="74" r="11" fill="{G}"/><circle cx="26" cy="74" r="7" fill="#f0e6d8"/><circle cx="74" cy="74" r="11" fill="{G}"/><circle cx="74" cy="74" r="7" fill="#f0e6d8"/>`) },
  house: { label: "Huset", ...cover("#33203a", "#f08a5d", "#ffe08a",
    `<rect x="66" y="16" width="10" height="22" fill="{A}"/><circle cx="76" cy="11" r="4" fill="#f0e6d8"/><circle cx="84" cy="6" r="5" fill="#f0e6d8"/><path d="M8 50L50 16l42 34z" fill="{A}"/><rect x="18" y="50" width="64" height="38" fill="#f0e6d8"/><rect x="26" y="58" width="20" height="16" rx="2" fill="{B}"/><path d="M36 58v16M26 66h20" stroke="{G}" stroke-width="2.5"/><path d="M56 88V66a9 9 0 0 1 18 0v22z" fill="{A}"/><circle cx="69" cy="76" r="2.2" fill="{G}"/>`) },
  forest: { label: "Skogen", ...cover("#0d2433", "#3fa06c", "#ffe9a8",
    `<circle cx="74" cy="24" r="13" fill="{B}"/><path d="M34 12L16 42h9L10 66h48L43 42h9z" fill="{A}"/><rect x="30" y="66" width="8" height="18" fill="#8a5a3c"/><path d="M74 44L62 62h6L56 80h36L80 62h6z" fill="{A}" opacity=".7"/><rect x="71" y="80" width="6" height="8" fill="#8a5a3c"/><rect y="84" width="100" height="16" fill="#e8eef0"/><circle cx="30" cy="54" r="3.4" fill="{B}"/><circle cx="39" cy="54" r="3.4" fill="{B}"/>`) },
  // ── bank 3: notes ──
  marimba: { label: "Marimba", ...cover("#22170f", "#e09f3e", "#9e2a2b",
    `${Array.from({ length: 7 }, (_, k) => `<rect x="${10 + k * 11.6}" y="${18 + k * 4}" width="9" height="${64 - k * 8}" rx="3" fill="{A}"/>`).join("")}<rect x="8" y="42" width="84" height="3" fill="{B}"/>`) },
  kalimba: { label: "Kalimba", ...cover("#1e1a14", "#b5835a", "#eadfcd",
    `<rect x="16" y="14" width="68" height="76" rx="14" fill="{A}"/><circle cx="50" cy="72" r="9" fill="{G}"/>${[0, 1, 2, 3, 4, 5, 6].map((k) => `<rect x="${25 + k * 7.6}" y="20" width="4.5" height="${36 - Math.abs(3 - k) * 6}" rx="2" fill="{B}"/>`).join("")}<rect x="22" y="44" width="56" height="4" rx="2" fill="{G}" opacity=".5"/>`) },
  glockenspiel: { label: "Klokkespill", ...cover("#14161f", "#7ad3ff", "#f4f1e8",
    `${["#ff595e", "#ff924c", "#ffca3a", "#8ac926", "#1982c4", "#6a4c93"].map((c, k) => `<rect x="${14 + k * 12.4}" y="${22 + k * 4}" width="9.5" height="${58 - k * 8}" rx="3" fill="${c}"/>`).join("")}<path d="M60 86L86 60" stroke="{B}" stroke-width="4" stroke-linecap="round"/><circle cx="88" cy="58" r="6" fill="{B}"/>`) },
  piano: { label: "Piano", ...cover("#1b1b1f", "#f4f1e8", "#e63946",
    `${Array.from({ length: 7 }, (_, k) => `<rect x="${10 + k * 11.6}" y="22" width="10.4" height="58" rx="2" fill="{A}"/>`).join("")}${[0, 1, 3, 4, 5].map((k) => `<rect x="${17.5 + k * 11.6}" y="22" width="7" height="34" rx="1.5" fill="{G}"/>`).join("")}<rect x="10" y="16" width="80" height="5" fill="{B}"/>`) },
  bass: { label: "Bass", ...cover("#121826", "#4cc9f0", "#7b61ff",
    `<circle cx="50" cy="50" r="38" fill="{B}"/><circle cx="50" cy="50" r="28" fill="{G}"/><circle cx="50" cy="50" r="18" fill="{A}"/><circle cx="50" cy="50" r="6" fill="{G}"/>`) },
  stabs: { label: "Synth-stikk", ...cover("#1d1030", "#c77dff", "#80ffdb",
    `<path d="M8 70l14-40v40l14-40v40l14-40v40l14-40v40l14-40v40" stroke="{A}" stroke-width="7" fill="none" stroke-linejoin="round"/><circle cx="78" cy="22" r="10" fill="{B}"/>`) },
  // ── his chop: the record cut like a cake ──
  chop: { label: "Platen min, klippet", ...cover("#191512", "#f0e6d8", "#f5a54a",
    `<circle cx="50" cy="50" r="42" fill="{A}" opacity=".18"/><circle cx="50" cy="50" r="26" fill="{B}"/><circle cx="50" cy="50" r="3" fill="{G}"/>${Array.from({ length: 8 }, (_, k) => {
      const a = (k * Math.PI) / 4;
      return `<line x1="50" y1="50" x2="${(50 + 42 * Math.cos(a)).toFixed(1)}" y2="${(50 + 42 * Math.sin(a)).toFixed(1)}" stroke="{G}" stroke-width="2.5"/>`;
    }).join("")}`) },
};

/**
 * The sleeve for a kit by its name (synth.ts `PadKit.name`). Before the samples arrive a bank
 * plays synth.ts's own kits, "drums", "fun" and "notes": they wear the sleeve of the kit that
 * replaces them, so the key does not change when the samples land.
 */
export function sleeveOf(name: string): Sleeve {
  return SLEEVES[name] ?? SLEEVES[name === "notes" ? KITS[2][0] : KITS[0][0]];
}

/** Every name that has a sleeve of its own, for the test. */
export const SLEEVE_NAMES: readonly string[] = Object.keys(SLEEVES);
