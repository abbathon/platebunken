#!/usr/bin/env bash
#
# Refuse to publish a secret.
#
#   scripts/scan-secrets.sh                  # every tracked file (what CI runs)
#   scripts/scan-secrets.sh --staged         # what is about to be committed (the pre-commit hook)
#   scripts/scan-secrets.sh --message FILE   # the message it is committed with (the commit-msg hook)
#
# It reads what git holds, not what lies on the disk: a name staged and then washed out of the file
# is still in the commit. The files' names are read too, and the text inside pictures and sound
# files (an author, a place). **What a picture shows, it cannot see**: that takes a person.
#
# This repository is public, so a leak is public the moment it is pushed. Until now the check
# was a grep ritual written down in a handoff document, which meant it ran only when whoever
# was working remembered it — the most fragile possible place to keep a rule whose whole job
# is to catch the thing you did not notice.
#
# ## Why the interesting patterns are NOT in this file
#
# The strings most worth catching are the household's own: a real hostname, a wifi SSID, the
# child's name. Writing them into a public repository to grep for them would publish exactly
# what the grep exists to protect. So this file carries only *generic* patterns — token shapes,
# private address ranges, key headers — and reads site-specific ones from:
#
#     .secret-patterns.local      (gitignored, one extended-regex per line, # for comments)
#
# That file is per-machine and never committed. It lies in the main checkout, and the worktrees use
# it from there. Its absence is not an error: CI has no such file and still catches every generic
# shape.

set -uo pipefail
cd "$(git rev-parse --show-toplevel)" || exit 2

MODE="${1:---tree}"

# ── what NOT to scan ──────────────────────────────────────────────────────
# package-lock.json is thousands of base64 `integrity` hashes and matches token shapes on
# almost every line. Checked by hand: it cannot carry a credential that this scan would be the
# right place to find.
EXCLUDE='^package-lock\.json$'

# ── generic patterns ──────────────────────────────────────────────────────
# Each is a shape, not a value. Extended regex, case-insensitive where it helps.
PATTERNS=(
  'RINCON_[A-Z0-9]{8,}'                                  # Sonos player id
  'eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}'         # JWT — Music Assistant tokens are these
  '(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}'               # GitHub token
  'github_pat_[A-Za-z0-9_]{20,}'                         # GitHub fine-grained PAT
  'AKIA[0-9A-Z]{16}'                                     # AWS access key id
  '-----BEGIN [A-Z ]*PRIVATE KEY-----'                   # any private key
  # The (^|[^0-9.]) prefix is not decoration. A DOI in the research documents ends in four
  # dot-separated numbers, the middle of which reads as an RFC1918 address unless the match is
  # required to start at a non-digit — so without the boundary every citation trips this rule.
  # A scanner that cries wolf gets ignored, and this one is only worth having on the day it is
  # right about something nobody expected.
  #
  # (The example that found this is deliberately not written out here: quoting it would make
  # this very line a hit, which is how it was discovered — the hook refused the commit that
  # added it.)
  '(^|[^0-9.])192\.168\.[0-9]{1,3}\.[0-9]{1,3}([^0-9.]|$)'
  '(^|[^0-9.])172\.(1[6-9]|2[0-9]|3[01])\.[0-9]{1,3}\.[0-9]{1,3}([^0-9.]|$)'
  '(^|[^0-9.])10\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}([^0-9.]|$)'
  '[a-z0-9-]+\.lan\b'                                    # LAN hostname
  '(psk|passphrase|wifi_password)[[:space:]]*[:=]'       # wifi credentials
)

# ── documented placeholders ───────────────────────────────────────────────
# Values the repository uses ON PURPOSE as examples, in .env.example, the ansible examples and
# the research documents. They are not addresses of anything; excluding them is what keeps this
# scan quiet enough to be believed when it does fire.
ALLOW='10\.0\.0\.0|10\.0\.0\.5|example\.lan|kiosk\.lan|musicassistant\.lan|127\.0\.0\.1|0\.0\.0\.0'

LOCAL=".secret-patterns.local"
[[ -f "$LOCAL" ]] || LOCAL="$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")/.secret-patterns.local"
if [[ -f "$LOCAL" ]]; then
  while IFS= read -r line || [[ -n "$line" ]]; do
    [[ -z "$line" || "$line" == \#* ]] && continue
    PATTERNS+=("$line")
  done < "$LOCAL"
fi

# ── gather ────────────────────────────────────────────────────────────────
# Everything is laid out in a folder of its own, as git holds it, and read there.
fail() { echo "scan-secrets: $1, so nothing was checked. Refusing." >&2; exit 2; }
OUT="$(mktemp -d)" || fail "no temporary folder"
trap 'rm -rf "$OUT"' EXIT
mkdir "$OUT/tree"

case "$MODE" in
  --staged) list() { git diff --cached --name-only --diff-filter=ACMRT -z; } ;;
  --tree)   list() { git ls-files -z; } ;;
  --message)
    [[ -f "${2:-}" ]] || { echo "usage: $0 --message FILE" >&2; exit 2; }
    # Without git's own comments, and without the diff that `commit -v` shows below its line.
    sed '/^# -* >8 -*$/,$d' "$2" | git stripspace --strip-comments > "$OUT/tree/the commit message" || fail "could not read the message"
    list() { :; } ;;
  *) echo "usage: $0 [--tree|--staged|--message FILE]" >&2; exit 2 ;;
esac

if [[ "$MODE" != --message ]]; then
  list > "$OUT/names" || fail "git could not list the files"
  [[ -s "$OUT/names" ]] || exit 0
  git checkout-index -z --stdin --prefix="$OUT/tree/" < "$OUT/names" || fail "git could not lay out the files"
  tr '\0' '\n' < "$OUT/names" > "$OUT/tree/the names of the files"
fi

cd "$OUT/tree" || fail "no folder to read"
find . -type f | sed 's|^\./||' | grep -vE "$EXCLUDE" > "$OUT/files"
COUNT=$(wc -l < "$OUT/files" | tr -d ' ')

# A picture, a font or a sound is no text to grep. What is written inside it is: its runs of
# readable characters, a line for each.
while IFS= read -r f; do
  [[ -s "$f" ]] || continue
  LC_ALL=C grep -qI '' "$f" && continue
  LC_ALL=C tr -c '\040-\176' '\n' < "$f" | LC_ALL=C grep -E '.{6}' > "$OUT/text"
  mv "$OUT/text" "$f" || fail "could not read $f"
done < "$OUT/files"

# ── scan ──────────────────────────────────────────────────────────────────
# Every pattern goes in with -e: one that starts with "-", like the private-key header, is
# otherwise read by grep as an option. grep exits 1 for "no match", which is fine, and 2 when
# it could not search at all, which must stop the scan: a scan that errors quietly passes
# everything, including the key it was written to catch.
hits=0
n=0
for pat in "${PATTERNS[@]}"; do
  n=$((n + 1))
  # xargs turns any non-zero grep into 123, so the wrapper keeps "no match" apart from failure.
  # -H names the file even when a batch holds only one.
  found=$(tr '\n' '\0' < "$OUT/files" | xargs -0 sh -c 'grep -HinE -e "$0" -- "$@"; [ $? -le 1 ]' "$pat") \
    || fail "grep failed (pattern $n)"
  while IFS= read -r line; do
    [[ -z "$line" ]] && continue
    # Drop the documented placeholders, then see if anything is left on that line.
    stripped=$(echo "$line" | sed -E "s/($ALLOW)//g")
    if echo "$stripped" | grep -qiE -e "$pat"; then
      if [[ $hits -eq 0 ]]; then
        echo "REFUSING: possible secret or personal data" >&2
        echo >&2
      fi
      echo "  $line" >&2
      hits=$((hits + 1))
    fi
  done <<< "$found"
done

if [[ $hits -gt 0 ]]; then
  echo >&2
  echo "  $hits line(s) above. This repository is PUBLIC." >&2
  echo "  If one is a false positive, add it to the ALLOW list in $0 with a reason." >&2
  exit 1
fi

if [[ "$MODE" == --message ]]; then echo "scan-secrets: clean (message)"; else echo "scan-secrets: clean (${MODE#--}, $((COUNT - 1)) files)"; fi
