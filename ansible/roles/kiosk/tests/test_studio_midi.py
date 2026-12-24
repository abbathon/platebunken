"""The studio helper's MIDI parser, cables and send queue, tested against the deployed template itself.

    python3 -I -m unittest discover -s ansible/roles/kiosk/tests -v

The template is loaded as a module with its {{ ... }} placeholders replaced by literals, so
what is tested is what Ansible installs. Standard library only.
"""
import errno
import json
import pathlib
import re
import types
import unittest

TEMPLATE = pathlib.Path(__file__).resolve().parent.parent / "templates" / "platebunken-studio.py.j2"


def load():
    src = TEMPLATE.read_text()
    if "{%" in src:
        raise AssertionError("platebunken-studio.py.j2 must not use {% %} blocks; the tests load it as Python")
    src = re.sub(r"\{\{[^}]*\}\}", "0", src)   # ORIGIN becomes "0", the port 0
    mod = types.ModuleType("platebunken_studio")
    exec(compile(src, str(TEMPLATE), "exec"), mod.__dict__)
    return mod


studio = load()
studio.log = lambda _msg: None   # the helper logs every cable it opens; not here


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


class FakeLoop:
    def __init__(self):
        self.readers = {}

    def add_reader(self, fd, fn, *args):
        self.readers[fd] = (fn, args)

    def remove_reader(self, fd):
        self.readers.pop(fd, None)


class FakeAlsa:
    """Raw MIDI nodes as the kernel hands them out (sound/core/rawmidi.c, assign_substream):
    each open of a node takes the first input subdevice nobody has open, and when none is
    left a non-blocking open fails with EBUSY."""

    def __init__(self, nodes, taken=()):
        self.nodes = dict(nodes)          # path -> number of cables (input subdevices)
        self.held = {}                    # fd -> (path, subdevice)
        self.taken = set(taken)           # (path, subdevice) held by another program
        self.closed = []
        self.next_fd = 100
        self.with_info = True

    def glob(self, _pattern):
        return list(self.nodes)

    def opener(self, path, _flags):
        busy = {s for (p, s) in self.held.values() if p == path} | {s for (p, s) in self.taken if p == path}
        free = [s for s in range(self.nodes[path]) if s not in busy]
        if not free:
            raise OSError(errno.EBUSY, "busy")
        self.next_fd += 1
        self.held[self.next_fd] = (path, free[0])
        return self.next_fd

    def info(self, fd):
        if not self.with_info:
            return None
        path, sub = self.held[fd]
        card, device = (int(n) for n in re.search(r"midiC(\d+)D(\d+)$", path).groups())
        return card, device, sub, f"cable {sub + 1}", self.nodes[path]

    def close(self, fd):
        self.closed.append(fd)
        self.held.pop(fd, None)

    def devices(self, sent):
        return studio.Devices(FakeLoop(), sent.append, opener=self.opener, info=self.info,
                              glob=self.glob, close=self.close)


def listing(sent):
    return json.loads([s for s in sent if isinstance(s, str)][-1])["devices"]


class Cables(unittest.TestCase):
    def test_every_cable_of_a_device_is_opened(self):
        # The JP-MINI has three USB MIDI cables: three subdevices of ONE rawmidi node.
        alsa, sent = FakeAlsa({"/dev/snd/midiC2D0": 3}), []
        d = alsa.devices(sent)
        d.scan()
        got = listing(sent)
        self.assertEqual([(x["device"], x["subdevice"]) for x in got], [(0, 0), (0, 1), (0, 2)])
        self.assertEqual(len({x["index"] for x in got}), 3)
        self.assertEqual(len({x["card"] for x in got}), 1, "all three say which card they are cables of")

    def test_the_id_names_card_device_and_subdevice(self):
        alsa, sent = FakeAlsa({"/dev/snd/midiC2D0": 2, "/dev/snd/midiC2D1": 1}), []
        alsa.devices(sent).scan()
        got = listing(sent)
        card = got[0]["card"]
        self.assertEqual([x["id"] for x in got], [f"{card}-0-0", f"{card}-0-1", f"{card}-1-0"])
        self.assertEqual(got[1]["port"], "cable 2")

    def test_each_cable_says_which_usb_device_it_is_on(self):
        # The page knows the synth by this number before its name: it has been seen under two.
        was = studio.usb_id
        studio.usb_id = lambda path: {"/dev/snd/midiC2D0": "574b:4450", "/dev/snd/midiC3D0": "4c4a:c755"}.get(path, "")
        try:
            alsa, sent = FakeAlsa({"/dev/snd/midiC2D0": 3, "/dev/snd/midiC3D0": 1}), []
            alsa.devices(sent).scan()
            self.assertEqual([x["usb"] for x in listing(sent)], ["574b:4450"] * 3 + ["4c4a:c755"])
        finally:
            studio.usb_id = was

    def test_a_card_that_is_not_usb_has_no_number(self):
        self.assertEqual(studio.usb_id("/dev/snd/midiC250D0"), "")
        self.assertEqual(studio.usb_id("/dev/null"), "")

    def test_a_second_scan_opens_nothing_twice(self):
        alsa, sent = FakeAlsa({"/dev/snd/midiC2D0": 3}), []
        d = alsa.devices(sent)
        d.scan()
        n = len(sent)
        d.scan()
        self.assertEqual(len(alsa.held), 3)
        self.assertEqual(len(sent), n, "nothing changed, so nothing is announced")

    def test_a_cable_someone_else_holds_is_picked_up_when_it_is_let_go(self):
        # WirePlumber's MIDI bridge (through the sequencer) holding cable 0 leaves us the rest.
        alsa, sent = FakeAlsa({"/dev/snd/midiC2D0": 2}, taken=[("/dev/snd/midiC2D0", 0)]), []
        d = alsa.devices(sent)
        d.scan()
        self.assertEqual([x["subdevice"] for x in listing(sent)], [1])
        alsa.taken.clear()
        d.scan()
        self.assertEqual(sorted(x["subdevice"] for x in listing(sent)), [0, 1])

    def test_without_the_info_ioctl_cables_are_numbered_in_the_order_opened(self):
        alsa, sent = FakeAlsa({"/dev/snd/midiC1D0": 2}), []
        alsa.with_info = False
        alsa.devices(sent).scan()
        self.assertEqual([x["subdevice"] for x in listing(sent)], [0, 1])

    def test_a_device_pulled_out_closes_all_its_cables(self):
        alsa, sent = FakeAlsa({"/dev/snd/midiC2D0": 3, "/dev/snd/midiC3D0": 1}), []
        d = alsa.devices(sent)
        d.scan()
        del alsa.nodes["/dev/snd/midiC2D0"]
        d.scan()
        self.assertEqual(len(alsa.closed), 3)
        self.assertEqual(len(listing(sent)), 1)

    def test_a_runaway_node_is_not_opened_forever(self):
        alsa, sent = FakeAlsa({"/dev/snd/midiC2D0": 1000}), []
        alsa.with_info = False
        alsa.devices(sent).scan()
        self.assertEqual(len(alsa.held), studio.MAX_CABLES)

    def test_the_info_struct_is_the_kernels_size(self):
        # struct snd_rawmidi_info (include/uapi/sound/asound.h) is 268 bytes, and the ioctl is
        # _IOR('W', 0x01, struct snd_rawmidi_info).
        self.assertEqual(studio.RAWMIDI_INFO.size, 268)
        self.assertEqual(studio.RAWMIDI_IOCTL_INFO, 0x810C5701)


class FakePage:
    """A page's socket: what was written to it, and how much of that is still waiting."""

    def __init__(self):
        self.frames, self.waiting = [], 0

    def write(self, data):
        self.frames.append(data)

    def buffered(self):
        return self.waiting

    def payloads(self):
        return [f[2:] for f in self.frames]


ON, OFF, CC = (lambda n, v=100: bytes([0, 0x90, n, v])), (lambda n: bytes([0, 0x80, n, 0])), (lambda c, v: bytes([0, 0xB0, c, v]))


class Backlog(unittest.TestCase):
    def box(self):
        page = FakePage()
        return page, studio.Outbox(page.write, page.buffered)

    def test_a_page_that_keeps_up_gets_every_frame_in_order(self):
        page, box = self.box()
        for m in (ON(60), OFF(60), CC(70, 5)):
            box.send(m)
        self.assertEqual(page.payloads(), [ON(60), OFF(60), CC(70, 5)])

    def test_a_backlogged_page_never_loses_a_note_off(self):
        page, box = self.box()
        box.send(ON(60))
        page.waiting = studio.BACKLOG_BYTES + 1
        box.send(OFF(60))
        box.send(ON(62))
        box.send(OFF(62))
        self.assertEqual(page.payloads(), [ON(60)], "nothing more is piled onto a stuck page")
        page.waiting = 0
        box.flush()
        self.assertEqual(page.payloads(), [ON(60), OFF(60), OFF(62)],
                         "the note-offs arrive; the hit that would have sounded late does not")

    def test_held_note_offs_go_out_before_anything_new(self):
        page, box = self.box()
        page.waiting = studio.BACKLOG_BYTES + 1
        box.send(OFF(60))
        page.waiting = 0
        box.send(ON(60))
        self.assertEqual(page.payloads(), [OFF(60), ON(60)])

    def test_a_note_off_is_held_once_however_often_it_comes(self):
        page, box = self.box()
        page.waiting = studio.BACKLOG_BYTES + 1
        for _ in range(500):
            box.send(ON(60))
            box.send(OFF(60))
        page.waiting = 0
        box.flush()
        self.assertEqual(page.payloads(), [OFF(60)])

    def test_a_backlogged_knob_keeps_its_newest_value_and_the_newest_device_list(self):
        page, box = self.box()
        page.waiting = studio.BACKLOG_BYTES + 1
        box.send('{"devices": [1]}')
        box.send(CC(70, 1))
        box.send(CC(70, 9))
        box.send('{"devices": [2]}')
        self.assertTrue(box.pending)
        page.waiting = 0
        box.flush()
        self.assertEqual(page.frames, [studio.ws_frame('{"devices": [2]}'), studio.ws_frame(CC(70, 9))])
        self.assertFalse(box.pending)


class Origin(unittest.TestCase):
    def test_only_the_kiosks_own_page_may_connect(self):
        ok = {"sec-websocket-key": "x", "origin": studio.ORIGIN}
        self.assertTrue(studio.may_connect(ok))
        # "null" is what a sandboxed frame, a file: page or a data: URL sends.
        self.assertFalse(studio.may_connect({**ok, "origin": "null"}))
        self.assertFalse(studio.may_connect({**ok, "origin": "http://elsewhere.example"}))
        self.assertFalse(studio.may_connect({"sec-websocket-key": "x"}))
        self.assertFalse(studio.may_connect({"origin": studio.ORIGIN}))


if __name__ == "__main__":
    unittest.main()
