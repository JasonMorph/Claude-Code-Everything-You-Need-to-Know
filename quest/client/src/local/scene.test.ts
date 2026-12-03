import { describe, expect, test } from "vitest";
import css from "../styles/tokens.css?raw";
import { contrast, resolveColor, themes, type Theme } from "../tokens/tokens";
import { SCENE_LOOK } from "./look";
import { LOCAL_SCENE } from "./scene";

const tokens = themes(css);

function rgb(hex: string): readonly [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

describe("the Local Scene", () => {
  test.each<Theme>(["light", "dark"])(
    "the %s sky is the page background, so text over it keeps AA",
    (theme) => {
      const sky = rgb(SCENE_LOOK[theme].sky);
      expect(sky).toEqual(resolveColor(tokens[theme], "--color-bg"));
      for (const fg of ["text", "muted"]) {
        expect(
          contrast(resolveColor(tokens[theme], `--color-${fg}`), sky),
        ).toBeGreaterThanOrEqual(4.5);
      }
    },
  );

  test("each theme has its own still", () => {
    const still = LOCAL_SCENE.still;
    if (still === undefined) throw new Error("no still");
    const screen = { path: "/", screen: "welcome" } as const;
    const light = still({ screen, theme: "light" });
    const dark = still({ screen, theme: "dark" });
    expect(light).toMatch(/ground-light/);
    expect(dark).toMatch(/ground-dark/);
  });

  test("draws the 3D Pip and links no support page", () => {
    expect(LOCAL_SCENE.pip).toBe(true);
    expect("support" in LOCAL_SCENE).toBe(false);
  });
});
