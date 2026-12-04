"""The visualiser feed's tape (the studio's chop, plan §9), tested against the template itself.

    python3 -I -m unittest discover -s ansible/roles/kiosk/tests -v

numpy is only for the spectrum, so it is stubbed: the tape is stdlib bytes arithmetic.
"""
import pathlib
import re
import struct
import sys
import types
import unittest
from unittest import mock

TEMPLATE = pathlib.Path(__file__).resolve().parent.parent / "templates" / "platebunken-vis.py.j2"


def load():
    src = TEMPLATE.read_text()
    if "{%" in src:
        raise AssertionError("platebunken-vis.py.j2 must not use {% %} blocks; the tests load it as Python")
    src = re.sub(r"\{\{[^}]*\}\}", "0", src)
    mod = types.ModuleType("platebunken_vis")
    with mock.patch.dict(sys.modules, {"numpy": mock.MagicMock()}):
        exec(compile(src, str(TEMPLATE), "exec"), mod.__dict__)
    return mod


vis = load()
SIZE = 16  # s16 samples in the fake ring (8 stereo frames)


def ring(values):
    return struct.pack(f"<{SIZE}h", *values)


class Tape(unittest.TestCase):
    def setUp(self):
        self.ring = ring(range(SIZE))

    def samples(self, t):
        return list(struct.unpack(f"<{len(t.data) // 2}h", bytes(t.data)))

    def test_first_look_only_marks_the_place(self):
        t = vis.Tape(1)
        t.take(SIZE, 4, self.ring, 44100)
        self.assertEqual(t.data, b"")

    def test_copies_what_is_new(self):
        t = vis.Tape(1)
        t.take(SIZE, 2, self.ring, 44100)
        t.take(SIZE, 6, self.ring, 44100)
        self.assertEqual(self.samples(t), [2, 3, 4, 5])

    def test_wraps_around_the_ring(self):
        t = vis.Tape(1)
        t.take(SIZE, 12, self.ring, 44100)
        t.take(SIZE, 2, self.ring, 44100)
        self.assertEqual(self.samples(t), [12, 13, 14, 15, 0, 1])

    def test_a_pause_does_not_bring_back_old_ring_audio(self):
        # squeezelite stopped (Plata venter makes the record wait): ring() is None for a while,
        # and its write index means nothing when it starts again. The first look after that only
        # marks the place, as at the very start; nothing stale is copied into the chop.
        t = vis.Tape(1)
        t.take(SIZE, 2, self.ring, 44100)
        t.take(SIZE, 6, self.ring, 44100)
        t.lost()
        t.take(SIZE, 12, self.ring, 44100)
        self.assertEqual(self.samples(t), [2, 3, 4, 5], "nothing from the gap")
        t.take(SIZE, 14, self.ring, 44100)
        self.assertEqual(self.samples(t), [2, 3, 4, 5, 12, 13])

    def test_half_a_frame_waits(self):
        t = vis.Tape(1)
        t.take(SIZE, 0, self.ring, 44100)
        t.take(SIZE, 3, self.ring, 44100)
        self.assertEqual(self.samples(t), [0, 1])
        t.take(SIZE, 4, self.ring, 44100)
        self.assertEqual(self.samples(t), [0, 1, 2, 3])

    def test_keeps_only_the_last_seconds(self):
        t = vis.Tape(1)
        t.take(SIZE, 0, self.ring, 2)            # 2 Hz: one second is 2 frames = 4 samples
        t.take(SIZE, 8, self.ring, 2)
        self.assertEqual(self.samples(t), [4, 5, 6, 7])

    def test_a_new_rate_starts_over(self):
        t = vis.Tape(1)
        t.take(SIZE, 0, self.ring, 44100)
        t.take(SIZE, 4, self.ring, 44100)
        t.take(SIZE, 8, self.ring, 96000)
        self.assertEqual(t.data, b"")
        self.assertEqual(t.rate, 96000)

    def test_off_keeps_nothing(self):
        t = vis.Tape(0)
        t.take(SIZE, 0, self.ring, 44100)
        t.take(SIZE, 4, self.ring, 44100)
        self.assertEqual(t.data, b"")

    def test_frame(self):
        t = vis.Tape(1)
        t.take(SIZE, 0, self.ring, 44100)
        t.take(SIZE, 2, self.ring, 44100)
        f = t.frame()
        self.assertEqual(f[:1], b"T")
        self.assertEqual(struct.unpack("<I", f[1:5])[0], 44100)
        self.assertEqual(f[5:], self.ring[:4])


class Header(unittest.TestCase):
    def test_lengths(self):
        self.assertEqual(vis.ws_header(2, 10), bytes([0x82, 10]))
        self.assertEqual(vis.ws_header(2, 300), bytes([0x82, 126, 1, 44]))
        self.assertEqual(vis.ws_header(2, 70000)[:2], bytes([0x82, 127]))


if __name__ == "__main__":
    unittest.main()
