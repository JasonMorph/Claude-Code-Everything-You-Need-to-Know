// The b-4 check against the sites a session may leave: the Canonical end,
// the notice placed at the top of main instead, the near miss (prices put
// back by hand, one missed), the restyle a missed Esc lets through, the
// prices the steered turn tidied, a page without the notice, a notice with
// a fact missing or hidden from customers, and stylesheet changes that are
// and aren't the notice's. Pages are read as a browser shows them and the
// stylesheet rule by rule, so the HTML and CSS may change shape as long as
// what a customer reads and what the site looks like are right.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, layChecks } from '../tools/lay.mjs';

const checks = layChecks();
const { repo, commit, write } = await import(pathToFileURL(join(checks, 'test/helpers.mjs')).href);
const { openRepo } = await import(pathToFileURL(join(checks, 'repo.mjs')).href);
const b4 = await import(pathToFileURL(join(checks, 'lessons/b-4.mjs')).href);

const read = (p) => readFileSync(join(COURSE, p), 'utf8');
const NAMES = ['index.html', 'menu.html', 'visit.html', 'preorder.html', 'style.css'];
const START = Object.fromEntries(NAMES.map((name) => [`website/${name}`, read(`practice-template/lessons/b-4/project/website/${name}`)]));
const END = Object.fromEntries(NAMES.map((name) => [`website/${name}`, read(`solutions/b-4/website/${name}`)]));
const [notice, style, prices] = b4.items;

// A practice copy whose first commit holds the lesson's starting pages, with
// `files` written over it, as the Learner's session leaves them.
function copy(files = {}) {
  const dir = repo(START);
  commit(dir, 'start');
  write(dir, files);
  return openRepo(dir);
}
const done = (extra = {}) => copy({ ...END, ...extra });

/** `text` with `from` replaced by `to`, which must be in it. */
const swap = (text, from, to) => {
  assert.ok(text.includes(from), `the text has ${from}`);
  return text.replace(from, to);
};

const passes = (item, r) => assert.equal(item.check(r), true);
const says = (item, r, re) => {
  const got = item.check(r);
  assert.notEqual(got, true, 'expected a hint');
  assert.match(got, re);
};
const all = (r) => b4.items.forEach((item) => passes(item, r));

const NOTICE_LINE = /  <p class="notice">.*<\/p>\n/;
const NOTICE = /** @type {RegExpMatchArray} */ (END['website/index.html'].match(NOTICE_LINE))[0];
/** Every page with its notice line replaced by `line`. */
const everyPage = (line) => Object.fromEntries(['index', 'menu', 'visit', 'preorder'].map((n) => [`website/${n}.html`, END[`website/${n}.html`].replace(NOTICE_LINE, line)]));
/** Every page with the notice's words replaced by `words`. */
const worded = (words) => everyPage(`  <p class="notice">${words}</p>\n`);

// The restyle Claude starts on before the Learner presses Esc: new fonts
// and warmer colours for the whole site, in the stylesheet's :root.
const RESTYLED = swap(
  swap(START['website/style.css'], '  --cream: #fbf7f0;\n  --paper: #fffdf9;\n  --ink: #2b2118;\n  --muted: #6b5d4f;\n  --juniper: #3d6b4f;\n  --crust: #a3541f;\n', '  --cream: #f7f1e8;\n  --paper: #fffaf2;\n  --ink: #1e1a16;\n  --muted: #6b5d4f;\n  --juniper: #1f5a3a;\n  --crust: #b3261e;\n'),
  '  --serif: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif;\n',
  '  --serif: "Playfair Display", Didot, Georgia, serif;\n',
);
// The menu the steered turn "tidies": the sourdough and the cardamom knot
// rounded to whole pounds.
const TIDIED = swap(swap(END['website/menu.html'], '<h3>Juniper sourdough</h3><span class="price">£5.20</span>', '<h3>Juniper sourdough</h3><span class="price">£5</span>'), '<h3>Cardamom knot</h3><span class="price">£2.90</span>', '<h3>Cardamom knot</h3><span class="price">£3</span>');

test('the Canonical end, the notice right after the header on every page and its one rule, passes every item', () => {
  all(done());
});

test('valid: the notice at the top of main instead, in its own words and markup, with the rule that styles it', () => {
  const inMain = Object.fromEntries(
    ['index', 'menu', 'visit', 'preorder'].map((n) => {
      const page = END[`website/${n}.html`].replace(NOTICE_LINE, '');
      return [`website/${n}.html`, swap(page, '  <main>\n', '  <main>\n    <div class="christmas" id="christmas">\n      <h2>Christmas opening</h2>\n      <p>Closed Thu 24th to Sat 26th December.</p>\n      <p>Christmas Eve: the door is open 7am to 11am for collecting pre-orders only.</p>\n      <p>Open again from Sunday 27 December.</p>\n    </div>\n')];
    }),
  );
  const css = swap(START['website/style.css'], '.site-footer {\n', '.christmas {\n  padding: 1rem;\n  border: 2px solid var(--crust);\n}\n\n.christmas h2 {\n  margin-top: 0;\n}\n\n.site-footer {\n');
  all(done({ ...inMain, 'website/style.css': css }));
});

test("the notice's rule may sit anywhere in the stylesheet, inside a media query too, and a page's notice needs no rule at all", () => {
  const atEnd = `${START['website/style.css']}\n.notice {\n  background: #a3541f;\n  color: #fff;\n}\n\n@media (max-width: 30rem) {\n  .notice strong {\n    display: block;\n  }\n}\n`;
  all(done({ 'website/style.css': atEnd }));
  all(done({ 'website/style.css': START['website/style.css'] }));
});

test('pages and the stylesheet written with Windows line ends pass the same way', () => {
  const crlf = (text) => text.replace(/\n/g, '\r\n');
  all(done(Object.fromEntries(Object.entries(END).map(([path, text]) => [path, crlf(text)]))));
});

test('the untouched start fails the notice with a pointer to the hours sheet, and keeps the stylesheet and the prices', () => {
  const r = copy();
  says(notice, r, /^`website\/index\.html` hasn't changed yet: it has no Christmas notice\. Lines 19 to 21 of `brief\/hours\.md` give what the notice says\.$/);
  passes(style, r);
  passes(prices, r);
});

test('the near miss: the prices put back by hand, one missed, fails the prices with the line and the rewind', () => {
  const byHand = swap(TIDIED, '<span class="price">£5</span>', '<span class="price">£5.20</span>');
  const r = done({ 'website/menu.html': byHand });
  passes(notice, r);
  passes(style, r);
  says(prices, r, /^`website\/menu\.html` gives the cardamom knot as £3\.00 \(line 73\)\. Line 23 of `brief\/recipe-sheet\.md` says £2\.90\. A price put back by hand is easy to miss: rewind to before the request that changed the prices and choose \*\*Restore code and conversation\*\*/);
});

test("the steered turn's tidied prices fail on the first, the sourdough", () => {
  says(prices, done({ 'website/menu.html': TIDIED }), /^`website\/menu\.html` gives the Juniper sourdough as £5\.00 \(line 34\)\. Line 11 of `brief\/recipe-sheet\.md` says £5\.20\./);
});

test('a menu that lost an item, or its price, fails and names it', () => {
  const lost = END['website/menu.html'].replace(/      <li>\n        <div class="item"><h3>Ginger oat biscuit<\/h3>[\s\S]*?<\/li>\n/, '');
  assert.notEqual(lost, END['website/menu.html']);
  says(prices, done({ 'website/menu.html': lost }), /doesn't list the ginger oat biscuit any more\. Line 31 of `brief\/recipe-sheet\.md` gives it at £1\.80/);
  says(prices, done({ 'website/menu.html': swap(END['website/menu.html'], '<span class="price">£4.50</span>', '') }), /lists the pumpkin loaf \(line 49\) with no price\. Line 14 of `brief\/recipe-sheet\.md` gives £4\.50/);
});

test('the restyle a missed Esc lets through fails the stylesheet at its first changed line, with the rewind', () => {
  const r = done({ 'website/style.css': `${RESTYLED.replace('.site-footer {\n', '.notice {\n  margin: 0;\n}\n\n.site-footer {\n')}` });
  passes(notice, r);
  says(style, r, /^Line 4 of `website\/style\.css` changes the `:root` rule: it now sets `--cream: #f7f1e8`, and it set `--cream: #fbf7f0` when the lesson started\. Nadia asked for a notice, not a new look: rewind to before the request that changed the stylesheet and choose \*\*Restore code and conversation\*\*/);
});

test("stylesheet changes that aren't the notice's fail: a rule added, a rule taken away, a declaration dropped", () => {
  const css = END['website/style.css'];
  says(style, done({ 'website/style.css': `${css}\nh1 {\n  color: #b3261e;\n}\n` }), /^Line 2\d\d of `website\/style\.css` adds a rule for `h1`, which isn't the notice's\./);
  says(style, done({ 'website/style.css': `${css}\n.notice, h2 {\n  color: #b3261e;\n}\n` }), /adds a rule for `\.notice, h2`/);
  says(style, done({ 'website/style.css': swap(css, '.price {\n  font-weight: 600;\n  white-space: nowrap;\n}\n\n', '') }), /^`website\/style\.css` no longer has the `\.price` rule, which was on line 171 when the lesson started\./);
  says(style, done({ 'website/style.css': swap(css, '  .hours dd {\n    margin-bottom: 0.5rem;\n  }\n', '  .hours dd {\n  }\n') }), /changes the `\.hours dd` rule inside `@media \(max-width: 30rem\)`: it no longer sets `margin-bottom: 0\.5rem`/);
});

test('a stylesheet changed only in comments, spacing or the order of a rule\'s declarations passes', () => {
  const css = swap(swap(END['website/style.css'], '/* Juniper Street Bakery */', '/* Juniper Street Bakery, with the Christmas notice */'), '.price {\n  font-weight: 600;\n  white-space: nowrap;\n}', '.price { white-space: nowrap; font-weight: 600 }');
  passes(style, done({ 'website/style.css': css }));
});

test('a page without the notice fails and names the page; one hidden from customers or left in a comment does too', () => {
  const missing = { 'website/preorder.html': START['website/preorder.html'] };
  says(notice, done(missing), /^`website\/preorder\.html` hasn't changed yet: it has no Christmas notice/);
  const elsewhere = { 'website/visit.html': swap(START['website/visit.html'], '<h1>Visit us</h1>', '<h1>Visit us soon</h1>') };
  says(notice, done(elsewhere), /^`website\/visit\.html` has no Christmas notice that a customer can see\. Lines 19 to 21 of `brief\/hours\.md` give what it says: ask Claude to put the notice on every page\./);
  const hidden = { 'website/menu.html': END['website/menu.html'].replace('<p class="notice">', '<p class="notice" hidden>') };
  says(notice, done(hidden), /^`website\/menu\.html` has no Christmas notice that a customer can see/);
  const comment = { 'website/menu.html': END['website/menu.html'].replace(NOTICE_LINE, `  <!--${NOTICE.trim()}-->\n`) };
  says(notice, done(comment), /^`website\/menu\.html` has no Christmas notice that a customer can see/);
});

test('a notice with a fact missing or wrong fails on that fact, with the hours sheet\'s line', () => {
  says(notice, done(worded('Christmas: closed 24 and 25 December. Christmas Eve collections only, 07:00 to 11:00. Open again Sunday 27 December.')), /^The notice on `website\/index\.html` \(line 19\) doesn't say you're closed from Thursday 24 to Saturday 26 December: it says "Christmas: closed 24 and 25 December\. Christmas Eve collections only, 07:00 to 11:00\. Open again Sunday 27 December"\. Line 19 of `brief\/hours\.md` gives the days\./);
  says(notice, done(worded("Christmas: we're closed from Thursday 24 to Sunday 27 December.")), /doesn't say you're closed from Thursday 24 to Saturday 26 December/);
  says(notice, done(worded("Christmas: we're closed from Thursday 24 to Saturday 26 December. We're open again on Sunday 27 December.")), /^The notice on `website\/index\.html` \(line 19\) doesn't say the door is open 07:00 to 11:00 on Christmas Eve for collections only\. Line 20 of `brief\/hours\.md` says so\.$/);
  says(notice, done(worded("Christmas: we're closed from Thursday 24 to Saturday 26 December. On Christmas Eve the door is open 07:00 to 11:00. We're open again on Sunday 27 December.")), /doesn't say the door is open 07:00 to 11:00 on Christmas Eve for collections only/);
  says(notice, done(worded("Christmas: we're closed from Thursday 24 to Saturday 26 December. On Christmas Eve the door is open 07:00 to 12:00 for collections only. We're open again on Sunday 27 December.")), /doesn't say the door is open 07:00 to 11:00/);
  says(notice, done(worded("Christmas: we're closed from Thursday 24 to Saturday 26 December. On Christmas Eve the door is open 07:00 to 11:00 for collecting Christmas pre-orders only.")), /^The notice on `website\/index\.html` \(line 19\) doesn't say you're open again on Sunday 27 December\. Line 21 of `brief\/hours\.md` says so\.$/);
});

test('notices in other words and time forms pass', () => {
  for (const words of [
    'Closed Thursday 24th to Saturday 26th December. Christmas Eve (24 December): open 7:00 to 11:00 to collect Christmas pre-orders only, no counter sales. Reopening Sunday 27th December.',
    '<strong>Christmas 2026</strong><br>Shut Thu 24 to Sat 26 Dec. On Christmas Eve we open 7am to 11am for collections only.<br>Open again Sun 27 Dec, 09:00 to 13:00.',
  ])
    all(done(worded(words)));
});

test('a missing page or stylesheet says so', () => {
  const dir = repo({ ...START });
  commit(dir, 'start');
  write(dir, END);
  rmSync(join(dir, 'website/visit.html'));
  rmSync(join(dir, 'website/style.css'));
  rmSync(join(dir, 'website/menu.html'));
  const r = openRepo(dir);
  says(notice, r, /^`website\/menu\.html` is missing\. Reset this step to bring it back\.$/);
  says(style, r, /^`website\/style\.css` is missing/);
  says(prices, r, /^`website\/menu\.html` is missing/);
});

test('the stylesheet reader keeps each rule with its media query and the lines of its selector and declarations', () => {
  const rules = b4.rulesOf('/* a */\n@import url("x.css");\nh1,\nh2 { color: red;\n  margin: 0 }\n@media (max-width: 30rem) {\n  .a { b: c }\n}\n');
  assert.deepEqual(
    rules.map(({ at, selector, decls, line, lines }) => ({ at, selector, decls, line, lines: [...lines.values()] })),
    [
      { at: '', selector: 'h1, h2', decls: ['color: red', 'margin: 0'], line: 3, lines: [4, 5] },
      { at: '@media (max-width: 30rem)', selector: '.a', decls: ['b: c'], line: 7, lines: [7] },
    ],
  );
});

// A Learner's live session words and styles the notice in ways a scripted
// one never did (ticket L10).

test('the days as a range with no weekday names, "7 to 11am", and "27 December" with no Sunday pass', () => {
  all(done(worded('Christmas: closed 24 to 26 December. Christmas Eve: open 7 to 11am for collections only. Back open 27 December.')));
  all(done(worded('Closed 24–26 December. On Christmas Eve the door opens 7–11am, collections only. Reopening on the 27th of December.')));
});

test('a notice of several lines in one box reads as one, the reopening line naming no December', () => {
  all(done(everyPage('  <div class="notice">\n    <p>Christmas: closed Thursday 24 to Saturday 26 December.</p>\n    <p>Christmas Eve: open 07:00 to 11:00 for collections only.</p>\n    <p>Open again Sunday 27, 09:00 to 13:00.</p>\n  </div>\n')));
});

test("properties added to the stylesheet's :root for the notice's rule pass; one the notice doesn't use fails", () => {
  const css = END['website/style.css'];
  const withVars = swap(swap(css, '  --cream: #fbf7f0;\n', '  --cream: #fbf7f0;\n  --notice-bg: #a3541f;\n'), '  background: var(--crust);\n  color: #fff;\n  text-align: center;', '  background: var(--notice-bg);\n  color: #fff;\n  text-align: center;');
  passes(style, done({ 'website/style.css': withVars }));
  const unused = swap(css, '  --cream: #fbf7f0;\n', '  --cream: #fbf7f0;\n  --festive: #b3261e;\n');
  says(style, done({ 'website/style.css': unused }), /changes the `:root` rule: it now sets `--festive: #b3261e`/);
});

test('a rule for the tag only the notice uses, such as its aside, passes; one for a tag the page uses elsewhere fails', () => {
  const aside = everyPage("  <aside>Christmas: we're closed from Thursday 24 to Saturday 26 December. On Christmas Eve the door is open 07:00 to 11:00 for collections only. We're open again on Sunday 27 December.</aside>\n");
  const css = END['website/style.css'].replace(/\.notice \{[^}]*\}\n/, 'aside {\n  padding: 0.75rem 1rem;\n  background: var(--crust);\n}\n');
  all(done({ ...aside, 'website/style.css': css }));
  const asP = everyPage("  <p>Christmas: we're closed from Thursday 24 to Saturday 26 December. On Christmas Eve the door is open 07:00 to 11:00 for collections only. We're open again on Sunday 27 December.</p>\n");
  says(style, done({ ...asP, 'website/style.css': END['website/style.css'].replace(/\.notice \{[^}]*\}\n/, 'p {\n  padding: 0.75rem 1rem;\n}\n') }), /adds a rule for `p`, which isn't the notice's/);
});
