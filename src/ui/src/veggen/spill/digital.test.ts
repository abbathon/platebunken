import { test } from "node:test";
import assert from "node:assert/strict";
import { digitalClock, shownFor } from "./digital.ts";
import { GAMES } from "./games.ts";

const digits = (svg: string) => [...svg.matchAll(/data-digit="(.)"/g)].map((m) => m[1]).join("");

test("the display shows the time, and an empty one shows nothing", () => {
  assert.equal(digits(digitalClock("04:30")), "0430");
  assert.equal(digits(digitalClock("9:05")), " 905");
  assert.equal(digits(digitalClock("15:30", true)), "    ", "the answer is not in it");
  assert.ok(!digitalClock("15:30", true).includes("15:30") && !digitalClock("15:30", true).includes("data-lit"));
  const one = digitalClock("11:11"); assert.equal((one.match(/data-lit/g) ?? []).length, 8, "a one is two segments");
});

test("her keys light it, in every way one may write a time", () => {
  for (const [typed, shown] of [["", ":"], ["1", "1:"], ["15", "15:"], ["153", "15:3"], ["1530", "15:30"], ["15:3", "15:3"], ["15.30", "15:30"], ["15 30", "15:30"], ["9:10", "9:10"], ["910", "9:10"], ["0910", "09:10"], ["x", ":"], ["153045", "15:30"]] as const) {
    assert.equal(shownFor(typed), shown, typed);
  }
});

test("every question in Klokka that names a digital time has the clock, and none gives the answer away", () => {
  const klokke = GAMES.find((g) => g.id === "klokke")!;
  let seed = 7; const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const r = { next, int: (a: number, b: number) => a + Math.floor(next() * (b - a + 1)), pick: <T,>(xs: readonly T[]) => xs[Math.floor(next() * xs.length)]! };
  let seen = 0;
  for (const level of klokke.levels) for (let i = 0; i < 300; i++) {
    const q = klokke.make(level, r as never), times = q.prompt.match(/\d\d:\d\d/g) ?? [];
    if (!times.length && !/digital/.test(q.prompt)) continue;
    seen++;
    const clocks = (q.visual ?? "").split('class="sp-dig"').slice(1);
    for (const t of times) assert.ok(clocks.some((c) => digits(c) === t.replace(":", "")), `${q.prompt} shows ${t}`);
    if (q.kind === "type" && /^\d\d:\d\d$/.test(q.answer)) {
      assert.equal(clocks.filter((c) => c.includes("data-sp-live")).length, 1, `${q.prompt} has the one she fills in`);
      assert.ok(!q.visual!.includes(q.answer) && !clocks.some((c) => digits(c) === q.answer.replace(":", "")), "the answer is not shown");
    }
  }
  assert.ok(seen > 500);
});
