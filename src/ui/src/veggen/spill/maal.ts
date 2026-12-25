/**
 * Mål og les av (note 28 §3.1): a real thing holds the answer, and she reads it. A ruler, a kitchen
 * scale, a measuring jug and a thermometer; from 5. trinn also a plank to saw.
 *
 * What it teaches is in the drawing: the pencil seldom begins at 0, so the number at its tip is not
 * its length. That mistake, and the other one children make (counting marks and not spaces), are always
 * among the choices, and `why` says kindly how it is. When she has answered, the drawing itself shows
 * the spaces counted (maalbilder.ts, `mb-svar`).
 *
 * Every number stands exactly at a mark. The goals are MAT01-06's: KM13240 (length and mass, 2nd),
 * KM13264 (volume, 4th), KM13275 and KM13276 (decimals, 6th), KM13292 (below zero, 7th).
 */
import { shuffle, type Game, type Question, type Rng } from "./engine.ts";
import { linjal, målebeger, planke, tall, termometer, vekt, type InnholdId, type Skive, type TingId, type VæskeId } from "./maalbilder.ts";

/** No tail of nines on a decimal. */
const ren = (x: number) => Math.round(x * 1000) / 1000;
/** Asked again until it fits: the same seed still gives the same question. */
const until = <T>(make: () => T, fits: (x: T) => boolean): T => { let x = make(); while (!fits(x)) x = make(); return x; };
const merker = (k: number) => `${k} merke${k === 1 ? "" : "r"}`;

/** What is asked: the right number, the mistakes children make here (always offered), and others near it. */
interface Spm { prompt: string; right: number; unit: string; visual: string; about: string; why: string; must?: number[]; near: number[]; hint?: string }

/** 1 to 4 are the keys that pick a choice, and a 3 on key 2 is a trap: such a number is written, never chosen. */
const kanVelges = (x: number) => x < 0 || x > 4 || !Number.isInteger(x);

/** One of four, `pick` of the times; else, and whenever one that must be there cannot be, she writes it. */
function ask(r: Rng, s: Spm, pick: number): Question {
  const { prompt, visual, about, why, unit, right, must = [] } = s;
  const wrong = [...new Set([...must, ...shuffle(s.near, r)].map(ren))].filter((x) => x !== right && x !== 0 && kanVelges(x));
  if (r.next() < pick && kanVelges(right) && must.every(kanVelges) && wrong.length >= 3) {
    const xs = shuffle([right, ...wrong.slice(0, 3)], r);
    return { kind: "choose", prompt, choices: xs.map((x) => `${tall(x)} ${unit}`), answer: xs.indexOf(right), visual, about, why };
  }
  return { kind: "type", prompt, answer: tall(right), unit, visual, about, why, ...(s.hint ? { hint: s.hint } : {}) };
}

// ── The ruler ───────────────────────────────────────────────────────

/** Each thing: its name, how it bends «lang», and how long such a thing is, in centimetres. */
const TING: Record<TingId, { navn: string; lang: "lang" | "langt"; den: "den" | "det"; fra: number; til: number }> = {
  blyant: { navn: "blyanten", lang: "lang", den: "den", fra: 5, til: 13 }, spiker: { navn: "spikeren", lang: "lang", den: "den", fra: 3, til: 11 },
  nøkkel: { navn: "nøkkelen", lang: "lang", den: "den", fra: 4, til: 8 }, blad: { navn: "bladet", lang: "langt", den: "det", fra: 3, til: 11 },
  pensel: { navn: "penselen", lang: "lang", den: "den", fra: 8, til: 13 }, larve: { navn: "larven", lang: "lang", den: "den", fra: 2, til: 7 },
  binders: { navn: "bindersen", lang: "lang", den: "den", fra: 2, til: 5 }, fyrstikk: { navn: "fyrstikken", lang: "lang", den: "den", fra: 3, til: 6 },
};
const TINGENE = Object.keys(TING) as TingId[];

/** Whole centimetres. `knekt`: the first part of the ruler is gone, so there is no 0 to begin at. */
function lengde(r: Rng, level: number, start: "0" | "senere" | "knekt"): Question {
  const id = r.pick(TINGENE), t = TING[id], lo = start === "knekt" ? r.int(2, 6) : 0;
  const fra = start === "0" ? 0 : lo + r.int(1, start === "knekt" ? 3 : 5), len = r.int(t.fra, Math.min(t.til, lo + 15 - fra)), til = fra + len;
  return ask(r, {
    prompt: `${start === "knekt" ? "Linjalen er brukket. " : ""}Hvor ${t.lang} er ${t.navn}?${level === 2 ? ` Se hvor ${t.den} begynner.` : ""}`,
    right: len, unit: "cm", visual: linjal(id, fra, til, { lo }), about: `linjal ${fra} ${til}`, why: `Fra ${fra} til ${til} er det ${len} mellomrom.`,
    // The number at the tip, and the marks counted instead of the spaces.
    must: fra ? [til, len + 1] : [len + 1], near: [len - 1, len + 2, len - 2, len + 3, til + 1],
  }, 0.5);
}

/** Tenths of a centimetre, with a mark for each. `skjevt`: it begins between two whole ones too. */
function tideler(r: Rng, skjevt: boolean): Question {
  const id = r.pick(TINGENE), t = TING[id];
  const fra = skjevt ? until(() => r.int(3, 39), (x) => x % 10 !== 0) / 10 : r.next() < 0.35 ? 0 : r.int(1, 3);
  const len = until(() => r.int(t.fra * 10, Math.min(t.til, 9) * 10), (x) => x % 10 !== 0) / 10, til = ren(fra + len), små = Math.round((len % 1) * 10);
  return ask(r, {
    prompt: `Hvor ${t.lang} er ${t.navn}? Hvert lille merke er 0,1 cm.`, right: len, unit: "cm", visual: linjal(id, fra, til, { mm: true }), about: `linjal ${tall(fra)} ${tall(til)}`,
    why: fra ? `${t.den === "det" ? "Det" : "Den"} begynner på ${tall(fra)} og slutter på ${tall(til)}. ${tall(til)} − ${tall(fra)} = ${tall(len)}.` : `Spissen er ${små === 1 ? "1 lite merke" : `${små} små merker`} forbi ${Math.floor(len)}.`,
    must: fra ? [til] : [], near: [len + 0.1, len - 0.1, len + 1, len - 1, len + 0.2],
  }, 0.35);
}

/** Something is sawn off a plank: metres to begin with, centimetres in the end. */
function sag(r: Rng, level: number): Question {
  const hel = level === 5 ? r.int(1, 4) * 100 : until(() => r.int(11, 39), (x) => x % 10 !== 0) * 10, av = r.int(3, Math.min(19, hel / 10)) * 5, rest = hel - av, m = tall(hel / 100);
  return ask(r, {
    prompt: `En planke er ${m} meter lang. Du sager av ${av} cm. Hvor mange centimeter er igjen?`, right: rest, unit: "cm",
    visual: planke(hel, av, { hel: `${m} m`, av: `${av} cm`, rest: `${rest} cm` }), about: `planke ${hel} ${av}`, why: `${m} meter er ${hel} cm, og ${hel} − ${av} = ${rest}.`,
    // The ten that was borrowed, and forgotten.
    must: [rest + 10], near: [rest - 10, rest + 100, rest + 5, hel + av],
  }, 0.25);
}

// ── The scale ───────────────────────────────────────────────────────

const VARER = ["mel", "epler", "poteter", "jordbær"] as const satisfies readonly InnholdId[];
/** The heavy ones: what it is called, and what such a thing weighs, in whole kilos. */
const TUNGE: readonly (readonly [InnholdId, string, number, number])[] = [["gresskar", "gresskaret", 2, 10], ["melon", "melonen", 2, 9], ["katt", "katten", 3, 6]];

const KILO: Skive = { max: 10, merke: 1, tall: 2, enhet: "kg" };
const HUNDRE: Skive = { max: 1000, merke: 100, tall: 200, enhet: "gram" };
const FEMTI: readonly Skive[] = [{ max: 1000, merke: 50, tall: 200, enhet: "gram" }, { max: 500, merke: 50, tall: 100, enhet: "gram" }];
const TJUE: Skive = { max: 500, merke: 20, tall: 100, enhet: "gram" };
const tidelSkive = (max: number): Skive => ({ max, merke: 0.1, tall: 1, enhet: "kg" });

/** How the needle is read, from the numbers on each side of it. */
function nåla(v: number, s: Skive): string {
  const under = Math.floor(v / s.tall) * s.tall, over = under + s.tall, spaces = s.tall / s.merke;
  if (v === under) return `Nåla peker rett på ${under}.`;
  return spaces === 2 ? `Nåla er midt mellom ${under} og ${over}.` : `Fra ${under} til ${over} er det ${spaces} mellomrom, så hvert er ${s.merke} gram.`;
}

function kilo(r: Rng): Question {
  const [id, navn, fra, til] = r.pick(TUNGE), v = r.int(fra, til);
  return ask(r, { prompt: `Hvor mange kilo veier ${navn}?`, right: v, unit: "kg", visual: vekt(id, v, KILO), about: `vekt ${v} kg`, why: nåla(v, KILO), near: [v - 1, v + 1, v + 2, v - 2, v + 3] }, 0.4);
}

function gram(r: Rng, s: Skive, sier: string): Question {
  const vare = r.pick(VARER), v = r.int(1, s.max / s.merke - 1) * s.merke, under = Math.floor(v / s.tall) * s.tall, k = (v - under) / s.merke;
  return ask(r, {
    prompt: `${sier} Hvor mange gram ${vare} er det i skåla?`, right: v, unit: "g", visual: vekt(vare, v, s), about: `vekt ${v} g av ${s.max}`, why: nåla(v, s),
    // Each mark taken for ten grams, whatever it is worth.
    must: k ? [under + k * 10] : [], near: [v + s.merke, v - s.merke, v + 2 * s.merke, under + s.tall],
  }, 0.4);
}

/** What is missing up to 1 or 2 kilos: the usual mistake is to say what is there. */
function manglerGram(r: Rng, kg: 1 | 2): Question {
  const vare = r.pick(VARER), g = kg === 1 ? r.int(3, 19) * 50 : r.int(5, 19) * 100, right = kg * 1000 - g, v = kg === 1 ? g : g / 1000;
  return ask(r, {
    prompt: `Du skal ha ${kg} kilo ${vare}. Se på vekta. Hvor mange gram mangler?`, right, unit: "g", visual: vekt(vare, v, kg === 1 ? FEMTI[0]! : tidelSkive(3)), about: `vekt mangler ${g} av ${kg}`,
    why: `${kg === 1 ? "1 kilo er 1000 gram" : `Vekta viser ${tall(v)} kilo, og det er ${g} gram`}. ${g} + ${right} = ${kg * 1000}.`, must: g === right ? [] : [g], near: [right + 100, right - 100, right + 50, right + 200],
  }, 0.3);
}

/** A dial in kilos with a mark for each tenth: read as kilos, or said in grams. */
function tidelKilo(r: Rng, i: "kilo" | "gram"): Question {
  const [id, navn] = r.pick(TUNGE), max = id === "katt" ? 5 : r.pick([3, 5]), t = until(() => r.int(max === 3 ? 11 : 21, max * 10 - 1), (x) => x % 10 !== 0), v = t / 10, hele = Math.floor(v), k = t % 10, g = t * 100;
  const visual = vekt(id, v, tidelSkive(max));
  if (i === "kilo") return ask(r, { prompt: `Hvor mange kilo veier ${navn}? Hvert lille merke er 0,1 kilo.`, right: v, unit: "kg", visual, about: `vekt ${tall(v)} kg`, why: `Nåla er ${merker(k)} forbi ${hele}.`, near: [v + 0.1, v - 0.1, v + 1, v + 0.2] }, 0.3);
  // 3,4 kilos said as 340 grams, or as 3040.
  return ask(r, { prompt: `Vekta viser kilo. Hvor mange gram veier ${navn}?`, right: g, unit: "g", visual, about: `vekt ${tall(v)} kg i gram`, why: `Vekta viser ${tall(v)} kilo. 1 kilo er 1000 gram, så det er ${g} gram.`, must: [g / 10], near: [hele * 1000 + k * 10, g + 100, g + 1000] }, 0.4);
}

// ── The jug ─────────────────────────────────────────────────────────

const VÆSKER = ["melk", "saft", "vann", "juice"] as const satisfies readonly VæskeId[];

function desiliter(r: Rng, halv: boolean): Question {
  const hva = r.pick(VÆSKER), max = halv ? 5 : 10, v = halv ? r.int(1, 9) / 2 : r.int(1, 9), step = halv ? 0.5 : 1, under = halv ? Math.floor(v) : v - (v % 2);
  const why = v === under ? `Overflaten står rett ved ${under} dl.` : halv ? `Overflaten er midt mellom ${under} og ${under + 1}.` : `Overflaten er midt mellom ${under} og ${under + 2}.`;
  return ask(r, { prompt: `Hvor mange desiliter ${hva} er det i målet?`, right: v, unit: "dl", visual: målebeger(hva, v, { max, halv }), about: `mål ${tall(v)} dl`, why, near: [v + step, v - step, v + 2 * step, v - 2 * step, v + 3 * step].filter((x) => x > 0) }, 0.35);
}

/** What is missing up to a litre: again the usual mistake is to say what is there. */
function manglerDl(r: Rng): Question {
  const hva = r.pick(VÆSKER), v = r.int(1, 9), right = 10 - v;
  return ask(r, { prompt: `Du skal ha 1 liter ${hva}. Se på målet. Hvor mange desiliter mangler?`, right, unit: "dl", visual: målebeger(hva, v, { mangler: true }), about: `mål mangler ${right}`, why: `1 liter er 10 desiliter, og ${v} + ${right} = 10.`, near: [] }, 0);
}

/** More is poured in, or some of it is drunk. Written: the number she reads is only half the way. */
function mer(r: Rng, halv: boolean): Question {
  const hva = r.pick(VÆSKER), i = halv || r.next() < 0.5 ? -1 : 1;
  const v = halv ? r.int(9, 19) / 2 : i > 0 ? r.int(1, 8) : r.int(3, 9), d = halv ? r.int(1, Math.floor(v - 1)) + 0.5 : i > 0 ? r.int(1, Math.min(7, 10 - v)) : r.int(1, v - 1), right = v + i * d;
  return ask(r, {
    prompt: i > 0 ? `Se på målet. Du heller i ${d} desiliter til. Hvor mange desiliter blir det?` : `Se på målet. Du drikker ${tall(d)} desiliter. Hvor mange desiliter er igjen?`, right, unit: "dl", visual: målebeger(hva, v, { halv }), about: `mål ${tall(v)} ${tall(i * d)}`,
    why: `Det er ${tall(v)} desiliter i målet, og ${tall(v)} ${i > 0 ? "+" : "−"} ${tall(d)} = ${tall(right)}.`, near: [],
  }, 0);
}

/** Decilitres on the jug, litres in the answer. */
function liter(r: Rng): Question {
  const hva = r.pick(VÆSKER), v = r.int(1, 9);
  return ask(r, { prompt: `Se på målet. Hvor mange liter ${hva} er det?`, right: v / 10, unit: "liter", visual: målebeger(hva, v), about: `mål ${v} dl i liter`, why: `Det er ${v} desiliter. 1 liter er 10 desiliter, så det er ${tall(v / 10)} liter.`, must: [v], near: [v / 100, (v + 1) / 10, (v - 1) / 10] }, 0.3);
}

// ── The thermometer ─────────────────────────────────────────────────

/** Not 0, and never 1 or −1: «1 grader» is wrong, and the unit stands beside the box before she writes. */
const flere = (x: number) => Math.abs(x) > 1;
const MINUS = "Er det under 0, skriver du minus foran tallet";

function grader(r: Rng, under: boolean): Question {
  const v = under ? -r.int(2, 19) : r.int(2, 29), nær = Math.trunc(v / 5) * 5, k = Math.abs(v - nær);
  return ask(r, {
    prompt: "Hvor mange grader viser termometeret?", right: v, unit: "grader", visual: under ? termometer([{ v }], -20, 20) : termometer([{ v }], 0, 30), about: `grader ${v}`,
    why: k === 0 ? `Den røde søylen går akkurat til ${tall(v)}.` : under ? `Under 0 teller vi nedover. Fra ${tall(nær)} er det ${merker(k)} ned til ${tall(v)}.` : `Fra ${nær} er det ${merker(k)} opp til ${v}.`,
    // Below zero: counted upwards from the number under it, as one does over zero.
    must: under && k ? [nær - 5 - k] : [], near: [v + 1, v - 1, v + 5, v - 5, v + 2, v - 2].filter((x) => flere(x) && x < 0 === under), hint: under ? MINUS : undefined,
  }, 0.4);
}

/** Two thermometers: this morning and now, or two places. With one below zero, the way goes over 0 more often than not. */
function to(r: Rng, under: boolean): Question {
  const [lo, hi] = until(() => (under ? [-r.int(2, 15), r.int(-9, 14)] : [r.int(2, 18), r.int(5, 28)]), ([a, b]) => b - a > 1 && b - a < 21 && flere(b)) as [number, number], d = hi - lo;
  const steder = under && r.next() < 0.35, warmer = steder || r.next() < 0.6, [min, max] = under ? [-20, 20] : [0, 30];
  const [fra, nå] = warmer ? [lo, hi] : [hi, lo], over = steder ? ["På fjellet", "Ved sjøen"] : ["I morges", "Nå"];
  // The two numbers taken from each other as if the minus were not there.
  const must = lo < 0 && hi > 0 && flere(hi + lo) ? [Math.abs(hi + lo)] : [];
  return ask(r, {
    prompt: steder ? "Hvor mange grader varmere er det ved sjøen enn på fjellet?" : `Hvor mange grader ${warmer ? "varmere" : "kaldere"} er det blitt?`, right: d, unit: "grader",
    visual: termometer([{ v: fra, over: over[0] }, { v: nå, over: over[1], vei: [fra, nå] }], min!, max!), about: `forskjell ${lo} ${hi}`,
    why: fra * nå < 0 ? `Fra ${tall(fra)} til 0 er det ${Math.abs(fra)}. Fra 0 til ${tall(nå)} er det ${Math.abs(nå)}. ${Math.abs(fra)} + ${Math.abs(nå)} = ${d}.` : `Fra ${tall(fra)} ${warmer ? "opp" : "ned"} til ${tall(nå)} er det ${merker(d)}.`, must, near: [d + 1, d - 1, d + 2, d - 2, d + 3],
  }, 0.4);
}

/** It turns colder or warmer, and the thermometer shows how it is now. */
function endring(r: Rng): Question {
  const i = r.next() < 0.6 ? -1 : 1, [v, d] = until(() => [i < 0 ? r.int(-8, 9) : -r.int(2, 15), r.int(3, 12)] as const, ([a, b]) => flere(a) && flere(a + i * b) && Math.min(a, a + i * b) < 0), right = v + i * d;
  return ask(r, {
    prompt: `${i < 0 ? "I natt" : "I morgen"} blir det ${d} grader ${i < 0 ? "kaldere" : "varmere"}. Hvor mange grader er det da?`, right, unit: "grader", visual: termometer([{ v, vei: [v, right] }], -20, 20), about: `endring ${v} ${right}`,
    why: v * right < 0 ? `Det er ${tall(v)} nå. ${Math.abs(v)} grader ${i < 0 ? "ned" : "opp"} til 0, og ${Math.abs(right)} til.` : `Det er ${tall(v)} nå. Tell ${merker(d)} ${i < 0 ? "ned" : "opp"}.`, near: [], hint: MINUS,
  }, 0);
}

// ── The game ────────────────────────────────────────────────────────

type Lag = (r: Rng) => Question;
/** What the ten of a round are, level by level: the first number is how many. */
const TRINN: Record<number, readonly (readonly [number, Lag])[]> = {
  // KV1021, KM13240: whole centimetres, kilos and degrees.
  2: [[1, (r) => lengde(r, 2, "0")], [4, (r) => lengde(r, 2, "senere")], [3, (r) => grader(r, false)], [2, kilo]],
  // KV1022: marks for 100 grams, decilitres, and how much warmer.
  3: [[3, (r) => lengde(r, 3, "senere")], [2, (r) => gram(r, HUNDRE, "Vekta har et merke for hver 100 gram.")], [2, (r) => desiliter(r, false)], [3, (r) => to(r, false)]],
  // KV1023, KM13264: marks for 50 grams, a ruler without its 0, and what is missing up to a litre or a kilo.
  4: [[3, (r) => lengde(r, 4, "knekt")], [2, (r) => gram(r, r.pick(FEMTI), "Vekta har et merke for hver 50 gram.")], [2, (r) => manglerGram(r, 1)], [2, manglerDl], [1, (r) => mer(r, false)]],
  // KV1024: tenths, half decilitres, a mark she must work out herself, metres and centimetres.
  5: [[3, (r) => tideler(r, false)], [2, (r) => gram(r, TJUE, "Finn ut hva hvert merke er verdt.")], [1, (r) => tidelKilo(r, "kilo")], [2, (r) => desiliter(r, true)], [1, liter], [1, (r) => sag(r, 5)]],
  // KV1025, KM13275 and KM13276: tenths from anywhere, kilos said in grams, metres with a comma.
  6: [[3, (r) => tideler(r, true)], [2, (r) => tidelKilo(r, "gram")], [1, (r) => manglerGram(r, 2)], [2, (r) => mer(r, true)], [2, (r) => sag(r, 6)]],
  // KV1026, KM13292: below zero.
  7: [[2, (r) => grader(r, true)], [4, (r) => to(r, true)], [3, endring], [1, (r) => tideler(r, true)]],
};
/** What is left of the ten in the round being made: drawn from a bag and not by chance, so no round is six rulers. The same seed fills it the same way. */
const poser = new WeakMap<Rng, { level: number; igjen: Lag[] }>();

export const maal: Game = {
  id: "maal", subject: "matte", name: "Mål og les av", about: "Linjal, vekt, litermål og termometer",
  levels: [2, 3, 4, 5, 6, 7],
  make(level, r) {
    let pose = poser.get(r);
    if (!pose?.igjen.length || pose.level !== level) poser.set(r, (pose = { level, igjen: shuffle(TRINN[level]!.flatMap(([times, lag]) => Array<Lag>(times).fill(lag)), r) }));
    return pose.igjen.pop()!(r);
  },
};
