// The page's session (live/session.ts): the launch code claimed once and
// taken out of the address, the secret on every API request, and the page
// locked when the app no longer knows it.
import { afterEach, describe, expect, test } from "vitest";
import {
  FakeEventSource,
  fakeFetch,
  type FakeAnswer,
  type FetchCall,
} from "../../test/live";
import { createShownEvents } from "./events";
import { SECRET_KEY, launchCode, openSession, withSession } from "./session";
import { createLiveStore, type LiveDeps } from "./store";

const CODE = "abcdefghijklmnopqrstuv";
const SECRET = "s".repeat(43);

function memory(kept: string | null = null) {
  const items = new Map<string, string>();
  if (kept !== null) items.set(SECRET_KEY, kept);
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

afterEach(() => {
  FakeEventSource.reset();
});

describe("the launch code", () => {
  test("is read from #k- and nothing else", () => {
    expect(launchCode(`#k-${CODE}`)).toBe(CODE);
    for (const hash of [
      "",
      "#/journey",
      `#k=${CODE}`,
      `#k-${CODE}x`,
      "#k-short",
    ])
      expect(launchCode(hash), hash).toBeNull();
  });

  test("is taken out of the address before it is claimed, and its secret kept", async () => {
    const storage = memory();
    const order: string[] = [];
    const { fetch, calls } = fakeFetch(() => {
      order.push("claim");
      return { status: 200, body: { secret: SECRET } };
    });
    const secret = await openSession({
      hash: `#k-${CODE}`,
      forget: () => order.push("forget"),
      fetch,
      storage,
    });
    expect(order).toEqual(["forget", "claim"]);
    expect(calls[0]).toMatchObject({
      url: "/api/session/claim",
      method: "POST",
      body: { code: CODE },
    });
    expect(secret).toBe(SECRET);
    expect(storage.items.get(SECRET_KEY)).toBe(SECRET);
  });

  test("a refused claim forgets the kept secret; an app away keeps it", async () => {
    const refused = memory("old");
    const no = fakeFetch(() => ({ status: 403, body: { error: "claimed" } }));
    expect(
      await openSession({
        hash: `#k-${CODE}`,
        forget: () => undefined,
        fetch: no.fetch,
        storage: refused,
      }),
    ).toBeNull();
    expect(refused.items.has(SECRET_KEY)).toBe(false);

    const away = memory("old");
    const down = fakeFetch(() => "fail");
    expect(
      await openSession({
        hash: `#k-${CODE}`,
        forget: () => undefined,
        fetch: down.fetch,
        storage: away,
      }),
    ).toBe("old");
  });

  test("with no code, the kept secret is used and nothing is sent", async () => {
    const { fetch, calls } = fakeFetch(() => "fail");
    expect(
      await openSession({
        hash: "#/journey",
        forget: () => undefined,
        fetch,
        storage: memory("old"),
      }),
    ).toBe("old");
    expect(calls).toEqual([]);
  });
});

describe("a store on the session", () => {
  function store(
    secret: string | null,
    answer: (call: FetchCall) => FakeAnswer = () => ({ status: 204 }),
  ) {
    const { fetch, calls } = fakeFetch(answer);
    const base: LiveDeps = {
      EventSource: FakeEventSource,
      setTimeout: (run, ms) => setTimeout(run, ms),
      clearTimeout: (handle) => {
        clearTimeout(handle as ReturnType<typeof setTimeout>);
      },
      hidden: () => false,
      onVisibility: () => () => undefined,
      fetch,
      now: () => Date.now(),
      shown: () => createShownEvents(null, null),
    };
    const live = createLiveStore(withSession(base, secret));
    const disconnect = live.connect();
    return { live, calls, disconnect };
  }

  test("with no secret is locked, and opens no stream", () => {
    const { live, disconnect } = store(null);
    expect(live.getState().connection).toBe("locked");
    expect(FakeEventSource.made).toEqual([]);
    disconnect();
  });

  test("sends the secret as the stream's key and in every request's header", async () => {
    const { live, calls, disconnect } = store(SECRET);
    expect(FakeEventSource.last.url).toBe(`/api/events?key=${SECRET}`);
    FakeEventSource.last.fail();
    await new Promise((done) => setTimeout(done, 0));
    const asked = calls.find((c) => c.url === "/api/session");
    expect(new Headers(asked?.init?.headers).get("Authorization")).toBe(
      `Bearer ${SECRET}`,
    );
    expect(live.getState().connection).not.toBe("locked");
    disconnect();
  });

  test("locks once the app answers that it does not know the secret, and stays locked", async () => {
    const { live, disconnect } = store(SECRET, (call) =>
      call.url === "/api/session"
        ? { status: 401, body: { error: "unauthorized" } }
        : "fail",
    );
    const first = FakeEventSource.last;
    first.fail();
    await new Promise((done) => setTimeout(done, 0));
    expect(live.getState().connection).toBe("locked");
    expect(live.getState().actionsEnabled).toBe(false);
    expect(first.closed).toBe(true);
    // A disconnect and connect, as a remount does, stays locked.
    disconnect();
    const again = live.connect();
    expect(live.getState().connection).toBe("locked");
    expect(FakeEventSource.made).toHaveLength(1);
    again();
  });
});
