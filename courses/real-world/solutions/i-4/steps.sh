#!/bin/sh
# i-4: the shared settings deny reading .env, turn the sandbox on, deny
# editing .env, then allow npm test and nothing wider and ask before npm
# install, in the Lesson's order. The probes change no file.
# Runs in the practice copy, the project at its root; $SOLUTION holds this
# lesson's files.
set -eu
mkdir -p .claude
cp "$SOLUTION/stages/read/settings.json" .claude/settings.json
cp "$SOLUTION/stages/sandbox/settings.json" .claude/settings.json
cp "$SOLUTION/stages/edit/settings.json" .claude/settings.json
cp "$SOLUTION/.claude/settings.json" .claude/settings.json
