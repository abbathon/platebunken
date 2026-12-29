# Norway on the globe: a geography mode for Verden rundt

Researched 2026-12-29 from Udir's curriculum data, study abstracts, Norwegian law, Kartverket's and other map data (downloaded
and measured), Store norske leksikon (SNL) and our own code. It builds on 30 (the globe as a game) and 31 (countries).

**Recommendation**

1. **Build it, small: «Norge» as a new part of the globe room.** The globe flies to Norway and a flat, detailed map takes over.
2. **First version: one map, 15 counties, one game.** Look around by tapping, and «Finn fylket» in three levels. **M.**
3. **Then «Legg Norge»,** the county jigsaw. It is the most fun and the least proven, so it comes second. **M.**
4. **Then towns, mountains, fjords and islands** in the same finding game, and «Norgesgåta» on Landgåta's pattern. **S each.**
5. **Music comes in as «Herfra kommer …»:** a short hand-checked list of artists and instruments by place. Not in version one.
6. **Data: Kartverket,** CC BY 4.0, credit «© Kartverket». All 15 counties are about 20 kB zipped. Natural Earth's counties are
   from before 2018 and cannot be used.
7. **Leave out:** coats of arms (the law protects them), dialect recordings (licence), all 357 municipalities, clocks and streaks.
8. **Svalbard is on the map but is not a county.** Sápmi is a name across the north, never a shape with a border.
9. Off until ticked in /admin. **Start after «Hør landet» is merged:** both change `newGames.ts` and `admin.ts`, and probably the globe room.

Markers: **[abstract]** = only the abstract was read. **[measured]** = run by script on downloaded files, 2026-12-29.
**[code]** = read in our source. **Judgement** = our own reasoning. Nothing was built, and nothing was tried with a child.

## 1. Pedagogics

### 1.1 What the curriculum asks

Read from Udir's open curriculum data; the links go to the same aims on udir.no (they answer, but were not compared word for word).

| After | Subject | Aim (Udir's words) | What it means here |
|---|---|---|---|
| Year 2 | [Samfunnsfag](https://www.udir.no/lk20/saf01-05/kompetansemaal-og-vurdering/kv1152) | «samtale om korleis ulike kjelder, inkludert kart, kan gi informasjon om samfunnsfaglege spørsmål» | A map is something one asks |
| Year 2 | same | «beskrive og gi døme på mangfald i Noreg, med vekt på ulike familieformer og folkegrupper, inkludert det samiske urfolket» | Sápmi belongs from the start |
| Year 4 | [Samfunnsfag](https://www.udir.no/lk20/saf01-05/kompetansemaal-og-vurdering/kv1149) | «beskrive kultur- og naturlandskap i Noreg og samtale om korleis historiske og geografiske kjelder, inkludert kart, kan gi informasjon om landskap» | **The main aim:** fjord, fjell, vidde, øy |
| Year 4 | [Kroppsøving](https://www.udir.no/lk20/kro01-06/kompetansemaal-og-vurdering/kv1047) | «lage og bruke kart for å orientere seg i kjent terreng» | Outdoors, on paper. Not ours |
| Year 4 | [Norsk](https://www.udir.no/lk20/nor01-08/kompetansemaal-og-vurdering/kv1108) | «utforske og samtale om språklig variasjon og mangfold i nærmiljøet» | Parallel names and dialect |
| Year 4 | [Musikk](https://www.udir.no/lk20/mus01-03/kompetansemaal-og-vurdering/kv1064) | «… sanger og danser fra ulike musikkulturer, inkludert samisk musikkultur» | The tie to the crate |

**No aim after Year 2, 4 or 7 in samfunnsfag asks for the names of the counties.** We read every one of them. Knowing the 15 is a tool,
not a school duty. So the names are the way in, and the landscape is the point: every hit should say something about the place.

### 1.2 What research says

- **Being asked beats being shown, also for places on a map.** Pupils in 4th and 5th grade learned to put regions or cities on a
  map. Those who were tested did better a day later, also when the final test was a new kind of task
  ([Rohrer, Taylor & Sholar 2010](https://digitalcommons.usf.edu/psy_facpub/1761) [abstract]). That is «Finn fylket», nearly word for word, with pupils two or three years older.
- **Geographical facts too.** Children of 8–12 recalled more facts after four days, one week and five weeks when they had practised
  recalling them ([Ritchie, Della Sala & McIntosh 2013](https://doi.org/10.1371/journal.pone.0078976) [abstract]).
- **For the youngest it is not sure.** Children of about 2–5 gained nothing from it over re-reading when learning new words from
  storybooks ([Knabe, Bredemann & Vlach 2023](https://doi.org/10.3389/fdpys.2023.1270938) [abstract]). Our player is seven, between the two groups.
- **The jigsaw's own evidence is mixed.** Primary pupils put together maps of Asia and the world cut into pieces, or studied the
  whole map. Children who worked together gained more from the puzzle. Overall, puzzle solving «does not show significant effect on
  learning and retention» ([Dang, Ved & Vemuri 2018](https://doi.org/10.4018/ijgbl.2018040107) [abstract]). She plays alone.
- **Puzzle play goes with spatial skill, but as correlation.** Children seen playing with puzzles between 2 and 4 did better on a
  spatial task at 4½ ([Levine et al. 2012](https://doi.org/10.1037/a0025913) [abstract]).
- **Scale is still growing at her age.** Of 386 children, performance on a scaling task rose between 5 and 8 years and then
  levelled off ([Gilligan et al. 2018](https://doi.org/10.1016/j.cogdev.2018.04.001) [abstract]). So the step from globe to map must be *seen* as one movement.
- **Landmarks carry the map for small children.** Children of 3–6 could use a simple map, even a turned one, by leaning on a landmark
  ([Blades & Spencer 1990](https://doi.org/10.1080/00221325.1990.9914653) [abstract]). That was a small layout, not a country.
- **Maps may help children think about places they have not walked between**
  ([Uttal 2000](https://doi.org/10.1111/1467-7687.00119) [abstract]; a theory paper, not a trial).

**What follows (judgement):** ask first and answer on the map. Never turn the map: north is up, always. Give three fixed landmarks from
the first screen (Oslo, Galdhøpiggen, Nordkapp). Let missed ones come back another day, as `spill/round.ts` already does [code].

## 2. The activities, ranked

| # | Name | What she does | Evidence | Size | When |
|---|---|---|---|---|---|
| 1 | **Se deg om i Norge** | Taps a county: name, one true thing, how big beside another | – | in 2 | v1 |
| 2 | **Finn fylket** | «Finn Telemark.» A miss says what she hit and which way to go | Good | M | v1 |
| 3 | **Legg Norge** | Puts the counties where they belong | Mixed | M | v2 |
| 4 | **Finn byen, fjellet, fjorden, øya** | The same game with places instead of counties | Good | S after 2 | v2 |
| 5 | **Norgesgåta** | Clues one at a time; finds the county | As 2, and reading | S after 2 | v2 |
| 6 | **Herfra kommer …** | Artists and instruments at their place; opens a record she has | None looked for | S–M | v3 |
| 7 | **Reisen** | Follows Bergensbanen or the coast, stop by stop | None found | M | maybe |

### 2.1 Finn fylket (version one)
- **Level 1 «Store fylker»:** the seven that are easy to hit on the whole map: Finnmark, Troms, Nordland, Trøndelag, Innlandet, Vestland, Agder.
- **Level 2 «Alle femten».** The map comes nearer by itself in the south.
- **Level 3 «Uten grenser»:** only the coast and lakes are drawn. She taps where Rogaland is, and the borders appear with the answer.
- **A miss teaches:** «Det er Buskerud. Telemark ligger rett sør for det.» Neighbours say direction, others say direction and km.
- **Help in steps** as in «Finn landet»: direction, arrow, the part of the country glows, then the county [code: `helpAfter`].
- **A hit** gives one line of landscape: «Innlandet er det eneste fylket uten kyst» ([SNL](https://snl.no/Innlandet)).
- **End screen:** «Neste» first and in focus, stars with what is missing, as `klodenFinn.ts` does today [code].

### 2.2 Legg Norge
- One piece at a time, large, beside an empty outline. **Finger:** tap the place; dragging works too but is never needed.
  **Keys:** arrows move a light between the empty places, Enter lays the piece. No turning of pieces, no clock.
- A wrong place: the piece slides back and the outline of the place she tried says its name.
- Levels: seven large pieces; all fifteen with borders shown; all fifteen with only the coast.
- Small counties are laid on the southern map, where Vestfold is 60 × 110 px instead of 25 × 45 [measured].
- **This is the one a pre-reader could play,** with keys and no text. The five-year-old has no globe on his kiosk today [code:
  `herWorld.test.ts`], so that would be a decision of its own (§7).

### 2.3 Places, riddles, music
- **Places:** Kartverket's N2000 map comes with 2,063 name labels: 126 «by», 143 «fjell», 110 «fjord», 139 «øy i sjø», 128 «innsjø», 26 «isbre»
  [measured; labels, so parallel names are counted]. Pick 8–12 of each by hand. Preikestolen and Trolltunga are not among them.
- **Riddles:** «Fylket har ingen kyst» → one left. «Fylket grenser til Troms, men ikke til Trøndelag» → Finnmark. A script checks that
  exactly one county fits, as for Landgåta.
- **Music:** the hardingfele was shaped in Hardanger in the 1600s ([SNL](https://snl.no/hardingfele)), the langeleik lived on above all in Valdres
  ([SNL](https://snl.no/langeleik)), and joik is Sami ([SNL](https://snl.no/joik)). These need only a drawing and a line of text, and a record if the wall has one.
- **Artists by county** need a table of our own, about 30 lines, each checked in SNL. MusicBrainz's core data is CC0
  ([licence](https://musicbrainz.org/doc/About/Data_License)) and could suggest candidates; its search was busy both times we tried, so its cover of Norwegian
  artists is **not checked**. The public repo may hold the list. It must never hold what is on a child's wall.

### 2.4 What to leave out, and why
- **Coats of arms:** protected by law. §4.3.
- **Dialect by region:** the best corpus we found, LIA, is under a restricted academic licence, and its sound may not be shown publicly without
  an agreement (seen in search results for [Språkbanken](https://nb.no/sprakbanken/?p=21105); page not opened). Her kiosk also has no synthetic speech, so there is no substitute.
- **The 357 municipalities:** too many to hit and to learn. Keep them for one line of fact.
- **Records as a quiz** («Hva er Norges høyeste foss?»): the answers depend on how one measures. §5.
- **Weather, live trains, photos:** no internet on the page, and photos bring licences one by one.

## 3. UX

### 3.1 The shape is less of a problem than feared

North up, Norway is about 1,175 × 1,485 km [measured, UTM 33]. That is taller than wide, by 4 to 5. In the room's 1707 × 960 layout it
fills a square of 860 px on the left, with 690 px used across, and leaves over 800 px for the panel. **Do not lay it on its side
and do not cut the north into a box.** Both teach a wrong map (judgement).

What *is* a problem is Oslofjorden. Sizes in the room's pixels, which are CSS pixels on her kiosk [measured, box width × height]:

| County | Whole Norway (0.58 px/km) | Southern Norway (1.38 px/km) |
|---|---|---|
| Oslo | 14 × 21 | 35 × 49 |
| Vestfold | 25 × 45 | 60 × 110 |
| Østfold | 39 × 58 | 97 × 136 |
| Akershus | 53 × 71 | 137 × 175 |
| Rogaland | 70 × 98 | 163 × 240 |
| Telemark | 86 × 95 | 218 × 218 |
| Finnmark | 219 × 172 | – |

Our floor is 76 px (PRODUCT.md). On the southern map every county passes except Vestfold (narrow) and Oslo. So:

1. **Two fixed views, «Hele Norge» and «Sør-Norge»,** with one button and the + and − keys. Not free zoom in version one.
2. **Oslo and Vestfold get name tags out in the sea with a line in,** and the tag is part of the target.
3. **An unclear tap is never a miss.** `readTap()` already answers "zoom" instead of a county when the finger covers two [code].

### 3.2 From globe to map

The globe already reaches ×12. Whole Norway in 860 px equals ×9.7; the southern view equals ×23 [measured]. So the globe can *almost* do it,
but its world map (`countries-50m`, 756 kB) has no counties.

**Recommended: one flight, then a flat map in the same projection.**
- The globe flies to Norway with `flyTo()` as today. At the end the new canvas fades in on top: same orthographic projection,
  centred at about 16.5° Ø, 65° N, so nothing jumps. Shapes at Norway's edge are pressed together by about one per cent (cosine of 8°).
- After that the projection stands still. The counties are drawn once as `Path2D` and the two views are only a move and a scale. That
  should be lighter than the globe, which projects everything again in each frame. **Not measured on kiosk-2.**
- **Not recommended:** counties inside `klodeGlobe.ts`. That file is 34 kB, is also being used by three games, and would need zoom ×25.
- **Not recommended:** Mercator or map tiles. Tiles need a server and Mercator blows up Finnmark.

**The way in:** a small Norway in outline on the panel for Norge («Se Norge nær»), and a fifth part «Norge» in the row at the top. Esc goes back to the globe.
**Svalbard and Jan Mayen:** a framed inset top left with the words «Svalbard ligger lenger nord» and its own scale bar. It can be tapped and tells
about itself. It is never a wrong answer and never counted as a county.

### 3.3 Keys, touch and labels
- **Arrow keys:** `nextThatWay()` works unchanged on the 15 counties: from any of them, all others can be reached [measured]. But some steps
  surprise: → from Innlandet goes to Finnmark, and → from Trøndelag to Troms. Let it try **neighbours first**, then the rest.
- **Labels:** names only on what is chosen, found or asked about. All fifteen at once collide around Oslofjorden [seen in a trial drawing].
- **Colours:** four of the globe's five greens are enough for the counties [measured]. Gold stays for what is hers. Never colour alone: a found county also gets a name.
- **Tablet:** the tablet page has no globe today [code]. Leave it out of version one.

### 3.4 What we can reuse [code]

| Have | Use |
|---|---|
| `shapeOf`, `landAt`, `nearTo`, `readTap`, `nextThatWay`, `Borders` (`klodeGeo.ts`) | All work on a shape with a key; not tied to countries |
| `helpAfter`, `buildRound`, stars, «Neste» (`finnLandet.ts`, `spill/`) | The whole round |
| `sporene`, `dømGåte` (`landgaata.ts`) | The pattern for Norgesgåta; the clues are new |
| `avstander`, `korteste` (`naboveien.ts`) | «Reisen» by county, if ever |
| `klodenFinn.ts` | **Only as a model.** It takes country codes, flags and capitals for granted |

## 4. Data

### 4.1 The counties

There are **15 counties and 357 municipalities from 1 January 2024** ([Kartverket](https://www.kartverket.no/til-lands/fakta-om-norge/norske-fylke-og-kommunar)). The names are set by law,
with the Sami and Kven names beside them ([inndelingslova § 29](https://lovdata.no/dokument/NL/lov/2001-06-15-70), last changed 1 July 2025):

Østfold · Oslo · Akershus · **Innlandet / Sisdajve** · Buskerud · Vestfold · Telemark · Agder · Rogaland · Vestland · Møre og Romsdal ·
**Trøndelag / Trööndelage** · **Nordland / Nordlánnda / Nordlánda / Nordlaante** · **Troms / Romsa / Tromssa** · **Finnmark / Finnmárku / Finmarkku**

Show all official names on the county's card, with the same weight. **Take them from the law, not from the map labels:** those are inflected, as in
«Sisdajven fylhke» and «Romssa fylka» [measured]. The fonts we bundle must have á, ö and đ; the `latin-ext` files should, not checked.

### 4.2 The sources compared

| Source | Licence and credit | Has | Verdict |
|---|---|---|---|
| **Kartverket**, [Administrative enheter fylker](https://kartkatalog.geonorge.no/metadata/6093c8a8-fa80-11e6-bc64-92361f002671) | CC BY 4.0. Credit: «© Kartverket», with a link where possible ([terms](https://www.kartverket.no/api-og-data/vilkar-for-bruk)) | 15 counties, GeoJSON, 13 MB. The areas go **out to the sea border** | **Use**, cut along the coast |
| **Kartverket**, [N2000](https://kartkatalog.geonorge.no/metadata/8d52075d-6ef6-4120-8041-d0c0901f21f7) (and N5000, N1000) | Same | Land, lakes, rivers, glaciers, railways, 150 height points, names. GML, 4.8 MB zipped. Mainland only | **Use** for coast, lakes, places |
| **Kartverket**, [Stedsnavn (SSR)](https://kartkatalog.geonorge.no/metadata/30caed2f-454e-44be-b5cc-26bb5c0110ca) | Same | Every official name with its language | To check spelling, not to bundle |
| **Norsk Polarinstitutt**, [S1000](https://kartkatalog.geonorge.no/metadata/335e3bc0-8a04-4b6f-9b88-58f174a59e12) | CC BY 4.0 | Svalbard's land. SOSI format only | Use, or take Svalbard from the world map we have |
| **SSB** | [CC BY 4.0](https://www.ssb.no/diverse/lisens), name SSB | Inhabitants and areas, no shapes for us | For figures |
| **Natural Earth** 10m | [Public domain](https://github.com/nvkelso/natural-earth-vector/blob/master/LICENSE.md) | Norway as **19 old counties**, with Hordaland and two Trøndelag [measured] | **No** |
| **GeoNames** | [CC BY 4.0](https://download.geonames.org/export/dump/readme.txt), «as is» | Points | Not needed |
| **OpenStreetMap** | [ODbL](https://www.openstreetmap.org/copyright): changed data must be shared under the same licence | Everything | Not needed; the terms are heavier |

CC BY also wants a link to the licence and a word that we changed the data ([CC](https://creativecommons.org/licenses/by/4.0/deed.no)). Proposed line, in README and in a corner of the map:
**«Kart: © Kartverket (CC BY 4.0), forenklet av Platebunken»**, and Norsk Polarinstitutt if we use theirs. We found no such line for map data in the UI today.

**Sizes [measured]**, the 15 counties cut along N2000's coast, as TopoJSON:

| Simplified to about | Raw | Zipped | Use |
|---|---|---|---|
| 2 km | 25 kB | 9 kB | Too coarse for fjords |
| **1 km** | **59 kB** | **20 kB** | **Version one.** Sognefjorden and Hardangerfjorden are clear in both views |
| 500 m | 141 kB | 43 kB | If the south looks blunt |
| 250 m | 208 kB | 61 kB | Not needed |

Lakes over 20 km² add 26 kB (7 zipped), railways 21 kB (5 zipped). For comparison, the detailed world map we already ship is 756 kB raw.

**How:** a script run by hand downloads, cuts and simplifies with mapshaper, and the *result* is committed with its date. mapshaper does not read GML, so a
small converter was needed. The script lives in `scripts/`, and **no test may import from it**: the image build sees only `src/`.
**Notice:** Geonorge marks the N series «Arkivert» in its metadata, yet it was updated 26 December 2026. Not explained; the owner of the data can be asked.

### 4.3 Coats of arms: leave them out

- [Straffeloven § 165 b](https://lovdata.no/dokument/NL/lov/2005-05-20-28/%C2%A7165) punishes one who «uhjemlet bruker et norsk eller utenlandsk offentlig våpen, merke eller segl eller noe som lett kan forveksles med slike».
- The Storting's committee says outright that municipal and county arms **are** such public arms, protected in straffeloven, varemerkeloven and
  designloven ([Innst. 45 L (2017–2018)](https://www.stortinget.no/no/Saker-og-publikasjoner/Publikasjoner/Innstillinger/Stortinget/2017-2018/inns-201718-045l/?all=true), 1.2.4).
- [Åndsverkloven § 14](https://lovdata.no/dokument/NL/lov/2018-06-15-40/%C2%A714) takes laws and decisions out of copyright, but its first paragraph does not cover «lyrikk, musikkverk eller kunstverk». So a free copyright is not given either.
- SNL marks at least one county's arms (Agder) as public domain ([SNL](https://snl.no/fylkesv%C3%A5pen)). That is about copyright and does not lift § 165.
- **Our reading, not legal advice:** showing them to teach is hardly what the law is after, but «uhjemlet» is unclear, and a public repo spreads the files. Asking
  15 county councils costs more than the feature is worth. **Draw our own small sign for each county instead** (a fish, a fiddle, a stave church), clearly not heraldic.

## 5. Where it is easy to be wrong

| Question | The trap | What we say |
|---|---|---|
| Northernmost point | **Three right answers** ([Kartverket](https://www.kartverket.no/til-lands/fakta-om-norge/noregs-ytterpunkt)): Rossøya (the kingdom), Knivskjelodden (the islands counted), Kinnarodden (mainland). **Nordkapp is none of them** ([SNL](https://snl.no/Nordkapp)) | Say which one. Never ask «nordligst i Norge» |
| Longest fjord | Sognefjorden is first either way, but 205 or 226 km by where one starts ([SNL](https://snl.no/Sognefjorden)) | «over 200 km» |
| Highest waterfall | No standard way to measure; SNL lists Kjelfossen at 840 m, and says other sources give Skorga 875 and Vinnufossen 860 ([SNL](https://snl.no/Norges_h%C3%B8yeste_fosser)) | **Never ask** |
| Largest lake | Mjøsa, 369 km² ([SNL](https://snl.no/Mj%C3%B8sa)). In Innlandet **and** Akershus | Safe to ask, but accept both counties |
| Largest island | Hinnøya only «utenom Svalbard» ([SNL](https://snl.no/Hinn%C3%B8ya)), and in two counties. With Svalbard it is Spitsbergen ([Kartverket](https://www.kartverket.no/til-lands/fakta-om-norge/100-storste-oyane-i-noreg)) | Always say «utenom Svalbard» |
| Largest glacier | Jostedalsbreen, 458 km², but only outside Svalbard; and glaciers shrink ([SNL](https://snl.no/Norges_st%C3%B8rste_breer)) | No figure |
| Highest mountain | Galdhøpiggen, 2469 m ([SNL](https://snl.no/Galdh%C3%B8piggen)) | Safe |
| Longest river | Glomma, 623 km, when the mouth must be in Norway ([SNL](https://snl.no/Glomma)) | Safe with those words |
| Size of Norway | 385,206 km² on [one Kartverket page](https://www.kartverket.no/til-lands/fakta-om-norge/storleiken-pa-landet), 385,207 on [another](https://www.kartverket.no/til-lands/fakta-om-norge), 384,483 at [SSB](https://www.ssb.no/natur-og-miljo/faktaside/landskap-i-norge). The gap to SSB, 723 km², is all Svalbard | «omtrent 385 000», as the globe |
| Kinnarodden to Lindesnes | SNL says [1752](https://snl.no/Kinnarodden) and [1748](https://snl.no/Norges_geografi) km | «omtrent 1750 km» |
| Sápmi | In four countries, and there are different views on the southern border ([SNL](https://snl.no/S%C3%A1pmi)) | A name across the land, no line. Not only Finnmark |
| Svalbard | Part of the kingdom; run by a sysselmester, not a county council ([SNL](https://snl.no/Svalbard)) | «Svalbard er en del av Norge, men ikke et fylke» |

**Counties change.** 19 became 11 by 2020 and 15 in 2024 ([Regjeringen](https://www.regjeringen.no/no/tema/kommuner-og-regioner/regionreform/regionreform/nye-fylker/id2548426/) has the mergers and the 15; the numbers 19 and 11 are ours from memory).
Books and grown-ups will say Hordaland and Hedmark. A quiet line helps: «Før het det Hordaland og Sogn og Fjordane». And **on 1 January 2027 the border
between Trøndelag and Nordland moves a little** at Valen/Bogen; the file we measured has it already
([Kartverket](https://kartkatalog.geonorge.no/metadata/6093c8a8-fa80-11e6-bc64-92361f002671)). It cannot be seen at our scale.

**Tests that would catch this:**
1. Exactly the 15 numbers and names of § 29, written out in the test with the date read.
2. Each county's label point lies in its own shape (true for all 15 today [measured]); each picked place lies in the county, or counties, we say.
3. The neighbour table equals the one from the map, both ways. Innlandet is the only one without coast.
4. Every riddle leaves exactly one county.
5. Every fact has a URL and a date beside it, as in `verdenLand.ts`. A person reads them all before release, as in note 31.
6. Words that must not stand alone: «størst», «høyest», «lengst» and «nordligst» need a qualifier or an entry on a short list of safe ones.

**Neighbours in the map [measured]:** Finnmark–Troms–Nordland–Trøndelag is a chain. Oslo meets only Akershus and Buskerud. Østfold meets only Akershus.
Vestfold meets Buskerud and Telemark. Sweden, Finland and Russia should be drawn faintly, or Norway looks like an island.

## 6. Fit and effort

**New files** (`src/ui/src/veggen/norge/`): `fylker.topo.json` · `norgeData.ts` (names, facts, neighbours, sources) · `norgeKart.ts` (canvas, two
views, taps) · `finnFylket.ts` (pure: levels, judging, help) · `norgeRom.ts` (panel, rounds, keys) · tests for data and game · `scripts/norge-kart.mjs`.

**Changed:** `kloden.ts` (the part «Norge», keys, Esc) · `kloden.css` · `store/newGames.ts` (one row, «Verden rundt: Norge», off) · `server/admin.ts` (the game's name in the
parent's week, and `OWN_STEPS`) · `README.md` (credit) · `CHANGELOG.md`. **Not changed:** `klodeGlobe.ts`, `verdenGlobe.ts`, the server's routes, the compose file.
No new table is expected: rounds go through `store/practice.ts` as the other globe games do. Stamps for counties would need their own key; leave them out.

| Step | Size |
|---|---|
| Map data and its tests | S |
| Map canvas with two views, taps and keys | M |
| Panel and «Finn fylket» | M |
| Facts for 15 counties, read by a person | S, but needs the owner |
| «Legg Norge» | M |
| Places; riddles; music list | S each |

**Risks**
- **Merge conflict** with «Hør landet»: its worktree already changes `newGames.ts` and `admin.ts`. Build after it.
- **Frame rate on kiosk-2** is assumed, not measured. Try the bare map there before building the game.
- **The room gets crowded:** Se deg om, Platene, Spill, Passet and now Norge. If five is too many, let Norge open only from Norway's own panel.
- **It drifts toward school.** PRODUCT.md says the device is not a learning app and never asks the child questions; her games have since gone past that by the owner's choice.
  Keep it as a place to look around, with the game one press away.

## 7. Open questions for the owner

| # | Question | Our advice |
|---|---|---|
| 1 | Build it at all, and when? | Yes, version one, after «Hør landet» |
| 2 | «Finn fylket» or the jigsaw first? | Finn fylket: better evidence, and most of the round exists. Swap if joy counts more than proof |
| 3 | Mark a home town on the map? | Not in the repo. Oslo is the fixed point, as on the globe. A private setting in /admin could come later |
| 4 | Sami and Kven names: always, or on a tap? | Always on the county's card; the Norwegian name alone on the map, for room |
| 5 | The old county names? | One quiet line on the card where a county was merged. Never asked about |
| 6 | Coats of arms? | No. Small drawings of our own |
| 7 | «Legg Norge» for the five-year-old, with keys and no text? | Wait. See first whether the seven-year-old likes it |
| 8 | Who picks the artists for «Herfra kommer …»? | We propose 30 with sources, the owner strikes |

## 8. Not verified

- All studies were read as abstracts only, from the OpenAlex and Crossref indexes and one university archive; some publishers' own pages refused our script. None is about Norwegian counties, and none about children of exactly seven.
- Nothing was run on kiosk-2 or by touch. The drawing was looked at once, as a still picture in a browser on a Mac.
- What «uhjemlet» in § 165 means for a private teaching game: no court case or statement was looked for.
- The licence of dialect recordings was seen in search results only. MusicBrainz's cover of Norwegian artists was not tested.
- NVE's page on lakes gave 404, so the lakes rest on SNL. Kartverket's list of highest points was opened, but its table did not come with the page.
- Svalbard's S1000 file was not downloaded; its size after simplification is unknown.
