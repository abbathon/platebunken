# Our own player for the games room

2026-12-25. Replaces RomM's web page in a frame (`src/ui/src/games/play.ts`, `src/server/romm.ts`). Off until a parent
ticks it, as before.

## Why

RomM's page in a frame could not be made a child's page. It is blocked by the kiosks' browser policy, it covers the way
home with its full screen, it asks "leave the page?", its menus are English, and its login runs out.

## How

```
RomM ──(token)── Platebunken's server ── /games/play, our page ── the console's core, in our page
 games, covers,        hands through:         buttons, sound, saves,
 the emulator's files  one game, one core     the way home
```

- **The console** is a libretro core built for the browser by the EmulatorJS project. We call the core directly
  (`games/core.ts`). EmulatorJS's own page, with its menus, keys and update check, is not loaded.
- **Licence.** The cores are GPL, and some forbid commercial use. None of it is in this repository or in our image: RomM's
  own image carries the files, and the server hands them through (`/games/emu/`), only the few names it knows. No new
  volume, no compose change. If RomM is away there are no games either, so nothing is lost by it.
- **Nothing from outside.** The page's content policy allows our own origin and nothing else.

## What a child has

| | keys | pad | finger |
|---|---|---|---|
| Home | Esc | Select and Start held for 2 s, or its Home button | the house in the corner, held |
| Pause | Space | | a tap on the game |
| Volume | + and − | | on the pause page |
| The game | arrows, Z X A S Q W, Enter, Backspace | by place, not by letter | |

- **The volume** is the kiosk's own steps, curve and limit, the same as his videos. Everything the core plays goes through
  one gain of ours, which is there before the core makes its first sound and starts at nothing.
- **It keeps his place.** On the way out, at a pause, and every two minutes, the exact moment goes to the server
  (`game_save`, one row for each child and game, with the core that made it). Next time he is where he was. "Start på nytt"
  on the pause page begins the game again; what the cartridge itself had kept stays.
- **Nobody there.** After ten minutes without a press it saves and goes home, and the screen may go dark. The core asks
  for the screen to stay on for as long as it runs, so that is taken from it.
- **When something fails** there is a sleeping picture and the way home. Never code, never English, never black.

## What is on the shelf

Only what will start: consoles we have a core for, and games whose file RomM really hands out (asked in the background).
Nintendo 64 waits until it is measured on the older child's laptop. PlayStation is left out: 300 to 600 MB for each game.

## Kiosk

Nothing to change for the player. The play page's stage is called `#app`, so kiosk-1's freeze watch sees a page that is
alive. A Nintendo pad over Bluetooth is another matter: Chromium opens those as raw HID devices, which the kiosk's
user may not. The same pad as an Xbox pad (its other mode, or by cable) takes the ordinary way.
