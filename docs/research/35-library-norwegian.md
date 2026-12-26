# A library for the school week: Norwegian and official sources

Researched 2026-12-26 from the owners' own pages, API answers and licence texts. International open libraries have a note of
their own, and so has PhET (34). This one does not repeat 28–33.

**The reader:** a child in years 2–4 of Norwegian primary school who reads well, in bokmål. **The frame:** the home server
fetches and keeps; the laptops and the tablet never reach the internet. No accounts, no ads. The repo is public and MIT.

Markers: **[ran]** = we called it today and it answered. **[states]** = only what the owner's page says. **Judgement** = our
own reasoning. Nothing was built, and nothing was tried with a child. We signed up for nothing. **Short of time:** §1 and §5.

## 1. The short version

1. **Start with the week's own words.** Many plans have a list of words to practise. Bokmålsordboka gives meaning,
   word class and every form, is **CC BY 4.0**, has an open API, and can be downloaded whole. §3.1.
2. **Lille norske leksikon is the best match for topics.** Short articles in simple Norwegian, one JSON file each. But about
   three of four are marked *begrenset*: fine to link and quote, not to republish, and never in the repo. §3.2.
3. **NRK Skole can be read by a machine**, sorted by subject, with lists for years 1–4. The one programme we checked has no
   copy protection, and NRK's terms make an exception for private use. §3.3.
4. **Do not match the plan to the curriculum by machine.** The aims are broad: *vikingtida* and *dobbel konsonant* stand in
   none of them. Of 35 typical topic lines, plain word matching found the right aim for 14 and a wrong one for 3. §2.3.
5. **Match the plan to things instead:** a small table of our own (topic word → game, article, film, aim), and a parent who
   says yes. Udir's data then gives the label "this is why", not the search.
6. **The publishers' sites are closed.** Many plans point to them. Link to them or leave them alone. §3.6.

## 2. The curriculum as data (Udir's Grep)

### 2.1 What it is

| | |
|---|---|
| Licence | [NLOD](https://data.norge.no/nlod/no): copy, change, combine, also commercially. Credit: «Inneholder data under NLOD, tilgjengeliggjort på data.udir.no». Not Udir's logo ([terms](https://www.udir.no/om-udir/data/vilkar-for-bruk/)) |
| One plan [ran] | [`https://data.udir.no/kl06/v201906/laereplaner-lk20/NOR01-08`](https://data.udir.no/kl06/v201906/laereplaner-lk20/NOR01-08), about 14 kB compressed |
| One set of aims [ran] | [`…/v201906/kompetansemaalsett-lk20/KV1107`](https://data.udir.no/kl06/v201906/kompetansemaalsett-lk20/KV1107) |
| One aim [ran] | [`…/v201906/kompetansemaal-lk20/KM13240`](https://data.udir.no/kl06/v201906/kompetansemaal-lk20/KM13240) |
| SPARQL [ran] | `https://sparql-data.udir.no/repositories/201906` answered a query without a key. The [wiki](https://github.com/Utdanningsdirektoratet/Grep_SPARQL/wiki) has examples |
| Everything | [`…/v201906/dump/json`](https://data.udir.no/kl06/v201906/dump/json), a zip of 73.9 MB [size seen, not downloaded]. New every night |
| **New in 2026: keys** | Since 1 October 2026 calls without a key are held to about 100 per 60 seconds. A key needs a sign-up ([Udir's wiki](https://github.com/Utdanningsdirektoratet/KL06-LK20-public/wiki/API-n%C3%B8kler)). We need about 120 calls once a year (most of them for bokmål wording, §2.2), so no key |

### 2.2 What applies in 2026–27

All ten plans are new from **1 August 2026**, with no end date in the data [ran]. Older notes and web pages may cite the expired ones.

| Subject | Plan | Subject codes, years 1–4 | Aims after 2nd | After 3rd | After 4th |
|---|---|---|---|---|---|
| Norsk | [NOR01-08](https://data.udir.no/kl06/v201906/laereplaner-lk20/NOR01-08) | NOR0201–0204 | 14 (KV1107) | – | 16 (KV1108) |
| Matematikk | [MAT01-06](https://data.udir.no/kl06/v201906/laereplaner-lk20/MAT01-06) | MAT0001–0004 | 15 (KV1021) | **12** (KV1022) | 10 (KV1023) |
| Naturfag | [NAT01-05](https://data.udir.no/kl06/v201906/laereplaner-lk20/NAT01-05) | NAT0001–0004 | 10 (KV1075) | – | 17 (KV1076) |
| Samfunnsfag | [SAF01-05](https://data.udir.no/kl06/v201906/laereplaner-lk20/SAF01-05) | SAF0001–0004 | 13 (KV1152) | – | 13 (KV1149) |
| KRLE | [RLE01-04](https://data.udir.no/kl06/v201906/laereplaner-lk20/RLE01-04) | RLE0021–0024 | **none** | – | 13 (KV1143) |
| Engelsk | [ENG01-06](https://data.udir.no/kl06/v201906/laereplaner-lk20/ENG01-06) | ENG0001–0004 | 11 (KV1030) | – | 15 (KV1031) |
| Kunst og håndverk | [KHV01-03](https://data.udir.no/kl06/v201906/laereplaner-lk20/KHV01-03) | KHV0001–0004 | 9 (KV1042) | – | 10 (KV1043) |
| Musikk | [MUS01-03](https://data.udir.no/kl06/v201906/laereplaner-lk20/MUS01-03) | MUS0001–0004 | 4 (KV1063) | – | 5 (KV1064) |
| Kroppsøving | [KRO01-06](https://data.udir.no/kl06/v201906/laereplaner-lk20/KRO01-06) | KRO0011–0014 | 10 (KV1046) | – | 10 (KV1047) |
| Mat og helse | [MHE01-03](https://data.udir.no/kl06/v201906/laereplaner-lk20/MHE01-03) | MHE0001–0004 | **none** | – | 9 (KV1053) |
| **Together** | | | **86** | **12** | **118** |

216 aims in all: small enough to keep as one file in the repo, with the credit. Three traps, all seen in the data:

- **Science skips the third year.** The set called "4. trinn" (KV1076) is marked for years 4 and 5, so year 3 finds nothing. Go by the title.
- **The language is mixed.** In the sets, maths, samfunnsfag, kroppsøving and mat og helse stand in nynorsk, also with
  `?lang=nob`. Bokmål stood in the single aims we opened (KM13240, KM14670).
- **Codes change with each revision.** Look the plans up again every August.

### 2.3 Can a topic line find its aim?

We took 35 topic lines of the kinds in §4, reworded, and looked for their word stems in the aims for the same subject. We also
sent each line to the search in Lille norske leksikon (LNL) [ran].

| Line | Aim found by words | Article in LNL |
|---|---|---|
| substantiv · skilletegn · rim | right | right |
| koordinatsystem · multiplikasjon | right | only side articles |
| dobbel konsonant · plassverdisystemet | none | none |
| vikingtida · planeter · buddhisme · påske · samenes nasjonaldag | **none** | **right** |
| måling | **wrong:** «målingsdivisjon» (KM13255) | none |
| høst | **wrong:** «høsting» of natural resources (KM13827) | right |
| sunn mat | **wrong:** «materialer» (KM13809) | right |
| my family · clothes · farm animals | none | none |

- **Aims:** right among the hits for 14, wrong for 3, none for 18.
- **LNL:** right for 17 of 35 when only hits with `rank` 200 or more count, and none of those were wrong. **Below that it is unsafe:** the
  line «fysisk og psykisk helse» gave an article on a gynaecological pain condition, at rank 25.
- «Jødedommen» found only side articles; «jødedom» found the right one. The dictionary's word forms (§3.1) mend that.

**Judgement: not realistic by words alone, and not needed.** The plan often has its own goals («Jeg kan …»), and they are closer to the
week than any national aim. A table of 100–200 topic words should cover most of what returns. Each row: stems, game and level, article,
film, aim. It is our own text, so it can stand in the repo.

## 3. The sources

### 3.1 Words: Ordbøkene and Norsk ordbank

- **Licence:** «åpne ressurser som kan brukes, deles og bygges videre på av alle, også til kommersielle formål», **CC BY 4.0**, for the content and
  the API. Credit: *Bokmålsordboka / Nynorskordboka, Universitetet i Bergen og Språkrådet, ordbøkene.no, CC-BY 4.0* ([terms](https://ordbokene.no/nob/about/open-data)).
- **API [ran]:** [`ord.uib.no/api/articles?w=kylling&dict=bm&scope=e`](https://ord.uib.no/api/articles?w=kylling&dict=bm&scope=e) gives an id, and `ord.uib.no/bm/article/<id>.json` gives the article. *hånd* came back with «hånda, hender, hendene»
  and «kroppsdel ytterst på arm, med fingre som blant annet kan gripe og holde».
- **Whole files** ([list](https://ord.uib.no/ord_1_Ordlister.html)): `lemma.json` 4.9 MB [ran], all articles 19.1 MB packed, all forms 9.0 MB [sizes seen]. Nynorsk has its own set.
- **It can serve spelling topics.** Of 14,886 words with 3–6 letters, 2,624 have a double consonant after a vowel [ran]. Many are rare
  or odd, so cross them with our own word lists before a child sees them.
- **Also free at Språkbanken:** [Norsk ordbank](https://www.nb.no/sprakbanken/ressurskatalog/oai-nb-no-sbr-5/) (forms, CC BY, 15.3 MB) and the [NST pronunciation list](https://www.nb.no/sprakbanken/ressurskatalog/oai-nb-no-sbr-23/)
  (about 785,000 entries, **CC Zero**, 24.2 MB): real rhymes and sounds, not only letters that look alike.
- The definitions are written for adults. Show only the first.

### 3.2 Topics: Lille norske leksikon

- **What:** «et gratis oppslagsverk med enkel tekst», at most 2,500 characters each ([about](https://meta.snl.no/Lille_norske_leksikon)). The [list by theme](https://lillenorske.no/) had 4,399 links today.
- **API [ran]:** put `.json` after any address ([vikingtiden.json](https://lille.snl.no/vikingtiden.json)), or search [`lille.snl.no/api/v1/search?query=…&limit=3`](https://lille.snl.no/api/v1/search?query=vikingtiden&limit=3) ([documentation](https://meta.snl.no/API-dokumentasjon)). Keep hits
  with `encyclopedia_id` 8; the others are from the big encyclopedia, for adults.
- **Licence, per article.** In a random sample of 150, **36 were *fri* and 114 *begrenset*** [ran]. 23 were in nynorsk.
  - [*Fri*](https://meta.snl.no/fri_gjenbruk) = CC BY-SA 3.0, with author and link. Still not in bulk: «Du kan altså ikke laste ned og gjenbruke alle artikler med fri lisens».
  - [*Begrenset*](https://meta.snl.no/begrenset_gjenbruk): you may not «gjenbruke, republisere eller bygge videre på artikkelen» without the author's yes. Links and quotes are allowed.
- **Pictures:** about two thirds in the sample were «Gjengitt med tillatelse». Leave the pictures out.
- **No AI on the texts.** Their [robots.txt](https://lille.snl.no/robots.txt) says reuse and extraction for training language models «or other artificial intelligence technology»
  need approval. So no questions made by a model from these articles.
- **At home:** see §3.7. One article for the week's topic is a page a family could print. The whole encyclopedia is not.

### 3.3 Films: NRK Skole

- **API [ran]:** [`psapi.nrk.no/tv/pages/nrk-skole`](https://psapi.nrk.no/tv/pages/nrk-skole) lists the subjects and «Populære serier til småskoletrinnet (1.-4. trinn)», 17 titles today. Each subject has a page: `norsk`,
  `matematikk`, `naturfag`, `krle`, `samfunnsfag`, `andre-fag`. Science has 11 series marked for years 1–4 and KRLE 5. *Andre fag* has rows for
  kroppsøving, crafts, and mat og helse. *Maur i rumpa* is short films to move to.
- **Playing:** one programme from *Tellekorpset* was open: HLS, `encrypted: false`, `externalEmbeddingAllowed: true`, rights until 2100 [ran]. So the server
  could pass it on or keep it. We did not download any film, and checked only this one.
- **Terms:** the pages may not be copied or downloaded without written approval, but «Unntak gjelder for bruk til privat, ikke-kommersiell bruk» ([NRK](https://www.nrk.no/etikk/opphavsrett-pa-nrk.no-1.2843522), last changed in 2014).
  For us: at home yes, in the repo or outside the house never. If a programme is encrypted, leave it: the law forbids breaking the lock (§ 99).

### 3.4 Maths sets and easy books: Global Digital Library

Run by NDLA, with Norad in charge ([about](https://www.globalbookalliance.org/global-digital-library)). Each item carries its licence, mostly CC BY and CC BY-SA ([page](https://digitallibrary.io/about/license/)).

- **Norwegian is thin in books, better in maths.** The API lists **4 books** and **50 maths sets** in Norwegian [ran]:
  [books](https://content.digitallibrary.io/wp-json/content-api/v1/books/no), [sets](https://content.digitallibrary.io/wp-json/content-api/v1/games/no). The books are at the first reading level, too easy here.
- **The maths sets:** 49 of 50 are marked **CC BY-SA 4.0**. Together 339 tasks, 1.7 MB: number friends, tens, plus and minus to 100, word problems in one and two steps.
  «Stian selger muffins utenfor huset sitt. Han bakte 99 muffins og solgte 50 den første timen …»
- **Trap [ran]:** all 50 download links (`.h5p`) answered 404. The tasks themselves came as JSON from `content-api/v1/h5p/<id>`, for all 50. The buttons
  are in English, so read the tasks into our own game. The app has no word problems today; these are the part worth taking.
- The books' EPUB links work: 3 fetched, 0.7–0.9 MB each.

### 3.5 Small, true and free: weather, maps, food, numbers

| Source | For | Licence | Called today |
|---|---|---|---|
| [MET / Yr](https://api.met.no/) | Science aim KM13812: weather and sky through the year. Compare the forecast with your own thermometer | [NLOD 2.0 and CC BY 4.0](https://api.met.no/doc/License), «Data from MET Norway». Icons MIT | [Forecast](https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=60.0&lon=10.0) and [moon](https://api.met.no/weatherapi/sunrise/3.0/moon?lat=60&lon=10&date=2026-12-26) answered. [Rules](https://api.met.no/doc/TermsOfService): say who you are in the User-Agent, and cache |
| [Kartverket](https://www.kartverket.no/api-og-data) | Samfunnsfag: place names, counties, municipalities | [CC BY 4.0](https://www.kartverket.no/api-og-data/vilkar-for-bruk), «© Kartverket» | [Place name](https://ws.geonorge.no/stedsnavn/v1/navn?sok=Galdh%C3%B8piggen&treffPerSide=1), [counties](https://api.kartverket.no/kommuneinfo/v1/fylker). The outline of one county is 279 kB: simplify once and keep |
| [Matvaretabellen](https://www.matvaretabellen.no/api/) | Mat og helse: what is in food | CC BY 4.0, Mattilsynet | [Food groups](https://www.matvaretabellen.no/api/nb/food-groups.json) answered. New once a year, in January |
| [SSB](https://www.ssb.no/api) | Numbers for graphs: how many live here? | [CC BY 4.0](https://www.ssb.no/diverse/lisens) | [Table 06913](https://data.ssb.no/api/pxwebapi/v2/tables/06913?lang=no) answered with data |
| [NorTaxa](https://nortaxa.artsdatabanken.no/swagger/index.html), Artsdatabanken | Names of species in bokmål, nynorsk and Sámi | Not found | [elg](https://nortaxa.artsdatabanken.no/api/v1/TaxonName/Search?Search=elg) answered. **Names only, no pictures.** The website itself refuses scripts (403) |

**Privacy:** MET gets the position we send. Send a rounded one, never the house. The same goes for "species seen near you".

### 3.6 Subject by subject, and what is closed

| Subject | Use | Gap |
|---|---|---|
| **Norsk** | The week's words from Ordbøkene, rhymes from NST, the app's own reading texts | Modern books. See Nasjonalbiblioteket below |
| **Matematikk** | The app's games, and the word problems from §3.4 | – |
| **Naturfag** | LNL, MET, NRK's series, the science toy in 33 | Species pictures we may keep |
| **Samfunnsfag** | LNL, Kartverket, NRK | Children's history. norgeshistorie.no is heavy reading |
| **KRLE** | LNL: *Moses, jødedom, buddhisme, påske, ramadan, Sokrates* are all there [ran]. NRK's 5 titles | No stories told in full |
| **Engelsk** | The app's own word games | No open Norwegian source found. See the international note |
| **Kunst og håndverk** | Pictures from [Nasjonalmuseet](https://www.nasjonalmuseet.no/en/collection/about-the-collection/about-copyright), CC BY where the work is out of copyright (about 75 %) | By hand. Version 1 of their API was [retired in January 2025](https://beta.nasjonalmuseet.no/2021/18/nasjonalmuseets-api) [states] |
| **Musikk** | Already the app's home ground (24–26) | – |
| **Kroppsøving** | *Maur i rumpa* from NRK | – |
| **Mat og helse** | Matvaretabellen, LNL's *sunn mat* (fri), NRK's row | Recipes with a clear licence |

**Good, but not for this:**

| Source | Why not |
|---|---|
| [NDLA](https://api.ndla.no/) | Open API, 20,579 articles in CC BY-SA [ran], but made «for videregående opplæring» ([about](https://ndla.no/om/om-ndla)). Its pictures vary: the first hit for *vikingskip* is a press photo, CC BY-NC |
| [Nasjonalbiblioteket](https://www.nb.no/tilgang/lisens/) | The API answers, with picture and text of each page: 10,253 free books for *eventyr* with `contentClasses:publicdomain` [ran]. But the spelling is of its time («hvad», «vilde»). For a grown-up to read aloud. Newer *Bokhylla* books are «beskyttet av opphavsrett»: read them on nb.no, do not copy |
| [Bokselskap](https://www.bokselskap.no/hjelp_om/om_bokselskap) | Folk tales as [EPUB](https://www.bokselskap.no/wp-content/themes/bokselskap2/tekster/epub/folkeeventyr.epub), 0.4 MB [ran]. Free for «private, ikke-kommersielle formål» only. The text is from 1841–44 |
| [norgeshistorie.no](https://www.norgeshistorie.no/om/) | Texts CC BY-NC-SA 3.0, many pictures belong to others. Told by scholars; heavy for this age (Judgement) |
| [Nysgjerrigper](https://www.nysgjerrigper.no/) | Good experiments, maths puzzles and [Lesekroken](https://www.nysgjerrigper.no/lesekroken/) («aller best for 4.-7. klasse»). «Materialet er vernet etter åndsverkloven.» Link, or make our own |
| [MatteLIST](https://www.mattelist.no/), [matematikk.org](https://www.matematikk.org/) | 592 open tasks, from kindergarten to upper secondary; games for years 1–4. **No licence found on either**, so links for a parent |
| [Skolekassa](https://skolekassa.no/), [morsmål.no](https://morsmal.no/) | A list of links; and mother-tongue texts in CC BY-NC-SA 4.0. For children new to Norwegian |
| [Bildetema](https://nybildetema.oslomet.no/norge/om-bildetema/) | Picture words with sound, just right for English topics, but «Alle rettigheter», and the pictures are bought from Adobe Stock |

**Closed. Link or leave alone:**

- **Publishers.** [Salaby](https://www.salaby.no/) sends you straight to Gyldendal's login [ran]. [Aunivers](https://aunivers.no/) opens on «Logg inn», with a 30-day trial licence [ran]. [Skolestudio](https://skolestudio.no/) has a login too, and
  the front page of [Skolen](https://skolen.cdu.no/) says nothing without scripts. We found no open part to reuse. The plans' textbooks are copyrighted.
- **DigitaltMuseum's API.** Only «museer og andre virksomheter med en løpende avtale» get a key ([terms](https://dok.digitaltmuseum.org/api)), and the test key gave no data today [ran].
- **Lexin.** The one API address we tried said «Access denied» [ran]. **[Miljølære](https://www.miljolare.no/)** asks for an account, Feide or a pupil's code.

### 3.7 What may be kept where

The law: single copies of a published work may be made for private use, but this does **not** cover digital copies of databases
([åndsverkloven § 26](https://lovdata.no/dokument/NL/lov/2018-06-15-40/KAPITTEL_3)). **Judgement, not legal advice:** the week's one article or film on the home server is private use. Fetching everything is not.

| | On the home server | In the public repo |
|---|---|---|
| Ordbøkene, ordbank, NST, Kartverket, SSB, MET, Matvaretabellen, Grep | Yes | Yes, small extracts in a file of their own with the credit |
| The maths sets (CC BY-SA 4.0), *fri* LNL articles (CC BY-SA 3.0) | Yes, LNL not in bulk | Better not: they keep their own licence and are not MIT |
| *Begrenset* LNL articles, NRK, Bokselskap, norgeshistorie.no | One at a time, for the family | **No.** Only the address |

## 4. What stands in a weekly plan

Seven public plans were opened: one for year 2 and six for year 3. Of 31 addresses the search gave, 24 were already gone. Year 4 was seen
only as extracts in the search results. No names were kept.

| Part | Recurring kinds of line | What the app can do |
|---|---|---|
| **Norsk** | One spelling or grammar point (*dobbel konsonant, substantiv, skilletegn, rim*). A kind of text to write. **5–6 words to practise** (at least four of the seven). Read a page aloud three times. Library day | Best fit of all: the words can be read straight out |
| **Matte** | One theme (*6-gangen, klokka, plassverdi, tresifret addisjon, koordinatsystem*). Pages in a book. 10 minutes in the publisher's app | Choose the game and the level |
| **Engelsk** | A theme (*family, clothes, body, animals, in town*) and 3–6 words with translation | The word games, fed with these words |
| **Natur og samfunn** | Often one subject. A season, food, health, weather, long ago, the Sámi national day | Article, film |
| **KRLE** | One story, one religion, one holiday, or friendship | Article, film |
| **K&H, musikk, gym** | What is made or done, and what to bring | A reminder, not a game |
| **Every week** | A social goal. «Jeg kan …»-goals. Homework by day. Messages | Shown already |

- **Themes seem to last one or two weeks and follow the year** (autumn, New Year, the Sámi national day, Easter). That is why a
  hand-made table can work, and why those weeks can be prepared once.
- **Most homework points to a paid book or site.** The app cannot replace it. It can offer something on the same theme.

## 5. Recommendation

**First, the bridge (no source needed).** The plan is read already. Add the table from §2.3, and a line in /admin → Uke: "This week: these
games, this article, this film", each with a tick. Nothing reaches the child without the tick. If the table has no row, search LNL,
use only hits with rank 200 or more (our own limit, from those 35 lines), and mark them as a guess. Everything is fetched when the parent ticks, so it works without internet from then on.

Then, in this order:

| | Source | In a week |
|---|---|---|
| **1** | **Ordbøkene** | *Ukas ord:* the plan's words with meaning and forms, in the spelling game that is there already |
| **2** | **Lille norske leksikon** | *Ukas side:* one short article on the topic, text only, with the author's name |
| **3** | **NRK Skole** | *Ukas film:* one programme on the topic, chosen by the parent from NRK's own list |
| **4** | **The maths sets** (Global Digital Library) | *Ukas tekststykke:* a few word problems when the plan says plus, minus or problem solving |
| **5** | **Grep** | One line for the parent: which aim this belongs to. One file, renewed in August |
| **6** | **MET** | When the plan says weather or season: read your own thermometer and compare |
| **7** | **Kartverket** | When the plan says Norway, map or places: find the county, put the name on the mountain |
| **8** | **Matvaretabellen** | When the plan says food: which has more sugar? Only if 1–4 are used |

**Smallest thing that would tell us something:** 1 and 2, for two weeks, with the table for those two weeks only. Watch whether *Ukas side* is opened unasked.

**Do not use:** the publishers' sites (login, copyright). NDLA's texts (made for upper secondary). Old books for reading alone (old spelling). DigitaltMuseum's
API (keys for museums only). Bildetema (rights). A copy of the whole encyclopedia (licence). A language model on LNL's texts (not without their yes). Automatic matching to the aims (§2.3).

## 6. What we could not establish

- **Whether Store norske leksikon accepts a family's own copy.** § 26 is our reading. They answer at the address on their [API page](https://meta.snl.no/API-dokumentasjon).
- **NRK:** any terms for the API itself; whether other programmes are also without encryption; how large a stored film is; how the tablet plays one.
- **Licences** for MatteLIST, matematikk.org, naturfag.no, Skrivesenteret, Miljølære and NorTaxa. naturfag.no refused the page we tried (403); it calls itself a site for teachers.
- **Free, modern children's books in Norwegian.** Nasjonalbiblioteket has 27 open books under the subject *Barnebøker*, and only a few are newer than 1960. We found no
  way to choose by reading level, and no other open Norwegian source of easy readers.
- **What families can buy** from the publishers, and at what price. And year 4: no plan was read in full, and seven plans are few.
- **Whether a child cares.** An article on the week's topic may feel like more homework. Only two weeks of trying will tell.
