/**
 * The Telegram worker (telegram.ts) against a fake Bot API: joining, the stranger's silence, the
 * text-only rule, her messages going out, the parent's notices, and the offset kept in the store.
 *
 *   node --test src/server/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../store/db.ts";
import { createProfile } from "../store/profiles.ts";
import {
  addContact, ensureChat, eventCounts, newEnrolCode, parentContact, redeemEnrol, sendFromWall, telegramOffset, thread, undelivered, unnotified, notNotified,
} from "../store/chat.ts";
import { createTelegram, JOINED, TEXT_ONLY, type FetchLike, type TgUpdate } from "./telegram.ts";

const HER = "child_b";
const TOKEN = "123:secret-token";

function fakeBot(updates: TgUpdate[][]) {
  const sent: { chat_id: string; text: string }[] = [];
  const asked: Record<string, unknown>[] = [];
  const f: FetchLike = async (url, init) => {
    const method = url.split("/").pop()!;
    assert.ok(url.startsWith(`https://api.telegram.org/bot${TOKEN}/`));
    const p = JSON.parse(init.body) as Record<string, unknown>;
    const ok = (result: unknown) => ({ ok: true, status: 200, json: async () => ({ ok: true, result }) });
    if (method === "getMe") return ok({ id: 1, is_bot: true, username: "test_bot" });
    if (method === "sendMessage") { sent.push({ chat_id: String(p.chat_id), text: String(p.text) }); return ok({ message_id: sent.length }); }
    if (method === "getUpdates") { asked.push(p); return ok(updates.shift() ?? []); }
    throw new Error(`unexpected ${method}`);
  };
  return { f, sent, asked };
}

const private_ = (id: number, upd: number, extra: Record<string, unknown>): TgUpdate =>
  ({ update_id: upd, message: { message_id: upd, chat: { id, type: "private" }, from: { id, first_name: "Someone" }, ...extra } });

/** A store with her parent on her list; each test makes its own fake bot with its own updates. */
function setup(updates: TgUpdate[][] = []) {
  const db = openStore(":memory:");
  createProfile(db, { id: HER, label: "child B", gate: "open-with-review", text: true, search: true });
  ensureChat(db, HER);
  void updates;
  return { db, dad: parentContact(db, HER)! };
}

test("off without a token", () => {
  const db = openStore(":memory:");
  const tg = createTelegram({ db, token: null });
  assert.equal(tg.configured, false);
  tg.start(); // does nothing
  tg.stop();
});

test("joining: /start <code> links the chat, the contact goes live, and the adult is greeted", async () => {
  const { db } = setup([]);
  const gran = addContact(db, HER, { label: "Bestemor" });
  const { code } = newEnrolCode(db, HER, gran.id);
  const bot = fakeBot([[private_(555, 10, { text: `/start ${code}` })], [private_(555, 11, { text: "Hei vennen! 👵" })]]);
  const tg = createTelegram({ db, token: TOKEN, fetch: bot.f, log: () => {} });
  await tg.tick();
  assert.equal(tg.link("abc"), "https://t.me/test_bot?start=abc");
  assert.deepEqual(bot.sent.filter((m) => m.chat_id === "555").map((m) => m.text), [JOINED]);
  await tg.tick();
  assert.deepEqual(thread(db, HER, gran.id).map((m) => m.text), ["Hei vennen! 👵"]);
  assert.equal(telegramOffset(db), 12, "the offset is kept: a restart repeats nothing");
});

test("a stranger gets silence, is counted, and the parent is told on his Telegram", async () => {
  const { db, dad } = setup([]);
  const { code } = newEnrolCode(db, HER, dad.id);
  const bot = fakeBot([
    [private_(1001, 1, { text: `/start ${code}` })],
    [private_(666, 2, { text: "hei, hvem er du?" }), private_(667, 3, { text: "/start made-up-code" })],
    [],
  ]);
  const tg = createTelegram({ db, token: TOKEN, fetch: bot.f, log: () => {} });
  await tg.tick();
  await tg.tick();
  assert.ok(!bot.sent.some((m) => m.chat_id === "666" || m.chat_id === "667"), "not one word back to a stranger");
  assert.equal(eventCounts(db, HER, "2000").stranger, 2);
  await tg.tick();
  const toDad = bot.sent.filter((m) => m.chat_id === "1001").map((m) => m.text);
  assert.ok(toDad.some((t) => /ukjente? skrev til boten/i.test(t)), "the parent hears about it");
});

test("a group chat is never answered, even from a known adult's id", async () => {
  const { db, dad } = setup([]);
  const { code } = newEnrolCode(db, HER, dad.id);
  const bot = fakeBot([[private_(1001, 1, { text: `/start ${code}` })], [{ update_id: 2, message: { message_id: 2, chat: { id: -50, type: "group" }, text: "hei" } }]]);
  const tg = createTelegram({ db, token: TOKEN, fetch: bot.f, log: () => {} });
  await tg.tick(); await tg.tick();
  assert.equal(thread(db, HER, dad.id).length, 0);
  assert.ok(!bot.sent.some((m) => m.chat_id === "-50"));
});

test("text only: a photo gets 'Bare tekst når fram', and nothing reaches her", async () => {
  const { db, dad } = setup([]);
  const { code } = newEnrolCode(db, HER, dad.id);
  const bot = fakeBot([[private_(1001, 1, { text: `/start ${code}` })], [private_(1001, 2, { photo: [{ file_id: "x" }] }), private_(1001, 3, { sticker: {} })]]);
  const tg = createTelegram({ db, token: TOKEN, fetch: bot.f, log: () => {} });
  await tg.tick(); await tg.tick();
  assert.equal(bot.sent.filter((m) => m.text === TEXT_ONLY).length, 2);
  assert.equal(thread(db, HER, dad.id).length, 0);
});

test("her messages go out to the contact's chat once; an incoming one is handed on (to wake her screen)", async () => {
  const { db, dad } = setup([]);
  const { code } = newEnrolCode(db, HER, dad.id);
  const incoming: string[] = [];
  const bot = fakeBot([[private_(1001, 1, { text: `/start ${code}` })], [private_(1001, 2, { text: "Pizza i kveld?" })], []]);
  const tg = createTelegram({ db, token: TOKEN, fetch: bot.f, onIncoming: (_p, m) => incoming.push(m.text), log: () => {} });
  await tg.tick();
  sendFromWall(db, HER, { contactId: dad.id, text: "ja!!! 🍕" });
  await tg.tick();
  await tg.tick();
  assert.deepEqual(bot.sent.filter((m) => m.text === "ja!!! 🍕").map((m) => m.chat_id), ["1001"]);
  assert.deepEqual(undelivered(db), []);
  assert.deepEqual(incoming, ["Pizza i kveld?"]);
});

test("a failing send is retried; the token never reaches the log", async () => {
  const { db, dad } = setup([]);
  const { code } = newEnrolCode(db, HER, dad.id);
  const logs: string[] = [];
  let fail = true;
  const base = fakeBot([[private_(1001, 1, { text: `/start ${code}` })]]);
  const f: FetchLike = async (url, init) => {
    if (fail && url.endsWith("/sendMessage") && JSON.parse(init.body).text === "hei") throw new Error(`connect failed for ${url}`);
    return base.f(url, init);
  };
  const tg = createTelegram({ db, token: TOKEN, fetch: f, log: (m) => logs.push(m) });
  await tg.tick();
  sendFromWall(db, HER, { contactId: dad.id, text: "hei" });
  await tg.tick();
  assert.equal(undelivered(db).length, 1);
  assert.ok(logs.length && logs.every((l) => !l.includes(TOKEN)), "the token is never logged");
  fail = false;
  await tg.tick();
  assert.equal(undelivered(db).length, 0);
});

test("a notice that keeps failing never stops the poll, and is given up", async () => {
  const { db, dad } = setup();
  redeemEnrol(db, newEnrolCode(db, HER, dad.id).code, "42");
  let polled = 0;
  const f: FetchLike = async (url) => {
    const m = url.split("/").pop();
    if (m === "getMe") return { ok: true, status: 200, json: async () => ({ ok: true, result: { id: 1, username: "b" } }) };
    if (m === "sendMessage") return { ok: false, status: 403, json: async () => ({ ok: false, description: "Forbidden: bot was blocked by the user" }) };
    if (m === "getUpdates") { polled++; return { ok: true, status: 200, json: async () => ({ ok: true, result: [] }) }; }
    throw new Error(String(m));
  };
  const tg = createTelegram({ db, token: TOKEN, fetch: f, log: () => {} });
  sendFromWall(db, HER, { contactId: dad.id, text: "hei" });
  for (let i = 0; i < 6; i++) await tg.tick();
  assert.equal(polled, 6, "getUpdates ran every round");
  assert.deepEqual(unnotified(db), [], "the notice was given up");
  assert.deepEqual(undelivered(db), [], "so was her message, for /admin to show");
});

test("strangers: at most one summary to the parent an hour", async () => {
  const { db, dad } = setup();
  const { code } = newEnrolCode(db, HER, dad.id);
  const bot = fakeBot([
    [private_(42, 1, { text: `/start ${code}` })],
    [private_(600, 2, { text: "a" }), private_(601, 3, { text: "b" }), private_(602, 4, { text: "c" })],
    [], [private_(603, 5, { text: "d" })], [],
  ]);
  const tg = createTelegram({ db, token: TOKEN, fetch: bot.f, log: () => {} });
  for (let i = 0; i < 5; i++) await tg.tick();
  const toDad = bot.sent.filter((m) => m.chat_id === "42" && /ukjent/i.test(m.text));
  assert.equal(toDad.length, 1, "one summary, not one per stranger");
  assert.match(toDad[0].text, /^3 ukjente/);
  assert.deepEqual(unnotified(db).filter((e) => e.kind === "stranger"), [], "the rest are folded into /admin's count");
});

test("an outage (fetch throws) counts no tries: when it is back, her message and Pappa's 'linked' go", async () => {
  const { db, dad } = setup();
  redeemEnrol(db, newEnrolCode(db, HER, dad.id).code, "42");
  addContact(db, HER, { label: "Bestemor" });
  sendFromWall(db, HER, { contactId: dad.id, text: "Hei pappa" });
  let down = true;
  const sent: string[] = [];
  const f: FetchLike = async (url, init) => {
    const m = url.split("/").pop();
    if (m === "getMe") return { ok: true, status: 200, json: async () => ({ ok: true, result: { id: 1, username: "b" } }) };
    if (down) throw new TypeError("fetch failed");
    if (m === "sendMessage") { sent.push(JSON.parse(init.body).text); return { ok: true, status: 200, json: async () => ({ ok: true, result: {} }) }; }
    return { ok: true, status: 200, json: async () => ({ ok: true, result: [] }) };
  };
  const tg = createTelegram({ db, token: TOKEN, fetch: f, log: () => {} });
  for (let i = 0; i < 8; i++) await tg.tick().catch(() => {});
  down = false;
  await tg.tick();
  assert.ok(sent.includes("Hei pappa"));
  assert.ok(sent.includes("Pappa koblet til Telegram") && sent.includes("Ny kontakt: Bestemor"));
  assert.deepEqual(undelivered(db), []);
});

test("429 and 5xx count no tries; 429's retry_after holds sending, and the poll goes on", async () => {
  const { db, dad } = setup();
  redeemEnrol(db, newEnrolCode(db, HER, dad.id).code, "42");
  sendFromWall(db, HER, { contactId: dad.id, text: "hei" });
  let polled = 0, sends = 0, mode: 429 | 500 = 429;
  const f: FetchLike = async (url) => {
    const m = url.split("/").pop();
    if (m === "getMe") return { ok: true, status: 200, json: async () => ({ ok: true, result: { id: 1, username: "b" } }) };
    if (m === "getUpdates") { polled++; return { ok: true, status: 200, json: async () => ({ ok: true, result: [] }) }; }
    sends++;
    return mode === 429
      ? { ok: false, status: 429, json: async () => ({ ok: false, error_code: 429, description: "Too Many Requests", parameters: { retry_after: 3600 } }) }
      : { ok: false, status: 502, json: async () => ({ ok: false, description: "Bad Gateway" }) };
  };
  const tg = createTelegram({ db, token: TOKEN, fetch: f, log: () => {} });
  for (let i = 0; i < 8; i++) await tg.tick();
  assert.equal(sends, 1, "held for retry_after after the first 429");
  assert.equal(polled, 8);
  assert.equal(undelivered(db).length, 1, "not given up");
  mode = 500;
  const tg2 = createTelegram({ db, token: TOKEN, fetch: f, log: () => {} });
  for (let i = 0; i < 8; i++) await tg2.tick().catch(() => {});
  assert.equal(undelivered(db).length, 1, "a 5xx is not a refusal");
});

test("a definite refusal (400/403) counts; contact notices are then shown as not sent, never dropped", async () => {
  const { db, dad } = setup();
  redeemEnrol(db, newEnrolCode(db, HER, dad.id).code, "42");
  addContact(db, HER, { label: "Bestemor" });
  const f: FetchLike = async (url) => {
    const m = url.split("/").pop();
    if (m === "getMe") return { ok: true, status: 200, json: async () => ({ ok: true, result: { id: 1, username: "b" } }) };
    if (m === "getUpdates") return { ok: true, status: 200, json: async () => ({ ok: true, result: [] }) };
    return { ok: false, status: 403, json: async () => ({ ok: false, error_code: 403, description: "Forbidden: bot was blocked by the user" }) };
  };
  const tg = createTelegram({ db, token: TOKEN, fetch: f, log: () => {} });
  for (let i = 0; i < 7; i++) await tg.tick();
  assert.deepEqual(unnotified(db), [], "no longer sent");
  assert.deepEqual(notNotified(db, HER).map((e) => `${e.kind}:${e.detail}`).sort(), ["added:Bestemor", "linked:Pappa"]);
});

test("nudge: her message goes while the long poll is open, and only once", async () => {
  const { db, dad } = setup([]);
  redeemEnrol(db, newEnrolCode(db, HER, dad.id).code, "42");
  const sent: string[] = [];
  let endPoll = () => {}, endSend = () => {};
  let polling = () => {}, firstSend = () => {};
  const pollOpen = new Promise<void>((r) => { polling = r; });
  const sendOpen = new Promise<void>((r) => { firstSend = r; });
  const f: FetchLike = async (url, init) => {
    const method = url.split("/").pop()!;
    const ok = (result: unknown) => ({ ok: true, status: 200, json: async () => ({ ok: true, result }) });
    if (method === "getMe") return ok({ id: 1, username: "test_bot" });
    if (method === "getUpdates") { polling(); await new Promise<void>((r) => { endPoll = r; }); return ok([]); }
    const text = String((JSON.parse(init.body) as { text: string }).text);
    if (text === "one") { firstSend(); await new Promise<void>((r) => { endSend = r; }); }
    sent.push(text);
    return ok({ message_id: 1 });
  };
  const tg = createTelegram({ db, token: TOKEN, fetch: f, log: () => {} });
  const round = tg.tick();
  await pollOpen;
  sent.length = 0; // the "linked" notice of the first round
  sendFromWall(db, HER, { contactId: dad.id, text: "one" });
  const a = tg.nudge();
  await sendOpen;
  sendFromWall(db, HER, { contactId: dad.id, text: "two" });
  const b = tg.nudge(), c = tg.nudge(); // while "one" is still on its way
  endSend();
  await Promise.all([a, b, c]);
  assert.deepEqual(sent, ["one", "two"], "both went with the poll still open, each once");
  assert.equal(undelivered(db).length, 0);
  endPoll();
  await round;
  assert.deepEqual(sent, ["one", "two"], "the loop's own round finds nothing left");
});

test("nudge without a token does nothing", async () => {
  const { db } = setup([]);
  await createTelegram({ db, token: null, fetch: async () => { throw new Error("no call"); } }).nudge();
});

test("a full disk: what is sent and what is received is not repeated while the store cannot be written", async () => {
  const { db, dad } = setup([]);
  const { code } = newEnrolCode(db, HER, dad.id);
  const again = private_(1001, 2, { text: "Pizza?" });
  const incoming: string[] = [];
  const bot = fakeBot([[private_(1001, 1, { text: `/start ${code}` })], [], [again], [again], [again], []]);
  const tg = createTelegram({ db, token: TOKEN, fetch: bot.f, onIncoming: (_p, m) => incoming.push(m.text), log: () => {} });
  await tg.tick();
  await tg.tick();
  const before = bot.sent.length;
  sendFromWall(db, HER, { contactId: dad.id, text: "hei" });
  addContact(db, HER, { label: "Bestemor" }); // a notice to the parent
  const refuse = "BEGIN SELECT RAISE(FAIL, 'database or disk is full'); END";
  db.exec(`CREATE TRIGGER f1 BEFORE UPDATE OF delivered_at ON chat_message ${refuse}`);
  db.exec(`CREATE TRIGGER f2 BEFORE UPDATE OF notified_at ON chat_event ${refuse}`);
  db.exec(`CREATE TRIGGER f3 BEFORE UPDATE ON setting WHEN NEW.key = 'telegramOffset' ${refuse}`);
  db.exec(`CREATE TRIGGER f4 BEFORE INSERT ON setting WHEN NEW.key = 'telegramOffset' ${refuse}`);
  await assert.rejects(tg.tick(), /disk is full/);
  db.exec("DROP TRIGGER f1");
  await assert.rejects(tg.tick(), /disk is full/);
  await tg.nudge();
  for (const f of ["f2", "f3", "f4"]) db.exec(`DROP TRIGGER ${f}`);
  await tg.tick();
  await tg.nudge();
  const texts = bot.sent.slice(before).map((m) => m.text);
  assert.equal(texts.filter((x) => x === "hei").length, 1);
  assert.equal(texts.filter((x) => x === "Ny kontakt: Bestemor").length, 1);
  assert.deepEqual([undelivered(db), unnotified(db), incoming, telegramOffset(db)], [[], [], ["Pizza?"], 3]);
});
