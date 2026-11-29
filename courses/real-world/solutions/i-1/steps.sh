#!/bin/sh
# i-1: Claude makes the add-menu-item skill; its description is rewritten to
# load for adding an item and not for fixing the order total; its menu.json
# step gains the rule that allergens are the recipe sheet's, never worked
# out from the ingredients; and the skill, run on the chestnut loaf again,
# leaves the loaf in menu.json at 460 with gluten (wheat) and milk, and its
# test; and README.md says how to run it, in the Lesson's order.
# Runs in the practice copy, the project at its root; $SOLUTION holds this
# lesson's files.
set -eu
mkdir -p .claude/skills/add-menu-item
cp "$SOLUTION/description-first/SKILL.md" .claude/skills/add-menu-item/SKILL.md
cp "$SOLUTION/.claude/skills/add-menu-item/SKILL.md" .claude/skills/add-menu-item/SKILL.md
cp "$SOLUTION/menu.json" menu.json
cp "$SOLUTION/test/chestnut-loaf.test.js" test/chestnut-loaf.test.js
cp "$SOLUTION/README.md" README.md
