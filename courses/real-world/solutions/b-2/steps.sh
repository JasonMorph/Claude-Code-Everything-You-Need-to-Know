#!/bin/sh
# b-2: the menu list's style rules from the worked example's planned job,
# then the full menu from Nadia's recipe sheet and the Menu link on the
# pre-order page, from the plan the Learner approved once its home page
# redesign was sent back. The home page stays b-1's.
# Runs in the practice copy, the project at its root; $SOLUTION holds this
# lesson's files.
set -eu
cp "$SOLUTION/website/style.css" website/style.css
cp "$SOLUTION/website/menu.html" website/menu.html
cp "$SOLUTION/website/preorder.html" website/preorder.html
