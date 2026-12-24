/**
 * Her wall reads nothing aloud: she reads well, and the owner had the voice taken out
 * (2026-12-24). The server's half is in herHome.test.ts; this is the page's: no file of hers
 * asks for speech, from the server or from the browser, and no word on screen offers it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

test("no file of her page asks for a voice, or offers one", () => {
  const files = readdirSync(import.meta.dirname, { recursive: true, encoding: "utf8" }).filter((f) => /\.(ts|css)$/.test(f) && !f.endsWith(".test.ts"));
  assert.ok(files.includes("main.ts") && files.includes(join("spill", "ui.ts")));
  for (const f of files) {
    const text = readFileSync(join(import.meta.dirname, f), "utf8");
    for (const no of [/\/api\/speaker\/say/, /\/api\/chat\/speak/, /speechSynthesis/, /les(es)? opp\b/i, /readAloud/]) assert.ok(!no.test(text), `${f}: ${no}`);
  }
});
