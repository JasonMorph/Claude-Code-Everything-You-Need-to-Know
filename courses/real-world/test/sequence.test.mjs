// The Fix-It course's own sequence: three levels of core lessons, each with
// its optional labs after its capstone. The guide's shared course rules run on it through
// tools/course-rules.mjs; these are the checks the developer course's own
// rules make of its sequence, made of this one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, GUIDE, layChecks } from '../tools/lay.mjs';

const engine = (p) => import(pathToFileURL(join(GUIDE, 'quest/engine/src', p)).href);
const { coursePath, parseLesson, parseManifest } = await engine('content.ts');
const { ruleTiers } = await engine('tiers.ts');
const { PROBES, probeError } = await engine('probes.ts');
const { lessons: checks } = await import(pathToFileURL(join(layChecks(), 'lessons/index.mjs')).href);

const manifest = parseManifest(JSON.parse(readFileSync(join(COURSE, 'course/manifest.json'), 'utf8')));
const PATH = coursePath(manifest);
const text = (p) => readFileSync(join(COURSE, p), 'utf8');
const contents = PATH.map((p) => parseLesson(text(`course/steps/${p.id}.md`), `${p.id}.md`, { manifest, checks, probes: { PROBES, probeError } }));
const byId = Object.fromEntries(PATH.map((p, i) => [p.id, contents[i]]));

// The course map's order (docs/curriculum-redesign/02-course-map.md in
// Questerm): each level's six core lessons, capstone last, then its optional
// labs. A lane that builds part of the course has a subset of it, in order.
const ORDER = {
  beginner: ['b-1', 'b-2', 'b-6', 'b-4', 'b-5', 'b-capstone', 'b-3'],
  intermediate: ['i-2', 'i-1', 'i-4', 'i-6', 'i-7', 'i-capstone', 'i-3', 'i-5', 'i-8'],
  advanced: ['a-2', 'a-8', 'a-7', 'a-9', 'a-6', 'a-capstone', 'a-1', 'a-3', 'a-4', 'a-5'],
};
const LABS = ['b-3', 'i-3', 'i-5', 'i-8', 'a-1', 'a-3', 'a-4', 'a-5'];

test("the lessons follow the course map's order, each in its own level, labs after the capstone", () => {
  const all = Object.values(ORDER).flat();
  const ids = PATH.map((p) => p.id);
  assert.deepEqual(ids, all.filter((id) => ids.includes(id)));
  for (const p of PATH) assert.ok(ORDER[p.level]?.includes(p.id), `${p.id} is in level ${p.level}`);
  for (const l of manifest.levels) assert.ok(ORDER[l.id], `level ${l.id}`);
  assert.ok(ids.includes('b-1') && ids.includes('b-capstone'));
});

test('the labs alone are optional: each lab\'s manifest entry says "optional": true, and no core lesson\'s does', () => {
  for (const p of PATH) {
    const lab = LABS.includes(p.id);
    assert.equal(Boolean(p.optional), lab, `${p.id} is ${lab ? 'a lab: give it "optional": true' : 'a core lesson, never optional'}`);
  }
});

test("each step's tier is the course rule's for this sequence, b-6 after b-1", () => {
  const off = [];
  contents.forEach((c, i) => {
    const rule = ruleTiers(contents, i);
    c.steps.forEach((s, k) => {
      if (s.tier !== rule[k]) off.push(`${PATH[i].id} ${s.id} is ${s.tier}; the rule says ${rule[k]}`);
    });
  });
  assert.deepEqual(off, []);
});

test('help fades: b-1 opens GUIDED, every capstone is all CHALLENGE', () => {
  const tiers = (id) => byId[id].steps.map((s) => s.tier);
  assert.equal(tiers('b-1')[0], 'guided');
  for (const { id } of PATH) if (id.endsWith('capstone')) assert.ok(tiers(id).every((t) => t === 'challenge'), `${id}: ${tiers(id).join(' ')}`);
});

test('warm-ups recall only a core lesson earlier in the course, and b-1 and the capstones have none', () => {
  const at = Object.fromEntries(PATH.map((p, i) => [p.id, i]));
  for (const { id } of PATH) {
    if (id === 'b-1' || id.endsWith('capstone')) assert.equal(byId[id].warmup.length, 0, `${id} has warm-ups`);
    for (const w of byId[id].warmup) {
      assert.ok(at[w.from] < at[id], `${id} ${w.id} recalls ${w.from}, which is not earlier`);
      assert.ok(!LABS.includes(w.from), `${id} ${w.id} recalls the optional lab ${w.from}`);
    }
  }
});

/** @param {string} dir */
const filesUnder = (dir) => {
  const out = [];
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else out.push(p);
    }
  };
  if (existsSync(dir)) walk(dir);
  return out;
};

// A lesson may start from an earlier lesson's Canonical end, as b-4 starts
// from b-6's corrected guide and the Intermediate kit from the lessons before
// it (the course map's starting states), but never from its own answer or a
// later lesson's; the shared template holds no answer.
const textOf = (p) => readFileSync(p).toString('utf8').trim();
/** A lesson's solution files, steps.sh aside, each with its lesson and text. */
const solutionFiles = (lesson) =>
  filesUnder(join(COURSE, 'solutions', lesson.id))
    .filter((p) => !p.endsWith('steps.sh'))
    .map((p) => ({ lesson, path: relative(COURSE, p), text: textOf(p) }));
/** A lesson's own prepared starting files, each with its text. */
const startFiles = (id) =>
  filesUnder(join(COURSE, 'practice-template/lessons', id, 'project')).map((p) => ({ path: relative(COURSE, p), text: textOf(p) }));

/**
 * Each of `lesson`'s starting files that is the text of one of `answers`
 * (its own solution's files and later lessons'), as "<start> is the solution
 * <answer>". A capstone of the lesson's own level is the one exception: it
 * starts again from its level's start and rebuilds every file, so an earlier
 * lesson holding a file the capstone's solution holds gives none of its
 * answer away (b-5 opens from the shop's menu and stylesheet before launch,
 * which b-capstone's end keeps). Any other match is an answer given away.
 */
function givenAway(lesson, starts, answers) {
  const rebuilds = (later) => later.id !== lesson.id && later.level === lesson.level && later.id.endsWith('capstone');
  return starts.flatMap((s) =>
    answers.filter((a) => a.text === s.text && !rebuilds(a.lesson)).map((a) => `${s.path} is the solution ${a.path}`),
  );
}

test("each lesson opens from its own prepared files, and no starting file is its own or a later lesson's solution", () => {
  const answersOf = (ids) => {
    const files = ids.flatMap((id) => filesUnder(join(COURSE, 'solutions', id))).filter((p) => !p.endsWith('steps.sh'));
    return new Map(files.map((p) => [readFileSync(p).toString('utf8').trim(), relative(COURSE, p)]));
  };
  const shared = filesUnder(join(COURSE, 'practice-template/project'));
  const all = answersOf(readdirSync(join(COURSE, 'solutions')));
  for (const p of shared) {
    const same = all.get(readFileSync(p).toString('utf8').trim());
    assert.equal(same, undefined, `${relative(COURSE, p)} is the solution ${same}`);
  }
  PATH.forEach((lesson, i) => {
    const starts = startFiles(lesson.id);
    assert.ok(starts.length > 0, `${lesson.id} has no prepared files`);
    assert.deepEqual(givenAway(lesson, starts, PATH.slice(i).flatMap(solutionFiles)), [], lesson.id);
  });
});

test("a starting file may be its own level's capstone's answer: b-5's starting files give none of b-capstone's away", () => {
  const b5 = PATH.find((p) => p.id === 'b-5');
  const capstone = PATH.find((p) => p.id === 'b-capstone');
  assert.deepEqual(givenAway(b5, startFiles('b-5'), solutionFiles(capstone)), []);
  // The pair as it stands: b-5's menu, the shop's before launch, is the capstone's end.
  const menu = { path: 'practice-template/lessons/b-5/project/website/menu.html', text: '<h1>Menu</h1>' };
  const end = { lesson: capstone, path: 'solutions/b-capstone/website/menu.html', text: '<h1>Menu</h1>' };
  assert.deepEqual(givenAway(b5, [menu], [end]), []);
});

test("any other match still gives an answer away: a later core lesson's or lab's, another level's capstone's, or the lesson's own", () => {
  const start = [{ path: 'practice-template/lessons/b-4/project/website/index.html', text: 'the answer' }];
  const answer = (id, level) => [{ lesson: { id, level }, path: `solutions/${id}/website/index.html`, text: 'the answer' }];
  const b4 = { id: 'b-4', level: 'beginner' };
  assert.deepEqual(givenAway(b4, start, answer('b-5', 'beginner')), [
    'practice-template/lessons/b-4/project/website/index.html is the solution solutions/b-5/website/index.html',
  ]);
  assert.equal(givenAway(b4, start, answer('b-4', 'beginner')).length, 1);
  assert.equal(givenAway(b4, start, answer('b-3', 'beginner')).length, 1);
  assert.equal(givenAway(b4, start, answer('i-capstone', 'intermediate')).length, 1);
  assert.equal(givenAway({ id: 'b-capstone', level: 'beginner' }, start, answer('b-capstone', 'beginner')).length, 1);
  assert.deepEqual(givenAway(b4, start, answer('b-capstone', 'beginner')), []);
});

test("each stamp is truthful: checked against the documentation, not yet re-run, and the page's sub line agrees", () => {
  for (const { id, page } of PATH) {
    const stamp = byId[id].stamp;
    assert.match(stamp, /^Verified against Claude Code v\d+\.\d+\.\d+ \(stable\) documentation on \d{4}-\d{2}-\d{2}, not yet re-run in a real session$/);
    assert.ok(text(page).split('\n')[2].includes(stamp), `${page} gives another stamp`);
  }
});

test("each core lesson's page gives its place in its level, Lesson N of 6, a numbered page's file name starts with N, and a lab's page says Optional lab", () => {
  const off = [];
  for (const { id, level, page } of PATH) {
    if (LABS.includes(id)) {
      if (!text(page).split('\n')[2].includes(' · Optional lab · ')) off.push(`${page}'s sub line doesn't say Optional lab`);
      continue;
    }
    const core = ORDER[level].filter((l) => !LABS.includes(l));
    const n = core.indexOf(id) + 1;
    const place = `Lesson ${n} of ${core.length}`;
    if (!text(page).split('\n')[2].includes(place)) off.push(`${page}'s sub line doesn't say ${place}`);
    const prefix = /^(\d+)-/.exec(page.split('/').at(-1) ?? '')?.[1];
    if (prefix !== undefined && Number(prefix) !== n) off.push(`${page} is numbered ${prefix}, but ${id} is lesson ${n}`);
  }
  assert.deepEqual(off, []);
});
