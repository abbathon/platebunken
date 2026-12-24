/**
 * Dunk's drawings: the three of the band at their drums, the picture of each groove, and the faces of
 * the pads. Flat, one weight, no gradients, as the other games' (scenes.ts). `.hole` is what is cut out
 * of a shape, `.cut` a line cut into it, `currentColor` the colour it is drawn in.
 */
import type { Drum, GrooveId, Member } from "./grooves.ts";

/** What each drum looks like on a pad: viewBox 0 0 64 64. */
export const DRUM_FACE: Record<Drum, string> = {
  kick: `<path d="M12 50 5 60M52 50l7 10" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><circle cx="32" cy="31" r="27" fill="currentColor"/><circle class="hole" cx="32" cy="31" r="19"/><circle cx="32" cy="31" r="9" fill="currentColor"/>`,
  snare: `<path d="M10 5l18 24M54 5 36 29" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M5 34v17c0 12 54 12 54 0V34z" fill="currentColor"/><ellipse class="hole" cx="32" cy="34" rx="22" ry="6"/>`,
  hat: `<path d="M32 8v50" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M3 32c8-3 18-4 22-10h14c4 6 14 7 22 10z" fill="currentColor"/><path d="M3 37h58c-8 3-18 4-22 9H25c-4-5-14-6-22-9z" fill="currentColor"/>`,
  open: `<path d="M32 4v56" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M3 25c8-3 18-4 22-10h14c4 6 14 7 22 10z" fill="currentColor" transform="rotate(-9 32 20)"/><path d="M3 43h58c-8 3-18 4-22 9H25c-4-5-14-6-22-9z" fill="currentColor"/>`,
  clap: `<g fill="currentColor"><rect x="14" y="12" width="9" height="30" rx="4.5"/><rect x="24.5" y="6" width="9" height="34" rx="4.5"/><rect x="35" y="8" width="9" height="32" rx="4.5"/><rect x="45.5" y="15" width="8.5" height="26" rx="4.2"/><path d="M14 32h40v12c0 10-8 16-19 16-9 0-14-4-18-11L5 34c-3-6 4-9 8-5z"/></g>`,
  tom: `<path d="M5 24v22c0 14 54 14 54 0V24z" fill="currentColor"/><ellipse cx="32" cy="22" rx="27" ry="11" fill="currentColor"/><ellipse class="hole" cx="32" cy="22" rx="20" ry="6.5"/>`,
  tomHi: `<path d="M13 28v14c0 10 38 10 38 0V28z" fill="currentColor"/><ellipse cx="32" cy="26" rx="19" ry="8.5" fill="currentColor"/><ellipse class="hole" cx="32" cy="26" rx="13" ry="4.5"/>`,
  floor: `<path d="M12 44v16M52 44v16" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M7 16v28c0 12 50 12 50 0V16z" fill="currentColor"/><ellipse cx="32" cy="15" rx="25" ry="10" fill="currentColor"/><ellipse class="hole" cx="32" cy="15" rx="18" ry="6"/>`,
};

const child = (x: number, k: number) => `<g transform="translate(${x} 60) scale(${k})" fill="currentColor"><circle cx="0" cy="-38" r="12"/><path d="M-16 0v-8c0-10 7-16 16-16s16 6 16 16v8z"/></g>`;
/** The pad for one or two: it shows how many there will be. */
export const TWO_FACE = child(21, 1.08) + child(47, 0.8);
export const ONE_FACE = child(32, 1.15);

const drop = (x: number, y: number, c = "") => `<path class="drop ${c}" transform="translate(${x} ${y})" d="M0-8c4 5 5.5 8 5.5 10.5a5.5 5.5 0 0 1-11 0C-5.5 0-4-3 0-8z" fill="currentColor"/>`;
const star = (x: number, y: number, r: number) => `<path class="star" d="M${x} ${y - r}l${r * 0.28} ${r * 0.72} ${r * 0.72} ${r * 0.28}-${r * 0.72} ${r * 0.28}-${r * 0.28} ${r * 0.72}-${r * 0.28}-${r * 0.72}-${r * 0.72}-${r * 0.28} ${r * 0.72}-${r * 0.28}z" fill="currentColor"/>`;
const wheel = (x: number, r: number) => `<g class="wheel"><circle cx="${x}" cy="${59 - r}" r="${r}" fill="currentColor"/><circle class="hole" cx="${x}" cy="${59 - r}" r="${r * 0.42}"/></g>`;
const BOOT = `<path d="M2 2h16v24c0 3 2 5 6 6 6 1 9 4 9 9v3H2z" fill="currentColor"/><path class="cut" d="M2 10h16M2 38h31" stroke-width="3"/>`;

/** Each groove's picture: on its pad, and large behind the band, where its parts move with the drums. */
export const GROOVE_FACE: Record<GrooveId, string> = {
  kjempen: `<g class="footL"><rect x="15" y="40" width="12" height="17" rx="4" fill="currentColor"/><rect x="9" y="53" width="19" height="8" rx="4" fill="currentColor"/></g><g class="footR"><rect x="37" y="40" width="12" height="17" rx="4" fill="currentColor"/><rect x="36" y="53" width="19" height="8" rx="4" fill="currentColor"/></g>`
    + `<g class="trunk"><rect x="11" y="3" width="42" height="42" rx="17" fill="currentColor"/><circle class="hole" cx="24" cy="20" r="4.5"/><circle class="hole" cx="40" cy="20" r="4.5"/><path class="hole" d="M23.5 29q8.5 11 17 0z"/></g>`,
  klapp: `<g class="handL"><g transform="rotate(16 20 36)"><rect x="6" y="14" width="19" height="38" rx="9.5" fill="currentColor"/><path class="cut" d="M12.3 19v10M18.7 19v10" stroke-width="2.4"/><rect x="17" y="30" width="15" height="9" rx="4.5" transform="rotate(-38 18 34)" fill="currentColor"/></g></g>`
    + `<g class="handR"><g transform="rotate(-16 44 36)"><rect x="39" y="14" width="19" height="38" rx="9.5" fill="currentColor"/><path class="cut" d="M45.3 19v10M51.7 19v10" stroke-width="2.4"/><rect x="32" y="30" width="15" height="9" rx="4.5" transform="rotate(38 46 34)" fill="currentColor"/></g></g>`
    + `<path class="snap" d="M32 3v9M18 4l4 7M46 4l-4 7" stroke="currentColor" stroke-width="4" stroke-linecap="round" fill="none"/>`,
  stampe: `<g class="footL"><g transform="translate(-1 17)">${BOOT}</g></g><g class="footR"><g transform="translate(30 4)">${BOOT}</g></g>`,
  regn: `<path class="cloud" d="M15 35a11.5 11.5 0 0 1 1-23 16 16 0 0 1 30-2 12.5 12.5 0 0 1 3 25z" fill="currentColor"/>${drop(16, 49)}${drop(32, 55)}${drop(48, 49)}`,
  rock: `<g class="axe"><g transform="rotate(40 32 34)"><rect x="28.5" y="-6" width="7" height="38" fill="currentColor"/><rect x="25" y="-12" width="14" height="11" rx="3" fill="currentColor"/><path d="M32 26c5 0 5 4 9 3 6-2 9 4 6 9-2 4 4 6 4 13 0 9-8 14-19 14s-19-5-19-14c0-7 6-9 4-13-3-5 0-11 6-9 4 1 4-3 9-3z" fill="currentColor"/><circle class="hole" cx="32" cy="46" r="5.5"/><path class="cut" d="M25 57h14" stroke-width="3.5"/></g></g>`,
  disko: `<rect x="30" y="0" width="4" height="14" fill="currentColor"/><g class="ball"><circle cx="32" cy="37" r="24" fill="currentColor"/><path class="cut" d="M11 27h42M8 37h48M11 47h42M32 13v48M22 15c-7 12-7 32 0 44M42 15c7 12 7 32 0 44" stroke-width="2.2"/></g>${star(7, 13, 8)}${star(57, 11, 7)}`,
  hopp: `<ellipse class="pud" cx="32" cy="57" rx="29" ry="6" fill="currentColor"/><g class="frog"><path d="M17 33c-10 1-13 9-8 14h12M47 33c10 1 13 9 8 14H43" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="22" cy="13" r="8" fill="currentColor"/><circle cx="42" cy="13" r="8" fill="currentColor"/><ellipse cx="32" cy="30" rx="20" ry="17" fill="currentColor"/><circle class="hole" cx="22" cy="12" r="3.4"/><circle class="hole" cx="42" cy="12" r="3.4"/><path class="cut" d="M21 29c6 6 16 6 22 0" stroke-width="3.5"/></g>`,
  toget: `<g class="loco"><rect x="3" y="12" width="24" height="33" rx="4" fill="currentColor"/><rect class="hole" x="9" y="18" width="12" height="11" rx="2.5"/><rect x="22" y="25" width="34" height="20" rx="7" fill="currentColor"/><path d="M41 27V15h-3v-4h14v4h-3v12z" fill="currentColor"/><path d="M52 45h8l3 8H50z" fill="currentColor"/>${wheel(13, 8)}${wheel(32, 6.5)}${wheel(47, 6.5)}</g>`,
};

/** Dunk's tile in the chooser: Foten's shoe on the pedal, and the drum it plays. */
export const DUNK_ICON = `<circle cx="25" cy="33" r="23" fill="var(--k1)"/><circle cx="25" cy="33" r="16.5" fill="var(--paper)"/><circle cx="25" cy="33" r="7" fill="var(--k1)"/>`
  + `<path d="M44 6h12v34c4 1 7 4 7 9v9H36v-7c0-5 5-6 8-11z" fill="var(--k2)"/><path d="M36 53h27" stroke="var(--ink)" stroke-width="3"/>`;

// ── the band ─────────────────────────────────────────────────────────

const eyes = (x: number, y: number, gap: number, r: number) =>
  `<g class="eyes"><circle class="ey" cx="${x - gap}" cy="${y}" r="${r}"/><circle class="ey" cx="${x + gap}" cy="${y}" r="${r}"/><g class="pupils"><circle class="pu" cx="${x - gap}" cy="${y + 3}" r="${r * 0.46}"/><circle class="pu" cx="${x + gap}" cy="${y + 3}" r="${r * 0.46}"/></g></g>`;
/** The soles of one who sits on the floor. */
const soles = (x: number, y: number, gap: number) => `<g class="soles"><rect class="lim" x="${x - gap - 34}" y="${y}" width="56" height="78" rx="28" transform="rotate(-14 ${x - gap} ${y + 40})"/><rect class="lim" x="${x + gap - 22}" y="${y}" width="56" height="78" rx="28" transform="rotate(14 ${x + gap} ${y + 40})"/></g>`;
const tom = (x: number, y: number, rx: number, h: number, name: string) =>
  `<g class="drum" data-drum="${name}"><path class="shell" d="M${x - rx} ${y}v${h}c0 ${rx * 0.4} ${2 * rx} ${rx * 0.4} ${2 * rx} 0v-${h}z"/><ellipse class="rim" cx="${x}" cy="${y}" rx="${rx}" ry="${rx * 0.34}"/><ellipse class="skin" cx="${x}" cy="${y}" rx="${rx * 0.82}" ry="${rx * 0.24}"/></g>`;
/** The light on a place that is free: from the roof to the drum, and still. */
const spot = (x: number, w: number) => `<polygon class="spot" points="${x - 46},-700 ${x + 46},-700 ${x + w},610 ${x - w},610"/><ellipse class="pool" cx="${x}" cy="606" rx="${w}" ry="26"/>`;

const FOTEN = `${spot(275, 190)}
  <g class="who">
    <path class="lim leg" d="M330 260C400 300 432 380 432 520" fill="none"/>
    <g class="shoe"><path class="lim" d="M392 500h64v44c26 4 42 20 42 46v18H378v-20c0-24 14-30 14-52z"/><path class="sole" d="M378 594h120v16H378z"/></g>
    <g class="bob"><circle class="bd" cx="270" cy="200" r="104"/><path class="tuft" d="M246 100c-8-30 6-44 22-52-2 18 2 26 14 48z"/>
      ${eyes(270, 178, 37, 26)}<path class="mo" d="M244 230q26 37.4 52 0z"/>${soles(270, 270, 52)}</g>
  </g>
  <path class="stand" d="M172 548l-34 62M378 548l34 62"/>
  <g class="drum" data-drum="kick"><circle class="ring" cx="275" cy="484" r="142"/><circle class="shell" cx="275" cy="484" r="126"/><circle class="skin" cx="275" cy="484" r="104"/><polygon class="heart" points="275,412 294,459 345,463 306,496 318,546 275,519 232,546 244,496 205,463 256,459"/></g>
  ${tom(208, 336, 58, 40, "tom")}${tom(338, 336, 50, 32, "tomHi")}`;

const HAND = (cls: string, flip: boolean) => `<g class="${cls}"><g${flip ? ` transform="scale(-1 1)"` : ""}><rect class="lim" x="-34" y="-52" width="62" height="96" rx="30"/><rect class="lim" x="10" y="-14" width="52" height="28" rx="14" transform="rotate(-32 10 0)"/></g></g>`;
const legs = (a: number, b: number, y: number) => `<path class="leg" d="M${a} ${y}V592M${b} ${y}V592"/><path class="lim feet" d="M${a - 50} 610c0-24 16-34 36-34h34v34zM${b + 50} 610c0-24-16-34-36-34h-34v34z"/>`;
const KLAPPEN = `${spot(250, 170)}
  <g class="who">${legs(206, 294, 360)}<g class="bob"><rect class="bd" x="146" y="86" width="208" height="296" rx="74"/><path class="tuft" d="M176 96c-16-24-10-42 2-54 8 12 16 14 22 44zM324 96c16-24 10-42-2-54-8 12-16 14-22 44z"/>
      ${eyes(250, 190, 40, 27)}<path class="mo" d="M218 250q32 44.2 64 0z"/>${soles(250, 356, 50)}</g>
    ${HAND("palmL", false)}${HAND("palmR", true)}</g>
  <path class="stand" data-of="snare" d="M250 520v50M250 552l-64 58M250 552l64 58"/>
  <g class="drum" data-drum="snare"><rect class="ring" x="118" y="404" width="264" height="150" rx="66"/><path class="shell" d="M134 446v66c0 38 232 38 232 0v-66z"/><ellipse class="rim" cx="250" cy="446" rx="116" ry="34"/><ellipse class="skin" cx="250" cy="446" rx="97" ry="25"/></g>
  <path class="stand" data-of="floor" d="M146 520v90M354 520v90"/>
  <g class="drum" data-drum="floor"><rect class="ring" x="112" y="372" width="276" height="216" rx="66"/><path class="shell" d="M130 414v126c0 42 240 42 240 0V414z"/><ellipse class="rim" cx="250" cy="414" rx="120" ry="36"/><ellipse class="skin" cx="250" cy="414" rx="100" ry="26"/></g>`;

const cym = (y: number, up: boolean) => (up
  ? `<path class="brass" d="M150 ${y}c44-12 88-16 104-44h72c16 28 60 32 104 44z"/>`
  : `<path class="brass low" d="M150 ${y}h280c-44 12-88 14-104 38h-72c-16-24-60-26-104-38z"/>`);
const TIKKEN = `${spot(290, 165)}
  <g class="who">${legs(136, 184, 490)}<g class="bob"><path class="tick" d="M160 100V26"/><circle class="ball" cx="160" cy="18" r="17"/><rect class="bd" x="92" y="86" width="136" height="430" rx="68"/>
      ${eyes(160, 178, 30, 24)}<path class="mo" d="M140 230q20 34 40 0z"/>${soles(160, 470, 40)}</g>
    <g class="stick"><path class="wood" d="M240 262 338 318"/><circle class="lim" cx="240" cy="262" r="32"/></g></g>
  <path class="stand" d="M290 300v310M290 562l-66 48M290 562l66 48"/>
  <g class="drum" data-drum="hat"><rect class="ring" x="126" y="292" width="328" height="160" rx="76"/>${cym(386, false)}<g class="top">${cym(378, true)}</g></g>`;

/** One of the band at the drum, 500 wide and 620 high, the floor at 610. */
export const MEMBER: Record<Member, string> = { 0: FOTEN, 1: KLAPPEN, 2: TIKKEN };
