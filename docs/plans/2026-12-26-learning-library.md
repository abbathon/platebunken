# A library that follows the school week, and learning to code together

Plan, 2026-12-26. Nothing here is built. It stands on four notes from the same day: PhET (34), Norwegian sources (35), open
sources (36), computer science (37). The owner asked for *"a library we can utilize and adjust to her weekly schedule from school"*
and for *"actually learning computer science, and coding"*. Sizes: **S** a small release, **M** a larger one.

## 1. The idea in five lines

1. No ready library fits. There is good free *material*: words, articles, films, stories, simulations. We fetch it, tag it and show it in our own pages.
2. The app reads the weekly plan already, and a parent confirms the week in /admin. **The library is a few more ticks on that page.**
3. A small table of our own says which topic word leads to what. The curriculum gives a label for the parent, never the search:
   by machine it found the right aim for 14 of 35 typical lines (note 35 §2.3).
4. She sees one row, **Ukas hylle**: three to five things for this week, and nothing where nothing fits.
5. Coding is learned beside a parent, mostly off the screen at first. The app helps; it does not teach the course.

## 2. A week, as an example (made up)

| The plan says | Ukas hylle offers |
|---|---|
| Norsk: øveord *hytte, kjøkken, skøyter* | The words in the spelling game, now with what each one means |
| Naturfag: vann og is | One short article, *Is*. Glasset, with the ice. Film from NRK Skole, if one fits |
| Engelsk: animals | Twelve picture words, and one story in both languages |
| Matematikk: 3- og 4-gangen | The tables in Regnestjerner, as today |
| Kroppsøving: ski | Nothing. That is right |

## 3. How it hangs together

- **The table** (in the repo): `{ words, subject, things }`, for example *vann, is, fordampe* → naturfag → Glasset, the article *Is*. We start with the
  topics of the first weeks and add as plans come. No match: the app searches Lille norske leksikon and marks the hit as a guess.
- **The list** (on the server, outside the repo): one line for each thing: subject, tags, language, minutes, licence, author, source, files (note 36 §2).
- **Fetched when the parent ticks it.** From then on it works with no internet, on the laptop and in the tablet's flight mode. Slowly, one file at a time.
- **Licences:** much of it may be used at home but not published. So the public repo holds scripts and our own words, never their files. Credit stands beside each thing.
- **Rules as before:** off until ticked in /admin, bedtime holds, no stars for reading, no log of what she reads, a finger or the keys.

## 4. What to build, in order

| # | Release | What | Size | Needs from the owner |
|---|---|---|---|---|
| 1 | **Ukas hylle** | The table, the ticks, the row. Ordbøkene for the week's words, one article from Lille norske leksikon, our own games | M | A yes to two new addresses the server asks |
| 2 | **Hva skjer nå?** in Perlekoden | She taps what row 1 will be before Kjør. Three programs to mend | S | – |
| 3 | **Prøv selv** | Six PhET simulations in bokmål, each with one question and one thing to do for real | M | A folder on the server: a compose change |
| 4 | **To språk** | The storybooks in bokmål and English, a tap on a sentence shows the other. The picture words | M | The same folder. Somebody listens to the voices first |
| 5 | **Lysspråket** | Her own words for her lights. The server holds the limits: slow, half strength, no flashing | M | Her light, and an afternoon with her to choose the words |
| 6 | **Familiens hylle** | Games she has made, one tile each | S | – |
| – | Later, if 1 is used | NRK Skole films, four homes from Dollar Street, picture of the week, word problems | S each | – |

**Glasset** goes its own way beside this, and is one of the things on the shelf. **1 first**, so that it is there when school starts again in January, and
because it is the only one that tells us whether the idea holds. Each release waits for its own word.

**How we know:** two weeks of number 1. Is something on the shelf opened without being asked? If not, stop, and keep the words in the spelling game.

## 5. Together, away from the screen

The best lead in the research (note 37 §2, small studies, mostly older children): **finding faults must be taught on purpose**, reading comes before writing, and the grown-up keeps
the hands off the keys. Four questions on a card on the wall: *Hva skulle skje? Hva skjedde? Hvor ble det feil? Hva prøver vi?*

| When | What | She learns | You prepare |
|---|---|---|---|
| **This weekend** | **Robotforelderen:** she writes the orders on cards, you do exactly what they say | Order, and hunting the fault | Tape on the floor, 30 minutes |
| January | **Navnearmbåndet:** a name in beads, light and dark | Letters as two signs | Five cards with dots |
| | **Tryllekunsten:** she finds the card that was turned | Finding an error by even numbers | 36 two-coloured cards |
| February | **Sorteringsgulvet** and **Papirnettet** | Sorting; packets that get lost | Tape, string, the family |
| Spring | **Lysspråket** | A program is text, and another program reads it | A weekend at the server |
| Autumn | **Knappen:** a micro:bit in the bedroom rings in the kitchen | Event, sender, receiver | Two micro:bits, about 840 kr. The maker says from 8 years |
| About 8 to 9 | A game for the family's shelf, a page of her own at home, then Hedy, which is typed | Conditions, score, text code | Answers, and no typing |

**After a year** of two short sessions a week (about 40 hours): three or four finished things that others have used, and she finds a fault alone. Do not expect free use of variables, nor that it
makes her better at everything: the best trials do not promise that. **Too much** is when you have the mouse, or when it only happens because you ask.

## 6. What the owner decides

| Question | My advice |
|---|---|
| Number 1 first? | Yes, ready for the first plan in January |
| May the server ask Ordbøkene and Lille norske leksikon? | Yes. Only the topic word is sent, never anything about her |
| PhET ourselves, not the app for 10 kr? | Yes. Norwegian is not among the app's languages |
| A folder on the server for the files? | Yes, one for all of it, when number 3 comes |
| Buy anything now? | No. Tape, card, string and beads |

## 7. What may go wrong

- **It smells of homework.** Then she will not open it. So few things, her choice, and never a list to finish.
- **Poor hits.** An encyclopedia for all ages has articles that are not for a child. A parent's tick stands between.
- **The tablet.** 2 GB of memory, and none of this is tried on it. Try one of each kind there before building the rest.
- **Their addresses change.** What is fetched stays; the script says when it cannot fetch.
- **Lille norske leksikon's terms** for a copy at home are our reading of the law (note 35 §3.2). An e-mail to them would settle it; the owner sends it, if wanted.
