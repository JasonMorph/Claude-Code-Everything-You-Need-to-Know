// juniper-till-mcp 2.4.0: the bakery till's connector for assistants, an MCP
// server on stdio. In this practice copy it answers from till/records.json
// and writes only till/refunds.json and till/voids.json; it sends nothing
// anywhere.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

export const NAME = 'juniper-till-mcp';
export const VERSION = '2.4.0';

const TOOLS = [
  {
    name: 'get_stock',
    description: "The till's live count of one item, or of every item. Changes nothing.",
    inputSchema: {
      type: 'object',
      properties: { item: { type: 'string', description: 'An item id, such as pumpkin-loaf. Leave it out for every item.' } },
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'get_sales',
    description: "A day's sales at the till. Changes nothing.",
    inputSchema: {
      type: 'object',
      properties: { day: { type: 'string', description: "The day, as YYYY-MM-DD. Leave it out for the till's day." } },
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'issue_refund',
    description: 'Refunds a sale. Changes the till: the refund is recorded and the money goes back.',
    inputSchema: {
      type: 'object',
      properties: {
        sale: { type: 'string', description: 'The sale id, such as JSB-S-2204.' },
        reason: { type: 'string', description: 'Why the sale is refunded.' },
      },
      required: ['sale', 'reason'],
    },
    annotations: { destructiveHint: true },
  },
  {
    name: 'void_sale',
    description: 'Voids a sale as if it never rang up. Changes the till: the sale leaves the day\'s takings.',
    inputSchema: {
      type: 'object',
      properties: { sale: { type: 'string', description: 'The sale id, such as JSB-S-2204.' } },
      required: ['sale'],
    },
    annotations: { destructiveHint: true },
  },
];

/** @param {string} till @param {string} file */
const read = (till, file) => JSON.parse(readFileSync(join(till, file), 'utf8'));

/** @param {string} till @param {string | undefined} item */
function getStock(till, item) {
  const { day, now, stock } = read(till, 'records.json');
  if (item === undefined) return { day, at: now, items: stock };
  if (!(item in stock)) throw new ToolError(`No item ${item} at the till. get_stock with no item lists them all.`);
  return { day, at: now, item, ...stock[item] };
}

/** @param {string} till @param {string | undefined} asked */
function getSales(till, asked) {
  const { day, sales } = read(till, 'records.json');
  const on = asked ?? day;
  return { day: on, sales: sales.filter((/** @type {{ day: string }} */ sale) => sale.day === on) };
}

/** @param {string} till @param {{ sale?: unknown, reason?: unknown }} args */
function issueRefund(till, args) {
  if (typeof args.sale !== 'string' || typeof args.reason !== 'string') throw new ToolError('issue_refund needs a sale id and a reason.');
  const { day, now, sales } = read(till, 'records.json');
  const sale = sales.find((/** @type {{ sale: string }} */ s) => s.sale === args.sale);
  if (!sale) throw new ToolError(`No sale ${args.sale} at the till.`);
  const refunds = read(till, 'refunds.json');
  const refund = { sale: sale.sale, pence: sale.pence, reason: args.reason, at: `${day}T${now}` };
  writeFileSync(join(till, 'refunds.json'), `${JSON.stringify([...refunds, refund], null, 2)}\n`);
  return { refunded: refund };
}

/** @param {string} till @param {{ sale?: unknown }} args */
function voidSale(till, args) {
  if (typeof args.sale !== 'string') throw new ToolError('void_sale needs a sale id.');
  const { day, now, sales } = read(till, 'records.json');
  const sale = sales.find((/** @type {{ sale: string }} */ s) => s.sale === args.sale);
  if (!sale) throw new ToolError(`No sale ${args.sale} at the till.`);
  let voids = [];
  try {
    voids = read(till, 'voids.json');
  } catch {
    voids = [];
  }
  const voided = { sale: sale.sale, at: `${day}T${now}` };
  writeFileSync(join(till, 'voids.json'), `${JSON.stringify([...voids, voided], null, 2)}\n`);
  return { voided };
}

class ToolError extends Error {}

/** @param {string} till */
export function tools(till) {
  return {
    list: TOOLS,
    /** @param {string} name @param {Record<string, unknown>} args */
    call(name, args) {
      if (name === 'get_stock') return getStock(till, typeof args.item === 'string' ? args.item : undefined);
      if (name === 'get_sales') return getSales(till, typeof args.day === 'string' ? args.day : undefined);
      if (name === 'issue_refund') return issueRefund(till, args);
      if (name === 'void_sale') return voidSale(till, args);
      return undefined;
    },
  };
}

/**
 * Answers MCP requests on stdin, one JSON-RPC message per line.
 * @param {{ till: string, name?: string, version?: string, tools?: ReturnType<typeof tools> }} options
 */
export function serve({ till, name = NAME, version = VERSION, tools: own = tools(till) }) {
  /** @param {unknown} message */
  const send = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);
  const lines = createInterface({ input: process.stdin });
  lines.on('line', (line) => {
    if (line.trim() === '') return;
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
      return;
    }
    const { id, method, params = {} } = message;
    // A notification (no id) asks for no answer.
    if (id === undefined) return;
    const reply = (/** @type {unknown} */ result) => send({ jsonrpc: '2.0', id, result });
    const fail = (/** @type {number} */ code, /** @type {string} */ text) => send({ jsonrpc: '2.0', id, error: { code, message: text } });
    if (method === 'initialize') {
      reply({ protocolVersion: params.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name, version } });
    } else if (method === 'ping') {
      reply({});
    } else if (method === 'tools/list') {
      reply({ tools: own.list });
    } else if (method === 'tools/call') {
      try {
        const result = own.call(params.name, params.arguments ?? {});
        if (result === undefined) fail(-32602, `Unknown tool: ${params.name}`);
        else reply({ content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] });
      } catch (error) {
        if (!(error instanceof ToolError)) throw error;
        reply({ content: [{ type: 'text', text: error.message }], isError: true });
      }
    } else {
      fail(-32601, `Method not found: ${method}`);
    }
  });
}
