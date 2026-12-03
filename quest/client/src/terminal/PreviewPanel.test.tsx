// The Preview tab's panel (terminal/PreviewPanel.tsx): what it asks the
// app, the frame it draws, and its toolbar.
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { LiveDeps } from "../live/store";
import { MountContext, type MountValue } from "../mount/context";
import { PreviewPanel } from "./PreviewPanel";

const BASE = "/preview/AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcd/";

type Send = LiveDeps["fetch"];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

/** The session's fetch, answering GET /api/preview with `pages` in turn. */
function app(...pages: (string | null | Error)[]) {
  const answers = [...pages];
  const send = vi.fn<Send>((url) => {
    expect(url).toBe("/api/preview");
    const next = answers.length > 1 ? answers.shift() : answers[0];
    if (next instanceof Error) return Promise.reject(next);
    return Promise.resolve(json({ base: BASE, page: next ?? null }));
  });
  return send;
}

function withSend(send: Send, ui: ReactElement) {
  const value: MountValue = {
    router: "hash",
    live: { fetch: send } as unknown as LiveDeps,
    slots: {},
    transitions: null,
    scene: null,
  };
  return <MountContext.Provider value={value}>{ui}</MountContext.Provider>;
}

const frame = () =>
  document.querySelector<HTMLIFrameElement>("[data-preview-frame]");
const address = () => screen.getByRole<HTMLInputElement>("textbox");

/** The frame's address, relative to the page's origin. */
const src = (el: HTMLIFrameElement | null) =>
  el === null ? null : new URL(el.src).pathname + new URL(el.src).hash;

let observed: { el: Element; fire: () => void }[] = [];
const RealObserver = globalThis.ResizeObserver;

beforeEach(() => {
  observed = [];
  globalThis.ResizeObserver = class {
    constructor(private readonly fn: () => void) {}
    observe(el: Element): void {
      observed.push({
        el,
        fire: () => {
          this.fn();
        },
      });
    }
    disconnect(): void {
      // The test fires the callback.
    }
    unobserve(): void {
      // Nothing to let go of.
    }
  } as unknown as typeof ResizeObserver;
});

afterEach(() => {
  globalThis.ResizeObserver = RealObserver;
});

describe("the frame", () => {
  test("is asked for only once the tab is first shown, with the session's fetch", async () => {
    const send = app(null);
    const { rerender } = render(
      withSend(send, <PreviewPanel shown={false} lesson="b-1" />),
    );
    expect(send).not.toHaveBeenCalled();
    expect(frame()).toBeNull();
    rerender(withSend(send, <PreviewPanel shown lesson="b-1" />));
    await waitFor(() => {
      expect(frame()).not.toBeNull();
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(src(frame())).toBe(BASE);
  });

  test("is sandboxed to an opaque origin and sends no referrer", async () => {
    render(withSend(app(null), <PreviewPanel shown lesson="b-1" />));
    await waitFor(() => {
      expect(frame()).not.toBeNull();
    });
    const el = frame();
    expect(el).toHaveAttribute("sandbox", "allow-scripts allow-forms");
    expect(el).toHaveAttribute("referrerpolicy", "no-referrer");
    expect(el).toHaveAttribute("title", "Preview of /");
  });

  test("on each load, shows the page the app served in the address field and title", async () => {
    const send = app(null, "/website/");
    render(withSend(send, <PreviewPanel shown lesson="b-1" />));
    await waitFor(() => {
      expect(frame()).not.toBeNull();
    });
    expect(address()).toHaveValue("/");
    fireEvent.load(frame() as HTMLIFrameElement);
    await waitFor(() => {
      expect(address()).toHaveValue("/website/");
    });
    expect(frame()).toHaveAttribute("title", "Preview of /website/");
    expect(send).toHaveBeenCalledTimes(2);
  });

  test("a lesson change makes a fresh frame at the project's home", async () => {
    const send = app(null, "/website/menu.html", null);
    const { rerender } = render(
      withSend(send, <PreviewPanel shown lesson="b-1" />),
    );
    await waitFor(() => {
      expect(frame()).not.toBeNull();
    });
    fireEvent.load(frame() as HTMLIFrameElement);
    await waitFor(() => {
      expect(address()).toHaveValue("/website/menu.html");
    });
    const before = frame();
    rerender(withSend(send, <PreviewPanel shown lesson="b-2" />));
    expect(frame()).not.toBe(before);
    expect(src(frame())).toBe(BASE);
    expect(address()).toHaveValue("/");
  });

  test("is drawn at its width and scaled down to fit the room, never up", async () => {
    render(withSend(app(null), <PreviewPanel shown lesson="b-1" />));
    await waitFor(() => {
      expect(frame()).not.toBeNull();
    });
    const room = observed.at(-1);
    if (room === undefined) throw new Error("the room is not observed");
    const measure = (width: number) => {
      Object.defineProperty(room.el, "clientWidth", {
        configurable: true,
        value: width,
      });
      act(() => {
        room.fire();
      });
    };
    measure(640);
    const box = document.querySelector<HTMLElement>("[data-preview-room]");
    expect(box?.style.width).toBe("640px");
    expect(box?.style.height).toBe("400px");
    expect(frame()?.style.width).toBe("1280px");
    expect(frame()?.style.height).toBe("800px");
    expect(frame()?.style.transform).toBe("scale(0.5)");
    measure(2000);
    expect(box?.style.width).toBe("1280px");
    expect(frame()?.style.transform).toBe("");
  });
});

describe("the toolbar", () => {
  test("Enter goes to the typed address, under the base", async () => {
    const user = userEvent.setup();
    render(withSend(app(null), <PreviewPanel shown lesson="b-1" />));
    await waitFor(() => {
      expect(frame()).not.toBeNull();
    });
    const before = frame();
    await user.clear(address());
    await user.type(
      address(),
      "http://localhost:4317/back-office/labels.html{Enter}",
    );
    expect(frame()).not.toBe(before);
    expect(src(frame())).toBe(`${BASE}back-office/labels.html`);
    expect(address()).toHaveValue("/back-office/labels.html");
    expect(frame()).toHaveAttribute(
      "title",
      "Preview of /back-office/labels.html",
    );
  });

  test("a pasted preview address loses its base, and a relative one gains a slash", async () => {
    const user = userEvent.setup();
    render(withSend(app(null), <PreviewPanel shown lesson="b-1" />));
    await waitFor(() => {
      expect(frame()).not.toBeNull();
    });
    await user.clear(address());
    await user.type(address(), `${BASE}website/order.html{Enter}`);
    expect(src(frame())).toBe(`${BASE}website/order.html`);
    await user.clear(address());
    await user.type(address(), "lib/menu.js{Enter}");
    expect(src(frame())).toBe(`${BASE}lib/menu.js`);
  });

  test("Esc drops the draft and keeps the frame", async () => {
    const user = userEvent.setup();
    const outer = vi.fn();
    document.addEventListener("keydown", outer);
    try {
      render(withSend(app(null), <PreviewPanel shown lesson="b-1" />));
      await waitFor(() => {
        expect(frame()).not.toBeNull();
      });
      const before = frame();
      await user.type(address(), "website/x");
      expect(address()).toHaveValue("/website/x");
      outer.mockClear();
      await user.keyboard("{Escape}");
      expect(address()).toHaveValue("/");
      expect(frame()).toBe(before);
      expect(outer).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener("keydown", outer);
    }
  });

  test("Reload makes a fresh frame at the page the frame shows", async () => {
    const user = userEvent.setup();
    render(
      withSend(
        app(null, "/website/menu.html"),
        <PreviewPanel shown lesson="b-1" />,
      ),
    );
    await waitFor(() => {
      expect(frame()).not.toBeNull();
    });
    fireEvent.load(frame() as HTMLIFrameElement);
    await waitFor(() => {
      expect(address()).toHaveValue("/website/menu.html");
    });
    const before = frame();
    await user.click(screen.getByRole("button", { name: "Reload" }));
    expect(frame()).not.toBe(before);
    expect(src(frame())).toBe(`${BASE}website/menu.html`);
  });

  test("the Width group draws the page at a phone's, a tablet's or a desktop's size", async () => {
    const user = userEvent.setup();
    render(withSend(app(null), <PreviewPanel shown lesson="b-1" />));
    await waitFor(() => {
      expect(frame()).not.toBeNull();
    });
    const group = screen.getByRole("group", { name: "Width" });
    expect(group).toBeInTheDocument();
    const phone = screen.getByRole("button", { name: "Phone, 390 pixels" });
    const tablet = screen.getByRole("button", { name: "Tablet, 768 pixels" });
    const desktop = screen.getByRole("button", {
      name: "Desktop, 1280 pixels",
    });
    expect(desktop).toHaveAttribute("aria-pressed", "true");
    expect(phone).toHaveAttribute("aria-pressed", "false");
    expect(frame()).toHaveAttribute("data-width", "1280");
    const before = frame();
    await user.click(phone);
    expect(phone).toHaveAttribute("aria-pressed", "true");
    expect(desktop).toHaveAttribute("aria-pressed", "false");
    expect(frame()).not.toBe(before);
    expect(frame()).toHaveAttribute("data-width", "390");
    expect(frame()?.style.width).toBe("390px");
    expect(frame()?.style.height).toBe("844px");
    await user.click(tablet);
    expect(frame()?.style.height).toBe("1024px");
  });

  test("the address field is labelled Address and says its keys to a screen reader", async () => {
    render(withSend(app(null), <PreviewPanel shown lesson="b-1" />));
    await waitFor(() => {
      expect(frame()).not.toBeNull();
    });
    const field = screen.getByRole("textbox", { name: "Address" });
    expect(field).toHaveAccessibleDescription(/F6/);
  });
});

describe("when the app gives no pages", () => {
  test("the note line says so in the wait colour, and Reload asks again", async () => {
    const user = userEvent.setup();
    const send = app(new Error("away"), null);
    render(withSend(send, <PreviewPanel shown lesson="b-1" />));
    const note = await screen.findByText(/can't reach the project's pages/);
    expect(note).toHaveAttribute("role", "status");
    expect(note).toHaveClass("text-wait-on-code");
    expect(note.className).not.toMatch(/broken|red/);
    expect(frame()).toBeNull();
    await user.click(screen.getByRole("button", { name: "Reload" }));
    await waitFor(() => {
      expect(frame()).not.toBeNull();
    });
    expect(note).toBeEmptyDOMElement();
  });

  test("an answer that is not a preview is no answer", async () => {
    const send = vi.fn<Send>(() =>
      Promise.resolve(json({ base: "https://example.com/", page: null })),
    );
    render(withSend(send, <PreviewPanel shown lesson="b-1" />));
    await screen.findByText(/can't reach the project's pages/);
    expect(frame()).toBeNull();
  });

  test("a refused request is no answer", async () => {
    const send = vi.fn<Send>(() =>
      Promise.resolve(json({ error: "locked" }, 401)),
    );
    render(withSend(send, <PreviewPanel shown lesson="b-1" />));
    await screen.findByText(/can't reach the project's pages/);
    expect(frame()).toBeNull();
  });
});
