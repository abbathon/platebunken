/**
 * Themes — the chrome around the covers, and nothing else.
 *
 * A four-year-old who is currently deep into vikings should be able to have a viking record
 * player. That is worth building. But PRODUCT.md is explicit that "album art is the interface,
 * so the product's visual world must not compete with the covers it displays", so a theme is
 * bounded hard:
 *
 *  1. **Chrome only.** Background, frame, buttons, page furniture. A theme never overlays,
 *     tints, crops, filters or decorates the artwork. The sleeve is untouchable.
 *  2. **The parent sets it.** The child's device never asks him a question (PRODUCT.md), so
 *     there is no theme picker in the crate. It is config, later an admin-app setting.
 *  3. **A theme carries no spatial information.** It changes no position, no layout, no target
 *     size, no key mapping. That is what makes themes the one thing in this product that can be
 *     changed freely: switching from `natt` to `vikingtid` cannot move anything he has
 *     memorised, because a theme holds nothing to move.
 *  4. **Motion has a floor and a reason.** The frame settles when he presses a key, arriving from
 *     the direction his hand moved — that part is a reply. The tracer running its perimeter is
 *     not a reply, and it is here because the parent asked for a frame that is alive rather than
 *     a box. It is bounded instead of banned: only on the selected sleeve, never on the screen
 *     he leaves playing, never faster than `TRACER_FLOOR_MS`, and gone entirely under
 *     `prefers-reduced-motion`, which also restores a solid ring so selection survives it.
 *
 * This module is pure data. It touches no DOM, so it survives the prototype it is first used in.
 */

/** Every token every theme must define. The completeness test is the point of the list. */
export const TOKENS = [
  "ink", "ink-dim",
  "bg", "bg-raised", "bg-sunk",
  "edge",
  "glow", "glow-deep",
  "on-glow", "on-glow-dim",
  "frame-ring", "frame-orn", "frame-halo",
  "focus-soft",
] as const;

export type TokenName = (typeof TOKENS)[number];

export interface FrameSpec {
  /**
   * Corner ornament for the selected sleeve, drawn once for the TOP-LEFT corner in a
   * `0 0 32 32` viewBox and mirrored into the other three. `currentColor` throughout, so it
   * takes `frame-orn` without the theme restating it.
   *
   * Corners are placed, never stretched: a frame drawn as one scaled SVG would distort its
   * knotwork the moment a tile is not square-ish, and the crate's tile size is viewport-derived.
   */
  corner: string | null;
  /** Rendered size of each corner ornament, px. */
  cornerPx: number;
  /** Thickness of the ring itself, px. */
  ringPx: number;
  /** Gap between sleeve edge and ring, px. Keeps the frame off the art. */
  offsetPx: number;
  /** Duration of the settle when the selection lands, ms. 0 disables it. */
  settleMs: number;
  /**
   * Period of the light that runs the frame's perimeter, ms. 0 turns it off.
   *
   * **Never below TRACER_FLOOR_MS.** This is a bright moving edge roughly forty centimetres
   * from a small child's face, for as long as he is choosing. Slow enough and it is a lit
   * object; fast enough and it is a flicker. There is no published guidance for this exact
   * case, so the floor is derived and deliberately conservative, and a test enforces it.
   */
  tracerMs: number;
}

/** See FrameSpec.tracerMs. Derived, not quoted from a standard. */
export const TRACER_FLOOR_MS = 1800;

/**
 * A theme's own mark: a longship, a ringed planet, a moon. `0 0 64 64`, `currentColor`, and it
 * has to survive being drawn at 40px, because that is the size it appears at on the picker disc.
 *
 * This is the part a pre-reader actually uses. He cannot read "Vikingtid" and an orange dot does
 * not mean vikings to anyone; a longship does. The emblem is how he picks.
 */
export type Emblem = string;

/**
 * The backdrop. Fills the space the covers do not, behind everything, at a few percent opacity.
 *
 * This is where a theme is allowed to be a world rather than a palette — and it is the only
 * place, because it is the one surface that never competes with artwork: covers are opaque and
 * sit on top of it. `MOTIF_MAX_OPACITY` keeps it a texture rather than a picture.
 */
export interface Motif {
  /** `0 0 240 120`, `currentColor`, drawn to be cropped — it is scaled to cover. */
  svg: string;
  opacity: number;
  /**
   * Base period of the backdrop's motion, ms. 0 holds it still.
   *
   * **Never below `MOTIF_DRIFT_FLOOR_MS`.** This is the largest moving surface in the product,
   * in a bedroom, at night. Slow enough and it is weather; quick enough and it is a visualiser
   * behind the record he is trying to choose. Waves take their time.
   */
  driftMs: number;
}

/**
 * The shared motion vocabulary a motif may use, as class names on elements inside its SVG.
 * The keyframes live in the stylesheet so `prefers-reduced-motion` is honoured in one place.
 *
 * | class | what it does |
 * |---|---|
 * | `drift` | slides left by one full 80-unit wave period and repeats, seamlessly |
 * | `drift--slow`, `drift--slower` | the same, at 1.7x and 2.6x the period — parallax |
 * | `bob` | rises, falls and rolls a little, like something floating |
 * | `twinkle`, `twinkle--b`, `twinkle--c` | fades between dim and bright, out of phase |
 * | `spin` | turns very slowly about its own centre |
 *
 * A drifting element must be drawn from -90 to at least 330 on x, because it is shifted a
 * whole period and still has to cover a 0-240 viewBox at both ends of the cycle.
 */
export const MOTIF_MOTION = ["drift", "drift--slow", "drift--slower", "bob", "twinkle", "twinkle--b", "twinkle--c", "spin"] as const;

/** See Motif.driftMs. Derived and deliberately unhurried, like TRACER_FLOOR_MS. */
export const MOTIF_DRIFT_FLOOR_MS = 6000;

/** The shape of a chrome button's plate. Decorative only: see §4.7 on why it never clips
 *  the button itself, which stays a full 76px box whatever shape is painted on it. */
export type Plate = "round" | "shield" | "hex";

/** Backdrops above this stop being texture and start being a picture behind the covers. */
export const MOTIF_MAX_OPACITY = 0.08;

export interface Theme {
  id: string;
  /** Parent-facing, Norwegian. Never shown to the child; there is no text in his UI. */
  label: string;
  /** One line on what it is for, for the admin app. */
  note: string;
  tokens: Record<TokenName, string>;
  frame: FrameSpec;
  emblem: Emblem;
  motif: Motif;
  plate: Plate;
}

/** A plain corner bracket with a notch. The quietest ornament: two lines and a cut. */
const BRACKET = `
<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square">
  <path d="M32 1H5.5A4.5 4.5 0 0 0 1 5.5V32"/>
  <path d="M32 7.5H12"/>
  <path d="M7.5 32V12"/>
</g>`;

/**
 * Carved knotwork: two nested brackets, a trefoil interlace at the elbow, two rivets.
 * Stroked rather than filled so it stays legible at 34px and does not read as a blob.
 */
const KNOTWORK = `
<g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
  <path d="M32 2.6H10.5A7.9 7.9 0 0 0 2.6 10.5V32"/>
  <path d="M32 9.6H14A4.4 4.4 0 0 0 9.6 14V32"/>
  <path d="M6.4 6.4a5.4 5.4 0 0 1 7.6 0 5.4 5.4 0 0 1-7.6 7.6 5.4 5.4 0 0 1 0-7.6Z"/>
</g>
<circle cx="21.5" cy="6.1" r="1.6" fill="currentColor"/>
<circle cx="6.1" cy="21.5" r="1.6" fill="currentColor"/>`;

/** A thin rule and a four-point star. Sparse on purpose: space is mostly empty. */
const STARBURST = `
<path d="M32 3.2H6.4A3.2 3.2 0 0 0 3.2 6.4V32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
<path d="M11 4.4 12.5 9.5 17.6 11 12.5 12.5 11 17.6 9.5 12.5 4.4 11 9.5 9.5Z" fill="currentColor"/>`;


/** A rule that ripples once at the elbow, like the edge of a curtain of light. */
const RIPPLE = `
<path d="M32 3H8A5 5 0 0 0 3 8v24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
<path d="M10 11q3-3 6 0t6 0 6 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`;

/** A bracket with three rising bubbles in the corner it turns. */
const BUBBLES = `
<path d="M32 3H8A5 5 0 0 0 3 8v24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
<circle cx="12" cy="20" r="3" fill="none" stroke="currentColor" stroke-width="1.6"/>
<circle cx="17" cy="12" r="2.2" fill="currentColor"/>
<circle cx="23" cy="8.5" r="1.4" fill="currentColor"/>`;

/** A cracked bracket: the rule breaks into a jag, like rock that split. */
const CRAG = `
<path d="M32 3H17l-3 4-3-4H6.5A3.5 3.5 0 0 0 3 6.5V11l4 3-4 3v15" fill="none" stroke="currentColor"
      stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`;

/** A ring corner: a padded post and three ropes running out from it. */
const ROPES = `
<rect x="2" y="2" width="7" height="7" rx="2" fill="currentColor"/>
<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
  <path d="M9 4.5H32M9 11H32M9 17.5H32"/>
  <path d="M4.5 9V32M11 9V32M17.5 9V32" opacity="0.55"/>
</g>`;

// ── emblems ──────────────────────────────────────────────────────────────────
// Silhouettes, not line drawings. At 40px on a picker disc a stroked drawing turns to mush,
// and this is the one graphic in the product a pre-reader has to recognise on sight.

/**
 * A longship.
 *
 * The first draft put the sail down on the deck with four narrow bars and short prow curls, and
 * at 40px it read as a basket. What makes the silhouette a viking ship is the pair of stern and
 * prow posts curling high above the hull, and a sail that is plainly a sail — clear of the deck,
 * with gaps you can see. That is the whole design brief for this shape: it has to survive being
 * small, on a disc, for someone who cannot read the word underneath it.
 *
 * The second draft kept the stripes and lost anyway: the posts and the sail occupied the same
 * band, so they merged into one mass and it read as a crown. What works is separation — posts
 * out at the edges, a solid sail well inside them, and air between the two. Stripes are detail
 * a 40px drawing cannot spend.
 */
const SHIP = `
<g fill="currentColor">
  <path d="M5 40h54c-3 10-13 16-27 16S8 50 5 40Z"/>
  <path d="M5 40C0 30 1 19 9 12l4 5C7 22 6.5 30 10.5 40Z"/>
  <path d="M59 40c5-10 4-21-4-28l-4 5c6 5 6.5 13 2.5 23Z"/>
  <rect x="30.5" y="10" width="3" height="30"/>
  <rect x="20" y="16" width="24" height="18"/>
</g>`;

/** A ringed planet and a star. */
const PLANET = `
<g fill="currentColor">
  <circle cx="28" cy="32" r="15"/>
  <path d="M50 10.5 52.2 17l6.5 2.2-6.5 2.2L50 28l-2.2-6.6-6.5-2.2 6.5-2.2Z"/>
</g>
<ellipse cx="28" cy="34" rx="27" ry="8" fill="none" stroke="currentColor" stroke-width="3.2"
         transform="rotate(-20 28 34)"/>`;

/** A crescent and a star: the quietest possible mark, which is this theme's whole argument. */
const MOON = `
<g fill="currentColor">
  <path d="M39 5a27 27 0 1 0 20 45A22.5 22.5 0 0 1 39 5Z"/>
  <path d="M18 8 20 14l6 2-6 2-2 6-2-6-6-2 6-2Z"/>
</g>`;

/** Mountains under a band of northern light. The band is what makes it not just mountains. */
const AURORA = `
<g fill="currentColor">
  <path d="M2 58 20 32l8 9 12-17 22 34Z"/>
  <path d="M3 22C14 10 26 22 38 12c7-6 15-8 23-7l-1 7c-7 0-13 2-19 7C28 30 15 20 5 31Z"/>
</g>`;

/** A whale, spouting. Round and friendly at 40px: a body, a tail, a spout. */
const WHALE = `
<g fill="currentColor">
  <path d="M3 37c0-11 11-19 27-19 13 0 22 6 26 15 0 9-12 18-29 18C12 51 3 46 3 37Z"/>
  <path d="M52 33l9-9c2 5 1 10-3 13 4 2 5 6 4 10l-10-6Z"/>
  <path d="M22 14c-1-4-5-6-9-5 4 1 6 3 7 6ZM24 14c1-4 5-6 9-5-4 1-6 3-7 6Z"/>
</g>`;

/** A volcano throwing three stones of lava. */
const VOLCANO = `
<g fill="currentColor">
  <path d="M2 60 22 28h6l4 5 4-5h6l20 32Z"/>
  <circle cx="26" cy="16" r="4.2"/>
  <circle cx="37" cy="9" r="3.4"/>
  <circle cx="46" cy="18" r="3.6"/>
</g>`;

/**
 * A boxing glove, thumb out, cuff at the bottom. The thumb is what makes it a glove and not a
 * mitten or a blob at 40px, so it is drawn as its own clear lobe with air around it.
 */
const GLOVE = `
<g fill="currentColor">
  <path d="M22 6c-9 0-15 7-15 17 0 7 3 12 7 15v6h28v-6c6-4 10-10 10-18C52 11 44 6 34 6Z"/>
  <path d="M7 27c-4 1-6 4-5 8 1 3 4 4 8 3l3-1-1-10Z"/>
  <rect x="13" y="47" width="30" height="11" rx="3"/>
</g>`;

// ── motifs ───────────────────────────────────────────────────────────────────
// Drawn to be cropped: these are scaled to cover the screen at a few percent opacity, so
// composition matters less than even texture. Covers are opaque and sit on top of them.

/** Waves, with a ship riding them. */
const SEA = `
<g fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
  <path class="drift"        d="M-90 88q20-14 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0"/>
  <path class="drift--slow"  d="M-90 102q20-14 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0"/>
  <path class="drift--slower" d="M-90 116q20-14 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0"/>
</g>
<g class="bob">
  <g fill="currentColor" transform="translate(86 22) scale(0.9)">${SHIP}</g>
</g>`;

/** A starfield and the edge of something large. */
const STARS = (() => {
  // Deterministic: a fixed lattice jittered by an integer hash, so the field is even and the
  // file does not change between builds. Three groups, so they can twinkle out of phase —
  // sixty-four separately animated circles would be sixty-four things to repaint.
  const groups: string[][] = [[], [], []];
  for (let i = 0; i < 64; i++) {
    const h = (i * 2654435761) >>> 0;
    const x = ((i % 16) * 15 + (h % 13)).toFixed(0);
    const y = (Math.floor(i / 16) * 30 + ((h >>> 8) % 27)).toFixed(0);
    const r = (0.9 + ((h >>> 16) % 5) * 0.42).toFixed(2);
    groups[i % 3]!.push(`<circle cx="${x}" cy="${y}" r="${r}"/>`);
  }
  const cls = ["twinkle", "twinkle--b", "twinkle--c"];
  return groups.map((g, i) => `<g class="${cls[i]}" fill="currentColor">${g.join("")}</g>`).join("")
    + `<circle cx="238" cy="14" r="52" fill="none" stroke="currentColor" stroke-width="2.5"/>`
    + `<ellipse class="spin" cx="238" cy="16" rx="76" ry="16" fill="none" stroke="currentColor" `
    + `stroke-width="2" transform="rotate(-18 238 16)"/>`;
})();

/** Curtains of light over a ridge, and a few stars. */
const LIGHTS = `
<g fill="none" stroke="currentColor" stroke-linecap="round">
  <path class="drift--slower" stroke-width="9" d="M-90 30q20-12 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0"/>
  <path class="drift--slow"   stroke-width="4" d="M-90 44q20-10 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0"/>
</g>
<g class="twinkle" fill="currentColor"><circle cx="18" cy="12" r="0.66"/><circle cx="96" cy="8" r="0.55"/><circle cx="170" cy="14" r="0.72"/></g>
<g class="twinkle--b" fill="currentColor"><circle cx="58" cy="20" r="0.55"/><circle cx="134" cy="22" r="0.66"/><circle cx="214" cy="9" r="0.55"/></g>
<path fill="currentColor" d="M0 120V98l22-18 14 10 26-24 20 16 18-12 30 26 20-14 28 20 22-12 40 22v16Z"/>`;

/** The surface far above, bubbles, and a whale passing through the dark. */
const DEEP = `
<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
  <path class="drift--slow" d="M-90 10q20-8 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0"/>
</g>
<g class="twinkle" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="30" cy="96" r="1.65"/><circle cx="36" cy="80" r="1.1"/><circle cx="160" cy="70" r="1.43"/></g>
<g class="twinkle--b" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="34" cy="64" r="0.88"/><circle cx="166" cy="52" r="0.99"/><circle cx="210" cy="100" r="1.65"/></g>
<g class="bob"><g fill="currentColor" transform="translate(82 46) scale(0.95)">${WHALE}</g></g>`;

/** A mountain on the horizon, embers in the air, smoke drifting over. */
const EMBERS = `
<path fill="currentColor" d="M110 120 150 70h14l8 9 8-9h14l40 50Z"/>
<g fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round">
  <path class="drift--slower" d="M-90 30q20-10 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0"/>
</g>
<g class="twinkle" fill="currentColor"><circle cx="150" cy="54" r="0.88"/><circle cx="182" cy="40" r="0.72"/><circle cx="40" cy="90" r="0.66"/></g>
<g class="twinkle--b" fill="currentColor"><circle cx="164" cy="44" r="0.66"/><circle cx="196" cy="58" r="0.83"/><circle cx="80" cy="70" r="0.55"/></g>
<g class="twinkle--c" fill="currentColor"><circle cx="172" cy="30" r="0.55"/><circle cx="140" cy="38" r="0.66"/><circle cx="20" cy="60" r="0.72"/></g>`;

/** Ring ropes across the room, and cameras flashing somewhere out in the crowd. */
const ARENA = `
<g fill="none" stroke="currentColor" stroke-linecap="round">
  <path stroke-width="3" d="M-10 70H250"/>
  <path stroke-width="3" d="M-10 86H250"/>
  <path stroke-width="3" d="M-10 102H250"/>
  <rect x="14" y="58" width="10" height="62" rx="3" fill="currentColor" stroke="none"/>
  <rect x="216" y="58" width="10" height="62" rx="3" fill="currentColor" stroke="none"/>
</g>
<g class="twinkle" fill="currentColor"><circle cx="40" cy="22" r="1.1"/><circle cx="128" cy="14" r="0.9"/><circle cx="196" cy="30" r="1"/></g>
<g class="twinkle--b" fill="currentColor"><circle cx="72" cy="34" r="0.9"/><circle cx="160" cy="24" r="1.1"/><circle cx="16" cy="40" r="0.8"/></g>
<g class="twinkle--c" fill="currentColor"><circle cx="100" cy="28" r="1"/><circle cx="226" cy="16" r="0.9"/><circle cx="56" cy="10" r="0.8"/></g>`;

export const THEMES: readonly Theme[] = [
  {
    id: "natt",
    label: "Natt",
    note: "The default. Least visual world, most album art. Start here.",
    tokens: {
      "ink": "#f4f1ea", "ink-dim": "#a49e93",
      "bg": "#0a0a0c", "bg-raised": "#141317", "bg-sunk": "#050506",
      "edge": "#2a2830",
      "glow": "#ffb84d", "glow-deep": "#7a4a06",
      "on-glow": "#17120a", "on-glow-dim": "#4a3a12",
      "frame-ring": "#ffb84d", "frame-orn": "#ffb84d", "frame-halo": "rgb(255 184 77 / 0.10)",
      "focus-soft": "#241f14",
    },
    frame: { corner: BRACKET, cornerPx: 26, ringPx: 5, offsetPx: 6, settleMs: 150, tracerMs: 4200 },
    emblem: MOON,
    // No backdrop at all. This theme's argument is that the covers carry the room, and a
    // backdrop would be arguing with itself.
    motif: { svg: "", opacity: 0, driftMs: 0 },
    plate: "round",
  },
  {
    id: "vikingtid",
    label: "Vikingtid",
    note: "Carved oak, iron and ember. For a child who is currently deep into vikings.",
    tokens: {
      "ink": "#f3ecdd", "ink-dim": "#9d9183",
      "bg": "#0b0a08", "bg-raised": "#17130d", "bg-sunk": "#050403",
      "edge": "#3b2f21",
      "glow": "#e4552b", "glow-deep": "#6d2410",
      "on-glow": "#190a04", "on-glow-dim": "#5e2a14",
      "frame-ring": "#e4552b", "frame-orn": "#d8a24a", "frame-halo": "rgb(228 85 43 / 0.12)",
      "focus-soft": "#2a150c",
    },
    // Slower and heavier than natt: the frame should land like a lid, not a blink, and the
    // light travelling its edge should read as an ember crawling along carved oak.
    frame: { corner: KNOTWORK, cornerPx: 34, ringPx: 6, offsetPx: 8, settleMs: 200, tracerMs: 5200 },
    emblem: SHIP,
    motif: { svg: SEA, opacity: 0.055, driftMs: 17000 },
    plate: "shield",
  },
  {
    id: "romfart",
    label: "Romfart",
    note: "Deep space. Proves a theme is a system, not a special case. Its drift is opt-in.",
    tokens: {
      "ink": "#eef1ff", "ink-dim": "#949cb8",
      "bg": "#05060d", "bg-raised": "#101426", "bg-sunk": "#02030a",
      "edge": "#242a4a",
      "glow": "#5ce1e6", "glow-deep": "#0d5b60",
      "on-glow": "#031516", "on-glow-dim": "#10474a",
      "frame-ring": "#5ce1e6", "frame-orn": "#b9c6ff", "frame-halo": "rgb(92 225 230 / 0.12)",
      "focus-soft": "#0c2b2d",
    },
    // The fastest tracer of the three, still well above the floor.
    frame: { corner: STARBURST, cornerPx: 30, ringPx: 5, offsetPx: 7, settleMs: 140, tracerMs: 2600 },
    emblem: PLANET,
    motif: { svg: STARS, opacity: 0.06, driftMs: 9000 },
    plate: "hex",
  },
  {
    id: "nordlys",
    label: "Nordlys",
    note: "Green and violet light over a ridge. Slow curtains, a few stars: winter outside the window.",
    tokens: {
      "ink": "#eefaf4", "ink-dim": "#93a8a0",
      "bg": "#05090f", "bg-raised": "#0e1620", "bg-sunk": "#020508",
      "edge": "#22303a",
      "glow": "#6ef0a8", "glow-deep": "#0f5a3a",
      "on-glow": "#04140c", "on-glow-dim": "#1c5a3c",
      "frame-ring": "#6ef0a8", "frame-orn": "#c3a6ff", "frame-halo": "rgb(110 240 168 / 0.12)",
      "focus-soft": "#0c2a1e",
    },
    // The slowest tracer and the slowest drift: aurora does not hurry.
    frame: { corner: RIPPLE, cornerPx: 28, ringPx: 5, offsetPx: 7, settleMs: 170, tracerMs: 5600 },
    emblem: AURORA,
    motif: { svg: LIGHTS, opacity: 0.07, driftMs: 21000 },
    plate: "round",
  },
  {
    id: "havdyp",
    label: "Havdyp",
    note: "Deep water: blue light from far above, bubbles, a whale going by.",
    tokens: {
      "ink": "#eaf4ff", "ink-dim": "#8fa6bd",
      "bg": "#03070f", "bg-raised": "#0b1526", "bg-sunk": "#01030a",
      "edge": "#1d2c44",
      "glow": "#4cb4ff", "glow-deep": "#0b4a7a",
      "on-glow": "#021220", "on-glow-dim": "#0f3d63",
      "frame-ring": "#4cb4ff", "frame-orn": "#9ee7ff", "frame-halo": "rgb(76 180 255 / 0.12)",
      "focus-soft": "#0a2238",
    },
    frame: { corner: BUBBLES, cornerPx: 30, ringPx: 5, offsetPx: 7, settleMs: 180, tracerMs: 4800 },
    emblem: WHALE,
    motif: { svg: DEEP, opacity: 0.06, driftMs: 15000 },
    plate: "round",
  },
  {
    id: "vulkan",
    label: "Vulkan",
    note: "Lava red and gold, embers in the air. The loudest room, for the loudest records.",
    tokens: {
      "ink": "#fff1ec", "ink-dim": "#b39a92",
      "bg": "#0c0605", "bg-raised": "#1a0e0b", "bg-sunk": "#050202",
      "edge": "#3a201a",
      "glow": "#ff4f6d", "glow-deep": "#7a1426",
      "on-glow": "#1a0408", "on-glow-dim": "#5a1220",
      "frame-ring": "#ff4f6d", "frame-orn": "#ffb43d", "frame-halo": "rgb(255 79 109 / 0.12)",
      "focus-soft": "#2e0e14",
    },
    frame: { corner: CRAG, cornerPx: 30, ringPx: 6, offsetPx: 8, settleMs: 160, tracerMs: 3200 },
    emblem: VOLCANO,
    motif: { svg: EMBERS, opacity: 0.065, driftMs: 13000 },
    plate: "shield",
  },
  {
    id: "ringen",
    label: "Ringen",
    note: "Training-montage boxing: championship gold, glove red, ring ropes, flashbulbs in the dark. No film, no names.",
    tokens: {
      "ink": "#fbf7ee", "ink-dim": "#a9a39a",
      "bg": "#0b0a0d", "bg-raised": "#18161b", "bg-sunk": "#050407",
      "edge": "#33303a",
      "glow": "#f5c518", "glow-deep": "#7a5f05",
      "on-glow": "#1a1402", "on-glow-dim": "#5c4706",
      "frame-ring": "#f5c518", "frame-orn": "#e8352e", "frame-halo": "rgb(245 197 24 / 0.12)",
      "focus-soft": "#2a230b",
    },
    // A quick settle — a jab, not a lid — and the tracer runs like a skipping rope.
    frame: { corner: ROPES, cornerPx: 30, ringPx: 6, offsetPx: 8, settleMs: 120, tracerMs: 2400 },
    emblem: GLOVE,
    // The ropes hold still; only the flashbulbs move, and those only fade.
    motif: { svg: ARENA, opacity: 0.06, driftMs: 8000 },
    plate: "round",
  },
];

/**
 * The next theme for a rotation: any theme but the current one, chosen by `pick` (0 ≤ pick < 1,
 * Math.random in the page, fixed in tests). Never the same room twice in a row, or a rotation
 * would sometimes visibly do nothing.
 */
export function nextRotationTheme(currentId: string, pick: number): Theme {
  const others = THEMES.filter((t) => t.id !== currentId);
  return others[Math.min(others.length - 1, Math.floor(pick * others.length))] ?? themeById(currentId);
}

/**
 * Plate shapes, as clip paths.
 *
 * These are painted on a layer *inside* the button, never applied to the button itself: a
 * clip-path on the control would clip its hit area too, and §4.5 puts a hard 76px floor under
 * every target because measured tap accuracy at this age is 57%. A theme may change what a
 * control looks like. It may never change what it is possible to hit.
 */
const PLATE_CLIP: Record<Plate, string> = {
  round: "circle(50%)",
  shield: "polygon(0% 0%, 100% 0%, 100% 58%, 50% 100%, 0% 58%)",
  hex: "polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%)",
};

export const DEFAULT_THEME_ID = "natt";

export function themeById(id: string | null | undefined): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES.find((t) => t.id === DEFAULT_THEME_ID)!;
}

/** The theme as CSS custom properties, ready to set on an element. Pure: no DOM here. */
export function themeVars(theme: Theme): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const t of TOKENS) vars[`--${t}`] = theme.tokens[t];
  vars["--frame-ring-w"] = `${theme.frame.ringPx}px`;
  vars["--frame-offset"] = `${theme.frame.offsetPx}px`;
  vars["--frame-corner"] = `${theme.frame.cornerPx}px`;
  vars["--frame-settle"] = `${theme.frame.settleMs}ms`;
  vars["--frame-tracer"] = `${theme.frame.tracerMs}ms`;
  vars["--motif-opacity"] = String(theme.motif.opacity);
  vars["--motif-drift"] = `${theme.motif.driftMs}ms`;
  vars["--btn-plate"] = PLATE_CLIP[theme.plate];
  return vars;
}

/** The corner ornament as a standalone SVG string, or "" for themes that have none. */
export function cornerSvg(theme: Theme): string {
  if (!theme.frame.corner) return "";
  return `<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">${theme.frame.corner}</svg>`;
}

/** The theme's mark. The thing he points at when he wants vikings. */
export function emblemSvg(theme: Theme): string {
  return `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">${theme.emblem}</svg>`;
}

/** The backdrop, scaled to cover and cropped. "" for themes that have none. */
export function motifSvg(theme: Theme): string {
  if (!theme.motif.svg) return "";
  return `<svg viewBox="0 0 240 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true" `
    + `focusable="false">${theme.motif.svg}</svg>`;
}
