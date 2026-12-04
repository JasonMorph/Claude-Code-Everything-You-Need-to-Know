// Lesson folders (live Local, L5): each Lesson's starting files laid in the
// copy's project/ as a git repository of its own, a Lesson's folder kept
// while another is on screen, Start again, and nothing ever deleted.
import { afterAll, expect, test } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { RESTORE } from "../src/inert-names.ts";
import {
  lessonFolders,
  lessonLaid,
  PROJECT_GITIGNORE,
  START_COMMIT,
} from "../src/lesson-folders.ts";

const made = [];
afterAll(() => {
  for (const dir of made) {
    // A test leaves an unreadable file behind.
    execFileSync("chmod", ["-R", "u+rwX", dir]);
    rmSync(dir, { recursive: true, force: true });
  }
});
const temp = (prefix) => {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  made.push(dir);
  return dir;
};
const put = (root, path, body = path) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), body);
};
const read = (root, path) => readFileSync(join(root, path), "utf8");
const git = (dir, ...args) =>
  execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" }).trim();

// Two Lessons' starting files, under inert names as the guide keeps them.
function course() {
  const source = temp("lessons-");
  put(source, "b-1/project/website/index.html", "<h1>Juniper</h1>\n");
  put(source, "b-1/project/dot-claude/settings.json", "{}\n");
  put(source, "b-1/project/CLAUDE.example.md", "# The bakery\n");
  put(source, "b-1/project/run.sh", "#!/bin/sh\n");
  chmodSync(join(source, "b-1/project/run.sh"), 0o755);
  put(source, "b-2/project/menu.json", "{}\n");
  put(source, "b-2/project/dot-gitignore", ".practice/\nnode_modules/\n.env\n");
  return source;
}
const project = (root) => join(root, "project");
const held = (root) => JSON.parse(read(root, ".practice/project.json")).lesson;

test("lessonLaid names the Lesson laid in project/, and null where none was or the marker is unreadable", () => {
  const root = temp("copy-");
  expect(lessonLaid(root)).toBe(null);
  lessonFolders(root, course()).show("b-2");
  expect(lessonLaid(root)).toBe("b-2");
  writeFileSync(join(root, ".practice/project.json"), "{not json");
  expect(lessonLaid(root)).toBe(null);
});

test("a course with no lesson folders lays nothing", () => {
  expect(lessonFolders(temp("copy-"), join(tmpdir(), "no-such-lessons"))).toBe(
    null,
  );
});

test("a Lesson's starting files are laid live-named, as one clean commit by the Practice Learner", () => {
  const root = temp("copy-");
  lessonFolders(root, course()).show("b-1");
  const p = project(root);
  expect(read(p, "website/index.html")).toBe("<h1>Juniper</h1>\n");
  expect(read(p, ".claude/settings.json")).toBe("{}\n");
  expect(read(p, "CLAUDE.md")).toBe("# The bakery\n");
  expect(existsSync(join(p, "dot-claude"))).toBe(false);
  expect(statSync(join(p, "run.sh")).mode & 0o777).toBe(0o755);
  expect(read(p, ".gitignore")).toBe(PROJECT_GITIGNORE);
  expect(git(p, "log", "--format=%an <%ae>|%s")).toBe(
    `Practice Learner <learner@example.invalid>|${START_COMMIT}`,
  );
  expect(git(p, "branch", "--show-current")).toBe("main");
  expect(git(p, "status", "--porcelain")).toBe("");
  expect(git(p, "rev-parse", "--show-toplevel")).toBe(
    execFileSync("realpath", [p], { encoding: "utf8" }).trim(),
  );
  expect(held(root)).toBe("b-1");
});

test("a Lesson's own .gitignore replaces the default one", () => {
  const root = temp("copy-");
  lessonFolders(root, course()).show("b-2");
  expect(read(project(root), ".gitignore")).toContain(".env");
});

test("another Lesson sets the folder aside with its work, and coming back restores it", () => {
  const root = temp("copy-");
  const folders = lessonFolders(root, course());
  folders.show("b-1");
  put(project(root), "website/index.html", "<h1>Juniper, edited</h1>\n");
  folders.show("b-2");
  expect(existsSync(join(project(root), "menu.json"))).toBe(true);
  expect(read(root, ".practice/lessons/b-1/project/website/index.html")).toBe(
    "<h1>Juniper, edited</h1>\n",
  );
  folders.show("b-1");
  expect(read(project(root), "website/index.html")).toBe(
    "<h1>Juniper, edited</h1>\n",
  );
  expect(
    existsSync(join(root, ".practice/lessons/b-2/project/menu.json")),
  ).toBe(true);
  expect(held(root)).toBe("b-1");
});

test("showing the Lesson already laid changes nothing, and a new host reads which one it is", () => {
  const source = course();
  const root = temp("copy-");
  lessonFolders(root, source).show("b-1");
  put(project(root), "notes.md", "mine\n");
  lessonFolders(root, source).show("b-1");
  expect(read(project(root), "notes.md")).toBe("mine\n");
  expect(existsSync(join(root, ".practice/lessons"))).toBe(false);
});

test("Start again keeps each earlier folder as before-reset-N and lays fresh files", () => {
  const root = temp("copy-");
  const folders = lessonFolders(root, course());
  folders.show("b-1");
  put(project(root), "notes.md", "first try\n");
  folders.reset("b-1");
  expect(existsSync(join(project(root), "notes.md"))).toBe(false);
  expect(git(project(root), "status", "--porcelain")).toBe("");
  put(project(root), "notes.md", "second try\n");
  folders.reset("b-1");
  expect(read(root, ".practice/lessons/b-1/before-reset-1/notes.md")).toBe(
    "first try\n",
  );
  expect(read(root, ".practice/lessons/b-1/before-reset-2/notes.md")).toBe(
    "second try\n",
  );
});

test("a project/ no Lesson laid is kept as an earlier project", () => {
  const root = temp("copy-");
  put(root, "project/README.md", "the default course's starter\n");
  lessonFolders(root, course()).show("b-1");
  expect(read(root, ".practice/lessons/earlier-project-1/README.md")).toBe(
    "the default course's starter\n",
  );
});

test("a Lesson with no starting files of its own lays nothing", () => {
  const root = temp("copy-");
  lessonFolders(root, course()).show("b-9");
  expect(existsSync(project(root))).toBe(false);
});

test("a lay that fails sets its half-made folder aside, and the next show lays again", () => {
  const source = course();
  const root = temp("copy-");
  const folders = lessonFolders(root, source);
  chmodSync(join(source, "b-1/project/CLAUDE.example.md"), 0o000);
  expect(() => folders.show("b-1")).toThrow();
  expect(existsSync(project(root))).toBe(false);
  expect(existsSync(join(root, ".practice/lessons/b-1/failed-1"))).toBe(true);
  chmodSync(join(source, "b-1/project/CLAUDE.example.md"), 0o644);
  folders.show("b-1");
  expect(read(project(root), "CLAUDE.md")).toBe("# The bakery\n");
  expect(held(root)).toBe("b-1");
});

test("no GIT_ variable or git config of the Learner's reaches the lay", () => {
  const root = temp("copy-");
  const elsewhere = temp("elsewhere-");
  git(elsewhere, "init", "-q");
  const keep = { ...process.env };
  Object.assign(process.env, {
    GIT_DIR: join(elsewhere, ".git"),
    GIT_CONFIG_COUNT: "1",
    GIT_CONFIG_KEY_0: "commit.gpgSign",
    GIT_CONFIG_VALUE_0: "true",
    GIT_AUTHOR_NAME: "Someone Else",
  });
  try {
    lessonFolders(root, course()).show("b-1");
  } finally {
    for (const name of Object.keys(process.env))
      if (!(name in keep)) delete process.env[name];
    Object.assign(process.env, keep);
  }
  expect(existsSync(join(project(root), ".git"))).toBe(true);
  expect(git(project(root), "log", "--format=%an")).toBe("Practice Learner");
  expect(() => git(elsewhere, "rev-parse", "HEAD")).toThrow();
});

// Every Fix-It Lesson's own starting files, as the Local app lays them.
const FIX_IT = fileURLToPath(
  new URL(
    "../../../courses/real-world/practice-template/lessons",
    import.meta.url,
  ),
);
const walk = (dir, rel = "") =>
  readdirSync(join(dir, rel), { withFileTypes: true }).flatMap((e) => {
    const path = rel ? `${rel}/${e.name}` : e.name;
    if (e.name === ".git") return [];
    return e.isDirectory() ? [path, ...walk(dir, path)] : [path];
  });

test("no NODE_ variable of the Learner's reaches the Node that lays the origin", () => {
  const root = temp("copy-");
  const elsewhere = temp("elsewhere-");
  const marker = join(elsewhere, "loaded");
  const extra = join(elsewhere, "extra.cjs");
  writeFileSync(
    extra,
    `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "");\n`,
  );
  const keep = { ...process.env };
  process.env.NODE_OPTIONS = `--require ${extra}`;
  try {
    lessonFolders(root, FIX_IT).show("a-5");
  } finally {
    for (const name of Object.keys(process.env))
      if (!(name in keep)) delete process.env[name];
    Object.assign(process.env, keep);
  }
  expect(git(project(root), "rev-parse", "--abbrev-ref", "origin/HEAD")).toBe(
    "origin/main",
  );
  expect(existsSync(marker)).toBe(false);
});

test("every Fix-It Lesson lays clean, live-named, and ignoring .practice/ and node_modules/", () => {
  const lessons = readdirSync(FIX_IT).filter((id) =>
    existsSync(join(FIX_IT, id, "project")),
  );
  expect(lessons.length).toBe(26);
  const root = temp("copy-");
  const folders = lessonFolders(root, FIX_IT);
  for (const id of lessons) {
    folders.show(id);
    const p = project(root);
    expect(git(p, "status", "--porcelain"), id).toBe("");
    expect(
      git(p, "rev-list", "--count", "--author=Practice Learner", "HEAD"),
      id,
    ).toBe("1");
    const inert = walk(p).filter((path) =>
      Object.hasOwn(RESTORE, path.split("/").at(-1)),
    );
    expect(inert, id).toEqual([]);
    const ignored = read(p, ".gitignore").split(/\r?\n/);
    expect(ignored, id).toEqual(
      expect.arrayContaining([".practice/", "node_modules/"]),
    );
  }
  expect(readdirSync(join(root, ".practice/lessons")).length).toBe(25);
}, 60_000);

test("a Lesson with an origin.json gets its practice origin: Sam's branches pushed and tracked, his runs as notes, a clean main", () => {
  const root = temp("copy-");
  lessonFolders(root, FIX_IT).show("a-5");
  const p = project(root);
  expect(git(p, "status", "--porcelain")).toBe("");
  expect(git(p, "branch", "--show-current")).toBe("main");
  expect(git(p, "remote", "get-url", "origin")).toBe(".practice/origin.git");
  expect(git(p, "rev-parse", "main")).toBe(git(p, "rev-parse", "origin/main"));
  // Cached as a clone has it: `claude --worktree` starts from origin/HEAD.
  expect(git(p, "rev-parse", "--abbrev-ref", "origin/HEAD")).toBe(
    "origin/main",
  );
  expect(git(p, "rev-parse", "gift-boxes-online@{upstream}")).toBe(
    git(p, "rev-parse", "origin/gift-boxes-online"),
  );
  expect(git(p, "log", "-1", "--format=%an|%s", "main")).toBe(
    "Sam|Review each pull request with Claude",
  );
  const runs = git(p, "log", "--format=%N", "main..gift-boxes-online");
  expect(runs).toMatch(/Run 1 · started by hand · failure/);
  expect(runs).toMatch(/Run 2 · started by hand · success/);
  // Nothing has judged Sam's last commit.
  expect(git(p, "log", "-1", "--format=%N", "gift-boxes-online")).toBe("");
  // A push runs the tests on the pushed commit and says how it ended.
  git(p, "switch", "-q", "gift-boxes-online");
  put(p, "notes/this-week.md", "A line.\n");
  git(
    p,
    "-c",
    "user.name=L",
    "-c",
    "user.email=l@x",
    "commit",
    "-qam",
    "A line",
  );
  const pushed = spawnSync("git", ["-C", p, "push"], {
    encoding: "utf8",
    env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null" },
  });
  expect(pushed.status).toBe(0);
  expect(pushed.stderr).toMatch(
    /remote: Run 3 on [0-9a-f]{7} · push to gift-boxes-online · failure/,
  );
  git(p, "fetch", "-q");
  expect(git(p, "log", "-1", "--format=%N")).toMatch(/^Run 3 /);
}, 60_000);
