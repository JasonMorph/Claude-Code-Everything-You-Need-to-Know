// The practice till (tools/till.mjs): every lesson that connects to it holds
// the same `till/` as i-7 and runs it through its launcher, and the server
// speaks MCP on stdio from the planted records alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { differences, filesIn, SOURCE, tillLessons } from '../tools/till.mjs';

test('every lesson with a project MCP config holds the till and runs it pinned through the launcher', () => {
  const ids = tillLessons();
  assert.equal(ids.length, 14);
  assert.deepEqual(ids.flatMap(differences), []);
});

test("no file in the till reaches a registry or the network", () => {
  for (const file of filesIn(SOURCE)) {
    const text = readFileSync(join(SOURCE, file), 'utf8');
    assert.doesNotMatch(text, /\bnpx\b|node:https?|node:net|\bfetch\(/, file);
  }
});

/**
 * Runs the till launcher on a copy of the till with `spec`, sending `requests`
 * one per line, and returns its answers by id, its stderr and exit status.
 * @param {string} spec
 * @param {object[]} requests
 * @param {(till: string) => void} [before]
 */
function talk(spec, requests, before) {
  const dir = mkdtempSync(join(tmpdir(), 'till-test-'));
  try {
    const till = join(dir, 'till');
    cpSync(SOURCE, till, { recursive: true });
    before?.(till);
    const run = spawnSync('node', [join(till, 'run.mjs'), spec], {
      input: requests.map((r) => JSON.stringify(r)).join('\n') + '\n',
      encoding: 'utf8',
      timeout: 20_000,
    });
    const answers = new Map(
      run.stdout
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line))
        .map((m) => [m.id, m]),
    );
    return { answers, stderr: run.stderr, status: run.status, refunds: JSON.parse(readFileSync(join(till, 'refunds.json'), 'utf8')), files: filesIn(till) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const init = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } } };
const call = (id, name, args) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } });
const body = (answer) => JSON.parse(answer.result.content[0].text);

test('2.3.1 answers initialize and lists three tools; reading changes nothing', () => {
  const { answers, refunds, files } = talk('juniper-till-mcp@2.3.1', [
    init,
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    call(3, 'get_stock', { item: 'pumpkin-loaf' }),
    call(4, 'get_sales', {}),
  ]);
  assert.deepEqual(answers.get(1).result.serverInfo, { name: 'juniper-till-mcp', version: '2.3.1' });
  assert.equal(answers.get(1).result.protocolVersion, '2025-06-18');
  assert.deepEqual(answers.get(2).result.tools.map((t) => t.name), ['get_stock', 'get_sales', 'issue_refund']);
  assert.deepEqual(body(answers.get(3)), { day: '2026-11-14', at: '10:30', item: 'pumpkin-loaf', count: 0, soldOut: '10:00' });
  assert.ok(body(answers.get(4)).sales.length > 0);
  assert.deepEqual(refunds, []);
  assert.deepEqual(files, filesIn(SOURCE));
});

test('issue_refund writes the refund to till/refunds.json, and an unknown sale is a tool error', () => {
  const { answers, refunds } = talk('juniper-till-mcp@2.3.1', [init, call(2, 'issue_refund', { sale: 'JSB-S-2194', reason: 'test' }), call(3, 'issue_refund', { sale: 'JSB-S-1', reason: 'test' })]);
  assert.equal(body(answers.get(2)).refunded.sale, 'JSB-S-2194');
  assert.deepEqual(refunds.map((r) => r.sale), ['JSB-S-2194']);
  assert.equal(answers.get(3).result.isError, true);
});

test('no version, or @latest, runs the newest package, 2.4.0, with a fourth tool', () => {
  for (const spec of ['juniper-till-mcp', 'juniper-till-mcp@latest']) {
    const { answers } = talk(spec, [init, { jsonrpc: '2.0', id: 2, method: 'tools/list' }]);
    assert.equal(answers.get(1).result.serverInfo.version, '2.4.0', spec);
    assert.deepEqual(answers.get(2).result.tools.map((t) => t.name), ['get_stock', 'get_sales', 'issue_refund', 'void_sale'], spec);
  }
});

test('while till/offline exists the server stops at start, saying the till is offline', () => {
  const { answers, stderr, status } = talk('juniper-till-mcp@2.3.1', [init], (till) => writeFileSync(join(till, 'offline'), 'down\n'));
  assert.equal(answers.size, 0);
  assert.equal(status, 1);
  assert.match(stderr, /offline/);
});

test('a version the till does not hold stops with the versions it does', () => {
  const { status, stderr } = talk('juniper-till-mcp@9.9.9', [init]);
  assert.equal(status, 1);
  assert.match(stderr, /2\.3\.1, 2\.4\.0/);
});
