// The Local app's course tree (npm run live): a fixture repository with a
// default course and a second one under courses/, assembled, reassembled
// after edits, and its links checked.
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { afterAll, expect, test } from "vitest";
import { assembleLiveTree, MARKER } from "../src/live-tree.mjs";
import { removeTemp, tempDir } from "./pages-fixture";

afterAll(removeTemp);

const put = (root: string, path: string, body = path) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), body);
};

const git = (dir: string, ...args: string[]) =>
  execFileSync(
    "git",
    [
      "-c",
      "commit.gpgSign=false",
      "-c",
      "core.hooksPath=/dev/null",
      // CI's runner has no git identity of its own.
      "-c",
      "user.name=Live tree test",
      "-c",
      "user.email=live-tree-test@quest.invalid",
      "-C",
      dir,
      ...args,
    ],
    { encoding: "utf8" },
  ).trim();

function fixtureRepo(): string {
  const repo = tempDir("live-tree-repo-");
  git(repo, "init", "-q", "-b", "main");
  put(repo, ".gitignore", "node_modules/\n/build/\nquest/*/dist/\n");
  put(repo, "package.json", '{"workspaces":["quest/*"]}\n');
  put(repo, "quest/engine/package.json", '{"name":"@quest/engine"}\n');
  put(repo, "quest/engine/src/index.ts", "export {};\n");
  put(repo, "quest/engine/dist/course.json", "built\n");
  put(repo, "course/manifest.json", '{"default":true}\n');
  put(repo, "course/steps/b-1.md", "default step\n");
  put(repo, "docs/beginner/01-install.md", "the guide's page\n");
  put(repo, "solutions/b-1/steps.sh", "default solution\n");
  put(repo, "practice-template/checks/repo.mjs", "shared module\n");
  put(repo, "practice-template/checks/lessons/old-only.mjs", "default check\n");
  put(repo, "practice-template/project/README.md", "default starter\n");
  put(repo, "courses/fix/course/manifest.json", '{"fix":true}\n');
  put(repo, "courses/fix/course/steps/b-1.md", "fix step\n");
  put(repo, "courses/fix/docs/beginner/01-start.md", "fix page\n");
  put(
    repo,
    "courses/fix/practice-template/checks/lessons/b-1.mjs",
    "fix check\n",
  );
  put(
    repo,
    "courses/fix/practice-template/lessons/b-1/project/run.sh",
    "#!/bin/sh\n",
  );
  chmodSync(
    join(repo, "courses/fix/practice-template/lessons/b-1/project/run.sh"),
    0o755,
  );
  put(repo, "courses/fix/solutions/b-1/steps.sh", "fix solution\n");
  put(repo, "courses/fix/test/b-1.test.mjs", "course test\n");
  put(repo, "courses/fix/tools/index.mjs", "course tool\n");
  put(repo, "courses/fix/README.md", "course readme\n");
  put(repo, "node_modules/left-pad/index.js", "module.exports = 1;\n");
  mkdirSync(join(repo, "node_modules/@quest"), { recursive: true });
  execFileSync("ln", [
    "-s",
    "../../quest/engine",
    join(repo, "node_modules/@quest/engine"),
  ]);
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "fixture");
  put(repo, "notes-untracked.md", "an untracked file git does not ignore\n");
  return repo;
}

test("the tree holds the repository with the course in place of the default course, and links its own workspaces", () => {
  const repo = fixtureRepo();
  const { tree, copied, removed } = assembleLiveTree({
    repoRoot: repo,
    course: "fix",
  });
  expect(tree).toBe(join(repo, "build/live"));
  expect(removed).toBe(0);
  expect(copied).toBeGreaterThan(0);
  const read = (path: string) => readFileSync(join(tree, path), "utf8");

  expect(read("course/manifest.json")).toBe('{"fix":true}\n');
  expect(read("course/steps/b-1.md")).toBe("fix step\n");
  expect(read("docs/beginner/01-start.md")).toBe("fix page\n");
  expect(existsSync(join(tree, "docs/beginner/01-install.md"))).toBe(false);
  expect(read("solutions/b-1/steps.sh")).toBe("fix solution\n");
  expect(read("practice-template/checks/lessons/b-1.mjs")).toBe("fix check\n");
  expect(
    existsSync(join(tree, "practice-template/checks/lessons/old-only.mjs")),
  ).toBe(false);
  expect(read("practice-template/checks/repo.mjs")).toBe("shared module\n");
  expect(existsSync(join(tree, "practice-template/project"))).toBe(false);
  expect(
    statSync(join(tree, "practice-template/lessons/b-1/project/run.sh")).mode &
      0o777,
  ).toBe(0o755);
  // The course's own tests, tools and README stay in the repository.
  expect(existsSync(join(tree, "test"))).toBe(false);
  expect(existsSync(join(tree, "tools"))).toBe(false);
  expect(existsSync(join(tree, "courses"))).toBe(false);
  expect(read("notes-untracked.md")).toContain("untracked");
  expect(existsSync(join(tree, "quest/engine/dist"))).toBe(false);

  expect(lstatSync(join(tree, "node_modules")).isSymbolicLink()).toBe(false);
  expect(realpathSync(join(tree, "node_modules/left-pad"))).toBe(
    realpathSync(join(repo, "node_modules/left-pad")),
  );
  expect(realpathSync(join(tree, "node_modules/@quest/engine"))).toBe(
    realpathSync(join(tree, "quest/engine")),
  );

  expect(git(tree, "status", "--porcelain")).toBe("");
  expect(git(tree, "log", "--format=%s")).toBe("Live tree: course fix");
  const marker = JSON.parse(read(MARKER)) as {
    course: string;
    files: string[];
  };
  expect(marker.course).toBe("fix");
  expect(marker.files).toContain("course/steps/b-1.md");
  expect(
    marker.files.filter((path) => /^(courses|build)\//.test(path)),
  ).toEqual([]);
});

test("a rerun copies only what changed, removes what is gone and commits once more", () => {
  const repo = fixtureRepo();
  assembleLiveTree({ repoRoot: repo, course: "fix" });
  expect(assembleLiveTree({ repoRoot: repo, course: "fix" })).toMatchObject({
    copied: 0,
    removed: 0,
  });

  put(repo, "courses/fix/course/steps/b-1.md", "fix step, edited\n");
  rmSync(join(repo, "notes-untracked.md"));
  const again = assembleLiveTree({ repoRoot: repo, course: "fix" });
  expect(again).toMatchObject({ copied: 1, removed: 1 });
  expect(readFileSync(join(again.tree, "course/steps/b-1.md"), "utf8")).toBe(
    "fix step, edited\n",
  );
  expect(existsSync(join(again.tree, "notes-untracked.md"))).toBe(false);
  expect(git(again.tree, "rev-list", "--count", "HEAD")).toBe("2");
  expect(git(again.tree, "status", "--porcelain")).toBe("");
});

test("a release build's tag is on the tree's commit, and follows it on a rerun", () => {
  const repo = fixtureRepo();
  const { tree } = assembleLiveTree({
    repoRoot: repo,
    course: "fix",
    tag: "v2099.01",
  });
  expect(git(tree, "rev-parse", "v2099.01^{commit}")).toBe(
    git(tree, "rev-parse", "HEAD"),
  );
  expect(git(tree, "ls-tree", "-r", "--name-only", "v2099.01")).toContain(
    "course/steps/b-1.md",
  );

  put(repo, "courses/fix/course/steps/b-1.md", "fix step, edited\n");
  assembleLiveTree({ repoRoot: repo, course: "fix", tag: "v2099.01" });
  expect(git(tree, "show", "v2099.01:course/steps/b-1.md")).toBe(
    "fix step, edited",
  );
  expect(git(tree, "rev-parse", "v2099.01^{commit}")).toBe(
    git(tree, "rev-parse", "HEAD"),
  );
});

test("a course without a manifest is refused before anything is written", () => {
  const repo = fixtureRepo();
  expect(() => assembleLiveTree({ repoRoot: repo, course: "missing" })).toThrow(
    /courses\/missing\/course\/manifest\.json is missing/,
  );
  expect(existsSync(join(repo, "build/live"))).toBe(false);
});
