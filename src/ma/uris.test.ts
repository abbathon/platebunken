import { test } from "node:test";
import assert from "node:assert/strict";
import { alignAlbumUris, domainUri } from "./uris.ts";

test("one album written two ways is one album: songs take their looked-up album's uri", () => {
  assert.equal(domainUri("qobuz--s7dwSf7S://album/7"), "qobuz://album/7");
  assert.equal(domainUri("library://playlist/1"), "library://playlist/1");
  const t = (album: string) => ({ item_id: "1", uri: "builtin://track/qobuz://track/1", name: "S", album: { item_id: "7", name: "A", uri: album } }) as never;
  const albums = [{ uri: "qobuz--s7dwSf7S://album/7" }] as never;
  assert.equal(alignAlbumUris([t("qobuz://album/7")], albums)[0].album!.uri, "qobuz--s7dwSf7S://album/7");
  assert.equal(alignAlbumUris([t("qobuz://album/8")], albums)[0].album!.uri, "qobuz://album/8", "another album is left as it is");
});
