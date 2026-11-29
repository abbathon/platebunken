# A keyboard whose keys the computer can light (older child)

Researched 2026-11-29. Practice modes, scoring and games are per-profile options, off by default,
and shown only when the hardware is present (plan §2d).

## Keyboards

| Model | How the lights are driven | Keys | NOK |
|---|---|---|---|
| Casio LK-S450 | "MIDI IN Navigate" with selectable right-hand and left-hand channels. "Right Hand Off" mutes the lit part (option name; UNCONFIRMED). | 61 full-size, touch-sensitive, speakers | 3 297 Evenstad, 3 395 [4Sound](https://www.4sound.no/casiotone-lk-s450-keyboard) |
| Casio LK-S250 | Same scheme, manual p.EN-38 ([manualslib](https://www.manualslib.com/manual/3282459/Casio-Lk-S250.html?page=39)). Forum default: channel 4 right hand, channel 3 left hand. | 61 keys, speakers, batteries | 2 444 [Thomann](https://www.thomannmusic.no/casio_lk_250.htm) |
| Yamaha EZ-300 / EZ-310 | Note-ons on "Light Part" channels, functions 037–039 ([EZ-300 manual](https://ca.yamaha.com/files/download/other_assets/5/1350755/ez300_en_single_om_c0.pdf) p.36/62). EZ-310 UNCONFIRMED. | 61 keys, speakers | EZ-310 ~2 080–2 845 |
| ROLI LUMI / Piano M | Reverse-engineered SysEx, which a firmware update reportedly broke | 24 mini keys | not sold in Norway |
| PartyKeys, The ONE | No published protocol | | avoid |

Linux: both brands are generic USB-MIDI. No Linux test report exists for either, so run
`aconnect -l` on the kiosk to check.

DIY alternative: an LED strip over any keyboard, either
[Piano-LED-Visualizer](https://github.com/onlaj/Piano-LED-Visualizer) (MIT) or WLED on an ESP32
driven by the server. About 1 000–1 500 NOK and a weekend's work.

## Software

[@tonejs/midi](https://github.com/Tonejs/Midi) (MIT) parses .mid files into timed notes, which is
all the page needs. The following are GPL and serve only as design references:
[Neothesia](https://github.com/PolyMeilex/Neothesia), [Sightread](https://github.com/sightread/sightread),
PianoBooster.

How "Følg lysene" (follow the lights) would work:
1. The page plays the song.
2. Light events go to `platebunken-studio`.
3. The helper writes note-ons on the Navigate channels to the keyboard's `/dev/snd/midiC*D*`.
4. Her own playing comes back on the existing input path.

The helper re-sends its setup when the keyboard connects, and sends all-notes-off when it
disconnects.

## Songs

- **In the repo:** only our own MIDI encodings of public-domain melodies (Norway: life + 70
  years). Examples: Fader Jakob, Bæ bæ lille lam, Mikkel rev, Kjerringa med staven, Ode to Joy.
  Keep a licence manifest for each file.
- **NAS only:**
  - Prøysen, protected until 2040.
  - Egner, protected until 2060.
  - All pop.
  - MuseScore community scores.

## Pedagogy

Full-size keys at 7. The evidence for learning by lights is thin and mostly from adults:
- [P.I.A.N.O., Ulm 2014](https://www.uni-ulm.de/fileadmin/website_uni_ulm/iui.inst.100/1-hci/hci-paper/2014/2014-gugenheimer-piano.pdf)
- [Springer 2024](https://link.springer.com/article/10.1007/s10055-024-00953-w)

Lights are a starting ramp, not a way to learn to read music.

## Recommendation

- **Casio LK-S450.** The LK-S250 is the budget option with the same scheme.
- **Software:** a "Følg lysene" mode in the Platebunken page, with wait mode and scoring as
  per-profile options.
