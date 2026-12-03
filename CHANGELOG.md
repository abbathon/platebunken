# Changelog

Notable changes to Platebunken. Versions match the git tags, which build the image.
Earlier versions (up to 0.8.0) are described in their commit messages and tags.

## [Unreleased]

### Added
- The studio plays real sounds: CC0 drums, animal and toy sounds, a marimba on bank 3 and an
  upright piano on the keyboard (`src/ui/public/studio/samples/`, fetched by
  `scripts/studio-samples.ts`, credits beside them). The synthesised banks play until the samples
  are loaded, and stay if a bank fails to load.
- Ready for the JP-1 (`docs/research/12-jp1-midi.md`): its maker's name (KUWEE) is recognised,
  and a hit echoed on a second USB port is played once. The pad map is unchanged; it matches the
  sister JP-MINI's measured map. A checklist for the day it arrives is in the research note.
- The studio makes music (plan §9), with four keys under the cover and a grid key under the
  banks:
  - **Chop** (scissors): the last 8 seconds of the record playing on this kiosk are cut into
    sixteen pad sounds where the beats hit and put on bank 2; the record's tempo is read from
    them. The audio comes from the visualiser feed, which (with the studio on) keeps the last
    12 s in memory (`kiosk_tape_seconds`). Nothing is downloaded from the streaming service.
  - **Loop**: one bar of sixteen steps at the record's tempo (100 bpm with no record). Every pad
    he hits lands on its nearest step and plays each time round. Off clears it, and a loop left
    alone for three minutes stops itself.
  - **Grid**: the sixteen on-screen pads become the loop's steps for the sound he last hit; a tap
    sets or clears a step, and the step sounding now is ringed.
  - **Record** (red dot) and **his tracks** (discs): what he plays is saved as his own track (up
    to 3 minutes, his newest 30 kept) and plays back from a shelf of discs. A track holds what he
    played, not audio, so the record he played along to is never in it.
  - His chop and tracks are kept per profile on the server (schema v8, tables `studio_chop` and
    `studio_track`), and /admin → Oppsett shows them with a button to clear them.
  - The clock is Tone.js (MIT), the page's first runtime dependency. It loads only when the studio
    is on (its own chunk), so the record player without the studio is unchanged.
- The studio's hardware, in /admin → Oppsett → Studio ("Utstyret i studioet"):
  - **Microphone** (`studioMic`): chosen from the inputs the kiosk lists. Left on automatic, the
    studio takes the plugged-in microphone and never the laptop's own. Microphone games show only
    while that microphone is there.
  - **Knobs** (`studioKnobs`): each of the eight knobs has its own encoding: absolute (the
    default), or relative as two's complement, binary offset or sign bit. It is set, never guessed.
  - **MIDI monitor**: the last raw MIDI messages from the kiosk with the cable each came from, the
    cables and microphones it sees, and the audio latency the browser reports. For the checklist in
    `docs/research/12-jp1-midi.md`, without a terminal. The kiosk sends raw messages only while the
    monitor is open, and nothing is stored.
- The JP-1's six keys arrive as a `button` event (short and long press). Nothing uses them yet.
- Kiosk (Ansible): `kiosk_audio_buffer_size` passes Chromium `--audio-buffer-size`. Off by
  default; 256 is to be tried only after measuring.

### Changed
- The MIDI helper reads **every USB MIDI cable** of a device (they are subdevices of one raw MIDI
  node), and names each cable `card-device-subdevice`. The page drops a hit echoed on a sibling
  cable of the same card. With `kiosk_studio` on under `audio_stack: pipewire`, the audio role
  turns off WirePlumber's ALSA MIDI monitor, which could otherwise hold the pads' input.
- The helper accepts only the kiosk's own Origin (it also took `null`), and a page that has stopped
  reading never loses a note-off: stale note-ons are dropped, note-offs are kept and sent first.
- While a game listens through the microphone the record is paused, because the browser's echo
  cancellation does not hear the record. The microphone is asked for by id.
- The page asks for a missing MIDI helper every 5 s at most (it was 30 s).

### Fixed (in the unreleased studio)
- Gjøk left the microphone open, and kept singing over the next game, when it was stopped before
  the microphone had opened.
- Two quick taps on his tracks left a timer running that stopped every track played afterwards.
- Each studio on/off left a Tone.js context ticking.
- "Plata venter" did the opposite of its name: the record paused while he played and carried on
  when he stopped. Now it plays while he plays and waits when he stops (2.5 s after his last hit),
  from the start of the game until his first hit, and carries on by itself when the game ends or
  the page goes away.

## [0.9.14] — 2026-12-02

### Fixed
- His wall played nothing new after Music Assistant 2.10: every tap names the track to start
  from, and MA 2.10 matches that track only by its exact id, which now carries the provider
  instance. The tap was refused, the old queue stayed, and play resumed whatever was there
  (an audiobook). The track is now sent by its bare id, and if MA still refuses it the album
  plays from the top and jumps to the track.

## [0.9.13] — 2026-12-01

### Added
- /admin → her kiosk → Oppsett → Hyllene hennes has a Lydbøker tab: search Music Assistant's
  audiobooks and put them on her shelf, as for radio and podcasts. Needs MA's Audiobookshelf
  provider (docs/AUDIOBOOKS.md).

## [0.9.12] — 2026-12-01

### Added
- The alarm clock in Home Assistant, over MQTT discovery: one device per kiosk profile with the
  alarm on/off, its time, days and ring length, Slumre and Stopp buttons, its state, the next
  ring as a timestamp, and an event (ringing / snoozed / stopped) for automations such as room
  lights. Changes from HA go through the same checks as /admin. Off unless `MQTT_HOST` is set;
  the alarm rings whether or not HA or the broker is up.

## [0.9.11] — 2026-11-30

### Added
- An alarm clock on her wall (plan §6). You set the time, on/off, days and how long it may ring
  (1–30 min, 3 by default) in /admin → her kiosk → Oppsett; it is off until you turn it on. She
  chooses in the clock sheet (K) whether sound, light or both wake her, and which station or
  record (or just a spoken "God morgen!"). Light first: ten minutes early the kiosk screen wakes
  and the wall rises from dusk to day. At the time her station fades up from almost nothing to
  her level, never above the ceiling, under a morning scene where Space snoozes 9 minutes and
  Enter stops. Something already playing only gets a "God morgen!" over it. A ring missed while
  the server was down is skipped, never played late.
- A `wake` kiosk command (the freeze watch turns the display on), used by the alarm.

## [0.9.10] — 2026-11-30

### Fixed
- The shelf search in /admin → Oppsett finds stations and podcasts in your own Music Assistant
  library, including ones added there by URL (e.g. NRK Super), listed first. Music Assistant's own
  search never returns those, so until now they could only be shelved from the command line.

## [0.9.9] — 2026-11-30

### Changed
- /admin has a real login: it opens with the notes PIN (NOTE_PIN), checked by the server, which
  then remembers the phone for 90 days with an HttpOnly cookie. Nothing in the dashboard asks for
  a PIN again: notes, the voice test and kiosk commands just work. The 4-digit gate code no
  longer opens /admin (it stays the kiosk's own settings gate).

### Security
- Every /api/review route and /api/profiles now requires that login (or NOTE_PIN in
  `x-platebunken-pin`, for scripts). Until now the whole review queue, the now-playing controls and
  the digest answered anything on the LAN. A phone polling with an expired login gets 401 without
  counting toward the PIN lockout.

## [0.9.8] — 2026-11-30

### Added
- `GET /metrics` in Prometheus text for the infra repo's monitoring: `platebunken_up`,
  `platebunken_build_info{version}`, `platebunken_review_queue` and `platebunken_review_flagged`.
  Counts only. The alerts themselves (a daily nudge when flagged records wait) live in the infra
  repo's Alertmanager; kiosk health was already covered there.

## [0.9.7] — 2026-11-30

### Security
- Queuing a kiosk command (reload, restart Chromium, reboot) now takes NOTE_PIN, the same PIN
  and lockout as notes. In 0.9.6 anything on the LAN could queue one. Taking a queued command
  back (Angre) needs no PIN. Raised by the infra session before the kiosks were updated.

## [0.9.6] — 2026-11-30

### Added
- Her listening shelves in /admin → Uke ("Hyllene hennes"): search Music Assistant for a radio
  station or a podcast, add it, take it off again (with Angre). Until now only
  `pb profile <id> --shelf` inside the container could. Open-with-review profiles only.
- The next record out ("Kommer i morgen tidlig"): its cover, the place it will take, and when.
- Bunken "Som skjermen hans": his crate as a cover grid in position order; a taken-out place is a
  dashed tile that keeps its number.
- "Godkjenn alle forespurte" on the Forespurt filter, with one Angre for the lot.
- A status pill for both kiosks in the header. Each kiosk now names itself in its report, and the
  server keeps one report per kiosk (they used to overwrite each other).
- The gate takes the keyboard (digits, Backspace) and has a ⌫ key.
- "Spiller nå" at the top of each kiosk's first tab (Kø for his, I dag for hers): what plays on
  that kiosk's speaker, Pause/Fortsett, and the volume in the kiosk's 7 steps under the same
  ceiling. Polled only while the tab is on screen.
- Reload the page, restart Chromium or reboot a kiosk from the kiosk panel (reboot takes a second
  tap; Angre while it waits). The laptop's freeze watch pulls the command within a minute; one
  not picked up in ten minutes expires.
- Oppsett for both kiosks: speaker, theme and (his kiosk) the studio, from the phone, through the
  same /api/settings the kiosk's own settings screen writes. The ceiling and the start volume are
  shown, never offered. A theme or studio change offers "Last siden på nytt nå". Her wall now
  takes the theme set here as its default; her own pick (T) still wins.

### Changed
- /admin is about one kiosk at a time. A switcher at the top ("kiosk-1 · Bunken hans",
  "kiosk-2 · Navnets vegg", remembered on the phone) picks it, and the tabs follow: his kiosk has
  Kø, Søk, Bunken and Tall; hers has I dag (today's note large, with read-aloud and heard status;
  the school plan in one line), Uka (the 7-day digest), Bunken (the records she pinned, as a
  grid or a list, with Ta ut / Sett tilbake), Tall (her own listening numbers) and Oppsett (voice,
  shelves). Each kiosk remembers its own tab; the wording follows the child (han/hun). One kiosk
  only: no switcher, the page is as before.
- Every decision can be undone: Angre on ✓ (taken back while it waits), "Ikke slipp" on a waiting
  record, a second tap naming the places before "Slipp alle", "Blokker…" asks plata or artisten
  and offers Angre, "Ta ned meldingen" offers Angre.
- Errors are in Norwegian with a next step; the raw text is a small detail line.
- Faint text passes WCAG AA; arrow keys move between tabs; each tab sets the page title;
  "Statistikk" is "Tall".

## [0.9.5] — 2026-11-30

### Changed
- The voice list in /admin → Uke is grouped by language. Piper's server offers some 160 voices in
  45 languages; Norwegian, Swedish, Danish and English are shown, the rest behind "Vis alle
  språk". A chosen voice in another language opens the full list, so it is never hidden.

## [0.9.4] — 2026-11-30

### Added
- /admin → Uke can choose the voice her notes are read in, per profile. The list is the Piper
  voices Home Assistant has installed, read over HA's websocket (`tts/engine/voices`; the REST API
  cannot list them) and kept 10 minutes. HA lists no speakers inside a voice, so a multi-speaker
  voice such as nvcc takes a speaker number, found by ear with "Prøv": a sample read on her
  speaker at 2/7, behind `NOTE_PIN` like a note. "Bruk" saves the choice. "Standard" is
  `HA_TTS_VOICE`/`HA_TTS_SPEAKER` as before. No new `.env` keys.

### Changed
- The kiosk role restarts the launch loop when `kiosk.sh` changes, instead of leaving the old
  script running until the next login. Older loops are stopped first, including ones from before
  the pidfile existed.

## [0.9.3] — 2026-11-30

### Security
- Writing the note on her wall takes `NOTE_PIN`, a real secret (6–12 digits, from Bitwarden, never
  sent to a browser). A note is read aloud on her speaker, and in 0.9.2 the note route took no PIN.
  `GATE_PIN` could not do this job: /admin's page and `/api/settings` hand it to anyone. The PIN is
  typed once on the parent's phone and kept there; five wrong tries lock note writing for 15
  minutes; unset, notes cannot be written. The boot log says which.

## [0.9.2] — 2026-11-30

Her wall learns the weather, her favourite songs, what she played, the words to the song, and
reads the parent's note aloud. See `docs/plans/2026-11-29-studio-and-sibling.md` §7b. His crate is
unchanged.

### Added
- The weather in "Hva skjer i dag?", from Home Assistant's met.no entity: a picture, the degrees
  now, the day's span, what is coming ("Snø senere i dag, 3 mm") and wind from 4 m/s. The top-bar
  chip says the weather when there is no school line. One HA answer per ten minutes for every
  wall; the last good one stands for up to three hours when HA is away.
- A heart on the playing song (the now sheet, or J anywhere) for a record on her wall, and
  "Mine sanger" on her wall, each playing exactly that song. Uses the existing per-profile manual
  favourite.
- "Hva spilte jeg?" (H): what she heard, by day, from the listen log. Her profile only; twenty
  seconds or more; the same song twice in a row is one line; nothing the parent has blocked since.
- The words to the song in the now-playing view (Sangtekst, or T in the now sheet), from Music
  Assistant's LRCLIB provider. Synced lines light up and stay centred; plain lyrics read as verses.
  Every answer is kept half an hour (LRCLIB allows one request in thirty seconds). Never logged or
  stored by us.
- The parent's note, read aloud: written in /admin → Uke (one a day, optional "Fra", gone at
  midnight), shown in the chip and at the top of "Hva skjer i dag?". It reads itself once at the
  first wake after it came (07–19, never in a game) and again on "Les opp": HA's Piper makes the
  audio, the server checks it is there, and Music Assistant plays it as an announcement on her
  player with its chime, at her volume but never below step 2 of 7. /admin shows whether she has
  heard it, and "ikke lest opp" when the voice failed.

### Changed
- The kiosk loop never launches into a Chromium that is already running (a leftover from a
  restarted session opened ~350 windows on kiosk-2 on 2026-11-30). The freeze watch reports
  `platebunken_kiosk_pages` and restarts Chromium after two runs with more than 20 pages.
  Applied to both kiosks by Ansible; takes full effect at each kiosk's next session start.

## [0.9.1] — 2026-11-30

Her wall grows up: it moves, takes her own and the season's colours, keeps time, knows her school
day from the ukeplan, and has games from the curriculum she is taught. See
`docs/plans/2026-11-29-studio-and-sibling.md` §5.10, §6–§8. His crate is unchanged (its bundle is
byte-identical).

### Added
- Veggen moves: the theme's light drifts over the wall, the sun crosses the room in four minutes
  and every hung sleeve's shadow turns with it. After a quiet minute the wall drifts slowly, or,
  with something playing, gives way to a listening scene: the record hung on silk drawn from the
  music (the kiosk's own visualiser feed), with a ring leaving it on each beat. Any key brings
  the wall back; under reduced motion none of it runs.
- Veggen themes: Puss, Leire, Salvie, Rosé, Papir and Indigo, each with its own dusk. She picks
  one herself (T, or Tema in the top bar; arrows preview, Enter keeps, Esc undoes); a parent's
  default rides in the kiosk URL as `?tema=`. `?hvile=drift|lytt` holds the rest states for review.
- Veggen's own clock: an analog face and the 24-hour time with seconds, with the day and date
  in Norwegian ("Mandag 30. november").
- Her wall is titled with her name ("Karis vegg", Norwegian genitive). `/api/profile` now carries
  the label for an open-with-review profile only; his answer is unchanged.
- A record's own page: press its title (or I) for the cover, year, the whole track list (any track
  plays from there) and Spill. Stations, podcasts and books get theirs too, with how far she got.
- What is playing now: press the bar (or N) for the large cover, a progress bar with time gone and
  time left, previous / pause / next, the volume and the album's tracks with the current one marked.
- The seasons: Jul, Vinter, Vår, Sommer and Høst in the theme picker, the current one marked
  "nå" and offered once as it turns. Jul and Vinter snow, Høst drops leaves, Vår petals.
- Clock faces, chosen in the theme picker: Klassisk, Alle tall, Læreklokke (minutes round the
  rim, a short blue hour hand and a long red minute hand), Romertall and Enkel; `?klokke=` is the
  parent's default. Pressing the clock (or K) opens it large, with the time in words the way it
  is taught ("Klokka er ti på halv åtte").
- Kor Arti' on her wall: a "Syng med" door to the school's song site (Feide sign-in), shown when
  the kiosk URL carries `?korarti=1`. The record on the speaker pauses before she leaves.
- The school's ukeplan, read from its PDF: every lesson and break with its times, when school
  ends, homework by the day it is due (the optional part apart), the week's topics and goals,
  and the messages, with dated ones ("Turdag mandag 7. desember", "… klokken 17.00") as events.
  Upload it at /admin → Uke, or check one with `pb ukeplan <pdf>`; `--profile <id> --write` keeps
  it. A new plan replaces the weeks it covers. The reader is our own (src/ukeplan/pdftext.ts,
  node:zlib only), so there is still no runtime dependency. The PDF itself is not kept.
- Her day on the wall, from the ukeplan: a headline in the top bar ("Nå: Norsk · så Tema",
  "I morgen: Turdag"); "Hva skjer i dag?" (D) with the timetable and now marked, homework, what
  is coming with a countdown (julaften too) and the week's topics; and Uka (U), the five days.
- Øv og lek: twelve small games on her wall, tied to the curriculum in force (LK20: MAT01-06,
  NOR01-08, ENG01-06, read from Udir's data). Matte: Regnestjerner, Klokka, Tallmønster,
  Kalender. Norsk: Stav ordet, Rim og stavelser, Ordklasser, Skilletegn, Ordbok. Engelsk:
  Words, Spell it, Sentence builder. She picks the game and the grade (2.–7.), rounds of ten,
  stars that only go up, a wrong answer shown kindly. L opens them; they sleep after 19:00.
  Her rounds are kept per profile (`/api/spill`), and /admin → Uke shows the week's practice.
- Kiosk: `kiosk_extra_urls` lets a parent allow named sites on one kiosk (empty by default). While
  it is set, the policy's home page is the kiosk URL and Shift+Esc or Home brings the kiosk back.

### Changed
- Veggen's volume is a control rather than a gauge: quieter / louder at the ends, and the bar
  can be pressed or dragged to any step (← → when it has focus; + and − still work everywhere).
- The crate's Docker volume is external, so `docker compose down -v` can never delete it.

## [0.9.0] — 2026-11-29

The music studio (off until switched on), a second child's profile with her own home screen, and kiosk hardware care. See `docs/plans/2026-11-29-studio-and-sibling.md`. The prototypes that led here are kept on the branches `prototype/studio`, `prototype/studio-v2`, `prototype/shelves` and `prototype/shelves-v2`.

### Added
- A bar on the playing row shows how far into the track he is (served at `/api/speaker/position`).
- The visualiser also runs behind the crate while a record plays, dimmed so the covers stay the
  hero; covers and the caption get a solid backing while it draws.
- Plan for a music studio inside Platebunken (pads, keyboard, guitar) and for a second child's profile.
- This changelog.
- Ansible: an `audio_stack` switch (`alsa` | `pipewire`). The default, `alsa`, is unchanged
  behaviour; `pipewire` runs squeezelite as the kiosk user's service through PipeWire (48 kHz,
  quantum 128), and setting it back to `alsa` undoes that. Not applied to the kiosk.
- Ansible: `platebunken-studio`, a small helper that passes the USB pads' and keyboard's MIDI to
  the page over a loopback WebSocket (port 8787). Off by default (`kiosk_studio: false`).
- Studio core (`src/ui/src/studio/`), behind a new setting that is off by default, so the kiosk
  is unchanged until it is turned on. It reads the MIDI helper's frames, tells the pads from a
  keyboard by name, and plays bank 1 drums, bank 2 fun sounds, bank 3 a pentatonic mallet and a
  ten-voice polysynth in Web Audio through a brickwall limiter (ceiling −1 dBFS). The sounds are
  synthesised for now; a bank can be swapped for samples without the engine changing. The
  JP-1's note map is a guess, kept in one constant (`PAD_MAP` in `midi.ts`) until the
  hardware arrives. The visualiser also draws what the instruments play.
- The studio screen (`studio/screen.ts`), the parent's choice A "Maskin", behind the same
  setting. The whole screen is one music machine in the active theme's colours: the playing
  record's cover with a disc behind it that shows playing, ducked or paused, the record mode,
  eight knobs that follow the JP-1, the 4×4 pads with three bank buttons (circle, triangle,
  square), and the 37 keys, lit while held. The guitar amps (Ren, Rock, Metal) and the voice
  effects are in their places, dimmed and silent, until the guitar and microphone paths exist.
  **There is no studio button:** a pad hit or a key pressed on the crate or a record's page
  brings the screen up. The home button in its usual corner, Esc, a tap on the cover, or two
  minutes with nothing played take him back to the crate. Every hit throws three shapes of its
  bank from the pad or key into the record, which pulses as they land (at most three times a
  second); under reduced motion only the pads and keys light.
- Settings → Lyd: Studio on/off (default off), and what the record does while he plays: mix
  (default), duck (by 25/50/75 %) or pause. Duck and pause are done by the server to the Music
  Assistant player (`POST /api/studio/activity`), and the record is always put back: on idle,
  8 s after the page's last report, at the next boot, and when the settings change. Duck is
  only right under `audio_stack: pipewire`.
- Profiles (`feature/profiles`, design in the plan's §5). One server, a gate per child. **Schema
  v7**, additive: `profile.gate` (`approval` | `open-with-review`), `profile.text_on` /
  `search_on`, `profile_setting`, `block`, and two triggers that keep each gate in the database.
  Existing rows are untouched, and the existing profile stays `approval` with text and search
  off. Back up with `pb backup` before deploying.
- A kiosk is bound to a profile by its launch URL, `/?profile=<id>`, which sets a cookie. A
  request that names no profile gets the default profile (`PROFILE_ID`), exactly as before.
- The open gate: plays and pins (`POST /api/pin`) only what passes the profile's explicit
  filter and is not blocked. The filter is the parent's, `pb profile <id> --explicit
  strict|marked|off` (schema v7 column `explicit_filter`, default `marked`): strict passes only
  records marked clean, marked hides only records a provider marked explicit, off filters
  nothing. Under strict, a provider with no explicit metadata (Qobuz never says "clean") is
  invisible. See the plan's §5.9.
- A block list for both children (`/api/blocks`). It hides an artist or a record from crates,
  shelves, the review queue, pins and her play path. Unblocking puts everything back.
- `GET /api/profile` (now with `explicitFilter`), `GET /api/profiles`,
  `GET /api/review/digest?profile=&days=`: data for her page and for the parent's weekly digest.
- Her home, **Veggen** (plan §5.10): a kiosk bound to a profile with the open gate and text and
  search on is served `her.html` instead of the crate. A light wall of the records she pinned,
  radio as round buttons and hørespill/podcasts/books with a resume bar below, a floating
  now-playing bar (pause, next, volume) and a search palette on `/`. Fully keyboard-driven.
  Dims to a dusk variant from 19:00 to 07:00. The crate's page and its default kiosk are
  unchanged.
- `GET /api/search`: her search, across every Music Assistant provider, filtered by her explicit
  filter and the block list before it leaves the server. A release any provider marked explicit
  is dropped in every copy. 403 with no results for an approval profile or with search off.
- `GET /api/listen-shelves` and `pb profile <id> --shelf radio|podcast|audiobook
  [list | add <uri> | remove <uri>]`: the stations, podcasts and audiobooks a parent chose for
  her, resolved through Music Assistant with resume positions. Empty, never an error, until the
  MA providers are set up.
- `GET /api/speaker/now`: what is playing on the profile's speaker, for her now-playing bar.
- `pb profiles` and `pb profile <id> --label --gate [--text] [--search]`, the only way to set a
  gate.
- The parent's answers on profiles are in the plan's §5.8 (`feature/profiles-followup`).
- Listens are followed on every profile's speaker, not only the default profile's. Each listen
  is stored under the profile whose speaker it was heard on and sent to that profile's own
  ListenBrainz account: `LISTENBRAINZ_TOKEN` for the default profile, as before, and
  `LISTENBRAINZ_TOKEN__<ID>` for any other (`.env.example`). No token means nothing is sent for
  that profile. A token copied from another profile, or a variable that two profile ids map to,
  is refused and the boot log says so. The boot log also says, per profile, which speaker it
  has and whether ListenBrainz is on. There is still no loved feedback, for either profile.
- `/admin` → Søk shows blocked records marked "blokkert", with an unblock button instead of
  "Legg til". A request for a blocked record is refused with a reason.
- `/admin` → Uke, a tab that appears only when an open-with-review profile exists: what was
  pinned and played in the last 7 days, with buttons to block the record or the artist, or to
  undo a block. The digest data now includes the block keys (`blocks`).

### Changed
- Two profiles can no longer share a speaker. Choosing one that another profile uses (the
  default profile's is the server-wide speaker) is a 409 that names that profile, from both
  `PUT /api/settings` and `POST /api/speaker/target`. The kiosk's speaker list shows such a
  speaker greyed out, with "brukes av …". Nothing changes for a household with one profile.
- Docs: the kiosk's speaker is a Marshall Stanmore (RCA), not the Klipsch R-14PM.
- Docs: the time-of-day volume ceiling is dropped; instruments get a limiter instead.
