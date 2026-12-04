// npm run dev's proxy: the terminal's WebSocket reaches the server through
// the client's Vite dev server (it never connected without ws: true).
import { createServer as createHttp, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, expect, test } from "vitest";
import { createServer, type ViteDevServer } from "vite";
import WebSocket, { WebSocketServer } from "ws";
import { devProxy } from "../build/dev-proxy.ts";

const text = (data: WebSocket.RawData): string =>
  Buffer.isBuffer(data) ? data.toString("utf8") : "";

const root = mkdtempSync(join(tmpdir(), "quest-dev-proxy-"));
let upstream: Server | undefined;
let vite: ViteDevServer | undefined;

afterAll(async () => {
  await vite?.close();
  await new Promise<void>((done) => {
    if (upstream === undefined) done();
    else
      upstream.close(() => {
        done();
      });
  });
  rmSync(root, { recursive: true, force: true });
});

test("a WebSocket at /api/terminal passes through the dev server", async () => {
  upstream = createHttp();
  const sockets = new WebSocketServer({
    server: upstream,
    path: "/api/terminal",
  });
  sockets.on("connection", (socket) => {
    socket.on("message", (data) => {
      socket.send(`echo ${text(data)}`);
    });
  });
  await new Promise<void>((done) => upstream?.listen(0, "127.0.0.1", done));
  const port = (upstream.address() as AddressInfo).port;

  vite = await createServer({
    root,
    configFile: false,
    logLevel: "silent",
    server: { host: "127.0.0.1", port: 0, proxy: devProxy(port) },
  });
  await vite.listen();
  const address = vite.httpServer?.address() as AddressInfo;

  const socket = new WebSocket(
    `ws://127.0.0.1:${String(address.port)}/api/terminal`,
  );
  const reply = await new Promise<string>((resolve, reject) => {
    socket.on("open", () => {
      socket.send("hi");
    });
    socket.on("message", (data) => {
      resolve(text(data));
    });
    socket.on("error", reject);
  });
  socket.close();
  expect(reply).toBe("echo hi");
});
