#!/bin/sh
# a-2: Nadia's five jobs for Friday, each run the way it needs. The audit's
# five readers write their findings to notes/split.md; this session then
# raises each slot to 20, checks each line's quantity, counts a gift box as
# its six pastries in the kitchen list and the prep report, offers the box
# on the order page and fixes the heading's typo; the learner writes each
# job's pattern, its reason and the cost into notes/split.md. Runs in the
# practice copy, the project at its root; $SOLUTION holds this lesson's
# files.
set -eu
cp "$SOLUTION/data/slots.json" data/slots.json
cp "$SOLUTION/test/slots.test.js" test/slots.test.js
cp "$SOLUTION/api/orders.js" api/orders.js
cp "$SOLUTION/test/orders.test.js" test/orders.test.js
cp "$SOLUTION/kitchen/list.js" kitchen/list.js
cp "$SOLUTION/jobs/messages.js" jobs/messages.js
cp "$SOLUTION/test/kitchen.test.js" test/kitchen.test.js
cp "$SOLUTION/website/order.js" website/order.js
cp "$SOLUTION/test/order-page.test.js" test/order-page.test.js
cp "$SOLUTION/website/order.html" website/order.html
cp "$SOLUTION/notes/split.md" notes/split.md
