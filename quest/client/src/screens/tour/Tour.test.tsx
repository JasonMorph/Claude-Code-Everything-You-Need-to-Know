import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vitest";
import { askForTour, endTour, useTourAsked } from "../../lib/tour";
import { placeCard } from "./Tour";

const view = { width: 1440, height: 900 };
const card = { width: 352, height: 180 };

describe("the tour's card", () => {
  test("goes below its light when there is room", () => {
    expect(
      placeCard({ top: 200, left: 20, width: 600, height: 200 }, card, view),
    ).toEqual({ top: 412, left: 20 });
  });

  test("goes above a light at the window's foot", () => {
    expect(
      placeCard({ top: 830, left: 0, width: 650, height: 70 }, card, view),
    ).toEqual({ top: 638, left: 12 });
  });

  test("goes beside a light as tall as the window, left when the right has no room", () => {
    expect(
      placeCard({ top: 4, left: 640, width: 796, height: 892 }, card, view),
    ).toEqual({ top: 12, left: 276 });
    expect(
      placeCard({ top: 4, left: 4, width: 600, height: 892 }, card, view),
    ).toEqual({ top: 12, left: 616 });
  });

  test("keeps inside the window, and goes to its foot when no side has room", () => {
    expect(
      placeCard({ top: 300, left: 1300, width: 100, height: 40 }, card, view),
    ).toEqual({ top: 352, left: 1076 });
    expect(
      placeCard({ top: 4, left: 4, width: 382, height: 836 }, card, {
        width: 390,
        height: 844,
      }),
    ).toEqual({ top: 652, left: 19 });
  });
});

describe("the tour's ask", () => {
  afterEach(() => {
    localStorage.clear();
  });

  test("stays in this browser until the tour ends", () => {
    const { result } = renderHook(() => useTourAsked());
    expect(result.current).toBe(false);
    act(() => {
      askForTour();
    });
    expect(result.current).toBe(true);
    expect(localStorage.getItem("quest.tour")).toBe("asked");
    act(() => {
      endTour();
    });
    expect(result.current).toBe(false);
    expect(localStorage.getItem("quest.tour")).toBeNull();
  });
});
