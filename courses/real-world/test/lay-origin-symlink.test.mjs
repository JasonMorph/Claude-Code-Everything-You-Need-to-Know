// Running lay-origin.mjs through a symlinked path (macOS /tmp, /var) still runs its main block.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const script = resolve(import.meta.dirname, '../practice-template/origin/lay-origin.mjs');

test('lay-origin runs as the entry point when reached through a symlink', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lay-origin-link-'));
  const link = join(dir, 'link');
  symlinkSync(resolve(script, '..'), link);
  // With no arguments the main block prints its usage and exits non-zero; an unrecognised entry exits 0 silently.
  const run = spawnSync(process.execPath, [join(link, 'lay-origin.mjs')], { encoding: 'utf8' });
  assert.notEqual(run.status, 0, run.stdout + run.stderr);
});
