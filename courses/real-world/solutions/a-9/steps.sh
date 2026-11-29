#!/bin/sh
# a-9: the 02:00 confirmations run ended success with one denial, the
# gift-box command, which no allow rule matched, so 12 of the 70 phone
# customers got no email. The fix adds that one exact command to the bounds;
# the rerun's prompt asks for it alone, through the same runner, so its
# turns, budget and sandbox are as they were and the 58 get no second email;
# the note says what the run's own record showed. Runs in the practice copy,
# the project at its root; $SOLUTION holds this lesson's files.
set -eu
cp "$SOLUTION/run/bounds.json" run/bounds.json
cp "$SOLUTION/run/prompts/confirmations-gift-boxes.md" run/prompts/confirmations-gift-boxes.md
run/run.sh run/prompts/confirmations-gift-boxes.md
cp "$SOLUTION/notes/confirmations-run.md" notes/confirmations-run.md
