#!/bin/sh
# i-2: project memory keeps the rules that hold every week (whole pence,
# allergens from menu.json, npm test) and none of this week's facts, a rule
# scoped to api/ holds the request handlers' rules, and a fresh session adds
# the paper bag and the cake box as extras an order can include, in pence.
# Runs in the practice copy, the project at its root; $SOLUTION holds this
# lesson's files.
set -eu
cp "$SOLUTION/CLAUDE.md" CLAUDE.md
mkdir -p .claude/rules
cp "$SOLUTION/.claude/rules/api.md" .claude/rules/api.md
cp "$SOLUTION/menu.json" menu.json
cp "$SOLUTION/lib/menu.js" lib/menu.js
cp "$SOLUTION/api/orders.js" api/orders.js
cp "$SOLUTION/test/order-total.test.js" test/order-total.test.js
cp "$SOLUTION/test/orders.test.js" test/orders.test.js
