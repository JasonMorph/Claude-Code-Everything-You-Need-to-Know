#!/bin/sh
# i-4: the shared settings deny reading .env, ask before npm install, turn
# the sandbox on, deny editing .env, and allow npm test and nothing wider,
# in the Lesson's order. The probes change no file.
# Runs in the practice copy, the project at its root; $SOLUTION holds this
# lesson's files.
set -eu
mkdir -p .claude
cp "$SOLUTION/stages/read/settings.json" .claude/settings.json
cp "$SOLUTION/stages/ask/settings.json" .claude/settings.json
cp "$SOLUTION/stages/sandbox/settings.json" .claude/settings.json
cp "$SOLUTION/stages/edit/settings.json" .claude/settings.json
cp "$SOLUTION/.claude/settings.json" .claude/settings.json
