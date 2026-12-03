// Pip's portrait on the workshop's back wall over the shelf (SceneMount.
// support): "Too much coffee". A crooked frame hangs from a nail by its
// string over a bright painted ground, a jagged burst behind Pip's head in
// the support's colour; Pip, bug-eyed and wired, hugs a big takeaway cup at
// his side, its sleeve in the support's colour, his near arm across its
// front, and a teetering tower of empties stands at his other side. The
// frame is baked like the room (./bake.ts); the painting keeps its own
// colours in either look, as Pip does. Pip is a copy of the model the room's
// Pip loaded, posed once by setting his nodes and morph weights and baked
// in his own unlit colours, so his whole figure is one geometry, inked
// round with his cup as one silhouette; only what the fits move apart from
// him (his eyes, his antennas, a splash of coffee, the tower and the shock
// marks over his head) are geometries of their own. Plain Three.js, no
// renderer, so a test can pose the real model.
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Matrix4,
  Mesh,
  Object3D,
  Shape,
  ShapeGeometry,
  Vector3,
} from "three";
import {
  PIP_DARK_HEX,
  PIP_WHITE_HEX,
  STALK_DIM_HEX,
  STALK_LIT_HEX,
} from "../../../../pip/model/paint";
import type { SceneLook } from "../../../mount/types";
import { baked, merged, mix, type Lighting } from "./bake";
import {
  box,
  cylinder,
  paintOf,
  takeawayCup,
  TAKEAWAY,
  type Paint,
  type V3,
} from "./room";

/**
 * Where it hangs and how large it is: the nail on the wall (world), how far
 * under it the frame's top hangs, the frame's outer size, border and
 * depth, and its tilt, about 4 degrees askew as the fits have knocked it.
 * Its foot stays above the shelf's top (y 1.8) at any tilt, its sides
 * clear of both windows (x 0.35 and 4.65).
 */
export const PORTRAIT = {
  nail: [2.3, 3.47, -4.99] as V3,
  drop: 0.17,
  width: 1.1,
  height: 1.3,
  border: 0.075,
  depth: 0.12,
  tilt: -0.07,
} as const;

/** The frame's centre, under the nail. */
const CENTRE_Y = -(PORTRAIT.drop + PORTRAIT.height / 2);
/** The painting's inner half width and half height. */
const IN_X = PORTRAIT.width / 2 - PORTRAIT.border;
const IN_Y = PORTRAIT.height / 2 - PORTRAIT.border;
/** The painted board's face, in front of the frame's back. */
const BOARD_Z = 0.008;

/**
 * Where the painting puts things, on the painting with its centre at 0:
 * Pip's soles, his size and how flat he is front to back; the big cup's
 * foot, its size over the workbench cup's, how flat and how far it leans
 * into him; the burst's centre behind his head; and the tower of empties'
 * foot, each empty's size, and how many.
 */
export const PAINTING = {
  pip: { x: 0.08, y: -0.5, z: 0.07, scale: 0.73, flat: 0.15 },
  cup: { x: -0.25, y: -0.53, z: 0.1, scale: 1, flat: 0.18, lean: -0.03 },
  burst: { x: 0.09, y: -0.02 },
  tower: { x: 0.375, y: -0.53, z: 0.13, scale: 0.42, flat: 0.2, count: 3 },
} as const;

/**
 * The ink round Pip, his cup and the empties: how far out it reaches, and
 * how far behind what it inks it lies, so it shows round the silhouette
 * and where a part stands well in front of another, never over a part.
 */
const INK = { width: 0.014, back: 0.006 } as const;

/** The model's nodes the pose reads: a model without any one of them draws no portrait. */
export const PORTRAIT_NODES = [
  "Lean",
  "Head",
  "ArmLeft",
  "ArmRight",
  "Eyes",
  "EyeLeft",
  "EyeRight",
  "CatchlightLeft",
  "CatchlightRight",
  "MouthSmile",
  "MouthO",
  "AntennaLeft",
  "AntennaRight",
] as const;

/** One rig unit, in the model's metres: Pip is 725 units tall. */
const U = 1 / 725;
/** His head's top over his soles and its half width, in the model's metres. */
const HEAD_TOP = 614 * U;
const HEAD_HALF = 290 * U;

/** Pip's own colours for what the pose adds: his eyes' whites and dark, and his stalks' lit and shaded sides. */
const PIP_WHITE = pipColour(PIP_WHITE_HEX);
const PIP_DARK = pipColour(PIP_DARK_HEX);
const STALK_LIT = pipColour(STALK_LIT_HEX);
const STALK_DIM = pipColour(STALK_DIM_HEX);

/** One of Pip's model colours (sRGB hex digits) as a colour. */
function pipColour(digits: string): Color {
  return new Color(`#${digits}`);
}

// ---------------------------------------------------------------------------
// The frame and the painting.

type XY = readonly [number, number];

/** A convex polygon cut to the painting's inner rectangle. */
function clipped(poly: readonly XY[]): XY[] {
  let out: XY[] = [...poly];
  const sides: ((p: XY) => number)[] = [
    (p) => p[0] + IN_X,
    (p) => IN_X - p[0],
    (p) => p[1] + IN_Y,
    (p) => IN_Y - p[1],
  ];
  for (const inside of sides) {
    const next: XY[] = [];
    out.forEach((a, i) => {
      const b = out[(i + 1) % out.length] ?? a;
      const da = inside(a);
      const db = inside(b);
      if (da >= 0) next.push(a);
      if (da >= 0 !== db >= 0) {
        const t = da / (da - db);
        next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    });
    out = next;
    if (out.length === 0) break;
  }
  return out;
}

/**
 * The room's light as the painting takes it: a face toward the room shows
 * its colour as painted in either look, as Pip's do, and the rest are
 * shaded from it as the room shades them, so the support's yellow stays
 * yellow in the evening too.
 */
function asPainted(paint: Paint): Paint {
  const [nx, ny, nz] = PORTRAIT.nail;
  const facing = paint.light.colour(
    new Color(1, 1, 1),
    new Vector3(nx, ny + CENTRE_Y, nz + 0.1),
    new Vector3(0, 0, 1),
    new Color(),
  );
  const light: Lighting = {
    colour: (base, at, normal, out) => {
      paint.light.colour(base, at, normal, out);
      return out.setRGB(
        Math.min(1, out.r / Math.max(facing.r, 0.05)),
        Math.min(1, out.g / Math.max(facing.g, 0.05)),
        Math.min(1, out.b / Math.max(facing.b, 0.05)),
      );
    },
  };
  return { ...paint, light };
}

/** Flat paint on the board: fans of convex polygons at `z` over the board, cut to the painting, baked at their place on the wall. */
function painted(
  paint: Paint,
  colour: Color,
  polygons: readonly (readonly XY[])[],
  z: number,
  own: number,
): BufferGeometry {
  const [nx, ny, nz] = PORTRAIT.nail;
  const positions: number[] = [];
  for (const polygon of polygons) {
    const p = clipped(polygon);
    for (let i = 1; i + 1 < p.length; i++)
      for (const [x, y] of [p[0], p[i], p[i + 1]] as XY[])
        positions.push(nx + x, ny + CENTRE_Y + y, nz + BOARD_Z + z);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  return baked(g, paint.light, colour, true, own);
}

/** A star of `points` jagged spikes about (x, y): each tip at `outer` and each notch at `inner`, scaled by `jag` in turn. */
function star(
  [x, y]: XY,
  inner: number,
  outer: number,
  points: number,
  jag: readonly number[],
  spin: number,
): XY[][] {
  const n = points * 2;
  const at = (k: number): XY => {
    const a = (k / n) * Math.PI * 2 + spin;
    const r = (k % 2 === 0 ? outer : inner) * (jag[k % jag.length] ?? 1);
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  };
  return Array.from({ length: n }, (_, k) => [[x, y], at(k), at(k + 1)]);
}

/** Rays from (x, y) out past the painting's edge: every other wedge of `count`. */
function rays([x, y]: XY, count: number, spin: number): XY[][] {
  const far = 3;
  const out: XY[][] = [];
  for (let k = 0; k < count; k += 2) {
    const a = (k / count) * Math.PI * 2 + spin;
    const b = ((k + 1) / count) * Math.PI * 2 + spin;
    out.push([
      [x, y],
      [x + Math.cos(a) * far, y + Math.sin(a) * far],
      [x + Math.cos(b) * far, y + Math.sin(b) * far],
    ]);
  }
  return out;
}

/** Motion strokes: three short ones fanning out from each of his head's top corners. */
function shockMarks(): XY[][] {
  const { x, y, scale } = PAINTING.pip;
  const top = y + HEAD_TOP * scale;
  const out: XY[][] = [];
  for (const side of [-1, 1]) {
    const corner: XY = [x + side * HEAD_HALF * scale, top];
    for (const [turn, from, length] of [
      [0.6, 0.04, 0.06],
      [1.0, 0.045, 0.075],
      [1.4, 0.04, 0.06],
    ] as const) {
      const a = side === 1 ? turn : Math.PI - turn;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      const half = 0.009;
      const [ax, ay] = [corner[0] + dx * from, corner[1] + dy * from];
      const [bx, by] = [ax + dx * length, ay + dy * length];
      out.push([
        [ax - dy * half, ay + dx * half],
        [ax + dy * half, ay - dx * half],
        [bx + dy * half * 0.6, by - dx * half * 0.6],
        [bx - dy * half * 0.6, by + dx * half * 0.6],
      ]);
    }
  }
  return out;
}

/** A box on the painting, `p` from its centre (z out of the board), baked on the wall. */
function onPainting(paint: Paint, colour: Color, p: V3, s: V3): BufferGeometry {
  const [nx, ny, nz] = PORTRAIT.nail;
  return box(paint, colour, [nx + p[0], ny + CENTRE_Y + p[1], nz + p[2]], s);
}

/**
 * The frame, the painting and the nail with the string, in the portrait's
 * own space: its origin at the nail, untilted, so the renderer tilts and
 * swings it all about the nail.
 */
export function portraitFrameGeometry(
  look: SceneLook,
  colour: string,
): BufferGeometry {
  const paint = paintOf(look);
  const art = asPainted(paint);
  const w = look.workshop;
  const { width, border, depth } = PORTRAIT;
  const support = new Color(colour);
  const ground = mix(w.teal, w.leaf, 0.3);
  const burst: XY = [PAINTING.burst.x, PAINTING.burst.y];
  const gilt = mix(w.wood, w.glow, 0.5);
  const parts: BufferGeometry[] = [
    // The board, painted.
    onPainting(art, ground, [0, 0, BOARD_Z / 2], [2 * IN_X, 2 * IN_Y, 0.004]),
    painted(art, mix(ground, w.paper, 0.14), rays(burst, 24, 0.1), 0.001, 0.2),
    // The burst behind his head: a jagged star in the support's colour, a pale one in it.
    painted(
      art,
      support,
      star(burst, 0.32, 0.56, 13, [1, 0.84, 1.12, 0.9, 1.06, 0.8, 1.16], 0.2),
      0.002,
      0.45,
    ),
    painted(
      art,
      mix(w.glow, w.paper, 0.5),
      star(burst, 0.25, 0.4, 13, [1.04, 0.86, 0.96, 1.1, 0.88, 1.0], 0.45),
      0.003,
      0.6,
    ),
    // The floor he stands on.
    painted(
      art,
      mix(w.teal, w.ink, 0.3),
      [
        [
          [-IN_X, -IN_Y],
          [IN_X, -IN_Y],
          [IN_X, -IN_Y + 0.1],
          [-IN_X, -IN_Y + 0.1],
        ],
      ],
      0.004,
      0.1,
    ),
    // The frame: four bars deep enough to read as a box, a gilt lip inside.
    onPainting(
      paint,
      paint.frame,
      [0, IN_Y + border / 2, depth / 2],
      [width, border, depth],
    ),
    onPainting(
      paint,
      paint.frame,
      [0, -IN_Y - border / 2, depth / 2],
      [width, border, depth],
    ),
    onPainting(
      paint,
      paint.frame,
      [-IN_X - border / 2, 0, depth / 2],
      [border, 2 * IN_Y, depth],
    ),
    onPainting(
      paint,
      paint.frame,
      [IN_X + border / 2, 0, depth / 2],
      [border, 2 * IN_Y, depth],
    ),
    onPainting(
      paint,
      gilt,
      [0, IN_Y - 0.008, depth - 0.006],
      [2 * IN_X, 0.016, 0.012],
    ),
    onPainting(
      paint,
      gilt,
      [0, -IN_Y + 0.008, depth - 0.006],
      [2 * IN_X, 0.016, 0.012],
    ),
    onPainting(
      paint,
      gilt,
      [-IN_X + 0.008, 0, depth - 0.006],
      [0.016, 2 * IN_Y, 0.012],
    ),
    onPainting(
      paint,
      gilt,
      [IN_X - 0.008, 0, depth - 0.006],
      [0.016, 2 * IN_Y, 0.012],
    ),
    // A small brass plate on the frame's foot, as a portrait has.
    onPainting(
      paint,
      mix(gilt, w.glow, 0.35),
      [0, -IN_Y - border / 2, depth + 0.004],
      [0.24, 0.042, 0.008],
    ),
    ...hanger(paint),
  ];
  const g = merged(parts);
  const [nx, ny, nz] = PORTRAIT.nail;
  g.translate(-nx, -ny, -nz);
  return g;
}

/** Where the shock marks fan out from, in the portrait's space: over his head's top, between its corners. */
export function portraitMarksCentre(): Vector3 {
  const { x, y, scale } = PAINTING.pip;
  return new Vector3(x, CENTRE_Y + y + HEAD_TOP * scale, 0);
}

/**
 * The shock marks fanning from his head's top corners, inked on the
 * painting, about portraitMarksCentre: their own geometry, so a fit makes
 * them start out.
 */
export function portraitMarksGeometry(look: SceneLook): BufferGeometry {
  const g = merged([
    painted(
      paintOf(look),
      new Color(look.workshop.ink),
      shockMarks(),
      0.005,
      0.6,
    ),
  ]);
  const [nx, ny, nz] = PORTRAIT.nail;
  const c = portraitMarksCentre();
  g.translate(-nx - c.x, -ny - c.y, -nz - c.z);
  return g;
}

/** The nail, and the string from it to the frame's back near its top corners. */
function hanger(paint: Paint): BufferGeometry[] {
  const [nx, ny, nz] = PORTRAIT.nail;
  const string = mix(paint.look.wood, paint.look.ink, 0.45);
  const parts = [
    cylinder(paint, paint.metal, [nx, ny, nz + 0.025], 0.018, 0.018, 0.05, 8, [
      Math.PI / 2,
      0,
      0,
    ]),
    cylinder(paint, paint.metal, [nx, ny, nz + 0.05], 0.03, 0.03, 0.008, 8, [
      Math.PI / 2,
      0,
      0,
    ]),
  ];
  for (const side of [-1, 1]) {
    const dx = side * (PORTRAIT.width / 2 - 0.16);
    const dy = -PORTRAIT.drop - 0.04;
    parts.push(
      box(
        paint,
        string,
        [nx + dx / 2, ny + dy / 2, nz + 0.012],
        [Math.hypot(dx, dy), 0.009, 0.004],
        [0, 0, Math.atan2(dy, dx)],
      ),
    );
  }
  return parts;
}

// ---------------------------------------------------------------------------
// Pip and his cup.

/** A part the fits move apart from him: its geometry about its foot, in the portrait's space less his soles. */
export interface PortraitPart {
  geometry: BufferGeometry;
  foot: Vector3;
}

/** What the renderer moves: each part's geometry about its own pivot, and the pivots, all in the portrait's space. */
export interface PortraitFigure {
  /** Pip and his cup, inked round, about his soles: the shake moves it. */
  body: BufferGeometry;
  soles: Vector3;
  /** His eyes, about their middle: they bulge in a fit. */
  eyes: PortraitPart;
  /** Each antenna and its stalk, about its foot on his head, and the way its turn points outward (1 or -1): the boing turns it out and stretches it. */
  antennas: (PortraitPart & { outward: 1 | -1 })[];
  /** The splash of coffee that leaps out of the cup, about the spout. */
  drop: BufferGeometry;
  spout: Vector3;
  /** The steam's foot on the cup's lid, set back behind Pip, so his side hides it where they meet. */
  lid: Vector3;
}

/** A geometry painted one colour, as Pip's own meshes are coloured. */
function tinted(g: BufferGeometry, colour: Color): BufferGeometry {
  const flat = g.index === null ? g : g.toNonIndexed();
  if (flat !== g) g.dispose();
  const count = flat.getAttribute("position").count;
  const colours = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colour.toArray(colours, i * 3);
  flat.setAttribute("color", new Float32BufferAttribute(colours, 3));
  return flat;
}

/** A box coloured by facing, as the model paints a stalk: its front and his left lit, the rest shaded. */
function stalkPiece(w: number, h: number): BufferGeometry {
  const g = new BoxGeometry(w, h, w).toNonIndexed();
  const normals = g.getAttribute("normal");
  const colours = new Float32Array(normals.count * 3);
  for (let i = 0; i < normals.count; i++) {
    const lit = normals.getZ(i) > 0.5 || normals.getX(i) > 0.5;
    (lit ? STALK_LIT : STALK_DIM).toArray(colours, i * 3);
  }
  g.setAttribute("color", new Float32BufferAttribute(colours, 3));
  return g;
}

/** A zig-zag stalk from the antenna's old foot, `rise` below it, up to its tip; antenna-local rig units. */
function zigzag(half: number, rise: number, swing: number): Mesh[] {
  const points: XY[] = [
    [0, -rise],
    [swing, -rise * 0.66],
    [-swing * 0.8, -rise * 0.33],
    [0, 10],
  ];
  const pieces: Mesh[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [ax, ay] = points[i] ?? [0, 0];
    const [bx, by] = points[i + 1] ?? [0, 0];
    const length = Math.hypot(bx - ax, by - ay) + half * 1.8;
    const piece = new Mesh(stalkPiece(2 * half * U, length * U));
    piece.position.set(((ax + bx) / 2) * U, ((ay + by) / 2) * U, 0);
    piece.rotation.z = -Math.atan2(bx - ax, by - ay);
    pieces.push(piece);
  }
  return pieces;
}

/** A rounded rectangle `w` by `h`, corners `r`, in rig units, flat toward the Learner, in one colour. */
function rounded(w: number, h: number, r: number, colour: Color): Mesh {
  const s = new Shape();
  const x = w / 2;
  const y = h / 2;
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y);
  s.quadraticCurveTo(x, -y, x, -y + r);
  s.lineTo(x, y - r);
  s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y);
  s.quadraticCurveTo(-x, y, -x, y - r);
  s.lineTo(-x, -y + r);
  s.quadraticCurveTo(-x, -y, -x + r, -y);
  const g = new ShapeGeometry(s, 5);
  g.scale(U, U, U);
  return new Mesh(tinted(g, colour));
}

/** Marks a node the fits move: what is under it bakes about its foot, its rest place in its parent. */
const PART = "portraitPart";
interface Part {
  role: "eyes" | "antenna";
  foot: Vector3;
}
const partOf = (node: Object3D): Part | undefined =>
  node.userData[PART] as Part | undefined;

/**
 * Poses a copy of Pip's model at rest: saucer eyes, white round tiny
 * pupils that look two ways, an O mouth, his antennas sprung straight up
 * on zig-zag stalks, the head jolted and the body leaning into the big
 * cup, his near arm reaching across its front to hug it, the other flung
 * out. Every change is a node's own transform or morph weight, or a mesh
 * added under a node. Throws naming a node the model lacks.
 */
export function posedPip(model: Object3D): Object3D {
  const pip = model.clone(true);
  const node = (name: (typeof PORTRAIT_NODES)[number]): Object3D => {
    const n = pip.getObjectByName(name);
    if (n === undefined) throw new Error(`Pip's model has no ${name}`);
    return n;
  };
  // Saucer eyes: a white round each eye, the eye shrunk to a tiny pupil,
  // the two looking different ways, the left eye a touch the larger.
  const eyes = [
    { eye: "EyeLeft", glint: "CatchlightLeft", big: 1.07, look: [17, 30] },
    { eye: "EyeRight", glint: "CatchlightRight", big: 0.97, look: [-15, -24] },
  ] as const;
  for (const { eye, glint, big, look } of eyes) {
    const e = node(eye);
    const x = e.position.x;
    // Well out of the face, which the portrait flattens front to back.
    const ring = rounded(132 * big, 186 * big, 58 * big, PIP_DARK);
    ring.position.set(x, -2 * U, 6 * U);
    const white = rounded(116 * big, 170 * big, 52 * big, PIP_WHITE);
    white.position.set(x, -2 * U, 9 * U);
    e.parent?.add(ring, white);
    if (e instanceof Mesh) {
      const lids = e.morphTargetDictionary ?? {};
      const weights = e.morphTargetInfluences;
      for (const name of ["lid", "arch"]) {
        const k = lids[name];
        if (weights !== undefined && k !== undefined) weights[k] = 0;
      }
    }
    e.scale.set(0.52 * big, 0.23 * big, 1);
    e.position.set(x + look[0] * U, look[1] * U, e.position.z + 12 * U);
    const c = node(glint);
    c.scale.setScalar(0.45);
    c.position.set(
      x + (look[0] + 5) * U,
      (look[1] + 12) * U,
      c.position.z + 14 * U,
    );
  }
  // The eyes, whites and all, bulge as one part about their middle.
  const both = node("Eyes");
  both.userData[PART] = {
    role: "eyes",
    foot: both.position.clone(),
  } satisfies Part;
  // The O mouth, round with shock.
  node("MouthSmile").scale.setScalar(0);
  const mouth = node("MouthO");
  mouth.scale.set(2.7, 3.2, 1);
  mouth.position.y -= 18 * U;
  // Antennas: straight up and high on zig-zag stalks, each its own part.
  for (const [name, rise, swing, half] of [
    ["AntennaLeft", 130, 34, 15],
    ["AntennaRight", 150, 32, 14],
  ] as const) {
    const a = node(name);
    a.userData[PART] = {
      role: "antenna",
      foot: a.position.clone(),
    } satisfies Part;
    a.position.y += rise * U;
    a.scale.setScalar(1.2);
    a.add(...zigzag(half, rise / 1.2, swing / 1.2));
  }
  // The head jolts aside; the body leans into the cup.
  node("Head").rotation.z = -0.08;
  node("Lean").rotation.z = 0.07;
  // He hugs the cup on his right: that arm, longer, reaches out across the
  // cup's front, its hand on the sleeve; the other is flung out.
  const near = node("ArmRight");
  near.position.z += 520 * U;
  near.rotation.z = -0.5;
  near.scale.setScalar(1.5);
  const far = node("ArmLeft");
  far.rotation.z = 0.55;
  far.scale.setScalar(1.45);
  return pip;
}

/** Appends a mesh's triangles, its morph weights applied, set by `matrix`, with its vertex colours. */
function bakeMesh(
  mesh: Mesh,
  matrix: Matrix4,
  positions: number[],
  colours: number[],
): void {
  const g = mesh.geometry;
  const colour = g.getAttribute("color");
  const count = g.getAttribute("position").count;
  const index = g.index;
  const v = new Vector3();
  const corners = index === null ? count : index.count;
  for (let i = 0; i < corners; i++) {
    const k = index === null ? i : index.getX(i);
    mesh.getVertexPosition(k, v).applyMatrix4(matrix);
    positions.push(v.x, v.y, v.z);
    colours.push(colour.getX(k), colour.getY(k), colour.getZ(k));
  }
}

interface Baking {
  positions: number[];
  colours: number[];
}

/** Appends a baked geometry's triangles, set by `matrix`. */
function bakeGeometry(g: BufferGeometry, matrix: Matrix4, into: Baking): void {
  const at = g.getAttribute("position");
  const colour = g.getAttribute("color");
  const v = new Vector3();
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i).applyMatrix4(matrix);
    into.positions.push(v.x, v.y, v.z);
    into.colours.push(colour.getX(i), colour.getY(i), colour.getZ(i));
  }
}

/**
 * Inks a part round: copies of its triangles in Pip's dark, each pushed
 * out one way by INK.width and back by INK.back, so the ink shows round
 * its silhouette, and where one part stands well in front of another
 * (his arm over the cup, the cup over his ear), as a painting's lines.
 */
function inked({ positions, colours }: Baking): void {
  const n = positions.length;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const dx = Math.cos(a) * INK.width;
    const dy = Math.sin(a) * INK.width;
    for (let i = 0; i + 2 < n; i += 3) {
      positions.push(
        (positions[i] ?? 0) + dx,
        (positions[i + 1] ?? 0) + dy,
        (positions[i + 2] ?? 0) - INK.back,
      );
      colours.push(PIP_DARK.r, PIP_DARK.g, PIP_DARK.b);
    }
  }
}

function geometryOf({ positions, colours }: Baking): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new Float32BufferAttribute(colours, 3));
  g.computeBoundingSphere();
  return g;
}

/**
 * Pip, posed, and his big cup, baked into the parts the fits move, in
 * the portrait's space. The cup is the workbench cup's build, its sleeve
 * in the support's `colour`, in the painting's own colours.
 */
export function portraitFigure(
  model: Object3D,
  look: SceneLook,
  colour: string,
): PortraitFigure {
  const pip = posedPip(model);
  const { x, y, z, scale, flat } = PAINTING.pip;
  const holder = new Object3D();
  holder.position.set(x, CENTRE_Y + y, BOARD_Z + z);
  holder.scale.set(scale, scale, scale * flat);
  holder.add(pip);
  holder.updateMatrixWorld(true);
  const soles = holder.position.clone();

  // Each mesh shown, baked about the soles, or about the foot of the part it moves with.
  const body: Baking = { positions: [], colours: [] };
  const parts = new Map<Object3D, Baking>();
  const relative = new Matrix4();
  pip.traverse((object) => {
    if (!(object instanceof Mesh) || !object.visible) return;
    const mesh = object as Mesh;
    if (mesh.matrixWorld.determinant() === 0) return;
    let owner: Object3D | null = mesh;
    while (owner !== null && partOf(owner) === undefined) owner = owner.parent;
    let into = body;
    let about = soles;
    if (owner !== null) {
      into = parts.get(owner) ?? { positions: [], colours: [] };
      parts.set(owner, into);
      about = footOf(owner);
    }
    relative.makeTranslation(-about.x, -about.y, -about.z);
    relative.multiply(mesh.matrixWorld);
    bakeMesh(mesh, relative, into.positions, into.colours);
  });

  // The big cup, leaning into him, baked on the wall where it hangs in
  // the painting's colours, then brought about his soles.
  const c = PAINTING.cup;
  const [nx, ny, nz] = PORTRAIT.nail;
  const foot = new Vector3(c.x, CENTRE_Y + c.y, BOARD_Z + c.z);
  const leaning = new Matrix4().makeRotationZ(c.lean);
  const place = new Matrix4()
    .makeTranslation(nx + foot.x, ny + foot.y, nz + foot.z)
    .multiply(leaning)
    .multiply(new Matrix4().makeScale(c.scale, c.scale, c.scale * c.flat));
  const cup = merged(
    takeawayCup(asPainted(paintOf(look)), new Color(colour), place),
  );
  bakeGeometry(
    cup,
    new Matrix4().makeTranslation(-nx - soles.x, -ny - soles.y, -nz - soles.z),
    body,
  );
  cup.dispose();
  inked(body);

  const onCup = (p: V3) =>
    new Vector3(p[0], p[1], p[2] * c.flat)
      .multiplyScalar(c.scale)
      .applyMatrix4(leaning)
      .add(foot)
      .sub(soles);

  const all = [...parts];
  const antennas = all.filter(([owner]) => partOf(owner)?.role === "antenna");
  const middle =
    antennas.reduce((sum, [owner]) => sum + footOf(owner).x, 0) /
    Math.max(1, antennas.length);
  const eyes = all.find(([owner]) => partOf(owner)?.role === "eyes");
  if (eyes === undefined) throw new Error("Pip's model has no Eyes");
  return {
    body: geometryOf(body),
    soles,
    eyes: {
      geometry: geometryOf(eyes[1]),
      foot: footOf(eyes[0]).sub(soles),
    },
    antennas: antennas.map(([owner, into]) => {
      inked(into);
      const at = footOf(owner);
      return {
        geometry: geometryOf(into),
        foot: at.clone().sub(soles),
        // A turn about z swings the tip toward -x: outward for one on his
        // right of the two, inward for the other.
        outward: at.x < middle ? 1 : -1,
      };
    }),
    drop: splashGeometry(look),
    spout: onCup(TAKEAWAY.spout),
    lid: onCup([0, TAKEAWAY.top - 0.01, -0.15]),
  };
}

/** The splash: three drops of coffee about the spout, the middle one the largest, each with a glint. */
function splashGeometry(look: SceneLook): BufferGeometry {
  const coffee = mix(look.workshop.wood, look.workshop.ink, 0.18);
  const glint = mix(PIP_WHITE, coffee, 0.25);
  const splash: Baking = { positions: [], colours: [] };
  for (const [dx, dy, r] of [
    [0, 0.02, 0.05],
    [-0.065, -0.012, 0.034],
    [0.06, -0.02, 0.03],
  ] as const) {
    const drop = tinted(
      new IcosahedronGeometry(r, 1).scale(0.85, 1.15, 0.6),
      coffee,
    );
    bakeGeometry(drop, new Matrix4().makeTranslation(dx, dy, 0), splash);
    drop.dispose();
    const shine = tinted(new IcosahedronGeometry(r * 0.28, 0), glint);
    bakeGeometry(
      shine,
      new Matrix4().makeTranslation(dx - r * 0.3, dy + r * 0.45, r * 0.5),
      splash,
    );
    shine.dispose();
  }
  return geometryOf(splash);
}

/**
 * The tower of empties at his other side, in the painting's colours and
 * inked round: PAINTING.tower.count takeaway cups stacked each on the
 * last's lid, a little askew, about its foot, so the fits can wobble it.
 */
export function portraitTowerGeometry(
  look: SceneLook,
  colour: string,
): BufferGeometry {
  const t = PAINTING.tower;
  const [nx, ny, nz] = PORTRAIT.nail;
  const foot = portraitTowerFoot();
  const art = asPainted(paintOf(look));
  const sleeve = new Color(colour);
  const tower: Baking = { positions: [], colours: [] };
  // Each empty stands on the last one's lid, turned a little its own way.
  const stack = new Matrix4().makeTranslation(
    nx + foot.x,
    ny + foot.y,
    nz + foot.z,
  );
  const size = new Matrix4().makeScale(t.scale, t.scale, t.scale * t.flat);
  for (let k = 0; k < t.count; k++) {
    if (k > 0)
      stack.multiply(
        new Matrix4().makeTranslation(0, (TAKEAWAY.top - 0.006) * t.scale, 0),
      );
    stack.multiply(
      new Matrix4().makeRotationZ([0.02, 0.09, -0.11, 0.07][k % 4] ?? 0),
    );
    const cup = merged(takeawayCup(art, sleeve, stack.clone().multiply(size)));
    bakeGeometry(
      cup,
      new Matrix4().makeTranslation(-nx - foot.x, -ny - foot.y, -nz - foot.z),
      tower,
    );
    cup.dispose();
  }
  inked(tower);
  return geometryOf(tower);
}

/** The tower's foot, in the portrait's space: it wobbles about it. */
export function portraitTowerFoot(): Vector3 {
  const t = PAINTING.tower;
  return new Vector3(t.x, CENTRE_Y + t.y, BOARD_Z + t.z);
}

/** A moving part's foot: its rest place in its parent, in the portrait's space. */
function footOf(part: Object3D): Vector3 {
  const rest = partOf(part)?.foot ?? new Vector3();
  return rest.clone().applyMatrix4(part.parent?.matrixWorld ?? new Matrix4());
}

/** The painting's inner edge, in the portrait's space: half its width and height, and its centre under the nail. */
export const PAINTING_INNER = { x: IN_X, y: IN_Y, centreY: CENTRE_Y } as const;
