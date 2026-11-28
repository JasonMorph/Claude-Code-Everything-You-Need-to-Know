// The page reader a Check reads the bakery's pages with
// (practice-template/checks/lessons/pages.mjs): the visible text of
// hand-written HTML as a browser shows it, with the source line of each
// block and link, the elements a selector finds, the comments, and the
// links resolved as the project's server.js serves them. The site under
// fixtures/pages/site/ is written the way a hand-built site is, with
// unclosed `p` and `li`, entities, a script, hidden text and broken links.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openSite, readPage } from '../practice-template/checks/lessons/pages.mjs';

const SITE = fileURLToPath(new URL('fixtures/pages/site/', import.meta.url));
// As a Check's repo.read reads: null for no file, and a folder throws.
const read = (/** @type {string} */ path) => (existsSync(join(SITE, path)) ? readFileSync(join(SITE, path), 'utf8') : null);
const MENU = /** @type {string} */ (read('website/menu.html'));
const menu = readPage(MENU);
// The line of the fixture that holds `text`, as an editor numbers it.
const lineOf = (/** @type {string} */ text, source = MENU) => source.split('\n').findIndex((line) => line.includes(text)) + 1;

test('the visible text reads in order, one block per line, with entities decoded and unclosed p and li ended where a browser ends them', () => {
  assert.deepEqual(menu.blocks.map((b) => b.text), [
    'Home | Hours | Allergens | Pre-order',
    'Our menu',
    'Everything is baked here each morning.',
    'Prices are in pounds & include VAT.',
    'Morning bun £3.50 Contains: wheat, milk, egg, almond',
    'Pumpkin loaf £4.20 Ask us about allergens',
    'Sourdough loaf £4.50',
    'Allergens',
    'Tell us about any allergy before you order.',
    'We bake with nuts on site.',
    'Day Open',
    'Monday Closed',
    'Tuesday 8:00 to 15:00',
    'Fresh 🥐 daily',
    'Call us on 555-0142 or email hello@juniper.example.',
    'Find us Gallery Back to top Prices Nothing',
  ]);
  assert.equal(menu.text, menu.blocks.map((b) => b.text).join('\n'));
  assert.equal(menu.title, 'Menu – Juniper Street Bakery');
  assert.equal(menu.select('ul.menu > li').length, 3, 'each li ends at the next, so all three sit in the list');
  assert.equal(menu.first('ul.menu')?.parent?.tag, 'main', 'the list ends the open p before it');
});

test("a block's line is where its first word is in the source, and its element is the block that holds it", () => {
  const at = (/** @type {string} */ text) => menu.blocks.find((b) => b.text.startsWith(text));
  assert.equal(at('Prices are')?.line, lineOf('Prices are in pounds'));
  assert.equal(at('Morning bun')?.line, lineOf('Morning bun &pound;'));
  assert.equal(at('We bake')?.line, lineOf('We bake with nuts'));
  assert.equal(at('Tuesday')?.element.tag, 'tr');
  assert.equal(at('Pumpkin loaf')?.element.attrs['data-item'], 'pumpkin-loaf');
});

test('scripts, styles, the head, templates and hidden elements are left out of the text, and each element says whether it is hidden', () => {
  for (const unseen of ['555-0187', 'nut-free', "document.title", 'Coming soon', 'Staff note', 'Juniper Street Bakery']) {
    assert.ok(!menu.text.includes(unseen), `the text shows ${unseen}`);
  }
  const nadia = menu.first('p[hidden]');
  assert.equal(nadia?.text, 'Call Nadia on 555-0187', 'a hidden element still has its own text');
  assert.equal(nadia?.hidden, true);
  assert.equal(menu.first('div[style]')?.hidden, true, 'an inline display: none hides');
  const decoration = menu.first('p[aria-hidden]');
  assert.deepEqual([decoration?.hidden, decoration?.ariaHidden], [false, true]);
  assert.equal(menu.first('h1')?.ariaHidden, false);
  assert.equal(menu.first('script')?.text, "document.title = 'Menu'; // Nadia's mobile: 555-0187", "a script's own text is its code");
});

test('comments are kept with their lines, and are not page text', () => {
  assert.deepEqual(menu.comments, [{ text: 'Old menu line: Morning bun (nut-free)', line: lineOf('Old menu line') }]);
});

test('attributes are read as a browser reads them: names in lower case, the first of a repeated name, quoted, unquoted or bare', () => {
  const [bun, loaf, sourdough] = menu.select('li.item');
  assert.equal(bun?.attrs['data-price'], '350');
  assert.equal(loaf?.attrs['data-price'], '420');
  assert.deepEqual([sourdough?.attrs['data-item'], sourdough?.attrs['data-price'], sourdough?.attrs['data-new']], ['sourdough', '450', '']);
  assert.equal(sourdough?.attrs.class, 'item seasonal');
  assert.equal(bun?.line, lineOf('data-item="morning-bun"'));
});

test('select finds elements by tag, id, class and attribute, inside one another or directly inside', () => {
  assert.equal(menu.first('#allergens')?.text, 'Allergens');
  assert.equal(menu.first('[data-item=morning-bun] .allergens')?.text, 'Contains: wheat, milk, egg, almond');
  assert.deepEqual(menu.select('li[data-price^="4"]').map((li) => li.attrs['data-item']), ['pumpkin-loaf', 'sourdough']);
  assert.deepEqual(menu.select('.seasonal').map((el) => el.attrs['data-item']), ['sourdough']);
  assert.equal(menu.select('main p').length, 5, "a template's content is not on the page");
  assert.equal(menu.first('main')?.select('p').length, 5);
  assert.equal(menu.select('footer > p > a').length, 7);
  assert.equal(menu.select('a[href*="example"]').length, 2);
  assert.equal(menu.select('[class~=item]').length, 3);
  assert.equal(menu.select('a[href$=".html"]').length, 3);
  const loaf = menu.first('li[data-item="pumpkin-loaf"]');
  assert.equal(loaf?.first('.allergens')?.text, 'Ask us about allergens', 'an element selects below itself');
  assert.equal(loaf?.first('li'), null);
  for (const unread of ['li:first-child', 'a, p', 'p + p', '', '>a']) assert.throws(() => menu.select(unread), /not one select\(\) reads/, unread);
});

test('links keep their href as written, their visible text and their line', () => {
  assert.deepEqual(
    menu.links.slice(0, 4).map(({ href, text, line }) => ({ href, text, line })),
    [
      { href: 'index.html', text: 'Home', line: lineOf('<nav>') + 1 },
      { href: '/website/hours.html', text: 'Hours', line: lineOf('<nav>') + 1 },
      { href: 'menu.html#allergens', text: 'Allergens', line: lineOf('<nav>') + 1 },
      { href: 'order', text: 'Pre-order', line: lineOf('<nav>') + 1 },
    ],
  );
  assert.equal(menu.links.length, 11);
});

test('tolerant HTML: stray end tags, text with a <, lists inside lists, dt and dd, headings and links left open', () => {
  const text = (/** @type {string} */ html) => readPage(html).blocks.map((b) => b.text);
  assert.deepEqual(text('<p>Open</span> 8:00</p></p><div>Closed 25 December</div>'), ['Open 8:00', 'Closed 25 December']);
  assert.deepEqual(text('<p>5 < 6 & 7 > 3, AT&T &bogus; &#169 &#0;'), ['5 < 6 & 7 > 3, AT&T &bogus; © \ufffd']);
  const nested = readPage('<ul><li>Bread<ul><li>Sourdough<li>Rye</ul><li>Cakes</ul>');
  assert.deepEqual(nested.select('ul > li').map((li) => li.text.split('\n')[0]), ['Bread', 'Sourdough', 'Rye', 'Cakes']);
  assert.equal(nested.select('ul ul > li').length, 2);
  assert.deepEqual(text('<dl><dt>Sat<dd>8:00 to 13:00<dt>Sun<dd>Brunch</dl>'), ['Sat', '8:00 to 13:00', 'Sun', 'Brunch']);
  assert.deepEqual(text('<h1>Menu<h2>Bread'), ['Menu', 'Bread']);
  const links = readPage('<a href="a.html">One <a href="b.html">Two');
  assert.deepEqual(links.links.map((l) => [l.href, l.text]), [['a.html', 'One'], ['b.html', 'Two']]);
  assert.deepEqual(readPage('<p>Before<!-- never closed <p>after').comments, [{ text: 'never closed <p>after', line: 1 }]);
  assert.deepEqual(readPage('<p>A<!---->B<!-->C').text, 'ABC');
  assert.deepEqual(text('<svg><path d="M0 0"/><text>Logo</text></svg><p>After'), ['Logo', 'After']);
  assert.deepEqual(text('<title>T</title><h1>Head ended</h1>'), ['Head ended']);
  assert.deepEqual(text('<head><title>T</title>Stray<body><p>Body'), ['Stray', 'Body']);
});

test('openSite resolves a link as the project serves it: from the project root, a folder as its index.html, / as the website', () => {
  const site = openSite(read);
  const from = 'website/index.html';
  const file = (/** @type {string} */ href) => {
    const t = site.resolve(href, from);
    return t.kind === 'file' ? [t.path, t.fragment, t.broken] : t;
  };
  assert.deepEqual(file('menu.html'), ['website/menu.html', '', null]);
  assert.deepEqual(file('/website/menu.html#allergens'), ['website/menu.html', 'allergens', null]);
  assert.deepEqual(file('menu.html#gift-box'), ['website/menu.html', 'gift-box', 'fragment']);
  assert.deepEqual(file('/menu.html'), ['menu.html', '', 'file']);
  assert.deepEqual(file('order/'), ['website/order/index.html', '', null]);
  assert.deepEqual(file('order'), ['website/order/index.html', '', null]);
  assert.deepEqual(file('/'), ['website/index.html', '', null]);
  assert.deepEqual(file(''), ['website/index.html', '', null]);
  assert.deepEqual(file('#top'), ['website/index.html', 'top', null]);
  assert.deepEqual(file('../brief/notes.md#anything'), ['brief/notes.md', 'anything', null]);
  assert.deepEqual(file('css/site.css?v=2'), ['website/css/site.css', '', null]);
  assert.deepEqual(file('menu%20old.html'), ['website/menu old.html', '', 'file']);
  assert.deepEqual(file('../../../menu.html'), ['menu.html', '', 'file']);
  assert.deepEqual(site.resolve('../menu.html', 'website/order/index.html'), { kind: 'file', path: 'website/menu.html', fragment: '', broken: null });
});

test('tel: and mailto: links are kept apart with their number and address, and other links are not files', () => {
  const site = openSite(read);
  const from = 'website/menu.html';
  assert.deepEqual(site.resolve('tel:555-0142', from), { kind: 'tel', number: '555-0142' });
  assert.deepEqual(site.resolve(' TEL:+44%20555%200187 ', from), { kind: 'tel', number: '+44 555 0187' });
  assert.deepEqual(site.resolve('mailto:hello@juniper.example?subject=Order', from), { kind: 'mailto', address: 'hello@juniper.example' });
  assert.deepEqual(site.resolve('https://maps.example.com/juniper', from), { kind: 'external', url: 'https://maps.example.com/juniper' });
  assert.deepEqual(site.resolve('//cdn.example.com/a.js', from), { kind: 'external', url: '//cdn.example.com/a.js' });
  assert.deepEqual(site.resolve('javascript:void(0)', from), { kind: 'other', scheme: 'javascript' });
});

test('brokenLinks names each broken link on a page with its line, and is null for a page that is not there', () => {
  const site = openSite(read);
  const index = /** @type {string} */ (read('website/index.html'));
  const broken = site.brokenLinks('website/index.html');
  assert.deepEqual(
    broken?.map(({ link, target }) => ({ href: link.href, text: link.text, line: link.line, path: target.path, broken: target.broken })),
    [
      { href: 'menu.html#gift-box', text: 'Gift box', line: lineOf('gift-box', index), path: 'website/menu.html', broken: 'fragment' },
      { href: '/menu.html', text: 'Menu, from the root', line: lineOf('"/menu.html"', index), path: 'menu.html', broken: 'file' },
      { href: 'menu%20old.html', text: 'Old menu', line: lineOf('menu%20old', index), path: 'website/menu old.html', broken: 'file' },
    ],
  );
  assert.deepEqual(
    site.brokenLinks('website/menu.html')?.map(({ link }) => link.href),
    ['gallery.html', '#prices'],
  );
  assert.deepEqual(site.brokenLinks('website/order/index.html'), []);
  assert.equal(site.brokenLinks('website/gone.html'), null);
  assert.equal(site.page('website'), null, 'a folder is no page');
  assert.equal(site.page('website/hours.html')?.text, 'Tuesday to Saturday, 8:00 to 15:00.');
});
