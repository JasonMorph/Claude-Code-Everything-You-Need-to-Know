#!/bin/sh
# a-3 lab: the goal's session fixes the two handlers Sam's new tests in
# test/orders.test.js catch (Claude's edit, here the solution's api/orders.js),
# with every test as Sam wrote it, and the fix is committed on its own; the
# review workflow, saved from /workflows to .claude/workflows/ with a second
# agent checking each finding and changed to take its folder from args, is
# committed after it. Runs in the practice copy, the project at its root;
# $SOLUTION holds this lesson's files.
set -eu
cp "$SOLUTION/api/orders.js" api/orders.js
git add api/orders.js
git commit -q -m "Refuse unknown order sources and list orders by slot"
mkdir -p .claude/workflows
cp "$SOLUTION/.claude/workflows/review-inputs.js" .claude/workflows/review-inputs.js
git add .claude/workflows/review-inputs.js
git commit -q -m "Add a workflow that reviews the input a folder accepts"
