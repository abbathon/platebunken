/** Turnmatta's figure: what must be true of a movement that a child is to copy. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { klipp, L, type KlippId, type Lem, type Punkt, type Stilling } from "./turnfigur.ts";

const HJUL: readonly KlippId[] = ["lavt", "mellom", "hjul"], ALLE: readonly KlippId[] = ["bjørn", "hare", "side", ...HJUL], LEM: readonly Lem[] = ["h1", "h2", "A", "B"], DT = 1 / 120;
const langt = (a: Punkt, b: Punkt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Every moment of a movement, without the fading at the end. */
const film = new Map(ALLE.map((id) => { const k = klipp(id); return [id, Array.from({ length: Math.floor((k.tid - k.borte) / DT) }, (_, i) => k.stilling(i * DT))] as const; }));
const nede = (s: Stilling, l: Lem) => s[l].e[1] < 1e-6;
/** Lengths of her leg in a second, at most. */
const fart = (id: KlippId, hva: (s: Stilling) => Punkt) => Math.max(...film.get(id)!.slice(1).map((s, i) => langt(hva(s), hva(film.get(id)![i])) / DT / (L.lår + L.legg)));

test("a wheel is hand, hand, foot, foot, one at a time, and each lands where its mark is", () => {
  for (const id of HJUL) {
    const k = klipp(id);
    assert.deepEqual(k.slag.map((s) => s.ord), ["hånd", "hånd", "fot", "fot"]); assert.deepEqual(k.slag.map((s) => s.hvem), ["h1", "h2", "A", "B"]);
    k.slag.forEach((s, i) => {
      assert.ok(langt(k.stilling(s.t + 0.001)[s.hvem].e, [s.x, 0]) < 0.012, `${id} ${i}: on its mark`);
      assert.ok(k.stilling(s.t - 0.06)[s.hvem].e[1] > 0.004, `${id} ${i}: it comes down there, and was not there before`);
      if (i) { assert.ok(s.t - k.slag[i - 1].t > 0.2, `${id} ${i}: four beats, not three`); assert.ok(s.x - k.slag[i - 1].x > 0.3, `${id} ${i}: along the line`); }
    });
  }
});

test("both hands come first and then both feet in the hare jump, and the feet not as far", () => {
  const s = klipp("hare").slag;
  for (let i = 0; i < s.length; i += 2) { assert.deepEqual([s[i].ord, s[i + 1].ord], ["hender", "føtter"]); assert.ok(s[i + 1].x < s[i].x); }
});

test("what stands on the mat stands still, and nothing goes through it", () => {
  for (const id of ALLE) {
    const f = film.get(id)!;
    f.forEach((s, i) => {
      for (const l of LEM) { assert.ok(s[l].k[1] > 0 && s[l].e[1] >= 0, `${id} ${(i * DT).toFixed(2)} ${l}: over the mat`); if (i && nede(s, l) && nede(f[i - 1], l)) assert.ok(langt(s[l].e, f[i - 1][l].e) < 0.006, `${id} ${(i * DT).toFixed(2)} ${l}: it slides`); }
      assert.ok(s.hode[1] > 0.2, `${id} ${(i * DT).toFixed(2)}: her head is clear of the mat`);
    });
  }
});

test("arms that carry are straight: that is what the first step says", () => {
  for (const id of ALLE) for (const [i, s] of film.get(id)!.entries()) for (const l of ["h1", "h2"] as const) if (nede(s, l)) assert.ok(langt(s[l].r, s[l].e) / L.arm > 0.955, `${id} ${(i * DT).toFixed(2)} ${l}`);
  for (const id of HJUL) for (const s of film.get(id)!) for (const l of ["h1", "h2"] as const) if (nede(s, l)) assert.ok(langt(s[l].r, s[l].e) / L.arm > 0.97, id);
});

test("nothing jerks: the hips are calm, and no hand, foot, knee or elbow is flung", () => {
  for (const id of ALLE) {
    assert.ok(fart(id, (s) => s.P) < 3.3, `${id}: hips ${fart(id, (s) => s.P).toFixed(1)}`);
    for (const l of LEM) { const e = fart(id, (s) => s[l].e), k = fart(id, (s) => s[l].k); assert.ok(e < 10, `${id} ${l}: end ${e.toFixed(1)}`); assert.ok(k < 8, `${id} ${l}: joint ${k.toFixed(1)}`); }
  }
});

test("a wheel starts as a star and ends as one, facing us", () => {
  for (const id of HJUL) { const k = klipp(id); for (const t of [0, k.tid - k.borte - 0.05]) {
    const s = k.stilling(t); assert.ok(Math.cos(s.v) > 0.999 && s.bred > 0.99, `${id}: upright`);
    assert.ok(nede(s, "A") && nede(s, "B") && s.B.e[0] - s.A.e[0] > 0.3, `${id}: feet apart`); assert.ok(s.h1.e[1] > s.hode[1] && s.h2.e[1] > s.hode[1] && s.h1.e[0] - s.h2.e[0] > 0.5, `${id}: arms up and out`);
  } }
});

test("the knee of the leg she steps out on bends forwards", () => {
  for (const id of HJUL) { const k = klipp(id), s = k.stilling(k.slag[0].t - 0.12), hofte = s.B.r, fot = s.B.e; assert.ok(s.B.k[0] > hofte[0] + ((fot[0] - hofte[0]) * (hofte[1] - s.B.k[1])) / hofte[1], id); }
});

test("the side-to-side jump goes round without a seam", () => {
  const k = klipp("side"), a = k.stilling(0), b = k.stilling(k.tid); assert.equal(k.borte, 0);
  for (const l of LEM) assert.ok(langt(a[l].e, b[l].e) < 1e-6 && langt(a[l].k, b[l].k) < 1e-6);
});

test("the legs go higher from step to step", () => {
  const opp = HJUL.map((id) => Math.max(...film.get(id)!.filter((s) => nede(s, "h1") && nede(s, "h2")).map((s) => Math.max(s.A.e[1], s.B.e[1]))));
  assert.ok(opp[0] < opp[1] && opp[1] < opp[2], opp.map((x) => x.toFixed(2)).join(" "));
});
