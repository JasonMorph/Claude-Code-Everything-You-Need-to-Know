#!/bin/sh
# b-1: correct the home page's hours against Nadia's hours sheet, and mark
# Sunday brunch, which the sheet doesn't cover, for her to confirm.
# Runs in the practice copy, the project at its root; $SOLUTION holds this
# lesson's files.
set -eu
cp "$SOLUTION/website/index.html" website/index.html
