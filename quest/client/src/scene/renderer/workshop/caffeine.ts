// Pip's caffeine fits in his portrait: every 5 to 8 seconds at random, and
// at once when the support cup's link is hovered, he has a fit of under a
// second. He winds up, squashed, then pops: stretched tall, his eyes
// bulging, his antennas splaying out on their stalks, the shock marks
// bursting out and a splash of coffee leaping out of his cup; then he
// buzzes, quick and blurred, and settles. A beat later an aftershock
// twitches through him, and the tower of empties beside him wobbles. The
// frame, knocked by the pop, rocks on its nail at a hanging frame's own
// slow pace and settles back to its crooked rest in under three seconds.
// Between fits everything holds still. Each part's pose is a function of
// the time into the fit alone, so a fit looks the same at any frame rate;
// the time is the drawn frames' own, so a fit pauses where no frame is
// drawn and goes on from there when frames come again.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Workshop } from "../../workshop/store";

/**
 * A fit's timing, in seconds: Pip's fit lasts `seconds`, his aftershock
 * twitches through `after`, and the frame has stopped rocking by
 * `settled`; the wait from one fit's start to the next is at random
 * between the two of `every`, and a hover sets off a fresh fit once the
 * one playing is `again` in, past its pop.
 */
export const FIT = {
  seconds: 0.95,
  after: [1.2, 1.4],
  settled: 2.6,
  every: [5, 8],
  again: 0.45,
} as const;

/** A drawn frame's step counts at most this, so a stall or a hidden page never skips a fit's middle. */
const MAX_STEP = 0.1;

/** Where every part stands at a moment of a fit; at rest, all zero or one. */
export interface FitPose {
  /** Pip and his cup: aside, up, turned about his soles, and squashed or stretched. */
  shake: { x: number; y: number; turn: number; wide: number; tall: number };
  /** His eyes' size: they bulge in the pop. */
  eyes: number;
  /** Each antenna's turn outward about its foot, never toward the other, and its stretch along its stalk. */
  antennas: readonly [Antenna, Antenna];
  /** The coffee's splash over the spout, while it shows: its rise and how far its drops have spread. */
  drop: { shown: boolean; x: number; y: number; spread: number };
  /** The shock marks over his head: how far they start out, 1 at rest. */
  marks: number;
  /** The tower of empties' wobble about its foot. */
  tower: number;
  /** The frame's swing on its nail, past its tilt. */
  swing: number;
  /** The steam's puff, 0 to 1. */
  puff: number;
}

interface Antenna {
  turn: number;
  stretch: number;
}

export const REST: FitPose = {
  shake: { x: 0, y: 0, turn: 0, wide: 1, tall: 1 },
  eyes: 1,
  antennas: [
    { turn: 0, stretch: 1 },
    { turn: 0, stretch: 1 },
  ],
  drop: { shown: false, x: 0, y: 0, spread: 1 },
  marks: 1,
  tower: 0,
  swing: 0,
  puff: 0,
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const wave = (hz: number, t: number, phase = 0) =>
  Math.sin(2 * Math.PI * hz * t + phase);
/** A hump from `a` to `b`: 0 at both ends, 1 midway. */
const hump = (a: number, b: number, t: number) =>
  t <= a || t >= b ? 0 : Math.sin((Math.PI * (t - a)) / (b - a));

/** A sprung part: kicked at `from`, ringing at `hz`, dying away at `decay` per second, its first moment eased in. */
function spring(t: number, from: number, hz: number, decay: number): number {
  const s = t - from;
  if (s <= 0) return 0;
  return smooth(0, 0.035, s) * Math.exp(-decay * s) * wave(hz, s);
}

/** When the pop comes, out of the wind-up. */
const POP = 0.1;

/**
 * An antenna's boing: flung outward on the pop and relaxing back, ringing
 * as it goes but never swinging in past its rest toward the other, with a
 * quick stretch up its stalk; a smaller one in the aftershock.
 */
function boing(t: number, end: number, hz: number): Antenna {
  const flung =
    smooth(POP - 0.01, POP + 0.04, t) *
    Math.exp(-4 * Math.max(0, t - POP - 0.04));
  const ring = spring(t, POP, hz, 5.5);
  const after = 0.25 * hump(FIT.after[0], FIT.after[0] + 0.16, t);
  const s = t - POP;
  const kick = s <= 0 ? 0 : smooth(0, 0.04, s) * Math.exp(-6 * s);
  return {
    turn: (0.62 * flung + 0.28 * ring) * end + after,
    stretch:
      1 + 0.3 * kick * Math.cos(2 * Math.PI * 4.2 * Math.max(0, s)) * end,
  };
}

/**
 * The frame's rock on its nail, `s` seconds after the pop knocked it: a
 * hanging frame's slow swing, about half a swing a second, dying away so
 * it is back at rest by FIT.settled.
 */
export function rockAt(s: number): number {
  if (s <= 0 || s >= FIT.settled - POP) return 0;
  const rest = 1 - smooth(FIT.settled - POP - 0.6, FIT.settled - POP, s);
  return 0.115 * smooth(0, 0.05, s) * Math.exp(-1.1 * s) * wave(0.55, s) * rest;
}

/** The pose `t` seconds into a fit: REST before it and from FIT.settled on. */
export function fitAt(t: number): FitPose {
  if (t <= 0 || t >= FIT.settled) return REST;
  // Pip's fit settles to rest by FIT.seconds; the aftershock comes after.
  const end = 1 - smooth(FIT.seconds - 0.25, FIT.seconds, t);
  // Wound up, squashed, then popped up, stretched tall.
  const windup = hump(0, POP + 0.02, t);
  const pop = hump(POP - 0.02, POP + 0.16, t);
  // Then a buzz, quick to come and slower to go, and the aftershock's.
  const buzz =
    smooth(POP + 0.04, POP + 0.09, t) *
    Math.exp(-2.4 * Math.max(0, t - POP - 0.09)) *
    end;
  const after = hump(FIT.after[0], FIT.after[1], t);
  // The splash leaves the spout on the pop, rises and falls back in.
  const flight = (t - POP - 0.02) / 0.52;
  const inFlight = flight > 0 && flight < 1;
  const eyesOut =
    smooth(POP - 0.01, POP + 0.04, t) *
    (1 - smooth(FIT.seconds - 0.45, FIT.seconds, t)) *
    (0.24 +
      0.06 * Math.exp(-7 * Math.max(0, t - POP - 0.04)) * wave(8, t - POP));
  return {
    shake: {
      x: (0.02 * buzz + 0.008 * after) * wave(19, t),
      y: 0.045 * pop + 0.012 * buzz * Math.abs(wave(9.5, t)),
      turn: (0.055 * buzz + 0.02 * after) * wave(15.5, t, 1.3),
      wide: 1 + 0.08 * windup - 0.07 * pop,
      tall: 1 - 0.12 * windup + 0.13 * pop + 0.02 * buzz,
    },
    eyes: 1 - 0.14 * windup + eyesOut + 0.2 * after,
    antennas: [boing(t, end, 6.1), boing(t, end, 7.0)],
    drop: inFlight
      ? {
          shown: true,
          x: -0.08 * Math.sin(Math.PI * flight),
          y: 4 * 0.27 * flight * (1 - flight),
          spread: 0.35 + 0.75 * Math.sin(Math.PI * Math.min(1, flight * 1.15)),
        }
      : REST.drop,
    marks:
      1 +
      0.45 *
        smooth(POP - 0.02, POP + 0.04, t) *
        Math.exp(-4.5 * Math.max(0, t - POP - 0.04)) *
        end +
      0.2 * after,
    tower:
      0.07 * spring(t, POP + 0.06, 3.1, 2.6) +
      0.035 * spring(t, FIT.after[0], 3.4, 3.5),
    swing: rockAt(t - POP) + 0.008 * buzz * wave(17, t),
    puff: 0.6 * smooth(POP - 0.02, POP + 0.1, t) * end,
  };
}

/**
 * When the fits come: the time of the frames drawn while the portrait
 * moves, the fits still playing (the latest moves Pip; an earlier one's
 * rock may still swing the frame), the next one's start, and the pose last
 * drawn. `random` gives each wait (0 to 1 across FIT.every).
 */
export class CaffeineFits {
  private now = 0;
  private starts: number[] = [];
  private next: number | null = null;
  private last: FitPose = REST;
  private readonly random: () => number;

  constructor(random: () => number = Math.random) {
    this.random = random;
  }

  private wait(): number {
    const [low, high] = FIT.every;
    return low + (high - low) * this.random();
  }

  private begin(at: number): void {
    this.starts = [...this.starts.slice(-1), at];
    this.next = at + this.wait();
  }

  /** A fit now, unless one is still in its pop: a fit past it starts afresh, its frame's rock going on under the new one. */
  hover(): void {
    const latest = this.starts.at(-1);
    if (latest !== undefined && this.now - latest < FIT.again) return;
    this.begin(this.now);
  }

  /** The pose last drawn, held while no frames are drawn. */
  get pose(): FitPose {
    return this.last;
  }

  /** The pose after a drawn frame `delta` seconds after the last. */
  step(delta: number): FitPose {
    if (this.next === null) this.next = this.now + this.wait();
    this.now += Math.min(Math.max(delta, 0), MAX_STEP);
    if (this.now >= this.next) this.begin(this.next);
    this.starts = this.starts.filter((s) => this.now - s < FIT.settled);
    const latest = this.starts.at(-1);
    let pose = latest === undefined ? REST : fitAt(this.now - latest);
    for (const s of this.starts.slice(0, -1)) {
      const rock = rockAt(this.now - s - POP);
      if (rock !== 0) pose = { ...pose, swing: pose.swing + rock };
    }
    this.last = pose;
    return pose;
  }
}

/**
 * The portrait's fits, stepped by each frame the renderer draws: while
 * `alive` (the Scene draws its room's frames: a desktop that runs, a phone
 * on Welcome), they come at random, and the support link's hover sets one
 * off at once; otherwise they pause, holding the pose last drawn, and go
 * on from there once alive again. Asks for no frame.
 */
export function useCaffeine(
  workshop: Workshop,
  alive: boolean,
): (delta: number) => FitPose {
  const [fits] = useState(() => new CaffeineFits());
  const live = useRef(false);
  useEffect(() => {
    live.current = alive;
    if (!alive) return;
    let hovered = workshop.supportHover();
    return workshop.subscribeSupportHover(() => {
      const now = workshop.supportHover();
      if (now && !hovered) fits.hover();
      hovered = now;
    });
  }, [workshop, alive, fits]);
  return useCallback(
    (delta: number) => (live.current ? fits.step(delta) : fits.pose),
    [fits],
  );
}
