/**
 * The Jellyfin client (jellyfin.ts) against a fake Jellyfin 10.11: login with the dedicated user,
 * the token in the MediaBrowser header (never in a URL), a new login on a 401, the playlist in
 * order with its streams, adding and removing, finding a file by name, and the image and stream
 * calls passing Range through.
 *
 *   node --test src/server/jellyfin.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createJellyfin, type JfFetch } from "./jellyfin.ts";

const BASE = "http://jellyfin.example:8096";
const PL = "pl0000000000000000000000000000aa";
const ME = "user000000000000000000000000000b";

interface Seen { method: string; url: string; headers: Record<string, string>; body?: string }

function fakeJellyfin(o: { expireAfter?: number } = {}) {
  const seen: Seen[] = [];
  let logins = 0, calls = 0;
  let token = "";
  const playlist = [
    {
      Id: "v1", PlaylistItemId: "e1", Name: "Song One", Artists: ["Band A"], RunTimeTicks: 2_000_000_000, Etag: "t1",
      ImageTags: { Primary: "img1" }, Path: "/media/x/videoer/Band A - Song One [aaaaaaaaaaa].mp4",
      MediaSources: [{ Id: "v1", Container: "mov,mp4,m4a,3gp,3g2,mj2", MediaStreams: [
        { Type: "Video", Codec: "h264", Profile: "High", Width: 1280, Height: 720, BitDepth: 8 },
        { Type: "Audio", Codec: "aac" }] }],
    },
    {
      Id: "v2", PlaylistItemId: "e2", Name: "Song Two", Artists: [], RunTimeTicks: null, Etag: "t2", ImageTags: {},
      Path: "/media/x/videoer/hand/odd.mkv",
      MediaSources: [{ Id: "v2", Container: "mkv", MediaStreams: [{ Type: "Video", Codec: "hevc", Width: 3840, Height: 2160, BitDepth: 10 }, { Type: "Audio", Codec: "opus" }] }],
    },
  ];
  const f: JfFetch = async (url, init) => {
    const headers = Object.fromEntries(Object.entries(init.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
    seen.push({ method: init.method, url, headers, body: init.body });
    const u = new URL(url);
    assert.equal(u.origin, BASE);
    assert.equal(u.searchParams.has("api_key") || u.searchParams.has("ApiKey"), false, "never a token in a URL");
    if (u.pathname === "/Users/AuthenticateByName") {
      logins++;
      const b = JSON.parse(init.body!);
      if (b.Username !== "platebunken" || b.Pw !== "pw") return new Response("", { status: 401 });
      token = `tok${logins}`;
      return Response.json({ AccessToken: token, User: { Id: ME } });
    }
    if (headers.authorization !== `MediaBrowser Token="${token}"`) return new Response("", { status: 401 });
    calls++;
    if (o.expireAfter && calls > o.expireAfter && token === "tok1") return new Response("", { status: 401 });
    if (u.pathname === `/Playlists/${PL}/Items` && init.method === "GET") {
      assert.equal(u.searchParams.get("userId"), ME);
      assert.match(u.searchParams.get("fields") ?? "", /MediaSources/);
      return Response.json({ Items: playlist, TotalRecordCount: 2 });
    }
    if (u.pathname === `/Playlists/${PL}/Items` && init.method === "POST") return new Response(null, { status: 204 });
    if (u.pathname === `/Playlists/${PL}/Items` && init.method === "DELETE") return new Response(null, { status: 204 });
    if (u.pathname === "/Items" && init.method === "GET") {
      return Response.json({ Items: [{ Id: "v9", Name: "x", Path: "/media/x/videoer/Band A - New [bbbbbbbbbbb].mp4" }, ...playlist] });
    }
    if (u.pathname === "/Items/v1/Images/Primary") return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { "content-type": "image/jpeg" } });
    if (u.pathname === "/Videos/v1/stream") {
      assert.equal(u.searchParams.get("static"), "true");
      return headers.range
        ? new Response(new Uint8Array([5, 6]), { status: 206, headers: { "content-range": "bytes 4-5/10", "content-length": "2", "content-type": "video/mp4", "accept-ranges": "bytes" } })
        : new Response(new Uint8Array(10), { status: 200, headers: { "content-length": "10", "content-type": "video/mp4" } });
    }
    return new Response("", { status: 404 });
  };
  return { f, seen, logins: () => logins };
}

const make = (f: JfFetch, password = "pw") =>
  createJellyfin({ url: BASE + "/", user: "platebunken", password, playlistId: PL, version: "1.2.3", fetch: f });

test("logs in once with the client header, then sends only the token header", async () => {
  const jf = fakeJellyfin();
  const c = make(jf.f);
  await c.playlistItems();
  await c.playlistItems();
  assert.equal(jf.logins(), 1);
  const login = jf.seen[0];
  assert.equal(login.method, "POST");
  assert.equal(login.headers.authorization, 'MediaBrowser Client="Platebunken", Device="server", DeviceId="platebunken-server", Version="1.2.3"');
  assert.deepEqual(JSON.parse(login.body!), { Username: "platebunken", Pw: "pw" });
  assert.equal(jf.seen[1].headers.authorization, 'MediaBrowser Token="tok1"');
});

test("a 401 means log in again, once, and the call is made again", async () => {
  const jf = fakeJellyfin({ expireAfter: 1 });
  const c = make(jf.f);
  await c.playlistItems();
  const items = await c.playlistItems();
  assert.equal(items.length, 2);
  assert.equal(jf.logins(), 2);
});

test("a wrong password is an error that does not carry the password", async () => {
  const jf = fakeJellyfin();
  const c = make(jf.f, "wrong-secret");
  await assert.rejects(c.playlistItems(), (e: Error) => !e.message.includes("wrong-secret") && /login/i.test(e.message));
});

test("the playlist comes back in order, with what decides whether a browser can play it", async () => {
  const c = make(fakeJellyfin().f);
  const [a, b] = await c.playlistItems();
  assert.deepEqual(a, {
    id: "v1", entryId: "e1", title: "Song One", artist: "Band A", durationSec: 200, etag: "t1", imageTag: "img1",
    path: "/media/x/videoer/Band A - Song One [aaaaaaaaaaa].mp4", container: "mov,mp4,m4a,3gp,3g2,mj2",
    video: { codec: "h264", profile: "High", width: 1280, height: 720, bitDepth: 8 }, audio: { codec: "aac" },
  });
  assert.equal(b.artist, "");
  assert.equal(b.durationSec, null);
  assert.equal(b.imageTag, null);
  assert.equal(b.video?.codec, "hevc");
});

test("adding and removing name the playlist, the user and the entries", async () => {
  const jf = fakeJellyfin();
  const c = make(jf.f);
  await c.addToPlaylist(["v9", "v8"]);
  await c.removeFromPlaylist(["e1"]);
  const add = jf.seen.find((s) => s.method === "POST" && s.url.includes("/Playlists/"))!;
  const u = new URL(add.url);
  assert.equal(u.searchParams.get("ids"), "v9,v8");
  assert.equal(u.searchParams.get("userId"), ME);
  const del = new URL(jf.seen.find((s) => s.method === "DELETE")!.url);
  assert.equal(del.searchParams.get("entryIds"), "e1");
});

test("finds a music video by its file name, wherever Jellyfin mounts the folder", async () => {
  const c = make(fakeJellyfin().f);
  assert.equal(await c.findByFileName("Band A - New [bbbbbbbbbbb].mp4"), "v9");
  assert.equal(await c.findByFileName("nope.mp4"), null);
});

test("image and stream: bytes through, Range passed on, 206 kept", async () => {
  const jf = fakeJellyfin();
  const c = make(jf.f);
  const img = await c.image("v1", "img1");
  assert.equal(img.status, 200);
  assert.ok(new URL(jf.seen.at(-1)!.url).searchParams.get("tag") === "img1");
  const part = await c.stream("v1", "bytes=4-5");
  assert.equal(part.status, 206);
  assert.equal(part.headers.get("content-range"), "bytes 4-5/10");
  assert.equal(jf.seen.at(-1)!.headers.range, "bytes=4-5");
  const whole = await c.stream("v1", null);
  assert.equal(whole.status, 200);
  assert.equal(jf.seen.at(-1)!.headers.range, undefined);
});
