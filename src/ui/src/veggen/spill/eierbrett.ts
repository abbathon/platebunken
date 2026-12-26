/**
 * Hvem eier hva?, the boards: which stories there are, how hard each level is, and one board made from the seed.
 *
 * The levels (note 30 §2.4, with two changes). Level 1 is a stair of three small boards: three friends and three things,
 * then four and four, then three friends with two things each, which is where "den som har katt, har rød sykkel" is met for
 * the first time. Level 2 is four friends with two things each. From level 3 the rows are places in a line and not friends,
 * because "rett til venstre for" says something about a place: with friends down the side it could not be marked. Level 3
 * is four places, level 4 five places, each with a friend, a colour and a thing.
 */
import { rng, shuffle, type Rng } from "./engine.ts";
import { colsOf, ledetråder, tilfeldig, type Egenskap, type Form, type Oppsett, type Utsagn } from "./eierlogikk.ts";
import { RAD, si, SLAG, start, type Historie } from "./eierspraak.ts";

/** Invented, as in note 30; none ends in s, so «til Ada» and nothing else is needed. */
export const NAVN = ["Ada", "Bo", "Cleo", "Didrik", "Mira", "Noor", "Ola", "Eskil", "Hedda", "Ivar", "Samir", "Tuva"] as const;

const form = (n: number, g: number, rad = false): Form => ({ n, g, rad });
const T3: Oppsett = { form: form(3, 1), least: 2, most: 3, dypt: 2, vekt: { ikke: 5, verkenS: 2, verken: 2, egen: 3 }, tak: { ikke: 2, verkenS: 1, verken: 1, egen: 1 }, krav: [] };
const T4: Oppsett = { form: form(4, 1), least: 3, most: 5, dypt: 3, vekt: { ikke: 4, verkenS: 3, verken: 3, enten: 2, entenS: 2, egen: 3 }, tak: { ikke: 1, verkenS: 1, verken: 1, enten: 1, entenS: 1, egen: 1 }, krav: [] };
const T33: Oppsett = { form: form(3, 2), least: 3, most: 4, dypt: 3, vekt: { er: 1, ikke: 4, verkenS: 1, verken: 2, egen: 2 }, tak: { er: 2, ikke: 2, verkenS: 1, verken: 1, egen: 1 }, krav: [] };
const T44: Oppsett = { form: form(4, 2), least: 5, most: 6, dypt: 4, vekt: { er: 3, ikke: 3, verken: 3, verkenS: 2, enten: 2, entenS: 2, egen: 3 }, tak: { er: 2, ikke: 2, verken: 2, verkenS: 1, enten: 1, entenS: 1, egen: 1 }, krav: [] };
const R4: Oppsett = {
  form: form(4, 2, true), least: 4, most: 6, dypt: 5,
  vekt: { er: 1, ikke: 1, verken: 1, verkenS: 1, egen: 1, venstre: 4, ved: 2, skilt: 1, foran: 2, mellom: 1, ytterst: 1, innerst: 1, ende: 1, ikkeEnde: 1 },
  tak: { er: 1, ikke: 1, verken: 1, verkenS: 1, egen: 1, venstre: 2, ved: 2, skilt: 1, foran: 2, mellom: 1, ytterst: 1, innerst: 1, ende: 1, ikkeEnde: 1 }, krav: [[["venstre", "ved", "foran", "mellom"], 2]],
};
const R5: Oppsett = {
  form: form(5, 3, true), least: 7, most: 9, dypt: 9,
  vekt: { er: 3, ikke: 1, verken: 2, verkenS: 1, enten: 1, entenS: 1, egen: 1, venstre: 5, ved: 3, skilt: 1, foran: 2, mellom: 2, ytterst: 1, innerst: 1, ende: 1, ikkeEnde: 1 },
  tak: { er: 3, ikke: 1, verken: 1, verkenS: 1, enten: 1, entenS: 1, egen: 1, venstre: 3, ved: 2, skilt: 1, foran: 2, mellom: 1, ytterst: 1, innerst: 1, ende: 1, ikkeEnde: 1 }, krav: [[["venstre", "ved", "foran", "mellom"], 3]],
};

/** The place in a line, or none, and what each of them has. */
type Tema = [rad: string | null, ...slag: string[]];
const EN: Tema[] = ["dyr", "instrument", "is", "idrett", "skive", "frukt", "samling", "sykkel", "ballong", "bok", "kostyme", "middag", "planet", "grønnsak", "drage", "koffert", "lykt"].map((s) => [null, s]);
const TO: Tema[] = [[null, "dyr", "sykkel"], [null, "dyr", "paraply"], [null, "instrument", "lue"], [null, "is", "ballong"], [null, "idrett", "sekk"], [null, "frukt", "sekk"], [null, "samling", "lue"], [null, "skive", "genser"], [null, "instrument", "genser"], [null, "idrett", "lue"],
  [null, "kostyme", "ballong"], [null, "kostyme", "godbit"], [null, "bok", "lykt"], [null, "bok", "sekk"], [null, "planet", "koffert"], [null, "planet", "genser"], [null, "middag", "genser"], [null, "grønnsak", "genser"], [null, "dyr", "drage"], [null, "frukt", "drage"], [null, "samling", "koffert"], [null, "is", "drage"]];
const RAD4: Tema[] = [["gate", "dyr"], ["gate", "hus"], ["leir", "telt"], ["leir", "instrument"], ["brygge", "båt"], ["brygge", "fangst"], ["kino", "godbit"], ["kino", "genser"],
  ["tog", "vogn"], ["tog", "dyr"], ["tog", "koffert"], ["rom", "rakett"], ["rom", "planet"], ["kafe", "bord"], ["kafe", "middag"], ["hage", "grønnsak"], ["kø", "is"], ["kø", "ballong"], ["kø", "kostyme"], ["leir", "bok"]];
const RAD5: Tema[] = [["gate", "hus", "dyr"], ["leir", "telt", "instrument"], ["brygge", "båt", "fangst"], ["kino", "genser", "godbit"], ["gate", "hus", "instrument"], ["leir", "telt", "samling"],
  ["tog", "vogn", "dyr"], ["tog", "vogn", "bok"], ["tog", "koffert", "bok"], ["rom", "rakett", "planet"], ["rom", "koffert", "planet"], ["kafe", "bord", "middag"], ["kafe", "genser", "middag"], ["hage", "genser", "grønnsak"],
  ["kø", "ballong", "is"], ["kø", "ballong", "kostyme"], ["kø", "genser", "is"], ["leir", "telt", "bok"], ["gate", "hus", "samling"]];
/** What each board of a round is like. Level 1 has three, the others one. */
export const TRINN: Record<number, { oppsett: Oppsett; tema: Tema[] }[]> = {
  1: [{ oppsett: T3, tema: EN }, { oppsett: T4, tema: EN }, { oppsett: T33, tema: TO }],
  2: [{ oppsett: T44, tema: TO }], 3: [{ oppsett: R4, tema: RAD4 }], 4: [{ oppsett: R5, tema: RAD5 }],
};
export const LEVELS = [1, 2, 3, 4] as const;

/** A board as it is kept in the question: only ids, text and numbers, so the same seed gives the very same one. */
export interface Brett { level: number; form: Form; rad: string | null; navn: string[]; slag: string[]; ting: string[][]; /** The row of each column: the answer. */ row: number[]; clues: Utsagn[]; tekst: string[]; start: string }
export const historie = (b: Pick<Brett, "rad" | "navn" | "slag" | "ting">): Historie => ({
  rad: b.rad ? RAD.get(b.rad)! : null, navn: b.navn, slag: b.slag.map((s) => SLAG.get(s)!), ting: b.slag.map((s, k) => b.ting[k].map((id) => SLAG.get(s)!.ting.find((t) => t.id === id)!)),
});
/** Five columns in each of three groups: only words with room over a narrow column. «gullfisk» has eight letters, and thin ones. */
export const SMAL = 8;

/** The properties the things drawn are all sure about, and that some have and some have not. */
export function egenskaper(f: Form, h: Historie): Egenskap[] {
  return h.slag.flatMap((s, k) => {
    const g = f.rad ? k + 1 : k, cols = colsOf(f, g), ids = h.ting[k].map((t) => t.id);
    return s.egen.flatMap((p, i) => {
      const ut = cols.filter((_, j) => p.nei.includes(ids[j]));
      return ids.every((id) => p.ja.includes(id) || p.nei.includes(id)) && ut.length && ut.length < f.n ? [{ g, i, ut }] : [];
    });
  });
}

/** One board. `not`: the kinds of things already used in this round. */
export function lag(level: number, step: number, r: Rng, not: readonly string[] = []): Brett {
  const { oppsett, tema } = TRINN[level][step], { form: f } = oppsett;
  const fresh = tema.filter(([, ...s]) => !s.some((x) => not.includes(x)));
  for (;;) {
    const [rad, ...slag] = r.pick(fresh), navn = shuffle(NAVN, r).slice(0, f.n);
    const ting = slag.map((s) => shuffle(SLAG.get(s)!.ting.filter((t) => f.n < 5 || t.ord.length < SMAL || t.id === "gullfisk"), r).slice(0, f.n).map((t) => t.id));
    const h = historie({ rad, navn, slag, ting }), row = tilfeldig(f, r);
    const clues = ledetråder(oppsett, row, egenskaper(f, h), r, (u) => si(f, h, u).length > 0);
    if (!clues) continue;
    return { level, form: f, rad, navn, slag, ting, row, clues, tekst: ord(f, h, clues, r), start: start(h) };
  }
}

/** What a story is about, as one word: «tog vogn dyr». */
export const emne = (b: Pick<Brett, "rad" | "slag">): string => [b.rad ?? "", ...b.slag].join(" ").trim();
/** What the stories of a round will be about. Only level 1 is made to find out: a big board takes its time, and there the first draw decides (`lag`), but for the rare one that gives no clues. */
export function emner(level: number, seed: number): string[] {
  const r = rng(seed);
  if (level > 1) { const [rad, ...slag] = r.pick(TRINN[level][0].tema); return [emne({ rad, slag })]; }
  return runde(level, r).map(emne);
}
/** The boards of a round. The three of level 1 are a stair, and no kind of thing comes twice in them. */
export function runde(level: number, r: Rng): Brett[] {
  const used: string[] = [];
  return TRINN[level].map((_, step) => { const b = lag(level, step, r, used); used.push(...b.slag); return b; });
}

/** The sentences. Where there are several ways to say a thing, one that does not begin like the others is best. */
function ord(f: Form, h: Historie, clues: readonly Utsagn[], r: Rng): string[] {
  const begun: string[] = [];
  return clues.map((u) => {
    const ways = shuffle(si(f, h, u), r), first = (s: string) => s.split(" ").slice(0, 2).join(" ");
    const best = ways.sort((a, b) => begun.filter((x) => x === first(a)).length - begun.filter((x) => x === first(b)).length)[0];
    begun.push(first(best));
    return best;
  });
}
