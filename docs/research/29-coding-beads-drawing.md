# Learning to program with beads, drawing, lights and songs

Researched 2026-12-25 from trials and studies of coding for children (full texts where marked), the curriculum at Udir,
the source code and packages of the tools themselves, the bodies that own the flash limits, a bead maker, and our own
code. It builds on 04 (rewards), 09 (light limits), 25 (songs) and 26 (the synth). Maths games are in 28; sudoku,
crosswords, the globe and typing in 30.

**The player:** a strong reader, ahead of her age in logic, but with a child's hands and patience. She likes fused beads,
drawing and crafts. She plays alone, with a finger on the screen (it may take a pen too), a trackpad or keys.

Markers: **[abstract]** or "abstract" = only the abstract was read, for some at Crossref or OpenAlex. **[code]** = read in
our source. **UNVERIFIED** = not found at the source. **Judgement** = our own reasoning. Nothing here was built or tried
with a child. The bead, magpie and crystal
programs and Fader Jakob were run in a small script; the lights, the verse, the drum and "Min sang" were only read through.

**Short of time:** §1, §2 and §4 take about ten minutes. §3 has each concept in full, with programs. §5 to §9 are the
evidence, for looking things up.

## 1. The short version

1. **Prototype Perlekoden first.** A few lines of code lay a bead pattern on a drawn board. Then she beads it by hand. It
   joins what she loves with what code is good at, needs no new hardware, and carries no risk. §4.
2. **One idea shapes all six concepts: the finger makes the piece, the code repeats it.** She draws a small motif, a
   stroke or a tune. The program lays it out twenty times. That is why a program is worth writing, and it spares her arm.
   §2.
3. **Words, not icons, from the first day**, and she can go far: repeat inside repeat, conditions, named blocks,
   variables. American courses put these at 3rd to 5th grade. §5.
4. **Start from a program that works, and let her change it.** Then something broken to mend. Then an empty board. §5.2.
5. **Expect her to learn to code, not to become cleverer at everything.** The best trials find the first and not the
   second. §5.1.
6. **The lights are a good second world, not the first.** They must change slowly to be safe, so each try takes long, and
   in daylight they show little. The limits belong on the server. §8.
7. **Write a small editor of our own, a list of lines. Not Blockly.** §4.4.

| # | Concept | What it is | Ends in | New work |
|---|---|---|---|---|
| 1 | **Perlekoden** | Code that lays beads, row by row | A real bead board | M (the editor is most of it) |
| 2 | **Skjæra** | A magpie on a grid: puzzles, mending, shortest way | Puzzles she makes herself | M |
| 3 | **Lysprogrammet** | Her own lamps play her program | Her room | M, mostly server |
| 4 | **Krystallmaskinen** | Her stroke, turned and repeated | A picture to colour, sew or hang | S–M |
| 5 | **Tulleversmaskinen** | Silly verse from her own words | A small paper book | S |
| 6 | **Sangkoden** | Songs as code, with a named refrain | A song to play on the synth | M |

*S, M and L are sizes with the editor already made. Ranked by what she likes, how fast she sees a result, how much there
is to grow into, and risk. The ranking is Judgement; the evidence does not rank them.*

## 2. The same for all six: one editor, three ways in

```
  Perlekoden: Sjakkbrett                                 [ K  Kjør ]  [ S  Steg ]
  ┌────────────────────────────────┐   ┌─────────────────────────────┐
  │ gjenta (7) ganger       2 av 7 │   │ ● ○ ● ○ ● ○ ● ○ ● ○ ● ○ ● ○ │
  │ ┃  gjenta (7) ganger    3 av 7 │   │ ○ ● ○ ● ○ ● ○ ● ○ ● ○ ● ○ ● │
  │ ┃  ┃  legg (1) (blå)    ◄──    │   │ ● ○ ● ○ ●                   │
  │ ┃  ┃  legg (1) (hvit)          │   │                             │
  │ ┃  ny rad                      │   │                             │
  └────────────────────────────────┘   └─────────────────────────────┘
   [legg] [ny rad] [speil raden] [gjenta] [ny kloss]        [Z Angre]  [Behold]
```

A program is **a list of lines, read from the top**. It is never blocks floating on a desk. The line that runs is lit, and
a repeat says "3 av 7". That count matters: children in grades 2 to 4 ran Scratch loops one time too many, probably
because "repeat" sounds like "once more" ([Kunz et al. 2025,
abstract](https://icer2025.acm.org/details/icer-2025-papers/24/Unplugged-Scratch-and-Python-Tracing-Primary-Students-Preconceptions-of-Programmi)).

| | Finger or pen | Trackpad | Keys |
|---|---|---|---|
| Choose a line | Tap it | Click it | ↑ ↓ |
| Choose a number or colour in it | Tap it, tap one in the strip | The same | ← → to it, then type the number, or Enter to open the strip |
| Add a line under the lit one | Tap a word on the shelf | Click it | Enter opens the shelf; arrows, Enter |
| Into or out of a repeat | Drag the line sideways, or tap ⇤ ⇥ | The same | Tab, Shift+Tab |
| Move a line | Drag by its handle, or tap ▲ ▼ | The same | Shift+↑ ↓ |
| Remove, undo | Tap ✕, tap Angre | The same | Delete, Z |
| Run, one step | Tap | Click | K, S |

- **Space stays the music's**, Esc goes one step back [code]. That is why Kjør is K.
- **Nothing needs a drag.** Children were faster with point-and-click than with drag-and-drop, with a mouse ([Inkpen et
  al. 1996, abstract](https://www.cs.ubc.ca/tr/1996/tr-96-20)), and NN/g advises allowing both on a touch screen
  ([NN/g](https://www.nngroup.com/articles/children-ux-physical-development/)).
- **The finger comes first at about this age.** In the same article, "7-year-olds using a touchscreen PC abandoned the
  trackpad and mouse immediately".
- **Size.** NN/g asks for 2 × 2 cm for young children. On a 15-inch 16:9 screen, 1707 px wide, that is about 103 px (our
  sum; measure the real panel). So shelf words and Kjør are 2 cm. Program lines can be about 1.4 cm: a miss costs one more
  tap (Judgement).
- **Beads and fingers.** A 14 × 14 board drawn 780 px wide has beads of 11 mm. A 29 × 29 board has beads of 5 mm, the real
  size. Two seven-year-olds could not hit a 5 mm button in NN/g's test, and had to fetch a pen. So a finger can place
  beads on the small board. The large one is for code, keys or a pen. Children made fewer drag errors with a cheap pen
  than with a finger: 9.3% against 12.6% ([MacKenzie et al. 2019](https://www.yorku.ca/mack/interact2019.html)).
- **The arm.** After an hour of puzzles on a large touch display, shoulder muscles showed measurable fatigue only when it
  stood upright ([Al-Megren et al. 2015, abstract](https://eprints.whiterose.ac.uk/id/eprint/87614/); the abstract gives
  no ages, and no study of children at a laptop was found). So the finger does short things (a motif of 5 × 5, one stroke,
  one tap) and the code the long ones.
- **No stars, no points, no "wrong".** A making room has nothing to score, and rewards can take the joy out of what a
  child already likes (note 04 §4). A bad program simply shows what it does.
- **Nothing is kept or sent by itself.** «Behold» puts it on her shelf on the home server. «Heng opp» hangs it on her own
  wall.
- **It sleeps from 19 to 7** with the rest of the games room [code].

## 3. The six concepts

Colour words must bend with the number: *1 hvit, 6 hvite, 3 rosa, 2 blå*. The editor writes them right; she never has to.

### 3.1 Perlekoden

**What she sees and does.** A board on the right, a program on the left. She taps **Kjør** (K) and the beads drop into
place one by one with a small click, a row at a time. She changes a number or a colour and runs it again. She can also
draw a small motif with a finger, give it a name, and use it as a word: `hjerte`. When she likes the pattern she presses
**Perle den**: the screen shows one row at a time, large ("Rad 3: 5 hvite, 4 grønne, 5 hvite"), and ↓ or a tap gives the
next, while her hands work on the real board beside the laptop.

**First five minutes.**
1. One striped row and its three-line program are already there. She presses Kjør and watches.
2. The number 7 glows. She makes it 3, and only part of the row comes. She has changed a program.
3. She taps `rosa` and picks another colour.
4. She adds `ny rad` and puts a `gjenta 14 ganger` round it all. The board fills.
5. The next card is "Noe er galt": a chessboard that came out as stripes, because two lines have changed places.

**How it grows.** Rows → repeat → repeat inside repeat (chessboard) → `speil raden` → named motifs (`ny kloss`) → numbers
that change (`sett`, `endre`) → "can you make this with five lines?" → the 29 × 29 board.

**Three programs**

```
Stripete armbånd          Sjakkbrett                      Juletre
gjenta 7 ganger           gjenta 7 ganger                 sett hvite til 6
   legg 1 rosa               gjenta 7 ganger              sett grønne til 1
   legg 1 hvit                  legg 1 blå                gjenta 7 ganger
                                legg 1 hvit                  legg [hvite] hvite
                             ny rad                          legg [grønne] grønne
                             gjenta 7 ganger                 speil raden
                                legg 1 hvit                  ny rad
                                legg 1 blå                   endre hvite med −1
                             ny rad                          endre grønne med 1
                                                          gjenta 2 ganger
                                                             legg 6 hvite
                                                             legg 1 brun
                                                             speil raden
                                                             ny rad
```

The first can be threaded as a real bracelet: Hama says its Midi beads can be "ironed or sewn"
([Hama](https://hama.dk/en/pages/meet-our-different-beads)). The third uses 56 green, 66 white and 4 brown beads on a 14 ×
14 board.

- **New:** the editor (M), a runner (S), the board (S; note 28's Perlebrettet can use the same drawing), Perle den (S),
  the shelf (S).
- **Reused:** the room, its keys and its scaling (`ui.ts`), storage per profile (`profile_setting`), the sounds [code].
- **Curriculum:** KM13236 and KM13239 after 2nd grade, coordinates after 3rd, loops and variables after 4th. §6.
- **Evidence:** good for lists of steps and loops in blocks; **thin for beads**: tools exist, trials do not. §5.3.
- **It could go wrong if** she builds something lovely that cannot be beaded, because a colour is missing at home. So the
  colours are the ones in her own box, ticked once with a parent, and the count of each colour is always on the screen.

### 3.2 Skjæra

**What she sees and does.** A magpie on a grid of 6 × 5 squares, with beads lying about. She writes the walk and presses
K. The magpie does exactly what it says, also when that is into the fence, where it stops, shakes its head and waits. She
can tap **Steg** (S) and walk through line by line. Three kinds of card: *Finn veien*, *Finn feilen* (somebody's program
does almost the right thing) and *Kan det bli kortere?* She can also make a puzzle by placing beads and fences with a
finger.

**First five minutes.** 1. Four beads in a row, and an empty program with `gå 1` and `plukk` on the shelf. 2. She writes
them for one bead and runs. 3. She adds the rest, eight lines. 4. The card says: "Den samme veien med tre linjer?" and
`gjenta` appears. 5. A finished program that misses the last bead: she finds the number that is wrong.

**How it grows.** Steps → repeat → turns → `hvis … ellers` → `gjenta til vegg` → named walks (`trapp`) → counting beads in
a variable → a program that works on *three* boards at once, which is where conditions are truly needed.

**Three programs**

```
Tre linjer                Trapp                           Rydd og legg
gjenta 4 ganger           gjenta 3 ganger                 gjenta til vegg
   gå 1                      gå 1                            gå 1
   plukk                     snu til venstre                 hvis det ligger en perle her
                             gå 1                               plukk
                             snu til høyre                   ellers
                             plukk                              legg en blå perle
```

- **New:** the world and its drawing (S), 24 to 30 cards made and checked by a script (M), puzzle maker (S). **Reused:**
  the editor.
- **Curriculum:** "lage og følge regler og trinnvise instruksjoner i lek og spill knyttet til koordinatsystemet" (3rd);
  "vilkår og løkker" (4th).
- **Evidence:** the best of the six. Robots on a grid and Code.org's tasks have been tried in randomised studies with
  first-graders, though led by adults. §5.1.
- **It could go wrong if** "shortest" becomes the only right answer. Even sixth-graders often solve it without finding the
  short way ([Rapid Router study 2026](https://www.mdpi.com/2073-431X/15/10/645)). So a longer way that works is done, and
  the short way is a new, voluntary card. There is always a way to skip a card.

### 3.3 Lysprogrammet

**What she sees and does.** A row of drawn lamps, and lines such as `lys blått i 6 sekunder`. **Prøv her** plays it on the
drawn lamps, one step a second. **Kjør i rommet** sends the whole program to the server, which plays it on her own lights
and then puts them back as they were. Every line has its own time, so there is no way to write a step without a pause.

**First five minutes.** 1. A finished sunset of three lines. She presses Prøv her. 2. She presses Kjør i rommet and looks
up. 3. She swaps a colour. 4. She adds a line. 5. She puts a `gjenta 3 ganger` round it, and gives it a name.

**How it grows.** Sequence → repeat → a named mood → `hvis musikken spiller` → one lamp each (`lampe 1`, `lampe 2`), so a
wave can walk through the room.

**Three programs**

```
Solnedgang                    Bølger                         Musikkrommet
lys gult i 10 sekunder        gjenta 4 ganger                ny kloss: bølge
lys oransje i 10 sekunder        lys blått i 6 sekunder         lys blått i 6 sekunder
lys rosa i 10 sekunder           lys grønt i 6 sekunder         lys grønt i 6 sekunder
lys som før                   lys som før                    hvis musikken spiller
                                                                gjenta 4 ganger
                                                                   bølge
                                                             ellers
                                                                lys hvitt i 20 sekunder
                                                             lys som før
```

- **New:** a mode on the server beside Fest that checks and plays a program (M), the drawn lamps (S). **Reused:** Fest's
  clock, its colours and limits, "put it back as it was", the parent's two switches (`roomLight.ts`) [code].
- **Curriculum:** KM13239; "vilkår og løkker" (4th).
- **Evidence:** none found for lights at this age. It rests on "a result she can see at once", and slow steps weaken
  exactly that.
- **It could go wrong if** it is dark and the lamps do something she did not expect. So the big button **Stopp** and Esc
  end it at once, it ends by itself after five minutes, and "off" is not a word she can write. All limits: §8.

### 3.4 Krystallmaskinen

**What she sees and does.** She draws **one stroke** from the middle of the page with a finger or a pen. The program turns
the paper and draws it again, and a snow crystal grows. With keys only, she writes the stroke instead (`gå`, `snu`).
**Turns are told on a clock face**: a whole turn is 12 hours, so `snu 3 timer` is a quarter turn. She already enjoys
reading clocks, and 12 divides by 2, 3, 4 and 6. Degrees can come later as a second name for the same thing.

**First five minutes.** 1. The page asks for a stroke. 2. She draws a squiggle and presses K: six of them, a crystal. 3.
She changes 6 to 12 and the turn to 1 hour. 4. She changes only one of the two, and it does not close. Interesting! 5. She
keeps one, and draws a new stroke.

**How it grows.** Turn and repeat → square and triangle → rosette (repeat inside repeat) → a named `gren` → a length that
grows for each round (spiral) → chance.

**Three programs**

```
Min krystall              Rosett                          Snøkrystall
gjenta 6 ganger           gjenta 12 ganger                ny kloss: gren
   tegn streken min          gjenta 4 ganger                 gå 4
   snu 2 timer                  gå 5                         snu 2 timer til høyre
                                snu 3 timer                  gå 2
                             snu 1 time                      rygg 2
                                                             snu 4 timer til venstre
                                                             gå 2
                                                             rygg 2
                                                             snu 2 timer til høyre
                                                             gå 2
                                                             rygg 6
                                                          gjenta 6 ganger
                                                             gren
                                                             snu 2 timer til høyre
```

- **New:** the drawing sheet and the pen (S–M). **Reused:** the editor, the shelf. **By hand:** a parent prints the lines;
  she colours it, pricks and sews it on card, or hangs it in the window.
- **Curriculum:** almost word for word a goal after 6th grade: "bruke variabler, løkker, vilkår og funksjoner i
  programmering til å utforske geometriske figurer og mønstre"
  ([Udir](https://www.udir.no/lk20/mat01-06/kompetansemaal-og-vurdering/kv1025?lang=nob)). So: far ahead, and only for
  joy.
- **Evidence:** the oldest there is (Logo), and mixed. Help with angles "might not emerge until they have had more than a
  year". §5.1.
- **It could go wrong if** the turtle's own left and right confuse her when it points downwards. So the arrow is big, and
  Steg shows each turn on the clock.

### 3.5 Tulleversmaskinen

**What she sees and does.** She fills small lists with her own words and writes a sentence with holes. K prints a new
silly line each time. This is the one concept where she types, and she types only *her* words: the code words come from
the shelf.

**First five minutes.** 1. Three lists with three words each, and "7 elger steker vafler på taket." 2. She presses K ten
times. 3. She adds a word of her own to a list. 4. She changes the sentence. 5. She keeps the best line.

**How it grows.** Question and answer → lists and chance → `hvis` → named refrain → verse by syllables, 5–7–5: she sorts
her words in lists by how many syllables they have, and the program keeps the rhythm.

**Three programs**

```
Hvem?                           Tullesetninger                          Vers med refreng
spør «Hva heter du?»            gjenta 5 ganger                         ny kloss: refreng
kall svaret navn                   sett tall til tilfeldig 2 til 9         skriv Hei og hå, så går det så!
skriv I dag spiste [navn]          skriv [tall] [dyr] [gjør] [sted].    gjenta 3 ganger
      en hel støvel.                                                       sett hvem til tilfeldig fra dyr
                                dyr:  elger, hamstere, måker               sett hvor til tilfeldig fra sted
                                gjør: danser, snorker, steker vafler       skriv [hvem] danser [hvor].
                                sted: i badekaret, på taket,               hvis hvor er «på taket»
                                      under senga                             skriv Pass dere for kanten!
                                                                           refreng
```

The third program uses the lists of the second. Plural animals and numbers from 2 to 9 keep the Norwegian right without the program knowing *en, ei, et*. A sentence
always starts with a capital letter.

- **New:** lists and text output (S). **Reused:** the editor. **By hand:** she writes the best ones in a small folded book
  and draws the pictures.
- **Curriculum:** "leke med rim og rytme og lytte ut språklyder og stavelser i ord" and "skrive tekster for hånd og med
  tastatur" (Norwegian, 2nd); variables (4th).
- **Evidence:** thin. Children of 11 to 14 found Hedy easy to learn, but remembering commands and exact syntax stayed hard
  ([Gilsing & Hermans 2021](https://www.hedy.org/research/Gradual_Programming_in_Hedy_A_First_User_Study_2021.pdf)). Hence
  the shelf.
- **It could go wrong if** the words run dry after ten minutes. So there is a list of the day to borrow from.

### 3.6 Sangkoden

**What she sees and does.** Lines of notes, played by one of the synth's eight sounds, while the key that sounds lights up
on a drawn keyboard. She can also **play** a line on the synth or the letter keys, and it becomes a line of code. Then she
repeats it, names it and puts the pieces in order.

**First five minutes.** 1. Fader Jakob is there, but nothing is repeated: it sounds short and odd. 2. She puts `gjenta 2
ganger` round the first line. 3. Then round the rest, and now it is the song. 4. She changes the sound to Katt. 5. She
plays a line of her own.

**How it grows.** Lines → repeat → named verse and refrain → a second voice that starts 8 beats later, and Fader Jakob is
a round → drums under it.

**Three programs**

```
Fader Jakob                     Tromme                    Min sang
gjenta 2 ganger                 gjenta 4 ganger           ny kloss: vers
   spill C D E C                   gjenta 3 ganger           spill C E G E
gjenta 2 ganger                       dunk                ny kloss: refreng
   spill E F, lang G               klapp                     spill raskt G G A G
gjenta 2 ganger                                              spill E C
   spill raskt G A G F                                    gjenta 2 ganger
   spill E C                                                 vers
gjenta 2 ganger                                              refreng
   spill C, lav G, lang C                                 refreng
```

- **New:** a player that keeps time and lines made from playing (M). **Reused:** the sounds and the keyboard
  (`synthenSounds.ts`, `synthenLogic.ts`), the songs in note 25 §6 (the Fader Jakob above gives exactly its 32 notes)
  [code].
- **Curriculum:** "lage mønstre og sette sammen mønstrene til enkle improvisasjoner og komposisjoner, også med digitale
  verktøy" (music, 2nd).
- **Evidence:** early. TunePad's makers saw children of 7 to 14 engaged in a first test, "a prelude to more formal
  studies" ([Gorson et al. 2017](https://tidal.northwestern.edu/media/files/pubs/gorson-idc-2017.pdf)).
- **It could go wrong if** the record plays at the same time and it becomes noise. Offer to pause the record when the room
  opens.

## 4. Recommendation

### 4.1 Prototype Perlekoden

It is the only concept where a finished program becomes a thing she can hold, made with something she already loves. A run
takes seconds, a mistake is a funny pattern, and the editor it needs carries all the other five.

### 4.2 The smallest version that would tell us something

- **One 14 × 14 board.** The real one is sold: 196 pins, 7.5 × 7.5 cm
  ([retailer](https://www.kids-world.com/en-dk/hama-midi-pegboard-small-square-p-111210.html)).
- **Four lines:** `legg`, `ny rad`, `speil raden`, `gjenta` (also inside another). Numbers 1 to 14. Eight colours that are
  in her box.
- **Three cards:** *Stripete* (change it), *Noe er galt* (mend it), *Tom plate* (her own).
- **Kjør, Steg, Angre, Behold, Perle den.** Finger, trackpad and keys. Behold belongs even here: losing her work would
  hurt most of all.
- Behind a switch in /admin, off until a parent turns it on.

### 4.3 What to watch for

Nothing is logged. Sit nearby and say little.

| Watch | It says |
|---|---|
| Does she change something within a minute, unasked? | The start is low enough |
| Does she use `gjenta` on a pattern of her own, or lay bead after bead? | Whether code gives her anything a drawing board does not |
| What does she do when it goes wrong: laugh, look, or leave? | Whether mending is play |
| Finger, trackpad or keys? Does she rest her arm? | Which way in to polish |
| Does she fetch the beads? | The point of it all |
| **Does she come back another day without being asked?** | The answer |

**If** she comes twice and only lays single beads: she likes the board, not the code. Try **Skjæra** next, with the same
editor. **If** she comes back and says it is too small: 29 × 29 and `ny kloss`. The lights are next after that: the most
fun to show, once the editor is proven.

### 4.4 Our own editor, not Blockly

| | Blockly 13.5.1 | Our own list of lines |
|---|---|---|
| Licence | Apache-2.0 ([npm](https://registry.npmjs.org/blockly/latest)) | ours, MIT |
| Size, minified | 650 KB core + 72 KB blocks, 182 + 15 KB gzipped (measured); her whole page is 604 KB today [code] | small |
| Offline | Yes, all files can be bundled | Yes |
| Keys | Built in since version 13: T for the toolbox, M to move, arrows, Enter ([docs](https://docs.blockly.com/guides/configure/keyboard-nav/)) | One rule: lines up and down |
| Norwegian | Yes, but 358 of 686 messages are marked "untranslated" (counted) | Every word chosen for her |
| Shape | Blocks on a free two-dimensional desk | One list, like a recipe |

Blockly is very good, and its keys, once an add-on, are now built in. But it is made for many blocks on a free desk with a
mouse. We need about ten words in one list, sized for a finger, in Norwegian that bends. **Change our mind if** she wants
two programs side by side, sums inside sums, or more than about fifteen words. Then she has outgrown us, and the next step
is real **Scratch** with a parent, not a bigger Perlekoden. To make that step easy, our words are Scratch's own Norwegian
ones: *gjenta 10 ganger, hvis, ellers, sett … til, endre … med, Lag en kloss*
([scratch-l10n](https://registry.npmjs.org/scratch-l10n/latest), read in the package).

### 4.5 Leave out, and why

- **Printing from her page.** The kiosk's browser policy turns it off [code], and Perle den does the job. Later, from the
  parent's side: §7.
- **Stars, levels to unlock, a timer.** Note 04 §4. **A helper that talks or pops up.** One line of text she can ignore is
  enough.
- **Typing code words.** Exact syntax was the hard part even at 11 to 14 (§3.5).
- **Sharing.** «Heng opp» on her own wall is showing. Sending is a later question for a parent.
- **ScratchJr, KIBO, Bee-Bot, Lightbot.** For younger children, or hardware, or closed. §5.4.

## 5. What works, and how sure we are

### 5.1 What children learn

| Study | Who and what | Found | For us |
|---|---|---|---|
| [Yang et al. 2023](https://sites.bc.edu/devtech/wp-content/uploads/sites/181/2023/11/YangYangBers2023.pdf) | Randomised, 1057 children, kindergarten to 2nd grade, ScratchJr with teachers. By the people who made the course | Coding: large gain (*d* = 1.22). "Computational thinking" in general: **no difference** | They learn what they practise |
| [Yang et al. 2025](https://sites.bc.edu/devtech/wp-content/uploads/sites/181/2024/10/blockimpact_paper_2024.pdf) | Randomised, 21 classes in 2nd grade | Coding: medium gain. Thinking in general: no difference | The same |
| [Relkin et al. 2021](https://sites.bc.edu/devtech/wp-content/uploads/sites/181/2023/10/1-s2.0-S0360131521000993-main.pdf) | 667 with the KIBO robot, 181 without | A small gain in puzzles off the screen, clear in 1st grade, only "anecdotal evidence" in 2nd | Not settled |
| [Arfé et al. 2019](https://www.frontiersin.org/articles/10.3389/fpsyg.2019.02713/full) | Randomised by class, 76 first-graders, one month of Code.org | Better planning and holding back than ordinary lessons | Small, short, promising |
| [Di Lieto et al. 2020](https://www.frontiersin.org/articles/10.3389/fpsyg.2019.03084/full) | Randomised, 187 children of 5–6, Bee-Bot, 20 sessions | Better working memory and holding back | Grid walking is worth doing |
| [Scherer et al. 2019](https://gwern.net/doc/psychology/2019-scherer.pdf) | 105 studies, all ages | Overall *g* = 0.49; close to programming 0.75, further away 0.47 | More hopeful than the trials above |
| [Clements & Meredith 1992](https://el.media.mit.edu/logo-foundation/resources/papers/pdf/research_logo.pdf) | Review of Logo, the turtle | "no 'guaranteed results'". Best when a teacher helps the child to think about it | Ask her how she did it |

**What is hard at this age.** After six weeks with ScratchJr all 57 children in kindergarten to 2nd grade had the basics.
Blocks that act on *other blocks* (repeat, speed, messages) were harder, and easier for 2nd-graders ([Strawhacker & Bers
2019](https://sites.bc.edu/devtech/wp-content/uploads/sites/181/2019/09/Strawhacker_et_al-2019-Educational_Technology_Research_and_Development-2.pdf)).
Even 34 sixth-graders had trouble seeing the repeating part, using loops efficiently, and keeping the inner and the outer
repeat apart ([2026](https://www.mdpi.com/2073-431X/15/10/645)). So the lit line, "3 av 7" and Steg are not decoration.
They are the teaching.

**When others teach it.** Code.org's Course D, for readers at 3rd-grade level, has nested loops and conditions
([D](https://curriculum.code.org/csf-20/coursed/)). Course E, 4th grade, adds functions
([E](https://curriculum.code.org/csf-20/coursee/)). Course F, 5th grade, adds variables
([F](https://curriculum.code.org/csf-20/coursef/)). Hedy brings lists and chance on level 3, conditions on 5, repeat on 8,
repeat inside repeat on 10 and functions on 12 ([its own cheat
sheets](https://raw.githubusercontent.com/hedyorg/hedy/main/content/cheatsheets/en.yaml)). A strong reader can meet all of
it. The order is worth keeping.

### 5.2 Puzzle first or make first?

| Study | Found |
|---|---|
| [Harms et al. 2015](https://kharms.infosci.cornell.edu/downloads/harmsk-vlhcc-2015.pdf), 27 children of 10–15 | Puzzles beat step-by-step tutorials: 26% better on new tasks, in 23% less time |
| [Salac et al. 2020](https://jeansalac.github.io/docs/SIGCSE2020_TIPP&SEE.pdf), 16 classes, ages 9–10 | Pupils who learned to *read* a program before changing it did far better: 91.9% against 55.2% could say what a loop does when written out |
| [Neutens et al. 2021, abstract](https://doi.org/10.1111/jcal.12570), ages 10–12 | Making from nothing against mending a faulty program: the makers scored better on how they experienced it |
| [Lee & Ko 2015](https://faculty.washington.edu/ajko/papers/Lee2015EvaluatingGidget.pdf), 60 adult beginners | A course and a debugging game both taught. Free making alone showed no measurable gain |
| [Brennan 2013, abstract](https://scratched.gse.harvard.edu/sites/default/files/user_photos/26/brennan_2013_02_dissertation.pdf), 30 children with Scratch at home | Structure and freedom "need not be in opposition" |

**So: puzzles teach, making keeps her there.** Every new word comes on a card with a working program to change and one to
mend. Everything else is free. None of these studies is of a child of 6 to 8 alone at home; **no such study was found.**
What makes a tool last is what Resnick and Silverman call a low floor and *wide walls*: easy to start, and many different
things to make ([2005](https://web.media.mit.edu/~mres/papers/IDC-2005.pdf)). Six worlds with one editor is our version of
that.

### 5.3 Beads, cloth and code

- **BeadLoom** (University of North Carolina at Charlotte) is the nearest relative: a bead loom on a grid with
  coordinates, "linear and triangular iteration", and puzzles solved in the ideal number of moves. Its makers report
  better knowledge of layers and iteration, with no numbers
  ([poster](https://cws.charlotte.edu/stage-reu/wp-content/uploads/sites/969/2023/12/ShaunPickfordMiniposter.pdf)).
- **TurtleStitch** sends turtle drawings to an embroidery machine. In a six-week class, high-school students made things
  that mattered to them ([Everson et al. 2026,
  preprint](https://faculty.washington.edu/ajko/papers/Everson2026Embroidery.pdf)). No comparison group.
- **Weaving** drew middle-school pupils into real mathematics, in four described cases ([2023,
  abstract](https://doi.org/10.1007/s11423-023-10316-y)).
- **In Norway**, four interviews about programming in *kunst og håndverk* found promise, and teachers who hold on to touch
  and material ([Hoebeke et al. 2021](https://journals.oslomet.no/index.php/techneA/article/download/4325/4072/18889)).
  That is a reason to end in real beads.
- **No trial of craft and code at 5 to 8 was found.** What beads teach by themselves is what the curriculum asks for: a
  unit that repeats, rows and columns, symmetry.

### 5.4 The tools, and whether they could live in our page

| Tool | Made for | Licence (at the source) | In our page, offline? |
|---|---|---|---|
| **Blockly** | A part to build with | Apache-2.0 | Yes. §4.4 |
| **Blockly Games** (maze, turtle, music) | Beginners | [Apache-2.0](https://github.com/blockly-games/blockly-games), has Norwegian | Yes, beside ours: it can be [downloaded whole](https://github.com/blockly-games/blockly-games/wiki/Offline). Last change 2024. **The quickest way to try before building anything** (Judgement) |
| **Scratch** | Older than ScratchJr's 5–7 | [AGPL-3.0](https://github.com/scratchfoundation/scratch-editor) | Not inside ours: 249 MB as a package, and a licence that binds. A tool of its own, later |
| **ScratchJr** | 5–7, no words | [BSD-3, archived](https://github.com/scratchfoundation/scratchjr) | A tablet app. Below her reading |
| **Hedy** | Text, step by step | [EUPL-1.2](https://github.com/hedyorg/hedy) | A Python server of its own, with an offline edition. Some Norwegian. Worth a look after Tulleversmaskinen |
| **MakeCode** | Older, with gadgets such as micro:bit | [MIT](https://github.com/microsoft/pxt) | A whole application. Good the day she wants to build a gadget |
| **TurtleStitch** | Older, embroidery | [AGPL-3.0](https://github.com/backface/turtlestitch) | An idea to borrow, not code |
| **Code.org** (now CodeAI) | Kindergarten to 5th grade, in this course | Lessons [CC BY-NC-SA 4.0](https://code.org/en-US/terms-of-service) | No. The order of the course is what we take |
| **Lightbot** | 4–8, and older | Closed ([site](https://lightbot.com/)) | No |
| **CS Unplugged** | Paper, string, chalk | [Content CC BY-SA 4.0](https://github.com/unplugged-fellowship/cs-unplugged) | Yes, on paper: she reads a pattern aloud, and somebody else beads it |

## 6. What the curriculum says

Quoted from Udir's bokmål pages. The word *programmere* first appears after **5th** grade in maths. Before that it is
rules, steps and patterns.

| After | Goal | Concepts |
|---|---|---|
| **2nd, maths** ([KV1021](https://www.udir.no/lk20/mat01-06/kompetansemaal-og-vurdering/kv1021?lang=nob)) | "lage og følge regler og trinnvise instruksjoner i lek og spill" (KM13239) | all |
| | "kjenne igjen og beskrive repeterende enheter i mønstre og lage egne mønstre" (KM13236) | 1, 4, 6 |
| **3rd** ([KV1022](https://www.udir.no/lk20/mat01-06/kompetansemaal-og-vurdering/kv1022?lang=nob)) | "eksperimentere med, navngi og plassere punkter i koordinatsystemet" | 1, 2 |
| | "lage og følge regler og trinnvise instruksjoner i lek og spill knyttet til koordinatsystemet" | 2 |
| **4th** ([KV1023](https://www.udir.no/lk20/mat01-06/kompetansemaal-og-vurdering/kv1023?lang=nob)) | "lage algoritmer og uttrykke dem ved bruk av variabler, vilkår og løkker" | all, later |
| **5th** ([KV1024](https://www.udir.no/lk20/mat01-06/kompetansemaal-og-vurdering/kv1024?lang=nob)) | "lage og programmere algoritmer med bruk av variabler, vilkår og løkker" | |
| **6th** ([KV1025](https://www.udir.no/lk20/mat01-06/kompetansemaal-og-vurdering/kv1025?lang=nob)) | "utforske og beskrive symmetri i mønstre" | 1, 4 |
| **2nd, art and crafts** ([KV1042](https://www.udir.no/lk20/khv01-03/kompetansemaal-og-vurdering/kv1042?lang=nob)) | "eksperimentere med form, farge, rytme og kontrast"; "vise fram og presentere objekter gjennom utstilling eller samling" | 1, 4 |
| **2nd, music** ([KV1063](https://www.udir.no/lk20/mus01-03/kompetansemaal-og-vurdering/kv1063?lang=nob)) | quoted in §3.6 | 6 |
| **2nd, Norwegian** ([KV1107](https://www.udir.no/lk20/nor01-08/kompetansemaal-og-vurdering/kv1107?lang=nob)) | quoted in §3.5 | 5 |

*Algoritmisk tenkning* is a core element for all years: "å bryte ned et problem i delproblemer som kan løses systematisk"
([Udir](https://www.udir.no/lk20/mat01-06/om-faget/kjerneelementer?lang=nob)).

## 7. Real beads, and a sheet to bead from

| | Fact | Source |
|---|---|---|
| Hama Midi bead | 5 mm across | [Hama](https://hama.dk/en/pages/meet-our-different-beads) |
| Colours | 86 Midi colours, 2 that glow in the dark, 9 mixes; 79 Mini; 31 Maxi. The colour code is the same for all sizes | [Hama](https://hama.dk/en/pages/meet-our-different-beads), [colour card](https://hama.dk/en/pages/colour-chart) |
| Mini (2.5 mm) | For age 10 and up, says the maker. So: Midi | [Hama](https://hama.dk/en/pages/meet-our-different-beads) |
| Large square board | 841 pins (29 × 29), 14.5 × 14.5 cm. Boards click together | [retailer](https://www.kids-world.com/en-dk/hama-midi-pegboard-large-square-p-111209.html) |
| The same, see-through | 841 pins, 14.5 cm: a printed pattern can lie **under** it | [retailer](https://www.kids-world.com/en-dk/hama-midi-pegboard-large-square-transparent-p-111220.html); the use is Judgement |
| Small square board | 196 pins (14 × 14), 7.5 × 7.5 cm | [retailer](https://www.kids-world.com/en-dk/hama-midi-pegboard-small-square-p-111210.html) |

29 is odd, so a large board has a middle bead, and `speil raden` must share it. 14 is even and has none. That is why the
first version is on 14.

**A printed sheet needs:** true size (29 beads × 5 mm = 145 mm, so it fits on A4 at 100%, and a 5 cm line to check with a
ruler), a letter or sign in each bead as well as the colour, a thicker line every fifth bead, row numbers, and a list of
how many of each colour with the maker's number. A parent prints it from /admin or a phone: printing is off on the kiosk
[code]. Ironing is a grown-up's job.

## 8. Lights: what must be impossible

**What the owners of the rules say.** Nothing may flash more than three times in a second unless it is small or faint, and
red has its own test ([WCAG 2.2,
2.3.1](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html)). Seizures are commonly set off
by 3 to 30 flashes a second, sensitivity below 3 is not common, and most who develop photosensitive epilepsy are between 7
and 19 ([Epilepsy Society](https://epilepsysociety.org.uk/understanding-epilepsy/photosensitive-epilepsy)). A light may
also *change colour* at such a rate, not only go on and off ([Epilepsy
Action](https://www.epilepsy.org.uk/info/seizure-triggers/photosensitive-epilepsy)). WCAG is written for screens. A room
light fills the whole view, so we stay far below it (note 09).

| Rule, held by the **server** | Value | Why |
|---|---|---|
| Shortest step | 4 s, with a 3 s fade | The same as Fest [code]. One change in 4 s is far from three in one |
| Brightness | One level for the whole program: hers when it starts, 50% at most, 5% at least | No jumps between dark and bright |
| Off, blink, "as fast as possible", the lamps' own effects | Do not exist as words, and are refused if sent | The strips' own effects can strobe (note 09) |
| Red | Never saturated (R ÷ (R+G+B) at 0.8 or more) | WCAG's red test. The red on her light sheet today is 0.66 |
| Length | 5 minutes at most, then back as it was | Judgement |
| Stop | One big button, Esc, any press on the light sheet, or a parent's switch | At once |
| Evening | Not from 19 to 7 | The games sleep then [code] |

- **Do not play it from the page.** `POST /api/light` takes any colour and has no limit on how often [code]. A page that
  sent the steps itself could flash the room through a bug. Each press also sends an event to Home Assistant. So: the page
  sends the program once, the server checks it and plays it, as it does with Fest.
- **Evening.** Helsedirektoratet advises no screen in the last hour before bed for ages 6 to 12
  ([råd](https://www.helsebiblioteket.no/innhold/nasjonale-faglige-rad/nasjonale-faglige-rad-for-skjermbruk-blant-barn-unge-og-foresatte)).
  In children of 3 and 4, even 5 to 40 lux in the hour before bed cut melatonin by 77.5% on average ([Hartstein et al.
  2022](https://www.colorado.edu/lab/sleepdev/sites/default/files/attached-files/journal_of_pineal_research_-_2022_-_hartstein_-_high_sensitivity_of_melatonin_suppression_response_to_evening_light_in.pdf)).
- **If a child in the house has ever had a seizure,** ask a doctor before any light program. How the real lamps fade
  between colours is UNVERIFIED: try it with a parent first.

## 9. Not found, or not checked

- **Any study** of a child of 6 to 8 coding alone at home; of beads and code at 5 to 8; of lights as a coding result; of
  children's arms at an upright laptop.
- **Pen:** whether the panel takes one in the kiosk's browser, and whether there is one. Finger sizes assume a 15-inch
  16:9 screen. Measure it.
- **Hama's own pages** for the boards refused our reader (too many requests), so pins and centimetres are a retailer's. 29
  × 29 and 14 × 14 are the square roots of the pin counts. The numbered colour list was not found. **Perler, Nabbi and
  IKEA Pyssla:** sizes and colours not confirmed at the makers. Do not mix brands on one board before trying.
- **Clements and Sarama's later Logo work, the 2020 Code.org trial by Arfé and others, and a 2024 meta-analysis on coding
  and thinking** were seen only as search results, and are not used.
- **Blockly by touch** on our screen was not tried.
- **The wording** of the example programs has not been tried on a child.

## Sources

Linked where used. The ones that carry the most:

- Two trials with ScratchJr: https://sites.bc.edu/devtech/wp-content/uploads/sites/181/2023/11/YangYangBers2023.pdf and
  https://sites.bc.edu/devtech/wp-content/uploads/sites/181/2024/10/blockimpact_paper_2024.pdf
- Reading a program before changing it: https://jeansalac.github.io/docs/SIGCSE2020_TIPP&SEE.pdf
- The curriculum: https://www.udir.no/lk20/mat01-06/kompetansemaal-og-vurdering/kv1021?lang=nob
- Touch and children: https://www.nngroup.com/articles/children-ux-physical-development/
- Flash limits: https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html
- Our own code: `src/server/roomLight.ts`, `src/ui/src/veggen/spill/`, `src/ui/src/veggen/synthen*.ts`,
  `ansible/roles/kiosk/templates/chromium-policy.json.j2`
