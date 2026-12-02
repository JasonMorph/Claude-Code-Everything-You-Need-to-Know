#!/bin/sh
# a-6: Sam will run the release workflow too, so the runner's rules are
# shared. run/bounds.json comes out of .gitignore and is committed with
# LIMITS.md, which says what a run may do, what it may not and what it may
# spend, when to stop one, a job its prompt didn't ask for included, and
# what stays personal. The .gitignore line is taken out in place: the file
# that leaves is a-9's, and no solution file may equal an earlier Lesson's
# starting file. Then Sam's dry run, the prep report prompt inside
# run/run.sh's bounds, is stopped at its third turn, before it runs
# `node jobs/confirmations.js 2026-12-24`, which its prompt didn't ask for.
# Runs in the practice copy, the project at its root; $SOLUTION holds this
# lesson's files.
set -eu
grep -vx 'run/bounds.json' .gitignore > .gitignore.shared && mv .gitignore.shared .gitignore
cp "$SOLUTION/LIMITS.md" LIMITS.md
git add .gitignore run/bounds.json LIMITS.md
git commit -q -m "Share the runner's rules and LIMITS.md"
# What Sam's dry run left when it was stopped at its third turn: its first
# turn's prep report.
node jobs/prep-report.js 2026-12-24
