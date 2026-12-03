# FOSS building blocks for the studio

Researched 2026-12-03 from READMEs, LICENSE files, the GitHub/Codeberg/npm APIs and project sites
(sources below). "Alive" means the last push or release date. Our repo is MIT, so anything bundled
into the page or shipped in the repo has to be MIT/BSD/Apache/ISC/CC0. A GPL program that runs as
**a separate process we don't ship** (for example a Debian package started over PipeWire) does not
change our licence. An AGPL/GPL library bundled into the page does.

## Findings

**Browser engine: Tone.js is the only library worth adopting.** It is MIT, very active (15.1.22,
pushed 2026-12-02, 15k stars), and covers the timing layer we would otherwise write ourselves.
`Transport` is a startable, loopable, BPM-rampable clock, and the looper (3) and 16-step grid (4)
need exactly that. Set `bpm` from the record's tempo. `Players`/`Sampler` pitch-map and trigger
buffers for (1) and the chopped pads (2), and `GrainPlayer`/`PitchShift` can fit a chop to a new
tempo. It runs on the page's existing `AudioContext`, so our voices and brickwall limiter stay. One
catch for (5): `Tone.Recorder` is "a wrapper around the MediaRecorder API … does not offer any
sample-accurate scheduling" (from its source), and it writes webm/opus. To record his own tracks,
store **events** (pad, note, velocity, step and transport time) and render them to WAV in an
`OfflineAudioContext`. We can re-render, edit and loop them, and they cost almost nothing to store
per profile. Capture audio only for the record bed or the mic.

**Samples (1): take CC0/public-domain packs, not a sample library.** smplr (MIT; README and
package.json, no LICENSE file; v1.3.0 on npm 2026-11-30) is a good player, but it loads samples
from the `smpldsnds` GitHub org at runtime, and their licences are mixed. Pick self-hosted packs:
VCSL (CC0), drum-machines (public domain), the Splendid Grand Piano (public-domain Akai samples)
and the Sonic Pi samples (CC0). **Avoid** `hydrogen-drum-samples` (GPL-2.0), the GPL-3 `.sf2`
files in `smpldsnds/soundfonts`, and WebAudioFont (library GPL-3.0, plus thousands of soundfonts
of mixed provenance). If we use smplr, load only the CC0/PD packs from our own server. The kiosk
must not depend on GitHub Pages.

**Chop (2): no permissive onset detector exists in the browser.** essentia.js is AGPL-3.0, and its
npm package was last published 2022. aubio has good onsets (`aubiocut` slices at onsets), but it is
GPL-3.0 with its last release in 2019 (0.4.9). meyda (MIT) only extracts features, and its last
release was 2024-04. Plan: a small spectral-flux onset picker in TypeScript, which is about the
size of our existing voice code, plus a permissive tempo library for bar alignment.
**web-audio-beat-detector** (MIT, 42 kB, v8.2.39 2026-08) has `guess()`, which returns the BPM *and*
the offset of the first beat, so we can cut "the last N bars" on the grid. **realtime-bpm-analyzer**
(Apache-2.0, zero dependencies, very active) has `analyzeFullBuffer()` and a **Python port** with
the same results. The Python port lets the kiosk helper read tempo straight from squeezelite's PCM
ring buffer and send it to the page. That covers the record's tempo for (3) and (4), too. If our own
onsets turn out poor, run `aubioonset` from Debian as a **subprocess** of the helper. That is
arm's-length use, and acceptable, but never `import aubio` into code we ship.

**Not adopted, browser:** Strudel/Tidal is AGPL-3.0. Its GitHub mirror is archived and work
continues on Codeberg. It is a live-coding environment, so its code and UI don't fit a 4-year-old.
Elementary Audio is MIT, but its last core release was 4.0.0 (2024-12) and the repo was last
touched 2026-01. It would replace our synthesis rather than add to it. WAM 2.0 is MIT, but the API
was last pushed 2023 and the SDK 2024. A plugin standard gives one app nothing. Faust→WASM
(compiler LGPL-2.1, libraries licensed per function: MIT/ISC/LGPL/STK; 2.95.5, 2026-11) is a good
**later** tool for a voice effect or a filter, but not needed now. Wavesurfer.js (BSD-3, v8.1.1) is
optional, only for a parent-facing view of chops in /admin.

**Native side: hosts for guitar/mic later, not a studio.** PipeWire's filter-chain module hosts LV2
directly (`type = lv2`, plugin URI from `lv2ls`). The Guitarix modules exist as LV2 plugins
(GPL-2+, Debian trixie ships 0.46.0). So once the PipeWire move is done, a guitar amp is a config
file and **no host at all**. If we need live parameter control, use mod-host (GPL-3.0, LV2 on JACK,
controlled over a socket, pushed 2026-11). Carla (GPL-2+, v2.5.10 2025-07) and MOD Desktop
(AGPL-3.0, 0.0.13) have bigger UIs than we need. Sushi (Elk) is now **AGPL-3.0** and built around
Elk OS and gRPC. It is overkill. All of these are separate processes, which licence-wise is fine.

**Whole platforms: no.** ZynthianOS (GPL-3.0, very active) ships as **Raspberry Pi arm64 images**
("Vangelis, Trixie arm64") with its own UI built around a V5 hardware kit. It would replace the
kiosk, the profiles and the crate instead of feeding them, and it doesn't target an x86 X270. norns
(GPL-3.0) is "primarily intended to run on a pi-based sound computer", and Organelle OS
(BSD-3, Pure Data patches) and Patchbox OS (Blokas, Pi) are tied to hardware the same way. Pure Data
(BSD) and SuperCollider (GPL-3.0, 3.14.1) are capable engines. Either one would move sound out of
the page, so we'd have to rebuild the UI ↔ engine bridge and lose Web Audio's easy sync with the
screen. Sonic Pi (MIT, though it links GPL-3 SuperCollider) is for typing code, but **its CC0
samples are worth taking**. The DAWs (LMMS GPL-2, last stable 2020; Ardour GPL-2; Zrythm AGPL-3+;
Bespoke GPL-3, v1.3.0 2024-12; Hydrogen GPL-2, 1.2.7 2026-10) are parent tools at best, far too
dense for him and heavy next to Chromium on an i7-7500U. Orca (MIT) is an esoteric grid language.

**Kid-focused projects: inspiration only.** The Chrome Music Lab repo (Apache-2.0, **archived**
2024) holds only the old experiments: arpeggios, chords, melodymaker, pianoroll, soundspinner and
others. **Song Maker and Kandinsky are not in it.** Its melodymaker/pianoroll code (Tone.js) can be
reused under Apache-2.0. BlokDust has come back as BlokDust 2 (v2.1.4 2026-11-30) but is
**AGPL-3.0**, so look, don't copy. scratch-vm (now in the scratch-editor monorepo) is
**AGPL-3.0**. We found no credible FOSS Incredibox-style or MPC/chopper web app. mloop is AGPL-3.0,
sg16-groovebox (MIT, 44 stars) is a reference at most, and loop-drop-app says "[unmaintained]".

## Summary table

Features: 1 samples, 2 chop, 3 looper, 4 step grid, 5 own tracks.

| Project | Gives us (1–5) | Licence | Alive (last release / push) | Fit & footprint | Verdict |
|---|---|---|---|---|---|
| Tone.js | 3, 4 (Transport), 1, 2 (Players/Sampler/GrainPlayer); 5 only via offline render | MIT | 15.1.22 2026-07 / 2026-12-02 | In-page, same AudioContext, light | **Adopt** |
| smplr | 1 (sampler, SFZ, sf2) | MIT (package.json) | v1.3.0 npm 2026-11-30 | In-page; fetches samples from GitHub unless self-hosted | Optional; CC0/PD packs only |
| CC0/PD packs (VCSL, drum-machines, Splendid piano, Sonic Pi) | 1 | CC0 / public domain | — | Self-hosted files | **Adopt** |
| web-audio-beat-detector | 2, 3: BPM + beat offset | MIT | v8.2.39 2026-08 | 42 kB, in-page | **Adopt** |
| realtime-bpm-analyzer | 2, 3: BPM, live or full buffer; Python port | Apache-2.0 | v6.3.1 2026-11 / 2026-12-03 | In-page or in the kiosk helper | **Adopt** (helper side) |
| essentia.js | 2: onsets, BPM | **AGPL-3.0** | npm 0.1.3 2022 | 10 MB WASM | No |
| aubio | 2: onsets, slicing | **GPL-3.0** | 0.4.9 2019 / 2026-04 | Native CLI | Fallback as subprocess only |
| meyda | features only | MIT | v5.6.3 2024-04 | In-page | No (no onsets, stale) |
| Wavesurfer.js | waveform/regions view | BSD-3 | 8.1.1 2026-11 | In-page | Optional, /admin only |
| Strudel / Tidal | patterns | **AGPL-3.0** | Codeberg active; GitHub archived | In-page, large | No |
| Elementary Audio | synth/DSP graph | MIT | core 4.0.0 2024-12 / 2026-01 | WASM in-page | No (replaces ours, slowing) |
| WebAudioFont | 1 | **GPL-3.0** + mixed sounds | no releases / 2026-09 | In-page | No |
| WAM 2.0 | plugin standard | MIT | API 2023, SDK 2024 | In-page | No |
| Faust → WASM | custom DSP | LGPL-2.1 compiler; libs per function | 2.95.5 2026-11 | Generated AudioWorklet | Later (voice FX) |
| PipeWire filter-chain + Guitarix LV2 | guitar amp, mic FX | GPL-2+ (separate process) | 0.47.0 2025-08 | Native, no extra host | **Later: adopt** |
| mod-host | LV2 host, socket control | GPL-3.0 (separate process) | pushed 2026-11 | Native, needs JACK | Later, if live control is needed |
| Carla / MOD Desktop / Sushi | LV2 hosting | GPL-2+ / AGPL-3 / **AGPL-3** | 2025-07 / 2026-10 / 2026-10 | Native, heavier | No |
| Zynthian | whole synth appliance | GPL-3.0 | active, arm64 Pi images | Replaces the kiosk | No |
| norns / Organelle / Patchbox | appliance OSes | GPL-3 / BSD-3 / mixed | active | Pi-specific hardware | No (ideas only) |
| Pure Data / SuperCollider | native engines | BSD / GPL-3 | active | Moves audio out of the page | No |
| Sonic Pi | samples | MIT (+GPL SC) | v5.0.0 2026-08 | Desktop app | Take its CC0 samples only |
| LMMS / Ardour / Zrythm / Bespoke / Hydrogen | DAWs | GPL-2 / GPL-2 / AGPL-3 / GPL-3 / GPL-2 | various | Heavy desktop UIs | No |
| Chrome Music Lab | reference code (no Song Maker/Kandinsky) | Apache-2.0 | archived 2024 | — | Read and borrow ideas |
| BlokDust 2, scratch-vm, mloop | kid/looper reference | **AGPL-3.0** | active | — | Look only |

## Recommendation

1. **Use libraries, not a platform.** Keep our page, MIDI bridge, voices and limiter, and add
   **Tone.js** as the clock and sample-playback layer. The looper and the step grid are
   `Transport` + `Loop`/`Sequence` with `bpm` taken from the record.
2. **Samples:** self-host a small curated set of **CC0/PD** packs (VCSL, drum-machines, Splendid
   piano, Sonic Pi), played through `Tone.Sampler`/`Players`. smplr is optional, and only with
   local packs. Record each pack's licence next to it.
3. **Chop:** the kiosk helper grabs the last N bars from the squeezelite ring buffer and finds the
   tempo with **realtime-bpm-analyzer** (Python, Apache-2.0). The page aligns to the beat with
   **web-audio-beat-detector** `guess()` (MIT) and slices with our own small spectral-flux onset
   picker into 16 pads, saved per profile. `aubioonset` as a subprocess is a fallback only.
4. **His own records:** store performances as events and render them to WAV offline. Don't rely
   on `Tone.Recorder`, which uses MediaRecorder and isn't sample-accurate.
5. **Guitar/mic later:** PipeWire filter-chain with the Guitarix LV2 plugins (separate process, so
   the GPL is fine). Add mod-host only if he needs live knobs.
6. **Do not adopt** Strudel, essentia.js, BlokDust, scratch-vm or mloop (all AGPL; copying any
   of them into the page would force the whole app to AGPL), WebAudioFont (GPL plus unclear sound
   provenance), Hydrogen kits or GPL soundfonts, or Zynthian/norns-type platforms (wrong hardware,
   and they would replace rather than extend Platebunken).

## Sources

- Tone.js: https://github.com/Tonejs/Tone.js (README; `Tone/component/channel/Recorder.ts`), https://www.npmjs.com/package/tone
- smplr: https://github.com/danigb/smplr, sample packs https://github.com/smpldsnds (VCSL, drum-machines, splendid-grand-piano, sonic-pi-samples, hydrogen-drum-samples, soundfonts READMEs)
- Elementary: https://github.com/elemaudio/elementary
- WebAudioFont: https://github.com/surikov/webaudiofont
- Strudel: https://codeberg.org/uzu/strudel (LICENSE), https://github.com/tidalcycles/strudel (archived)
- Web Audio Modules: https://github.com/webaudiomodules/api, https://github.com/webaudiomodules/sdk
- Faust: https://github.com/grame-cncm/faust (COPYING.txt), https://github.com/grame-cncm/faustlibraries
- essentia.js: https://github.com/MTG/essentia.js, https://essentia.upf.edu/licensing_information.html
- aubio: https://github.com/aubio/aubio
- web-audio-beat-detector: https://github.com/chrisguttandin/web-audio-beat-detector
- realtime-bpm-analyzer: https://github.com/dlepaux/realtime-bpm-analyzer
- meyda: https://github.com/meyda/meyda
- wavesurfer.js: https://github.com/katspaugh/wavesurfer.js
- PipeWire filter-chain: https://docs.pipewire.org/page_module_filter_chain.html
- Guitarix: https://github.com/brummer10/guitarix, Debian versions https://sources.debian.org/src/guitarix/
- mod-host: https://github.com/mod-audio/mod-host; MOD Desktop: https://github.com/mod-audio/mod-desktop
- Carla: https://github.com/falkTX/Carla; Sushi: https://github.com/elk-audio/sushi
- Zynthian: https://zynthian.org, https://wiki.zynthian.org/index.php/Zynthian_Software, https://github.com/zynthian/zynthian-ui
- norns: https://github.com/monome/norns; Organelle OS: https://github.com/critterandguitari/Organelle_OS; Patchbox: https://github.com/BlokasLabs/patchbox-os-gen
- Pure Data: https://github.com/pure-data/pure-data; SuperCollider: https://github.com/supercollider/supercollider; Sonic Pi: https://github.com/sonic-pi-net/sonic-pi (LICENSE.md); Orca: https://github.com/hundredrabbits/Orca
- LMMS: https://github.com/LMMS/lmms; Ardour: https://github.com/Ardour/ardour; Zrythm: https://github.com/zrythm/zrythm (LICENSES/); Bespoke: https://github.com/BespokeSynth/BespokeSynth; Hydrogen: https://github.com/hydrogen-music/hydrogen
- Chrome Music Lab: https://github.com/googlecreativelab/chrome-music-lab; BlokDust: https://github.com/BlokDust/BlokDust; scratch-vm: https://github.com/scratchfoundation/scratch-vm
- Chopper/groovebox search: https://github.com/gdamdam/mloop, https://github.com/garridocchristian-alt/sg16-groovebox, https://github.com/mmckegg/loop-drop-app
