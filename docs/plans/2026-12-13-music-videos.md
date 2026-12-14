# Plan: music videos for kiosk-1 (his video room)

Settled with the owner on 2026-12-13. Read `docs/research/22-jellyfin-music-videos.md` first; the
earlier pass is `08-music-videos.md`. Nothing here is built.

## 0. The owner's decisions

| Question | Decision |
|---|---|
| Source of the videos | **Jellyfin**, from one folder and library made for kiosk-1. |
| How videos get there | **Import from YouTube links** in /admin (a video or a whole playlist). The owner knows this breaks YouTube's terms and chose it for private household use. Downloading is parent-only and never reachable from a kiosk. |
| What reaches him | Only the videos in **the owner's Jellyfin playlist** for kiosk-1. An import adds to that playlist; taking a video out of the playlist hides it, and the file stays. |
| Jellyfin login | **A dedicated non-admin user** (`platebunken`) that sees only the kiosk-1 video library and has the playlist shared with it. Never an API key, which is admin-strength. |
| Where on his wall | **A video room**: a door on his wall to a room of its own, with a wall of video covers. |
| Daily budget | **None.** The curated list is the limit. |
| File formats | **The server converts** anything that is not browser-ready, once, with ffmpeg. |
| Converted copies | On the docker host in `/data/videos` (about 12 GB free on 2026-12-13). Jellyfin stays read-only for converted copies. |
| Sound | **His record speaker**, which is kiosk-1's own output (the MA player `platebunken-kiosk` is squeezelite on the laptop). Chromium plays the video's sound through PipeWire, so picture and sound stay in sync. His music pauses while a video plays. |

Measured on kiosk-1, 2026-12-13: 720p30 H.264 decodes in hardware, with 0 of 1198 frames
dropped at about 53 % of one core (research 22 §8).

## 0.1 Set up on 2026-12-13

- **Folder:** `videoer-kiosk-1` on the Unraid media share; Jellyfin sees it under its own NAS mount (`/media/<nas>/videoer-kiosk-1`).
- **Library:** "Platebunken Kiosk-1", type Music Videos, real-time monitoring on.
- **User:** `platebunken`, hidden and not an admin. It sees only that library and logs in with `AuthenticateByName`.
- **Playlist:** "Platebunken kiosk-1", owned by the owner's `admin` user and shared with `platebunken` with edit rights.
- **Mount:** the docker host mounts the folder as an NFSv3 docker volume (`nolock`). NFSv4 is refused by Unraid.
- **New `.env` keys for the release:** `JELLYFIN_URL` (LAN address), `JELLYFIN_USER`, `JELLYFIN_PASSWORD`, `JELLYFIN_PLAYLIST_ID`. The password's Bitwarden name is `JELLYFIN_PLATEBUNKEN_PASSWORD`.

## 1. Shape

```
/admin (parent) ── paste YouTube links ──▶ server: import queue (store)
                                              │ yt-dlp (metadata, then ≤720p download)
                                              │ ffmpeg (only if not H.264/AAC MP4)
                                              ▼
                       NAS: <kiosk-1 video folder>/<Artist> - <Title> [<id>].mp4 + .nfo + .jpg
                                              │ Jellyfin real-time monitoring picks it up
                                              ▼
                 Jellyfin library "Videoer (kiosk-1)", type Music Videos, playlist "Platebunken kiosk-1"
                                              │ server polls the playlist (5 min + "Synk nå")
                                              ▼
kiosk-1 ◀── /api/videos, /video/<id> (server proxies the stream with Range; no Jellyfin key on the kiosk)
```

## 2. Import (the parent's UX, /admin → his profile → Videoer)

- **A paste box:** one or more YouTube links, a single video or a playlist. "Hent" queues them.
- **A preview row per video**, from yt-dlp's metadata before any download: thumbnail, title,
  channel, length. Very long items (over 15 min) and live streams are refused with a reason.
- **Queue states:** venter → henter → konverterer → i Jellyfin → på lista, or feilet (with the
  reason and "Prøv igjen"). A video already imported (same YouTube id) is not fetched twice.
- **The list:** each video in the kiosk-1 playlist, with a "Fjern fra lista" button (removes it
  from the playlist; the file stays) and "Slett fila" behind a confirm.
- **Rejected files** the owner put in the folder by hand show as "konverteres" or "feil format".

## 3. Server

- **Image:** adds ffmpeg and a pinned yt-dlp. YouTube changes often break yt-dlp, so /admin shows
  the yt-dlp version and the last failure, and a release can bump the pin.
- **Store (schema v12):** `video_import` (url, youtube id, title, state, error, file path, Jellyfin
  item id, times). Videos themselves are read from Jellyfin, not copied into the store.
- **Jellyfin client:** user token from `POST /Users/AuthenticateByName` with
  `JELLYFIN_URL`, `JELLYFIN_USER`, `JELLYFIN_PASSWORD` (new `.env` keys, so a non-routine release).
  `GET /Playlists/{id}/Items` for the list; `/Videos/{id}/stream?static=true` proxied with Range;
  `/Items/{id}/Images/Primary` for covers.
- **Writing files:** the NAS folder for kiosk-1 is mounted read-write into the container at
  `/videos` (a compose change: another reason for a non-routine release). Only that folder.
- **Child routes:** `GET /api/videos?profile=` (his list) and `GET /video/<id>` (the proxied
  stream). Both are refused for any profile but the one the videos are made for.

## 4. His video room (kiosk-1)

- A door tile on his wall, like the shop's. Inside: big covers (thumbnails) in playlist order.
  He can't read, so no titles are needed to choose.
- Picking one plays it full screen. His music pauses and comes back after. Esc, or the end of the
  video, goes back to the room.
- No links, no "related", no autoplay of the next one (to be decided in the prototype).
- **Prototype the look first** (as with the shop and the globe), then build.

## 5. Needs from the owner before building (all done 2026-12-13, see §0.1)

1. **Where Jellyfin runs** (the household server, version 10.11.7) and where its media
   lives, plus a way for the agent to reach both (SSH or a share).
2. **A go to create** the folder, the library "Videoer (kiosk-1)" (Music Videos, real-time
   monitoring on), the user `platebunken`, and the playlist, or to do these in Jellyfin's
   dashboard with the agent's step-by-step.
3. **A go for the docker host** to mount that one folder read-write (compose change).

## 6. Build order

1. Jellyfin setup (folder, library, user, playlist) and the mount. Check by hand.
2. Server: Jellyfin client, playlist sync, stream proxy, child routes (tests first).
3. Import: yt-dlp + ffmpeg in the image, the queue, /admin → Videoer.
4. Look prototype of the video room, then the room. Release hidden until the owner turns it on.

## 7. Decisions 2026-12-14 (built)

- **Look:** his record wall (prototype C), not a TV cabinet or a carousel. Real thumbnails; the
  focused tile previews itself (a 3-second silent clip, else its frames), the way YouTube's do.
- **Entry:** a fifth slot on his rail, a TV, only while the parent has videos on. A record with a
  video wears a TV mark in the crate; pressing it plays the video.
- **Off by default** (`videosEnabled`), switched on in /admin → Videoer. The owner turns it on for
  Christmas. Optional video hours.
- **Approval:** imports wait ("til_godkjenning") with their frames and clip; the parent approves,
  picks the record (or none) and the picture, or "Avvis" deletes the file.
- **Order:** new and unwatched first, then most watched, then the playlist's order.
- **End of a video:** "again" first and largest, then the next video, then its record. No autoplay.
- **Volume:** his blocks inside the room's ceiling, the same rule as the studio.
- **Later:** JP-1 play-along over a video, after the 24 December studio launch.
