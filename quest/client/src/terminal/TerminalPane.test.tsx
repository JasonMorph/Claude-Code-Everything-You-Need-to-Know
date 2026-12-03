// The pane's tabs (terminal/TerminalPane.tsx): the terminals and the
// Preview in one tablist, which step shows which, F6, and Insert. xterm and
// the terminal's socket are stood in for: these tests are about the tabs.
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { BeatOnScreen } from "../mount/types";
import { pasteInto } from "./active";
import TerminalPane from "./TerminalPane";

const pasted = vi.hoisted(() => [] as string[]);

vi.mock("@xterm/xterm", () => ({
  Terminal: class {
    cols = 80;
    rows = 24;
    textarea = document.createElement("textarea");
    open(host: HTMLElement) {
      host.append(this.textarea);
    }
    loadAddon() {
      // No addon runs in the stand-in.
    }
    attachCustomKeyEventHandler() {
      // F6 inside a terminal is xterm's: e2e covers it.
    }
    write() {
      // Nothing is drawn.
    }
    onData() {
      return { dispose: () => undefined };
    }
    onResize() {
      return { dispose: () => undefined };
    }
    paste(text: string) {
      pasted.push(text);
    }
    focus() {
      this.textarea.focus();
    }
    dispose() {
      this.textarea.remove();
    }
  },
}));
vi.mock("@xterm/addon-fit", () => ({
  FitAddon: class {
    fit() {
      // Nothing to fit.
    }
  },
}));
vi.mock("@xterm/addon-web-links", () => ({
  WebLinksAddon: class {
    dispose() {
      // No link is watched.
    }
  },
}));
vi.mock("./link", async (real) => ({
  ...(await real<typeof import("./link")>()),
  linkTerminal: () => ({
    send: () => undefined,
    resize: () => undefined,
    close: () => undefined,
    hangUp: () => undefined,
  }),
}));

const beat = (over: Partial<BeatOnScreen> = {}): BeatOnScreen => ({
  lesson: "b-1",
  step: "s1",
  beat: 0,
  where: "terminal",
  terminal: null,
  ...over,
});

const RealObserver = globalThis.ResizeObserver;

beforeEach(() => {
  pasted.length = 0;
  globalThis.ResizeObserver = class {
    observe(): void {
      // Nothing is measured.
    }
    disconnect(): void {
      // Nothing to let go of.
    }
    unobserve(): void {
      // Nothing to let go of.
    }
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            base: "/preview/AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcd/",
            page: null,
          }),
        ),
      ),
    ),
  );
});

afterEach(() => {
  globalThis.ResizeObserver = RealObserver;
  vi.unstubAllGlobals();
});

const tabNames = () => screen.getAllByRole("tab").map((tab) => tab.textContent);
const selected = () => screen.getByRole("tab", { selected: true });

describe("the tablist", () => {
  test("holds the terminals, then the Preview", async () => {
    const user = userEvent.setup();
    render(<TerminalPane beat={beat()} onInput={() => undefined} />);
    expect(
      screen.getByRole("tablist", { name: "Terminal tabs" }),
    ).toBeInTheDocument();
    expect(tabNames()).toEqual(["Terminal 1", "Preview"]);
    expect(selected()).toHaveTextContent("Terminal 1");
    await user.click(screen.getByRole("button", { name: "Open Terminal 2" }));
    expect(tabNames()).toEqual(["Terminal 1", "Terminal 2", "Preview"]);
    expect(selected()).toHaveTextContent("Terminal 2");
    for (const tab of screen.getAllByRole("tab"))
      expect(
        document.getElementById(tab.getAttribute("aria-controls") ?? ""),
      ).toHaveAttribute("role", "tabpanel");
  });

  test("the arrows, Home and End move over every tab, and only the selected one takes Tab", async () => {
    const user = userEvent.setup();
    render(
      <TerminalPane beat={beat({ terminal: 2 })} onInput={() => undefined} />,
    );
    expect(tabNames()).toEqual(["Terminal 1", "Terminal 2", "Preview"]);
    screen.getByRole("tab", { name: "Terminal 1" }).focus();
    await user.click(screen.getByRole("tab", { name: "Terminal 1" }));
    const expectAt = (name: string) => {
      expect(selected()).toHaveTextContent(name);
      expect(selected()).toHaveFocus();
      for (const tab of screen.getAllByRole("tab"))
        expect(tab).toHaveAttribute(
          "tabindex",
          tab === selected() ? "0" : "-1",
        );
    };
    await user.keyboard("{ArrowRight}");
    expectAt("Terminal 2");
    await user.keyboard("{ArrowRight}");
    expectAt("Preview");
    await user.keyboard("{ArrowRight}");
    expectAt("Terminal 1");
    await user.keyboard("{ArrowLeft}");
    expectAt("Preview");
    await user.keyboard("{Home}");
    expectAt("Terminal 1");
    await user.keyboard("{End}");
    expectAt("Preview");
  });

  test("the Preview hides the terminals without ending them", async () => {
    const user = userEvent.setup();
    render(<TerminalPane beat={beat()} onInput={() => undefined} />);
    const terminal = document.getElementById("terminal-panel-1");
    const preview = document.getElementById("terminal-panel-preview");
    expect(preview).not.toBeVisible();
    await user.click(screen.getByRole("tab", { name: "Preview" }));
    expect(preview).toBeVisible();
    expect(terminal).not.toBeVisible();
    expect(terminal?.querySelector("textarea")).not.toBeNull();
    await user.click(screen.getByRole("tab", { name: "Terminal 1" }));
    expect(terminal).toBeVisible();
    expect(document.getElementById("terminal-panel-1")).toBe(terminal);
  });
});

describe("a step's tab", () => {
  test("a step that looks at the Preview shows it, once, as the step comes", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <TerminalPane beat={beat()} onInput={() => undefined} />,
    );
    expect(selected()).toHaveTextContent("Terminal 1");
    rerender(
      <TerminalPane
        beat={beat({ step: "s2", where: "preview" })}
        onInput={() => undefined}
      />,
    );
    expect(selected()).toHaveTextContent("Preview");
    await waitFor(() => {
      expect(
        document.querySelector("[data-preview-frame]"),
      ).toBeInTheDocument();
    });
    // The Learner goes back to the terminal: the same step leaves it there.
    await user.click(screen.getByRole("tab", { name: "Terminal 1" }));
    rerender(
      <TerminalPane
        beat={beat({ step: "s2", beat: 1, where: "preview" })}
        onInput={() => undefined}
      />,
    );
    expect(selected()).toHaveTextContent("Terminal 1");
  });

  test("each Preview step shows it, and a terminal step after one shows its terminal", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <TerminalPane
        beat={beat({ step: "s5", where: "preview" })}
        onInput={() => undefined}
      />,
    );
    expect(selected()).toHaveTextContent("Preview");
    await user.click(screen.getByRole("tab", { name: "Terminal 1" }));
    rerender(
      <TerminalPane
        beat={beat({ step: "s6", where: "preview" })}
        onInput={() => undefined}
      />,
    );
    expect(selected()).toHaveTextContent("Preview");
    rerender(
      <TerminalPane
        beat={beat({ step: "s7", where: "claude" })}
        onInput={() => undefined}
      />,
    );
    expect(selected()).toHaveTextContent("Terminal 1");
    // A step in the editor leaves the tab as it is.
    await user.click(screen.getByRole("tab", { name: "Preview" }));
    rerender(
      <TerminalPane
        beat={beat({ step: "s8", where: "editor" })}
        onInput={() => undefined}
      />,
    );
    expect(selected()).toHaveTextContent("Preview");
  });

  test("a step in Terminal 2 still opens and shows it", () => {
    const { rerender } = render(
      <TerminalPane beat={beat()} onInput={() => undefined} />,
    );
    rerender(
      <TerminalPane beat={beat({ terminal: 2 })} onInput={() => undefined} />,
    );
    expect(tabNames()).toEqual(["Terminal 1", "Terminal 2", "Preview"]);
    expect(selected()).toHaveTextContent("Terminal 2");
  });

  test("the Preview is not asked for until it is shown", () => {
    render(<TerminalPane beat={beat()} onInput={() => undefined} />);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("F6", () => {
  test("goes to the shown tab: the terminal's input, or the Preview's address", async () => {
    const user = userEvent.setup();
    render(<TerminalPane beat={beat()} onInput={() => undefined} />);
    await user.keyboard("{F6}");
    expect(document.querySelector("#terminal-panel-1 textarea")).toHaveFocus();
    await user.click(screen.getByRole("tab", { name: "Preview" }));
    await user.keyboard("{F6}");
    expect(screen.getByRole("textbox", { name: "Address" })).toHaveFocus();
  });

  test("from the Preview's controls, goes back to the step", async () => {
    const user = userEvent.setup();
    const strip = document.createElement("div");
    strip.setAttribute("data-lesson-strip", "");
    const title = document.createElement("h1");
    title.setAttribute("data-page-title", "");
    title.tabIndex = -1;
    strip.append(title);
    document.body.append(strip);
    try {
      render(
        <TerminalPane
          beat={beat({ where: "preview" })}
          onInput={() => undefined}
        />,
      );
      await user.click(screen.getByRole("textbox", { name: "Address" }));
      await user.keyboard("{F6}");
      expect(title).toHaveFocus();
    } finally {
      strip.remove();
    }
  });
});

describe("Insert", () => {
  test("pastes into its terminal, never the Preview, and shows that terminal", () => {
    render(
      <TerminalPane
        beat={beat({ where: "preview" })}
        onInput={() => undefined}
      />,
    );
    expect(selected()).toHaveTextContent("Preview");
    act(() => {
      expect(pasteInto(1, "npm test")).toBe(true);
    });
    expect(pasted).toEqual(["npm test"]);
    expect(selected()).toHaveTextContent("Terminal 1");
    expect(document.querySelector("#terminal-panel-1 textarea")).toHaveFocus();
  });
});
