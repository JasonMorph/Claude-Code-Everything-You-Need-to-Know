#!/bin/bash
# The file guard: blocks an Edit or a Write of package-lock.json, which only
# npm should change, and of .env, which holds the till's key. Exit 2 blocks
# the call, and what it prints to stderr goes to Claude. When jq fails or is
# missing, it exits 1, so "onFailure": "block" blocks the call.
INPUT=$(cat)
FILE_PATH=$(echo "$INPUT" | jq -r '.tool_input.file_path // empty') || {
  echo "protect-files.sh: can't read the file path: jq failed or is missing" >&2
  exit 1
}
FILE_PATH="${FILE_PATH//\\//}"

case "$(basename "$FILE_PATH")" in
  package-lock.json)
    echo "Blocked: $FILE_PATH is the lockfile, which only npm should change" >&2
    exit 2
    ;;
  .env)
    echo "Blocked: $FILE_PATH holds the till's key" >&2
    exit 2
    ;;
esac

exit 0
