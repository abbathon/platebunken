/**
 * Our own chart playlists (chartLists.ts): Apple's list, matched in MA, kept in MA's library.
 *
 *   node --test src/server/chartLists.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../store/db.ts";
import { bareTitle, CHART_EVERY_MS, CHART_LISTS, CHART_RETRY_MS, chartStates, createChartLists, fetchFeed, fold, pickTrack } from "./chartLists.ts";

const feed = (songs: [string, string, boolean?][]) => ({
  feed: { results: songs.map(([artistName, name, explicit]) => ({ artistName, name, ...(explicit ? { contentAdvisoryRating: "Explict" } : {}) })) },
});
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

test("titles and names are compared without case, accents, punctuation or what versions add", () => {
  assert.equal(fold("Wham!"), "wham");
  assert.equal(fold("Beyoncé"), "beyonce");
  assert.equal(bareTitle("Last Christmas (Single Version)"), "last christmas");
  assert.equal(bareTitle("Golden (feat. X) [From KPop Demon Hunters]"), "golden");
  assert.equal(bareTitle("Snowman - Sped Up"), "snowman");
});

test("a song is the track whose title and an artist agree; the explicit mark breaks a tie", () => {
  const song = { artist: "Sia", title: "Snowman", explicit: false };
  const t = (uri: string, name: string, artist: string, explicit: boolean | null = null) => ({ uri, name, artists: [{ name: artist }], metadata: { explicit } });
  assert.equal(pickTrack(song, [t("q:1", "Snowmen", "Sia"), t("q:2", "Snowman", "Someone"), t("q:3", "Snowman", "Sia")]), "q:3");
  assert.equal(pickTrack({ artist: "Kygo & Ava Max", title: "Whatever", explicit: false }, [t("q:4", "Whatever", "Kygo")]), "q:4", "one of the artists is enough");
  assert.equal(pickTrack({ artist: "A", title: "Song", explicit: true }, [t("q:5", "Song", "A", false), t("q:6", "Song", "A", true)]), "q:6");
  assert.equal(pickTrack(song, []), null);
});

test("Apple's feed is asked a few times before it counts as away", async () => {
  let n = 0;
  const get = (async () => { n++; return n < 3 ? new Response("bad gateway", { status: 502 }) : ok(feed([["Sia", "Snowman", false], ["X", "Y", true]])); }) as typeof fetch;
  assert.deepEqual(await fetchFeed("no", get, 3, 0), [{ artist: "Sia", title: "Snowman", explicit: false }, { artist: "X", title: "Y", explicit: true }]);
  assert.equal(n, 3);
  const never = (async () => { throw new Error("timeout"); }) as typeof fetch;
  assert.equal(await fetchFeed("no", never, 2, 0), null);
});

/** MA with a library of playlists: search finds "<artist> <title>" in CATALOGUE. */
function fakeMa() {
  const CATALOGUE = [
    { uri: "qobuz://track/1", name: "Snowman", artists: [{ name: "Sia" }] },
    { uri: "qobuz://track/2", name: "Last Christmas", artists: [{ name: "Wham!" }] },
    { uri: "qobuz://track/3", name: "Golden", artists: [{ name: "HUNTR/X" }] },
  ];
  const playlists = new Map<string, { name: string; uris: string[] }>();
  let next = 100;
  const calls: string[] = [];
  const client = {
    async command<T>(cmd: string, a: Record<string, unknown> = {}): Promise<T> {
      calls.push(cmd);
      if (cmd === "music/search") {
        const q = fold(String(a.search_query));
        return { tracks: CATALOGUE.filter((t) => q.includes(fold(t.name)) && q.includes(fold(t.artists[0].name))) } as T;
      }
      if (cmd === "music/playlists/create_playlist") { const id = String(next++); playlists.set(id, { name: String(a.name), uris: [] }); return { item_id: id, uri: `library://playlist/${id}` } as T; }
      if (cmd === "music/item_by_uri") { const id = String(a.uri).split("/").pop()!; const p = playlists.get(id); if (!p) throw new Error("not found"); return { name: p.name } as T; }
      if (cmd === "music/playlists/playlist_tracks") return (playlists.get(String(a.item_id))?.uris ?? []).map((uri, i) => ({ uri, position: i + 1 })) as T;
      if (cmd === "music/playlists/remove_playlist_tracks") {
        const p = playlists.get(String(a.db_playlist_id))!; const pos = new Set(a.positions_to_remove as number[]);
        p.uris = p.uris.filter((_, i) => !pos.has(i + 1)); return null as T;
      }
      if (cmd === "music/playlists/add_playlist_tracks") {
        const p = playlists.get(String(a.db_playlist_id))!;
        for (const u of a.uris as string[]) if (!p.uris.includes(u)) p.uris.push(u);
        return null as T;
      }
      throw new Error(`unexpected ${cmd}`);
    },
  };
  return { client, playlists, calls };
}

test("a list is made in MA's library, kept, and made again a week later with this week's songs", async () => {
  const db = openStore(":memory:");
  const ma = fakeMa();
  const clock = { now: Date.UTC(2026, 11, 12) };
  let week = [["Sia", "Snowman"], ["Wham!", "Last Christmas (Single Version)"], ["Nobody", "Unknown song"]] as [string, string][];
  const get = (async (url: string | URL) => (String(url).includes("/no/") ? ok(feed(week)) : new Response("", { status: 502 }))) as typeof fetch;
  const lists = createChartLists(db, { ma: async () => ma.client, get, clock: () => clock.now, log: () => {}, waitMs: 0, pollMs: 0 });

  await lists.tick();
  const no = chartStates(db).no;
  assert.equal(no.found, 2);
  assert.equal(no.songs, 3);
  assert.deepEqual(no.missing, ["Nobody – Unknown song"]);
  assert.deepEqual(ma.playlists.get(no.playlistId!), { name: "Topp 50 Norge", uris: ["qobuz://track/1", "qobuz://track/2"] });
  assert.match(chartStates(db).us.error ?? "", /did not answer/, "a list that failed says why");
  assert.equal(chartStates(db).us.playlistId, null);

  // Within the week nothing is asked again; a failed list waits an hour.
  ma.calls.length = 0;
  clock.now += CHART_RETRY_MS / 2;
  await lists.tick();
  assert.equal(ma.calls.length, 0);

  // A week on: this week's songs, in this week's order, in the same playlist.
  week = [["HUNTR/X", "Golden"], ["Sia", "Snowman"]];
  clock.now += CHART_EVERY_MS;
  await lists.tick();
  assert.equal(chartStates(db).no.playlistId, no.playlistId);
  assert.deepEqual(ma.playlists.get(no.playlistId!)!.uris, ["qobuz://track/3", "qobuz://track/1"]);

  // Deleted in MA: made again.
  ma.playlists.delete(no.playlistId!);
  await lists.now(["no"]);
  const again = chartStates(db).no.playlistId!;
  assert.notEqual(again, no.playlistId);
  assert.deepEqual(ma.playlists.get(again)!.uris, ["qobuz://track/3", "qobuz://track/1"]);
  assert.equal(lists.status().length, CHART_LISTS.length);
  assert.equal(lists.status()[0].uri, `library://playlist/${again}`);
});

test("MA away: nothing is tried and nothing is marked", async () => {
  const db = openStore(":memory:");
  const lists = createChartLists(db, { ma: async () => null, get: (async () => ok(feed([]))) as typeof fetch, log: () => {} });
  await lists.tick();
  assert.equal(chartStates(db).no.triedAt, null);
});

test("a song named in another script is looked up in Apple's US store and found by its Latin name", async () => {
  const { latinNames, matchSongs, notLatin } = await import("./chartLists.ts");
  assert.equal(notLatin("아일릿"), true);
  assert.equal(notLatin("Beyoncé & Jay-Z!"), false);
  const songs = [{ artist: "아일릿", title: "체포하겠어", explicit: false, id: "111" }, { artist: "Sia", title: "Snowman", explicit: false, id: "222" }];
  const asked: string[] = [];
  const get = (async (url: string | URL) => {
    asked.push(String(url));
    return ok({ results: [{ trackId: 111, artistName: "ILLIT", trackName: "You’re Under Arrest" }] });
  }) as typeof fetch;
  const latin = await latinNames(songs, get);
  assert.equal(asked.length, 1);
  assert.match(asked[0], /lookup\?id=111&country=us/, "only the song in another script is looked up");
  const client = {
    async command<T>(_cmd: string, a: Record<string, unknown>): Promise<T> {
      const q = String(a.search_query);
      if (q === "ILLIT You’re Under Arrest") return { tracks: [{ uri: "qobuz://track/9", name: "You're Under Arrest", artists: [{ name: "ILLIT" }] }] } as T;
      if (q === "Sia Snowman") return { tracks: [{ uri: "qobuz://track/1", name: "Snowman", artists: [{ name: "Sia" }] }] } as T;
      return { tracks: [] } as T;
    },
  };
  assert.deepEqual(await matchSongs(client, songs, latin), { uris: ["qobuz://track/9", "qobuz://track/1"], missing: [] });
});
