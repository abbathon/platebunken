/**
 * One old console, running in our own page (PROTOTYPE; the page around it is play.ts).
 *
 * The console itself is a libretro core built for the browser by the EmulatorJS project: one script
 * and one wasm file in a package. It is GPL (some cores forbid commercial use), so **none of it is in
 * this repository**. The server hands the packages through from the family's own RomM, which carries
 * them (src/server/romm.ts), and this file only calls the functions a package has.
 *
 * EmulatorJS's own page, with its menus, keys, English and settings, is not used: a child gets a game
 * and the way home, nothing else. What the core is given from here:
 *
 *   - **Buttons** by `press`, never the keyboard: the core's own keys (its menu, its quit) are off, so
 *     Esc and Space stay ours.
 *   - **Sound** through one volume of ours (`throughOurVolume`), which is there before the core makes
 *     its first sound and starts at nothing. Whatever a core does with its sources, it can't get past it.
 *   - **Memory** only while the page is open. What is to be kept is taken out (`state`, `battery`) and
 *     goes to the server.
 */

/** The buttons a core knows, by libretro's numbers (its pad is laid out as a Super Nintendo's). */
export const B = 0, Y = 1, SELECT = 2, START = 3, UP = 4, DOWN = 5, LEFT = 6, RIGHT = 7, A = 8, X = 9, L = 10, R = 11, L2 = 12, R2 = 13;
/** The sticks, as pairs: 0 to 0x7fff each way. */
export const STICK_RIGHT = 16, STICK_LEFT = 17, STICK_DOWN = 18, STICK_UP = 19, C_RIGHT = 20, C_LEFT = 21, C_DOWN = 22, C_UP = 23;

export interface Package { js: Uint8Array; wasm: Uint8Array; saveExt: string | null }

interface Fs {
  mkdir(p: string): void; writeFile(p: string, d: Uint8Array | string): void; readFile(p: string): Uint8Array;
  unlink(p: string): void; analyzePath(p: string): { exists: boolean };
}
interface Runtime {
  FS: Fs; HEAPU8: Uint8Array;
  cwrap(name: string, returns: string | null, takes: string[]): (...a: (number | string)[]) => unknown;
  callMain(args: string[]): void; resumeMainLoop(): void; abort(): void;
}
declare global { interface Window { EJS_Runtime?: (o: object) => Promise<Runtime> } }

export interface Core {
  /** `value` 1 or 0 for a button, 0 to 0x7fff for a stick. Player 0 is the first. */
  press(player: number, button: number, value: number): void;
  pause(on: boolean): void;
  /** Pictures drawn since it started: stands still when the core does. */
  frames(): number;
  /** Where he is, to the frame; null when the core can't say. */
  state(): Uint8Array | null;
  /** Back to a `state`. The core does not say whether it took it: give it only what the very same core made. */
  restore(state: Uint8Array): void;
  /** What the cartridge's own battery holds, for the games that have one. */
  battery(): Uint8Array | null;
  /** The console's own reset: the game from the beginning, the battery kept. */
  again(): void;
  close(): void;
}

/** Every sound this page makes, from the first one, through one volume. Call it before a core starts. */
export function throughOurVolume(): { set(gain: number): void; resume(): void; suspend(): void } {
  const Real = window.AudioContext;
  const made: { ctx: AudioContext; out: GainNode }[] = [];
  let gain = 0;
  window.AudioContext = class extends Real {
    constructor(o?: AudioContextOptions) {
      super(o);
      const out = this.createGain();
      out.gain.value = gain;
      out.connect(this.destination);
      Object.defineProperty(this, "destination", { value: out });
      made.push({ ctx: this, out });
    }
  };
  return {
    set(g) { gain = g; for (const m of made) m.out.gain.setTargetAtTime(g, m.ctx.currentTime, 0.03); },
    resume() { for (const m of made) void m.ctx.resume(); },
    suspend() { for (const m of made) void m.ctx.suspend(); },
  };
}

/**
 * A core asks for the screen to stay on, for as long as it runs. That is ours to decide (play.ts: until
 * nobody has pressed anything for a while), so it is told yes and gets nothing. Returns the real one.
 */
export function keepTheScreenOurs(): WakeLock | undefined {
  const real = navigator.wakeLock as WakeLock | undefined;
  const none = Object.assign(new EventTarget(), { released: false, type: "screen", onrelease: null, release: async () => {} });
  Object.defineProperty(navigator, "wakeLock", { value: { request: async () => none }, configurable: true });
  return real;
}

/** Opens a package (7z) in the unpacker that comes with it, in a worker. */
export function unpack(bytes: Uint8Array, unpacker: string): Promise<Package> {
  return new Promise((resolve, reject) => {
    const w = new Worker(unpacker), files = new Map<string, Uint8Array>();
    const end = (f: () => void) => { w.terminate(); f(); };
    w.onerror = () => end(() => reject(new Error("the unpacker failed")));
    w.onmessage = ({ data: m }: MessageEvent<{ t: number; file?: string; data?: Uint8Array } | null>) => {
      if (m?.t === 2 && m.file && m.data) files.set(m.file, m.data);
      if (m?.t !== 1) return;
      const of = (end: string) => [...files].find(([n]) => n.endsWith(end) && !n.endsWith(".worker.js"))?.[1];
      const js = of(".js"), wasm = of(".wasm");
      let save: unknown = "srm";
      try { save = (JSON.parse(new TextDecoder().decode(of("core.json"))) as { save?: unknown }).save; } catch { /* the usual one */ }
      end(() => js && wasm ? resolve({ js, wasm, saveExt: save === false ? null : typeof save === "string" ? save : "srm" }) : reject(new Error("not a core")));
    };
    w.postMessage(bytes);
  });
}

const CONFIG = [
  'savefile_directory = "/data/saves"', "block_sram_overwrite = false", "video_vsync = true", "video_smooth = false",
  "audio_latency = 64", "video_gpu_screenshot = false", "video_font_enable = false", "menu_enable_widgets = false",
  // It asks for the browser's pads itself otherwise, and every press would count twice.
  'input_joypad_driver = "null"', "pause_nonactive = false",
  // Its own menu (English, with settings and an updater) comes up when a game can't be read, and by some buttons held together. Never.
  'menu_driver = "null"', 'input_menu_toggle_gamepad_combo = "0"', 'input_quit_gamepad_combo = "0"',
].join("\n") + "\n";

function write(fs: Fs, path: string, data: Uint8Array | string): void {
  let at = "";
  for (const d of path.split("/").slice(1, -1)) { at += `/${d}`; try { fs.mkdir(at); } catch { /* there already */ } }
  fs.writeFile(path, data);
}

/** A core that has not taken the game by now has not taken it. */
const TAKES_MS = 4000;

/** Starts a core with a game in it, drawing on `canvas`. Resolves when the game runs, and fails when the core can't read it. One per page: a core never lets go of all it took. */
export async function startCore(o: {
  pack: Package; rom: Uint8Array; ext: string; canvas: HTMLCanvasElement; options?: Readonly<Record<string, string>>;
  battery?: Uint8Array | null;
}): Promise<Core> {
  const { pack, canvas } = o;
  const url = (d: Uint8Array, type: string) => URL.createObjectURL(new Blob([d as Uint8Array<ArrayBuffer>], { type }));
  await new Promise<void>((ok, no) => {
    const s = document.createElement("script");
    s.src = url(pack.js, "application/javascript"); s.onload = () => ok(); s.onerror = () => no(new Error("the core's script"));
    document.head.append(s);
  });
  if (!window.EJS_Runtime) throw new Error("not a core");
  const callbacks: { setupCoreSettingFile?: (path: string) => void } = {};
  const rt = await window.EJS_Runtime({
    noInitialRun: true, arguments: [], preRun: [], postRun: [], canvas, parent: canvas.parentElement, callbacks,
    print() {}, printErr() {}, totalDependencies: 0,
    locateFile: (f: string) => f.endsWith(".wasm") ? url(pack.wasm, "application/wasm") : f,
    getSavExt: () => `.${pack.saveExt ?? "srm"}`,
  });
  const fn = <T>(name: string, returns: string | null = null, takes: string[] = []) => rt.cwrap(name, returns, takes) as (...a: (number | string)[]) => T;
  const input = fn<void>("simulate_input", null, ["number", "number", "number"]);
  const loop = fn<void>("toggleMainLoop", null, ["number"]);
  const frames = fn<number>("get_current_frame_count", "number");
  const info = fn<string>("save_state_info", "string");
  const load = fn<number>("load_state", "number", ["string", "number"]);
  const canSave = fn<number>("supports_states", "number");
  const savePath = fn<string>("save_file_path", "string");
  const flush = fn<void>("cmd_savefiles");
  const refresh = fn<void>("refresh_save_files");
  const restart = fn<void>("system_restart");
  const keys = fn<void>("ejs_set_keyboard_enabled", null, ["number"]);

  write(rt.FS, "/home/web_user/.config/retroarch/retroarch.cfg", CONFIG);
  callbacks.setupCoreSettingFile = (path) => write(rt.FS, path, Object.entries(o.options ?? {}).map(([k, v]) => `${k} = "${v}"\n`).join(""));
  write(rt.FS, `/game.${o.ext}`, o.rom);
  rt.callMain([`/game.${o.ext}`]);
  rt.resumeMainLoop();
  keys(0);
  // A file it can't read is no error to it: it runs on, with nothing in it. With a game in it, it has a state.
  for (const end = performance.now() + TAKES_MS; !canSave() || info().split("|")[2] !== "1";) {
    if (performance.now() > end) { loop(0); throw new Error("the core did not take the game"); }
    await new Promise((r) => setTimeout(r, 50));
  }
  if (o.battery) {
    try { write(rt.FS, savePath(), o.battery); refresh(); restart(); } catch { /* it starts without */ }
  }
  let paused = false;
  return {
    press: (player, button, value) => input(player, button, value),
    pause(on) { if (on !== paused) loop((paused = on) ? 0 : 1); },
    frames: () => frames(),
    state() {
      if (!canSave()) return null;
      const [size, at, ok] = info().split("|");
      return ok === "1" ? rt.HEAPU8.slice(Number(at), Number(at) + Number(size)) : null;
    },
    restore(s) { rt.FS.writeFile("/game.state", s); load("game.state", 0); },
    battery() {
      if (!pack.saveExt) return null;
      flush();
      const p = savePath();
      return rt.FS.analyzePath(p).exists ? rt.FS.readFile(p) : null;
    },
    again: () => restart(),
    close() { loop(0); try { rt.abort(); } catch { /* it ends by throwing */ } },
  };
}
