"""The power button: a short press does nothing, a long press powers off.

    python3 -I -m unittest discover -s ansible/roles/kiosk/tests -v

Two programs want the key. logind (roles/base) ignores a short press and powers off on a long
one. xfce4-power-manager, when its `logind-handle-power-key` is false, takes a *block*
inhibitor lock on `handle-power-key` so that it alone handles the key
(xfce4-power-manager src/xfpm-manager.c, `xfpm_manager_get_systemd_events`, the same in 4.18,
4.20 and master). logind refuses every power-key action while that lock is held, the long press
included (systemd src/login/logind-action.c, `manager_handle_action`: "If the key handling is
inhibited, don't do anything"; logind-button.c calls it from `long_press_of_power_key_handler`
with INHIBIT_HANDLE_POWER_KEY). `PowerKeyIgnoreInhibited=` does not help: logind.conf(5) says
the low-level locks "are always honored, irrespective of this setting".

So the kiosk role must leave the key to logind, and keep xfpm's own action off.
"""
import pathlib
import re
import unittest

ROLES = pathlib.Path(__file__).resolve().parents[2]
XFPM = (ROLES / "kiosk" / "templates" / "xfce4-power-manager.xml.j2").read_text()
BASE = (ROLES / "base" / "tasks" / "main.yml").read_text()


def prop(name):
    m = re.search(rf'<property name="{re.escape(name)}" type="(\w+)" value="([^"]*)"/>', XFPM)
    return m.groups() if m else None


class PowerKey(unittest.TestCase):
    def test_xfpm_takes_no_lock_on_the_power_key(self):
        self.assertEqual(prop("logind-handle-power-key"), ("bool", "true"),
                         "false makes xfpm hold a handle-power-key lock, and logind's long press is refused")

    def test_xfpm_itself_does_nothing_on_a_press(self):
        self.assertEqual(prop("power-button-action"), ("uint", "0"))

    def test_logind_ignores_a_short_press_and_powers_off_on_a_long_one(self):
        self.assertIn("{ key: HandlePowerKey, value: ignore }", BASE)
        self.assertIn("{ key: HandlePowerKeyLongPress, value: poweroff }", BASE)


if __name__ == "__main__":
    unittest.main()
