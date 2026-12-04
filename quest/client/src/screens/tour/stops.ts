// The tour's stops on a step's screen (L7b), in order. Each says only what
// the app does (copy-rules.test.ts), never how Claude Code behaves.

export interface Stop {
  id: "step" | "insert" | "terminal" | "go-on";
  /** The part the light falls on. */
  target: string;
  title: string;
  line: string;
}

export const STOPS: readonly Stop[] = [
  {
    id: "step",
    target: "[data-step-card]",
    title: "The step",
    line: "Each step says what to do, what you should see, and why. Steps lists them all.",
  },
  {
    id: "insert",
    target: "[data-step-card] [data-insert]",
    title: "Insert",
    line: "Insert puts the step's command in your terminal without running it. Read it there, then press Enter.",
  },
  {
    id: "terminal",
    target: "[data-practice-pane]",
    title: "Your terminal",
    line: "A real shell on this computer, open in the Lesson's project. F6 moves between the step and the terminal.",
  },
  {
    id: "go-on",
    target: "[data-action-bar]",
    title: "Go on",
    line: "When you've done the step, say so here. On a step that checks your work, the page checks your files first.",
  },
];
