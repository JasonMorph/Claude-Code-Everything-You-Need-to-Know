// Runs the guide's course rules (quest/engine/test/content.test.mjs) on this
// course: assembles a guide tree with this course in place of the default
// one, as the Local app's does (npm run live, quest/release/src/live-tree.mjs)
// and Questerm's QSIM_COURSE build does, in a temporary folder, then runs the
// rules there. The tree is the working tree, so uncommitted edits are what
// is checked. The rules read the course they find: shared rules apply to
// both courses, the developer course's own only where its manifest is the
// guide's. Pass vitest arguments after the script (`-t <name>`, `--reporter`).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { COURSE, GUIDE } from './lay.mjs';

const { assembleLiveTree } = await import(pathToFileURL(join(GUIDE, 'quest/release/src/live-tree.mjs')).href);
const out = mkdtempSync(join(tmpdir(), 'fixit-course-rules-'));
assembleLiveTree({ repoRoot: GUIDE, course: basename(COURSE), out });
const run = spawnSync('npx', ['vitest', 'run', 'quest/engine/test/content.test.mjs', ...process.argv.slice(2)], { cwd: out, stdio: 'inherit' });
rmSync(out, { recursive: true, force: true });
process.exit(run.status ?? 1);
