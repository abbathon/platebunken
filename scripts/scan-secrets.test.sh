#!/usr/bin/env bash
#
# The check for personal data, tried in a throwaway repository with a made-up name.
#
#     ./scripts/scan-secrets.test.sh        # CI runs it before the scan
#
# Every case here got past the check once (review N32, 2026-12-27), or is there so that a mended
# hole does not become a check that cries wolf.
set -uo pipefail
HERE="$(cd "$(dirname "$0")/.." && pwd)"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
bad=0
ok()  { if [ "$2" = "$3" ]; then echo "ok    $1"; else echo "FAIL  $1: wanted $2, got $3"; sed 's/^/        /' "$T/out"; bad=1; fi; }
try() { "$@" >"$T/out" 2>&1 && echo passes || echo refused; }

# Nothing of the machine's own git settings, and no name but a made-up one.
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_SYSTEM=/dev/null
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@example.com GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@example.com
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE

R="$T/repo"; mkdir -p "$R/scripts" "$R/.githooks"
cp "$HERE/scripts/scan-secrets.sh" "$R/scripts/"; cp "$HERE"/.githooks/* "$R/.githooks/"
cd "$R" || exit 2
git init -q -b main; git config core.hooksPath .githooks
printf '# made up\nZorblatt\n' > .secret-patterns.local; echo .secret-patterns.local > .gitignore
echo hello > a.txt; git add -A
ok "an ordinary commit"                         passes  "$(try git commit -m 'first')"

echo "for zorblatt" > a.txt; git add a.txt
ok "a name in a file"                           refused "$(try git commit -m 'x')"
echo clean > a.txt
ok "staged with the name, washed on disk only"  refused "$(try git commit -m 'x')"
git add a.txt; echo "zorblatt, not staged" > a.txt
ok "the name on disk only, not staged"          passes  "$(try git commit -m 'second')"
git checkout -q a.txt

echo more >> a.txt; git add a.txt
ok "a name in the message"                      refused "$(try git commit -m 'a room for Zorblatt')"
ok "and the next, good message is not blamed"   passes  "$(try git commit -m 'a room')"
echo more >> a.txt; git add a.txt
printf 'fine\n\n# a comment about Zorblatt\n# ------------------------ >8 ------------------------\nzorblatt in the diff\n' > "$T/msg"
ok "git's own comments are not the message"     passes  "$(try ./scripts/scan-secrets.sh --message "$T/msg")"
git commit -q -m 'third'

printf '\211PNG\r\n\032\n\0\0\0\0tEXtAuthor\0by Zorblatt himself\0\0\377\330' > p.png; git add p.png
ok "a name inside a picture's own text"         refused "$(try git commit -m 'picture')"
printf '\211PNG\r\n\032\n\0\0\0\0tEXtAuthor\0nobody\0\0\377\330' > p.png; git add p.png
ok "a picture without one"                      passes  "$(try git commit -m 'picture')"
echo more >> a.txt; git add a.txt; git rm -q --cached p.png; git commit -q -m 'gone'

echo x > "zorblatt-room.txt"; git add zorblatt-room.txt
ok "a name in a file's name"                    refused "$(try git commit -m 'x')"
git rm -q -f --cached zorblatt-room.txt; rm zorblatt-room.txt
echo x > "a file with spaces and æ.txt"; git add -A; rm -f p.png
ok "a file name with spaces and letters"        passes  "$(try git commit -m 'spaces')"

git worktree add -q "$T/tree" -b other; cd "$T/tree" || exit 2
echo "for Zorblatt" > b.txt; git add b.txt
ok "in a worktree, which has no list of its own" refused "$(try git commit -m 'x')"
echo fine > b.txt; git add b.txt
ok "a message in a worktree"                    refused "$(try git commit -m 'Zorblatt')"
ok "a clean one in a worktree"                  passes  "$(try git commit -m 'fine')"
ok "the whole tree, clean"                      passes  "$(try ./scripts/scan-secrets.sh --tree)"
printf 'key 192.%s.7.7\n' 168 > c.txt; git add c.txt
ok "the generic patterns still hold"            refused "$(try ./scripts/scan-secrets.sh --tree)"

exit $bad
