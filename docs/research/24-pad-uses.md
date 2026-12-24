# More uses for the pads: samples, effects, lights, and life outside the studio

Researched 2026-12-24 from manufacturers' guides (Teenage Engineering, Roland, Novation, Playtime
Engineering, Yamaha, Pioneer DJ), source code (Chromium, squeezelite, JP-Pwned), the libraries' own
licence pages, the iNaturalist and GBIF APIs, study abstracts through Europe PMC, and our own code
in this worktree, which had uncommitted work in it that evening. It builds on 12 (the pad's MIDI),
13 (sample packs), 14 (games), 23 (voice) and, on other branches, 15 (latency, hearing), 16 (room
light, sibling jam, bedtime), 19 (loops) and 21 (letters and numbers). What they settle is not
repeated.

Markers: **UNVERIFIED** = the owner of the claim could not be reached, or nobody has tried it on our
hardware. **[code]** = read in our source. **Judgement** = our own reasoning, no source. Nothing here
was heard, no sample was downloaded, and nothing was sent to a kiosk.

## 1. The short version

1. **The pad's lights can probably be driven from the kiosk after all.** On 2026-12-04, the day after
   note 14 was written, someone published the JP-1's whole light protocol with an MIT library
   ([JP-Pwned](https://github.com/drcircuit/JP-Pwned)). §2.
2. **One small thing blocks most of the good ideas:** `midi.ts` throws away the letting-go of a pad,
   and forgets which pad a pressure belongs to [code]. "Hold it and something happens, let go and it
   stops" is how every device below does effects, and how the children's one records a sound. Size S,
   and it comes first.
3. **Build these three first** (§9): his own sounds on the pads, effects he holds on his record, and
   the lights on the real pads.
4. **He already has a soundboard over films.** A pad hit while a video plays sounds and does not open
   the studio [code: `handle`, `entersStudio`]. What is missing is the right sounds.
5. **The record as it plays cannot be bent.** The page has only its past. §4 says what that rules out.

## 2. Can the computer light the pads?

**Yes on another owner's JP-1, on Windows. UNVERIFIED on ours, and on Linux.**

| Question from notes 12 and 14 | Answer | Source |
|---|---|---|
| Is there a command for the colours? | Yes: raw `78 59 51 37 00 00`, one pad number, sixteen colours in green-red-blue order, two indicator colours, a checksum; 62 bytes, 73 on the wire | [protocol notes](https://github.com/drcircuit/JP-Pwned/blob/main/docs/protocol.md) |
| Does it show without saving? | Yes. "Runtime colors can be changed without KuSuite", confirmed by its author on one unit | same |
| Which way in? | The third USB cable each way. The pads keep playing on the first | same |
| Do pads still send notes meanwhile? | Yes: one project's tester shows hits and lights together, the other has a ripple from the pad he hits | [README](https://github.com/drcircuit/JP-Pwned), [Kira](https://kirajav.dev/en/projects/jamjum-jp1/) |
| How fast? | The library stops at 10 pictures a second. The pad's own limit is unknown | README |
| Does it wear the flash? | A separate command saves (`21 03 00 00 40 7F`). Without it nothing should be stored, but its author lists persistence as "Unknown" | protocol notes |
| Which bank is showing? | **It can be asked, and set.** The status reply carries the pad bank; writing it back changes the bank | protocol notes |

- **Cross-check (done, offline).** The two write-ups are by different people. Packing JP-Pwned's raw
  header `78 59 51 37` gives `78 32 45 3A 03`, exactly the colour command in Kira's. Kira's save
  command unpacks to `78 59 68`, so a guard can tell "colour" from "save" for certain.
- **Limits.** One unit, an alpha released once, Python transport not tried on hardware, Linux and
  other firmware "Not verified". The maker's page did not answer today: UNVERIFIED. Its author also
  saw "focus/input trouble in Chrome" once after a reconnect, cause "unresolved". Our kiosk is Chromium,
  though the page never opens the pad itself: the helper does.
- **Licence.** The Python part is MIT and has no dependencies for the packing. Its Windows tester is
  AGPL: do not copy from that.
- **Our side.** The helper opens the pad read-only and drops SysEx [code], so it needs a way to write.
- **No screen, no knob rings, no sound** to drive: only sixteen pads and two bank lights are described.

**Two pad settings explain "it is broken".** With 16 LEVEL on, all sixteen pads send the **same
note** at rising strength (8 to 127), so every pad plays one sound and one pad lights on screen. With
FULL LEVEL on, every hit is 127 ([protocol notes](https://github.com/drcircuit/JP-Pwned/blob/main/docs/protocol.md)).
Neither can be seen from the computer. The status reply also carries the pad's tempo. Writing that
might tie NOTE REPEAT to the record: UNVERIFIED, nobody has tried.

## 3. Samples

### 3.1 What may lie in our public repo

Shipped today: 114 CC0 files and nine packs made in the browser, 5.6 MB [code]. The existing
script and `CREDITS.md` can take any "yes" below.

| Source | Licence, from its own page | In the repo? | Good for |
|---|---|---|---|
| [Freesound](https://freesound.org/help/faq/), CC0 filter | Per sound: CC0, BY or BY-NC. For CC0 "you can do pretty much what you want" | **Yes, CC0 only** | Vehicles, household, weather, film |
| [Kenney](https://kenney.nl/support) | "public domain licensed (CC0)" | **Yes** | [Impact](https://kenney.nl/assets/impact-sounds) (130), [sci-fi](https://kenney.nl/assets/sci-fi-sounds) (70), [RPG foley](https://kenney.nl/assets/rpg-audio) (50), [8-bit](https://kenney.nl/assets/digital-audio) (60) |
| [512 Sound Effects (8-bit style)](https://opengameart.org/content/512-sound-effects-8-bit-style) | CC0 | **Yes** | 8-bit |
| [VSCO 2 CE](https://github.com/sgossner/VSCO-2-CE) | CC0-1.0 | **Yes** | A real orchestra: horn, trumpet, trombone, tuba, strings, harp, flute, oboe, clarinet, bassoon, timpani |
| [VCSL](https://github.com/sgossner/VCSL) | "Essentially it's Public Domain" (CC0) | **Yes** | The world: balafon, didgeridoo, dan tranh, mbiras, darbuka, ocarina, Nepalese hand bells, slit drum, ocean drum, train whistle, siren, ratchet, slapstick |
| [iNaturalist](https://www.inaturalist.org), sounds marked CC0 | Per sound (`license_code`) | **Yes, CC0 only** | Animals recorded in Norway, §3.2 |
| [ZzFX](https://github.com/KilledByAPixel/ZzFX/blob/master/LICENSE) | MIT (code that makes the sound) | **Yes** | 8-bit without files |
| [NST speech, Norwegian](https://www.nb.no/sprakbanken/ressurskatalog/oai-nb-no-sbr-54/) (Nasjonalbiblioteket) | "CC Zero (fri bruk)" | Yes | Adults reading; dull. A family voice is better (§3.4) |
| [Iowa instrument samples](https://theremin.music.uiowa.edu/MIS.html) | "any projects, without restrictions" | Probably, but it is no formal licence. VSCO covers it | — |
| [NASA audio](https://www.nasa.gov/nasa-brand-center/images-and-media/) | "generally are not subject to copyright in the United States"; name NASA | Unclear outside the US | Rocket launch; Freesound has others |
| [Philharmonia](https://philharmonia.co.uk/resources/sound-samples/) | Not to be "made available 'as is' (i.e. as samples or as a sampler instrument)" | **No** | — |
| [BBC Sound Effects](https://sound-effects.bbcrewind.co.uk/licensing) | RemArc: "non-commercial, personal or research purposes" | **No** (an MIT repo invites commercial use) | — |
| xeno-canto | Its GBIF datasets are [CC BY-NC](https://www.gbif.org/dataset/b1047888-ae52-4179-9dd5-5448ea342a24); its own terms sat behind a bot check: UNVERIFIED | **No** | — |

**Two traps.** (1) GBIF lists 188 "CC0" bird recordings from Norway from an American lab, but each
file is marked "Copyright Borror Lab of Bioacoustics": the CC0 is for the data, not the sound. (2) A
CC0 search is no proof of a good sound. Freesound's search for "excavator" gives eight hits, and the
top two are called "Chunk Hit" and "Metall clapping". Every file must be listened to by a person.

### 3.2 Animals from Norway, CC0

Sounds marked CC0 with a place in Norway, on 2026-12-24, from
[iNaturalist's API](https://api.inaturalist.org/v1/observations?sounds=true&sound_license=cc0&place_id=7016):

| Animal | CC0 in Norway | CC0 anywhere |
|---|---|---|
| Tawny owl (kattugle) | [8](https://www.inaturalist.org/observations/130041768) | 341 |
| Raven (ravn) | [4](https://www.inaturalist.org/observations/305514273) | 468 |
| Crane (trane) | [4](https://www.inaturalist.org/observations/357197767) | 261 |
| Cuckoo (gauk) | [2](https://www.inaturalist.org/observations/288445044) | 231 |
| Oystercatcher (tjeld) | [2](https://www.inaturalist.org/observations/375231016) | not asked |
| Black woodpecker (svartspett) | [1](https://www.inaturalist.org/observations/16546247) | 110 |
| Pygmy owl (spurveugle) | [1](https://www.inaturalist.org/observations/5557217) | not asked |
| Whooper swan / wolf / red fox / roe deer | not asked / not asked / 0 / 0 | 54 / 19 / 59 / 63 |
| **Moose, reindeer** | — | **0 and 0** |

So a "forest" bank is possible, with the fox and the roe deer from elsewhere in Europe. The moose is
the hole. The parent doing one with the microphone is funnier anyway.

### 3.3 How makers fill sixteen pads

| Device | How it is ordered | For us |
|---|---|---|
| Yamaha [PSS-E30](https://usa.yamaha.com/files/download/other_assets/9/1277669/psse30_en_om_c0.pdf), a small children's keyboard | 74 effects in two kits. Kinds sit side by side: hands and feet, doors, weather and water; clocks, lasers, animals, railway, cars, space. Pictures above the keys. A quiz with a buzzer for wrong | Neighbours of one kind; a picture per pad. **Not** the quiz |
| [myTRACKS](https://blipblox.com/pages/owners-guides), a children's groovebox ("Not recommended for children under 3") | 25 pads in five columns, one column per track. Effects on two big levers: filters, echo, pitch bend | Columns carry the meaning. Few effects, large movements |
| [EP-133](https://teenage.engineering/guides/ep-133/functions) | Four groups of twelve. Auto-chop fills "from bottom left to top right" | Our chop already fills that way |
| [Circuit Rhythm](https://userguides.novationmusic.com/hc/en-gb/articles/26207066285074-Mixing-and-performing-on-your-Circuit-Rhythm) | Sixteen effects by type, each type with its own pad colour | One colour per kind |

**Proposed banks** (each S, 16 sounds, about 0.5 MB, on bank 2's shelf of kits):

1. **Vehicles.** Row 1, nearest him: fire engine, police, ambulance, train. Row 2: car starting, horn,
   tractor, motorcycle. Row 3: bicycle bell, reversing beeps, door slam, crash. Row 4: boat, plane,
   helicopter, rocket. Found CC0, to be heard first: [fire engine](https://freesound.org/s/465700/),
   [siren](https://freesound.org/s/479900/), [bicycle bell](https://freesound.org/s/188032/),
   [helicopter](https://freesound.org/s/88464/).
2. **The house.** Doorbell, knock, creak, zipper; toilet, tap, vacuum cleaner, [toaster](https://freesound.org/s/426370/);
   alarm clock, phone, glass, saw; burp, sneeze, snore, fart. Freesound's CC0 search gave over 500 hits for the last one.
3. **The forest** (§3.2) with wind, rain, thunder and steps in snow.
4. **Film.** Thunder, wind, creak, heartbeat; laser, portal, robot door, alarm; monster, ghost, sword,
   gallop; drum roll, cymbal, "ta-daa", applause.

Then, in notes: the browser-made "orchestra" pack replaced by VSCO 2 CE, and a "world" pack for bank 3
(balafon, dan tranh, ocarina, harp). 8-bit is last: the `fx` pack already has laser, jump and coin.

**Loudness.** Packs are levelled by their **peak** [code: `PACK_PEAK`]. A steady siren at the same peak as
a click sounds far louder (Judgement). Level new banks by average loudness over the loudest half second,
and cut everything at 3 s.

### 3.4 His own sounds

The children's groovebox has the grammar: press the microphone key, "Hold any of the 5x5 PLAY PAD buttons
while you speak, sing or make another noise", let go, the pad flashes green, press it to hear it
([owner's guide](https://blipblox.com/pages/owners-guides), "Sampling Sounds"). Nothing to read, and no menu.
What we have: Bandet records voice takes into cells, and the server keeps them; that is inside one
game, two bars long, after a count-in [code]. In the voice room being built that evening (`games/phrase.ts`,
`tricks.ts`, uncommitted) a pad says his **last** sentence as a creature, backwards or slowly, from memory only.
Sixteen sounds that stay, among his drums, are a different thing and can use the same code. §9.1.

### 3.5 Better slices

Today: the newest 8 s, cut at the sixteen strongest hits, at most 1.2 s each [code: `chop.ts`].

- **Even slices.** EP-133 has both kinds: "attack mode", like ours, and "equal length", which is "perfect
  for loops that have exact timing". Two bars at the record's tempo in sixteen eighths means the pads in
  order play his song, in time. `estimateBpm` and `barsOf` exist. Use even slices when the tempo is
  clear, hits otherwise. **S.**
- **A longer reach back.** Roland's skip-back sampling keeps the last 25 s
  ([SP-404MK2](https://static.roland.com/manuals/sp-404mk2_reference_v200/eng/37139552.html)). Our tape is
  12 s, 92 s where karaoke is on [code]. The bit he loved is often already gone. **S**, one setting; the
  fetch grows from 2 MB to 4 MB at 25 s, on the machine itself.
- **Let go = stop.** Roland calls it GATE. Better for long slices, worse for a child who taps. Skip it.

## 4. Effects on the record

### 4.1 What real devices do

| Device | Effects | How they are played |
|---|---|---|
| [PO-33](https://teenage.engineering/guides/po-33/en) | Loop 16, 12, short, shorter; unison, unison low; octave up, down; stutter 4, 3; scratch, scratch fast; 6/8; retrigger; reverse; none | "hold FX and press 1-16" |
| [EP-133](https://teenage.engineering/guides/ep-133/effects) | Its twelve pads turn into "punch-in fx" | "pressure sensitive and can be combined" |
| [Circuit Rhythm](https://userguides.novationmusic.com/hc/en-gb/articles/26207066285074-Mixing-and-performing-on-your-Circuit-Rhythm) | Beat repeat at six speeds, reverser at two, gater at four, phaser, vinyl | The effect "remains active until the pad is released" |
| [SP-404MK2](https://static.roland.com/manuals/sp-404mk2_reference_v200/eng/37138693.html) | [List](https://static.roland.com/manuals/sp-404mk2_reference_v200/eng/37138818.html) with DJFX Looper, Scatter, Stopper, Tape Echo, Super Filter, VinylSim | "only while you hold down the effect buttons" |
| [CDJ-2000NXS](https://www.manualsdir.com/manuals/486065/pioneer-cdj-2000nxs.html?page=30) | Loop, reverse, scratch | **Slip:** "Normal playback continues in the background even while scratching", and resumes when he lets go |

Four makers, one rule: **hold to have it, let go to be back.** It cannot be left on by mistake, which is
why it suits him. Slip is the second half: the song has gone on underneath, so letting go always lands right.

### 4.2 What is possible here

The record goes from the player to the sound card outside the browser. The page can ask for the last seconds.

| Effect | A. On a loop of his record in the page (works today) | B. On the record itself, with a mute in the kiosk helper | C. Without either |
|---|---|---|---|
| Stutter, beat repeat, loop shorter | Yes | Yes: past material is all they need | No |
| Reverse, scratch, tape stop | Yes | Yes | No |
| Under water, telephone, wah, gate, pump on the beat | Yes | Up to the tape's length, then it must fetch more | **No** |
| Echo throw | Yes | Yes | Only as an extra echo of the past, over the record: muddy |
| Faster, slower, higher, lower | Yes | For a moment | **No** |
| Sidechain (the record dips when he drums) | Yes | Crude: volume only | **No**: volume goes by the server, too slow for a beat |

- **A is what the games do now** (`games/deck.ts`): at most 12 s of the record loops in the page while the
  speaker waits [code]. Every effect in the table is then ordinary Web Audio. The price: a loop, not the song.
- **B, "slip".** The kiosk helper mutes the player's own stream for as long as he holds
  (`pactl set-sink-input-mute`, [man page](https://manpages.debian.org/trixie/pulseaudio-utils/pactl.1.en.html)),
  and the page plays the tape bent. The player is not told, so the song runs on. The tape is copied from
  inside the player ([squeezelite](https://github.com/ralph-irving/squeezelite/blob/master/output.c),
  `_vis_export`), before that mute, so it keeps filling. The page should then follow the tape all the time
  instead of fetching 2 MB on a press. Size M. UNVERIFIED: the time from press to mute, and whether the
  seam is heard.
- **C is closed by the browser.** Chromium leaves out what a speaker is playing from its list of inputs:
  "Exclude output monitor (i.e. loopback) devices"
  ([source](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/media/audio/pulse/audio_manager_pulse.cc)).
  PipeWire can dress the record up as a microphone
  ([loopback module](https://docs.pipewire.org/page_module_loopback.html), "virtual source"), and then the page
  could bend everything live. **Do not.** The record would depend on the page, and a frozen page would mean
  silence. Reliability is principle 1 in PRODUCT.md.

**Not possible without changing the player or the path of its sound:** a filter or an echo running along
with the record for as long as he likes; its tempo or key changed while it plays (Music Assistant can shift
the key, but restarts the song, note 15); anything that needs what comes **next**, such as "drop at the next
chorus"; a true sidechain on the beat.

## 5. What a five-year-old's hands can do

| Feature | Evidence | So |
|---|---|---|
| **Hitting in time** | Children of 2½ and 4 show "limited accuracy when attempting synchrony with an external beat", and it improves with a person ([review 2026](https://doi.org/10.1111/nyas.70386)). 36 children of 2.5, 3.5 and 4.5 kept time better with a human partner than with a machine or a loudspeaker ([Kirschner & Tomasello 2009](https://doi.org/10.1016/j.jecp.2008.07.005)) | Never need timing. The machine lands things on the beat. A second player is worth more than any effect |
| **Repeating a rhythm** | A drum-back task worked as a measure with 151 children of **5** to 8 ([2026](https://doi.org/10.3758/s13428-026-03086-x)) | Short call and answer is fair from now on, without a verdict |
| **How hard** | 6-year-olds held a steady finger force worst of four groups (6, 8, 10, adult) ([Deutsch & Newell 2001](https://doi.org/10.1006/jecp.2001.2642)). No study of pad strength at 5 was found: **UNVERIFIED** | Two steps, soft and hard, no more. The evaluation came to the same for Kjempe og mus |
| **Pressure** | The same study. His pad sends it, about every 40 ms (note 12) | "More when I push" as a bonus; never the only way |
| **Holding** | Tap-and-hold on a **touch screen** succeeds 20% of the time (PRODUCT.md). A pad is not glass, and holding a noisy thing is natural (Judgement). No study found: UNVERIFIED | The first tap must already do something. Holding only makes it last |
| **Knobs** | No study found for this age | Large, slow effects that sound right everywhere, as today. Nothing that only a knob can reach |
| **Remembering which pad** | A span of about three at this age (note 14) | Four columns he can learn, not sixteen secrets |

**The pad's own buttons.** NOTE REPEAT runs at the pad's own tempo, not the record's. A roll made by us, for as
long as he holds a drum pad, can follow the record and swell with pressure, as on
[EP-133](https://teenage.engineering/guides/ep-133/functions). 16 LEVEL as a "staircase" from mouse to giant is
charming, but he cannot see that it is on. Leave both off (note 12 §9). **Banks:** with the status reply (§2) the
screen can follow PAD BANK at once, and the bank keys on screen can move the pad.

## 6. Outside the studio

- **Sounds over a film.** Works already (§1). Add: while a video plays, bank 2 is the *film* kit and the
  hit pad blinks in a corner. The film must not duck. Pressing Space, he makes the silence himself.
- **A story to make sounds for.** One picture fills the screen: forest, sea, town, space. The nearest row of pads
  is weather that stays on until hit again. The rows above are things that happen, and the picture moves with
  them. No task. A parent tells, he makes the thunder. The microphone creature (●) is a character. This is the old
  radio play, and with a grown-up it is talk as well as noise.
- **A record by pad.** His last sixteen covers, or four, as pads: fast, no arrows. It breaks a rule the parent made:
  "Pads never control Platebunken" (plan §1). It also skips the browsing that PRODUCT.md calls the feature.
  A compromise: only on the crate, only while a key is held. **Not without the parent's word.**
- **Room light.** The server can already dim and sweep one light (`studioLight.ts`) [code]. At most one or two
  changes a second (note 09), so a light can follow a **scene**, never a drum. Good inside the story (night
  falls, lightning is one slow swell). As a switch on a pad it is a toy for ten minutes and a quarrel at bedtime.
- **Knocking on the sibling's kiosk.** He plays a short knock, up to eight hits. Her screen shows his face and
  plays it; she answers with a key. Events only, no audio, so it can never listen in. Her side has the chat's
  channel, his has none. **M-L.** Rules needed first: quiet hours, one knock at a time, her "not now".
- **Bedtime.** Lights and pads wake people up. The most that fits: at quiet time the pads go to one soft kit at
  low volume and the lights go dark. **Waking:** the alarm exists; do not add pads to it.
- **Letters and numbers** exist (Telletromma, Bokstavbandet). **Patterns are the gap.** Across 71 studies patterning
  goes with mathematics (r = .42), and more so in younger children
  ([meta-analysis 2026](https://doi.org/10.1037/bul0000534)). That is a correlation, not proof that a game teaches it.
  A loop is a pattern: lamp-lamp-drum. The step grid does it on screen; on lit pads it becomes a row he can see run.
- **Simple coding.** The same grid *is* a program: do this, then this, again. Trials with 4-6-year-olds are few
  and small ([ScratchJr, N = 34](https://doi.org/10.1016/j.heliyon.2024.e30482)). Do not build a coding game.
- **With a parent or the sister.** Remiks and Konsert have a `duet` setting, lower eight pads against upper eight, and
  it is always off [code: `startGame`]. One JP-1 is enough. By the evidence in §5 this is the best-founded idea in this
  note, and the cheapest.
- **A real instrument.** Bank 3 is a five-note scale: nothing clashes, but few tunes he knows fit it. A "first song"
  needs do-re-mi-fa-so-la on the two nearest rows, and the pad lit that comes next. The song **waits** for him:
  no speed, no score. Old nursery tunes are free to use; write the notes ourselves. Finger drumming proper (kick
  left, snare right) comes when he asks, at seven or so (Judgement).

## 7. What to avoid

- **Loudness.** Keep to the ceiling: WHO-ITU's children's mode is 75 dB(A) for 40 h a week (note 15).
  The AAP: young children "must rely on adults to remove them from noisy situations" and "may not recognize
  hazardous noise exposures" ([2023](https://doi.org/10.1542/peds.2023-063752)). New sounds go through the
  same limiter. Measure once at his head: record at the ceiling, both hands on the pads, the microphone on.
- **Startling sounds.** Screams, explosions and alarms: leave the scream out, start the explosion softly.
- **Too much at once.** With 4 toys instead of 16, toddlers played longer and in more ways with each (n = 36,
  [Dauch et al. 2018](https://doi.org/10.1016/j.infbeh.2017.11.005)). They were younger than he is, but sixteen is
  exactly our number. One new kit at a time; four kinds, not sixteen; nothing new moves something old.
- **Sound that replaces talk.** Electronic toys gave fewer adult words and turns than books or plain toys, with
  infants of 10-16 months ([Sosa 2016](https://doi.org/10.1001/jamapediatrics.2015.3753)). Prefer what a parent can join.
- **Reward loops.** No stars, streaks, unlocked kits or "correct" sounds (notes 04, 14). Two things to leave on the
  shelf: Yamaha's quiz with its buzzer, and myTRACKS' button that throws in random notes. The same pad must always
  answer the same way.
- **Lights.** Not over three flashes a second, no pulsing red (note 09). A stutter effect must not make pads or screen
  flicker in time with it.
- **Recording by itself.** Keep only what he holds a pad to keep. A parent can hear and delete it in /admin.

## 8. Every idea, judged

Understands = without reading. Heard = something within a second. Works = with what is here today.

| Idea | Understands | Heard | Works | Size | Main risk |
|---|---|---|---|---|---|
| His own sounds on the pads | Yes: hold, speak, let go | At once | Yes, with pad release | M | The record in the recording; rude words for months |
| Effects held on his record | Yes: the disc does what he hears | At once | Yes, as a loop | M | A pad left "on" if the release is lost |
| Lights on the real pads | Yes, better than the screen | — | After a test | S test, M | Undocumented; another owner's findings |
| New banks | Yes, by pictures | At once | Yes | S each | Choosing and levelling by ear |
| Two on one pad | Yes, with a person | At once | Yes | S-M | None; needs a person |
| Even slices, longer tape | Yes: the row plays his song | At once | Yes | S | Tempo guessed wrong |
| Story with sounds | Yes: a picture that moves | At once | Yes | M | The drawing decides it |
| Film kit over videos | Yes | At once | Almost there | S | Loud over speech |
| Drum roll by holding | Yes | At once | Yes, with release | S | Clashes with today's "wah" on pressure |
| First song that waits | With lights yes, on screen partly | At once | After the lights | M | Becomes a lesson |
| Pattern row on lit pads | Partly | Next beat | After the lights | M | Abstract |
| Orchestra, world instruments | Yes | At once | Yes | S each | Few; adults love them more |
| Record by pad | Yes | 1-3 s (the server) | Yes | M | Breaks "pads never control"; skips browsing |
| Room light by pad | Yes | Nothing to hear, about 1 s to see | Yes | S-M | Bedtime |
| Knock on the sibling's kiosk | Yes | In her room | Half | M-L | Pestering; quiet hours |
| Slip on the live record | Yes | At once | With a helper change | M after effects | The seam; the mute stuck on |
| Quiet pads at bedtime | Yes | At once | Yes | S | Plays instead of sleeping |
| 8-bit pack | Yes | At once | Yes | S | Little new |
| Coding game | No | Late | No | L | Not his age, not this product |

**The ten best, in order:** 1 his own sounds; 2 held effects; 3 lights; 4 new banks (vehicles, house, forest); 5 two
on one pad; 6 even slices and a longer tape; 7 the story, with the film kit; 8 drum roll by holding; 9 the first
song that waits; 10 the pattern row.

Why that order: 1-3 change what the thing *is*; 4-6 are cheap and safe; 7 needs a drawn world; 9-10 wait for 3.

## 9. The first three, ready to start

### 9.0 First: letting go, and which pad (S)

- `midi.ts` `message()`: for the pads, a note-off returns a new event `{ kind: "release", bank, index }`. Today it
  returns nothing ("letting go means nothing"). `pressure` gains `bank` and `index` from `padOf(channel, data1)`.
- The echo filter must cover the release too (every message comes on two cables).
- `engine.play` ignores a release. `entersStudio`, the activity report and the maker must not count it as playing.
- A hold must end by itself: on disconnect, when the page hides, when the game ends, and after 8 s with neither
  pressure nor a hit. The helper promises never to lose a note-off [code], but he will pull the cable.
- Keyboard: Enter down and up are the same hold. His page has no key-up for pads today.
- **Measure:** what a held pad sends with NOTE REPEAT on. If it is off-on-off-on, bridge gaps under about 80 ms.

### 9.1 His own sounds: the kit "Mine" (M)

**What he does.** He puts the kit with the microphone on bank 2, from the box. Sixteen sleeping creatures. He presses
● (the microphone, as everywhere), holds a pad, says "MJAU", lets go. That creature wakes, and says it. From now on that
pad says it.

| State | Hit | Hold |
|---|---|---|
| Empty, ● off | The creature's own pip, and the microphone sign pulses once. Never silent | the same |
| Empty, ● on | a tap records nothing: pip | records while held, at most 3 s; plays it back on release |
| Full, ● off | plays; harder = louder | plays |
| Full, ● on | plays | after 0.4 s records over it |

- **Sound.** Dry, before the creature effect. `OpenMic` already has the stream open; give it a dry tap. `PhraseTape`
  (`games/phrase.ts`, new) already keeps 0.3 s from before the gate, so the first consonant is not lost: reuse it. While a pad records, the live creature is shut: no howl, no double.
- **Clean up.** Trim to 30 ms before the first sound over the gate, and the end likewise. `normalise` in `chop.ts` (−3 dBFS,
  at most +24 dB), fades of 4 and 12 ms. Nothing over the gate: keep nothing, pip.
- **The record.** Echo cancelling does not hear it. The page can claim the microphone (`gameClaim("mic")`), which pauses
  it through the server: how fast is not measured. Record anyway; his mouth is much nearer than the speaker.
- **Keep.** `POST /api/studio/songs` with a new kind `pad`, `meta: { slot }`. Two traps: the server refuses less than half a
  second, so pad short sounds with silence; and it prunes by age (8 for `voice`), so this kind must replace **by slot**.
- **/admin.** A list of sixteen: play, delete. His voice stays on the server, never in the repo.
- **Files.** New `studio/mine.ts` and test; `openMic.ts`, `samples.ts` (KITS, bank 2), `sleeves.ts`, `index.ts`,
  `store/studio.ts`, `app.ts`, `admin.ts`.
- **Done when:** twenty short words each keep their first consonant; a reload brings all sixteen back; ● off can never
  record; unplugging the microphone while he holds ends it quietly; Enter held on the drawn pad does the same.
- **Later:** knob 3 already bends the pitch of what plays. A second pad kit could spread one sound over bank 3's scale:
  "mjau" as a tune.

### 9.2 Effects he holds: a ninth game, "Snurr" (M)

**What he does.** His cover as a record fills the screen and turns; the music is his own record. He holds a pad and the disc
does what he hears: it jerks, stops, spins backwards, sinks under water. He lets go, and the song is there again. **Four columns,
and further up is more.** Four things to learn, not sixteen.

| Row | Hakk (stutter) | Snu (turn) | Dykk (under water) | Rom (echo) |
|---|---|---|---|---|
| 4, top | 1/8 beat | backwards | telephone | echo that keeps going |
| 3 | 1/4 | record stops, as when the plug is pulled | wah on every beat | large hall |
| 2 | 1/2 | octave down, slow | gate, on and off | echo on the half beat |
| 1, nearest | one beat | scratch back and forth | muffled; harder press = deeper | one echo |

- **Start.** `startTakeover` with `GameDeck`, as the other scene games: the demo beat at once, his record when the tape has it.
- **Sound.** Put a chain between `recordBus` and `master` in `games/sound.ts`. Dykk and Rom are filters, gain and a delay
  on that bus (feedback at most 0.55, as the echo knob). Hakk and Snu silence the main source in 5 ms and play their own
  from the same buffer: a loop between two points; a **reversed copy** of the buffer; `playbackRate` run down to 0 in 0.8 s.
- **At once, not on the bar.** The effect takes the last whole beat (`clock.t0`, `bpm`) and starts within one audio block.
- **Letting go** starts the record where it *would have been*: `(now − t0) mod length`. That is slip.
- **Two at once.** Different columns add up. In one column the last pad wins, and the earlier comes back if still held (as Novation does).
- **Picture.** The disc's angle comes from the sound's position, so it cannot disagree with the ear. It jerks by **angle**,
  never by light. A plain tap plays the effect for one beat, so tapping is a game too.
- **Where.** Pads 1-8 hold eight games, and none may move. Pad 9, or the pad of a game the evaluation would hide.
- **Files.** New `games/snurr.ts`, `games/punch.ts` (pure: which effect wins, where to resume, tested) and test; `sound.ts`,
  `games.ts`, `screen-state.ts` (`GAME_PADS`), `index.ts` (sting), `games.css`.
- **Done when:** both fists down for a minute give no click, howl or stuck effect; the game closes with one press while pads
  are held; the limiter never lets more out than the record alone at the same volume (measured in an offline render).
- **Look first.** Prototype the disc and four effects before the rest.
- **Next step, B in §4.2:** the same effects on the real record, from the studio. Only when he loves this.

### 9.3 Lights on the real pads (S test, then M)

**The test: a quarter of an hour, with the parent, when he is not there.** Stop at the first surprise.

1. Note the colours of all three banks (a photo).
2. Ask only: HELLO, preset query, status query, GOODBYE on cable 3. Is the reply 47 bytes, with the bank we see?
3. Send pad 1 white, once. Does it change? Do the pads still send notes?
4. PAD BANK on the pad, ask again: does the reply follow?
5. Ten pictures a second for a minute, while the parent drums. Any hit lost or late?
6. Switch the pad off and on (it has a battery, note 12 §6, so pulling the cable is not enough). **Are the old colours back?**
   If not, colours are being stored: stop, and drop the idea.

**Then build.**
- **Helper** (`platebunken-studio.py`): open the third cable for writing (reading and writing are separate, and as with reading,
  ask which cable the open gave). About 60 lines: pack, checksum, HELLO, status, colours. Written from the notes, credited, standard library only.
  An **allow-list** of the six known messages (HELLO, GOODBYE, preset query, status query, bank select, colour), so `78 59 68` (save) can never leave the
  machine, with a test. At most 8 pictures a second, only changed pads, newest wins.
- **Page to helper:** one text frame `{ "pads": [16 colours] }`. No reply expected. No pad, no error.
- **What light means, everywhere the same:** dim = there is something here; bright = you hit it; slow breathing = try here;
  dark = nothing. The colours are those of the pads drawn on screen, and never the only sign.
- **First uses, in order:** the bank's colour with each hit; the chooser (eight games lit, eight dark); four columns in the games;
  the empty and full pads of "Mine"; the four effects. Then the first song and the pattern row.
- **Also:** ask for the bank twice a second while the studio is up, so the screen follows PAD BANK at once.
- **When it stops:** the studio closing, bedtime or a crash: put his own colours back (the preset query reads them at the start). Switching the pad off and on resets it, if step 6 held.

## 10. The parent decides

1. **May we send undocumented commands to his pad?** Two other owners did and report it working; one saw input trouble in Chrome after a reconnect (§2). The test is built to stop early.
2. **His voice kept on the server**, sixteen short sounds, with delete in /admin: yes or no?
3. **Where the ninth game goes:** pad 9, or in place of Remiks or Bandet?
4. **"Pads never control Platebunken":** does it stand? If so, choosing a record by pad is off the list for good.
5. **Which new bank first:** vehicles, the house or the forest. Someone must listen to about sixty sounds.

## 11. Not found, or not checked

- Any study of pad strength, pressure, holding or knobs at five. §5 leans on neighbours of the question.
- Whether our JP-1 has the same firmware as theirs, and whether Linux writes to its third cable without trouble.
- Press-to-mute and pause times on the kiosk; how loud the new sounds would be; anything at all by ear.
- Pages that gave us nothing: the pad maker's own, xeno-canto's terms, Mozilla Common Voice's licence (so it is not in the table).
- Abstracts only, not the full papers: Deutsch & Newell, Kirschner & Tomasello, Dauch, Sosa, the patterning and ScratchJr papers, the AAP statement.
- Every link was asked for once. The journals', Novation's, GBIF's and iNaturalist's pages refuse a script; those facts came
  through Europe PMC, Novation's help API and the two open APIs, so open the page before relying on one.
- Counts from Freesound, iNaturalist and GBIF are from 2026-12-24 and will move.

## Sources

Linked where used. The ones that carry the most:

- JP-1 lights: https://github.com/drcircuit/JP-Pwned (`docs/protocol.md`, `docs/integrating.md`, `LICENSING.md`), https://kirajav.dev/en/projects/jamjum-jp1/
- Held effects: https://teenage.engineering/guides/ep-133/effects, https://teenage.engineering/guides/po-33/en, https://userguides.novationmusic.com/hc/en-gb/articles/26207066285074-Mixing-and-performing-on-your-Circuit-Rhythm, https://static.roland.com/manuals/sp-404mk2_reference_v200/eng/37138693.html
- Children's instruments: https://blipblox.com/pages/owners-guides (myTRACKS owner's guide), https://usa.yamaha.com/files/download/other_assets/9/1277669/psse30_en_om_c0.pdf
- What the browser may hear: https://chromium.googlesource.com/chromium/src/+/refs/heads/main/media/audio/pulse/audio_manager_pulse.cc, https://docs.pipewire.org/page_module_loopback.html
- Wildlife sounds: https://api.inaturalist.org/v1/docs/, https://www.gbif.org/dataset/f11db245-3f9f-4fc6-a0cc-12b4124d081b (the trap in §3.1)
