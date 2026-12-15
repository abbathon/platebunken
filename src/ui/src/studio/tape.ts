/** The kiosk's tape: the last seconds the laptop played, from platebunken-vis.py on loopback. */
const TAPE_URL = "ws://127.0.0.1:8786";
const TAPE_TIMEOUT_MS = 4000;

/** The record's last seconds, from the visualiser feed's tape (platebunken-vis.py). */
export function fetchTape(): Promise<ArrayBuffer | null> {
  return new Promise((resolve) => {
    let ws: WebSocket;
    try { ws = new WebSocket(TAPE_URL); } catch { resolve(null); return; }
    ws.binaryType = "arraybuffer";
    const done = (v: ArrayBuffer | null) => { clearTimeout(timer); try { ws.close(); } catch { /* gone */ } resolve(v); };
    const timer = setTimeout(() => done(null), TAPE_TIMEOUT_MS);
    ws.onopen = () => ws.send("tape");
    // The feed also sends spectrum frames (first byte 0 or 1); the tape's first byte is "T".
    ws.onmessage = (e) => {
      if (e.data instanceof ArrayBuffer && new Uint8Array(e.data)[0] === 0x54) done(e.data);
    };
    ws.onerror = () => done(null);
  });
}
