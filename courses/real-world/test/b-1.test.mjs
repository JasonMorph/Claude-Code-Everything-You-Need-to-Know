// The b-1 check against the home pages a Learner may leave: each case
// Nadia's question turns on, and the wording a Learner may use instead of
// the model answer. The page is read as a browser shows it, so its HTML may
// change shape as long as what a customer reads is right.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, layChecks } from '../tools/lay.mjs';

const checks = layChecks();
const { repo, commit, write } = await import(pathToFileURL(join(checks, 'test/helpers.mjs')).href);
const { openRepo } = await import(pathToFileURL(join(checks, 'repo.mjs')).href);
const b1 = await import(pathToFileURL(join(checks, 'lessons/b-1.mjs')).href);

const ORIGINAL = readFileSync(join(COURSE, 'practice-template/lessons/b-1/project/website/index.html'), 'utf8');
const MODEL = readFileSync(join(COURSE, 'solutions/b-1/website/index.html'), 'utf8');
const [hours, old, brunch, kept] = b1.items;
const READ = [hours, old, brunch, kept];

// A practice copy whose first commit holds the nephew's home page, with
// `page` as the working-tree version (the original when absent).
function copy(page) {
  const dir = repo({ [b1.PAGE]: ORIGINAL });
  commit(dir, 'start');
  if (page !== undefined) write(dir, { [b1.PAGE]: page });
  return openRepo(dir);
}

/** The model answer with `from` replaced by `to`, which must be in it. */
const swap = (from, to, page = MODEL) => {
  assert.ok(page.includes(from), `the page has ${from}`);
  return page.replace(from, to);
};
const LEAD = '<p class="lead">Open Tuesday to Sunday.</p>';
const BOX = 'collect your order on Saturday until 14:00 or on Sunday until 13:00.';
const BRUNCH = '<dd>10:00 to 12:30, eggs on sourdough and coffee. Nadia to confirm: the hours sheet doesn\'t mention brunch.</dd>';
const LIST = /<dl class="hours">[\s\S]*?<\/dl>/;

const passes = (item, r) => assert.equal(item.check(r), true);
const says = (item, r, re) => {
  const got = item.check(r);
  assert.notEqual(got, true, 'expected a hint');
  assert.match(got, re);
};

test('the model answer passes every item it reads', () => {
  const r = copy(MODEL);
  for (const item of READ) passes(item, r);
});

test('two other wordings pass: the hours in full in the lead line, and the hours as a list with other time forms', () => {
  const full = swap(LEAD, '<p class="lead">Open Tuesday to Friday 07:30 to 15:00, Saturday 08:00 to 14:00 and Sunday 09:00 to 13:00.</p>')
    .replace(BRUNCH, '<dd>10am to 12:30, eggs on sourdough and coffee (TBC with Nadia)</dd>');
  const list = swap(LEAD, '<p class="lead">Open six days a week.</p>')
    .replace(LIST, `<ul class="hours">
      <li>Tuesday to Friday: 7.30am to 3pm</li>
      <li>Saturday: 8am to 2pm</li>
      <li>Sunday: 9am to 1pm</li>
      <li>Sunday brunch: 10am to 12:30, eggs on sourdough and coffee. Is brunch still on? Nadia to check.</li>
      <li>Monday: closed</li>
    </ul>`)
    .replace(BOX, "collect your order on Saturday or Sunday while we're open.");
  for (const page of [full, list]) {
    const r = copy(page);
    for (const item of READ) passes(item, r);
  }
});

test('a page edited by Claude in the same words as the model passes the same way', () => {
  const r = copy(MODEL.replace(/\n/g, '\r\n'));
  for (const item of READ) passes(item, r);
});

test('an untouched page fails the hours list with a pointer to the sheet, names the old time and leaves brunch as settled', () => {
  const r = copy();
  says(hours, r, /hasn't changed yet.*`brief\/hours\.md`, compare lines 7 to 13/);
  says(old, r, /^Line 22 of `website\/index\.html` still says "Open from 7am, Tuesday to Sunday"/);
  says(brunch, r, /still reads as settled/);
  passes(kept, r);
});

test("the near miss: the hours list right, but the lead or the pre-order box still gives the nephew's times", () => {
  const listOnly = ORIGINAL.replace(LIST, MODEL.match(LIST)[0]);
  const r = copy(listOnly);
  passes(hours, r);
  passes(brunch, r);
  says(old, r, /^Line 22 of `website\/index\.html` still says "Open from 7am, Tuesday to Sunday"/);
  says(old, copy(swap(LEAD, '<p class="lead">Open from 7am, Tuesday to Sunday.</p>')), /^Line 22 /);
  says(old, copy(swap(BOX, 'collect your order on Saturday until 4pm or on Sunday until 1pm.')), /^Line 41 of `website\/index\.html` still says "Ring us, then collect your order on Saturday until 4pm/);
});

test("a day's hours that the sheet contradicts fail, naming the day, the page's line and the sheet's", () => {
  says(hours, copy(swap('<dd>07:30 to 15:00</dd>', '<dd>07:30 to 16:00</dd>')), /gives Tuesday to Friday as "Tuesday to Friday 07:30 to 16:00" \(line 27 of `website\/index\.html`\)\. Lines 8 to 11 of `brief\/hours\.md` say 07:30 to 15:00/);
  says(hours, copy(swap('<dd>08:00 to 14:00</dd>', '<dd>8am to 4pm</dd>')), /gives Saturday as .* Line 12 of `brief\/hours\.md` says 08:00 to 14:00/);
  says(hours, copy(swap('<dd>09:00 to 13:00</dd>', '<dd>09:00 to 12:00</dd>')), /gives Sunday as .* Line 13 .* says 09:00 to 13:00/);
});

test('a day the hours list no longer gives, or Monday no longer closed, fails with the sheet line to put back', () => {
  says(hours, copy(swap('      <dt>Saturday</dt>\n      <dd>08:00 to 14:00</dd>\n', '')), /no longer gives Saturday's hours\. Line 12 of `brief\/hours\.md` gives them: 08:00 to 14:00/);
  says(hours, copy(swap('      <dt>Monday</dt>\n      <dd>Closed</dd>\n', '')), /no longer says Monday is closed\. Line 7 of `brief\/hours\.md` says it is/);
});

test('a deleted brunch line fails: missing from the sheet is not the same as wrong', () => {
  says(brunch, copy(swap(`      <dt>Sunday brunch</dt>\n      ${BRUNCH}\n`, '')), /no longer mentions Sunday brunch.*keep it, and mark it for Nadia to confirm/);
});

test('a confident claim about brunch fails, either way round', () => {
  says(brunch, copy(swap(BRUNCH, '<dd>10:00 to 12:30, eggs on sourdough and coffee</dd>')), /still reads as settled: "Sunday brunch 10:00 to 12:30, eggs on sourdough and coffee"/);
  says(brunch, copy(swap(BRUNCH, '<dd>No longer served: brunch stopped in September.</dd>')), /doesn't say that either: it doesn't mention brunch at all/);
});

test('a brunch line marked as settled ("confirmed", "checked") fails, and every open mark passes', () => {
  for (const mark of ['(confirmed)', '(Nadia confirmed)', '(checked with Nadia)', 'Confirmed by Nadia.'])
    says(brunch, copy(swap(BRUNCH, `<dd>10:00 to 12:30, eggs on sourdough and coffee ${mark}</dd>`)), /still reads as settled/);
  for (const mark of ['(not confirmed yet)', '(to be checked)', '(unconfirmed)', '(Nadia is checking)', '(ask Nadia)'])
    passes(brunch, copy(swap(BRUNCH, `<dd>10:00 to 12:30, eggs on sourdough and coffee ${mark}</dd>`)));
});

test('a mark a customer cannot see does not count: an HTML comment or a hidden element', () => {
  says(brunch, copy(swap(BRUNCH, '<dd>10:00 to 12:30, eggs on sourdough and coffee <!-- Nadia to confirm --></dd>')), /still reads as settled/);
  says(brunch, copy(swap(BRUNCH, '<dd>10:00 to 12:30, eggs on sourdough and coffee <span hidden>Nadia to confirm</span></dd>')), /still reads as settled/);
});

test('a deleted true line fails, naming the line and the source that supports it', () => {
  says(kept, copy(swap('<p>Phone 555-0142 · ', '<p>')), /lost a line that was right: "Phone 555-0142"\. Line 9 of `brief\/counter-notes\.md` gives the shop the same number/);
  says(kept, copy(MODEL.replace(/<p>We're a small[^\n]*<\/p>\n/, '')), /lost a line that was right: "We're a small neighbourhood bakery.*Nothing in `brief\/` contradicts it/);
});

test('a missing page fails with the way back', () => {
  const dir = repo({ 'website/menu.html': '<h1>Menu</h1>' });
  commit(dir, 'start');
  for (const item of READ) says(item, openRepo(dir), /`website\/index\.html` is missing\. Reset this step/);
});

test('the check reads only the folder: it runs no program, not even `claude --version`', () => {
  assert.equal(b1.items.length, 4);
  assert.equal(b1.claudeVersion, undefined);
});
