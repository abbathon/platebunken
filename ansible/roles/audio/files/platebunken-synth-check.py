#!/usr/bin/env python3
# Managed by Ansible — platebunken/ansible/roles/audio. Hand edits will be overwritten.
#
# Is the synth kept out of the kiosk's sound? Reads only: what PipeWire has (pw-dump) and what the
# kernel has (/proc/asound). Run it as the kiosk's own user, whose PipeWire it asks:
#
#     platebunken-synth-check
#
#   exit 0   PipeWire does not have the synth. The line about the synth says whether it was plugged
#            in: only then is the guard proved.
#   exit 1   the synth is in PipeWire. Pull it out, and restart WirePlumber (ansible/README.md, "The synth").
#   exit 2   PipeWire did not answer.
#
# The playbook asks twice. `--cards` before anything is changed: the sound cards PipeWire has, as one
# line. `--had "<that line>"` afterwards: exit 1 also when one of those is gone.
#
# Standard library only; tests/test_synth_guard.py loads this file.
import glob, json, os, re, subprocess, sys

SYNTH = ("0x4c4a", "0xc755")


def props_of(o):
    return (o.get("info") or {}).get("props") or {}


def is_synth(p):
    return (str(p.get("device.vendor.id", "")).lower(), str(p.get("device.product.id", "")).lower()) == SYNTH


def devices_of(dump):
    return {o["id"]: props_of(o) for o in dump if o.get("type") == "PipeWire:Interface:Device"
            and props_of(o).get("media.class") == "Audio/Device"}


def names(dump):
    """The sound cards PipeWire has now, the synth never among them, as one line."""
    return " ".join(sorted(str(p.get("device.name")) for p in devices_of(dump).values() if not is_synth(p)))


def judge(dump, cards, had=""):
    """What pw-dump says, against the kernel's cards: {number: (name, usb id, has sound)}, and the
    cards PipeWire had before (`names`). Returns (ok, lines)."""
    devices = devices_of(dump)
    nodes = [props_of(o) for o in dump if o.get("type") == "PipeWire:Interface:Node"
             and str(props_of(o).get("media.class", "")).startswith(("Audio/Sink", "Audio/Source"))]
    default = {}
    for o in dump:
        if (o.get("props") or {}).get("metadata.name") == "default":
            for m in o.get("metadata") or []:
                v = m.get("value")
                default[m.get("key")] = v.get("name") if isinstance(v, dict) else v
    ok, lines = True, []

    here = [n for n, (_, usb, _) in cards.items() if usb == f"{SYNTH[0][2:]}:{SYNTH[1][2:]}"]
    theirs = [i for i, p in devices.items() if is_synth(p) or str(p.get("api.alsa.card", "")) in map(str, here)]
    if theirs:
        ok = False
        lines.append("synth: NOT kept out. PipeWire has it as a sound card: " + ", ".join(str(devices[i].get("device.description")) for i in theirs))
    elif here:
        lines.append(f"synth: plugged in (card {here[0]}, {cards[here[0]][0]}), and PipeWire does not have it. The guard works.")
    else:
        lines.append("synth: not plugged in, so nothing is proved yet. Plug it in and run this again.")

    has = {str(p.get("api.alsa.card")) for p in devices.values()}
    for n, (name, _, sound) in sorted(cards.items()):
        if n in here or not sound:
            continue   # a pad controller is a card with MIDI and no sound: PipeWire has no use for it
        # Not every card has to be: an unused HDMI output may never have been.
        lines.append(f"card {n}: {name}, {'in PipeWire' if str(n) in has else 'not in PipeWire'}")
    now = names(dump).split()
    for name in had.split():
        if name not in now:
            ok = False
            lines.append(f"GONE: PipeWire had {name} before this run, and has not now")

    bad = {p.get("node.name") for p in nodes if p.get("device.id") in theirs}
    for key, what in (("default.audio.sink", "the record plays to"), ("default.audio.source", "the default microphone is")):
        name = default.get(key)
        says = next((p.get("node.description") for p in nodes if p.get("node.name") == name), None)
        lines.append(f"{what}: {says or name or 'nothing'}{'  <- THE SYNTH' if name in bad else ''}")
    return ok, lines


def cards_here(root="/proc/asound"):
    out = {}
    for d in glob.glob(f"{root}/card[0-9]*"):
        def read(f):
            try:
                return open(os.path.join(d, f)).read().strip()
            except OSError:
                return ""
        out[int(re.search(r"(\d+)$", d).group(1))] = (read("id"), read("usbid").lower(), bool(glob.glob(f"{d}/pcm*")))
    return out


def main(argv):
    try:
        dump = json.loads(subprocess.run(["pw-dump"], capture_output=True, timeout=10, check=True).stdout)
    except Exception as e:
        print(f"PipeWire did not answer: {e}")
        return 2
    if argv[:1] == ["--cards"]:
        print(names(dump))
        return 0
    ok, lines = judge(dump, cards_here(), argv[1] if argv[:1] == ["--had"] and len(argv) > 1 else "")
    print("\n".join(lines))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
