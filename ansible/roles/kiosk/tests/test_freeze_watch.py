"""The freeze watch on a kiosk with no DevTools port, tested against the deployed template.

    python3 -I -m unittest discover -s ansible/roles/kiosk/tests -v

A kiosk with a keyboard runs Chromium with DevTools disallowed, and Chromium then refuses to
let the debug port inspect a page, so that kiosk has no port (defaults/main.yml,
kiosk_keyboard). The watch used to be removed with the port. But it is also what carries out
the parent's commands, wakes the screen for her alarm and logs a logged-out laptop back in, and
none of that needs the port. These tests hold that: without a port everything but the page
probe still runs, and with a port a round is what it was.

The template is rendered here with the standard library only: its one {% if %} takes the
default (alsa) branch and each {{ ... }} is looked up in a table, so a placeholder this file
does not know fails loudly instead of testing something Ansible would not install.
"""
import pathlib
import re
import tempfile
import types
import unittest

TEMPLATE = pathlib.Path(__file__).resolve().parent.parent / "templates" / "platebunken-freeze-watch.py.j2"


def load(port, tmp):
    values = {
        "kiosk_debug_port": str(port),
        "kiosk_freeze_watch_log": f"{tmp}/watch.log",
        "kiosk_freeze_evidence_dir": f"{tmp}/evidence",
        "kiosk_freeze_recover_after": "3",
        "kiosk_relogin_after": "2",
        "kiosk_user": "kiosk",
        "kiosk_origin": "http://server.example",
        "inventory_hostname | lower": "kiosk-2",
        "kiosk_url": "http://server.example/?profile=child_b",
        "kiosk_url | to_json": '"http://server.example/?profile=child_b"',
    }
    src = TEMPLATE.read_text()
    src, n = re.subn(r"\{% if [^%]*%\}.*?\{% else %\}\n(.*?)\{% endif %\}\n", r"\1", src, flags=re.S)
    if n != 1 or "{%" in src:
        raise AssertionError("the freeze watch's {% %} blocks changed; teach this test about them")
    src = re.sub(r"\{\{\s*(.*?)\s*\}\}", lambda m: values[m.group(1)], src)
    src, n = re.subn(r"\nmain\(\)\n\Z", "\n", src)
    if n != 1:
        raise AssertionError("the freeze watch no longer ends by calling main()")
    mod = types.ModuleType("freeze_watch")
    exec(compile(src, str(TEMPLATE), "exec"), mod.__dict__)
    mod.STATE = f"{tmp}/state"
    mod.METRICS_DIR = f"{tmp}/metrics"
    pathlib.Path(mod.METRICS_DIR).mkdir(exist_ok=True)
    return mod


class Round(unittest.TestCase):
    """One run of main(), with everything that touches the machine replaced."""

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.tmp = self._tmp.name

    def watch(self, port, command=None, logged_out=False, page='{"up":1}'):
        w = load(port, self.tmp)
        self.did = []
        w.pending_command = lambda: command
        w.logged_out = lambda: logged_out
        w.audio = lambda: "audio=closed slim=up"
        w.usage = lambda: "browser=100MB/1%"
        w.browser_older_than_binary = lambda: False
        w.restart_chromium = lambda: self.did.append("restart")
        w.page_count = lambda: self.did.append("count") or 1
        w.run = lambda cmd, timeout=60: self.did.append(" ".join(cmd)) or ""
        w.subprocess = types.SimpleNamespace(run=lambda args, **kw: self.did.append(" ".join(args)))

        def evaluate(expression, timeout=5, await_promise=False):
            self.did.append("evaluate")
            return page
        w.evaluate = evaluate
        w.sys = types.SimpleNamespace(argv=["platebunken-freeze-watch.py"], exit=w.sys.exit)
        return w

    def log(self):
        p = pathlib.Path(self.tmp, "watch.log")
        return p.read_text() if p.exists() else ""

    def metrics(self):
        return pathlib.Path(self.tmp, "metrics", "platebunken.prom").read_text()

    # ── no port ──────────────────────────────────────────────────────────
    def test_without_a_port_the_page_is_never_asked_and_the_round_still_logs(self):
        w = self.watch(0)
        w.main()
        self.assertEqual(self.did, [], "no probe, no page count, nothing restarted")
        self.assertIn("page=unwatched", self.log())
        self.assertIn("audio=closed slim=up", self.log(), "the audio timeline is still kept")

    def test_without_a_port_the_heartbeat_is_written_and_page_ok_is_not_claimed(self):
        w = self.watch(0)
        w.main()
        m = self.metrics()
        self.assertIn("platebunken_kiosk_heartbeat_timestamp_seconds ", m)
        self.assertNotIn("platebunken_kiosk_page_ok", m, "neither ok nor frozen: nobody looked")
        self.assertIn('platebunken_kiosk_info{profile="child_b"} 1', m)

    def test_without_a_port_reload_restarts_chromium_instead(self):
        w = self.watch(0, command="reload")
        w.main()
        self.assertEqual(self.did, ["restart"])
        self.assertIn("COMMAND: reload", self.log())

    def test_without_a_port_her_alarm_still_wakes_the_screen(self):
        w = self.watch(0, command="wake")
        w.main()
        self.assertEqual(self.did, ["/usr/bin/xset s reset", "/usr/bin/xset dpms force on"])

    def test_without_a_port_restart_and_reboot_still_work(self):
        w = self.watch(0, command="restart")
        w.main()
        self.assertEqual(self.did, ["restart"])
        w = self.watch(0, command="reboot")
        w.main()
        self.assertEqual(self.did, ["systemctl reboot"])

    def test_without_a_port_a_logged_out_laptop_is_still_logged_back_in(self):
        w = self.watch(0, logged_out=True)
        w.main()
        self.assertEqual(self.did, [])
        w.main()
        self.assertEqual(self.did, ["systemctl restart lightdm"])
        self.assertIn("RELOGGED", self.log())

    def test_without_a_port_the_nightly_upgrade_restart_still_happens(self):
        w = self.watch(0)
        w.browser_older_than_binary = lambda: True
        w.time = types.SimpleNamespace(localtime=lambda: types.SimpleNamespace(tm_hour=4), strftime=w.time.strftime, time=w.time.time)
        w.main()
        self.assertEqual(self.did, ["restart"])
        self.assertIn("UPGRADED", self.log())

    def test_without_a_port_asking_the_page_something_says_why_it_cannot(self):
        w = self.watch(0)
        w.sys.argv = ["platebunken-freeze-watch.py", "location.href"]
        with self.assertRaises(SystemExit) as e:
            w.main()
        self.assertIn("no DevTools port", str(e.exception.code))
        self.assertEqual(self.did, [])

    # ── with a port: what it was ─────────────────────────────────────────
    def test_with_a_port_the_page_is_probed_counted_and_reported_ok(self):
        w = self.watch(9222)
        w.main()
        self.assertEqual(self.did, ["evaluate", "evaluate", "count"])
        self.assertIn('page={"up":1}', self.log())
        self.assertIn("platebunken_kiosk_page_ok 1", self.metrics())

    def test_with_a_port_reload_asks_the_page(self):
        w = self.watch(9222, command="reload")
        w.main()
        self.assertEqual(self.did, ["evaluate"])


if __name__ == "__main__":
    unittest.main()
