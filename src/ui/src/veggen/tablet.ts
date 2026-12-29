/**
 * Her wall on a tablet: the covers on it, and the learning games. Nothing else of the wall is here
 * (docs/plans/2026-12-25-tablet.md): no shop, search, chat, alarm, songs to sing or retro games.
 *
 * The music comes from her own speaker, not from the tablet: a remote control. So a tap on a cover
 * opens the record and plays nothing. She may hold the tablet in another room, and the button that
 * plays says where the sound will be.
 *
 * It shares her data and the games with the wall (api.ts, spill/) and nothing of main.ts. Like the
 * wall it shows her no errors: what is not known is left out, and asked for again.
 *
 * Away from home there is no server and no speaker. The page opens from the tablet itself (tabletTrip.ts) with what it
 * remembers (tabletKept.ts): the games, her stars and her records, which can be looked at. Rounds are sent when she is back.
 */
import * as api from "./api.ts";
import type { NowPlaying, WallAlbum, WallTrack } from "./api.ts";
import { kindLabel, lightFor, nowAfterPoll, oneAtATime, recordLine, stepFromSpeaker, temaFor, wallTitle } from "./logic.ts";
import { closeSpill, openSpill, spillAt, spillBack, spillClick, spillKey, spillOpen, spillStarsChanged, spillSubmit } from "./spill/ui.ts";
import type { Standing } from "../../../store/stars.ts";
import { AWAKE, MOON, NIGHT_EVERY_MS, askNight, soonLine, wakeLine, type Night } from "../night.ts";
import { kindOf, strayTap, type Tap } from "./touch.ts";
import { AWAY_AFTER, backWord, closesAt, qobuzLink, stale, tripLine, type At } from "./tabletLogic.ts";
import { forget, heardNow, keep, lastHeard, readKept } from "./tabletKept.ts";
import { store, type Stored } from "./tabletTrip.ts";
import { type Bedtime, type Exception, nightOf } from "../../../store/bedtime.ts";
// The games with a drawing of their own bring their own look.
import "./spill/maal.css";
import "./spill/kode.css";
import "./spill/eier.css";
import "./spill/perlesudoku.css";
import "./spill/kryssord.css";
import "./spill/perlekoden.css";
import "./spill/glasset.css";
import "./spill/turnmatta.css";
import "./spill/hylle.css";
import "./tablet.css";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const icon = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const I = {
  play: icon("M8 5.6v12.8a1 1 0 0 0 1.5.86l10.2-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6Z"),
  pause: icon("M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"),
  next: icon("M6 5.6v12.8a1 1 0 0 0 1.53.85L16 13.9V18a1 1 0 0 0 2 0V6a1 1 0 0 0-2 0v4.1L7.53 4.75A1 1 0 0 0 6 5.6Z"),
  back: icon("M10.8 5.2 12.2 6.6 7.8 11H20v2H7.8l4.4 4.4-1.4 1.4L4 12z"),
  close: icon("m6.4 5 5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4z"),
  disc: icon("M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm0 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm0 2a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z"),
  star: icon("m12 3 2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2l-5.6 3.1 1.2-6.3L3 9.6l6.3-.8z"),
  minus: icon("M5 11h14v2H5z"),
  plus: icon("M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"),
  eq: icon("M4 9h3v9H4zM10.5 5h3v13h-3zM17 11h3v7h-3z"),
};

document.getElementById("app")!.innerHTML = `<div class="tb" id="tb" data-at="wall">
  <header class="tb-top">
    <button class="tb-back" type="button" data-back hidden>${I.back}<span></span></button>
    <h1 class="tb-title">Veggen min</h1>
    <nav class="tb-tabs" aria-label="Velg">
      <button type="button" data-tab="wall" aria-pressed="true">${I.disc}<span>Platene</span></button>
      <button type="button" data-tab="games" aria-pressed="false">${I.star}<span>Øv og lek</span></button>
    </nav>
  </header>
  <main class="tb-main">
    <section class="tb-wall" aria-label="Platene"><p class="tb-away" hidden>Høyttaleren er hjemme. Platene kan spilles når du er der igjen.</p><div class="tb-grid"></div><p class="tb-trip" hidden></p></section>
    <section class="tb-games" aria-label="Øv og lek" hidden></section>
    <div class="tb-turn"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3.5" width="8.5" height="13" rx="1.4"/><rect x="8" y="12.5" width="13" height="8.5" rx="1.4" fill="var(--wall)"/><path d="M14.5 4.5a6 6 0 0 1 4.6 5M20.8 7.6l-1.7 2-2-1.6"/></svg>
      Snu nettbrettet på siden<small>Dette spillet er bredt.</small></div>
  </main>
  <footer class="tb-now" hidden></footer>
  <div class="tb-over" hidden></div>
</div>`;
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const tb = $("#tb"), grid = $(".tb-grid"), wallHost = $(".tb-wall"), games = $(".tb-games"), bar = $(".tb-now"), over = $(".tb-over");

let wall: WallAlbum[] | null = null, np: NowPlaying = api.IDLE, npAt = 0;
let hope: { np: NowPlaying; until: number } | null = null;
let step = 2, volumeAt = 0;
let night: Night = AWAKE, noticed = false;
let practice: api.Practice = api.NO_PRACTICE;
let open: WallAlbum | null = null;

const at = (): At => (spillOpen() ? spillAt()! : "wall");
const shown = (): NowPlaying => (away ? api.IDLE : hope && Date.now() < hope.until ? hope.np : np);

// ── at home or away ──────────────────────────────────────────────────
let away = false, silent = 0, hours: Bedtime | null = null, tonight: Exception | null = null, stored: Stored | null = null;
/** After every question to the server: whether it answered. */
function heard(yes: boolean): void {
  silent = yes ? 0 : silent + 1;
  if (yes) heardNow();
  setAway(yes ? false : away || !navigator.onLine || silent >= AWAY_AFTER);
}
function setAway(to: boolean): void {
  if (to === away) return;
  away = to;
  hope = null;
  $(".tb-away").hidden = !away;
  paintNow();
  paintTrip();
  if (!away) { void refreshWall(); void refreshPractice(); void heedNight(); void pack(); }
}
/** Stores the page and the pictures for a trip, and looks whether all of it is there. */
async function pack(): Promise<void> {
  stored = await store((wall ?? []).flatMap((a) => a.cover?.lg ?? []));
  paintTrip();
}
function paintTrip(): void {
  const line = $(".tb-trip"), text = tripLine({ away, heard: lastHeard(), waiting: api.roundsWaiting(), stored }, new Date());
  line.hidden = !text;
  if (line.textContent !== text) line.textContent = text;
  paintSetup();
}

// ── covers ───────────────────────────────────────────────────────────
const hueOf = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 360;
const sleeve = (title: string) => `<span class="vg-sleeve" style="--h:${hueOf(title)}"><span>${esc(title)}</span></span>`;
const art = (a: { title: string; cover: api.Cover | null }, lazy = false) => !a.cover ? sleeve(a.title)
  : `<img class="vg-img" src="${esc(a.cover.lg)}" alt="" draggable="false" decoding="async"${lazy ? ` loading="lazy"` : ""} data-sleeve="${esc(sleeve(a.title))}">`;
// A cover that does not come is a sleeve with its name on.
document.addEventListener("error", (e) => {
  const img = e.target;
  if (img instanceof HTMLImageElement && img.dataset.sleeve) img.outerHTML = img.dataset.sleeve;
}, true);

let drawn = "";
function paintWall(): void {
  const key = JSON.stringify(wall?.map((a) => [a.uri, a.title, a.artist, a.cover?.lg, kindLabel(a)]) ?? null);
  if (key !== drawn) {
    drawn = key;
    grid.innerHTML = wall === null ? `<p class="tb-none">Platene kommer straks.</p>`
      : !wall.length ? `<p class="tb-none">Veggen er tom. Finn plater i Platebutikken på maskinen din.</p>`
      : wall.map((a) => {
        const kind = kindLabel(a);
        return `<button class="tb-cover" type="button" data-open="${esc(a.uri)}"><span class="tb-cover__art">${art(a, true)}${kind ? `<i class="tb-kind">${esc(kind)}</i>` : ""}<span class="tb-cover__on">${I.eq}</span></span>
          <b>${esc(a.title)}</b><small>${esc(a.artist)}</small></button>`;
      }).join("");
  }
  const s = shown();
  grid.querySelectorAll<HTMLElement>("[data-open]").forEach((b) => b.toggleAttribute("data-playing", s.state !== "idle" && b.dataset.open === s.uri));
}

// ── a record ─────────────────────────────────────────────────────────
function openRecord(uri: string): void {
  const a = wall?.find((x) => x.uri === uri);
  if (!a) return;
  open = a;
  paintRecord();
  over.hidden = false;
  guard();
  // A record that was hung up a moment ago has no songs yet.
  if (!a.tracks?.length) void api.albumTracks(uri).then((t) => { if (t?.tracks && open?.uri === uri) { open = { ...open, tracks: t.tracks, kind: open.kind ?? t.kind }; paintRecord(); } });
}
function closeRecord(): void { open = null; over.hidden = true; over.innerHTML = ""; }

function paintRecord(): void {
  if (!open) return;
  const a = open, s = shown(), on = s.state !== "idle" && s.uri === a.uri, was = over.querySelector(".tb-songs")?.scrollTop ?? 0;
  over.innerHTML = `<div class="tb-rec" role="dialog" aria-modal="true" aria-label="${esc(a.title)}">
    <button class="tb-x" type="button" data-close aria-label="Lukk">${I.close}</button>
    <div class="tb-rec__art">${art(a)}</div>
    <div class="tb-rec__head"><p class="tb-rec__line">${esc(recordLine(a))}</p><h2>${esc(a.title)}</h2><p class="tb-rec__by">${esc(a.artist)}</p>
      ${away ? `<p class="tb-rec__away">Kan spilles når du er hjemme igjen.</p>` : `<button class="tb-play" type="button" data-play>${on && s.state === "playing" ? `${I.pause}<span>Pause</span>` : `${I.play}<span>${on ? "Spill videre" : "Spill på høyttaleren"}</span>`}</button>`}</div>
    <ol class="tb-songs">${(a.tracks ?? []).map((t) => `<li><button type="button" data-song="${t.n}"${away ? " disabled" : ""}${on && s.track === t.n ? " data-playing" : ""}><i>${on && s.track === t.n ? I.eq : t.n}</i><span>${esc(t.title)}</span></button></li>`).join("")}</ol></div>`;
  over.querySelector(".tb-songs")!.scrollTop = was;
}

// ── the speaker ──────────────────────────────────────────────────────
function play(a: WallAlbum, from?: WallTrack): void {
  hope = { np: { ...api.IDLE, state: "playing", uri: a.uri, title: from?.title ?? a.title, sub: a.artist, cover: a.cover, track: from?.n ?? null }, until: Date.now() + 5000 };
  volumeAt = Infinity;
  paintNow();
  void api.play(a.uri, step, from).then((ok) => {
    volumeAt = Date.now();
    if (ok) void api.played(a.uri); else { hope = null; paintNow(); say("Høyttaleren svarte ikke. Prøv igjen."); }
    setTimeout(() => void poll(), 700);
  });
}
function toggle(): void {
  const s = shown();
  if (s.state === "idle") return;
  hope = { np: { ...s, state: s.state === "playing" ? "paused" : "playing" }, until: Date.now() + 3000 };
  paintNow();
  void api.playPause().then(() => setTimeout(() => void poll(), 500));
}
function volume(by: number): void {
  const to = Math.max(0, Math.min(api.VOLUME_STEPS, step + by));
  if (to === step) return;
  step = to;
  volumeAt = Infinity;
  paintNow();
  void api.volume(to).then(() => { volumeAt = Date.now(); });
}

function paintNow(): void {
  const s = shown();
  bar.hidden = s.state === "idle";
  if (!bar.hidden) {
    const playing = s.state === "playing";
    const html = `<span class="tb-now__art">${art({ title: s.title, cover: s.cover })}</span>
      <span class="tb-now__txt"><b>${esc(s.title)}</b><small>${esc(s.sub)}</small></span>
      <button class="tb-key tb-key--main" type="button" data-toggle aria-label="${playing ? "Pause" : "Spill"}">${playing ? I.pause : I.play}</button>
      <button class="tb-key" type="button" data-next aria-label="Neste sang">${I.next}</button>
      <span class="tb-vol"><button class="tb-key" type="button" data-vol="-1" aria-label="Lavere">${I.minus}</button>
        <span class="tb-vol__bars" role="img" aria-label="Lyden er på ${step} av ${api.VOLUME_STEPS}">${Array.from({ length: api.VOLUME_STEPS }, (_, k) => `<i${k < step ? " class=on" : ""}></i>`).join("")}</span>
        <button class="tb-key" type="button" data-vol="1" aria-label="Høyere">${I.plus}</button></span>`;
    // Not drawn again for nothing: a button drawn anew under her finger loses the tap.
    if (bar.dataset.is !== html) { bar.dataset.is = html; bar.innerHTML = html; }
  }
  paintWall();
  if (open) paintRecord();
}

let was = "";
async function poll(): Promise<void> {
  const got = await api.nowPlaying(), now = Date.now();
  heard(got !== null);
  np = nowAfterPoll(np, got, npAt, now);
  if (got) npAt = now;
  if (hope && got && got.uri === hope.np.uri && got.state === hope.np.state) hope = null;
  step = stepFromSpeaker(step, np, api.VOLUME_STEPS, now - volumeAt > 4000);
  const s = shown(), key = JSON.stringify([s.state, s.uri, s.title, s.sub, s.track, step, s.cover?.lg]);
  if (key !== was) { was = key; paintNow(); }
}

// ── Øv og lek ────────────────────────────────────────────────────────
function openGames(): void {
  if (spillOpen()) return;
  if (night.asleep) { say(sleepLine()); return; }
  games.hidden = false;
  wallHost.hidden = true;
  openSpill({
    root: games,
    practice: () => practice,
    report: (round: api.SpillRound, now: Standing) => {
      const k = `${round.game}:${round.level}`, { [k]: _, ...nine } = practice.nine;
      if (now.stars) practice = { ...practice, stars: { ...practice.stars, [k]: now.stars }, nine: now.nine && now.stars === 2 ? { ...nine, [k]: now.nine } : nine };
      keep({ practice });
      void api.spillRound(round).then((got) => { takePractice(got); paintTrip(); });
    },
    left: (r) => void api.spillLeft(r),
    close: closeGames,
    nearest: () => null,
  });
  paintTop();
  void refreshPractice();
}
function closeGames(): void {
  closeSpill();
  games.innerHTML = "";
  games.hidden = true;
  wallHost.hidden = false;
  paintTop();
}
/** Hers as the server has them; no answer, or a part left out, keeps what was there. */
function takePractice(got: Partial<api.Practice> | null): void {
  if (!got?.stars) return;
  const { nine = {}, fits = {}, again = {}, ukas = practice.ukas, on = practice.on } = got, stars = { ...got.stars };
  if (api.roundsWait()) for (const [k, n] of Object.entries(practice.stars)) stars[k] = Math.max(n, stars[k] ?? 0);
  const now: api.Practice = { stars, nine, fits, again, ukas, on: [...on] };
  if (JSON.stringify(now) === JSON.stringify(practice)) return;
  practice = now;
  keep({ practice });
  spillStarsChanged();
}
async function refreshPractice(): Promise<void> { await api.sendRounds(); takePractice(await api.spill()); }

/** The top row: the two tabs, or the way back inside a game. */
function paintTop(): void {
  const where = at(), word = backWord(where), back = $<HTMLButtonElement>("[data-back]");
  tb.dataset.at = where;
  back.hidden = !word;
  back.querySelector("span")!.textContent = word ?? "";
  tb.querySelectorAll("[data-tab]").forEach((t) => t.setAttribute("aria-pressed", String(((t as HTMLElement).dataset.tab === "games") === (where !== "wall"))));
  const door = $("[data-tab=games]");
  door.classList.toggle("is-asleep", night.asleep);
  const mark = night.asleep ? MOON : I.star;
  if (door.dataset.is !== mark) { door.dataset.is = mark; door.querySelector("svg")!.outerHTML = mark; }
  if (word) guard();
}
// The games draw their own screens; the top row follows.
new MutationObserver(paintTop).observe(games, { childList: true, subtree: true });

// ── bedtime ──────────────────────────────────────────────────────────
const sleepLine = () => `Alt unntatt musikken sover nå. ${wakeLine(night.until)}.`;
function putToBed(): void { if (night.asleep && closesAt(at(), night.slept)) { closeGames(); say(sleepLine()); } }
async function heedNight(): Promise<void> {
  const said = await askNight() as (Night & { hours?: Bedtime | null; tonight?: Exception | null }) | null;
  if (said?.hours !== undefined) keep({ hours: (hours = said.hours), tonight: (tonight = said.tonight ?? null) });
  // Away, the tablet goes by its own clock and the hours it was last told.
  const got = said ?? nightOf(hours, new Date(), tonight);
  night = got;
  if (got.soon === null) noticed = false;
  else if (!noticed && spillOpen()) { noticed = true; say(soonLine(got.soon)); }
  paintTop();
  putToBed();
}

let sayUntil = 0;
function say(text: string): void {
  document.querySelector(".tb-say")?.remove();
  const p = document.createElement("p");
  p.className = "tb-say";
  p.setAttribute("role", "status");
  p.textContent = text;
  tb.append(p);
  const mine = (sayUntil = Date.now() + 5000);
  setTimeout(() => { if (sayUntil === mine) p.remove(); }, 5000);
}

// ── the finger, and the tablet's own back ────────────────────────────
/**
 * Android's back is a way out of the page. While something is open there is one step in the history
 * for it to take, so it closes that instead, as Esc does on her laptop.
 */
function guard(): void { if (!history.state?.tb) history.pushState({ tb: 1 }, ""); }
function goBack(): boolean {
  if (open) { closeRecord(); return true; }
  if (!spillOpen()) return false;
  spillBack();
  return true;
}
addEventListener("popstate", () => { if (goBack() && (open || at() !== "wall")) guard(); });

let last: Tap | null = null;
tb.addEventListener("click", (e) => {
  const t = e.target as HTMLElement, hit = t.closest<HTMLElement>("button");
  // The second tap of a double tap on a cover must not land on a song (touch.ts).
  if (e.detail > 0) {
    const now = { at: performance.now(), x: e.clientX, y: e.clientY };
    if (strayTap(last, now, kindOf(hit))) { e.stopPropagation(); e.preventDefault(); return; }
    last = { ...now, kind: kindOf(hit) };
  }
  if (!hit) { if (t === over) closeRecord(); return; }
  const d = hit.dataset;
  if (d.tab === "wall") { if (spillOpen()) closeGames(); }
  else if (d.tab === "games") openGames();
  else if (d.back !== undefined) goBack();
  else if (d.open) openRecord(d.open);
  else if (d.close !== undefined) closeRecord();
  else if (d.play !== undefined && open) { const s = shown(); if (s.state !== "idle" && s.uri === open.uri) toggle(); else play(open); }
  else if (d.song && open) { const from = open.tracks?.find((x) => x.n === Number(d.song)); if (from) play(open, from); }
  else if (d.toggle !== undefined) toggle();
  else if (d.next !== undefined) void api.next().then(() => setTimeout(() => void poll(), 500));
  else if (d.vol) volume(Number(d.vol));
}, true);
games.addEventListener("click", (e) => { spillClick(e); });
games.addEventListener("submit", (e) => spillSubmit(e));
// A keyboard on the tablet, or the one on its screen.
document.addEventListener("keydown", (e) => {
  if (e.key === "Tab") document.documentElement.dataset.keys = "";
  if (e.key === "Escape") { e.preventDefault(); goBack(); return; }
  if (spillOpen() && !open) spillKey(e);
});

// ── start ────────────────────────────────────────────────────────────
const applyLight = () => { document.documentElement.dataset.lys = lightFor(location.search, new Date()); };
applyLight();
setInterval(applyLight, 60_000);

async function refreshWall(): Promise<void> {
  const w = await api.wall();
  if (w) {
    const covers = (xs: WallAlbum[] | null) => JSON.stringify(xs?.map((a) => a.cover?.lg));
    const other = covers(wall) !== covers(w);
    keep({ wall: (wall = w) });
    if (other && stored) void pack();
  }
  paintWall();
}
const seen = (run: () => Promise<unknown>, ms: number) => { const once = oneAtATime(run); setInterval(() => { if (!document.hidden) void once(); }, ms); };
let tick = 0;
// Away there is seldom an answer: asked for less often, to spare the battery.
seen(async () => { if (!away || ++tick % 6 === 0) await poll(); }, 2500);
addEventListener("offline", () => heard(false));
addEventListener("online", () => void poll());
seen(async () => { if (wall === null) await refreshWall(); }, 4000);
seen(refreshWall, 60_000);
seen(refreshPractice, 5 * 60_000);
seen(heedNight, NIGHT_EVERY_MS);
seen(pack, 60 * 60_000);
setInterval(putToBed, 1000);

/**
 * `?skjerm` writes in the corner what a parent needs when setting up a tablet: the page's size, the browser's version,
 * what is stored for a trip, and a way to try whether Qobuz's own app opens a record from here.
 */
const setup = new URLSearchParams(location.search).has("skjerm") ? document.createElement("div") : null;
function paintSetup(): void {
  if (!setup) return;
  const s = stored, link = wall?.map((a) => qobuzLink(a.uri)).find(Boolean);
  const lines = [`${innerWidth} × ${innerHeight} · ${devicePixelRatio} · ${/(Chrome|Firefox)\/[\d]+/.exec(navigator.userAgent)?.[0] ?? "?"}`,
    s ? `${s.files - s.lacks} av ${s.files} filer · ${s.covers - s.coversLack} av ${s.covers} bilder · ${s.safe ? "beskyttet" : "ikke beskyttet"} · ${s.version}` : "ikke lagret for tur ennå"];
  setup.innerHTML = lines.map((l) => `<p>${esc(l)}</p>`).join("") + (link ? `<a href="${esc(link)}">Prøv: åpne en plate i Qobuz</a>` : "");
}
if (setup) {
  setup.className = "tb-size";
  addEventListener("resize", paintSetup);
  tb.append(setup);
  paintSetup();
}

let hiddenAt = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (hiddenAt && navigator.onLine && stale(Date.now() - hiddenAt, at())) { location.reload(); return; }
  applyLight();
  void heedNight(); void poll(); void refreshWall();
});

const named = (title: string) => { document.querySelector(".tb-title")!.textContent = document.title = title; };
const themed = (parent: string | null) => { document.documentElement.dataset.tema = temaFor(null, location.search, parent); };

void (async () => {
  // First what the tablet remembers: the page is whole at once, at home as well.
  const kept = readKept();
  if (kept.title) named(kept.title);
  themed(kept.tema ?? null);
  if (kept.practice) practice = kept.practice;
  hours = kept.hours ?? null; tonight = kept.tonight ?? null;
  night = nightOf(hours, new Date(), tonight);
  wall = kept.wall ?? null;
  paintTop();
  paintWall();

  const p = await api.profile();
  heard(p !== null);
  // The cookie is gone while the page was open: the server says so, and shows her nobody else's records.
  // Something after the address: the worker then leaves the answer to the server.
  if (p && !(p.gate === "open-with-review" && p.text && p.search)) { forget(); location.replace("/nettbrett?ny"); return; }
  if (p) {
    if (kept.id && kept.id !== p.id) { forget(); wall = null; practice = api.NO_PRACTICE; }
    const title = wallTitle(p.label);
    named(title);
    keep({ id: p.id, title });
    void api.parentTema().then((tema) => { if (!away) { themed(tema); keep({ tema }); } });
  }
  // Away there is no speaker, and the games are what she came for.
  const straightToGames = () => { if (away && !night.asleep && !open) openGames(); };
  straightToGames();
  const cfg = await api.speakerConfig();
  if (cfg && cfg.ceiling > 0) step = Math.max(1, Math.round((cfg.start / cfg.ceiling) * api.VOLUME_STEPS));
  void heedNight(); void refreshPractice();
  await Promise.all([refreshWall(), poll()]);
  if (!p) straightToGames();
  await pack();
})();
