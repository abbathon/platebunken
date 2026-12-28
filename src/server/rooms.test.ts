import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRooms, drawingFault, lampsIn } from "./rooms.ts";

const svg = (inside = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><style>.a{fill:url(#g)}</style>${inside}</svg>`;
const lamp = (k: string, label: string) => `<g class="lamp" data-lamp="${k}" role="switch" aria-label="${label}"><polygon class="hit" points="0,0 1,1 1,0"/></g>`;

test("the lamps of a drawing: each once, with the word the parent reads", () => {
  assert.deepEqual(lampsIn(svg(lamp("roof", "Roof &amp; all") + lamp("shelf", "Shelf") + lamp("roof", "Again") + lamp("Not One", "x") + `<g data-lamp="bare"/>`)),
    [{ k: "roof", label: "Roof & all" }, { k: "shelf", label: "Shelf" }, { k: "bare", label: "bare" }]);
});

test("a drawing goes into the child's page, so one that could do more than be seen is refused", () => {
  assert.equal(drawingFault(svg(lamp("roof", "Roof"))), null);
  assert.equal(drawingFault(`<?xml version="1.0"?>\n${svg()}`), null);
  for (const bad of ["<script>1</script>", "<foreignObject/>", `<image href="x"/>`, `<a>x</a>`, `<use href="#a"/>`, `<g onclick="x()"/>`, `<g\nonload = "x()"/>`,
    `<style>@import "x"</style>`, `<g style="fill:url(https://example.org/x)"/>`, `<g style="fill:url( 'x' )"/>`]) assert.notEqual(drawingFault(svg(bad)), null, bad);
  assert.notEqual(drawingFault("<!doctype html><svg></svg>"), null);
  assert.notEqual(drawingFault(svg("x".repeat(1_000_001))), null);
});

test("a room is a file beside the store: absent, there, another one, refused, gone", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "rooms-")), said: string[] = [];
  t.after(() => rmSync(dir, { recursive: true }));
  const rooms = createRooms(dir, (l) => said.push(l)), file = join(dir, "child_b.svg");
  let clock = 1_700_000_000;
  const put = (s: string) => { writeFileSync(file, s); utimesSync(file, ++clock, clock); };
  assert.equal(rooms.of("child_b"), null);
  put(svg(lamp("roof", "Roof")));
  const first = rooms.of("child_b")!;
  assert.deepEqual(first.lamps, [{ k: "roof", label: "Roof" }]);
  assert.equal(rooms.of("child_b"), first, "read once");
  assert.equal(rooms.of("child_a"), null, "a room is one child's");
  put(svg(lamp("shelf", "Shelf")));
  const second = rooms.of("child_b")!;
  assert.deepEqual([second.lamps[0]!.k, second.v === first.v], ["shelf", false]);
  put(svg("<script/>"));
  assert.equal(rooms.of("child_b"), null); rooms.of("child_b");
  assert.deepEqual(said, ["child_b.svg is not shown: a script, a picture or a link"], "said once, not at every look");
  rmSync(file);
  assert.equal(rooms.of("child_b"), null);
  assert.equal(rooms.of("../store"), null);
});
