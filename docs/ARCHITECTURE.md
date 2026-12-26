# Platebunken — design

> A record crate for a pre-reader. Browse album covers, put one on, hear it in your own room.

Name: **Platebunken** (Norwegian, *the record stack*). Earlier working name `metalkid`; briefly
`Platebaren`, after the record shop in Tromsø, and changed back. The mark and the naming note are
in `brand/` and PRODUCT.md.

**Privacy rule, absolute:** no child's name, no real room labels, no Home Assistant entity IDs,
no tokens, no IPs anywhere in this repository. Everything environment-specific lives in `.env`
(gitignored) with placeholders in `.env.example`. The child's room is `KID_ROOM` throughout.

---

## 1. What this is

A locked-down appliance that recreates discovering music by flipping through physical album
covers. A grid of cover art on a screen in the child's bedroom; tap a cover to pull the sleeve
out, tap a number to play it (§4.2 — reversed 2026-09-20; a cover tap used to start the record).
No text to read, no search, no menus, no settings, no way out.

**Primary user:** one child, age 4, pre-reader, Norwegian-speaking.
**Success, in six months:** he plays music without asking, and at least once a month plays
something nobody put in front of him.

**Non-goals.** Not a learning app. Not a streaming client. Not a tablet (a small part of the
older child's wall may be opened on hers, and its games work there with no network:
docs/plans/2026-12-25-tablet.md). Not a general-purpose
computer. It does four things and refuses the fifth.

---

## 2. Principles

1. **Reliability is the feature.** A beautiful thing that fails is worse than a plain thing that
   works. (The 2024 Sonos app rewrite is the cautionary tale in this exact product category.)
2. **The child never sees an error.** Failures render as a quiet, sleepy state; the parent gets
   the notification.
3. **Nothing he has memorised ever moves.** Spatial position is how a pre-reader navigates.
4. **The device never asks him a question.** No quiz, no prompt, no reward, no streak — not
   optional, not behind a parent gate. Evidence: expected tangible rewards undermine children's
   intrinsic motivation (*d* = −0.28 to −0.40).
5. **Silence is a feature.** When a record ends it ends, which is what sends him back to the crate.
6. **The approval gate is an architectural boundary,** not a filter setting. No code path can put
   an album in front of the child that the parent has not seen.
7. **The laptop is disposable.** All state lives on the server. Destroy the laptop, swap in
   another, lose nothing.

---

## 3. Architecture

```
┌────────────────────────── HA host ───────────────────────────┐
│  Music Assistant        library + playback engine            │
│    ├── Qobuz provider           (quality 6 = CD 44.1/16)     │
│    ├── Jellyfin provider        → NAS                        │
│    ├── Sonos (S2) provider      → KID_ROOM Play:1 + others   │
│    └── squeezelite provider     → the laptop (see §7.2)      │
│  MQTT broker                                                 │
└──────────────────────────────────────────────────────────────┘
                     ▲ ws (MA API) + mqtt — dialled out
┌──────────────── Docker host (the existing VM) ───────────────┐
│  platebunken-server     one image, one container  (§3.1)     │
│    ├── static           the built page, served by this proc  │
│    ├── SQLite           → a volume. The one thing here that  │
│    │                      has to outlive the container.      │
│    ├── MA client        WebSocket, persistent                │
│    ├── curation worker  suggestions → review queue           │
│    ├── admin API        parent's phone                       │
│    └── MQTT             HA discovery: controls + state       │
└──────────────────────────────────────────────────────────────┘
                     ▲ http — one port, dialled in
┌───────────────────── old laptop, KID_ROOM ───────────────────┐
│  Debian 13 → XFCE on X11 → Chromium --kiosk         (§8)     │
│    ├── platebunken-ui    vanilla TS, built, holds no state   │
│    └── squeezelite       an MA player on the analog jack     │
│  Audio out → Klipsch R-14PM (wired) │ Sonos Play:1 (LAN)     │
└──────────────────────────────────────────────────────────────┘
```

**Why Music Assistant.** It is the only backend where every requirement is a first-party feature:
a merged, de-duplicated Qobuz + NAS library; a LAN-local Sonos provider needing no cloud, no port
forwarding and no Sonos developer registration; a documented token-authenticated API with a
generated OpenAPI spec (`:8095/api-docs`); and a per-player `max_volume` that MA **re-clamps when
changed externally** — which nothing in the Sonos protocol offers.

**Why MA stays on the HA host.** MA sits in the audio path. If it ran on the laptop, a closed lid
or a yanked power cable would stop the music mid-song. On the server, the laptop can die and the
record keeps playing (on the Sonos path).

**Why not the alternatives.** Sonos' own Control API is cloud-only, OAuth-gated, cannot express
"browse a library", and caps favourites at 70 with no API to create one. Navidrome is unnecessary —
MA already serves sized thumbnails at `/imageproxy/<id>?size=N`. `node-sonos-http-api` is dormant
(last commit 2025-03-22, last tagged release 2017). Roon costs $15/month and wants a newer machine.
Full comparison in `research/01`.

**Verified deployment.** MA **2.9.9, API schema 31**, running as a Home Assistant add-on.
Music providers enabled: `qobuz`, `jellyfin` (which is where the NAS library actually comes
from — not the filesystem provider), `builtin`, `radiobrowser`, `podcast_index`. Metadata:
`musicbrainz`, `coverartarchive`, `theaudiodb`, `fanarttv`, `itunes_artwork`, `wikipedia`,
`lrclib`, and `lastfm_recommendations` — the last is worth reusing for curation rather than
calling Last.fm directly.
The authoritative command reference is that server's own `/api-docs/commands.json` — 238
commands — not any GitHub branch. Every command this app calls was confirmed present there.

**Client auth.** A dedicated non-admin MA user with `library.read` + `queues.control` +
`players.control` only. `auth/token/create` has `required_role: null`, so that user can mint
its own long-lived token once logged in; no admin account needs to be involved. **The long-lived token expires in 365 days** — the docs claim ten years,
the code says otherwise. Diarise it.

### 3.1 Where the server runs, and what it ships as

**A Docker image, on the Docker host that already exists. This has now been reversed twice** —
first the diagram above put `platebunken-server` on the HA host, then a Proxmox LXC was chosen,
and both are superseded. Neither is a bad answer; the image is a better one, for three reasons.

- **The host already exists.** A dedicated Docker VM is running and is already patched, backed up
  and remembered. An LXC is one more machine to do all three to, forever, for one small Node
  process.
- **An image is the only artifact a stranger can use.** If this ever goes public, the whole
  install is `docker compose up -d` — the same shape Music Assistant itself ships as
  (`research/01` §1.1), so the one thing a prospective user already has running is the one thing
  they need. A Proxmox LXC is a Proxmox-only artifact. And it is not even a real fork: an LXC
  would have meant building the image anyway and running Docker inside the container, which buys
  a layer of nothing.
- **The image is the deployment.** Rebuild from a tag, roll back to a tag. An LXC's state is
  whatever was last done to it by hand.

**Still not on the laptop.** Unchanged and not up for discussion: *the laptop holds no state.
Destroy it, swap in another, lose nothing.* The store holds the child's crate **positions**, and
a kiosk laptop in a bedroom is exactly the machine you reimage without thinking about it.

**The store is a volume, and that is the entire backup story.** Everything else in the container
is rebuilt from the image and is worth nothing. The SQLite file is worth everything: it is
append-only and it is what the child has memorised. So `docker compose down -v` is the one
command that destroys the product — say that in the README rather than assuming nobody will type
it. The volume is backed up on the Docker host's own schedule; nothing bespoke.

**Bridge networking, not host.** The server dials *out* to MA's WebSocket and to the MQTT broker,
and is dialled *in* on exactly one port — 8080 inside the container, and whatever `PLATEBUNKEN_PORT`
says on the host. Those are deliberately not the same knob: which ports are free is a property of
a machine, and the first host this was deployed to already had 8080 taken by something unrelated.
Hard-coding the published port would have made one host's accident every host's default. Nothing in it needs mDNS or SSDP. Music Assistant needs
`network_mode: host` because Sonos discovery does — **do not copy that here**; it is the obvious
cargo-cult and it hands a small Node process the whole host's network namespace for no gain.

**No credential is ever in the image.** The MA token and the MQTT password arrive through
`env_file:` at run time. Never `ENV` in the Dockerfile and never a `COPY` of `.env`: a layer is
public the moment the image is, and `docker history` reads it back. The image itself must be
publishable without redacting anything — that is the test.

**What goes in the image is what runs in it — and "runs" was read too narrowly once.** The
runtime stage carries `src/ma`, `src/store`, `src/server`, `src/curate`, `src/cli.ts` and the
built page. The two curation entries are there because the maintenance verbs were shipped
*outside* the image on the assumption that they were a developer's business, which quietly made
them unreachable from the only machine holding a real crate. §5.2 has the full account; the rule
it leaves behind is that a command which operates on the deployment belongs in the deployment.

**Multi-stage, non-root, and it serves its own page.** Build stage runs `vite build` and `tsc`;
runtime stage is a slim Node base carrying `dist/` and production deps only, running as a
non-root user, with a `HEALTHCHECK` that asks the app rather than the port. The page is static
files served by the same process that serves `/api/*`, so the page's origin and its API's origin
are the same one and there is no CORS story, no second container and no reverse proxy required
to make development match production.

**The secure-origin trap, and what to do about it.** §9 wants a Workbox service worker with
`navigator.storage.persist()` so artwork survives a reboot, and §8 keeps the Chromium profile
non-ephemeral for the same reason: warm covers are what stop a held-down arrow key showing black
squares. But a page served from another host over plain `http://` **is not a secure origin**, so
on this deployment there is no service worker and no persistent cover cache at all. Two ways out:

| | What it costs | Verdict |
|---|---|---|
| `--unsafely-treat-insecure-origin-as-secure=http://<host>:<port>` in the kiosk's Chromium flags | One Ansible variable. It is a flag on the client, so the server carries nothing | **Take this now.** Legitimate on a single-target kiosk on a LAN you own |
| TLS in the stack — a reverse proxy with an internal CA, trusted through Chromium policy | A certificate distribution story this LAN does not have, and the kiosk has no WAN so ACME needs DNS-01 | **The public-release answer**, not today's |

Decide this deliberately, because it bites late and quietly: the cache simply never persists, and
the symptom is intermittent black tiles on a cold boot, months from now, on the one machine
nobody wants to debug.

**And there is a second cost, found by unplugging the server with Chromium open.** Because the
page and the API now come from the same origin, an unreachable server is not a page with no
data — it is *no page at all*. Chromium renders its own error screen: white, English, with a
reload button. The app's sleepy state cannot help, because the app never loaded. That is
principle 2 broken at the exact moment it is most likely to matter, since the laptop and the
Docker host will not come back from a power cut in step.

Two things close it, and both are in the repo:

- **The kiosk launcher waits.** `wait_for_server()` polls `/healthz` and does not open Chromium
  until it answers, so the gap is the black root window §10 already describes rather than an
  error page. This needs nothing from the browser and is the fix that matters.
- **A cached app shell** — the same service worker as above, which is the other reason the
  secure-origin flag is worth having. It covers the case the launcher cannot: the page already
  open when the server goes away and something reloads it.

---

## 4. The child's interface

**Keyboard first.** Arrow keys and Enter are the primary input; mouse and touch work
alongside. The reason is measured rather than aesthetic: tap accuracy on an intended static
target at ages 4–6 is about **57%**, while a keypress cannot miss. Four arrows map onto a
grid without reading, and Enter is unambiguous.

```
← ↑ → ↓   move, over everything on the screen   Enter   press what is lit
Space     play / pause, in the studio too        Esc     one step back
1-7       a shelf, a track, a game or a bank     Tab     the next part of the screen
+ / −     volume      V   the record's video     *       next theme
```

In the crate, **← and → never wrap onto the next row.** They walk the row, and crossing the
edge of the 3×3 **flips the page** — which is the riffling motion the whole thing is
imitating. The flip keeps the same row and lands on the opposite column, so the hand's
sense of position survives it. ↑↓ move within the page and stop at its edges. Movement
stops silently at the ends of the crate: no error, nothing happens.

On the now-playing view ↑↓ open the **number line** (§4.2) and then walk it; Enter plays the focused
track. ←→ are no longer the volume there (2026-12-24: he turned his music down to nothing); + and −
are. **Space is play/pause on every screen**, in the studio and its games as well. On the JP-1, ‹ is
Esc on every screen and › is the games.

**Volume lives in one place, on every screen** — vertical, on the left rail under the theme
discs, louder up. It was first in the now-playing transport, so the crate took the keys and
showed nothing; then it flashed a readout that appeared and vanished. Both were wrong the same
way: a four-year-old learns a control by where it is, and a control that moves with the screen,
or is nowhere until you touch it, is several controls rather than one. At the ceiling the
blocks sit full and do not move, which says *that is all there is* without a word.

**Volume keys are accepted from several sources** — `+`/`−`, `NumpadAdd`/`NumpadSubtract`,
the media keys, and PageUp/PageDown — so the final controller does not dictate the code.
On a Norwegian layout `+` and `−` are both unshifted single keys.

The selected sleeve is unmistakable — it lifts, takes an accent ring, and the rest of the
crate dims. Subtle focus styling is for people who already know what focus is.

Four verbs, plus two toggles. Nothing else exists.

| Verb | Rendering |
|---|---|
| Browse | Arrow keys, or tap a cover in the crate |
| Play / pause | One large button |
| Volume | Two large buttons + a row of filled blocks |
| Skip | One large button, forward only |
| *Shuffle, repeat* | Two toggles, now-playing view only |

### 4.1 The crate

- A fixed page of covers with **page flip**, never infinite scroll. Crate-digging was flipping,
  not scrolling, and a crate has an end.
- **The flip is visible.** Nine sleeves sweep in from the side the hand moved towards, column by
  column, nearest edge first. Instant replacement made a new page indistinguishable from a
  redraw, which threw away the one moment the whole interface is imitating. A flip landing on
  top of the previous one is a *scrub*, not a flip — he is holding the key down to travel — and
  cuts straight through, because replaying the sweep would leave the crate permanently
  half-faded while he moves.
- **Append-only order, internally.** New albums are appended, never inserted, and position `2-3`
  is the same album forever — as a fact about the store (§5.1), not as a claim about the screen
  any more. The grid he actually sees is now **alphabetical by artist**, chosen for browsability
  once "album-driven" mattered more than "position is memorised" to the person building this.
  Position still exists, is still permanent, and still decides which approved album releases
  before which; it has stopped being what is drawn. A withdrawn or still-trackless album is
  simply absent from the alphabetical list rather than left as an empty tile at a fixed slot —
  there is no fixed slot left to leave empty for it.
- **An arrow on each side of the covers, pointing the way it takes you.** This replaced two
  things: a row of one pip per page, and then a pair of crate-depth rails that stood where the
  arrows stand now.

  The pips had to go because the crate is append-only and fed by a curation worker — twelve of
  them needs exactly the two things PRODUCT.md measured him as unable to do, counting past a
  subitizing range of 2.8 and comparing ordinal positions at 0.66 accuracy. The depth rails
  that replaced them were honest, a quantity seen rather than counted, but honest is not the
  bar: they still asked him to work out what they meant, and all they ever meant was *there is
  more that way*. An arrow says it outright.

  The arrows **vanish** at the ends of the crate rather than greying out — nothing that way,
  nothing to press, the same silent stop the arrow keys make, said in the same place. They are
  laid out beside the grid rather than pinned to the window, so they stay next to the covers at
  any width instead of drifting into the margin or onto them.
- **The sleeve a record is currently coming from is marked** with a solid bar beneath it —
  never a ring, so it cannot be confused with the selection frame, and never over the artwork.
  He plays something, wanders off and comes back; he is four and will not be holding which one
  it was. This is the return half of §4.4's home target.
- **No text the child needs.** Cover art only — with one line in the bottom gutter naming the
  selected album's artist, title and year. It is not for him: he cannot read it and never needs
  to, because the frame already says what is selected and this only ever agrees with the frame.
  Same move as the track titles in §4.2 — small, dim, non-functional, there for whoever is
  standing next to him. It keeps its height when it has nothing to say, so the crate above it
  never shifts, and it sits centred and clear of the page-flip buttons at either edge.
- Separate shelves — **new**, **recent**, **most-played** — are *additional surfaces*, never
  reorderings of the crate. **Built**, as four fixed slots on a right-hand rail: the crate
  itself, then the three shelves. Each shelf is capped at one page and keeps its own cursor, so
  leaving the crate to look at what is new and coming back does not cost him his place.

  **The fourth slot is the billboard (2026-11-08), no longer a most-played grid.** At the
  parent's request it charts his top seven records and top seven tracks over the last thirty
  days — ranked covers with a bar as long as the plays, a podium on the rail instead of the
  heart. It is a picture of what he already did, never a target: no counts, no "new entry", no
  movement announced, and nothing on it he can press to raise anything. Thirty days so it moves;
  seven rows so it fits without scrolling. The same numbers, in full, are on the parent's
  Statistics tab and at /admin (`src/store/stats.ts`, `/api/stats`).

  `recent` and `most-played` are built from what he played and from nothing else — there is no
  separate tracking. `new` USED to be the tail of the crate reversed, exact only because the
  crate's own display order was append-only — the last albums added were the newest by
  construction. That stopped being true the day the grid went alphabetical: the tail of an
  alphabetically sorted list is "whatever sorts last by artist", not "newest". `new` is now
  server-computed straight from the permanent internal release position instead (`position DESC`
  — see §5.1), independent of how the grid chooses to draw the crate.

  **A shelf with nothing on it keeps its slot and goes inert** rather than disappearing. A rail
  that grew as shelves filled would move marks he had already learned, and spatial position is
  the only index a pre-reader has. A dim, visibly different slot is a worse control than a live
  one and a far better one than a rail that rearranges itself.
- A **new** album appears on the new shelf, released on a trickle (a steady drip even if a dozen
  were approved at once) so there is nearly always a reason to walk over and look.

### 4.2 The album view

The track list, rendered as a number line — the best-evidenced pedagogic feature in the design.

- **One vertical column**, evenly spaced, top to bottom. Never a wheel, arc, ring, carousel or
  grid: the linear geometry carries the measured effect, not the numerals.
- Rows **≥ 96 px** tall, full width (above the 76 px floor, because adjacent rows mean a miss lands
  on a neighbour).
- Numeral **left**, ≥ 64 px, plain high-contrast sans, **tabular figures** so the column reads
  straight. **The face is chosen against this job and nothing else** (`src/theme/fonts.ts`): it is
  the only place in his interface where typography does real work, and Archivo — which arrived
  with the first prototype and was never argued for — has condensed digits and a `1` lighter than
  every other numeral, which in a number line makes the first numeral he meets read as a divider.
  Andika (SIL, drawn for beginning readers) and Lexend are the candidates. Switchable in settings
  and with `?font=`, so the answer comes from watching him rather than from judgement. **Production
  must self-host the winner** — the kiosk has no WAN.
- **True track numbers, 1…n.** No truncation, no renumbering. Accuracy is what makes it learnable.
- Track title small and dim to the right — for the parent, ignorable by the child, non-functional.
- Tapping a row plays from that track. This is *play* aimed at a smaller object, not a new verb.
- **Tapping a cover opens this view and starts nothing** (reversed 2026-09-20, by the parent,
  after watching it used). A cover tap used to be *play*, which meant finding out what a record
  was required stopping whatever was on. Browsing and listening are separate acts now, and the
  transport below the number line — back, play, pause, forward, four buttons each with one
  meaning that never changes — is what starts a record.
- Playing row marked by a **solid block of colour**. Not a pulse, not a glow, not an animation.
- **No dots or pips** beside numerals: mean subitizing range at 42–57 months is 2.8. The row's
  position in the column already *is* the magnitude cue.
- **Never require an ordinal comparison.** Only 26% of 4-year-olds can order the digits 1–6.

### 4.3 Now playing

- Cover near-fullscreen, square, uncropped, no text overlaid.
- Band name **once**, large, centred, plain capitals — below the art, never a control.
- **The track list is here and always visible**, beside the cover. It was briefly a screen of
  its own opened with ↑↓, which was wrong twice over: a four-year-old has no reason to guess
  that a key opens something, and the list is most of what this screen is for. The cover gives
  up some size for it. ↑↓ walk the list; there is nothing to open.
- **Skipping past the last track is the end of the record, not a dead press.** The screen goes
  back to the crate with the finished album still selected. Principle 3 says silence is a
  feature — a record stops, and that is what sends him back to the crate — and that only works
  if the screen goes with him. Sitting on a stopped now-playing screen makes an ending look
  like a failure, and he has no way to tell the two apart. He lands where choosing happens,
  and the selection is the only record he has of what he just heard. On the kiosk the trigger
  is Music Assistant reporting an empty queue; the behaviour is the same function.
- **The host owns idle behaviour, not the app.** The app implements no idle timer, no dim and
  no clock — none of that changed with what follows.
- **A visualiser, reversed in on the parent's say-so (v0.8.0).** This section used to say "no
  visualiser". There is now one, and it stays the parent's choice: Utseende → Visualiser picks
  Regnbue, Signal or Puls, or turns it off. It draws full-screen behind the now-playing view
  only, never on the crate, and only while the laptop itself is playing. squeezelite runs with
  `-v` and exports its samples to shared memory. `platebunken-vis.py` (roles/kiosk) turns them
  into 48 spectrum bands and a waveform and serves them on `ws://127.0.0.1:8786`. Chromium's
  policy allows that one loopback URL. When Music Assistant plays to Sonos there are no samples,
  and the page draws nothing rather than something fake. The cost budget is the old i915:
  canvas 2D, about 50 rectangles a frame, no blur or filters. The text gets a plain scrim
  while bars are behind it.
- Music keeps playing while the screen is dark, because playback lives in Music Assistant (or
  squeezelite, for the laptop-jack path) and not in the page. The browser therefore holds no
  wake lock and never fights the host's screen state — a free consequence of §3's decision to
  keep the laptop a stateless UI. It does **not** keep playing through a suspend, which is
  exactly why suspend, below, checks first.
- **Do not install a screensaver program, and never a locking one.** X's own blanking hands the
  waking keypress on to the page, so the first press both lights the screen and does what he
  meant; a screensaver or lock swallows it, and a press that does nothing is exactly the
  disappointment principle 1 is about — `xset s blank` + `xset dpms` on the Debian kiosk.
  **Tried once, reverted the same day:** xscreensaver ran a `mode: blank` non-locking
  screensaver at 10 minutes for about half an hour on 2026-09-26 before the kiosk hard-froze
  ~27 seconds into a later boot — no kernel panic, no GPU driver error, no clean shutdown
  logged, journal simply stops. Correlated with xscreensaver's own session daemon on this
  machine's old (2017, Kabylake) i915 GPU, not proven against it — there was no coredump tool
  installed to get further than correlation, and this runs a child's device, so the
  investigation stopped there rather than trying to reproduce it live. `xfce4-screensaver`,
  `light-locker`, `xscreensaver`, `xscreensaver-data` and `xscreensaver-gl` are all purged.
- **Suspend is off (`kiosk_suspend_seconds: 0`).** As built, it never worked: the base role
  masks the sleep targets, so every attempt failed with "Access denied" for six weeks without
  one suspend. Turning it on means unmasking those targets as well. What it does when on:
  **after 30 minutes idle *and* nothing playing, the laptop suspends.** Squeezelite's own ALSA
  PCM state (`/proc/asound/*/pcm*p/sub0/status`) is the source of truth for "playing", not
  Music Assistant's queue state — a false "not playing" here is exactly the state that must
  never cut a record off mid-track. `platebunken-idle-watch.sh` polls both that and
  `xprintidle` every 30 seconds and calls `systemctl suspend` only when both agree. Waking is
  any key; autologin plus no locker means the crate is exactly where he left it. Nothing in the
  xscreensaver freeze implicated this half, so it was kept.
- **Chromium runs with `--password-store=basic`.** Autologin never supplies a password, so PAM
  never unlocks the login keyring, and Chromium's default libsecret-backed store asks it to
  unlock anyway on every start — an "Unlock Login Keyring" dialog nobody is there to answer,
  stealing input from the crate behind it. Nothing on this kiosk needs an encrypted password
  store; this keeps Chromium from asking gnome-keyring at all.

### 4.4 Getting home

A permanent home target in the same corner forever, plus a quiet auto-return to the crate after
inactivity. **No back button** — "back" is a stack concept and he does not have one.

The studio screen (when the parent has turned the studio on) keeps the same target in the same
corner, and returns to the crate by itself after two minutes with nothing played. Its way in is
the instrument itself: a pad hit or a key pressed on the crate or a record's page brings it up
(plan `2026-11-29-studio-and-sibling.md` §2c). It is the one child screen without the rails and
the top bar of §4.6: the machine fills the screen, the mark is printed small on its top-left
corner like a maker's name, and the way to settings is from the crate, one tap away.

### 4.5 Hard interaction rules

- Minimum **76 px** for every control (NN/g children's guidance ≈ 2 cm; nearly double WCAG AAA).
- **Assume half of taps miss.** Measured success on a static intended target at ages 4–6 is **57%**.
  A miss must be harmless and a retry instant.
- **No long-press anywhere the child needs it** — 20% success at this age. It is therefore a good
  hidden *parent* gesture.
- No pinch, no precise drag, nothing timed, no two-handed gestures.
- **Dead zones along the screen edges** — children press with the full finger pad, at an angle,
  often several fingers at once.
- **No destructive action exists.** No delete, no settings, no queue editing. Undo is not a concept
  he holds, and a confirmation dialog is useless to someone who cannot read it.
- **No boot, no splash, no loading state, no empty state.** Instant time-to-music.

### 4.6 The top bar, and settings on the device

The mark sits small and centred at the top of the child's screens, with a menu button beside it.
An earlier version of this document said the logo never appeared on any surface he touches; the
parent reversed that. What that rule protected still holds — no splash, no boot screen, nothing
that delays him.

**The menu button is deliberately below the 76 px floor**, at 44. That floor exists so the child
can hit the controls he needs; this is the one control he must not hit, and the same reasoning
that sets a minimum for the others sets a maximum for this one. A stray press still costs
nothing: it opens a keypad he cannot pass, and Esc, the close target and an idle return all lead
back out.

**The gate is a child gate, not security.** Four digits compared in front-end JavaScript stops a
four-year-old and nobody else. The real boundary is unchanged and elsewhere: the kiosk lockdown
(§8), and the fact that no credential for Music Assistant, Qobuz or the store is ever in the
page. Nothing should grow behind this gate that anyone is asked to trust it with.

**Settings are the one surface in the product made of text**, which makes them the surface
PRODUCT.md's Norwegian-and-English commitment is actually about. Sound (volume ceiling, starting
volume, output path), Sources (which suggestion sources feed the queue, charts among them),
Shelves (the new-shelf trickle), Appearance (default theme, numeral face) and Language. On the
kiosk each of these lands in `.env`, the store, or an MQTT topic Home Assistant owns — never in
the page. The review queue itself stays on the phone (§6): it is a ten-second-a-day job done
somewhere else, not something to stand in a bedroom doing.

### 4.7 Themes

A four-year-old who is currently deep into vikings should be able to have a viking record
player. `src/theme/themes.ts` holds the themes as pure data; the prototype renders them.

A theme is bounded hard, because PRODUCT.md is explicit that the product's visual world must not
compete with the covers it displays:

1. **Chrome only.** Background, frame, buttons, page furniture. A theme never overlays, tints,
   crops, filters or decorates the artwork. The sleeve is untouchable — and that includes the
   procedural fallback cover, which stands in for album art and so is not a theme surface.
2. **The child sets it, and the parent sets the default.** Three discs, top-left, in every crate
   variant, forever — and `*` on the keyboard does the same thing. This is a fifth verb, and the
   smallest one that exists: the device looks different and nothing else changes.

   It is a picker, not a question, and the difference is structural. **There is no mode.**
   Nothing opens, nothing closes, nothing waits for an answer, and there is no state in which
   the crate is unavailable. No text, ever: each disc wears its own theme's background, ring and
   accent, so it shows what it does. It lives in the **edge dead zone** of §4.5 — and it is the
   ideal occupant, because it is the one control in this product where a stray palm press costs
   nothing at all, so a miss there is free. Its position never changes, so it never disturbs
   what he has memorised.
3. **A theme carries no spatial information.** No position, no layout, no target size, no key
   mapping. That is precisely what makes themes the *one* thing in this product that can be
   changed freely: switching from `natt` to `vikingtid` cannot move anything he has memorised,
   because a theme holds nothing that could move. A test enforces it.
4. **Motion has a floor and a reason.** The frame settles when a key is pressed and arrives from
   the direction the hand moved; that part is a reply. The **tracer** — a light running the
   frame's perimeter — is not a reply, and it is here because a frame should look alive rather
   than like a box. It is bounded instead of banned: only on the selected sleeve, never on the
   now-playing screen he leaves running, and **never faster than `TRACER_FLOOR_MS` (1800 ms)**.
   That floor is the one rule in the theme module with a person on the other end of it — a
   bright moving edge forty centimetres from a four-year-old's face, for as long as he is
   choosing, is not a style decision. It is derived and deliberately conservative rather than
   quoted from a standard, and a test enforces it.

   Under `prefers-reduced-motion` the tracer disappears and the ring goes **solid** in its
   place. Losing the animation must never cost him the selection.

**A theme is three things, not a palette.** Colour alone was the first attempt and it failed the
only test that matters: a four-year-old who is into vikings looked at it and saw an orange dot.

- **An emblem.** A longship, a ringed planet, a moon. `0 0 64 64`, `currentColor`, and it has to
  survive being drawn at 40px, because that is its size on the picker disc — the one graphic in
  the product a pre-reader has to recognise on sight. Silhouettes, not line art. The longship
  took three drafts: stripes and short prow posts read as a basket, then as a crown, before
  separation fixed it — posts out at the edges, a solid sail well inside them, air between the
  two. Detail is what a 40px drawing cannot spend.
- **A backdrop, and it moves.** The theme's world, filling the space the covers do not, at a few
  percent opacity, scaled to cover and cropped. This is the only surface where a theme may be
  more than chrome, and it is allowed precisely because it can never compete with artwork: it
  sits behind everything and covers are opaque. `MOTIF_MAX_OPACITY` keeps it a texture rather
  than a picture. `natt` has none, which is that theme's whole argument.

  The waves wave — three lines drifting at three speeds, with a ship riding them; the starfield
  twinkles in three groups out of phase and a ring turns. Motion is declared by tagging elements
  with a small shared vocabulary (`MOTIF_MOTION`), with the timings in the stylesheet so
  `prefers-reduced-motion` is honoured in one place. A test greps both directions, because a
  class-name typo would fail silently as a backdrop that simply never moves.

  **`MOTIF_DRIFT_FLOOR_MS` is 6000.** This is the largest moving surface in the product, in a
  bedroom, at night, behind the record he is trying to choose. Slow enough and it is weather;
  quick enough and it is a visualiser. A drifting path must also be drawn from `-90` well past
  the right edge: it is shifted a whole 80-unit wave period and still has to cover the viewBox
  at both ends of the cycle, or the sea grows a seam. Tested.
- **A plate shape.** Round, shield, hex — the silhouette of every chrome button. It is painted
  on two clipped layers *inside* the control and never as a `clip-path` on the control itself,
  because that would clip the hit area along with the picture. §4.5 puts a hard 76 px floor
  under every target. **A theme may change what a control looks like; it may never change what
  it is possible to hit.** A test greps the stylesheet to keep it that way.

**The selected sleeve.** Four layers: a static ring (dim but solid — the legibility floor), the
tracer, corner ornaments, a halo. The lift and the focus state live on the slot rather than the
cover, so the frame travels with the sleeve instead of peeling off it. Corner ornaments are four
placed SVGs, never one stretched frame — the tile size is viewport-derived, and knotwork
stretched to a non-square tile stops being knotwork.

The tracer is a conic gradient masked to the ring, driven by an `@property` angle. A plain custom
property interpolates as a string and would jump rather than sweep. **UNVERIFIED on the kiosk
hardware:** this repaints one element continuously for as long as the crate is on screen, and
whether the host powering the display down also stops that work is a question for the laptop, not
for a doc. Measure it during kiosk setup alongside the touch and fling checks (§12).

Three themes ship: `natt` (the default; least visual world, most album art), `vikingtid` (carved
oak, iron and ember), and `romfart` (deep space). The third exists so the second is a system
rather than a special case — the older child will want his own.

`src/theme/themes.test.ts` asserts the contrast floors per theme: body text at AAA, the play
button's label on the accent at AA, and the selection ring against the background. The child
cannot read, so the ring is the only thing telling him which sleeve is live, and a theme author
picking pretty colours must not be able to take that away.

The *visual* system beyond this — type, spacing, the rest — is `DESIGN.md`, owned by the
`impeccable` skill. This section owns only the rules a theme may not break.

---

## 5. Curation

```
seed playlist ──▶ similar-artist lookup ──▶ annotate ──▶ REVIEW QUEUE ──▶ parent ──▶ crate
   (parent)        ListenBrainz Labs        advisory      (SQLite)        approves    (append)
                   Last.fm / Deezer          flags
```

**Sources.** ListenBrainz Labs `similar-artists` (no key, MBID-native), Last.fm `artist.getSimilar`,
Deezer `/artist/{id}/related`. MA also ships a `lastfm_recommendations` provider and a local Sonic
Analysis provider (CLAP embeddings) worth trying.
**Spotify is unavailable** — Related Artists and Recommendations were restricted to pre-existing
extended-quota apps on 2024-11-27. A key registered today is permanently blocked. Do not design
around it.

**Two things the worker learned the hard way, verified live 2026-09-19** (`src/curate/`):

*Candidates come from the Qobuz catalogue, not the library.* `music/search` with
`library_only: true` returns **zero albums** for the artists Labs suggests — the household's
library is the NAS via Jellyfin and these records are not in it. So the worker searches the
catalogue, which is what "Qobuz is the primary source and albums stream" below already
implies. **That search is fuzzy and matches on title as well as artist**: searching *In Flames*
returns Ruelle's *Up In Flames* and The Weeknd's *Dancing In The Flames*. Every result is
filtered on the artist name before it can reach the queue.

*Labs' similarity score is not comparable across artists.* Ranking one pooled list by raw score
produced a review queue of Queen, The Beatles, Madonna, Daft Punk and Coldplay — the crate's one
mainstream artist has orders of magnitude more listeners than its metal, so his neighbours
outscored everything and Amon Amarth, Finntroll and Dunderbeist contributed nothing. Nothing
errored; the worker looked like it worked. The queue is now built round-robin: **each crate
artist's best neighbour before anyone's second**, which is what makes the queue resemble the
crate.

**Annotations are advisory. Nothing is ever auto-rejected.**

| Flag | Source | Note |
|---|---|---|
| NSBM / National Socialism themes | Encyclopaedia Metallum `themes` (`Crawl-delay: 3`) | Substring match — `Fascism` mostly returns *anti*-fascist bands |
| Likely AI-generated | no MBID, no Discogs releases, absurd release cadence, label allowlist | >50% of Deezer's daily uploads were AI as of June 2026 |
| Explicit | Qobuz `parental_warning` → MA `metadata.explicit` | Displayed, carries no weight |

**Why the human gate is mandatory, not belt-and-braces:** Burzum's Metal Archives themes read
*"Mythology, Folklore, Odalism…"*. The single most notorious case in the genre sails straight
through any automated theme filter. Automation sorts the queue; it does not decide.

**Label blocklists:** only encode labels documented by SPLC/Bellingcat-grade sources. An
unsourced accusation is defamatory.

**Acquisition.** Qobuz is the primary source and albums stream. Permanent local copies come from
the parent's existing *arr stack; the admin app offers a hand-off rather than downloading anything
itself. Qobuz's ToS licenses streaming *"without authorization to download"*. Cover art target
1000 px is comfortable (`beets`: `minwidth: 1000`, `enforce_ratio: no` — *Master of Puppets* is
2500×2200).

### 5.1 The store

`src/store/` — SQLite via Node's built-in `node:sqlite`. No dependency: a kiosk expected to run
for a decade should not carry a native addon that needs rebuilding on every Node upgrade.

Thirteen tables (v7 added `profile_setting` and `block`). `album` is everything we know of; `candidate` is the review queue; `flag` holds
advisory annotations; `approved` is the crate. The gate is a function that refuses:
`approve()` throws on an album that was never suggested, so no code path can reach the child's
crate without a person having seen the album first.

`track` and `play` came later, with the wiring, and neither is append-only the way the crate is:

- **`track` is a cache, not a record.** The number line (§4.2) and `start_item` both need it, and
  the alternative — asking MA for an album's tracks when the child opens it — fails exactly where
  §10 says it must not. "MA unreachable" is supposed to mean a sleepy crate with covers from
  cache; an album that opens onto an empty track list is not that. A re-tag replaces the rows
  wholesale, because freezing the first answer would leave the number line disagreeing with what
  actually plays. Track numbers belong to the record; only **positions** belong to the child.
  A position, once given, still never changes — but as of §4.1 it is a fact the store keeps
  for release ordering, not a description of where the child sees the album on screen.

  **Who fills it, and what happens when it is empty.** For a long time the answer to the first
  question was "only `pb seed`". The curation worker wrote the album and the candidacy and
  stopped, so every album the parent approved at /admin reached the crate with no tracks —
  sixteen seeded albums that worked and eleven approved ones that showed the child an English
  sentence about Music Assistant. Three things now hold the rule, and all three are needed:

  - `src/curate/worker.ts` caches the list when it suggests the album, and `app.ts` asks again
    on ✓ — the two moments MA is already connected and a person is present.
  - `src/server/tracks.ts` sweeps for anything still missing, on the same half-hourly wake-up
    as the trickle and **before** it. An album MA cannot answer for stays on the list and is
    asked again: MA syncs, so "no tracks today" is not "no tracks".
  - `release()` refuses to give a **permanent** position to an album with no cached list, and
    `wireCrate` simply omits an already-released one from the alphabetical grid, the same as a
    withdrawn album — there is no fixed slot left to draw as empty under §4.1's alphabetical
    order. It heals itself either way: the cover appears the moment the sweep lands.

  The parent is told, at /admin and at boot. A ✓ that produces nothing and says nothing is the
  same silent failure in a different costume.
- **`play` is an append-only log, and it is the only source of the *recent* and *most-played*
  shelves.** There is no separate counter: what he played is what he played. A counter cannot
  answer "recent" and cannot be recomputed if the shelf rules change. `recordPlay()` refuses an
  album that is not in this profile's released crate, so the approval gate holds on the way out
  as well as on the way in — the shelves are a surface the child can reach, and nothing may
  arrive on one without having been approved.

**Two invariants are database triggers, not application code.** A rule that lives only in a
function is a rule the next code path walks around.

- A `position` may be filled once, from `NULL`, and never changes again.
- Rows in `approved` are never deleted.

**Position is assigned at release, not at approval.** Approving puts an album in the crate's
future; the trickle (§4.1) decides when it arrives. A dozen approvals on a Sunday still reach
the child one at a time.

**A withdrawn album leaves its slot empty forever.** The parent can take an album back, but the
crate must not flow up into the gap — that would move every position after it, which is
principle 2. One empty tile is cheap. Re-flowing costs the child everything he has memorised.

**`approved` is keyed by profile.** There is one profile today. There is a second child, seven
years older, and the schema exists now because adding it later would mean renumbering an
append-only structure, which the triggers correctly refuse. The child's UI never mentions it and
never asks who is using the device.

**Since schema v7 a profile carries its gate** (`docs/plans/2026-11-29-studio-and-sibling.md`
§5). The default profile, `PROFILE_ID`, is `approval`: everything above holds for it unchanged,
and a trigger (`approved_needs_review`) now also refuses an `approved` row for it that has no
approved candidacy. A second profile may be `open-with-review`. Its child pins records herself
(`pin()`), a second trigger refuses any record her explicit filter hides (`strict`, `marked` —
the default — or `off`; plan §5.9), and the parent reviews afterwards and can block. Her kiosk
is served a different page, Veggen (`her.html`, plan §5.10), chosen by the server from the
profile; the crate's page is unchanged. The block list (`block`) applies to both children
and filters on the way out, so it never moves a position. Gates are set only with `pb profile`.
A kiosk is bound to a profile by its launch URL (`/?profile=<id>`). Without one, it is the
default profile. Each profile has its own speaker, and two profiles cannot share one
(`assignments.ts`), because the speaker is how a listen is attributed: listens are followed on
every profile's speaker, stored under that profile, and scrobbled with that profile's own
ListenBrainz token (`listenRouter.ts`; `LISTENBRAINZ_TOKEN` for the default profile,
`LISTENBRAINZ_TOKEN__<ID>` for any other). Plan §5.8.

**Album identity.** `uri` is the Music Assistant handle and the thing we play, but a `library://`
uri is a row id in MA's own database. `artist`, `title` and `mbid` are stored alongside it so an
approved album can be re-resolved if that library is ever rebuilt. Losing an approved album
silently is worse than any duplicate.

**Seeding is the one automatic approval,** and the justification is narrow: the parent built the
seed playlist by hand, so the playlist *is* the act of approval. `src/store/seed.ts` reads the
playlist twice and refuses to write if the two reads disagree — a provider playlist can return a
partial answer while MA is still syncing, and a partial read would freeze a wrong order into an
append-only crate.

### 5.2 The maintenance verbs live in the image, and the worker runs itself

Curation and seeding were `scripts/curate.ts` and `scripts/db-seed.ts`, and **`scripts/` was
never copied into the image.** That was not a packaging oversight with a packaging-sized cost.
The moment the container became the deployment, the real crate was the volume on the Docker
host — and the only reachable copy of both commands ran on a laptop against
`./data/platebunken.sqlite`, a stale file that is no longer the product. The review queue on
the live deployment could not be refilled at all. It drains as the parent approves, so the
symptom would have arrived weeks later as "there is nothing left to review", with nothing
pointing at the cause.

Three decisions came out of that, and the order matters.

**The verbs are modules, and the CLI is an adapter.** `src/cli.ts` ships in the image as `pb`,
parses argv and prints; every rule lives behind a module interface. `curate()` was already
that shape and needed only the second adapter. `seed` was not: `scripts/db-seed.ts` held the
read-twice guard — the thing protecting the one irreversible write in this product — in a
place nothing could call and nothing could test. It is now `seedCrate(db, source, opts)`, and
the guard has tests, which it never had in two years of being the most dangerous code here.

**`seedCrate` takes a port, not a `MassClient`.** Two methods wide, because the rule that
matters is a rule about what a source *answers*, and a fake that answers three tracks and then
seventeen is one object where catching a real server mid-sync is not arrangeable at all. It
also keeps `src/store` free of a runtime dependency on `src/ma`.

**Everything reads `DATABASE_PATH`,** which inside the container already points at the volume.
Correct by construction rather than by remembering, which is the whole reason for moving them
rather than documenting them.

**And the worker is scheduled in-process** (`src/server/curation.ts`), daily after 03:00 local,
sharing the trickle's existing half-hourly wake-up. Shipping a command makes refilling
*possible*; it does not make it *happen*, and a maintenance step that depends on someone
remembering has exactly the failure mode described above. The run is claimed in the store
*before* it starts, which is the overlap guard: a run takes minutes of paced outbound requests
and the check fires every half hour.

**This does not widen the gate.** A scheduled curation writes to `candidate` as undecided,
exactly as a hand-run one does, and `approve()` refuses anything that skipped the queue. The
automatic half of this pipeline is the *suggesting*; the deciding has a person in it and always
will. `release()` is the precedent for the shape — the daily trickle and the parent's "Slipp én
nå" button are two adapters over one verb, and `runCuration` / `pb curate` are now the same.

**`release` deliberately has no `pb` verb.** It already has those two adapters and nothing
varies across a third. Every command in `pb --help` is something an operator has to learn, and
one that duplicates a button the parent already has on their phone does not earn it.

`npm test` covers the invariants above. They are the part of this system where a regression is
invisible until it has already cost the child his map of his own music.

---

## 6. Parent surfaces

- **Admin web app** (phone): the review queue — cover, artist, preview, annotations, ✓ / ✗.
  Ten seconds a day.
- **Home Assistant via MQTT discovery**: volume ceiling, allowed rooms, enable/disable, now
  playing, listening statistics, health. Presets are HA scenes — the app owns no schedule.
- **HA is the control surface, never a dependency in the playback path.** Music must not fail
  because HA is restarting.
- Notifications: Qobuz auth expired, MA token nearing its 365 days, speaker unreachable, long
  listening session.

---

## 7. Audio out

> **Correction (2026-11-29):** the speaker on the kiosk is a first-generation **Marshall Stanmore**
> (RCA / 3.5 mm / Bluetooth, no USB input), not the Klipsch R-14PM this section was written
> for. The time-of-day ceiling (§7.3) is dropped by parent decision, and instruments get a limiter
> instead. The studio plan moves squeezelite onto PipeWire behind a switch. See
> `plans/2026-11-29-studio-and-sibling.md`.

Two independent paths with different failure modes. Built one at a time; Klipsch likely primary.

**A — Klipsch R-14PM**, wired to the laptop over **USB** (class-compliant, no driver, better than
the laptop's own headphone DAC). No Sonos dependency and no LAN-API risk.
**B — Sonos Play:1** over the network. Survives the laptop dying.

### 7.1 The knob is not a child control

The R-14PM's `VOLUME/SOURCE` control is on the **rear panel**, on the same face as the mains inlet
and speaker terminals — there is no front-baffle control at all. It is also **push-to-cycle-source**,
so a child turning it eventually changes the input and gets silence.

So it is not a play control; it is the **calibrated hardware ceiling**, set once with an SPL meter
and then left alone. Klipsch publishes a maximum of **103 dB @ 1 m**, which is why this matters.

The child-reachable physical control is the **IR remote**. The manual publishes the full IR hex
code table (e.g. `USB Source Select` = `0x02FD 48B7`), so an HA IR blaster can force the input back
and wind the volume down — a recovery path, and an automation hook. The front LED encodes source
(**white = USB**), which is a rule a four-year-old can learn.

### 7.2 The laptop as a Music Assistant player

**As of the Ansible work this is not yet true.** Music Assistant knows no player on the laptop:
the providers in play are `sonos`, `chromecast`, `airplay`, `sendspin` and the universal
players, and `PLAYER_ID_PRIMARY` is a Sonos Play:1. Two separate things must both hold before
the laptop has an output at all — **squeezelite running** (`ansible/roles/audio`) and **the
slimproto provider enabled in Music Assistant**, which is a toggle on the HA host that Ansible
cannot reach. The parent's settings screen says so rather than showing a list with a missing
row.

squeezelite is the chosen mechanism over snapcast (a server/client pair for one speaker in one
room) and over MA's `sendspin` browser player (which would put playback back inside the page
that §3 deliberately moved it out of, and die with Chromium). It also takes the ALSA device as
an argument, which is what makes "phono out" a setting rather than a rewiring: the built-in
analog jack and the USB Klipsch are two device names, and `--tags audio-list` prints both.

>  **Verified on the running server.** Both `sendspin` and `local_audio` are present and
> **enabled** as player providers on 2.9.9 — along with `sonos`, `airplay`, `chromecast`,
> `dlna`, `snapcast`, `universal_group`, `sync_group` and `universal_player`. So the
> recommendation below is available today.
>
> (An earlier note here claimed the opposite, reasoning from their absence in
> `/api-docs/commands.json`. That was invalid: providers are not commands. List them with
> `config/providers`, not the command reference.)

MA's old `builtin_player` is gone; the browser web player is now a **Sendspin** client over a
WebRTC DataChannel. It is fully targetable with volume 0–100 and gets lossless FLAC on a LAN
desktop browser — but **whether it survives a page reload is unverified**, and the provider has
explicit disconnect handling. That is a real risk for a kiosk that reloads on crash.

**Use the Local Audio App (`sendspin-cli`) in Docker**, not the browser tab. It self-discovers over
mDNS, outputs straight to ALSA, persists volume in `/data/state`, reopens a vanished ALSA device
mid-stream, and exposes `SENDSPIN_HOOK_START` for re-asserting the mixer on every stream. Decisively:
it lets the **kiosk browser user have no `/dev/snd` access at all**. Fallback: Squeezelite (the only
`stable`-stage option, declares `GAPLESS_PLAYBACK`).

Do **not** use `local_audio` (retired, tombstoned) or `snapcast` (marked `unmaintained`).

### 7.3 The volume ceiling, in three layers

1. **ALSA `softvol` with a `max_dB` ceiling** on the laptop, below anything the child can reach.
   Gotcha: softvol itself needs control-device write access, so the player and the browser must run
   as **different users** — which is also what keeps `/dev/snd` away from the kiosk.
2. **A systemd timer re-asserts the mixer**, plus `SENDSPIN_HOOK_START` on every stream.
3. **MA's per-player `max_volume`**, which is a **rescale, not a clamp** — logical 0→min, 100→max —
   so the child sees a full-range control whose top is safe. `_enforce_volume_limits` additionally
   corrects changes made externally.

Recommendation: **do not run PipeWire at all** on a single-purpose old laptop. Also set
`usbcore.autosuspend=-1`.

### 7.4 Calibration

**Enable MA volume normalisation first** (default −14 LUFS) or the calibration measures nothing
repeatable. Then set the rear knob with an SPL meter at the pillow.

There is **no published standard for loudspeakers in a child's bedroom.** EN 50332 and ITU-T H.870
genuinely do not transfer — they are defined into an ear-simulator coupler that does not exist here.
The working target is **75 dBA at the pillow**, derived from NIOSH 85 dBA/8 h with a 3 dB exchange
rate. That number is derived, not quoted, and should be treated as such.

### 7.5 Open, needs an empirical test

The R-14PM's auto-on, auto-standby and input/volume memory behaviour across a power cycle is
undocumented — and an appliance that wakes on the wrong input gives the child silence. Likewise the
Sendspin web player's reload survival. `research/05` §6.5 lists six such items; each is a short test.

---

## 8. Kiosk

Debian → **XFCE** (X11) → autologin → Chromium `--kiosk --app=`, configured by `ansible/`.

**This reverses greetd + cage on Wayland**, which is what this section said until the machine
was actually built. The parent built it on XFCE, and the machine wins over the plan. The
reversal pays for itself: §4.3 puts display blanking on the host via `xset s blank` + `xset
dpms`, and **`xset` is X11-only** — under cage there would have been no `xset` to run, and the
blanking argument that section rests on had no implementation. It also settles the Wayland vs
X11 question §12 left open for the touch-quality test: it is X11.

What is kept from the cage plan: Chromium restarting always with **no start rate limit**, the
`exited_cleanly` patch, no incognito, and the udev input lock. XFCE costs a desktop session
this product does not use; it buys a surface to debug the machine from, which matters while it
is still being built. Revisit only if that session proves to cost something measurable.

- **Input: the laptop's own keyboard and trackpad, both live.** This was an open question
  (a udev rule disabling both, and a USB numeric keypad as the only input), and the machine
  settled it the other way: the child uses the built-in keyboard and the trackpad. The keypad
  is still a good idea if the keyboard proves a problem, but nothing here depends on it. With
  ~80 keys live the lock is layered instead of one udev rule:
  - every XFCE and xfwm shortcut cleared (Alt+Tab, Alt+F4, Super, Ctrl+Alt+Del, workspaces);
  - `DontVTSwitch` + `DontZap` in `xorg.conf.d`, so Ctrl+Alt+F1…F12 and Ctrl+Alt+Backspace do
    nothing (`kiosk_lock_vt`);
  - the page itself swallows F12, Ctrl+Shift+I/J/C/K, Ctrl+U and the right-click menu.
    Chromium hands those keys to the page before acting on them. This matters while the
    DevTools port is on (below), when the policy has to allow DevTools.
- `HandleLidSwitch=ignore` (all three variants), sleep targets masked.
- **Chromium restarts always, with no rate limit:** the launcher (`kiosk.sh.j2`) is a plain
  `while true` loop. systemd's start limit would give up after ~5 rapid restarts.
- Patch `exited_cleanly`/`exit_type` in Chromium's Preferences **before every start**, not
  only at login; the flags for this were removed from source.
- `--disable-features=OverscrollHistoryNavigation,TouchpadOverscrollHistoryNavigation`.
  Policies: `DeveloperToolsAvailability: 2`, `URLBlocklist: ["*"]` + `URLAllowlist`. While
  `kiosk_remote_debugging_port` is on (the freeze investigation) the policy is 1 instead,
  because at 2 the port answers "Target is not inspectable".
  **A kiosk with a keyboard a child can reach sets `kiosk_keyboard: true`** (kiosk 2): the
  policy stays at 2 and Chromium is started without the port. Chromium has no setting that
  keeps the port and refuses F12 (`DeveloperToolsAvailability` governs both; the role's
  defaults quote the policy text), and the page's own swallowing of the keys does not reach
  another site the kiosk is allowed to open. That kiosk's freeze watch still runs, without the
  page probe: no self-healing of a frozen page there, and the way home restarts Chromium.
- **A frozen page heals itself.** `platebunken-freeze-watch.py` (root cron, every minute)
  probes the page over the loopback DevTools port. After three unanswered minutes in a row it
  saves evidence (per-thread kernel state, gdb backtraces, the journal) under
  `/var/log/platebunken-freeze/` and restarts Chromium. It does not reboot the machine, and
  squeezelite keeps playing throughout.
- **Security updates install themselves** at 03:30 (unattended-upgrades, stock origins, no
  automatic reboot). Debian ships Chromium through the security archive; the freeze watch
  moves a running Chromium onto a new binary between 03:00 and 05:00.
- **The kiosk reports itself.** Every 15 minutes a timer POSTs battery (charge, health, charge
  limit), patch status (last upgrade, updates waiting, kernel waiting for a reboot, Chromium
  version) and freeze recoveries to `/api/device/report` (`src/server/machine.ts`, kept in
  memory). The parent sees it on the Device tab and at the top of `/admin` → Statistikk. Red
  marks what needs them, including a laptop that has stopped reporting.
- **The battery rests at 55–60 %** (`roles/base`): the laptop never leaves the charger.
- **Never incognito** — it wipes the cover cache every reboot.
- Parent's way in: **SSH over the LAN** (Tailscale not yet set up). There is no key combo.
- **No screensaver and no locker** — purged, not disabled, so a desktop update cannot bring one
  back. XFCE's own power manager is told not to blank either: two things owning blanking means
  neither is predictable, and §4.3 gives the job to `xset`.

**Configuration is Ansible** (`ansible/`), run from the dev Mac. Four roles — base, network,
audio, kiosk. `inventory.yml` and `group_vars/kiosk.yml` hold the hostname, address, SSID and
PSK and are gitignored; the repo carries only the `.example` templates.

**The address is a DHCP reservation on the router, not a static address on the host.** The
router stays the single source of truth for the subnet, and a mistyped gateway cannot lock
anyone out of a headless machine in a bedroom. The one thing that makes that work lives in
`roles/network`: **`cloned-mac-address=permanent`**. NetworkManager randomises the WiFi MAC per
connection by default, and a reservation keyed to a MAC then never matches — the machine takes
a lease under a new identity each time and silently gets a different address. It presents as a
broken reservation and cannot be fixed from the router. The parent's settings screen shows the
reserved address next to the one the machine actually has, because a mismatch is otherwise
invisible.

**UniFi:** the kiosk gets **zero WAN access**. Allow LAN to the MA host and the speakers, deny
internet outright. Stronger than allowlisting cloud domains, and it is why the cloud Sonos API was
never an option.

---

## 9. Frontend

**Vanilla TypeScript + Vite.** Six components and four verbs; a framework is overhead carried for
a decade. Design passes via the Impeccable skills.

- **No virtualization library.** `content-visibility: auto` + `contain-intrinsic-size` (~7× initial
  render win) suffices below a couple of thousand covers.
- **Artwork lives at `metadata.images[]`, not a top-level field**, and each entry carries a
  `proxy_id`. Use `/imageproxy/<proxy_id>` and nothing else: the raw `path` is the source
  provider's own URL, can embed that provider's API key, and is flagged
  `remotely_accessible: false` — the kiosk may not even be able to reach it.
- **`explicit` lives at `metadata.explicit`**, and is frequently absent. Absent means
  unknown, never clean.
- **Request the smallest imageproxy size that covers the tile.** MA resizes to a fixed allowlist
  only — `{0, 80, 160, 256, 512, 1024}` — and rejects anything else, so "exactly the tile size" is
  not available. Never CSS-downscale a full cover: at ~4 bytes per decoded pixel that is where an
  old laptop dies.
- WebP or JPEG. **Not AVIF, not JPEG XL.**
- `loading="lazy" decoding="async"`; `Image.decode()` to pre-warm the next row.
- Workbox service worker, cache-first for art, `navigator.storage.persist()`. **Needs a secure
  origin, and the server is on another host over plain http, so by default there is neither.**
  §3.1 has the two ways out and which one to take now. Do not leave this to be discovered by a
  cold boot with black tiles in it.
- Single-target kiosk, so Chromium-only CSS is fair game: `scroll-snap`, `animation-timeline: view()`.

---

## 10. Failure behaviour

| Failure | Child sees | Parent gets |
|---|---|---|
| Speaker grouped away in the Sonos app | nothing — ungroup, then play | — |
| Speaker taken by another source | nothing — `play_media` resets the session | — |
| MA unreachable | crate and shelves render normally; a press makes no sound | HA notification |
| Store unreachable mid-session | last known crate for ~30 s, then the sleepy state | HA notification |
| Store unreachable at boot | black screen until it answers — the launcher waits (§3.1) | journal on the kiosk |
| Crate empty (nothing approved yet) | the sleepy state, same as unreachable | the server says so at boot |
| Qobuz down / auth expired | local albums still play | HA notification |
| Chromium crash | ~2 s black, then the crate | HA notification if repeated |
| Laptop dies | Sonos path keeps playing | HA notification |

Speaker recovery: hold a persistent `/ws` connection, never poll, maintain player state from
`PLAYER_UPDATED`. Before playing, if `synced_to` is set call `players/cmd/ungroup` first. Treat
`PlayerCommandFailed` as "retry once after ungrouping". An abandoned Sonos-app session self-heals
after 60 s.

---

## 11. Risks

| Risk | Severity | Mitigation |
|---|---|---|
| **Sonos gates the LAN API.** Its Platform ToS §2(b) licenses LAN APIs *"solely for internal evaluation and testing"*; July 2025 firmware added a Connection Security → Authentication toggle. The Play:1 has **no AirPlay 2**, so that path has no middle rung. | High impact, unknown probability. 2026 has been quiet. | The Klipsch path is the real hedge. Never hardcode the target player. |
| Qobuz credentials throttled or broken (undocumented API, shared credentials, 2 req/s) | Medium | Register own `app_id`/`app_secret` if still possible; NAS files are the floor |
| MA token expires at 365 days | Certain | Diarise; alert at 30 days |
| MA in the audio path — laptop or server sleeps | Medium | Disable suspend; mains power |
| Volume ceiling mis-calibrated | **Safety** | SPL meter at the pillow; cap in software, not on the knob |
| Scope creep into a screen device | High, insidious | Four verbs. Silence at album end. Screen off at night. |

---

## 12. Build order

Development happens on macOS; the Linux laptop is a deployment target, not a dev machine.

1. MA client — connect, list albums, play one to `KID_ROOM`. Prove the whole path end to end.
2. The crate: cover grid, page flip, tap to play. **Done** — wiring it to the store (4) is
   what remains. **The crate is the wall**: three variants were prototyped and the parent chose
   A, so B (the stack) and C (the shelf) are deleted rather than kept as options. A prototype
   that still carries the alternatives after the decision is one nobody trusts the decision of.
3. Now playing: cover, transport, volume blocks, dim. **Done.**
4. SQLite + approved-set model; the crate reads from it. **Done.** `src/store/` holds the gate
   (§5.1) and `src/server/` serves it; the page reads `/api/crate` and nothing else. The mock
   album set is **deleted**, not disabled — its old error path put twenty unapproved albums in
   front of the child on any fetch failure, and a fallback that exists is a fallback that fires.
5. Album view: the number-line track list. **Done** — §4.2, reached with ↑↓ from now playing.
6. Admin app + review queue.
7. Curation worker: seed → suggestions → annotations → queue.
8. MQTT discovery to HA.
9. Kiosk image, lockdown, UniFi rules. **Mostly done** — `ansible/` builds the laptop end to end
   and has been applied for real; the UniFi rules and the second door (Tailscale, §8) are not.
10. Klipsch path, volume ceiling, SPL calibration.

Ship 1–3 and put it in his room. Everything after that is improvement; those three are the product.

**The server exists.** `src/server/` serves the built page and the API from one process, holds
the store and owns the only MA credential; `npm run dev` runs it beside Vite, which proxies to
it, so there is one implementation of the API rather than a dev-only stand-in that could never
ship. Items 6, 7 and 8 land inside that same process.

**Wayland vs X11 is settled: X11.** It was left open here pending a touch-and-fling test on the
actual laptop; §8 was rewritten the other way round instead, because XFCE on X11 is what was
built and because §4.3's blanking plan is `xset`, which under cage had no implementation at all.
Verify touch and fling quality in Chromium on the laptop anyway — it is still the
least-documented part of the stack — but it no longer decides anything.

---

## 13. Research

| Doc | Subject |
|---|---|
| `research/01-backend-sources-sonos.md` | Music Assistant internals, Sonos control, Qobuz |
| `research/02-prior-art-kiosk-ui.md` | Kids' players, cover-art UIs, Linux kiosk, child UX |
| `research/03-discovery-and-filtering.md` | Similar-artist APIs, AI-slop and NSBM filtering, acquisition |
| `research/04-pedagogy.md` | Numerals, literacy, and what not to teach |
| `research/05-klipsch-local-audio.md` | Klipsch R-14PM, local audio path, volume ceiling |

All claims are cited to primary sources; items that could not be verified are marked UNVERIFIED.
