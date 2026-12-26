/** Perlekoden without the page: what its words do on the board, what the editor can do, and the line that helps her on. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanColours, cleanProgram, COLOURS, MAX_DEPTH, MAX_LINES, patternName, PERLEORD, START_COLOURS, type Line } from "../../../../store/perleprogram.ts";
import { beads, boardAt, colourList, colourWord, countColours, lineWords, rowsToLay, rowWords, run, runLine, times, timing } from "./perlespraak.ts";
import { editor, endOf, same, start, typed, TYPE_MS, type Ed } from "./programliste.ts";
import { CARDS, CHESS, chessCells, FAULTS, hint, inColours, isChess, isMended, meantCells } from "./perlekort.ts";
import { gjettFarger, gjettLinje, gjettOrd, legg as leggGjett, type Gjett } from "./perlegjett.ts";
import { perlekoden } from "./perlekoden.ts";

const legg = (n: number, c: string, d = 0): Line => ({ w: "legg", d, n, c });
const gjenta = (n: number, d = 0): Line => ({ w: "gjenta", d, n });
const rad = (d = 0): Line => ({ w: "rad", d });
const speil = (d = 0): Line => ({ w: "speil", d });
const LETTER: Record<string, string> = { rosa: "r", hvit: "h", rod: "R", gul: "g", gronn: "G", bla: "b", brun: "B", svart: "s" };
/** Row `r` of what the program lays, a letter for each bead and a dot for a free pin. */
const row = (lines: Line[], r = 0) => run(lines).cells.slice(r * 14, r * 14 + 14).map((c) => (c ? LETTER[c] : ".")).join("");

/* ── the words ── */

test("a colour bends with its number, and so do gang and perle", () => {
  assert.deepEqual([legg(1, "hvit"), legg(6, "hvit"), legg(3, "rosa"), legg(2, "bla"), legg(1, "gronn"), legg(4, "gronn"), legg(2, "rod")].map(lineWords),
    ["legg 1 hvit", "legg 6 hvite", "legg 3 rosa", "legg 2 blå", "legg 1 grønn", "legg 4 grønne", "legg 2 røde"]);
  assert.deepEqual([times(1), times(2), beads(1), beads(2)], ["gang", "ganger", "1 perle", "2 perler"]);
  for (const c of COLOURS) assert.ok(colourWord(c, 1) && colourWord(c, 2) && colourWord(c, 0) === colourWord(c, 2), c);
  assert.deepEqual([colourWord("lysegronn", 1), colourWord("lysegronn", 3), colourWord("oransje", 3), colourWord("turkis", 2)], ["lysegrønn", "lysegrønne", "oransje", "turkise"]);
  assert.deepEqual([colourList(["lilla"]), colourList(["lilla", "gra"]), colourList(["rod", "lilla", "gra"])], ["lilla", "lilla og grå", "rød, lilla og grå"]);
});

/* ── the board ── */

test("the three programs of the note do what it says", () => {
  assert.equal(row([...CARDS[0].lines]), "rhrhrhrhrhrhrh");
  assert.equal(row([...CHESS], 0), "bhbhbhbhbhbhbh");
  assert.equal(row([...CHESS], 1), "hbhbhbhbhbhbhb");
  const tree = [gjenta(2), legg(6, "hvit", 1), legg(1, "brun", 1), speil(1), rad(1)];
  assert.equal(row(tree, 1), "hhhhhhBBhhhhhh");
  assert.deepEqual(countColours(run(tree).cells), { hvit: 24, brun: 4 });
});

test("a full row lets the rest fall outside, and the program goes on with the next row", () => {
  const r = run([legg(10, "rosa"), legg(6, "bla"), rad(), legg(1, "gul")]);
  assert.equal(r.out, 2);
  assert.deepEqual(r.fell, ["bla", "bla"]);
  assert.equal(r.end, "done");
  assert.equal(r.cells[14], "gul", "it never went on to the next row by itself");
  assert.equal(runLine(r), "2 perler fikk ikke plass. En rad har plass til 14.");
  assert.equal(runLine(run([legg(14, "rosa"), legg(1, "bla")])), "1 perle fikk ikke plass. En rad har plass til 14.");
  assert.equal(runLine(run([legg(14, "rosa")])), "");
});

test("the board is full after fourteen rows: `ny rad` after the last is nothing, a bead below it ends the run", () => {
  const rows = [gjenta(14), legg(14, "rosa", 1), rad(1)];
  assert.equal(run(rows).end, "done");
  assert.equal(runLine(run(rows)), "");
  const more = run([...rows, legg(3, "bla"), rad(), legg(1, "gul")]);
  assert.equal(more.end, "full");
  assert.equal(more.steps.at(-1)!.line, 3, "nothing after it can change the board");
  assert.deepEqual(more.cells, run(rows).cells);
  assert.match(runLine(more), /^Plata er full/);
});

test("speil raden: the mirror stands in the middle, and the row is the same from both sides", () => {
  assert.equal(row([legg(3, "rosa"), legg(1, "bla"), speil()]), "rrrb......brrr", "few beads: a gap, not a heap in the middle");
  assert.equal(row([legg(3, "rosa"), speil(), legg(10, "hvit")]), "rrrhhhhhhhhrrr", "the next bead goes on the first free pin");
  assert.equal(run([legg(3, "rosa"), speil(), legg(10, "hvit")]).out, 2);
  assert.equal(row([gjenta(3), legg(1, "rosa", 1), legg(1, "hvit", 1), speil(1)]), "rhrhrh..hrhrhr", "from both ends and inwards");
  assert.equal(row([legg(7, "gul"), speil(), speil()]), "gggggggggggggg", "twice is as once");
  assert.equal(row([speil()]), "..............", "an empty row has nothing to show in it");
  const long = [legg(6, "rosa"), legg(4, "bla"), speil()];
  assert.equal(row(long), "rrrrrrbbrrrrrr", "more than half: the right half is laid anew");
  assert.match(runLine(run(long)), /^Speilet står midt på raden/);
  for (const n of [1, 2, 3, 4, 5, 6, 7, 9, 13, 14]) {
    const s = row([legg(1, "gul"), legg(n, "rosa"), legg(2, "bla"), speil()]);
    assert.equal(s, [...s].reverse().join(""), `${n}`);
  }
});

test("a board with a middle bead shares it with the mirror", () => {
  const cells = run([legg(3, "rosa"), legg(1, "bla"), speil()], 7).cells.slice(0, 7);
  assert.deepEqual(cells, ["rosa", "rosa", "rosa", "bla", "rosa", "rosa", "rosa"]);
});

test("a repeat says which time round it is, inside another too, and never one time too many", () => {
  const r = run([gjenta(2), gjenta(3, 1), legg(1, "rosa", 2), rad(1)]);
  assert.deepEqual(r.steps.filter((s) => s.line === 1).map((s) => s.loops), [[[0, 1], [1, 1]], [[0, 1], [1, 2]], [[0, 1], [1, 3]], [[0, 2], [1, 1]], [[0, 2], [1, 2]], [[0, 2], [1, 3]]]);
  assert.equal(r.steps.filter((s) => s.line === 2).length, 6);
  assert.deepEqual(run([gjenta(7)]).steps.length, 1, "with nothing inside it is one step");
});

test("no program she can write runs for ever, or longer than six seconds on the screen", () => {
  const deep = [gjenta(14), gjenta(14, 1), gjenta(14, 2), gjenta(14, 3), speil(4)];
  assert.ok(cleanProgram(deep));
  const r = run(deep);
  assert.equal(r.end, "long");
  assert.ok(r.steps.length <= 60 * MAX_LINES);
  assert.ok(runLine(r));
  for (const lines of [deep, [...CHESS], [legg(1, "rosa")]]) {
    const { at, whole } = timing(run(lines));
    assert.ok(whole <= 6001 && at.every((t, i) => !i || t >= at[i - 1]), String(whole));
  }
  assert.ok(timing(run([...CHESS])).whole > 5000 && timing(run([...CARDS[0].lines])).whole < 3000);
});

test("line by line ends where the whole run does", () => {
  const r = run([legg(9, "rosa"), legg(2, "bla"), speil(), rad(), legg(3, "gul")]);
  assert.deepEqual(boardAt(r, r.steps.length), r.cells);
  assert.deepEqual(countColours(boardAt(r, 1)), { rosa: 9 });
});

/* ── Perle den ── */

test("the rows are read out with the numbers and the free pins", () => {
  const rows = rowsToLay(run([legg(5, "hvit"), legg(4, "gronn"), legg(5, "hvit"), rad(), legg(3, "rosa"), speil(), rad(), rad(), legg(1, "bla")]).cells);
  assert.deepEqual(rows.map((r, i) => rowWords(r, i + 1)), ["Rad 1: 5 hvite, 4 grønne, 5 hvite", "Rad 2: 3 rosa, hopp over 8, 3 rosa", "Rad 3: ingen perler", "Rad 4: 1 blå"]);
  assert.deepEqual(rowsToLay(run([]).cells), []);
});

/* ── the editor ── */

const E = editor(PERLEORD);
const say = (ed: Ed) => ed.lines.map((l) => `${"  ".repeat(l.d)}${lineWords(l)}`);
/** Every program an editor gives is one the server takes. */
const good = (ed: Ed) => { assert.ok(cleanProgram(ed.lines), JSON.stringify(ed.lines)); return ed; };

test("a chessboard written from nothing, as with a finger", () => {
  let ed = start([]);
  for (const [at, id] of [[-1, "gjenta"], [-1, "legg"], [-1, "legg"]] as const) ed = good(E.add(at < 0 ? ed : { ...ed, at }, id));
  assert.deepEqual(say(ed), ["gjenta 2 ganger", "  legg 1 rosa", "  legg 1 hvit"], "the second is another colour, so there are stripes at once");
  ed = E.set({ ...ed, at: 0 }, "n", 7);
  ed = E.add({ ...ed, at: ed.lines.length }, "rad");
  ed = E.add({ ...ed, at: ed.lines.length }, "gjenta");
  assert.equal(ed.lines[ed.at].w, "gjenta");
  ed = good(E.take(E.take(ed)));
  assert.deepEqual(say(ed), ["gjenta 2 ganger", "  gjenta 7 ganger", "    legg 1 rosa", "    legg 1 hvit", "  ny rad"], "a repeat round all of it with two presses");
  assert.equal(ed.at, 0);
  assert.equal(E.take(ed), ed, "nothing is left over it");
});

test("a line moves, goes in and comes out, and every move can be undone", () => {
  const first = start([gjenta(3), legg(1, "rosa", 1), legg(2, "hvit", 1), rad()], 2);
  assert.deepEqual(say(good(E.up(first))), ["gjenta 3 ganger", "  legg 2 hvite", "  legg 1 rosa", "ny rad"]);
  assert.deepEqual(say(good(E.up(E.up(first)))), ["legg 2 hvite", "gjenta 3 ganger", "  legg 1 rosa", "ny rad"], "the first one inside goes out over the repeat");
  assert.deepEqual(say(good(E.down(first))), ["gjenta 3 ganger", "  legg 1 rosa", "legg 2 hvite", "ny rad"], "the last one inside goes out under it");
  const under = good(E.into({ ...first, at: 3 }));
  assert.deepEqual(say(under), ["gjenta 3 ganger", "  legg 1 rosa", "  legg 2 hvite", "  ny rad"]);
  assert.deepEqual(say(good(E.out({ ...under, at: 1 }))), ["gjenta 3 ganger", "  legg 2 hvite", "  ny rad", "legg 1 rosa"]);
  assert.equal(E.into({ ...first, at: 0 }).lines, first.lines, "there is no repeat over it");
  assert.equal(E.up({ ...first, at: 0 }).lines, first.lines, "the first line has nowhere to go");
  assert.equal(E.down({ ...first, at: 3 }).lines, first.lines);
  let ed = first;
  for (const f of [E.up, E.up, E.down, E.remove]) ed = good(f(ed));
  for (let k = 0; k < 4; k++) ed = E.undo(ed);
  assert.deepEqual(ed, first);
  assert.equal(E.undo(ed), ed);
});

test("a repeat moves with all that is in it, and taken away it leaves its lines", () => {
  const ed = start([rad(), gjenta(3), legg(1, "rosa", 1), gjenta(2, 1), speil(2)], 1);
  assert.equal(endOf(ed.lines, 1), 5);
  assert.deepEqual(say(good(E.up(ed))), ["gjenta 3 ganger", "  legg 1 rosa", "  gjenta 2 ganger", "    speil raden", "ny rad"]);
  assert.deepEqual(say(good(E.remove(ed))), ["ny rad", "legg 1 rosa", "gjenta 2 ganger", "  speil raden"]);
  assert.equal(E.remove(start([rad()], 0)).at, 0);
});

test("a number and a colour keep to what they can be, and two digits are one change", () => {
  const ed = start([legg(1, "rosa")], 0);
  for (const n of [0, 15, 1]) assert.equal(E.set(ed, "n", n), ed, `${n}`);
  assert.equal(E.set(ed, "c", "gull"), ed);
  assert.equal(E.set({ ...ed, lines: [rad()] }, "n", 3).lines.length, 1);
  assert.equal(typed(1, null, 0, [1, 14]), 1);
  assert.equal(typed(4, { digit: 1, at: 0 }, 300, [1, 14]), 14);
  assert.equal(typed(4, { digit: 1, at: 0 }, TYPE_MS + 1, [1, 14]), 4, "too late to be the same number");
  assert.equal(typed(5, { digit: 1, at: 0 }, 300, [1, 14]), 5, "15 is too many, so it is 5");
  assert.equal(typed(0, { digit: 1, at: 0 }, 300, [1, 14]), 10);
  assert.equal(typed(0, null, 0, [1, 14]), null);
  const two = E.set(E.set(start([legg(5, "rosa")], 0), "n", 1, "t"), "n", 14, "t");
  assert.equal(two.lines[0].n, 14);
  assert.equal(E.undo(two).lines[0].n, 5);
});

test("whatever she presses, the program is one the server takes, and it never grows past its limits", () => {
  let seed = 7;
  const next = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
  let ed = start([]), full = 0;
  for (let k = 0; k < 6000; k++) {
    const moves = [() => E.add(ed, PERLEORD[next(4)].id), () => E.add(ed, "legg"), () => E.add(ed, "gjenta"), () => E.up(ed), () => E.down(ed), () => E.into(ed), () => E.out(ed), () => E.take(ed), () => E.set(ed, "n", next(17)), () => (next(4) ? ed : E.remove(ed)), () => (next(6) ? ed : E.undo(ed))];
    ed = { ...ed, at: next(ed.lines.length + 1) };
    ed = good(moves[next(moves.length)]());
    assert.ok(ed.at >= 0 && ed.at <= ed.lines.length);
    if (ed.lines.length === MAX_LINES) full++;
    if (k % 50 === 0) assert.ok(run(ed.lines).steps.length <= 60 * MAX_LINES);
  }
  assert.ok(full > 100, "it was full for a while");
  assert.ok(ed.past.length <= 200);
});

test("the editor offers the words it is given, and knows none of its own", () => {
  const other = editor([{ id: "gå", n: [1, 9] }, { id: "snu" }, { id: "hvis", holds: true }]);
  let ed = other.add(start([]), "hvis");
  ed = other.add(other.add(ed, "gå"), "snu");
  assert.deepEqual(ed.lines, [{ w: "hvis", d: 0 }, { w: "gå", d: 1, n: 1 }, { w: "snu", d: 1 }]);
  assert.equal(other.add(ed, "legg"), ed);
});

/* ── what a program may be ── */

test("a program is built anew from what comes, and nothing else gets in", () => {
  assert.deepEqual(cleanProgram([{ w: "legg", d: 0, n: 3, c: "rosa", html: "<b>" }, { w: "rad", d: 0, n: 5, c: "rosa" }]), [legg(3, "rosa"), rad()]);
  assert.deepEqual(cleanProgram([]), []);
  for (const bad of [null, {}, "x", [null], [{}], [{ w: "slett", d: 0 }], [legg(0, "rosa")], [legg(15, "rosa")], [legg(1.5, "rosa")], [legg(1, "gull")], [{ w: "legg", d: 0, c: "rosa" }],
    [legg(1, "rosa", 1)], [rad(), rad(1)], [gjenta(2), rad(2)], [{ w: "rad", d: -1 }], [{ w: "rad", d: "0" }], Array.from({ length: MAX_LINES + 1 }, () => rad())]) assert.equal(cleanProgram(bad), null, JSON.stringify(bad)?.slice(0, 60));
  assert.ok(cleanProgram([0, 1, 2, 3].map((d) => gjenta(2, d))));
  assert.equal(cleanProgram(Array.from({ length: MAX_DEPTH + 1 }, (_, d) => gjenta(2, d))), null, "deeper than it can hold");
});

test("a name is letters, digits and a little more", () => {
  assert.equal(patternName("  Rød   kjole 2 "), "Rød kjole 2");
  for (const bad of ["", "   ", "<b>", "a\"b", "-", "x".repeat(21), 7, null]) assert.equal(patternName(bad), null, String(bad));
});

/* ── her colours ── */

test("the colours she has: a choice of at least two, in the order of the box, and nothing else gets in", () => {
  assert.deepEqual(cleanColours(["svart", "lilla", "lilla", "gull", 7, "rosa"]), ["rosa", "lilla", "svart"]);
  for (const bad of [null, "rosa", {}, [], ["rosa"], ["rosa", "rosa"], ["rosa", "gull"]]) assert.equal(cleanColours(bad), null, JSON.stringify(bad));
  assert.deepEqual(cleanColours([...COLOURS]), [...COLOURS]);
  assert.deepEqual(cleanColours(START_COLOURS), [...START_COLOURS]);
});

test("the cards work with whatever she has: two colours stay two, and what she has is not changed", () => {
  const two = COLOURS.flatMap((a, i) => COLOURS.slice(i + 1).map((b) => [a, b]));
  for (const have of [...two, START_COLOURS, COLOURS]) for (const card of CARDS) {
    const lines = inColours(card.lines, have), used = new Set(lines.flatMap((l) => l.c ?? []));
    assert.ok([...used].every((c) => have.includes(c)), `${card.id} ${have}`);
    assert.equal(used.size, new Set(card.lines.flatMap((l) => l.c ?? [])).size);
    assert.ok(cleanProgram(lines));
  }
  assert.equal(inColours(CARDS[0].lines, START_COLOURS), CARDS[0].lines);
  const lilac = inColours(CARDS[0].lines, ["hvit", "gra", "svart"]);
  assert.deepEqual(lilac.map((l) => l.c), [undefined, "gra", "hvit"], "white stays, and rosa is the one that is about as light");
  assert.deepEqual(hint("stripete", lilac, 0, true, lilac).glow, { on: "slot", line: 0, slot: "n" }, "it leads her on from there too");
});

test("«Noe er galt» in other colours: mended it is a chessboard, and the picture has the colours of the program", () => {
  const have = ["rosa", "rod"], card = inColours(CARDS.find((c) => c.id === "galt")!.lines, have), mended = E.up(start(card, 7)).lines;
  assert.ok(!isChess(card) && isChess(mended));
  assert.deepEqual(chessCells(card, have), run(mended).cells);
  assert.match(hint("galt", mended, 7, true).text, /Nå er det et sjakkbrett/);
  // Work from before she ticked other colours keeps its own.
  assert.deepEqual(chessCells(CHESS, have), run(CHESS).cells);
  assert.deepEqual(new Set(chessCells([], have)), new Set(have), "nothing to see the colours from");
});

test("a new line has only a colour she has, also after a line with one she has no more", () => {
  const mine = editor(PERLEORD.map((w) => (w.c ? { ...w, c: ["lilla", "gra"] } : w)));
  let ed = mine.add(start([legg(3, "rosa")]), "legg");
  assert.equal(ed.lines[1].c, "lilla");
  ed = mine.add(ed, "legg");
  assert.equal(ed.lines[2].c, "gra");
  ed = mine.add(ed, "legg");
  assert.equal(ed.lines[3].c, "lilla", "two in turn");
  assert.equal(ed.lines[0].c, "rosa", "and the old line is as it was");
});

/* ── the cards ── */

test("«Noe er galt» is a chessboard with one line out of place: one press mends it", () => {
  const card = CARDS.find((c) => c.id === "galt")!, rows = new Set(Array.from({ length: 14 }, (_, r) => row([...card.lines], r)));
  assert.equal(rows.size, 1, "stripes: every row alike");
  assert.ok(!isChess(card.lines));
  const mended = E.up(start(card.lines, 7));
  assert.ok(same(mended.lines, CHESS) && isChess(mended.lines));
  assert.ok(isChess(E.down(start(card.lines, 6)).lines), "from the other side too");
  assert.equal(run(CHESS).cells.filter((c) => c === "bla").length, 98);
  // The other two lines changed about is a chessboard too, with the other colour in the corner.
  assert.ok(isChess(E.up(start(card.lines, 3)).lines));
  for (const no of [[], [legg(1, "rosa")], [gjenta(14), legg(14, "rosa", 1), rad(1)], card.lines]) assert.ok(!isChess(no));
  assert.match(hint("galt", card.lines, 0, true).text, /byttet plass/);
  assert.match(hint("galt", mended.lines, 7, true).text, /Nå er det et sjakkbrett/);
});

test("Stripete leads her on, one thing at a time, by what the program is and not by what she has done", () => {
  const lines = CARDS[0].lines, on = (ed: Ed, fresh = true) => hint("stripete", ed.lines, ed.at, fresh).glow;
  let ed = start(lines, 0);
  assert.deepEqual(on(ed, false), { on: "kjor" });
  assert.deepEqual(on(ed), { on: "slot", line: 0, slot: "n" });
  ed = E.set(ed, "n", 3);
  assert.deepEqual(on(ed, false), { on: "kjor" }, "first she sees what it did");
  assert.deepEqual(on(ed), { on: "slot", line: 1, slot: "c" });
  ed = E.set({ ...ed, at: 1 }, "c", "gul");
  assert.deepEqual(on(ed), { on: "end" });
  ed = { ...ed, at: 3 };
  assert.deepEqual(on(ed), { on: "word", id: "rad" });
  ed = E.add(ed, "rad");
  assert.deepEqual(on(ed), { on: "end" });
  ed = { ...ed, at: 4 };
  assert.deepEqual(on(ed), { on: "word", id: "gjenta" });
  ed = E.add(ed, "gjenta");
  assert.deepEqual(on(ed), { on: "take" });
  ed = E.take(ed);
  assert.deepEqual(on(ed), { on: "take" }, "`ny rad` alone is not enough");
  ed = E.take(ed);
  assert.deepEqual(on(ed), { on: "slot", line: 0, slot: "n" });
  ed = E.set(ed, "n", 14);
  assert.equal(on(ed), null);
  assert.equal(countColours(run(ed.lines).cells).gul, 42);
  // Off on her own: no line follows her.
  assert.equal(hint("stripete", [rad()], 0, false).text, "");
  assert.equal(hint("p3", lines, 0, true).text, "");
});

test("the room itself: no levels, stars or questions, under Nøtter", () => {
  assert.ok(perlekoden.room && !perlekoden.board && !perlekoden.week);
  assert.equal(perlekoden.group, "nøtter");
  assert.equal(perlekoden.subject, "matte");
  assert.throws(() => perlekoden.make(1, null as never));
});

test("the four programs in «Noe er galt»: each has one fault, and one press mends it", () => {
  const press: Record<string, (l: readonly Line[]) => readonly Line[]> = { galt: (l) => E.up(start(l, 7)).lines, galtinn: (l) => E.into(start(l, 4)).lines, galttall: (l) => E.set(start(l, 2), "n", 7).lines, galtspeil: (l) => E.down(start(l, 3)).lines };
  assert.deepEqual(FAULTS.map((f) => f.id), Object.keys(press));
  for (const f of FAULTS) {
    assert.ok(/^[a-z]+$/.test(f.id) && cleanProgram(f.lines) && cleanProgram(f.mended), f.id);
    assert.ok(!isMended(f, f.lines) && isMended(f, f.mended), f.id);
    assert.ok(same(press[f.id](f.lines), f.mended), `${f.id}: one press`);
    assert.ok(run(f.mended).cells.every(Boolean) && !run(f.mended).out, `${f.id}: mended it fills the board, and nothing falls`);
    assert.equal(hint(f.id, f.lines, 0, true).text, f.says); assert.equal(hint(f.id, f.mended, 0, true).text, f.done);
    for (const g of FAULTS) if (g !== f) assert.ok(!isMended(f, g.mended), `${f.id} is not ${g.id}`);
    // With any two colours she has, the picture is of what this very program becomes.
    for (const have of [["rosa", "rod"], ["lilla", "gra", "beige"]]) { const l = inColours(f.lines, have), m = press[f.id](l); assert.deepEqual(meantCells(f, l, have), run(m).cells, f.id); assert.ok(isMended(f, m)); }
  }
});

test("«Hva skjer nå?»: her row stands beside the real one, and nobody says it was wrong", () => {
  const p = CARDS[0].lines, cells = run([...p]).cells;
  assert.deepEqual(gjettFarger(p), ["rosa", "hvit"]);
  let g: Gjett = []; for (let i = 0; i < 16; i++) g = leggGjett(g, i % 2 ? "hvit" : "rosa");
  assert.equal(g.length, 14, "a row has fourteen pins");
  assert.equal(gjettLinje(g, cells), "Rad 1 ble slik du trodde.");
  const other = gjettLinje(["rosa", "rosa"], cells); assert.ok(other.includes("annerledes?") && !/feil|galt/i.test(other));
  assert.equal(gjettLinje(["rosa", "rosa", null], run([legg(2, "rosa")]).cells), "Rad 1 ble slik du trodde.", "pins left empty at the end need not be laid");
  assert.equal(gjettOrd(["rosa", null], true), "Du trodde: rosa, tom"); assert.equal(gjettOrd([], false), "Du tror: ingen perler ennå");
});
