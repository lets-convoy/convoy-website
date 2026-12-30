#!/bin/sh
# Rebuilds ../vendor/three-fire.min.js. Only needed to move to a newer Three.js or Fire Pro:
# the built file is committed, so the games still have no build step.
set -e
THREE=0.185.1       # Fire Pro asks for exactly this one
FIRE=c284f0b        # threejs-fire-pro commit
ESBUILD=0.25.12
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
cd "$work"
git clone -q https://github.com/dgreenheck/threejs-fire-pro fire
git -C fire checkout -q $FIRE
npm init -y >/dev/null
npm i --ignore-scripts three@$THREE esbuild@$ESBUILD >/dev/null
# esbuild needs its install script to fetch the program for this computer
npm rebuild esbuild >/dev/null
cp "$here/entry.js" "$here/build.mjs" .
node build.mjs "$here/../vendor"
{ echo "three.js $THREE"; echo; cat node_modules/three/LICENSE; echo; echo "threejs-fire-pro $FIRE"; echo; cat fire/LICENSE; } > "$here/../vendor/LICENSES.txt"
rm -rf "$work"
