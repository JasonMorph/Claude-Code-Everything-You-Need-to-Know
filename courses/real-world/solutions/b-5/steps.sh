#!/bin/sh
# b-5: LAUNCH.md names the file and line in brief/ behind each fact the
# website gives a customer, Theo's mobile comes off the pre-order page, and
# the version "Website ready for launch" holds both.
# Runs in the practice copy, the project at its root; $SOLUTION holds this
# lesson's files.
set -eu
cp "$SOLUTION/LAUNCH.md" LAUNCH.md
cp "$SOLUTION/website/preorder.html" website/preorder.html
git add LAUNCH.md website/preorder.html
git commit -q -m "Website ready for launch"
