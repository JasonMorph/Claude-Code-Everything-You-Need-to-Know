// The opaque fills the Scene's screens set their words on, each with the
// text colours used on it. No text colour keeps AA across the warm room's
// light and shade, so no text sits on the Scene: e2e/scene.spec.ts finds
// every visible text of every Scene screen on one of these fills in
// one of its colours, and stills.test.ts holds each colour at WCAG AA on
// its fill in both themes. Ported from Questerm feeff1a34
// tools/scene-stills/surfaces.ts.

/** A fill token and the text tokens set on it. */
export interface SceneSurface {
  fill: string;
  text: readonly string[];
}

/** Body text, muted text and links. */
const PAGE_TEXT = ["--color-text", "--color-muted", "--color-accent-text"];

export const SCENE_SURFACES: readonly SceneSurface[] = [
  // Cards and panels over the room; a line that waits on the Learner (a
  // sign-in that did not finish, a payment not confirmed yet) on a card.
  { fill: "--color-surface", text: [...PAGE_TEXT, "--color-wait"] },
  { fill: "--color-surface-2", text: PAGE_TEXT },
  // The Journey's next card: a gradient from this fill to --color-surface,
  // its text held on each stop.
  { fill: "--color-accent-soft", text: ["--color-text", "--color-muted"] },
  // The top bar, opaque while the Scene shows behind it.
  { fill: "--color-bg", text: PAGE_TEXT },
  // A primary button's label.
  { fill: "--color-accent", text: ["--color-accent-ink"] },
  // Your pages on Lesson complete: the Preview's toolbar on the terminal's
  // surface it was drawn for, the chosen width on its control fill.
  { fill: "--color-code-bg", text: ["--color-code-text"] },
  { fill: "--color-code-control", text: ["--color-code-text"] },
];
