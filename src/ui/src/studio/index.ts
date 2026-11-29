/**
 * The studio, switched on and off by the parent's setting (`studioEnabled`, default off).
 *
 * Off — the default — means none of this exists: no AudioContext, no socket to the MIDI
 * helper, no listener. The record player he uses today is exactly what it was.
 *
 * On, it plays what the pads and the keyboard send, tells the server when he starts and stops
 * playing (for duck/pause), and lends the visualiser what it plays. It adds nothing to the
 * screen: the studio's own screen is not designed yet (three prototype variants are pending),
 * so for now the instruments simply sound, over whatever view is up. Pads never control
 * Platebunken (plan §1).
 */
import { StudioEngine } from "./engine.ts";
import { studioConnection, type StudioConnection } from "./connection.ts";
import { ActivityReporter } from "./activity.ts";
import { setExtraSource } from "../visualiser.ts";

let engine: StudioEngine | null = null;
let conn: StudioConnection | null = null;
let reporter: ActivityReporter | null = null;

/** Fire and forget, like every speaker call: the child never waits on the server. */
function report(playing: boolean): void {
  void fetch("/api/studio/activity", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ playing }),
    // So the last "idle" still goes out when the page is being torn down.
    keepalive: true,
  }).catch(() => {});
}

/** Off the kiosk a context made before a tap starts suspended; any tap wakes it. */
const wake = () => engine?.wake();

export function syncStudio(on: boolean): void {
  if (on === (engine !== null)) return;
  if (on) {
    try {
      engine = new StudioEngine();
    } catch (e) {
      // No Web Audio: no studio, and no error on screen.
      console.warn(`[studio] no audio: ${(e as Error).message}`);
      return;
    }
    const e = engine;
    reporter = new ActivityReporter({ send: report, held: () => e.held });
    const r = reporter;
    conn = studioConnection({
      onEvent: (ev) => {
        e.play(ev);
        if (ev.kind === "pad" || (ev.kind === "key" && ev.on)) r.played();
      },
    });
    conn.start();
    setExtraSource((bands, wave) => e.readBands(bands, wave));
    addEventListener("pointerdown", wake, { capture: true, passive: true });
  } else {
    removeEventListener("pointerdown", wake, { capture: true });
    setExtraSource(null);
    conn?.stop();
    reporter?.stop();
    void engine?.close();
    conn = null;
    reporter = null;
    engine = null;
  }
}
