import { useEffect, useState, type ReactNode } from "react";
import { Icon } from "../../components/Icon";
import { cx } from "../../lib/cx";
import { useReducedMotion } from "../../lib/page";
import { MOMENT_MS, type SceneId } from "./scenes";

/**
 * The moment a miniature is at: 0 when it opens, one more each MOMENT_MS,
 * holding the last. Reduced motion shows the last at once, as a still.
 */
export function useMoments(count: number): number {
  const reduced = useReducedMotion();
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const timers = Array.from({ length: count - 1 }, (_, i) =>
      setTimeout(
        () => {
          setAt(i + 1);
        },
        MOMENT_MS * (i + 1),
      ),
    );
    return () => {
      for (const t of timers) clearTimeout(t);
    };
  }, [count, reduced]);
  return reduced ? count - 1 : at;
}

/** What the picture shows, for a screen reader: its last moment. */
const PICTURES: Record<SceneId, string> = {
  computer:
    "Your computer holds this page, a terminal beside it, and the Lesson's project folder.",
  claude:
    "In the terminal, Claude Code is started in the project folder, with your account.",
  step: "A step beside the terminal: its command is inserted, a file in the project changes, and the step shows as checked.",
};

const MOMENTS: Record<SceneId, number> = { computer: 4, claude: 3, step: 5 };

/** A part that comes in at its moment, and stays. */
function Enter({
  shown,
  className,
  children,
}: {
  shown: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      data-shown={shown ? "" : undefined}
      className={cx(
        "transition-[opacity,translate] duration-(--duration-slow) ease-out",
        shown ? "translate-y-0 opacity-100" : "translate-y-1.5 opacity-0",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** A number that marks a part of the step's loop, in order. */
function Mark({ n, shown }: { n: number; shown: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "grid size-5 shrink-0 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-ink transition-[opacity,scale] duration-(--duration-base) ease-spring",
        shown ? "scale-100 opacity-100" : "scale-50 opacity-0",
      )}
    >
      {n}
    </span>
  );
}

/**
 * How it works' picture: the app in miniature, as the real screen lays it
 * out (the Lesson column, then the terminal), playing the scene's moments.
 */
export function Miniature({ scene }: { scene: SceneId }) {
  const at = useMoments(MOMENTS[scene]);
  const computer = scene === "computer";
  const step = scene === "step";
  // The parts each scene shows, and from which moment.
  const pageShown = !computer || at >= 1;
  const termShown = !computer || at >= 2;
  const folderShown = (computer && at >= 3) || (step && at >= 2);
  const typed = scene === "claude" ? at >= 1 : !computer;
  const claudeOpen = scene === "claude" ? at >= 2 : step;
  const inserted = step && at >= 1;
  const changed = step && at >= 3;
  const checked = step && at >= 4;
  return (
    <figure
      role="img"
      aria-label={PICTURES[scene]}
      data-miniature={scene}
      data-moment={at}
      className="relative w-full rounded-2xl border border-line bg-bg p-3 shadow-lg sm:p-5"
    >
      <div
        aria-hidden="true"
        className="rounded-xl border-2 border-dashed border-teal-edge p-2.5 sm:p-3.5"
      >
        <p className="mb-2 text-xs font-semibold text-teal">Your computer</p>
        {/* As the real screen: side by side, stacked on a phone. */}
        <div className="grid items-start gap-2.5 sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] sm:gap-4">
          <Enter shown={pageShown} className="min-w-0">
            <PageCard
              marks={step}
              dim={scene === "claude"}
              reading={step && at >= 0}
              inserted={inserted}
              checked={checked}
            />
            <Caption shown={computer}>This page</Caption>
          </Enter>
          <div className="grid min-w-0 gap-2">
            <Enter shown={termShown}>
              <TerminalCard
                typed={typed}
                claudeOpen={claudeOpen}
                inserted={inserted}
                mark={step}
              />
              <Caption shown={computer}>Your terminal</Caption>
            </Enter>
            <Enter shown={folderShown}>
              <FolderChip changed={changed} />
            </Enter>
          </div>
        </div>
      </div>
    </figure>
  );
}

function Caption({ shown, children }: { shown: boolean; children: ReactNode }) {
  return (
    <p
      className={cx(
        "mt-1.5 text-center text-xs text-muted transition-opacity duration-(--duration-slow)",
        shown ? "opacity-100" : "opacity-0",
      )}
    >
      {children}
    </p>
  );
}

function PageCard({
  marks,
  dim,
  reading,
  inserted,
  checked,
}: {
  marks: boolean;
  dim: boolean;
  reading: boolean;
  inserted: boolean;
  checked: boolean;
}) {
  return (
    <div
      className={cx(
        "grid gap-2 rounded-lg border bg-surface p-2.5 shadow-sm transition-[opacity,border-color,box-shadow] duration-(--duration-slow) sm:p-3",
        reading ? "border-accent-edge shadow-current" : "border-line",
        dim && "opacity-50",
      )}
    >
      <div className="flex items-center gap-1.5">
        {marks && <Mark n={1} shown={reading} />}
        <span className="h-1.5 w-10 rounded-full bg-line-2" />
      </div>
      <p className="text-xs font-semibold text-text sm:text-sm">
        Fix the opening hours
      </p>
      <div className="flex items-center gap-1.5 rounded-md bg-code-bg px-2 py-1.5">
        <span className="min-w-0 flex-1 truncate font-mono text-[0.625rem] text-code-text sm:text-xs">
          fix the hours on the home page
        </span>
        <span
          className={cx(
            "shrink-0 rounded-sm px-1.5 py-0.5 text-[0.625rem] font-semibold transition-colors duration-(--duration-base) sm:text-xs",
            inserted
              ? "bg-accent text-accent-ink"
              : "bg-code-control text-code-text",
          )}
        >
          Insert
        </span>
      </div>
      <div
        className={cx(
          "flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[0.625rem] transition-colors duration-(--duration-slow) sm:text-xs",
          checked ? "bg-pass-soft text-pass" : "text-muted",
        )}
      >
        {marks && <Mark n={3} shown={checked} />}
        <Icon name={checked ? "check" : "circle"} size="sm" />
        <span>{checked ? "Checked" : "Not checked yet"}</span>
      </div>
      <span
        className={cx(
          "justify-self-end rounded-md px-2 py-1 text-[0.625rem] font-semibold transition-colors duration-(--duration-slow) sm:text-xs",
          checked ? "bg-accent text-accent-ink" : "bg-surface-2 text-muted",
        )}
      >
        Continue
      </span>
    </div>
  );
}

function TerminalCard({
  typed,
  claudeOpen,
  inserted,
  mark,
}: {
  typed: boolean;
  claudeOpen: boolean;
  inserted: boolean;
  mark: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-code-bg shadow-sm">
      <div className="flex items-center gap-1.5 border-b border-code-line px-2.5 py-1.5">
        {mark && <Mark n={2} shown={inserted} />}
        <span className="font-mono text-[0.625rem] text-code-muted sm:text-xs">
          Terminal 1
        </span>
      </div>
      <div className="grid min-h-24 content-start gap-1.5 p-2.5 font-mono text-[0.625rem] text-code-text sm:min-h-32 sm:text-xs">
        <p>
          <span className="text-ansi-cyan">~/project</span>
          <span className="text-code-muted"> $ </span>
          {typed ? "claude" : <Cursor />}
        </p>
        <Enter shown={claudeOpen}>
          <div className="grid gap-1 rounded-md border border-accent-edge p-2">
            <p className="flex items-center gap-1.5 font-sans font-semibold">
              <Icon name="claude" size="sm" className="text-accent-text" />
              Claude Code
              <span className="ml-auto rounded-sm bg-teal-soft px-1.5 font-sans text-teal">
                your account
              </span>
            </p>
            <p className="truncate">
              <span className="text-code-muted">{"> "}</span>
              {inserted ? "fix the hours on the home page" : <Cursor />}
            </p>
          </div>
        </Enter>
      </div>
    </div>
  );
}

function Cursor() {
  return (
    <span className="inline-block h-[1.1em] w-[0.55em] translate-y-[0.15em] animate-breathe bg-code-text" />
  );
}

function FolderChip({ changed }: { changed: boolean }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[0.625rem] sm:text-xs">
      <Icon name="editor" size="sm" className="text-muted" />
      <span className="font-mono text-text">project/</span>
      <span className="min-w-0 flex-1 truncate font-mono text-muted">
        website/index.html
      </span>
      <span
        className={cx(
          "size-2 shrink-0 rounded-full transition-colors duration-(--duration-base)",
          changed ? "bg-wait" : "bg-line-2",
        )}
      />
      <span
        className={cx(
          "text-muted transition-opacity duration-(--duration-base)",
          changed ? "opacity-100" : "opacity-0",
        )}
      >
        changed
      </span>
    </div>
  );
}
