# Plan: the music studio, and a second child

Settled in a grilling session on 2026-11-29. Nothing here is live. All of it is developed on
`feature/studio-and-sibling`, and nothing is deployed or applied to the kiosk until the parent
says so. The record player as the younger child uses it today must not change.

## 0. Corrections to what the docs assumed

- **The speaker is a first-generation Marshall Stanmore**, not the Klipsch R-14PM that
  ARCHITECTURE §7 and `research/05-klipsch-local-audio.md` describe. It takes RCA, 3.5 mm and
  Bluetooth. It has **no USB audio input**, so "Klipsch over USB" is not an option.
- **The time-of-day volume ceiling is dropped.** The parent decided it is not important. A
  brickwall limiter stays on the *instruments* only, because a drum pad hit at full velocity
  makes sharp peaks that a record does not.

## 1. The studio (younger child, about 4)

### What it is

- A **studio mode inside Platebunken** on the existing kiosk. Records and instruments share
  one system so he can play along with his own crate.
- Built as its **own service** that talks to the page over a WebSocket. That way it can later
  move to a dedicated laptop or desktop session.
- **Free play only.** No scores, no lessons, no right or wrong. The rule that the device never
  asks the child a question still holds.
- He uses it **alone**. Hitting a pad makes a sound, with no setup step.

### Hardware

| Device | Role | Notes |
|---|---|---|
| JAMJUM JP-1 | 16 velocity pads × 3 banks, 8 endless knobs | USB-C and BLE MIDI. Its LEDs cannot follow the music live: colours are set through undocumented SysEx and saved to its flash. Whether it needs a driver is unconfirmed, so test on arrival. |
| Focusrite Scarlett 2i2 4th gen | Sound card (replaces the M-Track Duo) | Kernel driver from 6.8. Set direct monitoring to silent with alsa-scarlett-gui. Its line outs go to the Stanmore's RCA input. |
| Yamaha PSS-A50 | Keyboard | 37 mini keys, velocity-sensitive, USB-MIDI, and its own speaker when the kiosk is off. |
| Parent's electric guitar | Plugged permanently into Scarlett input 1 (Hi-Z) | |
| VISIONKEY-1 | Standalone toy, not wired in | It sends audio only, no MIDI. |
| Powered USB hub | | Bus-powered hubs drop MIDI devices. |

### Pads

- **Bank 1** is drums, **bank 2** is fun sounds (animals, vehicles, clips the parent records),
  **bank 3** is the notes of one scale, so it is always in tune.
- **Knobs** control effects: echo, filter, pitch, plus amp settings when the guitar is in use.
  They sound fun at any position.
- **Pads never control Platebunken.**

### Guitar

Three amps, shown as covers to tap: **Ren**, **Rock**, **Metal**. The JP-1 knobs drive the
amp's gain and tone and its effects.

### Records and instruments

The parent chooses one of three modes in `/admin`. The default is **mix**.

- **mix:** the record keeps playing and the instruments play on top of it.
- **duck:** the record's volume drops while he plays.
- **pause:** the record stops while he plays.

### Architecture (hybrid)

```
JP-1 ─┐                       kiosk (X270)
PSS-A50 ─┼─USB─► platebunken-studio (Python, like platebunken-vis)
         │        reads raw MIDI (/dev/snd/midiC*D*), WebSocket 127.0.0.1:8787
         │                         │
         │                         ▼
         │        kiosk page: Web Audio sampler (pads, keys) + AnalyserNode → visualiser
         │                         │ (Chromium → PipeWire)
Guitar ─► Scarlett in ─► PipeWire filter-chain/mod-host (LV2 amp)  ─┐
                                   squeezelite (records) → PipeWire ─┼─► Scarlett out ─► Stanmore RCA
                                                                     ┘
```

- **MIDI is read on the kiosk, not by the Node server.** The server runs on the docker host,
  and the instruments are plugged into the kiosk. The helper is a small stdlib Python service
  in the same shape as `platebunken-vis`: loopback-only, it checks the request's origin, and it
  sends MIDI as small binary frames. This also avoids Chromium's Web MIDI permission prompt,
  which has had no policy to suppress it since Chrome 124.
- **Pads and keys play in the page.** Web Audio with MIT/CC0 samples (MuseScore_General or
  FluidR3_GM, plus CC0 kits). Latency only matters on output, where 20–30 ms is fine for a
  child. Still to measure on the X270.
- **The guitar plays natively.** Through the browser it would arrive 20–40 ms late, which feels
  wrong to the player. PipeWire at quantum 128 gives about 8–10 ms. Guitarix LV2 runs in
  filter-chain or in mod-host. Whether Guitarix runs inside filter-chain is unproven, so
  mod-host is the fallback.
- **squeezelite moves onto PipeWire.** This reverses c7abd82, where PulseAudio was masked
  because it took the sound card. It sits behind one Ansible variable,
  `audio_stack: alsa | pipewire`, which defaults to `alsa`, so the kiosk is unchanged until the
  parent flips it. Test it before Christmas, with the freeze-watch log as the guard.
- **Mix, duck and pause are done by the server/helper.** Duck sets the volume on squeezelite's
  stream, and pause goes through Music Assistant. WirePlumber's role policy is not used,
  because an AudioContext that is always open would keep the record ducked.
- **Recording**, later: `pw-record` from a studio sink makes "his own records". These go
  straight into his crate. The approval gate is skipped for them, because they are his.

### For 24 December

1. The PipeWire switch, tested on the kiosk while the new hardware is still boxed.
2. JP-1 bank 1 plays drums over a playing record. The visualiser reacts.
3. Then the keyboard. The guitar and recording come after Christmas.

## 2. The older child (7)

- **One server with profiles.** Each child has their own crate, theme, stats and gate. Moving
  to local Docker on each laptop is parked; the server stays where it is for now.
- **Her gate:** she can play anything on Qobuz that is not explicit (`metadata.explicit`, from
  Qobuz's `parental_warning`). She pins records to her own wall. The parent gets a weekly
  digest with **block** buttons, and anything blocked disappears for good, including from
  search. **The younger child keeps the full approval gate.**
- **Her interface:** same visual language. Text and search are allowed, as per-profile
  switches. She is still never asked a question.
- **Shelves:**
  - Music.
  - NRK Radio, through Music Assistant's Radio Browser provider.
  - NRK hørespill and podcasts as RSS feeds, including Supernytt forklarer.
  - Audiobooks from Audiobookshelf on the NAS.
  - The parent chooses which stations and podcasts appear.
- **Speaker and laptop:** a Stanmore III. On 24 December it plays over Bluetooth from a phone.
  The laptop comes later and connects through its 3.5 mm jack to the speaker's RCA input. The
  same Ansible roles apply.
- **School work and news** come later, in a separate locked-down session, not inside Platebunken.
- **The siblings' crates stay separate.**

## 2b. Karaoke and microphones (decided 2026-11-29)

- **Younger child: "sing along".** The microphone plays over the record. Voice effects (echo,
  robot, chipmunk, giant) are covers to tap, and there is no text. This is the studio again,
  with the mic as one more instrument.
- **Older child: both modes.**
  - A "Synge" view on now-playing with synced lyrics. The likely source is LRCLIB; check it, and
  check whether Music Assistant already provides lyrics. The button is hidden on songs that have
  no synced lyrics.
  - The same just-for-fun voice-effects mode.
- **Vocal removal: not now.** Singing over the original comes first. Later, stem separation
  (e.g. Demucs) can run offline on the server, for songs the parent marks.
- **Recording:** both children's songs are recorded through the same path as the studio's
  "his own records". Each child gets their own shelf of recordings.
- **Microphones:**
  - **His room:** a dynamic XLR mic on a desk stand at child height, plugged into Scarlett input 2.
  - **Her room:** a USB microphone, bought with her laptop.
- **Disco light:** parked on the roadmap (see §3).

## 3. Open, to grill later

- Her laptop and the school session.
- Local Docker vs the hosted server.
- A shelf of records shared from his sister.
- A keyboard whose keys the computer can light (Casio LK-S250) when he is 6–7.
- Music videos (research started 2026-11-29: Jellyfin locally vs YouTube embed).
- **Roadmap, parked by the parent on 2026-11-29: a disco light per room.** The preferred design is a WLED strip
  that follows the record: `platebunken-vis` sends Audio Sync packets, and the server switches HA scripts. Children-safe
  flash limits apply. See `research/09-disco-light.md`. Open questions: D1, which lights are in the rooms now; D2, who
  switches it on; D3, when it ships.

## 4. Prototypes on this branch

- `npm run proto:studio`: three studio screens with working Web Audio pads. Questions it
  answers: what the studio looks like, and whether browser audio feels right on the X270.
- `npm run proto:shelves`: three takes on the older child's home screen (music, radio, books).

Both are throwaway work. Before merging, move them to a `prototype/*` branch and keep only the
decisions they settled.
