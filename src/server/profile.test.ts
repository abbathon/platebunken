/**
 * Which profile a request is for (docs/plans/2026-11-29-studio-and-sibling.md §5.3).
 *
 *   node --test src/server/
 *
 * The rule that matters: a request that says nothing is the default profile, exactly as
 * before profiles existed. The existing kiosk sends nothing and must keep getting his crate.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { IncomingMessage } from "node:http";
import { bindingCookie, requestedProfile, PROFILE_COOKIE, PROFILE_HEADER } from "./profile.ts";

const req = (url: string, headers: Record<string, string> = {}) =>
  ({ url, headers }) as unknown as IncomingMessage;

test("a request that names no profile names none, so the default is used", () => {
  assert.equal(requestedProfile(req("/api/crate"), "child"), null);
  assert.equal(requestedProfile(req("/api/review"), "parent"), null);
});

test("child routes: header beats query beats cookie", () => {
  const cookie = { cookie: `other=1; ${PROFILE_COOKIE}=from-cookie` };
  assert.equal(requestedProfile(req("/api/crate", cookie), "child"), "from-cookie");
  assert.equal(requestedProfile(req("/api/crate?profile=from-query", cookie), "child"), "from-query");
  assert.equal(
    requestedProfile(req("/api/crate?profile=from-query", { ...cookie, [PROFILE_HEADER]: "from-header" }), "child"),
    "from-header",
  );
});

test("parent routes ignore the kiosk's cookie, so /admin stays the default profile's", () => {
  const cookie = { cookie: `${PROFILE_COOKIE}=her` };
  assert.equal(requestedProfile(req("/api/review", cookie), "parent"), null);
  assert.equal(requestedProfile(req("/api/review?profile=her", cookie), "parent"), "her");
});

test("an empty value is no value", () => {
  assert.equal(requestedProfile(req("/api/crate?profile="), "child"), null);
  assert.equal(requestedProfile(req("/api/crate", { [PROFILE_HEADER]: " " }), "child"), null);
});

test("the page served with ?profile= binds the kiosk with a cookie; without it, nothing is set", () => {
  assert.equal(bindingCookie("/"), null, "the existing kiosk URL sets nothing at all");
  assert.equal(bindingCookie("/index.html"), null);
  const c = bindingCookie("/?profile=child_b")!;
  assert.match(c, new RegExp(`^${PROFILE_COOKIE}=child_b;`));
  assert.match(c, /Path=\//);
  assert.match(c, /SameSite=Strict/);
});

test("a value that is not a profile id is never put in a cookie", () => {
  assert.equal(bindingCookie("/?profile=" + encodeURIComponent("a;b=c")), null);
  assert.equal(bindingCookie("/?profile=" + "x".repeat(40)), null);
});
