/**
 * The adults' side of her chat: one Telegram bot, owned by the parent (docs/plans/2026-12-12-kiosk-chat.md §2).
 *
 * She never has Telegram and never talks to it. Only this server talks to the bot, and the
 * adults on her list talk to the bot. Outbound only: the server long-polls `getUpdates`, so
 * there is no webhook and no open port, and `offset` is kept in the store so a restart neither
 * loses nor repeats a message (store/chat.ts, `telegramOffset`).
 *
 *   - Joining: `/start <code>` with a one-time code from /admin links that chat to the contact.
 *   - A stranger gets silence: no answer at all, so the bot reveals nothing. Counted for /admin,
 *     and the parent is told.
 *   - Text only: anything else gets "Bare tekst når fram" back, and nothing reaches her.
 *   - Her messages go out to the contact's chat as she sends them (`nudge`); notices (a new contact, a stranger) go to the
 *     parent's chat, when he has linked one.
 *
 * Off when TELEGRAM_BOT_TOKEN is unset. The token never leaves this file's requests and is never
 * logged: Telegram puts it in the URL path, so errors are logged without the URL.
 *
 * Bot API: https://core.telegram.org/bots/api (getMe, getUpdates, sendMessage).
 */
import type { DatabaseSync } from "node:sqlite";
import {
  byTelegram, contact, lastStrangerNotice, logEvent, markDelivered, markNotified, noticeFailed, parentChats, receive, redeemEnrol,
  sendFailed, setTelegramOffset, telegramChatOf, telegramOffset, undelivered, unnotified, type EventKind, type Message,
} from "../store/chat.ts";

export const TEXT_ONLY = "Bare tekst når fram";

/**
 * A failed Bot API call. `refused`: Telegram answered 400 or 403 with ok:false, a definite no
 * (a blocked bot, a chat that is gone): only that counts as a try. A thrown fetch, a 429 or a 5xx
 * is the network or Telegram having a moment, and the loop's backoff waits it out.
 */
export class TgError extends Error {
  readonly refused: boolean;
  readonly retryAfterS: number | null;
  constructor(message: string, refused: boolean, retryAfterS: number | null = null) {
    super(message);
    this.refused = refused;
    this.retryAfterS = retryAfterS;
  }
}
export const JOINED = "Hei! Nå kan du skrive til henne her. Bare tekst når fram.";
/** Strangers are summed up for the parent at most this often; /admin keeps the full count. */
export const STRANGER_NOTICE_MS = 60 * 60_000;
/** Seconds Telegram holds a getUpdates open when nothing comes. */
export const LONG_POLL_S = 50;

/** The slice of `fetch` this needs, so the tests can stand in for Telegram. */
export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

interface TgUser { id: number; is_bot?: boolean; first_name?: string; username?: string }
interface TgChat { id: number; type: string }
interface TgMessage { message_id: number; from?: TgUser; chat: TgChat; text?: string }
export interface TgUpdate { update_id: number; message?: TgMessage; [k: string]: unknown }

export interface Telegram {
  configured: boolean;
  /** `https://t.me/<bot>?start=<code>`, or null until the bot's name is known. */
  link(code: string): string | null;
  /** One round: send what waits, then one getUpdates. The loop calls it; the tests call it. */
  tick(): Promise<void>;
  /** She just wrote: send what waits now, beside the open long poll (up to 50 s), not after it. Never throws. */
  nudge(): Promise<void>;
  start(): void;
  stop(): void;
}

const NOTICE: Record<EventKind, (d: string) => string> = {
  added: (d) => `Ny kontakt: ${d}`,
  removed: (d) => `Fjernet fra listen hennes: ${d}`,
  stranger: (d) => `Ukjent skrev til boten og fikk ikke svar: ${d}`,
  linked: (d) => `${d} koblet til Telegram`,
  unlinked: (d) => `${d} koblet fra Telegram`,
  not_text: (d) => `Ikke tekst fra ${d}, ble ikke sendt videre`,
  purged: (d) => `Slettet: ${d}`,
};

export function createTelegram(o: {
  db: DatabaseSync;
  token: string | null;
  fetch?: FetchLike;
  /** A message reached her (wake her screen, if the hour allows: app.ts decides). */
  onIncoming?: (profileId: string, m: Message) => void;
  sleep?: (ms: number) => Promise<void>;
  pollSeconds?: number;
  log?: (m: string) => void;
}): Telegram {
  const { db, token } = o;
  const f: FetchLike = o.fetch ?? ((url, init) => fetch(url, init) as never);
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const log = o.log ?? ((m: string) => console.log(`[telegram] ${m}`));
  const pollS = o.pollSeconds ?? LONG_POLL_S;
  let username: string | null = null;
  /** After a 429: no sending until then (Telegram's retry_after). The poll goes on. */
  let holdSendsUntil = 0;
  let running = false;
  /** The calls in the air: a send and the long poll may run side by side, each with its own timeout. */
  const inAir = new Set<AbortController>();
  /** The one round of sending under way. Never two at once, so no message goes out twice. */
  let sending: Promise<void> | null = null;
  /** Something new to send came while a round was under way: one more round after it. */
  let sendAgain = false;
  /**
   * What Telegram has taken and the store has not been told (a full disk): messages, events, updates.
   * Only the store is asked again for these; nothing is sent or received a second time. In memory, so
   * a restart in between can still repeat one: better twice than never.
   */
  const sent = new Set<number>(), told = new Set<number>(), taken = new Set<number>();

  async function call<T>(method: string, params: Record<string, unknown>, timeoutMs = 15_000): Promise<T> {
    const abort = new AbortController();
    inAir.add(abort);
    const timer = setTimeout(() => abort.abort(), timeoutMs);
    try {
      const r = await f(`https://api.telegram.org/bot${token}/${method}`, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(params), signal: abort.signal,
      });
      const out = await r.json().catch(() => ({})) as { ok?: boolean; result?: T; description?: string; parameters?: { retry_after?: number } };
      if (!out.ok) {
        const retry = typeof out.parameters?.retry_after === "number" ? out.parameters.retry_after : null;
        throw new TgError(`${method}: ${out.description ?? `HTTP ${r.status}`}`, (r.status === 400 || r.status === 403) && out.ok === false, r.status === 429 ? (retry ?? 30) : null);
      }
      return out.result as T;
    } catch (e) {
      // Never the URL: the token is in it.
      const msg = `${(e as Error).message.replace(String(token), "<token>")}`;
      if (e instanceof TgError) throw new TgError(msg, e.refused, e.retryAfterS);
      throw new TgError(`${method}: ${msg}`, false);
    } finally {
      clearTimeout(timer);
      inAir.delete(abort);
    }
  }

  const say = (chatId: string, text: string) =>
    call("sendMessage", { chat_id: chatId, text, link_preview_options: { is_disabled: true } });

  async function whoAmI(): Promise<void> {
    if (username) return;
    const me = await call<TgUser>("getMe", {});
    username = me.username ?? null;
  }

  /**
   * Her messages, then the parent's notices. Each is tried on its own: a failure is counted in the
   * store and the next round tries again, until it is given up (store/chat.ts SEND_TRIES,
   * NOTICE_TRIES) and stops holding the queue. Strangers are one summary an hour at most.
   */
  async function sendPending(now = new Date()): Promise<void> {
    for (const m of undelivered(db, 50)) {
      const chat = telegramChatOf(db, m.contactId);
      if (!chat) continue;
      try {
        if (!sent.has(m.id)) await say(chat, m.text);
        sent.add(m.id);
        markDelivered(db, m.id);
        sent.delete(m.id);
      } catch (e) {
        if (!(e instanceof TgError) || !e.refused) throw e; // an outage or a 429: the round stops here
        sendFailed(db, m.id, now);
        log(`message ${m.id} refused: ${e.message}`);
      }
    }
    const noted = (id: number) => { told.add(id); markNotified(db, id, now); told.delete(id); };
    for (const id of [...told]) noted(id);
    const pending = unnotified(db, 200);
    const strangers = pending.filter((e) => e.kind === "stranger");
    const last = lastStrangerNotice(db);
    const quiet = last !== null && now.getTime() - Date.parse(last) < STRANGER_NOTICE_MS;
    if (strangers.length && quiet) {
      // Told within the hour: these are folded into /admin's count, not sent one by one.
      for (const e of strangers) markNotified(db, e.id, now);
    } else if (strangers.length) {
      const to = parentChats(db, null);
      const text = strangers.length === 1 ? NOTICE.stranger(strangers[0].detail)
        : `${strangers.length} ukjente skrev til boten og fikk ikke svar (${strangers.map((e) => e.detail).slice(0, 3).join(", ")}${strangers.length > 3 ? " …" : ""}). Ingen av dem kom fram til henne.`;
      try {
        for (const chat of to) await say(chat, text);
        for (const e of strangers) told.add(e.id); // all of them first: the store may stop at any one
        for (const e of strangers) noted(e.id);
      } catch (e) {
        if (!(e instanceof TgError) || !e.refused) throw e;
        for (const x of strangers) noticeFailed(db, x.id, now);
        log(`stranger notice refused: ${e.message}`);
      }
    }
    for (const e of pending.filter((x) => x.kind !== "stranger")) {
      try {
        for (const chat of parentChats(db, e.profileId)) await say(chat, NOTICE[e.kind](e.detail));
        noted(e.id);
      } catch (err) {
        if (!(err instanceof TgError) || !err.refused) throw err;
        noticeFailed(db, e.id, now);
        log(`notice ${e.id} refused: ${err.message}`);
      }
    }
  }

  function describe(u: TgUser | undefined, chat: TgChat): string {
    const name = [u?.first_name, u?.username ? `@${u.username}` : ""].filter(Boolean).join(" ");
    return `${name || "uten navn"} (${chat.type})`.slice(0, 120);
  }

  async function handle(u: TgUpdate): Promise<void> {
    const msg = u.message;
    if (!msg) return; // edits, channel posts, anything else: nothing reaches her
    const chatId = String(msg.chat.id);
    // One to one only. Groups are refused at BotFather too; this is the second lock.
    if (msg.chat.type !== "private") { logEvent(db, null, "stranger", describe(msg.from, msg.chat)); return; }
    const text = typeof msg.text === "string" ? msg.text : null;
    const start = text?.match(/^\/start(?:@\w+)?\s+([A-Za-z0-9_-]{1,64})\s*$/);
    if (start) {
      const got = redeemEnrol(db, start[1], chatId);
      if (got) { await say(chatId, JOINED); log(`${got.profileId}: a contact joined`); return; }
    }
    const who = byTelegram(db, chatId);
    if (!who) { logEvent(db, null, "stranger", describe(msg.from, msg.chat)); return; } // silence
    if (text === null) {
      logEvent(db, who.profileId, "not_text", who.contact.label);
      await say(chatId, TEXT_ONLY);
      return;
    }
    if (/^\/start\b/.test(text)) return;
    const r = receive(db, who.profileId, who.contact.id, text, "telegram");
    if (r.ok) o.onIncoming?.(who.profileId, r.message);
    else if (r.reason === "flood") log(`${who.profileId}: flood guard held a message from ${contact(db, who.profileId, who.contact.id)?.label}`);
  }

  /**
   * Send what waits, unless a 429 asked us to hold. A failure that is not a refusal counts nothing.
   * The loop and `nudge` both come here: the second joins the round under way and asks for one more.
   */
  function trySending(): Promise<void> {
    if (sending) { sendAgain = true; return sending; }
    sending = (async () => {
      do {
        sendAgain = false;
        if (Date.now() < holdSendsUntil) return;
        try { await sendPending(); } catch (e) {
          if (e instanceof TgError && e.retryAfterS !== null) holdSendsUntil = Date.now() + e.retryAfterS * 1000;
          log(`sending paused: ${(e as Error).message}`);
          return; // the loop's next round tries again
        }
      } while (sendAgain);
    })().finally(() => { sending = null; });
    return sending;
  }

  async function tick(): Promise<void> {
    await whoAmI();
    // Sending never stands in the way of hearing: getUpdates runs whatever happened above.
    await trySending();
    const updates = await call<TgUpdate[]>("getUpdates", {
      offset: telegramOffset(db) || undefined, timeout: pollS, allowed_updates: ["message"],
    }, (pollS + 10) * 1000);
    for (const u of updates) {
      if (!taken.has(u.update_id)) {
        try { await handle(u); taken.add(u.update_id); } catch (e) { log(`update ${u.update_id}: ${(e as Error).message}`); }
      }
      // Kept after each one: a restart mid-batch repeats nothing already handled.
      setTelegramOffset(db, u.update_id + 1);
      taken.delete(u.update_id);
    }
    if (updates.length) await trySending();
  }

  return {
    configured: !!token,
    link: (code) => (username ? `https://t.me/${username}?start=${code}` : null),
    tick,
    nudge: () => (token ? trySending() : Promise.resolve()),
    start() {
      if (!token || running) return;
      running = true;
      void (async () => {
        let wait = 5_000;
        while (running) {
          try { await tick(); wait = 5_000; } catch (e) {
            if (!running) break;
            log((e as Error).message);
            await sleep(wait);
            wait = Math.min(wait * 2, 5 * 60_000);
          }
        }
      })();
    },
    stop() { running = false; for (const a of inAir) a.abort(); },
  };
}
