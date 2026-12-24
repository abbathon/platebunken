/** What light is under his real pads (padLights.ts):  node --test src/ui/src/studio/padLights.test.ts */
import { test } from "node:test";
import assert from "node:assert/strict";
import { BREATH_MS, HOLD_MS, LEVELS, PadLights, STEP_MS, brightness, isNight, ledColour, type Look, type PadSign, type Rgb } from "./padLights.ts";

const AMBER: Rgb = [255, 184, 77], BLUE: Rgb = [60, 120, 255];
const signs = (look: Look, colour: Rgb = AMBER): PadSign[] => Array.from({ length: 16 }, () => ({ colour, look }));
const rgb = (hex: string) => [0, 2, 4].map((k) => parseInt(hex.slice(k, k + 2), 16));
const bright = (hex: string) => Math.max(...rgb(hex));

test("dark is nothing, dim is something, a hit is the brightest there is", () => {
  const p = new PadLights();
  assert.deepEqual(p.picture(0, 1), Array(16).fill("000000"));
  p.show([...signs("here").slice(0, 8), ...signs("dark").slice(0, 8)], 0);
  const at = p.picture(0, 1);
  assert.ok(at.slice(0, 8).every((c) => bright(c) > 20 && bright(c) < 80), "dim");
  assert.ok(at.slice(8).every((c) => c === "000000"), "dark");
  assert.equal(p.moving(0), false, "and nothing more to send");
  p.show(signs("on"), 0);
  const on = bright(p.picture(0, 1)[0]);
  p.hit(3, 10);
  const hit = p.picture(10, 1);
  assert.equal(bright(hit[3]), 255, "at once");
  assert.ok(on > 100 && on < 160 && bright(hit[4]) === on);
});

test("a hit falls back to what the pad means, also on a pad with nothing", () => {
  const p = new PadLights();
  p.show([...signs("dark").slice(0, 1), ...signs("here").slice(1)], 0);
  const [dark, here] = p.picture(0, 1);
  p.hit(0, 100); p.hit(1, 100);
  p.picture(100, 1);
  for (let t = 300; p.moving(t); t += STEP_MS) { p.picture(t, 1); assert.ok(t < 2000); }
  assert.deepEqual(p.picture(2000, 1).slice(0, 2), [dark, here]);
});

test("lit for as long as the drawn pad is, and let go when its screen is gone", () => {
  const p = new PadLights();
  p.show(signs("here"), 0);
  p.light(5, true, 0); p.light(6, true, 0);
  assert.equal(bright(p.picture(5000, 1)[5]), 255);
  p.light(5, false, 5000);
  p.letGo(5000);
  p.picture(5000, 1); p.picture(5500, 1);
  assert.ok(p.picture(6000, 1).every((c) => bright(c) < 80));
});

/** The most rises in any second, whatever is thrown at a pad. A rise: up by a tenth of full light from where it last was low. */
function flashes(run: (p: PadLights, t: number) => void, look: Look): number {
  const p = new PadLights();
  p.show(signs(look), 0);
  let edge = bright(p.picture(0, 1)[0]), up = false;
  const rises: number[] = [];
  for (let t = 10; t < 12_000; t += 10) {
    run(p, t);
    const b = bright(p.picture(t, 1)[0]);
    if (up ? b >= edge : b <= edge) edge = b;
    else if (Math.abs(b - edge) > 0.1 * 255) { up = !up; edge = b; if (up) rises.push(t); }
  }
  return Math.max(0, ...rises.map((r) => rises.filter((x) => x >= r && x < r + 1000).length));
}

test("never more than three rises in a second on a pad, however fast he drums or a scene blinks", () => {
  for (const look of ["dark", "here", "on", "try", "now"] as Look[]) {
    for (const every of [50, 90, 130, 200, 260, 330, 340, 400, 430, 500, 620]) {
      assert.ok(flashes((p, t) => { if (t % every < 10) p.hit(0, t); }, look) <= 3, `a hit every ${every} ms on ${look}`);
      assert.ok(flashes((p, t) => { if (t % every < 10) p.light(0, (t / every | 0) % 2 === 0, t); }, look) <= 3, `lit and not every ${every} ms on ${look}`);
      assert.ok(flashes((p, t) => { if (t % every < 10) p.show(signs((t / every | 0) % 2 ? look : "on"), t); }, look) <= 3, `another meaning every ${every} ms on ${look}`);
      assert.ok(flashes((p, t) => { if (t % every < 10) p.voice(Math.random()); }, look) <= 3, `a voice every ${every} ms on ${look}`);
    }
  }
  assert.ok(flashes((p, t) => { if (t % 500 < 10) p.hit(0, t); }, "here") >= 2, "and the counting counts");
  // Two rises are at least HOLD_MS apart. Four in a second would need three gaps under a second in
  // all, and the helper can bring the first and the last together by a quarter of one.
  assert.ok(3 * HOLD_MS - 250 > 1000);
});

test("breathing is slow, never dark, starts by rising, and all pads breathe together", () => {
  const p = new PadLights();
  p.show([...signs("here").slice(0, 15), ...signs("try").slice(0, 1)], 0);
  p.show(signs("try"), 700);
  const seen: number[] = [];
  for (let t = 700; t < 700 + 2 * BREATH_MS; t += STEP_MS) {
    const now = p.picture(t, 1);
    assert.equal(new Set(now).size, 1);
    assert.ok(p.moving(t));
    seen.push(bright(now[0]));
  }
  assert.ok(Math.min(...seen) > 20 && Math.max(...seen) > 170 && Math.max(...seen) < 255);
  const turns = seen.filter((v, k) => k > 0 && k < seen.length - 1 && v > seen[k - 1] && v >= seen[k + 1]).length;
  assert.ok(turns <= 3, `${turns} breaths in ${2 * BREATH_MS} ms`);
});

test("the pad a song waits for is at its brightest at once, breathes down and never far, and the next one starts anew", () => {
  const p = new PadLights(), due = (k: number) => signs("here").map((s, i): PadSign => (i === k ? { ...s, look: "now" } : s));
  p.show(signs("here"), 0);
  const calm = bright(p.picture(0, 1)[4]);
  for (const [k, at] of [[4, 1000], [9, 1900]]) {
    p.show(due(k), at);
    const first = bright(p.picture(at, 1)[k]), seen: number[] = [];
    for (let t = at; t < at + 800; t += 20) seen.push(bright(p.picture(t, 1)[k]));
    assert.equal(Math.max(...seen), first, "nothing after the first moment is brighter");
    assert.ok(Math.min(...seen) > 2 * calm, "and it stands out from the others all the time");
    assert.ok(p.moving(at));
  }
});

test("no colour that leaves is a saturated red, at any brightness", () => {
  for (let r = 0; r <= 255; r += 15) for (let g = 0; g <= 255; g += 15) for (let b = 0; b <= 255; b += 15) {
    for (const shine of [0.0001, 0.01, 0.03, 0.1, 0.5, 1]) {
      const [x, y, z] = rgb(ledColour([r, g, b], shine));
      assert.ok(x / (x + y + z) < 0.8, `${[r, g, b]} at ${shine} gave ${[x, y, z]}`);
      assert.ok(Math.max(x, y, z) >= 4 && Math.max(x, y, z) <= 255);
    }
  }
});

test("a colour is its hue in light, not the screen's pale numbers", () => {
  const [r, g, b] = rgb(ledColour(AMBER, 1));
  assert.ok(r === 255 && g > 60 && g < 110 && b < 25, `amber: ${[r, g, b]}`);
  const [x, y, z] = rgb(ledColour(BLUE, 1));
  assert.ok(z === 255 && y < 70 && x < 20, `blue: ${[x, y, z]}`);
  const w = rgb(ledColour([240, 240, 240], 1));
  assert.ok(w[0] === 255 && w[1] < w[2], "white evens the diodes out");
  assert.equal(ledColour([30, 14, 6], 1), ledColour([30, 14, 6], 1));
  assert.ok(bright(ledColour([40, 30, 8], 1)) === 255, "a dark drawing is not a dark pad");
});

test("three steps, and the evening and night much dimmer", () => {
  assert.deepEqual([18, 19, 23, 0, 6, 7].map(isNight), [false, true, true, true, true, false]);
  assert.deepEqual([1, 2, 3].map((l) => brightness(l, 12)), [...LEVELS]);
  for (const l of [1, 2, 3]) assert.ok(brightness(l, 20) <= brightness(l, 12) / 4);
  assert.equal(brightness(9, 12), LEVELS[1], "anything else is the middle one");
  const p = new PadLights();
  p.show(signs("here"), 0);
  p.hit(0, 0);
  const night = p.picture(0, brightness(2, 21));
  assert.ok(bright(night[0]) <= 26 && bright(night[1]) >= 4 && bright(night[0]) > 3 * bright(night[1]), "and a hit still stands out");
});

test("his voice lifts the dim pads only, never as far as chosen or hit", () => {
  const p = new PadLights();
  p.show([...signs("here").slice(0, 4), ...signs("on").slice(0, 4), ...signs("dark").slice(0, 8)], 0);
  const quiet = p.picture(0, 1);
  p.voice(1);
  const loud = p.picture(10, 1);
  assert.ok(bright(loud[0]) > bright(quiet[0]) && bright(loud[0]) < bright(quiet[4]));
  assert.deepEqual(loud.slice(4), quiet.slice(4));
});
