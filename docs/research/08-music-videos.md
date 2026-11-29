# Music videos: Jellyfin locally vs YouTube embed

Researched 2026-11-29. Nothing is decided. This is input for a later grilling session.

## Findings

- **Jellyfin:**
  - It has a "Music Videos" library type. It fetches no metadata, so titles come from folder and file names ([docs](https://jellyfin.org/docs/general/server/media/music-videos/)).
  - The API is `/Items?IncludeItemTypes=MusicVideo`, `/Videos/{id}/stream?static=true` or `/Videos/{id}/master.m3u8`, with the header `Authorization: MediaBrowser Token="…"`. The exact endpoint shapes are unconfirmed.
  - The Node server would proxy the stream, so the key never reaches the kiosk.
  - Pre-encode to 720p H.264/AAC MP4, so nothing is transcoded and Chromium plays it in a plain `<video>`.
  - The X270's HD 620 can decode H.264 in hardware, but Chromium's VA-API on Linux is "not supported, no guarantees" ([vaapi.md](https://chromium.googlesource.com/chromium/src/+/lkgr/docs/gpu/vaapi.md)). Software decode of 720p still needs testing.
- **Getting videos legally:** YouTube's terms forbid downloading, so yt-dlp breaks them ([terms](https://www.youtube.com/static?template=terms)). Clean sources are Vimeo downloads the owner has enabled, artist and label sites, DRM-free purchases, and the family's own recordings.
- **YouTube embed:**
  - `rel=0` only restricts related videos to the same channel.
  - The logo and title still link out.
  - Ads can play on made-for-kids content.
  - Click-blocking overlays break the embed policy ([required minimum functionality](https://developers.google.com/youtube/terms/required-minimum-functionality)).
  - There is no YouTube Kids API.
  - Public Invidious and Piped instances are fragile ([docs](https://docs.invidious.io/instances/)).
- **Music Assistant has no video support.** Video sound plays from Chromium, so the PipeWire move in the studio plan is a prerequisite. Without it, squeezelite holds the card exclusively.
- **Screen time:** WHO guidance for ages 3–4 is "no more than 1 hour; less is better" ([WHO](https://www.who.int/news/item/24-04-2019-to-grow-up-healthy-children-need-to-sit-less-and-play-more)). Audio-only listening is not screen time, which is the reason this product is built around album covers.

## Comparison

| | Jellyfin-local | YouTube embed |
|---|---|---|
| Control and safety | Full: our own `<video>`, no links out | Weak: links out, related videos, ads |
| Legality | Clean, with permitted sources | Only with the player left unmodified |
| Effort | Medium | Low |
| Offline | LAN only | Needs internet; videos can disappear |

## Recommendation

- **Jellyfin locally.** Videos are H.264 720p from permitted sources, proxied by the server, with each video tied to an album cover in Platebunken's own approved list.
- **A daily video budget** for each profile.
- **No YouTube embeds for the younger child.**
- **The PipeWire move comes first.**
