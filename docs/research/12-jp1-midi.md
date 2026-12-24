# JAMJUM JP-1: what it sends over MIDI

Researched 2026-12-03 for reading the pad on the kiosk (Debian 13, kernel 6.12, ALSA raw MIDI).

**Bottom line:** there is little public documentation for the JP-1. The vendor manual exists, but
all copies (manuals.plus, the FCC filing on fccid.io) sit behind Cloudflare checks, and the maker's
site (kuwee.cn) could not be reached from here. Most of the hard numbers below come from the sibling
**JP-MINI**, which was measured carefully by a third party, and from one reverse-engineering write-up
of the JP-1's editor protocol. **Treat the note and CC map as a starting guess, and measure it when
the pad arrives** (see the last section).

Confidence tags: **[V]** vendor or manual text (often only seen as a search snippet), **[U]** user
report or third-party measurement of the JP-1 itself, **[S]** measured on the sibling JP-MINI and
assumed to carry over, **[I]** inferred.

## Identity

| Fact | Value | Conf. | Source |
|---|---|---|---|
| Maker | Zhuhai Kuwee Technology (brand JAMJUM), FCC ID 2A6PB-JP-1 | V | [1], [2] |
| Controls | 16 RGB velocity pads, 8 endless knobs, 6 programmable keys; PAD BANK and KNOB BANK buttons, 3 banks each (48 pads / 24 knobs) | V | [3], [4] |
| MCU | Holtek, read-protected firmware | U | [5] |
| Links | USB-C (wired MIDI) and Bluetooth LE MIDI | V | [3], [4] |
| BLE name | "JAMJUM JP-1" (manual: select "JAMJUM JP-1" when pairing) | V | [4] |
| Editor | KuSuite (Windows, macOS, Android, iOS), from kuwee.cn/download | U/S | [6], [7], [8] |

## 1. USB MIDI and naming

- **Class compliant, no driver: very likely [I].** It works over plain USB-MIDI captured with
  USBPcap and driven from Chrome's Web MIDI [5]. The JP-MINI from the same maker works on Ubuntu
  with `aseqdump` and no driver [8].
- **USB name: not found.** The JP-MINI reports manufacturer **KUWEE** and product **"JP-Mini"** [7].
  By analogy the JP-1 probably reports "JP-1" or "JP1" [S/I]. ALSA builds card and port names from
  those strings, so `/jp-?1|jamjum/i` should match "JP-1", "JP1" and the BLE name. It would **not**
  match a product string that only says "KUWEE" or "MIDI Pad". Add `kuwee` to the pattern as a
  cheap safety net, and log the real names on arrival.
- **VID/PID: not found.**
- **Several USB MIDI cables [S].** The JP-MINI exposes **three** MIDI ports each way (`JP-Mini`,
  `MIDIIN2 (JP-Mini)`, `MIDIIN3 (JP-Mini)`). In normal mode **every pad press goes out on ports 1
  and 2, about 9 ms apart**. With the per-pad "MCP / MCU" tick box set in KuSuite, the press goes
  out on port 3 only [7]. On ALSA, cables are subdevices of one rawmidi device, so
  `/dev/snd/midiC<n>D0` normally opens subdevice 0 and sees each press once. **If our code reads
  every port or sequencer client port, it must de-duplicate** (same message less than 20 ms apart
  on a sibling port) [I].
- **What the helper does (2026-12-03).** It reads every cable, because in MCP mode a press comes
  on cable 3 only. Checked in the kernel source (v6.12, `sound/core/rawmidi.c`): each open of the
  node takes the first input subdevice that nobody has open (`assign_substream`), and a
  non-blocking open fails with EBUSY when none is left (`snd_rawmidi_open`). So the helper opens
  the node until EBUSY and asks each descriptor which subdevice it got
  (`SNDRV_RAWMIDI_IOCTL_INFO`). alsa-lib's `hw:C,D,S` does the same job another way, through
  `SNDRV_CTL_IOCTL_RAWMIDI_PREFER_SUBDEVICE` on the control device. An input subdevice has one
  reader: a sequencer subscription opens it too (`seq_midi.c`, `midisynth_subscribe`), which is
  how WirePlumber's MIDI bridge can take the pads, so the audio role turns that bridge off while
  the studio is on. The page drops the echo (same message from a sibling cable of the same card
  within 30 ms). Not yet run against real hardware.

## 2. Pads: factory note map

The JP-1's factory map has not been published. The JP-MINI's map is below [S, from 7]. One JP-1
user confirms only that "notes on pads work fine" [U, 9].

| Bank | Pads 1–16 (bottom-left = pad 1, rows of four going up) | Channel |
|---|---|---|
| 1 | notes 36–51 | 10 (0x99 / 0x89) |
| 2 | notes 52–67 | 10 |
| 3 | notes 68–83 | 10 |

So row 1 (bottom) is 36 37 38 39, row 2 is 40–43, row 3 is 44–47, and row 4 (top) is 48–51
(row-major, bottom row first). The SMC-PAD and JP-MINI share these factory notes [8].

- **Bank switch changes the notes and keeps the channel.** It **sends no MIDI** [S, 7]. To know
  which bank is showing, use the note range (36–51 / 52–67 / 68–83). The editor's handshake can
  also reveal the active bank [U, 5].
- **Pad types** can be set per pad to note, CC, CC-toggle or program change, with channel, velocity
  range and colour [U, 5; S, 7].

## 3. Knobs

| Fact | Value | Conf. |
|---|---|---|
| Message | Control Change (configurable CC per knob, 3 knob banks) | V [3], U [5], U [9] |
| Default CC numbers | **unknown** | — |
| Encoding (absolute or relative; which relative scheme) | **unknown**; the hardware is endless ("360° free rotation" [4]) | — |
| Channel | unknown (the JP-MINI's keys use channel 1 [S]) | — |
| Program change on a knob | not possible; knobs and keys send CC, PC or MMC only | U [9] |

One JP-1 user mapped knobs to a CC scheme that expects absolute values or relative 63/65 steps.
They got **no response** [U, 9]. That suggests the factory knobs do not send what one would guess,
or send on another channel. **Measure this.** Our parser should accept absolute values, binary
offset (64 ± n) and two's complement (1–63 up, 65–127 down) until we know.

## 4. Velocity, aftertouch, note-off, keys

- **Velocity:** pads are velocity sensitive with adjustable velocity curves [V, 3]. In MCP mode the
  JP-MINI sends a fixed velocity of 127 [S, 7].
- **Note-off:** the JP-MINI sends **Note On with velocity 0**, not 0x8n [S, 7]. Handle both.
- **Aftertouch:** no source mentions it. Assume none [I].
- **Six keys:** they send CC, PC or MMC, **not notes** [U, 9]. On the JP-MINI, the keys send CC
  22/23/24 (short press) and 27/28/29 (long press), value 127 on channel 1, and **never send a
  release** [S, 7]. The JP-1 presumably uses a similar short/long scheme over six keys [I].
- **Shift, octave:** none is documented.

## 5. Configuration and SysEx

- **Editor:** KuSuite writes presets to the device. JamJum Studio (a third-party Web MIDI app in
  Chrome) does the same [5].
- **SysEx (JP-1, reverse-engineered) [U, 5]:** frames are `F0 78 32 …  F7`, with the payload as a
  7-bit LSB-first bitstream. Commands (packed form): `45 00 00 00 40 7F` opens an edit session
  (writes are ignored without it), `1D 0B …` selects a preset and dumps it, `4D 0A 04 …` writes the
  pad bank, `51 4A 02 …` writes the knob bank, `49 02 03 …` writes the keys, `45 3A 03 …` sets the
  RGB colours of the 16 pads, and `21 03 00 00 40 7F` saves to flash. Each block has its own
  checksum.
- **Same family as the JP-MINI [I]:** the JP-MINI frame is `78 59 CMD LEN(3, LE) PAYLOAD
  ~sum&0xFF`, packed LSB-first into 7-bit bytes [7]. Packing `78 59` that way gives exactly
  `78 32`, so both use the same framing.
- **LED colour without flashing [S]:** on the JP-MINI, command 0x51 sets pad colours in RAM (GRB
  order, 0–127). It has **no bank field**, so it paints the bank that is showing, and the colours
  are lost on power cycle. Plain note or CC feedback does **not** light the pads [7]. The JP-1's
  colour command is not yet decoded into readable fields. The public write-up gives only packed
  bytes and says "Repository coming soon" [5].
- **Decoded since (2026-12-24), from [JP-Pwned's notes](https://github.com/drcircuit/JP-Pwned/blob/main/docs/protocol.md)
  and [5], and checked against both projects' captures, not yet on our pad.** Every message is raw
  `78 59 CMD LEN(3, LE) PAYLOAD ~sum(PAYLOAD)&0xFF`, the same as the JP-MINI's, packed as above. HELLO is
  `11`, GOODBYE `75`, "which banks?" `66`, "your settings?" `67 [00]`, colours `51` (55 bytes: pad 0-15,
  sixteen GRB, the two bank keys), status `50` (32 bytes; byte 2 the pad bank, 3 the knob bank; sent back
  with another bank it changes it), save to flash `68`. The settings answer (`67`, 824 bytes) ends in the
  same checksum, which JP-Pwned lists as unknown. All of it on the third cable. The helper may send
  the first six and never `68` (`allowed` in platebunken-studio.py.j2). `67 [00]` may also *choose* preset 1
  [5]: watch for that in step 2 of scripts/pad-light-test.py.
- **Drum mode vs note mode:** neither exists. Each pad has its own type (note, CC, PC) [U, 5].

## 6. Power

- **Battery:** built-in, reportedly **2000 mAh**. The figure was seen only in a manual excerpt via
  search [V, 4]. The app shows battery level [V, 4].
- **Bus power draw, charge current, hub behaviour:** **not documented.** With a battery, plugging in
  over USB means **charging current on top of the MIDI load**. Expect possibly about 500 mA while
  charging, so use a powered hub or a direct port [I].
- Whether it stays on Bluetooth while also on USB, or whether BLE advertising stops when USB
  connects, is unknown.

## 7. Linux, ALSA and Chromium

- No JP-1-specific Linux reports were found. The JP-MINI works on Linux via ALSA and `aseqdump`
  with its "JP-Mini" port name [U/S, 8]. Its author notes that **after the pad is power-cycled, a
  script holding the port must be relaunched** [8]. **Our reader must reopen the device on
  hot-unplug and replug.**
- Chromium Web MIDI drives the JP-1 including SysEx [U, 5].
- Bank switches are silent, so a bank-aware UI has to infer the bank from note numbers [S].

## 8. Measured on the real JP-1 (kiosk-1, 2026-12-11)

`aseqdump` on the kiosk, with the owner at the pad, plus a photo of the top panel. This replaces
the guesses above wherever they differ; `src/ui/src/studio/midi.ts` `PAD_MAP` follows it.

- **USB:** `574b:4450`, manufacturer "KUWEE Technology", product "JP-1 Pad". Class compliant (USB
  Audio Control + MIDI Streaming, no driver). Three cables each way (`JP-1 Pad MIDI 1–3`).
  **Every message arrives on cables 1 and 2**; nothing came on cable 3.
- **Pads:** notes 36–51 on channel 10, pad 1 (printed "PAD 1") bottom-left, rows of four going
  up, 51 top-right. Note-off is `0x89` at velocity 0. Velocity 34–119 seen. A firm press also
  sends **polyphonic aftertouch** (about every 40 ms, up to 127) before the note-off. PAD BANK
  moves the pads to 52–67 / 68–83 and sends nothing itself.
- **Knobs:** CC 30–37 on channel 1, **absolute** 0–127, clamped at both ends (accelerated on a
  fast turn). KNOB BANK moves them to **CC 38–45 and 46–53**; each bank keeps its own value.
- **Keys** (two columns of three, top to bottom): ▶ CC 22, ■ CC 23, ● CC 24 send 127 only, no
  release; ‹ CC 19, BT CC 20, › CC 21 send 127 and then 0 on release. BT is the Bluetooth key.
- **No MIDI at all:** KNOB BANK, PAD BANK, FULL LEVEL, 16 LEVEL, SHIFT, NOTE REPEAT. SHIFT + a pad
  sets presets, velocity curves, swing, aftertouch on/off (pad 13), latch, LED brightness
  (DARK/ECO), sync and tap tempo; the knobs' printed second jobs (GATE, DIV, TEMPO, SWING) are
  note repeat's. **NOTE REPEAT was on** when it arrived: a held pad repeats.
- **Chromium in kiosk mode** hides the Web MIDI permission prompt, so a page using Web MIDI there
  waits for ever; the studio does not use Web MIDI (the helper reads ALSA).

## 9. Christmas Eve checklist (the pad's own settings)

He will find SHIFT. Before the pad is his, put it in a known state:
1. **NOTE REPEAT off** (its key is dark). It was on when it arrived.
2. **Aftertouch on** (SHIFT + PAD 13, "ATOUCH SW"): the studio's "wah" needs it.
3. **Velocity curve 1** (SHIFT + PAD 9) and FULL LEVEL / 16 LEVEL off, so the studio's own curve
   (`velocityFull`) is the only one.
4. **PAD BANK 1 and KNOB BANK 1** showing.
5. In /admin, the studio on, the mix in the middle, and a pad hit seen in the MIDI monitor.
If he changes any of it later, nothing breaks: banks, both knob banks and repeated hits are handled.

## 10. Still to measure on the kiosk

- The delay from a hit to the sound on the X270 with PipeWire (quantum 128): the MIDI monitor in
  /admin shows the browser's own figure; a phone recording of a tap and its sound shows the whole.
- Whether SYNC on the pad follows a MIDI clock (so its NOTE REPEAT could run at the loop's tempo).

## What we still must measure on arrival

1. `cat /proc/asound/cards`, `amidi -l`, `aconnect -l`, `lsusb -v` (VID:PID, manufacturer and
   product strings, number of MIDI cables). Confirm the regex, and add `kuwee` if needed.
2. `amidi -p hw:N,0,0 -d` (and `,0,1`, `,0,2`): which subdevice each press arrives on, and whether
   it is duplicated.
3. Every pad in each of banks 1–3: note numbers, channel, velocity range. Check the note-off form
   (0x8n or 0x9n with velocity 0).
4. Each knob, slowly and quickly in both directions, in each knob bank: CC number, channel, value
   pattern (absolute, 64±n, two's complement), and whether fast turns send larger steps.
5. All six keys, short and long press: message type, numbers, and whether a release is sent.
6. Whether pressing PAD BANK or KNOB BANK sends anything.
7. Current draw with a USB power meter: idle on battery-full, charging, and LEDs at full white.
   Behaviour on the kiosk's hub. Whether the pad auto-sleeps while on USB.
8. Unplug and replug while our reader is open: the device node returns and the reader recovers.
9. Optional: dump the factory preset with KuSuite and keep a copy before changing anything.

## Sources

1. FCC ID 2A6PB-JP-1, user manual (Zhuhai Kuwee Technology): <https://fccid.io/2A6PB-JP-1/User-Manual/User-Manual-8798278>. Only the search-result snippet was seen; the page is behind a bot check.
2. Maker's product page: <https://www.kuwee.cn/JP1>. Linked from [9]; could not be reached from here.
3. JAMJUM reseller listing: <https://jamjum-audio.com/jp-1-midi-controller-pa-low-latency/>. Marketing copy; it also claims a 3.5 mm output, which looks unreliable.
4. JP-1 manuals on manuals.plus: <https://manuals.plus/ae/1005010378774467>, <https://manuals.plus/ae/1005011587983586>, <https://manuals.plus/ae/1005010378688528>. Only search snippets were seen; the pages are behind a bot check.
5. JP-1 editor protocol reverse-engineering, "JamJum JP-1 Studio": <https://kirajav.dev/en/projects/jamjum-jp1/>
6. Third-party Linux port of KuSuite (keyboards, not the JP-1): <https://github.com/salmon85/kusuite-linux>
7. JP-MINI measurements (ports, MCP mode, note map, keys, LED SysEx): <https://github.com/nlpeeee/JAMJUM-JP-MINI-Serato-stem-control/blob/main/docs/jp-mini-findings.md> and its README
8. JP-MINI and SMC-PAD on Linux (`aseqdump`, factory notes 36–51 on channel 10, relaunch after power-cycle): <https://github.com/djfrodo/midi-to-keys>
9. JP-1 user report (pads send notes; six keys send CC, PC or MMC, no notes; knob CC mapping got no response): <https://github.com/profikid/fm1-break-choppah/issues/6>
