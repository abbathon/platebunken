#!/usr/bin/python3
# Managed by Ansible — platebunken/ansible/roles/base.
"""The laptop's last seconds, for when it stops without a word.

Kiosk 2 went dead on 2026-12-26 and 2026-12-29. The journal just ended, and a freeze looks there like
a person who held the power button. So once a second while the screen is on, and twice a minute while it is
off, one line goes all the way to the disk: the time, the graphics chip's speed, the hottest sensor, what the
processor draws in watts, and the load. The power button is written the moment it goes down or up.
Of keys it looks at the power button's alone; no other key is ever written.

    /var/log/platebunken-recorder.log      (and .1, the one before; 4 MB each, some twelve hours in all)

A line "start" follows a gap. Read the lines before it: "power down" there means a person.
"""
import glob
import os
import select
import struct
import time

LOG = os.environ.get("RECORDER_LOG", "/var/log/platebunken-recorder.log")
MAX = 4_000_000
EVENT = struct.Struct("llHHi")   # linux/input.h, struct input_event
EV_KEY, KEY_POWER = 1, 116
BUTTONS = ("Power Button", "Intel HID events", "Intel HID 5 button array")


def read(path):
    try:
        with open(path) as f:
            return f.read().strip()
    except OSError:
        return ""


def power_events(data):
    """What the power button did, of the raw events one read gave. Every other key is passed over."""
    whole = len(data) - len(data) % EVENT.size
    return ["power down" if value else "power up"
            for _, _, kind, code, value in EVENT.iter_unpack(data[:whole]) if kind == EV_KEY and code == KEY_POWER and value in (0, 1)]


class Log:
    def __init__(self, path=LOG, most=MAX):
        self.path, self.most = path, most
        self.fd = os.open(path, os.O_WRONLY | os.O_APPEND | os.O_CREAT, 0o640)

    def write(self, text):
        now = time.time()
        stamp = time.strftime("%Y-%m-%dT%H:%M:%S", time.localtime(now)) + f".{int(now * 10) % 10}"
        os.write(self.fd, f"{stamp} {text}\n".encode())
        os.fdatasync(self.fd)    # without this the last half minute is lost with the power
        if os.fstat(self.fd).st_size > self.most:
            os.close(self.fd)
            os.replace(self.path, self.path + ".1")
            self.fd = os.open(self.path, os.O_WRONLY | os.O_APPEND | os.O_CREAT, 0o640)


def main():
    log = Log()
    card = next(iter(sorted(glob.glob("/sys/class/drm/card*/gt_act_freq_mhz"))), "")
    panel = next(iter(sorted(glob.glob("/sys/class/drm/card*-eDP-*/dpms"))), "")
    zones = glob.glob("/sys/class/thermal/thermal_zone*/temp")
    rapl, before = "/sys/class/powercap/intel-rapl:0/energy_uj", None
    fds = []
    for name in glob.glob("/sys/class/input/event*/device/name"):
        if read(name) in BUTTONS:
            fds.append(os.open("/dev/input/" + name.split("/")[4], os.O_RDONLY | os.O_NONBLOCK))
    log.write(f"start, up {read('/proc/uptime').split(' ')[0]} s, top speed {read(card.replace('act', 'max')) if card else '?'} MHz")
    due = 0.0
    while True:
        ready = select.select(fds, [], [], max(0.0, due - time.monotonic()))[0]
        for fd in ready:
            try:
                for what in power_events(os.read(fd, EVENT.size * 64)):
                    log.write(what)
            except BlockingIOError:
                pass
            except OSError:      # the device went away
                fds.remove(fd)
        now = time.monotonic()
        if now < due:
            continue
        on = read(panel) != "Off"
        due = now + (1 if on else 30)
        temps = [int(t) for t in map(read, zones) if t.lstrip("-").isdigit()]
        uj, watts = read(rapl), "?"
        if uj.isdigit():
            if before and int(uj) >= before[1]:
                watts = f"{(int(uj) - before[1]) / 1e6 / (now - before[0]):.0f}"
            before = (now, int(uj))
        load = read("/proc/loadavg").split(" ")[0]
        log.write(f"{'on' if on else 'off'} gpu={read(card) if card else '?'}MHz hot={max(temps, default=0) // 1000}C cpu={watts}W load={load}")


if __name__ == "__main__":
    main()
