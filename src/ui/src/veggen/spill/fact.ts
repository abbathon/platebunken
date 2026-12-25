/**
 * The finished fact: what stands on her screen when a question is answered, whole and right, with
 * the answer marked: "7 · 8 = **56**", "«stol» rimer på «sol»" (2026-12-24). Made from the
 * question as she read it, so games.ts writes each question once. Pure; a form this does not know
 * gives the right answer alone, which is always true.
 */
import type { Question } from "./engine.ts";

/** The words before the answer, the answer, and the words after it. */
export type Fact = readonly [before: string, answer: string, after: string];

const seen = (s: string) => s.replace(/\u200b/g, "");
const cap = (s: string) => s.charAt(0).toLocaleUpperCase("nb") + s.slice(1);
/** «rød», with the quotes a sentence on the choices already has taken off. */
const inner = (s: string) => s.replace(/^«(.*)»$/s, "$1");

const GENDER: Record<string, string> = { substantiv: "et", verb: "et", adjektiv: "et", pronomen: "et", adverb: "et", determinativ: "et", tallord: "et", preposisjon: "en", konjunksjon: "en", subjunksjon: "en", interjeksjon: "en" };

/** The number with its unit: a choice has it already, a written answer has it beside the box. */
const med = (a: string, unit: string) => (/\d$/.test(a) ? `${a} ${unit}` : a);

type Rule = [RegExp, (m: RegExpExecArray, a: string) => Fact];
/** By the words of the prompt, the first that fits. `a` is the right answer as she sees it. */
const RULES: Rule[] = [
  // Matte
  [/^(\d+) · x = (\d+)\.\s+x =$/, (m, a) => [`${m[1]} · `, a, ` = ${m[2]}`]],
  [/^x \+ (\d+) = (\d+)\.\s+x =$/, (m, a) => ["", a, ` + ${m[1]} = ${m[2]}`]],
  [/^(.+), …\s+Hva kommer nå\?$/, (m, a) => [`${m[1]}, `, a, ""]],
  [/^Hvilket av tallene er (et partall|et oddetall)\?/, (m, a) => ["", a, ` er ${m[1]}`]],
  // Mål og les av (maal.ts): the thing with its measure, "Blyanten er 8 cm"
  [/Hvor (?:lang|langt) er (\p{L}+)\?/u, (m, a) => [`${cap(m[1])} er `, med(a, "cm"), ""]],
  [/Hvor mange (kilo|gram) veier (\p{L}+)\?/u, (m, a) => [`${cap(m[2])} veier `, med(a, m[1] === "kilo" ? "kg" : "g"), ""]],
  [/Du skal ha (1 liter|\d kilo) (\p{L}+)\. .+ Hvor mange (desiliter|gram) mangler\?$/u, (m, a) => ["Det mangler ", med(a, m[3] === "gram" ? "g" : "dl"), ` ${m[2]} på ${m[1]}`]],
  [/Hvor mange (gram|desiliter|liter) (\p{L}+) er det(?: i (skåla|målet))?\?$/u, (m, a) => ["Det er ", med(a, { gram: "g", desiliter: "dl" }[m[1]] ?? m[1]), ` ${m[2]} i ${m[3] ?? "målet"}`]],
  [/Hvor mange desiliter (blir det|er igjen)\?$/, (m, a) => [m[1] === "blir det" ? "Det blir " : "Det er ", med(a, "dl"), m[1] === "blir det" ? "" : " igjen"]],
  [/^(En planke er .+) meter lang\. Du sager av (.+)\. Hvor mange centimeter er igjen\?$/, (m, a) => [`${m[1].replace("En planke er ", "")} m − ${m[2]} = `, med(a, "cm"), ""]],
  [/^Hvor mange grader viser termometeret\?$/, (_, a) => ["Termometeret viser ", med(a, "grader"), ""]],
  [/^Hvor mange grader (varmere|kaldere) er det (blitt|ved sjøen)/, (m, a) => [m[2] === "blitt" ? "Det er blitt " : "Det er ", med(a, "grader"), ` ${m[1]}${m[2] === "blitt" ? "" : " ved sjøen"}`]],
  [/^I (?:natt|morgen) blir det (.+)\. Hvor mange grader er det da\?$/, (m, a) => [`${cap(m[1])}: da er det `, med(a, "grader"), ""]],
  // Klokka og kalender
  [/^En digital klokke viser ([\d:]+)\. Hva er klokka\?$/, (m, a) => [`${m[1]} er `, a, ""]],
  [/^Hva er klokka\?$/, (_, a) => ["Klokka er ", a, ""]],
  [/^Det er (ettermiddag|kveld)\. Hva viser klokka, digitalt\?$/, (_, a) => ["Klokka er ", a, ""]],
  [/^(Fra .+ til .+)\. Hvor mange minutter\?$/, (m, a) => [`${m[1]} er det `, `${a} min`, ""]],
  [/^Filmen begynner .+ Når er den ferdig\?$/, (_, a) => ["Filmen er ferdig ", a, ""]],
  [/^Hvilken (?:dag|måned) (kommer .+)\?$/, (m, a) => ["", cap(a), ` ${m[1]}`]],
  [/Hvilken dag er det i morgen\?$/, (_, a) => ["I morgen er det ", a, ""]],
  [/Hvilken dag var det i går\?$/, (_, a) => ["I går var det ", a, ""]],
  [/Hvilken dag er det (om \d+ dager)\?$/, (m, a) => [`${cap(m[1])} er det `, a, ""]],
  [/Hvilken dag var det (for \d+ dager siden)\?$/, (m, a) => [`${cap(m[1])} var det `, a, ""]],
  [/^Hvor mange dager har (\S+?)( når .+)?\?$/, (m, a) => [`${cap(m[1])} har `, `${a} dager`, m[2] ?? ""]],
  [/Hvilket nummer er (\S+)\?$/, (m, a) => [`${cap(m[1])} er måned nummer `, a, ""]],
  // Norsk
  [/^Hvilket ord rimer på «(.+)»\?$/, (m, a) => ["«", a, `» rimer på «${m[1]}»`]],
  [/^Hvor mange stavelser har «(.+)»\?$/, (m, a) => [`«${m[1]}» har `, a, a === "1" ? " stavelse" : " stavelser"]],
  [/Hvilken ordklasse er «(.+)»\?$/, (m, a) => [`«${m[1]}» er ${GENDER[a] ?? "et"} `, a, ""]],
  [/^Hvilket tegn .+\?\s+«(.+)☐»$/, (m, a) => [`«${m[1].trimEnd()}`, /\((.)\)/.exec(a)?.[1] ?? a, "»"]],
  [/^(å .+?)\s+→\s+Har … \(perfektum\):$/, (m, a) => [`${m[1]} → har `, a.replace(/^har /, ""), ""]],
  // Engelsk
  [/^Hva heter «(.+)» på engelsk\?$/, (m, a) => [`${m[1]} = `, a, ""]],
  [/^What is «(.+)» in Norwegian\?$/, (m, a) => [`${m[1]} = `, a, ""]],
  [/^Skriv «(.+)» på engelsk$/, (m, a) => [`${m[1]} = `, a, ""]],
];

/**
 * `given`: what she wrote, when it was right. One of the other right answers is then the one in
 * the fact: she wrote "mom", and mamma = mom.
 */
export function fact(q: Question, given?: string): Fact {
  if (q.kind === "order") {
    const items = q.answer.map(seen), end = /\((\?|\.)\)$/.exec(q.prompt)?.[1];
    if (end) return ["", items.join(" ") + end, ""];
    // Steps in the order they come (Lesedetektiven) are whole phrases; words or numbers are a list.
    return ["", items.join(/minst først/.test(q.prompt) ? "  <  " : items.some((x) => x.includes(" ")) ? " → " : ", "), ""];
  }
  if (q.kind !== "type" && q.kind !== "choose") return ["", "", ""];
  const same = (x: string) => x.trim().toLocaleLowerCase("nb") === given?.trim().toLocaleLowerCase("nb");
  const other = q.kind === "type" && /\p{L}/u.test(q.answer) ? q.accept?.find(same) : undefined;
  const a = q.kind === "choose" ? inner(q.choices[q.answer]) : other ?? q.answer, p = q.prompt.trim();
  for (const [re, make] of RULES) { const m = re.exec(p); if (m) return make(m, a); }
  // "5 + ☐ = 12", "14 + 3  ☐  17": the answer goes where the box is.
  const at = p.indexOf("☐");
  if (at >= 0) return [p.slice(0, at).replace(/\s+$/, " "), a, p.slice(at + 1).replace(/^\s+/, " ")];
  // "7 · 8 =", "Det dobbelte av 12 er", "en bil  →  Bestemt form entall:". Not a riddle that happens to end in "er".
  if (/=$|\d er$|→.+:$/.test(p)) return [`${p.replace(/\s{2,}/g, " ")} `, a, ""];
  return [q.kind === "choose" && q.choices[q.answer] !== a ? "«" : "", a + (q.kind === "type" && q.unit ? ` ${q.unit}` : ""), q.kind === "choose" && q.choices[q.answer] !== a ? "»" : ""];
}

/** The same in plain words, for the parent's week ("Bommet mest på"): an answer that says nothing alone comes with its question. */
export function factText(q: Question): string {
  if (q.kind === "board") return q.prompt.trim();
  const [before, a, rest] = fact(q), alone = !before && !rest && q.kind === "choose" && /\?$/.test(q.prompt.trim());
  return `${alone ? `${q.prompt} ` : ""}${before}${a}${rest}`.replace(/\s+/g, " ").trim();
}
