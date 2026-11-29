# A disco light in each room, through Home Assistant

Researched 2026-11-29. Nothing is decided yet.

## Options

| Approach | How it follows the music | Effort | Notes |
|---|---|---|---|
| Server → HA `light.turn_on` | 1–2 updates/s with `transition` ≥ 0.5 s. That gives a slow colour drift, not beat sync. | Low | Hue bridge handles about 10 commands/s to lights and about 1/s to groups (from forum quotes, unconfirmed). ZHA warns that repeated group broadcasts flood the network ([ZHA](https://www.home-assistant.io/integrations/zha/)). |
| Built-in effects switched per record | Not at all; the effect is just on or off | Lowest | Works with any light. WLED presets, Hue dynamic scenes. |
| **WLED AudioReactive, Audio Sync receive** | **Exactly what is playing, near-zero latency** | Medium | `platebunken-vis` folds its spectrum into 16 bands and multicasts V2 packets. |
| Hue Entertainment API | 25–50 Hz streaming | Medium–high | HA core doesn't stream it. Music Assistant's Hue sync plugin follows Sendspin players only, not squeezelite ([MA](https://music-assistant.io/plugins/hue-entertainment/)). One area per bridge at a time. |
| Controller with its own mic | Reacts to the room, including talking | None | Not tied to Platebunken. |

## WLED Audio Sync V2 packet

From the WLED source, [`audio_reactive.cpp`](https://github.com/wled/WLED/blob/main/usermods/audioreactive_v1/audio_reactive.cpp), and the docs at [kno.wled.ge](https://kno.wled.ge/advanced/audio-reactive/).

- **Address:** UDP multicast 239.0.0.1. The port is 11988 by default and can be changed, so give each room its own port.
- **Packet:** 44 bytes, little-endian, packed: `struct.pack('<6s2xffBB16BHff', b'00002', raw, smooth, peak, 0, *bands16, 0, magnitude, peak_hz)`.
- **Bands:** exactly 16 GEQ bands, each 0–254. The receiver checks both the size and the header.
- **Timing:** 30 packets/s is fine. The receiver shows "receiving" for 2.5 s after the last packet.
- **Firmware:** the official ESP32 builds include audioreactive. Out-of-tree "Audioreactive V2" may change the format, so pin the firmware version.
- **HA's WLED integration** exposes presets, effects, an "Audio reactive" on/off switch, speed and intensity ([HA WLED](https://www.home-assistant.io/integrations/wled/)). It does not expose the sync mode or port; set those once in the WLED UI.

## Safety (children's rooms)

- WCAG 2.3.1 allows at most 3 flashes per second, and treats saturated red (R/(R+G+B) ≥ 0.8) as a stricter case ([W3C](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html)). A room light covers the whole field of view, so the rule's small-area exemption doesn't apply.
- Caps, enforced when sending:
  - At most 2 large brightness swings per second.
  - Brightness changes by at most 25% per 100 ms.
  - No alternating saturated red.
  - Master brightness at most 40–50%; also set WLED's current limiter (ABL).
- Use an allow-list of effects, never strobe or flash effects, and cap speed and intensity. WLED's own effects can strobe even when our input to them is gentle.
- The parent switches it on per room. Quiet hours turn it off and fade to warm white.
- Hardware: an enclosed 5 V power supply, the strip in an aluminium channel with a diffuser, mounted out of reach.

## Hardware candidates (prices from the vendors' sites, not converted at a checked rate)

- Athom WLED ESP32 music controller: US$19.53 ([athom.tech](https://www.athom.tech/blank-1/wled-esp32-music-addressable-led-strip-controller)).
- QuinLED Dig-Uno v4: €39.99, the most robust option ([quinled.shop](https://quinled.shop/product/dig-uno/)).
- GLEDOPTO GL-C-015WL-M: €18.53 ([superlightingled.com](https://www.superlightingled.com/wled-esp32-addressable-wifi-music-controller-with-microphone-inside-p-6170.html?currency=EUR)).
- A WS2812B or SK6812 RGBW strip, 60 LEDs per metre, 2–3 m, and an enclosed 5 V 4–6 A power adapter. Prices not checked.

## Recommendation

Put a WLED ESP32 strip in each room, set to Audio Sync receive on that room's own port.
`platebunken-vis` sends the room's spectrum, applying the safety caps itself before it sends.
The server switches each room's HA script (`disco_on` / `calm` / `off`) per record, behind a
parent toggle and quiet hours. The HA scripts hold the entity IDs, so the repo never contains
them. Existing Hue or Zigbee bulbs only get the switched effects.
