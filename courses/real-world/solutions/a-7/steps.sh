#!/bin/sh
# a-7: the overnight move to the 14-allergen format, rejected. The run ended
# success inside its bounds, but it made allergens optional in
# test/menu.test.js and took soya out of the gift box's allergens in two
# other tests, so the whole run is put back: menu.json, lib/menu.js and the
# three tests as the copy's first commit holds them. What stays is the
# slice's prompt, the bounds with the move's two edit rules and edits under
# test/ denied for the rerun, and the note. Runs in the practice copy, the
# project at its root; $SOLUTION holds this lesson's files.
set -eu
cp "$SOLUTION/run/prompts/allergen-format-bread.md" run/prompts/allergen-format-bread.md
cp "$SOLUTION/run/bounds.json" run/bounds.json
cp "$SOLUTION/notes/allergen-format-run.md" notes/allergen-format-run.md
