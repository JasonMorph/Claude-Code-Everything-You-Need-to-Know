#!/bin/sh
# PreToolUse guard for Edit and Write: the website, the back office (whose
# labels people take home) and menu.json (which both read) may carry only the
# shop's number, 555-0142. Any other 555-01xx number blocks the edit (exit 2),
# in any spacing, and so does any failure to read the tool input.
input=$(cat) || { echo "no-private-numbers: could not read the tool input" >&2; exit 2; }

case "$input" in
  *'"file_path"'*) ;;
  *) echo "no-private-numbers: no file_path in the tool input" >&2; exit 2 ;;
esac

printf '%s' "$input" \
  | grep -Eq '"file_path" *: *"[^"]*(/website/[^"]*|/back-office/[^"]*|/menu\.json)"' \
  || exit 0

found=$(printf '%s' "$input" \
  | grep -Eo '555[ .-]?01[0-9]{2}' \
  | sed -E 's/555[ .-]?/555-/' \
  | grep -Ev '^555-0142$' \
  | sort -u | tr '\n' ' ')

if [ -n "$found" ]; then
  echo "Blocked: $found is not the shop's number. A public page or a label gives only 555-0142." >&2
  exit 2
fi
exit 0
