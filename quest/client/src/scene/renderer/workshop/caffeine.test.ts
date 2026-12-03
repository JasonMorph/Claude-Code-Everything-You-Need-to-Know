// Pip's caffeine fits: under a second, every 5 to 8 seconds, the same at
// any frame rate, and at once when the support link is hovered; where the
// room draws no frames of its own (a phone off Welcome) they hold still,
// and the room asks a phone for frames only while Welcome shows.
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { createWorkshop } from "../../workshop/store";
import {
  CaffeineFits,
  FIT,
  REST,
  fitAt,
  useCaffeine,
  type FitPose,
} from "./caffeine";
import { useSteamFrames } from "./SupportCup";

/** Frames drawn `seconds` on at `fps`, giving the last pose and the moments a fit started. */
function run(
  frame: CaffeineFits | ((delta: number) => FitPose),
  seconds: number,
  fps: number,
) {
  const step =
    frame instanceof CaffeineFits ? (d: number) => frame.step(d) : frame;
  const starts: number[] = [];
  let pose = REST;
  const frames = Math.round(seconds * fps);
  for (let i = 1; i <= frames; i++) {
    const was = pose;
    pose = step(1 / fps);
    if (pose !== REST && was === REST) starts.push(i / fps);
  }
  return { pose, starts };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("a caffeine fit", () => {
  test("lasts under a second and leaves every part at rest", () => {
    expect(FIT.seconds).toBeLessThan(1);
    expect(fitAt(0)).toBe(REST);
    expect(fitAt(FIT.seconds)).toBe(REST);
    const mid = fitAt(0.2);
    expect(Math.abs(mid.shake.x) + Math.abs(mid.swing)).toBeGreaterThan(0);
    expect(mid.antennas[0].stretch).not.toBe(1);
    expect(fitAt(0.3).drop.shown).toBe(true);
    // Eased out: a frame before the end is all but at rest.
    const late = fitAt(FIT.seconds - 0.02);
    expect(Math.abs(late.swing)).toBeLessThan(0.001);
    expect(Math.abs(late.shake.turn)).toBeLessThan(0.001);
  });

  test("comes every 5 to 8 seconds at random, holding still between", () => {
    const soonest = run(new CaffeineFits(() => 0), 16, 60);
    expect(soonest.starts.map((s) => Math.round(s * 10) / 10)).toEqual([
      5, 10, 15,
    ]);
    const latest = run(new CaffeineFits(() => 1), 17, 60);
    expect(latest.starts.map((s) => Math.round(s * 10) / 10)).toEqual([8, 16]);
    expect(run(new CaffeineFits(() => 0), 6.5, 60).pose).toBe(REST);
  });

  test("looks the same at any frame rate", () => {
    const at = (fps: number) => {
      const fits = new CaffeineFits(() => 0);
      run(fits, 5, fps);
      return run(fits, 0.3, fps).pose;
    };
    const slow = at(30);
    const fast = at(120);
    expect(slow.swing).toBeCloseTo(fast.swing, 3);
    expect(slow.shake.x).toBeCloseTo(fast.shake.x, 3);
    expect(slow.antennas[1].turn).toBeCloseTo(fast.antennas[1].turn, 3);
  });
});

describe("the portrait's fits in the room", () => {
  test("the support link's hover sets one off at once", () => {
    const workshop = createWorkshop();
    const { result } = renderHook(() => useCaffeine(workshop, true));
    const frame = result.current;
    expect(frame(1 / 60)).toBe(REST);
    act(() => {
      workshop.setSupportHover(true);
    });
    expect(frame(1 / 60)).not.toBe(REST);
    // Still hovered once it ends, it waits for the next.
    expect(run(frame, 1, 60).pose).toBe(REST);
  });

  test("where the room draws no frames of its own they hold still, a hover too", () => {
    const workshop = createWorkshop();
    const { result } = renderHook(() => useCaffeine(workshop, false));
    act(() => {
      workshop.setSupportHover(true);
    });
    expect(run(result.current, 20, 30).starts).toEqual([]);
  });

  test("a phone is asked for frames only while Welcome shows, for the steam the fits ride", () => {
    vi.useFakeTimers();
    const invalidate = vi.fn();
    const frames = (
      tier: "phone" | "desktop",
      running: boolean,
      welcome: boolean,
    ) => {
      invalidate.mockClear();
      const { unmount } = renderHook(() => {
        useSteamFrames(tier, running, welcome, invalidate);
      });
      vi.advanceTimersByTime(2000);
      unmount();
      return invalidate.mock.calls.length;
    };
    expect(frames("phone", true, false)).toBe(0);
    expect(frames("phone", false, true)).toBe(0);
    expect(frames("desktop", true, true)).toBe(0);
    expect(frames("phone", true, true)).toBeGreaterThanOrEqual(58);
  });
});
