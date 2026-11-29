import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { menuHtml } from '../website/menu.js';

const menu = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'menu.json'), 'utf8'));

test('the menu page lists every item with its price and allergens', () => {
  const html = menuHtml(menu);
  for (const item of menu.items) {
    assert.ok(html.includes(`<h3>${item.name}</h3>`), `${item.name} is missing`);
  }
  assert.match(html, /Morning bun<\/h3><span class="price">£2\.80<\/span>/);
  assert.match(html, /Contains: gluten \(wheat\), milk, eggs, tree nuts \(almonds\)/);
});

test('the menu page shows the gift box at the price of its contents', () => {
  assert.match(menuHtml(menu), /Pastry gift box<\/h3><span class="price">£15\.10<\/span>/);
});
