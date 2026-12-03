// Pip's caffeine fits in his portrait: every 5 to 8 seconds at random, and
// at once when the support cup's link is hovered, he has a fit for under a
// second. He jolts, shakes and hops, his antennas boing on their stalks, a
// drop of coffee sloshes up out of his cup and falls back in, and the frame
// swings on its nail and settles. Between fits he holds still. Each part's
// pose is a function of the time into the fit alone, eased in and out to
// rest, so a fit looks the same at any frame rate; the time is the frames'
// own, so a fit pauses where no frame is drawn.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Workshop } from "../../workshop/store";

/** A fit's length, in seconds, and the wait from one fit's start to the next, at random between the two. */
export const FIT = { seconds: 0.95, every: [5, 8] } as const;

/** A drawn frame's step counts at most this, so a stall or a hidden page never skips a fit's middle. */
const MAX_STEP = 0.1;

/** Where every part stands at a moment of a fit; at rest, all zero or one. */
export interface FitPose {
  /** Pip and his cup: aside, up, turned about his soles, and squashed or stretched. */
  shake: { x: number; y: number; turn: number; wide: number; tall: number };
  /** Each antenna's turn about its foot and stretch along its stalk. */
  antennas: readonly [Antenna, Antenna];
  /** The coffee drop over the spout, while it shows, and its stretch. */
  drop: { shown: boolean; x: number; y: number; wide: number; tall: number };
  /** The shock marks over his head: how far they start out, 1 at rest. */
  marks: number;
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
  antennas: [
    { turn: 0, stretch: 1 },
    { turn: 0, stretch: 1 },
  ],
  drop: { shown: false, x: 0, y: 0, wide: 1, tall: 1 },
  marks: 1,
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

/** A sprung part: kicked at `from`, ringing at `hz`, dying away at `decay` per second, its first moment eased in. */
function spring(t: number, from: number, hz: number, decay: number): number {
  const s = t - from;
  if (s <= 0) return 0;
  return smooth(0, 0.035, s) * Math.exp(-decay * s) * wave(hz, s);
}

/** An antenna's boing: a quick stretch up its stalk and a ringing wag. */
function boing(t: number, end: number, side: 1 | -1, hz: number): Antenna {
  const s = t - 0.05;
  const kick = s <= 0 ? 0 : smooth(0, 0.04, s) * Math.exp(-5.5 * s);
  return {
    turn: side * 0.5 * spring(t, 0.05, hz, 4.2) * end,
    stretch:
      1 + 0.34 * kick * Math.cos(2 * Math.PI * 4.2 * Math.max(0, s)) * end,
  };
}

/** The pose `t` seconds into a fit: REST before it and from FIT.seconds on. */
export function fitAt(t: number): FitPose {
  if (t <= 0 || t >= FIT.seconds) return REST;
  // Everything settles to rest by the fit's end.
  const end = 1 - smooth(FIT.seconds - 0.22, FIT.seconds, t);
  // A jolt first, squashed down, then the shake, quick to come and slower to go.
  const jolt = t < 0.08 ? Math.sin((Math.PI * t) / 0.08) : 0;
  const shaking =
    smooth(0.05, 0.1, t) * Math.exp(-3 * Math.max(0, t - 0.1)) * end;
  // A drop of coffee leaves the spout, rises and falls back in.
  const flight = (t - 0.1) / 0.5;
  const inFlight = flight > 0 && flight < 1;
  const rising = Math.abs(1 - 2 * flight);
  const grow = smooth(0, 0.1, flight) * smooth(0, 0.1, 1 - flight);
  return {
    shake: {
      x: 0.032 * shaking * wave(11, t),
      y: 0.026 * shaking * Math.abs(wave(5.5, t)),
      turn: 0.085 * shaking * wave(8, t, 1.3),
      wide: 1 + 0.05 * jolt - 0.025 * shaking,
      tall: 1 - 0.07 * jolt + 0.045 * shaking,
    },
    antennas: [boing(t, end, 1, 5.6), boing(t, end, -1, 6.5)],
    drop: inFlight
      ? {
          shown: true,
          x: -0.035 * Math.sin(Math.PI * flight),
          y: 4 * 0.3 * flight * (1 - flight),
          wide: grow / Math.sqrt(1 + 0.4 * rising),
          tall: grow * (1 + 0.4 * rising),
        }
      : REST.drop,
    marks:
      1 +
      0.1 * smooth(0.03, 0.1, t) * Math.exp(-4 * Math.max(0, t - 0.1)) * end,
    swing: 0.05 * spring(t, 0.05, 1.7, 3.3) * end,
    puff: 0.4 * smooth(0, 0.12, t) * end,
  };
}

/**
 * When the fits come: the time of the frames drawn while the portrait
 * moves, the fit playing, and the next one's start. `random` gives each
 * wait (0 to 1 across FIT.every).
 */
export class CaffeineFits {
  private now = 0;
  private start: number | null = null;
  private next: number | null = null;

  constructor(private readonly random: () => number = Math.random) {}

  private wait(): number {
    const [low, high] = FIT.every;
    return low + (high - low) * this.random();
  }

  /** A fit now, unless one plays. */
  hover(): void {
    if (this.start !== null) return;
    this.start = this.now;
    this.next = this.now + this.wait();
  }

  /** Stops at rest: a fit playing ends, and the next waits a whole wait from when the frames come again. */
  hold(): void {
    this.start = null;
    this.next = null;
  }

  /** The pose after a drawn frame `delta` seconds after the last. */
  step(delta: number): FitPose {
    if (this.next === null) this.next = this.now + this.wait();
    this.now += Math.min(Math.max(delta, 0), MAX_STEP);
    if (this.start === null && this.now >= this.next) {
      this.start = this.next;
      this.next = this.start + this.wait();
    }
    if (this.start === null) return REST;
    const into = this.now - this.start;
    if (into >= FIT.seconds) this.start = null;
    return fitAt(into);
  }
}

/**
 * The portrait's fits, stepped by each frame the renderer draws: while
 * `alive` (the Scene draws its room's frames: a desktop that runs, a phone
 * on Welcome), they come at random, and the support link's hover sets one
 * off at once; otherwise they hold still at rest. Asks for no frame.
 */
export function useCaffeine(
  workshop: Workshop,
  alive: boolean,
): (delta: number) => FitPose {
  const [fits] = useState(() => new CaffeineFits());
  const live = useRef(false);
  useEffect(() => {
    live.current = alive;
    if (!alive) {
      fits.hold();
      return;
    }
    let hovered = workshop.supportHover();
    return workshop.subscribeSupportHover(() => {
      const now = workshop.supportHover();
      if (now && !hovered) fits.hover();
      hovered = now;
    });
  }, [workshop, alive, fits]);
  return useCallback(
    (delta: number) => (live.current ? fits.step(delta) : REST),
    [fits],
  );
}
