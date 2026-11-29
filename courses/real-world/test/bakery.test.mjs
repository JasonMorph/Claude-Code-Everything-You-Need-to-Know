// The bakery's shared Check helpers: times read in every form the facts
// accept, the marks that leave a claim open, and the hours a page states.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { layChecks } from '../tools/lay.mjs';

const checks = layChecks();
const { clock, hoursRows, OPEN, timesIn } = await import(pathToFileURL(join(checks, 'lessons/bakery.mjs')).href);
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
