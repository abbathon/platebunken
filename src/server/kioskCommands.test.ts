import { test } from "node:test";
import assert from "node:assert/strict";
import {
  COMMAND_TTL_MS, cancelCommand, commandState, forgetCommands, isKioskCommand, isKioskName, queueCommand, takeCommand,
} from "./kioskCommands.ts";

test("a command is taken once, by its own kiosk only", () => {
  forgetCommands();
  const c = queueCommand("kiosk-1", "reload", 1000);
  assert.equal(takeCommand("kiosk-2", 1001), null);
  assert.deepEqual(takeCommand("kiosk-1", 1002), { id: c.id, command: "reload" });
  assert.equal(takeCommand("kiosk-1", 1003), null, "one-shot");
  assert.equal(commandState("kiosk-1", 1004)!.state, "taken");
});

test("a newer command replaces one not yet taken; an old one expires untaken", () => {
  forgetCommands();
  queueCommand("kiosk-1", "reboot", 0);
  queueCommand("kiosk-1", "reload", 10);
  assert.equal(takeCommand("kiosk-1", 20)!.command, "reload");
  queueCommand("kiosk-1", "reboot", 100);
  assert.equal(takeCommand("kiosk-1", 100 + COMMAND_TTL_MS + 1), null, "a reboot is never late");
  assert.equal(commandState("kiosk-1", 100 + COMMAND_TTL_MS + 1)!.state, "expired");
});

test("Angre takes back a waiting command, never one the kiosk already has", () => {
  forgetCommands();
  const a = queueCommand("kiosk-1", "restart", 0);
  assert.equal(cancelCommand("kiosk-1", "other"), false);
  assert.equal(cancelCommand("kiosk-1", a.id), true);
  assert.equal(takeCommand("kiosk-1", 1), null);
  const b = queueCommand("kiosk-1", "restart", 2);
  takeCommand("kiosk-1", 3);
  assert.equal(cancelCommand("kiosk-1", b.id), false);
});

test("only the known commands (reload, restart, reboot, wake) and plain kiosk names", () => {
  assert.ok(isKioskCommand("wake"));
  assert.ok(isKioskCommand("reboot"));
  assert.ok(!isKioskCommand("rm -rf /"));
  assert.ok(!isKioskCommand("shutdown"));
  assert.ok(isKioskName("kiosk-2"));
  assert.ok(!isKioskName("../etc"));
  assert.ok(!isKioskName(""));
});
