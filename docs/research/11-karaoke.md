# Karaoke: open-source building blocks (English and Norwegian)

Researched 2026-11-29. Practice modes and pitch scoring are per-profile options, off by default,
and shown only with a microphone (plan §2d).

## Engines

| Project | Licence | Embeddable | Scoring off? | Formats |
|---|---|---|---|---|
| [UltraStar Deluxe](https://github.com/UltraStar-Deluxe/USDX) | GPL-2.0, active | Desktop only | Display only | UltraStar .txt plus your own audio |
| [Performous](https://github.com/performous/performous) | GPL-2.0+ | Desktop only | Karaoke mode | UltraStar .txt |
| [AllKaraoke](https://github.com/Asvarox/allkaraoke) | MIT (package.json, no LICENSE file) | Web app | No | UltraStar .txt + YouTube |
| [Karaoke Eternal](https://github.com/bhj/KaraokeEternal) | ISC, active | Server + browser player | No scoring | CDG, MP4 |
| [PiKaraoke](https://github.com/vicwomg/pikaraoke) | GPL-3.0 | Flask + browser | Random score | YouTube via yt-dlp, CDG |

None of them plays Qobuz through Music Assistant, and all are built for queues and parties.

## Norwegian content

- **UltraStar note data:** 6 of AllKaraoke's 8 139 songs are tagged Norwegian. There are no
  barnesanger, and no Astrid S, Sigrid or Kygo. In practice Norwegian UltraStar content does not
  exist.
- **Synced lyrics: [LRCLIB](https://lrclib.net/docs.md) is good.** It had Astrid S, Sigrid, Kygo,
  Dagny, Marcus & Martinus, Emma Steinbakken, Karpe and Kaizers, and barnesanger such as Fader
  Jakob, Bæ bæ lille lam, Hjulene på bussen and Lille Petter Edderkopp. Missing: Unge Lyder,
  Ravi "Kevin".
- **Music Assistant has an
  [lrclib provider](https://github.com/music-assistant/server/tree/main/music_assistant/providers/lrclib)**
  (`metadata.lrc_lyrics`). It is throttled to one request every 30 s against the public API; its
  `api_url` can point at a self-hosted LRCLIB.
- **Qobuz has synced lyrics in its apps** (LyricFind, July 2026), but MA does not expose them.

## Copyright

Lyrics and melodies are protected works. Showing them at home from a lawful source is private use
(åndsverkloven § 26). Lyrics, .lrc and .txt files are never committed or served to anyone else.
Recordings of the children's voices are personal data, so they stay local.

## Vocal reduction (later)

- [audio-separator](https://github.com/nomadkaraoke/python-audio-separator) (MIT) wraps UVR models
  and Demucs.
- Demucs code is MIT, but the licence of its weights is unclear.
- On a CPU it takes about 1.5× the track length, so it would run as a batch job overnight on the
  server, for pinned albums only.

## Effects

[Tone.js](https://github.com/Tonejs/Tone.js) PitchShift (MIT) plus plain Web Audio for echo and
robot. Recording happens after the effects with MediaRecorder.

## Scoring (now an option)

There is no UltraStar note data for Norwegian songs. A reference melody can instead come from
pitch-tracking the separated vocal stem. That ties scoring to vocal separation, which is a later
step.

## Recommendation

Build "Synge" natively in the kiosk:
- Lyrics come from MA's `lrc_lyrics`, or LRCLIB directly with an identifying User-Agent.
- They are cached locally and kept out of git.
- The display scrolls in time with MA's playback position.
- Effects and recording happen in the page.

Pitch scoring comes later, from separated vocal stems.

## Self-hosting LRCLIB (investigated 2026-11-29): not now

- **What it costs:**
  - It starts empty. The only source is the public dump, which is
    [64 GB compressed](https://lrclib.net/db-dumps), about 300 GB unpacked (UNCONFIRMED), and
    refreshed by hand at irregular intervals.
  - It has no upstream fallback, so songs added after the dump are simply missing.
  - There is no published image.
  - The code and the dump must be upgraded together, or the database refuses to open.
  - The data licence is undefined.
- **What it would gain:** offline lookups and privacy (lrclib.net no longer sees which songs are
  looked up). Platebunken already fetches ahead and caches pinned albums, so for a few pinned
  albums the public API's limits (~90/min with an identifying User-Agent,
  [docs](https://lrclib.net/docs.md)) are irrelevant.
- **Music Assistant's 30 s throttle** applies only to the public URL
  ([provider source](https://github.com/music-assistant/server/blob/main/music_assistant/providers/lrclib/__init__.py)).
  To get past it without a mirror, point MA's `api_url` at a thin local cache, for example
  Platebunken serving its cached lyrics at an LRCLIB-shaped `/api/get` (untested idea).
- **Revisit only if** truly offline play of songs that were never fetched ahead matters, ~400 GB
  of disk is free, and monthly freshness is acceptable.
