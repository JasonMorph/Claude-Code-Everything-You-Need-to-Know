import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { Miniature } from "./Miniature";
import { MOMENT_MS } from "./scenes";

const moment = () =>
  Number(
    document.querySelector("[data-miniature]")?.getAttribute("data-moment"),
  );

describe("How it works' miniature", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    delete document.documentElement.dataset.motion;
  });

  test("plays a scene's moments one after another, then holds the last", () => {
    render(<Miniature scene="step" />);
    expect(moment()).toBe(0);
    for (const at of [1, 2, 3, 4]) {
      act(() => {
        vi.advanceTimersByTime(MOMENT_MS);
      });
      expect(moment()).toBe(at);
    }
    act(() => {
      vi.advanceTimersByTime(MOMENT_MS * 5);
    });
    expect(moment()).toBe(4);
  });

  test("with motion reduced it shows the last moment at once, as a still", () => {
    document.documentElement.dataset.motion = "reduce";
    render(<Miniature scene="computer" />);
    expect(moment()).toBe(3);
  });

  test("is one picture to a screen reader, named for what its last moment shows", () => {
    render(<Miniature scene="claude" />);
    expect(
      screen.getByRole("img", {
        name: "In the terminal, Claude Code is started in the project folder, with your account.",
      }),
    ).toBeInTheDocument();
  });
});
