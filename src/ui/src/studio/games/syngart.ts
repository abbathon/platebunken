/**
 * Syng med's pictures (syng.ts): the singer who stands on his record and sings with his voice,
 * the record as a stage, and one picture per voice (64×64, flat shapes in the record's colours,
 * --c1..--c3 from his cover; --ink and --paper from the scene). The child never reads: these
 * pictures are the only way to tell the voices apart, so each one shows what it sounds like.
 */
import type { Creature } from "./voicefx.ts";

/**
 * The singer. Every voice dresses it up (syng.css; the ghost, the diver and the singing robot in
 * costumes.css, for both kiosks): mouse ears, a giant's brows, a robot's antenna and square eyes, an
 * alien's third eye, a cave lamp, stadium shades, a telephone; a sheet, a diver's helmet, a tune
 * on a robot's head. Its mouth opens as loud as he sings (--open).
 */
export const SINGER = `<svg viewBox="0 0 200 270" aria-hidden="true"><g class="whole">
  <ellipse class="shadow" cx="100" cy="262" rx="70" ry="9"/>
  <rect class="foot" x="52" y="226" width="40" height="36" rx="16"/><rect class="foot" x="108" y="226" width="40" height="36" rx="16"/>
  <rect class="arm armL" x="6" y="128" width="40" height="22" rx="11"/><rect class="arm armR" x="154" y="128" width="40" height="22" rx="11"/>
  <rect class="bd" x="30" y="40" width="140" height="200" rx="70"/>
  <ellipse class="belly" cx="100" cy="176" rx="46" ry="44"/>
  <g class="acc acc-mus"><circle class="ear" cx="44" cy="50" r="30"/><circle class="earIn" cx="44" cy="50" r="16"/><circle class="ear" cx="156" cy="50" r="30"/><circle class="earIn" cx="156" cy="50" r="16"/></g>
  <g class="acc acc-robot"><rect class="ant" x="96" y="6" width="8" height="34"/><circle class="bulb" cx="100" cy="8" r="10"/><rect class="bolt" x="22" y="96" width="12" height="22" rx="3"/><rect class="bolt" x="166" y="96" width="12" height="22" rx="3"/></g>
  <g class="acc acc-romvesen"><path class="ant2" d="M70 46 50 6M130 46l20-40"/><circle class="bulb" cx="50" cy="6" r="9"/><circle class="bulb" cx="150" cy="6" r="9"/><circle class="eye3" cx="100" cy="66" r="12"/><circle class="pupil" cx="100" cy="68" r="5"/></g>
  <g class="acc acc-hule"><path class="helmet" d="M40 70c0-34 26-52 60-52s60 18 60 52z"/><rect class="helmet" x="30" y="62" width="140" height="12" rx="6"/><circle class="lamp" cx="100" cy="40" r="13"/></g>
  <g class="acc acc-hall"><rect class="shades" x="48" y="86" width="46" height="26" rx="10"/><rect class="shades" x="106" y="86" width="46" height="26" rx="10"/><rect class="shades" x="90" y="92" width="20" height="6"/></g>
  <g class="acc acc-spokelse"><path class="sheet" d="M20 118C20 62 54 24 100 24s80 38 80 94c0 40 6 84 14 122-9 9-19 9-27-2-8 13-21 13-29 1-8 14-24 14-34 1-9 13-26 13-34-1-8 12-21 12-29-1-8 11-24 11-35 2 8-38 14-76 14-122z"/><path class="fold" d="M46 214c4-18 6-38 5-58M100 222c2-12 2-20 1-30M153 214c-4-18-6-38-5-58"/></g>
  <g class="acc acc-synger"><g class="tune"><g class="note"><ellipse cx="74" cy="31" rx="13" ry="10" transform="rotate(-18 74 31)"/><path d="M84 29V2"/></g><g class="note"><ellipse cx="116" cy="28" rx="13" ry="10" transform="rotate(-18 116 28)"/><path d="M126 26V-2"/></g><path class="beam" d="M84 4 126 0"/></g><rect class="bolt" x="20" y="96" width="14" height="26" rx="4"/><rect class="bolt" x="166" y="96" width="14" height="26" rx="4"/><rect class="panel" x="54" y="192" width="92" height="38" rx="10"/><path class="slots" d="M70 220h60"/><path class="bow" d="M100 200 70 187v26zM100 200l30-13v26z"/><circle class="knot" cx="100" cy="200" r="9"/></g>
  <g class="acc acc-kjempe"><rect class="brow" x="54" y="72" width="40" height="11" rx="5" transform="rotate(12 74 78)"/><rect class="brow" x="106" y="72" width="40" height="11" rx="5" transform="rotate(-12 126 78)"/></g>
  <g class="eyes"><circle class="ey" cx="74" cy="100" r="17"/><circle class="ey" cx="126" cy="100" r="17"/>
    <g class="pupils"><circle class="pu" cx="77" cy="102" r="8"/><circle class="pu" cx="129" cy="102" r="8"/></g>
    <rect class="sq" x="58" y="86" width="32" height="28" rx="4"/><rect class="sq" x="110" y="86" width="32" height="28" rx="4"/>
    <path class="glad" d="M58 108c4-18 28-18 32 0M110 108c4-18 28-18 32 0"/>
    <rect class="lid" x="52" y="78" width="96" height="0" rx="8"/></g>
  <ellipse class="cheek" cx="54" cy="134" rx="12" ry="8"/><ellipse class="cheek" cx="146" cy="134" rx="12" ry="8"/>
  <g class="mouthG"><ellipse class="mouth" cx="100" cy="146" rx="20" ry="8"/><ellipse class="tongue" cx="100" cy="152" rx="10" ry="4"/></g>
  <g class="acc acc-telefon"><path class="phone" d="M176 70c10 0 16 8 14 16l-4 10-14-4 2-6c-6-2-12 0-14 4l-2 6-14-4 4-10c4-8 14-12 28-12z" transform="rotate(-30 176 90)"/><path class="cord" d="M180 106c8 6-2 12 6 18s-2 12 6 18"/></g>
  <g class="acc acc-vann"><rect class="valve" x="86" y="-2" width="28" height="20" rx="6"/><circle class="glass" cx="100" cy="104" r="86"/><path class="glint" d="M40 82c6-22 20-36 38-43"/><circle class="brim" cx="100" cy="104" r="86"/><rect class="collar" x="36" y="180" width="128" height="22" rx="11"/><circle class="nut" cx="56" cy="191" r="5"/><circle class="nut" cx="100" cy="191" r="5"/><circle class="nut" cx="144" cy="191" r="5"/>
    <g class="bubbles"><circle cx="150" cy="4" r="11"/><circle cx="120" cy="-10" r="7"/><circle cx="168" cy="-4" r="15"/><circle cx="136" cy="0" r="6"/><circle cx="180" cy="6" r="9"/></g></g>
</g></svg>`;

/** His record, seen from the side: the stage the singer stands on. Its label kicks on the beat. */
export const DISC = `<svg viewBox="0 0 600 160" aria-hidden="true">
  <ellipse class="plinth" cx="300" cy="96" rx="296" ry="62"/>
  <ellipse class="vinyl" cx="300" cy="80" rx="290" ry="66"/>
  <g class="grooves">${[0.92, 0.8, 0.68, 0.56].map((k) => `<ellipse cx="300" cy="80" rx="${290 * k}" ry="${66 * k}"/>`).join("")}</g>
  <g class="spin"><ellipse class="label" cx="300" cy="80" rx="96" ry="22"/><ellipse class="mark" cx="360" cy="80" rx="14" ry="5"/></g>
</svg>`;

/**
 * One picture per voice, on the pads, on her buttons and as a song's badge on the shelf. Stadium,
 * telephone and wah have no pad any more; songs made with them still wear theirs.
 */
export const ICONS: Record<Creature, string> = {
  // A mountain calling back: a peak and three arcs.
  ekko: `<path d="M4 54 24 20l10 16 6-8 20 26z" fill="var(--c2)"/><path d="M44 18a10 10 0 0 1 0 14M50 12a18 18 0 0 1 0 26M56 6a26 26 0 0 1 0 38" fill="none" stroke="var(--c1)" stroke-width="4" stroke-linecap="round"/>`,
  // A stadium: tiers of seats and two light towers.
  hall: `<path d="M6 50c0-14 12-22 26-22s26 8 26 22z" fill="var(--c2)"/><path d="M12 50c0-10 9-16 20-16s20 6 20 16" fill="none" stroke="var(--ink)" stroke-width="3"/><path d="M18 50c0-6 6-10 14-10s14 4 14 10" fill="none" stroke="var(--ink)" stroke-width="3"/><rect x="6" y="10" width="4" height="22" fill="var(--c3)"/><rect x="54" y="10" width="4" height="22" fill="var(--c3)"/><rect x="2" y="6" width="12" height="7" rx="2" fill="var(--c1)"/><rect x="50" y="6" width="12" height="7" rx="2" fill="var(--c1)"/>`,
  // A choir: three heads, mouths open.
  kor: `<circle cx="14" cy="30" r="10" fill="var(--c2)"/><circle cx="50" cy="30" r="10" fill="var(--c3)"/><circle cx="32" cy="24" r="13" fill="var(--c1)"/><ellipse cx="14" cy="34" rx="3" ry="4" fill="var(--ink)"/><ellipse cx="50" cy="34" rx="3" ry="4" fill="var(--ink)"/><ellipse cx="32" cy="29" rx="4" ry="5.5" fill="var(--ink)"/><rect x="6" y="42" width="16" height="16" rx="6" fill="var(--c2)"/><rect x="42" y="42" width="16" height="16" rx="6" fill="var(--c3)"/><rect x="22" y="38" width="20" height="20" rx="8" fill="var(--c1)"/>`,
  mus: `<circle cx="17" cy="20" r="11" fill="var(--c2)"/><circle cx="47" cy="20" r="11" fill="var(--c2)"/><circle cx="17" cy="20" r="6" fill="var(--c3)"/><circle cx="47" cy="20" r="6" fill="var(--c3)"/><circle cx="32" cy="38" r="18" fill="var(--c2)"/><circle cx="25" cy="34" r="3" fill="var(--ink)"/><circle cx="39" cy="34" r="3" fill="var(--ink)"/><circle cx="32" cy="43" r="3.5" fill="var(--c1)"/>`,
  kjempe: `<rect x="8" y="10" width="48" height="50" rx="20" fill="var(--c1)"/><rect x="14" y="20" width="14" height="5" rx="2.5" fill="var(--ink)" transform="rotate(10 21 22)"/><rect x="36" y="20" width="14" height="5" rx="2.5" fill="var(--ink)" transform="rotate(-10 43 22)"/><circle cx="22" cy="32" r="4" fill="var(--ink)"/><circle cx="42" cy="32" r="4" fill="var(--ink)"/><rect x="20" y="42" width="24" height="9" rx="4.5" fill="var(--ink)"/>`,
  robot: `<rect x="30" y="4" width="4" height="10" fill="var(--c3)"/><circle cx="32" cy="5" r="4" fill="var(--c1)"/><rect x="10" y="14" width="44" height="40" rx="6" fill="var(--c3)"/><rect x="18" y="24" width="10" height="10" rx="2" fill="var(--ink)"/><rect x="36" y="24" width="10" height="10" rx="2" fill="var(--ink)"/><rect x="20" y="42" width="24" height="5" fill="var(--ink)"/><rect x="24" y="42" width="3" height="5" fill="var(--c3)"/><rect x="31" y="42" width="3" height="5" fill="var(--c3)"/><rect x="38" y="42" width="3" height="5" fill="var(--c3)"/>`,
  romvesen: `<path d="M22 14 14 2M42 14l8-12" stroke="var(--c2)" stroke-width="3" stroke-linecap="round"/><circle cx="14" cy="3" r="4" fill="var(--c1)"/><circle cx="50" cy="3" r="4" fill="var(--c1)"/><path d="M32 10c16 0 24 12 24 24S44 60 32 60 8 46 8 34s8-24 24-24z" fill="var(--c2)"/><ellipse cx="21" cy="34" rx="6" ry="8" fill="var(--ink)"/><ellipse cx="43" cy="34" rx="6" ry="8" fill="var(--ink)"/><circle cx="32" cy="22" r="4" fill="var(--ink)"/><path d="M26 50q6 4 12 0" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/>`,
  // A ghost on its way: a sheet with a wavy hem, two dark eyes and an "ooo", and the wind behind it.
  spokelse: `<path d="M13 30C13 15 23 5 36 5s23 10 23 25c0 10 1 19 3 27-4 3-8 2-10-2-3 5-8 5-11 0-3 5-9 5-12 0-3 4-7 5-10 1-2 3-7 4-11 1 4-8 5-17 5-27z" fill="var(--c2)"/><ellipse cx="29" cy="25" rx="4.5" ry="6.5" fill="var(--ink)"/><ellipse cx="46" cy="25" rx="4.5" ry="6.5" fill="var(--ink)"/><ellipse cx="38" cy="41" rx="5" ry="6.5" fill="var(--ink)"/><path d="M2 20h7M1 32h8M3 44h5" stroke="var(--c1)" stroke-width="4" stroke-linecap="round"/>`,
  // A diver: a helmet with a round window, someone in it, and bubbles on their way up.
  vann: `<circle cx="28" cy="32" r="23" fill="var(--c3)"/><circle cx="28" cy="31" r="15.5" fill="var(--ink)"/><path d="M14 38a15.5 15.5 0 0 0 28 0c-5-4-9 2-14 0s-9-4-14 0z" fill="var(--c2)"/><circle cx="22" cy="28" r="3.4" fill="var(--c1)"/><circle cx="34" cy="28" r="3.4" fill="var(--c1)"/><rect x="8" y="50" width="40" height="10" rx="5" fill="var(--c1)"/><circle cx="54" cy="24" r="5" fill="none" stroke="var(--c3)" stroke-width="3.5"/><circle cx="57" cy="9" r="3.5" fill="none" stroke="var(--c3)" stroke-width="3"/><circle cx="46" cy="6" r="3" fill="var(--c3)"/>`,
  // The singing robot: a tune standing on its head, glad eyes, a mouth wide open.
  synger: `<ellipse cx="20" cy="20" rx="6.5" ry="5" fill="var(--c2)" transform="rotate(-18 20 20)"/><ellipse cx="41" cy="18" rx="6.5" ry="5" fill="var(--c2)" transform="rotate(-18 41 18)"/><path d="M25 19V5l21-3v15" fill="none" stroke="var(--c2)" stroke-width="4" stroke-linejoin="round"/><path d="M25 6.5 46 3.5" stroke="var(--c2)" stroke-width="7"/><rect x="3" y="35" width="7" height="13" rx="2.5" fill="var(--c3)"/><rect x="54" y="35" width="7" height="13" rx="2.5" fill="var(--c3)"/><rect x="8" y="24" width="48" height="37" rx="7" fill="var(--c1)"/><path d="M16 39c1-7 10-7 11 0M37 39c1-7 10-7 11 0" fill="none" stroke="var(--ink)" stroke-width="4" stroke-linecap="round"/><path d="M20 45h24c0 7-5 11-12 11s-12-4-12-11z" fill="var(--ink)"/>`,
  // An old handset with its curly cord.
  telefon: `<path d="M10 16c0-6 6-10 12-8l6 2-4 12-6-2c-2 8-2 16 0 24l6-2 4 12-6 2c-6 2-12-2-12-8z" fill="var(--c1)"/><path d="M28 30c6 0 6 6 12 6s6-6 12-6 6 6 10 6" fill="none" stroke="var(--c3)" stroke-width="3.5" stroke-linecap="round"/><path d="M28 40c6 0 6 6 12 6s6-6 12-6" fill="none" stroke="var(--c2)" stroke-width="3.5" stroke-linecap="round"/>`,
  // Wah: a big mouth with sound waves going wide and narrow.
  wah: `<ellipse cx="20" cy="32" rx="12" ry="16" fill="var(--c1)"/><ellipse cx="20" cy="32" rx="6" ry="10" fill="var(--ink)"/><path d="M36 32q4-14 8 0t8 0 8 0" fill="none" stroke="var(--c2)" stroke-width="4" stroke-linecap="round"/><path d="M36 44q4-6 8 0t8 0" fill="none" stroke="var(--c3)" stroke-width="3" stroke-linecap="round"/><path d="M36 20q4-6 8 0t8 0" fill="none" stroke="var(--c3)" stroke-width="3" stroke-linecap="round"/>`,
  // A cave mouth with stalactites and a drop.
  hule: `<path d="M2 60V30C2 12 16 4 32 4s30 8 30 26v30z" fill="var(--c3)"/><path d="M12 60V34c0-12 9-20 20-20s20 8 20 20v26z" fill="var(--ink)"/><path d="M18 22l4 12 4-14zM30 16l3 14 3-14zM40 20l3 10 3-8z" fill="var(--c3)"/><path d="M33 40c-3 5-4 7-4 9a4 4 0 0 0 8 0c0-2-1-4-4-9z" fill="var(--c1)"/>`,
};

/** Syng med's key on the studio's games shelf: a microphone singing out three notes, in the theme's colours. */
export const SYNG_ICON = `<rect x="14" y="6" width="20" height="30" rx="10" fill="var(--k1)"/><path d="M10 28a14 14 0 0 0 28 0" fill="none" stroke="var(--k1)" stroke-width="4" stroke-linecap="round"/><rect x="22" y="42" width="4" height="12" fill="var(--k1)"/><rect x="14" y="54" width="20" height="5" rx="2.5" fill="var(--k1)"/><circle cx="46" cy="20" r="5" fill="var(--k2)"/><rect x="49" y="4" width="3.5" height="17" fill="var(--k2)"/><circle cx="54" cy="40" r="4.5" fill="var(--k3)"/><rect x="56.5" y="26" width="3" height="15" fill="var(--k3)"/>`;
