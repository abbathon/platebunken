// Every country and area on the globe (world-atlas 110m and 50m), so that a tap anywhere on land
// has an answer. Where each thing was read, what Norway says about each area, and the lists to
// read through before a release: docs/research/31-countries.md.
//
// Whose land it is follows Norway's official view, never the map's: the map draws who is in
// control (AREAS below). Names: Språkrådet's «Navn på stater» and «Utanlandske stadnamn», capitals
// as Utenriksdepartementet lists them.
// Figures: Wikidata (CC0), read 2026-12-25. Inhabitants with «vb» after the year: the World Bank's
// SP.POP.TOTL for 2024 (CC BY 4.0), where Wikidata's figure was old or far off.

export interface Land {
  /** The shape's id in world-atlas (ISO numeric, as text with zeros); a shape without one has a key of its own, by its name in the map. */
  id: string;
  /** ISO alpha-2, lower case, for the flag; null where there is none or where we do not say. */
  cc: string | null;
  /** The name in Norwegian, as Norway's authorities write it. */
  name: string;
  capital: string | null;
  /** The capital, [lon, lat], two decimals: for the line and the kilometres from Oslo. */
  capitalAt: [number, number] | null;
  /** IANA time zone of the capital, for the clock. */
  zone: string | null;
  languages: string[];
  /** Inhabitants and the year of the figure. */
  people: { n: number; year: number } | null;
  /** Km2, rounded. */
  area: number | null;
  continent: "Europa" | "Asia" | "Afrika" | "Nord-Amerika" | "Sør-Amerika" | "Oseania" | "Antarktis";
  /** "norske kroner". */
  currency: string | null;
  /** One small fact, at most 90 characters, in our own words. Only where one is checked. */
  fact?: string;
  /** Not a country of its own, or whose it is is not agreed: one short, neutral line she reads in place of a flag. */
  area_note?: string;
}

/**
 * The key of a shape on the map, the same as Land.id: its number, or its name where it has none.
 * The 50m map has Australia's number twice, the second time on two sandbanks: they go by name.
 */
export const landKey = (f: { id?: string | number; properties?: { name?: string } | null }): string => {
  const name = f.properties?.name ?? "";
  return f.id === undefined || name === "Ashmore and Cartier Is." ? name : String(f.id).padStart(3, "0");
};

const PART: Record<string, Land["continent"]> = { EU: "Europa", AS: "Asia", AF: "Afrika", NA: "Nord-Amerika", SA: "Sør-Amerika", OS: "Oseania", AN: "Antarktis" };

// id | flag | name | capital | lon,lat | zone | languages, official first | inhabitants year [vb] | km2 | part of the world | money
const ROWS = `
004|af|Afghanistan|Kabul|69.17,34.53|Asia/Kabul|pashto, dari|41454761 2023|652230|AS|afghani
008|al|Albania|Tirana|19.82,41.33|Europe/Tirane|albansk|2377128 2024 vb|28748|EU|albanske lek
010||Antarktis||||||14106900|AN|
012|dz|Algerie|Alger|3.06,36.78|Africa/Algiers|arabisk, berbisk|46164219 2023|2381741|AF|algeriske dinarer
016|as|Amerikansk Samoa|Pago Pago|-170.7,-14.28|Pacific/Pago_Pago|samoansk, engelsk|49710 2020|199|OS|amerikanske dollar
020|ad|Andorra|Andorra la Vella|1.52,42.51|Europe/Andorra|katalansk|89752 2026|468|EU|euro
024|ao|Angola|Luanda|13.23,-8.81|Africa/Luanda|portugisisk|36749906 2023|1246700|AF|angolanske kwanza
028|ag|Antigua og Barbuda|St. John's|-61.84,17.12|America/Antigua|engelsk|93772 2024 vb|440|NA|østkaribiske dollar
031|az|Aserbajdsjan|Baku|49.84,40.37|Asia/Baku|aserbajdsjansk|10180770 2023|86600|AS|aserbajdsjanske manat
032|ar|Argentina|Buenos Aires|-58.38,-34.6|America/Argentina/Buenos_Aires|spansk|47327407 2022|2780085|SA|argentinske pesos
036|au|Australia|Canberra|149.13,-35.29|Australia/Sydney|engelsk|27614411 2025|7688287|OS|australske dollar
040|at|Østerrike|Wien|16.37,48.21|Europe/Vienna|tysk|8979894 2022|83879|EU|euro
044|bs|Bahamas|Nassau|-77.34,25.08|America/Nassau|engelsk|399440 2023|13878|NA|bahamanske dollar
048|bh|Bahrain|Manama|50.58,26.22|Asia/Bahrain|arabisk|1569666 2023|786|AS|bahrainske dinarer
050|bd|Bangladesh|Dhaka|90.39,23.73|Asia/Dhaka|bengali|175686899 2025|147570|AS|taka
051|am|Armenia|Jerevan|44.51,40.18|Asia/Yerevan|armensk|2930450 2017|29743|AS|armenske dram
052|bb|Barbados|Bridgetown|-59.62,13.1|America/Barbados|engelsk|282467 2024 vb|439|NA|barbadiske dollar
056|be|Belgia|Brussel|4.35,50.85|Europe/Brussels|nederlandsk, fransk, tysk|11825551 2025|30688|EU|euro
060|bm|Bermuda|Hamilton|-64.78,32.3|Atlantic/Bermuda|engelsk|63179 2024|53|NA|bermudiske dollar
064|bt|Bhutan|Thimpu|89.63,27.47|Asia/Thimphu|dzongkha|796682 2025|38394|AS|ngultrum
068|bo|Bolivia|Sucre|-65.26,-19.05|America/La_Paz|spansk, quechua, aymara, guaraní|12244159 2023|1098581|SA|bolivianos
070|ba|Bosnia-Hercegovina|Sarajevo|18.41,43.86|Europe/Sarajevo|bosnisk, kroatisk, serbisk|3164253 2024 vb|51209|EU|konvertible mark
072|bw|Botswana|Gaborone|25.91,-24.66|Africa/Gaborone|engelsk, setswana|2480244 2023|581737|AF|pula
076|br|Brasil|Brasília|-47.88,-15.79|America/Sao_Paulo|portugisisk|214211951 2026|8509361|SA|brasilianske real
084|bz|Belize|Belmopan|-88.77,17.25|America/Belize|engelsk|411106 2023|22966|NA|beliziske dollar
086||Chagosøyene|||Indian/Chagos|||60|AF|
090|sb|Salomonøyene|Honiara|159.95,-9.43|Pacific/Guadalcanal|engelsk|819198 2024 vb|28400|OS|salomonske dollar
092|vg|De britiske Jomfruøyer|Road Town|-64.62,18.43|America/Tortola|engelsk|39369 2023|153|NA|amerikanske dollar
096|bn|Brunei|Bandar Seri Begawan|114.92,4.92|Asia/Brunei|malayisk|458949 2023|5765|AS|bruneiske dollar
100|bg|Bulgaria|Sofia|23.32,42.7|Europe/Sofia|bulgarsk|6423207 2025|110994|EU|euro
104|mm|Myanmar|Naypyidaw|96.11,19.75|Asia/Yangon|burmesisk|53370609 2017|676577|AS|kyat
108|bi|Burundi|Gitega|29.93,-3.43|Africa/Bujumbura|kirundi, fransk, engelsk|13689450 2023|27834|AF|burundiske franc
112|by|Belarus|Minsk|27.56,53.9|Europe/Minsk|belarusisk, russisk|9056080 2026|207597|EU|belarusiske rubler
116|kh|Kambodsja|Phnom Penh|104.92,11.57|Asia/Phnom_Penh|khmer|17423880 2023|181035|AS|riel
120|cm|Kamerun|Yaoundé|11.52,3.86|Africa/Douala|fransk, engelsk|28372687 2023|475442|AF|CFA-franc
124|ca|Canada|Ottawa|-75.69,45.42|America/Toronto|engelsk, fransk|41798407 2026|9984670|NA|kanadiske dollar
132|cv|Kapp Verde|Praia|-23.51,14.92|Atlantic/Cape_Verde|portugisisk, kappverdisk kreol|555988 2020|4033|AF|kappverdiske escudos
136|ky|Caymanøyene|George Town|-81.38,19.3|America/Cayman|engelsk|88833 2024|262|NA|caymanske dollar
140|cf|Den sentralafrikanske republikk|Bangui|18.56,4.37|Africa/Bangui|sango, fransk|5152421 2023|622984|AF|CFA-franc
144|lk|Sri Lanka|Colombo|79.86,6.93|Asia/Colombo|singalesisk, tamil|22037000 2023|65610|AS|srilankiske rupier
148|td|Tsjad|Ndjamena|15.05,12.11|Africa/Ndjamena|arabisk, fransk|19319064 2023|1284000|AF|CFA-franc
152|cl|Chile|Santiago|-70.65,-33.44|America/Santiago|spansk|19458000 2021|756102|SA|chilenske pesos
156|cn|Kina|Beijing|116.41,39.9|Asia/Shanghai|kinesisk|1404890000 2025|9562910|AS|yuan
158||Taiwan|Taipei|121.56,25.04|Asia/Taipei|kinesisk|23262544 2026|36197|AS|taiwanske dollar
170|co|Colombia|Bogotá|-74.08,4.61|America/Bogota|spansk|52321152 2023|1141748|SA|colombianske pesos
174|km|Komorene|Moroni|43.25,-11.7|Indian/Comoro|komorisk, arabisk, fransk|902348 2022|1861|AF|komoriske franc
178|cg|Kongo-Brazzaville|Brazzaville|15.27,-4.27|Africa/Brazzaville|fransk|6278845 2024|342000|AF|CFA-franc
180|cd|Kongo|Kinshasa|15.31,-4.32|Africa/Kinshasa|fransk, lingala, swahili|105789731 2023|2345410|AF|kongolesiske franc
184|ck|Cookøyene|Avarua|-159.77,-21.21|Pacific/Rarotonga|engelsk, rarotongansk|14222 2023|240|OS|newzealandske dollar
188|cr|Costa Rica|San José|-84.08,9.93|America/Costa_Rica|spansk|5265575 2024|51180|NA|costaricanske colones
191|hr|Kroatia|Zagreb|15.98,45.81|Europe/Zagreb|kroatisk|3871833 2021|56594|EU|euro
192|cu|Cuba|Havanna|-82.36,23.14|America/Havana|spansk|10985974 2023|109884|NA|cubanske pesos
196|cy|Kypros|Nikosia|33.37,35.17|Asia/Nicosia|gresk, tyrkisk|1344976 2023|9242|EU|euro
203|cz|Tsjekkia|Praha|14.42,50.09|Europe/Prague|tsjekkisk|10909500 2025|78871|EU|tsjekkiske koruna
204|bj|Benin|Porto-Novo|2.62,6.48|Africa/Porto-Novo|fransk|14111034 2023|114763|AF|CFA-franc
208|dk|Danmark|København|12.57,55.68|Europe/Copenhagen|dansk|5822863 2020|42925|EU|danske kroner
212|dm|Dominica|Roseau|-61.38,15.3|America/Dominica|engelsk|66205 2024 vb|751|NA|østkaribiske dollar
214|do|Den dominikanske republikk|Santo Domingo|-69.94,18.46|America/Santo_Domingo|spansk|10760028 2022|48671|NA|dominikanske pesos
218|ec|Ecuador|Quito|-78.51,-0.22|America/Guayaquil|spansk|16938986 2022|257204|SA|amerikanske dollar
222|sv|El Salvador|San Salvador|-89.19,13.7|America/El_Salvador|spansk|6029976 2024|21041|NA|amerikanske dollar
226|gq|Ekvatorial-Guinea|Ciudad de la Paz|10.82,1.59|Africa/Malabo|spansk, fransk, portugisisk|1847549 2023|28051|AF|CFA-franc
231|et|Etiopia|Addis Abeba|38.75,9.04|Africa/Addis_Ababa|amharisk, oromo, tigrinja, somali|128691692 2023|1129819|AF|etiopiske birr
232|er|Eritrea|Asmara|38.92,15.33|Africa/Asmara|tigrinja, arabisk, engelsk|3497000 2019|117600|AF|nakfa
233|ee|Estland|Tallinn|24.75,59.44|Europe/Tallinn|estisk|1369995 2025|45335|EU|euro
234|fo|Færøyene|Tórshavn|-6.77,62.01|Atlantic/Faroe|færøysk, dansk|54149 2023|1399|EU|danske kroner
238||Falklandsøyene|Port Stanley|-57.85,-51.69|Atlantic/Stanley|engelsk|3662 2021|12173|SA|falklandske pund
239||Sør-Georgia|||Atlantic/South_Georgia|||4066|AN|
242|fj|Fiji|Suva|178.44,-18.13|Pacific/Fiji|engelsk, fijiansk, hindi|926276 2018|18274|OS|fijianske dollar
246|fi|Finland|Helsingfors|24.94,60.17|Europe/Helsinki|finsk, svensk|5652881 2025|338478|EU|euro
248|ax|Åland|Mariehamn|19.94,60.1|Europe/Mariehamn|svensk|30836 2025|1583|EU|euro
250|fr|Frankrike|Paris|2.35,48.86|Europe/Paris|fransk|68605616 2025|643801|EU|euro
258|pf|Fransk Polynesia|Papeete|-149.57,-17.54|Pacific/Tahiti|fransk, tahitisk|278786 2022|4167|OS|CFP-franc
260|tf|De franske sørterritorier|||Indian/Kerguelen|fransk||7829|AN|euro
262|dj|Djibouti|Djibouti|43.15,11.6|Africa/Djibouti|fransk, arabisk|1152944 2023|23200|AF|djiboutiske franc
266|ga|Gabon|Libreville|9.44,0.41|Africa/Libreville|fransk|2538952 2024 vb|267667|AF|CFA-franc
268|ge|Georgia|Tbilisi|44.79,41.72|Asia/Tbilisi|georgisk|3929581 2024|69700|AS|lari
270|gm|Gambia|Banjul|-16.58,13.45|Africa/Banjul|engelsk|2639916 2021|11300|AF|dalasi
275|ps|Palestina|Jerusalem|35.22,31.78|Asia/Hebron|arabisk|5227193 2021|6020|AS|israelske shekel
276|de|Tyskland|Berlin|13.38,52.52|Europe/Berlin|tysk|83467117 2025|357588|EU|euro
288|gh|Ghana|Accra|-0.2,5.56|Africa/Accra|engelsk|32833031 2021|238535|AF|cedi
296|ki|Kiribati|Sør-Tarawa|172.97,1.33|Pacific/Tarawa|kiribatisk, engelsk|134518 2024|811|OS|australske dollar
300|gr|Hellas|Aten|23.73,37.98|Europe/Athens|gresk|10566531 2022|131957|EU|euro
304|gl|Grønland|Nuuk|-51.73,64.17|America/Nuuk|grønlandsk|56542 2025|2166086|NA|danske kroner
308|gd|Grenada|St. George's|-61.75,12.05|America/Grenada|engelsk|114299 2023|348|NA|østkaribiske dollar
316|gu|Guam|Hagåtña|144.75,13.48|Pacific/Guam|engelsk, chamorro|153836 2020|544|OS|amerikanske dollar
320|gt|Guatemala|Guatemala by|-90.51,14.64|America/Guatemala|spansk|18406359 2024 vb|108889|NA|quetzal
324|gn|Guinea|Conakry|-13.71,9.51|Africa/Conakry|fransk|17521167 2025|245857|AF|guineanske franc
328|gy|Guyana|Georgetown|-58.15,6.81|America/Guyana|engelsk|878674 2022|214970|SA|guyanske dollar
332|ht|Haiti|Port-au-Prince|-72.34,18.55|America/Port-au-Prince|haitisk, fransk|11772557 2024 vb|27750|NA|gourde
334|hm|Heardøya og McDonaldøyene||||||368|AN|
336|va|Vatikanstaten|Vatikanstaten|12.45,41.9|Europe/Vatican|italiensk, latin|764 2023|0.44|EU|euro
340|hn|Honduras|Tegucigalpa|-87.2,14.11|America/Tegucigalpa|spansk|11002356 2025|112492|NA|lempira
344|hk|Hongkong|||Asia/Hong_Kong|kinesisk, engelsk|7413070 2021|1114|AS|hongkongdollar
348|hu|Ungarn|Budapest|19.04,47.5|Europe/Budapest|ungarsk|9489000 2025|93011|EU|ungarske forint
352|is|Island|Reykjavík|-21.93,64.15|Atlantic/Reykjavik|islandsk|376248 2022|103004|EU|islandske kroner
356|in|India|New Delhi|77.21,28.61|Asia/Kolkata|hindi, engelsk|1450935791 2024 vb|3287593|AS|indiske rupier
360|id|Indonesia|Jakarta|106.83,-6.18|Asia/Jakarta|indonesisk|275439000 2021|1916907|AS|indonesiske rupiah
364|ir|Iran|Teheran|51.39,35.69|Asia/Tehran|persisk|92417700 2025|1648195|AS|iranske rial
368|iq|Irak|Bagdad|44.37,33.32|Asia/Baghdad|arabisk, kurdisk|46042015 2024 vb|437072|AS|irakiske dinarer
372|ie|Irland|Dublin|-6.26,53.35|Europe/Dublin|irsk, engelsk|5149139 2022|69797|EU|euro
376|il|Israel|Jerusalem|35.22,31.78|Asia/Jerusalem|hebraisk, arabisk|9840000 2023|20770|AS|israelske shekel
380|it|Italia|Roma|12.48,41.89|Europe/Rome|italiensk|58850717 2023|302068|EU|euro
384|ci|Elfenbenskysten|Yamoussoukro|-5.27,6.82|Africa/Abidjan|fransk|31165654 2023|322463|AF|CFA-franc
388|jm|Jamaica|Kingston|-76.79,17.97|America/Jamaica|engelsk|2734093 2019|10992|NA|jamaicanske dollar
392|jp|Japan|Tokyo|139.69,35.69|Asia/Tokyo|japansk|123802000 2024|377974|AS|japanske yen
398|kz|Kasakhstan|Astana|71.43,51.13|Asia/Almaty|kasakhisk, russisk|20139914 2024|2724910|AS|tenge
400|jo|Jordan|Amman|35.93,31.93|Asia/Amman|arabisk|11552876 2024 vb|89341|AS|jordanske dinarer
404|ke|Kenya|Nairobi|36.82,-1.29|Africa/Nairobi|swahili, engelsk|56432944 2024 vb|581309|AF|kenyanske shilling
408|kp|Nord-Korea|Pyongyang|125.75,39.02|Asia/Pyongyang|koreansk|26418204 2023|120540|AS|nordkoreanske won
410|kr|Sør-Korea|Seoul|126.99,37.56|Asia/Seoul|koreansk|51628117 2022|100295|AS|sørkoreanske won
414|kw|Kuwait|Kuwait by|47.98,29.38|Asia/Kuwait|arabisk|4897263 2024 vb|17818|AS|kuwaitiske dinarer
417|kg|Kirgisistan|Bisjkek|74.57,42.87|Asia/Bishkek|kirgisisk, russisk|7281800 2025|199951|AS|som
418|la|Laos|Vientiane|102.63,17.98|Asia/Vientiane|laotisk|7769819 2024 vb|236800|AS|kip
422|lb|Libanon|Beirut|35.51,33.89|Asia/Beirut|arabisk|5805962 2024 vb|10452|AS|libanesiske pund
426|ls|Lesotho|Maseru|27.48,-29.31|Africa/Maseru|sotho, engelsk|2233339 2017|30355|AF|loti
428|lv|Latvia|Riga|24.11,56.95|Europe/Riga|latvisk|1845096 2026|64594|EU|euro
430|lr|Liberia|Monrovia|-10.8,6.31|Africa/Monrovia|engelsk|5612817 2024 vb|111369|AF|liberiske dollar
434|ly|Libya|Tripoli|13.19,32.89|Africa/Tripoli|arabisk|7381023 2024|1759540|AF|libyske dinarer
438|li|Liechtenstein|Vaduz|9.52,47.14|Europe/Vaduz|tysk|40451 2024 vb|160|EU|sveitsiske franc
440|lt|Litauen|Vilnius|25.28,54.69|Europe/Vilnius|litauisk|2860002 2023|65300|EU|euro
442|lu|Luxembourg|Luxembourg|6.13,49.61|Europe/Luxembourg|luxembourgsk, fransk, tysk|690959 2026|2593|EU|euro
446|mo|Macao|||Asia/Macau|kinesisk, portugisisk|682100 2021|118|AS|pataca
450|mg|Madagaskar|Antananarivo|47.52,-18.91|Indian/Antananarivo|gassisk, fransk|31964956 2024|587295|AF|ariary
454|mw|Malawi|Lilongwe|33.77,-13.99|Africa/Blantyre|engelsk, chewa|21655286 2024 vb|118484|AF|malawiske kwacha
458|my|Malaysia|Kuala Lumpur|101.7,3.15|Asia/Kuala_Lumpur|malayisk|34231700 2025|330803|AS|ringgit
462|mv|Maldivene|Malé|73.51,4.17|Indian/Maldives|dhivehi|527799 2024 vb|298|AS|rufiyaa
466|ml|Mali|Bamako|-7.99,12.65|Africa/Bamako|bambara, fulfulde, fransk|24478595 2024 vb|1241231|AF|CFA-franc
470|mt|Malta|Valletta|14.51,35.9|Europe/Malta|maltesisk, engelsk|553214 2023|316|EU|euro
478|mr|Mauritania|Nouakchott|-15.98,18.09|Africa/Nouakchott|arabisk|5169395 2024 vb|1030700|AF|ouguiya
480|mu|Mauritius|Port Louis|57.5,-20.16|Indian/Mauritius|engelsk, fransk|1264613 2017|2040|AF|mauritiske rupier
484|mx|Mexico|Mexico by|-99.14,19.35|America/Mexico_City|spansk, nahuatl|132274416 2024|1960647|NA|meksikanske pesos
492|mc|Monaco|Monaco|7.42,43.73|Europe/Monaco|fransk|38857 2025|2|EU|euro
496|mn|Mongolia|Ulaanbaatar|106.91,47.92|Asia/Ulaanbaatar|mongolsk|3409939 2021|1564116|AS|tugrik
498|md|Moldova|Chișinău|28.84,47.02|Europe/Chisinau|rumensk|2409207 2024|33844|EU|moldovske leu
499|me|Montenegro|Podgorica|19.26,42.44|Europe/Podgorica|montenegrinsk, serbisk|617213 2022|13883|EU|euro
500|ms|Montserrat|Brades|-62.21,16.79|America/Montserrat|engelsk|5440 2023|102|NA|østkaribiske dollar
504|ma|Marokko|Rabat|-6.84,34.02|Africa/Casablanca|arabisk, berbisk|36828330 2024|446550|AF|marokkanske dirham
508|mz|Mosambik|Maputo|32.57,-25.97|Africa/Maputo|portugisisk|34631766 2024 vb|801590|AF|metical
512|om|Oman|Muscat|58.59,23.61|Asia/Muscat|arabisk|5281538 2024 vb|309500|AS|omanske rial
516|na|Namibia|Windhoek|17.08,-22.57|Africa/Windhoek|engelsk|3030131 2024 vb|825615|AF|namibiske dollar
520|nr|Naoero|Yaren|166.92,-0.55|Pacific/Nauru|naurisk, engelsk|11947 2024 vb|21|OS|australske dollar
524|np|Nepal|Katmandu|85.32,27.71|Asia/Kathmandu|nepali|29164578 2021|147181|AS|nepalske rupier
528|nl|Nederland|Amsterdam|4.88,52.37|Europe/Amsterdam|nederlandsk, frisisk|17942942 2024|41543|EU|euro
531|cw|Curaçao|Willemstad|-68.94,12.11|America/Curacao|papiamento, nederlandsk, engelsk|152849 2023|444|NA|karibiske gylden
533|aw|Aruba|Oranjestad|-70.04,12.52|America/Aruba|papiamento, nederlandsk|106739 2022|193|NA|arubiske floriner
534|sx|Sint Maarten|Philipsburg|-63.04,18.02|America/Lower_Princes|nederlandsk, engelsk|43847 2020|34|NA|karibiske gylden
540|nc|Ny-Caledonia|Nouméa|166.45,-22.27|Pacific/Noumea|fransk|278500 2017|18576|OS|CFP-franc
548|vu|Vanuatu|Port Vila|168.32,-17.73|Pacific/Efate|bislama, engelsk, fransk|327777 2024 vb|12190|OS|vatu
554|nz|New Zealand|Wellington|174.78,-41.29|Pacific/Auckland|engelsk, maori|5307800 2024|268021|OS|newzealandske dollar
558|ni|Nicaragua|Managua|-86.27,12.15|America/Managua|spansk|7005764 2025|120340|NA|córdoba
562|ne|Niger|Niamey|2.12,13.52|Africa/Niamey|hausa, fransk|27032412 2024 vb|1267000|AF|CFA-franc
566|ng|Nigeria|Abuja|7.49,9.06|Africa/Lagos|engelsk|232679478 2024 vb|923768|AF|naira
570|nu|Niue|Alofi|-169.92,-19.06|Pacific/Niue|niueansk, engelsk|1821 2025|260|OS|newzealandske dollar
574|nf|Norfolkøya|Kingston|167.97,-29.05|Pacific/Norfolk|engelsk, norfuk|2188 2021|35|OS|australske dollar
578|no|Norge|Oslo|10.74,59.91|Europe/Oslo|norsk, samisk|5627400 2026|385207|EU|norske kroner
580|mp|Nord-Marianene|Saipan|145.75,15.21|Pacific/Saipan|engelsk, chamorro, karolinsk|51475 2022|464|OS|amerikanske dollar
583|fm|Mikronesiaføderasjonen|Palikir|158.19,6.92|Pacific/Pohnpei|engelsk|75817 2023|702|OS|amerikanske dollar
584|mh|Marshalløyene|Majuro|171.38,7.09|Pacific/Majuro|marshallesisk, engelsk|37548 2024 vb|181|OS|amerikanske dollar
585|pw|Palau|Ngerulmud|134.62,7.5|Pacific/Palau|palauisk, engelsk|17695 2024 vb|466|OS|amerikanske dollar
586|pk|Pakistan|Islamabad|73.04,33.7|Asia/Karachi|urdu, engelsk|255219554 2025|796095|AS|pakistanske rupier
591|pa|Panama|Panama by|-79.53,8.97|America/Panama|spansk|4570133 2025|74177|NA|balboa og amerikanske dollar
598|pg|Papua Ny-Guinea|Port Moresby|147.15,-9.48|Pacific/Port_Moresby|tok pisin, engelsk, hiri motu|10576502 2024 vb|462840|OS|kina
600|py|Paraguay|Asunción|-57.63,-25.28|America/Asuncion|spansk, guaraní|6811297 2017|406756|SA|guaraní
604|pe|Peru|Lima|-77.04,-12.06|America/Lima|spansk, quechua, aymara|34157732 2025|1285216|SA|sol
608|ph|Filippinene|Manila|120.98,14.6|Asia/Manila|filipino, engelsk|112729484 2024|343448|AS|filippinske pesos
612|pn|Pitcairnøyene|Adamstown|-130.1,-25.07|Pacific/Pitcairn|engelsk|47 2021|46|OS|newzealandske dollar
616|pl|Polen|Warszawa|21.01,52.23|Europe/Warsaw|polsk|37563071 2024|312683|EU|polske zloty
620|pt|Portugal|Lisboa|-9.14,38.71|Europe/Lisbon|portugisisk|10347892 2021|92225|EU|euro
624|gw|Guinea-Bissau|Bissau|-15.58,11.86|Africa/Bissau|portugisisk|2201352 2024 vb|36125|AF|CFA-franc
626|tl|Øst-Timor|Dili|125.58,-8.55|Asia/Dili|tetum, portugisisk|1400638 2024|14919|AS|amerikanske dollar
630|pr|Puerto Rico|San Juan|-66.12,18.47|America/Puerto_Rico|spansk, engelsk|3285874 2020|9104|NA|amerikanske dollar
634|qa|Qatar|Doha|51.53,25.29|Asia/Qatar|arabisk|3143491 2024 vb|11437|AS|qatarske rial
642|ro|Romania|București|26.1,44.41|Europe/Bucharest|rumensk|19053815 2022|238397|EU|rumenske leu
643|ru|Russland|Moskva|37.62,55.75|Europe/Moscow|russisk|146119928 2025|17098246|EU|russiske rubler
646|rw|Rwanda|Kigali|30.11,-1.95|Africa/Kigali|kinyarwanda, engelsk, fransk, swahili|14569341 2025|26338|AF|rwandiske franc
652|bl|Saint-Barthélemy|Gustavia|-62.85,17.9|America/St_Barthelemy|fransk|10124 2018|25|NA|euro
654|sh|St. Helena|Jamestown|-5.72,-15.93|Atlantic/St_Helena|engelsk|5633 2016|394|AF|sankthelenske pund
659|kn|St. Kitts og Nevis|Basseterre|-62.73,17.3|America/St_Kitts|engelsk|46922 2025|272|NA|østkaribiske dollar
660|ai|Anguilla|The Valley|-63.05,18.22|America/Anguilla|engelsk|16293 2025|98|NA|østkaribiske dollar
662|lc|St. Lucia|Castries|-60.99,14.01|America/St_Lucia|engelsk|167591 2023|617|NA|østkaribiske dollar
663|mf|Saint-Martin|Marigot|-63.08,18.07|America/Marigot|fransk|32358 2020|56|NA|euro
666|pm|Saint-Pierre-et-Miquelon|Saint-Pierre|-56.18,46.78|America/Miquelon|fransk|5974 2019|242|NA|euro
670|vc|St. Vincent og Grenadinene|Kingstown|-61.23,13.16|America/St_Vincent|engelsk|100616 2024 vb|389|NA|østkaribiske dollar
674|sm|San Marino|San Marino|12.45,43.93|Europe/San_Marino|italiensk|34167 2026|61|EU|euro
678|st|São Tomé og Príncipe|São Tomé|6.73,0.34|Africa/Sao_Tome|portugisisk|235536 2024 vb|1001|AF|dobra
682|sa|Saudi-Arabia|Riyadh|46.72,24.64|Asia/Riyadh|arabisk|35300280 2024 vb|2250000|AS|saudiarabiske riyal
686|sn|Senegal|Dakar|-17.43,14.67|Africa/Dakar|fransk, wolof|18501984 2024 vb|196722|AF|CFA-franc
688|rs|Serbia|Beograd|20.46,44.82|Europe/Belgrade|serbisk|6605168 2024|77474|EU|serbiske dinarer
690|sc|Seychellene|Victoria|55.45,-4.62|Indian/Mahe|seychellisk kreol, engelsk, fransk|119773 2023|459|AF|seychelliske rupier
694|sl|Sierra Leone|Freetown|-13.24,8.49|Africa/Freetown|engelsk, krio|8642022 2024 vb|71740|AF|leone
702|sg|Singapore|Singapore|103.8,1.3|Asia/Singapore|engelsk, malayisk, kinesisk, tamil|5866139 2021|719|AS|singaporske dollar
703|sk|Slovakia|Bratislava|17.11,48.15|Europe/Bratislava|slovakisk|5409407 2025|49034|EU|euro
704|vn|Vietnam|Hanoi|105.84,21.02|Asia/Ho_Chi_Minh|vietnamesisk|96208984 2019|331690|AS|dong
705|si|Slovenia|Ljubljana|14.51,46.05|Europe/Ljubljana|slovensk|2116972 2022|20271|EU|euro
706|so|Somalia|Mogadishu|45.34,2.04|Africa/Mogadishu|somali, arabisk|19009151 2024 vb|637657|AF|somaliske shilling
710|za|Sør-Afrika|Pretoria|28.19,-25.75|Africa/Johannesburg|zulu, xhosa, afrikaans, engelsk|62027503 2022|1220813|AF|rand
716|zw|Zimbabwe|Harare|31.05,-17.83|Africa/Harare|shona, ndebele, engelsk|15178979 2022|390757|AF|ZiG og amerikanske dollar
724|es|Spania|Madrid|-3.7,40.42|Europe/Madrid|spansk, katalansk, galisisk, baskisk|48592909 2024|505990|EU|euro
728|ss|Sør-Sudan|Juba|31.58,4.85|Africa/Juba|engelsk|12575714 2017|644329|AF|sørsudanske pund
729|sd|Sudan|Khartoum|32.53,15.6|Africa/Khartoum|arabisk, engelsk|48945000 2025|1878000|AF|sudanske pund
732||Vest-Sahara|El Aaiún|-13.2,27.15|Africa/El_Aaiun|arabisk|612000 2021|266000|AF|
740|sr|Surinam|Paramaribo|-55.17,5.87|America/Paramaribo|nederlandsk|634431 2024 vb|163270|SA|surinamske dollar
748|sz|Eswatini|Mbabane|31.13,-26.32|Africa/Mbabane|swazi, engelsk|1230506 2023|17364|AF|lilangeni
752|se|Sverige|Stockholm|18.07,59.33|Europe/Stockholm|svensk, finsk, samisk|10609460 2025|447425|EU|svenske kroner
756|ch|Sveits|Bern|7.45,46.95|Europe/Zurich|tysk, fransk, italiensk, retoromansk|9104063 2025|41291|EU|sveitsiske franc
760|sy|Syria|Damaskus|36.29,33.51|Asia/Damascus|arabisk|23865423 2024|185180|AS|syriske pund
762|tj|Tadsjikistan|Dusjanbe|68.79,38.57|Asia/Dushanbe|tadsjikisk, russisk|10590927 2024 vb|143100|AS|somoni
764|th|Thailand|Bangkok|100.52,13.75|Asia/Bangkok|thai|71668011 2024 vb|513120|AS|thailandske baht
768|tg|Togo|Lomé|1.22,6.13|Africa/Lome|fransk|8406558 2024 vb|56785|AF|CFA-franc
776|to|Tonga|Nuku'alofa|-175.2,-21.13|Pacific/Tongatapu|tongansk, engelsk|105697 2020|749|OS|pa'anga
780|tt|Trinidad og Tobago|Port of Spain|-61.52,10.67|America/Port_of_Spain|engelsk|1369125 2017|5128|NA|trinidadiske dollar
784|ae|De forente arabiske emirater|Abu Dhabi|54.4,24.45|Asia/Dubai|arabisk|10986400 2024 vb|83600|AS|emiratarabiske dirham
788|tn|Tunisia|Tunis|10.18,36.8|Africa/Tunis|arabisk|11972169 2024|163610|AF|tunisiske dinarer
792|tr|Tyrkia|Ankara|32.84,39.94|Europe/Istanbul|tyrkisk|85372377 2023|783562|AS|tyrkiske lira
795|tm|Turkmenistan|Asjkhabad|58.38,37.95|Asia/Ashgabat|turkmensk|7494498 2024 vb|491210|AS|turkmenske manat
796|tc|Turks- og Caicosøyene|Cockburn Town|-71.14,21.46|America/Grand_Turk|engelsk|44542 2020|417|NA|amerikanske dollar
800|ug|Uganda|Kampala|32.58,0.31|Africa/Kampala|engelsk, swahili|47123531 2021|241038|AF|ugandiske shilling
804|ua|Ukraina|Kyiv|30.52,50.45|Europe/Kyiv|ukrainsk|37860221 2024 vb|603550|EU|hryvnja
807|mk|Nord-Makedonia|Skopje|21.43,42.0|Europe/Skopje|makedonsk, albansk|1836713 2021|25713|EU|makedonske denarer
818|eg|Egypt|Kairo|31.24,30.04|Africa/Cairo|arabisk|114535772 2023|1010408|AF|egyptiske pund
826|gb|Storbritannia|London|-0.13,51.51|Europe/London|engelsk, walisisk, skotsk-gælisk|67326569 2021|242495|EU|britiske pund
831|gg|Guernsey|Saint Peter Port|-2.55,49.46|Europe/Guernsey|engelsk|67787 2024|78|EU|britiske pund
832|je|Jersey|Saint Helier|-2.11,49.19|Europe/Jersey|engelsk, fransk|103267 2021|118|EU|britiske pund
833|im|Man|Douglas|-4.48,54.15|Europe/Isle_of_Man|engelsk, mansk|84523 2024|572|EU|britiske pund
834|tz|Tanzania|Dodoma|35.75,-6.18|Africa/Dar_es_Salaam|swahili, engelsk|68560157 2024 vb|947303|AF|tanzanianske shilling
840|us|USA|Washington D.C.|-77.04,38.9|America/New_York|engelsk, spansk|340110988 2024|9833517|NA|amerikanske dollar
850|vi|De amerikanske Jomfruøyer|Charlotte Amalie|-64.95,18.35|America/St_Thomas|engelsk|104917 2023|346|NA|amerikanske dollar
854|bf|Burkina Faso|Ouagadougou|-1.53,12.37|Africa/Ouagadougou|mossi, dioula, fulfulde, fransk|23025776 2023|274200|AF|CFA-franc
858|uy|Uruguay|Montevideo|-56.19,-34.91|America/Montevideo|spansk|3444263 2023|176215|SA|uruguayanske pesos
860|uz|Usbekistan|Tasjkent|69.28,41.31|Asia/Tashkent|usbekisk|34915100 2021|448978|AS|usbekiske sum
862|ve|Venezuela|Caracas|-66.91,10.51|America/Caracas|spansk|28405543 2024 vb|912050|SA|bolívar
876|wf|Wallis- og Futunaøyene|Mata-Utu|-176.17,-13.28|Pacific/Wallis|fransk, wallisisk, futunsk|11558 2018|142|OS|CFP-franc
882|ws|Samoa|Apia|-171.83,-13.83|Pacific/Apia|samoansk, engelsk|200010 2021|2842|OS|tala
887|ye|Jemen|Sana|44.2,15.35|Asia/Aden|arabisk|40583164 2024 vb|455503|AS|jemenittiske rial
894|zm|Zambia|Lusaka|28.28,-15.42|Africa/Lusaka|engelsk|19610769 2022|752618|AF|zambiske kwacha
Kosovo|xk|Kosovo|Prishtina|21.17,42.67|Europe/Belgrade|albansk, serbisk|1586659 2024|10909|EU|euro
N. Cyprus||Nord på Kypros|||Asia/Nicosia|tyrkisk||3355|EU|
Somaliland||Somaliland|||Africa/Mogadishu|somali, arabisk|6500000 2024|177000|AF|
Indian Ocean Ter.||Christmasøya og Kokosøyene|||Indian/Christmas|engelsk, malayisk|2294 2021|149|OS|australske dollar
Siachen Glacier||Siachenbreen|||||||AS|
Ashmore and Cartier Is.||Ashmore- og Cartierøyene|||||||OS|
`;

/** The line for each place that is not a country of its own, or that the countries do not agree about. */
const NOTES: readonly (readonly [string, readonly string[]])[] = [
  ["Antarktis er ikke et land. Forskere fra mange land jobber der.", ["010"]],
  ["Øyene hører til USA.", ["016", "850"]],
  ["Øyene hører til Storbritannia.", ["060", "092", "136", "796"]],
  ["Landene er ikke enige om hvem som bestemmer her.", ["086", "732"]],
  ["Landene er ikke enige om Taiwan er et eget land.", ["158"]],
  ["Færøyene styrer mye selv, men er en del av Kongeriket Danmark.", ["234"]],
  ["Storbritannia styrer øyene. Argentina mener at de er argentinske.", ["238", "239"]],
  ["Åland er en del av Finland, men styrer mye selv.", ["248"]],
  ["Øyene hører til Frankrike, men styrer mye selv.", ["258"]],
  ["Øyene hører til Frankrike. Her bor det bare forskere og noen som hjelper dem.", ["260"]],
  ["Grønland styrer mye selv, men er en del av Kongeriket Danmark.", ["304"]],
  ["Øya hører til USA.", ["316"]],
  ["Øyene hører til Australia. Ingen mennesker bor her.", ["334", "Ashmore and Cartier Is."]],
  ["Hongkong er en by og et område i Kina.", ["344"]],
  ["Macao er en by og et område i Kina.", ["446"]],
  ["Øya hører til Storbritannia.", ["500", "654", "660"]],
  ["Curaçao styrer mye selv, men er en del av Kongeriket Nederland.", ["531"]],
  ["Aruba styrer mye selv, men er en del av Kongeriket Nederland.", ["533"]],
  ["Sint Maarten er en del av Kongeriket Nederland. Resten av øya er fransk.", ["534"]],
  ["Ny-Caledonia hører til Frankrike, men ligger i Stillehavet.", ["540"]],
  ["Øya hører til Australia.", ["574"]],
  ["Øyene hører til USA, men styrer mye selv.", ["580"]],
  ["Øyene hører til Storbritannia. Bare rundt 50 mennesker bor her.", ["612"]],
  ["Puerto Rico hører til USA, men styrer mye selv.", ["630"]],
  ["Øya hører til Frankrike.", ["652"]],
  ["Saint-Martin hører til Frankrike. Resten av øya er nederlandsk.", ["663"]],
  ["Øyene hører til Frankrike, men ligger ved Canada.", ["666"]],
  ["Øya styrer mye selv, men hører til Storbritannia.", ["831", "832", "833"]],
  ["Øyene hører til Frankrike, men ligger i Stillehavet.", ["876"]],
  ["Norge regner hele øya som ett land: Kypros.", ["N. Cyprus"]],
  ["Landene er ikke enige om Somaliland er et eget land.", ["Somaliland"]],
  ["Øyene hører til Australia, men ligger nærmere Indonesia.", ["Indian Ocean Ter."]],
  ["En stor isbre høyt i fjellene. Landene er ikke enige om hvem den hører til.", ["Siachen Glacier"]],
  ["Krym er en halvøy i Ukraina.", ["Krym"]],
  ["Golanhøydene ligger i Syria, ved grensen til Israel.", ["Golan"]],
  ["Fransk Guyana er en del av Frankrike, men ligger i Sør-Amerika.", ["254"]],
  ["Guadeloupe er en del av Frankrike, men ligger i Karibia.", ["312"]],
  ["Martinique er en del av Frankrike, men ligger i Karibia.", ["474"]],
  ["Réunion er en del av Frankrike, men ligger i Indiahavet.", ["638"]],
  ["Mayotte hører til Frankrike, men ligger ved Afrika.", ["175"]],
  ["Svalbard er en del av Norge.", ["744"]],
  ["Jan Mayen er en del av Norge.", ["Jan Mayen"]],
  ["Bonaire hører til Nederland, men ligger i Karibia.", ["Bonaire"]],
  ["Øyene hører til Nederland, men ligger i Karibia.", ["Saba"]],
];

/** By flag. Above each: where it was read, and the day. */
const FACTS: Readonly<Record<string, string>> = {
  // https://snl.no/Norge · 2026-12-25
  no: "Norge har mer enn 200\u00a0000 øyer, holmer og skjær.",
  // https://snl.no/Sverige · 2026-12-25
  se: "Mer enn halvparten av Sverige er skog.",
  // https://snl.no/Danmark · 2026-12-25
  dk: "Danmark har over 400 øyer med navn.",
  // https://snl.no/Finland · 2026-12-25
  fi: "Finland blir kalt «De tusen sjøers land».",
  // https://snl.no/Island · 2026-12-25
  is: "På Island er det omkring 150 vulkaner.",
  // https://snl.no/Storbritannia · 2026-12-25
  gb: "Storbritannia har fire deler: England, Skottland, Wales og Nord-Irland.",
  // https://snl.no/Irland + https://www.discoverwildlife.com/animal-facts/reptiles/are-there-any-snakes-in-ireland · 2026-12-25
  ie: "I Irland finnes det ingen ville slanger.",
  // https://snl.no/Frankrike · 2026-12-25
  fr: "Frankrike blir kalt «Sekskanten», for det er formen landet har på kartet.",
  // https://snl.no/Tintin + https://focusonbelgium.be/en/Do%20you%20know%20these%20Belgians/peyo-man-behind-little-blue-gnomes · 2026-12-25
  be: "Både Tintin og smurfene kommer fra Belgia.",
  // https://snl.no/Nederland · 2026-12-25
  nl: "En stor del av Nederland ligger lavere enn havet.",
  // https://snl.no/juletre · 2026-12-25
  de: "Skikken med å pynte juletre kommer fra Tyskland.",
  // https://snl.no/Sveits · 2026-12-25
  ch: "Sveits har fire offisielle språk.",
  // https://snl.no/Østerrike · 2026-12-25
  at: "Alpene dekker mer enn halvparten av Østerrike.",
  // https://snl.no/robot · 2026-12-25
  cz: "Ordet «robot» er tsjekkisk. Det ble kjent fra et skuespill i 1920.",
  // https://bpn.gov.pl/bialowieza-national-park · 2026-12-25
  pl: "I skogen Białowieża i Polen lever det flere hundre ville bisoner.",
  // https://lille.snl.no/Rubiks_kube · 2026-12-25
  hu: "Rubiks kube ble funnet opp av en arkitekt fra Ungarn.",
  // https://snl.no/Italia · 2026-12-25
  it: "Italia har flere aktive vulkaner. To av dem heter Etna og Vesuv.",
  // https://snl.no/Spania + https://www.spain.info/en/nature/teide-national-park/ · 2026-12-25
  es: "Spanias høyeste fjell er en vulkan. Den heter Teide og ligger på Tenerife.",
  // https://snl.no/Portugal · 2026-12-25
  pt: "Omtrent halvparten av all kork i verden kommer fra Portugal.",
  // https://snl.no/Ukraina · 2026-12-25
  ua: "I Ukraina dyrker de mange solsikker og lager olje av frøene.",
  // https://snl.no/Tyrkia · 2026-12-25
  tr: "Byen Istanbul ligger i to verdensdeler: Europa og Asia.",
  // https://snl.no/Atlasfjellene + https://science.nasa.gov/earth/earth-observatory/snow-in-the-atlas-mountains-of-morocco-77156/ · 2026-12-25
  ma: "I Atlasfjellene i Marokko snør det nesten hver vinter.",
  // https://snl.no/Egypt · 2026-12-25
  eg: "Nilen renner gjennom hele Egypt og ut i Middelhavet.",
  // https://snl.no/Nigeria · 2026-12-25
  ng: "I Nigeria snakker folk flere hundre forskjellige språk.",
  // https://snl.no/Kenya · 2026-12-25
  ke: "I Kenya lever det ville løver, elefanter, sjiraffer og hyener.",
  // https://southafrica.net/gl/en/travel/article/boulders-beach-penguins-1 · 2026-12-25
  za: "I Sør-Afrika bor det pingviner på en strand like ved Cape Town.",
  // https://snl.no/tiger · 2026-12-25
  in: "Over halvparten av alle ville tigre lever i India.",
  // https://snl.no/panda · 2026-12-25
  cn: "Pandaen lever i Kina og spiser nesten bare bambus.",
  // https://news.mongabay.com/2016/12/vanishing-point-bumblebee-bat-is-worlds-smallest-its-also-at-risk/ + https://snl.no/flaggermus · 2026-12-25
  th: "Humleflaggermusen i Thailand veier ikke mer enn to gram.",
  // https://www.nationalgeographic.com/magazine/article/vietnam-cave · 2026-12-25
  vn: "Hula Son Doong i Vietnam er så stor at det vokser høye trær inni den.",
  // https://snl.no/Sør-Korea · 2026-12-25
  kr: "Sør-Korea har et eget alfabet. Det heter hangul.",
  // https://www.japan.travel/en/spot/1344/ · 2026-12-25
  jp: "I Japan bader ville aper i varme kilder om vinteren.",
  // https://snl.no/Filippinene · 2026-12-25
  ph: "Filippinene består av over 7000 øyer.",
  // https://snl.no/nebbdyr · 2026-12-25
  au: "Nebbdyret i Australia har nebb og legger egg, men er et pattedyr.",
  // https://snl.no/kivier + https://snl.no/New_Zealand · 2026-12-25
  nz: "Kivien er New Zealands nasjonalfugl, men den kan ikke fly.",
  // https://snl.no/Canada, + and + the + areas + in + ROWS · 2026-12-25
  ca: "Bare Russland er større enn Canada.",
  // https://www.nps.gov/grca/learn/management/statistics.htm · 2026-12-25
  us: "Kløften Grand Canyon er 447 kilometer lang og over en kilometer dyp.",
  // https://thecanadianencyclopedia.ca/en/article/monarch-butterfly · 2026-12-25
  mx: "Hver høst flyr monarksommerfugler helt fra Canada til Mexico.",
  // https://snl.no/Colombia · 2026-12-25
  co: "En tidel av alle arter vi kjenner i verden, finnes i Colombia.",
  // https://snl.no/Brasil · 2026-12-25
  br: "Omtrent halvparten av Brasil er Amazonas, der det vokser en kjempestor regnskog.",
  // https://snl.no/Færøyene · 2026-12-25
  fo: "Navnet Færøyene betyr «saueøyene».",
  // https://snl.no/Grønland, + and + Språkrådet + «Utanlandske + stadnamn» · 2026-12-25
  gl: "Grønland er verdens største øy. Det meste er dekket av is.",
  // https://snl.no/Vatikanstaten · 2026-12-25
  va: "Hele Vatikanstaten ligger inne i byen Roma.",
  // https://snl.no/Hellas · 2026-12-25
  gr: "Hellas har over 2000 øyer. Det bor folk på rundt 200 av dem.",
  // https://snl.no/Kroatia · 2026-12-25
  hr: "Langs kysten av Kroatia ligger det mange øyer, holmer og skjær.",
  // https://snl.no/Russland · 2026-12-25
  ru: "Russland er så bredt at det har elleve tidssoner.",
  // https://snl.no/Georgia + https://snl.no/Galdhøpiggen · 2026-12-25
  ge: "Fjellet Sjkhara i Georgia er mer enn dobbelt så høyt som Galdhøpiggen.",
  // https://snl.no/Kasakhstan, + and + the + areas + in + ROWS · 2026-12-25
  kz: "Kasakhstan er det største landet i verden uten kyst mot havet.",
  // https://snl.no/Mongolia · 2026-12-25
  mn: "Omtrent en tredel av Mongolia er en ørken som heter Gobi.",
  // https://snl.no/Mount_Everest · 2026-12-25
  np: "Fjellet Mount Everest ligger på grensen mellom Nepal og Kina.",
  // https://snl.no/Dødehavet · 2026-12-25
  il: "Dødehavet er så salt at du flyter uten å svømme.",
  // https://snl.no/Dødehavet · 2026-12-25
  jo: "Vannet i Dødehavet er nesten ti ganger så salt som vanlig havvann.",
  // https://snl.no/Palestina + https://snl.no/Dødehavet · 2026-12-25
  ps: "Ved Dødehavet ligger landet over 400 meter lavere enn havet.",
  // https://snl.no/Angkor · 2026-12-25
  kh: "Kambodsja har mange gamle templer på et sted som heter Angkor.",
  // https://snl.no/komodovaran · 2026-12-25
  id: "I Indonesia lever komodovaranen, en øgle som blir over to meter lang.",
  // https://snl.no/kaffe · 2026-12-25
  et: "Folk mener at kaffe ble brukt aller først i Etiopia.",
  // https://snl.no/Tanzania + https://snl.no/Galdhøpiggen · 2026-12-25
  tz: "Kilimanjaro i Tanzania er mer enn dobbelt så høyt som Galdhøpiggen.",
  // https://snl.no/gorillaer · 2026-12-25
  rw: "I fjellskogen i Rwanda lever det gorillaer.",
  // https://snl.no/gorillaer · 2026-12-25
  ug: "Fjellgorillaen lever blant annet i skogen Bwindi i Uganda.",
  // https://snl.no/Victoriafallene · 2026-12-25
  zm: "Fossen Victoriafallene ligger på grensen mellom Zambia og Zimbabwe.",
  // https://snl.no/Victoriafallene · 2026-12-25
  zw: "Fossen Victoriafallene heter også Mosi-oa-tunya. Det betyr «buldrende røyk».",
  // https://snl.no/lemurer · 2026-12-25
  mg: "Dyrene som heter lemurer, kommer fra Madagaskar.",
  // https://snl.no/Sør-Afrika, + and + the + map · 2026-12-25
  ls: "Lesotho har ett naboland. Sør-Afrika ligger hele veien rundt.",
  // https://snl.no/kolibrier · 2026-12-25
  cu: "Bikolibrien på Cuba er en fugl som bare veier to gram.",
  // https://snl.no/Jamaica · 2026-12-25
  jm: "Reggae er en slags musikk som kommer fra Jamaica.",
  // https://snl.no/Costa_Rica · 2026-12-25
  cr: "I Costa Rica lever det dovendyr. Mer enn halve landet er skog.",
  // https://snl.no/Galápagosøyene · 2026-12-25
  ec: "Galápagosøyene hører til Ecuador. Der lever det kjempestore skilpadder.",
  // https://snl.no/potet · 2026-12-25
  pe: "Poteten kommer fra fjellene i Sør-Amerika, blant annet i Peru.",
  // https://snl.no/Bolivia · 2026-12-25
  bo: "Innsjøen Titicaca ligger mellom Bolivia og Peru, 3812 meter over havet.",
  // https://snl.no/Chile · 2026-12-25
  cl: "Chile er et smalt land, men over 4000 kilometer langt.",
  // https://snl.no/Papua_Ny-Guinea · 2026-12-25
  pg: "I Papua Ny-Guinea snakker folk over 800 forskjellige språk.",
  // https://snl.no/Fiji · 2026-12-25
  fj: "Fiji består av over 800 øyer og holmer.",
  // https://snl.no/keiserpingvin · 2026-12-25
  "010": "Keiserpingviner ruger på egg i Antarktis midt på vinteren.",
  // https://snl.no/Svalbard · 2026-12-25
  sj: "På Svalbard lever det isbjørner og hvalrosser. Begge er fredet.",
};

const noteOf = new Map(NOTES.flatMap(([text, ids]) => ids.map((id) => [id, text] as const)));

function read(row: string): Land {
  const [id, cc, name, capital, at, zone, languages, people, area, part, currency] = row.split("|");
  const [lon, lat] = at.split(",").map(Number), [n, year] = people.split(" ").map(Number);
  const fact = FACTS[cc || id], note = noteOf.get(id);
  return {
    id, cc: cc || null, name, capital: capital || null, capitalAt: at ? [lon, lat] : null, zone: zone || null,
    languages: languages ? languages.split(", ") : [], people: people ? { n, year } : null, area: area ? Number(area) : null,
    continent: PART[part], currency: currency || null, ...(fact ? { fact } : {}), ...(note ? { area_note: note } : {}),
  };
}

export const LAND: readonly Land[] = ROWS.trim().split("\n").map(read);

const byId = new Map(LAND.map((l) => [l.id, l]));
/** The entry of a shape on the map, by landKey. */
export const landById = (id: string): Land | undefined => byId.get(id);

export interface Area {
  land: Land;
  /** The id of the shape the map draws it in. */
  inside: string;
  /** Whose it is by Norway's view (Land.id): what «Finn Ukraina» counts. Its own id where that is nobody's to say. */
  of: string;
  /** Closed: the last point is the first. Wider than the area out at sea and over the border, so it is only true together with `inside`. */
  ring: [number, number][];
}

const box = (w: number, s: number, e: number, n: number): [number, number][] => [[w, s], [w, n], [e, n], [e, s], [w, s]];

/** Places the map draws as a part of another country's shape. Ask areaAt() before the shape itself answers. */
export const AREAS: readonly Area[] = [
  {
    inside: "643", of: "804", land: read("Krym||Krym||||ukrainsk, russisk||27000|EU|"),
    ring: [[32.3, 45.2], [32.4, 45.7], [33.2, 46.1], [33.6, 46.3], [34.5, 46.15], [35, 45.85], [35.6, 45.5], [36.6, 45.55], [36.6, 44.95], [35.4, 44.75], [34.4, 44.3], [33.7, 44.25], [33.2, 44.4], [33.1, 45], [32.3, 45.2]],
  },
  {
    inside: "376", of: "760", land: read("Golan||Golanhøydene||||||1800|AS|"),
    ring: [[35.64, 33.24], [35.7, 33.32], [35.8, 33.45], [35.95, 33.45], [35.95, 32.85], [35.8, 32.68], [35.65, 32.68], [35.65, 32.8], [35.63, 32.89], [35.62, 33], [35.64, 33.24]],
  },
  {
    // Gazastripen: a part of Palestina's own shape on the 50m map only.
    inside: "376", of: "275", land: byId.get("275")!,
    ring: [[34.15, 31.35], [34.4, 31.65], [34.49, 31.61], [34.57, 31.54], [34.37, 31.37], [34.37, 31.29], [34.27, 31.21], [34.15, 31.35]],
  },
  {
    // The part west of the sand wall. The part east of it has its own shape, 732, and the same answer.
    inside: "504", of: "732", land: byId.get("732")!,
    ring: [[-13.6, 27.667], [-8.5, 27.667], [-8.5, 25.9], [-11.9, 25.8], [-11.9, 23.3], [-12.9, 22.9], [-12.9, 21.2], [-17.4, 20.6], [-17.4, 22], [-16.4, 23.9], [-15, 25.7], [-14.3, 26.6], [-13.6, 27.667]],
  },
  { inside: "250", of: "250", land: read("254|gf|Fransk Guyana|Cayenne|-52.33,4.94|America/Cayenne|fransk|300343 2025|83534|SA|euro"), ring: box(-55, 1.8, -51, 6.3) },
  { inside: "250", of: "250", land: read("312|gp|Guadeloupe|Basse-Terre|-61.73,16|America/Guadeloupe|fransk|386754 2025|1628|NA|euro"), ring: box(-62, 15.75, -60.9, 16.6) },
  { inside: "250", of: "250", land: read("474|mq|Martinique|Fort-de-France|-61.07,14.6|America/Martinique|fransk|359413 2025|1128|NA|euro"), ring: box(-61.4, 14.3, -60.7, 15) },
  { inside: "250", of: "250", land: read("638|re|Réunion|Saint-Denis|55.45,-20.88|Indian/Reunion|fransk|901673 2025|2512|AF|euro"), ring: box(55.1, -21.5, 55.95, -20.7) },
  { inside: "250", of: "250", land: read("175|yt|Mayotte|Mamoudzou|45.23,-12.78|Indian/Mayotte|fransk|320901 2024|374|AF|euro"), ring: box(44.9, -13.1, 45.4, -12.5) },
  { inside: "578", of: "578", land: read("744|sj|Svalbard|||Arctic/Longyearbyen|norsk|2914 2026|61022|EU|norske kroner"), ring: box(9, 74, 35, 81.2) },
  { inside: "578", of: "578", land: read("Jan Mayen||Jan Mayen|||Arctic/Longyearbyen|norsk||377|EU|norske kroner"), ring: box(-9.5, 70.6, -7.5, 71.3) },
  { inside: "528", of: "528", land: read("Bonaire||Bonaire|||America/Kralendijk|nederlandsk, papiamento||288|NA|amerikanske dollar"), ring: box(-68.5, 11.9, -68.1, 12.4) },
  { inside: "528", of: "528", land: read("Saba||Saba og Sint Eustatius|||America/Kralendijk|nederlandsk, engelsk||34|NA|amerikanske dollar"), ring: box(-63.4, 17.4, -62.9, 17.75) },
];

/** The place a tap is in when the map has drawn it as a part of `inside` (landKey of the shape hit). Plain ray casting: the winding of `ring` does not matter. */
export function areaAt(inside: string, [x, y]: readonly [number, number]): Area | undefined {
  return AREAS.find((a) => {
    if (a.inside !== inside) return false;
    let odd = false;
    for (let i = 1; i < a.ring.length; i++) {
      const [x1, y1] = a.ring[i - 1], [x2, y2] = a.ring[i];
      if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) odd = !odd;
    }
    return odd;
  });
}

/**
 * Which countries each of PLACES' forty meets on land, by flag. By hand, for a child's question:
 * without far-off pieces (Fransk Guyana, Ceuta, Gibraltar, bases on Kypros, Hans-øya at Grønland).
 * Marokko also meets Vest-Sahara, which has no flag here: do not ask about Marokko.
 */
export const NEIGHBOURS: Readonly<Record<string, readonly string[]>> = {
  mx: ["us", "gt", "bz"],
  us: ["ca", "mx"],
  ca: ["us"],
  co: ["pa", "ve", "br", "pe", "ec"],
  br: ["co", "ve", "gy", "sr", "uy", "ar", "py", "bo", "pe"],
  is: [],
  pt: ["es"],
  ie: ["gb"],
  ma: ["dz"],
  es: ["pt", "fr", "ad"],
  gb: ["ie"],
  fr: ["es", "ad", "mc", "it", "ch", "de", "lu", "be"],
  be: ["fr", "lu", "de", "nl"],
  nl: ["be", "de"],
  ng: ["bj", "ne", "td", "cm"],
  ch: ["fr", "de", "at", "li", "it"],
  dk: ["de"],
  de: ["dk", "pl", "cz", "at", "ch", "fr", "lu", "be", "nl"],
  no: ["se", "fi", "ru"],
  it: ["fr", "ch", "at", "si", "sm", "va"],
  at: ["de", "cz", "sk", "hu", "si", "it", "ch", "li"],
  cz: ["de", "pl", "sk", "at"],
  se: ["no", "fi"],
  hu: ["at", "sk", "ua", "ro", "rs", "hr", "si"],
  pl: ["de", "cz", "sk", "ua", "by", "lt", "ru"],
  za: ["na", "bw", "zw", "mz", "sz", "ls"],
  fi: ["se", "no", "ru"],
  eg: ["ly", "sd", "il", "ps"],
  ua: ["pl", "sk", "hu", "ro", "md", "ru", "by"],
  tr: ["gr", "bg", "ge", "am", "az", "ir", "iq", "sy"],
  ke: ["et", "so", "tz", "ug", "ss"],
  in: ["pk", "cn", "np", "bt", "bd", "mm"],
  th: ["mm", "la", "kh", "my"],
  cn: ["ru", "mn", "kp", "vn", "la", "mm", "bt", "np", "in", "pk", "af", "tj", "kg", "kz"],
  vn: ["cn", "la", "kh"],
  ph: [],
  kr: ["kp"],
  jp: [],
  au: [],
  nz: [],
};
