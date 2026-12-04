// The Preview tab's rules, kept apart from its React so each is tested
// alone: the widths it draws a page at, how it scales a page down to fit,
// what a typed address becomes, and what it accepts from GET /api/preview.
// The frame's address is always the server's base, `/preview/<token>/`,
// with a project path after it, such as `/website/menu.html`.
import type { PreviewResponse } from "@quest/contract";

/** The widths a page is drawn at: a phone, a tablet and a desktop. */
export const PREVIEW_WIDTHS = [390, 768, 1280] as const;
export type PreviewWidth = (typeof PREVIEW_WIDTHS)[number];

/** Each width's height, so the frame has a device's shape. */
export const PREVIEW_HEIGHTS: Readonly<Record<PreviewWidth, number>> = {
  390: 844,
  768: 1024,
  1280: 800,
};

/** Each width's name, for its button's label. */
export const WIDTH_NAMES: Readonly<Record<PreviewWidth, string>> = {
  390: "Phone",
  768: "Tablet",
  1280: "Desktop",
};

export const DEFAULT_WIDTH: PreviewWidth = 1280;

/** The project's root: the server sends it on to the home page. */
export const PREVIEW_HOME = "/";

/**
 * How far a page drawn `width` wide is scaled to fit `room` across: down to
 * fit, never up. A room not yet measured (0) draws it at its own size.
 */
export function fitScale(room: number, width: number): number {
  if (!(room > 0) || !(width > 0)) return 1;
  return Math.min(1, room / width);
}

// What a pasted address may start with: the app's own origin, and the
// Preview's base under any token (a long one, so a project folder that
// happens to be named preview keeps its address).
const LOCAL_ORIGIN = /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?/i;
const BASE_PART = /^\/preview\/[A-Za-z0-9_-]{20,}(?=\/|$)/;
const NOWHERE = "http://preview.invalid";

/**
 * The project path a typed address names, with its query and fragment, or
 * null for an empty one or one that leaves the project. A local origin and
 * a pasted `/preview/<token>` are dropped, a leading `/` is added, and dot
 * segments are resolved here, so the frame's address always stays under
 * the base the server gave.
 */
export function addressPath(typed: string): string | null {
  const trimmed = typed.trim();
  if (trimmed === "") return null;
  let path = trimmed.replace(LOCAL_ORIGIN, "");
  if (!path.startsWith("/")) path = `/${path}`;
  path = path.replace(/^\/+/, "/").replace(BASE_PART, "");
  if (path === "") path = PREVIEW_HOME;
  let url: URL;
  try {
    url = new URL(path, NOWHERE);
  } catch {
    return null;
  }
  if (url.origin !== NOWHERE) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

/** The frame's address: `path` (from addressPath) under the server's base. */
export function frameSrc(base: string, path: string): string {
  return `${base}${path.replace(/^\/+/, "")}`;
}

const BASE = /^\/preview\/[A-Za-z0-9_-]+\/$/;

/**
 * GET /api/preview's body, when it is one: a base on this origin under
 * `/preview/`, and a project path or null. Anything else is null, and the
 * tab says the project could not be reached.
 */
export function readPreview(body: unknown): PreviewResponse | null {
  if (typeof body !== "object" || body === null) return null;
  const { base, page } = body as Record<string, unknown>;
  if (typeof base !== "string" || !BASE.test(base)) return null;
  if (page === null) return { base, page: null };
  if (typeof page !== "string" || !page.startsWith("/")) return null;
  return { base, page };
}
