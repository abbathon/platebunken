import { test } from "node:test";
import assert from "node:assert/strict";
import { BACK_BARS, Carry, INTRO_BARS, NEAR_S, OFFER_BARS, type Place } from "./carry.ts";
import { GROOVES, hitsAt, type Drum, type Side } from "./grooves.ts";

const groove = (id: string) => GROOVES.find((g) => g.id === id)!;
const STEP = 0.15, BAR = 16 * STEP;

/** Play the band and him through some bars: `him` says which steps he hits (and how late), `each` looks after every bar. */
function run(c: Carry, from: number, bars: number, him: (step: number) => { drum: Drum; side?: Side; late?: number }[] = () => [], each?: (bar: number) => void): void {
  for (let b = from; b < from + bars; b++) {
    if (b > 0) c.bar();
    for (let s = 0; s < 16; s++) {
      const t = b * BAR + s * STEP;
      for (const h of him(s)) c.hit(h.drum, h.side ?? 0, t + (h.late ?? 0));
      for (const p of c.places) if (hitsAt(p.part, s)) c.passed(p, t);
    }
    each?.(b);
  }
}
const place = (c: Carry, d: Drum): Place => c.places.find((p) => p.part[0] === d)!;
const plays = (id: string, drum: Drum, late = 0) => (s: number) => (hitsAt(groove(id).parts.find((p) => p[0] === drum)!, s) ? [{ drum, late }] : []);

test("the whole band plays first; then the first one sits down, and the helper is there", () => {
  const c = new Carry(groove("klapp"), 1);
  assert.deepEqual(c.places.map((p) => c.who(p)), ["band", "band"]);
  run(c, 0, INTRO_BARS);
  assert.equal(c.who(place(c, "kick")), "band");
  run(c, INTRO_BARS, 1);
  assert.deepEqual(c.places.map((p) => c.who(p)), ["helper", "band"]);
});

test("he need not wait for it: a hit on the first one's drum takes the place at once; another drum only sounds", () => {
  const c = new Carry(groove("klapp"), 1);
  assert.equal(c.hit("snare", 0, 0.4), false);
  assert.equal(c.opened, false);
  assert.equal(c.hit("clap", 0, 0.5), false, "a drum of no part");
  assert.equal(c.hit("kick", 0, 0.6), true);
  assert.equal(c.who(place(c, "kick")), "helper");
});

test("the helper stays with no hits, and is silent after two bars he carried", () => {
  const c = new Carry(groove("klapp"), 1, { intro: 0 });
  run(c, 0, 6);
  assert.equal(c.who(place(c, "kick")), "helper");
  run(c, 6, 1, plays("klapp", "kick", 0.1));
  assert.equal(c.who(place(c, "kick")), "helper", "one bar is not two");
  run(c, 7, 1, plays("klapp", "kick", -0.1));
  assert.equal(c.who(place(c, "kick")), "him");
});

test("half of them is enough, and a hit further off than that is no beat of his", () => {
  const c = new Carry(groove("kjempen"), 1, { intro: 0 });
  run(c, 0, 2, (s) => (s === 0 || s === 8 ? [{ drum: "kick" }] : []));
  assert.equal(c.who(place(c, "kick")), "him");
  const d = new Carry(groove("kjempen"), 1, { intro: 0 });
  run(d, 0, 4, (s) => (s % 4 === 0 ? [{ drum: "kick", late: NEAR_S + 0.05 }] : []));
  assert.equal(d.who(place(d, "kick")), "helper");
});

test("he stops, and the helper is back within a bar, in every groove", () => {
  for (const g of GROOVES) {
    const c = new Carry(g, 1, { intro: 0 }), drum = c.first()!;
    run(c, 0, 3, plays(g.id, drum));
    assert.equal(c.who(place(c, drum)), "him", g.id);
    run(c, 3, 1);
    assert.equal(c.who(place(c, drum)), "helper", g.id);
  }
});

test("the next one waves after eight bars: with no hits, with wild ones and with perfect ones", () => {
  const wild = (s: number) => (["kick", "hat", "open", "clap"] as Drum[]).filter((_, k) => (s * 7 + k * 3) % 4 === 0).map((drum) => ({ drum }));
  for (const him of [() => [], wild, plays("rock", "kick")]) {
    const c = new Carry(groove("rock"), 1, { intro: 0 });
    const at: (Drum | null)[] = [];
    run(c, 0, OFFER_BARS + 2, him, () => at.push(c.offered()));
    assert.deepEqual(at, [...Array(OFFER_BARS).fill(null), "snare", "snare"]);
  }
});

test("he hits the drum of the one who waves, and has both; eight bars later the third waves", () => {
  const c = new Carry(groove("rock"), 1, { intro: 0 });
  const both = (s: number) => [...plays("rock", "kick")(s), ...plays("rock", "snare")(s)];
  run(c, 0, OFFER_BARS, both);
  assert.deepEqual(c.his, ["kick"], "before that the snare only sounds");
  run(c, OFFER_BARS, 1, both);
  assert.deepEqual(c.his, ["kick", "snare"]);
  assert.equal(c.offered(), null);
  run(c, OFFER_BARS + 1, OFFER_BARS, both);
  assert.equal(c.offered(), "hat");
});

test("with every place his for eight bars the next groove waves, whatever he did with them", () => {
  for (const him of [() => [], plays("kjempen", "kick")]) {
    const c = new Carry(groove("kjempen"), 1, { intro: 0 }), at: boolean[] = [];
    run(c, 0, OFFER_BARS + 1, him, () => at.push(c.more));
    assert.deepEqual(at, [...Array(OFFER_BARS).fill(false), true]);
  }
  const c = new Carry(groove("klapp"), 1, { intro: 0 });
  run(c, 0, OFFER_BARS + 3);
  assert.equal(c.more, false, "Klappen waves first");
  assert.equal(new Carry(groove("kjempen"), 1).more, false);
});

test("a place he leaves alone for eight bars is taken back, never his only one", () => {
  const c = new Carry(groove("klapp"), 1, { intro: 0, keep: ["snare"] });
  assert.deepEqual(c.his, ["kick", "snare"]);
  run(c, 0, BACK_BARS + 2, plays("klapp", "kick"));
  assert.deepEqual(c.his, ["kick"]);
  assert.equal(c.who(place(c, "snare")), "band");
  run(c, BACK_BARS + 2, 30);
  assert.deepEqual(c.his, ["kick"], "gone to dinner: the foot is still his");
  const d = new Carry(groove("klapp"), 1, { intro: 0, keep: ["snare"] });
  run(d, 0, BACK_BARS + 2, plays("klapp", "snare"));
  assert.deepEqual(d.his, ["snare"], "he would rather clap");
});

test("a new groove: the drums he had stay his", () => {
  const c = new Carry(groove("rock"), 1, { intro: 1, keep: ["kick", "snare"] });
  assert.deepEqual(c.his, ["kick", "snare"]);
  const d = new Carry(groove("regn"), 1, { intro: 1, keep: ["kick", "snare"] });
  assert.deepEqual(d.his, ["kick"]);
  d.bar();
  assert.deepEqual(d.his, ["hat", "kick"], "and the first place of the new one opens as ever");
});

test("two players: a place each from the start, and each half moves only its own helper", () => {
  for (const g of GROOVES) {
    const c = new Carry(g, 2, { intro: 0 });
    assert.equal(c.places.filter((p) => p.his).length, 2, g.id);
    assert.ok(c.places.some((p) => p.his && p.side === 0) && c.places.some((p) => p.his && p.side === 1), g.id);
  }
  const c = new Carry(groove("rock"), 2, { intro: 0 });
  run(c, 0, 3, (s) => plays("rock", "kick")(s).map((h) => ({ ...h, side: 0 as Side })));
  assert.equal(c.who(place(c, "kick")), "him");
  assert.equal(c.who(place(c, "snare")), "helper");
  // The foot's child has all there is for it; the hands' child is offered the hi-hat.
  run(c, 3, OFFER_BARS);
  assert.equal(c.offered(0), null);
  assert.equal(c.offered(1), "hat");
  assert.equal(c.hit("hat", 0, 0), false, "not from the other half");
});

test("after a pause the helper is beside him again", () => {
  const c = new Carry(groove("kjempen"), 1, { intro: 0 });
  run(c, 0, 2, plays("kjempen", "kick"));
  assert.equal(c.who(place(c, "kick")), "him");
  c.rested();
  assert.equal(c.who(place(c, "kick")), "helper");
});

test("nothing in it can be read as a score", () => {
  const c = new Carry(groove("rock"), 1, { intro: 0 });
  run(c, 0, 4, plays("rock", "kick"));
  const open = (o: object): string[] => Object.entries(o).filter(([, v]) => typeof v === "number").map(([k]) => k);
  assert.deepEqual(open(c), []);
  assert.deepEqual(c.places.flatMap(open).filter((k) => !["side", "alone", "perBar"].includes(k)), []);
});
