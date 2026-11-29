"""The studio helper's MIDI parser, tested against the deployed template itself.

    python3 -I -m unittest discover -s ansible/roles/kiosk/tests -v

The template is loaded as a module with its {{ ... }} placeholders replaced by literals, so
what is tested is what Ansible installs. Standard library only.
"""
import pathlib
import re
import types
import unittest

TEMPLATE = pathlib.Path(__file__).resolve().parent.parent / "templates" / "platebunken-studio.py.j2"


def load():
    src = TEMPLATE.read_text()
    if "{%" in src:
        raise AssertionError("platebunken-studio.py.j2 must not use {% %} blocks; the tests load it as Python")
    src = re.sub(r"\{\{[^}]*\}\}", "0", src)
    mod = types.ModuleType("platebunken_studio")
    exec(compile(src, str(TEMPLATE), "exec"), mod.__dict__)
    return mod


studio = load()


def feed(*chunks):
    p = studio.MidiParser()
    out = []
    for c in chunks:
        out += p.feed(bytes(c))
    return [list(m) for m in out]


class Parser(unittest.TestCase):
    def test_note_on_and_off(self):
        self.assertEqual(feed([0x90, 60, 100, 0x80, 60, 64]), [[0x90, 60, 100], [0x80, 60, 64]])

    def test_running_status(self):
        # One status byte, then three notes' worth of data.
        self.assertEqual(feed([0x99, 36, 127, 38, 90, 42, 40]),
                         [[0x99, 36, 127], [0x99, 38, 90], [0x99, 42, 40]])

    def test_note_on_velocity_zero_is_note_off(self):
        self.assertEqual(feed([0x93, 60, 100, 60, 0]), [[0x93, 60, 100], [0x83, 60, 0]])

    def test_running_status_survives_a_velocity_zero(self):
        self.assertEqual(feed([0x90, 60, 0, 62, 80]), [[0x80, 60, 0], [0x90, 62, 80]])

    def test_control_change_pitch_bend_aftertouch(self):
        self.assertEqual(feed([0xB0, 7, 100, 0xE1, 0x00, 0x40, 0xA2, 60, 30]),
                         [[0xB0, 7, 100], [0xE1, 0x00, 0x40], [0xA2, 60, 30]])

    def test_one_data_byte_messages_are_padded(self):
        self.assertEqual(feed([0xC0, 5, 0xD0, 70, 71]), [[0xC0, 5, 0], [0xD0, 70, 0], [0xD0, 71, 0]])

    def test_realtime_bytes_interleaved_mid_message(self):
        # Clock (F8), start (FA), active sensing (FE) inside a note and between running status.
        self.assertEqual(feed([0x90, 0xF8, 60, 0xFE, 100, 0xFA, 62, 0xF8, 0xF8, 90]),
                         [[0x90, 60, 100], [0x90, 62, 90]])

    def test_realtime_alone_is_nothing(self):
        self.assertEqual(feed([0xF8] * 24 + [0xFA, 0xFC, 0xFF]), [])

    def test_sysex_is_skipped(self):
        # The JP-1's colour SysEx, roughly: none of its data bytes may come out as a note.
        self.assertEqual(feed([0xF0, 0x00, 0x20, 0x29, 0x10, 0x7F, 0xF7, 0x90, 60, 100]), [[0x90, 60, 100]])

    def test_sysex_cancels_running_status(self):
        self.assertEqual(feed([0x90, 60, 100, 0xF0, 1, 2, 0xF7, 62, 90]), [[0x90, 60, 100]])

    def test_sysex_with_realtime_inside(self):
        self.assertEqual(feed([0xF0, 1, 0xF8, 2, 3, 0xF7, 0xB0, 1, 2]), [[0xB0, 1, 2]])

    def test_sysex_ended_by_a_status_byte_without_f7(self):
        self.assertEqual(feed([0xF0, 1, 2, 3, 0x90, 60, 100]), [[0x90, 60, 100]])

    def test_system_common_data_is_not_a_note(self):
        # Song position (F2 lsb msb) and song select (F3 n): their data bytes are skipped, and
        # running status is cancelled.
        self.assertEqual(feed([0x90, 60, 100, 0xF2, 10, 20, 0xF3, 5, 62, 90, 0x90, 64, 80]),
                         [[0x90, 60, 100], [0x90, 64, 80]])

    def test_data_before_any_status_is_ignored(self):
        self.assertEqual(feed([60, 100, 0x90, 60, 100]), [[0x90, 60, 100]])

    def test_split_reads(self):
        self.assertEqual(feed([0x90], [60], [100, 62], [], [90]), [[0x90, 60, 100], [0x90, 62, 90]])

    def test_split_inside_sysex(self):
        self.assertEqual(feed([0xF0, 1, 2], [3, 4], [0xF7, 0x80], [60, 0]), [[0x80, 60, 0]])

    def test_every_split_point_gives_the_same_messages(self):
        stream = [0x99, 36, 0xF8, 127, 38, 0, 0xF0, 1, 2, 0xF7, 0xB0, 7, 100, 8, 0xFE, 9, 0xE0, 0, 64]
        whole = feed(stream)
        self.assertEqual(whole, [[0x99, 36, 127], [0x89, 38, 0], [0xB0, 7, 100], [0xB0, 8, 9], [0xE0, 0, 64]])
        for i in range(len(stream) + 1):
            for j in range(i, len(stream) + 1):
                self.assertEqual(feed(stream[:i], stream[i:j], stream[j:]), whole, (i, j))


class Frames(unittest.TestCase):
    def test_binary_frame(self):
        self.assertEqual(studio.ws_frame(bytes([0, 0x90, 60, 100])), bytes([0x82, 4, 0, 0x90, 60, 100]))

    def test_text_frame(self):
        self.assertEqual(studio.ws_frame('{"devices": []}')[:2], bytes([0x81, 15]))

    def test_long_text_frame(self):
        f = studio.ws_frame("x" * 300)
        self.assertEqual(f[:4], bytes([0x81, 126, 1, 44]))


if __name__ == "__main__":
    unittest.main()
