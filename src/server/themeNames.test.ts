import { test } from "node:test";
import assert from "node:assert/strict";
import { CRATE_THEMES, WALL_THEMES } from "./themeNames.ts";
import { THEMES } from "../theme/themes.ts";
import { TEMA } from "../ui/src/veggen/logic.ts";

test("/admin's theme names are the crate's and the wall's, in their order", () => {
  assert.deepEqual(CRATE_THEMES.map((t) => [t.id, t.label]), THEMES.map((t) => [t.id, t.label]));
  assert.deepEqual(WALL_THEMES.map((t) => [t.id, t.label, !!t.season]), TEMA.map((t) => [t.id, t.name, "season" in t && t.season === true]));
});
