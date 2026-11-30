#!/bin/sh
# a-5 lab, in the website's folder, project/, of a new copy whose origin is
# on GitHub and holds Sam's branch gift-boxes-online: his review workflow,
# written by Claude with every limit but read-only contents, his gift-box
# change and its fix, which his two runs by hand judged, red then green,
# and his last commit, the gift-box note's nut-free line, which nothing has
# judged. The Learner gives the job read-only contents, opens the pull
# request, whose review of the head fails on the nut-free line, has Claude
# take the line out, and merges once the review of the new head is green.
# The secret is torn down. The runs are GitHub's: the check asks for them.
set -eu
git switch gift-boxes-online
echo not-a-real-key | gh secret set ANTHROPIC_API_KEY
cp "$SOLUTION/.github/workflows/claude-review.yml" ../.github/workflows/claude-review.yml
git add ../.github/workflows/claude-review.yml
git commit -m "Give the review job read-only contents"
git push
gh pr create --fill
gh run watch 3
cp "$SOLUTION/website/order.js" website/order.js
git add website/order.js
git commit -m "Take out the gift box's nut-free line"
git push
gh run watch 4
gh pr merge 1 --merge
git switch main
git pull
gh secret delete ANTHROPIC_API_KEY
