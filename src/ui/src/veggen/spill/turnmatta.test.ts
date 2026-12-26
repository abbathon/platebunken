import { test } from "node:test";
import assert from "node:assert/strict";
import { STEG, rens, tilSlag, turnmatta } from "./turnmatta.ts";
import { klipp } from "./turnfigur.ts";
import { utsnitt } from "./turnbilder.ts";
import { NEW_GAMES } from "../../../../store/newGames.ts";

test("four steps, each with one thing to think of, and the large page says the same", () => {
  assert.equal(STEG.length, 4); assert.equal(new Set(STEG.map((s) => s.cue)).size, 4);
  for (const s of STEG) { assert.equal(s.stor.join(" "), s.cue); assert.ok(s.stor.length <= 2 && s.stor.every((l) => l.length <= 11), `${s.cue}: it fits across the screen`); assert.ok(s.gjør.length || s.øvelser.every((ø) => ø.gjør), s.navn); }
  assert.deepEqual(STEG.flatMap((s) => s.øvelser.map((ø) => ø.klipp)), ["bjørn", "hare", "side", "lavt", "mellom", "hjul"]);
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
  assert.deepEqual(rens(null), { steg: 0, snudd: false }); assert.deepEqual(rens({ steg: 7, snudd: "ja" }), { steg: 0, snudd: false }); assert.deepEqual(rens({ steg: 2, snudd: true }), { steg: 2, snudd: true });
});

test("the whole movement is in the picture, on the lowest and the highest stage", () => {
  for (const s of STEG) for (const ø of s.øvelser) for (const h of [634, 718]) {
    const k = klipp(ø.klipp), u = utsnitt(k, 1179, h, false);
    for (let t = 0; t < k.tid - k.borte; t += 1 / 30) { const x = k.stilling(t); for (const p of [x.hode, x.P, ...(["A", "B", "h1", "h2"] as const).flatMap((l) => [x[l].k, x[l].e])]) { const px = u.x0 + p[0] * u.m, py = u.y0 - p[1] * u.m; assert.ok(px > 0.1 * u.m && px < 1179 - 0.1 * u.m && py > 0.05 * u.m && py < h, `${ø.klipp} ${t.toFixed(2)}: ${px.toFixed(0)}, ${py.toFixed(0)}`); } }
  }
});

test("/admin tells the parent about room, when to stop, and that no coach has seen it; and gives the credit", () => {
  const note = NEW_GAMES.find((g) => g.id === "turnmatta")?.note?.join(" ") ?? "";
  for (const o of ["fire ganger to meter", "Stopp for i dag", "Ingen trener har sett", "mocap.cs.cmu.edu", "NSF EIA-0196217"]) assert.ok(note.includes(o), o);
});
