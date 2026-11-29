// Reads and writes the JSON files in data/. Every handler gets the folder
// from its context, so a test can point it at a copy.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const DATA = join(import.meta.dirname, '..', 'data');
export const MENU = join(import.meta.dirname, '..', 'menu.json');

export async function readData(dataDir, name) {
  return JSON.parse(await readFile(join(dataDir, name), 'utf8'));
}

export async function writeData(dataDir, name, value) {
  await writeFile(join(dataDir, name), `${JSON.stringify(value, null, 2)}\n`);
}

export async function readMenu() {
  return JSON.parse(await readFile(MENU, 'utf8'));
}
