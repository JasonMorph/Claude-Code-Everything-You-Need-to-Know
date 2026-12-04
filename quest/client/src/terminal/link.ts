// A built-in terminal's link to the app (live Local, L7): one WebSocket per
// terminal at /api/terminal, which the app opens only for this page's
// session secret, offered as a subprotocol beside the app's own (the
// server's terminal-socket.ts). Bytes both ways; the page keeps none.

/** The subprotocol the app answers with. */
export const PROTOCOL = "quest-term.v1";

/** The close code the app gives a socket whose terminal another tab took (terminal-socket.ts). */
export const TAKEN = 4000;

/** The most bytes one message carries: well under the app's 64 KiB cap, so a long paste goes in pieces. */
export const CHUNK_BYTES = 16 * 1024;

/**
 * Why a link ended: its shell ended; no shell can start (no python3); the
 * app refused the socket (Windows, a forwarded host, an ended session);
 * another tab took the terminal; or the connection dropped.
 */
export type LinkEnd =
  | { kind: "exit"; code: number }
  | { kind: "unavailable" }
  | { kind: "refused" }
  | { kind: "taken" }
  | { kind: "dropped" };

export interface TerminalLink {
  /** What is typed in the terminal. */
  send(data: string): void;
  resize(cols: number, rows: number): void;
  /** Ends the shell; the link then ends with its exit. */
  hangUp(): void;
  close(): void;
}

export interface LinkOptions {
  id: number;
  cols: number;
  rows: number;
  secret: string;
  /** The page's host, with its port. */
  host: string;
  onOutput: (bytes: Uint8Array) => void;
  /** First: the Lesson whose folder the shell started in, or null. */
  onOpened?: (lesson: string | null) => void;
  onEnd: (end: LinkEnd) => void;
  WebSocket?: typeof globalThis.WebSocket;
}

export function linkTerminal({
  id,
  cols,
  rows,
  secret,
  host,
  onOutput,
  onOpened = () => undefined,
  onEnd,
  WebSocket = globalThis.WebSocket,
}: LinkOptions): TerminalLink {
  const query = `id=${String(id)}&cols=${String(cols)}&rows=${String(rows)}`;
  const socket = new WebSocket(`ws://${host}/api/terminal?${query}`, [
    PROTOCOL,
    secret,
  ]);
  socket.binaryType = "arraybuffer";
  let opened = false;
  let ended = false;
  const end = (how: LinkEnd) => {
    if (ended) return;
    ended = true;
    onEnd(how);
  };
  socket.addEventListener("open", () => {
    opened = true;
  });
  socket.addEventListener("message", (event: MessageEvent) => {
    // Output is binary; only the app's notes are text.
    if (typeof event.data !== "string") {
      onOutput(new Uint8Array(event.data as ArrayBuffer));
      return;
    }
    let message: unknown;
    try {
      message = JSON.parse(event.data);
    } catch {
      return;
    }
    const m = message as { type?: unknown; code?: unknown; lesson?: unknown };
    if (m.type === "opened")
      onOpened(typeof m.lesson === "string" ? m.lesson : null);
    else if (m.type === "exit" && typeof m.code === "number")
      end({ kind: "exit", code: m.code });
    else if (m.type === "unavailable") end({ kind: "unavailable" });
  });
  // A browser says nothing of a refused upgrade but that it closed before
  // it opened.
  socket.addEventListener("close", (event: CloseEvent) => {
    end(
      !opened
        ? { kind: "refused" }
        : event.code === TAKEN
          ? { kind: "taken" }
          : { kind: "dropped" },
    );
  });
  const encoder = new TextEncoder();
  return {
    send(data) {
      if (socket.readyState !== WebSocket.OPEN) return;
      const bytes = encoder.encode(data);
      for (let at = 0; at < bytes.length; at += CHUNK_BYTES)
        socket.send(bytes.subarray(at, at + CHUNK_BYTES));
    },
    resize(c, r) {
      if (socket.readyState !== WebSocket.OPEN) return;
      socket.send(JSON.stringify({ type: "resize", cols: c, rows: r }));
    },
    hangUp() {
      if (socket.readyState !== WebSocket.OPEN) return;
      socket.send(JSON.stringify({ type: "hangup" }));
    },
    close() {
      ended = true;
      socket.close();
    },
  };
}

/**
 * What Insert puts in a terminal: the text with every control character
 * but tab and newline taken out, so pasted text can never press a key
 * (Esc, Ctrl+C) or end a bracketed paste early.
 */
export function insertable(text: string): string {
  let kept = "";
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (code === 9 || code === 10 || (code >= 32 && (code < 127 || code > 159)))
      kept += ch;
  }
  return kept;
}
