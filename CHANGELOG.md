# Changelog

Notable changes to Platebunken. Versions match the git tags, which build the image.
Earlier versions (up to 0.8.0) are described in their commit messages and tags.

## [Unreleased]

## [0.9.89] — 2026-12-31

The older child's school plan comes by itself.

### Added
- **The school plan arrives without a PDF being uploaded.** Home Assistant reads it and sends it over MQTT: the school's own week plan when there is one, and until then the timetable from the school's app. It stands where the uploaded plan stood: in the top bar, in "Hva skjer i dag?" and "Uka", and in the screen saver.
- **«Husk gymtøy» and «Husk tursekk»**, from the afternoon before until school starts, and only when the school's own week plan says so. In a full top bar the reminder is what is shown.
- **A day off** ("Plandag") is said as one, only when the plan says it.
- /admin tells how far the plan reaches, when it was last read, and whether the school's own week plan has come.

### Changed
- A day that comes only from the timetable says so in "Hva skjer i dag?", since it is less exact. A day nobody knows anything about is never called a day off.
- A plan that has not been read anew for two weeks is not shown.
- A PDF can still be uploaded. In its weeks its lessons and homework stand, and the plan from Home Assistant adds gym, trips and days off.
- The next school day is named with its date when it is more than six days away.

## [0.9.88] — 2026-12-30

Sangstjerner: every song on both kiosks, favourites, and words that are there in time.

### Added
- **Favourites.** A heart on each cover: F on the keyboard, or a finger. It can be set on the covers, during a song and after it. The first heart gives the shelf a part of its own for them. Each child has their own, kept on the server.
- **The shelf has parts**, a picture each: favourites, all, rock, dance, film, calm and Christmas. The arrows turn the page at its edge, and so does a finger.
- **«Overrask meg»**, the die (0): it picks a song, and rather one that has no stars yet.

### Changed
- **Both children have every prepared song**, their own kind first. There is no longer a limit of twelve. In /admin a song is taken away from a child instead of given.
- **Two lines of words, equally large.** While one is sung the next one is there to be read, and it does not move when its turn comes. Before, the next line was small and dim, and jumped up when it was to be sung. A long line is written smaller and never broken in two.

## [0.9.87] — 2026-12-30

In Sangstjerner the voice is heard to the end of the song.

### Fixed
- **The voice stopped in the middle of a song** when somebody sang on with only short breaths. There were two reasons. After about twenty seconds without a pause the microphone took the voice for the room, and shut it out; now it learns the room only where the song has a rest. And the guard against howling took the end of a syllable for a howl, and after three of them turned the voice off for the rest of the song; now it looks longer before it decides, and in this game it only turns the voice down a little, never off.

## [0.9.86] — 2026-12-30

Sangstjerner: sing along to the real record, with the tones as bars, the words, and stars. On both kiosks, in place of "Rop refrenget".

### Added
- **Sangstjerner.** Up to twelve covers to choose from, and the real record plays. One line of the song stands on the screen at a time, high tones high and low tones low, with the words under it. The voice walks through the line as a small creature and fills the bars it hits, and the words light up as they are sung. Any octave counts. For the younger child it is enough to be near; the older one chooses Lett or Vanlig. The singing time in a line counts, not each tone, so a fast song can be sung too.
- **Up to five stars**, that fill while the song goes. At the end the next song stands first, and for the one who reads it says what the next star takes. The covers show the most stars of each song.
- **The voice comes out of the speaker** all through the song. Nothing is recorded.
- A long intro can be jumped over with Enter. A microphone whose own button is off is shown as a crossed-out microphone.
- **The songs are prepared beforehand** and chosen in /admin, twelve for each child. They need not be in the child's crate. Only the one song plays, so nothing starts under the applause.

### Changed
- "Rop refrenget" is gone. The new game has its place: pad 12 on the younger child's kiosk, and the button in Synge (C) on the older one's. Songs ticked for the old game are not carried over.

### Fixed
- **A record that began after a silence could come out through the microphone's voice** for up to a minute, in Synge as well. The microphone hears a record a little later than it is played, and one half second at the start could make it look nearly silent.
- On the older child's kiosk the way back at the top left is seen in the game from Synge. It lay under the picture.

## [0.9.85] — 2026-12-30

Songs for "Rop refrenget" can be ticked one right after the other.

### Fixed
- **Songs for "Rop refrenget" ticked quickly one after the other in /admin.** The words come from a service that answers once in thirty seconds, and the server gave up after fifteen. The page then said that a song had no words, when nobody knew yet. Now it says that it is still looking, waits for the answer by itself, and says "no words" only when that is the answer. A late answer is kept, so the words are there the next time the song is asked for, in Synge too.

## [0.9.84] — 2026-12-30

Both kiosks have the same karaoke: a concert that grows when the refrain is shouted, and Synge with the words.

### Added
- **Rop refrenget.** The real record plays, and a figure sings the verses on a stage. Before the refrain it holds the microphone out, and three lamps count down. A shout or a song makes the crowd jump, and every refrain puts one more thing on the stage: lights, a drummer, a guitar, a wall of light, dancers, a mirror ball, fire. Nothing goes out when a refrain is let go by. There is nothing to read, and it works by keys, by the JP-1's pads, and by finger. The next song comes first at the end. Nothing is recorded.
- On the younger child's kiosk it is a game of its own (pad 12). On the older child's kiosk it is a button in Synge (C). On by default, and shown once a song is ticked in /admin.
- **The songs for it are ticked in /admin**, among those the child plays most. The server then looks for words with timing once, finds the short line that comes back most, and shows it. Only its times are kept, never the words.
- **Synge on the younger child's kiosk** (pad 13): the same room as on the other kiosk, with the words, the voices, recordings, the lamps and Treff tonen. On by default. Up to twelve of his recordings are kept, so that new ones do not push out the songs from before Christmas.

### Changed
- **The lamps and Treff tonen in Synge are on by default**, on both kiosks. What a parent turned off, or turns off, stays off.
- A game can now be played over the record on the speaker. Until now every game that listened paused it.

## [0.9.83] — 2026-12-29

Karaoke as a game: lamps to light in any song with timed words, and twelve tunes with notes to hit.

### Added
- **Lamps to light in Synge.** One lamp for each line of the song hangs over the words, and fills while she sings that line. Lines that come back are gold stars, and four in a row light the wire. No lamp goes out, and nothing is counted against her. After the song a card says what she did, with the next song first. Two microphones light the same lamps, each in its own colour. Off until ticked in /admin, and she can put them away with "Bare syng".
- **Treff tonen, in Synge.** Twelve tunes, from Beethoven as rock to Kjerringa med staven, with a band of their own. The notes come as bars that say do, re, mi, and her voice is a creature that rises and falls. What she hits is painted in light, an arrow says "høyere" or "lavere" when she is beside the note, and the last line is gold. Every octave counts, "Lett" and "Vanlig" say how near is near enough, and the end says only what she hit. The record is paused, and the volume limit holds here too. Off until ticked in /admin.
- The lamps listen better than the microphone's own gate: they also know how loud the record is, so that the record alone should not light them. Her voice through the speaker is as before.

## [0.9.82] — 2026-12-29

The map of Norway in the globe room, in more detail and made for a finger.

### Added
- **The map of Norway comes nearer, in three steps.** All of Norway, a part of the country, and near a place, with large buttons, + and −, or a second press on a county. Nearer, the map can be pulled with a finger, and a small Norway in the corner shows where one is. Nothing is drawn while the map is still.
- **Towns, fjords, mountains, valleys, islands, plateaus and lakes**, 154 of them, each with a drawn sign and a card: where it is, its official Sami and Kven names, how far it is from a place one knows, and how long the sun is up there today. A press on a sign in the key lights all of that kind.
- **«Steder vi kjenner».** A parent sets up to five places for each child in /admin, with a few lines of the family's own. They are in gold at every step, and one press goes there. They are kept only in the database.

### Changed
- The coast on the map is twice as fine. «Finn fylket» is played as before.

### Fixed
- A test of bedtime failed when it was run after seven in the evening.

## [0.9.81] — 2026-12-29

More for the parent, from the home's own pages, before bedtime begins on 4 January.

### Added
- **Bedtime can be another one for a single evening, from Home Assistant.** "Lenger i kveld" gives half an hour more at each press, two hours at most. "Sov nå" puts everything but the music to sleep until the
  morning, also in a holiday. "Vanlig leggetid" takes either back. The hours set in /admin are never touched, and the exception is over by itself in the morning. With more time the child is told five minutes before, as always; "Sov nå" comes within half a minute, and a film or a
  round under way may end.
- **The kiosk's browser and the laptop itself can be restarted from Home Assistant.** A reboot is refused while that child's music plays, while the alarm is on or rings within a quarter of an hour, and between
  three and five at night, when the laptop updates itself. "Kiosk siste ordre" says what became of the last press.

- **For a laptop that stops without a word** (Ansible, off from the start): a lower top speed for the graphics chip, no self-refresh of the panel, and a recorder that writes the last seconds to the disk, with the power
  button. The older child's laptop has them since 2026-12-29. The cause of its two stops is not known.

### Fixed
- **A kiosk that shows Kor Arti' is no longer reported as a page that does not answer.** The page says so when it leaves, and /admin and Home Assistant name the site. After three hours there it is worth a look again.

### Changed
- **A press that the MQTT broker has kept from before is no longer obeyed**, so a reconnect can never repeat it.

## [0.9.80] — 2026-12-29

Two new things in the globe room.

### Added
- **«Hør landet», a new game on the globe, off until ticked in /admin.** She presses «Hør», her speaker plays a song, and she finds the country it
  comes from: among four flags, among six, or on the whole globe. The songs are chosen by hand, and a parent's filter and block list apply to them.
- **«Norge», a new part of the globe room, off until ticked in /admin.** A map of the fifteen counties with a card for each: its official names, its
  neighbours and one thing about the land there. «Finn fylket» asks for them in three steps, the last without borders on the map.

## [0.9.79] — 2026-12-28

Five small faults, mended before bedtime begins on 4 January.

### Fixed
- **Stop on the alarm holds, also when she chooses a record in the same moment and Music Assistant refuses it.** The alarm took the press for a record that played, and let its own go on.
- **The sleep timer in the same way:** a record that is refused no longer takes the timer off, so the music does not play on through the night.
- **A full disk no longer sends the same message again and again**, to Telegram or to her wall. After a restart in the middle of it, one can still come twice.
- **A video that cannot be converted while the store cannot be written no longer ends the server**, and no video is converted when the disk is almost full. It waits for room, and is not marked as failed.
- **/admin is told that the videos are closed after bedtime**, and not only outside the video hours. His kiosk had it right.

## [0.9.78] — 2026-12-28

More of the faults from the review of 27 December.

### Fixed
- **From one studio game straight to the next, his record plays on in the game.** The page still thought the record was paused, so the demo beat played for the whole game with the record on top of it from the
  speaker. A record that begins in the middle of a game, from a phone, is now taken over in the same way.
- **The children's voice recordings can no longer be fetched by anybody on the home Wi-Fi**, or pushed out by new ones: only by the child's own kiosk, by the key that her chat already needs. It holds for a
  kiosk from the day it has a key (`pb chat device <profile>`, now for either child), and /admin says for each child whether it does.
- **With the server away, kiosk-1 shows the page it showed last**, and not the first one it ever stored. A proxy's "Bad Gateway" counts as away.
- **A retro game no longer begins from the beginning when the child's place could not be fetched**, to be kept over the real one two minutes later. It asks three times, and then the game sleeps and the place is
  left alone.
- **The guide for putting a backup back** (docs/DEPLOY.md §6.1). A plain copy over a store that was in use gives a broken database. Rehearsed on a copy, after a power cut, there and back.

### Changed
- **The check for personal data** reads what git holds and not the disk, the commit message (a new hook), the files' names, and the text inside pictures and sound files. In a worktree it uses the main
  checkout's list of names, which it did not before. It has a test of its own.
- **CI runs the laptops' own tests** (Python, `npm run test:kiosk`) before anything is published.

## [0.9.77] — 2026-12-28

The children's own rooms on their kiosks, and an alarm less when a kiosk is off.

### Added
- **The children's own rooms, drawn, with the lamps to press.** On her wall the room lies on top of the light sheet, with moods and colours under it. On his kiosk a bulb last on the right opens it
  over the whole screen: arrows and Enter, no words, and one button for every lamp. It is his first way to his own lights. Each kiosk has its own room only. Off until it is ticked in /admin → Oppsett → Lys,
  where the parent also says which light each lamp in the drawing is. The drawings stay on the server and are not in this repo (docs/ROOM-LIGHT.md).
- **One lamp at a time**, also in the event "Lys" in Home Assistant (`lamp`). His device there gets the switch Lysstyring once lights are chosen for him.

### Fixed
- **A kiosk that is off no longer makes the music check fail.** Its speaker is gone with it, and /admin said "Velg en i Oppsett" when the laptop only had to be switched on (kiosk-1, 28 December).
  /admin now says only that the kiosk is silent, the alarm "the music check fails" stays quiet, and the speaker is looked at again when the kiosk is back. Records and everything else are
  checked as before. Just after the server has started it cannot tell, and then it asks first if the laptop is on.

## [0.9.76] — 2026-12-28

The faults from the review of 27 December that should be gone before bedtime begins on 4 January, and a better view for the parent.

### Fixed
- **The alarm: Stop always wins.** Pressed before the record had started, or while Music Assistant was slow, the record played on and a second Stop did nothing. Now a record that
  lands after Stop is paused, and her level stays at almost nothing until nothing more can come. What she puts on herself right after Stop is left alone.
- **The alarm keeps trying for as long as it rings** when Music Assistant is away at that second. It gave up at once, and nobody was woken. A sound that comes late starts
  quietly as always, and /admin says that it was late.
- **A restart of the server in the middle of a ring** no longer leaves a record nobody can stop, or her level wrong.
- **The sleep timer: one failed pause no longer means music all night.** It asks again until the speaker is silent, at almost no volume, and her wall does not sleep before that.
- **The moon on one of her song lists** turned itself off at the next song. A list now plays to its end, or for half an hour and then to the end of the song that is on.
- **Next, previous or pause just after "Spill lista"** cut the list to 15 songs, or 3.
- **A paused film keeps kiosk-1's screen lit no longer.** The screen is held only while the picture moves, so it goes dark ten minutes after a pause, and also when a film waits for a
  server that is away. After bedtime a film that has stood still for five minutes is put away, and his record does not start by itself.
- **A film follows the volume limit**, and the speaker when it is turned down from a phone, at once and not at his next press.
- **Bedtime no longer throws away a round she has finished**, when she is at "Vi tar disse en gang til".
- **The server stays up** when a timer meets a database error, and with a full disk: both kiosks go on with what is there, and it can start again. A cut-off PDF in /admin → Uke cannot hang it.
- **/admin: the card for his studio games, sound sets and room light is back.** It had been gone since 0.9.67.
- **/admin: a retro game hidden from a child stays hidden** when another box is ticked. New games in the collection wait for a tick once one game has been hidden.
- **/admin: what could not be saved says so**: the speaker, the switches in Meldinger, a list that is too long. A bedtime or an alarm typed on a computer is saved when it is written, not at every key.

### Added
- **/admin begins with whether anything needs you**: a kiosk that is quiet or shows an old page, the music check, the alarm, the disk, flagged records, videos, what she has asked for,
  and bedtime tonight. Each line leads to its place. Oppsett has a row of links to its cards, with the volume limit and bedtime first.
- **The server knows which release each kiosk shows**, and if its page answers, without a debug port: the page says it when it asks for the bedtime. After a release the laptops show the
  old page until they are reloaded, and nobody could see it. In /admin, in Home Assistant, in `/metrics` and in `GET /api/kiosks`.
- **Home Assistant**: Sengetid (read only, as the volume limit: that dashboard hangs where children reach it), the kiosk's page and its release, the disk, and the buttons "Vekk skjermen" and
  "Last siden på nytt". A kiosk that is switched off is seen in five minutes, not in 45.

### Changed
- **The laptops themselves** (Ansible base role, in place on both since 2026-12-27): a restart at night when an update needs one, SSH with keys only, and services nobody uses are off.

## [0.9.75] — 2026-12-27

### Fixed
- **The name of the song can be read in the player on the wall.** With the singing button there, the title got only what the buttons left: "Sang 2 …". The player is wider now, and
  shows a title of about 35 letters whole.
- **Samlekort: the small covers no longer lie over the artist's name** when she has more than one record by the same artist. They stand inside the picture.
- **The "g" in Meldinger has its tail**, and so have the words on the chip with her day.

### Changed
- **A kiosk's screen can be set to a chosen size** (`kiosk_display_mode` in the Ansible role, empty as before unless a kiosk's own settings say so). The older child's laptop had
  drawn 3840×2160 for a week, because the desktop refused its saved 2560×1440 at every login: 2.25 times the pixels, and everything a third smaller than chosen. Set back on
  2026-12-27. The same moves in Glasset went from 27 to 59 frames a second, and on the globe from 24 to 60. `--tags launcher` runs the start script's tasks and nothing else.

## [0.9.74] — 2026-12-26

### Added
- **Three more games on the globe** (Verden rundt, with the countries on). The part "Finn landet" is now called "Spill" and has a row of games. Each has its own
  stars, ends with Neste first, and is played with the arrows and Enter or with a finger.
  - **Hovedsteder**, a fifth level in Finn landet: "Hvilket land har Lima som hovedstad?". South Africa and the Netherlands are left out, for their capital is a matter of
    whom one asks, and Mexico, for its name gives the answer away.
  - **Landgåta**: four clues, one at a time, and she may guess whenever she likes. Every clue is a rule tried on every country in the world, so each riddle is proven to
    end with one country, and not before the last clue. A guess that breaks a clue is told which one and why; one that breaks none costs nothing and gives the next clue.
  - **Naboveien**: from one country to another, over one border at a time, with her way drawn on the globe. Any way that arrives is right. Øresundsbrua and the tunnel under
    Den engelske kanal count as roads. Afterwards she is told whether it can be done with fewer borders.
- The borders of all 197 countries (`verdenGrenser.ts`), taken from the map and compared with GeoNames; Zambia–Botswana, too short for the map, by hand.

### Fixed
- **Signs on the globe no longer cover each other.** One that has no room over its country stands under or beside it, and is left out rather than put on another country. It keeps clear of a small country.
- **Finn landet: a country across a bridge or a tunnel is no miss** when a neighbour is asked for (Danmark for Sverige). She is told of the bridge, and that they do not lie next to each other.

## [0.9.73] — 2026-12-26

### Added
- **Turnmatta has five more exercises**, in a half of their own beside "Slå hjul": krabbegang, larve, stork, strekkhopp and eselspark, eleven movements
  in all. The figure shows each one, counts to three where she is to hold still, and each card says what to think of and how she knows she can do it.
  - Eselspark says "Med en voksen ved siden av", on the card, over the figure and on the large page. The other four she can do alone.
  - Bro and hodestående are left out on purpose; the parent's page says why, and what to do if she tries a bro by herself (docs/research/42).
  - No coach has seen the drawings. The parent's page says so.
- **A kiosk that hangs can restart itself** (`kiosk_restart_when_hung` in the Ansible base role, off unless set): the hardware watchdog, and a kernel that
  stops and restarts when a processor is stuck, so that there is a trace to read afterwards.

### Fixed
- **The list that explains the stars shows one, two and three stars.** Every row had a single star, so all three read as "one star". The same on the globe.

## [0.9.72] — 2026-12-26

### Added
- **Her own lists of songs.** The older child puts a song in a list she names herself ("Til bilturen"), beside the heart that
  puts it in Mine sanger: G on her laptop, for the song that plays or the one she stands on in a record, or a finger on
  the sign beside a song. Each list is a row under Mine sanger, with "Spill lista", and plays on from the song she presses.
  The pen beside the name opens the list: another name, songs moved up or taken out, the list taken away.
  - Up to 8 lists with 60 songs each, from records that hang on her wall.
- **Ukas hylle.** At the top of Øv og lek, beside the week's practice: one or a few short articles to read, and the games that go with what
  school does this week. A parent fills it in /admin → Uka: the app finds the topics in the school plan by a table of its own, and
  nothing is on her page before it is saved. Articles are from Lille norske leksikon, text only, and are read by the parent first.
  - The practice words can have a short meaning, from Bokmålsordboka or the parent's own, as a hint while she writes the word.
  - It is on the tablet too.
- **Glasset** (off until a parent turns it on): a tall glass, water, salt water and oil to pour, and nine things to drop in. She may set a mark
  where she thinks a thing will stop. No points and nothing that is wrong. Where it is too close to call, it says that it does not know.
  - A glass she is done with goes to the windowsill. The last six stand there, on that machine only, and a tap has one back on the table.
  - "Prøv på kjøkkenet": ice in two glasses, one with salt. The page says that it does not know. She marks what she thinks, tries it, and marks
    what happened; only then comes the reason.
- **Kryssord** (off until a parent turns it on): small crosswords with the riddles of Stav ordet for clues, 5, 7 or 10 words, and now and then a drawing.
  The clue she is on stands large beside the board. She writes on the keys, or on letters on the screen that come with the first finger or pen. A word
  that is right settles. She can always be given a letter, and be shown where a word is wrong. No word comes twice before a deck of crosswords is used up.
  - **Ukas kryssord**, on the week's shelf: the week's own practice words, on one board or two, when at least three of them have a clue. The clue is what
    the parent wrote, else our riddle. In /admin → Uka our riddle is now the first suggestion for what a word means.
- **Turnmatta** (off until a parent turns it on): the way to a cartwheel in four steps, under a new heading, Kropp. A figure shows each movement on a
  mat, slowly or as it is, and can be stopped and moved a little at a time. Each step has one thing to think of, and the drawing shows it: straight
  arms are lit, an arrow shows how far to reach, a line follows the foot that kicks. Four keys, hånd, hånd, fot, fot, take her from landing to landing.
  The left hand first or the right one. "Ut på matta" fills the screen with only the words, to be read from the floor.
  - No camera, no sound, no points, and nobody is told that she looked. Beside the switch in /admin stands what a parent should know first: the room
    it needs, when to stop, and that no coach has seen the figure.
  - The wheel is worked out from measurements of recorded cartwheels. The data used in this project was obtained from mocap.cs.cmu.edu. The database
    was created with funding from NSF EIA-0196217. No recording is in the repo.
  - A board she leaves waits for her on that machine. It is on the tablet too, also upright.
- **Hvem eier hva? has many more stories.** Five new places: a train, rockets, a café, a kitchen garden and the queue for the big wheel, where the clues
  say «foran» and «bak». New things to have: books, costumes, dinners, planets, vegetables, kites, suitcases and lanterns. Five new friends. From 33 to 78
  combinations of place and things, about 40 new drawings, and an evening of its own for each place. The next story is about something other than the last ones.
  - Two AI readers that did not know the game went through it: one read every new kind of sentence, one solved thirty stories from the words alone. What could
    be read two ways is mended, also in the old stories: it is the wagon, the table and the tent that stand beside each other, and not the friends. The page says at once that «et sted til venstre» may be right beside.
- **Her stars say why.** After a round, and under the levels, the three stars stand with what each takes, how this round was, and what is missing: «Denne
  gangen klarte du 7. Du mangler 1.», «1 av 2 dager er klar, og det var i dag. Den andre kan du ta i morgen.» The same on the globe. The rule is as it was.
- **Perlekoden: "Hva tror du rad 1 blir?"** Before Kjør she may lay row 1 as she thinks it will be (G), and it stays over the real row. No points, and
  Kjør works as before without it.
- **Perlekoden: "Noe er galt" has four programs to mend**, each with a fault of its own kind, and the four questions beside the picture of the goal.

### Changed
- **"Neste" is what comes first when a round is over**, in all the games and on the globe: a new round of the same. It said "Spill igjen". In the week's
  practice, where the next round would be the same words over again, it is the next of the week's own ("Neste: Øveord").

### Fixed
- The week's row in Øv og lek has a shelf of its own with a picture on each card, and a game that stands there no longer stands below as well.
- A page in Øv og lek comes up softly instead of with a cut, and the arrows no longer stop at a button that is switched off.
- For a moment after she started a record, the bar said "Direkte", as for radio. It says so only for what is live.

### Notes
- `docs/research/33` to `41`: science play, PhET, sources for the school week, learning to code, gymnastics, making and cooking, crosswords. The plan is
  `docs/plans/2026-12-26-learning-library.md`.

## [0.9.71] — 2026-12-26

### Added
- **The tablet's learning games work in flight mode.** The page is stored on the tablet and opens without a network, straight
  on the games. Her stars, the new games, her records with their pictures and the bedtime come along. What she plays is sent
  when she is home again, and counts on the day she played it (up to 500 rounds, 60 days).
- **"Klar for tur"** under her records: it is looked up, and says when everything is on the tablet.
- Away from home a record can be looked at, and the page says that it plays when she is home again.

### Fixed
- A tablet that had once opened the younger child's page kept a part of it, and could have opened that one without a network.

## [0.9.70] — 2026-12-25

### Fixed
- The tablet's icon on the home screen opened the younger child's page, and a record pressed there would have played in his
  room. It opens her page now. A tablet that has not been set up says so, and never shows anybody else's records.

### Changed
- Lying down, the tablet shows her covers seven in a row, so a small wall is seen whole.

## [0.9.69] — 2026-12-25

### Added
- **The older child's wall on her tablet**, at `/nettbrett`: her covers, and Øv og lek with every game she has. Laid out for
  a finger, upright and lying; four of the puzzles are wide, and ask her to turn the tablet. The music comes from her own
  speaker, so a tap on a cover opens the record and plays nothing, and the button says "Spill på høyttaleren".
  - Bedtime holds there as on her laptop, and her stars are the same.
  - Not there: the shop, search, the globe, retro games, Synthen, Synge, messages, the light and the alarm.
  - The page reaches this server and nothing else, and says so to the browser (a content security policy).
  - The kiosks' own pages are the same files as before, to the byte.

## [0.9.68] — 2026-12-25

### Added
- **Bedtime for each child**, in /admin under Oppsett: from a time in the evening until a time in the morning everything
  sleeps but the music. The games, the videos, the studio, Spillrommet, Synge, Synthen, Verden rundt and Meldinger
  close. The records, Platebutikken, the alarm and the light go on as before. None is set from the start.
- **"Gjelder fra"**: the first evening it holds. In a holiday, set it to the first day of school: until then there are no
  limits, and the bedtime comes back by itself.
- The child is told five minutes before: a line on her page, a moon on his. A film and a round in "Spill og øv" may end,
  and a game in Spillrommet keeps the place and goes home.

### Changed
- The switch that let the games on her wall sleep from 19 to 7 is gone. Bedtime takes its place, for everything. Until you
  set one, nothing sleeps.

## [0.9.67] — 2026-12-25

### Added
- **The games in Spillrommet have a player of their own** (still off until you turn it on in /admin). A game starts in
  about a second, straight on the page, with no menus and no English around it. Esc, or Select and Start held on a pad,
  goes home; the space bar or a tap pauses. The arrows, Z, X and Enter play without a pad, and two pads are two players.
- **The place in a game is kept by itself**, for each child: on the way out, at a pause, and every two minutes. Next time
  the game goes on where it was. "Start på nytt" on the pause page begins it again.
- **The box shows where they were**, on a small screen in front of it, and her games room has a shelf of its own for the
  games she played last.
- **A list for each child** in /admin, under Spillrommet: tick the games they should have, and the ones that are good for
  two, which get a small mark on the box. All games stand there until you choose.
- **The sound follows the kiosk's own volume and limit**, from the first note.
- After ten minutes with nobody there, the game keeps the place and goes home, and the screen may go dark.

### Changed
- Only games that will start stand on the shelf. /admin says which ones RomM has no file for, and how many are for
  consoles we cannot play yet (Nintendo 64 and PlayStation).
- On a pad, both the lower and the right button choose in her games room, and Select goes back.

### Fixed
- When a game cannot be read, or RomM is away, there is a sleeping picture and the way home, instead of code, a black
  page or an English menu.

## [0.9.66] — 2026-12-25

### Added
- **"Fargene mine" in Perlekoden.** A box of beads with a room for each of 16 colours (eight new: oransje, lysegrønn,
  turkis, lyseblå, lilla, beige, lysebrun, grå). She taps the colours she has at home, and only those are offered when she
  writes a program. The three cards use her colours too. A pattern with a colour she has taken away still opens and runs,
  and "Perle den" says which colour she has not ticked. The choice is kept on the server with her shelf.
- **Mål og les av** (off until you turn it on in /admin, under "Nye spill"): read a ruler, a kitchen scale, a measuring jug
  and a thermometer, from 2. to 7. trinn. When she has answered, the drawing counts the spaces for her.
- **Kodeknekkeren** (off until you turn it on): some guesses with their answers in words, and one code that fits them all.
  Five levels, a notebook to think in, and help that shows where to look and then why. A wrong try costs nothing, and only
  asking for the answer counts as a miss. A long code she leaves waits for her.
- **Hvem eier hva?** (off until you turn it on): short stories where she reads the clues and works out who has what, on
  four levels. She can ask which sentence helps now, and what it says. Only asking for the whole answer counts as a miss,
  and a story she leaves waits for her.
- **A "Hint" button in the English games**, with a short line in Norwegian: for the words of 2. to 4. trinn, and for every
  sentence. It costs nothing to use. The key is H, and ↓ where she writes.
- **A gamepad steers all of his page.** The cross or the stick moves, the lower and the right button choose, Select goes one
  step back, the two others pause, and the shoulders are the volume, within his limit. It never reaches the parent's
  settings, and it does nothing when the screen has gone dark, so a pad in a drawer cannot start a record. The pad must
  first be paired with the laptop.

### Changed
- In Øv og lek the thinking games have a column of their own when there are more than two, so the page fits her screen
  without scrolling.
- In Perlekoden the count beside the board shows only the colours the program uses.
- After a wrong answer in the English games, a line that helps her remember stands under the right one.

### Fixed
- In "Noe er galt" a chessboard is right whichever colour is in the corner. Mending the first pair of lines instead of the
  last was not seen as right.
- In the games room a stick that rests to one side no longer moves the light by itself or stops the rest of the pad, and a
  sensor that calls itself a joystick is not listened to.
- In Perlekoden a line with 14 beads deep inside repeats no longer pushes the program under the buttons.

## [0.9.65] — 2026-12-25

### Added
- **Her whole page works with a finger.** The kiosk she has is a touch screen, and the page was made for its keys and its
  trackpad. On Synthen's keys each finger now plays its own note, so she can press a chord, or draw a finger along them. A
  short flick moves one record in Platebutikken, and a swipe turns the page in Samlekort. In Synge a song text without
  timing follows her finger. In an order question, a tap on something she has set takes it back. "Ta ut av topp 10" is on
  the record's page, and the line that says "Trykk Z" hangs the record up again when she taps it. The volume, "Lukk" and
  the other small buttons are larger. The keys and the trackpad work as they did.
- **New games each have a switch of their own in /admin**, under "Nye spill", and are off until you tick them. She has a new
  game within five minutes.
- **Perlesudoku** (off until you turn it on): sudoku with beads in colours and numbers, on three levels: 4 x 4 to learn on,
  and two kinds of 6 x 6. "Vis meg hvor" points at a square she can solve now, and then says why. A bead that breaks a rule
  says which rule. Only asking for the whole answer counts as a miss, and a big board she leaves waits for her.
- **Perlekoden** (off until you turn it on): she writes a small program of four words (legg, ny rad, speil raden, gjenta),
  and the page lays the beads by it. Three cards to start from, a shelf for the patterns she keeps, and "Perle den", which
  shows one row at a time while she beads it on a real board. No points and no sound.
- **Verden rundt: landene** (off until you turn it on, and Verden rundt must be on too). Every country and area on the globe
  answers a tap: name, flag, capital, how many live there, languages, money, one small fact, and how large it is beside
  Norway. A digital clock shows what time it is there, and the globe has day and night. A line runs from Oslo with the
  kilometres. "Finn landet" is a game on four levels where a miss says how far away she is, "varmere" or "kaldere". Her
  passport gets a stamp for each country she has visited or found. She can come nearer with a button, + and −, or two
  fingers. Music is as before: only from the lists you have, and never by itself.

### Changed
- **The button at the top left says where it leads** also inside a game: "Nivåene", or "Hylla" and "Koden" in Perlekoden.
- With the countries on, + and − bring the globe nearer. The volume is then on the laptop's own keys and in the strip below.

### Fixed
- **A tap on her resting screen no longer starts the radio.** Under the screen saver, the listening scene, the wall asleep
  and the light before the alarm lies the wall, and the tap that woke it also pressed what was under the finger. Now it
  only wakes it, as a key does.
- **A double tap on a record no longer plays a song from it.** The first tap opened its page and the second landed on a
  song there. In the games the second one answered the first question.
- **The page can no longer be zoomed with two fingers**, and a long press brings up no menu and marks no words.
- **Every door in her top bar can be reached.** With Verden rundt on, its door stood half outside the screen, and Synthen's
  wholly outside. They now show their picture and their key. The bell and the bulb are gone while there is no alarm and no
  light to show.
- **Samlekort fits her screen.** The cards on the right and the way to Platebutikken were cut at the edge, and the arrows lay
  on the cards.
- **A sum is written where it should be**, also after she has tapped beside the field.
- **A double tap on a message sends it once.**

## [0.9.64] — 2026-12-25

### Added
- **The home's own dashboard can look after the kiosks.** With a key of its own (`KIOSK_ADMIN_TOKEN`) it sees how each
  laptop is and can reload the page, restart the browser or the laptop, and turn the screen on. The key opens nothing else,
  and the answers do not say whose kiosk it is. Off until the key is set.
- **She sees what plays, and can turn it down, everywhere.** A slim strip at the bottom of Platebutikken, Samlekort, the
  games, Synge, Synthen, Verden rundt, Meldinger, the search and every other page shows the record, pause, next and the
  volume. The rooms end above it, so nothing is hidden, and it never takes the keys from a game. The laptop's own volume
  keys now work in every room.
- **The globe can be spun.** In Verden rundt she turns it with a finger, the mouse button held, or two fingers on the
  trackpad. A flick keeps it turning, a touch stops it, and when it has slowed it settles on the nearest country and shows
  its records. It only took taps before. The arrow keys and a tap on a flag work as they did.
- **Klokka has a real digital clock.** Every task that names a digital time shows it on a lit display, as on an oven or a
  train: "Hva er klokka?", the time between two clocks, and when the film ends. Where she writes the time herself the
  display is empty, and her keys light it, in whichever way she writes a time. Once she has answered it shows the right one.
- **The volume limit is set in /admin, for each kiosk.** "Høyeste volum" stands under the speaker: 10 to 100, or the
  server's own limit. A lower one holds at once, also for what is playing. It takes the parent's login, and the page says
  what it is there for. The child's own page shows the new steps without being reloaded.

### Fixed
- **Her speaker has its sound after a restart.** Her laptop does not notice the plug in its headphone socket. It played
  through its own loudspeakers, and after a restart it could be silent. The socket is now simply her speaker, set at boot by
  the sound system itself (`audio_jack_is_the_speaker` in the kiosk's `host_vars`; off on other kiosks).
- **The laptops' built-in microphones stay off.** They were switched off at boot, and the sound system switched them on
  again a second later. Nothing listened to them. Now the sound system itself keeps them off, on both kiosks. The USB
  microphones work as before.

## [0.9.63] — 2026-12-25

Christmas Eve on both kiosks: what was mended while the children played, and what was built that night.
**Off until you turn it on in /admin:** Snurr, Lysløypa, Dunk, the lights under his pads, the three new
sound sets, and Synthen on her wall. The rest is there at once.

### Added
- **Snurr: he bends his own record (pad 9).** His record fills the screen, with its cover on the label and a
  flamingo's beak for a needle. While he holds a pad something happens to it: the first column chops a beat
  in pieces, the second scratches, drags, pulls the plug or turns it round, the third takes it under
  water, the fourth gives it echoes; further up is more. He lets go, and the song is where it would have
  been. Off until ticked in /admin.
- **"Synthen", an instrument room on her wall** (off until a parent turns it on in /admin). With a synth or a
  keyboard plugged into her kiosk, "Synthen" stands in the top bar, and E opens it. She plays, the kiosk makes the
  sound, under her volume ceiling and together with the record if one is on. Eight sounds, each a picture and a world of
  its own: a piano's strings, a 1970s electric piano, a church organ, a music box, a marimba in a meadow, northern
  lights, a spaceship and a choir of cats. What she plays comes up from the keys, a chord is named while she holds it
  ("C-dur"), and N writes the notes' names on the keys. Without a synth the letters are the piano. Nothing is recorded,
  counted or sent anywhere.
- **The synth can never take the sound away from the speaker, or be taken for a microphone.** It is a sound card too.
  PipeWire on both kiosks is told to leave it alone (by its USB number), `platebunken-synth-check` on the kiosk says
  whether that works, and Synge and the studio never pick it. One press that a keyboard sends as several notes is played
  once. Nothing changes for the microphones, the speakers or the pads.
- **Lysløypa: he learns a tune by following the lights.** A new game on pad 10, off until a parent
  ticks it in /admin. A ski trail through a winter forest has one lamp for each note. The song's own
  creature plays it first; then the song waits for him: the next pad glows, he hits it, its lamp
  lights, and a small band follows at his speed. Piece by piece, then all of it, then free playing
  over two chords, and a fire at the end. Five songs, chosen by picture: Bjørnen sover, Lisa gikk til
  skolen, Bjelleklang, Mikkel rev and Fader Jakob (tunes only, all free to use).
- Each pad has one tone for good, the same in every song (C major, plain rows). Each time he manages
  a piece without the light, the light waits a little longer, a soft hum before it, and the evening
  in the forest gets later. No points, nothing is ever wrong, no pad is silent, and nothing he plays
  is kept: the kiosk's page remembers only how long each piece waits. His record waits meanwhile.
- The whole game works with Enter alone: it plays the note the song waits for. The arrows choose
  another pad, 1-5 a song, Space pauses, and ‹ or Esc goes from the song to the songs to the games.
- **Dunk, a groove game (pad 11).** A band plays, the drummer sits down, and he has the place: the
  foot first, then a hand, then both. A soft helper carries the beat when he stops and goes quiet when
  he has it. Eight grooves, from "Kjempen går" to "Toget". Pad 8 is for two: the left half of the pads is
  one child's foot, the right half the other's hands. Off until ticked in /admin.
- **Lesedetektiven, a reading game on her wall.** 28 short texts for 2nd to 5th grade: stories, facts,
  recipes, timetables, notes on a door. She reads on the left and answers on the right; after a wrong
  answer the sentences that hold the right one turn yellow. Four texts a round at 2. and 3. trinn, three
  at 4. and 5., and the next round has others. Written for this game; a parent should read them once.
- **The learning games: stars that mean something.** One star for a finished round, two for eight of ten
  right at the first try, three for nine of ten on two different days. The stars she has are kept, and
  none ever goes down. Her own answer stands beside the right one, with the whole fact under it. What she missed comes once
  more at the end, uncounted, and up to three come back another day. "Passer nå" marks the level that
  fits her; she still chooses.
- **"Ukas øving"**: the week's times table and practice words from the school plan. /admin → Uka proposes
  them; nothing is on her wall before you press "Bekreft og vis henne". Below it, the week says per game
  what she missed most and whether a level is too easy or too hard.
- **The lights under his real pads follow the screen.** Dim where there is something, bright when he
  hits, slow breathing where he can try, dark where there is nothing: in the studio, the chooser, every
  game, and on all sixteen when a game is paused. The colours are those of the pads on screen, much
  dimmer from 19 to 7. PAD BANK on the pad moves the screen at once. Off until switched on in /admin
  (Oppsett, Studio, "Lys i padene", with three strengths), and `scripts/pad-light-test.py` comes first:
  six steps by hand beside the pad. Nothing is ever stored on the pad, and its own colours come back.
  Needs the new helper on the kiosk (Ansible, tag `kiosk`).
- **His own sounds on the pads.** A new kit for bank 2, the yellow sleeve with a microphone: sixteen
  sleeping creatures. With the microphone on (● or M) he holds a pad, makes a noise and lets go; the
  creature wakes and says it, and that pad says it from then on. At most three seconds each. A pad
  that has a sound is recorded over only after 0.4 s of holding, and keeps the old one if he said
  nothing. Nothing is recorded with the microphone off, and nothing but what he holds a pad for.
- The sounds are kept on the server, one for each pad and only for his profile, and come back after a
  reload. /admin (Oppsett → Studio) lists them, plays them and deletes them one by one, and "Slett alt
  han har laget" takes them too.
- **Three new sound sets for bank 2: vehicles, the house, the forest.** 48 recordings, all free to use
  (CC0 or public domain; CREDITS.md says where each is from). Off until you have heard them: /admin →
  Oppsett → Studio → "Nye lyder i kassen", one switch for each set. The kits he knows have not moved.
- **Three new voices, on both kiosks.** The ghost whispers: his words on noise instead of tone, with a
  breath of wind. Under water is muffled and swaying, with bubbles that rise while he speaks. The
  singing robot says it on a held chord, and takes the next chord after a pause. Each has a picture,
  and the singer dresses for it: a sheet that floats, a diver's helmet, a tune on a robot's head.
  Live they are at most 27 ms late, and about as loud as the other voices, quiet or loud.

### Changed
- **One order of voices on both kiosks**, the most different first: mouse, giant, robot, alien, ghost,
  choir, under water, echo, cave, singing robot (keys 1-9 and 0, his pads 1-10).
- Stadium, telephone and wah have no key or pad any more: they changed a voice the least. Songs
  made with them still show their picture and play.
- The alien answers sooner.

### Fixed
- **His videos are as loud as his records.** They were far louder at the same volume step, for two
  reasons. The volume of a video was a plain fraction where the speaker's is in decibels: it now
  follows the curve the pads use, so a video moves with the record. And a video played as loud as
  it was mastered, while Music Assistant brings every record to -14 LUFS: the server now measures
  each video once (ffmpeg, EBU R128) and the page turns it by the difference. A quiet video is
  raised by 6 dB at most, and never above his ceiling.
- The videos already on his list are measured by themselves after the update, one at a time, at low
  priority and never beside an import. Until then, and when one cannot be measured, a video plays
  as if it were loud (5 dB down).

### His kiosk: added
- **The arrows reach everything.** An arrow with nowhere left to go among the covers goes on to the
  shelves, the volume, the buttons and the games, and Enter presses what is lit. The numbers open a
  shelf, a track or a game, V the record's video, Tab the next part of the screen, Esc one step back.
- **The microphone over anything he does.** ● on the pad, or M: his voice comes out as a mouse, a
  giant, a robot or an alien over a record, a film or a game (N, or the last knob, for the next). It
  records nothing, turns itself down when it howls and off after three minutes without his voice.
- **The studio has a place on the shelf rail**, the last one, so there is a way in without the pad.

### His kiosk: changed
- **Space pauses what plays, and plays on**, on every screen and in the games. Left and right are no
  longer the volume on a record's page: they turned his music down to nothing. + and − still are.
- **The games are chosen on his pads.** The chooser shows his sixteen pads, each game on its own; a hit
  starts it. On the pad, ‹ is one step back everywhere and › is the games.
- **His pads are drawn in the corner of every game but Bandet**, and light where it wants a hit. The
  games show their own first move, are brighter, and end at once with one press.
- **"Syng med" is now "Stemmer".** He says something, hits a creature, and it says it: ten creatures,
  and backwards, slow, fast, in a stutter, as himself or everyone in turn. No music until he presses ▶.
- **Easier games.** Kjempe og mus: the left pads are the giant, the right the mouse, however hard he
  hits. Papegøye: a column for each voice. Remiks: the right creatures count, not only the rhythm.
- **A calmer studio screen.** Large pads, two large keys (games, his tracks) and the red one; the rest
  comes when there is a record to use it on, a knob when it is turned, a piano when one is plugged in.

### His kiosk: removed
- **Nothing he sings is recorded by itself**, as Syng med did. His songs from before are still there.
- The goodbye shows: a hit during one started the game again.

### His kiosk: fixed
- **A record that ends no longer throws him out of the studio or a game**, his loop no longer plays on
  under a game, and a game waits ten minutes, not two, before it is taken for left.
- **His record carries on after a game.** One that had waited more than 30 seconds stayed stopped.
- The screen no longer goes dark while he plays the pads or sings.
- The parent's keypad has a house to leave by, closes after 30 seconds, and keeps the digits typed.
- **After a restart the kiosk could be silent**, known to Music Assistant as another player. It can now
  be given a fixed player id (`squeezelite_mac`, Ansible).

### Her kiosk: added
- **One way back, always top left**: a button that says where it leads ("Veggen", "Butikken") and does
  what Esc does. "Spill og øv" has a door in the top bar too, with a moon while the games sleep.
- **"Fest på veggen" on what is playing**, when the record is one she may hang up. A heart on one of
  its songs hangs it too; before, the heart only told her to hang the record first.
- **Synge without a song.** She says something, presses a voice, and it says it, also backwards (B) or
  slowly (S); M is her own voice. With a song: how long until she sings, and words without timing
  drift along with it. A song paused for long is kept, and Space starts it again from the top.

### Her kiosk: changed
- **The alarm never speaks.** With no station or record chosen it plays a soft music box that grows
  over 22 seconds, instead of "God morgen!". If that cannot be played, a station from her shelf rings.
- **A message is a bubble above her records**, covering none, and new until she has seen it ("Lest").
- **Space only pauses and plays on**, in every room and from a resting wall. Buttons take Enter, and in
  the shop F, Enter or the button takes a record home.
- **Everything is larger on her big screen**: the small words, the pages over the wall, the games.
- **Spill og øv: many more words, sentences and questions**, no question twice in a round, and wrong
  answers that are the usual mistakes. More right answers count ("9:10", "0910", "90 min", "mom").

### Her kiosk: removed
- **Nothing is read aloud any more**: no "Les opp" (O), and messages do not read themselves.

### Her kiosk: fixed
- **The fans.** The lit wall drew a new 4K picture 60 times a second. Light and weather now move in
  slow steps and stand still 45 seconds after her last touch; the ribbons rest when it is silent.
- **The volume bar shows the speaker's real level**, also after a phone or the alarm has changed it.
- **A record paused for over 30 seconds stays on the wall** (up to 12 hours); it used to vanish.
- What she writes goes to Telegram at once; it could wait most of a minute.

### /admin and the server: added
- **"Spillene på veggen hennes sover fra 19 til 7"** can be switched off (Oppsett).
- **"Padene mot platen"**: how loud his pads are against the record, moved here from his studio.
- **A ring that went wrong is told**: under the alarm in /admin, and in Home Assistant's Musikk-sjekk.

### /admin and the server: changed
- A message says when she has seen it ("Sett kl. …"). The choice of reading voice is gone.
- An old /admin tab can no longer put an old list of playlists back over a newer one.

### /admin and the server: fixed
- **What you are writing stays**: ready-made messages, light moods, playlist names and the alarm time
  are not drawn over before they are saved. Two quick presses on "Send" send one message.
- "Legg til igjen" on a record you once turned down puts it in the queue; it did nothing.
- A video that waits for you no longer drops out of the import list when many came after it.
- A bad hour at Qobuz no longer empties a chart list, makes a second one, or hides records for hours.

## [0.9.62] — 2026-12-22

### Fixed
- **The page no longer dies after some hours.** Once a minute it asks for the things that are
  switched off (his videos, the games room), and each unread answer kept a file open in the
  browser until it hit its limit: about every 8 hours on his kiosk, and an expected 16 on hers.
- **Playing in the studio had the same fault, faster.** The page reports that he is playing up to
  twice a second and never read the answers, so roughly ten minutes of steady playing could have
  been enough. Both now let go of every answer they do not read.

## [0.9.61] — 2026-12-19

His kiosk gets a present too, and the pad unwraps it. Nothing changes on his kiosk until a
parent wraps it in /admin.

### Added
- **The present on his kiosk.** /admin → Oppsett → "Julegave på kiosken": tick the studio (with
  the games ticked under it) and his videos, and press "Pakk inn". They switch off at once and stay
  hidden; his kiosk works as before. The moment the JP-1 pad is plugged into his kiosk, a wrapped
  box is on his screen, over whatever he was doing (a record keeps playing). No words to read:
  every pad hit makes the box jump and lights one of five dots, and the fifth bursts it open
  (a tap or any key opens it too). The pads, a TV and a star fly out, everything that was inside
  is switched on, and "Slå på padene!": his next hit closes the present and he is in the studio,
  already playing. A dark screen is woken within a minute. "Ta bort gaven" takes it away unopened.

## [0.9.60] — 2026-12-19

### Changed
- **The present fills her screen.** The box, its records, the words and the button grow with the
  screen, so on her large panel the present is about one and a half times larger. The records
  that fly out sit clear of the text.

## [0.9.59] — 2026-12-19

Her kiosk becomes a present. The first time it is switched on after a parent has wrapped it, her
wall opens with a wrapped box with her name on it. Nothing changes until a parent wraps it.

### Added
- **The present.** A wrapped box in the snow, "God jul" and her name. Any key or a tap opens it:
  the lid flies, records and confetti come out, and it says the wall is hers. Shown once: opened
  is opened, on any screen, also after a restart.
- **A round of her wall** after the present: her records, the sound, her light, messages and the
  shop's door, one at a time, with the key for each. It ends at the shop, where the shop's own
  round and "Velg 3 plater å starte med" take over. Esc skips it.
- **`pb profile <id> --gift`** for the parent: `arm [<when>]` wraps the present from a moment
  (so it cannot show before the day), `off` takes it away, `status` says where it stands.
- **`pb profile <id> --gift fresh-start yes`**: a wall as on the day it was made, for a kiosk a
  parent has tried first. Her records come down, what was played and hearted is forgotten, and
  the shop's round and the starter pack are new. Playlists, light, alarm, school plan, radio,
  chat contacts and every switch stay. A record taken down returns to its place if she takes it
  home again.
- `?vis=gave` shows the present for a parent, and opens nothing.

### Changed
- While the present or its round is up, the wall does not fall asleep, and the shop's invitation
  and the season's line wait.

## [0.9.58] — 2026-12-18

A games room on both kiosks, as a first try: the family's retro games, played with a gamepad.
**Switched off** for both children until a parent turns it on in /admin.

### Added
- **Spillrommet.** His crate gets a gamepad button on the rail, with a wall of game boxes and each
  console drawn under its games, so he needs no reading. Her wall gets a "Spillrommet" door and a
  room with a shelf per console. The games and their covers come from the family's RomM library;
  playing happens in RomM's own player, shown inside a Platebunken page.
- **A way back that a child cannot hit by accident:** hold the house in the corner, or hold
  Select and Start on the gamepad for two seconds. Coming back lands on the game just played.
- **/admin → Oppsett → Spillrommet:** one switch per child, off from the start. Off, or with no
  RomM set on the server, nothing about games is shown or answered.

### Not tried yet
- The real player in the frame, a real gamepad, and whether gamepad play keeps the screen awake.
  That is what this release is for.

## [0.9.57] — 2026-12-17

A review of the whole project: the faults most likely to spoil Christmas, fixed, and the studio
and both karaokes made kinder before they are given. The studio and Synge stay switched off.

### Fixed
- **The server no longer stops** when a cover is cut off halfway, or when Music Assistant is
  upgraded to a version it cannot speak. Either used to take both kiosks down.
- **Music Assistant away at start:** the server used to pile up connections that all came back
  at once. It now keeps one.
- **Her wall no longer hangs on a slow answer.** Every request gives up after a while, and she can
  always leave the shop and the starter pack, also while a record is on its way home.
- **Sleep timer:** a restart while Music Assistant was away could mark her asleep and leave the
  music on all night. The timer now waits until it knows.
- **Alarm:** turned off or moved during the rising light or a snooze, it no longer rings at the
  old time.
- **Backups are checked** before they count. A backup cut short used to leave an empty file that
  passed as the day's backup.
- A record that was rejected can no longer be put back in his crate from a stale /admin tab.
- `pb` commands wait for the server instead of failing with "database is locked".
- A video seek or a closed tab lets go of the file; Konsert and Papegøye let go of their sound
  when they end; her wall's ribbons rest behind Synge and Spill.
- A song whose words failed to load is asked for again after a minute, not half an hour.
- The secret scan now sees private keys (its pattern was never applied).

### Changed
- **The parent's switches take the parent's login**: videos and their hours, the studio's games,
  light, microphone and knobs, and the reading voice. They could be set by anything on the
  network. /admin is unchanged; the kiosk's own settings screen keeps what it had.
- **Studio (hidden): the scissors cannot cost him his last chop.** They refuse a silent stretch,
  the new chop plays a taste and is as loud as the kits, his four newest are kept, and the chop
  has a sleeve in the kit box.
- **Studio: what he plays is kept.** A take saves itself when he stops playing or walks away. A
  slip of a key is not kept, so it cannot push his real tracks off the shelf. The stop key stops
  the loop and keeps the beat; play carries on; stop again clears it.
- **Studio: no dead knobs or keys.** The pitch knob has a middle, knobs do nothing behind a game,
  and the back key takes "that bit again" from the crate and a record's page.
- **Studio: a larger, clearer screen.** Pads, cover, game tiles and his discs are larger; the
  keyboard picture is smaller; a playing track is seen to play; nothing looks tappable that is not.
- **Synge (hidden):** a recording sung to the end of the song, or stopped with pause, keeps the
  music, the title and the cover. A microphone that will not open says so and is tried again. A
  long clear note no longer turns her voice down for the rest of the visit.
- **Syng med (hidden):** coughs and talk near the microphone no longer become songs on his shelf.

## [0.9.56] — 2026-12-15

Karaoke for her wall, ready for Christmas Eve. Hidden until it is switched on in /admin.

### Added
- **Synge: karaoke on her wall.** With a USB microphone plugged in, "Syng" at the bottom of the
  wall (or Y) opens a room with the song's words, large, and dots that count her in after a pause.
  Ten voices, her own volume, and one or two microphones at once. Without a microphone, "Syng med"
  shows the words as before.
- **"Ta opp"** keeps up to 90 seconds of the song and her voice. The six newest are stored on our
  server only. /admin has the switch (off) and a button that deletes the recordings.
- `kiosk_karaoke` (Ansible) lets a kiosk's page use a USB microphone and keeps the last 92 seconds
  of the record in memory for recordings. Off by default.

### Fixed
- The telephone, robot, giant and cave voices were far louder than the others, in his Syng med too.
  They are now about as loud as the plain voice, which also makes a howl less likely.

## [0.9.55] — 2026-12-15

His Christmas studio keeps what he makes, and Bokstavbandet gets your voice. All of it stays
hidden while the studio is switched off in /admin (it is).

### Added
- **What he makes is kept.** His Syng med songs (the newest six) stay on the shelf, his band in
  Bandet comes back as he left it (style, what plays, mutes, volumes and his voice takes), and
  each bank keeps the kit he chose, through a reload or the kiosk being switched off. /admin shows
  how much is kept, and its clear button clears it.
- **Bandet: hold a voice cell to empty it** for a new take; the back arrow brings it back.
- **/admin → Oppsett, his kiosk: letter sounds for Bokstavbandet.** Record each letter's sound
  ("sss", "mmm") in your own voice. When a new letter comes in or is called, the game says its name
  and then your sound. Open /admin over https to record.
- **His name's letters first.** Type his name in the same place; only its letters are kept, and
  Bokstavbandet brings them in first.

### Fixed
- The studio's kit box no longer moves the pads and the bank keys when it opens, or when its key
  turns up.

## [0.9.54] — 2026-12-15

Getting his Christmas present ready, so 24 December is one switch.

### Changed
- **/admin → Oppsett: the studio's games can be ticked while the studio is off.** Choose his games
  now; he sees none of them until "Studio på kiosken" is turned on (then reload his kiosk from
  /admin, as it offers).

### Removed
- The record guard's "wait" mode, which only the retired game "Plata venter" used. A game's claim
  on his record now means one thing: the record is paused while the game runs.

## [0.9.53] — 2026-12-15

All of this is his Christmas studio on kiosk-1, and stays hidden while the studio is switched off
in /admin (it is). Each game is its own switch under /admin → Studio, all off by default.

### Added
- **Four full-screen games replace the first nine.** Remiks, Papegøye, Kjempe og mus and Konsert
  take over the whole screen when he starts one from the studio's games shelf: the scene opens out
  of the cover, his cover is the sky and its colours, and the JP-1's pads and the keyboard play a
  strip of sixteen keys with how hard he hits. The game plays his own record: a demo beat at once,
  then the record from his speaker at a bar line, and the speaker waits until the game ends.
- **Syng med:** karaoke with no words. A singer on his record sings with him, his voice becomes a
  ribbon across the screen, and ten pictures (or the pads and keys) turn his voice into echo,
  stadium, choir, mouse, giant, robot, alien, telephone, wah or cave. What he sang lands on a small
  shelf to play again (not saved). Needs the studio microphone.
- **Bandet:** a band of characters over a grid of loops (drums, bass, chords, melody, his voice
  and his record). Everything starts on the next bar; tap a character to mute it, hold it to hear
  it alone, the big arrow undoes. The JP-1's knobs are the volumes, the tempo and a filter.
- **Telletromma and Bokstavbandet**, learning games: a number and its dots, counted aloud hit by
  hit; four characters with a letter each that sing on his record's beat. Numbers and letter
  names are spoken by Home Assistant's Piper voice (chimes if there is no voice).
- **Nine more pad kits** on the JP-1's › (808, lo-fi, percussion, bass, synth stabs, piano,
  voices, orchestra hits, effects), and **a box of sleeves**: a key beside the pads opens every kit
  as a picture, and a tap puts that kit on the bank that is up.

### Changed
- The demo beats are made before he asks for a game, so a game opens at once.
- Game keys are never smaller than 76 px, on any of the kiosk screens.

### Removed
- The nine first-round studio games (Ekko, Kjempe, Lysjakt, Plata venter, Lysrutenett, Huskespill,
  Gjøk, Søskenduett, Følg lysene) and their /admin switches. Switches set for them are dropped.

### Fixed
- The scissors no longer shake when pressed again while a cut is being made.

## [0.9.52] — 2026-12-14

### Added
- **Rewind, forward and a scrubber in his video player.** Back and forward jump 10 seconds; the
  scrubber is dragged or tapped to any point, and while he drags, the frame nearest that moment
  shows above his finger. The controls show when he touches the screen or pauses and fade a few
  seconds into playing; the first tap while they are hidden only shows them.

### Changed
- In the video player, left and right on the keyboard jump back and forward (as on YouTube);
  volume is on + and −.

## [0.9.51] — 2026-12-14

### Fixed
- **/admin → Videoer shows the playlists you follow first**, with their link, under "Spillelister
  som følges". They were kept all along, but listed below the empty input box and its hint, out of
  view on a phone, so a followed playlist looked lost after a deploy.

## [0.9.50] — 2026-12-14

### Fixed
- **Imports no longer fail or queue up waiting for Jellyfin.** Jellyfin only notices new files on
  the NAS at its scan, so each import waited 10 minutes and was marked "Feilet", holding up the
  rest. Now an import ends when its file is in the folder; a read-only check every 2 minutes (only
  while something waits) moves each video to "Til godkjenning" when Jellyfin has it. /admin says to
  scan the library in Jellyfin, with "Sjekk Jellyfin nå". Imports 0.9.48–0.9.49 failed this way
  wait again by themselves. The server never asks Jellyfin to scan.
- **Suggestions leave out audio-only uploads:** YouTube's automatic "Topic" channels, "(Audio)",
  and titles that do not say "video".

### Changed
- **Faster conversion:** what is already right is copied, not encoded again: H.264 video or AAC
  sound is kept, so a video that only needs new sound or a new container takes seconds.
  Downloads fetch four pieces at a time, and the copy to the NAS no longer stalls the server and
  runs while the frames are made.

## [0.9.49] — 2026-12-14

### Added
- **Video suggestions from his records** (/admin → Videoer, "Forslag fra platene hans"): "Finn
  forslag" looks up the official video for each song he plays most (one YouTube search each,
  metadata only) and offers the best match, saying which song and how often he played it. "Hent"
  fetches it like a pasted link, and it waits for approval; "Ikke denne" hides it for good.
- **Followed YouTube playlists** ("Spillelister som følges"): link an unlisted playlist once; the
  server looks at it every hour (and on "Sjekk nå") and fetches what is new, which waits for
  approval. A private playlist cannot be read without an account, and /admin says so.
- A video the parent rejects, deletes or hides is never fetched again from a followed playlist or
  offered as a suggestion; pasting its link by hand fetches it after all.

### Fixed
- **A chosen video starts by itself in Safari too.** Safari refused to start sound on the
  finger-down press his screen acts on; the player now tries again on the same press's release.
  (Chrome and the kiosk already started it.)
- When Jellyfin has not found an imported file, /admin now says to scan the library in Jellyfin
  and press "Prøv igjen" (Jellyfin does not notice new files on the NAS by itself).

## [0.9.48] — 2026-12-14

### Added
- **His music videos on kiosk-1** (docs/plans/2026-12-13-music-videos.md). **Off by default:**
  the parent turns them on in /admin → Videoer (the owner's plan: Christmas). Nothing runs without
  the Jellyfin keys and `VIDEO_PROFILE_ID`; with them and the switch off, his routes answer 404
  and his screen is unchanged.
  - **His video shelf:** a fifth slot on his rail, a TV, shown only while videos are on. Behind it
    the same 3x3 wall as his records. A video tied to one of his records wears that sleeve with a
    small screen; the focused tile's screen grows and plays a 3-second silent preview clip after a
    beat (its frames where no clip was made). New, unwatched videos lead with the "Nytt" star;
    then the most watched; then the playlist's order.
  - **The player:** full screen, his record paused under it and carried on after; tap to pause;
    volume follows his blocks inside the room's ceiling. At the end, nothing plays by itself:
    "again" (largest, first), the next video, and the record it belongs to.
  - **A TV mark on a record in his crate** that has a video: pressing it plays the video.
  - **Video hours** (optional, /admin): outside them the shelf is there but asleep.
  - **Approval:** an imported video waits in /admin ("Til godkjenning") with its frames and preview
    until the parent approves it; "Avvis" deletes the file. The parent picks its record (or none;
    else matched by artist and song) and its picture (YouTube's thumbnail or one of its frames).
  - **Frames and preview clips** (server/videoAssets.ts): ten stills and a 3-second clip per video,
    made by ffmpeg at import from the local copy, and for videos placed by hand from the folder.
  - **Schema v12:** `video_import`, `video_choice` (record, picture, first seen) and `video_watch`.
  - **Jellyfin client** (server/jellyfin.ts): a dedicated non-admin user logs in with
    `AuthenticateByName`; the token goes only in the `MediaBrowser Token` header and a 401 logs in
    again. Reads the owner's playlist in order, adds and removes entries, finds a new file by name.
  - **The list** (server/videoLibrary.ts): synced every 5 minutes and on "Synk nå", kept in the
    store so a restart has it at once. MP4 with H.264 (8-bit, at most 1080p) and AAC is served as
    it is; anything else is converted once by ffmpeg to 720p H.264 High / AAC with `+faststart`,
    one at a time, keyed by item id and etag, with the reason kept when it fails.
  - **His routes:** `GET /api/videos`, `GET /video/<id>` (the converted copy, or Jellyfin's file
    proxied with Range: 206, Content-Range) and `GET /video/<id>/cover`. Only for
    `VIDEO_PROFILE_ID`, only ids in the playlist; the kiosk never sees Jellyfin or its token.
  - **Import from YouTube links** (server/videoImport.ts, schema v12 `video_import`): parent-only.
    Videos, youtu.be, shorts and playlists (expanded with `--flat-playlist`). Metadata first: live
    streams and anything over 15 minutes are refused with a reason. Then at most 720p, H.264/AAC
    MP4 when YouTube has it, else converted; written into the Jellyfin folder as
    `<Artist> - <Title> [<id>].mp4` with a `.nfo` and a `-poster.jpg`, found in Jellyfin, and added
    to the playlist. One job at a time; a YouTube id is never fetched twice; "Prøv igjen" redoes
    only what is left.
  - **/admin → Videoer** (on his kiosk's page, for the video profile only): a paste box and "Hent",
    the queue with Norwegian states and reasons and "Prøv igjen", the playlist with pictures,
    "Fjern fra lista" (the file stays) and "Slett fila" (two taps), "Synk nå", yt-dlp's version
    and the last failure.
- **The image** gains ffmpeg (Alpine package) and yt-dlp 2026.12.06 (the official musl build,
  checked against its SHA-256), with node as yt-dlp's JavaScript runtime for YouTube.

## [0.9.47] — 2026-12-13

### Added
- **Chat on her wall** (docs/plans/2026-12-12-kiosk-chat.md). Her contacts are a list only the
  parent changes; the database refuses any message to or from anyone not live on it (schema v11
  triggers), and never gives his crate a list at all. On her wall: the top-bar chip "Meldinger"
  (M), a new message dropping from it as a speech bubble with "Les opp" and "Svar", and a drawer at
  the side with her contacts, the whole thread, her presets as big buttons (requests, practical,
  "Hør på denne plata!" with the playing record), "Det jeg har skrevet" (her five newest texts and
  every starred one), a text field with no cap she meets, and "Pappa kan se meldingene". No ticks,
  counts, "seen" or "typing". The page asks every 5 s, also while hidden.
- **/admin → Meldinger:** the switch, her requests as to-dos (also at the top of Uka) to tick off,
  every thread with "hørt", "lest opp", "levert" and "ikke levert", contacts with a one-time
  Telegram join link (10 minutes; a newer link voids the older, a linked contact takes none until
  "Koble fra"), her presets with "Be om", and "Slett meldinger eldre enn …" (two steps).
- **Telegram for the adults** (server/telegram.ts): one bot, long-polled (no webhook, no open port),
  `offset` kept in the store. Strangers get silence and are counted; the parent gets at most one
  summary an hour, and is told of every new, linked or unlinked contact. A message or notice
  Telegram keeps refusing is given up after five tries (kept in the store) and never holds up the
  rest or the poll. Text only: anything else gets "Bare tekst når fram". Off without
  `TELEGRAM_BOT_TOKEN`.
- **The kiosk's device secret** (server/device.ts): `pb chat device <profile>` prints one; the
  kiosk role adds it to the launch URL (`kiosk_device_secret` in host_vars), and the server answers
  with an HttpOnly cookie that her chat needs. Without it her wall stays in note mode.
- `pb chat purge --before <date> [--profile <id>]`. Messages are kept until the parent purges.
- A message may wake her screen (the kiosk's `wake`) from 07 to 19 when chat is on; at night it waits.

### Changed
- **The note became chat.** /admin → I dag's box now writes a message from Pappa into his thread
  with her, read aloud and marked "hørt" as before. The old note is moved into that thread once;
  `/api/note*` and `/api/review/note` are gone. With chat off (the default), or on any device
  without her kiosk's cookie, her wall shows only today's messages from Pappa, read aloud 07–19,
  the way it showed the note. A note written by an older build is moved on the next start.
- Sleep is no longer on M: it stays on its dock button.

## [0.9.46] — 2026-12-13

### Added
- **Verden rundt**, a room of its own on her wall beside Platebutikken (door in the top bar, or
  the V key). **Off until a parent turns it on** in /admin (her Oppsett, beside the chart lists). A dark room with stars, a big turning globe with flag pins, and on the right the
  country's flag, its Norwegian name, a large "Nr. 1 i <land>" and then numbers 2–10. A strip of
  flag tickets along the bottom keeps the chosen country in the middle. ← → turn the globe from
  country to country (west to east), Enter goes in to the records, Enter on a record opens the
  same record page as the shop, with "Ta med hjem"; P plays it, Esc goes back. A touchpad click on
  a flag, a country or a record works too. It opens on Norge the first time, then on the last
  country she visited (kept on her kiosk). A quiet two-note chime when the globe stops.
  Records, not songs: each album once, in chart order, through her filter, ten per country; a
  country with fewer than ten records that week is not shown. Names in Korean or Japanese script
  give way to Music Assistant's Latin name for the song where it has one; a record with no Latin
  title or artist at all is left out, and the next one down the chart takes its place.
- **40 chart lists** instead of 7: the globe's countries (plan 2026-12-12-verden-rundt.md §2.1).
  The owner left out Russia, the UAE, Saudi Arabia and Israel. New lists get a first day spread
  over the week (the least busy day first), so about six are made a day rather than all at once;
  each is then made again a week after its own last time.
- New child route `GET /api/world` (her wall only), read from the chart playlists through a queue
  of its own, so a cold read of forty lists never holds up her shop.
- /admin's chart-list card (her Oppsett) shows each list's records after her filter and whether
  Verden rundt shows it, and when a new list will first be made. "Lag listene som står for tur nå"
  (was "Lag listene på nytt nå") makes only the lists that are due, and a new "Lag på nytt" makes
  one list; a list made by hand keeps its day of the week.
- Bundled for the kiosk, which has no internet: world-atlas's map (ISC), d3-geo and
  topojson-client (ISC), and the flags from flag-icons (MIT).

### Fixed
- Her wall's code named a constant `URL`, which hid the browser's own `URL` from Vite's links to
  bundled files: with the flags bundled, her page would not start. Renamed.

## [0.9.45] — 2026-12-12

### Fixed
- **Topplista and the "Lister" crates were empty** on 0.9.44. Our own chart playlists (in Music
  Assistant's library) name each song's album `qobuz://album/…`, while the album lookup answers
  `qobuz--<instance>://album/…`, so her filter found no album for any song and dropped them all.
  Each song now takes its looked-up album's uri. Measured live: Topp 50 USA 21 records, Sør-Korea 24.

## [0.9.44] — 2026-12-12

### Added
- **Our own chart playlists** (owner: "build and maintain our own playlists, based on top charts").
  Each week the server takes Apple Music's most-played songs in Norway, the USA, the UK, Denmark,
  Sweden, South Korea and Japan (Apple's open per-country JSON; the official charts give no feed a
  program may use), finds each song in Qobuz through Music Assistant, and keeps it in a playlist of
  our own in MA's library ("Topp 50 Norge", …). Songs named in Korean or Japanese script are also
  looked up by their Latin names in Apple's US store. Measured live: 36–50 of 50 found per list.
- /admin's playlist card shows each list (found, when made, why not), puts one in her shop under
  "Lister" or behind her Topplista, and can make them all again now.

## [0.9.43] — 2026-12-12

### Added
- **Her playlists in /admin** (Oppsett → "Spillelistene i butikken hennes"): search Qobuz's
  playlists through Music Assistant (Qobuz's own first), see a preview (songs, records, how many
  explicit songs her filter takes out), add, remove (with Angre), reorder, and give each a row name
  and a heading. Until now only `pb profile --playlist` could. `pb` gained `group <uri> "<heading>"`.
- **A warning when a playlist stops giving her anything**: /admin says "Tom nå" or "Finnes ikke i
  Music Assistant nå" on that row, and HA's Spillelister sensor has an `empty` attribute listing them.
- **Headings in her shop**: crates under the heading a parent gave them ("Nytt", "Norsk", …), in the
  parent's order; within a heading, the crate she uses most comes first (plays and records taken
  home from it, remembered on her kiosk).
- **"Nytt!" on a crate** with records she has not seen in it since she last looked (remembered on her kiosk).
- **"Spilt 4 dager"**: a record she played on three days or more in the last month and has not hung
  up comes on her wall as a quiet tile; its round + hangs it. It never asks her anything.
- **"Syng med"** in the dock when the playing song's words are here (Y did it before, unseen).

### Changed
- **No practical limit on her playlists** (owner: "we dont need a limit?"). Only a guard of 50
  stays, against a runaway script. Each playlist costs Music Assistant two commands every three
  hours, and its albums looked up once.

## [0.9.42] — 2026-12-12

### Changed
- **Up to 12 playlists** in her shop (was 8; owner, 2026-12-12: "make more room"). The shop's rail
  scrolls and fades the edge with more crates beyond (0.9.41). Home Assistant's Spillelister
  sensor keeps the first eight rows in its attributes (its count is all of them), to stay well
  under HA's 16 KB.

## [0.9.41] — 2026-12-12

### Fixed
- **Her wall at 1280×720 (kiosk 2):** the top bar was ~300 px wider than the screen, so Samlekort
  and Platebutikken sat past the edge and the whole wall widened with it (the radio row was cut).
  The wall's column can no longer grow past the screen, and below 1800 px the bar tightens
  (smaller clock without seconds, no words on the round buttons, "2 plater").
- **Platebutikken on a short screen:** the record's name and its buttons fell below the screen
  under 1000 lines. The rack is zoomed down as one piece there, and the words under it tightened.

### Changed
- An empty **Min topp 10** is a small card beside Mine sanger and Øv og lek, not a row of its own.
- Her day's chip, with only the weather to say, shows its picture and the degrees ("−4°C K…" was cut).
- The shop's crates are smaller on a short screen, and the rail fades the edge with more crates beyond.
- While her wall has fewer than five records, the shop's button reads "Hold for å ta med hjem".

## [0.9.40] — 2026-12-11

The same code as the tag v0.9.39, which was built without its release notes and with the
version still saying 0.9.38; v0.9.39 was never deployed.

### Added
- **"Again!"** (owner, 2026-12-11: "he likes to repeat sections of tracks"). The JP-1's **‹**, or
  the new key beside the record key, loops the last two bars of the record playing on this kiosk
  (one bar if two would be longer than 10 s; 5 s without a clear beat), starting on a hit. The
  record waits while it loops (a game claim, "again") and comes back when ‹ is pressed again, or
  after three minutes with nobody playing. No record on this kiosk: the key shakes once.
- **His clips:** every "again" is kept on the server (schema v10, `studio_clip`: the record's own
  audio, mono, a few seconds; his newest 12; his kiosk only). They lie first on his shelf ("Mine
  låter") as their record's cover; a tap loops one, a second tap stops it. /admin counts them and
  clears them with his chop and tracks.

## [0.9.38] — 2026-12-11

### Added
- **More sounds, one key away:** the JP-1's **›** steps to the next kit of the bank showing, and
  the bank's key shows which with a row of dots. Drums: the kit, **Elektro** and **Tabla**. Sounds:
  animals and toys, **Robots and scratches**, and his chop when he has one. Notes: marimba,
  **kalimba** and **glockenspiel**. All CC0 (Sonic Pi, VCSL; `samples/CREDITS.md`), loaded after
  the first kits so the first hit never waits.
- **A held, firm press is a "wah"**: the JP-1's pressure closes the filter while he presses.
- **KNOB BANK 2's first knob is the mix**, the same as the steps on screen (and saved the same).
- docs/research/12-jp1-midi.md: a Christmas Eve checklist for the pad's own settings, and what is
  still to measure.

### Changed
- A firm hit is full: the JP-1's 105 already counts as full strength (his hardest were 100–119).
- ‹ is kept free for "play that bit again" (the sampling evaluation, not built yet).

## [0.9.37] — 2026-12-11

### Added
- **The mix on the studio screen** (owner, 2026-12-11): top right, a record at one end and a pad
  at the other with five steps between. A tap moves the pads 6 dB a step against the record
  (`studioMix`, -2 … +2, saved for the kiosk). The pads still follow his volume buttons, and never
  get louder than the record would at his ceiling. The pads' base level is louder than in
  0.9.36 (`VOLUME_RANGE_DB` 50 → 30), which made them too quiet.

## [0.9.36] — 2026-12-11

### Fixed
- **The pads were far louder than the record** (kiosk-1, 2026-12-11). Under PipeWire, Music
  Assistant's volume turns down the record's own stream only; the studio played at the full
  output. The studio's sound now follows the same volume as the record (his blocks, up to his
  ceiling), on squeezelite's decibel scale (`VOLUME_RANGE_DB`, tuned by ear), so his volume
  buttons turn both, and the ceiling holds for the pads too.

## [0.9.35] — 2026-12-11

### Fixed
- /admin → his Oppsett showed **her** settings (her speaker, her theme, no studio card), and saved
  there, in a browser that had once opened her wall's address: his settings were asked for
  without naming him, and the server took her `pb_profile` cookie. /admin now always names the
  profile. Her alarm card is no longer left showing after switching to his tab.

## [0.9.34] — 2026-12-11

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
- **The JP-1 as measured** (kiosk-1, 2026-12-11, `docs/research/12-jp1-midi.md` §8): the knobs are
  CC 30–37, and the KNOB BANK's 38–45 and 46–53 turn the same eight; the keys are ‹ 19, › 21,
  ▶ 22, ■ 23, ● 24, and BT (20) is left out. With the studio on screen and no game running,
  **▶ starts the loop, ■ ends a recording and then the loop, and ● records**. A key let go is not
  a second press.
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
- A microphone game started just after he had played left the record playing into the
  microphone (or only ducked); Plata venter started under the parent's pause kept the record
  paused while he played. A game's claim now makes the record guard act on the new mode at once.
- A heartbeat that arrived after a game had ended could pause the record again for up to 15 s.
  Each game run has an id, and the server drops anything from a run that is over.
- His chop on bank 2 could be replaced by the fun sounds when they finished loading after it.
- Tone.js's own AudioContext, made when it is first loaded, kept an idle output stream open.
- The microphone games were never offered when the browser had not yet named its inputs: the
  studio now opens the microphone once, lets go of it, and lists the inputs again.
- The studio's routes answered any profile; they are now his alone (404 for any other).
- A chop made just after the record had been paused could start with a click of old audio.
- A track playing the note he held cut his note off, and a stopped track let go of his chord.
## [0.9.33] — 2026-12-06

### Added
- **A mood can be a Home Assistant scene.** In /admin → her Oppsett → the moods, pick "Scene i HA"
  and the scene; on her wall it is a tile like the other moods, and pressing it runs the scene
  (`scene.turn_on`). The tile's colour is the parent's choice; her page is never told the scene id.

## [0.9.32] — 2026-12-05

### Added
- **Her room light (plan §10).** She controls her own lights from her wall. A bulb by the
  clock glows in the colour her lights have (an outline when they are off); it or **F** opens
  "Lyset": on/off, lighter/darker (two big buttons, six steps, never a slider), her moods,
  eight colours and three whites, **Plate** (the colour lights follow the cover of the record
  that plays) and **Fest** (a slow colour drift while music plays: one change per 4 s, no red,
  no device effects, at most half brightness; it stops when the music does and puts her lights
  back). Each light is driven on its own through Home Assistant, never a Hue or HA group, and
  gets only what it can show. The wall shows the lights as they are, also when a switch or the
  HA app changed them (one live websocket to HA).
- **/admin → her Oppsett → "Lysene på rommet hennes":** pick her lights from HA's list, edit her
  moods (name, level, colour or white), and the switches Lysstyring and Fest.
- **In Home Assistant:** on her device, the switches **Lysstyring** (off: the wall shows her
  lights but she cannot change them) and **Fest tillatt**, and the event **Lys** (what she
  pressed). The alarm's **Tilstand** sensor carries the wall's sunrise window as attributes
  (`sunrise_start`, `sunrise_full`), so an HA automation can ramp her lamps with it
  (docs/ROOM-LIGHT.md has a starting point).

## [0.9.31] — 2026-12-05

### Changed
- **The weather window moves.** It was too still. Clouds are now single soft shapes that
  cross the window at three depths (near ones in about 80 seconds, far ones in nearly four
  minutes, wind hurries them), entering and leaving at the edges and started at different
  points so a few are always in view; a grey sky keeps its slow band behind them. By day in
  fair or grey weather a small flock of birds glides across every minute and a half; on a clear
  night a faint shooting star crosses every couple of minutes. The sun's and the moon's light
  breathes slowly. Her clock face has a sweeping second hand again, on a layer of its own turned
  by the compositor. Rain and snow fall faster and show more clearly. Still transform and
  opacity only; reduced motion keeps the still window.

## [0.9.30] — 2026-12-05

### Added
- **"Hva skjer i dag?" in the weather window.** Across the near hill from the clock, trading
  sides with it every four minutes, the window says what the day holds from her school plan:
  the day's events and reminders (a trip day, "Ta med gymtøy"), its subjects, homework due and
  when school is over. After school it shows the next school day ("I morgen"), as the wall
  does. A weekend says so with joy ("Det er lørdag!", "Det er søndag!"), with tomorrow's first
  thing on a Sunday afternoon; a weekday the plan does not cover says "Ingen plan i dag". The
  words are written only when they change, and meet the same contrast bar as the clock.

### Changed
- **The screen saver waits five minutes.** With nothing playing, the weather window comes after
  five quiet minutes instead of one (`SAVER_MS`); the kiosk turns its screen off at ten, so it
  shows for the five minutes before that. With a record on, the listening scene still comes
  after one minute.
- **The screen saver is now the weather window (Værvinduet).** Instead of her covers drifting,
  the drift shows today's weather as a view through a window: a sky for the time of day (morning,
  day, dusk, and night with the wall's own evening), three lines of hills, and the weather moving
  slowly in it: a low sun, a moon and a few barely twinkling stars, soft clouds, fog lying in the
  valleys, fine slanted rain, slow snow, sleet, and for thunder a soft paling of the sky at most
  once a minute. Her clock face and the time stand on the near hill with the day and the weather
  (degrees, the word, "Fra 0°C til 3°C i dag"), and still move every four minutes. Every shape is
  drawn once into a layer that only slides or fades (`veggen/sky.ts`); rain and snow are one tiled
  layer per depth; no filter, blur or blend. The text is checked for contrast on every sky.
  Reduced motion gets the same window standing still. `?himmel=morgen|dag|skumring|natt` holds
  the time of day for a look. The wall's animations under the window are paused too.
- **Temperatures say °C.** Every temperature on her wall (the chip, her day, the window and the
  listening corner) is written by one formatter: "3°C", "−2°C", with a real minus sign.

### Fixed
- **NRK stations' pictures.** Music Assistant's pictures for NRK are favicons (16 px for P3,
  48 px for P1, P1's picture on mP3), so her radio shelf showed blurred circles. An NRK station
  now shows NRK's own brand graphic for that channel, with its short name ("P1", "P3", "mP3",
  "Klassisk", "Super") on a navy band across it; the listening scene, a station's sheet and the
  now-playing dock use the same picture. The server recognises the station from MA's title
  (`server/nrkArt.ts`), asks NRK's public playback metadata for the channel's poster (960 px),
  and keeps the picture in memory and in `<data>/nrk/`, asking NRK again at most once a day.
  The page loads it from our own origin (`/nrkart/<channel>`), never from NRK. NRK away keeps
  the last picture; with none ever fetched the station shows MA's picture as before. Other
  stations are unchanged.

## [0.9.29] — 2026-12-05

### Fixed
- **Song words ran off the bottom of the listening scene.** The two lyric lines are meant to
  show only when she has asked for them (Y), with the record stepping up to make room. A later
  rule for the lines' own layout (`.vg-lyr2 { display: grid }`) outweighed the one that hid
  them, so once a song's words were loaded they showed under the big record, below the screen's
  edge on kiosk 2. They are hidden again unless the scene has made room.

### Kiosks (Ansible, applied 2026-12-05)
- A tap on the touchpad is a click (`kiosk_touchpad_tap`, both kiosks).
- Touchpad pointer speed per kiosk (`kiosk_touchpad_speed`; kiosk 2 runs 2).

## [0.9.28] — 2026-12-05

### Added
- **A screen saver on her wall.** After a quiet minute with nothing playing, the room goes dark
  and the covers on her wall drift slowly across it at three depths (nine at most; a bigger wall
  shows the next nine each time it drifts, ten minutes on), with the time large, her own clock face, the day, and the
  weather (degrees, the word, today's lowest and highest) in a lower corner. The clock moves to
  another place every four minutes so nothing marks the screen. It is cheap to draw: each cover
  is one layer the compositor slides (`veggen/saver.ts`), the room is one flat colour, there is
  no filter, blur or blend, and the wall under it is hidden and its light paused. Reduced motion
  gets the same room standing still. Any key or touch wakes the wall as before. The listening
  scene has the time and the weather, small, in a top corner.

## [0.9.27] — 2026-12-05

### Fixed
- **Platebutikken was slow on kiosk 2.** The shop redrew far more than it showed: every record in
  a crate was a 3D sleeve with its own mirror and brightness filter, a 90 px glow was repainted
  on every frame of a flip, and the room's full-screen gradients and a blurred, blended spotlight
  were repainted whenever anything above them moved. Now only the four sleeves on each side of
  the one in front are drawn (`veggen/rack.ts`), the mirror is the front sleeve's alone, the
  sleeves behind are darkened by a plain shade, the glow fades in as its own layer, the room's
  light and the spotlight are layers of their own with no blur or blend, and the rack is flat
  (its perspective still tilts the sleeves). It looks the same; flipping draws about 2.5 times
  as many frames on a throttled test browser.
- **The silk drew under the shop.** The visualiser behind her wall kept drawing every frame while
  the shop covered it; it stops while the shop is open.

## [0.9.26] — 2026-12-04

### Fixed
- **Ukens musikk ranked records by presses.** A row in the play log is one press, and a
  five-year-old can press a record twenty times in a minute, so "most played" put the record he
  hammered first (190 "plays" in a week of 146 minutes). `most_played` is now ordered by the
  minutes heard (the listen log, Music Assistant's instance uri matched to the store's), presses
  breaking a tie; each entry carries `minutes` beside `plays`, and `plays` is documented as
  presses.
- **Samlekort: one Thriller, no soundtracks.** An anniversary reissue under a round number
  ("Thriller 25", "Thriller 40") is the bare title's record when the set has the bare title, so
  her own copy stands in for all three; a sequel ("Frozen 2") or a title that is a number ("25",
  "1989") stays apart. A film's or a show's music ("… Songs From The Motion Picture",
  "Original Motion Picture Soundtrack", "OST") is no longer one of an artist's albums for a set,
  including in a set kept from before; it is still labelled LP on her sleeves.
- **"Ny!" beside "På veggen din fra før".** A record pinned before there were stories now says
  "På veggen din siden 30. november" (the pin's own day, the one "Ny!" reads); "fra før" only
  when no day is known.
- **Home Assistant "Min topp 10" read `unknown` while her list was empty**: its state is now
  "Ingen ennå".

## [0.9.25] — 2026-12-04

### Added
- **Platebutikken's first visit.** Until she has been in, her wall shows "Platebutikken har
  åpnet!" under the shop's door (which pulses), with "Trykk B"; a tap works too. The first time
  the shop opens, a round of four steps lights one part of it at a time: flip the records (← →
  or a swipe; the step moves on once she has tried), change crates (↑ ↓), hold to take home
  (shown on the button, not done), Samlekort (a card filling). Neste is Enter or a tap; Esc skips.
  Seen once per profile, kept on the server (profile_setting `wall.onboarding`), not per browser.
- **Startpakken: "Velg 3 plater å starte med".** After the round, and on her wall as a tile while
  she owns fewer than five records: up to twelve big sleeves, Enter or a tap chooses (numbered
  1–3), a fourth is a gentle no, "Ta med hjem" at three. The three fly to her wall one after the
  other. The server pins each through `/api/pin`'s own gate (explicit filter, block list) with
  the story "Startpakken", and only records the pack showed her. Taken once, or put away twice
  ("Ikke nå", Esc), it is not offered again. Routes `GET/POST /api/onboarding`,
  `GET/POST /api/starter`, her profile only (403 for her brother's kiosk).
- **`pb profile <id> --starter [list | add <uri> | remove <uri> | clear]`**: the parent's
  shortlist for the pack (profile_setting `wall.starter`, at most 16 album uris). With none, the
  pack is Topplista's first LPs and then her playlist rows', each once, never what she owns.
- **Home Assistant: "Ukens musikk"** on every profile's device: records played this ISO week
  (Monday 00:00 in Oslo, across the clock changes) as the state; plays, the five most played,
  minutes heard (the listen log) and, for a wall, what she took home (with where from), new
  cards and her top-10 number 1 and whether it changed, as attributes; last week's finished
  summary as `last_week`, so Monday morning shows the week that ended. From the store only,
  worked out at most once a minute, published retained on change.
- **Home Assistant: "Radio"**, a select on her wall's device: her radio shelf's stations in her
  wall's order, and "Av". A station plays on her own speaker through the play gate, at her room's
  current level under its ceiling, in the play lane, as a tap on her wall does; "Av" pauses her
  speaker only while one of her stations is what plays. The state is the station playing, else
  "Av". The options follow `pb profile --shelf radio add|remove`.

### Changed
- **Compilations MA calls an album are Samling.** Qobuz through MA's full lookup calls "The
  Essential Michael Jackson" and "Number Ones" albums. A title rule on top of MA's type
  (greatest/biggest hits, best of, the essential(s), number ones, #1s, collection, anthology,
  "Hits" at the end, "Singles" as the title) makes such an LP Samling everywhere, and keeps it out
  of a card's set. Only an LP is overruled; a single keeps its label.
- **Editions are one record in a card's set.** "Super Deluxe Edition", "25th Anniversary",
  "Remastered 2009", "Expanded", "Special Edition" and the like are folded away, in brackets,
  after a dash or in the title, so "Thriller 25 Super Deluxe Edition" is her "Thriller 25" and
  "Bad 25th Anniversary" is "Bad". Her own copy stands in, else the shortest title. A bare number
  stays: "Thriller 25" (the 2008 reissue) is not "Thriller".

## [0.9.24] — 2026-12-04

### Changed
- **A record's sleeve shows its songs instead of starting track 1.** On her wall, her own
  shelves, Nylig spilt and Min topp 10, a tap, a click or Enter opens the record's page: "Spill
  hele platen" (focused, key P) on top and the songs under it in a list that scrolls inside the
  page; a song plays the record from that song. The page keeps its other ways to play and its
  actions (shelves, top 10, send, take down, Mer fra), now under the sleeve. P on a sleeve
  plays the whole record without opening it; Min topp 10's hint says "Enter sangene · P spill".
  Radio, podcasts, books and Mine sanger are unchanged (a tap plays).
- **Platebutikken:** a tap of Enter, a tap on the sleeve in front or the new "Sangene" button
  opens the record's page over the shop, with "Ta med hjem" (or "På veggen din"); Esc goes back
  to the shop at the same place. P (or "Spill") plays it. Holding F, Enter or Space still takes
  it home. The hint reads "Enter vis sangene · P spill · hold F for å ta med hjem".
- **The footer's now-playing bar (and N)** opens the playing record on its songs, the current
  one highlighted, in focus and scrolled into view, even when the words were left on (Y shows
  them). A station, podcast or book opens what is playing now, as before; the bar's buttons
  (play/pause, next, heart, volume) still do their own thing.
- **Samlekort sets are LPs only.** MA 2.10 lists every album of an artist as "unknown", so
  singles and compilations ("Number Ones", "The Essential …") counted as albums. Each release in
  the artist's list (one per title, at most 24 per artist) is now asked for whole
  (`music/item_by_uri`, through the album lookup's lane, kept a day) and only "album" stays; one
  MA cannot classify is left out. Her own singles, EPs and compilations by the artist are shown
  on the card's page apart, "Også i samlingen din", and are not counted: "2 av 12 LP".

### Added
- **Record labels: Singel, EP, LP, Samling.** MA's `album_type` from a full lookup when it says
  something (album, live and soundtrack → LP; single; EP; compilation → Samling), else the track
  count (1–3 Singel, 4–6 EP, 7+ LP), else no label (`src/server/albumKind.ts`). A `kind` field
  on the albums of `/api/crate`, `/api/chart`, `/api/playlists`, `/api/cards`, search and Mer fra;
  no Music Assistant command is sent for a label. Chips on her sleeves (corner tag), Min topp 10
  (beside the artist), the shop (beside the year), the record page ("LP · 2016 · 19 sanger") and
  the card page; none on the binder's card faces.
- **`GET /api/album-tracks?uri=`** (her profile; 403 for her brother's kiosk): a record's songs
  for its page. Her wall's records from the store; a record her gate showed her (shop, Topplista,
  a playlist row, a card, Mer fra) from MA (`music/albums/album_tracks`, through the lookup's
  lane, kept a day, an explicit song left out under her filter); anything else `tracks: null`
  and MA is not asked.
- **Home Assistant:** each record in Topplista `items[]`, Spillelister `rows[].albums[]` and Min
  topp 10 `items[]` carries `kind` ("single" | "ep" | "lp" | "samling" | null), from kept data
  only. Samlekort's `total` counts LPs.

## [0.9.23] — 2026-12-04

### Fixed
- **Samlekort, Mer fra and the rows missed records pinned before Music Assistant named its
  instances.** The store keeps some uris by domain (`qobuz://album/…`) while MA answers with the
  instance (`qobuz--<x>://album/…`); the shared album lookup compared them exactly, called it
  "not found" and kept that for 3 hours, so such a record's card had no set ("1 av ?"). The
  lookup now compares them as one record (`sameUri`, as playback already did).

## [0.9.22] — 2026-12-04

### Added
- **Platebutikken** (B on her wall, her kiosk only): a record shop, the approved prototype made
  real. Topplista (its places, "Nr. 1 på Topplista") and each playlist row (under the parent's
  row name) are crates down the side; "Mer av <artist>" (A) opens a crate of that artist.
  ← → browse, ↑ ↓ change crate, a tap of Enter plays (as on her wall), K Samlekort, Esc/H/B
  home; the mouse, the wheel and a swipe work on the rack. The shop remembers its crate and
  place (in the browser). Data is the existing `/api/chart` and `/api/playlists`, gated as before.
- **Ta med hjem**: hold F, Enter or Space (or the button) for 0.8 s and the record goes on her
  wall through `/api/pin` (same gate, same admit rules). Only after the server's yes does the
  sleeve fly onto the wall, the wall make room, a short synthesised thump and chime sound and a
  "Ny!" sticker go on; a refusal is a soft "no" and nothing moves. A record she owns says "På
  veggen din". After landing, B or "Tilbake til butikken" returns to the same crate and place.
  `prefers-reduced-motion`: a cut instead of a flight.
- **"Ny!" and the story.** A record pinned in the last 7 days wears "Ny!" on her wall; its page
  says "Funnet 4. desember i <crate>" ("på Topplista", "i kassa med <artist>", "Funnet i søk",
  "På veggen din fra før"). `/api/pin` takes an optional `from` (a string of at most 40
  characters with no control characters, else 400 and nothing is pinned). Kept in a
  `profile_setting` row (`wall.found`: uri → time and place), at most 400, pruned to her wall and
  when she takes a record down. `GET /api/found`, her profile only (403 otherwise); the pin's own
  `approved_at` when there is no story.
- **Samlekort** (K): every artist with a record on her wall is a card, "Nr. N" in the order she
  got them, framed in a saturated colour from the cover (brown and olive kept quiet), with
  "2 av 9 plater" and discs; a full set turns gold. A binder of six cards a page (the page turns
  at the edge, PageUp/PageDown too); a card's page shows the set, hers in colour with a ✓, the
  rest grey with "Finn meg!" (Enter finds it in the shop in a "Mer av" crate; F "Finn flere").
  Taking a record home fills its card with a sparkle and a "Nytt samlekort!" line.
  `GET /api/cards`, her profile only (403 otherwise): a set is the artist's **albums** only
  (MA's `album_type` "album", or unclassified; no singles, EPs, compilations, live records,
  soundtracks), through her gate (explicit filter in every copy, block list with album blocks,
  no artwork), one per title, at most 12, her own records by the artist always in it.
- **Min topp 10**: her own chart, a row under Mine sanger with big place badges. R on a record
  puts it in at the bottom, again moves it up; in the row Shift+← → move it, X/Delete/Backspace
  take it out (Z puts it back), a drag reorders. A new number 1 says "Ny nummer 1!" with a short
  sound. The shop says "Nr. 3 på din topp 10" on a record she owns. Kept in a `profile_setting`
  row (`wall.top10`), only records on her wall, at most 10, pruned when one comes down.
  `GET/POST /api/top10`, her profile only.
- In Home Assistant, on the wall's device: **Samlekort** (`sensor.<wall slug>_samlekort`: the
  number of cards; attributes `cards` [{nr, artist, owned, total, full}] at most 40, names at
  most 40 characters, `full_sets`, `newest` {artist, at}) and **Min topp 10**
  (`sensor.<wall slug>_min_topp_10`: her number 1 as "Title — Artist"; attributes `items`
  [{place, title, artist}]). From her wall and the kept card sets only: HA never makes Music
  Assistant be asked. Retained, on change, at most once a minute, like Topplista.

### Changed
- **Her wall is hers**: Topplista and the playlist rows moved off the wall into Platebutikken.
  The header has "Du eier N plater", Samlekort (K) and Platebutikken (B); the search button
  says just "Søk" to make room. "Finn mer å feste" is "Finn flere plater i Platebutikken" and
  opens the shop (still a tile, or a small button when the last row is full).
- **K** is Samlekort. The clock sheet is still the clock button (and the alarm's).
- A record pinned a moment ago hangs in its alphabetical place at once.
- The album lookup's one lane (`albumLookup.ts`) also carries Samlekort's
  `music/artists/artist_albums`, so it never sits in MA beside a lookup.

## [0.9.21] — 2026-12-04

### Added
- **Row names for Spillelister.** A parent can give a playlist's row its own name on her wall:
  `pb profile <id> --playlist name <uri> "<name>"` (1–40 characters, trimmed, no control
  characters); `--playlist name <uri> --clear` goes back to Qobuz's name. `--playlist list`
  shows the name and the uri. `/api/playlists` and the Home Assistant Spillelister sensor use
  the name. Kept in the same `wall.playlists` setting, a named row as `{uri, name}`; a list
  with no names is written exactly as 0.9.20 wrote it, and 0.9.20's lists load as they are.
- **`pb block album <uri>`** hides one record from both children everywhere the block list is
  read (search, Topplista, Spillelister, Mer fra, her wall, the play gate), every copy of it
  (matched by artist and title, as /admin's album block). The uri is looked up in the store,
  else asked of Music Assistant (`music/item_by_uri`, read-only). `pb block album "<artist>"
  "<title>"` works without MA; `pb block list` lists the block list; `pb unblock album <uri>`
  (or by artist and title) is the undo. Until now an album could only be blocked from /admin's
  Uke page, which lists only what she pinned or played, so a cover on a row she never touched
  could not be reached.
- **A heart in the now-playing bar** while a song from her wall plays: the same as J or the
  heart on the now-playing page (aria-pressed). Not drawn when nothing plays, or for something
  that cannot take a heart.

### Changed
- **Mine sanger** comes first under her wall, before Øv og lek and her own shelves.
- **"Finn mer å feste"** is no longer a tile alone on a row of its own: when her wall's last
  row is full, it is a small button at the wall's end; where the last row has room it is the
  tile as before.

## [0.9.20] — 2026-12-04

### Added
- **Spillelister** on her wall (Veggen), her kiosk only (her brother's answers 403): the
  playlists a parent chose, each a row of album sleeves under Topplista, headed with the
  playlist's name as Music Assistant has it. A row is the playlist's albums, once each, in the
  order the playlist first reaches them, at most 24; no place numbers. Enter plays a record
  from the top, F hangs it on her wall, I opens its page (which can hang it up too), O reads the
  title. Every album passes her explicit filter and the block list exactly as a song on
  Topplista does (the song and its album; every artist on the song), and she can play and pin
  exactly what a row showed. A playlist that fails, or has nothing she may see, is not drawn.
  - `pb profile <id> --playlist add qobuz://playlist/<id>` (also `list`, `remove <uri>`,
    `move <uri> <position>`, `clear`). At most 8, a wall's profile only (the approval profile is
    refused, as for `--chart`). Kept as a `profile_setting` row: no migration.
  - Each playlist is kept three hours (ten minutes after a failure; its last good copy while
    Music Assistant cannot give a new one). Playlists are refreshed one after another, never
    side by side.
  - Albums are asked of Music Assistant through one shared lookup (`src/server/albumLookup.ts`),
    kept a day and asked one at a time, shared by Topplista, Spillelister and "Mer fra". An
    album on Topplista and on two playlists is asked for once. When Music Assistant times out,
    the refresh stops there and waits for MA's answer before it asks anything else.
- **Mer fra `<artist>`** on a record's page: the artist's other records in the search
  palette, through her gate, for any record she may see (her wall, Topplista, a playlist row,
  what she played). Esc goes back to the wall. `GET /api/search/artist?album=<uri>`.
- In Home Assistant, on a wall's device: **Topplista** (the first place as "title — artist",
  the places as attributes, at most 10) and **Spillelister** (how many rows her wall draws; each
  row's name, uri and first 8 albums as attributes). Both are what her page is shown, read from
  the server's kept lists: Home Assistant never makes Music Assistant be asked anything, and
  before the wall has loaded its lists they are empty.

### Changed
- Topplista from a playlist asks for its albums one at a time through the shared lookup (was
  six at a time, every three hours).

### Not done, on purpose
- /admin does not list a wall's playlists yet: `pb profile <id> --playlist list` does.

## [0.9.19] — 2026-12-04

### Added
- More of Platebunken in Home Assistant, over the MQTT bridge that carries the alarm clock
  (`src/server/haEntities.ts`). Nothing new to configure; without `MQTT_HOST` nothing happens.
  - On each profile's device: **Maks volum** (the room's volume ceiling, read-only), **Sist
    spilt** ("title — artist", with today's records as attributes, at most 12, each once, newest
    first; "today" is Oslo's day), **Spilt i dag** (how many), **Sist spilt omslag** (an image:
    Home Assistant fetches the cover from Music Assistant), and the kiosk's health as diagnostic
    entities: reporting or not, battery, on the charger, charging, battery health, last report,
    last update, updates waiting, reboot needed, last freeze and freezes in seven days.
  - A kiosk that has not reported for 45 minutes is shown as off, and its battery, charger and
    update numbers become unknown instead of staying at their last value. When it last
    reported, updated and froze stay.
  - On a wall's device (the profile whose kiosk has the moon): **Sovetimer** (av / siste plate /
    tid / dempes / sover), **Sovetimer slutter** (a time, for a station or a book; a record ends
    when it ends) and two buttons, **Start sovetimer** and **Avbryt sovetimer**. They do what
    the moon on her wall does and nothing else: with nothing on, start does nothing.
  - On the server's device: **Venter på godkjenning**, the number of records in the review
    queue (flagged ones as an attribute).
  - Everything is published retained and only when it changes. Discovery too, so a profile
    added with `pb profile` shows up in Home Assistant without a restart.

### Not done, on purpose
- The volume ceiling cannot be set from Home Assistant. It is set in `.env` from a measurement
  at the pillow, and /admin cannot change it either.
- The sleep timer takes no number of minutes: the server's timer has none to set.
- The server's device has no link to /admin: the server is not told its own address.

## [0.9.18] — 2026-12-03

### Added
- **Topplista · Pop** on her wall (Veggen), her kiosk only (her brother's answers 403): a row
  of ten sleeves, each with its place number on it. Enter plays (a record from the top; a song's
  record from that song), F hangs the record on her wall, I opens its page (which can hang it
  up too), O reads the title. Just the list: nothing says what is new or which way anything
  moved. Every entry passes her explicit filter and the block list like a search result, and
  she can play and pin exactly what the row showed.
  - Where the list comes from (docs/research/20-qobuz-charts.md): Music Assistant has no Qobuz
    chart to ask for. On MA 2.10 the list is a playlist a parent chooses,
    `pb profile <id> --chart set qobuz://playlist/<id>` (`show`, `clear`); its first songs, in
    its order. With no playlist, MA 2.11's Qobuz "most streamed" albums are used, the pop ones;
    on MA 2.10 that list does not exist.
  - With no list, or with Music Assistant away and none kept, the row is not drawn. The list
    is kept three hours, and for as long as Music Assistant cannot give a new one.

## [0.9.17] — 2026-12-03

### Added
- A volume ceiling per room: `VOLUME_CEILING__<PROFILE ID>` in `.env` (optional). One
  `VOLUME_CEILING` served both children's rooms, and the same level is not the same loudness on
  two speakers. A room with its own variable stops at it everywhere a level is set: the volume
  blocks, the start of a record, the parent's volume from the phone, notes read aloud, the
  alarm's fade and greeting, and the number the page shows. Not set: `VOLUME_CEILING`, as
  before. A value that is not a whole number, or a variable two profile ids map to, never makes
  a room louder than `VOLUME_CEILING`; the boot log says so. Set in `.env` and not on a settings
  screen, like `VOLUME_CEILING`: it comes from a measurement at the pillow.
- Her wall (Veggen), for a seven-year-old who is learning to read and drives it from the keyboard:
  - Tab and Shift+Tab jump between the wall's sections (her records, Øv og lek, Mine sanger,
    Nylig spilt, Radio, the stories), round and round, and each section remembers where she
    was in it. The arrows still move to the nearest thing, across sections too.
  - "Nylig spilt": her last six records as small sleeves beside the radio, from her history;
    Enter plays. It never reorders under her: while she stands in the row it keeps its order.
  - The search palette helps a weak speller. With an empty field it lists her last eight
    searches and the artists on her wall as rows to arrow to; Enter searches for one. The
    searches are kept on the kiosk only (localStorage), and only those that led somewhere
    (she played or pinned a result). After playing from the palette the field starts empty.
  - The words to the song in the listening scene: Y there shows two big lines under the record
    and the scene stays (every other key still brings the wall back).

- More she can do on her wall (Veggen), each of it for her kiosk only (her brother's answers 403):
  - **Siste plate, a sleep timer.** M, or the moon on the now sheet: "Stopp etter denne plata".
    The record plays to its end, the volume eases down over the last two minutes, nothing
    comes after it, and the wall goes dark and still until she touches it. A station, a
    podcast or a book stops after half an hour instead ("Stopp om en halv time"). While it
    runs a small moon crosses the top edge and the wall dims a little; there is no countdown
    and no pop-up (research 16 §3). M again takes it back. It runs on the server, so a
    reloaded page or a restarted server changes nothing. Putting on another record turns it
    off: that one was not the last.
  - **Take a record down, with a way back.** "Ta ned fra veggen" on a record's page, or
    Backspace on its sleeve. One line says "Tatt ned. Trykk Z for å henge den opp igjen" for
    eight seconds, and Z does. Her hearts on its songs survive, and it stays in "Hva spilte
    jeg?".
  - **Ten seconds back and forward in a story** (podcasts, hørespill, audiobooks; not songs,
    not radio): `,` and `.`, and two buttons in the dock and the now sheet.
  - **Search by song and by artist.** The palette shows Sanger, Artister and Album. Enter on
    a song plays its album from that song; Enter on an artist lists that artist's albums. A
    song is shown only when neither it nor its album is explicit (for her filter) or blocked,
    and a blocked artist is not offered.
  - **Les opp.** O reads the title she stands on (a record, a song, a station, a story, a
    search result) or the game question that is up, on her own speaker, over the music. Needs
    the voice her notes already use (`HA_TTS_VOICE` and friends); without it nothing offers
    to read. The words are always the server's own; at most one reading every three seconds.
  - **Send til lillebror.** A button on a record's page puts the record in the parent's
    review queue for her brother ("Sendt. En voksen ser på den først"). Three a day ("Du har
    sendt tre i dag"). Nothing reaches his crate without the parent's ✓, as before; /admin
    shows where the card came from.
  - **Her own shelves.** Up to four rows under the wall that she names herself
    ("Dansemusikk", "Rolig"). A record's page has a chip per shelf and "Ny hylle"; the pen
    beside a shelf's name renames it or takes the shelf away (its records stay on the wall).
    A name is letters, digits and a little punctuation, at most 24 characters. **Store v8**
    (two new tables; see deploy/RELEASE.md).

### Changed
- Her wall (Veggen):
  - The words to a song have the whole now sheet when they are shown: the line being sung
    large (about 57 px on the 1366-wide kiosk, 86 px at 1080p), the next line dimmed under it,
    two lines on screen (research 17 §7). Lines are lit by their own timing only; no word is
    ever lit on a guess. Words without timing are shown whole, large, and ↑ ↓ read on through
    them (they could not be scrolled from the keyboard before).
  - The words have their own key, Y. T meant the theme on the wall and the words in the now
    sheet. Y on the wall opens the now sheet with the words showing.
  - Every search hint shows S. They showed `/`, which is Shift+7 on a Norwegian keyboard; `/`
    still works.
  - The device no longer asks her about the season. The card said "Vil du ha jul på veggen?"
    with Ja takk and Nei; it now says "Det er jul. Jul-veggen ligger under Tema T", takes no
    focus, and fades after twenty seconds. T while it is up opens the picker on that season.
  - The games door is drawn asleep from 19:00 to 07:00 (a moon, "Våkner klokka 7"), the hours
    the code already kept. It used to look awake and say so only when pressed.
  - J on a song that cannot take a heart says what to do ("Fest plata på veggen først, så kan
    du gi hjerter"; on radio and stories, "Hjerter er for sanger fra platene dine"). It did
    nothing.
  - The week view prints each day's homework, and the week's own homework once under the
    week. It printed the word "Lekse" alone.
  - "Hva spilte jeg?" opens at once with what the wall already has and fills when the server
    answers; a failed fetch keeps the list instead of emptying it.
  - "Våkne til" offers her stations, the records her hearted songs are on and the last six she
    played, not every pinned album. What she already chose is always in the row.
  - An open now sheet, clock or history no longer keeps the wall awake: after the idle minute
    it closes and the wall rests (the listening scene with a record on, where the words carry
    on if they were up). Her day and a record's page still hold it, and so does the now sheet
    while it shows words without timing, which can be read nowhere else.
  - Three headings that asked her something now say it: "Du våkner av" (was "Hva vekker
    deg?"), "Fargen på veggen" (was "Hvilken farge skal veggen ha?") and, in the games,
    "Velg trinnet du vil øve på." (was "Hvilket trinn vil du øve på?").
  - The rows under her records are laid out in twos (Øv og lek and Mine sanger; Nylig spilt
    and Radio; the stories across). With every row filled the radio was pushed off a
    1366-wide screen. A long one-word title wraps instead of being cut ("Hakkebakk").

### Fixed
- Kiosk: the record visualiser/tape helper and the studio's MIDI helper answer only the kiosk's
  own page. Both also took `Origin: null`, which a file:// page, a data: URL or a sandboxed
  iframe sends, and kiosk-2 opens outside sites (`kiosk_extra_urls`). (Kiosk: applied with the
  Ansible role, not the image.)
- A hung Music Assistant never holds more than one of his play commands at a time. MA's log for
  2026-12-03 showed every play_media waiting 30 s on a stuck playback lock and then going ahead
  anyway, while we gave up after 15 s; the next tap was then sent into MA on top of the last, and
  up to three piled up (until Qobuz refused a sixth concurrent stream). A timed-out play now holds
  his lane until MA really answers (at most 45 s), and the newest tap waits for it. Replaying
  that afternoon's 79 taps: 26 commands with up to 3 inside MA before, 16 with never more than 1
  now (`src/server/playBacklog.test.ts`).
  The cost, only while MA hangs: the play request and the alarm's fallback greeting answer up to
  60 s after the tap instead of 15 s; the alarm no longer greets over a record that starts late.
- The block list takes the parent's login. `/api/blocks` (read, add) and `/api/blocks/remove`
  answered anyone on the LAN, so a block could be taken off again from her kiosk's keyboard.
  They now take the /admin login (or NOTE_PIN in `x-platebunken-pin`), like `/api/review/*`.
- `GET /api/device/report` takes the parent's login too: it names each kiosk's child. The
  kiosk's own report (`POST`) is unchanged and needs none.
- Her alarm plays only what her play button would. What wakes her was stored as sent
  (`PUT /api/alarm/choice` took any uri) and played without the gate: an explicit or blocked
  record, or a station on no shelf, would ring. The choice is now refused (403) unless she may
  play it, and asked again as it rings: what was blocked or taken off her shelf since gets
  the spoken "God morgen!" instead. One check for all three (`src/server/playGate.ts`).
- Her alarm rings on her own speaker when the default profile has none chosen. It asked
  whether *his* speaker could play and rang silently otherwise.
- A podcast episode plays after a server restart. The episodes she may play were known only
  from the last time her page asked for its shelves, and a restart forgot them: every press
  was refused until the page asked again. The shelves are now looked up before refusing.
- A kiosk whose profile id has a capital letter reports the right profile. `pb profile` allows
  `A–Z` in an id, but the kiosk's report script and the server's report parser took lowercase
  only, so such a kiosk was filed under the default profile (the other child) in /admin, the
  alarm's screen wake and the Device tab. Both now use the profile id's own pattern, and a test
  holds them together. (Kiosk: applied with the Ansible role, not the image.)
- Kiosk: DevTools are not reachable from a kiosk with a keyboard. While the debug port is on,
  Chromium's policy has to allow DevTools, which was accepted for kiosk-1 (no keyboard); on
  kiosk-2, F12 opened them. New per-host `kiosk_keyboard: true` sets
  `DeveloperToolsAvailability` to 2 and starts Chromium without the debug port: Chromium's
  policy list says the one policy governs both the keys and the port, so the port cannot be
  kept. On that kiosk a frozen page is no longer noticed or restarted by itself, /admin's
  reload restarts Chromium, and Shift+Esc / Home come home by restarting Chromium (a few
  seconds). The freeze watch now runs with or without the port, so the parent's commands, the
  alarm's screen wake and the relogin keep working there. `host_vars/second-kiosk.example.yml`
  shows it, with `korarti=1` and `kiosk_extra_urls` as kiosk-2 uses them. (Kiosk: applied
  with the Ansible role, not the image; kiosk-1's policy and launcher render byte for byte as
  before.)
- A failed alarm greeting can no longer take the server down (it was not awaited, so a Music
  Assistant that was away became an unhandled rejection).
- Her wall (Veggen), from a review of what a seven-year-old with a keyboard can do to it:
  - A record's page keeps its track list. Searching for a record already on her wall replaced
    the wall's copy with the search result, which has no tracks, and a fresh pin's page stayed
    empty after its tracks had arrived. The wall's copy now wins, and the open page redraws.
  - One failed request no longer blanks things. Her radio and story rows used to vanish for five
    minutes, and the dock said "Stille" (closing the now sheet, and leaving Space dead) after a
    single dropped poll. The last answer stands; only 30 s without any answer turns the dock idle.
  - The parent's note is never read to an empty or sleeping room. The wall waking by itself (the
    alarm's dawn and morning scene, a page reload) counted as her; now only a key, a press, the
    wheel or a pointer that really moved does, and never while the alarm rings.
  - A held key acts once: holding Space no longer floods play/pause, holding J no longer flips
    her heart back and forth, and the Enter still held from a wrong answer no longer skips
    "Riktig svar er …". Arrows, volume and typing still repeat.
  - A record she pinned stays on the wall while it waits for its tracks (it used to come down
    after two minutes and return after the half-hourly sweep). Let go after two hours.
  - Øv og lek shows her stars the first time it opens (they are fetched at boot, and the hub
    redraws when they come), and a round that asked fewer than ten says so ("6 av 6 riktige").
  - Ctrl with +, − or the wheel no longer zooms the wall (Chromium remembers zoom per site, so
    one stray combination would leave her wall the wrong size). Ctrl+0, which only puts it back,
    still works.
  - The season card's "Ja takk" and "Nei" can be reached with the arrow keys.
  - A toast stays as long as it takes her to read it: six seconds at least, a second more per
    word past four, fifteen at most (it was four seconds for everything).
  - Text she has to read is larger: 18 px for names, sentences and lists and at least 16 px for
    the line under them, for buttons and for chips (much was 13–15 px), 14 px for the small
    capital labels. A song, a story
    or a wake-up source may take two lines rather than end in three dots, and on a 1366-wide
    screen the radio buttons are no longer squeezed off the edge by the rows beside them.
  - Opening a sheet or the search no longer runs two full-screen filters (a blur behind the
    scrim, a desaturation of the wall) over a wall that is always moving. The scrim is a slightly
    deeper plain veil instead, which looks close and costs an old laptop almost nothing.
- His crate (kiosk-1), from a review of what the page believes against what the speaker does:
  - The page shows what is playing, whoever started it. It knew only what had been pressed on
    it: after a Chromium restart, a reload from /admin, his alarm, or a parent starting a
    record, sound played with the now-playing bar idle and Pause dead. The speaker is now asked
    every two seconds whether or not the page holds a record, and a record from his crate is
    adopted (never anything that is not in his crate). (`src/ui/src/playback.ts`)
  - A record that ends by itself ends on screen: back to the crate, that sleeve selected.
    "Nothing playing" used to only remove the progress bar. A record he paused stays paused,
    also after Music Assistant lets go of a queue that has been paused for 30 s.
  - Back and forward act only on the sleeve that is playing. With one record playing and
    another open, forward skipped the playing one and marked the open one as playing.
  - Play carries on only the record he paused, and only if the speaker is still on it; in
    every other case it starts the record at his track. It was a play/pause toggle, which
    resumed whatever queue Music Assistant last held. Pause and play are now two commands
    (`players/cmd/pause`, `players/cmd/play`), so a belief that is a moment old cannot turn a
    Pause into a play. New routes `POST /api/speaker/pause` and `/api/speaker/resume`; `play`
    takes `resume: true` and answers `resumed`. Her wall keeps `/api/speaker/playpause`.
  - Forward on the last track stops the speaker. Music Assistant's own `next` does nothing
    there (read in its source, 2.9.9 to 2.10.15), so the page went back to the crate while the
    sound carried on with every control dead. The end is decided from MA's queue, not the
    page's list; `POST /api/speaker/next` with `atEnd: "stop"` answers `ended`.
    (`src/server/transport.ts`)
  - A record of several discs lights the right row. The list keeps the first of each track
    number (disc 1), MA's queue has every disc, and the row was found by number: disc 2's
    first track lit row 1. The row is found by the track's uri; a track that is not on the
    list lights none. A track is started by its place on the list, not its number minus one.
    The position answer carries `discNumber`, `queueIndex` and `queueItems`.
  - Back draws what Music Assistant does: it starts the track over once it is five seconds in,
    and only steps back before that. The light used to step back every time.
  - Back, forward, pause and play go through the same latest-wins lane as play: while Music
    Assistant hangs, one command is in it and only the newest of his other taps is sent.
  - The approval gate holds where the sound starts. A record withdrawn or blocked while his
    page still held it played from the open sleeve or the now-playing bar (and was then
    refused by the play log), and `PUT /api/alarm/choice` took any uri for him.
    `/api/speaker/play` now asks the play gate for every profile: for him, in his crate now
    (the play log's own question) and not blocked. Refused: 403. His wall is redrawn when the
    crate changes, an open sleeve that is no longer his closes, and the frame is never left
    past the end of a crate that shrank.
  - A play is written to the play log once the server has taken it, not when he pressed. A
    press the server refused or never heard was silent in the room and a play in his charts.
  - The volume blocks show what the room does. They started from VOLUME_START on every load,
    so after a reload "−" could make it louder. `/api/speaker/config` carries the speaker's
    `level` and the position answer its `volume`; the page turns it into blocks (the inverse
    of `levelFor`), at boot and whenever it changes (the parent's phone, the alarm).
  - A page loaded while the server was away recovers by itself. The speaker's config and the
    settings were asked for once; missed, every press was silent until the next restart. They
    are asked for again every ten seconds until they arrive, and a press made meanwhile is
    sent anyway. Every request the page makes gives up after 8 s, so a server that takes the
    connection and says nothing shows the sleepy state, not a blank page.
  - A page that breaks while drawing shows the sleepy state and reloads itself (after 2 s,
    then 10 s, 1 min, 5 min while it keeps failing). It used to stay empty for good.
    (`src/ui/src/recover.ts`)
  - His alarm can be stopped from his screen: while a wake-up record sounds, any press stops
    it as the wall's Stop does (`POST /api/alarm/stop`), and does nothing else. Volume is the
    exception: it works as always, and a volume press ends the alarm's fade at that level.
    The fade set the level again every five seconds for as long as it rang, so turning it
    down was undone; it also stops by itself once it is up. (Her alarm's fade gets the same.)
  - A press counts when the finger goes down. Controls acted on `click`, and a button redrawn
    between down and up (the track changed, a poll) lost the press. Enter and Space work as
    before; a finger on the track list still acts on the click, so the list can be dragged.
  - The track list can be paged. The two small chevrons above and below it looked like
    controls and did nothing, and with a trackpad the tracks past the fold could not be
    reached. They are two 76 px buttons beside the list now; a press moves it by the rows
    that fit, less one. The number line also stays inside its column: the like buttons at the
    end of the rows sat under the shelf rail at 1366 px, where a press on "like" hit a shelf.
    The titles are shorter for it.
  - The development pill ("12 in the crate", a theme button) is no longer drawn on the kiosk.
  - The visualiser's frame loop rests while nothing sounds, instead of clearing a full-screen
    canvas sixty times a second through every silent hour.
- Kiosk: the freeze watch no longer calls a page healthy because it answers. A DevTools error
  reply was read as "no problem", zeroed the strikes and wrote `page_ok 1`. An error reply, no
  value, another origin (Chromium's own error page, left there when the server was away at
  load) or the kiosk's page with an empty stage is now a strike and `page_ok 0`; three in a
  row restart Chromium. A kiosk with `kiosk_extra_urls` is not struck for being on another
  site. (Kiosk: applied with the Ansible role, not the image.)
- Kiosk: holding the power button can power off again. `logind-handle-power-key=false` made
  xfce4-power-manager hold an inhibitor lock on the power key, and logind refuses the long
  press while it is held (read in both sources; `PowerKeyIgnoreInhibited` does not override
  that lock). The setting is now true, with xfpm's own action still "nothing", so a short
  press does nothing and logind's long press (5 s) powers off. Not yet seen on the kiosk:
  `deploy/RELEASE.md` has the check. (Kiosk: applied with the Ansible role, not the image.)

## [0.9.16] — 2026-12-03

### Added
- A silent check of Music Assistant, at boot (after a minute) and every 30 minutes: does each
  profile's speaker still exist, and do sampled records (each provider in each crate) still
  start at their stored track? Problems go to the log (`[ma-check] PROBLEM …`), to `/metrics`
  (`platebunken_ma_contract_ok`, `…_problems`) and to Home Assistant as a new "Platebunken"
  device with a "Musikk-sjekk" problem sensor. `pb ma-check` runs it on demand (exit 1 on a
  problem), for right after an MA or HA upgrade. Both MA 2.10 failures (2026-12-01/02) would
  have shown here before a child pressed a record.

## [0.9.15] — 2026-12-03

### Fixed
- A slow Music Assistant no longer turns his taps into a pile of records. On 2026-12-03 MA hung
  for most of an hour; every tap was sent as up to four play commands (a timeout was treated as a
  refusal: ungroup and retry, then "from the top instead"), and when MA woke up it carried them
  all out, flipping through about forty records in two seconds. Now a timeout is passed on as a
  timeout and nothing is retried, and per speaker only one play waits on MA at a time: taps made
  meanwhile replace each other, and only the newest is sent.
- A kiosk that ends up on the login screen logs itself back in. A short press of the power
  button had logged the desktop out, Chromium went with it, and the laptop sat on the login
  screen (LightDM logs in by itself only at boot; the alert called it a frozen page). The freeze
  watch now restarts LightDM after 2 minutes on the login screen (`kiosk_relogin_after`). And
  the power button needs holding down: a short press does nothing, a long press is a clean
  power-off. (Kiosk: applied with the Ansible role, not the image.)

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
