/**
 * The small pictures on the week's shelf (ui.ts, "Ukas hylle"): one for each game a parent can put there, for the
 * times table, the week's words, and a page to read. 64 by 64, flat, in the shelf's own colours, so that a card is
 * known before it is read. The names stand beside them; a reader is told nothing here.
 */
const INK = "#3b2a18", RED = "#d9553f", BLUE = "#3f7fc4", GREEN = "#3f9a5b", GOLD = "#e8a817", PAPER = "#fffaf0";
const word = (t: string, size: number, y = 43, x = 32, fill = INK) => `<text x="${x}" y="${y}" text-anchor="middle" font-family="Lexend,sans-serif" font-weight="800" font-size="${size}" fill="${fill}">${t}</text>`;
const line = (d: string, w = 5, c = INK) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const block = (x: number, y: number, w: number, h: number, fill: string, r = 4) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
const bead = (x: number, y: number, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/><circle cx="${x - r * 0.3}" cy="${y - r * 0.35}" r="${r * 0.28}" fill="#fff" opacity=".7"/>`;
const bubble = (x: number, y: number, fill: string) => `<path d="M${x} ${y}h28a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6h-16l-8 8v-8h-4a6 6 0 0 1-6-6V${y + 6}a6 6 0 0 1 6-6Z" fill="${fill}"/>`;
const pencil = `<path d="M42 10l12 12-28 28-15 4 3-16Z" fill="${GOLD}"/><path d="M42 10l12 12-6 6-12-12Z" fill="${RED}"/><path d="M14 38l12 12-15 4Z" fill="${PAPER}"/><path d="M12.500 47l5 5-6.500 2Z" fill="${INK}"/>`;
/** Two words that cross: three squares down, three across, the middle one theirs. */
const kryss = (bok: readonly string[], c: string) => [[24, 6, bok[0]], [24, 42, bok[1]], [6, 24, bok[2]], [42, 24, bok[3]], [24, 24, ""]].map(([x, y, t], i) => `<rect x="${x}" y="${y}" width="16" height="16" rx="3" fill="${i === 4 ? c : PAPER}" stroke="${INK}" stroke-width="3"/>${t ? word(String(t), 11, Number(y) + 12, Number(x) + 8) : ""}`).join("");

const PICTURES: Record<string, string> = {
  "ukas-gange": line("M20 20l24 24M44 20L20 44", 9, RED),
  "ukas-ord": pencil,
  "ukas-kryss": kryss(["Å", "L", "S", ""], GOLD),
  side: `<path d="M32 18c-7-5-15-6-24-5v35c9-1 17 0 24 5 7-5 15-6 24-5V13c-9-1-17 0-24 5Z" fill="${PAPER}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>${line("M32 18v35", 4)}${line("M15 24c4 0 8 .5 11 2M15 33c4 0 8 .5 11 2M38 26c3-1.500 7-2 11-2M38 35c3-1.500 7-2 11-2", 3, BLUE)}`,
  regn: `${line("M20 12v18M11 21h18", 7, GREEN)}${line("M35 43h18", 7, RED)}`,
  klokke: `<circle cx="32" cy="32" r="22" fill="${PAPER}" stroke="${INK}" stroke-width="5"/>${line("M32 19v13l9 6")}`,
  tall: `${block(9, 40, 12, 14, GREEN)}${block(26, 27, 12, 27, GOLD)}${block(43, 12, 12, 42, RED)}`,
  kalender: `${block(10, 14, 44, 40, PAPER, 6)}${block(10, 14, 44, 13, RED, 6)}${line("M21 9v9M43 9v9", 4)}${[20, 32, 44].map((x) => [35, 45].map((y) => `<circle cx="${x}" cy="${y}" r="3" fill="${INK}"/>`).join("")).join("")}`,
  stav: `${block(6, 21, 24, 24, BLUE)}${block(34, 21, 24, 24, GOLD)}${word("a", 20, 39, 18, "#fff")}${word("b", 20, 40, 46)}`,
  rim: `${bubble(10, 9, BLUE)}${bubble(24, 31, GOLD)}`,
  ordklasse: `${block(8, 11, 48, 12, RED, 6)}${block(8, 27, 34, 12, BLUE, 6)}${block(8, 43, 42, 12, GREEN, 6)}`,
  tegn: `${word("?", 44, 48, 20, BLUE)}${word("!", 44, 48, 46, RED)}`,
  ordbok: `<path d="M14 10h34a4 4 0 0 1 4 4v36a4 4 0 0 1-4 4H18a6 6 0 0 1-6-6V12a2 2 0 0 1 2-2Z" fill="${GREEN}"/><path d="M12 48a6 6 0 0 1 6-6h34v8a4 4 0 0 1-4 4H18a6 6 0 0 1-6-6Z" fill="${PAPER}"/>${word("Å", 24, 36, 33, "#fff")}`,
  les: `${line("M10 14h32M10 25h18M10 36h12", 5, BLUE)}<circle cx="38" cy="36" r="12" fill="${PAPER}" stroke="${INK}" stroke-width="5"/>${line("M47 45l9 10", 6)}`,
  ord: `${bubble(16, 13, BLUE)}${word("Hi", 17, 31, 30, "#fff")}${line("M14 54h36", 4, GOLD)}`,
  spell: `${word("abc", 24, 32)}${line("M10 46h44", 5, GREEN)}`,
  setning: `${block(6, 16, 22, 13, BLUE, 6)}${block(32, 16, 26, 13, GOLD, 6)}${block(6, 35, 30, 13, RED, 6)}${block(40, 35, 18, 13, GREEN, 6)}`,
  maal: `<g transform="rotate(-24 32 32)">${block(3, 22, 58, 20, GOLD)}${line("M11 23v9M20 23v6M29 23v9M38 23v6M47 23v9M55 23v6", 3)}</g>`,
  kode: `${bead(18, 20, 10, RED)}${bead(46, 20, 10, BLUE)}${bead(18, 46, 10, GOLD)}<circle cx="46" cy="46" r="9" fill="none" stroke="${INK}" stroke-width="3" stroke-dasharray="4 4"/>`,
  eier: `<path d="M8 32L32 11l24 21v21a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2Z" fill="${RED}"/>${word("?", 30, 50, 32, "#fff")}`,
  perlesudoku: [RED, BLUE, GOLD, GOLD, RED, BLUE, BLUE, GOLD, RED].map((c, i) => bead(14 + (i % 3) * 18, 14 + Math.floor(i / 3) * 18, 7.5, i === 5 ? "#cdbfa8" : c)).join(""),
  kryssord: kryss(["", "A", "", "B"], BLUE),
  perlekoden: `${line("M4 40C16 14 48 14 60 40", 3)}${bead(12, 29, 8, RED)}${bead(28, 21, 8, GOLD)}${bead(45, 24, 8, BLUE)}${line("M22 45l-8 6 8 6M42 45l8 6-8 6", 4, GREEN)}`,
  turnmatta: `<path d="M5 53h54" stroke="#35937d" stroke-width="7" stroke-linecap="round"/><circle cx="32" cy="38" r="6.500" fill="${INK}"/>${line("M24 48L27 31M40 48L37 31", 5)}${line("M32 29v-9", 9, RED)}${line("M32 18L14 9M32 18L50 9", 6, BLUE)}`,
  glasset: `<path d="M15 9l4 43a4 4 0 0 0 4 4h18a4 4 0 0 0 4-4l4-43Z" fill="#fff" opacity=".75"/><path d="M17 33h30l-1.700 18a4 4 0 0 1-4 4H23a4 4 0 0 1-4-4Z" fill="#55bdb2"/><path d="M16 22h32l-1 11H17Z" fill="${GOLD}"/>${bead(33, 33, 7, RED)}${line("M15 9l4 43a4 4 0 0 0 4 4h18a4 4 0 0 0 4-4l4-43", 3.5)}`,
};
/** The picture for a card on the shelf; a page to read has the book. */
export const ukebilde = (id: string): string => `<svg class="sp-ukas__pic" viewBox="0 0 64 64" aria-hidden="true">${PICTURES[id] ?? PICTURES[id.startsWith("side-") ? "side" : "les"]}</svg>`;
export const harBilde = (id: string): boolean => id in PICTURES;
