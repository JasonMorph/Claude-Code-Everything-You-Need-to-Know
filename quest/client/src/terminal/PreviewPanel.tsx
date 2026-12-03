// The Preview tab (live Local, L9): the laid Lesson's `project/` pages,
// served by the app under a capability path (GET /api/preview) and drawn
// in a sandboxed frame with an opaque origin, so a project page can never
// read the page's secret or call the app. The page is drawn at a device's
// width and scaled down to fit the pane. The frame tells the tab nothing:
// on each load the tab asks the app which page it served, and shows that
// in the address field.
import type { PreviewResponse } from "@quest/contract";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
} from "react";
import { useMount } from "../mount/context";
import {
  DEFAULT_WIDTH,
  PREVIEW_HEIGHTS,
  PREVIEW_HOME,
  PREVIEW_WIDTHS,
  WIDTH_NAMES,
  addressPath,
  fitScale,
  frameSrc,
  readPreview,
  type PreviewWidth,
} from "./preview";

/**
 * The address field's keys, to a screen reader only, as the terminal's: no
 * text on the screen names a key.
 */
const KEYS =
  "Press Enter to open the address. Press F6 to go back to the step.";

/** Said in the note line when the app does not give the Preview its pages. */
const UNREACHED =
  "The Preview can't reach the project's pages right now. Reload tries again.";

// The pane's controls: 44 pixels square for a touch, smaller for a mouse.
const BUTTON =
  "min-h-11 min-w-11 shrink-0 rounded-sm border border-code-line px-2.5 font-sans text-xs text-code-text hover:bg-code-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-on-code sm:pointer-fine:min-h-8 sm:pointer-fine:min-w-0";

// The pressed width: the selected tab's accent underline, a mark that reads
// at 3:1, unlike the hover fill.
const PRESSED =
  " relative bg-code-control font-semibold after:absolute after:inset-x-2 after:bottom-0.5 after:h-0.5 after:rounded-full after:bg-accent-mark";

/** The page's own fetch, where no mount gives the session's. */
const pageFetch = (url: string, init?: RequestInit) => fetch(url, init);

/** GET /api/preview's answer, or null where the app gave none. */
async function askApp(
  send: (url: string, init?: RequestInit) => Promise<Response>,
): Promise<PreviewResponse | null> {
  try {
    const response = await send("/api/preview", {
      credentials: "same-origin",
    });
    return response.ok ? readPreview(await response.json()) : null;
  } catch {
    // The app is away.
    return null;
  }
}

/** The width of the box the frame is drawn in, as it changes. */
function useRoomWidth() {
  const room = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = room.current;
    // jsdom has no ResizeObserver; every browser the app supports does.
    if (el === null || typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(() => {
      setWidth(el.clientWidth);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, []);
  return [room, width] as const;
}

export function PreviewPanel({
  shown,
  lesson,
}: {
  shown: boolean;
  lesson: string;
}): ReactElement {
  // The session's fetch carries the secret and locks the page on a 401,
  // as every other API request does (live/session.ts).
  const send = useMount().live?.fetch ?? pageFetch;
  const [seen, setSeen] = useState(shown);
  if (shown && !seen) setSeen(true);
  const [base, setBase] = useState<string | null>(null);
  // Where the frame was sent, and the page the app says it last served.
  const [target, setTarget] = useState(PREVIEW_HOME);
  const [page, setPage] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [width, setWidth] = useState<PreviewWidth>(DEFAULT_WIDTH);
  // Each Reload or address makes a fresh frame.
  const [loads, setLoads] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [room, roomWidth] = useRoomWidth();

  // A Lesson change lays other files in project/: start from its home.
  const [laid, setLaid] = useState(lesson);
  if (laid !== lesson) {
    setLaid(lesson);
    setTarget(PREVIEW_HOME);
    setPage(null);
    setDraft(null);
  }

  // Only the latest answer counts, and none once the tab is gone.
  const asked = useRef(0);
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const ask = useCallback(() => {
    const n = ++asked.current;
    void askApp(send).then((answer) => {
      if (n !== asked.current || !alive.current) return;
      if (answer === null) {
        setNote(UNREACHED);
        return;
      }
      setNote(null);
      setBase(answer.base);
      setPage(answer.page);
    });
  }, [send]);

  useEffect(() => {
    if (seen) ask();
  }, [seen, ask]);

  /** A fresh frame at `path`, the page the frame shows now by default. */
  const fresh = (path = page ?? target) => {
    setDraft(null);
    setTarget(path);
    setPage(null);
    setLoads((n) => n + 1);
    if (base === null) ask();
  };
  const go = () => {
    if (draft === null) return;
    const path = addressPath(draft);
    setDraft(null);
    if (path !== null) fresh(path);
  };

  const address = page ?? target;
  const height = PREVIEW_HEIGHTS[width];
  const scale = fitScale(roomWidth, width);
  return (
    <div
      role="tabpanel"
      id="terminal-panel-preview"
      aria-labelledby="terminal-tab-preview"
      data-preview-panel=""
      hidden={!shown}
      className="flex min-h-0 grow flex-col gap-2 px-2 py-2 font-sans"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <button
          type="button"
          data-preview-reload=""
          className={BUTTON}
          onClick={() => {
            fresh();
          }}
        >
          Reload
        </button>
        <div role="group" aria-label="Width" className="flex flex-wrap gap-1">
          {PREVIEW_WIDTHS.map((w) => (
            <button
              key={w}
              type="button"
              data-preview-width={w}
              aria-pressed={width === w}
              aria-label={`${WIDTH_NAMES[w]}, ${String(w)} pixels`}
              className={BUTTON + (width === w ? PRESSED : "")}
              onClick={() => {
                if (w === width) return;
                setWidth(w);
                fresh();
              }}
            >
              {w}
            </button>
          ))}
        </div>
        <label className="flex min-w-0 grow basis-40 items-center rounded-sm border border-code-line px-2 font-mono text-xs focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus-on-code">
          <span className="sr-only">Address</span>
          <span id="terminal-preview-keys" hidden>
            {KEYS}
          </span>
          <input
            data-preview-address=""
            aria-describedby="terminal-preview-keys"
            value={draft ?? address}
            spellCheck={false}
            autoComplete="off"
            onFocus={() => {
              // The field is the Learner's while they are in it: a page that
              // loads meanwhile never rewrites what they typed.
              setDraft((d) => d ?? address);
            }}
            onChange={(event) => {
              setDraft(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                go();
              } else if (event.key === "Escape" && draft !== null) {
                event.preventDefault();
                event.stopPropagation();
                setDraft(null);
              }
            }}
            onBlur={() => {
              setDraft(null);
            }}
            className="min-h-11 min-w-0 flex-1 bg-transparent text-code-text outline-none sm:pointer-fine:min-h-8"
          />
        </label>
      </div>
      <p
        data-preview-note=""
        role="status"
        className="min-h-4 text-xs text-wait-on-code"
      >
        {note ?? ""}
      </p>
      {/* The gutter is kept, so a scrollbar coming and going never changes
          the width the scale is measured from. */}
      <div
        ref={room}
        className="min-h-0 min-w-0 grow overflow-auto [scrollbar-gutter:stable]"
      >
        {seen && base !== null && (
          <div
            data-preview-room=""
            style={{ width: width * scale, height: height * scale }}
            className="relative overflow-hidden rounded-sm bg-preview-paper ring-1 ring-code-line"
          >
            <iframe
              key={`${laid}:${String(loads)}:${String(width)}`}
              data-preview-frame=""
              data-width={width}
              src={frameSrc(base, target)}
              // An opaque origin: never allow-same-origin, which would hand
              // a project page the app's storage and its secret.
              sandbox="allow-scripts allow-forms"
              referrerPolicy="no-referrer"
              title={`Preview of ${address}`}
              onLoad={ask}
              style={{
                width,
                height,
                transform: scale === 1 ? undefined : `scale(${String(scale)})`,
                transformOrigin: "0 0",
              }}
              className="block border-0"
            />
          </div>
        )}
      </div>
    </div>
  );
}
