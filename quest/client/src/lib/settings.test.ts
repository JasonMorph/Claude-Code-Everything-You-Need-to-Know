import { afterEach, describe, expect, test, vi } from "vitest";
import {
  applyMotion,
  applySound,
  applyTheme,
  followStoredMotion,
  readMotion,
  readSound,
  readTheme,
  restoreSettings,
} from "./settings";

const root = document.documentElement;

afterEach(() => {
  vi.restoreAllMocks();
  delete root.dataset.theme;
  delete root.dataset.motion;
  localStorage.clear();
});

describe("reading a choice", () => {
  test("is system with nothing stored", () => {
    expect(readTheme()).toBe("system");
    expect(readMotion()).toBe("system");
  });

  test("is system for a value it does not know", () => {
    localStorage.setItem("quest.theme", "sepia");
    localStorage.setItem("quest.motion", "slow");
    expect(readTheme()).toBe("system");
    expect(readMotion()).toBe("system");
  });

  test("is system when storage throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(readTheme()).toBe("system");
    expect(readMotion()).toBe("system");
  });
});

describe("applying a choice", () => {
  test("sets the attribute and the key, and system removes both", () => {
    applyTheme("dark");
    applyMotion("reduce");
    expect(root.dataset.theme).toBe("dark");
    expect(root.dataset.motion).toBe("reduce");
    expect(localStorage.getItem("quest.theme")).toBe("dark");
    expect(localStorage.getItem("quest.motion")).toBe("reduce");
    expect(readTheme()).toBe("dark");
    expect(readMotion()).toBe("reduce");
    applyTheme("system");
    applyMotion("system");
    expect(root).not.toHaveAttribute("data-theme");
    expect(root).not.toHaveAttribute("data-motion");
    expect(localStorage.getItem("quest.theme")).toBeNull();
    expect(localStorage.getItem("quest.motion")).toBeNull();
  });

  test("keeps the attribute when storage refuses the write", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    applyTheme("light");
    applyMotion("full");
    expect(root.dataset.theme).toBe("light");
    expect(root.dataset.motion).toBe("full");
  });
});

describe("restoring", () => {
  test("applies the stored choices", () => {
    localStorage.setItem("quest.theme", "light");
    localStorage.setItem("quest.motion", "full");
    restoreSettings();
    expect(root.dataset.theme).toBe("light");
    expect(root.dataset.motion).toBe("full");
  });

  test("writes nothing when nothing is stored", () => {
    const set = vi.spyOn(Storage.prototype, "setItem");
    restoreSettings();
    expect(set).not.toHaveBeenCalled();
    expect(root).not.toHaveAttribute("data-theme");
    expect(root).not.toHaveAttribute("data-motion");
    expect(localStorage).toHaveLength(0);
  });
});

describe("restoring Full motion or Static", () => {
  test("sets full with nothing stored and for an old System choice", () => {
    restoreSettings({ fullOrStatic: true });
    expect(root.dataset.motion).toBe("full");
    localStorage.setItem("quest.motion", "system");
    restoreSettings({ fullOrStatic: true });
    expect(root.dataset.motion).toBe("full");
  });

  test("sets reduce when Static is stored", () => {
    localStorage.setItem("quest.motion", "reduce");
    restoreSettings({ fullOrStatic: true });
    expect(root.dataset.motion).toBe("reduce");
  });

  test("follows a choice another tab stores, writing nothing, until stopped", () => {
    restoreSettings({ fullOrStatic: true });
    const stop = followStoredMotion();
    const stored = (key: string | null, value: string | null) => {
      if (key !== null && value !== null) localStorage.setItem(key, value);
      if (key === null) localStorage.clear();
      window.dispatchEvent(
        new StorageEvent("storage", { key, newValue: value }),
      );
    };
    stored("quest.motion", "reduce");
    expect(root.dataset.motion).toBe("reduce");
    stored("quest.theme", "dark");
    expect(root.dataset.motion).toBe("reduce");
    stored(null, null);
    expect(root.dataset.motion).toBe("full");
    expect(localStorage).toHaveLength(0);
    stored("quest.motion", "reduce");
    expect(root.dataset.motion).toBe("reduce");
    stored("quest.motion", "full");
    expect(root.dataset.motion).toBe("full");
    stop();
    stored("quest.motion", "reduce");
    expect(root.dataset.motion).toBe("full");
  });
});

describe("the sound choice", () => {
  test("is on with nothing stored, for a value it does not know, and when storage throws", () => {
    expect(readSound()).toBe("on");
    localStorage.setItem("quest.sound", "loud");
    expect(readSound()).toBe("on");
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(readSound()).toBe("on");
  });

  test("off sets the key beside quest.motion's, and on removes it", () => {
    applySound("off");
    expect(localStorage.getItem("quest.sound")).toBe("off");
    expect(readSound()).toBe("off");
    applySound("on");
    expect(localStorage.getItem("quest.sound")).toBeNull();
    expect(readSound()).toBe("on");
  });

  test("a storage that refuses the write throws nothing", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    expect(() => {
      applySound("off");
    }).not.toThrow();
  });
});
