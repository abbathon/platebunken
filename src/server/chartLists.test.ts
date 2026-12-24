/**
 * Our own chart playlists (chartLists.ts): Apple's list, matched in MA, kept in MA's library.
 *
 *   node --test src/server/chartLists.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { MassCommandError } from "../ma/client.ts";
import { openStore } from "../store/db.ts";
import { bareTitle, CHART_EVERY_MS, CHART_LISTS, CHART_RETRY_MS, chartStates, createChartLists, emptyState, fetchFeed, fold, pickTrack, planFirstDates } from "./chartLists.ts";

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
  /** `timeout`: the next look for a playlist gets no answer. `search`: the catalogue fails, or finds next to nothing. */
  const trouble: { timeout: boolean; search: "" | "error" | "empty" } = { timeout: false, search: "" };
  const client = {
    async command<T>(cmd: string, a: Record<string, unknown> = {}): Promise<T> {
      calls.push(cmd);
      if (cmd === "music/search") {
        const q = fold(String(a.search_query));
        if (trouble.search === "error") throw new MassCommandError("Too many requests", "17");
        if (trouble.search === "empty" && !q.includes("sia")) return { tracks: [] } as T;
        return { tracks: CATALOGUE.filter((t) => q.includes(fold(t.name)) && q.includes(fold(t.artists[0].name))) } as T;
      }
      if (cmd === "music/playlists/create_playlist") { const id = String(next++); playlists.set(id, { name: String(a.name), uris: [] }); return { item_id: id, uri: `library://playlist/${id}` } as T; }
      if (cmd === "music/item_by_uri") { const id = String(a.uri).split("/").pop()!; const p = playlists.get(id); if (trouble.timeout) { trouble.timeout = false; throw new Error("Timed out: music/item_by_uri"); } if (!p) throw new MassCommandError("not found", "2"); return { name: p.name } as T; }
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
  return { client, playlists, calls, trouble };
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
  assert.equal(chartStates(db).us.triedAt, null, "the USA list has its first day later in the week");
  await lists.now(["us"]);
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

test("a timeout never splits a list in two: the playlist is only made again when MA says it is gone", async () => {
  const db = openStore(":memory:");
  const ma = fakeMa();
  const get = (async () => ok(feed([["Sia", "Snowman"], ["Wham!", "Last Christmas"]]))) as unknown as typeof fetch;
  const lists = createChartLists(db, { ma: async () => ma.client, get, log: () => {}, waitMs: 0, pollMs: 0 });
  await lists.now(["no"]);
  const id = chartStates(db).no.playlistId;
  ma.trouble.timeout = true;
  await lists.now(["no"]);
  assert.equal(chartStates(db).no.playlistId, id);
  assert.equal(ma.playlists.size, 1);
  assert.match(chartStates(db).no.error ?? "", /Timed out/, "tried again in an hour");
});

test("a nearly empty list does not replace a good one; what is left of it is taken after a day of trying", async () => {
  const db = openStore(":memory:");
  const ma = fakeMa();
  const clock = { now: Date.UTC(2026, 11, 12) };
  const get = (async () => ok(feed([["Sia", "Snowman"], ["Wham!", "Last Christmas"], ["HUNTR/X", "Golden"]]))) as unknown as typeof fetch;
  const lists = createChartLists(db, { ma: async () => ma.client, get, clock: () => clock.now, log: () => {}, waitMs: 0, pollMs: 0 });
  await lists.now(["no"]);
  const good = chartStates(db).no;
  const songs = () => ma.playlists.get(good.playlistId!)!.uris.length;
  assert.equal(songs(), 3);
  clock.now += CHART_EVERY_MS;
  for (const search of ["error", "empty"] as const) {
    ma.trouble.search = search;
    await lists.now(["no"]);
    assert.equal(songs(), 3, `${search}: last week's list stands`);
    assert.equal(chartStates(db).no.at, good.at, "and is not counted as made");
    assert.ok(chartStates(db).no.error, "so it is tried again in an hour");
  }
  clock.now += 25 * 3600_000;
  await lists.now(["no"]);
  assert.equal(songs(), 1, "a day on, the catalogue really has no more");
  assert.equal(chartStates(db).no.error, null);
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
  assert.deepEqual(await matchSongs(client, songs, latin), { uris: ["qobuz://track/9", "qobuz://track/1"], missing: [], unasked: 0 });
});

test("about forty lists are not all made on one day: each new list gets the least busy day of the week", () => {
  const now = Date.UTC(2026, 11, 14, 4);
  const day = 86_400_000;
  // Fresh: forty lists over seven days, five or six a day, the first on its own first day.
  const fresh = planFirstDates({}, CHART_LISTS.map((l) => l.cc), now);
  const perDay = [0, 0, 0, 0, 0, 0, 0];
  for (const at of Object.values(fresh)) perDay[(Date.parse(at) - now) / day]++;
  assert.equal(Object.keys(fresh).length, CHART_LISTS.length);
  assert.ok(Math.max(...perDay) - Math.min(...perDay) <= 1, `spread ${perDay}`);
  assert.equal(fresh.no, new Date(now).toISOString());
  // As on the server today: seven lists made together two days ago are due again in five days;
  // the new ones go round them, and the lists already made keep their week.
  const made = { ...emptyState(), at: new Date(now - 2 * day).toISOString(), playlistId: "1" };
  const states = Object.fromEntries(["no", "us", "gb", "dk", "se", "kr", "jp"].map((cc) => [cc, made]));
  const plan = planFirstDates(states, CHART_LISTS.map((l) => l.cc), now);
  assert.equal(plan.no, undefined);
  const load = [0, 0, 0, 0, 0, 0, 0];
  load[5] += 7;
  for (const at of Object.values(plan)) load[(Date.parse(at) - now) / day]++;
  assert.ok(Math.max(...load) <= 7, `spread ${load}`);
  assert.equal(load[5], 7, "no new list joins the day the first seven are made again");
  // A list that has its day keeps it.
  assert.deepEqual(planFirstDates({ ...states, ...Object.fromEntries(Object.entries(plan).map(([cc, at]) => [cc, { ...emptyState(), firstAt: at }])) }, CHART_LISTS.map((l) => l.cc), now + day), {});
});

test("the lists: about forty countries, each once, none the owner struck", () => {
  const ccs = CHART_LISTS.map((l) => l.cc);
  assert.equal(new Set(ccs).size, ccs.length);
  assert.equal(ccs.length, 40);
  for (const gone of ["ru", "ae", "sa", "il", "gr", "cl", "ar", "pe"]) assert.ok(!ccs.includes(gone), gone);
  assert.deepEqual(ccs.slice(0, 7), ["no", "us", "gb", "dk", "se", "kr", "jp"], "the first seven keep their place in /admin");
});

test("a list waits for its first day, then is made", async () => {
  const db = openStore(":memory:");
  const ma = fakeMa();
  const day = 86_400_000;
  const clock = { now: Date.UTC(2026, 11, 14) };
  const get = (async () => ok(feed([["Sia", "Snowman"]]))) as typeof fetch;
  const lists = createChartLists(db, { ma: async () => ma.client, get, clock: () => clock.now, log: () => {}, waitMs: 0, pollMs: 0 });
  await lists.tick();
  const made = () => CHART_LISTS.filter((l) => chartStates(db)[l.cc].at).length;
  const first = made();
  assert.ok(first >= 5 && first <= 6, `${first} made on the first day`);
  for (let d = 1; d < 7; d++) { clock.now += day; await lists.tick(); }
  assert.equal(made(), CHART_LISTS.length, "all made within the week");
});

test("by hand, a list keeps its weekday; the lists that are due are made on their own days", async () => {
  const db = openStore(":memory:");
  const ma = fakeMa();
  const day = 86_400_000;
  const t0 = Date.UTC(2026, 11, 14, 4);
  const clock = { now: t0 };
  const get = (async () => ok(feed([["Sia", "Snowman"]]))) as typeof fetch;
  const lists = createChartLists(db, { ma: async () => ma.client, get, clock: () => clock.now, log: () => {}, waitMs: 0, pollMs: 0 });
  await lists.now(["no"]); // first made on a Monday, by hand: no day of its own yet
  assert.equal(chartStates(db).no.nextAt, null);
  clock.now = t0 + 3 * day; // Thursday, by hand again
  await lists.now(["no"]);
  assert.equal(chartStates(db).no.nextAt, new Date(t0 + 7 * day).toISOString(), "still due on Monday");
  clock.now = t0 + 6 * day;
  await lists.tick();
  assert.equal(chartStates(db).no.at, new Date(t0 + 3 * day).toISOString(), "not due before Monday");
  clock.now = t0 + 7 * day;
  await lists.tick();
  assert.equal(chartStates(db).no.at, new Date(t0 + 7 * day).toISOString(), "made on Monday");
  assert.equal(chartStates(db).no.nextAt, null, "and on from there, a week at a time");
  // A list with its first day still to come, made early by hand, is next due on that day's weekday.
  const de = chartStates(db).de;
  assert.ok(de.firstAt);
  clock.now = Date.parse(de.firstAt!) - day / 2;
  await lists.now(["de"]);
  const nextDe = Date.parse(chartStates(db).de.nextAt!);
  assert.equal((nextDe - Date.parse(de.firstAt!)) % (7 * day), 0);
});

test("a list asked for by hand while a run is going is made after it, not dropped", async () => {
  const db = openStore(":memory:");
  const ma = fakeMa();
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  let first = true;
  const get = (async () => { if (first) { first = false; await gate; } return ok(feed([["Sia", "Snowman"]])); }) as typeof fetch;
  const lists = createChartLists(db, { ma: async () => ma.client, get, clock: () => Date.UTC(2026, 11, 14), log: () => {}, waitMs: 0, pollMs: 0 });
  const tick = lists.tick();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(lists.busy(), true);
  const byHand = lists.now(["jp"]);
  release();
  await Promise.all([tick, byHand]);
  assert.ok(chartStates(db).jp.at, "Japan was made");
});
