#!/bin/sh
set -eu
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
node_modules/.bin/tsc --skipLibCheck --target es2022 --module commonjs --rootDir . --outDir "$out" src/lib/journey.ts
mkdir "$out/tests"
cp tests/journey.test.mjs "$out/tests/"
node --test "$out/tests/journey.test.mjs"
