#!/bin/sh
# Freeze a copy of the game for a long test run, so editing the source mid-run doesn't hot-reload the test pages.
#   tools/qa/snapshot.sh <dir>     then serve it:  (cd <dir> && npx vite --port 5174)  and run tours with BASE=http://localhost:5174/
set -e
DIR=${1:?usage: snapshot.sh <dir>}
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
mkdir -p "$DIR"
rm -rf "$DIR/src" "$DIR/tools"; mkdir -p "$DIR/tools"; cp -r "$ROOT/src" "$DIR/src"
cp -r "$ROOT/tools/lab" "$DIR/tools/lab"
cp "$ROOT/index.html" "$ROOT/vite.config.js" "$ROOT/package.json" "$DIR/"
[ -e "$DIR/node_modules" ] || ln -s "$ROOT/node_modules" "$DIR/node_modules"
[ -e "$DIR/public" ] || ln -s "$ROOT/public" "$DIR/public"
echo "snapshot in $DIR"
