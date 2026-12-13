/**
 * Chat on her wall (chat.ts, schema v11). The fence first: the triggers, tested through raw SQL
 * as well as through the module, so a future code path that walks round chat.ts still meets them.
 *
 *   node --test src/store/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "./db.ts";
import { ensureProfile } from "./crate.ts";
import { createProfile, profileSettings, setProfileSettings } from "./profiles.ts";
import {
  CHAT_TEXT_MAX, FLOOD_PER_HOUR, RECENT_KEEP, addContact, byTelegram, chatCommand, chatEnabled, contacts, ensureChat, eventCounts,
  latestId, markDelivered, markHeard, newEnrolCode, newestUnheard, parentContact, parentChats, presets, presetsFor, purgeBefore,
  receive, recents, recordSpoken, redeemEnrol, removeContact, savePresets, sendFromWall, setChatEnabled, setTelegramOffset, since,
  speechFor, starRecent, telegramChatOf, telegramOffset, thread, tickTodo, todoText, todos, undelivered, unnotified,
  SEND_TRIES, NOTICE_TRIES, sendFailed, noticeFailed, unlinkTelegram,
} from "./chat.ts";

const KID = "child_a";
const HER = "child_b";
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m);

function store() {
  const db = openStore(":memory:");
  ensureProfile(db, KID, "child A");
  createProfile(db, { id: HER, label: "child B", gate: "open-with-review", text: true, search: true });
  ensureChat(db, HER, at(1, 8));
  const dad = parentContact(db, HER)!;
  return { db, dad };
}

/* ── the fence, in SQL ────────────────────────────────────────────────── */

test("trigger: his crate (no text) can never have a contact", () => {
  const { db } = store();
  assert.throws(() => db.prepare("INSERT INTO chat_contact (id, profile_id, label, colour, position, added_at, live_at) VALUES ('x', ?, 'Pappa', '#3d6fd6', 0, '2026', '2026')").run(KID), /chat needs a profile with text/);
  assert.throws(() => addContact(db, KID, { label: "Pappa", parent: true }), /chat needs a profile with text/);
  ensureChat(db, KID);
  assert.equal(contacts(db, KID).length, 0, "ensureChat leaves a profile without text alone");
});

test("trigger: no message to or from a contact who is not live on her list", () => {
  const { db, dad } = store();
  const raw = (contact: string, profile = HER) => db.prepare("INSERT INTO chat_message (profile_id, contact_id, direction, text, via, created_at) VALUES (?, ?, 'in', 'hei', 'telegram', '2026')").run(profile, contact);
  raw(dad.id);
  const gran = addContact(db, HER, { label: "Bestemor" });
  assert.throws(() => raw(gran.id), /not on this profile's list/, "not live until her link is used");
  assert.throws(() => raw("nobody"), /not on this profile's list/);
  removeContact(db, HER, dad.id);
  assert.throws(() => raw(dad.id), /not on this profile's list/, "removed: refused at once, both ways");
});

test("trigger: a contact of one profile never carries a message for another", () => {
  const { db, dad } = store();
  createProfile(db, { id: "child_c", label: "child C", gate: "open-with-review", text: true, search: true });
  assert.throws(() => db.prepare("INSERT INTO chat_message (profile_id, contact_id, direction, text, via, created_at) VALUES ('child_c', ?, 'in', 'hei', 'admin', '2026')").run(dad.id), /not on this profile's list/);
});

test("trigger: a preset of another profile cannot stand behind her message", () => {
  const { db, dad } = store();
  createProfile(db, { id: "child_c", label: "child C", gate: "open-with-review", text: true, search: true });
  ensureChat(db, "child_c");
  const theirs = presets(db, "child_c")[0].id;
  assert.throws(() => db.prepare("INSERT INTO chat_message (profile_id, contact_id, direction, text, preset_id, via, created_at) VALUES (?, ?, 'out', 'x', ?, 'wall', '2026')").run(HER, dad.id, theirs), /preset is not this profile's/);
});

test("the text guard is 4000, in the schema too", () => {
  const { db, dad } = store();
  assert.throws(() => db.prepare("INSERT INTO chat_message (profile_id, contact_id, direction, text, via, created_at) VALUES (?, ?, 'in', ?, 'admin', '2026')").run(HER, dad.id, "x".repeat(CHAT_TEXT_MAX + 1)), /CHECK/);
});

/* ── starting, and the note folded in ─────────────────────────────────── */

test("ensureChat: the parent and her starting presets, once", () => {
  const { db, dad } = store();
  ensureChat(db, HER);
  assert.equal(contacts(db, HER).length, 1);
  assert.equal(dad.label, "Pappa");
  assert.ok(dad.parent && dad.live);
  const ps = presets(db, HER);
  assert.deepEqual(ps.map((p) => p.text), ["Be Pappa om å oppdatere timeplan", "Kan du hente meg?", "Når kommer du hjem?", "Jeg er sulten", "Jeg har gjort lekser", "Hør på denne plata!"]);
  assert.deepEqual(ps.filter((p) => p.request).map((p) => p.text), ["Be Pappa om å oppdatere timeplan", "Kan du hente meg?"]);
  assert.equal(ps.find((p) => p.music)!.group, "musikk");
  assert.equal(ps[0].contactId, dad.id, "the timetable request is offered in Pappa's thread only");
  assert.equal(eventCounts(db, HER, "2000").added, 0, "the automatic parent is no news to him");
});

test("ensureChat: a note written again after a rollback is moved too, and a sender on her list keeps it", () => {
  const db = openStore(":memory:");
  createProfile(db, { id: HER, label: "child B", gate: "open-with-review", text: true, search: true });
  ensureChat(db, HER, at(2, 9));
  const mom = addContact(db, HER, { label: "Mamma" });
  redeemEnrol(db, newEnrolCode(db, HER, mom.id).code, "321");
  // An older build (after a rollback) wrote a note again: the next ensureChat moves it.
  setProfileSettings(db, HER, { note: { id: "n2", text: "Middag kl. 17", from: "mamma", setAt: at(3, 7).toISOString(), heardAt: null, spoken: null } });
  ensureChat(db, HER, at(3, 8));
  assert.deepEqual(thread(db, HER, mom.id).map((m) => [m.text, m.via]), [["Middag kl. 17", "note"]]);
  setProfileSettings(db, HER, { note: { id: "n3", text: "Fra en ukjent", from: "onkel", setAt: at(3, 9).toISOString(), heardAt: null, spoken: null } });
  ensureChat(db, HER, at(3, 10));
  assert.equal(thread(db, HER, parentContact(db, HER)!.id).at(-1)!.text, "Fra en ukjent", "a sender not on her list: Pappa's thread");
  ensureChat(db, HER, at(3, 11));
  assert.equal(thread(db, HER, parentContact(db, HER)!.id).length, 1, "moved once: the setting is gone after");
});

test("ensureChat: the old note becomes a message from Pappa, once, keeping heard and spoken", () => {
  const db = openStore(":memory:");
  createProfile(db, { id: HER, label: "child B", gate: "open-with-review", text: true, search: true });
  setProfileSettings(db, HER, { note: { id: "n1", text: "Husk gymtøy!", from: "pappa", setAt: at(2, 7).toISOString(), heardAt: at(2, 8).toISOString(), spoken: { at: at(2, 8).toISOString(), ok: true } } });
  ensureChat(db, HER, at(2, 9));
  ensureChat(db, HER, at(2, 10));
  const dad = parentContact(db, HER)!;
  const t = thread(db, HER, dad.id);
  assert.equal(t.length, 1);
  assert.equal(t[0].text, "Husk gymtøy!");
  assert.equal(t[0].via, "note");
  assert.equal(t[0].direction, "in");
  assert.equal(t[0].heardAt, at(2, 8).toISOString());
  assert.deepEqual(t[0].spoken, { at: at(2, 8).toISOString(), ok: true });
  assert.equal(profileSettings(db, HER).note, null, "the note setting is gone");
});

/* ── sending and receiving ────────────────────────────────────────────── */

test("she sends a preset, her own words, and a music preset with the record", () => {
  const { db, dad } = store();
  const ps = presetsFor(presets(db, HER), dad.id);
  const hungry = ps.find((p) => p.text === "Jeg er sulten")!;
  const a = sendFromWall(db, HER, { contactId: dad.id, presetId: hungry.id }, at(3, 15));
  assert.ok(a.ok && a.message.text === "Jeg er sulten" && a.message.direction === "out" && a.message.presetId === hungry.id);
  const music = ps.find((p) => p.music)!;
  const b = sendFromWall(db, HER, { contactId: dad.id, presetId: music.id, playing: { artist: "Stjernekoret", title: "Hemmelig klubb" } }, at(3, 15, 1));
  assert.ok(b.ok && b.message.text === "Hør på denne plata! Stjernekoret – Hemmelig klubb");
  const long = "pappa ".repeat(500).trim();
  const c = sendFromWall(db, HER, { contactId: dad.id, text: `  ${long}  ` }, at(3, 15, 2));
  assert.ok(c.ok && c.message.text === long, "no cap she meets: 3000 characters go");
  assert.deepEqual(sendFromWall(db, HER, { contactId: dad.id, text: "x".repeat(CHAT_TEXT_MAX + 1) }), { ok: false, reason: "long" });
  assert.deepEqual(sendFromWall(db, HER, { contactId: dad.id, text: "   " }), { ok: false, reason: "empty" });
  assert.deepEqual(sendFromWall(db, HER, { contactId: "nobody", text: "hei" }), { ok: false, reason: "nobody" });
});

test("no limit on her sends", () => {
  const { db, dad } = store();
  for (let i = 0; i < 150; i++) assert.ok(sendFromWall(db, HER, { contactId: dad.id, text: `hei ${i}` }, at(3, 15)).ok);
});

test("a preset for one contact is not offered (or accepted) in another's thread", () => {
  const { db, dad } = store();
  const gran = addContact(db, HER, { label: "Bestemor" });
  redeemEnrol(db, newEnrolCode(db, HER, gran.id).code, "555");
  const timetable = presets(db, HER).find((p) => p.contactId === dad.id)!;
  assert.ok(!presetsFor(presets(db, HER), gran.id).some((p) => p.id === timetable.id));
  assert.deepEqual(sendFromWall(db, HER, { contactId: gran.id, presetId: timetable.id }), { ok: false, reason: "preset" });
});

test("a request makes Pappa's to-do, whoever it went to; he ticks it", () => {
  const { db, dad } = store();
  const gran = addContact(db, HER, { label: "Bestemor" });
  redeemEnrol(db, newEnrolCode(db, HER, gran.id).code, "555");
  const ps = presets(db, HER);
  const timetable = ps.find((p) => p.text.startsWith("Be Pappa"))!;
  const fetch = ps.find((p) => p.text === "Kan du hente meg?")!;
  const a = sendFromWall(db, HER, { contactId: dad.id, presetId: timetable.id }, at(4, 14));
  assert.ok(a.ok && a.todo?.text === "Hun ber deg: oppdatere timeplan");
  const b = sendFromWall(db, HER, { contactId: gran.id, presetId: fetch.id }, at(4, 15));
  assert.ok(b.ok && b.todo?.contactId === gran.id && b.todo.text === "Hun ber deg: Kan du hente meg?");
  assert.equal(todos(db, HER, { open: true }).length, 2);
  assert.ok(tickTodo(db, HER, a.todo!.id, true, at(4, 16)));
  assert.deepEqual(todos(db, HER, { open: true }).map((t) => t.text), ["Hun ber deg: Kan du hente meg?"]);
  assert.equal(todoText("Jeg er sulten"), "Hun ber deg: Jeg er sulten");
});

test("receive: an adult writes; long text is cut at the guard; the flood guard holds", () => {
  const { db, dad } = store();
  const r = receive(db, HER, dad.id, "Hei!  Pizza i kveld? 🍕", "admin", at(5, 15));
  assert.ok(r.ok && r.message.text === "Hei! Pizza i kveld? 🍕" && r.message.direction === "in");
  const long = receive(db, HER, dad.id, "y".repeat(5000), "telegram", at(5, 15));
  assert.ok(long.ok && long.message.text.length === CHAT_TEXT_MAX);
  for (let i = 2; i < FLOOD_PER_HOUR; i++) assert.ok(receive(db, HER, dad.id, `m${i}`, "telegram", at(5, 15, 1)).ok);
  assert.deepEqual(receive(db, HER, dad.id, "one too many", "telegram", at(5, 15, 2)), { ok: false, reason: "flood" });
  assert.ok(receive(db, HER, dad.id, "an hour later", "telegram", at(5, 16, 3)).ok);
  assert.deepEqual(receive(db, HER, "nobody", "hei", "telegram"), { ok: false, reason: "nobody" });
});

test("since, thread, latest, newest unheard, heard and spoken", () => {
  const { db, dad } = store();
  const a = receive(db, HER, dad.id, "en", "admin", at(6, 8));
  sendFromWall(db, HER, { contactId: dad.id, text: "to" }, at(6, 9));
  const c = receive(db, HER, dad.id, "tre", "admin", at(6, 10));
  assert.ok(a.ok && c.ok);
  assert.deepEqual(since(db, HER, 0).map((m) => m.text), ["en", "to", "tre"]);
  assert.deepEqual(since(db, HER, a.message.id).map((m) => m.text), ["to", "tre"]);
  assert.equal(latestId(db, HER), c.message.id);
  assert.deepEqual(thread(db, HER, dad.id, { before: c.message.id, limit: 1 }).map((m) => m.text), ["to"]);
  assert.equal(newestUnheard(db, HER)!.text, "tre");
  assert.equal(markHeard(db, HER, dad.id, c.message.id, at(6, 11)), 2);
  assert.equal(newestUnheard(db, HER), null);
  assert.ok(recordSpoken(db, HER, c.message.id, false, at(6, 11)));
  assert.deepEqual(thread(db, HER, dad.id).at(-1)!.spoken, { at: at(6, 11).toISOString(), ok: false });
  assert.equal(speechFor({ text: "Middag kl. 17 🍝\nKom ned" }, "Pappa"), "Melding fra pappa. Middag kl. 17. Kom ned");
});

/* ── recent texts ─────────────────────────────────────────────────────── */

test("her own texts become quick presets: the newest five, and every starred one stays", () => {
  const { db, dad } = store();
  for (let i = 1; i <= 7; i++) sendFromWall(db, HER, { contactId: dad.id, text: `tekst ${i}` }, at(7, 10, i));
  assert.deepEqual(recents(db, HER).map((r) => r.text), ["tekst 7", "tekst 6", "tekst 5", "tekst 4", "tekst 3"]);
  assert.ok(starRecent(db, HER, "tekst 3", true));
  for (let i = 8; i <= 12; i++) sendFromWall(db, HER, { contactId: dad.id, text: `tekst ${i}` }, at(7, 10, i));
  const r = recents(db, HER);
  assert.equal(r[0].text, "tekst 3");
  assert.ok(r[0].starred);
  assert.equal(r.filter((x) => !x.starred).length, RECENT_KEEP);
  sendFromWall(db, HER, { contactId: dad.id, text: "tekst 10" }, at(7, 11));
  assert.equal(recents(db, HER)[1].text, "tekst 10", "using one again makes it the newest, not a copy");
  const timetable = presets(db, HER)[0];
  sendFromWall(db, HER, { contactId: dad.id, presetId: timetable.id }, at(7, 12));
  assert.ok(!recents(db, HER).some((x) => x.text === timetable.text), "a preset is not a recent text");
  starRecent(db, HER, "tekst 3", false);
  assert.equal(recents(db, HER).length, RECENT_KEEP, "unstarred, it ages out with the rest");
});

/* ── joining by Telegram ──────────────────────────────────────────────── */

test("a join code: single use, ten minutes, and one chat is one contact", () => {
  const { db } = store();
  const gran = addContact(db, HER, { label: "Bestemor" }, at(8, 10));
  assert.ok(!gran.live);
  const { code } = newEnrolCode(db, HER, gran.id, at(8, 10));
  assert.equal(redeemEnrol(db, code, "777", at(8, 10, 11)), null, "expired after ten minutes");
  const fresh = newEnrolCode(db, HER, gran.id, at(8, 10)).code;
  const got = redeemEnrol(db, fresh, "777", at(8, 10, 5))!;
  assert.equal(got.contact.id, gran.id);
  assert.ok(got.contact.live && got.contact.telegram);
  assert.equal(redeemEnrol(db, fresh, "888", at(8, 10, 6)), null, "used once only");
  assert.equal(byTelegram(db, "777")!.contact.label, "Bestemor");
  assert.equal(byTelegram(db, "999"), null);
  assert.equal(telegramChatOf(db, gran.id), "777");
  const aunt = addContact(db, HER, { label: "Tante" });
  assert.equal(redeemEnrol(db, newEnrolCode(db, HER, aunt.id).code, "777"), null, "a chat already linked is not linked twice");
  assert.equal(redeemEnrol(db, "not a code!", "1"), null);
  assert.equal(contacts(db, HER).find((c) => c.id === gran.id)!.telegram, true);
  assert.ok(!JSON.stringify(contacts(db, HER)).includes("777"), "the chat id is never in what routes send");
});

test("a linked contact takes no new link: an old code can never move it to another chat", () => {
  const { db, dad } = store();
  const gran = addContact(db, HER, { label: "Bestemor" });
  const a = newEnrolCode(db, HER, gran.id);
  const b = newEnrolCode(db, HER, gran.id);
  assert.equal(redeemEnrol(db, a.code, "111"), null, "a newer code makes the older one void");
  assert.ok(redeemEnrol(db, b.code, "111"));
  assert.throws(() => newEnrolCode(db, HER, gran.id), /koblet/, "no code for a contact already linked");
  assert.equal(byTelegram(db, "111")!.contact.label, "Bestemor");
  // The parent's own contact: the same rule.
  const d1 = newEnrolCode(db, HER, dad.id), d2 = newEnrolCode(db, HER, dad.id);
  assert.ok(redeemEnrol(db, d2.code, "42"));
  assert.equal(redeemEnrol(db, d1.code, "999"), null);
  assert.throws(() => newEnrolCode(db, HER, dad.id), /koblet/);
  assert.equal(byTelegram(db, "42")!.contact.id, dad.id);
  assert.equal(byTelegram(db, "999"), null);
  // Koble fra, then a fresh link works; both are logged for him.
  assert.ok(unlinkTelegram(db, HER, gran.id));
  assert.equal(byTelegram(db, "111"), null);
  assert.ok(redeemEnrol(db, newEnrolCode(db, HER, gran.id).code, "222"));
  const kinds = unnotified(db).map((e) => `${e.kind}:${e.detail}`);
  assert.ok(kinds.includes("linked:Bestemor") && kinds.includes("unlinked:Bestemor") && kinds.includes("linked:Pappa"));
});

test("a message Telegram keeps refusing is given up, and stops blocking the rest", () => {
  const { db, dad } = store();
  redeemEnrol(db, newEnrolCode(db, HER, dad.id).code, "42");
  const ids: number[] = [];
  for (let i = 0; i < 60; i++) { const r = sendFromWall(db, HER, { contactId: dad.id, text: `m${i}` }); assert.ok(r.ok); ids.push(r.message.id); }
  for (let t = 0; t < SEND_TRIES; t++) for (const id of ids.slice(0, 50)) sendFailed(db, id);
  const left = undelivered(db, 50);
  assert.deepEqual(left.map((u) => u.text), ids.slice(50).map((_, i) => `m${50 + i}`));
  assert.ok(thread(db, HER, dad.id)[0].gaveUpAt, "the parent sees it was never delivered");
  const ev = (() => { db.prepare("INSERT INTO chat_event (kind, detail, at) VALUES ('stranger', 'x', '2026')").run(); return unnotified(db).at(-1)!.id; })();
  for (let t = 0; t < NOTICE_TRIES; t++) noticeFailed(db, ev);
  assert.ok(!unnotified(db).some((e) => e.id === ev), "a notice that never goes is given up too");
});

test("adding and removing contacts is logged for the parent; parentChats finds his Telegram", () => {
  const { db, dad } = store();
  addContact(db, HER, { label: "Bestemor" }, at(9, 10));
  assert.equal(eventCounts(db, HER, at(9, 0).toISOString()).added, 1);
  assert.deepEqual(unnotified(db).map((e) => e.detail), ["Bestemor"]);
  assert.deepEqual(parentChats(db), []);
  redeemEnrol(db, newEnrolCode(db, HER, dad.id).code, "1001");
  assert.deepEqual(parentChats(db), ["1001"]);
  assert.throws(() => addContact(db, HER, { label: "<b>x</b>" }), /without/);
  assert.throws(() => addContact(db, HER, { label: "" }), /name/);
});

/* ── delivery, offset, purge, switch, pb ──────────────────────────────── */

test("undelivered: only her messages to a contact with Telegram, until marked", () => {
  const { db, dad } = store();
  sendFromWall(db, HER, { contactId: dad.id, text: "til admin bare" });
  assert.deepEqual(undelivered(db), []);
  redeemEnrol(db, newEnrolCode(db, HER, dad.id).code, "1001");
  const m = sendFromWall(db, HER, { contactId: dad.id, text: "nå på Telegram" });
  assert.ok(m.ok);
  assert.deepEqual(undelivered(db).map((u) => u.text), ["til admin bare", "nå på Telegram"]);
  for (const u of undelivered(db)) markDelivered(db, u.id);
  assert.deepEqual(undelivered(db), []);
  assert.equal(telegramOffset(db), 0);
  setTelegramOffset(db, 123456);
  assert.equal(telegramOffset(db), 123456);
});

test("purge: only what is older, only when the parent asks; to-dos stay", () => {
  const { db, dad } = store();
  const req = presets(db, HER).find((p) => p.request)!;
  sendFromWall(db, HER, { contactId: dad.id, presetId: req.id }, at(1, 9));
  receive(db, HER, dad.id, "gammel", "admin", at(1, 10));
  receive(db, HER, dad.id, "ny", "admin", at(10, 10));
  assert.equal(purgeBefore(db, HER, at(5, 0), at(11, 0)), 2);
  assert.deepEqual(thread(db, HER, dad.id).map((m) => m.text), ["ny"]);
  assert.equal(todos(db, HER).length, 1, "the to-do is his, not part of the thread");
  assert.throws(() => purgeBefore(db, HER, at(20, 0), at(11, 0)), /future/);
  assert.equal(eventCounts(db, HER, "2000").purged, 1);
  const out = chatCommand(db, ["purge", "--before", "2026-12-11", "--profile", HER], at(12, 0));
  assert.ok(out.ok && /Deleted 1 message/.test(out.message));
  assert.equal(chatCommand(db, ["purge"]).ok, false);
  assert.equal(chatCommand(db, ["purge", "--before", "yesterday"]).ok, false);
});

test("the switch is off by default and is not a settings key", () => {
  const { db } = store();
  assert.equal(chatEnabled(db, HER), false);
  setChatEnabled(db, HER, true);
  assert.equal(chatEnabled(db, HER), true);
});

test("savePresets: reorder, edit, remove (soft), add; bad input refused whole", () => {
  const { db, dad } = store();
  const before = presets(db, HER);
  sendFromWall(db, HER, { contactId: dad.id, presetId: before[3].id });
  const next = savePresets(db, HER, [
    { id: before[3].id, group: "praktisk", text: "Jeg er så sulten", request: false },
    { id: before[0].id, group: "be", text: before[0].text, request: true, contactId: dad.id },
    { group: "praktisk", text: "God natt 🌙" },
  ]);
  assert.deepEqual(next.map((p) => p.text), ["Jeg er så sulten", "Be Pappa om å oppdatere timeplan", "God natt 🌙"]);
  assert.equal(next[0].id, before[3].id, "edited in place: the message keeps it");
  assert.throws(() => savePresets(db, HER, [{ text: "" }]), /preset 1/);
  assert.throws(() => savePresets(db, HER, [{ text: "x", contactId: "nobody" }]), /no such contact/);
  assert.equal(presets(db, HER).length, 3, "a refused list changes nothing");
});
