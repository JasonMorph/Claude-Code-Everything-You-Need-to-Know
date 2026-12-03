// The Scene's renderer hangs Pip's portrait only with the mount's support
// page, in its colour, as it stands the cup on the workbench: without one,
// as in the Local app, neither is drawn and the guide holds no colour for
// them. The canvas here keeps what it would draw, with no WebGL.
import { render } from "@testing-library/react";
import { isValidElement, type ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";
import type { SceneLook, SceneSupport } from "../../mount/types";
import { createSceneHub, SceneContext } from "../context";
import { SceneView } from "./SceneView";
import { PipPortrait } from "./workshop/PipPortrait";
import { SupportCup } from "./workshop/SupportCup";

/** What the canvas was last given to draw. */
const drawn = vi.hoisted((): { children: unknown } => ({ children: null }));

vi.mock("@react-three/fiber", async (actual) => ({
  ...(await actual<typeof import("@react-three/fiber")>()),
  Canvas: ({ children }: { children: ReactNode }) => {
    drawn.children = children;
    return null;
  },
}));

const LOOK: SceneLook = {
  sky: "#ffffff",
  ground: "#808080",
  light: "#ffffff",
  ambient: 2,
  key: 1,
  shadow: "#000000",
  workshop: {
    ambient: 2,
    key: 1,
    lamp: 0,
    floor: "#ffffff",
    wall: "#808080",
    wood: "#808080",
    fabric: "#808080",
    teal: "#808080",
    leaf: "#808080",
    window: "#808080",
    glow: "#808080",
    paper: "#e0e0e0",
    ink: "#404040",
    done: "#00d000",
    optional: "#0000d0",
    next: "#d00000",
  },
};

/** Every element of a type in what the canvas would draw. */
function find(node: unknown, type: unknown): { props: unknown }[] {
  if (Array.isArray(node)) return node.flatMap((n) => find(n, type));
  if (!isValidElement(node)) return [];
  const props = node.props as { children?: unknown };
  return [
    ...(node.type === type ? [{ props: node.props }] : []),
    ...find(props.children, type),
  ];
}

function sceneWith(support?: SceneSupport) {
  drawn.children = null;
  render(
    <SceneContext value={createSceneHub()}>
      <SceneView
        screen={{ path: "/", screen: "welcome" }}
        lesson={null}
        phase={null}
        step={null}
        stations={[]}
        tier="desktop"
        running
        theme="light"
        look={LOOK}
        pip
        onReady={() => undefined}
        onLost={() => undefined}
        {...(support === undefined ? {} : { support })}
      />
    </SceneContext>,
  );
  return drawn.children;
}

describe("Pip's portrait in the room", () => {
  test("hangs with the support page, in its colour, beside the cup", () => {
    const children = sceneWith({
      href: "https://example.com/support",
      label: "Support",
      thanks: "Thanks",
      colour: "#123456",
    });
    const portraits = find(children, PipPortrait);
    expect(portraits).toHaveLength(1);
    expect(portraits[0]?.props).toMatchObject({ colour: "#123456" });
    expect(find(children, SupportCup)).toHaveLength(1);
  });

  test("without one, neither the portrait nor the cup is drawn", () => {
    const children = sceneWith();
    expect(children).not.toBeNull();
    expect(find(children, PipPortrait)).toHaveLength(0);
    expect(find(children, SupportCup)).toHaveLength(0);
  });
});
