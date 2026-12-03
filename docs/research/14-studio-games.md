# Studio games (optional, per profile)

Researched 2026-12-03. Every game here sits behind the per-profile switch from plan §2d: **off by
default**, and offered only when its hardware is plugged in. With the switch off, the studio stays
free play. Read this alongside `04-pedagogy.md` §3–4, which argues against rewards, questions and
visual beat aids. The games below are designed to fit inside those findings rather than to
override them.

## Five design rules from the sources

1. **Feedback is about the music, never about the child.** Positive *informational* feedback raises
   free-choice interest (d = +0.33). Expected, contingent rewards lower it (d = −0.28 to −0.40),
   and more so for children ([Deci, Koestner & Ryan 1999](https://doi.org/10.1037/0033-2909.125.6.627),
   via 04 §4.1). Success therefore looks like the music getting bigger: a layer joins, the lights
   bloom. No stars, points or streaks for him. Scores appear only on the older child's profile, as
   her own option.
2. **A miss costs nothing.** The game carries on, plays the target again, or simply accepts what he
   played. Toca Band sounds right "no matter how you play" because the notes that clash were
   removed ([Toca Boca](https://tocaboca.com/for-parents/toca-band)). Loopimal keeps everything in
   one key and loops whatever is placed, with no instructions
   ([Common Sense](https://www.commonsensemedia.org/app-reviews/loopimal-by-yatatoy)). Our
   pentatonic bank 3 already does the same.
3. **Sound leads; lights show where to hit, not when.** Children synchronise far worse to visual
   flashes or bouncing balls than to tones (04 §3.4, Mu et al. 2018). Lights can say *which pad*;
   the *timing* cue must be audible.
4. **Teach time, loudness and tempo before pitch.** Loud/soft, fast/slow, same/different and timbre
   are safe at four. About a third of four- and five-year-olds judge pitch direction at chance
   (04 §3.3). Kodály-style singing starts on the falling minor third (so–mi) and builds a
   pentatonic set before adding half steps
   ([Kodály method](https://en.wikipedia.org/wiki/Kod%C3%A1ly_method);
   [Music and the Child, ch. 8](https://milnepublishing.geneseo.edu/music-and-the-child/chapter/chapter-8/)).
5. **Keep it short, near his own tempo, and better with a person.** Children aged 2–7 tap
   spontaneously every 400–500 ms, about 120–150 bpm
   ([Bobin-Bègue et al. 2014](https://doi.org/10.3389/fpsyg.2014.01346)). Preschoolers drumming
   with a live partner synchronise more accurately than with a machine
   ([Kirschner & Tomasello 2009](https://doi.org/10.1016/j.jecp.2008.07.005)). Sequence memory is
   short: a mean maximal span of about 2.9 items at 4½ and 3.6 at 5¼
   ([Dev. Psych. 2014, Table 1](https://pmc.ncbi.nlm.nih.gov/articles/PMC4222582/); task type not
   verified). Simon-style games therefore start at 2 items. Dalcroze "quick reaction" games use a
   heard cue to stop, go or change, with long intervals at first
   ([Dalcroze USA](https://dalcrozeusa.org/teaching-technique/quick-reaction/)).

## Can the JP-1's LEDs drive a game?

**Probably yes, but unconfirmed.** Plan §1's line "saved to its flash" is too pessimistic.

- **The sibling JP-MINI** paints pad colours in **RAM** with its own SysEx command (0x51, GRB
  0–127, single pad addressable). The colours are lost on power cycle. Serato drives this live from
  stem state ("one fixed sysex packet per pad per state")
  ([findings](https://github.com/nlpeeee/JAMJUM-JP-MINI-Serato-stem-control/blob/main/docs/jp-mini-findings.md),
  [README](https://github.com/nlpeeee/JAMJUM-JP-MINI-Serato-stem-control)).
  - The command has **no bank field**, so it paints whichever bank is showing.
  - Note feedback does not light pads.
- **On the JP-1**, the colour block (`45 3A 03 …`) is a separate command from save-to-flash
  (`21 03 00 00 40 7F`). It needs an open edit session (`45 00 00 00 40 7F`)
  ([kirajav.dev](https://kirajav.dev/en/projects/jamjum-jp1/)).
  - The write-up says nothing on whether colours show before a save, on per-pad writes, or on
    speed.
- **Flash wear:** none if we **never send the save command**. Put a guard in the helper that drops
  any `21 03` frame.
- **Measure on arrival**, added to 12 §"What we still must measure":
  1. Open a session, write colours, don't save. Do the pads change?
  2. Power-cycle. If the colours survived, the colour write itself hits flash: stop, and use the
     on-screen pads only.
  3. Time 8–20 updates/s. A 16-step playhead at 120 bpm needs 8/s.
  4. Do pads still send notes while a session is open?
  5. Does a bank switch wipe the paint?
- **Fallback:** every game also lights the matching pad on the studio screen, which already lights
  on each hit. LEDs make a game better but are never required.

The PSS-A50 has no lights, so keyboard games light keys on screen. Physically lit keys need a
Casio LK-S450-class keyboard (`10-light-keyboard.md`).

## Games, ranked

Effort assumes the current stack: Tone.js transport, studio screen, visualiser, looper and chop,
HA via the server, Piper TTS. HA room lights change only about 1–2 times a second
(`09-disco-light.md`), so they mark big moments, not beats. Every game obeys rule 2 and is behind
the §2d switch.

| # | Game | Hardware | Effort |
|---|---|---|---|
| 1 | Ekko (echo drumming) | JP-1 (or keyboard) | M |
| 2 | Kjempe og mus (loud/soft) | JP-1 or PSS-A50 velocity | S |
| 3 | Lysjakt (catch the light) | JP-1 + LEDs, screen fallback | S–M |
| 4 | Plata venter (the record waits for you) | any instrument + record | S |
| 5 | Lysrutenett (light-grid beat) | JP-1 + live LEDs | M |
| 6 | Huskespill (Simon, 2→4 notes) | JP-1 LEDs / screen | S |
| 7 | Gjøk (so–mi singing echo) | USB mic | M |
| 8 | Søskenduett (sibling call and answer) | JP-1 + PSS-A50 | M |
| 9 | Premiere (his track on the radio) | looper / recording, HA, TTS | S |
| 10 | Følg lysene (older child) | PSS-A50 on screen; lit keyboard later | M–L |

1. **Ekko.** The machine plays a 2–4 hit pattern on one drum near 120–150 bpm, on the record's
   beat when one plays. The pad lights, and he answers.
   - Success: if he roughly matches the pattern, the pattern joins the loop as a new layer and the
     visualiser blooms. Otherwise his answer is echoed back and the call comes again.
   - Why: echo and call-and-response come first in early-childhood singing and rhythm
     ([Music and the Child, ch. 8](https://milnepublishing.geneseo.edu/music-and-the-child/chapter/chapter-8/)),
     and the machine responds to what he does (04 §4.5 on contingency).
   - Depends on: the looper; LEDs only as a bonus.
2. **Kjempe og mus.** A giant or a mouse appears; it's a picture, so no reading. Hard hits make big
   booming sounds, a big visualiser and the room light swelling; soft hits make tiny ones.
   - Success: the picture reacts to how hard he plays; there is no target. In the optional mode,
     the picture switches every few phrases, and matching it adds a layer.
   - Why: dynamics are safe at four (04 §3.3).
   - Depends on: the measured velocity range, and an HA light entity set in /admin.
3. **Lysjakt.** A pad lights in its bank's colour, a new one each beat. Hitting it plays its
   pentatonic note, so the chase turns into a tune.
   - Success: the hit pad flares and the note sounds. A missed light just moves on.
   - Why: it is Simon or Bop It without "game over", and the timing cue is audible (rule 3).
   - Depends on: JP-1 live LEDs, with the screen as fallback.
4. **Plata venter.** In the optional mode, the record plays only while he plays and freezes,
   ducked, when he stops. A Dalcroze stop/go turned round, so that he is the conductor. The record
   coming back is the reward, and it is the music itself.
   - Depends on: the existing duck/pause modes, plus a gap timer of about 1.5 s.
5. **Lysrutenett.** The 16 pads become the 16 sequencer steps, as on a Launchpad. Lit pads play,
   and a white playhead runs across. Free building, with no target.
   - Depends on: LEDs at ≥ 8 updates/s and bank-1-only painting.
6. **Huskespill.** The machine lights and plays 2 pads; he repeats them. Then 3, never more than 4
   (span ≈ 3 at 4½). The sequence grows only on success and drops back quietly otherwise.
   - On the older child's profile, longer sequences and an optional score.
7. **Gjøk.** The voice sings so–mi ("gjøk-gjøk"), and he sings back.
   - Success: the cuckoo on screen answers his **loudness and duration**, never a high/low graph.
   - Depends on: mic input in the page. Pitch scoring only on the older child's profile (11).
8. **Søskenduett.** Pad lights and on-screen keys hand turns between the siblings: one plays,
   the other answers. It brings in the live partner that helps synchronisation (Kirschner &
   Tomasello). Shown only when both instruments and both children's profiles have it on.
9. **Premiere.** When a loop he made has been left playing, the TTS voice announces "Nå spiller
   vi…", his track plays as a record, and the room lights do one slow party sweep.
   - It comes unexpectedly, not as a reward he earned, and unexpected rewards do no harm (04 §4.1).
     It never fires twice in a row.
10. **Følg lysene.** For the older child; already specified in `10-light-keyboard.md`. Wait mode
    and score are options. Melodics shows the risk: 1–3 star thresholds at 50/75/90% are criticised
    as harsh ([Melodics](https://www.melodics.com/support-articles/support-scoring),
    [review](https://drummingreview.com/?p=6597)). Use lenient timing and never a "failed" screen.

## Recommendation: build first

1. **Ekko.** It is the most pedagogically grounded game, needs no LEDs, and reuses the looper. It
   is also the template for 6–8.
2. **Kjempe og mus.** Small effort, teaches the safest concept, and the first HA tie-in.
3. **Lysjakt.** Build it as soon as the LED tests pass; it works on screen meanwhile. It also
   proves the live-LED path that 5 and 6 depend on.

Not recommended: anything showing pitch height to him, on-screen metronomes as timing aids,
badges, streaks, or sessions longer than a few minutes.
