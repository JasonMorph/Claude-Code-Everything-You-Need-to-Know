// project-copy.mjs, the one way a Check runs the project's own code: a copy
// in the system's temporary folder without git, packages, the app's state
// or any `.env` file but `.env.example`, run with only the variables a run
// needs and a home of its own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { layChecks } from '../tools/lay.mjs';

const checks = layChecks();
const { copyForCheck, projectSpawn, removeCopy, runProjectCode } = await import(pathToFileURL(join(checks, 'lessons/project-copy.mjs')).href);
test.after(() => rmSync(join(checks, '..'), { recursive: true, force: true }));

/** A project folder holding `files`. @param {Record<string, string>} files */
function project(files) {
  const dir = mkdtempSync(join(tmpdir(), 'project-copy-test-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}

test('the copy leaves out git, packages, the app state and every .env file but .env.example, at any depth', () => {
  const dir = project({
    'index.html': '<p>hi</p>\n',
    '.env': 'TILL_API_KEY=secret\n',
    '.env.local': 'X=1\n',
    '.env.example': 'TILL_API_KEY=\n',
    'api/.env': 'X=1\n',
    'api/.env.production': 'X=1\n',
    'api/orders.js': 'export {};\n',
    '.git/HEAD': 'ref: refs/heads/main\n',
    'node_modules/x/index.js': '\n',
    '.practice/project.json': '{}\n',
    '.claude/settings.json': '{}\n',
  });
  const copy = copyForCheck(dir, { leave: ['.claude'] });
  try {
    const files = readdirSync(copy, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => join(e.parentPath, e.name).slice(copy.length + 1).replaceAll('\\', '/'))
      .sort();
    assert.deepEqual(files, ['.env.example', 'api/orders.js', 'index.html']);
    assert.ok(copy.startsWith(tmpdir()));
  } finally {
    removeCopy(copy);
    rmSync(dir, { recursive: true, force: true });
  }
  assert.equal(existsSync(copy), false);
});

test("the project's code sees no key, token or variable of the Learner's shell, and a home of its own", () => {
  const keep = { ...process.env };
  Object.assign(process.env, { ANTHROPIC_API_KEY: 'sk-test', GH_TOKEN: 'gh-test', CLAUDE_CONFIG_DIR: '/somewhere', SOME_SHELL_VAR: 'x' });
  const dir = project({ 'show.mjs': 'process.stdout.write(JSON.stringify({ env: process.env, cwd: process.cwd() }));\n' });
  const copy = copyForCheck(dir);
  try {
    for (const run of [
      runProjectCode(copy, 'node', ['show.mjs'], { timeout: 20_000, tz: 'UTC' }),
      projectSpawn(copy, process.execPath, ['show.mjs'], { timeout: 20_000, extra: { CLAUDE_PROJECT_DIR: copy } }),
    ]) {
      assert.equal(run.status, 0, run.stderr);
      const { env } = JSON.parse(run.stdout);
      for (const name of ['ANTHROPIC_API_KEY', 'GH_TOKEN', 'CLAUDE_CONFIG_DIR', 'SOME_SHELL_VAR', 'NODE_TEST_CONTEXT']) assert.equal(env[name], undefined, name);
      assert.equal(env.HOME, `${copy}-home`);
      assert.ok(env.PATH);
    }
    assert.equal(existsSync(`${copy}-home`), false, 'the home goes with the run');
  } finally {
    for (const name of Object.keys(process.env)) if (!(name in keep)) delete process.env[name];
    Object.assign(process.env, keep);
    removeCopy(copy);
    rmSync(dir, { recursive: true, force: true });
  }
});
