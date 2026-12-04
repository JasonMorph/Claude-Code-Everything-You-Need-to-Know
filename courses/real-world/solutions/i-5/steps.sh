#!/bin/sh
# i-5 lab: Claude writes the file guard, which is made executable and
# registered for Edit and Write, failing closed; a deny rule closes the shell
# write into package-lock.json; Claude writes the Stop gate, which is
# registered under Stop; Claude corrects the order total test the gate caught
# and commits it, then both scripts and the settings are committed together.
# Runs in the practice copy, the project at its root; $SOLUTION holds this
# lesson's files.
set -eu
mkdir -p .claude/hooks
cp "$SOLUTION/.claude/hooks/protect-files.sh" .claude/hooks/protect-files.sh
chmod +x .claude/hooks/protect-files.sh
cp "$SOLUTION/.claude/hooks/test-gate.sh" .claude/hooks/test-gate.sh
chmod +x .claude/hooks/test-gate.sh
cp "$SOLUTION/.claude/settings.json" .claude/settings.json
cp "$SOLUTION/test/order-total.test.js" test/order-total.test.js
git add test/order-total.test.js
git commit -q -m "Correct the order total test: a sourdough and two croissants come to 960"
git add .claude/hooks/protect-files.sh .claude/hooks/test-gate.sh .claude/settings.json
git commit -q -m "Guard package-lock.json and .env, deny shell writes to the lockfile, and gate stopping on the tests"
