// The icons' names, in a module of their own: the mount's types name an
// icon, and a page that imports those types builds no JSX (mount-types.test).
// Icon.tsx draws exactly these, which its PATHS type holds it to.
export const ICON_NAMES = [
  "arrow",
  "back",
  "book",
  "browser",
  "bulb",
  "check",
  "chevron",
  "circle",
  "claude",
  "close",
  "copy",
  "editor",
  "gear",
  "map",
  "pause",
  "progress",
  "refresh",
  "shell",
  "sound",
  "sound-off",
  "sparkle",
  "steps",
  "terminal",
] as const;

export type IconName = (typeof ICON_NAMES)[number];
