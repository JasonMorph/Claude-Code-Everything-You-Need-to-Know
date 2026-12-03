// The built-in terminal (live Local, L7): a real shell of the Learner's own,
// in the Lesson's folder, drawn by xterm.js in the practicePane slot. The
// Learner types `claude` here themselves; the page draws no imitation of it
// and keeps nothing that passes. Terminal 2 opens on demand. A terminal
// outlives the page: a reload finds it running, with what it showed. The
// Preview tab (L9, PreviewPanel.tsx) sits after the terminals, and the
// terminals stay open under it.
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { Terminal, type ITheme } from "@xterm/xterm";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { flushSync } from "react-dom";
import { Command } from "../components/Command";
import { useSnapshot } from "../live/LiveProvider";
import { SECRET_KEY } from "../live/session";
import type { BeatOnScreen, WhereKind } from "../mount/types";
import {
  insertable,
  linkTerminal,
  type LinkEnd,
  type TerminalLink,
} from "./link";
import { setActive } from "./active";
import { PreviewPanel } from "./PreviewPanel";
import { rove } from "./tabs";

type Id = 1 | 2;
/** A tab in the pane: a terminal, or the Preview. */
type Tab = Id | "preview";

const tabId = (tab: Tab) => `terminal-tab-${String(tab)}`;

/** The Where kinds that work in a terminal, not the editor, a browser or the Preview. */
const TERMINAL_KINDS: ReadonlySet<WhereKind> = new Set([
  "terminal",
  "claude",
  "claude-2",
  "shell",
]);

/**
 * F6 moves between the step and the pane's shown tab: a terminal keeps Tab
 * for the shell, so it is the way out from the keyboard.
 */
const isF6 = (event: KeyboardEvent) =>
  event.key === "F6" && !event.altKey && !event.ctrlKey && !event.metaKey;

/**
 * What the terminal's input says of its keys, to a screen reader only: an
 * attribute, so no text on the screen names a key.
 */
const KEYS =
  "Tab and Shift+Tab go to the shell. Press F6 to go back to the step.";

function focusStep() {
  document
    .querySelector<HTMLElement>("[data-lesson-strip] [data-page-title]")
    ?.focus();
}

/** Focuses the shown tab: its terminal's input, or the Preview's address. */
function focusShown() {
  document
    .querySelector<HTMLElement>(
      "[data-terminal-pane] [role=tabpanel]:not([hidden]) textarea, [data-terminal-pane] [role=tabpanel]:not([hidden]) [data-preview-address]",
    )
    ?.focus();
}

const css = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** The terminal's colours, from the page's tokens (tokens.css). */
function theme(): ITheme {
  const ansi = (name: string) => css(`--color-ansi-${name}`);
  const background = css("--color-code-bg");
  const foreground = css("--color-code-text");
  return {
    background,
    foreground,
    cursor: ansi("cursor"),
    cursorAccent: background,
    selectionBackground: ansi("selection"),
    black: background,
    red: ansi("red"),
    green: ansi("green"),
    yellow: ansi("yellow"),
    blue: ansi("blue"),
    magenta: ansi("magenta"),
    cyan: ansi("cyan"),
    white: foreground,
    brightBlack: css("--color-code-muted"),
    brightRed: ansi("bright-red"),
    brightGreen: ansi("bright-green"),
    brightYellow: ansi("bright-yellow"),
    brightBlue: ansi("bright-blue"),
    brightMagenta: ansi("bright-magenta"),
    brightCyan: ansi("bright-cyan"),
    brightWhite: ansi("bright-white"),
  };
}

/** Whether the shell runs, or how its link ended. */
type State = "running" | LinkEnd["kind"];

/**
 * One terminal: its xterm, its link, and what to say when it ends. A shell
 * opened in another Lesson's folder (that folder moved aside when this
 * Lesson came on screen, and the shell with it) says so, and offers a fresh
 * shell in this Lesson's: it is never ended unasked, a `claude` in it too.
 */
function Screen({
  id,
  shown,
  lesson,
  onInput,
  onShow,
}: {
  id: Id;
  shown: boolean;
  lesson: string;
  onInput: () => void;
  /** Shows this terminal's tab, so what Insert pastes is seen. */
  onShow: (id: Id) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [round, setRound] = useState(0);
  const [state, setState] = useState<State>("running");
  const [openedIn, setOpenedIn] = useState<string | null>(null);
  const current = useRef<TerminalLink | null>(null);
  // Set while a fresh shell is asked for: the old one's exit starts it.
  const renewing = useRef(false);
  const input = useRef(onInput);
  const show = useRef(onShow);
  useEffect(() => {
    input.current = onInput;
    show.current = onShow;
  }, [onInput, onShow]);

  useEffect(() => {
    const host = box.current;
    if (host === null) return;
    const term = new Terminal({
      fontFamily: css("--font-mono"),
      fontSize: 13,
      lineHeight: 1.2,
      cursorBlink: true,
      scrollback: 5000,
      theme: theme(),
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    // A link opens only on a click, and only http(s), away from this page.
    term.loadAddon(
      new WebLinksAddon((_event, uri) => {
        if (/^https?:\/\//.test(uri)) window.open(uri, "_blank", "noopener");
      }),
    );
    term.attachCustomKeyEventHandler((event) => {
      if (!isF6(event)) return true;
      if (event.type === "keydown") {
        event.preventDefault();
        focusStep();
      }
      return false;
    });
    term.open(host);
    term.textarea?.setAttribute("aria-description", KEYS);
    fit.fit();
    const secret = localStorage.getItem(SECRET_KEY) ?? "";
    const end = (how: LinkEnd) => {
      setOpenedIn(null);
      // Insert copies once no shell takes it.
      setActive(id, null);
      if (renewing.current && how.kind === "exit") {
        renewing.current = false;
        setRound((r) => r + 1);
        return;
      }
      setState(how.kind);
    };
    const link = linkTerminal({
      id,
      cols: term.cols,
      rows: term.rows,
      secret,
      host: location.host,
      onOutput: (bytes) => {
        term.write(bytes);
      },
      onOpened: setOpenedIn,
      onEnd: end,
    });
    current.current = link;
    const typed = term.onData((data) => {
      link.send(data);
      input.current();
    });
    const sized = term.onResize(({ cols, rows }) => {
      link.resize(cols, rows);
    });
    const watch = new ResizeObserver(() => {
      if (host.offsetParent !== null) fit.fit();
    });
    watch.observe(host);
    const paste = (text: string) => {
      // Shown first, so the paste lands in a terminal the Learner sees
      // (the Preview or the other terminal may be in front of it).
      flushSync(() => {
        show.current(id);
      });
      term.paste(insertable(text));
      term.focus();
    };
    setActive(id, paste);
    return () => {
      current.current = null;
      setActive(id, null);
      watch.disconnect();
      typed.dispose();
      sized.dispose();
      link.close();
      term.dispose();
    };
  }, [id, round]);

  const ended = state !== "running";
  const cannot = state === "unavailable" || state === "refused" ? state : null;
  const elsewhere = !ended && openedIn !== null && openedIn !== lesson;
  return (
    <div
      role="tabpanel"
      id={`terminal-panel-${String(id)}`}
      aria-labelledby={`terminal-tab-${String(id)}`}
      hidden={!shown}
      className="relative min-h-0 grow"
    >
      <div
        ref={box}
        data-terminal={id}
        hidden={cannot !== null}
        className="absolute inset-0 overflow-hidden py-1.5 pl-2.5"
      />
      {elsewhere && (
        <div
          data-terminal-elsewhere=""
          className="absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-code-line bg-code-bg px-3 py-2 font-sans text-sm text-code-muted"
        >
          <span>
            This shell is still in an earlier lesson&apos;s folder, so what runs
            here changes that one.
          </span>
          <button
            type="button"
            className="rounded-sm bg-code-control px-2.5 py-1 text-code-text hover:bg-code-control-hover"
            onClick={() => {
              renewing.current = true;
              current.current?.hangUp();
            }}
          >
            Open a fresh shell here
          </button>
        </div>
      )}
      {cannot !== null && (
        <Fallback
          state={cannot}
          onRetry={() => {
            setState("running");
            setRound((r) => r + 1);
          }}
        />
      )}
      {ended && cannot === null && (
        <div
          data-terminal-ended={state}
          className="absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-code-line bg-code-bg px-3 py-2 font-sans text-sm text-code-muted"
        >
          <span>
            {state === "exit"
              ? "The shell ended."
              : state === "taken"
                ? "This terminal is open in another tab."
                : "The terminal lost its connection to Claude Code Quest."}
          </span>
          <button
            type="button"
            className="rounded-sm bg-code-control px-2.5 py-1 text-code-text hover:bg-code-control-hover"
            onClick={() => {
              setState("running");
              setRound((r) => r + 1);
            }}
          >
            {state === "exit"
              ? "Start a new shell"
              : state === "taken"
                ? "Use it here"
                : "Try again"}
          </button>
        </div>
      )}
    </div>
  );
}

/** `cd` to `path`, quoted where a shell would split or expand it. */
export function cdTo(path: string): string {
  return /^[\w./:\\~+-]+$/.test(path)
    ? `cd ${path}`
    : `cd "${path.replace(/(["$`\\])/g, "\\$1")}"`;
}

/**
 * In place of a terminal that cannot start: the two-window way, a terminal
 * of the Learner's own in the Lesson's folder. Checks work the same.
 */
function Fallback({
  state,
  onRetry,
}: {
  state: "unavailable" | "refused";
  onRetry: () => void;
}) {
  const copy = useSnapshot()?.learner.practiceCopy ?? null;
  const sep = copy?.includes("\\") ? "\\" : "/";
  return (
    <div
      data-terminal-fallback={state}
      className="absolute inset-0 grid content-center gap-3 overflow-y-auto bg-code-bg px-6 py-5 font-sans text-sm text-code-muted"
    >
      <p className="text-base font-semibold text-code-text">
        The built-in terminal can&apos;t start here
      </p>
      <p>
        {state === "unavailable"
          ? "It runs your shell through python3, which this computer doesn't have."
          : "It starts only on macOS or Linux, for the page Claude Code Quest opened."}{" "}
        Open a terminal of your own in the lesson&apos;s folder instead; checks
        work the same.
      </p>
      {copy !== null && <Command text={cdTo(`${copy}${sep}project`)} />}
      <div>
        <button
          type="button"
          className="rounded-sm bg-code-control px-2.5 py-1 text-code-text hover:bg-code-control-hover"
          onClick={onRetry}
        >
          Try again
        </button>
      </div>
    </div>
  );
}

/** The practicePane slot: the terminal tabs and their screens. */
export default function TerminalPane({
  beat,
  onInput,
}: {
  beat: BeatOnScreen;
  onInput: () => void;
}): ReactElement {
  const [open, setOpen] = useState<readonly Id[]>([1]);
  const [shown, setShown] = useState<Tab>(1);
  const tabs: readonly Tab[] = [...open, "preview"];
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!isF6(event) || event.defaultPrevented) return;
      event.preventDefault();
      // From the Preview's own controls F6 goes back to the step, as it does
      // from a terminal (whose input handles it before it gets here).
      const from = document.activeElement;
      if (from?.closest("[data-preview-panel]")) focusStep();
      else focusShown();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, []);
  // Once as each step comes: a step that looks at the Preview shows it, a
  // step that works in Terminal 2 opens and shows it, and a step that works
  // in a terminal while the Preview is in front shows that terminal. Later
  // beats of the step that ask for the same tab leave it where the Learner
  // put it.
  const want: Tab | null =
    beat.where === "preview"
      ? "preview"
      : beat.terminal === 2
        ? 2
        : beat.where !== null && TERMINAL_KINDS.has(beat.where)
          ? 1
          : null;
  // A new step, or a beat that asks for another tab, counts as it comes.
  const stepKey = `${beat.lesson}:${beat.step}:${String(want)}`;
  const [asked, setAsked] = useState<string | null>(null);
  if (asked !== stepKey) {
    setAsked(stepKey);
    if (want === 2) setOpen((o) => (o.includes(2) ? o : [...o, 2]));
    if (want === "preview" || want === 2) setShown(want);
    else if (want === 1 && shown === "preview") setShown(1);
  }

  /** Shows `tab` and moves focus to it, for the tablist's keys. */
  const move = (tab: Tab | undefined) => {
    if (tab === undefined) return;
    setShown(tab);
    document.getElementById(tabId(tab))?.focus();
  };

  return (
    <section
      aria-label="Terminal"
      data-terminal-pane=""
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-code-line bg-code-bg text-code-text has-[[data-terminal]_textarea:focus]:outline-2 has-[[data-terminal]_textarea:focus]:outline-offset-2 has-[[data-terminal]_textarea:focus]:outline-focus"
    >
      <div className="flex min-h-10.5 shrink-0 items-center gap-0.5 border-b border-code-line py-1 pr-2.5 pl-1.5">
        <div
          role="tablist"
          aria-label="Terminal tabs"
          className="flex min-w-0 gap-0.5"
        >
          {tabs.map((tab, at) => {
            const on = tab === shown;
            return (
              <button
                key={tab}
                id={tabId(tab)}
                type="button"
                role="tab"
                aria-selected={on}
                aria-controls={`terminal-panel-${String(tab)}`}
                tabIndex={on ? 0 : -1}
                onClick={() => {
                  setShown(tab);
                }}
                onKeyDown={(event) => {
                  const to = rove(event.key, at, tabs.length);
                  if (to === null) return;
                  event.preventDefault();
                  move(tabs[to]);
                }}
                className={
                  "relative flex min-h-8 shrink-0 items-center rounded-sm px-3 font-mono text-xs transition-colors duration-(--duration-fast) " +
                  (on
                    ? "bg-code-control text-code-text after:absolute after:inset-x-2 after:bottom-0.5 after:h-0.5 after:rounded-full after:bg-accent-mark"
                    : "text-code-muted hover:bg-code-control hover:text-code-text")
                }
              >
                {tab === "preview" ? "Preview" : `Terminal ${String(tab)}`}
              </button>
            );
          })}
        </div>
        {!open.includes(2) && (
          <button
            type="button"
            aria-label="Open Terminal 2"
            title="Open Terminal 2"
            className="flex size-8 items-center justify-center rounded-sm font-mono text-code-muted hover:bg-code-control hover:text-code-text"
            onClick={() => {
              setOpen([1, 2]);
              setShown(2);
            }}
          >
            +
          </button>
        )}
      </div>
      {open.map((id) => (
        <Screen
          key={id}
          id={id}
          shown={id === shown}
          lesson={beat.lesson}
          onInput={onInput}
          onShow={setShown}
        />
      ))}
      <PreviewPanel shown={shown === "preview"} lesson={beat.lesson} />
    </section>
  );
}
