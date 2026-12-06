#!/bin/sh
# the Forum's tests, in the repo that is CyborgShell plus the forum (forum/ at the root, system/lockdown.json in place):
# the server side over HTTP (a php -S server on a copy of this repo, so nothing is written into it), then the page side
# (node, jsdom from tests/node when present), then the end-to-end smoke in chromium when playwright is there.
# usage: sh tests/forum/run-tests.sh
TESTS_DIR=$(cd "$(dirname "$0")" && pwd)
ROOT_DIR=$(cd "$TESTS_DIR/../.." && pwd)
PORT=8800
WORK=$(mktemp -d)
FAILED=0

mkdir -p "$WORK/site"
(cd "$ROOT_DIR" && tar cf - --exclude=./tests --exclude=./3p/traineddata --exclude=./node --exclude=./home/desktop/node_modules --exclude=./.git . | (cd "$WORK/site" && tar xf -))
# the app test speaks the plain JSON interface, so the copy serves plain requests too (the smoke, on its own copy, keeps the repo's setting: sealed and required)
sed -i 's/define("JSCONNECTREQUIRED", "[A-Z]*")/define("JSCONNECTREQUIRED", "FALSE")/' "$WORK/site/inc-env.php"
# and it makes its members with register and login, so the copy has the key login off (the smoke registers through the key gate)
sed -i 's/define("KEYLOGIN", "[A-Z]*")/define("KEYLOGIN", "FALSE")/' "$WORK/site/inc-env.php"
php -S 127.0.0.1:$PORT -t "$WORK/site" > "$WORK/server.log" 2>&1 &
SERVER=$!
sleep 1
php "$TESTS_DIR/test-forum-app.php" "http://127.0.0.1:$PORT/" "$WORK/site" || FAILED=1
kill $SERVER 2>/dev/null

NODE_DIR=""
for d in "$ROOT_DIR/tests/node" "$ROOT_DIR/node" /tmp/*/node; do [ -d "$d/node_modules/jsdom" ] && NODE_DIR=$d && break; done
if [ -n "$NODE_DIR" ]; then
	env NODE_PATH="$NODE_DIR/node_modules" node "$TESTS_DIR/test-forum-page.js" "$ROOT_DIR" || FAILED=1
else
	echo "test-forum-page.js skipped: no jsdom found"
fi
if node -e "require('playwright')" 2>/dev/null; then
	node "$TESTS_DIR/forum-smoke.js" || FAILED=1
else
	echo "forum-smoke.js skipped: no playwright"
fi

rm -rf "$WORK"
[ $FAILED -eq 0 ] && echo "ALL FORUM TESTS PASSED" || echo "FORUM TESTS FAILED"
exit $FAILED
