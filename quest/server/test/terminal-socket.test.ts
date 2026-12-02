// The built-in terminal's socket (live Local, L7): the gate before the
// upgrade, bytes both ways, a terminal that outlives its socket, and limits.
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import WebSocket from "ws";
import { createSession, type Session } from "../src/session.ts";
import {
  PROTOCOL,
  TAKEN,
  bytesOf,
  terminalSockets,
  type TerminalSockets,
} from "../src/terminal-socket.ts";
import { openTerminal, type Size, type Terminal } from "../src/terminals.ts";

interface Fake extends Terminal {
  typed: Buffer[];
  sizes: Size[];
  show(text: string): void;
  end(code: number | null): void;
  closed: boolean;
}

function fakeTerminal(size: Size): Fake {
  const listeners = new Set<(chunk: Buffer) => void>();
  const exits: ((code: number | null) => void)[] = [];
  const fake: Fake = {
    typed: [],
    sizes: [size],
    closed: false,
    write: (data) => fake.typed.push(Buffer.from(data)),
    resize: (next) => fake.sizes.push(next),
    onData(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    onExit: (listener) => exits.push(listener),
    pause: () => undefined,
    resume: () => undefined,
    close: () => {
      fake.closed = true;
    },
    show: (text) => {
      for (const l of listeners) l(Buffer.from(text));
    },
    end: (code) => {
      for (const e of exits) e(code);
    },
  };
  return fake;
}

interface Rig {
  port: number;
  session: Session;
  secret: string;
  opened: Fake[];
  sockets: TerminalSockets;
  server: Server;
}

const rigs: Rig[] = [];
const sockets: WebSocket[] = [];
afterEach(async () => {
  for (const ws of sockets.splice(0)) ws.terminate();
  for (const rig of rigs.splice(0)) {
    rig.sockets.close();
    await new Promise((done) => rig.server.close(done));
  }
});

async function rig(
  open?: (size: Size) => Terminal,
  lessonOnScreen?: () => string | null,
): Promise<Rig> {
  const server = createServer((_q, r) => r.end());
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const port = (server.address() as AddressInfo).port;
  const session = createSession();
  const claimed = session.claim(session.issue());
  if (!("secret" in claimed)) throw new Error("refused");
  const opened: Fake[] = [];
  const r: Rig = {
    port,
    session,
    secret: claimed.secret,
    opened,
    server,
    sockets: terminalSockets({
      server,
      session,
      port,
      open:
        open ??
        ((size) => {
          const fake = fakeTerminal(size);
          opened.push(fake);
          return fake;
        }),
      ...(lessonOnScreen ? { lessonOnScreen } : {}),
    }),
  };
  rigs.push(r);
  return r;
}

interface Connect {
  path?: string;
  origin?: string;
  protocols?: string[];
  headers?: Record<string, string>;
}

/** Opens a socket; resolves with it once open, or with the refusal's status. */
function connect(
  r: Rig,
  {
    path = "/api/terminal?id=1&cols=100&rows=30",
    origin,
    protocols,
    headers,
  }: Connect = {},
): Promise<WebSocket | number> {
  const ws = new WebSocket(
    `ws://127.0.0.1:${String(r.port)}${path}`,
    protocols ?? [PROTOCOL, r.secret],
    {
      origin: origin ?? `http://127.0.0.1:${String(r.port)}`,
      ...(headers ? { headers } : {}),
    },
  );
  sockets.push(ws);
  // Heard from the start: the replay can come with the handshake.
  const heard: (string | object)[] = [];
  const waiting: ((m: string | object) => void)[] = [];
  ws.on("message", (data, binary) => {
    const text = bytesOf(data).toString("utf8");
    const m = binary ? text : (JSON.parse(text) as object);
    const take = waiting.shift();
    if (take) take(m);
    else heard.push(m);
  });
  queues.set(ws, { heard, waiting });
  return new Promise((done) => {
    ws.on("open", () => {
      done(ws);
    });
    ws.on("unexpected-response", (_q, response) => {
      done(response.statusCode ?? 0);
    });
    ws.on("error", () => {
      done(-1);
    });
  });
}

/** The socket once open, past its first message: the Lesson its shell started in. */
const opened = async (
  pending: Promise<WebSocket | number>,
  lesson: string | null = null,
) => {
  const ws = await pending;
  if (typeof ws === "number") throw new Error(`refused with ${String(ws)}`);
  expect(await next(ws)).toEqual({ type: "opened", lesson });
  return ws;
};

const queues = new WeakMap<
  WebSocket,
  { heard: (string | object)[]; waiting: ((m: string | object) => void)[] }
>();

/** The next binary message's text, or the next text message's object. */
const next = (ws: WebSocket) =>
  new Promise<string | object>((done) => {
    const q = queues.get(ws);
    if (!q) throw new Error("not a test socket");
    const m = q.heard.shift();
    if (m !== undefined) done(m);
    else q.waiting.push(done);
  });

const settle = () => new Promise((done) => setTimeout(done, 50));

describe("the gate", () => {
  test("opens for the page's own origin with its secret, and echoes only the app's protocol", async () => {
    const r = await rig();
    const ws = await opened(connect(r));
    expect(ws.protocol).toBe(PROTOCOL);
    const other = await opened(
      connect(r, {
        path: "/api/terminal?id=2",
        origin: `http://localhost:${String(r.port)}`,
      }),
    );
    expect(other.protocol).toBe(PROTOCOL);
  });

  test.each<[string, (r: Rig) => Connect]>([
    ["no secret", () => ({ protocols: [PROTOCOL] })],
    [
      "a secret the app never gave",
      () => ({ protocols: [PROTOCOL, "x".repeat(43)] }),
    ],
    ["no app protocol", (r) => ({ protocols: [r.secret] })],
    ["another port's origin", () => ({ origin: "http://127.0.0.1:9" })],
    [
      "another site's origin",
      (r) => ({ origin: `http://example.com:${String(r.port)}` }),
    ],
    [
      "a forwarded host",
      () => ({ headers: { "X-Forwarded-Host": "x.app.github.dev" } }),
    ],
    [
      "a cross-site fetch",
      () => ({ headers: { "Sec-Fetch-Site": "cross-site" } }),
    ],
    ["another path", () => ({ path: "/api/terminals?id=1" })],
    ["a terminal past the third", () => ({ path: "/api/terminal?id=4" })],
    ["no terminal id", () => ({ path: "/api/terminal" })],
  ])("refuses %s with a 403, starting nothing", async (_label, ask) => {
    const r = await rig();
    expect(await connect(r, ask(r))).toBe(403);
    expect(r.opened).toEqual([]);
  });

  test("refuses a rebound host name", async () => {
    const r = await rig();
    expect(await connect(r, { headers: { Host: "evil.test" } })).toBe(403);
  });

  test("refuses once every secret has ended", async () => {
    const r = await rig();
    const code = r.session.issue();
    r.session.claim(code);
    r.session.claim(code);
    expect(await connect(r)).toBe(403);
  });
});

describe("a terminal on its socket", () => {
  test("starts at the page's size, takes typed bytes and new sizes, and shows its output", async () => {
    const r = await rig();
    const ws = await opened(connect(r));
    await settle();
    const [t] = r.opened;
    if (!t) throw new Error("no terminal");
    expect(t.sizes[0]).toEqual({ cols: 100, rows: 30 });
    ws.send(Buffer.from("ls\r"));
    ws.send(JSON.stringify({ type: "resize", cols: 120, rows: 40 }));
    ws.send("not json");
    await settle();
    expect(Buffer.concat(t.typed).toString()).toBe("ls\r");
    expect(t.sizes.at(-1)).toEqual({ cols: 120, rows: 40 });
    const shown = next(ws);
    t.show("hello");
    expect(await shown).toBe("hello");
  });

  test("outlives its socket: the next one gets what it showed meanwhile, and no second shell starts", async () => {
    const r = await rig();
    const first = await opened(connect(r));
    await settle();
    const [t] = r.opened;
    if (!t) throw new Error("no terminal");
    t.show("before ");
    first.close();
    await settle();
    t.show("while away");
    const again = connect(r);
    const ws = await opened(again);
    expect(await next(ws)).toBe("before while away");
    expect(r.opened).toHaveLength(1);
    expect(t.closed).toBe(false);
  });

  test("a second socket for the same terminal takes it over, and the first is told why", async () => {
    const r = await rig();
    const first = await opened(connect(r));
    const told = new Promise<number>((done) => {
      first.on("close", (code) => {
        done(code);
      });
    });
    await opened(connect(r));
    expect(await told).toBe(TAKEN);
    expect(r.opened).toHaveLength(1);
  });

  test("says when its shell ends, and the next socket starts a fresh one", async () => {
    const r = await rig();
    const ws = await opened(connect(r));
    await settle();
    const ended = next(ws);
    r.opened[0]?.end(3);
    expect(await ended).toEqual({ type: "exit", code: 3 });
    await opened(connect(r));
    await settle();
    expect(r.opened).toHaveLength(2);
  });

  test("names the Lesson its shell started in, on every socket, however the screen has moved on since", async () => {
    let onScreen = "b-1";
    const r = await rig(undefined, () => onScreen);
    const first = await opened(connect(r), "b-1");
    onScreen = "b-2";
    first.close();
    await opened(connect(r), "b-1");
    await opened(connect(r, { path: "/api/terminal?id=2" }), "b-2");
  });

  test("hangs its shell up when the page asks", async () => {
    const r = await rig();
    const ws = await opened(connect(r));
    ws.send(JSON.stringify({ type: "hangup" }));
    await settle();
    expect(r.opened[0]?.closed).toBe(true);
  });

  test("says no shell could start when the bridge could not", async () => {
    const r = await rig();
    const ws = await opened(connect(r));
    await settle();
    const said = next(ws);
    r.opened[0]?.end(null);
    expect(await said).toEqual({ type: "unavailable" });
  });

  test("close() hangs every terminal up", async () => {
    const r = await rig();
    await opened(connect(r));
    await settle();
    expect(r.sockets.close()).toBe(1);
    expect(r.opened[0]?.closed).toBe(true);
  });
});

test("a real shell answers through the socket", async () => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "socket-home-")));
  try {
    const r = await rig((size) =>
      openTerminal({
        cwd: home,
        env: { PATH: process.env.PATH, HOME: home, SHELL: "/bin/sh" },
        ...size,
      }),
    );
    const ws = await opened(connect(r));
    ws.send(Buffer.from('echo "quest-$((6*7)) $(stty size)"\n'));
    let text = "";
    while (!/quest-42 30 100/.test(text)) {
      const m = await next(ws);
      if (typeof m === "string") text += m;
    }
    expect(text).toContain("quest-42 30 100");
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});
