// How it works (L7b): the three scenes a first run shows before Lesson 1,
// and what each says. The words state only what the app does and what it
// saw (copy-rules.test.ts): never how Claude Code behaves.

export type SceneId = "computer" | "claude" | "step";

export interface Scene {
  id: SceneId;
  /** Its name in the scene list, and its heading. */
  title: string;
  /** What it says, beside Pip. */
  line: string;
}

export function scenesFor({
  windows,
}: {
  windows: boolean;
}): readonly [Scene, ...Scene[]] {
  return [
    {
      id: "computer",
      title: "Your computer",
      line: windows
        ? "Everything happens on your computer: this page, your own terminal, and each Lesson's project in your Practice copy. The course sends nothing anywhere."
        : "Everything happens on your computer: this page, a real terminal beside each step, and each Lesson's project in your Practice copy. The course sends nothing anywhere.",
    },
    {
      id: "claude",
      title: "Your Claude Code",
      line: "In the terminal you start Claude Code yourself, with your own account. The course never reads your sign-in, and keeps nothing you type.",
    },
    {
      id: "step",
      title: "How a step plays",
      line: "Read the step, then do it in the terminal: Insert puts its command there for you. The page checks your files as you work, and you go on.",
    },
  ];
}

/** The time between two moments of a miniature, in ms. */
export const MOMENT_MS = 700;

/** What the last scene says the app found on the PATH (learner.ready). */
export function readyLines(ready: {
  claude: boolean | null;
  git: boolean | null;
}): { name: "claude" | "git"; found: boolean | null; text: string }[] {
  return [
    {
      name: "claude",
      found: ready.claude,
      text:
        ready.claude === null
          ? "Looking for Claude Code on this computer…"
          : ready.claude
            ? "Claude Code is on this computer."
            : "Claude Code isn't on this computer yet: Lesson 1 helps you install it.",
    },
    {
      name: "git",
      found: ready.git,
      text:
        ready.git === null
          ? "Looking for git on this computer…"
          : ready.git
            ? "git is on this computer."
            : "git isn't on this computer yet: install it before you start, as the Lessons use it.",
    },
  ];
}
