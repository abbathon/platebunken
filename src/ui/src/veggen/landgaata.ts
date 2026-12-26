/**
 * «Landgåta»: which country is it? Four clues, one at a time, and she may guess whenever she likes (note 30, §2.6). A clue is a rule
 * that is true or not of every country in the world, so a riddle can be proven: when all its clues are read, one country is left, and each
 * of them took somebody away. What a rule cannot say for certain of a country (close to the limit, or a matter of whom one asks) is
 * `null`, and then that country is still in the running.
 *
 * A guess that fits all she has read so far is a good guess, and costs nothing: she gets the next clue. One that does not fit is told
 * which clue it breaks. Pure (landgaata.test.ts); klodenFinn.ts plays it. The figures and names are verdenLand.ts, the borders verdenGrenser.ts.
 */
import type { Game, Question, Rng } from "./spill/engine.ts";
import { FINN_LEVELS } from "./finnLandet.ts";
import { capital as stor, list } from "./klodeOrd.ts";
import { veiMellom, videre } from "./naboveien.ts";
import { DOUBT, NEIGHBOURS } from "./verdenGrenser.ts";
import { LAND, type Land } from "./verdenLand.ts";

/** Those that can be the answer or a wrong guess: countries of their own. */
const ALLE: readonly Land[] = LAND.filter((l) => l.cc && !l.area_note);
const BY = new Map(ALLE.map((l) => [l.cc!, l])), NORGE = BY.get("no")!;
/** They lie in two parts of the world, or one may say so: never told where they are. */
const TO_DELER = new Set(["ru", "tr", "eg", "kz", "ge", "az", "am", "cy", "id", "tt"]);
/** The capital is a matter of whom one asks (note 31, §4). */
const HOVEDSTAD_TVIL = new Set(["za", "bo", "nl", "gq", "lk", "tz", "bi", "ci", "bj", "il", "ps", "sz", "my", "me"]);
/** Whether these two meet depends on a far-off piece or on whom one asks. */
const PAR_TVIL = new Set(["es-ma", "cu-us", "es-gb", "cy-gb", "br-fr", "fr-sr", "fr-nl", "ca-dk", "dj-so", "ma-mr", "al-rs", "af-in"]), itvil = (a: string, b: string) => PAR_TVIL.has(a < b ? `${a}-${b}` : `${b}-${a}`);
/** Never named in a clue: who they border on is a grown-up's quarrel just now. */
const IKKE_NEVNT = new Set(["ru", "by", "il", "ps", "xk", "kp", "sy"]);
/** Many speak it there, though it is not among the languages we give. */
const SPRÅK_TVIL: Readonly<Record<string, readonly string[]>> = { spansk: ["us", "bz", "ad", "ph", "ma"], arabisk: ["il", "td", "er", "ir", "tr", "ml", "ne", "ng", "ss", "tz", "sn"], portugisisk: ["lu", "uy", "py", "in"], tysk: ["it", "dk", "pl", "hu", "ro", "cz", "nl", "fr", "na"] };

/** What we know of them in a line, without the name. Each says no more than the checked fact in verdenLand.ts. */
export const FAKTA: Readonly<Record<string, string>> = {
  au: "Nebbdyret lever i dette landet. Det legger egg, men er et pattedyr.", at: "Alpene dekker mer enn halvparten av landet.", be: "Både Tintin og smurfene kommer fra dette landet.",
  bo: "Innsjøen Titicaca ligger på grensen til et naboland, 3812 meter over havet.", br: "Omtrent halvparten av landet er Amazonas, en kjempestor regnskog.", kh: "I dette landet er det mange gamle templer på et sted som heter Angkor.",
  ca: "Bare ett land i verden er større.", cl: "Landet er smalt, men over 4000 kilometer langt.", cn: "Pandaen lever i dette landet og spiser nesten bare bambus.", co: "Omtrent én av ti arter som finnes i verden, finnes i dette landet.",
  cr: "Dovendyret lever i dette landet, og mer enn halve landet er skog.", hr: "Langs kysten ligger det mange øyer, holmer og skjær.", cu: "Bikolibrien lever i dette landet. Den er en fugl som bare veier to gram.", cz: "Ordet «robot» kommer fra språket i dette landet.",
  dk: "Landet har over 400 øyer med navn.", ec: "Galápagosøyene hører til landet. Der lever det kjempestore skilpadder.", et: "Mange tror at folk drakk kaffe aller først i dette landet.", fj: "Landet består av over 800 øyer og holmer.",
  fi: "Landet blir kalt «De tusen sjøers land».", fr: "Landet blir kalt «Sekskanten», for det er formen det har på kartet.", de: "Skikken med å pynte juletre kommer fra dette landet.", gr: "Landet har over 2000 øyer. Det bor folk på rundt 200 av dem.",
  hu: "Rubiks kube ble funnet opp av en arkitekt fra dette landet.", is: "I dette landet er det omkring 150 vulkaner.", in: "Over halvparten av alle ville tigre lever i dette landet.", id: "Komodovaranen lever i dette landet. Det er en øgle som blir over to meter lang.",
  ie: "I dette landet finnes det ingen ville slanger.", it: "Landet har flere aktive vulkaner. To av dem heter Etna og Vesuv.", jm: "Reggae er en slags musikk som kommer fra dette landet.", jp: "I dette landet bader ville aper i varme kilder om vinteren.",
  ke: "I dette landet lever det ville løver, elefanter, sjiraffer og hyener.", kr: "Folk i dette landet har et eget alfabet. Det heter hangul.", mg: "Dyrene som heter lemurer, kommer fra dette landet.", mx: "Hver høst flyr monarksommerfugler til dette landet, helt fra Canada.",
  mn: "Omtrent en tredel av landet er en ørken som heter Gobi.", np: "Fjellet Mount Everest ligger på grensen til et naboland.", nl: "En stor del av landet ligger lavere enn havet.", nz: "Kivien er nasjonalfuglen i dette landet, men den kan ikke fly.",
  ng: "I dette landet finnes det flere hundre forskjellige språk.", no: "Landet har mer enn 200 000 øyer, holmer og skjær.", pe: "Poteten kommer fra fjellene i dette landet og landene rundt.", ph: "Landet består av over 7000 øyer.", pl: "Flere hundre ville bisoner lever i en skog i dette landet.",
  pt: "Omtrent halvparten av all kork i verden kommer fra dette landet.", rw: "Gorillaer lever i fjellskogen i dette landet.", vn: "I dette landet er det en hule så stor at det vokser høye trær inni den.", za: "I dette landet bor det pingviner på en strand.",
  zw: "Victoriafallene, en kjempestor foss, ligger på grensen til et naboland.", es: "Det høyeste fjellet i landet er en vulkan.", se: "Mer enn halvparten av landet er skog.", ch: "Landet har fire offisielle språk.", th: "Humleflaggermusen lever i dette landet. Den veier ikke mer enn to gram.",
  tr: "En av byene i dette landet ligger i to verdensdeler.", ua: "I dette landet dyrker de mange solsikker og lager olje av frøene.", eg: "Elva Nilen renner gjennom hele landet og ut i Middelhavet.", gb: "Landet består av fire deler, og hver har sitt eget navn.",
  tz: "Fjellet Kilimanjaro ligger i dette landet.", us: "I dette landet er det en kløft som er 447 kilometer lang.", ls: "Landet ligger helt inne i et annet land.",
};
/** Of whom else the fact is just as true, as far as a child may well know. It only decides what is said to a guess: «Det kunne vært …». */
export const OGSÅ: Readonly<Record<string, readonly string[]>> = {
  at: ["ch", "li"], bo: ["pe"], br: ["pe"], ch: ["sg"], co: ["br"], cr: ["pa", "br", "co", "pe", "ve", "gy", "sr", "hn"], dk: ["no", "se", "fi", "gr", "gb", "ca", "jp", "id", "ph"],
  es: ["is", "jp", "mx", "tz", "tr", "ec", "ke", "ir", "ru", "ph", "bo", "cm", "am", "rw", "gt", "kr", "pt", "cl"], fj: ["ph", "id", "jp", "mv"], hr: ["no", "se", "fi", "gr", "gb", "ca", "cl", "dk"], ie: ["is", "nz"],
  ke: ["tz", "za", "bw", "na", "zw", "zm", "ug", "et", "mz"], kr: ["kp"], ls: ["va", "sm"], ng: ["id", "pg", "in", "cm", "us", "cd"], np: ["cn"], pe: ["bo"], ph: ["id", "jp"], pl: ["by", "ca", "ru"], rw: ["ug", "cd"],
  se: ["fi", "jp", "kr", "si", "pa", "cr", "br", "ee", "lv", "co", "pe"], th: ["mm"], tr: ["kz"], ua: ["ru", "ar", "cn", "tr", "kz", "hu", "bg", "ro", "fr", "es"], za: ["na", "ar", "cl", "nz", "au", "pe", "ec"], zw: ["zm"],
};
/** What the fact has said already: no clue after it says it once more. */
const SAGT: Readonly<Record<string, string>> = { ca: "areal", ls: "naboer", ph: "øy", fj: "øy" };
/** A road over or under the sea is no border here, but in «Naboveien» she may drive it: how many neighbours these have is not asked about. */
const HAR_VEI = (cc: string) => videre(cc).length > NEIGHBOURS[cc]!.length;
const TALL = ["ingen", "ett", "to", "tre", "fire", "fem", "seks", "sju", "åtte", "ni", "ti"];

/** One clue: what it says, of whom it is true, what to say of one it is not true of, and which countries it names (they stand on the globe). */
export interface Spor { tekst: string; sant(l: Land): boolean | null; nei(l: Land): string; navn: readonly string[]; /** Where `sant` cannot say: what the figures say all the same. For how good a riddle is, never for what she is told. */ vel?(l: Land): boolean }
/** Over a limit, under it, or too near to say. */
const over = (x: number, grense: number, slakk = 1.2): boolean | null => (x > grense * slakk ? true : x < grense / slakk ? false : null);
const ikke = (b: boolean | null) => (b === null ? null : !b);
/** Ukraina: how many live there just now nobody knows for certain, and it is near a limit. */
const folk = (l: Land) => (l.cc === "ua" ? null : l.people?.n ?? null), tall = (x: number | null, f: (n: number) => boolean | null) => (x === null ? null : f(x));
const forbokstav = (navn: string) => navn.normalize("NFC")[0]!.toUpperCase();

/** A clue that holds the country up against Norge: Norge itself is not it, however near the limit. */
const mot = (s: Spor): Spor => ({ ...s, sant: (l) => (l.cc === "no" ? false : s.sant(l)), nei: (l) => (l.cc === "no" ? `${s.tekst.slice(0, -1)}, så det kan ikke være Norge selv.` : s.nei(l)) });
/** A clue from its few words in the question: "nabo:fr", "del:Asia". The same words always make the same clue. */
export function spor(ord: string): Spor {
  const [slag, hva = ""] = ord.split(":") as [string, string?], uten = { navn: [] as string[] };
  switch (slag) {
    case "fakta": return { ...uten, tekst: FAKTA[hva]!, sant: (l) => (l.cc === hva || OGSÅ[hva]?.includes(l.cc!) ? true : null), nei: () => "" };
    case "del": return { ...uten, tekst: `Landet ligger i ${hva}.`, sant: (l) => (TO_DELER.has(l.cc!) || (l.cc === "fr" && hva !== l.continent) ? null : l.continent === hva), vel: (l) => l.continent === hva, nei: (l) => `${l.name} ligger i ${l.continent}, ikke i ${hva}.` };
    case "nabo": { const n = BY.get(hva)!; return { tekst: `Landet grenser til ${n.name}.`, navn: [hva], sant: (l) => (l.cc === hva ? false : NEIGHBOURS[hva]!.includes(l.cc!) ? true : itvil(hva, l.cc!) ? null : false), vel: () => false,
      nei: (l) => (l.cc === hva ? `Landet grenser til ${n.name}, så det kan ikke være ${n.name} selv.` : veiMellom(hva, l.cc!) ? `${veiMellom(hva, l.cc!)} Men landene ligger ikke inntil hverandre.` : `${l.name} grenser ikke til ${n.name}.`) }; }
    case "øy": return { ...uten, tekst: "Landet har ingen naboland. Det er hav på alle kanter.", sant: (l) => (DOUBT.has(l.cc!) ? null : NEIGHBOURS[l.cc!]!.length === 0), vel: (l) => NEIGHBOURS[l.cc!]!.length === 0, nei: (l) => `${l.name} har naboland.` };
    case "naboer": { const n = Number(hva); return { ...uten, tekst: n === 1 ? "Landet har bare ett naboland." : `Landet har ${TALL[n]} naboland.`, sant: (l) => (DOUBT.has(l.cc!) || HAR_VEI(l.cc!) ? null : NEIGHBOURS[l.cc!]!.length === n), vel: (l) => NEIGHBOURS[l.cc!]!.length === n, nei: (l) => { const k = NEIGHBOURS[l.cc!]!.length; return `${l.name} har ${TALL[k] ?? k} naboland.`; } }; }
    case "sør": return { ...uten, tekst: "Hovedstaden ligger sør for ekvator.", sant: (l) => (l.capitalAt && Math.abs(l.capitalAt[1]) > 1 ? l.capitalAt[1] < 0 : null), nei: () => "Hovedstaden der ligger nord for ekvator." };
    case "folk": return hva === "få" ? mot({ ...uten, tekst: "Det bor færre folk der enn i Norge.", sant: (l) => tall(folk(l), (n) => ikke(over(n, folk(NORGE)!))), nei: () => "Det bor flere folk der enn i Norge." })
      : hva === "hundre" ? { ...uten, tekst: "Det bor over 100 millioner mennesker der.", sant: (l) => tall(folk(l), (n) => over(n, 100e6, 1.05)), nei: () => "Så mange bor det ikke der." }
      : mot({ ...uten, tekst: "Det bor mer enn fem ganger så mange mennesker der som i Norge.", sant: (l) => tall(folk(l), (n) => over(n, 5 * folk(NORGE)!)), nei: () => "Så mange bor det ikke der." });
    case "areal": return hva === "lite" ? mot({ ...uten, tekst: "Landet er mindre enn Norge.", sant: (l) => tall(l.area, (n) => ikke(over(n, NORGE.area!, 1.25))), nei: (l) => `${l.name} er større enn Norge.` })
      : hva === "kjempe" ? mot({ ...uten, tekst: "Landet er mer enn ti ganger så stort som Norge.", sant: (l) => tall(l.area, (n) => over(n, 10 * NORGE.area!, 1.1)), nei: (l) => `${l.name} er ikke så stort.` })
      : mot({ ...uten, tekst: "Landet er større enn Norge.", sant: (l) => tall(l.area, (n) => over(n, NORGE.area!, 1.25)), nei: (l) => `${l.name} er mindre enn Norge.` });
    case "språk": return { ...uten, tekst: `Språket der er ${hva}.`, sant: (l) => (l.languages.includes(hva) ? (l.languages.length === 1 ? true : null) : SPRÅK_TVIL[hva]?.includes(l.cc!) ? null : false), nei: (l) => `Der snakker de ${list(l.languages)}, ikke ${hva}.` };
    case "euro": return { ...uten, tekst: "Pengene der heter euro.", sant: (l) => (l.currency === null ? null : l.currency === "euro"), nei: (l) => `Pengene der er ${l.currency}.` };
    case "hovedstad": return { ...uten, tekst: `Navnet på hovedstaden begynner på ${hva}.`, sant: (l) => (l.cc === "nr" ? false : !l.capital || HOVEDSTAD_TVIL.has(l.cc!) ? null : forbokstav(l.capital) === hva), nei: (l) => (l.cc === "nr" ? `${l.name} har ingen offisiell hovedstad.` : `Hovedstaden der heter ${l.capital}.`) };
    case "navn": return { ...uten, tekst: `Navnet på landet begynner på ${hva}.`, sant: (l) => forbokstav(l.name) === hva, nei: (l) => `${l.name} begynner på ${forbokstav(l.name)}.` };
  }
  throw new Error(`no such clue: ${ord}`);
}
/** Every country that may still be the one, when these clues are read. */
export const igjen = (ord: readonly string[]): Land[] => { const s = ord.map(spor); return ALLE.filter((l) => s.every((x) => x.sant(l) !== false)); };

/** Whose capital a child may know the first letter of: the forty that «Finn landet» asks for, and Havanna. */
const KJENTE: ReadonlySet<string> = new Set([...FINN_LEVELS[1], ...FINN_LEVELS[2], ...FINN_LEVELS[3], "cu"]);
/** All that can be said of a country, by the place it can have in a riddle. */
function kan(l: Land): Record<string, string[]> {
  const cc = l.cc!, naboer = NEIGHBOURS[cc]!, ja = (o: string) => spor(o).sant(l) === true, av = (...o: string[]) => o.filter(ja), kjent = naboer.filter((n) => !IKKE_NEVNT.has(n));
  return {
    fakta: FAKTA[cc] ? [`fakta:${cc}`] : [], del: av(`del:${l.continent}`), nabo: kjent.map((n) => `nabo:${n}`), øy: av("øy"),
    antall: naboer.length && naboer.length <= 10 ? av(`naboer:${naboer.length}`) : [], stort: av("folk:få", "folk:mange", "folk:hundre", "areal:lite", "areal:stort", "areal:kjempe"), sør: av("sør"),
    språk: ["spansk", "arabisk", "portugisisk", "tysk"].flatMap((s) => av(`språk:${s}`)), euro: av("euro"),
    hovedstad: l.capital && KJENTE.has(cc) ? av(`hovedstad:${forbokstav(l.capital)}`) : [], navn: [`navn:${forbokstav(l.name)}`],
  };
}
/** Which kinds of clue stand in each place. The last ones say most. */
const OPPSKRIFT: Readonly<Record<1 | 2 | 3, readonly (readonly string[])[]>> = {
  1: [["fakta"], ["del", "sør", "stort"], ["nabo", "nabo", "øy", "antall", "stort", "del"], ["navn", "hovedstad", "nabo"]],
  2: [["del", "stort"], ["stort", "sør", "euro", "språk", "antall", "øy"], ["nabo", "nabo", "øy", "antall", "stort", "del"], ["hovedstad", "nabo", "navn"]],
  3: [["stort", "antall", "øy"], ["språk", "euro", "antall", "sør", "stort", "del"], ["nabo", "del", "fakta", "stort"], ["hovedstad", "nabo", "navn"]],
};
/** Who can be the answer: those with a fact among the best known, then the forty, then the whole world as far as we have a fact. */
export const SVAR: Readonly<Record<1 | 2 | 3, readonly string[]>> = {
  1: [...FINN_LEVELS[1], ...FINN_LEVELS[2]].filter((cc) => FAKTA[cc]),
  2: [...FINN_LEVELS[1], ...FINN_LEVELS[2], ...FINN_LEVELS[3]].filter((cc) => cc !== "ma" && cc !== "no"),
  3: Object.keys(FAKTA).filter((cc) => cc !== "no"),
};
export const GÅTE_LEVELS = ["Noe landet er kjent for", "Størrelse og naboer", "Hele verden"] as const;

const KAN = new Map<string, Record<string, string[]>>();
/** Four clues that end with one country, each with something to say. Null: this throw did not work. */
export function lagGåte(cc: string, level: 1 | 2 | 3, r: Rng): string[] | null {
  let av = KAN.get(cc); if (!av) KAN.set(cc, (av = kan(BY.get(cc)!)));
  const ut: string[] = [], av2 = av, velg = (slag: readonly string[]) => slag.flatMap((s) => av2[s]!).filter((o) => !ut.includes(o) && !(SAGT[cc] && o.startsWith(SAGT[cc]) && ut.includes(`fakta:${cc}`)));
  /** Still possible: as it can be proven, and as she would see it, who does not know what is in doubt. A clue must take away one of both. */
  let igjen = ALLE, vel = ALLE;
  for (const [k, slag] of OPPSKRIFT[level].entries()) {
    let valg = velg(slag);
    // Sverige is neither large nor small, and has a bridge: where nothing else can be said, its part of the world can, and then a neighbour.
    const nød = !valg.length && k < 2; if (nød) valg = velg(k ? ["nabo"] : ["del"]);
    if (!valg.length) return null;
    const o = r.pick(valg), s = spor(o), nå = igjen.filter((l) => s.sant(l) !== false), nåVel = vel.filter((l) => s.sant(l) ?? s.vel?.(l) ?? true); ut.push(o);
    // A fact is for her, and says nothing certain of the others. Every other clue takes somebody away, and it is not over before the last.
    if (!o.startsWith("fakta") && (nå.length >= igjen.length || nåVel.length >= vel.length)) return null;
    if (k < 3 ? nå.length < (k === 2 ? 2 : nød ? 3 : 4) : nå.length !== 1) return null;
    igjen = nå; vel = nåVel;
  }
  return ut;
}

/** The game. A question's `prompt` is its clues in few words: spor() makes the sentences. */
export function landgåta(): Game {
  const lag = (level: 1 | 2 | 3, r: Rng): Question => { for (let k = 0; k < 400; k++) { const cc = r.pick(SVAR[level]), g = lagGåte(cc, level, r); if (g) return { kind: "type", prompt: g.join(" "), answer: cc, about: `gåte ${cc}` }; } throw new Error("no riddle"); };
  return { id: "landgaata", subject: "samfunnsfag", name: "Landgåta", about: "Les ledetrådene, og finn landet på kloden", levels: [1, 2, 3], steps: true, size: 5, make: (level, r) => lag(level as 1 | 2 | 3, r) };
}
/** The clues of a question, in words. */
export const sporene = (q: Question): Spor[] => q.prompt.split(" ").map(spor);
/**
 * What a guess is, when she has read `lest` clues. "riktig"; "brudd": it breaks a clue she has read, the first of them; "kanskje": it breaks none of them, and is still not the one.
 * `passer`: we know that all she has read is true of it. Of a fact we do not know that, for most countries, and must not say that it could have been.
 */
export function dømGåte(q: Question, l: Land, lest: number): { hva: "riktig" } | { hva: "brudd"; nr: number; nei: string } | { hva: "kanskje"; passer: boolean } {
  if (q.kind === "type" && l.cc === q.answer) return { hva: "riktig" };
  const s = sporene(q).slice(0, lest), nr = s.findIndex((x) => x.sant(l) === false);
  return nr < 0 ? { hva: "kanskje", passer: s.every((x) => x.sant(l) === true) } : { hva: "brudd", nr, nei: s[nr]!.nei(l) };
}
