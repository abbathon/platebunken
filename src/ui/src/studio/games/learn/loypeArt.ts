/**
 * What Lysløypa looks like (loype.ts): a ski trail through a winter forest at dusk, one lamp on a
 * post for each note, and the songs' own creatures on skis. Flat shapes, as in the other games, and
 * no words. The world is drawn 1920 by 1080 and scaled to the screen.
 *
 * Also where every lamp stands (`trailOf`), pure, so loypeArt.test.ts can check that none hides
 * another or stands under his pads.
 */
import { stepOf, type Song } from "../../../songs.ts";

export const WORLD = { w: 1920, h: 1080 } as const;
/** The trail keeps clear of his pads, which are large here (loype.css): to the left of this. */
export const TRAIL = { left: 152, right: 1034, bottom: 1012, top: 440 } as const;

// ── the seven shapes (§5.3) ────────────────────────────────────────

/** One for each step of the scale, on the pad and on its lamps: circle, triangle, square, star, heart, drop, moon. */
const SHAPES = [
  `<circle cx="32" cy="32" r="22"/>`,
  `<path d="M32 13 54 49H10z" stroke="currentColor" stroke-width="7" stroke-linejoin="round"/>`,
  `<rect x="12" y="12" width="40" height="40" rx="6"/>`,
  `<path d="M32 7l7.3 16 17.4 2-12.9 11.8 3.5 17.2L32 45.4 16.7 54l3.5-17.2L7.3 25l17.4-2z" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>`,
  `<path d="M32 55C14 42 7 33 7 23.5 7 15 13 10 19.5 10c5.5 0 10 3 12.5 8 2.5-5 7-8 12.5-8C51 10 57 15 57 23.5 57 33 50 42 32 55z"/>`,
  `<path d="M32 6c9 13 18 22 18 33a18 18 0 0 1-36 0c0-11 9-20 18-33z"/>`,
  `<path d="M42 8a25 25 0 1 0 13 37A21 21 0 0 1 42 8z"/>`,
];
/** A pad's shape, for a 64 by 64 box. A low or a high one is the same shape, smaller. */
export function shapeOf(pad: number): string {
  const { step, octave } = stepOf(pad);
  return octave ? `<g transform="translate(32 32) scale(.6) translate(-32 -32)">${SHAPES[step]}</g>` : SHAPES[step];
}

// ── the creatures ──────────────────────────────────────────────────

const eyes = (y: number, x = 20, r = 12) => [80 - x, 80 + x].map((cx) => `<circle class="ey" cx="${cx}" cy="${y}" r="${r}"/>`).join("")
  + `<g class="look">${[80 - x, 80 + x].map((cx) => `<circle class="pu" cx="${cx + 1}" cy="${y + 2}" r="${r * 0.5}"/>`).join("")}</g>`;
const mouth = (y: number) => `<ellipse class="mo" cx="80" cy="${y}" rx="9" ry="4.5"/>`;
const legs = (c: string) => `<rect x="50" y="150" width="22" height="28" rx="8" fill="${c}"/><rect x="88" y="150" width="22" height="28" rx="8" fill="${c}"/>`;
const SKIS = `<path d="M6 183H140c9 0 13-4 15-12" fill="none" stroke="oklch(.34 .06 265)" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`;
const POLES = `<path d="M24 112 8 178M136 112l16 66" stroke="oklch(.4 .05 265)" stroke-width="5" stroke-linecap="round"/><path d="M2 172h14M144 172h14" stroke="oklch(.4 .05 265)" stroke-width="5" stroke-linecap="round"/>`;

const BEAR = "oklch(.62 .095 58)", BEAR_D = "oklch(.5 .085 55)", CREAM = "oklch(.9 .035 75)";
const CORAL = "oklch(.7 .15 22)", CORAL_D = "oklch(.58 .15 22)";
const BRASS = "oklch(.86 .1 98)", BRASS_D = "oklch(.7 .1 92)";
const FOX = "oklch(.69 .155 48)", FOX_D = "oklch(.58 .14 45)", SNOW = "oklch(.96 .012 250)";
const LILAC = "oklch(.72 .1 305)", LILAC_D = "oklch(.58 .11 305)", SKIN = "oklch(.86 .05 60)";

/** Each song's own: a bear, a school bag on legs, a sleigh bell, a fox, and Jakob in his nightcap. For a 160 by 190 box. */
const FRIENDS: Record<string, string> = {
  bjornen: `<circle cx="42" cy="38" r="19" fill="${BEAR}"/><circle cx="118" cy="38" r="19" fill="${BEAR}"/><circle cx="42" cy="38" r="9" fill="${BEAR_D}"/><circle cx="118" cy="38" r="9" fill="${BEAR_D}"/>
    ${legs(BEAR_D)}<rect x="26" y="26" width="108" height="138" rx="52" fill="${BEAR}"/><ellipse cx="80" cy="146" rx="32" ry="17" fill="${CREAM}" opacity=".5"/>
    <path d="M28 114c30 12 74 12 104 0v17c-30 12-74 12-104 0z" fill="${CORAL}"/><path d="M104 124l20-4 8 34-18 5z" fill="${CORAL_D}"/>
    <ellipse cx="80" cy="91" rx="29" ry="21" fill="${CREAM}"/>${eyes(62, 23)}<ellipse cx="80" cy="81" rx="10" ry="7" fill="var(--ink)"/>${mouth(99)}`,
  lisa: `<path d="M56 46V34a10 10 0 0 1 10-10h28a10 10 0 0 1 10 10v12" fill="none" stroke="${CORAL_D}" stroke-width="10" stroke-linecap="round"/>
    ${legs("oklch(.45 .06 265)")}<rect x="22" y="40" width="116" height="118" rx="22" fill="${CORAL}"/>
    <rect x="38" y="112" width="84" height="38" rx="12" fill="${CORAL_D}"/><path d="M22 62a22 22 0 0 1 22-22h72a22 22 0 0 1 22 22v30c-20 12-96 12-116 0z" fill="oklch(.78 .12 24)"/>
    <rect x="42" y="90" width="14" height="28" rx="5" fill="${CREAM}"/><rect x="104" y="90" width="14" height="28" rx="5" fill="${CREAM}"/>${eyes(68, 22)}${mouth(128)}`,
  bjelleklang: `${legs("oklch(.45 .06 265)")}<circle cx="80" cy="104" r="58" fill="${BRASS}"/><path d="M22.5 98h115a58 58 0 0 1 0 14h-115a58 58 0 0 1 0-14z" fill="${BRASS_D}"/>
    <circle cx="46" cy="130" r="6.5" fill="${BRASS_D}"/><circle cx="114" cy="130" r="6.5" fill="${BRASS_D}"/>
    <path d="M80 44C62 18 34 18 32 34s26 20 48 12c22 8 50 4 48-12S98 18 80 44z" fill="${CORAL}"/><circle cx="80" cy="42" r="10" fill="${CORAL_D}"/>${eyes(78, 21)}${mouth(130)}`,
  mikkel: `<path d="M44 158C0 164-8 104 22 74c4 28 16 42 38 48z" fill="${FOX}"/><path d="M22 74c-12 12-17 28-15 42 10-2 18-9 21-18-3-7-5-15-6-24z" fill="${SNOW}"/>
    ${legs(FOX_D)}<rect x="42" y="84" width="76" height="82" rx="34" fill="${FOX}"/><path d="M80 166c-16 0-22-22-20-46h40c2 24-4 46-20 46z" fill="${SNOW}"/>
    <path d="M22 12c6 4 28 16 36 26h44c8-10 30-22 36-26 6 44-2 84-58 112C24 96 16 56 22 12z" fill="${FOX}"/><path d="M31 27c8 5 16 11 20 17l-18 14c-3-10-3-21-2-31zM129 27c-8 5-16 11-20 17l18 14c3-10 3-21 2-31z" fill="${FOX_D}"/>
    <path d="M27 74c18-4 40 2 53 20 13-18 35-24 53-20-7 22-24 38-53 50-29-12-46-28-53-50z" fill="${SNOW}"/>${eyes(64, 23, 11)}<ellipse cx="80" cy="96" rx="9" ry="7" fill="var(--ink)"/>${mouth(110)}`,
  fader: `${legs(LILAC_D)}<rect x="28" y="44" width="104" height="120" rx="50" fill="${LILAC}"/><ellipse cx="80" cy="92" rx="43" ry="36" fill="${SKIN}"/>
    ${eyes(86, 19, 11)}<path d="M48 86a13 12 0 0 1 26 0zM86 86a13 12 0 0 1 26 0z" fill="${SKIN}"/><path d="M48 86h26M86 86h26" stroke="${LILAC_D}" stroke-width="4" stroke-linecap="round"/>
    <path d="M80 100c-6-7-22-8-32 3 7 8 24 9 32 2 8 7 25 6 32-2-10-11-26-10-32-3z" fill="${SNOW}"/>${mouth(114)}
    <path d="M32 66C34 24 76-4 120 8c22 6 32 28 30 46-8-12-20-16-32-14 8 8 11 17 11 26z" fill="${LILAC_D}"/><path d="M47 34c18 10 48 12 70 6l-9-10C92 32 74 30 59 21zM82 9c10 8 24 14 40 16l13-8c-12-10-32-14-53-8z" fill="${SNOW}"/><circle cx="149" cy="60" r="12" fill="${SNOW}"/>
    <rect x="28" y="54" width="104" height="17" rx="8.5" fill="${SNOW}"/><path d="M62 134h36M66 146h28" stroke="${LILAC_D}" stroke-width="4" stroke-linecap="round"/>`,
};
/** On skis, for the trail; without, for a pad. */
export const friend = (id: string): string => `<svg viewBox="0 0 160 190" aria-hidden="true">${POLES}${FRIENDS[id] ?? FRIENDS.bjornen}${SKIS}</svg>`;
export const portrait = (id: string): string => `<svg viewBox="-6 0 172 172" aria-hidden="true">${FRIENDS[id] ?? FRIENDS.bjornen}</svg>`;

// ── where the lamps stand ──────────────────────────────────────────

export interface Lamp { x: number; y: number; /** Its row, and the way the trail goes there. */ row: number; dir: 1 | -1 }
export interface TrailPlan {
  lamps: readonly Lamp[];
  /** The top of a post above the snow, a lamp's radius, and how tall the creature is under it. */
  post: number; r: number; tall: number;
  start: { x: number; y: number };
  /** By the fire, under the last lamp. */
  end: { x: number; y: number; dir: 1 | -1 };
  /** The trail itself, as an SVG path. */
  path: string;
}

/** A longer note has more way after it. */
const way = (len: number) => 0.5 + 0.5 * len;

/** A row for each line of the song (two lines a row when there are many), back and forth, one bend between. */
export function trailOf(song: Song): TrailPlan {
  const pair = song.phrases.length > 4 ? 2 : 1, rows: { from: number; to: number }[] = [];
  for (let k = 0; k < song.phrases.length; k += pair) rows.push({ from: song.phrases[k].from, to: song.phrases[Math.min(k + pair, song.phrases.length) - 1].to });
  const n = rows.length, high = 0.72;   // a post's height, of the way between two rows
  const pitch = Math.min(262, (TRAIL.bottom - TRAIL.top) / (n - 1 + 0.001));
  const block = (n - 1) * pitch, lowest = TRAIL.bottom - Math.max(0, TRAIL.bottom - TRAIL.top - block) * 0.42;
  const lamps: Lamp[] = [];
  let closest = Infinity;
  rows.forEach((row, k) => {
    const dir = k % 2 ? -1 : 1, y = lowest - (n - 1 - k) * pitch, notes = song.notes.slice(row.from, row.to);
    const ways = notes.slice(0, -1).map((x, i) => way(x.len) + (pair > 1 && song.phrases.some((p) => p.to === row.from + i + 1) ? 0.8 : 0));
    const unit = (TRAIL.right - TRAIL.left) / ways.reduce((a, b) => a + b, 0);
    let x = dir > 0 ? TRAIL.left : TRAIL.right;
    notes.forEach((_, i) => {
      lamps.push({ x: Math.round(x), y: Math.round(y), row: k, dir });
      x += dir * (ways[i] ?? 0) * unit;
      if (i < ways.length) closest = Math.min(closest, ways[i] * unit);
    });
  });
  const post = Math.min(172, pitch * high), r = Math.min(31, closest * 0.47);
  const first = lamps[0], last = lamps[lamps.length - 1], b = 74;
  let path = `M${first.x - 150} ${first.y}`;
  rows.forEach((_, k) => {
    const y = Math.round(lowest - (n - 1 - k) * pitch), dir = k % 2 ? -1 : 1, x = dir > 0 ? TRAIL.right : TRAIL.left;
    if (k === n - 1) { path += `L${last.x + last.dir * 60} ${y}`; return; }
    const y2 = Math.round(lowest - (n - 2 - k) * pitch);
    path += `L${x} ${y}C${x + dir * b * 1.35} ${y} ${x + dir * b * 1.35} ${y2} ${x} ${y2}`;
  });
  return {
    lamps, post, r, tall: post - r - 6, path,
    start: { x: first.x - 92, y: first.y }, end: { x: last.x, y: last.y, dir: last.dir },
  };
}

/** The trail, its lamps, and the fire at the end of it. */
export function trailArt(song: Song, plan: TrailPlan): string {
  const { r, post } = plan;
  const lamp = (l: Lamp, i: number) => {
    const pad = song.notes[i].pad, s = (r * 1.32) / 64;
    return `<g class="lamp" data-pad="${pad}" transform="translate(${l.x} ${l.y})"><ellipse class="pool" cx="0" cy="2" rx="${(r * 1.7).toFixed(1)}" ry="${(r * 0.5).toFixed(1)}"/>
      <path class="post" d="M0 0V${-post + r}"/><circle class="halo" cx="0" cy="${-post}" r="${(r * 1.62).toFixed(1)}"/><circle class="glass" cx="0" cy="${-post}" r="${r.toFixed(1)}"/>
      <g class="sh" transform="translate(${(-32 * s).toFixed(1)} ${(-post - 32 * s).toFixed(1)}) scale(${s.toFixed(3)})">${shapeOf(pad)}</g></g>`;
  };
  return `<svg class="lamps" viewBox="0 0 ${WORLD.w} ${WORLD.h}" aria-hidden="true">
    <path class="way" d="${plan.path}"/><path class="track" d="${plan.path}"/><path class="ridge" d="${plan.path}"/>
    ${plan.lamps.map(lamp).join("")}
    <g class="fire" transform="translate(${plan.end.x + plan.end.dir * 88} ${plan.end.y + 4})"><ellipse class="pool" cx="0" cy="0" rx="70" ry="18"/>
      <g class="flame"><path d="M0-86c10 22 34 32 34 58A34 30 0 0 1-34-28c0-20 16-24 18-42 8 6 12 12 14 20 4-10 4-22 2-36z" fill="oklch(.74 .16 55)"/><path d="M2-50c4 12 16 18 16 32A17 16 0 0 1-17-18c0-14 14-18 19-32z" fill="oklch(.9 .14 90)"/></g>
      <path d="M-40 2 36-14M40 2-36-14" stroke="oklch(.42 .06 55)" stroke-width="13" stroke-linecap="round"/></g></svg>`;
}

// ── the forest ─────────────────────────────────────────────────────

/** The same forest every time: he learns where he is. */
function seeded(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
function spruce(x: number, base: number, h: number, cls: string, snow: boolean): string {
  const p = (dx: number, dy: number) => `${(x + dx * h).toFixed(0)} ${(base - dy * h).toFixed(0)}`;
  const tree = `<path class="${cls}" d="M${p(0, 1)}L${p(0.15, 0.68)}L${p(0.08, 0.68)}L${p(0.22, 0.38)}L${p(0.12, 0.38)}L${p(0.29, 0.06)}L${p(0.04, 0.06)}L${p(0.04, -0.02)}L${p(-0.04, -0.02)}L${p(-0.04, 0.06)}L${p(-0.29, 0.06)}L${p(-0.12, 0.38)}L${p(-0.22, 0.38)}L${p(-0.08, 0.68)}L${p(-0.15, 0.68)}Z"/>`;
  if (!snow) return tree;
  // Snow on the left of every branch: the light there is comes from the moon.
  return tree + `<path class="cap" d="M${p(0, 1)}L${p(0.05, 0.89)}L${p(-0.04, 0.8)}L${p(-0.15, 0.68)}ZM${p(-0.08, 0.68)}L${p(0.02, 0.62)}L${p(-0.1, 0.5)}L${p(-0.22, 0.38)}ZM${p(-0.12, 0.38)}L${p(0, 0.31)}L${p(-0.15, 0.18)}L${p(-0.29, 0.06)}Z"/>`;
}

export function forest(): string {
  const rnd = seeded(20261), far: string[] = [], near: string[] = [], stars: string[] = [];
  for (let x = -20; x < 1960; x += 34 + rnd() * 30) far.push(spruce(x, 356 + rnd() * 8, 78 + rnd() * 62, "far", false));
  for (let x = 20; x < 1960; x += 74 + rnd() * 74) near.push(spruce(x, 384 + rnd() * 14, 120 + rnd() * 86, "near", true));
  const tall = [[1216, 452, 330], [1868, 470, 372], [1392, 430, 262], [1716, 436, 284], [1560, 424, 236], [-6, 474, 300]].map(([x, y, h]) => spruce(x, y, h, "tall", true));
  for (let k = 0; k < 64; k++) {
    const x = rnd() * 1920, y = 18 + rnd() * 236, r = 1.8 + rnd() * 2.6;
    stars.push(k % 7 ? `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${r.toFixed(1)}"/>` : `<path d="M${x.toFixed(0)} ${(y - 13).toFixed(0)}l3.4 9.6 9.6 3.4-9.6 3.4-3.4 9.6-3.4-9.6-9.6-3.4 9.6-3.4z"/>`);
  }
  const box = `viewBox="0 0 ${WORLD.w} ${WORLD.h}" aria-hidden="true"`;
  return `<svg class="stars" ${box}>${stars.join("")}</svg>
    <svg class="hills" ${box}>
      <path class="fell" d="M0 330 190 190l110 74 150-134 190 170 120-66 150 96 170-150 160 126 130-84 210 118 190-96 150 80v120H0z"/>
      <path class="peak" d="M450 130l78 70-36 8-30 34-34-22-38 12zM1080 180l62 50-34 4-24 26-30-22-32 10zM190 190l52 35-30 6-22 22-26-16-24 2z"/>
      ${far.join("")}</svg>
    <svg class="slope" ${box}><path class="snow" d="M0 366c300-34 620-6 960 0s640-30 960 6v708H0z"/>
      ${near.join("")}<path class="snow" d="M0 402c220-26 520 10 900-6s700-16 1020 10v674H0z"/><path class="drift" d="M0 560c260-46 520-10 760 6s560-40 1160 10v90c-520-60-860 6-1240-6S220 610 0 650zM0 830c360-40 700 30 1040 10s600-10 880 10v70c-420-40-760 40-1120 20S260 880 0 910z"/>
      ${tall.join("")}</svg>`;
}

/** Over the veil of night, so that it does not go out with the day. */
export const MOON = `<svg class="moon" viewBox="0 0 ${WORLD.w} ${WORLD.h}" aria-hidden="true"><circle cx="772" cy="112" r="52"/></svg>`;

/** Its key among the games: three lamps on a slope, and a pair of skis. In the machine's own colours. */
export const LOYPE_ICON = `<path d="M2 46c16-9 40-1 60-12v24a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4z" fill="var(--key-w, var(--paper))"/>`
  + [[12, 44, 25], [32, 43, 20], [52, 38, 15]].map(([x, y, t]) => `<path d="M${x} ${y}V${t}" stroke="var(--k2)" stroke-width="3.6" stroke-linecap="round"/><circle cx="${x}" cy="${t - 2}" r="12" fill="var(--k1)" opacity=".28"/><circle cx="${x}" cy="${t - 2}" r="7" fill="var(--k1)"/>`).join("")
  + `<path d="M9 57 45 48.5c3-.7 5-2.5 5.5-5M17 60.5l36-8.5c3-.7 5-2.5 5.5-5" fill="none" stroke="var(--k3)" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`;
