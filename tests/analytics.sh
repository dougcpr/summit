#!/bin/sh
set -eu
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
node_modules/.bin/tsc --strict --skipLibCheck --target es2022 --module commonjs --jsx react-jsx --rootDir . --outDir "$out" src/components/analytics/pyramid.tsx src/components/analytics/hold-type-timeline.tsx
mkdir "$out/tests"
ln -s "$PWD/node_modules" "$out/node_modules"
cp tests/analytics.test.mjs "$out/tests/"
node --test "$out/tests/analytics.test.mjs"
