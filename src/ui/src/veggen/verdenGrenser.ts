/**
 * Which countries meet on land, by flag: every country on her globe that is one of its own (verdenLand.ts). «Finn landet», «Landgåta»
 * and «Naboveien» build on it.
 *
 * Worked out from the detailed map (world-atlas, 50m) and compared with GeoNames' countryInfo on 2026-12-26. The forty in verdenData.ts
 * were written by hand before that, and are the same. Left out: far-off pieces (Fransk Guyana, Ceuta, Gibraltar, the bases on Kypros and
 * Cuba, Hans-øya, Saint-Martin). Added by hand: Zambia–Botswana, the 150 metres at Kazungula that the map is too coarse for. Places no two agree about are not here, and what lies against them is not told: see DOUBT.
 */
export const NEIGHBOURS: Readonly<Record<string, readonly string[]>> = {
  // Europa
  ad: ["es", "fr"], al: ["gr", "me", "mk", "xk"], at: ["de", "cz", "sk", "hu", "si", "it", "ch", "li"], ba: ["hr", "me", "rs"],
  be: ["fr", "lu", "de", "nl"], bg: ["gr", "mk", "ro", "rs", "tr"], by: ["lt", "lv", "pl", "ru", "ua"], ch: ["fr", "de", "at", "li", "it"], cy: [],
  cz: ["de", "pl", "sk", "at"], de: ["dk", "pl", "cz", "at", "ch", "fr", "lu", "be", "nl"], dk: ["de"], ee: ["lv", "ru"], es: ["pt", "fr", "ad"],
  fi: ["se", "no", "ru"], fr: ["es", "ad", "mc", "it", "ch", "de", "lu", "be"], gb: ["ie"], gr: ["al", "bg", "mk", "tr"],
  hr: ["ba", "hu", "me", "rs", "si"], hu: ["at", "sk", "ua", "ro", "rs", "hr", "si"], ie: ["gb"], is: [], it: ["fr", "ch", "at", "si", "sm", "va"],
  li: ["at", "ch"], lt: ["by", "lv", "pl", "ru"], lu: ["be", "de", "fr"], lv: ["by", "ee", "lt", "ru"], mc: ["fr"], md: ["ro", "ua"],
  me: ["al", "ba", "hr", "rs", "xk"], mk: ["al", "bg", "gr", "rs", "xk"], mt: [], nl: ["be", "de"], no: ["se", "fi", "ru"],
  pl: ["de", "cz", "sk", "ua", "by", "lt", "ru"], pt: ["es"], ro: ["bg", "hu", "md", "rs", "ua"], rs: ["ba", "bg", "hr", "hu", "me", "mk", "ro", "xk"],
  ru: ["az", "by", "cn", "ee", "fi", "ge", "kp", "kz", "lt", "lv", "mn", "no", "pl", "ua"], se: ["no", "fi"], si: ["at", "hr", "hu", "it"],
  sk: ["at", "cz", "hu", "pl", "ua"], sm: ["it"], ua: ["pl", "sk", "hu", "ro", "md", "ru", "by"], va: ["it"], xk: ["al", "me", "mk", "rs"],
  // Asia
  ae: ["om", "sa"], af: ["cn", "ir", "pk", "tj", "tm", "uz"], am: ["az", "ge", "ir", "tr"], az: ["am", "ge", "ir", "ru", "tr"], bd: ["in", "mm"],
  bh: [], bn: ["my"], bt: ["cn", "in"], cn: ["ru", "mn", "kp", "vn", "la", "mm", "bt", "np", "in", "pk", "af", "tj", "kg", "kz"],
  ge: ["am", "az", "ru", "tr"], id: ["my", "pg", "tl"], il: ["eg", "jo", "lb", "ps", "sy"], in: ["pk", "cn", "np", "bt", "bd", "mm"],
  iq: ["ir", "jo", "kw", "sa", "sy", "tr"], ir: ["af", "am", "az", "iq", "pk", "tm", "tr"], jo: ["il", "iq", "ps", "sa", "sy"], jp: [],
  kg: ["cn", "kz", "tj", "uz"], kh: ["la", "th", "vn"], kp: ["cn", "kr", "ru"], kr: ["kp"], kw: ["iq", "sa"], kz: ["cn", "kg", "ru", "tm", "uz"],
  la: ["cn", "kh", "mm", "th", "vn"], lb: ["il", "sy"], lk: [], mm: ["bd", "cn", "in", "la", "th"], mn: ["cn", "ru"], mv: [], my: ["bn", "id", "th"],
  np: ["cn", "in"], om: ["ae", "sa", "ye"], ph: [], pk: ["af", "cn", "in", "ir"], ps: ["eg", "il", "jo"], qa: ["sa"],
  sa: ["ae", "iq", "jo", "kw", "om", "qa", "ye"], sg: [], sy: ["il", "iq", "jo", "lb", "tr"], th: ["mm", "la", "kh", "my"],
  tj: ["af", "cn", "kg", "uz"], tl: ["id"], tm: ["af", "ir", "kz", "uz"], tr: ["gr", "bg", "ge", "am", "az", "ir", "iq", "sy"],
  uz: ["af", "kg", "kz", "tj", "tm"], vn: ["cn", "la", "kh"], ye: ["om", "sa"],
  // Nord-Amerika
  ag: [], bb: [], bs: [], bz: ["gt", "mx"], ca: ["us"], cr: ["ni", "pa"], cu: [], dm: [], do: ["ht"], gd: [], gt: ["bz", "hn", "mx", "sv"],
  hn: ["gt", "ni", "sv"], ht: ["do"], jm: [], kn: [], lc: [], mx: ["us", "gt", "bz"], ni: ["cr", "hn"], pa: ["co", "cr"], sv: ["gt", "hn"], tt: [],
  us: ["ca", "mx"], vc: [],
  // Afrika
  ao: ["cd", "cg", "na", "zm"], bf: ["bj", "ci", "gh", "ml", "ne", "tg"], bi: ["cd", "rw", "tz"], bj: ["bf", "ne", "ng", "tg"], bw: ["na", "za", "zm", "zw"],
  cd: ["ao", "bi", "cf", "cg", "rw", "ss", "tz", "ug", "zm"], cf: ["cd", "cg", "cm", "sd", "ss", "td"], cg: ["ao", "cd", "cf", "cm", "ga"],
  ci: ["bf", "gh", "gn", "lr", "ml"], cm: ["cf", "cg", "ga", "gq", "ng", "td"], cv: [], dj: ["er", "et"], dz: ["ly", "ma", "ml", "mr", "ne", "tn"],
  eg: ["ly", "sd", "il", "ps"], er: ["dj", "et", "sd"], et: ["dj", "er", "ke", "sd", "so", "ss"], ga: ["cg", "cm", "gq"], gh: ["bf", "ci", "tg"],
  gm: ["sn"], gn: ["ci", "gw", "lr", "ml", "sl", "sn"], gq: ["cm", "ga"], gw: ["gn", "sn"], ke: ["et", "so", "tz", "ug", "ss"], km: [],
  lr: ["ci", "gn", "sl"], ls: ["za"], ly: ["dz", "eg", "ne", "sd", "td", "tn"], ma: ["dz"], mg: [], ml: ["bf", "ci", "dz", "gn", "mr", "ne", "sn"],
  mr: ["dz", "ml", "sn"], mu: [], mw: ["mz", "tz", "zm"], mz: ["mw", "sz", "tz", "za", "zm", "zw"], na: ["ao", "bw", "za", "zm"],
  ne: ["bf", "bj", "dz", "ly", "ml", "ng", "td"], ng: ["bj", "ne", "td", "cm"], rw: ["bi", "cd", "tz", "ug"], sc: [],
  sd: ["cf", "eg", "er", "et", "ly", "ss", "td"], sl: ["gn", "lr"], sn: ["gm", "gn", "gw", "ml", "mr"], so: ["et", "ke"],
  ss: ["cd", "cf", "et", "ke", "sd", "ug"], st: [], sz: ["mz", "za"], td: ["cf", "cm", "ly", "ne", "ng", "sd"], tg: ["bf", "bj", "gh"],
  tn: ["dz", "ly"], tz: ["bi", "cd", "ke", "mw", "mz", "rw", "ug", "zm"], ug: ["cd", "ke", "rw", "ss", "tz"], za: ["na", "bw", "zw", "mz", "sz", "ls"],
  zm: ["ao", "bw", "cd", "mw", "mz", "na", "tz", "zw"], zw: ["bw", "mz", "za", "zm"],
  // Sør-Amerika
  ar: ["bo", "br", "cl", "py", "uy"], bo: ["ar", "br", "cl", "pe", "py"], br: ["co", "ve", "gy", "sr", "uy", "ar", "py", "bo", "pe"],
  cl: ["ar", "bo", "pe"], co: ["pa", "ve", "br", "pe", "ec"], ec: ["co", "pe"], gy: ["br", "sr", "ve"], pe: ["bo", "br", "cl", "co", "ec"],
  py: ["ar", "bo", "br"], sr: ["br", "gy"], uy: ["ar", "br"], ve: ["br", "co", "gy"],
  // Oseania
  au: [], ck: [], fj: [], fm: [], ki: [], mh: [], nr: [], nu: [], nz: [], pg: ["id"], pw: [], sb: [], to: [], vu: [], ws: [],
};
/** How many neighbours these have, or whether they have any, depends on whom one asks, or on a far-off piece: never a question of it. */
export const DOUBT: ReadonlySet<string> = new Set(["ma", "dz", "mr", "so", "dj", "et", "cy", "cu", "es", "gb", "fr", "br", "sr", "nl", "rs", "al", "xk", "me", "mk", "il", "ps", "jo", "eg", "lb", "sy", "ru", "ua", "ge", "in", "pk", "cn", "dk", "ca", "am", "az", "us"]);
