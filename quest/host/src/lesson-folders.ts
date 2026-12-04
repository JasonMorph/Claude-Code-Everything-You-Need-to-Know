// A course whose Lessons each start from their own files (Fix-It: the
// bakery's repository as it stands on that Lesson's day, in
// practice-template/lessons/<id>/project/) has each Lesson's files laid in
// the copy's project/ folder, as a git repository of its own, when the
// Lesson comes on screen. Nothing the Learner made is ever deleted:
//
//   .practice/project.json                 which Lesson project/ holds
//   .practice/lessons/<id>/project/        a Lesson's folder, set aside while
//                                          another Lesson is on screen, and
//                                          moved back when it returns
//   .practice/lessons/<id>/before-reset-N/ a folder "Start this Lesson again"
//                                          replaced with fresh starting files
//   .practice/lessons/earlier-project-N/   a project/ no Lesson laid
//   project/.practice/origin.git           a Lesson's practice origin, where
//                                          its origin.json asks for one
//
// A course without lesson folders (the guide's own) never gets here.
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { childEnv } from "./check-child.ts";
import { RESTORE } from "./inert-names.ts";

export interface LessonFolders {
  /** Makes project/ hold `lesson`'s folder: its own again, or fresh starting files. */
  show(lesson: string): void;
  /** Sets `lesson`'s folder aside and lays its starting files again. */
  reset(lesson: string): void;
}

/** What the copy's project/ holds when a Lesson's own files lack a .gitignore: what the copy's root ignores. */
export const PROJECT_GITIGNORE = ".practice/\nnode_modules/\n";

/** Which Lesson the copy's project/ holds, from the copy's root. */
export const LAID_MARKER = ".practice/project.json";

/** The Lesson whose starting files the copy at `root` holds in project/, or null where none was laid. */
export function lessonLaid(root: string): string | null {
  try {
    const { lesson } = JSON.parse(
      readFileSync(join(root, LAID_MARKER), "utf8"),
    ) as { lesson?: unknown };
    return typeof lesson === "string" ? lesson : null;
  } catch {
    return null;
  }
}

/** The one commit a laid folder starts with. */
export const START_COMMIT = "Start from the practice template";

// The base commit's identity, and no git setting of the Learner's: their
// config's signing, hooks or templates would change what a fresh folder
// holds, and a GIT_DIR or GIT_CONFIG_* in their environment would aim git
// at another repository or other settings, so no GIT_ variable of theirs
// reaches it. Nor does a Node one: an option such as --require in theirs
// would load other code into the Node that runs lay-origin.mjs.
const GIT_ENV = {
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "Practice Learner",
  GIT_AUTHOR_EMAIL: "learner@example.invalid",
  GIT_COMMITTER_NAME: "Practice Learner",
  GIT_COMMITTER_EMAIL: "learner@example.invalid",
};
const layEnv = () => ({
  ...Object.fromEntries(
    Object.entries(childEnv()).filter(([name]) => !/^(GIT|NODE)_/.test(name)),
  ),
  ...GIT_ENV,
});

// Copies `from` into `to` with every inert name restored, at any depth,
// keeping each file's permission bits.
function copyRestored(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const name = RESTORE[entry.name] ?? entry.name;
    const src = join(from, entry.name);
    const dst = join(to, name);
    if (entry.isDirectory()) copyRestored(src, dst);
    else if (entry.isFile()) {
      copyFileSync(src, dst);
      chmodSync(dst, statSync(src).mode & 0o777);
    }
  }
}

// The first of `<path>-1`, `<path>-2`, ... that is free.
function numbered(path: string): string {
  for (let n = 1; ; n++)
    if (!existsSync(`${path}-${String(n)}`)) return `${path}-${String(n)}`;
}

function move(from: string, to: string): void {
  mkdirSync(dirname(to), { recursive: true });
  renameSync(from, to);
}

/**
 * The lesson folders of the copy at `root`, laid from `source`/<id>/project;
 * null when `source` holds none, as for a course whose Lessons share one
 * project/.
 */
export function lessonFolders(
  root: string,
  source: string,
): LessonFolders | null {
  if (!existsSync(source)) return null;
  const project = join(root, "project");
  const practice = join(root, ".practice");
  const marker = join(root, LAID_MARKER);
  const lessonsDir = join(practice, "lessons");
  const starting = (lesson: string) => join(source, lesson, "project");

  let held = lessonLaid(root);
  const hold = (lesson: string) => {
    mkdirSync(practice, { recursive: true });
    writeFileSync(marker, `${JSON.stringify({ lesson })}\n`);
    held = lesson;
  };

  // Moves project/ out of the way: into the Lesson's own place when a
  // Lesson laid it, else beside the others as an earlier project.
  const setAside = () => {
    if (!existsSync(project)) return;
    const own = held === null ? null : join(lessonsDir, held, "project");
    move(
      project,
      own === null || existsSync(own)
        ? numbered(join(lessonsDir, "earlier-project"))
        : own,
    );
  };

  // Lays fresh starting files. One that fails part way is set aside as
  // `failed-N`, so the next try starts clean, and the error goes on.
  const lay = (lesson: string) => {
    try {
      mkdirSync(project, { recursive: true });
      writeFileSync(join(project, ".gitignore"), PROJECT_GITIGNORE);
      copyRestored(starting(lesson), project);
      const env = layEnv();
      const git = (...args: string[]) =>
        execFileSync("git", ["-c", "init.defaultBranch=main", ...args], {
          cwd: project,
          env,
          stdio: ["ignore", "pipe", "pipe"],
        });
      git("init", "-q");
      git("add", "-A");
      git("commit", "-q", "-m", START_COMMIT);
      // The course's own script lays the origin (practice-template/origin),
      // so the course's tests lay the same one.
      if (existsSync(join(source, lesson, "origin.json")))
        execFileSync(
          process.execPath,
          [
            join(source, "..", "origin", "lay-origin.mjs"),
            project,
            join(source, lesson),
          ],
          { cwd: project, env, stdio: ["ignore", "pipe", "pipe"] },
        );
    } catch (error) {
      if (existsSync(project))
        move(project, numbered(join(lessonsDir, lesson, "failed")));
      throw error;
    }
  };

  return {
    show(lesson) {
      if (!existsSync(starting(lesson))) return;
      if (held === lesson && existsSync(project)) return;
      setAside();
      const kept = join(lessonsDir, lesson, "project");
      if (existsSync(kept)) move(kept, project);
      else lay(lesson);
      hold(lesson);
    },
    reset(lesson) {
      if (!existsSync(starting(lesson))) return;
      if (held === lesson && existsSync(project))
        move(project, numbered(join(lessonsDir, lesson, "before-reset")));
      else setAside();
      lay(lesson);
      hold(lesson);
    },
  };
}
