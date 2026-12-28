"""What keeps the host in order (tasks/care.yml): the parts that would do harm if they were wrong.

    <the python of ansible-playbook> -m unittest discover -s ansible/roles/base/tests -v

(it needs jinja2 and yaml, which ansible brings)
"""
import os
import pathlib
import re
import subprocess
import tempfile
import unittest

try:
    import jinja2
    import yaml
except ImportError:
    raise unittest.SkipTest("needs Jinja2 and PyYAML: run with Ansible's own Python")

ROLE = pathlib.Path(__file__).resolve().parents[1]
TASKS = yaml.safe_load((ROLE / "tasks" / "care.yml").read_text())
DEFAULTS = yaml.safe_load((ROLE / "defaults" / "main.yml").read_text())


def task(name):
    return next(t for t in TASKS if t["name"] == name)


def render(name, **settings):
    env = jinja2.Environment(trim_blocks=True, keep_trailing_newline=True, undefined=jinja2.StrictUndefined)
    return env.from_string((ROLE / "templates" / name).read_text()).render(**settings)


class FirmwareSource(unittest.TestCase):
    def fix(self, text):
        r = task("Debian's firmware archive is among the sources")["ansible.builtin.replace"]
        return re.sub(r["regexp"], r["replace"], text, flags=re.M)

    def test_only_lines_with_main_alone_are_changed_and_only_once(self):
        before = ("#deb cdrom:[Debian 13]/ trixie main non-free-firmware\n"
                  "deb http://mirror.example/debian/ trixie main\n"
                  "deb-src http://mirror.example/debian/ trixie main \n"
                  "# deb http://mirror.example/debian/ sid main\n"
                  "deb http://mirror.example/debian trixie-updates main contrib\n")
        after = ("#deb cdrom:[Debian 13]/ trixie main non-free-firmware\n"
                 "deb http://mirror.example/debian/ trixie main non-free-firmware\n"
                 "deb-src http://mirror.example/debian/ trixie main non-free-firmware\n"
                 "# deb http://mirror.example/debian/ sid main\n"
                 "deb http://mirror.example/debian trixie-updates main contrib\n")
        self.assertEqual(self.fix(before), after)
        self.assertEqual(self.fix(after), after)


class NightRestart(unittest.TestCase):
    """The check runs for real, with a pretend `pactl`. It never restarts anything itself."""

    def check(self, pactl, flag=True, stack="pipewire"):
        with tempfile.TemporaryDirectory() as d:
            d = pathlib.Path(d)
            stubs = {"id": "echo 1000", "runuser": 'while [ "$1" != -- ]; do shift; done; shift; exec "$@"',
                     "timeout": 'shift; exec "$@"', "pactl": pactl}
            for name, body in stubs.items():
                (d / name).write_text(f"#!/bin/sh\n{body}\n")
                (d / name).chmod(0o755)
            script = d / "check.sh"
            script.write_text(render("platebunken-night-restart.sh.j2", audio_stack=stack, kiosk_user="kid"))
            if flag:
                (d / "flag").touch()
            return subprocess.run(["/bin/sh", script], env={"PATH": f"{d}:{os.defpath}:/usr/bin:/bin", "RESTART_FLAG": str(d / "flag")},
                                  capture_output=True, text=True).returncode

    def test_yes_when_an_update_needs_it_and_all_is_quiet(self):
        self.assertEqual(self.check("true"), 0)

    def test_yes_when_only_the_browser_holds_the_sound_open(self):
        self.assertEqual(self.check("echo '  application.process.binary = \"chromium\"'"), 0)

    def test_no_while_music_plays(self):
        self.assertEqual(self.check("echo '  application.name = \"PipeWire ALSA [squeezelite]\"'"), 1)

    def test_no_when_nothing_needs_it(self):
        self.assertEqual(self.check("true", flag=False), 1)

    def test_no_when_it_cannot_ask(self):
        self.assertEqual(self.check("exit 1"), 1)

    def test_the_timer_never_catches_up_by_day(self):
        timer = render("platebunken-night-restart.timer.j2", kiosk_night_restart="04:30")
        self.assertIn("OnCalendar=*-*-* 04:30\n", timer)
        self.assertIn("Persistent=false\n", timer)

    def test_the_check_decides_before_the_restart(self):
        service = render("platebunken-night-restart.service.j2")
        self.assertIn("ExecCondition=/usr/local/bin/platebunken-night-restart.sh\n", service)


class OffUntilAsked(unittest.TestCase):
    def test_what_can_lock_out_restart_or_darken_is_off_by_default(self):
        self.assertIs(DEFAULTS["kiosk_ssh_keys_only"], False)
        self.assertIs(DEFAULTS["kiosk_nvidia_off"], False)
        self.assertEqual(DEFAULTS["kiosk_night_restart"], "")

    def test_the_network_the_sound_and_ssh_are_never_on_the_list(self):
        for unit in DEFAULTS["kiosk_unused_units"]:
            self.assertNotRegex(unit, r"(?i)^(ssh|network|wpa|lightdm|bluetooth|pipewire|wireplumber|dbus)")


if __name__ == "__main__":
    unittest.main()
