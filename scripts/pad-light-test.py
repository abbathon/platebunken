#!/usr/bin/env python3
"""Can the kiosk light the pads? Six steps, by hand, beside the real JP-1 (docs/research/24-pad-uses.md §9.3).

A quarter of an hour, when the child is not there. It goes one step at a time, says in plain words
what you should see on the pad, asks before each step that sends anything, stops at the first
surprise, and puts the pad's own colours back whatever happens. Nothing is stored on the pad: the
only line here that writes asks the allow-list first, and the command that saves is not on it.

IT RUNS INSTEAD OF THE HELPER, not beside it: only one program at a time can read the pad. On the kiosk:

    sudo systemctl stop platebunken-studio        # the pads are silent on the screen from now on
    sudo python3 pad-light-test.py
    sudo systemctl start platebunken-studio       # and everything is as it was

    python3 pad-light-test.py --dry-run           # anywhere: says every step, sends and opens nothing

Standard library only. One file, so it can be copied over by itself.
"""
import errno, fcntl, glob, os, re, select, signal, struct, sys, time


# ── the pad's own language ─────────────────────────────────────────────────────────────────
# What may be said to the JP-1, and nothing else. Pure. scripts/pad-light-test.py carries this
# block word for word (a test compares them), so the test by hand proves the code that runs.
#
# Written here from two people's notes on the protocol, with no code of theirs:
#   JP-Pwned contributors, docs/protocol.md    https://github.com/drcircuit/JP-Pwned
#   Kira, "JamJum JP-1 Studio"                 https://kirajav.dev/en/projects/jamjum-jp1/
#
# Every message is 78 59, a command, the payload's length (three bytes, low first), the payload,
# and the complement of the payload's sum. All of it is sent as one stream of bits, lowest first,
# seven to a MIDI byte, as a SysEx.

HEAD = b"\x78\x59"
STATUS, COLOURS, PRESET = 0x50, 0x51, 0x67


def pack(raw):
    """Eight-bit bytes as a SysEx of seven-bit ones."""
    bits = int.from_bytes(raw, "little")
    return b"\xf0" + bytes((bits >> (7 * i)) & 0x7F for i in range((len(raw) * 8 + 6) // 7)) + b"\xf7"


def message(command, payload=b""):
    """A whole message, ready for the wire."""
    return pack(HEAD + bytes([command]) + len(payload).to_bytes(3, "little") + payload + bytes([~sum(payload) & 0xFF]))


def understand(wire):
    """(command, payload) of a message, or None for anything that is not exactly one, byte for byte."""
    body = bytes(wire[1:-1])
    if len(body) < 8 or wire[0] != 0xF0 or wire[-1] != 0xF7 or max(body) > 0x7F:
        return None
    bits = 0
    for i, b in enumerate(body):
        bits |= b << (7 * i)
    raw = bits.to_bytes(len(body), "little")[:len(body) * 7 // 8]
    command, payload = raw[2], raw[6:-1]
    return (command, payload) if message(command, payload) == wire else None


HELLO = message(0x11)              # open the editor's session: without it, colours are ignored
GOODBYE = message(0x75)
ASK_STATUS = message(0x66)         # which banks show; answered with STATUS
ASK_PRESET = message(PRESET, b"\0")   # his settings and his 48 colours; answered with PRESET


def allowed(wire, status=None):
    """THE ALLOW-LIST: whether these finished bytes may go to the pad. Asked last of all, by the only
    line that writes. Six messages may: the four fixed ones above; the sixteen colours, for one pad
    of the sixteen; and choosing a pad bank, which is the pad's own last status (`status`) said back
    with nothing but the bank changed. Saving to the pad's flash (78 59 68) is not among them, and
    neither is anything unknown, so nothing is ever stored on his pad."""
    wire = bytes(wire)
    if wire in (HELLO, GOODBYE, ASK_STATUS, ASK_PRESET):
        return True
    said = understand(wire)
    if said is None:
        return False
    command, payload = said
    if command == COLOURS:
        return len(payload) == 55 and payload[0] < 16
    if command == STATUS:
        return (status is not None and len(payload) == len(status) == 32 and payload[2] < 3
                and payload[:2] + payload[3:] == status[:2] + status[3:])
    return False


def one_pad(pad, colours, marks):
    """Light one pad of the bank that shows. The message carries all sixteen colours, and the two bank
    keys' (`marks`: the knob bank's, then the pad bank's). Each colour is (red, green, blue)."""
    return message(COLOURS, bytes([pad]) + bytes(v for r, g, b in (*colours, *marks) for v in (g, r, b)))


def choose_bank(status, bank):
    return message(STATUS, status[:2] + bytes([bank]) + status[3:])


class OwnColours:
    """What the pad says its own colours are: a PRESET answer's 48 pads and the banks' keys."""

    def __init__(self, preset):
        if len(preset) != 824:
            raise ValueError("not the pad's settings")
        at = lambda o: (preset[o + 2], preset[o + 1], preset[o + 3])   # one byte of preset number first
        self.pads = [[at(312 + 3 * (16 * bank + i)) for i in range(16)] for bank in range(3)]
        self.knob_marks = [at(504 + 3 * k) for k in range(3)]
        self.pad_marks = [at(513 + 3 * k) for k in range(3)]

    def marks(self, status):
        return self.knob_marks[status[3] % 3], self.pad_marks[status[2] % 3]


class Answers:
    """The pad's answers, whole SysEx messages, out of the stream its third cable sends."""
    LONGEST = 2000

    def __init__(self):
        self.gathered = None

    def feed(self, chunk):
        out = []
        for b in chunk:
            if b == 0xF0:
                self.gathered = bytearray([b])
            elif b >= 0xF8 or self.gathered is None:
                continue
            else:
                self.gathered.append(b)
                if b == 0xF7:
                    out.append(bytes(self.gathered))
                if b >= 0x80 or len(self.gathered) > self.LONGEST:
                    self.gathered = None
        return out


# ── end of the pad's own language ──────────────────────────────────────────────────────────


PAD_USB_ID = "574b:4450"          # the measured JP-1; nothing is ever sent to anything else
LIGHT_CABLE = 2                   # its third cable: questions, answers and colours
STOP_IT = "sudo systemctl stop platebunken-studio"
START_IT = "sudo systemctl start platebunken-studio"

RAWMIDI_INFO = struct.Struct("=IIiiI64s80s32sII64s")
RAWMIDI_IOCTL_INFO = (2 << 30) | (RAWMIDI_INFO.size << 16) | (ord("W") << 8) | 0x01
RAWMIDI_STREAM_OUTPUT, RAWMIDI_STREAM_INPUT = 0, 1
CTL_IOCTL_RAWMIDI_PREFER_SUBDEVICE = (1 << 30) | (4 << 16) | (ord("U") << 8) | 0x42


class Surprise(Exception):
    """Something was not as it should be. The test ends here."""


def say(*words):
    try:
        print(*words, flush=True)
    except OSError:
        pass                      # the ssh connection went: the colours are still put back


def cable_of(fd, stream):
    buf = bytearray(RAWMIDI_INFO.size)
    struct.pack_into("=i", buf, 8, stream)
    fcntl.ioctl(fd, RAWMIDI_IOCTL_INFO, buf)
    return RAWMIDI_INFO.unpack(buf)[1]


def find_pad():
    """The pad's MIDI node, by its USB id, or None."""
    for path in sorted(glob.glob("/dev/snd/midiC*D*")):
        card = re.search(r"midiC(\d+)D", path).group(1)
        try:
            if open(f"/proc/asound/card{card}/usbid").read().strip().lower() == PAD_USB_ID:
                return path
        except OSError:
            pass
    return None


class Pad:
    """The real one."""
    dry = False

    def __init__(self):
        self.ins, self.out, self.status, self.stream = {}, None, None, Answers()
        self.hits = [0, 0]        # notes heard on its first and second cable

    def open(self):
        path = find_pad()
        if not path:
            raise Surprise("the pad is not plugged in (no USB device 574b:4450)")
        for _ in range(3):
            try:
                fd = os.open(path, os.O_RDONLY | os.O_NONBLOCK)
            except OSError as e:
                if e.errno == errno.EBUSY:
                    raise Surprise(f"something else is reading the pad. Stop the helper first:  {STOP_IT}")
                raise Surprise(f"{path}: {e.strerror} (run it with sudo)")
            self.ins[fd] = cable_of(fd, RAWMIDI_STREAM_INPUT)
        if LIGHT_CABLE not in self.ins.values():
            raise Surprise("the pad does not have the three cables it was measured with")
        ctl = os.open(f"/dev/snd/controlC{re.search(r'midiC([0-9]+)D', path).group(1)}", os.O_RDONLY | os.O_NONBLOCK)
        try:
            fcntl.ioctl(ctl, CTL_IOCTL_RAWMIDI_PREFER_SUBDEVICE, struct.pack("=i", LIGHT_CABLE))
            self.out = os.open(path, os.O_WRONLY | os.O_NONBLOCK | os.O_APPEND)
        finally:
            os.close(ctl)
        if cable_of(self.out, RAWMIDI_STREAM_OUTPUT) != LIGHT_CABLE:
            raise Surprise("the kernel gave another cable than the third one for writing")

    def close(self):
        for fd in [*self.ins, *([self.out] if self.out is not None else [])]:
            try:
                os.close(fd)
            except OSError:
                pass
        self.ins, self.out, self.stream = {}, None, Answers()

    def send(self, wire, what):
        if not allowed(wire, self.status):
            raise Surprise(f"this would have sent something that is not on the list ({what}); it was not sent")
        until = time.monotonic() + 1
        while True:
            try:
                if os.write(self.out, wire) == len(wire):
                    return
                raise Surprise("the pad took half a message")
            except BlockingIOError:
                if time.monotonic() > until:
                    raise Surprise("the pad takes no more messages")
                time.sleep(0.005)
            except OSError as e:
                raise Surprise(f"the pad could not be written to: {e.strerror}")

    def listen(self, seconds, show=False):
        """Read for a while. Counts the hits, and returns the answers that came."""
        answers, until = [], time.monotonic() + seconds
        while True:
            ready, _, _ = select.select(list(self.ins), [], [], max(0, until - time.monotonic()))
            for fd in ready:
                try:
                    chunk = os.read(fd, 255)     # whole messages of three bytes
                except BlockingIOError:
                    continue
                except OSError as e:
                    raise Surprise(f"the pad went away: {e.strerror}")
                cable = self.ins[fd]
                if cable == LIGHT_CABLE:
                    answers += [w for w in self.stream.feed(chunk) if understand(w)]
                else:
                    for i in range(len(chunk) - 2):      # whole messages, as this pad sends them
                        if chunk[i] & 0xF0 == 0x90 and chunk[i + 1] < 128 and 0 < chunk[i + 2] < 128:
                            self.hits[cable] += 1
                            if show and cable == 0:
                                say(f"   hit: pad {(chunk[i + 1] - 36) % 16 + 1}")
            if answers or time.monotonic() >= until:
                return answers

    def fresh(self):
        """Throw away what has come while the person was reading, and count hits from now."""
        for fd in self.ins:
            try:
                while os.read(fd, 255):
                    pass
            except BlockingIOError:
                pass
            except OSError as e:
                raise Surprise(f"the pad went away: {e.strerror}")
        self.stream, self.hits = Answers(), [0, 0]

    def ask(self, question, kind, what):
        self.listen(0.05)
        self.send(question, what)
        until = time.monotonic() + 1
        while time.monotonic() < until:
            for wire in self.listen(0.2):
                command, payload = understand(wire)
                if command == kind:
                    return wire, payload
        raise Surprise(f"the pad did not answer ({what})")

    def wait(self, seconds, show=False):
        until = time.monotonic() + seconds
        while time.monotonic() < until:
            self.listen(max(0, until - time.monotonic()), show)

    def gone(self):
        return find_pad() is None


class DryPad(Pad):
    """No pad at all: says what would be sent, and answers as the real one is expected to."""
    dry = True

    def __init__(self):
        super().__init__()
        self.bank, self.sent = 0, 0

    def open(self):
        say("   (dry run: no device is opened)")

    def close(self):
        pass

    def send(self, wire, what):
        if not allowed(wire, self.status):
            raise Surprise(f"not on the list: {what}")
        self.sent += 1
        if what:
            say(f"   (dry run: would send {what}, {len(wire)} bytes)")
        command, payload = understand(wire)
        if command == STATUS:
            self.bank = payload[2]

    def ask(self, question, kind, what):
        self.send(question, what)
        if kind == STATUS:
            wire = message(STATUS, bytes([120, 0, self.bank, 0]) + bytes(28))
        else:
            preset = bytearray(824)
            for bank, grb in enumerate((b"\x6a\xff\x00", b"\xff\x00\x00", b"\x99\x13\xff")):
                preset[313 + 48 * bank:361 + 48 * bank] = grb * 16
                preset[505 + 3 * bank:508 + 3 * bank] = preset[514 + 3 * bank:517 + 3 * bank] = grb
            wire = message(PRESET, bytes(preset))
        return wire, understand(wire)[1]

    def wait(self, seconds, show=False):
        pass

    def fresh(self):
        pass

    def gone(self):
        return True


class ByHand:
    def __init__(self, pad):
        self.pad, self.own, self.lit, self.step = pad, None, set(), 0

    # ── talking with the person ──

    def head(self, title):
        self.step += 1
        say(f"\nSTEP {self.step} OF 6: {title}")

    def go(self, what):
        """Ask before anything is sent."""
        say(f"   Now: {what}")
        if self.answer("   Press Enter to go on, or write no to stop: ") in ("n", "no", "nei", "stop"):
            raise Surprise("you stopped it")

    def right(self, question):
        while True:
            a = self.answer(f"   {question} (yes/no) ")
            if a in ("y", "yes", "ja", "j"):
                return True
            if a in ("n", "no", "nei"):
                return False

    def answer(self, question):
        if self.pad.dry:
            say(f"{question}(dry run: yes)")
            return "yes"
        try:
            return input(question).strip().lower()
        except EOFError:
            raise Surprise("nobody is there to answer")

    # ── talking with the pad ──

    def ask_status(self):
        wire, self.pad.status = self.pad.ask(ASK_STATUS, STATUS, "a question: which bank shows?")
        if len(self.pad.status) != 32 or self.pad.status[2] > 2 or self.pad.status[3] > 2:
            raise Surprise(f"the answer about the banks is not the one expected ({len(wire)} bytes)")
        return wire

    def paint(self, colours, pads, what):
        for i in pads:
            self.pad.send(one_pad(i, colours, self.own.marks(self.pad.status)), what)
            what = ""
        self.lit.add(self.pad.status[2])

    def put_back(self):
        """Its own colours on every bank that was painted, ending on the bank that shows."""
        if not self.lit or self.own is None:
            return
        self.pad.send(HELLO, "hello")          # it may have been switched off since the last one
        self.ask_status()
        here = self.pad.status[2]
        for bank in sorted(self.lit - {here}) + [here]:
            if bank != self.pad.status[2]:
                self.pad.send(choose_bank(self.pad.status, bank), f"choose bank {bank + 1}")
                self.pad.wait(0.1)
                self.ask_status()
            if bank in self.lit:
                for i in range(16):
                    self.pad.send(one_pad(i, self.own.pads[bank], self.own.marks(self.pad.status)), "" if i else f"bank {bank + 1}'s own colours")
        self.lit.clear()

    # ── the six steps ──

    def run(self):
        self.look()
        self.question()
        self.one_white_pad()
        self.banks()
        self.a_minute()
        self.off_and_on()

    def look(self):
        self.head("note how the pad looks. Nothing is sent.")
        say("   Take a photo of the pad. Press PAD BANK, take another, press it again, take a third.\n"
            "   Then press PAD BANK until the first bank shows again. NOTE REPEAT, FULL LEVEL and 16 LEVEL off.")
        self.go("nothing is sent yet; the pad is opened")
        self.pad.open()

    def question(self):
        self.head("only questions.")
        say("   You should see NOTHING change on the pad.")
        self.go("say hello, ask for its settings, ask which bank shows, say goodbye")
        self.pad.send(HELLO, "hello")
        wire, preset = self.pad.ask(ASK_PRESET, PRESET, "a question: your settings and colours?")
        if len(preset) != 824:
            raise Surprise(f"the answer about its settings has {len(wire)} bytes, not 952")
        self.preset, self.own = preset, OwnColours(preset)
        status = self.ask_status()
        self.pad.send(GOODBYE, "goodbye")
        say(f"   It answered: settings {len(wire)} bytes (952 expected), banks {len(status)} bytes (47 expected).")
        say("   Its own colours, as it tells them (red green blue):")
        for bank in range(3):
            say(f"     bank {bank + 1}: " + " ".join(bytes(c).hex() for c in self.own.pads[bank]))
        if not self.right(f"It says bank {self.pad.status[2] + 1} shows. Is that right, and does the pad look just as before?"):
            raise Surprise("the pad changed, or said the wrong bank, from questions alone")

    def one_white_pad(self):
        self.head("one pad white.")
        say("   PAD 1, the lower left one, should turn white. The other fifteen should not change.")
        self.go("send pad 1 white, once")
        self.pad.send(HELLO, "hello")
        self.ask_status()
        white = [(90, 90, 90)] + self.own.pads[self.pad.status[2]][1:]
        self.paint(white, [0], "pad 1 white")
        if not self.right("Is PAD 1 white, and the rest as before?"):
            raise Surprise("the picture on the pad was not the one that was sent")
        self.pad.fresh()
        say("   Hit every pad once, in ten seconds. Each hit should be written here at once.")
        self.pad.wait(10, show=True)
        say(f"   Heard {self.pad.hits[0]} hits.")
        if not self.pad.dry and self.pad.hits[0] == 0:
            raise Surprise("no hits came while a pad was lit")
        _, now = self.pad.ask(ASK_PRESET, PRESET, "a question: your settings and colours?")
        say("   (For the record: asked again, it answers with "
            + ("its own colours still." if now == self.preset else "the white one. The helper keeps the old answer, so that is fine.") + ")")
        self.put_back()
        if not self.right("Is PAD 1 back to its own colour?"):
            raise Surprise("its own colour did not come back")

    def banks(self):
        self.head("PAD BANK.")
        self.go("one question after you have pressed PAD BANK. Press it ONCE now, then Enter")
        if self.pad.dry:
            self.pad.bank = 1
        self.ask_status()
        if self.pad.status[2] != 1:
            raise Surprise(f"it says bank {self.pad.status[2] + 1}, not 2")
        say("   It knows: bank 2.")
        self.go("the kiosk presses it for you: the pad should go to bank 3, and a moment later to bank 1")
        for bank in (2, 0):
            self.pad.send(choose_bank(self.pad.status, bank), f"choose bank {bank + 1}")
            self.pad.wait(1.5)
            self.ask_status()
            if self.pad.status[2] != bank:
                raise Surprise(f"asked for bank {bank + 1}, and it says {self.pad.status[2] + 1}")
        if not self.right("Did it go to bank 3 and then to bank 1, with its own colours on both?"):
            raise Surprise("the bank did not follow")

    def a_minute(self):
        self.head("a minute of moving light while you drum.")
        say("   A slow wave of blue and amber goes over the pads: first at the brightest the studio uses, after\n"
            "   20 seconds the middle one, after 40 seconds the one for the evening. Drum all the time, with both\n"
            "   hands. Every hit is written here at once: look for one that is missing or late.")
        self.go("ten pictures a second for a minute")
        self.pad.fresh()
        start, n = time.monotonic(), 0
        for n in range(3 if self.pad.dry else 600):
            level = (1.0, 0.5, 0.1)[min(2, n // 200)]
            if n % 200 == 0 and not self.pad.dry:
                say(f"   --- {('brightest', 'middle', 'evening')[n // 200]} ---")
            picture = [self.wave(i, n / 10, level) for i in range(16)]
            self.paint(picture, range(16), "a picture, 16 messages" if self.pad.dry else "")
            if n % 5 == 0 and not self.pad.dry:
                self.pad.send(ASK_STATUS, "")
            self.pad.wait(max(0, start + (n + 1) / 10 - time.monotonic()), show=True)
        say("   --- stop drumming ---")
        self.pad.wait(2, show=True)
        a, b = self.pad.hits
        say(f"   Heard {a} hits on the pad's first cable and {b} on its second. It sends every hit on both.")
        self.ask_status()
        if abs(a - b) > 2:                     # one on its way as the counting began or ended is no loss
            raise Surprise("the two cables do not agree: hits were lost while the lights moved")
        if not self.right("Did every hit come, at once, all the way through?"):
            raise Surprise("hits were lost or late while the lights moved")
        if not self.right("Could you see the light in the evening part?"):
            say("   Good to know: choose the brightest of the three in /admin.")

    @staticmethod
    def wave(i, t, level):
        x = (t / 4 + (i % 4 + i // 4) / 8) % 1
        up = 0.15 + 0.85 * (1 - abs(2 * x - 1)) ** 2
        r, g, b = ((255, 90, 10) if i % 2 else (10, 110, 255))
        return tuple(int(v * up * level) for v in (r, g, b))

    def off_and_on(self):
        self.head("off and on. The most important one.")
        self.go("light the whole pad green, and leave it like that")
        self.ask_status()
        self.paint([(0, 70, 20)] * 16, range(16), "all green")
        say("   The pad has a battery, so pulling the cable is not enough: PULL OUT THE CABLE, SWITCH THE PAD OFF\n"
            "   (its own switch), count to five, switch it on again, and plug the cable back in.")
        self.answer("   Press Enter when that is done: ")
        self.pad.close()
        for _ in range(1 if self.pad.dry else 60):
            if self.pad.dry or not self.pad.gone():
                break
            time.sleep(0.5)
        if not self.pad.dry:
            time.sleep(1.5)
        self.pad.open()
        if not self.right("Are the OLD COLOURS back, on all three banks, as in your photos?"):
            raise Surprise("THE PAD KEPT OUR COLOURS WHEN IT WAS OFF. So colours are being stored: leave the lights off in /admin, and drop the idea")
        self.lit.clear()
        self.go("one last question: are its settings the same as when we began?")
        self.pad.send(HELLO, "hello")
        _, now = self.pad.ask(ASK_PRESET, PRESET, "a question: your settings and colours?")
        if now != self.preset:
            raise Surprise("its settings are not the same as in step 2")
        say("   They are the same, every byte.")


def main(args):
    if [a for a in args if a != "--dry-run"]:
        say(__doc__)
        return 2

    def ended(*_):
        raise KeyboardInterrupt
    for name in ("SIGHUP", "SIGTERM"):
        signal.signal(getattr(signal, name), ended)
    pad = DryPad() if "--dry-run" in args else Pad()
    test, result = ByHand(pad), 1
    say("Stop at any time with Ctrl-C: the pad gets its own colours back.")
    try:
        test.run()
        say("\nALL SIX STEPS PASSED. The lights can be switched on: /admin, Oppsett, Studio, \"Lys i padene\".")
        result = 0
    except Surprise as e:
        say(f"\nSTOPPED AT STEP {test.step}: {e}.")
        say("Nothing more is sent, except its own colours if any were changed.")
    except KeyboardInterrupt:
        say(f"\nSTOPPED AT STEP {test.step} by you.")
    finally:
        try:
            if pad.dry or pad.out is not None:
                test.put_back()
                pad.send(GOODBYE, "goodbye")
        except (Surprise, OSError, KeyboardInterrupt) as e:
            say(f"The colours could not be put back ({e}). Switch the pad off and on: that brings them back.")
        pad.close()
    say(f"Now start the helper again:  {START_IT}")
    return result


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
