// The bakery's shared Check helpers: times read in every form the facts
// accept, the marks that leave a claim open, the hours a page states, and
// the menu: the recipe sheet's items and prices, the older sources' prices
// for them, and the price a page shows for each item.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, layChecks } from '../tools/lay.mjs';

const checks = layChecks();
const { clock, hoursRows, MENU, menuParts, OPEN, pounds, timesIn } = await import(pathToFileURL(join(checks, 'lessons/bakery.mjs')).href);
const { readPage } = await import(pathToFileURL(join(checks, 'lessons/pages.mjs')).href);

const minutes = (text) => timesIn(text).map((t) => t.minutes);

test('07:30, 7:30, 7.30am and 7:30am are the same time, and 3pm, 15:00 and 3:00pm another', () => {
  for (const form of ['07:30', '7:30', '7.30am', '7:30am', '7:30 am', '7.30 a.m.']) assert.deepEqual(minutes(`from ${form}`), [450], form);
  for (const form of ['3pm', '15:00', '3:00pm', '3 p.m.']) assert.deepEqual(minutes(`until ${form}.`), [900], form);
  assert.deepEqual(minutes('7am to 4pm, 12pm and 12am'), [420, 960, 720, 0]);
  assert.equal(clock(450), '07:30');
});

test('a price, a phone number, an address and a bare number are no times', () => {
  assert.deepEqual(minutes('Morning bun £2.80, sourdough 7.30, call 555-0142, 14 Juniper Street, buses 4 and 12, 800 g'), []);
});

test('an open mark leaves a claim open; a settled word does not', () => {
  for (const open of ['Nadia to confirm', 'TBC', 'still on?', 'to be checked', 'not confirmed yet', 'ask Nadia']) assert.ok(OPEN.test(open), open);
  for (const settled of ['confirmed', 'Nadia confirmed', 'checked with Nadia']) assert.ok(!OPEN.test(settled), settled);
});

test("the hours rows are the section under the Opening hours heading, a day's name and what follows it", () => {
  const page = readPage(`<p class="lead">Open from 7am, Tuesday to Sunday.</p>
<h2 id="hours">Opening hours</h2>
<dl><dt>Tuesday to Friday</dt><dd>07:30 to 15:00</dd>
<dt>Sunday brunch</dt>
<dd>10:00 to 12:30</dd></dl>
<h2>Weekend pre-orders</h2><p>Collect on Saturday until 4pm.</p>`);
  assert.deepEqual(hoursRows(page), [
    { text: 'Tuesday to Friday 07:30 to 15:00', line: 3 },
    { text: 'Sunday brunch 10:00 to 12:30', line: 4 },
  ]);
  assert.equal(hoursRows(readPage('<p>Saturday</p><p>08:00 to 14:00</p>'))[0].text, 'Saturday 08:00 to 14:00');
});

// A source of the b-2 start, which every Beginner Lesson's brief/ holds unchanged.
const brief = (name) => readFileSync(join(COURSE, 'practice-template/lessons/b-2/project/brief', name), 'utf8').split('\n');

test("the menu is the recipe sheet's: every priced row, at its line and price, and nothing else", () => {
  const rows = brief('recipe-sheet.md').flatMap((line, i) => {
    const m = /^\| ([^|]+?) \| £(\d+)\.(\d\d) \|/.exec(line);
    return m ? [{ name: m[1], pence: Number(m[2]) * 100 + Number(m[3]), line: i + 1 }] : [];
  });
  assert.equal(rows.length, 11);
  assert.equal(MENU.length, 11);
  for (const row of rows) {
    const items = MENU.filter((item) => item.test.test(row.name));
    assert.equal(items.length, 1, row.name);
    assert.deepEqual([items[0].pence, items[0].line], [row.pence, row.line], row.name);
  }
});

test("each older price is on the old flyer's or the old menu page's line the menu names", () => {
  const flyer = brief('old-flyer.md');
  const oldMenu = brief('old-menu.html');
  const priced = MENU.filter((item) => item.old);
  assert.deepEqual(priced.map((item) => item.called), ['Juniper sourdough', 'butter croissant', 'pain au chocolat', 'morning bun', 'cardamom knot', 'lemon drizzle slice']);
  for (const { called, test: names, old } of priced) {
    for (const [lines, at] of [[flyer, old.flyer], [oldMenu, old.oldMenu]]) {
      if (at === undefined) continue;
      assert.match(lines[at - 1], names, called);
      assert.ok(lines[at - 1].includes(pounds(old.pence)), `${called}: ${lines[at - 1]}`);
    }
  }
});

test('pounds writes pence as a menu does', () => {
  assert.deepEqual([520, 180, 300, 1510, 5].map(pounds), ['£5.20', '£1.80', '£3.00', '£15.10', '£0.05']);
});

test('a menu page reads as one part per item, with the prices after its name: a heading and its price, a list item, a table row', () => {
  const page = readPage(`<h1>Menu</h1>
<p>Our sourdough and croissants are baked every morning.</p>
<div class="item"><h3>Juniper sourdough</h3><span class="price">£5.20</span></div>
<p>800 g.</p>
<ul><li>Seeded rye £4.8</li><li>Pumpkin loaf</li></ul>
<table><tr><td>Pain au chocolat</td><td>Croissant dough around dark chocolate</td><td>£2.50</td></tr></table>
<p>Morning bun £2.80 (was £2.50)</p>`);
  const parts = menuParts(page).map((p) => [p.item.called, p.line, p.prices.map((x) => x.pence)]);
  assert.deepEqual(parts, [
    // An item named after another, before any price, is its description (b-2).
    ['Juniper sourdough', 2, []],
    ['Juniper sourdough', 3, [520]],
    ['seeded rye', 5, [480]],
    ['pumpkin loaf', 5, []],
    ['pain au chocolat', 6, [250]],
    ['morning bun', 7, [280, 250]],
  ]);
  assert.deepEqual(menuParts(readPage('<p>Cardamom knot: £3</p>')).map((p) => p.prices[0].pence), [300]);
});
