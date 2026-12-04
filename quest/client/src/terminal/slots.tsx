// The live Local mount's slots (live Local, L7): the built-in terminal in
// the practicePane, loaded only when a Lesson's step first shows it, and
// Insert, which pastes a step's command into it. Where no terminal is open,
// Insert copies, as the Copy button does.
// xterm's own stylesheet loads with the page: a lazy chunk brings no CSS.
import "@xterm/xterm/css/xterm.css";
import { Suspense, lazy } from "react";
import type { BeatOnScreen, ClientSlots } from "../mount/types";
import { pasteInto } from "./active";

const TerminalPane = lazy(() => import("./TerminalPane"));

/**
 * The pane, with its own Suspense: the step shows at once, and the
 * terminal joins it once xterm's chunk has loaded.
 */
function Pane(props: { beat: BeatOnScreen; onInput: () => void }) {
  return (
    <Suspense fallback={null}>
      <TerminalPane {...props} />
    </Suspense>
  );
}

export function terminalSlots(): ClientSlots {
  return {
    practicePane: Pane,
    command: {
      action: "insert",
      insert: ({ text, terminal }) => {
        if (!pasteInto(terminal, text))
          void navigator.clipboard.writeText(text);
        return "inserted";
      },
    },
  };
}
