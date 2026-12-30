/**
 * The studio, switched on and off by the parent's setting (`studioEnabled`, default off).
 *
 * Off — the default — means none of this exists: no AudioContext, no socket to the MIDI
 * helper, no listener. The record player he uses today is exactly what it was.
 *
 * On, it plays what the pads and the keyboard send, tells the server when he starts and stops
 * playing (for duck/pause), and lends the visualiser what it plays. Everything played — from
 * the hardware, or from a pad tapped on the studio screen (`studioInput`) — goes one way:
 * engine, activity report, then the page's listeners (`onStudioEvent`), which is how the
 * studio screen lights up and how a hit on the crate brings the screen up (main.ts).
 * Pads never control Platebunken's records (plan §1).
 */
import type { Dir } from "../keynav.ts";
import { StudioEngine } from "./engine.ts";
import { studioConnection, type StudioConnection } from "./connection.ts";
import { ActivityReporter } from "./activity.ts";
import { PAD_MAP, roleOf, withKnobModes, type Bank, type MidiDevice, type StudioEvent } from "./midi.ts";
import { gameClaim, inputLister, micConstraints, pickMic, type InputDevice } from "./mic.ts";
import { createMonitorClient, type MonitorClient, type MonitorFacts } from "./monitor.ts";
import { drop } from "../drop.ts";
import { setExtraSource } from "../visualiser.ts";
import { KITS, loadSamples } from "./samples.ts";
import { createMine, type Mine, type MineView } from "./mineKit.ts";
import { MINE } from "./mine.ts";
import type { PadKit } from "./synth.ts";
import { createMaker, type Maker } from "./maker.ts";
import { GAMES, warmGames, type Devices, type GameDef, type GameId, type Running, type Speaker } from "./games/games.ts";
import type { DeckRecord } from "./games/deck.ts";
import { hisRecordPlays, type LastGame } from "./games/record.ts";
import { loadState, stateSaver } from "./keep.ts";
import { OpenMic, askForMic, nextVoice, voiceLevel, voiceOnKnob, type MicState } from "./openMic.ts";
import { volumeGain } from "./engine.ts";
import { padLights } from "./lights.ts";

let engine: StudioEngine | null = null;
/** "Again!" (maker.ts). The album playing names the clip's cover on his shelf. */
export function studioAgain(albumUri: string | null): Promise<boolean> {
  // From the crate it can be the first thing the studio plays: the context must be running.
  engine?.wake();
  return maker ? maker.again(albumUri) : Promise.resolve(false);
}

/**
 * The scissors: his record onto bank 2, answered with a taste of it, as a kit out of the box is.
 * False when there was nothing to cut (the key shakes, screen.ts).
 */
export async function studioChop(): Promise<boolean> {
  const e = engine, m = maker;
  if (!e || !m) return false;
  const ok = await m.chopRecord();
  if (ok && engine === e && e.chopKit) taste(e, 1, e.chopKit);
  return ok;
}

/** The pitch knob back to the middle (engine.ts `centrePitch`): the studio coming up again. */
export function centreStudioPitch(): void {
  engine?.centrePitch();
}

/** Each bank's loaded kits by slot (samples.ts KITS), for › to step through. */
let kitSlots: PadKit[][] = [[], [], []];

/*
 * The kit on each bank is remembered between visits (store key 'kits': `{ v: 1, banks: [name, name,
 * name] }`), saved a moment after he changes one. Opened again, each bank gets its kit back as
 * soon as that kit has loaded, unless he has changed that bank first. Restoring stops once every
 * kit has loaded and his chop is on bank 2 (Maker.ready): from then on only he changes a bank.
 * His chop is "chop" by name: it is put back only if he still has one (it is on bank 2 by itself
 * then); a chop that is gone leaves the bank's own first kit.
 */
const kitSaver = stateSaver("kits", 1000);
/** The saved kit per bank still to put back; null: nothing (more) to restore on that bank. */
let wantKits: [string | null, string | null, string | null] = [null, null, null];

/** The page going takes a waiting save with it, and a take being recorded (maker.ts `leave`). */
const flushKits = () => { kitSaver.flush(); maker?.leave(); };

/** Put back what can be put back now. */
function restoreKits(e: StudioEngine): void {
  let changed = false;
  for (const bank of [0, 1, 2] as Bank[]) {
    const name = wantKits[bank];
    if (!name || e.kit(bank).name === name) continue;
    // His chop is bank 2's, and only while he has one; never a kit of that name from anywhere else.
    const kit = name === "chop" ? (bank === 1 ? e.chopKit : null) : kitSlots.flat().find((k) => k?.name === name);
    if (!kit) continue;
    e.selectKit(bank, kit);
    changed = true;
  }
  if (changed) kitsChanged();
}

/** He changed a bank's kit: it is his choice now, and kept. */
function kitPicked(e: StudioEngine, bank: Bank): void {
  wantKits[bank] = null;
  // A bank still waiting for its kit to load keeps the kit it is waiting for.
  kitSaver.save({ v: 1, banks: ([0, 1, 2] as Bank[]).map((b) => wantKits[b] ?? e.kit(b).name) });
}

/** A bank's loaded kits in their order, his chop first on bank 2 while there is one. */
function kitOptions(e: StudioEngine, bank: Bank): PadKit[] {
  return [...(bank === 1 && e.chopKit ? [e.chopKit] : []), ...kitSlots[bank].filter(Boolean)];
}

/** A kit that has loaded, by name, and the bank it belongs to (samples.ts KITS). */
export interface StudioKit { name: string; home: Bank }

/**
 * What the box shows (screen.ts): every kit loaded so far, bank by bank in › order, and the name
 * of the kit on each bank now. Null while the studio is off.
 */
export function studioKits(): { loaded: StudioKit[]; on: [string, string, string] } | null {
  const e = engine;
  if (!e) return null;
  // His chop is in the box too, first in bank 2's row: a tap is the only way back to it once
  // another kit is on bank 2 for a child who uses the screen and not the JP-1's ›.
  const loaded = ([0, 1, 2] as Bank[]).flatMap((home) => kitOptions(e, home).map((k) => ({ name: k.name, home })));
  return { loaded, on: [e.kit(0).name, e.kit(1).name, e.kit(2).name] };
}

const kitFns = new Set<() => void>();
const kitsChanged = () => { for (const fn of kitFns) fn(); };

/** Hear when a kit loads or a bank's kit changes. */
export function onStudioKits(fn: () => void): () => void {
  kitFns.add(fn);
  return () => kitFns.delete(fn);
}

// ── his own sounds: the kit "Mine" on bank 2 (mineKit.ts) ────────────

let mine: Mine | null = null;
const mineFns = new Set<() => void>();
const mineChanged = () => { for (const fn of mineFns) fn(); };
/** Hear when a pad of his own falls asleep, wakes, listens or sounds. */
export function onStudioMine(fn: () => void): void { mineFns.add(fn); }
/** His sixteen pads as they are now; null while the studio is off. */
export const studioMine = (): MineView | null => mine?.view ?? null;

/** It lies in the box from the moment it can do something: a microphone is here, or he has made a sound. */
function offerMine(e: StudioEngine): void {
  const slot = KITS[1].indexOf(MINE);
  if (!mine || kitSlots[1][slot] || !(micDevice || mine.any)) return;
  kitSlots[1][slot] = mine.kit;
  restoreKits(e);
  kitsChanged();
}

/** How long apart the four notes of a taste are, in seconds. */
const TASTE_GAP_S = 0.11;

/**
 * A taste of a kit: its bottom row of pads, quickly, lit on the screen as they sound (through
 * the echo, so a taste never counts as him playing and never brings the studio up).
 */
function taste(e: StudioEngine, bank: Bank, kit: PadKit): void {
  const t = e.ctx.currentTime + 0.03;
  // His own sounds are up to three seconds each: their creatures say hello instead.
  if (kit === mine?.kit) kit = mine.hello;
  for (let k = 0; k < 4; k++) {
    e.padWith(kit, k, 0.7, t + k * TASTE_GAP_S);
    setTimeout(() => {
      if (engine !== e) return;
      for (const fn of echoListeners) fn({ kind: "pad", bank, index: k, velocity: 0.7 });
    }, (0.03 + k * TASTE_GAP_S) * 1000);
  }
}

/**
 * A kit out of the box onto a bank, any kit onto any bank. It answers with a taste. Returns the
 * bank's dots for the screen, as › does, or null when that kit has not loaded.
 */
export function putStudioKit(bank: Bank, name: string): { at: number; of: number } | null {
  const e = engine;
  // "chop" is his own, never a kit of that name from anywhere else (restoreKits).
  const kit = name === "chop" ? e?.chopKit : kitSlots.flat().find((k) => k?.name === name);
  if (!e || !kit) return null;
  e.selectKit(bank, kit);
  kitPicked(e, bank);
  taste(e, bank, kit);
  kitsChanged();
  const options = kitOptions(e, bank);
  return { at: options.indexOf(kit), of: options.length };
}

/** The speaker's volume and ceiling (0..1 of Music Assistant's 0..100) and the mix: the pads follow the record's. */
let volume = { level: 0.15, mix: 0, ceiling: 0.5 };

/** The page's volume or the mix changed (his blocks, the speaker after a reload, the mix control). */
export function setStudioVolume(level: number, mix: number, ceiling: number): void {
  if (level !== volume.level) live?.roomChanged();
  volume = { level, mix, ceiling };
  engine?.setVolume(level, mix, ceiling);
}
let conn: StudioConnection | null = null;
const padBankFns = new Set<(bank: Bank) => void>();
/** Hear when PAD BANK is pressed on the pad itself, before he has hit anything (only while its lights are on). */
export function onStudioPadBank(fn: (bank: Bank) => void): void { padBankFns.add(fn); }
let reporter: ActivityReporter | null = null;
let maker: Maker | null = null;
const makerFns = new Set<(m: Maker | null) => void>();
const echoListeners = new Set<(e: StudioEvent) => void>();

/** The chop, loop, grid and tracks (maker.ts), once loaded; null while the studio is off. */
export const studioMaker = (): Maker | null => maker;

/** Hear when the maker arrives or goes. */
export function onStudioMaker(fn: (m: Maker | null) => void): () => void {
  makerFns.add(fn);
  return () => makerFns.delete(fn);
}

/**
 * Hits the loop or a playing track sounds, for the screen to light. Not his own hits: these never
 * bring the studio up, and never count as him playing (a loop left running must not keep the
 * record ducked).
 */
export function onStudioEcho(fn: (e: StudioEvent) => void): () => void {
  echoListeners.add(fn);
  return () => echoListeners.delete(fn);
}

const eventListeners = new Set<(e: StudioEvent) => void>();
const activityListeners = new Set<(active: boolean) => void>();

/** Hear every instrument event while the studio is on. Returns the unsubscribe. */
export function onStudioEvent(fn: (e: StudioEvent) => void): () => void {
  eventListeners.add(fn);
  return () => eventListeners.delete(fn);
}

/** Hear when he starts and stops counting as playing (what the server is told). */
export function onStudioActivity(fn: (active: boolean) => void): () => void {
  activityListeners.add(fn);
  return () => activityListeners.delete(fn);
}

/** Whether he is playing, as the server has been told. False while the studio is off. */
export const studioActive = (): boolean => reporter?.active ?? false;

let lastActive = false;

const sendActivity = (body: { playing?: boolean; game?: string; run?: string }): void => {
  void fetch("/api/studio/activity", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    // So the last "idle" still goes out when the page is being torn down.
    keepalive: true,
  }).then(drop, () => {});
};

/**
 * A game is listening through the microphone: the record waits until it ends (mic.ts). The
 * browser's echo cancellation does not hear the record, so it must not be in the room.
 */
const listening = gameClaim("mic", { send: sendActivity });

/** A game plays his record itself (games/deck.ts): the speaker waits until the game gives it back. */
const recordHold = gameClaim("record", { send: sendActivity });
/** A bit of the record looping ("again", his clips): the record waits until it stops (maker.ts). */
const againHold = gameClaim("again", { send: sendActivity });

/** Fire and forget, like every speaker call: the child never waits on the server. */
function report(playing: boolean): void {
  // While a game listens, or plays his record itself, he counts as playing whatever his hands
  // do: an "idle" between two pad hits must not start the record under the game.
  sendActivity(listening.run ? { playing: true, game: "mic", run: listening.run }
    : recordHold.run ? { playing: true, game: "record", run: recordHold.run } : { playing });
  if (playing !== lastActive) {
    lastActive = playing;
    for (const fn of activityListeners) fn(playing);
  }
}

function handle(ev: StudioEvent): void {
  if (!engine) return;
  if (ev.kind === "knob" && ev.bank === 1 && ev.index === 0) {
    // KNOB BANK 2's first knob is the mix (main.ts): no effect, no sound.
    for (const fn of eventListeners) fn(ev);
    return;
  }
  if (ev.kind === "release" || ev.kind === "pressure") mine?.hand(ev);
  // Let go of a pad: for a game that holds something, and for the page. Not a hit, and not playing.
  if (ev.kind === "release") { game?.run?.input(ev); for (const fn of eventListeners) fn(ev); return; }
  // The last knob is the creature in the microphone while it is on (openMic.ts); else a game's own.
  if (ev.kind === "knob" && ev.index === 7 && live?.on) { micKnob(ev); return; }
  // Paused with Space, a hit plays on: he wants to play.
  if (gamePaused && (ev.kind === "pad" || (ev.kind === "key" && ev.on))) pauseGame(false);
  if (ev.kind === "pad") padLights.hit(ev.index);
  // ● is the microphone on every screen (owner, 2026-12-24); the red key on the studio's face records.
  if (ev.kind === "button" && ev.index === 4) { toggleMic(); return; }
  if (ev.kind === "button" && game) {
    // In a game ‹ is one step back, to the chooser, as it is everywhere; the other keys are the
    // game's (the band's second undoes), and nothing in a scene game.
    if (ev.index === 0) backInGame();
    else game.run?.input(ev);
    return;
  }
  if (ev.kind === "button") {
    // The JP-1's transport keys (midi.ts PAD_MAP): the page's listeners alone decide (main.ts,
    // the studio screen's loop and record). They never control Platebunken's records (plan §1),
    // make no sound, do not bring the studio up and do not count as playing.
    for (const fn of eventListeners) fn(ev);
    return;
  }
  // The chooser is his own pads: a hit on a game's pad starts that game (main.ts). It is not
  // played as a drum too; the game's sting answers it (startGame).
  if (ev.kind === "pad" && !game && choosing?.(ev.index)) { reporter?.played(); return; }
  // A game takes his hits for its own scene: the studio's kits stay quiet under it.
  const taken = game?.run?.input(ev) ?? false;
  // A knob a game does not use is not heard in it (its sound comes in past the knobs), so it
  // must not turn the studio's echo, filter or pitch where he cannot hear it: he would come
  // back to a muffled or detuned studio. Bandet takes its own knobs above.
  if (game && ev.kind === "knob" && !taken) return;
  if (!taken) {
    // On a pad of his own a press may be the start of a recording: then it is no hit, for the loop either.
    let hit = true;
    if (ev.kind === "pad" && mine && engine.kit(ev.bank) === mine.kit) hit = mine.hit(ev); else engine.play(ev);
    if (hit) maker?.played(ev);
  }
  // Over his record a hit must not turn it down or stop it, whatever the parent's mode.
  if (!overRecord() && (ev.kind === "pad" || (ev.kind === "key" && ev.on))) reporter?.played();
  for (const fn of eventListeners) fn(ev);
}

// ── the games (games/games.ts) ───────────────────────────────────────

/** Whether a hit on this pad starts a game now: true when it did. Set by the page, which has the chooser. */
let choosing: ((pad: number) => boolean) | null = null;
export function onStudioChoice(fn: (pad: number) => boolean): void { choosing = fn; }

let devices: Devices = { pads: false, keys: false, mic: false };
/** The game on screen; `run` is null while it is still opening. */
let game: { id: GameId; run: Running | null; record: DeckRecord } | null = null;
/** The game on screen is played over his real record, which must play on (games.ts GameDef). */
const overRecord = (): boolean => Boolean(game && GAMES.find((g) => g.id === game!.id)?.overRecord);
/** The game before it: its record may still be on its way back to the speaker (games/record.ts). */
let lastGame: LastGame | null = null;
const gameOver = (g: { record: DeckRecord }) => { lastGame = { uri: g.record.uri, playing: g.record.playing || recordHold.on, endedAt: Date.now() }; };
const gameFns = new Set<() => void>();
const gamesChanged = () => { if (!game) padLights.game(null); for (const fn of gameFns) fn(); };

/** Hear when a game starts or stops, or what is plugged in changes. */
export function onStudioGames(fn: () => void): () => void {
  gameFns.add(fn);
  return () => gameFns.delete(fn);
}

/** The games the parent switched on whose hardware is here now, in their fixed order. */
export function availableGames(enabled: readonly string[]): GameDef[] {
  const list = engine ? GAMES.filter((g) => enabled.includes(g.id) && g.needs(devices)) : [];
  if (list.length) warmGames();
  return list;
}
export const activeGame = (): GameId | null => game?.id ?? null;
/** The game is up and playable, not only on its way. */
export const gameIsUp = (): boolean => Boolean(game?.run);
/** A keyboard is plugged in (the studio draws one only then). */
export const studioHasKeys = (): boolean => devices.keys;

/**
 * What the studio itself is sounding stops as a game starts, or it plays on under it (review E5):
 * his loop (the beat is kept, for ▶), a clip, a track, a held key. A take being recorded is kept.
 */
function hush(e: StudioEngine): void {
  mine?.drop();
  const m = maker, v = m?.view();
  if (m && v) {
    if (v.recording) m.toggleRecord();
    if (v.looping) m.haltLoop();
    if (v.playing) m.playTrack(v.playing);
    if (v.clipping) m.playClip(v.clipping);
  }
  e.allOff();
}

/** Two notes for each game, up or down its own way, so the pad that starts it never falls silent. */
const STINGS: Record<GameId, readonly [number, number]> = {
  kjempe: [110, 82.4], bokstav: [523.3, 659.3], telle: [392, 523.3], konsert: [329.6, 493.9],
  papegoye: [880, 698.5], syng: [440, 587.3], remiks: [293.7, 440], band: [261.6, 392], snurr: [349.2, 233.1],
  loype: [329.6, 523.3],
  dunk: [130.8, 196],
  refreng: [392, 587.3], synge: [440, 659.3],
};
function sting(e: StudioEngine, id: GameId): void {
  STINGS[id].forEach((hz, k) => {
    const t = e.ctx.currentTime + 0.01 + k * 0.13, g = e.ctx.createGain(), o = e.ctx.createOscillator();
    o.type = "triangle"; o.frequency.value = hz;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.34, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    o.connect(g).connect(e.gameIn); o.start(t); o.stop(t + 0.52);
    o.onended = () => g.disconnect();
  });
}

/** The parent's game switches as the page last had them (`studioGames`); a running game reads them live. */
let switches: readonly string[] = [];
export function setGameSwitches(enabled: readonly string[]): void {
  switches = enabled.slice();
}

const post = (url: string, payload: unknown) => void fetch(url, {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
}).then(drop, () => {});

/** The studio's microphone while it is plugged in (mic.ts `pickMic`), and every input's name. */
let micDevice: InputDevice | null = null;
let micLabels: string[] = [];

/**
 * The studio's microphone for a game, never the laptop's own, asked for as research note 15
 * says (mic.ts `micConstraints`: no automatic gain, which would pump Konsert's echo into a howl,
 * and no noise suppression, which eats a singing voice). The record is quiet while a game
 * listens (the browser's echo cancellation does not hear it: it is squeezelite, not the page),
 * until the game ends.
 */
async function gameMic(): Promise<MediaStream> {
  const mic = micDevice, media = navigator.mediaDevices;
  if (!mic || !media?.getUserMedia) throw new Error("no studio microphone");
  // One owner: two live voices would double him, and the parrot would learn the mouse.
  if (live?.on) { liveBack = true; live.stop(); }
  listening.start();
  micChanged();
  return media.getUserMedia(micConstraints(mic.deviceId));
}

/** A game over his record has the microphone: his creature voice waits, and the record does not (startGame). */
let micLent = false;
async function overMic(): Promise<MediaStream> {
  const mic = micDevice, media = navigator.mediaDevices;
  if (!mic || !media?.getUserMedia) throw new Error("no studio microphone");
  return media.getUserMedia(micConstraints(mic.deviceId));
}
/** The page's play and pause, for a game that plays his real record (main.ts). */
let speaker: Speaker | undefined;
export function setGameSpeaker(s: Speaker): void { speaker = s; }

/**
 * Start a game over the whole screen (stopping any other), opening out of `from` (its tile in
 * the chooser), with the record on his speaker. Nothing if the studio is off or the game
 * is not here.
 */
export function startGame(id: GameId, record: DeckRecord, from?: DOMRect | null): void {
  stopGame();
  const def = GAMES.find((g) => g.id === id);
  const e = engine;
  if (!def || !e || !def.needs(devices)) return;
  // Straight from another game: the record that one held is his, though the page still says paused.
  record = { ...record, playing: hisRecordPlays(record, lastGame, Date.now()) };
  const mine = { id, run: null as Running | null, record };
  game = mine;
  e.wake();
  hush(e);
  sting(e, id);
  if (def.overRecord) {
    if (live?.on) { liveBack = true; live.stop(); }
    micLent = true;
    micChanged();
  }
  gamesChanged();
  const ended = () => {
    if (game === mine) { game = null; gameOver(mine); gamesChanged(); }
    pauseGame(false);
    listening.stop();
    giveMicBack();
  };
  void def.start({
    ctx: e.ctx, out: e.gameIn, record, hold: recordHold, mic: def.overRecord ? overMic : gameMic, speaker, duet: false, devices, ended,
    on: (s) => switches.includes(s),
  }, from, () => game !== mine).then((run) => {
    if (!run) return;
    mine.run = run;
    gamesChanged();
  }).catch((err) => {
    console.warn(`[studio] ${id} did not start: ${(err as Error).message}`);
    ended();
  });
}

/** End the game at once (the studio is going, the view changed, another game starts). */
export function stopGame(): void {
  if (!game) return;
  const g = game;
  game = null;
  gameOver(g);
  pauseGame(false);
  g.run?.leave();
  recordHold.stop();
  listening.stop();
  giveMicBack();
  gamesChanged();
}

/** ‹ and Esc in a game: one step back in it if it has one (a song, to the songs), else out of it. */
export function backInGame(): void { if (!game?.run?.back?.()) stopGame(); }
/** Enter and the arrows, for a game that knows which pad they are for (games.ts Running). */
export const gameEnter = (): boolean => game?.run?.enter?.() || false;
export const gameArrow = (dir: Dir, lit: HTMLElement | null): HTMLElement | null => game?.run?.arrow?.(dir, lit) ?? null;
export const gameLight = (): HTMLElement | null => game?.run?.light?.() ?? null;

// ── Space in a game ──────────────────────────────────────────────────

/**
 * A game plays by the audio clock (games/sound.ts Clock), so stopping that clock stops all of it at
 * once, his record's sound, the beat, the count, and it goes on from the same place. Anything that
 * starts the sound again (a hit, a tap) ends the pause too: `statechange` says so (syncStudio).
 */
let gamePaused = false;
function pauseGame(on: boolean): void {
  if (on === gamePaused) return;
  gamePaused = on;
  padLights.pause(on);
  document.querySelector(".takeover[data-open]")?.toggleAttribute("data-paused", on);
  if (on) void engine?.ctx.suspend(); else void engine?.ctx.resume();
}
/** A key of the game's own (games.ts Running.key): true when it took it. */
export const gameKey = (k: string): boolean => (!gamePaused && game?.run?.key?.(k)) || false;
/** A key for a game that has the whole keyboard: true when nobody else is to see it. */
export const gameOwnKey = (e: KeyboardEvent): boolean => game?.run?.own?.(e) ?? false;
/** Space: the game waits, or goes on. */
export function toggleGamePause(): void { if (game?.run) pauseGame(!gamePaused); }

// ── the microphone in every mode (openMic.ts) ────────────────────────

let live: OpenMic | null = null;
/** It was on when a game that listens took the microphone: on again when that game is over. */
let liveBack = false;
const micFns = new Set<() => void>();
const micChanged = () => { for (const fn of micFns) fn(); };
/** Hear when it goes on, off, changes voice, or changes hands. */
export function onMic(fn: () => void): void { micFns.add(fn); }
/** Whether a record or a film sounds in the room now: the page knows (main.ts). */
let roomPlays: () => boolean = () => false;
export function setRoomPlays(fn: () => boolean): void { roomPlays = fn; }

export function micState(): MicState {
  return {
    here: micDevice !== null && !listening.on && !micLent, on: live?.on ?? false, voice: live?.voice ?? "mus",
    hears: live?.hears ?? false, level: live?.level ?? 0, held: live?.held ?? 1, sleepy: live?.sleepy ?? false,
  };
}
function mike(): OpenMic | null {
  const e = engine;
  if (!e || !micDevice || listening.on || micLent) return null;
  return (live ??= new OpenMic({
    ctx: e.ctx, out: e.gameIn,
    stream: () => {
      const mic = micDevice;
      return mic ? navigator.mediaDevices.getUserMedia(micConstraints(mic.deviceId)) : Promise.reject(new Error("unplugged"));
    },
    level: () => voiceLevel(volumeGain(volume.level, 0, volume.ceiling), volumeGain(volume.ceiling, 0, volume.ceiling)),
    playing: () => roomPlays() || game !== null,
    changed: micChanged,
    dry: (x, bar) => mine?.hear(x, bar),
  }));
}
/** M, ●, or its picture. */
export function toggleMic(): void { const m = mike(); if (!m) return; if (m.on) m.stop(); else void m.start(); }
/** N: the next creature; it turns the microphone on if it is off. */
export function nextMicVoice(): void { const m = mike(); if (!m) return; if (m.on) m.set(nextVoice(m.voice)); else void m.start(); }
/** Off, and not coming back by itself. */
export function stopMic(): void { liveBack = false; live?.stop(); }
/** The music in the room began, ended or changed. */
export function micRoomChanged(): void { live?.roomChanged(); }
function micKnob(ev: StudioEvent): void {
  const m = live;
  if (!m?.on || ev.kind !== "knob") return;
  if ("value" in ev) m.set(voiceOnKnob(ev.value));
}
/** A game that listened is over: his microphone is his again, once its last tail has gone. */
function giveMicBack(): void {
  micLent = false;
  micChanged();
  if (!liveBack) return;
  liveBack = false;
  setTimeout(() => { if (!listening.on && !micLent) void mike()?.start(false); }, 400);
}

function setDevices(d: Partial<Devices>): void {
  devices = { ...devices, ...d };
  // A game whose instrument was pulled out stops; the others carry on.
  if (game && !GAMES.find((x) => x.id === game!.id)!.needs(devices)) stopGame();
  gamesChanged();
}

/** What the parent configured for the studio's hardware (settings `studioMic`, `studioKnobs`). */
export interface StudioConfig {
  /** Part of the microphone's name; empty takes the plugged-in one, never the laptop's own. */
  mic: string;
  /** Each knob's encoding, knob 1 first (midi.ts `KnobMode`); anything else is absolute. */
  knobs: readonly unknown[];
  /** The newest sound sets the parent has switched on (samples.ts ASKED_FOR). */
  sets: readonly string[];
}
let config: StudioConfig = { mic: "", knobs: [], sets: [] };

/**
 * A microphone game is offered only while THE studio's microphone is plugged in — not while
 * any input exists: the laptop has one of its own, switched off at the mixer, that would only
 * ever hear silence.
 */
let listInputs: (() => Promise<readonly InputDevice[]>) | null = null;
const checkMic = () => {
  const media = navigator.mediaDevices;
  if (!media?.enumerateDevices || !media.getUserMedia) return;
  // Names first (mic.ts, inputLister): without them the studio's microphone cannot be told
  // from the laptop's own. One lister for the page, so the microphone is asked for once.
  listInputs ??= inputLister({
    enumerateDevices: () => media.enumerateDevices(),
    getUserMedia: (c) => media.getUserMedia(c),
  });
  void listInputs().then((list) => {
    if (!engine) return;
    micLabels = list.filter((d) => d.kind === "audioinput" && d.label).map((d) => d.label);
    micDevice = pickMic(list, config.mic);
    if (!micDevice) stopMic();
    micChanged();
    offerMine(engine);
    setDevices({ mic: micDevice !== null });
    monitor?.soon();
  }).catch(() => {});
};

// ── the parent's monitor (monitor.ts, /admin → Oppsett → Studio) ─────

let monitor: MonitorClient | null = null;
let cables: MidiDevice[] = [];

const monitorFacts = (): MonitorFacts => {
  const c = engine?.ctx;
  return {
    devices: cables.map((d) => ({ id: d.id, name: d.name, port: d.port ?? "", role: roleOf(d.name) })),
    mics: micLabels,
    mic: micDevice?.label ?? null,
    audio: c ? { baseLatency: c.baseLatency ?? null, outputLatency: c.outputLatency ?? null, sampleRate: c.sampleRate } : null,
  };
};

/**
 * What the browser believes its own latency is, once, a moment after the studio starts
 * (`outputLatency` is 0 until audio has run). Research note 15 §1: log it, but trust the
 * acoustic measurement. /admin's monitor shows the same numbers live.
 */
function logLatency(e: StudioEngine): void {
  setTimeout(() => {
    if (engine !== e) return;
    const ms = (s: number | undefined) => (typeof s === "number" ? `${(s * 1000).toFixed(1)} ms` : "unknown");
    console.info(`[studio] audio latency as the browser reports it: base ${ms(e.ctx.baseLatency)}, output ${ms(e.ctx.outputLatency)}, at ${e.ctx.sampleRate} Hz`);
  }, 3000);
}

// ── Premiere (research/14 #9): his loop, left playing, gets announced, now and then ──

let premiereOn = false;
let premiereTimer: ReturnType<typeof setInterval> | null = null;
let premiered = false;

/** The parent's switch for "Premiere". The server also keeps it from coming twice in a row. */
export function setPremiere(on: boolean): void {
  premiereOn = on;
}

function watchPremiere(): void {
  if (premiereTimer) return;
  premiereTimer = setInterval(() => {
    const left = maker?.loopLeftFor() ?? -1;
    if (left < 0) { premiered = false; return; }
    // He built a loop and stepped back to listen: once per loop, unannounced.
    if (premiereOn && !premiered && left > 12) {
      premiered = true;
      post("/api/studio/premiere", {});
    }
  }, 2000);
}

/** An event from the studio screen itself: a pad tapped on screen. Nothing when the studio is off. */
export function studioInput(ev: StudioEvent): void {
  handle(ev);
}

/** Off the kiosk a context made before a tap starts suspended; any tap wakes it. */
const wake = () => { if (!gamePaused) engine?.wake(); };

/**
 * `hardware` is read when the studio is turned on. Settings reach a kiosk page when it loads,
 * so a change in /admin takes effect at the reload /admin offers.
 */
export function syncStudio(on: boolean, hardware?: StudioConfig): void {
  if (on === (engine !== null)) return;
  if (on) {
    config = hardware ?? { mic: "", knobs: [], sets: [] };
    try {
      engine = new StudioEngine();
      engine.setVolume(volume.level, volume.mix, volume.ceiling);
    } catch (e) {
      // No Web Audio: no studio, and no error on screen.
      console.warn(`[studio] no audio: ${(e as Error).message}`);
      return;
    }
    const e = engine;
    e.ctx.addEventListener("statechange", () => { if (engine === e && e.ctx.state === "running") pauseGame(false); });
    kitSlots = [[], [], []];
    wantKits = [null, null, null];
    // The kits he had on the banks last time (fail-soft: none known, each bank's first).
    const kitsKnown = loadState("kits").then((v) => {
      const banks = (v as { banks?: unknown } | null)?.banks;
      if (engine !== e || !Array.isArray(banks)) return;
      wantKits = [0, 1, 2].map((b) => (typeof banks[b] === "string" && (banks[b] as string).length <= 40 ? banks[b] as string : null)) as typeof wantKits;
      restoreKits(e);
    });
    const kitsLoaded = loadSamples(e.ctx, (s) => {
      if (engine !== e) return;          // turned off (or on again) while loading
      if ("piano" in s) { e.setKeys(s.piano); return; }
      kitSlots[s.bank][s.slot] = s.kit;
      if (s.slot === 0) e.setKit(s.bank, s.kit);
      restoreKits(e);
      kitsChanged();
    }, config.sets);
    const makerReady = createMaker(e, { hold: (on) => (on ? againHold.start() : againHold.stop()) }).then((m) => {
      if (engine !== e) { m.stop(); return; }
      maker = m;
      m.onEcho((ev) => { for (const fn of echoListeners) fn(ev); });
      for (const fn of makerFns) fn(m);
      return m.ready;
    }).catch((err) => console.warn(`[studio] no maker: ${(err as Error).message}`));
    mine = createMine({
      engine: e, mic: () => live?.on ?? false, shut: (on) => live?.shut(on), ask: askForMic, changed: mineChanged,
      lit: (bank, index) => { for (const fn of echoListeners) fn({ kind: "pad", bank, index, velocity: 0.85 }); },
    });
    const mineKnown = mine.ready.then(() => { if (engine === e) offerMine(e); });
    // Every kit in and his chop on bank 2: the last putting back, then the banks are his alone.
    void Promise.allSettled([kitsKnown, kitsLoaded, makerReady, mineKnown]).then(() => {
      if (engine !== e) return;
      restoreKits(e);
      wantKits = [null, null, null];
    });
    reporter = new ActivityReporter({ send: report, held: () => e.held });
    monitor = createMonitorClient({
      post: async (body) => {
        const r = await fetch("/api/studio/monitor", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
        if (!r.ok) { drop(r); return null; }
        return (await r.json()) as { monitor?: boolean };
      },
      facts: monitorFacts,
    });
    conn = studioConnection({
      onEvent: handle,
      onDevices: (d) => setDevices(d),
      onDeviceList: (list) => { cables = list; monitor?.soon(); },
      onRaw: (m, from) => monitor?.raw(m, from),
      onBank: (bank) => { padLights.padBank = bank; game?.run?.bank?.(bank); for (const fn of padBankFns) fn(bank); },
      map: withKnobModes(PAD_MAP, config.knobs),
    });
    monitor.start();
    logLatency(e);
    checkMic();
    navigator.mediaDevices?.addEventListener?.("devicechange", checkMic);
    watchPremiere();
    conn.start();
    padLights.connect((colours) => conn?.pads(colours));
    setExtraSource((bands, wave) => e.readBands(bands, wave));
    addEventListener("pointerdown", wake, { capture: true, passive: true });
    addEventListener("pagehide", flushKits);
  } else {
    removeEventListener("pointerdown", wake, { capture: true });
    removeEventListener("pagehide", flushKits);
    setExtraSource(null);
    // Stopping the connection lets go of every held key, through `handle`, so the screen's
    // held keys are released too; the engine is still there to hear it.
    stopGame();
    stopMic();
    live = null;
    // A game ends its own claims; these only make sure no claim outlives the studio.
    recordHold.stop();
    listening.stop();
    againHold.stop();
    navigator.mediaDevices?.removeEventListener?.("devicechange", checkMic);
    if (premiereTimer) { clearInterval(premiereTimer); premiereTimer = null; }
    padLights.connect(null);
    conn?.stop();
    monitor?.stop();
    monitor = null;
    cables = [];
    micDevice = null;
    micChanged();
    micLabels = [];
    devices = { pads: false, keys: false, mic: false };
    mine?.stop();
    mine = null;
    mineChanged();
    maker?.stop();
    maker = null;
    for (const fn of makerFns) fn(null);
    reporter?.stop();
    kitSaver.flush();
    wantKits = [null, null, null];
    void engine?.close();
    conn = null;
    reporter = null;
    engine = null;
    kitSlots = [[], [], []];
    kitsChanged();
  }
}
