/**
 * The pictures in Lesedetektiven (les.ts): four of a kind, alike but for what the text says, so
 * she has to go back and read. Plain shapes with their own colours, on a pale card in both lights.
 * Not decoration: a text has pictures only when choosing one is the answer.
 */
const svg = (inner: string) => `<svg viewBox="0 0 120 80" aria-hidden="true">${inner}</svg>`;
const each = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join("");

const COLOUR = { blå: "#2f62b8", rød: "#c8372d", grønn: "#3c8f4e", oransje: "#dd7a1c" };

const MOTIF = {
  stjerne: `<path d="M60 27l3.7 7.9 8.6 1-6.4 5.9 1.7 8.6-7.6-4.3-7.6 4.3 1.7-8.6-6.4-5.9 8.6-1z" fill="#fff"/>`,
  hjerte: `<path d="M60 51C48 42 48 31 54.5 30.500c3 0 4.5 1.8 5.5 4 1-2.2 2.5-4 5.5-4C72 31 72 42 60 51z" fill="#fff"/>`,
};
/** A mitten: its colour and what is on it. */
export const vott = (colour: "blå" | "rød", motif: keyof typeof MOTIF): string =>
  svg(`<path d="M43 60V27a17 17 0 0 1 34 0v6c3-6 13-8 15 0 1 6-7 14-15 18v9z" fill="${COLOUR[colour]}"/>${MOTIF[motif]}<rect x="40" y="60" width="40" height="13" rx="4" fill="#e9dfc9" stroke="#a5987a"/>`);

/** A small troll: the colour of its hair, its eyes and its teeth. */
export const troll = (hair: "grønn" | "oransje", eyes: number, teeth: number): string =>
  svg(`${each(9, (i) => `<path d="M${56 + i} 34L${20 + i * 10} ${i % 2 ? 5 : 12}L${52 + i * 2} 26z" fill="${COLOUR[hair]}" stroke="${COLOUR[hair]}" stroke-width="3" stroke-linejoin="round"/>`)}
    <ellipse cx="27" cy="46" rx="9" ry="12" fill="#c49a6c"/><ellipse cx="93" cy="46" rx="9" ry="12" fill="#c49a6c"/><ellipse cx="60" cy="47" rx="33" ry="29" fill="#d9b184"/>
    ${each(eyes, (i) => { const x = 60 + (i - (eyes - 1) / 2) * 17; return `<circle cx="${x}" cy="37" r="7" fill="#fff" stroke="#6b4a2a"/><circle cx="${x}" cy="38" r="3" fill="#22180f"/>`; })}
    <ellipse cx="60" cy="50" rx="8" ry="6" fill="#b97f55"/><path d="M42 59q18 14 36 0-4 14-18 14T42 59z" fill="#5b2320"/>
    ${each(teeth, (i) => `<rect x="${57 + (i - (teeth - 1) / 2) * 13}" y="63" width="6.5" height="7" rx="1" fill="#fff"/>`)}`);

/** A grey cat with white paws: a red collar or none, a white tip on its tail or not. */
export const katt = (collar: boolean, tip: boolean): string => {
  const g = "#7d858f", d = "#5b626b", w = "#fff";
  return svg(`<path d="M76 66C104 68 106 46 97 30" fill="none" stroke="${g}" stroke-width="8" stroke-linecap="round"/>${tip ? `<path d="M100.5 39Q100 34 97 30" fill="none" stroke="${w}" stroke-width="8" stroke-linecap="round"/>` : ""}
    <path d="M40 70c-2-22 8-34 20-34s24 14 22 34z" fill="${g}"/><path d="M36 9l3 16h34l3-16-12 8H48z" fill="${g}"/><circle cx="56" cy="27" r="18" fill="${g}"/>
    <circle cx="49.5" cy="25" r="2.6" fill="#1d2329"/><circle cx="62.5" cy="25" r="2.6" fill="#1d2329"/><path d="M53.5 31h5L56 34z" fill="#e79aa0"/><path d="M46 34H31M46 36l-14 4M66 34h15M66 36l14 4" stroke="${d}"/>
    ${collar ? `<path d="M43 43q13 8 26 0" fill="none" stroke="${COLOUR.rød}" stroke-width="5" stroke-linecap="round"/><circle cx="56" cy="50" r="3" fill="#e8b417"/>` : ""}
    <ellipse cx="49" cy="70" rx="8" ry="5" fill="${w}" stroke="${d}"/><ellipse cx="67" cy="70" rx="8" ry="5" fill="${w}" stroke="${d}"/>`);
};

const CROSS = { flagg: [80, 60], dam: [49, 60], tre: [72, 38], hus: [48, 26] } as const;
/** The treasure map: the pond and the flagpole along the bottom, the house and the big tree above; where the cross is. */
export const kart = (at: keyof typeof CROSS): string => {
  const [x, y] = CROSS[at];
  return svg(`<rect x="-60" width="240" height="80" fill="#dfe6bf"/><rect x="14" y="16" width="24" height="16" fill="#b8493c"/><path d="M11 17L26 6l15 11z" fill="#6d3a2c"/><rect x="23" y="23" width="6" height="9" fill="#f2e3c4"/>
    <rect x="69" y="18" width="6" height="13" fill="#7a5230"/><circle cx="72" cy="14" r="12" fill="#3c8f4e"/>
    <ellipse cx="25" cy="60" rx="18" ry="10" fill="#5fa3d6"/><path d="M15 59q4-3 8 0t8 0" fill="none" stroke="#fff" stroke-width="1.5"/>
    <path d="M100 70V42" stroke="#555" stroke-width="2.5"/><path d="M101 43l14 5-14 5z" fill="#2f62b8"/>
    <path d="M${x - 5} ${y - 5}l10 10m0-10l-10 10" stroke="#c8172d" stroke-width="4" stroke-linecap="round"/>`);
};

const paw = (x: number, y: number, rx: number, ry: number) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#5f7690"/>`;
/** One hop: the two big hind prints ahead, the small ones close behind them; a long way to the next hop. */
const hop = (x: number, way: 1 | -1) => paw(x + way * 9, 31, 8, 4.5) + paw(x + way * 9, 49, 8, 4.5) + paw(x - way * 5, 42, 3.6, 2.7) + paw(x - way * 14, 38, 3.6, 2.7);
/** Tracks in snow: a hare that hops to the right or the left, a fox's straight line, a pair of boots. */
export const spor = (who: "hare mot høyre" | "hare mot venstre" | "rev" | "støvler"): string =>
  svg(`<rect x="-60" width="240" height="80" fill="#f4f8fc"/>${who === "rev" ? each(8, (i) => paw(11 + i * 14, 40, 3.6, 3))
    : who === "støvler" ? each(5, (i) => { const x = 14 + i * 23, y = i % 2 ? 50 : 30; return paw(x, y, 7, 4) + `<rect x="${x - 13}" y="${y - 3}" width="5" height="6" rx="2" fill="#5f7690"/>`; })
    : each(2, (i) => hop(30 + i * 60, who === "hare mot høyre" ? 1 : -1))}`);

const BODY = {
  sol: (x: number, y: number) => `${each(12, (i) => `<path d="M${x} ${y - 14}v-5" transform="rotate(${i * 30} ${x} ${y})" stroke="#eda51a" stroke-width="2.5" stroke-linecap="round"/>`)}<circle cx="${x}" cy="${y}" r="12" fill="#f6bd2f"/>`,
  jord: (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="8.5" fill="#2f73c4"/><path d="M${x - 5} ${y - 4}q4-3 6 0t-2 5-4-5zM${x + 1} ${y + 3}q4-2 4 1t-4 2z" fill="#4da35c"/>`,
  måne: (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="4.5" fill="#9aa1aa" stroke="#6d747d"/>`,
};
/** The sun, the earth and the moon, each with its name: which stand where along a line, and one that can stand above it. */
export const himmel = (order: readonly (keyof typeof BODY)[], above?: keyof typeof BODY): string =>
  svg(order.map((b, i) => { const x = [21, 62, 101][i], y = b === above ? 14 : 38; return BODY[b](x, y) + `<text x="${x}" y="${b === above ? 30 : 68}" text-anchor="middle" font-size="9" font-family="Lexend, sans-serif" fill="#14223b">${b}</text>`; }).join(""));
