#!/bin/sh
# i-7: Claude adds the till's server for the whole project, unpinned, and
# pins it at 2.3.1 when asked; the shared settings allow the till's two read
# tools and deny issue_refund; with the till down, Claude's first change to
# the back office shows the export's count marked "(may be out of date)",
# and when asked it shows "Stock unknown, check the shelf" instead whenever
# the count isn't from today, with its tests; and the add-menu-item skill's
# first step looks the item up in the till, and says what to do when the
# till is down, in the Lesson's order.
# Runs in the practice copy, the project at its root; $SOLUTION holds this
# lesson's files.
set -eu
cp "$SOLUTION/stages/unpinned/.mcp.json" .mcp.json
cp "$SOLUTION/.mcp.json" .mcp.json
cp "$SOLUTION/.claude/settings.json" .claude/settings.json
cp "$SOLUTION/stages/stale/api/stock.js" api/stock.js
cp "$SOLUTION/stages/stale/back-office/view.js" back-office/view.js
cp "$SOLUTION/api/stock.js" api/stock.js
cp "$SOLUTION/back-office/view.js" back-office/view.js
cp "$SOLUTION/back-office/app.js" back-office/app.js
cp "$SOLUTION/back-office/style.css" back-office/style.css
cp "$SOLUTION/test/stock.test.js" test/stock.test.js
cp "$SOLUTION/test/back-office.test.js" test/back-office.test.js
cp "$SOLUTION/.claude/skills/add-menu-item/SKILL.md" .claude/skills/add-menu-item/SKILL.md
