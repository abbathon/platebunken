# Release notes for the deploy

The deploy skill in the infra repo reads this file. Each release says what the server needs. Key
names only: never values, hostnames or addresses (use `<docker-host>`).

The newest release goes at the top. A release under "Unreleased" is not tagged yet and must not
be deployed.

## v0.9.89

The older child's school plan from Home Assistant.

- **Routine: yes.** No schema migration (the store stays at v14: the plan is a profile setting), no compose change, no new or changed `.env` key.
- **New traffic:** one more subscription on the broker already in use, `platebunken/+/school/plan`. Unlike the buttons, its retained message counts. Nothing new is sent.
- **Routes:** new `GET /api/review/ukeplan` (behind the parent's login). `GET /api/ukeplan` also has the days Home Assistant sent, with `source`, `gym`, `trip`, `off`.
- **Not behind a switch:** it shows as soon as Home Assistant has sent a plan. An empty retained message on the topic takes it away.
- **Kiosks:** the older child's page must be reloaded. Nothing in the Ansible roles changes.
- **Not tried before the release:** a real message from the broker, and a real week plan with gym or a trip.
- **After deploy:** the log says `school/plan: N days`, and `GET /api/ukeplan` for the older child has them. The crate line in the boot log is unchanged.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.88`, `docker compose up -d`. The kept plan stays and is not used.

## v0.9.88

Tagged 2026-12-30. The owner asked for it (2026-12-30), with the copying of the song files. Sangstjerner: every prepared song on both kiosks, favourites, parts of the shelf, a surprise, and two large lines of words.

- **Routine: yes.** No schema migration (the store stays at v14: hearts and songs taken away are profile settings), no compose change, no new or changed `.env` key.
- **Files on the data volume:** more prepared songs go into the folder `sanger` beside the database, and those there are replaced by the same songs with a `group`. No restart is needed for them. Copy them after the new version is up.
- **New traffic:** none.
- **Routes:** new `POST /api/sang/heart`. `GET /api/sang` also says `group` and `heart`, and is no longer cut at twelve. `PUT /api/review/sang` takes a song away or gives it back; the 409 for a full shelf is gone.
- **Kiosks:** both pages must be reloaded. Nothing in the Ansible roles changes.
- **After deploy:** `GET /api/sang` for each profile answers with every song in the folder. The crate line in the boot log is unchanged.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.87`, `docker compose up -d`. The song files can stay: the old version does not look at `group`, and shows the first twelve.

## v0.9.87

Tagged 2026-12-30. The owner asked for it (2026-12-30), after the first real try: the voice stopped in the middle of a song in Sangstjerner.

- **Routine: yes.** No schema migration, no compose change, no new or changed `.env` key. Only the page is changed.
- **New traffic:** none.
- **Routes:** none.
- **Kiosks:** both pages must be reloaded. Nothing in the Ansible roles changes.
- **After deploy:** the crate line in the boot log is unchanged. On a kiosk: sing a whole song with only short breaths; the voice is heard to the end.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.86`, `docker compose up -d`.

## v0.9.86

Tagged 2026-12-30. The owner asked for it (2026-12-30), with the copying of the song files. "Sangstjerner" on both kiosks, in place of "Rop refrenget": the real record, its tones as bars, the words, and stars.

- **Routine: yes.** No schema migration (the store stays at v14: the ticks are profile settings), no compose change, no new or changed `.env` key.
- **Files on the data volume:** the prepared songs go into the folder `sanger` beside the database, one JSON file each, about 2 MB in all, readable by the server's user. They are the family's own and are in neither the repository nor the image. The server looks again at every question, so no restart is needed. Without the folder the game is not seen.
- **New traffic:** none.
- **Routes:** new `GET /api/sang`, `/api/sang/song`, `/api/sang/now`, `POST /api/sang/play`, `/api/sang/skip` (404 while it is off), `GET`/`PUT /api/review/sang` (behind the parent's login). `/api/refreng*` and `/api/review/refreng` are gone.
- **Behind a switch:** the same ticks as "Rop refrenget", on by default. Each child has the first twelve songs meant for them until a parent chooses in /admin.
- **Not behind a switch:** the microphone's gate (Synge, the studio's open microphone) keeps the record out better.
- **Kiosks:** both pages must be reloaded. Nothing in the Ansible roles changes.
- **Not tried before the release:** a real microphone, a real voice, how late the speaker is, any tune by ear, and the speed on the laptops. First test: one whole song with nobody singing. No bar may fill.
- **After deploy:** copy the files, then `GET /api/sang` for each profile answers with twelve songs. The crate line in the boot log is unchanged.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.85`, `docker compose up -d`. The folder and the ticks stay and are not used; the old game's ticks are still there.

## v0.9.85

Tagged 2026-12-30. The owner asked for it (2026-12-30). One fault mended in /admin: a song ticked for "Rop refrenget" less than thirty seconds after another was told to have no words.

- **Routine: yes.** No schema migration, no compose change, no new or changed `.env` key.
- **New traffic:** none new in kind. A question for a song's words may now stand for up to 150 seconds instead of 15, one per song.
- **Routes:** `PUT /api/review/refreng` may answer 202 with `waiting: true`; /admin then asks again by itself.
- **Kiosks:** nothing to reload. /admin must be opened again.
- **After deploy:** tick two songs that have not been asked for, right after one another. Both get their line, or a true "no words".
- **Rollback:** `PLATEBUNKEN_TAG=0.9.84`, `docker compose up -d`.

## v0.9.84

Tagged 2026-12-30. The owner asked for it (2026-12-30). Karaoke on both kiosks: "Rop refrenget", a concert that grows when the refrain is shouted, and Synge on the younger child's kiosk too.

- **Routine: yes.** No schema migration (the store stays at v14: the ticks and the songs' times are settings), no compose change, no new or changed `.env` key.
- **New traffic:** none new in kind. When a parent ticks a song, Music Assistant is asked once for its words, as Synge does.
- **Routes:** new `GET /api/refreng` and `GET /api/refreng/now` (404 while it is off), `GET`/`PUT /api/review/refreng` (behind the parent's login). `/api/synge*` and `/api/review/synge` now answer for the younger child's kiosk too, and both also say `refreng`. `/api/lyrics` answers there while Synge is on.
- **Behind a switch:** all of it, and ON after the deploy (the owner, 2026-12-30): Synge on the younger child's kiosk while the studio is on, and the lamps and Treff tonen on both, unless a parent has turned them off. "Rop refrenget" is on too, but is not seen until a song is ticked in /admin.
- **Kiosks:** both pages must be reloaded. Nothing in the Ansible roles changes.
- **Not tried before the release:** a real microphone, a real voice, a real speaker, the speed on the laptops, and the refrains of real songs. First test: one whole song with nobody singing. Nothing may light.
- **After deploy:** the crate line in the boot log is unchanged. `GET /api/synge` answers 200 with `lamps` and `tones` true for both profiles; `GET /api/refreng` 200 with no songs. Then tick the songs.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.83`, `docker compose up -d`. The settings stay in the store and are not used.

## v0.9.83

Tagged 2026-12-29. The owner asked for it (2026-12-29). Two games in the older child's karaoke room, Synge: lamps that fill while she sings, and "Treff tonen", twelve tunes with notes to hit and a band of their own.

- **Routine: yes.** No schema migration (the store stays at v14: both are profile settings), no compose change, no new or changed `.env` key.
- **New traffic:** none.
- **Routes:** none new. `GET /api/synge` also says `lamps` and `tones`; `PUT /api/review/synge` takes them.
- **Behind a switch:** both, each with its own tick under Synge in /admin. Off after the deploy. Synge must be on, and a microphone plugged in.
- **Not behind a switch:** nothing that is seen. With both off, Synge is as before.
- **Kiosks:** the older child's page must be reloaded. Nothing in the Ansible roles changes.
- **Not tried before the release:** a real microphone, a real voice, a real room, and the speed on the laptop. First test: one whole song and one tune with nobody singing. No lamp and no note may light.
- **After deploy:** the crate line in the boot log is unchanged. `GET /api/synge` for the older child's profile answers with `lamps` and `tones`, both false.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.82`, `docker compose up -d`. The two settings stay in the store and are not used.

## v0.9.82

Tagged 2026-12-29. The owner asked for it (2026-12-29). The map of Norway in the older child's globe room comes nearer in three steps, with 154 places, drawn signs, and up to five places that a parent sets.

- **Routine: yes.** No schema migration (the store stays at v14: the places are a profile setting), no compose change, no new or changed `.env` key.
- **New traffic:** none. All map data is in the page.
- **Routes:** new `GET /api/steder` (a child's own places, 404 while the map is off) and `GET`/`PUT /api/review/steder` (behind the parent's login).
- **Behind a switch:** the map's own tick in /admin, "Verden rundt: Norge", as before. Where it is on already, the new map comes at the next load of the page.
- **Not behind a switch:** the card for the places in /admin.
- **Kiosks:** the older child's page must be reloaded. Nothing in the Ansible roles changes.
- **Not tried before the release:** a real finger, and the map's speed on kiosk-2.
- **After deploy:** the crate line in the boot log is unchanged. `GET /api/steder` for the older child's profile answers 200 with an empty list until a parent has set some.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.81`, `docker compose up -d`. The places stay in the store and are not used.

## v0.9.81

Tagged 2026-12-29. The owner asked for it (2026-12-29). Bedtime for one evening and the kiosk's restarts from Home Assistant, a kiosk on Kor Arti' is not told as dead, and settings for a laptop that freezes.

- **Routine: yes.** No schema migration (the store stays at v14), no compose change, no new or changed `.env` key.
- **New traffic:** none. Over MQTT it also listens to `platebunken/+/bedtime/set/+`; if the broker's user may not, the log says "the broker refused a subscription", and the three bedtime buttons are dead.
- **Routes:** none new. `GET /api/bedtime` and `/api/review/bedtime` also say `tonight`.
- **Behind a switch:** nothing in the app. The Ansible settings are off until set for a laptop.
- **Not behind a switch:** the new Home Assistant entities, on each child's device. They belong on a page that children cannot reach. A retained command is ignored from now on, for the old buttons too.
- **Kiosks:** the older child's page must be reloaded to say when it leaves for Kor Arti'. The bedtime buttons work on the pages that are there.
- **Not tried before the release:** the buttons in the real Home Assistant, and a real reboot from one.
- **After deploy:** the crate line in the boot log is unchanged. Each child's device in Home Assistant has "Lenger i kveld", "Sov nå", "Vanlig leggetid", "Leggetid unntak til", "Start nettleseren på nytt",
  "Start maskinen på nytt" and "Kiosk siste ordre".
- **Rollback:** `PLATEBUNKEN_TAG=0.9.80`, `docker compose up -d`. An exception that holds is then forgotten: the usual hours apply at once. The new entities stand as unavailable.

## v0.9.80

Tagged 2026-12-29. The owner asked for it (2026-12-29). Two new things in the older child's globe room: the game «Hør landet», and a map of Norway's counties with the game «Finn fylket».

- **Routine: yes.** No schema migration (the store stays at v14), no compose change, no new or changed `.env` key.
- **New traffic:** none to new places. The first time «Hør landet» is opened after a start, the server looks up some fifty records through Music Assistant, one after another.
- **Routes:** new `GET /api/horlandet` (404 until the game is on).
- **Behind a switch:** both, each with its own tick among the new games in /admin: "Verden rundt: Hør landet" and "Verden rundt: Norge". Off after the deploy. "Verden rundt: landene" must be on too.
- **Not behind a switch:** the globe room no longer scrolls while its parts are up.
- **Kiosks:** the older child's page must be reloaded. Nothing in the Ansible roles changes.
- **Not tried before the release:** any song of «Hør landet» on a real speaker; the Norway map's speed and touch on kiosk-2.
- **After deploy:** the crate line in the boot log is unchanged. With the game on, `GET /api/horlandet` for the older child's profile lists the songs she may hear, up to 49.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.79`, `docker compose up -d`. The stars from the two games stay in the store and are not used.

## v0.9.79

Tagged 2026-12-28. The owner asked for it (2026-12-28). Five small faults in the server: the alarm's Stop, the sleep timer, Telegram, the video conversion and what /admin is told about the videos at bedtime.

- **Routine: yes.** No schema migration (the store stays at v14), no compose change, no new or changed `.env` key.
- **New traffic:** none.
- **Routes:** none new. `openNow` in `GET /api/review/videos` is now false after bedtime too.
- **Behind a switch:** nothing.
- **Not behind a switch:** all of it. No video is converted, and no frames are made, while the server's disk has less than 2 GB left.
- **Kiosks:** the pages themselves are not changed, but show an older release until they are reloaded. Nothing in the Ansible roles changes.
- **Not tried before the release:** a record that Music Assistant refuses on the real speaker, at the alarm's Stop or as the sleep timer ends; a full disk.
- **After deploy:** the crate line in the boot log is unchanged. No new line is expected.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.78`, `docker compose up -d`. Nothing is lost.

## v0.9.78

Tagged 2026-12-28. The owner asked for it (2026-12-28). Seven more faults from the review of 27 December: four in the app, and the restore guide, the check for personal data and CI.

- **Routine: yes.** No schema migration (the store stays at v14), no compose change, no new or changed `.env` key.
- **New traffic:** none.
- **Routes:** none new. `/api/synge/songs*` and `/api/studio/songs*` (the children's voice recordings) answer 403 to anything but the child's own kiosk, once that kiosk has a device key. `GET /api/review/synge` and
  `GET /api/studio/admin` also say `locked`.
- **Behind a switch:** nothing.
- **Not behind a switch:** all of it. A kiosk with a device key already has its recordings locked from the deploy. A kiosk without one is as before, and /admin says that they are open. The key is made with
  `pb chat device <profile>`, and is a step of its own, not part of this deploy.
- **Kiosks:** both pages must be reloaded. The younger child's page gets a new service worker by itself at that load. Nothing in the Ansible roles changes on a laptop.
- **Not tried before the release:** a real retro game whose saved place cannot be fetched, and going from game to game with the real pads and speaker.
- **CI:** a new job, `kiosk`, must be green before the image is published.
- **After deploy:** the crate line in the boot log is unchanged. `GET /api/synge/songs` for the older child's profile, without the kiosk's cookie, answers 403.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.77`, `docker compose up -d`. The recordings are then open to the home network again; nothing is lost.

## v0.9.77

Tagged 2026-12-28. The owner asked for it (2026-12-28). The children's rooms as drawings with lamps to press, and a kiosk that is off no longer makes the music check fail.

- **Routine: yes.** No schema migration (the store stays at v14), no compose change, no new or changed `.env` key.
- **New traffic:** none. The lamps go over the Home Assistant connection that is there already.
- **Routes:** new `GET /api/room` (a child's own, 404 until it is on) and `GET /api/review/room` (behind the parent's login). `/api/light` answers his kiosk too, once his room is on.
- **Behind a switch:** the rooms, for each child: /admin → Oppsett → Lys → "Vis rommet". Off after the deploy.
- **Not behind a switch:** the music check. A speaker that is gone while its kiosk is known to be off is no problem any more.
- **Before it can be turned on:** the two drawings go into the store's folder as `rooms/<profile id>.svg`, readable for the container's user. They are not in the repo.
- **Kiosks:** both pages must be reloaded. **Not tried before the release:** a real lamp, and the speed of the drawing on kiosk-1.
- **After deploy:** the crate line in the boot log is unchanged; the light card in /admin shows the drawing for each child.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.76`, `docker compose up -d`. What was chosen for the rooms stays in the store and is not used.

## v0.9.76

Tagged 2026-12-28. The owner asked for it (2026-12-28). The faults from the review of 27 December that should be gone before bedtime begins, and a better view for the parent.

- **Routine: yes.** No schema migration (the store stays at v14), no compose change, no new or changed `.env` key.
- **New traffic:** none. Over MQTT it also listens to `platebunken/+/kiosk/set/+`; if the broker's user may not, the log says "the broker refused a subscription", and only the two new buttons are dead.
- **Routes:** new `GET /api/review/needs` (behind the parent's login). `PUT /api/review/games` takes one game at a time; an /admin tab from before the release is told to reload.
  `GET /api/kiosks` and `/metrics` say more, and take nothing away.
- **Behind a switch:** nothing.
- **Not behind a switch:** all of it. The alarm and the sleep timer are rewritten where they talk to the speaker. **Not tried before the release:** a real speaker, and kiosk-1's own screen after a paused film.
- **Kiosks:** both pages must be reloaded to get the changes. Until then /admin, Home Assistant and `/metrics` say that they show an old page. The Ansible changes are in place already.
- **After deploy:** the crate line in the boot log is unchanged. `/metrics` has `platebunken_disk_free_bytes`, and within some minutes `platebunken_kiosk_page_answers` for each kiosk.
  `docker exec platebunken ls /videos` lists his videos: if it is empty or stale, `docker compose stop` and `start`.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.75`, `docker compose up -d`. The new Home Assistant entities then stand as unavailable. A ring that was on is forgotten, nothing else is lost.

## v0.9.75

Tagged 2026-12-27. The owner asked for it (2026-12-27). Three small faults in the text on the older child's page, and a kiosk's screen can be set to a chosen size.

- **Routine: yes.** No schema migration (the store stays at v14), no compose change, no new or changed `.env` key.
- **New traffic:** none.
- **Routes:** none new or changed.
- **Behind a switch:** nothing.
- **Not behind a switch:** the player on her wall is wider when something plays, the small covers on Samlekort stand inside the picture, and the chips at the top show whole letters.
- **Kiosks:** the younger child's page and the tablet have no change. In the Ansible kiosk role there is a new setting, `kiosk_display_mode`, empty unless a kiosk's own settings
  name a mode, and a tag `launcher` for the start script alone. The deploy does not run it; it is already in place on the kiosk that needs it.
- **After deploy:** the crate line in the boot log is unchanged. `docker exec platebunken ls /videos` lists his videos: if
  it is empty or stale, `docker compose stop` and `start`.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.74`, `docker compose up -d`.

## v0.9.74

Tagged 2026-12-26. The owner asked for it (2026-12-26). Three more games on the older child's globe: capitals, riddles, and journeys over one border at a time.

- **Routine: yes.** No schema migration (the store stays at v14), no compose change, no new or changed `.env` key.
- **New traffic:** none.
- **Routes:** none new or changed. The rounds of the new games come to `POST /api/spill/round` as the others do, as `landgaata` and `naboveien`.
- **Behind a switch:** the countries on the globe ("Verden rundt: landene"). Where they are already on, the part "Finn landet" is called "Spill" at once, with the
  three games in it. Her stars in Finn landet are kept.
- **Not behind a switch:** nothing.
- **Kiosks:** the younger child's page has no change, and the globe is not on the tablet. **Not tried before the release:** the games on the kiosk itself.
- **After deploy:** the crate line in the boot log is unchanged. `docker exec platebunken ls /videos` lists his videos: if
  it is empty or stale, `docker compose stop` and `start`.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.73`, `docker compose up -d`. Stars from the new games stay in the store and come back with 0.9.74.

## v0.9.73

Tagged 2026-12-26. The owner asked for it (2026-12-26). Five more exercises in Turnmatta, and the list that explains the stars shows one, two and three.

- **Routine: yes.** No schema migration (the store stays at v14), no compose change, no new or changed `.env` key.
- **New traffic:** none.
- **Routes:** none new or changed.
- **Behind a switch:** Turnmatta. Where it is already on, the new half "Flere øvelser" is there at once. A parent reads the note beside its
  switch in /admin first: which exercises need a grown-up, and why the bridge is left out. No coach has seen the drawings.
- **Not behind a switch:** the star list in Øv og lek and on the globe.
- **Kiosks:** the younger child's page has no change. The tablet has the new exercises. In the Ansible base role there is a new switch,
  `kiosk_restart_when_hung` (tag `hang`), off unless a kiosk's own settings turn it on. The deploy does not run it.
- **After deploy:** the crate line in the boot log is unchanged. `docker exec platebunken ls /videos` lists his videos: if
  it is empty or stale, `docker compose stop` and `start`.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.72`, `docker compose up -d`.

## v0.9.72

Tagged 2026-12-26. The owner asked for it (2026-12-26). The older child's own lists of songs, the week's shelf, Glasset, Kryssord and Turnmatta, many more
stories in Hvem eier hva?, and stars that say why.

- **Routine: yes.** No schema migration (the store stays at v14; the lists are in the profile's settings), no compose change, no
  new or changed `.env` key.
- **New traffic, outbound:** `lille.snl.no` and `ord.uib.no` (HTTPS), only when a parent presses a button in /admin → Uka. The topic or the word is all
  that is sent. Playing a list sends Music Assistant a list of songs instead of a record.
- **Routes.** New `GET /api/lists`, and `POST /api/lists`, `/rename`, `/remove`, `/song`, `/up`. `POST /api/speaker/play` also takes
  `list` (its number) and `from` (a song in it), through the same gate, bedtime and loudness limit as a record.
  New `GET` and `PUT /api/review/hylle`, and `POST /api/review/hylle/finn`, `/les`, `/ord`, behind the parent's login. `GET /api/spill` gives the shelf inside `ukas`.
- **Not behind a switch:** the lists, and the shelf, which is empty until a parent saves one. **Behind a switch, off:** Glasset, Turnmatta, and Kryssord with Ukas kryssord. Perlekoden has two new things behind the switch it
  already has: the guess before Kjør, and three more programs to mend. If it is on for her, she sees them at once.
  Hvem eier hva?, which is on for her, has many more stories, and every round in Øv og lek and on the globe ends with "Neste" and what her stars mean: she sees both at once.
  A story she left half done in Hvem eier hva? is let go with this version, because the same number now makes another story.
- **Kiosks:** the younger child's page has no change. The tablet has the shelf, Glasset, Kryssord and Turnmatta, not the lists yet.
- **After deploy:** the crate line in the boot log is unchanged. `docker exec platebunken ls /videos` lists his videos: if
  it is empty or stale, `docker compose stop` and `start`. `GET /api/lists?profile=<id>` answers with no lists. **Not tried before the
  release:** a list on a real speaker. Try one when it suits, and see that it goes on to the next song by itself.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.71`, `docker compose up -d`. Her lists stay in the store and come back with 0.9.72.

## v0.9.71

Tagged 2026-12-26. The owner asked for it (2026-12-26). The learning games on the older child's tablet work in flight mode.

- **Routine: yes.** No schema migration (the store stays at v14), no compose change, no new or changed `.env` key.
- **New traffic:** none to the internet. The tablet fetches its page's files and her covers once more, to keep them.
- **Routes.** New static file `/nettbrett-sw.js`, a worker with the scope `/nettbrett`: no kiosk page is under it.
  `GET /api/bedtime` also gives `hours`, the rule itself. A round that comes late counts on its own day up to 60 days back (was 14).
- **Kiosks:** the younger child's files are the same. The older child's page has one change, room for 500 unsent rounds (was 50).
- **After deploy:** the crate line in the boot log is unchanged. `docker exec platebunken ls /videos` lists his videos: if
  it is empty or stale, `docker compose stop` and `start`. **On the tablet:** open the icon at home and wait for "Klar for tur"
  under the records; then flight mode, restart the tablet, and open the icon again. `/nettbrett?skjerm` shows what is stored.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.70`, `docker compose up -d`. A tablet that has stored 0.9.71 goes on opening it when there
  is no network, and shows the server's page when there is.

## v0.9.70

Tagged 2026-12-25. The owner asked for it (2026-12-25). The tablet's icon opens the right child's page.

- **Routine: yes.** No schema migration (the store stays at v14), no compose change, no new or changed `.env` key.
- **New traffic:** none.
- **Routes.** `GET /nettbrett` sets the profile cookie as `SameSite=Lax`; `/` sets it as Strict, as before. Without a profile
  that has the wall, `/nettbrett` answers 404 with a short page of its own, no longer the crate.
- **Not behind a switch:** nothing on the kiosks changes, their files are the same.
- **After deploy:** the crate line in the boot log is unchanged. `docker exec platebunken ls /videos` lists his videos: if
  it is empty or stale, `docker compose stop` and `start`. **Open the full address once on the tablet**
  (`/nettbrett?profile=<id>`), so it gets the new cookie; then try the icon.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.69`, `docker compose up -d`.

## v0.9.69

Tagged 2026-12-25. The owner asked for it (2026-12-25). The older child's covers and learning games on her own tablet, as a
page of its own.

- **Routine: yes.** No schema migration (the store stays at v14), no compose change, no new or changed `.env` key.
- **New traffic:** none to the internet. A tablet with the page open asks this server what a kiosk asks: what plays every
  2.5 seconds, the bedtime every 20.
- **Routes.** New: `GET /nettbrett` (and `/tablet.html`, `/nettbrett.webmanifest`), with a content policy that lets the page
  reach this server only. Any profile without the wall gets its own page there. The address takes no device secret, so a
  tablet never has the chat.
- **Not behind a switch:** the page is there for whoever has the address, as the kiosks' pages are. Nothing on the kiosks
  changes: their files are the same as in 0.9.68, so they need not load again.
- **After deploy:** the crate line in the boot log is unchanged. `docker exec platebunken ls /videos` lists his videos: if
  it is empty or stale, `docker compose stop` and `start`. `/nettbrett?profile=<id>` answers with the title "Platebunken" and
  a `content-security-policy` header. With `&skjerm` it writes the page's size in the corner, for setting up a tablet.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.68`, `docker compose up -d`. The tablet's address then answers 404; nothing is lost.

## v0.9.68

Tagged 2026-12-25. The owner asked for it (2026-12-25). Bedtime for each child, set in /admin: from a time in the evening
everything but the music sleeps.

- **Routine: yes.** No schema migration (the store stays at v14), no compose change, no new or changed `.env` key.
- **New traffic:** none, in or out. Each page asks this server for the bedtime every 20 seconds.
- **Routes.** New: `GET /api/bedtime` for a kiosk, `GET` and `PUT /api/review/bedtime` for the parent. While a child's
  bedtime holds, `/api/videos` is closed and `/games/play` sends back. `/api/review/spill` no longer takes or gives
  `sleeps`; `/api/spill` always says `sleeps: false`, for a page that is not loaded again yet.
- **Not behind a switch:** the games on her wall no longer sleep from 19 to 7 by themselves. With no bedtime set, nothing
  sleeps.
- **After deploy:** the crate line in the boot log is unchanged. `docker exec platebunken ls /videos` lists his videos: if
  it is empty or stale, `docker compose stop` and `start`. Then set each child's bedtime in /admin, with the first evening
  it holds, and read it back from `GET /api/review/bedtime`. **Each kiosk must load its page again before that evening**:
  an older page knows no bedtime. Ask first.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.67`, `docker compose up -d`. The store opens as it is. The bedtimes are kept but do
  nothing there, and the old switch for the games on her wall is as it was left.

## v0.9.67

Tagged 2026-12-25. The owner asked for it (2026-12-25). The games room gets a player of its own in place of RomM's page
in a frame. It stays **off until the parent ticks Spillrommet in /admin**, for each child.

- **Routine: no.** A schema migration, v13 to v14: one new table, `game_save` (where each child is in each game). No row
  that is there is touched. No compose change, no new or changed `.env` key. `ROMM_PUBLIC_URL` is no longer read and may
  stay or go.
- **New traffic:** none to the internet. Only while Spillrommet is on for somebody, or a parent looks at Oppsett: this
  server asks RomM for each game's file (a HEAD, four at a time, every half hour), and fetches a game and the emulator's
  files from RomM when a child starts one. The emulator is not in this image.
- **Routes.** New, all 404 while Spillrommet is off: `GET /api/games/<id>`, `GET` and `PUT /api/games/<id>/save`,
  `GET /games/rom/<id>`, `GET /games/emu/<name>`, `GET /games/picture/<id>`. `GET /api/games` no longer gives `player`.
  `GET /games/play` sends the child back instead of 404 when it is off, and has a content policy instead of COOP and COEP.
  `PUT /api/review/games` also takes `shown` and `two`.
- **Not behind a switch:** nothing the children see.
- **After deploy:** the crate line in the boot log is unchanged. `docker exec platebunken ls /videos` lists his videos: if
  it is empty or stale, `docker compose stop` and `start`. `GET /api/review/games` says 22 games, none missing, 11 for
  other consoles, and Spillrommet as it was for each child. A kiosk needs one reload for the new shelf; ask first.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.66`, `docker compose up -d`. 0.9.66 opens the v14 store as it is (tried), and the
  places in the games are there again when the version comes back.

## v0.9.66

Tagged 2026-12-25. The owner asked for it (2026-12-25). Three new games for her, each **off until the parent ticks it in
/admin**: Mål og les av, Kodeknekkeren and Hvem eier hva?. Perlekoden asks which colours of beads she has. The English
games have a "Hint" button. A gamepad can steer his page once one is paired.

- **Routine: yes.** No schema migration (the store stays at v13), no compose change, no new or changed `.env` key.
- **New traffic:** none, in or out.
- **Routes.** New: `POST /api/perler/colours` (404 while Perlekoden is off, her profile only). `GET /api/perler` also gives
  `colours`. `GET /api/review/spill` lists six new things where it listed three.
- **Not behind a switch:** the "Hint" button in the English games, and the gamepad on his page. No pad is paired with a
  kiosk today, so nothing changes there.
- **Kept in the store:** the colours she has, beside her bead patterns in `profile_setting`.
- **After deploy:** the crate line in the boot log is unchanged. `docker exec platebunken ls /videos` lists his videos: if
  it is empty or stale, `docker compose stop` and `start`. `GET /api/review/spill` lists the three new games, all off, and
  those that were on are still on. Each kiosk shows the new page after one reload; ask first.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.65`, `docker compose up -d`. The store opens as it is. A pattern with one of the eight
  new bead colours is not shown by 0.9.65, and is there again when the version comes back. The colours she ticked are
  forgotten if she keeps a pattern in 0.9.65.

## v0.9.65

Tagged 2026-12-25. The owner asked for it (2026-12-25). Her page works with a finger, and three new things to do,
each **off until the parent ticks it in /admin**: Perlesudoku, Perlekoden, and every country on the globe with the
game "Finn landet" and a passport.

- **Routine: yes.** No schema migration (the store stays at v13), no compose change, no new or changed `.env` key.
- **New traffic:** none, in or out. The page fetches more files from this server: a flag when it is shown, and a finer
  map the first time she comes near the globe.
- **Routes.** New: `/api/perler` (and `/remove`, `/back`; 404 while Perlekoden is off), `/api/kloden` (404 unless both
  Verden rundt and the countries are on). Both for her profile only. `PUT /api/review/spill` also takes
  `{ game, on }`, and its answer lists the new games. `/api/spill` says which of them are on.
- **Kept in the store:** her bead patterns and her stamps, in `profile_setting` as everything else of hers.
- **After deploy:** the crate line in the boot log is unchanged. `docker exec platebunken ls /videos` lists his videos: if
  it is empty or stale, `docker compose stop` and `start`. `GET /api/review/spill` lists three new games, all off.
  Her kiosk needs one page reload for the touch fixes; his needs none.
- **Before the countries are switched on:** the facts and the lines about places in `docs/research/31-countries.md`
  §9 and §10 are to be read by the parent.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.64`, `docker compose up -d`. The store opens as it is. Her patterns, stamps and the
  switches stay in it, unused, and are there again when the version comes back.

## v0.9.64

Tagged 2026-12-25. The owner asked for it (2026-12-25). The home's own dashboard can look after the kiosks,
the volume limit is set per kiosk in /admin, and the two kiosk fixes of Christmas morning are in a tagged version.
Her page has a strip with what plays and the volume under every room, a real digital clock in Klokka, and a globe
that can be spun.

- **Routine: no**, because of one new `.env` key. The owner approved it for this version (2026-12-25).
  No schema migration (the store stays at v13), no compose change.
- **New `.env` key:** `KIOSK_ADMIN_TOKEN` (Bitwarden `mgmt`, same name), at least 32 characters. It opens
  `GET /api/kiosks` and `POST /api/kiosks/command` in the header `x-platebunken-kiosk-token`, and nothing
  else; neither `NOTE_PIN` nor the /admin login opens them. Without it both answer 404, and with a shorter
  one the boot log says so and they stay 404.
- **New traffic:** inbound, the dashboard's server asks those two routes. Nothing outbound.
- **After deploy:** with the token `GET /api/kiosks` answers 200, without it 401. The list is empty until
  the kiosks have reported, up to 15 minutes. The crate line in the boot log is unchanged. Both
  kiosks need one page reload: hers for the strip, his to follow a changed volume limit.
- **Kiosks (Ansible, tag `audio`):** already applied on both 2026-12-25: `audio_jack_is_the_speaker` where the
  laptop does not notice the plug, and the built-in microphone kept off by PipeWire. Nothing to do.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.63`, `docker compose up -d`. The key is then ignored, and the dashboard's
  kiosk panel says that it gets no answer. A volume limit set in /admin is ignored too: `VOLUME_CEILING` and
  `VOLUME_CEILING__<PROFILE ID>` in `.env` decide again, so look at hers before going back.
- **Volume:** with nothing set in /admin (`volumeLimit`) the limits are what `.env` says, as before. Set there, it
  comes first.

## v0.9.63

Tagged 2026-12-25. The owner asked for it (2026-12-24: "release and deploy the new build when ready").
Christmas Eve's work on both kiosks, and what was built during the evening. **Off until the parent turns
it on in /admin:** the lights under the pads, Snurr, Lysløypa, Dunk, Synthen, and the three new sound sets.
On at once: his own sounds on the pads (they record only while he holds a pad with the microphone on),
the three new voices, Lesedetektiven and the new stars. "Ukas øving" shows only for a week a parent has confirmed.

- **Routine: no**, because of one new `.env` key. The owner approved it for this version (2026-12-24).
  No schema migration (the store stays at v13), no compose change.
- **New `.env` key:** `SERVER_URL`: this server as Music Assistant reaches it, `http://<docker-host>:<published
  port>`, no path, never localhost. Not a secret, and not in the secret store. Without it her alarm has no
  chime: a station from her shelf rings instead, or nothing if there is none, and Musikk-sjekk says so.
  `HA_TTS_VOICE` and `HA_TTS_SPEAKER` stay as they are; they now only speak his learning games and his premiere.
- **New traffic:** inbound, Music Assistant fetches `/alarm/chime.wav` over plain HTTP when an alarm rings.
  Outbound, the server fetches the same file from its own `SERVER_URL` to check it (before a ring, a minute
  after start and every 30 minutes, only while an alarm with sound is on). Home Assistant's websocket for
  the list of voices is gone.
- **Routes.** New: `/api/review/spill`, `/api/review/ukas`, `/api/spill/left`, `/api/studio/admin/pads`
  (and `/<n>`), `/api/synthen` (404 while it is off, 403 for another profile), `/api/review/synthen`, `/alarm/chime.wav`. Gone: `/api/review/voice`, `/api/review/voice/try`, `/api/speaker/say`,
  `/api/chat/speak`. `PUT /api/review/playlists` wants the list it was made to (`base`), so an /admin tab
  open since before the update has to be reloaded.
- **Runs by itself after the update:** the videos on his list are measured for loudness, one at a time, at
  low priority and never beside an import (no Jellyfin scan). Her stars are converted the first time her
  page asks: each keeps the better of the old rule and the new, and the old rounds are not touched.
- **After deploy:** the boot log says `alarm    its chime is fetched by Music Assistant from SERVER_URL`,
  and the crate line is unchanged. `GET <SERVER_URL>/alarm/chime.wav` answers 200 with `audio/`. Both
  kiosks need one page reload.
- **Kiosks (Ansible, each with the owner's go):** tag `kiosk` on both (X ignores the microphone's stuck
  buttons; the studio helper that can light the pads), tag `audio` on both (the guard for the synth, and
  `squeezelite_mac` where it is set). `audio` restarts WirePlumber: listen to a record afterwards, on hers
  that it still comes from the outside speaker. Before the lights are switched on: `scripts/pad-light-test.py`,
  by hand beside the pad. Before the synth is plugged in to either kiosk: `ansible/README.md`, "The synth"
  (hers also needs `kiosk_studio: true`). Synthen can be tried without it: E on her wall, and the letters play.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.62`, `docker compose up -d`. The store opens as it is. 0.9.62 reads her
  newest unopened message aloud at her first touch between 07 and 19, says "God morgen!" when an alarm has
  nothing chosen, plays his videos too loud again, and does not show or delete his own pad sounds (they
  stay in the store). Stars she has earned since are kept, and shown again by 0.9.63. `SERVER_URL` is ignored.

## v0.9.62

Tagged 2026-12-22. The owner asked for it (2026-12-22). Page only: answers the page does not read
are cancelled, so Chromium no longer runs out of open files (the 8-hour page freezes).

- **Routine: yes.** No schema migration (the store stays at v13), no compose change, no new or
  changed `.env` keys. No server code changed.
- **New traffic:** none.
- **After deploy:** the boot log's crate line is unchanged. Kiosk-1 needs one page reload (/admin
  "Last siden på nytt"); after it the renderer's count of open files stays flat. A kiosk that is
  switched off gets the new page when it starts. Neither present's state is touched.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.61`, `docker compose up -d`.

## v0.9.61

Tagged 2026-12-19. The owner asked for it (2026-12-19). His kiosk as a present: wrapped in
/admin, shown when the JP-1 is plugged in, and opening it switches on the studio and his videos.
**Nothing shows** until a parent wraps it.

- **Routine: yes.** No schema migration (the store stays at v13; the present is one row,
  `kiosk.gift`, in the default profile's existing `setting` table), no compose change, no new or
  changed `.env` keys.
- **New traffic:** none. New routes `/api/gift` (his kiosk; 404 for any other profile) and
  `/api/gift/admin` (parent login). `{ shown: true }` queues the existing `wake` kiosk command.
- **After deploy:** the boot log's crate line is unchanged. `/api/gift` answers
  `{"ok":true,"gift":false,"items":[]}`. Kiosk-1 needs one page reload (/admin "Last siden på
  nytt") to load the new page; her gift state is not touched.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.60`, `docker compose up -d`. 0.9.60 ignores `kiosk.gift`; a
  wrapped present simply does not show, and what it switched off stays off until turned on in /admin.

## v0.9.60

Tagged 2026-12-19. The owner asked for it (2026-12-19). Page only: the present (0.9.59) grows
with the screen.

- **Routine: yes.** No schema migration (the store stays at v13), no compose change, no new or
  changed `.env` keys. No server code changed.
- **New traffic:** none.
- **After deploy:** the boot log's crate line is unchanged. Her gift state is not touched:
  `pb profile <her id> --gift status` still says wrapped.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.59`, `docker compose up -d`.

## v0.9.59

Tagged 2026-12-19. The owner asked for it (2026-12-19). Her kiosk as a present: a wrapped box on
her wall the first time it is switched on, then a round of her wall. **Nothing shows** until a
parent wraps it with `pb profile <id> --gift arm`.

- **Routine: yes.** No schema migration (the store stays at v13; the gift is two fields in the
  existing `wall.onboarding` setting), no compose change, no new or changed `.env` keys.
- **New traffic:** none. `/api/onboarding` answers one more field (`gift`) and takes
  `{ gift: "opened" }`.
- **After deploy:** the boot log's crate line is unchanged. `/api/onboarding?profile=<her id>`
  answers `gift: false`.
- **Not part of the deploy, and only with the owner's go** (they change her data; take the
  store backup first, as for any deploy):
  - `docker compose exec platebunken pb profile <her id> --gift fresh-start yes` takes her
    records down (withdrawn, not deleted) and deletes her `play`, `listen`, `manual_favourite`
    and shelf rows and the settings `wall.found`, `wall.top10`, `ha.week`, `practice.rounds`.
    His profile is not touched.
  - `docker compose exec platebunken pb profile <her id> --gift arm <ISO time>` wraps the
    present. Her wall asks only when the page loads, so a running kiosk shows nothing until it
    is restarted after that time.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.58`, `docker compose up -d`. 0.9.58 ignores the two new
  fields; a wrapped present simply does not show.

## v0.9.58

Tagged 2026-12-18. The owner asked for it (2026-12-18). A games room on both kiosks (prototype):
games listed from RomM, played in RomM's player framed by a Platebunken page. **Switched off**
for every profile until a parent turns it on in /admin.

- **Routine: no.** Two new `.env` keys. No schema migration (the store stays at v13; the switch is
  a setting), no compose change (`env_file` carries the keys).
- **New `.env` keys:** `ROMM_URL` (how the server reaches RomM) and `ROMM_TOKEN` (a RomM client
  token of the kids' viewer account, scopes `roms.read` and `collections.read`). In Bitwarden the
  token is `ROMM_PLATEBUNKEN_TOKEN`; it goes into `.env` as `ROMM_TOKEN`. Optional and not set:
  `ROMM_PUBLIC_URL`, `ROMM_COLLECTION_ID` (default 1). Without the two keys the feature is absent.
- **New traffic, LAN only:** the server asks RomM for the collection's games (cached) and fetches
  covers on request. With the switch on, the kiosk's browser loads RomM's player in a frame.
- **Needs on RomM's side (done 2026-12-18):** `Cross-Origin-Resource-Policy: same-site` on
  `/rom/*/ejs` at its reverse proxy. RomM must be the same site as Platebunken.
- **Headers:** only `/games/play` sends `Cross-Origin-Opener-Policy: same-origin` and
  `Cross-Origin-Embedder-Policy: require-corp`. No other page changes.
- **After deploy:** the boot log's crate line is unchanged. `/api/games` answers 404 for every
  profile until `gamesEnabled` is switched on in /admin → Oppsett → Spillrommet.
- **Not part of the deploy:** nothing on the kiosks. To play, each kiosk's browser must be logged
  in to RomM once as the kids' account, and a gamepad paired; both need the owner's OK.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.57`, `docker compose up -d`. The two keys can stay; 0.9.57
  ignores them.

## v0.9.57

Tagged 2026-12-17. The owner asked for it (2026-12-17). Fixes from a review of the whole project
(server crashes, her wall hanging, sleep timer, alarm, backup), and kinder studio and karaoke.
The studio and Synge stay **switched off**.

- **Routine: yes.** No schema migration (the store stays at v13), no compose change, no new or
  changed `.env` keys, no new outbound traffic.
- **Behaviour change:** `PUT /api/settings` answers 401 without the parent's login when it carries
  `videosEnabled`, `videoHours`, `studioGames`, `studioLight`, `studioMic`, `studioKnobs`,
  `ttsVoice` or `ttsSpeaker`. /admin sends its login already. A script that sets these needs
  `x-platebunken-pin`.
- **Backup:** written as `<name>.partial-<pid>` and renamed once checked; a leftover partial file
  is removed by the next run. The store opens with a 5 s busy timeout.
- **Storage:** his four newest chops are kept (about 0.7 MB each), not one.
- **After deploy:** the boot log's crate line is unchanged. /admin → Oppsett saves as before.
  `studioEnabled` stays off and Synge stays unticked.
- **Not part of the deploy:** nothing on the kiosks. The studio and karaoke changes have not been
  tried with the pad or a microphone yet.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.56`, `docker compose up -d`.

## v0.9.56

Tagged 2026-12-15. The owner asked for it (2026-12-15). Synge: karaoke on the older child's wall,
**switched off** until the owner turns it on in /admin. Evener voice effects in Syng med.

- **Routine: yes.** No schema migration (her recordings use v13's `studio_song`), no compose change,
  no new or changed `.env` keys, no new outbound traffic.
- **Storage:** at most about 26 MB of her recordings in the store, and so in each backup.
- **After deploy:** /admin, her profile, shows "Synge: karaoke på veggen hennes", unticked.
  `/api/synge` answers 404 for her until it is ticked.
- **Not part of the deploy:** the microphone on her kiosk needs the kiosk role with
  `kiosk_karaoke: true`, with the owner's OK.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.55`, `docker compose up -d`.

## v0.9.55

Tagged 2026-12-15. The owner asked for it (2026-12-15). His studio keeps what he makes (Syng med
songs, Bandet, kit per bank); /admin records letter sounds and his name's letters for Bokstavbandet;
the kit box no longer shifts the layout. All hidden while `studioEnabled` is off.

- **Routine: no** (schema migration).
- **Schema migration: yes, v13** (additive: three new tables, `studio_song`, `studio_state`,
  `studio_letter`, and one index; no existing row is touched). Take the usual backup first.
- No compose change, no new or changed `.env` keys, no new outbound traffic.
- **Storage:** at most about 13 MB of his recordings in the store (6 songs, 8 voice takes), plus
  29 short letter sounds (200 KB each at most).
- **After deploy:** the boot log shows the store at v13 and the crate line unchanged. /admin →
  Oppsett, his kiosk: with Bokstavbandet ticked, the letter-sound section shows. `studioEnabled`
  stays off.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.54`, `docker compose up -d`. 0.9.54 ignores the three new
  tables; to drop them, restore the pre-deploy backup instead.

## v0.9.54

Tagged 2026-12-15. The owner asked for it (2026-12-15). /admin: studio games can be chosen while the
studio is off; the record guard's unused "wait" mode removed.

- **Routine: yes.** No schema migration, no compose change, no new or changed `.env` keys, no new
  outbound traffic.
- **After deploy:** /admin → Oppsett, his kiosk: the game list shows with the studio off, with the
  hint that he sees none of them yet. `studioEnabled` stays off.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.53`, `docker compose up -d`.

## v0.9.53

Tagged 2026-12-15. The owner asked for it (2026-12-15). His Christmas studio: the full-screen games,
Syng med, Bandet, the learning games, more pad kits. All hidden while `studioEnabled` is off.

- **Routine: yes.** No schema migration, no compose change, no new or changed `.env` keys. The
  Dockerfile copies one more source file (the learning games' word list) into the image.
- **Outbound traffic:** nothing new. A new route `GET /api/studio/word` asks the existing Home
  Assistant Piper (the same HA URL and token as her notes) for one of a fixed list of 59 words, only
  on his kiosk with the studio and a learning game switched on, and keeps the audio in memory.
- **Settings:** stored `studioGames` ids from the first-round games are no longer known and drop
  out when read; nothing to do.
- **After deploy:** /admin → Studio lists Remiks, Papegøye, Kjempe og mus, Konsert, Syng med,
  Bandet, Telletromma, Bokstavbandet, its call mode and Premiere. `studioEnabled` stays off.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.52`, `docker compose up -d`.

## v0.9.52

Tagged 2026-12-14. The owner asked for it (2026-12-14). His video player: rewind, forward, scrubber.

- **Routine: yes.** Page only: no schema migration, no compose change, no `.env` keys, no new
  outbound traffic.
- **After deploy:** a video on kiosk-1 (with videos switched on) shows the controls on a tap.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.51`, `docker compose up -d`.

## v0.9.51

Tagged 2026-12-14. The owner asked for it (2026-12-14). /admin only: followed playlists shown first.

- **Routine: yes.** No schema migration, no compose change, no new or changed `.env` keys, no new
  outbound traffic.
- **After deploy:** /admin → Videoer lists "Platebunken Kiosk-1" under "Spillelister som følges".
- **Rollback:** `PLATEBUNKEN_TAG=0.9.50`, `docker compose up -d`.

## v0.9.50

Tagged 2026-12-14. The owner asked for it (2026-12-14). Imports stop waiting for Jellyfin; faster
conversion; better suggestions.

- **Routine: yes.** No schema migration, no compose change, no new or changed `.env` keys.
- **Jellyfin:** a read-only `GET /Items` (music videos, with paths) every 2 minutes while an import
  waits for Jellyfin; nothing else new. Never a library scan or refresh (owner: scans freeze it).
- **On start:** imports marked "Feilet" by 0.9.48–0.9.49 because Jellyfin had not found the file go
  back to "I Jellyfin" by themselves.
- **After deploy:** /admin → Videoer: anything waiting shows "Venter på Jellyfin" with
  "Sjekk Jellyfin nå". Logs: `docker compose logs platebunken | grep -E '\[video-import\]'`.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.49`, `docker compose up -d`. 0.9.49 would wait 10 minutes per
  waiting import again and mark them "Feilet"; nothing is lost.

## v0.9.49

Tagged 2026-12-14. The owner asked for it (2026-12-14). Video suggestions from his records, followed
YouTube playlists, Safari autoplay, a clearer Jellyfin message.

- **Routine: yes.** No schema migration, no compose change, no new or changed `.env` keys.
- **Store:** new settings only (`videoSuggestions`, `videoFollow`, `videoSkip`), no table.
- **Outbound traffic:** the same YouTube hosts as 0.9.48, from yt-dlp: searches on "Finn forslag",
  and an hourly read of each followed playlist (none until the parent links one).
- **After deploy:** /admin → Videoer shows "Spillelister som følges" and "Forslag fra platene hans".
  Logs: `docker compose logs platebunken | grep -E '\[video-suggest\]|\[video-import\]'`.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.48`, `docker compose up -d`. 0.9.48 ignores the new settings.

## v0.9.48

Tagged 2026-12-14. The owner asked for it (2026-12-14). Carries his music videos
(docs/plans/2026-12-13-music-videos.md), **switched off**: the owner turns them on in /admin →
Videoer for Christmas. Nothing runs without the keys below; with them and the switch off, his
screen is unchanged and his video routes answer 404.

- **Routine: no** (schema migration, new `.env` keys, compose change, new outbound traffic).
- **Schema migration: yes, v12** (additive: three new tables, `video_import`, `video_choice`,
  `video_watch`, and their indexes; no existing row is touched). Take the usual backup first.
- **New `.env` keys** (all optional; without the first five the feature is off and nothing changes):
  `JELLYFIN_URL` (the Jellyfin host's LAN address), `JELLYFIN_USER`, `JELLYFIN_PASSWORD` (Bitwarden
  `JELLYFIN_PLATEBUNKEN_PASSWORD`, through `push-env.sh`; the agent never sees it),
  `JELLYFIN_PLAYLIST_ID`, `VIDEO_PROFILE_ID` (kiosk-1's profile id). Defaults that need no line:
  `VIDEO_DIR=/videos`, `VIDEO_CACHE_DIR=/data/videos`. `YTDLP_BIN`/`FFMPEG_BIN` are for development
  only; leave them out.
- **Compose change:** the NAS folder for kiosk-1's videos as an NFSv3 docker volume, mounted
  read-write at `/videos` in the platebunken service (NFSv4 is refused by the NAS). Generic shape:

  ```yaml
  services:
    platebunken:
      volumes:
        # (the existing /data volume stays as it is)
        - videos-kiosk1:/videos
  volumes:
    videos-kiosk1:
      driver: local
      driver_opts:
        type: nfs
        o: "addr=<nas-ip>,nfsvers=3,nolock,rw"
        device: ":<export-path>"
  ```

  The container runs as `node` (uid 1000): that uid must be able to create and delete files in the
  export. Check once after deploy: `docker compose exec platebunken sh -c 'touch /videos/.pb && rm /videos/.pb'`.
  Converted copies, frames and 3-second preview clips go to `/data/videos` on the existing data
  volume (the docker host had about 12 GB free on 2026-12-13; frames and a clip are well under 1 MB
  a video); nothing new to mount for that.
- **New outbound traffic:** YouTube and its media hosts (`www.youtube.com`, `*.googlevideo.com`,
  `i.ytimg.com`) over HTTPS, from yt-dlp, only when the parent imports in /admin; the Jellyfin host on
  the LAN (HTTP to its port: login, the playlist, images, and the video stream the server proxies).
  The image build itself now fetches yt-dlp from `github.com` releases (checksummed).
- **Image:** gains ffmpeg (Alpine package) and yt-dlp 2026.12.06 (official `yt-dlp_musllinux` /
  `_aarch64` build, SHA-256 pinned in the Dockerfile). Larger image (ffmpeg's libraries).
- **Behaviour on deploy:** with the keys unset, nothing changes and the boot log says
  `videos   off (…)`. With them set, the boot log says `videos   his music videos from a Jellyfin
  playlist …`, the playlist syncs at once and every 5 minutes, frames are made for anything on it,
  and /admin on his kiosk's page gains the "Videoer" tab. His kiosk shows nothing new until the
  parent ticks "Videoer på kiosk-1" (`videosEnabled`, default off).
- **After deploy:** /admin → Videoer shows the playlist and `yt-dlp 2026.12.06`; "Synk nå" says how
  many. Paste one short test link and watch it go Venter → Henter → I Jellyfin → Til godkjenning,
  with its frames; approving it puts it on the list. Leave "Videoer på kiosk-1" off. Logs:
  `docker compose logs platebunken | grep -E '\[videos\]|\[video-import\]'`.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.47`, `docker compose up -d`. 0.9.47 opens a v12 store as is
  (`migrate` applies only migrations past `user_version`, and v12 is ahead of its list, so it applies
  none) and never reads the three new tables; it ignores the unknown settings `videosEnabled` and
  `videoHours`. The `/videos` mount can stay; nothing reads it. Files
  imported meanwhile stay on the NAS and in Jellyfin.

## v0.9.47

Tagged 2026-12-13. The owner asked for it (2026-12-13). Carries chat, off for her (docs/plans/2026-12-12-kiosk-chat.md).

- **Routine: no.**
- **Schema migration: yes, v11** (additive: `chat_contact`, `chat_preset`, `chat_message`,
  `chat_recent`, `chat_todo`, `chat_enrol`, `chat_event`, with triggers). Take the usual backup first.
- **New `.env` key: `TELEGRAM_BOT_TOKEN` (optional).** Empty: no Telegram, and the parent writes
  from /admin only. When the owner has made the bot (BotFather, `/setjoingroups` off, no
  description or picture naming anyone), the token goes into Bitwarden `mgmt` and reaches `.env`
  through `push-env.sh`. The agent never sees it.
- **New outbound traffic: `api.telegram.org`** (HTTPS long poll, `getUpdates`, 50 s at a time;
  `sendMessage`), only when the token is set. No inbound port, no webhook.
- **Behaviour on deploy:** chat is **off** for her (`chatEnabled`, per profile, off by default).
  Her wall shows Pappa's messages where the note was; today's note, if any, moves into his thread
  once. /admin → I dag writes to her as before.
- **Before chat is turned on (step 5 of the plan, needs the owner's go):**
  1. `docker compose exec platebunken pb chat device <her profile id>`; it prints a secret once.
  2. Put it in kiosk-2's gitignored host_vars as `kiosk_device_secret`, and run the kiosk role
     for kiosk-2 (`--tags kiosk`). Not done by the agent. The launch URL gains `&device=…`.
  3. /admin → Meldinger → tick "Chat på veggen hennes".
- **After deploy:** /admin → her Meldinger shows Pappa, her six starting presets and any note
  moved over. Check `docker compose logs platebunken | grep telegram` once a token is set.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.46`, `docker compose up -d`. 0.9.46 opens a v11 store as is
  (`migrate` applies nothing when user_version is ahead) and never reads the new tables. Messages
  written meanwhile stay in them; the moved note does not go back to the note box.

## v0.9.46

Tagged 2026-12-13. The owner asked for it (2026-12-13). Brings the globe room, Verden rundt, hidden.

- **Routine: yes** — no schema migration (the new `firstAt` per list lives in the existing
  `chartLists` row of `setting`), no compose change, no `.env` change. New child route
  `GET /api/world` (her wall only, read-only towards MA); `/api/review/charts` takes `?profile=`
  and says per list how many records pass her filter.
- **More of the same outbound traffic:** `rss.marketingtools.apple.com` and `itunes.apple.com/lookup`
  for 40 countries instead of 7 (one feed request per country a week). **More writes to Music
  Assistant of the same kind:** 33 more library playlists ("Topp 50 <land>"), made by the server
  and rewritten weekly. No new hosts.
- **Released hidden.** Verden rundt is off for every profile (per-profile setting `verdenEnabled`,
  default off): no door, V does nothing, `/api/world` answers 404.
- **After deploy:** the 33 new lists are made over the coming week, about six a day (each about
  20 s); /admin shows each one's first day. "Lag listene som står for tur nå" makes only the lists
  that are due, and "Lag på nytt" on a list makes that one; neither moves a list to another weekday.
  Then, to measure: /admin → her Oppsett → tick "Verden rundt på veggen hennes", open it on kiosk 2
  (V) for five minutes and read the frame rate while the globe turns (plan §3 step 2), then untick
  it again. Under about 20 fps: set `SWAY_DEG` to 0 in `verdenData.ts` (the globe then rests still
  between turns) before turning it on for her.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.45`, `docker compose up -d`. The extra playlists stay in MA, but
  0.9.45 drops the new countries' state from the `chartLists` row the next time it saves a list, so
  rolling forward again later makes their playlists anew (the old ones would then be duplicates in
  MA's library to delete by hand).

## v0.9.45

Tagged 2026-12-12. The owner asked for it (2026-12-12).

- **Routine: yes** — a fix only: songs in our chart playlists take their looked-up album's uri, so
  Topplista and the "Lister" crates fill again. No schema migration, compose or `.env` change.
- **After deploy:** nothing to do; her shop refills on the next playlist refresh (at start).
- **Rollback:** `PLATEBUNKEN_TAG=0.9.44`, `docker compose up -d` (Topplista and Lister empty again).

## v0.9.44

Tagged 2026-12-12. The owner asked for it (2026-12-12).

- **Routine: yes** — no schema migration (the lists' state is one row in `setting`, key
  `chartLists`), no compose or `.env` change.
- **New outbound traffic:** `rss.marketingtools.apple.com` (one request per country a week) and
  `itunes.apple.com/lookup` (Korea's and Japan's lists). **New writes to Music Assistant:** seven
  playlists in its library, made by the server and rewritten weekly (`create_playlist`,
  `add_playlist_tracks`, `remove_playlist_tracks`); nothing else in MA is touched.
- **After deploy:** the lists are made three minutes after start (about 20 s each). Then, in
  /admin → her Oppsett: Topp 50 Norge "Bruk som Topplista", the others "Legg i butikken".
- **Rollback:** `PLATEBUNKEN_TAG=0.9.43`, `docker compose up -d`. The playlists stay in MA and her
  shop keeps showing them; they are just no longer renewed.

## v0.9.43

Tagged 2026-12-12. The owner asked for it (2026-12-12).

- **Routine: yes** — the playlist limit becomes a guard of 50 (was 12); her playlists in /admin
  (new parent routes `/api/review/playlists`, `/search`, `/preview`, all behind the /admin login);
  headings, "Nytt!" and most-used order in her shop; "Spilt N dager" tiles (new child route
  `/api/played-often`, read-only, from `listen`); "Syng med". No schema migration (headings are kept
  in the existing `wall.playlists` setting), compose or `.env` change.
- **After deploy:** set her playlists' order and headings in /admin → her Oppsett.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.42`, `docker compose up -d`. 0.9.42 reads a longer list and
  shows the first twelve.

## v0.9.42

Tagged 2026-12-12. The owner asked for it (2026-12-12).

- **Routine: yes** — a limit raised (8 → 12 playlists per profile). No schema migration, compose or `.env` change.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.41`, `docker compose up -d`. 0.9.41 reads a list of more than
  eight and shows the first eight.

## v0.9.41

Tagged 2026-12-12. The owner said go (2026-12-12).

- **Routine: yes** — UI only (her wall and Platebutikken). No schema migration, compose or `.env` change.
- **Kiosk 2:** after the deploy its Chromium is restarted; its playbook also moves it from device
  scale 2 to 1.5 (1707×960), the owner's choice of 2026-12-12 (host_vars, not in this repo).
- **Rollback:** `PLATEBUNKEN_TAG=0.9.40`, `docker compose up -d`.

## v0.9.40

Tagged 2026-12-11. The owner said go for this release, its migration and keeping clips on the
server (2026-12-11). **v0.9.39 is the same code, tagged without these notes and with
package.json still at 0.9.38: never deploy v0.9.39.**

- **Routine: no** — schema migration **v10** (one additive table, `studio_clip`). No compose or
  `.env` change.
- **What it stores:** his clips — a few seconds each of the record's own audio from the kiosk's
  tape, mono s16, at most 12 (about 0.7 MB each, so under 10 MB). Never shared or put in the
  crate; served only to his kiosk; the parent clears them in /admin. Backups contain them.
- **Compose changes:** none. **`.env` keys:** none. **Schema migration:** yes, v10.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.38`, `docker compose up -d`. 0.9.38 runs on a v10 store and
  ignores the table (migrations it does not know are left alone).

## v0.9.39

Not deployed: see v0.9.40.

## v0.9.38

Tagged 2026-12-11.

- **Routine: yes**, by the rule: no compose, `.env` or schema change. The page only: more studio
  kits (static CC0 samples, about 3.6 MB more under /studio/samples, fetched only with the studio
  on), the JP-1's › and pressure, the mix on knob bank 2.
- **Compose changes:** none. **`.env` keys:** none. **Schema migration:** none.
- **After the deploy:** kiosk-1's page picks it up at its next reload.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.37`, `docker compose up -d`.

## v0.9.37

Tagged 2026-12-11.

- **Routine: yes**, by the rule: no compose, `.env` or schema change. The studio screen gains the
  mix (pads against the record), stored as the setting `studioMix` in the existing settings row.
- **Compose changes:** none. **`.env` keys:** none. **Schema migration:** none.
- **After the deploy:** kiosk-1's page picks it up at its next reload.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.36`, `docker compose up -d`. An older image ignores `studioMix`.

## v0.9.36

Tagged 2026-12-11.

- **Routine: yes**, by the rule: no compose, `.env` or schema change. The page only: the studio's
  sound follows the speaker's volume (and his ceiling), as the record does.
- **Compose changes:** none. **`.env` keys:** none. **Schema migration:** none.
- **After the deploy:** kiosk-1's page picks it up at its next reload.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.35`, `docker compose up -d`.

## v0.9.35

Tagged 2026-12-11.

- **Routine: yes**, by the rule: no compose, `.env` or schema change. /admin only: his Oppsett
  names his profile (it showed hers in a browser carrying her `pb_profile` cookie), and her alarm
  card hides on his tab.
- **Compose changes:** none. **`.env` keys:** none. **Schema migration:** none.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.34`, `docker compose up -d`.

## v0.9.34

Tagged 2026-12-11. The studio (plan §2c, §9), behind `studioEnabled`, which is **off**: nothing
changes for either child until the parent turns it on in /admin. The owner said go for this
release, its migration and the kiosk-1 part on 2026-12-11.

- **Routine: no** — it has a schema migration, and the kiosk part needs the owner's go.

- **Compose changes:** none. **`.env` keys:** none. **Schema migration: yes, v9** (`studio_chop`,
  `studio_track`; additive, two new tables). v8 is main's `wall_shelf`, already live since 0.9.24;
  the studio's tables were renumbered from v8 to v9 when main was merged in. A dev database that
  ran this branch before the merge (at its old v8) must be deleted or reseeded. Two new settings
  (`studioMic`, `studioKnobs`) live in the existing settings rows.
- **The studio's child routes answer only the default profile** (404 for any other); the
  parent's `/api/studio/admin*` is unchanged.
- **New routes:** `POST /api/studio/monitor` (the kiosk's report) and
  `GET /api/studio/admin/monitor` (the parent's login). In memory only.
- **Kiosk (Ansible, owner's go, `--check --diff` first), only on the kiosk that gets the studio:**
  1. In that kiosk's vars: `audio_stack: pipewire` and `kiosk_studio: true`. Both must be in
     `group_vars`/`host_vars`, not left to role defaults.
  2. Apply `--tags audio,kiosk`. The audio role writes
     `/etc/wireplumber/wireplumber.conf.d/50-platebunken-studio.conf` (WirePlumber's ALSA MIDI
     monitor off) and restarts WirePlumber, so the sound drops out for a moment. The kiosk role
     installs the new `platebunken-studio.py` and restarts it.
  3. Check: `journalctl -u platebunken-studio` names every cable of each device and does not say
     "something else holds the rest"; `wpctl status` shows no `Midi-Bridge`; in /admin → Oppsett →
     Studio the monitor lists the cables and shows a line per pad hit.
  4. `kiosk_audio_buffer_size` stays unset until the latency has been measured.
- **Rollback (server):** `PLATEBUNKEN_TAG=0.9.33`, `docker compose up -d`. The v9 tables are
  additive; 0.9.33 runs on a v9 store and ignores them (no restore needed).
- **Rollback (kiosk):** `kiosk_studio: false` and apply `--tags audio,kiosk`: the helper and the
  WirePlumber drop-in are removed. `audio_stack: alsa` undoes the PipeWire switch as before.
## v0.9.33

Tagged 2026-12-06.

- **Routine: yes**, by the rule: no compose, `.env` or schema change. A mood in her room light can
  be an HA scene (`scene.turn_on` with the same token; the mood is stored in the existing
  `light.parent` key).
- **Compose changes:** none. **`.env` keys:** none. **Schema migration:** none.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.32`, `docker compose up -d`. An older image drops a scene mood from
  her list when it reads it (the other moods stay).

## v0.9.32

Tagged 2026-12-05. Her room light (plan §10, docs/ROOM-LIGHT.md).

- **Routine: yes**, by the rule: no compose, `.env` or schema change. The parent's light setup is
  a new `profile_setting` key (`light.parent`), written only from /admin; nothing to migrate.
- **`.env` keys:** none new. It uses `HA_URL` and `PLATEBUNKEN_HA_TOKEN`, which are already set.
  Checked 2026-12-05 against HA 2026.11.3: that non-admin token may call `light.turn_on` /
  `light.turn_off` and subscribe to light state over HA's websocket.
- **New outbound:** one long-lived websocket from the server to HA (`/api/websocket`), opened
  only once a wall has lights chosen in /admin. It reconnects with back-off and is never in the
  play path.
- **MQTT:** her device gains `Lysstyring`, `Fest tillatt` and `Lys` once she has lights; the
  bridge subscribes to `platebunken/+/light/set/+`. If the broker ACL for `platebunken/#` is
  narrowed later, include that topic.
- **After the deploy:** nothing changes until the owner picks her lights in /admin. Then her
  wall shows the bulb; try on/off once while someone is in the room.
- **Compose changes:** none. **`.env` keys:** none. **Schema migration:** none.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.31`, `docker compose up -d`. The stored `light.parent` key is
  ignored by older images.

## v0.9.31

Tagged 2026-12-05.

- **Routine: yes**, by the rule: no compose, `.env` or schema change. Her wall's page only (the
  weather window moves: clouds crossing, birds, a shooting star, a sweeping second hand).
- **Compose changes:** none. **`.env` keys:** none. **Schema migration:** none.
- **After the deploy, without a sound:** kiosk 2's page picks it up at its next reload.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.30`, `docker compose up -d`. Nothing is stored differently.

## v0.9.30

Tagged 2026-12-05.

- **Routine: yes**, by the rule: no compose, `.env` or schema change.
  - Her wall's page: the screen saver is a weather window with "Hva skjer i dag?", it starts
    after 5 minutes, and temperatures say °C.
  - Server: NRK stations get NRK's own channel pictures (`src/server/nrkArt.ts`).
- **Compose changes:** none. **`.env` keys:** none. **Schema migration:** none.
- **New on the host, made by the server itself:** a folder `/data/nrk/` (inside the existing
  data volume) holding a few NRK channel pictures and a small JSON each.
- **New outbound HTTPS:** `psapi.nrk.no` (channel metadata) and `gfx.nrk.no` (the pictures),
  at most once a day per channel, the same way the server already calls other public services.
- **Music Assistant / Home Assistant:** nothing new.
- **After the deploy, without a sound:**
  - `GET /api/listen-shelves` with her profile: NRK items carry `brand`.
  - `/data/nrk/` fills after the first request.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.29`, `docker compose up -d`. Nothing is stored differently.
  `/data/nrk/` can stay; the old image ignores it.

## v0.9.29

Tagged 2026-12-05.

- **Routine: yes**, by the rule: no compose, `.env` or schema change. Her wall's page only (one CSS
  rule: the listening scene's song words stay hidden unless she asked for them).
- **Compose changes:** none. **`.env` keys:** none. **Schema migration:** none.
- **Music Assistant / Home Assistant:** nothing new.
- **Kiosks:** the touchpad changes in this tag's commits (tap to click, kiosk 2's pointer speed)
  are already applied to both kiosks by Ansible; nothing to do in the deploy.
- **After the deploy, without a sound:** kiosk 2's page picks it up at its next reload.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.28`, `docker compose up -d`. Nothing is stored differently.

## v0.9.28

Tagged 2026-12-05.

- **Routine: yes**, by the rule: no compose, `.env` or schema change. Her wall's page only (a
  screen saver in the wall's resting scene). No server code changes.
- **Compose changes:** none. **`.env` keys:** none. **Schema migration:** none.
- **Music Assistant / Home Assistant:** nothing new.
- **After the deploy, without a sound:** kiosk 2's page picks up the new bundle at its next
  reload. After a minute untouched with nothing playing, her covers drift over a dark room with
  the time and the weather in a lower corner; a key wakes the wall. 10 minutes untouched, the
  screen turns off (the kiosk's own setting, 0.9.27).
- **Rollback:** `PLATEBUNKEN_TAG=0.9.27`, `docker compose up -d`. Nothing is stored differently.

## v0.9.27

Tagged 2026-12-05.

- **Routine: yes**, by the rule: no compose, `.env` or schema change. Her wall's page only
  (Platebutikken draws less; the silk pauses under the shop). No server code changes.
- **Compose changes:** none. **`.env` keys:** none. **Schema migration:** none.
- **Music Assistant / Home Assistant:** nothing new.
- **After the deploy, without a sound:** kiosk 2's page picks up the new bundle at its next
  reload. Open Platebutikken and flip: the sleeve in front, two or three on each side, and the
  record's info look as before.
- **Kiosks (Ansible, already applied to both on 2026-12-05, not part of the image):** the screen
  now really turns off after `kiosk_screensaver_seconds` (xfce4-power-manager owns DPMS; X's own
  blank is off). A role run writes the XML for the next login; on a running session xfpm only
  applies the timer after a value changes (seen on both kiosks).
- **Rollback:** `PLATEBUNKEN_TAG=0.9.26`, `docker compose up -d`. Nothing is stored differently.

## v0.9.26

Tagged 2026-12-04.

- **Routine: yes**, by the rule: no compose, `.env` or schema change. Server code (the week
  sensor's ranking, card sets, one HA state word) and her wall's page (a record's story line).
- **Compose changes:** none. **`.env` keys:** none. **Schema migration:** none.
- **Music Assistant:** nothing new is asked. Card sets kept from before are filtered on read, so
  no cache has to be cleared.
- **Home Assistant:** no new entity or topic. `sensor.<profile>_ukens_musikk`'s `most_played`
  entries gain `minutes` and are ordered by it; `sensor.<wall>_min_topp_10` reads "Ingen ennå"
  instead of unknown while her list is empty.
- **After the deploy, without a sound:**
  - `GET /api/cards` with her profile: Michael Jackson's set has one Thriller (hers, Thriller 25)
    and no "Songs From The Motion Picture".
  - in HA, Ukens musikk's `most_played` has `minutes`, and his list no longer starts with the
    record pressed most.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.25`, `docker compose up -d`. Nothing is stored differently.

## v0.9.25

Tagged 2026-12-04.

- **Routine: yes**, by the rule: no compose, `.env` or schema change. Server code (two read/write
  routes for her profile, a CLI option, two HA entities, a title rule for record labels) and her
  wall's page. Everything new is kept in `profile_setting` rows that already exist as a table:
  `wall.onboarding`, `wall.starter` (her profile) and `ha.week` (each profile).
- **Compose changes:** none. **`.env` keys:** none. **Schema migration:** none.
- **Music Assistant:** no new kind of command. The starter pack reads what Topplista and her rows
  already keep, or with a parent's shortlist one `music/item_by_uri` per record through the album
  lookup's lane (kept a day). HA's Radio uses her play path (`players/cmd/volume_set`, then
  `player_queues/play_media` for the station, or `players/cmd/pause` for "Av"), and names its
  options from her shelf's last resolution (`music/item_by_uri` per station, at most once a
  minute, only after the shelf changed). Ukens musikk reads the store only.
- **Home Assistant / the broker** (retained, published on change):
  - new entities (the device's name is the profile's label; likely ids):
    - every profile: sensor **Ukens musikk**, `sensor.<profile slug>_ukens_musikk`
      (state topic `platebunken/<profile>/week/state`, about 1–8 KB);
    - her wall: select **Radio**, `select.<wall slug>_radio`
      (state topic `platebunken/<profile>/radio/state`, options her stations and "Av").
  - **new subscription: `platebunken/+/radio/set`** (payload: the option's text exactly). If the
    broker limits `platebunken-mqtt` by topic it needs read on it (it already has
    `platebunken/#` if set up as for v0.9.19); with a narrower list the boot log says
    `[mqtt] the broker refused a subscription` and Radio does nothing.
  - **Choosing a station in HA plays music in her room.** Do not test Radio as a check.
- **For the parent (optional):** `pb profile <wall id> --starter add qobuz://album/<id>` to choose
  the pack's records (up to 16); with none it offers Topplista's and her rows' first LPs.
- **After the deploy, without a sound:**
  - `GET /api/onboarding` with her profile: `{"ok":true,"shopSeen":false,"starter":true}` (until
    she has been in the shop); with her brother's: 403.
  - `GET /api/starter` with her profile: `offer` true and up to 12 records, none on her wall,
    none explicit. Do not POST it: that pins records to her wall.
  - in HA → MQTT, both devices have Ukens musikk with a number and `last_week`; her device has
    Radio with her stations and "Av", showing "Av" while nothing of the radio plays.
  - `GET /api/cards`: no "Essential" or "Number Ones" in a set, no Super Deluxe twin of a
    record she owns.
  - kiosk-2 reloads: the invitation stands under Platebutikken. Do not press B on her behalf:
    the round is hers once.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.24`, `docker compose up -d`. The new `profile_setting` rows
  and retained topics stay and harm nothing; the two HA entities then show as unavailable.

## v0.9.24

Tagged 2026-12-04.

- **Routine: yes**, by the rule: no compose, `.env` or schema change. Server code (one new read
  route for her profile, a `kind` field on album answers and HA list attributes, LP-only card
  sets) and her wall's page.
- **Compose changes:** none. **`.env` keys:** none. **Schema migration:** none.
- **Music Assistant:** no new kind of command (`music/item_by_uri` and
  `music/albums/album_tracks` are both already used), all read-only and through the album
  lookup's one lane, never two at once from this:
  - Samlekort: per artist, at most 24 more `item_by_uri` (one per release title) on top of the
    2 commands it already sent, each answer kept a day and shared with the rows. A cold wall of
    40 artists is at most about 1040 one-at-a-time reads, spread over the page's polls (3
    artists per request); cards show "pending" longer on the first load after the deploy.
  - A record's page: one `album_tracks` when she opens a record that is not on her wall, kept a
    day. Nothing for labels: they come from kept answers and track counts.
- **Home Assistant:** no new entity or topic. The Topplista, Spillelister and Min topp 10
  attributes gain `kind` per record; Samlekort's `total` now counts LPs only, so a card's numbers
  may drop on dashboards. Sizes stay within the tested limits.
- **After the deploy, without a sound:**
  - `GET /api/crate` for her profile: albums carry `kind`.
  - `GET /api/album-tracks?uri=<a record on her wall>` with her profile: its songs; with her
    brother's profile: 403. A uri she was never shown: `{"tracks":null,...}`.
  - `GET /api/cards` after a few refreshes: sets without singles or compilations; `extras` lists
    her own non-LPs.
  - kiosk-2 reloads with the new page: a sleeve opens its page with the songs and nothing starts;
    the footer bar opens the playing record with its song highlighted.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.23`, `docker compose up -d`. Nothing stored changed.

## v0.9.23

Tagged 2026-12-04.

- **Routine: yes.** No compose, `.env` or schema change, no new MA command or HA entity: one
  comparison in the shared album lookup (`src/server/albumLookup.ts`).
- **After the deploy, without a sound:** `GET /api/cards` for her profile: a card for a record
  pinned with a domain uri (`qobuz://album/…`) gets a set and a `total` within a few refreshes
  (the old "not found" was in memory only and goes with the restart).
- **Rollback:** `PLATEBUNKEN_TAG=0.9.22`, `docker compose up -d`. Nothing to clear.

## v0.9.22

Tagged 2026-12-04.

- **Routine: yes**, by the rule: no compose, `.env` or schema change. Server code (three new
  read routes for her profile, an optional field on `/api/pin`, two HA sensors) and her wall's
  page.
- **Compose changes:** none. **`.env` keys:** none. **Schema migration:** none. Stories and her
  top 10 live in two new `profile_setting` rows (`wall.found`, `wall.top10`), written only by
  `/api/pin`, `/api/unpin` and `/api/top10`, and unreachable from the settings routes.
- **Music Assistant, new read-only commands:** `music/artists/artist_albums` (Samlekort's sets),
  plus `music/item_by_uri` for the artist of a record on her wall (usually already kept by the
  shared album lookup). Both through the album lookup's one lane: never two commands in MA at
  once from this. A set is kept a day ("MA does not know" 3 h, "MA could not be asked" 5 min).
  Rate: at most 3 artists started per `/api/cards` request, in the background (a request never
  waits on MA); the page asks again every 12 s while sets are pending, at most 30 times, and
  otherwise every 15 minutes. A cold wall of N artists costs at most 2N commands, spread over
  about N/3 requests; after that about 2N a day. Home Assistant never causes a command.
- **Home Assistant:** two new entities on the wall's device, found by discovery after the
  restart: `sensor.<wall slug>_samlekort` (state = cards) and `sensor.<wall slug>_min_topp_10`
  (state = her number 1). New retained topics `platebunken/<id>/cards/state` and
  `.../top10/state`. Topplista and Spillelister are unchanged (still computed from the kept
  lists): a dashboard card that shows them keeps working, though the rows are no longer on her
  wall but in the shop.
- **After the deploy, without a sound:**
  - `GET /api/cards`, `/api/found` and `/api/top10` with her profile answer 200; with her
    brother's, 403.
  - `GET /api/chart` and `/api/playlists` answer as before (the shop's crates).
  - her wall (kiosk-2) reloads with the new page: no Topplista or playlist rows on the wall;
    "Du eier N plater", Samlekort and Platebutikken in the header; "Min topp 10" under Mine
    sanger (empty: one line saying R).
  - in HA, the wall's device shows Samlekort (the number of artists on her wall) and Min topp 10
    (unknown until she ranks something). Samlekort's totals fill in as she opens the binder.
- **Rollback:** the previous tag. The two new `profile_setting` rows are ignored by 0.9.21; a
  pin's `from` is ignored too. The two HA entities stay in HA as unavailable until removed.

## v0.9.21

Tagged 2026-12-04.

- **Routine: yes**, by the rule: no compose, `.env` or schema change. Server code (one new CLI
  verb, row names in an existing setting) and her wall's page.
- **Compose changes:** none. **`.env` keys:** none. **Schema migration:** none. Row names live
  in the existing `wall.playlists` `profile_setting` row; album blocks in the existing `block`
  table (kind `album`, as /admin has always written).
- **Music Assistant:** nothing new from the server. `pb block album <uri>` asks
  `music/item_by_uri` (read-only) once, and only when the parent runs it with a uri that is not
  in the store.
- **Home Assistant:** no new entity or topic. A named row's `name` attribute on the Spillelister
  sensor is the parent's name instead of Qobuz's.
- **After the deploy, without a sound:**
  - `GET /api/playlists` with her profile answers 200 with the same rows and names as before
    (no row has a name yet); with her brother's, 403.
  - `docker compose exec platebunken pb profile <her profile id> --playlist list` lists the same
    playlists as before, unchanged.
  - `docker compose exec platebunken pb block list` lists the block list (/admin's blocks).
  - her wall (kiosk-2) reloads with the new page: Mine sanger first under the wall.
- **For the parent, any time after the deploy, no restart:**
  - a row name: `pb profile <her profile id> --playlist name qobuz://playlist/<id> "Rolige sanger"`;
    back to Qobuz's: `... --playlist name qobuz://playlist/<id> --clear`. Her wall shows it at
    its next playlist refresh (ten minutes) or reload.
  - hide one record whose cover is not for her: open it on Qobuz or in MA, take its uri, and
    `docker compose exec platebunken pb block album qobuz://album/<id>`. It is gone from every
    row, search and Mer fra on the next load, for both children; the artist's other records
    stay. `pb unblock album qobuz://album/<id>` undoes it; it also shows in /admin → Uke if she
    played it.
- **Rollback:** the previous tag. Caveat: 0.9.20 does not read a named row (`{uri, name}`) and
  would leave that playlist off her wall until it is added again. Before rolling back, run
  `--playlist name <uri> --clear` for each named row (or re-add them after). Album blocks are
  read by 0.9.20 as they are.

## v0.9.20

Tagged 2026-12-04.

- **Routine: yes**, by the rule (no compose, `.env` or schema change). One thing to say in the
  request: the server uses `music/item_by_uri` for a playlist uri (its name), where it used it
  for albums before. It is a read; let the owner decide.
- **Compose changes:** none. **`.env` keys:** none. **Schema migration:** none (her playlists
  are a `profile_setting` row, `wall.playlists`, like the chart's playlist).
- **Music Assistant:** read-only commands only, for her kiosk only, and nothing until a parent
  adds a playlist. Never `play_media` from any of this.
  - per playlist, at most once every three hours (every ten minutes after a failure):
    `music/item_by_uri` with the playlist's uri (its name) and
    `music/playlists/playlist_tracks` (`item_id`, `provider_instance_id_or_domain`; the first
    48 songs are used).
  - per album not already kept: `music/item_by_uri` with the album's uri, at most 32 per
    playlist. Albums are kept a day and shared with Topplista and "Mer fra", so a refresh with
    nothing new on the playlists is two commands per playlist; the first one after the deploy
    with 8 playlists is at most 16 + 256 lookups, once.
  - everything above runs one command at a time: one playlist after another, one album after
    another. A timeout stops the refresh and the next lookup waits for MA's late answer, so a
    hung MA holds at most one of these. The play lane is not touched.
  - "Mer fra" on a record's page: `music/item_by_uri` for that album (usually already kept) and
    `music/artists/artist_albums`, which search already sends, only when she presses it.
- **What changes on the broker** (retained, published only on change; no new subscription):
  - `homeassistant/device/platebunken_<wall profile>/config`: two more components (30 for a
    wall). Her brother's device is unchanged.
  - new state topics: `platebunken/<wall profile>/chart/state` and
    `platebunken/<wall profile>/playlists/state` (under `platebunken/#`, as 0.9.19 asked).
- **New entities** (wall only): `sensor.<wall slug>_topplista` (Topplista),
  `sensor.<wall slug>_spillelister` (Spillelister). They read the server's kept lists and never
  ask MA: empty until her wall has loaded its lists after the restart.
- **After the deploy, without a sound:**
  - `GET /api/playlists` with her profile answers 200 `{"rows":[]}` (no playlists yet); with her
    brother's, 403. `GET /api/chart` as before.
  - in HA → MQTT, her device has Topplista and Spillelister; his does not.
- **To add playlists (the parent, any time after the deploy, no restart):**
  `docker compose exec platebunken pb profile <her profile id> --playlist add qobuz://playlist/<id>`
  (the uri as for `--chart`, docs/research/20-qobuz-charts.md). `--playlist list` shows the
  order; `--playlist move <uri> 1` puts one on top; `--playlist remove <uri>` and
  `--playlist clear` take them away. Her wall shows a new playlist at its next refresh (ten
  minutes) or reload.
- **Rollback:** the previous tag. The `wall.playlists` setting stays and is ignored; the two
  retained topics stay on the broker and harm nothing.

## v0.9.19

Tagged 2026-12-04.

- **Routine: yes**, by the rule (no compose, `.env` or schema change). Two things to say in the
  request, both about Home Assistant's broker and neither about the server's host:
  - the server publishes to, and subscribes on, MQTT topics it did not use before (below). If
    the broker limits `platebunken-mqtt` by topic, it needs read and write on `platebunken/#`
    (today it needs at least `platebunken/+/alarm/#` and `platebunken/status`). With a narrower
    list the new entities stay unknown and the boot log says
    `[mqtt] the broker refused a subscription (check the user's ACL)`; the alarm clock is not
    affected.
  - Home Assistant fetches the cover image itself, from Music Assistant, at the address the
    server uses (`MA_HOST`:`MA_PORT`). If that name does not resolve from Home Assistant, the
    image entity stays empty and everything else works.
- **Compose changes:** none. **`.env` keys:** none. **Schema migration:** none (everything is
  read from tables and settings that exist; the kiosk reports are in memory, as before).
- **Music Assistant:** no new command. The two sleep-timer buttons call what the moon on her
  wall calls (`players/cmd/volume_set` and `players/cmd/pause` at the end of a running timer,
  as today). Nothing in this release can start playback.
- **What changes on the broker** (all retained, published only on change):
  - `homeassistant/device/platebunken_<profile>/config`: the same topic, more components (9
    before; now 24, and 28 for a wall). `homeassistant/device/platebunken_server/config`: one
    more component. The existing entities keep their `unique_id`, so nothing is renamed.
  - new state topics: `platebunken/<profile>/room/state`, `platebunken/<profile>/kiosk/state`,
    `platebunken/<profile>/played/state`, `platebunken/<profile>/played/cover` (a URL, only
    once something has been played) and `platebunken/server/review`.
  - new subscription: `platebunken/+/sleep/set/+` (`start` and `cancel`, payload `PRESS`),
    acted on only for a profile whose kiosk has the sleep timer.
- **New entities** (names; Home Assistant makes the entity id from the device's name and these):
  - per profile: sensor Maks volum, Sist spilt, Spilt i dag; image Sist spilt omslag;
    binary_sensor Kiosk, Kiosk strøm, Kiosk lader, Kiosk trenger omstart; sensor Kiosk batteri,
    Kiosk batterihelse, Kiosk sist meldt, Kiosk sist oppdatert, Kiosk ventende oppdateringer,
    Kiosk siste frys, Kiosk frys siste 7 dager.
  - for a wall also: sensor Sovetimer, Sovetimer slutter; button Start sovetimer, Avbryt
    sovetimer.
  - on the server's device: sensor Venter på godkjenning.
- **After the deploy, without a sound** (do not press Start sovetimer while a child listens:
  it makes the record that is on the last one):
  - the boot log says `ha  the alarm, rooms and kiosks over MQTT` (the words changed), then
    `[mqtt] connected to …`, and no `refused a subscription`.
  - in HA → MQTT, each profile's device has the new entities; `Venter på godkjenning` shows
    the number the boot log's `… in the review queue` and `/metrics` say; `Maks volum` shows each room's ceiling.
  - the kiosk entities are unknown until each kiosk's next report, at most 15 minutes. After
    that `Kiosk` is on and `Kiosk sist meldt` is recent.
  - `Sist spilt` shows the last record from the play log at once (no play needed), and the
    image shows its cover. An empty image with a filled `Sist spilt`: see the second point at
    the top.
- **Rollback:** the previous tag. The retained messages on the new topics stay on the broker
  and harm nothing; the new entities then show as unavailable or stale and can be deleted in
  Home Assistant. To clear a topic, publish an empty retained message to it.

## v0.9.18

Tagged 2026-12-03.

- **Routine: yes**, by the rule (no compose, `.env` or schema change), with one thing to know:
  the server sends two Music Assistant commands it did not send before (below). Both are
  reads. Say so in the request and let the owner decide.
- **Compose changes:** none. **`.env` keys:** none. **Schema migration:** none (the parent's
  choice of playlist is a `profile_setting` row, like the listening shelves).
- **Music Assistant:** two new commands, for her kiosk only, at most once every three hours
  (every ten minutes while MA gives no list):
  - `music/recommendations/items` (`provider: "qobuz"`, `item_id: "most_streamed"`). On MA
    2.10.x Qobuz has no such row and MA answers an empty list: her wall then shows no
    Topplista row, which is correct. From MA 2.11 it answers Qobuz's most-streamed albums.
  - `music/playlists/playlist_tracks` (`item_id`, `provider_instance_id_or_domain`), only when
    a parent has chosen a playlist, followed by `music/item_by_uri` for each song's album (at
    most 40).
  Both were read from MA's source at 2.10.15 and 2.11.0b14, not run against the household's
  server. The MA user needs the scope it has (`library.read`).
- **After the deploy, without a sound** (docs/research/20-qobuz-charts.md §7): `GET /api/chart`
  for her profile answers 200 with `{"items":[…]}`; for her brother's, 403. On MA 2.10 with no
  playlist chosen, `items` is empty and that is the expected result.
- **To make the row appear on MA 2.10 (the parent, optional, any time after the deploy):**
  `docker compose exec platebunken pb profile <her profile id> --chart set qobuz://playlist/<id>`.
  No restart. `--chart clear` takes it away again.

## v0.9.17

Tagged 2026-12-03.

- **Routine: no.** This release migrates the store. **Compose changes:** none.
- **Schema migration: yes, store v7 → v8** (her own shelves: two new tables, `wall_shelf` and
  `wall_shelf_album`). Additive, in one transaction, applied when the new image first opens the
  store; no existing table or row is touched (`src/store/wallShelves.test.ts` builds a v7 file
  and checks every table row for row).
  - Before `up -d`: `docker compose exec platebunken pb backup /data/backup-pre-v8.sqlite`, then
    copy the file off the host.
  - After: the boot log should show no `Migration 8 failed`; `GET /healthz` answers `ok`.
  - Rollback: put the previous tag back in `.env` and run `up -d`. The old image opens a v8
    store and ignores the two new tables, so no restore is needed unless data is damaged. Her
    shelves are then not shown, and are back with the new image.
- **Image contents:** the runtime stage now also copies two files of the page's source,
  `src/ui/src/veggen/spill/engine.ts` and `games.ts` (the server makes a game question again
  from its seed to read it aloud). No new dependency. Nothing to do on the host.
- **Music Assistant:** three commands the server did not send before, all for her kiosk only:
  `player_queues/seek` (queue_id, position), `music/artists/artist_albums` (item_id,
  provider_instance_id_or_domain) and `music/search` now with `media_types` album, track and
  artist. Read from MA's source at 2.9.9 and 2.10.15, not run against the household's server:
  after the deploy, on kiosk-2, check that `,` steps back in a podcast, that a search shows
  Sanger and Artister, and that Enter on an artist lists albums. The MA user needs the scopes
  it has (`library.read`, `queues.control`).
- **Speech:** "Les opp" uses the keys her notes already use (`HA_URL`, `PLATEBUNKEN_HA_TOKEN`,
  `HA_TTS_VOICE`); no new key. Without them the page offers no reading.
- **`.env` keys:** one new, optional: `VOLUME_CEILING__<PROFILE ID>` (the profile id upper-cased,
  `-` written `_`), a volume ceiling for that profile's room. Not set: the room keeps
  `VOLUME_CEILING` and nothing changes. Setting it is the parent's call after measuring that
  room, and makes the deploy **not routine** (an `.env` change). After a deploy with it set,
  the boot log says `ceiling  <profile>: <n>/100 in its own room`; a `! VOLUME_CEILING__…` line
  means the value was not used as written.
- **What changes for callers:** `/api/blocks`, `/api/blocks/remove` and `GET /api/device/report`
  now answer 401 without the parent's login (the /admin cookie, or `NOTE_PIN` in
  `x-platebunken-pin`). /admin already sends the cookie. The kiosks' `POST /api/device/report`
  and `GET /api/device/command` are unchanged. A monitor that reads `GET /api/device/report`
  needs the header; `/metrics` and `/healthz` are unchanged.
- **Kiosk (not the image), an Ansible run from the Platebunken repo, announced to the infra
  session first:**
  - both kiosks: the report script now sends a capitalised profile id whole (no effect on a
    lowercase id), and the freeze watch is installed whether or not the debug port is on.
  - kiosk-2 only, and only once its `host_vars` gets `kiosk_keyboard: true` (see
    `ansible/host_vars/second-kiosk.example.yml`; the file itself is gitignored): Chromium's
    `DeveloperToolsAvailability` becomes 2 and the debug port goes away. Consequences on
    kiosk-2: `platebunken_kiosk_page_ok` is no longer written (the heartbeat still is), so an
    alert on that series must not treat "absent" as frozen; a frozen page there is not healed
    by itself; Shift+Esc / Home and /admin's reload restart Chromium. Needs a Chromium
    restart on the kiosk to take effect (the restart command from /admin, or a reboot).
  - kiosk-1: its Chromium policy and launcher render byte for byte as before; its freeze watch
    is the new file and does what it did (its port is on).
- **Also in this release, his crate (kiosk-1 review; CHANGELOG, Fixed):** image only, no
  `.env` key, no compose change, no migration, so still routine.
  - New routes: `POST /api/speaker/pause`, `POST /api/speaker/resume`. Changed answers, all
    additions: `GET /api/speaker/position` now also has `volume` and `alarm` (and
    `discNumber`, `queueIndex`, `queueItems` inside `position`); `GET /api/speaker/config` has
    `level`; `POST /api/speaker/play` answers `resumed` beside `level`; `POST
    /api/speaker/next` answers `ended` (and `skipped` on any transport route when a newer tap
    replaced it).
  - `POST /api/speaker/play` and `PUT /api/alarm/choice` now answer 403 for the approval
    profile when the uri is not in his crate or is blocked. Anything that started records on
    his speaker through these routes with uris outside his crate (a script, an automation)
    stops working; Home Assistant playing to the speaker through Music Assistant is not
    affected.
  - New commands to Music Assistant: `players/cmd/play` and `players/cmd/stop` (both present
    in MA 2.9.9 through 2.10.15, checked in its source). After the deploy, on kiosk-1 with a
    record on: Pause, wait a minute, Play (carries on); forward on the last track (sound
    stops, crate comes back); reload the page from /admin while a record plays (the
    now-playing bar shows it within a few seconds, and the volume blocks match the room).
  - The kiosk loads the new page at its next reload: queue "reload" for kiosk-1 from /admin
    after the deploy.
- **Kiosk-1 (not the image), the same Ansible run as above:**
  - the freeze watch treats a page that answers but is not the crate as a strike (CHANGELOG).
    `platebunken_kiosk_page_ok` can now be 0 for an error page or an empty stage, not only for
    a frozen page; three such minutes restart Chromium and count in
    `platebunken_kiosk_freezes_total`, with a `RECOVERED: ... answered but was not the crate`
    line in the watch log.
  - `xfce4-power-manager.xml`: `logind-handle-power-key` becomes true (it was false, which
    made xfpm block logind's long press). It takes effect when the kiosk session starts again:
    reboot the laptop after the run (or restart LightDM). Then check on the kiosk:
    `systemd-inhibit --list` must show no `xfce4-power-manager` line whose "What" includes
    `handle-power-key`; a short press of the power button must do nothing; and holding it
    must power the laptop off cleanly (`journalctl -b -1 -u systemd-logind` then shows "Power
    key pressed long" or a normal shutdown). logind's long press is 5 s; if the laptop's
    firmware cuts the power first (about 4 s on many machines), the cut is hard and nothing
    in software can change that. That has to be tried once, by the parent, on the machine.
- **Rollback:** the previous tag. For the kiosk, remove `kiosk_keyboard` from the host's vars
  and run the role again.

## v0.9.16

- **Tag:** `v0.9.16`. CI builds `ghcr.io/abbathon/platebunken:0.9.16` from it; set `PLATEBUNKEN_TAG=0.9.16`. Deploy only after that build is green.
- **Routine:** yes. **Compose changes:** none. **Schema migration:** no. **`.env` keys:** none.
- **What changes:** a silent MA check every 30 minutes (CHANGELOG). Expect in the log, about a
  minute after boot: `[ma-check] ok: MA <version>, 2 speakers, <n> records`. A new HA device,
  "Platebunken", appears with one diagnostic sensor, "Musikk-sjekk" (problem: off).
- **After any Music Assistant or Home Assistant upgrade** (from now on, not only this release):
  `docker compose exec -T platebunken pb ma-check`. Exit 0 and `ok` means a tap works; any
  `PROBLEM` line says what to fix (usually: choose the speaker again in /admin).
- **Rollback:** the previous tag (0.9.15).

## v0.9.15

- **Tag:** `v0.9.15`. CI builds `ghcr.io/abbathon/platebunken:0.9.15` from it; set `PLATEBUNKEN_TAG=0.9.15`. Deploy only after that build is green.
- **Routine:** yes. **Compose changes:** none. **Schema migration:** no. **`.env` keys:** none.
- **What changes:** a hung Music Assistant no longer builds a backlog of play commands: a timeout
  is not retried, and only the newest tap per speaker is sent (CHANGELOG, Fixed). Incident
  2026-12-03, ~16:37–18:01 CET: MA timed out on `player_queues/play_media` 111 times; the cause on
  the MA side is not known yet.
- **Kiosk (not the image):** the kiosk role's relogin and power-button change goes out by an
  Ansible run on kiosk-1 from the Platebunken repo, announced to the infra session first.
- **Rollback:** the previous tag.

## v0.9.14

- **Tag:** `v0.9.14`. CI builds `ghcr.io/abbathon/platebunken:0.9.14` from it; set `PLATEBUNKEN_TAG=0.9.14`. Deploy only after that build is green.
- **Routine:** yes. **Compose changes:** none. **Schema migration:** no. **`.env` keys:** none.
- **What changes:** a tap on his wall starts the record again on MA 2.10 (CHANGELOG, Fixed).
- **Rollback:** the previous tag (which has the bug).

## v0.9.13

- **Tag:** `v0.9.13`. CI builds `ghcr.io/abbathon/platebunken:0.9.13` from it; set `PLATEBUNKEN_TAG=0.9.13`. Deploy only after that build is green.
- **Routine:** yes.
- **Compose changes:** none. **Schema migration:** no. **`.env` keys:** none.
- **What changes:** /admin's shelf editor gets a Lydbøker tab (the server already took
  `kind: audiobook`). Audiobookshelf itself is a separate service (infra runs it), set up from docs/AUDIOBOOKS.md;
  it is not part of this image.
- **Not part of this release, for the next `.env` change:** Music Assistant 2.10 dropped the
  universal players, so `PLAYER_ID_PRIMARY` should name the kiosk's own squeezelite player. Both
  profiles' speakers were already re-chosen in Platebunken (stored in the DB, 2026-12-01), so
  nothing breaks meanwhile.
- **Rollback:** the previous tag.

## v0.9.12

- **Tag:** `v0.9.12`. CI builds `ghcr.io/abbathon/platebunken:0.9.12` from it; set `PLATEBUNKEN_TAG=0.9.12`. Deploy only after that build is green.
- **Compose changes:** none. **Schema migration:** no. **`.env` keys:** new, all four needed
  for the bridge: `MQTT_HOST`, `MQTT_USER`, `MQTT_PASSWORD`, and `MQTT_PORT` (default 1883).
  `MQTT_DISCOVERY_PREFIX` is optional (default `homeassistant`). The login is the dedicated
  non-admin HA user `platebunken-mqtt`; values in Bitwarden mgmt. **Not routine** (new secrets).
  Without `MQTT_HOST` the release deploys as before and the boot log says `ha  off (MQTT_HOST)`.
- **Needs:** Home Assistant 2026.5 or newer (the MQTT `time` entity).
- **What changes:** the server dials out to the broker (plain TCP, no TLS) as client id
  `platebunken-server`. It publishes retained `homeassistant/device/platebunken_<profile>/config`,
  `platebunken/status` (online, and offline as its last will) and `platebunken/<profile>/alarm/state`;
  events on `platebunken/<profile>/alarm/event`. It subscribes to `platebunken/+/alarm/set/+` and
  `homeassistant/status`.
- **After deploy, check:** the boot log says `ha  the alarm over MQTT` and then
  `[mqtt] connected to …`; in HA → MQTT, one Platebunken device per profile with 9 entities.
  `[mqtt] refused: bad username or password` means the login is wrong.
- **Rollback:** the previous tag. To take the devices out of HA, publish an empty retained
  message to each `homeassistant/device/platebunken_<profile>/config`.

## v0.9.11

- **Tag:** `v0.9.11`. CI builds `ghcr.io/abbathon/platebunken:0.9.11` from it; set `PLATEBUNKEN_TAG=0.9.11`. Deploy only after that build is green.
- **Compose changes:** none. **Schema migration:** no (two new keys in the existing
  `profile_setting` table). **`.env` keys:** none yet; the MQTT bridge (a later release) will add
  `MQTT_URL`, `MQTT_USER` and `MQTT_PASSWORD`.
- **What changes:** an alarm loop ticks every 5 s for every profile (off by default, so nothing
  rings until a parent turns it on in /admin). New routes: `GET /api/alarm`, `PUT
  /api/alarm/choice`, `POST /api/alarm/snooze|stop`, `GET|PUT /api/review/alarm`. The image
  copies `src/alarm`.
- **Kiosk:** the freeze watch learns the `wake` command (`xset` with LightDM's auth). Needs the
  kiosk Ansible role on both kiosks (owner's go, heads-up to infra, `--check --diff` first,
  kiosk-2 before kiosk-1). Without it, light first still lights the wall but cannot turn on a
  blanked screen.
- **After deploy, check:** `curl -s https://<platebunken-host>/api/alarm` answers with
  `"enabled":false` and `"phase":"av"`.
- **Rollback:** the previous tag in `.env` and `up -d`. The two setting rows are harmless.

## v0.9.10

- **Tag:** `v0.9.10`. CI builds `ghcr.io/abbathon/platebunken:0.9.10` from it; set `PLATEBUNKEN_TAG=0.9.10`. Deploy only after that build is green.
- **Compose changes:** none. **Schema migration:** no. **`.env` keys:** none. **Kiosk:** no change.
- **What changes:** `/api/review/shelves/search` also reads MA's library list for the shelf's kind
  (`music/radios/library_items` and the podcast/audiobook equivalents) and lists name matches
  first. Read-only against MA.
- **After deploy, check:** in /admin → her kiosk → Oppsett → Hyllene hennes → Radio, a search for
  "Super" lists "NRK Super" (shown as already on the shelf, so not offered again).
- **Rollback:** the previous tag in `.env` and `up -d`.

## v0.9.9

- **Tag:** `v0.9.9`. CI builds `ghcr.io/abbathon/platebunken:0.9.9` from it; set `PLATEBUNKEN_TAG=0.9.9`. Deploy only after that build is green.
- **Compose changes:** none. **Schema migration:** no (the login's signing secret is one row in
  the existing `setting` table, created on first login). **`.env` keys:** none; uses `NOTE_PIN`.
- **What changes:** /admin logs in with NOTE_PIN once per phone (cookie `pb_admin`, 90 days,
  HttpOnly, SameSite=Strict, Secure when Caddy sends `X-Forwarded-Proto: https`). Every
  `/api/review*` route and `/api/profiles` answer 401 without it (or without NOTE_PIN in
  `x-platebunken-pin`). `/api/settings`, `/api/device/*`, `/metrics` and `/healthz` are unchanged.
- **Kiosk:** no change.
- **After deploy, check:** `curl -s -o /dev/null -w '%{http_code}' https://<platebunken-host>/api/review`
  prints `401`; /admin shows the PIN keypad, and the notes PIN opens it.
- **Rollback:** the previous tag in `.env` and `up -d`. The leftover setting row is harmless.

## v0.9.8

- **Tag:** `v0.9.8`. CI builds `ghcr.io/abbathon/platebunken:0.9.8` from it; set `PLATEBUNKEN_TAG=0.9.8`. Deploy only after that build is green.
- **Compose changes:** none. **Schema migration:** no. **`.env` keys:** none.
- **What changes:** new `GET /metrics` (Prometheus text, counts only, no names or titles). For
  the infra repo to scrape on the LAN; adding the scrape target and rule is the infra side's.
- **Kiosk:** no change. (0.9.6's kiosk role run is still due once 0.9.7 or later is live.)
- **Rollback:** `PLATEBUNKEN_TAG=0.9.7` and `up -d`.
- **After deploy, check:** `curl -s https://<platebunken-host>/metrics` shows `platebunken_up 1`
  and the release in `platebunken_build_info`.

## v0.9.7

- **Tag:** `v0.9.7`. CI builds `ghcr.io/abbathon/platebunken:0.9.7` from it; set `PLATEBUNKEN_TAG=0.9.7`. Deploy only after that build is green.
- **Compose changes:** none. **Schema migration:** no. **`.env` keys:** none (uses the existing `NOTE_PIN`).
- **What changes:** `POST /api/review/kiosk-command` refuses to queue without `x-platebunken-pin`
  = NOTE_PIN (401; 429 after the notes' lockout). /admin asks for that PIN in the kiosk panel.
- **Kiosk:** no change beyond 0.9.6. Run the 0.9.6 kiosk role only once this is live, so no
  kiosk ever pulls from an unauthenticated queue.
- **After deploy, check:** `curl -s -o /dev/null -w '%{http_code}' -X POST -H 'content-type: application/json' -d '{"kiosk":"kiosk-1","command":"reload"}' https://<platebunken-host>/api/review/kiosk-command`
  prints `401`.
- **Rollback:** `PLATEBUNKEN_TAG=0.9.6` and `up -d` (the queue is open again until 0.9.7 returns).

## v0.9.6

- **Tag:** `v0.9.6`. CI builds `ghcr.io/abbathon/platebunken:0.9.6` from it; set `PLATEBUNKEN_TAG=0.9.6`. Deploy only after that build is green.
- **Compose changes:** none. **Schema migration:** no (shelves live in the existing
  `profile_setting` table; an approval taken back uses the existing `approved.withdrawn_at`).
  **`.env` keys:** none.
- **What changes:** /admin is refined: Uke around her day, undo for every decision, plain errors,
  her shelves (search MA for stations and podcasts), the next record out, Bunken as a cover grid,
  a status pill for both kiosks, "Spiller nå" per kiosk, reload/restart/reboot for a kiosk, and
  Oppsett (speaker, theme, studio) for both kiosks. `/api/settings` gains `themes` and
  `studioAvailable`.
  New routes: `/api/review/now`, `/api/review/kiosk-command`, `/api/device/command`,
  `/api/review/shelves`, `/api/review/unapprove`;
  `/api/review` gains `next`; `GET /api/device/report` gains `machines` (one per kiosk).
- **Kiosk: yes, both.** The report script now names its kiosk and profile, so the server keeps a
  report per kiosk instead of one that both overwrite. Run the kiosk role on kiosk-1 and kiosk-2
  (`ansible-playbook site.yml --tags kiosk`); until then /admin shows "Ukjent kiosk". The freeze
  watch (root's cron, once a minute) also starts asking `GET /api/device/command?kiosk=<name>`
  for a command from /admin: only reload, restart-chromium or reboot exist, and it fails quietly
  if the server is older. The page is not restarted by the run.
- **After deploy, check:** `/admin` has a kiosk switcher at the top; on her kiosk, Oppsett shows
  "Hyllene hennes", and a search for "NRK" on Radio lists NRK stations. On his kiosk, Kø opens
  with "Spiller nå" (or a quiet line when nothing plays). After the Ansible run, the pill
  in the header reads "Begge kiosker ok" (or names the one to look at) within 15 minutes.
  Then, from the panel, "Last siden på nytt" on each kiosk: within a minute the panel says the
  kiosk took it, and the kiosk's freeze-watch log has a `COMMAND: reload` line.
- **Rollback:** put `0.9.5` back in `.env` and `up -d`. Anything added stays on her shelf and
  0.9.5 still shows it; 0.9.5 ignores the kiosk name in reports.

## v0.9.5 (deployed 2026-11-30)

- **Tag:** `v0.9.5`. CI builds `ghcr.io/abbathon/platebunken:0.9.5` from it; set `PLATEBUNKEN_TAG=0.9.5`. Deploy only after that build is green.
- **Compose changes:** none. **Schema migration:** no. **`.env` keys:** none.
- **What changes:** only the /admin page (the voice list grouped by language).
- **After deploy, check:** `/admin` → Uke, "Stemmen som leser opp" lists Norsk first, with a
  "Vis alle språk" box.
- **Rollback:** put `0.9.4` back in `.env` and `up -d`.
- **Kiosk:** nothing.

## v0.9.4 (deployed 2026-11-30)

- **Tag:** `v0.9.4`. CI builds `ghcr.io/abbathon/platebunken:0.9.4` from it; set `PLATEBUNKEN_TAG=0.9.4`. Deploy only after that build is green.
- **Compose changes:** none. **Schema migration:** no. The voice choice lives in the existing
  settings tables.
- **`.env` keys:** none.
- **New network use:** the server now also opens HA's websocket (`wss://` on `HA_URL`,
  `/api/websocket`) with `PLATEBUNKEN_HA_TOKEN`, to list Piper's voices. It needs no admin rights.
  A reverse proxy in front of HA must pass websocket upgrades; HA's own frontend needs the same.
- **After deploy, check:** `/admin` → Uke shows "Stemmen som leser opp" with more than the
  Standard entry. "Fikk ikke stemmelisten fra Home Assistant" means the websocket failed; the log
  says why (`[speech] voices: ...`). Notes are still read in the standard voice either way.
- **Rollback:** put `0.9.3` back in `.env` and `up -d`. 0.9.3 ignores a chosen voice and reads in
  the standard one.
- **Kiosk:** nothing required. The role change applies at the next Ansible run that changes
  `kiosk.sh`; kiosk-1's loop is replaced at its next reboot or session restart.

## v0.9.3 (deployed 2026-11-30)

- **Tag:** `v0.9.3`. CI builds `ghcr.io/abbathon/platebunken:0.9.3` from it; set `PLATEBUNKEN_TAG=0.9.3`. Deploy only after that build is green.
- **Compose changes:** none. **Schema migration:** no.
- **`.env` keys, new, from Bitwarden `mgmt` (Secrets Manager), same name on both sides:**
  - `NOTE_PIN`: the parent's PIN for writing her note, 6 to 12 digits. Secret.
- **After deploy, check the boot log:** `notes    writing takes NOTE_PIN`. "cannot be written" means
  the key did not arrive or is not 6–12 digits.
- **After deploy, for the parent:** the first note at `/admin` → Uke asks for the PIN once; the phone
  keeps it.
- **Rollback:** put `0.9.2` back in `.env` and `up -d` (notes then take no PIN again).
- **Kiosk:** nothing.

## v0.9.2 (deployed 2026-11-30)

- **Tag:** `v0.9.2`. CI builds `ghcr.io/abbathon/platebunken:0.9.2` from it; set `PLATEBUNKEN_TAG=0.9.2`. Deploy only after that build is green.
- **Compose changes:** none.
- **Schema migration:** no. The note lives in the existing `profile_setting` table.
- **`.env` keys, all new, all from Bitwarden `mgmt` (Secrets Manager), same name on both sides:**
  - `HA_URL`: Home Assistant's address (https, the name the container resolves).
  - `PLATEBUNKEN_HA_TOKEN`: a long-lived token for the non-admin, local-only HA user `platebunken`.
    Secret. Not `HA_TOKEN`, which is the infra session's own token.
  - `HA_WEATHER_ENTITY`: the met.no `weather.*` entity. It names the place; never in the repo.
  - `HA_TTS_VOICE`: the Piper voice for her notes (`no_NO-talesyntese-medium`).
  - Not set: `HA_TTS_SPEAKER` (only for a voice with several speakers).
  - Missing keys turn the feature off quietly; nothing else depends on them.
- **After deploy, check the boot log:** `weather  from Home Assistant` and `speech   notes read
  aloud by Home Assistant's Piper`. Either saying `off (...)` means a key did not arrive.
- **After deploy, for the parent:** a note can be written at `/admin` → Uke. Her kiosk picks up the
  new wall on its next page load.
- **Rollback:** put `0.9.1` back in `.env` and `up -d`. 0.9.1 ignores the new keys and the note.
- **Kiosk:** nothing required. Both kiosks got the leftover-Chromium guard by Ansible on
  2026-11-30.

## v0.9.1 (deployed 2026-11-30)

- **Tag:** `v0.9.1`. CI builds `ghcr.io/abbathon/platebunken:0.9.1` from it; set `PLATEBUNKEN_TAG=0.9.1`. Deploy only after that build is green.
- **Compose changes:** yes. `volumes.crate` is now `external: true`; the live host already has it
  (2026-11-29). A fresh host must run `docker volume create platebunken-crate` before the first
  `up`.
- **Schema migration:** no. New data (her school plan, her game rounds) lives in the existing
  `profile_setting` table.
- **`.env` keys:** none. (Weather from Home Assistant is a later release.)
- **After deploy, optional, for the parent:**
  - Upload the school's ukeplan PDF at `/admin` → Uke (or `pb ukeplan <pdf> --profile <profile id> --write`
    inside the container). Until one is uploaded, her wall simply has no day line.
  - Her kiosk already carries `?korarti=1` (Ansible, 2026-11-30), so the Kor Arti' door shows on
    the first reload.
- **Rollback:** put `0.9.0` back in `.env` and `up -d`. 0.9.0 ignores the new `profile_setting`
  keys, so nothing needs restoring.
- **Kiosk:** nothing required. kiosk-2 has had `kiosk_extra_urls` and the way-home shortcut since
  2026-11-30.

## v0.9.0 (deployed 2026-11-29)

- **Tag:** `v0.9.0`. CI builds `ghcr.io/abbathon/platebunken:0.9.0` from it; set `PLATEBUNKEN_TAG=0.9.0`. Deploy only after that build is green.
- **Schema migration:** yes, store v6 → v7 (profiles, block list). Additive, in one transaction.
  - Before `up -d`: `docker compose exec platebunken pb backup /data/backup-pre-v7.sqlite`, then
    copy the file off the host.
  - Rollback: put the previous tag back in `.env` and run `up -d`. The old image still reads
    a v7 store, so no restore is needed unless data is damaged.
- **`.env` keys:**
  - **Check, don't change:** `PROFILE_ID`. It is set to `child_a` on the host (checked
    2026-11-29). The existing child's data is keyed by it, so it must keep that value.
  - **Add:** `LISTENBRAINZ_TOKEN__<PROFILE ID>`, the second child's ListenBrainz token. The
    profile id is written upper-cased, with `-` as `_`. The value lives in Bitwarden `mgmt`. It must
    not equal `LISTENBRAINZ_TOKEN`; the server refuses a copied token. After the restart, the boot
    log shows `listens  <id>: <speaker>, ListenBrainz on`.
- **Compose changes:** none.
- **Secret mapping (Bitwarden `mgmt` → host `.env`):**
  - `LISTENBRAINZ_TOKEN__<PROFILE ID>` → `LISTENBRAINZ_TOKEN__<PROFILE ID>` (same name). Profile id
    `<profile id>`. The id is not secret; the account behind the token is never named here.
- **After deploy:**
  - Create the second profile inside the container:
    `pb profile <profile id> --label <label> --gate open-with-review --text --search`
  - Assign its speaker. It must differ from the first profile's speaker.
  - Optional: set her explicit filter. The default is `marked` (hide only what a provider marked
    explicit). `pb profile <profile id> --explicit strict|marked|off`. `strict` hides everything
    from Qobuz, which never marks a record clean.
  - Her kiosk gets the Veggen page as soon as its profile has `--text --search`; nothing else
    is needed for that.
- **Music Assistant (parent/infra, in MA's own UI; none of it is required for the server to
  run, and until it is done her radio and listening rows are simply hidden):**
  - **Radio:** add the *Radio Browser* provider (Settings → Providers; it needs no
    configuration, only Save). Find each station under Browse → RadioBrowser and choose *Add to
    library*. Then put the station's uri on her shelf:
    `pb profile <profile id> --shelf radio add <uri>` (a `radiobrowser://radio/…` or
    `library://radio/…` uri, from the station's page in MA).
  - **Hørespill and podcasts:** add one *Podcast RSS* provider per feed, with the feed's full
    https address (MA's docs: one feed per provider instance). Then
    `pb profile <profile id> --shelf podcast add <uri>`.
  - **Audiobooks:** add the *Audiobookshelf* provider with the NAS server's URL and an ABS user
    of type user/admin (not guest), or an API key on ABS 2.26+. Progress syncs both ways. Then
    `pb profile <profile id> --shelf audiobook add <uri>`.
  - List a shelf with `pb profile <profile id> --shelf radio` (or `podcast`, `audiobook`).
  - Not verified against the household's MA: the command `music/podcasts/podcast_episodes`.
    If it is missing, a podcast plays from the feed rather than from the next episode, and the
    server log says `[shelves] episodes of …`.
- **Kiosk (Ansible, run from this repo, separate from the server deploy):** nothing required.
  The new switches `audio_stack` (default `alsa`) and `kiosk_studio` (default `false`) change
  nothing until the parent turns them on.
