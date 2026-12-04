// Three.js's console, with one known warning left out: React Three Fiber
// 9.8.2 makes a THREE.Clock for each root it creates, and three 0.187 warns
// on every one that Clock is deprecated (r183). The renderer itself uses no
// Clock, so the warning says nothing a Learner or a test can act on. Every
// other message reaches the console as three would print it.
import { setConsoleFunction } from "three";

export const R3F_CLOCK_WARNING =
  "THREE.Clock: This module has been deprecated. Please use THREE.Timer instead.";

type Level = "log" | "warn" | "error";

interface StackTrace {
  isStackTrace: true;
  getError: (message: string) => Error;
}

const isStackTrace = (value: unknown): value is StackTrace =>
  typeof value === "object" &&
  value !== null &&
  (value as { isStackTrace?: unknown }).isStackTrace === true;

export function threeConsole(
  level: Level,
  message: string,
  ...params: unknown[]
): void {
  if (level === "warn" && message === R3F_CLOCK_WARNING) return;
  const [first] = params;
  if (isStackTrace(first)) console[level](first.getError(message));
  else console[level](message, ...params);
}

export function keepThreeConsole(): void {
  setConsoleFunction(threeConsole);
}
