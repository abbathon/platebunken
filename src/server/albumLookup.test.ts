import assert from "node:assert/strict";
import { test } from "node:test";
import { createAlbumLookup } from "./albumLookup.ts";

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
