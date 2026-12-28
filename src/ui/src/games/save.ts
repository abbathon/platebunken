/**
 * A child's place in a game, packed for the server (`game_save`): the console's whole memory at one
 * moment, and what the cartridge's own battery holds, in one gzip. The server never opens it.
 */
export interface Place { state: Uint8Array | null; battery: Uint8Array | null }

/**
 * Which emulator made it, down to its bytes. A state is a dump of one build's memory: another build
 * must never be given it, and the core itself does not say no.
 */
export function coreId(core: string, pack: Uint8Array): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < pack.length; i++) h = Math.imul(h ^ pack[i]!, 0x01000193);
  return `${core}-${(h >>> 0).toString(16).padStart(8, "0")}`;
}

const through = async (d: Uint8Array, s: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([d as Uint8Array<ArrayBuffer>]).stream().pipeThrough(s)).arrayBuffer());

/** The state's length first, then the state, then the battery. */
export async function packPlace(p: Place): Promise<Uint8Array> {
  const state = p.state ?? new Uint8Array(), battery = p.battery ?? new Uint8Array();
  const all = new Uint8Array(4 + state.length + battery.length);
  new DataView(all.buffer).setUint32(0, state.length);
  all.set(state, 4); all.set(battery, 4 + state.length);
  return through(all, new CompressionStream("gzip"));
}

/** Null when it is not one of ours: the game then starts from the beginning. */
export async function openPlace(packed: Uint8Array): Promise<Place | null> {
  try {
    const all = await through(packed, new DecompressionStream("gzip"));
    const n = new DataView(all.buffer).getUint32(0);
    if (4 + n > all.length) return null;
    return { state: n ? all.slice(4, 4 + n) : null, battery: all.length > 4 + n ? all.slice(4 + n) : null };
  } catch { return null; }
}

/** How many times his place is asked for before the start gives up. */
const TRIES = 3;

/**
 * Where he was, if this very emulator made it; null when he is nowhere yet. A place that cannot be
 * fetched is not the same as no place: the game would begin from the beginning and be kept over the
 * real one two minutes later. So it is asked for again, and then this throws, and the game sleeps.
 */
export async function placeOf(url: string, made: string, deps: { get: (url: string) => Promise<Response>; wait: (ms: number) => Promise<unknown> }): Promise<Place | null> {
  for (let n = 1; ; n++) {
    try {
      const r = await deps.get(url);
      const d = new Uint8Array(await r.arrayBuffer());
      if (r.status === 204) return null;
      if (r.status !== 200) throw new Error(`${url} ${r.status}`);
      const place = await openPlace(d);
      if (place && r.headers.get("x-core") !== made) place.state = null;     // the battery any core can read
      return place;
    } catch (e) {
      if (n >= TRIES) throw e;
      await deps.wait(n * 1000);
    }
  }
}
