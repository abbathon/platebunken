import assert from "node:assert/strict";
import { test } from "node:test";
import { MassCommandError } from "../ma/client.ts";
import { MaTrouble, createAlbumLookup } from "./albumLookup.ts";

const client = (answer: (uri: string) => unknown) => ({
  calls: 0,
  async command<T>(_cmd: string, args: { uri: string }): Promise<T> { this.calls++; return answer(args.uri) as T; },
});

test("a domain uri the store keeps finds MA's instance-qualified answer (records pinned before instances)", async () => {
  const c = client(() => ({ uri: "qobuz--abc://album/7", name: "X" }));
  const l = createAlbumLookup();
  const a = await l.get(c, "qobuz://album/7");
  assert.equal(a?.uri, "qobuz--abc://album/7");
  assert.equal(l.peek("qobuz://album/7")?.uri, "qobuz--abc://album/7");
});

test("a different album in the answer is still a miss", async () => {
  const c = client(() => ({ uri: "qobuz--abc://album/8", name: "Y" }));
  assert.equal(await createAlbumLookup().get(c, "qobuz://album/7"), null);
});

test("an exact match still works", async () => {
  const c = client((u) => ({ uri: u, name: "Z" }));
  assert.equal((await createAlbumLookup().get(c, "qobuz--abc://album/9"))?.uri, "qobuz--abc://album/9");
});

test("a catalogue that will not answer just now is not a record nobody knows: nothing is kept, and the next ask asks", async () => {
  let busy = true;
  const c = client((u) => { if (busy) throw new MassCommandError("Too many requests", "17"); return { uri: u, name: "X" }; });
  const l = createAlbumLookup();
  await assert.rejects(l.get(c, "qobuz://album/7"), MaTrouble);
  assert.equal(l.peek("qobuz://album/7"), undefined);
  busy = false;
  assert.equal((await l.get(c, "qobuz://album/7"))?.name, "X");
});

test("a record MA does not know is kept as unknown, and so is one that fails every time", async () => {
  const gone = client(() => { throw new MassCommandError("no such album", "2"); });
  const l = createAlbumLookup();
  assert.equal(await l.get(gone, "qobuz://album/7"), null);
  assert.equal(l.peek("qobuz://album/7"), null);
  // One bad record must not hold its whole row back for good.
  const bad = client(() => { throw new MassCommandError("'NoneType' object is not subscriptable", "999"); });
  await assert.rejects(l.get(bad, "qobuz://album/8"), MaTrouble);
  await assert.rejects(l.get(bad, "qobuz://album/8"), MaTrouble);
  assert.equal(await l.get(bad, "qobuz://album/8"), null);
  assert.equal(l.peek("qobuz://album/8"), null);
});
