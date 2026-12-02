// The page's session with the Local app (the server's session.ts): the
// address the app opens carries a launch code in its fragment, `#k-<code>`,
// which the page claims once for a session secret before anything else
// reads the address. The secret stays in this port's localStorage, so a
// reload or a second tab needs no new link, and goes with every API
// request: in the Authorization header, or as `key` on the event stream,
// which an EventSource opens without headers. When the app no longer knows
// the secret (it was started again, or the same code was claimed twice)
// the page is locked until a fresh link loads it.
import type { ClaimResponse } from "@quest/contract";
import type { LiveDeps } from "./store";

/** Where the secret is kept. */
export const SECRET_KEY = "quest.session";

const CODE = /^#k-([A-Za-z0-9_-]{22})$/;

/** The launch code an address's fragment carries, or null. */
export function launchCode(hash: string): string | null {
  return CODE.exec(hash)?.[1] ?? null;
}

interface Storage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * Claims the launch code in `hash`, when there is one, and returns the
 * secret to use: the claimed one, else the one kept from before, else
 * null. `forget` takes the code out of the address first, so nothing reads
 * it after the claim.
 */
export async function openSession({
  hash,
  forget,
  fetch,
  storage,
}: {
  hash: string;
  forget: () => void;
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  storage: Storage;
}): Promise<string | null> {
  const code = launchCode(hash);
  if (code !== null) {
    forget();
    try {
      const response = await fetch("/api/session/claim", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const body = (await response.json()) as ClaimResponse;
      if ("secret" in body && typeof body.secret === "string") {
        storage.setItem(SECRET_KEY, body.secret);
        return body.secret;
      }
      // A refused code ends what was kept: a second claim ends every secret.
      storage.removeItem(SECRET_KEY);
      return null;
    } catch {
      // The app is away: the kept secret, if any, is tried below.
    }
  }
  return storage.getItem(SECRET_KEY);
}

const LOCKED_STATUS = 401;

/**
 * `deps` with the secret on every API request, and a lock that turns on
 * when the app answers that it does not know it. A null secret is locked
 * from the start.
 */
export function withSession(
  deps: LiveDeps,
  secret: string | null,
): LiveDeps & { locked: NonNullable<LiveDeps["locked"]> } {
  let locked = secret === null;
  const listeners = new Set<() => void>();
  const lock = () => {
    if (locked) return;
    locked = true;
    for (const listener of listeners) listener();
  };
  const fetch: LiveDeps["fetch"] = async (url, init) => {
    const headers = new Headers(init?.headers);
    if (secret !== null) headers.set("Authorization", `Bearer ${secret}`);
    const response = await deps.fetch(url, { ...init, headers });
    if (response.status === LOCKED_STATUS) lock();
    return response;
  };
  // A stream that fails may be one the app refused: an EventSource cannot
  // say, so the session is asked.
  const asked = { now: false };
  const ask = async () => {
    if (asked.now || locked) return;
    asked.now = true;
    try {
      await fetch("/api/session", { credentials: "same-origin" });
    } catch {
      // Away, not refused.
    } finally {
      asked.now = false;
    }
  };
  const Base = deps.EventSource;
  const EventSource: LiveDeps["EventSource"] =
    Base === null
      ? null
      : (function Keyed(url: string) {
          const keyed =
            secret === null
              ? url
              : `${url}${url.includes("?") ? "&" : "?"}key=${encodeURIComponent(secret)}`;
          const source = new Base(keyed);
          source.addEventListener("error", () => void ask());
          return source;
        } as unknown as LiveDeps["EventSource"]);
  return {
    ...deps,
    fetch,
    EventSource,
    locked: {
      get: () => locked,
      subscribe(fn) {
        listeners.add(fn);
        return () => {
          listeners.delete(fn);
        };
      },
    },
  };
}
