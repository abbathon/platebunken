/**
 * The games on her wall (plan §8), each tied to the curriculum she is taught: LK20 as in force
 * from 1 August 2026 — MAT01-06, NOR01-08, ENG01-06 — read from Udir's own data (data.udir.no,
 * 2026-11-30). The code beside each level names the competence-aim set it serves (KV1021 is
 * "matematikk etter 2. trinn", and so on). She picks the level herself; a level is the grade
 * whose aims it practises.
 *
 * Every question is made from a seeded generator (engine.ts), so a test can make any of them
 * again and check it. The words are written here, plainly, for a Norwegian child; nothing is
 * fetched.
 */
import { mix, shuffle, type Game, type Question, type Rng } from "./engine.ts";

export const SUBJECT_NAME: Record<Game["subject"], string> = {
  matte: "Matte", norsk: "Norsk", engelsk: "Engelsk", naturfag: "Naturfag", samfunnsfag: "Samfunnsfag",
};

/** Four choices with the right one somewhere among them, never twice the same. */
function choose(prompt: string, right: string, wrong: string[], r: Rng, extra: Partial<Question> = {}): Question {
  const others = shuffle([...new Set(wrong.filter((w) => w !== right))], r).slice(0, 3);
  const choices = shuffle([right, ...others], r);
  return { kind: "choose", prompt, choices, answer: choices.indexOf(right), ...extra } as Question;
}
const type = (prompt: string, answer: string | number, extra: Partial<Question> = {}): Question =>
  ({ kind: "type", prompt, answer: String(answer), ...extra }) as Question;
const near = (n: number, r: Rng, spread = 3, min = 0) => Array.from({ length: 6 }, () => n + r.int(-spread, spread)).filter((x) => x !== n && x >= min).map(String);
const fmt = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");

// ── Matte ───────────────────────────────────────────────────────────

/** Regnestjerner: mental arithmetic, from adding within 20 to percent and negative numbers. */
const regn: Game = {
  id: "regn", subject: "matte", name: "Regnestjerner", about: "Hoderegning: pluss, minus, ganging, deling og mer",
  levels: [2, 3, 4, 5, 6, 7],
  make(level, r) {
    switch (level) {
      case 2: { // KV1021: addisjon og subtraksjon; likhetstegnet som relasjonelt symbol
        const a = r.int(2, 12), b = r.int(1, 20 - a);
        const k = r.int(0, 2);
        if (k === 0) return type(`${a} + ${b} =`, a + b);
        if (k === 1) return type(`${a + b} − ${b} =`, a);
        return type(`${a} + ☐ = ${a + b}`, b, { hint: "Hvilket tall mangler?" });
      }
      case 3: { // KV1022: dobling og halvering; multiplikasjon ved gruppering; + og − til 100
        const k = r.int(0, 3);
        if (k === 0) { const n = r.int(3, 50); return type(`Det dobbelte av ${n} er`, n * 2); }
        if (k === 1) { const n = r.int(2, 50) * 2; return type(`Halvparten av ${n} er`, n / 2); }
        if (k === 2) { const t = r.pick([2, 5, 10]), n = r.int(1, 10); return type(`${n} · ${t} =`, n * t); }
        const a = r.int(10, 90), b = r.int(1, 100 - a);
        return r.next() < 0.5 ? type(`${a} + ${b} =`, a + b) : type(`${a + b} − ${a} =`, b);
      }
      case 4: { // KV1023: divisjon og sammenhengen mellom de fire regneartene
        const a = r.int(2, 10), b = r.int(2, 10);
        const k = r.int(0, 2);
        if (k === 0) return type(`${a} · ${b} =`, a * b);
        if (k === 1) return type(`${a * b} : ${a} =`, b);
        return type(`${a} · ☐ = ${a * b}`, b, { hint: "Hvilket tall mangler?" });
      }
      case 5: { // KV1024: brøk som del av en mengde; ligninger
        const k = r.int(0, 2);
        if (k === 0) { const d = r.pick([2, 3, 4, 5, 10]), n = d * r.int(2, 10); return type(`1/${d} av ${n} er`, n / d); }
        if (k === 1) { const d = r.pick([3, 4, 5]), t = r.int(2, d - 1), n = d * r.int(2, 6); return type(`${t}/${d} av ${n} er`, (n / d) * t); }
        const x = r.int(2, 12);
        if (r.next() < 0.5) { const b = r.int(2, 40); return type(`x + ${b} = ${x + b}.  x =`, x); }
        const m = r.int(2, 9);
        return type(`${m} · x = ${m * x}.  x =`, x);
      }
      case 6: { // KV1025: regning med desimaltall
        const k = r.int(0, 2);
        if (k === 0) { const a = r.int(1, 90) / 10, b = r.int(1, 90) / 10; return type(`${fmt(a)} + ${fmt(b)} =`, Math.round((a + b) * 10) / 10); }
        if (k === 1) { const a = r.int(11, 99) / 10, m = r.pick([10, 100]); return type(`${fmt(a)} · ${m} =`, Math.round(a * m)); }
        const a = r.int(20, 99) / 10, b = r.int(1, Math.floor(a * 10) - 1) / 10;
        return type(`${fmt(a)} − ${fmt(b)} =`, Math.round((a - b) * 10) / 10);
      }
      default: { // 7, KV1026: prosent, negative tall, regnerekkefølge
        const k = r.int(0, 2);
        if (k === 0) { const p = r.pick([10, 20, 25, 50, 75]), n = r.pick([20, 40, 60, 80, 100, 200, 400]); return type(`${p} % av ${n} er`, (p / 100) * n); }
        if (k === 1) { const a = r.int(-10, 10), b = r.int(1, 15); return r.next() < 0.5 ? type(`${a} − ${b} =`, a - b) : type(`${a - b} + ${b} =`, a); }
        const a = r.int(2, 9), b = r.int(2, 9), c = r.int(2, 9);
        return r.next() < 0.5 ? type(`${a} + ${b} · ${c} =`, a + b * c, { hint: "Gange før pluss" }) : type(`(${a} + ${b}) · ${c} =`, (a + b) * c);
      }
    }
  },
};

/** A clock face with fixed hands, for a question. Its own small drawing; the wall's keeps time. */
export function clockFace(h: number, m: number): string {
  const ticks = Array.from({ length: 12 }, (_, i) => `<line x1="50" y1="7" x2="50" y2="${i % 3 ? 12 : 15}" transform="rotate(${i * 30} 50 50)" class="sp-clock__tick"/>`).join("");
  const nums = Array.from({ length: 12 }, (_, i) => {
    const n = i || 12, a = (i / 12) * Math.PI * 2;
    return `<text x="${(50 + Math.sin(a) * 31).toFixed(1)}" y="${(50 - Math.cos(a) * 31).toFixed(1)}" class="sp-clock__num">${n}</text>`;
  }).join("");
  const ha = ((h % 12) + m / 60) * 30, ma = m * 6;
  return `<svg class="sp-clock" viewBox="0 0 100 100" aria-label="Klokke"><circle cx="50" cy="50" r="47" class="sp-clock__rim"/>${ticks}${nums}
    <line x1="50" y1="54" x2="50" y2="30" class="sp-clock__h" transform="rotate(${ha} 50 50)"/>
    <line x1="50" y1="56" x2="50" y2="15" class="sp-clock__m" transform="rotate(${ma} 50 50)"/>
    <circle cx="50" cy="50" r="3" class="sp-clock__pin"/></svg>`;
}

const HOURS = ["tolv", "ett", "to", "tre", "fire", "fem", "seks", "sju", "åtte", "ni", "ti", "elleve"];
const hw = (h: number) => HOURS[((h % 12) + 12) % 12];
/** The clock in words as taught: "kvart over tre", "ti på halv fire". */
export function words(h: number, m: number): string {
  const n = hw(h + 1);
  return ({ 0: hw(h), 5: `fem over ${hw(h)}`, 10: `ti over ${hw(h)}`, 15: `kvart over ${hw(h)}`, 20: `ti på halv ${n}`, 25: `fem på halv ${n}`,
    30: `halv ${n}`, 35: `fem over halv ${n}`, 40: `ti over halv ${n}`, 45: `kvart på ${n}`, 50: `ti på ${n}`, 55: `fem på ${n}` } as Record<number, string>)[m];
}
const hm = (h: number, m: number) => `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;

/** Klokka: read the analog clock, then time spans. KV1021 (analog og digital klokke), KV1024 (oppgaver om tid). */
const klokke: Game = {
  id: "klokke", subject: "matte", name: "Klokka", about: "Les klokka, og regn med tid",
  levels: [2, 3, 4, 5, 6, 7],
  make(level, r) {
    if (level <= 4) {
      const h = r.int(1, 12);
      const m = level === 2 ? r.pick([0, 30]) : level === 3 ? r.pick([0, 15, 30, 45]) : r.int(0, 11) * 5;
      const right = words(h, m);
      const wrong = [words(h + 1, m), words(h, (m + 30) % 60), words(h - 1, m), words(h, (m + 15) % 60), words(h + 1, (m + 45) % 60)];
      if (level === 4 && r.next() < 0.5) {
        // Ettermiddag: the same face, read on the 24-hour clock.
        return type("Det er ettermiddag. Hva viser klokka, digitalt?", hm(h === 12 ? 12 : h + 12, m), { visual: clockFace(h, m), accept: [hm(h === 12 ? 12 : h + 12, m).replace(":", "."), hm(h === 12 ? 12 : h + 12, m).replace(":", "")], hint: "Skriv som 15:30" });
      }
      return choose("Hva er klokka?", right, wrong, r, { visual: clockFace(h, m) });
    }
    // 5–7: how long between two times; 7 also across midday and in hours and minutes.
    const startH = r.int(7, level === 7 ? 20 : 14), startM = r.int(0, 11) * 5;
    const span = level === 5 ? r.pick([15, 30, 45, 60, 90]) : level === 6 ? r.int(2, 30) * 5 : r.int(6, 50) * 5;
    const end = startH * 60 + startM + span;
    if (level === 7 && r.next() < 0.5) {
      return type(`Filmen begynner ${hm(startH, startM)} og varer i ${Math.floor(span / 60)} t ${span % 60} min. Når er den ferdig?`, hm(Math.floor(end / 60) % 24, end % 60),
        { accept: [hm(Math.floor(end / 60) % 24, end % 60).replace(":", ".")], hint: "Skriv som 18:45" });
    }
    return type(`Fra ${hm(startH, startM)} til ${hm(Math.floor(end / 60) % 24, end % 60)}. Hvor mange minutter?`, span, { unit: "min" });
  },
};

/** Tallmønster: counting, odd and even, comparing, and the order of numbers. */
const tall: Game = {
  id: "tall", subject: "matte", name: "Tallmønster", about: "Telling, partall og oddetall, større og mindre",
  levels: [2, 3, 4, 5, 6, 7],
  make(level, r) {
    switch (level) {
      case 2: { // KV1021: telle framlengs og baklengs med ulik differanse; partall og oddetall
        if (r.next() < 0.35) { const n = r.int(1, 40); return choose(`Er ${n} et partall eller et oddetall?`, n % 2 ? "Oddetall" : "Partall", [n % 2 ? "Partall" : "Oddetall"], r); }
        const step = r.pick([1, 2, 5, 10]) * (r.next() < 0.3 ? -1 : 1), start = step > 0 ? r.int(0, 20) : r.int(40, 60);
        const seq = Array.from({ length: 5 }, (_, i) => start + step * i);
        return type(`${seq.slice(0, 4).join(", ")}, …  Hva kommer nå?`, seq[4]);
      }
      case 3: { // KV1022: likhets- og ulikhetstegn som relasjonelle symboler
        const a = r.int(2, 20), b = r.int(2, 20), c = r.int(2, 30), d = r.int(2, 30);
        const L = a + b, R = c + d - (r.next() < 0.3 ? 0 : r.int(-3, 3));
        const sign = L < R ? "<" : L > R ? ">" : "=";
        return choose(`${a} + ${b}  ☐  ${R}`, sign, ["<", ">", "="], r, { hint: "Velg tegnet som passer" });
      }
      case 4: { // KV1023: strukturer og mønstre
        const m = r.int(2, 9), s = r.int(1, 5);
        const seq = Array.from({ length: 5 }, (_, i) => m * (s + i));
        return type(`${seq.slice(0, 4).join(", ")}, …  Hva kommer nå?`, seq[4]);
      }
      case 5: { // KV1024: brøk som tall på tallinjen
        const fr = shuffle([[1, 2], [1, 3], [1, 4], [2, 3], [3, 4], [1, 5], [2, 5], [3, 5], [1, 10]], r).slice(0, 3);
        const answer = [...fr].sort((x, y) => x[0] / x[1] - y[0] / y[1]).map(([a, b]) => `${a}/${b}`);
        return { kind: "order", prompt: "Sett brøkene i rekkefølge, minst først", items: mix(answer, r), answer };
      }
      case 6: { // KV1025: sammenligne desimaltall med ulikt antall desimaler
        const xs = new Set<string>();
        while (xs.size < 4) xs.add(fmt(r.pick([r.int(1, 9) / 10, r.int(1, 99) / 100, r.int(1, 999) / 1000, r.int(1, 19) / 10])));
        const answer = [...xs].sort((a, b) => Number(a.replace(",", ".")) - Number(b.replace(",", ".")));
        return { kind: "order", prompt: "Sett tallene i rekkefølge, minst først", items: mix(answer, r), answer };
      }
      default: { // 7, KV1026: negative tall
        const xs = new Set<number>();
        while (xs.size < 4) xs.add(r.int(-20, 15));
        const answer = [...xs].sort((a, b) => a - b).map(String);
        return { kind: "order", prompt: "Sett tallene i rekkefølge, minst først", items: mix(answer, r), answer };
      }
    }
  },
};

const UKEDAGER = ["mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag", "søndag"];
const MÅNEDER = ["januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember"];
const DAGER_I = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Kalender: the weekdays and months in order, and the calendar. KV1021: tid ved hjelp av kalender. */
const kalender: Game = {
  id: "kalender", subject: "matte", name: "Kalender", about: "Ukedager og måneder i riktig rekkefølge",
  levels: [2, 3, 4],
  make(level, r) {
    if (level === 2) {
      if (r.next() < 0.5) {
        const i = r.int(0, 6);
        return choose(`Hvilken dag kommer etter ${UKEDAGER[i]}?`, UKEDAGER[(i + 1) % 7], UKEDAGER, r);
      }
      const s = r.int(0, 3), pick = UKEDAGER.slice(s, s + 4);
      return { kind: "order", prompt: "Sett ukedagene i riktig rekkefølge", items: mix(pick, r), answer: pick };
    }
    if (level === 3) {
      if (r.next() < 0.5) {
        const i = r.int(0, 11);
        return choose(`Hvilken måned kommer før ${MÅNEDER[i]}?`, MÅNEDER[(i + 11) % 12], MÅNEDER, r);
      }
      const s = r.int(0, 8), pick = MÅNEDER.slice(s, s + 4);
      return { kind: "order", prompt: "Sett månedene i riktig rekkefølge", items: mix(pick, r), answer: pick };
    }
    const k = r.int(0, 2);
    if (k === 0) { const i = r.int(0, 11); return choose(`Hvor mange dager har ${MÅNEDER[i]}?`, String(DAGER_I[i]), ["28", "29", "30", "31"], r, { hint: i === 1 ? "Ikke i skuddår" : undefined }); }
    if (k === 1) { const i = r.int(0, 6), n = r.int(2, 6); return choose(`I dag er det ${UKEDAGER[i]}. Hvilken dag er det om ${n} dager?`, UKEDAGER[(i + n) % 7], UKEDAGER, r); }
    const i = r.int(0, 11);
    return type(`Hvilket nummer har ${MÅNEDER[i]} i året?`, i + 1, { hint: "Januar er nummer 1" });
  },
};

// ── Norsk ───────────────────────────────────────────────────────────

/** [word, a riddle that names it]. Bokmål, everyday, a child's own world. */
const STAV: Record<number, [string, string][]> = {
  2: [["sol", "Den skinner på himmelen om dagen"], ["bil", "Den har fire hjul og kjører på veien"], ["hus", "Her bor man"], ["is", "Kald og god om sommeren"],
    ["mus", "Et lite dyr som liker ost"], ["ku", "Den gir oss melk"], ["mor", "Et annet ord for mamma"], ["bok", "Du leser i den"], ["fot", "Du har to, og står på dem"],
    ["nese", "Du lukter med den"], ["sko", "Du har dem på føttene"], ["bade", "Det gjør du i vann om sommeren"], ["leke", "Det gjør barn i friminuttet"], ["mat", "Det spiser du"]],
  3: [["katt", "Et dyr som sier mjau"], ["hund", "Et dyr som bjeffer"], ["fisk", "Den svømmer i vannet"], ["snø", "Hvit og kald, kommer om vinteren"], ["stol", "Du sitter på den"],
    ["skole", "Her går du hver dag og lærer"], ["blomst", "Den vokser og lukter godt"], ["sykkel", "Den har to hjul og pedaler"], ["vinter", "Den kalde årstiden"], ["frukt", "Eple og banan er …"],
    ["tre", "Det har stamme og grener"], ["kake", "Den spiser vi i bursdager"], ["lampe", "Den gir lys"], ["måne", "Den lyser på himmelen om natta"]],
  4: [["ball", "Du sparker eller kaster den"], ["hoppe", "Det gjør en kenguru"], ["sommer", "Den varme årstiden"], ["vott", "Du har den på hånda når det er kaldt"], ["takk", "Det sier du når du får noe"],
    ["bakke", "Du aker ned den om vinteren"], ["hytte", "Et lite hus på fjellet"], ["dukke", "En leke som ser ut som et menneske"], ["gutt", "Et barn som ikke er jente"], ["drikke", "Det gjør du når du er tørst"],
    ["sove", "Det gjør du om natta"], ["venn", "En du liker å være sammen med"], ["vann", "Du drikker det, og fisk bor i det"], ["sukker", "Søtt, og i kaker"]],
  5: [["skje", "Du spiser suppe med den"], ["kjole", "Et klesplagg med skjørt"], ["hjerte", "Det slår i brystet ditt"], ["gjest", "En som kommer på besøk"], ["skjorte", "Et klesplagg med knapper og krage"],
    ["kjøkken", "Her lager man mat"], ["hjul", "En bil har fire"], ["gjerde", "Det står rundt en hage"], ["skjegg", "Hår i ansiktet til voksne menn"], ["kjeks", "Tørre, små kaker"],
    ["hjem", "Der du bor"], ["skjelett", "Alle knoklene i kroppen"], ["kjøtt", "Det kommer fra dyr, og man spiser det"], ["gjøk", "En fugl som roper navnet sitt"]],
  6: [["fjell", "Høyt og bratt, med snø på toppen"], ["glad", "Det motsatte av lei seg"], ["tidlig", "Det motsatte av sent"], ["hvordan", "Et spørreord: … har du det?"], ["hvorfor", "Et spørreord: … er himmelen blå?"],
    ["kveld", "Tiden mellom ettermiddag og natt"], ["jord", "Planeten vi bor på, eller det som er i blomsterpotta"], ["ord", "Setninger er laget av dem"], ["lyd", "Det du hører"], ["fjær", "Fuglene har dem"],
    ["vegg", "Et rom har fire"], ["dyr", "Hest, katt og elg er …"], ["selv", "Jeg gjorde det helt …"], ["bord", "Du spiser ved det"]],
  7: [["biblioteket", "Her låner du bøker (bestemt form)"], ["matematikk", "Faget med tall og regning"], ["temperatur", "Hvor varmt eller kaldt det er"], ["informasjon", "Opplysninger og fakta"], ["eventyr", "En fortelling om troll og prinsesser"],
    ["datamaskin", "Den har skjerm og tastatur"], ["forskjellig", "Ikke lik"], ["egentlig", "Et ord for 'i virkeligheten'"], ["vanskelig", "Det motsatte av lett"], ["spennende", "Det motsatte av kjedelig"],
    ["overraskelse", "Noe du ikke visste skulle skje"], ["undersøke", "Å se nøye etter"], ["kjærlighet", "Det man føler for noen man er glad i"], ["nysgjerrig", "En som vil vite mye"]],
};

/** Stav ordet: the letters jumbled, and a riddle. KV1021 (bokstavlyder til ord), KV1109 (rettskriving). */
const stav: Game = {
  id: "stav", subject: "norsk", name: "Stav ordet", about: "Gjett ordet, og skriv det riktig",
  levels: [2, 3, 4, 5, 6, 7],
  make(level, r) {
    const [word, riddle] = r.pick(STAV[level]);
    let jumbled = word;
    for (let k = 0; k < 8 && jumbled === word; k++) jumbled = shuffle([...word], r).join("");
    return type(riddle, word, { visual: `<div class="sp-tiles">${[...jumbled].map((c) => `<span>${c.toLocaleUpperCase("nb")}</span>`).join("")}</div>`, hint: "Bokstavene er blandet" });
  },
};

/** Rhyming families and syllable counts, for 2.–3. KV1021: leke med rim og rytme, lytte ut stavelser. */
const RIM = [["sol", "stol", "fiol"], ["hus", "mus", "lus", "brus"], ["katt", "hatt", "matt", "natt"], ["bil", "pil", "smil"], ["ball", "fall", "hall"],
  ["sko", "ro", "bro"], ["fisk", "disk", "visk"], ["kake", "rake", "bake", "smake"], ["måne", "låne"], ["snø", "sjø", "frø"], ["hund", "lund"],
  ["is", "pris", "gris", "ris"], ["seng", "eng", "streng"]];
const STAVELSER: [string, number][] = [["sol", 1], ["hus", 1], ["katt", 1], ["kake", 2], ["eple", 2], ["skole", 2], ["blomster", 2], ["banan", 2], ["sommerfugl", 3],
  ["elefant", 3], ["paraply", 3], ["sjokolade", 4], ["krokodille", 4], ["tomat", 2], ["appelsin", 3], ["fotball", 2], ["is", 1]];

const rim: Game = {
  id: "rim", subject: "norsk", name: "Rim og stavelser", about: "Finn ordet som rimer, og klapp stavelsene",
  levels: [2, 3],
  make(level, r) {
    if (r.next() < 0.5) {
      const [a, b] = shuffle(r.pick(RIM), r);
      const wrong = RIM.filter((f) => !f.includes(a)).flat();
      return choose(`Hvilket ord rimer på «${a}»?`, b, shuffle(wrong, r), r);
    }
    const pool = level === 2 ? STAVELSER.filter(([, n]) => n <= 3) : STAVELSER;
    const [w, n] = r.pick(pool);
    return choose(`Hvor mange stavelser har «${w}»?`, String(n), ["1", "2", "3", "4"], r, { hint: "Klapp ordet" });
  },
};

const SUBST = ["hund", "bil", "skole", "eple", "jente", "gutt", "bok", "stol", "fjell", "venn", "sykkel", "lærer", "sko", "regn"];
const VERB = ["løper", "spiser", "leser", "synger", "hopper", "sover", "skriver", "tegner", "svømmer", "danser", "ler", "bygger"];
const ADJ = ["stor", "liten", "rød", "glad", "kald", "rask", "snill", "høy", "myk", "morsom", "varm", "stille"];
/** [ubestemt entall, bestemt entall, ubestemt flertall, bestemt flertall]. Regular and a few common irregular ones. */
const BØY: string[][] = [["en bil", "bilen", "biler", "bilene"], ["en katt", "katten", "katter", "kattene"], ["ei jente", "jenta", "jenter", "jentene"],
  ["et eple", "eplet", "epler", "eplene"], ["et hus", "huset", "hus", "husene"], ["en bok", "boka", "bøker", "bøkene"], ["en gutt", "gutten", "gutter", "guttene"],
  ["et barn", "barnet", "barn", "barna"], ["en fot", "foten", "føtter", "føttene"], ["en mann", "mannen", "menn", "mennene"]];
/** [infinitiv, presens, preteritum, presens perfektum]. */
const VERBBØY: string[][] = [["å spise", "spiser", "spiste", "har spist"], ["å lese", "leser", "leste", "har lest"], ["å hoppe", "hopper", "hoppet", "har hoppet"],
  ["å synge", "synger", "sang", "har sunget"], ["å gå", "går", "gikk", "har gått"], ["å sove", "sover", "sov", "har sovet"], ["å skrive", "skriver", "skrev", "har skrevet"],
  ["å kaste", "kaster", "kastet", "har kastet"], ["å være", "er", "var", "har vært"], ["å se", "ser", "så", "har sett"], ["å drikke", "drikker", "drakk", "har drukket"]];
const OK = ["substantiv", "verb", "adjektiv"];

/** Ordklasser og bøying. KV1108 (bøying av verb, substantiv og adjektiv), KV1109 (ordklasser). */
const ordklasse: Game = {
  id: "ordklasse", subject: "norsk", name: "Ordklasser", about: "Substantiv, verb og adjektiv, og hvordan ord bøyes",
  levels: [3, 4, 5, 6, 7],
  make(level, r) {
    if (level <= 4) {
      const k = r.int(0, 2), w = r.pick([SUBST, VERB, ADJ][k]);
      return choose(`Hvilken ordklasse er «${w}»?`, OK[k], OK, r, { hint: level === 3 ? "Ting · noe man gjør · hvordan noe er" : undefined });
    }
    if (level === 5) {
      const row = r.pick(BØY), form = r.int(1, 3);
      const asks = ["", "Bestemt form entall", "Ubestemt form flertall", "Bestemt form flertall"];
      // Bokmål allows -en for a feminine noun's definite form (jenta/jenten, boka/boken), and -ene for barna.
      const alt = form === 1 && row[1].endsWith("a") ? [row[1].slice(0, -1) + "en"] : form === 3 && row[3] === "barna" ? ["barnene"] : undefined;
      return type(`${row[0]}  →  ${asks[form]}:`, row[form], { accept: alt });
    }
    if (level === 6) {
      const row = r.pick(VERBBØY), form = r.int(1, 3);
      const asks = ["", "I dag (presens):", "I går (preteritum):", "Har … (perfektum):"];
      const bare = row[form].replace(/^har /, "");
      // Weak verbs take -et or -a in bokmål (hoppet/hoppa, kastet/kasta).
      const a = bare.endsWith("et") && form >= 2 ? [bare.slice(0, -2) + "a"] : [];
      return type(`${row[0]}  →  ${asks[form]}`, bare, { accept: [row[form], ...a, ...a.map((x) => `har ${x}`)] });
    }
    // 7: setningsledd og flere ordklasser
    const set: [string, string, string[]][] = [
      ["Hun løp fort.", "fort", ["adverb", "adjektiv", "verb", "substantiv"]],
      ["Katten ligger under bordet.", "under", ["preposisjon", "adverb", "verb", "substantiv"]],
      ["Vi spiser middag nå.", "vi", ["pronomen", "substantiv", "verb", "preposisjon"]],
      ["Boka ligger på hylla.", "på", ["preposisjon", "pronomen", "adverb", "verb"]],
      ["Han er alltid blid.", "alltid", ["adverb", "adjektiv", "pronomen", "verb"]],
      ["De gikk hjem sammen.", "de", ["pronomen", "substantiv", "adverb", "preposisjon"]],
      ["Den røde sykkelen er ny.", "røde", ["adjektiv", "adverb", "substantiv", "verb"]],
      ["Jeg og du er venner.", "og", ["konjunksjon", "preposisjon", "pronomen", "adverb"]],
    ];
    const [s, w, opts] = r.pick(set);
    return choose(`«${s}»  Hvilken ordklasse er «${w}»?`, opts[0], opts.slice(1), r);
  },
};

/** Skilletegn og store bokstaver. KV1021 (store og små bokstaver, punktum, spørsmålstegn, utropstegn), KV1108 (komma). */
const tegn: Game = {
  id: "tegn", subject: "norsk", name: "Skilletegn", about: "Punktum, spørsmålstegn, utropstegn, komma og store bokstaver",
  levels: [2, 3, 4],
  make(level, r) {
    if (level === 2) {
      const set: [string, string][] = [["Hva heter du", "?"], ["Jeg liker is", "."], ["Pass deg", "!"], ["Hvor bor du", "?"], ["Vi har en katt", "."], ["Hurra", "!"],
        ["Kan du hjelpe meg", "?"], ["Sola skinner i dag", "."], ["Stopp", "!"], ["Når er det jul", "?"], ["Hunden heter Bamse", "."]];
      const [s, t] = r.pick(set);
      return choose(`Hvilket tegn skal stå på slutten?  «${s} ☐»`, t, [".", "?", "!"], r);
    }
    if (level === 3) {
      const set: [string, string[]][] = [["Jeg bor i Norge.", ["jeg bor i Norge.", "Jeg bor i norge.", "jeg bor i norge."]], ["Ola og Kari går på skolen.", ["ola og kari går på skolen.", "Ola og kari går på skolen.", "ola og Kari går på skolen."]],
        ["I dag er det mandag.", ["i dag er det mandag.", "I dag er det Mandag.", "i Dag er det mandag."]], ["Vi skal til Bergen i juli.", ["vi skal til bergen i juli.", "Vi skal til bergen i Juli.", "Vi skal til Bergen i Juli."]],
        ["Hunden min heter Luna.", ["hunden min heter luna.", "Hunden min heter luna.", "Hunden Min heter Luna."]]];
      const [right, wrong] = r.pick(set);
      return choose("Hvilken setning er skrevet riktig?", right, wrong, r, { hint: "Stor bokstav først, og i navn" });
    }
    const set: [string, string[]][] = [["Jeg kjøpte melk, brød og ost.", ["Jeg kjøpte melk brød og ost.", "Jeg kjøpte, melk brød og ost.", "Jeg kjøpte melk brød, og ost."]],
      ["Hvis det regner, tar vi med paraply.", ["Hvis det regner tar vi med paraply.", "Hvis, det regner tar vi med paraply.", "Hvis det, regner tar vi med paraply."]],
      ["Vi har katt, hund og fisk.", ["Vi har katt hund og fisk.", "Vi har, katt hund og fisk.", "Vi, har katt hund og fisk."]],
      ["Da vi kom hjem, var det mørkt.", ["Da vi kom hjem var det mørkt.", "Da vi, kom hjem var det mørkt.", "Da, vi kom hjem var det mørkt."]]];
    const [right, wrong] = r.pick(set);
    return choose("Hvor skal kommaet stå?", right, wrong, r);
  },
};

const ORDBOK = ["appelsin", "banan", "bjørn", "drage", "elefant", "fisk", "giraff", "hest", "is", "jakke", "kake", "løve", "mus", "nisse", "orm", "pære", "rev", "sol", "tog", "ugle", "vind", "ørn", "ål", "bål", "bær", "båt", "and", "ape", "anker"];
/** Ordbok: alphabetical order, as a dictionary has it, æ ø å last. KV1108/KV1109: bruke ordbøker og kilder. */
const ordbok: Game = {
  id: "ordbok", subject: "norsk", name: "Ordbok", about: "Sett ordene i alfabetisk rekkefølge",
  levels: [2, 3, 4],
  make(level, r) {
    const pool = level === 2 ? ORDBOK.filter((w) => !/^[æøå]/.test(w) && !["bjørn", "bål", "bær", "båt", "ape", "anker", "and"].includes(w)) : ORDBOK;
    let items: string[] = [];
    for (let k = 0; k < 20; k++) {
      items = shuffle(pool, r).slice(0, level === 2 ? 3 : 4);
      // At level 4, two words that start alike, so the second letter decides.
      if (level < 4 || new Set(items.map((w) => w[0])).size < items.length) break;
    }
    const answer = [...items].sort((a, b) => a.localeCompare(b, "nb"));
    return { kind: "order", prompt: "Sett ordene i alfabetisk rekkefølge", items: mix(answer, r), answer };
  },
};

// ── Engelsk ─────────────────────────────────────────────────────────

/** [norsk, english], by level: the high-frequency words of each stage. */
const WORDS: Record<number, [string, string][]> = {
  2: [["rød", "red"], ["blå", "blue"], ["grønn", "green"], ["gul", "yellow"], ["svart", "black"], ["hvit", "white"], ["katt", "cat"], ["hund", "dog"],
    ["fugl", "bird"], ["fisk", "fish"], ["mamma", "mum"], ["pappa", "dad"], ["en", "one"], ["to", "two"], ["tre", "three"], ["ti", "ten"], ["hei", "hello"], ["takk", "thank you"], ["ja", "yes"], ["nei", "no"]],
  3: [["eple", "apple"], ["melk", "milk"], ["brød", "bread"], ["hode", "head"], ["hånd", "hand"], ["øye", "eye"], ["bok", "book"], ["stol", "chair"], ["bord", "table"],
    ["bror", "brother"], ["søster", "sister"], ["hus", "house"], ["sol", "sun"], ["is", "ice cream"], ["vær så snill", "please"], ["unnskyld", "sorry"]],
  4: [["mandag", "Monday"], ["fredag", "Friday"], ["januar", "January"], ["sommer", "summer"], ["vinter", "winter"], ["regn", "rain"], ["snø", "snow"], ["jakke", "jacket"],
    ["sko", "shoes"], ["skole", "school"], ["venn", "friend"], ["glad", "happy"], ["lei seg", "sad"], ["sulten", "hungry"], ["trøtt", "tired"], ["kald", "cold"]],
  5: [["å løpe", "to run"], ["å svømme", "to swim"], ["å synge", "to sing"], ["å skrive", "to write"], ["å kjøpe", "to buy"], ["stor", "big"], ["liten", "small"],
    ["gammel", "old"], ["ny", "new"], ["rask", "fast"], ["sterk", "strong"], ["vanskelig", "difficult"], ["lett", "easy"], ["alltid", "always"], ["aldri", "never"]],
  6: [["ansikt", "face"], ["skulder", "shoulder"], ["kjøkken", "kitchen"], ["nabo", "neighbour"], ["by", "town"], ["fjell", "mountain"], ["skog", "forest"], ["været", "the weather"],
    ["å huske", "to remember"], ["å glemme", "to forget"], ["å lære", "to learn"], ["å forklare", "to explain"], ["nysgjerrig", "curious"], ["redd", "afraid"], ["stolt", "proud"]],
  7: [["miljø", "environment"], ["samfunn", "society"], ["oppfinnelse", "invention"], ["eventyr", "fairy tale"], ["kunnskap", "knowledge"], ["å bestemme", "to decide"],
    ["å beskrive", "to describe"], ["å sammenligne", "to compare"], ["pålitelig", "reliable"], ["viktig", "important"], ["forskjellig", "different"], ["til slutt", "finally"]],
};

/** Words: Norwegian to English and back. KV1030 (høyfrekvente ord, høflighetsuttrykk), KV1031/KV1032 (ord og uttrykk, variert ordforråd). */
const ord: Game = {
  id: "ord", subject: "engelsk", name: "Words", about: "Hva heter det på engelsk?",
  levels: [2, 3, 4, 5, 6, 7],
  make(level, r) {
    const pool = WORDS[level];
    const [no, en] = r.pick(pool);
    if (r.next() < 0.6) return choose(`Hva heter «${no}» på engelsk?`, en, pool.map((p) => p[1]), r);
    return choose(`What is «${en}» in Norwegian?`, no, pool.map((p) => p[0]), r);
  },
};

/** Spell it: type the English word. KV1031 (enkle regler for rettskriving), KV1032 (rettskriving). */
const spell: Game = {
  id: "spell", subject: "engelsk", name: "Spell it", about: "Skriv ordet på engelsk",
  levels: [2, 3, 4, 5, 6, 7],
  make(level, r) {
    const [no, en] = r.pick(WORDS[level]);
    const letters = en.replace(/^to /, "").replace(/\s/g, "").length;
    return type(`Skriv «${no}» på engelsk`, en, { hint: `${letters} bokstaver${en.startsWith("to ") ? " (du kan sløyfe «to»)" : ""}`, accept: en.startsWith("to ") ? [en.slice(3)] : en === "mum" ? ["mom", "mummy"] : undefined });
  },
};

/** Sentences, word by word; from 5., the verb's form. KV1031 (setningsstruktur), KV1032 (bøying av verb, setningsledd). */
const SENTENCES: Record<number, string[]> = {
  4: ["I like apples", "She has a cat", "We go to school", "My dog is big", "It is cold today", "He can swim", "They play football", "I am seven years old"],
  5: ["She likes ice cream", "He plays the piano", "My sister reads a book", "The cat sleeps on the bed", "Tom walks to school", "It rains a lot in Bergen"],
  6: ["Yesterday we went to the beach", "I saw a big bear", "She wrote a long letter", "We ate pizza on Friday", "He ran very fast", "They had a nice holiday"],
  7: ["Have you ever been to London", "I have never seen snow in May", "If it rains we will stay inside", "The book that I read was exciting", "Could you help me with my homework", "We were walking when it started to rain"],
};
const setning: Game = {
  id: "setning", subject: "engelsk", name: "Sentence builder", about: "Sett ordene i riktig rekkefølge",
  levels: [4, 5, 6, 7],
  make(level, r) {
    const s = r.pick(SENTENCES[level]);
    const words = s.split(" ");
    // Words that repeat would make two answers look the same; keep the sentence but tag them apart.
    const items = words.map((w, i) => (words.indexOf(w) !== i ? `${w}​` : w));
    return { kind: "order", prompt: "Make the sentence", items: mix(items, r), answer: items };
  },
};

export const GAMES: Game[] = [regn, klokke, tall, kalender, stav, rim, ordklasse, tegn, ordbok, ord, spell, setning];
