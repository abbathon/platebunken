/**
 * The band's characters, one per track (band.ts), and the pictures for the styles and controls.
 * Flat shapes in the track's colour (--tc); the eyes close when muted (the lids), the mouth opens
 * on each note (--m), the whole body bobs on the beat (band.css). No words anywhere: a style is a
 * star, a moon, a disco ball, a fir tree, a boombox, a lightning bolt or a flame.
 */
import type { TrackKind } from "./grid.ts";

const eyes = (y: number, x1 = 46, x2 = 74, r = 9) => `
  <g class="eyes"><circle class="ew" cx="${x1}" cy="${y}" r="${r}"/><circle class="ew" cx="${x2}" cy="${y}" r="${r}"/>
  <circle class="ep" cx="${x1 + 2}" cy="${y + 2}" r="${r * 0.48}"/><circle class="ep" cx="${x2 + 2}" cy="${y + 2}" r="${r * 0.48}"/>
  <rect class="lid" x="${x1 - r - 2}" y="${y - r - 2}" width="${r * 2 + 4}" height="${r * 2 + 4}" rx="${r}"/>
  <rect class="lid" x="${x2 - r - 2}" y="${y - r - 2}" width="${r * 2 + 4}" height="${r * 2 + 4}" rx="${r}"/>
  <path class="shut" d="M${x1 - r} ${y + 1}q${r} ${r * 0.7} ${r * 2} 0M${x2 - r} ${y + 1}q${r} ${r * 0.7} ${r * 2} 0"/></g>`;
const mouth = (x: number, y: number, rx = 9) => `<ellipse class="mo" cx="${x}" cy="${y}" rx="${rx}" ry="4"/>`;
const legs = (x1 = 44, x2 = 76, y = 132) => `<rect class="leg" x="${x1 - 7}" y="${y}" width="14" height="16" rx="6"/><rect class="leg" x="${x2 - 7}" y="${y}" width="14" height="16" rx="6"/>`;

const BODY: Record<TrackKind, string> = {
  // A round drummer behind a little drum, sticks up.
  drums: `${legs()}<circle class="bd" cx="60" cy="84" r="46"/>${eyes(70)}${mouth(60, 94)}
    <g class="stick l"><rect x="14" y="70" width="6" height="44" rx="3" transform="rotate(-30 17 114)"/></g>
    <g class="stick r"><rect x="100" y="70" width="6" height="44" rx="3" transform="rotate(30 103 114)"/></g>
    <ellipse class="acc2" cx="60" cy="124" rx="34" ry="9"/><rect class="acc" x="26" y="116" width="68" height="22" rx="4"/><ellipse class="acc2" cx="60" cy="116" rx="34" ry="8"/>`,
  // The bass: a big low whale with a deep wide mouth.
  bass: `<path class="bd" d="M8 104c0-34 26-58 60-58 30 0 48 22 48 52 0 28-20 44-52 44H26C14 142 8 126 8 104z"/>
    <path class="bd" d="M102 70l16-22c2 10 0 22-8 30z"/><ellipse class="belly" cx="58" cy="116" rx="36" ry="18"/>
    ${eyes(80, 44, 72, 10)}${mouth(58, 108, 16)}<circle class="acc" cx="56" cy="36" r="5"/><circle class="acc" cx="66" cy="28" r="4"/>`,
  // Chords: a tall square with a keyboard for a belly.
  chords: `${legs()}<rect class="bd" x="18" y="22" width="84" height="112" rx="20"/>${eyes(54)}${mouth(60, 78)}
    <rect class="belly" x="28" y="92" width="64" height="30" rx="4"/>
    ${[0, 1, 2, 3, 4, 5].map((k) => `<line class="key" x1="${38 + k * 9}" y1="92" x2="${38 + k * 9}" y2="122"/>`).join("")}
    ${[0, 1, 3, 4].map((k) => `<rect class="bkey" x="${35 + k * 9}" y="92" width="6" height="16" rx="1"/>`).join("")}`,
  // Melody: a bird with a beak and a crest.
  melody: `${legs(50, 70)}<ellipse class="bd" cx="60" cy="88" rx="40" ry="46"/><path class="acc" d="M50 42c2-14 10-22 18-24-2 8 0 16 4 22z"/>
    <ellipse class="belly" cx="64" cy="102" rx="24" ry="26"/>${eyes(70, 48, 74, 8)}
    <path class="beak" d="M58 82l20 4-20 8z"/><path class="wing" d="M22 92c-10 14-6 30 6 36 4-12 4-24-6-36z"/>`,
  // Voice: a small singer holding a microphone to its mouth.
  voice: `${legs(48, 72)}<rect class="bd" x="28" y="34" width="64" height="100" rx="32"/>${eyes(62, 48, 72, 8)}${mouth(60, 84)}
    <rect class="mic" x="78" y="74" width="6" height="40" rx="3" transform="rotate(-20 81 74)"/><circle class="micH" cx="80" cy="74" r="10"/>`,
  // The record: a disc with a face; the label is the record's cover.
  record: `${legs()}<circle class="vinyl" cx="60" cy="80" r="52"/>
    ${[44, 38, 32].map((r) => `<circle class="groove" cx="60" cy="80" r="${r}"/>`).join("")}
    <circle class="bd" cx="60" cy="80" r="24"/><clipPath id="band-cover-lbl"><circle cx="60" cy="80" r="24"/></clipPath>
    <image class="cov" href="" x="36" y="56" width="48" height="48" clip-path="url(#band-cover-lbl)" preserveAspectRatio="xMidYMid slice"/>
    ${eyes(52, 46, 74, 9)}${mouth(60, 112)}`,
};

export function character(kind: TrackKind): string {
  return `<svg viewBox="0 0 120 150" aria-hidden="true" class="ch-${kind}">${BODY[kind]}</svg>`;
}

/** The style pictures (no words): a star, a moon, a disco ball, a fir tree, a boombox, a lightning bolt, a flame. */
export const STYLE_ICON: Record<string, string> = {
  pop: `<path d="M32 6l7.6 16.6 18 2-13.4 12.3 3.8 17.8L32 45.8 16 54.7l3.8-17.8L6.4 24.6l18-2z" fill="var(--c1)"/>`,
  lofi: `<path d="M40 8a24 24 0 1 0 16 40A22 22 0 0 1 40 8z" fill="var(--c3)"/><circle cx="50" cy="16" r="2.5" fill="var(--paper)"/><circle cx="56" cy="28" r="1.8" fill="var(--paper)"/>`,
  disco: `<line x1="32" y1="2" x2="32" y2="12" stroke="var(--paper)" stroke-width="2"/><circle cx="32" cy="34" r="22" fill="var(--c2)"/>
    ${[0, 1, 2, 3].map((r) => `<line x1="10" y1="${22 + r * 8}" x2="54" y2="${22 + r * 8}" stroke="var(--ink)" stroke-width="1.5" opacity=".5"/>`).join("")}
    ${[0, 1, 2, 3].map((c) => `<line x1="${18 + c * 9}" y1="13" x2="${18 + c * 9}" y2="55" stroke="var(--ink)" stroke-width="1.5" opacity=".5"/>`).join("")}
    <circle cx="24" cy="26" r="4" fill="var(--paper)" opacity=".8"/>`,
  folk: `<path d="M32 4l14 18h-7l12 16h-8l13 16H8l13-16h-8l12-16h-7z" fill="var(--c2)"/><rect x="28" y="54" width="8" height="8" fill="var(--print)"/>`,
  hiphop: `<rect x="4" y="20" width="56" height="34" rx="6" fill="var(--c1)"/><rect x="18" y="12" width="28" height="10" rx="3" fill="none" stroke="var(--c1)" stroke-width="4"/>
    <circle cx="18" cy="38" r="10" fill="var(--ink)"/><circle cx="18" cy="38" r="4" fill="var(--c3)"/><circle cx="46" cy="38" r="10" fill="var(--ink)"/><circle cx="46" cy="38" r="4" fill="var(--c3)"/>
    <rect x="27" y="26" width="10" height="5" rx="2" fill="var(--ink)"/>`,
  punk: `<path d="M38 2L12 36h16l-6 26 30-38H36z" fill="var(--c3)"/><path d="M6 10l6 4M58 50l-6-3M54 8l-5 5" stroke="var(--paper)" stroke-width="3" stroke-linecap="round"/>`,
  metal: `<path d="M32 4c4 10 14 14 14 28a14 14 0 0 1-28 0c0-6 3-10 6-13 0 6 3 9 6 9-2-8 0-16 2-24z" fill="var(--c1)"/>
    <path d="M32 30c2 5 7 8 7 14a7 7 0 0 1-14 0c0-4 3-7 4-9 0 3 2 4 3 4-1-3-1-6 0-9z" fill="var(--paper)" opacity=".85"/><rect x="10" y="56" width="44" height="5" rx="2" fill="var(--print)"/>`,
};

export const ICON = {
  undo: `<path d="M20 14L8 26l12 12" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 26h24a14 14 0 0 1 0 28h-8" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>`,
  scene: `<path d="M20 12l26 20-26 20z" fill="currentColor"/>`,
  stop: `<rect x="16" y="16" width="32" height="32" rx="6" fill="currentColor"/>`,
  mic: `<rect x="24" y="8" width="16" height="30" rx="8" fill="currentColor"/><path d="M16 30a16 16 0 0 0 32 0" fill="none" stroke="currentColor" stroke-width="4"/><rect x="30" y="46" width="4" height="10" fill="currentColor"/>`,
  play: `<path d="M22 12l28 20-28 20z" fill="currentColor"/>`,
};
