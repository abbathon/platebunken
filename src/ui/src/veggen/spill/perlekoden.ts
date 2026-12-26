/**
 * Perlekoden (note 29 §3.1): she writes a small program, and the page lays beads by it. A making room
 * (engine.ts, Game.room): nothing to answer, no stars, nothing that is wrong, and no sound.
 *
 * Four pages: the front (three cards, and her shelf), the desk (the program on its paper beside the
 * board), «Perle den» (one row at a time, for hands that are busy with real beads) and «Fargene mine»
 * (her box of beads, where she ticks the colours she has: only those are offered, but a pattern with
 * another one opens and runs as before). Here is the page alone; what the words mean is perlespraak.ts, the editor's moves programliste.ts, the cards
 * and the line that helps her on perlekort.ts, the beads perlebilde.ts, and where work is kept perlehylle.ts.
 *
 * Keys on the desk: ↑ ↓ line · ← → its number and colour, then the tools and Kjør · digits set the number ·
 * Enter on a line goes to the words, on a number or a colour to the strip · Tab and Shift+Tab into and
 * out of a repeat · Shift+↑ ↓ moves the line · T a repeat takes the line above in · Delete or X removes ·
 * Z undoes · K runs, and again shows it all · S one step · G lays row 1 as she thinks it will be (perlegjett.ts) · B keeps it on the shelf · P Perle den ·
 * N name · C copy · F her colours · Esc one step back. Everything is a button too, and nothing needs a drag.
 */
import { roomScale, type Board, type Game, type RoomHost } from "./engine.ts";
import { COLOURS, MAX_LINES, MIN_COLOURS, NAME_MAX, patternName, PERLEORD, SIZE, START_COLOURS, type Line, type Word } from "../../../../store/perleprogram.ts";
import { boardAt, colourList, colourWord, beads, countColours, emptyBoard, groupWords, lineWords, rowsToLay, rowWords, run, runLine, times, timing, type Cells, type Run, type Step } from "./perlespraak.ts";
import { editor, endOf, same, start, typed, type Ed } from "./programliste.ts";
import { CARDS, FAULTS, faultOf, hint, inColours, isMended, meantCells, type Card, type Glow } from "./perlekort.ts";
import { gjettFarger, gjettLinje, gjettOrd, legg as leggGjett, type Gjett } from "./perlegjett.ts";
import { beadUrl, paintBoard, paintHeap, Plate } from "./perlebilde.ts";
import { bringBack, keep, keepColours, readDesk, readShelf, saveDesk, takeAway, type Pattern, type Shelf } from "./perlehylle.ts";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const svg = (d: string, more = "") => `<svg viewBox="0 0 24 24" aria-hidden="true"${more}>${d}</svg>`;
const line = (d: string) => svg(`<path d="${d}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`);
const I = {
  play: svg(`<path d="M8 5.2v13.6a1.1 1.1 0 0 0 1.7.9l10.4-6.8a1.1 1.1 0 0 0 0-1.8L9.7 4.3A1.1 1.1 0 0 0 8 5.2Z" fill="currentColor"/>`),
  all: svg(`<path d="M4 5.6v12.8c0 .8.9 1.3 1.6.8l8.9-6.4a1 1 0 0 0 0-1.6L5.6 4.800C4.9 4.3 4 4.8 4 5.600ZM17 4.500h2.600v15H17Z" fill="currentColor"/>`),
  step: svg(`<path d="M5 6v12l8-6Z" fill="currentColor"/><path d="M17 6v12" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>`),
  undo: line("M9 6 4.5 10.5 9 15M5 10.500h9a5 5 0 0 1 0 10h-3"),
  up: line("M12 19V5.500M6 11l6-6 6 6"),
  down: line("M12 5v13.500M6 13l6 6 6-6"),
  out: line("M20 12H8.500M13 6.5 7.5 12l5.5 5.500M4 5v14"),
  in: line("M4 12h11.500M11 6.500l5.5 5.5-5.5 5.500M20 5v14"),
  take: line("M5 20V9a4 4 0 0 1 4-4h10M5 20h14M15 1.5 19 5l-4 3.500M11 12.500h8"),
  bin: line("M6 6l12 12M18 6 6 18"),
  shelf: line("M3 19.500h18M6 16V6.500h5V16M14 16l3.5-9 4 1.600L18.5 16"),
  done: line("M4.5 12.500l5 5 10-11"),
  pen: line("M4 20l1-4.500L16 4.500l3.5 3.500L8.5 19 4 20Z"),
  box: line("M3.500 8h17v10.500a1.500 1.500 0 0 1-1.500 1.500H5a1.500 1.500 0 0 1-1.500-1.500ZM12 8v12M3.500 14h17M5.500 4.500h13L20.500 8h-17Z"),
  // The words' own pictures.
  rad: line("M20 5v6a3 3 0 0 1-3 3H5M9.5 9.5 5 14l4.5 4.5"),
  gjenta: line("M4 12a8 8 0 0 1 13.7-5.600L20 8.500M20 3.500v5h-5M20 12a8 8 0 0 1-13.7 5.600L4 15.500M4 20.500v-5h5"),
};
const bead = (c: string, more = "") => `<i class="pk-bead" style="--b:var(--pk-${c})${more}"></i>`;
const mirror = `<span class="pk-mirror">${bead("rosa")}${bead("hvit")}<u></u>${bead("hvit")}${bead("rosa")}</span>`;
/** A long word may be parted where it is put together: lyse-grønn. */
const soft = (s: string) => s.replace(/lyse(?=\p{L})/gu, "lyse&shy;");
/** How each word looks on the shelf. */
const WORD: Record<string, { name: string; pic: string }> = {
  legg: { name: "legg", pic: `<span class="pk-three">${bead("rosa")}${bead("gul")}${bead("bla")}</span>` },
  rad: { name: "ny rad", pic: I.rad },
  speil: { name: "speil raden", pic: mirror },
  gjenta: { name: "gjenta", pic: I.gjenta },
};
const TOOLS = [
  { id: "up", name: "Opp", pic: I.up, why: "Flytt linja opp" },
  { id: "down", name: "Ned", pic: I.down, why: "Flytt linja ned" },
  { id: "into", name: "Inn", pic: I.in, why: "Inn i gjenta" },
  { id: "out", name: "Ut", pic: I.out, why: "Ut av gjenta" },
  { id: "take", name: "Ta med", pic: I.take, why: "Ta med linja over inn i gjenta" },
  { id: "remove", name: "Ta bort", pic: I.bin, why: "Ta bort linja" },
] as const;
type Move = (typeof TOOLS)[number]["id"];

/**
 * The room is drawn on a stage this wide, and the whole stage grows and shrinks with the screen. This
 * high at least, which is her screen with the strip of what plays under it; without the strip the
 * board is that much larger.
 */
const W = 1707, H = 896, H_MAX = 980;
/** Her shelf as it was last seen, so the front has it at once the next time she comes in. */
let known: Shelf | null = null;

function room(el: HTMLElement, _h: RoomHost): Board {
  const desk = readDesk();
  let view: "front" | "desk" | "perle" | "farger" = "front";
  /** The colours she has, and what follows from them: the words as they are offered, and the cards. */
  let have: readonly string[], words: readonly Word[], E: ReturnType<typeof editor>, cards: readonly Card[];
  function use(colours: readonly string[]): void {
    have = colours;
    words = PERLEORD.map((w) => (w.c ? { ...w, c: have } : w));
    E = editor(words);
    cards = [...CARDS, ...FAULTS.slice(1).map((f) => ({ id: f.id, name: CARDS[1].name, about: "", lines: f.lines }))].map((c) => ({ ...c, lines: inColours(c.lines, have) }));
  }
  use(desk.colours ?? START_COLOURS);
  let shelf = known;
  /** Where the work belongs: a card's id, or "p3" for a pattern on the shelf. */
  let from = "", ed: Ed = start([]);
  /** The strip that is open under the program, and whether she writes a name. */
  let strip: "n" | "c" | null = null, naming = false, sending = false;
  let digits: { digit: number; at: number; tag: string } | null = null;
  /** The one she took away last, while it can come back. */
  let gone: Pattern | null = null;
  let over = false;
  /** She has pressed something: the light is hers from then on. */
  let moved = false;

  const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s);
  const kept = (key: string) => shelf?.items.find((p) => `p${p.id}` === key) ?? null;
  const base = (key: string): readonly Line[] => cards.find((c) => c.id === key)?.lines ?? kept(key)?.lines ?? [];
  const nameOf = (key: string) => cards.find((c) => c.id === key)?.name ?? kept(key)?.name ?? "";
  const programOf = (key: string): readonly Line[] => desk.drafts[key] ?? base(key);
  /** The card on the front a piece of work lies behind: «Noe er galt» has four programs. */
  const cardOf = (key: string) => (faultOf(key) ? "galt" : key);
  const mended = (key: string) => { const f = faultOf(key); return !!f && isMended(f, programOf(key)); };

  // ── the stage ─────────────────────────────────────────────────────
  let zoom = 1;
  function fit(): void {
    const s = roomScale(innerWidth, innerHeight), w = innerWidth / s, h = (el.closest(".sp") ?? document.body).getBoundingClientRect().height / s, stage = $(".pk");
    zoom = Math.min(w / W, h / H);
    if (!stage) return;
    const high = Math.min(H_MAX, Math.max(H, Math.floor(h / zoom)));
    stage.style.zoom = zoom.toFixed(4);
    // The way back at the top left keeps its size on a small screen: the head makes room for it.
    const head = Math.max(80, Math.ceil(98 / (zoom * s)) - 32);
    stage.style.setProperty("--h", `${high}px`); stage.style.setProperty("--head", `${head}px`);
    zoom *= s * devicePixelRatio;
    plate?.fit((high - head - AROUND - (gjett ? GJETT : 0)) * zoom, RIM * zoom);
    el.querySelectorAll<HTMLCanvasElement>("canvas[data-pk-small]").forEach(small);
    el.querySelectorAll<HTMLElement>("[data-pk-have]").forEach(heap);
  }
  /** What stands over and under the board on the desk besides the head, and the board's own rim (perlekoden.css, --board and .pk-plate). */
  const AROUND = 196, RIM = 20, GJETT = 70;
  /** Row 1 as she thinks it will be, while she lays it (`lages`) and after the run; it belongs to the program as it is, and goes when that changes. */
  let gjett: { rad: Gjett; lages: boolean } | null = null;
  let plate: Plate | null = null;
  /** The small drawings: a card's, a pattern's, the chessboard it was meant to be. */
  function small(c: HTMLCanvasElement): void {
    const key = c.dataset.pkSmall!, px = Number(c.dataset.px) * zoom, rim = px * 0.03;
    if (key === "chess") paintBoard(c, goal, px, rim);
    else if (key === "row") { const at = perle.row; paintBoard(c, perle.cells, px, rim, (r) => (r === at || at >= perle.rows.length ? 1 : r < at ? 0.8 : 0.22)); }
    else paintBoard(c, run(key.startsWith("shelf:") ? base(key.slice(6)) : programOf(key)).cells, px, rim);
  }
  const smallOf = (key: string, px: number, label: string) => `<canvas class="pk-small" data-pk-small="${key}" data-px="${px}" style="width:${px}px;height:${px}px" role="img" aria-label="${esc(label)}"></canvas>`;

  function draw(html: string): void {
    el.innerHTML = `<div class="pk" data-view="${view}">${html}</div>`;
  }

  // ── the front ─────────────────────────────────────────────────────
  function front(light?: string): void {
    view = "front"; plate = null; gjett = null;
    use(desk.colours ?? START_COLOURS);
    draw(`<header class="pk-head"><div class="pk-title"><h2 class="pk-h">Perlekoden</h2><p class="pk-hint">Skriv et program, og se perlene legge seg.</p></div>
        <div class="pk-acts"><button class="pk-btn" type="button" data-pk-act="colours">${I.box}Fargene mine <kbd>F</kbd></button></div></header>
      <div class="pk-cards">${cards.slice(0, CARDS.length).map((c) => `<button class="pk-card" type="button" data-pk-open="${c.id}">
        <span class="pk-mini">${smallOf(c.id, 240, c.name)}</span>
        <span class="pk-card__txt"><b>${esc(c.name)}</b><small>${esc(Object.keys(desk.drafts).some((k) => cardOf(k) === c.id) ? "Fortsett der du slapp." : c.about)}</small></span></button>`).join("")}</div>
      <section class="pk-hylle"><h3>Hylla mi</h3><p class="pk-says" data-pk-says role="status"></p><div data-pk-shelf></div></section>`);
    drawShelf();
    fit();
    ($(`[data-pk-open="${cardOf(light ?? desk.last)}"]`) ?? $("[data-pk-open]"))?.focus();
  }
  function drawShelf(): void {
    const host = $("[data-pk-shelf]");
    if (!host) return;
    host.innerHTML = `${gone ? `<p class="pk-gone" role="status">«${esc(gone.name)}» er tatt av hylla. <button class="pk-btn" type="button" data-pk-act="back">${I.undo}Angre <kbd>Z</kbd></button></p>` : ""}
      ${shelf?.items.length ? `<div class="pk-tiles">${shelf.items.map((p) => `<button class="pk-tile" type="button" data-pk-open="p${p.id}">
        <span class="pk-mini">${smallOf(`shelf:p${p.id}`, 146, "")}</span><b>${esc(p.name)}</b></button>`).join("")}</div>`
      : `<p class="pk-empty">${shelf ? "Når du trykker på Behold, kommer mønsteret ditt hit." : over ? "Hylla svarer ikke nå. Det du lager, er trygt her så lenge." : ""}</p>`}`;
    host.querySelectorAll<HTMLCanvasElement>("canvas[data-pk-small]").forEach(small);
  }
  function took(s: Shelf | null): void { if (s) known = shelf = s; }
  void readShelf().then((a) => {
    if (closed) return;
    took(a.shelf); over = !a.shelf;
    // Her colours: what she chose here goes to the server if it never heard of it, else the server knows best.
    if (desk.owed) void tell();
    else if (shelf?.colours && String(shelf.colours) !== String(desk.colours)) {
      desk.colours = shelf.colours; saveDesk(desk);
      // At the desk the program she writes now is left alone; they are hers from the next time she is at the front.
      if (view === "front" || view === "farger") use(shelf.colours);
      if (view === "farger") box(); else if (view === "front") el.querySelectorAll<HTMLCanvasElement>("canvas[data-pk-small]").forEach(small);
    }
    // Work on a pattern that is no longer there has nowhere to belong.
    if (shelf) { for (const k of Object.keys(desk.drafts)) if (/^p\d/.test(k) && !kept(k) && k !== from) delete desk.drafts[k]; saveDesk(desk); }
    if (view !== "front") return;
    const on = (document.activeElement as HTMLElement | null)?.dataset.pkOpen;
    drawShelf();
    $(`[data-pk-open="${!moved && kept(desk.last) ? desk.last : on ?? ""}"]`)?.focus();
  });

  // ── her colours ───────────────────────────────────────────────────
  /** Where she came from, and goes back to: the colours of a line, too. */
  let cameFrom: "front" | "desk" | "strip" = "front";
  const heap = (b: HTMLElement) => { const c = b.dataset.pkHave!; paintHeap(b.querySelector("canvas")!, c, zoom, have.includes(c)); };
  const howMany = () => (have.length === COLOURS.length ? `Du har alle de ${COLOURS.length} fargene.` : `Du har ${have.length} farger.`);
  function box(): void {
    const on = (document.activeElement as HTMLElement | null)?.dataset.pkHave;
    if (view !== "farger") { cameFrom = view === "front" ? "front" : strip === "c" ? "strip" : "desk"; stop(); strip = null; }
    view = "farger"; plate = null; gjett = null;
    draw(`<header class="pk-head"><div class="pk-title"><h2 class="pk-h">Fargene mine</h2><p class="pk-hint">Trykk på fargene du har. Når du skriver et program, kan du velge mellom dem.</p></div>
        <div class="pk-acts"><button class="pk-btn pk-btn--keep" type="button" data-pk-act="ready">${I.done}Ferdig</button></div></header>
      <div class="pk-box" role="group" aria-label="Fargene mine">${COLOURS.map((c) => `<button class="pk-have" type="button" data-pk-have="${c}" aria-pressed="${have.includes(c)}"><canvas aria-hidden="true"></canvas><span><i>${I.done}</i>${colourWord(c, 1)}</span></button>`).join("")}</div>
      <p class="pk-says" data-pk-says role="status">${howMany()}</p>`);
    fit();
    ($(`[data-pk-have="${on}"]`) ?? $("[data-pk-have]"))?.focus();
  }
  function toggle(c: string): void {
    const next = COLOURS.filter((x) => (x === c) !== have.includes(x)), b = $(`[data-pk-have="${c}"]`)!;
    if (next.length < MIN_COLOURS) { say("Du trenger minst to farger til et mønster."); return; }
    use(next);
    desk.colours = [...next]; desk.owed = true; saveDesk(desk);
    b.setAttribute("aria-pressed", String(have.includes(c)));
    heap(b);
    say(howMany());
    void tell();
  }
  let telling = false;
  /** The server hears of her colours: one question at a time, and the last choice is the one that counts. */
  async function tell(): Promise<void> {
    if (telling) return;
    telling = true;
    let sent: string, a: Awaited<ReturnType<typeof keepColours>>;
    do { sent = String(desk.colours); a = await keepColours(desk.colours ?? []); } while (a.ok && sent !== String(desk.colours));
    telling = false;
    if (a.ok) { desk.owed = false; saveDesk(desk); }
    else if (!closed && view === "farger") say("Hylla svarer ikke nå. Fargene du valgte, er trygge her så lenge.");
  }
  function ready(): void {
    if (cameFrom === "front") { front(); $("[data-pk-act=colours]")?.focus(); return; }
    toDesk();
    if (cameFrom === "strip" && ed.lines[ed.at]?.c) openStrip("c");
  }

  // ── the desk ──────────────────────────────────────────────────────
  /** What the program in «Noe er galt» was meant to be. */
  let goal: Cells = emptyBoard();
  function open(key: string): void {
    // The card «Noe er galt» opens the first one she has not mended.
    if (key === "galt" && view === "front") key = FAULTS.find((f) => !mended(f.id))?.id ?? key;
    from = key; gone = null; strip = null; naming = false; view = "desk"; gjett = null;
    desk.last = key; saveDesk(desk);
    const lines = programOf(key);
    ed = start(lines, 0);
    // Stripete as it was made: the board is empty, and Kjør has the light. Anything else lies there finished.
    const first = key === "stripete" && !desk.drafts[key], r = run(lines);
    stop();
    shown = first ? null : lines;
    cells = first ? emptyBoard() : r.cells;
    drawDesk();
    if (!first) say(runLine(r), r.fell);
    if (first) $("[data-pk-act=kjor]")?.focus(); else focusLine();
  }

  function drawDesk(): void {
    const fault = faultOf(from);
    if (fault) goal = meantCells(fault, ed.lines, have);
    draw(`<header class="pk-head" data-pk-head></header>
      <section class="pk-paper" aria-label="Programmet"><div class="pk-scroll" data-pk-lines></div><div class="pk-tools" data-pk-tools role="toolbar" aria-label="Linja som lyser"></div></section>
      <div class="pk-dock" data-pk-dock></div>
      <div class="pk-side"><div class="pk-gjett" data-pk-gjett role="status"></div><div class="pk-plate" data-pk-plate><canvas class="pk-still" role="img"></canvas><canvas class="pk-air" aria-hidden="true"></canvas><button class="pk-tror" type="button" data-pk-act="gjett" hidden>Hva tror du rad 1 blir? <kbd>G</kbd></button></div>
        <div class="pk-tray"><ul aria-label="Perler på plata"></ul>${fault ? `<ol class="pk-fire"><li>Hva skulle skje?</li><li>Hva skjedde?</li><li>Hvilken linje?</li><li>Endre én ting.</li></ol><div class="pk-goal"><small>Slik skulle det bli</small>${smallOf("chess", 100, "Slik skulle det bli")}</div>` : ""}</div>
        <p class="pk-says" data-pk-says role="status"></p></div>
      <div class="pk-run"><button class="pk-kjor" type="button" data-pk-act="kjor"></button>
        <button class="pk-btn pk-btn--big" type="button" data-pk-act="steg">${I.step}Steg <kbd>S</kbd></button>
        <button class="pk-btn pk-btn--big" type="button" data-pk-act="undo">${I.undo}Angre <kbd>Z</kbd></button></div>`);
    plate = new Plate($(".pk-still") as HTMLCanvasElement, $(".pk-air") as HTMLCanvasElement, cells);
    fit();
    drawPaper();
    drawAround();
    buttons();
  }

  /** Everything that follows from the program and from what the board shows, but the paper itself. */
  function drawAround(): void { drawHead(); drawDock(); drawTools(); count(); glow(); }

  const helped = () => hint(from, ed.lines, ed.at, fresh(), base("stripete"));
  const changed = () => !same(ed.lines, base(from));
  const fresh = () => shown !== null && same(shown, ed.lines) && !live;
  function drawHead(): void {
    const host = $("[data-pk-head]"), mine = kept(from), on = (document.activeElement as HTMLElement | null)?.dataset;
    if (!host || naming) return;
    const h = helped(), four = faultOf(from) ? `<span class="pk-fires" role="group" aria-label="Fire programmer">${FAULTS.map((f, k) => `<button class="pk-nr" type="button" data-pk-open="${f.id}" aria-pressed="${f.id === from}" aria-label="Program ${k + 1}${mended(f.id) ? ", feilen er funnet" : ""}">${mended(f.id) ? I.done : k + 1}</button>`).join("")}</span>` : "";
    const btn = (act: string, pic: string, text: string, key = "", more = "") => `<button class="pk-btn${more}" type="button" data-pk-act="${act}">${pic}${text}${key ? ` <kbd>${key}</kbd>` : ""}</button>`;
    host.innerHTML = `<div class="pk-title">${mine ? `<h2 class="pk-h"><button class="pk-name" type="button" data-pk-act="name" aria-label="${esc(mine.name)}. Gi det et annet navn"><span>${esc(mine.name)}</span>${I.pen}</button></h2>` : `<h2 class="pk-h">${esc(nameOf(from))}${four}</h2>`}
        <p class="pk-hint" role="status">${esc(h.text)}</p></div>
      <div class="pk-acts">${changed() ? btn("again", "", mine ? "Slik det var" : "Begynn på nytt") : ""}${mine ? btn("copy", "", "Ta kopi", "C") + btn("away", "", "Ta av hylla") : ""}
        ${btn("perle", bead("rosa"), "Perle den", "P")}${mine && !changed() ? btn("keep", I.done, "På hylla", "B", " is-kept") : btn("keep", I.shelf, "Behold", "B", " pk-btn--keep")}</div>`;
    if (on?.pkAct) host.querySelector<HTMLElement>(`[data-pk-act="${on.pkAct}"]`)?.focus();
    else if (on?.pkOpen) host.querySelector<HTMLElement>(`[data-pk-open="${on.pkOpen}"]`)?.focus();
  }

  function part(l: Line, i: number): string {
    const at = `data-pk-line="${i}"`, w = `<button class="pk-word" type="button" ${at} data-part="0" aria-label="${esc(lineWords(l))}">${WORD[l.w].name}</button>`;
    const n = l.n === undefined ? "" : `<button class="pk-num" type="button" ${at} data-part="n" aria-label="Tallet ${l.n}">${l.n}</button>`;
    const c = l.c === undefined ? "" : `<button class="pk-col" type="button" ${at} data-part="c" aria-label="Fargen ${colourWord(l.c, 1)}">${bead(l.c)}${colourWord(l.c, l.n ?? 1)}</button>`;
    return `<div class="pk-line pk-line--${l.w}" data-pk-row="${i}"${l.c ? ` style="--tint:var(--pk-t-${l.c})"` : ""}>${w}${n}${l.w === "gjenta" ? `<span class="pk-times">${times(l.n!)}</span><span class="pk-turn" data-pk-turn="${i}"></span>` : ""}${c}${l.c && l.n! > 1 ? `<span class="pk-thread" aria-hidden="true">${bead(l.c).repeat(l.n!)}</span>` : ""}</div>`;
  }
  const block = (a: number, b: number): string => {
    let h = "";
    for (let i = a; i < b; i = endOf(ed.lines, i)) {
      const l = ed.lines[i], e = endOf(ed.lines, i);
      h += l.w !== "gjenta" ? part(l, i) : `<div class="pk-loop" data-odd="${l.d % 2}">${part(l, i)}<div class="pk-in">${e > i + 1 ? block(i + 1, e) : `<p class="pk-hole">Tom. Trykk på et ord, så kommer det inn her.</p>`}</div></div>`;
    }
    return h;
  };
  /** The lines on the paper, how far down each one is, and where a repeat says which time round it is. */
  let rowEls: HTMLElement[] = [], tops: number[] = [], turnEls: (HTMLElement | null)[] = [];
  function drawPaper(): void {
    const host = $("[data-pk-lines]")!;
    host.toggleAttribute("data-long", ed.lines.length > 8);
    host.innerHTML = `<span class="pk-arrow" aria-hidden="true" hidden>${I.play}</span>${block(0, ed.lines.length)}<button class="pk-end" type="button" data-pk-line="${ed.lines.length}" data-part="0">${ed.lines.length ? "neste linje" : "første linje"}</button>`;
    rowEls = ed.lines.map((_, i) => host.querySelector<HTMLElement>(`[data-pk-row="${i}"]`)!);
    turnEls = ed.lines.map((_, i) => host.querySelector<HTMLElement>(`[data-pk-turn="${i}"]`));
    now = -1; turns = []; tops = [];
    lit();
  }
  function lit(): void {
    rowEls.forEach((r, i) => r.classList.toggle("is-lit", i === ed.at));
    $(".pk-end")?.classList.toggle("is-lit", ed.at === ed.lines.length);
  }

  function drawTools(): void {
    const host = $("[data-pk-tools]"), on = (document.activeElement as HTMLElement | null)?.dataset.pkTool;
    if (!host) return;
    host.innerHTML = TOOLS.map((t) => `<button class="pk-tool" type="button" data-pk-tool="${t.id}" aria-label="${t.why}"${E[t.id](ed) === ed ? " disabled" : ""}>${t.pic}<span>${t.name}</span></button>`).join("");
    if (on) (host.querySelector<HTMLElement>(`[data-pk-tool="${on}"]:not([disabled])`) ?? partEl())?.focus();
  }

  function drawDock(): void {
    const host = $("[data-pk-dock]"), l = ed.lines[ed.at];
    if (!host) return;
    if (strip && l?.[strip] === undefined) strip = null;
    if (gjett?.lages) {
      const some = gjettFarger(ed.lines), full = gjett.rad.length >= SIZE ? " disabled" : "";
      host.dataset.strip = "c"; host.toggleAttribute("data-two", false); host.style.setProperty("--cols", String(some.length + 2));
      host.innerHTML = some.map((c, k) => `<button class="pk-pick pk-pick--c" type="button" data-pk-legg="${c}"${full}>${bead(c)}<span>${soft(colourWord(c, 1))} <kbd>${k + 1}</kbd></span></button>`).join("")
        + `<button class="pk-pick pk-pick--c" type="button" data-pk-legg=""${full}><i class="pk-pin"></i><span>tom <kbd>${some.length + 1}</kbd></span></button><button class="pk-pick pk-pick--c" type="button" data-pk-act="gjettbort"${gjett.rad.length ? "" : " disabled"}>${I.undo}<span>Ta bort <kbd>⌫</kbd></span></button>`;
      return;
    }
    host.dataset.strip = strip ?? "";
    // The colours she has, the line's own one even if she has it no more, and the way to her box.
    const some = strip === "c" ? COLOURS.filter((c) => have.includes(c) || c === l!.c) : [], tiles = some.length + 1, two = tiles > 8;
    host.toggleAttribute("data-two", strip === "c" && two);
    host.style.setProperty("--cols", String(two ? Math.ceil(tiles / 2) : tiles));
    host.innerHTML = strip === "n" ? Array.from({ length: SIZE }, (_, k) => `<button class="pk-pick" type="button" data-pk-num="${k + 1}"${l!.n === k + 1 ? ` aria-pressed="true"` : ""}>${k + 1}</button>`).join("")
      : strip === "c" ? some.map((c) => `<button class="pk-pick pk-pick--c" type="button" data-pk-col="${c}"${l!.c === c ? ` aria-pressed="true"` : ""}>${bead(c)}<span>${soft(colourWord(c, l!.n ?? 1))}</span></button>`).join("") + `<button class="pk-pick pk-pick--c" type="button" data-pk-act="colours">${I.box}<span>Fargene mine</span></button>`
      : words.map((w) => `<button class="pk-add" type="button" data-pk-word="${w.id}"><span class="pk-add__pic">${WORD[w.id].pic}</span><b>${WORD[w.id].name}</b></button>`).join("");
  }

  /** The soft light round what the line over the program speaks of. */
  function glow(): void {
    el.querySelectorAll(".is-glow").forEach((x) => x.classList.remove("is-glow"));
    if (live || strip) return;
    if (gjett?.lages) { if (gjett.rad.length >= SIZE) $("[data-pk-act=kjor]")?.classList.add("is-glow"); return; }
    const g: Glow = helped().glow;
    if (!g) return;
    const s = g.on === "slot" ? `[data-pk-line="${g.line}"][data-part="${g.slot}"]` : g.on === "word" ? `[data-pk-word="${g.id}"]` : g.on === "end" ? ".pk-end" : g.on === "take" ? "[data-pk-tool=take]" : "[data-pk-act=kjor]";
    $(s)?.classList.add("is-glow");
  }

  /** The light on the lit line, or on its number or colour. */
  const partEl = (p: string = "0") => $(`[data-pk-line="${ed.at}"][data-part="${p}"]`) ?? $(`[data-pk-line="${ed.at}"]`);
  function focusLine(p = "0"): void {
    const x = partEl(p);
    x?.focus({ preventScroll: true });
    (x?.closest(".pk-line") ?? x)?.scrollIntoView({ block: "nearest" });
  }
  /** One line under the board, and before it the beads that fell outside. */
  function say(text: string, fell: readonly string[] = []): void { const s = $("[data-pk-says]"); if (s) s.innerHTML = `${fell.length ? `<span class="pk-thread" aria-hidden="true">${fell.map((c) => bead(c)).join("")}</span>` : ""}${esc(text)}`; }

  /** Another line is lit. */
  function light(at: number, p = "0"): void {
    if (at !== ed.at) { ed = { ...ed, at }; strip = null; digits = null; lit(); drawAround(); }
    focusLine(p);
  }
  /** The program is another. False: the move could not be made, and nothing happened. */
  function change(to: Ed, p = "0"): boolean {
    if (to === ed) return false;
    stop();
    ed = to; strip = null; digits = null; guess(null);
    if (changed()) desk.drafts[from] = [...ed.lines]; else delete desk.drafts[from];
    delete desk.rows[from];
    saveDesk(desk);
    say("");
    drawPaper(); drawAround(); stale(); buttons();
    focusLine(p);
    return true;
  }
  const move = (id: Move) => change(E[id](ed));
  function add(id: string): void {
    const next = E.add(ed, id), l = next.lines[next.at];
    if (!change(next, l.n === undefined ? "0" : "n")) say(ed.lines.length >= MAX_LINES ? `Programmet er fullt. Det har plass til ${MAX_LINES} linjer.` : "Det er ikke plass til flere gjenta inni hverandre her.");
  }
  function pick(slot: "n" | "c", v: number | string): void { if (!change(E.set(ed, slot, v), slot)) { strip = null; drawAround(); focusLine(slot); } }
  function openStrip(slot: "n" | "c"): void {
    if (gjett?.lages) return;
    strip = slot;
    drawDock(); glow();
    // Two rows of colours take a little of the paper.
    rowEls[ed.at]?.scrollIntoView({ block: "nearest" });
    $("[data-pk-dock] [aria-pressed=true]")?.focus();
  }
  function digit(d: number): void {
    const w = words.find((x) => x.id === ed.lines[ed.at]?.w);
    if (!w?.n) return;
    const t = performance.now(), v = typed(d, digits, t, w.n);
    if (v === null) return;
    const tag = v > 9 && digits ? digits.tag : `n${t}`;
    if (!change(E.set(ed, "n", v, tag), "n")) focusLine("n");
    digits = { digit: d, at: t, tag };
  }

  // ── «Hva skjer nå?»: row 1 as she thinks it will be ────────────────
  /** Kjør has something new to show, so there is something to guess. */
  const canGuess = () => view === "desk" && !live && !gjett && !fresh() && ed.lines.some((l) => l.w === "legg");
  function guess(g: typeof gjett): void {
    if (!g && !gjett) return;
    const had = !!gjett;
    gjett = g;
    if (view !== "desk") return;
    $(".pk")?.toggleAttribute("data-gjett", !!g);
    // Her row takes a little of the board's height, so the two lie bead over bead.
    if (had !== !!g) fit();
    drawGuess(); drawDock(); buttons(); glow();
  }
  function drawGuess(): void {
    const host = $("[data-pk-gjett]");
    if (!host) return;
    host.innerHTML = gjett ? `<span class="pk-gjett__rad" role="img" aria-label="${gjettOrd(gjett.rad, !gjett.lages)}">${Array.from({ length: SIZE }, (_, i) => { const c = gjett!.rad[i]; return c ? bead(c) : `<i class="pk-pin${gjett!.lages && i === gjett!.rad.length ? " is-next" : ""}"></i>`; }).join("")}</span><b>${gjett.lages ? "Du tror" : "Du trodde"}</b>` : "";
  }
  function startGuess(): void {
    if (gjett?.lages) { guess(null); say(""); focusLine(); return; }
    if (!canGuess()) { say(ed.lines.length ? "Endre noe i programmet først. Så kan du gjette hva som skjer." : "Programmet er tomt. Trykk på et ord først."); return; }
    strip = null;
    guess({ rad: [], lages: true });
    say("Legg perlene slik du tror rad 1 blir. Så trykker du på Kjør.");
    $("[data-pk-legg]")?.focus();
  }
  function lay(c: string | null | undefined): void {
    if (!gjett?.lages) return;
    const was = document.activeElement as HTMLElement | null, on = was?.dataset.pkLegg, taking = c === undefined;
    guess({ rad: taking ? gjett.rad.slice(0, -1) : leggGjett(gjett.rad, c), lages: true });
    if (gjett.rad.length >= SIZE) $("[data-pk-act=kjor]")?.focus();
    else ($(taking ? "[data-pk-act=gjettbort]:not([disabled])" : `[data-pk-legg="${on ?? c ?? ""}"]`) ?? $("[data-pk-legg]"))?.focus();
  }
  /** She runs it: what she has laid stands, and nothing laid is no guess. */
  function guessed(): void { if (gjett?.lages) { guess(gjett.rad.length ? { ...gjett, lages: false } : null); $("[data-pk-act=kjor]")?.focus(); } }

  // ── the run ───────────────────────────────────────────────────────
  /** The beads that lie on the board, and the program they are the whole of (null: a part of one, or none). */
  let cells: Cells = emptyBoard(), shown: readonly Line[] | null = null;
  /** What is on its way: a whole run, or the last step of one that she takes line by line. */
  let live: { r: Run; lines: readonly Line[]; whole: boolean; /** Steps taken, of a run line by line. */ k: number; todo: { t: number; s: Step; bead: number }[]; i: number } | null = null;
  let raf = 0, now = -1, turns: number[] = [];

  const still = matchMedia("(prefers-reduced-motion: reduce)");
  function stop(): void {
    cancelAnimationFrame(raf); raf = 0;
    mark(null);
    if (live) { live = null; plate?.show(cells); }
    buttons();
  }
  /** The line that runs is lit, and the repeats it is in say which time round it is. */
  function mark(s: Step | null): void {
    const at = s ? s.line : -1;
    if (at !== now) {
      rowEls[now]?.classList.remove("is-now"); rowEls[at]?.classList.add("is-now"); now = at;
      const arrow = $(".pk-arrow"), row = rowEls[at];
      if (arrow) { arrow.hidden = !row; if (row) arrow.style.transform = `translateY(${tops[at]}px)`; }
    }
    const on = s?.loops ?? [];
    for (const t of turns) if (!on.some(([l]) => l === t)) turnEls[t]!.textContent = "";
    for (const [l, turn] of on) turnEls[l]!.textContent = `${turn} av ${live!.lines[l].n}`;
    turns = on.map(([l]) => l);
  }
  const inView = (at: number) => { const s = $("[data-pk-lines]"); if (s && s.scrollHeight > s.clientHeight + 4) rowEls[at]?.scrollIntoView({ block: "nearest" }); };
  function count(): void {
    const n = countColours(cells), host = $(".pk-tray ul");
    // The colours of the program, and those that lie there from the one before.
    const some = COLOURS.filter((c) => n[c] || ed.lines.some((l) => l.c === c)), which = some.join(" ");
    if (host && host.dataset.which !== which) {
      host.dataset.which = which; host.toggleAttribute("data-tight", some.length > 8);
      host.innerHTML = some.map((c) => `<li data-pk-count="${c}">${bead(c)}<span><b>0</b><small>${colourWord(c, 0)}</small></span></li>`).join("");
    }
    el.querySelectorAll<HTMLElement>("[data-pk-count]").forEach((li) => {
      const c = li.dataset.pkCount!, k = n[c] ?? 0, b = li.querySelector("b")!;
      if (b.textContent === String(k)) return;
      b.textContent = String(k); li.querySelector("small")!.textContent = colourWord(c, k); li.classList.toggle("is-on", k > 0);
    });
    const all = cells.filter(Boolean).length;
    $(".pk-still")?.setAttribute("aria-label", all ? `Plata har ${beads(all)}` : "Plata er tom");
  }
  /** The board shows another program than the one on the paper: it steps back until she runs it again. */
  function stale(): void { $("[data-pk-plate]")?.classList.toggle("is-old", !live && shown !== null && !same(shown, ed.lines) && cells.some(Boolean)); }
  function buttons(): void {
    const b = $("[data-pk-act=kjor]"), all = !!live?.whole;
    if (b && b.dataset.all !== String(all)) { b.dataset.all = String(all); b.innerHTML = all ? `${I.all}Vis alt <kbd>K</kbd>` : `${I.play}Kjør <kbd>K</kbd>`; }
    const u = $("[data-pk-act=undo]") as HTMLButtonElement | null, t = $(".pk-tror");
    if (u) u.disabled = !ed.past.length;
    if (t) t.hidden = !canGuess();
  }
  function frame(t: number): void {
    if (!live) return;
    let laid = false, last: Step | null = null;
    for (; live.i < live.todo.length && live.todo[live.i].t <= t; live.i++) {
      const { s, bead: b, t: due } = live.todo[live.i];
      if (b < 0) { last = s; continue; }
      cells[s.put[b].at] = s.put[b].c; laid = true;
      plate?.drop(s.put[b].at, s.put[b].c, still.matches ? due - 1000 : due);
    }
    if (last) { mark(last); if (!live.whole) inView(last.line); }
    if (laid) count();
    const flying = plate?.frame(t) ?? false;
    if (live.i < live.todo.length || flying) { raf = requestAnimationFrame(frame); return; }
    raf = 0;
    if (live.whole || live.k >= live.r.steps.length) ended();
  }
  /** The whole program lies on the board. Taken line by line, the last line stays lit. */
  function ended(): void {
    const { r, lines, whole } = live!;
    cancelAnimationFrame(raf); raf = 0;
    if (whole) mark(null);
    live = null; cells = [...r.cells]; shown = lines;
    plate?.show(cells);
    count(); buttons(); stale(); drawHead(); glow();
    say((!r.fell.length && gjett ? gjettLinje(gjett.rad, cells) : runLine(r)) || (whole ? "" : "Det var hele programmet."), r.fell);
  }
  /** The steps from the k-th on, each with its beads, beginning now. */
  function go(steps: readonly Step[], at: readonly number[], gap: number): void {
    const t0 = performance.now();
    live!.todo = steps.flatMap((s, k) => [{ t: t0 + at[k], s, bead: -1 }, ...s.put.map((_, b) => ({ t: t0 + at[k] + b * gap, s, bead: b }))]);
    live!.i = 0;
    buttons(); glow(); stale();
    $("[data-pk-lines]")?.toggleAttribute("data-step", !live!.whole);
    // Measured once, before anything moves.
    if (!tops.length) tops = rowEls.map((r) => r.offsetTop + r.offsetHeight / 2);
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function fromTop(whole: boolean): boolean {
    stop();
    if (strip) { strip = null; drawDock(); }
    if (!ed.lines.length) { say("Programmet er tomt. Trykk på et ord først."); return false; }
    live = { r: run(ed.lines), lines: ed.lines, whole, k: 0, todo: [], i: 0 };
    cells = emptyBoard(); shown = null;
    plate?.show(cells);
    count(); say("");
    return true;
  }
  function kjor(): void {
    if (live?.whole) { ended(); return; }
    guessed();
    if (!fromTop(true)) return;
    const { at, bead: gap } = timing(live!.r);
    go(live!.r.steps, at, gap);
  }
  function steg(): void {
    if (live?.whole) { ended(); return; }
    guessed();
    if (!live && !fromTop(false)) return;
    const { r, k } = live!;
    // The beads of the step before lie down at once.
    cells = boardAt(r, k);
    plate?.show(cells);
    live!.k++;
    go([r.steps[k]], [0], 45);
  }

  // ── the shelf ─────────────────────────────────────────────────────
  const NO: Record<string, string> = { full: "Hylla er full. Ta av et mønster før du legger på et nytt.", name: "Det navnet går ikke. Bruk bokstaver og tall.", away: "Hylla svarer ikke nå. Mønsteret ligger trygt her. Prøv igjen litt senere." };
  /** One thing at a time to the server, and nothing she did while it answered is lost. */
  async function send(what: () => ReturnType<typeof keep>, then: (id: number | null) => void): Promise<void> {
    if (sending) return;
    sending = true;
    const a = await what();
    sending = false;
    if (closed) return;
    took(a.shelf);
    if (a.ok) then(a.id);
    // The shelf has been emptied since (a wall that started anew): then it is a new one.
    else if (a.reason === "unknown" && !kept(from)) behold();
    else say(NO[a.reason] ?? NO.away);
  }
  /** The work now belongs to this pattern on the shelf; the card it came from is as new again. */
  function belongs(id: number): void {
    delete desk.drafts[from]; delete desk.rows[from];
    from = `p${id}`; desk.last = from;
    if (changed()) desk.drafts[from] = [...ed.lines];
    saveDesk(desk);
    drawHead(); glow();
  }
  function behold(): void {
    const mine = kept(from), lines = ed.lines;
    if (!lines.length) { say("Programmet er tomt, så det er ikke noe å beholde ennå."); return; }
    if (mine && !changed()) { say(`«${mine.name}» ligger på hylla di.`); return; }
    void send(() => keep({ ...(mine ? { id: mine.id } : {}), lines }), (id) => {
      if (id === null) return;
      belongs(id);
      say(mine ? `Det nye ligger på hylla di, i «${nameOf(from)}».` : `«${nameOf(from)}» ligger på hylla di. Trykk på navnet hvis du vil gi det et annet.`);
    });
  }
  const copy = () => { if (kept(from)) void send(() => keep({ lines: ed.lines }), (id) => { if (id === null) return; const was = nameOf(from); belongs(id); say(`Dette er en kopi. «${was}» ligger på hylla som før.`); }); };
  function away(): void {
    const p = kept(from);
    if (p) void send(() => takeAway(p.id), () => { stop(); gone = p; front(); $("[data-pk-act=back]")?.focus(); });
  }
  const back = () => { const p = gone; if (p) void send(bringBack, () => { gone = null; drawShelf(); $(`[data-pk-open="p${p.id}"]`)?.focus(); }); };

  function name(): void {
    const p = kept(from), host = $("[data-pk-head]");
    if (!p || !host) return;
    naming = true;
    host.innerHTML = `<form class="pk-naming"><input id="pk-name" maxlength="${NAME_MAX}" value="${esc(p.name)}" aria-label="Navnet på mønsteret" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="pk-btn pk-btn--keep" type="submit">Ferdig <kbd>Enter</kbd></button></form>`;
    const input = $("#pk-name") as HTMLInputElement;
    input.focus(); input.select();
  }
  function named(): void {
    const p = kept(from), v = ($("#pk-name") as HTMLInputElement | null)?.value ?? "";
    if (!p) return;
    if (!patternName(v)) { say(NO.name); return; }
    const over = () => { naming = false; say(""); drawHead(); $("[data-pk-act=name]")?.focus(); };
    if (patternName(v) === p.name) { over(); return; }
    void send(() => keep({ id: p.id, name: v }), over);
  }

  // ── Perle den ─────────────────────────────────────────────────────
  const perle = { cells: emptyBoard(), rows: rowsToLay(emptyBoard()), row: 0 };
  function bead1(): void {
    const c = run(ed.lines).cells, rows = rowsToLay(c);
    if (!rows.length) { say("Programmet legger ingen perler ennå."); return; }
    stop();
    // Back at the desk the whole pattern lies there.
    cells = [...c]; shown = ed.lines; gjett = null;
    Object.assign(perle, { cells: c, rows, row: Math.min(desk.rows[from] ?? 0, rows.length - 1) });
    drawPerle();
  }
  function drawPerle(): void {
    view = "perle"; plate = null;
    const { rows, row } = perle, end = row >= rows.length, lack = Object.keys(countColours(perle.cells)).filter((c) => !have.includes(c));
    // A narrow pattern is drawn larger, and all its rows alike.
    const k = Math.min(1.3, 1560 / Math.max(...rows.map((r) => r.reduce((w, g) => w + g.n * 96 + 14, 0))));
    const group = (g: (typeof rows)[number][number]) => `<div class="pk-group${g.c ? "" : " pk-group--gap"}" style="--n:${g.n}"><div>${Array.from({ length: g.n }, () => (g.c ? bead(g.c) : `<i class="pk-pin"></i>`)).join("")}</div><b>${soft(groupWords(g))}</b></div>`;
    draw(`<header class="pk-head"><div class="pk-title"><h2 class="pk-h">Perle den</h2><p class="pk-hint">${end ? "" : `Legg perlene fra venstre på plata di, én rad om gangen.${lack.length > 3 ? " Du har ikke krysset av for alle fargene i mønsteret." : lack.length ? ` Du har ikke krysset av for ${colourList(lack)}.` : ""}`}</p></div></header>
      <p class="pk-rowno" role="status" aria-label="${esc(end ? "Ferdig" : rowWords(rows[row], row + 1))}">${end ? "Ferdig" : `Rad ${row + 1} <small>av ${rows.length}</small>`}</p>
      <div class="pk-row" style="--k:${k.toFixed(3)}">${end ? `<p>Nå ligger alle perlene på plass. Be en voksen om å stryke dem.</p>` : rows[row].length ? rows[row].map(group).join("") : `<p>Ingen perler på denne raden. Hopp over den.</p>`}</div>
      <div class="pk-steps"><span class="pk-mini">${smallOf("row", 284, "Hele mønsteret")}</span>
        <button class="pk-prev" type="button" data-pk-act="prev"${row ? "" : " disabled"}>${I.up}<span>Raden over</span></button>
        ${end ? `<button class="pk-next" type="button" data-pk-act="desk"><span>Til programmet</span></button>` : `<button class="pk-next" type="button" data-pk-act="next">${I.down}<span>${row + 1 < rows.length ? "Neste rad" : "Ferdig"}</span><kbd>Enter</kbd></button>`}</div>`);
    fit();
    $(".pk-next")?.focus();
  }
  function turn(by: 1 | -1): void {
    const to = perle.row + by;
    if (to < 0 || to > perle.rows.length) return;
    perle.row = to;
    if (to && to < perle.rows.length) desk.rows[from] = to; else delete desk.rows[from];
    saveDesk(desk);
    drawPerle();
  }
  function toDesk(p?: string): void {
    view = "desk";
    drawDesk(); stale();
    if (p) $(`[data-pk-act="${p}"]`)?.focus(); else focusLine();
  }

  // ── what she presses ──────────────────────────────────────────────
  const ACTS: Record<string, () => void> = {
    kjor, steg, gjett: startGuess, gjettbort: () => lay(undefined), keep: behold, copy, away, back, name, perle: bead1, colours: box, ready,
    undo: () => { change(E.undo(ed)); },
    again: () => { change(E.replace(ed, base(from))); },
    next: () => turn(1), prev: () => turn(-1), desk: () => toDesk("perle"),
  };
  el.addEventListener("click", (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>("button, [data-pk-row], [data-pk-plate]");
    moved = true;
    if (naming && !(e.target as HTMLElement).closest("form")) { naming = false; drawHead(); }
    if (!t || (t as HTMLButtonElement).disabled) return;
    const d = t.dataset;
    if (d.pkOpen) open(d.pkOpen);
    else if (d.pkAct) ACTS[d.pkAct]?.();
    else if (d.pkLegg !== undefined) lay(d.pkLegg || null);
    else if (d.pkWord) add(d.pkWord);
    else if (d.pkTool) move(d.pkTool as Move);
    else if (d.pkNum) pick("n", Number(d.pkNum));
    else if (d.pkCol) pick("c", d.pkCol);
    else if (d.pkHave) toggle(d.pkHave);
    else if (d.pkLine) {
      const p = d.part!, again = strip === p && ed.at === Number(d.pkLine);
      light(Number(d.pkLine), p);
      if (p === "0" || again) { if (strip) { strip = null; drawDock(); glow(); } } else openStrip(p as "n" | "c");
    } else if (d.pkRow) light(Number(d.pkRow));
    else if (d.pkPlate !== undefined && live?.whole) ended();
  });
  el.addEventListener("submit", (e) => { e.preventDefault(); named(); });
  // A press beside a button leaves the light where it is.
  el.addEventListener("mousedown", (e) => { if (!(e.target as HTMLElement).closest("button, input")) e.preventDefault(); });
  // And one on a button that cannot be used now takes the light nowhere.
  el.addEventListener("focusout", (e) => {
    if (e.relatedTarget) return;
    setTimeout(() => { if (!closed && document.activeElement === document.body) (view === "desk" ? (naming ? $("#pk-name") : partEl()) : $(view === "perle" ? ".pk-next" : view === "farger" ? "[data-pk-have]" : "[data-pk-open]"))?.focus(); });
  });
  // The arrows move in her name, and not in the room.
  el.addEventListener("keydown", (e) => { if (e.target instanceof HTMLInputElement && e.key.startsWith("Arrow")) e.stopPropagation(); });

  /** The nearest button that way, by where they stand on the screen. */
  function nearest(key: string): void {
    const act = document.activeElement as HTMLElement | null;
    const all = Array.from(el.querySelectorAll<HTMLElement>("button:not([disabled])"));
    if (!act || !all.includes(act)) { (view === "desk" ? partEl() : all[0])?.focus(); return; }
    const a = act.getBoundingClientRect(), v = key === "ArrowUp" || key === "ArrowDown", sign = key === "ArrowDown" || key === "ArrowRight" ? 1 : -1;
    let best: HTMLElement | null = null, least = Infinity;
    for (const x of all) {
      const b = x.getBoundingClientRect();
      if (x === act || !b.width) continue;
      const [a0, a1, b0, b1, c0, c1, d0, d1] = v ? [a.top, a.bottom, b.top, b.bottom, a.left, a.right, b.left, b.right] : [a.left, a.right, b.left, b.right, a.top, a.bottom, b.top, b.bottom];
      const far = sign > 0 ? b0 - a1 : a0 - b1;
      if (far < -6) continue;
      const side = Math.max(0, d0 - c1, c0 - d1), score = Math.max(0, far) + side * 3 + Math.abs(c0 + c1 - d0 - d1) * 0.12;
      if (score < least) { least = score; best = x; }
    }
    if (!best) return;
    // Back among the lines: the lit one, whichever is nearest.
    if (best.dataset.pkLine && act.dataset.pkLine === undefined) { focusLine(); return; }
    best.focus();
  }

  function key(e: KeyboardEvent): boolean {
    const act = document.activeElement as HTMLElement | null, k = e.key;
    moved = true;
    if (naming) {
      if (k !== "Escape") return false;
      naming = false; say(""); drawHead(); $("[data-pk-act=name]")?.focus();
      return true;
    }
    if (k === "Escape") {
      if (view === "perle") { toDesk("perle"); return true; }
      if (view === "farger") { ready(); return true; }
      if (view === "desk") {
        if (gjett?.lages) { startGuess(); return true; }
        if (strip) { const s = strip; strip = null; drawDock(); glow(); focusLine(s); return true; }
        stop(); front(from); return true;
      }
      return false;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    const low = k.length === 1 ? k.toLowerCase() : k;
    if (view === "perle") {
      // A key that is held turns one row, not ten.
      if (e.repeat) return true;
      if (k === "ArrowDown" || k === "ArrowRight") { if (perle.row < perle.rows.length) turn(1); return true; }
      if (k === "ArrowUp" || k === "ArrowLeft" || k === "Backspace") { turn(-1); return true; }
      if (k === "Enter" && !act?.dataset.pkAct) { turn(1); return true; }
      return k === "Tab";
    }
    if (view === "front" || view === "farger") {
      if (view === "front" && low === "z" && gone) { back(); return true; }
      if (view === "front" && low === "f") { box(); return true; }
      if (k.startsWith("Arrow")) { nearest(k); return true; }
      return k === "Tab";
    }
    if (gjett?.lages) {
      const some = gjettFarger(ed.lines), n = Number(k) - 1;
      if (/^[1-9]$/.test(k)) { if (n < some.length) lay(some[n]); else if (n === some.length) lay(null); return true; }
      if (k === "Backspace" || k === "Delete" || low === "z") { lay(undefined); return true; }
      if (k.startsWith("Arrow")) { nearest(k); return true; }
      if (!["k", "s", "g"].includes(low)) return k !== "Enter";
    }
    const letter: Record<string, () => void> = { k: kjor, s: steg, g: startGuess, z: ACTS.undo, b: behold, p: bead1, c: copy, n: name, f: box, t: () => move("take"), x: () => move("remove"), Delete: () => move("remove"), Backspace: () => move("remove") };
    if (letter[low]) { letter[low](); return true; }
    if (/^\d$/.test(k)) { digit(Number(k)); return true; }
    if (k === "Tab") { move(e.shiftKey ? "out" : "into"); return true; }
    const onLine = act?.dataset.pkLine !== undefined;
    if (k === "Enter") {
      if (!onLine || act!.dataset.part !== "0") return false;
      $("[data-pk-dock] button")?.focus();
      return true;
    }
    if (!k.startsWith("Arrow")) return false;
    if (e.shiftKey && (k === "ArrowUp" || k === "ArrowDown")) { move(k === "ArrowUp" ? "up" : "down"); return true; }
    if (onLine) {
      const to = ed.at + (k === "ArrowUp" ? -1 : 1);
      if ((k === "ArrowUp" && to >= 0) || (k === "ArrowDown" && to <= ed.lines.length)) { const p = act!.dataset.part!; light(to, ed.lines[to]?.[p as "n" | "c"] === undefined ? "0" : p); return true; }
      if (k === "ArrowLeft" || k === "ArrowRight") {
        const stops = Array.from(el.querySelectorAll<HTMLElement>(`[data-pk-line="${ed.at}"]`)), n = stops[stops.indexOf(act!) + (k === "ArrowRight" ? 1 : -1)];
        if (n) { n.focus(); return true; }
        if (k === "ArrowLeft") return true;
      }
    }
    // To the program from the words under it and from Kjør beside it: to the line that is lit.
    const d = act?.dataset;
    if ((k === "ArrowUp" && d?.pkWord) || (k === "ArrowLeft" && (d?.pkAct === "kjor" || d?.pkTool))) { focusLine(); return true; }
    nearest(k);
    return true;
  }

  let closed = false;
  // The screen, or the strip of what plays, which comes and goes.
  const size = new ResizeObserver(() => fit());
  size.observe(el.closest(".sp") ?? el);
  for (const c of COLOURS) el.style.setProperty(`--pk-${c}`, beadUrl(c));
  front();
  return {
    key,
    way: () => (view === "front" ? null : gjett?.lages || view === "perle" || (view === "farger" && cameFrom !== "front") ? "Koden" : "Hylla"),
    close: () => { closed = true; stop(); size.disconnect(); },
  };
}

export const perlekoden: Game = {
  id: "perlekoden", subject: "matte", name: "Perlekoden", about: "Skriv et program som legger perler", levels: [1], group: "nøtter",
  make: () => { throw new Error("a making room asks nothing"); },
  room,
};
