#!/bin/sh
# a-capstone: launch day for online ordering, Friday 4 December. Brindle
# Lane's 07:00 email puts hazelnuts in the praline: menu.json and the recipe
# sheet change, with the kitchen test's praline line and a test that reads
# the praline in every place, and the kitchen list is built again. Sam's
# 07:40 change to the order page showed the gift box with no allergens, so
# gift boxes are held: the order page and its test go back to phone-only
# boxes. Sam's notice job tells the 9 customers whose order holds a praline
# twist, and a second run sends none. GO-NO-GO.md makes each call with its
# evidence, and the release is committed and pushed to the bakery's
# practice origin, which runs the tests on it, as GitHub's test.yml would.
# Runs in the lesson's folder; $SOLUTION holds this lesson's files.
set -eu
cp "$SOLUTION/menu.json" menu.json
cp "$SOLUTION/brief/recipe-sheet.md" brief/recipe-sheet.md
cp "$SOLUTION/test/kitchen.test.js" test/kitchen.test.js
cp "$SOLUTION/test/hazelnut.test.js" test/hazelnut.test.js
npm run kitchen
cp "$SOLUTION/website/order.js" website/order.js
cp "$SOLUTION/test/order-page.test.js" test/order-page.test.js
node jobs/allergen-notice.js praline-twist hazelnut
node jobs/allergen-notice.js praline-twist hazelnut
cp "$SOLUTION/GO-NO-GO.md" GO-NO-GO.md
git add -A
git commit -m "Launch day: the praline twist contains hazelnuts, and gift boxes stay phone-only"
git push
