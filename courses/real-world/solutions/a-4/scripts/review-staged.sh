#!/bin/sh
# Has Claude review the staged change before it's committed, with nobody at
# the keyboard: the run may only read, it stops at 5 turns or an estimated
# $0.50, and its findings come back in the shape below. The pre-commit hook,
# .githooks/pre-commit, runs it.
#   scripts/review-staged.sh
# Prints each finding as file:line and the problem, and saves the run's JSON
# to .practice/a-4-result.json. Exits 1 when the run fails, stops before it
# ends or answers in another shape, so the commit stops too.
out=.practice/a-4-result.json
mkdir -p .practice

if git diff --cached --quiet; then
  echo "Nothing is staged, so there is nothing to review."
  exit 0
fi

schema='{"type":"object","properties":{"findings":{"type":"array","items":{"type":"object","properties":{"file":{"type":"string"},"line":{"type":"integer"},"problem":{"type":"string"}},"required":["file","line","problem"]}}},"required":["findings"]}'

git diff --cached | claude -p "Review the staged diff on stdin. Report each problem with its file, its line and one sentence. Don't change anything." \
  --tools "Read,Grep,Glob" --allowedTools "Read,Grep,Glob" \
  --permission-mode dontAsk --strict-mcp-config \
  --max-turns 5 --max-budget-usd 0.50 \
  --output-format json --json-schema "$schema" > "$out"
status=$?

# A run that failed, stopped partway or answered in another shape is no
# review: stop the commit.
if [ "$status" -ne 0 ] || ! jq -e '.is_error == false and .subtype == "success" and (.structured_output.findings | type) == "array"' "$out" > /dev/null 2>&1; then
  echo "The review didn't finish, so the commit stops: see $out." >&2
  exit 1
fi

findings=$(jq -r '.structured_output.findings[] | "\(.file):\(.line) \(.problem)"' "$out")
if [ -n "$findings" ]; then
  echo "$findings"
else
  echo "No problems found."
fi
