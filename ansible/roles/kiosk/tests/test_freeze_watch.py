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


def load(port, tmp, extra_sites=0):
    values = {
        "1 if kiosk_extra_urls | default([]) | length else 0": str(extra_sites),
        "kiosk_debug_port": str(port),
        "kiosk_freeze_watch_log": f"{tmp}/watch.log",
        "kiosk_freeze_evidence_dir": f"{tmp}/evidence",
        "kiosk_freeze_recover_after": "3",
        "kiosk_relogin_after": "2",
        "kiosk_user": "kiosk",
        "kiosk_home": f"{tmp}/home",
        "kiosk_origin": "http://server.example",
        "inventory_hostname | lower": "kiosk-2",
        "kiosk_url": "http://server.example/?profile=child_b",
        "kiosk_url | to_json": '"http://server.example/?profile=child_b"',
        "kiosk_launch_url | default(kiosk_url) | to_json": '"http://server.example/?profile=child_b"',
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


# What the probe answers on the kiosk's own page with the crate drawn.
HEALTHY = '{"up":1,"heapMB":20,"nodes":300,"origin":"http://server.example","app":5}'


class Round(unittest.TestCase):
    """One run of main(), with everything that touches the machine replaced."""

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.tmp = self._tmp.name

    def watch(self, port, command=None, logged_out=False, page=HEALTHY, extra_sites=0):
        w = load(port, self.tmp, extra_sites)
        w.save_evidence = lambda: self.did.append("evidence") or "/evidence"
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
            if isinstance(page, Exception):
                raise page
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
        self.assertIn('page={"up":1,', self.log())
        self.assertIn("platebunken_kiosk_page_ok 1", self.metrics())

    # ── a page that answers is not yet a page that works (2026-12-03 review) ──
    def strikes_of(self, w):
        return w.strikes()

    def test_an_error_reply_from_devtools_is_not_an_answer(self):
        # {"id":1,"error":{...}} used to come back as None, which zeroed the strikes and
        # wrote page_ok 1: a page DevTools could not even evaluate in was called healthy.
        w = self.watch(9222)
        with self.assertRaises(w.PageError):
            w.answer({"id": 1, "error": {"code": -32000, "message": "Cannot find context with specified id"}})
        with self.assertRaises(w.PageError):
            w.answer({"id": 1, "result": {"result": {"type": "object", "subtype": "error"}, "exceptionDetails": {"text": "Uncaught"}}})
        self.assertEqual(w.answer({"id": 1, "result": {"result": {"type": "string", "value": "ok"}}}), "ok")

    def test_an_error_reply_is_a_strike_and_page_ok_is_0(self):
        w = self.watch(9222)
        w.evaluate = lambda *a, **k: (_ for _ in ()).throw(w.PageError("Cannot find context"))
        w.main()
        self.assertEqual(self.strikes_of(w), 1)
        self.assertIn("platebunken_kiosk_page_ok 0", self.metrics())
        self.assertIn("strike=1/3", self.log())

    def test_no_value_at_all_is_a_strike(self):
        w = self.watch(9222, page=None)
        w.main()
        self.assertEqual(self.strikes_of(w), 1)
        self.assertIn("platebunken_kiosk_page_ok 0", self.metrics())

    def test_another_origin_is_a_strike_on_a_kiosk_that_opens_no_other_site(self):
        # Chromium's own error page (the server was away when the page loaded) answers the
        # probe perfectly well, for ever.
        w = self.watch(9222, page='{"up":1,"heapMB":5,"nodes":40,"origin":"chrome-error://chromewebdata","app":-1}')
        w.main()
        self.assertEqual(self.strikes_of(w), 1)
        self.assertIn("fault=elsewhere", self.log())
        self.assertIn("platebunken_kiosk_page_ok 0", self.metrics())

    def test_an_empty_stage_is_a_strike(self):
        w = self.watch(9222, page='{"up":1,"heapMB":5,"nodes":40,"origin":"http://server.example","app":0}')
        w.main()
        self.assertEqual(self.strikes_of(w), 1)
        self.assertIn("fault=blank", self.log())

    def test_three_broken_rounds_restart_chromium_and_a_good_round_starts_the_count_again(self):
        blank = '{"up":1,"heapMB":5,"nodes":40,"origin":"http://server.example","app":0}'
        w = self.watch(9222, page=blank)
        w.main(); w.main()
        self.assertNotIn("restart", self.did)
        good = self.watch(9222)
        good.main()
        self.assertEqual(self.strikes_of(good), 0)
        w = self.watch(9222, page=blank)
        w.main(); w.main()
        self.assertNotIn("restart", self.did)
        w.main()
        self.assertIn("restart", self.did)
        self.assertNotIn("evidence", self.did, "gdb backtraces are for a frozen page, not a blank one")
        self.assertIn("RECOVERED", self.log())
        self.assertEqual(self.strikes_of(w), 0)
        self.assertIn("platebunken_kiosk_freezes_total 1", self.metrics())

    def test_a_frozen_page_still_saves_evidence_before_the_restart(self):
        w = self.watch(9222, page=None)
        w.evaluate = lambda *a, **k: (_ for _ in ()).throw(w.Timeout())
        w.main(); w.main(); w.main()
        self.assertEqual([d for d in self.did if d in ("evidence", "restart")], ["evidence", "restart"])

    def test_a_kiosk_that_may_open_other_sites_is_not_struck_for_being_on_one(self):
        w = self.watch(9222, extra_sites=1, page='{"up":1,"heapMB":5,"nodes":40,"origin":"https://www.example.org","app":-1}')
        w.main()
        self.assertEqual(self.strikes_of(w), 0)
        self.assertIn("platebunken_kiosk_page_ok 1", self.metrics())

    def test_browser_not_reachable_is_logged_and_not_struck_as_before(self):
        # Chromium is not up yet, or is being restarted by the launcher: its own loop's job.
        w = self.watch(9222, page=ConnectionRefusedError("refused"))
        w.main()
        self.assertEqual(self.strikes_of(w), 0)
        self.assertIn("page=ERROR(ConnectionRefusedError", self.log())
        self.assertIn("platebunken_kiosk_page_ok 0", self.metrics())

    def test_with_a_port_reload_asks_the_page(self):
        w = self.watch(9222, command="reload")
        w.main()
        self.assertEqual(self.did, ["evaluate"])


if __name__ == "__main__":
    unittest.main()
