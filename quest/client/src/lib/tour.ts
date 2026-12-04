// The tour of a step's screen (L7b): asked for by a first run's Start the
// first lesson, or by Settings' Show me around, and shown on the next step
// screen. The ask stays in this browser, so a reload on the way keeps it.

import { useSyncExternalStore } from "react";

const KEY = "quest.tour";
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === "asked";
  } catch {
    return false;
  }
}

function write(asked: boolean): void {
  try {
    if (asked) localStorage.setItem(KEY, "asked");
    else localStorage.removeItem(KEY);
  } catch {
    // No storage: the ask lasts as long as this page's listeners hear it.
  }
  for (const listener of listeners) listener();
}

/** Show the tour on the next step screen, or at once on this one. */
export function askForTour(): void {
  write(true);
}

/** The tour ended: done, skipped or closed. */
export function endTour(): void {
  write(false);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useTourAsked(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}
