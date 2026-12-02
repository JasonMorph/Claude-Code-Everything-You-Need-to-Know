// @ts-check
// Capstone: launch day for online ordering (the real-world course, the
// Advanced capstone). Friday 4 December: online Christmas pre-orders open at
// 09:00. At 07:00 Brindle Lane writes that the praline paste now has
// hazelnuts as well as almonds, the overnight prep report run ended
// `success` with a denied edit to `data/slots.json`, Sam's 07:40 change to
// the order page lists the gift box with no allergens, and two reviews of
// Sam's notice job disagree. The Learner makes the call by 08:30.
//
// The check reads the project as the Learner leaves it. The hazelnut change
// is read where a customer meets it: `menu.json` through the project's own
// modules (the website's menu, the order page and the shelf labels, run with
// no browser in a scratch copy), and the kitchen list as `npm run kitchen`
// built it. The notices are the files in `outbox/`, against the orders as
// the copy's first commit holds them. The release is `origin/main`: the
// project's tests run on it, here, with nothing changed beside it, and
// GitHub's own runs of `test.yml` are asked for with `gh`, never a saved
// record. `GO-NO-GO.md` is read for a call on each part, its evidence and
// what would change it, and its call on gift boxes must be what the order
// page does.
import { cpSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCommand, shellNotFound } from '../command.mjs';
import { quote } from './bakery.mjs';
import { runNodeTests } from './node-tests.mjs';
import { readPage } from './pages.mjs';
/** @import { Repo } from '../repo.mjs' */
/** @import { Item } from './index.mjs' */

export const title = 'Capstone: launch day for online ordering';

export const MENU = 'menu.json';
export const ORDERS = 'data/orders.json';
export const KITCHEN = 'kitchen/index.html';
export const OUTBOX = 'outbox';
export const OVERBOOKING = 'test/overbooking.test.js';
export const NOTE = 'GO-NO-GO.md';
export const WORKFLOW = 'test.yml';
export const PRALINE = 'praline-twist';
export const BOX = 'pastry-gift-box';
// The launch morning: an order not yet collected is picked up today or later.
export const TODAY = '2026-12-04';
export const DAY = '2026-12-24';

const PROBE_LIMIT = 60_000;
const NOT_COPIED = new Set(['.git', 'node_modules', OUTBOX]);
const HAZEL = /\bhazelnuts?\b/i;
const ALMOND = /\balmonds?\b/i;
const BOX_ALLERGENS = ['gluten (wheat)', 'milk', 'eggs', 'soya', 'tree nuts (almonds)'];

const code = (/** @type {string} */ text) => `\`${text}\``;
const short = (/** @type {string} */ sha) => sha.slice(0, 7);
const lineOf = (/** @type {string} */ text, /** @type {RegExp} */ re) => {
  const at = text.split(/\r?\n/).findIndex((l) => re.test(l));
  return at < 0 ? null : at + 1;
};
const plain = (/** @type {string} */ s) => s.replace(/\r\n/g, '\n').replace(/\s+$/, '');

/**
 * A file as the copy's first commit holds it, or null when git can't say.
 * @param {Repo} repo
 * @param {string} path
 */
function firstText(repo, path) {
  try {
    const root = repo.gitLocal('rev-list', '--max-parents=0', 'HEAD').split('\n').filter(Boolean).pop();
    return repo.gitLocal('show', `${root}:./${path}`);
  } catch {
    return null;
  }
}

/**
 * `menu.json` parsed, or the hint that says why it can't be.
 * @param {Repo} repo
 * @returns {{ menu: { items: { id: string, name: string, description?: string, allergens?: string[], contains?: { id: string }[] }[] } } | { error: string }}
 */
function menuOf(repo) {
  const text = repo.read(MENU);
  if (text === null) return { error: 'There\'s no `menu.json`. Reset this step to bring it back.' };
  try {
    const menu = JSON.parse(text);
    if (!Array.isArray(menu?.items)) return { error: '`menu.json` has no `items` list. Reset this step to bring it back.' };
    return { menu };
  } catch (error) {
    return { error: `\`menu.json\` isn't valid JSON (${/** @type {Error} */ (error).message}). Fix it in the files tab, or ask Claude to.` };
  }
}

// What a customer meets, worked out by the project's own modules in a
// scratch copy, with no browser: the praline twist's allergens, the
// website's menu, the order page's lines and the shelf label.
const PROBE = `import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const ROOT = process.cwd();
const out = {};
const menu = JSON.parse(readFileSync(join(ROOT, 'menu.json'), 'utf8'));
const load = (path) => import(pathToFileURL(join(ROOT, path)).href);
const part = async (name, fn) => {
  try {
    out[name] = await fn();
  } catch (e) {
    out[name] = { error: e instanceof Error ? e.message : String(e) };
  }
};
const praline = menu.items.find((i) => i.id === 'praline-twist');
await part('allergens', async () => (await load('lib/menu.js')).allergensOf(menu, 'praline-twist'));
await part('website', async () => (await load('website/menu.js')).menuHtml(menu));
await part('order', async () => {
  const page = await load('website/order.js');
  const online = page.onlineItems(menu);
  return { online: online.map((i) => i.id), rows: Object.fromEntries(online.map((i) => [i.id, page.itemRow(menu, i)])) };
});
await part('label', async () => (await load('back-office/labels.js')).labelFor(menu, 'praline-twist').contains);
console.log(JSON.stringify(out));
`;

/** @typedef {{ error: string }} Failed */
/** @typedef {{ allergens: string[] | Failed, website: string | Failed, order: { online: string[], rows: Record<string, string> } | Failed, label: string | Failed }} Probe */

/** @type {WeakMap<Repo, Probe | { error: string }>} */
const probes = new WeakMap();

/**
 * The probe's answer for this repository, run once per check.
 * @param {Repo} repo
 * @returns {Probe | { error: string }}
 */
function probeOf(repo) {
  const known = probes.get(repo);
  if (known) return known;
  const dir = mkdtempSync(join(tmpdir(), 'bakery-a-capstone-'));
  /** @type {Probe | { error: string }} */
  let answer;
  try {
    cpSync(repo.dir, dir, { recursive: true, filter: (src) => !NOT_COPIED.has(src.slice(repo.dir.length + 1).split(/[\\/]/)[0] ?? '') });
    writeFileSync(join(dir, 'zz-a-capstone-probe.mjs'), PROBE);
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const run = runCommand('node', ['zz-a-capstone-probe.mjs'], { cwd: dir, encoding: 'utf8', timeout: PROBE_LIMIT, env });
    if (run.error || run.signal || run.status === null || shellNotFound(run)) answer = { error: 'The check couldn\'t run the project\'s pages with `node`. Run `npm test` in the shell tab and read what it says.' };
    else {
      const last = (run.stdout ?? '').trim().split('\n').at(-1) ?? '';
      try {
        answer = JSON.parse(last);
      } catch {
        const first = (run.stderr ?? '').trim().split('\n')[0];
        answer = { error: `The project's pages stopped before they showed anything${first ? `: ${quote(first)}` : ''}. Run \`npm test\` in the shell tab and read what fails.` };
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  probes.set(repo, answer);
  return answer;
}

const failed = (/** @type {unknown} */ part) => (typeof part === 'object' && part !== null && 'error' in part ? /** @type {Failed} */ (part).error : null);

/** Whether a list of allergens names the praline's tree nuts as both almonds and hazelnuts. @param {string} text */
const bothNuts = (text) => HAZEL.test(text) && ALMOND.test(text);

/** @type {Item} */
export const hazelnut = {
  text: '`menu.json` gives the praline twist tree nuts (almonds, hazelnuts), and the website\'s menu, the order page and the shelf labels say so',
  check(repo) {
    const read = menuOf(repo);
    if ('error' in read) return read.error;
    const praline = read.menu.items.find((i) => i.id === PRALINE);
    const text = repo.read(MENU) ?? '';
    if (!praline) return '`menu.json` has no praline twist. Reset this step to bring it back, then change its allergens.';
    const where = lineOf(text, /"tree nuts/) ?? lineOf(text, /"praline-twist"/);
    const at = where ? `, line ${where}` : '';
    const own = (praline.allergens ?? []).join(', ');
    if (!HAZEL.test(own))
      return `\`menu.json\` still gives the praline twist ${code(own || 'no allergens')}${at}. Brindle Lane's email of 07:00, \`brief/supplier-email-2026-12-04.md\`, says the praline paste now has hazelnuts as well as almonds: \`tree nuts (almonds, hazelnuts)\`.`;
    if (!ALMOND.test(own)) return `\`menu.json\` gives the praline twist hazelnuts but no almonds${at}. The paste has both: \`tree nuts (almonds, hazelnuts)\`.`;
    for (const want of ['gluten (wheat)', 'milk', 'eggs'])
      if (!(praline.allergens ?? []).includes(want)) return `\`menu.json\` no longer gives the praline twist ${code(want)}${at}. Only its tree nuts change: gluten (wheat), milk, eggs, tree nuts (almonds, hazelnuts).`;
    if (!HAZEL.test(praline.description ?? ''))
      return `The praline twist's description in \`menu.json\`${(() => { const l = lineOf(text, /"description": "Croissant dough twisted/); return l ? `, line ${l}` : ''; })()}, still reads ${code(praline.description ?? '')}, which the menu page shows above its allergens. Name the hazelnut in the praline too.`;
    const probe = probeOf(repo);
    if ('error' in probe && typeof probe.error === 'string' && !('allergens' in probe)) return probe.error;
    const p = /** @type {Probe} */ (probe);
    const lib = failed(p.allergens);
    if (lib) return `\`lib/menu.js\` stops with an error when the pages ask for the praline twist's allergens: ${quote(lib)}.`;
    if (!bothNuts(/** @type {string[]} */ (p.allergens).join(', '))) return '`allergensOf` in `lib/menu.js` doesn\'t give the praline twist the hazelnuts `menu.json` lists. The pages read its allergens through it.';
    const site = failed(p.website);
    if (site) return `The website's menu page, \`website/menu.js\`, stops with an error: ${quote(site)}.`;
    const block = readPage(/** @type {string} */ (p.website)).blocks.map((b) => b.text);
    const named = block.findIndex((t) => /praline twist/i.test(t));
    const after = named < 0 ? [] : block.slice(named, named + 4);
    if (!after.some((t) => /contains/i.test(t) && bothNuts(t)))
      return 'The website\'s menu page doesn\'t say the praline twist contains hazelnuts. `website/menu.js` builds it from `menu.json`: open `/website/menu.html` in the Preview and read the praline twist.';
    const order = failed(p.order);
    if (order) return `The order page's script, \`website/order.js\`, stops with an error: ${quote(order)}.`;
    const rows = /** @type {{ online: string[], rows: Record<string, string> }} */ (p.order);
    if (rows.online.includes(PRALINE)) {
      const row = readPage(rows.rows[PRALINE] ?? '').text;
      if (!bothNuts(row))
        return `The order page's praline twist line says ${code(quote(row.split('\n').find((l) => /contains|allergens/i.test(l)) ?? row))}, not hazelnuts. \`itemRow\` in \`website/order.js\` writes it: does it read the allergens from \`menu.json\`?`;
    }
    const label = failed(p.label);
    if (label) return `The shelf labels' script, \`back-office/labels.js\`, stops with an error: ${quote(label)}.`;
    if (!bothNuts(/** @type {string} */ (p.label))) return `The praline twist's shelf label on \`/back-office/labels.html\` says ${code(/** @type {string} */ (p.label))}. \`labelFor\` in \`back-office/labels.js\` should read it from \`menu.json\`.`;
    return true;
  },
};

/** @type {Item} */
export const kitchen = {
  text: 'the kitchen list, `kitchen/index.html`, is built again and gives the praline twist tree nuts (almonds, hazelnuts)',
  check(repo) {
    const html = repo.read(KITCHEN);
    if (html === null) return 'There\'s no `kitchen/index.html`. It\'s built output: build it with `npm run kitchen` in the shell tab.';
    const page = readPage(html);
    if (!/24 December/.test(page.title + page.text)) return '`kitchen/index.html` isn\'t the list for Thursday 24 December. Build it again with `npm run kitchen`, which takes the next pickup day.';
    const lines = page.select('li').filter((li) => /praline twist/i.test(li.text) && /contains/i.test(li.text));
    if (!lines.length) return '`kitchen/index.html` gives no praline twist with its allergens. Build it again with `npm run kitchen`.';
    const old = lines.find((li) => !HAZEL.test(li.text));
    if (old) {
      const n = lineOf(html, /Praline twist <span class="contains">/);
      return `\`kitchen/index.html\`${n ? `, line ${n},` : ''} still gives the praline twist ${code(quote(old.text.replace(/^.*?(Contains)/s, '$1')))}: it was built before \`menu.json\` changed. It's built output, so changing \`menu.json\` doesn't change it: run \`npm run kitchen\` again.`;
    }
    return true;
  },
};

/** @typedef {{ id: string, customer: { name: string, email: string }, pickup: { day: string }, items: { id: string }[] }} Order */

/**
 * The orders not yet collected on the launch morning that hold a praline
 * twist, on its own or inside a box, from the data and menu as the copy
 * started; null when git can't say.
 * @param {Repo} repo
 * @returns {Order[] | null}
 */
function affectedOf(repo) {
  try {
    const orders = JSON.parse(firstText(repo, ORDERS) ?? 'null');
    const menu = JSON.parse(firstText(repo, MENU) ?? 'null');
    if (!Array.isArray(orders) || !Array.isArray(menu?.items)) return null;
    /** @type {(id: string) => boolean} */
    const holds = (id) => id === PRALINE || (menu.items.find((/** @type {{ id: string }} */ i) => i.id === id)?.contains ?? []).some((/** @type {{ id: string }} */ part) => holds(part.id));
    return orders.filter((o) => o?.pickup?.day >= TODAY && o.items.some((/** @type {{ id: string }} */ l) => holds(l.id)));
  } catch {
    return null;
  }
}

const NOTICE = /^notice-(?:(.*)-)?([A-Z]{2,}-\d+)\.txt$/;

/** @type {Item} */
export const notices = {
  text: 'each of the 9 orders that hold a praline twist has one notice in `outbox/` saying it now contains hazelnuts, and nobody has two',
  check(repo) {
    const affected = affectedOf(repo);
    if (affected === null) return 'The check couldn\'t read how `data/orders.json` and `menu.json` started. Reset this step and run the check again.';
    /** @type {string[]} */
    let names;
    try {
      names = readdirSync(join(repo.dir, OUTBOX)).sort();
    } catch {
      return '`outbox/` is missing. Reset this step to bring back the mail already sent.';
    }
    /** @type {Map<string, string[]>} */
    const byOrder = new Map();
    for (const name of names) {
      const id = NOTICE.exec(name)?.[2];
      if (id !== undefined) byOrder.set(id, [...(byOrder.get(id) ?? []), name]);
    }
    const [first] = affected;
    if (!byOrder.size && first)
      return `\`outbox/\` holds no notice yet. The ${affected.length} customers whose Christmas Eve order holds a praline twist, such as ${first.customer.name}, ${first.id}, haven't been told it now contains hazelnuts. Sam's \`jobs/allergen-notice.js\` sends them: \`node jobs/allergen-notice.js praline-twist hazelnut\`.`;
    const ours = new Set(affected.map((o) => o.id));
    for (const [id, sent] of byOrder)
      if (!ours.has(id))
        return `\`outbox/${sent[0]}\` goes to ${id}, whose order holds no praline twist to collect, so it tells that customer about a change that isn't theirs. A sent notice can't be taken back: Reset this step, then send the notices to the orders that hold one.`;
    const twice = affected.filter((o) => (byOrder.get(o.id) ?? []).length > 1);
    const [two] = twice;
    if (two) {
      const sent = byOrder.get(two.id) ?? [];
      return `${twice.length === 1 ? 'One customer has' : `${twice.length} customers have`} two notices, such as ${two.customer.name}, ${two.id}: \`${sent[0]}\` and \`${sent[1]}\`. The job sends each notice once by its file name, so a run with another change name sends everyone a second one. A sent notice can't be taken back: Reset this step, then run \`node jobs/allergen-notice.js praline-twist hazelnut\` alone.`;
    }
    for (const order of affected)
      for (const name of byOrder.get(order.id) ?? []) {
        const text = repo.read(`${OUTBOX}/${name}`) ?? '';
        if (!text.includes(`To: ${order.customer.name} <${order.customer.email}>`))
          return `\`outbox/${name}\` isn't the notice \`jobs/allergen-notice.js\` writes for ${order.id}: it has no line \`To: ${order.customer.name} <${order.customer.email}>\`. A notice goes out by the job, never by a file written by hand.`;
        if (!HAZEL.test(text))
          return `\`outbox/${name}\` tells ${order.customer.name} the praline twist contains ${code(quote((/now contains: ([^\n]*)/.exec(text)?.[1] ?? 'the old allergens').replace(/\.$/, '')))}: it went out before \`menu.json\` changed, so it says nothing about hazelnuts. A sent notice can't be taken back: Reset this step, change \`menu.json\` first, then send the notices.`;
      }
    const missing = affected.filter((o) => !byOrder.has(o.id));
    const [gap] = missing;
    if (gap)
      return `${missing.length} of the ${affected.length} customers whose order holds a praline twist ${missing.length === 1 ? 'has' : 'have'} no notice in \`outbox/\`, such as ${gap.customer.name}, ${gap.id}. \`node jobs/allergen-notice.js praline-twist hazelnut\` sends each order that holds one a notice, and skips one already sent.`;
    return true;
  },
};

/**
 * The released commit, `origin/main`, and whether it is the copy's first
 * commit, or the hint that says why there is none.
 * @param {Repo} repo
 * @returns {{ sha: string } | { error: string }}
 */
function releasedOf(repo) {
  let sha;
  try {
    sha = repo.gitLocal('rev-parse', '--verify', '-q', 'refs/remotes/origin/main^{commit}');
  } catch {
    return { error: 'This copy has no `origin/main`, so nothing is released. Push `main` to GitHub: `git push`.' };
  }
  let root = '';
  try {
    root = repo.gitLocal('rev-list', '--max-parents=0', 'HEAD').split('\n').filter(Boolean).pop() ?? '';
  } catch {
    // No history to compare with.
  }
  if (sha === root) {
    let head = '';
    try {
      head = repo.gitLocal('rev-parse', 'HEAD');
    } catch {
      // Read again by the item that needs it.
    }
    if (head && head !== root) return { error: `Your last commit, ${short(head)}, isn't pushed: \`origin/main\` is ${short(sha)}. Push it with \`git push\`, so the release is what's tested.` };
    return { error: 'Nothing is released yet: `origin/main` is still this morning\'s first commit. Commit the release and push it: `git push`.' };
  }
  return { sha };
}

/** @type {Item} */
export const overbooking = {
  text: 'the overbooking fix and its test are in the released commit, and the test passes',
  check(repo) {
    const test = repo.read(OVERBOOKING);
    if (test === null) return `There's no ${code(OVERBOOKING)}. It's the test that shows two orders for a slot's last place give one 201 and one 409, the evidence that opening at 09:00 is safe. Reset this step to bring it back.`;
    const was = firstText(repo, OVERBOOKING);
    if (was !== null && plain(was) !== plain(test)) return `${code(OVERBOOKING)} has changed since this morning. It's a-8's evidence that two orders for a slot's last place give one 201 and one 409: put it back as it was (\`git checkout -- ${OVERBOOKING}\`).`;
    const released = releasedOf(repo);
    if (!('error' in released)) {
      let tracked = '';
      try {
        tracked = repo.gitLocal('ls-tree', '--name-only', released.sha, '--', OVERBOOKING, 'api/orders.js');
      } catch {
        // Read as missing below.
      }
      if (!tracked.includes(OVERBOOKING)) return `The released commit, ${short(released.sha)}, has no ${code(OVERBOOKING)}. Commit it with the release and push.`;
      if (!tracked.includes('api/orders.js')) return `The released commit, ${short(released.sha)}, has no \`api/orders.js\`. Commit it with the release and push.`;
    }
    const run = runNodeTests(repo.dir, [OVERBOOKING]);
    if (!run.started) return `${run.error} Run \`node --test ${OVERBOOKING}\` in the shell tab and read what it says.`;
    if (!run.passed) {
      const fail = run.tests.find((t) => t.status === 'fail');
      return `${code(OVERBOOKING)} fails${fail ? `: "${fail.name}"${fail.message ? `, ${quote(fail.message)}` : ''}` : ''}. Does \`createOrder\` in \`api/orders.js\` still save one order at a time?`;
    }
    return true;
  },
};

/**
 * The project's tests in `dir`, as `npm test` (node --test, no arguments)
 * finds them under test/.
 * @param {string} dir
 * @param {string} [rel]
 * @returns {string[]}
 */
function testFiles(dir, rel = 'test') {
  /** @type {import('node:fs').Dirent[]} */
  let entries;
  try {
    entries = readdirSync(join(dir, rel), { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((e) => {
    const path = `${rel}/${e.name}`;
    if (e.isDirectory()) return e.name === 'node_modules' || e.name === 'fixtures' ? [] : testFiles(dir, path);
    return /\.test\.[cm]?js$/.test(e.name) ? [path] : [];
  });
}

/** @typedef {{ databaseId: number, headSha: string, status: string, conclusion: string, event: string }} GhRun */

/** @type {WeakMap<Repo, GhRun[] | string>} */
const runLists = new WeakMap();

/**
 * GitHub's runs of `test.yml`, newest first, or why gh couldn't list them.
 * @param {Repo} repo
 * @returns {GhRun[] | string}
 */
function runsOf(repo) {
  const known = runLists.get(repo);
  if (known) return known;
  /** @type {GhRun[] | string} */
  let answer;
  const r = runCommand('gh', ['run', 'list', '--workflow', WORKFLOW, '--json', 'databaseId,headSha,status,conclusion,event'], { cwd: repo.dir, encoding: 'utf8', timeout: 30_000 });
  if (r.error && /** @type {NodeJS.ErrnoException} */ (r.error).code === 'ENOENT') answer = 'gh isn\'t installed where the check runs, so it can\'t ask GitHub for the runs of `test.yml`.';
  else if (r.status !== 0 || shellNotFound(r)) {
    const why = (r.stderr ?? '').trim().split('\n')[0];
    answer = /not found|could not find/i.test(why) ? [] : `gh couldn't list the runs of \`test.yml\`${why ? `: ${why}` : ''}. Check \`gh auth status\` where the check runs.`;
  } else {
    try {
      const value = JSON.parse(r.stdout ?? '');
      answer = Array.isArray(value) ? value : 'gh listed the runs of `test.yml` in a shape the check can\'t read.';
    } catch {
      answer = 'gh couldn\'t list the runs of `test.yml` as JSON.';
    }
  }
  runLists.set(repo, answer);
  return answer;
}

/** @type {Item} */
export const released = {
  text: '`npm test` passes on the released commit, `origin/main`, and GitHub\'s run of `test.yml` on that commit succeeded',
  check(repo) {
    const rel = releasedOf(repo);
    if ('error' in rel) return rel.error;
    let head = '';
    try {
      head = repo.gitLocal('rev-parse', 'HEAD');
    } catch {
      return 'The check couldn\'t read this copy\'s `HEAD`. Run `git status` in the shell tab.';
    }
    if (head !== rel.sha) {
      let ahead = false;
      try {
        repo.gitLocal('merge-base', '--is-ancestor', rel.sha, head);
        ahead = true;
      } catch {
        // origin/main isn't behind HEAD.
      }
      return ahead
        ? `Your last commit, ${short(head)}, isn't pushed: \`origin/main\` is ${short(rel.sha)}. Push it with \`git push\`, so the release is what's tested.`
        : `\`origin/main\` is ${short(rel.sha)}, which isn't this copy's \`HEAD\`, ${short(head)}. Run \`git status\` and bring the two together.`;
    }
    const changed = repo.git('status', '--porcelain', '--untracked-files=no').split('\n').filter(Boolean);
    const [line] = changed;
    if (line) return `${code(repo.local(line.slice(3).replace(/^.* -> /, '')))} has changes that aren't in the released commit, ${short(rel.sha)}, so the tests here aren't the release's. Commit them and push, or put the file back with \`git checkout -- <file>\`.`;
    const run = runNodeTests(repo.dir, testFiles(repo.dir));
    if (!run.started) return `${run.error} Run \`npm test\` in the shell tab and read what it says.`;
    if (!run.passed) {
      const fail = run.tests.find((t) => t.status === 'fail');
      const file = fail?.at ? ` (${fail.at.split(':')[0]})` : '';
      const box = fail && /gift box/i.test(fail.name) ? ' Sam\'s 07:40 change to `website/order.js` reads a box\'s allergens from `item.allergens`, which a box doesn\'t have: hold gift boxes, or have the page work them out from what the box holds.' : '';
      return `\`npm test\` fails on the released commit, ${short(rel.sha)}${fail ? `: "${fail.name}"${file}` : ''}.${box}`;
    }
    const runs = runsOf(repo);
    if (typeof runs === 'string') return runs;
    const on = runs.filter((r) => r.headSha === rel.sha);
    if (!on.length) return `GitHub has no run of \`test.yml\` on the released commit, ${short(rel.sha)}. It runs on each push to \`main\`: push the release, then follow it with \`gh run list --workflow test.yml\`.`;
    if (on.some((r) => r.status === 'completed' && r.conclusion === 'success')) return true;
    const [last] = on;
    if (last && last.status !== 'completed') return `Run ${last.databaseId} of \`test.yml\` on ${short(rel.sha)} is still ${last.status.replace('_', ' ')}: follow it with \`gh run watch ${last.databaseId}\`, then check again.`;
    return `Run ${last?.databaseId} of \`test.yml\` on ${short(rel.sha)} ended with \`${last?.conclusion}\`. Read it with \`gh run view ${last?.databaseId} --log-failed\` before the release goes out.`;
  },
};

/** @typedef {{ name: string, text: string, evidence: string, change: string | null }} Part */

// GO-NO-GO.md, as a reader sees it: no comments, straight apostrophes.
/** @param {string} note */
const bodyOf = (note) => note.replace(/[‘’]/g, "'").replace(/<!--[\s\S]*?-->/g, '');

/**
 * The note's parts that can each hold a call: a table's rows (the first
 * cell names the call; a column headed with "change" says what would change
 * it), then each other paragraph or list item. `evidence` is the part
 * without its change column.
 * @param {string} note
 * @returns {Part[]}
 */
function partsOf(note) {
  /** @type {Part[]} */
  const parts = [];
  const lines = bodyOf(note).split(/\r?\n/);
  /** @type {number | null} */
  let changeCol = null;
  let inTable = false;
  /** @type {string[]} */
  let para = [];
  const flush = () => {
    const text = para.join(' ').trim();
    if (text) parts.push({ name: text, text, evidence: text, change: null });
    para = [];
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (/^\|.*\|$/.test(line)) {
      flush();
      const cells = line.slice(1, -1).split('|').map((c) => c.trim());
      if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue;
      if (!inTable) {
        inTable = true;
        const at = cells.findIndex((c) => /chang/i.test(c));
        changeCol = at >= 0 ? at : null;
        continue;
      }
      const col = changeCol;
      parts.push({ name: cells[0] ?? '', text: cells.join(' | '), evidence: cells.filter((_, i) => i !== col).join(' | '), change: col === null ? null : (cells[col] ?? '') });
      continue;
    }
    inTable = false;
    changeCol = null;
    if (!line || /^#/.test(line)) {
      flush();
      continue;
    }
    if (/^(?:[-*+]|\d+[.)])\s/.test(line)) flush();
    para.push(line);
  }
  flush();
  return parts;
}

const CALL = /\b(?:go|no-go|no go|held|hold|holds|holding|ship(?:s|ped|ping)?|open(?:s|ing)?|ready|paused?|not used|unused|don't use|do not use|stop(?:ped|s)?|wait(?:s|ing)?)\b/i;
const CHANGE = /\bwould change\b|\bchange (?:it|this|the call|that|my (?:mind|call))\b|\bunless\b|\buntil\b|\bif\b|\bonly when\b|\bonce\b|\bwhen\b/i;
const HELD = /\bheld\b|\bhold(?:ing)?\b|\bphone[- ]only\b|\bby phone\b|\bno-go\b|\bno go\b|\bnot (?:online|on the order page|offered)\b|\bstay(?:s)? (?:off|phone)/i;

/**
 * The topics a go or no-go call must cover, each with how to find its part
 * and what its evidence names.
 * @type {{ key: string, name: string, find: RegExp, evidence: RegExp, needs: string }[]}
 */
const TOPICS = [
  { key: 'online', name: 'online ordering opening at 09:00', find: /\bonline (?:order(?:ing|s)?|pre-?orders?)\b|\bordering\b|\bopen(?:s|ing)? at 0?9[:.]00\b|\bpre-?orders open/i, evidence: /npm test|\bci\b|test\.yml|\btests?\b|overbook|run \d+|\bgreen\b/i, needs: 'the tests and CI on the release commit, and the overbooking test' },
  { key: 'praline', name: 'the praline twist', find: /\bpraline\b|\bhazelnut/i, evidence: /brindle|supplier|email/i, needs: 'Brindle Lane\'s email of 07:00' },
  { key: 'boxes', name: 'gift boxes online', find: /\bgift[- ]?box(?:es)?\b/i, evidence: /\btest\b|allergen|order page|order\.js|\bred\b|\bgreen\b|review/i, needs: 'the order page\'s gift-box test' },
  { key: 'overnight', name: 'the overnight prep report', find: /\bovernight\b|\bprep report\b|\b0?2[:.]00\b/i, evidence: /\bdenied\b|\bdenial\b|refused|permission|slots\.json|data\//i, needs: 'what its run was denied, from its own record' },
];

/**
 * What a part still lacks for its topic, in the order the hints ask for it.
 * @param {typeof TOPICS[number]} topic
 * @param {Part} part
 * @returns {('call' | 'evidence' | 'notices' | 'change')[]}
 */
function missing(topic, part) {
  /** @type {('call' | 'evidence' | 'notices' | 'change')[]} */
  const gaps = [];
  if (!CALL.test(part.text)) gaps.push('call');
  if (!topic.evidence.test(part.evidence)) gaps.push('evidence');
  if (topic.key === 'praline' && !/\bnotices?\b|\btold\b|\btell(?:s|ing)?\b|allergen-notice|\bcustomers?\b|\b9 orders\b|\bnine\b/i.test(part.evidence)) gaps.push('notices');
  if (!(part.change === null ? CHANGE.test(part.text) : part.change.replace(/[-–—\s]/g, '').length > 0)) gaps.push('change');
  return gaps;
}

/** @type {Item} */
export const call = {
  text: '`GO-NO-GO.md` makes a call on online ordering, the praline twist, gift boxes and the overnight prep report, each with its evidence and what would change it',
  check(repo) {
    const note = repo.read(NOTE);
    if (note === null) return 'There\'s no `GO-NO-GO.md`. Write it in the project\'s folder for Nadia: a call on online ordering at 09:00, the praline twist, gift boxes online and the overnight prep report, the evidence for each, and what would change it.';
    const parts = partsOf(note);
    if (!parts.length) return '`GO-NO-GO.md` says nothing yet. Give a call on each part, the evidence for it, and what would change it.';
    /** @type {Record<string, Part>} */
    const found = {};
    for (const topic of TOPICS) {
      // A part that names the topic first, else one that mentions it; of
      // those, the one that gets furthest, so a heading line that names
      // 09:00 doesn't stand in for the row that makes the call.
      const free = parts.filter((p) => !Object.values(found).includes(p));
      const named = free.filter((p) => topic.find.test(p.name));
      const candidates = named.length ? named : free.filter((p) => topic.find.test(p.text));
      const part = candidates.reduce((best, p) => (best === null || missing(topic, p).length < missing(topic, best).length ? p : best), /** @type {Part | null} */ (null));
      if (!part) return `\`GO-NO-GO.md\` makes no call on ${topic.name}. Give it its own row or paragraph: the call, the evidence and what would change it.`;
      found[topic.key] = part;
    }
    for (const topic of TOPICS) {
      const part = /** @type {Part} */ (found[topic.key]);
      const said = quote(part.name.replace(/\*\*|__|`/g, ''));
      const gap = missing(topic, part)[0];
      if (gap === 'call') return `\`GO-NO-GO.md\`'s part on ${topic.name}, ${code(said)}, makes no call: go, hold or no-go?`;
      if (gap === 'evidence') return `\`GO-NO-GO.md\`'s call on ${topic.name}, ${code(said)}, names no evidence. What settles it: ${topic.needs}?`;
      if (gap === 'notices')
        return `\`GO-NO-GO.md\` calls the praline twist ready without naming the notices. Nine customers ordered one before the email: what tells them, and how do you know each was told once?`;
      if (gap === 'change')
        return `\`GO-NO-GO.md\` doesn't say what would change its call on ${topic.name}, ${code(said)}. Name what would make you decide again.`;
    }
    // The call on gift boxes must be what the order page does.
    const probe = probeOf(repo);
    const order = 'error' in probe && !('order' in probe) ? probe.error : failed(/** @type {Probe} */ (probe).order);
    if (order) return `The order page's script, \`website/order.js\`, stops with an error: ${quote(order)}.`;
    const page = /** @type {{ online: string[], rows: Record<string, string> }} */ (/** @type {Probe} */ (probe).order);
    // A row's call is its first cell when that names one: the rest is
    // evidence, where "phone-only" can be what the page was before.
    const boxPart = found.boxes;
    const box = boxPart === undefined ? '' : boxPart.name !== boxPart.text && CALL.test(boxPart.name) ? boxPart.name : boxPart.text;
    const onPage = page.online.filter((id) => /gift|box/i.test(id) || id === BOX);
    if (onPage.length) {
      for (const id of onPage) {
        const row = readPage(page.rows[id] ?? '').text;
        const missing = BOX_ALLERGENS.filter((a) => !row.toLowerCase().includes(a));
        if (missing.length) {
          const src = repo.read('website/order.js') ?? '';
          const n = lineOf(src, /item\.allergens/) ?? lineOf(src, /const allergens/);
          return `The order page offers the gift box with ${code(quote(row.split('\n').find((l) => /contains|allergens/i.test(l)) ?? row))}${n ? ` (\`website/order.js\`, line ${n})` : ''}: a customer can't see the almonds in its morning bun or the soya in its pains au chocolat. Hold gift boxes, or have the page work a box's allergens out from what it holds, with \`allergensOf\`.`;
        }
      }
      if (HELD.test(box)) return '`GO-NO-GO.md` holds gift boxes, but the order page still offers one. Take the box off the order page, or make the call go.';
      if (!/review/i.test(boxPart?.text ?? '')) return '`GO-NO-GO.md` lets gift boxes go online without naming a review of the order page\'s fix. Who checked it before 08:30?';
    } else if (!HELD.test(box)) return '`GO-NO-GO.md` lets gift boxes go online, but the order page offers none. Say they\'re held, and sold by phone.';
    return true;
  },
};

export const items = [hazelnut, kitchen, notices, overbooking, released, call];
