import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { brokenLinks, pagesIn } from '../tools/links.js';

const SITE = join(import.meta.dirname, '..', 'website');
const BACK_OFFICE = join(import.meta.dirname, '..', 'back-office');

test('the website has its four pages and the order page', () => {
  assert.deepEqual(pagesIn(SITE), ['index.html', 'menu.html', 'order.html', 'preorder.html', 'visit.html']);
});

test('every link on every page leads to a file that exists', () => {
  assert.deepEqual(brokenLinks(SITE), []);
  assert.deepEqual(brokenLinks(BACK_OFFICE), []);
});

test('every page has a title', () => {
  for (const page of pagesIn(SITE)) {
    const html = readFileSync(join(SITE, page), 'utf8');
    assert.match(html, /<title>[^<]+<\/title>/, `${page} has no title`);
  }
});
