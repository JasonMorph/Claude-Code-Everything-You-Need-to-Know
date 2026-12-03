// The Local app's Scene (seams S12 and S13): the client's own renderer, the
// workshop look and one still per theme, with the 3D Pip. Ported from
// Questerm feeff1a34 apps/web/src/scene/scene.ts. No support page: the
// Local app links nowhere outside the machine, so the room has no cup.
// The stills were rendered by Questerm's tools/scene-stills from the
// client at 219949e8; scene-stills.test.ts holds them to that renderer.
import type { SceneMount } from "../mount/types";
import { SCENE_LOOK } from "./look";
import stillDark from "./stills/ground-dark.webp?url";
import stillLight from "./stills/ground-light.webp?url";

export const LOCAL_SCENE: SceneMount = {
  // Loaded after the first paint, so the first screen holds no 3D code.
  load: () => import("../scene/renderer/scene"),
  look: SCENE_LOOK,
  // One still per theme: the whole room.
  still: ({ theme }) => (theme === "dark" ? stillDark : stillLight),
  pip: true,
};
