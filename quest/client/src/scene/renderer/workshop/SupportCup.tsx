// The support cup on the workshop's shelf (SceneMount.support): a
// takeaway cup baked like the room, a faint warm glow under it, and steam
// rising from its lid, so the coffee reads as hot at a glance. The steam
// is a few soft ribbons the shader sways and fades, unlit and translucent,
// facing the camera. The page's link over the cup sets the workshop's
// hover flag, which brightens the glow and thickens the steam; the mesh
// itself takes no pick. A desktop draws every frame anyway; a phone draws
// on demand, so while Welcome shows its room the steam asks for frames at
// a capped rate, and nowhere else.
import { useFrame, useThree } from "@react-three/fiber";
import {
  memo,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  MeshBasicMaterial,
  ShaderMaterial,
  type BufferGeometry as Geometry,
  type Material,
  type Mesh,
} from "three";
import type { SceneLook, SceneTier, ScreenOnShow } from "../../../mount/types";
import { SceneContext } from "../../context";
import { workshopOf } from "../../workshop/store";
import { mix } from "./bake";
import { CUP, cupGeometry, cupGlowGeometry, STEAM_LEAN } from "./room";

/**
 * The phone's frame rate for the steam while Welcome shows: enough for a
 * soft rise and sway, a quarter or so of a full-rate loop's frames.
 */
export const STEAM_FPS = 18;

/** Each wisp: where it leaves the lid across the cup, its phase, and how high it rises, as a share of CUP.steam. */
const WISPS: readonly (readonly [number, number, number])[] = [
  [-0.032, 0, 0.82],
  [0.004, 0.37, 1],
  [0.036, 0.71, 0.9],
];
/** Rows along a wisp: enough for its sway to curve smoothly. */
const ROWS = 24;

/** The wisps' ribbons, each a strip from the lid up; the shader places every vertex. */
function steamGeometry(): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const wisps: number[] = [];
  const index: number[] = [];
  for (const [across, phase, rise] of WISPS) {
    const first = positions.length / 3;
    for (let row = 0; row <= ROWS; row++)
      for (const side of [0, 1]) {
        positions.push(0, 0, 0);
        uvs.push(side, row / ROWS);
        wisps.push(across, phase, rise * CUP.steam);
      }
    for (let row = 0; row < ROWS; row++) {
      const a = first + row * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  g.setAttribute("wisp", new Float32BufferAttribute(wisps, 3));
  g.setIndex(index);
  return g;
}

const STEAM_VERTEX = /* glsl */ `
uniform float time;
uniform float hover;
uniform float lean;
attribute vec3 wisp;
varying float along;
varying float across;
varying float phase;
void main() {
  float v = uv.y;
  phase = wisp.y * 6.2832;
  float rise = wisp.z * (1.0 + 0.12 * hover);
  float h = rise * v;
  // A wave travelling up the wisp, growing as it rises, and a slow drift.
  float sway = (0.006 + 0.07 * v) * sin(v * 6.5 - time * 2.3 + phase)
    + 0.025 * v * sin(time * 0.6 + phase * 1.3);
  // It leans forward off the lid, out from under the board above, then rises.
  vec3 at = vec3(wisp.x + sway, h, lean * (1.0 - exp(-h / 0.07)));
  vec4 view = modelViewMatrix * vec4(at, 1.0);
  // Its width faces the camera, widening as it rises.
  view.x += (uv.x - 0.5) * mix(0.055, 0.13, v) * (1.0 + 0.35 * hover);
  gl_Position = projectionMatrix * view;
  along = v;
  across = uv.x * 2.0 - 1.0;
}
`;

const STEAM_FRAGMENT = /* glsl */ `
uniform float time;
uniform float hover;
uniform vec3 colour;
uniform float opacity;
varying float along;
varying float across;
varying float phase;
void main() {
  // In over the lid, out toward the top.
  float ends = smoothstep(0.0, 0.12, along) * (1.0 - smoothstep(0.5, 1.0, along));
  // Puffs rising along it, and the wisp breathing in and out on its own.
  float puffs = 0.72 + 0.28 * sin(along * 9.0 - time * 3.1 + phase * 1.7);
  float breath = 0.78 + 0.22 * sin(time * 0.85 + phase);
  float edge = 1.0 - across * across;
  float a = ends * puffs * breath * edge * edge * opacity * (1.0 + 0.55 * hover);
  gl_FragColor = vec4(colour, clamp(a, 0.0, 1.0));
  #include <colorspace_fragment>
}
`;

/** How strongly the steam shows at rest, and the glow under the cup at rest and hovered. */
const STEAM_OPACITY = 0.95;
const GLOW = { rest: 0.4, hover: 0.85 } as const;
/** How fast the hover's brightening eases in and out, per second. */
const HOVER_RATE = 8;

/** Frees what the cup draws with once it no longer does. */
function useDisposed<T extends Geometry | Material>(made: T): T {
  useEffect(
    () => () => {
      made.dispose();
    },
    [made],
  );
  return made;
}

interface Props {
  look: SceneLook;
  /** The support's colour, for the cup's sleeve. */
  colour: string;
  tier: Exclude<SceneTier, "still">;
  /** The render loop runs: false on a step or a hidden page. */
  running: boolean;
  /** The screen on show, read as it changes. */
  screen: {
    get: () => ScreenOnShow;
    subscribe: (fn: () => void) => () => void;
  };
}

/** The cup, its glow and its steam. */
export const SupportCup = memo(function SupportCup({
  look,
  colour,
  tier,
  running,
  screen,
}: Props): ReactNode {
  const workshop = workshopOf(useContext(SceneContext));
  const invalidate = useThree((s) => s.invalidate);
  const baked = useDisposed(
    useMemo(() => new MeshBasicMaterial({ vertexColors: true }), []),
  );
  const glowing = useDisposed(
    useMemo(
      () =>
        new MeshBasicMaterial({
          vertexColors: true,
          transparent: true,
          depthWrite: false,
          side: DoubleSide,
          opacity: GLOW.rest,
        }),
      [],
    ),
  );
  const steaming = useDisposed(
    useMemo(
      () =>
        new ShaderMaterial({
          uniforms: {
            time: { value: 0 },
            hover: { value: 0 },
            lean: { value: STEAM_LEAN },
            // The paper's warmth, near white, in each look.
            colour: { value: mix(look.workshop.paper, "#ffffff", 0.5) },
            opacity: { value: STEAM_OPACITY },
          },
          vertexShader: STEAM_VERTEX,
          fragmentShader: STEAM_FRAGMENT,
          transparent: true,
          depthWrite: false,
          side: DoubleSide,
        }),
      [look],
    ),
  );
  const cup = useDisposed(
    useMemo(() => cupGeometry(look, colour), [look, colour]),
  );
  const glow = useDisposed(useMemo(() => cupGlowGeometry(look), [look]));
  const steam = useDisposed(useMemo(() => steamGeometry(), []));

  // The phone draws the steam at STEAM_FPS while Welcome's room is on show
  // and the page runs, and the hover's easing whenever it changes.
  const welcome = useSyncExternalStore(
    screen.subscribe,
    () => screen.get().screen === "welcome",
  );
  useEffect(() => {
    if (tier !== "phone" || !running || !welcome) return;
    const timer = setInterval(() => {
      invalidate();
    }, 1000 / STEAM_FPS);
    return () => {
      clearInterval(timer);
    };
  }, [tier, running, welcome, invalidate]);
  useEffect(
    () =>
      workshop.subscribeSupportHover(() => {
        invalidate();
      }),
    [workshop, invalidate],
  );

  const hovered = useRef(0);
  const glowMesh = useRef<Mesh>(null);
  const steamMesh = useRef<Mesh>(null);
  useFrame(({ clock }, delta) => {
    const to = workshop.supportHover() ? 1 : 0;
    const step = Math.min(1, Math.min(delta, 0.1) * HOVER_RATE);
    hovered.current += (to - hovered.current) * step;
    if (Math.abs(to - hovered.current) < 0.01) hovered.current = to;
    else if (tier === "phone") invalidate();
    const steamed = steamMesh.current?.material;
    if (steamed instanceof ShaderMaterial) {
      const { time, hover } = steamed.uniforms;
      if (time !== undefined) time.value = clock.elapsedTime;
      if (hover !== undefined) hover.value = hovered.current;
    }
    const glowed = glowMesh.current?.material;
    if (glowed instanceof MeshBasicMaterial)
      glowed.opacity = GLOW.rest + (GLOW.hover - GLOW.rest) * hovered.current;
  });

  return (
    <group>
      <mesh geometry={cup} material={baked} />
      <mesh ref={glowMesh} geometry={glow} material={glowing} renderOrder={1} />
      <mesh
        ref={steamMesh}
        geometry={steam}
        material={steaming}
        position={[CUP.x, CUP.y + CUP.height, CUP.z]}
        // The shader places every vertex, so the strips' own bounds say nothing.
        frustumCulled={false}
        renderOrder={2}
      />
    </group>
  );
});
