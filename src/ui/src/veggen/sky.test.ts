import { test } from "node:test";
import assert from "node:assert/strict";
import type { WeatherKind } from "./api.ts";
import { PHASES, SAVER_TEXT, contrast, moodOf, palette, phaseAt, phaseFor, seeded, skyScene, type Mood } from "./sky.ts";

const KINDS: (WeatherKind | null)[] = ["sol", "natt", "delvis", "sky", "tåke", "regn", "sludd", "snø", "torden", "vind", null];
const MOODS: Mood[] = ["klar", "lett", "grå", "tåke", "storm"];
const at = (h: number, month = 11) => new Date(2026, month, 5, h, 30);

test("the window's night is the wall's dusk; before ten is morning, and winter dusk comes early", () => {
  assert.equal(phaseAt(at(21), "kveld"), "natt");
  assert.equal(phaseAt(at(6), "dag"), "morgen"); // a morning the alarm lit
  assert.equal(phaseAt(at(8), "dag"), "morgen");
  assert.equal(phaseAt(at(12), "dag"), "dag");
  assert.equal(phaseAt(at(15), "dag"), "skumring");
  assert.equal(phaseAt(at(15, 5), "dag"), "dag");
  assert.equal(phaseAt(at(17, 5), "dag"), "skumring");
  assert.equal(phaseFor("?himmel=natt", at(12), "dag"), "natt");
  assert.equal(phaseFor("?himmel=midnatt", at(12), "dag"), "dag");
});

test("every weather has a mood, and no weather is a clear sky, never a made-up storm", () => {
  assert.equal(moodOf(null), "klar");
  assert.equal(moodOf("sol"), "klar");
  assert.equal(moodOf("natt"), "klar");
  assert.equal(moodOf("delvis"), "lett");
  assert.equal(moodOf("tåke"), "tåke");
  assert.equal(moodOf("torden"), "storm");
  for (const k of ["sky", "regn", "sludd", "snø", "vind"] as const) assert.equal(moodOf(k), "grå");
});

test("every line the window writes (clock, weather, the day) meets its contrast bar on every sky", () => {
  for (const ph of PHASES) for (const m of MOODS) {
    const p = palette(ph, m);
    for (const [role, t] of Object.entries(SAVER_TEXT)) {
      const c = contrast(p[t.ink], p.textBg);
      // Main text 7:1; small, quieter text 4.5:1; and the main ink is held to 7:1 even when small.
      assert.ok(c >= (t.ink === "ink" ? 7 : 4.5), `${ph}/${m} ${role} ${c.toFixed(2)}`);
    }
  }
});

test("the time and the words can be read on every sky, at every hour", () => {
  for (const ph of PHASES) for (const m of MOODS) {
    const p = palette(ph, m);
    assert.ok(contrast(p.ink, p.textBg) >= 7, `${ph}/${m} ink ${contrast(p.ink, p.textBg).toFixed(2)}`);
    assert.ok(contrast(p.ink2, p.textBg) >= 4.5, `${ph}/${m} ink2 ${contrast(p.ink2, p.textBg).toFixed(2)}`);
  }
});

test("the night window is dark, and a grey day is greyer than a clear one", () => {
  for (const m of MOODS) assert.ok(contrast(palette("natt", m).top, "#000000") < 1.6, m);
  assert.notEqual(palette("dag", "grå").top, palette("dag", "klar").top);
});

test("each weather looks like itself", () => {
  const names = (k: WeatherKind | null, ph: (typeof PHASES)[number] = "dag") => skyScene(k, ph, 1280, 720).layers.map((l) => l.name);
  assert.ok(names("sol").includes("sun") && !names("sol").includes("cloud"));
  assert.ok(names("sol", "natt").includes("moon") && names("sol", "natt").includes("stars"));
  assert.ok(names("natt", "natt").includes("moon"));
  assert.ok(names("delvis").includes("sun") && names("delvis").includes("cloud"));
  assert.ok(!names("sky").includes("sun") && names("sky").filter((n) => n === "cloud").length >= 3);
  assert.ok(names("tåke").includes("haze"));
  assert.ok(names("regn").includes("rain") && !names("regn").includes("snow"));
  assert.ok(names("snø").includes("snow") && !names("snø").includes("rain"));
  assert.ok(names("sludd").includes("snow") && names("sludd").includes("rain"));
  assert.ok(names("torden").includes("flash") && names("torden").includes("rain"));
  for (const k of KINDS) if (k !== "torden") assert.ok(!names(k).includes("flash"), String(k));
});

test("every scene is cheap: few layers, only transform and opacity moving, nothing the GPU must repaint", () => {
  for (const ph of PHASES) for (const k of KINDS) {
    const s = skyScene(k, ph, 2560, 1440);
    assert.ok(s.layers.length <= 10, `${ph}/${k}: ${s.layers.length} layers`);
    for (const l of s.layers) {
      assert.doesNotMatch(l.background, /filter|blur|blend/i);
      for (const f of l.frames ?? []) for (const key of Object.keys(f)) assert.ok(["transform", "opacity", "offset", "easing"].includes(key), key);
      if (l.frames) assert.ok(l.duration && l.duration > 0);
    }
  }
});

test("rain and snow are a tiled layer per depth, each moving whole tiles per loop, so it never jumps", () => {
  for (const k of ["regn", "snø", "sludd", "torden"] as const) {
    const fallers = skyScene(k, "dag", 1280, 720).layers.filter((l) => l.name === "rain" || l.name === "snow");
    assert.ok(fallers.length >= 1 && fallers.length <= 2, k);
    for (const l of fallers) {
      const [, tw, th] = l.background.match(/\/ (\d+)px (\d+)px repeat/)!.map(Number);
      const at = (t: string) => t.match(/translate3d\(([-\d.]+)px, ([-\d.]+)px/)!.slice(1).map(Number);
      const [x0, y0] = at(l.frames![0].transform!), [x1, y1] = at(l.frames![1].transform!);
      assert.equal(tw, th);
      // A whole number of tiles each way: the loop has no seam.
      assert.equal(Math.abs((y1 - y0) % th), 0);
      assert.equal(Math.abs((x1 - x0) % tw), 0);
      if (l.name === "rain") assert.ok(x1 - x0 < 0, "rain falls along its lean");
      assert.doesNotMatch(l.frames![0].transform!, /rotate/); // never turned
      assert.ok(l.width <= 1280 + Math.abs(x1 - x0) && l.height <= 720 + (y1 - y0));
      assert.equal(l.easing, "linear");
    }
  }
});

test("clouds and haze slide by exactly their own width, for a seamless crossing", () => {
  for (const l of skyScene("tåke", "dag", 1280, 720).layers.concat(skyScene("sky", "dag", 1280, 720).layers)) {
    if (l.name !== "cloud" && l.name !== "haze") continue;
    assert.equal(l.width, 2560);
    assert.match(l.frames![1].transform!, /translate3d\(-1280px, 0px, 0\)/);
  }
});

test("thunder is a soft paling, at most once a minute, never a strobe", () => {
  const f = skyScene("torden", "natt", 1280, 720).layers.find((l) => l.name === "flash")!;
  assert.ok(f.duration! >= 60_000);
  assert.ok(Math.max(...f.frames!.map((x) => x.opacity ?? 0)) <= 0.2);
  const lit = f.frames!.filter((x) => (x.opacity ?? 0) > 0);
  assert.ok(lit.length <= 2);
});

test("the same scene is drawn the same every time", () => {
  assert.deepEqual(skyScene("delvis", "morgen", 1280, 720), skyScene("delvis", "morgen", 1280, 720));
  const r = seeded(4);
  assert.ok(r() >= 0 && r() < 1);
});
