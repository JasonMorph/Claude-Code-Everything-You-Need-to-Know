// The outbox: every file in outbox/ is an email or report that has been
// sent. The jobs write here; nothing else does.
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export const OUTBOX = join(import.meta.dirname, '..', 'outbox');

const pad = (n) => String(n).padStart(2, '0');

/** The run's time in a file name, such as 20261203-0200. */
export function stamp(now) {
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

/** Sends one message by writing it to the outbox. */
export async function send(outboxDir, name, text) {
  await mkdir(outboxDir, { recursive: true });
  await writeFile(join(outboxDir, name), text);
}

/** The names of the messages sent so far. */
export async function sent(outboxDir) {
  try {
    return (await readdir(outboxDir)).filter((name) => name !== 'README.md').sort();
  } catch {
    return [];
  }
}

/** Sends a message only if one with this name has not been sent: true when it sends. */
export async function sendOnce(outboxDir, name, text) {
  if (existsSync(join(outboxDir, name))) return false;
  await send(outboxDir, name, text);
  return true;
}
