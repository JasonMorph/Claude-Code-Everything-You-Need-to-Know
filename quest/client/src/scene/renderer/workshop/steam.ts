// The workshop's steam, shared by the support cup on the workbench and the
// big cup in Pip's portrait: soft plumes facing the camera, unlit and
// translucent. The shader scrolls a soft noise up each one, so wisps leave
// the lid faint, rise slowly, widen and curl, and fade out before the
// plume ends, each wisp on its own unrepeating course. Its time is the
// frame clock's, so it moves at the same speed at any frame rate.
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  ShaderMaterial,
} from "three";
import type { SceneLook } from "../../../mount/types";
import { mix } from "./bake";

/** A plume: where it leaves the lid across the cup, its noise's seed, and how high it rises, as a share of the steam's rise. */
export type Plume = readonly [across: number, seed: number, rise: number];

/** Rows along a plume and columns across it: enough for its sway to curve and its width to feather. */
const ROWS = 24;
const COLUMNS = 4;

/** The plumes, each a grid from the lid up, `rise` high at full share; the shader places every vertex. */
export function steamGeometry(
  plumes: readonly Plume[],
  rise: number,
): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const attributes: number[] = [];
  const index: number[] = [];
  for (const [across, seed, share] of plumes) {
    const first = positions.length / 3;
    for (let row = 0; row <= ROWS; row++)
      for (let column = 0; column <= COLUMNS; column++) {
        positions.push(0, 0, 0);
        uvs.push(column / COLUMNS, row / ROWS);
        attributes.push(across, seed, share * rise);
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
  g.setAttribute("plume", new Float32BufferAttribute(attributes, 3));
  g.setIndex(index);
  return g;
}

const STEAM_VERTEX = /* glsl */ `
uniform float time;
uniform float hover;
uniform float size;
attribute vec3 plume;
varying vec2 at;
varying float seed;
void main() {
  float v = uv.y;
  float h = plume.z * v * (1.0 + 0.1 * hover);
  float t = time + plume.y * 40.0;
  // A slow sway, out of step between the plumes, that grows as it rises.
  float sway = size * v * v * (0.05 * sin(t * 0.31 + v * 1.7)
    + 0.03 * sin(t * 0.19 + 2.1 - v * 2.3));
  vec4 view = modelViewMatrix * vec4(plume.x + sway, h, 0.0, 1.0);
  // Its width faces the camera, widening as it rises.
  view.x += (uv.x - 0.5) * mix(0.08, 0.3, v) * size * (1.0 + 0.15 * hover);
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

/**
 * The steam's material: near white in the paper's warmth in each look,
 * `opacity` at rest, its width and sway `size` times the workbench cup's.
 * The renderer sets `time` from the frame clock and `hover` from 0 to 1.
 */
export function steamMaterial(
  look: SceneLook,
  opacity: number,
  size = 1,
): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      hover: { value: 0 },
      size: { value: size },
      // Halfway from the paper to white, in linear light as three mixes.
      colour: { value: mix(look.workshop.paper, new Color(1, 1, 1), 0.5) },
      opacity: { value: opacity },
    },
    vertexShader: STEAM_VERTEX,
    fragmentShader: STEAM_FRAGMENT,
    transparent: true,
    depthWrite: false,
    // Every strip faces the camera, so one pass draws both sides.
    side: DoubleSide,
    forceSinglePass: true,
  });
}

/** Sets a steam material's clock and hover. */
export function steamAt(material: unknown, time: number, hover: number): void {
  if (!(material instanceof ShaderMaterial)) return;
  const u = material.uniforms;
  if (u.time !== undefined) u.time.value = time;
  if (u.hover !== undefined) u.hover.value = hover;
}
