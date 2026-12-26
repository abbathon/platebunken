# A crossword: how to build it, tried on our own words

Researched 2026-12-26 from the source code of open crossword makers and players, their licences, help pages, Chromium's source, Bokmålsordboka, studies, and a generator written for this note and run on the app's words. It builds on 30 (§2.5, §6) and does not repeat it.

**The player:** the older child, about 7, reads well, likes crosswords and making things. A laptop (1707 × 960, touch, pen, keys, weak graphics) and an Android tablet without internet.

Markers: **[ran]** = run by us today. **[source]** = read in the source code. **[page]** = a page says so, not checked. **[part]**, **[abstract]** = how much of a study was read.
**[quoted]** = seen only in a search result. **[code]** = read in our own app. **Judgement** = our own reasoning. Nothing was tried with a child. The trial (scripts, two drawings) lies outside the repo.

**Short of time:** §1, §3 and §9 take ten minutes. §2, §5 and §8 are for whoever builds.

## 1. The short version
1. **It works with our words.** From the riddles in «Stav ordet» the trial made a crossword of 5, 7, 10 and 12 words 200 times out of 200 each, in 7 to 17 milliseconds. Every one hung together, and none had a word nobody asked for. §2.3.
2. **Write our own small generator.** About 180 lines. The open ones that fit are MIT, but one can leave loose islands and the other uses chance we cannot repeat. §2.1.
3. **The week's words nearly always fit.** Of 8 given words 7 or 8 usually go in alone. With up to three of our own words as bridges all 8 went in, in 150 of 150 made-up weeks. For 10 to 16 words, make two crosswords: every word was then used. §2.4.
4. **Numbers and one big clue, not clues in the squares.** Only 43 of our 199 clues fit in a square of 72 px. A *picture* fits, so that may come later. §2.6.
5. **Draw our own letters on the screen,** in the order of the keyboard, beside the board. No text field, so the tablet's own keyboard never comes up. §5.3.
6. **Check a word when it is full,** not each letter and not only at the end. Then letters go from pencil to print. §5.2.
7. **Let both ways of typing work:** the whole word, or only what is missing. One rule takes both. The usual rules fail about 7 times in 10 for one of them [ran]. §5.1.
8. **The pen is a dead end for now.** The browser's own reader exists only on ChromeOS, and a well-known small open one read 84 % of children's signs. §6.
9. **She makes one** is the best part, and small once the generator is there: word, clue, and the grid grows as she writes. §8.
10. **First version: M.** Three levels of riddles, and «Ukas kryssord». One small change in engine.ts. §9.

## 2. The generator
### 2.1 What others do
| Way | Who | Licence | For us |
|---|---|---|---|
| **Greedy, scored:** try every place, take the best by crossings, middle, direction, length | [Crossword-Layout-Generator](https://github.com/MichaelWehar/Crossword-Layout-Generator/blob/master/layout_generator.js) [source, all] | MIT | Closest. But its [README](https://github.com/MichaelWehar/Crossword-Layout-Generator) says that words may be left out and that there may be "islands". No seed, one try |
| **Greedy, random, many tries,** keeps the squarest | [Crossword-Generator](https://github.com/satchamo/Crossword-Generator/blob/master/crossword.js) (2011) [source, all] | MIT | Good idea: try many, choose by shape. Math.random, and it gives up unless every word fits |
| **Greedy, random start, until the time is up** | [genxword](https://github.com/riverrun/genxword/blob/master/genxword/calculate.py) [source, the layout part] | GPL-3 | Look, do not copy. A clock makes it impossible to repeat |
| **Fill a given shape from a huge list:** a logic solver (SAT), or narrowing the choices and stepping back | [Phil](https://github.com/keiranking/Phil), [Ingrid Core](https://github.com/rf-/ingrid_core) [page: their READMEs] | Apache-2.0, MIT | Wrong problem: newspaper grids |

- **Full grids are impossible with our list.** 3 × 3 and 4 × 4 squares with a word in every row and column, and a 5 × 5 lattice of six words: **0 ways** from the 199 words [ran].
  So exact cover, dancing links and constraint solvers have nothing to fill: they need far more words than a child knows. Judgement.
- **Annealing was not tried, and not needed.** Our last step (take out one or two words, lay them again, keep it if better) is a small cousin of it.
- **What we may reuse:** code under MIT and BSD with the notice kept; Apache-2.0 also with its notice and changes marked; GPL and AGPL only to look at. **We need no code from any of them.**

### 2.2 The recipe that worked
1. Lay one word. For every free letter on the board, try every word that has the letter, across it. **A word may lie there** if the squares before and after it are empty, every
   crossed letter is the same, and no new letter touches another word along its side. That one rule gives "in one piece" and "no accidental words".
2. **Score:** 12 for each crossing, minus 0.55 for each square the box grows, minus 0.8 for each step away from square, plus 0 to 4 from the seed. Take the best of 40 random words.
3. Until there are enough words. Do it all **40 times**, keep the best. Then **200 small mends**. Count tries, never time: then the same seed gives the same crossword, also in the browser (one compared).
4. **Keep apart** two words where the one stands in the other or in its clue (*bil* and «Bilene kjører på den»). 173 pairs among the 199.
5. **A checker that knows nothing of the layer:** read all rows and columns, compare with the word list, walk from square to square. It belongs in the unit test.

### 2.3 Measured [ran]
Riddles of 2nd to 4th grade (104 words), 200 seeds for each size, on a fast Mac:

| Words | Room | Made | ms, half / most | Crossings (least possible) | Crossed letters in a word | Hang by one letter | Size | Filled | Short : long side |
|---|---|---|---|---|---|---|---|---|---|
| 5 | 7 × 7 | 200/200 | 7 / 13 | 5.1 (4) | 2.05 | 18 % | 4.6 × 4.6 | 64 % | 0.78 |
| 7 | 8 × 8 | 200/200 | 10 / 12 | 7.6 (6) | 2.17 | 15 % | 5.6 × 5.7 | 60 % | 0.84 |
| 10 | 10 × 9 | 200/200 | 14 / 21 | 10.9 (9) | 2.19 | 18 % | 7.0 × 7.0 | 55 % | 0.84 |
| 12 | 11 × 9 | 200/200 | 17 / 22 | 13.0 (11) | 2.17 | 19 % | 7.8 × 7.4 | 55 % | 0.85 |

- **In one piece: all. Accidental words: none,** by the checker. With all 199 words the same, with a few more crossings.
- **Many tries matter.** With one try 14 to 28 of 200 fail, and 30 to 44 % of the words hang by one letter.
- **In a browser** (Chromium, 20 tries and 40 mends): 4 ms for seven words, 45 ms with the processor slowed twelve times. The laptop and the tablet were not tried.
- **Chance alone is a bad dealer.** In 1000 crosswords of seven *kne* came 199 times, and 26 words never: short words with common letters win.
- **So deal from a deck.** Each crossword takes only words not yet used, and the seed says which deck and which place in it. 20 decks of 12 crosswords: no word twice, and the same seed
  gave the same one 240 of 240 times. The deck lasts **13 crosswords** of 5 words (69 words), **12 to 14** of 7 (104), **10 to 12** of 10 (134). Then a new deck, with other crossings.

### 2.4 The week's words [ran]
Room 11 × 9. «Alone» = only the given words. «Bridges» = up to three riddle words of ours to join what does not meet.

| Made-up list | Words | Alone | With bridges |
|---|---|---|---|
| hytte, kjøkken, skøyter, vinter, snø, ski, vott, bål | 8 | 7 | **8**, with one bridge |
| the same, and lue, akebrett | 10 | 9 | 10 |
| double consonants: katt, hatt, natt, takk, bakke … | 12 | 11 | 12 |
| the sj-sound: skje, sjø, skjorte, sjokolade … | 10 | 8 | 9 |
| days and months | 12 | 9 | 10 |
| English animals | 12 | 9 | 11 |
| short: by, fly, sky, ny, ku, nå, små, grå | 8 | 6 | 8 |

(The middle one of 20 seeds.) **150 random weeks** of each length: all in alone 54 % of 8 words, 33 % of 10, 9 % of 12. With bridges **100 %**, 85 % and 31 %, and never more than two left out.

- **What to do with the rest:** make a second crossword from the words left, filled up with ours. All words were used within **two** crosswords for weeks of 8, 10, 12 and 16 words, and three for 20
  (80 of 80 each). So at most 9 words on a board, and the card says «1 av 2».
- **Words of two letters** (*is*, *by*) fit, but have few places to cross. A word longer than the board is left out, and /admin must say so.
- **No clue, not in the crossword.** /admin says «5 av 8 ord har en ledetråd». A riddle of ours is used when the parent has chosen no meaning.

### 2.5 Letters and signs [ran]
- **æ, ø, å** are letters of their own, one square each, also when å comes as a + ring (normalise to NFC first). 29 of the 199 words have one.
- **Spaces and hyphens go away:** *ha det* → HADET, *T-skjorte* → TSKJORTE. The clue then says «(2 ord)». **é** → E: *kafé* → KAFE. Our WORD rule for the week allows all of these [code].
- **Compounds** are only long. *Sjokoladekake* (13) does not fit a board of 11.

### 2.6 Numbers, or clues in the squares?
Norwegian crosswords may have the clues in a list with numbers or in the diagram itself ([SNL](https://snl.no/kryssord) [page]). One Norwegian children's sheet that we opened uses numbers, two lists and one picture
([Nynorsksenteret, from Norsk Barneblad](https://nynorsksenteret.no/uploads/documents/Kryssord4.pdf) [page]).

| | Clues in the squares (*pilkryss*) | Numbers, and the clue beside it |
|---|---|---|
| Our clues (half are 25 letters or less, the longest 52) | 43 of 199 fit in 72 px at 16 px type, 176 in 100 px [ran] | All fit, at 37 px |
| The board | About 30 to 48 % bigger [ran] | As it is |
| Finding the clue | It stands there, with an arrow to follow | She taps a square, and it is there |
| Paper | Nice, small type | She looks from the number to the list |

**Verdict:** numbers, and the clue she is on large beside the board. She never has to hunt for a number, since the page does it. **Later, for joy:** pictures in the squares. The square
before a word is always empty in our layout, and two words want the same one at most 2 % of the time [ran], so a small drawing with an arrow has a place.

### 2.7 Is there only one answer?
- **The shape alone never decides.** Without clues, a crossword of seven can be filled with our words in 45 ways (the middle one of 60), and only 1 of 60 in one way. For a third of the words another of ours fits every crossed letter [ran]. (Note 30's example, with two ways, was a lucky one.)
- **So the clue must decide, and it nearly does.** Reading all 199 clues, we found seven where another word *of the same length* is a fair answer: *hest* (esel), *stol* (sofa, benk), *hjul* (dekk), *kjele* (gryte), *leke* (løpe), *vei* (bru), *båt* (and). Mend the clue or accept it: a crossing often settles it. Judgement.
- **Other right spellings of the same length** in Bokmålsordboka, among 104 words: *vei/veg, hånd/hand, vann/vatn, drage/drake, dukke/dokke, spille/spelle, tre/træ*; also *sju/syv* ([ordbøkene.no](https://ordbokene.no/), asked by script [ran]). She has done nothing wrong: «*Veg* er også riktig skrevet. Her skal det stå *vei*.»
- **English:** ten of our 178 pairs have another right word of the same length (*mum/mom, hat/cap, learn/teach*) [ran]. Leave them out.

## 3. Four crosswords from the trial [ran]
Small numbers = where a word starts. Two are drawn as they could look on the screen (`1-gaater.svg` and `2-uka.svg` in the trial folder; looked at, and mended once).

**Nivå 1, five riddles** (5 × 5) · **Nivå 2, seven riddles** (8 × 6, drawn)
```
.   .   L¹  .   .                 .   .   .   .   .   .   .   S¹
L²  U   E   .   .                 .   F²  .   .   T³  A   K   K
E   .   S³  O   L                 N⁴  I   S   S   E   .   .   Y
K⁴  N   E   .   .                 .   S   .   .   P   .   .   G
E   .   .   .   .                 .   K⁵  O   P   P   .   .   G
                                  .   .   .   .   E⁶  P   L   E
```
- **Left.** Bortover: 2 Du har den på hodet når det er kaldt · 3 Den skinner på himmelen om dagen · 4 Det er midt på beinet, og du kan bøye det. Nedover: 1 Det gjør du med en bok · 2 Det gjør barn i friminuttet
- **Right.** Bortover: 3 Det sier du når du får noe · 4 Han har rød lue og liker grøt · 5 Du drikker te av den · 6 (a picture of an apple). Nedover: 1 Den følger deg når sola skinner · 2 Den svømmer i vannet · 3 Det ligger på gulvet

**Ukas kryssord** (9 × 9, drawn): all eight week words and one bridge, *leke* · **English answers** (6 × 7, ten words)
```
B¹  Å   L²  .   S³  K   I   .   V⁴          M¹  .   .   S²  I   X
.   .   E   .   N   .   .   .   I           O   .   .   E   .   .
.   .   K⁵  J   Ø   K   K   E   N           U   .   C³  A   T⁴  .
.   .   E   .   .   .   .   .   T           T⁵  W   O   .   E   .
.   .   .   .   .   H⁶  .   .   E           H   .   W⁶  I   N   D⁷
.   .   S⁷  K   Ø   Y   T   E   R           .   .   .   .   .   A
.   .   .   .   .   T   .   .   .           .   .   .   B⁸  E   D
.   .   .   V⁸  O   T   T   .   .
.   .   .   .   .   E   .   .   .
```
- **Week.** Bortover: 1 Ved som brenner ute · 3 Du går på dem i løypa · 5 Her lager man mat · 7 Du har dem på beina når du er på isen · 8 Du har den på hånda når det er kaldt. Nedover: 2 Det gjør barn i friminuttet · 3 Den faller i hvite flak · 4 Den kalde årstiden · 6 Et lite hus på fjellet
- **English.** Bortover: 2 seks · 3 katt · 5 to · 6 vind · 8 seng. Nedover: 1 munn · 2 hav · 3 ku · 4 ti · 7 pappa

## 4. Clues
| Kind | In the app already? [code] | Watch out |
|---|---|---|
| **Riddle** | Yes, 199 | §2.7. Some say «dem» where the answer is one: *fot*, *sko* |
| **Picture:** «Hva er dette?» | Drawings of 16 of the 199 words (katt, hund, eple, banan, kjeks, skjell, sykkel, lue, hus, båt, vott, troll, sol, måne, stjerne, hjerte), and of some 25 things without a riddle (kanin, pære, gitar, krabbe …) | A drawing can be two words: *sekk* or *ryggsekk*. Show the number of letters |
| **Opposite** | 9 of the riddles | Fine: «Det motsatte av tynn» |
| **Gap** | 16 of the riddles: «Du kan … fotball, og du kan … piano» | Only sentences with one word that fits |
| **Rhyme** | Word families in «Rim og stavelser» | Many answers. Only as a second hint: «Det rimer på *hatt*, og sier mjau» |
| **English** | 178 pairs in «Words» | Leave out the ten |
| **Sum** | No, but simple: «7 + 5» → TOLV | Never 7 as the answer: *sju* and *syv* are both right, both three letters |
| **Her records:** a cover, and who sings | Covers are on the wall | One name of 3 to 9 letters, no signs. Made in the page, never in the repo. Later |

- **Length:** our riddles are the measure: half have 25 letters, nine of ten at most 35. A clue is one line or two. Judgement.
- **One right answer:** length always shown; no two words of the same length that both fit; never the word itself, nor another word on the board, in the clue. A script can find the last, a person must read the rest.
- **Bokmålsordboka** (CC BY 4.0): all of 22 school words had a meaning, and all had one without the word in it. The first one offered was the wrong sense for three: *skøyter* (a boat), *ski*
  (split wood), *bakke* (a tray). Six of the 22 were 60 letters or more [ran, with the app's own lookup]. So the parent chooses, as today, and is offered **our riddle first** when we have one.
- **Other free pictures:** note 30 §6.7. Our own drawings come first: one style, no licence to carry.

## 5. Playing
### 5.1 What good pages do
| | After a letter | Backspace | Next word | Turn | Check |
|---|---|---|---|---|---|
| [Exolve](https://github.com/viresh-ratnakar/exolve) (MIT) [source, page] | Next square. A changed letter shows in another colour for a while | Goes back when the square is empty | Tab | Enter, or click the same square | On asking: this, or all |
| [Crossword Nexus](https://github.com/crosswordnexus/html5-crossword-solver/blob/master/src/input.js) (BSD-3) [source] | Next; skips filled squares, unless turned off | Clears, and goes back | Tab or Enter | Space, by setting | Shows a letter, a word, all |
| [react-crossword](https://github.com/JaredReisinger/react-crossword/blob/main/src/CrosswordProvider.tsx) (MIT) [source] | Next | Clears, and goes back | (click a clue) | Tab or Space | Tells the page **when a word is full** |
| [The Guardian](https://github.com/guardian/csnx/blob/main/libs/%40guardian/react-crossword/src/components/Grid.tsx) (Apache-2.0) [source] | Next | Clears; back when empty | ] and [ | Click the same square | On asking; **takes the wrong letters away** |
| [New York Times](https://thenewyorktimeshelpcenter.helpjuice.com/360011158491-New-York-Times-Games/360052406391-The-New-York-Times-Crossword-Puzzle) [page] | Settings: skip filled, jump to first blank, jump to next clue | Removes | Tab | Space, by setting | Square, word, all, or each letter at once |

[Down for a Cross](https://github.com/downforacross/downforacross.com/blob/master/src/components/Player/GridControls.js) (MIT) goes to the next *empty* square [source]. **Files:** [ipuz](http://www.puzzazz.com/ipuz) is JSON, free to use, and has grid, solution and clues [page]. We need no format; if one is ever wanted, that one. `.puz` was not looked at.

**Typing is where children and rules collide.** We typed 2800 words where one or two squares were already right [ran]:

| Rule | She writes the whole word | She writes only what is missing |
|---|---|---|
| Always the next square | 100 % right | 27 % |
| Always the next empty square | 32 % | 100 % |
| **Both:** on a settled square, the same letter goes past it, another letter goes to the next empty one | **100 %** | **94 %** |

### 5.2 How ours should behave (Judgement, unless marked)
- **Tap a square:** its word is chosen. Where two cross: across first, and a second tap turns; a tap on another square of the word does the same, so nothing *needs* two taps. Arrows move, and turn when she goes
  the other way. **Enter turns, Tab goes to the next word not done.** Space belongs to the music. Esc is one step back.
- **Backspace** clears the square; if it is empty, it goes one back and clears that. It never touches a settled letter.
- **The last letter of a word** does not jump away. If the word is right, it settles: pencil becomes print, the square changes tone, and a line says «Riktig: teppe». Then Tab, a tap or «Neste ord».
- **Full but wrong:** «Nesten. 1 bokstav stemmer ikke.» and a button, «Vis meg hvor». Seeing the answer soon is what helps spelling (note 30 §6.1); a sign on each letter would invite guessing through the alphabet.
- **«Gi meg en bokstav»** fills the chosen square, or the next empty one. Free, as often as she likes. The key is **1**, since every letter is taken.
- **«Vis hele svaret»** asks first, as in Perlesudoku. **Leaving** keeps the board on this device, as there.
- **At the end** the words stay to be read. **Later:** a *hemmelig ord* from letters spread over the board. For seven words there was one to choose in 197 of 200 crosswords [ran].

### 5.3 Letters on the screen
- **No text field.** The squares are buttons, and keys are heard by the room. Then no keyboard comes up. The Guardian's code has a separate path for Android, since its keyboard sends keys without names
  [source]. If a field is ever needed: [`inputmode="none"`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/inputmode).
- **In keyboard order, not A to Å.** Adults new to typing gained nothing from an alphabetic keyboard, and even a little knowledge of the usual one helped ([Norman & Fisher 1982](https://apps.dtic.mil/sti/html/tr/ADA108930/index.html)
  [quoted]). And it is the order of her own keys. Three rows, eleven across: Q to Å, A to Æ, Z to M and «Visk ut».
- **Beside the board, not under it.** Lying, the tablet has about 550 px of height between its bars (reckoned from tablet.css). Board 9 × 55 to the left, letters to the right, 11 × 56 px. Upright: letters below, 68 px.
  On the laptop 53 × 68 px (drawn). [WCAG's stricter rule](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) is 44, and so is the house rule. The letters come
  with the first tap of a finger or pen, and give way to the list of clues when she uses the keys.
- **Squares:** 80 px on the laptop for level 2, 78 for a 9 × 9. A key that is hit wrong costs one tap on «Visk ut».

### 5.4 Screen reader and focus
- **The Guardian's is the one to learn from** [source]: only the chosen square is in the tab order, each is named by row and column, the first square of a word also has its clue, the focus ring has two
  colours, and «(5)» is read as "5 letters". In Exolve and Crossword Nexus we found no names on the squares.
- **Ours:** `<button aria-label="6 bortover, bokstav 3 av 4, tom">`. One tab stop and arrows, as in the [grid pattern](https://www.w3.org/WAI/ARIA/apg/patterns/grid/). The clue and «Riktig: …» in a polite live line. Settled
  letters differ by weight and tone, not only by colour.

## 6. The pen
- **The browser's own reader: no.** In Chromium it is "stable" on ChromeOS and "experimental" elsewhere ([features](https://raw.githubusercontent.com/chromium/chromium/main/third_party/blink/renderer/platform/runtime_enabled_features.json5)), and the common code says:
  "By default, we don't support any handwriting recognizer" ([source](https://raw.githubusercontent.com/chromium/chromium/main/content/browser/handwriting/handwriting_recognition_service_impl.cc)). On ChromeOS it knows [English only](https://developer.chrome.com/docs/web-platform/handwriting-recognition.md) [page].
- **A small open one, [$P](https://depts.washington.edu/acelab/proj/dollar/pdollar.html)** (New BSD): compares strokes with samples. With each child's *own* samples it read **84 %** of signs by 26 children aged 5 to 10;
  people read 91 %, and 96 % of those by 7-year-olds ([Shaw et al. 2017](https://init.cise.ufl.edu/wp-content/uploads/sites/775/2017/12/Shaw-et-al-ICMI2017.pdf) [part]). Five letters only, no æ, ø, å. One letter in six wrong is no game.
- **A trained net:** [EMNIST](https://www.tensorflow.org/datasets/catalog/emnist), the usual set, has 62 signs [page]: ten digits and twice A to Z. We found no open set of single Norwegian letters.
- **If she asks for the pen** (Judgement): let the ink *stay* in the square as she wrote it, and let her compare with print when the word is full. No reader, nothing to misread. Or paper: §8.

## 7. Learning, and stars
What note 30 did not have:
- **Another week is worth more than another round.** 88 children in 2nd and 3rd grade practised eight spelling words. Right after, no difference. **28 days later those who had practised across weekly sessions remembered more** ([Petersen-Brown et al. 2023](https://eric.ed.gov/?id=EJ1386724) [abstract]).
- **Children need a frame to remember in.** Asked to recall a text freely, they got about 10 %; on maps that were partly filled in they did very well ([Karpicke et al. 2014](https://learninglab.psych.purdue.edu/downloads/2014/2014_Karpicke_etal_JARMAC.pdf) [abstract]).
  Ten-year-olds who were given a category and the first two letters remembered more words than those who read them again: 55 against 44 % ([2016](https://doi.org/10.3389/fpsyg.2016.00350) [page]). A clue and a crossed letter are such a frame. That is our reading; nobody tested crosswords.
- **So:** she sees the word in «Øveord» first, meets it in the crossword later in the week, and **two words from last week** come into this week's.

**Stars.** For the riddles: the rule that is there, unchanged. A round is one board (`size: 1`), as in Perlesudoku: finished ★, on her own ★★, on her own another day ★★★. A letter given does not count against her, unless more than half of them were given.
**«Ukas kryssord» has none,** like everything of the week.

**Missed words.** Today one missed *question* comes back, and a round of one board takes none back (`BACK * 1 / 10` rounds to 0) and forgets none [code]. So the road is open: the crossword reports each word where
she was given two letters or more as missed (`key` = a hash of the word, since the server takes only a to z and digits), and the next deck starts with those. No change on the server; a few lines in ui.ts. Second version.

## 8. She makes one
- **What others do:** [Crossword Labs](https://crosswordlabs.com/) and [Puzzlemaker](http://puzzlemaker.discoveryeducation.com/criss-cross) take one line per word: the word, a space, the clue. Out comes a print, with an answer key [page]. Both are other people's servers, and the free
  ones at Crossword Labs are public. [Exet](https://github.com/viresh-ratnakar/exet) (MIT) is for grown-ups who make newspaper grids [page].
- **What ours can do better:** the layer takes 10 ms, so **the grid grows while she writes.** Each new word finds its place before her eyes. That is the fun.
- **The smallest version:** a room with no questions (`Game.room`, as in Perlekoden). Two fields, *Ordet* and *Ledetråden*, and «Legg til». 3 to 10 words of 2 to 11 letters. A tap on a word takes it out or mends it. «Lag et nytt mønster» tries another seed.
  A word that does not fit waits in a tray: «Dette ordet venter på et ord det kan krysse.» Three or more words that hang together: it can be kept.
- **Here the tablet's own keyboard is right:** clues are sentences. The board then shrinks to a corner.
- **Say kindly, never stop her:** the word stands in its own clue; the same word twice. No spell checker: a wrong word is something to talk about.
- **Who solves it:** it stands in the room under her own heading, for a brother, sister or parent, on the same board as the others. The laptop and the tablet share a shelf on the server at home, made like
  Perlekoden's (keep, take away, put back). No name is stored. Nothing is sent out, and the repo has only the empty room.
- **On paper:** a page behind the parent's login with a print style: A4, an empty grid of 12 to 15 mm squares, the clues in two lists, a line «Laget av ____» to fill in by hand, and the answer on its own sheet.
  The parent prints from their own machine. **The week's crossword gets the same button:** paper is also the answer to the pen.

## 9. Recommendation
| | What | Size | Files |
|---|---|---|---|
| **1. Kryssord** | Nivå 1: 5 words from the riddles of grades 2–3. Nivå 2: 7 from 2–4. Nivå 3: 10 from 3–6. **Ukas kryssord:** up to 9 words on a board, two boards if needed. Riddles and 16 pictures | **M** | In spill/: `kryssordlegg.ts` (layer, checker, deck), `kryssordregler.ts` (typing, turning, help; no page), `kryssord.ts`, `kryssord.css`, a test for each |
| **2. Lag et kryssord** | §8, with the shelf and the paper | **M** | `kryssordlag.ts`, store and routes like Perlekoden's, a print page |
| **3. More to find** | Missed words back, two of last week's words, English answers, the secret word, covers as clues | **S** each | Lines in ui.ts and ukas.ts |

**How it fits engine.ts** [code]: `kind: "board"`, `data` = the laid crossword, `answer` = its letters row by row; `board()` draws and takes the keys; `size: 1`, `steps: true`, `once: true`. The week's one is made in `weekGames`, with an id that starts
with `ukas-`: then it has no stars. A week's two boards come from `round()`, which is there. **One change:** `make(level, r)` gets the seed as a third argument, so that it knows its place in the deck; `seed()`, which is there, picks the next place. **One text:** «Du løste den på egen hånd» → «Du klarte det på egen hånd».
**Elsewhere:** export the riddles from games.ts; a line in newGames.ts (off until ticked), nye.ts, main.ts, tablet.ts and SPILLNAVN.

**Unit tests:** 1000 seeds on each level: enough words, one piece, no accidental words, inside the room, no word in another's clue, the same seed the same board. A deck without repeats. Weeks of 1, 2, 8 and 20 words, with
æøå, phrases, a word that is too long, no clue. The typing rule on all words. A hint never gives a wrong letter; a settled letter cannot be erased.
**In a browser:** a whole board by finger only, by keys only, and changing in the middle; Space never reaches it; Esc; leaving and coming back; 1707 × 960, 1366 × 768, 1280 × 720 and 800 × 1200; light and dark; wrong word, given letter, answer
shown; the tablet with no internet; no keyboard comes up on Android. On the real machines: how long the layer takes.

**Do not build:** a clock or points; a sign on every letter; clues as text in the squares; a pen reader; word lists from a dictionary; newspaper grids; a spell checker; sharing out of the house.

**The words on the first screen** (name: **Kryssord**)

| Where | Text |
|---|---|
| Cards in «Øv og lek» | **Kryssord** · Les ledetråden, og finn ordet — **Ukas kryssord** · Øveordene dine, på kryss og tvers |
| /admin | Kryssord · Små kryssord med gåtene fra «Stav ordet», og med ukas øveord. Hun kan alltid få en bokstav. |
| Over the clue | 6 → bortover · 4 bokstaver |
| Clue with a picture | Hva er dette? |
| Under the board | Trykk på en rute, og skriv ordet. Trykk på den igjen for å snu. — Ingen ord er ferdige ennå · 1 av 7 ord er ferdig · 3 av 7 ord er ferdige |
| Buttons | Gi meg en bokstav · Neste ord · Visk ut · Vis hele svaret |
| A word is full | Riktig: teppe — Nesten. 1 bokstav stemmer ikke. (2 bokstaver stemmer ikke.) → Vis meg hvor |
| At the end | Alle ordene er på plass. |

*Bortover* and *nedover*, not *vannrett* and *loddrett*: everyday words, and an arrow stands beside them. Judgement.

## 10. Not established
- **No child has tried any of this.** Whether 5, 7 and 10 words are the right steps, and whether she wants to see each word settle, only she can say.
- **How long the layer takes on the laptop and the tablet.** Only a slowed-down browser on a fast Mac was timed. A deck's 13th crossword took half a second there at twelve times slower, since the ones before it are laid again. If that is felt: remember the used words.
- **The open MIT layer was not run on our words.** Our own safety check stopped running downloaded code. What it can and cannot do is from its source and its README.
- **The drawings are drawings.** Nothing of the game itself was built. The dark theme and the tablet were not drawn.
- **The seven doubtful clues** are one reader's list. Other right spellings were looked up for the 104 words of grades 2 to 4 only.
- **The Guardian's page was read, not heard** with a screen reader. The New York Times was read about, not played.
- **No study of crosswords and spelling at this age** was found, nor of keyboard order for children who read well. The tablet's pen, if it has one, and how its own keyboard behaves, were not tried.
- **Every Norwegian text here,** also the clues for the made-up week, should be read by a person first.
