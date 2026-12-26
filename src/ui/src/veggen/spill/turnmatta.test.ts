import { test } from "node:test";
import assert from "node:assert/strict";
import { DELER, MER, STEG, rens, tilSlag, turnmatta } from "./turnmatta.ts";
import { klipp } from "./turnfigur.ts";
import { utsnitt } from "./turnbilder.ts";
import { NEW_GAMES } from "../../../../store/newGames.ts";

test("four steps, each with one thing to think of, and the large page says the same", () => {
  assert.equal(STEG.length, 4); assert.equal(new Set(STEG.map((s) => s.cue)).size, 4);
  for (const s of STEG) { assert.equal(s.stor.join(" "), s.cue); assert.ok(s.stor.length <= 2 && s.stor.every((l) => l.length <= 11), `${s.cue}: it fits across the screen`); assert.ok(s.gjør.length || s.øvelser.every((ø) => ø.gjør), s.navn); }
  assert.deepEqual(STEG.flatMap((s) => s.øvelser.map((ø) => ø.klipp)), ["bjørn", "hare", "side", "lavt", "mellom", "hjul"]);
});

test("five other exercises, each with one thing to think of and a way to know that she can do it", () => {
  assert.equal(MER.length, 5); assert.deepEqual(DELER.map((d) => d.steg), [STEG, MER]);
  for (const s of MER) {
    assert.equal(s.stor.join(" "), s.cue); assert.ok(s.stor.length <= 2 && s.stor.every((l) => l.length <= 11), `${s.cue}: it fits across the screen`); assert.ok(s.cue.split(" ").length <= 4, s.cue);
    assert.ok(s.merke && (s.voksen ? /^Ikke høyere enn dette hjemme\./ : /^Du kan det når du /).test(s.videre), s.navn); assert.ok(s.øvelser.length >= 2 && s.øvelser.every((ø) => ø.gjør.length > 20 && ø.gjør.length <= 100), s.navn);
  }
  // She is told to count, and then the figure counts too.
  for (const ø of MER.flatMap((s) => s.øvelser)) { const n = klipp(ø.klipp).tell?.t.length ?? 0; assert.equal(/tell til tre/i.test(ø.gjør), n > 0, ø.navn); assert.equal(n % 3, 0, ø.navn); }
});

test("what she must not do alone says so on its card, and what a home is no place for is not here", () => {
  assert.deepEqual(MER.filter((s) => s.voksen).map((s) => [s.navn, s.merke]), [["Eselspark", "Med en voksen ved siden av"]]);
  const alt = JSON.stringify([STEG, MER]).toLowerCase(); for (const o of ["bro", "hodestå", "håndstå", "spagat", "baklengs", "salto", "stupe"]) assert.ok(!new RegExp(`"[^"]*\\b${o}`).test(alt), o);
});

test("it is a room: no questions, points or levels, and it stands under Kropp", () => {
  assert.ok(turnmatta.room && !turnmatta.board && !turnmatta.week); assert.equal(turnmatta.group, "kropp"); assert.throws(() => turnmatta.make(1, null as never));
});

test("a landing key goes from where she is to that landing, and never past another one", () => {
  const s = klipp("hjul").slag;
  assert.deepEqual(tilSlag("hjul", 0, 0), { fra: 0, til: s[0].t });
  assert.deepEqual(tilSlag("hjul", 1, s[0].t), { fra: s[0].t, til: s[1].t });
  assert.equal(tilSlag("hjul", 1, s[0].t + 0.1).fra, s[0].t + 0.1);
  // From somewhere else: from the landing before it. The same key once more shows it again.
  assert.equal(tilSlag("hjul", 2, 0).fra, s[1].t); assert.equal(tilSlag("hjul", 1, s[1].t).fra, s[0].t); assert.equal(tilSlag("hjul", 0, 3).fra, 0);
  const siste = tilSlag("hjul", 3, s[2].t), k = klipp("hjul"); assert.ok(siste.til > s[3].t + 0.5 && siste.til < k.tid - k.borte, "the last one ends as a star");
});

test("what it remembers may be from another version, or nothing", () => {
  const ny = { del: 0, steg: 0, mer: 0, snudd: false };
  assert.deepEqual(rens(null), ny); assert.deepEqual(rens({ steg: 7, snudd: "ja", del: 2, mer: 9 }), ny);
  // As 0.9.72 wrote it, and as it is now.
  assert.deepEqual(rens({ steg: 2, snudd: true }), { ...ny, steg: 2, snudd: true }); assert.deepEqual(rens({ del: 1, steg: 1, mer: 4, snudd: false }), { del: 1, steg: 1, mer: 4, snudd: false });
});

test("the whole movement is in the picture, on the lowest and the highest stage", () => {
  for (const s of [...STEG, ...MER]) for (const ø of s.øvelser) for (const h of [634, 718]) {
    const k = klipp(ø.klipp), u = utsnitt(k, 1179, h, false);
    for (let t = 0; t < k.tid - k.borte; t += 1 / 30) { const x = k.stilling(t); for (const p of [x.hode, x.P, ...(["A", "B", "h1", "h2"] as const).flatMap((l) => [x[l].k, x[l].e])]) { const px = u.x0 + p[0] * u.m, py = u.y0 - p[1] * u.m; assert.ok(px > 0.1 * u.m && px < 1179 - 0.1 * u.m && py > 0.05 * u.m && py < h, `${ø.klipp} ${t.toFixed(2)}: ${px.toFixed(0)}, ${py.toFixed(0)}`); } }
  }
});

test("/admin tells the parent about room, when to stop, and that no coach has seen it; and gives the credit", () => {
  const note = NEW_GAMES.find((g) => g.id === "turnmatta")?.note?.join(" ") ?? "";
  for (const o of ["fire ganger to meter", "Stopp for i dag", "Ingen trener har sett", "mocap.cs.cmu.edu", "NSF EIA-0196217"]) assert.ok(note.includes(o), o);
});
