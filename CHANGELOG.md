# Changelog

Notable changes to Platebunken. Versions match the git tags, which build the image.
Earlier versions (up to 0.8.0) are described in their commit messages and tags.

## [Unreleased] — `feature/studio-and-sibling`

Nothing here is deployed. See `docs/plans/2026-11-29-studio-and-sibling.md`.

### Added
- Plan for a music studio inside Platebunken (pads, keyboard, guitar) and for a second child's profile.
- This changelog.
- Ansible: an `audio_stack` switch (`alsa` | `pipewire`). The default, `alsa`, is unchanged
  behaviour; `pipewire` runs squeezelite as the kiosk user's service through PipeWire (48 kHz,
  quantum 128), and setting it back to `alsa` undoes that. Not applied to the kiosk.
- Ansible: `platebunken-studio`, a small helper that passes the USB pads' and keyboard's MIDI to
  the page over a loopback WebSocket (port 8787). Off by default (`kiosk_studio: false`).
- Studio core (`src/ui/src/studio/`), behind a new setting that is off by default, so the kiosk
  is unchanged until it is turned on. It reads the MIDI helper's frames, tells the pads from a
  keyboard by name, and plays bank 1 drums, bank 2 fun sounds, bank 3 a pentatonic mallet and a
  ten-voice polysynth in Web Audio through a brickwall limiter (ceiling −1 dBFS). The sounds are
  synthesised for now; a bank can be swapped for samples without the engine changing. The
  JP-1's note map is a guess, kept in one constant (`PAD_MAP` in `midi.ts`) until the
  hardware arrives. The visualiser also draws what the instruments play. The studio's own
  screen is not built yet.
- Settings → Lyd: Studio on/off (default off), and what the record does while he plays: mix
  (default), duck (by 25/50/75 %) or pause. Duck and pause are done by the server to the Music
  Assistant player (`POST /api/studio/activity`), and the record is always put back: on idle,
  8 s after the page's last report, at the next boot, and when the settings change. Duck is
  only right under `audio_stack: pipewire`.
- Prototype: three studio screens with live Web Audio pads (`npm run proto:studio`) — throwaway.
- Prototype: three home screens for the older child's profile (`npm run proto:shelves`) — throwaway.
- Profiles (`feature/profiles`, design in the plan's §5). One server, a gate per child. **Schema
  v7**, additive: `profile.gate` (`approval` | `open-with-review`), `profile.text_on` /
  `search_on`, `profile_setting`, `block`, and two triggers that keep each gate in the database.
  Existing rows are untouched, and the existing profile stays `approval` with text and search
  off. Back up with `pb backup` before deploying.
- A kiosk is bound to a profile by its launch URL, `/?profile=<id>`, which sets a cookie. A
  request that names no profile gets the default profile (`PROFILE_ID`), exactly as before.
- The open gate: plays and pins (`POST /api/pin`) only records Qobuz marks clean. An unmarked
  record counts as explicit.
- A block list for both children (`/api/blocks`). It hides an artist or a record from crates,
  shelves, the review queue, pins and her play path. Unblocking puts everything back.
- `GET /api/profile`, `GET /api/profiles`, `GET /api/review/digest?profile=&days=`: data for her
  page and for the parent's weekly digest. The page does not use them yet.
- `pb profiles` and `pb profile <id> --label --gate [--text] [--search]`, the only way to set a
  gate.

### Changed
- Docs: the kiosk's speaker is a Marshall Stanmore (RCA), not the Klipsch R-14PM.
- Docs: the time-of-day volume ceiling is dropped; instruments get a limiter instead.
