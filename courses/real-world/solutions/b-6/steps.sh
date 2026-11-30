#!/bin/sh
# b-6: the menu with every allergen claim checked against Nadia's recipe
# sheet: the morning bun's "Nut-free" tag gone and its almonds listed, the
# pumpkin loaf's guess replaced by "Ask us about allergens", the link to a
# page that doesn't exist gone, and the price list as the site's list,
# which fits a phone, with the allergen note's and the Contains lines' rules.
# Runs in the practice copy, the project at its root; $SOLUTION holds this
# lesson's files.
set -eu
cp "$SOLUTION/website/style.css" website/style.css
cp "$SOLUTION/website/menu.html" website/menu.html
