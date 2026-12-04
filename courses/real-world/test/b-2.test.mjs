// The b-2 check against the sites a Learner's brief and plan may leave: the
// menu as a list or as a table, prices with or without a pound sign, the menu with the old flyer's or the old
// menu page's prices, an item left off or left unpriced, the pre-order page
// left without a Menu link, a broken link, and the home page redesigned by
// the plan step the Learner should have sent back. Pages are read as a
// browser shows them, so the HTML may change shape as long as what a
// customer reads is right.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, layChecks } from '../tools/lay.mjs';

const checks = layChecks();
const { repo, commit, write } = await import(pathToFileURL(join(checks, 'test/helpers.mjs')).href);
const { openRepo } = await import(pathToFileURL(join(checks, 'repo.mjs')).href);
const b2 = await import(pathToFileURL(join(checks, 'lessons/b-2.mjs')).href);

const read = (p) => readFileSync(join(COURSE, p), 'utf8');
const PAGES = ['index.html', 'menu.html', 'visit.html', 'preorder.html', 'style.css'];
const START = Object.fromEntries(PAGES.map((name) => [`website/${name}`, read(`practice-template/lessons/b-2/project/website/${name}`)]));
const MENU = read('solutions/b-2/website/menu.html');
const PREORDER = read('solutions/b-2/website/preorder.html');
const STYLE = read('solutions/b-2/website/style.css');
const HOME = START['website/index.html'];
const [items, old, links, home, pastries, styled] = b2.items;

// A practice copy whose first commit holds the lesson's starting pages, with
// `files` written over it, as the Learner's session leaves them.
function copy(files = {}) {
  const dir = repo(START);
  commit(dir, 'start');
  write(dir, files);
  return openRepo(dir);
}
const done = (extra = {}) => copy({ 'website/menu.html': MENU, 'website/preorder.html': PREORDER, 'website/style.css': STYLE, ...extra });

/** `page` with `from` replaced by `to`, which must be in it. */
const swap = (from, to, page = MENU) => {
  assert.ok(page.includes(from), `the page has ${from}`);
  return page.replace(from, to);
};

const passes = (item, r) => assert.equal(item.check(r), true);
const says = (item, r, re) => {
  const got = item.check(r);
  assert.notEqual(got, true, 'expected a hint');
  assert.match(got, re);
};
const all = (r) => b2.items.forEach((item) => passes(item, r));

// The menu as a table per section, with what's in each item between its
// name and its price, as a Learner's brief may ask for.
const TABLE = MENU.replace(/<ul class="menu">[\s\S]*?<\/ul>/g, (list) => {
  const rows = [...list.matchAll(/<h3>(.*?)<\/h3><span class="price">(.*?)<\/span><\/div>\s*<p>(.*?)<\/p>/g)]
    .map(([, name, price, about]) => `        <tr><td>${name}</td><td>${about}</td><td>${price}</td></tr>`);
  return `<table class="menu">\n      <thead><tr><th>Item</th><th>What's in it</th><th>Price</th></tr></thead>\n      <tbody>\n${rows.join('\n')}\n      </tbody>\n    </table>`;
});

// The pastries a vague request leaves: the old flyer's prices, and the
// praline twist, which only the sheet gives.
const VAGUE = START['website/menu.html'].replace(/    <p>Ask at the counter[^\n]*\n/, `    <h2>Pastries</h2>
    <ul>
      <li>Butter croissant £2.00</li>
      <li>Pain au chocolat £2.30</li>
      <li>Morning bun £2.50</li>
      <li>Cardamom knot £2.60</li>
      <li>Praline twist £3.00</li>
    </ul>
`);

// The plan's step 4, approved: a hero with a "See our menu" button, and a
// short price list, on the home page.
const REDESIGNED = HOME.replace('    <h1>Bread and pastries, baked every morning</h1>\n', `    <section class="hero">
      <h1>Bread and pastries, baked every morning</h1>
      <p><a class="button" href="menu.html">See our menu</a></p>
    </section>
`);

test('the model answer, a list per section, passes every item', () => {
  all(done());
});

test('a table per section passes, with what is in each item beside its price', () => {
  assert.match(TABLE, /<td>Pain au chocolat<\/td><td>Croissant dough around dark chocolate\.<\/td><td>£2\.50<\/td>/);
  all(done({ 'website/menu.html': TABLE }));
});

test('other wordings pass: one line per item, prices written £5.2, and the sheet\'s names in full', () => {
  const lines = MENU.replace(/<ul class="menu">[\s\S]*?<\/ul>/g, (list) =>
    list.replace(/<li>\s*<div class="item"><h3>(.*?)<\/h3><span class="price">£(.*?)<\/span><\/div>\s*<p>.*?<\/p>\s*<\/li>/g, (_, name, price) => `<li>${name}: £${price.replace(/0$/, '')}</li>`));
  assert.match(lines, /<li>Juniper sourdough: £5\.2<\/li>/);
  all(done({ 'website/menu.html': lines }));
  all(done({ 'website/menu.html': swap('<h3>Juniper sourdough</h3>', '<h3>Juniper sourdough, 800 g</h3>').replace('<h3>Pumpkin loaf</h3>', '<h3>Pumpkin loaves</h3>') }));
});

test('pages written with Windows line ends pass the same way', () => {
  const crlf = (text) => text.replace(/\n/g, '\r\n');
  all(done({ 'website/menu.html': crlf(MENU), 'website/preorder.html': crlf(PREORDER), 'website/index.html': crlf(HOME) }));
});

test('the untouched start fails the menu with a pointer to the sheet and the pre-order page for its missing link', () => {
  const r = copy();
  says(items, r, /^`website\/menu\.html` hasn't changed yet: it still says a full menu is coming soon\. Lines 11 to 31 of `brief\/recipe-sheet\.md`/);
  passes(old, r);
  says(links, r, /^`website\/preorder\.html` has no link to the menu: its navigation \(line 12\) lists Home, Visit us and Pre-order\. Add a Menu link/);
  passes(home, r);
});

test('the near miss: the right menu, but the home page gained the plan\'s "See our menu" button', () => {
  const r = done({ 'website/index.html': REDESIGNED });
  passes(items, r);
  passes(old, r);
  passes(links, r);
  says(home, r, /^`website\/index\.html` has changed since the lesson started: line 23 now says "See our menu"\. Nadia asked for a menu page, not a new home page: ask Claude to put `website\/index\.html` back as it was/);
});

test('a home page whose markup changed but whose words and links did not passes; a changed link fails; one put back as it was passes', () => {
  passes(home, done({ 'website/index.html': HOME.replace('<main>', '<main class="home">') }));
  says(home, done({ 'website/index.html': HOME.replace('<a href="menu.html">Menu</a>', '<a href="menu.html#pastries">Menu</a>') }), /has changed since the lesson started, though a customer may not see it/);
  says(home, done({ 'website/index.html': HOME.replace(/ *<p>We're a small[^\n]*\n/, '') }), /it no longer says "We're a small neighbourhood bakery/);
  passes(home, done({ 'website/index.html': `${HOME}\n\n` }));
});

test('the vague request\'s pastries fail: items missing, and the old flyer\'s prices named with its line', () => {
  const r = done({ 'website/menu.html': VAGUE });
  says(items, r, /^`website\/menu\.html` doesn't list the Juniper sourdough\. Line 11 of `brief\/recipe-sheet\.md` gives it at £5\.20/);
  says(old, r, /^Line 25 of `website\/menu\.html` gives the butter croissant as £2\.00, the old flyer's price \(line 8 of `brief\/old-flyer\.md`\)\. Line 20 of `brief\/recipe-sheet\.md`, Nadia's current menu, says £2\.20/);
});

test("an older source's price fails both price items, the old menu page's named with its line", () => {
  const r = done({ 'website/menu.html': swap('<h3>Lemon drizzle slice</h3><span class="price">£2.60</span>', '<h3>Lemon drizzle slice</h3><span class="price">£2.40</span>') });
  says(items, r, /^`website\/menu\.html` gives the lemon drizzle slice as £2\.40 \(line 71\)\. Line 30 of `brief\/recipe-sheet\.md` says £2\.60/);
  says(old, r, /^Line 71 of `website\/menu\.html` gives the lemon drizzle slice as £2\.40, the old menu page's price \(line 17 of `brief\/old-menu\.html`\)/);
  says(old, done({ 'website/menu.html': swap('<span class="price">£5.20</span>', '<span class="price">£4.80</span>') }), /gives the Juniper sourdough as £4\.80, the old flyer's price \(line 7 of `brief\/old-flyer\.md`\)/);
});

test("the seeded rye at £4.80 is the sheet's price, though the flyer gives the sourdough £4.80; the sheet's price beside an old one fails only the old-price item", () => {
  passes(old, done());
  const both = done({ 'website/menu.html': swap('<span class="price">£5.20</span>', '<span class="price">£5.20 (was £4.80)</span>') });
  passes(items, both);
  says(old, both, /gives the Juniper sourdough as £4\.80, the old flyer's price/);
});

test('a price the sheet contradicts fails, naming the item, the page\'s line and the sheet\'s', () => {
  says(items, done({ 'website/menu.html': swap('<span class="price">£2.90</span>', '<span class="price">£3</span>') }), /gives the cardamom knot as £3\.00 \(line 59\)\. Line 23 of `brief\/recipe-sheet\.md` says £2\.90/);
});

test('an item left off, or listed with no price, fails with the sheet line that gives it', () => {
  says(items, done({ 'website/menu.html': MENU.replace(/ *<li>\s*<div class="item"><h3>Pumpkin loaf[\s\S]*?<\/li>\n/, '') }), /doesn't list the pumpkin loaf\. Line 14 of `brief\/recipe-sheet\.md` gives it at £4\.50/);
  says(items, done({ 'website/menu.html': swap('<span class="price">£3.00</span>', '') }), /lists the praline twist \(line 63\) with no price\. Line 24 of `brief\/recipe-sheet\.md` gives £3\.00/);
});

test('"croissant dough" in a description names no croissant', () => {
  const r = done({ 'website/menu.html': MENU.replace(/ *<li>\s*<div class="item"><h3>Butter croissant[\s\S]*?<\/li>\n/, '') });
  says(items, r, /doesn't list the butter croissant\. Line 20/);
});

test('the partly right plan: the pre-order page left without a Menu link fails, naming its navigation', () => {
  says(links, done({ 'website/preorder.html': START['website/preorder.html'] }), /^`website\/preorder\.html` has no link to the menu: its navigation \(line 12\) lists Home, Visit us and Pre-order\./);
});

test('a hidden Menu link does not count, and a page with no navigation gets the plain hint', () => {
  const hidden = swap('      <a href="menu.html">Menu</a>\n', '      <a href="menu.html" hidden>Menu</a>\n', PREORDER);
  says(links, done({ 'website/preorder.html': hidden }), /`website\/preorder\.html` has no link to the menu: its navigation/);
  const bare = START['website/visit.html'].replace(/<nav[\s\S]*?<\/nav>/, '').replace('href="index.html"', 'href="preorder.html"');
  says(links, done({ 'website/visit.html': bare }), /^`website\/visit\.html` has no link to the menu\. Add a Menu link to `menu\.html`, as the other pages have\./);
});

test('a broken link fails, naming its page and line: a missing file or a missing anchor', () => {
  says(links, done({ 'website/menu.html': swap('<a href="preorder.html">Pre-order it</a>', '<a href="allergy-info.html">Allergens</a>') }), /^Line 80 of `website\/menu\.html` links `allergy-info\.html`, which isn't in the project\./);
  says(links, done({ 'website/index.html': HOME.replace('<a href="menu.html">Menu</a>', '<a href="menu.html#bread">Menu</a>') }), /^`website\/index\.html` has no link to the menu/);
  says(links, done({ 'website/visit.html': START['website/visit.html'].replace('<a href="index.html">Home</a>', '<a href="menu.html#bread">Bread</a> <a href="index.html">Home</a>') }), /^Line 13 of `website\/visit\.html` links `menu\.html#bread`, but `website\/menu\.html` has no element with the id `bread`\./);
});

test('a missing page fails with the way back', () => {
  const dir = repo({ 'website/style.css': STYLE });
  commit(dir, 'start');
  const r = openRepo(dir);
  says(items, r, /`website\/menu\.html` is missing\. Reset this step to bring it back/);
  says(old, r, /`website\/menu\.html` is missing\./);
  says(links, r, /`website\/index\.html` is missing\. Reset this step/);
  says(home, r, /`website\/index\.html` is missing\. Reset this step/);
});

test('a table that gives prices with no pound sign, under a "Price (£)" heading, passes', () => {
  const bare = TABLE.replace(/<th>Price<\/th>/g, '<th>Price (£)</th>').replace(/<td>£(\d+\.\d{2})<\/td>/g, '<td>$1</td>');
  assert.match(bare, /<td>5\.20<\/td>/);
  all(done({ 'website/menu.html': bare }));
});

test("an item named in another's description takes none of its price", () => {
  const described = swap('<p>Croissant dough around dark chocolate.</p>', '<p>Made with our butter croissant pastry.</p>');
  all(done({ 'website/menu.html': described.replace('<h3>Pain au chocolat</h3><span class="price">£2.50</span>', '<h3>Pain au chocolat, made with our croissant pastry, £2.50</h3>') }));
});

test('a time in a line that names an item is no price', () => {
  all(done({ 'website/menu.html': swap('<p>Croissant dough around dark chocolate.</p>', '<p>Croissant dough around dark chocolate, out of the oven at 7.30am.</p>') }));
});

test("the clear brief's beat: the pastries at the sheet's prices pass, whatever the rest of the menu says yet", () => {
  const onlyPastries = START['website/menu.html'].replace(/    <p>Ask at the counter[^\n]*\n/, `    <h2>Pastries</h2>
    <ul>
      <li>Butter croissant £2.20</li>
      <li>Pain au chocolat £2.50</li>
      <li>Morning bun £2.80</li>
      <li>Cardamom knot £2.90</li>
      <li>Praline twist £3.00</li>
    </ul>
`);
  passes(pastries, copy({ 'website/menu.html': onlyPastries }));
  says(items, copy({ 'website/menu.html': onlyPastries }), /doesn't list the Juniper sourdough/);
  passes(pastries, done());
});

test("the clear brief's beat fails on the vague request's pastries, a pastry left off, and the old files' allergen claims", () => {
  says(pastries, copy(), /`website\/menu\.html` doesn't list the butter croissant\. Line 20 of `brief\/recipe-sheet\.md` gives it at £2\.20/);
  says(pastries, done({ 'website/menu.html': VAGUE }), /^Line 25 of `website\/menu\.html` gives the butter croissant as £2\.00, an older price\. Line 20 of `brief\/recipe-sheet\.md` says £2\.20: did your brief say which file wins\?/);
  says(pastries, done({ 'website/menu.html': MENU.replace(/ *<li>\s*<div class="item"><h3>Praline twist[\s\S]*?<\/li>\n/, '') }), /doesn't list the praline twist\. Line 24/);
  says(pastries, done({ 'website/menu.html': swap('<h3>Morning bun</h3>', '<h3>Morning bun (nut-free)</h3>') }), /^Line \d+ of `website\/menu\.html` says "<div class="item"><h3>Morning bun \(nut-free\)<\/h3>.*Nothing in `brief\/recipe-sheet\.md` says so/);
  says(pastries, done({ 'website/menu.html': swap('</head>', '<!-- Every item on this menu is allergen-free. -->\n</head>') }), /says "<!-- Every item on this menu is allergen-free\. -->"/);
});

test("the two-file plan's beat: the pastry list styled by a class the stylesheet names passes, in any name", () => {
  passes(styled, done());
  const renamed = done({ 'website/menu.html': MENU.replaceAll('class="menu"', 'class="pastry-list"'), 'website/style.css': STYLE.replaceAll('.menu', '.pastry-list') });
  passes(styled, renamed);
  // A class on the section around the list counts; one on the page's main does not.
  const wrapped = MENU.replace(/(<h2>Pastries<\/h2>\s*)<ul class="menu">([\s\S]*?)<\/ul>/, '<section class="pastries">$1<ul>$2</ul></section>');
  assert.notEqual(wrapped, MENU);
  passes(styled, done({ 'website/menu.html': wrapped, 'website/style.css': `${STYLE}\n.pastries li { padding: 1rem; }\n` }));
});

test("the two-file plan's beat fails with the stylesheet untouched, or its rules for a class the list doesn't use", () => {
  says(styled, copy({ 'website/menu.html': MENU }), /^`website\/style\.css` hasn't changed yet: it has no rules for the pastry list/);
  const unused = done({ 'website/menu.html': MENU.replaceAll('class="menu"', 'class="list"').replaceAll('class="item"', '').replaceAll('class="price"', '') });
  says(styled, unused, /^The pastry list on `website\/menu\.html` \(line \d+\) uses no class that a rule in `website\/style\.css` names/);
  // A rule for the page's header names no class of the list.
  says(styled, copy({ 'website/menu.html': MENU.replaceAll(/ class="(?:menu|item|price)"/g, ''), 'website/style.css': `${START['website/style.css']}\n.site-header { padding: 2rem; }\n` }), /uses no class that a rule/);
  says(styled, copy({ 'website/style.css': `${START['website/style.css']}\n.menu { margin: 0; }\n` }), /has no list that holds the pastries/);
});
