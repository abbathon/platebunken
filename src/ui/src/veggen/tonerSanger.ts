/**
 * The tunes of "Treff tonen" (toner.ts), and how the band plays each. Only tunes that are free, in
 * our own notation (songs.ts says how to read it). Where they were read and why they may be used:
 * docs/research/25-melodies-on-the-pads.md §6. Beethoven's is from the Ninth, as printed on
 * en.wikipedia.org/wiki/Symphony_No._9_(Beethoven) and /Ode_to_Joy (read 2026-12-29, they agree); the
 * tied note over the bar line in its third part is left out here.
 *
 * Only the TUNES are cleared. Their words are never shown: the bars say do, re, mi.
 */
import { readSong, SONGS, type RawSong, type Song } from "../songs.ts";

export type Stil = "pop" | "rock" | "disko" | "vals" | "rolig" | "folk";
export interface Sang { song: Song; stil: Stil; /** What the card says of how it is played. */ ord: string; /** Its two colours, as hues. */ hue: [number, number] }

const raw = (id: string, title: string, beats: number, bpm: number, chords: string, phrases: string[], beatUnits?: number): Song =>
  readSong({ id, title, beats, bpm, chords, phrases, src: [], ...(beatUnits ? { beatUnits } : {}) } as RawSong);
const have = (id: string, bpm?: number): Song => { const s = SONGS.find((x) => x.id === id)!; return bpm ? { ...s, bpm } : s; };

export const SANGER: readonly Sang[] = [
  { stil: "rock", ord: "Beethoven som rock", hue: [28, 350], song: raw("glede", "Til glede", 4, 112, "1 5 1 5 1 5 1 5/1 5 5/1 5 5 1 5 1 5/1", [
    "3:2 3:2 4:2 5:2 | 5:2 4:2 3:2 2:2 | 1:2 1:2 2:2 3:2 | 3:3 2 2:4",
    "3:2 3:2 4:2 5:2 | 5:2 4:2 3:2 2:2 | 1:2 1:2 2:2 3:2 | 2:3 1 1:4",
    "2:2 2:2 3:2 1:2 | 2:2 3 4 3:2 1:2 | 2:2 3 4 3:2 2:2 | 1:2 2:2 5,:4",
    "3:2 3:2 4:2 5:2 | 5:2 4:2 3:2 2:2 | 1:2 1:2 2:2 3:2 | 2:3 1 1:4"]) },
  { stil: "disko", ord: "Disko", hue: [330, 260], song: have("bjelleklang", 100) },
  { stil: "folk", ord: "Springdans", hue: [145, 85], song: raw("kjerringa", "Kjerringa med staven", 3, 104, "1 1 1 1 1 5 1 5 1/5 1", [
    "5:2 5:2 3:1.5 3:0.5 | 5:4 3:2", "5:2 5:1.5 5:0.5 3:1.5 3:0.5 | 5:4 3:2",
    "1:1.5 2:0.5 3:1.5 4:0.5 5:1.5 3:0.5 | 2:1.5 3:0.5 4:1.5 5:0.5 3:2", "1:1.5 2:0.5 3:1.5 4:0.5 5:1.5 3:0.5 | 2:1.5 3:0.5 4:1.5 5:0.5 3:2",
    "1:2 3:2 2:1.5 7,:0.5 | 1:4 1:2"]) },
  { stil: "pop", ord: "Pop", hue: [220, 190], song: have("fader") },
  { stil: "rolig", ord: "Rolig", hue: [265, 220], song: raw("blinke", "Blinke, blinke", 4, 88, "1 4/1 5/1 5/1 1/5 1/5 1/5 1/5 1 4/1 5/1 5/1", [
    "1:2 1:2 5:2 5:2 | 6:2 6:2 5:4", "4:2 4:2 3:2 3:2 | 2:2 2:2 1:4", "5:2 5:2 4:2 4:2 | 3:2 3:2 2:4",
    "5:2 5:2 4:2 4:2 | 3:2 3:2 2:4", "1:2 1:2 5:2 5:2 | 6:2 6:2 5:4", "4:2 4:2 3:2 3:2 | 2:2 2:2 1:4"]) },
  { stil: "vals", ord: "Vuggende", hue: [200, 160], song: raw("ro", "Ro, ro, ro din båt", 2, 66, "1 1 1 1 1 1 5 1", [
    "1:3 1:3 | 1:2 2 3:3", "3:2 2 3:2 4 | 5:6", "1' 1' 1' 5 5 5 | 3 3 3 1 1 1", "5:2 4 3:2 2 | 1:6"], 3) },
  { stil: "pop", ord: "Pop", hue: [100, 180], song: raw("petter", "Lille Petter Edderkopp", 2, 88, "1 1 5 1 1 1 5 1 1 5 4 1 1 1 5 1", [
    "1 1 1 2 | 3 3 3 3 | 2 1 2 3 | 1:3 1", "3 3 3 4 | 5:2 5 5 | 4 3 4 5 | 3:4",
    "1':2 1':2 | 7:2 7 7 | 6 6 6 6 | 5:3 5", "1 1 1 2 | 3 3 3 3 | 2 1 2 3 | 1:4"]) },
  { stil: "rolig", ord: "Rolig", hue: [350, 40], song: raw("lam", "Bæ, bæ, lille lam", 2, 80, "1 1 5 1 1 1 5 1 4 1 5 1 4 1 5 1", [
    "1:2 5:2 | 3 3 1:2 | 2 2 5, 5, | 1:4", "1:2 5:2 | 3 3 1:2 | 2 2 5, 5, | 1:4",
    "6 4 4 4 | 5:3 3 | 4 2 2 2 | 3:3 1", "6:2 4:2 | 5:2 3 3 | 4 7, 7, 7, | 1:4"]) },
  { stil: "vals", ord: "Vals", hue: [45, 330], song: raw("hurra", "Hurra for deg", 3, 104, "1 5 1 5/1 1 5 1 5/1 5 1 5 1 4 1 5 5/1", [
    "1:2 3:1.5 5:0.5 3:1.5 1:0.5 | 7,:2 2:1.5 7,:0.5 5,:1.5 5,:0.5", "1:2 3:1.5 5:0.5 3:1.5 1:0.5 | 7,:2 1:4",
    "1:2 3:1.5 5:0.5 3:1.5 1:0.5 | 7,:2 2:1.5 7,:0.5 5,:1.5 5,:0.5", "1:2 3:1.5 5:0.5 3:1.5 1:0.5 | 7,:2 1:4",
    "4:1.5 4:0.5 4:1.5 4:0.5 4:1.5 4:0.5 | 3:2 3:1.5 3:0.5 3:2", "2:1.5 2:0.5 2:1.5 2:0.5 2:1.5 2:0.5 | 1:1.5 2:0.5 3:1.5 4:0.5 5:2",
    "4:1.5 6:0.5 6:1.5 6:0.5 6:1.5 4:0.5 | 3:1.5 5:0.5 5:1.5 5:0.5 5:1.5 3:0.5", "2:1.5 2:0.5 2:1.5 3:0.5 4:1.5 7,:0.5 | 2:2 1:4"]) },
  { stil: "disko", ord: "Disko", hue: [20, 60], song: have("mikkel", 92) },
  { stil: "rock", ord: "Rock", hue: [10, 300], song: have("bjornen", 92) },
  { stil: "folk", ord: "Ringdans", hue: [130, 200], song: raw("enebar", "Enebærbusken", 2, 80, "1 1 5 1 1 1 5 5/1", [
    "5 5:0.5 6:0.5 5 5:0.5 6:0.5 | 5 5:0.5 4:0.5 3:2", "4 4:0.5 3:0.5 2:2 | 5 5:0.5 4:0.5 3:2",
    "5 5:0.5 6:0.5 5 5:0.5 6:0.5 | 5 5:0.5 4:0.5 3:2", "4 2:0.5 2:0.5 5 7, | 2:2 1:2"]) },
];
