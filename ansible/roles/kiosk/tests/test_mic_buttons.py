"""The USB microphone's stuck buttons never reach X, and nothing else is left out with them.

    python3 -I -m unittest discover -s ansible/roles/kiosk/tests -v

Every Match line of an InputClass has to fit (xorg.conf(5)). The name alone would also catch the
media keys of an ordinary keyboard, so the class must name the microphone's USB id as well.
"""
import pathlib
import re
import unittest

CONF = (pathlib.Path(__file__).resolve().parents[1] / "templates" / "xorg-10-kiosk.conf.j2").read_text()
IGNORED = [s for s in re.findall(r'Section "InputClass"(.*?)EndSection', CONF, re.S)
           if re.search(r'Option\s+"Ignore"\s+"on"', s)]


class MicButtons(unittest.TestCase):
    def test_one_class_is_ignored_and_it_is_the_microphones_buttons(self):
        self.assertEqual(len(IGNORED), 1)
        self.assertIn('MatchUSBID "0bda:4a21"', IGNORED[0])
        self.assertIn('MatchProduct "Consumer Control"', IGNORED[0])

    def test_it_holds_on_every_kiosk(self):
        before = CONF[:CONF.index("platebunken microphone buttons")]
        self.assertEqual(before.count("{% if"), before.count("{% endif"))


if __name__ == "__main__":
    unittest.main()
