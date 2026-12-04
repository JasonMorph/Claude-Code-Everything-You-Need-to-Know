// The Local app's course tree (live Local, ticket L2): the repository's own
// files with a course from courses/<course>/ laid in place of the guide's
// own course, the layout that course's step files, pages and Checks are
// written for (its Checks import ../command.mjs from practice-template/
// checks/lessons/). courses/real-world stays where it is, as Questerm reads
// it there too. Every tool keys off a repo root, so building, serving and
// testing the Local app happen inside the tree:
//
//   npm run live -- <script> [args]   assemble, then npm run <script> in it
//   npm run live                       assemble only, and print the tree
//
// The tree is the working tree's tracked and untracked files git does not
// ignore, so an edit shows without a commit. A rerun copies only what
// changed and removes what is gone. It is committed once per assembly, so
// tools that ask git (the page renderer, the release ref) work in it. A
// release build (the Publish sets QUEST_RELEASE_TAG) also puts that tag on
// the tree's commit, so a tool that reads the tree at the release ref works
// in it too.
// node_modules is a folder of links: the repository's packages, but
// @quest/* to the tree's own workspaces, so nothing resolves back to the
// repository's course.
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isMain } from "./is-main.mjs";

/** The course the Local app plays (owner, 2026-12-02). */
export const LIVE_COURSE = "real-world";

/** The tree's marker: the course it holds and every path it copied. */
export const MARKER = "LIVE-TREE.json";

/**
 * The repository's own course files: the tree holds the course's in their
 * place. The guide's own lesson Checks go too, so no default course Check
 * sits beside the course's.
 */
export const REPLACED = [
  "course",
  "docs",
  "solutions",
  "practice-template/project",
  "practice-template/capstone",
  "practice-template/checks/lessons",
  "practice-template/lessons",
  "courses",
  "build",
];

// What a course folder holds that stays out of the tree: its own tests,
// tools and README run from the repository.
const COURSE_OWN = new Set(["test", "tools", "README.md"]);

const under = (path, prefix) =>
  path === prefix || path.startsWith(`${prefix}/`);

/** The repository's files the tree takes, as repository paths. */
function repoFiles(repoRoot) {
  const out = execFileSync(
    "git",
    [
      "-C",
      repoRoot,
      "ls-files",
      "-z",
      "--cached",
      "--others",
      "--exclude-standard",
    ],
    { encoding: "utf8", maxBuffer: 1 << 28 },
  );
  return out
    .split("\0")
    .filter(Boolean)
    .filter((path) => existsSync(join(repoRoot, path)))
    .filter((path) => !REPLACED.some((prefix) => under(path, prefix)));
}

/** The course's files, as [tree path, source path] pairs. */
function courseFiles(repoRoot, course) {
  const base = join(repoRoot, "courses", course);
  if (!existsSync(join(base, "course/manifest.json")))
    throw new Error(
      `courses/${course}/course/manifest.json is missing, so course ${course} cannot be laid.`,
    );
  const pairs = [];
  const walk = (dir) => {
    for (const entry of readdirSync(join(base, dir), { withFileTypes: true })) {
      const path = dir ? `${dir}/${entry.name}` : entry.name;
      if (!dir && COURSE_OWN.has(entry.name)) continue;
      if (entry.isDirectory()) walk(path);
      else pairs.push([path, join(base, path)]);
    }
  };
  walk("");
  return pairs;
}

/** Whether `to` already holds `from`'s bytes and mode. */
function same(from, to) {
  if (!existsSync(to)) return false;
  const a = statSync(from);
  const b = lstatSync(to);
  if (!b.isFile() || a.size !== b.size || (a.mode & 0o777) !== (b.mode & 0o777))
    return false;
  return readFileSync(from).equals(readFileSync(to));
}

function link(target, at) {
  try {
    if (lstatSync(at).isSymbolicLink() && readlinkSync(at) === target) return;
    rmSync(at, { recursive: true, force: true });
  } catch {
    // Nothing there yet.
  }
  mkdirSync(dirname(at), { recursive: true });
  symlinkSync(target, at);
}

/** The tree's node_modules: links to the repository's packages, @quest/* to the tree's own. */
function linkModules(repoRoot, out) {
  const from = join(repoRoot, "node_modules");
  if (!existsSync(from))
    throw new Error(
      "node_modules is missing: run npm ci in the repository first.",
    );
  const to = join(out, "node_modules");
  if (existsSync(to) && lstatSync(to).isSymbolicLink()) rmSync(to);
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from)) {
    if (name === "@quest") continue;
    link(join(from, name), join(to, name));
  }
  const workspaces = join(out, "quest");
  for (const name of readdirSync(workspaces)) {
    if (!existsSync(join(workspaces, name, "package.json"))) continue;
    link(join(workspaces, name), join(to, "@quest", name));
    const own = join(repoRoot, "quest", name, "node_modules");
    if (existsSync(own)) link(own, join(workspaces, name, "node_modules"));
  }
}

const GIT_ENV = {
  GIT_AUTHOR_NAME: "Live tree",
  GIT_AUTHOR_EMAIL: "live-tree@quest.invalid",
  GIT_AUTHOR_DATE: "2000-01-01T00:00:00Z",
  GIT_COMMITTER_NAME: "Live tree",
  GIT_COMMITTER_EMAIL: "live-tree@quest.invalid",
  GIT_COMMITTER_DATE: "2000-01-01T00:00:00Z",
};

function git(dir, args) {
  return execFileSync(
    "git",
    [
      "-c",
      "commit.gpgSign=false",
      "-c",
      "core.hooksPath=/dev/null",
      "-C",
      dir,
      ...args,
    ],
    {
      encoding: "utf8",
      env: { ...process.env, ...GIT_ENV },
      maxBuffer: 1 << 28,
    },
  ).trim();
}

/**
 * Assembles the tree at `out` (build/live by default) and returns what it
 * did: the tree, and how many files it copied and removed. With `tag`, the
 * tree's commit carries that tag.
 */
export function assembleLiveTree({
  repoRoot,
  course = LIVE_COURSE,
  out = join(repoRoot, "build/live"),
  tag,
} = {}) {
  const root = resolve(repoRoot);
  const tree = resolve(out);
  const files = new Map();
  for (const path of repoFiles(root)) files.set(path, join(root, path));
  for (const [path, source] of courseFiles(root, course))
    files.set(path, source);

  let was = [];
  try {
    const marker = JSON.parse(readFileSync(join(tree, MARKER), "utf8"));
    if (Array.isArray(marker.files)) was = marker.files;
  } catch {
    // A first assembly.
  }
  let removed = 0;
  for (const path of was)
    if (!files.has(path) && existsSync(join(tree, path))) {
      rmSync(join(tree, path), { force: true });
      removed += 1;
    }

  let copied = 0;
  for (const [path, source] of files) {
    const to = join(tree, path);
    if (same(source, to)) continue;
    mkdirSync(dirname(to), { recursive: true });
    rmSync(to, { force: true });
    copyFileSync(source, to);
    chmodSync(to, statSync(source).mode & 0o777);
    copied += 1;
  }
  const paths = [...files.keys()].sort();
  writeFileSync(
    join(tree, MARKER),
    `${JSON.stringify({ course, files: paths }, null, 1)}\n`,
  );
  linkModules(root, tree);

  if (!existsSync(join(tree, ".git"))) git(tree, ["init", "-q", "-b", "main"]);
  // The links stay out of its commit; its own outputs are ignored by the
  // repository's .gitignore, which it holds.
  writeFileSync(
    join(tree, ".git/info/exclude"),
    "/node_modules\n/quest/*/node_modules\n",
  );
  if (copied || removed || !hasHead(tree)) {
    git(tree, ["add", "-A"]);
    if (git(tree, ["status", "--porcelain"]))
      git(tree, ["commit", "-q", "-m", `Live tree: course ${course}`]);
  }
  if (tag) git(tree, ["update-ref", `refs/tags/${tag}`, "HEAD"]);
  return { tree, copied, removed };
}

function hasHead(dir) {
  try {
    git(dir, ["rev-parse", "--verify", "-q", "HEAD"]);
    return true;
  } catch {
    return false;
  }
}

function main() {
  const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));
  const [script, ...rest] = process.argv.slice(2);
  const { tree, copied, removed } = assembleLiveTree({
    repoRoot,
    tag: process.env.QUEST_RELEASE_TAG,
  });
  const where = relative(process.cwd(), tree) || ".";
  process.stderr.write(
    `Live tree ${where}: course ${LIVE_COURSE}, ${String(copied)} copied, ${String(removed)} removed.\n`,
  );
  if (!script) return;
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  const run = spawnSync(npm, ["run", script, "--", ...rest], {
    cwd: tree,
    stdio: "inherit",
    env: { ...process.env, INIT_CWD: process.env.INIT_CWD ?? process.cwd() },
  });
  process.exit(run.status ?? 1);
}

if (isMain(import.meta.url)) main();
