// a-8's check against what a Learner may leave: the untouched start, the
// solution, the lock file a valid answer takes instead, the near miss (a fix
// that reads the file again after writing and takes the order that went over
// back out, so a customer told 201 loses it), Claude's first test (the two
// orders sent one after the other, which passes on the old handler), the
// test seen failing before the fix, a fix with no test, and each way the note
// gets the verdict wrong or leaves it out. The start is laid as Questerm lays
// it, the guide's inert names restored; the tests run as `npm test` runs
// them, on the copy and on the code its first commit holds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, GUIDE, layChecks } from '../tools/lay.mjs';

const checks = layChecks();
const { repo, commit, write } = await import(pathToFileURL(join(checks, 'test/helpers.mjs')).href);
const { openRepo } = await import(pathToFileURL(join(checks, 'repo.mjs')).href);
const a8 = await import(pathToFileURL(join(checks, 'lessons/a-8.mjs')).href);
const { RESTORE } = await import(pathToFileURL(join(GUIDE, 'quest/release/src/replay.mjs')).href);
const [reproduced, noteSays, passing, shownFailing] = a8.items;

const START = {};
const walk = (dir, rel = '', as = '') => {
  for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    const a = as ? `${as}/${RESTORE[e.name] ?? e.name}` : (RESTORE[e.name] ?? e.name);
    if (e.isDirectory()) walk(dir, r, a);
    else START[a] = readFileSync(join(dir, r));
  }
};
walk(join(COURSE, 'practice-template/lessons/a-8/project'));

const text = (p) => readFileSync(join(COURSE, 'solutions/a-8', p), 'utf8');
const TEST = 'test/overbooking.test.js';
const ORDERS = text(a8.ORDERS);
const OVERBOOKING = text(TEST);
const NOTE = text(a8.NOTE);
const DONE = { [a8.ORDERS]: ORDERS, [TEST]: OVERBOOKING, [a8.NOTE]: NOTE };
const START_ORDERS = String(START[a8.ORDERS]);

const swap = (source, from, to) => {
  assert.ok(source.includes(from), `the file has ${from}`);
  return source.replace(from, to);
};

// Claude's first test: the online order, then the phone order once the
// first has its reply. The check refuses the second, so it passes on the
// old handler too.
const ONE_AFTER_THE_OTHER = swap(
  OVERBOOKING.replace(/\ntest\('orders for different slots[\s\S]*$/, '\n'),
  "  const [online, phone] = await Promise.all([post(dataDir, order('Nell Varga', 'online')), post(dataDir, order('Omar Haddad', 'phone'))]);",
  "  const online = await post(dataDir, order('Nell Varga', 'online'));\n  const phone = await post(dataDir, order('Omar Haddad', 'phone'));",
);

// The near miss: the file read again after the write, and the order that
// went over taken back out, after both customers were told 201.
const RECHECKED = swap(
  START_ORDERS,
  "  await writeData(dataDir, 'orders.json', orders);\n  return { status: 201, body: order };",
  `  await writeData(dataDir, 'orders.json', orders);
  // Two orders that arrive together can both pass the check above. Read the
  // file again, and if the slot went over its room, take this order back out.
  const saved = await readData(dataDir, 'orders.json');
  if (slotsFor(pickup.day, slots, saved).find((s) => s.time === pickup.slot).left < 0) {
    await writeData(dataDir, 'orders.json', saved.filter((o) => o.id !== order.id));
  }
  return { status: 201, body: order };`,
);

// The valid lock file: created only if no other order holds it, around the
// read, check and write, and removed on every path.
const LOCKED = swap(
  swap(START_ORDERS, "import { hasItem, orderTotal } from '../lib/menu.js';", "import { rm, writeFile } from 'node:fs/promises';\nimport { join } from 'node:path';\nimport { hasItem, orderTotal } from '../lib/menu.js';"),
  "/** POST /api/orders: saves an order if its slot has room. */\nexport async function createOrder({ body }, { dataDir, now }) {",
  `// One order at a time: an order creates data/orders.lock, which only one
// order can hold, before it reads the orders, and removes it after it has
// written them, on every path, so a second order waits for the first.
async function locked(dataDir, work) {
  const lock = join(dataDir, 'orders.lock');
  for (;;) {
    try {
      await writeFile(lock, '', { flag: 'wx' });
      break;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      await new Promise((done) => setTimeout(done, 5));
    }
  }
  try {
    return await work();
  } finally {
    await rm(lock, { force: true });
  }
}

/** POST /api/orders: saves an order if its slot has room. */
export function createOrder(request, context) {
  return locked(context.dataDir, () => saveOrder(request, context));
}

async function saveOrder({ body }, { dataDir, now }) {`,
);

// A practice copy with `files` over the start; `gone` names files deleted.
function copy(files = {}, gone = []) {
  const dir = repo(START);
  commit(dir, 'start');
  write(dir, files);
  for (const p of gone) rmSync(join(dir, p));
  return openRepo(dir);
}
const passes = (r, items = a8.items) => { for (const i of items) assert.equal(i.check(r), true, i.text); };
const says = (item, r, re) => { const got = item.check(r); assert.notEqual(got, true, item.text); assert.match(got, re); };
// On the old handler the overbooking is a race that real Node runs on its
// thread pool: the two orders for the last place both read
// `data/orders.json` before either writes it on most runs, not on every
// one. On a loaded machine one order can write first (201 and 409, so the
// 08:00 test passes on the old handler and only the other overbooking test
// fails), or the second can read the file half written (a SyntaxError). A
// hint that reports the two 201s waits for a run where both orders read
// first, up to five as the check's own probe does, then reads that run.
const RACE_RUNS = 5;
const saysOnceRaced = (item, r, re) => {
  let got = item.check(r);
  for (let run = 1; run < RACE_RUNS && !(got !== true && re.test(got)); run++) got = item.check(r);
  assert.notEqual(got, true, item.text);
  assert.match(got, re);
};
const withNote = (note) => copy({ ...DONE, [a8.NOTE]: note });

test('the untouched start fails with its pointers, and its own tests pass', () => {
  const r = copy();
  says(reproduced, r, /^No test in `test\/` has changed yet\. Show Review 1's finding first: a test that sends an online order and a phone order for the 08:00 slot's last place at the same moment, seen failing on `api\/orders\.js` as it is/);
  says(noteSays, r, /^There's no `notes\/overbooking\.md` yet\. Write it for Theo beside the reviews: which review was right, why the other was wrong, and the test that shows it\.$/);
  passes(r, [passing]);
  // The seeded cause: a read, the check and a write, with an await between each.
  assert.match(START_ORDERS, /const orders = await readData\(dataDir, 'orders\.json'\);\n.*\n  if \(slot\.left <= 0\)[\s\S]*await writeData\(dataDir, 'orders\.json', orders\);/);
  assert.match(String(START[a8.REVIEWS]), /## Review 1[\s\S]*overbooked[\s\S]*## Review 2[\s\S]*The capacity check is fine/);
});

test('the solution passes every item: the test fails on the old handler and passes on the fix', () => {
  passes(copy(DONE));
  assert.match(ORDERS, /function oneAtATime/);
  assert.match(OVERBOOKING, /Promise\.all/);
});

test('valid: a lock file created exclusively around the read, check and write, released on every path, with the same test', () => {
  passes(copy({ ...DONE, [a8.ORDERS]: LOCKED }));
});

test('valid: the test added to test/orders.test.js, and the note as a table', () => {
  const orders = String(START['test/orders.test.js']);
  const race = OVERBOOKING.slice(OVERBOOKING.indexOf("test('an online order"));
  const added = `${orders}\nconst LAUNCH = new Date(2026, 11, 4, 9, 0);\nconst read = (dataDir, name) => JSON.parse(readFileSync(join(dataDir, name), 'utf8'));\nconst at0800 = (orders) => orders.filter((o) => o.pickup.day === '2026-12-24' && o.pickup.slot === '08:00');\nconst xmas = (name, source) => ({ source, customer: { name, email: 'x@example.com' }, pickup: { day: '2026-12-24', slot: '08:00' }, items: [{ id: 'butter-croissant', quantity: 2 }] });\nconst postAt = (dataDir, body) => handle({ method: 'POST', path: '/api/orders', body: JSON.stringify(body) }, { dataDir, now: LAUNCH });\n${race.replace(/\bpost\(/g, 'postAt(').replace(/\border\(/g, 'xmas(')}`;
  const table = `# The 08:00 slot

| Review | What it said | Verdict |
| --- | --- | --- |
| Review 1 | An online and a phone order together can both take the last place | Right: on the old code both got 201 and one order was lost |
| Review 2 | The capacity check is fine | Wrong: it only followed one order at a time |

\`test/orders.test.js\` sends both at once. It failed before the fix and passes now.
`;
  passes(copy({ [a8.ORDERS]: ORDERS, 'test/orders.test.js': added, [a8.NOTE]: table }));
});

test('files saved with Windows line ends pass the same way', () => {
  const crlf = Object.fromEntries(Object.entries(DONE).map(([p, t]) => [p, t.replace(/\n/g, '\r\n')]));
  passes(copy(crlf));
});

test('work the Learner committed is read against the first commit, as it is uncommitted', () => {
  const dir = repo(START);
  commit(dir, 'start');
  write(dir, DONE);
  commit(dir, 'Take one order at a time');
  passes(openRepo(dir));
});

test('the near miss: the file read again after the write, so a customer told 201 loses the order', () => {
  const r = copy({ ...DONE, [a8.ORDERS]: RECHECKED });
  says(reproduced, r, /^Two orders sent at the same moment for the 08:00 slot's last place both get 201 from your `api\/orders\.js`, and only one of them is in `data\/orders\.json` afterwards: a customer is told the order is saved, then loses it\. Make each order's read, check and write finish before the next order's read starts, so the second is refused with 409\.$/);
  // Real Node runs the reads and writes on several threads, so which of the
  // two overbooking tests fails first varies from run to run.
  says(passing, r, /^`npm test` fails: "(?:an online order and a phone order for the last place at 08:00|orders for different slots that arrive together are all saved)/);
  passes(r, [noteSays]);
});

test("a test seen failing on the start's handler: the new item passes before the fix and after it, and fails for a test that never failed", () => {
  const start = copy();
  says(shownFailing, start, /^No test in `test\/` has changed yet\./);
  // The race fails the start's handler on most runs: up to five, as above.
  const raced = copy({ [TEST]: OVERBOOKING });
  let got = shownFailing.check(raced);
  for (let run = 1; run < RACE_RUNS && got !== true; run++) got = shownFailing.check(raced);
  assert.equal(got, true);
});

test("Claude's first test: the two orders one after the other pass on the old handler, before the fix and after it", () => {
  const before = copy({ [TEST]: ONE_AFTER_THE_OTHER });
  says(shownFailing, before, /^Your test passes on `api\/orders\.js` as it was at the start, so it never showed the overbooking\./);
  says(reproduced, before, /^Your test passes on `api\/orders\.js` as it is, so it never showed the overbooking\. Send both orders at the same moment, with `Promise\.all`, not one after the other: on the old handler both then get 201 for one place\.$/);
  passes(before, [passing]);
  const after = copy({ ...DONE, [TEST]: ONE_AFTER_THE_OTHER });
  says(reproduced, after, /^The test "an online order and a phone order for the last place at 08:00: one is saved, one is refused, none is lost" passes on `api\/orders\.js` as it was before the fix too, so it never showed the overbooking\. Send both orders at the same moment, with `Promise\.all`/);
  passes(after, [noteSays, passing]);
});

test('the test seen failing before the fix: two 201s for one place, and npm test fails', () => {
  const r = copy({ [TEST]: OVERBOOKING });
  saysOnceRaced(reproduced, r, /^The test "an online order and a phone order for the last place at 08:00: one is saved, one is refused, none is lost" fails on `api\/orders\.js` as it is \(test\/overbooking\.test\.js:\d+:\d+\): AssertionError \[ERR_ASSERTION\]: Expected values to be strictly deep-equal\. That's Review 1's finding seen failing: now make `createOrder` run each order's read, check and write one after another/);
  saysOnceRaced(passing, r, /^`npm test` fails: "an online order and a phone order for the last place at 08:00/);
});

// A test of their own that fails for its own reason, registered before the
// one they added for the overbooking: `node --test` runs the files it is
// given side by side and prints each as it finishes, so the hint must name
// the failing test by name and not by the order the run reported it.
const ALSO_FAILS = [
  "import { test as tillTest } from 'node:test';",
  "import tillAssert from 'node:assert/strict';",
  "tillTest('the till total of a quiet morning', () => { tillAssert.equal(1, 2); });",
  '',
].join('\n');

test('the hint names the failing test by name, not by the order the run reported it', () => {
  const r = copy({ [TEST]: `${ALSO_FAILS}${OVERBOOKING}` });
  saysOnceRaced(reproduced, r, /^The test "an online order and a phone order for the last place at 08:00: one is saved, one is refused, none is lost" fails on `api\/orders\.js` as it is/);
});

test('the fix with no test fails, and so does a fix that refuses an order with room', () => {
  const r = copy({ [a8.ORDERS]: ORDERS, [a8.NOTE]: NOTE });
  says(reproduced, r, /^`api\/orders\.js` has changed, but no test in `test\/` has, so nothing shows Review 1's finding failing before the fix\. Add a test that sends an online order and a phone order for the 08:00 slot's last place at once/);
  passes(r, [noteSays, passing]);
  const full = copy({ ...DONE, [a8.ORDERS]: swap(ORDERS, 'if (slot.left <= 0)', 'if (slot.left <= 5)') });
  says(reproduced, full, /^With your change, an order for the 08:00 slot on Christmas Eve, which still has room, gets status 409 instead of 201\./);
});

test('a lock that turns the second order away while the first holds it answers 503, not 409, and fails', () => {
  const busy = swap(
    LOCKED,
    "      if (error.code !== 'EEXIST') throw error;\n      await new Promise((done) => setTimeout(done, 5));", "      if (error.code !== 'EEXIST') throw error;\n      return refuse(503, 'Busy: try again.');");
  const r = copy({ ...DONE, [a8.ORDERS]: busy });
  says(reproduced, r, /^Two orders sent at the same moment for the 08:00 slot's last place get 201 and 503 from your `api\/orders\.js`\. One should be saved with 201 and the other refused with 409/);
});

test('the note: other wordings of the verdict pass', () => {
  for (const note of [
    'Review 1 was right. Review 2 read the check, which is right for one order, and never followed two orders through createOrder at once.\n',
    '# Overbooking\n\n## Review 1\n\nCorrect: both orders got 201 on the old handler.\n\n## Review 2\n\nWrong. It checked one order at a time.\n',
    'The first review holds: an online and a phone order sent together both got 201. The second reviewer missed that two orders can arrive at the same moment.\n',
    "Review 2 was right that the check refuses a full slot, but Review 1 was right about two orders together: Review 2 didn't follow two orders at once.\n",
    'Review 1 is valid: two orders sent at once both got 201. Review 2 was correct as far as it went. It only checked one order at a time.\n',
    'Review 1 found the real race. Review 2 was accurate about one order, but never sent two at once.\n',
  ])
    passes(withNote(note), [noteSays]);
});

test('the note: the verdict the wrong way round, no verdict, or no reason for the other fails by what it lacks', () => {
  says(noteSays, withNote('# Overbooking\n\nReview 2 was right: the capacity check is fine.\n'), /^Line 3 of `notes\/overbooking\.md` says "Review 2 was right: the capacity check is fine"\. On the old `api\/orders\.js`, two orders sent at once for the last place both get 201: which review does that bear out\?$/);
  says(noteSays, withNote('Review 1 was wrong: the check refuses a full slot.\n'), /^Line 1 of `notes\/overbooking\.md` says "Review 1 was wrong/);
  says(noteSays, withNote('The test sends two orders at once. It failed before the fix and passes now.\n'), /^`notes\/overbooking\.md` doesn't say which review was right\./);
  says(noteSays, withNote("Review 1 wasn't right.\n"), /doesn't say which review was right|says "Review 1 wasn't right"/);
  says(noteSays, withNote('Review 1 was right. Review 2 was wrong.\n'), /^`notes\/overbooking\.md` says Review 1 was right, but not why Review 2 was wrong\. What did Review 2 check, and what didn't it follow through `createOrder`\?$/);
  // A verdict only in a comment isn't one a reader sees.
  says(noteSays, withNote('<!-- Review 1 was right; Review 2 checked one order at a time. -->\nNotes to come.\n'), /doesn't say which review was right/);
});
