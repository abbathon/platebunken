/**
 * Everything this process does to Music Assistant.
 *
 * The rule that does not change: **the page never holds a credential.** The token lives here,
 * the page posts a uri, and MA is asked exactly the two runtime questions §5.1 allows — *give
 * me this cover* (the imageproxy passthrough in `app.ts`) and *play this uri*. It is never
 * asked what it has got. That answer belongs to the store, and the approval gate is the only
 * way into the store.
 *
 * The one exception is `players()`, which asks MA what output devices exist. That is a parent
 * surface behind the keypad (§4.6) and never reaches the child's crate.
 *
 * Ported from the dev-only Vite plugin that stood in for this file. There is no second copy
 * now: `vite dev` proxies to this server, so what is developed against is what ships.
 */
import { latestWins } from "./latestWins.ts";
import { MassClient } from "../ma/client.ts";
import type { PlaybackState } from "../ma/types.ts";
import type { Listen, NowPlaying } from "../ma/listens.ts";
import { createListenRouter } from "./listenRouter.ts";
import { positionOf, type Position } from "../ma/position.ts";
import { config, maConfigured } from "./config.ts";

let client: MassClient | null = null;
let connecting: Promise<MassClient> | null = null;

/**
 * The output player, overridable at runtime from the parent's settings screen.
 *
 * This used to be process memory, which meant the speaker the parent chose reverted to
 * `PLAYER_ID_PRIMARY` on every container restart — and with a container that is every
 * redeploy. It is a stored setting now; `index.ts` restores it at boot and `app.ts` writes it
 * when it changes. `.env` remains the answer when nothing has ever been chosen.
 */
let targetOverride: string | null = null;

export const target = (): string => targetOverride ?? config.playerId;

/**
 * Put back a target chosen in an earlier run. Not validated against MA here: this runs at
 * boot, MA may not be reachable yet, and a speaker that is merely switched off must not be
 * silently forgotten. `setTarget` does validate, because there a person is watching.
 */
export function restoreTarget(playerId: string | null): void {
  targetOverride = playerId;
}

/**
 * Listens are logged, and stored in their own table (schema v6) for the parent's listening
 * time — see `routeListensWith`. They are still NOT the play log.
 *
 * The page still posts `/api/played` when the child presses a track, and that is still the
 * only writer to the play log. Turning this into the writer instead is the right end state —
 * the server knows whether playback actually started and the page only knows what was
 * pressed — but it is a switchover, not an addition: running both would double-count every
 * deliberate play and halve the threshold for a favourite.
 *
 * It waits on evidence rather than on confidence. Nothing in this project has ever made a
 * sound, so no one has yet seen a real track transition. When one has been watched end to
 * end, add migration v4 (a `deliberate` column on `play`, defaulting to 1 — every existing
 * row came from a press), point the favourite derivation at it, and retire `/api/played`.
 */
export interface ListenRouting {
  /** Which profile plays to this queue now (assignments.ts), or null. */
  profileOf: (queueId: string) => string | null;
  /** That profile's ListenBrainz token (config.ts, `listenbrainzTokens`). Empty: none sent. */
  tokenFor: (profileId: string) => string;
  /** Where a finished listen is stored, under its profile. */
  store?: (profileId: string, listen: Listen) => void;
}

/**
 * Until index.ts, which owns the store, says otherwise: the default profile's speaker and the
 * default profile's token, and nothing else. That is exactly how this file behaved before
 * profiles, so a caller that never configures routing (a script, a test) gets the old behaviour.
 */
let routing: ListenRouting = {
  profileOf: (q) => (q && q === target() ? config.profile.id : null),
  tokenFor: (p) => (p === config.profile.id ? config.listenbrainz.token : ""),
};

/**
 * What is actually playing, on every profile's speaker, and whose it is (listenRouter.ts).
 * A tracker per owned queue, a scrobbler per profile.
 */
const router = createListenRouter({
  profileOf: (q) => routing.profileOf(q),
  tokenFor: (p) => routing.tokenFor(p),
  onListen: (p, l) => routing.store?.(p, l),
});

/** Set once at boot by index.ts. */
export function routeListensWith(r: ListenRouting): void {
  routing = r;
}

/**
 * A speaker changed hands. Close what was open on it as its old owner's now, rather than at
 * its next event. `app.ts` calls this after every speaker change.
 */
export const reassignListens = (): void => router.reassign();

/** For the parent's settings screen: is submission on for this profile, and is anything stuck? */
export const scrobbleStatus = (profileId: string = config.profile.id) => router.status(profileId);

/** What is on now on this player (the default profile's by default), or null. */
export function nowPlaying(player: string = target()): NowPlaying | null {
  return router.current(player);
}

/**
 * How far into the track the chosen speaker is, for the playing row's progress bar. Read from
 * the client's cached queue and never connects by itself: a page polling this must not be what
 * opens the MA socket.
 */
export function position(): Position | null {
  if (!client) return null;
  return positionOf(client.queue(target()), Date.now() / 1000);
}

export async function ma(): Promise<MassClient> {
  if (client) return client;
  if (!connecting) {
    const c = new MassClient({
      baseUrl: config.ma.baseUrl,
      token: config.ma.token,
      // The only reason the server ever learns that track 2 started when track 1 ended.
      // Every queue's events go to the router, which follows only the queues a profile owns.
      onQueueUpdate: (q) => router.observe(q),
    });
    // The client reconnects itself, so one connection is cached for the life of the process.
    // A failed first connect clears the latch so the next request tries again rather than
    // sticking — an MA that was restarting when this container started must not poison it.
    connecting = c.connect().then(() => (client = c), (e) => { connecting = null; throw e; });
  }
  return connecting;
}

export function closeMa(): void {
  // Flush first: a listen still open when the process goes down is a listen that never
  // happened, and on a container that redeploys often that is a real loss.
  router.flush();
  client?.close();
  client = null;
  connecting = null;
}

/**
 * The child's 0..steps blocks, in MA's 0..100 units, clamped to the ceiling.
 *
 * This is where VOLUME_CEILING stops being decoration. The ceiling is the room's own when it
 * has one (ceiling.ts `ceilingFor`), which the routes pass in; the default is the shared one. Full blocks means exactly the ceiling
 * and nothing above it exists, which is what §4.3's "that is all there is" describes — and it
 * is a hearing-safety requirement (PRODUCT.md), not a preference.
 *
 * Pure, exported and tested, because it is the one function here whose failure is measured in
 * decibels at a four-year-old's pillow rather than in a log line.
 */
export function levelFor(step: unknown, steps: unknown, ceiling = config.volume.ceiling): number | null {
  const s = Number(step), n = Number(steps);
  if (!Number.isFinite(s) || !Number.isFinite(n) || n <= 0) return null;
  const blocks = Math.max(0, Math.min(n, s));
  return Math.max(0, Math.min(ceiling, Math.round((blocks / n) * ceiling)));
}

export interface PlayerOption {
  id: string; name: string; provider: string; model: string | null; current: boolean;
}

/**
 * The players the parent may choose between.
 *
 * Filtered on `type !== "group"`, NOT on the provider domain. MA wraps protocol players in a
 * Universal Player, so the laptop's squeezelite player reports `provider: "universal_player"`
 * and a domain filter misses it entirely. That cost most of an hour and three wrong theories.
 */
export async function players(chosen: string = target()): Promise<PlayerOption[]> {
  const c = await ma();
  return c.players
    .filter((p) => p.available && p.type !== "group")
    .map((p) => ({
      id: p.player_id,
      name: p.name,
      provider: p.provider,
      model: p.device_info?.model ?? null,
      current: p.player_id === chosen,
    }))
    .sort((a, b) => a.provider.localeCompare(b.provider) || a.name.localeCompare(b.name));
}

/**
 * Choose the output. Returns the player's name, or null when MA does not know that id.
 *
 * The NAME comes back so it can be stored beside the id. The child's page shows which speaker
 * is playing, and it must be able to say "Stua" without asking Music Assistant for the player
 * list — that is a parent-surface call behind the keypad (§4.6), and the crate is not allowed
 * to ask MA what exists.
 */
export async function setTarget(playerId: string): Promise<string | null> {
  const name = await playerName(playerId);
  if (!name) return null;
  targetOverride = playerId;
  console.log(`[speaker] output switched to ${playerId}`);
  return name;
}

/**
 * A player's name, or null when MA does not know that id — WITHOUT switching to it.
 *
 * For a profile other than the default one (docs/plans/2026-11-29-studio-and-sibling.md §5.4).
 * Her speaker is stored in her own settings and passed to each call below; the process-wide
 * target stays the default profile's. Her listens are followed on her own queue by the router.
 */
export async function playerName(playerId: string): Promise<string | null> {
  const p = (await ma()).player(playerId);
  return p ? p.name ?? playerId : null;
}

export interface PlayRequest {
  uri: string;
  step: unknown;
  steps: unknown;
  startIndex?: unknown;
  startUri?: string;
}

/**
 * Start a record.
 *
 * **Volume BEFORE audio, always, and a failure to set it stops the play.** The speaker is
 * shared: it can be sitting at whatever level the last person to use it left it at, and the
 * first thing a record does here is arrive in a child's bedroom. Starting the music and
 * correcting the volume afterwards means the loud moment still happened. So this is not
 * best-effort, and the `await` order below is the whole point of the function.
 */
export async function play(req: PlayRequest, player: string = target(), ceiling = config.volume.ceiling): Promise<number> {
  const level = startLevel(req.step, req.steps, ceiling);
  // The latest tap wins (latestWins.ts): a tap made while an earlier one is still waiting on MA
  // replaces any other waiting tap, so a slow MA never builds a backlog of records.
  await playLane(player, () => startRecord(req, player, level));
  return level;
}

/**
 * The level a record starts at: the block the child is on, or VOLUME_START when the request
 * names none, and in either case not above the room's ceiling.
 */
export function startLevel(step: unknown, steps: unknown, ceiling = config.volume.ceiling): number {
  return levelFor(step, steps, ceiling) ?? Math.max(0, Math.min(config.volume.start, ceiling));
}

const playLane = latestWins();

async function startRecord(req: PlayRequest, player: string, level: number): Promise<void> {
  const c = await ma();

  await c.setVolume(player, level);

  // BEFORE the command, not after. MA can report the new queue faster than the command's own
  // reply comes back, and arming afterwards would credit the child's own choice to autoplay.
  // Armed on the queue of the player this play goes to, so his press never marks her track
  // as chosen, nor hers his. A player no profile owns arms nothing.
  router.expectDeliberate(player);
  const index = Number(req.startIndex);
  await c.playAlbum(player, req.uri, req.startUri, Number.isFinite(index) ? index : undefined);

  // Only reached for an album whose tracks carry no uri — an unseeded or partially tagged
  // record. `start_item` above is one command; this is a play followed by a jump, and the
  // brief burst of the wrong track is exactly why it is the fallback and not the path.
  if (!req.startUri && Number.isFinite(index) && index > 0) {
    await c.playIndex(player, index).catch(() => {});
  }
}

export async function setVolume(
  step: unknown, steps: unknown, player: string = target(), ceiling = config.volume.ceiling,
): Promise<number | null> {
  const level = levelFor(step, steps, ceiling);
  if (level === null) return null;
  await (await ma()).setVolume(player, level);
  return level;
}

export const playPause = async (player: string = target()) => { await (await ma()).playPause(player); };

/**
 * For the studio's duck and pause (studio.ts), which act on a player by id rather than on
 * `target()`: what it ducked must be put back on the same speaker even if the parent has
 * switched output in between. State and volume come from MA's PLAYER_UPDATED events, which
 * the client keeps, so reading them costs no round trip.
 */
export async function playerNow(id: string): Promise<{ state: PlaybackState; volume: number | null } | null> {
  const p = (await ma()).player(id);
  if (!p) return null;
  return { state: p.playback_state, volume: p.volume_level };
}
export const setPlayerVolume = async (id: string, level: number) => { await (await ma()).setVolume(id, level); };
export const pausePlayer = async (id: string) => { await (await ma()).pause(id); };
/**
 * A toggle, not a play: `players/cmd/play_pause` is the command this project already uses and
 * has watched work. The caller checks that the player is paused first, so the toggle resumes.
 */
export const resumePlayer = async (id: string) => { await (await ma()).playPause(id); };
export const next = async (player: string = target()) => { await (await ma()).next(player); };

/**
 * Back one track. Asked of Music Assistant rather than re-issued as a play at track n-1,
 * because MA owns the queue and is the only thing that knows where in it the record actually
 * is — the page's idea of the current track is a copy that autoplay can move underneath it.
 */
export const previous = async (player: string = target()) => { await (await ma()).previous(player); };

/**
 * Whether this process can actually play anything right now.
 *
 * **Asks `target()`, not `config.playerId`,** and that distinction was a real bug: a
 * deployment with an empty `PLAYER_ID_PRIMARY` — which is the correct state until the volume
 * ceiling comes from an SPL measurement at the pillow — reported `canPlay:false` forever, no
 * matter which speaker the parent picked. The choice was stored, restored at boot and shown
 * in the settings screen, and the one function deciding whether to allow audio never looked
 * at it.
 *
 * False leaves the crate silent rather than half-wired: the page renders, the covers are
 * there, and Enter does nothing audible. That is a deliberately better failure than a crate
 * that looks broken.
 *
 * The decision is split out as `playable` so it can be tested across all four combinations
 * without an environment to juggle — the same reason `levelFor` and `trickleDue` are pure.
 */
export const playable = (maReady: boolean, player: string): boolean => maReady && Boolean(player);

export const canPlay = (): boolean => playable(maConfigured(), target());
