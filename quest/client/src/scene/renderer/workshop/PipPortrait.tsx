// Pip's portrait on the workshop's back wall (SceneMount.support): the
// frame, the painting, a posed copy of the room's Pip with his big cup
// and the tower of empties (./portrait.ts), hung askew from its nail, the
// cup steaming as the workbench cup does (./steam.ts). It shows once the
// room's Pip has loaded his model, which it copies with no second fetch,
// and goes with it. Its caffeine fits (./caffeine.ts) move only where the
// room's frames are drawn: on a desktop that runs, and on a phone while
// Welcome shows, riding the steam's frames there and asking for none of
// its own; elsewhere a fit pauses as it stands.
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
import { MeshBasicMaterial, type Group, type Mesh, type Object3D } from "three";
import type { SceneLook, SceneTier } from "../../../mount/types";
import { SceneContext } from "../../context";
import { workshopOf } from "../../workshop/store";
import { REST, useCaffeine, type FitPose } from "./caffeine";
import {
  PORTRAIT,
  portraitFigure,
  portraitFrameGeometry,
  portraitMarksCentre,
  portraitMarksGeometry,
  portraitTowerFoot,
  portraitTowerGeometry,
} from "./portrait";
import { steamAt, steamGeometry, steamMaterial, type Plume } from "./steam";
import { useDisposed, useWelcome, type FollowedScreen } from "./SupportCup";

/** The big cup's steam: two plumes, out of step with the workbench cup's, rising beside his head and short of the frame's top. */
const PLUMES: readonly Plume[] = [
  [-0.065, 0.27, 1],
  [-0.025, 0.83, 0.78],
];
const STEAM = { rise: 0.42, opacity: 1.15, size: 1.1 } as const;

interface Props {
  look: SceneLook;
  /** The support's colour, for the burst and the cups' sleeves. */
  colour: string;
  /** The room's Pip's model at rest, once he has loaded it, as it changes. */
  model: {
    get: () => Object3D | null;
    subscribe: (fn: () => void) => () => void;
  };
  tier: Exclude<SceneTier, "still">;
  /** The render loop runs: false on a step or a hidden page. */
  running: boolean;
  screen: FollowedScreen;
}

/** The portrait, once the room's Pip has loaded his model. */
export const PipPortrait = memo(function PipPortrait({
  look,
  colour,
  model,
  tier,
  running,
  screen,
}: Props): ReactNode {
  const workshop = workshopOf(useContext(SceneContext));
  const invalidate = useThree((s) => s.invalidate);
  const rest = useSyncExternalStore(model.subscribe, model.get);
  const figure = useMemo(() => {
    if (rest === null) return null;
    try {
      return portraitFigure(rest, look, colour);
    } catch {
      // A model without a node the pose reads draws no portrait.
      return null;
    }
  }, [rest, look, colour]);
  useEffect(() => {
    if (figure === null) return;
    // Drawn once as it comes, on a phone too.
    invalidate();
    return () => {
      figure.body.dispose();
      figure.eyes.geometry.dispose();
      figure.drop.dispose();
      for (const a of figure.antennas) a.geometry.dispose();
    };
  }, [figure, invalidate]);
  const frame = useDisposed(
    useMemo(() => portraitFrameGeometry(look, colour), [look, colour]),
  );
  const marks = useDisposed(useMemo(() => portraitMarksGeometry(look), [look]));
  const marksAt = useMemo(() => portraitMarksCentre(), []);
  const tower = useDisposed(
    useMemo(() => portraitTowerGeometry(look, colour), [look, colour]),
  );
  const towerAt = useMemo(() => portraitTowerFoot(), []);
  const baked = useDisposed(
    useMemo(() => new MeshBasicMaterial({ vertexColors: true }), []),
  );
  const steaming = useDisposed(
    useMemo(() => steamMaterial(look, STEAM.opacity, STEAM.size), [look]),
  );
  const steam = useDisposed(
    useMemo(() => steamGeometry(PLUMES, STEAM.rise), []),
  );

  const welcome = useWelcome(screen);
  const alive = running && (tier === "desktop" || welcome);
  const fit = useCaffeine(workshop, alive);

  const hanging = useRef<Group>(null);
  const shaking = useRef<Group>(null);
  const eyes = useRef<Group>(null);
  const towering = useRef<Group>(null);
  const antennas = useRef<(Group | null)[]>([]);
  const drop = useRef<Group>(null);
  const marked = useRef<Group>(null);
  const steamMesh = useRef<Mesh>(null);
  const drawn = useRef<FitPose>(REST);
  useFrame(({ clock }, delta) => {
    const pose = fit(delta);
    steamAt(steamMesh.current?.material, clock.elapsedTime, pose.puff);
    // As last drawn, at rest or paused: nothing to set.
    if (pose === drawn.current) return;
    drawn.current = pose;
    const h = hanging.current;
    const s = shaking.current;
    if (h === null || s === null || figure === null) return;
    h.rotation.z = PORTRAIT.tilt + pose.swing;
    // The shock marks start up and out from his head, never out of the painting.
    marked.current?.scale.set(1 + (pose.marks - 1) * 0.2, pose.marks, 1);
    eyes.current?.scale.setScalar(pose.eyes);
    if (towering.current !== null) towering.current.rotation.z = pose.tower;
    const { shake } = pose;
    s.position.set(
      figure.soles.x + shake.x,
      figure.soles.y + shake.y,
      figure.soles.z,
    );
    s.rotation.z = shake.turn;
    s.scale.set(shake.wide, shake.tall, 1);
    pose.antennas.forEach((a, i) => {
      const g = antennas.current[i];
      if (g === null || g === undefined) return;
      g.rotation.z = (figure.antennas[i]?.outward ?? 1) * a.turn;
      g.scale.set(1 / Math.sqrt(a.stretch), a.stretch, 1);
    });
    const d = drop.current;
    if (d !== null) {
      d.visible = pose.drop.shown;
      d.position.set(
        figure.spout.x + pose.drop.x,
        figure.spout.y + pose.drop.y,
        figure.spout.z,
      );
      d.scale.setScalar(pose.drop.spread);
    }
  });

  if (figure === null) return null;
  const [nx, ny, nz] = PORTRAIT.nail;
  return (
    <group
      ref={hanging}
      position={[nx, ny, nz]}
      rotation={[0, 0, PORTRAIT.tilt]}
    >
      <mesh geometry={frame} material={baked} />
      <group ref={marked} position={marksAt}>
        <mesh geometry={marks} material={baked} />
      </group>
      <group ref={towering} position={towerAt}>
        <mesh geometry={tower} material={baked} />
      </group>
      <group ref={shaking} position={figure.soles}>
        <mesh geometry={figure.body} material={baked} />
        <group ref={eyes} position={figure.eyes.foot}>
          <mesh geometry={figure.eyes.geometry} material={baked} />
        </group>
        {figure.antennas.map((a, i) => (
          <group
            key={i}
            ref={(g) => {
              antennas.current[i] = g;
            }}
            position={a.foot}
          >
            <mesh geometry={a.geometry} material={baked} />
          </group>
        ))}
        <group ref={drop} position={figure.spout} visible={false}>
          <mesh geometry={figure.drop} material={baked} />
        </group>
        <mesh
          ref={steamMesh}
          geometry={steam}
          material={steaming}
          position={figure.lid}
          // The shader places every vertex, so the strips' own bounds say nothing.
          frustumCulled={false}
          renderOrder={2}
        />
      </group>
    </group>
  );
});
