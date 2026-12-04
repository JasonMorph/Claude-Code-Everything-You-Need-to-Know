// The built-in terminal's socket (live Local, L7): GET /api/terminal
// upgraded to a WebSocket, one socket per terminal. It is not a Hono route,
// so the gate below runs every check the API's trust and session checks
// run, before the upgrade: an unauthenticated socket never exists.
//
//   page -> app   binary: bytes typed in the terminal.
//                 text: {"type":"resize","cols":n,"rows":n}, or
//                 {"type":"hangup"} to end the shell.
//   app -> page   binary: what the terminal shows.
//                 text: {"type":"opened","lesson":id|null} first: the
//                 Lesson whose folder the shell started in, which the page
//                 compares with the step's (a Lesson's folder moves aside
//                 when another comes on screen, and a shell in it with it).
//                 {"type":"exit","code":n} when its shell ends, or
//                 {"type":"unavailable"} when no shell could start (no
//                 python3): the page then offers the Lesson's folder.
//
// A terminal outlives its socket: a reload, or the page's tab closing,
// leaves the shell running (a `claude` session in it too), and the next
// socket for the same terminal gets what it showed meanwhile, from a ring
// kept in memory only. The app never reads what passes.
import type { IncomingMessage, Server } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, type RawData, type WebSocket } from "ws";
import type { Session } from "./session.ts";
import { clampSize, type Size, type Terminal } from "./terminals.ts";
import { trustedHost } from "./trust.ts";

export const TERMINAL_PATH = "/api/terminal";
/** The subprotocol the page asks for, beside its session secret. */
export const PROTOCOL = "quest-term.v1";
/** At most this many terminals (ids 1 to 3), and this many sockets, at once. */
export const MAX_TERMINALS = 3;
export const MAX_SOCKETS = 4;
/** What a terminal keeps of its output for the next socket. */
export const RING_BYTES = 256 * 1024;
/** The close code an older socket gets when a newer one (another tab) takes its terminal. */
export const TAKEN = 4000;

/** Above this much unsent output, the shell waits. */
export const HIGH_WATER = 1024 * 1024;
const MAX_PAYLOAD = 64 * 1024;

export interface TerminalSocketOptions {
  server: Server;
  session: Session;
  /** The bound port: the page's Origin must name it. */
  port: number;
  /** Starts a terminal's shell in the folder the Lesson works in. */
  open: (size: Size) => Terminal;
  /** The Lesson whose folder a shell starts in now, where Lessons have folders of their own. */
  lessonOnScreen?: () => string | null;
}

interface Kept {
  terminal: Terminal;
  ring: Buffer[];
  ringBytes: number;
  socket: WebSocket | null;
  lesson: string | null;
}

/** A message's bytes, however ws hands them over. */
export const bytesOf = (data: RawData): Buffer =>
  Buffer.isBuffer(data)
    ? data
    : Array.isArray(data)
      ? Buffer.concat(data)
      : Buffer.from(data);

const refuse = (socket: Duplex) => {
  socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
  socket.destroy();
};

/** The terminal a request asks for, 1 to MAX_TERMINALS, and its size; null for any other request. */
function requested(url: URL): ({ id: number } & Size) | null {
  if (url.pathname !== TERMINAL_PATH) return null;
  const id = Number(url.searchParams.get("id"));
  if (!Number.isInteger(id) || id < 1 || id > MAX_TERMINALS) return null;
  return {
    id,
    ...clampSize({
      cols: Number(url.searchParams.get("cols")) || 80,
      rows: Number(url.searchParams.get("rows")) || 24,
    }),
  };
}

/** Whether `request` may open a terminal: the gate, before the upgrade. */
export function gate(
  request: IncomingMessage,
  { session, port }: { session: Session; port: number },
): boolean {
  const host = request.headers.host;
  if (!trustedHost(host)) return false;
  // An absolute-form request line puts its own host in the URL.
  const url = new URL(request.url ?? "", `http://${String(host)}`);
  if (!trustedHost(url.host)) return false;
  // A forwarded host (a codespace) gets the terminal fallback, not a socket.
  if (request.headers["x-forwarded-host"] !== undefined) return false;
  const origin = request.headers.origin;
  if (
    origin !== `http://127.0.0.1:${String(port)}` &&
    origin !== `http://localhost:${String(port)}`
  )
    return false;
  const site = request.headers["sec-fetch-site"];
  if (site !== undefined && site !== "same-origin") return false;
  const offered = (request.headers["sec-websocket-protocol"] ?? "")
    .split(",")
    .map((p) => p.trim());
  if (!offered.includes(PROTOCOL)) return false;
  return offered.some((p) => p !== PROTOCOL && session.verify(p));
}

export interface TerminalSockets {
  /** Hangs up every terminal and closes every socket; returns how many terminals it hung up. */
  close(): number;
}

export function terminalSockets({
  server,
  session,
  port,
  open,
  lessonOnScreen = () => null,
}: TerminalSocketOptions): TerminalSockets {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_PAYLOAD,
    perMessageDeflate: false,
    // Only the app's own subprotocol is echoed, never the secret.
    handleProtocols: () => PROTOCOL,
  });
  const kept = new Map<number, Kept>();

  const keep = (k: Kept, chunk: Buffer) => {
    k.ring.push(chunk);
    k.ringBytes += chunk.length;
    while (k.ringBytes > RING_BYTES && k.ring.length > 1)
      k.ringBytes -= k.ring.shift()?.length ?? 0;
  };

  const start = (id: number, size: Size): Kept => {
    const terminal = open(size);
    const k: Kept = {
      terminal,
      ring: [],
      ringBytes: 0,
      socket: null,
      lesson: lessonOnScreen(),
    };
    terminal.onData((chunk) => {
      keep(k, chunk);
      const socket = k.socket;
      if (socket === null) return;
      socket.send(chunk, { binary: true });
      if (socket.bufferedAmount > HIGH_WATER) terminal.pause();
    });
    terminal.onExit((code) => {
      k.socket?.send(
        JSON.stringify(
          code === null ? { type: "unavailable" } : { type: "exit", code },
        ),
      );
      k.socket?.close(1000);
      kept.delete(id);
    });
    kept.set(id, k);
    return k;
  };

  const attach = (socket: WebSocket, id: number, size: Size) => {
    const k = kept.get(id) ?? start(id, size);
    // A newer socket for the same terminal takes it over.
    k.socket?.close(TAKEN, "replaced");
    k.socket = socket;
    socket.send(JSON.stringify({ type: "opened", lesson: k.lesson }));
    if (k.ring.length > 0) socket.send(Buffer.concat(k.ring), { binary: true });
    k.terminal.resize(size);
    // The shell waits while the page has much unsent; it goes on once the
    // page has caught up.
    const drained = setInterval(() => {
      if (socket.bufferedAmount < HIGH_WATER / 2) k.terminal.resume();
    }, 50);
    socket.on("message", (data, binary) => {
      if (binary) {
        k.terminal.write(bytesOf(data));
        return;
      }
      let message: unknown;
      try {
        message = JSON.parse(bytesOf(data).toString("utf8"));
      } catch {
        return;
      }
      const m = message as { type?: unknown; cols?: unknown; rows?: unknown };
      if (m.type === "hangup") k.terminal.close();
      else if (
        m.type === "resize" &&
        typeof m.cols === "number" &&
        typeof m.rows === "number"
      )
        k.terminal.resize({ cols: m.cols, rows: m.rows });
    });
    socket.on("close", () => {
      clearInterval(drained);
      if (k.socket === socket) {
        k.socket = null;
        // Detached, the ring keeps the newest output and the shell runs on.
        k.terminal.resume();
      }
    });
  };

  server.on(
    "upgrade",
    (request: IncomingMessage, socket: Duplex, head: Buffer) => {
      const url = new URL(request.url ?? "", "http://127.0.0.1");
      const asked = requested(url);
      if (
        asked === null ||
        !gate(request, { session, port }) ||
        wss.clients.size >= MAX_SOCKETS
      ) {
        refuse(socket);
        return;
      }
      wss.handleUpgrade(request, socket, head, (ws) => {
        attach(ws, asked.id, { cols: asked.cols, rows: asked.rows });
      });
    },
  );

  return {
    close() {
      for (const client of wss.clients) client.terminate();
      const open = kept.size;
      for (const k of kept.values()) k.terminal.close();
      kept.clear();
      wss.close();
      return open;
    },
  };
}
