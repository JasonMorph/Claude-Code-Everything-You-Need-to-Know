#!/bin/sh
# a-4 lab: Claude writes the review script, which pipes the staged change to
# one bounded, read-only `claude -p` run, prints each finding from its JSON
# shape and exits 1 when the run fails, stops partway or answers in another
# shape, and the pre-commit hook that runs it. The clone is pointed at the
# hook, and the script and the hook are committed together, so git runs the
# review on that commit before it lands. Runs in the practice copy, the
# project at its root; $SOLUTION holds this lab's files, and `claude` is
# Claude Code.
set -eu
mkdir -p scripts
cp "$SOLUTION/scripts/review-staged.sh" scripts/review-staged.sh
mkdir -p .githooks
cp "$SOLUTION/.githooks/pre-commit" .githooks/pre-commit
chmod +x scripts/review-staged.sh
chmod +x .githooks/pre-commit
git config core.hooksPath .githooks
git add scripts/review-staged.sh .githooks/pre-commit
git commit -q -m "Review each staged change with Claude before it's committed"
