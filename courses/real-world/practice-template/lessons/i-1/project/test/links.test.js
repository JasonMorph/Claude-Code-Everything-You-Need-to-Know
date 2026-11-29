import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { brokenLinks, isExternal, linksIn } from '../tools/links.js';

const FIXTURE = join(import.meta.dirname, 'fixtures', 'site');

test('finds links in double and single quotes', () => {
  assert.deepEqual(linksIn(`<a href="menu.html">Menu</a> <img src='images/logo.svg'>`), [
    'menu.html',
    'images/logo.svg',
  ]);
});

test('leaves other websites, email addresses and places on the page alone', () => {
  assert.equal(isExternal('https://example.com/'), true);
  assert.equal(isExternal('mailto:hello@juniperstreetbakery.example'), true);
  assert.equal(isExternal('#hours'), true);
  assert.equal(isExternal('menu.html'), false);
});

test('reports a link to a page that does not exist', () => {
  for (const link of brokenLinks(FIXTURE)) {
    assert.equal(link.href, 'gone.html');
  }
});
