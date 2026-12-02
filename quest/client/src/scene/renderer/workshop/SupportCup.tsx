// The support cup on the workshop's workbench (SceneMount.support): a
// takeaway cup baked like the room, a faint warm glow under it, and steam
// rising from its lid, so the coffee reads as hot at a glance. The steam
// is two soft plumes facing the camera, unlit and translucent: the shader
// scrolls a soft noise up each one, so wisps leave the lid faint, rise
// slowly, widen and curl, and fade out before the plume ends, each wisp on
// its own unrepeating course. The page's link over the cup sets the
// workshop's hover flag, which brightens the glow and thickens the steam;
// the mesh itself takes no pick. A desktop draws every frame anyway; a
// phone draws on demand, so while Welcome shows its room the steam asks
// for frames at a capped rate, and nowhere else.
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
import { CUP, cupGeometry, cupGlowGeometry } from "./room";

/**
 * The phone's frame rate for the steam while Welcome shows: every second
 * refresh of a 60 Hz screen and every fourth at 120 Hz, so its frames come
 * evenly, and the slow rise steps less than a pixel between them.
 */
export const STEAM_FPS = 30;

/** Each plume: where it leaves the lid across the cup, its noise's seed, and how high it rises, as a share of CUP.steam. */
const PLUMES: readonly (readonly [number, number, number])[] = [
  [-0.012, 0, 1],
  [0.016, 0.61, 0.82],
];
/** Rows along a plume and columns across it: enough for its sway to curve and its width to feather. */
const ROWS = 24;
const COLUMNS = 4;

/** The plumes, each a grid from the lid up; the shader places every vertex. */
function steamGeometry(): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const plumes: number[] = [];
  const index: number[] = [];
  for (const [across, seed, rise] of PLUMES) {
    const first = positions.length / 3;
    for (let row = 0; row <= ROWS; row++)
      for (let column = 0; column <= COLUMNS; column++) {
        positions.push(0, 0, 0);
        uvs.push(column / COLUMNS, row / ROWS);
        plumes.push(across, seed, rise * CUP.steam);
      }
    for (let row = 0; row < ROWS; row++)
      for (let column = 0; column < COLUMNS; column++) {
        const a = first + row * (COLUMNS + 1) + column;
        const b = a + COLUMNS + 1;
        index.push(a, a + 1, b, a + 1, b + 1, b);
      }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  g.setAttribute("plume", new Float32BufferAttribute(plumes, 3));
  g.setIndex(index);
  return g;
}

const STEAM_VERTEX = /* glsl */ `
uniform float time;
uniform float hover;
attribute vec3 plume;
varying vec2 at;
varying float seed;
void main() {
  float v = uv.y;
  float h = plume.z * v * (1.0 + 0.1 * hover);
  float t = time + plume.y * 40.0;
  // A slow sway, out of step between the plumes, that grows as it rises.
  float sway = v * v * (0.05 * sin(t * 0.31 + v * 1.7)
    + 0.03 * sin(t * 0.19 + 2.1 - v * 2.3));
  vec4 view = modelViewMatrix * vec4(plume.x + sway, h, 0.0, 1.0);
  // Its width faces the camera, widening as it rises.
  view.x += (uv.x - 0.5) * mix(0.08, 0.3, v) * (1.0 + 0.15 * hover);
  gl_Position = projectionMatrix * view;
  at = uv;
  seed = plume.y;
}
`;

const STEAM_FRAGMENT = /* glsl */ `
uniform float time;
uniform float hover;
uniform vec3 colour;
uniform float opacity;
varying vec2 at;
varying float seed;
// Value noise over a 289-cell tile, so its cells stay small numbers however long the page runs.
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = mod(floor(p), 289.0);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  vec2 j = mod(i + 1.0, 289.0);
  return mix(
    mix(hash(i), hash(vec2(j.x, i.y)), u.x),
    mix(hash(vec2(i.x, j.y)), hash(j), u.x),
    u.y
  );
}
void main() {
  // The noise rises through the plume, slowly, bent sideways by a slower
  // noise of its own so its wisps curl as they go.
  vec2 p = vec2((at.x - 0.5) * 1.6, at.y * 1.8 - time * 0.4) + seed * 31.0;
  p.x += 0.9 * (noise(vec2(at.y * 1.3 - time * 0.21, seed * 7.0 + time * 0.05)) - 0.5);
  float d = 0.62 * noise(p) + 0.38 * noise(p * 2.1 + vec2(5.2, 1.3));
  // Over the lid the steam is one thin, steady stream; higher, it breaks into wisps.
  d += 0.3 * (1.0 - smoothstep(0.0, 0.4, at.y));
  d = smoothstep(mix(0.32, 0.24, hover), 0.78, d);
  // Feathered sides, faint over the lid and gone before the plume ends.
  float side = 1.0 - smoothstep(0.2, 1.0, abs(at.x - 0.5) * 2.0);
  float ends = smoothstep(0.0, 0.1, at.y) * (1.0 - smoothstep(0.4, 0.92, at.y));
  float a = d * side * ends * opacity * (1.0 + 0.35 * hover);
  gl_FragColor = vec4(colour, clamp(a, 0.0, 1.0));
  #include <colorspace_fragment>
}
`;

/** How strongly the steam shows at rest, and the glow under the cup at rest and hovered. */
const STEAM_OPACITY = 0.88;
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
