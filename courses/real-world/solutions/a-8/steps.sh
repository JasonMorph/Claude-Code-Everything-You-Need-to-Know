#!/bin/sh
# a-8: Theo's two reviews of the 08:00 slot, settled with a test. The test
# sends an online order and a phone order for the slot's last place at once:
# on the old createOrder both get 201 and the second write replaces the
# first. The fix runs each order's read, check and write one after another,
# and the note says which review was right and why the other was wrong. Runs
# in the practice copy, the project at its root; $SOLUTION holds this
# lesson's files.
set -eu
cp "$SOLUTION/test/overbooking.test.js" test/overbooking.test.js
cp "$SOLUTION/api/orders.js" api/orders.js
cp "$SOLUTION/notes/overbooking.md" notes/overbooking.md
