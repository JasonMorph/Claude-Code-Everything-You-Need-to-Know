#!/bin/sh
# i-3 lab: the notes say what Claude's first answer was missing, the fixture
# with its 12:00 order and slotsFor, and not a bigger model; the changelog
# skill gets haiku at low effort; /changelog writes its entry, and the notes,
# the skill and the entry are committed together. The code is not changed.
# Runs in the practice copy, the project at its root; $SOLUTION holds this
# lesson's files.
set -eu
cp "$SOLUTION/notes/slot-crash.md" notes/slot-crash.md
cp "$SOLUTION/.claude/skills/changelog/SKILL.md" .claude/skills/changelog/SKILL.md
cp "$SOLUTION/CHANGELOG.md" CHANGELOG.md
git add notes/slot-crash.md .claude/skills/changelog/SKILL.md CHANGELOG.md
git commit -q -m "Give the changelog skill cheaper settings, with its entry and the notes on why the slot list crashed"
