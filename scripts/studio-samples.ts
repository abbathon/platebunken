/**
 * Fetches the studio's sample files into src/ui/public/studio/samples/ (plan §9). Run once by
 * hand; the files are committed, so a build never needs the network.
 *
 *   node scripts/studio-samples.ts
 *
 * Every file is CC0 (public domain). Each source's licence was read where it is stated:
 *   - Sonic Pi's samples folder: "placed in the public domain via the Creative Commons 0
 *     License" — https://github.com/sonic-pi-net/sonic-pi/blob/dev/etc/samples/README.md
 *   - Versilian Community Sample Library (VCSL), CC0-1.0 — https://github.com/sgossner/VCSL,
 *     here from danigb/samples' Ogg/Opus copy (smplr's sample host).
 *   - Freesound, each sound's own page marked CC0 (ids below), as the site's HQ preview.
 * CREDITS.md is written next to them. Nothing here needs attribution; it is a courtesy.
 *
 * The files are used as they come: Chromium decodes FLAC, Ogg/Opus and MP3 itself.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { bankCredits, readLedger } from "./studio-banks.ts";

const OUT = "src/ui/public/studio/samples";
const PI = "https://raw.githubusercontent.com/sonic-pi-net/sonic-pi/dev/etc/samples/";
const VCSL = "https://raw.githubusercontent.com/danigb/samples/main/audio/vcsl/";
const fs = (id: number, user: number) => `https://cdn.freesound.org/previews/${Math.floor(id / 1000)}/${id}_${user}-hq.mp3`;

interface Item { file: string; url: string; credit: string }

const drums: Item[] = [
  ["kick", "drum_bass_hard"], ["snare", "drum_snare_hard"], ["hat-closed", "drum_cymbal_closed"],
  ["hat-open", "drum_cymbal_open"], ["tom-hi", "drum_tom_hi_hard"], ["tom-mid", "drum_tom_mid_hard"],
  ["tom-lo", "drum_tom_lo_hard"], ["crash", "drum_cymbal_hard"], ["ride", "ride_tri"],
  ["cowbell", "drum_cowbell"], ["snap", "perc_snap"], ["wood", "elec_wood"], ["triangle", "elec_triangle"],
].map(([f, n]) => ({ file: `drums/${f}.flac`, url: `${PI}${n}.flac`, credit: `Sonic Pi \`${n}\` (Freesound, CC0)` }));
drums.push(
  { file: "drums/clap.ogg", url: `${VCSL}Struck%20Idiophones/Claps/SoloClap_vl3.ogg`, credit: "VCSL SoloClap_vl3 (CC0)" },
  { file: "drums/tambourine.ogg", url: `${VCSL}Struck%20Idiophones/Tambourine%201/Tamb1_Hit_v2_rr1_Mid.ogg`, credit: "VCSL Tamb1_Hit_v2 (CC0)" },
  { file: "drums/shaker.ogg", url: `${VCSL}Struck%20Idiophones/Shaker,%20Small/Mid_ShakerDouble_Down_rr1.ogg`, credit: "VCSL Mid_ShakerDouble_Down (CC0)" },
);

const fun: Item[] = ([
  ["cow", 546481, 11588763, "invertedturtle"], ["dog", 827323, 71257, "qubodup"], ["cat", 110011, 1537422, "tuberatanka"],
  ["duck", 445960, 9159316, "Breviceps"], ["pig", 442906, 71257, "qubodup"], ["sheep", 171152, 377731, "esperar"],
  ["rooster", 456804, 9159316, "Breviceps"], ["horse", 269571, 4564240, "shadoWisp"], ["frog", 527528, 3202600, "Jerimee"],
  ["elephant", 442879, 71257, "qubodup"], ["boing", 161122, 2750714, "reelworldstudio"], ["horn", 547667, 9578702, "DuranBurrus"],
  ["whistle", 161662, 2219481, "connersaw8"], ["laugh", 178419, 1417288, "thenudo"], ["splash", 391966, 6450069, "ssierra1202"],
  ["bell", 156064, 2365601, "marcolo91"],
] as const).map(([f, id, user, name]) => ({
  file: `fun/${f}.mp3`, url: fs(id, user), credit: `Freesound #${id} by ${name} (CC0) — https://freesound.org/s/${id}/`,
}));

const marimba: Item[] = ["G2", "B2", "F3", "C4", "G4", "B4", "F5", "C6"].map((n) => ({
  file: `marimba/${n}.ogg`,
  url: `${VCSL}Struck%20Idiophones/Marimba/Marimba_hit_Outrigger_${n}_med_01.ogg`,
  credit: `VCSL Marimba_hit_Outrigger_${n}_med (CC0)`,
}));

const piano: Item[] = ["C2", "G2", "C3", "G3", "C4", "G4", "C5", "G5", "C6"].map((n) => ({
  file: `piano/${n}.ogg`,
  url: `${VCSL}Zithers/Upright%20Piano,%20Yamaha/Sustains/Upright1_Sus_${n}_vl2_rr1.ogg`,
  credit: `VCSL Upright Piano (Yamaha) Upright1_Sus_${n}_vl2 (CC0)`,
}));

/** More kits, one per press of the JP-1's › key (owner, 2026-12-11). Sonic Pi names, pad order. */
const pi = (dir: string, names: string[]): Item[] => names.map((n) => ({
  file: `${dir}/${n}.flac`, url: `${PI}${n}.flac`, credit: `Sonic Pi \`${n}\` (CC0)`,
}));
export const ELEKTRO = [
  "bd_808", "elec_snare", "hat_tap", "hat_zap", "elec_hi_snare", "elec_fuzz_tom", "elec_hollow_kick", "elec_lo_snare",
  "bd_boom", "elec_cymbal", "elec_blip", "elec_ping", "elec_tick", "elec_pop", "elec_twip", "elec_bell",
];
export const TABLA = [
  "tabla_ghe1", "tabla_na", "tabla_tas1", "tabla_ke1", "tabla_ghe4", "tabla_te1", "tabla_tun1", "tabla_re",
  "tabla_ghe6", "tabla_na_o", "tabla_tas2", "tabla_ke2", "tabla_dhec", "tabla_te_ne", "tabla_tun3", "tabla_na_s",
];
export const ROBOTS = [
  "mehackit_robot1", "mehackit_robot2", "mehackit_robot3", "mehackit_robot4", "mehackit_robot5", "mehackit_robot6",
  "mehackit_robot7", "mehackit_phone1", "mehackit_phone2", "mehackit_phone3", "mehackit_phone4", "vinyl_scratch",
  "vinyl_rewind", "vinyl_backspin", "misc_burp", "glitch_robot1",
];
const elektro = pi("elektro", ELEKTRO), tabla = pi("tabla", TABLA), robots = pi("robots", ROBOTS);

const kalimba: Item[] = ([
  ["B2", "B2_k8"], ["C#3", "C#3_k7"], ["D#3", "D#3_k6"], ["F#3", "F#3_k5"], ["G#3", "G#3_k4"], ["B3", "B3_k3"],
  ["C#4", "C#4_k2"], ["D#4", "D#4_k13"], ["F#4", "F#4_k14"], ["A4", "A4_k1"], ["B4", "B4_k15"],
] as const).map(([n, f]) => ({
  file: `kalimba/${n.replace("#", "s")}.ogg`,
  url: `${VCSL}Plucked%20Idiophones/Kalimba,%20Kenya/Mbira6_Normal_MainSpirit_${encodeURIComponent(f)}_vl3_rr2.ogg`,
  credit: `VCSL Kalimba (Kenya) Mbira6_Normal_MainSpirit_${f}_vl3 (CC0)`,
}));

const glock: Item[] = ["G4", "C5", "G5", "C6", "G6", "C7"].map((n) => ({
  file: `glockenspiel/${n}.ogg`,
  url: `${VCSL}Struck%20Idiophones/Glockenspiel/glock_medium_${n}_01.ogg`,
  credit: `VCSL Glockenspiel glock_medium_${n} (CC0)`,
}));

const all = [...drums, ...fun, ...marimba, ...piano, ...elektro, ...tabla, ...robots, ...kalimba, ...glock];
let bytes = 0;
for (const it of all) {
  const res = await fetch(it.url);
  if (!res.ok) throw new Error(`${it.url}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await mkdir(join(OUT, it.file, ".."), { recursive: true });
  await writeFile(join(OUT, it.file), buf);
  bytes += buf.length;
  console.log(`${String(buf.length).padStart(7)}  ${it.file}`);
}
await writeFile(join(OUT, "CREDITS.md"), [
  "# Studio samples",
  "",
  "All public domain (CC0). Fetched by `scripts/studio-samples.ts`, which says where each licence is stated.",
  "",
  ...all.map((it) => `- \`${it.file}\` — ${it.credit}`),
  "",
  // The vehicles, the house and the forest are made by the other script, and keep their lines here.
  ...bankCredits(readLedger()),
  "",
].join("\n"));
console.log(`${all.length} files, ${(bytes / 1024).toFixed(0)} KiB`);
