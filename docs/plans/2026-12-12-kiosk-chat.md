# Plan: chat on kiosk-2 (the older child and her short list)

Settled with the owner on 2026-12-12, from `docs/research/21-kiosk-chat.md`. Nothing here is built.
Read the research first: it has the sources, the data model sketch and the safety reasoning.
This plan records where the owner's decisions **change** that research.

## 0. The owner's decisions

| Question | Decision | Changes the research? |
|---|---|---|
| May a message wake her screen? | **Yes**, inside the wall's day (07–19). At night it waits, silent. | No |
| Who answers, and how? | The household adults first. One adult is on an iPhone that is **not always on the home network or Tailscale**, so replying through the HA app can fail away from home. Use **Telegram** if it can be made safe for the child. | **Yes:** Telegram moves from "second" to the v1 adult channel (§2) |
| What can she send? | **Presets and free text, with no length cap.** | **Yes:** no 200-character cap (§3) |
| Can Pappa see every thread? | **Yes, and she knows.** Her screen says so plainly. | No |
| How long are messages kept? | **Forever, everywhere** (server, /admin, her wall, backups), **until Pappa purges** in /admin ("Slett meldinger eldre enn …"). | **Yes:** no today-only wall, no automatic purge (§3) |
| Keys | **M** opens Meldinger (and V opens Verden rundt). | No |
| "Be Pappa om å oppdatere timeplan" | **Message + to-do.** A preset can be a *request*: it arrives as a message **and** shows as an open item in /admin → Uke until ticked off. | Adds `chat_preset.is_request` and a to-do (§3) |
| Today's note from Pappa | **Becomes chat.** The note turns into a message from Pappa in their thread. It is still read aloud and still shows "hørt". | **Yes:** the note is folded in (§4) |
| Limit on her sends | **No limit.** | **Yes:** no per-day cap for her (§3) |
| Her starting presets | **Requests** ("Be Pappa om å oppdatere timeplan", "Kan du hente meg?"), **practical** ("Når kommer du hjem?", "Jeg er sulten", "Jeg har gjort lekser"), **music** ("Hør på denne plata!" sends the playing record as artist – title). Plus **her own recent texts as quick presets, which she can pin**. | Adds recent and pinned texts (§4) |
| The Telegram bot | Pappa creates it, guided step by step from Telegram's current BotFather docs. The token goes into Bitwarden `mgmt`; the agent never sees it. | No |

### 0.1 Look, chosen from the prototype (2026-12-12, owner afk: "as you rec")

- **Wall cue: C's speech bubble** drops from the top-bar chip with "Les opp" and "Svar M"; once heard it falls back to the chip ("Meldinger").
- **Sheet: C's drawer** on the right, wall still visible: contacts on top, the thread, presets as the biggest element ("Be om" as solid buttons with "Pappa får en huskelapp"), then "Det jeg har skrevet" (5 newest + every starred one), the text field, "Pappa kan se meldingene".
- **Sleep moves off M** (M is the sleep toggle today): sleep stays on its dock button; no letter (owner may pick one later).
- **Requests always make Pappa's to-do**, whoever the message goes to.
- **Opening the thread counts as heard**; "Ny" stays until she closes the drawer (the note's rule).
- **Purge** in /admin with a two-step confirm, and `pb chat purge --before <date>`.
- Prototype: `npm run proto:chat` (variants A–D) in this worktree, screenshots in the session scratchpad.

## 1. Shape

- Chat lives on **her wall (Veggen) only**. It needs a profile with text, so it never reaches the
  younger child's crate.
- The people she can reach are a list that **only Pappa changes**, in /admin or with `pb`. The
  server enforces it in SQL: a trigger refuses any message to or from anyone not on her list.
- The server reaches adults through **Telegram** (§2). /admin → Meldinger always works as well,
  even with Telegram down.
- Nothing lives on the kiosk. The page polls `GET /api/chat/since` every 5 s, the same way the
  alarm does, so a reload or a blank screen loses nothing.

## 2. Telegram, made safe for her

She never has Telegram, never sees a phone number, and never talks to Telegram herself. Only the
server talks to a bot, and the adults talk to the bot.

- **One bot, owned by Pappa.** Its token lives in Bitwarden `mgmt` and reaches the server's
  `.env` as `TELEGRAM_BOT_TOKEN` through `push-env.sh`. That makes this a **non-routine release**.
- **BotFather settings:** joining groups is disabled (`/setjoingroups`), and the bot has no
  commands list, no description and no picture that names anyone. Groups are refused, so the bot
  only ever talks one to one.
- **Outbound only.** The server long-polls `getUpdates`, so there is no webhook and no open port.
  It talks to `api.telegram.org`, which is new outbound traffic, so RELEASE.md says so.
- **Joining.** In /admin → Meldinger → "Legg til", Pappa writes a name ("Mamma", "Bestemor") and
  gets a link, `t.me/<bot>?start=<code>`. The code is single-use and lasts 10 minutes. The contact
  becomes live only when that link's `/start <code>` arrives; then the chat id is stored. Telegram
  says a bot cannot start a conversation, so a stranger can't be added this way.
- **Strangers get silence.** Any `chat.id` not on her list is dropped with **no answer at all**,
  so the bot reveals nothing. Drops are counted for /admin, and Pappa gets a notification about
  each one.
- **Text only, in both directions.** Photos, stickers, voice, files and locations are dropped
  with a short reply to the adult: "Bare tekst når fram". Links are shown as plain text, never
  clickable. The kiosk's URL allowlist would block them anyway.
- **Adding a contact always notifies Pappa** ("Ny kontakt: Bestemor"), wherever it was done.
- **Privacy, stated in /admin beside the channel:** Telegram's cloud chats are not end-to-end
  encrypted, and Telegram holds the text. Our server keeps it until Pappa purges it.
- **The HA companion-app channel is dropped for v1.** It fails away from home for the iPhone
  adult. Telegram works for everyone, Pappa included.

## 3. Data (schema v11) — differences from the research's sketch

- `chat_message.text`: **no user-facing cap.** A guard of 4000 characters stays, because
  Telegram's own message limit is 4096 and a stuck automation must not fill the database. The
  wall wraps long messages and puts a "Les opp" button on each.
- `chat_preset`: add `is_request INTEGER NOT NULL DEFAULT 0`. Sending a request preset also
  creates an open item for Pappa in /admin → Uke ("Hun ber deg: oppdatere timeplan"), which stays
  until he ticks it.
- **No per-day cap on her sends.** Incoming messages keep a flood guard of 60 per contact per
  hour, which only a broken bot would reach.
- **Retention: forever, until Pappa purges.** No automatic deletion. /admin → Meldinger has "Slett
  meldinger eldre enn …". Backups keep what they copied; a purge does not reach old backups.

## 4. Her wall

- The note's place becomes **Meldinger**. The newest incoming message is on top, with "Les opp"
  and a single "new" mark, as the note has today.
- **M opens the chat sheet.** It holds a column of her contacts (name and colour, no
  photos), the thread with the chosen one (all of it, scrolling), her **presets as big
  buttons**, and a text field.
- **She sees no ticks, counts, "seen" or "typing".** A line in the sheet says "Pappa kan se
  meldingene" (she knows).
- **Wake:** an incoming message between 07 and 19 queues `wake` for kiosk-2. It is read aloud on
  her **first touch**, never into an empty room. At night it waits.
- **The note becomes chat.** /admin's note box sends a message from Pappa. The old `note` setting
  is migrated once into his thread, and the note routes are removed.

## 5. Kiosk-2 device secret (before chat goes live)

Today any device on the Wi-Fi can act as her profile with one header. Chat routes need a device
secret: an HttpOnly cookie set from a secret in kiosk-2's gitignored `kiosk_url`. This is an
Ansible change on kiosk-2, so it needs the owner's go and a note to the infra session first.

## 6. Build order

Each step is releasable on its own.

1. **Store:** schema v11, the triggers, store module, retention job. Write the trigger tests first.
2. **Routes and /admin → Meldinger** with the `admin` channel. Pappa can already chat from /admin.
   Release: routine.
3. **Her wall:** the sheet, presets, the poll, Les opp, wake, "Pappa kan se". The note is folded
   in. Release: routine, but keep it behind a setting until step 5 is done.
4. **Telegram:** the worker, joining, the stranger drop and the text-only rule. Release:
   **non-routine** (new `.env` key, new outbound traffic).
5. **Device secret on kiosk-2.** Ansible, with the owner's go. Then turn chat on for her.

## 7. To check while building

- Whether Chromium marks the page `hidden` while the screen is off. The poll ignores `hidden` either way.
- Whether kiosk-2's URL allowlist accepts a second query parameter (for the device secret).
- That Telegram's `getUpdates` long poll survives the server's restarts without losing or
  repeating messages: keep the `offset` in the store.
