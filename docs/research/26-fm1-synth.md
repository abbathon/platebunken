# The M-VAVE FM-1 (SK15): what it is, and what it could do on both kiosks

Researched 2026-12-24, before the synth had arrived, from the maker's product page, manual, release notes, MIDI table
and open firmware source; the FCC filing; the source of Linux, PipeWire, WirePlumber, Chromium and Music Assistant; and
our own code in the evening's combined worktree. It builds on 10 (lit keys), 12 (the pad's MIDI), 13, 15 (latency,
hearing), 19 (loops), 23 (Synge) and 24 (pads). Note 25 (songs to learn) did not exist yet; §7 says what it must supply.

Markers: **UNVERIFIED** = not found at the source, or nobody has tried it on our hardware. **[owner]** = one owner
says so in public. **[reverse]** = read out of the firmware by outsiders. **[code]** = read in our source.
**Judgement** = our own reasoning. Nothing here was heard, measured or sent to a kiosk.

## 1. The short version

1. **One product, two names.** The maker calls it FM-1. Sellers write "FM-1 (SK15)". It is a pocket synthesizer with a
   sound of its own, 27 small keys, a speaker, a battery and a colour screen. §2.
2. **The kiosk can light its keys, on the newest firmware.** V16 (21 October 2026) lights each of the 27 keys from
   outside. This is the lit keyboard note 10 wanted. Which firmware ours ships with is not known. §3.
3. **To a computer it is also a sound card, and that is a trap.** Plugged in, it may take over the record, or be
   opened as a microphone. Three small guards must be in place **before** it is plugged into either kiosk. §4.
4. **The hearing limit does not reach its own speaker or headphone socket.** A stereo plug left in the headphone socket
   silences the speaker and keeps headphones out. The sound then comes from the kiosk, under the limit. §5.
5. **Build in this order** (§6): her own instrument on the wall; songs that wait for her, with lit keys; the keys that fit
   the record she is playing.
6. **On kiosk-1 it already works as the studio's keyboard**, with no new code [code], once the guards are in.

## 2. What it is

### Name, maker, and how to tell from the order

| Question | Answer | Source |
|---|---|---|
| Who makes it | 珠海笙科智能科技有限公司, brand M-VAVE. The FCC filing says Sinco Intelligent Technology, Zhuhai | [licence file](https://github.com/m-vave/fm1_open/blob/main/THIRD_PARTY.md), [FCC 2ARCP-FM1](https://fccid.io/2ARCPFM1) (a mirror) |
| "FM-1" | The model name in the maker's own table. The FCC says "FM Synthesizer", model FM1, granted 2026-08-14 | [product page](https://www.m-vave.com/product?id=fm-1), FCC |
| "SK15" | Only in shop titles: "M-VAVE FM-1（SK15） Mini FM1 Synthesizer – 27 Keys". Not on the maker's page, in the manual or in the source. What it stands for: UNVERIFIED | [one listing](https://www.lazada.sg/products/m-vave-fm-1sk15-mini-fm1-synthesizer-27-keys-3-channel-midi-12h-battery-tft-display-blackgreypurpleorangenavygreen-i13937558627.html) |
| Variants | Colours only: black, purple, orange, black-green, cool grey, white-blue | product page |
| CE | The Danish importer's manual says it "complies with applicable EU directives". The declaration itself was not found: UNVERIFIED | [importer's manual](https://m.media-amazon.com/images/I/A1WOydif9HL.pdf) |

**Certain enough?** Yes. Both names are in the shop titles of one product, and no other product with either name was
found. The order is right if it says **27 keys**, a colour screen and "6 operators" or "128 presets". If it says SMK-25 or
SMK-37, it is another M-VAVE keyboard, and most of this note does not apply.

### What the maker says it has

| Part | Fact | Source |
|---|---|---|
| Keys | 27, silicone, piano layout, each with a light. F3 to G5, MIDI notes 53–79; OCT moves ±3 octaves, transpose ±12 | [manual](https://manualf.oss-cn-hongkong.aliyuncs.com/manual/MIDI-KEYBOARD/FM-1-manual.pdf) p. 12 |
| Key size | The case is 161.5 mm wide and there are 16 white keys: **at most 10 mm each** (arithmetic) | product page |
| How hard she plays | **Not felt.** The strength is one setting for all keys, 1–127. In the maker's open source a key is on or off and always sends 100 | manual p. 8, [`screen.c`](https://github.com/m-vave/fm1_open/blob/main/app/screen.c) |
| Sound | FM, six operators, 32 algorithms, 128 presets. Reads Yamaha DX7 banks | product page |
| Notes at once | 12; **20 on V16**, shared by eight parts | product page, [release notes](https://yms-file-store.oss-cn-hongkong.aliyuncs.com/software/releaseNote/firmware/FM-1.txt) |
| Effects | Filter, reverb, delay, distortion, chorus, phaser | product page |
| Plays by itself | Arpeggiator, 7 modes, with latch. Sequencer, 16 patterns of 16 steps; 64 steps on V16. Both can follow an outside clock | manual p. 9–11, release notes |
| Sound out | One 3.5 mm stereo headphone socket, no separate line out. A small speaker that goes silent with a plug in. Loudness: **not published** | manual p. 13–14 |
| MIDI in | USB-C, Bluetooth and a 3.5 mm input, all at once. The box holds no MIDI adapter | product page |
| MIDI out | USB and Bluetooth: "Note On/Off with velocity from keyboard, arpeggiator, or sequencer". **Nothing about knobs** | manual p. 13 |
| Power | 2000 mAh, about 12 hours, or USB; charges by USB-C; has a power switch | manual p. 13–14 |
| Size, in the box | 161.5 × 96.5 × 28.6 mm, 251 g. Synth, box, manual. **No cable listed** | product page |

### Over USB

- **Class compliant?** The manual says "a standard USB MIDI device". On Linux an owner's `amidi -l` shows `FM-1 MIDI 1`, one
  cable, and it plays ([owner](https://github.com/benny-sparra/fm1-dx7-patch-importer/issues/52)). Not tried on ours.
- **Which name?** Two are seen on Linux: `FM-1` (that owner) and `USB Composite Device` ([reverse](https://github.com/AL-255/FM-1-RE/blob/main/docs/io/11-ota-protocol.md)).
  macOS shows the second. The number is the same for both: **`4c4a:c755`**. Match on the number first.
- **Sound over USB, both ways.** V16's notes describe "USB recording" of the synth, with a switch for whether the computer's own
  sound is in it. Owners did the same in July, before V15: a phone lists the FM-1 as an input, and the phone's sound comes out of the synth
  ([owner](https://www.elektronauts.com/t/m-vave-fm-1/252170/106)). In the maker's open source it is always
  [speaker and microphone in one](https://github.com/m-vave/fm1_open/issues/25), 44.1 kHz stereo.
- **The volume knob and USB.** In the maker's *open* firmware the sound sent over USB is taken **after** the knob
  ([`audio_output.c`](https://github.com/m-vave/fm1_open/blob/main/app/audio_output.c)), so knob at zero is silence there too.
  The ordinary firmware: UNVERIFIED.
- **Local off** (keys send, synth silent) exists only in the open firmware ([README](https://github.com/m-vave/fm1_open)). It is
  not in the manual or in V16's notes.

## 3. What the kiosk can tell it

| Can the kiosk … | Answer | Source |
|---|---|---|
| light a key? | **V16: yes.** "notes 0–26 on the channel selected by Effect Ch control the 27 key LEDs individually … do not trigger the synthesizer". On or off, one colour. The lights stay put when OCT is pressed | release notes, 6.6 |
| light a key on V15 or older? | **No, and it would make a noise.** There the same message is an ordinary very low note | [MIDI table](https://yms-file-store.oss-cn-hongkong.aliyuncs.com/software/releaseNote/firmware/FM-1%20MIDI%20EN.docx) |
| choose a sound? | Program change 0–127 gives sound 1–128 | MIDI table |
| turn the effects? | CC 0–23 on the effects channel (channel 2 from the factory) up to V15; **CC 70–93 on V16** | MIDI table, release notes 3.7 |
| set its volume? | V16: CC 7. What happens when she then turns the knob: UNVERIFIED | release notes 6.2 |
| shape one operator? | `F0 43 10 pp qq vv F7`, one value of the sound at a time | MIDI table |
| draw on its screen? | **No.** Nothing in the manual, the table or V16's notes | — |
| read its knobs? | **No** on the maker's firmware (§2). Community firmware can | — |

**Firmware.** V16 is the newest on the [download page](https://www.m-vave.com/download.html), made for Windows and Mac. The
version is shown on the last GLO page, but only since V16: **no version there means V15 or older.** Three cautions:

- **Do not go back.** An owner found that V15 plays only [one note at a time](https://github.com/m-vave/fm1_open/issues/16) after a visit to V16.
- Take other MIDI things out of the computer while updating ([owner](https://github.com/m-vave/fm1_open/issues/18)).
- **No community firmware on a child's synth.** Units sold since the autumn may have another memory chip, and firmware that does
  not know it can lose what is saved and [block later updates](https://github.com/cicloid/awesome-fm-1). They are said to be the ones with
  [the logo on the front](https://learn.adafruit.com/fm-1-firmware-flasher).

The maker's own updater sends the firmware as SysEx over the same USB MIDI port. So the kiosk must never send the synth SysEx by accident: §7.4.

## 4. Before it is plugged in anywhere: three traps

These follow from the synth being a sound card. All are in how our kiosks work today, and none needs the synth to be fixed.

**Trap 1: the record may move to the synth.**
- Both kiosks play the record to PipeWire's *default* output [code: audio role]. The synth adds an output.
- WirePlumber gives a USB card and the built-in one the [same rank](https://gitlab.freedesktop.org/pipewire/wireplumber/-/blob/0.5.8/src/scripts/monitors/alsa.lua) (1009 each, if both
  show up as analogue stereo) and takes [the highest](https://gitlab.freedesktop.org/pipewire/wireplumber/-/blob/0.5.8/src/scripts/default-nodes/find-best-default-node.lua), unless one was chosen by hand. Which wins on ours: UNVERIFIED.
- If the synth wins, the record comes out of its little speaker, or out of headphones plugged into it, **past the calibrated
  speaker**. That is the worst case for hearing.

**Trap 2: Synge or the studio may take it for a microphone.**
- `pickMics` (Synge) takes the first two inputs that are not the laptop's own. `pickMic` (the studio) prefers a name with "USB" in it.
  "USB Composite Device" fits both [code].
- Then her synth goes through the robot voice, or his studio stops hearing his real microphone.

**Trap 3: notes twice.** On V16 several parts can be layered on one key. Whether one press then sends several notes: UNVERIFIED.
Our echo filter covers the pads, not keyboards [code].

**The guards (S, both kiosks, first of all):**

1. *Ansible, audio role:* a drop-in, `/etc/wireplumber/wireplumber.conf.d/51-platebunken-synth.conf`, so that PipeWire never touches the synth's sound:

   ```
   monitor.alsa.rules = [
     { matches = [ { device.vendor.id = "0x4c4a", device.product.id = "0xc755" } ]
       actions = { update-props = { device.disabled = true } } }
   ]
   ```

   [`device.disabled`](https://pipewire.pages.freedesktop.org/wireplumber/daemon/configuration/alsa.html) means "WirePlumber will not create it at all". Rules may match any property the device has
   ([source](https://gitlab.freedesktop.org/pipewire/wireplumber/-/blob/0.5.8/src/scripts/monitors/alsa.lua)), and PipeWire writes the numbers as [`0x%04x`](https://gitlab.freedesktop.org/pipewire/pipewire/-/blob/1.4.2/spa/plugins/alsa/alsa-udev.c). MIDI is another path and
   stays. Not run yet. `4c4a` is the chip maker's number and may turn up in other cheap gadgets.
2. *`mic.ts` and `syngeLogic.ts`:* add `fm-?1\b|composite device` to both `INTERNAL` patterns, with a test each. This holds even if the
   rule above does not.
3. *`midi.ts`:* for keyboards, the same note from the same card within 30 ms counts once.

## 5. The hearing limit

**What the limit covers today:** everything the page plays (limiter, ceiling, the room's volume) and the record (Music Assistant's
volume under the same ceiling) [code]. **What it cannot cover:** the synth's own speaker, its headphone socket, and Bluetooth.
Its MASTER knob is hers to turn, and the maker publishes no level.

| Way to sound | Under the limit? | Delay to expect | Needs |
|---|---|---|---|
| **A. The kiosk's sounds**, from her keys | **Yes** | 15–45 ms (note 15's estimate) | A plug in the headphone socket |
| B. Its own speaker | **No.** Set by the knob, measured by a parent | None from us | Nothing |
| C. Its sound over USB, through the page | Yes | 55–75 ms, as a microphone (note 15's estimate): **too late to play** | Guard 1 relaxed; the plug |
| D. Its sound over USB, straight through PipeWire | Only with a limiter built there | 5–15 ms (note 15's estimate) | A limiter in PipeWire. M |
| E. Its headphone socket into a USB sound card | Only with the same limiter | As D | A sound card with a line input. Buys nothing over D |

**Recommendation.** Build **A** now. Look at D when the synth is here and V16's USB sound is proven, because her 128 sounds are half
the fun. Never E: no sound card is needed.

**The plug is the best safety device here.** The manual: headphones "automatically mute the speaker", and other plugs than stereo (TRS) may
"prevent the built-in speakers from being muted". A short stereo plug left in the socket does two things at once: the speaker is
silent, and there is no place for headphones. Away from the kiosk a parent takes it out, and the speaker works.

**Rules for the parent**
- At the kiosk: plug in, Bluetooth off (a long press on HOME; its light goes out, manual p. 8).
- Away from the kiosk: turn MASTER to full, choose a loud sound, and measure where her ear is with a phone. Over 75 dB: agree on a mark
  for the knob, and put it there. 75 is WHO's children's level for 40 hours a week (note 15).
- No headphones in it at all until somebody has measured them. No level is published for that socket either.

**One thing to measure early.** Outsiders read the older firmware as looking at the keys every 20 ms and wanting three looks before a press
counts ([reverse](https://github.com/AL-255/FM-1-RE/blob/main/docs/io/07-input.md), "med"). That would be 40–60 ms before *anything* sounds, its own speaker included.
If so, it is a synth for tunes and pads of sound, not for drumming.

## 6. Use cases

First = something nice within a minute. Month = still fun then. Alone = works without the kiosk.

| Idea | For | First | Month | Reading | Alone | Size | Main risk |
|---|---|---|---|---|---|---|---|
| **Her instrument on the wall** | her | Yes: press a key, the room opens and sounds | Some; it carries the rest | Little: picture and name | The synth itself, yes | M | Doubled sound if the plug is out |
| **Songs that wait, with lit keys** | her | Yes: a tune she knows by the third minute | **Yes**, one new song at a time | Little | Afterwards: she can play it | M | Lights need V16; becomes a lesson |
| **The keys that fit the record** | both | Yes: everything she hits sounds right | **Yes**: every record is new | No | No | M | The key guessed wrong |
| The studio's keyboard: play and record a track | him | Yes | Yes | No | — | **0** | The traps in §4; he gets lost in the synth's menus |
| Lit keys as his "press here" | him | Yes | Some | No | No | S after the lights | V16 |
| Sound workshop: how FM works | her | Yes: a smooth tone becomes a bell | A week, then now and then | A little | Partly | M | A toy for an afternoon |
| Ta opp with voice and synth, in Synge | her | After a song or two | Yes | Yes, the words | No | M | Synge's timing (note 23) |
| The synth's sound drawn as moving light | both | Yes | A little | No | No | S after D | Needs its sound over USB |
| Her knobs shape the picture | both | — | — | No | — | — | **Not possible** by MIDI (§3) |
| Its own sequencer in time with the record | her | No: menus first | Some | Yes | Yes | M | Fiddly; loops that never end |
| Duet between the kiosks | both | Yes | Yes, with a sibling | No | No | **L** | Quiet hours, pestering (note 24 §6) |
| Scores, speed, stars | her | — | — | — | — | — | Leave out of the first versions (plan §2d: off by default) |

### The first three, and why

1. **"Synthen", her instrument room.** Everything else stands on it: keys in, sound under the limit, the piano drawn, coming and going
   safely. It is useful with any firmware.
2. **Songs that wait.** It answers "what do I do with it?" in the second week. The first lit key needs no words. The kiosk waits for
   her, so there is no speed and no failing. Without V16 the drawn piano lights instead, and the room is the same.
3. **"Passer til plata": the keys that fit.** With a record on, five keys light, and whatever she plays on them sounds right. It needs no
   reading, so **he can have it too**, and it brings her back to her records, which is what the wall is for.

**How the key is known.**
- *Music Assistant.* Its Smart Fades analysis finds a "musical key" and a track then carries [`audio_metadata.musical_key`](https://github.com/music-assistant/models/blob/main/music_assistant_models/media_items/metadata.py), as in "F# minor".
  It is in 2.10, our version ([source](https://github.com/music-assistant/server/blob/2.10.16/music_assistant/controllers/music/media/tracks.py)). It is an extra, "more CPU and memory intensive than the rest", and wants AVX2 and
  4 GB; a song is analysed [while it plays the first time](https://www.music-assistant.io/audio-analysis/smart-fades/). Whether ours has it on, and whether it covers Qobuz songs outside the library: UNVERIFIED. **Try it first.**
- *Otherwise, in the page:* kiosk-2 already keeps the last 92 s of the record [code]. Add up how much of each of the twelve notes there is, and compare
  with the 24 keys. Pauws did this in 2004: [75.1 % exactly right, 94.1 % right or a near relative](https://archives.ismir.net/ismir2004/paper/000142.pdf), on classical piano. For pop: not found.
- **Light five keys, not seven.** The five-note scale is the same for a major key and its relative minor, and four of five are the same for its nearest
  neighbours (arithmetic). So most wrong guesses still sound fine. Not sure enough: light nothing.

### What must wait for the synth

The lights (which firmware?), its sound over USB, the plug trick, anything about loudness, the true delay, and whether knobs or OCT send anything.
**What need not wait:** the guards, the room, the songs and the key finding. All can be built and tested against a fake device list.

### On kiosk-1

- An unknown keyboard gets the role `keys`. Its first note opens the studio, the piano is drawn, and it plays the studio's own sound. All 27 keys are inside
  the 37 drawn (48–84). His tracks and the loop take notes from any keyboard [code].
- Without the plug he hears two sounds: the synth's and the studio's.
- **He cannot read its screen.** In EDIT the black keys choose what to edit (manual p. 12) and [play no notes](https://aikellogg.com/fm1-v16-guide/). ARP with latch never stops by itself. Teach one thing: **HOME** is the way back.
- It shares the powered hub with the pad and the microphone. Its battery charges from there too.

## 7. The implementation, first two

### 7.0 Which way in for the MIDI

| | The helper kiosk-1 has | Web MIDI in Chromium |
|---|---|---|
| Permission | None | A prompt, [since Chrome 124](https://developer.chrome.com/blog/web-midi-permission-prompt). Our kiosk mode hides it, and the page waits for ever (note 12 §8) |
| Can a policy allow it? | Not needed | **No.** Among Chromium's [content policies](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/components/policy/resources/templates/policy_definitions/ContentSettings/) there is one for USB, HID, serial and more, and none for MIDI (read today) |
| Plugged in and out | Looks every 2 s; lets go of held keys [code] | Built in |
| Who holds the device | The helper alone | [The ALSA sequencer](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/media/midi/midi_manager_alsa.cc), which would shut the helper out (note 12 §1) |
| What may be sent | A list we write and test | Anything the page likes |
| Exists | On kiosk-1, tested [code] | No |

**The helper.** One way in for both kiosks, and the same `connection.ts`.

### 7.1 What kiosk-2 has, and lacks

| Has | Lacks |
|---|---|
| PipeWire, the record through it, the visualiser's feed with 92 s of tape, permission for the microphone, the engine's code in the bundle | `platebunken-studio` (the helper), its address in Chromium's allowlist, WirePlumber's hands off MIDI, the §4 rule |

All but the last come with **`kiosk_studio: true`** in her `host_vars`, applied with the `audio` and `kiosk` tags [code]. It puts no studio on her wall: her page does
not look at that switch. WirePlumber restarts, so the sound drops for a moment. **Check afterwards that the external speaker still plays**, and not the laptop's own.
The name `kiosk_studio` is then slightly wrong; rename it later, not now.

### 7.2 "Synthen", the room (M)

**What she does.** She plugs the synth in. "Synthen" appears at the bottom of her wall, with a small keyboard and the letter **O** (free today, as are A C E G Q W).
She presses it, or simply plays a note: the instrument is the way in, as on kiosk-1. A piano fills the lower half, with F to G as on the synth. Every key she
plays lights and throws a shape up. Above it stand six instruments with picture and name.

- **Six sounds:** Piano (the CC0 one we ship [code]), Orgel, Klokker, Elpiano, Bass, Romskip. The last five are two-operator FM in the page: no files, the same
  family as her synth, and the start of the sound workshop.
- **Keys:** 1–6 or ← → choose. Space pauses the record. + and − are the volume. Esc one step back. Nothing speaks.
- **The record goes on** under her. No ducking at first.
- **A note does not open the room** while she types, in Synge, in a game or in the shop.
- **It does not play by itself.** Leaving the room lets go of every note, so an arpeggio left on stops with it.
- **Unplugged while open:** held notes stop. The piano dims, "Sett i synthen" stands there, and Esc works. Plugged in again, it goes on. No error, ever.
- **Switched off at its own switch, or battery empty:** should look the same as unplugged. UNVERIFIED (checklist 10).
- **Moved to the other kiosk:** nothing to set. Each kiosk sees it, or does not.
- **Screen and sleep:** playing counts as being awake, as singing does.

| File | Change |
|---|---|
| `ansible/…/audio/tasks/pipewire.yml` (and `alsa.yml`, which cleans up) | The §4 rule, always, on both kiosks |
| `ansible/…/kiosk/templates/platebunken-studio.py.j2` | Each device in the list gains `usb` from [`/proc/asound/cardN/usbid`](https://github.com/torvalds/linux/blob/v6.12/sound/usb/proc.c). `usb_id()` exists on the pad-lights branch; take it from there |
| `studio/midi.ts` | `MidiDevice.usb`; `isSynth(d)`: the number, or else the name; double notes counted once |
| `studio/mic.ts`, `veggen/syngeLogic.ts` | Never the synth as a microphone |
| `studio/fm.ts` (new) | Two-operator voices as `KeyInstrument`s |
| `veggen/synthen.ts`, `synthen.css` (new) | The room, shaped like `synge.ts`: `init`, `open`, `close`, `key`, `ready`, `refresh` |
| `veggen/synthenLogic.ts` and test (new) | The pure rules below |
| `veggen/main.ts` | The button, the key O, Space and Esc, `keepAwake`, what covers the wall |
| `server/synthen.ts` (new), `herRoutes.ts`, `app.ts`, `admin.ts` | The switch, as for Synge |

`StudioEngine` is used as it is: `setKeys` for the instrument, and `setVolume(level, mix, ceiling)` with her room's ceiling. One engine, made when the room opens, closed when she leaves.

**In /admin, on her profile, all off from the start:**

- ☐ **Synthen på veggen hennes.** Hint: "Når synthen er koblet til kiosken hennes, åpner «Synthen» et rom der hun kan spille. La en plugg stå i hodetelefonutgangen, så kommer lyden fra kiosken."
- ☐ **Lys i tangentene.** Hint: "Bare hvis siste GLO-side på synthen viser Version 016. På eldre versjoner blir lysene til lyder."
- **Lyden kommer fra:** kiosken / synthen. The second makes the page silent, for a parent who has measured the synth's own speaker.

**Pure rules to test**

| Rule | Example |
|---|---|
| Is this the synth? | `4c4a:c755` with any name: yes. "FM-1" without a number: yes. JP-1: no |
| Does this note open the room? | On the wall: yes. In Synge, while typing, switch off: no |
| Which drawn key is it? | 53 is the first, 79 the last; 65 with OCT pressed is still an F |
| One press, two channels | One note |
| Too many notes | Over 10 held: the oldest goes (the pool does this). A stream from the arpeggiator never piles up |
| Leaving, losing the helper, unplugging | A release for every note held |
| Sound source "synthen" | No sound from the page, all the pictures |
| Not a microphone | "FM-1 Analog Stereo" and "USB Composite Device" are never picked |

**Done when:** a minute of both hands flat on the keys never goes over what the record gives at the same volume (an offline render); pulling the cable during a chord leaves
silence; with the switch off, or no synth, her wall is the same to the pixel; Synge finds the same microphones with and without the synth.

### 7.3 Songs that wait (M, after the room)

**What she does.** In the room she presses ↑: a row of songs with pictures. She chooses one. One key is lit, on the screen and on the synth. She presses it, it
sounds, and the next one lights. The notes fall slowly towards the piano, and **stand still** until she plays. At the end the kiosk plays the whole song back as she played it, and
stops. No points, and nothing is kept.

- **Wrong key:** it sounds, as on any piano. Nothing else happens. The right key stays lit.
- **Stuck for 4 s:** the lit key breathes, at most once a second.
- **Which octave?** The synth does not say when she presses OCT. So the right note counts in **any** octave, and the first one tells us where she is. The lights do not move (§3), so the lit key is always the right one.
- **Three steps per song:** *Lys* (the lit key), *Halvveis* (every other note is lit), *Selv* (the notes on the screen only). She chooses. The kiosk never moves her on.
- **The arpeggiator is on:** the notes come by themselves and in the wrong order. When notes arrive faster than fingers can play them, a picture shows her the ARP button.

**What note 25 must supply for each song:** title, notes with lengths, a key that puts the whole tune inside 53–79 (F3–G5), and the source for the tune being free. In the repo only our own
notation of free melodies (note 10: Fader Jakob, Bæ bæ lille lam, Mikkel rev, Kjerringa med staven, Ode to Joy). Prøysen, Egner and pop never go into the repo.

| File | Change |
|---|---|
| `veggen/songs/*.json` and `CREDITS.md` | One file a song |
| `veggen/songSteps.ts` and test (new) | `step(state, note)`: right in any octave; the next note; which keys light in each of the three steps |
| `veggen/synthLights.ts` and test (new) | From "these keys should shine" to the few messages needed; at most ten changes a second |
| `platebunken-studio.py.j2` | §7.4 |
| `veggen/synthen.ts` | The songs' row, the falling notes |

Tests: every song lies inside 53–79 and has a source; a wrong key changes nothing; the right note an octave up counts; repeated notes need two presses; the last note ends it.

### 7.4 The lights on the synth (S-M, only with V16)

- **The page says** `{"keys": [0, 7]}`: which of the 27 shall shine now. `{"keys": null}`: all out. No answer is expected, and no synth is no error.
- **The helper writes** note on (`91 kk 7F`) or note off (`81 kk 00`), `kk` 0–26, on the effects channel (2 from the factory). Only changes are sent.
- **The way out** is on the pad-lights branch: `open_to_write`, one that never waits, with its tests. Use the same.
- **A list of what may be sent**, asked last, by the one line that writes: `91` or `81`, a key 0–26, 0 or 127. Nothing else. **A test refuses everything that starts with `F0`**, since that is
  the door the firmware comes in by (§3), and refuses any device but `4c4a:c755`.
- **All out** when the room closes, the page goes, or the helper stops.
- **Never** more than three flashes a second (note 09).
- UNVERIFIED: whether the lights come back over USB as notes. If so, drop notes 0–26 on that channel.

### 7.5 In what order

| Step | Size | Needs the synth |
|---|---|---|
| 0. The three guards, both kiosks | S | No |
| 1. Checklist (§8) | half an hour | **Yes** |
| 2. The room | M | To finish |
| 3. Songs, lit on the screen | M | No |
| 4. Lights in the keys | S-M | Yes, V16 |
| 5. The keys that fit the record; for him as well | M | No, but nicer with lights |
| 6. Its own sound over USB, through a limiter | M | Yes |
| 7. The sound workshop | M | No |

**The workshop, in short.** Two waves on the screen. "Bølge 2 rister bølge 1." Arrow up: it shakes harder, and the smooth tone turns bright, then rough. Arrow right: it shakes faster, and
the tone becomes a bell. She hears and sees the same thing. All of it in the page. The synth can be changed the same way (§3), but that means SysEx, and a separate yes from the parent.

### 7.6 What is built (2026-12-24, before the synth has arrived)

- **Step 0, the guards:** the WirePlumber rule on both kiosks with `platebunken-synth-check` (new: row 3 of §8 is now that
  command), the two microphone patterns, one press counted once. How to install: `ansible/README.md`, "The synth".
- **Step 2, the room,** way A of §5. It differs from §7.2 in this: eight sounds, not six; the key is **E** (the one letter of
  "Synthen" that was free), and the door is in the top bar; a note played on the wall makes the door jump and does not
  open the room (question 4 in §9 is still open); every keyboard opens it, not only this one; and there is no "Lyden kommer fra".
- **Where the songs come in** (§7.3, step 3): `veggen/synthen.ts`, `down()`, is the one place every note passes, from the
  synth, the letters or the mouse. `synthenLogic.ts` has `drawnKey` (the right note in any octave) and `keyBox`, and
  `synthenArt.ts` `keyX` and `GROUND`: where a falling note lands. ↑ and ↓ do nothing in the room yet, and are kept for the row of songs.
- **Way D later** (the synth's own sounds) starts with taking the rule in step 0 away again, and needs a limiter in PipeWire first.

## 8. The day it comes: ten things, about half an hour

On kiosk-2, when she is not there, volume low, the guards (§4) in place. Stop at the first surprise. The commands are for a terminal on the kiosk.
On kiosk-1 the helper holds the keys, so `aseqdump` hears nothing there: use the MIDI monitor in /admin instead.

| # | Do | Look for | Min |
|---|---|---|---|
| 1 | Photograph the back and the box | Model, an FCC number (2ARCP-FM1), CE. Is there an M-VAVE logo on the front? | 1 |
| 2 | Switch on. GLO, then turn SELECT to the last page | "Version 016": the lights can work. No version: V15 or older. **Do not update yet** | 2 |
| 3 | Play a record. Plug the synth in (with a *data* cable) | Does the record stay in the speaker? If it moves or goes silent, pull the synth out: trap 1. `wpctl status` shows it | 3 |
| 4 | `cat /proc/asound/cards`, `cat /proc/asound/card*/usbid`, `amidi -l` | The name; `4c4a:c755`; how many MIDI ports | 2 |
| 5 | `aseqdump -p <port>`. Play every key, softly and hard | 53–79? Always the same strength? One message a press, or several? Which channel? | 4 |
| 6 | Still watching: turn each knob, press OCT, start and stop ARP | Does anything but notes come? Does ARP with latch stop when you ask it to? | 3 |
| 7 | MASTER full, a loud sound, a phone with a sound meter at ear distance. Then a stereo plug in the headphone socket | The number. Is the speaker completely silent with the plug? | 5 |
| 8 | Record ten seconds: `arecord -D plughw:<card> -f cd -d 10 /tmp/t.wav` | Is the synth in it? With the plug in? With MASTER at zero? | 3 |
| 9 | **Only with 016:** `amidi -p hw:<card>,0,0 -S "91 00 7F"`, then `"81 00 00"` | The key furthest left lights and goes out, without a sound? | 2 |
| 10 | Hold a key and pull the cable. Plug in. Switch off at its own switch with the cable in. Then film one key press close up, with the sound on | Does it leave and come back in `amidi -l`? How long from finger to sound? | 5 |

Write the answers into this note as §2b, "measured", as note 12 did for the pad. Then decide: update to V16 (once, not back), and A or D in §5.

## 9. The parent decides, and buys

**Buy:** a USB cable, A to C, that carries **data**, 1–2 m (none is listed in the box; charge-only cables are the usual trap), and a short 3.5 mm **stereo** plug for the headphone socket.
A cut-off cable end will do if it has three rings. **Not:** a sound card, a MIDI adapter, headphones.

1. **The sound at the kiosk:** the kiosk's (under the limit, recommended) or the synth's own speaker?
2. **V16,** if it comes with something older? It gives the lights and more notes at once. There is no good way back.
3. **Where does it live?** One synth and two children. It works in both rooms with nothing to set, but somebody has to carry it.
4. **May a played note open the room** on her wall, as it does for him, or only the button? And should the room sleep from 19 to 7, as her games can?
5. **Music Assistant's Smart Fades,** if it is off: is there room on the server for it? Otherwise the page finds the key itself.

## 10. Not found, or not checked

- What SK15 means; the CE declaration; any published loudness for speaker or headphones; an age mark.
- Which firmware today's units ship with; whether the plain V15 or V16 lets MASTER change the sound over USB; Local Off there.
- The FCC's own pages (a mirror was read; manual and photographs are held back until February 2027). AliExpress, eBay and Reverb refused a script; the seller's title is from Lazada.
  A search engine spoke of a 61-key version on eBay. That page would not open, and the maker has no such thing.
- The manual on the maker's site is from August and describes V15, although V16's notes say it is updated. An [unofficial V16 guide](https://aikellogg.com/fm1-v16-guide/) exists.
- The maker's forum, which needs a browser. Accuracy of key finding for pop. Any study of children and keys this small.
- The WirePlumber rule, the names Chromium gives the synth, and every delay in §5: estimated or read, never run.

## Sources

Linked where used. The ones that carry the most:

- The maker: https://www.m-vave.com/product?id=fm-1, https://manualf.oss-cn-hongkong.aliyuncs.com/manual/MIDI-KEYBOARD/FM-1-manual.pdf, https://yms-file-store.oss-cn-hongkong.aliyuncs.com/software/releaseNote/firmware/FM-1.txt (Chinese first, English after), https://github.com/m-vave/fm1_open (read at commit b108106)
- Outsiders: https://github.com/AL-255/FM-1-RE, https://fm1-dev.github.io/wiki/, https://github.com/cicloid/awesome-fm-1
- The kiosk: https://gitlab.freedesktop.org/pipewire/wireplumber (0.5.8, trixie's), https://github.com/torvalds/linux/tree/v6.12/sound/usb
- The key of a song: https://www.music-assistant.io/audio-analysis/smart-fades/, https://archives.ismir.net/ismir2004/paper/000142.pdf
