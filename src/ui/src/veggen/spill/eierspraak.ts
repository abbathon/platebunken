/**
 * Hvem eier hva?, the words: what the friends can have, and every way a clue can be said. All of it is read by a person
 * (the list is made by a script from `si`), so a thing carries the forms it needs and nothing is put together by rule
 * where Norwegian has none. Nobody is "han" or "hun", and no name ends in s.
 */
import { groupOf, type Form, type Utsagn } from "./eierlogikk.ts";

/** `ord` stands in the table, `u` after the verb («har katt»), `b` is the one we know («katten»). */
export interface Ting { id: string; ord: string; u: string; b: string }
/** A property a thing has, or has not. One that is in neither list is a thing one could argue about: then nobody says it. */
export interface Egen { sies: string; ja: string[]; nei: string[] }
type En = (x: Ting) => string;
type To = (x: Ting, y: Ting) => string;
/** One kind of thing to have. The first four are what is said about someone; `om` are sentences that begin with the thing. */
export interface Slag {
  id: string; navn: string;
  /** After the names: «har hvert sitt dyr». */
  hver: string;
  ting: Ting[]; er: En; ikke: En; verken: To; enten: To;
  om: { er?: ((x: Ting, p: string) => string)[]; ikke?: ((x: Ting, p: string) => string)[]; verken?: ((x: Ting, p: string, q: string) => string)[]; enten?: ((x: Ting, p: string, q: string) => string)[];
    /** «Sykkelen til Ada er verken rød eller blå.» */
    verkenTo?: ((x: Ting, y: Ting, p: string) => string)[]; entenTo?: ((x: Ting, y: Ting, p: string) => string)[] };
  egen: Egen[];
  /** Said of a place in the line: «Hus 2 er rødt». Only the colours of the houses, the tents and the boats. */
  sted?: { er: En; ikke: En; verken: To; enten: To; egen: (e: Egen) => string };
}
export const stor = (s: string) => s[0].toLocaleUpperCase("nb") + s.slice(1);
const t = (id: string, u: string, b: string, ord = id): Ting => ({ id, ord, u, b });

// ── colours ─────────────────────────────────────────────────────────
interface Farge { id: string; /** et rødt hus */ et: string; /** den røde */ e: string; /** «samme farge som …» */ som: string }
const FARGER: Farge[] = [
  { id: "rød", et: "rødt", e: "røde", som: "et modent jordbær" },
  { id: "blå", et: "blått", e: "blå", som: "himmelen på en fin dag" },
  { id: "grønn", et: "grønt", e: "grønne", som: "gresset om sommeren" },
  { id: "gul", et: "gult", e: "gule", som: "en sitron" },
  { id: "svart", et: "svart", e: "svarte", som: "kull" },
  { id: "hvit", et: "hvitt", e: "hvite", som: "nysnø" },
];
const e = (x: Ting) => FARGER.find((f) => f.id === x.id)!.e;
const somEgen = (sies: (som: string) => string): Egen[] => FARGER.map((f) => ({ sies: sies(f.som), ja: [f.id], nei: FARGER.filter((o) => o !== f).map((o) => o.id) }));

/** Something she can have in six colours: «sykkel», «sykkelen», «en sykkel». All of these are "en" words, or go as one. */
function farget(id: string, navn: string, en: string, den: string): Slag {
  return {
    id, navn, hver: `har hver sin ${en}`, ting: FARGER.map((f) => t(f.id, `${f.id} ${en}`, `den ${f.e} ${den}`)),
    er: (x) => `har ${x.id} ${en}`, ikke: (x) => `har ikke ${x.id} ${en}`,
    verken: (x, y) => `har verken ${x.id} eller ${y.id} ${en}`, enten: (x, y) => `har enten ${x.id} eller ${y.id} ${en}`,
    om: {
      er: [(x, p) => `${stor(den)} til ${p} er ${x.id}.`],
      ikke: [(x, p) => `${stor(den)} til ${p} er ikke ${x.id}.`],
      verken: [(x, p, q) => `${stor(x.b)} tilhører verken ${p} eller ${q}.`],
      enten: [(x, p, q) => `${stor(x.b)} tilhører enten ${p} eller ${q}.`],
      verkenTo: [(x, y, p) => `${stor(den)} til ${p} er verken ${x.id} eller ${y.id}.`],
      entenTo: [(x, y, p) => `${stor(den)} til ${p} er enten ${x.id} eller ${y.id}.`],
    },
    egen: somEgen((som) => `har en ${en} med samme farge som ${som}`),
  };
}

// ── things ──────────────────────────────────────────────────────────
const tilhører = {
  er: [(x: Ting, p: string) => `${stor(x.b)} tilhører ${p}.`], ikke: [(x: Ting, p: string) => `${stor(x.b)} tilhører ikke ${p}.`],
  verken: [(x: Ting, p: string, q: string) => `${stor(x.b)} tilhører verken ${p} eller ${q}.`], enten: [(x: Ting, p: string, q: string) => `${stor(x.b)} tilhører enten ${p} eller ${q}.`],
};
/** A verb, the thing, and what comes after: «har brunost på skiva». */
const med = (verb: string, etter = "") => ({
  er: (x: Ting) => `${verb} ${x.u}${etter}`, ikke: (x: Ting) => `${verb} ikke ${x.u}${etter}`,
  verken: (x: Ting, y: Ting) => `${verb} verken ${x.u} eller ${y.u}${etter}`, enten: (x: Ting, y: Ting) => `${verb} enten ${x.u} eller ${y.u}${etter}`,
});

const dyr: Slag = {
  id: "dyr", navn: "Dyr", hver: "har hvert sitt dyr", ...med("har"),
  ting: [t("katt", "katt", "katten"), t("hund", "hund", "hunden"), t("kanin", "kanin", "kaninen"), t("hamster", "hamster", "hamsteren"), t("gullfisk", "gullfisk", "gullfisken"), t("undulat", "undulat", "undulaten"), t("papegøye", "papegøye", "papegøyen"), t("skilpadde", "skilpadde", "skilpadda")],
  om: {
    er: [(x, p) => `${stor(x.b)} bor hos ${p}.`], ikke: [(x, p) => `${stor(x.b)} bor ikke hos ${p}.`],
    verken: [(x, p, q) => `${stor(x.b)} bor verken hos ${p} eller ${q}.`], enten: [(x, p, q) => `${stor(x.b)} bor enten hos ${p} eller hos ${q}.`],
  },
  egen: [
    { sies: "har et dyr med pels", ja: ["katt", "hund", "kanin", "hamster"], nei: ["gullfisk", "undulat", "papegøye", "skilpadde"] },
    { sies: "er allergisk mot pels og har et dyr uten", ja: ["gullfisk", "undulat", "papegøye", "skilpadde"], nei: ["katt", "hund", "kanin", "hamster"] },
    { sies: "har et dyr med fire bein", ja: ["katt", "hund", "kanin", "hamster", "skilpadde"], nei: ["gullfisk", "undulat", "papegøye"] },
    { sies: "har et dyr med vinger", ja: ["undulat", "papegøye"], nei: ["katt", "hund", "kanin", "hamster", "gullfisk", "skilpadde"] },
  ],
};
const instrument: Slag = {
  id: "instrument", navn: "Instrument", hver: "spiller hvert sitt instrument", ...med("spiller"),
  ting: [t("gitar", "gitar", "gitaren"), t("fløyte", "fløyte", "fløyta"), t("trommer", "trommer", "trommene"), t("fiolin", "fiolin", "fiolinen"), t("trompet", "trompet", "trompeten"), t("piano", "piano", "pianoet")],
  om: tilhører,
  egen: [
    { sies: "spiller på noe med strenger", ja: ["gitar", "fiolin"], nei: ["fløyte", "trommer", "trompet"] },
    { sies: "må blåse for å lage musikk", ja: ["fløyte", "trompet"], nei: ["gitar", "trommer", "fiolin", "piano"] },
    { sies: "spiller med bue", ja: ["fiolin"], nei: ["gitar", "fløyte", "trommer", "trompet", "piano"] },
  ],
};
const til = {
  er: [(x: Ting, p: string) => `${stor(x.b)} er til ${p}.`], ikke: [(x: Ting, p: string) => `${stor(x.b)} er ikke til ${p}.`],
  verken: [(x: Ting, p: string, q: string) => `${stor(x.b)} er verken til ${p} eller ${q}.`], enten: [(x: Ting, p: string, q: string) => `${stor(x.b)} er enten til ${p} eller til ${q}.`],
};
const is: Slag = {
  id: "is", navn: "Is", hver: "spiser hver sin is", ...med("spiser"),
  ting: ["jordbær", "sjokolade", "vanilje", "pistasj", "sitron", "blåbær"].map((s) => t(s, `${s}is`, `${s}isen`)),
  om: til,
  egen: [
    { sies: "spiser is som smaker av bær", ja: ["jordbær", "blåbær"], nei: ["sjokolade", "vanilje", "pistasj"] },
    { sies: "spiser is som er brun", ja: ["sjokolade"], nei: ["jordbær", "vanilje", "pistasj", "sitron", "blåbær"] },
    { sies: "spiser is som er grønn", ja: ["pistasj"], nei: ["jordbær", "sjokolade", "vanilje", "sitron", "blåbær"] },
  ],
};
const idrett: Slag = {
  id: "idrett", navn: "Idrett", hver: "driver med hver sin idrett", ...med("går på"),
  ikke: (x) => `går ikke på ${x.u}`, verken: (x, y) => `går verken på ${x.u} eller ${y.u}`, enten: (x, y) => `går enten på ${x.u} eller ${y.u}`,
  ting: ["fotball", "svømming", "turn", "klatring", "dans", "tennis"].map((s) => t(s, s, s)),
  om: { ikke: [(x, p) => `Det er ikke ${p} som går på ${x.u}.`] },
  egen: [
    { sies: "driver med en idrett med ball", ja: ["fotball", "tennis"], nei: ["svømming", "turn", "klatring", "dans"] },
    { sies: "trener i et basseng", ja: ["svømming"], nei: ["fotball", "turn", "klatring", "dans", "tennis"] },
  ],
};
const skive: Slag = {
  id: "skive", navn: "På skiva", hver: "har hvert sitt pålegg på skiva", ...med("har", " på skiva"),
  ting: ["brunost", "gulost", "syltetøy", "kaviar", "egg", "leverpostei"].map((s) => t(s, s, `skiva med ${s}`)),
  om: til,
  egen: [
    { sies: "har en slags ost på skiva", ja: ["brunost", "gulost"], nei: ["syltetøy", "kaviar", "egg", "leverpostei"] },
    // There is a little anchovy in leverpostei.
    { sies: "har pålegg som er laget av fisk", ja: ["kaviar"], nei: ["brunost", "gulost", "syltetøy", "egg"] },
    { sies: "har pålegg som er laget av bær", ja: ["syltetøy"], nei: ["brunost", "gulost", "kaviar", "egg", "leverpostei"] },
  ],
};
const frukt: Slag = {
  id: "frukt", navn: "Frukt", hver: "har hver sin frukt i matboksen", ...med("har", " i matboksen"),
  ting: [t("eple", "eple", "eplet"), t("banan", "banan", "bananen"), t("pære", "pære", "pæra"), t("druer", "druer", "druene"), t("kiwi", "kiwi", "kiwien"), t("appelsin", "appelsin", "appelsinen")],
  om: til,
  egen: [{ sies: "må ta skallet av frukten før den kan spises", ja: ["banan", "appelsin"], nei: ["eple", "pære", "druer"] }],
};
const samling: Slag = {
  id: "samling", navn: "Samling", hver: "samler på hver sin ting", ...med("samler på"),
  ikke: (x) => `samler ikke på ${x.u}`, verken: (x, y) => `samler verken på ${x.u} eller ${y.u}`, enten: (x, y) => `samler enten på ${x.u} eller ${y.u}`,
  ting: [t("steiner", "steiner", "steinene"), t("skjell", "skjell", "skjellene"), t("kongler", "kongler", "konglene"), t("frimerker", "frimerker", "frimerkene"), t("mynter", "mynter", "myntene"), t("knapper", "knapper", "knappene")],
  om: tilhører,
  egen: [{ sies: "samler på noe som finnes ute i naturen", ja: ["steiner", "skjell", "kongler"], nei: ["frimerker", "mynter", "knapper"] }],
};
const godbit: Slag = {
  id: "godbit", navn: "Godbit", hver: "spiser hver sin godbit", ...med("spiser"),
  ting: [t("popkorn", "popkorn", "popkornet"), t("lakris", "lakris", "lakrisen"), t("nøtter", "nøtter", "nøttene"), t("druer", "druer", "druene"), t("kjeks", "kjeks", "kjeksen"), t("boller", "boller", "bollene")],
  om: til, egen: [],
};
const fangst: Slag = {
  id: "fangst", navn: "Fangst", hver: "har fått hver sin fangst", ...med("har fått"),
  ikke: (x) => `har ikke fått ${x.u}`, verken: (x, y) => `har verken fått ${x.u} eller ${y.u}`, enten: (x, y) => `har enten fått ${x.u} eller ${y.u}`,
  ting: [t("torsk", "torsk", "torsken"), t("makrell", "makrell", "makrellen"), t("sild", "sild", "silda"), t("krabbe", "krabbe", "krabben"), t("reker", "reker", "rekene"), t("hummer", "hummer", "hummeren")],
  om: {},
  egen: [
    { sies: "har fått fisk", ja: ["torsk", "makrell", "sild"], nei: ["krabbe", "reker", "hummer"] },
    { sies: "har fått noe som kan klype", ja: ["krabbe", "hummer"], nei: ["torsk", "makrell", "sild"] },
  ],
};

/** The colours of the places themselves: the friends live in them, sleep in them or sail them. */
function stedsfarge(id: string, navn: string, hver: string, sted: string, stedet: string, verb: string, prep: string, et: boolean): Slag {
  const a = (x: Ting) => (et ? FARGER.find((f) => f.id === x.id)!.et : x.id), den = et ? "det" : "den", i = prep ? `${prep} ` : "";
  return {
    id, navn, hver, ting: FARGER.map((f) => t(f.id, `${et ? f.et : f.id} ${sted}`, `${den} ${f.e} ${stedet}`, et ? f.et : f.id)),
    er: (x) => `${verb} ${i}${x.b}`, ikke: (x) => `${verb} ikke ${i}${x.b}`,
    verken: (x, y) => `${verb} verken ${i}${den} ${e(x)} eller ${den} ${e(y)} ${stedet}`, enten: (x, y) => `${verb} enten ${i}${den} ${e(x)} eller ${den} ${e(y)} ${stedet}`,
    om: {
      er: [(x, p) => `${stor(stedet)} til ${p} er ${a(x)}.`], ikke: [(x, p) => `${stor(stedet)} til ${p} er ikke ${a(x)}.`],
      verkenTo: [(x, y, p) => `${stor(stedet)} til ${p} er verken ${a(x)} eller ${a(y)}.`], entenTo: [(x, y, p) => `${stor(stedet)} til ${p} er enten ${a(x)} eller ${a(y)}.`],
    },
    egen: somEgen((som) => `${verb} ${i}${et ? "et" : "en"} ${sted} med samme farge som ${som}`),
    sted: {
      er: (x) => `er ${a(x)}`, ikke: (x) => `er ikke ${a(x)}`, verken: (x, y) => `er verken ${a(x)} eller ${a(y)}`, enten: (x, y) => `er enten ${a(x)} eller ${a(y)}`,
      egen: (g) => `har ${g.sies.slice(g.sies.indexOf("samme farge"))}`,
    },
  };
}

const LISTE: Slag[] = [
  dyr, instrument, is, idrett, skive, frukt, samling, godbit, fangst,
  farget("sykkel", "Sykkel", "sykkel", "sykkelen"), farget("lue", "Lue", "lue", "lua"), farget("ballong", "Ballong", "ballong", "ballongen"),
  farget("paraply", "Paraply", "paraply", "paraplyen"), farget("sekk", "Sekk", "sekk", "sekken"), farget("genser", "Genser", "genser", "genseren"),
  stedsfarge("hus", "Hus", "Husene har hver sin farge", "hus", "huset", "bor", "i", true),
  stedsfarge("telt", "Telt", "Teltene har hver sin farge", "telt", "teltet", "sover", "i", true),
  stedsfarge("båt", "Båt", "Båtene har hver sin farge", "båt", "båten", "har", "", false),
];
export const SLAG = new Map(LISTE.map((s) => [s.id, s]));

/** Two kinds of things that say something together: «Hunden løper alltid ved siden av den røde sykkelen». `for`: the things it is true of. That a cat is not in the basket says too little about whose it is, so there is no `ikke` then. */
interface Par { a: string; b: string; for?: string[]; er?: (x: Ting, y: Ting) => string; ikke?: (x: Ting, y: Ting) => string }
const isekken = { er: (x: Ting, y: Ting) => `${stor(x.b)} ligger i ${y.b}.`, ikke: (x: Ting, y: Ting) => `${stor(x.b)} ligger ikke i ${y.b}.` };
const PAR: Par[] = [
  { a: "dyr", b: "sykkel", for: ["hund"], er: (x, y) => `${stor(x.b)} løper alltid ved siden av ${y.b}.` },
  { a: "dyr", b: "sykkel", for: ["katt", "kanin", "hamster"], er: (x, y) => `${stor(x.b)} får sitte i kurven på ${y.b}.` },
  { a: "dyr", b: "paraply", for: ["katt", "hund", "kanin", "hamster"], er: (x, y) => `${stor(x.b)} holder seg tørr under ${y.b}.` },
  { a: "dyr", b: "hus", er: (x, y) => `${stor(x.b)} bor i ${y.b}.`, ikke: (x, y) => `${stor(x.b)} bor ikke i ${y.b}.` },
  { a: "frukt", b: "sekk", ...isekken }, { a: "skive", b: "sekk", ...isekken }, { a: "samling", b: "sekk", ...isekken },
  { a: "instrument", b: "telt", er: (x, y) => `Fra ${y.b} hører vi ${x.u}.`, ikke: (x, y) => `Vi hører ikke ${x.u} fra ${y.b}.` },
  { a: "fangst", b: "båt", er: (x, y) => `Det er ${x.u} i ${y.b}.`, ikke: (x, y) => `Det er ikke ${x.u} i ${y.b}.` },
];

// ── places in a line ────────────────────────────────────────────────
/** One that has a place: `s` begins a sentence, `v` is what it does there, `o` comes after «for» and «av»; `os` too, when the sentence began with a place and not with someone. */
interface Plassert { s: string; v: string; o: string; os: string; /** It is the house, the tent or the boat itself. */ selv: boolean }
export interface Rad {
  id: string; /** The heading of the first column: «Hus», and a row of it is «Hus 2». */ sted: string;
  /** «i hus 2» */ i: (r: number) => string;
  start: (navn: string) => string;
  hvem: (p: string) => Plassert; ting: (s: Slag, x: Ting) => Plassert;
  ytterst: (p: Plassert) => string; innerst: (p: Plassert) => string;
}
const somHar = (s: Slag, x: Ting) => `den som ${s.er(x)}`;
const gate: Rad = {
  id: "gate", sted: "Hus", i: (r) => `i hus ${r + 1}`, start: (n) => `${n} bor på rad i hvert sitt hus.`,
  hvem: (p) => ({ s: p, v: "bor", o: p, os: `huset til ${p}`, selv: false }),
  ting: (s, x) => s.id === "hus" ? { s: stor(x.b), v: "ligger", o: x.b, os: x.b, selv: true }
    : s.id === "dyr" ? { s: stor(x.b), v: "bor", o: x.b, os: `huset der ${x.b} bor`, selv: false } : { s: `${stor(somHar(s, x))},`, v: "bor", o: somHar(s, x), os: `huset til ${somHar(s, x)}`, selv: false },
  ytterst: (p) => (p.selv ? `${p.s} er et av de ytterste.` : `${p.s} bor i et av de ytterste husene.`), innerst: (p) => (p.selv ? `${p.s} har et hus på hver side.` : `${p.s} har naboer på begge sider.`),
};
const leir: Rad = {
  id: "leir", sted: "Telt", i: (r) => `i telt ${r + 1}`, start: (n) => `${n} sover på rad i hvert sitt telt.`,
  hvem: (p) => ({ s: p, v: "sover", o: p, os: `teltet til ${p}`, selv: false }),
  ting: (s, x) => s.id === "telt" ? { s: stor(x.b), v: "står", o: x.b, os: x.b, selv: true } : { s: `${stor(somHar(s, x))},`, v: "sover", o: somHar(s, x), os: `teltet til ${somHar(s, x)}`, selv: false },
  ytterst: (p) => (p.selv ? `${p.s} er et av de ytterste.` : `${p.s} sover i et av de ytterste teltene.`), innerst: (p) => (p.selv ? `${p.s} har et telt på hver side.` : `${p.s} har naboer på begge sider.`),
};
const brygge: Rad = {
  id: "brygge", sted: "Båt", i: (r) => `i båt ${r + 1}`, start: (n) => `${n} har hver sin båt på rad ved brygga.`,
  hvem: (p) => ({ s: `Båten til ${p}`, v: "ligger", o: `båten til ${p}`, os: `båten til ${p}`, selv: true }),
  ting: (s, x) => { const b = s.id === "båt" ? x.b : `båten med ${x.u}`; return { s: stor(b), v: "ligger", o: b, os: b, selv: true }; },
  ytterst: (p) => `${p.s} er en av de ytterste.`, innerst: (p) => `${p.s} har en båt på hver side.`,
};
const kino: Rad = {
  id: "kino", sted: "Plass", i: (r) => `på plass ${r + 1}`, start: (n) => `${n} sitter på rad på kino.`,
  hvem: (p) => ({ s: p, v: "sitter", o: p, os: p, selv: false }),
  ting: (s, x) => ({ s: `${stor(somHar(s, x))},`, v: "sitter", o: somHar(s, x), os: somHar(s, x), selv: false }),
  ytterst: (p) => `${p.s} sitter på en av de ytterste plassene.`, innerst: (p) => `${p.s} har noen på begge sider.`,
};
export const RAD = new Map([gate, leir, brygge, kino].map((r) => [r.id, r]));

// ── a story, and its sentences ──────────────────────────────────────
/** Who, what and where. `ting[k]`: the things drawn of `slag[k]`, in the order they stand in the table. */
export interface Historie { rad: Rad | null; navn: string[]; slag: Slag[]; ting: Ting[][] }
/** What a column of the table is: a friend, or a thing of a kind. */
export function kolonne(f: Form, h: Historie, c: number): { venn: string } | { slag: Slag; ting: Ting } {
  const g = groupOf(f, c), k = c % f.n;
  if (f.rad && g === 0) return { venn: h.navn[k] };
  const at = f.rad ? g - 1 : g;
  return { slag: h.slag[at], ting: h.ting[at][k] };
}
export const kolonneOrd = (f: Form, h: Historie, c: number): string => { const x = kolonne(f, h, c); return "venn" in x ? x.venn : x.ting.ord; };

/** Every way to say it, with the plainest first. None: it cannot be said well, and the board finds another clue. */
export function si(f: Form, h: Historie, u: Utsagn): string[] {
  const what = (x: number) => (x < 0 ? (h.rad ? { plass: -1 - x } : { venn: h.navn[-1 - x] }) : kolonne(f, h, x));
  const [a, b, c] = u.e.map(what), out: string[] = [];
  const venn = (x: object | undefined): x is { venn: string } => !!x && "venn" in x, plass = (x: object | undefined): x is { plass: number } => !!x && "plass" in x;
  const ting = (x: object | undefined): x is { slag: Slag; ting: Ting } => !!x && "ting" in x;
  /** Has, has not, neither, either: with someone, with the one who has something else, or with a place first. */
  if (u.k === "er" || u.k === "ikke") {
    if (!ting(b)) return out;
    const { slag: s, ting: x } = b;
    if (venn(a)) { out.push(`${a.venn} ${s[u.k](x)}.`, ...(s.om[u.k] ?? []).map((f) => f(x, a.venn))); return out; }
    if (plass(a)) return s.sted ? [`${h.rad!.sted} ${a.plass + 1} ${s.sted[u.k](x)}.`] : out;
    if (!ting(a)) return out;
    for (const [p, q] of [[a, b], [b, a]]) {
      out.push(`Den som ${p.slag.er(p.ting)}, ${q.slag[u.k](q.ting)}.`);
      for (const w of PAR) if (w.a === p.slag.id && w.b === q.slag.id && (!w.for || w.for.includes(p.ting.id)) && w[u.k]) out.push(w[u.k]!(p.ting, q.ting));
    }
    return out;
  }
  if (u.k === "verken" || u.k === "enten") {
    if (!ting(b) || !ting(c)) return out;
    const { slag: s, ting: x } = b, y = c.ting;
    if (venn(a)) out.push(`${a.venn} ${s[u.k](x, y)}.`, ...(s.om[u.k === "verken" ? "verkenTo" : "entenTo"] ?? []).map((f) => f(x, y, a.venn)));
    else if (plass(a)) { if (s.sted) out.push(`${h.rad!.sted} ${a.plass + 1} ${s.sted[u.k](x, y)}.`); }
    else if (ting(a)) out.push(`Den som ${a.slag.er(a.ting)}, ${s[u.k](x, y)}.`);
    return out;
  }
  if (u.k === "verkenS" || u.k === "entenS") {
    if (!ting(a) || !venn(b) || !venn(c)) return out;
    const no = u.k === "verkenS";
    return [`${no ? "Verken" : "Enten"} ${b.venn} eller ${c.venn} ${a.slag.er(a.ting)}.`, ...((no ? a.slag.om.verken : a.slag.om.enten) ?? []).map((f) => f(a.ting, b.venn, c.venn))];
  }
  if (u.k === "egen") {
    const first = kolonne(f, h, u.ut![0]);
    if (!ting(first)) return out;
    const p = first.slag.egen[u.egen!];
    if (venn(a)) return [`${a.venn} ${p.sies}.`];
    if (plass(a)) return first.slag.sted ? [`${h.rad!.sted} ${a.plass + 1} ${first.slag.sted.egen(p)}.`] : out;
    return ting(a) ? [`Den som ${a.slag.er(a.ting)}, ${p.sies}.`] : out;
  }
  // ── places ──
  const rad = h.rad!, sted = (x: typeof a): Plassert | null => (venn(x) ? rad.hvem(x.venn) : ting(x) ? rad.ting(x.slag, x.ting) : null);
  const A = sted(a);
  if (!A) return out;
  if (u.k === "ytterst") return [rad.ytterst(A)];
  if (u.k === "innerst") return [rad.innerst(A)];
  if (u.k === "ende" || u.k === "ikkeEnde") return [`${A.s} ${A.v} ${u.k === "ende" ? "" : "ikke "}lengst til ${u.e[1] === -1 ? "venstre" : "høyre"}.`];
  const B = sted(b)!, etter = (x: Plassert, y: Plassert) => (x.selv ? y.os : y.o);
  if (u.k === "mellom") {
    const C = sted(c)!;
    const x = etter(A, B), y = etter(A, C);
    // «den som …» and «huset der …» are hard to read in the middle of a sentence.
    if (A.s.endsWith(",") || [x, y].some((o) => / (som|der) /.test(o))) return out;
    return [`${A.s} har ${x} på den ene siden og ${y} på den andre.`];
  }
  const both = (l: string, r: string) => [`${A.s} ${A.v} ${l} ${etter(A, B)}.`, `${B.s} ${B.v} ${r} ${etter(B, A)}.`];
  if (u.k === "venstre") return both("rett til venstre for", "rett til høyre for");
  if (u.k === "foran") return both("et sted til venstre for", "et sted til høyre for");
  if (u.k === "ved") return both("ved siden av", "ved siden av");
  return both("ikke ved siden av", "ikke ved siden av");
}

const liste = (xs: readonly string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} og ${xs.at(-1)}` : xs[0]);
/** What the story is about, before the clues: who they are, and what each of them has. */
export function start(h: Historie): string {
  const navn = liste(h.navn), har = h.slag.filter((s) => !s.sted).map((s) => s.hver), sted = h.slag.find((s) => s.sted);
  // «har hvert sitt dyr og hver sin sykkel»: the verb is said once when it is the same.
  const begge = har.map((s, i) => (i && s.startsWith("har ") && har[0].startsWith("har ") ? s.slice(4) : s)).join(" og ");
  if (!h.rad) return `${navn} ${begge}.`;
  return `${h.rad.start(navn)} ${sted ? `${sted.hver}${begge ? `, og vennene ${begge}` : ""}` : `Vennene ${begge}`}.`;
}
