import { useState } from "react";
import { Button } from "../components/Button";
import { Icon } from "../components/Icon";
import { cx } from "../lib/cx";
import { Pip } from "../pip/Pip";
import { PageTitle } from "../shell/PageTitle";
import { Miniature } from "./how/Miniature";
import { readyLines, scenesFor } from "./how/scenes";
import { QUIET_LINK } from "./layout";
import { useCourseSnapshot } from "./lesson";
import { StartFirstLesson } from "./Welcome";

/**
 * How it works (L7b), between Welcome and the first Lesson: three scenes,
 * each a miniature of the app playing what the scene says, then what the
 * app found on this computer and the action that starts the first Lesson.
 * Skip goes straight to that last scene. Settings opens it again.
 */
export function HowItWorks() {
  const snapshot = useCourseSnapshot();
  const scenes = scenesFor({ windows: snapshot?.learner.windows ?? false });
  const [at, setAt] = useState(0);
  // Each visit to a scene plays it again, Play again too.
  const [plays, setPlays] = useState(0);
  const scene = scenes[at] ?? scenes[0];
  const last = at === scenes.length - 1;
  const go = (to: number) => {
    setAt(to);
    setPlays((n) => n + 1);
    // A screen reader starts again at the scene's heading.
    queueMicrotask(() => {
      document.querySelector<HTMLElement>("[data-page-title]")?.focus();
    });
  };
  return (
    <main
      data-how-it-works={scene.id}
      className="mx-auto grid w-full max-w-wide content-start gap-5 px-5 pt-10 pb-16 sm:gap-6 sm:pt-14"
    >
      <nav aria-label="How it works">
        <ol className="flex flex-wrap gap-x-5 gap-y-2">
          {scenes.map((s, i) => (
            <li key={s.id}>
              <button
                type="button"
                aria-current={i === at ? "step" : undefined}
                onClick={() => {
                  go(i);
                }}
                className={cx(
                  "flex min-h-11 items-center gap-2 rounded-md text-sm font-medium transition-colors duration-(--duration-fast)",
                  i === at ? "text-text" : "text-muted hover:text-text",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cx(
                    "grid size-6 place-items-center rounded-full text-xs font-semibold transition-colors duration-(--duration-base)",
                    i === at
                      ? "bg-accent text-accent-ink"
                      : i < at
                        ? "bg-pass-soft text-pass"
                        : "bg-surface-2 text-muted",
                  )}
                >
                  {i < at ? <Icon name="check" size="sm" /> : i + 1}
                </span>
                {s.title}
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <div className="flex items-start gap-4">
        <Pip size="beside" className="max-sm:hidden" />
        <div className="grid gap-2">
          <PageTitle
            title="How it works"
            className="text-3xl font-heading tracking-heading max-sm:text-2xl"
          >
            {scene.title}
          </PageTitle>
          <p className="max-w-reading text-lg text-muted" data-how-line="">
            {scene.line}
          </p>
        </div>
      </div>
      <div className="grid justify-items-end gap-1">
        <Miniature key={`${scene.id} ${String(plays)}`} scene={scene.id} />
        <button
          type="button"
          className={cx(QUIET_LINK, "inline-flex items-center gap-1.5 text-sm")}
          onClick={() => {
            setPlays((n) => n + 1);
          }}
        >
          <Icon name="refresh" size="sm" />
          Play again
        </button>
      </div>
      {last && snapshot !== null && (
        <ul aria-label="On this computer" className="grid gap-1.5">
          {readyLines(snapshot.learner.ready).map((line) => (
            <li
              key={line.name}
              data-ready={line.name}
              data-found={String(line.found)}
              className="flex items-center gap-2 text-sm"
            >
              <Icon
                name={line.found === true ? "check" : "circle"}
                size="md"
                className={line.found === true ? "text-pass" : "text-muted"}
              />
              {line.text}
            </li>
          ))}
        </ul>
      )}
      {/* Next stays at the right edge, so it never moves under the pointer
          that pressed it; Back holds the left. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="secondary"
          size="lg"
          icon="back"
          className={at === 0 ? "invisible" : undefined}
          aria-hidden={at === 0 ? true : undefined}
          onClick={() => {
            go(at - 1);
          }}
        >
          Back
        </Button>
        <div className="flex flex-wrap items-center gap-4">
          {last ? (
            <StartFirstLesson snapshot={snapshot} />
          ) : (
            <>
              <button
                type="button"
                className={QUIET_LINK}
                onClick={() => {
                  go(scenes.length - 1);
                }}
              >
                Skip
              </button>
              <Button
                variant="primary"
                size="lg"
                iconEnd="arrow"
                onClick={() => {
                  go(at + 1);
                }}
              >
                Next
              </Button>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
