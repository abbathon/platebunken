import { test } from "node:test";
import assert from "node:assert/strict";
import { SESSION_DAYS, createAdminSessions } from "./adminSession.ts";

const SECRET = "a".repeat(64);

test("a session holds for SESSION_DAYS and not a second longer", () => {
  let t = 1_800_000_000_000;
  const s = createAdminSessions({ secret: () => SECRET, pin: "24681357", now: () => t });
  const tok = s.issue();
  t += (SESSION_DAYS * 86400 - 1) * 1000;
  assert.equal(s.valid(tok), true);
  t += 2000;
  assert.equal(s.valid(tok), false);
});

test("a new NOTE_PIN or a new secret logs every phone out; garbage is never a login", () => {
  const tok = createAdminSessions({ secret: () => SECRET, pin: "24681357" }).issue();
  assert.equal(createAdminSessions({ secret: () => SECRET, pin: "24681357" }).valid(tok), true);
  assert.equal(createAdminSessions({ secret: () => SECRET, pin: "11112222" }).valid(tok), false);
  assert.equal(createAdminSessions({ secret: () => "b".repeat(64), pin: "24681357" }).valid(tok), false);
  const s = createAdminSessions({ secret: () => SECRET, pin: "24681357" });
  for (const bad of [null, "", "x", "1.2", `${tok}x`, "99999999999.abc"]) assert.equal(s.valid(bad), false, String(bad));
  assert.equal(createAdminSessions({ secret: () => SECRET, pin: "" }).valid(tok), false, "no PIN configured: no logins");
});
