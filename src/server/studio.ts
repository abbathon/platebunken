/**
 * What the record does while he plays the studio: `studioRecordMode` (plan §1, "Records and
 * instruments"). The page reports when he starts and stops playing (POST /api/studio/activity,
 * from src/ui/src/studio/activity.ts) and this decides what Music Assistant is told.
 *
 *   mix    nothing. The record plays on and the instruments play over it. The default.
 *   duck   the MA player's volume drops by `studioDuckPercent` and comes back when he stops.
 *   pause  the queue pauses, and carries on when he stops.
 * A game can hold the record quiet for as long as it runs, whatever the parent's mode
 * (`createGameHold`): then the guard's mode is `pause`.
 *
 * **Duck only means what it says under `audio_stack: pipewire`.** There squeezelite uses
 * software volume on its own PipeWire stream, so the MA volume moves the record and nothing
 * else, while the instruments come from Chromium's own stream. Under `alsa`, squeezelite
 * drives the sound card's hardware mixer, so the MA volume would lower the instruments with
 * it — and the kiosk's browser has no sound device there anyway (ARCHITECTURE §7.2), so the
 * studio is silent until the PipeWire switch is flipped.
 *
 * **The record must never be left quiet or paused.** That is what most of this file is for:
 *   - The page's "idle" can be lost: the tab crashes, the kiosk reboots, the network drops.
 *     So "playing" only holds for IDLE_TIMEOUT_MS after the last report, and then it is idle.
 *   - The server can be restarted mid-duck: a redeploy is a container restart. So what must be
 *     undone is written to the store BEFORE it is done (`persist`), and index.ts hands it back
 *     here at boot (`recover`), which undoes it as soon as MA answers.
 *   - MA can be unreachable at the moment of undoing. Then it is retried, every RETRY_MS, for
 *     as long as it takes.
 *   - A settings change (studio off, another mode) undoes it at once (`reset`).
 * And the counterweight: never undo what a person did in the meantime. A volume that is no
 * longer the ducked level was set by someone — the child's own volume blocks, or the parent —
 * and is left alone; a record that is no longer paused was restarted by someone, and stays as
 * it is. One stop is nobody's: Music Assistant stops a queue that has been paused for 30 s, and
 * he plays for longer than that. So a stopped speaker that still holds the song paused here is
 * carried on, for PARKED_RESUME_MS after he stopped. Later than that, or after a restart,
 * nobody knows how old the pause is, and a record must not start in an empty room.
 *
 * Commands are serialised, so a report that arrives while the last command is still on its
 * way to MA queues behind it instead of reading a half-changed player.
 */
import type { PlaybackState } from "../ma/types.ts";
import type { StudioRecordMode } from "./settings.ts";

/** Longer than the page's heartbeat (2 s) and its report interval (0.5 s), with room for a slow network. */
export const IDLE_TIMEOUT_MS = 8000;
export const RETRY_MS = 15_000;
/** How long after he stopped playing a record that MA has stopped may still be carried on. */
export const PARKED_RESUME_MS = 5 * 60_000;

/** What has been done to the record and must be undone. Stored, so it outlives a restart. */
export interface Pending {
  player: string;
  /** The volume before the duck, or null if it was not ducked. */
  volume: number | null;
  /** The volume the duck set, so a later change by someone else can be told apart. */
  duckedTo: number | null;
  paused: boolean;
  /** The song that was paused: only that one is carried on after MA has stopped it. */
  item?: string | null;
}


export interface GuardDeps {
  settings(): { enabled: boolean; mode: StudioRecordMode; duckPercent: number };
  target(): string;
  /** null when MA does not know the player (it was removed): there is nothing left to undo. */
  player(id: string): Promise<{ state: PlaybackState; volume: number | null; item?: string | null } | null>;
  setVolume(id: string, level: number): Promise<void>;
  pause(id: string): Promise<void>;
  /** Carry on a PAUSED record. Only called after checking that it is paused, or stopped by MA as above. */
  resume(id: string): Promise<void>;
  /** The room's volume ceiling (ceiling.ts), asked when it is used. A restored volume is never above it. */
  ceiling: () => number;
  persist(p: Pending | null): void;
  now?: () => number;
  setTimeout?: (fn: () => void, ms: number) => unknown;
  clearTimeout?: (id: unknown) => void;
  log?: (msg: string) => void;
}

export interface RecordGuard {
  /** The page's report: he is playing, or he has stopped. */
  activity(playing: boolean): void;
  /** Put the record back now, e.g. because the studio settings changed. */
  reset(): void;
  /**
   * The mode changed under a guard that may already be acting (a game's claim began): undo
   * what was done under the old mode, then do what the new one says for where he is now —
   * playing or not. Without it, a guard already `active` would never act on the new mode.
   */
  reevaluate(): void;
  /** At boot: undo what the last run left behind. */
  recover(p: Pending | null): void;
  /** Resolves when every queued command has run. For tests and for shutdown. */
  idle(): Promise<void>;
}

/**
 * How long a game's claim on the record lasts after the page last made it. The page repeats it
 * every 2 s while the game runs, so this only matters when the page dies mid-game: then the claim runs out and
 * the parent's own mode is back. Longer than IDLE_TIMEOUT_MS, so that when the guard's timeout
 * puts the record back, it has not been overtaken by the mode changing under it.
 */
export const GAME_HOLD_MS = 15_000;

/**
 * A game that needs the record quiet, whatever the parent's mode says:
 *   - a game that listens through the microphone (Papegøye, Konsert, Syng med) cannot have the
 *     record in the room. Chromium's echo cancellation only knows what the page itself plays;
 *     the record comes from squeezelite, outside the browser, so to the microphone it is
 *     someone singing (research note 15 §3);
 *   - a game that plays his record itself, from the kiosk's tape, IS the record for the run.
 * While a claim holds, the guard's mode is `pause`.
 */
export function createGameHold() {
  let until = 0;
  /** Runs the page said were over, oldest first; bounded, it only has to outlast a late request. */
  const finished = new Set<string>();
  return {
    /** The record is paused while the game runs, for GAME_HOLD_MS after the page last said so. */
    claim(now: number): void { until = now + GAME_HOLD_MS; },
    /** The game is over. Anything still arriving from `run` is late and is dropped. */
    release(run?: string | null): void {
      until = 0;
      if (!run) return;
      finished.add(run);
      if (finished.size > FINISHED_RUNS) finished.delete(finished.values().next().value!);
    },
    finished: (run: string): boolean => finished.has(run),
    mode: (parents: StudioRecordMode, now: number): StudioRecordMode => (now >= until ? parents : "pause"),
  };
}
export type GameHold = ReturnType<typeof createGameHold>;

/** How many ended game runs the server remembers, to drop their late claims. */
const FINISHED_RUNS = 64;

/**
 * POST /api/studio/activity, decided (app.ts does the I/O). The body is the page's report
 * (`playing`), a game's claim (`game`, with the `run` it belongs to), or both.
 *
 *   - Anything from a run the page has already ended is a request that was overtaken on the
 *     way (the page does not wait for them): it is dropped whole, claim and report alike.
 *   - `game: "none"` ends the run: the claim goes and the guard puts the record back.
 *   - A claim counts only for a game the parent switched on: a page cannot pause the record by
 *     naming one. A claim that changes what the guard should do makes it look again at once
 *     (`reevaluate`), because a guard that is already acting would otherwise not notice.
 *   - A game's heartbeat names the game and says nothing about his hands: it is not a report.
 */
export function studioActivity(
  p: { playing?: unknown; game?: unknown; run?: unknown },
  x: {
    hold: GameHold;
    guard: Pick<RecordGuard, "activity" | "reset" | "reevaluate">;
    games: readonly string[];
    micGames: readonly string[];
    canPlay: boolean;
    parents: StudioRecordMode;
    now: number;
  },
): void {
  const run = typeof p.run === "string" && /^[\w-]{1,64}$/.test(p.run) ? p.run : null;
  if (run && x.hold.finished(run)) return;
  if (p.game === "none") {
    x.hold.release(run);
    if (x.canPlay) x.guard.reset();
    return;
  }
  const before = x.hold.mode(x.parents, x.now);
  if (p.game === "mic" && x.games.some((g) => x.micGames.includes(g))) x.hold.claim(x.now);
  // A game that plays his record itself (a loop of the tape) is the record for the run: the
  // speaker waits, so he never hears it twice, and gets it back when the run ends.
  else if (p.game === "record" && x.games.length > 0) x.hold.claim(x.now);
  // A bit of the record looping on the kiosk ("again", the JP-1's ‹) is the record for the run too.
  else if (p.game === "again") x.hold.claim(x.now);
  if (x.canPlay && x.hold.mode(x.parents, x.now) !== before) x.guard.reevaluate();
  const heartbeat = p.playing === undefined && typeof p.game === "string";
  if (x.canPlay && !heartbeat) x.guard.activity(p.playing === true);
}

/** The ducked volume: `percent` lower, rounded, never below zero. */
export const duckedLevel = (volume: number, percent: number): number =>
  Math.max(0, Math.round(volume * (1 - percent / 100)));

export function createRecordGuard(d: GuardDeps): RecordGuard {
  const later = d.setTimeout ?? ((fn, ms) => { const t = setTimeout(fn, ms); t.unref?.(); return t; });
  const cancel = d.clearTimeout ?? ((t) => clearTimeout(t as ReturnType<typeof setTimeout>));
  const log = d.log ?? ((m: string) => console.log(`[studio] ${m}`));
  const now = d.now ?? Date.now;

  let active = false;
  let pending: Pending | null = null;
  let timeout: unknown = null;
  let retry: unknown = null;
  /** When he stopped playing, while something waits to be undone. After a restart: long ago, for nobody knows. */
  let stoppedAt: number | null = null;
  let chain: Promise<void> = Promise.resolve();

  const enqueue = (step: () => Promise<void>) => {
    chain = chain.then(step).catch((e) => log(`unexpected: ${(e as Error).message}`));
  };

  const remember = (p: Pending | null) => { pending = p; stoppedAt = null; d.persist(p); };

  async function enter(): Promise<void> {
    const s = d.settings();
    if (!s.enabled || s.mode === "mix") return;
    if (pending) return;            // still ducked or paused from before: nothing to add
    const id = d.target();
    if (!id) return;
    let p;
    try { p = await d.player(id); } catch (e) { return log(`could not read the player: ${(e as Error).message}`); }
    if (!p || p.state !== "playing") return;   // nothing playing, nothing to lower
    if (s.mode === "duck") {
      if (!p.volume || p.volume <= 0) return;
      const to = duckedLevel(p.volume, s.duckPercent);
      // Written down first: if the process dies between these two lines, the next boot undoes it.
      remember({ player: id, volume: p.volume, duckedTo: to, paused: false });
      try { await d.setVolume(id, to); } catch (e) { log(`duck failed: ${(e as Error).message}`); }
    } else {
      remember({ player: id, volume: null, duckedTo: null, paused: true, item: p.item ?? null });
      try { await d.pause(id); } catch (e) { log(`pause failed: ${(e as Error).message}`); }
    }
  }

  async function release(): Promise<void> {
    cancel(retry);
    retry = null;
    const was = pending;
    if (!was) return;
    try {
      const p = await d.player(was.player);
      if (!p) {
        log(`player ${was.player} is gone; nothing to put back`);
        return remember(null);
      }
      const parked = p.state === "idle" && !!was.item && p.item === was.item
        && stoppedAt !== null && now() - stoppedAt < PARKED_RESUME_MS;
      if (was.paused && (p.state === "paused" || parked)) await d.resume(was.player);
      if (was.duckedTo !== null && was.volume !== null && p.volume === was.duckedTo) {
        await d.setVolume(was.player, Math.min(was.volume, d.ceiling()));
      }
      remember(null);
    } catch (e) {
      log(`could not put the record back, retrying: ${(e as Error).message}`);
      retry = later(() => enqueue(release), RETRY_MS);
    }
  }

  const leave = (): Promise<void> => { if (pending) stoppedAt ??= now(); return release(); };

  function goIdle(): void {
    cancel(timeout);
    timeout = null;
    const was = active;
    active = false;
    if (was) enqueue(leave);
  }

  return {
    activity(playing) {
      if (!playing) return goIdle();
      if (!d.settings().enabled) return;
      cancel(timeout);
      timeout = later(goIdle, IDLE_TIMEOUT_MS);
      if (active) return;
      active = true;
      enqueue(enter);
    },
    reevaluate() {
      enqueue(async () => {
        await leave();
        if (pending) return;          // could not put it back: release retries; act after that
        if (active) await enter();
      });
    },
    reset() {
      cancel(timeout);
      timeout = null;
      active = false;
      enqueue(leave);
    },
    recover(p) {
      if (!p || typeof p.player !== "string" || !p.player) return;
      pending = p;
      stoppedAt = -Infinity;
      enqueue(release);
    },
    idle: () => chain,
  };
}
