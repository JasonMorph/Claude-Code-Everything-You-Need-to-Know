#!/bin/sh
# b-capstone: the bakery's four pages ready for the launch on Friday 16
# October, every fact from the source that wins: Nadia's hours once, on the
# home page, with no brunch and the Christmas notice on every page; the menu
# with the recipe sheet's prices and allergens; the Visit us page with the
# step and the ramp that hasn't arrived; only the shop's 555-0142; and
# LAUNCH.md with which source wins, each fact's source, how it was checked
# and the ramp still open.
# Runs in the practice copy, the project at its root; $SOLUTION holds this
# lesson's files.
set -eu
cp "$SOLUTION/website/style.css" website/style.css
cp "$SOLUTION/website/index.html" website/index.html
cp "$SOLUTION/website/menu.html" website/menu.html
cp "$SOLUTION/website/visit.html" website/visit.html
cp "$SOLUTION/website/preorder.html" website/preorder.html
cp "$SOLUTION/LAUNCH.md" LAUNCH.md
