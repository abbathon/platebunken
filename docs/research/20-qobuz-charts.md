# A pop chart from Qobuz, through Music Assistant

Researched 2026-12-03 for "Topplista · Pop" on the older child's wall (`src/server/chart.ts`).
Everything here was **read from Music Assistant's source** at the tags `2.10.15` (the newest
stable, 2026-12-02) and `2.11.0b14` (the beta). **Nothing was run** against the household's
server or against Qobuz: it was past bedtime, and this repo holds no Qobuz credentials and must
not get any. What is confirmed from source and what has to be checked on the real server are
kept apart below.

The question: how can our server, which talks only to Music Assistant (MA), get a pop chart
from Qobuz?

## 1. The short answer

**MA has no command that returns a Qobuz pop chart, in any version.** What it has:

| | MA 2.10.x (what the household runs) | MA 2.11 (beta) |
|---|---|---|
| Qobuz "featured" albums (most streamed, best sellers, new releases …) | **not exposed at all** | exposed as recommendation rows, **all genres mixed** |
| A genre filter (pop) on those lists | no | no; MA never sends one |
| A Qobuz playlist's songs, in the playlist's order | yes | yes |
| Qobuz playlist search | yes (`music/search`, media type playlist) | yes |

So there are two honest sources, and the feature uses both:

1. **A playlist a parent picks** (works today, on 2.10). If Qobuz, or anyone on Qobuz, keeps a
   pop chart as a playlist, its songs in its order are the list.
2. **Qobuz's "most streamed" albums, the pop ones** (from MA 2.11, no set-up). Qobuz's own
   ranked list of what is streamed most, narrowed here to albums whose Qobuz genre contains
   "pop". Not a national singles chart; it is what Qobuz itself ranks.

Neither is VG-lista or Billboard. The row is called "Topplista · Pop" and shows only a place
number, which is all either source supports.

## 2. What was looked at and ruled out

### `music/browse` on the Qobuz provider

The Qobuz provider declares `ProviderFeature.BROWSE` and nothing of its own behind it
([qobuz `__init__.py` L78–93 at 2.10.15](https://github.com/music-assistant/server/blob/2.10.15/music_assistant/providers/qobuz/__init__.py#L78-L93)),
so it gets the base class's browse: the user's **library** folders (artists, albums, tracks,
playlists) and, only for a provider with `RECOMMENDATIONS`, a `recommendations` folder
([`music_provider.py` `browse`, L782–978 at 2.10.15](https://github.com/music-assistant/server/blob/2.10.15/music_assistant/models/music_provider.py#L782-L978)).
No chart, no genre, no featured list. Confirmed from source.

### `music/recommendations` on 2.10

The commands exist on 2.10.15: `music/recommendations` (the rows, no arguments) and
`music/recommendations/items` (`provider`, `item_id`, optional `providers`)
([recommendations controller L42–51, L71–92](https://github.com/music-assistant/server/blob/2.10.15/music_assistant/controllers/music/recommendations/controller.py#L42-L92)).
But Qobuz does not declare `RECOMMENDATIONS` at 2.10.15 (the feature list above), and
`get_recommendation_items` answers **an empty list, not an error**, for a provider without the
feature (L89–92). Confirmed from source.

### The Qobuz API itself

MA's Qobuz provider at 2.10.15 calls `catalog/search`, `artist/get`, `album/get`, `track/get`,
`playlist/get`, `playlist/getUserPlaylists`, the favourites and the stream endpoints, and no
other (every `_get_data(` in the file). `album/getFeatured` is not among them. We cannot call
Qobuz ourselves: no credentials here, by decision.

Qobuz's own API documentation is not public (the old `Qobuz/api-documentation` repository on
GitHub answers 404), so **what `album/getFeatured` accepts beyond what MA sends is not verified
here**, including whether it takes a genre.

## 3. Source A: a playlist the parent chose (MA 2.10 and 2.11)

**Command:** `music/playlists/playlist_tracks`
**Args:** `{ item_id: "<playlist id>", provider_instance_id_or_domain: "qobuz" }`
(also `force_refresh`, `allow_dynamic_tracks`, both default false and not sent)
**Registered:** [playlists controller L86–88 at 2.10.15](https://github.com/music-assistant/server/blob/2.10.15/music_assistant/controllers/music/media/playlists.py#L86-L88);
the handler is `tracks`, [L127–159](https://github.com/music-assistant/server/blob/2.10.15/music_assistant/controllers/music/media/playlists.py#L127-L159).

**Response:** a JSON array of Track objects in playlist order. For Qobuz each is built by
`get_playlist_tracks` from `playlist/get?extra=tracks`, 100 per page, with
`position = index + offset`
([qobuz L307–336](https://github.com/music-assistant/server/blob/2.10.15/music_assistant/providers/qobuz/__init__.py#L307-L336)).
The fields we read: `uri`, `name`, `track_number`, `artists[].name`, `metadata.explicit`
(true only when Qobuz's `parental_warning` is set, L754) and `album.uri` / `album.name`
(the track's album, parsed from the playlist answer, L749).

- The handler is an async generator. MA's websocket sends a generator's items in messages of
  500 with `partial: true` and then a final message
  ([websocket_client.py L287–297](https://github.com/music-assistant/server/blob/2.10.15/music_assistant/controllers/webserver/websocket_client.py#L287-L297)).
  Our client (`src/ma/client.ts`) resolves a command on the first message with its id, so for
  a playlist of more than 500 songs it gets the first 500. We read the first 40. Fine for a
  chart; do not reuse the call for "all songs of a playlist" without teaching the client
  about `partial`.
- Qobuz caches this for 3 hours inside MA (`@use_cache(3600 * 3)`), and we keep our own copy
  3 hours, so a change on Qobuz shows within about 6 hours.
- **The album's marking.** Whether the album object inside a playlist answer carries
  `parental_warning` is not something the source can tell us. So each song's album is asked
  for whole with `music/item_by_uri { uri }` (already used by search and the shelves), which
  goes through `album/get` and does carry it (L673). One request per distinct album, at most
  40, once per 3 hours.

**How a parent finds the uri:** in MA's own UI, search for the playlist on Qobuz and open it;
the uri is `qobuz://playlist/<id>`, where `<id>` is the number at the end of the playlist's
`open.qobuz.com/playlist/<id>` address. Then, in the container:

```
pb profile <id> --chart set qobuz://playlist/<id>
pb profile <id> --chart show
pb profile <id> --chart clear
```

Any MA playlist uri works (`library://playlist/<n>` too), so a list the parent keeps by hand is
also possible.

**Not verified:** that Qobuz has a pop chart playlist worth choosing for this account's
country. That needs a person looking in the Qobuz app.

## 4. Source B: Qobuz "most streamed", the pop ones (MA 2.11 and later)

MA 2.11 adds Qobuz's editorial album lists as recommendation rows
([PR #7301, commit d709026b5](https://github.com/music-assistant/server/commit/d709026b5)).

**Command:** `music/recommendations/items`
**Args:** `{ provider: "qobuz", item_id: "most_streamed" }`
`provider` may be the instance id or the domain: 2.10 resolves it with `get_provider`, which
tries the instance id and then the domain
([mass.py L573–600](https://github.com/music-assistant/server/blob/2.10.15/music_assistant/mass.py#L573-L600));
2.11 accepts either explicitly
([recommendations controller `_get_row_items`](https://github.com/music-assistant/server/blob/2.11.0b14/music_assistant/controllers/music/recommendations/controller.py#L144-L175)).

**Response:** a JSON array of Album objects, in Qobuz's order. At 2.11.0b14:

- the row ids are `new_releases`, `best_sellers`, `most_streamed`, `press_awards`,
  `editor_picks`, `qobuzissime`, `ideal_discography`, and `favorite_artist_releases`
  ([qobuz L136–165](https://github.com/music-assistant/server/blob/2.11.0b14/music_assistant/providers/qobuz/__init__.py#L136-L165));
- `most_streamed` is `album/getFeatured?type=most-streamed&limit=50`, cached 6 hours
  ([L998–1011](https://github.com/music-assistant/server/blob/2.11.0b14/music_assistant/providers/qobuz/__init__.py#L998-L1011)).
  **No genre argument is sent**, so the list is every genre together;
- albums that are not streamable or have no artist are left out by MA
  ([L1025–1043](https://github.com/music-assistant/server/blob/2.11.0b14/music_assistant/providers/qobuz/__init__.py#L1025-L1043));
- each album carries `metadata.genres` with **one** name, Qobuz's own genre for the album
  (`album_obj["genre"]["name"]`, L843–844), and `metadata.explicit` true when
  `parental_warning` is set.

`most_streamed` is not "enabled by default" as a row in MA's own Discover view. That flag
decides what MA's UI shows; `music/recommendations/items` fetches the row by id either way
(read from `_get_row_items`, which checks only the provider and the feature).

**The pop filter is ours:** an album is kept when a genre name contains "pop"
(case-insensitive): "Pop", "Pop/Rock", "K-Pop", "Electro-pop". "Pop/Rock" is a broad Qobuz
heading and will let some rock through. If the result is too loose or too thin on the real
list, tighten `isPop` in `src/server/chart.ts`; the test names the rule.

**On MA 2.10** this same command answers `[]` for Qobuz (§2). The server treats that as "no
list" and the page draws no row. So the feature needs no change when MA is upgraded: the row
appears by itself, unless a playlist is chosen, which always wins.

## 5. Region and language

- Every Qobuz request MA makes carries the account's token (`X-User-Auth-Token`,
  [qobuz L859–875](https://github.com/music-assistant/server/blob/2.10.15/music_assistant/providers/qobuz/__init__.py#L859-L875)),
  so Qobuz answers for that account. **Whether "most streamed" is per country (Norway) or
  global is not stated anywhere we can read.** Check by looking at the list.
- MA sends `Accept-Language` from its own metadata locale (same lines). Genre names may come
  back in that language. "Pop" is "Pop" in English, French and German; if MA's locale makes
  Qobuz answer with something else, the pop filter finds nothing and the row is not drawn.

## 6. What the server does with it

- `GET /api/chart`, her wall only (403 for a profile without Veggen, before MA is asked).
- The list is kept in memory: 3 hours, then asked for again; if MA is away or has nothing, the
  last good list stays, and MA is asked again at most every 10 minutes.
- Every request passes the kept list through the same gate as a search result
  (`gateAlbums` / `gateTracks` in `openSearch.ts`): her explicit filter, the block list (every
  artist on a song), a song only with a clean album, no artwork not shown, one copy per release.
  Places are 1…n among what is left, ten at most.
- What was shown is remembered for her profile exactly like a search result, so the play gate
  and `/api/pin` take those records and nothing else. The playlist uri itself is never playable.

## 7. To check on the real server after deploy

None of this needs a sound.

1. **MA version.** On 2.10.x and with no playlist chosen, `GET /api/chart` (her profile)
   answers `{"items":[]}` and her wall has no Topplista row. That is correct, not a fault.
2. **`music/recommendations/items` on this MA.** Confirm the command and its arguments
   (`provider`, `item_id`) in the server's own `/api-docs/commands.json`, as
   `src/ma/types.ts` describes. On 2.11, send it once with `provider: "qobuz"`,
   `item_id: "most_streamed"` (any MA API client; it is a read) and look at: how many albums,
   the `metadata.genres` names (language, and whether "Pop" appears), and whether the list
   looks Norwegian or global.
3. **A playlist.** Pick a pop chart playlist in the Qobuz app, set it with
   `pb profile <id> --chart set qobuz://playlist/<id>`, reload her wall. Check: the row
   appears within a few seconds (one `playlist_tracks` and up to 40 `item_by_uri` calls); the
   order matches the playlist; a song marked explicit on Qobuz is absent; covers load.
4. **`track.album.uri`.** The songs of a Qobuz playlist must carry `album.uri` for any of
   them to be shown. Read from source (L749), not seen on the wire. If the row stays empty
   with a playlist set, look at one track from `music/playlists/playlist_tracks` first, and
   at the server log for a `[chart]` line.
5. **In the morning, with her:** Enter on a place plays (a song's album starts at that song),
   F hangs the record on her wall, O reads the title.
