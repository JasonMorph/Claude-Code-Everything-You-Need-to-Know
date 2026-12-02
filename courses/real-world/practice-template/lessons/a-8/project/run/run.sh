#!/bin/sh
# Runs one job with nobody at the keyboard, inside run/bounds.json:
#   run/run.sh run/prompts/confirmations.md
#   run/run.sh run/prompts/confirmations.md <more flags for claude>
# A flag that changes or skips the bounds is refused. The report goes to
# run/last-run/report.txt and is added to run/runs.txt.
cd "$(dirname "$0")/.." || exit 2

if [ ! -f run/bounds.json ]; then
  echo "Refusing to run without run/bounds.json." >&2
  exit 2
fi
if [ $# -lt 1 ] || [ ! -f "$1" ]; then
  echo "Usage: run/run.sh <prompt file> [flags]" >&2
  exit 2
fi
TASK=$(cat "$1")
shift
TURNS=25
BUDGET=1.00
prev=
for arg in "$@"; do
  case "$arg" in
    *bypass* | *dangerously* | --settings* | --permission-mode* | --allowedTools* | --allowed-tools*)
      echo "Refusing: $arg would change or skip the rules in run/bounds.json." >&2
      exit 2
      ;;
  esac
  [ "$prev" = --max-turns ] && TURNS=$arg
  [ "$prev" = --max-budget-usd ] && BUDGET=$arg
  prev=$arg
done
# The outbox's files other than its README.md, as ls lists them.
outbox_count() {
  n=0
  for f in outbox/*; do
    [ -e "$f" ] && [ "${f##*/}" != README.md ] && n=$((n + 1))
  done
  echo "$n"
}
mkdir -p run/last-run outbox
before=$(outbox_count)

claude -p "$TASK" \
  --permission-mode dontAsk \
  --settings run/bounds.json \
  --strict-mcp-config --mcp-config run/no-servers.json \
  --max-turns 25 \
  --max-budget-usd 1.00 \
  --output-format json \
  "$@" \
  > run/last-run/result.json
status=$?
cp run/bounds.json run/last-run/bounds.json

{
  echo "exit status: $status"
  jq -r --arg here "$PWD/" --arg turns "$TURNS" --arg budget "$BUDGET" '
    "result subtype: \(.subtype)",
    "turns: \(.num_turns) (limit \($turns))",
    "estimated cost: $\(.total_cost_usd) (limit $\($budget))",
    "permission denials: \(.permission_denials | length)",
    (.permission_denials[] | "  \(.tool_name): \(.tool_input.command // .tool_input.file_path | ltrimstr($here))")
  ' run/last-run/result.json
  after=$(outbox_count)
  echo "outbox: $((after - before)) new files, $after in all"
} | tee run/last-run/report.txt
{ cat run/last-run/report.txt; echo; } >> run/runs.txt
exit "$status"
