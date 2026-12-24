"""The lights under his pads: what may be said to the pad, and how his own colours come back.

    python3 -I -m unittest discover -s ansible/roles/kiosk/tests -v

Tested against the deployed template itself, with a pad made of Python that keeps colours the way
the notes say the real one does. Nothing here touches a device. Standard library only.
"""
import asyncio
import importlib.util
import pathlib
import random
import re
import sys
import tempfile
import time
import unittest

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import jp1_captures as captured
from test_studio_midi import TEMPLATE, load

studio = load()
logged = []
studio.log = logged.append

# The save command as two people wrote it down, packed for the wire (Kira) and unpacked (JP-Pwned).
SAVE = bytes.fromhex("F0 78 32 21 03 00 00 40 7F F7")
AMBER, GREEN, DARK, WHITE = (255, 106, 0), (0, 200, 40), (0, 0, 0), (255, 255, 255)


class Language(unittest.TestCase):
    def test_the_four_fixed_messages_are_the_ones_captured(self):
        self.assertEqual(studio.HELLO, bytes.fromhex("F0 78 32 45 00 00 00 40 7F F7"))
        self.assertEqual(studio.GOODBYE, bytes.fromhex("F0 78 32 55 03 00 00 40 7F F7"))
        self.assertEqual(studio.ASK_STATUS, bytes.fromhex("F0 78 32 19 03 00 00 40 7F F7"))
        self.assertEqual(studio.ASK_PRESET, bytes.fromhex("F0 78 32 1D 0B 00 00 00 00 7F 01 F7"))

    def test_a_captured_colour_message_is_rebuilt_byte_for_byte(self):
        command, payload = studio.understand(captured.COLOURS)
        self.assertEqual(command, studio.COLOURS)
        grb = [tuple(payload[1 + 3 * i:4 + 3 * i]) for i in range(18)]
        rgb = [(r, g, b) for g, r, b in grb]
        self.assertEqual(rgb[1], (255, 106, 0))
        self.assertEqual(studio.one_pad(0, rgb[:16], rgb[16:]), captured.COLOURS)

    def test_captured_bank_choices_are_rebuilt_from_a_status(self):
        for said in captured.BANKS:
            status = studio.understand(said)[1]
            self.assertEqual([studio.choose_bank(status, b) for b in range(3)], captured.BANKS)

    def test_a_captured_answer_gives_the_pads_own_colours(self):
        command, preset = studio.understand(captured.PRESET)
        self.assertEqual((command, len(preset)), (studio.PRESET, 824))
        own = studio.OwnColours(preset)
        self.assertEqual([own.pads[b][0] for b in range(3)], [(0xFF, 0x6A, 0), (0, 0xFF, 0), (0x13, 0x99, 0xFF)])
        self.assertEqual({len(bank) for bank in own.pads}, {16})
        status = studio.understand(captured.BANKS[2])[1]
        self.assertEqual(own.marks(status), ((0x13, 0x99, 0xFF), (0x13, 0x99, 0xFF)))

    def test_any_bytes_survive_the_packing_and_nothing_else_is_understood(self):
        rng = random.Random(1)
        for n in (0, 1, 6, 7, 8, 55, 300):
            payload = bytes(rng.randrange(256) for _ in range(n))
            wire = studio.message(0x42, payload)
            self.assertTrue(all(b < 0x80 for b in wire[1:-1]))
            self.assertEqual(studio.understand(wire), (0x42, payload))
            for cut in range(len(wire)):
                self.assertIsNone(studio.understand(wire[:cut]))
        for junk in (b"", b"\xf0\xf7", b"\xf0" + b"\x7f" * 40 + b"\xf7", bytes(60), b"\x99\x24\x7f"):
            self.assertIsNone(studio.understand(junk))

    def test_answers_come_whole_out_of_any_stream(self):
        stream = b"\x99\x24\x7f" + captured.BANKS[0][:9] + b"\xf8" + captured.BANKS[0][9:] + b"\xf0\x01\x02\x90\x24\x10" + captured.PRESET
        for size in (1, 7, 256, 5000):
            a = studio.Answers()
            got = [w for i in range(0, len(stream), size) for w in a.feed(stream[i:i + size])]
            self.assertEqual(got, [captured.BANKS[0], captured.PRESET], size)


class AllowList(unittest.TestCase):
    """Nothing is ever stored on his pad: `allowed` is asked about the finished bytes, last of all."""

    def setUp(self):
        self.status = studio.understand(captured.BANKS[0])[1]
        self.colour = studio.one_pad(3, [AMBER] * 16, (GREEN, GREEN))

    def test_the_six_known_messages_may_go(self):
        for wire in (studio.HELLO, studio.GOODBYE, studio.ASK_STATUS, studio.ASK_PRESET, self.colour, captured.COLOURS):
            self.assertTrue(studio.allowed(wire))
        for wire in captured.BANKS:
            self.assertTrue(studio.allowed(wire, self.status))

    def test_the_save_command_can_not(self):
        self.assertEqual(studio.message(0x68), SAVE, "78 59 68 packed is exactly what Kira captured")
        for wire in (SAVE, bytes(bytearray(SAVE)), studio.message(0x68, b"\0"), studio.message(0x68, bytes(55)),
                     studio.message(0x68, self.status), bytes.fromhex("F0 78 59 68 F7"), bytes.fromhex("78 59 68 00 00 00 FF"),
                     # carried along with a message that may go
                     self.colour + SAVE, SAVE + self.colour, studio.HELLO + SAVE, self.colour[:-1] + SAVE[1:], SAVE[:-1]):
            self.assertFalse(studio.allowed(wire), wire.hex(" "))
            self.assertFalse(studio.allowed(wire, self.status), wire.hex(" "))

    def test_no_other_command_can(self):
        fixed = {studio.HELLO, studio.GOODBYE, studio.ASK_STATUS, studio.ASK_PRESET}
        for command in range(256):
            for payload in (b"", b"\0", b"\1", bytes(32), bytes(54), bytes(56), bytes(300)):
                wire = studio.message(command, payload)
                self.assertEqual(studio.allowed(wire, self.status), wire in fixed, (hex(command), len(payload)))

    def test_nor_a_known_one_with_anything_changed(self):
        self.assertFalse(studio.allowed(studio.message(studio.COLOURS, b"\xff" + bytes(54))), "all pads at once was never confirmed")
        self.assertFalse(studio.allowed(studio.message(studio.COLOURS, b"\x10" + bytes(54))))
        self.assertFalse(studio.allowed(captured.BANKS[1]), "a bank is only chosen after the pad has said how it stands")
        for i in range(32):
            changed = bytearray(self.status)
            changed[i] ^= 4
            self.assertFalse(studio.allowed(studio.message(studio.STATUS, bytes(changed)), self.status), f"byte {i} is a setting of his")
        for wire in (self.colour, studio.HELLO, captured.BANKS[1]):
            for i in range(len(wire)):
                broken = bytearray(wire)
                broken[i] ^= 1
                self.assertFalse(studio.allowed(broken, self.status), i)

    def test_noise_never_passes(self):
        rng = random.Random(2)
        for _ in range(3000):
            wire = b"\xf0\x78\x32" + bytes(rng.randrange(128) for _ in range(rng.choice((6, 8, 44, 70)))) + b"\xf7"
            self.assertFalse(studio.allowed(wire, self.status))

    def test_what_is_refused_is_not_written(self):
        wrote = []
        cable = Cable()
        lights = studio.PadLights(Plugged(cable), None, studio.Kept(), write=lambda fd, w: wrote.append(w) or len(w))
        lights.cable, lights.fd, lights.status = cable, 9, self.status
        for wire in (SAVE, self.colour + SAVE, studio.message(0x4D, bytes(64)), b"\x90\x24\x7f"):
            self.assertFalse(lights.send(wire))
        self.assertEqual(wrote, [])
        self.assertTrue(lights.send(self.colour))
        self.assertEqual(wrote, [self.colour])

    def test_one_line_writes_and_the_allow_list_stands_before_it(self):
        src = TEMPLATE.read_text()
        self.assertEqual(len(re.findall(r"os\.write\b", src)), 1, "only as PadLights' own way out")
        self.assertEqual(len(re.findall(r"self\.write\(self\.fd", src)), 1)
        send = src[src.index("    def send(self, wire):"):src.index("    async def surely")]
        self.assertLess(send.index("if not allowed(wire, self.status):"), send.index("self.write(self.fd"))


class Cable:
    def __init__(self, sub=2, path="/dev/snd/midiC2D0"):
        self.sub, self.path = sub, path


class Plugged:
    """The helper's Devices, as far as the lights look at it."""

    def __init__(self, *cables):
        self.cables = dict(enumerate(cables))


class Pad:
    """A JP-1 as the notes describe it: colours in memory for three banks, painted on the bank that shows."""

    def __init__(self):
        self.own = [[tuple(c) for c in bank] for bank in studio.OwnColours(studio.understand(captured.PRESET)[1]).pads]
        self.leds = [list(b) for b in self.own]
        self.status = studio.understand(captured.BANKS[0])[1]
        self.told, self.at, self.open, self.answers, self.room = [], [], False, True, 10 ** 9
        self.cable, self.lights = Cable(), None
        self.slow, self.choosing = 0, None      # how many questions it answers before it changes bank
        self.devices = Plugged(Cable(0), Cable(1), self.cable)
        self.fds, self.closed = [], []

    def lit_by(self, kept=None, tells=None):
        self.lights = studio.PadLights(self.devices, lambda page, bank: (tells if tells is not None else []).append((page, bank)),
                                       kept or studio.Kept(), open_out=self.open_out, write=self.write,
                                       close=lambda fd, drop: self.closed.append((fd, drop)), usb=lambda path: studio.PAD_USB_ID)
        return self.lights

    def open_out(self, path, sub):
        assert (path, sub) == (self.cable.path, 2), "only its third cable is ever opened for writing"
        self.fds.append(len(self.fds))
        return self.fds[-1]

    @property
    def bank(self):
        return self.status[2]

    def press_bank(self, bank):
        self.status = self.status[:2] + bytes([bank]) + self.status[3:]

    def write(self, fd, wire):
        if len(wire) > self.room:
            raise BlockingIOError
        self.told.append(wire)
        self.at.append(time.monotonic())
        command, payload = studio.understand(wire)
        if command == 0x11:
            self.open = True
        elif command == 0x75:
            self.open = False
        elif command == 0x66:
            self.reply(studio.message(studio.STATUS, self.status))
            if self.choosing:
                left, status = self.choosing
                self.choosing = (left - 1, status) if left > 1 else None
                self.status = self.status if left > 1 else status
        elif command == studio.PRESET:
            # The worst it could do: answer with the colours it wears now, not with the stored ones.
            preset = bytearray(studio.understand(captured.PRESET)[1])
            for b in range(3):
                for i, (r, g, bl) in enumerate(self.leds[b]):
                    preset[313 + 3 * (16 * b + i):316 + 3 * (16 * b + i)] = (g, r, bl)
            self.reply(studio.message(studio.PRESET, bytes(preset)))
        elif command == studio.STATUS:
            if self.slow:
                self.choosing = (self.slow, payload)
            else:
                self.status = payload
        elif command == studio.COLOURS and self.open:
            i = payload[0]
            g, r, b = payload[1 + 3 * i:4 + 3 * i]
            self.leds[self.bank][i] = (r, g, b)
        return len(wire)

    def reply(self, wire):
        if self.answers:
            loop = asyncio.get_running_loop()
            for i in range(0, len(wire), 256):
                loop.call_soon(self.lights.heard, self.cable, wire[i:i + 256])

    def count(self, command):
        return sum(1 for w in self.told if studio.understand(w)[0] == command)


async def until(true, seconds=3):
    end = time.monotonic() + seconds
    while not true():
        if time.monotonic() > end:
            raise AssertionError("it never happened")
        await asyncio.sleep(0.005)


class Lights(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.were = {k: getattr(studio, k) for k in ("LINGER_S", "RETRY_S", "SILENT_S", "ANSWER_S", "STATUS_S")}
        studio.LINGER_S, studio.RETRY_S, studio.SILENT_S, studio.ANSWER_S, studio.STATUS_S = 0.15, 0.1, 0.3, 0.2, 0.05
        self.tasks = []

    async def asyncTearDown(self):
        for t in self.tasks:
            t.cancel()
        for k, v in self.were.items():
            setattr(studio, k, v)

    def begin(self, lights):
        self.tasks.append(asyncio.get_running_loop().create_task(lights.run()))
        return lights

    async def test_nobody_asks_and_the_pad_never_hears_a_byte(self):
        pad = Pad()
        self.begin(pad.lit_by())
        await asyncio.sleep(0.4)
        self.assertEqual((pad.told, pad.fds), ([], []))

    async def test_a_picture_is_painted_and_then_only_what_changes(self):
        pad, tells = Pad(), []
        lights = self.begin(pad.lit_by(tells=tells))
        lights.wants("page", (AMBER,) + (DARK,) * 15)
        await until(lambda: pad.leds[0] == [AMBER] + [DARK] * 15)
        self.assertEqual(tells, [("page", 0)], "the page is told which bank shows")
        n = pad.count(studio.COLOURS)
        lights.wants("page", (AMBER,) + (DARK,) * 15)
        await asyncio.sleep(0.2)
        self.assertEqual(pad.count(studio.COLOURS), n, "the same picture is not sent twice")
        lights.wants("page", (AMBER, GREEN) + (DARK,) * 14)
        await until(lambda: pad.leds[0][1] == GREEN)
        self.assertEqual(pad.count(studio.COLOURS), n + 1)
        self.assertEqual(pad.leds[1:], pad.own[1:], "the banks that do not show are left alone")

    async def test_never_more_than_eight_pictures_a_second_and_the_newest_wins(self):
        pad = Pad()
        lights = self.begin(pad.lit_by())
        lights.wants("page", (DARK,) * 16)
        await until(lambda: pad.leds[0] == [DARK] * 16)
        pad.told.clear(); pad.at.clear()
        start, k = time.monotonic(), 0
        while time.monotonic() - start < 1.6:
            k += 1
            lights.wants("page", ((k % 256, 1, 1),) + (DARK,) * 15)
            await asyncio.sleep(0.004)
        await asyncio.sleep(0.3)
        at = [t for t, w in zip(pad.at, pad.told) if studio.understand(w)[0] == studio.COLOURS]
        self.assertGreater(len(at), 8)
        for t in at:
            self.assertLessEqual(sum(1 for u in at if t <= u < t + 0.99), 8)
        self.assertEqual(pad.leds[0][0], (k % 256, 1, 1), "the last one is the one that stays")

    async def test_a_hit_does_not_wait_behind_a_breath(self):
        pad = Pad()
        lights = self.begin(pad.lit_by())
        lights.wants("page", (DARK,) * 16)
        await until(lambda: pad.leds[0] == [DARK] * 16)
        took = []
        for _ in range(5):             # the best of five: a busy machine may hold any one of them up
            await asyncio.sleep(0.3)
            lights.wants("page", (GREEN,) + (DARK,) * 15)      # a breath
            await asyncio.sleep(0.05)
            t = time.monotonic()
            lights.wants("page", (WHITE,) + (DARK,) * 15)      # and a hit just after it
            await until(lambda: pad.leds[0][0] == WHITE)
            took.append(time.monotonic() - t)
            if took[-1] < 0.04:
                break
        self.assertLess(min(took), 0.04, took)

    async def test_his_own_colours_come_back_when_the_page_goes(self):
        pad = Pad()
        lights = self.begin(pad.lit_by())
        lights.wants("page", (DARK,) * 16)
        await until(lambda: pad.leds[0] == [DARK] * 16)
        lights.gone("page")
        await asyncio.sleep(0.05)
        self.assertEqual(pad.leds[0], [DARK] * 16, "a page that only reloads is waited for")
        await until(lambda: not pad.open)
        self.assertEqual((pad.leds, pad.bank), (pad.own, 0))
        self.assertEqual(pad.count(studio.STATUS), 0, "one bank was lit, so no bank is chosen for him")
        self.assertIsNone(lights.kept.preset)

    async def test_at_once_when_the_page_says_the_studio_is_off(self):
        studio.LINGER_S = 60
        pad = Pad()
        lights = self.begin(pad.lit_by())
        lights.wants("page", (DARK,) * 16)
        await until(lambda: pad.leds[0] == [DARK] * 16)
        lights.wants("page", None)
        await until(lambda: not pad.open, 0.5)
        self.assertEqual(pad.leds, pad.own)

    async def test_the_picture_follows_pad_bank_and_every_bank_gets_its_own_colours_back(self):
        pad, tells = Pad(), []
        lights = self.begin(pad.lit_by(tells=tells))
        lights.wants("page", (GREEN,) * 16)
        await until(lambda: pad.leds[0] == [GREEN] * 16)
        pad.press_bank(1)
        await until(lambda: pad.leds[1] == [GREEN] * 16)
        pad.slow = 3                                       # it says the old bank for a while yet
        self.assertEqual(tells, [("page", 0), ("page", 1)])
        lights.wants("page", None)
        await until(lambda: not pad.open)
        self.assertEqual(pad.leds, pad.own)
        self.assertEqual(pad.bank, 1, "and he is on the bank he chose")

    async def test_a_bank_changed_at_the_last_moment_is_not_forgotten(self):
        studio.STATUS_S = 60                               # it is not asked again before the end
        studio.SILENT_S = 60
        pad = Pad()
        lights = self.begin(pad.lit_by())
        lights.wants("page", (GREEN,) * 16)
        await until(lambda: pad.leds[0] == [GREEN] * 16)
        pad.press_bank(2)
        lights.wants("page", None)
        await until(lambda: not pad.open)
        self.assertEqual((pad.leds, pad.bank), (pad.own, 2))

    async def test_the_helper_stopping_puts_them_back_first(self):
        pad = Pad()
        lights = self.begin(pad.lit_by())
        lights.wants("page", (DARK,) * 16)
        await until(lambda: pad.leds[0] == [DARK] * 16)
        await lights.stop()
        self.assertEqual((pad.leds, pad.open), (pad.own, False))
        self.assertEqual(pad.closed[-1][1], False, "what is on its way to the pad is let through")

    async def test_a_helper_that_died_leaves_the_next_one_what_it_needs(self):
        with tempfile.TemporaryDirectory() as folder:
            pad = Pad()
            lights = self.begin(pad.lit_by(studio.Kept(folder)))
            lights.wants("page", (DARK,) * 16)
            await until(lambda: pad.leds[0] == [DARK] * 16)
            self.tasks.pop().cancel()                       # killed, with our picture on his pad
            await asyncio.sleep(0.02)
            pad.lit_by(studio.Kept(folder))
            self.begin(pad.lights)                          # and no page comes
            await until(lambda: pad.leds == pad.own)
            await until(lambda: not pad.open)
            self.assertEqual(list(pathlib.Path(folder).iterdir()), [])

    async def test_a_pad_pulled_out_while_lit_gets_them_back_when_it_returns(self):
        pad = Pad()
        lights = self.begin(pad.lit_by())
        lights.wants("page", (DARK,) * 16)
        await until(lambda: pad.leds[0] == [DARK] * 16)
        cables, pad.devices.cables = pad.devices.cables, {}
        await until(lambda: lights.cable is None)
        lights.wants("page", None)
        pad.devices.cables = cables
        lights.wake.set()
        await until(lambda: pad.leds == pad.own)

    async def test_a_silent_pad_is_never_painted_and_is_not_nagged(self):
        pad = Pad()
        pad.answers = False
        studio.RETRY_S = 5
        lights = self.begin(pad.lit_by())
        lights.wants("page", (DARK,) * 16)
        await asyncio.sleep(0.6)
        self.assertEqual(pad.count(studio.COLOURS), 0, "colours we could not give back are never covered")
        self.assertEqual(len(pad.told), 2, "HELLO and one question")

    async def test_a_pad_that_goes_quiet_is_left_alone(self):
        pad = Pad()
        lights = self.begin(pad.lit_by())
        lights.wants("page", (DARK,) * 16)
        await until(lambda: pad.leds[0] == [DARK] * 16)
        studio.RETRY_S = 5
        pad.answers = False
        await until(lambda: lights.cable is None)
        self.assertTrue(pad.closed[-1][1], "nothing is waited for on the way out")
        self.assertIsNotNone(lights.kept.preset, "his colours are still owed")

    async def test_no_room_drops_the_picture_and_the_next_one_makes_up_for_it(self):
        pad = Pad()
        lights = self.begin(pad.lit_by())
        lights.wants("page", (DARK,) * 16)
        await until(lambda: pad.leds[0] == [DARK] * 16)
        pad.room = 20                                      # questions fit, colours do not
        lights.wants("page", (GREEN,) * 16)
        await asyncio.sleep(0.2)
        self.assertEqual(pad.leds[0], [DARK] * 16)
        pad.room = 10 ** 9
        await until(lambda: pad.leds[0] == [GREEN] * 16)

    async def test_a_fault_in_the_lights_is_not_the_end_of_the_helper(self):
        pad = Pad()
        pad.write = lambda fd, wire: 1 / 0
        lights = self.begin(pad.lit_by())
        lights.wants("page", (DARK,) * 16)
        await asyncio.sleep(0.15)
        lights.wake.set()                                  # as every look for devices does
        await asyncio.sleep(0.05)
        self.assertFalse(self.tasks[-1].done())
        self.assertGreater(len(pad.fds), 1, "it tries again, now and then")

    async def test_only_the_measured_pad_is_ever_written_to(self):
        for usb, sub in (("0499:1234", 2), ("", 2), (studio.PAD_USB_ID, 1)):
            pad = Pad()
            lights = self.begin(pad.lit_by())
            lights.usb = lambda path, usb=usb: usb
            pad.cable.sub = sub
            lights.wants("page", (DARK,) * 16)
            await asyncio.sleep(0.1)
            self.assertEqual((pad.fds, pad.told), ([], []), (usb, sub))


def client_frame(text, op=0x81, mask=b"\x11\x22\x33\x44"):
    body = text.encode()
    n = bytes([0x80 | len(body)]) if len(body) < 126 else bytes([0xFE]) + len(body).to_bytes(2, "big")
    return bytes([op]) + n + mask + bytes(b ^ mask[i & 3] for i, b in enumerate(body))


ASK = '{"pads":["%s"]}' % '","'.join(["ff6a00"] * 16)


class Page(unittest.TestCase):
    def test_the_pages_frames_in_any_pieces(self):
        stream = client_frame(ASK) + client_frame('{"pads":null}') + client_frame("", 0x88)
        for size in (1, 3, 100, 1000):
            f = studio.PageFrames()
            self.assertEqual([t for i in range(0, len(stream), size) for t in f.feed(stream[i:i + size])], [ASK, '{"pads":null}', None])

    def test_a_frame_no_browser_sends_ends_the_listening_only(self):
        for bad in (b"\x81\x05hello", bytes([0x81, 0xFE]) + (5000).to_bytes(2, "big") + bytes(4), bytes([0x81, 0xFF]) + bytes(12)):
            f = studio.PageFrames()
            self.assertEqual(f.feed(bad), [])
            self.assertEqual(f.feed(client_frame(ASK)), [])

    def test_sixteen_colours_or_nothing(self):
        self.assertEqual(studio.sixteen(ASK), ((255, 106, 0),) * 16)
        self.assertIsNone(studio.sixteen('{"pads": null}'))
        for bad in ("", "[]", "{}", "tape", '{"pads":[]}', '{"pads":["ff6a00"]}', ASK.replace("ff6a00", "FF6A00"), ASK.replace("ff6a00", "red"),
                    ASK.replace('"ff6a00"', "7"), "[" * 4000):
            self.assertIs(studio.sixteen(bad), False, bad[:40])


class Together(unittest.IsolatedAsyncioTestCase):
    """The socket: hits out, colours in, and an old page that says nothing."""

    async def test_a_page_asks_over_the_socket_and_hits_go_on_past_anything_it_says(self):
        asked = []

        class Asked:
            def wants(self, page, colours): asked.append(colours)
            def gone(self, page): asked.append("gone")

        class Devices:
            def listing(self): return '{"devices": []}'

        server = await asyncio.start_server(lambda r, w: studio.serve(r, w, Devices(), Asked()), "127.0.0.1", 0)
        reader, writer = await asyncio.open_connection(*server.sockets[0].getsockname())
        writer.write(b"GET / HTTP/1.1\r\nOrigin: " + studio.ORIGIN.encode() + b"\r\nSec-WebSocket-Key: x\r\n\r\n")
        await reader.readuntil(b"\r\n\r\n")
        self.assertEqual(await reader.readexactly(17), studio.ws_frame('{"devices": []}'))
        writer.write(client_frame(ASK) + client_frame("nonsense") + b"\x81\x05hello")
        await until(lambda: asked)
        hit = bytes([0, 0x99, 36, 100])
        studio.broadcast(hit)
        self.assertEqual(await reader.readexactly(6), studio.ws_frame(hit))
        writer.close()
        await until(lambda: asked[-1] == "gone")
        self.assertEqual(asked, [((255, 106, 0),) * 16, "gone"])
        server.close()

    def test_a_chunk_reaches_the_lights_after_its_hits(self):
        order = []
        d = studio.Devices(None, lambda m: order.append("hit"), heard=lambda c, chunk: order.append("lights"))
        cable = studio.Cable(5, 0, "/dev/snd/midiC2D0", "JP1", "JP-1 Pad", 0, 2, "")
        d.cables[5] = cable
        was, studio.os = studio.os, type("os", (), {"read": staticmethod(lambda fd, n: b"\x99\x24\x7f"), "strerror": None})
        try:
            d.readable(5)
        finally:
            studio.os = was
        self.assertEqual(order, ["hit", "lights"])


class TestByHand(unittest.TestCase):
    """scripts/pad-light-test.py is what the parent runs on the kiosk before any of this is switched on."""
    SCRIPT = HERE.parents[3] / "scripts" / "pad-light-test.py"

    def block(self, path):
        src = path.read_text()
        return src[src.index("# ── the pad's own language ──"):src.index("# ── end of the pad's own language ──")]

    def test_it_speaks_with_the_same_code(self):
        self.assertEqual(self.block(self.SCRIPT), self.block(TEMPLATE))

    def test_it_too_writes_in_one_place_behind_the_allow_list(self):
        src = self.SCRIPT.read_text()
        self.assertEqual(len(re.findall(r"os\.write\b", src)), 1)
        self.assertLess(src.rindex("if not allowed(", 0, src.index("os.write")), src.index("os.write"))

    def script(self, said):
        spec = importlib.util.spec_from_file_location("pad_light_test", self.SCRIPT)
        script = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(script)
        script.say = lambda *a: said.append(" ".join(map(str, a)))
        return script

    def test_the_first_surprise_ends_it_and_the_colours_go_back(self):
        questions = 0
        while True:
            said, asked, pads = [], [], []
            script = self.script(said)

            class Pretend(script.DryPad):
                """Keeps colours only while its session is open, and forgets them when it is switched off
                (or not: `keeps`, the one thing step 6 is there to find out)."""
                def __init__(self):
                    super().__init__()
                    pads.append(self)
                    self.leds, self.session, self.commands, self.keeps = {}, False, set(), False

                def open(self):
                    self.session = False
                    if not self.keeps:
                        self.leds = {}

                def send(self, wire, what):
                    super().send(wire, what)
                    command, payload = script.understand(wire)
                    self.commands.add(command)
                    self.session = self.session or wire == script.HELLO
                    if command == script.COLOURS and self.session:
                        self.leds[self.bank, payload[0]] = payload[1 + 3 * payload[0]:4 + 3 * payload[0]]

            def answer(by_hand, question):
                asked.append(question)
                # To say no to "are the old colours back", it has kept them, from one question earlier.
                pads[0].keeps = pads[0].keeps or ("that is done" in question and len(asked) == questions)
                return "no" if len(asked) == questions + 1 else "yes"

            script.DryPad, script.ByHand.answer = Pretend, answer
            result = script.main(["--dry-run"])
            if len(asked) <= questions:
                break
            only_told = any(x in asked[questions] for x in ("evening", "that is done"))
            self.assertEqual(result, 0 if only_told else 1, asked[questions])
            self.assertEqual(any("STOPPED AT STEP" in x for x in said), not only_told)
            own = script.OwnColours(pads[0].ask(script.ASK_PRESET, script.PRESET, "")[1])
            for (bank, i), (g, r, b) in pads[0].leds.items():
                self.assertEqual((r, g, b), own.pads[bank][i], asked[questions])
            self.assertNotIn(0x68, pads[0].commands)
            questions += 1
        self.assertGreater(questions, 12)

    def test_a_dry_run_opens_nothing_and_goes_through_every_step(self):
        said, touched = [], []
        script = self.script(said)
        script.os = type("os", (), {"open": staticmethod(lambda *a: touched.append(a)), "write": staticmethod(lambda *a: touched.append(a)),
                                    "path": script.os.path, "strerror": script.os.strerror})
        self.assertEqual(script.main(["--dry-run"]), 0)
        self.assertEqual(touched, [])
        for n in range(1, 7):
            self.assertTrue(any(line.strip().startswith(f"STEP {n} OF 6") for line in said), n)


if __name__ == "__main__":
    unittest.main()
