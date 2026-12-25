"""The output for a laptop that does not notice its plug, tested against the file Ansible installs.

    python3 -I -m unittest discover -s ansible/roles/audio/tests -v

PipeWire is not here. What it does with the file was seen on the kiosk itself (2026-12-25); this keeps the
parts that decide which loudspeaker sounds, and that no other card gets the output.
"""
import pathlib
import re
import unittest

ROLE = pathlib.Path(__file__).resolve().parent.parent
FILE = ROLE / "files" / "analog-output-speaker.conf"


def sections(text):
    out, now = {}, None
    for line in text.splitlines():
        line = line.split("#")[0].strip()
        if m := re.fullmatch(r"\[(.+)\]", line):
            now = out.setdefault(m[1], {})
        elif "=" in line and not line.startswith(".include"):
            k, v = line.split("=", 1)
            now[k.strip()] = v.strip()
    return out


class TheSocketIsTheSpeaker(unittest.TestCase):
    def setUp(self):
        self.text = FILE.read_text()
        self.s = sections(self.text)

    def test_the_socket_sounds_and_the_laptop_does_not(self):
        self.assertEqual((self.s["Element Headphone"]["switch"], self.s["Element Headphone"]["volume"]), ("mute", "merge"))
        self.assertEqual((self.s["Element Speaker"]["switch"], self.s["Element Speaker"]["volume"]), ("off", "off"))

    def test_it_is_never_unplugged(self):
        self.assertEqual([n for n in self.s if n.startswith("Jack")], [])

    def test_only_a_card_with_its_own_loudspeakers_gets_it(self):
        # A USB microphone with a headphone socket has "Headphone" and no "Speaker".
        need = [n for n, v in self.s.items() if any(k.startswith("required") for k in v)]
        self.assertEqual(need, ["Element Speaker"])

    def test_the_common_part_is_found_from_etc(self):
        # PipeWire reads an include relative to the file it stands in, and in /etc there is no such file.
        inc = re.findall(r"^\.include (.+)$", self.text, re.M)
        self.assertEqual(inc, ["/usr/share/alsa-card-profile/mixer/paths/analog-output.conf.common"])

    def test_off_unless_a_kiosk_asks(self):
        self.assertIn("\naudio_jack_is_the_speaker: false\n", (ROLE / "defaults" / "main.yml").read_text())
        tasks = (ROLE / "tasks" / "pipewire.yml").read_text()
        block = tasks[tasks.index("- name: The headphone socket is the speaker"):]
        self.assertIn("when: audio_jack_is_the_speaker\n", block[:200])
        self.assertIn(FILE.name, tasks)
        self.assertIn(FILE.name, (ROLE / "tasks" / "alsa.yml").read_text())

    def test_wireplumber_reads_it_at_once(self):
        tasks = (ROLE / "tasks" / "pipewire.yml").read_text()
        restart = tasks[tasks.index("needs WirePlumber restarted"):]
        self.assertIn("audio_jack_on.changed or audio_jack_off.changed", restart[:600])

    def test_debian_puts_the_same_levels_back(self):
        # Full level first, then the save, and only this card: a store of all cards fails on the microphone.
        tasks = (ROLE / "tasks" / "pipewire.yml").read_text()
        order = ["restart wireplumber.service", "- name: The socket's output stands at full", 'alsactl store "$card"']
        self.assertEqual(sorted(order, key=tasks.index), order)
        self.assertNotRegex(tasks, r"alsactl store\s*(\n|;|$)")
        self.assertIn("audio_builtin_card:", (ROLE / "defaults" / "main.yml").read_text())


class TheBuiltInMicrophoneStaysOff(unittest.TestCase):
    def setUp(self):
        self.s = sections((ROLE / "files" / "analog-input-internal-mic.conf").read_text())
        self.tasks = (ROLE / "tasks" / "pipewire.yml").read_text()

    def test_everything_in_it_is_off(self):
        elements = {n: v for n, v in self.s.items() if n.startswith("Element")}
        self.assertIn("Element Capture", elements)
        self.assertIn("Element Internal Mic Boost", elements)
        for n, v in elements.items():
            self.assertEqual((v["switch"], v["volume"]), ("off", "off"), n)

    def test_a_usb_microphone_does_not_get_it(self):
        # It has "Mic" and "Capture"; what this file asks for has "Int" in its name.
        for n, v in self.s.items():
            if any(k.startswith("required") for k in v):
                self.assertIn("Int", n)
        self.assertNotIn("analog-input-mic.conf", self.tasks)

    def test_it_follows_the_privacy_setting_and_goes_with_it(self):
        self.assertIn("kiosk_disable_internal_mic | default(true)", (ROLE / "defaults" / "main.yml").read_text())
        self.assertIn("analog-input-internal-mic.conf", (ROLE / "tasks" / "alsa.yml").read_text())
        restart = self.tasks[self.tasks.index("needs WirePlumber restarted"):]
        self.assertIn("audio_mic_off.changed or audio_mic_free.changed", restart[:700])


if __name__ == "__main__":
    unittest.main()
