/**
 * Tone.js on the engine's own AudioContext (maker.ts, research/13).
 *
 * Importing Tone already makes a context: its index runs getContext() for the deprecated
 * Transport/Destination exports, which builds a real AudioContext and a ticker. Setting the
 * engine's context in its place does not dispose that one unless asked, so it would run, an
 * idle output stream on the kiosk, for as long as the page lives. The first adoption disposes
 * it. Later ones do not dispose anything: the global is then the previous maker's context,
 * which that maker's stop() has already disposed.
 */
export interface ToneGlobals<Raw, Ctx> {
  setContext(context: Raw, disposeOld?: boolean): void;
  getContext(): Ctx;
}

export function toneAdopter() {
  let first = true;
  return <Raw, Ctx>(tone: ToneGlobals<Raw, Ctx>, raw: Raw): Ctx => {
    tone.setContext(raw, first);
    first = false;
    return tone.getContext();
  };
}
