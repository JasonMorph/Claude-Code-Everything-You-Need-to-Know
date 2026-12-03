// Who may use the app (live Local, L6): the page the app opened, and no
// other process on this machine. The app opens its address with a launch
// code in the fragment (never sent in a request or a Referer); the page
// claims the code once for a session secret, kept in its port's
// localStorage, and sends the secret with every API request. A code lives
// two minutes and is claimed once: a second claim of the same code means
// someone else had it, so every secret ends and the Learner gets a fresh
// link from the terminal. Secrets live in memory only, so a restart ends
// them too. What else a secret's holder was given (the Preview's token,
// preview.ts) is made again when every secret ends.
import { randomBytes, timingSafeEqual } from "node:crypto";

/** How long a launch code may wait to be claimed. */
export const CODE_MS = 2 * 60_000;

export type ClaimRefusal = "unknown" | "expired" | "claimed";

export interface Session {
  /** A fresh launch code, for the address the app opens or prints. */
  issue(): string;
  /** The secret a launch code buys, once. */
  claim(code: unknown): { secret: string } | { refused: ClaimRefusal };
  /** Whether `secret` is one this session gave and has not ended. */
  verify(secret: string | undefined | null): boolean;
  /** Calls `listener` each time a second claim ends every secret. */
  onEnd(listener: () => void): void;
}

const token = (bytes: number) => randomBytes(bytes).toString("base64url");

/** Whether two strings are equal, compared in constant time for one length. */
export const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export function createSession({
  now = Date.now,
}: { now?: () => number } = {}): Session {
  const codes = new Map<string, { until: number; claimed: boolean }>();
  const secrets = new Set<string>();
  const ended: (() => void)[] = [];
  return {
    issue() {
      // An old unclaimed code goes when a new one is asked for.
      for (const [code, c] of codes)
        if (!c.claimed && c.until <= now()) codes.delete(code);
      const code = token(16);
      codes.set(code, { until: now() + CODE_MS, claimed: false });
      return code;
    },
    claim(code) {
      const known =
        typeof code === "string"
          ? [...codes.entries()].find(([c]) => same(c, code))
          : undefined;
      if (!known) return { refused: "unknown" };
      const [, c] = known;
      if (c.claimed) {
        secrets.clear();
        for (const listener of ended) listener();
        return { refused: "claimed" };
      }
      c.claimed = true;
      if (c.until <= now()) return { refused: "expired" };
      const secret = token(32);
      secrets.add(secret);
      return { secret };
    },
    verify(secret) {
      if (typeof secret !== "string" || secret === "") return false;
      let ok = false;
      // Every one compared, so the time taken says nothing of which matched.
      for (const s of secrets) if (same(s, secret)) ok = true;
      return ok;
    },
    onEnd(listener) {
      ended.push(listener);
    },
  };
}
