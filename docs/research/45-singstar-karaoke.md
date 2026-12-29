# SingStar-style play in Synge: more fun, still clear

Researched 2026-12-29; links checked that day. The goal is modest: make Synge a bit more of a game,
more fun, and easy to understand at a glance. Builds on [11](11-karaoke.md) (engines, copyright), [17](17-lyrics-and-music-pedagogy.md)
(word timing, aligners), [23](23-karaoke-synge.md) (microphones, howl, delay) and note 25 (melodies on the pads), not repeated here.
Notes 17 and 25 are on different branches for now, so one of them may be missing beside this file.

- **[code]** = read in our source at 0.9.81. **Source** = the link says it. **Judgement** = our reasoning; every number
  marked so is a starting point. **UNVERIFIED** = not found at the owner. **LAPTOP** = only a test on the real one can tell.
- **Measured** = our own `detectPitch` run under Node on a desktop with made-up tones. Nobody's voice, no room.
- Size: **S** = a few pure functions and some drawing, **M** = a new screen or path, **L** = new machinery to look after.
- Repositories were read at: USDX `1931780`, Performous `17e8a4b`, Vocaluxe `d027495`, UltraStar Play `a4aaa0b`,
  AllKaraoke `f1b53bd`, UltraSinger `fc68775`. Nothing downloaded was run.

## 1. The short answer

**Build three things, in this order. None of them needs a library, and none needs a downloaded note file.**

| | What the child sees | Needs note data? | Size | Largest risk |
|---|---|---|---|---|
| **1. Light the lines** | A row of lamps, one per line of the song. While a line is on and she sings, its lamp fills. Sung: it stays lit. A few lines are gold. At the end the whole string is lit up | **No.** Any song with timed lines | S–M | The record leaks into the mic and lights a lamp nobody sang |
| **2. Sing it together** | Two microphones, two colours. "Du", "Du", "Sammen". Both fill the **same** string of lamps | **No** | S after 1 | Each mic also hears the other singer |
| **3. Hit the notes** | Real SingStar bars: long and short, high and low. Her voice is a ball that lands on them, and the bar fills | **Yes, and we have some**: five tunes in `songs.json`, thirteen in note 25 | M | Nursery tunes may feel too young for a good reader |

**Why this order.** 1 works on nearly everything she already sings. 2 is the same lamps with one more colour. 3 is the only honest
way to show *notes to hit*, and with our own tunes the page plays the band itself, so the hardest problem (timing against
another player) is gone.

**Notes to hit in pop songs come last, if ever.** They need a note file per song. We cannot lawfully make one from Qobuz (§7),
the databases do not say who gave them the right (§6), and the timing must be far better than lines need (§8).

**Do first, whatever is chosen: give Synge the better gate.** Synge decides "she sings" from the mic's own level alone. The
studio's open mic already has `RoomLevel`, which also asks the kiosk's feed how loud the record is right now. [code] Synge does not use
it. A lamp that lights for the loudspeaker makes the whole game a lie.

## 2. What not to use, and why

| Not this | Why |
|---|---|
| Code from UltraStar Deluxe, Performous, Vocaluxe, WorldParty | GPL. Our repository is MIT. Rules and ideas are free to learn from; the code is not ours to paste |
| AllKaraoke's pitch detector | The repository is MIT, but `wasm/yinfft` is [GPL-3.0-or-later](https://github.com/Asvarox/allkaraoke/blob/f1b53bd/wasm/yinfft/README.md), and its fallback is aubio, also GPL |
| `aubiojs`, `pitchfinder`, `essentia.js` | GPL, "GNU v3" and AGPL (§5) |
| CREPE, ml5, SwiftF0 live | Much heavier than the job, or too late: SwiftF0 needs [176 ms of lookahead](https://github.com/lars76/swift-f0). Our own detector is enough |
| USDB and tools that download from it | No statement of rights (§6). Those tools often fetch the sound from YouTube as well |
| AI on Qobuz streams | Qobuz's terms forbid it (§7). **This changes plan §2e, K10 and K11** |
| Points, ranks, "bad!", a winner | Against the house rules, and not needed for the fun (§3.4) |
| A sweep across the words | Line timing does not know where the words are (note 23 §2). Fill the **lamp**, never the text |
| Phones as microphones | §8. She has real microphones |

## 3. What the child sees and does

### 3.1 Which ideas need note data

| Idea | Line times only | Needs notes |
|---|---|---|
| Lamp per line, filling while she sings | ✓ | |
| Gold lines | ✓ (a line that comes back is the chorus) | |
| Two colours, turns, together | ✓ | |
| "Your longest note" | ✓ (pitch steady, no right or wrong) | |
| Catch stars with a high or low voice **in a long pause** | ✓ | |
| Voice trail, high and low | ✓ Built already | |
| Bars to hit, "higher" / "lower" | | ✓ |
| Golden notes, in-tune share, easy / hard | | ✓ |
| Colouring word by word | Needs **word** times. LRCLIB has them for much English pop, hardly any Norwegian (note 17 §1.4) | |

**There is good precedent for counting voice without notes.** The UltraStar format has rap and freestyle notes. In UltraStar Deluxe a rap
note is hit [whatever the pitch](https://github.com/UltraStar-Deluxe/USDX/blob/1931780/src/base/UNote.pas), as long as there is a clear tone. Idea 1 treats each line as one long rap note.

### 3.2 During the song (idea 1)

- **One lamp per line along the bottom.** The current one is larger. It fills with **time sung**, from her voice's light.
- **Kind rule (judgement):** a lamp is lit when she has sounded for a quarter of the line's window, and at least 0.6 s. The window opens
  0.3 s before the line and closes 0.5 s after `sungOut` or at the next line, whichever is first. Wide on purpose: LRC gives a start and no end.
- **Nothing goes out, nothing is lost.** An unsung line leaves an ordinary unlit lamp: no cross, no sound, no red. She may listen.
- **Gold lines:** three to five, chosen from lines whose text returns. A lit one gives a short burst and one more colour on the string.
- **Small wins, at most one at a time:** four lamps in a row light the string between them. SingStar's cousin does it: singing
  "several consecutive notes" fills a Flair meter ([Disney Sing It manual, p. 5](https://archive.org/download/manualsonline-id-146a24e4-31f4-4315-9be8-f29e852ccc68/146a24e4-31f4-4315-9be8-f29e852ccc68.pdf)). A gap starts a new stretch and takes nothing away.
- **In a long pause** ("Du synger om 12"): a few stars float at different heights, and her voice steers the ball. Only there. During a line it
  would pull her away from the tune (judgement).
- **Clear in one look:** the first lamp fills as soon as she makes a sound, before the first line. No instruction needed: she sings, it
  lights. We Sing does the same in its menus: speak, and ["you will see a coloured bar flash"](https://manuals.thqnordic.com/WeSing/WeSing/4300371-MAN-UKV.pdf) (p. 5).
- **One thing moves by her voice.** Lamp and voice trail share her colour; lyrics stay the largest thing on the screen.
- **Plain text without times:** no lamps. The room is as today.

### 3.3 Two singers (idea 2)

- **Colour belongs to the microphone**, as in We Sing, where the player's colour ["is also matched to the lyrics you should sing"](https://manuals.thqnordic.com/WeSing/WeSing/4300371-MAN-UKV.pdf) (p. 6).
- **Turns by block, not by line.** Swap at pauses, or about every four lines. Returning lines are **Sammen**. A bar drains before each
  swap, so nobody is surprised; AllKaraoke and UltraStar Play both show the swap coming ([one](https://github.com/Asvarox/allkaraoke/blob/f1b53bd/src/routes/game/singing/game-overlay/components/lyrics/pass-the-mic.tsx), [two](https://github.com/UltraStar-Deluxe/Play/blob/master/UltraStar%20Play/Assets/Scenes/Sing/GameRoundModifiers/Behavior/PassTheMicControl.cs)).
- **One string, two colours.** On a "Sammen" line the lamp gets both. Singing on the other's turn is welcome and also shines.
- **Never two totals.** AllKaraoke has a [Cooperation mode](https://github.com/Asvarox/allkaraoke/blob/f1b53bd/src/modules/game-modes.ts) that [averages the players into one score](https://github.com/Asvarox/allkaraoke/blob/f1b53bd/src/modules/game-engine/game-state/game-state.ts), and UltraStar Play lets one
  choose [individual, common or none](https://github.com/UltraStar-Deluxe/Play/blob/master/UltraStar%20Play/Assets/Common/Settings/Model/EScoreMode.cs).
- **One microphone:** the same game as "Send mikrofonen videre". The screen says when; no need to know who holds it.

### 3.4 What the games do, and what to take

| Source | Mode or detail | Take? |
|---|---|---|
| [SingStar PS4](https://blog.playstation.com/archive/2015/12/11/singstar-gets-new-modes-tracks-and-a-visual-makeover/) | Pass the Mic, Medleys (five choruses), Micro Medleys (eight short parts), First to the Post | Passing: yes. "Five choruses": a nice later idea. Races: no |
| [Disney Sing It](https://archive.org/download/manualsonline-id-146a24e4-31f4-4315-9be8-f29e852ccc68/146a24e4-31f4-4315-9be8-f29e852ccc68.pdf) | A wave across the pitch board; bonus for highest and lowest notes; Encore playback | The wave (we have it). "Your highest note" as a fact |
| [We Sing](https://manuals.thqnordic.com/WeSing/WeSing/4300371-MAN-UKV.pdf) | Bar fills with gold; your own bar shows above or below when off; First to 5,000; **a Karaoke mode without score "to avoid the pressure"** | Fill, and above/below, for idea 3. Always a way to just sing |
| [UltraStar Deluxe](https://github.com/UltraStar-Deluxe/USDX/blob/1931780/game/languages/English.ini) | Hold the Line, Pass the Mic, blind and deaf modes, duel. Pop-ups from "perfect!" to "awful!", ranks from "Tone Deaf" | Blind as a free choice for a song she knows. **Never the words** |
| [UltraStar Play](https://github.com/UltraStar-Deluxe/Play/blob/master/UltraStar%20Play/Assets/Common/Scene/SentenceRating.cs) | A line is rated Perfect at 95 %, Great 75, Good 50, Not bad 25, Bad below | Praise from a low bar; say nothing below it |
| Vocaluxe | [Party modes](https://github.com/Vocaluxe/Vocaluxe/tree/develop/PartyModes): Challenge, Partner Swap, Rule Roulette, Team Survival, Tic Tac Toe, Tournament | No: made for a room of adults |

An official SingStar game manual was still not found, so its own scoring stays **UNVERIFIED**.

**Why not ranks.** Research on singing warns that the label "tone deaf" ["can have devastating consequences"](https://www.acsu.buffalo.edu/~pqp/pdfs/Demorest&Pfordresher_2015_MP.pdf) for how children see
their own musicality.
**Why live feedback is worth it.** 32 seven-year-olds, one term: the two groups who saw their pitch on a screen improved
significantly at matching notes, compared with ordinary singing lessons ([Welch, Howard & Rush 1989](https://doi.org/10.1177/0305735689172005), abstract only, through Crossref). Small, old, and about
bars like idea 3, not lamps.

### 3.5 The end screen

1. **Neste** first, and chosen. Then "Syng den igjen".
2. **The string of lamps**, all of it, in the colours it was sung in. That is the result; no percentage and no points.
3. **One sentence about what she did:** "Du sang 14 linjer. Den lengste tonen din varte i 4 sekunder." Two singers: "Sammen tente dere 18 lamper."
4. **If the owner wants stars**, as in the learning games, each says what it takes and what is missing (judgement):

| Star | Takes | When missing, it says |
|---|---|---|
| ★ | Sang along in the song | Always there after one lit lamp |
| ★★ | Half of the lamps | "Tre lamper til, så har du to stjerner" |
| ★★★ | All the gold lines | "Gull-linja «…» er igjen" |

They never go down. None is about singing in tune: without notes we do not know, and must not pretend. Nothing is recorded for any of
this: the page keeps counts and seconds, and drops them with the room unless stars are to be remembered.

## 4. What Synge is today [code]

| Question | Answer |
|---|---|
| Where the music plays | Outside the page: Music Assistant to squeezelite on the laptop. The page cannot change or time it exactly |
| Where the song is | The server's position each second; `SongClock` takes the middle of the last five. ± 2 s nudge for the words by hand |
| Lyric timing | **Line only**, through Music Assistant. Shown 0.3 s early. An end is guessed by `sungOut` |
| Microphones | One or two, a stream and `Voice` each, browser processing off. 2048 samples read every 30 ms |
| Pitch | **Yes, already**: `detectPitch` per mic, 75–1000 Hz, used for the voice trail. Nothing is right or wrong |
| Score | None |
| Leaked music | Gate opens at about 3 × a learnt floor. `RoomLevel` and the feed exist, unused here |
| Delay | One guess, `LATE_S` 0.12 s, for recordings. Not measured |
| Note data | `src/ui/src/songs.json`: five tunes with lengths, chords and tempo |

Lyrics with word times would need the server to ask LRCLIB itself (note 17). Useful later, not needed for ideas 1–3.

## 5. Pitch in the browser: keep our own

**Measured, 2026-12-29.** `detectPitch`, 200 tones per band, 2048 samples at 48 kHz, 12 overtones, white noise added:

| Noise | 200–400 Hz | 400–700 Hz | 700–1000 Hz |
|---|---|---|---|
| 30 dB below | median 3 cents off, 95 % within 5 | 5, 10 | 8, 15 |
| 10 dB below | 5, 15 | 6, 15 | 8, 17; 2 % an octave wrong |
| 3 dB below | **No answer at all** | none | none |

- A semitone is 100 cents, so precision is no problem. At most about 1 ms a call on a desktop. A kiosk with two mics: **LAPTOP**.
- When unsure it stays silent instead of guessing, which is right for a kind game.
- Limits: nothing above 1000 Hz. Made-up tones say nothing about breath, consonants or a real chorus leaking in: **LAPTOP**.
- It reads the last 43 ms every 30 ms. An `AudioWorklet` gives steadier timing, but neither lamps nor easy bars need it (judgement).

| If ours falls short | Licence (file read) | Size, state | Verdict |
|---|---|---|---|
| [pitchy](https://github.com/ianprime0509/pitchy) (McLeod) | 0BSD in the repository; the npm package 4.1.0 (2024-01) says MIT | 33 kB plus `fft.js` (MIT); active 2026-12 | **The one to try.** Gives a clarity value too |
| [pitchfinder](https://github.com/peterkhayes/pitchfinder) | "GNU v3" in `package.json`, no licence file | 2025-12 | No |
| [aubiojs](https://github.com/qiuxiang/aubiojs) | Wrapper MIT, [aubio](https://github.com/aubio/aubio) GPL-3.0 | 2023 | No |
| [Essentia.js](https://github.com/MTG/essentia.js) | AGPL-3.0 | 10 MB; last release 2021 | No |
| [CREPE](https://github.com/marl/crepe) | MIT | 0.4 × real time on one core in [this benchmark](https://github.com/lars76/pitch-benchmark/) | No |
| [ml5](https://github.com/ml5js/ml5-next-gen) | Its own licence, tied to a code of conduct | Very large package | No |
| [SwiftF0](https://github.com/lars76/swift-f0) | MIT, model file in the repository (135 kB) | 180 × real time; 176 ms lookahead | Offline only |

The benchmark is by SwiftF0's author. Only about 1 % of its voiced material is in the two highest bands, so it says little about children.

## 6. Scoring rules, the note format, and where notes come from

**How the games score**

| | Tolerance | Points |
|---|---|---|
| [UltraStar Deluxe](https://github.com/UltraStar-Deluxe/USDX/blob/1931780/src/base/UNote.pas) | Voice moved to the nearest octave, then ± 2, 1 or 0 semitones (easy, medium, hard) | 10 000: 9 000 for notes, 1 000 shared as line bonus. Golden counts double |
| [Performous](https://github.com/performous/performous/blob/17e8a4b/game/notes.cc) | Octave folded. Full within 0.5 semitone, falling to nothing at 1.5 (normal) | By length. Golden double |
| [AllKaraoke](https://github.com/Asvarox/allkaraoke/blob/f1b53bd/src/modules/game-engine/game-state/helpers/calculate-score.ts) | Octave folded, ± 3, 2 or 1 | Gold 2, normal 1, rap and freestyle 0.25; extras for perfect and vibrato |
| [UltraStar Play](https://github.com/UltraStar-Deluxe/Play/blob/master/UltraStar%20Play/Assets/Scenes/Sing/Players/Score/PlayerScoreControl.cs) | Not read | As Deluxe, up to 1 000 for perfect lines |

**The kind version, for idea 3 (judgement)**
- Any octave, ± 2 semitones. Kindergarten children were on average [109 cents off](https://www.acsu.buffalo.edu/~pqp/pdfs/Demorest&Pfordresher_2015_MP.pdf) and sixth-graders 51, so ± 1 would tell many children "wrong" when they sing as children do.
- The ball snaps to the bar inside that, as UltraStar Deluxe draws it. Outside, it floats above or below: that is the hint, and enough.
- A bar is lit at 40 % of its length. What she hit stays lit; what she missed stays pale.
- The band can wait at the end of a phrase, or play it once more. No other game here does that.

**Our own tunes.** The five in `songs.json` run from 55 to 72 in MIDI (G3–C5), 11–20 s each. The shortest notes are 0.16–0.34 s: draw them, but do
not judge anything under 0.3 s. Two warnings: **only the tunes are cleared** (note 25 §6.4), so words must be checked one by one before they
are shown; and Fader Jakob is a round, which makes it the best first song for two singers.

**The UltraStar text format.** [Version 1](https://github.com/UltraStar-Deluxe/format/blob/main/The%20UltraStar%20File%20Format%20(v1).md) is official (2023); version 2 is an unpublished draft; the specification is MIT. A line is `type start length pitch text`, pitch in
semitones from C4, types `:` normal, `*` golden, `R` rap, `G` golden rap, `F` freestyle. Mind the trap: `#BPM` is silently multiplied by four.
A reader is about a hundred lines, so write our own (S). MIT ones to compare with: [ghostnote](https://github.com/ilias-el-jaafari/ghostnote) (TypeScript, 2026-11), [ultrastar2ass](https://github.com/AxelTerizaki/ultrastar2ass) (2025-04).

| Source of notes | What it says about rights | Verdict |
|---|---|---|
| Our own (note 25) | Free tunes, our notation | **Lawful** |
| [UltraStar-Deluxe/songs](https://github.com/UltraStar-Deluxe/songs) | About 40 songs, English and one German. A licence file each, but most say only "Creative Commons licensed media only"; the exact ones run from CC0 to BY-NC-ND | **The best of the ready-made.** Check the licence song by song at the artist. Do not copy into our repository. Check that the words suit a child |
| [USDB](https://usdb.animux.de/index.php?link=lizenz) | Its licence page says only that it offers txt files, and no audio or video. Nothing on rights | **Doubtful.** Words and tune are protected even without the sound. Do not use |
| AllKaraoke's own list | Songs play from YouTube; MIT covers the code. Rights to the words: not stated where we looked | **Doubtful** |

[Åndsverkloven § 26](https://lovdata.no/dokument/NL/lov/2018-06-15-40) allows single copies for private use, but not from a work made available unlawfully. So a doubtful source does not become
fine by staying at home. Not legal advice.

## 7. Making notes from songs the family has

**Qobuz: no.** Streaming is a licence to listen ["in real time, without authorization to download"](https://www.qobuz.com/no-en/legal/terms), and "any use of the music files on the Site, for any purpose
whatsoever in connection with artificial intelligent technologies" is prohibited without the right holders' permission. That covers separating
the voice from a stream. Notes 11 and 17 and plan §2e (K10, K11) were written without this. **Files the family owns** from elsewhere are a
different matter: § 26 may cover a private copy, the result stays at home. Music bought in Qobuz's download shop seems to fall under the same AI clause (our reading).

| Step | Tool | Licence, code | Licence, model | Notes |
|---|---|---|---|---|
| All in one | [UltraSinger](https://github.com/rakuri255/UltraSinger) | MIT | Several, see below | "Still under development"; no release. Its README says to use it only on Creative Commons songs. Norwegian is not among its default languages; another aligner can be named. Searches 60–400 Hz |
| Take the voice out | [Demucs](https://github.com/adefossez/demucs) | MIT | **"Not clear"**, says the author | 3 GB of graphics memory at least, about 7 with defaults; on a CPU about 1.5 × the song |
| Same | [audio-separator](https://github.com/nomadkaraoke/python-audio-separator) | MIT | Asks for credit to UVR; each model not checked | |
| Words in time | [WhisperX](https://github.com/m-bain/whisperX) with [Norwegian wav2vec2](https://huggingface.co/NbAiLab/nb-wav2vec2-1b-bokmaal-v2) | BSD-2 | Apache-2.0 | Note 17 chose this. No measurement on **sung** Norwegian found |
| Norwegian text | [NB-Whisper](https://huggingface.co/NbAiLab/nb-whisper-large) | | Apache-2.0 | Not needed when LRCLIB has the words |
| Voice to notes | SwiftF0 (has `segment_notes`) | MIT | MIT | Better suited than [basic-pitch](https://github.com/spotify/basic-pitch) (Apache-2.0), which is for any instrument |

- UltraSinger ships a [tool to measure its accuracy](https://github.com/rakuri255/UltraSinger/tree/main/evaluation), but no published result was found. Expect to correct every song by hand (judgement).
- LRCLIB's API is open and asks for an honest `User-Agent` and for `Retry-After` to be obeyed; [its documents](https://lrclib.net/docs.md) state **no licence for the lyrics**. Cache at home, never commit.
- **If tried at all:** one owned file, one evening, off the kiosk. Look at the notes before writing any code. Size of the full path: L.

## 8. The hard parts

**Timing against the music.** How much is needed differs by a factor of five or so (judgement):

| Feature | Tolerates | Today's clock |
|---|---|---|
| Lamp per line | About half a second | Should do. Line times from LRCLIB vary as much |
| Bars, page plays the band | Known from the audio clock | No server involved. The speaker's and mic's delay remains |
| Bars over a record on the laptop | About a tenth | Uncertain: **LAPTOP** |
| Bars over a network speaker | The same | Worse: no feed, and only the position Music Assistant reports. **Do not build** |

How others do it: UltraStar Deluxe has a hand-set mic delay (note 23). AllKaraoke assumes [180 ms](https://github.com/Asvarox/allkaraoke/blob/f1b53bd/src/modules/game-engine/input/mic-input.tsx) for a normal mic and adds a hand-set lag. UltraStar Play
[plays tones and times their arrival](https://github.com/UltraStar-Deluxe/Play/blob/master/UltraStar%20Play/Assets/Scenes/Options/RecordingOptions/CalibrateMicDelayControl.cs) at the mic. The last suits idea 3: a parent presses once in /admin. All of them play the music themselves; none solves an
outside player.

**The record in the microphone.** The games mostly accept it: UltraStar Deluxe has a [fixed loudness threshold](https://github.com/UltraStar-Deluxe/USDX/blob/1931780/src/base/URecord.pas), and AllKaraoke turns echo
cancelling off. A note file does not protect against it either: if the original singer leaks in, that voice sings exactly the right notes (judgement).
Lamps are more exposed still, since any sound will do. So the gate matters:
1. `RoomLevel` with the feed. On a network speaker there is no feed, and only the room's own level helps.
2. Require a pitch as well as loudness for part of the time. Drums then light nothing. A leaked singer still can.
3. Mic close to the mouth (note 23 §4). We Sing says [3–5 cm](https://manuals.thqnordic.com/WeSing/WeSing/4300371-MAN-UKV.pdf).
4. **The test: a whole song with the mics on the table and nobody singing. No lamp may light.** LAPTOP.

For idea 3 the page plays the band, so Chromium's echo cancelling could help. It may also harm the voice: try both. LAPTOP.

**Two singers.** The games give each their own mic, or a left and right channel of one device. No code that separates two voices in one microphone was
seen in what we read. For us: if both mics open and one is clearly louder (6 dB, judgement), only that one counts. On "Sammen" lines it does not matter.

**Phones.** AllKaraoke's phone [finds the pitch itself and sends only numbers](https://github.com/Asvarox/allkaraoke/blob/f1b53bd/docs/remote-mic.md), about 15 packets a second. Clever, and worth remembering: no sound leaves the phone. But the browser
gives a microphone only to a [secure page](https://w3c.github.io/mediacapture-main/), and a phone in the room is a step away from a simple appliance. Not now.

## 9. The projects

| Project | Licence (file) | Language | Last release; last commit | For an MIT repository |
|---|---|---|---|---|
| [UltraStar Deluxe](https://github.com/UltraStar-Deluxe/USDX) | GPL-2.0 | Pascal | 2026.12.1, 2026-12-19; active | Ideas only |
| [Vocaluxe](https://github.com/Vocaluxe/Vocaluxe) | GPL-3.0 | C# | 0.4.1, 2020; active | Ideas only |
| [Performous](https://github.com/performous/performous) | GPL-2.0 or later | C++ | 1.3.1, 2024-02; active | Ideas only |
| [WorldParty](https://github.com/ultrastares/ultrastar-worldparty) | GPL-3.0 (GitHub's label) | Pascal | 21.02, 2021; active | Ideas only |
| [UltraStar Play](https://github.com/UltraStar-Deluxe/Play) | MIT | C#, Unity | 1.7.1-beta1, 2026-09; 2026-10 | May be copied with its notice, but it is C#: read and rewrite |
| [AllKaraoke](https://github.com/Asvarox/allkaraoke) | **MIT, now with a LICENSE file** (note 11 found none), except the GPL pitch part | TypeScript, React | No releases; active | Small pure functions may be copied with the notice. Not `wasm/yinfft`, `yin-fft.ts`, `yin.ts`, `aubio.ts` |
| [Karaoke Eternal](https://github.com/bhj/KaraokeEternal) | ISC | TypeScript | 2.1.0, 2026-11-04; active | Allowed, but it is a queue player: no mics, no scoring |
| [ghostnote](https://github.com/ilias-el-jaafari/ghostnote) | MIT | TypeScript | 2026-11 | Closest to idea 3 in a browser. Young, one author: read it, check origins before copying |
| [Encore](https://github.com/lagmoellertim/encore) | MIT | Rust | 2026-12 | Too new to judge; look at its screens |

GPL as a **separate program** beside ours is allowed, but a second desktop game on a kiosk solves nothing: none of them plays Qobuz (note 11).

## 10. A first round, small enough to judge

1. Gate: `RoomLevel` in Synge. Empty-room test (§8). **Stop here if it fails**, and fix placement or volume first.
2. Lamps, gold lines, the end screen with Neste. Pure rules in `syngeLogic.ts` with tests, a switch in /admin, off.
3. Watch her sing three songs. Does she understand it without being told? Does she look at the words or the lamps?
4. Then two singers. Then one tune with bars: Fader Jakob, no words.

**Only the laptop can tell:** false lamps from the record at her usual volume; processor load with two mics and the drawing; whether lamps steal attention
from reading; real delay, mouth to screen; and whether it is fun.

## 11. Questions for the owner

1. **Lamps only, or stars too?** Advice: lamps first. Stars change singing into something to pass.
2. **Would she enjoy the nursery tunes** as a game of hitting notes, or find them too young? That decides idea 3. An alternative is a few free folk or
   Christmas tunes she likes, notated the way note 25 did.
3. **Always on in Synge, or a button "Bare syng"?** Advice: on, with the button.
4. **Two singers:** always one shared string? Advice: yes, no versus.
5. **K10 and K11** (voice separation for scoring) rest on material Qobuz's terms rule out. Drop them, or keep them for owned files only?
6. **Is there an owned file** of a song she loves, worth one evening's trial of §7?

## 12. What was built (2026-12-29)

- **Idea 1**, the lamps (`veggen/syngeLys.ts`), and **idea 3**, "Treff tonen" (`veggen/toner*.ts`), with twelve free tunes. Of idea 2 only the two colours on one shared string; no turns yet.
- **No GPL program.** UltraStar Deluxe and Performous were tried in a container and left out: their verdicts ("Tone Deaf") are not for a child, and Escape does not close them.
- **`RoomLevel` was not enough for a band that the page plays itself.** By loudness alone the band passed for a voice in half of the tunes. `veggen/tonerEar.ts` compares the parts of the
  spectrum instead: in two made-up echoing rooms the band alone passed 0.1 % of the time (1 % in the worst tune), and a voice 14 dB over it was heard practically always.
- **Its short memory shut out a voice that sings without a pause.** Synge and the tunes now remember the room for longer.
- Everything marked **LAPTOP** above is still open.
