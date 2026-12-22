import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { assertToolAllowed, createGuard, type CallTool } from './guard';
import { SWIGGY } from './oauth';
import type { LiveCall } from '../types';

export class SignedOutError extends Error {
  constructor() { super('Signed out of Swiggy.'); this.name = 'SignedOutError'; }
}
export type Swiggy = ReturnType<typeof createGuard>;

const MAX_WAIT_S = 20;

/** Shows only fields known to be harmless. Everything else, such as address ids, is hidden. */
export function redact(args: Record<string, unknown>): string {
  const safe = new Set(['query', 'offset', 'page', 'items']);
  return JSON.stringify(Object.fromEntries(Object.entries(args).map(([k, v]) => [k, safe.has(k) ? v : '[hidden]'])));
}

/** Reads the documented { success, data, message } envelope. Never parses `content` text. */
export function unwrap(result: unknown): unknown {
  const r = result as { isError?: boolean; structuredContent?: { success?: boolean; data?: unknown; message?: string; error?: { message?: string } } };
  const s = r.structuredContent;
  if (r.isError || !s || s.success === false) throw new Error(s?.error?.message ?? s?.message ?? 'Swiggy returned an error without details.');
  return s.data;
}

/** One MCP connection per request, shared by every call in it, as Swiggy's rate-limit guide asks. */
export async function withSwiggy<T>(accessToken: string, trace: LiveCall[], work: (s: Swiggy) => Promise<T>): Promise<T> {
  let signedOut = false;
  const politeFetch: typeof fetch = async (input, init) => {
    let res = await fetch(input, init);
    if (res.status === 429) {
      const wait = Number(res.headers.get('retry-after'));
      if (!(wait > 0) || wait > MAX_WAIT_S) throw new Error('Swiggy is busy. Try again in a minute.');
      await new Promise((r) => setTimeout(r, wait * 1000));
      res = await fetch(input, init);
    }
    if (res.status === 401 || res.status === 419) signedOut = true;
    return res;
  };
  const client = new Client({ name: 'macrocfo', version: '0.1.0' });
  const call: CallTool = async (service, tool, args) => {
    assertToolAllowed(tool);
    if (service !== 'im') throw new Error('Live Food calls are not built yet.');
    const start = performance.now();
    let status: LiveCall['status'] = 'error';
    try {
      const data = unwrap(await client.callTool({ name: tool, arguments: args }));
      status = 'ok';
      return data;
    } finally {
      trace.push({ tool, args: redact(args), latencyMs: Math.round(performance.now() - start), status });
    }
  };
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL('/im', SWIGGY), {
      fetch: politeFetch, requestInit: { headers: { Authorization: `Bearer ${accessToken}` } },
    }));
    return await work(createGuard(call));
  } catch (e) {
    if (signedOut || (e as { code?: unknown }).code === -32001 && /auth|session|token/i.test((e as Error).message)) throw new SignedOutError();
    throw e;
  } finally {
    await client.close().catch(() => undefined);
  }
}
