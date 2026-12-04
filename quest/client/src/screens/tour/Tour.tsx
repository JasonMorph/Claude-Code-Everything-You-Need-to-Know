import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Button } from "../../components/Button";
import { FixedLayer } from "../../components/FixedLayer";
import { FOCUSABLE, makeRestInert } from "../../components/Panel";
import { cx } from "../../lib/cx";
import { useReducedMotion } from "../../lib/page";
import { endTour, useTourAsked } from "../../lib/tour";
import { Pip } from "../../pip/Pip";
import { usePipInput } from "../../pip/PipStage";
import { QUIET_LINK } from "../layout";
import { STOPS, type Stop } from "./stops";

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** The space kept between the light and its card, and the window's edge. */
const GAP = 12;
/** The light's margin around its part. */
const PAD = 6;
/** The light's outline: 2 px wide, 2 px off. */
const EDGE = 4;

const same = (a: Box | null, b: Box | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.top === b.top &&
    a.left === b.left &&
    a.width === b.width &&
    a.height === b.height);

/** A part's box in the window, with the light's margin, or null if absent. */
function boxOf(selector: string): Box | null {
  const el = document.querySelector(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  let top = r.top - PAD;
  let left = r.left - PAD;
  let bottom = r.bottom + PAD;
  let right = r.right + PAD;
  // Only what shows: a part in a box that scrolls (the step's strip on a
  // narrow screen) is cut to that box.
  for (let up = el.parentElement; up; up = up.parentElement) {
    const style = getComputedStyle(up);
    if (style.overflowX === "visible" && style.overflowY === "visible")
      continue;
    const clip = up.getBoundingClientRect();
    top = Math.max(top, clip.top);
    left = Math.max(left, clip.left);
    bottom = Math.min(bottom, clip.bottom);
    right = Math.min(right, clip.right);
  }
  // Inside the window by the outline's width and offset, so a part at its
  // edge (the terminal, the action bar) keeps its whole outline.
  top = Math.max(EDGE, top);
  left = Math.max(EDGE, left);
  bottom = Math.min(window.innerHeight - EDGE, bottom);
  right = Math.min(window.innerWidth - EDGE, right);
  if (bottom <= top || right <= left) return null;
  return {
    top: Math.round(top),
    left: Math.round(left),
    width: Math.round(right - left),
    height: Math.round(bottom - top),
  };
}

/**
 * Where the card goes: below the light, above it, then to its right or
 * left, the first side with room; at the window's foot if none has.
 */
export function placeCard(
  light: Box,
  card: { width: number; height: number },
  view: { width: number; height: number },
): { top: number; left: number } {
  const clampX = (x: number) =>
    Math.min(Math.max(GAP, x), view.width - card.width - GAP);
  const clampY = (y: number) =>
    Math.min(Math.max(GAP, y), view.height - card.height - GAP);
  const below = light.top + light.height + GAP;
  if (below + card.height + GAP <= view.height)
    return { top: below, left: clampX(light.left) };
  const above = light.top - GAP - card.height;
  if (above >= GAP) return { top: above, left: clampX(light.left) };
  const right = light.left + light.width + GAP;
  if (right + card.width + GAP <= view.width)
    return { top: clampY(light.top), left: right };
  const left = light.left - GAP - card.width;
  if (left >= GAP) return { top: clampY(light.top), left };
  return {
    top: view.height - card.height - GAP,
    left: clampX((view.width - card.width) / 2),
  };
}

/** The step screen's tour, when one is asked for (lib/tour.ts). */
export function Tour() {
  const asked = useTourAsked();
  return asked ? <TourOnceLaid /> : null;
}

/**
 * Waits for the step's screen to lay out (it mounts with the tour, and the
 * terminal's pane a frame later), then picks the stops it has.
 */
function TourOnceLaid() {
  const [stops, setStops] = useState<readonly Stop[] | null>(null);
  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        // On the screen, if out of view: each stop scrolls its part in.
        const found = STOPS.filter((stop) => {
          const r = document
            .querySelector(stop.target)
            ?.getBoundingClientRect();
          return r !== undefined && (r.width > 0 || r.height > 0);
        });
        // Nothing on this screen to show: the ask is spent.
        if (found.length === 0) endTour();
        else setStops(found);
      });
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, []);
  return stops ? <TourStops stops={stops} /> : null;
}

/**
 * A light on one part of the step's screen at a time, with a card that says
 * what it is: Back, Next (Done on the last), and Skip tour. The page behind
 * is inert while it shows, Tab stays in the card, and Escape ends it. Parts
 * a screen lacks (no Insert on a step with no command, no terminal on
 * Windows) have no stop.
 */
function TourStops({ stops }: { stops: readonly Stop[] }) {
  const [at, setAt] = useState(0);
  const [light, setLight] = useState<Box | null>(null);
  const [cardAt, setCardAt] = useState<{ top: number; left: number } | null>(
    null,
  );
  const layer = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const tellPip = usePipInput();
  const titleId = useId();
  const lineId = useId();
  const stop = stops[at];
  const last = at === stops.length - 1;

  // The light follows its part as the page lays out, scrolls and resizes.
  useEffect(() => {
    if (!stop) return;
    document
      .querySelector(stop.target)
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    let frame = 0;
    let shown: Box | null = null;
    const follow = () => {
      const box = boxOf(stop.target);
      if (!same(box, shown)) {
        shown = box;
        setLight(box);
      }
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [stop]);

  useLayoutEffect(() => {
    if (!light || !card.current) return;
    const { offsetWidth: width, offsetHeight: height } = card.current;
    setCardAt(
      placeCard(
        light,
        { width, height },
        { width: window.innerWidth, height: window.innerHeight },
      ),
    );
  }, [light, at]);

  // Once the card is placed (a hidden card's button takes no focus).
  const placed = cardAt !== null;
  useEffect(() => {
    if (placed)
      card.current?.querySelector<HTMLElement>("[data-tour-next]")?.focus();
  }, [at, placed]);

  useEffect(() => {
    const own = layer.current;
    if (!own) return;
    const restoreInert = makeRestInert(own);
    tellPip({ type: "pageInert", inert: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        endTour();
        return;
      }
      if (event.key !== "Tab" || !card.current) return;
      const focusable = [
        ...card.current.querySelectorAll<HTMLElement>(FOCUSABLE),
      ];
      const first = focusable[0];
      const end = focusable.at(-1);
      if (!first || !end) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        end.focus();
      } else if (!event.shiftKey && document.activeElement === end) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      restoreInert();
      tellPip({ type: "pageInert", inert: false });
      // The step's heading, where a screen reader starts the step.
      document
        .querySelector<HTMLElement>("[data-lesson-strip] [data-page-title]")
        ?.focus();
    };
  }, [tellPip]);

  if (!stop) return null;

  const move = cx(
    "transition-[top,left,width,height] duration-(--duration-slow) ease-out",
    reduced && "transition-none",
  );
  return (
    <FixedLayer>
      <div
        ref={layer}
        data-tour={stop.id}
        className="fixed inset-0 z-50 animate-fade"
      >
        {light && (
          <div
            aria-hidden="true"
            data-tour-light=""
            className={cx(
              "pointer-events-none fixed rounded-xl shadow-[0_0_0_200vmax_color-mix(in_oklab,var(--color-scrim)_60%,transparent)] outline-2 outline-offset-2 outline-accent",
              move,
            )}
            style={light}
          />
        )}
        <section
          ref={card}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={lineId}
          data-tour-card=""
          className={cx(
            "fixed grid w-[min(var(--container-tour),var(--container-window))] gap-3 rounded-xl border border-line bg-surface p-4 shadow-lg",
            move,
            cardAt === null && "invisible",
          )}
          style={cardAt ?? { top: 0, left: 0 }}
        >
          <div className="flex items-center gap-2.5">
            <Pip size="icon" />
            <p className="text-sm text-muted" data-tour-count="">
              {at + 1} of {stops.length}
            </p>
            <span aria-hidden="true" className="ml-auto flex gap-1">
              {stops.map((s, i) => (
                <span
                  key={s.id}
                  className={cx(
                    "h-1.5 rounded-full transition-[width,background-color] duration-(--duration-base)",
                    i === at ? "w-4 bg-accent" : "w-1.5 bg-line-2",
                  )}
                />
              ))}
            </span>
          </div>
          {/* Read again at each stop: focus stays on Next. */}
          <div aria-live="polite" className="grid gap-1">
            <h2 id={titleId} className="text-lg font-semibold">
              {stop.title}
            </h2>
            <p id={lineId} className="text-sm text-muted">
              {stop.line}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button type="button" className={QUIET_LINK} onClick={endTour}>
              Skip tour
            </button>
            <span className="ml-auto flex gap-2">
              {at > 0 && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setAt(at - 1);
                  }}
                >
                  Back
                </Button>
              )}
              <Button
                data-tour-next=""
                variant="primary"
                size="sm"
                onClick={() => {
                  if (last) endTour();
                  else setAt(at + 1);
                }}
              >
                {last ? "Done" : "Next"}
              </Button>
            </span>
          </div>
        </section>
      </div>
    </FixedLayer>
  );
}
