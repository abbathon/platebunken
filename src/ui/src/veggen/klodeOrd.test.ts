import { test } from "node:test";
import assert from "node:assert/strict";
import { capital, heatOf, kmText, kmWords, lightWords, list, missWords, offsetWords, peopleWords, round, roundKm, sizeWords, timeThere } from "./klodeOrd.ts";

const plain = (s: string) => s.replace(/\u00a0/g, " ");
const NO = 5_594_340, NO_KM2 = 385_207;

test("numbers of people are rounded to what one can say", () => {
  for (const [n, want] of [[5_594_340, "5,6 millioner"], [124_516_650, "125 millioner"], [1_412_000_000, "1,4 milliarder"], [1_000_000_000, "1 milliard"], [1_010_000, "1 million"],
    [999_800, "1 million"], [9_960_000, "10 millioner"], [387_758, "390 000"], [56_542, "57 000"], [9_992, "10 000"], [4_321, "4300"], [812, "810"], [35, "35"]] as const)
    assert.equal(plain(round(n)), want, String(n));
});

test("and measured against Norway, whichever is the larger", () => {
  for (const [n, want] of [[5_600_000, "omtrent like mange som i Norge"], [6_900_000, "litt flere enn i Norge"], [9_000_000, "flere enn i Norge"], [10_587_710, "omtrent dobbelt så mange som i Norge"],
    [38_000_000, "omtrent 7 ganger så mange som i Norge"], [124_516_650, "omtrent 20 ganger så mange som i Norge"], [1_412_000_000, "omtrent 250 ganger så mange som i Norge"],
    [4_600_000, "litt færre enn i Norge"], [3_500_000, "færre enn i Norge"], [2_800_000, "omtrent halvparten så mange som i Norge"], [390_000, "Norge har omtrent 14 ganger så mange"], [11_000, "Norge har omtrent 500 ganger så mange"]] as const)
    assert.equal(plain(peopleWords(n, NO)), want, String(n));
  assert.equal(sizeWords(377_975, NO_KM2), "omtrent like stort som Norge");
  assert.equal(sizeWords(17_098_246, NO_KM2), "omtrent 40 ganger så stort som Norge");
  assert.equal(sizeWords(42_947, NO_KM2), "Norge er omtrent 9 ganger så stort");
  assert.equal(sizeWords(185_000, NO_KM2), "omtrent halvparten så stort som Norge");
});

test("no step in the scale is skipped or said twice over", () => {
  let last = "";
  for (let r = 0.0001; r < 5000; r *= 1.01) {
    const s = plain(peopleWords(r * NO, NO));
    assert.match(s, /^(omtrent|litt|flere|færre|Norge har omtrent) /, `${r}: ${s}`);
    assert.doesNotMatch(s, /ganger ganger|undefined|NaN| {2}| 0 | 1 ganger/, `${r}: ${s}`);
    last = s;
  }
  assert.equal(last, "omtrent 5000 ganger så mange som i Norge");
});

test("a list as one says it", () => {
  assert.equal(list([]), ""); assert.equal(list(["norsk"]), "norsk"); assert.equal(list(["norsk", "samisk"]), "norsk og samisk");
  assert.equal(list(["tysk", "fransk", "italiensk", "retoromansk"]), "tysk, fransk, italiensk og retoromansk");
  assert.equal(list(["a", "b", "c", "d", "e"]), "a, b, c og flere");
  assert.equal(capital("østerriksk"), "Østerriksk");
});

test("kilometres: rounded, and then as a flight and as the length of Norway", () => {
  assert.deepEqual([0, 3, 60, 418, 974, 981, 8407].map(roundKm), [0, 50, 50, 400, 950, 1000, 8400]);
  assert.equal(plain(kmText(15_976)), "16 000 km");
  assert.deepEqual(kmWords(418), { plane: "omtrent 1 time med fly", norways: "" });
  assert.deepEqual(kmWords(1747), { plane: "omtrent 2 og en halv time med fly", norways: "like langt som hele Norge" });
  assert.deepEqual(kmWords(8407), { plane: "omtrent 10 timer med fly", norways: "5 ganger så langt som hele Norge" });
  assert.equal(kmWords(900).norways, "like langt som halve Norge"); assert.equal(kmWords(1250).norways, ""); assert.equal(kmWords(2600).norways, "");
  assert.equal(kmWords(900).plane, "omtrent 1 og en halv time med fly");
  for (let km = 50; km < 20_000; km += 50) assert.doesNotMatch(kmWords(km).norways, / 1 ganger/);
});

test("the clock there is worked out, summer and winter, and says whose is ahead", () => {
  const winter = new Date("2026-12-25T12:34:00Z"), summer = new Date("2026-07-01T12:34:00Z");
  assert.deepEqual(timeThere("Asia/Tokyo", winter), { time: "21:34", words: "8 timer foran oss", day: null });
  assert.equal(timeThere("Asia/Tokyo", summer)!.words, "7 timer foran oss");
  assert.equal(timeThere("Europe/London", winter)!.words, "1 time bak oss");
  assert.equal(timeThere("Europe/Stockholm", winter)!.words, "Samme tid som hos oss");
  assert.equal(timeThere("Asia/Kolkata", winter)!.words, "4 og en halv time foran oss");
  assert.equal(timeThere("Asia/Kathmandu", winter)!.words, "4 timer og 45 minutter foran oss");
  assert.deepEqual(timeThere("Pacific/Auckland", winter), { time: "01:34", words: "12 timer foran oss", day: "Der er det allerede lørdag" });
  assert.equal(timeThere("America/Los_Angeles", new Date("2026-12-25T02:00:00Z"))!.day, "Der er det fortsatt torsdag");
  assert.equal(timeThere("Nowhere/At_All", winter), null);
  assert.equal(offsetWords(30), "en halv time foran oss"); assert.equal(offsetWords(-90), "1 og en halv time bak oss"); assert.equal(offsetWords(105), "1 time og 45 minutter foran oss");
});

test("day, night, and the two between", () => {
  assert.equal(lightWords(20, true).kind, "dag"); assert.equal(lightWords(-3, true).kind, "gry"); assert.equal(lightWords(-3, false).kind, "kveld"); assert.equal(lightWords(-30, false).kind, "natt");
});

test("a miss says what it was, how far, and whether it got warmer; the name is kept where it would tell", () => {
  const say = (...a: Parameters<typeof missWords>) => plain(Object.values(missWords(...a)).join(" "));
  assert.equal(say("India", "Japan", 3120, null), "Det er India. Japan er 3100 km unna. Kjølig.");
  assert.equal(say("Kina", "Japan", 610, 3120), "Det er Kina. Japan er 600 km unna. Varmere.");
  assert.equal(say("Polen", "Italia", 460, 100), "Det er Polen. Italia er 450 km unna. Kaldere.");
  assert.equal(say("Sverige", "Norge", 0, 460), "Det er Sverige. Norge ligger rett ved siden av. Naboland. Kjempevarmt.");
  assert.equal(say("Polen", null, 460, 455), "Det er Polen. Landet du leter etter, er 450 km unna. Like langt unna.");
  assert.deepEqual([0, 1, 999, 1000, 3000, 6000].map(heatOf), [4, 3, 3, 2, 1, 0]);
  for (const km of [0, 60, 2000]) assert.doesNotMatch(say("Polen", "Italia", km, 300), /!/, "only «Riktig!» shouts");
});
