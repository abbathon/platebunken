/**
 * The parent's review queue, at /admin — and since the stats work, the parent's numbers too.
 *
 * ARCHITECTURE.md §6: cover, artist, annotations, ✓ / ✗. Ten seconds a day, on a phone.
 *
 * **Served as one self-contained string, not built by Vite.** The child's crate is the thing
 * with a bundle, a service worker and a font pipeline; this is a page the parent opens once a
 * day on a phone with a good connection. Giving it a second Vite entry would mean a second
 * build output, a second set of fingerprinted asset names for the service worker to be told
 * about, and a config change that can break the child's crate while nobody is looking at it.
 * A string in a .ts file has none of those failure modes and ships with `COPY src/server`.
 *
 * Two deliberate constraints on the code below:
 *
 *   - **No backticks anywhere inside it.** This whole file is one template literal, and a
 *     backtick ends the string. That already cost this project a migration (see the commit
 *     for schema v3), so the rule is absolute rather than careful. The same goes for a dollar
 *     sign followed by a brace, and every backslash inside is doubled, because the TypeScript
 *     literal eats one before the browser ever sees the script.
 *   - **The DOM is built with createElement and textContent, never innerHTML.** Artist and
 *     album titles arrive from Qobuz and are not this project's strings to trust. textContent
 *     makes injection impossible rather than unlikely, and costs nothing at this size.
 *
 * The page never auto-decides anything. Flags are drawn loudly and sort the queue; §5 is
 * explicit that a person decides, because the most notorious record in the genre passes every
 * automated theme filter.
 *
 * **Three tabs, because the queue outgrew one page.** The first version was a column of tall
 * cards with a search box above it, which was right for a queue of five and wrong for the 142
 * a bad week actually produced: the parent scrolled a few metres of cards, every ✓ re-rendered
 * the whole page and threw them back to the top, and a search result landed above everything
 * they had scrolled past. So:
 *
 *   - **Kø** is compact rows that expand in place, with an instant client-side filter. A
 *     decision is optimistic: the row folds away where it stands and the list is never rebuilt
 *     behind the parent's thumb. The server is asked again in the background, and only rows
 *     that genuinely changed are added or removed — `reconcile()` is the one place that does it.
 *   - **Søk** searches as the parent types, shows what is already in the queue before Qobuz
 *     has answered, and says of every hit where that release already stands (`status`, from
 *     `manualAdd.ts`), so "Legg til" is never offered for a record that is already on the grid.
 *   - **Statistikk** is `/api/stats`, drawn with plain elements — no chart library, for the
 *     same reason there is no bundle.
 *   - **Above every tab** one line says whether anything needs the parent, with a way to each thing
 *     that does (paintSum; needs.ts), and how the kiosks are.
 *   - **Uke** is the weekly digest of an open-gate profile, with block buttons (plan §5.8). It
 *     is hidden until `/api/profiles` names such a profile, so a one-child household sees the
 *     page as before. Søk shows blocked records too, marked "blokkert", with the undo.
 */
/**
 * The same four digits that guard the settings screen on the device.
 *
 * **The parent's login.** The page opens with NOTE_PIN, checked by the server
 * (/api/review/login), which then sets an HttpOnly cookie for SESSION_DAYS (adminSession.ts).
 * Every /api/review route requires it, so another device on the LAN gets nothing, and the
 * dashboard never asks for a PIN again on that phone. No PIN is ever in the page.
 */
export function adminHtml(): string {
  return ADMIN_HTML;
}

const ADMIN_HTML = `<!doctype html>
<html lang="no">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="color-scheme" content="dark">
<title>Platebunken — kø</title>
<style>
  :root {
    --bg: #14110f; --card: #1e1a17; --line: #2e2823; --raise: #26211d;
    --ink: #f2ece4; --dim: #a1968a; --faint: #908478;
    --yes: #5c9c5c; --no: #4a4038; --warn: #c8913c; --hot: #b4564a;
    --bar: #7a6a58; --acc: #d9a85e;
    --radius: 14px;
    /* The sticky tab bar's height, so the sticky filter under it and scroll-margin agree. */
    --barh: 52px;
    --top: calc(var(--barh) + env(safe-area-inset-top));
  }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  /* The hidden attribute is only display:none in the UA stylesheet, so ANY author display
     rule beats it. .gate is display:grid, so hiding it did nothing and the gate stayed on
     screen behind the unlocked queue. This is the guard, and it is why every hidden element
     here is trustworthy. (No backticks in this file — see the header.) */
  [hidden] { display: none !important; }
  html { -webkit-text-size-adjust: 100%; }
  body {
    margin: 0; background: var(--bg); color: var(--ink);
    font: 16px/1.45 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
    padding: 0 16px calc(88px + env(safe-area-inset-bottom));
    max-width: 680px; margin-inline: auto; overflow-x: hidden;
  }
  button { font: inherit; color: var(--ink); cursor: pointer; }
  button:disabled { opacity: .45; cursor: default; }
  button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible, summary:focus-visible {
    outline: 2px solid var(--acc); outline-offset: 2px;
  }
  h1 { font-size: 17px; margin: 0; letter-spacing: .01em; font-weight: 650; }
  h2 { font-size: 12px; text-transform: uppercase; letter-spacing: .08em;
       color: var(--dim); margin: 26px 0 10px; font-weight: 620; }
  .dim { color: var(--dim); }
  .detail { display: block; font-size: 12px; opacity: .8; margin-top: 2px; overflow-wrap: anywhere; }
  .num { font-variant-numeric: tabular-nums; }

  /* ── the bar ─────────────────────────────────────────────────── */
  .bar {
    position: sticky; top: 0; z-index: 20; background: var(--bg);
    margin: 0 -16px; padding: env(safe-area-inset-top) 16px 0;
    border-bottom: 1px solid var(--line);
  }
  .bar-in { height: var(--barh); display: flex; align-items: center; gap: 14px; }
  .brand { display: none; }
  .tabs { display: flex; flex: 1; gap: 4px; min-width: 0; overflow-x: auto; scrollbar-width: none; }
  .tabs::-webkit-scrollbar { display: none; }
  .tab {
    flex: 1 0 auto; min-height: 44px; border: 0; border-radius: 10px; background: transparent;
    color: var(--dim); font-weight: 600; font-size: 14.5px; padding: 0 5px; white-space: nowrap;
  }
  .tab[aria-selected="true"] { background: var(--raise); color: var(--ink); }
  .tab .n { font-weight: 500; color: var(--dim); font-variant-numeric: tabular-nums; margin-left: 3px; }
  /* Does anything need the parent? One line under the tabs, and what it is about when something does. */
  .sum { margin: 10px 0 0; }
  .sum-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 44px; }
  .sum-what { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; min-height: 44px; padding: 0; border: 0;
              background: transparent; text-align: left; font-weight: 640; font-size: 15.5px; line-height: 1.3; }
  .sum-what:disabled { opacity: 1; }
  .sum-what i, .sum-line i { width: 9px; height: 9px; border-radius: 999px; background: var(--faint); flex: none; }
  .sum [data-level="ok"] > i { background: var(--yes); }
  .sum [data-level="wait"] > i { background: var(--acc); }
  .sum [data-level="warn"] > i { background: var(--warn); }
  .sum [data-level="bad"] > i { background: var(--hot); }
  .sum-lines { margin: 4px 0 0; border: 1px solid var(--line); border-radius: 12px; background: var(--card); overflow: hidden; }
  .sum-line { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 48px; padding: 9px 12px; border: 0;
              background: transparent; text-align: left; font-size: 14.5px; line-height: 1.35; }
  .sum-lines > * + * { border-top: 1px solid var(--line); }
  .sum-line > span { flex: 1; min-width: 0; overflow-wrap: anywhere; font-weight: 600; }
  .sum-line small { display: block; color: var(--dim); font-size: 13px; font-weight: 400; margin-top: 1px; }
  .sum-line b { color: var(--dim); font-weight: 500; font-size: 18px; flex: none; }
  .sum-bed { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .sum-bed .fchip { min-height: 44px; font-size: 12.5px; padding: 0 9px; }
  /* The kiosks at a glance: the worst of them, and the lines behind it. */
  .health { flex: none; display: inline-flex; align-items: center; gap: 7px; min-height: 44px; min-width: 40px;
            justify-content: center; border: 1px solid var(--line); border-radius: 999px; background: transparent;
            color: var(--dim); font-size: 13px; font-weight: 600; padding: 0 10px; }
  .health i { width: 9px; height: 9px; border-radius: 999px; background: var(--faint); flex: none; }
  .health[data-level="ok"] i { background: var(--yes); }
  .health[data-level="warn"] i { background: var(--warn); }
  .health[data-level="bad"] i { background: var(--hot); }
  .health[aria-expanded="true"] { background: var(--raise); color: var(--ink); }
  /* Which kiosk the whole page is about: his crate or her wall. Every tab follows it. */
  .scope { display: flex; gap: 6px; padding: 8px 0 2px; overflow-x: auto; scrollbar-width: none; }
  .scope::-webkit-scrollbar { display: none; }
  .scope button { flex: 1 0 auto; min-height: 44px; border: 1px solid var(--line); border-radius: 999px; background: transparent;
                  color: var(--dim); font-size: 13.5px; font-weight: 600; padding: 0 14px; white-space: nowrap; }
  .scope button[aria-pressed="true"] { background: var(--ink); color: var(--bg); border-color: var(--ink); }
  .scope button small { font-weight: 500; margin-right: 3px; }
  .health-panel { margin: 10px 0 0; padding: 12px 14px 14px; border: 1px solid var(--line); border-radius: 12px; background: #191512; }
  .health-panel .since { margin: 0; font-size: 13.5px; color: var(--dim); }
  .health-panel .since p { margin: 3px 0; }
  .health-panel .since .warn { color: #e8c07a; }
  .health-panel .since .bad { color: #f0c4bc; }
  .kiosk + .kiosk { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--line); }
  .kiosk-h { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; font-size: 14px; }
  .kiosk-h b { font-weight: 650; }
  .kiosk-h span { color: var(--dim); font-size: 12.5px; margin-left: auto; }
  .kiosk-h i { width: 9px; height: 9px; border-radius: 999px; background: var(--yes); flex: none; }
  .kiosk-h i[data-level="warn"] { background: var(--warn); }
  .kiosk-h i[data-level="bad"] { background: var(--hot); }
  .kiosk-acts { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; }
  .kiosk-acts .btn { flex: 1 1 auto; min-height: 44px; padding: 6px 10px; font-size: 13.5px; }
  .kiosk-cmd { margin: 6px 0 0; font-size: 13px; color: var(--dim); }

  /* ── shared atoms ────────────────────────────────────────────── */
  .art { width: 56px; height: 56px; flex: none; border-radius: 7px; object-fit: cover;
         background: #2a2420; display: block; }
  .art.none, .none { display: grid; place-items: center; color: var(--dim); font-size: 20px; }
  .chip {
    font-size: 11.5px; line-height: 18px; padding: 0 7px; border-radius: 999px;
    border: 1px solid var(--line); color: var(--dim); white-space: nowrap; display: inline-block;
  }
  .chip.explicit { border-color: var(--hot); color: #e8a49a; }
  .chip.unknown { border-color: #4a3f35; color: #b3a089; }
  .chip.flag { border-color: var(--warn); color: #e8c07a; background: #2a2114; }
  .chip.req { border-color: #4f6a87; color: #a9c3de; }
  .chip.found { border-color: #5f8a55; color: #b7d8ab; }
  .chip.blocked { border-color: var(--hot); color: var(--ink); background: #3a1f1b; font-weight: 650; }
  .empty { color: var(--dim); text-align: center; padding: 48px 20px; line-height: 1.6; margin: 0; }
  .empty b { color: var(--ink); display: block; font-size: 17px; margin-bottom: 6px; font-weight: 620; }
  .empty button { margin-top: 14px; }
  .btn {
    border: 1px solid var(--line); background: var(--raise); border-radius: 10px;
    min-height: 44px; padding: 0 14px; font-weight: 600; font-size: 14px;
  }
  .btn.yes { background: #3f6e3c; border-color: #5f9a58; }
  /* A label styled as a button (the file picker) centres its text like one. */
  label.btn { display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
  /* A two-step button: the first tap arms it and says what the second will do. */
  .btn.armed { background: #3a2a14; border-color: var(--warn); color: #f0d39c; }
  ::selection { background: #5a4626; color: var(--ink); }
  input, textarea { caret-color: var(--acc); }
  /* Status lines are drawn only when they say something. */
  .plan-status:empty, .status:empty { display: none; }
  .btn:active:not(:disabled) { transform: translateY(1px); }

  /* ── Kø: the shelves ─────────────────────────────────────────── */
  .shelf { background: #1b1f1a; border: 1px solid #2f3a2c; border-radius: 12px;
           padding: 10px 12px; margin-top: 12px; }
  .shelf--held { background: #221f1a; border-color: #3b342a; }
  .shelf summary { list-style: none; display: flex; align-items: baseline; gap: 6px;
                   font-size: 14px; cursor: pointer; min-width: 0; }
  .shelf summary::-webkit-details-marker { display: none; }
  .shelf summary b { color: #a8c79c; font-weight: 620; flex: none; }
  .shelf--held summary b { color: #d0b483; }
  .shelf summary .dim { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; flex: 1; font-size: 13px; }
  .shelf summary .q { flex: none; width: 18px; height: 18px; border-radius: 999px; border: 1px solid var(--faint);
                      color: var(--dim); font-size: 11px; display: grid; place-items: center; }
  .shelf p { margin: 8px 0 2px; color: var(--dim); font-size: 13px; line-height: 1.45; }
  .shelf-row { display: flex; align-items: center; gap: 8px; margin-top: 8px; }
  .queueline { display: flex; gap: 5px; overflow-x: auto; flex: 1; min-width: 0;
               padding: 3px 2px; -webkit-overflow-scrolling: touch; scrollbar-width: none; }
  .queueline::-webkit-scrollbar { display: none; }
  .queueline img, .queueline .none {
    width: 38px; height: 38px; border-radius: 5px; flex: none; object-fit: cover;
    background: #2a2420; display: block; font-size: 14px;
  }
  .queueline .first { outline: 2px solid var(--yes); outline-offset: 1px; }
  .shelf-btns { display: flex; gap: 6px; flex: none; }
  .shelf-btns .btn { padding: 0 11px; font-size: 13px; }

  /* The next record out, as the thing it is: a sleeve he will find in the morning. */
  .next { display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: 14px; align-items: center;
          margin-top: 14px; padding: 12px; border-radius: var(--radius); background: #1b1f1a; border: 1px solid #2f3a2c; }
  .next .art { width: 96px; height: 96px; border-radius: 9px; font-size: 30px; }
  .next-when { color: #a8c79c; font-size: 13px; font-weight: 620; }
  .next-what { font-weight: 660; font-size: 16px; line-height: 1.25; margin-top: 3px; overflow-wrap: anywhere; }
  .next-what span { display: block; color: var(--dim); font-weight: 500; font-size: 14px; }
  .next-pos { color: var(--dim); font-size: 13px; margin-top: 5px; }
  .next-pos b { color: var(--ink); font-variant-numeric: tabular-nums; }
  .next-acts { grid-column: 1 / -1; display: flex; gap: 8px; flex-wrap: wrap; }
  .next-acts .btn { flex: 1 1 auto; }

  /* What plays on this kiosk's speaker now, with the three things a parent does about it. */
  .nowcard { display: grid; grid-template-columns: 56px minmax(0, 1fr) auto; gap: 12px; align-items: center;
             margin-top: 14px; padding: 10px 12px; border-radius: var(--radius); background: var(--card); border: 1px solid var(--line); }
  .nowcard .art { width: 56px; height: 56px; border-radius: 7px; font-size: 20px; }
  .nowcard.quiet { grid-template-columns: minmax(0, 1fr); padding: 9px 12px; color: var(--dim); font-size: 14px; }
  .now-state { color: var(--dim); font-size: 12.5px; font-weight: 620; letter-spacing: .02em; }
  .now-state.on { color: #a8c79c; }
  .now-what { font-weight: 640; font-size: 15px; line-height: 1.25; margin-top: 2px; overflow-wrap: anywhere; }
  .now-what span { display: block; color: var(--dim); font-weight: 500; font-size: 13.5px; }
  .nowcard > .btn { min-width: 96px; }
  .vol { grid-column: 1 / -1; display: flex; align-items: center; gap: 4px; }
  .vol > span { color: var(--dim); font-size: 13px; margin-right: 6px; }
  .vol button { flex: 1 1 0; min-height: 40px; border-radius: 6px; border: 1px solid var(--line); background: var(--raise);
                color: var(--dim); font: inherit; font-size: 13px; font-variant-numeric: tabular-nums; cursor: pointer; }
  .vol button.lit { background: #34402f; border-color: #5f9a58; color: var(--ink); }
  .vol button[aria-pressed="true"] { background: #3f6e3c; color: #fff; }
  .vol button:disabled { opacity: .55; cursor: default; }
  .queueline button { padding: 0; border: 0; background: none; border-radius: 5px; flex: none; }
  .queueline button[aria-pressed="true"] img, .queueline button[aria-pressed="true"] .none { outline: 2px solid var(--acc); outline-offset: 1px; }
  .pick { grid-column: 1 / -1; display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 10px;
          background: var(--raise); font-size: 14px; }
  .pick .meta { font-size: 14px; }
  .bulk { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 0 6px;
          color: var(--dim); font-size: 13.5px; }

  /* ── Kø: the filter ──────────────────────────────────────────── */
  .filters {
    position: sticky; top: var(--top); z-index: 10; background: var(--bg);
    margin: 0 -16px; padding: 10px 16px 8px; border-bottom: 1px solid var(--line);
  }
  .field {
    width: 100%; font: inherit; font-size: 16px; padding: 10px 12px; border-radius: 10px;
    border: 1px solid var(--line); background: #171310; color: var(--ink); min-width: 0;
    min-height: 44px;
  }
  .field::placeholder { color: var(--faint); }
  .filter-line { display: flex; gap: 8px; }
  .filter-line .field { flex: 1; }
  .sortbtn { flex: none; min-width: 92px; font-size: 13px; }
  .chiprow { display: flex; gap: 6px; margin-top: 8px; overflow-x: auto; scrollbar-width: none;
             -webkit-overflow-scrolling: touch; }
  .chiprow::-webkit-scrollbar { display: none; }
  .fchip {
    flex: none; border: 1px solid var(--line); background: transparent; color: var(--dim);
    border-radius: 999px; min-height: 40px; padding: 0 11px; font-size: 13px; font-weight: 560;
    white-space: nowrap;
  }
  .fchip .n { font-variant-numeric: tabular-nums; opacity: .75; margin-left: 4px; }
  .fchip[aria-pressed="true"] { background: var(--ink); color: var(--bg); border-color: var(--ink); }

  /* ── Kø: the rows ────────────────────────────────────────────── */
  .list { margin-top: 2px; }
  .row {
    display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center;
    column-gap: 6px; border-bottom: 1px solid var(--line);
    scroll-margin-top: calc(var(--top) + 118px);
    transition: opacity .18s ease, transform .18s ease;
  }
  /* A decided row fades and slides out, then leaves the layout in one step (.out). Opacity and
     transform only: animating height re-lays-out 140 rows every frame on a phone. */
  .row.gone { opacity: 0; transform: translateX(24px); pointer-events: none; }
  .row.out { display: none; }
  .crow { transition: opacity .18s ease, transform .18s ease; }
  .crow.gone { opacity: 0; transform: translateX(24px); pointer-events: none; }
  .crow.out { display: none; }
  .row-main {
    display: flex; align-items: center; gap: 12px; min-width: 0; text-align: left;
    background: transparent; border: 0; padding: 8px 0; min-height: 72px;
  }
  .meta { min-width: 0; flex: 1; display: block; }
  .meta > span { display: block; }
  .artist { font-weight: 640; line-height: 1.25; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px; }
  .sub { color: var(--dim); line-height: 1.3; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* One line of chips, always: a chip that does not fit is dropped whole, never cut in half. */
  .meta .chips { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; height: 20px; overflow: hidden; }
  .ic {
    width: 46px; height: 46px; border-radius: 12px; border: 1px solid var(--line);
    background: var(--card); font-size: 19px; font-weight: 700; line-height: 1; padding: 0;
    display: grid; place-items: center;
  }
  .ic.no { color: #d9a39b; }
  .ic.yes { color: #bfe3b4; border-color: #3f5f3b; background: #1e291c; }
  .ic:active:not(:disabled) { transform: scale(.95); }
  .more { grid-column: 1 / -1; padding: 2px 0 14px; }
  .more-top { display: flex; gap: 14px; align-items: flex-start; }
  .more-top .big { width: 132px; height: 132px; border-radius: 10px; object-fit: cover; flex: none; background: #2a2420; }
  .more-info { min-width: 0; flex: 1; font-size: 14px; }
  .more-info .full { font-weight: 600; line-height: 1.3; overflow-wrap: anywhere; }
  .more-info .chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px; }
  .more-info .when { color: var(--faint); font-size: 12.5px; margin-top: 8px; }
  .flags { margin-top: 12px; display: grid; gap: 7px; }
  .flagbox {
    border-left: 3px solid var(--warn); background: #241d13;
    padding: 7px 10px; border-radius: 0 8px 8px 0; font-size: 14px;
  }
  .flagbox b { color: #e8c07a; font-weight: 620; }
  .flagbox span { color: var(--dim); display: block; margin-top: 1px; font-size: 13px; }
  .advisory { color: var(--dim); font-size: 12px; margin: 6px 0 0; font-style: italic; }
  .tracks { margin: 12px 0 0; padding-left: 26px; color: var(--dim); font-size: 13.5px; columns: 1; }
  .tracks li { margin: 0; padding: 2px 0; break-inside: avoid; }
  .notracks { color: var(--faint); font-size: 13px; margin: 10px 0 0; }
  .more-acts { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 14px; }
  .rejected { margin-top: 26px; border-top: 1px solid var(--line); padding-top: 4px; }
  .rejected summary { color: var(--dim); font-size: 14px; cursor: pointer; min-height: 44px;
                      display: flex; align-items: center; }
  .mini { display: flex; align-items: center; gap: 11px; padding: 7px 0; border-bottom: 1px solid var(--line); }
  .mini:last-child { border-bottom: 0; }
  .light-list { max-height: 260px; overflow: auto; border: 1px solid var(--line); border-radius: 8px; padding: 4px 10px; }
  .note .light-list label { display: flex; gap: 10px; align-items: center; min-height: 44px; padding: 6px 0; font-size: 14px; font-weight: 400; border-bottom: 1px solid var(--line); }
  .note .light-list label:last-child { border-bottom: 0; }
  .note .light-list input { width: auto; padding: 0; margin: 0; accent-color: var(--yes); }
  .room-pic { display: block; width: min(100%, 360px); margin: 8px 0; border-radius: 12px; background: #131a30; }
  .note .room-lamp { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; min-height: 44px; margin: 0 0 8px; font-size: 14px; font-weight: 400; }
  .room-lamp span { flex: 0 0 140px; }
  .note .room-lamp select { flex: 1 1 200px; width: auto; min-width: 0; margin: 0; }
  .light-list .sub { color: var(--dim); font-size: 12px; margin-left: auto; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 55%; }
  .mood-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; padding: 2px 0; }
  .note .mood-row > input, .note .mood-row > select { width: auto; flex: none; }
  .note .mood-row input[type=text] { width: 10em; }
  .note .mood-row input[type=number] { width: 5.5em; }
  .note .mood-row input[type=color] { width: 44px; height: 40px; padding: 3px; }
  .mood-row .sub { color: var(--dim); font-size: 13px; margin-left: -4px; }
  .mini .art { width: 40px; height: 40px; border-radius: 6px; font-size: 15px; }
  .mini .meta { font-size: 14px; }
  .mini .sub { font-size: 13px; }
  .mini .btn { flex: none; }
  .keys { display: none; color: var(--faint); font-size: 12px; margin-top: 18px; text-align: center; }
  .keys kbd { font: 11.5px ui-monospace, monospace; border: 1px solid var(--line); border-radius: 4px;
              padding: 0 5px; color: var(--dim); }

  /* ── Søk ─────────────────────────────────────────────────────── */
  .searchbar {
    position: sticky; top: var(--top); z-index: 10; background: var(--bg);
    margin: 0 -16px; padding: 10px 16px; border-bottom: 1px solid var(--line);
  }
  .status { color: var(--dim); font-size: 13.5px; margin: 10px 0 0; min-height: 20px;
            display: flex; align-items: center; gap: 8px; }
  .status.bad { color: #f0c4bc; }
  .spin { width: 14px; height: 14px; border-radius: 999px; border: 2px solid var(--line);
          border-top-color: var(--acc); animation: spin .8s linear infinite; flex: none; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 12px;
          transition: opacity .15s; }
  .grid.busy { opacity: .45; }
  .hit { min-width: 0; display: flex; flex-direction: column; }
  .hit .cover { width: 100%; aspect-ratio: 1 / 1; height: auto; border-radius: 10px; object-fit: cover;
                background: #2a2420; display: block; font-size: 30px; }
  .hit .artist { margin-top: 7px; font-size: 14px; }
  .hit .sub { font-size: 13px; white-space: normal; display: -webkit-box; -webkit-line-clamp: 2;
              -webkit-box-orient: vertical; }
  .hit .chips { margin-top: 4px; display: flex; gap: 4px; flex-wrap: wrap; }
  .hit .btn { margin-top: auto; width: 100%; font-size: 13.5px; }
  .hit .spacer { flex: 1; min-height: 8px; }
  .hit.in .cover { opacity: .55; }
  .btn.state, .btn.state:disabled { background: transparent; color: var(--dim); opacity: 1; }
  .btn.state.crate { color: #b7d8ab; border-color: #2f3a2c; }

  /* ── Bunken ──────────────────────────────────────────────────── */
  .lede { color: var(--dim); font-size: 13px; line-height: 1.45; margin: 12px 0 0; }
  .crow .plays { color: var(--faint); font-size: 12.5px; margin-top: 1px; overflow: hidden;
                 text-overflow: ellipsis; white-space: nowrap; }
  .crow .plays.never { color: #c2ae95; }
  .crow { min-height: 60px; }
  @media (min-width: 900px) { .crow .art { width: 48px; height: 48px; } }
  /* Bunken as his screen: every slot in position order, a taken-out slot an empty tile. */
  .slots { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-top: 12px; }
  .slots > .empty { grid-column: 1 / -1; }
  .slot { position: relative; padding: 0; border: 0; background: none; border-radius: 8px; aspect-ratio: 1 / 1; min-width: 0; }
  .slot .art { width: 100%; height: 100%; border-radius: 8px; font-size: 22px; }
  .slot b { position: absolute; left: 4px; top: 4px; min-width: 22px; height: 20px; padding: 0 5px; border-radius: 6px;
            background: rgba(20,17,15,.82); color: var(--ink); font-size: 11.5px; line-height: 20px; font-weight: 650;
            font-variant-numeric: tabular-nums; text-align: center; }
  .slot.out .art { background: transparent; border: 1px dashed #4a4038; }
  .slot.never::after { content: ""; position: absolute; right: 5px; bottom: 5px; width: 8px; height: 8px;
                       border-radius: 999px; background: var(--acc); box-shadow: 0 0 0 2px rgba(20,17,15,.8); }
  .slot:focus-visible { outline: 2px solid var(--acc); outline-offset: 2px; }
  .slot-key { color: var(--dim); font-size: 12.5px; margin: 10px 0 0; display: flex; gap: 14px; flex-wrap: wrap; }
  .slot-key i { display: inline-block; width: 8px; height: 8px; border-radius: 999px; background: var(--acc); margin-right: 6px; }

  /* ── Meldinger (chatRoutes.ts) ─────────────────────────────── */
  .chat-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; background: var(--card); border: 1px solid var(--line);
              border-radius: 12px; padding: 10px 12px; margin-bottom: 6px; }
  .chat-row .grow { flex: 1 1 160px; min-width: 0; }
  .chat-av { display: inline-grid; place-items: center; width: 30px; height: 30px; border-radius: 999px; color: #fff; font-weight: 800; font-size: 14px; flex: none; }
  .chat-todo label { display: flex; gap: 12px; align-items: flex-start; flex: 1; cursor: pointer; }
  .chat-todo label > span { display: grid; gap: 2px; min-width: 0; }
  .chat-todo input { width: 22px; height: 22px; margin-top: 2px; accent-color: var(--yes); }
  .chat-todo.done b { text-decoration: line-through; color: var(--dim); }
  .chat-row.chat-th { display: block; }
  .chat-th summary { display: flex; align-items: center; gap: 10px; min-height: 44px; cursor: pointer; list-style: none; min-width: 0; }
  .chat-th summary::-webkit-details-marker { display: none; }
  .chat-th .last { color: var(--dim); font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: 1; min-width: 0; }
  .chat-msgs { list-style: none; margin: 10px 0 4px; padding: 0; display: grid; gap: 8px; max-height: 60vh; overflow-y: auto; }
  .chat-msgs li { display: grid; gap: 2px; max-width: 85%; }
  .chat-msgs li span { padding: 8px 12px; border-radius: 12px; background: var(--raise); font-size: 15px; white-space: pre-wrap; overflow-wrap: anywhere; }
  .chat-msgs li.her { justify-self: end; justify-items: end; }
  .chat-msgs li.her span { background: #33302a; }
  .chat-msgs small { color: var(--dim); font-size: 12px; }
  .chat-link { flex-basis: 100%; display: grid; grid-template-columns: 1fr auto; gap: 8px; align-items: center; }
  .chat-link code { background: var(--bg); border: 1px dashed #3b342a; border-radius: 8px; padding: 10px; font-size: 13.5px; overflow-wrap: anywhere; }
  .chat-pre input[type="text"] { flex: 1 1 100%; min-width: 0; min-height: 44px; font-size: 16px; }
  .chat-pre input[type="text"], .chat-pre select { font-family: inherit; color: var(--ink); background: var(--raise); border: 1px solid var(--line); border-radius: 10px; padding: 8px 10px; }
  .chat-pre select { flex: 1 1 130px; min-width: 0; min-height: 44px; font-size: 14.5px; }
  .chat-pre .check { display: flex; align-items: center; gap: 10px; min-height: 44px; flex: 1 1 100%; font-size: 14.5px; }
  .chat-row input[type="color"] { width: 44px; height: 44px; padding: 4px; border: 1px solid var(--line); border-radius: 10px; background: var(--raise); }
  .chat-switch label { display: flex; align-items: center; gap: 10px; font-weight: 620; font-size: 16px; }
  .chat-switch input { width: 22px; height: 22px; accent-color: var(--yes); }
  .chat-switch .note-row { align-items: center; }
  #week-todos .chat-row { border-color: #5a4626; }

  /* ── Uke ─────────────────────────────────────────────────────── */
  .who { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin: 18px 0 0; }
  .who-name { font-size: 24px; font-weight: 700; letter-spacing: -.01em; margin: 0; }
  .who .seg { margin: 0; flex: 0 1 260px; }
  .note-now { background: #231c12; border: 1px solid #5a4626; border-radius: 12px; padding: 12px 14px; }
  .note-now q { display: block; font-size: 19px; font-weight: 640; line-height: 1.35; quotes: "«" "»"; overflow-wrap: anywhere; }
  .note-now .by { color: var(--dim); font-size: 13.5px; margin-top: 4px; }
  .note-now .chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 9px; }
  .chip.ok { border-color: #5f8a55; color: #b7d8ab; }
  .chip.wait { border-color: #4a3f35; color: #c2ae95; }
  .hint { color: var(--dim); font-size: 13px; line-height: 1.45; margin: 0; }
  .plan-card { display: flex; align-items: center; justify-content: space-between; gap: 10px 14px; flex-wrap: wrap; }
  .plan-sum { min-width: 0; flex: 1 1 220px; font-size: 14px; line-height: 1.45; }
  .plan-sum b { display: block; font-weight: 640; }
  .plan-sum span { color: var(--dim); }
  .settings { margin-top: 28px; border-top: 1px solid var(--line); }
  .settings > summary { list-style: none; cursor: pointer; min-height: 52px; display: flex; align-items: center; gap: 8px;
                        font-weight: 620; font-size: 15px; }
  .settings > summary::-webkit-details-marker { display: none; }
  .settings > summary::after { content: ""; margin-left: auto; width: 8px; height: 8px; border-right: 2px solid var(--dim);
                               border-bottom: 2px solid var(--dim); transform: rotate(45deg); transition: transform .18s; }
  .settings[open] > summary::after { transform: rotate(225deg); }
  .settings > summary .dim { font-weight: 500; font-size: 13.5px; }
  h2.sec { font-size: 17px; text-transform: none; letter-spacing: -.005em; color: var(--ink); font-weight: 680; margin: 30px 0 10px; }
  .field-label { font-size: 12.5px; color: var(--dim); font-weight: 600; }
  .spk { display: grid; gap: 4px; flex: 1 1 210px; }
  .spk input { width: 100%; }
  .week-help { color: var(--dim); font-size: 13.5px; line-height: 1.5; margin: 12px 0 0; }
  .plan-up { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; margin: 14px 0 0; }
  .plan-up .btn { cursor: pointer; }
  .plan-status { color: var(--dim); font-size: 13.5px; line-height: 1.5; }
  .note .plan-status { margin: 0; }
  .note { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; margin: 18px 0 0; padding: 14px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); }
  .note label { font-weight: 600; font-size: 14px; }
  .note textarea, .note input, .note select { font: inherit; color: inherit; background: var(--raise); border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; width: 100%; box-sizing: border-box; }
  .note textarea { resize: vertical; min-height: 64px; }
  .note-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; min-width: 0; }
  .note-row input, .note-row select { flex: 1 1 160px; width: auto; }
  .note-row select { flex: 1 1 100%; min-width: 0; }
  .note-row input[type=number] { flex: 0 1 150px; }
  .note:focus, h2:focus, .kiosk:focus, .health-panel:focus, #filters:focus, #chat-todos:focus, #crate-view:focus { outline: none; }
  .note, [data-jump], #view-chat > div, #view-videos > h2, #crate-view, .health-panel, .kiosk { scroll-margin-top: calc(var(--top) + 12px); }
  .jump { display: flex; flex-wrap: wrap; gap: 6px; margin: 16px 0 0; }
  .fold { border-top: 1px solid var(--line); min-width: 0; }
  .fold > summary { list-style: none; cursor: pointer; min-height: 48px; display: flex; align-items: center; gap: 8px; font-weight: 600; font-size: 14.5px; }
  .fold > summary::-webkit-details-marker { display: none; }
  .fold > summary::after { content: ""; margin: -4px 4px 0 auto; width: 8px; height: 8px; border-right: 2px solid var(--dim);
                           border-bottom: 2px solid var(--dim); transform: rotate(45deg); flex: none; }
  .fold[open] > summary::after { transform: rotate(225deg); margin-top: 4px; }
  .fold > summary .dim { font-weight: 500; font-size: 13.5px; }
  .nk-one { display: grid; gap: 8px; margin: 14px 0; padding: 12px; border: 1px solid #8884; border-radius: 12px; } .nk-one label { display: grid; gap: 3px; } .nk-one input { width: 100%; box-sizing: border-box; } .nk-one .btn { justify-self: start; }
  .bt-row { display: flex; flex-wrap: wrap; gap: 10px 18px; align-items: center; margin: 10px 0; }
  .gm-row { display: flex; justify-content: space-between; gap: 16px; border-top: 1px solid var(--line); }
  .gm-row .check:last-child { flex: none; }
  .note .check { display: flex; align-items: center; gap: 10px; min-height: 44px; font-weight: 560; color: var(--ink); font-size: 14.5px; cursor: pointer; }
  .note .check input, .chat-pre .check input { flex: none; width: 20px; height: 20px; padding: 0; margin: 0; accent-color: var(--yes); }
  /* A card's own switch, first in it: its name is the card's name. */
  .note > .check:first-child { font-weight: 640; font-size: 15.5px; margin: -8px 0 -6px; }
  .note-count { color: var(--dim); font-size: 12.5px; font-variant-numeric: tabular-nums; }
  .note .seg { margin-top: 0; background: var(--raise); }
  .kset-fact { color: var(--dim); font-size: 13.5px; line-height: 1.5; margin: 0; }
  .kset-fact b { color: var(--ink); font-variant-numeric: tabular-nums; }
  .knobs { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 6px 10px; margin: 6px 0 10px; }
  .knobs label { font-size: 12.5px; color: var(--dim); font-weight: 400; }
  .knobs select { min-height: 44px; }
  /* A grid child is as wide as its widest line unless told otherwise; the log scrolls instead. */
  #kset-studio { min-width: 0; }
  /* Bokstavbandet's letter sounds: 29 letter keys, a dot on those with a recording. */
  .letter-keys { display: grid; grid-template-columns: repeat(auto-fill, minmax(44px, 1fr)); gap: 6px; margin: 8px 0 10px; }
  .letter-keys button { position: relative; min-height: 44px; border: 1px solid var(--line); background: var(--raise); color: var(--ink);
    border-radius: 10px; font-weight: 700; font-size: 18px; padding: 0; }
  .letter-keys button.has { border-color: #5f9a58; }
  .letter-keys button.has::after { content: ""; position: absolute; top: 5px; right: 5px; width: 7px; height: 7px; border-radius: 50%; background: var(--yes); }
  .letter-keys button[aria-pressed=true] { background: #3a3128; border-color: var(--acc); box-shadow: 0 0 0 1px var(--acc); }
  .own-list { list-style: none; margin: 0 0 12px; padding: 0; }
  .own-list li { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 6px 0; border-top: 1px solid var(--line); }
  .own-list li > span { flex: 1 1 150px; min-width: 0; font-variant-numeric: tabular-nums; }
  .own-list li > span small { color: var(--dim); }
  .letter-rec { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .letter-rec .btn.rec { border-color: var(--hot); }
  .letter-rec .btn.recording { background: #4a2420; border-color: var(--hot); color: #f6d5cf; }
  .mon-log { font: 12px/1.55 ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--ink); background: var(--raise);
    border: 1px solid var(--line); border-radius: 8px; padding: 8px 10px; margin: 6px 0 0; max-height: 320px;
    overflow: auto; white-space: pre; font-variant-numeric: tabular-nums; box-sizing: border-box; max-width: 100%; }
  .week-row { flex-wrap: wrap; }
  /* Øvd: per game and trinn, the lines wrap (what she missed is words). */
  .pr-line { color: var(--dim); font-size: 13.5px; line-height: 1.45; margin-top: 3px; overflow-wrap: anywhere; }
  .pr-line b { color: var(--ink); font-weight: 600; }
  .pr-line.say { color: var(--ink); }
  .pr-stars { color: #e8a817; letter-spacing: .1em; margin-left: 8px; font-size: 14px; }
  .ukas-tables { display: flex; flex-wrap: wrap; gap: 6px; }
  /* The shelf: a meaning may be a whole sentence, and an article is read in a box of its own, with its buttons in sight. */
  #hylle-box .fchip { min-height: 44px; max-width: 100%; white-space: normal; text-align: left; overflow-wrap: anywhere; line-height: 1.35; padding: 8px 14px; }
  #hylle-box summary { min-height: 44px; display: flex; align-items: center; cursor: pointer; }
  #hylle-box summary::before { content: "▸"; margin-right: 8px; } #hylle-box details[open] > summary::before { content: "▾"; }
  .hylle-text { max-height: min(46vh, 420px); overflow-y: auto; padding-right: 8px; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
  .hylle-text p { margin: 8px 0; }
  .ukas-tables .fchip { min-width: 44px; min-height: 44px; font-size: 15px; font-variant-numeric: tabular-nums; }
  .week-row .meta { flex: 1 1 140px; }
  .week-btns { display: flex; gap: 6px; flex: none; }
  .week-btns .btn { min-height: 44px; padding: 0 12px; font-size: 13px; }
  .week-btns .btn.danger { border-color: var(--hot); color: #f0c4bc; }
  .week-row.is-blocked .art { opacity: .45; }
  /* Videoer: 16:9 pictures, and a failure in the warning colour. */
  .mini .art.vid { width: 72px; height: 41px; }
  .vid-err { color: #e8c07a; opacity: 1; }
  .note-row.vid-hours input[type=time] { flex: 0 1 130px; min-width: 0; }
  .vid-card { display: grid; gap: 8px; padding: 12px 0; border-bottom: 1px solid var(--line); min-width: 0; }
  .vid-head { display: flex; align-items: flex-start; gap: 11px; min-width: 0; }
  .vid-head .meta { flex: 1 1 140px; min-width: 0; font-size: 14px; }
  .vid-head .artist, .vid-head .sub { white-space: normal; overflow-wrap: anywhere; }
  .vid-prev { flex: none; width: 128px; height: 72px; border-radius: 8px; background: #000; object-fit: cover; cursor: pointer; }
  .vid-strip { display: flex; gap: 6px; overflow-x: auto; padding: 2px 0 6px; -webkit-overflow-scrolling: touch;
               scroll-snap-type: x proximity; min-width: 0; max-width: 100%; }
  .vid-pick { flex: none; position: relative; padding: 0; border: 2px solid transparent; border-radius: 8px;
              background: none; scroll-snap-align: start; cursor: pointer; line-height: 0; }
  .vid-pick img { display: block; width: 96px; height: 54px; object-fit: cover; border-radius: 6px; background: var(--raise); }
  .vid-pick[aria-pressed="true"] { border-color: var(--yes); }
  .vid-pick .tag { position: absolute; left: 4px; bottom: 4px; font-size: 10.5px; line-height: 1.3; background: rgba(0,0,0,.7);
                   color: #fff; padding: 1px 4px; border-radius: 4px; }
  .vid-sel { font: inherit; color: inherit; background: var(--raise); border: 1px solid var(--line); border-radius: 10px;
             padding: 10px 12px; width: 100%; min-width: 0; box-sizing: border-box; }
  .vid-acts { display: flex; flex-wrap: wrap; gap: 6px; }
  .vid-acts .btn { min-height: 44px; padding: 0 14px; font-size: 13.5px; }
  .vid-acts .btn.danger { border-color: var(--hot); color: #f0c4bc; }
  .vid-rec { display: flex; align-items: center; gap: 6px; margin-top: 3px; font-size: 12.5px; color: var(--dim); min-width: 0; }
  .vid-rec span { overflow-wrap: anywhere; }
  .mini .vid-rec .art { width: 22px; height: 22px; border-radius: 4px; font-size: 11px; flex: none; }
  .vid-new { color: #9fd09a; font-weight: 700; }
  .vid-edit { flex-basis: 100%; display: grid; gap: 8px; min-width: 0; padding: 4px 0 2px; }
  .pl-row { display: grid; gap: 8px; padding: 10px 0; border-bottom: 1px solid var(--line); }
  .pl-row .pl-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .pl-row .pl-head .meta { flex: 1 1 160px; min-width: 0; }
  .pl-row { min-width: 0; }
  .pl-row .artist, .pl-row .sub { white-space: normal; overflow-wrap: anywhere; }
  .pl-row .pl-fields { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px; }
  .pl-row .pl-fields input { min-height: 40px; width: 100%; min-width: 0; box-sizing: border-box; }
  #pl-box .note-row input { min-width: 0; }
  #pl-results .meta { min-width: 0; }
  #pl-results .artist, #pl-results .sub { white-space: normal; overflow-wrap: anywhere; }
  .pl-warn { color: #f0c4bc; font-weight: 600; }
  .pl-preview { font-size: 13px; color: var(--dim); line-height: 1.5; flex-basis: 100%; }

  /* ── Statistikk ──────────────────────────────────────────────── */
  .seg { display: flex; gap: 4px; background: var(--card); border: 1px solid var(--line);
         border-radius: 12px; padding: 3px; margin-top: 14px; }
  .seg button { flex: 1; border: 0; background: transparent; color: var(--dim); min-height: 44px;
                border-radius: 9px; font-weight: 600; font-size: 14px; }
  .seg button[aria-pressed="true"] { background: var(--raise); color: var(--ink); }
  .tiles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 14px; }
  .tile { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; min-width: 0; }
  .tile .v { font-size: 26px; font-weight: 680; line-height: 1.1; font-variant-numeric: tabular-nums; }
  .tile .v small { font-size: 14px; font-weight: 500; color: var(--dim); }
  .tile .l { color: var(--dim); font-size: 12.5px; margin-top: 2px; line-height: 1.3; }
  .tile.hero { border-color: #5a4626; background: #231c12; }
  .tile.hero .v { color: var(--acc); }
  .split { display: flex; height: 10px; border-radius: 99px; overflow: hidden; background: var(--line); margin: 4px 0 8px; }
  .split i { display: block; height: 100%; }
  .split .chosen { background: var(--acc); }
  .split .auto { background: var(--bar); }
  .legend { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 13px; color: var(--dim); }
  .legend b { font-weight: 600; color: var(--ink); }
  .swatch { display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin-right: 6px; vertical-align: 0; }
  .since { color: var(--faint); font-size: 12px; margin: 8px 0 0; }
  .meter { height: 4px; background: var(--line); border-radius: 99px; margin-top: 7px; overflow: hidden; }
  .meter i { display: block; height: 100%; background: var(--yes); border-radius: 99px; }
  .chart { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 12px 12px 8px; }
  .cols { display: flex; align-items: flex-end; gap: 2px; height: 84px; }
  .cols i { flex: 1; min-width: 0; background: var(--bar); border-radius: 2px 2px 0 0; min-height: 2px; display: block; }
  .cols i.zero { background: var(--line); }
  .cols i.now { background: var(--acc); }
  .axis { display: flex; justify-content: space-between; color: var(--faint); font-size: 11.5px;
          margin-top: 5px; font-variant-numeric: tabular-nums; }
  .chart-cap { display: flex; justify-content: space-between; color: var(--dim); font-size: 12.5px; margin-bottom: 8px; }
  .ranks { display: grid; gap: 0; }
  .rank { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 11px; align-items: center;
          padding: 6px 0; }
  .rank .art { width: 42px; height: 42px; border-radius: 6px; font-size: 15px; }
  .rank .t { min-width: 0; font-size: 14px; }
  .rank .t .artist { font-size: 14px; }
  .rank .t .sub { font-size: 12.5px; }
  .rank .track { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rank .c { color: var(--dim); font-size: 13px; font-variant-numeric: tabular-nums; text-align: right; min-width: 2ch; }
  .track-bar { height: 3px; background: var(--line); border-radius: 99px; margin-top: 5px; overflow: hidden; }
  .track-bar i { display: block; height: 100%; background: var(--bar); border-radius: 99px; }
  .rank.noart { grid-template-columns: minmax(0, 1fr) auto; }
  .discs .rank .when { color: var(--faint); font-size: 12px; }
  .two { display: grid; grid-template-columns: minmax(0, 1fr); column-gap: 28px; }
  .more-btn { margin-top: 8px; width: 100%; }

  /* ── toast ───────────────────────────────────────────────────── */
  .toast {
    position: fixed; z-index: 40; left: 12px; right: 12px; max-width: 560px; margin: 0 auto;
    bottom: calc(14px + env(safe-area-inset-bottom));
    background: #2c2621; border: 1px solid #3d352e; color: var(--ink);
    border-radius: 12px; padding: 6px 6px 6px 14px; min-height: 52px;
    display: flex; align-items: center; gap: 10px; font-size: 14px;
    box-shadow: 0 10px 30px rgba(0,0,0,.45);
  }
  .toast.bad { background: #3a2220; border-color: var(--hot); color: #f0c4bc; }
  .toast-msg { flex: 1; min-width: 0; padding: 8px 0; line-height: 1.35; }
  .toast-act { flex: none; border: 0; background: transparent; color: var(--acc); font-weight: 700;
               min-height: 44px; padding: 0 14px; border-radius: 9px; }
  .toast-act:active { background: rgba(255,255,255,.06); }

  /* ── the gate ────────────────────────────────────────────────── */
  .gate { min-height: 82vh; display: grid; place-content: center; justify-items: center; gap: 18px; }
  .gate p { color: var(--dim); font-size: 14px; margin: 0; }
  .dots { display: flex; gap: 11px; }
  .dot { width: 14px; height: 14px; border-radius: 999px; border: 2px solid var(--line); }
  .dot[data-on="1"] { background: var(--ink); border-color: transparent; }
  .dots.bad .dot { border-color: var(--hot); animation: shake .3s; }
  @keyframes shake { 25% { transform: translateX(-5px); } 75% { transform: translateX(5px); } }
  .pad { display: grid; grid-template-columns: repeat(3, 76px); gap: 12px; }
  .pad .del { background: transparent; color: var(--dim); font-size: 22px; }
  .pad .ok { background: #3f6e3c; border-color: #5f9a58; font-size: 17px; font-weight: 650; }
  .gate .gate-hint { font-size: 13px; max-width: 30ch; text-align: center; line-height: 1.45; }
  .pad button {
    width: 76px; height: 76px; border-radius: 999px; padding: 0; border: 1px solid var(--line);
    background: var(--no); font-weight: 700; font-size: 26px; line-height: 1;
  }
  .pad button:active { transform: translateY(1px); }

  /* ── wider screens ───────────────────────────────────────────── */
  @media (min-width: 560px) {
    .tiles { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .more-top .big { width: 168px; height: 168px; }
    .tracks { columns: 2; column-gap: 28px; }
  }
  @media (min-width: 560px) {
    .slots { grid-template-columns: repeat(6, minmax(0, 1fr)); }
    .next { grid-template-columns: 120px minmax(0, 1fr); }
    .next .art { width: 120px; height: 120px; }
  }
  @media (min-width: 900px) {
    .scope button { flex: 0 0 auto; }
    .slots { grid-template-columns: repeat(8, minmax(0, 1fr)); }
    body { max-width: 1000px; padding-left: 28px; padding-right: 28px; }
    .bar, .filters, .searchbar { margin: 0 -28px; padding-left: 28px; padding-right: 28px; }
    .brand { display: block; flex: none; }
    .tabs { flex: 0 1 460px; margin-left: auto; }
    .row { column-gap: 8px; padding-left: 8px; margin-left: -8px; }
    .row.cur { box-shadow: inset 3px 0 0 var(--acc); background: #1a1613; }
    .row-main { min-height: 80px; gap: 16px; padding: 9px 4px; }
    .art { width: 62px; height: 62px; }
    .artist { font-size: 15.5px; }
    .grid { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 20px 16px; }
    .tiles { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .two { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
    .cols { height: 110px; }
    .keys { display: block; }
  }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { transition: none !important; animation: none !important; }
  }
</style>
</head>
<body>
<section class="gate" id="gate">
  <h1>Platebunken</h1>
  <p id="gate-label" aria-live="polite">Foreldre-PIN</p>
  <div class="dots" id="dots"></div>
  <div class="pad" id="pad"></div>
  <p class="gate-hint">Samme PIN som for meldinger. Telefonen husker deg i 90 dager.</p>
</section>
<div id="app" hidden>
<header class="bar">
  <div class="scope" id="scope" role="group" aria-label="Hvilken kiosk du styrer" hidden></div>
  <div class="bar-in">
    <h1 class="brand">Platebunken</h1>
    <nav class="tabs" role="tablist" aria-label="Visning">
      <button class="tab" role="tab" id="tab-queue" data-tab="queue">Kø<span class="n" id="tab-count"></span></button>
      <button class="tab" role="tab" id="tab-search" data-tab="search">Søk</button>
      <button class="tab" role="tab" id="tab-crate" data-tab="crate">Bunken<span class="n" id="tab-crate-count"></span></button>
      <button class="tab" role="tab" id="tab-stats" data-tab="stats">Tall</button>
      <button class="tab" role="tab" id="tab-today" data-tab="today" hidden>I dag</button>
      <button class="tab" role="tab" id="tab-chat" data-tab="chat" hidden>Meldinger</button>
      <button class="tab" role="tab" id="tab-week" data-tab="week" hidden>Uka</button>
      <button class="tab" role="tab" id="tab-videos" data-tab="videos" hidden>Videoer</button>
      <button class="tab" role="tab" id="tab-setup" data-tab="setup" hidden>Oppsett</button>
    </nav>
  </div>
</header>
<section class="sum" id="sum" aria-label="Trenger noe deg?">
  <div class="sum-head">
    <button class="sum-what" id="sum-what" type="button" aria-expanded="false" aria-controls="sum-lines" disabled><i></i><span id="sum-text" role="status">Ser etter …</span></button>
    <button class="health" id="health" type="button" aria-expanded="false" aria-controls="health-panel" aria-label="Kioskene: henter status"><i></i><span id="health-word">Kioskene</span></button>
  </div>
  <div class="sum-lines" id="sum-lines" role="list" hidden></div>
  <div class="sum-bed" id="sum-bed" role="group" aria-label="Leggetid i kveld" hidden></div>
</section>
<div class="health-panel" id="health-panel" role="region" aria-label="Kioskene" hidden></div>

<section id="view-queue" role="tabpanel" aria-labelledby="tab-queue">
  <div class="nowcard quiet" id="nowcard" role="region" aria-label="Spiller nå" hidden></div>
  <div class="next" id="next" hidden>
    <div id="next-art"></div>
    <div>
      <div class="next-when" id="next-when"></div>
      <div class="next-what" id="next-what"></div>
      <div class="next-pos" id="next-pos"></div>
    </div>
    <div class="queueline" id="queueline" style="grid-column: 1 / -1"></div>
    <div class="pick" id="pick" hidden></div>
    <div class="next-acts">
      <button class="btn yes" id="release-one">Slipp neste nå</button>
      <button class="btn" id="release-all"></button>
    </div>
  </div>
  <details class="shelf shelf--held" id="held" hidden>
    <summary><b id="held-title"></b><span class="dim">kommer av seg selv</span><span class="q" aria-hidden="true">?</span></summary>
    <p id="held-help"></p>
    <div class="queueline" id="heldline"></div>
  </details>

  <div class="filters" id="filters">
    <div class="filter-line">
      <input class="field" id="filter" type="search" placeholder="Filtrer køen" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" aria-label="Filtrer køen på artist eller plate">
      <button class="btn sortbtn" id="sort" type="button"></button>
    </div>
    <div class="chiprow" id="chiprow" role="group" aria-label="Vis">
      <button class="fchip" data-kind="all">Alle<span class="n"></span></button>
      <button class="fchip" data-kind="flagged">Flagget<span class="n"></span></button>
      <button class="fchip" data-kind="request">Forespurt<span class="n"></span></button>
      <button class="fchip" data-kind="suggest">Forslag<span class="n"></span></button>
    </div>
  </div>
  <div class="bulk" id="bulk" hidden><span id="bulk-text"></span><button class="btn yes" id="bulk-go" type="button"></button></div>
  <div class="list" id="list" role="list"></div>
  <div id="list-empty" hidden></div>
  <details class="rejected" id="rejected-wrap" hidden>
    <summary id="rejected-sum"></summary>
    <div id="rejected"></div>
  </details>
  <p class="keys"><kbd>/</kbd> filtrer · <kbd>j</kbd> <kbd>k</kbd> flytt · <kbd>o</kbd> åpne · <kbd>y</kbd> ja · <kbd>n</kbd> nei</p>
</section>

<section id="view-search" role="tabpanel" aria-labelledby="tab-search" hidden>
  <form class="searchbar" id="search-form" role="search">
    <input class="field" id="search-q" type="search" placeholder="Artist eller plate…" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" aria-label="Søk etter en plate">
  </form>
  <div id="local-wrap" hidden>
    <h2 id="local-h"></h2>
    <div id="local"></div>
  </div>
  <div id="cat-wrap">
    <h2 id="cat-h" hidden>Fra Qobuz</h2>
    <p class="status" id="search-status"></p>
    <div class="grid" id="grid"></div>
  </div>
</section>

<section id="view-crate" role="tabpanel" aria-labelledby="tab-crate" hidden>
  <div class="seg" id="crate-view" role="group" aria-label="Visning">
    <button type="button" data-view="grid" id="crate-view-grid">Som skjermen hans</button>
    <button type="button" data-view="list">Liste</button>
  </div>
  <div id="crate-grid-wrap" hidden>
    <div class="slots" id="crate-grid"></div>
    <p class="slot-key"><span><i></i>aldri spilt</span><span>Stiplet: tatt ut, plassen holdes av</span><span>Trykk på en plate for å ta den ut eller sette den tilbake.</span></p>
  </div>
  <div id="crate-list-wrap">
  <p class="lede" id="crate-lede"></p>
  <div class="filters">
    <input class="field" id="crate-filter" type="search" placeholder="Filtrer bunken" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" aria-label="Filtrer bunken på artist eller plate">
    <div class="chiprow" role="group" aria-label="Sorter">
      <button class="fchip" data-csort="az">A–Å<span class="n"></span></button>
      <button class="fchip" data-csort="most">Mest spilt<span class="n"></span></button>
      <button class="fchip" data-csort="never">Aldri spilt<span class="n"></span></button>
    </div>
  </div>
  <div id="crate-list"></div>
  <div id="crate-empty" hidden></div>
  <details class="rejected" id="crate-out-wrap" hidden>
    <summary id="crate-out-sum"></summary>
    <div id="crate-out"></div>
  </details>
  </div>
</section>

<section id="view-stats" role="tabpanel" aria-labelledby="tab-stats" hidden>
  <div class="seg" id="win" role="group" aria-label="Periode">
    <button data-days="7">7 dager</button>
    <button data-days="30">30 dager</button>
    <button data-days="0">Alltid</button>
  </div>
  <div id="stats-body"><p class="empty">Laster…</p></div>
</section>

<section id="view-today" role="tabpanel" aria-labelledby="tab-today" hidden>
  <form class="note" id="note-form" autocomplete="off">
    <div class="note-now" id="note-now" hidden></div>
    <label for="note-text" id="note-label">Skriv til henne</label>
    <textarea id="note-text" rows="3" placeholder="Husk gymtøy! Middag kl. 17."></textarea>
    <div class="note-row">
      <button class="btn yes" type="submit" id="note-send">Send fra Pappa</button>
    </div>
    <p class="hint">Kommer i tråden hennes med Pappa og som en boble på veggen, og vekker skjermen hennes mellom 07 og 19. Du ser her når hun har sett den. Hele tråden står under Meldinger.</p>
    <p class="plan-status" id="note-status" role="status"></p>
  </form>
  <div class="note plan-card">
    <div class="plan-sum" id="plan-sum"><b>Ukeplan</b><span>Henter …</span></div>
    <label class="btn" for="plan-file">Last opp ny (PDF)</label>
    <input id="plan-file" type="file" accept="application/pdf,.pdf" hidden>
    <p class="hint" id="plan-sent" style="flex-basis: 100%; margin: 0" hidden></p>
    <p class="plan-status" id="plan-status" role="status" style="flex-basis: 100%; margin: 0"></p>
  </div>

</section>

<section id="view-chat" role="tabpanel" aria-labelledby="tab-chat" hidden>
  <div class="note chat-switch" id="chat-switch"></div>
  <h2>Huskelapper fra henne</h2>
  <div id="chat-todos"></div>
  <h2>Samtaler</h2>
  <div id="chat-threads"></div>
  <p class="hint">Alle samtalene hennes står her. Hun vet det: skjermen hennes sier «Pappa kan se meldingene». Hun ser aldri om noen har lest det hun skrev.</p>
  <h2>Kontakter</h2>
  <div id="chat-contacts"></div>
  <form class="note chat-add" id="chat-add" autocomplete="off">
    <label for="chat-add-name">Legg til en voksen hun kan skrive til</label>
    <div class="note-row"><input id="chat-add-name" maxlength="30" placeholder="Mamma, Bestemor …"><button class="btn yes" type="submit">Legg til</button></div>
    <p class="hint">Du får en lenke som virker én gang i 10 minutter. Send den til den voksne selv. Først når lenken er brukt i Telegram, kommer kontakten på listen hennes.</p>
  </form>
  <p class="hint" id="chat-events" style="margin: 12px 0 8px"></p>
  <p class="hint">Telegram krypterer ikke vanlige chatter ende til ende, og Telegram har teksten. Serveren har den til du sletter den.</p>
  <details class="fold" id="chat-presets-fold" style="margin-top: 26px">
  <summary>Ferdige meldinger hennes</summary>
  <div id="chat-presets"></div>
  <div class="note-row"><button class="btn" type="button" id="chat-preset-add">+ Ny ferdig melding</button><button class="btn yes" type="button" id="chat-preset-save" hidden>Lagre</button></div>
  <p class="hint">«Blir en huskelapp til deg»: meldingen kommer fram, og står også øverst her, i Uka og på forsiden til du krysser av. Rekkefølgen er der hun finner dem. Det hun skriver selv, blir hurtigvalg hos henne; de hun gir stjerne, blir værende.</p>
  </details>
  <details class="fold">
  <summary>Slett gamle meldinger</summary>
  <div class="note chat-purge"><div class="note-row"><span>Slett meldinger eldre enn</span>
    <select id="chat-purge-age" aria-label="Hvor gamle"><option value="1">1 måned</option><option value="6">6 måneder</option><option value="12" selected>1 år</option><option value="24">2 år</option></select>
    <button class="btn" type="button" id="chat-purge-go">Slett …</button></div>
    <p class="hint" id="chat-purge-hint"></p></div>
  </details>
</section>

<section id="view-week" role="tabpanel" aria-labelledby="tab-week" hidden>
  <div id="week-todos"></div>
  <div id="ukas-box"></div>
  <div id="hylle-box"></div>
  <p class="week-help">Det hun har øvd på, satt på veggen og spilt de siste 7 dagene. En blokkering gjelder for begge barna, og kan oppheves.</p>
  <div id="week-body"><p class="empty">Laster…</p></div>

</section>

<section id="view-videos" role="tabpanel" aria-labelledby="tab-videos" hidden>
  <div class="note" id="vid-set">
    <label class="check"><input type="checkbox" id="vid-on"> Videoer på kiosk-1</label>
    <p class="hint">Av: han ser ingenting av videoene, ingen hylle og ingen TV-merker på platene. Du kan hente og godkjenne mens det er av, så alt er klart.</p>
    <div class="field-label" style="margin-top: 6px">Åpent</div>
    <label class="check"><input type="checkbox" id="vid-always"> Hele dagen</label>
    <div class="note-row vid-hours" id="vid-hours-row" hidden>
      <input type="time" id="vid-from" aria-label="Fra" step="60">
      <span class="hint">til</span>
      <input type="time" id="vid-to" aria-label="Til" step="60">
      <button class="btn" type="button" id="vid-hours-save">Lagre</button>
    </div>
    <p class="plan-status" id="vid-open" role="status"></p>
  </div>
  <form class="note" id="vid-form" autocomplete="off">
    <label for="vid-links">Hent videoer fra YouTube</label>
    <textarea id="vid-links" rows="3" placeholder="Lim inn lenker, én per linje: en video eller en hel spilleliste" autocapitalize="off" spellcheck="false"></textarea>
    <div class="note-row"><button class="btn yes" type="submit" id="vid-go">Hent</button></div>
    <p class="hint">Serveren henter i 720p, lager bilder fra videoen og et kort klipp, og legger den i Jellyfin-mappa. Så venter den på at du godkjenner den før den kommer på lista hans. Over 15 minutter og direktesendinger hentes ikke, og en video som er hentet før, hentes ikke igjen.</p>
    <p class="plan-status" id="vid-status" role="status"></p>
  </form>
  <h2 id="vid-fol-h">Spillelister som følges</h2>
  <div id="vid-fol"></div>
  <form class="note" id="vid-fol-form" autocomplete="off">
    <label for="vid-fol-url" id="vid-fol-label">Følg en YouTube-spilleliste</label>
    <input type="url" id="vid-fol-url" placeholder="https://www.youtube.com/playlist?list=…" autocapitalize="off" spellcheck="false">
    <div class="note-row"><button class="btn yes" type="submit" id="vid-fol-go">Følg</button><button class="btn" type="button" id="vid-fol-check">Sjekk nå</button></div>
    <p class="hint">Sett spillelisten til «Ikke oppført» (Unlisted) på YouTube: en privat liste kan ikke leses uten innlogging. Serveren ser etter nye videoer hver time og henter dem; de venter på godkjenning her. En video du avviser eller sletter, hentes ikke igjen selv om den ligger i spillelisten.</p>
    <p class="plan-status" id="vid-fol-status" role="status"></p>
  </form>
  <h2 id="vid-sug-h">Forslag fra platene hans</h2>
  <p class="hint" id="vid-sug-hint">Musikkvideoer til sangene han spiller mest, funnet på YouTube. «Hent» henter en som om du limte inn lenka, og den venter på godkjenning etterpå. «Ikke denne» foreslås aldri igjen.</p>
  <div class="note-row"><button class="btn" type="button" id="vid-sug-go">Finn forslag</button><span class="plan-status" id="vid-sug-status" role="status"></span></div>
  <div id="vid-sug"></div>
  <h2 id="vid-wait-h" hidden>Til godkjenning</h2>
  <p class="hint" id="vid-wait-hint" hidden>Ingenting kommer til ham før du godkjenner det. Trykk på et bilde for å velge bildet han ser. «Avvis» sletter fila.</p>
  <div id="vid-wait"></div>
  <h2 id="vid-queue-h" hidden>På vei</h2>
  <div id="vid-jf" hidden>
    <p class="hint">Jellyfin legger ikke merke til nye filer i mappa av seg selv, bare når den skanner (hver 12. time). Start «Skann bibliotek» på «Platebunken Kiosk-1» i Jellyfin for å få dem nå. Serveren ser etter dem hver 2. minutt, og de havner under «Til godkjenning».</p>
    <div class="note-row"><button class="btn" type="button" id="vid-jf-check">Sjekk Jellyfin nå</button><span class="plan-status" id="vid-jf-status" role="status"></span></div>
  </div>
  <div id="vid-queue"></div>
  <h2 id="vid-list-h">På lista</h2>
  <div class="note-row"><button class="btn" type="button" id="vid-sync">Synk nå</button><span class="plan-status" id="vid-sync-status" role="status"></span></div>
  <div id="vid-list"></div>
  <p class="hint">Lista er spillelisten i Jellyfin, i samme rekkefølge. «Fjern fra lista» skjuler videoen for ham; fila blir liggende. «Slett fila» sletter den fra mappa.</p>
  <p class="hint" id="vid-meta"></p>
</section>

<section id="view-setup" role="tabpanel" aria-labelledby="tab-setup" hidden>
    <nav class="jump" id="setup-jump" aria-label="Gå til"></nav>
    <div class="note" id="kset" data-jump="Høyttaler og volum" hidden>
      <label for="kset-player">Høyttaler</label>
      <select id="kset-player"></select>
      <label for="kset-limit">Høyeste volum</label>
      <select id="kset-limit"></select>
      <p class="hint" id="kset-limit-hint"></p>
      <p class="kset-fact" id="kset-volume"></p>
      <label for="kset-theme">Tema</label>
      <select id="kset-theme"></select>
      <p class="hint" id="kset-theme-hint"></p>
      <p class="plan-status" id="kset-status" role="status"></p>
      <button class="btn" type="button" id="kset-reload" hidden>Last siden på nytt nå</button>
    </div>
    <div class="note" id="bt-box" data-jump="Leggetid" hidden>
      <label class="check"><input type="checkbox" id="bt-on"> <span id="bt-label">Leggetid på denne kiosken</span></label>
      <p class="hint">Alt unntatt musikken sover om kvelden: spillene, videoene, studioet, Synge, Synthen, Verden rundt og Meldinger. Platene, Platebutikken, alarmen og lyset virker som før. Barnet får beskjed fem minutter før. En film og en runde i «Spill og øv» får bli ferdig, og et tv-spill husker plassen sin.</p>
      <div class="bt-row"><label>Fra <input type="time" id="bt-from"></label> <label>til <input type="time" id="bt-until"></label> <label>Gjelder fra <input type="date" id="bt-starts"></label></div>
      <p class="hint">Ferie? Sett «Gjelder fra» til første skoledag. Til da er det ingen grenser, og så kommer leggetiden av seg selv.</p>
      <p class="plan-status" id="bt-status" role="status"></p>
    </div>
    <div class="note" id="alarm-box" data-jump="Vekkerklokke" hidden>
      <label class="check"><input type="checkbox" id="alarm-on"> Vekkerklokke på veggen hennes</label>
      <div class="note-row" style="align-items: end">
        <div class="spk">
          <label class="field-label" for="alarm-time">Klokkeslett</label>
          <input id="alarm-time" type="time" step="60">
        </div>
        <div class="spk">
          <label class="field-label" for="alarm-len">Ringer i (minutter)</label>
          <input id="alarm-len" type="number" min="1" max="30" step="1" inputmode="numeric">
        </div>
      </div>
      <div class="field-label" id="alarm-days-h">Dager</div>
      <div class="seg" id="alarm-days" role="group" aria-labelledby="alarm-days-h">
        <button type="button" data-v="hverdager">Hverdager</button>
        <button type="button" data-v="alle">Alle dager</button>
        <button type="button" data-v="helg">Helg</button>
      </div>
      <p class="hint">Hun velger selv på veggen om lyd, lys eller begge vekker henne, og hvilken kanal eller plate. Har hun ikke valgt noen, spilles et mykt klokkespill som vokser sakte. Vekkerklokka snakker aldri. Lyset starter ti minutter før. Slumre gir ni minutter til.</p>
      <p class="plan-status" id="alarm-status" role="status"></p>
    </div>
    <div class="note" id="light-box" data-jump="Lys" hidden>
      <label for="light-filter" id="light-of">Lysene på rommet hennes</label>
      <p class="hint">Hvert lys for seg (aldri en gruppe). Farge går bare til lysene som kan vise farge, lysstyrke til alle.</p>
      <input id="light-filter" type="search" placeholder="Søk i lysene i Home Assistant" autocomplete="off">
      <div id="light-list" class="light-list"></div>
      <label class="check"><input type="checkbox" id="light-control"> <span id="light-control-of">Hun kan styre lyset fra veggen (Lysstyring)</span></label>
      <div id="room-box">
        <label class="check"><input type="checkbox" id="room-on"> <span id="room-of">Rommet: tegningen med lampene å trykke på</span></label>
        <p class="hint" id="room-hint"></p>
        <img id="room-pic" class="room-pic" alt="Tegningen av rommet" hidden>
        <div id="room-lamps"></div>
      </div>
      <div id="light-hers">
      <label class="check"><input type="checkbox" id="light-fest"> Fest er lov (sakte fargeskifte mens musikken spiller, maks halv styrke)</label>
      <details class="fold" id="light-moods-fold">
      <summary>Stemninger hun kan velge</summary>
      <div id="light-moods"></div>
      <div class="note-row">
        <button class="btn" type="button" id="light-mood-add">Ny stemning</button>
        <button class="btn yes" type="button" id="light-moods-save">Lagre stemningene</button>
      </div>
      </details>
      <p class="hint">Vekkerklokka styrer ikke lampene selv: lag en automasjon i Home Assistant på «Tilstand» = lyser (attributtene sunrise_start og sunrise_full). Se docs/ROOM-LIGHT.md.</p>
      </div>
      <p class="plan-status" id="light-status" role="status"></p>
    </div>
    <div class="note" id="kset-studio" data-jump="Studio" hidden>
      <label class="check"><input type="checkbox" id="kset-studio-on"> Studio på kiosken (tangenter og pads)</label>
        <div class="field-label" id="kset-mode-h" style="margin-top: 8px">Platen mens han spiller</div>
        <div class="seg" id="kset-mode" role="group" aria-labelledby="kset-mode-h">
          <button type="button" data-v="mix">Spiller videre</button>
          <button type="button" data-v="duck">Skrus ned</button>
          <button type="button" data-v="pause">Pause</button>
        </div>
        <div class="seg" id="kset-duck" role="group" aria-label="Hvor mye ned" style="margin-top: 6px" hidden>
          <button type="button" data-v="25">25 %</button>
          <button type="button" data-v="50">50 %</button>
          <button type="button" data-v="75">75 %</button>
        </div>
        <div class="field-label" id="kset-mix-h" style="margin-top: 12px">Padene mot platen</div>
        <div class="seg" id="kset-mix" role="group" aria-labelledby="kset-mix-h">
          <button type="button" data-v="-2">Mye lavere</button>
          <button type="button" data-v="-1">Lavere</button>
          <button type="button" data-v="0">Like høyt</button>
          <button type="button" data-v="1">Høyere</button>
          <button type="button" data-v="2">Mye høyere</button>
        </div>
        <details class="fold" id="kset-games" hidden>
          <summary id="kset-games-h">Spill i studioet</summary>
          <p class="hint">Av som standard. Et spill vises bare når utstyret det trenger er koblet til. Ingen poeng eller stjerner: når han får det til, blir musikken større.</p>
          <p class="hint" id="kset-games-off" hidden>Studioet er av, så han ser ingen av dem ennå. Kryss av nå; de kommer når du slår på studioet over.</p>
          <div id="kset-games-list"></div>
          <div id="kset-synge" hidden>
            <h3>Synge hos ham</h3>
            <label class="check"><input type="checkbox" id="kset-synge-lamps"> Lampene: én lampe for hver linje i sangen</label>
            <label class="check"><input type="checkbox" id="kset-synge-tones"> Treff tonen: tolv melodier å synge til</label>
            <p class="hint">Som på kiosk 2. Opptakene hans fra Synge blir med når du sletter alt han har laget i studioet.</p>
            <p class="hint" id="kset-synge-status" role="status"></p>
          </div>
          <div id="kset-refreng" hidden>
            <h3>Sangstjerner: sangene hans</h3>
            <p class="hint">Bare sanger som er gjort klare, med toner som følger plata, står her. Alle vises til du tar bort krysset. Hjertene setter barnet selv.</p>
            <div id="kset-refreng-list"></div>
            <p class="hint" id="kset-refreng-status" role="status"></p>
          </div>
          <div class="field-label" style="margin-top: 16px">Nye lyder i kassen</div>
          <p class="hint">Av som standard: hør på dem først. Hvert sett er 16 opptak på padbank 2, sist i kassen med omslagene, og de andre lydene hans flytter seg ikke.</p>
          <div id="kset-sets-list"></div>
          <label for="kset-light" style="margin-top: 8px">Lys i rommet (Home Assistant, valgfritt)</label>
          <input id="kset-light" type="text" placeholder="light.…" autocomplete="off" spellcheck="false">
          <p class="hint" id="kset-light-hint"></p>
        </details>
        <details class="fold" id="kset-letters" hidden>
          <summary>Bokstavlyder til Bokstavbandet</summary>
          <p class="hint">Stemmen kan bare si bokstavens navn («ess»). Lyden («sss», «mmm») må en av dere spille inn. Trykk en bokstav, trykk «Ta opp» og si lyden kort; opptaket stopper selv etter halvannet sekund. Hør på det, og lagre eller ta opp igjen. Bokstaver med grønn prikk har en lyd. Uten lyd sier spillet navnet.</p>
          <div class="letter-keys" id="kset-letter-keys" role="group" aria-label="Bokstaver"></div>
          <p class="kset-fact" id="kset-letter-fact"></p>
          <div class="letter-rec" id="kset-letter-rec" hidden>
            <button class="btn rec" type="button" id="kset-letter-record">Ta opp</button>
            <button class="btn" type="button" id="kset-letter-play" hidden>Spill av</button>
            <button class="btn yes" type="button" id="kset-letter-save" hidden>Lagre</button>
            <button class="btn" type="button" id="kset-letter-delete" hidden>Slett lyden</button>
          </div>
          <p class="plan-status" id="kset-letter-status" role="status"></p>
          <label for="kset-name" style="margin-top: 10px">Bokstavene i navnet hans</label>
          <div class="note-row">
            <input id="kset-name" type="text" autocomplete="off" spellcheck="false" maxlength="60" placeholder="Skriv navnet hans">
            <button class="btn" type="button" id="kset-name-save">Lagre</button>
          </div>
          <p class="hint" id="kset-name-hint">Bokstavene i navnet hans kommer først i spillet. Bare bokstavene lagres, ikke navnet.</p>
        </details>
        <details class="fold" id="kset-gear" hidden>
          <summary>Mikrofon, knotter og lys i padene</summary>
          <label for="kset-mic">Mikrofon</label>
          <select id="kset-mic"></select>
          <p class="hint" id="kset-mic-hint"></p>
          <label class="check" style="margin-top: 10px"><input type="checkbox" id="kset-padlights"> Lys i padene</label>
          <p class="hint">Padene på JP-1 lyser som på skjermen: svakt der det er noe, sterkt når han slår, sakte pust der han kan prøve. Mye svakere fra kl. 19 til 7. Fargene han har fra før kommer tilbake når studioet er av; ingenting lagres på paden. Slå på først når lystesten er bestått (scripts/pad-light-test.py).</p>
          <div class="seg" id="kset-padlevel" role="group" aria-label="Hvor sterkt lys i padene" hidden>
            <button type="button" data-v="1">Svakt</button>
            <button type="button" data-v="2">Middels</button>
            <button type="button" data-v="3">Sterkt</button>
          </div>
          <div class="field-label" style="margin-top: 10px">Knottene på pad-kontrolleren</div>
          <p class="hint">Hvordan hver knott melder en vridning. «Absolutt» er standard og riktig for de fleste. Er du usikker: åpne MIDI-monitoren og vri knotten sakte hver vei. Verdier som 1 og 127 er «1 opp, 127 ned», 65 og 63 er «65 opp, 63 ned», 1 og 65 er «1 opp, 65 ned». Jevnt stigende tall er absolutt.</p>
          <div class="knobs" id="kset-knobs"></div>
          <button class="btn" type="button" id="kset-mon-toggle">Vis MIDI-monitor</button>
          <div id="kset-mon" hidden>
            <p class="kset-fact" id="kset-mon-facts"></p>
            <p class="hint">De siste meldingene fra pads og keyboard, nyeste øverst: klokkeslett, kabel, tre byte (heksadesimalt) og hva de betyr. Slå på en pad, vri en knott eller trykk en tast på kontrolleren. Ingenting lagres.</p>
            <pre class="mon-log" id="kset-mon-log" aria-live="off"></pre>
          </div>
        </details>
        <details class="fold" id="kset-made" hidden>
          <summary>Det han har laget</summary>
          <p class="kset-fact" id="kset-made-fact"></p>
          <div id="kset-own" hidden>
            <div class="field-label" style="margin-top: 12px">Lydene hans på padene</div>
            <p class="hint">Stemmen hans: korte lyder han har laget selv ved å holde en pad med mikrofonen på, høyst tre sekunder hver. Pad 1 er nederst til venstre, fire i hver rad. De ligger bare på denne serveren og blir med i sikkerhetskopien; en slettet lyd er borte derfra når de siste kopiene er byttet ut (én om dagen, vanligvis sju).</p>
            <ul class="own-list" id="kset-own-list"></ul>
          </div>
          <button class="btn" type="button" id="kset-made-clear">Slett alt han har laget i studioet</button>
        </details>
        <details class="fold" id="kset-gift" hidden>
          <summary>Pakk inn som gave</summary>
        <p class="hint" id="kset-gift-fact"></p>
        <div id="kset-gift-pick">
          <label class="check"><input type="checkbox" id="kset-gift-studio" checked> Studio, med spillene som er krysset av</label>
          <label class="check"><input type="checkbox" id="kset-gift-videos" checked> Videoer</label>
        </div>
        <div class="note-row">
          <button class="btn yes" type="button" id="kset-gift-wrap">Pakk inn</button>
          <button class="btn" type="button" id="kset-gift-off" hidden>Ta bort gaven</button>
        </div>
        <p class="plan-status" id="kset-gift-status" role="status"></p>
        </details>
    </div>
    <div class="note" id="gm-box" data-jump="Spillrommet" hidden>
      <label class="check"><input type="checkbox" id="gm-on"> <span id="gm-label">Spillrommet på denne kiosken</span></label>
      <p class="hint">Tv-spillene i RomM-samlingen vises som omslag i Platebunken; et trykk starter spillet rett på siden, uten menyer. Hjem igjen: Esc, hold Select+Start på håndkontrollen, eller hold huset øverst i hjørnet. Mellomrom er pause. Lyden følger volumgrensen. Plassen i spillet lagres, også når ingen har rørt noe på ti minutter og spillet går hjem av seg selv. Av: ingenting av det vises på kiosken.</p>
      <p class="plan-status" id="gm-status" role="status"></p>
      <details class="fold" id="gm-pick" hidden>
        <summary id="gm-pick-h">Velg spill</summary>
        <p class="hint">Kryss av for spillene dette barnet skal ha. «For to» setter et lite merke på esken, så de ser hvilke de kan spille sammen.</p>
        <p class="hint" id="gm-new"></p>
        <div id="gm-list" role="group" aria-labelledby="gm-pick-h"></div>
      </details>
    </div>
    <div class="note" id="sp-box" data-jump="Nye spill" hidden>
      <div class="field-label" id="sp-new-h">Nye spill</div>
      <p class="hint">Av til du krysser av. Hun får dem i «Øv og lek» innen fem minutter.</p>
      <div id="sp-new" role="group" aria-labelledby="sp-new-h"></div>
      <p class="plan-status" id="sp-status" role="status"></p>
    </div>
    <div class="note" id="nk-box" data-jump="Steder på Norgeskartet" hidden>
      <div class="field-label">Steder vi kjenner, på kartet over Norge i Verden rundt</div>
      <p class="hint">Inntil fem steder dere kjenner: hytta, besteforeldrene, der dere bodde før. De står alltid i gull på kartet, og ett trykk fører dit. Gi stedet et navn som passer på et kart, for eksempel Hytta. Punktet er to tall, breddegrad og lengdegrad. I Google Maps holder du fingeren på stedet eller høyreklikker, og kopierer tallene. Linjene under er dine egne ord til barnet, og kan stå tomme.</p>
      <p class="hint">Stedene lagres bare her på serveren.</p>
      <div id="nk-list"></div>
      <div class="bt-row"><button class="btn" type="button" id="nk-add">Legg til et sted</button> <button class="btn" type="button" id="nk-save">Lagre stedene</button></div>
      <p class="plan-status" id="nk-status" role="status"></p>
    </div>
    <div class="note" id="sy-box" data-jump="Synge" hidden>
      <label class="check"><input type="checkbox" id="sy-on"> Synge: karaoke på veggen hennes</label>
      <p class="hint">Når en USB-mikrofon er koblet til kiosken hennes, åpner «Syng» nederst på veggen et eget rom med sangteksten, stemmeeffekter og opptak. Uten mikrofon er alt som før. Opptakene er stemmen hennes: de lagres bare her på serveren (de seks nyeste, høyst 90 sekunder hver) og blir med i sikkerhetskopien.</p>
      <label class="check"><input type="checkbox" id="sy-lamps"> Lampene: én lampe for hver linje i sangen</label>
      <p class="hint">En lampe fylles mens barnet synger linjen. Linjer som kommer igjen, er gullstjerner. Ingen lampe slukkes, og ingenting er feil: rommet vet at noen synger, men ikke om tonen er riktig. Barnet kan slå lampene av med «Bare syng». De virker bare på sanger der teksten følger musikken. Prøv først en hel sang uten at noen synger. Tennes det en lampe da, hører mikrofonen plata: skru ned musikken, eller flytt høyttaleren lenger unna.</p>
      <label class="check"><input type="checkbox" id="sy-tones"> Treff tonen: tolv melodier å synge til</label>
      <p class="hint">Tonene i en melodi kommer som streker, og stemmen styrer en figur opp og ned. Kiosken spiller bandet selv, og musikken på høyttaleren settes på pause. Alle oktaver teller, og på «Lett» holder det å være to halvtoner unna. Ingen får vite hva de bommet på. Strekene sier do, re, mi, for bare melodiene er frie å bruke, ikke tekstene. Grensen for volum gjelder også her.</p>
      <label class="check"><input type="checkbox" id="sy-refreng"> Sangstjerner: syng med på ekte sanger, og få stjerner</label>
      <p class="hint">Den ekte plata spiller. Tonene kommer linje for linje som streker, med teksten under, og stemmen fyller strekene hun treffer. Alle oktaver teller. Hun får opptil fem stjerner og får vite hva som skal til for den neste. Stemmen kommer ut av høyttaleren hele sangen. Knappen kommer øverst i Synge. Ingenting blir tatt opp.</p>
      <div id="sy-refreng-box" hidden><p class="hint">Bare sanger som er gjort klare, med toner som følger plata, står her. Alle vises til du tar bort krysset. Hjertene setter barnet selv.</p><div id="sy-refreng-list"></div><p class="hint" id="sy-refreng-status" role="status"></p></div>
      <div class="note-row"><button class="btn" type="button" id="sy-clear" hidden>Slett opptakene</button></div>
      <p class="plan-status" id="sy-status" role="status"></p>
    </div>
    <div class="note" id="sn-box" data-jump="Synthen" hidden>
      <label class="check"><input type="checkbox" id="sn-on"> Synthen: et rom på veggen hennes der hun spiller</label>
      <p class="hint">Når synthen (eller et annet keyboard) er koblet til kiosken hennes, står «Synthen» øverst på veggen, og lyden kommer fra kiosken, under volumgrensen. La en kort 3,5 mm stereoplugg stå i hodetelefonutgangen, så er synthens egen høyttaler stille, og bruk en USB-kabel som overfører data, ikke bare strøm. Uten synth kan dere prøve rommet nå: trykk E på veggen hennes, og spill på bokstavene A til Æ.</p>
      <p class="plan-status" id="sn-status" role="status"></p>
    </div>
    <form class="note" id="shelf-box" data-jump="Hyllene" autocomplete="off" hidden>
      <label for="shelf-q">Hyllene hennes</label>
      <div class="seg" id="shelf-kind" role="group" aria-label="Hylle">
        <button type="button" data-kind="radio" aria-pressed="true">Radio</button>
        <button type="button" data-kind="podcast" aria-pressed="false">Podkast</button>
        <button type="button" data-kind="audiobook" aria-pressed="false">Lydbøker</button>
      </div>
      <div class="field-label" id="shelf-on">På hylla</div>
      <div id="shelf-list"></div>
      <div class="note-row">
        <input id="shelf-q" type="search" maxlength="100" placeholder="Søk, f.eks. NRK" aria-label="Søk etter en kanal, podkast eller lydbok">
        <button class="btn" type="submit">Søk</button>
      </div>
      <div class="field-label" id="shelf-hits-h" hidden>Treff</div>
      <div id="shelf-results"></div>
      <p class="plan-status" id="shelf-status" role="status"></p>
    </form>
    <form class="note" id="pl-box" data-jump="Spillelister" autocomplete="off" hidden>
      <label for="pl-q">Spillelistene i butikken hennes</label>
      <p class="hint">Hver spilleliste er en kasse i Platebutikken. Gi raden et navn hun forstår, og en overskrift (f.eks. Nytt, Norsk) for å samle kassene. Filteret hennes tar bort eksplisitte sanger.</p>
      <div id="pl-list"></div>
      <datalist id="pl-groups"></datalist>
      <div class="field-label" id="ch-h" hidden>Våre egne lister (Apple Music sine mest spilte, laget på nytt hver uke)</div>
      <label class="check" id="vd-on-row" hidden><input type="checkbox" id="vd-on"> Verden rundt på veggen hennes (en dør ved Platebutikken, tasten V)</label>
      <div id="ch-list"></div>
      <div class="note-row">
        <input id="pl-q" type="search" maxlength="100" placeholder="Søk, f.eks. pop, MGP, Disney" aria-label="Søk etter en spilleliste i Qobuz">
        <button class="btn" type="submit">Søk</button>
      </div>
      <div class="field-label" id="pl-hits-h" hidden>Treff (Qobuz sine egne først)</div>
      <div id="pl-results"></div>
      <p class="plan-status" id="pl-status" role="status"></p>
    </form>
</section>
</div>
<div class="toast" id="toast" role="status" aria-live="polite" hidden></div>

<script>
(function () {
  "use strict";
  function $(id) { return document.getElementById(id); }
  /*
   * Every /admin call goes through here: a 401 from a parent route means the login ran out,
   * and the keypad comes back rather than a page of quiet failures.
   */
  var rawFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    return rawFetch(input, init).then(function (r) {
      var url = String(input && input.url ? input.url : input);
      if (r.status === 401 && (url.indexOf("/api/review") >= 0 || url.indexOf("/api/profiles") >= 0)) relock();
      return r;
    });
  };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }

  function button(cls, text) {
    var b = el("button", cls, text);
    b.type = "button";
    return b;
  }

  // Per-tab conveniences only — the last tab, the sort, the stats window. Storage can be
  // blocked or absent, and the page must work the same without it.
  function getS(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function setS(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* storage blocked */ } }

  /** Lowercase, accents off, so "bjork" finds "Björk" and "motorhead" finds "Motörhead". */
  function fold(s) {
    s = String(s || "").toLowerCase();
    try { s = s.normalize("NFD").replace(/[\\u0300-\\u036f]/g, ""); } catch (e) { /* old engine */ }
    return s;
  }
  function words(s) { return fold(s).split(" ").filter(function (w) { return w; }); }
  function hits(hay, ws) {
    var h = fold(hay);
    for (var i = 0; i < ws.length; i++) if (h.indexOf(ws[i]) < 0) return false;
    return true;
  }

  function getJSON(path, signal) {
    return fetch(path, { headers: { accept: "application/json" }, signal: signal }).then(function (r) {
      return r.json().catch(function () { throw new Error("HTTP " + r.status); });
    });
  }

  /**
   * POST, and fold both kinds of failure into one rejected promise with a message a parent
   * can read: the server saying no (ok:false and its reason) and the server not answering.
   */
  function post(path, payload) {
    return fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload)
    }).then(function (r) {
      return r.json().catch(function () { return { ok: false, error: "HTTP " + r.status }; });
    }, function (e) {
      throw new Error("Ingen kontakt med serveren: " + e.message);
    }).then(function (out) {
      if (!out || out.ok === false) throw new Error((out && out.error) || "Noe gikk galt.");
      return out;
    });
  }

  /** A sleeve, or a placeholder that is a shape rather than a hole. */
  function art(c, cls, large) {
    if (c && c.cover) {
      var img = document.createElement("img");
      img.className = cls;
      img.src = large ? c.cover.lg : c.cover.sm;
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      // A cover that will not load becomes the same placeholder as no cover at all, never a
      // broken-image glyph.
      img.addEventListener("error", function () {
        if (img.parentNode) img.parentNode.replaceChild(el("div", cls + " none", "♪"), img);
      });
      return img;
    }
    return el("div", cls + " none", "♪");
  }

  function pair(a, t) { return (a || "—") + " — " + t; }

  function shortDate(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var that = new Date(d.getTime()); that.setHours(0, 0, 0, 0);
    var diff = Math.round((today - that) / 86400000);
    if (diff === 0) return "i dag";
    if (diff === 1) return "i går";
    try { return d.toLocaleDateString("nb-NO", { day: "numeric", month: "short" }); }
    catch (e) { return d.getDate() + "." + (d.getMonth() + 1) + "."; }
  }

  /* ── toast ────────────────────────────────────────────────────────
   * One at a time, bottom of the screen, under the thumb. Errors go here too: an error box at
   * the top of a page the parent has scrolled down is an error nobody sees.
   */
  var toastEl = $("toast");
  var toastTimer = null;
  function hideToast() { clearTimeout(toastTimer); toastEl.hidden = true; }
  function toast(msg, opts) {
    opts = opts || {};
    clearTimeout(toastTimer);
    toastEl.textContent = "";
    toastEl.className = "toast" + (opts.bad ? " bad" : "");
    var m = el("span", "toast-msg", msg);
    if (opts.detail) m.appendChild(el("span", "detail", opts.detail));
    toastEl.appendChild(m);
    var act = button("toast-act", opts.action ? opts.action : "OK");
    act.addEventListener("click", function () {
      hideToast();
      if (opts.onAction) opts.onAction();
    });
    toastEl.appendChild(act);
    toastEl.hidden = false;
    toastTimer = setTimeout(hideToast, opts.ms || (opts.bad ? 9000 : 4000));
  }
  /**
   * What went wrong, in words a parent can act on. The server and the browser answer in
   * English and in codes; the known cases get a sentence and a next step, and the raw text
   * stays underneath as a small detail line for whoever has to look further.
   */
  function friendly(message) {
    var raw = String(message || "");
    var m = raw.replace(/^Ingen kontakt med serveren: /, "");
    var say = null;
    if (/Failed to fetch|NetworkError|Load failed|Ingen kontakt med serveren/i.test(raw)) {
      say = "Får ikke kontakt med Platebunken. Sjekk at telefonen er på nettet hjemme, og prøv igjen.";
    } else if (/MA_HOST|MA_TOKEN|Music Assistant|Not connected|ECONNREFUSED/i.test(raw)) {
      say = "Får ikke kontakt med Music Assistant. Det som spiller, spiller videre; prøv igjen om litt.";
    } else if (/^HTTP 5\d\d/.test(raw)) {
      say = "Serveren svarte ikke som den skulle. Prøv igjen om litt.";
    } else if (/^HTTP 4\d\d/.test(raw)) {
      say = "Serveren forstod ikke forespørselen. Last siden på nytt og prøv igjen.";
    } else if (/every suggestion of it was rejected/i.test(raw)) {
      say = "Plata er avvist fra før. Angre avvisningen under «Nylig avvist» først.";
    } else if (/NOTE_PIN is not set/i.test(raw)) {
      say = "Meldinger er skrudd av: serveren har ingen PIN for meldinger.";
    } else if (/too many wrong PINs/i.test(raw)) {
      say = "For mange feil PIN-er. Prøv igjen om 15 minutter.";
    } else if (/no wall for notes/i.test(raw)) {
      say = "Denne profilen har ingen vegg å vise meldinger på.";
    } else if (/no speaker to play/i.test(raw)) {
      say = "Hun har ingen høyttaler valgt ennå, så prøven kan ikke spilles.";
    } else if (/already used by the profile "([^"]*)"/.test(raw)) {
      say = "Den høyttaleren brukes allerede av " + raw.match(/already used by the profile "([^"]*)"/)[1] + ". Velg en annen.";
    } else if (/unknown player/i.test(raw)) {
      say = "Music Assistant kjenner ikke den høyttaleren. Er den slått på?";
    } else if (/unknown kiosk/i.test(raw)) {
      say = "Den kiosken har ikke meldt fra til serveren, så den kan ikke få beskjeder ennå.";
    } else if (/no speaker chosen for this kiosk/i.test(raw)) {
      say = "Denne kiosken har ingen høyttaler valgt.";
    }
    else if (/PDF is larger than/i.test(raw)) say = "PDF-en er større enn 8 MB.";
    else if (/found no timetable/i.test(raw)) say = "Fant ingen timeplan i den PDF-en. Er det ukeplanen fra skolen?";
    // Norwegian already, from this page or the server: say it as it is.
    if (!say && /[æøåÆØÅ]|^(Plata|Albumet|Ingen|Noe|Kunne|Sjekk)/.test(m)) return { msg: m, detail: null };
    return say ? { msg: say, detail: m } : { msg: "Noe gikk galt. Prøv igjen.", detail: m };
  }
  function showError(message) { var f = friendly(message); toast(f.msg, { bad: true, detail: f.detail }); }
  /** What a fetch of our own answered, or a reason to say why not: a refusal is a failure too. */
  function answered(r) {
    return r.json().catch(function () { return { ok: false, error: "HTTP " + r.status }; }).then(function (out) {
      if (!r.ok || !out || out.ok === false) throw new Error((out && out.error) || "HTTP " + r.status);
      return out;
    });
  }
  /** The same words for a status line in a card. */
  function sayError(prefix, message) { var f = friendly(message); return prefix + f.msg; }

  /* ── tabs ─────────────────────────────────────────────────────── */
  var TABS = ["queue", "search", "crate", "stats", "today", "chat", "week", "videos", "setup"];
  /*
   * The page is about one kiosk at a time: his crate (the approval queue and everything that
   * feeds it) or an open-gate child's wall (her day, her week, her settings). The switcher in
   * the header picks it, it is remembered on this phone, and each kiosk remembers its own tab.
   */
  var HIS_TABS = ["queue", "search", "crate", "stats", "setup"], HER_TABS = ["today", "chat", "week", "crate", "stats", "setup"];
  var TAB_KEY = "platebunken.admin.tab";
  var SCOPE_KEY = "pb.admin.scope";
  var current = null;
  var scrollAt = {};
  var scope = null, defaultId = null;
  function herScope() { return !!scope && scope !== defaultId; }
  /** Videoer goes before Oppsett, for the one profile the server gives videos (videoProfile, below). */
  function scopeTabs() {
    var t = herScope() ? HER_TABS : HIS_TABS;
    var id = herScope() ? scope : defaultId;
    return id && id === videoProfile ? t.slice(0, -1).concat(["videos", "setup"]) : t;
  }
  var TITLE = { search: "søk", crate: "bunken", stats: "tall", today: "i dag", chat: "meldinger", week: "uka", videos: "videoer", setup: "oppsett" };
  /** han/hun, hans/hennes: the copy follows the kiosk. Only the default profile is "him". */
  function hn() { return herScope() ? "hun" : "han"; }
  function hns() { return herScope() ? "hennes" : "hans"; }
  /**
   * ?profile= for the routes that serve either child, his named too: a child route without one
   * falls back to the pb_profile cookie, and a parent's browser that once opened her wall's
   * address carries hers (profile.ts), so his Oppsett would show her settings.
   */
  function forScope(path) {
    var id = herScope() ? scope : defaultId;
    return id ? path + (path.indexOf("?") < 0 ? "?" : "&") + "profile=" + encodeURIComponent(id) : path;
  }

  function show(tab, byHand) {
    var mine = scopeTabs();
    if (mine.indexOf(tab) < 0) tab = mine[0];
    // The kiosk's own order: her day first, then the shared Bunken and Tall, then setup.
    var nav = $("tab-queue").parentNode;
    mine.forEach(function (t) { nav.appendChild($("tab-" + t)); });
    if (current) scrollAt[(scope || "") + current] = window.scrollY;
    current = tab;
    sumOpen = tab === mine[0];
    paintSum();
    TABS.forEach(function (t) {
      $("view-" + t).hidden = t !== tab;
      $("tab-" + t).hidden = mine.indexOf(t) < 0;
      $("tab-" + t).setAttribute("aria-selected", t === tab ? "true" : "false");
    });
    setS(TAB_KEY + (herScope() ? "." + scope : ""), tab);
    if (tab !== "queue") document.title = "Platebunken — " + TITLE[tab];
    else paintCount();
    // More tabs than a narrow phone has room for: the one that is chosen is in sight.
    var at = $("tab-" + tab), room = nav.clientWidth;
    if (at.offsetLeft < nav.scrollLeft || at.offsetLeft + at.offsetWidth > nav.scrollLeft + room) nav.scrollLeft = at.offsetLeft - (room - at.offsetWidth) / 2;
    // Each tab keeps its own place: going to Søk and back must not lose row 90 of the queue.
    window.scrollTo(0, scrollAt[(scope || "") + tab] || 0);
    if (tab === "stats") loadStats();
    if (tab === "setup") { loadKset(); loadBedtime(); loadPlaces(); loadArcade(); }
    if (tab === "videos") loadVideos(); else vidPoll(false);
    if (tab === "chat" && herScope()) { weekProfile = scope; loadChat(); }
    // Her shelves and her alarm belong to her wall. The lamps are both children's.
    if (!herScope()) { $("shelf-box").hidden = true; $("alarm-box").hidden = true; if (tab === "setup") loadLight(); }
    nowFollow();
    if (herScope()) { weekProfile = scope; loadWeek(); }
    // Lazily: most visits are for the queue, and this list is every record he owns.
    if (tab === "crate" && crateAlbums === null) loadCrate();
    if (tab === "search") {
      renderLocal();
      if (byHand) searchQ.focus();
    }
  }
  TABS.forEach(function (t) {
    $("tab-" + t).addEventListener("click", function () { show(t, true); });
    $("tab-" + t).setAttribute("aria-controls", "view-" + t);
    $("tab-" + t).addEventListener("keydown", function (ev) {
      if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
      var vis = TABS.filter(function (x) { return !$("tab-" + x).hidden; });
      var i = vis.indexOf(t) + (ev.key === "ArrowRight" ? 1 : -1);
      var to = vis[(i + vis.length) % vis.length];
      ev.preventDefault();
      show(to, false);
      $("tab-" + to).focus();
    });
  });

  /* ── Kø ───────────────────────────────────────────────────────────
   * The list is built ONCE and then edited, never re-rendered. rows maps uri to its DOM row
   * and the candidate it was built from; pending is the server's list in the server's order.
   * gone marks a row whose decision is in flight: folded away on screen already, still in the
   * data until the server says yes, so a failure can put it back exactly where it was.
   */
  var listEl = $("list");
  var listEmpty = $("list-empty");
  var filterIn = $("filter");
  var sortBtn = $("sort");
  var tabCount = $("tab-count");
  var pending = [];
  var rows = {};
  var gone = {};
  var curUri = null;
  var openUri = null;
  var filterWords = [];
  var SORT_KEY = "platebunken.admin.newest";
  var KIND_KEY = "platebunken.admin.kind";
  var newestFirst = getS(SORT_KEY) === "1";
  var filterKind = getS(KIND_KEY) || "all";
  var loadedOnce = false;
  var chipEls = Array.prototype.slice.call(document.querySelectorAll(".fchip[data-kind]"));

  var SOURCE = {
    seed: "fra spillelisten", similar: "lignende artist", chart: "fra en liste", request: "ønsket av deg"
  };

  function kindOf(c) {
    if (c.source === "request") return "request";
    if (c.source === "similar" || c.source === "chart") return "suggest";
    return "other";
  }
  function passKind(c) {
    if (filterKind === "all") return true;
    if (filterKind === "flagged") return c.flags.length > 0;
    return kindOf(c) === filterKind;
  }
  function passText(c) { return !filterWords.length || hits(c.artist + " " + c.title, filterWords); }

  /**
   * Flags first whichever way it is sorted — §5: flags sort the queue — and then by when it was
   * suggested. The server already sends flags-then-oldest; this only lets the parent flip the
   * second half, so a request made this morning is at the top rather than row 142.
   */
  function ordered() {
    var list = pending.slice();
    list.sort(function (a, b) {
      var f = b.flags.length - a.flags.length;
      if (f) return f;
      if (a.at === b.at) return 0;
      return (a.at < b.at ? -1 : 1) * (newestFirst ? -1 : 1);
    });
    return list;
  }

  /** Small, one line: only what changes the decision. The rest is one tap away. */
  function rowChips(c) {
    var wrap = el("span", "chips");
    if (c.flags.length) {
      var f = el("span", "chip flag", "⚑ " + (c.flags.length === 1 ? c.flags[0].kind : c.flags.length + " merknader"));
      wrap.appendChild(f);
    }
    // null is UNKNOWN and unknown is never clean. The two states are drawn differently
    // on purpose: collapsing them is the mistake docs/research/03 warns about.
    if (c.explicit === true) wrap.appendChild(el("span", "chip explicit", "eksplisitt"));
    else if (c.explicit === null) {
      var u = el("span", "chip unknown", "ukjent merking");
      u.title = "Qobuz sier ikke om platen er merket eksplisitt";
      wrap.appendChild(u);
    }
    if (c.source === "request") wrap.appendChild(el("span", "chip req", "ønsket"));
    return wrap.childNodes.length ? wrap : null;
  }

  function buildRow(c) {
    var node = el("div", "row");
    node.setAttribute("role", "listitem");
    var main = button("row-main");
    main.setAttribute("aria-expanded", "false");
    main.appendChild(art(c, "art"));
    var meta = el("span", "meta");
    meta.appendChild(el("span", "artist", c.artist));
    meta.appendChild(el("span", "sub", c.title + (c.year ? " · " + c.year : "")));
    var ch = rowChips(c);
    if (ch) meta.appendChild(ch);
    main.appendChild(meta);

    var no = button("ic no", "✗");
    no.setAttribute("aria-label", "Nei: " + pair(c.artist, c.title));
    var yes = button("ic yes", "✓");
    yes.setAttribute("aria-label", "Ja: " + pair(c.artist, c.title));
    node.appendChild(main);
    node.appendChild(no);
    node.appendChild(yes);

    var r = { c: c, node: node, main: main, more: null };
    main.addEventListener("click", function () { setCur(r.c.uri); toggle(r); });
    no.addEventListener("click", function () { decide(r, "rejected"); });
    yes.addEventListener("click", function () { decide(r, "approved"); });
    return r;
  }

  /** The tall version of the old card, built only for the one row the parent opened. */
  function buildMore(r) {
    var c = r.c;
    var more = el("div", "more");
    var top = el("div", "more-top");
    top.appendChild(art(c, "big", true));
    var info = el("div", "more-info");
    // The row above already says who; here is the title in full, which the row had to cut.
    info.appendChild(el("div", "full", c.title));
    var chips = el("div", "chips");
    if (c.year) chips.appendChild(el("span", "chip", c.year));
    if (c.explicit === true) chips.appendChild(el("span", "chip explicit", "eksplisitt"));
    else if (c.explicit === null) chips.appendChild(el("span", "chip unknown", "ukjent merking"));
    chips.appendChild(el("span", "chip" + (c.source === "request" ? " req" : ""),
      (SOURCE[c.source] || c.source) + (c.sourceDetail ? ": " + c.sourceDetail : "")));
    info.appendChild(chips);
    if (c.at) info.appendChild(el("div", "when", "Foreslått " + shortDate(c.at)));
    top.appendChild(info);
    more.appendChild(top);

    if (c.flags.length) {
      var flags = el("div", "flags");
      c.flags.forEach(function (f) {
        var box = el("div", "flagbox");
        box.appendChild(el("b", null, f.kind));
        if (f.detail) box.appendChild(el("span", null, f.detail));
        box.appendChild(el("span", null, "kilde: " + f.source));
        flags.appendChild(box);
      });
      more.appendChild(flags);
      more.appendChild(el("p", "advisory",
        "Merknader er veiledende. Ingenting avvises automatisk — du bestemmer."));
    }

    if (c.tracks && c.tracks.length) {
      var ol = el("ol", "tracks");
      c.tracks.forEach(function (t) {
        var li = el("li", null, t.title);
        li.value = t.n;
        ol.appendChild(li);
      });
      more.appendChild(ol);
    } else {
      more.appendChild(el("p", "notracks", "Ingen sporliste ennå — den hentes når platen er godkjent."));
    }

    // The same two decisions, full width, for the parent who opened the card to read it and
    // should not have to reach back up to the row to act on what they read.
    var acts = el("div", "more-acts");
    var no = button("btn", "✗  Nei");
    var yes = button("btn yes", "✓  Ja");
    no.addEventListener("click", function () { decide(r, "rejected"); });
    yes.addEventListener("click", function () { decide(r, "approved"); });
    acts.appendChild(no);
    acts.appendChild(yes);
    more.appendChild(acts);
    return more;
  }

  function closeOpen() {
    var r = openUri && rows[openUri];
    openUri = null;
    if (!r) return;
    if (r.more) r.more.hidden = true;
    r.main.setAttribute("aria-expanded", "false");
  }

  /** Only one open at a time: two open cards is the tall page this replaced. */
  function toggle(r) {
    if (openUri === r.c.uri) { closeOpen(); return; }
    closeOpen();
    if (!r.more) { r.more = buildMore(r); r.node.appendChild(r.more); }
    r.more.hidden = false;
    r.main.setAttribute("aria-expanded", "true");
    openUri = r.c.uri;
    try { r.node.scrollIntoView({ block: "nearest" }); } catch (e) { /* old engine */ }
  }

  function setCur(uri) {
    if (curUri && rows[curUri]) rows[curUri].node.classList.remove("cur");
    curUri = uri && rows[uri] ? uri : null;
    if (curUri) rows[curUri].node.classList.add("cur");
  }

  function visibleRows() {
    var out = [];
    for (var n = listEl.firstChild; n; n = n.nextSibling) {
      if (!n.hidden && !n.classList.contains("gone")) out.push(n);
    }
    return out;
  }
  function uriOf(node) {
    for (var u in rows) if (rows[u].node === node) return u;
    return null;
  }

  /**
   * Put the rows in order and show the ones that match, moving as few nodes as possible.
   * A node already in the right place is not touched, which is what keeps the page from
   * jumping when nothing the parent can see has changed.
   */
  function applyView() {
    var shown = [], rest = [];
    var counts = { all: 0, flagged: 0, request: 0, suggest: 0 };
    ordered().forEach(function (c) {
      var r = rows[c.uri];
      if (!r) return;
      var live = !gone[c.uri];
      var text = passText(c);
      if (live && text) {
        counts.all++;
        if (c.flags.length) counts.flagged++;
        var k = kindOf(c);
        if (counts[k] !== undefined) counts[k]++;
      }
      if (gone[c.uri] || (text && passKind(c))) shown.push(r); else rest.push(r);
    });
    var cursor = listEl.firstChild;
    shown.concat(rest).forEach(function (r) {
      if (r.node === cursor) cursor = cursor.nextSibling;
      else listEl.insertBefore(r.node, cursor);
    });
    shown.forEach(function (r) { r.node.hidden = false; });
    rest.forEach(function (r) { r.node.hidden = true; });

    chipEls.forEach(function (b) {
      var k = b.getAttribute("data-kind");
      b.setAttribute("aria-pressed", k === filterKind ? "true" : "false");
      b.querySelector(".n").textContent = String(counts[k]);
    });
    sortBtn.textContent = newestFirst ? "↓ Nyeste" : "↑ Eldste";
    sortBtn.title = newestFirst ? "Nyeste først — trykk for eldste først" : "Eldste først — trykk for nyeste først";
    paintCount();
    if (curUri && rows[curUri] && rows[curUri].node.hidden) setCur(null);
    paintEmpty(shown.length - Object.keys(gone).length);
    paintBulk();
  }

  /**
   * "Godkjenn alle forespurte": the records the parent asked for in Søk already had their
   * decision once. Only on the Forespurt filter, only for what the filter shows, and one
   * toast with one Angre for the lot. Suggestions never get a batch button: they are the
   * part of the queue that needs a person to look.
   */
  var bulkEl = $("bulk"), bulkGo = $("bulk-go"), bulkBusy = false;
  function requested() {
    return pending.filter(function (c) { return !gone[c.uri] && kindOf(c) === "request" && passText(c) && rows[c.uri]; });
  }
  function paintBulk() {
    var list = filterKind === "request" ? requested() : [];
    bulkEl.hidden = list.length < 2 || bulkBusy;
    if (bulkEl.hidden) return;
    $("bulk-text").textContent = list.length + " plater du har bedt om selv";
    bulkGo.textContent = "Godkjenn alle " + list.length;
  }
  bulkGo.addEventListener("click", function () {
    var list = requested();
    if (!list.length || bulkBusy) return;
    bulkBusy = true;
    bulkEl.hidden = true;
    list.forEach(function (c) { gone[c.uri] = true; foldAway(rows[c.uri].node); });
    applyCountsOnly();
    var done = [];
    list.reduce(function (p, c) {
      return p.then(function () {
        return post("/api/review/decide", { uri: c.uri, decision: "approved" }).then(function () { done.push(c); });
      });
    }, Promise.resolve()).catch(function (e) { showError(e.message); }).then(function () {
      bulkBusy = false;
      list.forEach(function (c) { delete gone[c.uri]; if (done.indexOf(c) < 0 && rows[c.uri]) unfold(rows[c.uri].node); });
      if (done.length) {
        toast("Godkjent " + done.length + " forespurte.", {
          action: "Angre", ms: 7000,
          onAction: function () {
            done.reduce(function (p, c) { return p.then(function () { return unapprove(c, true); }); }, Promise.resolve())
              .then(function () { toast("Tilbake i køen: " + done.length + " plater.", { ms: 2500 }); });
          }
        });
      }
      refresh();
    });
  });

  function liveCount() {
    var n = 0;
    pending.forEach(function (c) { if (!gone[c.uri]) n++; });
    return n;
  }
  function paintCount() {
    var n = liveCount();
    paintSum();
    tabCount.textContent = loadedOnce ? " " + n : "";
    if (current === "queue" || current === null) document.title = "Platebunken — kø" + (n ? " (" + n + ")" : "");
  }

  function paintEmpty(visible) {
    listEmpty.textContent = "";
    if (!loadedOnce || visible > 0) { listEmpty.hidden = true; return; }
    listEmpty.hidden = false;
    var p = el("p", "empty");
    if (!liveCount()) {
      p.appendChild(el("b", null, "Køen er tom"));
      p.appendChild(document.createTextNode("Ingenting venter på deg. Nye forslag dukker opp her."));
    } else if (filterWords.length) {
      var q = filterIn.value.trim();
      p.appendChild(el("b", null, "Ingen treff i køen"));
      p.appendChild(document.createTextNode("Ingenting i køen passer «" + q + "»."));
      p.appendChild(el("br"));
      var go = button("btn", "Søk etter «" + q + "» i Qobuz");
      go.addEventListener("click", function () { searchQ.value = q; show("search", false); onSearchInput(true); });
      p.appendChild(go);
    } else {
      p.appendChild(el("b", null, "Ingenting her"));
      p.appendChild(document.createTextNode("Ingen plater i køen passer dette filteret."));
    }
    listEmpty.appendChild(p);
  }

  filterIn.addEventListener("input", function () {
    filterWords = words(filterIn.value);
    applyView();
  });
  filterIn.addEventListener("keydown", function (ev) {
    if (ev.key === "Enter") filterIn.blur();
  });
  chipEls.forEach(function (b) {
    b.addEventListener("click", function () {
      filterKind = b.getAttribute("data-kind");
      setS(KIND_KEY, filterKind);
      applyView();
    });
  });
  sortBtn.addEventListener("click", function () {
    newestFirst = !newestFirst;
    setS(SORT_KEY, newestFirst ? "1" : "0");
    applyView();
  });

  function foldAway(node) {
    node.classList.add("gone");
    setTimeout(function () { if (node.classList.contains("gone")) node.classList.add("out"); }, 190);
  }
  function unfold(node) {
    node.classList.remove("gone", "out");
  }

  /**
   * One decision, optimistically.
   *
   * The row folds away at once and the highlight moves to the next one, so ten decisions are
   * ten taps in the same place on the screen. Nothing else on the page moves. If the server
   * refuses, the row unfolds where it was and the reason is shown — a parent who believes they
   * approved something and did not is worse off than one who sees why.
   */
  function decide(r, decision) {
    var c = r.c, uri = c.uri;
    if (gone[uri]) return;
    var vis = visibleRows();
    var i = vis.indexOf(r.node);
    var next = vis[i + 1] || vis[i - 1] || null;
    if (openUri === uri) closeOpen();
    gone[uri] = true;
    foldAway(r.node);
    if (curUri === uri || !curUri) setCur(next ? uriOf(next) : null);
    paintCount();
    applyCountsOnly();

    post("/api/review/decide", { uri: uri, decision: decision }).then(function () {
      delete gone[uri];
      pending = pending.filter(function (p) { return p.uri !== uri; });
      if (rows[uri] === r) delete rows[uri];
      setTimeout(function () { if (r.node.parentNode) r.node.parentNode.removeChild(r.node); }, 260);
      applyCountsOnly();
      if (decision === "rejected") {
        toast("Avvist: " + pair(c.artist, c.title), {
          action: "Angre", ms: 6000, onAction: function () { undo(c); }
        });
      } else {
        // The gate is the one decision that matters most, so it gets the same way back as ✗.
        toast("Godkjent: " + pair(c.artist, c.title), {
          action: "Angre", ms: 6000, onAction: function () { unapprove(c); }
        });
      }
      refresh();
    }).catch(function (e) {
      delete gone[uri];
      unfold(r.node);
      applyCountsOnly();
      showError(e.message);
    });
  }

  /** Counts and chips without moving any row — for the moment a decision is in flight. */
  function applyCountsOnly() {
    paintCount();
    var counts = { all: 0, flagged: 0, request: 0, suggest: 0 }, visible = 0;
    pending.forEach(function (c) {
      if (gone[c.uri] || !passText(c)) return;
      counts.all++;
      if (c.flags.length) counts.flagged++;
      var k = kindOf(c);
      if (counts[k] !== undefined) counts[k]++;
      if (passKind(c)) visible++;
    });
    chipEls.forEach(function (b) { b.querySelector(".n").textContent = String(counts[b.getAttribute("data-kind")]); });
    paintEmpty(visible);
    paintBulk();
  }

  /** Take a ✓ back while the record is still waiting; once it has a place it stays (Bunken). */
  function unapprove(c, quiet) {
    return post("/api/review/unapprove", { uri: c.uri }).then(function () {
      if (!quiet) toast("Tilbake i køen: " + pair(c.artist, c.title), { ms: 2500 });
      refresh();
    }).catch(function (e) { showError(e.message); });
  }

  function undo(c) {
    post("/api/review/reopen", { uri: c.uri }).then(function () {
      toast("Tilbake i køen: " + pair(c.artist, c.title), { ms: 2500 });
      refresh();
    }).catch(function (e) { showError(e.message); });
  }

  /**
   * Fold the server's list into the one on screen: new candidates get a row, decided ones lose
   * theirs, and everything else keeps its node, its open card and its place. This is the only
   * path by which the list changes outside a decision, so a reload of the data never costs the
   * parent their scroll position.
   */
  function reconcile(server) {
    var keep = {};
    server.forEach(function (c) {
      keep[c.uri] = true;
      var r = rows[c.uri];
      if (!r) { rows[c.uri] = buildRow(c); return; }
      // Fresh data (a track list landed, a flag was added) shows the next time it is opened.
      if (r.c !== c && r.more && openUri !== c.uri) { r.node.removeChild(r.more); r.more = null; }
      r.c = c;
    });
    var list = server.slice();
    Object.keys(rows).forEach(function (uri) {
      if (keep[uri]) return;
      if (gone[uri]) { list.push(rows[uri].c); return; }
      var n = rows[uri].node;
      if (n.parentNode) n.parentNode.removeChild(n);
      if (openUri === uri) openUri = null;
      if (curUri === uri) curUri = null;
      delete rows[uri];
    });
    pending = list;
    applyView();
  }

  /* ── the next record out ────────────────────────────────────────── */
  var nextCard = $("next"), queueline = $("queueline"), pickEl = $("pick");
  var releaseOne = $("release-one"), releaseAll = $("release-all");
  var held = $("held"), heldline = $("heldline");
  var picked = null, armTimer = null;

  /** "i morgen tidlig", "i dag kl. 06" or "snart": when the trickle puts it on his screen. */
  function whenWords(next) {
    if (!next) return "";
    var h = ("0" + next.hour).slice(-2);
    return next.when === "today" ? "Kommer i dag kl. " + h
      : next.when === "tomorrow" ? "Kommer i morgen tidlig, kl. " + h
      : "Kommer snart, i løpet av neste halvtime";
  }

  /**
   * What is approved and waiting for a position, led by the record he will find next.
   *
   * Approving does not put a record in front of the child: the trickle releases one each
   * morning, so the shelf changes while he is asleep and there is nearly always a reason to
   * walk over and look. The card says which record, which place it takes and when, because the
   * place is the one thing about it that can never change. A tap on a sleeve in the strip
   * offers the way back ("Ikke slipp"); the buttons overrule the morning on purpose.
   */
  function renderShelf(waiting, next) {
    var n = waiting.length;
    nextCard.hidden = !n;
    if (!n) { picked = null; return; }
    var w0 = waiting[0];
    var artBox = $("next-art");
    artBox.textContent = "";
    artBox.appendChild(art(w0, "art", true));
    $("next-when").textContent = whenWords(next);
    var what = $("next-what");
    what.textContent = w0.title;
    what.appendChild(el("span", null, w0.artist || "—"));
    var pos = $("next-pos");
    pos.textContent = "";
    if (next) {
      pos.appendChild(document.createTextNode("Får plass "));
      pos.appendChild(el("b", null, String(next.position)));
      pos.appendChild(document.createTextNode(n > 1 ? " · " + (n - 1) + " til venter etter den" : " · ingen flere venter"));
    }
    queueline.textContent = "";
    queueline.hidden = n < 1;
    waiting.forEach(function (w, i) {
      var b = button(null);
      b.appendChild(art(w, i === 0 ? "first" : ""));
      b.setAttribute("aria-label", (i + 1) + ". " + pair(w.artist, w.title));
      b.setAttribute("aria-pressed", picked && picked.uri === w.uri ? "true" : "false");
      b.addEventListener("click", function () { picked = picked && picked.uri === w.uri ? null : w; renderShelf(waiting, next); });
      queueline.appendChild(b);
    });
    if (picked && !waiting.some(function (w) { return w.uri === picked.uri; })) picked = null;
    pickEl.hidden = !picked;
    pickEl.textContent = "";
    if (picked) {
      var meta = el("div", "meta");
      meta.appendChild(el("div", "artist", picked.artist || "—"));
      meta.appendChild(el("div", "sub", picked.title));
      pickEl.appendChild(meta);
      var back = button("btn", "Ikke slipp");
      back.setAttribute("aria-label", "Ikke slipp, send tilbake til køen: " + pair(picked.artist, picked.title));
      var it = picked;
      back.addEventListener("click", function () { back.disabled = true; picked = null; unapprove(it); });
      pickEl.appendChild(back);
    }
    releaseAll.dataset.n = String(n);
    releaseAll.dataset.from = next ? String(next.position) : "";
    disarm();
    releaseAll.hidden = n <= 1;
    releaseOne.disabled = false;
    releaseAll.disabled = false;
  }

  function disarm() {
    clearTimeout(armTimer);
    releaseAll.classList.remove("armed");
    releaseAll.textContent = "Slipp alle " + (releaseAll.dataset.n || "");
  }

  /**
   * Approved, but with no track list yet, so it cannot be given a crate position.
   *
   * This card exists because of the failure it names. For as long as the product has had a
   * review queue, nothing but the seed ever cached a track list — so every ✓ here produced
   * an album that reached the crate and opened onto an English error message. The server
   * now holds those albums back instead, and a hold nobody is told about is the same silent
   * ✓ in a different costume. So: what is held, why, and that it resolves itself.
   *
   * No button. There is nothing for the parent to do and nothing they should be offered —
   * a "release anyway" here would spend a permanent position on a record the child cannot
   * open, which is the exact thing being fixed.
   */
  function renderHeld(list) {
    var n = list.length;
    held.hidden = !n;
    if (!n) return;
    $("held-title").textContent = n === 1 ? "1 venter på sporlisten" : n + " venter på sporlisten";
    $("held-help").textContent =
      "Godkjent, men Music Assistant har ikke gitt fra seg sporene ennå. De kommer i bunken "
      + "når listen er på plass — serveren prøver hver halvtime. "
      + "En plate som blir stående her i flere dager er borte hos leverandøren.";
    heldline.textContent = "";
    list.forEach(function (w) {
      var thumb = art(w, "");
      thumb.title = pair(w.artist, w.title);
      heldline.appendChild(thumb);
    });
  }

  function doRelease(count, btn) {
    btn.disabled = true;
    post("/api/review/release", { count: count }).then(function (out) {
      if (out.released && out.released.length) {
        // Say the position out loud: it is the number he will press, and it is the one thing
        // about this product that can never be changed afterwards.
        toast(out.released.map(function (r) {
          return pair(r.artist, r.title) + " står nå på plass " + r.position + ".";
        }).join(" "), { ms: 9000 });
      }
      refresh();
    }).catch(function (e) {
      showError(e.message);
      btn.disabled = false;
    });
  }
  releaseOne.addEventListener("click", function () { doRelease(1, releaseOne); });
  /*
   * Every waiting record at once spends that many permanent places, so the first tap only
   * says which places, and the second does it. No dialog: the button itself is the question.
   */
  releaseAll.addEventListener("click", function () {
    if (releaseAll.classList.contains("armed")) { disarm(); doRelease(99, releaseAll); return; }
    var n = Number(releaseAll.dataset.n || 0), from = releaseAll.dataset.from;
    releaseAll.classList.add("armed");
    releaseAll.textContent = from !== "" ? "Trykk igjen: plass " + from + "–" + (Number(from) + n - 1) : "Trykk igjen for å slippe alle";
    clearTimeout(armTimer);
    armTimer = setTimeout(disarm, 5000);
  });

  /** The way back from a mis-tapped ✗, folded away: it is for the rare day, not every day. */
  function renderRejected(list) {
    var wrap = $("rejected-wrap"), box = $("rejected");
    wrap.hidden = !list.length;
    $("rejected-sum").textContent = "Nylig avvist (" + list.length + ")";
    box.textContent = "";
    list.forEach(function (c) {
      var row = el("div", "mini");
      row.appendChild(art(c, "art"));
      var meta = el("div", "meta");
      meta.appendChild(el("div", "artist", c.artist));
      meta.appendChild(el("div", "sub", c.title));
      row.appendChild(meta);
      var again = button("btn", "Angre");
      again.addEventListener("click", function () {
        again.disabled = true;
        post("/api/review/reopen", { uri: c.uri }).then(refresh).catch(function (e) {
          showError(e.message);
          again.disabled = false;
        });
      });
      row.appendChild(again);
      box.appendChild(row);
    });
  }

  var refreshing = false, refreshAgain = false;
  function refresh() {
    if (refreshing) { refreshAgain = true; return; }
    refreshing = true;
    getJSON("/api/review").then(function (data) {
      loadedOnce = true;
      renderShelf(data.waiting || [], data.next || null);
      renderHeld(data.held || []);
      renderRejected(data.rejected || []);
      reconcile(data.pending || []);
      if (current === "search") renderLocal();
    }).catch(function (e) {
      if (!loadedOnce) {
        listEmpty.hidden = false;
        listEmpty.textContent = "";
        listEmpty.appendChild(el("p", "empty", "Kunne ikke hente køen: " + e.message));
      } else {
        showError("Kunne ikke hente køen: " + e.message);
      }
    }).then(function () {
      refreshing = false;
      if (refreshAgain) { refreshAgain = false; refresh(); }
    });
  }

  /* ── Søk ──────────────────────────────────────────────────────────
   * As the parent types: the queue first, instantly, because the album they are looking for
   * is often already sitting at row 90; Qobuz second, after a pause, because it takes a second
   * or three and a request per keystroke would be answered out of order. AbortController drops
   * the stale ones, and the sequence number catches any engine that cannot abort.
   */
  var searchForm = $("search-form"), searchQ = $("search-q"), statusEl = $("search-status");
  var grid = $("grid"), catH = $("cat-h"), localWrap = $("local-wrap"), localEl = $("local");
  var searchTimer = null, searchCtl = null, searchSeq = 0, lastQ = "";
  var LOCAL_MAX = 3;

  function setStatus(text, kind) {
    statusEl.textContent = "";
    statusEl.className = "status" + (kind === "bad" ? " bad" : "");
    if (kind === "busy") statusEl.appendChild(el("span", "spin"));
    if (text) statusEl.appendChild(el("span", null, text));
  }
  function idle() {
    setStatus("Skriv minst to bokstaver. Treff i køen vises med en gang, Qobuz bruker et par sekunder.");
  }

  function renderLocal() {
    var q = searchQ.value.trim();
    localEl.textContent = "";
    var ws = words(q);
    if (q.length < 2 || !ws.length) { localWrap.hidden = true; return; }
    var found = ordered().filter(function (c) { return !gone[c.uri] && hits(c.artist + " " + c.title, ws); });
    localWrap.hidden = !found.length;
    if (!found.length) return;
    $("local-h").textContent = "Allerede i køen (" + found.length + ")";
    found.slice(0, LOCAL_MAX).forEach(function (c) {
      var row = el("div", "mini");
      row.appendChild(art(c, "art"));
      var meta = el("div", "meta");
      meta.appendChild(el("div", "artist", c.artist));
      meta.appendChild(el("div", "sub", c.title + (c.year ? " · " + c.year : "")));
      row.appendChild(meta);
      var go = button("btn", "Vis");
      go.addEventListener("click", function () { jumpTo(c.uri, q); });
      row.appendChild(go);
      localEl.appendChild(row);
    });
    if (found.length > LOCAL_MAX) {
      var all = button("btn more-btn", "Vis alle " + found.length + " i køen");
      all.addEventListener("click", function () { jumpTo(null, q); });
      localEl.appendChild(all);
    }
  }

  /** From a local match to its row in Kø, filtered to the same words and opened. */
  function jumpTo(uri, q) {
    filterIn.value = q;
    filterWords = words(q);
    filterKind = "all";
    scrollAt.queue = 0;
    show("queue", false);
    applyView();
    if (uri && rows[uri]) {
      setCur(uri);
      if (openUri !== uri) toggle(rows[uri]);
    }
  }

  var STATUS_BTN = {
    crate: "✓ I bunken", approved: "✓ Godkjent", pending: "✓ I køen"
  };

  /** One honest button per hit, from where the release already stands. */
  function paintHit(card, btn, r) {
    var s = r.status || null;
    // Blocked wins over everything: the record is hidden from both children whatever its
    // status, and the only useful button is the undo (plan §5.8, P6).
    if (r.blocked && r.blocked.length) {
      card.className = "hit in";
      btn.className = "btn";
      btn.disabled = false;
      btn.textContent = r.blocked[0].kind === "artist" ? "Opphev blokkering av artisten" : "Opphev blokkering";
      return;
    }
    card.className = "hit" + (s && s !== "rejected" ? " in" : "");
    if (STATUS_BTN[s]) {
      btn.className = "btn state" + (s === "crate" ? " crate" : "");
      btn.textContent = STATUS_BTN[s];
      btn.disabled = true;
      return;
    }
    btn.className = "btn yes";
    btn.disabled = false;
    btn.textContent = s === "rejected" ? "Legg til igjen" : "Legg til i køen";
  }

  function hitCard(r) {
    var card = el("div", "hit");
    var cover = art(r, "cover", true);
    card.appendChild(cover);
    card.appendChild(el("div", "artist", r.artist || "—"));
    card.appendChild(el("div", "sub", r.title + (r.year ? " · " + r.year : "")));
    var chips = el("div", "chips");
    var blockedChip = el("span", "chip blocked", "blokkert");
    if (r.blocked && r.blocked.length) chips.appendChild(blockedChip);
    if (r.explicit === true) chips.appendChild(el("span", "chip explicit", "eksplisitt"));
    if (r.status === "rejected") chips.appendChild(el("span", "chip", "avvist før"));
    else if (!r.status && r.known) chips.appendChild(el("span", "chip unknown", "kjent fra før"));
    if (chips.childNodes.length) card.appendChild(chips);
    card.appendChild(el("div", "spacer"));
    var btn = button("btn");
    paintHit(card, btn, r);
    btn.addEventListener("click", function () {
      if (r.blocked && r.blocked.length) {
        // Every block that hides it, artist first: lifting only the album block under an
        // artist block would leave the record exactly as hidden as before.
        var lifting = r.blocked.slice();
        btn.disabled = true;
        btn.textContent = "Opphever…";
        lifting.reduce(function (p, b) {
          return p.then(function () { return post("/api/blocks/remove", { kind: b.kind, key: b.key }); });
        }, Promise.resolve()).then(function () {
          r.blocked = [];
          if (blockedChip.parentNode) blockedChip.parentNode.removeChild(blockedChip);
          paintHit(card, btn, r);
          toast("Ikke blokkert lenger: " + (lifting[0].kind === "artist" ? (r.artist || "—") : pair(r.artist, r.title)), { ms: 3500 });
          refresh();
        }).catch(function (e) {
          paintHit(card, btn, r);
          showError(e.message);
        });
        return;
      }
      btn.disabled = true;
      btn.textContent = "Legger til…";
      post("/api/review/request", {
        uri: r.uri, provider: r.provider, itemId: r.itemId, artist: r.artist,
        title: r.title, year: r.year, explicit: r.explicit, coverProxyId: r.coverProxyId
      }).then(function () {
        r.status = "pending";
        paintHit(card, btn, r);
        toast("Lagt i køen: " + pair(r.artist, r.title), { ms: 3500 });
        refresh();
      }).catch(function (e) {
        paintHit(card, btn, r);
        showError(e.message);
      });
    });
    card.appendChild(btn);
    return card;
  }

  function runSearch(q) {
    clearTimeout(searchTimer);
    if (searchCtl) { try { searchCtl.abort(); } catch (e) { /* already done */ } }
    searchCtl = typeof AbortController === "function" ? new AbortController() : null;
    var seq = ++searchSeq;
    lastQ = q;
    catH.hidden = false;
    grid.classList.add("busy");
    setStatus("Søker i Qobuz etter «" + q + "»…", "busy");
    getJSON("/api/review/search?q=" + encodeURIComponent(q), searchCtl ? searchCtl.signal : undefined)
      .then(function (out) {
        if (seq !== searchSeq) return;
        grid.classList.remove("busy");
        grid.textContent = "";
        if (out.error) { setStatus("Søket feilet: " + out.error, "bad"); return; }
        var res = out.results || [];
        if (!res.length) { setStatus("Ingen treff i Qobuz for «" + q + "»."); return; }
        setStatus(res.length + " treff for «" + q + "»");
        res.forEach(function (r) { grid.appendChild(hitCard(r)); });
      }).catch(function (e) {
        if (seq !== searchSeq || (e && e.name === "AbortError")) return;
        grid.classList.remove("busy");
        setStatus("Ingen kontakt med serveren: " + e.message, "bad");
      });
  }

  function onSearchInput(now) {
    var q = searchQ.value.trim();
    renderLocal();
    clearTimeout(searchTimer);
    if (!q || (q.length < 2 && !now)) {
      if (searchCtl) { try { searchCtl.abort(); } catch (e) { /* already done */ } }
      searchSeq++;
      lastQ = "";
      grid.textContent = "";
      grid.classList.remove("busy");
      catH.hidden = true;
      idle();
      return;
    }
    if (now) { runSearch(q); return; }
    if (q === lastQ) return;
    searchTimer = setTimeout(function () { runSearch(q); }, 400);
  }

  searchQ.addEventListener("input", function () { onSearchInput(false); });
  searchForm.addEventListener("submit", function (ev) {
    ev.preventDefault();
    onSearchInput(true);
    // On a phone, Enter means "show me": put the keyboard away so the results are visible.
    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) searchQ.blur();
  });
  idle();

  /* ── Bunken ───────────────────────────────────────────────────────
   * The parent's view of his grid, for the one thing the queue cannot do: take a record back
   * OUT. Both directions keep the permanent position — a withdrawn slot is an empty tile, and
   * putting it back fills that same tile — so this is an undo-able button and a toast, not a
   * confirm dialog. A dialog would guard something that is not dangerous.
   *
   * Rebuilt from the model on filter and sort, which is cheap at a few hundred rows and cannot
   * jump: a change of filter is the parent asking for a different list. A decision is the same
   * fade as the queue, and a background refresh that finds nothing new touches nothing.
   */
  var crateListEl = $("crate-list"), crateEmpty = $("crate-empty"), crateFilter = $("crate-filter");
  var crateOutWrap = $("crate-out-wrap"), crateOutEl = $("crate-out"), crateCountEl = $("tab-crate-count");
  var CRATE_SORT_KEY = "platebunken.admin.crateSort";
  var crateAlbums = null, crateWords = [], crateSig = "", crateBusy = {}, crateDirty = false;
  var crateSort = getS(CRATE_SORT_KEY) || "az";
  var crateChips = Array.prototype.slice.call(document.querySelectorAll(".fchip[data-csort]"));

  function nameKey(a) { return fold((a.artist || "") + " " + a.title); }
  function byName(a, b) {
    var x = nameKey(a), y = nameKey(b);
    try { return x.localeCompare(y, "nb"); } catch (e) { return x < y ? -1 : x > y ? 1 : 0; }
  }
  function busyCount() { return Object.keys(crateBusy).length; }

  function loadCrate() {
    var asked = scope;
    getJSON(forScope("/api/review/crate")).then(function (out) {
      if (asked !== scope) return;
      var list = out.albums || [];
      var sig = list.map(function (a) { return a.uri + "|" + (a.withdrawnAt ? 1 : 0) + "|" + a.plays; }).join(",");
      if (crateAlbums && sig === crateSig) return;
      crateSig = sig;
      crateAlbums = list;
      // Never redraw under a row that is mid-fade; the decision's own callback asks again.
      if (busyCount()) { crateDirty = true; return; }
      renderCrate();
    }).catch(function (e) {
      if (crateAlbums) { showError("Kunne ikke hente bunken: " + e.message); return; }
      crateEmpty.hidden = false;
      crateEmpty.textContent = "";
      crateEmpty.appendChild(el("p", "empty", "Kunne ikke hente bunken: " + e.message));
    });
  }

  function playLine(a) {
    if (!a.plays) return "aldri spilt";
    return "spilt " + a.plays + (a.plays === 1 ? " gang" : " ganger") +
      (a.lastPlayed ? " · sist " + shortDate(a.lastPlayed) : "");
  }

  function crateRow(a, out) {
    var row = el("div", "mini crow");
    row.appendChild(art(a, "art"));
    var meta = el("div", "meta");
    meta.appendChild(el("div", "artist", a.artist || "—"));
    meta.appendChild(el("div", "sub", a.title + (a.year ? " · " + a.year : "")));
    meta.appendChild(el("div", "plays" + (!out && !a.plays ? " never" : ""),
      out ? "tatt ut " + shortDate(a.withdrawnAt) + " · " + playLine(a) : playLine(a)));
    row.appendChild(meta);
    var b = button("btn", out ? "Sett tilbake" : "Ta ut");
    b.setAttribute("aria-label", (out ? "Sett tilbake: " : "Ta ut: ") + pair(a.artist, a.title));
    b.addEventListener("click", function () { setInCrate(a, !!out, row); });
    row.appendChild(b);
    return row;
  }

  /*
   * "Som skjermen hans": every slot in position order, the way his crate lays them out, a
   * taken-out slot an empty dashed tile that keeps its number. The list is for finding a
   * record by name; this is for seeing what he sees. A tap offers the one action that fits.
   */
  var CRATE_VIEW_KEY = "platebunken.admin.crateView";
  var crateView = getS(CRATE_VIEW_KEY) || "grid";
  var crateGridEl = $("crate-grid");
  function paintCrateCopy() {
    $("crate-view-grid").textContent = "Som skjermen " + hns();
    $("crate-lede").textContent = herScope()
      ? "Platene hun har satt på veggen sin. «Ta ut» tar en plate ned — den forsvinner fra skjermen hennes innen et halvt minutt. Plassen holdes av, så «Sett tilbake» legger den på samme sted igjen."
      : "Platene på skjermen hans. «Ta ut» fjerner en plate fra bunken — den forsvinner fra skjermen hans innen et halvt minutt, eller neste gang han trykker. Plassen holdes av, så «Sett tilbake» legger den på nøyaktig samme sted igjen.";
  }
  function paintCrateView() {
    paintCrateCopy();
    Array.prototype.forEach.call($("crate-view").children, function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-view") === crateView ? "true" : "false");
    });
    $("crate-grid-wrap").hidden = crateView !== "grid";
    $("crate-list-wrap").hidden = crateView === "grid";
  }
  Array.prototype.forEach.call($("crate-view").children, function (b) {
    b.addEventListener("click", function () {
      crateView = b.getAttribute("data-view");
      setS(CRATE_VIEW_KEY, crateView);
      paintCrateView();
    });
  });
  paintCrateView();

  function renderCrateGrid() {
    crateGridEl.textContent = "";
    var slots = crateAlbums.slice().sort(function (a, b) { return a.position - b.position; });
    slots.forEach(function (a) {
      var out = !!a.withdrawnAt;
      var tile = button("slot" + (out ? " out" : "") + (!out && !a.plays ? " never" : ""));
      tile.appendChild(out ? el("div", "art none", "") : art(a, "art"));
      tile.appendChild(el("b", null, String(a.position)));
      tile.setAttribute("aria-label", "Plass " + a.position + ": " + pair(a.artist, a.title) + (out ? ", tatt ut" : ", " + playLine(a)));
      tile.title = pair(a.artist, a.title);
      tile.addEventListener("click", function () {
        toast("Plass " + a.position + ": " + pair(a.artist, a.title) + (out ? " (tatt ut)" : " · " + playLine(a)), {
          action: out ? "Sett tilbake" : "Ta ut", ms: 7000,
          onAction: function () { setInCrate(a, out, null); }
        });
      });
      crateGridEl.appendChild(tile);
    });
    if (!slots.length) crateGridEl.appendChild(el("p", "empty", herScope()
      ? "Ingen plater på veggen ennå. Hun setter dem opp selv, fra søk på veggen."
      : "Bunken er tom. Godkjente plater kommer hit én om morgenen."));
  }

  function renderCrate() {
    if (!crateAlbums) return;
    var live = [], gone = [];
    crateAlbums.forEach(function (a) { (a.withdrawnAt ? gone : live).push(a); });
    crateCountEl.textContent = " " + live.length;
    renderCrateGrid();

    var text = live.filter(function (a) { return !crateWords.length || hits(a.artist + " " + a.title, crateWords); });
    var never = text.filter(function (a) { return !a.plays; });
    var counts = { az: text.length, most: text.length, never: never.length };
    crateChips.forEach(function (c) {
      var k = c.getAttribute("data-csort");
      c.setAttribute("aria-pressed", k === crateSort ? "true" : "false");
      c.querySelector(".n").textContent = " " + counts[k];
    });

    var shown = (crateSort === "never" ? never : text).slice();
    shown.sort(crateSort === "most"
      ? function (a, b) { return (b.plays - a.plays) || byName(a, b); }
      : byName);
    crateListEl.textContent = "";
    shown.forEach(function (a) { crateListEl.appendChild(crateRow(a, false)); });

    crateEmpty.textContent = "";
    crateEmpty.hidden = shown.length > 0;
    if (!shown.length) {
      var p = el("p", "empty");
      if (!live.length) {
        p.appendChild(el("b", null, "Bunken er tom"));
        p.appendChild(document.createTextNode(herScope()
          ? "Ingen plater på veggen ennå. Hun setter dem opp selv, fra søk på veggen."
          : "Ingen plater er sluppet ennå. Godkjente plater kommer hit én om morgenen."));
      } else if (crateSort === "never" && !crateWords.length) {
        p.appendChild(el("b", null, "Alt er spilt"));
        p.appendChild(document.createTextNode((herScope() ? "Hun" : "Han") + " har spilt hver eneste plate minst én gang."));
      } else {
        p.appendChild(el("b", null, "Ingen treff"));
        p.appendChild(document.createTextNode("Ingen plater i bunken passer «" + crateFilter.value.trim() + "»."));
      }
      crateEmpty.appendChild(p);
    }

    gone.sort(byName);
    crateOutWrap.hidden = !gone.length;
    $("crate-out-sum").textContent = "Tatt ut (" + gone.length + ")";
    crateOutEl.textContent = "";
    gone.forEach(function (a) { crateOutEl.appendChild(crateRow(a, true)); });
  }

  /**
   * Out or back, optimistically: the row fades where it stands, and the server's answer
   * either confirms it or brings the row back with the reason. Taking out offers the undo in
   * the toast, the same way a ✗ in the queue does.
   */
  function setInCrate(a, inCrate, row) {
    if (crateBusy[a.uri]) return;
    crateBusy[a.uri] = true;
    if (row) {
      row.classList.add("gone");
      setTimeout(function () { if (row.classList.contains("gone")) row.classList.add("out"); }, 190);
    }
    post(forScope("/api/review/crate"), { uri: a.uri, inCrate: inCrate }).then(function () {
      delete crateBusy[a.uri];
      a.withdrawnAt = inCrate ? null : new Date().toISOString();
      crateDirty = false;
      renderCrate();
      if (inCrate) {
        toast("Satt tilbake: " + pair(a.artist, a.title) + ", på samme plass som før.", { ms: 3500 });
      } else {
        toast("Tatt ut: " + pair(a.artist, a.title) + ". Borte fra skjermen " + hns() + " innen et halvt minutt.", {
          action: "Angre", ms: 6000, onAction: function () { setInCrate(a, true, null); }
        });
      }
      loadCrate();
    }).catch(function (e) {
      delete crateBusy[a.uri];
      if (row) row.classList.remove("gone", "out");
      if (crateDirty && !busyCount()) { crateDirty = false; renderCrate(); }
      showError(e.message);
    });
  }

  function findInCrate(title) {
    crateView = "list"; setS(CRATE_VIEW_KEY, crateView);
    crateFilter.value = title; crateWords = words(title);
    paintCrateView(); renderCrate();
  }
  crateFilter.addEventListener("input", function () {
    crateWords = words(crateFilter.value);
    renderCrate();
  });
  crateFilter.addEventListener("keydown", function (ev) { if (ev.key === "Enter") crateFilter.blur(); });
  crateChips.forEach(function (c) {
    c.addEventListener("click", function () {
      crateSort = c.getAttribute("data-csort");
      setS(CRATE_SORT_KEY, crateSort);
      renderCrate();
    });
  });

  /* ── Statistikk ───────────────────────────────────────────────────
   * Read-only, from /api/stats, drawn with divs whose heights are percentages. The window
   * changes the rankings and the discovery list; the 30-day strip is always the month.
   */
  var STATS_KEY = "platebunken.admin.days";
  var statsDays = Number(getS(STATS_KEY) || 30);
  if ([7, 30, 0].indexOf(statsDays) < 0) statsDays = 30;
  var statsBody = $("stats-body");
  var statsSeq = 0;
  var statsCache = {};
  var winBtns = Array.prototype.slice.call(document.querySelectorAll("#win button"));
  var FIRST_MAX = 12;

  function paintWin() {
    winBtns.forEach(function (b) {
      b.setAttribute("aria-pressed", Number(b.getAttribute("data-days")) === statsDays ? "true" : "false");
    });
  }
  winBtns.forEach(function (b) {
    b.addEventListener("click", function () {
      statsDays = Number(b.getAttribute("data-days"));
      setS(STATS_KEY, String(statsDays));
      loadStats();
    });
  });

  function loadStats() {
    paintWin();
    var days = statsDays, seq = ++statsSeq;
    // Draw what we had at once, then replace it: switching windows should not blink to "Laster".
    if (statsCache[days]) renderStats(statsCache[days]);
    var asked = scope;
    getJSON(forScope("/api/stats?days=" + days)).then(function (s) {
      if (asked !== scope) return;
      statsCache[days] = s;
      if (seq === statsSeq) renderStats(s);
    }).catch(function (e) {
      if (seq !== statsSeq) return;
      if (!statsCache[days]) {
        statsBody.textContent = "";
        statsBody.appendChild(el("p", "empty", "Kunne ikke hente tallene: " + e.message));
      }
    });
  }

  function windowWord(days) {
    return days === 7 ? "siste 7 dager" : days === 30 ? "siste 30 dager" : "totalt";
  }
  function plays(n) { return n === 1 ? "1 avspilling" : n + " avspillinger"; }

  function tile(value, label, extra) {
    var t = el("div", "tile" + (extra && extra.hero ? " hero" : ""));
    var v = el("div", "v", value);
    if (extra && extra.small) v.appendChild(el("small", null, extra.small));
    t.appendChild(v);
    t.appendChild(el("div", "l", label));
    if (extra && extra.meter !== undefined) {
      var m = el("div", "meter"), i = el("i");
      i.style.width = Math.round(Math.max(0, Math.min(1, extra.meter)) * 100) + "%";
      m.appendChild(i);
      t.appendChild(m);
    }
    return t;
  }

  /** A row of columns. Zero is drawn as a hairline, so a quiet day reads as quiet, not missing. */
  function columns(values, labelFor, nowIndex, extra) {
    var max = 0;
    values.forEach(function (v) { if (v > max) max = v; });
    var cols = el("div", "cols");
    cols.setAttribute("role", "img");
    values.forEach(function (v, i) {
      var b = el("i", v ? (i === nowIndex ? "now" : "") : "zero");
      b.style.height = (v && max ? Math.max(4, Math.round(v / max * 100)) : 2) + (v ? "%" : "px");
      b.title = labelFor(i) + ": " + plays(v) + (extra ? extra(i) : "");
      cols.appendChild(b);
    });
    return { node: cols, max: max };
  }

  function dayLabel(day) {
    var p = String(day).split("-");
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    try { return d.toLocaleDateString("nb-NO", { weekday: "short", day: "numeric", month: "short" }); }
    catch (e) { return day; }
  }

  function section(title, node) {
    var wrap = el("section");
    wrap.appendChild(el("h2", null, title));
    wrap.appendChild(node);
    return wrap;
  }

  function quiet(text) { return el("p", "dim", text); }

  function rankRow(cover, top, bottom, count, max, withArt) {
    var row = el("div", "rank" + (withArt ? "" : " noart"));
    if (withArt) row.appendChild(art(cover, "art"));
    var t = el("div", "t");
    t.appendChild(top);
    if (bottom) t.appendChild(bottom);
    var bar = el("div", "track-bar"), i = el("i");
    i.style.width = (max ? Math.round(count / max * 100) : 0) + "%";
    bar.appendChild(i);
    t.appendChild(bar);
    row.appendChild(t);
    row.appendChild(el("div", "c", count));
    return row;
  }

  var FIRST_SOURCE = { seed: ["fra deg", ""], request: ["ønsket", "req"], similar: ["oppdaget", "found"], chart: ["oppdaget", "found"] };

  /** "42 min", "3 t 12 min", "2 t". Seconds in, rounded to the minute — nobody needs seconds here. */
  function duration(sec) {
    var m = Math.round((sec || 0) / 60);
    if (sec > 0 && m === 0) return "under 1 min";
    if (m < 60) return m + " min";
    var h = Math.floor(m / 60), r = m % 60;
    return h + " t" + (r ? " " + r + " min" : "");
  }

  /**
   * What he chose against what kept playing after he chose it. The play log only ever counted
   * the first half; this is the first number that shows how much of his listening is the
   * record running on, which is the honest context for every ranking below it.
   */
  function listeningSplit(listening, w) {
    var box = el("div", "chart");
    box.style.marginTop = "8px";
    if (!listening || !listening.since) {
      box.appendChild(el("p", "since", "Lyttetid telles fra denne versjonen og framover — ingenting registrert ennå."));
      box.lastChild.style.margin = "0";
      return box;
    }
    var chosen = listening.chosenSec || 0, auto = listening.autoSec || 0, total = chosen + auto;
    var cap = el("div", "chart-cap");
    cap.appendChild(el("span", null, "Valgt selv eller spilte videre · " + w));
    cap.appendChild(el("span", null, duration(total)));
    box.appendChild(cap);
    if (total > 0) {
      var pc = Math.round(chosen / total * 100);
      var bar = el("div", "split");
      bar.setAttribute("role", "img");
      bar.setAttribute("aria-label", "valgt selv " + pc + " %, spilte videre " + (100 - pc) + " %");
      var a = el("i", "chosen"), b = el("i", "auto");
      a.style.width = pc + "%";
      b.style.width = (100 - pc) + "%";
      bar.appendChild(a);
      bar.appendChild(b);
      box.appendChild(bar);
      var leg = el("div", "legend");
      var l1 = el("span"), s1 = el("i", "swatch chosen");
      s1.style.background = "var(--acc)";
      l1.appendChild(s1);
      l1.appendChild(el("b", null, "valgt selv " + pc + " %"));
      var l2 = el("span"), s2 = el("i", "swatch");
      s2.style.background = "var(--bar)";
      l2.appendChild(s2);
      l2.appendChild(document.createTextNode("spilte videre " + (100 - pc) + " %"));
      leg.appendChild(l1);
      leg.appendChild(l2);
      box.appendChild(leg);
    } else {
      box.appendChild(el("p", "dim", "Ingen lyttetid i denne perioden."));
    }
    box.appendChild(el("p", "since", "Lyttetid telles fra " + longDate(listening.since) + "."));
    return box;
  }

  function longDate(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "nylig";
    try { return d.toLocaleDateString("nb-NO", { day: "numeric", month: "long", year: "numeric" }); }
    catch (e) { return d.getDate() + "." + (d.getMonth() + 1) + "." + d.getFullYear(); }
  }

  /* ── Trenger noe deg? ──────────────────────────────────────────────
   * The first line of the page, on every tab: does anything need the parent? Two questions make it:
   * /api/review/needs (needs.ts: what waits, the music check, the disk, bedtime) and
   * /api/device/report (the laptops). On a child's first tab what it is about is open under it; on the
   * others it is a tap away. Each line leads to the place where it is handled. Only what is true now,
   * so it asks again every minute while somebody looks, and it says that nothing does only when both have answered.
   */
  var sumOpen = true, needs = null, needsFailed = false, kiosksNow = null, kiosksFailed = false, pageFrom = null, sumTimer = null;
  var SUM_MS = 60000, LAPTOP_QUIET_S = 5 * 60, REPORT_QUIET_MIN = 40, PAGE_AWAY_S = 2 * 3600, STARTED_S = 20 * 60, KIOSK_KEPT_MS = 14 * 864e5;
  var KIOSKS_KEY = "pb.admin.kiosks";
  function followSum() {
    clearTimeout(sumTimer);
    if (app.hidden || document.hidden) return;
    loadNeeds(); loadHealth();
    sumTimer = setTimeout(followSum, SUM_MS);
  }
  function loadNeeds() {
    return getJSON("/api/review/needs").then(function (n) {
      if (!n || !n.ok) throw new Error((n && n.error) || "HTTP");
      needs = n; needsFailed = false;
      if (pageFrom === null) pageFrom = n.version;
    }).catch(function () { needsFailed = true; }).then(paintSum);
  }
  /** "bunken hans", "Navnets vegg". */
  function whose(id) {
    if (id === defaultId) return "bunken hans";
    var p = allProfiles.filter(function (x) { return x.id === id; })[0];
    return ((p && p.label) || id) + "s vegg";
  }
  function big(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function agoWords(sec) {
    return sec < 90 ? "nå nettopp" : "for " + (sec < 5400 ? Math.round(sec / 60) + " min" : sec < 172800 ? Math.round(sec / 3600) + " t" : Math.round(sec / 86400) + " dager") + " siden";
  }
  /** To the place itself: the child, the tab and the card. The cards fill after the tab is shown, so it follows for a moment, unless a hand takes over. */
  function goTo(id, tab, at) {
    setScope(id);
    show(tab, false);
    var n = 0, there = false, stop = false, hand = function () { stop = true; };
    ["wheel", "touchstart", "keydown"].forEach(function (e) { window.addEventListener(e, hand, { once: true, passive: true }); });
    (function follow() {
      var node = $(at);
      if (stop) return;
      if (node && node.offsetParent) {
        node.scrollIntoView({ block: "start" });
        if (!there) { there = true; node.setAttribute("tabindex", "-1"); node.focus({ preventScroll: true }); }
      }
      if (++n < 12) setTimeout(follow, 150);
    })();
  }
  function openKiosks(open) {
    healthPanel.hidden = !open;
    healthBtn.setAttribute("aria-expanded", open ? "true" : "false");
  }
  /** The kiosk's own lines, with its buttons under them; the whole panel when it has none. */
  function toKiosk(name) {
    return function () {
      openKiosks(true);
      var box = healthPanel.querySelector('[data-kiosk="' + name + '"]') || healthPanel;
      box.setAttribute("tabindex", "-1");
      box.scrollIntoView({ block: "start" });
      box.focus({ preventScroll: true });
    };
  }

  /** The laptops this phone has seen the last two weeks: one that is off when the server starts is in no answer at all. */
  function knownKiosks(list) {
    var known = {};
    try { known = JSON.parse(localStorage.getItem(KIOSKS_KEY) || "{}") || {}; } catch (e) { /* storage blocked */ }
    list.forEach(function (m) { if (m.kiosk) known[m.profile || defaultId] = { name: m.kiosk, at: Date.now() }; });
    try { localStorage.setItem(KIOSKS_KEY, JSON.stringify(known)); } catch (e) { /* storage blocked */ }
    return Object.keys(known).filter(function (id) {
      return Date.now() - known[id].at < KIOSK_KEPT_MS && !list.some(function (m) { return m.kiosk === known[id].name || (m.profile || defaultId) === id; });
    }).map(function (id) { return { profile: id, kiosk: known[id].name }; });
  }
  /** Seconds since a laptop was heard, when that is too long; else 0. */
  function quietFor(m) {
    if (m.heardSec === null || m.heardSec === undefined) return m.ageMin > REPORT_QUIET_MIN ? m.ageMin * 60 : 0;
    return m.heardSec > LAPTOP_QUIET_S ? m.heardSec : 0;
  }
  /** Something is being done about it already: asked for, or taken in the last three minutes. */
  function underWay(m) {
    var c = m.command;
    return !!c && c.command !== "wake" && (c.state === "waiting" || (c.state === "taken" && Date.now() - c.takenAt < 180000));
  }
  function kioskNeeds(list) {
    var out = [];
    list.forEach(function (m) {
      var name = m.kiosk || "Ukjent kiosk", of = m.kiosk && m.profileLabel ? " (" + whose(m.profile || defaultId) + ")" : "", quiet = quietFor(m), b = m.battery, to = toKiosk(m.kiosk);
      if (quiet) { out.push({ level: "bad", text: name + of + " er stille.", more: "Sist hørt " + agoWords(quiet) + ". Er laptopen på?", go: to }); return; }
      if (b && b.status === "Discharging" && b.level < 30) out.push({ level: "bad", text: name + of + " går på batteri: " + b.level + " %.", more: "Sitter laderen i?", go: to });
      if (!m.page || underWay(m)) return;
      // The laptop may be on another site for a good reason (homework, a film), so this waits before it asks for anybody.
      if (!m.page.answers) {
        if (m.page.ageSec === null || m.page.ageSec > PAGE_AWAY_S) out.push({ level: "warn", text: name + of + " viser ikke Platebunken, eller svarer ikke.",
          more: m.page.ageSec === null ? "Ikke siden serveren startet." : "Sist " + agoWords(m.page.ageSec) + ".", go: to });
      } else if (m.page.old) out.push({ level: "warn", text: name + of + " viser en side fra før siste oppdatering.", more: "Last siden på nytt når det passer.", go: to });
    });
    // Asked every time, so that they are remembered; told only once the server has had time to hear them.
    var gone = knownKiosks(list);
    if (needs && needs.upSec > STARTED_S) gone.forEach(function (k) {
      out.push({ level: "bad", text: k.kiosk + " (" + whose(k.profile) + ") er stille.", more: "Ikke hørt siden serveren startet " + agoWords(needs.upSec) + ". Er laptopen på?", go: toKiosk("") });
    });
    return out;
  }
  function musicNeeds() {
    var out = [], records = {}, m = needs.music;
    if (!m) return out;
    // The check runs every half hour: the time tells how old its word is.
    var at = " Sjekket kl. " + clock(m.at) + ".";
    m.troubles.forEach(function (x) {
      var to = function (tab, id) { return function () { goTo(x.profile, tab, id); }; };
      if (x.kind === "ma") out.push({ level: "bad", text: "Music Assistant svarer ikke.", more: "Da starter ingen plater. Se etter på serveren." + at });
      else if (x.kind === "speaker" && x.unheard) out.push({ level: "bad", text: "Høyttaleren til " + whose(x.profile) + " er borte.", more: "Er laptopen på? Hvis ikke, slå den på. Er den på, velg høyttaleren på nytt i Oppsett." + at, go: to("setup", "kset") });
      else if (x.kind === "speaker") out.push({ level: "bad", text: x.gone ? "Høyttaleren til " + whose(x.profile) + " finnes ikke lenger." : big(whose(x.profile)) + " har ingen høyttaler.", more: "Velg en i Oppsett." + at, go: to("setup", "kset") });
      else if (x.kind === "chime") out.push({ level: "bad", text: "Vekkerklokka får ikke spilt klokkespillet sitt.", more: "SERVER_URL på serveren må være adressen Music Assistant når den på." + at, go: to("setup", "alarm-box") });
      else if (x.kind === "ring" && x.heard === "late") out.push({ level: "warn", text: "Vekkerklokka ringte for sent sist.", more: "Music Assistant svarte ikke med en gang.", go: to("setup", "alarm-box") });
      else if (x.kind === "ring" && x.heard === "trying") out.push({ level: "bad", text: "Vekkerklokka ringer nå, men uten lyd.", more: "Music Assistant svarer ikke. Den prøver igjen hele tida.", go: to("setup", "alarm-box") });
      else if (x.kind === "ring") out.push(x.heard ? { level: "warn", text: "Vekkerklokka ringte, men ikke med klokkespillet.", more: x.heard === "station" ? "En radiokanal spilte i stedet." : "Musikken som alt sto på, fortsatte.", go: to("setup", "alarm-box") }
        : { level: "bad", text: "Vekkerklokka ga ingen lyd sist.", more: "Sjekk høyttaleren.", go: to("setup", "alarm-box") });
      else if (x.kind === "record") (records[x.profile] = records[x.profile] || []).push(x);
      else out.push({ level: "warn", text: "Musikksjekken fant noe den ikke kjenner.", more: x.text });
    });
    Object.keys(records).forEach(function (id) {
      var r = records[id], n = r.length - 1;
      out.push({ level: "bad", text: "«" + r[0].title + "»" + (n ? " og " + n + (n === 1 ? " plate til" : " plater til") : "") + " i " + whose(id) + " starter kanskje ikke.",
        more: "Music Assistant finner ikke sangene." + (n ? " Når det er flere, er det helst Music Assistant det er noe med." : "") + at,
        go: function () { goTo(id, "crate", "crate-view"); findInCrate(r[0].title); } });
    });
    return out;
  }
  function needLines() {
    var out = [], n = needs;
    if (kiosksNow) out = kioskNeeds(kiosksNow);
    if (n) {
      out = out.concat(musicNeeds());
      if (n.disk) out.push({ level: "bad", text: "Serverens disk er snart full: " + (n.disk.freeBytes / 1e9).toFixed(1).replace(".", ",") + " GB igjen.", more: "Blir den helt full, stopper begge kioskene." + (videoProfile ? " Slett videoer dere ikke trenger." : ""),
        go: videoProfile ? function () { goTo(videoProfile, "videos", "vid-list-h"); } : null });
      if (pageFrom && n.version !== pageFrom) out.push({ level: "warn", text: "Denne siden er fra før siste oppdatering.", more: "Trykk for å laste den på nytt.", go: function () { location.reload(); } });
      // Only the flagged ones: the queue always holds some hundreds of suggestions, and a page that never says all is well says nothing.
      var flagged = loadedOnce ? pending.filter(function (c) { return !gone[c.uri] && c.flags && c.flags.length; }).length : n.queue.flagged;
      if (flagged) out.push({ level: "wait", text: flagged === 1 ? "1 merket plate venter på ja eller nei." : flagged + " merkede plater venter på ja eller nei.", go: toQueue });
      if (n.videos && videoProfile) out.push({ level: "wait", text: n.videos === 1 ? "1 video venter på godkjenning." : n.videos + " videoer venter på godkjenning.", go: function () { goTo(videoProfile, "videos", "vid-wait-h"); } });
      n.asked.forEach(function (a) {
        out.push({ level: "wait", text: a.text, more: a.n > 1 ? "Og " + (a.n - 1) + " til fra " + whose(a.profile) + "." : "Fra " + whose(a.profile) + ".", go: function () { goTo(a.profile, "chat", "chat-todos"); } });
      });
    }
    var rank = { bad: 0, warn: 1, wait: 2 };
    return out.map(function (x, i) { return [x, i]; }).sort(function (a, b) { return rank[a[0].level] - rank[b[0].level] || a[1] - b[1]; }).map(function (x) { return x[0]; });
  }
  function toQueue() { goTo(defaultId || scope, "queue", "filters"); }
  function bedWords(b) {
    var name = big(whose(b.profile)), at = function (t) { return t.replace(/:00$/, ""); };
    if (b.tonight === "asleep") return name + " sover til " + at(b.until);
    if (b.tonight === "tonight") return name + " sover fra " + at(b.from);
    if (b.tonight === "none") return name + ": ingen leggetid";
    var d = new Date(b.starts + "T12:00:00");
    return name + " fri til " + d.toLocaleDateString("nb-NO", { day: "numeric", month: "short" });
  }
  var sumSig = "", bedSig = "";
  function paintSum() {
    var what = $("sum-what"), box = $("sum-lines"), bed = $("sum-bed");
    if (!needs && !needsFailed && !kiosksNow && !kiosksFailed) return;
    var lines = needLines(), missing = needsFailed || kiosksFailed, waiting = !missing && (!needs || !kiosksNow);
    var text = lines.length ? (lines.length === 1 ? "1 ting trenger deg" : lines.length + " ting trenger deg") + (missing ? ", kanskje flere" : "")
      : missing ? "Fikk ikke spurt serveren om alt. Prøver igjen." : waiting ? "Ser etter …" : "Ingenting trenger deg nå.";
    // It is read aloud when it changes, so it is only written when it does.
    if ($("sum-text").textContent !== text) $("sum-text").textContent = text;
    what.setAttribute("data-level", lines.length ? lines[0].level : missing || waiting ? "" : "ok");
    what.disabled = !lines.length;
    what.setAttribute("aria-expanded", lines.length && sumOpen ? "true" : "false");
    box.hidden = !lines.length || !sumOpen;
    bed.hidden = !needs || !sumOpen;
    var sig = lines.map(function (l) { return [l.level, l.text, l.more, !!l.go].join("|"); }).join("\\n");
    if (sig !== sumSig) {
      sumSig = sig;
      box.textContent = "";
      lines.forEach(function (l, i) {
        var item = el("div"); item.setAttribute("role", "listitem");
        var row = l.go ? button("sum-line") : el("div", "sum-line"), words = el("span", null, l.text);
        row.setAttribute("data-level", l.level);
        row.appendChild(el("i"));
        if (l.more) words.appendChild(el("small", null, l.more));
        row.appendChild(words);
        if (l.go) {
          var arrow = el("b", null, "›"); arrow.setAttribute("aria-hidden", "true"); row.appendChild(arrow);
          // The line may have been drawn a while ago: what it leads to is asked for now.
          row.addEventListener("click", function () { var now = needLines()[i]; (now && now.go ? now : l).go(); });
        }
        item.appendChild(row); box.appendChild(item);
      });
    }
    var beds = (needs && needs.bedtime) || [], left = loadedOnce ? liveCount() : needs ? needs.queue.waiting : 0, bs = left + "|" + beds.map(bedWords).join("|");
    if (bs !== bedSig) {
      bedSig = bs;
      bed.textContent = "";
      if (left) {
        var q = button("fchip", left === 1 ? "1 forslag i køen" : left + " forslag i køen");
        q.addEventListener("click", toQueue);
        bed.appendChild(q);
      }
      beds.forEach(function (b) {
        var c = button("fchip", bedWords(b));
        c.addEventListener("click", function () { goTo(b.profile, "setup", "bt-box"); });
        bed.appendChild(c);
      });
    }
  }
  $("sum-what").addEventListener("click", function () { sumOpen = !sumOpen; paintSum(); });

  /* ── Spiller nå ────────────────────────────────────────────────────
   * What plays on the chosen kiosk's speaker, at the top of its first tab (Kø for his, I dag
   * for hers): pause or carry on, and the volume in the kiosk's own 7 steps, under the same
   * ceiling as the child's button (/api/review/now). Polled only while that tab is on screen
   * and the phone is awake; a step tapped shows at once and the next poll confirms it.
   */
  var NOW_STEPS = 7, NOW_MS = 5000;
  var nowCard = $("nowcard"), nowTimer = null, nowSeq = 0, nowBusy = false;
  function nowHome() { return herScope() ? "today" : "queue"; }
  function nowFollow() {
    clearTimeout(nowTimer); nowTimer = null;
    nowSeq++;
    var home = nowHome();
    if (current !== home || app.hidden || document.hidden) return;
    var view = $("view-" + home);
    if (nowCard.parentNode !== view || view.firstElementChild !== nowCard) view.insertBefore(nowCard, view.firstChild);
    loadNow();
  }
  function loadNow() {
    var seq = nowSeq;
    clearTimeout(nowTimer);
    getJSON(forScope("/api/review/now")).then(function (d) {
      if (seq === nowSeq && !nowBusy) paintNow(d);
    }, function () {
      if (seq === nowSeq) paintNow(null);
    }).then(function () {
      if (seq === nowSeq) nowTimer = setTimeout(loadNow, NOW_MS);
    });
  }
  function nowQuiet(text) {
    nowCard.className = "nowcard quiet";
    nowCard.textContent = text;
    nowCard.hidden = false;
  }
  function paintNow(d) {
    if (!d) return nowQuiet("Fikk ikke spurt serveren hva som spiller.");
    if (d.speaker === null) return nowQuiet("Ingen høyttaler er valgt for denne kiosken.");
    if (!d.reachable) return nowQuiet("Får ikke kontakt med Music Assistant akkurat nå.");
    var n = d.now;
    if (n.state === "idle" || !n.title) return nowQuiet("Stille på " + d.speaker + ".");
    nowCard.className = "nowcard";
    nowCard.textContent = "";
    nowCard.appendChild(art(n, "art", false));
    var mid = el("div");
    var playing = n.state === "playing";
    mid.appendChild(el("div", "now-state" + (playing ? " on" : ""), (playing ? "Spiller nå" : "På pause") + " · " + d.speaker));
    var what = el("div", "now-what", n.title);
    if (n.sub) what.appendChild(el("span", null, n.sub));
    mid.appendChild(what);
    nowCard.appendChild(mid);
    var tog = button("btn" + (playing ? "" : " yes"), playing ? "Pause" : "Fortsett");
    tog.addEventListener("click", function () { nowAct({ action: playing ? "pause" : "resume" }, tog); });
    nowCard.appendChild(tog);
    nowCard.appendChild(volRow(d));
    nowCard.hidden = false;
  }
  function volRow(d) {
    var row = el("div", "vol");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", "Volum");
    row.appendChild(el("span", null, "Volum"));
    var at = d.volume === null || !d.ceiling ? null : Math.max(0, Math.min(NOW_STEPS, Math.round(d.volume / d.ceiling * NOW_STEPS)));
    for (var i = 1; i <= NOW_STEPS; i++) (function (step) {
      var b = button(at !== null && step <= at ? "lit" : null, String(step));
      b.setAttribute("aria-pressed", step === at ? "true" : "false");
      b.setAttribute("aria-label", "Volum " + step + " av " + NOW_STEPS);
      b.addEventListener("click", function () {
        row.querySelectorAll("button").forEach(function (x, j) {
          x.className = j + 1 <= step ? "lit" : "";
          x.setAttribute("aria-pressed", j + 1 === step ? "true" : "false");
        });
        nowAct({ action: "volume", step: step, steps: NOW_STEPS }, null);
      });
      row.appendChild(b);
    })(i);
    return row;
  }
  function nowAct(payload, btn) {
    if (btn) btn.disabled = true;
    nowBusy = true;
    post(forScope("/api/review/now"), payload).catch(function (e) { showError(e.message); }).then(function () {
      nowBusy = false;
      // MA reports the change a moment after the reply; ask again shortly, not at once.
      clearTimeout(nowTimer);
      var seq = nowSeq;
      nowTimer = setTimeout(function () { if (seq === nowSeq) loadNow(); }, 600);
    });
  }

  /* ── Oppsett: the kiosk itself ─────────────────────────────────────
   * Speaker, theme and (his kiosk only) the studio, from the phone: the same /api/settings the
   * kiosk's own settings screen writes, for the kiosk chosen above. The ceiling and the start
   * volume are facts from .env, shown and never offered. A theme or studio change reaches the
   * page when it next loads, so a save offers that reload straight away (kioskCommands.ts).
   */
  var kset = { box: $("kset"), player: $("kset-player"), theme: $("kset-theme"), status: $("kset-status"), reload: $("kset-reload") };
  var ksetNow = null, ksetSeq = 0, ksetReload = false;
  function ksetPath(p) { return forScope(p); }
  function loadKset() {
    var seq = ++ksetSeq;
    kset.status.textContent = ""; kset.reload.hidden = true; ksetReload = false;
    getJSON(ksetPath("/api/settings")).then(function (s) {
      if (seq !== ksetSeq) return;
      ksetNow = s;
      paintKset();
      loadGift(s);
      kset.box.hidden = false;
      // After the settings, so a list MA cannot give still names the speaker that is chosen.
      return loadPlayers(seq);
    }).catch(function (e) { if (seq === ksetSeq) { kset.box.hidden = true; $("kset-studio").hidden = true; showError(e.message); } });
  }
  function loadPlayers(seq) {
    return getJSON(ksetPath("/api/speaker/players")).then(function (out) {
      if (seq === ksetSeq) paintPlayers(out);
    }, function (e) { if (seq === ksetSeq) paintPlayers({ error: e.message, players: [] }); });
  }
  function paintPlayers(out) {
    var sel = kset.player, s = ksetNow || {};
    sel.textContent = "";
    var list = out.players || [];
    if (!list.length) {
      var o = el("option", null, s.playerName || s.playerId || (out.error ? "Får ikke hentet høyttalerne nå" : "Ingen høyttalere funnet"));
      o.value = s.playerId || "";
      sel.appendChild(o);
      sel.disabled = true;
      if (out.error && !kset.status.textContent) kset.status.textContent = friendly(out.error).msg;
      return;
    }
    sel.disabled = false;
    if (!list.some(function (p) { return p.current; })) {
      var none = el("option", null, "Velg høyttaler");
      none.value = ""; none.disabled = true; none.selected = true;
      sel.appendChild(none);
    }
    list.forEach(function (p) {
      var o = el("option", null, p.name + (p.takenBy ? " (brukes av " + p.takenBy + ")" : ""));
      o.value = p.id;
      o.disabled = !!p.takenBy;
      o.selected = !!p.current;
      sel.appendChild(o);
    });
  }
  function paintKset() {
    var s = ksetNow, her = herScope();
    kset.theme.textContent = "";
    var themes = s.themes || [];
    var known = themes.some(function (t) { return t.id === s.theme; });
    if (!known) {
      var std = el("option", null, her ? "Standard (Puss, eller kiosk-adressen)" : "Standard");
      std.value = ""; std.selected = true;
      kset.theme.appendChild(std);
    }
    var plain = themes.filter(function (t) { return !t.season; }), seasons = themes.filter(function (t) { return t.season; });
    function opts(parent, list) {
      list.forEach(function (t) { var o = el("option", null, t.label); o.value = t.id; o.selected = t.id === s.theme; parent.appendChild(o); });
    }
    opts(kset.theme, plain);
    if (seasons.length) { var g = document.createElement("optgroup"); g.label = "Årstider"; opts(g, seasons); kset.theme.appendChild(g); }
    $("kset-theme-hint").textContent = her
      ? "Veggens standard. Hun kan bytte selv med T, og har hun valgt et tema, beholder veggen hennes valg."
      : "Standardtemaet. Han kan bytte selv med knappene på skjermen.";
    var studio = $("kset-studio");
    studio.hidden = !s.studioAvailable;
    if (s.studioAvailable) {
      $("kset-studio-on").checked = !!s.studioEnabled;
      $("kset-mode").hidden = !s.studioEnabled; $("kset-mode-h").hidden = !s.studioEnabled;
      $("kset-duck").hidden = !s.studioEnabled || s.studioRecordMode !== "duck";
      $("kset-mix").hidden = !s.studioEnabled; $("kset-mix-h").hidden = !s.studioEnabled;
      segPaint($("kset-mix"), String(s.studioMix || 0));
      segPaint($("kset-mode"), s.studioRecordMode);
      segPaint($("kset-duck"), String(s.studioDuckPercent));
    }
    paintMade(s.studioAvailable && s.studioEnabled);
    paintStudioGames(s);
    paintLetters(s);
    paintGear(s);
    paintLimit(s);
    var v = $("kset-volume");
    v.textContent = "";
    v.appendChild(document.createTextNode("Volum: starter på "));
    v.appendChild(el("b", null, s.volumeStart));
    v.appendChild(document.createTextNode(" og går aldri over "));
    v.appendChild(el("b", null, s.volumeCeiling));
    v.appendChild(document.createTextNode(" av 100. Det gjelder platene, vekkerklokka og alt annet som spiller her."));
  }
  /* The parent's volume limit for this kiosk (ceiling.ts): the server's own first, then the steps. */
  function paintLimit(s) {
    var box = $("kset-limit"), steps = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
    if (s.volumeLimit && steps.indexOf(s.volumeLimit) < 0) { steps.push(s.volumeLimit); steps.sort(function (a, b) { return a - b; }); }
    box.textContent = "";
    [0].concat(steps).forEach(function (n) {
      var o = el("option", null, n === 0 ? "Serverens grense (" + s.volumeServer + ")" : n === 100 ? "100, ingen grense" : String(n));
      o.value = String(n);
      box.appendChild(o);
    });
    box.value = String(s.volumeLimit || 0);
    $("kset-limit-hint").textContent = (s.volumeCeiling > 50 ? "Over 50 kan bli for høyt for barneører. " : "Grensen er der for hørselen. ")
      + "Hør på høyeste trinn selv, der barnet sitter. Volumknappen har sju trinn opp til grensen.";
  }
  /* His present (kioskGift.ts): what is ticked is switched off when it is wrapped, and on when
   * he opens it. His kiosk asks every half minute and shows the present the moment the pad is
   * plugged in, so wrapping needs no reload. His kiosk only (the studio's profile). */
  var giftSeq = 0;
  function giftDate(iso) {
    var d = new Date(iso);
    return d.toLocaleDateString("nb-NO", { day: "numeric", month: "long" }) + " kl. " + d.toLocaleTimeString("nb-NO", { hour: "2-digit", minute: "2-digit" });
  }
  function paintGift(g) {
    var fact = $("kset-gift-fact"), what = [];
    if (g.items.indexOf("studio") >= 0) what.push("studioet med spillene");
    if (g.items.indexOf("videos") >= 0) what.push("videoene");
    $("kset-gift-off").hidden = !g.wrapped;
    $("kset-gift-pick").hidden = !!g.wrapped;
    $("kset-gift-wrap").hidden = !!g.wrapped;
    if (g.wrapped) {
      fact.textContent = "Pakket inn " + giftDate(g.wrapped) + ": " + what.join(" og ") + " er av til han åpner gaven. "
        + "Når pad-kontrolleren kobles til kiosken, kommer gaven på skjermen. Han åpner den ved å slå på padene (eller trykke på skjermen), og da slås alt i den på.";
    } else {
      fact.textContent = (g.opened ? "Forrige gave ble åpnet " + giftDate(g.opened) + ". " : "")
        + "Pakk inn det nye på kiosken: det som er krysset av, slås av nå og blir borte for ham. Gaven kommer på skjermen når pad-kontrolleren kobles til, og han åpner den selv. Kiosken brukes som vanlig så lenge.";
    }
  }
  function loadGift(s) {
    var box = $("kset-gift"), seq = ++giftSeq;
    box.hidden = !s.studioAvailable;
    if (box.hidden) return;
    getJSON("/api/gift/admin").then(function (g) {
      if (seq !== giftSeq) return;
      if (!g || g.ok === false) { box.hidden = true; return; }
      paintGift(g);
    }).catch(function () { if (seq === giftSeq) box.hidden = true; });
  }
  $("kset-gift-wrap").addEventListener("click", function () {
    var wrap = [];
    if ($("kset-gift-studio").checked) wrap.push("studio");
    if ($("kset-gift-videos").checked) wrap.push("videos");
    var st = $("kset-gift-status");
    if (!wrap.length) { st.textContent = "Kryss av minst én ting som skal i gaven."; return; }
    st.textContent = "Pakker inn …";
    post("/api/gift/admin", { wrap: wrap }).then(function () {
      st.textContent = "Pakket inn. Hold pad-kontrolleren frakoblet til han skal få den.";
      loadKset();
    }, function (e) { st.textContent = sayError("Ikke pakket inn. ", e.message); });
  });
  $("kset-gift-off").addEventListener("click", function () {
    var st = $("kset-gift-status");
    post("/api/gift/admin", { wrap: false }).then(function () {
      st.textContent = "Gaven er tatt bort. Ingenting ble slått på; slå på studio og videoer selv om du vil.";
      loadKset();
    }, function (e) { st.textContent = sayError("", e.message); });
  });
  // The studio games (studio/games/games.ts): the parent's switches, one per game, all off by default.
  var GAMES = [
    ["remiks", "Remiks", "Plata hans blir hakket i 16 biter, én figur over hver pad. Figurene roper en rytme, han svarer, og for hver gang blir låta større. (Pads eller keyboard)"],
    ["papegoye", "Papegøye", "Papegøya hermer det han sier eller synger, med fire stemmer: vanlig, mus, kjempe og robot. Uten mikrofon skriker den på de fire knappene. (Pads, mikrofon)"],
    ["kjempe", "Kjempe og mus", "De to venstre padradene er kjempen som tramper, de to høyre er musa som lister seg, i takt med plata. (Pads eller keyboard)"],
    ["konsert", "Konsert", "Han er stjerna på scenen: slag i takt får publikum til å juble, og spiller han en rytme, klapper salen den tilbake. Mikrofonen går gjennom høyttalerne med ekko. (Pads, mikrofon)"],
    ["syng", "Stemmer", "Han sier noe, trykker på en skapning, og den sier det: mus, kjempe, robot, romvesen, spøkelse, kor, under vann, ekko, hule eller syngerobot. Etterpå høres han ut som den selv også. Resten av padene sier det baklengs, sakte, fort, hakkete, med hans egen stemme eller med alle på rad. Ingen musikk før han trykker på ▶. Ingenting blir tatt opp eller lagret; det siste han sa, glemmes når han går ut. Sanger som ble lagret før 24. desember 2026, ligger fortsatt på hylla hans. Knappen lenger ned sletter alt han har laget i studioet, sangene også. (Mikrofon, pads eller tastatur)"],
    ["band", "Bandet", "Et band av figurer, én per spor: trommer, bass, akkorder, melodi, stemmen hans og plata hans. Han starter klipp og hele rader, alt lander på neste takt i samme toneart og platas tempo. Trykk en figur for å gjøre den stum, hold for å høre bare den, den store pila angrer. Med mikrofon kan han synge inn sine egne løkker. (Pads eller keyboard, mikrofon valgfritt)"],
    ["telle", "Telletromma", "Et tall kommer opp med prikkene sine, og hvert slag på en pad telles høyt: én prikk, ett tramp fra kjempen, én tone. På det siste lander bandet akkorden. Stopper han, teller kjempen resten. Tallene går fra 1–3 til 6–10 etter hvordan det går, og han ser aldri noen poeng. (Pads eller keyboard)"],
    ["bokstav", "Bokstavbandet", "Fire figurer med hver sin store bokstav synger på platas takt når han slår padene under dem, og stemmen sier bokstavens navn. Når en ny bokstav kommer inn eller blir ropt opp, kommer lyden etter navnet hvis dere har spilt den inn (under). Bokstavene i navnet hans kommer først. Når alle har sunget, spiller bandet dem som en riff, og én figur får neste bokstav (I S O L, E V A T …). (Pads eller keyboard)"],
    ["bokstavrop", "Bokstavbandet: rop", "Annenhver takt roper stemmen én bokstav. Slår han den figuren, blir den med i bandet; en annen figur synger bare sin egen. Ingenting er feil, og etter tre rop går det videre. Slå av hvis det føles som en prøve."],
    ["snurr", "Snurr", "Plata hans fyller skjermen og snurrer. Så lenge han holder en pad, skjer det noe med den: første kolonne hakker et slag i biter, andre skratsjer, bremser, stopper eller snur plata, tredje dykker den under vann, fjerde gir ekko. Lenger opp er mer. Slipper han, er sangen der den ville ha vært. Han kan holde flere på en gang. (Pads eller keyboard)"],
    ["loype", "Lysløypa", "Han lærer en melodi ved å følge lyset på padene: Bjørnen sover, Lisa gikk til skolen, Bjelleklang, Mikkel rev og Fader Jakob, valgt med bilde. Figuren spiller først, så venter sangen på ham, og et band følger farten hans. Lyset kommer litt senere når han klarer seg uten, og da blir det kveld i skogen. Ingen poeng, og ingenting er feil. Det han spiller, blir ikke lagret; kiosken husker bare hvor lenge hvert stykke skal vente med lyset. Plata venter så lenge. (Pads eller tastatur)"],
    ["dunk", "Dunk", "Et lite band spiller en rytme: Foten på basstromma, Klappen på skarptromma og Tikken på hi-haten. Så setter én seg ned, og han tar plassen. Alle slag høres, og en myk hjelper holder takten når han stopper. Etter åtte takter vinker den neste. Bildene på de to øverste padradene er åtte rytmer, fra «Kjempen går» til «Toget». Padden med to barn på gjør spillet til to spillere: venstre halvdel har foten, høyre halvdel hendene. Ingenting telles eller lagres. (Pads eller keyboard)"],
    ["refreng", "Sangstjerner", "På fra starten, men vises først når det finnes sanger som er gjort klare. Den ekte plata spiller. Tonene kommer linje for linje som streker, høyt og lavt, med teksten under, og stemmen hans fyller strekene han treffer. Alle oktaver teller, og hos ham holder det å være i nærheten. Han får opptil fem stjerner, og neste sang står klar. Stemmen kommer ut av høyttaleren hele sangen. Er pausen lang, hopper Enter fram til sangen. Ingenting blir tatt opp; kiosken husker bare stjernene. Kommer det ingen strek når han synger, er mikrofonens egen knapp av. (Mikrofon)"],
    ["synge", "Synge", "På fra starten. Karaoke: sangteksten til det som spilles, stemmeeffekter og opptak, det samme rommet som på kiosk 2. Med mikrofonen kan han synge til enhver sang fra kassa. Lampene og «Treff tonen» krysser du av under. (Mikrofon)"],
    ["premiere", "Premiere", "Av og til, når han har laget en løkke og lytter: stemmen presenterer låten og lyset fester. Aldri to ganger på rad. (Høyttaler, stemme)"],
  ];
  // Shown while the studio is off too, so the games can be ticked ahead of time (his Christmas
  // present): with the studio off nothing reaches his kiosk, and turning it on is the one switch.
  function paintStudioGames(s) {
    var box = $("kset-games");
    box.hidden = !s.studioAvailable;
    $("kset-games-off").hidden = !!s.studioEnabled;
    if (box.hidden) return;
    var list = $("kset-games-list"), on = s.studioGames || [];
    $("kset-games-h").textContent = "";
    $("kset-games-h").appendChild(document.createTextNode("Spill og lyder i studioet "));
    $("kset-games-h").appendChild(el("span", "dim", on.length + " av " + GAMES.length + " spill på"));
    // Drawn again only when a tick is another one: a redraw takes the light off the box just pressed.
    var drawn = Array.prototype.slice.call(list.querySelectorAll("input"));
    if (drawn.length) drawn.forEach(function (x) { x.checked = on.indexOf(x.getAttribute("data-game")) >= 0; });
    else GAMES.forEach(function (g) {
      var lab = el("label", "check"), cb = document.createElement("input");
      cb.type = "checkbox"; cb.checked = on.indexOf(g[0]) >= 0; cb.setAttribute("data-game", g[0]);
      lab.appendChild(cb); lab.appendChild(document.createTextNode(" " + g[1]));
      list.appendChild(lab);
      list.appendChild(el("p", "hint", g[2]));
    });
    paintSets(s);
    paintRefreng(on.indexOf("refreng") >= 0);
    paintHisSynge(on.indexOf("synge") >= 0);
    var ha = s.studioHa || {};
    var light = $("kset-light");
    if (document.activeElement !== light) light.value = s.studioLight || "";
    light.disabled = !ha.light;
    $("kset-light-hint").textContent = ha.light
      ? "Brukes av Premiere, og settes tilbake slik det var etterpå. Tomt = ikke noe lys."
      : "Serveren har ikke HA_URL og PLATEBUNKEN_HA_TOKEN, så lyset kan ikke styres.";
    if (!ha.voice && on.indexOf("premiere") >= 0) $("kset-light-hint").textContent += " Premiere trenger også en stemme (HA_TTS_VOICE).";
  }
  $("kset-games-list").addEventListener("change", function (ev) {
    var cb = ev.target; if (!cb.getAttribute) return;
    var picked = Array.prototype.map.call($("kset-games-list").querySelectorAll("input:checked"), function (x) { return x.getAttribute("data-game"); });
    putKset({ studioGames: picked }, cb.checked ? "Spillet er på." : "Spillet er av.", true);
  });
  // Synge on his kiosk (synge.ts): its two parts. The room itself is the game's tick above.
  var hisSynge = false;
  function askHisSynge(payload) {
    return fetch(ksetPath("/api/review/synge"), { method: payload ? "PUT" : "GET", headers: payload ? { "content-type": "application/json" } : {}, body: payload ? JSON.stringify(payload) : undefined })
      .then(function (r) { return r.json(); })
      .then(function (o) { if (!o.ok) throw new Error(o.error || "Ikke lagret."); $("kset-synge-lamps").checked = !!o.lamps; $("kset-synge-tones").checked = !!o.tones; });
  }
  function paintHisSynge(on) {
    $("kset-synge").hidden = !on;
    if (!on || hisSynge) { hisSynge = on; return; }
    hisSynge = true;
    askHisSynge(null).catch(function (e) { hisSynge = false; $("kset-synge-status").textContent = sayError("", e.message); });
  }
  [["kset-synge-lamps", "lamps"], ["kset-synge-tones", "tones"]].forEach(function (x) {
    $(x[0]).addEventListener("change", function () {
      var box = $(x[0]), want = {};
      want[x[1]] = box.checked;
      askHisSynge(want).then(function () { $("kset-synge-status").textContent = "Lagret."; }, function (e) { box.checked = !box.checked; $("kset-synge-status").textContent = sayError("Ikke lagret. ", e.message); });
    });
  });
  // "Sangstjerner" (sang.ts): which of the prepared songs a child has. On her kiosk the same list stands under Synge.
  function sangPanel(box, list, st, path) {
    var shown = "";
    function rows(r) {
      var songs = r.songs || [], on = songs.filter(function (x) { return x.on; }).length;
      // Drawn again only for another list: a redraw takes the light off the box just pressed.
      var drawn = Array.prototype.slice.call(list.querySelectorAll("input"));
      if (drawn.length && drawn.length === songs.length && drawn.every(function (b, i) { return b.getAttribute("data-id") === songs[i].id; })) drawn.forEach(function (b, i) { b.checked = !!songs[i].on; });
      else {
        list.textContent = "";
        songs.forEach(function (x) {
          var lab = el("label", "check"), cb = document.createElement("input");
          cb.type = "checkbox"; cb.checked = !!x.on; cb.setAttribute("data-id", x.id);
          lab.appendChild(cb); lab.appendChild(document.createTextNode(" " + x.title + " "));
          lab.appendChild(el("span", "dim", x.artist));
          list.appendChild(lab);
        });
      }
      st.textContent = songs.length ? on + " av " + songs.length + " sanger vises." : "Ingen sanger er gjort klare ennå.";
    }
    list.addEventListener("change", function (ev) {
      var cb = ev.target; if (!cb.getAttribute || !cb.getAttribute("data-id")) return;
      var to = path("/api/review/sang"), on = cb.checked;
      cb.disabled = true;
      fetch(to, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: cb.getAttribute("data-id"), on: on }) }).then(function (r) {
        return r.json().catch(function () { return { error: "HTTP " + r.status }; }).then(function (out) { if (!r.ok) throw new Error(out.error || "HTTP " + r.status); return out; });
      }).then(function (out) { if (to === shown) rows(out); }, function (e) { if (to === shown) { cb.checked = !on; st.textContent = sayError("Ikke lagret. ", e.message); } })
        .then(function () { cb.disabled = false; });
    });
    return function (on) {
      box.hidden = !on;
      var at = on ? path("/api/review/sang") : "";
      if (at === shown) return;
      shown = at;
      if (!on) return;
      list.textContent = "";
      getJSON(at).then(function (r) { if (at === shown) rows(r); }, function (e) { if (at === shown) { shown = ""; st.textContent = sayError("", e.message); } });
    };
  }
  var paintRefreng = sangPanel($("kset-refreng"), $("kset-refreng-list"), $("kset-refreng-status"), function (p) { return ksetPath(p); });
  // The newest sound sets (studio/samples.ts, ASKED_FOR): recordings, so the parent hears them first.
  var SETS = [
    ["vehicles", "Kjøretøy", "Brannbil, politi, ambulanse, tog, bil, sykkelbjelle, traktor, ferje, helikopter, fly og rakett. Tre av lydene er sirener."],
    ["house", "Huset", "Promp, rap, nys, snorking, do, tannbørste, støvsuger, ringeklokke, dør som knirker, telefon, latter og badeand."],
    ["forest", "Skogen", "Ulv, ugle, gjøk, bjørn, ravn, trane, hakkespett, bie, rev, hjort, mus, gresshoppe, torden, regn, snø og kvister."]
  ];
  function paintSets(s) {
    var list = $("kset-sets-list"), on = s.studioSets || [], drawn = Array.prototype.slice.call(list.querySelectorAll("input"));
    if (drawn.length) drawn.forEach(function (x) { x.checked = on.indexOf(x.getAttribute("data-set")) >= 0; });
    else SETS.forEach(function (g) {
      var lab = el("label", "check"), cb = document.createElement("input");
      cb.type = "checkbox"; cb.checked = on.indexOf(g[0]) >= 0; cb.setAttribute("data-set", g[0]);
      lab.appendChild(cb); lab.appendChild(document.createTextNode(" " + g[1]));
      list.appendChild(lab);
      list.appendChild(el("p", "hint", g[2]));
    });
  }
  $("kset-sets-list").addEventListener("change", function (ev) {
    var cb = ev.target; if (!cb.getAttribute) return;
    var picked = Array.prototype.map.call($("kset-sets-list").querySelectorAll("input:checked"), function (x) { return x.getAttribute("data-set"); });
    putKset({ studioSets: picked }, cb.checked ? "Lydene er på." : "Lydene er av.", true);
  });
  $("kset-light").addEventListener("change", function () {
    var v = $("kset-light").value.trim();
    if (v && !/^light\.[a-z0-9_]{1,64}$/.test(v)) { showError("Det må være en lys-entitet: den begynner med light."); return; }
    putKset({ studioLight: v || null }, v ? "Lyset er valgt." : "Ingen lys.", false);
  });

  /*
   * Bokstavbandet's letter SOUNDS (studio/games/learn/bokstav.ts): a speech voice can only say a
   * letter's name, so the parent records the sound here, one letter at a time, with this
   * phone's microphone. The recording is trimmed of its silence, evened out and sent as a short
   * WAV (any kiosk browser plays that); if this browser cannot decode its own recording, it is
   * sent as it came. And his name's letters, which jump the game's queue: only the letters are
   * kept. Shown while Bokstavbandet is ticked, studio on or off.
   */
  var LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZÆØÅ".split("");
  var LETTER_MAX_S = 1.5;
  var lt = { has: {}, pick: null, rec: null, take: null, takeUrl: null, audio: null, armed: null, seq: 0 };
  function letterPath(l) { return ksetPath("/api/studio/admin/letters/" + encodeURIComponent(l)); }
  function paintLetters(s) {
    var box = $("kset-letters");
    var on = !!s.studioAvailable && (s.studioGames || []).indexOf("bokstav") >= 0;
    var was = !box.hidden;
    box.hidden = !on;
    if (!on) { stopLetter(); return; }
    if (!$("kset-letter-keys").children.length) {
      LETTERS.forEach(function (l) {
        var b = el("button", null, l);
        b.type = "button"; b.setAttribute("data-l", l); b.setAttribute("aria-pressed", "false");
        $("kset-letter-keys").appendChild(b);
      });
    }
    if (!was) loadLetters();
  }
  function loadLetters() {
    var seq = ++lt.seq;
    getJSON(ksetPath("/api/studio/admin/letters")).then(function (out) {
      if (seq !== lt.seq) return;
      lt.has = {};
      (out.letters || []).forEach(function (x) { lt.has[x.letter] = x.madeAt; });
      var kept = out.nameLetters || [];
      $("kset-name").placeholder = kept.length ? "Lagret: " + kept.join(" ") : "Skriv navnet hans";
      paintLetterKeys();
    }, function (e) { $("kset-letter-status").textContent = sayError("Fikk ikke hentet bokstavlydene. ", e.message); });
  }
  function paintLetterKeys() {
    var n = 0;
    Array.prototype.forEach.call($("kset-letter-keys").children, function (b) {
      var l = b.getAttribute("data-l");
      b.classList.toggle("has", !!lt.has[l]);
      b.setAttribute("aria-pressed", l === lt.pick ? "true" : "false");
      b.setAttribute("aria-label", l + (lt.has[l] ? ", har lyd" : ", ingen lyd"));
      if (lt.has[l]) n++;
    });
    $("kset-letter-fact").textContent = n === 0 ? "Ingen bokstaver har lyd ennå."
      : (n === 1 ? "Én bokstav har lyd." : n + " av 29 bokstaver har lyd.");
    var rec = $("kset-letter-rec"), recording = !!lt.rec;
    rec.hidden = !lt.pick;
    if (!lt.pick) return;
    var r = $("kset-letter-record");
    r.textContent = recording ? "Stopp" : (lt.take || lt.has[lt.pick] ? "Ta opp igjen" : "Ta opp");
    r.classList.toggle("recording", recording);
    $("kset-letter-play").hidden = recording || !(lt.take || lt.has[lt.pick]);
    $("kset-letter-save").hidden = recording || !lt.take;
    $("kset-letter-delete").hidden = recording || !!lt.take || !lt.has[lt.pick];
    if (!lt.armed) $("kset-letter-delete").textContent = "Slett lyden";
  }
  function letterSay(t) { $("kset-letter-status").textContent = t; }
  function dropTake() {
    if (lt.takeUrl) URL.revokeObjectURL(lt.takeUrl);
    lt.take = null; lt.takeUrl = null;
  }
  function stopLetter() {
    if (lt.rec) { lt.rec.cancelled = true; try { lt.rec.mr.stop(); } catch (e) { /* already */ } }
    if (lt.audio) { lt.audio.pause(); lt.audio = null; }
  }
  $("kset-letter-keys").addEventListener("click", function (ev) {
    var b = ev.target.closest("button"); if (!b) return;
    stopLetter(); dropTake();
    lt.pick = b.getAttribute("data-l");
    if (lt.armed) { clearTimeout(lt.armed); lt.armed = null; }
    letterSay(lt.has[lt.pick] ? lt.pick + " har en lyd. Trykk «Spill av» for å høre den." : lt.pick + " har ingen lyd ennå.");
    paintLetterKeys();
  });
  /** The best this browser records: Opus where it can. */
  function recType() {
    var types = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4", "audio/webm"];
    for (var i = 0; i < types.length; i++) if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(types[i])) return types[i];
    return "";
  }
  $("kset-letter-record").addEventListener("click", function () {
    if (lt.rec) { lt.rec.mr.stop(); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      letterSay("Denne nettleseren kan ikke ta opp her. Opptak trenger https (eller localhost) og en nettleser med mikrofon.");
      return;
    }
    stopLetter(); dropTake();
    var letter = lt.pick;
    letterSay("Gjør klar mikrofonen …");
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }).then(function (stream) {
      var type = recType(), mr = type ? new MediaRecorder(stream, { mimeType: type }) : new MediaRecorder(stream);
      var chunks = [], r = { mr: mr, cancelled: false };
      lt.rec = r;
      mr.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      mr.onstop = function () {
        clearTimeout(r.timer);
        stream.getTracks().forEach(function (t) { t.stop(); });
        if (lt.rec === r) lt.rec = null;
        if (r.cancelled || lt.pick !== letter) { paintLetterKeys(); return; }
        var raw = new Blob(chunks, { type: mr.mimeType || type || "audio/webm" });
        letterSay("Gjør opptaket klart …");
        tidy(raw).then(function (blob) {
          if (lt.pick !== letter) return;
          lt.take = blob; lt.takeUrl = URL.createObjectURL(blob);
          letterSay("Hør på det. «Lagre» hvis det er bra, ellers «Ta opp igjen».");
          paintLetterKeys();
          playLetter();
        });
      };
      mr.start();
      r.timer = setTimeout(function () { if (mr.state === "recording") mr.stop(); }, LETTER_MAX_S * 1000);
      letterSay("Si lyden til " + letter + " nå …");
      paintLetterKeys();
    }, function (e) {
      letterSay("Fikk ikke bruke mikrofonen" + (e && e.name === "NotAllowedError" ? ": nettleseren sa nei. Tillat mikrofonen for denne siden." : "."));
    });
  });
  /**
   * The recording made fit for a letter: silence off both ends (a sound starts on the beat),
   * the loudest point at 90%, mono at 22.05 kHz, as WAV. The raw recording if anything fails.
   */
  function tidy(raw) {
    var AC = window.AudioContext || window.webkitAudioContext, OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!AC || !OAC) return Promise.resolve(raw);
    var ac = new AC();
    return raw.arrayBuffer().then(function (ab) { return ac.decodeAudioData(ab); }).then(function (buf) {
      var rate = 22050, len = Math.max(1, Math.ceil(buf.duration * rate));
      var off = new OAC(1, len, rate), src = off.createBufferSource();
      src.buffer = buf; src.connect(off.destination); src.start();
      return off.startRendering();
    }).then(function (mono) {
      var d = mono.getChannelData(0), peak = 0, i;
      for (i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
      if (peak < 0.01) throw new Error("silent");
      var gate = peak * 0.08, a = 0, b = d.length - 1;
      while (a < b && Math.abs(d[a]) < gate) a++;
      while (b > a && Math.abs(d[b]) < gate) b--;
      a = Math.max(0, a - Math.round(0.015 * 22050));
      b = Math.min(d.length - 1, b + Math.round(0.06 * 22050));
      var n = b - a + 1, gain = 0.9 / peak, fade = Math.min(n, Math.round(0.01 * 22050));
      var out = new DataView(new ArrayBuffer(44 + n * 2));
      function str(o, t) { for (var k = 0; k < t.length; k++) out.setUint8(o + k, t.charCodeAt(k)); }
      str(0, "RIFF"); out.setUint32(4, 36 + n * 2, true); str(8, "WAVE"); str(12, "fmt ");
      out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
      out.setUint32(24, 22050, true); out.setUint32(28, 44100, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
      str(36, "data"); out.setUint32(40, n * 2, true);
      for (i = 0; i < n; i++) {
        var env = i >= n - fade ? (n - 1 - i) / fade : 1;
        var v = Math.max(-1, Math.min(1, d[a + i] * gain * env));
        out.setInt16(44 + i * 2, Math.round(v * 32767), true);
      }
      return new Blob([out.buffer], { type: "audio/wav" });
    }).catch(function () { return raw; }).then(function (blob) { ac.close(); return blob; });
  }
  function playLetter() {
    if (lt.audio) lt.audio.pause();
    var url = lt.takeUrl || (lt.pick && lt.has[lt.pick]
      ? ksetPath("/api/studio/admin/letters/" + encodeURIComponent(lt.pick) + "?v=" + encodeURIComponent(lt.has[lt.pick])) : null);
    if (!url) return;
    lt.audio = new Audio(url);
    lt.audio.play().catch(function () { letterSay("Fikk ikke spilt av opptaket i denne nettleseren."); });
  }
  $("kset-letter-play").addEventListener("click", playLetter);
  $("kset-letter-save").addEventListener("click", function () {
    var letter = lt.pick, blob = lt.take;
    if (!letter || !blob) return;
    if (blob.size > 200 * 1024) { letterSay("Opptaket er for langt. Ta opp igjen, kortere."); return; }
    letterSay("Lagrer …");
    fetch(letterPath(letter), { method: "PUT", headers: { "content-type": blob.type || "audio/webm" }, body: blob }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (out) {
        if (!r.ok || !out.ok) throw new Error(out.error || "HTTP " + r.status);
        lt.has[letter] = out.letter.madeAt;
        if (lt.pick === letter) dropTake();
        letterSay(letter + " er lagret. Spillet bruker lyden neste gang Bokstavbandet starter.");
        paintLetterKeys();
      });
    }).catch(function (e) { letterSay(sayError("Ikke lagret. ", e.message)); });
  });
  $("kset-letter-delete").addEventListener("click", function () {
    var b = $("kset-letter-delete"), letter = lt.pick;
    if (!letter) return;
    if (!lt.armed) {
      b.textContent = "Trykk igjen for å slette";
      lt.armed = setTimeout(function () { lt.armed = null; b.textContent = "Slett lyden"; }, 4000);
      return;
    }
    clearTimeout(lt.armed); lt.armed = null;
    b.textContent = "Slett lyden";
    fetch(letterPath(letter), { method: "DELETE" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      delete lt.has[letter];
      letterSay("Lyden til " + letter + " er slettet. Spillet sier navnet igjen.");
      paintLetterKeys();
    }).catch(function (e) { letterSay(sayError("Ikke slettet. ", e.message)); });
  });
  function saveName() {
    var v = $("kset-name").value;
    fetch(ksetPath("/api/studio/admin/name-letters"), {
      method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: v })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (out) {
        if (!r.ok || !out.ok) throw new Error(out.error || "HTTP " + r.status);
        var kept = out.letters || [];
        $("kset-name").value = "";
        $("kset-name").placeholder = kept.length ? "Lagret: " + kept.join(" ") : "Skriv navnet hans";
        letterSay(kept.length ? "Lagret: " + kept.join(" ") + " kommer først i Bokstavbandet." : "Ingen navnebokstaver. Spillet følger vanlig rekkefølge.");
      });
    }).catch(function (e) { letterSay(sayError("Ikke lagret. ", e.message)); });
  }
  $("kset-name-save").addEventListener("click", saveName);
  $("kset-name").addEventListener("keydown", function (ev) { if (ev.key === "Enter") saveName(); });

  /*
   * The studio's hardware: which microphone, how each knob encodes a turn, and a monitor of
   * the raw MIDI the kiosk receives (studioMonitor.ts). The kiosk page reports what is plugged
   * in every few seconds; it sends raw messages only while this monitor is open, and asking is
   * what keeps it open. Everything from the kiosk is written with textContent, never as markup.
   */
  var KNOB_MODES = [["absolute", "Absolutt (0–127)"], ["twos", "1 opp, 127 ned"], ["offset", "65 opp, 63 ned"], ["sign", "1 opp, 65 ned"]];
  var gearSeen = null, gearAsked = false, monTimer = null, monSince = 0;
  function gearFetch() {
    return getJSON("/api/studio/admin/monitor").then(function (m) {
      if (!m || m.ok === false) return;
      gearSeen = m.kiosk || null;
      if (ksetNow) paintGear(ksetNow);
      if (monTimer) paintMon(m);
    }, function () {});
  }
  function paintGear(s) {
    var box = $("kset-gear");
    box.hidden = !(s.studioAvailable && s.studioEnabled);
    if (box.hidden) { stopMon(); return; }
    if (!gearAsked) { gearAsked = true; gearFetch(); }
    var sel = $("kset-mic");
    if (document.activeElement !== sel) {
      sel.textContent = "";
      var auto = el("option", null, "Automatisk: den som er koblet til, aldri den innebygde");
      auto.value = ""; sel.appendChild(auto);
      var names = ((gearSeen && gearSeen.mics) || []).slice();
      if (s.studioMic && names.indexOf(s.studioMic) < 0) names.unshift(s.studioMic);
      names.forEach(function (n) { var o = el("option", null, n); o.value = n; sel.appendChild(o); });
      sel.value = s.studioMic || "";
    }
    $("kset-mic-hint").textContent = !gearSeen
      ? "Kiosken har ikke meldt fra ennå. Listen fylles når studioet er på og siden på kiosken er lastet."
      : gearSeen.mic ? "Kiosken bruker nå: " + gearSeen.mic + ". Mikrofonspill vises bare mens den er koblet til."
      : "Kiosken finner ikke denne mikrofonen nå, så mikrofonspill vises ikke.";
    $("kset-padlights").checked = !!s.studioPadLights;
    $("kset-padlevel").hidden = !s.studioPadLights;
    segPaint($("kset-padlevel"), String(s.studioPadLightLevel || 2));
    var knobs = $("kset-knobs");
    if (!knobs.contains(document.activeElement)) {
      knobs.textContent = "";
      var modes = s.studioKnobs || [];
      for (var i = 0; i < 8; i++) {
        var lab = el("label", null, "Knott " + (i + 1)), pick = document.createElement("select");
        pick.setAttribute("data-knob", String(i));
        KNOB_MODES.forEach(function (m) { var o = el("option", null, m[1]); o.value = m[0]; pick.appendChild(o); });
        pick.value = modes[i] || "absolute";
        lab.appendChild(pick);
        knobs.appendChild(lab);
      }
    }
  }
  $("kset-mic").addEventListener("change", function () {
    var v = $("kset-mic").value;
    putKset({ studioMic: v }, v ? "Mikrofonen er valgt." : "Mikrofonen velges automatisk.", true);
  });
  $("kset-padlights").addEventListener("change", function (ev) {
    putKset({ studioPadLights: ev.target.checked }, ev.target.checked ? "Lyset i padene er på." : "Lyset i padene er av.", true);
  });
  $("kset-padlevel").addEventListener("click", function (ev) {
    var b = ev.target.closest("button"); if (!b) return;
    putKset({ studioPadLightLevel: Number(b.getAttribute("data-v")) }, "Lagret.", true);
  });
  $("kset-knobs").addEventListener("change", function () {
    var picked = Array.prototype.map.call($("kset-knobs").querySelectorAll("select"), function (x) { return x.value; });
    putKset({ studioKnobs: picked }, "Lagret.", true);
  });
  function two(n) { return n < 10 ? "0" + n : String(n); }
  function hex(n) { var h = Number(n).toString(16).toUpperCase(); return h.length < 2 ? "0" + h : h; }
  function midiSays(b) {
    var kind = b[0] & 0xF0, ch = "kanal " + ((b[0] & 0x0F) + 1);
    if (kind === 0x90) return "note på   " + ch + "  note " + b[1] + "  styrke " + b[2];
    if (kind === 0x80) return "note av   " + ch + "  note " + b[1];
    if (kind === 0xB0) return "kontroll  " + ch + "  CC " + b[1] + "  verdi " + b[2];
    if (kind === 0xC0) return "program   " + ch + "  nr " + b[1];
    if (kind === 0xE0) return "bøy       " + ch + "  verdi " + (b[2] * 128 + b[1]);
    if (kind === 0xA0) return "trykk     " + ch + "  note " + b[1] + "  verdi " + b[2];
    if (kind === 0xD0) return "trykk     " + ch + "  verdi " + b[1];
    return "";
  }
  function paintMon(m) {
    var k = m.kiosk, f = $("kset-mon-facts");
    if (!k) { f.textContent = "Kiosken har ikke meldt fra. Er studioet på, og er siden på kiosken lastet på nytt etter det?"; }
    else {
      var age = Math.max(0, Math.round((m.now - k.at) / 1000));
      var cables = (k.devices || []).map(function (d) {
        return d.id + " " + d.name + (d.port ? " / " + d.port : "") + " (" + (d.role === "pads" ? "pads" : "keyboard") + ")";
      });
      var ms = function (x) { return typeof x === "number" ? (x * 1000).toFixed(1) + " ms" : "ukjent"; };
      f.textContent = (cables.length ? "MIDI-kabler: " + cables.join("; ") + ". " : "Ingen MIDI-enheter funnet. ")
        + (k.audio ? "Lydforsinkelse slik nettleseren oppgir den: " + ms(k.audio.baseLatency) + " + " + ms(k.audio.outputLatency) + " ut, " + (k.audio.sampleRate || "?") + " Hz. " : "")
        + "Kiosken meldte sist for " + age + " s siden.";
    }
    var lines = (m.messages || []).slice().reverse().map(function (x) {
      var d = new Date(x.at);
      var t = two(d.getHours()) + ":" + two(d.getMinutes()) + ":" + two(d.getSeconds()) + "." + String(1000 + d.getMilliseconds()).slice(1);
      return t + "  " + (x.port || "?") + "  " + x.bytes.map(hex).join(" ") + "  " + midiSays(x.bytes);
    });
    $("kset-mon-log").textContent = lines.length ? lines.join("\\n") : "Ingen meldinger ennå.";
  }
  function stopMon() {
    if (monTimer) clearInterval(monTimer);
    monTimer = null;
    $("kset-mon").hidden = true;
    $("kset-mon-toggle").textContent = "Vis MIDI-monitor";
  }
  $("kset-mon-toggle").addEventListener("click", function () {
    if (monTimer) { stopMon(); return; }
    monSince = Date.now();
    $("kset-mon").hidden = false;
    $("kset-mon-toggle").textContent = "Skjul MIDI-monitor";
    $("kset-mon-log").textContent = "Venter på kiosken …";
    monTimer = setInterval(function () {
      // A phone left open does not keep the kiosk sending for ever.
      if (Date.now() - monSince > 10 * 60000) { stopMon(); return; }
      if (!document.hidden) gearFetch();
    }, 1000);
    gearFetch();
  });

  // What the studio keeps (plan §9): his chop of a record, his own tracks and clips, his Syng med
  // songs, his band and its voice takes. Shown as a fact,
  // with the one way to clear it; the clear asks for a second tap, never a dialog.
  var madeArmed = null;
  function paintMade(on) {
    var box = $("kset-made");
    box.hidden = !on;
    if (!on) return;
    getJSON(ksetPath("/api/studio/admin")).then(function (c) {
      var f = $("kset-made-fact");
      var clips = c.clips || 0;
      f.textContent = (c.chop ? "Han har klippet en plate til pad-bank 2" : "Ingen klipp ennå") + ", " +
        (c.tracks === 1 ? "én egen låt" : c.tracks + " egne låter") + " og " +
        (clips === 1 ? "én bit han ville høre igjen" : clips + " biter han ville høre igjen") +
        " (platens egen lyd, noen sekunder hver, høyst 12). " +
        "Stemmer: " + (c.songs === 1 ? "én sang" : (c.songs || 0) + " sanger") + " (høyst 6, inntil 30 sekunder hver). " +
        "Bandet: " + (c.band ? "bandet hans er lagret" : "ikke noe band lagret") + ", " +
        (c.voices === 1 ? "ett stemmeopptak" : (c.voices || 0) + " stemmeopptak") + ". " +
        "Egne lyder: " + (c.pads || 0) + " av 16 pader. Lagret på serveren. " + whoHears(c.locked, "hans");
      $("kset-made-clear").hidden = !c.chop && !c.tracks && !clips && !c.songs && !c.voices && !c.band && !c.pads;
      paintOwn(c.pads || 0);
    }, function () { box.hidden = true; });
  }
  // His own sounds on the pads (studioPads.ts): heard and deleted one by one. The delete asks for a
  // second tap, like the one for all of it.
  var ownPlay = null;
  function hushOwn() { if (ownPlay) { ownPlay.a.pause(); ownPlay.b.textContent = "Spill av"; ownPlay = null; } }
  function paintOwn(n) {
    hushOwn();
    $("kset-own").hidden = !n;
    if (!n) { $("kset-own-list").textContent = ""; return; }
    getJSON(ksetPath("/api/studio/admin/pads")).then(function (out) {
      var list = $("kset-own-list");
      list.textContent = "";
      (out.pads || []).forEach(function (p) {
        var li = el("li"), what = el("span", null, "Pad " + (p.slot + 1) + " "), d = new Date(p.madeAt);
        what.appendChild(el("small", null, p.seconds.toFixed(1).replace(".", ",") + " s, " + d.toLocaleDateString("nb-NO", { day: "numeric", month: "short" }) +
          " kl. " + d.toLocaleTimeString("nb-NO", { hour: "2-digit", minute: "2-digit" })));
        var path = "/api/studio/admin/pads/" + p.slot, play = el("button", "btn", "Spill av"), del = el("button", "btn", "Slett"), armed = null;
        play.type = del.type = "button";
        play.setAttribute("aria-label", "Spill av pad " + (p.slot + 1)); del.setAttribute("aria-label", "Slett pad " + (p.slot + 1));
        play.addEventListener("click", function () {
          var mine = ownPlay && ownPlay.b === play;
          hushOwn();
          if (mine) return;
          var a = new Audio(ksetPath(path));
          ownPlay = { a: a, b: play }; play.textContent = "Stopp";
          a.onended = function () { if (ownPlay && ownPlay.a === a) hushOwn(); };
          a.play().catch(function (e) { if (ownPlay && ownPlay.a === a) { hushOwn(); kset.status.textContent = sayError("Får ikke spilt av. ", e.message); } });
        });
        del.addEventListener("click", function () {
          if (!armed) { del.textContent = "Trykk igjen"; armed = setTimeout(function () { armed = null; del.textContent = "Slett"; }, 4000); return; }
          clearTimeout(armed); armed = null; hushOwn();
          fetch(ksetPath(path), { method: "DELETE" }).then(function (r) {
            kset.status.textContent = r.ok ? "Slettet. Paden sovner igjen neste gang han spiller på lydene sine." : sayError("Ikke slettet. ", "HTTP " + r.status);
            paintMade(true);
          }, function (e) { kset.status.textContent = sayError("Ikke slettet. ", e.message); });
        });
        li.appendChild(what); li.appendChild(play); li.appendChild(del);
        list.appendChild(li);
      });
    }, function () { $("kset-own").hidden = true; });
  }
  $("kset-made-clear").addEventListener("click", function () {
    var b = $("kset-made-clear");
    if (!madeArmed) {
      b.textContent = "Trykk igjen for å slette";
      madeArmed = setTimeout(function () { madeArmed = null; b.textContent = "Slett alt han har laget i studioet"; }, 4000);
      return;
    }
    clearTimeout(madeArmed); madeArmed = null;
    b.textContent = "Slett alt han har laget i studioet";
    fetch(ksetPath("/api/studio/admin"), { method: "DELETE" }).then(function (r) {
      kset.status.textContent = r.ok ? "Slettet. Bank 2 har dyrelydene igjen når siden lastes på nytt." : sayError("Ikke slettet. ", "HTTP " + r.status);
      paintMade(true);
    }, function (e) { kset.status.textContent = sayError("Ikke slettet. ", e.message); });
  });
  function segPaint(seg, val) {
    Array.prototype.forEach.call(seg.children, function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-v") === val ? "true" : "false"); });
  }
  function putKset(patch, okText, needsReload) {
    var seq = ksetSeq;
    kset.status.textContent = "Lagrer …";
    return fetch(ksetPath("/api/settings"), {
      method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(patch)
    }).then(function (r) {
      return r.json().catch(function () { return { error: "HTTP " + r.status }; }).then(function (out) {
        if (!r.ok) throw new Error(out.error || "HTTP " + r.status);
        return out;
      });
    }, function (e) { throw new Error("Ingen kontakt med serveren: " + e.message); }).then(function (s) {
      if (seq !== ksetSeq) return;
      ksetNow = s;
      paintKset();
      var kiosk = kioskOf[scope || defaultId];
      // Sticky until used: a later save that needs no reload must not hide the one still due.
      ksetReload = ksetReload || needsReload;
      kset.status.textContent = okText + (ksetReload ? " Kiosken bruker det neste gang siden lastes." : "");
      kset.reload.hidden = !(ksetReload && kiosk);
      // And under the thumb: the line above may be a whole screen away from the tick that was made.
      if (needsReload && kiosk) toast(okText + " Kiosken bruker det neste gang siden lastes.", { action: "Last nå", ms: 6000, onAction: ksetReloadNow });
      else toast(okText, { ms: 2500 });
    }).catch(function (e) {
      if (seq !== ksetSeq) return;
      kset.status.textContent = sayError("Ikke lagret. ", e.message);
      showError(e.message);
      paintKset();
    });
  }
  kset.player.addEventListener("change", function () {
    var name = kset.player.options[kset.player.selectedIndex].textContent;
    // The list is asked for again, not the whole card: that wiped the answer, also when it was a no.
    putKset({ playerId: kset.player.value }, "Spiller nå på " + name + ".", false).then(function () { return loadPlayers(ksetSeq); }).then(loadNeeds);
  });
  $("kset-limit").addEventListener("change", function () {
    var n = Number($("kset-limit").value);
    putKset({ volumeLimit: n || null }, n === 100 ? "Ingen volumgrense nå." : n ? "Høyeste volum: " + n + "." : "Serverens grense gjelder.", false);
  });
  kset.theme.addEventListener("change", function () {
    if (!kset.theme.value) return;
    putKset({ theme: kset.theme.value }, "Tema: " + kset.theme.options[kset.theme.selectedIndex].textContent + ".", true);
  });
  $("kset-studio-on").addEventListener("change", function (ev) {
    putKset({ studioEnabled: ev.target.checked }, ev.target.checked ? "Studio er på." : "Studio er av.", true);
  });
  $("kset-mode").addEventListener("click", function (ev) {
    var b = ev.target.closest("button"); if (!b) return;
    putKset({ studioRecordMode: b.getAttribute("data-v") }, "Lagret.", false);
  });
  $("kset-mix").addEventListener("click", function (ev) {
    var b = ev.target.closest("button"); if (!b) return;
    putKset({ studioMix: Number(b.getAttribute("data-v")) }, "Lagret.", true);
  });
  $("kset-duck").addEventListener("click", function (ev) {
    var b = ev.target.closest("button"); if (!b) return;
    putKset({ studioDuckPercent: Number(b.getAttribute("data-v")) }, "Lagret.", false);
  });
  function ksetReloadNow() {
    var kiosk = kioskOf[scope || defaultId];
    if (!kiosk) return;
    kset.reload.disabled = true;
    sendKioskCommand(kiosk, "reload").then(function () {
      kset.reload.hidden = true; ksetReload = false;
      kset.status.textContent = kiosk + " laster siden på nytt innen et minutt.";
      toast(kset.status.textContent, { ms: 3000 });
      loadHealth();
    }).catch(function (e) { showError(e.message); }).then(function () { kset.reload.disabled = false; });
  }
  kset.reload.addEventListener("click", ksetReloadNow);

  var healthBtn = $("health"), healthPanel = $("health-panel");
  function loadHealth() {
    getJSON("/api/device/report").then(paintHealth).catch(function () { paintHealth(null, true); });
  }
  /** One kiosk's lines and how worried to be: ok, warn (look when you can) or bad (look now). */
  function kioskHealth(m) {
    var lines = [], level = "ok";
    function line(text, how) { lines.push({ text: text, how: how }); if (how === "bad") level = "bad"; else if (how === "warn" && level === "ok") level = "warn"; }
    function when(iso) {
      return new Date(iso).toLocaleString("nb-NO", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    }
    var quiet = quietFor(m), p = m.page;
    if (quiet) line("Stille. Sist hørt " + agoWords(quiet) + ". Er laptopen på, og på nettet? Knappene under virker ikke før den er det.", "bad");
    else if (p && !p.answers) line("Viser ikke Platebunken nå, eller svarer ikke" + (p.ageSec === null ? " (ikke siden serveren startet)" : " (sist " + agoWords(p.ageSec) + ")") + ". Er det ikke meningen: last siden på nytt.",
      p.ageSec === null || p.ageSec > PAGE_AWAY_S ? "warn" : null);
    else if (p && p.away) line("Er på " + p.away + " siden " + agoWords(p.ageSec) + ". Shift og Esc på maskinen går tilbake.");
    else if (p && p.old) line("Viser en side fra før siste oppdatering" + (p.version ? " (" + p.version + ")" : "") + ". Last siden på nytt for å få den nye.", "warn");
    else if (p) line("Viser den nyeste siden.");
    var b = m.battery;
    if (b) {
      var how = b.status === "Charging" ? "lader" : b.status === "Discharging" ? "går på batteri" : "hviler på laderen";
      var parts = ["Batteri " + b.level + "\\u00a0%", how];
      if (b.health !== null) parts.push("helse " + b.health + "\\u00a0%");
      if (b.limitEnd !== null) parts.push("lader til " + b.limitEnd + "\\u00a0%");
      var low = b.status === "Discharging" && b.level < 30;
      line(parts.join(" · "), low ? "bad" : (b.health !== null && b.health < 50) ? "warn" : null);
    }
    var sy = m.system;
    if (sy) {
      var u = [sy.lastUpgrade ? "Oppdatert " + when(sy.lastUpgrade) : "Oppdateringer: aldri registrert"];
      if (sy.pending === 0) u.push("ingen venter");
      else if (sy.pending !== null) u.push(sy.pending + " venter" + (sy.pendingSecurity ? " (" + sy.pendingSecurity + " sikkerhet)" : ""));
      if (sy.rebootNeeded) u.push("trenger omstart for ny kjerne");
      var old = !sy.lastUpgrade || Date.parse(sy.lastUpgrade) < Date.now() - 7 * 864e5;
      line(u.join(" · "), sy.rebootNeeded || ((sy.pendingSecurity || 0) > 0 && old) ? "warn" : null);
      if (sy.recoveries7d !== null) {
        line(sy.recoveries7d === 0 ? "Ingen frys siste 7 dager"
          : "Frøs " + sy.recoveries7d + " gang" + (sy.recoveries7d === 1 ? "" : "er") + " siste 7 dager, startet seg selv på nytt"
            + (sy.lastRecovery ? " · sist " + when(sy.lastRecovery) : ""), sy.recoveries7d > 0 ? "warn" : null);
      }
    }
    return { lines: lines, level: level };
  }

  /** Whose screen a kiosk is: "kiosk-2 · Navnets vegg", "kiosk-1 · bunken hans". */
  function kioskName(m) {
    if (!m.kiosk) return "Ukjent kiosk (meldt fra før den fikk navn)";
    if (!m.profileLabel) return m.kiosk;
    return m.kiosk + " · " + (m.default ? "bunken hans" : m.profileLabel + "s vegg");
  }

  var RANK = { ok: 0, warn: 1, bad: 2 };
  function paintHealth(r, failed) {
    var list = (r && r.machines) || (r && r.machine ? [Object.assign({ kiosk: "" }, r.machine)] : []);
    var level = failed || !list.length ? "warn" : "ok", worst = [];
    kiosksFailed = !!failed;
    if (!failed) kiosksNow = list;
    paintSum();
    // Not under a finger: a button that waits for its second tap is left alone, and one in use keeps the light.
    if (healthPanel.querySelector(".armed, :disabled")) return;
    var held = healthPanel.contains(document.activeElement) ? document.activeElement.getAttribute("data-act") : null;
    healthPanel.textContent = "";
    if (failed) healthPanel.appendChild(el("p", "since", "Fikk ikke hentet status fra serveren."));
    else if (!list.length) healthPanel.appendChild(el("p", "since", "Ingen kiosk har meldt fra ennå."));
    kioskOf = {};
    list.forEach(function (m) { if (m.kiosk) kioskOf[m.profile || defaultId] = m.kiosk; });
    if (defaultId) paintScope();
    list.forEach(function (m) {
      var h = kioskHealth(m);
      if (RANK[h.level] > RANK[level]) level = h.level;
      if (h.level !== "ok") worst.push(m.kiosk || "ukjent");
      var box = el("div", "kiosk"); box.setAttribute("data-kiosk", m.kiosk);
      var head = el("div", "kiosk-h");
      var dot = el("i"); dot.setAttribute("data-level", h.level);
      head.appendChild(dot);
      head.appendChild(el("b", null, kioskName(m)));
      head.appendChild(el("span", null, "hørt " + agoWords(typeof m.heardSec === "number" ? m.heardSec : m.ageMin * 60)));
      box.appendChild(head);
      var lines = el("div", "since");
      h.lines.forEach(function (l) {
        var p = el("p", null, l.text);
        if (l.how) p.className = l.how;
        lines.appendChild(p);
      });
      box.appendChild(lines);
      if (m.kiosk) box.appendChild(kioskActs(m));
      healthPanel.appendChild(box);
    });
    healthBtn.setAttribute("data-level", level);
    // The dot says how it is and the words what it opens: what needs somebody stands in the summary.
    $("health-word").textContent = list.length === 1 ? "Kiosken" : "Kioskene";
    healthBtn.setAttribute("aria-label", $("health-word").textContent + ": " + (failed ? "ukjent" : !list.length ? "ingen har meldt fra ennå"
      : level === "ok" ? "alt i orden" : "se på " + worst.join(" og ")) + ". Vis detaljer.");
    var again = held && healthPanel.querySelector('[data-act="' + held + '"]');
    if (again) again.focus();
  }
  /*
   * Reload, restart Chromium, reboot: queued here, picked up by the laptop's freeze watch
   * within a minute (kioskCommands.ts). Reboot takes a second tap. Angre while it waits.
   */
  var CMD_WORD = { reload: "Last siden på nytt", restart: "Start nettleseren på nytt", reboot: "Start maskinen på nytt" };
  var CMD_SOON = { reload: "laster siden på nytt", restart: "starter nettleseren på nytt", reboot: "starter på nytt" };
  var CMD_DONE = { reload: "laste siden på nytt", restart: "starte nettleseren på nytt", reboot: "starte maskinen på nytt" };
  function clock(ms) { var d = new Date(ms); return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); }
  function cmdLine(c) {
    if (!c) return null;
    var what = CMD_DONE[c.command] || c.command;
    if (c.state === "waiting") return "Bedt om å " + what + " kl. " + clock(c.queuedAt) + ". Kiosken henter det innen et minutt.";
    if (c.state === "taken") return "Kiosken hentet «" + what + "» kl. " + clock(c.takenAt) + ".";
    return "«" + what + "» ble aldri hentet: kiosken svarte ikke på ti minutter. Er den på?";
  }
  /** Queue a kiosk command. The login is the cookie; nothing to ask for here. */
  function sendKioskCommand(kiosk, cmd) {
    return post("/api/review/kiosk-command", { kiosk: kiosk, command: cmd });
  }

  function kioskActs(m) {
    var wrap = el("div");
    var line = cmdLine(m.command);
    var note = el("p", "kiosk-cmd", line || "");
    note.hidden = !line;
    var acts = el("div", "kiosk-acts");
    ["reload", "restart", "reboot"].forEach(function (cmd) {
      // The one that puts an old page, or one that is away, right.
      var b = button("btn" + (cmd === "reload" && m.page && (m.page.old || !m.page.answers) && !quietFor(m) && !underWay(m) ? " yes" : ""), CMD_WORD[cmd]);
      b.setAttribute("data-act", m.kiosk + "." + cmd);
      b.setAttribute("aria-label", CMD_WORD[cmd] + ", " + m.kiosk);
      var timer = null;
      b.addEventListener("click", function () {
        if (cmd === "reboot" && !b.classList.contains("armed")) {
          b.classList.add("armed");
          b.textContent = "Trykk igjen: start " + m.kiosk + " på nytt";
          b.setAttribute("aria-label", b.textContent);
          timer = setTimeout(function () { b.classList.remove("armed"); b.textContent = CMD_WORD[cmd]; b.setAttribute("aria-label", CMD_WORD[cmd] + ", " + m.kiosk); }, 5000);
          return;
        }
        clearTimeout(timer);
        b.classList.remove("armed");
        b.textContent = CMD_WORD[cmd];
        b.disabled = true;
        sendKioskCommand(m.kiosk, cmd).then(function (q) {
          note.textContent = cmdLine({ command: cmd, state: "waiting", queuedAt: q.queuedAt });
          note.hidden = false;
          toast(m.kiosk + " " + CMD_SOON[cmd] + " innen et minutt.", {
            action: "Angre", ms: 8000, onAction: function () {
              post("/api/review/kiosk-command", { kiosk: m.kiosk, cancel: q.id }).then(function () {
                note.hidden = true;
                loadHealth();
                toast("Avbrutt. Kiosken gjør ingenting.", { ms: 2500 });
              }).catch(function () { toast("For sent: kiosken har allerede hentet det.", { bad: true }); });
            }
          });
        }).catch(function (e) { showError(e.message); }).then(function () { b.disabled = false; loadHealth(); });
      });
      acts.appendChild(b);
    });
    wrap.appendChild(acts);
    wrap.appendChild(note);
    return wrap;
  }

  healthBtn.addEventListener("click", function () {
    openKiosks(healthPanel.hidden);
  });

  function renderStats(s) {
    statsBody.textContent = "";
    if (!s.plays || !s.plays.all) {
      var e = el("p", "empty");
      e.appendChild(el("b", null, "Ingen avspillinger ennå"));
      e.appendChild(document.createTextNode(
        "Tallene dukker opp her når " + hn() + " har begynt å velge plater selv. Bare det " + hn() + " trykker på teller — ikke det som spiller videre av seg selv."));
      statsBody.appendChild(e);
      return;
    }
    var w = windowWord(s.days);

    var tiles = el("div", "tiles");
    // Listening time is newer than the play log: a store from before it has no rows, and an
    // older server sends no field at all. Both read as "not counted yet", never as zero.
    var L = s.listening && s.listening.since ? s.listening : null;
    tiles.appendChild(tile(s.plays.today, "avspillinger i dag"));
    tiles.appendChild(tile(s.plays.week, "avspillinger, 7 dager"));
    tiles.appendChild(tile(s.plays.month, "avspillinger, 30 dager"));
    tiles.appendChild(tile(L ? duration(L.windowSec) : "—", "lyttetid, " + w));
    tiles.appendChild(tile(s.discovered, "oppdaget selv, " + w, { hero: true }));
    tiles.appendChild(tile(s.crate.played, "plater i bunken er spilt", {
      small: " av " + s.crate.size, meter: s.crate.size ? s.crate.played / s.crate.size : 0
    }));
    tiles.appendChild(tile(s.crate.likes, "spor " + hn() + " har likt"));
    tiles.appendChild(tile(L && L.listens ? Math.round(L.completed / L.listens * 100) + " %" : "—",
      "av sporene hørt ferdig, " + w));
    statsBody.appendChild(tiles);
    statsBody.appendChild(listeningSplit(s.listening, w));

    // The month, always.
    var daily = s.daily || [];
    var dsec = L && L.dailySec ? L.dailySec : null;
    var dc = columns(daily.map(function (d) { return d.plays; }), function (i) { return dayLabel(daily[i].day); },
      daily.length - 1, dsec ? function (i) { return dsec[i] ? " · " + duration(dsec[i]) : ""; } : null);
    var chart = el("div", "chart");
    var cap = el("div", "chart-cap");
    cap.appendChild(el("span", null, plays(s.plays.month) + (L ? " · " + duration(L.monthSec) : "")));
    cap.appendChild(el("span", null, "høyest " + dc.max + " på en dag"));
    chart.appendChild(cap);
    chart.appendChild(dc.node);
    var ax = el("div", "axis");
    ax.appendChild(el("span", null, daily.length ? dayLabel(daily[0].day) : ""));
    ax.appendChild(el("span", null, "i dag"));
    chart.appendChild(ax);
    statsBody.appendChild(section("Siste 30 dager", chart));

    var hours = s.hours || [];
    var hc = columns(hours, function (i) { return (i < 10 ? "0" : "") + i + ":00"; }, -1);
    var hchart = el("div", "chart");
    hchart.appendChild(hc.node);
    var hax = el("div", "axis");
    ["00", "06", "12", "18", "23"].forEach(function (h) { hax.appendChild(el("span", null, h)); });
    hchart.appendChild(hax);
    statsBody.appendChild(section("Når på døgnet · " + w, hchart));

    var two = el("div", "two");
    var albums = el("div", "ranks");
    var amax = s.topAlbums.length ? s.topAlbums[0].plays : 0;
    s.topAlbums.forEach(function (a) {
      albums.appendChild(rankRow(a, el("div", "artist", a.title), el("div", "sub", a.artist), a.plays, amax, true));
    });
    if (!s.topAlbums.length) albums.appendChild(quiet("Ingenting spilt i denne perioden."));
    two.appendChild(section("Mest spilte plater", albums));

    var tracks = el("div", "ranks");
    var tmax = s.topTracks.length ? s.topTracks[0].plays : 0;
    s.topTracks.forEach(function (t) {
      tracks.appendChild(rankRow(t, el("div", "track", t.n + ". " + t.title),
        el("div", "sub", pair(t.artist, t.albumTitle)), t.plays, tmax, true));
    });
    if (!s.topTracks.length) tracks.appendChild(quiet("Ingen enkeltspor spilt i denne perioden."));
    two.appendChild(section("Mest spilte spor", tracks));
    statsBody.appendChild(two);

    var two2 = el("div", "two");
    var artists = el("div", "ranks");
    var rmax = s.topArtists.length ? s.topArtists[0].plays : 0;
    s.topArtists.forEach(function (a) {
      artists.appendChild(rankRow(null, el("div", "artist", a.artist), null, a.plays, rmax, false));
    });
    if (!s.topArtists.length) artists.appendChild(quiet("Ingenting spilt i denne perioden."));
    two2.appendChild(section("Artister", artists));

    /**
     * First plays, with where each record came from. "oppdaget" is the one that matters:
     * a record the curation worker found and he chose — PRODUCT.md's success measure.
     */
    var firsts = el("div", "ranks discs");
    var fp = s.firstPlays || [];
    function drawFirsts(limit) {
      firsts.textContent = "";
      fp.slice(0, limit).forEach(function (f) {
        var row = el("div", "rank");
        row.appendChild(art(f, "art"));
        var t = el("div", "t");
        t.appendChild(el("div", "artist", f.title));
        t.appendChild(el("div", "sub", f.artist));
        row.appendChild(t);
        var right = el("div", "c");
        var src = FIRST_SOURCE[f.source] || [f.source, ""];
        right.appendChild(el("span", "chip " + src[1], src[0]));
        right.appendChild(el("div", "when", shortDate(f.firstPlayed)));
        row.appendChild(right);
        firsts.appendChild(row);
      });
      if (fp.length > limit) {
        var more = button("btn more-btn", "Vis alle " + fp.length);
        more.addEventListener("click", function () { drawFirsts(fp.length); });
        firsts.appendChild(more);
      }
      if (!fp.length) firsts.appendChild(quiet("Ingen nye plater spilt for første gang " + (s.days ? "i denne perioden." : "ennå.")));
    }
    drawFirsts(FIRST_MAX);
    two2.appendChild(section("Første gang spilt (" + fp.length + ")", firsts));
    statsBody.appendChild(two2);
  }

  /* ── keyboard, for the desk ───────────────────────────────────────
   * Small on purpose: / to type, j and k to move, o to open, y and n to decide. Never while
   * focus is in a text field, so typing "jenny" into the filter does not approve anything.
   */
  document.addEventListener("keydown", function (ev) {
    if (app.hidden || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    var t = ev.target;
    var typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
    if (typing) { if (ev.key === "Escape") t.blur(); return; }
    if (ev.key === "/") {
      ev.preventDefault();
      if (current === "stats") show("search", false);
      (current === "search" ? searchQ : current === "crate" ? crateFilter : filterIn).focus();
      return;
    }
    if (current !== "queue") return;
    var vis = visibleRows();
    if (ev.key === "j" || ev.key === "k") {
      if (!vis.length) return;
      ev.preventDefault();
      var at = curUri && rows[curUri] ? vis.indexOf(rows[curUri].node) : -1;
      var to = at < 0 ? 0 : Math.max(0, Math.min(vis.length - 1, at + (ev.key === "j" ? 1 : -1)));
      setCur(uriOf(vis[to]));
      try { vis[to].scrollIntoView({ block: "nearest" }); } catch (e) { /* old engine */ }
    } else if ((ev.key === "y" || ev.key === "n") && curUri && rows[curUri]) {
      ev.preventDefault();
      decide(rows[curUri], ev.key === "y" ? "approved" : "rejected");
    } else if (ev.key === "o" && curUri && rows[curUri]) {
      ev.preventDefault();
      toggle(rows[curUri]);
    }
  });

  /* ── Videoer (server videoRoutes.ts) ──────────────────────────────
   * His music videos: YouTube links pasted here are fetched by the server (yt-dlp), put in the
   * Jellyfin folder, and added to the owner's playlist. The list below IS that playlist: what is
   * on it reaches his kiosk, and "Fjern fra lista" hides a video without deleting the file.
   * Shown only for the profile the server names (VIDEO_PROFILE_ID). Polled while a job runs.
   */
  var videoProfile = null, vidTimer = null, vidBusy = false;
  var VID_STATE = { venter: "Venter", henter: "Henter", konverterer: "Konverterer", i_jellyfin: "I Jellyfin", til_godkjenning: "Til godkjenning", "på_lista": "På lista", feilet: "Feilet" };
  function vidLen(s) {
    if (s === null || s === undefined) return "";
    s = Math.round(s);
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }
  function vidClock(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return shortDate(iso) + " kl. " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }
  function vidPoll(on) {
    clearTimeout(vidTimer);
    vidTimer = on && current === "videos" && !document.hidden ? setTimeout(loadVideos, 5000) : null;
  }
  /** One button that needs a second tap: the first arms it and says what the second will do. */
  function twoStep(label, armedLabel, run) {
    var b = button("btn", label), t = null;
    b.addEventListener("click", function () {
      if (b.className.indexOf("armed") < 0) {
        b.className = "btn armed"; b.textContent = armedLabel;
        t = setTimeout(function () { b.className = "btn"; b.textContent = label; }, 5000);
        return;
      }
      clearTimeout(t);
      b.disabled = true;
      run(b);
    });
    return b;
  }
  /** The server's English for the few things a parent can run into here, in Norwegian. */
  function vidSay(msg) {
    var m = String(msg || "");
    if (m === "not waiting for approval") return "Den venter ikke på godkjenning lenger. Last siden på nytt.";
    if (m === "not on the list" || m === "not in the playlist") return "Den er ikke på lista lenger. Last siden på nytt.";
    if (m === "Ukjent bilde.") return "Fant ikke det bildet. Velg et annet.";
    if (m === "Ukjent plate.") return "Fant ikke den plata. Velg en annen.";
    return m;
  }
  function vidAct(path, payload, said, b) {
    post(path, payload).then(function () { if (said) toast(said, { ms: 3500 }); loadVideos(); loadNeeds(); })
      .catch(function (e) { if (b) b.disabled = false; showError(vidSay(e.message)); });
  }
  var vidAgain = false;
  function loadVideos() {
    if (vidBusy) { vidAgain = true; return; }
    vidBusy = true;
    vidAgain = false;
    getJSON("/api/review/videos").then(function (out) {
      if (!out || out.ok === false) throw new Error((out && out.error) || "Ikke tilgjengelig.");
      vidLast = out;
      paintVideos(out);
      var running = out.busy || !!(out.sync && (out.sync.syncing || out.sync.converting)) || (out.imports || []).some(function (r) {
        return r.state === "venter" || r.state === "henter" || r.state === "konverterer" || (r.state === "i_jellyfin" && !r.jellyfinId);
      }) || (out.list || []).some(function (v) { return !v.ready && !v.failed; }) || !!(out.suggestions && out.suggestions.running);
      vidPoll(running);
    }).catch(function (e) {
      $("vid-list").textContent = "";
      $("vid-list").appendChild(el("p", "hint", sayError("Kunne ikke hente videolisten. ", e.message)));
      vidSig.list = "";
    }).then(function () { vidBusy = false; if (vidAgain) loadVideos(); });
  }

  /*
   * What the parent is choosing, kept across the 5-second repaints: the picture and record picked
   * for a video waiting for approval, and the open "Endre" box of a list row. A section is only
   * redrawn when its data changed, so an open <select> or a playing clip is not torn away.
   * Record values in the selects: a uri, "" for none, "*" for the server's own match (null).
   */
  var vidPick = {}, vidEdit = {}, vidSig = { wait: "", list: "" }, vidLast = null, vidHours = null, vidHoursDirty = false;
  function vidRecName(r) { return (r.artist || "—") + " – " + r.title; }
  function vidRecordSelect(records, hay, lead, value) {
    var sel = el("select", "vid-sel");
    sel.setAttribute("aria-label", "Plate");
    lead.forEach(function (o) { var opt = el("option", null, o[1]); opt.value = o[0]; sel.appendChild(opt); });
    var h = fold(hay), near = [], rest = [];
    records.slice().sort(function (a, b) {
      return fold(a.artist).localeCompare(fold(b.artist), "nb") || fold(a.title).localeCompare(fold(b.title), "nb");
    }).forEach(function (r) {
      var a = fold(r.artist);
      (a.length > 1 && h.indexOf(a) >= 0 ? near : rest).push(r);
    });
    function group(label, rs) {
      if (!rs.length) return;
      var g = el("optgroup");
      g.label = label;
      rs.forEach(function (r) { var o = el("option", null, vidRecName(r)); o.value = r.uri; g.appendChild(o); });
      sel.appendChild(g);
    }
    group("Samme artist", near);
    group(near.length ? "Alle andre plater" : "Alle platene", rest);
    sel.value = value;
    if (sel.value !== value) sel.selectedIndex = 0;
    return sel;
  }
  /** The picture picker, which is also the strip of frames: YouTube's thumbnail (null), then each frame (its index). */
  function vidStrip(thumb, frames, picked, onPick) {
    var strip = el("div", "vid-strip"), tiles = [];
    strip.setAttribute("role", "group");
    strip.setAttribute("aria-label", "Bildet han ser");
    function tile(src, value, label) {
      var b = button("vid-pick"), img = el("img");
      img.src = src; img.alt = ""; img.loading = "lazy"; img.decoding = "async";
      b.appendChild(img);
      if (label) b.appendChild(el("span", "tag", label));
      b.setAttribute("aria-label", label || "Bilde " + (value + 1));
      b.setAttribute("aria-pressed", String(value === picked));
      b.addEventListener("click", function () {
        tiles.forEach(function (t) { t.setAttribute("aria-pressed", String(t === b)); });
        onPick(value);
      });
      tiles.push(b);
      strip.appendChild(b);
    }
    if (thumb) tile(thumb, null, "YouTube");
    (frames || []).forEach(function (f, i) { tile(f, i, null); });
    return strip;
  }
  /** The silent preview clip: plays under the mouse, and on a tap. */
  function vidPreview(src, poster) {
    var v = el("video", "vid-prev");
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = "none";
    v.setAttribute("muted", ""); v.setAttribute("playsinline", "");
    if (poster) v.poster = poster;
    v.src = src;
    v.setAttribute("aria-label", "Klipp fra videoen. Trykk for å spille.");
    function play() { var pr = v.play(); if (pr && pr.catch) pr.catch(function () { /* not allowed yet */ }); }
    v.addEventListener("pointerenter", function (ev) { if (ev.pointerType === "mouse") play(); });
    v.addEventListener("pointerleave", function (ev) { if (ev.pointerType === "mouse") v.pause(); });
    v.addEventListener("click", function () { if (v.paused) play(); else v.pause(); });
    return v;
  }
  function vidWaitCard(r, records) {
    var name = r.title || r.youtubeId;
    var pick = vidPick[r.id] || (vidPick[r.id] = { picture: null, record: r.suggested ? r.suggested.uri : "*" });
    var card = el("div", "vid-card");
    var head = el("div", "vid-head");
    if (r.preview) head.appendChild(vidPreview(r.preview, r.thumbnail));
    else {
      var img = el("img", "vid-prev");
      img.alt = ""; img.loading = "lazy";
      if (r.thumbnail) img.src = r.thumbnail;
      head.appendChild(img);
    }
    var meta = el("div", "meta");
    meta.appendChild(el("div", "artist", name));
    meta.appendChild(el("div", "sub", [r.channel, r.durationS ? vidLen(r.durationS) : ""].filter(Boolean).join(" · ")));
    if (!(r.frames || []).length) meta.appendChild(el("div", "detail", "Ingen bilder fra videoen ennå."));
    head.appendChild(meta);
    card.appendChild(head);
    card.appendChild(vidStrip(r.thumbnail, r.frames, pick.picture, function (n) { pick.picture = n; }));
    var lead = r.suggested ? [[r.suggested.uri, "Foreslått: " + vidRecName(r.suggested)]] : [["*", "Ingen forslag: serveren velger"]];
    lead.push(["", "Ingen plate"]);
    var sel = vidRecordSelect(records, (r.channel || "") + " " + (r.title || ""), lead, pick.record);
    sel.addEventListener("change", function () { pick.record = sel.value; });
    card.appendChild(sel);
    var acts = el("div", "vid-acts");
    var ok = button("btn yes", "Godkjenn");
    ok.addEventListener("click", function () {
      ok.disabled = true;
      var payload = { importId: r.id, picture: pick.picture };
      if (pick.record !== "*") payload.record = pick.record;
      post("/api/review/videos/approve", payload).then(function () {
        delete vidPick[r.id];
        toast("Godkjent: " + name + ". Den er på lista.", { ms: 3500 });
        loadVideos();
      }).catch(function (e) { ok.disabled = false; showError(vidSay(e.message)); });
    });
    acts.appendChild(ok);
    var no = twoStep("Avvis", "Avvise? Fila slettes", function (b) {
      post("/api/review/videos/reject", { importId: r.id }).then(function () {
        delete vidPick[r.id];
        toast("Avvist og slettet: " + name, { ms: 3500 });
        loadVideos();
      }).catch(function (e) { b.disabled = false; showError(vidSay(e.message)); });
    });
    no.className = "btn danger";
    acts.appendChild(no);
    card.appendChild(acts);
    return card;
  }
  /** The "Endre" box of a list row: the same picture picker and record select. */
  function vidEditBox(v, records) {
    var ed = vidEdit[v.id];
    var box = el("div", "vid-edit");
    box.appendChild(el("div", "field-label", "Bildet han ser"));
    if (v.cover || (v.frames || []).length) box.appendChild(vidStrip(v.cover, v.frames, ed.picture, function (n) { ed.picture = n; }));
    else box.appendChild(el("p", "hint", "Ingen bilder fra denne videoen."));
    box.appendChild(el("div", "field-label", "Plata den hører til"));
    var auto = v.record && v.record.auto ? "Automatisk: " + vidRecName(v.record) : "Automatisk (ingen passer nå)";
    var sel = vidRecordSelect(records, (v.artist || "") + " " + (v.title || ""), [["*", auto], ["", "Ingen plate"]], ed.record);
    sel.addEventListener("change", function () { ed.record = sel.value; });
    box.appendChild(sel);
    var acts = el("div", "vid-acts");
    var save = button("btn yes", "Lagre");
    save.addEventListener("click", function () {
      save.disabled = true;
      post("/api/review/videos/choice", { id: v.id, record: ed.record === "*" ? null : ed.record, picture: ed.picture }).then(function () {
        delete vidEdit[v.id];
        vidSig.list = "";
        toast("Lagret: " + v.title, { ms: 3000 });
        loadVideos();
      }).catch(function (e) { save.disabled = false; showError(vidSay(e.message)); });
    });
    var cancel = button("btn", "Avbryt");
    cancel.addEventListener("click", function () { delete vidEdit[v.id]; vidSig.list = ""; if (vidLast) paintVideos(vidLast); });
    acts.appendChild(save);
    acts.appendChild(cancel);
    box.appendChild(acts);
    return box;
  }
  function vidPlays(n) { return n === 0 ? "Ikke sett ennå" : n === 1 ? "Sett 1 gang" : "Sett " + n + " ganger"; }
  function paintVidSettings(o) {
    $("vid-on").checked = !!o.enabled;
    vidHours = o.hours || null;
    if (!vidHoursDirty) {
      $("vid-always").checked = !vidHours;
      $("vid-hours-row").hidden = !vidHours;
      if (vidHours) { $("vid-from").value = vidHours.from; $("vid-to").value = vidHours.to; }
    }
    var bed = ((needs && needs.bedtime) || []).filter(function (b) { return b.profile === o.profileId; })[0], night = bed ? bed.tonight : "none";
    var say = night === "asleep" ? "Stengt nå: det er leggetid til " + bed.until + "." + (vidHours ? " Ellers åpent " + vidHours.from + "–" + vidHours.to + "." : "")
      : (!vidHours ? "Åpent hele dagen" : (o.openNow ? "Åpent nå" : "Stengt nå") + " (" + vidHours.from + "–" + vidHours.to + ")") + (night === "tonight" ? ", til leggetid " + bed.from + "." : ".");
    if (!o.enabled) say += " Videoene er av, så han ser dem ikke uansett.";
    $("vid-open").textContent = say;
  }
  /*
   * Suggestions from his records (server videoSuggest.ts): one search per song he plays most.
   * "Hent" imports it like a pasted link; "Ikke denne" hides it for good. Redrawn only on change.
   */
  var vidFolSig = "";
  function paintFollows(list) {
    var sig = JSON.stringify(list || []);
    if (sig === vidFolSig) return;
    vidFolSig = sig;
    var box = $("vid-fol");
    box.textContent = "";
    $("vid-fol-check").hidden = !(list || []).length;
    $("vid-fol-label").textContent = (list || []).length ? "Følg en spilleliste til" : "Følg en YouTube-spilleliste";
    if (!(list || []).length) box.appendChild(el("p", "hint", "Ingen ennå."));
    (list || []).forEach(function (f) {
      var row = el("div", "mini week-row");
      var meta = el("div", "meta");
      meta.appendChild(el("div", "artist", f.title || f.listId));
      meta.appendChild(el("div", "sub", f.count + (f.count === 1 ? " video" : " videoer") + (f.checkedAt ? " · sjekket " + vidClock(f.checkedAt) : "")));
      var link = el("a", "detail", f.url);
      link.href = f.url; link.target = "_blank"; link.rel = "noopener noreferrer";
      link.style.wordBreak = "break-all";
      meta.appendChild(link);
      if (f.error) meta.appendChild(el("div", "detail vid-err", vidSay(f.error)));
      row.appendChild(meta);
      var btns = el("div", "week-btns");
      btns.appendChild(twoStep("Slutt å følge", "Slutte? Videoene blir", function (b) {
        vidAct("/api/review/videos/unfollow", { listId: f.listId }, "Følger ikke lenger: " + (f.title || f.listId), b);
      }));
      row.appendChild(btns);
      box.appendChild(row);
    });
  }
  $("vid-fol-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var url = $("vid-fol-url").value.trim();
    if (!url) return;
    var go = $("vid-fol-go"), st = $("vid-fol-status");
    go.disabled = true;
    st.textContent = "";
    st.appendChild(el("span", "spin"));
    st.appendChild(document.createTextNode(" Leser spillelisten …"));
    post("/api/review/videos/follow", { url: url }).then(function (out) {
      $("vid-fol-url").value = "";
      st.textContent = "Følger «" + (out.follow.title || out.follow.listId) + "»: " + out.follow.count + " videoer hentes og venter på godkjenning.";
      loadVideos();
    }).catch(function (e) { st.textContent = sayError("Ikke fulgt. ", e.message); })
      .then(function () { go.disabled = false; });
  });
  $("vid-fol-check").addEventListener("click", function () {
    var b = $("vid-fol-check");
    b.disabled = true;
    post("/api/review/videos/follow/check", {}).then(function () {
      toast("Ser etter nye videoer …", { ms: 2500 });
      setTimeout(function () { b.disabled = false; loadVideos(); }, 4000);
    }).catch(function (e) { b.disabled = false; showError(e.message); });
  });

  var vidSugSig = "";
  function paintSuggestions(sg) {
    var box = $("vid-sug"), st = $("vid-sug-status"), go = $("vid-sug-go");
    $("vid-sug-hint").hidden = !sg;
    if (!sg) { $("vid-sug-h").hidden = go.parentNode.hidden = true; box.textContent = ""; return; }
    go.disabled = !!sg.running;
    st.textContent = sg.running
      ? "Leter … " + (sg.progress ? sg.progress.done + " av " + sg.progress.of + " sanger" : "")
      : sg.error && !(sg.items || []).length ? sayError("Fant ingen. ", sg.error)
      : sg.at ? (sg.items || []).length + " forslag, funnet " + vidClock(sg.at) + "." : "Ingen søk ennå.";
    var sig = JSON.stringify([sg.items || [], !!sg.running, sg.at]);
    if (sig === vidSugSig) return;
    vidSugSig = sig;
    box.textContent = "";
    if (sg.at && !(sg.items || []).length && !sg.running) box.appendChild(el("p", "hint", "Ingen nye forslag. Han må spille litt mer, eller du har hentet alt som ble funnet."));
    (sg.items || []).forEach(function (x) {
      var row = el("div", "mini week-row");
      row.appendChild(art({ cover: { sm: x.thumbnail, lg: x.thumbnail } }, "art vid"));
      var meta = el("div", "meta");
      meta.appendChild(el("div", "artist", x.title));
      meta.appendChild(el("div", "sub", (x.channel || "—") + (x.durationS ? " · " + vidLen(x.durationS) : "")));
      meta.appendChild(el("div", "detail", x.song
        ? "Til «" + x.song + "» av " + x.artist + (x.plays ? ", spilt " + x.plays + (x.plays === 1 ? " gang" : " ganger") : "")
        : "Fra " + x.artist + ", som han spiller"));
      row.appendChild(meta);
      var btns = el("div", "week-btns");
      var get = button("btn yes", "Hent");
      get.addEventListener("click", function () {
        get.disabled = true;
        vidAct("/api/review/videos/import", { text: x.url }, "Hentes: " + x.title, get);
      });
      var no = button("btn", "Ikke denne");
      no.addEventListener("click", function () {
        no.disabled = true;
        vidAct("/api/review/videos/suggest/skip", { youtubeId: x.youtubeId }, "", no);
      });
      btns.appendChild(get);
      btns.appendChild(no);
      row.appendChild(btns);
      box.appendChild(row);
    });
  }
  $("vid-jf-check").addEventListener("click", function () {
    var b = $("vid-jf-check");
    b.disabled = true;
    $("vid-jf-status").textContent = "Spør Jellyfin …";
    post("/api/review/videos/find", {}).then(function (out) {
      $("vid-jf-status").textContent = out.found ? (out.found === 1 ? "Fant 1." : "Fant " + out.found + ".") : "Ikke funnet ennå. Har Jellyfin skannet ferdig?";
      loadVideos();
    }).catch(function (e) { $("vid-jf-status").textContent = sayError("", e.message); })
      .then(function () { b.disabled = false; });
  });
  $("vid-sug-go").addEventListener("click", function () {
    var b = $("vid-sug-go");
    b.disabled = true;
    $("vid-sug-status").textContent = "Leter …";
    post("/api/review/videos/suggest", {}).then(function () { loadVideos(); })
      .catch(function (e) { b.disabled = false; $("vid-sug-status").textContent = sayError("Ikke startet. ", e.message); });
  });

  function paintVideos(out) {
    $("vid-list-h").textContent = "På lista " + hns();
    paintVidSettings(out);
    paintSuggestions(out.suggestions);
    paintFollows(out.follows);
    var records = out.records || [];
    var recSig = records.map(function (x) { return x.uri; }).join("|");
    // Waiting for the parent: nothing reaches him before "Godkjenn".
    var waiting = (out.imports || []).filter(function (r) { return r.state === "til_godkjenning"; });
    var wsig = JSON.stringify(waiting) + recSig;
    if (wsig !== vidSig.wait) {
      vidSig.wait = wsig;
      var w = $("vid-wait");
      w.textContent = "";
      $("vid-wait-h").hidden = $("vid-wait-hint").hidden = !waiting.length;
      var keep = {};
      waiting.forEach(function (r) { keep[r.id] = true; w.appendChild(vidWaitCard(r, records)); });
      Object.keys(vidPick).forEach(function (k) { if (!keep[k]) delete vidPick[k]; });
    }
    // The queue: what is on its way, and what failed with why.
    var q = $("vid-queue");
    q.textContent = "";
    var rows = (out.imports || []).filter(function (r) { return r.state !== "på_lista" && r.state !== "til_godkjenning"; });
    $("vid-queue-h").hidden = !rows.length;
    $("vid-jf").hidden = !rows.some(function (r) { return r.state === "i_jellyfin" && !r.jellyfinId; });
    rows.forEach(function (r) {
      var row = el("div", "mini week-row");
      row.appendChild(art(r.thumbnail ? { cover: { sm: r.thumbnail, lg: r.thumbnail } } : null, "art vid"));
      var meta = el("div", "meta");
      meta.appendChild(el("div", "artist", r.title || r.youtubeId));
      var word = r.state === "i_jellyfin" && !r.jellyfinId ? "Venter på Jellyfin" : (VID_STATE[r.state] || r.state);
      var sub = word + (r.channel ? " · " + r.channel : "") + (r.durationS ? " · " + vidLen(r.durationS) : "");
      meta.appendChild(el("div", "sub", sub));
      if (r.state === "feilet" && r.error) meta.appendChild(el("div", "detail vid-err", r.error));
      if (r.state === "i_jellyfin" && r.jellyfinId) meta.appendChild(el("div", "detail", "Ikke på lista. Legg den til i Jellyfin om han skal se den."));
      row.appendChild(meta);
      var btns = el("div", "week-btns");
      if (r.state === "henter" || r.state === "konverterer") btns.appendChild(el("span", "spin"));
      if (r.state === "feilet") {
        var again = button("btn", "Prøv igjen");
        again.addEventListener("click", function () { again.disabled = true; vidAct("/api/review/videos/retry", { id: r.id }, "Prøver igjen: " + (r.title || r.youtubeId), again); });
        btns.appendChild(again);
      }
      row.appendChild(btns);
      q.appendChild(row);
    });
    // The playlist, in its order: what reaches his kiosk.
    var items = out.list || [];
    var lsig = JSON.stringify(items) + recSig + "#" + Object.keys(vidEdit).join(",");
    if (lsig !== vidSig.list) { vidSig.list = lsig; paintVidList(items, records); }
    var s = out.sync || {};
    $("vid-sync-status").textContent = s.syncing ? "Synker …" : s.error ? sayError("Siste synk feilet. ", s.error) : s.at ? "Synket " + vidClock(s.at) : "";
    var meta2 = "yt-dlp " + (out.ytdlp || "finnes ikke på serveren");
    if (out.lastFailure) meta2 += " · Siste feil " + vidClock(out.lastFailure.at) + ": " + out.lastFailure.message;
    $("vid-meta").textContent = meta2;
  }
  function paintVidList(items, records) {
    var list = $("vid-list");
    list.textContent = "";
    var present = {};
    items.forEach(function (v) { present[v.id] = true; });
    Object.keys(vidEdit).forEach(function (k) { if (!present[k]) delete vidEdit[k]; });
    if (!items.length) list.appendChild(el("p", "hint", "Lista er tom. Lim inn en lenke over, eller legg videoer i spillelisten i Jellyfin."));
    items.forEach(function (v) {
      var row = el("div", "mini week-row");
      var frames = v.frames || [];
      var pic = v.picture !== null && v.picture !== undefined && frames[v.picture] ? frames[v.picture] : v.cover;
      row.appendChild(art(pic ? { cover: { sm: pic, lg: pic } } : null, "art vid"));
      var meta = el("div", "meta");
      meta.appendChild(el("div", "artist", v.title));
      meta.appendChild(el("div", "sub", (v.artist || "—") + (v.durationSec ? " · " + vidLen(v.durationSec) : "")));
      var rec = el("div", "vid-rec");
      if (v.record) {
        rec.appendChild(art(v.record.cover ? v.record : null, "art"));
        rec.appendChild(el("span", null, "Plate: " + vidRecName(v.record) + (v.record.auto ? " (automatisk)" : "")));
      } else rec.appendChild(el("span", null, v.recordNone ? "Plate: ingen" : "Plate: ingen passer"));
      meta.appendChild(rec);
      var seen = v.firstSeen ? Date.parse(v.firstSeen) : NaN;
      var fresh = !v.plays && isFinite(seen) && Date.now() - seen < 7 * 24 * 3600 * 1000;
      var playsLine = el("div", "detail");
      if (fresh) { playsLine.appendChild(el("span", "vid-new", "Nytt")); playsLine.appendChild(document.createTextNode(" · ")); }
      playsLine.appendChild(document.createTextNode(vidPlays(v.plays || 0)));
      meta.appendChild(playsLine);
      var state = v.ready ? (v.kind === "convert" ? "Klar (konvertert)" : "Klar")
        : v.converting ? "Konverteres nå …"
        : v.failed ? "Feil format: " + (v.why || "") + ". " + v.failed
        : "Konverteres (" + (v.why || "") + ")";
      meta.appendChild(el("div", "detail" + (v.failed ? " vid-err" : ""), state));
      row.appendChild(meta);
      var btns = el("div", "week-btns");
      if (v.failed) {
        var again = button("btn", "Prøv igjen");
        again.addEventListener("click", function () { again.disabled = true; vidAct("/api/review/videos/convert-retry", { id: v.id }, "Konverterer på nytt: " + v.title, again); });
        btns.appendChild(again);
      }
      var change = button("btn", vidEdit[v.id] ? "Lukk" : "Endre");
      change.setAttribute("aria-expanded", String(!!vidEdit[v.id]));
      change.addEventListener("click", function () {
        if (vidEdit[v.id]) delete vidEdit[v.id];
        else vidEdit[v.id] = { picture: v.picture === undefined ? null : v.picture, record: v.recordNone ? "" : v.record && !v.record.auto ? v.record.uri : "*" };
        vidSig.list = "";
        if (vidLast) paintVideos(vidLast);
      });
      btns.appendChild(change);
      btns.appendChild(twoStep("Fjern fra lista", "Fjerne? Fila blir", function (b) {
        vidAct("/api/review/videos/remove", { id: v.id }, "Fjernet fra lista: " + v.title + ". Fila ligger der fortsatt.", b);
      }));
      var del = twoStep("Slett fila", "Slett for godt?", function (b) {
        vidAct("/api/review/videos/delete", { id: v.id, confirm: true }, "Slettet: " + v.title, b);
      });
      del.className = "btn danger";
      btns.appendChild(del);
      row.appendChild(btns);
      if (vidEdit[v.id]) row.appendChild(vidEditBox(v, records));
      list.appendChild(row);
    });
  }
  $("vid-on").addEventListener("change", function (ev) {
    var on = ev.target.checked;
    ev.target.disabled = true;
    post("/api/review/videos/settings", { enabled: on }).then(function (out) {
      toast(on ? "Videoer er på for ham." : "Videoer er av. Han ser ingenting av dem.", { ms: 3500 });
      paintVidSettings(out);
    }).catch(function (e) { ev.target.checked = !on; showError(e.message); })
      .then(function () { ev.target.disabled = false; });
  });
  $("vid-always").addEventListener("change", function (ev) {
    if (!ev.target.checked) {
      vidHoursDirty = true;
      $("vid-hours-row").hidden = false;
      $("vid-from").value = vidHours ? vidHours.from : "07:00";
      $("vid-to").value = vidHours ? vidHours.to : "19:00";
      $("vid-open").textContent = "Velg tidene og trykk Lagre.";
      return;
    }
    ev.target.disabled = true;
    post("/api/review/videos/settings", { hours: null }).then(function (out) {
      vidHoursDirty = false;
      toast("Videoer er åpne hele dagen.", { ms: 3000 });
      paintVidSettings(out);
    }).catch(function (e) { ev.target.checked = false; showError(e.message); })
      .then(function () { ev.target.disabled = false; });
  });
  $("vid-from").addEventListener("input", function () { vidHoursDirty = true; });
  $("vid-to").addEventListener("input", function () { vidHoursDirty = true; });
  $("vid-hours-save").addEventListener("click", function () {
    var b = $("vid-hours-save"), from = $("vid-from").value, to = $("vid-to").value;
    b.disabled = true;
    post("/api/review/videos/settings", { hours: { from: from, to: to } }).then(function (out) {
      vidHoursDirty = false;
      toast("Åpent " + from + "–" + to + ".", { ms: 3000 });
      paintVidSettings(out);
    }).catch(function (e) { $("vid-open").textContent = sayError("Ikke lagret. ", e.message); })
      .then(function () { b.disabled = false; });
  });
  $("vid-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var text = $("vid-links").value;
    if (!text.trim()) return;
    var go = $("vid-go"), status = $("vid-status");
    go.disabled = true;
    status.textContent = "";
    status.appendChild(el("span", "spin"));
    status.appendChild(document.createTextNode(" Leser lenkene …"));
    post("/api/review/videos/import", { text: text }).then(function (out) {
      $("vid-links").value = "";
      var parts = [];
      parts.push(out.added === 1 ? "1 video i køen." : out.added + " videoer i køen.");
      if (out.existing && out.existing.length) parts.push(out.existing.length + " fantes fra før (" + out.existing.map(function (x) { return VID_STATE[x.state] || x.state; }).join(", ") + ").");
      if (out.bad && out.bad.length) parts.push("Ikke YouTube-lenker: " + out.bad.join(" "));
      if (out.errors && out.errors.length) parts.push("Feil: " + out.errors.join("; "));
      status.textContent = parts.join(" ");
      loadVideos();
    }).catch(function (e) { status.textContent = sayError("Ikke hentet. ", e.message); })
      .then(function () { go.disabled = false; });
  });
  $("vid-sync").addEventListener("click", function () {
    var b = $("vid-sync");
    b.disabled = true;
    $("vid-sync-status").textContent = "Synker …";
    post("/api/review/videos/sync", {}).then(function (out) { toast("Lista er synket: " + out.count + " videoer.", { ms: 3000 }); loadVideos(); })
      .catch(function (e) { $("vid-sync-status").textContent = sayError("Synk feilet. ", e.message); })
      .then(function () { b.disabled = false; });
  });

  /* ── Uke ──────────────────────────────────────────────────────────
   * The weekly digest for an open-gate profile (plan §5.8): what was pinned and what was
   * played, from /api/review/digest, with a block button for the record and for the artist.
   * The tab is shown only when such a profile exists, so a household with one child sees the
   * page exactly as before. A block or an unblock reloads the digest rather than editing it
   * in place: an artist block changes every row of that artist, and the server is the one
   * that knows which.
   */
  var weekBody = $("week-body"), scopeEl = $("scope");
  var openProfiles = [], allProfiles = [], weekProfile = null, weekSeq = 0, weekBusy = false;
  var kioskOf = {}, scopeSig = "";

  /**
   * The kiosks to choose between: his crate (the default profile) and every open-gate profile.
   * One kiosk only means no switcher, and the page is exactly the crate admin it always was.
   */
  function loadProfiles(want) {
    getJSON("/api/profiles").then(function (out) {
      allProfiles = out.profiles || [];
      var def = allProfiles.filter(function (p) { return p.default; })[0];
      defaultId = def ? def.id : null;
      openProfiles = allProfiles.filter(function (p) { return p.gate === "open-with-review"; });
      var vp = allProfiles.filter(function (p) { return p.videos; })[0];
      videoProfile = vp ? vp.id : null;
      var saved = null;
      try { saved = localStorage.getItem(SCOPE_KEY); } catch (e) { /* storage blocked */ }
      var ids = [defaultId].concat(openProfiles.map(function (p) { return p.id; }));
      scope = ids.indexOf(saved) >= 0 ? saved : defaultId;
      paintScope();
      paintCrateCopy();
      show(getS(TAB_KEY + (herScope() ? "." + scope : "")) || want, false);
      if (kiosksNow) paintHealth({ machines: kiosksNow });
    }).catch(function () { /* one kiosk, as before; the rest of the page is unaffected */ });
  }

  /** "kiosk-1 · bunken hans", "kiosk-2 · Navnets vegg": the kiosk name once it has reported. */
  function paintScope() {
    var list = [defaultId].concat(openProfiles.map(function (p) { return p.id; }));
    var sig = JSON.stringify([scope, defaultId, list, list.map(function (id) { return [kioskOf[id], whose(id)]; })]);
    if (sig === scopeSig) return;
    scopeSig = sig;
    scopeEl.hidden = list.length < 2 || !defaultId;
    scopeEl.textContent = "";
    list.forEach(function (id) {
      var p = allProfiles.filter(function (x) { return x.id === id; })[0] || { id: id, label: id };
      var b = button(null);
      if (kioskOf[id]) { b.appendChild(el("small", null, kioskOf[id])); b.appendChild(document.createTextNode(" ")); }
      b.appendChild(document.createTextNode(id === defaultId ? "Bunken hans" : (p.label || p.id) + "s vegg"));
      b.setAttribute("aria-pressed", id === scope ? "true" : "false");
      b.addEventListener("click", function () {
        if (id === scope) return;
        setScope(id);
        show(getS(TAB_KEY + (herScope() ? "." + scope : "")) || scopeTabs()[0], false);
      });
      scopeEl.appendChild(b);
    });
    measureBar();
  }
  function setScope(id) {
    if (id === scope) return;
    if (current) scrollAt[(scope || "") + current] = window.scrollY;
    current = null;
    scope = id;
    try { localStorage.setItem(SCOPE_KEY, id); } catch (e) { /* storage blocked */ }
    // Bunken and Tall belong to the kiosk: what was loaded for the other one is not this one's.
    crateAlbums = null; crateSig = ""; statsCache = {};
    crateCountEl.textContent = "";
    paintCrateCopy();
    paintScope();
  }
  /** What sticks under the header needs its real height: with two children it has a line more, and the filter was under it. */
  function measureBar() {
    var h = document.querySelector(".bar").offsetHeight;
    if (h) document.documentElement.style.setProperty("--top", h + "px");
  }
  window.addEventListener("resize", measureBar);

  function weekLabel() {
    var p = openProfiles.filter(function (x) { return x.id === weekProfile; })[0];
    return p ? (p.label || p.id) : "";
  }

  /**
   * The school's ukeplan, as the PDF came (plan §7). Read on the server; the PDF is not kept.
   * The answer says what was found, so a plan that read wrong is seen here and not on her wall.
   */
  $("plan-file").addEventListener("change", function () {
    var f = this.files && this.files[0];
    this.value = "";
    if (!f || !weekProfile) return;
    var status = $("plan-status");
    status.textContent = "";
    status.appendChild(el("span", "spin"));
    status.appendChild(document.createTextNode(" Leser " + f.name + " …"));
    status.style.display = "flex"; status.style.gap = "8px"; status.style.alignItems = "center";
    fetch("/api/review/ukeplan?profile=" + encodeURIComponent(weekProfile), {
      method: "POST", headers: { "content-type": "application/pdf" }, body: f,
    }).then(function (r) { return r.json().catch(function () { return { ok: false, error: "HTTP " + r.status }; }); })
      .then(function (out) {
        status.style.display = "";
        if (!out.ok) { status.textContent = sayError("Kunne ikke lese planen. ", out.error); return; }
        loadPlan();
        var ev = (out.events || []).map(function (e) { return e.title + " " + e.date.slice(8) + "." + e.date.slice(5, 7) + (e.time ? " kl. " + e.time : ""); });
        status.textContent = "Uke " + out.weeks.join(" og ") + ": " + out.days + " skoledager, " + out.homework + " lekser" +
          (ev.length ? ", og " + ev.join(", ") : "") + ". Den er på veggen. Ukas øving venter på deg under Uka.";
      }).catch(function (e) { status.style.display = ""; status.textContent = sayError("Kunne ikke sende planen. ", e.message); });
  });

  /** One line about the plan she has now: which weeks, when it came, the next dated thing. */
  function loadPlan() {
    if (!weekProfile) return;
    var box = $("plan-sum");
    fetch("/api/ukeplan", { headers: { accept: "application/json", "x-platebunken-profile": weekProfile } })
      .then(function (r) { return r.json(); })
      .then(function (pl) {
        box.textContent = "";
        if (!pl || !pl.weeks || !pl.weeks.length) {
          box.appendChild(el("b", null, "Ingen ukeplan ennå"));
          box.appendChild(el("span", null, "Last opp PDF-en fra skolen, så får veggen timeplan og lekser."));
          return;
        }
        box.appendChild(el("b", null, "Ukeplan for uke " + pl.weeks.join(" og ")));
        var today = new Date(); today.setHours(0, 0, 0, 0);
        var iso = today.getFullYear() + "-" + ("0" + (today.getMonth() + 1)).slice(-2) + "-" + ("0" + today.getDate()).slice(-2);
        var ev = (pl.events || []).filter(function (e) { return e.date >= iso; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; })[0];
        var bits = pl.days.every(function (d) { return d.source; }) ? ["fra Home Assistant"] : ["lastet opp " + shortDate(pl.updatedAt)];
        if (ev) bits.push("neste: " + ev.title + " " + Number(ev.date.slice(8)) + "." + Number(ev.date.slice(5, 7)) + "." + (ev.time ? " kl. " + ev.time : ""));
        box.appendChild(el("span", null, bits.join(" · ")));
      }).catch(function () { box.textContent = ""; box.appendChild(el("b", null, "Ukeplan")); });
    var sent = $("plan-sent"), who = weekProfile;
    fetch("/api/review/ukeplan?profile=" + encodeURIComponent(who)).then(function (r) { return r.json(); }).then(function (o) {
      if (who !== weekProfile) return;
      var s = o && o.sent;
      sent.hidden = !s;
      if (!s) return;
      sent.textContent = s.old ? "Planen fra Home Assistant ble sist lest " + shortDate(s.updatedAt) + ". Den er for gammel og vises ikke på veggen."
        : !s.to ? "Home Assistant har sendt en plan uten skoledager."
        : "Fra Home Assistant: skoledager til " + Number(s.to.slice(8)) + "." + Number(s.to.slice(5, 7)) + "., lest " + shortDate(s.updatedAt) + ". " +
          (s.planTo ? "Skolens egen ukeplan til " + Number(s.planTo.slice(8)) + "." + Number(s.planTo.slice(5, 7)) + "." : "Skolens egen ukeplan er ikke kommet, så gym og tur sies ikke.");
    }).catch(function () { sent.hidden = true; });
  }

  /**
   * "Skriv til henne" on I dag: a message from Pappa into his thread with her (chatRoutes.ts),
   * where the note used to be. Above it, the last thing he wrote and whether she has seen it.
   * The whole thread is under Meldinger.
   */
  var noteText = $("note-text"), noteStatus = $("note-status"), noteNow = $("note-now");
  function hm(iso) { var d = new Date(iso); return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); }
  try { noteText.value = sessionStorage.getItem("pb.note.draft") || ""; } catch (e) { /* storage blocked */ }
  noteText.addEventListener("input", function () { try { sessionStorage.setItem("pb.note.draft", noteText.value); } catch (e) { /* storage blocked */ } });
  function msgChips(m) {
    var chips = el("div", "chips");
    chips.appendChild(el("span", "chip " + (m.heardAt ? "ok" : "wait"), m.heardAt ? "Sett kl. " + hm(m.heardAt) : "Ikke sett ennå"));
    return chips;
  }
  function paintNote(out) {
    var dad = (out.contacts || []).filter(function (c) { return c.parent; })[0];
    var m = dad && dad.last && !dad.last.mine ? dad.last : null;
    noteNow.hidden = !m;
    noteNow.textContent = "";
    if (!m) return;
    noteNow.appendChild(el("q", null, m.text));
    noteNow.appendChild(el("div", "by", "Sist fra Pappa, " + shortDate(m.at) + " kl. " + hm(m.at)));
    noteNow.appendChild(msgChips(m));
  }
  function loadNote() {
    if (!weekProfile) return;
    getJSON("/api/review/chat?profile=" + encodeURIComponent(weekProfile)).then(paintNote).catch(function () { noteStatus.textContent = ""; });
  }
  // The old per-phone copies, from before the login and before chat: never needed again.
  try { localStorage.removeItem("pb.note.pin"); localStorage.removeItem("pb.note.from"); } catch (e) { /* storage blocked */ }
  function sendToHer(text, done) {
    // One tap is one message: a second one before the server has answered sent it again.
    if ($("note-send").disabled) return;
    $("note-send").disabled = true;
    noteStatus.textContent = "Sender …";
    post("/api/review/chat/send?profile=" + encodeURIComponent(weekProfile), { text: text }).then(function () {
      noteStatus.textContent = "";
      if (done) done();
      loadNote();
      if (current === "chat") loadChat();
    }).catch(function (e) { noteStatus.textContent = sayError("Ikke sendt. ", e.message); })
      .then(function () { $("note-send").disabled = false; });
  }
  $("note-form").addEventListener("submit", function (e) {
    e.preventDefault();
    if (!weekProfile || !noteText.value.trim()) return;
    var sent = noteText.value;
    sendToHer(sent, function () {
      toast("Sendt til henne.", { ms: 3000 });
      if (noteText.value !== sent) return;   // something more was written meanwhile: it stays
      noteText.value = "";
      try { sessionStorage.removeItem("pb.note.draft"); } catch (e2) { /* storage blocked */ }
    });
  });

  /*
   * Meldinger (chatRoutes.ts): the switch, her requests, every thread, who is on her list, her
   * ready-made messages, and the purge. Built with createElement and textContent like the rest
   * of this page: her words and the adults' are never markup.
   */
  var chatData = null, chatPresetsDraft = null, presetsOf = null;
  function chatPath(path) { return path + (path.indexOf("?") < 0 ? "?" : "&") + "profile=" + encodeURIComponent(weekProfile); }
  function chatPut(path, payload) {
    return fetch(chatPath(path), { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) }).then(answered);
  }
  function contactById(id) { return ((chatData && chatData.contacts) || []).filter(function (c) { return c.id === id; })[0] || null; }
  function avatar(c) {
    var a = el("span", "chat-av", c ? c.label.slice(0, 1) : "?");
    a.style.background = c ? c.colour : "#666";
    return a;
  }
  function loadChat() {
    if (!weekProfile) return Promise.resolve();
    return getJSON(chatPath("/api/review/chat")).then(function (d) {
      chatData = d;
      // What is changed and not saved stays: this runs again every time the parent comes back to the tab.
      if ($("chat-preset-save").hidden || presetsOf !== weekProfile) {
        chatPresetsDraft = null;
        presetsOf = weekProfile;
        $("chat-preset-save").hidden = true;
      }
      paintChat();
      paintWeekTodos();
    }).catch(function (e) { $("chat-threads").textContent = ""; $("chat-threads").appendChild(el("p", "empty", "Kunne ikke hente meldingene: " + e.message)); });
  }
  function paintChat() {
    var d = chatData;
    var sw = $("chat-switch");
    sw.textContent = "";
    var row = el("div", "note-row");
    var lab = el("label", "check");
    var box = el("input"); box.type = "checkbox"; box.checked = !!d.enabled;
    lab.appendChild(box); lab.appendChild(document.createTextNode(" Chat på veggen hennes"));
    box.addEventListener("change", function () {
      box.disabled = true;
      chatPut("/api/review/chat/enabled", { on: box.checked }).then(function () {
        toast(box.checked ? "Chat er på hos henne." : "Chat er av hos henne.", { ms: 2500 });
        return loadChat();
      }, function (e) { box.checked = !box.checked; box.disabled = false; showError(e.message); });
    });
    row.appendChild(lab);
    sw.appendChild(row);
    var why = d.enabled && !d.device
      ? "Skrudd på, men kiosken har ingen enhetsnøkkel ennå, så veggen viser bare det du skriver (som lappen før). Kjør «pb chat device <profil>» og legg nøkkelen i kioskens host_vars."
      : d.enabled ? "På. Hun kan skrive til alle på listen sin, og de kan svare."
      : "Av. Veggen viser bare det Pappa skriver, som lappen før.";
    sw.appendChild(el("p", "hint", why + (d.telegram ? "" : " Telegram-boten er ikke satt opp (TELEGRAM_BOT_TOKEN), så bare du kan svare, herfra.")));

    var todosEl = $("chat-todos");
    todosEl.textContent = "";
    var open = (d.todos || []).filter(function (t) { return !t.doneAt; });
    var done = (d.todos || []).filter(function (t) { return t.doneAt; }).slice(0, 5);
    if (!open.length && !done.length) todosEl.appendChild(el("p", "hint", "Ingen ennå. Når hun trykker en «Be om»-melding, kommer den hit."));
    open.concat(done).forEach(function (t) { todosEl.appendChild(todoRow(t)); });

    var th = $("chat-threads");
    th.textContent = "";
    (d.contacts || []).forEach(function (c) {
      var det = el("details", "chat-row chat-th");
      var sum = el("summary");
      sum.appendChild(avatar(c));
      sum.appendChild(el("b", null, c.label));
      sum.appendChild(el("span", "last", c.last ? (c.last.mine ? "Hun: " : "") + c.last.text : "Ingen meldinger ennå"));
      if (c.last) sum.appendChild(el("span", "dim num", shortDate(c.last.at)));
      det.appendChild(sum);
      var list = el("ol", "chat-msgs");
      det.appendChild(list);
      det.addEventListener("toggle", function () {
        if (!det.open || list.childNodes.length) return;
        getJSON(chatPath("/api/review/chat/thread?contact=" + encodeURIComponent(c.id))).then(function (out) {
          (out.messages || []).forEach(function (m) {
            var li = el("li", m.mine ? "her" : "them");
            li.appendChild(el("span", null, m.text));
            var bits = [shortDate(m.at) + " " + hm(m.at)];
            if (m.mine) bits.push(m.deliveredAt ? "levert" : m.gaveUpAt ? "ikke levert" : c.telegram ? "ikke levert ennå" : "bare her");
            else bits.push(m.heardAt ? "sett" : "ikke sett ennå");
            if (m.via === "note") bits.push("fra lappen");
            li.appendChild(el("small", null, bits.join(" · ")));
            list.appendChild(li);
          });
          list.scrollTop = list.scrollHeight;
        }).catch(function (e) { det.open = false; showError(e.message); });
      });
      th.appendChild(det);
    });

    var cs = $("chat-contacts");
    cs.textContent = "";
    (d.contacts || []).forEach(function (c) {
      var r = el("div", "chat-row");
      r.appendChild(avatar(c));
      r.appendChild(el("b", "grow", c.label + (c.parent ? " (deg)" : "")));
      r.appendChild(el("span", "chip " + (c.telegram ? "ok" : c.live ? "wait" : "flag"), c.telegram ? "Telegram koblet" : c.live ? "Bare fra /admin" : "Venter på lenken"));
      var colour = el("input"); colour.type = "color"; colour.value = c.colour; colour.setAttribute("aria-label", "Farge for " + c.label);
      colour.addEventListener("change", function () {
        chatPut("/api/review/chat/contacts", { id: c.id, colour: colour.value }).then(loadChat, function (e) { colour.value = c.colour; showError(e.message); });
      });
      r.appendChild(colour);
      if (c.telegram) {
        var unlink = button("btn", "Koble fra");
        unlink.addEventListener("click", function () {
          if (unlink.className.indexOf("armed") < 0) { unlink.className = "btn armed"; unlink.textContent = "Koble fra Telegram?"; return; }
          post(chatPath("/api/review/chat/contacts/unlink"), { id: c.id }).then(function () { toast(c.label + " er koblet fra. Lag en ny lenke for å koble til igjen.", { ms: 5000 }); loadChat(); })
            .catch(function (e) { unlink.className = "btn"; unlink.textContent = "Koble fra"; showError(e.message); });
        });
        r.appendChild(unlink);
      }
      if (!c.telegram) {
        var link = button("btn", "Lenke");
        link.addEventListener("click", function () {
          post(chatPath("/api/review/chat/enrol"), { id: c.id }).then(function (out) { showLink(r, out); }).catch(function (e) { toast(sayError("", e.message), { bad: true }); });
        });
        r.appendChild(link);
      }
      if (!c.parent) {
        var rm = button("btn", "Fjern");
        rm.addEventListener("click", function () {
          if (rm.className.indexOf("armed") < 0) { rm.className = "btn armed"; rm.textContent = "Fjern " + c.label + "?"; return; }
          post(chatPath("/api/review/chat/contacts/remove"), { id: c.id }).then(function () { toast(c.label + " er fjernet fra listen hennes.", { ms: 4000 }); loadChat(); })
            .catch(function (e) { rm.className = "btn"; rm.textContent = "Fjern"; showError(e.message); });
        });
        r.appendChild(rm);
      }
      cs.appendChild(r);
    });
    var ev = d.events || {};
    var miss = (d.notNotified || []).map(function (e) { return (e.kind === "added" ? "ny kontakt " : e.kind === "linked" ? "koblet til " : "koblet fra ") + e.detail + " (" + shortDate(e.at) + ")"; });
    $("chat-events").textContent = (miss.length ? "Ikke varslet på Telegram ennå: " + miss.join(", ") + ". " : "") + "Siste 7 dager: " + (ev.stranger || 0) + " ukjente avvist (de fikk ikke svar), " + (ev.not_text || 0) + " ikke-tekst stoppet. Du får beskjed på Telegram om hver ny kontakt og hver ukjent, når din egen Telegram er koblet.";
    if (!chatPresetsDraft) paintPresets();
    var ph = $("chat-purge-hint");
    ph.textContent = d.oldest ? "Eldste melding nå: " + new Date(d.oldest).toLocaleDateString("nb", { day: "numeric", month: "long", year: "numeric" }) + ". Slettingen gjelder alle samtalene hennes, her og på veggen. Gamle sikkerhetskopier beholder sine." : "Ingen meldinger å slette.";
  }
  function showLink(row, out) {
    var old = row.querySelector(".chat-link");
    if (old) old.parentNode.removeChild(old);
    var box = el("div", "chat-link");
    var code = el("code", null, out.link || ("/start " + out.code));
    var copy = button("btn", "Kopier");
    copy.addEventListener("click", function () {
      try { navigator.clipboard.writeText(out.link || ("/start " + out.code)); toast("Kopiert.", { ms: 2000 }); } catch (e) { /* select it by hand */ }
    });
    box.appendChild(code); box.appendChild(copy);
    box.appendChild(el("small", "hint", out.link ? "Virker én gang, til kl. " + hm(out.expiresAt) + ". Send den selv." : "Telegram-boten er ikke satt opp ennå: koden virker når den er det (til kl. " + hm(out.expiresAt) + "), skriv «/start <kode>» til boten."));
    row.appendChild(box);
  }
  $("chat-add").addEventListener("submit", function (e) {
    e.preventDefault();
    var name = $("chat-add-name");
    if (!weekProfile || !name.value.trim()) return;
    post(chatPath("/api/review/chat/contacts"), { label: name.value }).then(function (out) {
      name.value = "";
      loadChat().then(function () {
        var rows = $("chat-contacts").querySelectorAll(".chat-row");
        if (rows.length) showLink(rows[rows.length - 1], out);
      });
    }).catch(function (err) { toast(sayError("Ikke lagt til. ", err.message), { bad: true }); });
  });
  function todoRow(t) {
    var r = el("div", "chat-row chat-todo" + (t.doneAt ? " done" : ""));
    var lab = el("label");
    var box = el("input"); box.type = "checkbox"; box.checked = !!t.doneAt;
    var txt = el("span");
    txt.appendChild(el("b", null, t.text));
    var c = contactById(t.contactId);
    txt.appendChild(el("small", "hint", (c ? "Til " + c.label + ", " : "") + shortDate(t.createdAt) + " kl. " + hm(t.createdAt)));
    lab.appendChild(box); lab.appendChild(txt);
    r.appendChild(lab);
    box.addEventListener("change", function () {
      box.disabled = true;
      post(chatPath("/api/review/chat/todo"), { id: t.id, done: box.checked }).then(function () { loadNeeds(); return loadChat(); })
        .catch(function (e) { box.checked = !box.checked; box.disabled = false; showError(e.message); });
    });
    return r;
  }
  /** The open ones at the top of Uka too (owner: "shows as an open item in /admin → Uke"). */
  function paintWeekTodos() {
    var w = $("week-todos");
    w.textContent = "";
    var open = ((chatData && chatData.todos) || []).filter(function (t) { return !t.doneAt; });
    if (!open.length) return;
    w.appendChild(el("h2", null, "Huskelapper fra henne"));
    open.forEach(function (t) { w.appendChild(todoRow(t)); });
  }
  var GROUP_NAMES = { be: "Be om", praktisk: "Praktisk", musikk: "Musikk" };
  function paintPresets() {
    var list = chatPresetsDraft || chatData.presets.map(function (p) { return { id: p.id, group: p.group, text: p.text, request: p.request, music: p.music, contactId: p.contactId }; });
    chatPresetsDraft = list;
    var box = $("chat-presets");
    box.textContent = "";
    list.forEach(function (p, i) {
      var r = el("div", "chat-row chat-pre");
      var up = button("btn", "↑"); up.disabled = i === 0; up.setAttribute("aria-label", "Flytt opp: " + p.text);
      up.addEventListener("click", function () { list.splice(i - 1, 0, list.splice(i, 1)[0]); dirty(); });
      var txt = el("input"); txt.type = "text"; txt.maxLength = 200; txt.value = p.text; txt.setAttribute("aria-label", "Meldingen");
      txt.addEventListener("input", function () { p.text = txt.value; $("chat-preset-save").hidden = false; });
      var grp = el("select"); grp.setAttribute("aria-label", "Hvor hun finner den");
      ["be", "praktisk", "musikk"].forEach(function (g) { var o = el("option", null, "Under «" + GROUP_NAMES[g] + "»"); o.value = g; o.selected = p.group === g; grp.appendChild(o); });
      grp.addEventListener("change", function () { p.group = grp.value; dirty(); });
      var forSel = el("select"); forSel.setAttribute("aria-label", "Hvem den er til");
      var all = el("option", null, "Til alle"); all.value = ""; forSel.appendChild(all);
      (chatData.contacts || []).forEach(function (c) { var o = el("option", null, "Bare " + c.label); o.value = c.id; o.selected = p.contactId === c.id; forSel.appendChild(o); });
      forSel.addEventListener("change", function () { p.contactId = forSel.value || null; dirty(); });
      var req = el("label", "check");
      var rb = el("input"); rb.type = "checkbox"; rb.checked = !!p.request;
      rb.addEventListener("change", function () { p.request = rb.checked; dirty(); });
      req.appendChild(rb); req.appendChild(document.createTextNode(" Blir en huskelapp til deg"));
      var mus = el("label", "check");
      var mb = el("input"); mb.type = "checkbox"; mb.checked = !!p.music;
      mb.addEventListener("change", function () { p.music = mb.checked; dirty(); });
      mus.appendChild(mb); mus.appendChild(document.createTextNode(" Tar med plata som spiller"));
      var rm = button("btn", "Fjern"); rm.setAttribute("aria-label", "Fjern: " + p.text);
      rm.addEventListener("click", function () { list.splice(i, 1); dirty(); });
      [txt, grp, forSel, req, mus, up, rm].forEach(function (n) { r.appendChild(n); });
      box.appendChild(r);
    });
  }
  function dirty() { $("chat-preset-save").hidden = false; paintPresets(); }
  $("chat-preset-add").addEventListener("click", function () {
    if (!chatPresetsDraft) return;
    chatPresetsDraft.push({ group: "praktisk", text: "", request: false, music: false, contactId: null });
    dirty();
    var inputs = $("chat-presets").querySelectorAll("input[type=text]");
    if (inputs.length) inputs[inputs.length - 1].focus();
  });
  $("chat-preset-save").addEventListener("click", function () {
    var sent = JSON.stringify(chatPresetsDraft);
    fetch(chatPath("/api/review/chat/presets"), { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ presets: chatPresetsDraft }) })
      .then(function (r) { return r.json(); })
      .then(function (out) {
        if (!out.ok) { toast(sayError("Ikke lagret. ", out.error), { bad: true }); return; }
        $("chat-preset-save").hidden = JSON.stringify(chatPresetsDraft) === sent;
        toast("Lagret. Veggen hennes har dem om et minutt.", { ms: 3000 });
        loadChat();
      }).catch(function (e) { toast(sayError("Ikke lagret. ", e.message), { bad: true }); });
  });
  /** Two steps, like every button here that cannot be undone. */
  var purgeGo = $("chat-purge-go");
  purgeGo.addEventListener("click", function () {
    var months = Number($("chat-purge-age").value);
    var d = new Date(); d.setMonth(d.getMonth() - months);
    var iso = d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
    if (purgeGo.className.indexOf("armed") < 0) {
      purgeGo.className = "btn armed";
      purgeGo.textContent = "Slett alt før " + d.getDate() + "." + (d.getMonth() + 1) + "." + d.getFullYear() + "? Trykk igjen";
      setTimeout(function () { purgeGo.className = "btn"; purgeGo.textContent = "Slett …"; }, 8000);
      return;
    }
    purgeGo.className = "btn"; purgeGo.textContent = "Slett …";
    post(chatPath("/api/review/chat/purge"), { before: iso, confirm: true }).then(function (out) {
      toast(out.deleted + " meldinger slettet.", { ms: 4000 });
      loadChat();
    }).catch(function (e) { toast(sayError("Ikke slettet. ", e.message), { bad: true }); });
  });

  /*
   * Her listening shelves (server shelfAdmin.ts): what is on the radio, podcast and audiobook
   * shelves, Music Assistant's search for that kind, and add / remove. Books need MA's
   * Audiobookshelf provider (docs/AUDIOBOOKS.md); until then that search finds nothing.
   */
  var shelfBox = $("shelf-box"), shelfList = $("shelf-list"), shelfResults = $("shelf-results"), shelfStatus = $("shelf-status");
  var shelfKind = "radio", shelfNow = null, shelfBusy = false;
  var SHELF_WORD = { radio: "radiokanal", podcast: "podkast", audiobook: "lydbok" };
  function shelfPath(path) { return path + (path.indexOf("?") < 0 ? "?" : "&") + "profile=" + encodeURIComponent(weekProfile); }
  function listenRow(e, label, onClick) {
    var row = el("div", "mini week-row");
    row.appendChild(art(e, "art"));
    var meta = el("div", "meta");
    meta.appendChild(el("div", "artist", e.title || "Ukjent for Music Assistant"));
    if (!e.title) meta.appendChild(el("div", "sub", e.uri));
    row.appendChild(meta);
    var btns = el("div", "week-btns");
    var b = button("btn", label);
    b.addEventListener("click", function () { onClick(b); });
    btns.appendChild(b);
    row.appendChild(btns);
    return row;
  }
  function changeShelf(action, uri, title) {
    if (shelfBusy) return;
    shelfBusy = true;
    post(shelfPath("/api/review/shelves"), { kind: shelfKind, action: action, uri: uri }).then(function (out) {
      if (!out.ok) { shelfStatus.textContent = sayError("Ikke endret. ", out.error); return; }
      shelfStatus.textContent = "";
      var kind = shelfKind;
      if (action === "add") toast("Lagt på hylla hennes: " + (title || uri), { ms: 3000 });
      else toast("Tatt av hylla: " + (title || uri), {
        action: "Angre", ms: 6000, onAction: function () { shelfKind = kind; changeShelf("add", uri, title); }
      });
      return loadShelves();
    }).catch(function (e) { shelfStatus.textContent = sayError("Ikke endret. ", e.message); }).then(function () { shelfBusy = false; });
  }
  function paintShelf() {
    $("shelf-on").hidden = !((shelfNow && shelfNow[shelfKind]) || []).length;
    shelfList.textContent = "";
    var list = (shelfNow && shelfNow[shelfKind]) || [];
    if (!list.length) shelfList.appendChild(el("p", "week-help", "Ingen " + SHELF_WORD[shelfKind] + " på hylla ennå. Søk og legg til under."));
    list.forEach(function (e) { shelfList.appendChild(listenRow(e, "Fjern", function () { changeShelf("remove", e.uri, e.title); })); });
    Array.prototype.forEach.call($("shelf-kind").children, function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-kind") === shelfKind ? "true" : "false"); });
    $("shelf-q").placeholder = shelfKind === "radio" ? "Søk, f.eks. NRK" : shelfKind === "podcast" ? "Søk, f.eks. Supernytt" : "Søk på tittel eller forfatter";
  }
  function loadShelves() {
    if (!weekProfile) return Promise.resolve();
    return getJSON(shelfPath("/api/review/shelves")).then(function (out) {
      shelfBox.hidden = false;
      shelfNow = out;

      if (!out.ma) shelfStatus.textContent = "Får ikke kontakt med Music Assistant nå, så navnene mangler. Hyllene hennes er der fortsatt.";
      paintShelf();
    }).catch(function () { shelfBox.hidden = true; });
  }
  Array.prototype.forEach.call($("shelf-kind").children, function (b) {
    b.addEventListener("click", function () { shelfKind = b.getAttribute("data-kind"); shelfResults.textContent = ""; shelfStatus.textContent = ""; $("shelf-hits-h").hidden = true; paintShelf(); });
  });
  shelfBox.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var q = $("shelf-q").value.trim();
    if (!q || !weekProfile) return;
    shelfStatus.textContent = "Søker …";
    $("shelf-hits-h").hidden = true;
    shelfResults.textContent = "";
    var kind = shelfKind;
    getJSON(shelfPath("/api/review/shelves/search?kind=" + kind + "&q=" + encodeURIComponent(q))).then(function (out) {
      if (kind !== shelfKind) return;
      var on = ((shelfNow && shelfNow[kind]) || []).map(function (e) { return e.uri; });
      var res = (out.results || []).filter(function (e) { return on.indexOf(e.uri) < 0; });
      shelfStatus.textContent = res.length ? "" : "Fant ingen " + SHELF_WORD[kind] + " for «" + q + "».";
      $("shelf-hits-h").hidden = !res.length;
      res.forEach(function (e) {
        shelfResults.appendChild(listenRow(e, "Legg til", function (b) { b.disabled = true; changeShelf("add", e.uri, e.title); b.closest(".mini").remove(); }));
      });
    }).catch(function (e) { shelfStatus.textContent = sayError("Søket feilet. ", e.message); });
  });
  /*
   * Her playlists (server playlistAdmin.ts, 0.9.43): each a crate in her shop, with its row name,
   * its heading, how it stands now (records after her filter; a warning when it went empty or is
   * gone), up / down and remove. MA's search for playlists, each with a preview before adding.
   * Every change saves the whole list at once (PUT), as the CLI would one step at a time.
   */
  var plBox = $("pl-box"), plList = $("pl-list"), plResults = $("pl-results"), plStatus = $("pl-status");
  var plNow = [], plLine = Promise.resolve();
  function plPath(path) { return path + (path.indexOf("?") < 0 ? "?" : "&") + "profile=" + encodeURIComponent(weekProfile); }
  /*
   * One change to the list: "change" takes the list and gives the new one. The server refuses a
   * change made to a list that is no longer hers (another tab, the other phone) and answers with
   * the one that is, and the same change is made to that: an old tab never puts an old list back.
   * Changes wait for each other. Resolves true only when the server has it.
   */
  function plSave(change, said) {
    var path = plPath("/api/review/playlists");
    function bare(list) { return list.map(function (e) { return { uri: e.uri, label: e.label || "", group: e.group || "" }; }); }
    function put(list, tries) {
      return fetch(path, {
        method: "PUT", headers: { "content-type": "application/json" },
        body: JSON.stringify({ base: bare(list), list: bare(change(list.slice())) })
      }).then(function (r) {
        return r.json().catch(function () { return { ok: false, error: "HTTP " + r.status }; });
      }).then(function (out) {
        if (out.stale && tries > 0) return put(out.list, tries - 1);
        if (!out.ok) throw new Error(out.error || "Ikke lagret.");
      });
    }
    var saved = plLine.then(function () {
      plStatus.textContent = "Lagrer …";
      return put(plNow, 2);
    }).then(function () {
      plStatus.textContent = "";
      if (said) toast(said, { ms: 3000 });
      return true;
    }, function (e) { plStatus.textContent = sayError("Ikke lagret. ", e.message); return false; });
    plLine = saved;
    return saved.then(function (ok) { return ok ? loadPlaylists().then(function () { return true; }) : false; });
  }
  function plAdd(entry, at) {
    return function (l) {
      if (!l.some(function (x) { return x.uri === entry.uri; })) l.splice(at === undefined ? l.length : at, 0, entry);
      return l;
    };
  }
  function plMove(uri, by) {
    return function (l) {
      var i = l.map(function (x) { return x.uri; }).indexOf(uri), to = i + by;
      if (i >= 0 && to >= 0 && to < l.length) l.splice(to, 0, l.splice(i, 1)[0]);
      return l;
    };
  }
  /** Somebody is writing in a row: it is not drawn again under them, but when they leave the field. */
  function plWriting() {
    return Array.prototype.some.call(plList.querySelectorAll("input"), function (f) { return f === document.activeElement || f.value !== f.defaultValue; });
  }
  var plOld = false;
  plList.addEventListener("focusout", function () { setTimeout(function () { if (plOld && !plWriting()) paintPlaylists(); }, 0); });
  function plWhat(e) {
    if (e.status === "unknown") return el("div", "sub pl-warn", "Finnes ikke i Music Assistant nå (borte fra Qobuz, eller Music Assistant er nede). Kassa vises ikke.");
    if (e.status === "empty") return el("div", "sub pl-warn", "Tom nå: ingen plater kommer gjennom filteret hennes. Kassa vises ikke.");
    return el("div", "sub", e.records + " plater i kassa" + (e.songs !== null ? " · " + e.songs + " sanger" : ""));
  }
  function paintPlaylists() {
    plOld = plWriting();
    if (plOld) return;
    plList.textContent = "";
    var groups = [];
    plNow.forEach(function (e) { if (e.group && groups.indexOf(e.group) < 0) groups.push(e.group); });
    ["Nytt", "Norsk", "Film og K-pop", "Klassikere"].forEach(function (g) { if (groups.indexOf(g) < 0) groups.push(g); });
    $("pl-groups").textContent = "";
    groups.forEach(function (g) { var o = document.createElement("option"); o.value = g; $("pl-groups").appendChild(o); });
    if (!plNow.length) plList.appendChild(el("p", "week-help", "Ingen spillelister ennå. Søk og legg til under."));
    plNow.forEach(function (e, i) {
      var row = el("div", "pl-row");
      var head = el("div", "pl-head");
      var meta = el("div", "meta");
      meta.appendChild(el("div", "artist", (i + 1) + ". " + (e.label || e.name || e.uri)));
      if (e.label && e.name) meta.appendChild(el("div", "sub", "Qobuz: " + e.name));
      meta.appendChild(plWhat(e));
      head.appendChild(meta);
      var btns = el("div", "week-btns");
      var up = button("btn", "↑"), down = button("btn", "↓"), rm = button("btn danger", "Fjern");
      up.setAttribute("aria-label", "Flytt opp"); down.setAttribute("aria-label", "Flytt ned");
      up.disabled = i === 0; down.disabled = i === plNow.length - 1;
      up.addEventListener("click", function () { plSave(plMove(e.uri, -1)); });
      down.addEventListener("click", function () { plSave(plMove(e.uri, 1)); });
      rm.addEventListener("click", function () {
        plSave(function (l) { return l.filter(function (x) { return x.uri !== e.uri; }); }).then(function (ok) {
          if (ok) toast("Tatt ut av butikken: " + (e.label || e.name || e.uri), { action: "Angre", ms: 6000, onAction: function () { plSave(plAdd(e, i)); } });
        });
      });
      btns.appendChild(up); btns.appendChild(down); btns.appendChild(rm);
      head.appendChild(btns);
      row.appendChild(head);
      var fields = el("div", "pl-fields");
      var name = document.createElement("input");
      name.type = "text"; name.maxLength = 40; name.defaultValue = e.label || ""; name.placeholder = e.name || "Navn på raden";
      name.setAttribute("aria-label", "Navn på kassa");
      var group = document.createElement("input");
      group.type = "text"; group.maxLength = 40; group.defaultValue = e.group || ""; group.placeholder = "Overskrift";
      group.setAttribute("list", "pl-groups"); group.setAttribute("aria-label", "Overskrift i butikken");
      function changed() {
        if ((name.value.trim() || null) === (e.label || null) && (group.value.trim() || null) === (e.group || null)) return;
        var label = name.value.trim(), under = group.value.trim(), was = [name.defaultValue, group.defaultValue];
        name.defaultValue = name.value; group.defaultValue = group.value;   // on its way: no longer only here
        plSave(function (l) { return l.map(function (x) { return x.uri === e.uri ? { uri: x.uri, label: label, group: under } : x; }); }, "Lagret").then(function (ok) {
          if (!ok) { name.defaultValue = was[0]; group.defaultValue = was[1]; }
        });
      }
      name.addEventListener("change", changed); group.addEventListener("change", changed);
      fields.appendChild(name); fields.appendChild(group);
      row.appendChild(fields);
      plList.appendChild(row);
    });
  }
  var plTop = null;
  function loadPlaylists() {
    if (!weekProfile) return Promise.resolve();
    void loadSynge();
    void loadSynthen();
    void loadSpill();
    return getJSON(plPath("/api/review/playlists")).then(function (out) {
      if (!out || !out.list) { plBox.hidden = true; return; }
      plBox.hidden = false;
      plNow = out.list;
      plTop = out.topplista || null;
      paintPlaylists();
      return loadCharts();
    }).catch(function () { plBox.hidden = true; });
  }
  /*
   * Our own chart playlists (server chartLists.ts): each list, how it stands, and buttons to put
   * it in her shop (under "Lister") or behind her Topplista.
   */
  function chDate(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    return d.getDate() + "." + (d.getMonth() + 1) + ".";
  }
  function loadCharts() {
    return getJSON(plPath("/api/review/charts")).then(function (out) {
      var box = $("ch-list");
      box.textContent = "";
      var lists = (out && out.lists) || [];
      $("ch-h").hidden = !lists.length;
      $("vd-on-row").hidden = !lists.length || out.verden === null || out.verden === undefined;
      $("vd-on").checked = !!out.verden;
      lists.forEach(function (l) {
        var row = el("div", "mini week-row");
        var meta = el("div", "meta");
        meta.appendChild(el("div", "artist", l.name));
        var said = l.at ? l.found + " av " + l.songs + " sanger funnet i Qobuz, laget " + chDate(l.at)
          : l.error ? "Ikke laget ennå: " + l.error : out.busy ? "Lages nå …" : "Ikke laget ennå.";
        if (l.at && l.error) said += " (siste forsøk feilet: " + l.error + ")";
        if (!l.at && l.firstAt && !l.error && !out.busy) said = "Lages første gang " + chDate(l.firstAt);
        meta.appendChild(el("div", "sub", said));
        // Verden rundt (world.ts): what is left after her filter, and whether the globe shows it.
        if (l.uri) {
          meta.appendChild(el("div", "sub", l.records === null ? "Verden rundt: ikke lest ennå (leses når hun åpner rommet)."
            : "Verden rundt: " + l.records + (l.records === 1 ? " plate" : " plater") + " etter filteret hennes – "
              + (l.shown ? "vises." : "skjules (under " + out.worldMin + ").")));
        }
        row.appendChild(meta);
        var btns = el("div", "week-btns");
        var mine = plNow.some(function (e) { return e.uri === l.uri; });
        if (l.uri) {
          var add = button("btn", mine ? "I butikken" : "Legg i butikken");
          add.disabled = mine;
          add.addEventListener("click", function () {
            add.disabled = true;
            plSave(plAdd({ uri: l.uri, label: l.name, group: "Lister" }), "Lagt i butikken hennes: " + l.name).then(function (ok) { if (!ok) add.disabled = false; });
          });
          var top = button("btn", plTop === l.uri ? "Er Topplista" : "Bruk som Topplista");
          top.disabled = plTop === l.uri;
          top.addEventListener("click", function () {
            top.disabled = true;
            fetch(plPath("/api/review/topplista"), { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ uri: l.uri }) })
              .then(function (r) { return r.json(); })
              .then(function (o) { if (!o.ok) throw new Error(o.error || "Ikke lagret."); toast("Topplista bygger nå på " + l.name, { ms: 3000 }); return loadPlaylists(); })
              .catch(function (e) { top.disabled = false; plStatus.textContent = sayError("Ikke lagret. ", e.message); });
          });
          btns.appendChild(add); btns.appendChild(top);
        }
        // One list, by hand; it keeps its day of the week (server chartLists.ts).
        var one = button("btn", "Lag på nytt");
        one.disabled = !!out.busy;
        one.addEventListener("click", function () {
          one.disabled = true; one.textContent = "Lages nå …";
          post("/api/review/charts", { only: [l.cc] }).then(function () { toast(l.name + " lages nå. Det tar et halvt minutt.", { ms: 4000 }); })
            .catch(function (e) { one.disabled = false; one.textContent = "Lag på nytt"; plStatus.textContent = sayError("Ikke startet. ", e.message); });
        });
        btns.appendChild(one);
        row.appendChild(btns);
        box.appendChild(row);
      });
      if (lists.length) {
        var again = button("btn", out.busy ? "Lages nå …" : "Lag listene som står for tur nå");
        again.disabled = !!out.busy;
        again.addEventListener("click", function () {
          again.disabled = true; again.textContent = "Lages nå …";
          post("/api/review/charts", {}).then(function () { toast("Listene som står for tur lages nå.", { ms: 4000 }); })
            .catch(function (e) { plStatus.textContent = sayError("Ikke startet. ", e.message); });
        });
        box.appendChild(again);
      }
    }).catch(function () { $("ch-h").hidden = true; });
  }
  /* Spillrommet (gamesRoutes.ts, PROTOTYPE): RomM's games on this kiosk. Only while RomM is set. */
  function gmProfile() { return herScope() ? scope : defaultId; }
  function paintArcade(o) {
    var me = (o.profiles || []).filter(function (p) { return p.id === gmProfile(); })[0];
    $("gm-box").hidden = !o.configured || !me;
    if (!me) return;
    $("gm-on").checked = !!me.enabled;
    $("gm-label").textContent = me.home === "veggen" ? "Spillrommet på veggen hennes" : "Spillrommet i bunken hans";
    var r = o.romm || {};
    $("gm-status").textContent = r.error ? "RomM svarer ikke: " + r.error + (r.count !== null ? " (viser de " + r.count + " sist leste)" : "")
      : r.count === null ? "Ikke lest fra RomM ennå." : r.count + " spill på hylla." + (r.missing && r.missing.length ? " " + r.missing.length + " vises ikke, fordi RomM ikke finner fila: " + r.missing.join(", ") + "." : "")
        + (r.other ? " " + r.other + " er for konsoller som ikke kan spilles her ennå." : "");
    paintArcadeGames(o, me);
  }
  /*
   * Which games this child has, and which are good for two. All of them until a parent has chosen. One tick
   * is one change (gamesRoutes.ts): never the whole list, which does not know a game whose file is away.
   */
  var gmDrawn = "";
  function paintArcadeGames(o, me) {
    var list = (o.games || []).slice().sort(function (a, b) { return a.platformName.localeCompare(b.platformName) || a.name.localeCompare(b.name, "nb"); });
    var box = $("gm-list"), has = function (id) { return !me.shown || me.shown.indexOf(id) >= 0; }, two = function (id) { return (me.two || []).indexOf(id) >= 0; };
    $("gm-pick").hidden = !list.length;
    $("gm-pick-h").textContent = "Velg spill (" + list.filter(function (g) { return has(g.id); }).length + " av " + list.length + ")";
    $("gm-new").textContent = me.shown ? "Et nytt spill i samlingen kommer ikke på hylla her før du krysser av for det." : "Alle vises nå, og nye spill i samlingen kommer av seg selv.";
    // The same games: only the ticks, so that the box just pressed keeps the light.
    var sig = JSON.stringify(list);
    if (sig === gmDrawn) {
      Array.prototype.forEach.call(box.querySelectorAll("input"), function (c) { if (!c.disabled) c.checked = c.className === "gm-show" ? has(Number(c.value)) : two(Number(c.value)); });
      return;
    }
    gmDrawn = sig;
    box.textContent = "";
    list.forEach(function (g) {
      var row = el("div", "gm-row"), tick = function (cls, on, text, name) {
        var l = el("label", "check"), c = document.createElement("input");
        c.type = "checkbox"; c.className = cls; c.checked = on; c.value = g.id; c.setAttribute("aria-label", name);
        l.appendChild(c); l.appendChild(document.createTextNode(" " + text)); row.appendChild(l);
      };
      tick("gm-show", has(g.id), g.name + " (" + g.platformName + ")", g.name + " vises");
      tick("gm-two", two(g.id), "For to", g.name + " er for to");
      box.appendChild(row);
    });
  }
  function putArcade(change) {
    return fetch("/api/review/games", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(Object.assign({ profile: gmProfile() }, change)) }).then(answered);
  }
  $("gm-list").addEventListener("change", function (ev) {
    var c = ev.target, change = { game: Number(c.value) };
    change[c.className === "gm-show" ? "shown" : "two"] = c.checked;
    c.disabled = true;
    putArcade(change).then(function (o) { c.disabled = false; paintArcade(o); toast("Lagret", { ms: 1500 }); }, function (e) {
      c.disabled = false; c.checked = !c.checked;
      $("gm-status").textContent = sayError("Ikke lagret. ", e.message); showError(e.message);
    });
  });
  function loadArcade() {
    return getJSON("/api/review/games").then(paintArcade).catch(function () { $("gm-box").hidden = true; });
  }
  $("gm-on").addEventListener("change", function () {
    var box = $("gm-on");
    box.disabled = true;
    putArcade({ enabled: box.checked })
      .then(function (o) { paintArcade(o); toast(box.checked ? "Spillrommet er på" : "Spillrommet er skjult", { ms: 3000 }); })
      .catch(function (e) { box.checked = !box.checked; $("gm-status").textContent = sayError("Ikke lagret. ", e.message); })
      .then(function () { box.disabled = false; });
  });
  /* The new games on her wall. Only on a profile with a wall. */
  function askSpill(method, payload) {
    return fetch(plPath("/api/review/spill"), { method: method, headers: payload ? { "content-type": "application/json" } : {}, body: payload ? JSON.stringify(payload) : undefined })
      .then(function (r) { return r.json(); })
      .then(function (o) { if (!o.ok) throw new Error(o.error || "Ikke lagret."); $("sp-box").hidden = false; $("sp-status").textContent = ""; paintNewGames(o.games || []); return o; });
  }
  /* The new games (store/newGames.ts), one tick each. Drawn once: a redraw would take the light off the box just pressed. */
  function paintNewGames(games) {
    var host = $("sp-new");
    if (host.children.length === games.length) {
      games.forEach(function (g, i) { host.children[i].querySelector("input").checked = g.on; });
      return;
    }
    host.textContent = "";
    games.forEach(function (g) {
      var row = el("div"), label = el("label", "check"), box = el("input"), about = el("p", "hint", g.about);
      box.type = "checkbox"; box.checked = g.on; about.id = "sp-new-" + g.id; box.setAttribute("aria-describedby", about.id);
      box.addEventListener("change", function () {
        box.disabled = true;
        askSpill("PUT", { game: g.id, on: box.checked })
          .then(function () { toast(g.name + (box.checked ? " er på" : " er av"), { ms: 3000 }); })
          .catch(function (e) { box.checked = !box.checked; $("sp-status").textContent = sayError("Ikke lagret. ", e.message); })
          .then(function () { box.disabled = false; });
      });
      label.appendChild(box); label.appendChild(document.createTextNode(" " + g.name));
      row.appendChild(label); row.appendChild(about); if (g.note) { var note = el("details", "fold"); note.id = about.id + "-note"; note.open = !g.on; note.appendChild(el("summary", null, "Til deg: les dette før hun begynner")); g.note.forEach(function (t) { var p = el("p", "hint", t); p.style.marginTop = "8px"; note.appendChild(p); }); box.setAttribute("aria-describedby", about.id + " " + note.id); row.appendChild(note); }
      host.appendChild(row);
    });
  }
  function loadSpill() { return askSpill("GET").catch(function () { $("sp-box").hidden = true; }); }
  /* Bedtime (bedtime.ts), for the child whose page this is. */
  function btPath() { return "/api/review/bedtime?profile=" + encodeURIComponent(gmProfile()); }
  function paintBedtime(o) {
    var b = o.bedtime;
    $("bt-box").hidden = false;
    $("bt-label").textContent = herScope() ? "Leggetid på veggen hennes" : "Leggetid i bunken hans";
    $("bt-on").checked = !!b;
    // Not under a finger that is writing in it.
    var put = function (id, v) { if (document.activeElement !== $(id)) $(id).value = v; };
    put("bt-from", b ? b.from : "19:00"); put("bt-until", b ? b.until : "07:00"); put("bt-starts", (b && b.starts) || "");
    ["bt-from", "bt-until", "bt-starts"].forEach(function (id) { $(id).disabled = !b; });
    var d = b && b.starts ? new Date(b.starts + "T12:00:00") : null, later = d && d > new Date();
    // Tonight only, pressed in Home Assistant (haBridge.ts). It is over by itself in the morning.
    var x = o.tonight, hm = function (ms) { var t = new Date(ms); return ("0" + t.getHours()).slice(-2) + ":" + ("0" + t.getMinutes()).slice(-2); };
    $("bt-status").textContent = x ? (o.now.asleep ? "Alt unntatt musikken sover nå, til klokka " + hm(x.until) + "." : "Lenger i kveld: alt unntatt musikken sover fra " + hm(x.from) + " til " + hm(x.until) + ".") + " Det er satt i Home Assistant og gjelder bare denne gangen."
      : !b ? "Ingen leggetid: alt er åpent hele døgnet."
      : o.now.asleep ? "Alt unntatt musikken sover nå, til klokka " + b.until + "."
      : later ? "Ingen grenser før " + d.toLocaleDateString("nb-NO", { weekday: "long", day: "numeric", month: "long" }) + ". Da sover alt unntatt musikken fra " + b.from + " til " + b.until + "."
      : "Alt unntatt musikken sover fra " + b.from + " til " + b.until + ".";
  }
  function loadBedtime() {
    return getJSON(btPath()).then(paintBedtime).catch(function () { $("bt-box").hidden = true; });
  }
  /**
   * A time or a date typed on a computer is "changed" at every key, so 02:00 was saved on the way to
   * 20:30, and the kiosks go by what is saved. What is typed is saved on Enter or when the field is
   * left; a picker on a phone has no keys, and is saved when it has been still for a moment.
   */
  var SETTLE_MS = 1200, NOT_YET = "Ikke lagret ennå: trykk Enter, eller gå ut av feltet.";
  function whenSettled(ids, say, save) {
    var timer = null, typed = false, changed = false;
    function go() {
      clearTimeout(timer); typed = false;
      if (!changed) return;
      changed = false;
      save().then(function (ok) { if (!ok) changed = true; });
    }
    ids.forEach(function (id) {
      var f = $(id);
      f.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter") { ev.preventDefault(); go(); } else if (ev.key !== "Tab" && ev.key !== "Shift") typed = true;
      });
      f.addEventListener("change", function () {
        changed = true; clearTimeout(timer);
        if (typed) say(NOT_YET); else timer = setTimeout(go, SETTLE_MS);
      });
      f.addEventListener("blur", go);
    });
  }
  /** Resolves to whether it was saved. */
  function saveBedtime() {
    var b = $("bt-on").checked ? { from: $("bt-from").value, until: $("bt-until").value, starts: $("bt-starts").value || null } : null;
    return fetch(btPath(), { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ bedtime: b }) })
      .then(answered)
      .then(function (o) { paintBedtime(o); toast("Lagret. " + $("bt-status").textContent, { ms: 3500 }); loadNeeds(); return true; })
      .catch(function (e) { $("bt-status").textContent = /^bedtime:/.test(e.message) ? "Ikke lagret. Sjekk klokkeslettene og datoen." : sayError("Ikke lagret. ", e.message); return false; });
  }
  $("bt-on").addEventListener("change", function () {
    var box = $("bt-on");
    saveBedtime().then(function (ok) { if (!ok) box.checked = !box.checked; });
  });
  whenSettled(["bt-from", "bt-until", "bt-starts"], function (t) { $("bt-status").textContent = t; }, saveBedtime);
  /* The family's own places on the map of Norway (places.ts), for the child with the wall. */
  var nkMax = 5, nkLines = {}, nkTurn = 0;
  function nkPath() { return "/api/review/steder?profile=" + encodeURIComponent(gmProfile()); }
  var NK_FIELDS = [["n", "Navn", "Hytta"], ["p", "Punkt (breddegrad, lengdegrad)", "61.2000, 8.6000"], ["eget", "Fra dere", "Her fant du krabben."], ["land", "Naturen: hvordan ser det ut der?", ""], ["folk", "Folk: hvem bor der, og hva gjør de?", ""], ["navn", "Navnet: hva betyr det?", ""]];
  /** "59.75, 10.55", with decimal commas too, or a link with the numbers in it. North first, and turned when they are the other way. */
  function nkPoint(text) {
    var t = String(text), m = t.match(/[0-9]+[.][0-9]+/g);
    if (!m || m.length < 2) m = t.replace(/([0-9]),([0-9])/g, "$1.$2").match(/[0-9]+(?:[.][0-9]+)?/g);
    if (!m || m.length < 2) return null;
    var a = Number(m[0]), b = Number(m[1]);
    return a >= b ? [b, a] : [a, b];
  }
  function nkRow(x) {
    var box = el("div", "nk-one");
    NK_FIELDS.forEach(function (f) {
      var label = el("label", null, f[1]), input = document.createElement("input");
      input.type = "text"; input.autocomplete = "off"; input.placeholder = f[2]; input.setAttribute("data-nk", f[0]);
      if (nkLines[f[0]]) input.maxLength = nkLines[f[0]];
      input.value = f[0] === "p" ? (x.p ? x.p[1] + ", " + x.p[0] : "") : x[f[0]] || "";
      input.addEventListener("input", function () { $("nk-status").textContent = "Ikke lagret ennå."; });
      label.appendChild(input); box.appendChild(label);
    });
    var gone = el("button", "btn", "Fjern stedet"); gone.type = "button";
    gone.addEventListener("click", function () { box.remove(); nkCount(); $("nk-status").textContent = "Ikke lagret ennå."; });
    box.appendChild(gone);
    return box;
  }
  function nkCount() { $("nk-add").hidden = $("nk-list").children.length >= nkMax; }
  function paintPlaces(o) {
    nkMax = o.max; nkLines = o.lines;
    $("nk-list").textContent = "";
    o.places.forEach(function (x) { $("nk-list").appendChild(nkRow(x)); });
    nkCount();
  }
  function loadPlaces() {
    var turn = ++nkTurn;
    $("nk-box").hidden = true; $("nk-status").textContent = "";
    if (!herScope()) return Promise.resolve();
    return getJSON(nkPath()).then(function (o) { if (turn === nkTurn) { paintPlaces(o); $("nk-box").hidden = false; } }).catch(function () {});
  }
  $("nk-add").addEventListener("click", function () { var r = nkRow({}); $("nk-list").appendChild(r); nkCount(); r.querySelector("input").focus(); });
  $("nk-save").addEventListener("click", function () {
    var wrong = "", places = Array.prototype.map.call($("nk-list").children, function (box) {
      var x = {};
      NK_FIELDS.forEach(function (f) { var v = box.querySelector('[data-nk="' + f[0] + '"]').value.trim(); if (f[0] === "p") x.p = nkPoint(v); else if (v) x[f[0]] = v; });
      if (!x.n) wrong = "Et av stedene mangler navn."; else if (!x.p) wrong = "Punktet til " + x.n + " må være to tall, for eksempel 61.2000, 8.6000.";
      return x;
    });
    if (wrong) { $("nk-status").textContent = "Ikke lagret. " + wrong; return; }
    var path = nkPath(), turn = nkTurn;
    fetch(path, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ places: places }) }).then(answered)
      .then(function (o) { if (turn !== nkTurn) return; paintPlaces(o); $("nk-status").textContent = "Lagret. Barnet ser stedene neste gang kartet åpnes."; })
      .catch(function (e) { if (turn === nkTurn) $("nk-status").textContent = /^places:/.test(e.message) ? "Ikke lagret. Hvert sted må ha sitt eget navn og ligge på fastlandet i Norge eller på øyene langs kysten." : sayError("Ikke lagret. ", e.message); });
  });
  /** Who can fetch a child's recordings (device.ts voiceRefused). */
  function whoHears(locked, whose) {
    return locked ? "Bare maskinen " + whose + " kan hente stemmeopptakene."
      : "Så lenge maskinen " + whose + " ikke har sin egen nøkkel, kan alle på hjemmenettet hente stemmeopptakene.";
  }
  /* Synge (synge.ts): the switch, and her recordings. On his kiosk it is one of the studio's games (paintHisSynge). */
  var syArmed = null;
  function paintSynge(o) {
    $("sy-box").hidden = false;
    $("sy-on").checked = !!o.enabled;
    $("sy-lamps").checked = !!o.lamps;
    $("sy-tones").checked = !!o.tones;
    $("sy-refreng").checked = !!o.refreng;
    $("sy-lamps").disabled = $("sy-tones").disabled = $("sy-refreng").disabled = !o.enabled;
    paintHerRefreng(!!o.enabled && !!o.refreng);
    $("sy-clear").hidden = !o.songs;
    $("sy-clear").textContent = "Slett opptakene";
    clearTimeout(syArmed); syArmed = null;
    $("sy-status").textContent = (o.songs ? o.songs + " opptak er lagret. " : "Ingen opptak er lagret. ") + whoHears(o.locked, "hennes");
  }
  var paintHerRefreng = sangPanel($("sy-refreng-box"), $("sy-refreng-list"), $("sy-refreng-status"), function (p) { return plPath(p); });
  function askSynge(method, payload) {
    return fetch(plPath("/api/review/synge"), { method: method, headers: payload ? { "content-type": "application/json" } : {}, body: payload ? JSON.stringify(payload) : undefined })
      .then(function (r) { return r.json(); })
      .then(function (o) { if (!o.ok) throw new Error(o.error || "Ikke lagret."); return o; });
  }
  function loadSynge() {
    return askSynge("GET").then(paintSynge).catch(function () { $("sy-box").hidden = true; });
  }
  $("sy-on").addEventListener("change", function () {
    var box = $("sy-on");
    box.disabled = true;
    askSynge("PUT", { enabled: box.checked })
      .then(function (o) { paintSynge(o); toast(o.enabled ? "Synge er på hos henne" : "Synge er skjult", { ms: 3000 }); })
      .catch(function (e) { box.checked = !box.checked; $("sy-status").textContent = sayError("Ikke lagret. ", e.message); })
      .then(function () { box.disabled = false; });
  });
  [["sy-lamps", "lamps", "Lampene er på", "Lampene er av"], ["sy-tones", "tones", "Treff tonen er på", "Treff tonen er av"], ["sy-refreng", "refreng", "Sangstjerner er på", "Sangstjerner er av"]].forEach(function (x) {
    $(x[0]).addEventListener("change", function () {
      var box = $(x[0]), want = {};
      want[x[1]] = box.checked;
      box.disabled = true;
      askSynge("PUT", want)
        .then(function (o) { paintSynge(o); toast(o[x[1]] ? x[2] : x[3], { ms: 3000 }); })
        .catch(function (e) { box.checked = !box.checked; box.disabled = false; $("sy-status").textContent = sayError("Ikke lagret. ", e.message); });
    });
  });
  $("sy-clear").addEventListener("click", function () {
    if (!syArmed) {
      $("sy-clear").textContent = "Trykk igjen for å slette alle";
      syArmed = setTimeout(function () { syArmed = null; $("sy-clear").textContent = "Slett opptakene"; }, 4000);
      return;
    }
    askSynge("DELETE").then(paintSynge).catch(function (e) { $("sy-status").textContent = sayError("Ikke slettet. ", e.message); });
  });
  /* Synthen (synthen.ts): the switch. Only on a profile with a wall. */
  function askSynthen(method, payload) {
    return fetch(plPath("/api/review/synthen"), { method: method, headers: payload ? { "content-type": "application/json" } : {}, body: payload ? JSON.stringify(payload) : undefined })
      .then(function (r) { return r.json(); })
      .then(function (o) { if (!o.ok) throw new Error(o.error || "Ikke lagret."); $("sn-box").hidden = false; $("sn-on").checked = !!o.enabled; $("sn-status").textContent = ""; return o; });
  }
  function loadSynthen() { return askSynthen("GET").catch(function () { $("sn-box").hidden = true; }); }
  $("sn-on").addEventListener("change", function () {
    var box = $("sn-on");
    box.disabled = true;
    askSynthen("PUT", { enabled: box.checked })
      .then(function (o) { toast(o.enabled ? "Synthen er på hos henne innen fem minutter" : "Synthen er skjult", { ms: 3000 }); })
      .catch(function (e) { box.checked = !box.checked; $("sn-status").textContent = sayError("Ikke lagret. ", e.message); })
      .then(function () { box.disabled = false; });
  });
  $("vd-on").addEventListener("change", function () {
    var box = $("vd-on");
    box.disabled = true;
    fetch(plPath("/api/review/verden"), { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ enabled: box.checked }) })
      .then(function (r) { return r.json(); })
      .then(function (o) { if (!o.ok) throw new Error(o.error || "Ikke lagret."); box.checked = o.enabled; toast(o.enabled ? "Verden rundt er på veggen hennes" : "Verden rundt er skjult", { ms: 3000 }); })
      .catch(function (e) { box.checked = !box.checked; plStatus.textContent = sayError("Ikke lagret. ", e.message); })
      .then(function () { box.disabled = false; });
  });
  function plHit(h) {
    var row = el("div", "mini week-row");
    row.appendChild(art(h, "art"));
    var meta = el("div", "meta");
    meta.appendChild(el("div", "artist", h.name));
    meta.appendChild(el("div", "sub", h.owner ? "Laget av " + h.owner : "Qobuz"));
    row.appendChild(meta);
    var btns = el("div", "week-btns");
    var look = button("btn", "Se"), add = button("btn", "Legg til");
    var said = el("div", "pl-preview");
    look.addEventListener("click", function () {
      look.disabled = true;
      said.textContent = "Henter …";
      getJSON(plPath("/api/review/playlists/preview?uri=" + encodeURIComponent(h.uri))).then(function (p) {
        if (!p || !p.name) { said.textContent = "Music Assistant kunne ikke vise denne."; return; }
        said.textContent = p.songs + " sanger, " + p.records + " plater blant de " + p.read + " første. " +
          (p.explicit ? p.explicit + " av dem er eksplisitte og tas bort. " : "Ingen eksplisitte. ") +
          (p.artists.length ? "Blant andre: " + p.artists.join(", ") + "." : "");
      }).catch(function () { said.textContent = "Music Assistant kunne ikke vise denne."; });
    });
    add.addEventListener("click", function () {
      add.disabled = true;
      plSave(plAdd({ uri: h.uri, label: "", group: "" }), "Lagt i butikken hennes: " + h.name).then(function (ok) { if (ok) row.remove(); else add.disabled = false; });
    });
    btns.appendChild(look); btns.appendChild(add);
    row.appendChild(btns);
    row.appendChild(said);
    return row;
  }
  plBox.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var q = $("pl-q").value.trim();
    if (!q || !weekProfile) return;
    plStatus.textContent = "Søker …";
    $("pl-hits-h").hidden = true;
    plResults.textContent = "";
    getJSON(plPath("/api/review/playlists/search?q=" + encodeURIComponent(q))).then(function (out) {
      var on = plNow.map(function (e) { return e.uri; });
      var res = (out.results || []).filter(function (h) { return on.indexOf(h.uri) < 0; });
      plStatus.textContent = res.length ? "" : "Fant ingen spillelister for «" + q + "».";
      $("pl-hits-h").hidden = !res.length;
      res.forEach(function (h) { plResults.appendChild(plHit(h)); });
    }).catch(function (e) { plStatus.textContent = sayError("Søket feilet. ", e.message); });
  });
  /* The way to each card of Oppsett: her page is seven screens long. Each card hides itself, so this follows. */
  var jumpEl = $("setup-jump"), setupCards = Array.prototype.slice.call(document.querySelectorAll("#view-setup > [data-jump]")), jumpSig = "";
  function paintJump() {
    var open = setupCards.filter(function (c) { return !c.hidden; }), sig = open.map(function (c) { return c.id; }).join();
    if (sig === jumpSig) return;
    jumpSig = sig;
    jumpEl.hidden = open.length < 3;
    jumpEl.textContent = "";
    open.forEach(function (c) {
      var b = button("fchip", c.getAttribute("data-jump"));
      b.addEventListener("click", function () { c.setAttribute("tabindex", "-1"); c.scrollIntoView({ block: "start" }); c.focus({ preventScroll: true }); });
      jumpEl.appendChild(b);
    });
  }
  if (window.MutationObserver) new MutationObserver(paintJump).observe($("view-setup"), { attributes: true, attributeFilter: ["hidden"], subtree: true });
  /* ── her alarm clock (plan §6; alarmRunner.ts) ── */
  var alarmBox = $("alarm-box"), alarmStatus = $("alarm-status");
  var ALARM_PHASE = { ringer: "Ringer nå.", slumrer: "Slumrer nå.", lyser: "Veggen lyser opp nå." };
  var ALARM_DAY = ["søn", "man", "tir", "ons", "tor", "fre", "lør"];
  function paintAlarm(a) {
    alarmBox.hidden = false;
    $("alarm-on").checked = a.enabled;
    // Not under a finger that is writing in it.
    if (document.activeElement !== $("alarm-time")) $("alarm-time").value = a.time;
    if (document.activeElement !== $("alarm-len")) $("alarm-len").value = a.maxRingMinutes;
    segPaint($("alarm-days"), a.days);
    var next = a.nextRing ? new Date(a.nextRing) : null;
    alarmStatus.textContent = ALARM_PHASE[a.phase] || (a.enabled && next
      ? "Neste: " + ALARM_DAY[next.getDay()] + " " + String(next.getHours()).padStart(2, "0") + ":" + String(next.getMinutes()).padStart(2, "0") + "."
      : "Av.");
    // The last ring's chime failed, or nothing was heard (alarmRunner.ts, fault).
    if (a.fault) {
      var f = new Date(a.fault.at);
      alarmStatus.textContent += " " + ALARM_DAY[f.getDay()] + " " + String(f.getHours()).padStart(2, "0") + ":" + String(f.getMinutes()).padStart(2, "0") + ": "
        + (a.fault.heard === "station" ? "klokkespillet kunne ikke spilles, så en kanal fra hylla hennes ringte i stedet."
          : a.fault.heard === "music" ? "klokkespillet kunne ikke spilles over musikken som alt sto på."
          : a.fault.heard === "late" ? "lyden kom for sent, fordi Music Assistant ikke svarte med en gang."
          : "VEKKERKLOKKA GA INGEN LYD. Sjekk høyttaleren, og SERVER_URL på serveren.");
    }
  }
  function loadAlarm() {
    if (!weekProfile) return;
    getJSON("/api/review/alarm?profile=" + encodeURIComponent(weekProfile)).then(paintAlarm).catch(function () { alarmBox.hidden = true; });
  }
  function saveAlarm(patch) {
    if (!weekProfile) return Promise.resolve(false);
    alarmStatus.textContent = "Lagrer …";
    return fetch("/api/review/alarm?profile=" + encodeURIComponent(weekProfile), {
      method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(patch),
    }).then(function (r) {
      return r.json().catch(function () { return { error: "HTTP " + r.status }; }).then(function (out) {
        if (!r.ok) throw new Error(out.error || "HTTP " + r.status);
        paintAlarm(out);
        return true;
      });
    }).catch(function (e) { alarmStatus.textContent = sayError("Ikke lagret. ", e.message); return false; });
  }
  $("alarm-on").addEventListener("change", function () {
    var box = $("alarm-on");
    saveAlarm({ enabled: box.checked }).then(function (ok) { if (!ok) box.checked = !box.checked; });
  });
  whenSettled(["alarm-time"], function (t) { alarmStatus.textContent = t; }, function () {
    var time = $("alarm-time").value;
    if (!time) { alarmStatus.textContent = "Ikke lagret. Sjekk klokkeslettet."; return Promise.resolve(false); }
    return saveAlarm({ time: time });
  });
  $("alarm-len").addEventListener("change", function () {
    var n = Math.round(Number($("alarm-len").value));
    if (n >= 1 && n <= 30) saveAlarm({ maxRingMinutes: n }); else alarmStatus.textContent = "Mellom 1 og 30 minutter.";
  });
  Array.prototype.forEach.call($("alarm-days").children, function (b) {
    b.addEventListener("click", function () { saveAlarm({ days: b.getAttribute("data-v") }); });
  });

  /* ── her room light (plan §10; roomLight.ts, store/light.ts) ── */
  var lightBox = $("light-box"), lightStatus = $("light-status"), lightNow = null, lightSeq = 0;
  /** Whose lamps the card is about: the child on screen. */
  function lightOf() { return scope || defaultId; }
  /** Edits to the moods, and how many of them the server has: they differ while something is not saved. */
  var moodEdits = 0, moodsSaved = 0, moodsOf = null;
  ["input", "change"].forEach(function (t) { $("light-moods").addEventListener(t, function () { moodEdits++; }); });
  function lightKind(modes) {
    var c = modes.some(function (m) { return ["rgb", "rgbw", "rgbww", "hs", "xy"].indexOf(m) >= 0; });
    if (c) return "farge";
    if (modes.indexOf("color_temp") >= 0) return "hvitt";
    return modes.length === 1 && modes[0] === "onoff" ? "av/på" : "dimbar";
  }
  function paintLightList() {
    var list = $("light-list"), q = $("light-filter").value.trim().toLowerCase();
    list.textContent = "";
    if (!lightNow) return;
    if (!lightNow.candidates) { list.appendChild(el("p", "empty", "Får ikke kontakt med Home Assistant akkurat nå.")); return; }
    var mine = lightNow.lights;
    var rows = lightNow.candidates.slice().sort(function (a, b) {
      return (mine.indexOf(b.id) >= 0) - (mine.indexOf(a.id) >= 0) || a.name.localeCompare(b.name, "nb");
    });
    rows.forEach(function (l) {
      var on = mine.indexOf(l.id) >= 0;
      if (q && !on && (l.name + " " + l.id).toLowerCase().indexOf(q) < 0) return;
      var lab = document.createElement("label");
      var box = document.createElement("input");
      box.type = "checkbox"; box.checked = on;
      box.addEventListener("change", function () {
        var next = mine.filter(function (x) { return x !== l.id; });
        if (box.checked) next.push(l.id);
        saveLight({ lights: next });
      });
      lab.appendChild(box);
      lab.appendChild(document.createTextNode(l.name + (l.available ? "" : " (utilgjengelig)")));
      lab.appendChild(el("span", "sub", lightKind(l.modes) + " · " + l.id));
      list.appendChild(lab);
    });
  }
  function rgbHex(c) { return "#" + c.map(function (n) { return ("0" + n.toString(16)).slice(-2); }).join(""); }
  function hexRgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16); }); }
  function moodRow(m) {
    var row = el("div", "mood-row", "");
    var label = document.createElement("input"); label.type = "text"; label.maxLength = 20; label.value = m.label; label.setAttribute("aria-label", "Navn");
    var level = document.createElement("input"); level.type = "number"; level.min = 1; level.max = 100; level.value = m.level; level.setAttribute("aria-label", "Styrke i prosent");
    var kind = document.createElement("select"); kind.innerHTML = "<option value=farge>Farge</option><option value=hvit>Hvitt</option><option value=scene>Scene i HA</option>"; kind.value = m.scene ? "scene" : m.rgb ? "farge" : "hvit"; kind.setAttribute("aria-label", "Slags lys");
    // A scene from HA: HA sets her lights; the colour is only the tile's on her wall.
    var scene = document.createElement("select"); scene.setAttribute("aria-label", "Scene i Home Assistant");
    var known = (lightNow && lightNow.scenes) || [];
    if (m.scene && !known.some(function (s) { return s.id === m.scene; })) known = [{ id: m.scene, name: m.scene + " (finnes ikke nå)" }].concat(known);
    known.forEach(function (s) { var o = document.createElement("option"); o.value = s.id; o.textContent = s.name + " · " + s.id; scene.appendChild(o); });
    if (m.scene) scene.value = m.scene;
    var colour = document.createElement("input"); colour.type = "color"; colour.value = rgbHex(m.rgb || [255, 160, 80]); colour.setAttribute("aria-label", "Farge");
    var kelvin = document.createElement("input"); kelvin.type = "number"; kelvin.min = 2000; kelvin.max = 6500; kelvin.step = 100; kelvin.value = m.kelvin || 2700; kelvin.setAttribute("aria-label", "Kelvin");
    var pct = el("span", "sub", "%");
    function show() {
      var k = kind.value;
      colour.hidden = k === "hvit"; kelvin.hidden = k !== "hvit"; scene.hidden = k !== "scene";
      level.hidden = pct.hidden = k === "scene";
      colour.title = k === "scene" ? "Fargen på flisen på veggen hennes" : "";
    }
    kind.addEventListener("change", show); show();
    var del = document.createElement("button"); del.type = "button"; del.className = "btn"; del.textContent = "Fjern";
    del.addEventListener("click", function () { row.remove(); moodEdits++; });
    [label, level, pct, kind, scene, colour, kelvin, del].forEach(function (x) { row.appendChild(x); });
    row.read = function () {
      var f = kind.value === "farge";
      if (kind.value === "scene") return { label: label.value.trim(), level: 100, rgb: hexRgb(colour.value), kelvin: null, scene: scene.value || null };
      return { label: label.value.trim(), level: Math.round(Number(level.value)), rgb: f ? hexRgb(colour.value) : null, kelvin: f ? null : Math.round(Number(kelvin.value)) };
    };
    return row;
  }
  /** The drawing of the room (server: rooms.ts), its switch, and which light each lamp in it is. */
  function paintRoom() {
    var d = lightNow.drawing, his = !herScope(), box = $("room-on"), pic = $("room-pic"), lamps = $("room-lamps"), n = 0;
    box.checked = !!lightNow.room;
    box.disabled = !d && !lightNow.room;
    $("room-of").textContent = his ? "Vis rommet hans på skjermen: tegningen med lampene å trykke på" : "Vis rommet hennes i lysarket: tegningen med lampene å trykke på";
    pic.hidden = !d;
    if (d) { var src = "/api/review/room?profile=" + encodeURIComponent(lightOf()) + "&v=" + d.v; if (pic.getAttribute("src") !== src) pic.src = src; }
    lamps.textContent = "";
    if (d) d.lamps.forEach(function (l) {
      var row = document.createElement("label"), pick = document.createElement("select"), names = {};
      row.className = "room-lamp";
      (lightNow.candidates || []).forEach(function (c) { names[c.id] = c.name; });
      function opt(text, value) { var o = el("option", null, text); o.value = value; pick.appendChild(o); }
      opt("Bare pynt", "");
      lightNow.lights.forEach(function (id) { opt(names[id] || id, id); });
      pick.value = lightNow.lamps[l.k] || "";
      if (pick.value) n++;
      pick.addEventListener("change", function () {
        var next = Object.assign({}, lightNow.lamps);
        if (pick.value) next[l.k] = pick.value; else delete next[l.k];
        saveLight({ lamps: next });
      });
      row.appendChild(el("span", null, l.label));
      row.appendChild(pick);
      lamps.appendChild(row);
    });
    $("room-hint").textContent = !d ? "Det ligger ingen tegning av rommet på serveren. Se docs/ROOM-LIGHT.md."
      : !lightNow.lights.length ? "Velg lysene over først."
      : !n ? "Velg hvilket lys hver lampe på tegningen er. Uten minst én vises ikke rommet."
      : lightNow.room ? "Rommet er på. Det vises på skjermen innen et minutt." : "Klart. Det vises ikke før du krysser av over.";
  }
  function paintLight(out) {
    lightNow = Object.assign({}, lightNow || {}, out);
    lightBox.hidden = false;
    var his = !herScope();
    $("light-of").textContent = his ? "Lysene på rommet hans" : "Lysene på rommet hennes";
    $("light-control-of").textContent = his ? "Han kan styre lyset fra skjermen (Lysstyring)" : "Hun kan styre lyset fra veggen (Lysstyring)";
    // Fest, the moods and the sunrise are her wall's.
    $("light-hers").hidden = his;
    paintRoom();
    $("light-control").checked = lightNow.control;
    $("light-fest").checked = lightNow.fest;
    // Moods changed and not saved stay, whatever else on this card is read again or saved.
    if (moodsOf !== lightOf()) { moodsOf = lightOf(); moodsSaved = moodEdits; }
    if (moodsSaved === moodEdits) {
      var moods = $("light-moods"); moods.textContent = "";
      lightNow.moods.forEach(function (m) { moods.appendChild(moodRow(m)); });
      $("light-moods-fold").querySelector("summary").textContent = "Stemninger hun kan velge (" + lightNow.moods.length + ")";
    }
    paintLightList();
    lightStatus.textContent = (lightNow.lights.length ? lightNow.lights.length + " lys valgt." : his ? "Ingen lys valgt." : "Ingen lys valgt: veggen viser ikke lyset.")
      + (moodsSaved === moodEdits ? "" : " Stemningene er endret, men ikke lagret.");
  }
  function loadLight() {
    var id = lightOf(), n = ++lightSeq;
    if (!id) return;
    lightNow = null;
    // Another child chosen meanwhile: this answer is not theirs.
    getJSON("/api/review/light?profile=" + encodeURIComponent(id)).then(function (out) { if (n === lightSeq && id === lightOf()) paintLight(out); })
      .catch(function () { if (n === lightSeq) lightBox.hidden = true; });
  }
  function saveLight(patch) {
    var id = lightOf(), n = lightSeq;
    if (!id) return;
    var edits = moodEdits;
    lightStatus.textContent = "Lagrer …";
    fetch("/api/review/light?profile=" + encodeURIComponent(id), {
      method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(patch),
    }).then(function (r) {
      return r.json().catch(function () { return { error: "HTTP " + r.status }; }).then(function (out) {
        if (!r.ok) throw new Error(out.error || "HTTP " + r.status);
        if (n !== lightSeq) return;
        if (patch.moods) moodsSaved = edits;
        paintLight(out);
      });
    }).catch(function (e) { if (n === lightSeq) { if (lightNow) paintLight({}); lightStatus.textContent = sayError("Ikke lagret. ", e.message); } });
  }
  $("room-on").addEventListener("change", function () { saveLight({ room: $("room-on").checked }); });
  $("light-filter").addEventListener("input", paintLightList);
  $("light-control").addEventListener("change", function () { saveLight({ control: $("light-control").checked }); });
  $("light-fest").addEventListener("change", function () { saveLight({ fest: $("light-fest").checked }); });
  $("light-mood-add").addEventListener("click", function () {
    if ($("light-moods").children.length >= 8) { lightStatus.textContent = "Høyst åtte stemninger."; return; }
    $("light-moods").appendChild(moodRow({ label: "", level: 50, rgb: [255, 160, 80], kelvin: null }));
    moodEdits++;
  });
  $("light-moods-save").addEventListener("click", function () {
    var moods = Array.prototype.map.call($("light-moods").children, function (r) { return r.read(); });
    var bad = moods.filter(function (m) {
      if (m.scene !== undefined) return !m.label || !m.scene;
      return !m.label || !(m.level >= 1 && m.level <= 100) || (m.kelvin !== null && !(m.kelvin >= 2000 && m.kelvin <= 6500));
    });
    if (bad.length) { lightStatus.textContent = "Hver stemning trenger et navn, styrke 1–100 og hvitt mellom 2000 og 6500 K, eller en scene."; return; }
    saveLight({ moods: moods });
  });

  function loadWeek() {
    if (!weekProfile) return;
    loadNote();
    loadChat();
    loadPlan();
    loadUkas(); loadHylle();
    loadAlarm();
    loadLight();
    shelfResults.textContent = ""; shelfStatus.textContent = ""; $("shelf-hits-h").hidden = true;
    loadShelves();
    plResults.textContent = ""; plStatus.textContent = ""; $("pl-hits-h").hidden = true;
    loadPlaylists();
    var seq = ++weekSeq;
    getJSON("/api/review/digest?days=7&profile=" + encodeURIComponent(weekProfile)).then(function (d) {
      if (seq === weekSeq) renderWeek(d);
    }).catch(function (e) {
      if (seq !== weekSeq) return;
      weekBody.textContent = "";
      weekBody.appendChild(el("p", "empty", "Kunne ikke hente uka: " + e.message));
    });
  }

  /**
   * "Ukas øving" (store/ukas.ts): the times table and the practice words of the week, as the school
   * plan has them and the parent corrects them. Nothing of it is on her wall before the button is
   * pressed. This week, and the next one when the plan has it or it is Friday.
   */
  var ukasBox = $("ukas-box"), ukasFor = null;
  function ukasTouched() { return !!ukasBox.querySelector("[data-touched]"); }
  function askUkas(payload) {
    return fetch(plPath("/api/review/ukas"), {
      method: payload ? "PUT" : "GET", headers: payload ? { "content-type": "application/json" } : { accept: "application/json" }, body: payload ? JSON.stringify(payload) : undefined
    }).then(function (r) {
      return r.json().catch(function () { return { ok: false, error: "HTTP " + r.status }; });
    }).then(function (o) { if (!o.ok) throw new Error(o.error || "Ikke lagret."); return o.weeks || []; });
  }
  function loadUkas() {
    // What the parent is in the middle of writing is not painted over.
    if (ukasTouched() && ukasFor === weekProfile) return;
    var who = weekProfile;
    askUkas().then(function (weeks) { if (who === weekProfile) paintUkas(weeks); })
      .catch(function () { if (ukasFor !== who) ukasBox.textContent = ""; });
  }
  function paintUkas(weeks) {
    ukasBox.textContent = ""; ukasFor = weekProfile;
    weeks.forEach(function (w, i) { ukasBox.appendChild(ukasCard(w, i === 0)); });
  }
  function ukasCard(w, first) {
    var has = w.confirmed, from = has || w.proposal, tables = from.tables.slice();
    var card = el("div", "note ukas"), when = first ? "denne uka" : "neste uke";
    card.appendChild(el("b", null, "Ukas øving · uke " + w.week + (first ? "" : " (neste uke)")));
    card.appendChild(el("p", "hint", !w.planned ? "Ukeplanen dekker ikke denne uka. Fyll inn selv, eller la det være."
      : w.proposal.lines.length ? "Fra ukeplanen: " + w.proposal.lines.map(function (l) { return "«" + l + "»"; }).join(" ")
      : "Ukeplanen nevner verken gangetabell eller øveord. Fyll inn selv, eller la det være."));
    card.appendChild(el("div", "field-label", "Gangetabell"));
    var row = el("div", "ukas-tables");
    row.setAttribute("role", "group"); row.setAttribute("aria-label", "Gangetabell, uke " + w.week);
    for (var n = 1; n <= 10; n++) (function (n) {
      var b = button("fchip", n);
      b.setAttribute("aria-label", n + "-gangen");
      b.setAttribute("aria-pressed", tables.indexOf(n) >= 0 ? "true" : "false");
      b.addEventListener("click", function () {
        var at = tables.indexOf(n);
        if (at >= 0) tables.splice(at, 1); else tables.push(n);
        b.setAttribute("aria-pressed", at >= 0 ? "false" : "true");
        card.setAttribute("data-touched", "");
      });
      row.appendChild(b);
    })(n);
    card.appendChild(row);
    var label = el("label", null, "Øveord"), words = el("textarea");
    label.htmlFor = words.id = "ukas-words-" + w.monday;
    words.rows = 2; words.placeholder = "Ordene med komma mellom"; words.spellcheck = true; words.lang = "nb"; words.autocapitalize = "off";
    words.value = from.words.join(", ");
    words.addEventListener("input", function () { card.setAttribute("data-touched", ""); });
    card.appendChild(label); card.appendChild(words);
    card.appendChild(el("p", "hint", "Hun ser ordet, skjuler det og skriver det. Se over at de er skrevet riktig: hun øver på dem slik de står her."));
    var btns = el("div", "note-row"), status = el("p", "plan-status", has
      ? "Bekreftet " + shortDate(has.at) + ". Ligger øverst i spillene hennes " + when + "."
      : "Ikke bekreftet. Hun ser ingenting av dette.");
    status.setAttribute("role", "status"); status.style.margin = "0";
    function save(payload, said) {
      status.textContent = "Lagrer …";
      // Only this card is painted anew: the other week may be half written.
      askUkas(payload).then(function (weeks) {
        var now = weeks.filter(function (x) { return x.monday === w.monday; })[0];
        if (now && card.parentNode) card.parentNode.replaceChild(ukasCard(now, first), card);
        loadHylle();
        toast(said, { ms: 3500 });
      })
        .catch(function (e) { status.textContent = sayError("Ikke lagret. ", e.message); });
    }
    var yes = button("btn yes", has ? "Lagre endringen" : "Bekreft og vis henne");
    yes.addEventListener("click", function () {
      var list = words.value.split(/[,;\\n]+/).map(function (x) { return x.trim(); }).filter(Boolean);
      if (!tables.length && !list.length && !has) { status.textContent = "Velg en gangetabell eller skriv inn øveord først."; return; }
      save({ monday: w.monday, tables: tables, words: list }, tables.length || list.length ? "Ukas øving er klar for uke " + w.week : "Ukas øving er tatt bort for uke " + w.week);
    });
    btns.appendChild(yes);
    if (has) {
      var no = button("btn", "Ta bort");
      no.addEventListener("click", function () { save({ monday: w.monday, tables: [], words: [] }, "Ukas øving er tatt bort for uke " + w.week); });
      btns.appendChild(no);
    }
    card.appendChild(btns); card.appendChild(status);
    return card;
  }

  /**
   * "Ukas hylle" (hylleRoutes.ts): what stands beside the practice at the top of her games. The plan's topics
   * are found by the server's own table; the encyclopedia and the dictionary are asked only by the buttons here.
   * An article is on the shelf only after its text has been shown to the parent.
   */
  var hylleBox = $("hylle-box"), hylleFor = null;
  function askHylle(path, payload, method) {
    return fetch(plPath("/api/review/hylle" + path), {
      method: method || (payload ? "POST" : "GET"), headers: payload ? { "content-type": "application/json" } : { accept: "application/json" }, body: payload ? JSON.stringify(payload) : undefined
    }).then(function (r) {
      return r.json().catch(function () { return { ok: false, error: "HTTP " + r.status }; });
    }).then(function (o) { if (!o.ok) throw new Error(o.error || "Det gikk ikke."); return o; });
  }
  function loadHylle() {
    if (hylleBox.querySelector("[data-touched]") && hylleFor === weekProfile) return;
    var who = weekProfile;
    askHylle("").then(function (o) {
      if (who !== weekProfile) return;
      hylleBox.textContent = ""; hylleFor = who;
      o.weeks.forEach(function (w, i) { hylleBox.appendChild(hylleCard(w, o, i === 0)); });
    }).catch(function () { if (hylleFor !== who) hylleBox.textContent = ""; });
  }
  function hylleCard(w, all, first) {
    var has = w.shelf, card = el("div", "note ukas"), games = has ? has.games.slice() : [], articles = has ? has.articles.slice() : [], meanings = {};
    if (has) Object.keys(has.meanings).forEach(function (k) { meanings[k] = has.meanings[k]; });
    var status = el("p", "plan-status", has ? "Lagret " + shortDate(has.at) + ". Hun har det " + (first ? "denne uka" : "neste uke") + "." : "Ingenting er lagret. Hun ser ikke noe av dette.");
    status.setAttribute("role", "status"); status.style.margin = "0";
    function touched() { card.setAttribute("data-touched", ""); }
    function name(id) { return id.replace(/_/g, " "); }
    card.appendChild(el("b", null, "Ukas hylle · uke " + w.week + (first ? "" : " (neste uke)")));
    card.appendChild(el("p", "hint", "Noe å lese og spill som passer til uka, øverst i spillene hennes. To eller tre ting er nok."));

    var chips = {};
    function gameChip(id) {
      var g = all.games.filter(function (x) { return x.id === id; })[0], b = button("fchip", "Spill: " + (g ? g.navn : id));
      function paint() { b.setAttribute("aria-pressed", games.indexOf(id) >= 0 ? "true" : "false"); }
      (chips[id] = chips[id] || []).push(paint); paint();
      b.addEventListener("click", function () {
        var at = games.indexOf(id);
        if (at >= 0) games.splice(at, 1); else if (games.length >= all.max.games) { status.textContent = "Høyst " + all.max.games + " spill. Ta bort et først."; return; } else games.push(id);
        chips[id].forEach(function (p) { p(); }); touched();
      });
      return b;
    }

    var chosen = el("div"), preview = el("div");
    function paintChosen() {
      chosen.textContent = "";
      articles.forEach(function (a) {
        var row = el("div", "note-row"), off = button("btn", "Ta av"), read = button("btn", "Les");
        row.appendChild(el("b", null, "Artikkel: " + a.tittel));
        read.addEventListener("click", function () { show(a, read); });
        off.addEventListener("click", function () { articles = articles.filter(function (x) { return x.id !== a.id; }); paintChosen(); touched(); status.textContent = "Tatt av. Husk å lagre."; q.focus(); });
        row.appendChild(read); row.appendChild(off); chosen.appendChild(row);
      });
    }
    /** The whole text, as she would get it, and the button that puts it on the shelf. */
    function show(a, from) {
      preview.textContent = "";
      var box = el("div", "note"), on = articles.some(function (x) { return x.id === a.id; });
      box.appendChild(el("b", null, a.tittel + (a.nynorsk ? " (nynorsk)" : "")));
      var text = el("div", "hylle-text"); text.tabIndex = 0;
      a.tekst.forEach(function (l) { text.appendChild(l.indexOf("# ") === 0 ? el("b", null, l.slice(2)) : el("p", null, l)); });
      text.appendChild(el("p", "hint", "Lille norske leksikon" + (a.av.length ? ", " + a.av.join(", ") : "") + ". Lisens: " + (a.lisens || "ikke oppgitt") + ". Bare til bruk hjemme."));
      var btns = el("div", "note-row"), shut = button("btn", "Lukk");
      if (!on) {
        var put = button("btn yes", "Legg på hylla");
        put.addEventListener("click", function () {
          if (articles.length >= all.max.articles) { status.textContent = "Høyst " + all.max.articles + " artikler. Ta av en først."; return; }
          articles.push(a); preview.textContent = ""; paintChosen(); touched(); status.textContent = "Lagt til. Husk å lagre."; yes.focus(); yes.scrollIntoView({ block: "nearest" });
        });
        btns.appendChild(put);
      }
      shut.addEventListener("click", function () { preview.textContent = ""; if (from && from.isConnected) from.focus(); else q.focus(); });
      btns.appendChild(shut); box.appendChild(btns); box.appendChild(text); preview.appendChild(box);
      btns.firstChild.focus({ preventScroll: true }); preview.scrollIntoView({ block: "nearest" });
    }
    function readChip(id, label) {
      var b = button("fchip", label);
      b.addEventListener("click", function () {
        status.textContent = "Henter artikkelen …";
        askHylle("/les", { id: id }).then(function (o) { status.textContent = "Les den før du legger den på hylla."; show(o.article, b); }).catch(function (e) { status.textContent = sayError("", e.message); });
      });
      return b;
    }

    if (w.found.length) {
      card.appendChild(el("div", "field-label", "Fra ukeplanen"));
      w.found.forEach(function (f) {
        var row = el("div", "ukas-tables");
        row.appendChild(el("span", "hint", (f.fag ? f.fag + ": " : "") + "«" + f.linje + "»"));
        if (f.artikkel) row.appendChild(readChip(f.artikkel, "Les: " + name(f.artikkel)));
        f.spill.forEach(function (g) { row.appendChild(gameChip(g)); });
        card.appendChild(row);
      });
    } else card.appendChild(el("p", "hint", w.planned ? "Ukeplanen har ingen emner vi kjenner igjen. Søk selv, eller la det være." : "Ukeplanen dekker ikke denne uka. Søk selv, eller la det være."));

    var form = el("form", "note-row"), q = el("input"), go = el("button", "btn", "Søk i leksikonet"), hits = el("div", "ukas-tables"), label = el("label", null, "Finn en artikkel");
    q.type = "search"; q.maxLength = 60; label.htmlFor = q.id = "hylle-q-" + w.monday; go.type = "submit";
    form.appendChild(q); form.appendChild(go);
    form.addEventListener("submit", function (e) {
      e.preventDefault(); if (q.value.trim().length < 2) return;
      hits.textContent = "Søker …";
      askHylle("/finn", { q: q.value }).then(function (o) {
        hits.textContent = o.hits.length ? "" : "Ingen treff i Lille norske leksikon.";
        o.hits.forEach(function (h) { hits.appendChild(readChip(h.id, "Les: " + h.tittel + (h.usikker ? " (usikkert treff)" : ""))); });
      }).catch(function (e) { hits.textContent = sayError("", e.message); });
    });
    card.appendChild(label); card.appendChild(form); card.appendChild(hits); card.appendChild(preview); card.appendChild(chosen); paintChosen();

    var more = el("details"), sum = el("summary", null, "Alle spillene"), rest = el("div", "ukas-tables");
    all.games.forEach(function (g) { rest.appendChild(gameChip(g.id)); });
    more.appendChild(sum); more.appendChild(rest); card.appendChild(more);

    if (w.words.length) {
      card.appendChild(el("div", "field-label", "Hva øveordene betyr"));
      card.appendChild(el("p", "hint", "Står som hjelp når hun skriver ordet. Rett på dem eller la dem stå tomme. Forslagene er våre egne gåter, og Bokmålsordboka (ordbøkene.no, CC BY 4.0)."));
      if (all.games.some(function (g) { return g.id === "kryssord"; })) card.appendChild(el("p", "hint", "Ordene kommer også i «Ukas kryssord», når minst tre kan være med. Et ord er med når det har en forklaring uten ordet selv i, eller når vi har en gåte for det, og det er på 2 til 10 bokstaver."));
      var list = el("div"), fetchAll = button("btn", "Hent forslag fra ordboka"), fields = {};
      w.words.forEach(function (word) {
        var row = el("div"), l = el("label", null, word), i = el("input"), alt = el("div", "ukas-tables");
        i.type = "text"; i.maxLength = 160; i.value = meanings[word] || ""; l.htmlFor = i.id = "hylle-w-" + w.monday + "-" + word.replace(/\s/g, "_");
        function chosen() { [].forEach.call(alt.children, function (b) { b.setAttribute("aria-pressed", b.textContent.slice(0, 160) === i.value ? "true" : "false"); }); }
        i.addEventListener("input", function () { meanings[word] = i.value; chosen(); touched(); });
        fields[word] = { input: i, alt: alt, chosen: chosen };
        row.appendChild(l); row.appendChild(i); row.appendChild(alt); list.appendChild(row);
      });
      fetchAll.addEventListener("click", function () {
        if (fetchAll.getAttribute("aria-disabled") === "true") return;
        fetchAll.setAttribute("aria-disabled", "true"); status.textContent = "Slår opp " + w.words.length + " ord. Det tar litt tid …";
        askHylle("/ord", { words: w.words }).then(function (o) {
          w.words.forEach(function (word) {
            var f = fields[word], found = o.meanings[word] || [];
            f.alt.textContent = found.length ? "" : "Fant ikke ordet i ordboka.";
            found.forEach(function (m) {
              var b = button("fchip", m);
              b.addEventListener("click", function () { f.input.value = meanings[word] = m.slice(0, 160); f.chosen(); touched(); });
              f.alt.appendChild(b);
            });
            if (found.length) f.chosen();
          });
          status.textContent = "Trykk på forklaringen som passer.";
        }).catch(function (e) { status.textContent = sayError("", e.message); }).then(function () { fetchAll.removeAttribute("aria-disabled"); });
      });
      card.appendChild(fetchAll); card.appendChild(list);
    }

    var btns = el("div", "note-row"), yes = button("btn yes", has ? "Lagre endringen" : "Lagre og vis henne");
    function save(payload, said) {
      status.textContent = "Lagrer …";
      askHylle("", payload, "PUT").then(function (o) {
        var now = o.weeks.filter(function (x) { return x.monday === w.monday; })[0];
        if (now && card.parentNode) { var fresh = hylleCard(now, o, first); card.parentNode.replaceChild(fresh, card); var on = fresh.querySelector(".btn.yes"); if (on) on.focus({ preventScroll: true }); }
        toast(said, { ms: 3500 });
      }).catch(function (e) { status.textContent = sayError("Ikke lagret. ", e.message); });
    }
    yes.addEventListener("click", function () { save({ monday: w.monday, articles: articles.map(function (a) { return a.id; }), games: games, meanings: meanings }, "Ukas hylle er lagret for uke " + w.week); });
    btns.appendChild(yes);
    if (has) {
      var no = button("btn", "Tøm hylla");
      no.addEventListener("click", function () { save({ monday: w.monday, articles: [], games: [], meanings: {} }, "Ukas hylle er tømt for uke " + w.week); });
      btns.appendChild(no);
    }
    card.appendChild(btns); card.appendChild(status);
    return card;
  }

  /**
   * Block, then ask the server again. One at a time, so taps cannot cross. The toast carries
   * Angre with the block's own key: an artist block reaches every record of theirs for both
   * children, so the way back has to be as quick as the way in.
   */
  function weekAct(path, payload, done) {
    if (weekBusy) return;
    weekBusy = true;
    post(path, payload).then(function (out) {
      var b = out && out.block;
      toast(done, b ? {
        action: "Angre", ms: 7000,
        onAction: function () {
          post("/api/blocks/remove", { kind: b.kind, key: b.key }).then(function () {
            toast("Ikke blokkert lenger.", { ms: 2500 }); loadWeek(); refresh();
          }).catch(function (e) { showError(e.message); });
        }
      } : { ms: 3500 });
      loadWeek();
      refresh();
    }).catch(function (e) { showError(e.message); }).then(function () { weekBusy = false; });
  }

  function weekRow(a, line) {
    var row = el("div", "mini week-row" + (a.blocked ? " is-blocked" : ""));
    row.appendChild(art(a, "art"));
    var meta = el("div", "meta");
    meta.appendChild(el("div", "artist", a.artist));
    meta.appendChild(el("div", "sub", a.title + (line ? " · " + line : "")));
    if (a.blocked) {
      var chips = el("div", "chips");
      chips.appendChild(el("span", "chip blocked", (a.blocks[0] && a.blocks[0].kind === "artist") ? "artisten er blokkert" : "blokkert"));
      meta.appendChild(chips);
    }
    row.appendChild(meta);
    var btns = el("div", "week-btns");
    if (a.blocked) {
      var undo = button("btn", "Opphev");
      undo.addEventListener("click", function () {
        // Every block that hides it, artist first, the same as Søk.
        if (weekBusy) return;
        weekBusy = true;
        a.blocks.reduce(function (p, b) {
          return p.then(function () { return post("/api/blocks/remove", { kind: b.kind, key: b.key }); });
        }, Promise.resolve()).then(function () {
          toast("Ikke blokkert lenger: " + pair(a.artist, a.title), { ms: 3500 });
          loadWeek();
          refresh();
        }).catch(function (e) { showError(e.message); }).then(function () { weekBusy = false; });
      });
      btns.appendChild(undo);
    } else {
      // One action per row; the choice between the record and the whole artist comes second,
      // so the wider block is never one stray tap away.
      var ask = button("btn", "Blokker…");
      ask.setAttribute("aria-label", "Blokker: " + pair(a.artist, a.title));
      ask.addEventListener("click", function () {
        btns.textContent = "";
        var rec = button("btn", "Plata");
        rec.addEventListener("click", function () {
          weekAct("/api/blocks", { kind: "album", artist: a.artist, title: a.title, uri: a.uri },
            "Blokkert for begge barna: " + pair(a.artist, a.title));
        });
        var who = button("btn danger", "Hele artisten");
        who.addEventListener("click", function () {
          weekAct("/api/blocks", { kind: "artist", artist: a.artist, uri: a.uri }, "Blokkert for begge barna: alt av " + a.artist);
        });
        var no = button("btn", "Avbryt");
        no.addEventListener("click", function () { btns.textContent = ""; btns.appendChild(ask); });
        btns.appendChild(rec); btns.appendChild(who); btns.appendChild(no);
        rec.focus();
      });
      btns.appendChild(ask);
    }
    row.appendChild(btns);
    return row;
  }

  var GAME_NAME = { regn: "Regnestjerner", klokke: "Klokka", tall: "Tallmønster", kalender: "Kalender", stav: "Stav ordet", rim: "Rim og stavelser",
    ordklasse: "Ordklasser", tegn: "Skilletegn", ordbok: "Ordbok", ord: "Words", spell: "Spell it", setning: "Sentence builder",
    les: "Lesedetektiven", maal: "Mål og les av", kode: "Kodeknekkeren", eier: "Hvem eier hva?", perlesudoku: "Perlesudoku", kryssord: "Kryssord", perlekoden: "Perlekoden", glasset: "Glasset", turnmatta: "Turnmatta",
    kloden: "Finn landet", landgaata: "Landgåta", naboveien: "Naboveien", horlandet: "Hør landet", finnfylket: "Finn fylket", "ukas-gange": "Ukas øving: gangetabellen", "ukas-ord": "Ukas øving: øveord", "ukas-kryss": "Ukas øving: kryssord" };
  /* Their levels are steps of the game's own, not school grades. */
  var OWN_STEPS = { kode: 1, eier: 1, perlesudoku: 1, kryssord: 1, kloden: 1, landgaata: 1, naboveien: 1, horlandet: 1, finnfylket: 1 };
  var SUBJECT = { matte: "Matte", norsk: "Norsk", engelsk: "Engelsk", naturfag: "Naturfag", samfunnsfag: "Samfunnsfag", "kroppsøving": "Kroppsøving" };

  /**
   * Øv og lek (plan §8): minutes per subject, and per game and trinn the rounds, how many were right
   * at the first try, what she missed most, the stars new this week, and one line of advice when two
   * rounds in a row say the level is too easy or too hard (store/practice.ts, practiceSummary).
   */
  function renderPractice(pr) {
    if (!pr || !pr.games || !pr.games.length) return;
    var box = el("div", "practice");
    var mins = Object.keys(pr.minutes).map(function (k) { return (SUBJECT[k] || k) + " " + pr.minutes[k] + " min"; }).join(" · ");
    box.appendChild(el("h2", null, "Øvd (" + mins + ")"));
    pr.games.forEach(function (g) {
      var week = g.game.indexOf("ukas-") === 0;
      var row = el("div", "mini week-row"), meta = el("div", "meta");
      var name = el("div", "artist", (GAME_NAME[g.game] || g.game) + (week ? "" : OWN_STEPS[g.game] ? " · nivå " + g.level : " · " + g.level + ". trinn"));
      if (g.stars) {
        var st = el("span", "pr-stars", "★★★".slice(0, g.stars) + "☆☆☆".slice(g.stars));
        st.setAttribute("aria-label", g.stars + " av 3 stjerner");
        name.appendChild(st);
      }
      meta.appendChild(name);
      meta.appendChild(el("div", "pr-line", [
        SUBJECT[g.subject] || g.subject,
        !g.rounds ? "ingen hel runde" : g.rounds + (g.rounds === 1 ? " runde" : " runder"),
        g.minutes ? g.minutes + " min" : "under ett minutt"
      ].concat(g.asked ? [g.right + " av " + g.asked + " riktige på første forsøk"] : [])
        .concat(g.newStars > 0 ? [g.newStars === 1 ? "1 ny stjerne" : g.newStars + " nye stjerner"] : []).join(" · ")));
      if (g.missed && g.missed.length) {
        var miss = el("div", "pr-line", "Bommet mest på: ");
        g.missed.forEach(function (m, i) {
          if (i) miss.appendChild(document.createTextNode(" · "));
          miss.appendChild(el("b", null, m.text));
          if (m.times > 1) miss.appendChild(document.createTextNode(" (" + m.times + " ganger)"));
        });
        meta.appendChild(miss);
      }
      if (g.advice) meta.appendChild(el("div", "pr-line say", g.advice.way === "up"
        ? g.advice.rounds + " runder på rad med 9–10 riktige på " + g.level + ". trinn: klar for " + (g.level + 1) + "."
        : g.advice.rounds + " runder på rad med 3 eller færre riktige på " + g.level + ". trinn: for vanskelig nå."));
      row.appendChild(meta);
      box.appendChild(row);
    });
    weekBody.appendChild(box);
  }

  function renderWeek(d) {
    weekBody.textContent = "";
    var pinned = d.pinned || [], played = d.played || [];
    renderPractice(d.practice);
    if (!pinned.length && !played.length) {
      weekBody.appendChild(el("p", "empty", "Ingenting satt opp eller spilt de siste 7 dagene."));
      return;
    }
    var p1 = el("div");
    p1.appendChild(el("h2", null, "Satt på veggen (" + pinned.length + ")"));
    if (!pinned.length) p1.appendChild(el("p", "week-help", "Ingenting nytt på veggen."));
    pinned.forEach(function (a) { p1.appendChild(weekRow(a, shortDate(a.pinnedAt))); });
    weekBody.appendChild(p1);
    var p2 = el("div");
    p2.appendChild(el("h2", null, "Spilt (" + played.length + ")"));
    if (!played.length) p2.appendChild(el("p", "week-help", "Ingenting spilt."));
    played.forEach(function (a) { p2.appendChild(weekRow(a, plays(a.plays) + ", sist " + shortDate(a.lastPlayed))); });
    weekBody.appendChild(p2);
  }

  /* ── the parent's login ──────────────────────────────────────────
   * NOTE_PIN on a keypad, checked by the server (/api/review/login), which answers with an
   * HttpOnly cookie for 90 days (adminSession.ts). A phone that is still logged in skips this:
   * /api/review/session says so. Any /admin call that comes back 401 brings the keypad back.
   */
  var gate = $("gate");
  var app = $("app");
  var dots = $("dots");
  var pad = $("pad");
  var entry = "";
  var MIN = 6, MAX = 12, busy = false, unlocked = false;

  function paintDots(bad) {
    dots.textContent = "";
    dots.classList.toggle("bad", !!bad);
    for (var i = 0; i < Math.max(8, entry.length); i++) {
      var d = el("span", "dot");
      d.dataset.on = i < entry.length ? "1" : "0";
      dots.appendChild(d);
    }
  }

  function unlock() {
    gate.hidden = true;
    app.hidden = false;
    measureBar();
    if (unlocked) { refresh(); followSum(); return; }
    unlocked = true;
    applyView();
    // Read before show(): show() stores the tab it lands on, and "week" lands on the queue
    // until the profile list has said that the tab exists.
    var want = getS(TAB_KEY) || "queue";
    show(want, false);
    refresh();
    loadProfiles(want);
    followSum();
  }
  /** The login ran out (or was never there): back to the keypad, the page kept as it is. */
  function relock() {
    if (!gate.hidden) return;
    app.hidden = true;
    gate.hidden = false;
    entry = "";
    paintDots(false);
    $("gate-label").textContent = "Logg inn igjen";
    nowFollow();
  }

  function submit() {
    if (busy || entry.length < MIN) return;
    busy = true;
    var pin = entry;
    $("gate-label").textContent = "Sjekker …";
    rawFetch("/api/review/login", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pin: pin })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (out) { return { status: r.status, out: out }; });
    }).then(function (x) {
      entry = "";
      if (x.status === 200) { paintDots(false); $("gate-label").textContent = "Foreldre-PIN"; unlock(); return; }
      paintDots(true);
      $("gate-label").textContent = x.status === 429 ? "For mange feil. Prøv igjen om 15 minutter."
        : x.status === 503 ? "Serveren har ingen PIN satt (NOTE_PIN)."
        : "Feil PIN. Prøv igjen.";
    }, function () {
      paintDots(true);
      $("gate-label").textContent = "Får ikke kontakt med Platebunken.";
    }).then(function () { busy = false; });
  }

  function press(digit) {
    if (busy || entry.length >= MAX) return;
    entry += digit;
    paintDots(false);
  }

  function back() { if (!entry.length) return; entry = entry.slice(0, -1); paintDots(false); }
  ["1","2","3","4","5","6","7","8","9","ok","0","del"].forEach(function (d) {
    if (d === "ok") {
      var ok = button("ok", "OK");
      ok.setAttribute("aria-label", "Logg inn");
      ok.addEventListener("click", submit);
      pad.appendChild(ok);
      return;
    }
    if (d === "del") {
      var del = button("del", "⌫");
      del.setAttribute("aria-label", "Slett siste siffer");
      del.addEventListener("click", back);
      pad.appendChild(del);
      return;
    }
    var b = button(null, d);
    b.setAttribute("aria-label", d);
    b.addEventListener("click", function () { press(d); });
    pad.appendChild(b);
  });
  paintDots(false);

  // On a desk the PIN can be typed: digits (top row or number pad), Backspace, Enter.
  document.addEventListener("keydown", function (ev) {
    if (gate.hidden || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (/^[0-9]$/.test(ev.key)) { ev.preventDefault(); press(ev.key); return; }
    if (ev.key === "Backspace" && entry.length) { ev.preventDefault(); back(); return; }
    if (ev.key === "Enter") { ev.preventDefault(); submit(); }
  });

  // Still logged in on this phone? Then straight in.
  rawFetch("/api/review/session", { headers: { accept: "application/json" } })
    .then(function (r) { return r.json(); })
    .then(function (s) { if (s && s.ok) unlock(); }, function () { /* the keypad stays */ });

  // The phone is usually reopened rather than refreshed.
  document.addEventListener("visibilitychange", function () {
    nowFollow();
    if (document.hidden || app.hidden) return;
    refresh();
    followSum();
    if (current === "stats") loadStats();
    if (current === "videos") loadVideos();
    if (herScope()) loadWeek();
    if (crateAlbums !== null) loadCrate();
  });
})();
</script>
</body>
</html>`;
