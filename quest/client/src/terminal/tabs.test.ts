// Roving focus over the pane's tabs (terminal/tabs.ts).
import { expect, test } from "vitest";
import { rove } from "./tabs";

test("the arrows move one tab and go round", () => {
  expect(rove("ArrowRight", 0, 3)).toBe(1);
  expect(rove("ArrowRight", 2, 3)).toBe(0);
  expect(rove("ArrowLeft", 1, 3)).toBe(0);
  expect(rove("ArrowLeft", 0, 3)).toBe(2);
});

test("Home and End go to the ends", () => {
  expect(rove("Home", 2, 3)).toBe(0);
  expect(rove("End", 0, 3)).toBe(2);
});

test("other keys move nothing", () => {
  expect(rove("Enter", 0, 3)).toBeNull();
  expect(rove("ArrowDown", 0, 3)).toBeNull();
  expect(rove("ArrowRight", 0, 0)).toBeNull();
});
