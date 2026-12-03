// The Scene harness: the client's Scene renderer on its own, drawing the
// Local app's look (src/local/look.ts), for capture.ts to take the still
// images from. Ported from Questerm feeff1a34 e2e/runtime/scene-main.tsx:
// the whole workshop room as Welcome frames it, with no Pip (the still tier
// keeps the screens' own Pip) and every Level's place holding six cards,
// none complete. `?theme=light|dark&tier=desktop|phone`; the title reads
// "ready" once the renderer has drawn its first frame and one more.
import { createRoot } from "react-dom/client";
import type { SceneStation } from "../../../src/mount/types";
import { SCENE_LOOK } from "../../../src/local/look";
import { createSceneHub, SceneContext } from "../../../src/scene/context";
import SceneView from "../../../src/scene/renderer/scene";

const params = new URLSearchParams(location.search);
const theme = params.get("theme") === "dark" ? "dark" : "light";
const tier = params.get("tier") === "phone" ? "phone" : "desktop";
const root = document.getElementById("root");
if (root === null) throw new Error("index.html has no #root");

const hub = createSceneHub();
const LEVELS = [
  ["beginner", "b"],
  ["intermediate", "i"],
  ["advanced", "a"],
] as const;
const stations: SceneStation[] = LEVELS.flatMap(([level, prefix]) =>
  ["1", "2", "3", "4", "5", "capstone"].map((n) => ({
    lesson: `${prefix}-${n}`,
    level,
    optional: false,
    complete: false,
  })),
);

createRoot(root).render(
  <SceneContext value={hub}>
    <SceneView
      screen={{ path: "/", screen: "welcome" }}
      lesson={null}
      phase={null}
      step={null}
      stations={stations}
      tier={tier}
      running
      theme={theme}
      look={SCENE_LOOK[theme]}
      onReady={() => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            document.title = "ready";
          });
        });
      }}
      onLost={() => {
        document.title = "lost";
      }}
    />
  </SceneContext>,
);
