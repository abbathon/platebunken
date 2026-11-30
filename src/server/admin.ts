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
 *   - **Uke** is the weekly digest of an open-gate profile, with block buttons (plan §5.8). It
 *     is hidden until `/api/profiles` names such a profile, so a one-child household sees the
 *     page as before. Søk shows blocked records too, marked "blokkert", with the undo.
 */
/**
 * The same four digits that guard the settings screen on the device.
 *
 * **A child gate, not security**, and this file must not be read as claiming otherwise: the
 * code is compared in the page and is readable by anyone who opens the source. It stops a
 * four-year-old who reaches this URL from the kiosk browser, which is the actual risk — the
 * kiosk is locked to this origin, so /admin is one address bar away from the crate, and the
 * two buttons on it decide what music a child is allowed.
 *
 * Anyone else on the LAN is not the threat model and never was. The real boundaries are the
 * kiosk lockdown (§8), the network, and the fact that no credential reaches a page.
 *
 * The code comes from `config.gatePin` so both parent surfaces share one value.
 */
export function adminHtml(gatePin: string): string {
  // JSON.stringify, not quotes: the pin comes from the environment and must not be able to
  // end the string literal it is pasted into.
  return ADMIN_HTML.replace("__GATE_PIN__", JSON.stringify(String(gatePin)));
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
    --ink: #f2ece4; --dim: #a1968a; --faint: #6f655b;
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
  button:focus-visible, input:focus-visible, summary:focus-visible {
    outline: 2px solid var(--acc); outline-offset: 2px;
  }
  h1 { font-size: 17px; margin: 0; letter-spacing: .01em; font-weight: 650; }
  h2 { font-size: 12px; text-transform: uppercase; letter-spacing: .08em;
       color: var(--dim); margin: 26px 0 10px; font-weight: 620; }
  .dim { color: var(--dim); }
  .num { font-variant-numeric: tabular-nums; }

  /* ── the bar ─────────────────────────────────────────────────── */
  .bar {
    position: sticky; top: 0; z-index: 20; background: var(--bg);
    margin: 0 -16px; padding: env(safe-area-inset-top) 16px 0;
    border-bottom: 1px solid var(--line);
  }
  .bar-in { height: var(--barh); display: flex; align-items: center; gap: 14px; }
  .brand { display: none; }
  .tabs { display: flex; flex: 1; gap: 4px; min-width: 0; }
  .tab {
    flex: 1; min-height: 40px; border: 0; border-radius: 10px; background: transparent;
    color: var(--dim); font-weight: 600; font-size: 14.5px; padding: 0 4px; white-space: nowrap;
  }
  .tab[aria-selected="true"] { background: var(--raise); color: var(--ink); }
  .tab .n { font-weight: 500; color: var(--dim); font-variant-numeric: tabular-nums; margin-left: 3px; }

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
    border-radius: 999px; min-height: 34px; padding: 0 10px; font-size: 13px; font-weight: 560;
    white-space: nowrap;
  }
  .fchip .n { font-variant-numeric: tabular-nums; opacity: .75; margin-left: 4px; }
  .fchip[aria-pressed="true"] { background: var(--ink); color: var(--bg); border-color: var(--ink); }

  /* ── Kø: the rows ────────────────────────────────────────────── */
  .list { margin-top: 2px; }
  .row {
    display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center;
    column-gap: 6px; border-bottom: 1px solid var(--line);
    scroll-margin-top: calc(var(--top) + 110px);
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

  /* ── Uke ─────────────────────────────────────────────────────── */
  .week-help { color: var(--dim); font-size: 13.5px; line-height: 1.5; margin: 12px 0 0; }
  .plan-up { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; margin: 14px 0 0; }
  .plan-up .btn { cursor: pointer; }
  .plan-status { color: var(--dim); font-size: 13.5px; line-height: 1.5; }
  .note { display: grid; gap: 8px; margin: 18px 0 0; padding: 14px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); }
  .note label { font-weight: 600; font-size: 14px; }
  .note textarea, .note input, .note select { font: inherit; color: inherit; background: var(--raise); border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; width: 100%; box-sizing: border-box; }
  .note textarea { resize: vertical; min-height: 64px; }
  .note-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; min-width: 0; }
  .note-row input, .note-row select { flex: 1 1 160px; width: auto; }
  .note-row select { flex: 1 1 100%; min-width: 0; }
  .note-row input[type=number] { flex: 0 1 150px; }
  .note .check { display: flex; align-items: center; gap: 8px; font-weight: 400; color: var(--dim); font-size: 13.5px; }
  .note .check input { width: auto; padding: 0; margin: 0; }
  .note-count { color: var(--dim); font-size: 12.5px; font-variant-numeric: tabular-nums; }
  .week-row { flex-wrap: wrap; }
  .week-row .meta { flex: 1 1 140px; }
  .week-btns { display: flex; gap: 6px; flex: none; }
  .week-btns .btn { min-height: 38px; padding: 0 10px; font-size: 13px; }
  .week-row.is-blocked .art { opacity: .45; }

  /* ── Statistikk ──────────────────────────────────────────────── */
  .seg { display: flex; gap: 4px; background: var(--card); border: 1px solid var(--line);
         border-radius: 12px; padding: 3px; margin-top: 14px; }
  .seg button { flex: 1; border: 0; background: transparent; color: var(--dim); min-height: 38px;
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
  @media (min-width: 900px) {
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
  <p id="gate-label">Kode</p>
  <div class="dots" id="dots"></div>
  <div class="pad" id="pad"></div>
</section>
<div id="app" hidden>
<header class="bar">
  <div class="bar-in">
    <h1 class="brand">Platebunken</h1>
    <nav class="tabs" role="tablist" aria-label="Visning">
      <button class="tab" role="tab" id="tab-queue" data-tab="queue">Kø<span class="n" id="tab-count"></span></button>
      <button class="tab" role="tab" id="tab-search" data-tab="search">Søk</button>
      <button class="tab" role="tab" id="tab-crate" data-tab="crate">Bunken<span class="n" id="tab-crate-count"></span></button>
      <button class="tab" role="tab" id="tab-stats" data-tab="stats">Statistikk</button>
      <button class="tab" role="tab" id="tab-week" data-tab="week" hidden>Uke</button>
    </nav>
  </div>
</header>

<section id="view-queue" role="tabpanel" aria-labelledby="tab-queue">
  <details class="shelf" id="shelf" hidden>
    <summary><b id="shelf-title"></b><span class="dim" id="shelf-next"></span><span class="q" aria-hidden="true">?</span></summary>
    <p id="shelf-help"></p>
  </details>
  <div class="shelf-row" id="shelf-row" hidden>
    <div class="queueline" id="queueline"></div>
    <div class="shelf-btns">
      <button class="btn" id="release-all"></button>
      <button class="btn yes" id="release-one">Slipp én nå</button>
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
  <p class="lede">Platene på skjermen hans. «Ta ut» fjerner en plate fra bunken — den forsvinner fra skjermen hans innen et halvt minutt, eller neste gang han trykker. Plassen holdes av, så «Sett tilbake» legger den på nøyaktig samme sted igjen.</p>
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
</section>

<section id="view-stats" role="tabpanel" aria-labelledby="tab-stats" hidden>
  <div class="seg" id="win" role="group" aria-label="Periode">
    <button data-days="7">7 dager</button>
    <button data-days="30">30 dager</button>
    <button data-days="0">Alltid</button>
  </div>
  <div id="stats-body"><p class="empty">Laster…</p></div>
</section>

<section id="view-week" role="tabpanel" aria-labelledby="tab-week" hidden>
  <div class="seg" id="week-who" role="group" aria-label="Profil" hidden></div>
  <div class="plan-up">
    <label class="btn" for="plan-file">Last opp ukeplan fra skolen (PDF)</label>
    <input id="plan-file" type="file" accept="application/pdf,.pdf" hidden>
    <span class="plan-status" id="plan-status" role="status"></span>
  </div>
  <form class="note" id="note-form" autocomplete="off">
    <label for="note-text">Melding på veggen i dag</label>
    <textarea id="note-text" maxlength="200" rows="2" placeholder="Husk gymtøy! Middag kl. 17."></textarea>
    <div class="note-row">
      <input id="note-from" maxlength="30" placeholder="Fra (valgfritt): pappa" aria-label="Fra">
      <input id="note-pin" type="password" inputmode="numeric" autocomplete="off" maxlength="12" placeholder="PIN for meldinger" aria-label="PIN for meldinger" hidden>
      <span class="note-count" id="note-count">0/200</span>
      <button class="btn yes" type="submit">Send</button>
      <button class="btn" type="button" id="note-clear">Fjern</button>
    </div>
    <p class="plan-status" id="note-status" role="status"></p>
  </form>
  <div class="note" id="voice-box" hidden>
    <label for="voice-pick">Stemmen som leser opp</label>
    <div class="note-row">
      <select id="voice-pick"></select>
      <input id="voice-speaker" type="number" min="0" max="999" step="1" inputmode="numeric" placeholder="Taler (valgfritt)" aria-label="Taler, et nummer">
      <button class="btn" type="button" id="voice-try">Prøv</button>
      <button class="btn yes" type="button" id="voice-save">Bruk</button>
    </div>
    <label class="check"><input type="checkbox" id="voice-all"> Vis alle språk</label>
    <p class="plan-status" id="voice-status" role="status"></p>
  </div>
  <form class="note" id="shelf-box" autocomplete="off" hidden>
    <label for="shelf-q">Hyllene hennes</label>
    <div class="seg" id="shelf-kind" role="group" aria-label="Hylle">
      <button type="button" data-kind="radio" aria-pressed="true">Radio</button>
      <button type="button" data-kind="podcast" aria-pressed="false">Podkast</button>
    </div>
    <div id="shelf-list"></div>
    <div class="note-row">
      <input id="shelf-q" type="search" maxlength="100" placeholder="Søk, f.eks. NRK" aria-label="Søk i Music Assistant">
      <button class="btn" type="submit">Søk</button>
    </div>
    <div id="shelf-results"></div>
    <p class="plan-status" id="shelf-status" role="status"></p>
  </form>
  <p class="week-help">Det som er satt på veggen og spilt de siste 7 dagene. En blokkering gjelder for begge barna, og kan oppheves.</p>
  <div id="week-body"><p class="empty">Laster…</p></div>
</section>
</div>
<div class="toast" id="toast" role="status" aria-live="polite" hidden></div>

<script>
(function () {
  "use strict";
  function $(id) { return document.getElementById(id); }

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
    toastEl.appendChild(el("span", "toast-msg", msg));
    var act = button("toast-act", opts.action ? opts.action : "OK");
    act.addEventListener("click", function () {
      hideToast();
      if (opts.onAction) opts.onAction();
    });
    toastEl.appendChild(act);
    toastEl.hidden = false;
    toastTimer = setTimeout(hideToast, opts.ms || (opts.bad ? 9000 : 4000));
  }
  function showError(message) { toast(message, { bad: true }); }

  /* ── tabs ─────────────────────────────────────────────────────── */
  var TABS = ["queue", "search", "crate", "stats", "week"];
  var TAB_KEY = "platebunken.admin.tab";
  var current = null;
  var scrollAt = {};

  function show(tab, byHand) {
    if (TABS.indexOf(tab) < 0) tab = "queue";
    // Uke exists only while an open-gate profile does; a remembered "week" falls back.
    if (tab === "week" && $("tab-week").hidden) tab = "queue";
    if (current) scrollAt[current] = window.scrollY;
    current = tab;
    TABS.forEach(function (t) {
      $("view-" + t).hidden = t !== tab;
      $("tab-" + t).setAttribute("aria-selected", t === tab ? "true" : "false");
    });
    setS(TAB_KEY, tab);
    // Each tab keeps its own place: going to Søk and back must not lose row 90 of the queue.
    window.scrollTo(0, scrollAt[tab] || 0);
    if (tab === "stats") loadStats();
    if (tab === "week") loadWeek();
    // Lazily: most visits are for the queue, and this list is every record he owns.
    if (tab === "crate" && crateAlbums === null) loadCrate();
    if (tab === "search") {
      renderLocal();
      if (byHand) searchQ.focus();
    }
  }
  TABS.forEach(function (t) {
    $("tab-" + t).addEventListener("click", function () { show(t, true); });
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
  }

  function liveCount() {
    var n = 0;
    pending.forEach(function (c) { if (!gone[c.uri]) n++; });
    return n;
  }
  function paintCount() {
    var n = liveCount();
    tabCount.textContent = loadedOnce ? " " + n : "";
    document.title = "Platebunken — kø" + (n ? " (" + n + ")" : "");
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
        toast("Godkjent: " + pair(c.artist, c.title), { ms: 2500 });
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

  /* ── the shelves ────────────────────────────────────────────────── */
  var shelf = $("shelf"), shelfRow = $("shelf-row"), queueline = $("queueline");
  var releaseOne = $("release-one"), releaseAll = $("release-all");
  var held = $("held"), heldline = $("heldline");

  /**
   * What is approved and waiting for a position.
   *
   * Approving does not put a record in front of the child: the trickle releases one each
   * morning, so the shelf changes while he is asleep and there is nearly always a reason to
   * walk over and look. This is the way to overrule that deliberately, which is the parent's
   * to do — so the copy says plainly what will happen rather than just offering a button.
   * One line and a strip of sleeves now; the explanation is under the line, not on top of it.
   */
  function renderShelf(waiting) {
    var n = waiting.length;
    shelf.hidden = shelfRow.hidden = !n;
    if (!n) return;
    $("shelf-title").textContent = n === 1 ? "1 venter på å slippes" : n + " venter på å slippes";
    $("shelf-next").textContent = "· neste: " + pair(waiting[0].artist, waiting[0].title);
    $("shelf-help").textContent =
      "Godkjente plater kommer én om dagen, om morgenen, mens han sover. " +
      "Neste er " + pair(waiting[0].artist, waiting[0].title) + ". Knappene slipper dem nå i stedet.";
    queueline.textContent = "";
    waiting.forEach(function (w, i) {
      var thumb = art(w, i === 0 ? "first" : "");
      thumb.title = pair(w.artist, w.title);
      queueline.appendChild(thumb);
    });
    releaseAll.textContent = "Alle " + n;
    releaseAll.hidden = n <= 1;
    // Re-enable after a release: they are disabled on click so a double tap cannot release
    // twice, and without this they stay dead until the page is reloaded.
    releaseOne.disabled = false;
    releaseAll.disabled = false;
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
  releaseAll.addEventListener("click", function () { doRelease(99, releaseAll); });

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
      renderShelf(data.waiting || []);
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
    getJSON("/api/review/crate").then(function (out) {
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

  function renderCrate() {
    if (!crateAlbums) return;
    var live = [], gone = [];
    crateAlbums.forEach(function (a) { (a.withdrawnAt ? gone : live).push(a); });
    crateCountEl.textContent = " " + live.length;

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
        p.appendChild(document.createTextNode("Ingen plater er sluppet ennå. Godkjente plater kommer hit én om morgenen."));
      } else if (crateSort === "never" && !crateWords.length) {
        p.appendChild(el("b", null, "Alt er spilt"));
        p.appendChild(document.createTextNode("Han har spilt hver eneste plate i bunken minst én gang."));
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
    post("/api/review/crate", { uri: a.uri, inCrate: inCrate }).then(function () {
      delete crateBusy[a.uri];
      a.withdrawnAt = inCrate ? null : new Date().toISOString();
      crateDirty = false;
      renderCrate();
      if (inCrate) {
        toast("Satt tilbake: " + pair(a.artist, a.title) + ", på samme plass som før.", { ms: 3500 });
      } else {
        toast("Tatt ut: " + pair(a.artist, a.title) + ". Borte fra skjermen hans innen et halvt minutt.", {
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
    getJSON("/api/stats?days=" + days).then(function (s) {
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

  /* The kiosk laptop as it reports itself (server/machine.ts), above the numbers: battery,
   * patch status, freeze recoveries. Not listening data, but this is the tab a parent opens on
   * a phone, and a worn battery or a machine that stopped patching is something to see before
   * it matters rather than after. Red marks what needs them. */
  function machineNote() {
    var box = el("div", "since");
    box.style.margin = "0 0 1.2rem";
    function row(text, bad) {
      var p = el("p", null, text);
      p.style.margin = "0.15rem 0";
      if (bad) p.style.color = "var(--hot)";
      box.appendChild(p);
    }
    function when(iso) {
      return new Date(iso).toLocaleString("nb-NO", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    }
    getJSON("/api/device/report").then(function (r) {
      var m = r && r.machine;
      if (!m) { row("Laptopen har ikke meldt fra ennå.", false); return; }
      var stale = m.ageMin > 60;
      if (stale) row("Laptopen har ikke meldt fra på " + Math.round(m.ageMin / 60) + " t.", true);
      var b = m.battery;
      if (b) {
        var how = b.status === "Charging" ? "lader" : b.status === "Discharging" ? "går på batteri" : "hviler på laderen";
        var parts = ["Batteri " + b.level + " %", how];
        if (b.health !== null) parts.push("helse " + b.health + " %");
        if (b.limitEnd !== null) parts.push("lader til " + b.limitEnd + " %");
        row(parts.join(" · "), (b.health !== null && b.health < 50) || (b.status === "Discharging" && b.level < 30));
      }
      var s = m.system;
      if (s) {
        var u = [s.lastUpgrade ? "Oppdatert " + when(s.lastUpgrade) : "Oppdateringer: aldri registrert"];
        if (s.pending === 0) u.push("ingen venter");
        else if (s.pending !== null) u.push(s.pending + " venter" + (s.pendingSecurity ? " (" + s.pendingSecurity + " sikkerhet)" : ""));
        if (s.rebootNeeded) u.push("trenger omstart for ny kjerne");
        var old = !s.lastUpgrade || Date.parse(s.lastUpgrade) < Date.now() - 7 * 864e5;
        row(u.join(" · "), s.rebootNeeded || ((s.pendingSecurity || 0) > 0 && old));
        if (s.recoveries7d !== null) {
          row(s.recoveries7d === 0 ? "Ingen frys siste 7 dager"
            : "Frøs " + s.recoveries7d + " gang" + (s.recoveries7d === 1 ? "" : "er") + " siste 7 dager, startet seg selv på nytt"
              + (s.lastRecovery ? " · sist " + when(s.lastRecovery) : ""), s.recoveries7d > 0);
        }
      }
    }).catch(function () { box.textContent = ""; });
    return box;
  }

  function renderStats(s) {
    statsBody.textContent = "";
    statsBody.appendChild(machineNote());
    if (!s.plays || !s.plays.all) {
      var e = el("p", "empty");
      e.appendChild(el("b", null, "Ingen avspillinger ennå"));
      e.appendChild(document.createTextNode(
        "Tallene dukker opp her når han har begynt å velge plater selv. Bare det han trykker på teller — ikke det som spiller videre av seg selv."));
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
    tiles.appendChild(tile(s.crate.likes, "spor han har likt"));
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

  /* ── Uke ──────────────────────────────────────────────────────────
   * The weekly digest for an open-gate profile (plan §5.8): what was pinned and what was
   * played, from /api/review/digest, with a block button for the record and for the artist.
   * The tab is shown only when such a profile exists, so a household with one child sees the
   * page exactly as before. A block or an unblock reloads the digest rather than editing it
   * in place: an artist block changes every row of that artist, and the server is the one
   * that knows which.
   */
  var weekTab = $("tab-week"), weekWho = $("week-who"), weekBody = $("week-body");
  var openProfiles = [], weekProfile = null, weekSeq = 0, weekBusy = false;

  function loadProfiles(want) {
    getJSON("/api/profiles").then(function (out) {
      openProfiles = (out.profiles || []).filter(function (p) { return p.gate === "open-with-review"; });
      weekTab.hidden = !openProfiles.length;
      if (!openProfiles.length) { if (current === "week") show("queue", false); return; }
      if (!weekProfile || !openProfiles.some(function (p) { return p.id === weekProfile; })) weekProfile = openProfiles[0].id;
      paintWho();
      // A remembered "week" tab was sent to the queue before this list arrived; go back,
      // unless the parent has already gone somewhere else.
      if (want === "week" && current === "queue") show("week", false);
    }).catch(function () { /* the tab stays hidden; the rest of the page is unaffected */ });
  }

  function paintWho() {
    weekWho.textContent = "";
    // A picker only when there is a choice to make.
    weekWho.hidden = openProfiles.length < 2;
    openProfiles.forEach(function (p) {
      var b = button(null, p.label || p.id);
      b.setAttribute("aria-pressed", p.id === weekProfile ? "true" : "false");
      b.addEventListener("click", function () { weekProfile = p.id; paintWho(); loadWeek(); });
      weekWho.appendChild(b);
    });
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
    status.textContent = "Leser " + f.name + " …";
    fetch("/api/review/ukeplan?profile=" + encodeURIComponent(weekProfile), {
      method: "POST", headers: { "content-type": "application/pdf" }, body: f,
    }).then(function (r) { return r.json().catch(function () { return { ok: false, error: "HTTP " + r.status }; }); })
      .then(function (out) {
        if (!out.ok) { status.textContent = "Kunne ikke lese planen: " + out.error; return; }
        var ev = (out.events || []).map(function (e) { return e.title + " " + e.date.slice(8) + "." + e.date.slice(5, 7) + (e.time ? " kl. " + e.time : ""); });
        status.textContent = "Uke " + out.weeks.join(" og ") + ": " + out.days + " skoledager, " + out.homework + " lekser" +
          (ev.length ? ", og " + ev.join(", ") : "") + ". Den er på veggen.";
      }).catch(function (e) { status.textContent = "Kunne ikke sende planen: " + e.message; });
  });

  /**
   * The note on her wall today (plan §7b): one at a time, gone at midnight, read aloud on her
   * player. The sender is remembered on this phone only. The status says whether she has heard
   * it and whether the voice could read it, so a note that was never spoken is seen here.
   */
  var noteText = $("note-text"), noteFrom = $("note-from"), noteStatus = $("note-status");
  try { noteFrom.value = localStorage.getItem("pb.note.from") || ""; } catch (e) { /* storage blocked */ }
  function hm(iso) { var d = new Date(iso); return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); }
  function countNote() { $("note-count").textContent = noteText.value.length + "/200"; }
  noteText.addEventListener("input", countNote);
  function paintNote(out) {
    var n = out && out.note;
    if (!n) { noteStatus.textContent = "Ingen melding i dag."; return; }
    noteStatus.textContent = "På veggen: «" + n.text + "»" + (n.from ? " Fra " + n.from + "." : "") +
      (n.heardAt ? " Hørt kl. " + hm(n.heardAt) + "." : " Ikke hørt ennå.") +
      (n.spoken ? (n.spoken.ok ? " Lest opp kl. " + hm(n.spoken.at) + "." : " Ikke lest opp (kl. " + hm(n.spoken.at) + ").") : "") +
      (out.speech ? "" : " Opplesing er av.");
  }
  function loadNote() {
    if (!weekProfile) return;
    getJSON("/api/review/note?profile=" + encodeURIComponent(weekProfile)).then(paintNote).catch(function () { noteStatus.textContent = ""; });
  }
  /*
   * NOTE_PIN (server pinGuard.ts): a real secret, unlike the gate PIN above. Asked for once and
   * kept on this phone; asked for again only when the server says it is wrong.
   */
  var notePinEl = $("note-pin");
  function storedPin() { try { return localStorage.getItem("pb.note.pin") || ""; } catch (e) { return ""; } }
  notePinEl.hidden = !!storedPin();
  function sendNote(text) {
    var from = noteFrom.value.trim();
    var pin = storedPin() || notePinEl.value.trim();
    try { localStorage.setItem("pb.note.from", from); } catch (e) { /* storage blocked */ }
    if (!pin) { notePinEl.hidden = false; notePinEl.focus(); noteStatus.textContent = "Skriv PIN for meldinger."; return; }
    noteStatus.textContent = "Sender …";
    fetch("/api/review/note?profile=" + encodeURIComponent(weekProfile), {
      method: "POST", headers: { "content-type": "application/json", "x-platebunken-pin": pin },
      body: JSON.stringify({ text: text, from: from || null }),
    }).then(function (r) {
      return r.json().catch(function () { return { ok: false, error: "HTTP " + r.status }; }).then(function (out) {
        if (r.status === 401) {
          try { localStorage.removeItem("pb.note.pin"); } catch (e) { /* storage blocked */ }
          notePinEl.value = ""; notePinEl.hidden = false; notePinEl.focus();
          noteStatus.textContent = "Feil PIN. Prøv igjen.";
          return;
        }
        if (!out.ok) { noteStatus.textContent = "Ikke sendt: " + out.error; return; }
        try { localStorage.setItem("pb.note.pin", pin); } catch (e) { /* asked again next time */ }
        notePinEl.value = ""; notePinEl.hidden = true;
        noteText.value = ""; countNote(); loadNote();
      });
    }).catch(function (e) { noteStatus.textContent = "Ikke sendt: " + e.message; });
  }
  $("note-form").addEventListener("submit", function (e) {
    e.preventDefault();
    if (weekProfile && noteText.value.trim()) sendNote(noteText.value);
  });
  $("note-clear").addEventListener("click", function () { if (weekProfile) sendNote(""); });

  /*
   * Her voice (server speech.ts): Piper's voices as Home Assistant lists them. HA lists no
   * speakers inside a voice, so a multi-speaker voice (nvcc) takes a number, found by ear with
   * Prøv. Prøv is spoken in her room, so it takes the note PIN; Bruk makes no sound.
   */
  var voiceBox = $("voice-box"), voicePick = $("voice-pick"), voiceSpeaker = $("voice-speaker"), voiceStatus = $("voice-status");
  /*
   * Piper's server offers some 160 voices in 45 languages. Norwegian comes first, then the
   * neighbours and English (her games); the rest only behind "Vis alle språk", or when the
   * chosen voice is one of them. One group per language, named in Norwegian.
   */
  var VOICE_LANGS = ["no_NO", "nb_NO", "nn_NO", "sv_SE", "da_DK", "en_GB", "en_US"];
  var voiceAll = $("voice-all"), voiceLast = null;
  var langNames = null;
  try { langNames = new Intl.DisplayNames(["nb"], { type: "language" }); } catch (e) { /* codes then */ }
  /** "Svensk", or "Engelsk (USA)" when the list has the language from more than one country. */
  function langName(code, many) {
    if (code === "no_NO") return "Norsk";
    var n = null;
    try { n = langNames && langNames.of(many ? code.replace("_", "-") : code.split("_")[0]); } catch (e) { n = null; }
    n = n || code;
    return n.charAt(0).toUpperCase() + n.slice(1);
  }
  function langRank(code) { var i = VOICE_LANGS.indexOf(code); return i < 0 ? VOICE_LANGS.length : i; }
  function voiceLabel(v) { return v.name; }
  function paintVoice(out) {
    voiceLast = out;
    voiceBox.hidden = !out.configured;
    if (!out.configured) return;
    // Repainting for the toggle keeps what is picked on the page, saved or not.
    var keep = voicePick.options.length ? voicePick.value : null;
    voicePick.textContent = "";
    var std = out.standard;
    var first = el("option", "", "Standard: " + std.voice + (std.speaker === null ? "" : ", taler " + std.speaker));
    first.value = "";
    voicePick.appendChild(first);
    var list = out.voices || [];
    var chosen = out.chosen;
    if (chosen && !list.some(function (v) { return v.id === chosen.voice; })) list = list.concat([{ id: chosen.voice, name: chosen.voice, languages: [chosen.voice.split("-")[0]] }]);
    var want = keep !== null ? keep : (chosen ? chosen.voice : "");
    var groups = {};
    list.forEach(function (v) { var lang = v.languages[0] || "?"; (groups[lang] = groups[lang] || []).push(v); });
    var langs = Object.keys(groups);
    var hidden = langs.filter(function (l) { return langRank(l) === VOICE_LANGS.length; });
    // A voice already picked in a hidden language shows them all, so it is never lost.
    if (want && list.some(function (v) { return v.id === want && hidden.indexOf(v.languages[0]) >= 0; })) voiceAll.checked = true;
    voiceAll.parentNode.style.display = hidden.length ? "" : "none";
    var perBase = {};
    langs.forEach(function (l) { var base = l.split("_")[0]; perBase[base] = (perBase[base] || 0) + 1; });
    function name(l) { return langName(l, perBase[l.split("_")[0]] > 1); }
    langs.filter(function (l) { return voiceAll.checked || langRank(l) < VOICE_LANGS.length; })
      .sort(function (a, b) { return langRank(a) - langRank(b) || name(a).localeCompare(name(b), "nb"); })
      .forEach(function (l) {
        var g = el("optgroup");
        g.label = name(l);
        groups[l].forEach(function (v) { var o = el("option", "", voiceLabel(v)); o.value = v.id; g.appendChild(o); });
        voicePick.appendChild(g);
      });
    voicePick.value = want;
    if (voicePick.value !== want) voicePick.value = "";
    if (keep === null) voiceSpeaker.value = chosen && chosen.speaker !== null ? String(chosen.speaker) : "";
    voiceSpeaker.disabled = !voicePick.value;
    voiceStatus.textContent = out.voices ? (out.voices.length > 1 ? "" : "Bare én stemme er installert i Piper.")
      : "Fikk ikke stemmelisten fra Home Assistant.";
  }
  voiceAll.addEventListener("change", function () { if (voiceLast) paintVoice(voiceLast); });

  /*
   * Her listening shelves (server shelfAdmin.ts): what is on the radio and podcast shelves,
   * Music Assistant's search for that kind, and add / remove. Books wait for an MA provider.
   */
  var shelfBox = $("shelf-box"), shelfList = $("shelf-list"), shelfResults = $("shelf-results"), shelfStatus = $("shelf-status");
  var shelfKind = "radio", shelfNow = null, shelfBusy = false;
  var SHELF_WORD = { radio: "radiokanal", podcast: "podkast" };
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
      if (!out.ok) { shelfStatus.textContent = "Ikke endret: " + out.error; return; }
      shelfStatus.textContent = (action === "add" ? "Lagt på hylla: " : "Tatt av hylla: ") + (title || uri);
      return loadShelves();
    }).catch(function (e) { shelfStatus.textContent = e.message; }).then(function () { shelfBusy = false; });
  }
  function paintShelf() {
    shelfList.textContent = "";
    var list = (shelfNow && shelfNow[shelfKind]) || [];
    if (!list.length) shelfList.appendChild(el("p", "week-help", "Ingen " + SHELF_WORD[shelfKind] + " på hylla ennå. Søk og legg til under."));
    list.forEach(function (e) { shelfList.appendChild(listenRow(e, "Fjern", function () { changeShelf("remove", e.uri, e.title); })); });
    Array.prototype.forEach.call($("shelf-kind").children, function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-kind") === shelfKind ? "true" : "false"); });
    $("shelf-q").placeholder = shelfKind === "radio" ? "Søk, f.eks. NRK" : "Søk, f.eks. Supernytt";
  }
  function loadShelves() {
    if (!weekProfile) return Promise.resolve();
    return getJSON(shelfPath("/api/review/shelves")).then(function (out) {
      shelfBox.hidden = false;
      shelfNow = out;
      if (!out.ma) shelfStatus.textContent = "Får ikke kontakt med Music Assistant nå.";
      paintShelf();
    }).catch(function () { shelfBox.hidden = true; });
  }
  Array.prototype.forEach.call($("shelf-kind").children, function (b) {
    b.addEventListener("click", function () { shelfKind = b.getAttribute("data-kind"); shelfResults.textContent = ""; shelfStatus.textContent = ""; paintShelf(); });
  });
  shelfBox.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var q = $("shelf-q").value.trim();
    if (!q || !weekProfile) return;
    shelfStatus.textContent = "Søker …";
    shelfResults.textContent = "";
    var kind = shelfKind;
    getJSON(shelfPath("/api/review/shelves/search?kind=" + kind + "&q=" + encodeURIComponent(q))).then(function (out) {
      if (kind !== shelfKind) return;
      var on = ((shelfNow && shelfNow[kind]) || []).map(function (e) { return e.uri; });
      var res = (out.results || []).filter(function (e) { return on.indexOf(e.uri) < 0; });
      shelfStatus.textContent = res.length ? "" : "Fant ingen " + SHELF_WORD[kind] + " for «" + q + "».";
      res.forEach(function (e) {
        shelfResults.appendChild(listenRow(e, "Legg til", function (b) { b.disabled = true; changeShelf("add", e.uri, e.title); b.closest(".mini").remove(); }));
      });
    }).catch(function (e) { shelfStatus.textContent = "Søket feilet: " + e.message; });
  });
  function loadVoice() {
    if (!weekProfile) return;
    getJSON("/api/review/voice?profile=" + encodeURIComponent(weekProfile)).then(function (out) { voicePick.textContent = ""; voiceAll.checked = false; paintVoice(out); }).catch(function () { voiceBox.hidden = true; });
  }
  function voiceChoice() {
    var sp = voiceSpeaker.value.trim();
    return { voice: voicePick.value, speaker: voicePick.value && sp !== "" ? Number(sp) : null };
  }
  voicePick.addEventListener("change", function () { voiceSpeaker.disabled = !voicePick.value; if (!voicePick.value) voiceSpeaker.value = ""; });
  function postVoice(path, headers, done) {
    fetch(path + "?profile=" + encodeURIComponent(weekProfile), {
      method: "POST", headers: Object.assign({ "content-type": "application/json" }, headers), body: JSON.stringify(voiceChoice()),
    }).then(function (r) {
      return r.json().catch(function () { return { ok: false, error: "HTTP " + r.status }; }).then(function (out) { done(r.status, out); });
    }).catch(function (e) { voiceStatus.textContent = "Feil: " + e.message; });
  }
  $("voice-save").addEventListener("click", function () {
    if (!weekProfile) return;
    voiceStatus.textContent = "Lagrer …";
    postVoice("/api/review/voice", {}, function (status, out) {
      voiceStatus.textContent = out.ok ? (out.chosen ? "Meldinger leses nå med " + out.chosen.voice + (out.chosen.speaker === null ? "." : ", taler " + out.chosen.speaker + ".") : "Meldinger leses med standardstemmen.")
        : "Ikke lagret: " + out.error;
    });
  });
  $("voice-try").addEventListener("click", function () {
    if (!weekProfile) return;
    var pin = storedPin() || notePinEl.value.trim();
    if (!pin) { notePinEl.hidden = false; notePinEl.focus(); voiceStatus.textContent = "Skriv PIN for meldinger i feltet over."; return; }
    voiceStatus.textContent = "Spiller av på høyttaleren hennes …";
    postVoice("/api/review/voice/try", { "x-platebunken-pin": pin }, function (status, out) {
      if (status === 401) {
        try { localStorage.removeItem("pb.note.pin"); } catch (e) { /* storage blocked */ }
        notePinEl.value = ""; notePinEl.hidden = false; notePinEl.focus();
        voiceStatus.textContent = "Feil PIN. Skriv den i feltet over.";
        return;
      }
      if (out.ok) {
        try { localStorage.setItem("pb.note.pin", pin); } catch (e) { /* asked again next time */ }
        notePinEl.value = ""; notePinEl.hidden = true;
      }
      voiceStatus.textContent = out.ok ? "Spilt av. Trykk Bruk for å beholde den." : "Ikke spilt: " + out.error;
    });
  });

  function loadWeek() {
    if (!weekProfile) return;
    loadNote();
    loadVoice();
    shelfResults.textContent = ""; shelfStatus.textContent = "";
    loadShelves();
    var seq = ++weekSeq;
    getJSON("/api/review/digest?days=7&profile=" + encodeURIComponent(weekProfile)).then(function (d) {
      if (seq === weekSeq) renderWeek(d);
    }).catch(function (e) {
      if (seq !== weekSeq) return;
      weekBody.textContent = "";
      weekBody.appendChild(el("p", "empty", "Kunne ikke hente uka: " + e.message));
    });
  }

  /** Block or unblock, then ask the server again. One at a time, so taps cannot cross. */
  function weekAct(path, payload, done) {
    if (weekBusy) return;
    weekBusy = true;
    post(path, payload).then(function () {
      toast(done, { ms: 3500 });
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
      var rec = button("btn", "Blokker plata");
      rec.addEventListener("click", function () {
        weekAct("/api/blocks", { kind: "album", artist: a.artist, title: a.title, uri: a.uri },
          "Blokkert: " + pair(a.artist, a.title));
      });
      var who = button("btn", "Blokker artisten");
      who.addEventListener("click", function () {
        weekAct("/api/blocks", { kind: "artist", artist: a.artist, uri: a.uri }, "Blokkert: " + a.artist);
      });
      btns.appendChild(rec);
      btns.appendChild(who);
    }
    row.appendChild(btns);
    return row;
  }

  var GAME_NAME = { regn: "Regnestjerner", klokke: "Klokka", tall: "Tallmønster", kalender: "Kalender", stav: "Stav ordet", rim: "Rim og stavelser",
    ordklasse: "Ordklasser", tegn: "Skilletegn", ordbok: "Ordbok", ord: "Words", spell: "Spell it", setning: "Sentence builder" };
  var SUBJECT = { matte: "Matte", norsk: "Norsk", engelsk: "Engelsk", naturfag: "Naturfag", samfunnsfag: "Samfunnsfag" };

  /** Øv og lek (plan §8): minutes per subject, and per game how often, how well, at which grades. */
  function renderPractice(pr) {
    if (!pr || !pr.games || !pr.games.length) return;
    var box = el("div", "practice");
    var mins = Object.keys(pr.minutes).map(function (k) { return (SUBJECT[k] || k) + " " + pr.minutes[k] + " min"; }).join(" · ");
    box.appendChild(el("h2", null, "Øvd (" + mins + ")"));
    pr.games.forEach(function (g) {
      var pct = g.asked ? Math.round((g.right / g.asked) * 100) : 0;
      var row = el("div", "mini week-row");
      var meta = el("div", "meta");
      meta.appendChild(el("div", "artist", GAME_NAME[g.game] || g.game));
      meta.appendChild(el("div", "sub", (SUBJECT[g.subject] || g.subject) + " · " + g.rounds + (g.rounds === 1 ? " runde" : " runder") +
        " · " + pct + " % riktig · " + g.levels.map(function (l) { return l + "."; }).join(", ") + " trinn"));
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

  /* ── the child gate ──────────────────────────────────────────────
   * Four digits, the same ones as the settings screen on the device. It stops a four-year-old
   * who reaches this URL from the kiosk browser; it is not security and is not offered as any.
   *
   * Remembered for the tab only (sessionStorage), so a reload or the phone being reopened does
   * not ask again, and a fresh visit does. Wrapped in try/catch because a browser with storage
   * blocked must still be able to review the queue.
   */
  var PIN = __GATE_PIN__;
  var KEY = "platebunken.admin.unlocked";
  var gate = $("gate");
  var app = $("app");
  var dots = $("dots");
  var pad = $("pad");
  var entry = "";

  function remember(v) {
    try { if (v) sessionStorage.setItem(KEY, "1"); else sessionStorage.removeItem(KEY); } catch (e) { /* storage blocked */ }
  }
  function remembered() {
    try { return sessionStorage.getItem(KEY) === "1"; } catch (e) { return false; }
  }

  function paintDots(bad) {
    dots.textContent = "";
    dots.classList.toggle("bad", !!bad);
    for (var i = 0; i < 4; i++) {
      var d = el("span", "dot");
      d.dataset.on = i < entry.length ? "1" : "0";
      dots.appendChild(d);
    }
  }

  function unlock() {
    gate.hidden = true;
    app.hidden = false;
    remember(true);
    applyView();
    // Read before show(): show() stores the tab it lands on, and "week" lands on the queue
    // until the profile list has said that the tab exists.
    var want = getS(TAB_KEY) || "queue";
    show(want, false);
    refresh();
    loadProfiles(want);
  }

  function press(digit) {
    if (entry.length >= 4) return;
    entry += digit;
    paintDots(false);
    if (entry.length < 4) return;
    var ok = entry === PIN;
    setTimeout(function () {
      if (ok) { unlock(); return; }
      entry = "";
      paintDots(true);
    }, 140);
  }

  ["1","2","3","4","5","6","7","8","9","","0",""].forEach(function (d) {
    if (!d) { pad.appendChild(el("span")); return; }
    var b = button(null, d);
    b.setAttribute("aria-label", d);
    b.addEventListener("click", function () { press(d); });
    pad.appendChild(b);
  });
  paintDots(false);

  // On a desk the code can be typed: the digit keys (top row or number pad), Backspace to undo.
  document.addEventListener("keydown", function (ev) {
    if (gate.hidden || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (/^[0-9]$/.test(ev.key)) { ev.preventDefault(); press(ev.key); return; }
    if (ev.key === "Backspace" && entry.length) { ev.preventDefault(); entry = entry.slice(0, -1); paintDots(false); }
  });

  if (remembered()) unlock();

  // The phone is usually reopened rather than refreshed.
  document.addEventListener("visibilitychange", function () {
    if (document.hidden || app.hidden) return;
    refresh();
    if (current === "stats") loadStats();
    if (current === "week") loadWeek();
    if (crateAlbums !== null) loadCrate();
  });
})();
</script>
</body>
</html>`;
