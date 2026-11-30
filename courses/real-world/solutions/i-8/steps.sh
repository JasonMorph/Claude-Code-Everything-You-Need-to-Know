#!/bin/sh
# i-8 lab: the language server goes on the PATH before its plugin. The code
# intelligence plugin and the recommender are each trialled from their
# /plugin panels at local scope, and the plugin the team chose,
# claude-code-setup, is installed from its panel at project scope: choices in
# Claude Code's panel, which this script can't make. Claude gives priceOf its
# quantity argument and changes the five calls outside the tests the language
# server found, and commits them; then the shared settings that the project
# install wrote are committed alone, so both trials stay local.
# Runs in the practice copy, the project at its root; $SOLUTION holds this
# lesson's files.
set -eu
npm install -g typescript-language-server typescript@6
command -v typescript-language-server
cp "$SOLUTION/lib/menu.js" lib/menu.js
cp "$SOLUTION/website/menu.js" website/menu.js
cp "$SOLUTION/back-office/labels.js" back-office/labels.js
cp "$SOLUTION/back-office/app.js" back-office/app.js
git add lib/menu.js website/menu.js back-office/labels.js back-office/app.js
git commit -q -m "Give priceOf a quantity argument, and pass it from every caller"
git add .claude/settings.json
git commit -q -m "Share the Claude Code setup plugin with the team"
