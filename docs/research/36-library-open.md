# A library for the school week: international open sources

Researched 2026-12-26 from the projects' own pages, repositories, licence files and open APIs. Norwegian sources are in 35, PhET in 34,
computer science and coding in 37. This note builds on 28–30 (our own games) and 32 (flight mode), and does not repeat them.

**The reader:** a strong reader of bokmål, about 7, learning English. **The frame:** the home server fetches and keeps; the laptops and the
tablet never reach the internet. No accounts, no ads. The repo is public and MIT, so GPL and NC material may lie on the server but never in the repo.

Markers: **[seen]** = opened here in a headless browser from a plain static server, with every outside address blocked. **[counted]** = from the
project's own file or API today. **[states]** = only what the owner's page says. **Judgement** = our own reasoning. Nothing was tried with a child, on
the tablet or on the laptops. **Short of time:** §1 and §5.

## 1. The short version

1. **There is no ready library that fits the week in bokmål.** The big ones are English, or too old, or not allowed to be copied. What exists is
   good *material*: stories with sound, photos, words, drawings, a few activities. Fetch it, tag it, and show it in our own pages.
2. **Best find: Barnebøker for Norge.** 40 stories, each in bokmål **and** English, with a voice for every page. Norsk and engelsk in one. §3.1.
3. **Second: picture words made by joining open lists.** 127 beginner words in English already have a picture and a bokmål name. MIT and free data, so it may
   live in the repo. §3.2.
4. **Third: Dollar Street.** Photos from 454 homes sorted by income, topic names in Norwegian, CC BY. Good for samfunnsfag, and the only thing found for KRLE. §3.3.
5. **GCompris is out.** Its bokmål is **0.1 %** translated (5 of 4,341 strings), and there is no web version. §4.
6. **Format: a small JSON list of our own.** H5P runs fine offline, but the free H5P sets we found are plain quizzes. §2.
7. **Left empty on purpose:** kroppsøving and mat og helse. KRLE and matematikk are thin. §6.

## 2. Which format?

| Format | What it is | What it costs us | Verdict |
|---|---|---|---|
| **Our own JSON list** | One line per item: subject, tags in bokmål, language, level, minutes, licence, author, source, files | A day of schema and one importer per source (Judgement) | **Yes.** The week plan needs tags, and no outside format has ours |
| **H5P** | A zip with content and its small programs. MIT code: "H5P tries to use the MIT license wherever possible" ([licensing](https://h5p.org/licensing)) | [h5p-standalone](https://github.com/tunapanda/h5p-standalone) 3.8.2, MIT, 1.3 MB, no CMS. Two sample files (1.1 MB each) ran **[seen]** | **Keep the door open.** Add the player the day a file is worth it |
| **ZIM** | A whole website in one file ([catalogue](https://library.kiwix.org/)) | A second service, [kiwix-serve](https://github.com/kiwix/kiwix-tools), GPL-3.0; or [node-libzim](https://github.com/openzim/node-libzim), GPL-3.0, so not inside our MIT code without thought | Only if we want an encyclopedia, §4 |
| **QTI 3** | A test format. There is an MIT [player](https://github.com/amp-up-io/qti3-item-player) | A player, and nothing to play: we met no open QTI set for this age, but did not search widely | No |
| **xAPI** | Not content. A way to *log* what a learner did ([spec](https://github.com/adlnet/xAPI-Spec)) | A log of a child, which we do not want | No |

- **H5P in bokmål [counted]:** 17 of the 17 content types whose repo we could read have a file `language/nb.json`, for example
  [memory game](https://github.com/h5p/h5p-memory-game/blob/master/language/nb.json). But button texts are saved *inside* each file: GDL's bokmål sets still say "Next question".
- **H5P content licence:** h5p.org's own is CC BY 4.0 "unless anything else is specified" ([page](https://h5p.org/licensing)). Every other file has its own.

**What a line in our list could look like** (made-up example):

```json
{ "id": "gsb-0110", "subjects": ["norsk", "engelsk", "naturfag"], "tags": ["trær", "natur", "Kenya"], "lang": ["nb", "en"],
  "level": 3, "kind": "story", "minutes": 8, "licence": "…", "by": "…", "source": "https://barneboker.no/stories/nb/0110/" }
```

**Matching the week (Judgement):** the plan gives a subject and a topic line such as «Vinter» or «Tid». Match on subject first, then on tags and close words; a parent
ticks what is shown. When nothing matches, show nothing for that subject. A poor match every week teaches the child that the page is noise.

## 3. Worth having

### 3.1 Barnebøker for Norge (Global Storybooks): norsk, engelsk

40 stories from African Storybook, retold in many languages. [Site](https://barneboker.no/), [source](https://github.com/global-asp/storybooks-norge).

| | |
|---|---|
| Level [counted] | Level 1: 15, level 2: 11, level 3: 8, level 4: 4, level 5: 2. For her: level 3–5 in bokmål, level 1–3 in English (Judgement) |
| Languages [counted] | All 40 in bokmål and English, both with a sound file for each page. Nynorsk, Sámi and 20+ others too |
| Licence, content | The story pages say **CC BY for 29 and CC BY-NC for 11** [counted]. The [download page](https://barneboker.no/downloads/) says the same: "enten CC BY eller CC BY-NC" |
| Licence, code | [MIT](https://github.com/global-asp/storybooks-norge/blob/master/LICENSE) |
| Size [counted] | Bokmål sound 79 MB, pictures 23 MB. English sound as [one zip](https://github.com/global-asp/gsn-audio/releases), 80 MB. All bokmål PDFs 30 MB |
| Offline | **[seen]:** the story «Hvor er katten min?» ran from our own folder, 1.3 MB, after the addresses were rewritten. Two outside calls were left: a Google font and a licence badge. Remove both |
| Touch and keys | Ordinary page with big buttons; the language switch is a button. No tracker found in the source [counted] |

- **Trap:** the bokmål sound is not in the zips. It lies on `media.berattelser.se`. **Fetch it slowly:** after about 600 quick size checks from us that
  server stopped answering for some minutes. At 11:05 it answered again. One file at a time, with a pause, and once only.
- An older set of **19 bokmål stories with sound** is on [GitHub](https://github.com/global-asp/gasp-audio/tree/master/no), 26 MB [counted]. That is what the test used.
- Better than the site's own page: draw the text ourselves, and let a tap on a sentence show it in the other language.
- **More of the same:** the sister site [LIDA fortellinger](https://lidastories.net/norge/) has 30, but for "ungdommer og voksne". Leave it.

### 3.2 Picture words: engelsk, norsk

Nothing to download as an activity. Three open lists fit together, and we draw the cards.

| Part | What it gives | Licence |
|---|---|---|
| [CEFR-J word list](https://github.com/openlanguageprofiles/olp-en-cefrj) | 7,799 English words with a level; 1,164 rows are A1 [counted] | "can be used for research and commercial purposes with no charge, provided that you cite the dataset properly" |
| [CLDR, Norwegian](https://github.com/unicode-org/cldr-json/tree/main/cldr-json/cldr-annotations-full/annotations/no) | Bokmål names for 1,975 emoji [counted] | [Unicode License v3](https://github.com/unicode-org/cldr-json/blob/main/LICENSE) |
| [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) | The pictures as SVG; the flat horse is 3.7 kB | [MIT](https://github.com/microsoft/fluentui-emoji/blob/main/LICENSE) |
| [OpenMoji](https://github.com/hfg-gmuend/openmoji) | 4,572 drawings in one style, an alternative | [CC BY-SA 4.0](https://github.com/hfg-gmuend/openmoji/blob/master/LICENSE.txt), server only |
| [ARASAAC](https://arasaac.org/) | 13,947 pictograms, but only **2,592 have a bokmål word** [counted, [API](https://api.arasaac.org/api/pictograms/nb/search/hest)] | CC BY-NC-SA, says a search extract of [their terms](https://arasaac.org/terms-of-use); the page itself did not open for us. Server only |

- **127 A1 words have a picture and a bokmål name with no work at all** [counted]: airplane–fly, bear–bjørn, butterfly–sommerfugl. A few names are off (chicken–høne), so read
  the list once. The rest needs a hand-made join.
- **Sound:** none of these has a voice. The stories in 3.1 do.
- **[Tatoeba](https://tatoeba.org/en/downloads):** 18,899 bokmål sentences and 15,202 links to English [counted], [CC BY 2.0 FR](https://tatoeba.org/en/downloads). Not made for children: in twelve drawn at random, one was about
  killing. Use only by hand.
- **[Quick, Draw!](https://github.com/googlecreativelab/quickdraw-dataset)** is the fun one: 50 million doodles of 345 English words, stored as strokes, so the drawing can grow on the
  screen while she guesses the word. **CC BY 4.0.** 99 of the words are A1 [counted]. Plain text in one file per word (cat is 77 MB; the first 60 kB held usable drawings). They
  warn that it "may still contain inappropriate content", so an adult picks about 20 drawings for each word.

### 3.3 Dollar Street: samfunnsfag, KRLE

Families all over the world photographed their homes, sorted by income. [Site in Norwegian](https://www.gapminder.org/dollar-street?lng=no).

- **454 homes** in the API; 201 topics with Norwegian names, such as «Barnerom», «Bestikk», «Bære vann» [counted]. The names are stiff («Front dør nøkkel»), so write our own for the ones we use.
- **Licence:** "Licensed by Creative Commons license 4.0, you are free to reuse, edit and share the images" ([about](https://www.gapminder.org/dollar-street/about)); Gapminder's
  [material page](https://www.gapminder.org/free-material/) says CC BY 4.0 and gives the credit line.
- **How:** an open API without a key ([beds](https://api.dollarstreet.org/v1/search/families?topic=beds&lng=en&pageSize=2&min=25&max=20000)) that answered. It is the site's own, not documented. One photo is 17 kB at 360 px
  and 44 kB at 640 px, so 20 topics from 40 homes is about 35 MB.
- **KRLE:** the topic `worship-places` has **100 photos from 29 countries** [counted]: the small altars and prayer corners people have at home. Real homes, no preaching.
- **Pick the topics by hand.** The list also has alcohol, smoking and medicine. Many homes are very poor. That is the point, and a reason to look together.
- **In use:** two homes side by side, "same thing, another place"; guess the country on our own globe; sort five beds by income. Our page, our words.

### 3.4 Sugarizer: naturfag, matematikk

Learning activities in plain HTML and JS, [Apache-2.0](https://github.com/llaske/sugarizer/blob/dev/docs/licenses.md) except four we do not need. **No Norwegian at all:** ar, de, en, es, fr, ibo, ja, pl, pt, yor.

| Activity | What it is | Offline | To translate | Size |
|---|---|---|---|---|
| **FoodChain** | Sort animals by what they eat; build the chain; 20 levels. Voice in English | **[seen]** | 109 strings, and the voice | 9 MB |
| **Constellation** | A true map of the sky for the time and place, with planets | **[seen]** | 50 strings, and the star pictures' names | 1.4 MB |
| **Tangram** | Lay seven pieces to fill a shape | **[seen]** loaded | 299 strings | 1.7 MB |
| **Planets**, **Moon** | The planets in 3D; tonight's moon | **[seen]** | 48 strings (Planets) | 6.5 / 1.3 MB |
| **HumanBody** | A body to turn, with skeleton and organs | Partly: it also asked `dev.sugarizer.org` | 118 strings | 31 MB, 3D |

- **Trap:** opened alone, an activity jumps back to Sugarizer's front page. It ran when we put a made-up `sugar_settings` in the browser's storage and `?a=…&n=…` in the address.
- **Trap, rights:** FoodChain's animal drawings are credited to Art4Apps, and that address now shows a casino. The program is Apache-2.0; **the rights to the drawings could not be checked**.
  Constellation is built on [VirtualSky](https://github.com/slowe/VirtualSky), which has no licence file. [d3-celestial](https://github.com/ofrohn/d3-celestial) (BSD-3-Clause) is the clean road; it has no Norwegian names either.
- **So (Judgement):** borrow the *idea* of FoodChain and make «Hvem spiser hvem?» with our own pictures from 3.2 and Norwegian animals. Use the star map on the server as it is, in English, on a clear winter night.

### 3.5 Pictures and sounds to fetch by topic: kunst og håndverk, naturfag

One picture of the week, or six birds to hear, chosen by an adult. All four answered without an account.

| Source | Gives | Licence |
|---|---|---|
| [The Met](https://metmuseum.github.io/) | Artworks by search word, with an "is public domain" field | Data waived under "Creative Commons Zero". Use only works with that field set |
| [Art Institute of Chicago](https://api.artic.edu/docs/) | The same | CC0 data, descriptions CC BY 4.0 |
| [NASA images](https://images.nasa.gov/) ([API](https://images-api.nasa.gov/search?q=saturn&media_type=image)) | Space and the Earth | "may use NASA content without needing explicit permission", with credit ([rules](https://www.nasa.gov/nasa-brand-center/images-and-media/)) |
| [GBIF](https://api.gbif.org/v1/occurrence/search?mediaType=Sound&country=NO&limit=1) | Animal sounds recorded in Norway: 313 CC0, 168 CC BY, 7,617 CC BY-NC [counted] | Marked on each one |

[Smithsonian](https://api.si.edu/openaccess/api/v1.0/search?q=whale&rows=1&api_key=DEMO_KEY) also answers, but needs a key for real use.

### 3.6 Chrome Music Lab: musikk

- The old code for nine experiments is open, [Apache-2.0](https://github.com/googlecreativelab/chrome-music-lab/blob/master/LICENSE): among them chords, arpeggios, melody maker, strings, spectrogram and sound waves. **Song Maker and Rhythm are not in it.**
- **Soundwaves ran offline [seen]:** press a key and see the air move. No words, so nothing to translate. Good for lyd in naturfag too.
- It is the only one that comes built. The others must be built with webpack or gulp first, which we did not try. The app already has a synth and a studio, so take Soundwaves and leave the rest.

### 3.7 Maths sets from the Global Digital Library: matematikk

- **Bokmål:** 50 sets, 339 tasks, covered in 35 §3.4. We read them the same day and agree: plain "10 + 2" with three answers. **Only the eight sets of word problems are worth taking.**
- **English:** 781 sets [counted]. Tagged "Grade 2 Math": 76, "Grade 3 Math": 165, by topic: telling time, bar graphs, even and odd, measuring in cm. Useful as a *map of topics* and for ideas; the tasks are the same dry kind.
- The licence stands on each set: CC BY (310), CC BY-NC (231), CC BY-SA (211) are the main ones [counted]. The `.h5p` links we tried answered 404 for both languages.
- **English readers, the better half:** [the API](https://content.digitallibrary.io/wp-json/content-api/v1/books/en) lists 1,313 books, 1,276 with an EPUB link: level 1: 240, level 2: 419, level 3: 294. One EPUB, 0.9 MB, came down fine.
  Only 10 have sound. More to read in English when 3.1 is used up. A few are in the wrong language, so look first.

## 4. Looked at, and left out

| What | Why not |
|---|---|
| **[GCompris](https://gcompris.net/)** | Bokmål 5 of 4,341 strings, nynorsk 86 %, Swedish 99 % [counted in [the source](https://github.com/KDE/gcompris/tree/master/poqm)]. No web build in the build files. It exists as an Android app, AGPL-3.0, usable in nynorsk or English if the parent wants it |
| **Kolibri** | Of 175 [public channels](https://studio.learningequality.org/api/public/v1/channels) none is in Norwegian, and neither is the program. Norwegian appears only as one of 59–138 languages inside five English ones |
| **Khan Academy** | Through Kolibri: 14–68 GB, English, videos and tasks; bokmål is listed among the languages, probably subtitles. The site refused our automatic reading, so the Norwegian version was not checked |
| **Polypad** | The best maths board, but [the terms](https://amplify.com/site-terms/) forbid copying, downloading and mirroring. No Norwegian in its language menu |
| **Math Learning Center apps** | "Any other copying, reproduction, use, distribution … is strictly prohibited" ([terms](https://www.mathlearningcenter.org/terms)); Google's tag is in the web app |
| **NRICH** | Good problems. Allowed: "a single copy of the Materials for private study"; may not be mirrored or stored in a database ([terms](https://nrich.maths.org/terms-and-conditions)). A parent can print one |
| **Desmos** | The terms page came back empty to us, and we met no offline version. Not judged further |
| **GeoGebra** | The one closed-ish tool that *wants* to be self-hosted: a [bundle](https://geogebra.github.io/docs/reference/en/GeoGebra_Apps_Embedding/) of 34 MB, "for non-commercial purposes" ([licence](https://www.geogebra.org/license)). **Ran offline in bokmål [seen].** Too old for a 7-year-old. **Remember it for 5. trinn** |
| **Encyclopedias (ZIM)** | Norwegian Wikipedia: 223 MB (best, first lines) to 8.5 GB [counted]. Written for adults: the article on volcanoes starts with 700–1350 °C and a planet's inner parts. Vikidia, for children, has no Norwegian. Its [English one](https://library.kiwix.org/catalog/v2/entries?q=vikidia&lang=eng) is 80 MB, 6,139 articles, CC BY-SA 3.0; good later |
| **[StoryWeaver](https://storyweaver.org.in/)** | 35 books marked Norwegian. At least 3 are in other languages and one in nynorsk; only 2 are above level 2. Our call for the text answered 401, so it seems to need a login. Enough in 3.1 |
| **[Book Dash](https://bookdash.org/books/)** | CC BY 4.0, English picture books, 715 in Kolibri's copy. Use if 3.1 and the GDL readers are not enough |
| **LibriVox, Gutenberg** | One Norwegian recording at [LibriVox](https://archive.org/details/densisteviking_2001_librivox), «Den siste viking», for adults. [Gutenberg](https://www.gutenberg.org/browse/languages/no) has 23 Norwegian books, for adults and in old spelling |
| **[Musicca](https://www.musicca.com/terms)** | "no content on the site may be copied" |
| **Stellarium Web** | [AGPL](https://github.com/Stellarium/stellarium-web-engine), must be built with emscripten, and draws with WebGL. Heavy for 2 GB (Judgement) |
| **NASA Eyes** | For "any device with an internet connection and a browser" ([page](https://science.nasa.gov/eyes/)) |
| **[Tux Paint](https://tuxpaint.org/)** | Not a web page. Bokmål 48 % [counted]. There is an [Android app](https://f-droid.org/packages/org.tuxpaint/) that is free software, if a drawing app is wanted on the tablet |
| **JClic** | 2,633 projects, 0 in Norwegian, 137 in English ([list](https://clic.xtec.cat/projects/projects.json)) |
| **Chess** | [Lichess](https://github.com/lichess-org/lila) has its beginners' course fully in bokmål (173 of 173 strings), but it is AGPL and part of a big server. The [6.2 million puzzles](https://database.lichess.org/) are **CC0**, and [cm-chessboard](https://github.com/shaack/cm-chessboard) is MIT. A nice game to build one day. Not a school subject |
| **[Simon Tatham's puzzles](https://www.chiark.greenend.org.uk/~sgtatham/puzzles/)** | MIT, 0.3 MB each; Pattern ran offline **[seen]**. English and grey. We have our own sudoku and code puzzles (30) |
| **Experiments: [Ciênsação](https://sciensation.org/about.html), [Exploratorium](https://www.exploratorium.edu/snacks)** | CC BY-SA 4.0 and CC BY-NC-SA 4.0. For lessons, in English. Ideas for the kitchen cards in 33, not something to show a child |

## 5. Recommendation

In this order. Size: **S** = a day or two, **M** = about a week, for a person (Judgement).

| # | Build | Subjects | Size | In a week |
|---|---|---|---|---|
| 1 | **The list, and the two-language stories** (3.1) | norsk, engelsk | M | One story a week in bokmål, and the same one in English with the voice two days later |
| 2 | **Picture words** (3.2) | engelsk | S | The plan says "animals": twelve cards, first seen, then spelled |
| 3 | **Two homes** from Dollar Street (3.3) | samfunnsfag, KRLE | S–M | The plan says «Hjemmet»: the same thing in four homes, and find them on the globe |
| 4 | **Tegningen vokser** from Quick, Draw! (3.2) | engelsk, kunst og håndverk | S | Five drawings on Friday; type the English word before it is finished |
| 5 | **Ukas bilde** and **ukas lyd** (3.5) | kunst og håndverk, naturfag | S | One winter painting to look at, then draw your own on paper |
| 6 | **Word problems** from GDL, in our own game (3.7) | matematikk | S | Six short stories with a sum, picked when the plan says pluss or minus |
| 7 | **Hvem spiser hvem?**, our own after FoodChain (3.4) | naturfag | M | When the plan says «dyr» or «næringskjede» |
| 8 | **Soundwaves** as it is (3.6) | musikk, naturfag | S | Ten minutes when the topic is lyd |

- **Start with 1, 2 and 3.** They cover four subjects, and the list they need carries the rest.
- **How to fetch:** a script on the server, run by hand, one source at a time, slowly. It writes files and the JSON list outside the repo. The repo holds the script and the MIT and CC0 parts only.
- **Touch and keys:** all but the last item are pages we draw ourselves, so the house rules apply (big targets, arrows, Enter, Esc). Soundwaves is played with finger or mouse; keys not tried.
- **On the tablet:** send only this week's items, not the library. One story with pictures and sound is about 1–3 MB.
- **Credits:** CC BY asks for the name. One line under each story and photo, and a page with them all.
- **Drop a source** if it is not opened unasked in its second week, as in 33.

## 6. Subject by subject

| Subject | Found here | Good enough? |
|---|---|---|
| Norsk | Stories with voice, 3.1 | Yes for reading. Nothing for spelling or grammar; see 35 |
| Engelsk | Stories, picture words, Quick Draw, readers | **Yes, the strongest** |
| Matematikk | Word problems; topic list | Thin. Our own games (28) are better |
| Naturfag | Stars, planets, food chain, animal sounds | Some, mostly in English. PhET (34) and our own (33) carry it |
| Samfunnsfag | Dollar Street | Yes for homes and daily life. Nothing on Norwegian society; see 35 |
| KRLE | 100 photos of prayer corners | One thing only. No open, neutral teaching material for this age turned up |
| Kunst og håndverk | Museum pictures, doodles | Yes, as something to look at. The making is on paper |
| Musikk | Soundwaves | A little. The app's own studio is better |
| Kroppsøving | **Empty** | DAREBEE is CC BY-NC-ND and "cannot be included in any packaged product" ([terms](https://darebee.com/terms-of-use.html)); made for adults |
| Mat og helse | **Empty** | The Norwegian [Kokebok](https://no.wikibooks.org/wiki/Kategori:Oppskrifter) at Wikibøker has recipes for adults (three read: lapper, boller, fiskegrateng). A parent could rewrite one. Not a library for a child. See 35 |

## 7. What we could not establish

- **On the real machines:** nothing was tried on the 2 GB tablet or a laptop. Sugarizer's 3D parts and GeoGebra are the ones to doubt.
- **Sound:** the files loaded, and were not listened to. The quality of the voices is unknown.
- **Keyboard use:** not tried for any of the outside activities.
- **ARASAAC's terms**, **Desmos' terms** and **Khan Academy's Norwegian version:** the pages did not open for us.
- **The rights to FoodChain's drawings, and a licence for VirtualSky.** No answer in the repositories.
- **GDL:** inside one bokmål set the licence field said "undisclosed" (`U`), while the list says CC BY-SA 4.0. We trust the list, but it is their word.
- **How many of the 127 word pairs are good.** Only the first 25 were read.
- **Fit with a real week.** No real plan was read for this note.
- **We went over the download limit:** about 213 MB against 150. Sugarizer's repository alone was 133 MB. All of it lies in the session's scratch folder and can go.

## For note 37

- Kolibri's channel [Blockly Games](https://studio.learningequality.org/api/public/v1/channels) has 448 small HTML5 apps, 308 MB, last published 2019-12-26, and lists `nb` among its 59 languages. Not opened by us.
- Sugarizer also carries Scratch (MIT) and TurtleBlocksJS (AGPL-3.0). GeoGebra's bundle and H5P need nothing of this.
