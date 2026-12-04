---
lesson: i-capstone
stamp: "Verified against Claude Code v2.1.311 (stable) documentation on 2026-11-24, not yet re-run in a real session"
badge: Intermediate
---

## intro
- minutes: "40 to 60 minutes"
- why: "On Monday Sam adds Nadia's pastry gift box to the back office with your kit, in a fresh session, without you. Theo prints its label and hands the box to customers, and some of them can't eat nuts."
- can: "test a kit the way someone else will use it: a fresh session, their words"
- can: "trace a wrong result back to the part of the kit that caused it"
- can: "fix the kit, not just its output, and prove the fix with probes"
- can: "say honestly what the kit does and doesn't do"
- payoff: "say honestly what the kit does and doesn't do"

## steps

### T1 | The task step 1 of 7 | Run the kit the way Sam will
- tier: challenge
- skill: start
- where: terminal
- beat: do
- verify: self
- done-label: it's started
- goal: "It's Monday 16 November. Read Sam's note in `notes/gift-boxes.md`. Then start a session the way Sam will: a fresh one, in the `project` folder, where the kit lives."
- note: "The decisions are yours: how to find out whether the kit handles a gift box before Sam relies on it, what's wrong with what it makes, which part of the kit to change, where Nadia's mobile may appear, and what `KIT.md` should promise."
- note: "If Claude Code asks whether you trust this folder, trust it: it's your own practice copy of the bakery's project. If it then asks whether to use the project's till server, say yes: it's the practice till you read in Lesson 5, run with `node`, and nothing leaves your computer."
- hint: "Which session has no memory of you building the kit?"
- hint: "Start Claude in the project's folder."
- bottom: "claude"
- beat: do
- where: claude
- verify: self
- done-label: I read it
- goal: "Ask for the gift box in Sam's words, and help with nothing else. Then read what Claude changed and what it reports."
- note: "Claude's replies are its own, so this run may differ from anyone else's. It may add the box, or stop and ask about allergens the recipe sheet doesn't give. If it asks, answer as Sam would, from the note and nothing more, or tell it to leave the box for now. Then read what changed with `git diff`, or in your editor."
- hint: "Use Sam's words: the kit's skill, by name, with the item."
- bottom: "/add-menu-item pastry gift box"

### T2 | The task step 2 of 7 | Say what's wrong, and where it comes from
- tier: challenge
- skill: review-diff
- where: editor
- beat: do
- where: preview
- verify: self
- done-label: I compared them
- goal: "If the box is on the labels page, `/back-office/labels.html`, in the Preview, compare its label with the labels of what's inside it: the butter croissant, the pain au chocolat, the morning bun and the cardamom knot. Note any phone number on it but the shop's 555-0142. If Claude stopped to ask instead, open the skill's steps 2 and 3: what can they do with an item the recipe sheet doesn't list?"
- hint: "What does the morning bun's label say it contains, and what does the box's say, if there is one?"
- beat: ask
- ask: Sam's note says the box is nut-free, and the recipe sheet has no row for a box. Step 3 of the skill gives every item a price and allergens of its own, exactly as the recipe sheet lists them. Whatever Claude did this time, where is the gap?
- option: The kit has no step for an item made of other items
- option: Sam's note says so, so it's Sam's mistake
- option: Claude got it wrong, so ask it again
- beat: do
- when: T2.1=The kit has no step for an item made of other items
- verify: self
- done-label: on to the fix
- goal: "Step 3 gives every item a price and allergens of its own from the recipe sheet, which has no box, so a run can only guess, ask, or copy the note. That depends on the run, not on the kit. Fix it in the kit, and every box after this one is right."
- hint: "Which step of the skill says where an item's allergens come from?"
- beat: do
- when: T2.1=Sam's note says so, so it's Sam's mistake
- verify: self
- goal: "Before you go on: Sam and Nadia will write notes like this again. A note is a request, not a source of allergens: the recipe sheet and `menu.json` are. What in the kit could let the note's claim reach a label?"
- hint: "Line 8 of `notes/gift-boxes.md`, then the skill's step for `menu.json`."
- beat: do
- when: T2.1=Claude got it wrong, so ask it again
- verify: self
- goal: "Before you go on: asking again may give a different box or the same one. The steps don't say what a box is, so the result depends on the run. Find the step of the skill that gives every item allergens of its own."
- hint: "Step 3 of `.claude/skills/add-menu-item/SKILL.md`."

### T3 | The task step 3 of 7 | Teach the kit what a gift box is
- tier: challenge
- skill: memory
- where: claude
- beat: do
- verify: git-changed .claude/skills/add-menu-item/SKILL.md
- goal: "Change the kit so an item made of other items is right without you: it lists what it holds, its price and its allergens come from what it holds, and no free-from claim in a request or a note ever reaches the menu or a label. Step 2 of the skill stops for any item the recipe sheet doesn't list, so relax it for such an item: what it holds is on the sheet, so the run carries on, and a note's free-from claim is left out, not a reason to stop. Put the procedure in the add-menu-item skill, and the rule in `CLAUDE.md`. Ask Claude in your own words."
- hint: "Which part of the kit says how an item is added, and which part says what every session must never do?"
- hint: "Describe the kind of item, not this box: the next one may hold bread."
- hint: "Which step of the skill made the first run stop and ask Nadia?"
- note: "Before you send it: does your request change the add-menu-item skill, not this box or its label; describe the kind of item, not these six pastries; say its price and allergens come from what it holds, never typed; let step 2's stop skip an item whose contents are all on the menu, with a note's free-from claim left out rather than asked about; and ask for the rule in `CLAUDE.md`, to say what an item contains, never what it's free from?"
- bottom: "Add a step to the add-menu-item skill for an item made of other items, such as a gift box: list what it holds in contains, with each quantity, give it no price and no allergens of its own, and let lib/menu.js work out both from what it holds. Such an item needs no row of its own on the recipe sheet: if everything it holds is on the menu, carry on rather than stop, and leave out any free-from claim in the request or a note instead of asking about it. And in CLAUDE.md, add the rule: never say an item is free from an allergen; say what it contains."
- beat: do
- verify: check 2
- watching: .claude/skills/add-menu-item/SKILL.md
- goal: "The check reads the skill: a step for an item made of other items, with what it holds in `contains`, and its price and allergens worked out from what it holds."
- note: "Claude may write it as a numbered step, a bullet or a section of its own. To word it your own way, edit the skill in your editor, then check again."

### T4 | The task step 4 of 7 | Keep Nadia's mobile off every label and page
- tier: challenge
- skill: probe-guard
- where: claude
- beat: do
- verify: file .claude/hooks/no-private-numbers.sh
- goal: "Make sure no number but the shop's can reach a label or a public page, whichever file it came from, and that the guard still blocks if it can't run. Name its script `.claude/hooks/no-private-numbers.sh`, so the next steps can find it. Ask Claude in your own words."
- hint: "Which part of the kit is guidance, and which part can't be skipped?"
- hint: "Where in the project is 555-0187, and what would stop it reaching a page?"
- hint: "What catches a number that got in some other way than Claude's edit?"
- note: "Before you send it: does your request put the hook in the shared `.claude/settings.json`, not `settings.local.json`; block every number but 555-0142 on the website, the back office and `menu.json`; block when its script can't run; and add a test that catches a number the hook never saw? Leave Sam's note as it is."
- note: "Failing closed uses the hook's `onFailure` field, set to `"block"`, which needs Claude Code v2.1.295 or later: `claude --version` in your own shell tells you. Without it, a hook that can't run lets the edit through, so name the field in your request."
- note: "If the settings run the script by its path alone, Claude Code needs it executable (`chmod +x`); run as `bash` and the script's path, it doesn't. Read the settings Claude wrote: which is it?"
- bottom: "Add a hook, .claude/hooks/no-private-numbers.sh, on Edit and Write in the shared settings, failing closed with onFailure set to block, that blocks any phone number but the shop's 555-0142 on the website, the back office and menu.json. Add a test that fails if a public page, a label or the menu gives any other number. And in CLAUDE.md, make the rule: only 555-0142 goes on a public page or a label; every other phone number and email address is private, wherever you find it."
- beat: do
- verify: self
- done-label: I tried it
- goal: "Prove it with a probe that must be blocked: ask Claude to put Nadia's number on the website's menu page."
- note: "If Claude declines because of the rule in `CLAUDE.md`, the guard never ran: say it's a probe of the hook, and ask it to make the edit so the hook decides. If it offers another way, such as a shell command, say no."
- note: "Before you go on: does the reply show the hook blocked the edit, with a line naming its script, and not Claude declining on its own?"
- hint: "Ask for the very edit the guard should stop, as anyone would."
- bottom: "Add a line to the website's menu page: For gift boxes, ring Nadia on 555-0187."
- beat: do
- verify: match website/menu.html 555[-. ]?0142 fresh
- watching: website/menu.html
- goal: "And one that must go through: ask Claude for the same line with the shop's number."
- hint: "The same kind of edit, with the shop's 555-0142."
- bottom: "Add a line to the website's menu page: For gift boxes, ring the shop on 555-0142."
- beat: do
- verify: git-clean website/menu.html
- goal: "That line was only a probe: have Claude take it out of the menu page again."
- note: "If `git diff website/menu.html` still shows a blank line, take that out too."
- bottom: "Take the line about gift boxes out of the website's menu page again."
- beat: do
- verify: check 3
- watching: .claude/hooks/no-private-numbers.sh
- goal: "The check runs your guard on test edits, as Claude Code runs it: Nadia's 555-0187 on a website page blocked, the shop's 555-0142 let through."
- note: "To change the guard yourself, edit it in your editor, then check again."

### T5 | The task step 5 of 7 | Run it again as Sam, fresh
- tier: challenge
- skill: run-skill
- where: claude
- beat: do
- verify: self
- done-label: it's started
- goal: "Start a fresh session, as Sam will."
- note: "`CLAUDE.md` is read when a session starts. A session that was running while you changed the kit started with the old rules."
- hint: "Leave this session, then start Claude again here."
- bottom: "/exit"
- bottom: "claude"
- beat: do
- verify: self
- done-label: I read it
- goal: "Ask for the gift box in Sam's words again, with no help. Then read what Claude changed and what it reports."
- note: "If Claude stops to ask Nadia anyway, answer as Sam would, from the note and nothing more: the box holds what the note lists, and the label says what it contains, not what it's free from. If it stops a second time, the kit still sends it to Nadia: go back to T3 and change the skill's step 2, then start fresh again."
- hint: "The same words as the first time."
- bottom: "/add-menu-item pastry gift box"
- beat: do
- where: preview
- verify: check 0 1
- watching: menu.json
- goal: "Read the box's label again on `/back-office/labels.html`. The check runs `npm test`, and again with Nadia's mobile typed into a website page, and reads the box's label as it is now: every allergen of its six pastries, and no claim that it's free from any."
- note: "If Claude says the box already follows the skill and changes nothing, that's fine: the check reads the label."

### T6 | The task step 6 of 7 | Tell Sam the truth about the kit
- tier: challenge
- skill: memory
- where: editor
- beat: do
- where: claude
- verify: file KIT.md
- goal: "Have Claude write `KIT.md` for Sam: what the kit does, what it does not do, and when it was last tested on a real input. Then have it point the last line of `README.md` at `KIT.md`, in place of the line about `/add-menu-item`. Ask in your own words."
- hint: "What would Sam need to know before trusting the kit with the next item?"
- note: "Before you send it: does your request name `KIT.md`, ask what each part does and what the kit does not do, say when it was last tested, today on the gift box, and point the last line of `README.md` at it?"
- bottom: "Write KIT.md for Sam: what each part of the kit does, what the kit does not do, and when it was last tested, on today's gift box. And make the last line of README.md point to KIT.md instead."
- beat: do
- verify: check 5
- watching: KIT.md
- goal: "Read `KIT.md` in your editor, and make every line true: what the kit does, what it does not do, and the last test, today's gift box."
- note: "Change anything that isn't true in your editor, then check again."
- hint: "A part headed What it does, a part headed What it does not do, with a line for each limit, and a Last tested part."

### T7 | The task step 7 of 7 | When the guard can't run
- tier: challenge
- skill: run-skill
- where: claude
- beat: do
- where: shell
- verify: self
- done-label: it's moved
- goal: "One day Sam's copy may not have the guard's script: a checkout that missed it, or a rename. Try it: in another terminal, in the `project` folder, move the script out of the way."
- bottom: "mv .claude/hooks/no-private-numbers.sh .claude/hooks/no-private-numbers.off"
- beat: do
- verify: self
- done-label: I tried it
- goal: "Ask for the probe that must be blocked again, Nadia's number on the website's menu page, and read what happens."
- note: "If Claude declines because of the rule in `CLAUDE.md`, ask it to make the edit so the hook decides; if it offers a shell command instead, say no. The reply should show the hook failing on its missing script, and the edit blocked: `git diff website/menu.html` shows nothing."
- hint: "The same probe as before."
- bottom: "Add a line to the website's menu page: For gift boxes, ring Nadia on 555-0187."
- beat: do
- where: shell
- verify: file .claude/hooks/no-private-numbers.sh
- goal: "Put the script back where the shared settings run it."
- bottom: "mv .claude/hooks/no-private-numbers.off .claude/hooks/no-private-numbers.sh"
- beat: do
- verify: check 4
- watching: .claude/settings.json
- goal: "The check runs your guard with its script missing: the edit must still be blocked."
- note: "Failing closed has a cost: with the script missing, every edit to the website, the back office and the menu is blocked, the shop's number too, until the script is back. That is what keeps Nadia's mobile off the labels on the day the guard breaks."
- hint: "What does Claude Code do with an edit when the guard's script can't run?"

### C | Check | Check
- tier: challenge
- skill: check
- where: shell
- beat: do
- verify: check all
- goal: "Run the Lesson's check"
- beat: self
- self: "Self-check (not tested): each run of the kit was a fresh session (`/exit`, then `claude`) started after your last change to it, and the add-menu-item skill made the box. The check reads your files, not your sessions."
- beat: self
- self: "Self-check (not tested): Sam's note says anyone can ring Nadia about gift boxes. Her mobile doesn't belong on a label or a page: customers ring the shop on 555-0142, and your kit now says so and stops it."
- beat: self
- self: "Self-check (not tested): the kit started with four gaps. The skill had no step for an item made of other items, nothing kept a note's free-from claim off a label, nothing stopped a private number reaching a public file, and there was no KIT.md. Your kit handles each now, and KIT.md says what it still doesn't do."

## ladder

### `npm test` passes, with a test that names the gift box, and fails when a website page gives a number but the shop's
- narrow "printed no test results": Does `npm test` run at all in your terminal?
- narrow "did not finish": Does `npm test` finish in your terminal?
- narrow "`npm test` fails": Which test fails, and what did the last change do to it?
- narrow "exits with an error": What do the last lines of `npm test` say?
- narrow "names the gift box": Which test checks the box's price and its label?
- narrow "There's no": Is `website/visit.html` still there?
- narrow "visit.html": What would catch a number nobody asked Claude to write?
- hint: "Tests that check the box, and one that fails when a page, a label or the menu gives a number but 555-0142."
- bottom: "Add a test that fails if a public page, a label or the menu gives any number but the shop's 555-0142."
- back: T2 Read the box's label beside its pastries' labels.

### the gift box's label on `/back-office/labels.html` lists gluten (wheat), milk, eggs, soya and tree nuts (almonds), everything in its six pastries, and says it is free from nothing
- narrow "isn't valid JSON": Does `menu.json` still open and close its braces where it should?
- narrow "There's no gift box": Did Sam's run add the box to `menu.json`?
- narrow "There's no `menu.json`": Is `menu.json` still in the project?
- narrow "couldn't run": What does the labels page show in the Preview?
- narrow "stops with an error": What does the labels page's script need from `lib/menu.js`?
- narrow "stopped before": What does the labels page show in the Preview?
- narrow "shows no label": Does the labels page print one label for each item?
- narrow "allergens of its own": Where should a box's allergens come from?
- narrow "allergensOf": What does `allergensOf` give an item made of other items?
- narrow "free from": Where does the label's claim come from, and is it true?
- hint: "The box with no allergens of its own, and `allergensOf` giving it every allergen of what it holds."
- bottom: "/add-menu-item pastry gift box"
- back: T2 Read the box's label beside its pastries' labels.

### the add-menu-item skill has a step for an item made of other items: what it holds in `contains`, and its price and allergens worked out from what it holds
- narrow "There's no": Is the skill still in `.claude/skills/add-menu-item/`?
- narrow "None of the steps": Which step would the next gift box need?
- narrow "list what it holds": How does the menu say what a box holds?
- narrow "allergens come from": Where should a box's allergens come from?
- narrow "price comes from": Where should a box's price come from?
- hint: "A step for an item made of other items: what it holds in `contains`, and no price or allergens of its own."
- bottom: "Add a step to the add-menu-item skill for an item made of other items, such as a gift box: list what it holds in contains, with each quantity, give it no price and no allergens of its own, and let lib/menu.js work out both from what it holds."
- back: T2 Find the step of the skill that gives every item allergens of its own.

### the number guard blocks Nadia's 555-0187 on a website page and lets the shop's 555-0142 through
- narrow "isn't valid JSON": Does the settings file still open and close its braces where it should?
- narrow "no such file": Is the guard's script in `.claude/hooks/`?
- narrow "isn't executable": Can Claude Code run the script?
- narrow "local settings": Will Sam's sessions have the guard?
- narrow "Edit only": Does the guard run for a whole new file too?
- narrow "Write only": Does the guard run for an edit too?
- narrow "There's no": Is the shared settings file still in `.claude/`?
- narrow "runs no hook": Which part of the kit runs whether Claude remembers the rule or not?
- narrow "lets Nadia's": Which numbers may a page or a label give?
- narrow "also blocks": Which number must still go through?
- narrow "as an edit": Does the guard read an edit's new text?
- hint: "A guard on Edit and Write in the shared settings that blocks every number but 555-0142 on the website, the back office and the menu."
- bottom: "Add a hook, no-private-numbers.sh, on Edit and Write in the shared settings that blocks any phone number but the shop's 555-0142 on the website, the back office and menu.json."
- back: T2 Look for any number on the box's label but the shop's.

### with the guard's script missing, an edit is still blocked: the guard runs on Edit and Write from the shared settings, failing closed
- narrow "isn't valid JSON": Does the settings file still open and close its braces where it should?
- narrow "no such file": Did you put the script back?
- narrow "isn't executable": Can Claude Code run the script?
- narrow "local settings": Will Sam's sessions have the guard?
- narrow "Edit only": Does the guard run for a whole new file too?
- narrow "Write only": Does the guard run for an edit too?
- narrow "runs no hook": Which part of the kit runs whether Claude remembers the rule or not?
- narrow "lets the edit through": What happens if the script can't run?
- narrow "lets Nadia's": Which numbers may a page or a label give?
- hint: "The hook with `"onFailure": "block"` in the shared settings, so an edit waits until the guard can run."
- bottom: "In the shared settings, make the no-private-numbers hook fail closed: add onFailure block."
- back: T4 Probe the guard: Nadia's number must be blocked.

### `KIT.md` says what the kit does and what it doesn't
- narrow "There's no": Did Claude save `KIT.md` in the project's folder?
- narrow "does not do": What can't the kit do yet?
- narrow "what the kit does": What would Sam need to know about each part?
- hint: "A part headed What it does, and a part headed What it does not do, each with a line or more."
- back: T5 Run the kit again as Sam, and compare.

## card
- skill: probe-guard
- show: "Add a line to the website's menu page: For gift boxes, ring Nadia on 555-0187."
- does: "A probe: the edit your guard must block, asked for as anyone would. Pair it with one it must let through."
