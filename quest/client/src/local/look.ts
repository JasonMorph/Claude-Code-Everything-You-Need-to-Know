// The Scene's colours and light for the Local app: the warm workshop room,
// one room for every Level. Ported from Questerm feeff1a34
// apps/web/src/scene/look.ts (its look data, unchanged). The sky is each
// theme's page background (--color-bg), so the page shows past the room's
// walls with no seam. The light theme is the room by day; the dark theme is
// the same room in the evening, its lamps glowing and its windows night
// blue. The room's light is baked into each face.
import type { SceneMount } from "../mount/types";

export const SCENE_LOOK: SceneMount["look"] = {
  light: {
    sky: "#fbf6ef",
    ground: "#fbeee0",
    light: "#fff6ee",
    ambient: 3.15,
    key: 1,
    shadow: "#3a1a10",
    workshop: {
      ambient: 2.0,
      key: 1.5,
      lamp: 0.35,
      floor: "#d8b48a",
      wall: "#f3e5d0",
      wood: "#b07a46",
      fabric: "#c86b5a",
      teal: "#2f6f68",
      leaf: "#8fb87a",
      window: "#fff1cf",
      glow: "#fff2c8",
      paper: "#fffdf8",
      ink: "#3b4256",
      done: "#d2efd8",
      optional: "#e4eefb",
      next: "#ff784e",
    },
  },
  dark: {
    sky: "#0b1020",
    ground: "#1f2a4d",
    light: "#ffd9c9",
    ambient: 2.6,
    key: 2.4,
    shadow: "#1a0d08",
    workshop: {
      ambient: 0.75,
      key: 0.35,
      lamp: 5.5,
      floor: "#a07a58",
      wall: "#b4a294",
      wood: "#8f5f3a",
      fabric: "#a5554a",
      teal: "#2f6662",
      leaf: "#6f9a64",
      window: "#1c2a4e",
      glow: "#ffd28a",
      paper: "#f6eddc",
      ink: "#2b2f45",
      done: "#d5efd9",
      optional: "#dbe6f7",
      next: "#ff8a5c",
    },
  },
};
