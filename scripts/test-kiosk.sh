#!/usr/bin/env bash
#
# The tests of what runs on the laptops themselves (ansible/roles/*/tests), all of them.
#
#     ./scripts/test-kiosk.sh        # or: npm run test:kiosk
#
# CI runs them before anything is published. It once did not, and 0.9.74 and 0.9.75 went out with
# a red one. Those that read Ansible's templates need Jinja2 and PyYAML, which Ansible's own
# Python has: that one is used when the plain one lacks them. With neither they are skipped here,
# and in CI that is a failure, for a skipped test looks just like a green one.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 2

can() { [ -x "$(command -v "$1")" ] && "$1" -I -c 'import jinja2, yaml' 2>/dev/null; }
PY="${PYTHON:-python3}"
if ! can "$PY"; then
  ansible="$(command -v ansible-playbook || true)"
  own="$([ -n "$ansible" ] && sed -n '1s/^#! *//p' "$ansible")"
  if [ -n "$own" ] && can "$own"; then PY="$own"
  elif [ -n "${CI:-}" ]; then echo "test-kiosk: no Jinja2 and PyYAML for $PY, so tests would be skipped" >&2; exit 1
  else echo "test-kiosk: no Python here with Jinja2 and PyYAML; the tests of the templates are skipped" >&2; fi
fi

bad=0
for d in ansible/roles/*/tests; do
  echo "== $d"
  "$PY" -I -B -W ignore::ResourceWarning -m unittest discover -s "$d" || bad=1
done
exit $bad
