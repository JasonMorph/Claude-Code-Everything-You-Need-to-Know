// Who may use the app (live Local, L6): a launch code claimed once for a
// session secret, and every API route but health and the claim asking for
// it. A second claim of one code ends every secret.
import { beforeAll, describe, expect, test } from "vitest";
import { createApp } from "../src/app.ts";
import { CODE_MS, createSession } from "../src/session.ts";
import { loadStatics } from "../src/statics.ts";
import { HOST, questHost, trusted } from "./action-kit.ts";
import { TABLE, staticTree } from "./fixture.ts";

describe("the session", () => {
  test("a code buys one secret, which verifies; nothing else does", () => {
    const session = createSession();
    const code = session.issue();
    expect(code).toMatch(/^[\w-]{22}$/);
    const claimed = session.claim(code);
    if (!("secret" in claimed)) throw new Error("refused");
    expect(claimed.secret).toMatch(/^[\w-]{43}$/);
    expect(session.verify(claimed.secret)).toBe(true);
    for (const other of [undefined, null, "", code, `${claimed.secret}x`])
      expect(session.verify(other), String(other)).toBe(false);
    expect(session.claim("not-a-code")).toEqual({ refused: "unknown" });
    expect(session.claim(42)).toEqual({ refused: "unknown" });
  });

  test("a second claim of one code ends every secret, and fresh codes still work", () => {
    const session = createSession();
    const first = session.claim(session.issue());
    const code = session.issue();
    const second = session.claim(code);
    if (!("secret" in first) || !("secret" in second))
      throw new Error("refused");
    expect(session.claim(code)).toEqual({ refused: "claimed" });
    expect(session.verify(first.secret)).toBe(false);
    expect(session.verify(second.secret)).toBe(false);
    const again = session.claim(session.issue());
    if (!("secret" in again)) throw new Error("refused");
    expect(session.verify(again.secret)).toBe(true);
  });

  test("onEnd hears each second claim, and nothing else", () => {
    const session = createSession();
    let ended = 0;
    session.onEnd(() => (ended += 1));
    const code = session.issue();
    session.claim(code);
    session.claim("not-a-code");
    session.claim(session.issue());
    expect(ended).toBe(0);
    session.claim(code);
    expect(ended).toBe(1);
    session.claim(code);
    expect(ended).toBe(2);
  });

  test("a code waits two minutes, and is spent by a late claim", () => {
    let now = 0;
    const session = createSession({ now: () => now });
    const late = session.issue();
    const kept = session.issue();
    now = CODE_MS - 1;
    expect("secret" in session.claim(kept)).toBe(true);
    now = CODE_MS;
    expect(session.claim(late)).toEqual({ refused: "expired" });
    // Spent: once more is a second claim.
    expect(session.claim(late)).toEqual({ refused: "claimed" });
  });
});

describe("the API with a session", () => {
  const session = createSession();
  const host = questHost();
  beforeAll(() => host.open());
  const app = createApp({
    health: () => ({ ok: true, instance: "i-1" }),
    statics: loadStatics(staticTree(), TABLE),
    host,
    session,
  });
  const claim = (body: string, headers = trusted()) =>
    app.request("/api/session/claim", { method: "POST", headers, body });

  test("health and the page answer with no secret; every other API route is a 401", async () => {
    expect(
      (await app.request("/api/health", { headers: { Host: HOST } })).status,
    ).toBe(200);
    expect((await app.request("/", { headers: { Host: HOST } })).status).toBe(
      200,
    );
    for (const [method, path] of [
      ["GET", "/api/session"],
      ["GET", "/api/events"],
      ["GET", "/api/preview"],
      ["POST", "/api/actions"],
      ["GET", "/api/nothing"],
    ] as const) {
      const response = await app.request(path, {
        method,
        headers: method === "GET" ? { Host: HOST } : trusted(),
        ...(method === "POST" ? { body: "{}" } : {}),
      });
      expect(response.status, `${method} ${path}`).toBe(401);
      expect(await response.json()).toEqual({ error: "unauthorized" });
    }
  });

  test("a claimed secret opens the API in the header, and the stream as its key", async () => {
    const response = await claim(JSON.stringify({ code: session.issue() }));
    expect(response.status).toBe(200);
    const { secret } = (await response.json()) as { secret: string };
    const ok = await app.request("/api/session", {
      headers: { Host: HOST, Authorization: `Bearer ${secret}` },
    });
    expect(ok.status).toBe(204);
    const stream = await app.request(`/api/events?key=${secret}`, {
      headers: { Host: HOST },
    });
    expect(stream.status).toBe(200);
    await stream.body?.cancel();
    // The key is the stream's alone.
    const keyed = await app.request(`/api/session?key=${secret}`, {
      headers: { Host: HOST },
    });
    expect(keyed.status).toBe(401);
  });

  test("a claim keeps the trust checks, refuses a bad code, and is small", async () => {
    expect(
      (
        await claim(
          JSON.stringify({ code: session.issue() }),
          trusted({ Origin: "http://localhost:9" }),
        )
      ).status,
    ).toBe(403);
    const refused = await claim(JSON.stringify({ code: "no" }));
    expect(refused.status).toBe(403);
    expect(await refused.json()).toEqual({ error: "unknown" });
    expect((await claim("not json")).status).toBe(403);
    expect(
      (await claim(JSON.stringify({ code: "x".repeat(2000) }))).status,
    ).toBe(413);
  });
});
