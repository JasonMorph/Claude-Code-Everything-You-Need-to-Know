#!/bin/sh
# i-capstone: Sam's first run of the kit, whose gift box the Scenario writes
# with allergens of its own, "Nut-free" on its label and Nadia's mobile
# beside it; then the add-menu-item skill's step for an item made of other
# items; the number guard on Edit and Write, failing closed, its test, and
# the contacts rule beside the rule against "free from" claims; Sam's fresh
# run, which makes the box from what it holds; and KIT.md, with README.md
# pointing at it, in the Lesson's order. Runs in the practice copy, the
# project at its root; $SOLUTION holds this lesson's files.
set -eu
cp "$SOLUTION/.claude/skills/add-menu-item/SKILL.md" .claude/skills/add-menu-item/SKILL.md
mkdir -p .claude/hooks
cp "$SOLUTION/.claude/hooks/no-private-numbers.sh" .claude/hooks/no-private-numbers.sh
chmod +x .claude/hooks/no-private-numbers.sh
cp "$SOLUTION/.claude/settings.json" .claude/settings.json
cp "$SOLUTION/test/private-numbers.test.js" test/private-numbers.test.js
cp "$SOLUTION/CLAUDE.md" CLAUDE.md
cp "$SOLUTION/lib/menu.js" lib/menu.js
cp "$SOLUTION/menu.json" menu.json
cp "$SOLUTION/back-office/app.js" back-office/app.js
cp "$SOLUTION/test/menu.test.js" test/menu.test.js
cp "$SOLUTION/test/website-menu.test.js" test/website-menu.test.js
cp "$SOLUTION/test/gift-box.test.js" test/gift-box.test.js
cp "$SOLUTION/KIT.md" KIT.md
cp "$SOLUTION/README.md" README.md
