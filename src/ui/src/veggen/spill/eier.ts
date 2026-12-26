/**
 * Hvem eier hva? (note 30 §2.4): a small story, some sentences, and a table where she finds out who has what.
 * The sentences are in eierspraak.ts, what they mean in eierlogikk.ts, the levels in eierbrett.ts, the drawings in
 * eierbilder.ts. This is the page: the table, the sentences beside it, and under the table the friends themselves, who
 * get their things as she says ja.
 *
 * A tap on a square goes empty → nei → ja → empty. A ja gives the rest of its row and column a pale nei. Those are not
 * marks of hers: they come and go with the ja, so taking it back takes them back too.
 *
 * What counts is as in Perlesudoku: a board she finishes is right, whatever she tried on the way and however often she
 * asked where to look. Only «Vis svaret» is a miss.
 */
import type { Board, BoardHost, Game, Question } from "./engine.ts";
import { colsOf, groupOf, holds, known, nextStep, sier, type Form, type Sier, type Steg } from "./eierlogikk.ts";
import { emne, emner, historie, lag, LEVELS, runde, TRINN, type Brett } from "./eierbrett.ts";
import { kolonne, kolonneOrd, type Historie } from "./eierspraak.ts";
import { portrett, scene, type Rute } from "./eierbilder.ts";
import { bilde } from "./eierting.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

// ── the marks ───────────────────────────────────────────────────────
/** What a square holds: empty, a nei of hers, a ja, or a nei that came by itself with a ja in its row or column. */
export const TOM = 0, NEI = 1, JA = 2, AV_SEG_SELV = 3;
const wide = (f: Form) => f.n * f.g;
/** The other squares of the same row (among things of one kind) and the same column. */
export function linje(f: Form, x: number): number[] {
  const w = wide(f), r = Math.floor(x / w), c = x % w;
  return [...colsOf(f, groupOf(f, c)).map((k) => r * w + k), ...Array.from({ length: f.n }, (_, q) => q * w + c)].filter((y) => y !== x);
}
/** Her marks with the pale ones. A ja is stronger than a nei of hers in the same line, which stays under it. */
export const synlig = (f: Form, mine: readonly number[]): number[] => mine.map((v, x) => (v === JA ? JA : linje(f, x).some((y) => mine[y] === JA) ? AV_SEG_SELV : v));
/** For the reasoning, a nei is a nei. */
const enkel = (vis: readonly number[]) => vis.map((v) => (v === AV_SEG_SELV ? NEI : v));
/** The answer as squares. */
export const fasit = (f: Form, row: readonly number[]): number[] => { const w = wide(f), out = Array<number>(f.n * w).fill(TOM); row.forEach((r, c) => { out[r * w + c] = JA; }); return out; };

// ── what the page says ──────────────────────────────────────────────
const liste = (xs: readonly string[], og = "og") => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} ${og} ${xs.at(-1)}` : xs[0]);
/** «hos Ada og Bo», «i hus 2 eller hus 3» */
export const hos = (h: Historie, rows: readonly number[], og = "og"): string => (h.rad ? h.rad.i(rows[0]).split(" ")[0] + " " + liste(rows.map((r) => h.rad!.i(r).split(" ").slice(1).join(" ")), og) : `hos ${liste(rows.map((r) => h.navn[r]), og)}`);

/** Why it is so (note 30 §6.5): what the sentence, or the table, says about these squares. */
export function hvorfor(f: Form, h: Historie, b: Pick<Brett, "clues">, s: Steg): string {
  const w = wide(f), o = (c: number) => `«${kolonneOrd(f, h, c)}»`, row = (x: number) => Math.floor(x / w), col = (x: number) => x % w;
  const rows = [...new Set(s.cells.map(row))], cols = [...new Set(s.cells.map(col))], there = hos(h, rows), what = liste(cols.map(o));
  if (s.how === "kolonne") return `${o(cols[0])} har bare én rute igjen, og det er ${there}. Da er det ja der.`;
  if (s.how === "rad") return `Her er det bare ${what} igjen ${there}. Da er det ja der.`;
  if (s.how === "rett") {
    const u = b.clues[s.clue];
    if (s.ja) return `Setningen sier det rett ut: ja på ${what} ${there}.`;
    if (u.k === "enten") return `Det må være enten ${o(u.e[1])} eller ${o(u.e[2])}. Da er det nei på ${what} ${there}.`;
    if (u.k === "entenS") return `Det må være ${hos(h, u.e.slice(1).map((x) => -1 - x), "eller")}. Da er det nei på ${what} ${there}.`;
    if (u.k === "egen") return `${what} passer ikke med det setningen sier. Da er det nei ${there}.`;
    return `Setningen sier at det er nei på ${what} ${there}.`;
  }
  const [x, y, rel, back] = s.par!, X = o(x), Y = o(y), from = s.fordi.map(row);
  if (s.how === "med") return `${X} og ${Y} hører sammen. Det er ${s.ja ? "ja" : "nei"} på ${Y} ${hos(h, [from[0]])}, så det må være ${s.ja ? "ja" : "nei"} på ${X} der også.`;
  if (s.how === "ikkeMed") return `${X} og ${Y} hører ikke sammen. Det er ja på ${Y} ${hos(h, [from[0]])}, så det må være nei på ${X} der.`;
  if (s.how === "nabo") return s.ja ? `Det er ja på ${Y} ${hos(h, [from[0]])}. Da må det være ja på ${X} ${there}.` : `Det er ja på ${Y} ${hos(h, [from[0]])}. Da kan ikke ${X} være ${hos(h, rows, "eller")}.`;
  // There is no place for the other one.
  const here = hos(h, [rows[0]]), place = here.split(" ").slice(1).join(" "), { vei } = h.rad!, side = back ? 0 : 1;
  if (!s.fordi.length) return `${vei.tomt[side]} ${place}. Da kan ikke ${X} være der.`;
  if (rel === "foran") return `${Y} kan ikke være ${vei.side[side]} ${place}. Da kan ikke ${X} være ${here}.`;
  if (rel === "skilt") return `${Y} kan bare være ${vei.inntil} ${place}. Da kan ikke ${X} være ${here}.`;
  if (rel === "to") return `${X} og ${Y} har én plass mellom seg. ${Y} kan ikke være ${hos(h, from, "eller")}, så ${X} kan ikke være ${here}.`;
  return `${Y} kan ikke være ${hos(h, from, "eller")}. Da kan ikke ${X} være ${here}.`;
}
/** Where to look, before why. */
export function hvor(f: Form, h: Historie, s: Steg, struck: boolean): string {
  const w = wide(f), x = s.cells[0], c = x % w, r = Math.floor(x / w);
  const nært = s.par?.[2] === "foran" ? ` ${h.rad!.vei.nært}` : "";
  if (s.clue >= 0) return struck ? `Setning ${s.clue + 1} er strøket ut, men den sier noe nytt nå.${nært}` : `Les setning ${s.clue + 1}. Den sier noe nytt nå.${nært}`;
  if (s.how === "kolonne") return `Se på kolonnen «${kolonneOrd(f, h, c)}». Der er det noe du kan finne ut nå.`;
  return `Se på raden ${h.rad ? `til ${h.rad.i(r).split(" ").slice(1).join(" ")}` : `til ${h.navn[r]}`}${f.g > 1 ? `, under «${gruppe(f, h, groupOf(f, c))}»` : ""}. Der er det noe du kan finne ut nå.`;
}
const gruppe = (f: Form, h: Historie, g: number): string => { const k = kolonne(f, h, g * f.n); return "venn" in k ? "Hvem" : k.slag.navn; };

/** What does not add up in her marks, if anything: a line with no way out, or the sentences that cannot be true. */
export function brudd(f: Form, vis: readonly number[], clues: readonly Sier[]): { linje: { rad: number; g: number } | { kol: number } | null; setninger: number[] } {
  const marks = enkel(vis), w = wide(f), can = known(f, marks);
  let line: ReturnType<typeof brudd>["linje"] = null;
  can.forEach((m, c) => { if (!m) line = { kol: c }; });
  for (let r = 0; r < f.n; r++) for (let g = 0; g < f.g; g++) if (colsOf(f, g).every((c) => marks[r * w + c] === NEI)) line = { rad: r, g };
  return { linje: line, setninger: line ? [] : clues.flatMap((s, i) => (holds(f, can, s) ? [] : [i])) };
}

/**
 * A mark of hers that is wrong, and a sentence it cannot go with even when all the rest is right: so what the page says
 * about the two is true. `prefer`: the squares to try first, the last one she marked. No sentence says it alone: −1.
 */
export function feil(f: Form, mine: readonly number[], riktig: readonly number[], clues: readonly Sier[], prefer: readonly number[]): { rute: number; setning: number } | null {
  const off = (x: number) => !!mine[x] && (mine[x] === JA) !== (riktig[x] === JA), wrong = [...new Set([...prefer.filter((x) => x >= 0), ...mine.keys()])].filter(off);
  for (const rute of wrong) {
    const [setning] = brudd(f, synlig(f, mine.map((v, x) => (x === rute || !off(x) ? v : TOM))), clues).setninger;
    if (setning !== undefined) return { rute, setning };
  }
  return wrong.length ? { rute: wrong[0], setning: -1 } : null;
}

// ── a board she left ────────────────────────────────────────────────
/** From level 2 a board is minutes of work: one she leaves half done waits for her on this machine, as in Perlesudoku. */
interface Kept { seed: number; about: string; mine: string; strøket: number[] }
const KEPT_KEY = "veggen.spill.eier.";
const seeds = new Map<number, number>();
function kept(level: number): Kept | null {
  try { const k = JSON.parse(localStorage.getItem(KEPT_KEY + level) ?? "null") as Kept | null; return k && typeof k.seed === "number" && typeof k.about === "string" && /^[012]+$/.test(k.mine) && Array.isArray(k.strøket) ? k : null; } catch { return null; }
}
function keep(level: number, k: Kept | null): void {
  try { if (k) localStorage.setItem(KEPT_KEY + level, JSON.stringify(k)); else localStorage.removeItem(KEPT_KEY + level); } catch { /* this visit only */ }
}
/** What her last stories at a level were about, the newest first: the next one is about something else, as long as there is something else. */
const HATT_KEY = "veggen.spill.eier.hatt.";
const hatt = (level: number): string[] => { try { const x: unknown = JSON.parse(localStorage.getItem(HATT_KEY + level) ?? "[]"); return Array.isArray(x) ? x.filter((s) => typeof s === "string") : []; } catch { return []; } };
/** So many are remembered: half of what there is to draw from. */
const HUSK: Record<number, number> = Object.fromEntries(LEVELS.map((l) => [l, Math.floor(TRINN[l].reduce((n, t) => n + t.tema.length, 0) / (l === 1 ? 4 : 2))]));
function husk(level: number, om: string): void {
  try { localStorage.setItem(HATT_KEY + level, JSON.stringify([om, ...hatt(level).filter((s) => s !== om)].slice(0, HUSK[level]))); } catch { /* this visit only */ }
}
/** The levels where she has been told that a ja fills its lines. */
const told = new Set<number>();

const spørsmål = (b: Brett): Question => ({ kind: "board", prompt: b.start, about: `${b.start} ${b.tekst.join(" ")}`, answer: b.row.join(""), data: b });
export const eier: Game = {
  id: "eier", subject: "norsk", name: "Hvem eier hva?", about: "Les ledetrådene, og finn ut hvem som har hva",
  levels: LEVELS, size: (level) => TRINN[level].length, steps: true, group: "nøtter", once: true, thing: "en historie",
  make: (level, r) => spørsmål(lag(level, 0, r)),
  round: (level, r) => runde(level, r).map(spørsmål),
  seed(level, first) {
    let s = kept(level)?.seed ?? first;
    if (!kept(level)) { const last = hatt(level); for (let k = 0; k < 60 && emner(level, s).some((om) => last.includes(om)); k++) s = (s + 1) >>> 0; }
    seeds.set(level, s);
    return s;
  },
  board: draw,
};

// ── on the page ─────────────────────────────────────────────────────
const KRYSS = `<svg class="he-x" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`, HAKE = `<svg class="he-ok" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12.5l5 5.5L19.5 6.5"/></svg>`;
/** The three buttons under the sentences: what each of them puts in the square she is in. */
const MERKE: Record<string, number> = { n: NEI, j: JA, t: TOM };
const TEGN = ["", KRYSS, HAKE, KRYSS], ORD = ["tom", "nei", "ja", "nei av seg selv"];

function draw(el: HTMLElement, q: Question & { kind: "board" }, h: BoardHost): Board {
  const b = q.data as Brett, f = b.form, { n, g } = f, w = wide(f), hist = historie(b), clues = b.clues.map((u) => sier(f, u)), riktig = fasit(f, b.row), rutene = n * w;
  const row = (x: number) => Math.floor(x / w), col = (x: number) => x % w, radNavn = (r: number) => (hist.rad ? `${hist.rad.sted} ${r + 1}` : b.navn[r]);
  /** Where a column of the table stands in the grid: the names first, and a little air between the kinds. */
  const kol = (c: number) => 2 + c + groupOf(f, c);

  const hode = `${Array.from({ length: g }, (_, k) => `<b class="he-gruppe" style="grid-column:${kol(k * n)} / span ${n}" data-he-gruppe="${k}">${esc(gruppe(f, hist, k))}</b>`).join("")}${Array.from({ length: w }, (_, c) => { const k = kolonne(f, hist, c); return `<span class="he-hode" style="grid-column:${kol(c)}" data-he-kol="${c}"><i>${"venn" in k ? portrett(k.venn) : bilde(k.slag.id, k.ting.id)}</i><small>${esc(kolonneOrd(f, hist, c))}</small></span>`; }).join("")}`;
  /** A place in the line is shown as the line it is in, with its own spot filled: down the table is along the street. */
  const navn = (r: number) => `<span class="he-navn" style="grid-row:${r + 3}" data-he-rad="${r}">${hist.rad ? `<i class="he-rekke">${b.navn.map((_, k) => `<u${k === r ? ' class="on"' : ""}></u>`).join("")}</i>` : `<i>${portrett(b.navn[r])}</i>`}<b>${esc(radNavn(r))}</b></span>`;
  const tavle = (inside: (x: number) => string) => `<div class="he-tavle" role="group" aria-label="Tabellen">${hode}${b.navn.map((_, r) => navn(r)).join("")}${Array.from({ length: rutene }, (_, x) => inside(x)).join("")}</div>`;
  const plassert = (x: number) => `style="grid-area:${row(x) + 3} / ${kol(col(x))}"`;
  const sted = (x: number) => `${kolonneOrd(f, hist, col(x))}, ${radNavn(row(x))}`;

  /** What the picture knows: only what she has said ja to. */
  const ruter = (ja: (x: number) => boolean): Rute[] => b.navn.map((navn, r) => {
    const at = (k: number) => colsOf(f, k).find((c) => ja(r * w + c)), har: Rute["har"] = {};
    b.slag.forEach((s, k) => { const c = at(f.rad ? k + 1 : k); if (c !== undefined) har[s] = b.ting[k][c % n]; });
    const hvem = f.rad ? at(0) : null;
    return { venn: hvem === null ? navn : hvem === undefined ? null : b.navn[hvem], har };
  });
  /**
   * The picture in layers: what is behind, the evening that comes at the end, and the friends. Each is a drawing of its own,
   * so only its own part is painted again. A wide picture is cut a little at the top, never at the sides (eier.css).
   */
  const bildet = (r: Rute[], slutt = false) => {
    const s = scene(b.rad, b.slag, r), top = n > 4 && !slutt ? 30 : 0, lag = (inside: string, cls = "") => `<svg class="he-scene${cls}" viewBox="0 ${top} ${s.w} ${s.h - top}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${inside}</svg>`;
    return lag(s.bak) + (slutt ? lag(s.slutt, " he-slutt") : "") + lag(s.plasser.map((p, i) => `<g transform="translate(${i * 200} 0)"><g class="he-plass" style="--i:${i}">${p}</g></g>`).join(""))
      + (f.rad && !slutt ? `<span class="he-lr" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20 12H5M11 5.5L4.5 12L11 18.5"/></svg>${hist.rad!.vei.pil[0]}</span><span class="he-lr he-lr--h" aria-hidden="true">${hist.rad!.vei.pil[1]}<svg viewBox="0 0 24 24"><path d="M4 12H19M13 5.5L19.5 12L13 18.5"/></svg></span>` : "");
  };
  const skall = (venstre: string, side: string, extra = "") => `<div class="he${extra}" data-n="${n}" data-g="${g}"${f.rad ? " data-rad" : ""}><div class="he-v">${venstre}</div><div class="he-side">${side}</div></div>`;
  if (h.answered) { ferdig(); return { key: () => false }; }
  husk(b.level, emne(b));

  // ── what she does ─────────────────────────────────────────────────
  let mine = Array<number>(rutene).fill(TOM), strøket = new Set<number>();
  const undo: { mine: number[]; strøket: Set<number>; at: number }[] = [];
  const old = b.level > 1 ? kept(b.level) : null, back = !!old && old.about === q.about && old.mine.length === rutene;
  // Taken out of its place, and put back with her next mark: a board she opens and leaves untouched is let go.
  if (old) keep(b.level, null);
  if (back) { mine = Array.from(old!.mine, Number); strøket = new Set(old!.strøket.filter((i) => i < clues.length)); }

  let at = 0, vis = synlig(f, mine), help: null | { step: Steg | null; feil: number; clue: number; why: boolean } = null, asking = false, over = false;
  let said: { text: string; sign?: "!" | "?" } | null = back ? { text: "Her er historien du holdt på med." } : null;
  /** A square with a nei that came by itself, tapped once: the next tap there moves the ja. */
  let flytt = -1, last = -1, timer = 0;

  el.innerHTML = skall(
    `${tavle((x) => `<button class="he-rute" type="button" data-sp-nav data-he-rute="${x}" ${plassert(x)} tabindex="-1"></button>`)}<div class="he-bilde"></div>`,
    `<ol class="he-setninger">${b.tekst.map((s, i) => `<li><button class="he-setning" type="button" data-sp-nav data-he-setning="${i}"><i class="he-tall" aria-hidden="true">${i + 1}</i><span>${esc(s)}</span></button></li>`).join("")}</ol>
     <div class="he-tegnene" role="group" aria-label="Merk ruta du er i"><button type="button" data-sp-nav data-he-do="n"><i>${KRYSS}</i>nei <kbd>N</kbd></button><button type="button" data-sp-nav data-he-do="j"><i class="is-ja">${HAKE}</i>ja <kbd>J</kbd></button><button type="button" data-sp-nav data-he-do="t"><i></i>tom <kbd>⌫</kbd></button></div>
     <p class="he-si" aria-live="polite"><i class="he-tegn" aria-hidden="true"></i><span></span></p>
     <div class="he-hjelp"></div>`);
  const cells = Array.from({ length: rutene }, (_, x) => el.querySelector<HTMLButtonElement>(`[data-he-rute="${x}"]`)!), lines = Array.from(el.querySelectorAll<HTMLButtonElement>("[data-he-setning]"));
  const say = el.querySelector<HTMLElement>(".he-si")!, helpBox = el.querySelector<HTMLElement>(".he-hjelp")!, picture = el.querySelector<HTMLElement>(".he-bilde")!, heads = Array.from(el.querySelectorAll<HTMLElement>("[data-he-kol]")), names = Array.from(el.querySelectorAll<HTMLElement>("[data-he-rad]"));
  const shown: string[] = [];
  let places: string[] = [];

  /** Before her first mark: which end is which, how to mark, and what is easily read wrong in these sentences. The biggest boards have room for one of the two last. */
  const nært = hist.rad && b.clues.some((u) => u.k === "foran") ? hist.rad.vei.nært : "", trykk = "Trykk på en rute: én gang er nei, to ganger er ja.";
  const velkommen = [hist.rad && `${radNavn(0)} er ${hist.rad.vei.ende[0]}.`, (n < 5 || !nært) && trykk, nært].filter(Boolean).join(" ");
  function show(): void {
    vis = synlig(f, mine);
    const wrong = brudd(f, vis, clues), step = help?.why ? help.step : null, asked = new Set(help && help.feil >= 0 ? [help.feil] : step?.cells);
    // Where to look, before why: the line itself, when it is the table that says something.
    const look = help && !help.why && help.step && help.step.clue < 0 ? new Set([help.step.cells[0], ...help.step.fordi]) : null;
    const bad = new Set(wrong.linje ? ("kol" in wrong.linje ? cells.map((_, x) => x).filter((x) => col(x) === (wrong.linje as { kol: number }).kol) : colsOf(f, wrong.linje.g).map((c) => (wrong.linje as { rad: number }).rad * w + c)) : []);
    cells.forEach((e, x) => {
      const v = vis[x], html = asked.has(x) && !v ? `<i class="he-spør">?</i>` : `${TEGN[v]}${asked.has(x) ? `<i class="he-tegn">?</i>` : ""}`;
      if (shown[x] !== html) e.innerHTML = shown[x] = html;
      e.className = `he-rute${v === JA ? " is-ja" : v === NEI ? " is-nei" : v ? " is-selv" : ""}${x === last && v ? " is-new" : ""}${asked.has(x) ? " is-asked" : ""}${step?.fordi.includes(x) || flytt >= 0 && linje(f, flytt).includes(x) && v === JA ? " is-because" : ""}${look?.has(x) ? " is-look" : ""}${bad.has(x) ? " is-bad" : ""}`;
      e.setAttribute("aria-label", `${sted(x)}: ${ORD[v]}`);
      e.tabIndex = x === at ? 0 : -1;
    });
    lines.forEach((e, i) => {
      const no = wrong.setninger.includes(i), ask = help?.clue === i;
      e.className = `he-setning${strøket.has(i) ? " is-brukt" : ""}${no ? " is-brutt" : ""}${ask ? " is-asked" : ""}`;
      e.querySelector("i")!.textContent = no ? "!" : ask ? "?" : String(i + 1);
      e.setAttribute("aria-label", `Setning ${i + 1}${strøket.has(i) ? ", strøket ut" : ""}${no ? ", passer ikke" : ""}: ${b.tekst[i]}`);
    });
    paint();
    lyse();
    const left = w - mine.filter((v) => v === JA).length;
    const line = asking ? { text: "Vil du se hele svaret? Da er denne historien ferdig." }
      : said ?? helpLine() ?? (wrong.linje ? { sign: "!" as const, text: linjeFeil(wrong.linje) } : wrong.setninger.length ? { sign: "!" as const, text: brutt(wrong.setninger) }
      : mine.every((v) => !v) ? { text: velkommen } : { text: left === 1 ? "Ett ja igjen." : `${left} ja igjen.` });
    say.querySelector("span")!.textContent = line.text;
    say.querySelector("i")!.textContent = "sign" in line && line.sign ? line.sign : "";
    const more = help && !help.why && help.step ? (help.step.clue >= 0 ? "Hva sier den?" : "Hvorfor?") : "Vis meg hvor";
    const buttons = asking
      ? `<button class="sp-go" type="button" data-sp-nav data-he-do="nei">Nei, jeg prøver mer</button><button class="sp-go sp-go--quiet" type="button" data-sp-nav data-he-do="ja">Ja, vis svaret</button>`
      : `<button class="sp-go" type="button" data-sp-nav data-he-do="hvor">Vis meg hvor <kbd>V</kbd></button><button class="sp-go sp-go--quiet" type="button" data-sp-nav data-he-do="angre">Angre <kbd>Z</kbd></button><button class="he-stille" type="button" data-sp-nav data-he-do="svaret">Vis svaret</button>`;
    if (helpBox.dataset.has !== String(asking)) { helpBox.innerHTML = buttons; helpBox.dataset.has = String(asking); }
    if (!asking) helpBox.querySelector("button")!.firstChild!.textContent = `${more} `;
  }
  /** The friends under the table. Only a place that changed is drawn again, and only what is new in it comes in softly. */
  function paint(): void {
    const now = scene(b.rad, b.slag, ruter((x) => vis[x] === JA)).plasser;
    if (!places.length) { picture.innerHTML = bildet(ruter((x) => vis[x] === JA)); places = now; return; }
    picture.querySelectorAll<SVGGElement>(".he-plass").forEach((p, i) => {
      if (places[i] === now[i]) return;
      const things = () => Array.from(p.querySelectorAll<SVGGElement>("[data-he-har]")), had = new Set(things().map((t) => t.dataset.heHar));
      p.innerHTML = now[i];
      for (const t of things()) if (!had.has(t.dataset.heHar)) t.classList.add("is-new");
    });
    places = now;
  }
  /** The names of the row and the column she is in are lit: in a wide table the eye slips. */
  function lyse(): void {
    heads.forEach((e, c) => e.classList.toggle("is-on", c === col(at)));
    names.forEach((e, r) => e.classList.toggle("is-on", r === row(at)));
  }

  const hvorX = (x: number) => `«${kolonneOrd(f, hist, col(x))}» ${hos(hist, [row(x)])}`;
  function linjeFeil(l: { rad: number; g: number } | { kol: number }): string {
    if ("kol" in l) return `Nå er det nei på «${kolonneOrd(f, hist, l.kol)}» overalt. Ett sted må det være ja.`;
    return `Nå er det bare nei ${hos(hist, [l.rad])}${g > 1 ? ` under «${gruppe(f, hist, l.g)}»` : ""}. Ett av dem må være ja.`;
  }
  /** Kindly: which sentence, and which mark of hers it does not go with. The sentence itself has a «!» and is right there to read. */
  function brutt(which: number[]): string {
    const no = feil(f, mine, riktig, clues, [last]), sure = no && no.rute === last && which.includes(no.setning);
    return sure ? `Les setning ${no.setning + 1} en gang til. Den passer ikke med ${mine[last] === JA ? "ja" : "nei"} på ${hvorX(last)}.` : `Les setning ${which[0] + 1} en gang til. Den passer ikke med det du har satt.`;
  }

  // ── a mark ──
  function step(over: () => void): void {
    undo.push({ mine: [...mine], strøket: new Set(strøket), at });
    over();
    save();
  }
  function save(): void {
    if (b.level > 1) keep(b.level, mine.some(Boolean) || strøket.size ? { seed: seeds.get(b.level)!, about: q.about!, mine: mine.join(""), strøket: [...strøket] } : null);
  }
  function put(x: number, v: number): void {
    at = x;
    help = null;
    said = null;
    const had = linje(f, x).filter((y) => mine[y] === JA);
    if (v === JA && had.length) {
      if (flytt !== x) { flytt = x; said = { text: `Det er ja på ${hvorX(had[0])}, så her er det nei av seg selv. Trykk en gang til, så flytter du ja hit.` }; return show(); }
    } else if (v !== JA && had.length && mine[x] !== JA) {
      flytt = -1;
      said = { text: `Her er det nei av seg selv, for det er ja på ${hvorX(had[0])}. Ta bort det, så går dette også.` };
      return show();
    }
    flytt = -1;
    if (mine[x] === v) return show();
    step(() => { for (const y of had) if (v === JA) mine[y] = TOM; mine[x] = v; last = x; });
    vis = synlig(f, mine);
    const no = brudd(f, vis, clues);
    if (v === JA && !told.has(b.level) && !no.linje && !no.setninger.length && !done()) { told.add(b.level); said = { text: `Ja på ${hvorX(x)}. Da blir resten av raden og kolonnen nei av seg selv.` }; }
    show();
    // The last ja is seen, and the last thing handed over, before the page changes.
    if (done()) { over = true; timer = window.setTimeout(() => { keep(b.level, null); h.answer(q.answer); }, 900); }
  }
  const done = () => mine.every((v, x) => (v === JA) === (riktig[x] === JA));
  /** Empty, nei, ja, empty. */
  const tap = (x: number) => put(x, vis[x] === AV_SEG_SELV ? JA : (mine[x] + 1) % 3);
  function stryk(i: number): void {
    said = null;
    step(() => { if (!strøket.delete(i)) strøket.add(i); });
    show();
  }
  function angre(): void {
    const u = undo.pop();
    help = null; flytt = -1; last = -1;
    said = u ? null : { text: "Det er ingenting å angre." };
    if (u) { ({ mine, strøket, at } = u); save(); }
    show();
  }

  /** First where, then why. A mark that is wrong comes before anything new. */
  function vis_hvor(): void {
    said = null; flytt = -1;
    if (help && !help.why && help.step) { help.why = true; at = help.step.cells[0]; return; }
    const no = feil(f, mine, riktig, clues, [last, at]);
    if (no) { help = { step: null, feil: no.rute, clue: no.setning, why: false }; at = no.rute; return; }
    const s = nextStep(f, enkel(vis), clues)!;
    help = { step: s, feil: -1, clue: s.clue, why: false };
    if (s.clue < 0) at = s.cells[0];
  }
  function helpLine(): { text: string; sign: "?" } | null {
    if (!help) return null;
    if (!help.step) return { sign: "?", text: help.clue >= 0 ? `Setning ${help.clue + 1} og ruta med spørsmålstegnet passer ikke sammen. Prøv noe annet der.` : `Ruta med spørsmålstegnet stemmer ikke. Prøv noe annet der.` };
    return { sign: "?", text: help.why ? hvorfor(f, hist, b, help.step) : hvor(f, hist, help.step, strøket.has(help.step.clue)) };
  }

  /** The first row of buttons under the sentences: the signs, or where there is no room for them, the help. */
  const knapper = () => { const all = Array.from(el.querySelectorAll<HTMLButtonElement>(".he-tegnene button")).filter((e) => e.getClientRects().length); return all.length ? all : Array.from(helpBox.querySelectorAll<HTMLButtonElement>("button")); };
  const light = (e: HTMLElement | null | undefined) => e?.focus({ preventScroll: true });
  function act(what: string): void {
    const on = document.activeElement as HTMLElement | null;
    said = null;
    if (what in MERKE) { put(at, MERKE[what]); light(cells[at]); }
    else if (what === "angre") { angre(); if (on?.dataset.heDo !== "angre") light(cells[at]); }
    else if (what === "hvor") {
      vis_hvor();
      show();
      // With V from the table the light goes to what it shows; on the button it stays, for the next press.
      if (on?.dataset.heDo !== "hvor") light(help && !help.why && help.step && help.step.clue >= 0 ? lines[help.step.clue] : cells[at]);
    }
    else if (what === "svaret") { asking = true; show(); light(helpBox.querySelector("button")); }
    else if (what === "nei") { asking = false; show(); light(cells[at]); }
    else if (what === "ja") { over = true; keep(b.level, null); h.answer(`gitt opp ${mine.join("")}`); }
  }

  // ── finger and trackpad ───────────────────────────────────────────
  el.addEventListener("click", (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>("[data-he-rute],[data-he-setning],[data-he-do]");
    if (!t || over) return;
    if (!t.dataset.heDo) asking = false;
    light(t);
    if (t.dataset.heRute) tap(Number(t.dataset.heRute));
    else if (t.dataset.heSetning) stryk(Number(t.dataset.heSetning));
    else act(t.dataset.heDo!);
  });
  // The arrows came to a square: that is where she is now.
  el.addEventListener("focusin", (e) => {
    const x = (e.target as HTMLElement).dataset.heRute;
    if (x === undefined || Number(x) === at) return;
    cells[at].tabIndex = -1;
    at = Number(x);
    cells[at].tabIndex = 0;
    lyse();
  });
  // A tap on the paper takes the light from everything: it goes back to her square.
  el.addEventListener("focusout", (e) => {
    if (e.relatedTarget) return;
    requestAnimationFrame(() => { if (el.isConnected && !over && document.activeElement === document.body) light(cells[at]); });
  });

  // ── keys ──────────────────────────────────────────────────────────
  function key(e: KeyboardEvent): boolean {
    if (over) return true;
    if (e.altKey || e.metaKey || (e.ctrlKey && e.key.toLowerCase() !== "z")) return false;
    const on = document.activeElement as HTMLElement | null, here = on?.dataset.heRute !== undefined, k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (asking) {
      const [no, yes] = Array.from(helpBox.querySelectorAll<HTMLButtonElement>("button"));
      if (k === "Escape" || k === "Backspace") act("nei");
      else if (k.startsWith("Arrow")) light(on === no ? yes : no);
      else if (k === "Enter" && (on === no || on === yes)) return e.repeat;
      return true;
    }
    if (k === "j" || k === "n") { if (!e.repeat) { put(at, k === "j" ? JA : NEI); light(cells[at]); } return true; }
    if (k === "Backspace" || k === "Delete") { put(at, TOM); light(cells[at]); return true; }
    if (/^[1-9]$/.test(k)) { const i = Number(k) - 1; if (i < clues.length && !e.repeat) stryk(i); return true; }
    if (k === "z") { act("angre"); return true; }
    if (k === "v") { act("hvor"); return true; }
    if (k === "Escape") {
      if (!help && flytt < 0) return false;
      help = null; flytt = -1; said = null;
      show();
      light(cells[at]);
      return true;
    }
    // Held down, Enter would run through nei and ja again and again.
    if (k === "Enter") return e.repeat;
    const to = ({ ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] } as Record<string, [number, number]>)[k];
    if (!to) return false;
    if (here) {
      const r = row(at) + to[0], c = col(at) + to[1];
      if (r < 0 || c < 0) return true;
      // Out of the table to the right: the sentence beside it. Down: the buttons.
      if (c >= w) { light(lines[Math.min(lines.length - 1, Math.round((row(at) / (n - 1)) * (lines.length - 1)))]); return true; }
      if (r >= n) { light(helpBox.querySelector("button")); return true; }
      light(cells[r * w + c]);
      return true;
    }
    const i = lines.indexOf(on as HTMLButtonElement);
    if (i >= 0) {
      if (k === "ArrowLeft") light(cells[at]);
      else if (k === "ArrowUp") light(lines[Math.max(0, i - 1)]);
      else if (k === "ArrowDown") light(lines[i + 1] ?? knapper()[0]);
      return true;
    }
    // Among the buttons the room finds the way; up from the first row of them, to the sentences, and left of it, to her square.
    const rowOf = knapper();
    if (rowOf.includes(on as HTMLButtonElement) && k === "ArrowUp") { light(lines.at(-1)); return true; }
    if (k === "ArrowLeft" && (on === rowOf[0] || on === helpBox.firstElementChild)) { light(cells[at]); return true; }
    return false;
  }

  show();
  light(cells[at]);
  return { key, close() { clearTimeout(timer); } };

  // ── afterwards ────────────────────────────────────────────────────
  function ferdig(): void {
    const { ok, given } = h.answered!, alle = ruter((x) => riktig[x] === JA);
    if (ok) {
      /** Under each of them: the name, and what they have, in words. */
      const under = b.navn.map((navn, r) => {
        const mine = Array.from({ length: g }, (_, k) => kolonne(f, hist, colsOf(f, k).find((c) => b.row[c] === r)!));
        const hvem = mine.flatMap((x) => ("venn" in x ? [x.venn] : []))[0] ?? navn;
        return `<span style="--i:${r}"><b>${esc(hvem)}</b>${mine.map((x) => ("ting" in x ? `<small>${esc(x.slag.under?.(x.ting) ?? x.ting.u)}</small>` : "")).join("")}</span>`;
      }).join("");
      el.innerHTML = `<div class="he is-over is-done" data-n="${n}"${f.rad ? " data-rad" : ""}><figure class="he-foto"><div class="he-bilde">${bildet(alle, true)}</div><figcaption>${under}</figcaption></figure><p class="he-end">Nå er alt på plass.</p></div>`;
      return;
    }
    const hers = Array.from(given.replace(/\D/g, ""), Number), found = riktig.filter((v, x) => v === JA && hers[x] === JA).length, miss = hers.filter((v, x) => v === JA && riktig[x] !== JA).length;
    const inside = (x: number) => {
      const ja = riktig[x] === JA, mine = hers[x] === JA;
      return `<span class="he-rute${ja ? (mine ? " is-ja" : " is-svar") : mine ? " is-feil" : ""}" role="img" aria-label="${esc(sted(x))}: ${ja ? (mine ? "ja, som du fant" : "ja") : mine ? "nei, du hadde ja" : "nei"}" ${plassert(x)}>${ja || mine ? HAKE : ""}</span>`;
    };
    el.innerHTML = skall(`${tavle(inside)}<div class="he-bilde">${bildet(alle)}</div>`,
      `<ol class="he-setninger">${b.tekst.map((s, i) => `<li><span class="he-setning"><i class="he-tall" aria-hidden="true">${i + 1}</i><span>${esc(s)}</span></span></li>`).join("")}</ol>
       <div class="he-svar"><p class="he-end">Her er hele svaret.</p>${found ? `<p class="he-key"><span class="he-rute is-ja">${HAKE}</span><span>${found === 1 ? "Denne fant du selv." : `Disse ${found} fant du selv.`}</span></p>` : ""}${miss ? `<p class="he-key"><span class="he-rute is-feil">${HAKE}</span><span>${miss === 1 ? "Denne var feil." : `Disse ${miss} var feil.`}</span></p>` : ""}</div>`, " is-over");
  }
}
