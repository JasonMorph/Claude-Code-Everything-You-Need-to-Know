#!/bin/sh
# i-6: Claude writes the back-office-reviewer subagent with Edit, so it can
# fix what it finds, and takes Edit out when asked, so it only reads; of its
# two findings on the phone-order form, the one a test proves is acted on,
# the test first, seen failing, then the check in createOrder; the reviewer
# runs on haiku; the review log says which finding was acted on and why; and
# the add-menu-item skill's last step hands the diff to the reviewer, in the
# Lesson's order.
# Runs in the practice copy, the project at its root; $SOLUTION holds this
# lesson's files.
set -eu
mkdir -p .claude/agents
cp "$SOLUTION/stages/draft/back-office-reviewer.md" .claude/agents/back-office-reviewer.md
cp "$SOLUTION/stages/read-only/back-office-reviewer.md" .claude/agents/back-office-reviewer.md
cp "$SOLUTION/test/orders.test.js" test/orders.test.js
cp "$SOLUTION/api/orders.js" api/orders.js
cp "$SOLUTION/.claude/agents/back-office-reviewer.md" .claude/agents/back-office-reviewer.md
cp "$SOLUTION/notes/review-log.md" notes/review-log.md
cp "$SOLUTION/.claude/skills/add-menu-item/SKILL.md" .claude/skills/add-menu-item/SKILL.md
