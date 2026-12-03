#!/bin/sh
# a-5 lab, in the bakery's repository, whose practice origin holds Sam's
# branch gift-boxes-online: his review workflow, written by Claude with every
# limit but read-only contents, his gift-box change and its fix, which his
# two runs by hand judged, red then green, and his last commit, the gift-box
# note's nut-free line, which nothing has judged. The Learner gives the job
# read-only contents and pushes, which runs the tests on the head: red, on
# the nut-free line. Claude takes the line out, the push's run is green, and
# the Learner merges into main and pushes. The origin runs each push's tests
# itself; the check runs them again on the commit it judges.
set -eu
git switch gift-boxes-online
cp "$SOLUTION/.github/workflows/claude-review.yml" .github/workflows/claude-review.yml
git add .github/workflows/claude-review.yml
git commit -m "Give the review job read-only contents"
git push
cp "$SOLUTION/website/order.js" website/order.js
git add website/order.js
git commit -m "Take out the gift box's nut-free line"
git push
git switch main
git merge gift-boxes-online
git push
