# Every country on the globe: whose land, which names, which figures

Read 2026-12-25. The data is `src/ui/src/veggen/verdenLand.ts`; this note says where each thing in it was read and what
Norway says about the places countries do not agree about. It builds on note 30 (§4.4 the traps, §4.5 the facts).

**Short of time:** §1, then §9 and §10, which are the two lists a person reads through before a release.

## 1. The short version

1. Both maps are covered: 177 shapes at 110m, 241 at 50m. Each has one entry. None is left out.
2. **197 are countries**, exactly Språkrådet's «Navn på stater» (made with Utenriksdepartementet) without Tuvalu, which is on
   neither map, and with Cookøyene, which is in Utenriksdepartementet's (UD's) own list. Palestina and Kosovo are countries here:
   Norway has recognised both.
3. **The map draws four places inside a country that Norway says they are not a part of:** Krym in Russland, Golanhøydene
   and (at 110m) a part of Gaza in Israel, and most of Vest-Sahara in Marokko. `AREAS` in the data catches a tap on them. The
   north of Kypros is a shape of its own on the map, and has a line instead of a flag.
4. **Two things for the owner to decide:** Jerusalem as the capital of both Israel and Palestina (§4), and whether the
   lines in §10 are the ones we want.
5. Figures are Wikidata's (CC0), but for the inhabitants of 50 countries (the World Bank, CC BY 4.0). §5.

## 2. What Norway says, place by place

SPR = [Språkrådet, «Utanlandske stadnamn»](https://sprakradet.no/stedsnavn-og-navn-pa-statsorgan/navnelister-norsk-skrivemate/utanlandske-stadnamn-navn-pa-stater-og-sprak-transkripsjon/utanlandske-stadnamn/),
the State's own list, which says in a few words what each place is. All read 2026-12-25; the date in the table is the source's own.

| Place | What was read | What the map draws | What we say |
|---|---|---|---|
| **Krym** | SPR: «halvøy i Ukraina». Norway joined the [EU's declaration](https://www.regjeringen.no/no/tema/europapolitikk/fusp-erklaringer/2022/ulovlig_annektering/id2903310/) that does not recognise the annexation (7.3.2022) | Inside Russland, both maps | «Krym er en halvøy i Ukraina.» No flag, no clock (the clock there is a side in itself) |
| **Golanhøydene** | SPR: «høgdedrag i Syria ved grensa mot Israel». [Regjeringen](https://www.regjeringen.no/no/aktuelt/opprinnelse_okkupert/id2918219/) (10.6.2022): Israel is what it held before 4 June 1967; the occupied areas are «Golan, Gaza og Vestbredden, inkludert Øst-Jerusalem» | Inside Israel, both maps | «Golanhøydene ligger i Syria, ved grensen til Israel.» |
| **Vestbredden, Gaza** | [Norway recognised Palestina](https://www.regjeringen.no/no/aktuelt/norge-anerkjenner-palestina/id3040194/) from 28 May 2024, on the lines from before 4 June 1967 | A shape of its own with Øst-Jerusalem in it. Gaza is missing at 110m: partly sea, partly Israel | Palestina, a country with its flag. Gaza too (`AREAS`) |
| **Vest-Sahara** | [UD, travel page for Marokko](https://www.regjeringen.no/no/tema/utenrikssaker/reiseinformasjon/velg-land/reiseinfo_marokko/id2424344/) (21.7.2026): a «ikke-selvstyrt territorium»; «Norge har ikke akseptert Marokkos anneksjon». SPR: «omstridd område». The same in the [Storting](https://www.stortinget.no/no/Saker-og-publikasjoner/Sporsmal/Skriftlige-sporsmal-og-svar/Skriftlig-sporsmal/?qnid=62994) (17.12.2020) | Only the strip east of the sand wall is its own shape; the rest is inside Marokko | Its own name, no flag: «Landene er ikke enige om hvem som bestemmer her.» |
| **Kosovo** | [Recognised by the King in Council](https://www.regjeringen.no/en/historical-archive/Stoltenbergs-2nd-Government/Ministry-of-Foreign-Affairs/Nyheter-og-pressemeldinger/pressemeldinger/2008/norway_kosovo/id505130/) 28.3.2008; in both official lists | Its own shape, no number | A country like the others. Serbia's area is given without it |
| **The north of Kypros** | [UD, travel page for Kypros](https://www.regjeringen.no/no/tema/utenrikssaker/reiseinformasjon/velg-land/reiseinfo_kypros/id2414993/) (30.7.2026): «Norge anerkjenner kun Republikken Kypros» | Its own shape, no number | «Nord på Kypros. Norge regner hele øya som ett land: Kypros.» Kypros' figures are for the whole island |
| **Somaliland** | **No Norwegian statement found.** Not in either official list; UD's [travel page for Somalia](https://www.regjeringen.no/no/tema/utenrikssaker/reiseinformasjon/velg-land/reiseinfo_somalia/id2429007/) (12.5.2026) treats it under Somalia. Israel recognised it in December 2025 | Its own shape, no number | Unclear, so its own name and no country: «Landene er ikke enige om Somaliland er et eget land.» |
| **Taiwan** | The foreign minister in the [Storting](https://www.stortinget.no/no/saker-og-publikasjoner/publikasjoner/referater/stortinget/2024-2025/refs-202425-11-19/?m=8) (19.11.2024): the one-China policy stands. [An earlier answer](https://www.stortinget.no/no/Saker-og-publikasjoner/Sporsmal/Skriftlige-sporsmal-og-svar/Skriftlig-sporsmal/?qnid=68609) (22.12.2021): «vi ikke anerkjenner Taiwan». SPR: «øy i Aust-Kina-havet» | Its own shape | «Landene er ikke enige om Taiwan er et eget land.» No flag. Taipei is «hovudstaden på Taiwan» in SPR, so it stands |
| **Hongkong, Macao** | SPR: «område og by i Kina»; «provins i Kina». UD's page for Kina covers both | Hongkong is in Kina at 110m; both are shapes at 50m | «… er en by og et område i Kina.» |
| **Grønland** | [The prime minister](https://www.regjeringen.no/en/whats-new/statement-from-prime-minister-jonas-gahr-store/id3146432/) (17.1.2026): "Greenland is part of the Kingdom of Denmark." SPR: «sjølvstyrt del av Danmark» | Its own shape | «Grønland styrer mye selv, men er en del av Kongeriket Danmark.» |
| **Færøyene** | SPR: «sjølvstyrt del av Danmark» | Only at 50m | The same line |
| **Svalbard, Jan Mayen** | [Svalbardloven § 1](https://lovdata.no/dokument/NL/lov/1925-07-17-11): «Svalbard er en del av kongeriket Norge» | A part of Norge | «Svalbard er en del av Norge.» In `AREAS`, so that it has its own name and fact |
| **Fransk Guyana** | SPR: «fransk landområde i Sør-Amerika» | A part of Frankrike | «… er en del av Frankrike, men ligger i Sør-Amerika.» In `AREAS`, with Guadeloupe, Martinique, Réunion and Mayotte (50m) |
| **Falklandsøyene** | SPR: «britiske øyar». UD, as told by the [Swedish press](https://www.realtid.se/bors-finans/argentina-varnar-norge/) (3.3.2010): Norway takes no side in unsettled border questions. **Nothing newer found** | Its own shape | «Storbritannia styrer øyene. Argentina mener at de er argentinske.» No flag. The same for Sør-Georgia |
| **Ny-Caledonia** | SPR: «fransk territorium i Stillehavet». An agreement of 2025 may change what it is called; no result of a vote was found | Its own shape | «Ny-Caledonia hører til Frankrike, men ligger i Stillehavet.» |
| **Puerto Rico** | SPR: «øy i Vestindia, assosiert med USA» | Its own shape | «Puerto Rico hører til USA, men styrer mye selv.» |
| **Antarktis** | [Bilandsloven](https://lovdata.no/dokument/NL/lov/1930-02-27-3) and [Meld. St. 32 (2014–2015)](https://www.regjeringen.no/en/documents/meld.-st.-32-20142015/id2415997/?ch=1): Norway claims Dronning Maud Land and Peter I Øy; the treaty puts all claims to rest | One shape | «Antarktis er ikke et land. Forskere fra mange land jobber der.» **Never «ingen eier Antarktis»: that is not Norway's view** |
| **Chagosøyene** | SPR: «britisk øygruppe». Britain and Mauritius signed a treaty in May 2025; in October 2026 it was [not in force](https://www.aljazeera.com/news/2026/10/2/uk-mauritius-chagos-sovereignty-deal-stalls-amid-fears-of-further-delays) (seen in a search result only) | Its own shape at 50m | «Landene er ikke enige om hvem som bestemmer her.» Look again in 2027 |
| **Siachenbreen** | Not in SPR. SPR on Kashmir: «delt mellom Pakistan og India» | Its own shape at 50m | «En stor isbre høyt i fjellene. Landene er ikke enige om hvem den hører til.» |

**Where the map already agrees with Norway** (one point tested in each, in both maps): Øst-Jerusalem in Palestina; Donetsk and
Luhansk in Ukraina; Abkhasia and Sør-Ossetia in Georgia; Transnistria in Moldova; Nagorno-Karabakh in Aserbajdsjan.
**Drawn as somebody's and not looked into:** Kashmir (split at the line of control), Aksai Chin (Kina), Arunachal Pradesh
(India), the southern Kurils (Russland), Abyei (Sudan), Halaib (Egypt).

## 3. Tapping a place that is drawn inside another

- `areaAt(landKey(shape), [lon, lat])` first; only when it is empty does the shape itself answer.
- `of` is the country it counts as in «Finn …». Krym is a hit for Ukraina and a miss for Russland; Svalbard is a hit for Norge.
- The rings are wider than the areas, out at sea and over the border. They are only right together with `inside`.
- `landKey` is needed because five shapes have no number and the 50m map has Australia's number twice.
- **Tuvalu is on neither map**, and Gibraltar, Tokelau and Bouvetøya are not either.

## 4. Capitals that need care

UD's [list of countries](https://www.regjeringen.no/no/dep/ud/dep/diplomatiske-forbindelser-og-protokoll/norske-utenriksstasjoner/id2991088/) names a
capital for each. All ours were compared with it.

| Country | Ours | Why |
|---|---|---|
| **Israel, Palestina** | Jerusalem, both | UD lists «Jerusalem*» for both, with the same footnote: the question is for negotiation. Norway's embassy is in Tel Aviv, its office to the Palestinians in Al Ram. SNL writes «ikke internasjonalt anerkjent» for Israel, and Øst-Jerusalem with Ramallah as acting capital for Palestina. **For the owner:** the same city twice may bring a question. The other choice is to show no capital for either |
| Sør-Afrika | Pretoria | UD names three: Pretoria (government), Cape Town (parliament), Bloemfontein (court). We show the first |
| Bolivia | Sucre | UD and SNL. The government sits in La Paz |
| Nederland | Amsterdam | UD and SNL. The government sits in Haag |
| **Ekvatorial-Guinea** | Ciudad de la Paz | Moved by decree 2.1.2026: SNL and Wikidata have it, UD's list still says Malabo. The only one where we do not follow UD |
| Sri Lanka | Colombo | UD. The parliament sits in Sri Jayawardenepura Kotte |
| Tanzania, Burundi, Elfenbenskysten, Benin | Dodoma, Gitega, Yamoussoukro, Porto-Novo | UD. The largest city is another in each |
| Svalbard, Krym, Golanhøydene, the north of Kypros, Somaliland | none | Not countries; a capital would say they were |

## 5. The figures

- **Wikidata**, [CC0](https://www.wikidata.org/wiki/Wikidata:Licensing), through its query service in some fifteen calls: inhabitants with year, area, capital with its point,
  languages, currency, part of the world, borders. The newest figure with a year, the preferred one where two share a year.
- **Left out of Wikidata:** some twenty round figures dated 1 January 2026 without any source. They are old numbers with a new
  date, and some are wrong (Tunisia 37.1 million).
- **The World Bank** ([SP.POP.TOTL](https://data.worldbank.org/indicator/SP.POP.TOTL), CC BY 4.0, 2024) for 50 countries where Wikidata's was more than 6 % away from it, mostly because it
  was from 2017. They are marked «vb» in the rows. Newer national counts were kept even where the two differ.
- Oldest figures left: Armenia 2017, Myanmar 2017, Lesotho 2017, Mauritius 2017, Ny-Caledonia 2017, Paraguay 2017, St. Helena 2016, Sør-Sudan 2017, Trinidad og Tobago 2017.
- **Areas follow the same view as the map lines:** Israel as before June 1967 (20 770), Serbia without Kosovo (77 474), Marokko without
  Vest-Sahara, Pakistan without its part of Kashmir (796 095), Ukraina and Kypros whole. India's figure is India's own and counts all of Kashmir.
- Norge's area has Svalbard and Jan Mayen in it, and Frankrike's its five overseas parts, as the shapes do.
- Languages and the names of the money are written by hand from Wikidata's list, at most four, official ones first. Every currency
  was matched to Wikidata's code. Sør-Afrika has twelve official languages and we show four; India, Bolivia and Zimbabwe have more too.

## 6. Names

- Countries: [«Navn på stater»](https://sprakradet.no/stedsnavn-og-navn-pa-statsorgan/navnelister-norsk-skrivemate/utanlandske-stadnamn-navn-pa-stater-og-sprak-transkripsjon/navn-pa-stater/) (changed 5.10.2026). The rest: SPR, and by hand where it has none.
- It gives two forms for some; ours are Elfenbenskysten, Luxembourg, New Zealand, Myanmar, St. Lucia. **Krym** is its first form, Krim its «traditional» one.
- **Naoero** is Nauru: both official lists have the new name. **Kongo** is the large one (capital Kinshasa), beside Kongo-Brazzaville.
- The browser's own names (Intl.DisplayNames) differ for twelve, among them «Det palestinske området», «Hongkong SAR Kina» and
  «Luxemburg». Use the name in the row. For the forty both are the same (tested).

## 7. Checked against Store norske leksikon

53 countries, the fact box and the text, 2026-12-25:

- Asia (14): Georgia, India, Indonesia, Israel, Japan, Kasakhstan, Kina, Mongolia, Pakistan, Palestina, Sør-Korea, Thailand, Tyrkia, Vietnam
- Europa (17): Frankrike, Færøyene, Hellas, Irland, Italia, Kosovo, Kroatia, Kypros, Nederland, Norge, Russland, Serbia, Spania, Storbritannia, Ukraina, Vatikanstaten, Østerrike
- Afrika (10): Burkina Faso, Eritrea, Etiopia, Kenya, Komorene, Mali, Marokko, Nigeria, Sør-Afrika, Tanzania
- Nord-Amerika (5): Costa Rica, Grønland, Haiti, Jamaica, Mexico
- Sør-Amerika (3): Bolivia, Brasil, Colombia
- Oseania (4): Fiji, New Zealand, Palau, Papua Ny-Guinea

| Field | Did not agree |
|---|---|
| Capital | Israel and Palestina, §4. All others agree |
| Area, over 1 % apart | Frankrike 643 801 (SNL 549 087, without the overseas parts), Israel 20 770 (SNL 22 070, with occupied land), Etiopia 1 129 819 (SNL 1 104 300; its land area is larger than its total), Palau 466 (460) |
| Inhabitants, over 5 % apart | Vatikanstaten 764 in 2023 (SNL about 450 in 2019), Georgia 3.93 million (3.7), Kosovo 1.59 (1.5) |
| Languages | Mali and Burkina Faso: SNL has fransk alone; Wikidata has the African languages as official and not fransk, so ours lists both. Etiopia: SNL amharisk alone, ours three more |
| Money | None |

SNL shuts out the AI companies' own crawlers in its robots.txt. Its pages were therefore read one at a time for this
sample and the facts, not gathered in bulk, and no text is copied. One first page (Sverige) was read by script.

## 8. Neighbours, and facts

- `NEIGHBOURS` was written by hand and is the same as the borders in the 50m map, but for the traps. A test holds it there.
- **Left out on purpose:** Frankrike–Brasil and –Surinam (Fransk Guyana), Frankrike–Nederland (Saint-Martin), Spania–Marokko (Ceuta,
  Melilla), Spania–Storbritannia (Gibraltar), Canada–Danmark (Hans-øya), Kypros–Storbritannia (bases).
- **Do not ask about Marokko:** it also meets Vest-Sahara, which is not a country in the list.
- Polen–Russland is right (Kaliningrad), and so is Norge–Russland.
- Facts: the address and the day stand above each in the code. A word like «størst» needs two sources, or our own rows as the second. A
  test looks for «størst», «lengst», «høyest», «minst» and «eneste».
- **Thrown away when the source was opened:** the dalmatian does not come from Dalmatia, SNL says; and no source read says that
  Italia looks like a boot, so it has its volcanoes instead.
- **Read for note 30 and not opened again here:** Island, Egypt, Australia, Kina, India, Portugal, Sveits, Finland, Canada, Danmark and Filippinene.
- **Weakest:** Vietnam's cave rests on one article from 2011, the penguins of Sør-Afrika on a tourist page.

## 9. All 74 facts, to read through

- **Antarktis:** Keiserpingviner ruger på egg i Antarktis midt på vinteren.
- **Australia:** Nebbdyret i Australia har nebb og legger egg, men er et pattedyr.
- **Belgia:** Både Tintin og smurfene kommer fra Belgia.
- **Bolivia:** Innsjøen Titicaca ligger mellom Bolivia og Peru, 3812 meter over havet.
- **Brasil:** Omtrent halvparten av Brasil er Amazonas, der det vokser en kjempestor regnskog.
- **Canada:** Bare Russland er større enn Canada.
- **Chile:** Chile er et smalt land, men over 4000 kilometer langt.
- **Colombia:** En tidel av alle arter vi kjenner i verden, finnes i Colombia.
- **Costa Rica:** I Costa Rica lever det dovendyr. Mer enn halve landet er skog.
- **Cuba:** Bikolibrien på Cuba er en fugl som bare veier to gram.
- **Danmark:** Danmark har over 400 øyer med navn.
- **Ecuador:** Galápagosøyene hører til Ecuador. Der lever det kjempestore skilpadder.
- **Egypt:** Nilen renner gjennom hele Egypt og ut i Middelhavet.
- **Etiopia:** Folk mener at kaffe ble brukt aller først i Etiopia.
- **Fiji:** Fiji består av over 800 øyer og holmer.
- **Filippinene:** Filippinene består av over 7000 øyer.
- **Finland:** Finland blir kalt «De tusen sjøers land».
- **Frankrike:** Frankrike blir kalt «Sekskanten», for det er formen landet har på kartet.
- **Færøyene:** Navnet Færøyene betyr «saueøyene».
- **Georgia:** Fjellet Sjkhara i Georgia er mer enn dobbelt så høyt som Galdhøpiggen.
- **Grønland:** Grønland er verdens største øy. Det meste er dekket av is.
- **Hellas:** Hellas har over 2000 øyer. Det bor folk på rundt 200 av dem.
- **India:** Over halvparten av alle ville tigre lever i India.
- **Indonesia:** I Indonesia lever komodovaranen, en øgle som blir over to meter lang.
- **Irland:** I Irland finnes det ingen ville slanger.
- **Island:** På Island er det omkring 150 vulkaner.
- **Israel:** Dødehavet er så salt at du flyter uten å svømme.
- **Italia:** Italia har flere aktive vulkaner. To av dem heter Etna og Vesuv.
- **Jamaica:** Reggae er en slags musikk som kommer fra Jamaica.
- **Japan:** I Japan bader ville aper i varme kilder om vinteren.
- **Jordan:** Vannet i Dødehavet er nesten ti ganger så salt som vanlig havvann.
- **Kambodsja:** Kambodsja har mange gamle templer på et sted som heter Angkor.
- **Kasakhstan:** Kasakhstan er det største landet i verden uten kyst mot havet.
- **Kenya:** I Kenya lever det ville løver, elefanter, sjiraffer og hyener.
- **Kina:** Pandaen lever i Kina og spiser nesten bare bambus.
- **Kroatia:** Langs kysten av Kroatia ligger det mange øyer, holmer og skjær.
- **Lesotho:** Lesotho har ett naboland. Sør-Afrika ligger hele veien rundt.
- **Madagaskar:** Dyrene som heter lemurer, kommer fra Madagaskar.
- **Marokko:** I Atlasfjellene i Marokko snør det nesten hver vinter.
- **Mexico:** Hver høst flyr monarksommerfugler helt fra Canada til Mexico.
- **Mongolia:** Omtrent en tredel av Mongolia er en ørken som heter Gobi.
- **Nederland:** En stor del av Nederland ligger lavere enn havet.
- **Nepal:** Fjellet Mount Everest ligger på grensen mellom Nepal og Kina.
- **New Zealand:** Kivien er New Zealands nasjonalfugl, men den kan ikke fly.
- **Nigeria:** I Nigeria snakker folk flere hundre forskjellige språk.
- **Norge:** Norge har mer enn 200 000 øyer, holmer og skjær.
- **Palestina:** Ved Dødehavet ligger landet over 400 meter lavere enn havet.
- **Papua Ny-Guinea:** I Papua Ny-Guinea snakker folk over 800 forskjellige språk.
- **Peru:** Poteten kommer fra fjellene i Sør-Amerika, blant annet i Peru.
- **Polen:** I skogen Białowieża i Polen lever det flere hundre ville bisoner.
- **Portugal:** Omtrent halvparten av all kork i verden kommer fra Portugal.
- **Russland:** Russland er så bredt at det har elleve tidssoner.
- **Rwanda:** I fjellskogen i Rwanda lever det gorillaer.
- **Spania:** Spanias høyeste fjell er en vulkan. Den heter Teide og ligger på Tenerife.
- **Storbritannia:** Storbritannia har fire deler: England, Skottland, Wales og Nord-Irland.
- **Svalbard:** På Svalbard lever det isbjørner og hvalrosser. Begge er fredet.
- **Sveits:** Sveits har fire offisielle språk.
- **Sverige:** Mer enn halvparten av Sverige er skog.
- **Sør-Afrika:** I Sør-Afrika bor det pingviner på en strand like ved Cape Town.
- **Sør-Korea:** Sør-Korea har et eget alfabet. Det heter hangul.
- **Tanzania:** Kilimanjaro i Tanzania er mer enn dobbelt så høyt som Galdhøpiggen.
- **Thailand:** Humleflaggermusen i Thailand veier ikke mer enn to gram.
- **Tsjekkia:** Ordet «robot» er tsjekkisk. Det ble kjent fra et skuespill i 1920.
- **Tyrkia:** Byen Istanbul ligger i to verdensdeler: Europa og Asia.
- **Tyskland:** Skikken med å pynte juletre kommer fra Tyskland.
- **Uganda:** Fjellgorillaen lever blant annet i skogen Bwindi i Uganda.
- **Ukraina:** I Ukraina dyrker de mange solsikker og lager olje av frøene.
- **Ungarn:** Rubiks kube ble funnet opp av en arkitekt fra Ungarn.
- **USA:** Kløften Grand Canyon er 447 kilometer lang og over en kilometer dyp.
- **Vatikanstaten:** Hele Vatikanstaten ligger inne i byen Roma.
- **Vietnam:** Hula Son Doong i Vietnam er så stor at det vokser høye trær inni den.
- **Zambia:** Fossen Victoriafallene ligger på grensen mellom Zambia og Zimbabwe.
- **Zimbabwe:** Fossen Victoriafallene heter også Mosi-oa-tunya. Det betyr «buldrende røyk».
- **Østerrike:** Alpene dekker mer enn halvparten av Østerrike.

## 10. All 55 lines about places, to read through

She reads these in place of a flag.

- **Amerikansk Samoa:** Øyene hører til USA.
- **Anguilla:** Øya hører til Storbritannia.
- **Antarktis:** Antarktis er ikke et land. Forskere fra mange land jobber der.
- **Aruba:** Aruba styrer mye selv, men er en del av Kongeriket Nederland.
- **Ashmore- og Cartierøyene:** Øyene hører til Australia. Ingen mennesker bor her.
- **Bermuda:** Øyene hører til Storbritannia.
- **Bonaire:** Bonaire hører til Nederland, men ligger i Karibia.
- **Caymanøyene:** Øyene hører til Storbritannia.
- **Chagosøyene:** Landene er ikke enige om hvem som bestemmer her.
- **Christmasøya og Kokosøyene:** Øyene hører til Australia, men ligger nærmere Indonesia.
- **Curaçao:** Curaçao styrer mye selv, men er en del av Kongeriket Nederland.
- **De amerikanske Jomfruøyer:** Øyene hører til USA.
- **De britiske Jomfruøyer:** Øyene hører til Storbritannia.
- **De franske sørterritorier:** Øyene hører til Frankrike. Her bor det bare forskere og noen som hjelper dem.
- **Falklandsøyene:** Storbritannia styrer øyene. Argentina mener at de er argentinske.
- **Fransk Guyana:** Fransk Guyana er en del av Frankrike, men ligger i Sør-Amerika.
- **Fransk Polynesia:** Øyene hører til Frankrike, men styrer mye selv.
- **Færøyene:** Færøyene styrer mye selv, men er en del av Kongeriket Danmark.
- **Golanhøydene:** Golanhøydene ligger i Syria, ved grensen til Israel.
- **Grønland:** Grønland styrer mye selv, men er en del av Kongeriket Danmark.
- **Guadeloupe:** Guadeloupe er en del av Frankrike, men ligger i Karibia.
- **Guam:** Øya hører til USA.
- **Guernsey:** Øya styrer mye selv, men hører til Storbritannia.
- **Heardøya og McDonaldøyene:** Øyene hører til Australia. Ingen mennesker bor her.
- **Hongkong:** Hongkong er en by og et område i Kina.
- **Jan Mayen:** Jan Mayen er en del av Norge.
- **Jersey:** Øya styrer mye selv, men hører til Storbritannia.
- **Krym:** Krym er en halvøy i Ukraina.
- **Macao:** Macao er en by og et område i Kina.
- **Man:** Øya styrer mye selv, men hører til Storbritannia.
- **Martinique:** Martinique er en del av Frankrike, men ligger i Karibia.
- **Mayotte:** Mayotte hører til Frankrike, men ligger ved Afrika.
- **Montserrat:** Øya hører til Storbritannia.
- **Nord på Kypros:** Norge regner hele øya som ett land: Kypros.
- **Nord-Marianene:** Øyene hører til USA, men styrer mye selv.
- **Norfolkøya:** Øya hører til Australia.
- **Ny-Caledonia:** Ny-Caledonia hører til Frankrike, men ligger i Stillehavet.
- **Pitcairnøyene:** Øyene hører til Storbritannia. Bare rundt 50 mennesker bor her.
- **Puerto Rico:** Puerto Rico hører til USA, men styrer mye selv.
- **Réunion:** Réunion er en del av Frankrike, men ligger i Indiahavet.
- **Saba og Sint Eustatius:** Øyene hører til Nederland, men ligger i Karibia.
- **Saint-Barthélemy:** Øya hører til Frankrike.
- **Saint-Martin:** Saint-Martin hører til Frankrike. Resten av øya er nederlandsk.
- **Saint-Pierre-et-Miquelon:** Øyene hører til Frankrike, men ligger ved Canada.
- **Siachenbreen:** En stor isbre høyt i fjellene. Landene er ikke enige om hvem den hører til.
- **Sint Maarten:** Sint Maarten er en del av Kongeriket Nederland. Resten av øya er fransk.
- **Somaliland:** Landene er ikke enige om Somaliland er et eget land.
- **St. Helena:** Øya hører til Storbritannia.
- **Svalbard:** Svalbard er en del av Norge.
- **Sør-Georgia:** Storbritannia styrer øyene. Argentina mener at de er argentinske.
- **Taiwan:** Landene er ikke enige om Taiwan er et eget land.
- **Turks- og Caicosøyene:** Øyene hører til Storbritannia.
- **Vest-Sahara:** Landene er ikke enige om hvem som bestemmer her.
- **Wallis- og Futunaøyene:** Øyene hører til Frankrike, men ligger i Stillehavet.
- **Åland:** Åland er en del av Finland, men styrer mye selv.
