# ansible — the kiosk laptop

Configures the old laptop in `KID_ROOM`: WiFi, the audio player, and Chromium on the XFCE
session. Development happens on macOS; this machine is a deployment target.

```
cp inventory.example.yml inventory.yml
cp group_vars/kiosk.example.yml group_vars/kiosk.yml
$EDITOR inventory.yml group_vars/kiosk.yml

ansible-playbook site.yml --check --diff     # dry run, changes nothing
ansible-playbook site.yml
```

**`inventory.yml` and `group_vars/kiosk.yml` are gitignored and must stay that way.** They hold
a hostname, an address, an SSID and a PSK. The repo may be made public and carries none of it.

## Tags

```
--tags audio-list    print this machine's ALSA devices and mixers, change nothing
--tags network       WiFi profile, and check the router's reservation took
--tags audio         squeezelite, and the ALSA or PipeWire stack under it
--tags kiosk         Chromium, blanking, autologin
--tags firmware,gpu,hang,night,ssh,unused
                     what keeps the host itself in order (below)
```

## The address

**Nothing here sets a static address.** It is a DHCP reservation on the router, so the subnet
has one source of truth and a typo in a gateway cannot lock you out of a headless machine in a
bedroom. `kiosk_expected_ip` is used only to *check* the reservation took, and to display it in
the parent's settings screen.

The one thing that makes or breaks that reservation is in `roles/network`:
**`cloned-mac-address=permanent`.** NetworkManager randomises the WiFi MAC per connection by
default, and a reservation keyed to a MAC then never matches — the machine asks for a lease
under a new identity each time and silently gets a different address. It looks exactly like a
broken reservation and cannot be fixed on the router.

## Audio — the phono-out question

The laptop is not a Music Assistant player until squeezelite is running and **the slimproto
provider is enabled in Music Assistant**, which is a toggle on the HA host that Ansible cannot
reach. Until both are true, MA has no output on this machine and `squeezelite_output_device`
has nothing to act on.

Which device is "phono out" is a question for the machine, not for a doc:

```
ansible-playbook site.yml --tags audio-list
```

The built-in analog jack is usually on `hw:CARD=PCH`; the Klipsch over USB appears as its own
card. `squeezelite_mixer` matters as much — it is what lets Music Assistant move real hardware
volume, which is what makes the ceiling in `PRODUCT.md` a safety measure rather than a number
in a web page.

## Audio — ALSA or PipeWire (`audio_stack`)

`audio_stack` picks how squeezelite reaches the sound card. Set it in `group_vars/kiosk.yml`
(not only as a role default), so the kiosk role's freeze watch sees the same value.

- **`alsa`** (the default) is how the kiosk has always run: squeezelite is a system service
  that opens the card itself (`squeezelite_output_device`, exclusive), and PulseAudio is masked
  so it cannot take the card. Applying the playbook with this value changes nothing.
- **`pipewire`** is for the studio (`docs/plans/2026-11-29-studio-and-sibling.md` §1): the
  record, the page's Web Audio and later the guitar share one card. It installs PipeWire,
  WirePlumber, pipewire-pulse/-alsa/-jack, sets the graph to `audio_pipewire_rate` (48000) and
  `audio_pipewire_quantum` (128), turns on lingering for the kiosk user so its systemd manager
  runs from boot, and runs squeezelite as that user's **user service**
  (`~/.config/systemd/user/platebunken-squeezelite.service`) playing to the `pipewire` ALSA
  device. `-v` stays, so the visualiser works the same. PulseAudio stays masked under both:
  under pipewire it is pipewire-pulse that answers on the pulse socket. Volume is squeezelite's
  own software volume on its stream (`squeezelite_pipewire_mixer` is empty), so turning the
  record down does not turn the instruments down.

Trying PipeWire:

```
# group_vars/kiosk.yml
audio_stack: pipewire

ansible-playbook site.yml --tags audio,kiosk --check --diff   # read what it would do
ansible-playbook site.yml --tags audio,kiosk
```

Then on the kiosk, as the kiosk user: `systemctl --user status platebunken-squeezelite`,
`wpctl status` (squeezelite should be a stream on the default sink), play a record from Music
Assistant, and watch `/var/log/platebunken-freeze-watch.log`: under pipewire its line reads
`audio=<busiest card state> sink=<default sink state> slim=...`.

Rolling back:

```
# group_vars/kiosk.yml
audio_stack: alsa            # or delete the line

ansible-playbook site.yml --tags audio,kiosk
```

The alsa path notices the user service and undoes the pipewire path first: it stops and removes
the user squeezelite, masks WirePlumber and pipewire-pulse for the kiosk user, removes the clock
drop-in, and turns lingering off again if this playbook was what turned it on. Then it puts the
system service back and starts it. The PipeWire packages stay installed and inert; to remove
them too, `apt purge pipewire-pulse wireplumber pipewire-jack` afterwards.

## A socket that does not notice its plug (`audio_jack_is_the_speaker`)

Some laptops never see the plug in their headphone socket (`amixer -c PCH contents` keeps the socket's `Jack` control
at `off`), and PipeWire then plays through the laptop's own loudspeakers. If the child's speaker always stands in that
socket, set `audio_jack_is_the_speaker: true` in the kiosk's `host_vars` (pipewire only) and apply the `audio` tag. What
PipeWire calls "Speakers" is then the socket, and the laptop's own loudspeakers are off, also after a restart or a new USB
sound card. Check it without a sound: `amixer -c PCH sget Headphone` is at 100 % and on, `Speaker` is off. Use the card's
name, not `-c 0`: the numbers can change at boot.

The role also saves these levels where Debian keeps the mixer (`/var/lib/alsa/asound.state`). Debian puts that file back
when a sound card comes, and an old one would undo all this the next time the microphone is plugged in.

The built-in microphone is kept off the same way, on every pipewire kiosk (`kiosk_disable_internal_mic`, on by default):
`amixer -c PCH sget Capture` says `[off]`. The unit `platebunken-no-internal-mic` being active is no proof. USB
microphones are not touched.

With nothing in the socket the kiosk is silent. To undo it, take the line away and apply again.

## Karaoke (`kiosk_karaoke`)

Off by default. `kiosk_karaoke: true` in the host's `host_vars` lets the page open a USB microphone
and makes the visualiser feed keep the last 92 seconds of the record in memory, for recordings.
Apply with the `kiosk` tag. Turn Synge itself on in /admin.

The USB microphone's own buttons are left out of X on every kiosk (`xorg-10-kiosk.conf.j2`,
"platebunken microphone buttons"): they get stuck and send key presses with nobody there, so the
screen never went dark. X reads that file when it starts, so it takes a kiosk restart. To check
it, `grep "MIC VOX" /var/log/Xorg.0.log` shows no "Adding extended input device" after the restart.

## The studio's MIDI feed (`kiosk_studio`)

Off by default. `kiosk_studio: true` installs `platebunken-studio.py` and its system service: it
reads the USB pads and keyboard from `/dev/snd/midiC*D*` (looking again every
`kiosk_studio_rescan_seconds`, so hot-plug works) and sends each MIDI message to the page as a
4-byte binary frame (cable index, status, data1, data2) on `ws://127.0.0.1:kiosk_studio_port`
(8787). Only the kiosk's own origin may connect. The Chromium policy allows that address only
while it is on. `false` stops and removes it again.

It reads **every USB MIDI cable** of a device: cables are subdevices of one raw MIDI node, so the
helper opens each node until the kernel says EBUSY. Its log (`journalctl -u platebunken-studio`)
names each cable it got, and says once if something else holds one.

It also **lights the JP-1's pads**, when the parent has switched that on in /admin (off by default;
off, nothing is ever written to the pad). The page sends sixteen colours, and the helper writes them
to the pad's third USB cable: at most eight pictures a second, never waiting, and only to USB id
`574b:4450`. What may be written is an allow-list of six messages, asked about the finished bytes; the
command that saves to the pad's flash is not on it. The pad's own colours are read first and put back
when the page goes, the studio is off, or the service stops. Until then they are kept in
`/var/lib/platebunken-studio`, for after a crash. Before it is switched on, run
`scripts/pad-light-test.py` on the kiosk, by hand, beside the pad (its first lines say how).

Set `kiosk_studio` in `group_vars/kiosk.yml` or the host's `host_vars`, and apply the `audio` tag
with it: under `audio_stack: pipewire` the audio role then writes
`/etc/wireplumber/wireplumber.conf.d/50-platebunken-studio.conf`, which turns off WirePlumber's
ALSA MIDI monitor (`monitor.alsa-midi`) and restarts WirePlumber (the sound drops out for a
moment). Without that, WirePlumber's MIDI bridge can hold the pads' input and the helper gets
nothing. To check on the kiosk: `wpctl status` shows no `Midi-Bridge`, and the helper's log says
it reads every cable rather than "something else holds the rest".

`kiosk_audio_buffer_size` (default 0, Chromium's own choice) passes Chromium
`--audio-buffer-size`. 256 should about halve the delay from pad to sound, but nobody has
measured whether the X270 plays it without crackles: set it per host, and keep it only if
the stress test in research note 15 (real-time voice and latency, §1 test 6) is clean for half
an hour.

The parser, the cables and the send queue are tested against the template itself:

```
python3 -I -m unittest discover -s ansible/roles/kiosk/tests -v
```

## The synth (M-VAVE FM-1)

To the kiosk the synth is a keyboard, and to any computer it is a sound card as well: a speaker and a
microphone in one (`docs/research/26-fm1-synth.md` §4). As a sound card it could take the record away from
the real speaker, past the hearing limit. So under `audio_stack: pipewire` the audio role always writes
`/etc/wireplumber/wireplumber.conf.d/51-platebunken-synth.conf`, on every kiosk, studio or not. It matches the
synth's USB number (`4c4a:c755`) and nothing else, and restarts WirePlumber once, when the file is new.

**Before the synth is plugged in anywhere:**

1. *On the kiosk where the pads are:* nothing to set. `--tags audio` writes the rule, and `--tags kiosk` the MIDI
   helper that also says each device's USB number.
2. *On the wall's kiosk ("Synthen"):* `kiosk_studio: true` in its `host_vars`. That is the MIDI helper, its address in
   Chromium's allowlist, and WirePlumber's hands off the MIDI devices. It puts no studio on her wall.
3. Read what it would do, then do it, for one kiosk at a time and while nobody is listening (the sound drops out for
   a moment):

   ```
   ansible-playbook site.yml --tags audio,kiosk --limit <host> --check --diff
   ansible-playbook site.yml --tags audio,kiosk --limit <host>
   ```

4. **Listen to a record.** WirePlumber has been restarted. If the sound comes from the laptop and not from the speaker,
   see "A socket that does not notice its plug".
5. Restart Chromium on the wall's kiosk, so that it reads the new policy.

The run ends by checking that PipeWire has every sound card it had before, and not the synth, and says what it found. The same check on the kiosk, as the kiosk's user:

```
platebunken-synth-check
```

It only reads. With the synth unplugged it says that nothing is proved yet; **run it again with the synth plugged
in**. "The guard works" means that PipeWire does not have the synth; the lines under it say which sound cards it has. If
it says NOT kept out, pull the synth out and run `systemctl --user restart wireplumber`, then look once more.

**With the synth:** a USB cable that carries data, and a short 3.5 mm *stereo* plug left in its headphone socket: the
plug silences the synth's own speaker and leaves no place for headphones. Then switch "Synthen" on in /admin, on her
profile. The ten things to look at the first day are in `docs/research/26-fm1-synth.md` §8.

Nothing here can send to the synth: the helper opens every device for reading only. Its firmware updates come in as
SysEx over the same MIDI port, so nothing that writes to it may be added without the rules in §7.4 there.

The rule and the check are tested without a kiosk:

```
python3 -I -m unittest discover -s ansible/roles/audio/tests -v
```

## The host itself (`roles/base/tasks/care.yml`)

| Tag | Setting | What it does | Back again |
|---|---|---|---|
| `firmware` | none | adds Debian's firmware archive where it is missing | the copy beside `/etc/apt/sources.list` |
| `gpu` | `kiosk_nvidia_off` | an NVIDIA chip that draws nothing gets no driver | `false`, run, restart |
| `hang` | `kiosk_restart_when_hung` | a laptop that has frozen restarts itself | `false`, and remove the two files |
| `graphics` | `kiosk_graphics_max_mhz` | a lower top speed for the Intel chip, at once | `systemctl disable --now platebunken-graphics` |
| `graphics` | `kiosk_panel_self_refresh_off` | the panel does not refresh itself, from the next restart | `false`, run, restart |
| `recorder` | `kiosk_recorder` | a line a second to `/var/log/platebunken-recorder.log`, and the power button | `systemctl disable --now platebunken-recorder` |
| `night` | `kiosk_night_restart: "04:30"` | restarts at that hour if an update needs it and no music plays | `""`, run |
| `ssh` | `kiosk_ssh_keys_only` | no passwords over ssh | `false`, run |
| `unused` | `kiosk_unused_units` | printing, modem, network discovery and the like are masked | `systemctl unmask --now <unit>` |

`gpu` and the processor's fixes take effect at the next restart. After it, look at three things: the
screen's size (`xrandr`), the page, and `/sys/bus/pci/devices/<chip>/power_state`, which should say
`D3cold`. A chip without a driver that stays awake costs heat, and then `gpu` is not worth it.

With network discovery off the laptop no longer answers to `<hostname>.local`. Use its address.

## What this deliberately does not do

- **No static IP on the host.** See above.
- **No input lockdown.** §8's udev rules for the keyboard and trackpad are not here yet; the
  numeric-keypad decision comes first, and locking the keyboard on a machine still being set
  up is how you end up walking to a bedroom with a USB stick.
- **No Tailscale.** §8's parent access path, not yet built.
- **It does not purge XFCE.** It is the surface you debug this machine from.
