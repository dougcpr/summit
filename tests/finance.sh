#!/bin/sh
set -eu
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
node_modules/.bin/tsc --skipLibCheck --target es2022 --module commonjs --outDir "$out" src/lib/expenses.ts convex/expenseSheet.ts
mkdir "$out/tests"
cp tests/expenses.test.mjs "$out/tests/"
node --test "$out/tests/expenses.test.mjs"
