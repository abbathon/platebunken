# The globe as a game, touch typing, and logic puzzles

Researched 2026-12-25 from Udir's own data, Statped's teacher's guide to touch typing, study abstracts and one thesis,
Store norske leksikon, the source code and licences of the data and puzzles named, and our own code. It builds on 04
(rewards), 25 (help that fades) and the plan for Verden rundt. Maths games are in note 28, coding and beads in 29.

**The player:** a strong reader, ahead of her age in logic, with a child's hands and patience. She plays alone, on a
clamshell laptop with keys, trackpad and a touch screen that stands upright.

Markers: **[abstract]** = only the abstract was read. **[measured]** = run by script on the files we bundle, or on
files downloaded for this. **[code]** = read in our source. **Judgement** = our own reasoning. Every puzzle printed here
was checked by a script in a temporary folder: exactly one answer, and for the two boards of beads also that no guessing is needed. Nothing was tried with a child.

**Short of time:** §1 to §3 are the twelve minutes. §4 to §7 are for whoever builds.

## 1. The short version

1. **Build "Finn landet" first** (already decided), **then "Perlesudoku".** §2, §3.
2. **Then "Kodeknekkeren", the cheapest of all:** finished guesses to read, one code that fits. It almost fits the question
   kind we have, and Dutch children have played 355 such puzzles, so what makes them hard is known. §6.3.
3. **Say the distance from border to border, not from middle to middle.** Middle to middle, Norway and Sweden are
   290 km apart [measured]. Border to border they are 0: "Naboland!" §4.3.
4. **Most countries are too small for a finger.** On our globe Belgium is 8 pixels wide. Zoom is part of the game. §4.2.
5. **The map has opinions.** It draws Crimea inside Russia and says that France borders Brazil. §4.4.
6. **Puzzles train the puzzle.** The evidence that they make anyone cleverer in general is weak. Build them because
   she likes them. The one school gain with good support is **spelling from memory**, so the crossword uses words she
   has practised. §6.1.
7. **Typing can wait a little.** The curriculum wants both hand and keyboard, asks for care with screens until 4th grade,
   and says nothing of ten fingers. A screen can teach where the keys are. It cannot see which finger she used. §5.

## 2. The concepts, ranked

| # | Name | What she does | Goal | Evidence | Size |
|---|---|---|---|---|---|
| 1 | **Finn landet** | Spins the globe and finds a country; each miss says how far | Maps as a source | Good, for being tested on maps | M |
| 2 | **Perlesudoku** | Fills a board so each row, column and box has every bead | Rules and patterns in games | Weak | M |
| 3 | **Kodeknekkeren** | Reads clues, works out the one hidden row of beads | Reasoning | Good on *difficulty*, none on gain | S |
| 4 | **Hvem eier hva?** | Reads real sentences, finds who owns what | Reading; reasoning | Weak | M |
| 5 | **Kryssord** | Small crosswords of words she has practised | Spelling; meaning of words | Good, for writing from memory | M |
| 6 | **Landgåta** | Reads a riddle, finds the country on the globe | Reading; the world | As 1 | S after 1 |
| 7 | **Perlebildet** | Numbers at the edge tell which beads to lay; a picture comes | Patterns | None found | S after 2 |
| 8 | **Tastaturstien** | Types words along a path, no clock | "for hånd og med tastatur" | Mixed at her age | M |

S, M, L = small, medium, large. **The same in all eight:** a miss costs nothing, no clock, nothing about how long she took.
Esc goes one step back. Every move works with finger, trackpad and keys; only letters always come from the real keyboard.

### 2.1 Finn landet
- **She sees** the globe, and at the top: «Finn Italia», with the flag. **Finger or trackpad:** drag to spin, tap to answer.
  **Keys:** ← → ↑ ↓ to the next country that way, Enter to answer, + and − to zoom.
- **A miss teaches:** the country she tapped lights up with its name. «Det er Polen. Italia er 450 km unna. Varmere!»
- **A hit:** the country glows, one fact, a stamp in the passport.
- **Levels:** 1 «Finn Norge», with twelve big or near countries. 2 «Finn Kenya», twelve more. 3 «Finn Belgia», the
  last sixteen, with zoom. 4 no name, only the flag; then «Hvilke land grenser til Norge?» (Sverige, Finland, Russland).
- **Goal:** «samtale om hvordan ulike kilder, inkludert kart, kan gi informasjon om samfunnsfaglige spørsmål»
  ([after 2nd grade](https://www.udir.no/lk20/saf01-05/kompetansemaal-og-vurdering/kv1152?lang=nob)).
- **Reused:** globe, flags, names, `hit()`, the turn to a country, and the idea in round.ts that a missed one comes back. **New:** the
  table of distances, zoom, the arrow keys' choice of next country. **M.**
- **Could go wrong:** she hunts at random on the back of the globe. After three misses the globe turns half way there.

### 2.2 Perlesudoku
- **She sees** a bead board with some beads in place. **Finger:** tap a square, tap a bead in the big row below. **Trackpad:** the
  same. **Keys:** arrows move, 1 to 6 lay a bead, Backspace takes it away, Space makes a small "maybe" bead.
- **Levels:** 1 four colours, 4×4. 2 six colours, 6×6, 14 beads given. 3 6×6 with 10 given. 4 9×9 with 32, later 26.
  All five kinds were generated and checked.
- **An example** (level 2; 1 rød, 2 blå, 3 grønn, 4 gul, 5 lilla, 6 oransje; boxes three wide and two high):

```
 6 . . | . 1 .        6 4 5 | 3 1 2
 . . 1 | . . 4        2 3 1 | 6 5 4
 ------+------        ------+------
 . 2 6 | . . .        3 2 6 | 5 4 1
 5 1 . | 2 6 .   →    5 1 4 | 2 6 3
 ------+------        ------+------
 4 . . | . . .        4 5 3 | 1 2 6
 1 . . | . 3 5        1 6 2 | 4 3 5
```

  One answer. 13 beads are the last one missing in a line or box; the other 9 have only one place to go. No guessing.
- **Goal:** «lage og følge regler og trinnvise instruksjoner i lek og spill»
  ([after 2nd grade](https://www.udir.no/lk20/mat01-06/kompetansemaal-og-vurdering/kv1021?lang=nob)).
- **Evidence:** §6.1. No trial with children was found. **Reused:** the room, levels, stars. **New:** a board she can move about on, the
  generator. **M**, and the board carries 5 and 7 as well.
- **Could go wrong:** one wrong bead early, found out twenty beads later. So a bead that breaks a rule shows it at once,
  and «Vis meg hvor» lights up a *square* that can be solved now. Help comes in steps (§6.5).

### 2.3 Kodeknekkeren
- **She sees** finished guesses, each with its answer in words, and an empty row. **Finger or trackpad:** tap beads into the row.
  **Keys:** 1 to 6 lay a bead, Backspace undoes, Enter answers.
- **An example** (three beads, no colour twice; rød, blå, grønn or gul):

| Forsøk | Svar |
|---|---|
| grønn, gul, blå | Ingen på riktig plass. To er med, men står feil. Én er ikke med. |
| gul, rød, blå | Én på riktig plass. To er med, men står feil. |
| grønn, rød, blå | Én på riktig plass. Én er med, men står feil. Én er ikke med. |

  The code is **blå, rød, gul**. No other fits, and all three clues are needed.
- **Levels:** 1 two beads, clues with only "right" and "not in it": «rød, grønn: én på riktig plass, én ikke med» and
  «gul, rød: ingen er med» give blå, grønn. 2 as above. 3 four beads of five colours, four clues. 4 four beads of six, and a colour
  may come twice.
- **Goal:** the core element *Resonnering og argumentasjon*: pupils should «følge, vurdere og forstå matematiske
  tankerekker» ([Udir](https://www.udir.no/lk20/mat01-06/om-faget/kjerneelementer?lang=nob)).
- **Evidence:** §6.3. **Reused:** nearly all; levels 1 and 2 can be a `choose` with four rows of beads. **S.**
- **Could go wrong:** she ties the first mark to the first bead. Dutch children did, so the marks were moved (§6.3). Ours are words, under the row.

### 2.4 Hvem eier hva?
- **She sees** sentences and a table: names down, animals and colours across. **Finger or trackpad:** a tap on a square goes
  empty → nei → ja. **Keys:** arrows, J, N, Backspace. A sentence she has used can be crossed out.
- **An example** (level 2):
  «Ada, Bo, Cleo og Didrik har hvert sitt dyr (katt, hund, kanin, papegøye) og hver sin sykkel (rød, blå, grønn, gul).»
  1. Den som har kanin, har grønn sykkel.
  2. Ada har verken katt eller hund.
  3. Bo har rød sykkel og er redd for fugler.
  4. Papegøyen bor hos Cleo.
  5. Hunden løper alltid ved siden av en blå sykkel.

  **Answer:** Ada kanin og grønn, Bo katt og rød, Cleo papegøye og gul, Didrik hund og blå. Of 576 ways, one fits, and with
  any sentence taken away there are two or more.
- **Levels:** 1 three friends and three things: «Mira spiller ikke tromme. Gitaren tilhører verken Mira eller Noor.» (Ola has the
  guitar, Mira the flute, Noor the drum.) 2 as above. 3 order: «Hunden bor rett til venstre for det gule huset.» 4 five houses.
- **Goal:** «lese med sammenheng og forståelse på papir og digitalt»
  ([after 2nd grade](https://www.udir.no/lk20/nor01-08/kompetansemaal-og-vurdering/kv1107)), and reasoning as in 2.3.
- **Reused:** Lesedetektiven's way of marking the sentence that gives the answer. **New:** the table; sentences made from
  patterns and read by a person. **M.**
- **Could go wrong:** «verken … eller» read as "either". A wrong «ja» shows the sentence it breaks.

### 2.5 Kryssord
- **She sees** a small crossword; the clue for the word she is on stands large. **Keys:** the letters, arrows, Tab to the next word.
  **Finger or trackpad:** tap a square. Letters always come from the real keyboard.
- **An example**, all seven words and clues taken from «Stav ordet» [code]:

```
  S¹ T  Ø  V  L  E  R² .
  U  .  .  .  .  .  I  .      Vannrett
  K  .  F³ .  N⁴ .  N  .      1 Du har dem på beina når det regner
  K⁵ Y  L  L  I  N  G  .      5 Barnet til høna
  E  .  A  .  S  .  .  .      6 Du bærer skolebøkene i den
  R⁶ Y  G  G  S  E  K  K
  .  .  G  .  E  .  .  .

  Loddrett
  1 Søtt, og i kaker              3 Vi går med det i toget 17. mai
  2 Du har den på fingeren        4 Han har rød lue og liker grøt
```

  Every row of letters is one of the seven words. Even with the clues hidden, our 199 words fill the shape in only two ways.
- **Levels:** 1 five short words, some clues as drawings. 2 as above. 3 ten words, with the week's words
  from ukas.ts. 4 clues in Norwegian, answers in English, from «Words». For joy: a cover from her own wall as the clue, the
  artist as the answer.
- **Goal:** «utforske og samtale om oppbygningen av og betydningen til ord og uttrykk» (after 2nd grade, same page as 2.4).
- **Reused:** 199 riddles, the week's words, the board from 2.2. **New:** the builder, the clue panel. **M.**
- **Could go wrong:** two words fit the clue («sekk» for «ryggsekk»). The squares show the length, and «Gi meg en bokstav» is always there.

### 2.6 Landgåta
- **She reads** a riddle one line at a time and finds the country on the globe. Next line: Space, or a tap.
- **An example:** «Landet ligger på den sørlige halvkula.» → «Det har ingen naboland.» → «Kenguruen kommer herfra.» Among our
  forty countries four are left after the first line, two after the second and one, **Australia**, after the third [measured;
  the kangaroo from [SNL](https://snl.no/kenguru)].
- **Levels:** 1 the animal comes first. 2 as above. 3 four lines with directions: «Det ligger sør for Danmark …» 4 she
  writes a riddle herself for someone else.
- **Goal, evidence:** as 2.1, and reading. **Reused:** everything in 2.1 and the facts of §4.5. **S** once those exist.
- **Could go wrong:** it stops being a riddle if the last line gives it away. She may always guess early.

### 2.7 Perlebildet
- **She sees** an empty board with numbers at the edges: how many beads lie together. **Keys:** arrows, Space for bead, X for empty.
  **Finger or trackpad:** a tap for bead, another for empty. When it is right, the picture gets its colours.
- **An example**, a sailing boat, 10×10. Rows: 1, 2, 3, 4, 5, 1, 10, 8, 6, 10. Columns: 1 1 · 2 1 · 4 · 4 · 10 · 4 4 · 3 4 · 2 4 · 1 2 1 · 1 1.

```
 . . . . # . . . . .
 . . . . # # . . . .
 . . . . # # # . . .
 . . . . # # # # . .
 . . . . # # # # # .
 . . . . # . . . . .
 # # # # # # # # # #
 . # # # # # # # # .
 . . # # # # # # . .
 ~ ~ ~ ~ ~ ~ ~ ~ ~ ~     (the sea is beads too)
```

  One answer, and it can be found by looking at one row or column at a time.
- **Levels:** 5×5, 8×8, 10×10, then two colours. **Goal:** «strukturer og mønstre i lek og spill»
  ([after 4th grade](https://www.udir.no/lk20/mat01-06/kompetansemaal-og-vurdering/kv1023?lang=nob)).
- **Reused:** the board from 2.2, and the sheet to bead from in note 29. **S** after 2.2. **Evidence:** no study with children was found.
- **Could go wrong:** the rule is hard to grasp from text. The first board fills one row by itself to show it.

### 2.8 Tastaturstien
- **She sees** a word and a path. Each right letter is a step with a lamp. The keyboard is drawn on the screen. **Keys only.**
- **A wrong letter** changes nothing: the lamp waits. After a moment the right key glows on the drawing; the more she manages alone,
  the longer it waits (note 25).
- **Levels:** 1 the middle row: glad, saks, sjø, flagg. 2 with e and i: fjell, jakke, kjeks, skjell. 3 all letters: words from
  her games. 4 whole sentences, with capitals and full stop: «Reven sover under grana.»
- **Goal:** «skrive tekster for hånd og med tastatur» ([after 2nd grade](https://www.udir.no/lk20/nor01-08/kompetansemaal-og-vurdering/kv1107)).
- **Reused:** the riddles, Lysløypa's idea of late light. **New:** the keyboard, the path. **M.**
- **Could go wrong:** she does it all with two fingers and learns that well. §5.3.

## 3. Recommendation

**First: Finn landet.** A globe asks to be spun, the owner has decided it, and the evidence for being tested on maps is among
the best in this note.
- **Smallest version (S to M):** the twelve countries of level 1, name and flag at the top, tap or Enter, answer with name,
  kilometres and «varmere» or «kaldere». Eight countries to a round. No zoom, no fact, no stamp yet.
- **She likes it if** she starts a second round by herself, or taps countries nobody asked for.

**Second: Perlesudoku.** She likes sudoku and beads already, and the board it needs is used again by the crossword and the bead picture.
- **Smallest version (M):** thirty 6×6 boards made by the script and stored, at two levels, with one 4×4 to learn on. Colours *and*
  numbers on the beads. «Vis meg hvor». No generator in the page, no "maybe" beads.
- **She likes it if** she comes back the next day without a new reason.

**If there is an evening left:** Kodeknekkeren levels 1 and 2, twenty stored puzzles, as a new game in Øv og lek.

**Leave out, and why:**
- **A clock, a streak, a high score.** Note 04 §4. Seterra and the falling-letter games are built on them (§4.6, §5.4).
- **Kodeord** (a crossword of numbers). With the letters of «flagg» given, the board in 2.5 still has six answers
  when all of Norsk ordbank may be used [measured]. Later, with a checked word list.
- **9×9 at first.** A finger needs squares of about 2 cm; nine of them are taller than the screen (§6.4).
- **"Which country is this song from?"** `/api/world` knows where a record is *played*, not where it comes from [code].
- **Typing now.** Nothing is lost by waiting, and Statped's free Tastaturbo can be tried first with an adult beside her (§5.4).

## 4. The globe

### 4.1 What is known
- **Being asked beats looking again.** Pupils in 4th or 5th grade learned regions and cities on a map. Those who were tested while learning did
  better a day later, and the gain was "actually slightly larger" on new, harder questions
  ([Rohrer, Taylor & Sholar 2010](https://doi.org/10.1037/a0017678), [abstract]). So: ask first, and let the globe answer.
- **It works for other things at about ten too:** 88 children, words, "robust" effects ([Karpicke et al. 2016](https://doi.org/10.3389/fpsyg.2016.00350),
  [abstract]). **No study of six- to nine-year-olds learning countries was found.**
- **Children know what is near, and what is on screen.** In Sweden and Australia, knowledge of countries followed home, media and
  popular culture ([Reynolds & Vinterek 2016](https://doi.org/10.1080/10382046.2015.1106205), [abstract]). So start at home and with countries that have
  records she knows.
- **Swedish pupils in 2013** knew continents better than in 1968, and countries in Europe worse
  ([Hennerdal 2016](https://eric.ed.gov/?id=EJ1114080), [abstract]). Not knowing Belgium is normal.
- **School does not ask for this.** SAF01-05 applies now (SAF01-04 has expired). After 2nd and 4th grade maps are a *source*;
  «geografiske hovedtrekk i ulike deler av verden» comes [after 7th](https://www.udir.no/lk20/saf01-05/kompetansemaal-og-vurdering/kv1150?lang=nob). It is a game about the world, not homework.

### 4.2 Which countries first [measured]
Side of a square as big as the country, in pixels on our 600-pixel globe:

| Level | Countries (px) |
|---|---|
| **1. Big, or near home** | Canada 148, USA 144, Kina 143, Brasil 137, Australia 130, India 83, Sverige 31, Norge 29, Finland 27, Italia 26, Storbritannia 23, Island 15 |
| **2. A clear shape or place** | Mexico 66, Sør-Afrika 52, Egypt 47, Tyrkia 42, Frankrike 38, Kenya 36, Spania 33, Japan 30, Tyskland 28, Polen 26, New Zealand 25, Danmark 10 |
| **3. The rest of our forty** | Colombia 50, Nigeria 45, Marokko 36, Ukraina 35, Thailand 33, Vietnam 27, Filippinene 25, Sør-Korea 15, Portugal 14, Ungarn 14, Østerrike 14, Tsjekkia 13, Irland 11, Sveits 10, Nederland 9, Belgia 8 |

- A child's finger needs about **2 × 2 cm** ([NN/g](https://www.nngroup.com/articles/children-ux-physical-development/)). On a 14-inch screen that is about
  110 of our pixels (our sum; measure with a ruler). Only five countries are that big.
- **So:** a tap takes the nearest country within a centimetre. If several are that near, the globe **zooms in instead of guessing**.
  A tap that zooms is never a miss.
- **Arms get tired.** After an hour with an upright touch screen the shoulder muscles were measurably tired, with a flat one not
  ([Al-Megren et al. 2015](https://eprints.whiterose.ac.uk/87614/), [abstract], a large screen). Rounds of about two minutes, the thing to tap in the lower half,
  and everything on keys too.
- Dragging *to an exact spot* is hard for children under nine, swiping is not (NN/g, same page). So she spins with a drag and answers with a tap.

### 4.3 Kilometres and "warmer"
- **From border to border**, the nearest points. Middle to middle fails for neighbours: Norge–Sverige 290 km, Sverige–Finland 512,
  USA–Canada 1896; all three are 0 [measured].
- **Make a table of all 780 pairs at build time**, from the map we have. Check: we get Norge–Island 981 km, and
  [SNL](https://snl.no/Island) says 970.
- **The words**, and how many of the 780 pairs fall in each [measured]:

| Border to border | She reads | Pairs |
|---|---|---|
| 0 | «Naboland! Kjempevarmt!» | 32 |
| under 1000 km | «Varmt!» | 114 |
| 1000–3000 | «Lunkent.» | 149 |
| 3000–6000 | «Kjølig.» | 145 |
| over 6000 | «Iskaldt!» | 340 |

- **Then compare with her last try:** «Varmere!» or «Kaldere.» That is what she steers by; the number is the thing she learns on the way.
- **Round it:** to 100 km above 1000, to 50 below. «Det er India. Japan er 3100 km unna.» Then Kina: «600 km. Varmere!» Then Sør-Korea: «200 km.»
- **Say it is the nearest way.** Norge–USA is 3100 km because of Alaska. For the owner's "line from Norway", use Oslo to
  the capital: Stockholm 418, Reykjavík 1747, Tokyo 8407, Canberra 15 976 km [measured].
- **Help in steps** (note 25): 1st miss words and km. 2nd an arrow on the rim. 3rd the globe turns half way. 4th the continent glows. 5th the
  country does, and it comes back later in the round. Next time the help starts one step later.

### 4.4 The data, and its traps

| What | Source and licence | Size |
|---|---|---|
| Shapes | [world-atlas](https://github.com/topojson/world-atlas) 2.0.2 (ISC), from Natural Earth 4.1 ([public domain](https://www.naturalearthdata.com/about/terms-of-use/)) | 110m: 108 kB, 39 zipped. 50m: 756 kB, 236 zipped |
| Flags | flag-icons 7.8.0 (MIT) | 2.9 MB for all 278 |
| Norwegian names | The browser's `Intl.DisplayNames`, or [CLDR](https://github.com/unicode-org/cldr-json) (Unicode licence) | 9.5 kB |
| Capitals and where they are | [Natural Earth places](https://github.com/nvkelso/natural-earth-vector) (public domain): 199, English names, three for Sør-Afrika. flag-icons' country.json has English names too | 166 kB, forty needed |
| Local time | `Intl.DateTimeFormat` with a time zone, no data needed | 0 |

**Write the forty Norwegian capitals by hand.** CLDR has some as time zone cities (Wien, Kairo, Praha, Warszawa) but not all.

**Traps in the 110m map [measured]:**
- **Crimea is drawn inside Russia, the Golan Heights inside Israel, Western Sahara inside Morocco** (one point tested in each). Natural Earth draws "de facto"
  borders, who is in control, and keeps claims in a separate file ([policy](https://www.naturalearthdata.com/about/disputed-boundaries-policy/)). SNL says Morocco has
  «okkupert» Western Sahara since 1976 ([SNL](https://snl.no/Marokko)). **Never ask about these. What a tap there says is the owner's choice.**
- **N. Cyprus, Somaliland and Kosovo have no code**, so a tap finds a shape and no name or flag. They need a line each by hand.
- **French Guiana is part of France**, so the file's neighbours of France include Brazil and Suriname. Neighbour questions need a list made by hand.
- **Singapore and the Faroes are missing** at 110m; 50m has them. Use 50m only when zoomed in, and measure the frame rate first.
- Three of our pins (Vietnam, Filippinene, New Zealand) stand outside their own shape on this map. Measure to the shape, not the pin.

### 4.5 One small fact for each country
**What kind:** something she can picture, that stays true, and that is not about people being strange.

| Good | Checked example, in our own words | Source, read 2026-12-25 |
|---|---|---|
| Nature | På Island er det omkring 150 vulkaner. | [SNL](https://snl.no/Island) |
| | Nilen renner gjennom hele Egypt og ut i Middelhavet. | [SNL](https://snl.no/Egypt) |
| | Mer enn halvparten av Sverige er skog. | [SNL](https://snl.no/Sverige) |
| Animals | Nebbdyret i Australia har nebb og legger egg, men er et pattedyr. | [SNL](https://snl.no/nebbdyr) |
| | Pandaen lever i Kina og spiser nesten bare bambus. | [SNL](https://snl.no/panda) |
| | Over halvparten av alle ville tigre lever i India. | [SNL](https://snl.no/tiger) |
| Things she knows | Omtrent halvparten av all kork i verden kommer fra Portugal. | [SNL](https://snl.no/Portugal) |
| Words | Sveits har fire offisielle språk. | [SNL](https://snl.no/Sveits) |
| | Finland kalles «De tusen sjøers land». | [SNL](https://snl.no/Finland) |
| Size and shape | Bare Russland er større enn Canada. | [SNL](https://snl.no/Canada) |
| | Danmark har over 400 øyer med navn. | [SNL](https://snl.no/Danmark) |
| | Filippinene består av 7107 øyer. | [SNL](https://snl.no/Filippinene) |

- **Leave out:** how many people (it changes), who rules, war and poverty, "they eat strange things".
- **SNL:** use the fact, not the text (judgement, not legal advice). Its own data says `license_name: begrenset` for every article in the table. Write our own sentence. Every article
  can be read as data: put `.json` after the address.
- **The CIA World Factbook is gone** ([4 February 2026](https://www.cia.gov/stories/story/spotlighting-the-world-factbook-as-we-bid-a-fond-farewell/)). Old copies age.
- **Better still, facts the map can prove:** «Norge har tre naboland», «Når klokka er 13 her, er den 21 i Tokyo», «Fra Oslo til Canberra er det 16 000 km». A test can check these.
  (Tokyo is eight hours ahead in winter and seven in summer, so work it out, never write it.)
- **How to check the rest:** the source and the date read stand above each fact, as in lesetekster.ts. «Størst», «lengst» and «eneste» need a second
  source. A test says: one fact for each country, at most 90 characters, a source, read within two years. A person reads all forty.

### 4.6 What others do

| | What the child does | Borrow | Avoid |
|---|---|---|---|
| [Seterra](https://www.geoguessr.com/vgp/3003) | «Pin» or «Type» a place; a «Learn» page first | Look first, then be asked | Percent, "See how fast you can", high score. No Norwegian in the menu we saw |
| [Barefoot World Atlas](https://www.commonsensemedia.org/app-reviews/barefoot-world-atlas) (review) | Spins, taps pictures, music changes with the place | Music that belongs to the place: we *have* it | Things that "don't appear in logical places" |
| [Stack the Countries](https://apps.apple.com/us/app/stack-the-countries/id407838198) | Questions; a country won is a block to stack | Countries she has found are hers | Quiz first, play as payment |
| [GCompris](https://github.com/gcompris/GCompris-qt/tree/master/src/activities/geography) | Drags countries into place on a flat map | Arrows and Space do it all | Exact dragging |
| [Nat Geo Kids](https://kids.nationalgeographic.com/geography) | Picks a country from a list, reads | Short page for each | A list instead of a map |
| [Globle](https://beebom.com/puzzle/how-to-play-globle/) (a guide; the game itself was not read) | Types a guess; the colour says how near | The whole of "warmer" | Having to type names |

## 5. Touch typing

### 5.1 Is seven the right age?
- **Quality of the text:** 102 Norwegian first graders wrote as well by hand as on a tablet
  ([Spilling et al. 2021](https://doi.org/10.1007/s11145-021-10169-y), [abstract]). Over eight months, classes that learned by hand and by keyboard improved
  alike, but **spelling improved only with handwriting** ([2023](https://doi.org/10.1016/j.compedu.2023.104755), [abstract]; the tablets also read aloud).
- **Spelling:** 48 first graders learned words better by writing than by typing
  ([Cunningham & Stanovich 1990](https://eric.ed.gov/?id=EJ442306), [abstract]). So typing comes beside the pencil, not instead of it.
- **What a course gives:** pupils in 4th to 6th grade who took one improved more in typing, spelling and stories *on the computer* than those who did not
  ([van Weerdenburg et al. 2019](https://doi.org/10.1111/jcal.12323), 207 pupils, [abstract]).
- **The younger ones gain most in technique.** With a structured course every grade gained speed; in *technique* the large gains came in kindergarten to 2nd grade
  ([Donica et al. 2019](https://doi.org/10.15453/2168-6408.1599), 1739 pupils, not drawn by lot, [abstract]).
- **Hands:** 14 children of 5 to 7 typed 2.6 words a minute, adults 29.4. A smaller keyboard made no difference for the children. They used about twice as much of their strength
  (Blackstone et al., as told by [Ergoweb](https://ergoweb.com/exposure-differences-between-children-and-adults-when-using-small-and-standard-size-mice-and-keyboards/); the paper was not opened).
- **Ten fingers are not the only way.** Self-taught adults can be as fast. What helps is that a letter always has the *same* finger
  ([Feit et al. 2016](https://doi.org/10.1145/2858036.2858233), [abstract]).

### 5.2 What Udir says
- After 2nd grade «skrive tekster for hånd og med tastatur», after 4th «med funksjonell håndskrift og med tastatur»
  ([KV1108](https://www.udir.no/lk20/nor01-08/kompetansemaal-og-vurdering/kv1108)), after 7th «med flyt på tastatur» ([KV1109](https://www.udir.no/lk20/nor01-08/kompetansemaal-og-vurdering/kv1109)). No aim we read names touch typing.
- The framework for basic skills, level 1: «Behersker lydrett skriving for hånd og på tastatur»
  ([Udir 2017, p. 13](https://www.udir.no/globalassets/filer/laring-trivsel/arbeid-med-lareplaner/matriser-rammeverk-grunnleggende-ferdigheter2017.pdf)).
- New in NOR01-08: «For elever på 1.–4. trinn skal bruken av digitale enheter være særskilt varsom, og ikke dominere undervisningen»
  ([Udir](https://www.udir.no/lk20/nor01-08/om-faget/grunnleggende-ferdigheter)).
- At home: at most 1 to 1.5 hours of screen a day at 6 to 12, "gjerne mindre"
  ([Helsedirektoratet](https://www.helsedirektoratet.no/faglige-rad/skjermbruk-blant-barn-unge-og-foresatte/barn-og-unge/barn-6-12-ar-bor-begrense-skjermbruk)). A typing course must fit inside that.

### 5.3 How to teach it here
Mostly from Statped's guide to **Tastaturbo**, a free Norwegian course for primary school
([page](https://nettressurser.statped.no/tastaturbo/for_laerer/index.html), "Lærerveiledning bokmål", version 5):
- **Short and often:** «Heller 10 minutter hver dag i intensive perioder, enn en gang i uken». Never more than 10 to 15. For our player: five.
- **Few mistakes before speed:** «Det er bedre med lav andel feil, enn høy hastighet». Its goal is 45 characters a minute; its clock can be turned off.
- **Fingers rest on A S D F and J K L Ø**, thumbs on the space bar; F and J have a bump. One colour for each finger. On a Norwegian keyboard Ø and Æ are to the right of L, and Å is above
  them. (Its order is f j · d k · s l · a ø æ · g h · t y · b n · r u · v m · **e i** · c · w o · x · q p · z å.)
- **We would move e and i up to step six.** E is 14% of the letters in our 199 riddle words. With the middle row alone she can write five of them
  (saks, sjø, glad, flagg, gjøk). With e and i it is nineteen, with r as well thirty-four [measured].
- **No machine sees the finger.** The guide says a child can finish the whole course with two fingers, «men da mister man helt poenget». An adult must look now and then.
- **Letters come from `event.key`, places from `event.code`**, so æ, ø and å are right whatever the layout.

### 5.4 Programs

| | Order | A mistake | For us |
|---|---|---|---|
| **Tastaturbo** (above) | From F and J outwards | A sound, a red letter, waits | The best model. Its voice can be turned off. It needs the internet |
| **TypingClub**, [Jungle Junior](https://static.typingclub.com/m//edclubdocs/media/pdf/jungle-junior-handbook.pdf) (young children) | The alphabet: A, B, C, each with its finger | not said | Hands drawn over the keys. The alphabet teaches letters, which she has |
| **TypingClub**, [Typing Jungle](https://login.typingclub.com/m/edclubdocs/media/pdf/typing-jungle-handbook.pdf) | Middle row, top, bottom | Goals of 10 to 20 words a minute | The order. Not the speed |
| **Dance Mat Typing** (BBC; [a college's sheet](https://www.pcc.edu/staff/carolyn-miki/wp-content/uploads/sites/510/2020/04/Dance-Mat-Typing.pdf)) | Middle row first; four levels of three stages | not opened | Two or three new keys at a time |
| **GCompris**, [falling letters](https://github.com/gcompris/GCompris-qt/tree/master/src/activities/gletters) | No fingers | The letter lands | Falling letters are a clock. No |

**A game, not a drill:** the words mean something, the path is lit by her typing, she stops where she likes, and the last word is always one she chooses.

## 6. Puzzles

### 6.1 What they train, honestly
- **Near, yes. Far, hardly.** A review of reviews: far transfer is "small or null", and gone when placebo and publication bias are taken away
  ([Sala & Gobet 2019](https://doi.org/10.1525/collabra.203), [abstract]).
- **Chess is the best-tested example.** 4009 pupils in 100 schools, 30 hours of lessons: **no evidence of a gain** in maths, reading or science a year later. Half liked it a
  lot ([Jerrim et al. 2016](https://eric.ed.gov/?id=ED581100), [abstract]).
- **Fitting shapes trains fitting shapes.** Training spatial skill works (g = 0.47 over 217 studies) and reaches other spatial tasks
  ([Uttal et al. 2013](https://doi.org/10.1037/a0028446), [abstract]). Children who did jigsaws at 2 to 4 turned shapes in the head better at 4½
  ([Levine et al. 2012](https://doi.org/10.1037/a0025913), [abstract]); that is a link, not a cause.
- **Sudoku and nonograms:** no trial with children found. For sudoku only a teacher's article for grades 2 and 3
  ([Buckley 2008](https://eric.ed.gov/?id=EJ831676), [abstract]).
- **Crosswords:** 68 students learning English knew more words afterwards, but nobody was compared with
  ([Orawiwatnakul 2013](https://eric.ed.gov/?id=EJ1017974), [abstract]).
- **The part of a crossword that does teach:** writing a word from memory. First and second graders spelled better after that than after copying in colours, the next day and, where it was tested, five
  weeks later. They liked it at least as well ([Jones et al. 2016](https://eric.ed.gov/?id=EJ1100679), [abstract]; groups of 12 to 16). For fifth graders it helped
  *only* when they saw the right answer at once ([2023](https://doi.org/10.1080/09658211.2023.2248420), [abstract]).

### 6.2 One answer, no guessing
The same recipe for all the grid puzzles:
1. **Make a finished board.** Take pieces away in random order.
2. **After each, count the answers** with a plain search that stops at two. More than one: put the piece back.
3. **Then solve it as a child would**, with named moves only. If those moves are not enough, it is too hard or needs guessing: put it back.
4. **The moves are the level.** Sudoku: "last one missing" → "only one place for this bead" → "only one bead for this square". A board is probably easier when there are
   *many* moves to choose from: Simon Tatham suspects that this is why people find his easiest ones hard (solo.c).
5. **Make them in advance**, look at them, store them. In our test a 6×6 took 72 ms in Python.

**Learn from [Simon Tatham's Portable Puzzle Collection](https://www.chiark.greenend.org.uk/~sgtatham/puzzles/)** (MIT; licence and source read in a clone): some forty puzzles in C, all of
them playable in a browser. Many of them have named difficulty levels. Its picture puzzle can check a drawing of ours and point at the unclear spots (`patternpicture`, pattern.c).
Also MIT: [Exolve](https://github.com/viresh-ratnakar/exolve) (crosswords in a page), [sudoku.js](https://github.com/robatron/sudoku.js), [rush](https://github.com/fogleman/rush) (traffic jams). GCompris is AGPL and GPL: look, do not copy into our MIT code.

### 6.3 Kodeknekkeren: what is known
From a thesis on a Dutch school game with 355 two-flower puzzles rated by how fast and how well children solved them ([Zhao 2017](https://eprints.illc.uva.nl/id/document/9584); the chapters about the game were read):
- **The kind of clue decides how hard it is**, more than the number of clues. "Right place" confirms, "not in it" removes, **"in it, wrong place" makes her think in cases.** So that is our ladder.
- Marks beside a row made players match the first mark to the first flower, so the marks were turned to stand in a column.
- Children find short cuts: a flower that stands in the same place in every "one right" clue must be right.
- The Dutch game pays more coins the faster she is. **We do not.**

### 6.4 Finger, trackpad and keys
- **Two-step laying:** choose a square, then a bead. Both may be big, and nothing is dragged. A 6×6 board with 2 cm squares is about 660 of our 960 pixels high on a 14-inch screen; a 9×9 would be 990.
- **The bead row lies at the bottom**, near the hands on a clamshell.
- **A pen**, if there is one, hits smaller squares. Nothing may need it.
- **The chosen square is the same one** whichever way she chose it, so she can change from finger to keys in the middle.
- **Red and green beads** also carry a number or a mark (note 25 §5.3).

### 6.5 Help that does not give it away
In this order, each only when she asks: **where** to look (a square, a clue, a sentence) → **why** («Denne raden mangler bare én») → one bead. Afterwards the board counts
as solved like any other. A bead that breaks a rule shows it at once. A bead that is only *wrong* says nothing until the board is full, and then: «To perler står feil. Vil du se hvilke?»
If she asks for help while one is wrong, that is what the help points at.

### 6.6 Other logic games

| Game | Good for her? | Finger / keys | Verdict |
|---|---|---|---|
| **Telt og trær** (tents beside trees) | Yes: three short rules, a nice picture | Good / good | **Next after these.** Tatham's has two levels and one answer |
| **Tårn** (skyscrapers), **binary boards** (no three alike) | Yes, small sizes | Good / good | Later, on the same board |
| **KenKen** | Sums and logic | Good / good | Fits note 28 better |
| **Hitori** | Much searching with the eye | Good / good | No |
| **Trafikkork** (Rush Hour) | Very | Dragging in a lane is hard (4.2): tap a car, then an arrow / good | Good, but a new board. Later |
| **River crossing** | Lovely as a story | Good / good | Few puzzles exist, each works once. One or two as treats |
| **Tangram, pentomino** | Best evidence (6.1) | Exact dragging and turning: hard | Better with real pieces |
| **Nim against the machine** | A secret to find out | Good / good | Small. The machine must lose at first |
| **Chess, mate in one** | If she knows chess | Good / good | The puzzles are free ([Lichess, CC0](https://database.lichess.org/)). Wait for the wish |
| **Set-like patterns, spot the rule** | Yes | Good / good | More than one answer may be right. Note 28 has patterns |
| **Mazes** | Too easy unless big | Drag / arrows | As a rest, not as logic |

### 6.7 Words and pictures for crosswords
- **Our 199 riddles are the best source:** written for a child, and all of the words are in Norsk ordbank [measured].
- **[Norsk ordbank](https://www.nb.no/sprakbanken/en/resource-catalogue/oai-nb-no-sbr-5/)** (bokmål, 154 824 words, CC BY 4.0, 15 MB zipped): to check that a word exists, never to pick
  words from. It has no clues and does not say what a child knows.
- **Pictures:** Twemoji (CC BY 4.0) or Noto Emoji (open font licence). OpenMoji is CC BY-SA. The Norwegian emoji names in CLDR do not do as answers: the cat
  is «kattefjes» and the apple «rødt eple». Pick by hand.

## 7. Not found, or not checked
- No study of children aged 6 to 9 learning countries, of nonograms, or of sudoku as training. No study of touch typing with a *Norwegian* keyboard.
- A 2024 Italian study of logic games in 54 primary classes ([Di Martino et al.](https://doi.org/10.1007/s11125-024-09709-5)) may be the most relevant of all. Neither paper nor abstract could be opened.
- The abstracts were read through Europe PMC, OpenAlex, Semantic Scholar and ERIC, not on the publishers' pages, most of which turn scripts away.
- BBC's own Dance Mat pages and Globle's own rules were not read. Tux Typing and Typetrainer were not looked at.
- Språkrådet's own list of country names was not reached; the names are the browser's.
- The size of the screen is assumed (14 inches). The frame rate with zoom and the 50m map is not measured.
- The neighbours, the facts and every Norwegian sentence should be read by a person before a child sees them.
