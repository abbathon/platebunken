"""The guard that keeps the FM-1 synth out of the kiosk's sound, tested against the files Ansible installs.

    python3 -I -m unittest discover -s ansible/roles/audio/tests -v

WirePlumber is not here, so its matching is done again in a few lines, as its source has it: a rule
applies when every property in one of its `matches` is the same text (match_rules_update_properties,
0.5.8). The devices are the ones the two kiosks have today, by name. The microphone's number was never
written down, so one test tries many numbers instead: no pair but the synth's can match.
"""
import importlib.util
import itertools
import pathlib
import re
import unittest

ROLE = pathlib.Path(__file__).resolve().parent.parent
RULE = (ROLE / "files" / "51-platebunken-synth.conf").read_text()

spec = importlib.util.spec_from_file_location("synth_check", ROLE / "files" / "platebunken-synth-check.py")
check = importlib.util.module_from_spec(spec)
spec.loader.exec_module(check)


def spa_json(text):
    """SPA-JSON, as far as this file goes: `=` for `:`, commas optional, bare words, # comments."""
    toks = re.findall(r'"[^"]*"|[{}\[\]]|[^\s{}\[\]=,:"]+', re.sub(r"#.*", "", text))
    pos = 0

    def value():
        nonlocal pos
        t = toks[pos]
        pos += 1
        if t == "{":
            out = {}
            while toks[pos] != "}":
                k = toks[pos].strip('"')
                pos += 1
                out[k] = value()
            pos += 1
            return out
        if t == "[":
            out = []
            while toks[pos] != "]":
                out.append(value())
            pos += 1
            return out
        return t[1:-1] if t[0] == '"' else {"true": True, "false": False}.get(t, t)

    root = {}
    while pos < len(toks):
        k = toks[pos]
        pos += 1
        root[k] = value()
    return root


def with_rules(props):
    out = dict(props)
    for rule in spa_json(RULE)["monitor.alsa.rules"]:
        if any(all(out.get(k) == v for k, v in m.items()) for m in rule["matches"]):
            out.update(rule["actions"]["update-props"])
    return out


def card(vendor, product, name, **more):
    return {"device.vendor.id": vendor, "device.product.id": product, "device.product.name": name, **more}


SYNTH = card("0x4c4a", "0xc755", "FM-1")
TODAY = {
    "the laptop's own sound card, where the speaker is": card("0x8086", "0xa348", "Built-in Audio", **{"device.bus": "pci", "device.form-factor": "internal"}),
    "the pad controller": card("0x574b", "0x4450", "JP-1 Pad", **{"device.bus": "usb"}),
    "the microphone": card("0x0000", "0x0000", "MIC VOX", **{"device.bus": "usb"}),
    "a card that says no number": {"device.product.name": "USB Audio Device"},
}


class Rule(unittest.TestCase):
    def test_the_synth_is_disabled_whatever_it_calls_itself(self):
        for name in ("FM-1", "USB Composite Device", ""):
            self.assertIs(with_rules({**SYNTH, "device.product.name": name}).get("device.disabled"), True, name)

    def test_todays_devices_are_left_exactly_as_they_are(self):
        for what, props in TODAY.items():
            self.assertEqual(with_rules(props), props, what)

    def test_no_name_ever_matches_only_the_two_numbers_together(self):
        self.assertEqual(spa_json(RULE)["monitor.alsa.rules"][0]["matches"], [{"device.vendor.id": "0x4c4a", "device.product.id": "0xc755"}])
        # The chip maker's number is in other gadgets too: another product of theirs is not the synth.
        others = ["0x4c4a", "0xc755", "0x4c4b", "0x0001", "0x0d8c", "0x1235", "0xffff"]
        for v, p in itertools.product(others, others):
            if (v, p) != ("0x4c4a", "0xc755"):
                props = card(v, p, "USB Composite Device")
                self.assertEqual(with_rules(props), props, (v, p))

    def test_it_adds_one_rule_and_sets_nothing_else(self):
        conf = spa_json(RULE)
        self.assertEqual(list(conf), ["monitor.alsa.rules"], "no profile, no feature: only the list WirePlumber joins to its own")
        self.assertEqual(len(conf["monitor.alsa.rules"]), 1)
        self.assertEqual(conf["monitor.alsa.rules"][0]["actions"], {"update-props": {"device.disabled": True}})


class Tasks(unittest.TestCase):
    tasks = (ROLE / "tasks" / "pipewire.yml").read_text()

    def task(self, name):
        return re.search(rf"- name: {re.escape(name)}\n(.*?)(?=\n- name: |\Z)", self.tasks, re.S).group(1)

    def test_the_rule_is_there_on_both_kiosks_studio_or_not(self):
        for name in ("WirePlumber drop-in directory", "PipeWire never uses the synth's sound"):
            self.assertNotIn("when:", self.task(name), name)

    def test_a_new_rule_restarts_wireplumber_and_nothing_else_does(self):
        t = self.task("A changed MIDI setting, synth rule, output or microphone needs WirePlumber restarted")
        self.assertIn("audio_wp_synth.changed", t)
        self.assertIn("restart wireplumber.service", t)

    def test_the_check_comes_after_the_restart(self):
        order = ["platebunken-synth-check --cards", "src: 51-platebunken-synth.conf", "restart wireplumber.service", "--had"]
        self.assertEqual(sorted(order, key=self.tasks.index), order, "asked before, written, restarted, asked again")

    def test_the_way_back_to_alsa_takes_both_files_away(self):
        alsa = (ROLE / "tasks" / "alsa.yml").read_text()
        self.assertIn("/etc/wireplumber/wireplumber.conf.d/51-platebunken-synth.conf", alsa)
        self.assertIn("/usr/local/bin/platebunken-synth-check", alsa)


def device(i, card_no, desc, vendor="0x8086", product="0xa348"):
    return {"id": i, "type": "PipeWire:Interface:Device", "info": {"props": {
        "media.class": "Audio/Device", "device.name": f"alsa_card.{i}", "device.description": desc, "api.alsa.card": card_no, "device.vendor.id": vendor, "device.product.id": product}}}


def node(i, dev, cls, name, desc):
    return {"id": i, "type": "PipeWire:Interface:Node", "info": {"props": {
        "media.class": cls, "device.id": dev, "node.name": name, "node.description": desc}}}


def defaults(sink):
    return {"id": 9, "type": "PipeWire:Interface:Metadata", "props": {"metadata.name": "default"},
            "metadata": [{"subject": 0, "key": "default.audio.sink", "type": "Spa:String:JSON", "value": {"name": sink}}]}


BUILT_IN = [device(40, 0, "Built-in Audio"), node(41, 40, "Audio/Sink", "alsa_output.pci", "Built-in Audio Analog Stereo")]
MIC = [device(50, 2, "MIC VOX", "0x1111", "0x2222"), node(51, 50, "Audio/Source", "alsa_input.usb", "MIC VOX Mono")]
CARDS = {0: ("PCH", "", True), 1: ("Pad", "574b:4450", False), 2: ("VOX", "1111:2222", True)}
FM1 = {3: ("FM1", "4c4a:c755", True)}


class Check(unittest.TestCase):
    def test_todays_cards_all_here_and_no_synth_plugged_in(self):
        ok, lines = check.judge([*BUILT_IN, *MIC, defaults("alsa_output.pci")], CARDS)
        self.assertTrue(ok)
        text = "\n".join(lines)
        self.assertIn("nothing is proved yet", text)
        self.assertIn("card 0: PCH, in PipeWire", text)
        self.assertIn("card 2: VOX, in PipeWire", text)
        self.assertNotIn("card 1", text, "a pad controller has no sound for PipeWire to use")
        self.assertIn("the record plays to: Built-in Audio Analog Stereo", text)

    def test_the_synth_plugged_in_and_kept_out_is_the_proof(self):
        ok, lines = check.judge([*BUILT_IN, *MIC, defaults("alsa_output.pci")], {**CARDS, **FM1})
        self.assertTrue(ok)
        self.assertIn("The guard works", lines[0])

    def test_the_synth_in_pipewire_is_a_failure_and_the_record_on_it_is_said(self):
        got = [device(60, 3, "FM-1", "0x4c4a", "0xc755"), node(61, 60, "Audio/Sink", "alsa_output.fm1", "FM-1 Analog Stereo")]
        ok, lines = check.judge([*BUILT_IN, *MIC, *got, defaults("alsa_output.fm1")], {**CARDS, **FM1})
        self.assertFalse(ok)
        self.assertIn("NOT kept out", lines[0])
        self.assertTrue(any("FM-1 Analog Stereo  <- THE SYNTH" in l for l in lines))

    def test_a_card_that_was_there_before_and_is_gone_is_a_failure(self):
        had = check.names([*BUILT_IN, *MIC])
        self.assertEqual(had, "alsa_card.40 alsa_card.50")
        self.assertTrue(check.judge([*BUILT_IN, *MIC, defaults("alsa_output.pci")], CARDS, had)[0])
        ok, lines = check.judge([*BUILT_IN, defaults("alsa_output.pci")], CARDS, had)
        self.assertFalse(ok)
        self.assertIn("GONE: PipeWire had alsa_card.50 before this run, and has not now", lines)

    def test_a_card_pipewire_never_had_is_said_and_is_no_failure(self):
        ok, lines = check.judge([*BUILT_IN, defaults("alsa_output.pci")], {**CARDS, 4: ("HDMI", "", True)}, check.names(BUILT_IN))
        self.assertTrue(ok)
        self.assertIn("card 4: HDMI, not in PipeWire", lines)

    def test_the_synth_going_away_with_the_rule_is_what_the_rule_is_for(self):
        got = [device(60, 3, "FM-1", "0x4c4a", "0xc755")]
        self.assertEqual(check.names([*BUILT_IN, *got]), "alsa_card.40")

    def test_it_only_reads(self):
        src = (ROLE / "files" / "platebunken-synth-check.py").read_text()
        self.assertEqual(re.findall(r"subprocess\.run\((\[.*?\])", src), ['["pw-dump"]'])
        self.assertNotRegex(src, r"open\([^)]*['\"][wa]b?['\"]")


if __name__ == "__main__":
    unittest.main()
