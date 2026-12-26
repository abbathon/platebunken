# Learning computer science for real: what to use, what to build, what to expect

Researched 2026-12-26 from studies, the curriculum data at Udir, the American and English frameworks, the source code and
translation files of the tools, and makers' and shop pages. It builds on **29** (the bead language, the code-breaking game, the
limits for lights) and 33 (guess first). It does not repeat them.

**The player:** the older child, about 7, in Norwegian primary school. Reads well. **The helper:** a parent who can program.

Markers: **[part]** = full text at hand, the parts used were read. **[abstract]** = only the abstract. **[quoted]** = seen only
in a search result or another text. **[code]** = read in source or translation files. **[tried]** = we ran it, all traffic but
our own machine blocked. **[store]** = the maker's words. **Judgement** = our reasoning. Nothing was tried with a child.

**Short of time:** §1, §5 and §7 take ten minutes. §6 says what to hope for. The rest is for looking things up.

## 1. The short version

1. **Start on the floor this weekend.** The child writes cards, a grown-up is the robot. No screen, no cost. §5, project 1.
2. **What carries over is what is taught on purpose.** Children of 8 to 11 who were *taught* to find faults used it in
   another kind of program and outside programming. After 24 hours of Logo with free projects, others had no good method for it. §2.
3. **Read before write.** Say what a program will do, run it, change it, then make one. Our first job in Platebunken is
   therefore one small thing in Perlekoden: *guess before Kjør*. §7.
4. **The parent's hands stay off the keys.** Children did less when their partner, another child, was better than them. §2.3.
5. **Hedy is better for us than note 29 says.** Its central code words exist in bokmål (`skriv`, `spør`, `gjenta`, `hvis`), and it
   has an edition for a home server. It is the step from blocks to text, at about 8 or 9. §4.
6. **Blockly Games works here today:** in bokmål, 7 MB, no internet. We ran it. §4.
7. **Buy two micro:bits, but later:** 419.90 kr each. Not a floor robot. §7.
8. **The best thing only this house can do:** the child *invents* a small language for the lights, and the parent makes the
   server understand it. §5, project 6.
9. **After a year, expect** small programs with loops and events, read and mended by the child. Conditions and variables come
   slower: second-graders got 77 % of sequence tasks right, 53 % of loops, 36 % of conditions. §3, §6.

## 2. How children of 6 to 9 learn this so that it lasts

### 2.1 The studies

| Question | Found | Study | Limits |
|---|---|---|---|
| Does coding teach coding? | Yes. 8 hours over 4 weeks improved coding tasks, and planning | [Arfé et al. 2020](https://doi.org/10.1016/j.compedu.2020.103807) [abstract], 179 first-graders, classes drawn by lot | Code.org, at school. Note 29 could not use it; now read |
| Does it teach thinking? | Problem solving 0.89, planning 0.36, working memory 0.20, holding back 0.17 | [Montuori et al. 2024](https://doi.org/10.1016/j.compedu.2023.104961) [quoted], 11 studies pooled | Few studies. The two ScratchJr trials in note 29 found **no** general gain |
| Does it reach new things? | Close to programming *g* = 0.75, further away 0.47 | [Scherer et al. 2019](https://doi.org/10.1037/edu0000314) [abstract] | All ages. Smaller against a group that got other teaching |
| **Can fault-finding be taught?** | **Yes, and it moved to another kind of Logo program and to tasks without computers** | [Carver 1986](https://files.eric.ed.gov/fulltext/ED284678.pdf) [part] | 22 children of 8–11, two courses of 25 hours. Old and small |
| Screen first or paper first? | Equal knowledge after 8 weeks. Paper first gave more self-belief and more kinds of blocks | [Hermans & Aivaloglou 2017](https://doi.org/10.1145/3137065.3137072) [quoted] | 35 children |
| Paper, then screen, at **our age** | Mixed was better than screen only | [del Olmo-Muñoz et al. 2020](https://doi.org/10.1016/j.compedu.2020.103832) [abstract] | 84 second-graders, not drawn by lot |
| Paper activities, all pooled | *g* = 1.03 | [Chen et al. 2023](https://doi.org/10.1186/s40594-023-00434-7) [abstract] | 13 studies. So large that we distrust it (Judgement) |
| Predict, run, investigate, change, make (**PRIMM**) | Better on the test than the control group | [Sentance et al. 2019](https://doi.org/10.1080/08993408.2019.1608781) [abstract], 493 pupils | **Ages 11–14.** No trial at 6–9 was found |
| **Use, change, create** | A way to order lessons, seen in projects | [Lee et al. 2011](https://doi.org/10.1145/1929887.1929902) [abstract] | Not a trial. See the reading study at 9–10 in note 29 §5.2 |
| Mixed-up lines to put in order (**Parsons**) | Half the time, no worse later | [Zhi et al. 2019](https://doi.org/10.1145/3291279.3339419) [abstract] | Block language, but not children of this age, as far as we could see |
| Blocks or text? | *g* = 0.25 for blocks, **not certain** (−0.08 to 0.57) | [Xu et al. 2019](https://doi.org/10.1080/08993408.2019.1565233) [abstract], 13 publications | Mixed ages |
| Do blocks help later text? | The lead was gone after 10 weeks of Java | [Weintrop & Wilensky 2019](https://doi.org/10.1016/j.compedu.2019.103646) [abstract] | High school |
| Pictures of what runs, things to touch | *g* = 0.44 and 0.72 | [Scherer et al. 2020](https://doi.org/10.1016/j.chb.2020.106349) [abstract], 139 interventions | Ages not looked up |

### 2.2 What goes wrong in their heads

145 pupils of 7 to 17 most often missed three things: that lines run *one after another*, that a variable holds *one value at a
time*, and that a program *waits* when it asks. Those who knew only Scratch did worse than those who knew Scratch and one more
language ([Swidan et al. 2018](https://doi.org/10.1145/3230977.3230995) [abstract]).

- **So show the machine.** Researchers call the picture in the head a *notional machine*, and advise teaching it openly
  ([Sorva 2013](https://doi.org/10.1145/2483710.2483713) [abstract], about beginners in general). For us that is the lit line and "3 av 7"
  (note 29), and *a box that holds one note* for a variable: the old note goes in the bin when a new one comes (Judgement).
- **So use two languages, not one.** Beads *and* cards on the floor *and* blocks. The idea is what stays the same.

### 2.3 A parent beside the child

| Found | Study | So |
|---|---|---|
| Pairs took longer, and a child was **less active when the partner was more able** | [Bodaker & Rosenberg-Kima 2023](https://doi.org/10.1080/15391523.2022.2036653) [abstract], 40 children, grades 4–6 | The child types and decides. The parent reads aloud |
| Staying on the task predicted learning. **Asking many questions went with learning less** | [Sheehan et al. 2019](https://doi.org/10.1016/j.compedu.2019.103601) [abstract], 31 pairs, age 4½–5 | One good question, then wait. It shows a link, not a cause |
| Parents said they coached and watched, children planned | [Govind et al. 2020](https://sites.bc.edu/devtech/wp-content/uploads/sites/181/2022/09/10645578.2020.pdf) [part], 58 families, age 5–7 | That split is natural. Keep it |
| At home a session lasted about **23 minutes**, and children tried harder blocks than at school | [Unahalekhaka & Bers 2021](https://sites.bc.edu/devtech/wp-content/uploads/sites/181/2023/10/s11423-021-10011-w.pdf) [part], 4.35 million sessions | Plan for 25 minutes. Ages were assumed, not known |

**The routine we suggest (Judgement, from Carver and PRIMM).** A card on the wall with four questions, the same for floor, beads
and screen: ***Hva skulle skje? Hva skjedde? Hvilken linje? Endre én ting.*** The Raspberry Pi Foundation gives the same advice to
teachers: read code first, take new ideas off the screen and back again ([its twelve
principles](https://www.raspberrypi.org/teach/pedagogy/)).

## 3. Which idea at which age

Three frameworks and one test. LK20 codes were read from [Udir's data](https://data.udir.no/kl06/v201906/laereplaner-lk20/MAT01-06)
on 2026-12-26 (MAT01-06, valid from 1 August 2026). England: [Teach
Computing](https://teachcomputing.org/curriculum/key-stage-2), ages counted from its "Year 1-2, age 5-7". USA: the **new**
[CSTA standards of 2026](https://csteachers.org/2026-csta-pk-12-computer-science-standards/), which list each grade with its age.

| Idea | LK20 | England | CSTA 2026 | Our guess for a strong reader (Judgement) |
|---|---|---|---|---|
| **Sequence**, exact orders | After 2nd: KM13239 «lage og følge regler og trinnvise instruksjoner i lek og spill» | 5–8 | 6–7 | 7, now |
| **Fault-finding** | – | 5–7: "create and debug simple programs" ([law](https://www.gov.uk/government/publications/national-curriculum-in-england-computing-programmes-of-study/national-curriculum-in-england-computing-programmes-of-study)) | every year from 6–7 | 7, now, as a habit |
| **Event** (when the button is pressed) | – | 7–8 | 7–8 | 7 |
| **Loop** | After 4th: KM13263 «lage algoritmer og uttrykke dem ved bruk av variabler, vilkår og løkker» | 8–9 | 7–8 | 7 with a number, 8 inside each other |
| **Place in a grid** | After 3rd: KM13252, rules in games «knyttet til koordinatsystemet» | – | – | 7 |
| **Yes/no trees**, sorting things by questions | Science after 4th: KM13817, tables and figures | 7–8 (branching databases) | – | 7 |
| **Data as numbers**, two signs | – | 11+ | – | 7 as a game, 9 as knowledge |
| **Condition** (if, else) | KM13263 | 9–10 | 8–9 | 8 |
| **Searching, sorting** | – | 11+ | – | 7 on the floor, 9–10 on paper |
| **Networks**, packets | – | 7–8 (connecting computers) | 8–9 | 7 as a game, 9 for real |
| **Variable** | KM13263 | 10–11 | 8–9 point at one, 9–10 trace it, 10–11 use it | 8 as "score", 9 for more |
| **Function** (own words) | After 6th: [KV1025](https://www.udir.no/lk20/mat01-06/kompetansemaal-og-vurdering/kv1025?lang=nob) | 11+ | not looked up | 8, as a name for a piece. Children like naming things |
| **Technical systems** | Science: after 4th KM13820 *explore*; after 7th KM13838 *make and program* | 9–11 | 7–8, input and output | 8 with a micro:bit |
| **Machines that learn** | – | – | 7–8 see what training data is; 10–11 train one | 7 with cards, 9–10 with a tool |

- **The word *programmere* is not in the maths goals until after 5th grade** (KM13272), nor in science until after 7th. Confirms note
  29. A text language comes in the elective subject *programmering* (KM3204, [PRG01-02](https://data.udir.no/kl06/v201906/laereplaner-lk20/PRG01-02)).
- **The frameworks disagree** on binary. [K12CS](https://k12cs.org/framework-statements-by-progression/) saves "the explicit understanding
  of 'bits'" for after 2nd grade. CS Unplugged has binary lessons for 5 to 7. So: play it, do not test it.
- **How hard each idea is:** of 172 second-graders in Greece, 77 % right on sequences, 53 % on loops, 36 % on conditions. In third
  grade 83, 68 and 46 % ([Vourletsis 2026](https://doi.org/10.3390/educsci16040604) [part]). They had not all been taught.
- **Bebras** is short logic puzzles about computing, in an age group for 6 to 8 ([UK](https://www.bebras.uk/index.php?action=content&id=121)).
  A 12-week course with them improved some skills in primary school ([Zapata-Cáceres et al. 2024](https://doi.org/10.1007/s10639-023-12441-w)
  [abstract]). **The Norwegian site is gone:** bebras.no did not answer, and [Lær Kidsa
  Koding](https://github.com/kodeklubben/oppgaver/issues/1725) says it no longer exists. The name we found is only **Bebras**;
  "Beverdugga" was found nowhere. **Reuse:** no one licence covers all. The [UK booklet of 2015](https://www.curriculumonline.ie/getmedia/9c84edf3-3bef-421d-8c7b-f8682d6ffe8e/ukbebras2015-answers_1.pdf)
  says CC BY-NC-SA 3.0: fine to print at home, not to put into our MIT code.

## 4. Libraries and tools

**Worth having.** "nb" = bokmål. All repositories were looked up on 2026-12-26.

| Tool, age | What it truly teaches | Licence | Bokmål | No internet, own server | Touch, keys, trackers |
|---|---|---|---|---|---|
| **[CS Unplugged](https://github.com/unplugged-fellowship/cs-unplugged)**, 5–14 | Binary, search, sorting networks, error codes, exact orders | Text and pictures CC BY-SA 4.0, code MIT | No [code] | **Copy the repository: the site is closed until about 5 January 2027.** Lessons are Markdown | Paper, tape, string |
| **[Lær Kidsa Koding](https://oppgaver.kidsakoder.no/)**, all | Scratch 61 lessons, micro:bit 67, Python 40, no computer 9 | Lesson page says CC BY-SA 4.0; a few say otherwise in `lesson.yml`; no licence file | **Yes, written in it** | Yes, Markdown in [a repository](https://github.com/kodeklubben/oppgaver), changed 2026-12-06 | Reading |
| **[Blockly Games](https://github.com/blockly-games/blockly-games/wiki/Offline)**, about 7–10 | Sequence, loop, condition, function (in the music game) | Apache-2.0 | 260 of 260 texts [code] | **[tried] Yes.** A folder of 7 MB, nothing called out | A block was dragged with a mouse and Run tapped by touch [tried]. Last change 2024 |
| **Scratch 3**, [8+](https://play.google.com/store/apps/details?id=org.scratch&hl=en&gl=NO) | Events, things at the same time, variables | Code [AGPL-3.0](https://github.com/scratchfoundation/scratch-editor); name and cat are trademarks | All ordinary blocks [code] | See below | Android tablet app: "work offline" [store] |
| **[MakeCode for micro:bit](https://makecode.microbit.org/)**, 8+ | Events, input and output, radio, sensors | [MIT](https://github.com/microsoft/pxt-microbit/blob/master/LICENSE.txt); the offline app has Microsoft's own terms | Yes, 504 texts for the core blocks [code] | Offline app for **Windows and Mac only**. For Linux: [static files](https://makecode.com/cli/staticpkg) you build [docs, not tried] | [Telemetry](https://makecode.com/telemetry) on the website |
| **[Hedy](https://github.com/hedyorg/hedy)**, 10–15 says its guide, and 3rd-grade reading | From one line to real Python, a few new rules per level | EUPL-1.2 | **29 code words**, the central ones [[code](https://github.com/hedyorg/hedylang/blob/main/src/hedy/data/keywords/nb_NO.yaml)]. Colours, `play`, `def` and `return` only in English; English works for all. Lessons: 50 of 225, none on levels 12–15 | Yes: one machine serves the others, 101 MB for Ubuntu, 2026-12-20 [docs, not run] | Typing. Its ready-made teacher login has a known password: change it |
| **[Sonic Pi](https://github.com/sonic-pi-net/sonic-pi)**, 9+ (Judgement) | Loops, several things at once, functions, by ear | [AGPL-3.0](https://github.com/sonic-pi-net/sonic-pi/blob/dev/LICENSE.md) as a whole, much of the desktop code MIT | Mostly not: 909 of 1,083 web texts missing | **New: a web edition of plain files**, 25 MB plus 35 MB of sounds; build with `--assets local` and its own engine [docs, not tried] | Typing, English words |
| **[Snap!](https://github.com/jmoenig/Snap)**, 10+ | Scratch with real functions and lists | AGPL-3.0 | Main blocks yes [tried]; 643 of 1,374 texts empty | **[tried] Yes**, 3 MB for the core files | **Calls a tracker (Matomo) and its login server at start.** Runs without. Take the lines out |
| **[TIC-80](https://github.com/nesbox/TIC-80)**, 10+ | A whole small game: code, pictures, sound | MIT | No | **[tried] Starts**, 11 MB | Keys. Android file too |
| **[Thonny](https://github.com/thonny/thonny)**, 10+ | Python, and it *shows* each step | MIT | Mostly: 130 of 469 missing | A Linux program | Mouse and keys |

- **Scratch on our own server** is not just a folder. Pictures and sounds in its library come from Scratch's own host unless another
  is set [[code](https://github.com/scratchfoundation/scratch-editor/blob/develop/packages/scratch-gui/src/lib/legacy-library-asset-url.ts)].
  Easier: **[TurboWarp Desktop](https://desktop.turbowarp.org/)**, "better offline editor for Scratch 3", GPL-3.0, with Linux packages
  (v1.17.1, 2026-10-30), and it packs a finished game as one HTML file [store]. Not tried.
- **[Teach Computing](https://teachcomputing.org/curriculum/key-stage-1)**: full lesson plans, Open Government Licence v3 (read in a
  unit guide). In English and for a class of 30, but the best *order* to follow.
- **[Raspberry Pi Foundation projects](https://www.raspberrypi.org/creative-commons/)**: CC BY-SA. Few in Norwegian: their repositories
  gave 32 hits, mostly help snippets, and [Rockeband](https://github.com/raspberrypilearning/rock-band) (2018 pictures).
- **[micro:bit CreateAI](https://github.com/microbit-foundation/ml-trainer)**: train a model on your own movements. MIT, 2026-12-22. No
  Norwegian file. Needs a micro:bit.

**Looked at, and left:**

| | Why |
|---|---|
| ScratchJr, Bee-Bot, Cubetto, Lightbot | Note 29 stands. ScratchJr has Norwegian, but uses pictures where this child can read. Bee-Bot is [£67.99 before VAT](https://www.tts-group.co.uk/bee-bot-programmable-floor-robot/1015268.html); a parent as robot is free and funnier |
| MakeCode **Arcade** | Tempting with gamepads. [No Norwegian](https://github.com/microsoft/pxt-arcade/blob/master/pxtarget.json) in its language list. Later |
| Music Blocks, Turtle Blocks | AGPL-3.0. The bokmål file has 2,194 of 2,241 texts untranslated [code] |
| Strudel (Tidal in the browser) | AGPL-3.0, now on [Codeberg](https://codeberg.org/uzu/strudel). Sounds come from the net, and the notation is terse. For the parent |
| Human Resource Machine | A very good puzzle about how a processor works. In Norwegian, on Linux, [54.45 kr](https://store.steampowered.com/app/375820/). At 10 (Judgement) |
| PICO-8 ([$14.99](https://www.lexaloffle.com/pico-8.php)), Pyxel (MIT), p5.js (LGPL-2.1) | English text languages. TIC-80 does the same job for free |
| NandGame, nand2tetris | A computer from switches. The parent's own fun |
| Code.org, Exercism | Web services, and our laptops have no internet. Not examined closely |

**Note on our public repository:** CC BY-SA text cannot become MIT. Keep borrowed lessons in a folder of their own with their
licence, or write our own words from the idea (Judgement).

## 5. What we can build together

Times with **CSU** are CS Unplugged's own lesson lengths. The others are Judgement. ★ = works at 7. ☆ = works at 8 to 9 with help.
P = mostly the parent's project.

| # | Project | Idea | When | Verdict |
|---|---|---|---|---|
| 1 | Robotforelderen | Sequence, faults | First weekend | ★ |
| 2 | Navnearmbåndet | Letters as two signs | Week 2 | ★ |
| 3 | Tryllekunsten | Finding an error | Week 3 | ★ |
| 4 | Sorteringsgulvet | Sorting, at the same time | Month 2 | ★ |
| 5 | Papirnettet | Packets, addresses | Month 2 | ★ |
| 6 | **Lysspråket** | A language, and what reads it | Month 3 | ★ design, P machine |
| 7 | Sangkoden | Loop, own words | Month 4 | ★ if we build it |
| 8 | Gjettemaskinen | Yes/no tree, then learning from examples | Month 5 | ★ cards, ☆ machine |
| 9 | Knappen | Event, input and output | Month 6 | ☆ |
| 10 | Spill til familiens hylle | Events, conditions, score | Month 6–9 | ☆ |
| 11 | Min egen side | Text that a browser reads | Month 9 | ☆ |
| 12 | Værstasjonen | Measuring, data over time | After a year | ☆ sender, P the rest |

**1. Robotforelderen.** *Child:* writes orders on cards (*fram, snu, plukk*), hunts for the fault. *Parent:* is a stupid robot who
does exactly what is said; tape a grid of 5 × 5. *Then:* a card *gjenta 3*. *Time:* 30 min (CSU
[Rescue Mission](https://github.com/unplugged-fellowship/cs-unplugged/blob/develop/csunplugged/topics/content/en/kidbots/lessons/rescue-mission.md), 5–7).
*Variant:* the [sandwich robot](https://oppgaver.kidsakoder.no/uten_datamaskin), in Norwegian. *Show:* somebody else runs the cards, and the robot arrives.

**2. Navnearmbåndet.** *Child:* turns the letters of a name into rows of five beads, light or dark, and threads them. *Parent:*
five cards with 16, 8, 4, 2, 1 dots. Five beads give 32 signs, enough for 29 letters, also Æ, Ø and Å. *Time:* 45 min for the code (CSU,
5–7), an evening of beading. *Show:* a bracelet only the family can read. *Next:* a wheel for
[Cæsar's code](https://github.com/kodeklubben/oppgaver/blob/master/src/python/hemmelige_koder/hemmelige_koder.md), and breaking one without the key.

**3. Tryllekunsten.** *Child:* somebody lays 5 × 5 two-coloured cards; the child adds one row and one column "to make it harder",
looks away, one card is turned, and the child finds it. The secret: the added cards make every row and column *even*. *Parent:* cuts 36
cards. *Time:* 30 min (CSU Parity Magic, 5–7), a week of practice. *Show:* a real magic trick, with a true reason. *At 8–9:* the last
digit of a barcode does the same job ([GS1](https://www.gs1.org/services/how-calculate-check-digit-manually): times 3, times 1, add up). Check the milk by hand. **A QR
code is too much** to decode by hand at this age (Judgement).

**4. Sorteringsgulvet.** *Child:* chooses what to sort (numbers, names, soft toys by weight), walks it, draws an own network and tests
if it always works. *Parent:* tapes a network for six. *Time:* 45 min (CSU, 5–7). Fewer than six people: counters on a table, says CSU, "much
less engaging". *Show:* guests walk in, and come out in order.

**5. Papirnettet.** *Child:* cuts a drawing in eight, numbers the pieces, writes *til* and *fra*, sends them by different ways. *Parent:* strings
between rooms, family members as routers, one of whom **loses a piece**. *Idea:* what must the receiver say then? *Time:* 1 hour. *Show:* the
drawing arrives whole. *Then:* look at the real box in the hall, and pull out a cable.

**6. Lysspråket.** *Child:* decides the words (*solnedgang, bølge, hvisk*), what each does and in which order, and writes programs on paper
first. Finds out that the machine only knows the words it was given. *Parent:* a small reader on the server. **The safe limits of note
29 §8 are held by the server, never by the language**: 4 s between changes, 50 % at most, no flashing. *Idea:* a program is text, and
another program reads it; a name for a piece; an unknown word. *Time:* one afternoon to design, a parent's weekend, then changes for
months. *Show:* a word of the child's own that changes the room.

**7. Sangkoden.** Note 29 §3.6, unchanged: lines of notes, a repeat, a named refrain. *Child:* plays a line on the pads or keys, names it, orders the
pieces. *Parent:* builds it in Platebunken. *Until then:* the music game in Blockly Games lays Fader Jakob with functions, in bokmål [tried].
*Show:* the song on the speaker in the living room.

**8. Gjettemaskinen.** *Child:* sorts twelve animals with yes/no questions into a tree, and a guest is guessed. *Then the other way:* show
ten drawn cats and dogs, let a grown-up who "knows nothing" find the rule from examples only, then give a strange cat. *Idea:* rules we
write, against rules found in examples; bad examples give bad guesses. *Parent:* cards. *Time:* 1 hour each. *At 9–10:* CreateAI with a micro:bit on the
wrist: *hopper, går, står*. *Show:* a machine that guesses wrong, and the child knows why.

**9. Knappen.** *Child:* programs a micro:bit: press A, show a heart, send by radio. *Parent:* a second micro:bit in the server's USB port, which gives text at
115,200 baud ([docs](https://makecode.microbit.org/device/serial)), and a small receiver. *Idea:* event, sender and receiver. *Time:* 1 hour, and an evening for the parent.
*Parts:* two micro:bits, 839.80 kr. *Show:* the button in the bedroom makes a sound in the kitchen. The server decides what a button may do.

**10. Spill til familiens hylle.** *Child:* everything in the game: figures, rules, what gives points. Starts from a lesson such as *Soloball* or
*Labyrint* at Lær Kidsa Koding, and changes it. *Parent:* packs it to one HTML file and puts it on a shelf; answers questions, does not type. *Time:* 6 to 10
sessions. *Show:* the family plays it, and somebody asks for a new level.

**11. Min egen side.** *Child:* writes a page in plain HTML, five tags: heading, text, picture, list, link. *Parent:* a folder on the
server and an address that works only at home. *Idea:* a page is text; my machine asks, the server answers. *Time:* 2 hours. *Show:* it opens on
every screen in the house. England places web pages at [10–11](https://teachcomputing.org/curriculum/key-stage-2/creating-media-web-page-creation), so go gently.

**12. Værstasjonen.** *Child:* decides where it stands, how often it measures, and what to ask («*er det kaldest rett før sola står opp?*»); programs the sender; guesses the curve before it is
shown. *Parent:* box, power, storage, the graph. *Honest:* the server half is grown-up work, and the child will not miss it. *Time:* a weekend, then weeks. *Show:* a curve with the child's guess drawn beside it.

**Leave for later or for the parent:** a sensor network, a robot arm, a neuron by hand, a computer from switches, Python for home automation.

## 6. What may be expected

Two sessions of 25 minutes a week is about 3½ hours a month, 20 in half a year, 40 in a year. The first-graders in §2.1 had 8 hours. The Logo children
had 24. Hours are the honest measure, not months. The milestones are Judgement, built on §2 and §3.

| After | Likely | Possible | Not expected |
|---|---|---|---|
| **1 month** (3–4 h) | Writes an exact sequence of 5–10 steps, laughs at the fault and finds it. Changes a number in a program and says what will happen | Uses *gjenta* without being asked | A program from an empty page |
| **6 months** (20 h) | Reads a ten-line program aloud and is mostly right. Uses a loop on something of their own. Follows the four questions with help | Repeat inside repeat. Events | Sound use of *hvis … ellers* |
| **1 year** (40 h) | Three or four finished things that others have used. Finds a fault alone. Explains one idea (a bit, a packet) to a guest | Conditions; a score that counts; a small game | A variable used freely; typing code without a mistake |
| **2 years** (80 h) | Plans a small project, splits it in parts, makes most of it. LK20's goal after 4th grade is well within reach in blocks | Short text programs in Hedy or Python. A micro:bit project of their own | "Knows programming". General cleverness: the best trials do not promise it |

**Signs that it goes well:** they say *vent, jeg vet hva det er*. They ask "what if". They show it to somebody. They drop your idea for a better one.

**Signs that it is too much (Judgement; no study gave us a list):** the parent has the mouse; changes made at random and Kjør pressed again and
again; "is it right?" more often than "look!"; it only happens when the parent asks. **Then** go back to the floor, make it
smaller, or leave it for a month. Two good evenings a month beat eight tired ones.

## 7. Recommendation

**Start with these, in this order:**

1. **Robotforelderen**, this weekend, with the card of four questions on the wall.
2. **Perlekoden**, which is already built: turn it on. The child guesses the row before Kjør. **Blockly Games** as a second language beside it.
3. **Three CS Unplugged evenings:** the bracelet, the magic trick, the sorting floor. Copy the repository first, since the site is closed.
4. **Lysspråket** when the child wants words of their own.
5. **micro:bit**, when they ask what is inside things, at about 8. Then **Scratch** (TurboWarp Desktop) for a game to the family's shelf.
6. **Hedy** with its Norwegian code words, about 8 or 9, as the step to text. Levels 1–4 are the test: if typing hurts, wait half a year.

**What Platebunken should build:**

| | Smallest first version | Size | Why |
|---|---|---|---|
| **First: «Hva skjer nå?» in Perlekoden** | Before Kjør, tap the beads you think row 1 will get. Kjør lays the real row beside it. No score, can be skipped. Three new cards *to mend*, with the four questions | S | Reading before writing and taught fault-finding have the best evidence we found, though at 8 to 14 years. Note 33 found the same for guessing at 6 to 9 |
| **Second: Lysspråket** | Three words of the child's own, each one or two steps; the page draws the lamps. Then the server plays it within Fest's limits | M | We found no such product. The line editor (`programliste.ts`) and the light limits (`roomLight.ts`) exist [code] |
| **Third: Familiens hylle** | A folder on the server with one HTML file per game and a tile on the wall. The parent puts it there | S | A maker needs players |
| **Not** | Our own Scratch, our own micro:bit editor, badges, a course with levels | – | They exist, or they spoil it (note 04) |

**Buy**

| What | Price | When |
|---|---|---|
| Tape, card, string, two colours of beads | – | Now |
| Two **micro:bit v2 Go** (battery holder and batteries included; check that a Micro-USB cable is) | [419.90 kr each at Kjell](https://www.kjell.com/no/produkter/elektro-og-verktoy/utviklerkit/microbit/microbit-bbc-microbit-v2-go-p88075), in stock 2026-12-26. Two, because one cannot talk to anyone | After project 6. The maker says [ages 8+](https://microbit.org/get-started/what-is-the-microbit/) |
| Human Resource Machine | 54.45 kr | At about 10 |

**Leave alone, and why:** floor robots (a parent does it better); a subscription course (the interest is in *making*); chat robots that write the code
(the reading and mending *is* the learning, Judgement); several tools at once. Two at a time is enough.

**Where this confirms, corrects or goes beyond note 29:** *confirms* words not icons, change-mend-make, and that coding teaches coding. *Corrects*: Hedy's
Norwegian covers the central code words, not the lessons; a small language in *text* is worth a try earlier than we thought, with words from the shelf first. *Beyond*:
fault-finding taught on purpose, the parent's role, work without a screen, and the 2026 standards.

## 8. What we could not establish

- **No study** of a child of about 7 learning with a parent at home over a year. Nothing on lights, strings or barcodes as lessons at home beyond the lesson plans. No trial of PRIMM below 11.
- **Montuori 2024 and Hermans 2017** were seen only as quoted; the publishers' pages refused our reader. Abstracts can hide a lot.
- **Not run by us:** Hedy's home edition, MakeCode as static files, Sonic Pi's web edition, TurboWarp Desktop, Scratch's tablet app, CreateAI. Whether the two laptops
  can put a program on a micro:bit from the locked browser is unknown. A parent can do it from another machine meanwhile.
- **Touch** on the real laptop and tablet: only a simulated screen of 1280 × 800 was used. Dragging blocks with a finger is not confirmed.
- **Which Lær Kidsa Koding lessons** have another licence than CC BY-SA. Read `lesson.yml` for each before copying.
- **Bebras** tasks in Norwegian: whether they live on at another address. **Cubetto's** price from the maker, and any Norwegian price for Bee-Bot.
- **Not examined at all:** Advent of Code-like puzzles, Processing for Java, Swift Playgrounds, and any paid course.
- The names of the projects, and all Norwegian wording here, have not been tried on a child.
