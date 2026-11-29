#!/bin/sh
# b-3 lab: Ade's patch applied and found to skip any link that starts with
# "tel", fixed with the colon and a test that fails on his version, and
# committed with it alone; then the missing-page test that passed with
# nothing to check made to assert the exact list, in a second commit.
# Runs in the practice copy, the project at its root; $SOLUTION holds this
# lesson's files.
set -eu
git apply patches/skip-tel-links.patch
if git diff --quiet -- tools/links.js; then
  echo "b-3: git apply patches/skip-tel-links.patch changed nothing" >&2
  exit 1
fi
mkdir -p test/fixtures/phone
cp "$SOLUTION/test/fixtures/phone/index.html" test/fixtures/phone/index.html
cp "$SOLUTION/test/tel-links.test.js" test/tel-links.test.js
cp "$SOLUTION/tools/links.js" tools/links.js
git add tools/links.js test/tel-links.test.js test/fixtures/phone/index.html
git commit -q -m "Skip only tel: links, so a missing page whose name starts with tel is still reported"
cp "$SOLUTION/test/links.test.js" test/links.test.js
git add test/links.test.js
git commit -q -m "Make the missing-page test fail when the checker reports nothing"
