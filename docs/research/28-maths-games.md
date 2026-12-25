# More maths games for Øv og lek: what to add, and why

Researched 2026-12-25 from the curriculum at Udir, two official guidance reports, a trial report, a thesis and two papers
from Matematikksenteret (all opened), study abstracts, Norges Bank's pages about coins, and our own code. It builds on 04
(rewards, board games, decoration) and does not repeat it. Coding with beads and drawing belong to note 29; sudoku,
crosswords, the globe and typing to note 30.

**The player:** a strong reader, ahead of her age in logic. She plays alone, with keys, trackpad or a finger on the screen.
So the games start at 2nd or 3rd grade, climb to 5th or 6th, and use real sentences.

Markers: **[abstract]** = only the abstract was read. **[code]** = read in `src/ui/src/veggen/spill/` (Klokka was being
changed the same day). **Judgement** = our own reasoning. Nothing here was built or tried with a child.

**Short of time:** §1–4 are the ten minutes. §5 (evidence) and §6 (every goal, quoted) are for looking things up.

## 1. The short version

1. **Build "Mål og les av" first, then "Perlebrettet".** One is a ruler, a scale, a jug and a thermometer to read. The
   other is a bead board to count in rows. Both need new drawings, but no new kind of question. §3, §4.
2. **Why these:** they are real things that hold the answer, as the clock does, and they fill goals no game touches.
3. **The biggest gap is pictures.** Klokka is the only maths game with a drawing [code]. Number line, measuring, place
   value, groups, area, balance and shapes are all in the curriculum after 2nd and 3rd grade, and no game has them. §6.
4. **The finding to remember:** in a Dutch trial in grades 2 and 3, maths games played at home and talked about at school
   helped a little. The same games at home **with no talk showed no effect** (§5). One question from an adult ("how did you
   see that?") may be worth more than another game.
5. **No clock on her answers.** The evidence for timed practice is real, but it comes from short sessions led by a teacher. §5.
6. **The curriculum has changed.** MAT01-05 has expired. **MAT01-06** applies from 1 August 2026, and our code already
   uses it. Weight is now a goal after 2nd grade and area after 3rd. §6.

## 2. What Klokka and the syllables have in common

**All of this is inference.** No study was found on why a child likes these two tasks.

| | Klokka | Stavelser | So a new game should |
|---|---|---|---|
| **The answer is in front of her** | Look at the hands | Say the word, clap it | Be read or counted, not remembered |
| **One small rule, always the same** | Short hand, then long | One clap for each part | Have one rule she can own |
| **She can check it herself** | Look again | Clap again | Let her know before the screen says so |
| **One certain answer, soon** | One time | Keys 1 to 4 *are* the numbers | Avoid "about" |
| **From real life** | Clocks are everywhere | Words she says | Use a thing that exists outside the screen |
| **Parts of a whole** | Quarters, halves, five minutes | Parts of a word | Show groups and parts |

The nearest support is in 04 §4.1: information about how it went raises interest, while expected rewards lower it.

**Second filter:** she also likes bead patterns, drawing, crafts, crosswords and sudoku. Those share a grid, a pattern and
one certain solution. That lifts Perlebrettet, and adds Tallmuren and the riddles in Vektskåla.

## 3. The proposals, ranked

Size: **S** = questions and a small drawing. **M** = several drawings, or a small change in the engine. **L** = a new kind of
question. Every new prompt also needs a line in `fact.ts`. The `why` line that Lesedetektiven uses can explain a miss.

| | Game | Real thing | Counts parts | Fills a gap | Evidence | Size |
|---|---|---|---|---|---|---|
| 1 | **Mål og les av** | yes | yes | large | good on the mistake to teach | M |
| 2 | **Perlebrettet** | yes | yes | large | fair | M |
| 3 | **Vektskåla** | yes | no | medium | one good trial in 2nd grade | S–M |
| 4 | **Takten** | half | yes | same as 2 | fair for groups, weak for music | S |
| 5 | **Tallinja** | no | half | large | best studied, narrow effect | L |
| 6 | **Kiosken** | yes | yes | small | none found for coins | M |
| 7 | **Tallmuren** | no | no | small | none found | S |
| 8 | **Se antallet** | half | yes | medium | fair, but needs a talk | M |

**The finger.** Choices are buttons, so tapping works today. Moving things does not exist in the games [code]. Five of the
eight gain from it: slide the ruler to the pencil, lay a bead, lift a block onto the scale, set a point on the line, push coins
over the counter. That is **one** new kind of question, `place` (L), shared by all five. With keys: arrows move the thing,
Enter lets go. Big pieces that snap into place, and one move for each question. Movable things on
a screen had a moderate effect over 32 studies ([Moyer-Packenham & Westenskow 2013](https://doi.org/10.4018/jvple.2013070103)
[abstract]). No study of finger against keys was found. Every game but Tallinja starts without it.

### 3.1 Mål og les av

- **Screen and hands:** a pencil on a ruler, a kitchen scale, a measuring jug or a thermometer. She types the number, or picks with 1–4. Later: she slides the ruler herself.
- **2. trinn:** «Hvor lang er blyanten? Se hvor den begynner.» (from 3 to 11: **8 cm**) · «Hvor mange grader viser termometeret?» (**17**)
- **4. trinn:** «Vekta har et merke for hver 50 gram. Hvor mange gram mel er det i skåla?» (**350 g**) · «Du skal ha 1 liter melk i røra. Se på målet. Hvor mange desiliter mangler?» (7 dl in it: **3 dl**)
- **6. trinn:** «Hvor lang er spikeren?» (**4,7 cm**) · «En planke er 2,4 meter lang. Du sager av 85 cm. Hvor mange centimeter er igjen?» (**155**)
- **7. trinn:** «I morges var det −4 grader. Nå er det 3 grader. Hvor mange grader varmere er det blitt?» (**7**)
- **LK20:** KM13240 (length and mass, 2nd), KM13264 (volume, 4th), KM13275 and KM13276 (decimals, 6th), KM13292 (negative numbers "både praktisk og teoretisk", 7th).
- **Evidence:** children in kindergarten and 2nd grade did well when the crayon started at the end of the ruler, and were **at
  chance** when it was moved along. The hard part is seeing the ruler as spaces to count
  ([Solomon et al. 2015](https://doi.org/10.1037/a0039707) [abstract]). A ruler and a thermometer are also number lines (§5).
- **Build, M:** `type` with `unit`, and `choose` with the usual mistake always offered: 11 (the end) or 9 (the marks). New: four drawings.
- **Different:** nothing today measures anything.
- **Could go wrong:** she reads the number at the tip and never learns why it is wrong. Let `why` say it: «Fra 3 til 11 er det 8 mellomrom.»

### 3.2 Perlebrettet

- **Screen and hands:** a pegboard with a finished bead pattern. She counts and works it out, and types or picks. Later: she lays the missing beads with a finger.
- **2. trinn:** «Rød, rød, blå, rød, rød, blå … Hvor mange perler er det i delen som gjentar seg?» (**3**) · «Hvilken farge har perle nummer 20?» (**rød**)
- **3. trinn:** «Hvilket regnestykke passer til brettet?» (4 rows of 6: **4 · 6**, beside 4 + 6, 6 + 6 and 5 · 6) · «3 rader er røde og 2 rader er blå. Det er 7 perler i hver rad. Hvor mange perler er det til sammen?» (**35**)
- **5. trinn:** «Du har 20 perler. 1/4 av dem er gule, og 2/5 er blå. Resten er hvite. Hvor mange er hvite?» (**7**)
- **6. trinn:** «Brettet er 14 perler bredt og 12 perler høyt. Kanten er rød hele veien rundt, og alt inni er hvitt. Hvor mange hvite perler er det?» (**120**) · «Hvilket brett er speilbildet?»
- **LK20:** KM13236 (repeating units, 2nd); KM13245, KM13247, KM13248 and KM13253 (groups, representations, splitting, area, 3rd); KM13266 (fractions, 5th); KM13281 and KM13283 (area, symmetry, 6th).
- **Evidence:** from first grade, children count dots faster when they lie in groups, and that skill goes with arithmetic
  ([Starkey & McCandliss 2014](https://doi.org/10.1016/j.jecp.2014.03.006) [abstract]). Yet many pupils "do not see
  row-by-column structure" ([Battista et al. 1998](https://eric.ed.gov/?id=EJ582575) [abstract]). First graders drawn by lot to
  work with patterns, symmetrical ones too, did better in maths and reading
  ([Kidd et al. 2014](https://doi.org/10.1080/10409289.2013.794448) [abstract]: 120 children, low-income areas, 15 minutes with an adult three times a week).
- **Build, M:** `type` and `choose`, with `pics` for the mirror; one drawing that makes every board. Colours need their names too, since colour alone fails some eyes.
- **Different:** Regnestjerner asks «4 · 5 =» with no picture. Here she sees *why*. Making patterns and coding them is note 29.
- **Could go wrong:** she counts every bead, gets it right, and learns no multiplication. Cover part of the board («Noen perler er gjemt»), so the rows are the only way.

### 3.3 Vektskåla

- **Screen and hands:** a balance with blocks, boxes and fruit. She types the missing weight, and the beam tips or settles. Later: she lifts blocks on with a finger.
- **2. trinn:** «8 = 5 + ☐» (**3**) · **3. trinn:** «9 + 4 = ☐ + 6» (**7**)
- **4. trinn:** «En ananas veier like mye som 3 epler. Ett eple veier like mye som 4 jordbær. Hvor mange jordbær veier like mye som ananasen?» (**12**)
- **5. trinn:** «To like esker og 3 klosser veier like mye som 15 klosser. Hvor mange klosser veier én eske?» (**6**)
- **LK20:** KM13242 (the equals sign, 2nd), KM13249 and KM13250 (balance, 3rd), KM13274 (equations "tal, tekst, teikning og konkret", 5th).
- **Evidence:** 166 second graders were drawn to practise ordinary sums, or sums with the parts to the right of "=". The second
  group understood the equals sign better, still so 5–6 months later, with no loss in fluency
  ([McNeil et al. 2015](https://doi.org/10.1037/a0037687) [abstract]). The same group later called the gains from practice alone
  "modest", and added lessons ([2019](https://doi.org/10.1037/edu0000337) [abstract]).
- **Build, S–M:** `type`; `fact.ts` already puts the answer where the ☐ is. New: the beam.
- **Different:** in Regnestjerner the sum is always on the left of "=", and the equations at 5. trinn are bare x [code].
- **Could go wrong:** she writes 13 in «9 + 4 = ☐ + 6», since "=" has meant "now the answer". The beam must show 13 + 6 sinking.

### 3.4 Takten

The syllable game, moved over to maths.

- **Screen and hands:** bars of music as dots, one big (heavy beat) and the rest small. She claps or taps, then answers with 1–4 or types.
- **2. trinn:** «TUNG, lett, lett, TUNG, lett, lett. Hvor mange slag er det i hver takt?» (**3**)
- **3. trinn:** «Det er 4 slag i hver takt. Hvor mange slag er det i 5 takter?» (**20**)
- **4. trinn:** «En sang har 32 takter med 4 slag i hver. Trommene er stille i de 10 første taktene. Hvor mange slag er de med på?» (**88**) · «Du klapper på hvert tredje slag. En venn klapper på hvert fjerde. Hvilket slag er det første dere klapper på sammen?» (**12**)
- **5. trinn:** «Det er plass til 4 slag i takten. Der står en halvnote (2 slag) og en fjerdedelsnote (1 slag). Hvor mange slag mangler?» (**1**)
- **LK20:** KM13229 (counting "i leik, natur, biletkunst, **musikk** og barnelitteratur", 2nd), KM13245 and KM13246 (3rd), KM13262 (patterns in play, 4th), KM13267 (fractions, 5th).
- **Evidence:** fair for groups (3.2). **Weak for music.** Counting only well-designed studies, music training had no effect on
  school subjects ([Sala & Gobet 2020](https://doi.org/10.3758/s13421-020-01060-2) [abstract]). A later review found g = 0.36,
  most when maths and music were taught together ([Akın 2023](https://doi.org/10.1080/03055698.2023.2216826) [abstract]). Read
  it as: the maths is sound, and the rhythm is there because she likes it.
- **Build, S:** 2. trinn is the same `count` question as the syllables. New: one row of dots.
- **Different:** Rim og stavelser never goes from parts to a total.
- **Could go wrong:** music may be playing in another beat than the one on screen. So the dots stand still and make no sound. She makes the beat.

### 3.5 Tallinja

- **Screen and hands:** a line with a few numbers. She sets a mark with a finger, a click or ← →, and presses Enter. Then her mark and the right one stand together.
- **2. trinn:** «Hvilket tall peker pila på?» (**14**) · «Omtrent hvor på linja er 68?» (only 0 and 100 are shown)
- **4. trinn:** «Omtrent hvor på linja er 250?» (0–1000) · **5. trinn:** «Sett merket på 3/4.» (0–1) · **6. trinn:** «Sett merket på 0,35.» (0–1)
- **LK20:** KM13233 (2nd), KM13266 (fractions, 5th), KM13275 (decimals, 6th). The 4th grade step is ours.
- **Evidence:** the best studied of the eight, and the effect is narrow (§5).
- **Build, L:** needs `place`, with a margin for "right". The arrow question works with `type` today.
- **Different:** "tallinjen" is only in a comment today; Tallmønster 5 sorts fractions without a line [code].
- **Could go wrong:** she lands on 64 for 68 and is told it is wrong. Accept a margin (5 of 100, Judgement) and always show both marks.
- **Bonus:** the same kind gives Perlebrettet the coordinates: «Legg en perle i (3, 2).» (KM13251)

### 3.6 Kiosken

- **Screen and hands:** coins on a counter, and goods with prices. She types kroner. Later: she pays by pushing coins over with a finger.
- **3. trinn:** «Hvor mange kroner er dette?» (10, 10, 5, 1, 1: **27**) · «Du betaler med 50 kr. Bollen koster 32 kr. Hvor mye får du igjen?» (**18 kr**)
- **4. trinn:** «Hva er det minste antallet mynter du kan betale 47 kr med?» (20, 20, 5, 1, 1: **5**) · «Tre boller koster 75 kr. Hva koster to?» (**50 kr**)
- **5. trinn:** «Du har 40 kr og sparer 15 kr hver uke. Spillet koster 130 kr. Hvor mange uker må du spare?» (**6**)
- **6. trinn:** «Genseren koster 240 kr. I dag er det 25 % avslag. Hva koster den nå?» (**180 kr**)
- **LK20:** KM13243 and KM13246 (problems "frå leik og kvardag", 3rd), KM13277 (percent, 6th). Money itself is first named after 5th grade (KM13271, with a spreadsheet).
- **Evidence:** no study of coin games at this age was found. Teaching word problems works well (§5). Matematikksenteret uses change from a hundred to explain
  pairs that make ten ([Svingen 2021](https://www.matematikksenteret.no/sites/default/files/2022-11/Barns%20utvikling%20av%20regnestrategier.pdf), p. 3).
- **Build, M:** `type` with `unit`. New: coins and goods. **Draw our own coins.** Norges Bank owns the designs, and using or
  changing them needs permission [first](https://www.norges-bank.no/tema/Sedler-og-mynter/Regelverk/Bruk-seddel-myntmonster/).
  Plain discs with a number, and a hole in the [1](https://www.norges-bank.no/tema/Sedler-og-mynter/gyldige-sedler-mynter/1-kronemynten/)
  and the [5](https://www.norges-bank.no/tema/Sedler-og-mynter/gyldige-sedler-mynter/5-kronemynten/), should be enough (Judgement: not checked with them).
- **Different:** no game today has a sum about money or things. A strong reader gets real sentences here.
- **Could go wrong:** coins may be strange to her. About **3%** of payments are in cash
  ([Norges Bank 2026](https://www.norges-bank.no/aktuelt/publikasjoner/Finansiell-infrastruktur---rapport/finansiell-infrastruktur-2026/nettrapport-finansiell-infrastruktur-2026/)).
  And the 5 (26 mm) is larger than the [10](https://www.norges-bank.no/tema/Sedler-og-mynter/gyldige-sedler-mynter/10-kronemynten/) (24 mm), so size misleads.

### 3.7 Tallmuren

- **Screen and hands:** a wall of three rows. Each brick is the sum of the two under it. She types the empty one. One solution, like sudoku.
- **2. trinn:** bottom row 4, 3, 5: «Hvilket tall står på toppen?» (**15**) · **3. trinn:** middle row 37 and 43, bottom row 24, 13, ☐: «Hvilket tall mangler nederst?» (**30**)
- **4. trinn:** «Her er hver stein lik de to under, ganget med hverandre.» Bottom row 2, 3, 4: «Hvilket tall står på toppen?» (**72**)
- **5. trinn:** top 27, bottom row 5, ☐, 8, the middle row empty: «Hvilket tall mangler nederst?» (**7**)
- **LK20:** KM13244 (how plus and minus belong together, 3rd), KM13258 (the four operations, 4th), KM13274 (equations, 5th).
- **Evidence:** none found for number walls.
- **Build, S:** `type` and one drawing.
- **Different:** the sums are Regnestjerner's, but she must find out which one to do, and in what order.
- **Could go wrong:** with two steps she can slip early and not see where. The answer moment should fill in the whole wall.

### 3.8 Se antallet

- **Screen and hands:** dots on dice, ten-frames, or tens and ones, shown and then hidden. A key or a tap shows them again, as often as she likes.
- **2. trinn:** «8 + 5. Fyll opp tieren først: 8 + 2 + ☐» (**3**) · «Seks terninger viser 5 prikker hver, men 2 av prikkene er visket ut. Hvor mange prikker er igjen?» (**28**)
- **4. trinn:** «Du har 14 tiere og 3 enere. Hvilket tall er det?» (**143**) · **6. trinn:** «3 hele, 0 tideler og 7 hundredeler. Hvilket tall er det?» (**3,07**)
- **LK20:** KM13241 and KM13232 (representations and place value, 2nd), KM13275 (decimals, 6th).
- **Evidence:** eight weeks of this in class went with better arithmetic in 2nd and 3rd grade
  ([Özdem & Olkun 2021](https://doi.org/10.1080/0020739X.2019.1694710) [abstract], which does not say how the groups were made).
  Matematikksenteret shows a *kvikkbilde* for three seconds, and then the class talks about how they saw it
  ([Bondø 2016](https://www.matematikksenteret.no/sites/default/files/attachments/page/Bond%C3%B8.%20Kvikkbilder.pdf), p. 2).
- **Build, M:** `look` hides only text today; it must learn to hide a drawing.
- **Different:** no game shows an amount.
- **Could go wrong:** alone, the talk is missing, and it turns into a test of quick eyes. It may also be too easy. So it is last.

## 4. The verdict

**First: Mål og les av.** It is the closest thing to Klokka, it fills a goal nobody serves, and the research names the exact
mistake to teach against. **Second: Perlebrettet.** One drawing carries repeating patterns, groups, area, fractions and
symmetry, from 2nd to 6th grade, on something she already makes with her hands.

Vektskåla is third, with the best single trial and real riddles. Takten teaches the same as Perlebrettet with less behind it,
but it is the cheapest, so it can ride along. On evidence alone Tallinja would be higher. It waits for `place`, which is worth
building third, when it can serve five games at once.

**A small thing for Klokka:** «Still klokka på kvart på tre», where she turns the hands with a finger or ← →. Same `place`, same goal (KM13238).

**Leave out:**

| Idea | Why |
|---|---|
| **Tables against the clock** | §5. The stars already say "never for speed", and that should stay |
| **Mental rotation, tangram** | Small effects, better with real blocks than on a screen (§5). Beads and paper do this better |
| **A bus timetable game** | Klokka 5–7 already asks how long from one time to another. Add it there: «Bussen går 08:25 og er framme 08:50. Hvor lenge varer turen?» (25 min) |
| **More bare sums** | Regnestjerner has them. The gap is meaning, not amount |
| **"Brain training" with music** | §3.4: no effect in good studies |
| **Points, streaks, prizes** | 04 §4.1–4.2. Nothing read now changes it |

## 5. What the evidence says

**Strong** = several good trials or a meta-analysis. **Fair** = one or two trials, or trials with other children. **Weak** = only
correlations, small studies, or studies that disagree.

| Topic | Found | Strength, early grades |
|---|---|---|
| **Games at home, alone** | 719 pupils, 35 schools drawn by lot, grades 2–3. Home and then a talk at school: d = 0.22 to 0.29. At school: understanding only, in grade 2 (d = 0.35). **Home with no talk: nothing** ([Bakker 2014](https://www.fisme.science.uu.nl/publicaties/literatuur/2014_thesis_marjoke_bakker.pdf), p. 116–117 and 189). Those who had the talk also played more | Fair, and the closest to us |
| **Digital maths games** | "Slightly effective", marginally significant, 24 studies ([Tokac et al. 2019](https://doi.org/10.1111/jcal.12347) [abstract]). Lessons with online games, 160 English schools, Year 2: 0.08, interval −0.03 to 0.18 ([EEF](https://dera.ioe.ac.uk//32752/1/Mathematical_Reasoning.pdf), p. 5) | Fair: small |
| **Number line** | Goes with maths skill, r = .443 ([Schneider et al. 2018](https://doi.org/10.1111/cdev.13068) [abstract]). True pictures of the numbers helped first graders learn sums ([Booth & Siegler 2008](https://doi.org/10.1111/j.1467-8624.2008.01173.x) [abstract]). "Strong" in the US guide, 14 studies, for pupils who struggle ([WWC 2021](https://ies.ed.gov/ncee/WWC/Docs/PracticeGuide/WWC2021006-Math-PG.pdf), p. 29). But **a number line computer game** in grades 1–3 made them better at the line, with "no evident improvement" elsewhere ([Lunardon et al. 2023](https://doi.org/10.1016/bs.pbr.2022.11.001) [abstract]) | Strong as a tool, weak as a game alone |
| **Subitising, ten-frames** | §3.2, §3.8. Children of 5–8 used equal groups best (2 × 3 for six), and that went with arithmetic, not with counting ([Liu et al. 2026](https://doi.org/10.31234/osf.io/cpt5e_v1) [abstract], a preprint). No trial of ten-frames by themselves was found | Weak to fair |
| **Making ten, place value** | Drawings and blocks for number ideas: "strong", 28 studies, pupils who struggle (WWC, Recommendation 3). But the link from thing to number must be made plain ([EEF 2020](https://dera.ioe.ac.uk//35027/1/EEF_Maths_EY_KS1_Guidance_Report.pdf), p. 21) | Fair |
| **Groups, arrays** | NCETM starts with equal and unequal groups; the number of groups and their size must both be named ([2.2](https://www.ncetm.org.uk/classroom-resources/primm-202-structures-multiplication-representing-equal-groups/)). A study of arrays on laptops found both help and trouble ([Barmby et al. 2009](https://doi.org/10.1007/s10649-008-9145-1) [abstract]) | Fair as teaching, weak as trials |
| **Measuring** | §3.1. Teaching in small steps moved 40% of the children up a level ([Sarama et al. 2022](https://doi.org/10.1080/10986065.2020.1858245) [abstract]) | Fair |
| **Money** | Nothing found | None |
| **Word problems** | Teaching them: "strong", 18 studies (WWC, p. 40); g = 0.81 over 52 studies ([Myers et al. 2022](https://doi.org/10.3102/00346543211070049) [abstract]). All with pupils who struggle, and it is the teaching that was tested | Strong for teaching; for a strong reader alone, unknown |
| **Spatial** | Training helps maths, g = .28, more for older children and with real objects than on a computer ([Hawes et al. 2022](https://doi.org/10.1037/dev0001281) [abstract]). Among 17,648 children of 6–8, working memory and reasoning tasks helped most, not rotation or tangram ([Judd & Klingberg 2021](https://doi.org/10.1038/s41562-021-01118-4) [abstract]) | Strong that it is small |
| **Spacing** | g = 0.28 in maths; being tested rather than rereading: not certain ([Murray et al. 2025](https://doi.org/10.1007/s10648-025-10035-1) [abstract]). In 3rd grade it held after one week, not shown after six ([Barzagar Nazari & Ebersbach 2019](https://doi.org/10.1002/acp.3485) [abstract]) | Fair |
| **Mixing tasks** | g = 0.34 in maths ([Brunmair & Richter 2019](https://doi.org/10.1037/bul0000209) [abstract]). Of 236 third graders, those who mixed used shortcuts in subtraction more often ([Nemeth et al. 2019](https://doi.org/10.3389/fpsyg.2019.00086) [abstract]) | Fair |
| **Feedback** | 75 second graders: feedback from the computer at once helped, whatever they knew before ([Fyfe & Rittle-Johnson 2016](https://doi.org/10.1016/j.jecp.2016.03.009) [abstract]). Maths apps did best with levels, **reasons why**, and praise ([Outhwaite et al. 2023](https://doi.org/10.1111/bjet.13339) [abstract]) | Fair |
| **Rewards** | 04 §4.1. Nothing new | See 04 |

**Timed or not: mixed.** The US guide rates timed activities "strong": 27 studies, one to five minutes, after many lessons, with
accuracy as the goal. It also advises against "putting students on a computer-based program without supporting their
learning" (WWC, p. 51 and 55). In three studies where only the clock differed, all results favoured the clock, but not all were
significant (p. 130). In one large trial, first graders at risk learned sums better with speeded practice, and number knowledge
equally well ([Fuchs et al. 2013](https://doi.org/10.1037/a0030127) [abstract]). Against it, Matematikksenteret writes that
"Tidspress under prøver som tester tallfakta, fremmer angst hos elever" (Svingen, p. 4, leaning on Boaler). A review of 19
articles found "not much evidence of clear associations" ([Caviola et al. 2017](https://doi.org/10.3389/fpsyg.2017.01488)
[abstract]). **So:** the gain is shown with a teacher present, the harm is unsettled, and she plays alone. No clock.

**What we already do right** [code]: levels mix kinds of question, up to three missed ones come back another day, and the
answer comes at once. **What is missing:** the *why*. The field exists, and only Lesedetektiven uses it.

## 6. The curriculum, and what no game covers

[MAT01-06](https://data.udir.no/kl06/v201906/laereplaner-lk20/MAT01-06) was set on 8 June 2026 and applies from 1 August 2026.
Udir lists [MAT01-05](https://data.udir.no/kl06/v201906/laereplaner-lk20/MAT01-05) as expired. Goals are quoted as they stand,
in Nynorsk. "Partly" is our reading of the code.

**[After 2nd grade](https://www.udir.no/lk20/mat01-06/kompetansemaal-og-vurdering/kv1021) (KV1021)**

| Goal | Today | New |
|---|---|---|
| KM13228 gruppere tal og mengder ut frå eigenskapar og reflektere over om dette kan gjerast på fleire måtar | no | – |
| KM13229 utforske tal, mengder og teljing i leik, natur, biletkunst, musikk og barnelitteratur | no | Takten |
| KM13241 bruke talsymbol, talord, teikning og konkret til å representere tal og mengder på ulike måtar og omsetje mellom dei ulike representasjonane | no | Se antallet |
| KM13230 telje både framlengs og baklengs, velje ulike startpunkt og ulik differanse og forklare mønster i teljingar | Tallmønster 2 | – |
| KM13231 beskrive og utforske eigenskapar ved partal og oddetal | partly: Tallmønster 2 | – |
| KM13232 bruke talsymbol, talord, teikning og konkret til å representere posisjonssystemet og omsetje mellom dei ulike representasjonane | no | Se antallet |
| KM13233 plassere tal på tallinja og bruke tallinja i rekning og problemløysing | no | Tallinja |
| KM13234 bruke addisjon og subtraksjon til å lage og løyse problem frå leik og kvardag | partly: bare sums, Regnestjerner 2 | Kiosken |
| KM13235 bruke kommutative og assosiative eigenskapar ved addisjon i hovudrekning og skriftleg rekning | no | Se antallet, partly |
| KM13242 bruke likskapsteiknet som eit relasjonelt symbol som viser at to uttrykk har same verdi | partly: Regnestjerner 2 | Vektskåla |
| KM13236 kjenne att og beskrive repeterande einingar i mønster og lage eigne mønster | no | Perlebrettet, Takten |
| KM13237 utforske, teikne og beskrive geometriske figurar frå sitt eige nærmiljø og argumentere for måtar å sortere dei på etter eigenskapar | no | – |
| KM13240 måle lengd og masse i praktiske situasjonar med ikkje-standardiserte og standardiserte måleiningar og samtale om resultata | no | Mål og les av |
| KM13238 beskrive tid ved hjelp av kalender og analog og digital klokke | Klokka 2–4, Kalender 2–4 | – |
| KM13239 lage og følgje reglar og trinnvise instruksjonar i leik og spel | no | note 29 |

**[After 3rd grade](https://www.udir.no/lk20/mat01-06/kompetansemaal-og-vurdering/kv1022) (KV1022)**

| Goal | Today | New |
|---|---|---|
| KM13243 bruke formålstenlege strategiar for addisjon og subtraksjon til å lage og løyse problem frå leik og kvardag | partly: Regnestjerner 3 | Kiosken |
| KM13244 forklare og utforske samanhengar mellom addisjon og subtraksjon i hovudrekning og skriftleg rekning | partly: Regnestjerner 2–3 | Tallmuren |
| KM13245 beskrive og utforske multiplikasjon ved teljing og gruppering | partly: times 2, 5 and 10, Regnestjerner 3 | Perlebrettet, Takten |
| KM13254 bruke dobling og halvering i hovudrekning og skriftleg rekning | Regnestjerner 3 | – |
| KM13246 bruke multiplikasjon og divisjon til å lage og løyse problem frå leik og kvardag | no | Kiosken, Takten |
| KM13247 bruke talsymbol, tekst, tabellar, teikning og konkret til å representere multiplikasjon på ulike måtar og omsetje mellom dei ulike representasjonane | no | Perlebrettet |
| KM13248 bruke kommutative, assosiative og distributive eigenskapar ved multiplikasjon i hovudrekning og skriftleg rekning | no | Perlebrettet |
| KM13249 bruke likskaps- og ulikskapsteikn som relasjonelle symbol for å samanlikne storleikar, mengder, uttrykk og tal | Tallmønster 3 | Vektskåla |
| KM13250 bruke talsymbol, teikning og konkret for å utforske likevekt og omsetje mellom dei ulike representasjonane | no | Vektskåla |
| KM13253 måle areal i praktiske situasjonar med ikkje-standardiserte og standardiserte måleiningar | no | Perlebrettet |
| KM13251 eksperimentere med, namngi og plassere punkt i koordinatsystemet | no | Perlebrettet, with `place` |
| KM13252 lage og følgje reglar og trinnvise instruksjonar i leik og spel knytte til koordinatsystemet | no | note 29 |

The goals after 4th to 7th grade that the higher levels use are read from the same source: KV1023 to
[KV1026](https://data.udir.no/kl06/v201906/kompetansemaalsett-lk20/KV1026).

**When writing the questions:** the first factor is the number of groups, so 4 rows of 6 is 4 · 6 (Svingen, p. 9). Never offer
6 · 4 as a wrong answer: the total is the same.

## 7. Not found, or not checked

- Why she likes the two games. §2 is a guess that a new game will test. Ask her.
- Any study of coin games, number walls or ten-frames alone, or of finger against keys.
- Nearly all the guidance is about pupils who struggle, with an adult there. For a child who is ahead and plays alone, all of
  it is a guess, and the levels above 3rd grade most of all. None of the trials is Norwegian.
- Everything marked [abstract]: the full texts were not opened, and some publishers refused our reader. The abstracts were
  read at ERIC, Europe PMC and OpenAlex.
- The questions are examples. Their wording and their level have not been tried on a child.

## Sources

Linked where used. The ones that carry the most:

- The curriculum: https://www.udir.no/lk20/mat01-06/kompetansemaal-og-vurdering/kv1021 and /kv1022; codes from https://data.udir.no
- Games at home: https://www.fisme.science.uu.nl/publicaties/literatuur/2014_thesis_marjoke_bakker.pdf
- Guidance: https://ies.ed.gov/ncee/WWC/Docs/PracticeGuide/WWC2021006-Math-PG.pdf, https://dera.ioe.ac.uk//35027/1/EEF_Maths_EY_KS1_Guidance_Report.pdf
- The ruler: https://doi.org/10.1037/a0039707
- Our own code: `src/ui/src/veggen/spill/` (engine.ts, games.ts, round.ts, fact.ts, ui.ts, les.ts)
