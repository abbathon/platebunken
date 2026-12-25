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
import { ordhint, setningshint } from "./hint.ts";

export const SUBJECT_NAME: Record<Game["subject"], string> = {
  matte: "Matte", norsk: "Norsk", engelsk: "Engelsk", naturfag: "Naturfag", samfunnsfag: "Samfunnsfag",
};

/**
 * Up to four choices with the right one somewhere among them, never twice the same. `must` is the
 * mistake children make, when there is one: it is always offered.
 */
function choose(prompt: string, right: string, wrong: readonly string[], r: Rng, extra: Partial<Question> = {}, must?: string): Question {
  const others = [...new Set([...(must ? [must] : []), ...shuffle(wrong, r)])].filter((w) => w !== right).slice(0, 3);
  const choices = shuffle([right, ...others], r);
  return { kind: "choose", prompt, choices, answer: choices.indexOf(right), ...extra } as Question;
}
/** How many, 1 to 4: in rising order, so the key she presses is the number she means. */
const count = (prompt: string, n: number, extra: Partial<Question> = {}): Question =>
  ({ kind: "choose", prompt, choices: ["1", "2", "3", "4"], answer: n - 1, ...extra }) as Question;
const type = (prompt: string, answer: string | number, extra: Partial<Question> = {}): Question =>
  ({ kind: "type", prompt, answer: String(answer), ...extra }) as Question;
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
      case 6: { // KV1025: regning med desimaltall. The answer is written as the question is, with a comma.
        const k = r.int(0, 2);
        if (k === 0) { const a = r.int(1, 90) / 10, b = r.int(1, 90) / 10; return type(`${fmt(a)} + ${fmt(b)} =`, fmt(a + b)); }
        if (k === 1) { const a = r.int(11, 99) / 10, m = r.pick([10, 100]); return type(`${fmt(a)} · ${m} =`, Math.round(a * m)); }
        const a = r.int(20, 99) / 10, b = r.int(1, Math.floor(a * 10) - 1) / 10;
        return type(`${fmt(a)} − ${fmt(b)} =`, fmt(a - b));
      }
      default: { // 7, KV1026: prosent, negative tall, regnerekkefølge
        const k = r.int(0, 2);
        if (k === 0) { const p = r.pick([10, 20, 25, 50, 75]), n = r.pick([20, 40, 60, 80, 100, 200, 400]); return type(`${p} % av ${n} er`, (p * n) / 100); }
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
/** The ways to type a time that are all right: 09:10, 9:10, 09.10, 0910 … */
const typed = (t: string) => [...new Set([t, t.replace(/^0/, "")])].flatMap((x) => [x, x.replace(":", "."), x.replace(":", ""), x.replace(":", " ")]);

/** Two clocks side by side: the face and the one she fills in, or from and to. */
const pair = (a: string, b: string): string => `<div class="sp-pair">${a}<span class="sp-pair__to" aria-hidden="true">→</span>${b}</div>`;

/** Klokka: read the analog clock, then time spans. KV1021 (analog og digital klokke), KV1024 (oppgaver om tid). */
const klokke: Game = {
  id: "klokke", subject: "matte", name: "Klokka", about: "Les klokka, og regn med tid",
  levels: [2, 3, 4, 5, 6, 7],
  make(level, r) {
    if (level <= 4) {
      const h = r.int(1, 12);
      const m = level === 2 ? r.pick([0, 30]) : level === 3 ? r.pick([0, 15, 30, 45]) : r.int(0, 11) * 5;
      if (level === 4 && h < 12 && r.next() < 0.5) {
        // The same face, read on the 24-hour clock: afternoon until six, then evening. Twelve is neither.
        const right = hm(h + 12, m);
        return type(`Det er ${h < 6 ? "ettermiddag" : "kveld"}. Hva viser klokka, digitalt?`, right, { visual: pair(clockFace(h, m), digitalClock(right, true)), accept: typed(right), hint: "Skriv som 15:30", about: `klokke ${h}:${m}` });
      }
      // The usual mistake is always there: the hour the short hand has passed ("halv tre" for half past three), or på for over.
      const must = m === 0 ? words(h, 30) : m < 20 ? words(h - 1, 60 - m) : words(h - 1, m);
      const wrong = [words(h + 1, m), words(h - 1, m), words(h, (60 - m) % 60), words(h, (m + 30) % 60), words(h + 1, (60 - m) % 60)];
      const about = `klokke ${h}:${m}`;
      // KV1021 asks for the digital clock too.
      if (level < 4 && r.next() < 0.35) return choose(`En digital klokke viser ${hm(h, m)}. Hva er klokka?`, words(h, m), wrong, r, { visual: digitalClock(hm(h, m)), about }, must);
      return choose("Hva er klokka?", words(h, m), wrong, r, { visual: clockFace(h, m), about }, must);
    }
    // 5–7: how long between two times; 7 also in hours and minutes. Always the same day.
    if (level === 7 && r.next() < 0.5) {
      const startH = r.int(10, 19), startM = r.int(0, 11) * 5, t = r.int(1, 3), min = r.int(1, 11) * 5;
      const end = (startH + t) * 60 + startM + min, right = hm(Math.floor(end / 60), end % 60);
      return type(`Filmen begynner ${hm(startH, startM)} og varer i ${t} t ${min} min. Når er den ferdig?`, right,
        { visual: pair(digitalClock(hm(startH, startM)), digitalClock(right, true)), accept: typed(right), hint: "Skriv som 18:45" });
    }
    const span = level === 5 ? r.pick([15, 30, 45, 60, 90]) : level === 6 ? r.int(2, 30) * 5 : r.int(6, 50) * 5;
    const startH = r.int(7, level === 7 ? 18 : 14), startM = r.int(0, 11) * 5, end = startH * 60 + startM + span;
    const from = hm(startH, startM), to = hm(Math.floor(end / 60), end % 60);
    return type(`Fra ${from} til ${to}. Hvor mange minutter?`, span, { visual: pair(digitalClock(from), digitalClock(to)), unit: "min" });
  },
};

/** Tallmønster: counting, odd and even, comparing, and the order of numbers. */
const tall: Game = {
  id: "tall", subject: "matte", name: "Tallmønster", about: "Telling, partall og oddetall, større og mindre",
  levels: [2, 3, 4, 5, 6, 7],
  make(level, r) {
    switch (level) {
      case 2: { // KV1021: telle framlengs og baklengs med ulik differanse; partall og oddetall
        if (r.next() < 0.35) { // one of four, written: with two choices, half were right by chance
          const even = r.next() < 0.5, xs = new Set<number>([r.int(1, 20) * 2 - (even ? 0 : 1)]);
          while (xs.size < 4) xs.add(r.int(1, 20) * 2 - (even ? 1 : 0));
          return type(`Hvilket av tallene er et ${even ? "partall" : "oddetall"}?  ${shuffle([...xs], r).join(", ")}`, [...xs][0], { hint: "Skriv tallet" });
        }
        const step = r.pick([1, 2, 5, 10]) * (r.next() < 0.3 ? -1 : 1), start = step > 0 ? r.int(0, 20) : r.int(40, 60);
        const seq = Array.from({ length: 5 }, (_, i) => start + step * i);
        return type(`${seq.slice(0, 4).join(", ")}, …  Hva kommer nå?`, seq[4]);
      }
      case 3: { // KV1022: likhets- og ulikhetstegn som relasjonelle symboler
        // The sign first, a third each, then a right side close enough to have to be worked out.
        const a = r.int(3, 20), b = r.int(3, 20), sign = r.pick(["<", "=", ">"]);
        const R = a + b + (sign === "<" ? r.int(1, 3) : sign === ">" ? -r.int(1, 3) : 0);
        let c = b;
        while (c === b) c = r.int(1, R - 1);
        return choose(`${a} + ${b}  ☐  ${r.next() < 0.4 ? `${R - c} + ${c}` : R}`, sign, ["<", ">", "="], r, { hint: "Velg tegnet som passer" });
      }
      case 4: { // KV1023: strukturer og mønstre
        const m = r.int(2, 9), s = r.int(1, 6), up = r.next() < 0.7;
        const seq = Array.from({ length: 5 }, (_, i) => m * (up ? s + i : s + 4 - i));
        return type(`${seq.slice(0, 4).join(", ")}, …  Hva kommer nå?`, seq[4]);
      }
      case 5: { // KV1024: brøk som tall på tallinjen
        const fr = shuffle([[1, 2], [1, 3], [1, 4], [2, 3], [3, 4], [1, 5], [2, 5], [3, 5], [1, 10]], r).slice(0, 3);
        const answer = [...fr].sort((x, y) => x[0] / x[1] - y[0] / y[1]).map(([a, b]) => `${a}/${b}`);
        return { kind: "order", prompt: "Sett brøkene i rekkefølge, minst først", items: mix(answer, r), answer };
      }
      case 6: { // KV1025: sammenligne desimaltall med ulikt antall desimaler
        const xs = new Set<string>();
        while (xs.size < 4) { const x = fmt(r.pick([r.int(1, 9) / 10, r.int(1, 99) / 100, r.int(1, 999) / 1000, r.int(1, 19) / 10])); if (x.includes(",")) xs.add(x); }
        const answer = [...xs].sort((a, b) => Number(a.replace(",", ".")) - Number(b.replace(",", ".")));
        return { kind: "order", prompt: "Sett tallene i rekkefølge, minst først", items: mix(answer, r), answer };
      }
      default: { // 7, KV1026: negative tall
        const xs = new Set<number>();
        // 1 to 4 are the keys that pick an item, so no item is one of those numbers.
        while (xs.size < 4) { const x = r.int(-20, 15); if (x < 1 || x > 4) xs.add(x); }
        const answer = [...xs].sort((a, b) => a - b).map(String);
        return { kind: "order", prompt: "Sett tallene i rekkefølge, minst først", items: mix(answer, r), answer };
      }
    }
  },
};

const UKEDAGER = ["mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag", "søndag"];
const MÅNEDER = ["januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember"];
const DAGER_I = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** The one right before or right after in a ring of days or months; the other of the two is always offered. */
function beside(prompt: string, ring: readonly string[], i: number, step: 1 | -1, r: Rng): Question {
  const at = (k: number) => ring[(k + ring.length) % ring.length];
  return choose(prompt, at(i + step), ring.filter((x) => x !== ring[i]), r, { about: `${ring[i]} ${step}` }, at(i - step));
}
/** Between its two neighbours, never round the end: from november to januar there is one month, or ten. */
function between(what: string, all: readonly string[], r: Rng): Question {
  const i = r.int(1, all.length - 2), a = all[i - 1], b = all[i + 1];
  return choose(`Hvilken ${what} kommer mellom ${a} og ${b}?`, all[i], all.filter((x) => x !== a && x !== b), r);
}
/** Four of them to put in order, from where the week or the year begins. */
function inOrder(prompt: string, all: readonly string[], r: Rng): Question {
  const four = shuffle(all.map((_, i) => i), r).slice(0, 4).sort((a, b) => a - b).map((i) => all[i]);
  return { kind: "order", prompt, items: mix(four, r), answer: four };
}

/** Kalender: the weekdays and months in order, and the calendar. KV1021: tid ved hjelp av kalender. */
const kalender: Game = {
  id: "kalender", subject: "matte", name: "Kalender", about: "Ukedager og måneder i riktig rekkefølge",
  levels: [2, 3, 4],
  make(level, r) {
    if (level === 2) {
      const i = r.int(0, 6), dag = UKEDAGER[i];
      switch (r.int(0, 6)) {
        case 0: return beside(`Hvilken dag kommer rett etter ${dag}?`, UKEDAGER, i, 1, r);
        case 1: return beside(`Hvilken dag kommer rett før ${dag}?`, UKEDAGER, i, -1, r);
        case 2: return beside(`I dag er det ${dag}. Hvilken dag er det i morgen?`, UKEDAGER, i, 1, r);
        case 3: return beside(`I dag er det ${dag}. Hvilken dag var det i går?`, UKEDAGER, i, -1, r);
        case 4: return between("dag", UKEDAGER, r);
        default: return inOrder("Sett ukedagene i riktig rekkefølge. Uka begynner med mandag.", UKEDAGER, r);
      }
    }
    if (level === 3) {
      const i = r.int(0, 11), måned = MÅNEDER[i];
      switch (r.int(0, 4)) {
        case 0: return beside(`Hvilken måned kommer rett etter ${måned}?`, MÅNEDER, i, 1, r);
        case 1: return beside(`Hvilken måned kommer rett før ${måned}?`, MÅNEDER, i, -1, r);
        case 2: return between("måned", MÅNEDER, r);
        default: return inOrder("Sett månedene i riktig rekkefølge. Året begynner med januar.", MÅNEDER, r);
      }
    }
    // Numbers are written, never chosen: a key that says 3 beside "30" is not the number three.
    const k = r.int(0, 3);
    if (k === 0) { const i = r.int(0, 11); return type(`Hvor mange dager har ${MÅNEDER[i]}${i === 1 ? " når det ikke er skuddår" : ""}?`, DAGER_I[i], { unit: "dager" }); }
    if (k === 1) { const i = r.int(1, 11); return type(`Januar er måned nummer 1. Hvilket nummer er ${MÅNEDER[i]}?`, i + 1); }
    const i = r.int(0, 6), n = r.int(2, 6), dir = k === 2 ? 1 : -1, at = (d: number) => UKEDAGER[(i + dir * d + 7) % 7];
    // Counting today as day one is the usual mistake.
    return choose(`I dag er det ${UKEDAGER[i]}. Hvilken dag ${k === 2 ? `er det om ${n} dager` : `var det for ${n} dager siden`}?`, at(n), UKEDAGER.filter((_, d) => d !== i), r, {}, at(n - 1));
  },
};

// ── Norsk ───────────────────────────────────────────────────────────

/** [word, a riddle that names it]. Bokmål, everyday, a child's own world. Three letters or more: two can only be swapped. */
const STAV: Record<number, [string, string][]> = {
  2: [["sol", "Den skinner på himmelen om dagen"], ["bil", "Den har fire hjul og kjører på veien"], ["hus", "Her bor man"], ["mus", "Et lite dyr som liker ost"],
    ["mor", "Et annet ord for mamma"], ["far", "Et annet ord for pappa"], ["bok", "Du leser i den"], ["fot", "Du har to, og står på dem"], ["nese", "Du lukter med den"],
    ["øye", "Du ser med det"], ["øre", "Du hører med det"], ["hår", "Det vokser på hodet ditt"], ["kne", "Det er midt på beinet, og du kan bøye det"], ["sko", "Du har dem på føttene"],
    ["lue", "Du har den på hodet når det er kaldt"], ["bade", "Det gjør du i vann om sommeren"], ["leke", "Det gjør barn i friminuttet"], ["lese", "Det gjør du med en bok"], ["mat", "Det spiser du"],
    ["ost", "Den er gul og god på brødskiva"], ["egg", "Høna legger det"], ["tog", "Det kjører på skinner"], ["båt", "Den flyter på vannet"], ["fly", "Det har vinger og tar folk med på reise"],
    ["vei", "Bilene kjører på den"], ["dør", "Du åpner den for å gå inn"], ["seng", "Du sover i den"], ["sau", "Den gir oss ull"], ["rev", "Et rødbrunt dyr med stor, buskete hale"],
    ["ulv", "Den uler og ligner på en hund"], ["elg", "Skogens konge"], ["hest", "Et dyr du kan ri på"], ["gris", "Den er rosa og sier nøff"], ["regn", "Vann som faller fra skyene"],
    ["gul", "Fargen på en sitron"], ["jul", "Da kommer nissen med gaver"]],
  3: [["katt", "Et dyr som sier mjau"], ["hund", "Et dyr som bjeffer"], ["fisk", "Den svømmer i vannet"], ["fugl", "Den har vinger og nebb"], ["snø", "Hvit og kald, kommer om vinteren"], ["stol", "Du sitter på den"],
    ["skole", "Her lærer du å lese og regne"], ["blomst", "Den vokser og lukter godt"], ["sykkel", "Den har to hjul og pedaler"], ["vinter", "Den kalde årstiden"], ["høst", "Årstiden da bladene faller"],
    ["frukt", "Eple og banan er …"], ["eple", "En rund frukt som vokser på trær"], ["banan", "En gul, bøyd frukt"], ["tre", "Det har stamme og grener"], ["kake", "Den spiser vi i bursdager"], ["melk", "En hvit drikk fra kua"],
    ["lampe", "Den gir lys"], ["måne", "Den lyser på himmelen om natta"], ["troll", "Stort og skummelt i eventyrene"], ["drage", "Den spruter ild i eventyrene"], ["nisse", "Han har rød lue og liker grøt"],
    ["tann", "Du pusser den hver kveld"], ["hånd", "Den har fem fingre"], ["ring", "Du har den på fingeren"], ["jakke", "Du tar den på når du skal ut"], ["saks", "Du klipper med den"], ["klokke", "Den viser hva tida er"],
    ["vindu", "Du ser ut gjennom det"], ["penger", "Du betaler med dem"], ["robot", "En maskin som kan gå og snakke"], ["sand", "Du bygger slott av den på stranda"], ["jente", "Et barn som ikke er gutt"]],
  4: [["ball", "Du sparker eller kaster den"], ["hoppe", "Det gjør en kenguru"], ["sommer", "Den varme årstiden"], ["vott", "Du har den på hånda når det er kaldt"], ["takk", "Det sier du når du får noe"],
    ["bakke", "Du kan ake ned den om vinteren"], ["hytte", "Et lite hus på fjellet"], ["dukke", "En leke som ser ut som et menneske"], ["bamse", "En myk leke du kan kose med"], ["gutt", "Et barn som ikke er jente"], ["drikke", "Det gjør du når du er tørst"],
    ["sove", "Det gjør du om natta"], ["natt", "Da er det mørkt ute, og de fleste sover"], ["venn", "En du liker å være sammen med"], ["vann", "Du drikker det, og fisk bor i det"], ["sukker", "Søtt, og i kaker"],
    ["pannekake", "Flat, rund og god med syltetøy"], ["kopp", "Du drikker te av den"], ["tykk", "Det motsatte av tynn"], ["trapp", "Du går opp og ned i den"], ["teppe", "Det ligger på gulvet"], ["briller", "Noen har dem på nesa for å se bedre"],
    ["sokker", "Du har dem inni skoene"], ["støvler", "Du har dem på beina når det regner"], ["lomme", "Du kan ha småting i den på buksa"], ["ryggsekk", "Du bærer skolebøkene i den"], ["edderkopp", "Den har åtte bein og spinner nett"], ["kylling", "Barnet til høna"],
    ["gress", "Det er grønt, og kua spiser det"], ["flagg", "Vi går med det i toget 17. mai"], ["spille", "Du kan … fotball, og du kan … piano"], ["sitte", "Det gjør du på en stol"], ["vinne", "Det motsatte av å tape"], ["skygge", "Den følger deg når sola skinner"], ["potet", "Den vokser i jorda og kan bli til mos"]],
  5: [["skje", "Du spiser suppe med den"], ["kjole", "Et klesplagg med skjørt"], ["hjerte", "Det slår i brystet ditt"], ["hjerne", "Du tenker med den"], ["stjerne", "Den blinker på himmelen om natta"], ["gjest", "En som kommer på besøk"], ["skjorte", "Et klesplagg med knapper og krage"],
    ["skjerf", "Du har det rundt halsen om vinteren"], ["hjelm", "Du har den på hodet når du sykler"], ["kjøkken", "Her lager man mat"], ["kjøleskap", "Det holder melka kald"], ["kjele", "Du koker poteter i den"], ["kjeller", "Den nederste etasjen i huset"], ["hjørne", "Der møtes to vegger"],
    ["hjul", "En bil har fire"], ["gjerde", "Det står rundt en hage"], ["skjegg", "Hår som vokser på haka"], ["kjeks", "En tørr og sprø liten kake"], ["sjokolade", "Den er brun og søt og smelter i hånda"], ["hjem", "Der du bor"], ["skjelett", "Alle knoklene i kroppen"], ["skjell", "Du finner det på stranda"],
    ["kjøtt", "Det kommer fra dyr, og man spiser det"], ["gjøk", "En fugl som roper navnet sitt"], ["skjære", "En svart og hvit fugl med lang hale"], ["kjempe", "En som er veldig, veldig stor"], ["gjemme", "Du kan … deg bak et tre"], ["hjelpe", "Det gjør du når noen trenger deg"],
    ["kjøre", "Det gjør man med en bil"], ["kjedelig", "Det motsatte av morsom"], ["tjue", "Tallet etter nitten"], ["sjø", "Et annet ord for hav"], ["gjær", "Den får deigen til å heve seg"]],
  6: [["fjell", "Høyt og bratt, med snø på toppen"], ["glad", "Det motsatte av lei seg"], ["tidlig", "Det motsatte av sent"], ["alltid", "Det motsatte av aldri"], ["hvordan", "Et spørreord: … har du det?"], ["hvorfor", "Et spørreord: … er himmelen blå?"], ["hvem", "Et spørreord: … er det som banker på?"], ["hvilken", "Et spørreord: … farge liker du best?"],
    ["kveld", "Tiden mellom ettermiddag og natt"], ["jord", "Planeten vi bor på, eller det som er i blomsterpotta"], ["land", "Norge er et …"], ["verden", "Alle landene til sammen"], ["gård", "Her bor kuer, griser og høner"], ["ord", "Setninger er laget av dem"], ["lyd", "Det du hører"], ["fjær", "Fuglene har dem"],
    ["vegg", "Et rom har fire"], ["gulv", "Du går på det når du er inne"], ["bord", "Du spiser ved det"], ["brød", "Du skjærer skiver av det"], ["dyr", "Hest, katt og elg er …"], ["hval", "Den er størst av alle dyr i havet"], ["selv", "Jeg gjorde det helt …"], ["hvit", "Fargen på snø"], ["rød", "Fargen på jordbær"],
    ["mandag", "Den første dagen i uka"], ["søndag", "Den siste dagen i uka"], ["halv", "Klokka er 02:30. Den er … tre"], ["tolv", "Så mange måneder er det i et år"], ["sølv", "Medaljen til den som blir nummer to"], ["vennlig", "Snill og hyggelig mot andre"], ["hjemme", "Borte bra, men … best"], ["sterk", "En som kan løfte tunge ting, er …"]],
  7: [["bibliotek", "Et sted der du kan låne bøker"], ["matematikk", "Faget med tall og regning"], ["temperatur", "Hvor varmt eller kaldt det er"], ["termometer", "Det viser hvor mange grader det er"], ["informasjon", "Opplysninger og fakta"], ["eventyr", "En fortelling om troll og prinsesser"],
    ["datamaskin", "Den har skjerm og tastatur"], ["helikopter", "Det flyr med rotor og kan stå stille i lufta"], ["ambulanse", "Bilen som kjører syke til sykehuset"], ["restaurant", "Et sted der man bestiller mat og spiser"], ["ingeniør", "En som planlegger broer og maskiner"],
    ["forskjellig", "Ikke lik"], ["egentlig", "Et annet ord for «i virkeligheten»"], ["selvfølgelig", "Et annet ord for «naturligvis»"], ["plutselig", "Helt uventet, på et øyeblikk"], ["tilfeldig", "Ikke planlagt"], ["sjelden", "Det motsatte av ofte"], ["vanskelig", "Det motsatte av lett"], ["spennende", "Det motsatte av kjedelig"],
    ["overraskelse", "Noe du ikke visste skulle skje"], ["konkurranse", "Noen vinner den, og andre taper"], ["publikum", "De som ser på en kamp eller en konsert"], ["demokrati", "En styreform der folket bestemmer"], ["intervju", "En journalist stiller spørsmål i et …"], ["mulighet", "En sjanse til å få gjort noe"],
    ["undersøke", "Å se nøye etter"], ["kjærlighet", "Det man føler for noen man er glad i"], ["nysgjerrig", "En som vil vite mye, er …"], ["oppmerksom", "En som følger godt med, er …"]],
};

/** Stav ordet: the letters jumbled, and a riddle. KV1107 (trekke bokstavlyder sammen til ord), KV1109 (rettskriving). */
const stav: Game = {
  id: "stav", subject: "norsk", name: "Stav ordet", about: "Gjett ordet, og skriv det riktig",
  levels: [2, 3, 4, 5, 6, 7],
  make(level, r) {
    const [word, riddle] = r.pick(STAV[level]);
    return type(riddle, word, { visual: `<div class="sp-tiles">${mix([...word], r).map((c) => `<span>${c.toLocaleUpperCase("nb")}</span>`).join("")}</div>`, hint: "Bokstavene er blandet", about: word });
  },
};

/**
 * Words that rhyme, a family to a row. No word may rhyme with one in another row, in sound as well
 * as in writing (vann and sand do, brød and snø do), since the other rows are the wrong answers.
 */
const RIM: Record<number, string[][]> = {
  2: [["sol", "stol", "fiol"], ["hus", "mus", "lus", "brus"], ["katt", "hatt", "natt", "skatt"], ["bil", "pil", "smil"], ["ball", "tall", "stall", "hall"], ["sko", "bro", "klo", "ro"],
    ["fisk", "disk", "frisk"], ["snø", "sjø", "frø", "kø"], ["is", "gris", "ris", "pris"], ["seng", "eng", "streng"], ["hest", "fest", "vest", "rest"], ["bok", "klok", "krok"], ["munn", "bunn", "grunn"],
    ["stein", "bein", "rein"], ["fot", "rot", "klot"], ["rev", "brev", "skrev"], ["ørn", "bjørn"], ["sau", "tau", "flau"], ["høy", "tøy", "gøy", "støy"], ["nei", "hei", "vei", "grei"], ["bær", "klær", "vær"],
    ["kniv", "stiv", "liv"], ["by", "ny", "sky", "fly"], ["ski", "bi", "ni", "fri"], ["tå", "blå", "grå"], ["tre", "kne", "se"], ["tann", "mann", "vann", "spann"], ["jul", "hjul", "gul"], ["fjell", "skjell", "smell"],
    ["kopp", "topp", "sopp", "hopp"], ["sekk", "flekk", "trekk"], ["sang", "lang", "gang"], ["ring", "ting", "sving"], ["hår", "sår", "år", "vår"], ["dør", "rør", "snør"], ["båt", "våt", "gråt"], ["mor", "bror", "stor", "snor"],
    ["egg", "vegg", "skjegg"], ["lam", "kam", "dam"], ["fem", "hjem", "klem", "hvem"], ["kake", "rake", "smake"]],
  3: [["hytte", "flytte", "bytte", "lytte"], ["jakke", "bakke", "pakke", "takke"], ["dukke", "lukke", "plukke", "krukke"], ["pute", "rute", "snute", "knute"], ["hage", "mage", "drage", "lage"], ["nese", "lese"], ["måne", "låne"],
    ["hoppe", "loppe", "stoppe", "toppe"], ["flaske", "maske", "vaske", "aske"], ["bille", "stille", "spille", "trille"], ["finne", "vinne", "minne", "spinne"], ["panne", "kanne", "vanne"], ["renne", "brenne", "kjenne", "henne"],
    ["løve", "prøve", "støve"], ["skive", "rive", "skrive", "drive"], ["danse", "stanse", "sanse"], ["synge", "slynge", "klynge"], ["slange", "lange", "mange", "fange"], ["finger", "ringer", "svinger", "springer"],
    ["sjokolade", "limonade", "marmelade", "parade"], ["kjole", "skole", "stole"], ["lære", "være", "bære", "skjære"], ["høre", "gjøre", "kjøre", "smøre"], ["kasse", "passe", "masse", "tasse"], ["vaffel", "gaffel"],
    ["dele", "hele", "stjele", "kjele"], ["fløte", "møte", "støte"], ["pose", "rose", "mose"], ["jente", "vente", "hente", "tente"], ["skygge", "hygge", "bygge", "tygge"], ["ape", "gape", "skape"], ["stjerne", "hjerne", "fjerne", "gjerne"],
    ["tegne", "regne"]],
};
/** Words by their number of syllables, from one. Only words whose count is the same however they are said. */
const STAVELSER: Record<number, string[][]> = {
  2: [["sol", "hus", "katt", "is", "øy", "ost", "brød", "sau", "tre", "egg", "troll", "kniv", "blomst"],
    ["kake", "eple", "skole", "banan", "tomat", "fotball", "tiger", "kanin", "sykkel", "snømann", "vindu", "jakke", "potet", "nisse"],
    ["sommerfugl", "elefant", "paraply", "appelsin", "kenguru", "telefon", "dinosaur", "edderkopp", "eventyr", "ananas", "skolesekk", "tannbørste"]],
  3: [["skjerf", "strand", "hjelm", "kveld", "frosk", "skrift", "sprekk", "vekt"],
    ["trompet", "ballong", "flodhest", "sjiraff", "pingvin", "ryggsekk", "jordbær", "fotball", "kylling", "sitron", "gulrot", "snøball"],
    ["bringebær", "marsipan", "snøballkrig", "fødselsdag", "regnbue", "julegran", "lommebok", "flaggermus", "telefon", "badedrakt", "eventyr", "solbriller"],
    ["sjokolade", "krokodille", "helikopter", "marihøne", "pannekake", "pepperkake", "trampoline", "limonade", "barnehage", "ambulanse", "vaskemaskin", "fotballbane"]],
};

/** KV1107: leke med rim og rytme og lytte ut språklyder og stavelser. */
const rim: Game = {
  id: "rim", subject: "norsk", name: "Rim og stavelser", about: "Finn ordet som rimer, og klapp stavelsene",
  levels: [2, 3],
  make(level, r) {
    if (r.next() < 0.5) {
      const family = r.pick(RIM[level]), [a, b] = shuffle(family, r);
      const wrong = RIM[level].filter((f) => f !== family).flat();
      // One that starts like the word: first sound and rhyme are what get mixed up.
      return choose(`Hvilket ord rimer på «${a}»?`, b, wrong, r, { about: `rim ${family[0]}` }, shuffle(wrong.filter((w) => w[0] === a[0]), r)[0]);
    }
    const n = r.int(1, STAVELSER[level].length), w = r.pick(STAVELSER[level][n - 1]);
    return count(`Hvor mange stavelser har «${w}»?`, n, { hint: "Klapp ordet" });
  },
};

/**
 * [sentence, a noun, a verb and an adjective in it]. The word is always asked about in its
 * sentence: alone, «skriver», «løper» and «lærer» are a noun and a verb both.
 */
const ORD_I_SETNING: Record<number, [string, string, string, string][]> = {
  3: [["Den store hunden løper på plenen.", "hunden", "løper", "store"], ["Jenta spiser et rødt eple.", "eple", "spiser", "rødt"], ["En snill gutt hjelper bestemor.", "gutt", "hjelper", "snill"], ["Katten sover i en myk stol.", "stol", "sover", "myk"],
    ["Vi bygger en høy snømann.", "snømann", "bygger", "høy"], ["Læreren leser en morsom bok.", "bok", "leser", "morsom"], ["Den grønne frosken hopper i dammen.", "frosken", "hopper", "grønne"], ["Bestefar drikker varm kakao.", "kakao", "drikker", "varm"],
    ["En liten fugl synger i treet.", "fugl", "synger", "liten"], ["Broren min tegner en skummel drage.", "drage", "tegner", "skummel"], ["Mamma baker en god kake.", "kake", "baker", "god"], ["Den gamle båten flyter på vannet.", "båten", "flyter", "gamle"],
    ["Vi plukker søte jordbær.", "jordbær", "plukker", "søte"], ["En rask sykkel ruller ned bakken.", "sykkel", "ruller", "rask"], ["Det kalde vannet renner fra krana.", "vannet", "renner", "kalde"], ["Nissen bærer en tung sekk.", "sekk", "bærer", "tung"],
    ["Barna leker i den hvite snøen.", "snøen", "leker", "hvite"], ["Kua spiser grønt gress.", "gress", "spiser", "grønt"], ["Pappa vasker det skitne gulvet.", "gulvet", "vasker", "skitne"], ["En sulten bjørn leter etter mat.", "bjørn", "leter", "sulten"],
    ["Den lille musa bor under gulvet.", "musa", "bor", "lille"], ["Jeg kaster en rund ball.", "ball", "kaster", "rund"], ["Den lange slangen kryper i gresset.", "slangen", "kryper", "lange"], ["Et blått tog kjører gjennom tunnelen.", "tog", "kjører", "blått"],
    ["Tanta mi strikker en tykk genser.", "genser", "strikker", "tykk"], ["Hesten står i den nye stallen.", "stallen", "står", "nye"]],
  4: [["Den nye læreren lærer oss en sang.", "læreren", "lærer", "nye"], ["En løper vant det lange løpet.", "løper", "vant", "lange"], ["En danser trenger sterke bein.", "danser", "trenger", "sterke"], ["Ulven hadde skarpe tenner.", "tenner", "hadde", "skarpe"],
    ["Han tenner det store bålet.", "bålet", "tenner", "store"], ["Regnet gjorde veien glatt.", "regnet", "gjorde", "glatt"], ["Et høyt hopp krever mye øving.", "hopp", "krever", "høyt"], ["Frosken hopper over den brede bekken.", "bekken", "hopper", "brede"],
    ["Skuespilleren var nervøs før forestillingen.", "forestillingen", "var", "nervøs"], ["Den modige ridderen reddet prinsessen.", "ridderen", "reddet", "modige"], ["Vennskap er viktig for alle.", "vennskap", "er", "viktig"], ["Oppgaven virket vanskelig.", "oppgaven", "virket", "vanskelig"],
    ["Isen smeltet i den varme sola.", "isen", "smeltet", "varme"], ["Fjellet er høyere enn huset.", "huset", "er", "høyere"], ["Vi hørte en merkelig lyd.", "lyd", "hørte", "merkelig"], ["Broren min ble glad for gaven.", "gaven", "ble", "glad"],
    ["Kokken smakte på den salte suppa.", "suppa", "smakte", "salte"], ["Den trøtte katten gjespet.", "katten", "gjespet", "trøtte"], ["Eventyret hadde en lykkelig slutt.", "slutt", "hadde", "lykkelig"], ["Vi fant et hemmelig rom.", "rom", "fant", "hemmelig"],
    ["Bølgene var større enn båten.", "båten", "var", "større"], ["Hun fikk en lur idé.", "idé", "fikk", "lur"], ["Reisen tok lang tid.", "reisen", "tok", "lang"], ["Den smale stien førte til en hule.", "stien", "førte", "smale"],
    ["Snekkeren bygde et solid hus.", "hus", "bygde", "solid"], ["Latteren hennes er smittsom.", "latteren", "er", "smittsom"], ["Barna ropte av ren glede.", "glede", "ropte", "ren"]],
};
/**
 * [ubestemt entall, bestemt entall, ubestemt flertall, bestemt flertall], a / between forms that
 * bokmål allows side by side. Checked against Bokmålsordboka (ord.uib.no), 2026-12-24.
 */
const BØY: string[][] = [["en bil", "bilen", "biler", "bilene"], ["en katt", "katten", "katter", "kattene"], ["en gutt", "gutten", "gutter", "guttene"], ["en stol", "stolen", "stoler", "stolene"], ["en skole", "skolen", "skoler", "skolene"], ["en venn", "vennen", "venner", "vennene"],
  ["en sykkel", "sykkelen", "sykler", "syklene"], ["en lærer", "læreren", "lærere", "lærerne"], ["en sko", "skoen", "sko", "skoene/skoa"], ["en fot", "foten", "føtter", "føttene"], ["en mann", "mannen", "menn", "mennene"], ["en bror", "broren", "brødre", "brødrene"], ["en finger", "fingeren", "fingre/fingrer", "fingrene"],
  ["ei jente", "jenta/jenten", "jenter", "jentene"], ["ei bok", "boka/boken", "bøker", "bøkene"], ["ei hytte", "hytta/hytten", "hytter", "hyttene"], ["ei klokke", "klokka/klokken", "klokker", "klokkene"], ["ei dør", "døra/døren", "dører", "dørene"], ["ei natt", "natta/natten", "netter", "nettene"], ["ei ku", "kua/kuen", "kuer/kyr", "kuene/kyrne"],
  ["et eple", "eplet", "epler", "eplene/epla"], ["et bilde", "bildet", "bilder", "bildene/bilda"], ["et hus", "huset", "hus", "husene/husa"], ["et fjell", "fjellet", "fjell", "fjellene/fjella"], ["et dyr", "dyret", "dyr", "dyrene/dyra"], ["et barn", "barnet", "barn", "barna/barnene"], ["et tre", "treet", "trær/tre", "trærne/trea"], ["et kne", "kneet", "knær/kne", "knærne/knea"], ["et vindu", "vinduet", "vinduer/vindu", "vinduene/vindua"]];
/** [infinitiv, presens, preteritum, presens perfektum], the same way. */
const VERBBØY: string[][] = [["å spise", "spiser", "spiste", "spist"], ["å lese", "leser", "leste", "lest"], ["å leke", "leker", "lekte", "lekt"], ["å kjøre", "kjører", "kjørte", "kjørt"], ["å bo", "bor", "bodde", "bodd"], ["å spørre", "spør", "spurte", "spurt"],
  ["å hoppe", "hopper", "hoppet/hoppa", "hoppet/hoppa"], ["å kaste", "kaster", "kastet/kasta", "kastet/kasta"], ["å danse", "danser", "danset/dansa", "danset/dansa"], ["å snakke", "snakker", "snakket/snakka", "snakket/snakka"], ["å bade", "bader", "badet/bada", "badet/bada"], ["å sykle", "sykler", "syklet/sykla", "syklet/sykla"],
  ["å synge", "synger", "sang", "sunget"], ["å drikke", "drikker", "drakk", "drukket"], ["å finne", "finner", "fant", "funnet"], ["å vinne", "vinner", "vant", "vunnet"], ["å sitte", "sitter", "satt", "sittet"], ["å ligge", "ligger", "lå", "ligget"], ["å hjelpe", "hjelper", "hjalp", "hjulpet"],
  ["å gå", "går", "gikk", "gått"], ["å få", "får", "fikk", "fått"], ["å se", "ser", "så", "sett"], ["å ta", "tar", "tok", "tatt"], ["å gi", "gir", "ga/gav", "gitt"], ["å si", "sier", "sa", "sagt"], ["å gjøre", "gjør", "gjorde", "gjort"], ["å komme", "kommer", "kom", "kommet"],
  ["å løpe", "løper", "løp", "løpt/løpet"], ["å sove", "sover", "sov", "sovet"], ["å skrive", "skriver", "skrev/skreiv", "skrevet"], ["å være", "er", "var", "vært"]];
const OK = ["substantiv", "verb", "adjektiv"];

/** [sentence, the word asked about, its class, three it cannot be]. No adjective used as an adverb («løp fort»): schools differ. */
const LEDD: [string, string, string, string[]][] = [
  ["Katten ligger under bordet.", "under", "preposisjon", ["pronomen", "verb", "substantiv"]], ["Boka ligger på hylla.", "på", "preposisjon", ["pronomen", "adjektiv", "verb"]], ["Brevet er fra bestemor.", "fra", "preposisjon", ["konjunksjon", "pronomen", "substantiv"]], ["Han gikk ut uten sekk.", "uten", "preposisjon", ["pronomen", "adjektiv", "substantiv"]],
  ["Vi spiser middag nå.", "vi", "pronomen", ["substantiv", "verb", "preposisjon"]], ["De gikk hjem sammen.", "de", "pronomen", ["substantiv", "adverb", "preposisjon"]], ["Kan du hjelpe meg?", "meg", "pronomen", ["substantiv", "adverb", "adjektiv"]], ["Læreren kjenner ham godt.", "ham", "pronomen", ["substantiv", "konjunksjon", "adjektiv"]],
  ["Han er alltid blid.", "alltid", "adverb", ["substantiv", "pronomen", "verb"]], ["Jeg har aldri sett en ulv.", "aldri", "adverb", ["preposisjon", "pronomen", "verb"]], ["Bussen kommer ikke i dag.", "ikke", "adverb", ["preposisjon", "substantiv", "verb"]], ["Kanskje blir det snø i morgen.", "kanskje", "adverb", ["substantiv", "pronomen", "preposisjon"]],
  ["Jeg og du er venner.", "og", "konjunksjon", ["preposisjon", "pronomen", "verb"]], ["Vil du ha melk eller saft?", "eller", "konjunksjon", ["preposisjon", "pronomen", "adverb"]], ["Han er liten, men sterk.", "men", "konjunksjon", ["preposisjon", "pronomen", "adjektiv"]],
  ["Den røde sykkelen er ny.", "røde", "adjektiv", ["adverb", "substantiv", "verb"]], ["Vi så en farlig slange.", "farlig", "adjektiv", ["adverb", "substantiv", "verb"]], ["Suppa er altfor varm.", "varm", "adjektiv", ["preposisjon", "substantiv", "verb"]], ["Bestemor fortalte en trist historie.", "trist", "adjektiv", ["adverb", "pronomen", "verb"]],
  ["Vi lette etter skatten.", "skatten", "substantiv", ["adjektiv", "verb", "adverb"]], ["Gleden var stor da de vant.", "gleden", "substantiv", ["adjektiv", "verb", "pronomen"]], ["Hun tok toget til byen.", "toget", "substantiv", ["adjektiv", "verb", "preposisjon"]], ["Stillheten senket seg over dalen.", "stillheten", "substantiv", ["adjektiv", "adverb", "verb"]],
  ["Isen smelter i sola.", "smelter", "verb", ["substantiv", "adjektiv", "adverb"]], ["Han glemte nøkkelen hjemme.", "glemte", "verb", ["substantiv", "adjektiv", "preposisjon"]], ["Vi har en gammel hund.", "har", "verb", ["substantiv", "pronomen", "preposisjon"]], ["Kom hit med en gang!", "kom", "verb", ["substantiv", "adverb", "pronomen"]],
];

/** Ordklasser og bøying. KV1108 (bøying av verb, substantiv og adjektiv), KV1109 (ordklasser). */
const ordklasse: Game = {
  id: "ordklasse", subject: "norsk", name: "Ordklasser", about: "Substantiv, verb og adjektiv, og hvordan ord bøyes",
  levels: [3, 4, 5, 6, 7],
  make(level, r) {
    if (level <= 4) {
      const row = r.pick(ORD_I_SETNING[level]), k = r.int(0, 2);
      return choose(`«${row[0]}»  Hvilken ordklasse er «${row[k + 1]}»?`, OK[k], OK, r, { hint: level === 3 ? "Ting · noe man gjør · hvordan noe er" : undefined, about: row[0] });
    }
    if (level === 5) {
      const row = r.pick(BØY), form = r.int(1, 3), [right, ...accept] = row[form].split("/");
      const asks = ["", "Bestemt form entall", "Ubestemt form flertall", "Bestemt form flertall"];
      return type(`${row[0]}  →  ${asks[form]}:`, right, { accept, about: row[0] });
    }
    if (level === 6) {
      const row = r.pick(VERBBØY), form = r.int(1, 3), [right, ...also] = row[form].split("/");
      const asks = ["", "I dag (presens):", "I går (preteritum):", "Har … (perfektum):"];
      return type(`${row[0]}  →  ${asks[form]}`, right, { accept: form === 3 ? [...also, ...[right, ...also].map((x) => `har ${x}`)] : also, about: row[0] });
    }
    const [s, w, right, wrong] = r.pick(LEDD);
    return choose(`«${s}»  Hvilken ordklasse er «${w}»?`, right, wrong, r);
  },
};

/** What each end sign is for: a question, a plain statement no one would shout, a shout. */
const SLUTTEGN: [string, string[]][] = [
  ["spørsmålstegn (?)", ["Hva heter du", "Hvor bor du", "Kan du hjelpe meg", "Når er det jul", "Hvem har tatt lua mi", "Vil du være med ut", "Hvor gammel er du", "Har du sett katten min", "Hvorfor gråter du", "Liker du pannekaker", "Hva skal vi ha til middag", "Er det skole i morgen", "Hvilken farge liker du best", "Kan fisker sove"]],
  ["punktum (.)", ["Boka ligger på bordet", "Bussen går klokka åtte", "Bestemor bor i et gult hus", "Uka har sju dager", "Jeg pusser tennene hver kveld", "I går spiste vi fisk", "Skolen begynner klokka halv ni", "Pappa leser avisa", "Om høsten faller bladene av trærne", "Katten sover i stolen", "En edderkopp har åtte bein", "Lua henger på knaggen", "Vi har to stoler på kjøkkenet", "Noen fugler reiser sørover om høsten"]],
  ["utropstegn (!)", ["Hurra, vi vant", "Stopp", "Pass deg", "Au, det gjorde vondt", "Hjelp", "Å nei", "Så fin du er", "Gratulerer med dagen", "Se opp", "For en stor hund", "Så gøy", "Æsj, så ekkelt", "Slutt med en gang", "Skynd deg, bussen går"]],
];
/** [the sentence as it should be, its names, words that never take a capital letter there]. */
const STORE: [string, string[], string[]][] = [
  ["Jeg bor i Norge.", ["Norge"], ["bor"]], ["Ola og Kari går på skolen.", ["Kari"], ["skolen"]], ["I dag er det mandag.", [], ["dag", "mandag"]], ["Vi skal til Bergen i juli.", ["Bergen"], ["juli"]], ["Hunden min heter Luna.", ["Luna"], ["min"]],
  ["På lørdag skal vi bade.", [], ["lørdag", "bade"]], ["Vi snakker norsk i Norge.", ["Norge"], ["norsk"]], ["Julaften er alltid i desember.", [], ["alltid", "desember"]], ["Om vinteren går vi på ski.", [], ["vinteren", "ski"]], ["Katten Pus liker fisk.", ["Pus"], ["fisk"]],
  ["Hovedstaden i Norge heter Oslo.", ["Norge", "Oslo"], []], ["Toget går fra Oslo til Trondheim.", ["Oslo", "Trondheim"], []], ["Kua Dagros bor på en gård.", ["Dagros"], ["gård"]], ["I Danmark snakker de dansk.", ["Danmark"], ["dansk"]], ["Rødhette gikk gjennom skogen.", [], ["gikk", "skogen"]],
  ["Jeg lærer engelsk på skolen.", [], ["engelsk", "skolen"]], ["Den lengste elva i Norge heter Glomma.", ["Norge", "Glomma"], ["elva"]], ["Sommerferien starter i juni.", [], ["starter", "juni"]], ["Broren min er født i april.", [], ["min", "april"]], ["Kan du hilse på Bamse?", ["Bamse"], ["du"]],
  ["Vi reiste med båt til Danmark i august.", ["Danmark"], ["båt", "august"]], ["Når kommer Askeladden hjem?", ["Askeladden"], ["hjem"]], ["Hver fredag spiser vi taco.", [], ["fredag", "taco"]], ["Elefanter bor i Afrika og Asia.", ["Afrika", "Asia"], []], ["Paris er en by i Frankrike.", ["Frankrike"], ["by"]],
  ["Vi feirer jul med bestefar.", [], ["jul", "bestefar"]], ["Tanta mi bor i Sverige.", ["Sverige"], ["mi"]], ["I mai feirer vi Norges nasjonaldag.", ["Norges"], ["mai", "nasjonaldag"]],
];
/** One comma each: in a list, after a clause that comes first, before men, after ja, nei, a greeting or a name called. */
const KOMMA = ["Jeg kjøpte melk, brød og ost.", "Vi har katt, hund og fisk.", "Flagget er rødt, hvitt og blått.", "I sekken har jeg mat, drikke og bøker.", "Hun liker fotball, håndball og tennis.", "På gården bor kuer, sauer og høner.", "Vi trenger saks, lim og papir.", "Til frokost spiste jeg brød, egg og ost.",
  "Hvis det regner, tar vi med paraply.", "Da vi kom hjem, var det mørkt.", "Når klokka ringer, går vi inn.", "Fordi bussen var full, måtte vi gå.", "Når jeg blir stor, vil jeg bli pilot.", "Hvis du fryser, kan du låne jakka mi.", "Da sola gikk ned, tente vi bålet.", "Når vi har spist, rydder vi av bordet.", "Mens pappa lagde mat, dekket vi bordet.", "Før du går ut, må du ta på deg lua.",
  "Jeg ville gå ut, men det regnet.", "Katten er liten, men den er sterk.", "Vi lette lenge, men fant ikke nøkkelen.", "Han liker fisk, men jeg liker pizza.", "Det var kaldt, men sola skinte.", "Hun falt, men hun reiste seg igjen.",
  "Ja, jeg vil gjerne ha is.", "Nei, vi har ikke sett katten.", "Mamma, kan du hjelpe meg?", "Au, det gjorde vondt!", "Takk, det var godt.", "Hei, hva heter du?"];
const upper = (w: string) => w[0].toLocaleUpperCase("nb") + w.slice(1), lower = (w: string) => w[0].toLocaleLowerCase("nb") + w.slice(1);

/** Skilletegn og store bokstaver. KV1107 (store og små bokstaver, punktum, spørsmålstegn, utropstegn), KV1108 (komma). */
const tegn: Game = {
  id: "tegn", subject: "norsk", name: "Skilletegn", about: "Punktum, komma, spørsmålstegn og stor bokstav",
  levels: [2, 3, 4],
  make(level, r) {
    if (level === 2) {
      const [right, sentences] = r.pick(SLUTTEGN);
      return choose(`Hvilket tegn passer best på slutten?  «${r.pick(sentences)} ☐»`, right, SLUTTEGN.map(([t]) => t), r);
    }
    if (level === 3) { // each wrong one has one letter wrong: the first, a name's, or a capital too many
      const [s, names, plain] = r.pick(STORE);
      const swap = (w: string, to: string) => s.split(" ").map((x) => (x.replace(/[.?]$/, "") === w ? x.replace(w, to) : x)).join(" ");
      const wrong = [lower(s), ...names.map((w) => swap(w, lower(w))), ...plain.map((w) => swap(w, upper(w)))];
      return choose("Hvilken setning er skrevet riktig?", `«${s}»`, wrong.map((w) => `«${w}»`), r, { hint: "Stor bokstav først, og i navn" });
    }
    const s = r.pick(KOMMA), words = s.replace(",", "").split(" "), at = s.split(" ").findIndex((w) => w.endsWith(","));
    const comma = (i: number) => `«${words.map((w, k) => (k === i ? `${w},` : w)).join(" ")}»`;
    const moved = [at - 1, at + 1, at + 2].filter((i) => i >= 0 && i < words.length - 1);
    // Leaving it out is the usual mistake, so that one is always there.
    return choose("Hvilken setning har komma på riktig sted?", comma(at), moved.map(comma), r, {}, comma(-1));
  },
};

const ORDBOK = ["and", "anker", "ape", "appelsin", "banan", "bjørn", "bål", "bær", "båt", "drage", "dør", "elefant", "elg", "eple", "fisk", "flagg", "fugl", "geit", "gris", "gulrot", "hatt", "hest", "hus", "is", "jakke", "jordbær", "kake", "kanin", "katt",
  "lampe", "lue", "løve", "melk", "mus", "måne", "nese", "nisse", "nøkkel", "orm", "ost", "potet", "pute", "pære", "rev", "ring", "robot", "ski", "sol", "sykkel", "tiger", "tog", "troll", "ugle", "ull", "ulv", "vaffel", "vind", "vott", "øks", "ørn", "øye", "ål", "åre"];
/** Ordbok: alphabetical order, as a dictionary has it, æ ø å last. Dictionaries are an aim in engelsk (KV1031), not in norsk; the alphabet is worth knowing for both. */
const ordbok: Game = {
  id: "ordbok", subject: "norsk", name: "Ordbok", about: "Sett ordene i alfabetisk rekkefølge",
  levels: [2, 3, 4],
  make(level, r) {
    const all = shuffle(ORDBOK, r);
    let items: string[];
    if (level === 2) items = all.filter((w, i) => !/^[æøå]/.test(w) && all.findIndex((x) => x[0] === w[0]) === i).slice(0, 3); // the first letter decides
    else if (level === 3) items = all.slice(0, 4);
    else { // two or more that start alike, so the second letter decides
      const a = all.find((w) => all.some((x) => x !== w && x[0] === w[0]))!, b = all.find((x) => x !== a && x[0] === a[0])!;
      items = [a, b, ...all.filter((x) => x !== a && x !== b).slice(0, 2)];
    }
    const answer = [...items].sort((a, b) => a.localeCompare(b, "nb"));
    return { kind: "order", prompt: "Sett ordene i alfabetisk rekkefølge", items: mix(answer, r), answer };
  },
};

// ── Engelsk ─────────────────────────────────────────────────────────

/**
 * [norsk, english, other English words that are just as right], by level: the high-frequency words
 * of each stage. A row is one kind (colours, animals …) and the wrong answers come from it, so none
 * can be ruled out by kind. A word with two meanings (lett, å lære) takes both, or is left out (tre, vår).
 */
const WORDS: Record<number, [string, string, ...string[]][][]> = {
  2: [[["rød", "red"], ["blå", "blue"], ["grønn", "green"], ["gul", "yellow"], ["svart", "black"], ["hvit", "white"], ["rosa", "pink"], ["brun", "brown"]],
    [["katt", "cat"], ["hund", "dog"], ["fugl", "bird"], ["fisk", "fish"], ["hest", "horse"], ["ku", "cow"], ["gris", "pig"]],
    [["mamma", "mum", "mom", "mummy", "mommy", "mother"], ["pappa", "dad", "daddy", "father"], ["jente", "girl"], ["gutt", "boy"]],
    [["én", "one"], ["to", "two"], ["fire", "four"], ["fem", "five"], ["seks", "six"], ["ti", "ten"]],
    [["hei", "hello", "hi", "hey"], ["takk", "thank you", "thanks"], ["ja", "yes"], ["nei", "no"], ["ha det", "goodbye", "bye", "bye bye", "bye-bye", "good bye"]]],
  3: [[["eple", "apple"], ["melk", "milk"], ["brød", "bread"], ["is", "ice cream", "ice", "icecream", "ice-cream"], ["ost", "cheese"], ["vann", "water"], ["kake", "cake"]],
    [["hode", "head"], ["hånd", "hand"], ["øye", "eye"], ["nese", "nose"], ["munn", "mouth"], ["fot", "foot"], ["øre", "ear"], ["hår", "hair"]],
    [["bok", "book"], ["stol", "chair"], ["bord", "table"], ["seng", "bed"], ["dør", "door"], ["vindu", "window"], ["hus", "house"]],
    [["bror", "brother"], ["søster", "sister"], ["bestemor", "grandmother", "grandma", "granny", "gran"], ["bestefar", "grandfather", "grandpa", "grandad", "granddad"]],
    [["sol", "sun"], ["måne", "moon"], ["stjerne", "star"], ["blomst", "flower"], ["hav", "sea", "ocean"]],
    [["vær så snill", "please"], ["unnskyld", "sorry", "excuse me", "I'm sorry", "I am sorry", "pardon"], ["god morgen", "good morning"], ["god natt", "good night", "goodnight"]]],
  4: [[["mandag", "Monday"], ["tirsdag", "Tuesday"], ["onsdag", "Wednesday"], ["torsdag", "Thursday"], ["fredag", "Friday"], ["lørdag", "Saturday"], ["søndag", "Sunday"]],
    [["januar", "January"], ["mai", "May"], ["juli", "July"], ["sommer", "summer"], ["vinter", "winter"], ["høst", "autumn", "fall"]],
    [["regn", "rain"], ["snø", "snow"], ["vind", "wind"], ["torden", "thunder"], ["tåke", "fog", "mist"]],
    [["jakke", "jacket", "coat"], ["sko", "shoes", "shoe"], ["lue", "hat", "cap", "beanie", "woolly hat"], ["bukse", "trousers", "pants"], ["genser", "sweater", "jumper", "pullover"], ["kjole", "dress"]],
    [["skole", "school"], ["venn", "friend", "pal", "mate"], ["lærer", "teacher"], ["klasserom", "classroom"]],
    [["glad", "happy", "glad"], ["lei seg", "sad", "upset"], ["sulten", "hungry"], ["trøtt", "tired", "sleepy"], ["kald", "cold"], ["tørst", "thirsty"], ["sint", "angry", "mad"]]],
  5: [[["å løpe", "to run"], ["å svømme", "to swim"], ["å synge", "to sing"], ["å skrive", "to write"], ["å lese", "to read"], ["å kjøpe", "to buy", "to purchase"], ["å sove", "to sleep"], ["å hjelpe", "to help"], ["å tegne", "to draw"]],
    [["stor", "big", "large", "great"], ["liten", "small", "little"], ["gammel", "old"], ["ny", "new"], ["ung", "young"], ["rask", "fast", "quick", "rapid"], ["langsom", "slow"], ["sterk", "strong"], ["vanskelig", "difficult", "hard", "tricky"], ["lett", "easy", "light", "simple"]],
    [["alltid", "always"], ["aldri", "never"], ["ofte", "often"], ["noen ganger", "sometimes"], ["snart", "soon"]]],
  6: [[["ansikt", "face"], ["skulder", "shoulder"], ["kne", "knee"], ["hals", "neck", "throat"], ["tunge", "tongue"], ["mage", "stomach", "tummy", "belly"]],
    [["kjøkken", "kitchen"], ["by", "town", "city"], ["fjell", "mountain"], ["skog", "forest", "wood", "woods"], ["øy", "island"], ["strand", "beach"], ["bibliotek", "library"]],
    [["nabo", "neighbour", "neighbor"], ["tante", "aunt", "auntie"], ["onkel", "uncle"], ["lege", "doctor"]],
    [["å huske", "to remember", "to recall"], ["å glemme", "to forget"], ["å lære", "to learn", "to teach"], ["å forklare", "to explain"], ["å velge", "to choose", "to pick", "to select"], ["å le", "to laugh"]],
    [["nysgjerrig", "curious"], ["redd", "afraid", "scared", "frightened"], ["stolt", "proud"], ["modig", "brave", "courageous"], ["ensom", "lonely"]]],
  7: [[["miljø", "environment"], ["samfunn", "society", "community"], ["oppfinnelse", "invention"], ["eventyr", "fairy tale", "fairytale", "fairy-tale", "adventure"], ["kunnskap", "knowledge"], ["frihet", "freedom", "liberty"], ["fremtid", "future", "the future"], ["språk", "language"]],
    [["å bestemme", "to decide", "to determine"], ["å beskrive", "to describe"], ["å sammenligne", "to compare"], ["å oppdage", "to discover", "to notice", "to detect"], ["å foreslå", "to suggest", "to propose"], ["å unngå", "to avoid"], ["å forbedre", "to improve"]],
    [["pålitelig", "reliable", "trustworthy", "dependable"], ["viktig", "important"], ["forskjellig", "different", "various"], ["nødvendig", "necessary"], ["farlig", "dangerous"], ["vitenskapelig", "scientific"], ["høflig", "polite"]],
    [["til slutt", "finally", "at last", "in the end", "eventually", "lastly"], ["derfor", "therefore", "that is why", "that's why"], ["for eksempel", "for example", "for instance"], ["på grunn av", "because of", "due to"]]],
};

/** Words: Norwegian to English and back. KV1030 (høyfrekvente ord, høflighetsuttrykk), KV1031/KV1032 (ord og uttrykk, variert ordforråd). */
const ord: Game = {
  id: "ord", subject: "engelsk", name: "Words", about: "Hva heter det på engelsk?",
  levels: [2, 3, 4, 5, 6, 7],
  make(level, r) {
    const kind = r.pick(WORDS[level].flatMap((k) => k.map(() => k))), [no, en] = r.pick(kind);
    if (r.next() < 0.6) return choose(`Hva heter «${no}» på engelsk?`, en, kind.map((p) => p[1]), r, { about: no, ...ordhint(no, "til engelsk") });
    return choose(`What is «${en}» in Norwegian?`, no, kind.map((p) => p[0]), r, { about: no, ...ordhint(no, "til norsk") });
  },
};

/** Spell it: type the English word. KV1031 (enkle regler for rettskriving), KV1032 (rettskriving). */
const spell: Game = {
  id: "spell", subject: "engelsk", name: "Spell it", about: "Skriv ordet på engelsk",
  levels: [2, 3, 4, 5, 6, 7],
  make(level, r) {
    const [no, en, ...also] = r.pick(WORDS[level].flat()), verb = en.startsWith("to ");
    const letters = en.replace(/^to /, "").replace(/\s/g, "").length;
    return type(`Skriv «${no}» på engelsk`, en, { hint: `${letters} bokstaver${verb ? " (du kan sløyfe «to»)" : ""}`, ...ordhint(no, "skriv"), accept: [...also, ...(verb ? [en, ...also].map((w) => w.slice(3)) : [])] });
  },
};

/**
 * Sentences, word by word; from 5., the verb's form. KV1031 (setningsstruktur), KV1032 (bøying av
 * verb, setningsledd). Only sentences whose words go in one order: no «a lot» or «often» that can
 * stand in two places, no adjective that suits two of the nouns. The end sign is not a word to place, so the prompt says which it is.
 */
const SENTENCES: Record<number, string[]> = {
  4: ["I like apples", "She has a cat", "We go to school", "My dog is big", "It is cold today", "He can swim", "They play football", "I am seven years old", "The cat is black", "We have two dogs", "She can ride a bike", "I have a red ball", "You are my best friend", "He likes ice cream", "I can see a bird", "We are at home", "I do not like fish",
    "Where is my jacket?", "What is your name?", "Do you like milk?", "How old are you?", "Can you help me?"],
  5: ["She likes ice cream", "He plays the piano", "My sister is reading a comic", "The cat is sleeping", "Tom walks to school", "It is raining in Bergen", "We are going to the beach", "She does not eat meat", "My brother can play chess", "He wants a new bike", "They are playing in the garden", "I want to be a teacher", "She is taller than me", "I have to go home", "We like to dance", "The soup is too hot", "My parents are at work",
    "Does she speak English?", "What time is it?", "Where do you live?", "Why are you so happy?", "Can I borrow your pencil?"],
  6: ["Yesterday we went to the beach", "I saw a big bear", "She wrote a long letter", "We ate pizza on Friday", "He ran very fast", "They had a nice holiday", "My grandmother told us a story", "We did not see the film", "I could not find my keys", "He was late for school", "The children were very tired", "She bought a new jacket", "It was snowing this morning", "I broke my arm last winter", "We had to wait for an hour", "She fell off her bike", "The dog barked all night",
    "What did you do yesterday?", "Did you sleep well?", "Where were you born?", "When did the train leave?", "Who won the game?"],
  7: ["I have never seen snow in May", "If it rains, we will stay inside", "This is the best film I have ever seen", "We were walking when it started to rain", "When I grow up, I want to be a doctor", "He is not as tall as his father", "You must wear a helmet", "The letter was written by my grandfather", "I was reading when the phone rang", "She asked me where I lived", "If I were you, I would apologise", "My bike is faster than yours", "I am looking forward to the summer", "Although it was cold, we went swimming", "We have known each other for years", "Nobody knew what had happened",
    "Have you ever been to London?", "Could you help me with my homework?", "How long have you been waiting?", "How many countries have you visited?", "Do you know where the library is?", "What are you going to do tomorrow?"],
};
const setning: Game = {
  id: "setning", subject: "engelsk", name: "Sentence builder", about: "Sett ordene i riktig rekkefølge",
  levels: [4, 5, 6, 7],
  make(level, r) {
    const s = r.pick(SENTENCES[level]), asks = s.endsWith("?");
    const words = s.replace("?", "").split(" ");
    // Words that repeat are told apart by a mark she never sees; either one is right in either place (engine.ts, check).
    const items = words.map((w, i) => (words.indexOf(w) !== i ? `${w}\u200b` : w));
    return { kind: "order", prompt: asks ? "Make the question (?)" : "Make the sentence (.)", items: mix(items, r), answer: items, help: setningshint(s), why: setningshint(s) };
  },
};

export const GAMES: Game[] = [regn, klokke, tall, kalender, stav, rim, ordklasse, tegn, ordbok, ord, spell, setning];

// ── Lesing ──────────────────────────────────────────────────────────
// Lesedetektiven has files of its own: les.ts, lesetekster.ts (the texts), lesebilder.ts.
import { les } from "./les.ts";
import { digitalClock } from "./digital.ts";
GAMES.push(les);
