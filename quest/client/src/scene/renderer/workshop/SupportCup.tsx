// The support cup on the workshop's workbench (SceneMount.support): a
// takeaway cup baked like the room, a faint warm glow under it, and steam
// rising from its lid, so the coffee reads as hot at a glance. The steam
// (./steam.ts, which Pip's portrait shares) is two soft plumes facing the
// camera, unlit and translucent: the shader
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
  DoubleSide,
  MeshBasicMaterial,
  type BufferGeometry as Geometry,
  type Material,
  type Mesh,
} from "three";
import type { SceneLook, SceneTier, ScreenOnShow } from "../../../mount/types";
import { SceneContext } from "../../context";
import { workshopOf } from "../../workshop/store";
import { CUP, cupGeometry, cupGlowGeometry } from "./room";
import { steamAt, steamGeometry, steamMaterial, type Plume } from "./steam";

/**
 * The phone's frame rate for the steam while Welcome shows: every second
 * refresh of a 60 Hz screen and every fourth at 120 Hz, so its frames come
 * evenly, and the slow rise steps less than a pixel between them.
 */
export const STEAM_FPS = 30;

/** Each plume: where it leaves the lid across the cup, its noise's seed, and how high it rises, as a share of CUP.steam. */
const PLUMES: readonly Plume[] = [
  [-0.012, 0, 1],
  [0.016, 0.61, 0.82],
];

/** How strongly the steam shows at rest, and the glow under the cup at rest and hovered. */
const STEAM_OPACITY = 0.88;
const GLOW = { rest: 0.4, hover: 0.85 } as const;
/** How fast the hover's brightening eases in and out, per second. */
const HOVER_RATE = 8;

/** Frees what a part of the room draws with once it no longer does. */
export function useDisposed<T extends Geometry | Material>(made: T): T {
  useEffect(
    () => () => {
      made.dispose();
    },
    [made],
  );
  return made;
}

/** The screen on show, read as it changes. */
export interface FollowedScreen {
  get: () => ScreenOnShow;
  subscribe: (fn: () => void) => () => void;
}

/** Whether Welcome's room is on show. */
export function useWelcome(screen: FollowedScreen): boolean {
  return useSyncExternalStore(
    screen.subscribe,
    () => screen.get().screen === "welcome",
  );
}

/**
 * The room's only frames of its own on a phone: STEAM_FPS while Welcome's
 * room is on show and the page runs, for the steam, which Pip's portrait
 * rides too. A desktop draws every frame anyway, and nowhere else does a
 * phone ask.
 */
export function useSteamFrames(
  tier: Exclude<SceneTier, "still">,
  running: boolean,
  welcome: boolean,
  invalidate: () => void,
): void {
  useEffect(() => {
    if (tier !== "phone" || !running || !welcome) return;
    const timer = setInterval(() => {
      invalidate();
    }, 1000 / STEAM_FPS);
    return () => {
      clearInterval(timer);
    };
  }, [tier, running, welcome, invalidate]);
}

interface Props {
  look: SceneLook;
  /** The support's colour, for the cup's sleeve. */
  colour: string;
  tier: Exclude<SceneTier, "still">;
  /** The render loop runs: false on a step or a hidden page. */
  running: boolean;
  /** The screen on show, read as it changes. */
  screen: FollowedScreen;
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
    useMemo(() => steamMaterial(look, STEAM_OPACITY), [look]),
  );
  const cup = useDisposed(
    useMemo(() => cupGeometry(look, colour), [look, colour]),
  );
  const glow = useDisposed(useMemo(() => cupGlowGeometry(look), [look]));
  const steam = useDisposed(
    useMemo(() => steamGeometry(PLUMES, CUP.steam), []),
  );

  // The phone draws the steam at STEAM_FPS while Welcome's room is on show
  // and the page runs, and the hover's easing whenever it changes.
  const welcome = useWelcome(screen);
  useSteamFrames(tier, running, welcome, invalidate);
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
    steamAt(steamMesh.current?.material, clock.elapsedTime, hovered.current);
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
