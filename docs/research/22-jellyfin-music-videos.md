# Music videos from Jellyfin: API, auth, streaming, decode

Researched 2026-12-13. This follows `08-music-videos.md` and confirms the endpoint shapes it left open. Sources are Jellyfin's docs, the official OpenAPI spec for 12.4 ([json](https://repo.jellyfin.org/files/openapi/stable/jellyfin-openapi-12.4.json), the same file as [api.jellyfin.org](https://api.jellyfin.org/)), and jellyfin/jellyfin source at tag `v12.4`. Source links below are shortened to `src/<path>` and mean `https://github.com/jellyfin/jellyfin/blob/v12.4/<path>`.

## 7. Version first, because it changes the answers

- **The current stable release is 12.4** (2026-10-26). Jellyfin went from 10.11.x straight to **12.0** (2026-09-08) ([12.4](https://github.com/jellyfin/jellyfin/releases/tag/v12.4), [12.0](https://github.com/jellyfin/jellyfin/releases/tag/v12.0)).
- **12.0 breaking changes that matter here** ([12.0 notes](https://github.com/jellyfin/jellyfin/releases/tag/v12.0)):
  - Legacy authorization is disabled by default, and a migration turns it off on existing installs too.
  - The `/emby/*` and `/mediabrowser/*` route prefixes are gone.
  - The HLS controllers are hidden from the spec, so `master.m3u8` is no longer a documented endpoint. Endpoints missing from the spec "should not be used by clients".
  - Playlists are now relational (a `LinkedChildren` table), and playlist visibility was fixed.
  - `GetItems` now applies `recursive` when `includeItemTypes` is given.
  - Upgrades from 10.10.7 or 10.11.x go straight to 12.0, and the database migration cannot be rolled back.
- **Unknown: which version the household NAS runs.** Everything below is written against 12.4 and still works on 10.10.7, except where a line says otherwise.

## 1. Authentication

- **The header to use** is `Authorization: MediaBrowser Token="<key>"`. The server also accepts the `ApiKey` query parameter ([src AuthorizationContext.cs L82-110](https://github.com/jellyfin/jellyfin/blob/v12.4/Jellyfin.Server.Implementations/Security/AuthorizationContext.cs#L82-L110)).
- **Deprecated, and off by default since 12.0:** `X-Emby-Token`, `X-MediaBrowser-Token`, `X-Emby-Authorization`, the `api_key` query parameter, and the `Emby` scheme.
  - In 10.11 they could be switched off with `EnableLegacyAuthorization` ([PR #13306](https://github.com/jellyfin/jellyfin/pull/13306)).
  - 12.0 sets that option to false. Removing it entirely is planned "likely" for the release after ([PR #15559](https://github.com/jellyfin/jellyfin/pull/15559)).
  - 10.10.7 already accepts both the header and `ApiKey` ([src@v10.10.7](https://github.com/jellyfin/jellyfin/blob/v10.10.7/Jellyfin.Server.Implementations/Security/AuthorizationContext.cs#L85-L106)).
- **Creating an API key:**
  - The endpoint is `POST /Auth/Keys?app=<name>`, and it requires elevation (OpenAPI `CreateKey`).
  - The web UI path is Dashboard → API Keys. That label is **unconfirmed**: no jellyfin.org docs page covers it.
- **An API key is a full administrator. It cannot be limited to read-only or to one library.**
  - A key has no user. The handler gives any API-key request the `Administrator` role ([src CustomAuthenticationHandler.cs L53-58](https://github.com/jellyfin/jellyfin/blob/v12.4/Jellyfin.Api/Auth/CustomAuthenticationHandler.cs#L53-L58)).
  - A key row holds only a name and a token ([src AuthorizationContext.cs L195-216](https://github.com/jellyfin/jellyfin/blob/v12.4/Jellyfin.Server.Implementations/Security/AuthorizationContext.cs#L195-L216)).
- **Least privilege is a dedicated non-admin user:**
  - It logs in with `POST /Users/AuthenticateByName` and the body `{ "Username", "Pw" }`.
  - The `Authorization` header carries `Client`, `Device`, `DeviceId` and `Version`. These are stored on the session ([src UserController.cs](https://github.com/jellyfin/jellyfin/blob/v12.4/Jellyfin.Api/Controllers/UserController.cs)).
  - The user's policy can set `EnableAllFolders=false`, `EnabledFolders=[music-videos library]` and `IsAdministrator=false`. Downloading, deleting and remote access can also be turned off (OpenAPI `UserPolicy`).
  - Whether a login token expires is **unconfirmed**. Treat a 401 as a signal to log in again.

## 2. Playlists

- **List the items in order:** `GET /Playlists/{playlistId}/Items?userId=&startIndex=&limit=&fields=&enableImages=&enableImageTypes=` (OpenAPI `GetPlaylistItems`).
  - Items come back in playlist order.
  - Each item carries a `PlaylistItemId`, the entry id, separate from the item `Id`.
  - Items the calling user cannot see are filtered out ([src PlaylistsController.cs L509-568](https://github.com/jellyfin/jellyfin/blob/v12.4/Jellyfin.Api/Controllers/PlaylistsController.cs#L509-L568)).
- **`userId` is optional for a user token. With an API key, pass it.**
  - Without it, the call falls back to the caller's own user id, and an API key has none.
  - An administrator, which an API key counts as, may pass any user's id ([src RequestHelpers.cs L67-85](https://github.com/jellyfin/jellyfin/blob/v12.4/Jellyfin.Api/Helpers/RequestHelpers.cs#L67-L85)).
  - So an API key plus `userId=<owner>` can read the owner's private playlist.
- **Who can read a playlist:** the owner, users in `Shares`, or anyone when `OpenAccess` (`IsPublic`) is set ([src Playlist.cs L234-259](https://github.com/jellyfin/jellyfin/blob/v12.4/MediaBrowser.Controller/Playlists/Playlist.cs#L234-L259)).
  - With a dedicated user, the owner either shares the playlist with that user (`POST /Playlists/{id}/Users/{userId}`) or makes it public.
  - Another way: the dedicated user owns the playlist, and the owner shares it back to himself with `CanEdit`.
  - Whether the 12.x web UI offers sharing is **unconfirmed**.
- **Fields:**
  - `Name`, `RunTimeTicks`, `ProductionYear`, `Artists` and `ImageTags` come back without asking ([src DtoService.cs](https://github.com/jellyfin/jellyfin/blob/v12.4/Emby.Server.Implementations/Dto/DtoService.cs#L1255-L1336)).
  - `MediaSources` (container, `MediaStreams` with codec, profile, width and height, plus the source `Id`), `Etag` and `DateCreated` must be asked for in `fields=` (OpenAPI `ItemFields`).
  - `AlbumArtist` stays empty, because `MusicVideo` implements `IHasArtist` but not `IHasAlbumArtist`. It does have an `Album` field ([src MusicVideo.cs](https://github.com/jellyfin/jellyfin/blob/v12.4/MediaBrowser.Controller/Entities/MusicVideo.cs#L14-L23)).
- **Finding a playlist by name:** `GET /Items?userId=…&includeItemTypes=Playlist&recursive=true&searchTerm=<name>` (OpenAPI `GetItems`). It is simpler to store the playlist **id** in config. The owner can copy it from the playlist's web URL.

## 3. The "Music Videos" library type

- **Names and folders:**
  - Files and folders can be named freely, and multi-level folders work.
  - The usual reserved characters (`<>:/?*` and so on) cause problems.
  - "No external metadata providers are available by default" ([docs](https://jellyfin.org/docs/general/server/media/music-videos/)).
- **Item type:** files in a `musicvideos` library resolve to `MusicVideo` ([src MovieResolver.cs](https://github.com/jellyfin/jellyfin/blob/v12.4/Emby.Server.Implementations/Library/Resolvers/Movies/MovieResolver.cs#L106-L108)).
- **Year:** if `ProductionYear` is unset, it is parsed from the file name, then from the folder name ([src MusicVideo.cs](https://github.com/jellyfin/jellyfin/blob/v12.4/MediaBrowser.Controller/Entities/MusicVideo.cs)).
- **NFO works and is the way to get artist and album:**
  - The file is `<video file name>.nfo`, next to the video ([src MusicVideoNfoProvider.cs L60-65](https://github.com/jellyfin/jellyfin/blob/v12.4/MediaBrowser.XbmcMetadata/Providers/MusicVideoNfoProvider.cs#L60-L65), [MovieNfoSaver.cs L47-69](https://github.com/jellyfin/jellyfin/blob/v12.4/MediaBrowser.XbmcMetadata/Savers/MovieNfoSaver.cs#L47-L69)).
  - The root element is `<musicvideo>`, with `<title>`, `<artist>`, `<album>` and `<year>`. The test fixture parses into Name, Artists and Album ([test](https://github.com/jellyfin/jellyfin/blob/v12.4/tests/Jellyfin.XbmcMetadata.Tests/Parsers/MusicVideoNfoParserTests.cs#L52-L58), [fixture](https://github.com/jellyfin/jellyfin/blob/v12.4/tests/Jellyfin.XbmcMetadata.Tests/Test%20Data/Dancing%20Queen.nfo)).
  - NFO reading cannot be turned off ([docs](https://jellyfin.org/docs/general/server/metadata/nfo/)).

## 4. Streaming

- **The endpoint:** `GET /Videos/{itemId}/stream?static=true[&mediaSourceId=…]`. `HEAD` also works, and so does `/Videos/{itemId}/stream.{container}` (OpenAPI `GetVideoStream`, `GetVideoStreamByContainer`).
  - With `static=true`, the server returns the original file as a `PhysicalFileResult` with **`EnableRangeProcessing = true`**. That gives `206` responses, `Accept-Ranges` and seeking ([src VideosController.cs L466-481](https://github.com/jellyfin/jellyfin/blob/v12.4/Jellyfin.Api/Controllers/VideosController.cs#L466-L481), [FileStreamResponseHelpers.cs L105-110](https://github.com/jellyfin/jellyfin/blob/v12.4/Jellyfin.Api/Helpers/FileStreamResponseHelpers.cs#L105-L110)).
  - The proxy only has to forward `Range` and pass back `206`, `Content-Range`, `Content-Length` and `Content-Type`.
- **`mediaSourceId` is optional.** It is "the media version id, if playing an alternate version" (same source, L271).
- **The server does not check whether the file suits the browser.** It serves the raw file whatever it is, and Chromium fails if it cannot decode it.
  - Without `static`, ffmpeg transcodes progressively with the `superfast` preset (L483-494).
  - Range support on that transcoded output is **unconfirmed**. The NAS CPU cost would be real.
  - So check `MediaSources` when syncing, and skip unfit items.
- **Security note:** the video `stream` endpoint and the image endpoints have **no `[Authorize]`** (OpenAPI `security: none`; no attribute in [src VideosController.cs](https://github.com/jellyfin/jellyfin/blob/v12.4/Jellyfin.Api/Controllers/VideosController.cs#L314-L318)).
  - Anyone who can reach Jellyfin and knows an item id can stream it.
  - The kiosk's URL blocklist is what keeps the kiosk away from Jellyfin. Send the token anyway, in case this changes.
- **The encode Chromium plays directly:**
  - H.264 8-bit and AAC in MP4 are fully supported in Chrome ([codec support](https://jellyfin.org/docs/general/clients/codec-support/)).
  - The plan is 720p H.264 High, AAC-LC, MP4 with `-movflags +faststart`, which puts the `moov` index at the front, so playback starts without an extra range request ([ffmpeg mov/mp4 muxer](https://ffmpeg.org/ffmpeg-formats.html#mov_002c-mp4_002c-ismv)).
  - The High profile is an assumption: Jellyfin's docs do not break support down by profile.

## 5. Images

- **The endpoint:** `GET /Items/{id}/Images/Primary?maxWidth=480&quality=85&tag=<ImageTags.Primary>`. It also takes `format`, `fillWidth` and `fillHeight` (OpenAPI `GetItemImage`).
- **Caching:** with `tag`, the response is cached for 365 days ([src ImageController.cs L1679-1683](https://github.com/jellyfin/jellyfin/blob/v12.4/Jellyfin.Api/Controllers/ImageController.cs#L1679-L1683)). Use the tag in our own cache key too.
- **Where the image comes from:** with no image file, the "Screen Grabber" takes a frame at 10% of the runtime ([src VideoImageProvider.cs L86-90](https://github.com/jellyfin/jellyfin/blob/v12.4/MediaBrowser.Providers/MediaInfo/VideoImageProvider.cs#L86-L90)).
  - Whether it is on by default for a Music Videos library is **unconfirmed**.
  - A `<name>-poster.jpg` or `folder.jpg` gives a chosen picture.

## 6. Noticing when the playlist changes

- **Polling (recommended).** Each playlist edit calls `UpdateToRepositoryAsync(MetadataEdit)` ([src PlaylistManager.cs L665-667](https://github.com/jellyfin/jellyfin/blob/v12.4/Emby.Server.Implementations/Playlists/PlaylistManager.cs#L665-L667)), but no API offers a cheap "changed since" check for playlist entries.
  - Re-fetching `/Playlists/{id}/Items` is one small JSON call.
  - Compare the ordered list of `Id`, `Etag` and `ImageTags.Primary` against the last result.
- **WebSocket `LibraryChanged`:**
  - It exists, with `ItemsAdded`, `ItemsUpdated` and `ItemsRemoved` (OpenAPI `LibraryChangedMessage`).
  - It is batched by `LibraryUpdateDuration` and sent to **user sessions** ([src LibraryChangedNotifier.cs](https://github.com/jellyfin/jellyfin/blob/v12.4/Emby.Server.Implementations/EntryPoints/LibraryChangedNotifier.cs#L172-L210)), so an API key with no user would likely get nothing.
  - Whether a playlist edit triggers it is **unconfirmed**.
- **Webhook plugin:** it has `ItemAdded`, `ItemDeleted` and `UserDataSaved`, but no playlist event ([plugin notifiers](https://github.com/jellyfin/jellyfin-plugin-webhook/tree/master/Jellyfin.Plugin.Webhook/Notifiers)). It is also a third-party-repo plugin, and 12.0 says to remove those before upgrading.

## 8. Chromium on Debian 13 with the Intel HD 620

- **Upstream support:** VA-API on Linux is "not supported … might work on certain configurations" ([vaapi.md](https://chromium.googlesource.com/chromium/src/+/main/docs/gpu/vaapi.md)).
- **But it is on by default in Debian's build:**
  - Debian builds trixie's Chromium with `use_vaapi=true` on x64 ([debian/rules](https://salsa.debian.org/chromium-team/chromium/-/blob/trixie/debian/rules#L91)). trixie-security ships 156.0.8078.149 ([changelog](https://salsa.debian.org/chromium-team/chromium/-/blob/trixie/debian/changelog)).
  - In Chromium 156, `AcceleratedVideoDecoder` is **enabled by default when built with VA-API**, and so is `AcceleratedVideoDecodeLinuxGL` ([media_switches.cc L1498-1506](https://chromium.googlesource.com/chromium/src/+/refs/tags/156.0.8078.149/media/base/media_switches.cc#1498)).
  - Debian's default flags add nothing for video ([default-flags](https://salsa.debian.org/chromium-team/chromium/-/blob/trixie/debian/etc/default-flags)).
  - The GPU blocklist turns off video decode on Linux only for NVIDIA, not Intel ([software_rendering_list.json](https://chromium.googlesource.com/chromium/src/+/refs/tags/156.0.8078.149/gpu/config/software_rendering_list.json)).
- **What to check on the kiosk:**
  - `intel-media-va-driver` (iHD) is installed ([package](https://packages.debian.org/trixie/intel-media-va-driver)) and `vainfo` runs clean.
  - `chrome://gpu` lists video acceleration.
  - `chrome://media-internals` shows a hardware decoder ([vaapi.md](https://chromium.googlesource.com/chromium/src/+/main/docs/gpu/vaapi.md)).
  - Whether this works under our X11 kiosk session is **unconfirmed** until measured.
- **Measured on kiosk-1, 2026-12-13.** The test clip was a synthetic 40 s 720p30 H.264 High MP4 (video only) at 3 Mbit/s, played in a hidden `<video>` in the kiosk's own page through the loopback debug port.
  - `navigator.mediaCapabilities.decodingInfo` gave `supported`, `smooth` and `powerEfficient`, so hardware decode is in use.
  - `getVideoPlaybackQuality` reported 1198 of 1198 frames, with 0 dropped.
  - The Chromium process used about 53 % of one core of the i7-7500U.
  - Full-screen rendering adds compositing on top of this; not measured.

## Recommendation

- **Auth:**
  - Create a dedicated non-admin Jellyfin user, `platebunken`, with access only to the music-videos library, no downloads and no deletion.
  - The server logs in with `AuthenticateByName`, keeps the token, and logs in again on a 401.
  - The owner shares his "Barnevideo" playlist with that user. As a fallback, if sharing is awkward, use an API key plus `userId=<owner>`. That is simpler but admin-strength.
  - Always use the `Authorization: MediaBrowser …` header, never query tokens.
- **Endpoints:**
  - `GET /Playlists/{id}/Items?userId=…&fields=MediaSources,Etag&enableImageTypes=Primary&imageTypeLimit=1`
  - `GET /Videos/{id}/stream?static=true&mediaSourceId=…`, proxied with `Range` passed through.
  - `GET /Items/{id}/Images/Primary?maxWidth=480&tag=…`, cached by tag.
- **Sync:**
  - Poll every 5 minutes, plus a "Sync now" button in `/admin`.
  - Diff the ordered `Id`/`Etag`/image-tag list.
  - Accept an item only if the container is `mp4`, video is `h264` 8-bit at 1280×720 or less, and audio is `aac`.
  - List rejected items in `/admin`, so nothing ever transcodes.
- **Open questions for the owner:**
  1. Which Jellyfin version is on the NAS? It is 12.x or a 10.x that will become 12.x. Music Assistant's Jellyfin provider must cope with legacy auth being off.
  2. A dedicated user with a shared playlist, or an API key? Is sharing visible in his Jellyfin web UI?
  3. Will he write `.nfo` files, or is a "Artist - Title (Year).mp4" file name enough?
  4. Does the NAS hold only pre-encoded MP4s, or should the server re-encode with ffmpeg?
  5. Is a 5-minute delay before a new video appears acceptable?
