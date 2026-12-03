// The Preview tab's rules (terminal/preview.ts).
import { describe, expect, test } from "vitest";
import {
  PREVIEW_HEIGHTS,
  PREVIEW_WIDTHS,
  addressPath,
  fitScale,
  frameSrc,
  readPreview,
} from "./preview";

const TOKEN = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcd";

describe("the widths", () => {
  test("are a phone, a tablet and a desktop, each with its height", () => {
    expect(PREVIEW_WIDTHS).toEqual([390, 768, 1280]);
    expect(PREVIEW_HEIGHTS).toEqual({ 390: 844, 768: 1024, 1280: 800 });
  });
});

describe("fitScale", () => {
  test("scales a page down to fit the room", () => {
    expect(fitScale(640, 1280)).toBe(0.5);
  });

  test("never scales a page up", () => {
    expect(fitScale(2000, 390)).toBe(1);
    expect(fitScale(390, 390)).toBe(1);
  });

  test("draws a page at its own size until the room is measured", () => {
    expect(fitScale(0, 1280)).toBe(1);
    expect(fitScale(Number.NaN, 1280)).toBe(1);
  });
});

describe("addressPath", () => {
  test("adds a leading slash", () => {
    expect(addressPath("website/menu.html")).toBe("/website/menu.html");
    expect(addressPath("/back-office/labels.html")).toBe(
      "/back-office/labels.html",
    );
  });

  test("drops a local origin the learner pastes", () => {
    expect(addressPath("http://localhost:3000/website/menu.html")).toBe(
      "/website/menu.html",
    );
    expect(addressPath("https://127.0.0.1/website/")).toBe("/website/");
    expect(addressPath("HTTP://LOCALHOST")).toBe("/");
  });

  test("drops a pasted preview base, under any token", () => {
    expect(
      addressPath(`http://127.0.0.1:4317/preview/${TOKEN}/website/order.html`),
    ).toBe("/website/order.html");
    expect(addressPath(`/preview/${TOKEN}`)).toBe("/");
    expect(addressPath(`preview/${TOKEN}/lib/menu.js`)).toBe("/lib/menu.js");
  });

  test("keeps a project folder that is named preview", () => {
    expect(addressPath("/preview/shots/a.png")).toBe("/preview/shots/a.png");
  });

  test("keeps the query and the fragment", () => {
    expect(addressPath(" /website/menu.html?day=mon#bread ")).toBe(
      "/website/menu.html?day=mon#bread",
    );
  });

  test("an empty address goes nowhere", () => {
    expect(addressPath("")).toBeNull();
    expect(addressPath("   ")).toBeNull();
  });

  test("resolves dot segments, so the frame stays under the base", () => {
    expect(addressPath("/../../api/session")).toBe("/api/session");
    expect(addressPath("/website/%2e%2e/%2E%2E/x")).toBe("/x");
    expect(addressPath("/website/./menu.html")).toBe("/website/menu.html");
  });

  test("never names another origin", () => {
    expect(addressPath("//example.com/x")).toBe("/example.com/x");
    expect(addressPath("/\\example.com/x")).toBeNull();
    expect(addressPath("https://example.com/")).toBe("/https://example.com/");
  });
});

describe("frameSrc", () => {
  test("puts the project path under the base", () => {
    const base = `/preview/${TOKEN}/`;
    expect(frameSrc(base, "/")).toBe(base);
    expect(frameSrc(base, "/website/menu.html#bread")).toBe(
      `${base}website/menu.html#bread`,
    );
  });
});

describe("readPreview", () => {
  test("takes a base and a page", () => {
    expect(
      readPreview({ base: `/preview/${TOKEN}/`, page: "/website/" }),
    ).toEqual({ base: `/preview/${TOKEN}/`, page: "/website/" });
    expect(readPreview({ base: `/preview/${TOKEN}/`, page: null })).toEqual({
      base: `/preview/${TOKEN}/`,
      page: null,
    });
  });

  test("refuses a base off this origin or outside the preview", () => {
    for (const base of [
      "https://example.com/preview/x/",
      "//example.com/preview/x/",
      "/api/",
      `/preview/${TOKEN}`,
      "/preview/../api/",
      7,
    ])
      expect(readPreview({ base, page: null })).toBeNull();
  });

  test("refuses a page that is not a project path", () => {
    expect(
      readPreview({ base: `/preview/${TOKEN}/`, page: "website/" }),
    ).toBeNull();
    expect(readPreview({ base: `/preview/${TOKEN}/`, page: 3 })).toBeNull();
    expect(readPreview({ base: `/preview/${TOKEN}/` })).toBeNull();
    expect(readPreview(null)).toBeNull();
    expect(readPreview("x")).toBeNull();
  });
});
