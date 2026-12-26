/**
 * Kryssord (note 41): small crosswords with the riddles of «Stav ordet» for clues, and one of the week's words.
 * How the words are laid is in kryssordlegg.ts, what a key or a tap does in kryssordregler.ts; here is the page.
 *
 * The board lies to the left, and beside it the one clue she is on, large. Under it are all the clues, for her who has a
 * keyboard, or the letters, for her who has a finger or a pen on the screen. The letters come with the first touch.
 *
 * A round is one board. What counts (store/stars.ts): a board she finishes is right, however often she wrote a wrong letter.
 * A letter she is given costs nothing, until more than half of them were. «Vis hele svaret» is a miss.
 */
import type { Board, BoardHost, Game, Question } from "./engine.ts";
import { rng, shuffle } from "./engine.ts";
import { bilde } from "./eierting.ts";
import { troll, vott } from "./lesebilder.ts";
import { GAATER } from "../../../../ukeplan/gaater.ts";
import { bokstaver, PLASSER, rutenett, stokken, ukeord, type Kryss, type Lagt, type Ord, type Valg } from "./kryssordlegg.ts";
import * as R from "./kryssordregler.ts";

/** `trinn`: whose riddles. `brett`: how many crosswords a deck of them always has, with no word twice: held against 1000 of each level (2026-12-26). One more, and a deck in twenty runs out of words. */
export const NIVÅ: Readonly<Record<number, Valg & { trinn: readonly number[]; brett: number }>> = {
  1: { trinn: [2, 3], n: 5, w: 7, h: 7, tries: 20, mend: 40, brett: 12 },
  2: { trinn: [2, 3, 4], n: 7, w: 8, h: 8, tries: 20, mend: 40, brett: 12 },
  3: { trinn: [3, 4, 5, 6], n: 10, w: 10, h: 9, tries: 20, mend: 40, brett: 9 },
};
export const ordene = (nivå: number): Ord[] => NIVÅ[nivå].trinn.flatMap((t) => GAATER[t].map(([ord, hint]) => ({ ord, hint })));

/** Words we have a drawing of: the clue may be the thing itself. */
export const BILDER: Readonly<Record<string, () => string>> = {
  katt: () => bilde("dyr", "katt"), hund: () => bilde("dyr", "hund"), eple: () => bilde("frukt", "eple"), banan: () => bilde("frukt", "banan"),
  kjeks: () => bilde("godbit", "kjeks"), skjell: () => bilde("samling", "skjell"), sykkel: () => bilde("sykkel", "rød"), lue: () => bilde("lue", "blå"),
  hus: () => bilde("hus", "rød"), båt: () => bilde("båt", "rød"), vott: () => vott("blå", "stjerne"), troll: () => troll("grønn", 2, 2),
};
const HVA = "Hva er dette?";
/** At most so many pictures on a board: the riddles are what she reads. */
const MEST_BILDER = 2;

/** `sted`: where a board she leaves is kept, one for each level and one for the week. `bilde`: which of the words have a drawing for a clue. */
export interface Data { k: Kryss; sted: string; seed: number; bilde: number[] }

function sporsmål(k: Kryss, sted: string, seed: number, medBilder: boolean): Question {
  const har = medBilder ? k.ord.flatMap((o, i) => (o.ord in BILDER ? [i] : [])) : [], data: Data = { k, sted, seed, bilde: shuffle(har, rng(seed)).slice(0, MEST_BILDER) };
  return { kind: "board", prompt: `Finn de ${k.ord.length} ordene i kryssordet.`, answer: R.fasit(rutenett(k)), data };
}

// ── the deck, and a board she left ──────────────────────────────────
interface Lagret { seed: number; svar: string; tekst: string }
const NØKKEL = "veggen.spill.kryssord.";
const les = (k: string): string | null => { try { return localStorage.getItem(NØKKEL + k); } catch { return null; } };
const skrivNed = (k: string, v: string | null): void => { try { if (v === null) localStorage.removeItem(NØKKEL + k); else localStorage.setItem(NØKKEL + k, v); } catch { /* this visit only */ } };
function lagret(sted: string): Lagret | null {
  try { const k = JSON.parse(les(sted) ?? "null") as Lagret | null; return k && Number.isInteger(k.seed) && typeof k.svar === "string" && typeof k.tekst === "string" ? k : null; } catch { return null; }
}
const ta = (sted: string, k: Lagret | null): void => skrivNed(sted, k && JSON.stringify(k));

/** The deck in hand at each level: the boards laid so far, so the next one does not lay them all again. */
const hånd = new Map<number, { stokk: number; brett: Kryss[]; neste: Generator<Kryss, never> }>();
function lagt(nivå: number, seed: number): Kryss {
  const v = NIVÅ[nivå], stokk = Math.floor(seed / PLASSER), plass = (seed % PLASSER) % v.brett;
  let h = hånd.get(nivå);
  if (h?.stokk !== stokk) hånd.set(nivå, (h = { stokk, brett: [], neste: stokken(ordene(nivå), stokk, v) }));
  while (h.brett.length <= plass) h.brett.push(h.neste.next().value);
  return h.brett[plass];
}

export const kryssord: Game = {
  id: "kryssord", subject: "norsk", name: "Kryssord", about: "Les ledetråden, og finn ordet",
  levels: [1, 2, 3], size: 1, steps: true, group: "nøtter", once: true, thing: "et kryssord",
  help: "Du kan få bokstaver. Får du mer enn halvparten, eller ser hele svaret, teller ikke kryssordet.",
  make: (nivå, _, seed = 0) => sporsmål(lagt(nivå, seed), String(nivå), seed, true),
  /** The board she left; else the next one in the deck, and after the last a new deck. */
  seed(nivå, first) {
    const venter = lagret(String(nivå));
    if (venter) return venter.seed;
    const sist = Number(les(`sist.${nivå}`) ?? NaN), neste = Number.isInteger(sist) && sist >= 0 && (sist % PLASSER) + 1 < NIVÅ[nivå].brett ? sist + 1 : Math.floor(first / PLASSER) * PLASSER;
    skrivNed(`sist.${nivå}`, String(neste));
    return neste;
  },
  board: tegn,
};

// ── the week's ──────────────────────────────────────────────────────
/** Fewer words than this with a clue make no crossword. */
export const UKE_MINST = 3;
const VÅRE = ordene(2);
/** The week's words that can be in a crossword. */
export const passerUka = (ord: readonly Ord[]): Ord[] => ord.filter((o) => { const n = bokstaver(o.ord).length; return n >= 2 && n <= 10; });
/** «Ukas kryssord», when enough of the words have a clue; null when not. It goes with its week, so it has no stars. */
export function ukasKryss(ord: readonly Ord[]): Game | null {
  const med = passerUka(ord);
  if (med.length < UKE_MINST) return null;
  return {
    id: "ukas-kryss", subject: "norsk", name: "Ukas kryssord", about: "Øveordene dine, på kryss og tvers", levels: [1], week: true, size: 2, once: true,
    make: (_, __, seed = 0) => sporsmål(ukeord(med, seed, VÅRE)[0], "uke", seed, false),
    round(_, __, seed = 0) {
      const alle = ukeord(med, seed, VÅRE).map((k) => sporsmål(k, "uke", seed, false)), venter = lagret("uke");
      // The one she left comes first; those before it she has done.
      return alle.slice(Math.max(0, venter ? alle.findIndex((q) => q.answer === venter.svar) : 0));
    },
    seed: (_, first) => lagret("uke")?.seed ?? first,
    board: tegn,
  };
}

// ── on the page ─────────────────────────────────────────────────────
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const PIL = (ned: boolean) => `<svg class="kr-pil" viewBox="0 0 24 24" aria-hidden="true"><path d="${ned ? "M12 4v15m-6-6 6 6 6-6" : "M4 12h15m-6-6 6 6-6 6"}"/></svg>`;
const HAKE = `<svg class="kr-hake" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 13 5 5 9-11"/></svg>`;
const vei = (o: Lagt) => (o.ned ? "nedover" : "bortover");
const tall = (n: number, en: string, flere: string) => (n === 1 ? `1 ${en}` : `${n} ${flere}`);
/** "4 bokstaver", "5 bokstaver i 2 ord", "8 bokstaver, uten bindestrek". */
export function lengde(o: Pick<Lagt, "ord" | "bok">): string {
  const ord = o.ord.trim().split(/\s+/).length;
  return `${tall(o.bok.length, "bokstav", "bokstaver")}${ord > 1 ? ` i ${ord} ord` : ""}${/\p{L}-\p{L}/u.test(o.ord) ? ", uten bindestrek" : ""}`;
}
export const ferdigLinje = (n: number, av: number): string => (!n ? "Ingen ord er ferdige ennå." : `${n} av ${av} ord er ${n === 1 ? "ferdig" : "ferdige"}.`);
export const nestenLinje = (n: number): string => `Nesten. ${tall(n, "bokstav", "bokstaver")} stemmer ikke.`;
/** The keys of a keyboard, where she knows them from. */
const RADER = ["QWERTYUIOPÅ", "ASDFGHJKLØÆ", "ZXCVBNM"];
const storBokstav = (key: string): string => ([...key].length === 1 && /\p{L}/u.test(key) ? bokstaver(key)[0] ?? "" : "");
const hint = (d: Data, n: number): string => (d.bilde.includes(n) ? HVA : d.k.ord[n].hint);

/** She has a finger or a pen on the screen: remembered while the page is open. */
let finger = false;

function tegn(el: HTMLElement, q: Question & { kind: "board" }, h: BoardHost): Board {
  const d = q.data as Data, p = R.plan(d.k), antall = p.ord.length;
  const nr = new Map(p.ord.map(({ o, ruter }) => [ruter[0], o.nr]));
  const plass = (c: number) => `grid-area:${Math.floor(c / p.w) + 1}/${(c % p.w) + 1}`;
  const ruter = p.svar.flatMap((r, c) => (r ? [c] : []));
  if (h.answered) { ferdig(); return { key: () => false }; }

  // ── the play ──────────────────────────────────────────────────────
  const gammel = lagret(d.sted), igjen = gammel?.svar === q.answer ? R.fraTekst(p, gammel.tekst) : null;
  if (gammel && !igjen) ta(d.sted, null);
  let s = igjen ?? R.ny(p), sagt: string | null = igjen ? "Her er kryssordet du holdt på med." : null, spør = false, over = false, timer = 0, rørt = false;
  const nett = el.closest(".tb") !== null, tastene = () => nett || finger;

  const linje = (x: { o: Lagt }, n: number) => `<li><button class="kr-led" type="button" data-sp-nav data-kr-ord="${n}"><i>${x.o.nr}</i><span>${esc(hint(d, n))}</span>${d.bilde.includes(n) ? `<em>${BILDER[x.o.ord]()}</em>` : ""}</button></li>`;
  const liste = (ned: boolean) => { const deres = p.ord.flatMap((x, n) => (x.o.ned === ned ? [linje(x, n)] : [])); return deres.length ? `<section><h4>${ned ? "Nedover" : "Bortover"}</h4><ol>${deres.join("")}</ol></section>` : ""; };
  el.innerHTML = `<div class="kr" style="--w:${p.w};--h:${p.h}">
    <div class="kr-brett" role="group" aria-label="Kryssordet">
      ${ruter.map((c) => `<button class="kr-rute" type="button" data-sp-nav data-kr-rute="${c}" style="${plass(c)}" tabindex="-1">${nr.has(c) ? `<small>${nr.get(c)}</small>` : ""}<b></b></button>`).join("")}
      <span class="kr-ring" aria-hidden="true"></span>
    </div>
    <div class="kr-side">
      <div class="kr-spor"></div>
      <p class="kr-si" aria-live="polite"></p>
      <div class="kr-knapper"></div>
      <div class="kr-ledetråder">${liste(false)}${liste(true)}</div>
      <div class="kr-taster" role="group" aria-label="Bokstavene">${RADER.map((r, i) => `<div>${[...r].map((c) => `<button type="button" data-sp-nav data-kr-bok="${c}">${c}</button>`).join("")}${i === 2 ? `<button class="kr-visk" type="button" data-sp-nav data-kr-gjør="visk">Visk ut</button>` : ""}</div>`).join("")}</div>
    </div></div>`;
  const rot = el.querySelector<HTMLElement>(".kr")!, rute = new Map(ruter.map((c) => [c, el.querySelector<HTMLElement>(`[data-kr-rute="${c}"]`)!])), ring = el.querySelector<HTMLElement>(".kr-ring")!;
  const spor = el.querySelector<HTMLElement>(".kr-spor")!, si = el.querySelector<HTMLElement>(".kr-si")!, knapper = el.querySelector<HTMLElement>(".kr-knapper")!, led = Array.from(el.querySelectorAll<HTMLElement>("[data-kr-ord]"));
  let vist = "";

  /** Puts `html` in when it is not what stands there, so nothing blinks and a reader hears it once. */
  const inn = (e: HTMLElement, html: string) => { if (e.dataset.har !== html) { e.innerHTML = html; e.dataset.har = html; } };

  function vis(nye: readonly number[] = []): void {
    const n = R.ordet(p, s), { o, ruter: her } = p.ord[n], ferdige = R.antallFerdige(p, s), galt = R.gale(p, s, n), merket = her.some((c) => s.feil[c]);
    rot.classList.toggle("har-taster", tastene());
    for (const [c, e] of rute) {
      const b = e.querySelector("b")!, med = p.i[c].filter((x) => x >= 0), [i, x] = her.includes(c) ? [her.indexOf(c), p.ord[n]] : [p.ord[med[0]].ruter.indexOf(c), p.ord[med[0]]];
      if (b.textContent !== s.har[c]) b.textContent = s.har[c];
      // A word that has just come right settles letter by letter.
      const ny = nye.map((w) => p.ord[w].ruter.indexOf(c)).find((k) => k >= 0);
      e.className = `kr-rute${her.includes(c) ? " er-ordet" : ""}${s.fast[c] ? " er-fast" : ""}${s.gitt[c] ? " er-gitt" : ""}${s.feil[c] ? " er-feil" : ""}${c === s.at ? " er-her" : ""}${ny !== undefined ? " er-ny" : ""}`;
      if (ny !== undefined) e.style.setProperty("--d", `${ny * 40}ms`);
      const står = !s.har[c] ? "tom" : `${s.har[c]}${s.fast[c] ? ", riktig" : s.gitt[c] ? ", du fikk den" : s.feil[c] ? ", stemmer ikke" : ""}`;
      e.setAttribute("aria-label", `${x.o.nr} ${vei(x.o)}, bokstav ${i + 1} av ${x.ruter.length}, ${står}${i === 0 ? `. ${hint(d, p.ord.indexOf(x))}` : ""}`);
      e.tabIndex = c === s.at ? 0 : -1;
    }
    ring.style.translate = `calc(${s.at % p.w} * var(--s)) calc(${Math.floor(s.at / p.w)} * var(--s))`;
    led.forEach((e, k) => {
      const klar = R.ferdig(p, s, k);
      e.classList.toggle("er-ordet", k === n);
      if (klar && !e.classList.contains("er-ferdig")) { e.classList.add("er-ferdig"); e.querySelector("i")!.innerHTML = HAKE; }
      e.setAttribute("aria-label", `${p.ord[k].o.nr} ${vei(p.ord[k].o)}: ${hint(d, k)}${klar ? ` Ferdig: ${p.ord[k].o.ord}` : ""}`);
    });
    inn(spor, `<p class="kr-nr"><b>${o.nr}${PIL(o.ned)}</b><span>${vei(o)} · ${lengde(o)}</span></p><p class="kr-hint">${esc(hint(d, n))}</p>${d.bilde.includes(n) ? `<span class="kr-bilde">${BILDER[o.ord]()}</span>` : ""}`);
    if (vist !== String(n)) { if (vist) for (const e of Array.from(spor.children)) if (!e.matches(".kr-nr")) e.classList.add("er-nytt"); vist = String(n); }

    inn(si, spør ? `<span>Vil du se hele svaret? Da er dette kryssordet ferdig.</span>`
      : sagt ? `<span>${esc(sagt)}</span>`
      : galt ? `<span>${merket ? (galt === 1 ? "Den med utropstegn stemmer ikke." : "De med utropstegn stemmer ikke.") : nestenLinje(galt)}</span>${merket ? "" : `<button class="kr-stille" type="button" data-sp-nav data-kr-gjør="hvor">Vis meg hvor <kbd>2</kbd></button>`}`
      : `<span>${ferdigLinje(ferdige, antall)}</span>${ferdige ? "" : `<small>${tastene() ? "Trykk på en rute, og skriv ordet. Trykk på den igjen for å snu." : "Skriv ordet på tastene. Enter snur der to ord krysser hverandre."}</small>`}`);
    inn(knapper, spør
      ? `<button class="sp-go" type="button" data-sp-nav data-kr-gjør="nei">Nei, jeg prøver mer</button><button class="sp-go sp-go--quiet" type="button" data-sp-nav data-kr-gjør="ja">Ja, vis svaret</button>`
      : `<button class="sp-go" type="button" data-sp-nav data-kr-gjør="gi">Gi meg en bokstav <kbd>1</kbd></button><button class="sp-go sp-go--quiet" type="button" data-sp-nav data-kr-gjør="neste">Neste ord <kbd>Tab</kbd></button><button class="kr-stille" type="button" data-sp-nav data-kr-gjør="svaret">Vis hele svaret</button>`);
  }

  const lys = (e: HTMLElement | null | undefined) => e?.focus({ preventScroll: true });
  const tilRuta = () => lys(rute.get(s.at));
  /** After a move: kept, said, shown. `riktig`: the words it made right. */
  function etter(ny: R.Spill, riktig: readonly number[] = []): void {
    const før = s;
    s = ny;
    sagt = riktig.length ? `Riktig: ${riktig.map((n) => p.ord[n].o.ord).join(" og ")}.` : null;
    spør = false;
    // What she only looked at is not kept, and what she has written stays kept until the board is done.
    if (s.har !== før.har) ta(d.sted, s.har.some((c, i) => c && !før.fast[i]) || s.fast.some(Boolean) ? { seed: d.seed, svar: q.answer, tekst: R.somTekst(p, s) } : null);
    vis(riktig);
    if (R.altFerdig(p, s)) {
      over = true;
      // She sees the last word settle first.
      const lengst = Math.max(...riktig.map((n) => p.ord[n].ruter.length), 0);
      timer = window.setTimeout(() => levér(R.mestGitt(p, s) ? R.somTekst(p, s) : q.answer), 500 + lengst * 40);
    }
  }
  function levér(tekst: string): void { ta(d.sted, null); h.answer(tekst); }

  function gjør(hva: string): void {
    if (hva === "gi") { const g = R.gi(p, s); etter(g.s, g.riktig); tilRuta(); }
    else if (hva === "neste" || hva === "forrige") { etter(R.neste(p, s, hva === "neste" ? 1 : -1)); tilRuta(); }
    else if (hva === "visk") { etter(R.visk(p, s)); tilRuta(); }
    else if (hva === "hvor") { if (R.gale(p, s, R.ordet(p, s))) etter(R.visFeil(p, s)); tilRuta(); }
    else if (hva === "svaret") { spør = true; sagt = null; vis(); lys(knapper.querySelector<HTMLElement>("button")); }
    else if (hva === "nei") { spør = false; vis(); tilRuta(); }
    else if (hva === "ja") { over = true; levér(R.somTekst(p, s)); }
  }
  const skriv = (c: string) => { const u = R.skriv(p, s, c); etter(u.s, u.riktig); tilRuta(); };

  // ── finger, pen and trackpad ──────────────────────────────────────
  let trykk: { på: HTMLElement; da: number } | null = null;
  el.addEventListener("pointerdown", (e) => {
    rørt = true;
    if (e.pointerType !== "mouse" && !finger) { finger = true; vis(); }
  });
  el.addEventListener("click", (e) => {
    rørt = false;
    const t = (e.target as HTMLElement).closest<HTMLElement>("[data-kr-rute],[data-kr-ord],[data-kr-bok],[data-kr-gjør]");
    if (!t || over) return;
    if (t.dataset.krBok) return skriv(t.dataset.krBok);
    // Two taps where she meant one: the second would turn the word again. A letter may come twice, and so may «Visk ut».
    const to = t.dataset.krGjør !== "visk" && trykk?.på === t && e.timeStamp - trykk.da < 300;
    trykk = { på: t, da: e.timeStamp };
    if (to) return;
    if (t.dataset.krRute) { etter(R.velg(p, s, Number(t.dataset.krRute))); tilRuta(); }
    else if (t.dataset.krOrd) { etter(R.velgOrd(p, s, Number(t.dataset.krOrd))); tilRuta(); }
    else gjør(t.dataset.krGjør!);
  });
  // The arrows came to a square from the clues or the buttons (the room moved the light): that is where she is now.
  el.addEventListener("focusin", (e) => {
    const c = (e.target as HTMLElement).dataset.krRute;
    if (c === undefined || rørt || over || Number(c) === s.at) return;
    etter(R.velg(p, s, Number(c)));
  });
  // A tap on the paper takes the light from everything: it goes back to her square.
  el.addEventListener("focusout", (e) => {
    if (e.relatedTarget) return;
    requestAnimationFrame(() => { if (el.isConnected && !over && document.activeElement === document.body) tilRuta(); });
  });

  // ── keys ──────────────────────────────────────────────────────────
  function key(e: KeyboardEvent): boolean {
    if (over) return true;
    if (e.altKey || e.metaKey || e.ctrlKey) return false;
    const på = document.activeElement as HTMLElement | null, her = på?.dataset.krRute !== undefined, k = e.key;
    rørt = false;
    // She is at the keys: the clues come back where the letters were.
    if (finger && !nett && /^(Arrow|Tab$|Enter$|Backspace$|.$)/.test(k) && k !== " ") { finger = false; vis(); if (på?.dataset.krBok || på?.dataset.krGjør === "visk") tilRuta(); }
    if (spør) {
      const [nei, ja] = Array.from(knapper.querySelectorAll<HTMLButtonElement>("button"));
      if (k === "Escape" || k === "Backspace") gjør("nei");
      else if (k.startsWith("Arrow") || k === "Tab") lys(på === nei ? ja : nei);
      // Enter presses the button the light is on, and Space is the music's.
      else if (k === " " || (k === "Enter" && (på === nei || på === ja))) return false;
      return true;
    }
    const c = storBokstav(k);
    if (c) { if (!e.repeat) skriv(c); return true; }
    if (k === "Backspace" || k === "Delete") { gjør("visk"); return true; }
    if (k === "Tab") { gjør(e.shiftKey ? "forrige" : "neste"); return true; }
    if (k === "1") { if (!e.repeat) gjør("gi"); return true; }
    if (k === "2") { gjør("hvor"); return true; }
    if (k === "Enter" && her) { if (!e.repeat) { etter(R.snu(p, s)); tilRuta(); } return true; }
    const steg = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[k];
    if (steg && her) {
      const t = R.flytt(p, s, ...steg);
      // Over the edge: the room finds what lies that way.
      if (!t) return false;
      etter(t);
      tilRuta();
      return true;
    }
    return false;
  }

  vis();
  tilRuta();
  return { key, close() { clearTimeout(timer); } };

  // ── afterwards ────────────────────────────────────────────────────
  function ferdig(): void {
    const tekst = String(h.answered!.given), ok = h.answered!.ok, hennes = [...tekst], alt = !hennes.includes("_") && tekst.toLocaleUpperCase("nb") === q.answer;
    const slutt = ok ? null : R.fraTekst(p, tekst), funnet = slutt ? R.antallFerdige(p, slutt) : 0, gitt = hennes.filter((c) => /[a-zæøå]/.test(c)).length;
    // One calm wave from the corner, when all of it is hers.
    const bølge = (c: number) => `;--d:${(Math.floor(c / p.w) + (c % p.w)) * 55}ms`;
    const sin = (c: number) => ok || (slutt ? slutt.fast[c] && !slutt.gitt[c] : false);
    const rad = ({ o }: { o: Lagt }, n: number) => `<li><i>${o.nr}</i><span><b>${esc(o.ord)}</b> ${esc(o.hint)}</span>${d.bilde.includes(n) ? `<em>${BILDER[o.ord]()}</em>` : ""}</li>`;
    const deres = (ned: boolean) => { const x = p.ord.flatMap((w, n) => (w.o.ned === ned ? [rad(w, n)] : [])); return x.length ? `<section><h4>${ned ? "Nedover" : "Bortover"}</h4><ol>${x.join("")}</ol></section>` : ""; };
    el.innerHTML = `<div class="kr er-over${ok ? " er-klart" : ""}" style="--w:${p.w};--h:${p.h}">
      <div class="kr-brett" role="group" aria-label="Kryssordet, ferdig">${ruter.map((c) => `<span class="kr-rute${sin(c) ? " er-fast" : " er-gitt"}" style="${plass(c)}${bølge(c)}">${nr.has(c) ? `<small>${nr.get(c)}</small>` : ""}<b>${p.svar[c]}</b></span>`).join("")}</div>
      <div class="kr-side"><p class="kr-slutt">${ok || alt ? "Alle ordene er på plass." : "Her er hele svaret."}</p>
        ${ok ? "" : `<p class="kr-etter">${alt ? `Du fikk ${gitt} av ${ruter.length} bokstaver.` : funnet ? `Du fant ${tall(funnet, "ord", "ord")} selv. De mørke bokstavene er dine.` : "Les ordene, så kjenner du dem igjen neste gang."}</p>`}
        <div class="kr-ledetråder kr-ordene">${deres(false)}${deres(true)}</div></div></div>`;
  }
}
