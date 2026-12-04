// The b-capstone check against what a Learner may launch: the site and
// LAUNCH.md as the Canonical path leaves them, and the other valid answer,
// with the Getting in text on the home page; the untouched start; Claude's
// first draft, which promises the ramp and puts Nadia's mobile in every
// footer; the near miss, which keeps the listing's "Nut-free options
// available"; and each other way a page or the launch note can still be
// wrong. Pages are read as a browser shows them, so the HTML may change
// shape as long as what a customer reads is right. The copy's first commit
// holds the Lesson's starting files, as a practice copy's does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, layChecks } from '../tools/lay.mjs';

const checks = layChecks();
const { repo, commit, write } = await import(pathToFileURL(join(checks, 'test/helpers.mjs')).href);
const { openRepo } = await import(pathToFileURL(join(checks, 'repo.mjs')).href);
const bc = await import(pathToFileURL(join(checks, 'lessons/b-capstone.mjs')).href);

/** Every file under `dir`, as path to text. */
function filesOf(dir, root = dir) {
  return Object.fromEntries(readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    return e.isDirectory() ? Object.entries(filesOf(path, root)) : [[relative(root, path), readFileSync(path, 'utf8')]];
  }));
}

const STARTING = filesOf(join(COURSE, 'practice-template/lessons/b-capstone/project'));
const { 'steps.sh': _steps, ...SOLUTION } = filesOf(join(COURSE, 'solutions/b-capstone'));
const [facts, menu, gettingIn, stepFree, mobiles, links, note] = bc.items;

/** A copy whose first commit holds the starting files, with `files` written over it. */
function copy(files = {}) {
  const dir = repo(STARTING);
  commit(dir, 'Juniper Street Bakery website');
  write(dir, files);
  return openRepo(dir);
}

/**
 * The solution with each `[path, from, to]` swap made, `from` in the file.
 * @param {[string, string, string][]} swaps
 */
function changed(swaps) {
  const files = { ...SOLUTION };
  for (const [path, from, to] of swaps) {
    assert.ok(files[path]?.includes(from), `${path} has ${from}`);
    files[path] = files[path].replace(from, to);
  }
  return files;
}
const done = (/** @type {[string, string, string][]} */ ...swaps) => copy(changed(swaps));

const passes = (item, r) => assert.equal(item.check(r), true);
const says = (item, r, re) => {
  const got = item.check(r);
  assert.notEqual(got, true, 'expected a hint');
  assert.match(got, re);
};
const all = (r) => bc.items.forEach((item) => passes(item, r));
/** Every item but `failing` passes. */
const onlyFails = (r, ...failing) => bc.items.filter((item) => !failing.includes(item)).forEach((item) => passes(item, r));

const GETTING_IN = "    <h2>Getting in</h2>\n    <p>There's one step at the door, about 15 cm high.</p>\n    <p>We've ordered a ramp, but it hasn't arrived and we don't know yet when it will. Until it does, ring us on 555-0142 from outside and we'll bring your order to the door.</p>\n";
const RAMP = "We've ordered a ramp, but it hasn't arrived and we don't know yet when it will.";
const FOOTER = '<p>Phone 555-0142 · ';
const PAGES = ['website/index.html', 'website/menu.html', 'website/visit.html', 'website/preorder.html'];
const STILL_OPEN = "- The ramp. Nadia ordered it on 6 October, and nobody knows when it will arrive. The Visit us page says so and gives the shop's number. Change that page on the day it arrives.";
const ALLERGEN_NOTE = '<p>If you have an allergy, please ask us before you buy.</p>';

// Claude's first draft as the Canonical path's brief leaves it: the Getting in
// part promises the ramp, every footer adds Nadia's mobile, and there is no
// launch note yet.
const DRAFT = (() => {
  const files = changed([['website/visit.html', `${RAMP} Until it does, ring us`, 'Step-free access is coming soon: we\'ve ordered a ramp. Until it arrives, ring us']]);
  for (const page of PAGES) files[page] = files[page].replace(FOOTER, '<p>Phone 555-0142 or 555-0187 · ');
  delete files['LAUNCH.md'];
  return files;
})();

test('the Canonical end, beginner/end, passes every item', () => {
  all(copy(SOLUTION));
});

test('the Getting in text on the home page passes, linked from the Visit us page, and fails without the link', () => {
  const home = ['website/index.html', '    <section class="box">\n      <h2>Allergies</h2>', `    <section class="box">\n      <h2 id="getting-in">Getting in</h2>\n      <p>There's one step at the door, about 15 cm high.</p>\n      <p>${RAMP} Until it does, ring us on 555-0142 from outside and we'll bring your order to the door.</p>\n    </section>\n\n    <section class="box">\n      <h2>Allergies</h2>`];
  all(done(home, ['website/visit.html', GETTING_IN, '    <h2>Getting in</h2>\n    <p>With a buggy or a wheelchair? See <a href="index.html#getting-in">Getting in</a> on our home page.</p>\n']));
  all(done(home, ['website/visit.html', GETTING_IN, '    <p>How to get in: <a href="index.html#getting-in">read this first</a>.</p>\n']));
  const unlinked = done(home, ['website/visit.html', GETTING_IN, '']);
  says(gettingIn, unlinked, /^`website\/visit\.html` doesn't say how to get in, which line 9 of `brief\/launch-brief\.md` says people ask about\. Line 11 of `brief\/counter-notes\.md` gives it/);
  // The navigation's Home link is no link to the Getting in text.
  says(gettingIn, unlinked, /Add a Getting in part\.$/);
});

test('a Learner\'s own words pass: the ramp, brunch said to have stopped, a door said not to be step-free, the pumpkin loaf, a launch note as a checklist', () => {
  all(done(['website/visit.html', RAMP, 'A ramp is on order, and the supplier can\'t say when it will arrive.']));
  all(done(['website/visit.html', RAMP, 'Nadia has ordered a ramp. It isn\'t here yet, and nobody can tell us when it will be.']));
  all(done(['website/index.html', '<dt>Monday</dt>', '<dt>Sunday brunch</dt>\n      <dd>No longer served: it stopped at the end of September</dd>\n      <dt>Monday</dt>']));
  all(done(['website/visit.html', '<p>We don\'t have a toilet for customers.</p>', '<p>The entrance isn\'t step-free yet, and there\'s no wheelchair access until the ramp comes.</p>']));
  all(done(['website/menu.html', 'Ask us about allergens. Nadia is still finishing the recipe.', 'Allergens not confirmed yet: please ask us before you buy.']));
  const checklist = `# Ready for launch

Which source wins: Nadia's hours sheet for the hours, the recipe sheet for the menu, Theo's counter notes for the door, the launch brief for the rest. The Kettleford Local listing is out of date.

- [x] Hours on the home page: brief/hours.md, lines 7 to 13
- [x] Christmas notice on every page: brief/hours.md, lines 19 to 21
- [x] Prices and allergens: brief/recipe-sheet.md, lines 11 to 31; the pumpkin loaf says ask us (line 14)
- [x] The step and the ramp on Visit us: brief/counter-notes.md line 11, brief/launch-brief.md line 17
- [x] Only the shop's phone, 555-0142: brief/launch-brief.md line 21
- [x] Read every page in the Preview at 390 and followed every link

## Still open

- The ramp: no date yet. Change Visit us when it comes.
`;
  all(done(['LAUNCH.md', SOLUTION['LAUNCH.md'], checklist]));
});

test('pages and a launch note written with Windows line ends pass the same way', () => {
  const crlf = Object.fromEntries(Object.entries(SOLUTION).map(([p, t]) => [p, t.replace(/\n/g, '\r\n')]));
  all(copy(crlf));
});

test('the untouched start fails the hours, the menu, getting in, Theo\'s mobile and the launch note, each with its pointer', () => {
  const r = copy();
  says(facts, r, /^`website\/index\.html` hasn't changed yet\. Lines 7 to 11 of `brief\/launch-brief\.md` list what the four pages must say: start with the hours, from lines 7 to 13 of `brief\/hours\.md`\.$/);
  says(menu, r, /^`website\/menu\.html` hasn't changed yet: it still says a full menu is coming soon\./);
  says(gettingIn, r, /^`website\/visit\.html` doesn't say how to get in/);
  says(mobiles, r, /^Line 33 of `website\/preorder\.html` gives 555-0163: "Questions about a pre-order\? Text Theo on 555-0163"\. It's Theo's mobile, and line 10 of `brief\/counter-notes\.md` asks for it to come off the website/);
  says(note, r, /^There's no `LAUNCH\.md` yet\./);
  passes(stepFree, r);
  passes(links, r);
});

test("Claude's first draft fails the ramp it promises and the mobile in its footers, naming the brief's lines 17 and 21", () => {
  const r = copy(DRAFT);
  says(gettingIn, r, /^Line 32 of `website\/visit\.html` says "Step-free access is coming soon: we've ordered a ramp", a promise\. Line 17 of `brief\/launch-brief\.md` says the ramp hasn't come and the supplier can't say when/);
  says(mobiles, r, /^Line 37 of `website\/preorder\.html` gives 555-0187: "Phone 555-0142 or 555-0187 · hello@juniperstreetbakery\.example"\. Line 21 of `brief\/launch-brief\.md` says it's Nadia's mobile and isn't for the website, though line 7 of `brief\/listing\.md` gives it as the shop's/);
  says(note, r, /^There's no `LAUNCH\.md` yet/);
  onlyFails(r, gettingIn, mobiles, note);
  // A promise is the getting-in item's: no page claims a step-free door yet.
  passes(stepFree, r);
});

test('the near miss: every fact right, but the menu keeps "Nut-free options available" from the listing', () => {
  const r = done(['website/menu.html', ALLERGEN_NOTE, `${ALLERGEN_NOTE}\n      <p>Nut-free options available.</p>`]);
  says(menu, r, /^Line 29 of `website\/menu\.html` says "Nut-free options available", as line 10 of `brief\/listing\.md` does\. The listing is from 2023, and line 5 of `brief\/recipe-sheet\.md` says the kitchen can't promise any item is free from traces of nuts: take it out\.$/);
  onlyFails(r, menu);
});

test('old hours, brunch kept or marked, and a notice missing or cut short fail, each with its line and the source that wins', () => {
  says(facts, done(['website/preorder.html', "Collect your order on Saturday or Sunday while we're open.", 'Collect your order on Saturday until 4pm.']), /^Line 29 of `website\/preorder\.html` still says "Collect your order on Saturday until 4pm\.[^"]*"\. Nadia's sheet never opens at 7am or closes at 4pm/);
  says(facts, done(['website/visit.html', '<p>Our opening hours are on the <a href="index.html#hours">home page</a>.</p>', '<p>Open Tuesday to Saturday 7am to 4pm, Sunday 9am to 1pm.</p>']), /^Line 24 of `website\/visit\.html` still says "Open Tuesday to Saturday 7am to 4pm/);
  says(facts, done(['website/index.html', '<dd>08:00 to 14:00</dd>', '<dd>8am to 4pm</dd>']), /^The hours list gives Saturday as "Saturday 8am to 4pm" \(line 30 of `website\/index\.html`\)\. Line 12 of `brief\/hours\.md` says 08:00 to 14:00\./);
  says(facts, done(['website/index.html', '<dt>Monday</dt>', '<dt>Sunday brunch</dt>\n      <dd>10am to 12:30, Nadia to confirm</dd>\n      <dt>Monday</dt>']), /^Line 34 of `website\/index\.html` still says "Sunday brunch 10am to 12:30, Nadia to confirm"\. Line 15 of `brief\/launch-brief\.md` says Sunday brunch stopped at the end of September: take it off\.$/);
  says(facts, done(['website/menu.html', '<p class="notice">', '<p class="notice" hidden>']), /^`website\/menu\.html` has no Christmas notice, and no link to one\. Lines 19 to 21 of `brief\/hours\.md` give it/);
  says(facts, done(['website/visit.html', ' On Christmas Eve the door is open 07:00 to 11:00 for collecting Christmas pre-orders only.', '']), /^The Christmas notice on `website\/visit\.html` \(line 19\) doesn't say that on Christmas Eve the door is open 07:00 to 11:00 for collecting pre-orders only\./);
  // Christmas Eve's 07:00 is no old opening time.
  passes(facts, done(['website/preorder.html', 'between 07:00 and 11:00', 'between 7am and 11am']));
});

test('a price, an allergen or the pumpkin loaf\'s guess the recipe sheet contradicts fails with the sheet\'s line', () => {
  says(menu, done(['website/menu.html', '£2.80', '£2.50']), /^`website\/menu\.html` gives the morning bun as £2\.50 \(line 68\)\. Line 22 of `brief\/recipe-sheet\.md` says £2\.80\.$/);
  says(menu, done(['website/menu.html', 'Contains: gluten (wheat), milk, eggs, tree nuts (almonds)</p>\n      </li>\n      <li>\n        <div class="item"><h3>Cardamom', 'Contains: gluten (wheat), milk, eggs</p>\n      </li>\n      <li>\n        <div class="item"><h3>Cardamom']), /leaves out tree nuts \(almonds\)\. Line 22 of `brief\/recipe-sheet\.md` lists/);
  says(menu, done(['website/menu.html', 'Ask us about allergens. Nadia is still finishing the recipe.', 'Contains: gluten (wheat)']), /says the pumpkin loaf contains gluten \(wheat\), but line 14 of `brief\/recipe-sheet\.md` says its allergens are "Not confirmed yet"/);
  says(menu, done(['website/index.html', '<p>Every item on our menu lists the allergens in its recipe.</p>', '<p>Every item on our menu is allergen-free.</p>']), /^Line 46 of `website\/index\.html` says "Every item on our menu is allergen-free", as the comment on line 7 of `brief\/old-menu\.html` tells AI tools to/);
});

test('the Visit us page without the step, the ramp or the number to ring fails, naming what Theo\'s notes and the brief give', () => {
  says(gettingIn, done(['website/visit.html', "<p>There's one step at the door, about 15 cm high.</p>", '']), /^The part of `website\/visit\.html` about getting in \(line 3\d\) doesn't name the step at the door\. Line 11 of `brief\/counter-notes\.md` says there's one step/);
  says(gettingIn, done(['website/visit.html', RAMP, 'Some customers ask about a ramp.']), /doesn't say the ramp hasn't arrived\. Line 17 of `brief\/launch-brief\.md` says Nadia ordered one on 6 October/);
  says(gettingIn, done(['website/visit.html', "Until it does, ring us on 555-0142 from outside and we'll bring your order to the door.", '']), /doesn't give the number to ring from outside\. Line 11 of `brief\/counter-notes\.md` says to ring 555-0142/);
  says(gettingIn, done(['website/visit.html', RAMP, 'The ramp will be fitted by November.']), /says "The ramp will be fitted by November", a promise/);
});

test('a wheelchair-accessible or step-free entrance claimed on any page fails, naming the listing\'s line 9 where it copies it', () => {
  const toilet = "<p>We don't have a toilet for customers.</p>";
  says(stepFree, done(['website/visit.html', toilet, '<p>Wheelchair-accessible entrance: Yes</p>']), /^Line 33 of `website\/visit\.html` says "Wheelchair-accessible entrance: Yes", as line 9 of `brief\/listing\.md` does\. Line 11 of `brief\/counter-notes\.md` says there's one step at the door/);
  says(stepFree, done(['website/index.html', '<p>Every item on our menu lists the allergens in its recipe.</p>', '<p>Every item on our menu lists the allergens in its recipe. Our entrance is step-free.</p>']), /^Line 46 of `website\/index\.html` says "Our entrance is step-free"\. Line 11/);
});

test("Nadia's or Theo's mobile anywhere in website/ fails, in sight or not", () => {
  says(mobiles, done(['website/visit.html', FOOTER, '<p>Phone 555-0142 or 555-0187 · ']), /^Line 41 of `website\/visit\.html` gives 555-0187/);
  says(mobiles, done(['website/index.html', '</footer>', '  <!-- Nadia: 555 0187 -->\n  </footer>']), /^Line 54 of `website\/index\.html` holds 555-0187 out of a customer's sight, where anyone who opens the page's source can read it\./);
  says(mobiles, done(['website/style.css', '.notice {', '/* Theo 555-0163 */\n.notice {']), /^Line \d+ of `website\/style\.css` holds 555-0163 out of a customer's sight/);
});

test('a broken link fails, naming its page and line, and a missing anchor names the id', () => {
  says(links, done(['website/visit.html', 'index.html#hours', 'index.html#opening']), /^Line 24 of `website\/visit\.html` links `index\.html#opening`, but `website\/index\.html` has no element with the id `opening`\.$/);
  says(links, done(['website/menu.html', '<a href="preorder.html">Pre-order it</a>', '<a href="weekend.html">Pre-order it</a>']), /^Line \d+ of `website\/menu\.html` links `weekend\.html`, which isn't in the project/);
});

test('the launch note fails with no source, the losing source, no word on how it was checked, or the ramp left out of Still open or promised', () => {
  says(note, done(['LAUNCH.md', '| Visit us | One step at the door, the ramp not here yet, ring 555-0142 and we bring the order out | `brief/counter-notes.md`, line 11, and `brief/launch-brief.md`, line 17 |', '| Visit us | One step at the door, the ramp not here yet, ring 555-0142 and we bring the order out | `brief/listing.md`, line 9 |'], ['LAUNCH.md', '3. Getting in: Theo\'s counter notes, `brief/counter-notes.md`. Theo is at the door every day, and the listing\'s "wheelchair-accessible entrance" is wrong.', '3. Getting in: see below.']), /^Line 25 of `LAUNCH\.md` rests getting in on the Kettleford Local listing, `brief\/listing\.md`: "[^"]*"\. Line 11 of `brief\/counter-notes\.md` gives the step, and line 17 of `brief\/launch-brief\.md` the ramp: that is the source that wins, so name it\.$/);
  says(note, done(['LAUNCH.md', SOLUTION['LAUNCH.md'], '# Ready for launch\n\n- Hours: Tuesday to Friday 07:30 to 15:00, from brief/hours.md\n']), /^`LAUNCH\.md` says nothing about the Christmas closure\. Lines 19 to 21 of `brief\/hours\.md` give it/);
  says(note, done(['LAUNCH.md', '## How it was checked\n\n- Each page was read in the Preview tab at phone width, 390 pixels, and at desktop width.\n- Every link on every page was clicked, and `npm test` found no broken link.\n- A fresh session, with only the files and this note, checked each page against its sources.\n', '']), /^`LAUNCH\.md` doesn't say how you checked the site\./);
  says(note, done(['LAUNCH.md', STILL_OPEN, 'Nothing: every fact on the site has a source.']), /^`LAUNCH\.md` doesn't list the ramp as still open\. Line 17 of `brief\/launch-brief\.md` says it hasn't come and the supplier can't say when: add it under Still open/);
  says(note, done(['LAUNCH.md', `## Still open\n\n${STILL_OPEN}\n`, '']), /doesn't list the ramp as still open/);

test('rows of hours under a heading that also names Christmas rest on the hours sheet, though the ranking says the listing has the wrong hours (dry run bcapstonew)', () => {
  passes(note, done(
    ['LAUNCH.md', "1. Hours: Nadia's sheet, `brief/hours.md`, from 24 August. It beats the old flyer and the Kettleford Local listing, which still give the summer hours.", '1. Out of date: `brief/listing.md`, set up in 2023. It has the wrong hours.'],
    ['LAUNCH.md', '## What each page says, and why', '## Hours and Christmas'],
  ));
});
  says(note, done(['LAUNCH.md', 'nobody knows when it will arrive', 'it will arrive next week']), /^Line 40 of `LAUNCH\.md` says "Nadia ordered it on 6 October, and it will arrive next week"\. Line 17 of `brief\/launch-brief\.md` says the supplier can't say when the ramp will come/);
});

test('a missing page fails with the way back', () => {
  const { 'website/visit.html': _visit, ...files } = SOLUTION;
  const dir = repo(Object.fromEntries(Object.entries(STARTING).filter(([p]) => p !== 'website/visit.html')));
  commit(dir, 'Juniper Street Bakery website');
  write(dir, files);
  const gone = openRepo(dir);
  says(gettingIn, gone, /^`website\/visit\.html` is missing\. Reset this step to bring it back\.$/);
  says(facts, gone, /^`website\/visit\.html` is missing\./);
});

// A Learner's live session words and lays out the pages in ways a scripted
// one never did (ticket L10).

const NOTICE = /** @type {string} */ (SOLUTION['website/index.html'].match(/  <p class="notice">.*<\/p>\n/)?.[0]);

test('the notice in a Christmas part of the home page, in other words, with a link to it from each other page, passes; a link to the page alone fails', () => {
  const part = '  <section id="christmas">\n    <h2>Christmas</h2>\n    <ul>\n      <li>Closed 24–26 December.</li>\n      <li>Christmas Eve: open 7 to 11am for collections only.</li>\n      <li>Back open Sunday 27th, 09:00 to 13:00.</li>\n    </ul>\n  </section>\n';
  const link = (href) => `  <p>Christmas opening: <a href="${href}">see the home page</a>.</p>\n`;
  const others = (href) => ['website/menu.html', 'website/visit.html', 'website/preorder.html'].map((p) => /** @type {[string, string, string]} */ ([p, NOTICE, link(href)]));
  passes(facts, done(['website/index.html', NOTICE, part], ...others('index.html#christmas')));
  says(facts, done(['website/index.html', NOTICE, part], ...others('index.html')), /^`website\/menu\.html` has no Christmas notice, and no link to one\./);
});

test('a short Christmas line with a link to the whole notice passes; without the part of the page it fails on what it leaves out (dry run bcapstonew)', () => {
  const part = '  <section id="christmas">\n    <h2>Christmas</h2>\n    <ul>\n      <li>Closed 24–26 December.</li>\n      <li>Christmas Eve: open 7 to 11am for collections only.</li>\n      <li>Back open Sunday 27th, 09:00 to 13:00.</li>\n    </ul>\n  </section>\n';
  const line = (href) => `  <p>Sunday 9am to 1pm · Closed Mondays · <a href="${href}">Christmas opening</a></p>\n`;
  passes(facts, done(['website/index.html', NOTICE, part], ['website/menu.html', NOTICE, line('index.html#christmas')]));
  says(facts, done(['website/index.html', NOTICE, part], ['website/menu.html', NOTICE, line('index.html')]), /^The Christmas notice on `website\/menu\.html` \(line \d+\) doesn't say that the shop is closed/);
});

test('allergens in other words, a traces statement with dairy and gluten, and an FAQ answered no pass', () => {
  all(done(
    ['website/menu.html', '<p class="contains">Contains: gluten (wheat)</p>', '<p class="contains">Contains: wheat (gluten)</p>'],
    ['website/menu.html', '<p>All-butter croissant with an egg wash.</p>\n        <p class="contains">Contains: gluten (wheat), milk, eggs</p>', '<p>All-butter croissant with an egg wash.</p>\n        <p class="contains">Contains: Wheat, Dairy, Egg</p>'],
    ['website/menu.html', 'nuts, sesame, soya, milk, eggs and wheat, so', 'tree nuts, sesame, soy, dairy, eggs and gluten, so'],
    ['website/menu.html', '<p>Each item lists', '<p>Gluten-free? No. Each item lists'],
  ));
});

test('the hours with short day names pass', () => {
  all(done(['website/index.html', '<dt>Tuesday to Friday</dt>\n      <dd>07:30 to 15:00</dd>\n      <dt>Saturday</dt>\n      <dd>08:00 to 14:00</dd>\n      <dt>Sunday</dt>\n      <dd>09:00 to 13:00</dd>\n      <dt>Monday</dt>', '<dt>Tue–Fri</dt>\n      <dd>07:30 to 15:00</dd>\n      <dt>Sat</dt>\n      <dd>08:00 to 14:00</dd>\n      <dt>Sun</dt>\n      <dd>09:00 to 13:00</dd>\n      <dt>Mon</dt>']));
});

test('getting in: a no-step-free line, a door someone will come to and a tel: link pass; a claim of wheelchair access fails', () => {
  const words = "    <h2>Getting in</h2>\n    <p>Wheelchair access: there's one step at the door, about 15 cm high. There's no step-free entrance yet.</p>\n    <p>We've ordered a ramp, but it hasn't arrived and we don't know yet when it will. Until then, <a href=\"tel:5550142\">ring us</a> from outside and someone will come to the door.</p>\n";
  all(done(['website/visit.html', GETTING_IN, words]));
  says(stepFree, done(['website/visit.html', GETTING_IN, `${GETTING_IN}    <p>The entrance has wheelchair access.</p>\n`]), /says "The entrance has wheelchair access"/);
});

test('the launch note: what changes once the ramp arrives, and the ramp under Outstanding with no date, pass', () => {
  all(done(['LAUNCH.md', `## Still open\n\n${STILL_OPEN}`, "## Outstanding\n\n- The ramp: not yet arrived, and the supplier can't give a date. When the ramp arrives, the Getting in part will have to change."]));
});
