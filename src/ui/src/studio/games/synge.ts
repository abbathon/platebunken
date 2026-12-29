/**
 * Synge on his kiosk: the same karaoke room as on her wall (veggen/synge.ts, veggen/toner.ts), opened
 * from the games shelf (owner, 2026-12-30: both kiosks should have it). This file is only its host:
 * what plays, its words, and his speaker. The room is loaded when he opens it, so the page he
 * starts with is no larger.
 *
 * The room opens its microphone itself; the studio only lets go of it (GameDef `overRecord`). Its
 * keys are the same on both kiosks. The JP-1's pads are the voices, ▶ pauses the record, and ‹ is Esc.
 */
import type { GameDef } from "./games.ts";
import type { StudioEvent } from "../midi.ts";
import type * as Api from "../../veggen/api.ts";
import type { NowPlaying } from "../../veggen/api.ts";
import { homeButton } from "./layer.ts";

export const SYNGE_ICON = `<rect x="7" y="9" width="50" height="9" rx="4.5" fill="var(--k1)"/><rect x="7" y="24" width="34" height="9" rx="4.5" fill="var(--k2)"/><circle cx="44" cy="46" r="11" fill="var(--k3)"/><path d="M36 53 20 61" stroke="var(--k3)" stroke-width="8" stroke-linecap="round"/>`;

type Room = typeof import("../../veggen/synge.ts");
/** Who has the room now; it is set up once for the page. */
let here: { now: NowPlaying; api: typeof Api; d: Parameters<GameDef["start"]>[0]; closed(): void } | null = null;
let words: { key: string; loading: boolean; data: Api.Lyrics | null } | null = null;
let room: Promise<{ r: Room; api: typeof Api }> | null = null;

function load(): Promise<{ r: Room; api: typeof Api }> {
  room ??= Promise.all([
    import("../../veggen/synge.ts"), import("../../veggen/api.ts"),
    import("../../veggen/synge.css"), import("../../veggen/toner.css"), import("./synge.css"),
  ]).then(([r, api]) => {
    const el = document.createElement("div");
    document.body.append(el);
    const songKey = (np: NowPlaying) => `${np.uri}#${np.track}#${np.title}`;
    /** Drawn at once, before the speaker has answered. */
    const guess = (state: NowPlaying["state"]) => { if (here) { here.now = { ...here.now, state }; r.syngeNow(); } };
    r.initSynge({
      now: () => here?.now ?? api.IDLE,
      songKey,
      words(np) {
        const key = songKey(np);
        if (words?.key !== key) {
          words = { key, loading: true, data: null };
          void api.lyrics().then((data) => { if (words?.key === key) { words = { key, loading: false, data }; r.syngeNow(); } });
        }
        return words;
      },
      togglePause() {
        const sp = here?.d.speaker;
        if (here!.now.state === "playing") { sp?.pause(); guess("paused"); } else { sp?.resume(); guess("playing"); }
      },
      playAgain(np) {
        if (!np.uri) return;
        if (words && !words.data) words = null;
        here?.d.speaker?.play(np.uri, np.track ?? 1);
        if (here) { here.now = { ...np, state: "playing", elapsed: 0 }; r.syngeNow(); }
      },
      volume: (by) => here?.d.speaker?.volume(by),
      level: () => ({ level: (here?.now.volume ?? 20) / 100, ceiling: (here?.now.ceiling ?? 40) / 100 }),
      setInert() { /* the studio lies under it, and hears no key while a game is on */ },
      backToWall: () => here?.closed(),
      changed() { /* the shelf knows of the microphone itself */ },
    }, el);
    return { r, api };
  });
  // Not loaded (the server was away): asked for again the next time he presses it.
  room.catch(() => { room = null; });
  return room;
}

export const startSynge: GameDef["start"] = async (d, _from, cancelled) => {
  const { r, api } = await load();
  const now = await api.nowPlaying() ?? api.IDLE;
  await r.refreshSynge();
  if (cancelled()) return null;
  if (!r.syngeReady()) throw new Error("Synge is off, or its microphone is gone");

  let done = false;
  const way = document.createElement("div");
  way.className = "takeover synge-way";
  way.setAttribute("data-open", "");
  way.append(homeButton(() => r.syngeKey(new KeyboardEvent("keydown", { key: "Escape" }))));
  const poll = setInterval(() => void api.nowPlaying().then((np) => { if (np && !done && here) { here.now = np; r.syngeNow(); } }), 1000);
  const leave = (): void => {
    if (done) return;
    done = true;
    clearInterval(poll);
    r.closeSynge(true);
    here = null;
    way.remove();
    d.ended();
  };
  here = { now, api, d, closed: leave };
  document.body.append(way);
  r.openSynge();

  const press = (sel: string, i = 0) => document.querySelectorAll<HTMLElement>(sel)[i]?.click();
  return {
    input(e: StudioEvent): boolean {
      if (done) return false;
      if (e.kind === "pad") press(".sy [data-sy-fx]", e.index);
      else if (e.kind === "button" && e.index === 2) r.syngePause();
      return true;
    },
    // Every key is the room's; Tab and Enter are the browser's, which walk its buttons and press them.
    own(e) {
      if (done) return false;
      if (e.key === " ") { e.preventDefault(); if (!e.repeat) r.syngePause(); } else r.syngeKey(e);
      return true;
    },
    back() { r.syngeKey(new KeyboardEvent("keydown", { key: "Escape" })); return true; },
    leave,
  };
};
