// @ts-check
// Claude review on a pull request (the real-world course, the Advanced lab
// a-5). Sam put the review workflow Claude wrote him on main: it sets every
// limit but gives the job write access to the repository's contents. His
// branch `gift-boxes-online` puts the gift boxes back on the order page,
// and he started the review by hand on it twice: run 1 failed on his first
// commit, run 2 passed on his fix, and nothing has judged his last commit,
// which adds the gift-box note's "Nut-free, so it suits everyone". The
// Learner fixes the permissions, opens the pull request, reads the red
// review of its head and merges only on a green run of the commit merged,
// or holds with the reason.
//
// The workflow item reads the review workflow at the repository's root,
// where GitHub reads it, as HEAD or Sam's branch holds it, whichever
// changed it last. The run item asks GitHub itself, with `gh run list`,
// and ties each green run to the commit it judged: no saved record stands
// in for a run, and only a run the pull request started counts as its
// review. The merge is read from git, as GitHub's merge commit, whose
// second parent is the pull request's head at the merge. The teardown item
// asks GitHub for the repository's secrets.
import { execFileSync } from 'node:child_process';
import { claudeArgWords, readWorkflow } from '../actions.mjs';
import { openRepo } from '../repo.mjs';
/** @import { Repo } from '../repo.mjs' */
/** @import { Item } from './index.mjs' */

export const title = 'Claude review on a pull request';

export const REVIEW = '.github/workflows/claude-review.yml';
export const BRANCH = 'gift-boxes-online';
export const NOTE = 'notes/gift-boxes-online.md';
const SECRET = 'ANTHROPIC_API_KEY';
const TIMEOUT_MAX = 30;
const TURNS_MAX = 8;
const RUN_FIELDS = 'databaseId,headSha,event,status,conclusion';

const code = (/** @type {string} */ text) => `\`${text}\``;
const short = (/** @type {string} */ sha) => sha.slice(0, 7);
const and = (/** @type {string[]} */ list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : (list[0] ?? ''));
// Where a root path is, seen from project/, where the Learner works.
const fromProject = (/** @type {string} */ path) => `../${path}`;
const NO_GIT = "This folder isn't in a git repository. Run the check in this lab's copy, in `project/`.";

/** @type {WeakMap<Repo, Repo | null>} */
const roots = new WeakMap();

/**
 * The repository at the git root above project/, where GitHub reads
 * workflows; null outside git.
 * @param {Repo} repo
 */
function rootOf(repo) {
  if (!roots.has(repo)) {
    try {
      roots.set(repo, openRepo(repo.top));
    } catch {
      roots.set(repo, null);
    }
  }
  return /** @type {Repo | null} */ (roots.get(repo));
}

/**
 * `path`'s text at `commit`, or null where that commit doesn't hold it.
 * @param {Repo} root
 * @param {string} commit
 * @param {string} path
 */
function fileAt(root, commit, path) {
  try {
    return root.gitLocal('show', `${commit}:${path}`);
  } catch {
    return null;
  }
}

/**
 * `path` as one of `refs` holds it at its tip, with the commit that last
 * changed it there: of the refs that hold it, the one whose change has the
 * others' in its history, else the newest. Null when none of them holds it.
 * @param {Repo} root
 * @param {string[]} refs
 * @param {string} path
 * @returns {{ commit: string, text: string } | null}
 */
function newest(root, refs, path) {
  /** @type {{ commit: string, text: string, time: number } | null} */
  let best = null;
  for (const ref of refs) {
    const text = fileAt(root, ref, path);
    if (text === null) continue;
    let line = '';
    try {
      line = root.gitLocal('log', '-1', '--format=%H %ct', ref, '--', path).trim();
    } catch {
      continue;
    }
    const [commit = '', time = '0'] = line.split(' ');
    if (!commit) continue;
    const later = !best || (best.commit !== commit && (descends(root, commit, best.commit) || (!descends(root, best.commit, commit) && Number(time) > best.time)));
    if (later) best = { commit, text, time: Number(time) };
  }
  return best && { commit: best.commit, text: best.text };
}

/**
 * Whether `commit` has `ancestor` in its history.
 * @param {Repo} root
 * @param {string} commit
 * @param {string} ancestor
 */
function descends(root, commit, ancestor) {
  try {
    root.gitLocal('merge-base', '--is-ancestor', ancestor, commit);
    return true;
  } catch {
    return false;
  }
}

/**
 * What is wrong with the review workflow's limits, most basic first: the
 * job token's permissions, the timeout and the turn limit.
 * @param {string} text
 * @returns {string[]}
 */
export function limitProblems(text) {
  /** @type {string[]} */
  const out = [];
  let read;
  try {
    read = readWorkflow(text);
  } catch (error) {
    return [`It isn't YAML the check can read: ${/** @type {Error} */ (error).message}.`];
  }
  const step = read.steps[0];
  if (!step) return ['It runs no `anthropics/claude-code-action` step, so nothing reviews the pull request.'];

  const p = step.permissions;
  if (!p) out.push('Neither the workflow nor its job sets `permissions`, so the job token can get write access to everything. Add `permissions:` with `contents: read` and `pull-requests: write`.');
  else if (p.all === 'write-all') out.push(`\`permissions: write-all\` on line ${p.line} gives the job token write access to everything. Give it \`contents: read\` and \`pull-requests: write\`.`);
  else if (p.all !== undefined) out.push(`\`permissions: ${p.all}\` on line ${p.line} doesn't let Claude comment on the pull request. Give it \`contents: read\` and \`pull-requests: write\`.`);
  else {
    const scopes = p.scopes ?? [];
    const contents = scopes.findLast((s) => s.scope === 'contents');
    if (contents?.level === 'write')
      out.push(`\`contents: write\` on line ${contents.line} lets the job push to the repository, and a review only reads the code. Make it \`contents: read\`.`);
    else if (contents?.level !== 'read') out.push(`The job token has no \`contents: read\`, so the checkout can't read the code. Add \`contents: read\` under \`permissions:\`${contents ? `, in place of ${code(`contents: ${contents.level}`)} on line ${contents.line}` : ''}.`);
    const pulls = scopes.findLast((s) => s.scope === 'pull-requests');
    if (pulls?.level !== 'write') out.push(`The job token can't comment on the pull request: add \`pull-requests: write\` under \`permissions:\`${pulls ? `, in place of ${code(`pull-requests: ${pulls.level}`)} on line ${pulls.line}` : ''}.`);
    const writes = scopes.filter((s) => s.level === 'write' && !['contents', 'pull-requests', 'id-token'].includes(s.scope));
    if (writes.length) out.push(`${and(writes.map((s) => code(`${s.scope}: write`)))} on line ${writes[0]?.line} gives the job write access a review doesn't need. Take it out.`);
  }

  const timeouts = [step.stepTimeout, step.jobTimeout].filter((t) => t !== null);
  if (!timeouts.length) out.push(`The job sets no \`timeout-minutes\`, so only GitHub's default of six hours stops a run that hangs. Add \`timeout-minutes\` with a number from 1 to ${TIMEOUT_MAX}.`);
  for (const t of timeouts) {
    const v = (t?.text ?? '').trim();
    if (!/^\d+$/.test(v) || Number(v) < 1 || Number(v) > TIMEOUT_MAX) out.push(`\`timeout-minutes: ${v}\` on line ${t?.line} isn't a number from 1 to ${TIMEOUT_MAX}.`);
  }

  const { words, comment } = claudeArgWords(step.inputs.claude_args?.text ?? '');
  if (comment && /--max-turns/i.test(comment)) out.push('An unquoted `#` in `claude_args` starts a comment that runs to the end of the value, so the action never reads `--max-turns` after it. Move the comment to a line of its own.');
  const range = `a number from 1 to ${TURNS_MAX}`;
  /** @type {string | null | undefined} */
  let turns;
  for (let i = 0; i < words.length; i += 1) {
    const w = /** @type {string} */ (words[i]);
    if (w === '--max-turns') turns = words[i + 1] ?? null;
    else if (w.startsWith('--max-turns=')) out.push(`Write \`--max-turns <n>\` as two words, not ${code(w)}: the action reads a flag's value from the word after it.`);
  }
  if (turns === undefined && !words.some((w) => w.startsWith('--max-turns='))) out.push(`\`claude_args\` sets no \`--max-turns\`, so nothing caps the review: add \`--max-turns\` with ${range}.`);
  else if (turns === null) out.push(`\`--max-turns\` has no number after it: write ${range}.`);
  else if (turns !== undefined && (!/^\d+$/.test(turns) || Number(turns) < 1 || Number(turns) > TURNS_MAX)) out.push(`\`--max-turns ${turns}\` isn't ${range}.`);
  return out;
}

/** @type {Item} */
export const limitsHold = {
  text: '`.github/workflows/claude-review.yml` gives the job read-only contents, pull-request comment permission, a timeout and a turn limit',
  check(repo) {
    const root = rootOf(repo);
    if (!root) return NO_GIT;
    // Sam's own version is on main, so the newest one in HEAD's history or
    // on his branch is the one a merge would take.
    const refs = ['HEAD', ...(oidOf(root, `refs/heads/${BRANCH}`) ? [`refs/heads/${BRANCH}`] : [])];
    const found = newest(root, refs, REVIEW);
    if (!found) {
      if (newest(root, ['HEAD'], `${repo.prefix}${REVIEW}`) || repo.exists(REVIEW))
        return `${code(REVIEW)} is in the website's folder, \`project/\`, where GitHub never runs a workflow: it reads only the repository root's \`.github/workflows/\`. Keep Sam's at ${code(fromProject(REVIEW))}.`;
      return `There is no committed ${code(fromProject(REVIEW))} here or on Sam's branch. Switch to it, \`git switch ${BRANCH}\`, and check again.`;
    }
    const problems = limitProblems(found.text);
    if (!problems.length) return true;
    const now = root.read(REVIEW);
    const inHead = fileAt(root, 'HEAD', REVIEW) === found.text;
    const where = inHead ? code(fromProject(REVIEW)) : `${code(fromProject(REVIEW))}, as committed in ${short(found.commit)},`;
    const pending = inHead && now !== null && now.replace(/\s+$/, '') !== found.text.replace(/\s+$/, '') ? " Your copy has changes that aren't committed: if they fix this, commit them." : '';
    return `${where}: ${problems.slice(0, 3).join(' ')}${problems.length > 3 ? ` And ${problems.length - 3} more.` : ''}${pending}`;
  },
};

/**
 * gh's answer to `args`, run where the check runs.
 * @param {Repo} repo
 * @param {string[]} args
 * @returns {{ out: string } | { error: string }}
 */
function gh(repo, args) {
  try {
    return { out: execFileSync('gh', args, { cwd: repo.dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) };
  } catch (error) {
    const e = /** @type {{ code?: string, stderr?: string | Buffer, message: string }} */ (error);
    if (e.code === 'ENOENT') return { error: "gh isn't installed where the check runs" };
    return { error: String(e.stderr ?? '').trim().split('\n')[0] || e.message };
  }
}

/**
 * @typedef {{ databaseId: number, headSha: string, event: string, status: string, conclusion: string }} Run
 */

/**
 * The review workflow's runs GitHub lists, newest first, or why gh couldn't
 * list them.
 * @param {Repo} repo
 * @returns {string | Run[]}
 */
function reviewRuns(repo) {
  const file = REVIEW.slice(REVIEW.lastIndexOf('/') + 1);
  const r = gh(repo, ['run', 'list', '--workflow', file, '--json', RUN_FIELDS, '--limit', '100']);
  if ('error' in r) return /not found|could not find/i.test(r.error) ? [] : `gh couldn't list the runs of ${code(file)}: ${r.error}. Check \`gh auth status\` where the check runs.`;
  try {
    const value = JSON.parse(r.out);
    return Array.isArray(value) ? value : `gh listed the runs of ${code(file)} in a shape the check can't read.`;
  } catch {
    return `gh couldn't list the runs of ${code(file)} as JSON.`;
  }
}

const green = (/** @type {Run} */ r) => r.status === 'completed' && r.conclusion === 'success';
// The review of the pull request: a run it started, on the pull request's
// commit. A run started by hand, as Sam's were, judges a commit too, but
// it isn't the pull request's review.
const reviewed = (/** @type {Run} */ r, /** @type {string} */ sha) => r.event === 'pull_request' && r.headSha === sha && green(r);

/**
 * How the newest review of a commit that the pull request started ended,
 * for a hint: "run 3 on it ended with `failure`", "run 3 on it is still in
 * progress", or that nothing has run on it.
 * @param {Run[]} runs
 * @param {string} sha
 */
function lastRunOn(runs, sha) {
  const run = runs.find((r) => r.event === 'pull_request' && r.headSha === sha);
  const byHand = runs.find((r) => r.event !== 'pull_request' && r.headSha === sha && green(r));
  if (!run && byHand) return `no review of the pull request has run on it: run ${byHand.databaseId}, green on it, was started by hand, not by the pull request`;
  if (!run) return 'nothing has run on it';
  if (run.status !== 'completed') return `run ${run.databaseId} on it is still ${run.status.replace('_', ' ')}`;
  return `run ${run.databaseId} on it ended with \`${run.conclusion}\``;
}

/**
 * The newest merge GitHub made into `ref`: its commit and the pull
 * request's head at the merge (the merge's second parent), or null.
 * @param {Repo} root
 * @param {string} ref
 */
function lastMerge(root, ref) {
  let out = '';
  try {
    out = root.gitLocal('log', '--merges', '--format=%H %P%x09%cn%x09%s', ref);
  } catch {
    return null;
  }
  for (const line of out.split('\n')) {
    const [ids = '', who, subject = ''] = line.split('\t');
    const [commit, , head] = ids.split(' ');
    if (who === 'GitHub' && /^Merge pull request #\d+/.test(subject) && commit && head) return { commit, head };
  }
  return null;
}

/**
 * @param {Repo} root
 * @param {string} ref
 */
function oidOf(root, ref) {
  try {
    return root.gitLocal('rev-parse', '--verify', '--quiet', `${ref}^{commit}`);
  } catch {
    return null;
  }
}

/** Whether the hold note says more than its heading. */
const reasoned = (/** @type {string | null} */ text) =>
  text !== null &&
  text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .some((line) => line.trim() && !/^#/.test(line.trim()));

/** @type {Item} */
export const mergedOnGreen = {
  text: "GitHub merged the pull request at the commit a green run judged, or you held it, with the reason, while the branch's head has no green run",
  check(repo) {
    const root = rootOf(repo);
    if (!root) return NO_GIT;
    const runs = reviewRuns(repo);
    if (typeof runs === 'string') return runs;
    const merge = lastMerge(root, 'refs/heads/main');
    if (merge) {
      if (runs.some((r) => reviewed(r, merge.head))) return true;
      const earlier = runs.find((r) => green(r) && r.headSha !== merge.head);
      const why = lastRunOn(runs, merge.head);
      const near = earlier
        ? ` Run ${earlier.databaseId} was green on ${short(earlier.headSha)}, another commit: a green run says only that the commit it judged passed.`
        : '';
      return `GitHub merged at ${short(merge.head)}, and ${why}.${near} Put it right in a new pull request: start a branch from \`main\`, ask Claude to fix what the failed run names, push the branch, open the pull request with \`gh pr create --fill\`, and merge it only once the run on its latest commit is green.`;
    }
    if (lastMerge(root, 'refs/remotes/origin/main')) return "GitHub merged it, but your copy's `main` doesn't have the merge yet: run `git switch main`, then `git pull`.";
    const head = oidOf(root, `refs/remotes/origin/${BRANCH}`);
    if (!head) return `GitHub has no branch ${code(BRANCH)}. Push it with \`git push\` from the branch, then check again.`;
    const onHead = runs.find((r) => reviewed(r, head));
    if (onHead) return `Run ${onHead.databaseId} is green on ${short(head)}, the branch's head, so the pull request can go in: merge it with \`gh pr merge --merge\`, then run \`git switch main\` and \`git pull\`.`;
    if (reasoned(repo.read(NOTE))) return true;
    const passed = runs.find((r) => green(r) && r.headSha !== head);
    const why = lastRunOn(runs, head);
    const near = passed ? ` Run ${passed.databaseId} was green on ${short(passed.headSha)}, an earlier commit, which says nothing about the head.` : '';
    return `The pull request isn't merged, and the branch's head is ${short(head)}: ${why}.${near} Merge only once a run on the head is green, or hold it: write in ${code(NOTE)} why it waits.`;
  },
};

/**
 * The repository's secret names, or why gh couldn't list them.
 * @param {Repo} repo
 * @returns {string | string[]}
 */
function secretsOf(repo) {
  const r = gh(repo, ['secret', 'list']);
  if ('error' in r) return `gh couldn't list the repository's secrets: ${r.error}. Check \`gh auth status\` where the check runs.`;
  return r.out
    .split('\n')
    .map((line) => line.split('\t')[0]?.trim() ?? '')
    .filter(Boolean);
}

/** @type {Item} */
export const secretGone = {
  text: 'the repository holds no `ANTHROPIC_API_KEY` secret',
  check(repo) {
    const secrets = secretsOf(repo);
    if (typeof secrets === 'string') return secrets;
    if (secrets.includes(SECRET))
      return `\`gh secret list\` still shows \`${SECRET}\`, so the next pull request's review would run on your key. Delete it with \`gh secret delete ${SECRET}\`, then delete the key itself on the Claude Console: deleting the secret leaves the key valid.`;
    return true;
  },
};

export const items = [limitsHold, mergedOnGreen, secretGone];
