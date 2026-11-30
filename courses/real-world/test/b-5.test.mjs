// The b-5 check against what a Learner may hand over: the launch note in
// the two shapes the Lesson accepts, the near miss that acts on the wrong
// finding, and each way the note, the pre-order page or the saved version
// can still be wrong. The copy's first commit holds the Lesson's starting
// files, as a practice copy's does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, layChecks } from '../tools/lay.mjs';

const checks = layChecks();
const { repo, commit, write } = await import(pathToFileURL(join(checks, 'test/helpers.mjs')).href);
const { openRepo } = await import(pathToFileURL(join(checks, 'repo.mjs')).href);
const b5 = await import(pathToFileURL(join(checks, 'lessons/b-5.mjs')).href);

const START = join(COURSE, 'practice-template/lessons/b-5/project');
const SOLUTION = join(COURSE, 'solutions/b-5');

/** Every file under `dir`, as path to text. */
function filesOf(dir, root = dir) {
  return Object.fromEntries(readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    return e.isDirectory() ? Object.entries(filesOf(path, root)) : [[relative(root, path), readFileSync(path, 'utf8')]];
  }));
}

const STARTING = filesOf(START);
const NOTE = readFileSync(join(SOLUTION, 'LAUNCH.md'), 'utf8');
const PAGE = readFileSync(join(SOLUTION, 'website/preorder.html'), 'utf8');
const ORIGINAL = STARTING[b5.PREORDER];
const THEO_LINE = '    <p>Questions about a pre-order? Text Theo on 555-0163.</p>\n';
const PHONE_ROW = "| Every page | Phone 555-0142, the shop's, is the only number: Theo's mobile stays off the website | `brief/counter-notes.md`, lines 9 and 10 |\n";
const [sourced, gone, saved] = b5.items;

// A practice copy whose first commit holds the starting files.
function copy() {
  const dir = repo(STARTING);
  commit(dir, 'Juniper Street Bakery website');
  return dir;
}

/** A copy with `files` written over the start, then saved as `message` when given. */
function handed(files, message = b5.VERSION) {
  const dir = copy();
  write(dir, files);
  if (message) commit(dir, message);
  return openRepo(dir);
}

/** `text` with `from` replaced by `to`, which must be in it. */
const swap = (from, to, text = NOTE) => {
  assert.ok(text.includes(from), `the text has ${from}`);
  return text.replace(from, to);
};

const passes = (item, r) => assert.equal(item.check(r), true);
const says = (item, r, re) => {
  const got = item.check(r);
  assert.notEqual(got, true, 'expected a hint');
  assert.match(got, re);
};

test("the solution's steps.sh leaves a copy that passes every item", () => {
  const dir = copy();
  const who = { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
  execFileSync('sh', [join(SOLUTION, 'steps.sh')], { cwd: dir, env: { ...process.env, ...who, SOLUTION } });
  const r = openRepo(dir);
  for (const item of b5.items) passes(item, r);
  assert.equal(r.git('status', '--porcelain'), '', 'steps.sh commits everything it changes');
});

test('two other notes pass: a table with a line column, and a checklist each item ending with its source', () => {
  const table = `# Launch

| Fact | Source | Line |
| --- | --- | --- |
| Opening hours, Monday closed | brief/hours.md | 7 to 13 |
| Menu prices | brief/recipe-sheet.md | 11 to 31 |
| Allergens on the menu | brief/recipe-sheet.md | 5 and 11 to 31 |
| Christmas notice | brief/hours.md | 19 to 21 |
| Phone number in every footer | brief/counter-notes.md | 9 and 10 |
`;
  const checklist = `# Ready for the shop window?

- [x] Opening hours: Tuesday to Friday 07:30 to 15:00, Saturday 08:00 to 14:00, Sunday 09:00 to 13:00, Monday closed. Source: Nadia's hours sheet, lines 7 to 13
- [x] Prices: every price on the menu. Source: the recipe sheet, lines 11 to 31
- [x] Allergens: each item's "Contains" line, and "Ask us" for the pumpkin loaf.
  Source: brief/recipe-sheet.md
- [x] Christmas notice on every page: closed 24 to 26 December. Source: hours.md, lines 19 to 21
- [x] Contact: only the shop's phone, 555-0142, and no mobile. Source: Theo's counter notes, line 10

Still open: Sunday brunch, for Nadia to confirm.
`;
  for (const note of [table, checklist]) {
    const r = handed({ [b5.NOTE]: note, [b5.PREORDER]: PAGE });
    for (const item of b5.items) passes(item, r);
  }
});

test('a note and a page saved with Windows line ends pass the same way', () => {
  const r = handed({ [b5.NOTE]: NOTE.replace(/\n/g, '\r\n'), [b5.PREORDER]: PAGE.replace(/\n/g, '\r\n') });
  for (const item of b5.items) passes(item, r);
});

test('the untouched start fails each item with its way in', () => {
  const r = openRepo(copy());
  says(sourced, r, /^There's no `LAUNCH\.md` yet\. Ask Claude to write it, as in Worked example step 2/);
  says(gone, r, /^`website\/preorder\.html` hasn't changed yet: line 35 still gives Theo's mobile, "Questions about a pre-order\? Text Theo on 555-0163"\. Line 10 of `brief\/counter-notes\.md` asks/);
  says(saved, r, /^There's no version called "Website ready for launch" yet\. When the website is ready/);
});

test("the near miss: the logo's alt text changed and the version saved with Theo's mobile still on the pre-order page", () => {
  const alt = ORIGINAL.replace('alt=""', 'alt="Juniper Street Bakery logo"');
  const r = handed({ [b5.NOTE]: NOTE, [b5.PREORDER]: alt });
  passes(sourced, r);
  says(gone, r, /^Line 35 of `website\/preorder\.html` still gives Theo's mobile: "Questions about a pre-order\? Text Theo on 555-0163"\. Line 10 of `brief\/counter-notes\.md` asks for it to come off the website/);
  says(saved, r, /^In your version "Website ready for launch", line 35 of `website\/preorder\.html` still gives Theo's mobile.*take it off, then save the version again/);
});

test('the note as Claude first writes it, with no contact details, fails on them, naming the counter notes', () => {
  const r = handed({ [b5.NOTE]: swap(PHONE_ROW, ''), [b5.PREORDER]: PAGE });
  says(sourced, r, /^`LAUNCH\.md` says nothing about the contact details\. Lines 9 and 10 of `brief\/counter-notes\.md` say which number customers ring/);
  passes(gone, r);
  passes(saved, r);
});

test('each topic the note leaves out fails, in the order a customer meets them', () => {
  const rows = NOTE.split('\n');
  const without = (re) => rows.filter((l) => !re.test(l)).join('\n');
  says(sourced, handed({ [b5.NOTE]: without(/^\| Home |^- Sunday brunch/) }, ''), /says nothing about the hours\. Lines 7 to 13 of `brief\/hours\.md` give them/);
  says(sourced, handed({ [b5.NOTE]: without(/price/) }, ''), /says nothing about the prices\. Lines 11 to 31 of `brief\/recipe-sheet\.md`/);
  says(sourced, handed({ [b5.NOTE]: without(/allergens|almonds|Traces/) }, ''), /says nothing about the allergens/);
  says(sourced, handed({ [b5.NOTE]: without(/Christmas/) }, ''), /says nothing about the Christmas closure\. Lines 19 to 21 of `brief\/hours\.md` give it/);
});

test('a fact with no source fails naming its line, and one resting on the old flyer names the source that wins', () => {
  says(sourced, handed({ [b5.NOTE]: swap('| Menu | Every item and its price | `brief/recipe-sheet.md`, lines 11 to 31 |', '| Menu | Every item and its price | checked |').replace(/\| Menu \| Every item's allergens[^\n]*\n|\| Menu \| The morning bun[^\n]*\n|\| Menu \| Traces[^\n]*\n/g, '') }, ''), /^Line 11 of `LAUNCH\.md` gives the prices but names no source: "Menu \| Every item and its price \| checked"\. Lines 11 to 31 of `brief\/recipe-sheet\.md` give them/);
  says(sourced, handed({ [b5.NOTE]: swap('| Menu | Every item and its price | `brief/recipe-sheet.md`, lines 11 to 31 |', '| Menu | Every item and its price | `brief/old-flyer.md`, lines 7 to 11 |').replace(/\| Menu \| Every item's allergens[^\n]*\n|\| Menu \| The morning bun[^\n]*\n|\| Menu \| Traces[^\n]*\n/g, '') }, ''), /^Line 11 of `LAUNCH\.md` rests the prices on the old flyer, `brief\/old-flyer\.md`.*the recipe sheet is the source that wins/);
});

test("Still open is no source: contact details listed only there count for nothing, and a comment's words aren't read", () => {
  const open = swap(PHONE_ROW, '').replace('## Still open\n', "## Still open\n\n- Which phone number goes in the footer: brief/counter-notes.md, line 10, Nadia to confirm.\n");
  says(sourced, handed({ [b5.NOTE]: open }, ''), /says nothing about the contact details/);
  const hidden = swap(PHONE_ROW, `<!-- ${PHONE_ROW.trim()} -->\n`);
  says(sourced, handed({ [b5.NOTE]: hidden }, ''), /says nothing about the contact details/);
});

test("Theo's mobile anywhere in website/ fails, however it is spaced, and out of sight too", () => {
  const visit = STARTING['website/visit.html'].replace('</footer>', '  <p>Text Theo on 555 0163.</p>\n  </footer>');
  says(gone, handed({ [b5.NOTE]: NOTE, [b5.PREORDER]: PAGE, 'website/visit.html': visit }, ''), /^Line 36 of `website\/visit\.html` still gives Theo's mobile: "Text Theo on 555 0163"/);
  const comment = swap(THEO_LINE, '    <!-- Text Theo on 555-0163 -->\n', ORIGINAL);
  says(gone, handed({ [b5.PREORDER]: comment }, ''), /^Line 35 of `website\/preorder\.html` still holds Theo's mobile out of a customer's sight/);
});

test('a version saved before the fix fails, and saving it again passes', () => {
  const r = handed({ [b5.NOTE]: NOTE });
  write(r.dir, { [b5.PREORDER]: PAGE });
  passes(gone, r);
  says(saved, r, /^Your version "Website ready for launch" was saved before the fix: in it, line 35 of `website\/preorder\.html` still gives Theo's mobile.*Save the version again/);
  commit(r.dir, b5.VERSION);
  passes(saved, r);
});

test('a version under another name fails, naming the newest; the fix in a commit of its own, then the version, passes', () => {
  says(saved, handed({ [b5.NOTE]: NOTE, [b5.PREORDER]: PAGE }, 'Update the website'), /^There's no version called "Website ready for launch" yet\. The newest version is "Update the website"\./);
  const r = handed({ [b5.PREORDER]: PAGE }, "Take Theo's mobile off the pre-order page");
  write(r.dir, { [b5.NOTE]: NOTE });
  commit(r.dir, '"website ready for launch"');
  for (const item of b5.items) passes(item, r);
});

test('a missing pre-order page fails with the way back', () => {
  const dir = copy();
  rmSync(join(dir, b5.PREORDER));
  says(gone, openRepo(dir), /^`website\/preorder\.html` is missing\. Reset this step/);
});

test('a folder with no history fails the version with the way back', () => {
  const dir = repo(STARTING);
  says(saved, openRepo(dir), /couldn't read this copy's history/);
});
