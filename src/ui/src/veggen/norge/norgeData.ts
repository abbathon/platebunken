/**
 * Norway's fifteen counties: what the map, the cards and «Finn fylket» say of them.
 *
 * Names: inndelingslova § 29 (https://lovdata.no/dokument/NL/lov/2001-06-15-70), read 2026-12-29, all of the
 * official ones and in the law's order; the map's own labels are inflected («Romssa fylka») and are not used.
 * Facts: Store norske leksikon, the article named by each, read 2026-12-29 and said in our own words. Inhabitants:
 * the same encyclopedia's rounded figures for 2026, in the county's own article.
 *
 * The map (fylker.topo.json, vann.topo.json): © Kartverket, CC BY 4.0, simplified to about a kilometre by us. The
 * counties are «Administrative enheter fylker» cut along the coast of N2000, the lakes N2000's over 20 km²; both
 * fetched 2026-12-29. Made with mapshaper, in UTM 33: «-simplify visvalingam weighted interval=1000 keep-shapes
 * -filter-islands min-area=2000000», and 500 m for the lakes (docs/research/43-norway-geography-mode.md, §4).
 *
 * No county may be asked for by something it shares: Mjøsa lies in two, and «størst» depends on Svalbard (§5).
 */
export type Landsdel = "Østlandet" | "Sørlandet" | "Vestlandet" | "Trøndelag" | "Nord-Norge";

export interface Fylke {
  /** The county's number, as text: "03". The key of its shape on the map. */
  nr: string;
  /** Its official names; the first is the Norwegian one. */
  names: readonly [string, ...string[]];
  /** The last of its names is Kven; the others after the first are Sami. */
  kvensk?: true;
  del: Landsdel;
  /** What the land is like there, in one line of our own. */
  fact: string;
  /** Where that was read. */
  source: string;
  /** Inhabitants in 2026, rounded. */
  people: number;
  /** The counties whose land touches this one's, by number. */
  next: readonly string[];
  /** Two counties until this year: grown-ups and books still say their names. */
  before?: { year: number; names: readonly [string, string] };
}

export const READ = "2026-12-29";
const SNL = "https://snl.no/";

export const FYLKER: readonly Fylke[] = [
  { nr: "31", names: ["Østfold"], del: "Østlandet", people: 320_000, next: ["32"],
    fact: "Glomma er Norges lengste elv. Her i Østfold renner den ut i havet.", source: `${SNL}Glomma` },
  { nr: "03", names: ["Oslo"], del: "Østlandet", people: 730_000, next: ["32", "33"],
    fact: "To tredeler av Oslo er ikke by, men skog og åser.", source: `${SNL}Oslo` },
  { nr: "32", names: ["Akershus"], del: "Østlandet", people: 750_000, next: ["03", "31", "33", "34"],
    fact: "I innsjøen Øyeren har Glomma laget mange øyer av sand. Det kalles et delta.", source: `${SNL}Øyeren` },
  { nr: "34", names: ["Innlandet", "Sisdajve"], del: "Østlandet", people: 380_000, next: ["15", "32", "33", "46", "50"], before: { year: 2020, names: ["Hedmark", "Oppland"] },
    fact: "Innlandet er det eneste fylket uten kyst.", source: `${SNL}Innlandet` },
  { nr: "33", names: ["Buskerud"], del: "Østlandet", people: 270_000, next: ["03", "32", "34", "39", "40", "46"],
    fact: "Tyrifjorden heter fjord, men er en innsjø.", source: `${SNL}Tyrifjorden` },
  { nr: "39", names: ["Vestfold"], del: "Østlandet", people: 260_000, next: ["33", "40"],
    fact: "Utenfor kysten av Vestfold ligger det mer enn tusen øyer.", source: `${SNL}Vestfold` },
  { nr: "40", names: ["Telemark"], del: "Østlandet", people: 180_000, next: ["11", "33", "39", "42", "46"],
    fact: "Fra fjellet Gaustatoppen kan du se helt til Jotunheimen og Oslomarka når det er klart.", source: `${SNL}Gaustatoppen` },
  { nr: "42", names: ["Agder"], del: "Sørlandet", people: 320_000, next: ["11", "40"], before: { year: 2020, names: ["Aust-Agder", "Vest-Agder"] },
    fact: "Spissen av Lindesnes er det sørligste punktet i Norge når vi ikke regner med øyene.", source: `${SNL}Lindesnes` },
  { nr: "11", names: ["Rogaland"], del: "Vestlandet", people: 510_000, next: ["40", "42", "46"],
    fact: "Fjellet Preikestolen er flatt på toppen og stuper 604 meter rett ned mot Lysefjorden.", source: `${SNL}Preikestolen` },
  { nr: "46", names: ["Vestland"], del: "Vestlandet", people: 660_000, next: ["11", "15", "33", "34", "40"], before: { year: 2020, names: ["Hordaland", "Sogn og Fjordane"] },
    fact: "Her ligger Sognefjorden, Norges lengste og dypeste fjord. Den er over 200 km lang.", source: `${SNL}Sognefjorden` },
  { nr: "15", names: ["Møre og Romsdal"], del: "Vestlandet", people: 270_000, next: ["34", "46", "50"],
    fact: "Geirangerfjorden står på verdensarvlista: steder hele verden skal ta vare på.", source: `${SNL}Geirangerfjorden` },
  { nr: "50", names: ["Trøndelag", "Trööndelage"], del: "Trøndelag", people: 490_000, next: ["15", "18", "34"], before: { year: 2018, names: ["Sør-Trøndelag", "Nord-Trøndelag"] },
    fact: "Trondheimsfjorden er omtrent 130 km lang. Bare to fjorder i Norge er lengre.", source: `${SNL}Trondheimsfjorden` },
  { nr: "18", names: ["Nordland", "Nordlánnda", "Nordlánda", "Nordlaante"], del: "Nord-Norge", people: 240_000, next: ["50", "55"],
    fact: "Polarsirkelen går gjennom Nordland. Nord for den er det midnattssol om sommeren.", source: `${SNL}polarsirkel` },
  { nr: "55", names: ["Troms", "Romsa", "Tromssa"], kvensk: true, del: "Nord-Norge", people: 170_000, next: ["18", "56"],
    fact: "Her ligger Senja, den nest største øya i Norge når vi ikke regner med Svalbard.", source: `${SNL}Senja` },
  { nr: "56", names: ["Finnmark", "Finnmárku", "Finmarkku"], kvensk: true, del: "Nord-Norge", people: 75_000, next: ["55"],
    fact: "Finnmark er det eneste fylket som grenser til Russland.", source: `${SNL}Finnmark` },
];

const BY = new Map(FYLKER.map((f) => [f.nr, f]));
export const fylke = (nr: string): Fylke | null => BY.get(nr) ?? null;
export const navn = (nr: string): string => BY.get(nr)?.names[0] ?? "";

/** Not a county, and never a wrong answer. */
export const SVALBARD = { key: "svalbard", name: "Svalbard", is: "Svalbard er en del av Norge, men ikke et fylke. Øyene ligger mye lenger nord enn på kartet her.", source: `${SNL}Svalbard` } as const;

export const KREDITT = "Kart: © Kartverket (CC BY 4.0), forenklet av Platebunken";
