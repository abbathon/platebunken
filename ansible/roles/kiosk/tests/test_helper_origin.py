"""The kiosk's loopback helpers (record visualiser and tape, studio MIDI) answer only the kiosk's
own page. An `Origin: null` comes from file:// pages, data: URLs and sandboxed iframes, which
any of the outside sites a kiosk may open (kiosk_extra_urls) can make (2026-12-03 review)."""
import pathlib
import re
import unittest

TEMPLATES = pathlib.Path(__file__).resolve().parents[1] / "templates"


class HelperOrigin(unittest.TestCase):
    def test_no_helper_accepts_a_null_origin(self):
        for name in ("platebunken-vis.py.j2", "platebunken-studio.py.j2"):
            src = (TEMPLATES / name).read_text()
            checks = re.findall(r'headers\.get\("origin"\)[^\n]*', src)
            self.assertTrue(checks, f"{name}: no Origin check found")
            for line in checks:
                self.assertNotIn('"null"', line, f"{name}: {line}")
                self.assertIn("ORIGIN", line, f"{name}: {line}")


if __name__ == "__main__":
    unittest.main()
