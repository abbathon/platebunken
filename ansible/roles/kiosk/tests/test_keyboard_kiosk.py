"""DevTools on a kiosk with a keyboard, tested against the role's own defaults and templates.

    <ansible's python> -m unittest discover -s ansible/roles/kiosk/tests -v

kiosk_keyboard (defaults/main.yml) has to mean two things at once on that kiosk: Chromium's
policy disallows DevTools, and Chromium is started without the debug port. These tests render
the real chromium-policy.json.j2 and kiosk.sh.j2 with the role's defaults, once as kiosk 1
(no host_vars) and once with host_vars/second-kiosk.example.yml, and read the result.

Unlike the other tests here this one needs Jinja2 and PyYAML, which Ansible's own Python has
and the system's may not. Without them it is skipped, not passed: run it with the interpreter
on the first line of `which ansible`.
"""
import json
import pathlib
import re
import unittest

try:
    import jinja2
    import yaml
except ImportError:  # pragma: no cover
    jinja2 = yaml = None

ROLE = pathlib.Path(__file__).resolve().parent.parent
ANSIBLE = ROLE.parents[1]
KIOSK_1_URL = "http://server.example:8080/"


def environment():
    env = jinja2.Environment(undefined=jinja2.StrictUndefined, keep_trailing_newline=True)
    # Stand-ins for the Ansible filters these templates use.
    env.filters["regex_replace"] = lambda s, pattern, repl: re.sub(pattern, repl, str(s))
    env.filters["regex_search"] = lambda s, pattern, *groups: (
        (lambda m: None if not m else [m.group(int(g.lstrip("\\"))) for g in groups] if groups else m.group(0))(re.search(pattern, str(s))))
    env.filters["to_json"] = json.dumps
    env.filters["bool"] = lambda v: str(v).strip().lower() in ("1", "true", "yes", "on")
    return env


def variables(env, host_vars):
    """Role defaults under host vars, with the defaults that are themselves templates worked out."""
    v = {**yaml.safe_load((ROLE / "defaults" / "main.yml").read_text()), **host_vars}
    for _ in range(5):   # a default may be built on another default
        pending = {k: x for k, x in v.items() if isinstance(x, str) and "{{" in x}
        if not pending:
            return v
        for k, x in pending.items():
            # Ansible keeps a backslash in a variable's template as it is ('\\1' in the YAML is
            # the backreference \\1); plain Jinja2 would read it as an escape (the byte 0x01).
            v[k] = env.from_string(x.replace("\\", "\\\\")).render(v)
    raise AssertionError(f"defaults that never settle: {sorted(pending)}")


def render(template, host_vars):
    env = environment()
    # kiosk_home is a fact the role sets itself, in tasks/main.yml.
    v = variables(env, {"inventory_hostname": "kiosk", "kiosk_user": "kiosk", "kiosk_home": "/home/kiosk", **host_vars})
    return env.from_string((ROLE / "templates" / template).read_text()).render(v)


def launched_with_port(host_vars):
    return "--remote-debugging-port" in render("kiosk.sh.j2", host_vars)


def watch_port(host_vars):
    return re.search(r"^PORT = (.*)$", render("platebunken-freeze-watch.py.j2", host_vars), re.M).group(1)


def second_kiosk():
    return yaml.safe_load((ANSIBLE / "host_vars" / "second-kiosk.example.yml").read_text())


@unittest.skipIf(jinja2 is None, "needs Jinja2 and PyYAML: run with Ansible's own Python")
class KeyboardKiosk(unittest.TestCase):
    def test_kiosk_1_is_what_it_was_devtools_allowed_for_the_port(self):
        policy = json.loads(render("chromium-policy.json.j2", {"kiosk_url": KIOSK_1_URL}))
        self.assertEqual(policy["DeveloperToolsAvailability"], 1)
        self.assertTrue("--remote-debugging-port=9222" in render("kiosk.sh.j2", {"kiosk_url": KIOSK_1_URL}))

    def test_the_screen_mode_is_set_only_when_asked_for_and_before_the_page_opens(self):
        self.assertNotIn("xrandr", render("kiosk.sh.j2", {"kiosk_url": KIOSK_1_URL}))
        sh = render("kiosk.sh.j2", {"kiosk_url": KIOSK_1_URL, "kiosk_display_mode": "2560x1440"})
        self.assertIn('xrandr --output "$PANEL" --mode 2560x1440 ||', sh)
        self.assertLess(sh.index("xrandr --output"), sh.index("while true; do"))

    def test_port_turned_off_by_hand_disallows_devtools_as_before(self):
        v = {"kiosk_url": KIOSK_1_URL, "kiosk_remote_debugging_port": 0}
        self.assertEqual(json.loads(render("chromium-policy.json.j2", v))["DeveloperToolsAvailability"], 2)
        self.assertFalse(launched_with_port(v))

    def test_a_keyboard_kiosk_disallows_devtools_and_has_no_port_whatever_the_port_says(self):
        for port in (9222, "9222", 0):
            v = {"kiosk_url": KIOSK_1_URL, "kiosk_keyboard": True, "kiosk_remote_debugging_port": port}
            self.assertEqual(json.loads(render("chromium-policy.json.j2", v))["DeveloperToolsAvailability"], 2, port)
            self.assertFalse(launched_with_port(v), port)

    def test_the_second_kiosk_example_is_a_keyboard_kiosk_with_kor_arti(self):
        v = second_kiosk()
        self.assertIs(v["kiosk_keyboard"], True)
        self.assertRegex(v["kiosk_url"], r"[?&]korarti=1(&|$)")
        policy = json.loads(render("chromium-policy.json.j2", v))
        self.assertEqual(policy["DeveloperToolsAvailability"], 2)
        self.assertEqual(policy["URLAllowlist"][0], "https://platebunken.example/", "the query is not part of the allowlist")
        for site in ("https://korarti.no", "https://feide.no"):
            self.assertIn(site, policy["URLAllowlist"])
        self.assertEqual(policy["URLBlocklist"], ["*"])
        self.assertFalse(launched_with_port(v))

    def test_the_freeze_watch_of_a_keyboard_kiosk_has_no_port(self):
        v = {**second_kiosk(), "inventory_hostname": "kiosk-2"}
        self.assertEqual(watch_port(v), "0")
        self.assertEqual(watch_port({"kiosk_url": KIOSK_1_URL}), "9222")


if __name__ == "__main__":
    unittest.main()
