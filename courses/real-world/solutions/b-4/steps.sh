#!/bin/sh
# b-4: the Christmas notice from brief/hours.md lines 19 to 21, right after
# the header on all four pages, and its one .notice rule in
# website/style.css, from the request the Learner sent again with its
# boundary. The restyle stopped with Esc never landed, and the menu's
# tidied prices were rewound, so menu.html changes by the notice alone.
# Runs in the practice copy, the project at its root; $SOLUTION holds this
# lesson's files.
set -eu
cp "$SOLUTION/website/index.html" website/index.html
cp "$SOLUTION/website/menu.html" website/menu.html
cp "$SOLUTION/website/visit.html" website/visit.html
cp "$SOLUTION/website/preorder.html" website/preorder.html
cp "$SOLUTION/website/style.css" website/style.css
