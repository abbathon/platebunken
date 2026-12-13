# Chat on kiosk-2: the older child and a short list of adults

Researched 2026-12-12 against `origin/main` at 0.9.45. **Nothing is decided and nothing is built.**
The code was read, not run. Vendor facts come from the vendors' own docs and source, each with a
link. What still has to be tried on the household's HA, phones or kiosk is marked **to check**.

The ask, from the owner:

- Pappa can chat with the older child (7) on kiosk-2.
- She can chat **only** with people on a list Pappa keeps, presumably in /admin.
- She has **preset messages** ("Be Pappa om å oppdatere timeplan"). She is 7 and types with a
  keyboard and touchpad, so the presets do most of the work.

## 1. The short answer

- **The server already does most of it.** The note on her wall (`src/store/note.ts`) is a one-way
  chat: one message per day, a "new" mark, "heard" sent back to the parent, read aloud by Piper.
  The MQTT bridge already takes commands from HA. /admin already has a real login. What is
  missing is a message *thread*, a contact list, and a way for answers to come back.
- **The adults answer from their phones, not from the server.** For adults in the household:
  the **Home Assistant companion app**, through notifications with a reply text field, carried
  over the MQTT bridge we already run. For adults outside the household, such as grandparents:
  a **Telegram bot** that the server long-polls, with an allow-list of chat ids, added later.
  /admin gets a "Meldinger" tab that works when neither is set up.
- **Kiosk-2 picks messages up by polling, as it does everything else.** No websocket and no SSE
  to the browser. A message can wake the screen through the existing `wake` kiosk command.
- **The allow-list belongs in the database, enforced by triggers**, the way the approval gate is.
  No code path can put a person in front of her who is not on the list.
- **Chat pulls a child to a screen in ways the rest of the product refuses to.** That is
  manageable, but only if the design leaves out unread counts, typing indicators, "seen" marks
  shown to her, and pings. See §3.

## 2. What the stack already has

### 2.1 The note: a one-way chat, already built

`src/store/note.ts`, the routes in `src/server/app.ts` (`/api/note`, `/api/note/heard`,
`/api/note/speak`, and `POST /api/review/note` behind the login), and the wall code in
`src/ui/src/veggen/main.ts` (`refreshNote`, `autoReadNote`, `speakNote`).

| What it does | Reuse for chat |
|---|---|
| One note per profile in `profile_setting`, gone at local midnight | **Not the storage.** A thread is rows, not one JSON value. The midnight rule is a good default for what the *wall* shows. |
| `heardAt`: the "new" mark goes when she opens or hears it; /admin sees it | Same thing per incoming message. Shown to the adult, never to her. |
| `speechText()`: "Melding fra pappa." plus the text, emoji removed | Reuse as is for incoming messages. |
| `/api/note/speak` → `speech.audioUrl()` (HA `tts_get_url`, Piper) → MA `play_announcement` at `noteLevel()` | Reuse as is. Her speaker, her volume step, never below 2 of 7. |
| Read aloud by itself once, on her first touch after it arrives, 07–19, never during a game (`shouldAutoRead`) | Same rule for chat. It is already the "no ping" rule. |
| `NOTE_MAX` 200, `FROM_MAX` 30, `tidy()`, sender refused if it contains `<>{}` | Same limits and checks. |
| The wall polls `/api/note` every 60 s while the page is visible | Too slow for a conversation; see §4.4. |

### 2.2 `/api/send-to-brother`: a capped send from her wall

`src/server/herRoutes.ts`. She sends a record, and it lands in a *parent's* review queue
(`requestAlbum` → `suggest()`), never straight in his crate. The cap is three a day, kept in her
`profile_setting` under a key no route writes, and the same record twice counts once.
**Reuse:** the same shape for her sends, with a daily cap per contact, a duplicate counting once,
and a short refusal reason (`reason: "cap"`) that the page turns into something gentle.

### 2.3 Voice: `/api/tts` is not a route

The repo has no `/api/tts` route. Speech is `src/server/speech.ts`: HA's `POST /api/tts_get_url`
with the voice in `options`, plus a websocket to HA's `/api/websocket` to list the voices. It
needs `HA_URL`, `PLATEBUNKEN_HA_TOKEN` and `HA_TTS_VOICE`. `/api/speaker/say` reads a title or
a game question the same way. Incoming messages need nothing new here.

### 2.4 `/api/ukeplan`

`src/ukeplan/` and `src/store/ukeplan.ts`. The school PDF, uploaded in /admin → Uke or with
`pb ukeplan`. It is relevant because the owner's own example preset is "Be Pappa om å oppdatere
timeplan". That preset could be a **request** that also shows as a to-do in /admin → Uke, not
only a line in a thread (an owner question, §6).

### 2.5 `/api/websocket`: HA's, not ours

`/api/websocket` appears only as the *client* end. `haLights.ts` and `speech.ts` open HA's
websocket. **The server pushes nothing to the page.** Every update reaches the wall by polling
(`main.ts`, the `setInterval` block near the end):

| Poll | Every | Pauses when `document.hidden` |
|---|---|---|
| Now playing (and her light) | 2.5 s | yes |
| Alarm, sleep timer | 5 s | **no** |
| Note, wall, found, history | 60 s | yes |
| Ukeplan, weather | 15 min | yes |

`docs/DEPLOY.md` §7 says the proxy carries "no websockets to the browser", and that is a design
choice. A chat poll fits the pattern.

**The other push channel is the kiosk-command pull** (`src/server/kioskCommands.ts`): the kiosk's
freeze watch asks `GET /api/device/command?kiosk=<name>` once a minute. One of the commands is
`wake` (`xset dpms force on`), and the alarm already uses it. A message can therefore turn a
blank screen on within about a minute. The screen blanks after `kiosk_screensaver_seconds`
(600 s on both kiosks).

### 2.6 The store

`src/store/schema.ts`: ordered migrations by `PRAGMA user_version`, at **v10** (`studio_clip`).
The rules that matter live in SQL triggers ("A rule that lives only in a function is a rule a
future code path can walk around"). Chat would be **v11**, appended.

Profiles (`src/store/profiles.ts`): opaque ids; labels from the environment or the operator,
never the repo. Settings for non-default profiles go in `profile_setting` (key/JSON). `createProfile`
and the gate are deliberately **operator verbs (`pb profile`), not web routes**, because "a gate a
phone can loosen is a setting". The allow-list is the same kind of decision; see §4.5 for why
/admin is still acceptable now.

**How a kiosk is bound to a profile** (plan `2026-11-29-studio-and-sibling.md` §5.3): the
`pb_profile` cookie set from the launch URL, or the header `x-platebunken-profile`, or
`?profile=`. **Child routes have no authentication.** Anyone on the LAN can read and act as her
profile by sending the header. That is acceptable for a crate. It is **not acceptable for a
private thread**; see §4.6.

### 2.7 /admin and its login

`src/server/adminSession.ts` and `pinGuard.ts`: NOTE_PIN (6–12 digits, `.env`, from Bitwarden).
Five wrong tries lock it for 15 minutes. One good PIN sets the `pb_admin` cookie (HMAC, 90 days,
HttpOnly, SameSite=Strict, Secure behind HTTPS). Every `/api/review/*` route needs it, and so
does anything else `needsLogin()` names. Tabs: Kø, Søk, Bunken, Tall, I dag, Uka, Oppsett.

**There is one login, not one per adult.** NOTE_PIN opens all of /admin. It cannot be handed to
a grandparent so they can chat. Other adults need their own channel or their own narrow link.

### 2.8 Home Assistant

- **MQTT bridge** (`haBridge.ts`, `mqtt.ts`): its own MQTT 3.1.1 client to HA's Mosquitto on the
  LAN, with a login and no TLS. It publishes discovery and retained state, and **subscribes to
  `…/set/…` command topics**. HA writes "go through the same store and validation as /admin, so
  HA can never set what /admin could not". A chat inbox topic fits this exactly.
- **REST and websocket** with `PLATEBUNKEN_HA_TOKEN`, a **non-admin** HA user (`haLights.ts`:
  "a non-admin user may subscribe and call light services", verified 2026-12-05).
- **The server can reach the internet.** The container already calls `api.listenbrainz.org`,
  `psapi.nrk.no` and Apple's chart feed (`scrobble.ts`, `nrkArt.ts`, `chartLists.ts`). **Kiosk-2
  has no WAN** (ARCHITECTURE §8, UniFi). Only the server talks to the outside.

## 3. The principles, and where chat rubs

The phrase "the device does not hand out reasons to come back" does not appear verbatim in the
repo. These are the nearest rules:

- PRODUCT.md: "Not a screen to look at — the screen exists to help you choose, then gets out of
  the way." And: "The device never asks the child a question — no quiz, prompt, reward, streak or
  progress".
- ARCHITECTURE §2 principle 4. Plan §2: on her profile "she is still never asked a question".
- `docs/research/04-pedagogy.md`: "Streaks are a nag mechanism by construction".

**Where chat conflicts, and how to keep it on the right side:**

| Risk | Conflicts with | Keep it out by |
|---|---|---|
| An unread count, a badge, a red dot | "a screen that gets out of the way"; it pulls her back | One quiet "new" mark, as the note has. No number. |
| "Pappa is typing…", "seen ✓✓" shown to her | Waiting on a screen for a reply is the pull itself | No typing indicator. Nothing about whether the adult has read it is shown to her. |
| A sound on every message, at any hour | "Silence is a feature"; her room at night | Read aloud once, on her first touch, 07–19 (the note's rule). No chime at night. Waking the screen is a parent switch. |
| An adult asks "Hvordan var skolen?" | "Never asked a question" | That rule is about the *device* prompting her. A person asking is not the device. The device must not add "Svar nå!", reminders or nudges. |
| History to scroll and reread | "Not a screen to look at" | The wall shows today's messages, as the note does. The parent sees more in /admin. |
| A stranger reaching her | Principle 6 (the approval gate), by analogy | A contact list enforced by DB triggers (§4.5). Inbound channels drop every sender not on it. |
| "The child never sees an error" | A send that fails | Her message shows as sent. Delivery is retried, and only /admin shows a failure. |
| "HA is the control surface, never a dependency" | The HA channel | If HA is down, the HA channel waits. /admin always works. The wall never waits on HA. |

**The real tension is a product one, not a technical one.** Chat is the first feature on her
wall that another person can start. Everything else is something she chooses to start. The owner
should decide this on purpose (§6, Q1).

## 4. Recommendation

### 4.1 Shape

```
 kiosk-2 (no WAN)                 Platebunken server                      adults
 ─────────────────                ───────────────────                     ──────
 wall polls /api/chat/since ───▶  chat_message (SQLite, triggers)
 POST /api/chat/send  ────────▶   outbox ──▶ channel 'ha' ──MQTT──▶ HA automation ──▶ notify.mobile_app_<device>
                                         └─▶ channel 'telegram' ──HTTPS──▶ Telegram Bot API ──▶ adult's Telegram
                                  inbox  ◀── MQTT platebunken/<profile>/chat/in ◀── HA automation ◀── reply text field
                                         ◀── getUpdates long poll (allowed chat ids only)
                                         ◀── /admin "Meldinger" (login)
 announce via Piper/MA  ◀──────   speechText + announce (as the note)
 wake via kiosk command ◀──────   queueCommand(kiosk-2, "wake"), if allowed now
```

The server owns the thread, the list and every rule. A channel only carries text to and from
one known contact.

### 4.2 The adults' side: the options

| | How a reply gets back | Fits a family allow-list | Cost | Privacy | Reachable from the docker host |
|---|---|---|---|---|---|
| **HA companion app**, actionable notification | An action with `behavior: textInput` (or action id `REPLY`) fires the HA event `mobile_app_notification_action` with `reply_text` and `action` ([actionable notifications](https://companion.home-assistant.io/docs/notifications/actionable-notifications/)). An HA automation on that event ([event trigger](https://www.home-assistant.io/docs/automation/trigger/)) runs `mqtt.publish` ([MQTT](https://www.home-assistant.io/integrations/mqtt/)) to our inbox topic. | **Household adults only.** Each needs an HA user and the app on the household HA, which also gives them the house. Not for grandparents. | App free. Delivery is via HA's push relay, **500 notifications per device per day** ([notification details](https://companion.home-assistant.io/docs/notifications/notification-details)). Replying away from home needs the app to reach HA: Home Assistant Cloud costs **US$6.50/month or US$65/year** ([Nabu Casa](https://www.nabucasa.com/pricing/)), or the household's own remote access. | Content goes through Google's Firebase: "The contents of the notifications are not encrypted on the Firebase cloud messaging service". "No notification content is stored on remote servers" ([details](https://companion.home-assistant.io/docs/notifications/notification-details)). On home Wi-Fi, Local Push goes over HA's websocket instead and does not count against the limit ([local push](https://companion.home-assistant.io/docs/notifications/notification-local)). | Yes, already. The bridge to Mosquitto is up. |
| **Telegram bot** | The server calls `getUpdates` with a long-poll `timeout`, so it needs **no inbound port**. Unreceived updates are kept "not longer than 24 hours" ([Bot API](https://core.telegram.org/bots/api)). Reply keyboards give "predefined reply options" ([features](https://core.telegram.org/bots/features)). | Good. The bot "can't start conversations with users. A user must … send them a message first" ([bots](https://core.telegram.org/bots)). Enrol with a one-time deep link `t.me/<bot>?start=<code>`, up to 64 chars of `A-Z a-z 0-9 _ -`, which the bot receives as `/start <code>` ([features](https://core.telegram.org/bots/features)). The bot's username is public and searchable ([bots](https://core.telegram.org/bots)), so the server must drop every chat id not on the list. | Free: "private messaging on Telegram is free" ([FAQ](https://telegram.org/faq)). About 1 message/s per chat ([bot FAQ](https://core.telegram.org/bots/faq)). | Cloud chats use "Server-client encryption", not end to end ([FAQ](https://telegram.org/faq)). Telegram holds the text. | Yes. Outbound HTTPS to `api.telegram.org`, like ListenBrainz today. HA's own `telegram_bot` integration has a polling mode that needs no internet-facing HA, and an allow-list of chat ids ([HA telegram_bot](https://www.home-assistant.io/integrations/telegram_bot/)), but going through HA adds a hop for no gain. |
| **Signal via signal-cli** | `signal-cli` has a daemon with JSON-RPC ([signal-cli](https://github.com/AsamK/signal-cli)). HA's Signal integration only **sends**. Receiving is a REST sensor polling `/v1/receive/<number>` ([HA signal_messenger](https://www.home-assistant.io/integrations/signal_messenger/)). | Good: allow-list by number. | Needs a **spare phone number** to register (both sources above). JRE 25+. | End to end. But signal-cli is "unofficial", and Signal's terms forbid creating accounts "through unauthorized or automated means" and "auto-messaging" ([Signal terms](https://signal.org/legal/)). | Yes, outbound. **Upkeep:** "signal-cli releases older than two months may not work correctly" ([signal-cli](https://github.com/AsamK/signal-cli)). That is a container to bump every two months, against principle 1. |
| **A web page on the Platebunken server** | A per-contact page posts the reply. | Good: one secret link per contact, revocable. | Free. | Stays in the house. | The *adults* must reach the server from outside: a reverse proxy open to the internet, or Tailscale (free Personal plan: "Up to six" users, [pricing](https://tailscale.com/pricing)). Without push, nobody knows a message came. Web Push needs a service worker, which needs HTTPS ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API), [Push API](https://developer.mozilla.org/en-US/docs/Web/API/Push_API)). On iPhone it needs iOS 16.4+ **and the page added to the Home Screen** ([WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)). Hard for a grandparent. |
| **ntfy** (self-hosted push) | Action buttons are `view`, `broadcast`, `http`, `copy`. **No text input** ([ntfy publish](https://docs.ntfy.sh/publish/)). | Only canned replies via `http` buttons. | Free. | Self-hosted, but instant iOS delivery forwards a poll request through ntfy.sh to Firebase/APNs ([ntfy config](https://docs.ntfy.sh/config/)). | Yes. **Ruled out:** adults cannot type an answer. |

**Not usable for our server's own listener:** a non-admin HA token cannot subscribe to
`mobile_app_notification_action`. `subscribe_events` refuses any event type outside
`SUBSCRIBE_ALLOWLIST` for a non-admin ([events.py](https://github.com/home-assistant/core/blob/dev/homeassistant/auth/permissions/events.py),
[commands.py `handle_subscribe_events`](https://github.com/home-assistant/core/blob/dev/homeassistant/components/websocket_api/commands.py)),
and `subscribe_trigger` is `@require_admin` (same file). The reply therefore comes back through
an **HA automation → MQTT**, not through our websocket. That is better anyway: the phones'
`notify.mobile_app_<device>` names then live **only in HA**, like the disco-light scripts
(`09-disco-light.md`), and never in our database or repo.

**Pick:** the HA app for the household adults first, Telegram for outside adults second, and
/admin as the fallback that always works. Signal only if the owner insists on end-to-end
encryption and accepts the two-month upkeep. The web page only if the household already exposes
the server, and even then not for grandparents on iPhones.

### 4.3 Data model sketch (schema v11, appended)

```sql
-- Who she may talk to. Never deleted: removed_at, so old messages keep a sender.
CREATE TABLE chat_contact (
  id          TEXT PRIMARY KEY,                 -- opaque, like profile ids
  profile_id  TEXT NOT NULL REFERENCES profile(id),
  label       TEXT NOT NULL,                    -- "Pappa", "Bestemor": what the wall shows
  channel     TEXT NOT NULL CHECK (channel IN ('admin','ha','telegram')),
  address     TEXT,                             -- telegram chat id; NULL for 'ha' (HA maps it) and 'admin'
  added_at    TEXT NOT NULL,
  removed_at  TEXT
) STRICT;

CREATE TABLE chat_preset (
  id          INTEGER PRIMARY KEY,
  profile_id  TEXT NOT NULL REFERENCES profile(id),
  contact_id  TEXT REFERENCES chat_contact(id), -- NULL = offered to every contact
  text        TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 200),
  position    INTEGER NOT NULL,
  removed_at  TEXT
) STRICT;

CREATE TABLE chat_message (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,  -- also the poll cursor
  profile_id   TEXT NOT NULL REFERENCES profile(id),
  contact_id   TEXT NOT NULL REFERENCES chat_contact(id),
  direction    TEXT NOT NULL CHECK (direction IN ('in','out')),  -- in = to her
  text         TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 200),
  preset_id    INTEGER REFERENCES chat_preset(id),
  created_at   TEXT NOT NULL,
  delivered_at TEXT,          -- out: the channel accepted it
  heard_at     TEXT,          -- in: she opened or heard it (the note's heardAt)
  spoken_ok    INTEGER CHECK (spoken_ok IN (0,1))
) STRICT;

-- The fence, in SQL (schema.ts's rule): no message to or from anyone not on her list today.
CREATE TRIGGER chat_message_allowlisted BEFORE INSERT ON chat_message
WHEN NOT EXISTS (SELECT 1 FROM chat_contact c
                 WHERE c.id = NEW.contact_id AND c.profile_id = NEW.profile_id AND c.removed_at IS NULL)
BEGIN SELECT RAISE(ABORT, 'contact not on this profile''s list'); END;

-- And only to a wall that has text (Veggen): never his crate.
CREATE TRIGGER chat_contact_text_profile BEFORE INSERT ON chat_contact
WHEN (SELECT text_on FROM profile WHERE id = NEW.profile_id) IS NOT 1
BEGIN SELECT RAISE(ABORT, 'chat needs a profile with text'); END;
```

### 4.4 Routes and how a message reaches kiosk-2

**Child routes** (kiosk-2, `surfaceOf` = child, plus a device check, §4.6):

| Route | Does |
|---|---|
| `GET /api/chat` | Contacts (id, label), presets, today's thread, `latest` cursor |
| `GET /api/chat/since?after=<id>` | New rows only; an empty answer is a few bytes |
| `POST /api/chat/send` `{ contactId, presetId }` or `{ contactId, text }` | Checks the list, the cap and the length, stores, hands to the outbox. Always `ok` to her unless refused (`cap`, `nobody`). |
| `POST /api/chat/heard` `{ upTo }` | Clears the "new" mark |
| `POST /api/chat/speak` `{ id }` | Piper → MA announcement, exactly `/api/note/speak` |

**Parent routes** (login): `GET/PUT /api/review/chat/contacts`, `GET/PUT /api/review/chat/presets`,
`GET /api/review/chat/thread?contact=`, `POST /api/review/chat/send` (Pappa answers from /admin
as the contact with channel `admin`), and `POST /api/review/chat/enrol` (a 10-minute Telegram code).

**Ingress:** the MQTT topic `platebunken/<profile>/chat/in`, payload `{ contact, text, re }`. It
is subscribed beside the alarm's `set/…` topics and checked against the list like any write. The
Telegram long-poll worker runs in the server process and drops any `chat.id` not on the list.

**Egress for the HA channel:** publish `platebunken/<profile>/chat/out` `{ id, contact, label,
text }` (not retained). In HA, one automation per adult maps `contact` to that adult's
`notify.mobile_app_<device>`. Its action id carries the contact (`PB_REPLY_<contact>`), so the
automation that publishes the reply knows who answered. Use the `tag` to keep one notification
per conversation. **To check:** that this replacement works on both Android and iOS. The
actionable-notifications page does not describe it.

**Live on the wall:**

- **Polling, every 5 s,** with `GET /api/chat/since`. It runs beside the alarm poll and, like the
  alarm poll, keeps going while `document.hidden`, so nothing is lost behind a blank screen.
  Worst case is 5 s; the cost is one tiny request. SSE would also work over one connection, but
  it is new plumbing through a proxy designed without streams, and HTTP/1.1 caps a browser at
  six such connections per host ([MDN EventSource](https://developer.mozilla.org/en-US/docs/Web/API/EventSource)).
  Polling also survives every reload for free.
- **Page reload, Chromium restart, laptop swap:** nothing lives on the kiosk (principle 7). The
  page asks `GET /api/chat` on load. `localStorage` holds only "already read aloud", as
  `veggen.melding.lest` does for the note.
- **Screen off:** an incoming message queues `wake` for kiosk-2 **only if** the parent's switch
  allows it and the time is inside the wall's day (07–19, the auto-read window). The wake takes
  up to a minute (the freeze watch's cron). The message is read aloud on her **first touch**
  (`herInput` → the `autoReadNote` path), never by itself into an empty room. Outside the day
  window it waits, silent, for the morning.
- **Showing it:** the wall's existing note place. "Hva skjer i dag?" and the top-bar chip become
  "Meldinger", with the newest incoming message on top, its "Les opp", and a single "new" mark.
  A sheet (one key, as D, U and H are) shows today's thread with each contact and their presets.

### 4.5 The allow-list and presets in /admin

A new tab, **Meldinger**, shown for a profile with text on:

- **Kontakter.** Add a name ("Bestemor") and a channel. For `ha`, /admin shows the contact id
  to put in the HA automation. For `telegram`, /admin makes a deep link with a one-time code
  that expires in 10 minutes, and the contact is live only once that chat id has sent `/start
  <code>`. Removing a contact takes effect at once: the trigger refuses both directions.
- **Ferdige meldinger.** An ordered list, per profile, each one for everyone or for one contact.
  Drag to reorder. Order matters, because she finds them by place.
- **Samtaler.** Every thread, read-only except Pappa's own. Delivery failures are shown here.

**Why /admin and not only `pb`:** `profiles.ts` keeps the *gate* off the web because, when that
was written, the web surfaces sat behind a four-digit child gate. /admin now has a real secret
(NOTE_PIN, 90-day cookie, lockout). Adding a person is still the gate's kind of decision. So:
an HA/MQTT notification to Pappa every time the list changes ("Ny kontakt: Bestemor"), and no
HA entity that can add a contact. The list is changed in /admin or with `pb`, and nowhere else.

### 4.6 Child-safety rules

1. **She reaches only contacts on her list.** The trigger enforces it; a send to anyone else is
   refused before any channel sees it.
2. **Nobody outside reaches her.** There are exactly three ways in: MQTT (broker login, LAN),
   Telegram (allow-listed chat ids only, everything else dropped and counted for /admin), and
   /admin (login). An unknown Telegram sender gets no answer at all, so the bot reveals nothing.
3. **Close the LAN gap.** Today any device on the Wi-Fi can call child routes as her with one
   header (§2.6). Chat routes should also need a **kiosk device secret**: an HttpOnly cookie set
   from a secret in kiosk-2's gitignored `kiosk_url`, checked by the server. Then a guest's phone
   cannot read her thread or send as her.
4. **No attachments, links or images,** in either direction. Text up to 200 chars (`NOTE_MAX`),
   with the note's `tidy()`. Links in incoming text are shown as plain text, never clickable, as
   the kiosk's allow-list would block them anyway.
5. **Caps:** her sends per contact per day (send-to-brother has 3/day; chat needs more, for
   example 20, an owner question). Incoming too, so a stuck automation cannot flood her wall.
6. **Pappa can read every thread** in /admin, and she should be told so. That is a household
   decision (Q4).

### 4.7 Read receipts

- **Adult sees "hørt"** (heard or opened). The note already shows this in /admin, and it helps an
  adult know a message landed. In HA it can update the notification; in Telegram, one small
  reply ("✓ hørt"), or nothing.
- **She sees nothing** about whether an adult has read hers: no ticks, no "seen". That is the
  pull §3 warns about.

### 4.8 Retention

- **The wall shows today's messages,** as with the note. Tomorrow the wall is empty again.
- **The server keeps 30 days** for /admin, then deletes the rows. A nightly job, like the
  note's midnight rule but in SQL.
- `backup.ts` copies the database, so messages also live as long as the backups do. Either
  accept that or delete before the backup runs. The owner decides.
- **Telegram and Firebase hold their own copies** of what passed through them (§4.2). Write
  that in /admin beside the channel choice, so an adult picks it knowingly.

### 4.9 What it costs to build, roughly in order

1. Schema v11, store module and tests (the trigger tests first).
2. Child and parent routes, and the /admin Meldinger tab with the `admin` channel. **This alone is
   usable:** Pappa answers from /admin.
3. The wall: the sheet, presets, the poll, Les opp and the wake rule.
4. The HA channel: the `chat/out` and `chat/in` topics, plus an example automation in docs (with
   placeholders only).
5. Device secret on kiosk-2 (Ansible, with the owner's go).
6. The Telegram worker and enrolment.

## 5. To check before building

- That a reply sent from the HA app **away from home** arrives, given how the household reaches
  HA from outside (Nabu Casa, or other).
- `behavior: textInput` on the household's Android/iOS app versions. The docs list
  `textInputButtonTitle` and `textInputPlaceholder` as iOS options and give the reply field no
  platform marker ([actionable notifications](https://companion.home-assistant.io/docs/notifications/actionable-notifications/)).
- Whether Chromium marks the page `hidden` while DPMS has the screen off. The alarm poll ignores
  `hidden`, so the chat poll should too either way.
- The kiosk's `URLAllowlist` with a second query parameter (the device secret) in `kiosk_url`.

## 6. Open questions for the owner

1. **Should someone other than her be able to start something on her wall?** This is the first
   feature that does. If yes: may a message **wake her screen**, and in which hours?
2. **Who is on the first list?** Household adults only (HA app), or grandparents too (that means
   Telegram, or something else they already use)?
3. **Free text from her, or presets only?** Presets only at first is safest and easiest at 7; free
   text with a 200-char cap is the next step.
4. **May Pappa read her threads with other adults,** and does she know?
5. **Retention:** 30 days on the server, today on the wall. Should messages be kept out of backups?
6. **"Be Pappa om å oppdatere timeplan"**: a plain message, or a **request** that also appears as
   a to-do in /admin → Uke?
7. **Should the note stay as it is,** or become "a message from Pappa" in the same thread?
8. **Caps:** how many sends a day per contact for her (send-to-brother allows 3)?
9. **Remote access to HA:** is there one today? Without it, the HA app can show her message but
   cannot send a reply from outside the house.
10. **Is end-to-end encryption a requirement?** If yes, only Signal fits, with a spare number and
    a signal-cli upgrade every two months.
