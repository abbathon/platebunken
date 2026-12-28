# Her room light

Her own lights, controlled from her wall (plan §10). **No real entity id, room name or
address appears in this file**; every `light.<…>` and `sensor.<…>` below is a placeholder.

## Setting it up

1. `/admin` → her Oppsett → **Lysene på rommet hennes**: tick her lights, **one by one**.
   Never tick a Hue room or an HA light group (the owner's rule): each light gets only what it
   can show, and that only works light by light.
2. Leave **Lysstyring** on if she may change them, and **Fest** on if the Fest tile may run.
3. Edit the moods (name, level 1–100 %, and a colour or a white of 2000–6500 K). At most eight.
   A mood can also be a **scene in HA** ("Scene i HA"): HA sets her lights the way the scene
   says, and the colour you pick is only the tile's colour on her wall. Make the scene over her
   lights one by one, not over a group.

The server needs nothing new in `.env`: it uses `HA_URL` and `PLATEBUNKEN_HA_TOKEN`, as the
weather and the voice do. That token's user is not an admin; on 2026-12-05 it was checked that
such a user may call light services and subscribe to light state over HA's websocket.

## What she gets on the wall

A light chip by the clock; **F** (or the chip) opens the light sheet (**L** is the games):

- on / off, lighter / darker (six steps, 5 % to 100 %; down never turns them off);
- the moods, as tiles in their own colour;
- colours and whites (colours go only to the lights that can show one);
- **Plate**: the colour lights follow the cover of the record that is playing;
- **Fest**: a slow colour drift while music plays. One change per 4 s, 3 s fades, no red, no
  device effects, at most 50 % (or her own level, if lower). It stops 15 s after the music
  stops and puts her lights back as they were.

The sheet shows the lights as they really are, also when a switch or the HA app changed them.

## The room, drawn

Both children can have their own room as a drawing with its lamps to press (since 0.9.77). It is off
until the parent turns it on, and each kiosk has its own room only.

- **Her wall:** the drawing lies on top of the light sheet, with the moods and colours under it.
- **His crate:** a bulb last on the right (its number is its key) opens the room over the whole screen.
  Arrows go from lamp to lamp, Enter switches it, Esc goes back; a button in the corner takes them all.
  It has no moods, no colours and no words. It is awake after bedtime too, as the light sheet is.

A press shows at once. If the lamp has not followed in five seconds the drawing goes back to what is
true, and a lamp that cannot be switched now (no contact, or Lysstyring off) shakes its head.

1. **The drawing** is an SVG on the server, beside the store: `<data>/rooms/<profile id>.svg`. Never in
   the repo: it shows a child's real room. Put a new one there and the kiosks have it within a minute.
2. `/admin` → the child's Oppsett → **Lys**: tick the lights, choose which light each lamp in the drawing
   is ("Bare pynt" for one that is none), and tick **Vis rommet**.

What a drawing must have: `class="lamp" data-lamp="<key>" aria-label="<name>"` on each lamp, with a shape
of class `hit` in it that says where to press, and its light following the CSS variables `--<key>` (0 to 1)
and `--<key>-c` (a colour). `class="jul"` is there from 1 December to 13 January, and `data-sving="x y"`
swings. One with a script, a handler, a picture or a link in it is not shown, and the log says why.

## In Home Assistant

On each child's Platebunken device (MQTT) once lights are chosen, beside the alarm (his has no Fest):

| Entity | Kind | What it does |
|---|---|---|
| Lysstyring | switch | Off: the wall shows her lights but she cannot change them (e.g. off at bedtime from an automation). |
| Fest tillatt | switch | Off: Fest stops at once (her lights are put back) and cannot start. |
| Lys | event | What she pressed: `on`, `off`, `brighter`, `darker`, `mood`, `colour`, `white`, `plate`, `fest`, `lamp` (one in the drawing). |
| Tilstand | sensor | The alarm's phase. While it is `lyser`, its attributes `sunrise_start` and `sunrise_full` give the wall's sunrise (ISO times). |

## The alarm sunrise (HA manages it)

Platebunken does not ramp the lamps itself. When her alarm's "light first" begins, the phase
turns `lyser` ten minutes before the sound, and the wall eases from dusk to day. An HA
automation can do the same with her lamps. A starting point (check it in the automation
editor; written for HA's 2024.10+ syntax):

```yaml
alias: Platebunken – sunrise in her room
mode: restart
triggers:
  - trigger: state
    entity_id: sensor.<her_wall>_tilstand
    to: lyser
actions:
  - variables:
      lamps: [light.<lamp_1>, light.<lamp_2>, light.<strip_1>]
      seconds: >-
        {{ [ (as_datetime(state_attr('sensor.<her_wall>_tilstand', 'sunrise_full')) - now()).total_seconds() | int, 1 ] | max }}
  - action: light.turn_on
    target: { entity_id: "{{ lamps }}" }
    data: { color_temp_kelvin: 2000, brightness_pct: 1 }
  - delay: 2
  - action: light.turn_on
    target: { entity_id: "{{ lamps }}" }
    data: { color_temp_kelvin: 4000, brightness_pct: 100, transition: "{{ seconds }}" }
```

Notes:

- If she presses her light during the sunrise, her press wins: a new `turn_on` ends the
  transition where it is.
- Not every light honours a ten-minute `transition` (some jump straight to the end). For one
  that does not, use a `repeat` with small steps a few seconds apart instead.
- Snooze and stop need nothing: the room is already light. An automation on the **Vekking**
  event (`stopped`) can switch the lamps to a daytime mood if wanted.

## The smart switch (backlog)

A switch by her door works through HA, not the Hue bridge: an automation maps its presses to
her lights (and optionally to the alarm's Slumre / Stopp). It works even when Lysstyring is off.
Her wall shows what the switch did within a second.
