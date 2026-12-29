/**
 * The /admin page, as a served string.
 *
 * Two of these guard bugs this project has already paid for once, and neither is visible to
 * the type checker: a backtick inside the template literal that silently truncates the page,
 * and a value pasted into JavaScript without being escaped.
 *
 *   node --test src/server/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { adminHtml } from "./admin.ts";

test("no PIN is in the page: the login is checked by the server", () => {
  const page = adminHtml();
  assert.equal(/var PIN\b/.test(page), false, "the old child gate compared a code in the page");
  assert.ok(page.includes("/api/review/login"), "the keypad posts to the server");
  assert.ok(page.includes("/api/review/session"), "a phone still logged in skips the keypad");
  assert.equal(page.includes("x-platebunken-pin"), false, "and nothing in the page sends a PIN per action");
});

test("the queue is not in the page until the gate is passed", () => {
  // The gate is a child gate and nothing more, but it must at least not render the two
  // buttons that decide a child's music behind a screen that looks locked.
  const page = adminHtml();
  const gateAt = page.indexOf('id="gate"');
  const appAt = page.indexOf('id="app"');
  assert.ok(gateAt > -1 && appAt > gateAt, "the gate comes first");
  assert.match(page, /<div id="app" hidden>/, "and the queue starts hidden");
});

test("the page carries no backtick, which would truncate it", () => {
  // The whole file is one template literal. A backtick in the markup, a CSS rule or a comment
  // ends the string early and the page is served half-built. It has happened here before, in
  // a SQL comment, and took down a migration.
  const source = readFileSync(new URL("./admin.ts", import.meta.url), "utf8");
  const start = source.indexOf("const ADMIN_HTML = `") + 20;
  const end = source.lastIndexOf("`");
  const inner = source.slice(start, end);
  assert.equal((inner.match(/`/g) ?? []).length, 0);
  assert.equal((inner.match(/(?<!\\)\$\{/g) ?? []).length, 0, "and no accidental interpolation");
});

test("the page is self-contained: no external script or stylesheet", () => {
  // It is opened on a phone that may be on a network with no route off the LAN, and it must
  // not depend on a CDN to render the review queue.
  const page = adminHtml();
  assert.equal(/<script[^>]+src=/.test(page), false);
  assert.equal(/<link[^>]+stylesheet/.test(page), false);
});

test("the page's script is valid JavaScript", () => {
  // A syntax error here is a blank queue on the parent's phone, and nothing else would say so.
  const page = adminHtml();
  const script = page.slice(page.indexOf("<script>") + 8, page.lastIndexOf("</script>"));
  assert.doesNotThrow(() => new Function(script));
});

/** Names given twice in one scope of a script: the later function takes the place of the earlier, and nothing says so. */
function clashes(script: string): string[] {
  const out: string[] = [];
  const walk = (n: ts.Node): void => {
    if (ts.isSourceFile(n) || ts.isBlock(n) || ts.isCaseOrDefaultClause(n)) {
      const functions = new Set<string>(), others = new Set<string>();
      for (const s of n.statements) {
        if (ts.isFunctionDeclaration(s) && s.name) {
          if (functions.has(s.name.text)) out.push(s.name.text);
          functions.add(s.name.text);
        }
        if (ts.isVariableStatement(s)) for (const d of s.declarationList.declarations) if (ts.isIdentifier(d.name)) others.add(d.name.text);
      }
      for (const name of others) if (functions.has(name)) out.push(name);
    }
    ts.forEachChild(n, walk);
  };
  walk(ts.createSourceFile("page.js", script, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS));
  return out;
}

test("no two functions of the page have one name", () => {
  // Two were called paintGames from 0.9.67 to 0.9.75. The later one won, and the card for his studio
  // games was gone for all that time: valid JavaScript, and no error anywhere (review N1).
  assert.deepEqual(clashes("(function () { function a() {} { function b() {} } function a() {} function b() { var c = 1; function c() {} } })()"), ["a", "c"]);
  const page = adminHtml();
  assert.deepEqual(clashes(page.slice(page.indexOf("<script>") + 8, page.lastIndexOf("</script>"))), []);
});

test("the weekly digest tab starts hidden, so a one-child household sees the page as before", () => {
  const page = adminHtml();
  assert.match(page, /<button class="tab" role="tab" id="tab-week" data-tab="week" hidden>/);
  assert.ok(page.includes("/api/review/digest?days=7&profile="), "it reads the digest for a named profile");
});

test("blocked records are drawn with an undo, in Søk and in Uke", () => {
  const page = adminHtml();
  assert.ok(page.includes('"chip blocked", "blokkert"'), "the mark");
  assert.equal((page.match(/\/api\/blocks\/remove/g) ?? []).length, 3, "an unblock in Søk and in Uke, and Angre on a new block");
});

test("the hidden attribute is made to actually hide things", () => {
  // `hidden` is only display:none in the UA stylesheet, so any author display rule beats it.
  // `.gate` is display:grid, so hiding it did nothing: the gate stayed on screen behind the
  // unlocked queue. Caught in a browser, not by any test or type — hence this one.
  assert.match(adminHtml(), /\[hidden\]\s*\{\s*display:\s*none\s*!important/);
});

test("Oppsett: every card has a name in the row of ways to it, and what matters most is first", () => {
  const page = adminHtml(), setup = page.slice(page.indexOf('<section id="view-setup"'), page.indexOf("</section>", page.indexOf('<section id="view-setup"')));
  const cards = [...setup.matchAll(/^ {4}<(?:div|form) class="note"[^>]*>/gm)].map((m) => m[0]);
  for (const c of cards) assert.match(c, / data-jump="[^"]+"/, c);
  assert.deepEqual(cards.slice(0, 2).map((c) => /id="([^"]+)"/.exec(c)![1]), ["kset", "bt-box"], "the speaker with its volume limit, and bedtime");
});

test("Videoer starts hidden and appears only for the profile the server gives videos", () => {
  const page = adminHtml();
  assert.match(page, /<button class="tab" role="tab" id="tab-videos" data-tab="videos" hidden>Videoer<\/button>/);
  assert.ok(page.includes("p.videos"), "the tab follows /api/profiles' videos flag");
  for (const route of ["/api/review/videos/import", "/api/review/videos/retry", "/api/review/videos/remove", "/api/review/videos/delete", "/api/review/videos/sync", "/api/review/videos/convert-retry"]) {
    assert.ok(page.includes(route), route);
  }
  assert.ok(page.includes("confirm: true"), "Slett fila sends its confirmation, after the two-step button");
});

test("a place's point is read as people copy it: with commas or points, either way round, or out of a link", () => {
  const src = /function nkPoint\(text\) \{[\s\S]*?\n {2}\}/.exec(adminHtml())![0], read = new Function(`${src}; return nkPoint;`)() as (t: string) => [number, number] | null;
  for (const t of ["59.75, 10.55", "59,75, 10,55", "10.55 59.75", "https://maps.example/@59.75,10.55,12z", "59.75,10.55"]) assert.deepEqual(read(t), [10.55, 59.75], t);
  assert.equal(read("tull"), null); assert.equal(read(""), null); assert.equal(read("59.75"), null);
});
