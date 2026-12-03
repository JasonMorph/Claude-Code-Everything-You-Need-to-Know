// @vitest-environment node
// Pip's portrait: the pose reads only nodes the committed model has, so a
// model change that drops one fails here, never on the wall; posed and
// baked, the real model, his big cup and the tower of empties stand
// inside the painting, his eyes and two antennas apart from him so the
// fits can move them, each antenna turning outward, away from the other.
import { Box3, Vector3, type Object3D } from "three";
import { beforeAll, describe, expect, test } from "vitest";
import type { SceneLook } from "../../../mount/types";
import inline from "../../../../pip/model/pip.glb?inline";
import { parsePipModel } from "../pip/load";
import {
  PAINTING_INNER,
  PORTRAIT_NODES,
  portraitFigure,
  portraitTowerFoot,
  portraitTowerGeometry,
  posedPip,
} from "./portrait";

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
    lamp: 0.3,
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
};

let model: Object3D;

beforeAll(async () => {
  const base64 = inline.slice(inline.indexOf(",") + 1);
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  model = (await parsePipModel(bytes.buffer)).scene;
});

describe("Pip's portrait", () => {
  test("every node the pose reads is in the committed model", () => {
    const names = new Set<string>();
    model.traverse((o) => names.add(o.name));
    const missing = PORTRAIT_NODES.filter((name) => !names.has(name));
    expect(missing).toEqual([]);
  });

  test("a model without one of them is refused by name, the model itself untouched", () => {
    const copy = model.clone();
    const mouth = copy.getObjectByName("MouthO");
    mouth?.removeFromParent();
    expect(() => posedPip(copy)).toThrow("Pip's model has no MouthO");
    expect(model.getObjectByName("MouthO")).toBeDefined();
  });

  test("posed and baked, Pip and his cup stand inside the painting, his antennas their own parts", () => {
    const smile = () => model.getObjectByName("MouthSmile")?.scale.toArray();
    const before = smile();
    const figure = portraitFigure(model, LOOK, "#FFDD00");
    const inside = (g: { boundingBox: Box3 | null }, at: Vector3) => {
      const box = (g.boundingBox ?? new Box3()).clone().translate(at);
      return (
        box.min.x >= -PAINTING_INNER.x &&
        box.max.x <= PAINTING_INNER.x &&
        box.min.y >= PAINTING_INNER.centreY - PAINTING_INNER.y &&
        box.max.y <= PAINTING_INNER.centreY + PAINTING_INNER.y
      );
    };
    figure.body.computeBoundingBox();
    expect(figure.body.getAttribute("position").count).toBeGreaterThan(1000);
    expect(inside(figure.body, figure.soles)).toBe(true);
    expect(figure.antennas).toHaveLength(2);
    for (const a of [...figure.antennas, figure.eyes]) {
      a.geometry.computeBoundingBox();
      expect(a.geometry.getAttribute("position").count).toBeGreaterThan(0);
      expect(inside(a.geometry, a.foot.clone().add(figure.soles))).toBe(true);
    }
    const tower = portraitTowerGeometry(LOOK, "#FFDD00");
    tower.computeBoundingBox();
    expect(inside(tower, portraitTowerFoot())).toBe(true);
    // The posed copy leaves the room's Pip as he loaded.
    expect(smile()).toEqual(before);
  });

  test("each antenna turns outward, its tip away from the other's", () => {
    const figure = portraitFigure(model, LOOK, "#FFDD00");
    const z = new Vector3(0, 0, 1);
    const [a, b] = figure.antennas.map(({ geometry, foot, outward }) => {
      geometry.computeBoundingBox();
      const box = geometry.boundingBox ?? new Box3();
      const tip = new Vector3((box.min.x + box.max.x) / 2, box.max.y, 0);
      return {
        rest: tip.clone().add(foot),
        turned: tip
          .clone()
          .applyAxisAngle(z, 0.5 * outward)
          .add(foot),
      };
    });
    if (a === undefined || b === undefined) throw new Error("two antennas");
    expect(a.turned.distanceTo(b.turned)).toBeGreaterThan(
      a.rest.distanceTo(b.rest) + 0.1,
    );
  });
});
