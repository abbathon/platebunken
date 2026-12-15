# Synge: microphone karaoke for a 7-year-old who reads

Researched 2026-12-15. It builds on [11-karaoke.md](11-karaoke.md) (engines, Norwegian content, LRCLIB, scoring), which is not
repeated. Scoring is out of scope. Markers:
- **UNCONFIRMED**: the owner of the claim could not be reached.
- **Measured**: run by us in desktop Chrome 159 and Chromium 147 with `OfflineAudioContext`, on the code in
  `voice.ts` and `engine.ts` as of 7f567a6. Nothing has been measured on the kiosk.
- **Judgement**: our own reasoning, no source.

## 1. What karaoke products do

| Product | What it does | Source |
|---|---|---|
| Apple Music Sing | Slider for the original singer's level; lyrics highlighted beat by beat; backing vocals animate on their own; duet singers on opposite sides of the screen | [Apple newsroom](https://www.apple.com/newsroom/2022/12/apple-introduces-apple-music-sing/), [guide](https://support.apple.com/guide/iphone/sing-along-with-apple-music-iphe16e0f316/ios) |
| Disney Sing It (PS3) | Duet with one mic (pass it) or two (pick a part); volume per mic; "Encore" plays the take back, with the effect switched on and off while listening | [manual](https://archive.org/download/manualsonline-id-6779e381-cb13-4870-a804-3c65bf4fa14e/6779e381-cb13-4870-a804-3c65bf4fa14e.pdf) |
| SingStar (PS4) | Pass the Mic (two teams take sections in turn), medleys, score challenges | [PlayStation blog](https://blog.playstation.com/archive/2015/12/11/singstar-gets-new-modes-tracks-and-a-visual-makeover/) |
| UltraStar Deluxe | Two lines: current and next. A bar slides towards the text when the wait is long. A key skips to 5 s before the first line if it is more than 6 s away. Hearing your own voice is **off** by default. Mic delay setting, default 140 (ms by our reading) | [ULyrics](https://github.com/UltraStar-Deluxe/USDX/blob/master/src/base/ULyrics.pas), [UDraw](https://github.com/UltraStar-Deluxe/USDX/blob/master/src/base/UDraw.pas), [sing screen](https://github.com/UltraStar-Deluxe/USDX/blob/master/src/screens/controllers/UScreenSingController.pas), [UIni](https://github.com/UltraStar-Deluxe/USDX/blob/master/src/base/UIni.pas) |
| AllKaraoke | 1–4 singers, phones as mics; skips to 8 s before the first note; input lag set by hand in 50 ms steps | [site](https://allkaraoke.party/), [skip](https://github.com/Asvarox/allkaraoke/blob/master/src/modules/songs/utils/get-skip-intro-time.ts), [lag](https://github.com/Asvarox/allkaraoke/blob/master/src/modules/calibration/input-lag.tsx) |
| Karaoke Eternal | Does not touch the mics at all; recommends mixing them in hardware or an audio interface. Pitch shift, loudness levelling, queues | [FAQ](https://www.karaoke-eternal.com/faq/), [README](https://github.com/bhj/KaraokeEternal) |
| Smule | Slider after recording moves the voice "a few hundred ms in either direction"; asks for wired headphones | [support](https://smule.zendesk.com/hc/en-us/articles/360027766671-How-to-fix-sync-issues-on-Android) |
| Singing Machine Kids | One REC button, stops by itself after 2 minutes, one button plays it back; built-in sound effects | [manual](https://cdn.shopify.com/s/files/1/1937/9279/files/SMK010_014_IB_210812.pdf) |

Not reached: VTech's own manuals (redirect loop) and an official SingStar game manual, so their effects and volume
controls are UNCONFIRMED.

**Borrow (general mechanics):** current and next line, something that moves during a wait, skip a long intro,
one-mic and two-mic duets, level per mic, one-button record and playback, changing the effect while listening back.
**Skip for her (judgement):** scores and battles, queues, sharing, sync sliders on her screen, many settings.

**Not available to us:** the original-vocals slider. It needs a separated stem (note 11, "later").

## 2. Lyrics on the screen

**What evidence there is**
- 180 British children in Years 1–6: better readers looked at subtitles more. By the third or fourth year of reading
  instruction, most read fast enough to follow them ([Lopukhina et al. 2025](https://doi.org/10.1177/09567976251325789)). The university puts the threshold at
  about [one word per second](https://venue.royalholloway.ac.uk/about-us/news/research-finds-subtitles-unlikely-to-improve-early-reading-skills). A 7-year-old may be just below or just above it.
- The same group gave 127 children six weeks of subtitles and found [no extra gain in reading fluency](https://www.royalholloway.ac.uk/media/g4fjpy52/lopukhina_rp_2025.pdf). So don't
  justify Synge as reading training.
- Adults reading aloud look at a word on average [561 ms before they say it](https://pmc.ncbi.nlm.nih.gov/articles/PMC4585246/) (about 16 letters ahead). No figure
  found for 7-year-olds, or for singing.
- Ages 5–7 read more slowly as text gets smaller ([Hughes & Wilkins 2000](https://doi.org/10.1111/1467-9817.00126); abstract via an index).

**Size.** Reading runs at full speed from about [0.2° to 2° of x-height](https://pmc.ncbi.nlm.nih.gov/articles/PMC3428264/) (adults). At 1.5 m, 0.2° is 5.2 mm. If the
panel is 14 inches (check it), one CSS px is about 0.18 mm, so 0.2° is about 29 px of x-height, or roughly 55 px
font size. That is the adult **floor**. For a child, 80–96 px on the current line gives a margin (judgement). At 88
px, about 30 characters fit on the 1707 px screen.

**Timing with lines only**
- Plain LRC says when a line starts, and nothing else: not where it ends, and not where the words are. LRCLIB now
  has word times in a separate `lyricsfile` field, flagged by [`hasWordSync`](https://lrclib.net/docs.md). 11 predates this. They are not in
  `syncedLyrics`.
- Light the whole line. Don't sweep or bounce across words without real word times: it would point at the wrong word
  (judgement, but the rule follows from the data).
- With `lyricsfile` words or enhanced LRC (`<mm:ss.xx>`), colour word by word, as UltraStar does. Fall back per
  line, not per song, when some lines lack word times.
- A line with empty text may mark a pause (convention, not checked): use it if present. Otherwise a pause can only
  be guessed from a long gap to the next line.

**Count-in.** UltraStar shows its bar only when the wait is long, and the bar arrives as the line starts. We know
line starts, not the song's beat, so dots should count **seconds**, not pretend to be beats (judgement).

## 3. Live voice in Chromium on Linux

**Asking for the mic**
- The spec provides for turning echo cancellation, noise suppression and gain control off when the sound
  [should not be altered](https://w3c.github.io/mediacapture-main/#def-constraint-echoCancellation). Read `track.getSettings()` back, since a plain constraint is a wish.
- Chromium's echo cancellation removes [what Chrome itself plays](https://github.com/chromium/chromium/blob/main/media/base/media_switches.cc) (`kChromeWideEchoCancellation`). squeezelite plays
  outside Chrome, so **the record is never cancelled**, on or off. On, it works against the singer's own monitored
  voice. Start with it off and compare by ear on the kiosk (judgement). `mic.ts` currently has it on, for other
  games.
- `AudioCaptureAllowedUrls` [grants the mic without a prompt](https://chromeenterprise.google/policies/audio-capture-allowed-urls/). In our Ansible it is written **only when
  `kiosk_studio` is true**, and the page has sound only under `audio_stack: pipewire`; the default is `alsa`. Both
  must be set on her kiosk.

**Latency: what the source says**
- Through PulseAudio (here pipewire-pulse), Chromium's output buffer is
  [at least 512 frames and its input buffer 1024](https://github.com/chromium/chromium/blob/main/media/audio/pulse/audio_manager_pulse.cc): 10.7 and 21.3 ms at 48 kHz. The output stream asks for
  [three buffers](https://github.com/chromium/chromium/blob/main/media/audio/pulse/pulse_util.cc), 32 ms.
- So `latencyHint: "interactive"` is right, and `0` gains nothing. Only `--audio-buffer-size=256` goes lower; it
  applies to both directions and is untested here for crackle.
- PipeWire's `default.clock.quantum` applies [when no client asks](https://docs.pipewire.org/page_man_pipewire_conf_5.html). Our 128 does not remove Chromium's own buffers.
- [`baseLatency` and `outputLatency`](https://webaudio.github.io/web-audio-api/#dom-audiocontext-outputlatency) cover output only. The spec says to query `outputLatency` often. The mic side
  must be measured.
- `ScriptProcessorNode` is [deprecated](https://webaudio.github.io/web-audio-api/#ScriptProcessorNode). Use `AudioWorklet` for effects and recording.
- A mic at another rate is [resampled to the context](https://webaudio.github.io/web-audio-api/#MediaStreamAudioSourceNode): leave it at 48 kHz.
- **Measured:** every `DynamicsCompressorNode` delays by 6 ms ([spec](https://webaudio.github.io/web-audio-api/#DynamicsCompressorNode)). The voice passes two: 12 ms.
- Estimate, not measured: 65–90 ms mouth to speaker in total, and about 25 ms more through the pitch shifter (its
  average, from `voice.ts`).

**What singers tolerate**

| Study | Result |
|---|---|
| [Lester & Boley 2007](https://www.aes.org/e-lib/browse.cfm?elib=14256) (19 musicians, read in a [third-party copy](https://cdn.abicart.com/shop/ws42/76342/art85/220769785-35ade3-AES_Latency.pdf)) | Vocals on floor speakers: "good" to **10 ms**, "fair" to **26 ms**. In-ear: 1 and 6.5 ms. The authors give the vocal numbers low confidence, and suggest reverb hides delay |
| [Marentakis et al. 2012](http://www.pub.dega-akustik.de/DAGA_2012/data/articles/000239.pdf) | Adding room sound made delays up to about 13 ms acceptable to singers with in-ear monitors |
| [Stuart et al. 2002](https://doi.org/10.1121/1.1466868) (17 adults, speech) | 2–3 times more stumbles at 200 ms, not at 25 or 50 ms |
| [Siegel et al. 1980](https://doi.org/10.1044/jshr.2304.802) (speech, 250–625 ms) | Five-year-olds were disturbed more than eight-year-olds and adults |

So we will miss "fair" for trained adults, and it will sound like a slap echo. No study of children singing at
65–115 ms was found. A dry voice shows the delay most, and a little room hides it.

**Two mics and plugging in**
- One `getUserMedia` per mic with `deviceId: {exact}`, and one source node each: a source node uses only
  [the stream's first track](https://webaudio.github.io/web-audio-api/#MediaStreamAudioSourceNode).
- Two mics of the same model have the same name, so tell them apart by `deviceId` and by who sings into which, never
  by label. `pickMic` returns only one today.
- [`devicechange`](https://w3c.github.io/mediacapture-main/#event-mediadevices-devicechange) fires on plug and unplug. An unplugged mic's track [ends for good](https://w3c.github.io/mediacapture-main/#track-ended), so open it again; never wait
  for it to return.

## 4. Howl and hearing

**Our own chain adds gain. This is the main finding.** The compressor node has [automatic makeup gain](https://webaudio.github.io/web-audio-api/#DynamicsCompressorNode) that cannot
be switched off in shipping Chrome (the spec's new `makeupGain` option is not there; measured). It lifts everything
quiet, including a howl that is starting.

| Measured, for a quiet signal | Gain |
|---|---|
| Voice limiter in `voice.ts` (−14 dB, 12:1) | **+6.5 dB** |
| Studio limiter in `engine.ts` (−10 dB, 20:1) | **+5.7 dB** |
| Both in series | **+12.2 dB** (−3.8 dB for a full-scale input) |
| Effect, loudest tone: telephone | **+27.6 dB** at 1.5 kHz |
| cave / giant / robot | +13.7 / +10.7 / +7.0 dB |
| echo / alien / stadium / choir / mouse / wah | +4.8 / +4 / +3 / +2.4 / +2.3 / +2.2 dB |

Effect gains come on top of the 12.2 dB and are relative to "plain". Eleven test tones were used at −50 dBFS,
averaged over time, so the true peaks can be higher.

**What helps, in order**
1. **Distance and direction.** Shure: the easiest fix is to move the mic [closer to the mouth](https://content-files.shure.com/Pubs/recording-and-sound-reinforcement/us_pro_al1568_recordingsound.pdf), then use a
   directional mic, then fewer open mics, then more distance to the speaker. EQ and feedback reducers come last. A
   cardioid is deafest [straight behind, a supercardioid at 125°](https://www.shure.com/en-US/insights/microphone-directionality-polar-pattern-basics).
2. **Less gain**, at the source: the table above.
3. **Gate per mic.** It stops howl between phrases, not while she sings.
4. **Turning down when it howls.** Rane: a howl is [steady in pitch and growing](https://www.ranecommercial.com/legacy/note158.html); a small cut below the limit ends
   it. A long sung note is also steady, so require growth as well.
5. **Notches:** "only a couple of dB" (Rane). **Frequency shift:** slightly under 2 dB in a dry room, up to 6 dB in
   a very live one, and musicians dislike it (Rane). A [KU Leuven text](https://homes.esat.kuleuven.be/~tvanwate/courses/dsp2/1415/DSP2_coursenotes_04_adaptievefiltering.pdf) gives 10 dB at 5 Hz. The sources disagree.
   Neither is worth building before Christmas (judgement).

A high-pass at 110–150 Hz removes handling noise and boom (judgement). A limiter caps how loud a howl gets, but does
not prevent it.

**Hearing.** WHO-ITU's level for children is [75 dB for 40 hours a week](https://www.who.int/publications/i/item/9789241515276). WHO gives the children's times as
[86 dB for 3.25 hours and 92 dB for 45 minutes a week](https://www.who.int/news/item/17-01-2024-video-gamers-worldwide-may-be-risking-irreversible-hearing-loss-and-or-tinnitus). The standard is for personal players. We use it as a guide
for a speaker at the child's head. A separate limit for children at events could not be read (UNCONFIRMED).

## 5. Recording the voice and playing it back with the song

- Record **PCM from an AudioWorklet**, before the effects. Each block then has an exact context time, and she can
  change the effect while listening (Sing It toggles it). `MediaRecorder` gives only
  [a time relative to its first chunk](https://github.com/w3c/mediacapture-record/blob/main/MediaRecorder.bs), not one on the audio clock.
- **It will not be only the voice.** The record leaks into the mic, and nothing in the browser cancels it. Played
  back with the record, the leak sounds like a faint double. Close mic and gate reduce it.
- **Alignment.** Two clocks meet: the song position from Music Assistant and the page's audio clock.
  1. Note the song position for the first recorded sample, minus the mic latency.
  2. On playback, seek the record, wait until it really plays, then schedule the voice for the same song position,
     minus `outputLatency`.
  3. The rest is one constant per kiosk. UltraStar, AllKaraoke and Smule all use a hand-set offset rather than
     trusting the numbers. Set it once in /admin, by ear.
- Check for drift every 10 s or so, and correct only between phrases (judgement).
- **Size:** mono 16-bit at 48 kHz is 5.8 MB a minute.
- **Don't store:** the room before or after a song, rejected takes, the record mixed in (it is also protected
  music), lyrics in the take's metadata, or names. Voices are personal data (note 11): local, deletable by the child
  and in /admin, never in logs or git.

## What this means for Synge

In priority order. **E** = evidence or measurement above, **J** = our judgement. Numbers are starting points.

1. **Take back the makeup gain.** Put a fixed gain of 0.47 (−6.5 dB) after the voice limiter, and another −5.7 dB on
   the voice if it also passes the studio limiter. `voice.ts` is shared with Syng med, so his game gets quieter too
   unless Synge gets its own setting. (E: measured.)
2. **Level the effects.** No effect above +3 dB over plain, at any pitch. Telephone needs about −25 dB, cave −11,
   giant −8, robot −4, echo −2, alien −1. Until that is done, hide telephone and cave. (E for the gains, J for the
   +3.)
3. **Check her kiosk's setup:** `audio_stack: pipewire`, `kiosk_studio: true`, the mic in `getSettings()` with all
   three processing flags as asked. Without this there is no microphone. (E.)
4. **Placement beats code.** Mic 5–10 cm from the mouth, at least 1.5 m from the speaker, the mic's deaf side
   towards it (behind for cardioid, 125° for supercardioid). Show it as one picture. (E; distances J.)
5. **Start quiet and protect itself.** Voice starts low, with a large − / + for "Min stemme" that a parent can cap.
   On a steady, growing tone for 300 ms: cut that mic 12 dB at once, return over 3 s. (J.)
6. **Two lines.** Current 80–96 px in full colour, next 48–56 px and dimmed. About 30 characters a row; break longer
   lines at a comma or a space, never hyphenate. (E for the minimum size, J for the sizes.)
7. **Honest timing.** Whole-line highlight, switched 300 ms early. Colour words only with real word times. (E for
   the lead's order of size, J for the number.)
8. **Pauses.** If the next line is more than 5 s away, show it at once with three dots that go out at 3, 2 and 1 s.
   Offer "Hopp til sangen" when the first line is more than 10 s away, landing 5 s before it. (E: UltraStar and
   AllKaraoke do this; numbers J.)
9. **Accept the delay, and hide it.** Default to a small room sound (about 15 % wet), not a dry voice. Keep
   pitch-changing voices as fun picks. Try `--audio-buffer-size=256` only if 30 minutes run without crackle. (E for
   the mechanism, J for the values.)
10. **Two mics as two voices.** One gate, level, effect and colour each, then 3 dB less per mic when both are open.
    One mic must work as well: "Syng sammen" without assigned parts, since LRC has no singer data. Losing a mic must
    not stop the song. (E for separate streams and fewer mics, J for the 3 dB.)
11. **Record dry, offer it after the song:** "Hør" and "Slett", the effect changeable while listening. Keep nothing
    unless she taps "Ta vare på". One offset per kiosk in /admin. If alignment is not good by Christmas Eve, ship
    without playback rather than with a sliding voice. (E for dry and offset, J for the rest.)
12. **Measure at the child's head** with both mics and the record: normal singing below 80 dB(A), and a shout held
    by the limiter. At 86 dB the week's allowance is gone in 3.25 hours. (E; the 80 is J.)
