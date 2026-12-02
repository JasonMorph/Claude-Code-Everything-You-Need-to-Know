// The Local app's course runs in the Learner's own terminal, with their own
// Claude Code: no step may say the replies, the services or the terminal are
// simulated, as Questerm's did. PENDING holds the lines whose step relies on
// something Questerm simulated, so its words change with the step (ticket
// L10): each must go when its step is rewritten, and the list ends empty.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const STEPS = fileURLToPath(new URL('../course/steps/', import.meta.url));
const SIMULATED = /questerm|simulat|written in advance|practice workspace|practice terminal|practice identity|the `juniper-bakery` folder/i;

const PENDING = new Map([
  ['a-4.md', ['git runs no hooks, so this commit', 'Git runs no hooks here']],
  ['a-5.md', ['In Questerm there\'s no real key', 'In Questerm no real key was ever kept']],
  ['a-7.md', ['the costs are written in advance']],
  ['a-capstone.md', ['GitHub is simulated']],
  ['i-7.md', ['Simulated service', 'Simulated outage']],
  ['i-capstone.md', ['Claude\'s replies here are written in advance']],
]);

const files = readdirSync(STEPS).filter((name) => name.endsWith('.md'));

test('no step says the course is simulated, but for the lines whose step is still to be rewritten', () => {
  const found = [];
  for (const name of files) {
    readFileSync(STEPS + name, 'utf8').split('\n').forEach((line, index) => {
      if (!SIMULATED.test(line)) return;
      if ((PENDING.get(name) ?? []).some((words) => line.includes(words))) return;
      found.push(`${name}:${String(index + 1)}: ${line.slice(0, 120)}`);
    });
  }
  assert.deepEqual(found, []);
});

test('every pending line is still there, so a rewritten one leaves the list', () => {
  const gone = [];
  for (const [name, lines] of PENDING) {
    const text = readFileSync(STEPS + name, 'utf8');
    for (const words of lines) if (!text.includes(words)) gone.push(`${name}: ${words}`);
  }
  assert.deepEqual(gone, []);
});
