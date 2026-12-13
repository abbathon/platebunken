/**
 * A message may wake her screen (chatRoutes.ts, wakeFor): only with chat on for her, only in the
 * wall's day (07–19), only on the kiosk that shows her, and never over the parent's own command.
 *
 *   node --test src/server/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../store/db.ts";
import { createProfile } from "../store/profiles.ts";
import { setChatEnabled } from "../store/chat.ts";
import { newDeviceSecret } from "./device.ts";
import { recordMachine, forgetMachines } from "./machine.ts";
import { commandState, forgetCommands, queueCommand, takeCommand } from "./kioskCommands.ts";
import { inWakeHours, noteModeShows, wakeFor } from "./chatRoutes.ts";

const HER = "child_b";
const at = (h: number, m = 0) => new Date(2026, 11, 14, h, m);

function setup() {
  forgetMachines(); forgetCommands();
  const db = openStore(":memory:");
  createProfile(db, { id: HER, label: "child B", gate: "open-with-review", text: true, search: true });
  recordMachine({ battery: null, system: { uptimeSec: 1 } } as never, at(12).getTime(), { id: "kiosk-2", profile: HER });
  return db;
}

test("the wall's day is 07:00 to 18:59", () => {
  assert.equal(inWakeHours(at(6, 59)), false);
  assert.equal(inWakeHours(at(7, 0)), true);
  assert.equal(inWakeHours(at(18, 59)), true);
  assert.equal(inWakeHours(at(19, 0)), false);
});

test("wake: only with chat on and her device secret set, in the day, on her kiosk", () => {
  const db = setup();
  assert.equal(wakeFor(db, HER, at(12)), false, "chat off: the note never woke the screen");
  setChatEnabled(db, HER, true);
  assert.equal(wakeFor(db, HER, at(12)), false, "no device secret: chat is not on yet");
  newDeviceSecret(db, HER);
  assert.equal(wakeFor(db, HER, at(20)), false, "at night it waits, silent");
  assert.equal(wakeFor(db, HER, at(12)), true);
  assert.deepEqual(takeCommand("kiosk-2", at(12).getTime())?.command, "wake");
});

test("wake never replaces a command the parent queued", () => {
  const db = setup();
  setChatEnabled(db, HER, true);
  newDeviceSecret(db, HER);
  queueCommand("kiosk-2", "reload", at(12).getTime());
  assert.equal(wakeFor(db, HER, at(12, 1)), false);
  assert.equal(commandState("kiosk-2", at(12, 1).getTime())!.command, "reload");
});

test("a chat wake waits two minutes for the kiosk, not ten: 18:59 never lights the room at 19:05", () => {
  const db = setup();
  setChatEnabled(db, HER, true);
  newDeviceSecret(db, HER);
  assert.equal(wakeFor(db, HER, at(18, 59)), true);
  assert.equal(takeCommand("kiosk-2", at(19, 5).getTime()), null);
});

test("note mode: today's from Pappa only, and read aloud only 07–19", () => {
  const m = (d: Date, contactId = "dad", direction: "in" | "out" = "in") => ({ contactId, direction, createdAt: d.toISOString() });
  assert.equal(noteModeShows(m(at(8)), "dad", at(12)), true);
  assert.equal(noteModeShows(m(new Date(2026, 11, 13, 8)), "dad", at(12)), false, "yesterday's is history");
  assert.equal(noteModeShows(m(at(8), "gran"), "dad", at(12)), false);
  assert.equal(noteModeShows(m(at(8), "dad", "out"), "dad", at(12)), false);
  assert.equal(noteModeShows(m(at(8)), "dad", at(20), true), false, "not read aloud at night");
  assert.equal(noteModeShows(m(at(8)), "dad", at(20)), true, "still shown");
});

test("a chat wake at 18:59:30 lapses at 19:00, not two minutes later", () => {
  const db = setup();
  setChatEnabled(db, HER, true);
  newDeviceSecret(db, HER);
  const t = new Date(2026, 11, 14, 18, 59, 30);
  assert.equal(wakeFor(db, HER, t), true);
  assert.equal(takeCommand("kiosk-2", new Date(2026, 11, 14, 19, 0, 5).getTime()), null);
});
