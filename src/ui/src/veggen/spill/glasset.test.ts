import { test } from "node:test";
import assert from "node:assert/strict";
import { GLASS, TING, hell, helt, hvile, hvorfor, kanter, roer, steg, sted, tetthet, ting, under, underveis, usikker, vetIkke, volum, type Lag, type VæskeId } from "./glasslogikk.ts";
import { PLASSER, glassnavn, rens, settBort, type Glass } from "./glassminne.ts";
import { ANNERLEDES, HVORFOR, kortHtml } from "./glasskjokken.ts";

const glass = (...v: VæskeId[]): Lag[] => v.reduce<Lag[]>((l, x) => hell(l, x), []);
const hvor = (id: Parameters<typeof ting>[0], ...v: VæskeId[]) => sted(ting(id), glass(...v));

test("in fresh water: the log, the orange, the ice and the big light block float, and the rest sinks", () => {
  const v = ["vann", "vann", "vann", "vann"] as const;
  assert.deepEqual(TING.filter((t) => sted(t, glass(...v)) === "toppen").map((t) => t.id), ["kubbe", "appelsin", "is", "stor"]);
  assert.deepEqual(TING.filter((t) => sted(t, glass(...v)) === "bunnen").map((t) => t.id), ["stein", "potet", "skrelt", "liten", "tung"]);
});

test("the big block is heavier than the small one, and floats", () => {
  assert.ok(ting("stor").gram! > ting("liten").gram!);
  assert.equal(hvor("stor", "vann", "vann", "vann"), "toppen");
  assert.equal(hvor("liten", "vann", "vann", "vann"), "bunnen");
});

test("the potato floats in salt water, and hangs in the middle where fresh water lies on salt", () => {
  assert.equal(hvor("potet", "salt", "salt", "salt"), "toppen");
  assert.equal(hvor("potet", "salt", "salt", "vann", "vann", "vann"), "midt");
  // The other way round the two mix, and it does not hang.
  assert.notEqual(hvor("potet", "vann", "vann", "vann", "salt", "salt"), "midt");
});

test("fresh water stays on salt water, salt water mixes with what is there, and oil is always on top", () => {
  assert.deepEqual(glass("salt", "vann").map((l) => l.salt), [1, 0]);
  assert.deepEqual(glass("vann", "salt").map((l) => l.salt), [0.5]);
  assert.deepEqual(glass("olje", "vann", "salt").map((l) => l.olje), [false, true]);
  const lag = glass("olje", "salt", "vann", "olje");
  assert.deepEqual(lag.map((l) => l.cm), [3, 3, 6]);
  for (let i = 1; i < lag.length; i++) assert.ok(tetthet(lag[i]) < tetthet(lag[i - 1]), "the heaviest is lowest");
});

test("a full glass takes no more, and nothing is lost when it is mixed", () => {
  const full = glass("vann", "salt", "vann", "salt", "olje", "vann", "vann");
  assert.equal(helt(full), GLASS.maks);
  assert.equal(full.reduce((n, l) => n + l.cm, 0), 18);
  assert.deepEqual(hell(full, "salt"), full);
});

test("a floating thing pushes away as much as it weighs", () => {
  for (const id of ["kubbe", "appelsin", "is", "stor"] as const) {
    const t = ting(id), lag = glass("vann", "vann", "vann", "vann"), y = hvile(t, lag), k = kanter(lag, [{ t, y }]);
    const pushed = (k[0].til - 12) * Math.PI * (GLASS.bredde / 2) ** 2;
    assert.ok(Math.abs(pushed - volum(t) * t.tett) < 0.5, `${id}: ${pushed} g of water, ${volum(t) * t.tett} g of thing`);
  }
});

test("how much is below the line: nothing, half, all", () => {
  for (const t of TING) { assert.equal(under(t, 0), 0); assert.ok(Math.abs(under(t, t.r) - 0.5) < 1e-9); assert.equal(under(t, 9 * t.r), 1); }
});

test("dropped from above it comes to rest where the sums say, and the glass never runs over", () => {
  for (const v of [["vann", "vann", "vann", "vann"], ["salt", "salt", "vann", "vann"], ["salt", "vann", "olje", "olje"], ["vann", "vann", "vann", "vann", "vann", "vann"]] as VæskeId[][]) for (const t of TING) {
    const lag = glass(...v); if (usikker(t, lag)) continue;
    let s = { y: GLASS.høyde + t.r + 1, v: 0 }, topp = 0, n = 0;
    for (; n < 120 * 20; n++) { const k = kanter(lag, [{ t, y: s.y }]); topp = Math.max(topp, k.at(-1)!.til); s = steg(t, s, k, 1 / 120); if (roer(t, s, k)) break; }
    assert.ok(n < 120 * 9, `${t.id} in ${v} lies still after ${n / 120} seconds: she waits for it`);
    assert.ok(Math.abs(s.y - hvile(t, lag)) < 0.3, `${t.id} in ${v}: ${s.y} and not ${hvile(t, lag)}`);
    assert.ok(topp < GLASS.høyde, `${t.id} in ${v}: ${topp}`);
  }
});

test("why: it says of each layer what the sums say", () => {
  assert.equal(hvorfor(ting("potet"), glass("salt", "vann")), "Poteten er lettere enn like mye saltvann, men tyngre enn like mye vann.");
  assert.equal(hvorfor(ting("stein"), glass("vann")), "Steinen er tyngre enn like mye vann.");
  assert.equal(hvorfor(ting("appelsin"), glass("salt", "vann")), "Appelsinen er lettere enn like mye saltvann og vann. Skallet er fullt av små luftrom.");
});

test("too close to call: the page does not know, and says so", () => {
  for (const [id, v] of [["is", ["vann", "olje"]], ["appelsin", ["vann", "olje"]], ["potet", ["vann", "vann", "vann", "salt", "salt"]]] as const) assert.ok(usikker(ting(id), glass(...v)), id);
  assert.match(vetIkke(ting("is"), glass("olje")[0]), /^Isbiten og like mye olje veier nesten det samme/);
  // In fresh water and in full salt water it always knows: those are the two she can make at home.
  for (const t of TING) for (const v of ["vann", "salt"] as const) assert.equal(usikker(t, glass(v)), undefined, `${t.id} in ${v}`);
});

test("the second thing comes to rest too, though the first has lifted the water", () => {
  const lag = glass("salt", "salt", "vann", "vann"), a = ting("tung"), t = ting("appelsin"), y = { y: a.r };
  let s = { y: GLASS.høyde + 4, v: 0 }, n = 0;
  for (; n < 120 * 9; n++) { const k = kanter(lag, [{ t: a, ...y }, { t, y: s.y }]); s = steg(t, s, k, 1 / 120); if (roer(t, s, k)) break; }
  assert.ok(n < 120 * 9);
});

test("while it is poured nothing jumps: from what was there to what comes, and always a little more", () => {
  const cm = (l: readonly Lag[]) => l.reduce((n, x) => n + x.cm, 0);
  for (const [f, v] of [[[], "vann"], [["vann", "vann"], "salt"], [["salt", "vann", "olje"], "salt"], [["salt"], "vann"], [["vann", "olje"], "vann"], [["vann"], "olje"], [["salt"], "salt"]] as [VæskeId[], VæskeId][]) {
    const før = glass(...f), etter = hell(før, v); let sist = cm(før);
    assert.ok(Math.abs(cm(underveis(før, etter, v, 0)) - cm(før)) < 0.01, `${f}+${v} begins where it was`);
    for (let p = 0.05; p < 1; p += 0.05) { const n = cm(underveis(før, etter, v, p)); assert.ok(n >= sist - 1e-6 && n - sist < 0.4, `${f}+${v} at ${p}: ${sist} → ${n}`); sist = n; }
    assert.deepEqual(underveis(før, etter, v, 1), etter);
  }
});

test("a light thing does not dive to the bottom, and a heavy one takes its time", () => {
  const lag = glass("vann", "vann", "vann");
  const fall = (id: Parameters<typeof ting>[0]) => { const t = ting(id); let s = { y: GLASS.høyde + 0.6 + t.r, v: 0 }, lavest = 99, inn = 0, ned = 0; for (let n = 0; n < 1200; n++) { const k = kanter(lag, [{ t, y: s.y }]); s = steg(t, s, k, 1 / 120); if (!inn && s.y - t.r < k[0].til) inn = n; if (!ned && s.y <= t.r + 0.01) ned = n; lavest = Math.min(lavest, s.y - t.r); } return { lavest, tid: (ned - inn) / 120 }; };
  assert.ok(fall("is").lavest > 9 - 1.5 * 3.2 - 1, `ice goes down to ${fall("is").lavest}`);
  assert.ok(fall("stein").tid > 0.3, `the stone takes ${fall("stein").tid} s`);
});

const satt = (v: VæskeId[], ...id: Glass["inni"][number]["id"][]): Glass => { const lag = glass(...v); return { lag, inni: id.map((i, n) => ({ id: i, x: n ? 3.4 : -3.4, y: hvile(ting(i), lag) })) }; };

test("the sill: the last six glasses, no two alike, and plain water is not kept", () => {
  let s: Glass[] = [];
  const a = satt(["salt", "vann"], "potet");
  s = settBort(s, a); s = settBort(s, satt(["vann", "vann"])); assert.equal(s.length, 1);
  s = settBort(s, satt(["vann"], "stein")); s = settBort(s, a); assert.deepEqual(s.map((g) => g.inni[0].id), ["potet", "stein"]);
  for (const n of [1, 2, 3, 4, 5, 6] as const) s = settBort(s, satt(Array<VæskeId>(n).fill("salt"), "kubbe"));
  assert.equal(s.length, PLASSER); assert.equal(helt(s[0].lag), 6);
  assert.equal(glassnavn(satt(["salt", "vann"], "potet", "stein"), 2), "Glass 2: saltvann og vann, med potet og stein");
});

test("a glass from the page's memory is one the page could have made, or none", () => {
  const g = satt(["salt", "vann", "olje"], "potet", "stein");
  assert.deepEqual(rens(JSON.parse(JSON.stringify(g))), g);
  for (const v of [null, {}, { lag: [], inni: [] }, { lag: [{ olje: false, salt: 0, cm: 99 }], inni: [] }, { ...g, inni: [{ id: "hest", x: 0, y: 3 }] }, { ...g, inni: [{ id: "stein", x: 0, y: null }] }]) assert.equal(rens(v), null);
  // Ice in oil: that the page does not know, and it can never have been left there.
  assert.equal(rens({ lag: [{ olje: true, salt: 0, cm: 6 }], inni: [{ id: "is", x: 0, y: 5 }] }), null);
});

test("the kitchen card says it does not know until she has told what happened, and never that she was wrong", () => {
  const før = kortHtml({ gjett: null, skjedde: null }, false, "spillet"), gjettet = kortHtml({ gjett: "med", skjedde: null }, false, "nettbrettet"), spør = kortHtml({ gjett: "med", skjedde: null }, true, "spillet");
  assert.ok(før.includes("Dette vet ikke spillet. Du må prøve.") && /data-gl-provd disabled/.test(før)); assert.ok(gjettet.includes("Dette vet ikke nettbrettet. Du må prøve.") && !/data-gl-provd disabled/.test(gjettet));
  for (const h of [før, gjettet, spør]) assert.ok(!h.includes(HVORFOR) && !h.includes(ANNERLEDES));
  assert.ok(spør.includes("Hva skjedde?"));
  const uten = kortHtml({ gjett: "med", skjedde: "uten" }, false, "spillet"), med = kortHtml({ gjett: "med", skjedde: "med" }, false, "spillet");
  assert.ok(uten.includes(HVORFOR) && !uten.includes(ANNERLEDES) && med.includes(HVORFOR) && med.includes(ANNERLEDES));
  for (const h of [uten, med]) assert.ok(!/feil|riktig/i.test(h) && !h.includes("Dette vet ikke"));
});
