#!/bin/sh
# a-1 lab (real world): ignore Claude Code's worktrees at the copy's root,
# then make each of Nadia's two changes in a worktree of its own: the kitchen
# list one slot to a printed page, and GET /api/gift-boxes for Sam. Each
# session also adds a line to the end of README.md. Commit each on its
# worktree's branch once both are reviewed, merge the print view into main
# and remove its worktree; the endpoint's merge stops on README.md, which the
# merge commit settles with both lines; then remove the second worktree. The
# push after the first commit, which moves origin/main so new worktrees start
# from it, changes no file here, so it has no line. Runs in the practice
# copy, the repository's root; $SOLUTION holds this lab's files.
set -eu
# `claude --worktree` makes .claude/worktrees/ at the git root, so the rule
# goes in the .gitignore there.
top=$(git rev-parse --show-toplevel)
printf '.claude/worktrees/\n' >> "$top/.gitignore"
git add :/.gitignore
git commit -q -m "Ignore Claude Code worktrees"
wt="$top/.claude/worktrees"
git worktree add -q -b worktree-print-view "$wt/print-view"
cp "$SOLUTION/kitchen/list.js" "$wt/print-view/kitchen/list.js"
cp "$SOLUTION/kitchen/style.css" "$wt/print-view/kitchen/style.css"
cp "$SOLUTION/test/kitchen.test.js" "$wt/print-view/test/kitchen.test.js"
# shellcheck disable=SC2016 # the backticks are Markdown, written as is
printf '\n%s\n' 'To print the kitchen list, build it with `npm run kitchen` and print `kitchen/index.html`: the totals come first, then each slot on a page of its own.' >> "$wt/print-view/README.md"
git worktree add -q -b worktree-gift-boxes "$wt/gift-boxes"
cp "$SOLUTION/api/gift-boxes.js" "$wt/gift-boxes/api/gift-boxes.js"
cp "$SOLUTION/api/index.js" "$wt/gift-boxes/api/index.js"
cp "$SOLUTION/test/gift-boxes-api.test.js" "$wt/gift-boxes/test/gift-boxes-api.test.js"
# shellcheck disable=SC2016 # the backticks are Markdown, written as is
printf '\n%s\n' '`GET /api/gift-boxes` lists the gift boxes, each with its contents, its price in pence and its allergens.' >> "$wt/gift-boxes/README.md"
git -C "$wt/print-view" add README.md kitchen/list.js kitchen/style.css test/kitchen.test.js
git -C "$wt/print-view" commit -q -m "Print the kitchen list one slot to a page"
git -C "$wt/gift-boxes" add README.md api/gift-boxes.js api/index.js test/gift-boxes-api.test.js
git -C "$wt/gift-boxes" commit -q -m "List the gift boxes at GET /api/gift-boxes"
git merge worktree-print-view
# Both branches added a line at the end of README.md, so this merge stops
# there and the merge commit below settles it.
git merge --no-edit worktree-gift-boxes || true
git worktree remove "$wt/print-view"
cp "$SOLUTION/README.md" README.md
git add README.md
git commit -q -m "Merge branch 'worktree-gift-boxes'"
git worktree remove "$wt/gift-boxes"
