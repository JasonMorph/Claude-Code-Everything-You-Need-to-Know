// Pip's caffeine fits: under a second, every 5 to 8 seconds, the same at
// any frame rate, his antennas flung outward, never into each other, and
// at once when the support link is hovered, afresh past a fit's pop; where
// the room draws no frames of its own (a phone off Welcome, a hidden page)
// they pause as they stand, and the room asks a phone for frames only
// while Welcome shows.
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
  test("lasts under a second, twitches once after, and leaves every part at rest", () => {
    expect(FIT.seconds).toBeLessThan(1);
    expect(fitAt(0)).toBe(REST);
    expect(fitAt(FIT.settled)).toBe(REST);
    const mid = fitAt(0.2);
    expect(Math.abs(mid.shake.x) + Math.abs(mid.swing)).toBeGreaterThan(0);
    expect(mid.antennas[0].stretch).not.toBe(1);
    expect(mid.eyes).toBeGreaterThan(1.15);
    expect(fitAt(0.3).drop.shown).toBe(true);
    // Pip is still once his fit is over, but for the aftershock's twitch.
    const over = fitAt(FIT.seconds + 0.05);
    expect(Math.abs(over.shake.turn)).toBeLessThan(0.001);
    expect(over.eyes).toBeCloseTo(1, 3);
    expect(fitAt((FIT.after[0] + FIT.after[1]) / 2).eyes).toBeGreaterThan(1.1);
    // The frame rocks on, eased out: a frame before it settles is all but at rest.
    expect(Math.abs(fitAt(1.2).swing)).toBeGreaterThan(0.005);
    expect(Math.abs(fitAt(FIT.settled - 0.02).swing)).toBeLessThan(0.001);
  });

  test("flings the antennas outward, never in toward each other", () => {
    let widest = 0;
    for (let t = 0; t < FIT.settled; t += 1 / 240)
      for (const a of fitAt(t).antennas) {
        expect(a.turn).toBeGreaterThan(-0.02);
        widest = Math.max(widest, a.turn);
      }
    expect(widest).toBeGreaterThan(0.6);
  });

  test("comes every 5 to 8 seconds at random, holding still between", () => {
    const soonest = run(new CaffeineFits(() => 0), 16, 60);
    expect(soonest.starts.map((s) => Math.round(s * 10) / 10)).toEqual([
      5, 10, 15,
    ]);
    const latest = run(new CaffeineFits(() => 1), 17, 60);
    expect(latest.starts.map((s) => Math.round(s * 10) / 10)).toEqual([8, 16]);
    expect(run(new CaffeineFits(() => 0), 8, 60).pose).toBe(REST);
  });

  test("a hover in a fit's pop leaves it be; past it, a hover sets off a fresh fit, the frame rocking on", () => {
    const fits = new CaffeineFits(() => 1);
    fits.hover();
    run(fits, 0.2, 60);
    fits.hover();
    expect(run(fits, 0.2, 60).pose.eyes).toBeCloseTo(fitAt(0.4).eyes, 3);
    run(fits, 0.2, 60);
    fits.hover();
    const fresh = run(fits, 0.2, 60).pose;
    expect(fresh.eyes).toBeCloseTo(fitAt(0.2).eyes, 3);
    expect(fresh.shake.tall).toBeCloseTo(fitAt(0.2).shake.tall, 3);
    // The first fit's rock goes on under the new one.
    expect(Math.abs(fresh.swing - fitAt(0.2).swing)).toBeGreaterThan(0.01);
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
    expect(run(frame, FIT.settled, 60).pose).toBe(REST);
  });

  test("a hidden page or a stopped loop pauses a fit as it stands, and it goes on from there", () => {
    const workshop = createWorkshop();
    const { result, rerender } = renderHook(
      ({ alive }) => useCaffeine(workshop, alive),
      { initialProps: { alive: true } },
    );
    act(() => {
      workshop.setSupportHover(true);
    });
    const playing = run(result.current, 0.3, 60).pose;
    expect(playing).not.toBe(REST);
    rerender({ alive: false });
    expect(run(result.current, 2, 30).pose).toBe(playing);
    rerender({ alive: true });
    const next = result.current(1 / 60);
    expect(next.swing).toBeCloseTo(fitAt(0.3 + 1 / 60).swing, 4);
    expect(next.eyes).toBeCloseTo(fitAt(0.3 + 1 / 60).eyes, 4);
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
