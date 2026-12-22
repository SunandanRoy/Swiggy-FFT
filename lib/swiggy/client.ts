import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { assertToolAllowed, CART_WRITE_TOOLS, createGuard, type CallTool, type Service } from './guard';
import { SWIGGY } from './oauth';
import { readToolData, redact } from './protocol';
import type { TraceEntry } from '../types';

export class SignedOutError extends Error {
  constructor() { super('Signed out of Swiggy.'); this.name = 'SignedOutError'; }
}
export type Swiggy = ReturnType<typeof createGuard> & { listTools: (service: Service) => Promise<string[]> };

const MAX_WAIT_S = 20;
const RETRY_MS = [500, 1000];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * One connection per Swiggy server, opened when first needed and shared by every
 * call in the request, as Swiggy's rate-limit guide asks.
 */
export async function withSwiggy<T>(accessToken: string, trace: TraceEntry[], work: (s: Swiggy) => Promise<T>): Promise<T> {
  let signedOut = false;
  let httpStatus: number | null = null;
  const politeFetch: typeof fetch = async (input, init) => {
    httpStatus = null;
    let res = await fetch(input, init);
    if (res.status === 429) {
      const wait = Number(res.headers.get('retry-after') ?? 30);
      if (!(wait >= 0) || wait > MAX_WAIT_S) throw new Error('Swiggy is busy. Try again in a minute.');
      await sleep(wait * 1000);
      res = await fetch(input, init);
    }
    httpStatus = res.status;
    if (res.status === 401 || res.status === 419) signedOut = true;
    return res;
  };

  const open = new Map<Service, Client>();
  const connect = async (service: Service): Promise<Client> => {
    const existing = open.get(service);
    if (existing) return existing;
    const client = new Client({ name: 'macrocfo', version: '0.2.0' });
    const connected = client.connect(new StreamableHTTPClientTransport(new URL(`/${service}`, SWIGGY), {
      fetch: politeFetch, requestInit: { headers: { Authorization: `Bearer ${accessToken}` } },
    }));
    await connected.catch((e: unknown) => { throw signedOut ? new SignedOutError() : e; });
    open.set(service, client);
    return client;
  };

  const call: CallTool = async (service, tool, args) => {
    assertToolAllowed(tool);
    const client = await connect(service);
    // Only reads are retried, and only when Swiggy itself failed (5xx).
    const retries = (CART_WRITE_TOOLS as readonly string[]).includes(tool) ? 0 : RETRY_MS.length;
    for (let attempt = 0; ; attempt++) {
      const start = performance.now();
      const log = (status: TraceEntry['status']) =>
        trace.push({ service, tool, args: redact(args), latencyMs: Math.round(performance.now() - start), status });
      try {
        const data = readToolData(await client.callTool({ name: tool, arguments: args }));
        log('ok');
        return data;
      } catch (e) {
        log('error');
        if (signedOut) throw new SignedOutError();
        if (attempt >= retries || httpStatus === null || httpStatus < 500) throw e;
        await sleep(RETRY_MS[attempt]! * (1 + Math.random() * 0.3));
      }
    }
  };

  try {
    return await work({
      ...createGuard(call),
      listTools: async (service) => (await (await connect(service)).listTools()).tools.map((t) => t.name),
    });
  } catch (e) {
    if (signedOut) throw new SignedOutError();
    throw e;
  } finally {
    await Promise.all([...open.values()].map((c) => c.close().catch(() => undefined)));
  }
}
