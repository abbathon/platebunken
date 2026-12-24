# Plan: the music studio, and a second child

Settled in a grilling session on 2026-11-29. Nothing here is live. All of it is developed on
`feature/studio-and-sibling`, and nothing is deployed or applied to the kiosk until the parent
says so. The record player as the younger child uses it today must not change.

## 0. Corrections to what the docs assumed

- **The speaker is a first-generation Marshall Stanmore**, not the Klipsch R-14PM that
  ARCHITECTURE §7 and `research/05-klipsch-local-audio.md` describe. It takes RCA, 3.5 mm and
  Bluetooth. It has **no USB audio input**, so "Klipsch over USB" is not an option.
- **The time-of-day volume ceiling is dropped.** The parent decided it is not important. A
  brickwall limiter stays on the *instruments* only, because a drum pad hit at full velocity
  makes sharp peaks that a record does not.

## 1. The studio (younger child, about 4)

### What it is

- A **studio mode inside Platebunken** on the existing kiosk. Records and instruments share
  one system so he can play along with his own crate.
- Built as its **own service** that talks to the page over a WebSocket. That way it can later
  move to a dedicated laptop or desktop session.
- **Free play only.** No scores, no lessons, no right or wrong. The rule that the device never
  asks the child a question still holds.
- He uses it **alone**. Hitting a pad makes a sound, with no setup step.

### Hardware

| Device | Role | Notes |
|---|---|---|
| JAMJUM JP-1 | 16 velocity pads × 3 banks, 8 endless knobs | USB-C and BLE MIDI. Its LEDs cannot follow the music live: colours are set through undocumented SysEx and saved to its flash. Whether it needs a driver is unconfirmed, so test on arrival. |
| Focusrite Scarlett 2i2 4th gen | Sound card (replaces the M-Track Duo) | Kernel driver from 6.8. Set direct monitoring to silent with alsa-scarlett-gui. Its line outs go to the Stanmore's RCA input. |
| Yamaha PSS-A50 | Keyboard | 37 mini keys, velocity-sensitive, USB-MIDI, and its own speaker when the kiosk is off. |
| Parent's electric guitar | Plugged permanently into Scarlett input 1 (Hi-Z) | |
| VISIONKEY-1 | Standalone toy, not wired in | It sends audio only, no MIDI. |
| Powered USB hub | | Bus-powered hubs drop MIDI devices. |

### Pads

- **Bank 1** is drums, **bank 2** is fun sounds (animals, vehicles, clips the parent records),
  **bank 3** is the notes of one scale, so it is always in tune.
- **Knobs** control effects: echo, filter, pitch, plus amp settings when the guitar is in use.
  They sound fun at any position.
- **Pads never control Platebunken.**

### Guitar

Three amps, shown as covers to tap: **Ren**, **Rock**, **Metal**. The JP-1 knobs drive the
amp's gain and tone and its effects.

### Records and instruments

The parent chooses one of three modes in `/admin`. The default is **mix**.

- **mix:** the record keeps playing and the instruments play on top of it.
- **duck:** the record's volume drops while he plays.
- **pause:** the record stops while he plays.

### Architecture (hybrid)

```
JP-1 ─┐                       kiosk (X270)
PSS-A50 ─┼─USB─► platebunken-studio (Python, like platebunken-vis)
         │        reads raw MIDI (/dev/snd/midiC*D*), WebSocket 127.0.0.1:8787
         │                         │
         │                         ▼
         │        kiosk page: Web Audio sampler (pads, keys) + AnalyserNode → visualiser
         │                         │ (Chromium → PipeWire)
Guitar ─► Scarlett in ─► PipeWire filter-chain/mod-host (LV2 amp)  ─┐
                                   squeezelite (records) → PipeWire ─┼─► Scarlett out ─► Stanmore RCA
                                                                     ┘
```

- **MIDI is read on the kiosk, not by the Node server.** The server runs on the docker host,
  and the instruments are plugged into the kiosk. The helper is a small stdlib Python service
  in the same shape as `platebunken-vis`: loopback-only, it checks the request's origin, and it
  sends MIDI as small binary frames. This also avoids Chromium's Web MIDI permission prompt,
  which has had no policy to suppress it since Chrome 124.
- **Pads and keys play in the page.** Web Audio with MIT/CC0 samples (MuseScore_General or
  FluidR3_GM, plus CC0 kits). Latency only matters on output, where 20–30 ms is fine for a
  child. Still to measure on the X270.
- **The guitar plays natively.** Through the browser it would arrive 20–40 ms late, which feels
  wrong to the player. PipeWire at quantum 128 gives about 8–10 ms. Guitarix LV2 runs in
  filter-chain or in mod-host. Whether Guitarix runs inside filter-chain is unproven, so
  mod-host is the fallback.
- **squeezelite moves onto PipeWire.** This reverses c7abd82, where PulseAudio was masked
  because it took the sound card. It sits behind one Ansible variable,
  `audio_stack: alsa | pipewire`, which defaults to `alsa`, so the kiosk is unchanged until the
  parent flips it. Test it before Christmas, with the freeze-watch log as the guard.
- **Mix, duck and pause are done by the server/helper.** Duck sets the volume on squeezelite's
  stream, and pause goes through Music Assistant. WirePlumber's role policy is not used,
  because an AudioContext that is always open would keep the record ducked.
- **Recording**, later: `pw-record` from a studio sink makes "his own records". These go
  straight into his crate. The approval gate is skipped for them, because they are his.

### For 24 December

1. The PipeWire switch, tested on the kiosk while the new hardware is still boxed.
2. JP-1 bank 1 plays drums over a playing record. The visualiser reacts.
3. Then the keyboard. The guitar and recording come after Christmas.

## 2. The older child (7)

- **One server with profiles.** Each child has their own crate, theme, stats and gate. Moving
  to local Docker on each laptop is parked; the server stays where it is for now.
- **Her gate:** she can play anything on Qobuz that is not explicit (`metadata.explicit`, from
  Qobuz's `parental_warning`). She pins records to her own wall. The parent gets a weekly
  digest with **block** buttons, and anything blocked disappears for good, including from
  search. **The younger child keeps the full approval gate.**
- **Her interface:** same visual language. Text and search are allowed, as per-profile
  switches. She is still never asked a question.
- **Shelves:**
  - Music.
  - NRK Radio, through Music Assistant's Radio Browser provider.
  - NRK hørespill and podcasts as RSS feeds, including Supernytt forklarer.
  - Audiobooks from Audiobookshelf on the NAS.
  - The parent chooses which stations and podcasts appear.
- **Speaker and laptop:** a Stanmore III. On 24 December it plays over Bluetooth from a phone.
  The laptop comes later and connects through its 3.5 mm jack to the speaker's RCA input. The
  same Ansible roles apply.
- **School work and news** come later, in a separate locked-down session, not inside Platebunken.
- **The siblings' crates stay separate.**

## 2b. Karaoke and microphones (decided 2026-11-29)

- **Younger child: "sing along".** The microphone plays over the record. Voice effects (echo,
  robot, chipmunk, giant) are covers to tap, and there is no text. This is the studio again,
  with the mic as one more instrument.
- **Older child: both modes.**
  - A "Synge" view on now-playing with synced lyrics. The likely source is LRCLIB; check it, and
  check whether Music Assistant already provides lyrics. The button is hidden on songs that have
  no synced lyrics.
  - The same just-for-fun voice-effects mode.
- **Vocal removal: not now.** Singing over the original comes first. Later, stem separation
  (e.g. Demucs) can run offline on the server, for songs the parent marks.
- **Recording:** both children's songs are recorded through the same path as the studio's
  "his own records". Each child gets their own shelf of recordings.
- **Microphones:**
  - **His room:** a dynamic XLR mic on a desk stand at child height, plugged into Scarlett input 2.
  - **Her room:** a USB microphone, bought with her laptop.
- **Disco light:** parked on the roadmap (see §3).

## 2c. Screens chosen (2026-11-29)

Two prototype rounds; the first was rejected as generic. In round two the parent chose:
- **Studio: A "Maskin".** The whole screen is one Teenage Engineering-style device face with fixed
  places for the cover, eight knobs, the 4×4 pads with bank buttons, the guitar amps, the voice
  effects and the 37 keys. Colour comes from the active kiosk theme, and only where something
  lights. A record disc behind the cover shows playing, ducked and paused. Known weakness: a hit
  only lights the pad, so the celebration needs to be stronger.
- **Older child's home: A "Veggen".** A light, calm wall of her covers. Below it, radio as round
  buttons and hørespill and books with a resume bar. A floating now-playing bar, and a search
  palette over everything on `/`. Fully keyboard-driven.

The prototypes stay on `prototype/studio-v2` and `prototype/shelves-v2` as the primary source. Their
design briefs are in `.impeccable/surfaces/`.

### The studio screen, built (`feature/studio-screen`)

Rebuilt from A on the studio core (`src/ui/src/studio/screen.ts`, `screen-state.ts`), behind the
`studioEnabled` setting, so with it off nothing changes. Decided while building it:

- **The instrument is the way in.** There is no studio button. With the studio on, a pad hit or a
  key pressed while the crate or a record's page is up brings the studio screen up, and that same
  hit is already sounding and lit on it. Knob turns and key releases do not, and the parent's
  settings are never interrupted. Why: a button would be another 76 px target on screens that are
  full, and a picture of an instrument to find on screen before using the instrument under his
  hand is a step he does not need. The cost: he cannot play the pads while browsing the crate;
  playing is going to the studio.
- **The way back is the one he already knows** (ARCHITECTURE §4.4): the home button in its
  bottom-left corner, Esc, a tap on the cover (that record's number line, as the crate's
  now-playing panel does), or two minutes with nothing played and no hand on the machine. The
  next hit brings the studio straight back, so leaving costs nothing.
- **No rails or top bar on the studio.** The machine is the whole screen, with the mark printed on
  it; the theme discs and volume are on the crate, one tap away.
- **The celebration** (the comp's weakness): every hit throws three flat shapes of its bank (keys:
  the theme's ornament colour) from the pad or key up and over into the record behind the cover,
  which pulses in that colour as they land. The pulse is gated to three a second (WCAG 2.3.1),
  the bursts are capped at 30 in the air, and under reduced motion only the pads and keys light.
  The shapes fly on a layer under the sleeve, so they can never pass over the artwork.
- **The disc mirrors the server** from the same inputs (`recordDisplay`): the parent's mode, the
  activity the page reports, and whether a record is on. The page never waits on the server, so
  if Music Assistant cannot be reached the disc shows what was asked for.
- **The guitar and microphone modules are drawn but dimmed and inert**, with no sound behind
  them, until those paths exist. Their places are fixed now so nothing moves when they arrive.
- **The chosen bank is a solid key** (the comp tinted it, and a tinted triangle and square read as
  one muddy key).

## 2d. Practice, games and scoring: optional, per profile (2026-11-29)

The parent knowingly loosened "the device never asks the child a question" **for both children, as
an option**:
- **Keyboard practice (K7):** three modes. "Follow the lights" plays on regardless. "Wait mode"
  pauses at each note until the right key is pressed. Scoring is a mode. Gamification is welcome.
- **Karaoke (K8):** pitch scoring is a mode.
- **Everything is optional, set per profile in the parent's setup, and off by default.** Off, the
  child's screen behaves exactly as today: no questions, scores or streaks.
- **Hardware decides what can appear.** Each feature is only offered when its hardware is there:
  - light-guided practice needs a keyboard whose keys the computer can light;
  - karaoke and its scoring need a microphone;
  - the pads and keys need their MIDI devices.

  A profile switch that is on, without the hardware, shows nothing. It never shows an error or an
  empty mode. The kiosk helper's device list (platebunken-studio) is what tells the page what is
  plugged in.

## 2e. Karaoke decisions (2026-11-29, see research/11-karaoke.md)

- **K9: lyrics.** The Platebunken server asks LRCLIB directly, with an identifying User-Agent. It
  fetches ahead for pinned albums and caches locally; nothing goes into git. Self-hosting LRCLIB
  is being investigated.
- **K10: pitch scoring** compares against the separated vocal track. It arrives with vocal
  reduction, and works for Norwegian songs too.
- **K11: vocal reduction runs on the older child's XPS 15**, on its GTX 1650. That needs the
  NVIDIA driver; today the kiosk runs nouveau with the card asleep. Jobs run when nobody uses the
  laptop.
- **Sources are not only Qobuz.** Music Assistant aggregates many providers. Search goes across
  all of them.
- **Explicit is not that important (parent, 2026-11-29).** The filter becomes a per-profile
  setting, `strict | marked | off`, default **marked**. "marked" hides only items flagged explicit,
  so unmarked items and providers without the flag pass. The block list always applies.

## 2f. Hardware for Christmas, revised (2026-11-29)

- **The Scarlett is postponed until the guitar comes in.** Its job is the Hi-Z guitar input.
  Nothing else for Christmas needs it:
  - the pads and keyboard are USB-MIDI;
  - the mic (Streamplify MIC VOX) also has USB;
  - the X270's headphone jack still feeds the Stanmore.
- **His USB devices go through a powered hub (TP-Link UH700):** the JP-1, the PSS-A50 and the VOX
  (with a USB-C to USB-A adapter, because the X270's USB-C port is the charger).
- **The audio path for Christmas:** squeezelite and the page's instruments still need one mixer,
  so the PipeWire switch (`audio_stack: pipewire`) is still on the critical path. The output stays
  on the built-in card (`hw:CARD=PCH`); the mic is a second, USB card that PipeWire resamples.
- **Mics:** two Streamplify MIC VOX, one per child (XLR + USB-C, cables included, no stand). Hers
  goes over USB. His goes over USB now, and over XLR when the Scarlett arrives.

### Next up (0.9.x, before Christmas)

1. **Turn on the PipeWire switch on kiosk-1 and kiosk-2** and test it. That needs a few minutes of
   kiosk-1 downtime, and the parent picks the time.
2. **Sing-along mode for both children:** the USB mic mixed over the record, voice effects as
   covers, a limiter on the voice, and the mic pointed away from the speaker to avoid feedback.
3. **Bought 2026-11-29:** 2 × MIC VOX and 2 × TP-Link UH700, one of each per room. Her room
   still needs the 3.5 mm to RCA cable from the XPS headphone jack to the Stanmore III.

### Veggen ideas, all accepted by the parent (2026-11-29), to grill one by one

1. Lyrics in the listening scene ("Synge" under the big cover, LRCLIB cached on the server).
2. Sing-along in the same scene: her voice as a second line of light beside the music's silk.
3. "Nylig spilt": her last records as a row above the radio.
4. Shelves she builds herself ("Dansemusikk", "Rolig"), pinned from search like the wall.
5. Sleep timer: "stop after this record" or 30 min, the wall dimming as it runs down.
6. Morning greeting: at 07:00 dusk eases to day with "God morgen".
7. Record of the week: one cover a parent chose, hung apart with a short note.
8. Album page: → on a cover shows its tracks, so she can start from a favourite song.
9. The moving sun and shadows on his crate too, quieter for his dark themes.
10. **An alarm clock, integrated with Home Assistant** so the parent can change it there and build
    automations on it (asked 2026-11-29). Needs grilling first: who owns the time, what wakes
    her, whether she can set it, which profiles. Entity IDs and tokens stay in `.env`, never in git.

## 3. Open, to grill later

- Her laptop and the school session.
- Local Docker vs the hosted server.
- A shelf of records shared from his sister.
- A keyboard whose keys the computer can light (Casio LK-S250) when he is 6–7.
- Music videos (research started 2026-11-29: Jellyfin locally vs YouTube embed).
- **Roadmap, parked by the parent on 2026-11-29: a disco light per room.** The preferred design is a WLED strip
  that follows the record: `platebunken-vis` sends Audio Sync packets, and the server switches HA scripts. Children-safe
  flash limits apply. See `research/09-disco-light.md`. Open questions: D1, which lights are in the rooms now; D2, who
  switches it on; D3, when it ships.

## 4. Prototypes on this branch

- `npm run proto:studio`: three studio screens with working Web Audio pads. Questions it
  answers: what the studio looks like, and whether browser audio feels right on the X270.
- `npm run proto:shelves`: three takes on the older child's home screen (music, radio, books).

Both are throwaway work. Before merging, move them to a `prototype/*` branch and keep only the
decisions they settled.

## 5. Profiles — design (decided 2026-11-29, on `feature/profiles`)

Context: §2 settles one server with a profile per child. This section is how that lands in the
code without changing anything the younger child can observe. ADR-style: decision, then why.

### 5.1 What a profile is

A row in `profile`, which has existed since schema v1 and already keys `approved`, `play`,
`listen` and `manual_favourite`. So the crate, the wall, plays, listens and likes are **already
per profile**; nothing in those tables moves. Schema **v7** adds:

| Change | Default for existing rows | Why |
|---|---|---|
| `profile.gate` `'approval' \| 'open-with-review'` | `'approval'` | The gate policy is a property of the child, not a setting. |
| `profile.text_on`, `profile.search_on` (0/1) | `0` | The older child's switches. Both on means her home, Veggen (§5.10). |
| `profile.explicit_filter` `'strict' \| 'marked' \| 'off'` | `'marked'` | How the open gate reads the explicit flag (§5.9). Added to v7 in place before it shipped. |
| `profile_setting(profile_id, key, value)` | empty | Settings for every profile **except** the default one. |
| `block(kind, key, artist, title, uri)` | empty | One block list for both children. |
| trigger `approved_needs_review` | — | An approval profile's crate row needs an approved candidacy. |
| trigger `approved_open_needs_clean` | — | An open profile's wall row must pass its `explicit_filter` (strict: `explicit = 0`; marked: not `1`; off: anything). |

**The gate stays in the database.** Two triggers, in the same spirit as v1's: an
`'approval'` profile cannot get an `approved` row unless the album has an approved candidacy,
so `pin()` (below) or any future code path cannot write past the review queue by mistake; and an
`'open-with-review'` profile cannot get one for an album its explicit filter hides (§5.9).

**The gate is changed only by `pb profile`, inside the container.** Not by `/api/settings`,
which a four-digit child gate guards on the kiosk itself. A gate a phone can loosen is a setting,
and §2 principle 6 says it is not one.

### 5.2 Migration

- No profile is renamed, and no row moves. The existing child's data is keyed by whatever
  `PROFILE_ID` the deployment has always used. Renaming it to a literal `'default'` would mean
  updating `approved.profile_id`, which `approved_identity_frozen` correctly refuses. So **"the
  default profile" means `PROFILE_ID`**. It has meant that since v1, and nothing changes for it.
- Every existing profile row gets `gate = 'approval'`, `text_on = 0`, `search_on = 0`.
- **The default profile's settings stay in `setting`**, which is the old global table. Only other
  profiles use `profile_setting`. Nothing is copied, so a rollback to 0.8.0 still reads every
  setting the parent changed after the upgrade. The cost is one branch in `settings.ts`.
- An additive migration, in one transaction (`migrate()`): `ALTER TABLE … ADD COLUMN` with
  defaults, two new tables, two triggers. A 0.8.0 image opened on a v7 store does nothing:
  its migration loop starts past its own last entry, and it ignores the new columns and
  tables. **Before deploying, back up with `pb backup`** (never `cp`), the same as for any
  migration.

### 5.3 How a kiosk picks its profile

Precedence, first match wins, for the **child routes** (`/api/crate`, `/api/played`,
`/api/favourite`, `/api/stats`, `/api/settings`, `/api/speaker/*`, `/api/profile`):

1. header `x-platebunken-profile` (for a future page, or for curl);
2. query `?profile=`;
3. cookie `pb_profile`. The server sets it when it serves the page with `?profile=<id>`, so
   **the kiosk is bound by its launch URL** (`kiosk_url: http://…:8080/?profile=<id>`) and
   **the page does not change**: the browser sends the cookie with every same-origin fetch;
4. otherwise the default profile, which is today's behaviour exactly.

An id that names no profile is a **404 on the API**, not a fallback to the default. A
misconfigured kiosk then shows the sleepy crate (principle 2), not her brother's records, and
her plays do not land in his numbers. **Parent routes** (`/api/review/*`) ignore the cookie
and take only `?profile=`, so `/admin` on a phone that once opened her kiosk URL still shows
his queue. Before setting up her kiosk, check that Chromium's `URLAllowlist` matches a
`kiosk_url` that has a query string. Chromium URL filters can match on query parameters, so
the allowlist entry may need to stay query-free. Not tested; no Ansible change on this branch.
Decided (P4, §5.8): this is settled in Ansible when her laptop arrives.

### 5.4 API changes (all additive)

- Every existing route keeps its shape. Without a profile in the request it does exactly what
  it did.
- `GET /api/profile`: the resolved profile's `{ id, gate, text, search }`, for her page later.
- `GET /api/profiles`: the parent's list.
- `GET /api/blocks`, `POST /api/blocks` `{kind, artist, title?, uri?}`,
  `POST /api/blocks/remove` `{kind, key}`: the block list.
- `POST /api/pin` `{uri}`: an open profile pins a known, clean, unblocked album to her own
  wall. On an approval profile it is a 403. There is no other answer.
- `GET /api/review/digest?profile=&days=7`: what she pinned and played, as data. Delivery is
  for later.
- `/api/speaker/*` for a non-default profile plays to **that profile's stored player**. The
  default profile still uses the process-wide target, byte for byte.

### 5.5 The gate-policy seam

`src/server/gate.ts`. One small strategy per policy, chosen by `profile.gate`:

| | `approval` | `open-with-review` |
|---|---|---|
| What reaches the wall | `approve()` from the review queue, then the trickle | `pin()` by the child, placed immediately |
| May it play a uri? | unchanged: the page only has crate uris | known to the store, passes her explicit filter, not blocked; or on a listening shelf a parent chose |
| Search results | none (search off) | passes her explicit filter and not blocked, across every MA provider |
| Self-pin | never | when it may play |

**Explicit filter:** per profile since §5.9. `strict` is the original rule: `isClean(explicit)`
is `explicit === false`, and `null` (the provider said nothing) is treated as explicit, so
absent is never clean (`docs/research/03` §4). `marked`, the default, hides only
`explicit === true`. `off` filters nothing. For the approval child the flag stays advisory, as
§5 of ARCHITECTURE says.

### 5.6 The block list

- Rows are `artist` (key: the folded artist name) or `album` (key: `releaseKey(artist, title)`,
  so a remaster under another Qobuz id is blocked too). The folding is the same as the
  curation worker's. A name that folds to nothing (non-Latin script) keeps its lower-cased
  raw form, so it cannot match every other such name.
- **Applies to both children.** Blocked albums are filtered from the crate and its shelves,
  from search results, from the review queue, from `pin()` and from her play path. Positions
  are untouched: a block is a filter on the way out, not a withdrawal, so unblocking (a
  parent's undo for a mis-tap) puts everything back where it was.
- "Permanent" means it never expires. Only a parent's explicit unblock removes it.

### 5.7 Deliberately left for later

- ~~Her UI: the shelves, search and text.~~ Built in §5.10.
- ~~A search route for her.~~ Built in §5.10 (`GET /api/search`).
- Radio, podcasts, hørespill and Audiobookshelf **providers in Music Assistant**: a parent/infra
  task (`deploy/RELEASE.md`). The seam that reads them is built (§5.10).
- Delivering the weekly digest (email or HA notification). The /admin view and its block
  buttons are built (§5.8).
- ~~Listen tracking and scrobbling for her player.~~ Built in §5.8, with her own token.
- Curation and the trickle for a second approval profile (the review queue is global).
- A per-profile volume ceiling. `VOLUME_CEILING` applies to every room (decided, P3).

### 5.8 Decided 2026-11-29 (the parent's answers to the profile questions)

Built on `feature/profiles-followup` unless it says otherwise.

- **P1, can a block be undone? Yes.** `POST /api/blocks/remove` already exists, and /admin now has
  the button. "Permanent" means only that a block never expires on its own (§5.6).
- **P2, do her pins wait for a parent? No.** They land on her wall at once, as built. The weekly
  digest is the review.
- **P3, a volume ceiling per room? Not now.** One `VOLUME_CEILING` for both rooms.
- **P4, Chromium's `URLAllowlist` and a launch URL with `?profile=`.** Handled in Ansible when her
  laptop arrives. No Ansible change until then; the warning in §5.3 stands.
- **P5, may two profiles share a speaker? No, refused.** Choosing a player that another profile
  already uses is a `409` with a sentence that says which profile has it, from both
  `PUT /api/settings` and `POST /api/speaker/target`, for every profile. The default profile's
  player is the server-wide target (`speaker.target()`, which falls back to
  `PLAYER_ID_PRIMARY`). The check comes before Music Assistant is asked anything. The kiosk's
  speaker list shows a taken player greyed out. Why: a speaker is how a listen is attributed
  (below). Two profiles on one queue would put her listens in his numbers, or on his
  ListenBrainz account.
- **P6, blocked records in /admin's search.** They are shown, marked "blokkert", with an
  "Opphev" (unblock) button instead of "Legg til". Hiding them would make a mis-tap block
  impossible to find again. A request for a blocked record is refused with a reason, because it
  would sit in the review queue invisibly (the queue filters blocks out).
- **New: she gets her own ListenBrainz account.** The default profile keeps
  `LISTENBRAINZ_TOKEN` unchanged. Any other profile reads `LISTENBRAINZ_TOKEN__<ID>`, where `<ID>`
  is the profile id upper-cased with `-` turned into `_` (environment variable names cannot hold
  a dash in a shell or a compose file). An empty or missing variable means nothing is submitted
  for that profile. Three guards, each tested:
  - two profile ids that map to the same variable (`a-b` and `a_b`, or a near-twin of the
    default id) get **no** token, because the variable cannot say which of them it was meant for;
  - a non-default profile whose token is the same string as another profile's gets none (the
    default profile keeps its own);
  - the default profile never reads a `__<ID>` variable.
  The boot log says, per profile, its speaker and "ListenBrainz on/off", never a token.
  The repository still names no account (`scrobble.ts` header). "No loved feedback" holds for
  both profiles.
- **New: listen tracking for her player.** `speaker.ts`, through `listenRouter.ts`, follows a
  queue for every profile that has a player, not only the default one. Each listen is attributed to the profile whose player
  it was heard on, stored under that profile, and submitted with that profile's token. A queue
  that no profile owns is not tracked. When a profile changes speaker, the listen open on its
  old speaker is closed and kept as that profile's.
- **New: the weekly digest in /admin.** A fifth tab, "Uke", appears only when an
  open-with-review profile exists. It shows what she pinned and played in the last 7 days, from
  `GET /api/review/digest`, with block buttons for the record and for the artist. Delivery by
  email or notification is still for later.

### 5.9 The explicit filter is the parent's (decided 2026-11-29, `feature/her-home`)

The parent: "explicit is not that important". So the open gate's explicit rule is a per-profile
setting, `profile.explicit_filter`, set with `pb profile <id> --explicit strict|marked|off`
and reported by `GET /api/profile`:

- **`strict`**: only `explicit === false` passes; unmarked counts as explicit.
- **`marked`** (default): only `explicit === true` is hidden; clean and unmarked pass.
- **`off`**: no explicit filtering.

The block list applies in every mode, and the approval profile ignores the filter. v7 had not
shipped, so it was amended in place (one more column, and `approved_open_needs_clean` reads the
profile's mode) rather than adding v8. The mode is a column, not a `profile_setting` row,
precisely so the trigger can read it. Changing it never touches what is already on her wall.

**Why not strict.** Her search spans every Music Assistant provider, and providers disagree.
Read from MA's `dev` branch on 2026-11-29 (provider sources, not docs):

| Provider | Albums | Tracks |
|---|---|---|
| Qobuz | `True` only when `parental_warning`; never `False` | same |
| Spotify | `True` only when flagged | `True` and `False` |
| Tidal | `True` and `False` (default `False`) | same |
| Deezer | `True` / `False` / `None` from the API | `True` / `False` |
| YouTube Music | `True` / `False` when `isExplicit` is present | same |
| Apple Music | `True` / `False` when `contentRating` is present | same |
| Plex | `True` / `False` when a content rating is present | same |
| OpenSubsonic | never | `True` only when flagged |
| SoundCloud, Jellyfin, local files | never | never |

Under `strict`, everything from Qobuz (the household's catalogue) is unmarked and so invisible,
along with every provider in the last two rows. **That is the named consequence of `strict`: a
provider without explicit metadata is invisible to her.** Under `marked` they are visible, and
only what a provider flagged is hidden. One more rule closes the gap that opens: in search, a
release that **any** provider in the answer marked explicit is dropped in **every** copy
(matched by `releaseKey`), so a provider that never marks anything cannot show what Qobuz or
Spotify flagged. A per-provider allowlist is possible later if `marked` lets too much through.

### 5.10 Her home, Veggen (built 2026-11-29, `feature/her-home`)

Variant A of `prototype/shelves-v2`, rebuilt against the server.

- **Which page.** The server picks it when it serves `/` (`src/server/home.ts`): a profile with
  the open gate and **both** `text` and `search` on gets `her.html`; everything else, including
  a request with no profile and an unknown one, gets `index.html`. The crate's page never
  learns a second home exists, and the two pages share no module.
- **Her wall** is `/api/crate` for her profile: what she pinned, alphabetical like his.
- **Search** (`GET /api/search`): MA's global search, through her explicit filter and the block
  list before anything leaves the server. Results are remembered in memory and written to the
  store only when she plays or pins one, because `album` rows are what curation treats as
  "already seen" for her brother. Pinning uses `POST /api/pin`. An approval profile, or search
  off, is a 403 with no results before MA is asked.
- **Listening shelves** (`GET /api/listen-shelves`): radio, podcasts/hørespill and audiobooks a
  parent chose with `pb profile <id> --shelf radio|podcast|audiobook add|remove|list <uri>`,
  resolved through MA (`music/item_by_uri`, `music/podcasts/podcast_episodes`), with resume
  positions. Empty when nothing is chosen or MA cannot say; the page hides an empty row. Her
  play path accepts these uris as well as albums.
- **Now playing** (`GET /api/speaker/now`): her speaker's queue as MA last pushed it, polled by
  the page every 2.5 s. Pause and next use the existing `/api/speaker/*` routes.
- **Evening.** The comp was light only. After 19:00 and until 07:00 the wall turns to dusk
  (`logic.ts`), because a pale wall is the brightest thing in a dark bedroom and the kiosk
  themes have no night behaviour to follow.
- **Keys:** arrows, Enter plays, Esc back to the top of the wall, Space pauses, `/` or `s`
  searches, `+`/`−` volume. The device asks her nothing; refused pins quietly do not happen.
- **Motion and themes (2026-11-29, `feature/veggen-motion`).** The parent found the wall pretty
  but static. Chosen: always-on, very slow ambient motion (theme light drifting; a sun whose
  position turns the sleeves' shadows), a drift after a quiet minute, and while something plays,
  a listening scene with a visualiser more refined than the crate's ("Silke", `veggen/sound.ts`,
  same loopback feed). Themes are her own light wall paints, "less childish, prettier", each with
  a dusk; she chooses (T), and `?tema=` in the kiosk URL is the parent's default.

## 6. Alarm clock (decided 2026-11-29, not built)

The parent asked for an alarm clock on the kiosks, controllable from Home Assistant so that
automations can be built on it.

- **Platebunken owns the alarm, one per profile/kiosk,** and announces it to HA with MQTT
  discovery. This is the first piece of the MQTT bridge in ARCHITECTURE §12.8. It rings even
  if HA is down.
- **Entities per profile:**
  - `time` (the alarm time);
  - `switch` (on/off);
  - `select` for the days (hverdager / alle dager / helg);
  - `button`s for snooze and stop;
  - a `sensor` for the state (av / venter / lyser / ringer / slumrer);
  - an `event` (`ringing`, `snoozed`, `stopped`), so HA can, for example, fade up room lights.
- **Names stay out of git.** The HA device is named by the profile's label from the database
  (entity names are generic: Vekkerklokke, Vekketid, ...); the broker credentials live in
  `.env` and Bitwarden. Neither is in git. Built in `src/server/haBridge.ts` and `mqtt.ts`
  (a small MQTT 3.1.1 client, no dependency), tested end to end against a local broker.
- **What wakes her is her choice, made in Veggen:** a record from her wall or a radio
  station, "light first" (the wall eases from dusk to day before any sound), or both. The
  sound fades up gently from almost nothing to her normal level, never above the ceiling.
- **Her control on the screen:**
  - a small chip on the wall shows the next alarm;
  - while it rings, Space snoozes (9 min) and Enter stops.
  - The time, on/off and days are the parent's, in HA.
- **A Zigbee button by the bed** (the parent's idea) needs nothing from Platebunken: an HA
  automation presses the snooze or stop entity.
- **His kiosk gets the same machinery, off by default.** If it is used, it shows only as a
  picture, no text (PRODUCT.md).
- **Before building, confirm** (answered 2026-11-30):
  - the broker: Mosquitto runs as an HA add-on, and its logins are HA users. Platebunken
    gets a dedicated MQTT user from the infra session; the keys go in Bitwarden `mgmt` and
    `.env`, and are named in `deploy/RELEASE.md` (that release is not routine);
  - neither kiosk suspends: the base role masks `sleep.target` and `suspend.target`, and
    `kiosk_suspend_seconds` is 0, so the idle watch is not installed (checked live on both);
  - a ring while something else is playing: **a chime over it** (an MA announcement, as for
    notes), nothing more. The music keeps playing; the `ringing` event still fires;
  - a ring missed while the server was down is skipped, never played late.
- **How long it rings:** at most 3 minutes by default, then it fades out and stops. The
  length is a parent setting in /admin.
- **Light first wakes the screen:** the kiosks blank with xset DPMS, so the server queues a
  `wake` kiosk command shortly before the alarm, and the freeze watch (which already pulls
  commands) runs `xset dpms force on`. This is a kiosk Ansible change on both kiosks.


## 7. Veggen, second batch (asked 2026-11-30)

**Built on `feature/veggen-motion`:** clock (analog and 24-hour with seconds, Norwegian date),
her name as the title (from the profile label, never the repo), a real volume control, a page per
record (title or I) and per station/podcast/book, the now-playing page (bar or N) with progress,
previous/next and the track list, and five seasonal themes, offered once as each season turns.

**Decided, not built (needs things only the owner can give):**

- **Week calendar and "Hva skjer i dag?"** Events come from Home Assistant calendar entities. The
  server reads them with an HA long-lived token over REST (`/api/calendars/<entity>`). Token and
  entity ids live in `.env` only. The infra session's HA MCP cannot see calendars or ids.
  "I dag" shows today's events, the weather, flag days and holidays with a countdown (jul, her
  birthday from `.env`), and a note from the parent set from HA (an MQTT `text` entity, see §6)
  or /admin, cleared at midnight. Name days only if the list's licence allows it: check first.
- **Weather from yr.** MET Norway's Locationforecast for her place. Coordinates go in `.env`,
  never the repo. Follow MET's terms of service (an identifying User-Agent, caching, If-Modified-Since;
  read them before building). Drawn as a simple icon and words, not a chart.
- **School timetable.** It arrives as a PDF every two weeks. A small CLI (`platebunken timetable
  <pdf>`) extracts the table and writes the events to a local HA calendar (`calendar.create_event`),
  so the week view has one source. Needs a sample PDF to build against.
- **NRK radio.** Music Assistant's radiobrowser provider already finds the NRK stations
  (verified 2026-11-30). They go on her radio shelf from /admin like any station; NRK Super and
  NRK podcasts to check the same way.
- **Audiobooks.** MA has no audiobook provider configured (verified: jellyfin, qobuz,
  podcast_index and radiobrowser only, audiobook search returns 0). The options are the owner's:
  Audiobookshelf as a new MA provider, or a Jellyfin books library if MA's Jellyfin provider serves it
  (check MA's docs).
- **Kor Arti'** (korarti.no, Norsk kulturskoleråd's song-learning site, school licence, Feide
  login). No API, and the licence covers using it on the site. So a door on her wall ("Syng med")
  opens the site itself in the kiosk, with a way home. Needs the kiosk's Chromium allowlist widened
  to korarti.no and the Feide login domains, through Ansible and with the owner's go. She logs in
  herself. No Feide credentials are stored on the kiosk.

### 7a. Update 2026-11-30, later

- **Built:** the ukeplan, end to end. The school's PDF is read on the server
  (src/ukeplan/, its own zlib-based reader, no dependency), kept per profile, uploaded at
  /admin → Uke or with `pb ukeplan`. Her wall shows a headline in the top bar ("Nå: Norsk · så
  Tema", "I morgen: Turdag"), "Hva skjer i dag?" (D: the day's timetable with now marked,
  homework, what is coming with a countdown including julaften, the week's topics) and Uka (U).
  Clock faces (Klassisk, Alle tall, Læreklokke, Romertall, Enkel) and the big clock with the
  time in words (K). The Kor Arti' door, with `kiosk_extra_urls` applied to kiosk-2.
- **HA facts** (infra session, read-only token, 2026-11-30): weather comes from the met.no
  integration, so the wall reads yr through HA, not MET directly. There is no Local Calendar,
  so the timetable lives in Platebunken, not HA. The Mosquitto add-on is installed, and its
  logins are HA users the owner makes. There is no audiobook source.
- **Asked, not built:** favourite songs (a heart on the playing track, "Mine sanger"), notes
  from the parent read aloud (TTS; HA's `tts` service, or the browser's own voices; check which
  Norwegian voice is good enough), lyrics in the now-playing view (MA's lrclib provider is
  configured), and a play history on her wall ("Hva spilte jeg?").
- **To test on the device:** the Feide sign-in from kiosk-2. Her school may hand off to another
  identity provider beyond feide.no; if so, add that host to her `kiosk_extra_urls`.

### 7b. Built and decided, 2026-11-30 (branch `feature/veggen-today`)

- **Built:** the weather in "Hva skjer i dag?" from HA's met.no entity (server/weather.ts; `HA_URL`,
  `PLATEBUNKEN_HA_TOKEN`, `HA_WEATHER_ENTITY` in `.env` only); hearts on the playing song, "Mine sanger" and
  "Hva spilte jeg?" (H), from the existing manual favourite and the listen log; lyrics in the
  now-playing view (T), from MA's `metadata/get_track_lyrics` (LRCLIB).
- **Notes read aloud, decided with the owner (grilled 2026-11-30), not built:**
  - The parent writes the note in /admin, per profile. One note at a time; a new one replaces it;
    cleared at midnight. Optional "Fra" (remembered per phone): the wall shows "Fra pappa", the
    voice says "Melding fra pappa." first. About 200 characters, spoken exactly as written,
    emoji shown but not spoken. An HA/MQTT source comes later, with the alarm clock (§6).
  - Shown in "Hva skjer i dag?" and the top-bar chip, marked new until heard or opened. Read
    once by itself the first time she wakes the wall after it arrives (07–19, never during a
    game or Kor Arti'), and again whenever she presses "Les opp".
  - Voice: Piper `no_NO-talesyntese-medium` (local, CC0), through HA's existing `tts.piper`
    (an external Wyoming server): the server asks `POST /api/tts_get_url` for the audio and hands
    the URL to MA's `players/cmd/play_announcement` on her player, with MA's chime. Volume: her
    current step, never below 2 of 7. The same engine will give the listening games their
    Norwegian and English voices.
  - Same HA token as the weather; `HA_TTS_VOICE` in `.env`. The owner sets HA's internal URL so
    the audio links are fetchable by MA, and checks that the voice is on the Wyoming server.
  - Speech failing is silent on the wall; /admin says "ikke lest opp".
  - Kiosk-2 is in the lab, not yet in her room: audio tests there need no special timing.

## 8. Øv og lek: games from the curriculum (built 2026-11-30)

Asked: "minigames based on the 2nd to 7th grade læreplan … educational being the main theme".
Decided with the owner: she picks the level herself (2.–7. trinn, per game); quiet progress
(stars per game and grade, only ever up); the parent sees the week in /admin → Uke; the games
sleep when the wall goes to dusk (19:00).

Source: LK20 as in force from 1 August 2026, MAT01-06 (aims after every grade), NOR01-08
and ENG01-06 (after 2., 4. and 7.), from data.udir.no (kompetansemaalsett KV1021–KV1026,
KV1107–KV1109, KV1030–KV1032). Every level in spill/games.ts names the aim set it serves.
The old codes (MAT01-05, NOR01-07, ENG01-04) are expired.

Decided with the owner on 2026-12-24, after the games were reviewed:

- **Stars** (`store/stars.ts`): ★ Øvd, a finished round; ★★ Kan det, 8 of 10 right at the first
  try; ★★★ Kan det godt, 9 of 10 in two rounds on two different days. Never down, never for speed,
  no streaks. The rounds before that day keep what the old rule gave them (6, 8 and 10 of 10).
- **What she misses** comes once more at the end of the round, uncounted, and among the questions
  of another day (three a round at most) until it is right at the first try.
- **The answer moment**: her own answer beside the right one, and the finished fact whole.
- **Ukas øving** (`ukeplan/ukas.ts`, `store/ukas.ts`): the week's times table and practice words
  (se, skjul, skriv) at the top of the games. The school plan only proposes; the parent confirms
  the week in /admin → Uke, and until then it is not on her wall. No stars: it goes with its week.
- **Level**: one says "Passer nå" (norsk from 3., the others from 2., then by her last two rounds at
  a level). Advice only: every level stays open, and what she chose last has the light.

Next, not built: naturfag and samfunnsfag (NAT01-05, SAF01-05 aims fetched; e.g. kroppen,
dyr og planter, årstider, kart og verdensdeler), listening games once a Norwegian/English voice
is chosen (the same question as TTS notes, §7a), and programming/algorithms (MAT KV1023–KV1026),
which want a different kind of game than a quiz.

Also from 2026-11-30: kiosk.sh changes need the kiosk loop restarted to take effect (a
restarted Chromium came back with the old --app URL). The role should restart the session
loop when the script changes; until then a reboot carries it.

## 9. The studio makes music (decided 2026-12-03, branch `feature/studio-create`)

The parent wants him to *create* music, not only play along, including sampling his records.
Decided:

- **Real sounds.** The synthesised banks are replaced by bundled CC0/MIT samples (sources and
  attribution in `docs/research/`). The engine's `PadKit` / `KeyInstrument` seam stays.
- **Chop.** One button on the studio screen cuts the last few bars of the record that is playing
  into 16 slices, cut where the beats hit, and puts them on **bank 2** (fun sounds come back when
  there is no chop). No choosing. The audio is taken on the kiosk from squeezelite's own output
  buffer (the visualiser's source), so nothing is downloaded from Qobuz.
- **Kept on the server**, per profile: the newest chop replaces the old one, it never leaves the
  server or goes into git, and the parent can clear it in /admin.
- **Looper:** what he plays is recorded and loops at the record's tempo, in layers. One button
  clears it.
- **Step sequencer:** a 16-step grid on screen he taps to make a beat that keeps playing.
- **His own tracks:** what he plays (over the record or alone) is saved as his own record in his
  crate, without the approval gate (§1 "Recording").
- JP-1 facts and what to measure on arrival: `docs/research/12-jp1-midi.md`. FOSS to build on:
  `docs/research/13-foss-studio.md`.

### 9a. Built (2026-12-03, `feature/studio-create`)

- Under the cover, two by two: chop, loop, record, his tracks. Under the banks: the grid. All
  ≥ 76 px, fixed places. No text anywhere; the record key is the machine's one red.
- One shared bar of sixteen steps (`studio/pattern.ts`): the loop writes into it and the grid
  edits it, so the grid always shows what the loop plays. Pads only; the keyboard is not looped.
- A track is events (`studio/pattern.ts` `Take`), stored by the server and played back by the
  same instruments. A bank-2 hit in a track plays the chop that was on bank 2 when he made it;
  that chop is kept while any track uses it. Only his part is saved, never the record's audio.
  Putting his tracks in the crate (played through Music Assistant) needs them rendered to audio
  first, and is left for later.
- Chop failing (no record on this kiosk, or the tape is empty) shakes the scissors once. No
  message, no blame.
- Tone.js is loaded only with the studio on. Its Recorder is not used (research/13).
- Not yet tried on the kiosk: the tape (needs squeezelite -v and `kiosk_studio`), the tempo read
  from real records, and the latency of the loop on the X270.

### 9c. After an independent review (2026-12-03, `fix/studio-review`)

- **Every USB MIDI cable is read.** The helper opened each raw MIDI node once, which is cable 1
  only. It now opens a node until the kernel has no free cable, and the page's echo filter goes by
  the card the helper reports. WirePlumber's MIDI bridge is turned off while the studio is on
  (`research/12-jp1-midi.md` §1 has the kernel facts).
- **The microphone is a chosen device**, not "any input": the parent's `studioMic`, or the
  plugged-in one, never the laptop's own. While a game listens, the record is paused (the
  browser's echo cancellation does not hear it). Opening and letting go is `studio/mic.ts`.
- **Knob encoding is a setting per knob** (`studioKnobs`), and the six keys arrive as `button`
  events. Nothing is bound to the keys: pads never control Platebunken (§1).
- **/admin has the arrival checklist's tools:** the microphone, the knob encodings and a raw MIDI
  monitor with the browser's audio latency.
- **Still unmeasured, all of it:** nothing here has met the JP-1, the MIC VOX or PipeWire on the
  X270. `kiosk_audio_buffer_size` stays off until research note 15's stress test has been run.
## 10. Her room light (asked 2026-12-05; live since 0.9.32, scene moods 0.9.33)

The parent asked for light control on the older child's kiosk, tied to the alarm. **She controls
her own lights.**

**What is in her room (read from HA 2026-12-05; entity ids live in the database, never here):**
five lights: a dimmable ceiling puck, a dimmable wall cabinet, two Hue lightstrips (colour +
colour temperature) and a Govee strip (colour, effects). **No groups (owner, 2026-12-05):**
Platebunken stores the five lights one by one and never uses the Hue rooms (whose names in HA
are swapped between the two children's rooms anyway). Each light's own `supported_color_modes`
decides what it gets: colour goes to the three strips, brightness to all five.

**Everything goes through HA's light services on her own lights; no Hue groups, no Hue or HA
scenes, no Hue automations (owner, 2026-12-05).**

**Her control on the wall (all three asked):**
- a light chip by the clock (beside the bell chip); key F (L is the games) opens a "Lyset" sheet;
- **on/off, lighter/darker**: two big buttons, never a slider (as the volume);
- **moods**: Platebunken presets (a name, a brightness, a colour or white temperature), edited
  by the parent in /admin and sent as `light.turn_on` to her lights. She sees tiles with the
  preset's own colour;
- **free colour**: a ring of colour swatches plus warm↔cool white. It only moves the
  colour-capable lights; the others keep their brightness.
- one `light.turn_on` call takes a list of entities, so "all her lights" is still one call per
  press, without an HA or Hue group.

**Server:**
- `roomLight.ts` (what each press sends; Fest) over `haLights.ts` (HA REST for calls, one
  websocket for live state), with the existing `HA_URL` + `PLATEBUNKEN_HA_TOKEN`; every failure
  swallowed (a dead light is never an error on her wall). `studioLight.ts` (fix/studio-review)
  can move onto `haLights.ts` when that branch lands.
- Per-profile settings (profile_setting): `light.entities` (her lights, a list) and `light.moods`
  (`[{label, brightness, rgb | kelvin}]`). Set in /admin's Oppsett card. No light set = no chip.
- Routes: `GET /api/light` (on, brightness, colour, moods; read from HA's `/api/states/<entity>`,
  cached a few seconds; "on" = any of her lights on) and `POST /api/light` `{on|off|brighter|darker|mood|color|white}`.
  Profile from `?profile=` as every wall route.

**Alarm, "a combo, HA manages it":** Platebunken does not ramp the lamp. It keeps doing what it
does (phase `lyser` 10 min before the sound, events ringing/snoozed/stopped), and adds the
sunrise window (`sunrise_start`, `sunrise_full`) to the retained alarm state so HA can line up
with the wall's sunrise. The parent's HA automation does the ramp, e.g. on phase → `lyser`:
`light.turn_on` on her lights (listed one by one, no group) warm (2000 K) at 1 %, then 4000 K / 100 % with `transition: 600`. Her pressing
the light during the sunrise simply wins (a new `turn_on` ends HA's transition). A sample
automation goes in `docs/`, with placeholder entity ids.

**HA entities (MQTT, on her existing device):**
- `switch` **Lysstyring**: her control on/off. HA can turn it off at bedtime; the chip then
  shows the light but she cannot change it;
- `event` **Lys**: what she did (on / off / mood / colour), for HA automations and history.

**Settled 2026-12-05:** the server's non-admin HA token may call light services (`light.turn_off`
on her five lights, already off: HTTP 200, nothing changed). The Hue bridge's own automations are
not Platebunken's concern.

**Open:** the presets' names and colours (a first set is proposed when the sheet is designed);
a brightness floor or ceiling at night is not asked for now (the Lysstyring switch covers bedtime).

**Also in the first build (owner, 2026-12-05):**
- **Live state.** Her wall shows her lights as they really are, also when the smart switch or the
  HA app changed them: the server holds one HA websocket (`subscribe_trigger` on her lights'
  state changes, same token), so its view is always current; the wall reads it in the poll it
  already makes every 2.5 s (no new push channel). REST stays the fallback when the socket is down.
- **Light follows the record.** A "Plate" tile in the sheet: while it is chosen, the colour
  strips take the playing cover's main colour (the page samples the dock's cover, as it already
  does for its tint, and sends it once per record), with a 3 s `transition` on each new record. Dimmable lights keep
  their level. Ends when she picks anything else.
- **Fest mode, safe.** A "Fest" tile: a slow colour drift on the strips while music plays, from
  research/09's caps: at most 1 change per second, no strobe or device flash effects (the Govee
  strip's own effects are not used), no alternating saturated red, brightness capped (≤ 50 %).
  Stops when the music stops. A `switch` **Fest tillatt** on her HA device turns it off.

**Backlog (owner, 2026-12-05):**
- **Sleep timer dims too** (offered, not chosen for now): her lights fade with the music.
- **A smart switch in her room** (the owner prepares it): a Zigbee wall switch or button that
  works through HA, not the Hue bridge. HA automations map its presses to her lights (on/off,
  dim), and optionally to the alarm's Slumre/Stopp entities. The switch always works, even when
  Lysstyring is off (a child can always turn on her own light). Platebunken needs nothing new
  for it, except that her wall should show changes made by the switch (live state, above).
