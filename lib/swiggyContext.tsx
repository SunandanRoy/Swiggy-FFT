'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { simSwiggy } from './swiggy/sim';
import { runOp, type OpName, type OpResult } from './swiggy/ops';
import type { LiveAddress, LiveBill, Order, OrderLine, TraceEntry } from './types';

const KEY = 'macrocfo:mode';
type Mode = 'sim' | 'live';
export class SignInNeeded extends Error {}

interface Ctx {
  mode: Mode;
  ready: boolean;
  /** 'sim-home' in simulated mode. */
  addressId: string;
  addressLabel: string;
  trace: TraceEntry[];
  run: <K extends OpName>(op: K, params?: Record<string, unknown>) => Promise<OpResult<K>>;
  goLive: (a: LiveAddress) => void;
  goSim: () => void;
  signOut: () => Promise<boolean>;
  cart: { im: Order | null; food: Order | null };
  setOrder: (o: Order) => void;
  addLine: (o: Omit<Order, 'lines'>, line: Omit<OrderLine, 'qty'>, delta: number) => void;
  clearOrder: (service: Order['service']) => void;
  bills: Record<string, LiveBill>;
  saveBill: (key: string, bill: LiveBill) => void;
  /** Ids Swiggy said it cannot supply. The plan stops using them. */
  dropped: string[];
  /** Why the plan changed, shown until the next cart check. */
  notice: string;
  drop: (ids: string[], notice: string) => void;
}
const Context = createContext<Ctx | null>(null);
const SIM = { mode: 'sim' as Mode, addressId: 'sim-home', addressLabel: 'Sample hostel' };

export const lineId = (l: OrderLine) => l.skuId ?? l.menuItemId ?? l.key;
export const orderKey = (o: Order) => `${o.service}:${o.restaurantId ?? ''}:${o.lines.map((l) => `${lineId(l)}x${l.qty}`).join('|')}`;

export function SwiggyProvider({ children }: { children: ReactNode }) {
  const [place, setPlace] = useState(SIM);
  const [ready, setReady] = useState(false);
  const [trace, setTrace] = useState<TraceEntry[]>([]);
  const [cart, setCart] = useState<Ctx['cart']>({ im: null, food: null });
  const [bills, setBills] = useState<Ctx['bills']>({});
  const [dropped, setDropped] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const mode = useRef<Mode>('sim');

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as typeof SIM | null;
      if (saved?.mode === 'live' && saved.addressId) { mode.current = 'live'; setPlace(saved); }
    } catch { /* stay in simulated mode */ }
    setReady(true);
  }, []);

  /** Ids, prices and bills never carry over between sample and live data. */
  const moveTo = useCallback((next: typeof SIM) => {
    mode.current = next.mode;
    setPlace(next); setTrace([]); setCart({ im: null, food: null }); setBills({}); setDropped([]); setNotice('');
    try { sessionStorage.setItem(KEY, JSON.stringify(next)); } catch { /* lasts until reload */ }
  }, []);

  const run = useCallback(async <K extends OpName>(op: K, params: Record<string, unknown> = {}): Promise<OpResult<K>> => {
    // Reading addresses and the self-check are how a live session starts, so they always go to Swiggy.
    if (mode.current === 'sim' && op !== 'addresses' && op !== 'selfCheck') {
      const calls: TraceEntry[] = [];
      try { return await runOp(op, { swiggy: simSwiggy(calls), sim: true, now: new Date() }, params); } finally { setTrace((t) => [...t, ...calls]); }
    }
    let res: Response;
    try {
      res = await fetch(op === 'price' ? '/api/price' : '/api/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op, params }) });
    } catch { throw new Error('MacroCFO could not be reached. Check that it is still running.'); }
    const body = (await res.json().catch(() => ({ error: 'Something went wrong.' }))) as OpResult<K> & { error?: string; signedOut?: boolean; trace?: TraceEntry[] };
    if (body.trace?.length) setTrace((t) => [...t, ...body.trace!]);
    if (body.signedOut) throw new SignInNeeded(body.error);
    if (!res.ok) throw new Error(body.error ?? 'Something went wrong.');
    return body;
  }, []);

  const value = useMemo<Ctx>(() => ({
    ...place, ready, trace, run, cart, bills, dropped, notice,
    goLive: (a) => moveTo({ mode: 'live', addressId: a.id, addressLabel: a.label }),
    goSim: () => moveTo(SIM),
    signOut: async () => {
      const r = await fetch('/api/auth/logout', { method: 'POST' }).then((x) => x.json() as Promise<{ revoked: boolean }>).catch(() => ({ revoked: false }));
      moveTo(SIM);
      return r.revoked;
    },
    setOrder: (o) => setCart((c) => ({ ...c, [o.service]: o })),
    addLine: (o, line, delta) => setCart((c) => {
      const old = c[o.service];
      const same = old && old.restaurantId === o.restaurantId ? old.lines : []; // one restaurant per Food cart, as on Swiggy
      const found = same.find((l) => l.key === line.key);
      const lines = (found ? same.map((l) => (l.key === line.key ? { ...l, qty: Math.min(5, l.qty + delta) } : l)) : [...same, { ...line, qty: delta }]).filter((l) => l.qty > 0);
      return { ...c, [o.service]: lines.length ? { ...o, lines } : null };
    }),
    clearOrder: (s) => setCart((c) => ({ ...c, [s]: null })),
    saveBill: (key, bill) => setBills((b) => ({ ...b, [key]: bill })),
    drop: (ids, text) => { setDropped((d) => [...new Set([...d, ...ids])]); setNotice(text); },
  }), [place, ready, trace, run, cart, bills, dropped, notice, moveTo]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useSwiggy(): Ctx {
  const c = useContext(Context);
  if (!c) throw new Error('useSwiggy needs SwiggyProvider');
  return c;
}

/** Runs an op when `params` change; null params means "not yet". Keeps the last result while reloading. */
export function useOp<K extends OpName>(op: K, params: Record<string, unknown> | null) {
  const { run, mode, ready } = useSwiggy();
  const [state, setState] = useState<{ data: OpResult<K> | null; error: Error | null; busy: boolean }>({ data: null, error: null, busy: params !== null });
  const [attempt, setAttempt] = useState(0);
  const key = params === null ? null : JSON.stringify(params);
  useEffect(() => {
    if (!ready || key === null) { setState({ data: null, error: null, busy: key !== null }); return; }
    let current = true;
    setState((s) => ({ ...s, error: null, busy: true }));
    run(op, JSON.parse(key) as Record<string, unknown>).then(
      (data) => { if (current) setState({ data, error: null, busy: false }); },
      (e: unknown) => { if (current) setState({ data: null, error: e instanceof Error ? e : new Error('Something went wrong.'), busy: false }); },
    );
    return () => { current = false; };
  }, [run, op, key, mode, ready, attempt]);
  return { ...state, retry: () => setAttempt((n) => n + 1) };
}
