// @ts-check
// Lays a Lesson's practice origin, where its `origin.json` asks for one: a
// bare repository at `.practice/origin.git` inside the Lesson's project
// folder, which stands in for the team's GitHub repository. The project's
// first commit goes to its `main`; then each branch's commits, applied from
// their patches at their authors' names and dates, are pushed and tracked,
// and the project is left on a clean `main`. Each of origin.json's `runs`
// is run on the commit it names (ci.mjs), and with `runs` the origin runs
// the tests on every later push, as its post-receive hook. The remote's
// address is relative, so the folder may move. Nothing here reaches the
// network; the host runs it with no git setting of the Learner's.
//
//   node lay-origin.mjs <project> <lesson folder>
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runOnce } from './ci.mjs';

export const ORIGIN = '.practice/origin.git';
const HERE = fileURLToPath(new URL('.', import.meta.url));

/**
 * @typedef {{ patch: string, message: string, author: string, date: string }} OriginCommit
 * @typedef {{ name: string, commits: OriginCommit[] }} OriginBranch
 * @typedef {{ branch: string, commit: number, event: string }} OriginRun
 * @typedef {{ branches: OriginBranch[], runs?: OriginRun[] }} OriginSpec
 */

/** What a run's note says started it. */
const EVENTS = /** @type {Record<string, string>} */ ({ workflow_dispatch: 'started by hand', push: 'push', pull_request: 'pull request' });

/**
 * Lays the origin of the Lesson in `lesson` for the project at `project`;
 * false when the Lesson has no origin.json. Its git runs with `env`.
 * @param {string} project
 * @param {string} lesson
 * @param {NodeJS.ProcessEnv} [base]
 */
export function layOrigin(project, lesson, base = process.env) {
  const specFile = join(lesson, 'origin.json');
  if (!existsSync(specFile)) return false;
  /** @type {OriginSpec} */
  const spec = JSON.parse(readFileSync(specFile, 'utf8'));
  const bare = join(project, ORIGIN);
  /**
   * @param {string} cwd
   * @param {string[]} args
   * @param {Record<string, string>} [env]
   */
  const git = (cwd, args, env = {}) => {
    const run = spawnSync('git', ['-c', 'init.defaultBranch=main', ...args], { cwd, encoding: 'utf8', env: { ...base, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    if (run.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${(run.stderr || '').trim()}`);
    return run.stdout.trim();
  };

  mkdirSync(bare, { recursive: true });
  git(bare, ['init', '-q', '--bare']);
  git(project, ['remote', 'add', 'origin', ORIGIN]);
  git(project, ['push', '-q', '-u', 'origin', 'main']);
  // Cached, as a clone has it: `claude --worktree` branches from origin/HEAD.
  git(project, ['remote', 'set-head', 'origin', 'main']);

  /** @type {Record<string, string[]>} each branch's commits, oldest first */
  const made = {};
  for (const branch of spec.branches) {
    if (branch.name !== 'main') git(project, ['switch', '-q', '-c', branch.name]);
    made[branch.name] = [];
    for (const c of branch.commits) {
      const [, name = '', email = ''] = /^(.+) <(.+)>$/.exec(c.author) ?? [];
      const when = `${c.date}:00`;
      git(project, ['apply', '--whitespace=nowarn', join(lesson, c.patch)]);
      git(project, ['add', '-A']);
      git(project, ['commit', '-q', '-m', c.message], {
        GIT_AUTHOR_NAME: name,
        GIT_AUTHOR_EMAIL: email,
        GIT_COMMITTER_NAME: name,
        GIT_COMMITTER_EMAIL: email,
        GIT_AUTHOR_DATE: when,
        GIT_COMMITTER_DATE: when,
      });
      made[branch.name]?.push(git(project, ['rev-parse', 'HEAD']));
    }
    git(project, ['push', '-q', '-u', 'origin', branch.name]);
    if (branch.name !== 'main') git(project, ['switch', '-q', 'main']);
  }

  if (spec.runs) {
    for (const run of spec.runs) {
      const sha = made[run.branch]?.[run.commit - 1];
      if (!sha) throw new Error(`origin.json: ${run.branch} has no commit ${run.commit}`);
      runOnce(bare, sha, EVENTS[run.event] ?? run.event);
    }
    const hooks = join(bare, 'hooks');
    mkdirSync(hooks, { recursive: true });
    copyFileSync(join(HERE, 'ci.mjs'), join(hooks, 'ci.mjs'));
    writeFileSync(join(hooks, 'post-receive'), '#!/bin/sh\n# The practice origin\'s workflow run: the tests on each pushed branch.\nexec node "$(dirname "$0")/ci.mjs" post-receive\n');
    chmodSync(join(hooks, 'post-receive'), 0o755);
    // Its own hooks, whatever core.hooksPath the Learner's settings name.
    git(bare, ['config', 'core.hooksPath', 'hooks']);
    // A glob: a fetch before the first run, when the origin has no notes
    // yet, still works.
    git(project, ['config', '--add', 'remote.origin.fetch', '+refs/notes/*:refs/notes/*']);
    git(project, ['config', 'notes.displayRef', 'refs/notes/runs']);
    git(project, ['fetch', '-q', 'origin']);
  }
  // A new branch's first `git push` sets its upstream, as on GitHub's
  // suggestion.
  git(project, ['config', 'push.autoSetupRemote', 'true']);
  return true;
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) {
  const [project, lesson] = process.argv.slice(2);
  if (!project || !lesson) {
    process.stderr.write('usage: node lay-origin.mjs <project> <lesson folder>\n');
    process.exit(2);
  }
  layOrigin(resolve(project), resolve(lesson));
}
