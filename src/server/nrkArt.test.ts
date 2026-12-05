/**
 * NRK's brand pictures for NRK's stations (nrkArt.ts). The network is a fake: nothing here
 * reaches NRK.
 *
 *   node --test src/server/nrkArt.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CHANNEL_IDS, createNrkArt, nrkStation, posterUrl, psapiUrl, type NrkFetch } from "./nrkArt.ts";

test("MA's titles, as MA spells them, to NRK's channel and the tile's short name", () => {
  const cases: [string, string, string, string | null][] = [
    ["Nrk P1 Stor-Oslo", "p1_oslo_akershus", "P1", "Stor-Oslo"],
    ["NRK P1", "p1", "P1", null],
    ["NRK P2", "p2", "P2", null],
    ["NRK P3", "p3", "P3", null],
    ["NRK MP3", "mp3", "mP3", null],
    ["NRK mP3", "mp3", "mP3", null],
    ["NRK Klassisk Radio", "klassisk", "Klassisk", null],
    ["NRK Klassisk", "klassisk", "Klassisk", null],
    ["NRK Super", "nrksuper", "Super", null],
    ["nrk  super ", "nrksuper", "Super", null],
    ["NRK Alltid Nyheter", "alltid_nyheter", "Nyheter", null],
    ["NRK Nyheter", "alltid_nyheter", "Nyheter", null],
    ["NRK P1+", "p1pluss", "P1+", null],
    ["NRK Jazz", "jazz", "Jazz", null],
  ];
  for (const [title, id, name, region] of cases) {
    assert.deepEqual(nrkStation(title), { id, name, region }, title);
  }
});

test("a regional P1 without a channel of its own gets national P1's picture and keeps its region", () => {
  assert.deepEqual(nrkStation("NRK P1 Rogaland"), { id: "p1", name: "P1", region: "Rogaland" });
});

test("anything not NRK's, or an NRK station this file does not know, is null", () => {
  for (const t of ["P3", "Radio Norge", "NRK", "NRK P3 Urørt", "NRK P13", "Not NRK P3", ""]) {
    assert.equal(nrkStation(t), null, t);
  }
});

test("every channel id is one psapi answered (the table is the only source of ids)", () => {
  assert.deepEqual([...CHANNEL_IDS].sort(), [
    "alltid_nyheter", "folkemusikk", "jazz", "klassisk", "mp3", "nrksuper", "p1", "p1_oslo_akershus",
    "p1pluss", "p2", "p3", "p3musikk", "sapmi", "sport",
  ]);
});

const META = (images: unknown[]) => ({ preplay: { poster: { images } } });
const IMG = (w: number, host = "gfx.nrk.no") => ({ url: `https://${host}/img-${w}`, pixelWidth: w });

test("the poster: the 960 one, else the next wider, else the widest; only from gfx.nrk.no", () => {
  assert.equal(posterUrl(META([IMG(300), IMG(600), IMG(960), IMG(1920)])), "https://gfx.nrk.no/img-960");
  assert.equal(posterUrl(META([IMG(1920), IMG(300), IMG(1280)])), "https://gfx.nrk.no/img-1280");
  assert.equal(posterUrl(META([IMG(300), IMG(600)])), "https://gfx.nrk.no/img-600");
  assert.equal(posterUrl(META([IMG(960, "example.com"), IMG(300)])), "https://gfx.nrk.no/img-300");
  assert.equal(posterUrl(META([{ url: "http://gfx.nrk.no/x", pixelWidth: 960 }])), null, "never plain http");
  assert.equal(posterUrl({}), null);
  assert.equal(posterUrl(null), null);
});

/** A fake NRK: answers by URL, counts the asks, and can be taken away. */
function fakeNrk() {
  const state = { down: false, asks: [] as string[], poster: "https://gfx.nrk.no/p3-a", bytes: new Uint8Array([1, 2, 3]) };
  const net: NrkFetch = {
    async json(url) {
      state.asks.push(url);
      if (state.down) throw new Error("NRK away");
      return META([{ url: state.poster, pixelWidth: 960 }, { url: "https://gfx.nrk.no/small", pixelWidth: 300 }]);
    },
    async image(url) {
      state.asks.push(url);
      if (state.down) throw new Error("NRK away");
      return { bytes: state.bytes, type: "image/jpeg" };
    },
  };
  return { state, net };
}

test("a station's brand: fetched once, served from our origin, asked again only after a day", async () => {
  const { state, net } = fakeNrk();
  let now = 1_000_000;
  const art = createNrkArt({ fetch: net, clock: () => now, log: () => {} });
  const b = await art.brandFor("NRK P3");
  assert.ok(b);
  assert.match(b.art, /^\/nrkart\/p3\?v=[0-9a-f]{10}$/, "our own origin, never NRK's");
  assert.equal(b.name, "P3");
  assert.equal(b.region, undefined);
  assert.deepEqual(state.asks, [psapiUrl("p3"), "https://gfx.nrk.no/p3-a"], "the 960 poster");
  assert.deepEqual(art.image("p3")!.bytes, state.bytes);

  now += 23 * 3600_000;
  await art.brandFor("NRK P3");
  assert.equal(state.asks.length, 2, "not asked again within the day");

  now += 2 * 3600_000;
  state.poster = "https://gfx.nrk.no/p3-b";
  state.bytes = new Uint8Array([9, 9]);
  const old = await art.brandFor("NRK P3");
  assert.equal(old!.art, b.art, "a day old: the kept one is answered at once");
  await new Promise((r) => setImmediate(r));
  const fresh = await art.brandFor("NRK P3");
  assert.notEqual(fresh!.art, b.art, "and the new one after the background refresh, under a new version");
  assert.deepEqual(art.image("p3")!.bytes, new Uint8Array([9, 9]));
});

test("an unchanged poster is not downloaded again", async () => {
  const { state, net } = fakeNrk();
  let now = 0;
  const art = createNrkArt({ fetch: net, clock: () => now, log: () => {} });
  await art.brandFor("NRK P3");
  now += 25 * 3600_000;
  await art.brandFor("NRK P3");
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(state.asks, [psapiUrl("p3"), "https://gfx.nrk.no/p3-a", psapiUrl("p3")]);
});

test("NRK away: the last good picture stays; with none ever kept, no brand (MA's picture shows)", async () => {
  const { state, net } = fakeNrk();
  let now = 0;
  const art = createNrkArt({ fetch: net, clock: () => now, log: () => {} });
  state.down = true;
  assert.equal(await art.brandFor("NRK P2"), null, "nothing ever kept");
  const asked = state.asks.length;
  assert.equal(await art.brandFor("NRK P2"), null);
  assert.equal(state.asks.length, asked, "a failure is not asked again on every request");

  state.down = false;
  now += 31 * 60_000;
  assert.ok(await art.brandFor("NRK P2"), "asked again after the retry gap, and kept");

  state.down = true;
  now += 25 * 3600_000;
  const kept = await art.brandFor("NRK P2");
  await new Promise((r) => setImmediate(r));
  assert.ok(kept);
  assert.ok(await art.brandFor("NRK P2"), "still kept after the failed refresh");
  assert.ok(art.image("p2"));
});

test("not NRK's: no brand and no ask", async () => {
  const { state, net } = fakeNrk();
  const art = createNrkArt({ fetch: net, log: () => {} });
  assert.equal(await art.brandFor("Station One"), null);
  assert.deepEqual(state.asks, []);
});

test("something that is not a picture is never kept", async () => {
  const { state, net } = fakeNrk();
  const art = createNrkArt({ fetch: { json: net.json, image: async () => ({ bytes: new Uint8Array([1]), type: "text/html" }) }, log: () => {} });
  assert.equal(await art.brandFor("NRK P3"), null);
  assert.equal(art.image("p3"), null);
  assert.equal(state.asks.length, 1);
});

test("asks for the same station at once share one request", async () => {
  const { state, net } = fakeNrk();
  const art = createNrkArt({ fetch: net, log: () => {} });
  const [a, b] = await Promise.all([art.brandFor("NRK Super"), art.brandFor("nrk super")]);
  assert.deepEqual(a, b);
  assert.equal(state.asks.length, 2, "one psapi ask and one download");
});

test("peek never asks NRK; image serves only known channel ids", async () => {
  const { state, net } = fakeNrk();
  const art = createNrkArt({ fetch: net, log: () => {} });
  assert.equal(art.peek("NRK P3"), null);
  assert.deepEqual(state.asks, []);
  await art.brandFor("NRK P3");
  assert.equal(art.peek("NRK P3")!.name, "P3");
  assert.equal(art.image("../p3"), null);
  assert.equal(art.image("nope"), null);
});

test("kept in the data dir: a restart serves the picture without asking NRK", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "platebunken-nrk-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const { state, net } = fakeNrk();
  let now = 5_000;
  const first = createNrkArt({ fetch: net, dir, clock: () => now, log: () => {} });
  const b = await first.brandFor("Nrk P1 Stor-Oslo");
  assert.equal(b!.region, "Stor-Oslo");
  assert.equal(b!.name, "P1");

  state.down = true;
  const asked = state.asks.length;
  now += 3600_000;
  const second = createNrkArt({ fetch: net, dir, clock: () => now, log: () => {} });
  assert.deepEqual(second.peek("Nrk P1 Stor-Oslo"), b, "peek reads the kept file too");
  assert.deepEqual(await second.brandFor("Nrk P1 Stor-Oslo"), b);
  assert.equal(state.asks.length, asked, "within the day: not asked");

  writeFileSync(join(dir, "p2.json"), "not json");
  assert.equal(second.image("p2"), null, "a broken file is no picture, not an error");
});

test("Super's tile is told where its face is; the others use the picture's middle", async () => {
  const { net } = fakeNrk();
  const art = createNrkArt({ fetch: net, log: () => {} });
  assert.equal((await art.brandFor("NRK Super"))!.focus, "93% 50%");
  assert.equal((await art.brandFor("NRK P3"))!.focus, undefined);
});
