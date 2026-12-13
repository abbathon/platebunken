# Plan: "Verden rundt" — the globe room on her wall

Settled with the owner on 2026-12-12, after the look prototype (worktree `platebunken-globe`,
branch `prototype/verden-rundt`, `npm run proto:verden`). Nothing here is built.

## 0. The owner's decisions

- **Look:** prototype **A (Romferd)**: a dark room of its own with stars, a big globe with flag
  pins, and on the right a big flag, the Norwegian name, a large "Nr. 1 i <land>" card, then
  numbers 2–10.
- **Choosing a country:** B's **row of flag tickets** along the bottom, instead of A's row of
  dots. At about 40 countries it becomes a strip that scrolls with the chosen flag kept in the
  middle. She recognises flags before she can read the names.
- **Prototype C is dropped.** Its circling covers overlap the globe and the names, and it is the
  heaviest look for kiosk-2's GPU.
- **Records, not songs:** 10 per country, **each album shown once.** In Turkey's list, 6 of the
  10 songs were from one album; showing it once and continuing down the chart fixes that.
- **Enter** opens the record's page with "Ta med hjem", the same page the shop uses.
- **Opening:** on Norge the first time, then the last country she visited (kept on her kiosk).
- **Japanese, Korean and other non-Latin titles:** shown with Latin names where Music Assistant
  has them, because kiosk-2 may have no font for those scripts.
- **Sound:** a quiet two-note chime when the globe stops at a country.
- **A dark room that stays dark,** with no change at dusk.
- **Countries:** more than 20 — "the most known countries" (§2). Each one stays only if its list
  answers and leaves **at least 10 records** after her filter.
- **Door:** a "Verden rundt" tile on her wall next to Platebutikken. It is its own room and does
  not go inside the shop. The shop keeps its "Lister" crates.

## 1. How it works

- **Data:** the weekly chart lists from 0.9.44 (`src/server/chartLists.ts`). Apple's open
  "most played" feed is fetched per country, each song is matched in Qobuz through Music
  Assistant, and each list is kept as an MA library playlist. `CHART_LISTS` grows from 7
  countries to the list in §2.
- **Spreading the weekly work:** each list takes about 20 s to make. At about 40 countries, make
  a few each day instead of all at once. The `due()` rule is already per country, so stagger
  their first dates.
- **A new child route, `GET /api/world?profile=`**, returns per country: `cc`, its record count
  after her gate, and the top 10 **albums** (deduplicated, in chart order, through her gate, the
  same filter as the shop). Countries with fewer than 10 are left out. One call serves the
  whole room. It is cached and refreshed when a list is made again.
- **The page:** a new room module in `src/ui/src/veggen/`, next to `butikk.ts`, built from the
  prototype's `globe.ts` (one 2D canvas, capped at 30 fps; shine and rim are static CSS). The
  map data (world-atlas, ISC), d3-geo and topojson-client (ISC), and flag-icons' SVGs (MIT) are
  bundled in the image, because the kiosk page has no internet.
- **Names:** `Intl.DisplayNames('nb', { type: 'region' })`, with a small table of overrides.
- **Keys:** ← → country (the flag strip follows), Enter goes in, ← → record, Enter opens the
  record page, Esc goes back. The touchpad can click a flag or a country.

## 2. Countries

The order runs west to east, so → always turns the globe the same way. The room shows a country
only while its list leaves **at least 10 records** after her filter, so a weak week hides it by
itself.

### 2.1 Feed check, 2026-12-12

Method: Apple's feed `https://rss.marketingtools.apple.com/api/v2/<cc>/music/most-played/50/songs.json`,
up to four tries each (it is flaky). "Clean" means songs not marked explicit, out of 50. The Qobuz
match comes after this and removes more (36–50 of 50 were found for the first seven countries),
and album deduplication removes more again. So **clean under about 20 is unlikely to leave 10 records**.

| | Countries (clean songs of 50) |
|---|---|
| **The prototype's 20** | Mexico 23, USA 27, Brazil 37, Island 50, Spania 26, UK 48, Frankrike 20, Nigeria 23, Tyskland 49, Danmark 47, Norge 49, Sverige 48, Sør-Afrika 43, Finland 42, Tyrkia 48, India 48, Filippinene 33, Sør-Korea 47, Japan 50, Australia 45 |
| **Add: well-known, strong lists** | Canada 43, Nederland 47, Polen 44, Portugal 42, Irland 46, Sveits 47, Østerrike 46, Belgia 29, Ukraina 39, Kina 50, Egypt 49, Kenya 33, Marokko 33, New Zealand 45, Thailand 44, Vietnam 49, Tsjekkia 26 |
| **Add, but likely to hide some weeks** | Italia 17, Colombia 16, Ungarn 24 |
| **Retry** | Indonesia (no answer in four tries today) |
| **Leave out** | Hellas 3, Chile 6, Argentina 11, Peru 12. The explicit filter leaves too little. |

That is **40 countries**. Every new one still needs its Qobuz match measured once (the
§4 method in the handoff) before it goes into `CHART_LISTS`. The owner struck Russia, the UAE,
Saudi Arabia and Israel on 2026-12-12; they are not in the list.
China, Japan, Korea, Thailand, Vietnam and Egypt use non-Latin titles, so their
match rates are the ones to watch.

## 3. Build order

1. **Data:** extend `CHART_LISTS` with the countries that pass, stagger their dates, and add
   `/api/world` with album deduplication and her gate (tests first). Release: routine (new
   outbound requests only to the Apple and MA hosts we already use).
2. **Measure on kiosk-2 first:** run the prototype on kiosk-2's own screen (read-only) and check
   the frame rate while the globe turns. If it is under about 20 fps, drop the gentle sway at
   rest and keep only the turn.
3. **The room:** the globe module, the flag strip, the list, Enter to the record page, last
   country remembered, the chime, and the door tile on her wall. Release: routine.
4. **/admin:** the chart-lists card shows every country (found, records after her filter,
   shown or hidden in Verden rundt).

## 4. Not in this plan

- No "new this week", arrows or weeks-on-chart. The device does not hand out reasons to come back.
- No country quiz or questions. The device never asks the child a question.
