"""Which profile a kiosk says it shows, tested against the deployed template itself.

    python3 -I -m unittest discover -s ansible/roles/kiosk/tests -v

platebunken-kiosk-report.sh.j2 reads the profile out of kiosk_url with a regex. The server's
profile ids are PROFILE_ID in src/store/profiles.ts. The two were written apart and disagreed:
the template took lowercase only, so a kiosk launched at ?profile=Kari reported no profile at
all and was filed as showing the default profile, the other child's.

The regex is read out of the template and the id pattern out of the TypeScript, so what is
tested is what Ansible installs and what the server accepts. Standard library only.
"""
import pathlib
import re
import unittest

ROLE = pathlib.Path(__file__).resolve().parent.parent
TEMPLATE = ROLE / "templates" / "platebunken-kiosk-report.sh.j2"
PROFILES = ROLE.parents[2] / "src" / "store" / "profiles.ts"


def template_regex():
    m = re.search(r"kiosk_url \| regex_search\('([^']+)'", TEMPLATE.read_text())
    if not m:
        raise AssertionError("platebunken-kiosk-report.sh.j2 no longer reads the profile with regex_search")
    return re.compile(m.group(1))


def server_pattern():
    m = re.search(r"export const PROFILE_ID = /(.+)/;", PROFILES.read_text())
    if not m:
        raise AssertionError("PROFILE_ID is no longer a regex literal in src/store/profiles.ts")
    return re.compile(m.group(1))


def reported(url):
    m = template_regex().search(url)
    return m.group(1) if m else ""


class ReportedProfile(unittest.TestCase):
    def test_a_capitalised_id_is_reported_whole(self):
        self.assertEqual(reported("https://platebunken.example/?profile=Kari"), "Kari")
        self.assertEqual(reported("https://platebunken.example/?profile=kARI&korarti=1"), "kARI")

    def test_every_form_the_server_accepts_is_reported_as_it_is(self):
        valid = server_pattern()
        for pid in ("child_b", "Kari", "KID-2", "a", "Kid_2-b", "x" * 32):
            self.assertTrue(valid.match(pid), pid)
            for url in (f"http://kiosk.example/?profile={pid}", f"http://kiosk.example/?korarti=1&profile={pid}&x=1"):
                self.assertEqual(reported(url), pid, url)

    def test_the_two_patterns_allow_the_same_characters(self):
        klass = lambda rx: re.search(r"\[([^\]]+)\][+{]", rx.pattern.split("profile=")[-1]).group(1)
        self.assertEqual(klass(template_regex()), klass(server_pattern()))

    def test_no_profile_is_the_default_profiles_kiosk(self):
        self.assertEqual(reported("https://platebunken.example/"), "")
        self.assertEqual(reported("https://platebunken.example/?korarti=1"), "")
        self.assertEqual(reported("https://platebunken.example/?notprofile=x"), "")


if __name__ == "__main__":
    unittest.main()
