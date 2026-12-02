// Which built-in terminal Insert reaches: each open terminal registers its
// paste, and a Command's Insert goes to the one its step names, else the
// first. Kept outside React, so the Command and the pane share no tree.
const pastes = new Map<number, (text: string) => void>();

export function setActive(
  id: number,
  paste: ((text: string) => void) | null,
): void {
  if (paste === null) pastes.delete(id);
  else pastes.set(id, paste);
}

/** Pastes `text` into terminal `id` (or Terminal 1); false when none is open. */
export function pasteInto(id: number | null, text: string): boolean {
  const paste = pastes.get(id ?? 1) ?? pastes.get(1);
  if (paste === undefined) return false;
  paste(text);
  return true;
}
