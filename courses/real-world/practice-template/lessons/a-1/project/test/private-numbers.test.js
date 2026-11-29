import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const PUBLIC = [
  ...['website', 'back-office'].flatMap((dir) =>
    readdirSync(join(ROOT, dir))
      .filter((name) => /\.(html|js)$/.test(name))
      .map((name) => join(dir, name)),
  ),
  'menu.json',
];

test('no public page, label or menu item gives a number but the shop\'s', () => {
  for (const file of PUBLIC) {
    const numbers = readFileSync(join(ROOT, file), 'utf8').match(/555[ .-]?01\d\d/g) ?? [];
    const others = numbers.map((n) => n.replace(/555[ .-]?/, '555-')).filter((n) => n !== '555-0142');
    assert.deepEqual(others, [], `${file} gives ${others.join(', ')}`);
  }
});
