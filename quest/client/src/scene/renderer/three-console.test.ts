import { afterEach, expect, test, vi } from "vitest";
import { Clock, warn } from "three";
import {
  R3F_CLOCK_WARNING,
  keepThreeConsole,
  threeConsole,
} from "./three-console";

afterEach(() => {
  vi.restoreAllMocks();
});

test("three's Clock warning, which React Three Fiber's roots raise, stays off the console", () => {
  const warned = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  keepThreeConsole();
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- the very warning under test.
  new Clock();
  expect(warned).not.toHaveBeenCalled();
  threeConsole("warn", R3F_CLOCK_WARNING);
  expect(warned).not.toHaveBeenCalled();
});

test("every other message of three's still reaches the console", () => {
  const warned = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
  keepThreeConsole();
  warn("WebGLRenderer: something else.", 1);
  expect(warned).toHaveBeenCalledWith(
    "THREE.WebGLRenderer: something else.",
    1,
  );
  threeConsole("error", "THREE.Broken", {
    isStackTrace: true,
    getError: (m: string) => new Error(m),
  });
  expect(errors).toHaveBeenCalledWith(new Error("THREE.Broken"));
});
